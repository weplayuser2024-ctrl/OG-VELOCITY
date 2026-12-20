import { RoomServiceClient, WebhookReceiver } from 'livekit-server-sdk';
import { ensureTableWithAdminFallback, pool } from '../src/db/index.ts';

interface VerifiedLiveKitWebhookEvent {
  event: string;
  id?: string;
  createdAt?: bigint | number | string;
  room?: { name?: string };
  participant?: { identity?: string };
}

export type VoiceEnvironment = 'development' | 'testing' | 'production';
export type LiveKitPlanTier = 'self_hosted' | 'build' | 'ship' | 'scale';

export interface VoiceCapacityLimits {
  maxActiveRooms: number;
  maxParticipantsPerRoom: number;
  maxTotalParticipants: number;
  tokenTtlSeconds: number;
  tokenRefreshAfterMs: number;
}

export interface LiveKitServerConfig {
  configured: boolean;
  missing: string[];
  url: string;
  httpHost: string;
  internalUrlUsed: boolean;
  apiKey: string;
  apiSecret: string;
  isLiveKitCloud: boolean;
  builtinTurnEnabled: boolean;
  voiceEnv: VoiceEnvironment;
  roomPrefix: string;
}

export interface VoiceAlertRecord {
  id: string;
  key: string;
  severity: 'warning' | 'high' | 'critical';
  category: 'budget' | 'capacity' | 'webhook';
  message: string;
  currentValue: number;
  thresholdValue: number;
  pct: number;
  at: string;
}

export interface VoiceUsageSnapshot {
  voiceEnv: VoiceEnvironment;
  roomPrefix: string;
  monthKey: string;
  provider: 'livekit' | 'agora' | 'webrtc';
  livekitConfigured: boolean;
  isLiveKitCloud: boolean;
  turnConfigured: boolean;
  managedTurnAvailable: boolean;
  limits: VoiceCapacityLimits;
  live: {
    activeRooms: number;
    activeParticipants: number;
    sfuTrackedRooms: number;
    sfuTrackedParticipants: number;
    roomUtilizationPct: number;
    participantUtilizationPct: number;
    peakConcurrentRooms: number;
    peakConcurrentParticipants: number;
    perRoomOccupancy: Array<{
      roomId: string;
      participants: number;
      sfuParticipants: number;
      maxParticipants: number;
    }>;
  };
  webhooks: {
    verifiedEventsTotal: number;
    rejectedEventsTotal: number;
    lastEventAt: string | null;
    lastEventType: string | null;
    recentEvents: Array<{
      id: string;
      event: string;
      roomId: string | null;
      identity: string | null;
      at: string;
    }>;
  };
  usage: {
    planTier: LiveKitPlanTier;
    monthlyBudgetUsd: number;
    participantMinutesCompleted: number;
    participantMinutesLiveAccrued: number;
    participantMinutesTotal: number;
    estimatedBandwidthGb: number;
    basePlanFeeUsd: number;
    includedMinutes: number;
    overageMinutes: number;
    estimatedOverageUsd: number;
    estimatedMonthlyCostUsd: number;
    budgetUtilizationPct: number;
    alertWebhookConfigured: boolean;
  };
  alerts: VoiceAlertRecord[];
}

export interface WebhookReconciliationHooks {
  onParticipantLeft?: (appRoomId: string, identity: string) => void;
  onRoomFinished?: (appRoomId: string) => void;
}

const PLAN_PRICING: Record<
  LiveKitPlanTier,
  { baseMonthlyUsd: number; includedMinutes: number; overagePerMinuteUsd: number; includedGb: number }
> = {
  self_hosted: { baseMonthlyUsd: 0, includedMinutes: 0, overagePerMinuteUsd: 0, includedGb: 0 },
  build: { baseMonthlyUsd: 0, includedMinutes: 5_000, overagePerMinuteUsd: 0, includedGb: 50 },
  ship: { baseMonthlyUsd: 50, includedMinutes: 150_000, overagePerMinuteUsd: 0.0005, includedGb: 250 },
  scale: { baseMonthlyUsd: 500, includedMinutes: 1_500_000, overagePerMinuteUsd: 0.0004, includedGb: 3_000 },
};

// Adaptive 28 kbps mono Opus audio averages ~0.21 MB per participant-minute (~12.6 MB/hr)
const ESTIMATED_MB_PER_PARTICIPANT_MINUTE = 0.21;

function isPlaceholder(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return true;
  return /^(MY_|YOUR_|EXAMPLE_|<|change-me|placeholder)/i.test(trimmed);
}

export function getVoiceEnvironment(): VoiceEnvironment {
  const raw = String(process.env.VOICE_ENV || '').trim().toLowerCase();
  if (raw === 'prod' || raw === 'production') return 'production';
  if (raw === 'test' || raw === 'testing' || raw === 'staging') return 'testing';
  if (raw === 'dev' || raw === 'development') return 'development';
  return process.env.NODE_ENV === 'production' ? 'production' : 'development';
}

export function getVoiceRoomPrefix(env: VoiceEnvironment = getVoiceEnvironment()): string {
  if (env === 'production') return 'prod';
  if (env === 'testing') return 'test';
  return 'dev';
}

export function toLiveKitRoomName(appRoomId: string, env: VoiceEnvironment = getVoiceEnvironment()): string {
  const cleanId = String(appRoomId || '').trim();
  if (!cleanId) return '';
  if (/^(dev|test|prod):/.test(cleanId)) return cleanId;
  return `${getVoiceRoomPrefix(env)}:${cleanId}`;
}

export function fromLiveKitRoomName(lkRoomName: string): {
  env: VoiceEnvironment | null;
  appRoomId: string;
} {
  const raw = String(lkRoomName || '').trim();
  const match = raw.match(/^(dev|test|prod):(.+)$/);
  if (!match) {
    return { env: null, appRoomId: raw };
  }
  const prefix = match[1];
  const env: VoiceEnvironment =
    prefix === 'prod' ? 'production' : prefix === 'test' ? 'testing' : 'development';
  return { env, appRoomId: match[2] };
}

export function getVoiceCapacityLimits(): VoiceCapacityLimits {
  const parseClamped = (raw: string | undefined, fallback: number, min: number, max: number) => {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
    return Math.min(max, Math.max(min, Math.floor(parsed)));
  };
  const maxActiveRooms = parseClamped(process.env.VOICE_MAX_ROOMS, 60, 1, 500);
  const maxParticipantsPerRoom = parseClamped(process.env.VOICE_MAX_PARTICIPANTS_PER_ROOM, 25, 2, 100);
  const maxTotalParticipants = parseClamped(
    process.env.VOICE_MAX_TOTAL_PARTICIPANTS,
    Math.min(1500, maxActiveRooms * maxParticipantsPerRoom),
    maxParticipantsPerRoom,
    10_000
  );
  const tokenTtlSeconds = parseClamped(process.env.VOICE_TOKEN_TTL_SEC, 900, 300, 3600);
  const tokenRefreshAfterMs = Math.max(60_000, (tokenTtlSeconds - 180) * 1000);
  return {
    maxActiveRooms,
    maxParticipantsPerRoom,
    maxTotalParticipants,
    tokenTtlSeconds,
    tokenRefreshAfterMs,
  };
}

export function getLiveKitConfig(): LiveKitServerConfig {
  const voiceEnv = getVoiceEnvironment();
  const roomPrefix = getVoiceRoomPrefix(voiceEnv);
  const rawUrl = (process.env.LIVEKIT_URL?.trim() || '').replace(/\/+$/, '');
  const url = /^https:\/\//i.test(rawUrl)
    ? rawUrl.replace(/^https:\/\//i, 'wss://')
    : /^http:\/\//i.test(rawUrl)
      ? rawUrl.replace(/^http:\/\//i, 'ws://')
      : rawUrl;
  const rawInternalUrl = (process.env.LIVEKIT_INTERNAL_URL?.trim() || '').replace(/\/+$/, '');
  const hasValidInternalUrl =
    !isPlaceholder(rawInternalUrl) && /^(wss?|https?):\/\//i.test(rawInternalUrl);
  const httpHost = hasValidInternalUrl
    ? rawInternalUrl.replace(/^wss:\/\//i, 'https://').replace(/^ws:\/\//i, 'http://')
    : url.replace(/^wss:\/\//i, 'https://').replace(/^ws:\/\//i, 'http://');
  const apiKey = process.env.LIVEKIT_API_KEY?.trim() || '';
  const apiSecret = process.env.LIVEKIT_API_SECRET?.trim() || '';
  const isLiveKitCloud = /livekit\.cloud/i.test(url);
  const builtinTurnRaw = String(process.env.LIVEKIT_BUILTIN_TURN_ENABLED || '').trim().toLowerCase();
  const builtinTurnEnabled =
    isLiveKitCloud || builtinTurnRaw === 'true' || builtinTurnRaw === '1' || builtinTurnRaw === 'yes';

  const missing: string[] = [];
  if (isPlaceholder(rawUrl) || !/^(wss?|https?):\/\//i.test(rawUrl)) {
    missing.push('LIVEKIT_URL');
  }
  if (isPlaceholder(apiKey)) {
    missing.push('LIVEKIT_API_KEY');
  }
  if (isPlaceholder(apiSecret)) {
    missing.push('LIVEKIT_API_SECRET');
  }

  return {
    configured: missing.length === 0,
    missing,
    url,
    httpHost,
    internalUrlUsed: hasValidInternalUrl,
    apiKey,
    apiSecret,
    isLiveKitCloud,
    builtinTurnEnabled,
    voiceEnv,
    roomPrefix,
  };
}

function getCurrentMonthKey(now = new Date()): string {
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}`;
}

function getPlanTier(): LiveKitPlanTier {
  const raw = String(process.env.VOICE_PLAN_TIER || '').trim().toLowerCase();
  if (raw === 'self_hosted' || raw === 'self-hosted' || raw === 'selfhosted' || raw === 'vps') {
    return 'self_hosted';
  }
  if (raw === 'build' || raw === 'ship' || raw === 'scale') return raw;
  const lk = getLiveKitConfig();
  return lk.configured && !lk.isLiveKitCloud ? 'self_hosted' : 'ship';
}

function getMonthlyBudgetUsd(): number {
  const parsed = Number(process.env.VOICE_MONTHLY_BUDGET_USD);
  if (Number.isFinite(parsed) && parsed > 0) {
    return Math.round(parsed * 100) / 100;
  }
  return 100;
}

function validateSafeAlertWebhookUrl(rawUrl: string): URL | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || isPlaceholder(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      /^0\./.test(host)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export class VoiceInfrastructureManager {
  private cachedRoomService: { key: string; client: RoomServiceClient } | null = null;
  private ensuredRoomsCache = new Map<string, number>();
  private processedWebhookIds = new Set<string>();
  private sfuRooms = new Map<string, Map<string, { joinedAtMs: number; tracksPublished: number }>>();
  private monthKey = getCurrentMonthKey();
  private completedParticipantMinutes = 0;
  private peakConcurrentRooms = 0;
  private peakConcurrentParticipants = 0;
  private verifiedWebhookCount = 0;
  private rejectedWebhookCount = 0;
  private lastWebhookAt: string | null = null;
  private lastWebhookEvent: string | null = null;
  private recentWebhookEvents: Array<{
    id: string;
    event: string;
    roomId: string | null;
    identity: string | null;
    at: string;
  }> = [];
  private alerts: VoiceAlertRecord[] = [];
  private alertCooldowns = new Map<string, number>();
  private dbInitialized = false;
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private pendingDbDirty = false;
  private hooks: WebhookReconciliationHooks = {};

  constructor() {
    if (process.env.NODE_ENV !== 'test') {
      void this.initPersistence();
      this.flushTimer = setInterval(() => {
        if (this.pendingDbDirty) {
          void this.flushUsageToDb();
        }
      }, 60_000);
      this.flushTimer.unref?.();
    }
  }

  public setHooks(hooks: WebhookReconciliationHooks) {
    this.hooks = hooks;
  }

  public shutdown() {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
  }

  private async initPersistence() {
    if (this.dbInitialized) return;
    try {
      await ensureTableWithAdminFallback(
        'voice_usage_monthly',
        `
        CREATE TABLE IF NOT EXISTS public.voice_usage_monthly (
          month_key TEXT NOT NULL,
          voice_env TEXT NOT NULL,
          participant_minutes DOUBLE PRECISION NOT NULL DEFAULT 0,
          peak_concurrent_rooms INTEGER NOT NULL DEFAULT 0,
          peak_concurrent_participants INTEGER NOT NULL DEFAULT 0,
          verified_webhooks INTEGER NOT NULL DEFAULT 0,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (month_key, voice_env)
        )
      `
      );
      this.dbInitialized = true;
      const env = getVoiceEnvironment();
      const res = await pool.query<{
        participant_minutes: number;
        peak_concurrent_rooms: number;
        peak_concurrent_participants: number;
        verified_webhooks: number;
      }>(
        `SELECT participant_minutes, peak_concurrent_rooms, peak_concurrent_participants, verified_webhooks
         FROM voice_usage_monthly
         WHERE month_key = $1 AND voice_env = $2`,
        [this.monthKey, env]
      );
      if (res.rows[0]) {
        this.completedParticipantMinutes = Math.max(
          this.completedParticipantMinutes,
          Number(res.rows[0].participant_minutes || 0)
        );
        this.peakConcurrentRooms = Math.max(
          this.peakConcurrentRooms,
          Number(res.rows[0].peak_concurrent_rooms || 0)
        );
        this.peakConcurrentParticipants = Math.max(
          this.peakConcurrentParticipants,
          Number(res.rows[0].peak_concurrent_participants || 0)
        );
        this.verifiedWebhookCount = Math.max(
          this.verifiedWebhookCount,
          Number(res.rows[0].verified_webhooks || 0)
        );
      }
    } catch {
      // Non-fatal if DB is unavailable during isolated unit/load tests
    }
  }

  private async flushUsageToDb() {
    if (!this.dbInitialized) {
      await this.initPersistence();
    }
    if (!this.dbInitialized) return;
    this.pendingDbDirty = false;
    const env = getVoiceEnvironment();
    try {
      await pool.query(
        `INSERT INTO voice_usage_monthly (
           month_key, voice_env, participant_minutes, peak_concurrent_rooms, peak_concurrent_participants, verified_webhooks, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6, NOW())
         ON CONFLICT (month_key, voice_env) DO UPDATE SET
           participant_minutes = GREATEST(voice_usage_monthly.participant_minutes, EXCLUDED.participant_minutes),
           peak_concurrent_rooms = GREATEST(voice_usage_monthly.peak_concurrent_rooms, EXCLUDED.peak_concurrent_rooms),
           peak_concurrent_participants = GREATEST(voice_usage_monthly.peak_concurrent_participants, EXCLUDED.peak_concurrent_participants),
           verified_webhooks = GREATEST(voice_usage_monthly.verified_webhooks, EXCLUDED.verified_webhooks),
           updated_at = NOW()`,
        [
          this.monthKey,
          env,
          Math.round(this.completedParticipantMinutes * 100) / 100,
          this.peakConcurrentRooms,
          this.peakConcurrentParticipants,
          this.verifiedWebhookCount,
        ]
      );
    } catch {
      // Keep running with in-memory metering if DB flush temporarily fails
    }
  }

  private rolloverMonthIfNeeded() {
    const current = getCurrentMonthKey();
    if (current !== this.monthKey) {
      this.monthKey = current;
      this.completedParticipantMinutes = 0;
      this.peakConcurrentRooms = 0;
      this.peakConcurrentParticipants = 0;
      this.verifiedWebhookCount = 0;
      this.pendingDbDirty = true;
    }
  }

  public getRoomServiceClient(): RoomServiceClient | null {
    const lk = getLiveKitConfig();
    if (!lk.configured) return null;
    const cacheKey = `${lk.httpHost}|${lk.apiKey}`;
    if (!this.cachedRoomService || this.cachedRoomService.key !== cacheKey) {
      this.cachedRoomService = {
        key: cacheKey,
        client: new RoomServiceClient(lk.httpHost, lk.apiKey, lk.apiSecret),
      };
    }
    return this.cachedRoomService.client;
  }

  public async ensureLiveKitRoom(appRoomId: string): Promise<{ ensured: boolean; livekitRoomName: string }> {
    const lk = getLiveKitConfig();
    const lkRoomName = toLiveKitRoomName(appRoomId, lk.voiceEnv);
    if (!lk.configured) {
      return { ensured: false, livekitRoomName: lkRoomName };
    }

    const now = Date.now();
    const cachedUntil = this.ensuredRoomsCache.get(lkRoomName) ?? 0;
    if (cachedUntil > now) {
      return { ensured: true, livekitRoomName: lkRoomName };
    }

    const client = this.getRoomServiceClient();
    if (!client) return { ensured: false, livekitRoomName: lkRoomName };

    const limits = getVoiceCapacityLimits();
    try {
      await Promise.race([
        client.createRoom({
          name: lkRoomName,
          maxParticipants: limits.maxParticipantsPerRoom,
          emptyTimeout: 300,
          departureTimeout: 30,
          metadata: JSON.stringify({
            appRoomId,
            voiceEnv: lk.voiceEnv,
            maxParticipants: limits.maxParticipantsPerRoom,
          }),
        }),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error('LiveKit createRoom timeout')), 4000)),
      ]);
      this.ensuredRoomsCache.set(lkRoomName, now + 15_000);
      return { ensured: true, livekitRoomName: lkRoomName };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/already exists/i.test(msg)) {
        this.ensuredRoomsCache.set(lkRoomName, now + 15_000);
        return { ensured: true, livekitRoomName: lkRoomName };
      }
      console.warn(`[VoiceInfra] ensureLiveKitRoom(${lkRoomName}) warning:`, msg);
      return { ensured: false, livekitRoomName: lkRoomName };
    }
  }

  public async syncParticipantPermission(
    appRoomId: string,
    userUid: string,
    canPublish: boolean,
    attempt = 0
  ): Promise<void> {
    const lk = getLiveKitConfig();
    if (!lk.configured) return;
    const client = this.getRoomServiceClient();
    if (!client) return;
    const lkRoomName = toLiveKitRoomName(appRoomId, lk.voiceEnv);
    try {
      await client.updateParticipant(lkRoomName, userUid, {
        permission: {
          canPublish,
          canSubscribe: true,
          canPublishData: true,
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/not found|does not exist|404/i.test(msg)) {
        if (attempt < 1) {
          const timer = setTimeout(() => {
            void this.syncParticipantPermission(appRoomId, userUid, canPublish, attempt + 1);
          }, 700);
          timer.unref?.();
        }
      } else {
        console.warn('[LiveKit] Failed to sync participant permission:', msg);
      }
    }
  }

  public async removeParticipantFromRoom(appRoomId: string, userUid: string): Promise<void> {
    const lk = getLiveKitConfig();
    if (!lk.configured) return;
    const client = this.getRoomServiceClient();
    if (!client) return;
    const lkRoomName = toLiveKitRoomName(appRoomId, lk.voiceEnv);
    try {
      await client.removeParticipant(lkRoomName, userUid);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!/not found|does not exist|404/i.test(msg)) {
        console.warn('[LiveKit] Failed to remove participant:', msg);
      }
    }
  }

  public async verifyAndProcessWebhook(
    rawBody: string,
    authHeader: string | undefined
  ): Promise<{ ok: true; duplicate: boolean; eventType: string; roomId: string | null } | { ok: false; status: number; error: string }> {
    const lk = getLiveKitConfig();
    if (!lk.configured) {
      return { ok: false, status: 503, error: 'LiveKit credentials are not configured on this server.' };
    }
    if (!authHeader || !authHeader.trim()) {
      this.rejectedWebhookCount += 1;
      return { ok: false, status: 401, error: 'Missing LiveKit webhook Authorization signature.' };
    }

    let event: VerifiedLiveKitWebhookEvent;
    try {
      const receiver = new WebhookReceiver(lk.apiKey, lk.apiSecret);
      event = (await receiver.receive(rawBody, authHeader)) as unknown as VerifiedLiveKitWebhookEvent;
    } catch (err) {
      this.rejectedWebhookCount += 1;
      const msg = err instanceof Error ? err.message : 'Invalid LiveKit webhook signature.';
      return { ok: false, status: 401, error: msg };
    }

    this.rolloverMonthIfNeeded();
    const eventId = String(event.id || `${event.event}:${event.createdAt?.toString() || Date.now()}`);
    if (this.processedWebhookIds.has(eventId)) {
      return {
        ok: true,
        duplicate: true,
        eventType: event.event,
        roomId: event.room?.name ? fromLiveKitRoomName(event.room.name).appRoomId : null,
      };
    }
    this.processedWebhookIds.add(eventId);
    if (this.processedWebhookIds.size > 2000) {
      const first = this.processedWebhookIds.values().next().value;
      if (first) this.processedWebhookIds.delete(first);
    }

    const rawRoomName = event.room?.name || '';
    const parsedRoom = rawRoomName ? fromLiveKitRoomName(rawRoomName) : { env: null, appRoomId: '' };
    // Ignore webhook events belonging to a different VOICE_ENV sharing the same LiveKit project
    if (parsedRoom.env && parsedRoom.env !== lk.voiceEnv) {
      return {
        ok: true,
        duplicate: false,
        eventType: event.event,
        roomId: parsedRoom.appRoomId || null,
      };
    }

    const appRoomId = parsedRoom.appRoomId || null;
    const identity = event.participant?.identity || null;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    this.verifiedWebhookCount += 1;
    this.lastWebhookAt = nowIso;
    this.lastWebhookEvent = event.event;
    this.recentWebhookEvents.unshift({
      id: eventId,
      event: event.event,
      roomId: appRoomId,
      identity,
      at: nowIso,
    });
    if (this.recentWebhookEvents.length > 30) {
      this.recentWebhookEvents.pop();
    }

    if (appRoomId) {
      if (event.event === 'room_started') {
        if (!this.sfuRooms.has(appRoomId)) {
          this.sfuRooms.set(appRoomId, new Map());
        }
      } else if (event.event === 'participant_joined' && identity) {
        let roster = this.sfuRooms.get(appRoomId);
        if (!roster) {
          roster = new Map();
          this.sfuRooms.set(appRoomId, roster);
        }
        if (!roster.has(identity)) {
          roster.set(identity, { joinedAtMs: nowMs, tracksPublished: 0 });
        }
      } else if (event.event === 'participant_left' && identity) {
        const roster = this.sfuRooms.get(appRoomId);
        const session = roster?.get(identity);
        if (session) {
          const elapsedMin = Math.max(0.05, (nowMs - session.joinedAtMs) / 60_000);
          this.completedParticipantMinutes += elapsedMin;
          roster?.delete(identity);
          if (roster && roster.size === 0) {
            this.sfuRooms.delete(appRoomId);
          }
          this.pendingDbDirty = true;
        }
        this.hooks.onParticipantLeft?.(appRoomId, identity);
      } else if (event.event === 'room_finished') {
        const roster = this.sfuRooms.get(appRoomId);
        if (roster) {
          for (const session of roster.values()) {
            const elapsedMin = Math.max(0.05, (nowMs - session.joinedAtMs) / 60_000);
            this.completedParticipantMinutes += elapsedMin;
          }
          this.sfuRooms.delete(appRoomId);
          this.pendingDbDirty = true;
        }
        this.ensuredRoomsCache.delete(toLiveKitRoomName(appRoomId, lk.voiceEnv));
        this.hooks.onRoomFinished?.(appRoomId);
      } else if (event.event === 'track_published' && identity) {
        const session = this.sfuRooms.get(appRoomId)?.get(identity);
        if (session) session.tracksPublished += 1;
      } else if (event.event === 'track_unpublished' && identity) {
        const session = this.sfuRooms.get(appRoomId)?.get(identity);
        if (session) session.tracksPublished = Math.max(0, session.tracksPublished - 1);
      }
    }

    this.recordPeakAndEvaluateAlerts(this.sfuRooms.size, this.getSfuParticipantCount());
    this.pendingDbDirty = true;

    return {
      ok: true,
      duplicate: false,
      eventType: event.event,
      roomId: appRoomId,
    };
  }

  public getSfuParticipantCount(appRoomId?: string): number {
    if (appRoomId) {
      return this.sfuRooms.get(appRoomId)?.size ?? 0;
    }
    let total = 0;
    for (const roster of this.sfuRooms.values()) {
      total += roster.size;
    }
    return total;
  }

  public getLiveAccruedMinutes(nowMs = Date.now()): number {
    let accrued = 0;
    for (const roster of this.sfuRooms.values()) {
      for (const session of roster.values()) {
        accrued += Math.max(0, (nowMs - session.joinedAtMs) / 60_000);
      }
    }
    return Math.round(accrued * 100) / 100;
  }

  public recordPeakAndEvaluateAlerts(activeRooms: number, activeParticipants: number) {
    this.rolloverMonthIfNeeded();
    if (activeRooms > this.peakConcurrentRooms) {
      this.peakConcurrentRooms = activeRooms;
      this.pendingDbDirty = true;
    }
    if (activeParticipants > this.peakConcurrentParticipants) {
      this.peakConcurrentParticipants = activeParticipants;
      this.pendingDbDirty = true;
    }

    const limits = getVoiceCapacityLimits();
    const roomPct = Math.round((activeRooms / limits.maxActiveRooms) * 1000) / 10;
    const partPct = Math.round((activeParticipants / limits.maxTotalParticipants) * 1000) / 10;

    if (roomPct >= 95) {
      this.raiseAlert(
        'capacity:rooms:95',
        'critical',
        'capacity',
        `Voice room ceiling nearly full: ${activeRooms}/${limits.maxActiveRooms} active rooms (${roomPct}%).`,
        activeRooms,
        limits.maxActiveRooms,
        roomPct
      );
    } else if (roomPct >= 80) {
      this.raiseAlert(
        'capacity:rooms:80',
        'warning',
        'capacity',
        `High voice room usage: ${activeRooms}/${limits.maxActiveRooms} active rooms (${roomPct}%).`,
        activeRooms,
        limits.maxActiveRooms,
        roomPct
      );
    }

    if (partPct >= 95) {
      this.raiseAlert(
        'capacity:participants:95',
        'critical',
        'capacity',
        `Concurrent voice participants near ceiling: ${activeParticipants}/${limits.maxTotalParticipants} (${partPct}%).`,
        activeParticipants,
        limits.maxTotalParticipants,
        partPct
      );
    } else if (partPct >= 80) {
      this.raiseAlert(
        'capacity:participants:80',
        'warning',
        'capacity',
        `High concurrent voice load: ${activeParticipants}/${limits.maxTotalParticipants} (${partPct}%).`,
        activeParticipants,
        limits.maxTotalParticipants,
        partPct
      );
    }

    const cost = this.computeCostEstimate();
    if (cost.planTier !== 'self_hosted') {
      if (cost.budgetUtilizationPct >= 95) {
        this.raiseAlert(
          `budget:${this.monthKey}:95`,
          'critical',
          'budget',
          `Monthly LiveKit spend estimate ($${cost.estimatedMonthlyCostUsd}) reached ${cost.budgetUtilizationPct}% of $${cost.monthlyBudgetUsd} budget.`,
          cost.estimatedMonthlyCostUsd,
          cost.monthlyBudgetUsd,
          cost.budgetUtilizationPct
        );
      } else if (cost.budgetUtilizationPct >= 85) {
        this.raiseAlert(
          `budget:${this.monthKey}:85`,
          'high',
          'budget',
          `Monthly LiveKit spend estimate ($${cost.estimatedMonthlyCostUsd}) reached ${cost.budgetUtilizationPct}% of $${cost.monthlyBudgetUsd} budget.`,
          cost.estimatedMonthlyCostUsd,
          cost.monthlyBudgetUsd,
          cost.budgetUtilizationPct
        );
      } else if (cost.budgetUtilizationPct >= 70) {
        this.raiseAlert(
          `budget:${this.monthKey}:70`,
          'warning',
          'budget',
          `Monthly LiveKit spend estimate ($${cost.estimatedMonthlyCostUsd}) reached ${cost.budgetUtilizationPct}% of $${cost.monthlyBudgetUsd} budget.`,
          cost.estimatedMonthlyCostUsd,
          cost.monthlyBudgetUsd,
          cost.budgetUtilizationPct
        );
      }
    }
  }

  private raiseAlert(
    key: string,
    severity: VoiceAlertRecord['severity'],
    category: VoiceAlertRecord['category'],
    message: string,
    currentValue: number,
    thresholdValue: number,
    pct: number
  ) {
    const now = Date.now();
    const lastFired = this.alertCooldowns.get(key) ?? 0;
    if (now - lastFired < 15 * 60_000) return;
    this.alertCooldowns.set(key, now);

    const record: VoiceAlertRecord = {
      id: `${key}:${now}`,
      key,
      severity,
      category,
      message,
      currentValue,
      thresholdValue,
      pct,
      at: new Date(now).toISOString(),
    };
    this.alerts.unshift(record);
    if (this.alerts.length > 25) {
      this.alerts.pop();
    }

    const webhookUrl = validateSafeAlertWebhookUrl(process.env.VOICE_ALERT_WEBHOOK_URL || '');
    if (webhookUrl) {
      void fetch(webhookUrl.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'og-velocity-voice-monitor',
          voiceEnv: getVoiceEnvironment(),
          alert: record,
        }),
        signal: AbortSignal.timeout(4000),
      }).catch(() => {
        // Non-blocking alert delivery
      });
    }
  }

  private computeCostEstimate() {
    const planTier = getPlanTier();
    const pricing = PLAN_PRICING[planTier];
    const monthlyBudgetUsd = getMonthlyBudgetUsd();
    const liveAccrued = this.getLiveAccruedMinutes();
    const totalMinutes = Math.round((this.completedParticipantMinutes + liveAccrued) * 100) / 100;
    const overageMinutes =
      planTier === 'self_hosted'
        ? 0
        : Math.max(0, Math.round((totalMinutes - pricing.includedMinutes) * 100) / 100);
    const estimatedOverageUsd =
      planTier === 'self_hosted'
        ? 0
        : Math.round(overageMinutes * pricing.overagePerMinuteUsd * 100) / 100;
    const estimatedMonthlyCostUsd = Math.round((pricing.baseMonthlyUsd + estimatedOverageUsd) * 100) / 100;
    const estimatedBandwidthGb =
      Math.round(((totalMinutes * ESTIMATED_MB_PER_PARTICIPANT_MINUTE) / 1024) * 1000) / 1000;
    const budgetUtilizationPct =
      monthlyBudgetUsd > 0 ? Math.round((estimatedMonthlyCostUsd / monthlyBudgetUsd) * 1000) / 10 : 0;

    return {
      planTier,
      monthlyBudgetUsd,
      participantMinutesCompleted: Math.round(this.completedParticipantMinutes * 100) / 100,
      participantMinutesLiveAccrued: liveAccrued,
      participantMinutesTotal: totalMinutes,
      estimatedBandwidthGb,
      basePlanFeeUsd: pricing.baseMonthlyUsd,
      includedMinutes: pricing.includedMinutes,
      overageMinutes,
      estimatedOverageUsd,
      estimatedMonthlyCostUsd,
      budgetUtilizationPct,
      alertWebhookConfigured: Boolean(validateSafeAlertWebhookUrl(process.env.VOICE_ALERT_WEBHOOK_URL || '')),
    };
  }

  public getSnapshot(input: {
    wsRooms: Array<{ roomId: string; participants: number }>;
    turnConfigured: boolean;
  }): VoiceUsageSnapshot {
    this.rolloverMonthIfNeeded();
    const lk = getLiveKitConfig();
    const limits = getVoiceCapacityLimits();

    const roomMap = new Map<string, { ws: number; sfu: number }>();
    for (const r of input.wsRooms) {
      roomMap.set(r.roomId, { ws: r.participants, sfu: this.sfuRooms.get(r.roomId)?.size ?? 0 });
    }
    for (const [roomId, roster] of this.sfuRooms.entries()) {
      const existing = roomMap.get(roomId);
      if (existing) {
        existing.sfu = roster.size;
      } else {
        roomMap.set(roomId, { ws: 0, sfu: roster.size });
      }
    }

    const activeRooms = roomMap.size;
    let activeParticipants = 0;
    const perRoomOccupancy: VoiceUsageSnapshot['live']['perRoomOccupancy'] = [];
    for (const [roomId, counts] of roomMap.entries()) {
      const effective = Math.max(counts.ws, counts.sfu);
      activeParticipants += effective;
      perRoomOccupancy.push({
        roomId,
        participants: counts.ws,
        sfuParticipants: counts.sfu,
        maxParticipants: limits.maxParticipantsPerRoom,
      });
    }
    perRoomOccupancy.sort((a, b) => Math.max(b.participants, b.sfuParticipants) - Math.max(a.participants, a.sfuParticipants));

    this.recordPeakAndEvaluateAlerts(activeRooms, activeParticipants);

    const provider: VoiceUsageSnapshot['provider'] = lk.configured
      ? 'livekit'
      : process.env.AGORA_APP_ID && !isPlaceholder(process.env.AGORA_APP_ID)
        ? 'agora'
        : 'webrtc';

    return {
      voiceEnv: lk.voiceEnv,
      roomPrefix: lk.roomPrefix,
      monthKey: this.monthKey,
      provider,
      livekitConfigured: lk.configured,
      isLiveKitCloud: lk.isLiveKitCloud,
      turnConfigured: input.turnConfigured,
      managedTurnAvailable: lk.configured && (lk.isLiveKitCloud || lk.builtinTurnEnabled),
      limits,
      live: {
        activeRooms,
        activeParticipants,
        sfuTrackedRooms: this.sfuRooms.size,
        sfuTrackedParticipants: this.getSfuParticipantCount(),
        roomUtilizationPct: Math.round((activeRooms / limits.maxActiveRooms) * 1000) / 10,
        participantUtilizationPct: Math.round((activeParticipants / limits.maxTotalParticipants) * 1000) / 10,
        peakConcurrentRooms: this.peakConcurrentRooms,
        peakConcurrentParticipants: this.peakConcurrentParticipants,
        perRoomOccupancy: perRoomOccupancy.slice(0, 50),
      },
      webhooks: {
        verifiedEventsTotal: this.verifiedWebhookCount,
        rejectedEventsTotal: this.rejectedWebhookCount,
        lastEventAt: this.lastWebhookAt,
        lastEventType: this.lastWebhookEvent,
        recentEvents: [...this.recentWebhookEvents],
      },
      usage: this.computeCostEstimate(),
      alerts: [...this.alerts],
    };
  }
}

export const voiceInfra = new VoiceInfrastructureManager();
