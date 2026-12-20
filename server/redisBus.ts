import crypto from 'crypto';
import net from 'net';
import tls from 'tls';

export interface RedisBusMetrics {
  enabled: boolean;
  connected: boolean;
  mode: 'redis' | 'local-memory';
  instanceId: string;
  publishedCount: number;
  receivedCount: number;
  reconnectCount: number;
  lastError: string | null;
  lastPingMs: number | null;
}

export type RedisPubSubEnvelope = {
  origin: string;
  channel: string;
  payload: unknown;
  ts: number;
};

type ParsedResp = { value: unknown; bytesConsumed: number } | null;

function parseRespValue(buf: Buffer, offset = 0): ParsedResp {
  if (offset >= buf.length) return null;
  const prefix = buf[offset];
  const crlfIdx = buf.indexOf('\r\n', offset);
  if (crlfIdx === -1) return null;

  // Simple String (+) or Error (-)
  if (prefix === 0x2b || prefix === 0x2d) {
    const str = buf.toString('utf8', offset + 1, crlfIdx);
    return {
      value: prefix === 0x2d ? new Error(str) : str,
      bytesConsumed: crlfIdx + 2 - offset,
    };
  }

  // Integer (:)
  if (prefix === 0x3a) {
    const num = Number(buf.toString('utf8', offset + 1, crlfIdx));
    return { value: num, bytesConsumed: crlfIdx + 2 - offset };
  }

  // Bulk String ($)
  if (prefix === 0x24) {
    const len = Number(buf.toString('utf8', offset + 1, crlfIdx));
    if (len === -1) {
      return { value: null, bytesConsumed: crlfIdx + 2 - offset };
    }
    const bodyStart = crlfIdx + 2;
    const bodyEnd = bodyStart + len;
    if (buf.length < bodyEnd + 2) return null;
    const str = buf.toString('utf8', bodyStart, bodyEnd);
    return { value: str, bytesConsumed: bodyEnd + 2 - offset };
  }

  // Array (*)
  if (prefix === 0x2a) {
    const count = Number(buf.toString('utf8', offset + 1, crlfIdx));
    if (count === -1) {
      return { value: null, bytesConsumed: crlfIdx + 2 - offset };
    }
    const items: unknown[] = [];
    let cursor = crlfIdx + 2;
    for (let i = 0; i < count; i += 1) {
      const next = parseRespValue(buf, cursor);
      if (!next) return null;
      items.push(next.value);
      cursor += next.bytesConsumed;
    }
    return { value: items, bytesConsumed: cursor - offset };
  }

  return null;
}

function encodeRespCommand(args: Array<string | number>): Buffer {
  const parts: Buffer[] = [Buffer.from(`*${args.length}\r\n`, 'utf8')];
  for (const arg of args) {
    const str = String(arg);
    const byteLen = Buffer.byteLength(str, 'utf8');
    parts.push(Buffer.from(`$${byteLen}\r\n`, 'utf8'));
    parts.push(Buffer.from(str, 'utf8'));
    parts.push(Buffer.from('\r\n', 'utf8'));
  }
  return Buffer.concat(parts);
}

interface ParsedRedisUrl {
  host: string;
  port: number;
  password: string | null;
  username: string | null;
  db: number;
  useTls: boolean;
}

function parseRedisUrl(raw: string): ParsedRedisUrl | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'redis:' && u.protocol !== 'rediss:') return null;
    const dbNum = u.pathname && u.pathname.length > 1 ? Number(u.pathname.slice(1)) : 0;
    return {
      host: u.hostname || '127.0.0.1',
      port: u.port ? Number(u.port) : 6379,
      password: u.password ? decodeURIComponent(u.password) : null,
      username: u.username ? decodeURIComponent(u.username) : null,
      db: Number.isFinite(dbNum) && dbNum >= 0 ? dbNum : 0,
      useTls: u.protocol === 'rediss:',
    };
  } catch {
    return null;
  }
}

class LightweightRedisSocket {
  private socket: net.Socket | tls.TLSSocket | null = null;
  private rxBuf: Buffer = Buffer.alloc(0);
  private pendingQueue: Array<{
    resolve: (v: unknown) => void;
    reject: (err: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }> = [];
  private connected = false;
  private closed = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;

  constructor(
    private readonly cfg: ParsedRedisUrl,
    private readonly isSubscriber: boolean,
    private readonly onPubSubMessage?: (channel: string, message: string) => void,
    private readonly onStateChange?: (connected: boolean, err?: string | null) => void,
    private readonly onReady?: () => void
  ) {}

  public start() {
    this.closed = false;
    this.connect();
  }

  public isConnected() {
    return this.connected;
  }

  private connect() {
    if (this.closed) return;
    if (this.socket) {
      try {
        this.socket.destroy();
      } catch {
        // ignore
      }
      this.socket = null;
    }

    const onConnect = () => {
      this.rxBuf = Buffer.alloc(0);
      void this.bootstrapConnection();
    };

    const sock = this.cfg.useTls
      ? tls.connect({ host: this.cfg.host, port: this.cfg.port, servername: this.cfg.host }, onConnect)
      : net.createConnection({ host: this.cfg.host, port: this.cfg.port }, onConnect);

    sock.setKeepAlive(true, 15_000);
    sock.setNoDelay(true);
    this.socket = sock;

    sock.on('data', (chunk: Buffer) => {
      this.rxBuf = this.rxBuf.length ? Buffer.concat([this.rxBuf, chunk]) : chunk;
      this.drainBuffer();
    });

    sock.on('error', (err) => {
      this.onStateChange?.(false, err.message);
    });

    sock.on('close', () => {
      this.connected = false;
      this.flushPendingWithError(new Error('Redis socket closed'));
      this.onStateChange?.(false);
      if (!this.closed) {
        this.scheduleReconnect();
      }
    });
  }

  private async bootstrapConnection() {
    try {
      if (this.cfg.password) {
        if (this.cfg.username) {
          await this.sendCommand(['AUTH', this.cfg.username, this.cfg.password]);
        } else {
          await this.sendCommand(['AUTH', this.cfg.password]);
        }
      }
      if (this.cfg.db > 0) {
        await this.sendCommand(['SELECT', this.cfg.db]);
      }
      this.connected = true;
      this.reconnectAttempts = 0;
      this.onStateChange?.(true, null);
      this.onReady?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Redis auth failed';
      this.onStateChange?.(false, msg);
      try {
        this.socket?.destroy();
      } catch {
        // ignore
      }
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || this.closed) return;
    const delay = Math.min(15_000, Math.round(500 * Math.pow(1.6, this.reconnectAttempts)));
    this.reconnectAttempts = Math.min(10, this.reconnectAttempts + 1);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
    this.reconnectTimer.unref();
  }

  private drainBuffer() {
    while (this.rxBuf.length > 0) {
      const parsed = parseRespValue(this.rxBuf, 0);
      if (!parsed) break;
      this.rxBuf = this.rxBuf.subarray(parsed.bytesConsumed);
      const val = parsed.value;

      // Handle Pub/Sub push array: ['message', channel, payload]
      if (
        this.isSubscriber &&
        Array.isArray(val) &&
        val[0] === 'message' &&
        typeof val[1] === 'string' &&
        typeof val[2] === 'string'
      ) {
        this.onPubSubMessage?.(val[1], val[2]);
        continue;
      }

      if (
        this.isSubscriber &&
        Array.isArray(val) &&
        (val[0] === 'subscribe' || val[0] === 'unsubscribe')
      ) {
        if (this.pendingQueue.length > 0) {
          const next = this.pendingQueue.shift()!;
          clearTimeout(next.timer);
          next.resolve(val);
        }
        continue;
      }

      const pending = this.pendingQueue.shift();
      if (pending) {
        clearTimeout(pending.timer);
        if (val instanceof Error) pending.reject(val);
        else pending.resolve(val);
      }
    }
  }

  private flushPendingWithError(err: Error) {
    while (this.pendingQueue.length > 0) {
      const p = this.pendingQueue.shift()!;
      clearTimeout(p.timer);
      p.reject(err);
    }
  }

  public sendCommand(args: Array<string | number>, timeoutMs = 4000): Promise<unknown> {
    if (!this.socket || this.socket.destroyed) {
      return Promise.reject(new Error('Redis not connected'));
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.pendingQueue.findIndex((p) => p.resolve === resolve);
        if (idx >= 0) this.pendingQueue.splice(idx, 1);
        reject(new Error(`Redis command timeout (${args[0]})`));
      }, timeoutMs);
      this.pendingQueue.push({ resolve, reject, timer });
      try {
        this.socket!.write(encodeRespCommand(args));
      } catch (err) {
        clearTimeout(timer);
        this.pendingQueue.pop();
        reject(err instanceof Error ? err : new Error('Redis write error'));
      }
    });
  }

  public close() {
    this.closed = true;
    this.connected = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.flushPendingWithError(new Error('Redis client shut down'));
    try {
      this.socket?.end();
      this.socket?.destroy();
    } catch {
      // ignore
    }
    this.socket = null;
  }
}

/**
 * Production Redis Pub/Sub & ephemeral cache bus with zero third-party dependency overhead.
 * - Uses REDIS_URL (redis:// or rediss://) when configured for multi-instance fan-out,
 *   seat/presence sync, gifting broadcasts, and PK state caching.
 * - Automatically falls back to single-instance local mode when REDIS_URL is unset so
 *   development and single-container deployments stay 100% functional without errors.
 */
export class RedisRealtimeBus {
  public readonly instanceId: string = `zayro-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
  private readonly cfg: ParsedRedisUrl | null;
  private cmdClient: LightweightRedisSocket | null = null;
  private subClient: LightweightRedisSocket | null = null;
  private subscribers = new Map<string, Set<(envelope: RedisPubSubEnvelope) => void>>();
  private cmdConnected = false;
  private subConnected = false;
  private publishedCount = 0;
  private receivedCount = 0;
  private reconnectCount = 0;
  private lastError: string | null = null;
  private lastPingMs: number | null = null;
  private pingInterval: ReturnType<typeof setInterval> | null = null;

  constructor(redisUrl = process.env.REDIS_URL || '') {
    const trimmed = redisUrl.trim();
    this.cfg =
      trimmed && !/^(MY_|YOUR_|EXAMPLE_|placeholder)/i.test(trimmed)
        ? parseRedisUrl(trimmed)
        : null;
  }

  public isEnabled(): boolean {
    return this.cfg !== null;
  }

  public isConnected(): boolean {
    return Boolean(this.cfg && this.cmdConnected && this.subConnected);
  }

  public start(): void {
    if (!this.cfg || this.cmdClient) return;

    this.cmdClient = new LightweightRedisSocket(
      this.cfg,
      false,
      undefined,
      (connected, err) => {
        if (!connected && this.cmdConnected) this.reconnectCount += 1;
        this.cmdConnected = connected;
        if (err) this.lastError = err;
      },
      () => {
        console.log(`[RedisBus] Command connection ready (${this.cfg!.host}:${this.cfg!.port})`);
      }
    );

    this.subClient = new LightweightRedisSocket(
      this.cfg,
      true,
      (channel, raw) => {
        try {
          const env = JSON.parse(raw) as RedisPubSubEnvelope;
          if (!env || env.origin === this.instanceId) return; // Ignore self-published echoes
          this.receivedCount += 1;
          const handlers = this.subscribers.get(channel);
          if (!handlers) return;
          for (const fn of handlers) {
            try {
              fn(env);
            } catch {
              // isolate listener errors
            }
          }
        } catch {
          // ignore malformed pub/sub message
        }
      },
      (connected, err) => {
        if (!connected && this.subConnected) this.reconnectCount += 1;
        this.subConnected = connected;
        if (err) this.lastError = err;
      },
      () => {
        // Re-subscribe all channels on connect/reconnect
        const channels = Array.from(this.subscribers.keys());
        if (channels.length > 0 && this.subClient) {
          void this.subClient.sendCommand(['SUBSCRIBE', ...channels]).catch(() => {});
        }
        console.log(`[RedisBus] Pub/Sub subscriber ready (${channels.length} channels)`);
      }
    );

    this.cmdClient.start();
    this.subClient.start();

    this.pingInterval = setInterval(() => {
      if (!this.cmdClient?.isConnected()) return;
      const t0 = performance.now();
      void this.cmdClient
        .sendCommand(['PING'], 3000)
        .then(() => {
          this.lastPingMs = Math.round((performance.now() - t0) * 10) / 10;
          this.lastError = null;
        })
        .catch((err) => {
          this.lastError = err instanceof Error ? err.message : 'Redis ping failed';
        });
    }, 20_000);
    this.pingInterval.unref();
  }

  public subscribe(channel: string, handler: (envelope: RedisPubSubEnvelope) => void): () => void {
    let set = this.subscribers.get(channel);
    const isNewChannel = !set;
    if (!set) {
      set = new Set();
      this.subscribers.set(channel, set);
    }
    set.add(handler);
    if (isNewChannel && this.subClient?.isConnected()) {
      void this.subClient.sendCommand(['SUBSCRIBE', channel]).catch(() => {});
    }
    return () => {
      const cur = this.subscribers.get(channel);
      if (!cur) return;
      cur.delete(handler);
      if (cur.size === 0) {
        this.subscribers.delete(channel);
        if (this.subClient?.isConnected()) {
          void this.subClient.sendCommand(['UNSUBSCRIBE', channel]).catch(() => {});
        }
      }
    };
  }

  public async publish(channel: string, payload: unknown): Promise<boolean> {
    if (!this.cmdClient?.isConnected()) return false;
    const envelope: RedisPubSubEnvelope = {
      origin: this.instanceId,
      channel,
      payload,
      ts: Date.now(),
    };
    try {
      await this.cmdClient.sendCommand(['PUBLISH', channel, JSON.stringify(envelope)], 2500);
      this.publishedCount += 1;
      return true;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Redis publish error';
      return false;
    }
  }

  public async get(key: string): Promise<string | null> {
    if (!this.cmdClient?.isConnected()) return null;
    try {
      const val = await this.cmdClient.sendCommand(['GET', key], 2500);
      return typeof val === 'string' ? val : null;
    } catch {
      return null;
    }
  }

  public async set(key: string, value: string, ttlSec?: number): Promise<boolean> {
    if (!this.cmdClient?.isConnected()) return false;
    try {
      const args: Array<string | number> =
        ttlSec && ttlSec > 0 ? ['SET', key, value, 'EX', Math.floor(ttlSec)] : ['SET', key, value];
      await this.cmdClient.sendCommand(args, 2500);
      return true;
    } catch {
      return false;
    }
  }

  public async del(key: string): Promise<boolean> {
    if (!this.cmdClient?.isConnected()) return false;
    try {
      await this.cmdClient.sendCommand(['DEL', key], 2500);
      return true;
    } catch {
      return false;
    }
  }

  public async incrWithExpire(key: string, windowSec: number): Promise<number | null> {
    if (!this.cmdClient?.isConnected()) return null;
    try {
      const count = Number(await this.cmdClient.sendCommand(['INCR', key], 1500));
      if (count === 1) {
        await this.cmdClient.sendCommand(['EXPIRE', key, Math.max(1, Math.floor(windowSec))], 1500);
      }
      return Number.isFinite(count) ? count : null;
    } catch {
      return null;
    }
  }

  public getMetrics(): RedisBusMetrics {
    return {
      enabled: this.isEnabled(),
      connected: this.isConnected(),
      mode: this.isConnected() ? 'redis' : 'local-memory',
      instanceId: this.instanceId,
      publishedCount: this.publishedCount,
      receivedCount: this.receivedCount,
      reconnectCount: this.reconnectCount,
      lastError: this.lastError,
      lastPingMs: this.lastPingMs,
    };
  }

  public shutdown(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
    this.cmdClient?.close();
    this.subClient?.close();
    this.cmdClient = null;
    this.subClient = null;
  }
}

export const redisBus = new RedisRealtimeBus();
