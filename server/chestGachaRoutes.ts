import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { and, asc, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import {
  auditLogs,
  gifts,
  managedChestClaims,
  managedChests,
  managedGachaSpins,
  managedGachas,
  profiles,
  shopItems,
  userInventory,
  users,
  vipMemberships,
  walletTransactions,
  wallets,
  type ManagedChestClaimRequirements,
  type ManagedChestRewardEntry,
  type ManagedGachaRewardEntry,
} from '../src/db/schema.ts';
import {
  EXCLUSIVE_SYSTEM_ITEM_IDS,
  invalidateUserViewCache,
  isSafeMediaReference,
} from '../src/db/repository.ts';
import type { RealtimeHub } from './realtime.ts';

interface AuthSessionReq extends Request {
  authSession?: {
    sid: string;
    uid: string;
    publicId: string;
    role: string;
    email?: string | null;
  };
  authSessionSid?: string;
  authUser?: {
    uid: string;
    publicId: string;
    role: string;
    email?: string | null;
  };
}

function getReqAuth(req: Request): {
  sid: string;
  uid: string;
  publicId: string;
  role: string;
  email?: string | null;
} | null {
  const r = req as AuthSessionReq;
  if (r.authSession?.uid) return r.authSession;
  if (r.authUser?.uid) {
    return {
      sid: r.authSessionSid || '',
      uid: r.authUser.uid,
      publicId: r.authUser.publicId,
      role: r.authUser.role,
      email: r.authUser.email ?? null,
    };
  }
  return null;
}

const VALID_CHEST_CATEGORIES = new Set(['global', 'event', 'vip']);
const VALID_CHEST_ANIMATIONS = new Set(['gold_burst', 'neon_vortex', 'royal_beam', 'crystal_shatter']);
const VALID_GACHA_ANIMATIONS = new Set(['crystal_orb', 'cosmic_spin', 'royal_burst', 'golden_vortex']);
const VALID_RARITIES = new Set(['common', 'rare', 'epic', 'legendary', 'mythic']);
const VALID_CHEST_REWARD_TYPES = new Set([
  'profile_frame',
  'animated_frame',
  'ring',
  'animated_ring',
  'gift',
  'animated_gift',
  'coins',
  'other_chest',
  'vip_reward',
  'exclusive_item',
  'custom_reward',
]);
const VALID_GACHA_REWARD_TYPES = new Set([
  'frame',
  'live_frame',
  'ring',
  'gift',
  'coins',
  'chest',
  'vip_item',
  'rare_item',
  'legendary_item',
  'custom_reward',
]);

function getIstDayKey(now = new Date()): string {
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  const d = new Date(istMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const LEGACY_FAMILY_ASSET_MAP: Record<string, string> = {
  '/assets/family/donation_chest.webp': '/assets/chests/donation_chest.webp',
  '/assets/family/open_chest.webp': '/assets/chests/open_chest.webp',
  '/assets/family/gacha_crystal.webp': '/assets/chests/gacha_crystal.webp',
  '/assets/family/create_pedestal.webp': '/assets/chests/chest_3_opened.webp',
  '/assets/family/discover_banner.webp': '/assets/chests/chest_1_opened.webp',
  '/assets/family/steal_hero.webp': '/assets/chests/chest_1_locked.webp',
};

function sanitizeMediaUrl(value: unknown, fallback: string | null = null): string | null {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  if (LEGACY_FAMILY_ASSET_MAP[trimmed]) {
    return LEGACY_FAMILY_ASSET_MAP[trimmed];
  }
  if (trimmed.startsWith('/assets/family/')) {
    return fallback || '/assets/chests/chest_1_locked.webp';
  }
  if (trimmed.startsWith('/assets/') || trimmed.startsWith('/api/media/') || isSafeMediaReference(trimmed)) {
    return trimmed.slice(0, 2048);
  }
  return fallback;
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = Math.floor(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function clampFloat(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n * 1000) / 1000));
}

function isSuperAdminOrAdmin(role?: string | null): boolean {
  return role === 'super_admin' || role === 'admin';
}

function pickWeightedSecure<T extends { probabilityPercent: number }>(items: T[]): T {
  if (items.length === 0) {
    throw new Error('No rewards configured.');
  }
  const scaled = items.map((item) => Math.max(1, Math.round(Math.max(0.001, Number(item.probabilityPercent || 0)) * 1000)));
  const totalWeight = scaled.reduce((sum, w) => sum + w, 0);
  const roll = crypto.randomInt(0, totalWeight);
  let cursor = 0;
  for (let i = 0; i < items.length; i += 1) {
    cursor += scaled[i];
    if (roll < cursor) {
      return items[i];
    }
  }
  return items[items.length - 1];
}

function normalizeProbabilities<T extends { id: string; probabilityPercent: number }>(
  items: T[]
): Array<T & { effectiveProbabilityPercent: number }> {
  const total = items.reduce((sum, r) => sum + Math.max(0.001, Number(r.probabilityPercent || 0)), 0);
  return items.map((r) => ({
    ...r,
    effectiveProbabilityPercent:
      total > 0 ? Math.round((Math.max(0.001, Number(r.probabilityPercent || 0)) / total) * 10000) / 100 : 0,
  }));
}

function validateAndCleanChestRewards(raw: unknown, selfChestId?: string): ManagedChestRewardEntry[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error('At least one reward is required for a chest.');
  }
  if (raw.length > 50) {
    throw new Error('A chest can have at most 50 rewards.');
  }
  const cleaned: ManagedChestRewardEntry[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const entry = raw[i] as Record<string, unknown>;
    const rewardType = String(entry?.rewardType || 'coins');
    if (!VALID_CHEST_REWARD_TYPES.has(rewardType)) {
      throw new Error(`Unsupported chest reward type: ${rewardType}`);
    }
    const label = String(entry?.label || '').trim().slice(0, 80);
    if (!label) {
      throw new Error(`Reward #${i + 1} requires a label.`);
    }
    const rarityRaw = String(entry?.rarity || 'rare').toLowerCase();
    const rarity = (VALID_RARITIES.has(rarityRaw) ? rarityRaw : 'rare') as ManagedChestRewardEntry['rarity'];
    const probabilityPercent = clampFloat(entry?.probabilityPercent, 0.01, 100, 10);
    const quantity = clampInt(entry?.quantity, 1, 99999999, 1);
    const nestedChestId =
      rewardType === 'other_chest' && typeof entry?.nestedChestId === 'string' && entry.nestedChestId.trim()
        ? entry.nestedChestId.trim().slice(0, 128)
        : null;
    if (rewardType === 'other_chest') {
      if (!nestedChestId) {
        throw new Error(`Reward "${label}" must select a target chest.`);
      }
      if (selfChestId && nestedChestId === selfChestId) {
        throw new Error('A chest cannot contain itself as a nested chest reward.');
      }
    }
    const cleanedItemId =
      typeof entry?.itemId === 'string' && entry.itemId.trim() ? entry.itemId.trim().slice(0, 128) : null;
    if (cleanedItemId && EXCLUSIVE_SYSTEM_ITEM_IDS.has(cleanedItemId)) {
      throw new Error('Exclusive Official Admin items cannot be placed in Chest rewards.');
    }
    cleaned.push({
      id:
        typeof entry?.id === 'string' && /^[a-zA-Z0-9_-]{3,64}$/.test(entry.id)
          ? entry.id
          : `cr_${crypto.randomBytes(4).toString('hex')}`,
      rewardType: rewardType as ManagedChestRewardEntry['rewardType'],
      label,
      itemId: cleanedItemId,
      imageUrl: sanitizeMediaUrl(entry?.imageUrl, null),
      rarity,
      quantity,
      probabilityPercent,
      validityDays:
        entry?.validityDays === null || entry?.validityDays === undefined || entry?.validityDays === ''
          ? null
          : clampInt(entry.validityDays, 1, 3650, 7),
      nestedChestId,
      vipDays:
        rewardType === 'vip_reward'
          ? clampInt(entry?.vipDays, 1, 365, 7)
          : null,
      vipLevel:
        rewardType === 'vip_reward'
          ? clampInt(entry?.vipLevel, 1, 20, 1)
          : null,
      coinsAmount:
        rewardType === 'coins'
          ? clampInt(entry?.coinsAmount ?? quantity, 1, 100000000, 1000)
          : null,
      customMeta:
        typeof entry?.customMeta === 'string' && entry.customMeta.trim()
          ? entry.customMeta.trim().slice(0, 200)
          : null,
    });
  }
  return cleaned;
}

function validateAndCleanChestRequirements(raw: unknown): ManagedChestClaimRequirements {
  const req = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const startsAt =
    typeof req.startsAt === 'string' && req.startsAt.trim() && !Number.isNaN(Date.parse(req.startsAt))
      ? new Date(req.startsAt).toISOString()
      : null;
  const endsAt =
    typeof req.endsAt === 'string' && req.endsAt.trim() && !Number.isNaN(Date.parse(req.endsAt))
      ? new Date(req.endsAt).toISOString()
      : null;
  if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) {
    throw new Error('Chest end time must be after start time.');
  }
  return {
    minLevel: clampInt(req.minLevel, 0, 200, 0),
    minVipLevel: clampInt(req.minVipLevel, 0, 20, 0),
    minFamilyLevel: 0,
    requireFamilyMember: false,
    maxClaimsPerUser: clampInt(req.maxClaimsPerUser, 0, 10000, 0),
    cooldownHours: clampInt(req.cooldownHours, 0, 8760, 0),
    startsAt,
    endsAt,
  };
}

function validateAndCleanGachaRewards(raw: unknown): ManagedGachaRewardEntry[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error('At least one reward is required for a Gacha machine.');
  }
  if (raw.length > 50) {
    throw new Error('A Gacha machine can have at most 50 rewards.');
  }
  const cleaned: ManagedGachaRewardEntry[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const entry = raw[i] as Record<string, unknown>;
    const rewardType = String(entry?.rewardType || 'coins');
    if (!VALID_GACHA_REWARD_TYPES.has(rewardType)) {
      throw new Error(`Unsupported gacha reward type: ${rewardType}`);
    }
    const name = String(entry?.name || '').trim().slice(0, 80);
    if (!name) {
      throw new Error(`Gacha reward #${i + 1} requires a name.`);
    }
    const rarityRaw = String(entry?.rarity || 'rare').toLowerCase();
    const rarity = (VALID_RARITIES.has(rarityRaw) ? rarityRaw : 'rare') as ManagedGachaRewardEntry['rarity'];
    const probabilityPercent = clampFloat(entry?.probabilityPercent, 0.01, 100, 10);
    const quantity = clampInt(entry?.quantity, 1, 99999999, 1);
    const cleanedItemId =
      typeof entry?.itemId === 'string' && entry.itemId.trim() ? entry.itemId.trim().slice(0, 128) : null;
    if (cleanedItemId && EXCLUSIVE_SYSTEM_ITEM_IDS.has(cleanedItemId)) {
      throw new Error('Exclusive Official Admin items cannot be placed in Gacha rewards.');
    }
    cleaned.push({
      id:
        typeof entry?.id === 'string' && /^[a-zA-Z0-9_-]{3,64}$/.test(entry.id)
          ? entry.id
          : `gr_${crypto.randomBytes(4).toString('hex')}`,
      rewardType: rewardType as ManagedGachaRewardEntry['rewardType'],
      name,
      itemId: cleanedItemId,
      imageUrl: sanitizeMediaUrl(entry?.imageUrl, null),
      rarity,
      quantity,
      probabilityPercent,
      durationDays:
        entry?.durationDays === null || entry?.durationDays === undefined || entry?.durationDays === ''
          ? null
          : clampInt(entry.durationDays, 1, 3650, 7),
      coinsAmount:
        rewardType === 'coins'
          ? clampInt(entry?.coinsAmount ?? quantity, 1, 100000000, 1000)
          : null,
      chestId:
        rewardType === 'chest' && typeof entry?.chestId === 'string' && entry.chestId.trim()
          ? entry.chestId.trim().slice(0, 128)
          : null,
      vipDays: rewardType === 'vip_item' ? clampInt(entry?.vipDays, 1, 365, 3) : null,
      color:
        typeof entry?.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(entry.color.trim())
          ? entry.color.trim()
          : rarity === 'mythic'
            ? '#F43F5E'
            : rarity === 'legendary'
              ? '#FACC15'
              : rarity === 'epic'
                ? '#C084FC'
                : rarity === 'rare'
                  ? '#38BDF8'
                  : '#94A3B8',
    });
  }
  return cleaned;
}

let seededOnce = false;
async function ensureDefaultChestsAndGachasSeeded() {
  if (seededOnce) return;
  seededOnce = true;
  try {
    const existingChests = await db.select({ id: managedChests.id }).from(managedChests).limit(1);
    if (existingChests.length === 0) {
      await db
        .insert(managedChests)
        .values([
          {
            id: 'chest_velocity_starter',
            name: 'Velocity Sapphire Vault',
            description: 'Daily starter treasure chest packed with Gold Coins, exclusive frames, and VIP surprises.',
            category: 'global',
            coverImageUrl: '/assets/chests/chest_1_locked.webp',
            closedImageUrl: '/assets/chests/chest_1_locked.webp',
            openedImageUrl: '/assets/chests/chest_1_opened.webp',
            openingAnimationStyle: 'neon_vortex',
            rewards: [
              {
                id: 'r_coins_2500',
                rewardType: 'coins',
                label: '2,500 Gold Coins',
                rarity: 'common',
                quantity: 2500,
                coinsAmount: 2500,
                probabilityPercent: 45,
                imageUrl: '/assets/chests/donation_chest.webp',
              },
              {
                id: 'r_coins_8000',
                rewardType: 'coins',
                label: '8,000 Gold Coins',
                rarity: 'rare',
                quantity: 8000,
                coinsAmount: 8000,
                probabilityPercent: 30,
                imageUrl: '/assets/chests/donation_chest.webp',
              },
              {
                id: 'r_sapphire_frame',
                rewardType: 'animated_frame',
                label: 'Sapphire Velocity Frame (7D)',
                itemId: 'frame_sapphire_velocity',
                rarity: 'epic',
                quantity: 1,
                validityDays: 7,
                probabilityPercent: 18,
                imageUrl: '/assets/chests/open_chest.webp',
              },
              {
                id: 'r_sovereign_ring',
                rewardType: 'animated_ring',
                label: 'Sovereign Pulse Ring (7D)',
                itemId: 'ring_sovereign_pulse',
                rarity: 'legendary',
                quantity: 1,
                validityDays: 7,
                probabilityPercent: 7,
                imageUrl: '/assets/chests/gacha_crystal.webp',
              },
            ],
            claimRequirements: {
              minLevel: 0,
              minVipLevel: 0,
              minFamilyLevel: 0,
              requireFamilyMember: false,
              maxClaimsPerUser: 0,
              cooldownHours: 24,
              startsAt: null,
              endsAt: null,
            },
            enabled: true,
            sortOrder: 1,
          },
          {
            id: 'chest_imperial_mythic',
            name: 'Imperial Mythic Vault',
            description: 'High-tier OG VELOCITY event vault with animated rings, VIP perks, and nested Sapphire chests.',
            category: 'event',
            coverImageUrl: '/assets/chests/chest_3_locked.webp',
            closedImageUrl: '/assets/chests/chest_3_locked.webp',
            openedImageUrl: '/assets/chests/chest_3_opened.webp',
            openingAnimationStyle: 'royal_beam',
            rewards: [
              {
                id: 'r_myth_coins_25k',
                rewardType: 'coins',
                label: '25,000 Gold Coins',
                rarity: 'epic',
                quantity: 25000,
                coinsAmount: 25000,
                probabilityPercent: 45,
                imageUrl: '/assets/chests/donation_chest.webp',
              },
              {
                id: 'r_myth_live_frame',
                rewardType: 'animated_frame',
                label: 'Celestial Phoenix Live Frame (14D)',
                itemId: 'frame_celestial_phoenix',
                rarity: 'legendary',
                quantity: 1,
                validityDays: 14,
                probabilityPercent: 30,
                imageUrl: '/assets/chests/gacha_crystal.webp',
              },
              {
                id: 'r_myth_nested_starter',
                rewardType: 'other_chest',
                label: 'Bonus Sapphire Vault Roll',
                nestedChestId: 'chest_velocity_starter',
                rarity: 'legendary',
                quantity: 1,
                probabilityPercent: 15,
                imageUrl: '/assets/chests/chest_1_locked.webp',
              },
              {
                id: 'r_myth_vip_3',
                rewardType: 'vip_reward',
                label: 'Imperial VIP 3 Aura (7D)',
                rarity: 'mythic',
                quantity: 1,
                vipDays: 7,
                vipLevel: 3,
                probabilityPercent: 10,
                imageUrl: '/assets/chests/chest_3_opened.webp',
              },
            ],
            claimRequirements: {
              minLevel: 0,
              minVipLevel: 1,
              minFamilyLevel: 0,
              requireFamilyMember: false,
              maxClaimsPerUser: 0,
              cooldownHours: 48,
              startsAt: null,
              endsAt: null,
            },
            enabled: true,
            sortOrder: 2,
          },
        ])
        .onConflictDoNothing();
    }

    const existingGachas = await db.select({ id: managedGachas.id }).from(managedGachas).limit(1);
    if (existingGachas.length === 0) {
      await db
        .insert(managedGachas)
        .values([
          {
            id: 'gacha_crystal_sovereign',
            name: 'Crystal Sovereign Gacha',
            description: 'Spin the Neon Crystal Orb for animated frames, royal rings, rare gifts & gold coins. Virtual items are non-withdrawable.',
            coverImageUrl: '/assets/chests/gacha_crystal.webp',
            openingAnimationStyle: 'crystal_orb',
            costCurrency: 'coins',
            costPerSpin: 5000,
            multiSpinOptions: [1, 5, 10],
            multiSpinDiscountPercent: 10,
            freeDailyAttempts: 1,
            dailySpinLimit: 50,
            enabled: true,
            sortOrder: 1,
            rewards: [
              {
                id: 'g_r_coins_2k',
                rewardType: 'coins',
                name: '2,000 Gold Coins',
                rarity: 'common',
                quantity: 2000,
                coinsAmount: 2000,
                probabilityPercent: 40,
                imageUrl: '/assets/chests/donation_chest.webp',
                color: '#94A3B8',
              },
              {
                id: 'g_r_coins_6k',
                rewardType: 'coins',
                name: '6,000 Gold Coins',
                rarity: 'rare',
                quantity: 6000,
                coinsAmount: 6000,
                probabilityPercent: 25,
                imageUrl: '/assets/chests/donation_chest.webp',
                color: '#38BDF8',
              },
              {
                id: 'g_r_neon_frame',
                rewardType: 'live_frame',
                name: 'Neon Cyber Crown Frame (7D)',
                itemId: 'frame_neon_cyber_crown',
                rarity: 'epic',
                quantity: 1,
                durationDays: 7,
                probabilityPercent: 18,
                imageUrl: '/assets/chests/gacha_crystal.webp',
                color: '#C084FC',
              },
              {
                id: 'g_r_astral_ring',
                rewardType: 'ring',
                name: 'Astral Velocity Ring (14D)',
                itemId: 'ring_astral_velocity',
                rarity: 'legendary',
                quantity: 1,
                durationDays: 14,
                probabilityPercent: 11,
                imageUrl: '/assets/chests/open_chest.webp',
                color: '#FACC15',
              },
              {
                id: 'g_r_sapphire_chest',
                rewardType: 'chest',
                name: 'Instant Sapphire Vault Drop',
                chestId: 'chest_velocity_starter',
                rarity: 'legendary',
                quantity: 1,
                probabilityPercent: 4,
                imageUrl: '/assets/chests/chest_1_locked.webp',
                color: '#F59E0B',
              },
              {
                id: 'g_r_mythic_emblem',
                rewardType: 'legendary_item',
                name: 'Mythic Eclipse Sovereign Emblem (30D)',
                itemId: 'legendary_eclipse_emblem',
                rarity: 'mythic',
                quantity: 1,
                durationDays: 30,
                probabilityPercent: 2,
                imageUrl: '/assets/chests/chest_3_opened.webp',
                color: '#F43F5E',
              },
            ],
          },
        ])
        .onConflictDoNothing();
    }
  } catch (err) {
    seededOnce = false;
    console.warn('[ChestGacha] Seed warning:', err instanceof Error ? err.message : err);
  }
}

async function deliverRewardInTx(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  params: {
    userUid: string;
    sourceType: 'managed_chest' | 'managed_gacha';
    sourceId: string;
    sourceName: string;
    rewardType: string;
    label: string;
    itemId?: string | null;
    imageUrl?: string | null;
    rarity: string;
    quantity: number;
    validityDays?: number | null;
    coinsAmount?: number | null;
    vipDays?: number | null;
    vipLevel?: number | null;
    nestedChestId?: string | null;
    recursionDepth: number;
    txSuffix: string;
  }
): Promise<{
  delivered: Array<{
    rewardType: string;
    label: string;
    rarity: string;
    quantity: number;
    imageUrl: string | null;
    validityDays: number | null;
    nonWithdrawable: true;
    nestedFromChest?: string;
  }>;
  coinsAdded: number;
}> {
  const delivered: Array<{
    rewardType: string;
    label: string;
    rarity: string;
    quantity: number;
    imageUrl: string | null;
    validityDays: number | null;
    nonWithdrawable: true;
    nestedFromChest?: string;
  }> = [];
  let coinsAdded = 0;

  if (params.rewardType === 'coins') {
    const amount = Math.max(1, Math.floor(Number(params.coinsAmount ?? params.quantity ?? 100)));
    const [walletRow] = await tx
      .select()
      .from(wallets)
      .where(eq(wallets.userUid, params.userUid))
      .for('update');
    const nextCoins = Number(walletRow?.coins || 0) + amount;
    if (walletRow) {
      await tx
        .update(wallets)
        .set({
          coins: nextCoins,
          totalReceivedCoins: Number(walletRow.totalReceivedCoins || 0) + amount,
          updatedAt: new Date(),
        })
        .where(eq(wallets.userUid, params.userUid));
    } else {
      await tx.insert(wallets).values({
        userUid: params.userUid,
        coins: nextCoins,
        totalReceivedCoins: amount,
      });
    }
    const txId = `rw_${crypto.randomBytes(8).toString('hex')}`;
    await tx.insert(walletTransactions).values({
      txId,
      userUid: params.userUid,
      type: params.sourceType === 'managed_gacha' ? 'game_reward' : 'task_reward',
      amount,
      balanceAfter: nextCoins,
      referenceType: params.sourceType,
      referenceId: params.sourceId,
      idempotencyKey: `${params.sourceType}:${params.txSuffix}:${crypto.randomBytes(4).toString('hex')}`,
      description: `${params.sourceName}: ${params.label} (Virtual Reward)`,
      actorUid: params.userUid,
    });
    coinsAdded += amount;
    delivered.push({
      rewardType: 'coins',
      label: params.label,
      rarity: params.rarity,
      quantity: amount,
      imageUrl: sanitizeMediaUrl(params.imageUrl, '/assets/chests/donation_chest.webp'),
      validityDays: null,
      nonWithdrawable: true,
    });
    return { delivered, coinsAdded };
  }

  if (params.rewardType === 'vip_reward' || params.rewardType === 'vip_item') {
    const addDays = Math.max(1, Math.min(365, Math.floor(Number(params.vipDays || params.validityDays || 3))));
    const targetLevel = Math.max(1, Math.min(20, Math.floor(Number(params.vipLevel || 1))));
    const [existingVip] = await tx
      .select()
      .from(vipMemberships)
      .where(eq(vipMemberships.userUid, params.userUid))
      .for('update');
    const now = new Date();
    const baseExpiry =
      existingVip?.expiresAt && new Date(existingVip.expiresAt).getTime() > now.getTime()
        ? new Date(existingVip.expiresAt)
        : now;
    const nextExpiry = new Date(baseExpiry.getTime() + addDays * 24 * 60 * 60 * 1000);
    const nextLevel = Math.max(Number(existingVip?.vipLevel || 0), targetLevel);
    if (existingVip) {
      await tx
        .update(vipMemberships)
        .set({
          vipLevel: nextLevel,
          vipStatus: 'active',
          planLabel: params.label,
          expiresAt: nextExpiry,
          activatedAt: existingVip.activatedAt || now,
          updatedAt: now,
        })
        .where(eq(vipMemberships.userUid, params.userUid));
    } else {
      await tx.insert(vipMemberships).values({
        userUid: params.userUid,
        vipLevel: nextLevel,
        vipStatus: 'active',
        planLabel: params.label,
        activatedAt: now,
        expiresAt: nextExpiry,
      });
    }
    delivered.push({
      rewardType: params.rewardType,
      label: params.label,
      rarity: params.rarity,
      quantity: addDays,
      imageUrl: sanitizeMediaUrl(params.imageUrl, '/assets/chests/chest_3_opened.webp'),
      validityDays: addDays,
      nonWithdrawable: true,
    });
    return { delivered, coinsAdded };
  }

  if (
    (params.rewardType === 'other_chest' || params.rewardType === 'chest') &&
    params.nestedChestId &&
    params.recursionDepth < 1
  ) {
    const [nested] = await tx
      .select()
      .from(managedChests)
      .where(and(eq(managedChests.id, params.nestedChestId), eq(managedChests.enabled, true)));
    if (nested && Array.isArray(nested.rewards) && nested.rewards.length > 0) {
      const nonRecursiveRewards = nested.rewards.filter((r) => r.rewardType !== 'other_chest');
      const pool = nonRecursiveRewards.length > 0 ? nonRecursiveRewards : nested.rewards;
      const picked = pickWeightedSecure(pool);
      if (picked.rewardType !== 'other_chest') {
        const sub = await deliverRewardInTx(tx, {
          userUid: params.userUid,
          sourceType: 'managed_chest',
          sourceId: nested.id,
          sourceName: nested.name,
          rewardType: picked.rewardType,
          label: picked.label,
          itemId: picked.itemId,
          imageUrl: picked.imageUrl,
          rarity: picked.rarity,
          quantity: picked.quantity,
          validityDays: picked.validityDays,
          coinsAmount: picked.coinsAmount,
          vipDays: picked.vipDays,
          vipLevel: picked.vipLevel,
          nestedChestId: null,
          recursionDepth: params.recursionDepth + 1,
          txSuffix: `${params.txSuffix}_nested`,
        });
        return {
          delivered: sub.delivered.map((d) => ({ ...d, nestedFromChest: nested.name })),
          coinsAdded: sub.coinsAdded,
        };
      }
    }
  }

  // Inventory item delivery (frames, animated frames, rings, gifts, exclusive, rare/legendary, custom)
  const categoryMap: Record<string, string> = {
    profile_frame: 'frame',
    animated_frame: 'frame',
    frame: 'frame',
    live_frame: 'frame',
    ring: 'ring',
    animated_ring: 'ring',
    gift: 'gift',
    animated_gift: 'gift',
    exclusive_item: 'exclusive',
    rare_item: 'exclusive',
    legendary_item: 'exclusive',
    custom_reward: 'custom',
    other_chest: 'chest_voucher',
    chest: 'chest_voucher',
  };
  const invCategory = categoryMap[params.rewardType] || 'custom';
  const cleanItemId = (
    params.itemId ||
    `${invCategory}_${params.label.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 40)}`
  ).slice(0, 120);
  if (EXCLUSIVE_SYSTEM_ITEM_IDS.has(cleanItemId)) {
    throw new Error('Exclusive Official Admin items cannot be distributed via Chests or Gacha.');
  }
  const qty = Math.max(1, Math.min(999, Math.floor(Number(params.quantity || 1))));
  const now = new Date();
  const expiresAt =
    params.validityDays && params.validityDays > 0
      ? new Date(now.getTime() + params.validityDays * 24 * 60 * 60 * 1000)
      : null;

  const [existingInv] = await tx
    .select()
    .from(userInventory)
    .where(and(eq(userInventory.userUid, params.userUid), eq(userInventory.itemId, cleanItemId)))
    .for('update');

  if (existingInv) {
    let nextExpiry = existingInv.expiresAt;
    if (expiresAt === null) {
      nextExpiry = null; // permanent supersedes timed
    } else if (existingInv.expiresAt !== null) {
      const baseMs = Math.max(now.getTime(), new Date(existingInv.expiresAt).getTime());
      nextExpiry = new Date(baseMs + (params.validityDays || 7) * 24 * 60 * 60 * 1000);
    }
    await tx
      .update(userInventory)
      .set({
        quantity: Number(existingInv.quantity || 0) + qty,
        expiresAt: nextExpiry,
        purchasedAt: now,
      })
      .where(eq(userInventory.id, existingInv.id));
  } else {
    await tx.insert(userInventory).values({
      userUid: params.userUid,
      itemId: cleanItemId,
      category: invCategory,
      quantity: qty,
      purchasedAt: now,
      expiresAt,
    });
  }

  delivered.push({
    rewardType: params.rewardType,
    label: params.label,
    rarity: params.rarity,
    quantity: qty,
    imageUrl: params.imageUrl || null,
    validityDays: params.validityDays ?? null,
    nonWithdrawable: true,
  });
  return { delivered, coinsAdded };
}

export function createChestGachaRouter(deps: {
  requireAuth: (req: Request, res: Response, next: NextFunction) => void;
  getRealtimeHub?: () => RealtimeHub | null;
}) {
  const router = express.Router();

  const requireSuperAdmin = (req: Request, res: Response, next: NextFunction) => {
    const auth = getReqAuth(req);
    const allowed =
      auth &&
      (isSuperAdminOrAdmin(auth.role) || auth.role === 'game_admin');
    if (!allowed) {
      return res.status(403).json({ error: 'Super Admin or Game Admin permissions required.' });
    }
    next();
  };

  // =========================================================================
  // 1. PUBLIC / AUTHENTICATED USER CATALOG (Active Chests + Active Gachas)
  // =========================================================================
  router.get('/catalog', deps.requireAuth, async (req: Request, res: Response) => {
    try {
      await ensureDefaultChestsAndGachasSeeded();
      const auth = getReqAuth(req);
      if (!auth) return res.status(401).json({ error: 'Authentication required.' });
      const now = new Date();
      const dayKey = getIstDayKey(now);

      const [
        allChests,
        allGachas,
        userClaims,
        userSpinsToday,
        userProfileRows,
        userVipRows,
        userWalletRows,
      ] = await Promise.all([
        db.select().from(managedChests).where(eq(managedChests.enabled, true)).orderBy(asc(managedChests.sortOrder), desc(managedChests.createdAt)),
        db.select().from(managedGachas).where(eq(managedGachas.enabled, true)).orderBy(asc(managedGachas.sortOrder), desc(managedGachas.createdAt)),
        db.select().from(managedChestClaims).where(eq(managedChestClaims.userUid, auth.uid)).orderBy(desc(managedChestClaims.createdAt)),
        db
          .select()
          .from(managedGachaSpins)
          .where(and(eq(managedGachaSpins.userUid, auth.uid), eq(managedGachaSpins.dayKey, dayKey))),
        db.select().from(profiles).where(eq(profiles.userUid, auth.uid)).limit(1),
        db.select().from(vipMemberships).where(eq(vipMemberships.userUid, auth.uid)).limit(1),
        db.select().from(wallets).where(eq(wallets.userUid, auth.uid)).limit(1),
      ]);

      const userLevel = Number(userProfileRows[0]?.userLevel || 1);
      const userVip =
        userVipRows[0]?.vipStatus === 'active' ? Number(userVipRows[0]?.vipLevel || 0) : 0;
      const userCoins = Number(userWalletRows[0]?.coins || 0);

      const chestCatalog = allChests
        .filter((chest) => {
          if (chest.category === 'family') return false;
          const reqs = chest.claimRequirements || {};
          if (reqs.requireFamilyMember || Number(reqs.minFamilyLevel || 0) > 0) return false;
          if (reqs.startsAt && Date.parse(reqs.startsAt) > now.getTime()) return false;
          if (reqs.endsAt && Date.parse(reqs.endsAt) < now.getTime()) return false;
          return true;
        })
        .map((chest) => {
          const reqs = chest.claimRequirements || {};
          const myClaims = userClaims.filter((c) => c.chestId === chest.id);
          const lastClaim = myClaims[0] || null;
          const cooldownHours = Number(reqs.cooldownHours || 0);
          const nextClaimAtMs =
            lastClaim && cooldownHours > 0
              ? new Date(lastClaim.createdAt).getTime() + cooldownHours * 3600 * 1000
              : 0;
          const onCooldown = nextClaimAtMs > now.getTime();
          const maxReached =
            Number(reqs.maxClaimsPerUser || 0) > 0 && myClaims.length >= Number(reqs.maxClaimsPerUser);

          let ineligibleReason: string | null = null;
          if (Number(reqs.minVipLevel || 0) > 0 && userVip < Number(reqs.minVipLevel)) {
            ineligibleReason = `Requires VIP ${reqs.minVipLevel}+`;
          } else if (Number(reqs.minLevel || 0) > 0 && userLevel < Number(reqs.minLevel)) {
            ineligibleReason = `Requires Level ${reqs.minLevel}+`;
          } else if (maxReached) {
            ineligibleReason = 'Maximum claim limit reached.';
          } else if (onCooldown) {
            ineligibleReason = 'Cooldown active';
          }

          return {
            ...chest,
            coverImageUrl: sanitizeMediaUrl(chest.coverImageUrl, '/assets/chests/chest_1_locked.webp'),
            closedImageUrl: sanitizeMediaUrl(chest.closedImageUrl, '/assets/chests/chest_1_locked.webp')!,
            openedImageUrl: sanitizeMediaUrl(chest.openedImageUrl, '/assets/chests/chest_1_opened.webp')!,
            rewards: normalizeProbabilities(Array.isArray(chest.rewards) ? chest.rewards : []).map((r) => ({
              ...r,
              imageUrl: sanitizeMediaUrl(r.imageUrl, null),
            })),
            viewerStatus: {
              claimsCount: myClaims.length,
              canClaim: !ineligibleReason,
              ineligibleReason,
              nextClaimAt: onCooldown ? new Date(nextClaimAtMs).toISOString() : null,
            },
          };
        });

      const gachaCatalog = allGachas
        .filter((g) => {
          if (g.costCurrency === 'gacha_cards') return false;
          if (g.startsAt && new Date(g.startsAt).getTime() > now.getTime()) return false;
          if (g.endsAt && new Date(g.endsAt).getTime() < now.getTime()) return false;
          return true;
        })
        .map((g) => {
          const spinsForGacha = userSpinsToday.filter((s) => s.gachaId === g.id);
          const spinsUsedToday = spinsForGacha.reduce((sum, s) => sum + Number(s.spinCount || 0), 0);
          const freeUsedToday = spinsForGacha.filter((s) => s.usedFreeAttempt).length;
          const remainingFreeToday = Math.max(0, Number(g.freeDailyAttempts || 0) - freeUsedToday);
          const remainingDailyLimit =
            Number(g.dailySpinLimit || 0) > 0
              ? Math.max(0, Number(g.dailySpinLimit) - spinsUsedToday)
              : 9999;

          return {
            ...g,
            coverImageUrl: sanitizeMediaUrl(g.coverImageUrl, '/assets/chests/gacha_crystal.webp'),
            rewards: normalizeProbabilities(Array.isArray(g.rewards) ? g.rewards : []).map((r) => ({
              ...r,
              imageUrl: sanitizeMediaUrl(r.imageUrl, null),
            })),
            nonWithdrawableNotice: 'All Gacha rewards are virtual in-app items and are non-withdrawable.',
            viewerStatus: {
              spinsUsedToday,
              remainingFreeToday,
              remainingDailyLimit,
              canSpin: remainingDailyLimit > 0,
            },
          };
        });

      res.json({
        ok: true,
        chests: chestCatalog,
        gachas: gachaCatalog,
        walletCoins: userCoins,
        gachaCards: 0,
        userLevel,
        userVip,
      });
    } catch (err) {
      console.error('[Rewards] GET /catalog error:', err);
      res.status(500).json({ error: 'Failed to load Chests & Gacha catalog.' });
    }
  });

  // =========================================================================
  // 2. USER CHEST CLAIM (Atomic, Idempotent, Controlled Recursion Depth <= 1)
  // =========================================================================
  router.post('/chests/:chestId/claim', deps.requireAuth, async (req: Request, res: Response) => {
    try {
      const auth = getReqAuth(req);
      if (!auth) return res.status(401).json({ error: 'Authentication required.' });
      const chestId = String(req.params.chestId || '').trim();
      if (!chestId) return res.status(400).json({ error: 'Invalid chest ID.' });

      const rawIdem = String(req.body?.idempotencyKey || req.headers['x-idempotency-key'] || '').trim();
      const idempotencyKey =
        rawIdem && rawIdem.length >= 8
          ? `chest:${auth.uid}:${rawIdem.slice(0, 80)}`
          : `chest:${auth.uid}:${chestId}:${Date.now()}:${crypto.randomBytes(4).toString('hex')}`;

      const result = await db.transaction(async (tx) => {
        // Idempotency check
        const [existingClaim] = await tx
          .select()
          .from(managedChestClaims)
          .where(eq(managedChestClaims.idempotencyKey, idempotencyKey))
          .limit(1);
        if (existingClaim) {
          const [chestRow] = await tx.select().from(managedChests).where(eq(managedChests.id, chestId)).limit(1);
          const [w] = await tx.select().from(wallets).where(eq(wallets.userUid, auth.uid)).limit(1);
          return {
            duplicate: true,
            chest: chestRow,
            deliveredRewards: [existingClaim.rewardPayload],
            walletCoins: Number(w?.coins || 0),
          };
        }

        const [chest] = await tx
          .select()
          .from(managedChests)
          .where(eq(managedChests.id, chestId))
          .for('update');
        if (!chest || !chest.enabled) {
          throw Object.assign(new Error('This chest is currently unavailable.'), { status: 404 });
        }
        const now = new Date();
        const reqs = chest.claimRequirements || {};
        if (reqs.startsAt && Date.parse(reqs.startsAt) > now.getTime()) {
          throw Object.assign(new Error('This chest event has not started yet.'), { status: 400 });
        }
        if (reqs.endsAt && Date.parse(reqs.endsAt) < now.getTime()) {
          throw Object.assign(new Error('This chest event has ended.'), { status: 400 });
        }

        if (chest.category === 'family' || reqs.requireFamilyMember || Number(reqs.minFamilyLevel || 0) > 0) {
          throw Object.assign(new Error('This chest is no longer available.'), { status: 410 });
        }

        const [profileRow] = await tx.select().from(profiles).where(eq(profiles.userUid, auth.uid)).limit(1);
        const [vipRow] = await tx.select().from(vipMemberships).where(eq(vipMemberships.userUid, auth.uid)).limit(1);

        const userLevel = Number(profileRow?.userLevel || 1);
        const userVip = vipRow?.vipStatus === 'active' ? Number(vipRow.vipLevel || 0) : 0;

        if (Number(reqs.minVipLevel || 0) > 0 && userVip < Number(reqs.minVipLevel)) {
          throw Object.assign(new Error(`Requires VIP ${reqs.minVipLevel} or higher.`), { status: 403 });
        }
        if (Number(reqs.minLevel || 0) > 0 && userLevel < Number(reqs.minLevel)) {
          throw Object.assign(new Error(`Requires Level ${reqs.minLevel} or higher.`), { status: 403 });
        }

        const prevClaims = await tx
          .select()
          .from(managedChestClaims)
          .where(and(eq(managedChestClaims.chestId, chest.id), eq(managedChestClaims.userUid, auth.uid)))
          .orderBy(desc(managedChestClaims.createdAt));

        if (Number(reqs.maxClaimsPerUser || 0) > 0 && prevClaims.length >= Number(reqs.maxClaimsPerUser)) {
          throw Object.assign(new Error('You have already reached the claim limit for this chest.'), { status: 400 });
        }
        const cooldownHours = Number(reqs.cooldownHours || 0);
        if (prevClaims[0] && cooldownHours > 0) {
          const readyAt = new Date(prevClaims[0].createdAt).getTime() + cooldownHours * 3600 * 1000;
          if (readyAt > now.getTime()) {
            const minsLeft = Math.ceil((readyAt - now.getTime()) / 60000);
            throw Object.assign(new Error(`Chest is on cooldown. Try again in ${minsLeft} minute(s).`), { status: 429 });
          }
        }

        const rewardsPool = Array.isArray(chest.rewards) ? chest.rewards : [];
        if (rewardsPool.length === 0) {
          throw Object.assign(new Error('This chest has no configured rewards yet.'), { status: 400 });
        }
        const selected = pickWeightedSecure(rewardsPool);
        const delivery = await deliverRewardInTx(tx, {
          userUid: auth.uid,
          sourceType: 'managed_chest',
          sourceId: chest.id,
          sourceName: chest.name,
          rewardType: selected.rewardType,
          label: selected.label,
          itemId: selected.itemId,
          imageUrl: selected.imageUrl,
          rarity: selected.rarity,
          quantity: selected.quantity,
          validityDays: selected.validityDays,
          coinsAmount: selected.coinsAmount,
          vipDays: selected.vipDays,
          vipLevel: selected.vipLevel,
          nestedChestId: selected.nestedChestId,
          recursionDepth: 0,
          txSuffix: idempotencyKey,
        });

        await tx.insert(managedChestClaims).values({
          idempotencyKey,
          chestId: chest.id,
          chestName: chest.name,
          userUid: auth.uid,
          rewardId: selected.id,
          rewardType: selected.rewardType,
          rewardLabel: selected.label,
          rewardRarity: selected.rarity,
          rewardQuantity: selected.quantity,
          rewardPayload: {
            selected,
            delivered: delivery.delivered,
          },
          recursionDepth: selected.rewardType === 'other_chest' ? 1 : 0,
        });

        const [w] = await tx.select().from(wallets).where(eq(wallets.userUid, auth.uid)).limit(1);
        return {
          duplicate: false,
          chest,
          deliveredRewards: delivery.delivered,
          walletCoins: Number(w?.coins || 0),
        };
      });

      invalidateUserViewCache(auth.uid);
      res.json({
        ok: true,
        duplicate: result.duplicate,
        chestId,
        openedImageUrl: result.chest?.openedImageUrl || null,
        openingAnimationUrl: result.chest?.openingAnimationUrl || null,
        openingAnimationStyle: result.chest?.openingAnimationStyle || 'gold_burst',
        deliveredRewards: result.deliveredRewards,
        walletCoins: result.walletCoins,
      });
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status || 500;
      const msg = err instanceof Error ? err.message : 'Failed to open chest.';
      if (status >= 500) console.error('[Rewards] POST /chests/:id/claim error:', err);
      res.status(status).json({ error: msg });
    }
  });

  // =========================================================================
  // 3. USER GACHA SPIN (Atomic, Cryptographic RNG, Accurate Odds, Non-Withdrawable)
  // =========================================================================
  router.post('/gachas/:gachaId/spin', deps.requireAuth, async (req: Request, res: Response) => {
    try {
      const auth = getReqAuth(req);
      if (!auth) return res.status(401).json({ error: 'Authentication required.' });
      const gachaId = String(req.params.gachaId || '').trim();
      if (!gachaId) return res.status(400).json({ error: 'Invalid Gacha ID.' });

      const requestedCount = clampInt(req.body?.count, 1, 10, 1);
      const rawIdem = String(req.body?.idempotencyKey || req.headers['x-idempotency-key'] || '').trim();
      const idempotencyKey =
        rawIdem && rawIdem.length >= 8
          ? `gacha:${auth.uid}:${rawIdem.slice(0, 80)}`
          : `gacha:${auth.uid}:${gachaId}:${Date.now()}:${crypto.randomBytes(4).toString('hex')}`;

      const result = await db.transaction(async (tx) => {
        const [existingSpin] = await tx
          .select()
          .from(managedGachaSpins)
          .where(eq(managedGachaSpins.idempotencyKey, idempotencyKey))
          .limit(1);
        if (existingSpin) {
          const [w] = await tx.select().from(wallets).where(eq(wallets.userUid, auth.uid)).limit(1);
          return {
            duplicate: true,
            rewards: existingSpin.rewards,
            usedFreeAttempt: existingSpin.usedFreeAttempt,
            totalCost: Number(existingSpin.totalCost || 0),
            costCurrency: existingSpin.costCurrency,
            walletCoins: Number(w?.coins || 0),
            gachaCards: 0,
            openingAnimationStyle: 'crystal_orb',
            openingAnimationUrl: null as string | null,
          };
        }

        const [gacha] = await tx
          .select()
          .from(managedGachas)
          .where(eq(managedGachas.id, gachaId))
          .for('update');
        if (!gacha || !gacha.enabled || gacha.costCurrency === 'gacha_cards') {
          throw Object.assign(new Error('This Gacha machine is currently unavailable.'), { status: 404 });
        }

        const now = new Date();
        if (gacha.startsAt && new Date(gacha.startsAt).getTime() > now.getTime()) {
          throw Object.assign(new Error('This Gacha event has not started yet.'), { status: 400 });
        }
        if (gacha.endsAt && new Date(gacha.endsAt).getTime() < now.getTime()) {
          throw Object.assign(new Error('This Gacha event has ended.'), { status: 400 });
        }

        const allowedCounts = Array.isArray(gacha.multiSpinOptions) && gacha.multiSpinOptions.length > 0
          ? gacha.multiSpinOptions
          : [1, 5, 10];
        const spinCount = allowedCounts.includes(requestedCount) ? requestedCount : 1;

        const dayKey = getIstDayKey(now);
        const todaySpins = await tx
          .select()
          .from(managedGachaSpins)
          .where(
            and(
              eq(managedGachaSpins.userUid, auth.uid),
              eq(managedGachaSpins.gachaId, gacha.id),
              eq(managedGachaSpins.dayKey, dayKey)
            )
          );
        const spinsUsedToday = todaySpins.reduce((sum, s) => sum + Number(s.spinCount || 0), 0);
        const freeUsedToday = todaySpins.filter((s) => s.usedFreeAttempt).length;

        if (Number(gacha.dailySpinLimit || 0) > 0 && spinsUsedToday + spinCount > Number(gacha.dailySpinLimit)) {
          const left = Math.max(0, Number(gacha.dailySpinLimit) - spinsUsedToday);
          throw Object.assign(new Error(`Daily spin limit reached. Remaining today: ${left}.`), { status: 429 });
        }

        const canUseFree = spinCount === 1 && freeUsedToday < Number(gacha.freeDailyAttempts || 0);
        let totalCost = 0;
        if (!canUseFree) {
          const baseTotal = Number(gacha.costPerSpin || 0) * spinCount;
          const discountPct = spinCount > 1 ? Math.max(0, Math.min(80, Number(gacha.multiSpinDiscountPercent || 0))) : 0;
          totalCost = Math.max(0, Math.round(baseTotal * (1 - discountPct / 100)));
        }

        // Deduct currency atomically
        if (totalCost > 0) {
          const [walletRow] = await tx
            .select()
            .from(wallets)
            .where(eq(wallets.userUid, auth.uid))
            .for('update');
          if (!walletRow || walletRow.isFrozen) {
            throw Object.assign(new Error('Wallet is unavailable or frozen.'), { status: 403 });
          }
          if (Number(walletRow.coins || 0) < totalCost) {
            throw Object.assign(
              new Error(`Insufficient Gold Coins. Required: ${totalCost.toLocaleString()}, balance: ${Number(walletRow.coins || 0).toLocaleString()}.`),
              { status: 400 }
            );
          }
          const nextCoins = Number(walletRow.coins) - totalCost;
          await tx
            .update(wallets)
            .set({
              coins: nextCoins,
              totalSpentCoins: Number(walletRow.totalSpentCoins || 0) + totalCost,
              updatedAt: now,
            })
            .where(eq(wallets.userUid, auth.uid));

          await tx.insert(walletTransactions).values({
            txId: `gsp_${crypto.randomBytes(8).toString('hex')}`,
            userUid: auth.uid,
            type: 'shop_spend',
            amount: -totalCost,
            balanceAfter: nextCoins,
            referenceType: 'managed_gacha',
            referenceId: gacha.id,
            idempotencyKey: `spend:${idempotencyKey}`,
            description: `${gacha.name} (${spinCount}x Spin)`,
            actorUid: auth.uid,
          });
        }

        const rewardsPool = Array.isArray(gacha.rewards) ? gacha.rewards : [];
        if (rewardsPool.length === 0) {
          throw Object.assign(new Error('This Gacha machine has no rewards configured.'), { status: 400 });
        }
        const normalizedSnapshot = normalizeProbabilities(rewardsPool).map((r) => ({
          id: r.id,
          name: r.name,
          probabilityPercent: r.effectiveProbabilityPercent,
        }));

        const allWonRewards: Array<Record<string, unknown>> = [];
        for (let i = 0; i < spinCount; i += 1) {
          const picked = pickWeightedSecure(rewardsPool);
          const delivery = await deliverRewardInTx(tx, {
            userUid: auth.uid,
            sourceType: 'managed_gacha',
            sourceId: gacha.id,
            sourceName: gacha.name,
            rewardType: picked.rewardType,
            label: picked.name,
            itemId: picked.itemId,
            imageUrl: picked.imageUrl,
            rarity: picked.rarity,
            quantity: picked.quantity,
            validityDays: picked.durationDays,
            coinsAmount: picked.coinsAmount,
            vipDays: picked.vipDays,
            nestedChestId: picked.chestId,
            recursionDepth: 0,
            txSuffix: `${idempotencyKey}_${i}`,
          });
          for (const d of delivery.delivered) {
            allWonRewards.push({
              ...d,
              id: picked.id,
              color: picked.color || '#C084FC',
            });
          }
        }

        await tx.insert(managedGachaSpins).values({
          idempotencyKey,
          gachaId: gacha.id,
          gachaName: gacha.name,
          userUid: auth.uid,
          dayKey,
          spinCount,
          usedFreeAttempt: canUseFree,
          costCurrency: gacha.costCurrency,
          totalCost,
          rewards: allWonRewards,
          probabilitySnapshot: normalizedSnapshot,
          nonWithdrawable: true,
        });

        const [w] = await tx.select().from(wallets).where(eq(wallets.userUid, auth.uid)).limit(1);

        return {
          duplicate: false,
          rewards: allWonRewards,
          usedFreeAttempt: canUseFree,
          totalCost,
          costCurrency: gacha.costCurrency,
          walletCoins: Number(w?.coins || 0),
          gachaCards: 0,
          openingAnimationStyle: gacha.openingAnimationStyle,
          openingAnimationUrl: gacha.openingAnimationUrl,
        };
      });

      invalidateUserViewCache(auth.uid);
      res.json({
        ok: true,
        ...result,
        nonWithdrawableNotice: 'Virtual items won from Gacha are strictly non-withdrawable.',
      });
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status || 500;
      const msg = err instanceof Error ? err.message : 'Failed to spin Gacha.';
      if (status >= 500) console.error('[Rewards] POST /gachas/:id/spin error:', err);
      res.status(status).json({ error: msg });
    }
  });

  // =========================================================================
  // 4. USER PERSONAL HISTORY
  // =========================================================================
  router.get('/my-history', deps.requireAuth, async (req: Request, res: Response) => {
    try {
      const auth = getReqAuth(req);
      if (!auth) return res.status(401).json({ error: 'Authentication required.' });
      const [claims, spins] = await Promise.all([
        db
          .select()
          .from(managedChestClaims)
          .where(eq(managedChestClaims.userUid, auth.uid))
          .orderBy(desc(managedChestClaims.createdAt))
          .limit(40),
        db
          .select()
          .from(managedGachaSpins)
          .where(eq(managedGachaSpins.userUid, auth.uid))
          .orderBy(desc(managedGachaSpins.createdAt))
          .limit(40),
      ]);
      res.json({ ok: true, chestClaims: claims, gachaSpins: spins });
    } catch (err) {
      console.error('[Rewards] GET /my-history error:', err);
      res.status(500).json({ error: 'Failed to load reward history.' });
    }
  });

  // =========================================================================
  // 5. SUPER ADMIN OVERVIEW + CATALOG OPTIONS (RBAC Protected)
  // =========================================================================
  router.get('/admin/overview', deps.requireAuth, requireSuperAdmin, async (_req: Request, res: Response) => {
    try {
      await ensureDefaultChestsAndGachasSeeded();
      const [
        chestsList,
        gachasList,
        recentChestClaims,
        recentGachaSpins,
        shopCatalog,
        giftCatalog,
      ] = await Promise.all([
        db.select().from(managedChests).orderBy(asc(managedChests.sortOrder), desc(managedChests.createdAt)),
        db.select().from(managedGachas).orderBy(asc(managedGachas.sortOrder), desc(managedGachas.createdAt)),
        db.select().from(managedChestClaims).orderBy(desc(managedChestClaims.createdAt)).limit(100),
        db.select().from(managedGachaSpins).orderBy(desc(managedGachaSpins.createdAt)).limit(100),
        db.select({ id: shopItems.id, name: shopItems.name, category: shopItems.category, imageUrl: shopItems.imageUrl }).from(shopItems).limit(120),
        db.select({ id: gifts.id, name: gifts.name, imageUrl: gifts.artworkUrl, coinCost: gifts.cost }).from(gifts).limit(120),
      ]);

      const uidSet = new Set<string>();
      for (const c of recentChestClaims) uidSet.add(c.userUid);
      for (const s of recentGachaSpins) uidSet.add(s.userUid);
      const uids = Array.from(uidSet);
      const userMap = new Map<string, { publicId: string; displayName: string }>();
      if (uids.length > 0) {
        const [uRows, pRows] = await Promise.all([
          db.select({ uid: users.uid, publicId: users.publicId }).from(users).where(inArray(users.uid, uids)),
          db.select({ userUid: profiles.userUid, displayName: profiles.displayName }).from(profiles).where(inArray(profiles.userUid, uids)),
        ]);
        const nameByUid = new Map(pRows.map((p) => [p.userUid, p.displayName]));
        for (const u of uRows) {
          userMap.set(u.uid, { publicId: u.publicId, displayName: nameByUid.get(u.uid) || u.publicId });
        }
      }

      res.json({
        ok: true,
        chests: chestsList.map((c) => ({
          ...c,
          category: c.category === 'family' ? 'event' : c.category,
          coverImageUrl: sanitizeMediaUrl(c.coverImageUrl, '/assets/chests/chest_1_locked.webp'),
          closedImageUrl: sanitizeMediaUrl(c.closedImageUrl, '/assets/chests/chest_1_locked.webp')!,
          openedImageUrl: sanitizeMediaUrl(c.openedImageUrl, '/assets/chests/chest_1_opened.webp')!,
          rewards: normalizeProbabilities(Array.isArray(c.rewards) ? c.rewards : []).map((r) => ({
            ...r,
            imageUrl: sanitizeMediaUrl(r.imageUrl, null),
          })),
        })),
        gachas: gachasList.map((g) => ({
          ...g,
          coverImageUrl: sanitizeMediaUrl(g.coverImageUrl, '/assets/chests/gacha_crystal.webp'),
          costCurrency: 'coins',
          rewards: normalizeProbabilities(Array.isArray(g.rewards) ? g.rewards : []).map((r) => ({
            ...r,
            imageUrl: sanitizeMediaUrl(r.imageUrl, null),
          })),
        })),
        chestClaims: recentChestClaims.map((c) => ({
          ...c,
          userPublicId: userMap.get(c.userUid)?.publicId || c.userUid,
          userName: userMap.get(c.userUid)?.displayName || 'Player',
        })),
        gachaSpins: recentGachaSpins.map((s) => ({
          ...s,
          userPublicId: userMap.get(s.userUid)?.publicId || s.userUid,
          userName: userMap.get(s.userUid)?.displayName || 'Player',
        })),
        catalogPickers: {
          shopItems: shopCatalog,
          gifts: giftCatalog,
        },
      });
    } catch (err) {
      console.error('[Rewards Admin] GET /overview error:', err);
      res.status(500).json({ error: 'Failed to load Chest & Gacha admin overview.' });
    }
  });

  // =========================================================================
  // 6. SUPER ADMIN CHEST CRUD
  // =========================================================================
  router.post('/admin/chests', deps.requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const auth = getReqAuth(req);
      if (!auth) return res.status(401).json({ error: 'Authentication required.' });
      const body = req.body || {};
      const name = String(body.name || '').trim().slice(0, 96);
      if (name.length < 2) return res.status(400).json({ error: 'Chest name must be at least 2 characters.' });

      const id = `chest_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
      const category = VALID_CHEST_CATEGORIES.has(String(body.category)) ? String(body.category) : 'global';
      const openingAnimationStyle = VALID_CHEST_ANIMATIONS.has(String(body.openingAnimationStyle))
        ? String(body.openingAnimationStyle)
        : 'gold_burst';
      const closedImageUrl = sanitizeMediaUrl(body.closedImageUrl, '/assets/chests/chest_1_locked.webp')!;
      const openedImageUrl = sanitizeMediaUrl(body.openedImageUrl, '/assets/chests/chest_1_opened.webp')!;
      const coverImageUrl = sanitizeMediaUrl(body.coverImageUrl, closedImageUrl);
      const openingAnimationUrl = sanitizeMediaUrl(body.openingAnimationUrl, null);
      const rewards = validateAndCleanChestRewards(body.rewards, id);
      const claimRequirements = validateAndCleanChestRequirements(body.claimRequirements);

      const [created] = await db
        .insert(managedChests)
        .values({
          id,
          name,
          description: String(body.description || '').trim().slice(0, 400),
          category,
          coverImageUrl,
          closedImageUrl,
          openedImageUrl,
          openingAnimationUrl,
          openingAnimationStyle,
          rewards,
          claimRequirements,
          enabled: body.enabled !== false,
          sortOrder: clampInt(body.sortOrder, 0, 9999, 10),
          createdByUid: auth.uid,
          updatedByUid: auth.uid,
        })
        .returning();

      await db.insert(auditLogs).values({
        actorUid: auth.uid,
        actorRole: auth.role,
        action: 'managed_chest_create',
        targetType: 'managed_chest',
        targetId: created.id,
        details: { name: created.name, category: created.category, rewardCount: rewards.length },
      });

      deps.getRealtimeHub?.()?.broadcastAll({ type: 'rewards:updated', kind: 'chest', chestId: created.id });
      res.status(201).json({ ok: true, chest: created });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create chest.' });
    }
  });

  router.put('/admin/chests/:id', deps.requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const auth = getReqAuth(req);
      if (!auth) return res.status(401).json({ error: 'Authentication required.' });
      const id = String(req.params.id || '').trim();
      const [existing] = await db.select().from(managedChests).where(eq(managedChests.id, id)).limit(1);
      if (!existing) return res.status(404).json({ error: 'Chest not found.' });

      const body = req.body || {};
      const name = String(body.name ?? existing.name).trim().slice(0, 96);
      if (name.length < 2) return res.status(400).json({ error: 'Chest name must be at least 2 characters.' });

      const category = VALID_CHEST_CATEGORIES.has(String(body.category)) ? String(body.category) : existing.category;
      const openingAnimationStyle = VALID_CHEST_ANIMATIONS.has(String(body.openingAnimationStyle))
        ? String(body.openingAnimationStyle)
        : existing.openingAnimationStyle;
      const closedImageUrl = sanitizeMediaUrl(body.closedImageUrl, existing.closedImageUrl)!;
      const openedImageUrl = sanitizeMediaUrl(body.openedImageUrl, existing.openedImageUrl)!;
      const coverImageUrl = sanitizeMediaUrl(body.coverImageUrl, existing.coverImageUrl || closedImageUrl);
      const openingAnimationUrl =
        body.openingAnimationUrl === '' ? null : sanitizeMediaUrl(body.openingAnimationUrl, existing.openingAnimationUrl);
      const rewards = body.rewards ? validateAndCleanChestRewards(body.rewards, id) : existing.rewards;
      const claimRequirements = body.claimRequirements
        ? validateAndCleanChestRequirements(body.claimRequirements)
        : existing.claimRequirements;

      // Cycle detection for nested other_chest references
      const nestedTargets = rewards.filter((r) => r.rewardType === 'other_chest' && r.nestedChestId).map((r) => r.nestedChestId!);
      if (nestedTargets.length > 0) {
        const targetChests = await db.select().from(managedChests).where(inArray(managedChests.id, nestedTargets));
        for (const tc of targetChests) {
          if (Array.isArray(tc.rewards) && tc.rewards.some((tr) => tr.rewardType === 'other_chest' && tr.nestedChestId === id)) {
            return res.status(400).json({ error: `Circular chest reference detected with "${tc.name}".` });
          }
        }
      }

      const [updated] = await db
        .update(managedChests)
        .set({
          name,
          description: String(body.description ?? existing.description).trim().slice(0, 400),
          category,
          coverImageUrl,
          closedImageUrl,
          openedImageUrl,
          openingAnimationUrl,
          openingAnimationStyle,
          rewards,
          claimRequirements,
          enabled: typeof body.enabled === 'boolean' ? body.enabled : existing.enabled,
          sortOrder: body.sortOrder !== undefined ? clampInt(body.sortOrder, 0, 9999, existing.sortOrder) : existing.sortOrder,
          updatedByUid: auth.uid,
          updatedAt: new Date(),
        })
        .where(eq(managedChests.id, id))
        .returning();

      await db.insert(auditLogs).values({
        actorUid: auth.uid,
        actorRole: auth.role,
        action: 'managed_chest_update',
        targetType: 'managed_chest',
        targetId: id,
        details: { name: updated.name, enabled: updated.enabled, rewardCount: rewards.length },
      });

      deps.getRealtimeHub?.()?.broadcastAll({ type: 'rewards:updated', kind: 'chest', chestId: id });
      res.json({ ok: true, chest: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update chest.' });
    }
  });

  router.patch('/admin/chests/:id/toggle', deps.requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const auth = getReqAuth(req);
      if (!auth) return res.status(401).json({ error: 'Authentication required.' });
      const id = String(req.params.id || '').trim();
      const [existing] = await db.select().from(managedChests).where(eq(managedChests.id, id)).limit(1);
      if (!existing) return res.status(404).json({ error: 'Chest not found.' });

      const nextEnabled = typeof req.body?.enabled === 'boolean' ? req.body.enabled : !existing.enabled;
      const [updated] = await db
        .update(managedChests)
        .set({ enabled: nextEnabled, updatedByUid: auth.uid, updatedAt: new Date() })
        .where(eq(managedChests.id, id))
        .returning();

      await db.insert(auditLogs).values({
        actorUid: auth.uid,
        actorRole: auth.role,
        action: 'managed_chest_toggle',
        targetType: 'managed_chest',
        targetId: id,
        details: { name: updated.name, enabled: nextEnabled },
      });

      deps.getRealtimeHub?.()?.broadcastAll({ type: 'rewards:updated', kind: 'chest', chestId: id });
      res.json({ ok: true, chest: updated });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to toggle chest.' });
    }
  });

  router.delete('/admin/chests/:id', deps.requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const auth = getReqAuth(req);
      if (!auth) return res.status(401).json({ error: 'Authentication required.' });
      const id = String(req.params.id || '').trim();
      const [existing] = await db.select().from(managedChests).where(eq(managedChests.id, id)).limit(1);
      if (!existing) return res.status(404).json({ error: 'Chest not found.' });

      await db.delete(managedChests).where(eq(managedChests.id, id));
      await db.insert(auditLogs).values({
        actorUid: auth.uid,
        actorRole: auth.role,
        action: 'managed_chest_delete',
        targetType: 'managed_chest',
        targetId: id,
        details: { name: existing.name },
      });

      deps.getRealtimeHub?.()?.broadcastAll({ type: 'rewards:updated', kind: 'chest', chestId: id, deleted: true });
      res.json({ ok: true, deletedId: id });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete chest.' });
    }
  });

  // =========================================================================
  // 7. SUPER ADMIN GACHA CRUD
  // =========================================================================
  router.post('/admin/gachas', deps.requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const auth = getReqAuth(req);
      if (!auth) return res.status(401).json({ error: 'Authentication required.' });
      const body = req.body || {};
      const name = String(body.name || '').trim().slice(0, 96);
      if (name.length < 2) return res.status(400).json({ error: 'Gacha name must be at least 2 characters.' });

      const id = `gacha_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
      const openingAnimationStyle = VALID_GACHA_ANIMATIONS.has(String(body.openingAnimationStyle))
        ? String(body.openingAnimationStyle)
        : 'crystal_orb';
      const costCurrency = 'coins';
      const costPerSpin = clampInt(body.costPerSpin, 0, 10000000, 5000);
      const multiSpinOptions: number[] = Array.isArray(body.multiSpinOptions)
        ? Array.from(new Set<number>(body.multiSpinOptions.map((n: unknown) => clampInt(n, 1, 10, 1)))).sort((a, b) => a - b)
        : [1, 5, 10];
      const startsAt =
        typeof body.startsAt === 'string' && body.startsAt.trim() && !Number.isNaN(Date.parse(body.startsAt))
          ? new Date(body.startsAt)
          : null;
      const endsAt =
        typeof body.endsAt === 'string' && body.endsAt.trim() && !Number.isNaN(Date.parse(body.endsAt))
          ? new Date(body.endsAt)
          : null;
      if (startsAt && endsAt && endsAt.getTime() <= startsAt.getTime()) {
        return res.status(400).json({ error: 'Event end time must be after start time.' });
      }
      const rewards = validateAndCleanGachaRewards(body.rewards);

      const [created] = await db
        .insert(managedGachas)
        .values({
          id,
          name,
          description: String(body.description || '').trim().slice(0, 400),
          coverImageUrl: sanitizeMediaUrl(body.coverImageUrl, '/assets/chests/gacha_crystal.webp'),
          openingAnimationUrl: sanitizeMediaUrl(body.openingAnimationUrl, null),
          openingAnimationStyle,
          costCurrency,
          costPerSpin,
          multiSpinOptions: multiSpinOptions.length > 0 ? multiSpinOptions : [1, 5, 10],
          multiSpinDiscountPercent: clampInt(body.multiSpinDiscountPercent, 0, 80, 0),
          freeDailyAttempts: clampInt(body.freeDailyAttempts, 0, 50, 1),
          dailySpinLimit: clampInt(body.dailySpinLimit, 0, 1000, 50),
          startsAt,
          endsAt,
          enabled: body.enabled !== false,
          sortOrder: clampInt(body.sortOrder, 0, 9999, 10),
          rewards,
          createdByUid: auth.uid,
          updatedByUid: auth.uid,
        })
        .returning();

      await db.insert(auditLogs).values({
        actorUid: auth.uid,
        actorRole: auth.role,
        action: 'managed_gacha_create',
        targetType: 'managed_gacha',
        targetId: created.id,
        details: { name: created.name, costCurrency, costPerSpin, rewardCount: rewards.length },
      });

      deps.getRealtimeHub?.()?.broadcastAll({ type: 'rewards:updated', kind: 'gacha', gachaId: created.id });
      res.status(201).json({ ok: true, gacha: created });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create Gacha.' });
    }
  });

  router.put('/admin/gachas/:id', deps.requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const auth = getReqAuth(req);
      if (!auth) return res.status(401).json({ error: 'Authentication required.' });
      const id = String(req.params.id || '').trim();
      const [existing] = await db.select().from(managedGachas).where(eq(managedGachas.id, id)).limit(1);
      if (!existing) return res.status(404).json({ error: 'Gacha machine not found.' });

      const body = req.body || {};
      const name = String(body.name ?? existing.name).trim().slice(0, 96);
      if (name.length < 2) return res.status(400).json({ error: 'Gacha name must be at least 2 characters.' });

      const openingAnimationStyle = VALID_GACHA_ANIMATIONS.has(String(body.openingAnimationStyle))
        ? String(body.openingAnimationStyle)
        : existing.openingAnimationStyle;
      const costCurrency = 'coins';
      const startsAt =
        body.startsAt === '' || body.startsAt === null
          ? null
          : typeof body.startsAt === 'string' && !Number.isNaN(Date.parse(body.startsAt))
            ? new Date(body.startsAt)
            : existing.startsAt;
      const endsAt =
        body.endsAt === '' || body.endsAt === null
          ? null
          : typeof body.endsAt === 'string' && !Number.isNaN(Date.parse(body.endsAt))
            ? new Date(body.endsAt)
            : existing.endsAt;
      if (startsAt && endsAt && endsAt.getTime() <= startsAt.getTime()) {
        return res.status(400).json({ error: 'Event end time must be after start time.' });
      }
      const rewards = body.rewards ? validateAndCleanGachaRewards(body.rewards) : existing.rewards;
      const multiSpinOptions: number[] = Array.isArray(body.multiSpinOptions)
        ? Array.from(new Set<number>(body.multiSpinOptions.map((n: unknown) => clampInt(n, 1, 10, 1)))).sort((a, b) => a - b)
        : Array.isArray(existing.multiSpinOptions)
          ? existing.multiSpinOptions
          : [1, 5, 10];

      const [updated] = await db
        .update(managedGachas)
        .set({
          name,
          description: String(body.description ?? existing.description).trim().slice(0, 400),
          coverImageUrl: sanitizeMediaUrl(body.coverImageUrl, existing.coverImageUrl),
          openingAnimationUrl:
            body.openingAnimationUrl === '' ? null : sanitizeMediaUrl(body.openingAnimationUrl, existing.openingAnimationUrl),
          openingAnimationStyle,
          costCurrency,
          costPerSpin: body.costPerSpin !== undefined ? clampInt(body.costPerSpin, 0, 10000000, existing.costPerSpin) : existing.costPerSpin,
          multiSpinOptions: multiSpinOptions.length > 0 ? multiSpinOptions : [1, 5, 10],
          multiSpinDiscountPercent:
            body.multiSpinDiscountPercent !== undefined
              ? clampInt(body.multiSpinDiscountPercent, 0, 80, existing.multiSpinDiscountPercent)
              : existing.multiSpinDiscountPercent,
          freeDailyAttempts:
            body.freeDailyAttempts !== undefined
              ? clampInt(body.freeDailyAttempts, 0, 50, existing.freeDailyAttempts)
              : existing.freeDailyAttempts,
          dailySpinLimit:
            body.dailySpinLimit !== undefined
              ? clampInt(body.dailySpinLimit, 0, 1000, existing.dailySpinLimit)
              : existing.dailySpinLimit,
          startsAt,
          endsAt,
          enabled: typeof body.enabled === 'boolean' ? body.enabled : existing.enabled,
          sortOrder: body.sortOrder !== undefined ? clampInt(body.sortOrder, 0, 9999, existing.sortOrder) : existing.sortOrder,
          rewards,
          updatedByUid: auth.uid,
          updatedAt: new Date(),
        })
        .where(eq(managedGachas.id, id))
        .returning();

      await db.insert(auditLogs).values({
        actorUid: auth.uid,
        actorRole: auth.role,
        action: 'managed_gacha_update',
        targetType: 'managed_gacha',
        targetId: id,
        details: { name: updated.name, enabled: updated.enabled, rewardCount: rewards.length },
      });

      deps.getRealtimeHub?.()?.broadcastAll({ type: 'rewards:updated', kind: 'gacha', gachaId: id });
      res.json({ ok: true, gacha: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update Gacha.' });
    }
  });

  router.patch('/admin/gachas/:id/toggle', deps.requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const auth = getReqAuth(req);
      if (!auth) return res.status(401).json({ error: 'Authentication required.' });
      const id = String(req.params.id || '').trim();
      const [existing] = await db.select().from(managedGachas).where(eq(managedGachas.id, id)).limit(1);
      if (!existing) return res.status(404).json({ error: 'Gacha not found.' });

      const nextEnabled = typeof req.body?.enabled === 'boolean' ? req.body.enabled : !existing.enabled;
      const [updated] = await db
        .update(managedGachas)
        .set({ enabled: nextEnabled, updatedByUid: auth.uid, updatedAt: new Date() })
        .where(eq(managedGachas.id, id))
        .returning();

      await db.insert(auditLogs).values({
        actorUid: auth.uid,
        actorRole: auth.role,
        action: 'managed_gacha_toggle',
        targetType: 'managed_gacha',
        targetId: id,
        details: { name: updated.name, enabled: nextEnabled },
      });

      deps.getRealtimeHub?.()?.broadcastAll({ type: 'rewards:updated', kind: 'gacha', gachaId: id });
      res.json({ ok: true, gacha: updated });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to toggle Gacha.' });
    }
  });

  router.delete('/admin/gachas/:id', deps.requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const auth = getReqAuth(req);
      if (!auth) return res.status(401).json({ error: 'Authentication required.' });
      const id = String(req.params.id || '').trim();
      const [existing] = await db.select().from(managedGachas).where(eq(managedGachas.id, id)).limit(1);
      if (!existing) return res.status(404).json({ error: 'Gacha not found.' });

      await db.delete(managedGachas).where(eq(managedGachas.id, id));
      await db.insert(auditLogs).values({
        actorUid: auth.uid,
        actorRole: auth.role,
        action: 'managed_gacha_delete',
        targetType: 'managed_gacha',
        targetId: id,
        details: { name: existing.name },
      });

      deps.getRealtimeHub?.()?.broadcastAll({ type: 'rewards:updated', kind: 'gacha', gachaId: id, deleted: true });
      res.json({ ok: true, deletedId: id });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete Gacha.' });
    }
  });

  // Unused SQL helper guard
  void gte;
  void sql;

  return router;
}
