import crypto from 'crypto';
import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { db, ensureTableWithAdminFallback, pool } from '../src/db/index.ts';
import {
  cpProposals,
  cpRelationships,
  friends,
  gifts,
  giftTransactions,
  notifications,
  platformSettings,
  profiles,
  roomParticipants,
  shopItems,
  users,
  vipMemberships,
  voiceRooms,
} from '../src/db/schema.ts';
import { CP_LEVELS, getCpLevelInfo } from '../src/data/zayroData.ts';
import { CpDomainError } from '../src/db/repository.ts';
import { computeSoulRealmLevelFromExp, getCpSoulRealmConfig } from './cpSoulRealmService.ts';
import type {
  CpAnniversaryMilestone,
  CpDashboardSnapshot,
  CpGiftEntry,
  CpGiftsResponse,
  CpHistoryEntry,
  CpLeaderboardEntry,
  CpLeaderboardResponse,
  CpMomentItem,
  CpPartnerMemberSummary,
  CpTitleItem,
  CpVoiceRoomSummary,
  DiscoverCpMomentItem,
} from '../src/types.ts';

// =============================================================================
// CONSTANTS & ANNIVERSARY / TITLE DEFINITIONS
// =============================================================================
const ANNIVERSARY_MILESTONES: Array<{ key: string; label: string; days: number }> = [
  { key: 'day_1', label: 'Day 1 Bond', days: 1 },
  { key: 'day_7', label: '7-Day Spark', days: 7 },
  { key: 'day_30', label: '30-Day Promise', days: 30 },
  { key: 'day_100', label: '100-Day Milestone', days: 100 },
  { key: 'day_180', label: 'Half-Year Bond', days: 180 },
  { key: 'day_365', label: '1st Anniversary', days: 365 },
  { key: 'day_730', label: '2nd Anniversary', days: 730 },
];

const EXTRA_ANNIVERSARY_TITLES: Array<{
  key: string;
  name: string;
  category: 'anniversary' | 'charm';
  minDays?: number;
  minCharm?: number;
  requirementLabel: string;
  accentColor: string;
}> = [
  {
    key: 'anniv_7d',
    name: 'Weeklong Hearts',
    category: 'anniversary',
    minDays: 7,
    requirementLabel: '7 Days Together',
    accentColor: '#38BDF8',
  },
  {
    key: 'anniv_30d',
    name: 'Moonlit Duo',
    category: 'anniversary',
    minDays: 30,
    requirementLabel: '30 Days Together',
    accentColor: '#818CF8',
  },
  {
    key: 'anniv_100d',
    name: 'Century Pair',
    category: 'anniversary',
    minDays: 100,
    requirementLabel: '100 Days Together',
    accentColor: '#EC4899',
  },
  {
    key: 'anniv_365d',
    name: 'Everlasting Vow',
    category: 'anniversary',
    minDays: 365,
    requirementLabel: '365 Days Together',
    accentColor: '#F59E0B',
  },
  {
    key: 'charm_50k',
    name: 'Radiant Pair',
    category: 'charm',
    minCharm: 50_000,
    requirementLabel: '50,000 CP Charm',
    accentColor: '#2DD4BF',
  },
  {
    key: 'charm_250k',
    name: 'Sovereign Hearts',
    category: 'charm',
    minCharm: 250_000,
    requirementLabel: '250,000 CP Charm',
    accentColor: '#F472B6',
  },
];

// =============================================================================
// RUNTIME TABLE BOOTSTRAP (SAFE & IDEMPOTENT)
// =============================================================================
let cpTablesEnsuredPromise: Promise<void> | null = null;
let hasCpMomentLikesTable = false;
let hasCpMomentCommentsTable = false;
let hasCpMomentSharesTable = false;
let hasCpDailyLbHistoryTable = false;

export async function ensureCpCoupleTables(): Promise<void> {
  if (cpTablesEnsuredPromise) return cpTablesEnsuredPromise;
  cpTablesEnsuredPromise = (async () => {
    await ensureTableWithAdminFallback(
      'cp_history_events',
      `CREATE TABLE IF NOT EXISTS public.cp_history_events (
        id BIGSERIAL PRIMARY KEY,
        relationship_id TEXT,
        actor_uid TEXT NOT NULL,
        partner_uid TEXT,
        event_type TEXT NOT NULL,
        title TEXT NOT NULL,
        detail TEXT NOT NULL DEFAULT '',
        metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS cp_history_events_actor_idx ON public.cp_history_events (actor_uid, created_at DESC);
      CREATE INDEX IF NOT EXISTS cp_history_events_partner_idx ON public.cp_history_events (partner_uid, created_at DESC);
      CREATE INDEX IF NOT EXISTS cp_history_events_rel_idx ON public.cp_history_events (relationship_id, created_at DESC);`
    );

    await ensureTableWithAdminFallback(
      'cp_moments',
      `CREATE TABLE IF NOT EXISTS public.cp_moments (
        id TEXT PRIMARY KEY,
        relationship_id TEXT NOT NULL,
        author_uid TEXT NOT NULL,
        media_type TEXT NOT NULL,
        media_url TEXT NOT NULL,
        caption TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS cp_moments_rel_created_idx ON public.cp_moments (relationship_id, created_at DESC);`
    );

    await ensureTableWithAdminFallback(
      'cp_anniversary_claims',
      `CREATE TABLE IF NOT EXISTS public.cp_anniversary_claims (
        id BIGSERIAL PRIMARY KEY,
        relationship_id TEXT NOT NULL,
        milestone_key TEXT NOT NULL,
        claimed_by_uid TEXT NOT NULL,
        days_together INTEGER NOT NULL DEFAULT 0,
        claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (relationship_id, milestone_key)
      );
      CREATE INDEX IF NOT EXISTS cp_anniversary_claims_rel_idx ON public.cp_anniversary_claims (relationship_id);`
    );

    await ensureTableWithAdminFallback(
      'cp_equipped_titles',
      `CREATE TABLE IF NOT EXISTS public.cp_equipped_titles (
        relationship_id TEXT NOT NULL,
        user_uid TEXT NOT NULL,
        title_key TEXT NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (relationship_id, user_uid)
      );`
    );

    hasCpMomentLikesTable = await ensureTableWithAdminFallback(
      'cp_moment_likes',
      `CREATE TABLE IF NOT EXISTS public.cp_moment_likes (
        id BIGSERIAL PRIMARY KEY,
        moment_id TEXT NOT NULL,
        user_uid TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (moment_id, user_uid)
      );
      CREATE INDEX IF NOT EXISTS cp_moment_likes_moment_idx ON public.cp_moment_likes (moment_id);`
    ).catch(() => false);

    hasCpMomentCommentsTable = await ensureTableWithAdminFallback(
      'cp_moment_comments',
      `CREATE TABLE IF NOT EXISTS public.cp_moment_comments (
        id BIGSERIAL PRIMARY KEY,
        moment_id TEXT NOT NULL,
        author_uid TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS cp_moment_comments_moment_idx ON public.cp_moment_comments (moment_id, created_at ASC);`
    ).catch(() => false);

    hasCpMomentSharesTable = await ensureTableWithAdminFallback(
      'cp_moment_shares',
      `CREATE TABLE IF NOT EXISTS public.cp_moment_shares (
        moment_id TEXT PRIMARY KEY,
        shares_count INTEGER NOT NULL DEFAULT 0,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`
    ).catch(() => false);

    hasCpDailyLbHistoryTable = await ensureTableWithAdminFallback(
      'cp_daily_leaderboard_history',
      `CREATE TABLE IF NOT EXISTS public.cp_daily_leaderboard_history (
        ist_date TEXT PRIMARY KEY,
        snapshot JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`
    ).catch(() => false);
  })().catch((err) => {
    cpTablesEnsuredPromise = null;
    throw err;
  });
  return cpTablesEnsuredPromise;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function getCurrentIstDateKey(nowMs = Date.now()): string {
  return new Date(nowMs + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export function getIstDayBoundsUtc(istDateKey: string): { startUtc: Date; endUtc: Date } {
  const safe = /^\d{4}-\d{2}-\d{2}$/.test(istDateKey) ? istDateKey : getCurrentIstDateKey();
  const startUtc = new Date(`${safe}T00:00:00.000+05:30`);
  if (Number.isNaN(startUtc.getTime())) {
    const fallbackKey = getCurrentIstDateKey();
    const s = new Date(`${fallbackKey}T00:00:00.000+05:30`);
    return { startUtc: s, endUtc: new Date(s.getTime() + 86_400_000) };
  }
  return { startUtc, endUtc: new Date(startUtc.getTime() + 86_400_000) };
}

// =============================================================================
// HELPERS
// =============================================================================
function computeDaysTogether(startedAt: Date | string | null | undefined): number {
  if (!startedAt) return 0;
  const startMs = new Date(startedAt).getTime();
  if (!Number.isFinite(startMs)) return 0;
  const diffMs = Math.max(0, Date.now() - startMs);
  return Math.max(1, Math.floor(diffMs / 86_400_000) + 1);
}

export function validateSafeMediaUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || trimmed.length > 2048) {
    throw new CpDomainError(400, 'Please upload a valid photo or video.');
  }
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    throw new CpDomainError(400, 'Unsupported media URL scheme.');
  }
  if (
    trimmed.startsWith('/uploads/') ||
    trimmed.startsWith('/api/media/') ||
    trimmed.startsWith('/assets/')
  ) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new CpDomainError(400, 'Only HTTP/HTTPS media URLs are allowed.');
    }
    return parsed.toString();
  } catch (err) {
    if (err instanceof CpDomainError) throw err;
    throw new CpDomainError(400, 'Invalid media URL.');
  }
}

async function getActiveRelationshipRow(uid: string) {
  const [rel] = await db
    .select()
    .from(cpRelationships)
    .where(
      and(
        eq(cpRelationships.status, 'active'),
        or(eq(cpRelationships.userAUid, uid), eq(cpRelationships.userBUid, uid))
      )
    )
    .orderBy(desc(cpRelationships.startedAt))
    .limit(1);
  return rel ?? null;
}

async function getMemberSummaryMap(uids: string[]): Promise<Map<string, CpPartnerMemberSummary>> {
  const unique = Array.from(new Set(uids.filter(Boolean)));
  const map = new Map<string, CpPartnerMemberSummary>();
  if (unique.length === 0) return map;

  const [userRows, profileRows, vipRows] = await Promise.all([
    db
      .select({ uid: users.uid, publicId: users.publicId, lastSeenAt: users.lastSeenAt })
      .from(users)
      .where(inArray(users.uid, unique)),
    db
      .select({
        userUid: profiles.userUid,
        displayName: profiles.displayName,
        photoUrl: profiles.photoUrl,
        gender: profiles.gender,
        equippedFrameId: profiles.equippedFrameId,
        equippedRingId: profiles.equippedRingId,
      })
      .from(profiles)
      .where(inArray(profiles.userUid, unique)),
    db
      .select({ userUid: vipMemberships.userUid, vipLevel: vipMemberships.vipLevel })
      .from(vipMemberships)
      .where(inArray(vipMemberships.userUid, unique)),
  ]);

  const profMap = new Map(profileRows.map((p) => [p.userUid, p]));
  const vipMap = new Map(vipRows.map((v) => [v.userUid, v.vipLevel]));
  const onlineThresholdMs = Date.now() - 5 * 60 * 1000;

  for (const u of userRows) {
    const p = profMap.get(u.uid);
    const lastSeenMs = u.lastSeenAt ? new Date(u.lastSeenAt).getTime() : 0;
    map.set(u.uid, {
      uid: u.publicId,
      publicId: u.publicId,
      name: p?.displayName || u.publicId,
      photoUrl: p?.photoUrl ?? null,
      gender: p?.gender ?? null,
      vipLevel: vipMap.get(u.uid) ?? 0,
      equippedFrameId: p?.equippedFrameId ?? null,
      equippedRingId: p?.equippedRingId ?? null,
      isOnline: lastSeenMs >= onlineThresholdMs,
    });
  }
  return map;
}

function buildTitlesCatalog(params: {
  cpLevel: number;
  cpCharm: number;
  daysTogether: number;
  selfEquippedKey: string | null;
  partnerEquippedKey: string | null;
}): CpTitleItem[] {
  const items: CpTitleItem[] = [];
  for (const tier of CP_LEVELS) {
    const key = `cp_lv_${tier.level}`;
    const unlocked = params.cpLevel >= tier.level;
    items.push({
      key,
      name: tier.title,
      category: 'level',
      requirementLabel:
        tier.minCharm === 0
          ? `CP Lv.${tier.level} · Default`
          : `CP Lv.${tier.level} · ${tier.minCharm.toLocaleString()} Charm`,
      unlocked,
      equipped: params.selfEquippedKey === key,
      partnerEquipped: params.partnerEquippedKey === key,
      accentColor: tier.level >= 7 ? '#F59E0B' : tier.level >= 4 ? '#EC4899' : '#22D3EE',
    });
  }
  for (const extra of EXTRA_ANNIVERSARY_TITLES) {
    const unlocked =
      extra.category === 'anniversary'
        ? params.daysTogether >= (extra.minDays ?? 9999)
        : params.cpCharm >= (extra.minCharm ?? Number.MAX_SAFE_INTEGER);
    items.push({
      key: extra.key,
      name: extra.name,
      category: extra.category,
      requirementLabel: extra.requirementLabel,
      unlocked,
      equipped: params.selfEquippedKey === extra.key,
      partnerEquipped: params.partnerEquippedKey === extra.key,
      accentColor: extra.accentColor,
    });
  }
  return items;
}

// =============================================================================
// HISTORY EVENT LOGGER
// =============================================================================
export async function logCpHistoryEvent(params: {
  relationshipId?: string | null;
  actorUid: string;
  partnerUid?: string | null;
  eventType: CpHistoryEntry['eventType'];
  title: string;
  detail: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await ensureCpCoupleTables();
    await pool.query(
      `INSERT INTO public.cp_history_events
        (relationship_id, actor_uid, partner_uid, event_type, title, detail, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
      [
        params.relationshipId ?? null,
        params.actorUid,
        params.partnerUid ?? null,
        params.eventType,
        params.title.slice(0, 140),
        params.detail.slice(0, 400),
        JSON.stringify(params.metadata ?? {}),
      ]
    );
  } catch (err) {
    console.warn('[cpCoupleService] logCpHistoryEvent warning:', err);
  }
}

export async function logCpGiftIfPartners(params: {
  senderUid: string;
  recipientUid: string;
  giftName: string;
  quantity: number;
  charmAwarded: number;
  coinsSpent: number;
}): Promise<{ relationshipId: string } | null> {
  if (params.senderUid === params.recipientUid) return null;
  const rel = await getActiveRelationshipRow(params.senderUid);
  if (!rel) return null;
  const isPair =
    (rel.userAUid === params.senderUid && rel.userBUid === params.recipientUid) ||
    (rel.userAUid === params.recipientUid && rel.userBUid === params.senderUid);
  if (!isPair) return null;

  await logCpHistoryEvent({
    relationshipId: rel.id,
    actorUid: params.senderUid,
    partnerUid: params.recipientUid,
    eventType: 'gift_charm',
    title: `Sent ${params.quantity}x ${params.giftName}`,
    detail: `+${Number(params.charmAwarded || 0).toLocaleString()} CP Charm · ${Number(params.coinsSpent || 0).toLocaleString()} Coins`,
    metadata: {
      giftName: params.giftName,
      quantity: params.quantity,
      charmAwarded: params.charmAwarded,
      coinsSpent: params.coinsSpent,
    },
  });
  return { relationshipId: rel.id };
}

// =============================================================================
// CANCEL OUTGOING CP PROPOSAL (SENDER ONLY)
// =============================================================================
export async function cancelCpProposalAtomic(params: {
  actorUid: string;
  proposalId: string;
}): Promise<{
  proposalId: string;
  fromUidInternal: string;
  toUidInternal: string;
  ringName: string;
}> {
  await ensureCpCoupleTables();
  const result = await db.transaction(async (tx) => {
    const [proposal] = await tx
      .select()
      .from(cpProposals)
      .where(eq(cpProposals.id, params.proposalId))
      .for('update');

    if (!proposal) {
      throw new CpDomainError(404, 'CP proposal not found.');
    }
    if (proposal.fromUid !== params.actorUid) {
      throw new CpDomainError(403, 'Only the sender can cancel this pending CP proposal.');
    }
    if (proposal.status !== 'pending') {
      throw new CpDomainError(409, `CP proposal is already ${proposal.status}.`);
    }

    const now = new Date();
    await tx
      .update(cpProposals)
      .set({ status: 'cancelled', respondedAt: now })
      .where(eq(cpProposals.id, proposal.id));

    const [senderProfile] = await tx
      .select({ displayName: profiles.displayName })
      .from(profiles)
      .where(eq(profiles.userUid, proposal.fromUid))
      .limit(1);

    await tx.insert(notifications).values({
      userUid: proposal.toUid,
      type: 'cp',
      title: 'CP Proposal Cancelled',
      body: `${senderProfile?.displayName || 'Player'} cancelled their ${proposal.ringName} CP proposal.`,
      metadata: { proposalId: proposal.id },
    });

    return {
      proposalId: proposal.id,
      fromUidInternal: proposal.fromUid,
      toUidInternal: proposal.toUid,
      ringName: proposal.ringName,
    };
  });

  await logCpHistoryEvent({
    actorUid: result.fromUidInternal,
    partnerUid: result.toUidInternal,
    eventType: 'proposal_cancelled',
    title: 'CP Proposal Cancelled',
    detail: `Cancelled outgoing ${result.ringName} request.`,
    metadata: { proposalId: result.proposalId },
  });

  return result;
}

// =============================================================================
// COUPLE VOICE ROOM LOOKUP
// =============================================================================
export async function getCpVoiceRoomInfo(
  uid: string,
  preloadedRel?: typeof cpRelationships.$inferSelect | null
): Promise<CpVoiceRoomSummary | null> {
  const rel = preloadedRel !== undefined ? preloadedRel : await getActiveRelationshipRow(uid);
  if (!rel) return null;
  const partnerUid = rel.userAUid === uid ? rel.userBUid : rel.userAUid;
  const pairUids = [uid, partnerUid];

  // Check if either partner is currently inside an active voice room first
  const activePresence = await db
    .select({ roomId: roomParticipants.roomId, userUid: roomParticipants.userUid })
    .from(roomParticipants)
    .where(inArray(roomParticipants.userUid, pairUids));

  let candidateRoomIds = Array.from(new Set(activePresence.map((p) => p.roomId)));
  let selectedRoom: typeof voiceRooms.$inferSelect | null = null;

  if (candidateRoomIds.length > 0) {
    const activeRooms = await db
      .select()
      .from(voiceRooms)
      .where(and(eq(voiceRooms.status, 'active'), inArray(voiceRooms.id, candidateRoomIds)));
    // Prefer a room owned by one of the partners, otherwise the first active room they're in
    selectedRoom =
      activeRooms.find((r) => r.ownerUid === uid || r.ownerUid === partnerUid) ??
      activeRooms[0] ??
      null;
  }

  // Fallback: active room owned by either partner
  if (!selectedRoom) {
    const ownedRooms = await db
      .select()
      .from(voiceRooms)
      .where(and(eq(voiceRooms.status, 'active'), inArray(voiceRooms.ownerUid, pairUids)))
      .orderBy(desc(voiceRooms.updatedAt))
      .limit(1);
    selectedRoom = ownedRooms[0] ?? null;
  }

  if (!selectedRoom) return null;

  const participantRows = await db
    .select()
    .from(roomParticipants)
    .where(eq(roomParticipants.roomId, selectedRoom.id));

  const memberMap = await getMemberSummaryMap(participantRows.map((p) => p.userUid));
  const members = participantRows.map((p) => {
    const summary = memberMap.get(p.userUid);
    return {
      uid: summary?.publicId || p.userUid,
      publicId: summary?.publicId || p.userUid,
      name: summary?.name || p.displayName,
      photoUrl: summary?.photoUrl ?? null,
      role: p.role,
      seatIndex: p.seatIndex ?? null,
      isSpeaking: Boolean(p.isSpeaking),
      isMuted: Boolean(p.isMuted),
    };
  });

  return {
    id: selectedRoom.id,
    roomCode: selectedRoom.roomCode,
    title: selectedRoom.title,
    topic: selectedRoom.topic || '',
    category: selectedRoom.category || 'Popular',
    ownerUid: selectedRoom.ownerUid,
    hostName: selectedRoom.hostName,
    status: selectedRoom.status,
    dpUrl: selectedRoom.dpUrl ?? null,
    bgUrl: selectedRoom.bgUrl ?? null,
    memberCount: members.length,
    isPartnerInside: participantRows.some((p) => p.userUid === partnerUid),
    isSelfInside: participantRows.some((p) => p.userUid === uid),
    members,
  };
}

// =============================================================================
// DASHBOARD SNAPSHOT (100% REAL SERVER DATA)
// =============================================================================
export async function getCpDashboardSnapshot(uid: string): Promise<CpDashboardSnapshot> {
  await ensureCpCoupleTables();
  const rel = await getActiveRelationshipRow(uid);

  const totalCouplesRes = await pool
    .query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM public.cp_relationships WHERE status = 'active'`
    )
    .catch(() => ({ rows: [{ total: '0' }] }));
  const totalActiveCouples = Number(totalCouplesRes.rows[0]?.total ?? 0);

  if (!rel) {
    return {
      hasActiveCp: false,
      relationshipId: null,
      self: null,
      partner: null,
      ringNumber: 1,
      ringName: 'Couple Bond Ring',
      ringItemId: null,
      ringImageUrl: null,
      ringDescription: null,
      ringPriceCoins: null,
      cpCharm: 0,
      cpLevel: 1,
      cpLevelTitle: CP_LEVELS[0].title,
      cpNextMinCharm: CP_LEVELS[1].minCharm,
      cpProgressPercent: 0,
      soulRealmExp: 0,
      soulRealmLevel: 1,
      soulRealmStageName: 'Seedling Isle',
      soulRealmNextRequiredExp: 500,
      soulRealmProgressPercent: 0,
      cpRank: null,
      totalActiveCouples,
      startedAt: null,
      daysTogether: 0,
      anniversary: {
        milestones: [],
        nextMilestone: null,
        celebratableMilestone: null,
        celebratedCount: 0,
      },
      equippedTitleKey: null,
      equippedTitleName: null,
      partnerEquippedTitleName: null,
      counts: {
        totalGifts: 0,
        totalGiftCoins: 0,
        totalMoments: 0,
        unlockedTitles: 0,
        historyEvents: 0,
      },
      coupleRoom: null,
    };
  }

  const partnerUid = rel.userAUid === uid ? rel.userBUid : rel.userAUid;
  const daysTogether = computeDaysTogether(rel.startedAt);
  const levelInfo = getCpLevelInfo(rel.cpCharm);
  const srConfig = await getCpSoulRealmConfig();
  const srExp = Number(rel.soulRealmExp ?? 0);
  const srCalc = computeSoulRealmLevelFromExp(srExp, srConfig);

  const [
    memberMap,
    ringRows,
    rankRes,
    giftStatsRes,
    momentsCountRes,
    historyCountRes,
    annivClaimsRes,
    equippedTitlesRes,
    coupleRoom,
  ] = await Promise.all([
    getMemberSummaryMap([uid, partnerUid]),
    db
      .select()
      .from(shopItems)
      .where(and(eq(shopItems.category, 'ring'), eq(shopItems.ringNumber, rel.ringNumber)))
      .limit(1),
    pool.query<{ rank: string }>(
      `SELECT (COUNT(*) + 1)::text AS rank
         FROM public.cp_relationships
        WHERE status = 'active'
          AND (cp_charm > $1 OR (cp_charm = $1 AND started_at < $2))`,
      [rel.cpCharm, rel.startedAt]
    ),
    pool.query<{ qty: string; coins: string }>(
      `SELECT COALESCE(SUM(quantity), 0)::text AS qty, COALESCE(SUM(coins_spent), 0)::text AS coins
         FROM public.gift_transactions
        WHERE (sender_uid = $1 AND recipient_uid = $2)
           OR (sender_uid = $2 AND recipient_uid = $1)`,
      [uid, partnerUid]
    ),
    pool.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM public.cp_moments WHERE relationship_id = $1 AND media_type = 'photo'`,
      [rel.id]
    ),
    pool.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt
         FROM public.cp_history_events
        WHERE relationship_id = $1 OR actor_uid = $2 OR partner_uid = $2`,
      [rel.id, uid]
    ),
    pool.query<{ milestone_key: string; claimed_at: Date }>(
      `SELECT milestone_key, claimed_at
         FROM public.cp_anniversary_claims
        WHERE relationship_id = $1`,
      [rel.id]
    ),
    pool.query<{ user_uid: string; title_key: string }>(
      `SELECT user_uid, title_key
         FROM public.cp_equipped_titles
        WHERE relationship_id = $1`,
      [rel.id]
    ),
    getCpVoiceRoomInfo(uid, rel),
  ]);

  const claimedMap = new Map(
    annivClaimsRes.rows.map((r) => [r.milestone_key, new Date(r.claimed_at).toISOString()])
  );

  const milestones: CpAnniversaryMilestone[] = ANNIVERSARY_MILESTONES.map((m) => ({
    key: m.key,
    label: m.label,
    days: m.days,
    reached: daysTogether >= m.days,
    celebrated: claimedMap.has(m.key),
    celebratedAt: claimedMap.get(m.key) ?? null,
  }));

  const nextMilestone = milestones.find((m) => !m.reached) ?? null;
  const celebratableMilestone =
    [...milestones].reverse().find((m) => m.reached && !m.celebrated) ?? null;

  const selfTitleKey =
    equippedTitlesRes.rows.find((r) => r.user_uid === uid)?.title_key ?? null;
  const partnerTitleKey =
    equippedTitlesRes.rows.find((r) => r.user_uid === partnerUid)?.title_key ?? null;

  const titlesCatalog = buildTitlesCatalog({
    cpLevel: levelInfo.level,
    cpCharm: rel.cpCharm,
    daysTogether,
    selfEquippedKey: selfTitleKey,
    partnerEquippedKey: partnerTitleKey,
  });

  const selfTitleObj = titlesCatalog.find((t) => t.key === selfTitleKey && t.unlocked) ?? null;
  const partnerTitleObj =
    titlesCatalog.find((t) => t.key === partnerTitleKey && t.unlocked) ?? null;

  const selfSummary = memberMap.get(uid) ?? null;
  const partnerSummary = memberMap.get(partnerUid) ?? null;
  if (selfSummary) selfSummary.equippedTitleKey = selfTitleObj?.key ?? null;
  if (partnerSummary) partnerSummary.equippedTitleKey = partnerTitleObj?.key ?? null;

  const ringItem = ringRows[0] ?? null;

  return {
    hasActiveCp: true,
    relationshipId: rel.id,
    self: selfSummary,
    partner: partnerSummary,
    ringNumber: rel.ringNumber,
    ringName: ringItem?.name || rel.ringName || 'Couple Bond Ring',
    ringItemId: ringItem?.id ?? `ring-${rel.ringNumber}`,
    ringImageUrl: ringItem?.imageUrl ?? null,
    ringDescription: ringItem?.description ?? null,
    ringPriceCoins: ringItem ? Number(ringItem.priceCoins) : null,
    cpCharm: rel.cpCharm,
    cpLevel: levelInfo.level,
    cpLevelTitle: levelInfo.title,
    cpNextMinCharm: levelInfo.nextMin,
    cpProgressPercent: levelInfo.percent,
    soulRealmExp: srExp,
    soulRealmLevel: srCalc.level,
    soulRealmStageName: srCalc.currentStage.islandStageName,
    soulRealmNextRequiredExp: srCalc.nextStage?.requiredExp ?? null,
    soulRealmProgressPercent: srCalc.progressPercent,
    cpRank: Number(rankRes.rows[0]?.rank ?? 1),
    totalActiveCouples,
    startedAt: rel.startedAt.toISOString(),
    daysTogether,
    anniversary: {
      milestones,
      nextMilestone,
      celebratableMilestone,
      celebratedCount: claimedMap.size,
    },
    equippedTitleKey: selfTitleObj?.key ?? null,
    equippedTitleName: selfTitleObj?.name ?? null,
    partnerEquippedTitleName: partnerTitleObj?.name ?? null,
    counts: {
      totalGifts: Number(giftStatsRes.rows[0]?.qty ?? 0),
      totalGiftCoins: Number(giftStatsRes.rows[0]?.coins ?? 0),
      totalMoments: Number(momentsCountRes.rows[0]?.cnt ?? 0),
      unlockedTitles: titlesCatalog.filter((t) => t.unlocked).length,
      historyEvents: Number(historyCountRes.rows[0]?.cnt ?? 0),
    },
    coupleRoom,
  };
}

// =============================================================================
// CP GIFTS (LIFETIME SUMMARY CARDS + DAILY IST TOP-5 RECEIVED / GIVEN)
// =============================================================================
export async function getCpGiftsForUser(uid: string): Promise<CpGiftsResponse> {
  const rel = await getActiveRelationshipRow(uid);
  const istDayKey = getCurrentIstDateKey();
  if (!rel) {
    return {
      hasActiveCp: false,
      totalCount: 0,
      totalCoins: 0,
      totalCharm: 0,
      receivedCount: 0,
      givenCount: 0,
      istDayKey,
      received: [],
      given: [],
    };
  }
  const partnerUid = rel.userAUid === uid ? rel.userBUid : rel.userAUid;
  const { startUtc, endUtc } = getIstDayBoundsUtc(istDayKey);

  const [lifetimeRes, receivedRes, givenRes, memberMap] = await Promise.all([
    pool.query<{ total_qty: string; total_coins: string; total_charm: string }>(
      `SELECT COALESCE(SUM(quantity), 0)::bigint::text AS total_qty,
              COALESCE(SUM(coins_spent), 0)::bigint::text AS total_coins,
              COALESCE(SUM(charm_awarded), 0)::bigint::text AS total_charm
         FROM public.gift_transactions
        WHERE (sender_uid = $1 AND recipient_uid = $2)
           OR (sender_uid = $2 AND recipient_uid = $1)`,
      [uid, partnerUid]
    ),
    pool.query<{
      id: number;
      tx_id: string;
      sender_uid: string;
      recipient_uid: string;
      gift_id: string;
      gift_name: string;
      quantity: number;
      coins_spent: number;
      charm_awarded: number;
      custom_message: string | null;
      created_at: Date;
    }>(
      `SELECT id, tx_id, sender_uid, recipient_uid, gift_id, gift_name, quantity, coins_spent, charm_awarded, custom_message, created_at
         FROM public.gift_transactions
        WHERE sender_uid = $1
          AND recipient_uid = $2
          AND charm_awarded > 0
          AND created_at >= $3
          AND created_at < $4
        ORDER BY created_at DESC
        LIMIT 5`,
      [partnerUid, uid, startUtc, endUtc]
    ),
    pool.query<{
      id: number;
      tx_id: string;
      sender_uid: string;
      recipient_uid: string;
      gift_id: string;
      gift_name: string;
      quantity: number;
      coins_spent: number;
      charm_awarded: number;
      custom_message: string | null;
      created_at: Date;
    }>(
      `SELECT id, tx_id, sender_uid, recipient_uid, gift_id, gift_name, quantity, coins_spent, charm_awarded, custom_message, created_at
         FROM public.gift_transactions
        WHERE sender_uid = $1
          AND recipient_uid = $2
          AND charm_awarded > 0
          AND created_at >= $3
          AND created_at < $4
        ORDER BY created_at DESC
        LIMIT 5`,
      [uid, partnerUid, startUtc, endUtc]
    ),
    getMemberSummaryMap([uid, partnerUid]),
  ]);

  const dailyRows = [...receivedRes.rows, ...givenRes.rows];
  const giftIds = Array.from(new Set(dailyRows.map((t) => t.gift_id)));
  const giftCatalogRows =
    giftIds.length > 0
      ? await db
          .select({
            id: gifts.id,
            artworkUrl: gifts.artworkUrl,
            primaryColor: gifts.primaryColor,
            rarity: gifts.rarity,
          })
          .from(gifts)
          .where(inArray(gifts.id, giftIds))
      : [];
  const giftMetaMap = new Map(giftCatalogRows.map((g) => [g.id, g]));

  const mapGiftRow = (
    row: (typeof dailyRows)[number],
    direction: 'received' | 'given'
  ): CpGiftEntry => {
    const sender = memberMap.get(row.sender_uid);
    const recipient = memberMap.get(row.recipient_uid);
    const meta = giftMetaMap.get(row.gift_id);
    return {
      id: row.id,
      txId: row.tx_id,
      giftId: row.gift_id,
      giftName: row.gift_name,
      giftArtworkUrl: meta?.artworkUrl ?? null,
      giftPrimaryColor: meta?.primaryColor ?? null,
      giftRarity: meta?.rarity ?? 'Standard',
      quantity: Number(row.quantity ?? 1),
      coinsSpent: Number(row.coins_spent ?? 0),
      charmAwarded: Number(row.charm_awarded ?? 0),
      direction,
      senderUid: sender?.publicId || row.sender_uid,
      senderName: sender?.name || 'Player',
      senderPhotoUrl: sender?.photoUrl ?? null,
      recipientUid: recipient?.publicId || row.recipient_uid,
      recipientName: recipient?.name || 'Player',
      recipientPhotoUrl: recipient?.photoUrl ?? null,
      customMessage: row.custom_message ?? null,
      createdAt: new Date(row.created_at).toISOString(),
    };
  };

  const received = receivedRes.rows.map((r) => mapGiftRow(r, 'received'));
  const given = givenRes.rows.map((r) => mapGiftRow(r, 'given'));

  return {
    hasActiveCp: true,
    totalCount: Number(lifetimeRes.rows[0]?.total_qty ?? 0),
    totalCoins: Number(lifetimeRes.rows[0]?.total_coins ?? 0),
    totalCharm: Number(lifetimeRes.rows[0]?.total_charm ?? 0),
    receivedCount: received.length,
    givenCount: given.length,
    istDayKey,
    received,
    given,
  };
}

// =============================================================================
// CP MOMENTS SOCIAL HELPERS (LIKES, COMMENTS, SHARES WITH SAFE FALLBACK)
// =============================================================================
interface FallbackMomentSocial {
  likedBy: string[];
  comments: Array<{ id: string; authorUid: string; body: string; createdAt: string }>;
  sharesCount: number;
}

async function getFallbackMomentSocialMap(momentIds: string[]): Promise<Map<string, FallbackMomentSocial>> {
  const map = new Map<string, FallbackMomentSocial>();
  if (momentIds.length === 0) return map;
  const keys = momentIds.map((id) => `cp_moment_social:${id}`);
  const rows = await db
    .select({ key: platformSettings.key, value: platformSettings.value })
    .from(platformSettings)
    .where(inArray(platformSettings.key, keys));
  for (const r of rows) {
    const id = r.key.replace(/^cp_moment_social:/, '');
    const v = (r.value ?? {}) as Partial<FallbackMomentSocial>;
    map.set(id, {
      likedBy: Array.isArray(v.likedBy) ? v.likedBy : [],
      comments: Array.isArray(v.comments) ? v.comments : [],
      sharesCount: Number(v.sharesCount ?? 0),
    });
  }
  return map;
}

async function loadMomentSocialStats(
  momentIds: string[],
  viewerUid: string
): Promise<Map<string, { likes: number; liked: boolean; commentsCount: number; sharesCount: number }>> {
  const result = new Map<string, { likes: number; liked: boolean; commentsCount: number; sharesCount: number }>();
  if (momentIds.length === 0) return result;
  for (const id of momentIds) {
    result.set(id, { likes: 0, liked: false, commentsCount: 0, sharesCount: 0 });
  }

  if (hasCpMomentLikesTable && hasCpMomentCommentsTable && hasCpMomentSharesTable) {
    const [likesRes, myLikesRes, commentsRes, sharesRes] = await Promise.all([
      pool.query<{ moment_id: string; cnt: string }>(
        `SELECT moment_id, COUNT(*)::text AS cnt FROM public.cp_moment_likes WHERE moment_id = ANY($1) GROUP BY moment_id`,
        [momentIds]
      ),
      pool.query<{ moment_id: string }>(
        `SELECT moment_id FROM public.cp_moment_likes WHERE moment_id = ANY($1) AND user_uid = $2`,
        [momentIds, viewerUid]
      ),
      pool.query<{ moment_id: string; cnt: string }>(
        `SELECT moment_id, COUNT(*)::text AS cnt FROM public.cp_moment_comments WHERE moment_id = ANY($1) GROUP BY moment_id`,
        [momentIds]
      ),
      pool.query<{ moment_id: string; shares_count: number }>(
        `SELECT moment_id, shares_count FROM public.cp_moment_shares WHERE moment_id = ANY($1)`,
        [momentIds]
      ),
    ]);
    for (const r of likesRes.rows) {
      const s = result.get(r.moment_id);
      if (s) s.likes = Number(r.cnt ?? 0);
    }
    for (const r of myLikesRes.rows) {
      const s = result.get(r.moment_id);
      if (s) s.liked = true;
    }
    for (const r of commentsRes.rows) {
      const s = result.get(r.moment_id);
      if (s) s.commentsCount = Number(r.cnt ?? 0);
    }
    for (const r of sharesRes.rows) {
      const s = result.get(r.moment_id);
      if (s) s.sharesCount = Number(r.shares_count ?? 0);
    }
    return result;
  }

  const fb = await getFallbackMomentSocialMap(momentIds);
  for (const [id, data] of fb.entries()) {
    result.set(id, {
      likes: data.likedBy.length,
      liked: data.likedBy.includes(viewerUid),
      commentsCount: data.comments.length,
      sharesCount: data.sharesCount,
    });
  }
  return result;
}

// =============================================================================
// CP MOMENTS (PHOTO-ONLY + ACTIVE-COUPLE UPLOAD + PUBLIC DISCOVER FEED)
// =============================================================================
export async function getCpMoments(
  uid: string
): Promise<{ hasActiveCp: boolean; moments: CpMomentItem[] }> {
  await ensureCpCoupleTables();
  const rel = await getActiveRelationshipRow(uid);
  if (!rel) return { hasActiveCp: false, moments: [] };

  const partnerUid = rel.userAUid === uid ? rel.userBUid : rel.userAUid;
  const rows = await pool.query<{
    id: string;
    relationship_id: string;
    author_uid: string;
    media_type: string;
    media_url: string;
    caption: string;
    created_at: Date;
  }>(
    `SELECT id, relationship_id, author_uid, media_type, media_url, caption, created_at
       FROM public.cp_moments
      WHERE relationship_id = $1 AND media_type = 'photo'
      ORDER BY created_at DESC
      LIMIT 100`,
    [rel.id]
  );

  const memberMap = await getMemberSummaryMap([rel.userAUid, rel.userBUid]);
  const momentIds = rows.rows.map((r) => r.id);
  const socialMap = await loadMomentSocialStats(momentIds, uid);

  const moments: CpMomentItem[] = rows.rows.map((r) => {
    const author = memberMap.get(r.author_uid);
    const otherUid = r.author_uid === rel.userAUid ? rel.userBUid : rel.userAUid;
    const partner = memberMap.get(otherUid || partnerUid);
    const social = socialMap.get(r.id) ?? { likes: 0, liked: false, commentsCount: 0, sharesCount: 0 };
    return {
      id: r.id,
      relationshipId: r.relationship_id,
      authorUid: author?.publicId || r.author_uid,
      authorPublicId: author?.publicId || r.author_uid,
      authorName: author?.name || 'Partner',
      authorPhotoUrl: author?.photoUrl ?? null,
      partnerUid: partner?.publicId || otherUid,
      partnerPublicId: partner?.publicId || otherUid,
      partnerName: partner?.name || 'Partner',
      partnerPhotoUrl: partner?.photoUrl ?? null,
      ringName: rel.ringName,
      isOwn: r.author_uid === uid,
      mediaType: 'photo',
      mediaUrl: r.media_url,
      caption: r.caption || '',
      likesCount: social.likes,
      liked: social.liked,
      commentsCount: social.commentsCount,
      sharesCount: social.sharesCount,
      createdAt: new Date(r.created_at).toISOString(),
    };
  });

  return { hasActiveCp: true, moments };
}

export async function getDiscoverCpMoments(
  viewerUid: string,
  limit = 40
): Promise<{ moments: DiscoverCpMomentItem[] }> {
  await ensureCpCoupleTables();
  const safeLimit = Math.max(1, Math.min(80, Math.floor(limit)));
  const [rows, friendRows, blockRows, userPrivilegeRows] = await Promise.all([
    pool.query<{
      id: string;
      relationship_id: string;
      author_uid: string;
      media_url: string;
      caption: string;
      created_at: Date;
      user_a_uid: string;
      user_b_uid: string;
      ring_number: number;
      ring_name: string;
    }>(
      `SELECT m.id,
              m.relationship_id,
              m.author_uid,
              m.media_url,
              m.caption,
              m.created_at,
              r.user_a_uid,
              r.user_b_uid,
              r.ring_number,
              r.ring_name
         FROM public.cp_moments m
         INNER JOIN public.cp_relationships r ON r.id = m.relationship_id
        WHERE r.status = 'active'
          AND m.media_type = 'photo'
        ORDER BY m.created_at DESC
        LIMIT $1`,
      [Math.min(120, safeLimit * 3)]
    ),
    db
      .select({ requesterUid: friends.requesterUid, addresseeUid: friends.addresseeUid })
      .from(friends)
      .where(
        and(
          eq(friends.status, 'accepted'),
          or(eq(friends.requesterUid, viewerUid), eq(friends.addresseeUid, viewerUid))
        )
      ),
    db
      .select({ requesterUid: friends.requesterUid, addresseeUid: friends.addresseeUid })
      .from(friends)
      .where(
        and(
          eq(friends.status, 'blocked'),
          or(eq(friends.requesterUid, viewerUid), eq(friends.addresseeUid, viewerUid))
        )
      ),
    pool.query<{ uid: string; role: string; vip_level: number | null; vip_status: string | null }>(
      `SELECT u.uid, u.role, v.vip_level, v.vip_status
         FROM public.users u
         LEFT JOIN public.vip_memberships v ON v.user_uid = u.uid`
    ),
  ]);

  const friendUids = new Set(
    friendRows.map((r) => (r.requesterUid === viewerUid ? r.addresseeUid : r.requesterUid))
  );
  const blockedUids = new Set(
    blockRows.map((r) => (r.requesterUid === viewerUid ? r.addresseeUid : r.requesterUid))
  );
  const publicAuthorUids = new Set<string>();
  for (const u of userPrivilegeRows.rows) {
    const roleStr = String(u.role || '').toLowerCase();
    const isOfficial = ['admin', 'super_admin', 'owner', 'official'].includes(roleStr);
    const isHighVip = u.vip_status === 'active' && Number(u.vip_level ?? 0) >= 19;
    if (isOfficial || isHighVip) {
      publicAuthorUids.add(u.uid);
    }
  }

  const visibleRows = rows.rows
    .filter((r) => {
      if (blockedUids.has(r.author_uid) || blockedUids.has(r.user_a_uid) || blockedUids.has(r.user_b_uid)) {
        return false;
      }
      if (r.author_uid === viewerUid || r.user_a_uid === viewerUid || r.user_b_uid === viewerUid) {
        return true;
      }
      if (publicAuthorUids.has(r.author_uid)) {
        return true;
      }
      return (
        friendUids.has(r.author_uid) ||
        friendUids.has(r.user_a_uid) ||
        friendUids.has(r.user_b_uid)
      );
    })
    .slice(0, safeLimit);

  if (visibleRows.length === 0) {
    return { moments: [] };
  }

  const allUids = Array.from(
    new Set(visibleRows.flatMap((r) => [r.author_uid, r.user_a_uid, r.user_b_uid]))
  );
  const momentIds = visibleRows.map((r) => r.id);
  const [memberMap, socialMap] = await Promise.all([
    getMemberSummaryMap(allUids),
    loadMomentSocialStats(momentIds, viewerUid),
  ]);

  const moments: DiscoverCpMomentItem[] = visibleRows.map((r) => {
    const partnerInternalUid = r.author_uid === r.user_a_uid ? r.user_b_uid : r.user_a_uid;
    const author = memberMap.get(r.author_uid);
    const partner = memberMap.get(partnerInternalUid);
    const social = socialMap.get(r.id) ?? { likes: 0, liked: false, commentsCount: 0, sharesCount: 0 };
    return {
      id: r.id,
      relationshipId: r.relationship_id,
      authorUid: author?.publicId || r.author_uid,
      authorPublicId: author?.publicId || r.author_uid,
      authorName: author?.name || 'Partner',
      authorPhotoUrl: author?.photoUrl ?? null,
      partnerUid: partner?.publicId || partnerInternalUid,
      partnerPublicId: partner?.publicId || partnerInternalUid,
      partnerName: partner?.name || 'Partner',
      partnerPhotoUrl: partner?.photoUrl ?? null,
      ringNumber: r.ring_number,
      ringName: r.ring_name || 'Couple Bond Ring',
      isOwn: r.author_uid === viewerUid,
      mediaType: 'photo',
      mediaUrl: r.media_url,
      caption: r.caption || '',
      likes: social.likes,
      liked: social.liked,
      commentsCount: social.commentsCount,
      sharesCount: social.sharesCount,
      createdAt: new Date(r.created_at).toISOString(),
    };
  });

  return { moments };
}

export async function toggleCpMomentLike(
  viewerUid: string,
  momentId: string
): Promise<{ liked: boolean; likes: number }> {
  await ensureCpCoupleTables();
  const existsRes = await pool.query<{ id: string }>(
    `SELECT id FROM public.cp_moments WHERE id = $1 AND media_type = 'photo' LIMIT 1`,
    [momentId]
  );
  if (!existsRes.rows[0]) {
    throw new CpDomainError(404, 'CP Moment not found.');
  }

  if (hasCpMomentLikesTable) {
    const del = await pool.query<{ id: number }>(
      `DELETE FROM public.cp_moment_likes WHERE moment_id = $1 AND user_uid = $2 RETURNING id`,
      [momentId, viewerUid]
    );
    let liked = false;
    if (del.rows.length === 0) {
      await pool.query(
        `INSERT INTO public.cp_moment_likes (moment_id, user_uid) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [momentId, viewerUid]
      );
      liked = true;
    }
    const cnt = await pool.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM public.cp_moment_likes WHERE moment_id = $1`,
      [momentId]
    );
    return { liked, likes: Number(cnt.rows[0]?.cnt ?? 0) };
  }

  const fbMap = await getFallbackMomentSocialMap([momentId]);
  const cur = fbMap.get(momentId) ?? { likedBy: [], comments: [], sharesCount: 0 };
  const idx = cur.likedBy.indexOf(viewerUid);
  let liked = false;
  if (idx >= 0) {
    cur.likedBy.splice(idx, 1);
  } else {
    cur.likedBy.push(viewerUid);
    liked = true;
  }
  await db
    .insert(platformSettings)
    .values({
      key: `cp_moment_social:${momentId}`,
      value: cur as unknown as Record<string, unknown>,
      updatedByUid: viewerUid,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        value: cur as unknown as Record<string, unknown>,
        updatedByUid: viewerUid,
        updatedAt: new Date(),
      },
    });
  return { liked, likes: cur.likedBy.length };
}

export async function getCpMomentComments(momentId: string): Promise<
  Array<{ id: string; postId: string; authorUid: string; authorPublicId: string; authorName: string; body: string; createdAt: string }>
> {
  await ensureCpCoupleTables();
  if (hasCpMomentCommentsTable) {
    const rows = await pool.query<{
      id: number;
      moment_id: string;
      author_uid: string;
      body: string;
      created_at: Date;
    }>(
      `SELECT id, moment_id, author_uid, body, created_at
         FROM public.cp_moment_comments
        WHERE moment_id = $1
        ORDER BY created_at ASC
        LIMIT 100`,
      [momentId]
    );
    const memberMap = await getMemberSummaryMap(rows.rows.map((r) => r.author_uid));
    return rows.rows.map((r) => {
      const m = memberMap.get(r.author_uid);
      return {
        id: String(r.id),
        postId: r.moment_id,
        authorUid: m?.publicId || r.author_uid,
        authorPublicId: m?.publicId || r.author_uid,
        authorName: m?.name || 'Player',
        body: r.body,
        createdAt: new Date(r.created_at).toISOString(),
      };
    });
  }

  const fb = (await getFallbackMomentSocialMap([momentId])).get(momentId);
  if (!fb || fb.comments.length === 0) return [];
  const memberMap = await getMemberSummaryMap(fb.comments.map((c) => c.authorUid));
  return fb.comments.map((c) => {
    const m = memberMap.get(c.authorUid);
    return {
      id: c.id,
      postId: momentId,
      authorUid: m?.publicId || c.authorUid,
      authorPublicId: m?.publicId || c.authorUid,
      authorName: m?.name || 'Player',
      body: c.body,
      createdAt: c.createdAt,
    };
  });
}

export async function addCpMomentComment(
  viewerUid: string,
  momentId: string,
  rawBody: string
): Promise<{ id: string; postId: string; authorUid: string; authorPublicId: string; authorName: string; body: string; createdAt: string }> {
  await ensureCpCoupleTables();
  const existsRes = await pool.query<{ id: string }>(
    `SELECT id FROM public.cp_moments WHERE id = $1 AND media_type = 'photo' LIMIT 1`,
    [momentId]
  );
  if (!existsRes.rows[0]) {
    throw new CpDomainError(404, 'CP Moment not found.');
  }
  const body = String(rawBody || '').trim().slice(0, 400);
  if (!body) {
    throw new CpDomainError(400, 'Comment text is required.');
  }
  const memberMap = await getMemberSummaryMap([viewerUid]);
  const actor = memberMap.get(viewerUid);

  if (hasCpMomentCommentsTable) {
    const ins = await pool.query<{ id: number; created_at: Date }>(
      `INSERT INTO public.cp_moment_comments (moment_id, author_uid, body) VALUES ($1, $2, $3) RETURNING id, created_at`,
      [momentId, viewerUid, body]
    );
    return {
      id: String(ins.rows[0].id),
      postId: momentId,
      authorUid: actor?.publicId || viewerUid,
      authorPublicId: actor?.publicId || viewerUid,
      authorName: actor?.name || 'Player',
      body,
      createdAt: new Date(ins.rows[0].created_at).toISOString(),
    };
  }

  const fbMap = await getFallbackMomentSocialMap([momentId]);
  const cur = fbMap.get(momentId) ?? { likedBy: [], comments: [], sharesCount: 0 };
  const c = {
    id: `cmc_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    authorUid: viewerUid,
    body,
    createdAt: new Date().toISOString(),
  };
  cur.comments.push(c);
  await db
    .insert(platformSettings)
    .values({
      key: `cp_moment_social:${momentId}`,
      value: cur as unknown as Record<string, unknown>,
      updatedByUid: viewerUid,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        value: cur as unknown as Record<string, unknown>,
        updatedByUid: viewerUid,
        updatedAt: new Date(),
      },
    });
  return {
    id: c.id,
    postId: momentId,
    authorUid: actor?.publicId || viewerUid,
    authorPublicId: actor?.publicId || viewerUid,
    authorName: actor?.name || 'Player',
    body,
    createdAt: c.createdAt,
  };
}

export async function incrementCpMomentShare(momentId: string, actorUid?: string): Promise<boolean> {
  await ensureCpCoupleTables();
  const existsRes = await pool.query<{ id: string }>(
    `SELECT id FROM public.cp_moments WHERE id = $1 LIMIT 1`,
    [momentId]
  );
  if (!existsRes.rows[0]) return false;

  if (hasCpMomentSharesTable) {
    await pool.query(
      `INSERT INTO public.cp_moment_shares (moment_id, shares_count, updated_at)
       VALUES ($1, 1, NOW())
       ON CONFLICT (moment_id)
       DO UPDATE SET shares_count = public.cp_moment_shares.shares_count + 1, updated_at = NOW()`,
      [momentId]
    );
    return true;
  }

  const fbMap = await getFallbackMomentSocialMap([momentId]);
  const cur = fbMap.get(momentId) ?? { likedBy: [], comments: [], sharesCount: 0 };
  cur.sharesCount += 1;
  await db
    .insert(platformSettings)
    .values({
      key: `cp_moment_social:${momentId}`,
      value: cur as unknown as Record<string, unknown>,
      updatedByUid: actorUid || null,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        value: cur as unknown as Record<string, unknown>,
        updatedByUid: actorUid || null,
        updatedAt: new Date(),
      },
    });
  return true;
}

export async function createCpMoment(params: {
  uid: string;
  mediaType?: 'photo' | 'video' | string;
  mediaUrl: string;
  caption?: string;
}): Promise<{ moment: CpMomentItem; partnerUidInternal: string }> {
  await ensureCpCoupleTables();
  const rel = await getActiveRelationshipRow(params.uid);
  if (!rel) {
    throw new CpDomainError(403, 'You need an active CP partner to post CP Moments.');
  }
  if (String(params.mediaType || 'photo').toLowerCase() === 'video') {
    throw new CpDomainError(400, 'CP Moments support photos only. Video upload is disabled.');
  }
  const lowerUrl = String(params.mediaUrl || '').toLowerCase();
  if (/\.(mp4|webm|mov|m4v|avi|mkv)(\?|#|$)/i.test(lowerUrl)) {
    throw new CpDomainError(400, 'CP Moments support photos only. Video upload is disabled.');
  }
  const partnerUid = rel.userAUid === params.uid ? rel.userBUid : rel.userAUid;
  const mediaType = 'photo' as const;
  const safeUrl = validateSafeMediaUrl(params.mediaUrl);
  const caption = String(params.caption || '').trim().slice(0, 300);
  const id = `cpm_${crypto.randomBytes(8).toString('hex')}`;

  const inserted = await pool.query<{ created_at: Date }>(
    `INSERT INTO public.cp_moments (id, relationship_id, author_uid, media_type, media_url, caption)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING created_at`,
    [id, rel.id, params.uid, mediaType, safeUrl, caption]
  );

  const memberMap = await getMemberSummaryMap([params.uid, partnerUid]);
  const author = memberMap.get(params.uid);
  const partner = memberMap.get(partnerUid);

  await logCpHistoryEvent({
    relationshipId: rel.id,
    actorUid: params.uid,
    partnerUid,
    eventType: 'moment_added',
    title: 'Shared a CP Photo Moment',
    detail: caption || 'Uploaded a new photo memory.',
    metadata: { momentId: id, mediaType },
  });

  return {
    partnerUidInternal: partnerUid,
    moment: {
      id,
      relationshipId: rel.id,
      authorUid: author?.publicId || params.uid,
      authorPublicId: author?.publicId || params.uid,
      authorName: author?.name || 'Partner',
      authorPhotoUrl: author?.photoUrl ?? null,
      partnerUid: partner?.publicId || partnerUid,
      partnerPublicId: partner?.publicId || partnerUid,
      partnerName: partner?.name || 'Partner',
      partnerPhotoUrl: partner?.photoUrl ?? null,
      ringName: rel.ringName,
      isOwn: true,
      mediaType: 'photo',
      mediaUrl: safeUrl,
      caption,
      likesCount: 0,
      liked: false,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: new Date(inserted.rows[0]?.created_at ?? Date.now()).toISOString(),
    },
  };
}

export async function deleteCpMoment(params: {
  uid: string;
  momentId: string;
}): Promise<{ deletedId: string; partnerUidInternal: string }> {
  await ensureCpCoupleTables();
  const rel = await getActiveRelationshipRow(params.uid);
  if (!rel) {
    throw new CpDomainError(403, 'No active CP relationship found.');
  }
  const partnerUid = rel.userAUid === params.uid ? rel.userBUid : rel.userAUid;
  const res = await pool.query<{ id: string; author_uid: string }>(
    `SELECT id, author_uid FROM public.cp_moments WHERE id = $1 AND relationship_id = $2 LIMIT 1`,
    [params.momentId, rel.id]
  );
  const row = res.rows[0];
  if (!row) {
    throw new CpDomainError(404, 'CP Moment not found.');
  }
  if (row.author_uid !== params.uid) {
    throw new CpDomainError(403, 'You can only delete moments that you posted.');
  }
  await pool.query(`DELETE FROM public.cp_moments WHERE id = $1 AND relationship_id = $2`, [
    row.id,
    rel.id,
  ]);
  return { deletedId: row.id, partnerUidInternal: partnerUid };
}

// =============================================================================
// CP TITLES (DERIVED FROM REAL LEVEL / DAYS / CHARM + EQUIPPERS)
// =============================================================================
export async function getCpTitles(uid: string): Promise<{
  hasActiveCp: boolean;
  titles: CpTitleItem[];
  equippedTitleKey: string | null;
}> {
  await ensureCpCoupleTables();
  const rel = await getActiveRelationshipRow(uid);
  if (!rel) {
    return {
      hasActiveCp: false,
      titles: buildTitlesCatalog({
        cpLevel: 0,
        cpCharm: 0,
        daysTogether: 0,
        selfEquippedKey: null,
        partnerEquippedKey: null,
      }),
      equippedTitleKey: null,
    };
  }
  const partnerUid = rel.userAUid === uid ? rel.userBUid : rel.userAUid;
  const daysTogether = computeDaysTogether(rel.startedAt);
  const levelInfo = getCpLevelInfo(rel.cpCharm);

  const equippedRows = await pool.query<{ user_uid: string; title_key: string }>(
    `SELECT user_uid, title_key FROM public.cp_equipped_titles WHERE relationship_id = $1`,
    [rel.id]
  );
  const selfEquippedKey =
    equippedRows.rows.find((r) => r.user_uid === uid)?.title_key ?? null;
  const partnerEquippedKey =
    equippedRows.rows.find((r) => r.user_uid === partnerUid)?.title_key ?? null;

  const titles = buildTitlesCatalog({
    cpLevel: levelInfo.level,
    cpCharm: rel.cpCharm,
    daysTogether,
    selfEquippedKey,
    partnerEquippedKey,
  });

  return {
    hasActiveCp: true,
    titles,
    equippedTitleKey: selfEquippedKey,
  };
}

export async function equipCpTitle(params: {
  uid: string;
  titleKey: string | null;
}): Promise<{ equippedTitleKey: string | null; titleName: string | null; partnerUidInternal: string }> {
  await ensureCpCoupleTables();
  const rel = await getActiveRelationshipRow(params.uid);
  if (!rel) {
    throw new CpDomainError(403, 'You need an active CP partner to equip a CP Title.');
  }
  const partnerUid = rel.userAUid === params.uid ? rel.userBUid : rel.userAUid;

  if (!params.titleKey) {
    await pool.query(
      `DELETE FROM public.cp_equipped_titles WHERE relationship_id = $1 AND user_uid = $2`,
      [rel.id, params.uid]
    );
    return { equippedTitleKey: null, titleName: null, partnerUidInternal: partnerUid };
  }

  const daysTogether = computeDaysTogether(rel.startedAt);
  const levelInfo = getCpLevelInfo(rel.cpCharm);
  const catalog = buildTitlesCatalog({
    cpLevel: levelInfo.level,
    cpCharm: rel.cpCharm,
    daysTogether,
    selfEquippedKey: null,
    partnerEquippedKey: null,
  });
  const target = catalog.find((t) => t.key === params.titleKey);
  if (!target) {
    throw new CpDomainError(404, 'CP Title not found.');
  }
  if (!target.unlocked) {
    throw new CpDomainError(403, `Unlock requirement not met: ${target.requirementLabel}.`);
  }

  await pool.query(
    `INSERT INTO public.cp_equipped_titles (relationship_id, user_uid, title_key, updated_at)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (relationship_id, user_uid)
     DO UPDATE SET title_key = EXCLUDED.title_key, updated_at = NOW()`,
    [rel.id, params.uid, target.key]
  );

  await logCpHistoryEvent({
    relationshipId: rel.id,
    actorUid: params.uid,
    partnerUid,
    eventType: 'title_equipped',
    title: `Equipped Title: ${target.name}`,
    detail: `Active CP Title set to "${target.name}" (${target.requirementLabel}).`,
    metadata: { titleKey: target.key, titleName: target.name },
  });

  return {
    equippedTitleKey: target.key,
    titleName: target.name,
    partnerUidInternal: partnerUid,
  };
}

// =============================================================================
// CP ANNIVERSARY CELEBRATE (IDEMPOTENT)
// =============================================================================
export async function celebrateCpAnniversaryAtomic(params: {
  uid: string;
  milestoneKey?: string;
}): Promise<{
  milestone: CpAnniversaryMilestone;
  alreadyCelebrated: boolean;
  partnerUidInternal: string;
}> {
  await ensureCpCoupleTables();
  const rel = await getActiveRelationshipRow(params.uid);
  if (!rel) {
    throw new CpDomainError(403, 'You need an active CP relationship to celebrate an anniversary.');
  }
  const partnerUid = rel.userAUid === params.uid ? rel.userBUid : rel.userAUid;
  const daysTogether = computeDaysTogether(rel.startedAt);

  const reachedMilestones = ANNIVERSARY_MILESTONES.filter((m) => daysTogether >= m.days);
  if (reachedMilestones.length === 0) {
    throw new CpDomainError(400, 'No anniversary milestone reached yet.');
  }

  const targetDef = params.milestoneKey
    ? ANNIVERSARY_MILESTONES.find((m) => m.key === params.milestoneKey)
    : reachedMilestones[reachedMilestones.length - 1];

  if (!targetDef) {
    throw new CpDomainError(404, 'Unknown anniversary milestone.');
  }
  if (daysTogether < targetDef.days) {
    throw new CpDomainError(
      400,
      `${targetDef.label} unlocks after ${targetDef.days} days together (currently Day ${daysTogether}).`
    );
  }

  const client = await pool.connect();
  let insertedNew = false;
  let claimedAtIso = new Date().toISOString();
  try {
    await client.query('BEGIN');
    const ins = await client.query<{ id: number; claimed_at: Date }>(
      `INSERT INTO public.cp_anniversary_claims (relationship_id, milestone_key, claimed_by_uid, days_together)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (relationship_id, milestone_key) DO NOTHING
       RETURNING id, claimed_at`,
      [rel.id, targetDef.key, params.uid, daysTogether]
    );
    if (ins.rows.length > 0) {
      insertedNew = true;
      claimedAtIso = new Date(ins.rows[0].claimed_at).toISOString();
    } else {
      const existing = await client.query<{ claimed_at: Date }>(
        `SELECT claimed_at FROM public.cp_anniversary_claims WHERE relationship_id = $1 AND milestone_key = $2 LIMIT 1`,
        [rel.id, targetDef.key]
      );
      if (existing.rows[0]) {
        claimedAtIso = new Date(existing.rows[0].claimed_at).toISOString();
      }
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  if (insertedNew) {
    const memberMap = await getMemberSummaryMap([params.uid, partnerUid]);
    const actorName = memberMap.get(params.uid)?.name || 'Your CP Partner';
    await Promise.all([
      db.insert(notifications).values([
        {
          userUid: partnerUid,
          type: 'cp',
          title: `CP Anniversary: ${targetDef.label}`,
          body: `${actorName} celebrated your ${targetDef.label} (${daysTogether} days together)!`,
          metadata: { relationshipId: rel.id, milestoneKey: targetDef.key, daysTogether },
        },
        {
          userUid: params.uid,
          type: 'cp',
          title: `CP Anniversary: ${targetDef.label}`,
          body: `You celebrated your ${targetDef.label} (${daysTogether} days together)!`,
          metadata: { relationshipId: rel.id, milestoneKey: targetDef.key, daysTogether },
        },
      ]),
      logCpHistoryEvent({
        relationshipId: rel.id,
        actorUid: params.uid,
        partnerUid,
        eventType: 'anniversary_celebrated',
        title: `Celebrated ${targetDef.label}`,
        detail: `Marked ${daysTogether} days together as a CP couple.`,
        metadata: { milestoneKey: targetDef.key, daysTogether },
      }),
    ]);
  }

  return {
    alreadyCelebrated: !insertedNew,
    partnerUidInternal: partnerUid,
    milestone: {
      key: targetDef.key,
      label: targetDef.label,
      days: targetDef.days,
      reached: true,
      celebrated: true,
      celebratedAt: claimedAtIso,
    },
  };
}

// =============================================================================
// CP HISTORY – FOCUSED BOND TIMELINE (FORMATION + REAL ACHIEVED LEVEL DATES)
// =============================================================================
export async function getCpHistory(uid: string): Promise<{ events: CpHistoryEntry[] }> {
  await ensureCpCoupleTables();
  const activeRel = await getActiveRelationshipRow(uid);
  const targetRel =
    activeRel ??
    (
      await db
        .select()
        .from(cpRelationships)
        .where(or(eq(cpRelationships.userAUid, uid), eq(cpRelationships.userBUid, uid)))
        .orderBy(desc(cpRelationships.startedAt))
        .limit(1)
    )[0] ??
    null;

  if (!targetRel) {
    return { events: [] };
  }

  const [memberMap, srConfig, ledgerRows, levelUpEventsRes] = await Promise.all([
    getMemberSummaryMap([targetRel.userAUid, targetRel.userBUid]),
    getCpSoulRealmConfig(),
    pool.query<{ level_after: number; achieved_at: Date }>(
      `SELECT level_after, MIN(created_at) AS achieved_at
         FROM public.cp_soul_realm_exp_ledger
        WHERE relationship_id = $1
        GROUP BY level_after
        ORDER BY level_after ASC`,
      [targetRel.id]
    ),
    pool.query<{ metadata: Record<string, unknown>; created_at: Date }>(
      `SELECT metadata, created_at
         FROM public.cp_history_events
        WHERE relationship_id = $1
          AND event_type = 'soul_realm_level_up'
        ORDER BY created_at ASC`,
      [targetRel.id]
    ),
  ]);

  const userA = memberMap.get(targetRel.userAUid);
  const userB = memberMap.get(targetRel.userBUid);
  const partnerA = {
    publicId: userA?.publicId || targetRel.userAUid,
    name: userA?.name || 'Player',
    photoUrl: userA?.photoUrl ?? null,
  };
  const partnerB = {
    publicId: userB?.publicId || targetRel.userBUid,
    name: userB?.name || 'Player',
    photoUrl: userB?.photoUrl ?? null,
  };

  const timeline: CpHistoryEntry[] = [];

  // A. CP Formation
  timeline.push({
    id: `formation_${targetRel.id}`,
    eventType: 'couple_formed',
    title: 'CP Formation',
    detail: `${partnerA.name} and ${partnerB.name} became CP partners (${targetRel.ringName}).`,
    createdAt: targetRel.startedAt.toISOString(),
    partnerA,
    partnerB,
    metadata: {
      relationshipId: targetRel.id,
      ringNumber: targetRel.ringNumber,
      ringName: targetRel.ringName,
    },
  });

  // B. CP Level History (real recorded dates only, Lv.1..achievedLevel)
  const srCalc = computeSoulRealmLevelFromExp(Number(targetRel.soulRealmExp ?? 0), srConfig);
  const currentLevel = Math.max(1, srCalc.level);

  const levelAchievedAtMap = new Map<number, Date>();
  levelAchievedAtMap.set(1, new Date(targetRel.startedAt));

  const recordTimestamp = (lvl: number, dt: Date) => {
    if (!Number.isFinite(dt.getTime())) return;
    const prev = levelAchievedAtMap.get(lvl);
    if (!prev || dt.getTime() < prev.getTime()) {
      levelAchievedAtMap.set(lvl, dt);
    }
  };

  for (const row of ledgerRows.rows) {
    const lvlAfter = Number(row.level_after ?? 0);
    const dt = new Date(row.achieved_at);
    if (lvlAfter >= 1) {
      for (let lv = 2; lv <= Math.min(currentLevel, lvlAfter); lv++) {
        recordTimestamp(lv, dt);
      }
    }
  }

  for (const ev of levelUpEventsRes.rows) {
    const nextLv = Number(ev.metadata?.nextLevel ?? 0);
    const dt = new Date(ev.created_at);
    if (nextLv >= 2) {
      for (let lv = 2; lv <= Math.min(currentLevel, nextLv); lv++) {
        recordTimestamp(lv, dt);
      }
    }
  }

  for (let lv = 1; lv <= currentLevel; lv++) {
    const recordedAt = levelAchievedAtMap.get(lv);
    if (!recordedAt) continue; // Never invent or alter historical dates
    const stage = srConfig.levels.find((s) => s.level === lv);
    timeline.push({
      id: `sr_level_${targetRel.id}_${lv}`,
      eventType: 'soul_realm_level_up',
      title: `CP Level ${lv} Achieved`,
      detail: stage
        ? `${stage.islandStageName} · ${stage.title}`
        : `Soul-Realm Level ${lv} unlocked`,
      createdAt: recordedAt.toISOString(),
      level: lv,
      stageName: stage?.islandStageName ?? `Level ${lv}`,
      metadata: {
        relationshipId: targetRel.id,
        level: lv,
      },
    });
  }

  timeline.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  return { events: timeline };
}

// =============================================================================
// CP LEADERBOARD – DAILY TOP 10 (RESETS DAILY AT 12:00 AM IST / UTC+05:30)
// Ranked strictly by daily Soul-Realm upgrade EXP earned on the target IST day
// =============================================================================
const VALID_DAILY_EXP_SOURCES = [
  'daily_checkin',
  'cp_gift',
  'cp_moment',
  'anniversary',
  'water_tree',
  'feed_pet',
  'play_together',
];

async function computeDailyTop10ForIstDate(
  istDateKey: string,
  viewerUid: string,
  onlyActiveCouples: boolean
): Promise<{
  entries: CpLeaderboardEntry[];
  myRank: number | null;
  myDailyExp: number;
  totalCouples: number;
}> {
  const { startUtc, endUtc } = getIstDayBoundsUtc(istDateKey);

  const [topRowsRes, totalCountRes, srConfig, viewerRel] = await Promise.all([
    pool.query<{
      relationship_id: string;
      daily_exp: string;
      first_exp_at: Date;
      user_a_uid: string;
      user_b_uid: string;
      ring_number: number;
      ring_name: string;
      cp_charm: number;
      soul_realm_exp: string;
      soul_realm_level: number;
      started_at: Date;
    }>(
      `SELECT l.relationship_id,
              COALESCE(SUM(l.delta), 0)::bigint::text AS daily_exp,
              MIN(l.created_at) AS first_exp_at,
              r.user_a_uid,
              r.user_b_uid,
              r.ring_number,
              r.ring_name,
              r.cp_charm,
              r.soul_realm_exp::text AS soul_realm_exp,
              r.soul_realm_level,
              r.started_at
         FROM public.cp_soul_realm_exp_ledger l
         INNER JOIN public.cp_relationships r ON r.id = l.relationship_id
        WHERE l.delta > 0
          AND l.source = ANY($1)
          AND l.created_at >= $2
          AND l.created_at < $3
          ${onlyActiveCouples ? "AND r.status = 'active'" : ''}
        GROUP BY l.relationship_id, r.user_a_uid, r.user_b_uid, r.ring_number, r.ring_name,
                 r.cp_charm, r.soul_realm_exp, r.soul_realm_level, r.started_at
        HAVING COALESCE(SUM(l.delta), 0) > 0
        ORDER BY COALESCE(SUM(l.delta), 0) DESC, MIN(l.created_at) ASC, r.started_at ASC
        LIMIT 10`,
      [VALID_DAILY_EXP_SOURCES, startUtc, endUtc]
    ),
    pool.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt
         FROM (
           SELECT l.relationship_id
             FROM public.cp_soul_realm_exp_ledger l
             INNER JOIN public.cp_relationships r ON r.id = l.relationship_id
            WHERE l.delta > 0
              AND l.source = ANY($1)
              AND l.created_at >= $2
              AND l.created_at < $3
              ${onlyActiveCouples ? "AND r.status = 'active'" : ''}
            GROUP BY l.relationship_id
            HAVING COALESCE(SUM(l.delta), 0) > 0
         ) sub`,
      [VALID_DAILY_EXP_SOURCES, startUtc, endUtc]
    ),
    getCpSoulRealmConfig(),
    getActiveRelationshipRow(viewerUid),
  ]);

  const totalCouples = Number(totalCountRes.rows[0]?.cnt ?? topRowsRes.rows.length);
  if (topRowsRes.rows.length === 0) {
    return { entries: [], myRank: null, myDailyExp: 0, totalCouples: 0 };
  }

  const allUids = topRowsRes.rows.flatMap((r) => [r.user_a_uid, r.user_b_uid]);
  const [memberMap, ringCatalog] = await Promise.all([
    getMemberSummaryMap(allUids),
    db.select().from(shopItems).where(eq(shopItems.category, 'ring')),
  ]);

  const ringByNumber = new Map<number, typeof shopItems.$inferSelect>();
  for (const item of ringCatalog) {
    if (typeof item.ringNumber === 'number' && !ringByNumber.has(item.ringNumber)) {
      ringByNumber.set(item.ringNumber, item);
    }
  }

  let myRank: number | null = null;
  let myDailyExp = 0;

  const entries: CpLeaderboardEntry[] = topRowsRes.rows.map((row, idx) => {
    const rank = idx + 1;
    const isMine = row.user_a_uid === viewerUid || row.user_b_uid === viewerUid;
    const dailyExp = Number(row.daily_exp ?? 0);
    if (isMine) {
      myRank = rank;
      myDailyExp = dailyExp;
    }
    const a = memberMap.get(row.user_a_uid);
    const b = memberMap.get(row.user_b_uid);
    const ring = ringByNumber.get(row.ring_number);
    const lvl = getCpLevelInfo(row.cp_charm);
    const srCalc = computeSoulRealmLevelFromExp(Number(row.soul_realm_exp ?? 0), srConfig);
    return {
      rank,
      relationshipId: row.relationship_id,
      userA: {
        publicId: a?.publicId || row.user_a_uid,
        name: a?.name || 'Player',
        photoUrl: a?.photoUrl ?? null,
        vipLevel: a?.vipLevel ?? 0,
      },
      userB: {
        publicId: b?.publicId || row.user_b_uid,
        name: b?.name || 'Player',
        photoUrl: b?.photoUrl ?? null,
        vipLevel: b?.vipLevel ?? 0,
      },
      ringNumber: row.ring_number,
      ringName: ring?.name || row.ring_name || 'Couple Bond Ring',
      ringImageUrl: ring?.imageUrl ?? null,
      cpCharm: Number(row.cp_charm ?? 0),
      cpLevel: lvl.level,
      cpLevelTitle: lvl.title,
      soulRealmLevel: srCalc.level,
      soulRealmStageName: srCalc.currentStage.islandStageName,
      dailySoulRealmExp: dailyExp,
      daysTogether: computeDaysTogether(row.started_at),
      startedAt: new Date(row.started_at).toISOString(),
      isCurrentUserCouple: isMine,
    };
  });

  if (myRank === null && viewerRel) {
    const myRes = await pool.query<{ daily_exp: string; first_exp_at: Date }>(
      `SELECT COALESCE(SUM(delta), 0)::bigint::text AS daily_exp, MIN(created_at) AS first_exp_at
         FROM public.cp_soul_realm_exp_ledger
        WHERE relationship_id = $1
          AND delta > 0
          AND source = ANY($2)
          AND created_at >= $3
          AND created_at < $4`,
      [viewerRel.id, VALID_DAILY_EXP_SOURCES, startUtc, endUtc]
    );
    myDailyExp = Number(myRes.rows[0]?.daily_exp ?? 0);
    if (myDailyExp > 0) {
      const rankRes = await pool.query<{ rank: string }>(
        `SELECT (COUNT(*) + 1)::text AS rank
           FROM (
             SELECT l.relationship_id, SUM(l.delta) AS dexp, MIN(l.created_at) AS fts, r.started_at
               FROM public.cp_soul_realm_exp_ledger l
               INNER JOIN public.cp_relationships r ON r.id = l.relationship_id
              WHERE l.delta > 0
                AND l.source = ANY($1)
                AND l.created_at >= $2
                AND l.created_at < $3
                ${onlyActiveCouples ? "AND r.status = 'active'" : ''}
              GROUP BY l.relationship_id, r.started_at
              HAVING SUM(l.delta) > $4
                  OR (SUM(l.delta) = $4 AND (MIN(l.created_at) < $5 OR (MIN(l.created_at) = $5 AND r.started_at < $6)))
           ) higher`,
        [
          VALID_DAILY_EXP_SOURCES,
          startUtc,
          endUtc,
          myDailyExp,
          myRes.rows[0].first_exp_at,
          viewerRel.startedAt,
        ]
      );
      myRank = Number(rankRes.rows[0]?.rank ?? 0) || null;
    }
  }

  return { entries, myRank, myDailyExp, totalCouples };
}

async function saveDailyLeaderboardSnapshot(
  istDateKey: string,
  payload: { entries: CpLeaderboardEntry[]; totalCouples: number }
): Promise<void> {
  const sanitizedEntries = payload.entries.map((e) => ({ ...e, isCurrentUserCouple: false }));
  const snapshotObj = {
    istDate: istDateKey,
    totalCouples: payload.totalCouples,
    entries: sanitizedEntries,
  };
  if (hasCpDailyLbHistoryTable) {
    await pool
      .query(
        `INSERT INTO public.cp_daily_leaderboard_history (ist_date, snapshot)
         VALUES ($1, $2::jsonb)
         ON CONFLICT (ist_date) DO NOTHING`,
        [istDateKey, JSON.stringify(snapshotObj)]
      )
      .catch(() => {});
    return;
  }
  await db
    .insert(platformSettings)
    .values({
      key: `cp_daily_lb_history:${istDateKey}`,
      value: snapshotObj as unknown as Record<string, unknown>,
      updatedAt: new Date(),
    })
    .onConflictDoNothing()
    .catch(() => {});
}

async function readDailyLeaderboardSnapshot(
  istDateKey: string
): Promise<{ entries: CpLeaderboardEntry[]; totalCouples: number } | null> {
  if (hasCpDailyLbHistoryTable) {
    const res = await pool
      .query<{ snapshot: { entries?: CpLeaderboardEntry[]; totalCouples?: number } }>(
        `SELECT snapshot FROM public.cp_daily_leaderboard_history WHERE ist_date = $1 LIMIT 1`,
        [istDateKey]
      )
      .catch(() => ({ rows: [] }));
    const snap = res.rows[0]?.snapshot;
    if (snap && Array.isArray(snap.entries)) {
      return {
        entries: snap.entries,
        totalCouples: Number(snap.totalCouples ?? snap.entries.length),
      };
    }
  }
  const [row] = await db
    .select({ value: platformSettings.value })
    .from(platformSettings)
    .where(eq(platformSettings.key, `cp_daily_lb_history:${istDateKey}`))
    .limit(1);
  if (row?.value && typeof row.value === 'object') {
    const snap = row.value as { entries?: CpLeaderboardEntry[]; totalCouples?: number };
    if (Array.isArray(snap.entries)) {
      return {
        entries: snap.entries,
        totalCouples: Number(snap.totalCouples ?? snap.entries.length),
      };
    }
  }
  return null;
}

async function listHistoricalLeaderboardDates(todayIst: string): Promise<string[]> {
  const dateSet = new Set<string>([todayIst]);

  // Distinct past IST dates that have ledger EXP activity
  const ledgerDatesRes = await pool
    .query<{ ist_day: string }>(
      `SELECT DISTINCT TO_CHAR(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS ist_day
         FROM public.cp_soul_realm_exp_ledger
        WHERE delta > 0
          AND source = ANY($1)
          AND TO_CHAR(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') < $2
        ORDER BY ist_day DESC
        LIMIT 14`,
      [VALID_DAILY_EXP_SOURCES, todayIst]
    )
    .catch(() => ({ rows: [] }));

  for (const r of ledgerDatesRes.rows) {
    if (r.ist_day) dateSet.add(r.ist_day);
  }

  if (hasCpDailyLbHistoryTable) {
    const snapRes = await pool
      .query<{ ist_date: string }>(
        `SELECT ist_date FROM public.cp_daily_leaderboard_history ORDER BY ist_date DESC LIMIT 14`
      )
      .catch(() => ({ rows: [] }));
    for (const r of snapRes.rows) {
      if (r.ist_date) dateSet.add(r.ist_date);
    }
  } else {
    const psRows = await db
      .select({ key: platformSettings.key })
      .from(platformSettings)
      .where(sql`${platformSettings.key} LIKE 'cp_daily_lb_history:%'`)
      .catch(() => []);
    for (const r of psRows) {
      const d = r.key.replace('cp_daily_lb_history:', '');
      if (/^\d{4}-\d{2}-\d{2}$/.test(d)) dateSet.add(d);
    }
  }

  return Array.from(dateSet).sort((a, b) => (a > b ? -1 : a < b ? 1 : 0));
}

export async function getCpLeaderboard(
  uid: string,
  _limit = 10,
  requestedDate?: string
): Promise<CpLeaderboardResponse> {
  await ensureCpCoupleTables();
  const todayIst = getCurrentIstDateKey();
  const cleanRequested =
    requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) && requestedDate <= todayIst
      ? requestedDate
      : todayIst;

  const availableDates = await listHistoricalLeaderboardDates(todayIst);

  // Lazily snapshot yesterday (or most recent past date with ledger activity) if not yet persisted
  const pastDates = availableDates.filter((d) => d < todayIst).slice(0, 3);
  for (const pastDay of pastDates) {
    const existingSnap = await readDailyLeaderboardSnapshot(pastDay);
    if (!existingSnap) {
      const computed = await computeDailyTop10ForIstDate(pastDay, uid, false);
      if (computed.entries.length > 0) {
        await saveDailyLeaderboardSnapshot(pastDay, {
          entries: computed.entries,
          totalCouples: computed.totalCouples,
        });
      }
    }
  }

  if (cleanRequested < todayIst) {
    const snap = await readDailyLeaderboardSnapshot(cleanRequested);
    const activeRel = await getActiveRelationshipRow(uid);
    if (snap) {
      const myEntry = activeRel
        ? snap.entries.find((e) => e.relationshipId === activeRel.id)
        : undefined;
      return {
        entries: snap.entries.slice(0, 10).map((e) => ({
          ...e,
          isCurrentUserCouple: Boolean(activeRel && e.relationshipId === activeRel.id),
        })),
        myRank: myEntry?.rank ?? null,
        myDailyExp: myEntry?.dailySoulRealmExp ?? 0,
        totalCouples: snap.totalCouples,
        istDate: cleanRequested,
        isToday: false,
        availableDates,
      };
    }
    const pastComputed = await computeDailyTop10ForIstDate(cleanRequested, uid, false);
    if (pastComputed.entries.length > 0) {
      await saveDailyLeaderboardSnapshot(cleanRequested, {
        entries: pastComputed.entries,
        totalCouples: pastComputed.totalCouples,
      });
    }
    return {
      entries: pastComputed.entries.slice(0, 10),
      myRank: pastComputed.myRank,
      myDailyExp: pastComputed.myDailyExp,
      totalCouples: pastComputed.totalCouples,
      istDate: cleanRequested,
      isToday: false,
      availableDates,
    };
  }

  const todayComputed = await computeDailyTop10ForIstDate(todayIst, uid, true);
  return {
    entries: todayComputed.entries.slice(0, 10),
    myRank: todayComputed.myRank,
    myDailyExp: todayComputed.myDailyExp,
    totalCouples: todayComputed.totalCouples,
    istDate: todayIst,
    isToday: true,
    availableDates,
  };
}
