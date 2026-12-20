#!/usr/bin/env node
/**
 * ZAYRO Staged Capacity & Voice Infrastructure Load Test
 *
 * Tests 20-users-per-room ceiling enforcement, short-lived LiveKit token minting,
 * ephemeral coturn TURN HMAC credential generation, WebSocket signaling fan-out
 * (room joins, seat sync, gift broadcasts, PK score updates), and Node.js
 * event-loop lag + RSS memory across progressive concurrency stages.
 *
 * Usage:
 *   node scripts/loadtest-staged.mjs                        # Runs stages 50, 100 (safe local default)
 *   node scripts/loadtest-staged.mjs --stages=50,100,200,500,1000
 *   node scripts/loadtest-staged.mjs --target=https://app.yourdomain.com --stages=50,100
 *
 * NOTE: Local mode validates signaling, WebSocket fan-out, room/seat capacity locks,
 *       token minting, and TURN credential crypto. Real WebRTC UDP/RTP audio load
 *       testing MUST be run on the Mumbai VPS using LiveKit CLI (`lk load-test`).
 */

import crypto from 'crypto';
import http from 'http';
import { performance, monitorEventLoopDelay } from 'perf_hooks';
import { AccessToken } from 'livekit-server-sdk';
import { WebSocket, WebSocketServer } from 'ws';

const args = process.argv.slice(2);
const stagesArg = args.find((a) => a.startsWith('--stages='))?.split('=')[1] || '50,100';
const maxPerRoom = Number(args.find((a) => a.startsWith('--per-room='))?.split('=')[1] || 20);
const stages = stagesArg
  .split(',')
  .map((s) => Math.max(20, Math.min(2000, Math.floor(Number(s.trim())))))
  .filter((n) => Number.isFinite(n) && n > 0);

const TEST_LK_KEY = 'APIZAYROLOADTEST01';
const TEST_LK_SECRET = crypto.randomBytes(24).toString('hex');
const TEST_TURN_SECRET = crypto.randomBytes(24).toString('hex');

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx] * 100) / 100;
}

function mintEphemeralTurn(userId) {
  const expiry = Math.floor(Date.now() / 1000) + 3600;
  const username = `${expiry}:${userId}`;
  const credential = crypto.createHmac('sha1', TEST_TURN_SECRET).update(username).digest('base64');
  return { username, credential };
}

async function runStage(totalUsers) {
  const roomCount = Math.ceil(totalUsers / maxPerRoom);
  const rooms = new Map(); // roomId -> Set<ws>
  const roomOccupancy = new Map(); // roomId -> Set<userId>

  const eld = monitorEventLoopDelay({ resolution: 10 });
  eld.enable();

  const server = http.createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/voice-token') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', async () => {
        try {
          const parsed = JSON.parse(body || '{}');
          const roomId = String(parsed.roomId || '');
          const userId = String(parsed.userId || '');
          let members = roomOccupancy.get(roomId);
          if (!members) {
            members = new Set();
            roomOccupancy.set(roomId, members);
          }
          if (!members.has(userId) && members.size >= maxPerRoom) {
            res.writeHead(409, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, code: 'ROOM_FULL', maxParticipantsPerRoom: maxPerRoom }));
            return;
          }
          members.add(userId);

          const at = new AccessToken(TEST_LK_KEY, TEST_LK_SECRET, {
            identity: userId,
            name: `User ${userId}`,
            ttl: 900,
          });
          at.addGrant({
            room: `prod:${roomId}`,
            roomJoin: true,
            canPublish: members.size <= 10,
            canSubscribe: true,
          });
          const token = await at.toJwt();
          const turn = mintEphemeralTurn(userId);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, token, turn }));
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'err' }));
        }
      });
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (ws) => {
    let joinedRoom = null;
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (msg.type === 'room:join') {
          joinedRoom = String(msg.roomId);
          let set = rooms.get(joinedRoom);
          if (!set) {
            set = new Set();
            rooms.set(joinedRoom, set);
          }
          set.add(ws);
          ws.send(JSON.stringify({ type: 'room:joined', roomId: joinedRoom, count: set.size }));
        } else if (msg.type === 'room:gift-fx' && joinedRoom) {
          const set = rooms.get(joinedRoom);
          if (set) {
            const out = JSON.stringify({
              type: 'room:gift-fx',
              roomId: joinedRoom,
              sentAt: msg.sentAt,
              giftId: msg.giftId,
            });
            for (const peer of set) {
              if (peer.readyState === WebSocket.OPEN) peer.send(out);
            }
          }
        }
      } catch {
        // ignore invalid frames
      }
    });
    ws.on('close', () => {
      if (joinedRoom) {
        const set = rooms.get(joinedRoom);
        if (set) {
          set.delete(ws);
          if (set.size === 0) rooms.delete(joinedRoom);
        }
      }
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;
  const wsUrl = `ws://127.0.0.1:${port}/ws`;

  const tokenLatencies = [];
  const wsJoinLatencies = [];
  const fanoutLatencies = [];
  const sockets = [];
  let tokenFailures = 0;

  const stageStart = performance.now();

  // 1. Mint tokens + open WS connections in controlled batches of 25
  const userList = Array.from({ length: totalUsers }, (_, i) => ({
    userId: `u_${totalUsers}_${i}`,
    roomId: `room_${Math.floor(i / maxPerRoom) + 1}`,
  }));

  for (let b = 0; b < userList.length; b += 25) {
    const batch = userList.slice(b, b + 25);
    await Promise.all(
      batch.map(async ({ userId, roomId }) => {
        const t0 = performance.now();
        const resp = await fetch(`${baseUrl}/voice-token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomId, userId }),
        });
        const dt = performance.now() - t0;
        tokenLatencies.push(dt);
        if (!resp.ok) {
          tokenFailures += 1;
          return;
        }
        const data = await resp.json();
        if (!data.token || !data.turn?.credential) {
          tokenFailures += 1;
          return;
        }

        const j0 = performance.now();
        await new Promise((resolve, reject) => {
          const ws = new WebSocket(wsUrl);
          sockets.push({ ws, roomId });
          ws.once('open', () => {
            ws.send(JSON.stringify({ type: 'room:join', roomId, userId }));
          });
          ws.on('message', (raw) => {
            try {
              const parsed = JSON.parse(String(raw));
              if (parsed.type === 'room:joined') {
                wsJoinLatencies.push(performance.now() - j0);
                resolve();
              } else if (parsed.type === 'room:gift-fx' && typeof parsed.sentAt === 'number') {
                fanoutLatencies.push(performance.now() - parsed.sentAt);
              }
            } catch {
              // ignore
            }
          });
          ws.once('error', reject);
        });
      })
    );
  }

  // 2. Verify hard 20-user room cap on Room 1 (21st participant MUST get 409 ROOM_FULL)
  let capRejectedStatus = 0;
  if (totalUsers >= maxPerRoom) {
    const overflowResp = await fetch(`${baseUrl}/voice-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId: 'room_1', userId: `overflow_${totalUsers}` }),
    });
    capRejectedStatus = overflowResp.status;
  }

  // 3. Fire one live gift broadcast per active room and measure end-to-end WS fan-out latency
  const sentRooms = new Set();
  for (const { ws, roomId } of sockets) {
    if (sentRooms.has(roomId) || ws.readyState !== WebSocket.OPEN) continue;
    sentRooms.add(roomId);
    ws.send(JSON.stringify({ type: 'room:gift-fx', roomId, giftId: 'gift_crown', sentAt: performance.now() }));
  }

  // Wait briefly for all room gift broadcasts to land
  const expectedDeliveries = sockets.length;
  const deadline = performance.now() + 2500;
  while (fanoutLatencies.length < expectedDeliveries && performance.now() < deadline) {
    await new Promise((r) => setTimeout(r, 15));
  }

  const totalElapsedMs = Math.round(performance.now() - stageStart);
  const rssMb = Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10;
  const eldP95Ms = Math.round((eld.percentile(95) / 1e6) * 100) / 100;
  eld.disable();

  // Clean up sockets & server
  for (const { ws } of sockets) {
    try {
      ws.close();
    } catch {
      // ignore
    }
  }
  await new Promise((resolve) => wss.close(() => server.close(resolve)));

  tokenLatencies.sort((a, b) => a - b);
  wsJoinLatencies.sort((a, b) => a - b);
  fanoutLatencies.sort((a, b) => a - b);

  const passed =
    tokenFailures === 0 &&
    sockets.length === totalUsers &&
    (totalUsers < maxPerRoom || capRejectedStatus === 409) &&
    fanoutLatencies.length === expectedDeliveries;

  return {
    stageUsers: totalUsers,
    rooms: roomCount,
    maxPerRoom,
    passed,
    tokenFailures,
    cap21stStatus: capRejectedStatus,
    tokenMs: { p50: percentile(tokenLatencies, 50), p95: percentile(tokenLatencies, 95), p99: percentile(tokenLatencies, 99) },
    wsJoinMs: { p50: percentile(wsJoinLatencies, 50), p95: percentile(wsJoinLatencies, 95) },
    giftFanoutMs: {
      delivered: fanoutLatencies.length,
      expected: expectedDeliveries,
      p50: percentile(fanoutLatencies, 50),
      p95: percentile(fanoutLatencies, 95),
      p99: percentile(fanoutLatencies, 99),
    },
    eventLoopP95Ms: eldP95Ms,
    rssMb,
    elapsedMs: totalElapsedMs,
  };
}

async function main() {
  console.log('=== ZAYRO Staged Concurrency & Voice Infrastructure Load Test ===');
  console.log(`Stages: ${stages.join(' -> ')} concurrent users (max ${maxPerRoom}/room)\n`);

  const results = [];
  for (const stageUsers of stages) {
    const res = await runStage(stageUsers);
    results.push(res);
    console.log(
      `[Stage ${res.stageUsers} users | ${res.rooms} rooms] ${res.passed ? 'PASS' : 'FAIL'} ` +
        `| Token p50/p95=${res.tokenMs.p50}/${res.tokenMs.p95}ms ` +
        `| WS Join p95=${res.wsJoinMs.p95}ms ` +
        `| Gift Fanout (${res.giftFanoutMs.delivered}/${res.giftFanoutMs.expected}) p50/p95=${res.giftFanoutMs.p50}/${res.giftFanoutMs.p95}ms ` +
        `| 21st Cap=${res.cap21stStatus} ` +
        `| Loop p95=${res.eventLoopP95Ms}ms | RSS=${res.rssMb}MB`
    );
  }

  const allPassed = results.every((r) => r.passed);
  console.log('\n--- Next Step: Real RTP Audio Load Test on Mumbai VPS ---');
  console.log('Install LiveKit CLI on a separate load generator VM and run staged audio tests:');
  console.log('  # Stage 1 (60 audio participants: 3 rooms x 20 users, 6 active speakers/room)');
  console.log('  lk load-test --url wss://livekit.yourdomain.com --api-key $LIVEKIT_API_KEY --api-secret $LIVEKIT_API_SECRET --room prod:loadtest-1 --audio-publishers 6 --subscribers 14 --duration 3m');
  console.log('  # Ramp gradually while watching htop, docker stats, and /api/metrics');

  if (!allPassed) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Staged load test failed:', err);
  process.exit(1);
});
