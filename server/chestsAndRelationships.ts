import crypto from 'crypto';
import { eq, sql } from 'drizzle-orm';
import { db, ensureTableWithAdminFallback, pool } from '../src/db/index.ts';
import {
  platformSettings,
  userInventory,
  vipMemberships,
  wallets,
  walletTransactions,
} from '../src/db/schema.ts';
import type {
  ConfigurableChestReward,
  RelationshipAdvancementSeatOccupant,
  RelationshipAdvancementState,
  RelationshipChestTierConfig,
  RelationshipChestTierKey,
  RoomChestClaimHistoryRecord,
  RoomChestOpeningAnimationStyle,
  RoomChestSlotConfig,
  RoomChestSlotRuntimeStatus,
  RoomChestSystemConfig,
  UserRoomChestSnapshot,
} from '../src/types.ts';

// =============================================================================
// TABLE INITIALIZATION & SAFE AUCTION RETIREMENT MIGRATION
// =============================================================================
let tablesEnsuredPromise: Promise<void> | null = null;

async function retirePendingAuctionSessionsSafely(): Promise<void> {
  // Check whether legacy auction tables exist in PostgreSQL before querying
  const existsRes = await pool
    .query<{ sessions_exists: boolean; bids_exists: boolean }>(
      `SELECT to_regclass('public.room_bidding_sessions') IS NOT NULL AS sessions_exists,
              to_regclass('public.room_bidding_bids') IS NOT NULL AS bids_exists`
    )
    .catch(() => null);

  if (existsRes?.rows[0]?.sessions_exists) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const activeSessions = await client.query<{ id: string; tag_label: string }>(
        `SELECT id, tag_label
           FROM public.room_bidding_sessions
          WHERE status = 'active'
          FOR UPDATE`
      );
      if (activeSessions.rows.length > 0 && existsRes.rows[0].bids_exists) {
        for (const sess of activeSessions.rows) {
          const bids = await client.query<{
            id: number;
            bidder_uid: string;
            amount_coins: string;
          }>(
            `SELECT id, bidder_uid, amount_coins
               FROM public.room_bidding_bids
              WHERE session_id = $1`,
            [sess.id]
          );
          for (const b of bids.rows) {
            const refundAmt = Math.max(0, Math.floor(Number(b.amount_coins || 0)));
            if (refundAmt <= 0) continue;
            const idemKey = `auction_retire_refund:${b.id}`;
            const already = await client.query<{ id: number }>(
              `SELECT id FROM public.wallet_transactions WHERE idempotency_key = $1 LIMIT 1`,
              [idemKey]
            );
            if (already.rows.length > 0) continue;

            const wRes = await client.query<{ coins: string }>(
              `SELECT coins FROM public.wallets WHERE user_uid = $1 FOR UPDATE`,
              [b.bidder_uid]
            );
            const curCoins = Number(wRes.rows[0]?.coins ?? 0);
            const nextCoins = curCoins + refundAmt;
            if (wRes.rows[0]) {
              await client.query(
                `UPDATE public.wallets
                    SET coins = $2,
                        total_spent_coins = GREATEST(0, total_spent_coins - $3),
                        updated_at = NOW()
                  WHERE user_uid = $1`,
                [b.bidder_uid, nextCoins, refundAmt]
              );
            }
            const txId = `tx_ref_${crypto.randomBytes(6).toString('hex')}`;
            await client.query(
              `INSERT INTO public.wallet_transactions
                (tx_id, user_uid, type, amount, balance_after, reference_type, reference_id, idempotency_key, description)
               VALUES ($1, $2, 'admin_adjust', $3, $4, 'auction_retirement', $5, $6, $7)`,
              [
                txId,
                b.bidder_uid,
                refundAmt,
                nextCoins,
                sess.id,
                idemKey,
                `Closed unfinalized round (${sess.tag_label || 'Auction'}) - coin refund`,
              ]
            );
          }
          await client.query(
            `UPDATE public.room_bidding_sessions
                SET status = 'cancelled',
                    completed_at = NOW(),
                    updated_at = NOW()
              WHERE id = $1`,
            [sess.id]
          );
        }
      }
      await client.query('COMMIT');
    } catch {
      await client.query('ROLLBACK').catch(() => {});
    } finally {
      client.release();
    }
  }

  // Coerce any legacy voice_rooms saved with 'Bidding' or 'Action' mode safely back to 'Normal'
  await pool
    .query(
      `UPDATE public.voice_rooms
          SET room_settings = jsonb_set(COALESCE(room_settings, '{}'::jsonb), '{roomMode}', '"Normal"'::jsonb),
              updated_at = NOW()
        WHERE room_settings->>'roomMode' IN ('Bidding', 'Action')`
    )
    .catch(() => {});
}

export function ensureChestsAndRelationshipTables(): Promise<void> {
  if (tablesEnsuredPromise) return tablesEnsuredPromise;
  tablesEnsuredPromise = (async () => {
    await ensureTableWithAdminFallback(
      'relationship_chest_progress',
      `CREATE TABLE IF NOT EXISTS public.relationship_chest_progress (
        pair_key TEXT PRIMARY KEY,
        user_a_uid TEXT NOT NULL,
        user_b_uid TEXT NOT NULL,
        tag_type TEXT NOT NULL DEFAULT 'bestie',
        cumulative_charm BIGINT NOT NULL DEFAULT 0,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`
    );

    await ensureTableWithAdminFallback(
      'relationship_chest_claims',
      `CREATE TABLE IF NOT EXISTS public.relationship_chest_claims (
        id SERIAL PRIMARY KEY,
        idempotency_key TEXT NOT NULL UNIQUE,
        pair_key TEXT NOT NULL,
        tier_key TEXT NOT NULL,
        user_uid TEXT NOT NULL,
        rewards_json JSONB NOT NULL DEFAULT '[]'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (pair_key, tier_key, user_uid)
      );
      CREATE INDEX IF NOT EXISTS rel_chest_claims_pair_idx
        ON public.relationship_chest_claims (pair_key, user_uid);`
    );

    await ensureTableWithAdminFallback(
      'room_chest_user_progress',
      `CREATE TABLE IF NOT EXISTS public.room_chest_user_progress (
        id SERIAL PRIMARY KEY,
        user_uid TEXT NOT NULL,
        cycle_key TEXT NOT NULL,
        elapsed_seconds INTEGER NOT NULL DEFAULT 0,
        last_room_id TEXT,
        last_heartbeat_at TIMESTAMPTZ,
        claimed_slots JSONB NOT NULL DEFAULT '[]'::jsonb,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (user_uid, cycle_key)
      );
      CREATE INDEX IF NOT EXISTS room_chest_progress_user_cycle_idx
        ON public.room_chest_user_progress (user_uid, cycle_key);`
    );

    await ensureTableWithAdminFallback(
      'room_chest_claims',
      `CREATE TABLE IF NOT EXISTS public.room_chest_claims (
        id SERIAL PRIMARY KEY,
        idempotency_key TEXT NOT NULL UNIQUE,
        user_uid TEXT NOT NULL,
        cycle_key TEXT NOT NULL,
        slot_index INTEGER NOT NULL,
        chest_id TEXT NOT NULL,
        is_vip BOOLEAN NOT NULL DEFAULT FALSE,
        rewards_json JSONB NOT NULL DEFAULT '[]'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (user_uid, cycle_key, slot_index)
      );`
    );

    await retirePendingAuctionSessionsSafely();
  })().catch((err) => {
    tablesEnsuredPromise = null;
    throw err;
  });
  return tablesEnsuredPromise;
}

// =============================================================================
// IN-MEMORY ACTIVE RELATIONSHIP SEATS PER ROOM
// =============================================================================
const roomRelationshipSeats = new Map<
  string,
  { leftUid: string | null; rightUid: string | null }
>();

export function getRoomRelationshipSeatUids(roomId: string) {
  return roomRelationshipSeats.get(roomId) ?? { leftUid: null, rightUid: null };
}

export function setRoomRelationshipSeatUid(
  roomId: string,
  side: 'left' | 'right',
  uid: string | null
) {
  const cur = roomRelationshipSeats.get(roomId) ?? { leftUid: null, rightUid: null };
  if (uid) {
    if (side === 'left' && cur.rightUid === uid) cur.rightUid = null;
    if (side === 'right' && cur.leftUid === uid) cur.leftUid = null;
  }
  if (side === 'left') cur.leftUid = uid;
  else cur.rightUid = uid;
  roomRelationshipSeats.set(roomId, cur);
  return cur;
}

export function clearUserFromRelationshipSeats(roomId: string, uid: string): boolean {
  const cur = roomRelationshipSeats.get(roomId);
  if (!cur) return false;
  let changed = false;
  if (cur.leftUid === uid) {
    cur.leftUid = null;
    changed = true;
  }
  if (cur.rightUid === uid) {
    cur.rightUid = null;
    changed = true;
  }
  if (changed) roomRelationshipSeats.set(roomId, cur);
  return changed;
}

// =============================================================================
// DEFAULT CONFIGURATIONS (100% Admin-Editable via Platform Settings)
// =============================================================================
const RELATIONSHIP_CHEST_CONFIG_KEY = 'relationship_chests_config_v1';
const ROOM_CHEST_CONFIG_KEY = 'room_chests_config_v1';

const ALLOWED_ANIMATION_STYLES = new Set<RoomChestOpeningAnimationStyle>([
  'gold_burst',
  'neon_vortex',
  'royal_beam',
  'crystal_shatter',
]);

export const DEFAULT_RELATIONSHIP_CHEST_TIERS: RelationshipChestTierConfig[] = [
  {
    tierKey: 'normal',
    name: 'Normal',
    requiredCharm: 100_000,
    labelShort: '100K',
    enabled: true,
    rewardMode: 'fixed',
    distributeToBothPartners: true,
    closedImageUrl: '/assets/chests/chest_1_locked.webp',
    openedImageUrl: '/assets/chests/chest_1_opened.webp',
    rewards: [
      {
        id: 'rel-norm-coins',
        rewardType: 'coins',
        label: '10,000 OG Coins',
        quantity: 10_000,
        durationDays: null,
        probabilityPercent: 100,
        enabled: true,
      },
    ],
  },
  {
    tierKey: 'advance',
    name: 'Advance',
    requiredCharm: 500_000,
    labelShort: '500K',
    enabled: true,
    rewardMode: 'fixed',
    distributeToBothPartners: true,
    closedImageUrl: '/assets/chests/chest_2_locked.webp',
    openedImageUrl: '/assets/chests/chest_2_opened.webp',
    rewards: [
      {
        id: 'rel-adv-coins',
        rewardType: 'coins',
        label: '50,000 OG Coins',
        quantity: 50_000,
        durationDays: null,
        probabilityPercent: 70,
        enabled: true,
      },
      {
        id: 'rel-adv-bubble',
        rewardType: 'chat_bubble',
        label: 'Royal Bond Bubble (7D)',
        itemId: 'bubble-2',
        quantity: 1,
        durationDays: 7,
        probabilityPercent: 30,
        enabled: true,
      },
    ],
  },
  {
    tierKey: 'rare',
    name: 'Rare',
    requiredCharm: 1_000_000,
    labelShort: '1M',
    enabled: true,
    rewardMode: 'fixed',
    distributeToBothPartners: true,
    closedImageUrl: '/assets/chests/chest_3_locked.webp',
    openedImageUrl: '/assets/chests/chest_3_opened.webp',
    rewards: [
      {
        id: 'rel-rare-coins',
        rewardType: 'coins',
        label: '120,000 OG Coins',
        quantity: 120_000,
        durationDays: null,
        probabilityPercent: 60,
        enabled: true,
      },
      {
        id: 'rel-rare-frame',
        rewardType: 'profile_frame',
        label: 'Amethyst Sovereign Frame (15D)',
        itemId: 'frame-5',
        quantity: 1,
        durationDays: 15,
        probabilityPercent: 40,
        enabled: true,
      },
    ],
  },
  {
    tierKey: 'epic',
    name: 'Epic',
    requiredCharm: 10_000_000,
    labelShort: '10M',
    enabled: true,
    rewardMode: 'fixed',
    distributeToBothPartners: true,
    closedImageUrl: '/assets/chests/chest_2_locked.webp',
    openedImageUrl: '/assets/chests/chest_2_opened.webp',
    rewards: [
      {
        id: 'rel-epic-coins',
        rewardType: 'coins',
        label: '500,000 OG Coins',
        quantity: 500_000,
        durationDays: null,
        probabilityPercent: 60,
        enabled: true,
      },
      {
        id: 'rel-epic-ring',
        rewardType: 'ring',
        label: 'Celestial Crown Ring (30D)',
        itemId: 'ring-3',
        quantity: 1,
        durationDays: 30,
        probabilityPercent: 40,
        enabled: true,
      },
    ],
  },
  {
    tierKey: 'legendary',
    name: 'Legendary',
    requiredCharm: 30_000_000,
    labelShort: '30M',
    enabled: true,
    rewardMode: 'fixed',
    distributeToBothPartners: true,
    closedImageUrl: '/assets/chests/chest_3_locked.webp',
    openedImageUrl: '/assets/chests/chest_3_opened.webp',
    rewards: [
      {
        id: 'rel-leg-coins',
        rewardType: 'coins',
        label: '2,000,000 OG Coins',
        quantity: 2_000_000,
        durationDays: null,
        probabilityPercent: 50,
        enabled: true,
      },
      {
        id: 'rel-leg-frame',
        rewardType: 'profile_frame',
        label: 'Imperial Legend Frame (Permanent)',
        itemId: 'frame-12',
        quantity: 1,
        durationDays: null,
        probabilityPercent: 50,
        enabled: true,
      },
    ],
  },
];

export const DEFAULT_ROOM_CHEST_CONFIG: RoomChestSystemConfig = {
  resetSchedule: 'daily',
  eligibleRoomTypes: ['Normal', 'Relationship', 'Music', 'Party', 'PK', 'Video', 'Official'],
  chests: [
    {
      slotIndex: 1,
      id: 'room-chest-1',
      name: 'Royal Spark Chest',
      chestType: 'normal',
      minVipLevel: 0,
      requiredSeconds: 180,
      closedImageUrl: '/assets/chests/chest_1_locked.webp',
      openedImageUrl: '/assets/chests/chest_1_opened.webp',
      openingAnimationStyle: 'gold_burst',
      openingAnimationUrl: null,
      rewardMode: 'fixed',
      enabled: true,
      rewards: [
        {
          id: 'rc-1-coins',
          rewardType: 'coins',
          label: '1,000 OG Coins',
          quantity: 1000,
          durationDays: null,
          probabilityPercent: 100,
          enabled: true,
        },
      ],
    },
    {
      slotIndex: 2,
      id: 'room-chest-2',
      name: 'Sapphire Wave Chest',
      chestType: 'normal',
      minVipLevel: 0,
      requiredSeconds: 300,
      closedImageUrl: '/assets/chests/chest_1_locked.webp',
      openedImageUrl: '/assets/chests/chest_1_opened.webp',
      openingAnimationStyle: 'neon_vortex',
      openingAnimationUrl: null,
      rewardMode: 'fixed',
      enabled: true,
      rewards: [
        {
          id: 'rc-2-coins',
          rewardType: 'coins',
          label: '2,500 OG Coins',
          quantity: 2500,
          durationDays: null,
          probabilityPercent: 100,
          enabled: true,
        },
      ],
    },
    {
      slotIndex: 3,
      id: 'room-chest-3',
      name: 'Crimson Ruby Chest',
      chestType: 'normal',
      minVipLevel: 0,
      requiredSeconds: 600,
      closedImageUrl: '/assets/chests/chest_2_locked.webp',
      openedImageUrl: '/assets/chests/chest_2_opened.webp',
      openingAnimationStyle: 'gold_burst',
      openingAnimationUrl: null,
      rewardMode: 'fixed',
      enabled: true,
      rewards: [
        {
          id: 'rc-3-coins',
          rewardType: 'coins',
          label: '5,000 OG Coins',
          quantity: 5000,
          durationDays: null,
          probabilityPercent: 100,
          enabled: true,
        },
      ],
    },
    {
      slotIndex: 4,
      id: 'room-chest-4-vip',
      name: 'Imperial VIP Chest I',
      chestType: 'vip',
      minVipLevel: 1,
      requiredSeconds: 600,
      closedImageUrl: '/assets/chests/chest_2_locked.webp',
      openedImageUrl: '/assets/chests/chest_2_opened.webp',
      openingAnimationStyle: 'royal_beam',
      openingAnimationUrl: null,
      rewardMode: 'fixed',
      enabled: true,
      rewards: [
        {
          id: 'rc-4-vip-coins',
          rewardType: 'coins',
          label: '15,000 OG Coins',
          quantity: 15_000,
          durationDays: null,
          probabilityPercent: 70,
          enabled: true,
        },
        {
          id: 'rc-4-vip-frame',
          rewardType: 'profile_frame',
          label: 'VIP Crown Frame (3D)',
          itemId: 'frame-4',
          quantity: 1,
          durationDays: 3,
          probabilityPercent: 30,
          enabled: true,
        },
      ],
    },
    {
      slotIndex: 5,
      id: 'room-chest-5',
      name: 'Amethyst Crest Chest',
      chestType: 'normal',
      minVipLevel: 0,
      requiredSeconds: 1200,
      closedImageUrl: '/assets/chests/chest_3_locked.webp',
      openedImageUrl: '/assets/chests/chest_3_opened.webp',
      openingAnimationStyle: 'crystal_shatter',
      openingAnimationUrl: null,
      rewardMode: 'fixed',
      enabled: true,
      rewards: [
        {
          id: 'rc-5-coins',
          rewardType: 'coins',
          label: '8,000 OG Coins',
          quantity: 8000,
          durationDays: null,
          probabilityPercent: 100,
          enabled: true,
        },
      ],
    },
    {
      slotIndex: 6,
      id: 'room-chest-6',
      name: 'Emerald Fortune Chest',
      chestType: 'normal',
      minVipLevel: 0,
      requiredSeconds: 1800,
      closedImageUrl: '/assets/chests/chest_2_locked.webp',
      openedImageUrl: '/assets/chests/chest_2_opened.webp',
      openingAnimationStyle: 'neon_vortex',
      openingAnimationUrl: null,
      rewardMode: 'fixed',
      enabled: true,
      rewards: [
        {
          id: 'rc-6-coins',
          rewardType: 'coins',
          label: '12,000 OG Coins',
          quantity: 12_000,
          durationDays: null,
          probabilityPercent: 100,
          enabled: true,
        },
      ],
    },
    {
      slotIndex: 7,
      id: 'room-chest-7',
      name: 'Rose Velvet Chest',
      chestType: 'normal',
      minVipLevel: 0,
      requiredSeconds: 2700,
      closedImageUrl: '/assets/chests/chest_3_locked.webp',
      openedImageUrl: '/assets/chests/chest_3_opened.webp',
      openingAnimationStyle: 'crystal_shatter',
      openingAnimationUrl: null,
      rewardMode: 'fixed',
      enabled: true,
      rewards: [
        {
          id: 'rc-7-coins',
          rewardType: 'coins',
          label: '20,000 OG Coins',
          quantity: 20_000,
          durationDays: null,
          probabilityPercent: 100,
          enabled: true,
        },
      ],
    },
    {
      slotIndex: 8,
      id: 'room-chest-8-vip',
      name: 'Sovereign VIP Chest II',
      chestType: 'vip',
      minVipLevel: 1,
      requiredSeconds: 3600,
      closedImageUrl: '/assets/chests/chest_3_locked.webp',
      openedImageUrl: '/assets/chests/chest_3_opened.webp',
      openingAnimationStyle: 'royal_beam',
      openingAnimationUrl: null,
      rewardMode: 'fixed',
      enabled: true,
      rewards: [
        {
          id: 'rc-8-vip-coins',
          rewardType: 'coins',
          label: '50,000 OG Coins',
          quantity: 50_000,
          durationDays: null,
          probabilityPercent: 60,
          enabled: true,
        },
        {
          id: 'rc-8-vip-ring',
          rewardType: 'ring',
          label: 'Sovereign Diamond Ring (7D)',
          itemId: 'ring-2',
          quantity: 1,
          durationDays: 7,
          probabilityPercent: 40,
          enabled: true,
        },
      ],
    },
  ],
};

// =============================================================================
// CONFIG LOAD / SAVE (Admin Panel)
// =============================================================================
function formatCompactCharmLabel(value: number): string {
  if (value >= 1_000_000) {
    const m = value / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (value >= 1_000) {
    const k = value / 1_000;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}K`;
  }
  return String(value);
}

function sanitizeRewardList(raw: unknown): ConfigurableChestReward[] {
  if (!Array.isArray(raw)) return [];
  const allowedTypes = new Set([
    'coins',
    'animated_gift',
    'gift',
    'profile_frame',
    'ring',
    'tag',
    'vip_reward',
    'seat_effect',
    'title',
    'chat_bubble',
    'inventory_item',
  ]);
  return raw.map((entry, idx) => {
    const r = (entry || {}) as Record<string, unknown>;
    const rawType = String(r.rewardType || 'coins');
    const rewardType = (allowedTypes.has(rawType) ? rawType : 'coins') as ConfigurableChestReward['rewardType'];
    const quantity = Math.max(1, Math.min(100_000_000, Math.floor(Number(r.quantity || 1))));
    const durNum =
      r.durationDays === null || r.durationDays === undefined || r.durationDays === ''
        ? null
        : Math.max(0, Math.min(3650, Math.floor(Number(r.durationDays))));
    const prob = Math.max(0, Math.min(100, Number(r.probabilityPercent ?? 100)));
    return {
      id: String(r.id || `rw-${idx + 1}-${Date.now().toString(36)}`).slice(0, 80),
      rewardType,
      label: String(r.label || `${quantity} ${rewardType}`).trim().slice(0, 96),
      itemId: typeof r.itemId === 'string' && r.itemId.trim() ? r.itemId.trim().slice(0, 80) : null,
      imageUrl: typeof r.imageUrl === 'string' && r.imageUrl.trim() ? r.imageUrl.trim().slice(0, 400) : null,
      quantity,
      durationDays: durNum && durNum > 0 ? durNum : null,
      probabilityPercent: Number.isFinite(prob) ? prob : 100,
      enabled: r.enabled !== false,
    };
  });
}

function sanitizeEligibleRoomTypes(raw: unknown): string[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return [...DEFAULT_ROOM_CHEST_CONFIG.eligibleRoomTypes];
  }
  const filtered = Array.from(
    new Set(
      raw
        .map((t) => String(t).trim())
        .filter((t) => Boolean(t) && t.toLowerCase() !== 'bidding' && t.toLowerCase() !== 'auction')
    )
  );
  return filtered.length > 0 ? filtered : [...DEFAULT_ROOM_CHEST_CONFIG.eligibleRoomTypes];
}

export async function getRelationshipChestConfig(): Promise<RelationshipChestTierConfig[]> {
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, RELATIONSHIP_CHEST_CONFIG_KEY))
    .limit(1);
  const rawTiers = (row?.value as { tiers?: unknown[] } | undefined)?.tiers;
  if (!Array.isArray(rawTiers) || rawTiers.length === 0) {
    return DEFAULT_RELATIONSHIP_CHEST_TIERS;
  }
  const byKey = new Map<string, Record<string, unknown>>();
  for (const item of rawTiers) {
    if (item && typeof item === 'object' && 'tierKey' in item) {
      byKey.set(String((item as { tierKey: unknown }).tierKey), item as Record<string, unknown>);
    }
  }
  return DEFAULT_RELATIONSHIP_CHEST_TIERS.map((def) => {
    const saved = byKey.get(def.tierKey);
    if (!saved) return def;
    const rewards = sanitizeRewardList(saved.rewards);
    const savedCharm = Number(saved.requiredCharm);
    const requiredCharm =
      Number.isFinite(savedCharm) && savedCharm >= 1000
        ? Math.min(1_000_000_000, Math.floor(savedCharm))
        : def.requiredCharm;
    const labelShort =
      typeof saved.labelShort === 'string' && saved.labelShort.trim()
        ? saved.labelShort.trim().slice(0, 12)
        : formatCompactCharmLabel(requiredCharm);
    return {
      tierKey: def.tierKey,
      name: String(saved.name || def.name).trim().slice(0, 40),
      requiredCharm,
      labelShort,
      enabled: saved.enabled !== false,
      rewardMode: saved.rewardMode === 'random' ? 'random' : 'fixed',
      distributeToBothPartners: saved.distributeToBothPartners !== false,
      closedImageUrl:
        typeof saved.closedImageUrl === 'string' && saved.closedImageUrl.trim()
          ? saved.closedImageUrl.trim().slice(0, 400)
          : def.closedImageUrl,
      openedImageUrl:
        typeof saved.openedImageUrl === 'string' && saved.openedImageUrl.trim()
          ? saved.openedImageUrl.trim().slice(0, 400)
          : def.openedImageUrl,
      rewards: rewards.length > 0 ? rewards : def.rewards,
    };
  });
}

export async function saveRelationshipChestConfig(
  tiersInput: unknown,
  actorUid: string
): Promise<RelationshipChestTierConfig[]> {
  const inputArr = Array.isArray(tiersInput) ? tiersInput : [];
  const byKey = new Map<string, Record<string, unknown>>();
  for (const item of inputArr) {
    if (item && typeof item === 'object' && 'tierKey' in item) {
      byKey.set(String((item as { tierKey: unknown }).tierKey), item as Record<string, unknown>);
    }
  }
  const sanitized = DEFAULT_RELATIONSHIP_CHEST_TIERS.map((def) => {
    const src = byKey.get(def.tierKey) || {};
    const rewards = sanitizeRewardList(src.rewards);
    const srcCharm = Number(src.requiredCharm);
    const requiredCharm =
      Number.isFinite(srcCharm) && srcCharm >= 1000
        ? Math.min(1_000_000_000, Math.floor(srcCharm))
        : def.requiredCharm;
    const labelShort =
      typeof src.labelShort === 'string' && src.labelShort.trim()
        ? src.labelShort.trim().slice(0, 12)
        : formatCompactCharmLabel(requiredCharm);
    return {
      tierKey: def.tierKey,
      name: String(src.name || def.name).trim().slice(0, 40),
      requiredCharm,
      labelShort,
      enabled: src.enabled !== false,
      rewardMode: src.rewardMode === 'random' ? 'random' : 'fixed',
      distributeToBothPartners: src.distributeToBothPartners !== false,
      closedImageUrl:
        typeof src.closedImageUrl === 'string' && src.closedImageUrl.trim()
          ? src.closedImageUrl.trim().slice(0, 400)
          : def.closedImageUrl,
      openedImageUrl:
        typeof src.openedImageUrl === 'string' && src.openedImageUrl.trim()
          ? src.openedImageUrl.trim().slice(0, 400)
          : def.openedImageUrl,
      rewards: rewards.length > 0 ? rewards : def.rewards,
    } satisfies RelationshipChestTierConfig;
  });

  await db
    .insert(platformSettings)
    .values({
      key: RELATIONSHIP_CHEST_CONFIG_KEY,
      value: { tiers: sanitized } as Record<string, unknown>,
      updatedByUid: actorUid,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        value: { tiers: sanitized } as Record<string, unknown>,
        updatedByUid: actorUid,
        updatedAt: new Date(),
      },
    });
  return sanitized;
}

export async function getRoomChestConfig(): Promise<RoomChestSystemConfig> {
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, ROOM_CHEST_CONFIG_KEY))
    .limit(1);
  const val = row?.value as Partial<RoomChestSystemConfig> | undefined;
  if (!val || !Array.isArray(val.chests) || val.chests.length === 0) {
    return DEFAULT_ROOM_CHEST_CONFIG;
  }
  const resetSchedule =
    val.resetSchedule === 'weekly' || val.resetSchedule === 'never' ? val.resetSchedule : 'daily';
  const eligibleRoomTypes = sanitizeEligibleRoomTypes(val.eligibleRoomTypes);

  const bySlot = new Map<number, Record<string, unknown>>();
  for (const item of val.chests as unknown as Record<string, unknown>[]) {
    const slot = Number(item?.slotIndex);
    if (Number.isInteger(slot) && slot >= 1 && slot <= 8) {
      bySlot.set(slot, item);
    }
  }
  const chests: RoomChestSlotConfig[] = DEFAULT_ROOM_CHEST_CONFIG.chests.map((def) => {
    const src = bySlot.get(def.slotIndex);
    if (!src) return def;
    const isDefaultVip = def.slotIndex === 4 || def.slotIndex === 8;
    const chestType =
      src.chestType === 'vip' || (src.chestType !== 'normal' && isDefaultVip) ? 'vip' : 'normal';
    const requiredSeconds = Math.max(
      15,
      Math.min(86400 * 7, Math.floor(Number(src.requiredSeconds ?? def.requiredSeconds)))
    );
    const minVipLevel =
      chestType === 'vip'
        ? Math.max(1, Math.min(20, Math.floor(Number(src.minVipLevel ?? def.minVipLevel ?? 1))))
        : 0;
    const rawStyle = String(src.openingAnimationStyle || def.openingAnimationStyle || 'gold_burst');
    const openingAnimationStyle = (
      ALLOWED_ANIMATION_STYLES.has(rawStyle as RoomChestOpeningAnimationStyle)
        ? rawStyle
        : def.openingAnimationStyle || 'gold_burst'
    ) as RoomChestOpeningAnimationStyle;
    const rewards = sanitizeRewardList(src.rewards);
    return {
      slotIndex: def.slotIndex,
      id: String(src.id || def.id).slice(0, 60),
      name: String(src.name || def.name).trim().slice(0, 50),
      chestType,
      minVipLevel,
      requiredSeconds,
      closedImageUrl:
        typeof src.closedImageUrl === 'string' && src.closedImageUrl.trim()
          ? src.closedImageUrl.trim().slice(0, 400)
          : def.closedImageUrl,
      openedImageUrl:
        typeof src.openedImageUrl === 'string' && src.openedImageUrl.trim()
          ? src.openedImageUrl.trim().slice(0, 400)
          : def.openedImageUrl,
      openingAnimationStyle,
      openingAnimationUrl:
        typeof src.openingAnimationUrl === 'string' && src.openingAnimationUrl.trim()
          ? src.openingAnimationUrl.trim().slice(0, 400)
          : null,
      rewardMode: src.rewardMode === 'random' ? 'random' : 'fixed',
      enabled: src.enabled !== false,
      rewards: rewards.length > 0 ? rewards : def.rewards,
    };
  });

  return { resetSchedule, eligibleRoomTypes, chests };
}

export async function saveRoomChestConfig(
  input: Partial<RoomChestSystemConfig>,
  actorUid: string
): Promise<RoomChestSystemConfig> {
  const resetSchedule =
    input.resetSchedule === 'weekly' || input.resetSchedule === 'never'
      ? input.resetSchedule
      : 'daily';
  const eligibleRoomTypes = sanitizeEligibleRoomTypes(input.eligibleRoomTypes);

  const bySlot = new Map<number, Record<string, unknown>>();
  for (const item of (Array.isArray(input.chests) ? input.chests : []) as unknown as Record<string, unknown>[]) {
    const slot = Number(item?.slotIndex);
    if (Number.isInteger(slot) && slot >= 1 && slot <= 8) {
      bySlot.set(slot, item);
    }
  }
  const chests: RoomChestSlotConfig[] = DEFAULT_ROOM_CHEST_CONFIG.chests.map((def) => {
    const src = bySlot.get(def.slotIndex) || {};
    const isDefaultVip = def.slotIndex === 4 || def.slotIndex === 8;
    const chestType =
      src.chestType === 'vip' || (src.chestType !== 'normal' && isDefaultVip) ? 'vip' : 'normal';
    const requiredSeconds = Math.max(
      15,
      Math.min(86400 * 7, Math.floor(Number(src.requiredSeconds ?? def.requiredSeconds)))
    );
    const minVipLevel =
      chestType === 'vip'
        ? Math.max(1, Math.min(20, Math.floor(Number(src.minVipLevel ?? def.minVipLevel ?? 1))))
        : 0;
    const rawStyle = String(src.openingAnimationStyle || def.openingAnimationStyle || 'gold_burst');
    const openingAnimationStyle = (
      ALLOWED_ANIMATION_STYLES.has(rawStyle as RoomChestOpeningAnimationStyle)
        ? rawStyle
        : def.openingAnimationStyle || 'gold_burst'
    ) as RoomChestOpeningAnimationStyle;
    const rewards = sanitizeRewardList(src.rewards);
    return {
      slotIndex: def.slotIndex,
      id: String(src.id || def.id).slice(0, 60),
      name: String(src.name || def.name).trim().slice(0, 50),
      chestType,
      minVipLevel,
      requiredSeconds,
      closedImageUrl:
        src.closedImageUrl === null
          ? null
          : typeof src.closedImageUrl === 'string' && src.closedImageUrl.trim()
            ? src.closedImageUrl.trim().slice(0, 400)
            : def.closedImageUrl,
      openedImageUrl:
        src.openedImageUrl === null
          ? null
          : typeof src.openedImageUrl === 'string' && src.openedImageUrl.trim()
            ? src.openedImageUrl.trim().slice(0, 400)
            : def.openedImageUrl,
      openingAnimationStyle,
      openingAnimationUrl:
        typeof src.openingAnimationUrl === 'string' && src.openingAnimationUrl.trim()
          ? src.openingAnimationUrl.trim().slice(0, 400)
          : null,
      rewardMode: src.rewardMode === 'random' ? 'random' : 'fixed',
      enabled: src.enabled !== false,
      rewards: rewards.length > 0 ? rewards : def.rewards,
    };
  });

  const payload: RoomChestSystemConfig = { resetSchedule, eligibleRoomTypes, chests };
  await db
    .insert(platformSettings)
    .values({
      key: ROOM_CHEST_CONFIG_KEY,
      value: payload as unknown as Record<string, unknown>,
      updatedByUid: actorUid,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        value: payload as unknown as Record<string, unknown>,
        updatedByUid: actorUid,
        updatedAt: new Date(),
      },
    });
  return payload;
}

// =============================================================================
// REWARD DISTRIBUTION HELPER (Inside an active DB transaction)
// =============================================================================
function pickRewardsToGrant(
  rewards: ConfigurableChestReward[],
  rewardMode: 'fixed' | 'random'
): ConfigurableChestReward[] {
  const active = rewards.filter((r) => r.enabled !== false);
  if (active.length === 0) return [];
  if (rewardMode === 'fixed') return active;
  const totalWeight = active.reduce((sum, r) => sum + Math.max(0.01, Number(r.probabilityPercent || 0)), 0);
  let roll = Math.random() * totalWeight;
  for (const r of active) {
    roll -= Math.max(0.01, Number(r.probabilityPercent || 0));
    if (roll <= 0) return [r];
  }
  return [active[active.length - 1]];
}

async function grantChestRewardsInTx(
  tx: typeof db,
  targetUid: string,
  rewards: ConfigurableChestReward[],
  sourceRefType: string,
  sourceRefId: string,
  descriptionPrefix: string
): Promise<Array<{ rewardType: string; label: string; quantity: number; durationDays: number | null; itemId: string | null }>> {
  const granted: Array<{
    rewardType: string;
    label: string;
    quantity: number;
    durationDays: number | null;
    itemId: string | null;
  }> = [];

  for (let i = 0; i < rewards.length; i++) {
    const rw = rewards[i];
    if (rw.rewardType === 'coins') {
      const amount = Math.max(1, Math.floor(Number(rw.quantity || 0)));
      const walletRows = await tx
        .select()
        .from(wallets)
        .where(eq(wallets.userUid, targetUid))
        .for('update');
      const curCoins = Number(walletRows[0]?.coins ?? 0);
      const nextCoins = curCoins + amount;
      if (walletRows[0]) {
        await tx
          .update(wallets)
          .set({ coins: nextCoins, updatedAt: new Date() })
          .where(eq(wallets.userUid, targetUid));
      } else {
        await tx.insert(wallets).values({
          userUid: targetUid,
          coins: nextCoins,
          updatedAt: new Date(),
        });
      }
      const txId = `tx_${crypto.randomBytes(6).toString('hex')}`;
      await tx.insert(walletTransactions).values({
        txId,
        userUid: targetUid,
        type: 'task_reward',
        amount,
        balanceAfter: nextCoins,
        referenceType: sourceRefType,
        referenceId: sourceRefId,
        idempotencyKey: `${sourceRefType}:${sourceRefId}:${targetUid}:${i}`,
        description: `${descriptionPrefix}: ${rw.label}`,
      });
    } else if (rw.rewardType === 'vip_reward') {
      const days = rw.durationDays && rw.durationDays > 0 ? rw.durationDays : 7;
      const levelMatch = String(rw.itemId || '').match(/(\d{1,2})/);
      const targetVipLevel = levelMatch
        ? Math.max(1, Math.min(18, Number(levelMatch[1])))
        : 1;
      const growthAdd = Math.max(100, Math.floor(Number(rw.quantity || 1) * 500));
      const existingVipRows = await tx
        .select()
        .from(vipMemberships)
        .where(eq(vipMemberships.userUid, targetUid))
        .limit(1);
      const cur = existingVipRows[0];
      const now = new Date();
      const baseExpiryMs =
        cur?.expiresAt && new Date(cur.expiresAt).getTime() > now.getTime()
          ? new Date(cur.expiresAt).getTime()
          : now.getTime();
      const nextExpiresAt = new Date(baseExpiryMs + days * 86400 * 1000);
      const nextVipLevel = Math.max(Number(cur?.vipLevel || 0), targetVipLevel);
      const nextGrowth = Number(cur?.vipGrowth || 0) + growthAdd;

      if (cur) {
        await tx
          .update(vipMemberships)
          .set({
            vipLevel: nextVipLevel,
            vipStatus: 'active',
            vipGrowth: nextGrowth,
            planLabel: rw.label || `Chest VIP ${nextVipLevel}`,
            expiresAt: nextExpiresAt,
            updatedAt: now,
          })
          .where(eq(vipMemberships.userUid, targetUid));
      } else {
        await tx.insert(vipMemberships).values({
          userUid: targetUid,
          vipLevel: nextVipLevel,
          vipStatus: 'active',
          vipGrowth: nextGrowth,
          planLabel: rw.label || `Chest VIP ${nextVipLevel}`,
          activatedAt: now,
          expiresAt: nextExpiresAt,
          updatedAt: now,
        });
      }
    } else {
      const categoryMap: Record<string, string> = {
        animated_gift: 'gift_pack',
        gift: 'gift_pack',
        profile_frame: 'frame',
        ring: 'ring',
        tag: 'tag',
        seat_effect: 'seat_effect',
        title: 'title',
        chat_bubble: 'bubble',
        inventory_item: 'item',
      };
      const invCategory = categoryMap[rw.rewardType] || 'item';
      const itemId = (rw.itemId && rw.itemId.trim()) || `${invCategory}-${rw.id}`;
      const qty = Math.max(1, Math.floor(Number(rw.quantity || 1)));
      const expiresAt =
        rw.durationDays && rw.durationDays > 0
          ? new Date(Date.now() + rw.durationDays * 86400 * 1000)
          : null;

      await tx
        .insert(userInventory)
        .values({
          userUid: targetUid,
          itemId,
          category: invCategory,
          quantity: qty,
          purchasedAt: new Date(),
          expiresAt,
        })
        .onConflictDoUpdate({
          target: [userInventory.userUid, userInventory.itemId],
          set: {
            quantity: sql`${userInventory.quantity} + ${qty}`,
            expiresAt: expiresAt
              ? sql`CASE WHEN ${userInventory.expiresAt} IS NULL THEN NULL WHEN ${userInventory.expiresAt} > ${expiresAt} THEN ${userInventory.expiresAt} ELSE ${expiresAt} END`
              : null,
          },
        });
    }

    granted.push({
      rewardType: rw.rewardType,
      label: rw.label,
      quantity: rw.quantity,
      durationDays: rw.durationDays ?? null,
      itemId: rw.itemId ?? null,
    });
  }

  return granted;
}

async function loadUserBriefMap(uids: string[]) {
  const unique = Array.from(new Set(uids.filter(Boolean)));
  const map = new Map<
    string,
    {
      uid: string;
      publicId: string;
      name: string;
      photoUrl: string | null;
      equippedFrameId: string | null;
      vipLevel: number;
    }
  >();
  if (unique.length === 0) return map;

  const res = await pool.query<{
    uid: string;
    public_id: string;
    display_name: string | null;
    photo_url: string | null;
    equipped_frame_id: string | null;
    vip_level: number | null;
    vip_status: string | null;
    expires_at: Date | null;
  }>(
    `SELECT u.uid, u.public_id, p.display_name, p.photo_url, p.equipped_frame_id,
            v.vip_level, v.vip_status, v.expires_at
       FROM public.users u
       LEFT JOIN public.profiles p ON p.user_uid = u.uid
       LEFT JOIN public.vip_memberships v ON v.user_uid = u.uid
      WHERE u.uid = ANY($1::text[])`,
    [unique]
  );

  const nowMs = Date.now();
  for (const row of res.rows) {
    const activeVip =
      row.vip_status === 'active' &&
      (!row.expires_at || new Date(row.expires_at).getTime() > nowMs)
        ? Number(row.vip_level || 0)
        : 0;
    map.set(row.uid, {
      uid: row.uid,
      publicId: row.public_id,
      name: row.display_name || row.public_id,
      photoUrl: row.photo_url || null,
      equippedFrameId: row.equipped_frame_id || null,
      vipLevel: activeVip,
    });
  }
  return map;
}

// =============================================================================
// RELATIONSHIP ADVANCEMENT & 5 RELATIONSHIP CHESTS
// =============================================================================
function makePairKey(uidA: string, uidB: string): string {
  const [a, b] = [uidA, uidB].sort();
  return `${a}::${b}`;
}

async function findActiveRelationshipBetween(uidA: string, uidB: string): Promise<{
  id: string;
  tagType: string;
  tagLabel: string;
} | null> {
  const [a, b] = [uidA, uidB].sort();
  const res = await pool.query<{ id: string; tag_type: string }>(
    `SELECT id, tag_type
       FROM public.relationship_tags
      WHERE status = 'active'
        AND ((user_a_uid = $1 AND user_b_uid = $2) OR (user_a_uid = $2 AND user_b_uid = $1))
      ORDER BY updated_at DESC
      LIMIT 1`,
    [a, b]
  );
  const row = res.rows[0];
  if (!row) return null;
  const labelMap: Record<string, string> = {
    bestie: 'BESTIES',
    besties: 'BESTIES',
    lover: 'LOVE',
    cp_partner: 'COUPLE',
    couple: 'COUPLE',
    bro: 'BRO',
    sister: 'SISTER',
    soulmate: 'SOULMATE',
    confident: 'GUARDIAN',
  };
  const key = String(row.tag_type || 'bestie').toLowerCase();
  return {
    id: row.id,
    tagType: key,
    tagLabel: labelMap[key] || key.toUpperCase(),
  };
}

export async function getRelationshipAdvancementState(
  roomId: string,
  viewerUid: string
): Promise<RelationshipAdvancementState> {
  await ensureChestsAndRelationshipTables();
  const tiers = await getRelationshipChestConfig();
  const seatUids = getRoomRelationshipSeatUids(roomId);
  const uids = [seatUids.leftUid, seatUids.rightUid].filter(Boolean) as string[];
  const briefMap = await loadUserBriefMap(uids);

  const toSeat = (uid: string | null): RelationshipAdvancementSeatOccupant | null => {
    if (!uid) return null;
    const info = briefMap.get(uid);
    if (!info) return null;
    return {
      uid: info.uid,
      publicId: info.publicId,
      name: info.name,
      photoUrl: info.photoUrl,
      equippedFrameId: info.equippedFrameId,
      vipLevel: info.vipLevel,
    };
  };

  const leftSeat = toSeat(seatUids.leftUid);
  const rightSeat = toSeat(seatUids.rightUid);

  let hasActiveRelationship = false;
  let activeTagKey: string | null = null;
  let activeTagLabel: string | null = null;
  let pairKey: string | null = null;
  let cumulativeCharm = 0;
  let claimedTiersBySelf: RelationshipChestTierKey[] = [];
  const claimedTiersByPair: Record<string, string[]> = {};

  if (leftSeat && rightSeat && leftSeat.uid !== rightSeat.uid) {
    const rel = await findActiveRelationshipBetween(leftSeat.uid, rightSeat.uid);
    if (rel) {
      hasActiveRelationship = true;
      activeTagKey = rel.tagType;
      activeTagLabel = rel.tagLabel;
      pairKey = makePairKey(leftSeat.uid, rightSeat.uid);

      const progRes = await pool.query<{ cumulative_charm: string }>(
        `SELECT cumulative_charm FROM public.relationship_chest_progress WHERE pair_key = $1 LIMIT 1`,
        [pairKey]
      );
      cumulativeCharm = Number(progRes.rows[0]?.cumulative_charm || 0);

      const claimRes = await pool.query<{ user_uid: string; tier_key: string }>(
        `SELECT user_uid, tier_key FROM public.relationship_chest_claims WHERE pair_key = $1`,
        [pairKey]
      );
      for (const c of claimRes.rows) {
        if (!claimedTiersByPair[c.user_uid]) claimedTiersByPair[c.user_uid] = [];
        claimedTiersByPair[c.user_uid].push(c.tier_key);
      }
      claimedTiersBySelf = (claimedTiersByPair[viewerUid] || []) as RelationshipChestTierKey[];
    }
  }

  return {
    roomId,
    leftSeat,
    rightSeat,
    hasActiveRelationship,
    activeTagKey,
    activeTagLabel,
    pairKey,
    cumulativeCharm,
    claimedTiersBySelf,
    claimedTiersByPair,
    tiers,
  };
}

export async function recordRelationshipAdvancementGiftCharm(params: {
  roomId: string;
  senderUid: string;
  recipientUid: string;
  charmAwarded: number;
}): Promise<{ updated: boolean; pairKey?: string; cumulativeCharm?: number }> {
  if (!params.roomId || params.charmAwarded <= 0 || params.senderUid === params.recipientUid) {
    return { updated: false };
  }
  const seatUids = getRoomRelationshipSeatUids(params.roomId);
  if (!seatUids.leftUid || !seatUids.rightUid) return { updated: false };

  const isPairGift =
    (seatUids.leftUid === params.senderUid && seatUids.rightUid === params.recipientUid) ||
    (seatUids.rightUid === params.senderUid && seatUids.leftUid === params.recipientUid);
  if (!isPairGift) {
    return { updated: false };
  }

  const rel = await findActiveRelationshipBetween(params.senderUid, params.recipientUid);
  if (!rel) return { updated: false };

  await ensureChestsAndRelationshipTables();
  const [userA, userB] = [params.senderUid, params.recipientUid].sort();
  const pairKey = makePairKey(userA, userB);

  const res = await pool.query<{ cumulative_charm: string }>(
    `INSERT INTO public.relationship_chest_progress (pair_key, user_a_uid, user_b_uid, tag_type, cumulative_charm, updated_at)
     VALUES ($1, $2, $3, $4, $5, NOW())
     ON CONFLICT (pair_key)
     DO UPDATE SET
       cumulative_charm = public.relationship_chest_progress.cumulative_charm + EXCLUDED.cumulative_charm,
       tag_type = EXCLUDED.tag_type,
       updated_at = NOW()
     RETURNING cumulative_charm`,
    [pairKey, userA, userB, rel.tagType, Math.floor(params.charmAwarded)]
  );

  return {
    updated: true,
    pairKey,
    cumulativeCharm: Number(res.rows[0]?.cumulative_charm || 0),
  };
}

export async function claimRelationshipChestAtomic(params: {
  roomId: string;
  userUid: string;
  tierKey: RelationshipChestTierKey;
  idempotencyKey?: string;
}): Promise<{
  tier: RelationshipChestTierConfig;
  grantedRewards: Array<{ rewardType: string; label: string; quantity: number; durationDays: number | null; itemId: string | null }>;
  state: RelationshipAdvancementState;
}> {
  await ensureChestsAndRelationshipTables();
  const tiers = await getRelationshipChestConfig();
  const tier = tiers.find((t) => t.tierKey === params.tierKey);
  if (!tier || !tier.enabled) {
    throw new Error('This relationship chest is currently unavailable.');
  }

  const seatUids = getRoomRelationshipSeatUids(params.roomId);
  if (!seatUids.leftUid || !seatUids.rightUid) {
    throw new Error('Both relationship seats must be occupied to claim Relationship Chests.');
  }
  if (seatUids.leftUid !== params.userUid && seatUids.rightUid !== params.userUid) {
    throw new Error('Only the two users occupying the relationship seats can claim this chest.');
  }
  const partnerUid = seatUids.leftUid === params.userUid ? seatUids.rightUid : seatUids.leftUid;
  const rel = await findActiveRelationshipBetween(params.userUid, partnerUid);
  if (!rel) {
    throw new Error('An active relationship tag between both seated users is required.');
  }

  const pairKey = makePairKey(params.userUid, partnerUid);
  const idem =
    params.idempotencyKey?.trim().slice(0, 120) ||
    `relchest:${pairKey}:${tier.tierKey}:${params.userUid}`;

  const grantedRewards = await db.transaction(async (tx) => {
    const progRes = await tx.execute(
      sql`SELECT cumulative_charm FROM public.relationship_chest_progress WHERE pair_key = ${pairKey} FOR UPDATE`
    );
    const cumulativeCharm = Number((progRes.rows[0] as { cumulative_charm?: string } | undefined)?.cumulative_charm || 0);
    if (cumulativeCharm < tier.requiredCharm) {
      throw new Error(
        `Need ${tier.requiredCharm.toLocaleString()} combined Charm gifting to unlock ${tier.name} Chest.`
      );
    }

    const existing = await tx.execute(
      sql`SELECT id FROM public.relationship_chest_claims WHERE pair_key = ${pairKey} AND tier_key = ${tier.tierKey} AND user_uid = ${params.userUid} LIMIT 1`
    );
    if (existing.rows.length > 0) {
      throw new Error('You have already claimed this Relationship Chest.');
    }

    const picked = pickRewardsToGrant(tier.rewards, tier.rewardMode);
    if (picked.length === 0) {
      throw new Error('No rewards are currently configured for this chest.');
    }

    const granted = await grantChestRewardsInTx(
      tx as unknown as typeof db,
      params.userUid,
      picked,
      'relationship_chest',
      `${pairKey}:${tier.tierKey}`,
      `Relationship ${tier.name} Chest`
    );

    await tx.execute(
      sql`INSERT INTO public.relationship_chest_claims (idempotency_key, pair_key, tier_key, user_uid, rewards_json)
          VALUES (${idem}, ${pairKey}, ${tier.tierKey}, ${params.userUid}, ${JSON.stringify(granted)}::jsonb)`
    );

    if (tier.distributeToBothPartners && partnerUid !== params.userUid) {
      const partnerClaimed = await tx.execute(
        sql`SELECT id FROM public.relationship_chest_claims WHERE pair_key = ${pairKey} AND tier_key = ${tier.tierKey} AND user_uid = ${partnerUid} LIMIT 1`
      );
      if (partnerClaimed.rows.length === 0) {
        const partnerGranted = await grantChestRewardsInTx(
          tx as unknown as typeof db,
          partnerUid,
          picked,
          'relationship_chest',
          `${pairKey}:${tier.tierKey}`,
          `Relationship ${tier.name} Chest (Partner Share)`
        );
        await tx.execute(
          sql`INSERT INTO public.relationship_chest_claims (idempotency_key, pair_key, tier_key, user_uid, rewards_json)
              VALUES (${`${idem}:partner`}, ${pairKey}, ${tier.tierKey}, ${partnerUid}, ${JSON.stringify(partnerGranted)}::jsonb)
              ON CONFLICT (pair_key, tier_key, user_uid) DO NOTHING`
        );
      }
    }

    return granted;
  });

  const state = await getRelationshipAdvancementState(params.roomId, params.userUid);
  return { tier, grantedRewards, state };
}

// =============================================================================
// ROOM CHEST SYSTEM (8 CHESTS: 6 NORMAL + 2 VIP EXCLUSIVE, SERVER-TRACKED TIME)
// =============================================================================
function computeCycleKey(schedule: 'daily' | 'weekly' | 'never'): string {
  if (schedule === 'never') return 'forever';
  const now = new Date();
  if (schedule === 'weekly') {
    const tmp = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const dayNum = tmp.getUTCDay() || 7;
    tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((tmp.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
    return `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  }
  return now.toISOString().slice(0, 10);
}

async function getServerVerifiedVipStatus(userUid: string): Promise<{ isVipActive: boolean; vipLevel: number }> {
  const [row] = await db
    .select({
      vipLevel: vipMemberships.vipLevel,
      vipStatus: vipMemberships.vipStatus,
      expiresAt: vipMemberships.expiresAt,
    })
    .from(vipMemberships)
    .where(eq(vipMemberships.userUid, userUid))
    .limit(1);

  if (!row) return { isVipActive: false, vipLevel: 0 };
  const notExpired = !row.expiresAt || new Date(row.expiresAt).getTime() > Date.now();
  const isVipActive = row.vipStatus === 'active' && notExpired && Number(row.vipLevel || 0) >= 1;
  return {
    isVipActive,
    vipLevel: isVipActive ? Number(row.vipLevel || 0) : 0,
  };
}

function buildUserRoomChestSnapshot(params: {
  config: RoomChestSystemConfig;
  cycleKey: string;
  eligibleRoom: boolean;
  elapsedSeconds: number;
  claimedSlots: number[];
  isVipActive: boolean;
  userVipLevel: number;
}): UserRoomChestSnapshot {
  const claimedSet = new Set(params.claimedSlots);
  let activeNormalCountdownAssigned = false;

  const slots: RoomChestSlotRuntimeStatus[] = params.config.chests.map((chest) => {
    if (!chest.enabled) {
      return {
        ...chest,
        remainingSeconds: chest.requiredSeconds,
        state: 'disabled',
      };
    }

    if (claimedSet.has(chest.slotIndex)) {
      return {
        ...chest,
        remainingSeconds: 0,
        state: 'opened',
      };
    }

    if (chest.chestType === 'vip') {
      const meetsVip = params.isVipActive && params.userVipLevel >= Math.max(1, chest.minVipLevel || 1);
      if (!meetsVip) {
        return {
          ...chest,
          remainingSeconds: chest.requiredSeconds,
          state: 'vip_locked',
        };
      }
      const remaining = Math.max(0, chest.requiredSeconds - params.elapsedSeconds);
      return {
        ...chest,
        remainingSeconds: remaining,
        state: remaining === 0 ? 'claimable' : 'countdown',
      };
    }

    const remaining = Math.max(0, chest.requiredSeconds - params.elapsedSeconds);
    if (remaining === 0) {
      return {
        ...chest,
        remainingSeconds: 0,
        state: 'claimable',
      };
    }

    if (!activeNormalCountdownAssigned) {
      activeNormalCountdownAssigned = true;
      return {
        ...chest,
        remainingSeconds: remaining,
        state: 'countdown',
      };
    }

    return {
      ...chest,
      remainingSeconds: remaining,
      state: 'preparing',
    };
  });

  return {
    cycleKey: params.cycleKey,
    resetSchedule: params.config.resetSchedule,
    eligibleRoom: params.eligibleRoom,
    elapsedSeconds: params.elapsedSeconds,
    isVipActive: params.isVipActive,
    userVipLevel: params.userVipLevel,
    serverNowMs: Date.now(),
    slots,
  };
}

export async function getUserRoomChestStatus(params: {
  userUid: string;
  roomMode?: string;
  isOfficialRoom?: boolean;
}): Promise<UserRoomChestSnapshot> {
  await ensureChestsAndRelationshipTables();
  const config = await getRoomChestConfig();
  const cycleKey = computeCycleKey(config.resetSchedule);
  const effectiveType = params.isOfficialRoom ? 'Official' : (params.roomMode || 'Normal');
  const eligibleRoom =
    config.eligibleRoomTypes.length === 0 ||
    config.eligibleRoomTypes.some((t) => t.toLowerCase() === effectiveType.toLowerCase());

  const [progRes, vipInfo] = await Promise.all([
    pool.query<{ elapsed_seconds: number; claimed_slots: unknown }>(
      `SELECT elapsed_seconds, claimed_slots
         FROM public.room_chest_user_progress
        WHERE user_uid = $1 AND cycle_key = $2
        LIMIT 1`,
      [params.userUid, cycleKey]
    ),
    getServerVerifiedVipStatus(params.userUid),
  ]);

  const row = progRes.rows[0];
  const elapsedSeconds = Number(row?.elapsed_seconds || 0);
  const claimedSlots = Array.isArray(row?.claimed_slots)
    ? (row!.claimed_slots as unknown[]).map(Number).filter((n) => Number.isInteger(n))
    : [];

  return buildUserRoomChestSnapshot({
    config,
    cycleKey,
    eligibleRoom,
    elapsedSeconds,
    claimedSlots,
    isVipActive: vipInfo.isVipActive,
    userVipLevel: vipInfo.vipLevel,
  });
}

export async function heartbeatUserRoomChest(params: {
  userUid: string;
  roomId: string;
  roomMode?: string;
  isOfficialRoom?: boolean;
  isLeaving?: boolean;
}): Promise<UserRoomChestSnapshot> {
  await ensureChestsAndRelationshipTables();
  const config = await getRoomChestConfig();
  const cycleKey = computeCycleKey(config.resetSchedule);
  const effectiveType = params.isOfficialRoom ? 'Official' : (params.roomMode || 'Normal');
  const eligibleRoom =
    config.eligibleRoomTypes.length === 0 ||
    config.eligibleRoomTypes.some((t) => t.toLowerCase() === effectiveType.toLowerCase());

  const now = new Date();
  const client = await pool.connect();
  let elapsedSeconds = 0;
  let claimedSlots: number[] = [];

  try {
    await client.query('BEGIN');
    const existing = await client.query<{
      id: number;
      elapsed_seconds: number;
      last_room_id: string | null;
      last_heartbeat_at: Date | null;
      claimed_slots: unknown;
    }>(
      `SELECT id, elapsed_seconds, last_room_id, last_heartbeat_at, claimed_slots
         FROM public.room_chest_user_progress
        WHERE user_uid = $1 AND cycle_key = $2
        FOR UPDATE`,
      [params.userUid, cycleKey]
    );

    if (!existing.rows[0]) {
      await client.query(
        `INSERT INTO public.room_chest_user_progress
          (user_uid, cycle_key, elapsed_seconds, last_room_id, last_heartbeat_at, claimed_slots, updated_at)
         VALUES ($1, $2, 0, $3, $4, '[]'::jsonb, NOW())`,
        [
          params.userUid,
          cycleKey,
          params.isLeaving || !eligibleRoom ? null : params.roomId,
          params.isLeaving || !eligibleRoom ? null : now,
        ]
      );
      elapsedSeconds = 0;
      claimedSlots = [];
    } else {
      const row = existing.rows[0];
      elapsedSeconds = Number(row.elapsed_seconds || 0);
      claimedSlots = Array.isArray(row.claimed_slots)
        ? (row.claimed_slots as unknown[]).map(Number).filter((n) => Number.isInteger(n))
        : [];

      if (eligibleRoom && row.last_room_id === params.roomId && row.last_heartbeat_at) {
        const diffSec = Math.floor((now.getTime() - new Date(row.last_heartbeat_at).getTime()) / 1000);
        if (diffSec >= 5 && diffSec <= 75) {
          elapsedSeconds += diffSec;
        } else if (diffSec > 75 && diffSec <= 120) {
          elapsedSeconds += 60;
        }
      }

      await client.query(
        `UPDATE public.room_chest_user_progress
            SET elapsed_seconds = $2,
                last_room_id = $3,
                last_heartbeat_at = $4,
                updated_at = NOW()
          WHERE id = $1`,
        [
          row.id,
          elapsedSeconds,
          params.isLeaving || !eligibleRoom ? null : params.roomId,
          params.isLeaving || !eligibleRoom ? null : now,
        ]
      );
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  const vipInfo = await getServerVerifiedVipStatus(params.userUid);
  return buildUserRoomChestSnapshot({
    config,
    cycleKey,
    eligibleRoom,
    elapsedSeconds,
    claimedSlots,
    isVipActive: vipInfo.isVipActive,
    userVipLevel: vipInfo.vipLevel,
  });
}

export async function claimRoomChestAtomic(params: {
  userUid: string;
  roomId: string;
  roomMode?: string;
  isOfficialRoom?: boolean;
  slotIndex: number;
  idempotencyKey?: string;
}): Promise<{
  slot: RoomChestSlotConfig;
  cycleKey: string;
  grantedRewards: Array<{ rewardType: string; label: string; quantity: number; durationDays: number | null; itemId: string | null }>;
  snapshot: UserRoomChestSnapshot;
}> {
  await ensureChestsAndRelationshipTables();
  const config = await getRoomChestConfig();
  const cycleKey = computeCycleKey(config.resetSchedule);
  const slot = config.chests.find((c) => c.slotIndex === params.slotIndex);
  if (!slot || !slot.enabled) {
    throw new Error('This Room Chest is currently disabled.');
  }

  const vipInfo = await getServerVerifiedVipStatus(params.userUid);
  if (slot.chestType === 'vip') {
    const reqVip = Math.max(1, slot.minVipLevel || 1);
    if (!vipInfo.isVipActive || vipInfo.vipLevel < reqVip) {
      throw new Error(
        vipInfo.isVipActive
          ? `VIP Level ${reqVip}+ required to claim ${slot.name}.`
          : `Active VIP membership is required to claim ${slot.name}.`
      );
    }
  }

  await heartbeatUserRoomChest({
    userUid: params.userUid,
    roomId: params.roomId,
    roomMode: params.roomMode,
    isOfficialRoom: params.isOfficialRoom,
    isLeaving: false,
  });

  const idem =
    params.idempotencyKey?.trim().slice(0, 120) ||
    `roomchest:${params.userUid}:${cycleKey}:${slot.slotIndex}`;

  const grantedRewards = await db.transaction(async (tx) => {
    const progRes = await tx.execute(
      sql`SELECT id, elapsed_seconds, claimed_slots
            FROM public.room_chest_user_progress
           WHERE user_uid = ${params.userUid} AND cycle_key = ${cycleKey}
           FOR UPDATE`
    );
    const row = progRes.rows[0] as
      | { id: number; elapsed_seconds: number; claimed_slots: unknown }
      | undefined;
    const elapsedSeconds = Number(row?.elapsed_seconds || 0);
    const claimedSlots = Array.isArray(row?.claimed_slots)
      ? (row!.claimed_slots as unknown[]).map(Number).filter((n) => Number.isInteger(n))
      : [];

    if (claimedSlots.includes(slot.slotIndex)) {
      throw new Error('You have already claimed this Room Chest for the current cycle.');
    }
    if (elapsedSeconds < slot.requiredSeconds) {
      const rem = slot.requiredSeconds - elapsedSeconds;
      throw new Error(`Spend ${rem} more seconds inside an eligible Voice Room to unlock ${slot.name}.`);
    }

    const existingClaim = await tx.execute(
      sql`SELECT id FROM public.room_chest_claims
           WHERE user_uid = ${params.userUid} AND cycle_key = ${cycleKey} AND slot_index = ${slot.slotIndex}
           LIMIT 1`
    );
    if (existingClaim.rows.length > 0) {
      throw new Error('This Room Chest has already been claimed.');
    }

    const picked = pickRewardsToGrant(slot.rewards, slot.rewardMode);
    if (picked.length === 0) {
      throw new Error('No rewards are configured for this Room Chest.');
    }

    const granted = await grantChestRewardsInTx(
      tx as unknown as typeof db,
      params.userUid,
      picked,
      'room_chest',
      `${cycleKey}:slot-${slot.slotIndex}`,
      slot.name
    );

    await tx.execute(
      sql`INSERT INTO public.room_chest_claims (idempotency_key, user_uid, cycle_key, slot_index, chest_id, is_vip, rewards_json)
          VALUES (${idem}, ${params.userUid}, ${cycleKey}, ${slot.slotIndex}, ${slot.id}, ${slot.chestType === 'vip'}, ${JSON.stringify(granted)}::jsonb)`
    );

    const nextClaimed = Array.from(new Set([...claimedSlots, slot.slotIndex])).sort((a, b) => a - b);
    if (row) {
      await tx.execute(
        sql`UPDATE public.room_chest_user_progress
               SET claimed_slots = ${JSON.stringify(nextClaimed)}::jsonb,
                   updated_at = NOW()
              WHERE id = ${row.id}`
      );
    }

    return granted;
  });

  const snapshot = await getUserRoomChestStatus({
    userUid: params.userUid,
    roomMode: params.roomMode,
    isOfficialRoom: params.isOfficialRoom,
  });

  return { slot, cycleKey, grantedRewards, snapshot };
}

export async function getRoomChestClaimHistory(limit = 100): Promise<RoomChestClaimHistoryRecord[]> {
  await ensureChestsAndRelationshipTables();
  const safeLimit = Math.max(1, Math.min(250, Math.floor(Number(limit || 100))));
  const config = await getRoomChestConfig();
  const chestNameBySlot = new Map<number, string>(
    config.chests.map((c) => [c.slotIndex, c.name])
  );

  const res = await pool.query<{
    id: number;
    user_uid: string;
    public_id: string | null;
    display_name: string | null;
    cycle_key: string;
    slot_index: number;
    chest_id: string;
    is_vip: boolean;
    rewards_json: unknown;
    created_at: Date;
  }>(
    `SELECT c.id,
            c.user_uid,
            u.public_id,
            p.display_name,
            c.cycle_key,
            c.slot_index,
            c.chest_id,
            c.is_vip,
            c.rewards_json,
            c.created_at
       FROM public.room_chest_claims c
       LEFT JOIN public.users u ON u.uid = c.user_uid
       LEFT JOIN public.profiles p ON p.user_uid = c.user_uid
      ORDER BY c.created_at DESC
      LIMIT $1`,
    [safeLimit]
  );

  return res.rows.map((r) => {
    const rawRewards = Array.isArray(r.rewards_json)
      ? (r.rewards_json as Array<Record<string, unknown>>)
      : [];
    return {
      id: Number(r.id),
      userUid: r.user_uid,
      publicId: r.public_id || r.user_uid,
      userName: r.display_name || r.public_id || 'User',
      cycleKey: r.cycle_key,
      slotIndex: Number(r.slot_index),
      chestId: r.chest_id,
      chestName: chestNameBySlot.get(Number(r.slot_index)) || `Room Chest ${r.slot_index}`,
      isVip: Boolean(r.is_vip),
      rewards: rawRewards.map((rw) => ({
        rewardType: String(rw.rewardType || 'coins'),
        label: String(rw.label || 'Reward'),
        quantity: Number(rw.quantity || 1),
        durationDays: typeof rw.durationDays === 'number' ? rw.durationDays : null,
      })),
      createdAt: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
    };
  });
}
