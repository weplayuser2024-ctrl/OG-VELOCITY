/**
 * OG VELOCITY — 1,000-Participant (50 Rooms x 20 Users) Voice Infrastructure Load Test
 *
 * Mode 1 (default, zero LiveKit Cloud charges):
 *   Runs an isolated VOICE_ENV=testing harness exercising:
 *   - 1,000 concurrent short-lived (15m) LiveKit JWT generations across 50 rooms (20/room)
 *   - Strict seated-only publish claims & environment room prefix isolation (test:*)
 *   - 1,000 simultaneous live WebSocket connections across 50 rooms with hard capacity enforcement
 *   - Boundary rejection checks: 21st participant -> 409 ROOM_FULL, 51st room -> 503 VOICE_CAPACITY_REACHED
 *   - Signed LiveKit WebhookReceiver verification (valid + tampered 401 + duplicate idempotency)
 *   - Peak concurrency metering, participant-minute accounting, and capacity alert triggers
 *
 * Mode 2 (explicit opt-in against staging LiveKit SFU):
 *   VOICE_ENV=testing node scripts/loadtest-voice-1000.mjs --livekit-sfu --confirm-cloud-usage
 */
import crypto from 'crypto';
import http from 'http';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';
import {
  VoiceInfrastructureManager,
  getLiveKitConfig,
  getVoiceCapacityLimits,
  toLiveKitRoomName,
} from '../server/voiceInfrastructure.ts';

process.env.VOICE_ENV = 'testing';
process.env.NODE_ENV = 'test';
process.env.VOICE_MAX_ROOMS = process.env.VOICE_MAX_ROOMS || '50';
process.env.VOICE_MAX_PARTICIPANTS_PER_ROOM = process.env.VOICE_MAX_PARTICIPANTS_PER_ROOM || '20';
process.env.VOICE_MAX_TOTAL_PARTICIPANTS = process.env.VOICE_MAX_TOTAL_PARTICIPANTS || '1000';
process.env.VOICE_TOKEN_TTL_SEC = process.env.VOICE_TOKEN_TTL_SEC || '900';

const TARGET_ROOMS = 50;
const PARTICIPANTS_PER_ROOM = 20;
const TARGET_PARTICIPANTS = TARGET_ROOMS * PARTICIPANTS_PER_ROOM; // 1,000

const args = new Set(process.argv.slice(2));
const isSfuMode = args.has('--livekit-sfu');
const confirmedCloudUsage = args.has('--confirm-cloud-usage');

function percentile(sorted, pct) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((pct / 100) * sorted.length) - 1));
  return Math.round(sorted[idx] * 100) / 100;
}

function decodeJwtPayload(jwt) {
  const parts = jwt.split('.');
  return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
}

async function signLiveKitWebhook(apiKey, apiSecret, rawBody) {
  const sha256 = crypto.createHash('sha256').update(rawBody).digest('base64');
  const token = new AccessToken(apiKey, apiSecret, { ttl: 300 });
  token.sha256 = sha256;
  return token.toJwt();
}

async function runStagingSfuVerification() {
  if (!confirmedCloudUsage) {
    console.error(
      'Refusing to run --livekit-sfu without --confirm-cloud-usage (to prevent accidental LiveKit Cloud charges).'
    );
    process.exit(1);
  }
  const lk = getLiveKitConfig();
  if (!lk.configured) {
    console.error(`Missing LiveKit staging env vars: ${lk.missing.join(', ')}`);
    process.exit(1);
  }
  if (lk.voiceEnv !== 'testing') {
    console.error('SFU load test must run with VOICE_ENV=testing to isolate staging rooms from production.');
    process.exit(1);
  }

  const svc = new RoomServiceClient(lk.httpHost, lk.apiKey, lk.apiSecret);
  const probeRoom = toLiveKitRoomName(`loadtest-probe-${Date.now()}`, 'testing');
  console.log(`[SFU Probe] Creating staging room ${probeRoom} with maxParticipants=20...`);
  await svc.createRoom({ name: probeRoom, maxParticipants: 20, emptyTimeout: 60 });
  const rooms = await svc.listRooms([probeRoom]);
  console.log(`[SFU Probe] Verified LiveKit SFU room creation:`, {
    name: rooms[0]?.name,
    maxParticipants: rooms[0]?.maxParticipants,
  });
  await svc.deleteRoom(probeRoom);
  console.log('[SFU Probe] Cleaned up staging probe room.');
  console.log(
    '[SFU Media Load] To run full RTP media-plane load (50 rooms x 20 audio participants) against your staging SFU, run LiveKit CLI:\n' +
      `  for i in $(seq 1 50); do lk load-test --url "$LIVEKIT_URL" --api-key "$LIVEKIT_API_KEY" --api-secret "$LIVEKIT_API_SECRET" --room "test:load-$i" --audio-publishers 6 --subscribers 14 --duration 2m & done; wait`
  );
}

async function runBackend1000LoadTest() {
  // Ephemeral test-only signing credentials (never real production keys)
  const testApiKey = `APItest${crypto.randomBytes(6).toString('hex')}`;
  const testApiSecret = crypto.randomBytes(32).toString('hex');
  process.env.LIVEKIT_URL = 'wss://test-staging.livekit.local';
  process.env.LIVEKIT_API_KEY = testApiKey;
  process.env.LIVEKIT_API_SECRET = testApiSecret;

  const infra = new VoiceInfrastructureManager();
  const limits = getVoiceCapacityLimits();
  const rosters = new Map();

  const app = express();
  app.post('/api/livekit/webhook', express.raw({ type: '*/*', limit: '256kb' }), async (req, res) => {
    const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
    const result = await infra.verifyAndProcessWebhook(raw, req.headers.authorization);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.status(200).json(result);
  });

  app.use(express.json());
  app.post('/api/test/voice-token', async (req, res) => {
    const { roomId, uid, seated } = req.body || {};
    const existingRoster = rosters.get(roomId);
    const alreadyInRoom = Boolean(existingRoster?.has(uid));

    if (!alreadyInRoom) {
      const isOpeningNewRoom = !existingRoster || existingRoster.size === 0;
      if (isOpeningNewRoom && rosters.size >= limits.maxActiveRooms) {
        res.status(503).json({ ok: false, code: 'VOICE_CAPACITY_REACHED' });
        return;
      }
      if (existingRoster && existingRoster.size >= limits.maxParticipantsPerRoom) {
        res.status(409).json({ ok: false, code: 'ROOM_FULL' });
        return;
      }
      let total = 0;
      for (const r of rosters.values()) total += r.size;
      if (total >= limits.maxTotalParticipants) {
        res.status(503).json({ ok: false, code: 'VOICE_CAPACITY_REACHED' });
        return;
      }
    }

    const lkRoom = toLiveKitRoomName(roomId, 'testing');
    const canPublish = Boolean(seated);
    const token = new AccessToken(testApiKey, testApiSecret, {
      identity: uid,
      ttl: limits.tokenTtlSeconds,
    });
    token.addGrant({
      room: lkRoom,
      roomJoin: true,
      canPublish,
      canSubscribe: true,
      canPublishData: true,
    });
    const jwt = await token.toJwt();
    res.json({
      ok: true,
      roomName: lkRoom,
      canPublish,
      ttlSeconds: limits.tokenTtlSeconds,
      token: jwt,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (ws) => {
    let joinedRoom = null;
    let joinedUid = null;
    ws.on('message', (buf) => {
      const msg = JSON.parse(buf.toString('utf8'));
      if (msg.type === 'room:join') {
        const { roomId, uid } = msg;
        const existing = rosters.get(roomId);
        const already = Boolean(existing?.has(uid));
        if (!already) {
          if ((!existing || existing.size === 0) && rosters.size >= limits.maxActiveRooms) {
            ws.send(JSON.stringify({ type: 'error', code: 'VOICE_CAPACITY_REACHED' }));
            return;
          }
          if (existing && existing.size >= limits.maxParticipantsPerRoom) {
            ws.send(JSON.stringify({ type: 'error', code: 'ROOM_FULL' }));
            return;
          }
          let total = 0;
          for (const r of rosters.values()) total += r.size;
          if (total >= limits.maxTotalParticipants) {
            ws.send(JSON.stringify({ type: 'error', code: 'VOICE_CAPACITY_REACHED' }));
            return;
          }
        }
        if (!rosters.has(roomId)) rosters.set(roomId, new Set());
        rosters.get(roomId).add(uid);
        joinedRoom = roomId;
        joinedUid = uid;
        ws.send(JSON.stringify({ type: 'room:joined', roomId, count: rosters.get(roomId).size }));
      }
    });
    ws.on('close', () => {
      if (joinedRoom && joinedUid) {
        const r = rosters.get(joinedRoom);
        r?.delete(joinedUid);
        if (r && r.size === 0) rosters.delete(joinedRoom);
      }
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  const wsUrl = `ws://127.0.0.1:${port}/ws`;

  const sockets = [];
  const tokenLatenciesMs = [];
  const wsJoinLatenciesMs = [];
  const failures = [];

  try {
    const startAll = performance.now();

    // Step 1: Open 1,000 simultaneous WS connections across 50 rooms (20/room) + mint 1,000 short-lived tokens
    // Batch by 100 concurrent sockets so OS ephemeral port burst stays clean while holding all 1,000 open simultaneously
    for (let batchRoomStart = 0; batchRoomStart < TARGET_ROOMS; batchRoomStart += 5) {
      const batchPromises = [];
      for (let r = batchRoomStart; r < Math.min(TARGET_ROOMS, batchRoomStart + 5); r += 1) {
        const roomId = `loadroom-${String(r + 1).padStart(2, '0')}`;
        for (let u = 0; u < PARTICIPANTS_PER_ROOM; u += 1) {
          const uid = `u-${r + 1}-${u + 1}`;
          const seated = u < 6; // 6 seated speakers + 14 listeners per room
          batchPromises.push(
            (async () => {
              const t0 = performance.now();
              const resp = await fetch(`${baseUrl}/api/test/voice-token`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ roomId, uid, seated }),
              });
              const tokenMs = performance.now() - t0;
              tokenLatenciesMs.push(tokenMs);
              if (!resp.ok) {
                failures.push(`token ${uid} -> HTTP ${resp.status}`);
                return;
              }
              const data = await resp.json();
              const claims = decodeJwtPayload(data.token);
              const issuedRef = claims.iat ?? claims.nbf;
              const ttlSec = claims.exp - issuedRef;
              if (ttlSec !== 900) {
                failures.push(`token TTL mismatch for ${uid}: ${ttlSec}`);
              }
              if (claims.video?.room !== `test:${roomId}`) {
                failures.push(`room prefix mismatch for ${uid}: ${claims.video?.room}`);
              }
              if (Boolean(claims.video?.canPublish) !== seated) {
                failures.push(`strict publish claim mismatch for ${uid}`);
              }

              const w0 = performance.now();
              await new Promise((resolve, reject) => {
                const ws = new WebSocket(wsUrl);
                sockets.push(ws);
                ws.once('open', () => {
                  ws.send(JSON.stringify({ type: 'room:join', roomId, uid }));
                });
                ws.once('message', (msgBuf) => {
                  const parsed = JSON.parse(msgBuf.toString('utf8'));
                  if (parsed.type === 'room:joined') {
                    wsJoinLatenciesMs.push(performance.now() - w0);
                    resolve();
                  } else {
                    reject(new Error(`WS join failed for ${uid}: ${parsed.code || parsed.type}`));
                  }
                });
                ws.once('error', reject);
              });
            })()
          );
        }
      }
      await Promise.all(batchPromises);
    }

    // Verify exact concurrency held simultaneously
    const activeRoomsHeld = rosters.size;
    let activeUsersHeld = 0;
    for (const r of rosters.values()) activeUsersHeld += r.size;

    // Step 2: Boundary test — 21st participant in room 1 MUST be rejected with 409 ROOM_FULL
    const overflowUserResp = await fetch(`${baseUrl}/api/test/voice-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId: 'loadroom-01', uid: 'overflow-user-21', seated: false }),
    });
    const overflowUserJson = await overflowUserResp.json();
    const roomFullRejected = overflowUserResp.status === 409 && overflowUserJson.code === 'ROOM_FULL';

    // Step 3: Boundary test — 51st active room MUST be rejected with 503 VOICE_CAPACITY_REACHED
    const overflowRoomResp = await fetch(`${baseUrl}/api/test/voice-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId: 'loadroom-51', uid: 'overflow-room-user', seated: true }),
    });
    const overflowRoomJson = await overflowRoomResp.json();
    const maxRoomsRejected =
      overflowRoomResp.status === 503 && overflowRoomJson.code === 'VOICE_CAPACITY_REACHED';

    // Step 4: Verify LiveKit signed webhook ingestion (tampered -> 401, valid 50 rooms x 20 joins + duplicate idempotency)
    const tamperedResp = await fetch(`${baseUrl}/api/livekit/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/webhook+json', Authorization: 'invalid.jwt.token' },
      body: JSON.stringify({ id: 'evt-bad', event: 'room_started', room: { name: 'test:loadroom-01' } }),
    });
    const tamperedRejected = tamperedResp.status === 401;

    // Post signed participant_joined events across all 50 rooms x 20 users in batches
    const webhookLatenciesMs = [];
    for (let r = 0; r < TARGET_ROOMS; r += 1) {
      const lkRoom = `test:loadroom-${String(r + 1).padStart(2, '0')}`;
      const startBody = JSON.stringify({
        id: `evt-rs-${r + 1}`,
        event: 'room_started',
        createdAt: Math.floor(Date.now() / 1000),
        room: { name: lkRoom },
      });
      const startSig = await signLiveKitWebhook(testApiKey, testApiSecret, startBody);
      await fetch(`${baseUrl}/api/livekit/webhook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/webhook+json', Authorization: startSig },
        body: startBody,
      });

      await Promise.all(
        Array.from({ length: PARTICIPANTS_PER_ROOM }, async (_, u) => {
          const body = JSON.stringify({
            id: `evt-pj-${r + 1}-${u + 1}`,
            event: 'participant_joined',
            createdAt: Math.floor(Date.now() / 1000),
            room: { name: lkRoom },
            participant: { identity: `u-${r + 1}-${u + 1}` },
          });
          const sig = await signLiveKitWebhook(testApiKey, testApiSecret, body);
          const wh0 = performance.now();
          const res = await fetch(`${baseUrl}/api/livekit/webhook`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/webhook+json', Authorization: sig },
            body,
          });
          webhookLatenciesMs.push(performance.now() - wh0);
          if (!res.ok) failures.push(`webhook join failed HTTP ${res.status}`);
        })
      );
    }

    // Duplicate webhook idempotency check
    const dupBody = JSON.stringify({
      id: 'evt-pj-1-1',
      event: 'participant_joined',
      createdAt: Math.floor(Date.now() / 1000),
      room: { name: 'test:loadroom-01' },
      participant: { identity: 'u-1-1' },
    });
    const dupSig = await signLiveKitWebhook(testApiKey, testApiSecret, dupBody);
    const dupRes = await fetch(`${baseUrl}/api/livekit/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/webhook+json', Authorization: dupSig },
      body: dupBody,
    });
    const dupJson = await dupRes.json();
    const duplicateHandled = dupRes.status === 200 && dupJson.duplicate === true;

    const snapAtPeak = infra.getSnapshot({
      wsRooms: Array.from(rosters.entries()).map(([roomId, set]) => ({ roomId, participants: set.size })),
      turnConfigured: true,
    });

    const mem = process.memoryUsage();
    const totalElapsedMs = Math.round(performance.now() - startAll);

    tokenLatenciesMs.sort((a, b) => a - b);
    wsJoinLatenciesMs.sort((a, b) => a - b);
    webhookLatenciesMs.sort((a, b) => a - b);

    const passed =
      failures.length === 0 &&
      activeRoomsHeld === TARGET_ROOMS &&
      activeUsersHeld === TARGET_PARTICIPANTS &&
      snapAtPeak.live.sfuTrackedRooms === TARGET_ROOMS &&
      snapAtPeak.live.sfuTrackedParticipants === TARGET_PARTICIPANTS &&
      roomFullRejected &&
      maxRoomsRejected &&
      tamperedRejected &&
      duplicateHandled &&
      snapAtPeak.alerts.some((a) => a.category === 'capacity');

    const report = {
      status: passed ? 'PASS' : 'FAIL',
      scope: 'Backend signaling, 1,000-WS concurrency, 15m strict tokens, capacity caps & signed webhooks (VOICE_ENV=testing)',
      note: 'Media-plane RTP capacity requires running --livekit-sfu --confirm-cloud-usage against a staging LiveKit Cloud/SFU cluster.',
      concurrency: {
        targetRooms: TARGET_ROOMS,
        targetParticipantsPerRoom: PARTICIPANTS_PER_ROOM,
        targetTotalParticipants: TARGET_PARTICIPANTS,
        activeRoomsHeldSimultaneously: activeRoomsHeld,
        activeParticipantsHeldSimultaneously: activeUsersHeld,
        sfuWebhookTrackedRooms: snapAtPeak.live.sfuTrackedRooms,
        sfuWebhookTrackedParticipants: snapAtPeak.live.sfuTrackedParticipants,
      },
      guardrails: {
        roomFull21stUserRejected409: roomFullRejected,
        maxRooms51stRoomRejected503: maxRoomsRejected,
        tamperedWebhookRejected401: tamperedRejected,
        duplicateWebhookIdempotent: duplicateHandled,
        capacityAlertsFired: snapAtPeak.alerts.length,
      },
      latencyMs: {
        tokenMint: {
          count: tokenLatenciesMs.length,
          p50: percentile(tokenLatenciesMs, 50),
          p95: percentile(tokenLatenciesMs, 95),
          p99: percentile(tokenLatenciesMs, 99),
        },
        wsRoomJoin: {
          count: wsJoinLatenciesMs.length,
          p50: percentile(wsJoinLatenciesMs, 50),
          p95: percentile(wsJoinLatenciesMs, 95),
          p99: percentile(wsJoinLatenciesMs, 99),
        },
        signedWebhook: {
          count: webhookLatenciesMs.length,
          p50: percentile(webhookLatenciesMs, 50),
          p95: percentile(webhookLatenciesMs, 95),
          p99: percentile(webhookLatenciesMs, 99),
        },
      },
      resources: {
        totalElapsedMs,
        rssMb: Math.round((mem.rss / (1024 * 1024)) * 10) / 10,
        heapUsedMb: Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10,
      },
      failures: failures.slice(0, 10),
    };

    console.log(JSON.stringify(report, null, 2));
    if (!passed) {
      process.exitCode = 1;
    }
  } finally {
    for (const ws of sockets) {
      try {
        ws.terminate();
      } catch {
        // ignore
      }
    }
    infra.shutdown();
    await new Promise((resolve) => wss.close(() => server.close(resolve)));
  }
}

if (isSfuMode) {
  void runStagingSfuVerification();
} else {
  void runBackend1000LoadTest();
}
