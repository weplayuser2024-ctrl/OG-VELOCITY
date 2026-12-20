import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import QRCode from 'qrcode';
import {
  and,
  desc,
  asc,
  eq,
  gt,
  gte,
  ilike,
  inArray,
  isNull,
  lt,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import { Pool } from 'pg';
import { db, pool } from './index.ts';
import { extFromMimeType, folderFromMimeType, s3Storage } from '../../server/s3Storage.ts';
import {
  adminPermissionHistory,
  adminPermissionSets,
  adminUserPermissions,
  adminUsers,
  animatedSeatStyles,
  auditLogs,
  authIdentities,
  charmRecords,
  coinPackages,
  comments,
  cpProposals,
  cpRelationships,
  customGifts,
  customTitles,
  emotesCatalog,
  eventClaims,
  eventParticipants,
  events,
  friends,
  giftTransactions,
  gifts,
  grandOffers,
  guardRemovals,
  likes,
  mediaAssets,
  messages,
  notifications,
  ogPacketEvents,
  ogPacketLogs,
  ogPacketPackages,
  ogPacketRainGrabs,
  ogPacketRainSessions,
  paymentOrders,
  paymentQrVersions,
  platformSettings,
  posts,
  profileAnimations,
  profiles,
  rankings,
  referrals,
  relationshipTags,
  reservedPublicIds,
  ringDistributions,
  rolesPermissions,
  roomBackgrounds,
  roomLevelConfigs,
  roomParticipants,
  shopItems,
  taskProgress,
  tasks,
  userBans,
  userCustomTitles,
  userInventory,
  userJoinedRooms,
  userMusicFavorites,
  userMusicRecents,
  userMusicTracks,
  userNicknames,
  userOgPacketBag,
  userProfileAnimations,
  userSessions,
  users,
  vipBonusClaims,
  vipLevelConfigs,
  vipMemberships,
  vipPackages,
  vipPointLedger,
  vipSubscriptionHistory,
  vipUpgradeBroadcasts,
  voiceRooms,
  walletTransactions,
  wallets,
  withdrawalRequests,
} from './schema.ts';
import { CUSTOM_TITLE_DEFS, LEGACY_CUSTOM_TITLE_ALIASES } from '../data/zayroData.ts';
import {
  CURATED_ROOM_BACKGROUNDS_18,
  DEFAULT_APP_CONFIG,
  DEFAULT_APP_THEME_CONFIG,
  DEFAULT_GRAND_OFFERS,
  DEFAULT_HOME_BANNERS,
  DEFAULT_VIP_DECAY_CONFIG,
  DEFAULT_VIP_FEATURE_UNLOCKS_SEED,
  DEFAULT_VIP_SERVER_NOTIFY_CONFIG,
  NEWBIE_WELCOME_FRAME_ID,
  NEWBIE_WELCOME_FRAME_URL,
  PERMANENT_UPI_CONFIG,
  ROOM_LEVEL_CONFIGS_SEED,
  VIP_PROGRESSION_SEED,
  ensureSeedData,
} from './seed.ts';

export type AccountRole =
  | 'normal_user'
  | 'support_staff'
  | 'moderator'
  | 'game_admin'
  | 'content_gift_admin'
  | 'admin'
  | 'super_admin';

export const ADMIN_PANEL_ROLES = new Set<AccountRole>([
  'support_staff',
  'moderator',
  'game_admin',
  'content_gift_admin',
  'admin',
  'super_admin',
]);

export const OFFICIAL_ADMIN_FRAME_ID = 'frame-official-admin';
export const OFFICIAL_ADMIN_FRAME_URL =
  '/assets/aistudio/file_0000000078188211bbce13facdb4083b_d33d80bf.png';
export const OFFICIAL_ADMIN_FRAME_GIF_URL = OFFICIAL_ADMIN_FRAME_URL;
export const EXCLUSIVE_SYSTEM_ITEM_IDS = new Set<string>([OFFICIAL_ADMIN_FRAME_ID]);

export const OG_BABA_UID = 'system-og-baba';
export const OG_BABA_PUBLIC_ID = 'OGBABA';
export const OG_BABA_DISPLAY_NAME = 'OG BABA';
export const OG_BABA_AVATAR_URL = '/assets/cutouts/og_coin.png';

export const VELOCITY_OFFICIAL_UID = 'system-velocity-official';
export const VELOCITY_OFFICIAL_PUBLIC_ID = 'VELOCITYOFFICIAL';
export const VELOCITY_OFFICIAL_DISPLAY_NAME = 'VELOCITY OFFICIAL';
export const VELOCITY_OFFICIAL_AVATAR_URL = '/assets/cutouts/og_coin.png';

export const GABBAR_JII_UID = 'system-gabbar-jii';
export const GABBAR_JII_PUBLIC_ID = 'GABBARJII';
export const GABBAR_JII_DISPLAY_NAME = 'Gabbar jii';
export const GABBAR_JII_AVATAR_URL = '/assets/cutouts/og_coin.png';

export function isOgBabaIdentifier(identifier?: string | null): boolean {
  const clean = String(identifier || '').trim().toLowerCase();
  return clean === OG_BABA_UID || clean === OG_BABA_PUBLIC_ID.toLowerCase();
}

export function isVelocityOfficialIdentifier(identifier?: string | null): boolean {
  const clean = String(identifier || '').trim().toLowerCase();
  return clean === VELOCITY_OFFICIAL_UID || clean === VELOCITY_OFFICIAL_PUBLIC_ID.toLowerCase();
}

export function isGabbarJiiIdentifier(identifier?: string | null): boolean {
  const clean = String(identifier || '').trim().toLowerCase();
  return clean === GABBAR_JII_UID || clean === GABBAR_JII_PUBLIC_ID.toLowerCase();
}

export function isReservedSystemDisplayName(name?: string | null): boolean {
  const clean = String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return (
    clean === 'gabbar jii' ||
    clean === 'gabbarjii' ||
    clean === 'og baba' ||
    clean === 'ogbaba' ||
    clean === 'velocity official' ||
    clean === 'velocityofficial'
  );
}

export function isSuperAdminRole(role?: string | null): boolean {
  return role === 'super_admin';
}

export function isGameAdminRole(role?: string | null): boolean {
  return role === 'game_admin';
}

export function isContentGiftAdminRole(role?: string | null): boolean {
  return role === 'content_gift_admin';
}

export function isAppAdminRole(role?: string | null): boolean {
  return role === 'admin' || role === 'super_admin';
}

export function getCycleKeys(now = new Date()): {
  daily: string;
  weekly: string;
  monthly: string;
} {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');

  // ISO week number
  const tmp = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);

  return {
    daily: `${y}-${m}-${d}`,
    weekly: `weekly-${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`,
    monthly: `monthly-${y}-${m}`,
  };
}

export function getDailyResetMetadata(now = new Date()): {
  serverNow: string;
  nextResetAt: string;
  dailyResetKey: string;
  resetLabel: string;
} {
  const keys = getCycleKeys(now);
  const nextMidnightUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0)
  );
  return {
    serverNow: now.toISOString(),
    nextResetAt: nextMidnightUtc.toISOString(),
    dailyResetKey: keys.daily,
    resetLabel: '00:00 Server Time (UTC)',
  };
}

export const MAX_VIP_LEVEL = 20;
export const REFERRAL_REWARD_COINS = 25_000;

export function computeVipLevelFromPoints(points: number): number {
  const safePts = Math.max(0, Number(points) || 0);
  let lvl = 0;
  for (const r of VIP_PROGRESSION_SEED) {
    if (safePts >= r.requiredPoints) {
      lvl = r.level;
    }
  }
  return Math.min(MAX_VIP_LEVEL, Math.max(0, lvl));
}

let schemaReadyPromise: Promise<void> | null = null;

async function inspectExistingSchemaStatus(): Promise<{
  allReady: boolean;
  usersExists: boolean;
  usersHasReferredByUid: boolean;
  usersHasCustomTitleColumns: boolean;
  vipMembershipsReady: boolean;
  shopItemsExists: boolean;
  userBansExists: boolean;
  referralsExists: boolean;
  mediaAssetsExists: boolean;
  crashReportsExists: boolean;
  voiceRoomsHasRoomSettings: boolean;
  voiceRoomsHasMasterCols: boolean;
  userInventoryHasCpColumns: boolean;
  ringDistributionsExists: boolean;
  shopItemsHasDistributionChannels: boolean;
  profilesHasHideLastSeen: boolean;
  profilesHasProfileCompleted: boolean;
  profilesHasMasterCols: boolean;
  roomBackgroundsHasMasterCols: boolean;
  vipLevelConfigsHasMasterCols: boolean;
  userNicknamesExists: boolean;
  userMusicTracksExists: boolean;
  guardRemovalsExists: boolean;
  vipLevelConfigsExists: boolean;
  vipBonusClaimsExists: boolean;
  userMusicFavoritesExists: boolean;
  userMusicRecentsExists: boolean;
  roomLevelConfigsExists: boolean;
  animatedSeatStylesExists: boolean;
  vipUpgradeBroadcastsExists: boolean;
  ogPacketRainSessionsExists: boolean;
  ogPacketRainGrabsExists: boolean;
  walletsHasFirstTopup: boolean;
  ordersHasFirstTopup: boolean;
}> {
  const requiredVipColumns = [
    'user_uid',
    'vip_level',
    'vip_status',
    'vip_growth',
    'activated_by_order_id',
    'activated_by_admin_uid',
    'plan_label',
    'activated_at',
    'expires_at',
    'last_decay_date_key',
    'last_decay_at',
    'grace_days_applied',
    'custom_benefits',
    'updated_at',
  ];

  const [tableRows, columnRows] = await Promise.all([
    pool.query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public'
         AND table_name = ANY($1::text[])`,
      [[
        'users',
        'vip_memberships',
        'shop_items',
        'user_bans',
        'referrals',
        'voice_rooms',
        'withdrawal_requests',
        'relationship_tags',
        'media_assets',
        'crash_reports',
        'ring_distributions',
        'user_nicknames',
        'user_music_tracks',
        'guard_removals',
        'vip_level_configs',
        'vip_bonus_claims',
        'user_music_favorites',
        'user_music_recents',
        'room_level_configs',
        'animated_seat_styles',
        'vip_upgrade_broadcasts',
        'og_packet_rain_sessions',
        'og_packet_rain_grabs',
      ]]
    ),
    pool.query<{ table_name: string; column_name: string }>(
      `SELECT table_name, column_name
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = ANY($1::text[])`,
      [[
        'users',
        'vip_memberships',
        'voice_rooms',
        'profiles',
        'wallets',
        'payment_orders',
        'user_inventory',
        'shop_items',
        'room_backgrounds',
        'vip_level_configs',
      ]]
    ),
  ]);

  const existingTables = new Set(tableRows.rows.map((r) => r.table_name));
  const colsByTable = new Map<string, Set<string>>();
  for (const row of columnRows.rows) {
    if (!colsByTable.has(row.table_name)) {
      colsByTable.set(row.table_name, new Set());
    }
    colsByTable.get(row.table_name)!.add(row.column_name);
  }

  const usersExists = existingTables.has('users') && Boolean(colsByTable.get('users')?.has('uid'));
  const usersHasReferredByUid = Boolean(colsByTable.get('users')?.has('referred_by_uid'));
  const usersHasCustomTitleColumns =
    Boolean(colsByTable.get('users')?.has('custom_title_id')) &&
    Boolean(colsByTable.get('users')?.has('custom_title_expires_at')) &&
    Boolean(colsByTable.get('users')?.has('custom_title_assigned_by')) &&
    Boolean(colsByTable.get('users')?.has('custom_title_assigned_at'));
  const vipCols = colsByTable.get('vip_memberships');
  const vipMembershipsReady =
    existingTables.has('vip_memberships') &&
    requiredVipColumns.every((col) => Boolean(vipCols?.has(col)));
  const shopItemsExists = existingTables.has('shop_items');
  const shopItemsHasDistributionChannels = Boolean(colsByTable.get('shop_items')?.has('distribution_channels'));
  const userBansExists = existingTables.has('user_bans');
  const referralsExists = existingTables.has('referrals');
  const mediaAssetsExists = existingTables.has('media_assets');
  const crashReportsExists = existingTables.has('crash_reports');
  const withdrawalRequestsExists = existingTables.has('withdrawal_requests');
  const relationshipTagsExists = existingTables.has('relationship_tags');
  const ringDistributionsExists = existingTables.has('ring_distributions');
  const userNicknamesExists = existingTables.has('user_nicknames');
  const userMusicTracksExists = existingTables.has('user_music_tracks');
  const guardRemovalsExists = existingTables.has('guard_removals');
  const vipLevelConfigsExists = existingTables.has('vip_level_configs');
  const vipBonusClaimsExists = existingTables.has('vip_bonus_claims');
  const userMusicFavoritesExists = existingTables.has('user_music_favorites');
  const userMusicRecentsExists = existingTables.has('user_music_recents');
  const roomLevelConfigsExists = existingTables.has('room_level_configs');
  const animatedSeatStylesExists = existingTables.has('animated_seat_styles');
  const vipUpgradeBroadcastsExists = existingTables.has('vip_upgrade_broadcasts');
  const ogPacketRainSessionsExists = existingTables.has('og_packet_rain_sessions');
  const ogPacketRainGrabsExists = existingTables.has('og_packet_rain_grabs');
  const voiceRoomsHasRoomSettings =
    existingTables.has('voice_rooms') &&
    Boolean(colsByTable.get('voice_rooms')?.has('room_settings'));
  const voiceRoomsHasMasterCols =
    Boolean(colsByTable.get('voice_rooms')?.has('animated_seat_id')) &&
    Boolean(colsByTable.get('voice_rooms')?.has('custom_room_id_updated_at'));
  const userInventoryHasCpColumns = Boolean(colsByTable.get('user_inventory')?.has('cp_uses_remaining'));
  const profilesHasExtended =
    Boolean(colsByTable.get('profiles')?.has('theme_mode')) &&
    Boolean(colsByTable.get('profiles')?.has('equipped_emote_id'));
  const profilesHasHideLastSeen = Boolean(colsByTable.get('profiles')?.has('hide_last_seen'));
  const profilesHasProfileCompleted = Boolean(colsByTable.get('profiles')?.has('profile_completed'));
  const profilesHasMasterCols =
    Boolean(colsByTable.get('profiles')?.has('equipped_room_bubble_id')) &&
    Boolean(colsByTable.get('profiles')?.has('equipped_private_bubble_id')) &&
    Boolean(colsByTable.get('profiles')?.has('equipped_room_bg_id')) &&
    Boolean(colsByTable.get('profiles')?.has('hide_guard_list'));
  const roomBackgroundsHasMasterCols =
    Boolean(colsByTable.get('room_backgrounds')?.has('min_room_level')) &&
    Boolean(colsByTable.get('room_backgrounds')?.has('price_coins')) &&
    Boolean(colsByTable.get('room_backgrounds')?.has('published'));
  const vipLevelConfigsHasMasterCols =
    Boolean(colsByTable.get('vip_level_configs')?.has('room_chat_bubble_style')) &&
    Boolean(colsByTable.get('vip_level_configs')?.has('private_chat_bubble_style')) &&
    Boolean(colsByTable.get('vip_level_configs')?.has('feature_unlocks'));
  const walletCols = colsByTable.get('wallets');
  const requiredWalletColumns = [
    'user_uid',
    'coins',
    'total_purchased_coins',
    'total_spent_coins',
    'total_received_coins',
    'is_frozen',
    'first_topup_used_at',
    'first_topup_order_id',
    'updated_at',
  ];
  const walletsHasAllColumns =
    Boolean(walletCols) && requiredWalletColumns.every((col) => Boolean(walletCols?.has(col)));
  const walletsHasFirstTopup =
    Boolean(walletCols?.has('first_topup_used_at')) &&
    Boolean(walletCols?.has('first_topup_order_id'));
  const ordersHasHolder =
    Boolean(colsByTable.get('payment_orders')?.has('account_holder_name')) &&
    Boolean(colsByTable.get('payment_orders')?.has('payment_date_time'));
  const ordersHasFirstTopup =
    Boolean(colsByTable.get('payment_orders')?.has('base_coins_amount')) &&
    Boolean(colsByTable.get('payment_orders')?.has('is_first_topup_bonus'));

  const allReady =
    usersExists &&
    usersHasReferredByUid &&
    usersHasCustomTitleColumns &&
    vipMembershipsReady &&
    shopItemsExists &&
    shopItemsHasDistributionChannels &&
    userBansExists &&
    referralsExists &&
    mediaAssetsExists &&
    crashReportsExists &&
    withdrawalRequestsExists &&
    relationshipTagsExists &&
    ringDistributionsExists &&
    userNicknamesExists &&
    userMusicTracksExists &&
    guardRemovalsExists &&
    vipLevelConfigsExists &&
    vipBonusClaimsExists &&
    userMusicFavoritesExists &&
    userMusicRecentsExists &&
    roomLevelConfigsExists &&
    animatedSeatStylesExists &&
    vipUpgradeBroadcastsExists &&
    ogPacketRainSessionsExists &&
    ogPacketRainGrabsExists &&
    voiceRoomsHasRoomSettings &&
    voiceRoomsHasMasterCols &&
    userInventoryHasCpColumns &&
    profilesHasExtended &&
    profilesHasHideLastSeen &&
    profilesHasProfileCompleted &&
    profilesHasMasterCols &&
    roomBackgroundsHasMasterCols &&
    vipLevelConfigsHasMasterCols &&
    walletsHasAllColumns &&
    walletsHasFirstTopup &&
    ordersHasHolder &&
    ordersHasFirstTopup;

  return {
    allReady,
    usersExists,
    usersHasReferredByUid,
    usersHasCustomTitleColumns,
    vipMembershipsReady,
    shopItemsExists,
    userBansExists,
    referralsExists,
    mediaAssetsExists,
    crashReportsExists,
    voiceRoomsHasRoomSettings,
    voiceRoomsHasMasterCols,
    userInventoryHasCpColumns,
    ringDistributionsExists,
    shopItemsHasDistributionChannels,
    profilesHasHideLastSeen,
    profilesHasProfileCompleted,
    profilesHasMasterCols,
    roomBackgroundsHasMasterCols,
    vipLevelConfigsHasMasterCols,
    userNicknamesExists,
    userMusicTracksExists,
    guardRemovalsExists,
    vipLevelConfigsExists,
    vipBonusClaimsExists,
    userMusicFavoritesExists,
    userMusicRecentsExists,
    roomLevelConfigsExists,
    animatedSeatStylesExists,
    vipUpgradeBroadcastsExists,
    ogPacketRainSessionsExists,
    ogPacketRainGrabsExists,
    walletsHasFirstTopup,
    ordersHasFirstTopup,
  };
}

export async function ensureDatabaseSchemaReady(): Promise<void> {
  if (schemaReadyPromise) return schemaReadyPromise;
  schemaReadyPromise = (async () => {
    const status = await inspectExistingSchemaStatus();
    if (status.allReady) {
      return;
    }

    const hasAdminCreds = Boolean(
      process.env.SQL_ADMIN_USER && process.env.SQL_ADMIN_PASSWORD
    );
    if (!hasAdminCreds) {
      if (!status.usersExists) {
        throw new Error(
          'Database schema missing required users(uid) table. Run Drizzle schema push before starting the server.'
        );
      }
      console.warn(
        '[DB] Skipping runtime schema DDL because admin credentials are not configured; runtime role uses read/write USAGE privileges only.'
      );
      return;
    }

    const adminPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_ADMIN_USER,
      password: process.env.SQL_ADMIN_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 2,
      connectionTimeoutMillis: 15000,
    });

    try {
      // Never auto-create an orphan users table silently; ensure users(uid) exists before adding FK tables
      if (!status.usersExists) {
        throw new Error(
          'Database schema missing required users(uid) table. Run Drizzle schema push before starting the server.'
        );
      }

      if (!status.usersHasReferredByUid) {
        await adminPool.query(
          `ALTER TABLE IF EXISTS public.users ADD COLUMN IF NOT EXISTS referred_by_uid text;`
        );
      }

      if (!status.usersHasCustomTitleColumns) {
        await adminPool.query(`
          ALTER TABLE IF EXISTS public.users
            ADD COLUMN IF NOT EXISTS custom_title_id text,
            ADD COLUMN IF NOT EXISTS custom_title_expires_at timestamptz,
            ADD COLUMN IF NOT EXISTS custom_title_assigned_by text,
            ADD COLUMN IF NOT EXISTS custom_title_assigned_at timestamptz;
        `);
      }

      if (!status.voiceRoomsHasRoomSettings) {
        await adminPool.query(
          `ALTER TABLE IF EXISTS public.voice_rooms ADD COLUMN IF NOT EXISTS room_settings jsonb NOT NULL DEFAULT '{}'::jsonb;`
        );
      }

      if (!status.vipMembershipsReady) {
        await adminPool.query(`
          CREATE TABLE IF NOT EXISTS public.vip_memberships (
            user_uid text PRIMARY KEY REFERENCES public.users(uid) ON DELETE CASCADE,
            vip_level integer NOT NULL DEFAULT 0,
            vip_status text NOT NULL DEFAULT 'inactive',
            vip_growth integer NOT NULL DEFAULT 0,
            activated_by_order_id text,
            activated_by_admin_uid text,
            plan_label text,
            activated_at timestamptz,
            expires_at timestamptz,
            last_decay_date_key text,
            last_decay_at timestamptz,
            grace_days_applied integer NOT NULL DEFAULT 15,
            custom_benefits jsonb NOT NULL DEFAULT '[]'::jsonb,
            updated_at timestamptz NOT NULL DEFAULT now()
          );
        `);
        await adminPool.query(`
          ALTER TABLE IF EXISTS public.vip_memberships
            ADD COLUMN IF NOT EXISTS vip_level integer NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS vip_status text NOT NULL DEFAULT 'inactive',
            ADD COLUMN IF NOT EXISTS vip_growth integer NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS activated_by_order_id text,
            ADD COLUMN IF NOT EXISTS activated_by_admin_uid text,
            ADD COLUMN IF NOT EXISTS plan_label text,
            ADD COLUMN IF NOT EXISTS activated_at timestamptz,
            ADD COLUMN IF NOT EXISTS expires_at timestamptz,
            ADD COLUMN IF NOT EXISTS last_decay_date_key text,
            ADD COLUMN IF NOT EXISTS last_decay_at timestamptz,
            ADD COLUMN IF NOT EXISTS grace_days_applied integer NOT NULL DEFAULT 15,
            ADD COLUMN IF NOT EXISTS custom_benefits jsonb NOT NULL DEFAULT '[]'::jsonb,
            ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
        `);
      }

      if (!status.shopItemsExists) {
        await adminPool.query(`
          CREATE TABLE IF NOT EXISTS public.shop_items (
            id text PRIMARY KEY,
            name text NOT NULL,
            category text NOT NULL,
            description text NOT NULL DEFAULT '',
            price_coins bigint NOT NULL DEFAULT 100000,
            duration_days integer,
            image_url text,
            preview_color text NOT NULL DEFAULT '#38BDF8',
            ring_number integer,
            seat_frame_number integer,
            style_variant text,
            active boolean NOT NULL DEFAULT true,
            sort_order integer NOT NULL DEFAULT 0,
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now()
          );
        `);
      }

      if (!status.userBansExists) {
        await adminPool.query(`
          CREATE TABLE IF NOT EXISTS public.user_bans (
            id serial PRIMARY KEY,
            user_uid text NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
            ban_type text NOT NULL,
            duration_days integer,
            expires_at timestamptz,
            reason text NOT NULL DEFAULT 'Policy violation',
            banned_by_uid text NOT NULL,
            active boolean NOT NULL DEFAULT true,
            revoked_by_uid text,
            revoked_at timestamptz,
            created_at timestamptz NOT NULL DEFAULT now()
          );
        `);
      }

      if (!status.referralsExists) {
        await adminPool.query(`
          CREATE TABLE IF NOT EXISTS public.referrals (
            id serial PRIMARY KEY,
            inviter_uid text NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
            invited_uid text NOT NULL UNIQUE REFERENCES public.users(uid) ON DELETE CASCADE,
            invite_code text NOT NULL,
            reward_coins integer NOT NULL DEFAULT 25000,
            created_at timestamptz NOT NULL DEFAULT now()
          );
        `);
      }

      if (!status.mediaAssetsExists) {
        await adminPool.query(`
          CREATE TABLE IF NOT EXISTS public.media_assets (
            id text PRIMARY KEY,
            owner_uid text NOT NULL,
            mime_type text NOT NULL,
            data_base64 text NOT NULL,
            byte_size integer NOT NULL,
            created_at timestamptz NOT NULL DEFAULT now()
          );
        `);
      }

      if (!status.crashReportsExists) {
        await adminPool.query(`
          CREATE TABLE IF NOT EXISTS public.crash_reports (
            id serial PRIMARY KEY,
            user_uid text,
            platform text NOT NULL DEFAULT 'web',
            app_version text NOT NULL DEFAULT '1.0.0',
            source text NOT NULL DEFAULT 'error_boundary',
            message text NOT NULL,
            stack text,
            url text,
            created_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS crash_reports_created_idx ON public.crash_reports(created_at);
          CREATE INDEX IF NOT EXISTS crash_reports_platform_idx ON public.crash_reports(platform);
        `);
      }

      if (!status.userInventoryHasCpColumns) {
        await adminPool.query(`
          ALTER TABLE IF EXISTS public.user_inventory
            ADD COLUMN IF NOT EXISTS cp_uses_remaining integer NOT NULL DEFAULT 1,
            ADD COLUMN IF NOT EXISTS cp_consumed_count integer NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS last_cp_relationship_id text,
            ADD COLUMN IF NOT EXISTS last_cp_partner_uid text,
            ADD COLUMN IF NOT EXISTS last_cp_used_at timestamptz;
          CREATE UNIQUE INDEX IF NOT EXISTS cp_rel_proposal_unique_idx ON public.cp_relationships(proposal_id);
        `);
        await adminPool.query(`
          UPDATE public.user_inventory ui
          SET cp_uses_remaining = 0,
              cp_consumed_count = GREATEST(1, ui.cp_consumed_count),
              last_cp_relationship_id = COALESCE(ui.last_cp_relationship_id, r.id),
              last_cp_partner_uid = COALESCE(ui.last_cp_partner_uid, r.user_b_uid),
              last_cp_used_at = COALESCE(ui.last_cp_used_at, r.started_at)
          FROM public.cp_relationships r
          LEFT JOIN public.shop_items si ON si.category = 'ring' AND si.ring_number = r.ring_number
          WHERE ui.category = 'ring'
            AND ui.user_uid = r.user_a_uid
            AND (ui.item_id = ('ring-' || r.ring_number) OR ui.item_id = si.id)
            AND ui.cp_consumed_count = 0;
        `).catch(() => {});
      }

      if (!status.profilesHasHideLastSeen) {
        await adminPool.query(
          `ALTER TABLE IF EXISTS public.profiles ADD COLUMN IF NOT EXISTS hide_last_seen boolean NOT NULL DEFAULT false;`
        );
      }

      if (!status.profilesHasProfileCompleted) {
        await adminPool.query(
          `ALTER TABLE IF EXISTS public.profiles ADD COLUMN IF NOT EXISTS profile_completed boolean NOT NULL DEFAULT true;`
        );
      }

      if (!status.shopItemsHasDistributionChannels) {
        await adminPool.query(
          `ALTER TABLE IF EXISTS public.shop_items ADD COLUMN IF NOT EXISTS distribution_channels jsonb NOT NULL DEFAULT '{"coinPurchase":true,"giftSend":false,"eventReward":false,"freeAdminReward":false}'::jsonb;`
        );
      }

      if (!status.ringDistributionsExists) {
        await adminPool.query(`
          CREATE TABLE IF NOT EXISTS public.ring_distributions (
            id text PRIMARY KEY,
            ring_item_id text NOT NULL,
            ring_name text NOT NULL,
            ring_number integer NOT NULL,
            recipient_uid text NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
            recipient_public_id text NOT NULL,
            channel text NOT NULL,
            event_id text,
            event_title text,
            validity_days integer,
            expires_at timestamptz,
            equipped_on_send boolean NOT NULL DEFAULT false,
            coins_deducted integer NOT NULL DEFAULT 0,
            status text NOT NULL DEFAULT 'active',
            note text,
            sent_by_uid text NOT NULL,
            sent_by_name text NOT NULL DEFAULT 'Admin',
            revoked_by_uid text,
            revoked_at timestamptz,
            created_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS ring_dist_recipient_idx ON public.ring_distributions(recipient_uid);
          CREATE INDEX IF NOT EXISTS ring_dist_ring_idx ON public.ring_distributions(ring_item_id);
          CREATE INDEX IF NOT EXISTS ring_dist_created_idx ON public.ring_distributions(created_at);
        `);
      }

      if (!status.userNicknamesExists) {
        await adminPool.query(`
          CREATE TABLE IF NOT EXISTS public.user_nicknames (
            id serial PRIMARY KEY,
            owner_uid text NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
            target_uid text NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
            nickname text NOT NULL,
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE UNIQUE INDEX IF NOT EXISTS user_nicknames_owner_target_idx ON public.user_nicknames(owner_uid, target_uid);
          CREATE INDEX IF NOT EXISTS user_nicknames_owner_idx ON public.user_nicknames(owner_uid);
        `);
      }

      if (!status.userMusicTracksExists) {
        await adminPool.query(`
          CREATE TABLE IF NOT EXISTS public.user_music_tracks (
            id text PRIMARY KEY,
            owner_uid text NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
            title text NOT NULL,
            artist text,
            audio_url text NOT NULL,
            duration_sec integer,
            file_size_bytes integer,
            mime_type text,
            permission_confirmed boolean NOT NULL DEFAULT false,
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS user_music_tracks_owner_idx ON public.user_music_tracks(owner_uid, created_at);
        `);
      }

      if (!status.guardRemovalsExists) {
        await adminPool.query(`
          CREATE TABLE IF NOT EXISTS public.guard_removals (
            id serial PRIMARY KEY,
            owner_uid text NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
            guard_uid text NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
            removed_by_uid text NOT NULL,
            created_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE UNIQUE INDEX IF NOT EXISTS guard_removals_owner_guard_idx ON public.guard_removals(owner_uid, guard_uid);
          CREATE INDEX IF NOT EXISTS guard_removals_owner_idx ON public.guard_removals(owner_uid);
        `);
      }

      if (!status.walletsHasFirstTopup) {
        await adminPool.query(`
          ALTER TABLE IF EXISTS public.wallets
            ADD COLUMN IF NOT EXISTS first_topup_used_at timestamptz,
            ADD COLUMN IF NOT EXISTS first_topup_order_id text;
        `);
      }

      if (!status.ordersHasFirstTopup) {
        await adminPool.query(`
          ALTER TABLE IF EXISTS public.payment_orders
            ADD COLUMN IF NOT EXISTS base_coins_amount bigint NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS is_first_topup_bonus boolean NOT NULL DEFAULT false;
        `);
      }

      if (!status.vipLevelConfigsExists) {
        await adminPool.query(`
          CREATE TABLE IF NOT EXISTS public.vip_level_configs (
            level integer PRIMARY KEY,
            title text NOT NULL DEFAULT '',
            name_color text NOT NULL DEFAULT '#FDE68A',
            shining_effect text NOT NULL DEFAULT 'none',
            frame_asset_url text,
            exclusive_gift_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
            exclusive_gift_asset_url text,
            chat_bubble_style text NOT NULL DEFAULT 'default',
            chat_bubble_url text,
            badge_url text,
            entry_animation_url text,
            profile_decoration_url text,
            bonus_coins bigint NOT NULL DEFAULT 0,
            bonus_cadence text NOT NULL DEFAULT 'once',
            validity_days integer,
            privileges jsonb NOT NULL DEFAULT '[]'::jsonb,
            enabled boolean NOT NULL DEFAULT true,
            updated_by_uid text,
            updated_at timestamptz NOT NULL DEFAULT now()
          );
        `);
      }

      if (!status.vipBonusClaimsExists) {
        await adminPool.query(`
          CREATE TABLE IF NOT EXISTS public.vip_bonus_claims (
            id serial PRIMARY KEY,
            user_uid text NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
            vip_level integer NOT NULL,
            claim_key text NOT NULL,
            coins_awarded bigint NOT NULL,
            created_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE UNIQUE INDEX IF NOT EXISTS vip_bonus_claims_user_key_idx ON public.vip_bonus_claims(user_uid, claim_key);
          CREATE INDEX IF NOT EXISTS vip_bonus_claims_user_idx ON public.vip_bonus_claims(user_uid);
        `);
      }

      if (!status.userMusicFavoritesExists) {
        await adminPool.query(`
          CREATE TABLE IF NOT EXISTS public.user_music_favorites (
            id serial PRIMARY KEY,
            user_uid text NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
            track_id text NOT NULL REFERENCES public.user_music_tracks(id) ON DELETE CASCADE,
            created_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE UNIQUE INDEX IF NOT EXISTS user_music_favorites_user_track_idx ON public.user_music_favorites(user_uid, track_id);
          CREATE INDEX IF NOT EXISTS user_music_favorites_user_idx ON public.user_music_favorites(user_uid);
        `);
      }

      if (!status.userMusicRecentsExists) {
        await adminPool.query(`
          CREATE TABLE IF NOT EXISTS public.user_music_recents (
            id serial PRIMARY KEY,
            user_uid text NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
            track_id text NOT NULL REFERENCES public.user_music_tracks(id) ON DELETE CASCADE,
            played_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE UNIQUE INDEX IF NOT EXISTS user_music_recents_user_track_idx ON public.user_music_recents(user_uid, track_id);
          CREATE INDEX IF NOT EXISTS user_music_recents_user_played_idx ON public.user_music_recents(user_uid, played_at);
        `);
      }

      if (!status.profilesHasMasterCols) {
        await adminPool.query(`
          ALTER TABLE IF EXISTS public.profiles
            ADD COLUMN IF NOT EXISTS equipped_room_bubble_id text,
            ADD COLUMN IF NOT EXISTS equipped_private_bubble_id text,
            ADD COLUMN IF NOT EXISTS equipped_room_bg_id text,
            ADD COLUMN IF NOT EXISTS hide_guard_list boolean NOT NULL DEFAULT false;
        `);
      }

      if (!status.voiceRoomsHasMasterCols) {
        await adminPool.query(`
          ALTER TABLE IF EXISTS public.voice_rooms
            ALTER COLUMN room_xp TYPE bigint USING room_xp::bigint,
            ADD COLUMN IF NOT EXISTS animated_seat_id text,
            ADD COLUMN IF NOT EXISTS custom_room_id_updated_at timestamptz;
        `);
      }

      if (!status.roomBackgroundsHasMasterCols) {
        await adminPool.query(`
          ALTER TABLE IF EXISTS public.room_backgrounds
            ADD COLUMN IF NOT EXISTS thumbnail_url text,
            ADD COLUMN IF NOT EXISTS min_room_level integer NOT NULL DEFAULT 1,
            ADD COLUMN IF NOT EXISTS price_coins bigint NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS duration_days integer,
            ADD COLUMN IF NOT EXISTS is_free_room_reward boolean NOT NULL DEFAULT true,
            ADD COLUMN IF NOT EXISTS is_branded boolean NOT NULL DEFAULT false,
            ADD COLUMN IF NOT EXISTS is_animated boolean NOT NULL DEFAULT false,
            ADD COLUMN IF NOT EXISTS published boolean NOT NULL DEFAULT true,
            ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;
        `);
      }

      if (!status.vipLevelConfigsHasMasterCols) {
        await adminPool.query(`
          ALTER TABLE IF EXISTS public.vip_level_configs
            ADD COLUMN IF NOT EXISTS room_chat_bubble_style text NOT NULL DEFAULT 'default',
            ADD COLUMN IF NOT EXISTS room_chat_bubble_url text,
            ADD COLUMN IF NOT EXISTS private_chat_bubble_style text NOT NULL DEFAULT 'default',
            ADD COLUMN IF NOT EXISTS private_chat_bubble_url text,
            ADD COLUMN IF NOT EXISTS room_entry_effect_id text,
            ADD COLUMN IF NOT EXISTS feature_unlocks jsonb NOT NULL DEFAULT '[]'::jsonb;
        `);
      }

      if (!status.roomLevelConfigsExists) {
        await adminPool.query(`
          CREATE TABLE IF NOT EXISTS public.room_level_configs (
            level integer PRIMARY KEY,
            title text NOT NULL DEFAULT '',
            required_exp bigint NOT NULL DEFAULT 0,
            seat_slots integer NOT NULL DEFAULT 10,
            admin_slots integer NOT NULL DEFAULT 2,
            bg_unlock_count integer NOT NULL DEFAULT 2,
            co_owner_slots integer NOT NULL DEFAULT 0,
            tier integer NOT NULL DEFAULT 1,
            level_up_animation_url text,
            unlock_summary text NOT NULL DEFAULT '',
            enabled boolean NOT NULL DEFAULT true,
            updated_by_uid text,
            updated_at timestamptz NOT NULL DEFAULT now()
          );
        `);
      }

      if (!status.animatedSeatStylesExists) {
        await adminPool.query(`
          CREATE TABLE IF NOT EXISTS public.animated_seat_styles (
            id text PRIMARY KEY,
            name text NOT NULL,
            description text NOT NULL DEFAULT '',
            animation_url text NOT NULL,
            thumbnail_url text,
            accent_color text NOT NULL DEFAULT '#F59E0B',
            min_room_level integer NOT NULL DEFAULT 20,
            vip_only_level integer NOT NULL DEFAULT 0,
            published boolean NOT NULL DEFAULT true,
            active boolean NOT NULL DEFAULT true,
            sort_order integer NOT NULL DEFAULT 0,
            created_by_uid text,
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now()
          );
        `);
      }

      if (!status.vipUpgradeBroadcastsExists) {
        await adminPool.query(`
          CREATE TABLE IF NOT EXISTS public.vip_upgrade_broadcasts (
            id serial PRIMARY KEY,
            event_key text NOT NULL UNIQUE,
            user_uid text NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
            from_level integer NOT NULL,
            to_level integer NOT NULL,
            created_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS vip_upgrade_broadcasts_user_idx ON public.vip_upgrade_broadcasts(user_uid, created_at);
        `);
      }

      if (!status.ogPacketRainSessionsExists) {
        await adminPool.query(`
          CREATE TABLE IF NOT EXISTS public.og_packet_rain_sessions (
            id serial PRIMARY KEY,
            packet_id text NOT NULL REFERENCES public.og_packet_events(id) ON DELETE CASCADE,
            user_uid text NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
            packets_grabbed integer NOT NULL DEFAULT 0,
            total_coins_earned bigint NOT NULL DEFAULT 0,
            finalized boolean NOT NULL DEFAULT false,
            joined_at timestamptz NOT NULL DEFAULT now(),
            last_grab_at timestamptz
          );
          CREATE UNIQUE INDEX IF NOT EXISTS og_packet_rain_sessions_pkt_user_uidx ON public.og_packet_rain_sessions(packet_id, user_uid);
        `);
      }

      if (!status.ogPacketRainGrabsExists) {
        await adminPool.query(`
          CREATE TABLE IF NOT EXISTS public.og_packet_rain_grabs (
            id serial PRIMARY KEY,
            packet_id text NOT NULL REFERENCES public.og_packet_events(id) ON DELETE CASCADE,
            session_id integer NOT NULL,
            user_uid text NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
            coins_awarded bigint NOT NULL,
            created_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS og_packet_rain_grabs_pkt_idx ON public.og_packet_rain_grabs(packet_id, created_at);
        `);
      }

      const appRole = (process.env.SQL_USER || '').replace(/[^a-zA-Z0-9_]/g, '');
      const adminRole = (process.env.SQL_ADMIN_USER || '').replace(/[^a-zA-Z0-9_]/g, '');
      if (appRole && appRole !== adminRole) {
        await adminPool.query(`GRANT USAGE ON SCHEMA public TO "${appRole}";`).catch(() => {});
        await adminPool
          .query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO "${appRole}";`)
          .catch(() => {});
        await adminPool
          .query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO "${appRole}";`)
          .catch(() => {});
        if (adminRole) {
          await adminPool
            .query(
              `ALTER DEFAULT PRIVILEGES FOR ROLE "${adminRole}" IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO "${appRole}";`
            )
            .catch(() => {});
          await adminPool
            .query(
              `ALTER DEFAULT PRIVILEGES FOR ROLE "${adminRole}" IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO "${appRole}";`
            )
            .catch(() => {});
        }
      }
    } finally {
      await adminPool.end().catch(() => {});
    }
  })().catch((err) => {
    schemaReadyPromise = null;
    throw err;
  });
  return schemaReadyPromise;
}

export interface VipDecayConfig {
  enabled: boolean;
  graceDays: number;
  mode: 'fixed' | 'percent';
  dailyAmount: number;
  dailyPercent: number;
}

export interface CpPartnerSummary {
  partnerUid: string;
  partnerName: string;
  partnerAvatarId: string;
  partnerPhotoUrl?: string | null;
  ringNumber: number;
  ringName: string;
  since: string;
  cpCharm: number;
  cpLevel: number;
}

export type BanType = 'complete' | 'mic' | 'seat' | 'chat';

export interface ActiveBanView {
  id: number;
  banType: BanType;
  durationDays: number | null;
  expiresAt: string | null;
  reason: string;
  createdAt: string;
}

export interface RelationshipTagSummary {
  id: string;
  tagType: RelationshipTagKey;
  partnerUid: string;
  partnerName: string;
  partnerPhotoUrl?: string | null;
  status: string;
  isIncoming: boolean;
  charmScore: number;
  level: number;
  tokenItemId?: string | null;
  tokenCoinValue?: number | null;
  expiresAt?: string | null;
  startedAt: string;
}

export type CustomTitleId =
  | 'weekly_star'
  | 'influencer'
  | 'hoster'
  | 'creater'
  | 'top_gifter'
  | 'richie_rich'
  | 'vip_legend'
  | 'cp_master'
  | 'pk_king'
  | 'rank_toper';

export type CustomTitleDuration = '1d' | '3d' | '7d' | '15d' | '30d' | 'permanent';

export interface UserCustomTitle {
  id: CustomTitleId;
  titleId: CustomTitleId;
  label: string;
  imageUrl: string;
  expiresAt: string | null;
  assignedBy?: string | null;
  assignedAt?: string | null;
  active?: boolean;
}

export const CUSTOM_TITLE_META: Record<string, { label: string; imageUrl: string }> = Object.fromEntries(
  CUSTOM_TITLE_DEFS.map((t) => [t.id, { label: t.label, imageUrl: t.imageUrl }])
);

export const ALLOWED_CUSTOM_TITLE_IDS = new Set<string>(Object.keys(CUSTOM_TITLE_META));

export function normalizeCustomTitleId(rawId?: string | null): CustomTitleId | null {
  if (!rawId) return null;
  const cleaned = String(rawId).trim().toLowerCase();
  const mapped = (LEGACY_CUSTOM_TITLE_ALIASES[cleaned] || cleaned) as CustomTitleId;
  return ALLOWED_CUSTOM_TITLE_IDS.has(mapped) ? mapped : null;
}

export function resolveUserCustomTitle(row?: {
  customTitleId?: string | null;
  customTitleExpiresAt?: Date | string | null;
  customTitleAssignedBy?: string | null;
  customTitleAssignedAt?: Date | string | null;
} | null): UserCustomTitle | null {
  if (!row?.customTitleId) return null;
  const cleanId = normalizeCustomTitleId(row.customTitleId);
  if (!cleanId) return null;
  const expDate = row.customTitleExpiresAt ? new Date(row.customTitleExpiresAt) : null;
  if (expDate && !Number.isNaN(expDate.getTime()) && expDate.getTime() <= Date.now()) {
    return null;
  }
  const assignedDate = row.customTitleAssignedAt ? new Date(row.customTitleAssignedAt) : null;
  const meta = CUSTOM_TITLE_META[cleanId];
  if (!meta) return null;
  return {
    id: cleanId,
    titleId: cleanId,
    label: meta.label,
    imageUrl: meta.imageUrl,
    expiresAt: expDate && !Number.isNaN(expDate.getTime()) ? expDate.toISOString() : null,
    assignedBy: row.customTitleAssignedBy ?? null,
    assignedAt:
      assignedDate && !Number.isNaN(assignedDate.getTime()) ? assignedDate.toISOString() : null,
    active: true,
  };
}

export interface FullUserView {
  uid: string;
  zayroId: string;
  publicId: string;
  email: string | null;
  phone: string | null;
  provider: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  role: AccountRole;
  isOfficialAdmin?: boolean;
  accountStatus: 'active' | 'suspended' | 'banned';
  banReason?: string | null;
  activeBans?: ActiveBanView[];
  referredByUid?: string | null;
  customTitle?: UserCustomTitle | null;
  customTitles?: UserCustomTitle[];
  name: string;
  handle: string;
  photoUrl: string | null;
  coverUrl: string | null;
  bio: string;
  gender: 'Male' | 'Female' | 'Other';
  age: number;
  country: string;
  ornament: 'crown' | 'lotus' | 'halo' | 'visor' | 'crescent' | 'flame';
  themeMode: 'dark' | 'light';
  themeExplicit?: boolean;
  equippedEmoteId: string | null;
  equippedFrameId: string | null;
  equippedRingId: string | null;
  equippedEntryId: string | null;
  equippedRoomBubbleId: string | null;
  equippedPrivateBubbleId: string | null;
  equippedRoomBgId: string | null;
  equippedProfileAnimationId: string | null;
  equippedProfileAnimationUrl: string | null;
  customFrameUrl?: string | null;
  customFrameName?: string | null;
  customFrameRedeemedAt?: string | null;
  customOgPacketCoverUrl?: string | null;
  customRainPacketUrl?: string | null;
  customVipTitle?: { text: string; color: string; style: string } | null;
  newbieFrameGrantedAt?: string | null;
  showJoinedRooms: boolean;
  hideLastSeen: boolean;
  hideGuardList: boolean;
  hideServerGiftNotifications: boolean;
  profileCompleted: boolean;
  userLevel: number;
  userXp: number;
  tags: string[];
  coins: number;
  walletFrozen: boolean;
  charmPoints: number;
  charmLevel: number;
  giftsReceived: number;
  dailyContribution: number;
  weeklyContribution: number;
  totalContribution: number;
  vipLevel: number; // 0..18 (0 when inactive/expired)
  vipEarnedLevel: number; // progression level from current vipGrowth
  vipStatus: 'Not Active' | 'Active';
  vipStatusRaw: 'inactive' | 'active' | 'expired';
  vipGrowth: number;
  vipPlanLabel: string | null;
  vipExpiresAt: string | null;
  vipGraceEndsAt: string | null;
  vipNextDecayAt: string | null;
  vipInGracePeriod: boolean;
  vipGraceDays: number;
  vipCustomBenefits: string[];
  vipBenefits: string[];
  cpPartner: CpPartnerSummary | null;
  relationshipTags: RelationshipTagSummary[];
  createdAt: string;
  lastLoginAt: string;
  lastSeenAt: string;
}

const CHARM_LEVEL_THRESHOLDS = [
  1, 5_000, 13_000, 40_000, 100_000, 150_000, 300_000, 500_000, 1_200_000, 3_000_000,
  5_000_000, 8_000_000, 12_000_000, 18_000_000, 25_000_000, 35_000_000, 50_000_000,
  70_000_000, 95_000_000, 125_000_000, 160_000_000,
  205_000_000, 260_000_000, 325_000_000, 400_000_000, 500_000_000, 620_000_000,
  760_000_000, 920_000_000, 1_100_000_000,
];

export function computeCharmLevelFromPoints(charmPoints: number): number {
  const safePoints = Math.max(0, Number(charmPoints || 0));
  if (safePoints <= 0) return 0;
  let lvl = 1;
  for (let i = 0; i < CHARM_LEVEL_THRESHOLDS.length; i++) {
    if (safePoints >= CHARM_LEVEL_THRESHOLDS[i]) lvl = i + 1;
  }
  return Math.min(30, lvl);
}

const CP_CHARM_LEVEL_MINS = [
  0, 12_000, 42_000, 102_000, 182_000, 292_000, 442_000, 642_000, 900_000, 1_250_000,
];

export function computeCpLevelFromCharm(cpCharm: number): number {
  let lvl = 1;
  for (let i = 0; i < CP_CHARM_LEVEL_MINS.length; i++) {
    if (cpCharm >= CP_CHARM_LEVEL_MINS[i]) lvl = i + 1;
  }
  return lvl;
}

export const RELATIONSHIP_TAG_THRESHOLDS = [
  0, 15_000, 40_000, 100_000, 200_000, 350_000, 600_000, 800_000, 1_000_000, 1_200_000,
];

export const ALLOWED_RELATIONSHIP_TAGS = [
  'bro',
  'bestie',
  'sister',
  'soulmate',
  'lover',
  'confident',
  'cp_partner',
] as const;

export type RelationshipTagKey = (typeof ALLOWED_RELATIONSHIP_TAGS)[number];

export function normalizeRelationshipTagKey(raw: string): RelationshipTagKey {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === 'cp_partner') return 'lover';
  if (clean === 'guardian') return 'confident';
  if (
    clean === 'bro' ||
    clean === 'bestie' ||
    clean === 'sister' ||
    clean === 'soulmate' ||
    clean === 'lover' ||
    clean === 'confident'
  ) {
    return clean;
  }
  return 'bro';
}

export function formatRelationshipTagDisplayLabel(raw: string): string {
  const key = normalizeRelationshipTagKey(raw);
  if (key === 'confident') return 'Guardian';
  if (key === 'bro') return 'Bro';
  if (key === 'bestie') return 'Bestie';
  if (key === 'sister') return 'Sister';
  if (key === 'soulmate') return 'Soulmate';
  if (key === 'lover') return 'Lover';
  return 'Bro';
}

export function computeRelationshipTagLevel(charm: number): number {
  let lvl = 1;
  for (let i = 0; i < RELATIONSHIP_TAG_THRESHOLDS.length; i++) {
    if (charm >= RELATIONSHIP_TAG_THRESHOLDS[i]) lvl = i + 1;
  }
  return Math.min(10, Math.max(1, lvl));
}

const SUPER_ADMIN_EMAILS = new Set(
  (process.env.SUPER_ADMIN_EMAIL || 'weplayuser2024@gmail.com')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
);

let publicIdMigrationPromise: Promise<void> | null = null;

export function sanitizeUserForClient(user: FullUserView): FullUserView {
  return {
    ...user,
    uid: user.publicId,
    zayroId: user.publicId,
    publicId: user.publicId,
    isOfficialAdmin: isSuperAdminRole(user.role),
  };
}

export async function resolveUserByUidOrPublicId(
  identifier: string,
  executor: any = db
): Promise<{ uid: string; publicId: string; role: string; accountStatus: string } | null> {
  const raw = String(identifier || '').trim();
  if (!raw) return null;
  const cleanedNumeric = raw.startsWith('#') ? raw.slice(1).trim() : raw;
  const [row] = await executor
    .select({
      uid: users.uid,
      publicId: users.publicId,
      role: users.role,
      accountStatus: users.accountStatus,
    })
    .from(users)
    .where(
      or(
        eq(users.uid, raw),
        eq(users.publicId, raw),
        eq(users.publicId, cleanedNumeric),
        eq(users.publicId, raw.toUpperCase())
      )
    );
  return row || null;
}

export async function mapUidsToPublicIds(uids: string[]): Promise<Record<string, string>> {
  const unique = Array.from(new Set(uids.map((u) => String(u || '').trim()).filter(Boolean)));
  if (unique.length === 0) return {};
  const rows = await db
    .select({ uid: users.uid, publicId: users.publicId })
    .from(users)
    .where(inArray(users.uid, unique));
  const out: Record<string, string> = {};
  for (const r of rows) {
    out[r.uid] = r.publicId;
  }
  return out;
}

const PUBLIC_ID_COUNTER_KEY = 'public_id_counter';

async function getMaxNumericPublicId(tx: any): Promise<number> {
  const maxUserRow = await tx.execute(
    sql`SELECT COALESCE(MAX(CAST(public_id AS BIGINT)), 100000) AS max_id FROM users WHERE public_id ~ '^[0-9]+$'`
  );
  const maxResRow = await tx.execute(
    sql`SELECT COALESCE(MAX(CAST(public_id AS BIGINT)), 100000) AS max_id FROM reserved_public_ids WHERE public_id ~ '^[0-9]+$'`
  );
  const [counterRow] = await tx
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, PUBLIC_ID_COUNTER_KEY))
    .for('update');

  const maxUser = Number((maxUserRow as any)?.rows?.[0]?.max_id ?? 100000);
  const maxRes = Number((maxResRow as any)?.rows?.[0]?.max_id ?? 100000);
  const lastAssigned = Number((counterRow?.value as { lastAssigned?: number } | undefined)?.lastAssigned ?? 100000);
  return Math.max(100000, maxUser, maxRes, lastAssigned);
}

async function allocateNextNumericPublicId(tx: any, userUid: string): Promise<string> {
  // New non-admin users receive a unique random 7-digit numeric ID (1000000 - 9999999),
  // preserving 100001 (Super Admin) and all existing 6-digit accounts.
  // Uniqueness is enforced atomically by the primary key on reserved_public_ids and unique constraint on users.public_id,
  // avoiding global blocking advisory locks that can cause statement timeouts under concurrent auth.
  for (let i = 0; i < 120; i++) {
    const candidateNum = crypto.randomInt(1_000_000, 10_000_000);
    const nextId = String(candidateNum);
    if (nextId === '100001') continue;

    const existingUser = await tx
      .select({ uid: users.uid })
      .from(users)
      .where(eq(users.publicId, nextId))
      .limit(1);
    if (existingUser.length > 0) continue;

    const claimed = await tx
      .insert(reservedPublicIds)
      .values({ publicId: nextId, userUid })
      .onConflictDoNothing()
      .returning({ publicId: reservedPublicIds.publicId });

    if (claimed.length > 0) {
      await tx
        .delete(reservedPublicIds)
        .where(and(eq(reservedPublicIds.userUid, userUid), ne(reservedPublicIds.publicId, nextId)));
      return nextId;
    }
  }
  throw new Error('Unable to allocate unique 7-digit numeric public ID.');
}

export async function ensureNumericPublicIdsMigrated(): Promise<void> {
  if (publicIdMigrationPromise) return publicIdMigrationPromise;

  publicIdMigrationPromise = (async () => {
    await ensureDatabaseSchemaReady();
    await ensureSeedData();

    // Fast lock-free check: skip the migration transaction entirely when no legacy or unreserved IDs remain
    const [legacyCheck, unreservedCheck] = await Promise.all([
      db
        .select({ uid: users.uid })
        .from(users)
        .where(sql`${users.publicId} !~ '^[0-9]{6,}$'`)
        .limit(1),
      db.execute(
        sql`SELECT 1 FROM users u LEFT JOIN reserved_public_ids r ON r.public_id = u.public_id WHERE u.public_id ~ '^[0-9]{6,}$' AND r.public_id IS NULL LIMIT 1`
      ),
    ]);

    const hasLegacy = legacyCheck.length > 0;
    const hasUnreserved = Array.isArray((unreservedCheck as any)?.rows)
      ? (unreservedCheck as any).rows.length > 0
      : false;

    if (hasLegacy || hasUnreserved) {
      await db.transaction(async (tx) => {
        // Non-blocking advisory lock so concurrent startups/auth requests never stall until statement_timeout
        const lockRes = await tx.execute(sql`SELECT pg_try_advisory_xact_lock(9021001) AS locked`);
        const locked = Boolean((lockRes as any)?.rows?.[0]?.locked);
        if (!locked) return;

        // Preserve existing clean numeric public IDs, and migrate only legacy ZAY-/non-numeric IDs
        if (hasLegacy) {
          const legacyUsers = await tx
            .select({ uid: users.uid, publicId: users.publicId })
            .from(users)
            .where(sql`${users.publicId} !~ '^[0-9]{6,}$'`)
            .orderBy(asc(users.createdAt), asc(users.uid));

          for (const u of legacyUsers) {
            const nextId = await allocateNextNumericPublicId(tx, u.uid);
            await tx
              .update(users)
              .set({ publicId: nextId, updatedAt: new Date() })
              .where(eq(users.uid, u.uid));

            const [prof] = await tx
              .select({ handle: profiles.handle })
              .from(profiles)
              .where(eq(profiles.userUid, u.uid));
            if (prof?.handle && u.publicId) {
              const oldSuffix = u.publicId.replace(/^ZAY-/i, '').toLowerCase();
              if (oldSuffix && prof.handle.endsWith(`.${oldSuffix}`)) {
                const nextHandle = `${prof.handle.slice(0, -oldSuffix.length)}${nextId}`;
                await tx.update(profiles).set({ handle: nextHandle }).where(eq(profiles.userUid, u.uid));
              }
            }
          }
        }

        // Bulk-sync every valid numeric user into reserved_public_ids in a single fast query (no N+1 loop)
        await tx.execute(
          sql`INSERT INTO reserved_public_ids (public_id, user_uid) SELECT public_id, uid FROM users WHERE public_id ~ '^[0-9]{6,}$' ON CONFLICT (public_id) DO NOTHING`
        );

        // Ensure counter is synced at least to current max existing numeric ID
        const currentMax = await getMaxNumericPublicId(tx);
        await tx
          .insert(platformSettings)
          .values({
            key: PUBLIC_ID_COUNTER_KEY,
            value: { lastAssigned: currentMax },
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: platformSettings.key,
            set: { value: { lastAssigned: currentMax }, updatedAt: new Date() },
          });
      });
    }

    await ensureVoiceRoomsHaveOwners();
  })().catch((err) => {
    publicIdMigrationPromise = null;
    throw err;
  });

  return publicIdMigrationPromise;
}

export const DEFAULT_ROOM_CLOSED_REASON =
  'This room has been closed because the Owner and Admin are no longer present.';

export const LEGACY_ROOM_BG_MAP: Record<string, string> = {
  'bg-velocity-royal': 'bg-lv1-midnight-black',
  'bg-velocity-neon': 'bg-lv6-og-royal-gold',
  'bg-velocity-gold': 'bg-lv8-champagne-mist',
  'bg-velocity-cyber': 'bg-lv10-og-midnight-palace',
  'bg-velocity-celestial': 'bg-lv14-og-silver-edition',
};

export function normalizeRoomBgIdRepo(bgThemeId?: string | null): string {
  const raw = String(bgThemeId || '').trim();
  if (!raw) return 'bg-lv1-midnight-black';
  return LEGACY_ROOM_BG_MAP[raw] || raw;
}

export function getRoomLevelConfigFallback(roomLevel: number) {
  const lvl = Math.max(1, Math.min(30, Math.floor(Number(roomLevel || 1))));
  return ROOM_LEVEL_CONFIGS_SEED[lvl - 1] || ROOM_LEVEL_CONFIGS_SEED[0];
}

export function getMaxRoomAdminSlots(roomLevel: number): number {
  return getRoomLevelConfigFallback(roomLevel).adminSlots;
}

export function getMaxCoOwnersForRoomLevel(roomLevel: number): number {
  return getRoomLevelConfigFallback(roomLevel).coOwnerSlots;
}

export function getEffectiveRoomSeatCapacity(room: {
  isOfficial?: boolean | null;
  roomLevel?: number | null;
  seatCapacity?: number | null;
}): number {
  const base = Math.max(10, Number(room.seatCapacity || 10));
  const lvlSeats = getRoomLevelConfigFallback(Number(room.roomLevel || 1)).seatSlots;
  if (!room.isOfficial && lvlSeats >= 15) {
    return Math.max(base, 15);
  }
  return base;
}

export function getRoomCoOwnerUids(room: { roomSettings?: unknown }): string[] {
  const rs =
    room?.roomSettings && typeof room.roomSettings === 'object'
      ? (room.roomSettings as Record<string, unknown>)
      : {};
  return Array.isArray(rs.coOwnerUids) ? rs.coOwnerUids.map(String).filter(Boolean) : [];
}

export function getRoomPermanentMemberUids(room: { roomSettings?: unknown }): string[] {
  const rs =
    room?.roomSettings && typeof room.roomSettings === 'object'
      ? (room.roomSettings as Record<string, unknown>)
      : {};
  return Array.isArray(rs.memberUids) ? rs.memberUids.map(String).filter(Boolean) : [];
}

let lastRoomOwnerCheckAt = 0;
let roomOwnerCheckInFlight: Promise<void> | null = null;

export async function ensureVoiceRoomsHaveOwners(force = false): Promise<void> {
  const now = Date.now();
  if (!force && now - lastRoomOwnerCheckAt < 30_000) return;
  if (roomOwnerCheckInFlight) return roomOwnerCheckInFlight;

  roomOwnerCheckInFlight = (async () => {
    const unownedRooms = await db
      .select({ id: voiceRooms.id })
      .from(voiceRooms)
      .where(or(eq(voiceRooms.ownerUid, 'system-official'), eq(voiceRooms.ownerUid, '')));
    if (unownedRooms.length > 0) {
      const [superAdmin] = await db
        .select({ uid: users.uid })
        .from(users)
        .where(and(eq(users.role, 'super_admin'), eq(users.accountStatus, 'active')))
        .orderBy(asc(users.createdAt))
        .limit(1);

      if (superAdmin) {
        await db
          .update(voiceRooms)
          .set({ ownerUid: superAdmin.uid, updatedAt: new Date() })
          .where(or(eq(voiceRooms.ownerUid, 'system-official'), eq(voiceRooms.ownerUid, '')));
      }
    }
    lastRoomOwnerCheckAt = Date.now();
  })().finally(() => {
    roomOwnerCheckInFlight = null;
  });

  return roomOwnerCheckInFlight;
}

export function serializeVoiceRoomForClient(
  room: typeof voiceRooms.$inferSelect,
  uidMap: Record<string, string>,
  onlineCount = 0
) {
  const lockedSeats = Array.isArray(room.lockedSeats)
    ? room.lockedSeats.map(Number).filter((n) => Number.isInteger(n) && n > 0)
    : [];
  const rawSettings =
    room.roomSettings && typeof room.roomSettings === 'object'
      ? ({ ...(room.roomSettings as Record<string, unknown>) } as Record<string, unknown>)
      : {};
  if (rawSettings.roomMode === 'Action' || rawSettings.roomMode === 'Bidding') {
    rawSettings.roomMode = 'Normal';
  }
  if ('actionRoom' in rawSettings) {
    delete rawSettings.actionRoom;
  }
  const rawCoOwners = Array.isArray(rawSettings.coOwnerUids)
    ? rawSettings.coOwnerUids.map(String).filter(Boolean)
    : [];
  const rawMembers = Array.isArray(rawSettings.memberUids)
    ? rawSettings.memberUids.map(String).filter(Boolean)
    : [];
  const publicCoOwnerUids = rawCoOwners.map((u) => uidMap[u] || u);
  const publicMemberUids = rawMembers.map((u) => uidMap[u] || u);
  rawSettings.coOwnerUids = publicCoOwnerUids;
  rawSettings.memberUids = publicMemberUids;

  const mutedSeats = Array.isArray(rawSettings.mutedSeats)
    ? Array.from(new Set(rawSettings.mutedSeats.map(Number).filter((n) => Number.isInteger(n) && n > 0))).sort(
        (a, b) => a - b
      )
    : [];
  rawSettings.mutedSeats = mutedSeats;

  const effectiveSeatCapacity = getEffectiveRoomSeatCapacity(room);
  const lvlCfg = getRoomLevelConfigFallback(room.roomLevel);
  const { passcodeHash: _secretHash, ...safeRoom } = room;
  return {
    ...safeRoom,
    roomXp: Number(room.roomXp ?? 0),
    bgThemeId: normalizeRoomBgIdRepo(room.bgThemeId),
    animatedSeatId: room.animatedSeatId || null,
    customRoomIdUpdatedAt: room.customRoomIdUpdatedAt ? room.customRoomIdUpdatedAt.toISOString() : null,
    seatCapacity: effectiveSeatCapacity,
    activeSpeakerSlots: Math.max(15, Number(room.activeSpeakerSlots || 15), effectiveSeatCapacity),
    dpUrl: room.dpUrl || null,
    hasPasscode: Boolean(room.isLocked && _secretHash),
    ownerUid: room.ownerUid === 'system-official' ? 'system-official' : (uidMap[room.ownerUid] || room.ownerUid),
    coOwnerUids: publicCoOwnerUids,
    maxCoOwners: lvlCfg.coOwnerSlots,
    maxAdminSlots: lvlCfg.adminSlots,
    roomTier: lvlCfg.tier,
    adminUids: Array.isArray(room.adminUids) ? room.adminUids.map((u) => uidMap[u] || u) : [],
    memberUids: publicMemberUids,
    lockedSeats,
    mutedSeats,
    roomSettings: rawSettings,
    status: room.status || 'active',
    closedAt: room.closedAt ? room.closedAt.toISOString() : null,
    closedReason: room.closedReason || null,
    onlineCount,
  };
}

async function reserveUniquePublicId(tx: any, userUid: string): Promise<string> {
  return allocateNextNumericPublicId(tx, userUid);
}

let vipDecayConfigCache: { value: VipDecayConfig; expiresAt: number } | null = null;
const VIP_DECAY_CONFIG_CACHE_TTL_MS = 30_000;

export async function getVipDecayConfig(executor: any = db): Promise<VipDecayConfig> {
  if (executor === db && vipDecayConfigCache && vipDecayConfigCache.expiresAt > Date.now()) {
    return vipDecayConfigCache.value;
  }
  const [row] = await executor
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'vip_decay_config'));
  const val = (row?.value as Record<string, unknown> | undefined) || {};
  const result: VipDecayConfig = {
    enabled: val.enabled !== undefined ? Boolean(val.enabled) : DEFAULT_VIP_DECAY_CONFIG.enabled,
    graceDays: Math.max(1, Math.min(90, Math.floor(Number(val.graceDays ?? DEFAULT_VIP_DECAY_CONFIG.graceDays)))),
    mode: val.mode === 'percent' ? 'percent' : 'fixed',
    dailyAmount: Math.max(0, Math.floor(Number(val.dailyAmount ?? DEFAULT_VIP_DECAY_CONFIG.dailyAmount))),
    dailyPercent: Math.max(0, Math.min(100, Number(val.dailyPercent ?? DEFAULT_VIP_DECAY_CONFIG.dailyPercent))),
  };
  if (executor === db) {
    vipDecayConfigCache = { value: result, expiresAt: Date.now() + VIP_DECAY_CONFIG_CACHE_TTL_MS };
  }
  return result;
}

export async function updateVipDecayConfig(
  actorUid: string,
  updates: Partial<VipDecayConfig>
): Promise<VipDecayConfig> {
  const current = await getVipDecayConfig();
  const next: VipDecayConfig = {
    enabled: typeof updates.enabled === 'boolean' ? updates.enabled : current.enabled,
    graceDays:
      updates.graceDays !== undefined
        ? Math.max(1, Math.min(90, Math.floor(Number(updates.graceDays))))
        : current.graceDays,
    mode: updates.mode === 'percent' ? 'percent' : updates.mode === 'fixed' ? 'fixed' : current.mode,
    dailyAmount:
      updates.dailyAmount !== undefined
        ? Math.max(0, Math.floor(Number(updates.dailyAmount)))
        : current.dailyAmount,
    dailyPercent:
      updates.dailyPercent !== undefined
        ? Math.max(0, Math.min(100, Number(updates.dailyPercent)))
        : current.dailyPercent,
  };
  await db.transaction(async (tx) => {
    await tx
      .insert(platformSettings)
      .values({ key: 'vip_decay_config', value: next as unknown as Record<string, unknown>, updatedByUid: actorUid, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: { value: next as unknown as Record<string, unknown>, updatedByUid: actorUid, updatedAt: new Date() },
      });
    await tx.insert(auditLogs).values({
      actorUid,
      actorRole: 'super_admin',
      action: 'update_vip_decay_config',
      targetType: 'platform_settings',
      targetId: 'vip_decay_config',
      details: next as unknown as Record<string, unknown>,
    });
  });
  vipDecayConfigCache = { value: next, expiresAt: Date.now() + VIP_DECAY_CONFIG_CACHE_TTL_MS };
  return next;
}

export function computeVipStatusDetails(
  vipRow: typeof vipMemberships.$inferSelect | undefined,
  decayConfig: VipDecayConfig,
  now = new Date()
) {
  const nowMs = now.getTime();
  const graceDays = Math.max(1, Number(decayConfig.graceDays || 15));
  let vipStatusRaw: 'inactive' | 'active' | 'expired' =
    (vipRow?.vipStatus as 'inactive' | 'active' | 'expired') || 'inactive';
  if (vipStatusRaw === 'active' && vipRow?.expiresAt && vipRow.expiresAt.getTime() <= nowMs) {
    vipStatusRaw = 'expired';
  }
  const expiresMs = vipRow?.expiresAt ? vipRow.expiresAt.getTime() : null;
  const graceEndsAt = expiresMs ? new Date(expiresMs + graceDays * 86_400_000) : null;
  const inGracePeriod = Boolean(
    vipStatusRaw === 'expired' && graceEndsAt && nowMs <= graceEndsAt.getTime()
  );

  let nextDecayAt: Date | null = null;
  if (vipStatusRaw === 'expired' && decayConfig.enabled && Number(vipRow?.vipGrowth ?? 0) > 0 && graceEndsAt) {
    const anchorMs = Math.max(
      graceEndsAt.getTime(),
      vipRow?.lastDecayAt ? vipRow.lastDecayAt.getTime() : graceEndsAt.getTime()
    );
    nextDecayAt = new Date(anchorMs + 86_400_000);
  }

  return {
    vipStatusRaw,
    graceEndsAt,
    inGracePeriod,
    graceDays,
    nextDecayAt,
  };
}

export async function syncUserVipAndDecay(
  userUid: string,
  now = new Date(),
  txOverride?: any
): Promise<{ decayedTotal: number; daysApplied: number; vipStatus: string; vipGrowth: number; vipLevel: number }> {
  const run = async (tx: any) => {
    const [vipRow] = await tx
      .select()
      .from(vipMemberships)
      .where(eq(vipMemberships.userUid, userUid))
      .for('update');
    if (!vipRow) {
      return { decayedTotal: 0, daysApplied: 0, vipStatus: 'inactive', vipGrowth: 0, vipLevel: 0 };
    }

    const decayConfig = await getVipDecayConfig(tx);
    const nowMs = now.getTime();
    let status = vipRow.vipStatus as 'inactive' | 'active' | 'expired';
    let needsUpdate = false;

    if (status === 'active' && vipRow.expiresAt && vipRow.expiresAt.getTime() <= nowMs) {
      status = 'expired';
      needsUpdate = true;
    }

    let currentGrowth = Math.max(0, Number(vipRow.vipGrowth ?? 0));
    let currentLevel = Math.max(0, Math.min(MAX_VIP_LEVEL, Number(vipRow.vipLevel ?? 0)));
    let lastDecayAt = vipRow.lastDecayAt ? new Date(vipRow.lastDecayAt) : null;
    let lastDecayDateKey = vipRow.lastDecayDateKey || null;
    let decayedTotal = 0;
    let daysApplied = 0;

    if (
      status === 'expired' &&
      decayConfig.enabled &&
      vipRow.expiresAt &&
      currentGrowth > 0
    ) {
      const graceEndsMs = vipRow.expiresAt.getTime() + decayConfig.graceDays * 86_400_000;
      if (nowMs > graceEndsMs) {
        const baseMs =
          lastDecayAt && lastDecayAt.getTime() >= graceEndsMs ? lastDecayAt.getTime() : graceEndsMs;
        const elapsedDays = Math.min(365, Math.floor((nowMs - baseMs) / 86_400_000));
        for (let step = 1; step <= elapsedDays; step++) {
          if (currentGrowth <= 0) break;
          const stepDate = new Date(baseMs + step * 86_400_000);
          const dayKey = stepDate.toISOString().slice(0, 10);
          const idempotencyKey = `decay:${userUid}:${dayKey}`;

          const rawReduction =
            decayConfig.mode === 'percent'
              ? Math.max(1, Math.round((currentGrowth * decayConfig.dailyPercent) / 100))
              : Math.max(0, decayConfig.dailyAmount);
          const actualDelta = Math.min(currentGrowth, rawReduction);
          if (actualDelta <= 0) {
            lastDecayAt = stepDate;
            continue;
          }

          const nextGrowth = Math.max(0, currentGrowth - actualDelta);
          const nextProgLevel = nextGrowth > 0 ? computeVipLevelFromPoints(nextGrowth) : 1;

          const inserted = await tx
            .insert(vipPointLedger)
            .values({
              userUid,
              delta: -actualDelta,
              balanceAfter: nextGrowth,
              vipLevelAfter: nextProgLevel,
              source: 'decay',
              referenceId: dayKey,
              idempotencyKey,
              description: `Post-grace VIP point decay (-${actualDelta} pts · ${decayConfig.mode === 'percent' ? `${decayConfig.dailyPercent}%` : 'daily fixed'})`,
            })
            .onConflictDoNothing()
            .returning({ id: vipPointLedger.id });

          if (inserted.length > 0) {
            currentGrowth = nextGrowth;
            currentLevel = nextProgLevel;
            lastDecayAt = stepDate;
            lastDecayDateKey = dayKey;
            decayedTotal += actualDelta;
            daysApplied += 1;
            needsUpdate = true;
          } else {
            lastDecayAt = stepDate;
            lastDecayDateKey = dayKey;
          }
        }
      }
    }

    if (needsUpdate) {
      await tx
        .update(vipMemberships)
        .set({
          vipStatus: status,
          vipGrowth: currentGrowth,
          vipLevel: currentLevel,
          lastDecayAt,
          lastDecayDateKey,
          graceDaysApplied: decayConfig.graceDays,
          updatedAt: now,
        })
        .where(eq(vipMemberships.userUid, userUid));
    }

    return {
      decayedTotal,
      daysApplied,
      vipStatus: status,
      vipGrowth: currentGrowth,
      vipLevel: currentLevel,
    };
  };

  if (txOverride) {
    return run(txOverride);
  }
  return db.transaction(run);
}

export async function runVipDecaySweep(now = new Date()): Promise<{
  processedUsers: number;
  decayedUsers: number;
  totalPointsDecayed: number;
}> {
  await ensureSeedData();
  const candidates = await db
    .select({ userUid: vipMemberships.userUid })
    .from(vipMemberships)
    .where(
      or(
        eq(vipMemberships.vipStatus, 'active'),
        eq(vipMemberships.vipStatus, 'expired')
      )
    );
  let decayedUsers = 0;
  let totalPointsDecayed = 0;
  for (const row of candidates) {
    const res = await syncUserVipAndDecay(row.userUid, now);
    if (res.decayedTotal > 0) {
      decayedUsers += 1;
      totalPointsDecayed += res.decayedTotal;
    }
  }
  return {
    processedUsers: candidates.length,
    decayedUsers,
    totalPointsDecayed,
  };
}

export async function syncOfficialAdminExclusiveFrame(
  uid: string,
  role?: string | null,
  opts?: { autoEquipOnGrant?: boolean; executor?: any }
): Promise<{ hasFrame: boolean; autoEquipped: boolean }> {
  if (!uid) return { hasFrame: false, autoEquipped: false };
  const executor = opts?.executor ?? db;

  if (isAppAdminRole(role)) {
    const [existingInv] = await executor
      .select({
        id: userInventory.id,
        expiresAt: userInventory.expiresAt,
        category: userInventory.category,
        quantity: userInventory.quantity,
      })
      .from(userInventory)
      .where(and(eq(userInventory.userUid, uid), eq(userInventory.itemId, OFFICIAL_ADMIN_FRAME_ID)))
      .limit(1);

    const isMissing = !existingInv;
    if (
      isMissing ||
      existingInv.expiresAt !== null ||
      existingInv.category !== 'frame' ||
      Number(existingInv.quantity ?? 0) < 1
    ) {
      await executor
        .insert(userInventory)
        .values({
          userUid: uid,
          itemId: OFFICIAL_ADMIN_FRAME_ID,
          category: 'frame',
          quantity: 1,
          expiresAt: null,
          cpUsesRemaining: 0,
          cpConsumedCount: 0,
        })
        .onConflictDoUpdate({
          target: [userInventory.userUid, userInventory.itemId],
          set: {
            category: 'frame',
            quantity: 1,
            expiresAt: null,
          },
        });
    }

    let autoEquipped = false;
    if (opts?.autoEquipOnGrant) {
      await executor
        .update(profiles)
        .set({ equippedFrameId: OFFICIAL_ADMIN_FRAME_ID, updatedAt: new Date() })
        .where(eq(profiles.userUid, uid));
      autoEquipped = true;
    } else if (isMissing) {
      const [prof] = await executor
        .select({ equippedFrameId: profiles.equippedFrameId })
        .from(profiles)
        .where(eq(profiles.userUid, uid))
        .limit(1);
      if (prof && !prof.equippedFrameId) {
        await executor
          .update(profiles)
          .set({ equippedFrameId: OFFICIAL_ADMIN_FRAME_ID, updatedAt: new Date() })
          .where(eq(profiles.userUid, uid));
        autoEquipped = true;
      }
    }

    return { hasFrame: true, autoEquipped };
  }

  await executor
    .delete(userInventory)
    .where(and(eq(userInventory.userUid, uid), eq(userInventory.itemId, OFFICIAL_ADMIN_FRAME_ID)));
  await executor
    .update(profiles)
    .set({ equippedFrameId: null, updatedAt: new Date() })
    .where(and(eq(profiles.userUid, uid), eq(profiles.equippedFrameId, OFFICIAL_ADMIN_FRAME_ID)));
  return { hasFrame: false, autoEquipped: false };
}

async function getValidEquippedFrameId(
  uid: string,
  equippedFrameId: string | null | undefined,
  executor: any = db,
  userRole?: string | null
): Promise<string | null> {
  if (!equippedFrameId) return null;
  if (EXCLUSIVE_SYSTEM_ITEM_IDS.has(equippedFrameId)) {
    let resolvedRole = userRole;
    if (resolvedRole === undefined) {
      const [uRow] = await executor
        .select({ role: users.role })
        .from(users)
        .where(eq(users.uid, uid))
        .limit(1);
      resolvedRole = uRow?.role ?? null;
    }
    if (!isAppAdminRole(resolvedRole)) {
      return null;
    }
  }
  const now = new Date();
  const [inv] = await executor
    .select({ itemId: userInventory.itemId, expiresAt: userInventory.expiresAt })
    .from(userInventory)
    .where(and(eq(userInventory.userUid, uid), eq(userInventory.itemId, equippedFrameId)));
  if (!inv) {
    if (executor === db) {
      await db
        .update(profiles)
        .set({ equippedFrameId: null, updatedAt: now })
        .where(and(eq(profiles.userUid, uid), eq(profiles.equippedFrameId, equippedFrameId)))
        .catch(() => {});
    }
    return null;
  }
  if (inv.expiresAt && new Date(inv.expiresAt).getTime() <= now.getTime()) {
    // Automatically unequip expired frame and remove expired Newbie welcome frame from inventory
    if (executor === db) {
      await db
        .update(profiles)
        .set({ equippedFrameId: null, updatedAt: now })
        .where(and(eq(profiles.userUid, uid), eq(profiles.equippedFrameId, equippedFrameId)))
        .catch(() => {});
      await db
        .delete(userInventory)
        .where(and(eq(userInventory.userUid, uid), eq(userInventory.itemId, equippedFrameId)))
        .catch(() => {});
    }
    return null;
  }
  return inv.itemId;
}

const LAST_SEEN_THROTTLE_MS = 30_000;
const lastSeenWriteAt = new Map<string, number>();

export async function touchUserLastSeen(uid: string): Promise<void> {
  if (!uid) return;
  const nowMs = Date.now();
  const prev = lastSeenWriteAt.get(uid) ?? 0;
  if (nowMs - prev < LAST_SEEN_THROTTLE_MS) return;
  if (lastSeenWriteAt.size > 5000) {
    const oldestKey = lastSeenWriteAt.keys().next().value;
    if (oldestKey) lastSeenWriteAt.delete(oldestKey);
  }
  lastSeenWriteAt.set(uid, nowMs);
  await db
    .update(users)
    .set({ lastSeenAt: new Date(nowMs) })
    .where(eq(users.uid, uid))
    .catch(() => {});
}

const USER_VIEW_CACHE_TTL_MS = 15_000;
const VIP_DECAY_CHECK_TTL_MS = 5 * 60 * 1000;
const userViewCache = new Map<string, { value: FullUserView; expiresAt: number }>();
const userViewInFlight = new Map<string, Promise<FullUserView | null>>();
const lastVipDecaySyncAt = new Map<string, number>();

export function invalidateUserViewCache(uid?: string): void {
  if (!uid) {
    userViewCache.clear();
    return;
  }
  userViewCache.delete(uid);
}

export interface WalletRecordView {
  userUid: string;
  coins: number;
  totalPurchasedCoins: number;
  totalSpentCoins: number;
  totalReceivedCoins: number;
  isFrozen: boolean;
  updatedAt: string;
}

/**
 * Safely ensures a wallet row exists for `uid` without EVER resetting or modifying existing coin balances.
 */
export async function ensureUserWalletExists(uid: string, executor: any = db): Promise<void> {
  if (!uid) return;
  await executor
    .insert(wallets)
    .values({
      userUid: uid,
      coins: 0,
      totalPurchasedCoins: 0,
      totalSpentCoins: 0,
      totalReceivedCoins: 0,
      isFrozen: false,
      updatedAt: new Date(),
    })
    .onConflictDoNothing();
}

export async function getWalletByUserUid(uid: string): Promise<WalletRecordView | null> {
  if (!uid) return null;
  await ensureUserWalletExists(uid);
  const [row] = await db
    .select({
      userUid: wallets.userUid,
      coins: wallets.coins,
      totalPurchasedCoins: wallets.totalPurchasedCoins,
      totalSpentCoins: wallets.totalSpentCoins,
      totalReceivedCoins: wallets.totalReceivedCoins,
      isFrozen: wallets.isFrozen,
      updatedAt: wallets.updatedAt,
    })
    .from(wallets)
    .where(eq(wallets.userUid, uid));
  if (!row) return null;
  return {
    userUid: row.userUid,
    coins: Number(row.coins ?? 0),
    totalPurchasedCoins: Number(row.totalPurchasedCoins ?? 0),
    totalSpentCoins: Number(row.totalSpentCoins ?? 0),
    totalReceivedCoins: Number(row.totalReceivedCoins ?? 0),
    isFrozen: Boolean(row.isFrozen),
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : new Date().toISOString(),
  };
}

export async function getFullUserView(uid: string, opts?: { bypassCache?: boolean }): Promise<FullUserView | null> {
  await ensureNumericPublicIdsMigrated();
  const nowMs = Date.now();
  if (!opts?.bypassCache) {
    const cached = userViewCache.get(uid);
    if (cached && cached.expiresAt > nowMs) {
      return cached.value;
    }
    const pending = userViewInFlight.get(uid);
    if (pending) return pending;
  }

  const loadPromise = loadFullUserViewUncached(uid, nowMs).finally(() => {
    if (userViewInFlight.get(uid) === loadPromise) {
      userViewInFlight.delete(uid);
    }
  });
  if (!opts?.bypassCache) {
    userViewInFlight.set(uid, loadPromise);
  }
  return loadPromise;
}

async function loadFullUserViewUncached(uid: string, nowMs: number): Promise<FullUserView | null> {
  const [userRow] = await db.select().from(users).where(eq(users.uid, uid));
  if (!userRow) return null;

  let [
    [profileRow],
    [walletRow],
    [vipRow],
    charmAgg,
    giftAgg,
    decayConfig,
    activeCpRows,
    contributionTotals,
    exclusiveFrameInvRows,
  ] = await Promise.all([
    db.select().from(profiles).where(eq(profiles.userUid, uid)),
    db.select().from(wallets).where(eq(wallets.userUid, uid)),
    db.select().from(vipMemberships).where(eq(vipMemberships.userUid, uid)),
    db
      .select({ total: sql<number>`COALESCE(SUM(${charmRecords.delta}), 0)` })
      .from(charmRecords)
      .where(eq(charmRecords.userUid, uid)),
    db
      .select({ total: sql<number>`COALESCE(SUM(${giftTransactions.quantity}), 0)` })
      .from(giftTransactions)
      .where(eq(giftTransactions.recipientUid, uid)),
    getVipDecayConfig(),
    db
      .select()
      .from(cpRelationships)
      .where(
        and(
          eq(cpRelationships.status, 'active'),
          or(eq(cpRelationships.userAUid, uid), eq(cpRelationships.userBUid, uid))
        )
      )
      .limit(1),
    getUserContributionTotals(uid).catch(() => ({ daily: 0, weekly: 0, total: 0 })),
    db
      .select({ id: userInventory.id, expiresAt: userInventory.expiresAt, category: userInventory.category })
      .from(userInventory)
      .where(and(eq(userInventory.userUid, uid), eq(userInventory.itemId, OFFICIAL_ADMIN_FRAME_ID)))
      .limit(1),
  ]);

  const lastDecayAt = lastVipDecaySyncAt.get(uid) ?? 0;
  const needsVipSync =
    Boolean(vipRow) &&
    ((vipRow.vipStatus === 'active' && vipRow.expiresAt && vipRow.expiresAt.getTime() <= nowMs) ||
      (vipRow.vipStatus === 'expired' && Number(vipRow.vipGrowth ?? 0) > 0 && decayConfig.enabled));
  if (nowMs - lastDecayAt >= VIP_DECAY_CHECK_TTL_MS) {
    lastVipDecaySyncAt.set(uid, nowMs);
    if (lastVipDecaySyncAt.size > 3000) {
      const oldestKey = lastVipDecaySyncAt.keys().next().value;
      if (oldestKey) lastVipDecaySyncAt.delete(oldestKey);
    }
    if (needsVipSync) {
      await syncUserVipAndDecay(uid).catch((err) => {
        console.warn('[VIP] syncUserVipAndDecay skipped:', err instanceof Error ? err.message : err);
      });
      [vipRow] = await db.select().from(vipMemberships).where(eq(vipMemberships.userUid, uid));
    }
  }

  // Safe non-destructive row auto-heal: create missing satellite rows only without overwriting existing data
  if (!profileRow) {
    const fallbackName = userRow.email
      ? userRow.email.split('@')[0].slice(0, 40)
      : `Player ${userRow.publicId}`;
    await db
      .insert(profiles)
      .values({
        userUid: uid,
        displayName: fallbackName,
        handle: `@${(fallbackName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'ogplayer')}.${userRow.publicId}`,
        bio: '',
        gender: 'Male',
        age: 21,
        country: 'India',
        ornament: 'crown',
      })
      .onConflictDoNothing();
    [profileRow] = await db.select().from(profiles).where(eq(profiles.userUid, uid));
  }

  if (!walletRow) {
    await db
      .insert(wallets)
      .values({
        userUid: uid,
        coins: 0,
        totalPurchasedCoins: 0,
        totalSpentCoins: 0,
        totalReceivedCoins: 0,
      })
      .onConflictDoNothing();
    [walletRow] = await db.select().from(wallets).where(eq(wallets.userUid, uid));
  }

  if (!vipRow) {
    await db
      .insert(vipMemberships)
      .values({
        userUid: uid,
        vipLevel: 0,
        vipStatus: 'inactive',
        vipGrowth: 0,
        planLabel: null,
      })
      .onConflictDoNothing();
    [vipRow] = await db.select().from(vipMemberships).where(eq(vipMemberships.userUid, uid));
  }

  const activeBans = await getActiveUserBans(uid).catch(() => []);
  const now = new Date();
  const hasCompleteBan = activeBans.some((b) => b.banType === 'complete');
  const effectiveAccountStatus: 'active' | 'suspended' | 'banned' = hasCompleteBan
    ? 'banned'
    : ((userRow.accountStatus as 'active' | 'suspended' | 'banned') || 'active');

  const vipDetails = computeVipStatusDetails(vipRow, decayConfig, now);
  const vipEarnedLevel =
    Number(vipRow?.vipGrowth ?? 0) > 0
      ? computeVipLevelFromPoints(Number(vipRow?.vipGrowth ?? 0))
      : Number(vipRow?.vipLevel ?? 0);
  const effectiveVipLevel =
    vipDetails.vipStatusRaw === 'active'
      ? Math.max(1, Math.min(MAX_VIP_LEVEL, Number(vipRow?.vipLevel ?? 1)))
      : 0;

  const exclusiveInvRow = exclusiveFrameInvRows[0];
  if (isAppAdminRole(userRow.role)) {
    if (!exclusiveInvRow || exclusiveInvRow.expiresAt !== null || exclusiveInvRow.category !== 'frame') {
      const syncRes = await syncOfficialAdminExclusiveFrame(uid, userRow.role, {
        autoEquipOnGrant: !profileRow?.equippedFrameId,
      }).catch(() => ({ hasFrame: false, autoEquipped: false }));
      if (syncRes.autoEquipped && profileRow) {
        profileRow = { ...profileRow, equippedFrameId: OFFICIAL_ADMIN_FRAME_ID };
      }
    }
  } else if (exclusiveInvRow || profileRow?.equippedFrameId === OFFICIAL_ADMIN_FRAME_ID) {
    await syncOfficialAdminExclusiveFrame(uid, userRow.role).catch(() => {});
    if (profileRow?.equippedFrameId === OFFICIAL_ADMIN_FRAME_ID) {
      profileRow = { ...profileRow, equippedFrameId: null };
    }
  }

  const validFrameId = await getValidEquippedFrameId(uid, profileRow?.equippedFrameId, db, userRow.role);

  let cpPartner: CpPartnerSummary | null = null;
  const activeRel = activeCpRows[0];
  if (activeRel) {
    const partnerInternalUid = activeRel.userAUid === uid ? activeRel.userBUid : activeRel.userAUid;
    const [[partnerUser], [partnerProf]] = await Promise.all([
      db.select({ publicId: users.publicId }).from(users).where(eq(users.uid, partnerInternalUid)),
      db
        .select({ displayName: profiles.displayName, photoUrl: profiles.photoUrl })
        .from(profiles)
        .where(eq(profiles.userUid, partnerInternalUid)),
    ]);
    if (partnerUser) {
      const days = Math.max(
        1,
        Math.floor((now.getTime() - activeRel.startedAt.getTime()) / 86_400_000) + 1
      );
      cpPartner = {
        partnerUid: partnerUser.publicId,
        partnerName: partnerProf?.displayName || `Player ${partnerUser.publicId}`,
        partnerAvatarId: `user-${partnerUser.publicId}`,
        partnerPhotoUrl: partnerProf?.photoUrl || null,
        ringNumber: Number(activeRel.ringNumber || 1),
        ringName: activeRel.ringName || 'Couple Bond Ring',
        since: `${days} ${days === 1 ? 'day' : 'days'}`,
        cpCharm: Number(activeRel.cpCharm ?? 0),
        cpLevel: computeCpLevelFromCharm(Number(activeRel.cpCharm ?? 0)),
      };
    }
  }

  const activeTagList = await getUserRelationshipTags(uid, { activeOnly: true }).catch(() => []);

  const multiTitleRows = await db
    .select({
      titleId: userCustomTitles.titleId,
      expiresAt: userCustomTitles.expiresAt,
      assignedByUid: userCustomTitles.assignedByUid,
      createdAt: userCustomTitles.createdAt,
      name: customTitles.name,
      imageUrl: customTitles.imageUrl,
      enabled: customTitles.enabled,
      sortOrder: customTitles.sortOrder,
    })
    .from(userCustomTitles)
    .innerJoin(customTitles, eq(userCustomTitles.titleId, customTitles.id))
    .where(and(eq(userCustomTitles.userUid, uid), eq(userCustomTitles.active, true)))
    .orderBy(asc(customTitles.sortOrder), desc(userCustomTitles.createdAt))
    .catch(() => []);

  const activeMultiTitles: UserCustomTitle[] = multiTitleRows
    .filter((r) => r.enabled && (!r.expiresAt || new Date(r.expiresAt).getTime() > nowMs))
    .map((r) => ({
      id: r.titleId as CustomTitleId,
      titleId: r.titleId as CustomTitleId,
      label: r.name,
      imageUrl: r.imageUrl,
      expiresAt: r.expiresAt ? new Date(r.expiresAt).toISOString() : null,
      assignedBy: r.assignedByUid ?? null,
      assignedAt: r.createdAt ? new Date(r.createdAt).toISOString() : null,
      active: true,
    }));

  const legacyCustomTitle = resolveUserCustomTitle(userRow);
  const customTitlesList =
    activeMultiTitles.length > 0
      ? activeMultiTitles
      : legacyCustomTitle
        ? [legacyCustomTitle]
        : [];
  const customTitle = customTitlesList[0] ?? null;

  let equippedProfileAnimationId: string | null = profileRow?.equippedProfileAnimationId || null;
  let equippedProfileAnimationUrl: string | null = null;
  if (equippedProfileAnimationId) {
    const [animRow] = await db
      .select({
        videoUrl: profileAnimations.videoUrl,
        active: profileAnimations.active,
        expiresAt: userProfileAnimations.expiresAt,
        unlockedActive: userProfileAnimations.active,
      })
      .from(userProfileAnimations)
      .innerJoin(profileAnimations, eq(userProfileAnimations.animationId, profileAnimations.id))
      .where(
        and(
          eq(userProfileAnimations.userUid, uid),
          eq(userProfileAnimations.animationId, equippedProfileAnimationId)
        )
      )
      .limit(1)
      .catch(() => []);
    const isAnimValid =
      animRow &&
      animRow.active &&
      animRow.unlockedActive &&
      (!animRow.expiresAt || new Date(animRow.expiresAt).getTime() > nowMs);
    if (isAnimValid) {
      equippedProfileAnimationUrl = animRow.videoUrl;
    } else {
      equippedProfileAnimationId = null;
    }
  }

  const userXp = Math.max(0, Number(profileRow?.userXp ?? 0));
  const userLevel = Math.max(1, Number(profileRow?.userLevel ?? computeUserLevelFromXp(userXp)));

  const view: FullUserView = {
    uid: userRow.uid,
    zayroId: userRow.publicId,
    publicId: userRow.publicId,
    email: userRow.email,
    phone: userRow.phone,
    provider: userRow.primaryProvider,
    emailVerified: userRow.emailVerified,
    phoneVerified: userRow.phoneVerified,
    role: (userRow.role as AccountRole) || 'normal_user',
    accountStatus: effectiveAccountStatus,
    banReason: userRow.banReason || activeBans.find((b) => b.banType === 'complete')?.reason || null,
    activeBans,
    referredByUid: userRow.referredByUid || null,
    customTitle,
    customTitles: customTitlesList,
    name: profileRow?.displayName || 'OG Player',
    handle: profileRow?.handle || `@${userRow.publicId.toLowerCase()}`,
    photoUrl: profileRow?.photoUrl || null,
    coverUrl: profileRow?.coverUrl || null,
    bio: profileRow?.bio || '',
    gender: (profileRow?.gender as 'Male' | 'Female' | 'Other') || 'Male',
    age: Number(profileRow?.age ?? 21),
    country: profileRow?.country || 'India',
    ornament: (profileRow?.ornament as FullUserView['ornament']) || 'crown',
    themeMode: profileRow?.themeExplicit
      ? profileRow.themeMode === 'dark'
        ? 'dark'
        : 'light'
      : 'light',
    themeExplicit: Boolean(profileRow?.themeExplicit),
    equippedEmoteId: profileRow?.equippedEmoteId || null,
    equippedFrameId: validFrameId,
    equippedRingId: profileRow?.equippedRingId || null,
    equippedEntryId: profileRow?.equippedEntryId || null,
    equippedRoomBubbleId: profileRow?.equippedRoomBubbleId || null,
    equippedPrivateBubbleId: profileRow?.equippedPrivateBubbleId || null,
    equippedRoomBgId: profileRow?.equippedRoomBgId || null,
    equippedProfileAnimationId,
    equippedProfileAnimationUrl,
    customFrameUrl: profileRow?.customFrameUrl || null,
    customFrameName: profileRow?.customFrameName || null,
    customFrameRedeemedAt: profileRow?.customFrameRedeemedAt
      ? profileRow.customFrameRedeemedAt.toISOString()
      : null,
    customOgPacketCoverUrl:
      effectiveVipLevel >= 18 || isAppAdminRole(userRow.role)
        ? profileRow?.customOgPacketCoverUrl || null
        : null,
    customRainPacketUrl:
      effectiveVipLevel >= 18 || isAppAdminRole(userRow.role)
        ? profileRow?.customRainPacketUrl || null
        : null,
    customVipTitle:
      (effectiveVipLevel >= 20 || isAppAdminRole(userRow.role)) && profileRow?.customVipTitleText
        ? {
            text: profileRow.customVipTitleText,
            color: profileRow.customVipTitleColor || '#FBBF24',
            style: profileRow.customVipTitleStyle || 'royal-gold',
          }
        : null,
    newbieFrameGrantedAt: profileRow?.newbieFrameGrantedAt
      ? profileRow.newbieFrameGrantedAt.toISOString()
      : null,
    showJoinedRooms: profileRow?.showJoinedRooms !== false,
    hideLastSeen: Boolean(profileRow?.hideLastSeen),
    hideGuardList: Boolean(profileRow?.hideGuardList),
    hideServerGiftNotifications: Boolean(profileRow?.hideServerGiftNotifications),
    profileCompleted: profileRow ? profileRow.profileCompleted !== false : false,
    userLevel,
    userXp,
    tags: Array.isArray(profileRow?.tags) ? profileRow.tags : [],
    coins: Number(walletRow?.coins ?? 0),
    walletFrozen: Boolean(walletRow?.isFrozen),
    charmPoints: Math.max(0, Number(charmAgg[0]?.total ?? 0)),
    charmLevel: computeCharmLevelFromPoints(Math.max(0, Number(charmAgg[0]?.total ?? 0))),
    giftsReceived: Number(giftAgg[0]?.total ?? 0),
    dailyContribution: Number(contributionTotals.daily ?? 0),
    weeklyContribution: Number(contributionTotals.weekly ?? 0),
    totalContribution: Number(contributionTotals.total ?? 0),
    vipLevel: effectiveVipLevel,
    vipEarnedLevel,
    vipStatus: vipDetails.vipStatusRaw === 'active' ? 'Active' : 'Not Active',
    vipStatusRaw: vipDetails.vipStatusRaw,
    vipGrowth: Number(vipRow?.vipGrowth ?? 0),
    vipPlanLabel: vipDetails.vipStatusRaw === 'active' ? vipRow?.planLabel || `VIP ${effectiveVipLevel}` : null,
    vipExpiresAt: vipRow?.expiresAt ? vipRow.expiresAt.toISOString() : null,
    vipGraceEndsAt: vipDetails.graceEndsAt ? vipDetails.graceEndsAt.toISOString() : null,
    vipNextDecayAt: vipDetails.nextDecayAt ? vipDetails.nextDecayAt.toISOString() : null,
    vipInGracePeriod: vipDetails.inGracePeriod,
    vipGraceDays: vipDetails.graceDays,
    vipCustomBenefits: Array.isArray(vipRow?.customBenefits) ? vipRow.customBenefits : [],
    vipBenefits:
      effectiveVipLevel > 0
        ? Array.from(
            new Set([
              ...(VIP_PROGRESSION_SEED.find((r) => r.level === effectiveVipLevel)?.benefits || []),
              ...(Array.isArray(vipRow?.customBenefits) ? vipRow.customBenefits : []),
            ])
          )
        : [],
    cpPartner,
    relationshipTags: activeTagList,
    createdAt: userRow.createdAt.toISOString(),
    lastLoginAt: userRow.lastLoginAt.toISOString(),
    lastSeenAt: (userRow.lastSeenAt || userRow.lastLoginAt).toISOString(),
  };

  if (userViewCache.size > 3000) {
    const oldestKey = userViewCache.keys().next().value;
    if (oldestKey) userViewCache.delete(oldestKey);
  }
  userViewCache.set(uid, { value: view, expiresAt: Date.now() + USER_VIEW_CACHE_TTL_MS });
  return view;
}

export async function findOrCreateVerifiedUser(params: {
  firebaseUid: string;
  provider: 'google' | 'phone' | 'facebook';
  providerId: string;
  email?: string | null;
  emailVerified?: boolean;
  phone?: string | null;
  phoneVerified?: boolean;
  name?: string | null;
  photoUrl?: string | null;
}): Promise<{ user: FullUserView; isNewUser: boolean }> {
  await ensureNumericPublicIdsMigrated();
  try {
    const normalizedEmail = params.email ? params.email.trim().toLowerCase() : null;
    const normalizedPhone = params.phone ? params.phone.trim() : null;
    const safeProviderId =
      (params.providerId || '').trim() ||
      (params.provider === 'facebook' ? 'facebook.com' : params.provider === 'phone' ? 'phone' : 'google.com');
    const isOwnerSuperAdmin = Boolean(
      normalizedEmail && params.emailVerified && SUPER_ADMIN_EMAILS.has(normalizedEmail)
    );

    const { userUid, isNew } = await db.transaction(async (tx) => {
      // 1. Check auth_identities by (provider, providerSubject) first so cross-project logins map cleanly
      const [identityMatch] = await tx
        .select({ userUid: authIdentities.userUid })
        .from(authIdentities)
        .where(
          and(
            eq(authIdentities.provider, safeProviderId),
            eq(authIdentities.providerSubject, params.firebaseUid)
          )
        );

      let existing: typeof users.$inferSelect | undefined;
      if (identityMatch) {
        [existing] = await tx.select().from(users).where(eq(users.uid, identityMatch.userUid));
      }

      // 2. Check by Firebase UID
      if (!existing) {
        [existing] = await tx.select().from(users).where(eq(users.uid, params.firebaseUid));
      }

      // 3. Fallback check by verified email or verified phone (never duplicate profiles across Firebase projects)
      if (!existing && normalizedEmail && params.emailVerified) {
        [existing] = await tx.select().from(users).where(eq(users.email, normalizedEmail));
      }
      if (!existing && normalizedPhone && params.phoneVerified) {
        [existing] = await tx.select().from(users).where(eq(users.phone, normalizedPhone));
      }

      if (existing) {
        const nextRole = isOwnerSuperAdmin ? 'super_admin' : existing.role;
        const now = new Date();

        // Guard unique email/phone fields so cross-project login never trips unique constraint errors
        let safeNextEmail = existing.email;
        if (!safeNextEmail && normalizedEmail) {
          const [emailConflict] = await tx
            .select({ uid: users.uid })
            .from(users)
            .where(and(eq(users.email, normalizedEmail), ne(users.uid, existing.uid)))
            .limit(1);
          if (!emailConflict) {
            safeNextEmail = normalizedEmail;
          }
        }

        let safeNextPhone = existing.phone;
        if (!safeNextPhone && normalizedPhone) {
          const [phoneConflict] = await tx
            .select({ uid: users.uid })
            .from(users)
            .where(and(eq(users.phone, normalizedPhone), ne(users.uid, existing.uid)))
            .limit(1);
          if (!phoneConflict) {
            safeNextPhone = normalizedPhone;
          }
        }

        await tx
          .update(users)
          .set({
            email: safeNextEmail,
            phone: safeNextPhone,
            emailVerified: existing.emailVerified || Boolean(params.emailVerified),
            phoneVerified: existing.phoneVerified || Boolean(params.phoneVerified),
            role: nextRole,
            lastLoginAt: now,
            lastSeenAt: now,
            updatedAt: now,
          })
          .where(eq(users.uid, existing.uid));

        await tx
          .insert(authIdentities)
          .values({
            userUid: existing.uid,
            provider: safeProviderId,
            providerSubject: params.firebaseUid,
            email: normalizedEmail,
            phone: normalizedPhone,
            verified: Boolean(params.emailVerified || params.phoneVerified),
          })
          .onConflictDoUpdate({
            target: [authIdentities.provider, authIdentities.providerSubject],
            set: {
              userUid: existing.uid,
              email: normalizedEmail,
              phone: normalizedPhone,
              verified: Boolean(params.emailVerified || params.phoneVerified),
              lastUsedAt: now,
            },
          });

        // Auto-create missing satellite rows safely without overwriting existing coins/VIP/profile
        const fallbackName =
          (params.name || '').trim().slice(0, 40) ||
          (safeNextEmail ? safeNextEmail.split('@')[0].slice(0, 40) : `Player ${existing.publicId}`);
        const handleBase = fallbackName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'ogplayer';
        await tx
          .insert(profiles)
          .values({
            userUid: existing.uid,
            displayName: fallbackName,
            handle: `@${handleBase}.${existing.publicId}`,
            photoUrl: params.photoUrl || null,
            bio: '',
            gender: 'Male',
            age: 21,
            country: 'India',
            ornament: 'crown',
          })
          .onConflictDoNothing();

        await ensureUserWalletExists(existing.uid, tx);

        await tx
          .insert(vipMemberships)
          .values({
            userUid: existing.uid,
            vipLevel: 0,
            vipStatus: 'inactive',
            vipGrowth: 0,
            planLabel: null,
          })
          .onConflictDoNothing();

        if (isOwnerSuperAdmin) {
          await tx
            .insert(adminUsers)
            .values({
              userUid: existing.uid,
              role: 'super_admin',
              assignedByUid: existing.uid,
              active: true,
            })
            .onConflictDoUpdate({
              target: adminUsers.userUid,
              set: { role: 'super_admin', active: true, updatedAt: now },
            });
        }
        await syncOfficialAdminExclusiveFrame(existing.uid, nextRole, {
          autoEquipOnGrant: false,
          executor: tx,
        });

        // Preserve profile photo if previously unset
        if (params.photoUrl) {
          await tx
            .update(profiles)
            .set({ photoUrl: sql`COALESCE(${profiles.photoUrl}, ${params.photoUrl})` })
            .where(eq(profiles.userUid, existing.uid));
        }

        return { userUid: existing.uid, isNew: false };
      }

      // 4. Create genuinely new user with strict starting defaults:
      // Coins: 0, Charm: 0, VIP: 0, VIP Status: inactive, Role: normal_user (unless owner Super Admin email)
      const publicId = await reserveUniquePublicId(tx, params.firebaseUid);
      const fallbackName = normalizedEmail
        ? normalizedEmail.split('@')[0]
        : normalizedPhone
          ? `Player ${normalizedPhone.slice(-4)}`
          : `Player ${publicId}`;
      const displayName = (params.name || '').trim().slice(0, 40) || fallbackName;
      const handleBase = displayName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'ogplayer';
      const handle = `@${handleBase}.${publicId}`;
      const startingRole: AccountRole = isOwnerSuperAdmin ? 'super_admin' : 'normal_user';

      const [insertedUser] = await tx
        .insert(users)
        .values({
          uid: params.firebaseUid,
          publicId,
          email: normalizedEmail,
          phone: normalizedPhone,
          primaryProvider: params.provider,
          emailVerified: Boolean(params.emailVerified),
          phoneVerified: Boolean(params.phoneVerified),
          role: startingRole,
          accountStatus: 'active',
        })
        .onConflictDoNothing()
        .returning({ uid: users.uid });

      // Handle concurrent registration race cleanly by re-resolving existing row
      let resolvedUid = insertedUser?.uid || '';
      let createdNow = Boolean(insertedUser?.uid);
      if (!resolvedUid) {
        const [raceUser] = await tx
          .select({ uid: users.uid })
          .from(users)
          .where(
            or(
              eq(users.uid, params.firebaseUid),
              ...(normalizedEmail ? [eq(users.email, normalizedEmail)] : []),
              ...(normalizedPhone ? [eq(users.phone, normalizedPhone)] : [])
            )
          )
          .limit(1);
        if (!raceUser) {
          throw new Error('Unable to register user record.');
        }
        resolvedUid = raceUser.uid;
        createdNow = false;
      }

      await tx
        .insert(authIdentities)
        .values({
          userUid: resolvedUid,
          provider: safeProviderId,
          providerSubject: params.firebaseUid,
          email: normalizedEmail,
          phone: normalizedPhone,
          verified: Boolean(params.emailVerified || params.phoneVerified),
        })
        .onConflictDoUpdate({
          target: [authIdentities.provider, authIdentities.providerSubject],
          set: {
            userUid: resolvedUid,
            email: normalizedEmail,
            phone: normalizedPhone,
            verified: Boolean(params.emailVerified || params.phoneVerified),
            lastUsedAt: new Date(),
          },
        });

      const newbieGrantNow = new Date();
      const newbieExpiresAt = new Date(newbieGrantNow.getTime() + 72 * 3600 * 1000);
      await tx
        .insert(profiles)
        .values({
          userUid: resolvedUid,
          displayName,
          handle,
          photoUrl: params.photoUrl || null,
          bio: '',
          gender: 'Male',
          age: 21,
          country: 'India',
          ornament: 'crown',
          equippedFrameId: createdNow && !isOwnerSuperAdmin ? NEWBIE_WELCOME_FRAME_ID : null,
          newbieFrameGrantedAt: createdNow ? newbieGrantNow : null,
          profileCompleted: false,
        })
        .onConflictDoNothing();

      // Grant one-time 3-day Newbie Welcome Frame strictly on first-ever registration
      if (createdNow) {
        await tx
          .insert(userInventory)
          .values({
            userUid: resolvedUid,
            itemId: NEWBIE_WELCOME_FRAME_ID,
            category: 'frame',
            quantity: 1,
            purchasedAt: newbieGrantNow,
            expiresAt: newbieExpiresAt,
          })
          .onConflictDoNothing();
      }

      await ensureUserWalletExists(resolvedUid, tx);

      await tx
        .insert(vipMemberships)
        .values({
          userUid: resolvedUid,
          vipLevel: 0,
          vipStatus: 'inactive',
          vipGrowth: 0,
          planLabel: null,
        })
        .onConflictDoNothing();

      if (isOwnerSuperAdmin) {
        await tx
          .insert(adminUsers)
          .values({
            userUid: resolvedUid,
            role: 'super_admin',
            assignedByUid: resolvedUid,
            active: true,
          })
          .onConflictDoUpdate({
            target: adminUsers.userUid,
            set: { role: 'super_admin', active: true, updatedAt: new Date() },
          });
        await syncOfficialAdminExclusiveFrame(resolvedUid, 'super_admin', {
          autoEquipOnGrant: true,
          executor: tx,
        });
      }

      return { userUid: resolvedUid, isNew: createdNow };
    });

    if (isOwnerSuperAdmin) {
      await ensureVoiceRoomsHaveOwners();
    }

    invalidateUserViewCache(userUid);
    const fullUser = await getFullUserView(userUid, { bypassCache: true });
    if (!fullUser) throw new Error('Failed to load created user.');
    return { user: fullUser, isNewUser: isNew };
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Unknown database error';
    console.error('[DB] findOrCreateVerifiedUser failed:', detail);
    throw new Error(`Failed to register or load verified user account: ${detail}`, { cause: err });
  }
}

export async function createDbSession(params: {
  userUid: string;
  identifier: string;
  provider: string;
  ttlMs: number;
}) {
  const sid = crypto.randomBytes(24).toString('hex');
  const now = Date.now();
  const expiresAt = now + params.ttlMs;
  const sessionRow = { sid, userUid: params.userUid, identifier: params.identifier, provider: params.provider, createdAt: now, expiresAt };
  await db.insert(userSessions).values(sessionRow);
  if (sessionCache.size > 3000) {
    const oldestKey = sessionCache.keys().next().value;
    if (oldestKey) sessionCache.delete(oldestKey);
  }
  sessionCache.set(sid, { value: sessionRow, expiresAt: Math.min(expiresAt, now + SESSION_CACHE_TTL_MS) });
  return sessionRow;
}

const SESSION_CACHE_TTL_MS = 15_000;
const sessionCache = new Map<string, { value: typeof userSessions.$inferSelect; expiresAt: number }>();

export async function getDbSession(sid: string) {
  const nowMs = Date.now();
  const cached = sessionCache.get(sid);
  if (cached && cached.expiresAt > nowMs && cached.value.expiresAt > nowMs) {
    return cached.value;
  }
  const [row] = await db.select().from(userSessions).where(eq(userSessions.sid, sid));
  if (!row) {
    sessionCache.delete(sid);
    return null;
  }
  if (sessionCache.size > 3000) {
    const oldestKey = sessionCache.keys().next().value;
    if (oldestKey) sessionCache.delete(oldestKey);
  }
  sessionCache.set(sid, {
    value: row,
    expiresAt: Math.min(row.expiresAt, nowMs + SESSION_CACHE_TTL_MS),
  });
  return row;
}

export async function deleteDbSession(sid: string) {
  sessionCache.delete(sid);
  await db.delete(userSessions).where(eq(userSessions.sid, sid));
}

export function isSafeMediaReference(raw: unknown, allowVideo = false): boolean {
  if (typeof raw !== 'string') return false;
  const val = raw.trim();
  if (!val) return false;
  if (/^\/api\/media\/[A-Za-z0-9_-]{8,64}$/.test(val)) return true;
  if (/^\/assets\/[A-Za-z0-9_\/.-]{4,256}$/.test(val) && !val.includes('..')) return true;
  if (/^https:\/\/[^\s<>"{}|\\^`[\]]{4,2048}$/i.test(val)) return true;
  if (allowVideo && /^data:video\/(mp4|webm|quicktime|ogg);base64,/i.test(val)) return true;
  return /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,/i.test(val);
}

export async function updateSafeProfile(
  uid: string,
  updates: {
    name?: string;
    bio?: string;
    gender?: 'Male' | 'Female' | 'Other';
    age?: number;
    country?: string;
    ornament?: FullUserView['ornament'];
    themeMode?: 'dark' | 'light';
    equippedEmoteId?: string | null;
    handle?: string;
    photoUrl?: string | null;
    coverUrl?: string | null;
    showJoinedRooms?: boolean;
    hideLastSeen?: boolean;
    hideServerGiftNotifications?: boolean;
    hideGuardList?: boolean;
    tags?: string[];
  }
): Promise<FullUserView> {
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (typeof updates.showJoinedRooms === 'boolean') {
    patch.showJoinedRooms = updates.showJoinedRooms;
  }
  if (typeof updates.hideLastSeen === 'boolean') {
    patch.hideLastSeen = updates.hideLastSeen;
  }
  if (typeof updates.hideServerGiftNotifications === 'boolean') {
    patch.hideServerGiftNotifications = updates.hideServerGiftNotifications;
  }
  if (typeof updates.hideGuardList === 'boolean') {
    patch.hideGuardList = updates.hideGuardList;
  }
  if (typeof updates.name === 'string' && updates.name.trim()) {
    const cleanName = updates.name.trim().slice(0, 40);
    if (isReservedSystemDisplayName(cleanName)) {
      throw new Error('This name is reserved for an official OG VELOCITY system account.');
    }
    patch.displayName = cleanName;
  }
  if (typeof updates.bio === 'string') {
    patch.bio = updates.bio.trim().slice(0, 160);
  }
  if (updates.gender) patch.gender = updates.gender;
  if (typeof updates.age === 'number' && updates.age >= 13 && updates.age <= 120) {
    patch.age = Math.floor(updates.age);
  }
  if (typeof updates.country === 'string' && updates.country.trim()) {
    patch.country = updates.country.trim().slice(0, 40);
  }
  if (updates.ornament) patch.ornament = updates.ornament;
  if (updates.themeMode === 'dark' || updates.themeMode === 'light') {
    patch.themeMode = updates.themeMode;
    patch.themeExplicit = true;
  }
  if (updates.equippedEmoteId !== undefined) {
    patch.equippedEmoteId = updates.equippedEmoteId ? String(updates.equippedEmoteId).trim().slice(0, 40) : null;
  }
  if (typeof updates.handle === 'string' && updates.handle.trim()) {
    const cleaned = updates.handle.trim().replace(/^@+/, '').slice(0, 30);
    if (cleaned) patch.handle = `@${cleaned}`;
  }
  if (updates.photoUrl !== undefined) {
    const trimmed = typeof updates.photoUrl === 'string' ? updates.photoUrl.trim() : '';
    if (!trimmed) {
      patch.photoUrl = null;
    } else if (isSafeMediaReference(trimmed) && trimmed.length <= 2_500_000) {
      patch.photoUrl = trimmed;
    }
  }
  if (updates.coverUrl !== undefined) {
    const trimmed = typeof updates.coverUrl === 'string' ? updates.coverUrl.trim() : '';
    if (!trimmed) {
      patch.coverUrl = null;
    } else if (isSafeMediaReference(trimmed) && trimmed.length <= 3_500_000) {
      patch.coverUrl = trimmed;
    }
  }
  if (Array.isArray(updates.tags)) {
    patch.tags = updates.tags.slice(0, 6).map((t) => String(t).slice(0, 24));
  }

  await db.update(profiles).set(patch).where(eq(profiles.userUid, uid));
  invalidateUserViewCache(uid);
  const full = await getFullUserView(uid, { bypassCache: true });
  if (!full) throw new Error('User not found.');
  return full;
}

export async function completeInitialProfileSetup(
  uid: string,
  payload: {
    name: string;
    gender: 'Male' | 'Female' | 'Other';
    age: number;
    photoUrl?: string | null;
  }
): Promise<FullUserView> {
  const cleanName = String(payload.name || '').trim().slice(0, 40);
  if (cleanName.length < 2) {
    throw new Error('Please enter a name or nickname with at least 2 characters.');
  }
  if (isReservedSystemDisplayName(cleanName)) {
    throw new Error('This name is reserved for an official OG VELOCITY system account.');
  }
  const cleanGender: 'Male' | 'Female' | 'Other' =
    payload.gender === 'Female' || payload.gender === 'Other' ? payload.gender : 'Male';
  if (!['Male', 'Female', 'Other'].includes(String(payload.gender))) {
    throw new Error('Please select a valid gender option.');
  }
  const numericAge = Math.floor(Number(payload.age));
  if (!Number.isFinite(numericAge) || numericAge < 13 || numericAge > 120) {
    throw new Error('You must be at least 13 years old (age 13–120) to use OG VELOCITY.');
  }

  const patch: Record<string, unknown> = {
    displayName: cleanName,
    gender: cleanGender,
    age: numericAge,
    profileCompleted: true,
    updatedAt: new Date(),
  };

  if (payload.photoUrl !== undefined) {
    const trimmed = typeof payload.photoUrl === 'string' ? payload.photoUrl.trim() : '';
    if (!trimmed) {
      patch.photoUrl = null;
    } else if (isSafeMediaReference(trimmed) && trimmed.length <= 2_500_000) {
      patch.photoUrl = trimmed;
    } else {
      throw new Error('Invalid profile picture URL or image format.');
    }
  }

  await db.update(profiles).set(patch).where(eq(profiles.userUid, uid));
  invalidateUserViewCache(uid);
  const full = await getFullUserView(uid, { bypassCache: true });
  if (!full) throw new Error('User not found.');
  return full;
}

export interface DynamicUpiConfig {
  accountName: string;
  upiId: string;
  provider: string;
  customQrDataUrl: string | null;
  note: string;
  active: boolean;
  screens: string[];
  currentVersionId: number | null;
  updatedAt: string;
}

export async function getPermanentUpiConfig(): Promise<DynamicUpiConfig> {
  await ensureSeedData();
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'upi_payment_config'));
  const val = (row?.value as Record<string, unknown>) || PERMANENT_UPI_CONFIG;
  const screensRaw = Array.isArray(val.screens)
    ? val.screens.map((s) => String(s).trim()).filter(Boolean)
    : ['coins', 'vip'];
  return {
    accountName: String(val.accountName || PERMANENT_UPI_CONFIG.accountName),
    upiId: String(val.upiId || PERMANENT_UPI_CONFIG.upiId),
    provider: String(val.provider || PERMANENT_UPI_CONFIG.provider),
    customQrDataUrl: typeof val.customQrDataUrl === 'string' && val.customQrDataUrl ? val.customQrDataUrl : null,
    note: String(val.note || PERMANENT_UPI_CONFIG.note),
    active: val.active !== false,
    screens: screensRaw.length > 0 ? screensRaw : ['coins', 'vip'],
    currentVersionId: val.currentVersionId ? Number(val.currentVersionId) : null,
    updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : new Date().toISOString(),
  };
}

export async function updatePermanentUpiConfig(
  actorUid: string,
  updates: {
    accountName?: string;
    upiId?: string;
    provider?: string;
    customQrDataUrl?: string | null;
    note?: string;
    active?: boolean;
    screens?: string[];
    actorRole?: AccountRole;
    changeSummary?: string;
  }
) {
  const current = await getPermanentUpiConfig();

  if (typeof updates.customQrDataUrl === 'string' && updates.customQrDataUrl.trim()) {
    const val = updates.customQrDataUrl.trim();
    if (!isSafeMediaReference(val)) {
      throw new Error('Uploaded QR image must be a valid PNG, JPEG, WEBP, SVG, or uploaded media URL.');
    }
    if (val.length > 4_800_000) {
      throw new Error('Uploaded QR image must be under 3.5 MB encoded.');
    }
  }

  const nextAccountName = updates.accountName?.trim() || current.accountName;
  const nextUpiId = updates.upiId?.trim() || current.upiId;
  const nextProvider = updates.provider?.trim() || current.provider;
  const nextCustomQr =
    updates.customQrDataUrl !== undefined ? updates.customQrDataUrl : current.customQrDataUrl;
  const nextNote = updates.note?.trim() || current.note;
  const nextActive = typeof updates.active === 'boolean' ? updates.active : current.active;
  const nextScreens =
    Array.isArray(updates.screens) && updates.screens.length > 0
      ? Array.from(new Set(updates.screens.map((s) => String(s).trim().toLowerCase()).filter(Boolean)))
      : current.screens;

  const upiUri = `upi://pay?pa=${encodeURIComponent(nextUpiId)}&pn=${encodeURIComponent(nextAccountName)}&cu=INR`;
  const qrPreviewDataUrl =
    nextCustomQr || (await QRCode.toDataURL(upiUri, { width: 320, margin: 1 }));

  return db.transaction(async (tx) => {
    const [actorProfile] = await tx
      .select({ displayName: profiles.displayName })
      .from(profiles)
      .where(eq(profiles.userUid, actorUid));
    const [latestVer] = await tx
      .select({ versionNumber: paymentQrVersions.versionNumber })
      .from(paymentQrVersions)
      .orderBy(desc(paymentQrVersions.versionNumber))
      .limit(1);
    const nextVersionNumber = Number(latestVer?.versionNumber ?? 0) + 1;

    const changes: string[] = [];
    if (nextAccountName !== current.accountName) changes.push(`Account Name -> ${nextAccountName}`);
    if (nextUpiId !== current.upiId) changes.push(`UPI ID -> ${nextUpiId}`);
    if (nextProvider !== current.provider) changes.push(`Provider -> ${nextProvider}`);
    if (nextCustomQr !== current.customQrDataUrl) {
      changes.push(nextCustomQr ? 'Uploaded new QR image' : 'Reverted to auto-generated QR');
    }
    if (nextActive !== current.active) changes.push(nextActive ? 'Activated payment method' : 'Deactivated payment method');
    if (nextScreens.join(',') !== current.screens.join(',')) changes.push(`Screens -> ${nextScreens.join(', ')}`);

    const [createdVersion] = await tx
      .insert(paymentQrVersions)
      .values({
        versionNumber: nextVersionNumber,
        accountName: nextAccountName,
        upiId: nextUpiId,
        provider: nextProvider,
        customQrDataUrl: nextCustomQr,
        qrPreviewDataUrl,
        note: nextNote,
        active: nextActive,
        screens: nextScreens,
        updatedByUid: actorUid,
        updatedByName: actorProfile?.displayName || 'Super Admin',
        changeSummary:
          updates.changeSummary?.trim() ||
          (changes.length > 0 ? changes.join(' · ') : 'Republished active QR configuration'),
      })
      .returning();

    const nextConfig = {
      accountName: nextAccountName,
      upiId: nextUpiId,
      provider: nextProvider,
      customQrDataUrl: nextCustomQr,
      note: nextNote,
      active: nextActive,
      screens: nextScreens,
      currentVersionId: createdVersion.id,
      updatedAt: createdVersion.createdAt.toISOString(),
    };

    await tx
      .insert(platformSettings)
      .values({
        key: 'upi_payment_config',
        value: nextConfig,
        updatedByUid: actorUid,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: { value: nextConfig, updatedByUid: actorUid, updatedAt: new Date() },
      });

    await tx.insert(auditLogs).values({
      actorUid,
      actorRole: updates.actorRole || 'super_admin',
      action: 'update_permanent_upi_qr',
      targetType: 'payment_qr_version',
      targetId: String(createdVersion.id),
      details: {
        versionNumber: nextVersionNumber,
        accountName: nextAccountName,
        upiId: nextUpiId,
        provider: nextProvider,
        active: nextActive,
        screens: nextScreens,
        hasCustomQr: Boolean(nextCustomQr),
      },
    });

    return {
      ...nextConfig,
      qrDataUrl: qrPreviewDataUrl,
      upiUri,
      versionNumber: createdVersion.versionNumber,
    };
  });
}

export async function getPaymentQrVersions(limit = 50) {
  await ensureSeedData();
  const rows = await db
    .select()
    .from(paymentQrVersions)
    .orderBy(desc(paymentQrVersions.versionNumber), desc(paymentQrVersions.createdAt))
    .limit(limit);
  const uidMap = await mapUidsToPublicIds(rows.map((r) => r.updatedByUid || '').filter(Boolean));
  return Promise.all(
    rows.map(async (r) => {
      let preview = r.qrPreviewDataUrl || r.customQrDataUrl || null;
      if (!preview) {
        const upiUri = `upi://pay?pa=${encodeURIComponent(r.upiId)}&pn=${encodeURIComponent(r.accountName)}&cu=INR`;
        preview = await QRCode.toDataURL(upiUri, { width: 280, margin: 1 });
      }
      return {
        ...r,
        qrPreviewDataUrl: preview,
        updatedByPublicId: r.updatedByUid ? uidMap[r.updatedByUid] || r.updatedByUid : 'system',
        createdAt: r.createdAt.toISOString(),
      };
    })
  );
}

// =========================================================================
// PERMANENT UPI QR PAYMENT ORDERS (Order-first QR Reveal + Snapshotting)
// =========================================================================
export async function createPaymentOrder(params: {
  userUid: string;
  orderType: 'vip' | 'coins' | 'grand_offer' | 'og_packet';
  packageId: string;
  screen?: string;
}) {
  await ensureSeedData();
  const upiConfig = await getPermanentUpiConfig();
  if (!upiConfig.active) {
    throw new Error('UPI payments are currently paused by the administrator. Please check back soon.');
  }
  const requiredScreen = (
    params.screen ||
    (params.orderType === 'grand_offer' || params.orderType === 'og_packet' ? 'coins' : params.orderType)
  ).toLowerCase();
  if (
    upiConfig.screens.length > 0 &&
    !upiConfig.screens.includes(requiredScreen) &&
    params.orderType !== 'grand_offer' &&
    params.orderType !== 'og_packet'
  ) {
    throw new Error(`UPI payments are currently disabled for ${requiredScreen} purchases.`);
  }

  let packageName = '';
  let amountInr = 0;
  let originalAmountInr: number | null = null;
  let discountAmountInr = 0;
  let discountReason: string | null = null;
  let coinsAmount = 0;
  let baseCoinsAmount = 0;
  let isFirstTopupBonus = false;
  let grantedVipLevel = 0;
  let vipDurationDays = 0;
  let bonusGrowth = 0;
  let offerPayloadJson: Record<string, unknown> | null = null;

  if (params.orderType === 'vip') {
    const [pkg] = await db
      .select()
      .from(vipPackages)
      .where(and(eq(vipPackages.id, params.packageId), eq(vipPackages.active, true)));
    if (!pkg) throw new Error('VIP package not found or inactive.');
    if (pkg.id === 'vip-first-7d') {
      const alreadyUsedFirstVip = await hasUserUsedFirstVip(params.userUid);
      if (alreadyUsedFirstVip) {
        throw new Error('The First VIP (7 Days ₹49) offer is a one-time offer and has already been claimed on your account.');
      }
    }
    packageName = pkg.name;
    amountInr = pkg.priceInr;
    grantedVipLevel = 1; // Always starts at VIP 1
    vipDurationDays = pkg.durationDays;
    bonusGrowth = 0;
  } else if (params.orderType === 'grand_offer') {
    const [offer] = await db
      .select()
      .from(grandOffers)
      .where(and(eq(grandOffers.id, params.packageId), eq(grandOffers.active, true)));
    if (!offer) throw new Error('Grand Offer not found or inactive.');
    const now = Date.now();
    if (offer.startsAt && new Date(offer.startsAt).getTime() > now) {
      throw new Error('This Grand Offer has not started yet.');
    }
    if (offer.endsAt && new Date(offer.endsAt).getTime() < now) {
      throw new Error('This Grand Offer has expired.');
    }
    if (offer.purchaseLimit > 0) {
      const existingPurchases = await db
        .select({ orderId: paymentOrders.orderId })
        .from(paymentOrders)
        .where(
          and(
            eq(paymentOrders.userUid, params.userUid),
            eq(paymentOrders.orderType, 'grand_offer'),
            eq(paymentOrders.packageId, offer.id),
            inArray(paymentOrders.status, ['pending_review', 'approved'])
          )
        );
      if (existingPurchases.length >= offer.purchaseLimit) {
        throw new Error(`Purchase limit (${offer.purchaseLimit}) reached for this Grand Offer.`);
      }
    }
    packageName = offer.title;
    amountInr = Math.max(1, Number(offer.priceInr || 1));
    coinsAmount = Math.max(0, Number(offer.coinsAmount || 0));
    baseCoinsAmount = coinsAmount;
    grantedVipLevel = Math.max(0, Number(offer.vipLevel || 0));
    vipDurationDays = Math.max(0, Number(offer.vipDays || 0));
    offerPayloadJson = {
      offerId: offer.id,
      title: offer.title,
      offerType: offer.offerType,
      originalPriceInr: offer.originalPriceInr,
      priceInr: offer.priceInr,
      coinsAmount,
      vipLevel: grantedVipLevel,
      vipDays: vipDurationDays,
      extraRewards: Array.isArray(offer.extraRewards) ? offer.extraRewards : [],
    };
  } else if (params.orderType === 'og_packet') {
    // Handled in dedicated og_packet block below
  } else {
    const [pkg] = await db
      .select()
      .from(coinPackages)
      .where(and(eq(coinPackages.id, params.packageId), eq(coinPackages.active, true)));
    if (!pkg) throw new Error('Coin package not found or inactive.');
    packageName = pkg.label;
    amountInr = pkg.priceInr;
    baseCoinsAmount = Number(pkg.coins) + Number(pkg.bonusCoins ?? 0);
    const isFirstTopupPack = pkg.id === 'pkg-first-5m' || pkg.id === 'pkg-1m';
    if (isFirstTopupPack) {
      const alreadyUsed = await hasUserUsedFirstTopup(params.userUid);
      if (alreadyUsed) {
        throw new Error('The First Top-Up (5 Million Coins for ₹99) offer can only be claimed once per account.');
      }
      coinsAmount = FIRST_TOPUP_99_BONUS_COINS;
      baseCoinsAmount = FIRST_TOPUP_99_BASE_COINS;
      isFirstTopupBonus = true;
      packageName = '5 Million Coins (First Top Up)';
    } else {
      coinsAmount = baseCoinsAmount;
    }

    // VIP 20 Permanent 10% Top-Up Discount (server-authoritative, full original coin quantity preserved)
    const vip20Eligible = await isUserActiveVipLevel(params.userUid, 20).catch(() => false);
    if (vip20Eligible && amountInr > 0) {
      originalAmountInr = amountInr;
      discountAmountInr = Math.max(1, Math.floor(originalAmountInr * 0.1));
      amountInr = Math.max(1, originalAmountInr - discountAmountInr);
      discountReason = 'VIP 20 Permanent 10% Discount';
    } else {
      originalAmountInr = amountInr;
      discountAmountInr = 0;
      discountReason = null;
    }
  }

  if (params.orderType === 'og_packet') {
    const [pktPkg] = await db
      .select()
      .from(ogPacketPackages)
      .where(and(eq(ogPacketPackages.id, params.packageId), eq(ogPacketPackages.active, true)))
      .limit(1);
    if (!pktPkg) throw new Error('OG Packet package not found or inactive.');
    packageName = pktPkg.label;
    amountInr = Math.max(1, Number(pktPkg.priceInr));
    coinsAmount = Math.max(1, Number(pktPkg.coinsAmount));
    baseCoinsAmount = coinsAmount;
  }

  const now = new Date();
  const [pendingProof] = await db
    .select()
    .from(paymentOrders)
    .where(
      and(
        eq(paymentOrders.userUid, params.userUid),
        eq(paymentOrders.orderType, params.orderType),
        eq(paymentOrders.packageId, params.packageId),
        eq(paymentOrders.status, 'pending_review')
      )
    )
    .orderBy(desc(paymentOrders.createdAt))
    .limit(1);

  if (pendingProof) {
    throw new Error(
      `You already have a payment order (${pendingProof.orderId}) pending Admin verification for ${packageName}.`
    );
  }

  const [existingUnexpired] = await db
    .select()
    .from(paymentOrders)
    .where(
      and(
        eq(paymentOrders.userUid, params.userUid),
        eq(paymentOrders.orderType, params.orderType),
        eq(paymentOrders.packageId, params.packageId),
        eq(paymentOrders.status, 'awaiting_payment'),
        gt(paymentOrders.expiresAt, now)
      )
    )
    .orderBy(desc(paymentOrders.createdAt))
    .limit(1);

  if (existingUnexpired && Number(existingUnexpired.amountInr) === amountInr && Number(existingUnexpired.coinsAmount) === coinsAmount) {
    const snapUpiId = existingUnexpired.upiIdUsed || upiConfig.upiId;
    const snapAccountName = existingUnexpired.accountNameUsed || upiConfig.accountName;
    const snapProvider = existingUnexpired.providerUsed || upiConfig.provider;
    const formattedAmt = Number(existingUnexpired.amountInr).toFixed(2);
    const snapUpiUri = `upi://pay?pa=${encodeURIComponent(snapUpiId)}&pn=${encodeURIComponent(snapAccountName)}&am=${formattedAmt}&cu=INR&tr=${encodeURIComponent(existingUnexpired.orderId)}&tn=${encodeURIComponent(`OG VELOCITY ${existingUnexpired.packageName} (${existingUnexpired.orderId})`)}`;
    const snapQr = await QRCode.toDataURL(snapUpiUri, { width: 340, margin: 1, errorCorrectionLevel: 'M' });
    return {
      order: existingUnexpired,
      upiConfig: {
        ...upiConfig,
        upiId: snapUpiId,
        accountName: snapAccountName,
        provider: snapProvider,
        upiUri: snapUpiUri,
        qrDataUrl: snapQr,
      },
      reused: true,
    };
  }

  const orderId = `ORD-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
  const expiresAt = new Date(now.getTime() + 20 * 60 * 1000);
  const formattedAmt = Number(amountInr).toFixed(2);
  const upiUri = `upi://pay?pa=${encodeURIComponent(upiConfig.upiId)}&pn=${encodeURIComponent(upiConfig.accountName)}&am=${formattedAmt}&cu=INR&tr=${encodeURIComponent(orderId)}&tn=${encodeURIComponent(`OG VELOCITY ${packageName} (${orderId})`)}`;
  const qrDataUrl = await QRCode.toDataURL(upiUri, { width: 340, margin: 1, errorCorrectionLevel: 'M' });

  const [created] = await db
    .insert(paymentOrders)
    .values({
      orderId,
      userUid: params.userUid,
      orderType: params.orderType,
      packageId: params.packageId,
      packageName,
      amountInr,
      originalAmountInr: originalAmountInr ?? amountInr,
      discountAmountInr,
      discountReason,
      coinsAmount,
      baseCoinsAmount,
      isFirstTopupBonus,
      grantedVipLevel,
      vipDurationDays,
      bonusGrowth,
      upiIdUsed: upiConfig.upiId,
      qrVersionId: upiConfig.currentVersionId,
      accountNameUsed: upiConfig.accountName,
      providerUsed: upiConfig.provider,
      qrDataUrlSnapshot: qrDataUrl,
      offerPayloadJson,
      expiresAt,
      status: 'awaiting_payment',
    })
    .returning();

  return {
    order: created,
    upiConfig: {
      ...upiConfig,
      upiUri,
      qrDataUrl,
    },
    reused: false,
  };
}

export async function submitPaymentProof(params: {
  userUid: string;
  orderId: string;
  utrNumber: string;
  accountHolderName: string;
  paymentDateTime?: string;
  screenshotDataUrl?: string;
  payerNote?: string;
}) {
  const cleanUtr = params.utrNumber.trim().toUpperCase();
  if (!/^[A-Z0-9]{8,35}$/.test(cleanUtr)) {
    throw new Error('UTR / Transaction Reference must be 8–35 alphanumeric characters.');
  }
  const cleanHolder = String(params.accountHolderName || '').trim().slice(0, 80);
  if (cleanHolder.length < 2) {
    throw new Error('Bank Account Holder / Sender Name is required.');
  }
  const cleanDateTime = String(params.paymentDateTime || '').trim().slice(0, 80) || new Date().toISOString();

  if (params.screenshotDataUrl) {
    if (!isSafeMediaReference(params.screenshotDataUrl) || params.screenshotDataUrl.length > 4_800_000) {
      throw new Error('Payment screenshot must be a valid PNG/JPEG/WEBP image or uploaded media URL.');
    }
  }

  return db.transaction(async (tx) => {
    const [order] = await tx
      .select()
      .from(paymentOrders)
      .where(eq(paymentOrders.orderId, params.orderId))
      .for('update');

    if (!order) throw new Error('ORDER_NOT_FOUND');
    if (order.userUid !== params.userUid) throw new Error('ORDER_OWNERSHIP_MISMATCH');
    if (order.status === 'approved') throw new Error('ORDER_ALREADY_APPROVED');
    if (order.status === 'cancelled' || order.status === 'expired') throw new Error('ORDER_CANCELLED');
    if (order.status === 'awaiting_payment' && order.expiresAt && order.expiresAt.getTime() <= Date.now()) {
      await tx
        .update(paymentOrders)
        .set({ status: 'expired' })
        .where(eq(paymentOrders.orderId, params.orderId));
      throw new Error('ORDER_EXPIRED');
    }

    // Prevent duplicate UTR across ALL orders
    const duplicateUtr = await tx
      .select({ orderId: paymentOrders.orderId })
      .from(paymentOrders)
      .where(and(eq(paymentOrders.utrNumber, cleanUtr), ne(paymentOrders.orderId, params.orderId)));
    if (duplicateUtr.length > 0) {
      throw new Error('DUPLICATE_UTR');
    }

    const [updated] = await tx
      .update(paymentOrders)
      .set({
        utrNumber: cleanUtr,
        accountHolderName: cleanHolder,
        paymentDateTime: cleanDateTime,
        screenshotDataUrl: params.screenshotDataUrl || order.screenshotDataUrl,
        payerNote: params.payerNote?.trim().slice(0, 200) || null,
        status: 'pending_review',
        submittedAt: new Date(),
      })
      .where(eq(paymentOrders.orderId, params.orderId))
      .returning();

    await tx.insert(notifications).values({
      userUid: params.userUid,
      type: 'payment',
      title: 'Payment Proof Submitted',
      body: `Order ${order.orderId} (UTR ${cleanUtr} · Sender: ${cleanHolder}) is pending Admin review. VIP & Coins activate only upon Admin approval.`,
      metadata: { orderId: order.orderId, utr: cleanUtr, accountHolderName: cleanHolder },
    });

    // IMPORTANT: Never activate VIP or credit coins here! Only Admin approval activates VIP/Coins.
    return updated;
  });
}

export async function approvePaymentOrder(params: {
  adminUid: string;
  adminRole: AccountRole;
  orderId: string;
  reviewNote?: string;
}) {
  const approvedResult = await db.transaction(async (tx) => {
    const [order] = await tx
      .select()
      .from(paymentOrders)
      .where(eq(paymentOrders.orderId, params.orderId))
      .for('update');
    if (!order) throw new Error('ORDER_NOT_FOUND');
    if (order.status === 'approved') throw new Error('ORDER_ALREADY_APPROVED');
    if (order.status === 'rejected' || order.status === 'cancelled' || order.status === 'expired') {
      throw new Error('ORDER_NOT_REVIEWABLE');
    }
    if (order.status === 'awaiting_payment' && order.expiresAt && order.expiresAt.getTime() <= Date.now()) {
      throw new Error('ORDER_EXPIRED');
    }
    if (!order.utrNumber) {
      throw new Error('UTR_REQUIRED_BEFORE_APPROVAL');
    }

    const [approvedOrder] = await tx
      .update(paymentOrders)
      .set({
        status: 'approved',
        reviewedByUid: params.adminUid,
        reviewNote: params.reviewNote?.trim() || 'Verified & Approved',
        reviewedAt: new Date(),
      })
      .where(eq(paymentOrders.orderId, params.orderId))
      .returning();

    if (order.orderType === 'coins') {
      await ensureUserWalletExists(order.userUid, tx);
      const [wallet] = await tx
        .select()
        .from(wallets)
        .where(eq(wallets.userUid, order.userUid))
        .for('update');

      // Re-check first top-up eligibility atomically inside transaction to prevent duplicate bonus claims
      const priorApprovedCoins = await tx
        .select({ orderId: paymentOrders.orderId })
        .from(paymentOrders)
        .where(
          and(
            eq(paymentOrders.userUid, order.userUid),
            eq(paymentOrders.orderType, 'coins'),
            eq(paymentOrders.status, 'approved'),
            ne(paymentOrders.orderId, order.orderId)
          )
        )
        .limit(1);
      const alreadyUsedFirstTopup = Boolean(wallet?.firstTopupUsedAt) || priorApprovedCoins.length > 0;
      const isFirstOfferOrder =
        order.packageId === 'pkg-first-5m' ||
        order.packageId === 'pkg-1m' ||
        Boolean(order.isFirstTopupBonus);
      let creditedCoins = Number(order.coinsAmount);
      let appliedFirstTopupBonus = false;
      if (isFirstOfferOrder && order.isFirstTopupBonus) {
        if (!alreadyUsedFirstTopup) {
          creditedCoins = FIRST_TOPUP_99_BONUS_COINS;
          appliedFirstTopupBonus = true;
        } else {
          // Bonus already claimed on another order — fall back safely to standard ₹99 2M coins
          creditedCoins = Number(order.baseCoinsAmount || FIRST_TOPUP_99_BASE_COINS);
          await tx
            .update(paymentOrders)
            .set({ coinsAmount: creditedCoins, isFirstTopupBonus: false })
            .where(eq(paymentOrders.orderId, order.orderId));
        }
      }

      const nowTx = new Date();
      const nextCoins = Number(wallet?.coins ?? 0) + creditedCoins;
      await tx
        .update(wallets)
        .set({
          coins: nextCoins,
          totalPurchasedCoins: Number(wallet?.totalPurchasedCoins ?? 0) + creditedCoins,
          ...(!wallet?.firstTopupUsedAt
            ? { firstTopupUsedAt: nowTx, firstTopupOrderId: order.orderId }
            : {}),
          updatedAt: nowTx,
        })
        .where(eq(wallets.userUid, order.userUid));

      await tx.insert(walletTransactions).values({
        txId: `TX-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
        userUid: order.userUid,
        type: 'topup_credit',
        amount: creditedCoins,
        balanceAfter: nextCoins,
        referenceType: 'payment_order',
        referenceId: order.orderId,
        idempotencyKey: `order-approve-${order.orderId}`,
        description: appliedFirstTopupBonus
          ? `Approved INR ₹${order.amountInr} First Top Up (${creditedCoins.toLocaleString()} Coins) · UTR ${order.utrNumber}`
          : `Approved INR ₹${order.amountInr} (${order.packageName}) · UTR ${order.utrNumber}`,
        actorUid: params.adminUid,
      });

      const approvedAtIso = nowTx.toISOString();
      await tx.insert(notifications).values({
        userUid: order.userUid,
        type: 'payment',
        title: appliedFirstTopupBonus
          ? 'First Top-Up Credited — 5M Coins!'
          : 'Transaction Successful — Coins Credited!',
        body: [
          `Order ID: ${order.orderId} · UTR: ${order.utrNumber}`,
          `Package: ${order.packageName} (+${creditedCoins.toLocaleString()} Coins)`,
          `Amount: ₹${Number(order.amountInr).toLocaleString()}`,
          `Payment: Paid / Verified · Order Status: Completed`,
          `Time: ${approvedAtIso}`,
        ].join(' | '),
        metadata: {
          orderId: order.orderId,
          transactionId: order.utrNumber,
          packageName: order.packageName,
          coins: creditedCoins,
          amountInr: Number(order.amountInr),
          isFirstTopupBonus: appliedFirstTopupBonus,
          paymentStatus: 'Paid / Verified',
          orderStatus: 'Completed',
          completedAt: approvedAtIso,
        },
      });
    } else if (order.orderType === 'grand_offer') {
      const now = new Date();
      const payload = (order.offerPayloadJson ?? {}) as {
        coinsAmount?: number;
        vipLevel?: number;
        vipDays?: number;
        extraRewards?: RewardBundleItem[];
      };
      const offerCoins = Math.max(0, Number(payload.coinsAmount ?? order.coinsAmount ?? 0));
      const offerVipLevel = Math.max(0, Number(payload.vipLevel ?? order.grantedVipLevel ?? 0));
      const offerVipDays = Math.max(0, Number(payload.vipDays ?? order.vipDurationDays ?? 0));
      const extraRewards = Array.isArray(payload.extraRewards) ? payload.extraRewards : [];

      const bundleToGrant: RewardBundleItem[] = [];
      if (offerCoins > 0) {
        bundleToGrant.push({ type: 'coins', amount: offerCoins, label: `${offerCoins.toLocaleString()} Coins` });
      }
      if (offerVipDays > 0 || offerVipLevel > 0) {
        bundleToGrant.push({
          type: 'vip_days',
          vipLevel: Math.max(1, offerVipLevel),
          durationDays: Math.max(1, offerVipDays),
          label: `VIP ${Math.max(1, offerVipLevel)} (${Math.max(1, offerVipDays)}d)`,
        });
      }
      for (const ex of extraRewards) {
        bundleToGrant.push(ex);
      }

      const granted = await grantRewardBundleInTx(tx, {
        userUid: order.userUid,
        rewards: bundleToGrant,
        sourceType: 'grand_offer',
        sourceId: order.orderId,
        actorUid: params.adminUid,
        descriptionPrefix: `Grand Offer (${order.packageName}) · UTR ${order.utrNumber}`,
      });

      const approvedAtIso = now.toISOString();
      await tx.insert(notifications).values({
        userUid: order.userUid,
        type: 'payment',
        title: `Grand Offer Activated — ${order.packageName}!`,
        body: [
          `Order ID: ${order.orderId} · UTR: ${order.utrNumber}`,
          `Rewards: ${granted.summaryLabels.join(', ') || order.packageName}`,
          `Amount: ₹${Number(order.amountInr).toLocaleString()}`,
          `Payment: Paid / Verified · Order Status: Completed`,
          `Time: ${approvedAtIso}`,
        ].join(' | '),
        metadata: {
          orderId: order.orderId,
          transactionId: order.utrNumber,
          packageName: order.packageName,
          amountInr: Number(order.amountInr),
          granted,
          paymentStatus: 'Paid / Verified',
          orderStatus: 'Completed',
          completedAt: approvedAtIso,
        },
      });
    } else if (order.orderType === 'og_packet') {
      const nowPkt = new Date();
      const pktCoins = Math.max(1, Number(order.coinsAmount || 0));
      await tx
        .insert(userOgPacketBag)
        .values({
          userUid: order.userUid,
          packageId: order.packageId,
          coinsAmount: pktCoins,
          quantity: 1,
          updatedAt: nowPkt,
        })
        .onConflictDoUpdate({
          target: [userOgPacketBag.userUid, userOgPacketBag.packageId],
          set: {
            quantity: sql`${userOgPacketBag.quantity} + 1`,
            coinsAmount: pktCoins,
            updatedAt: nowPkt,
          },
        });

      await tx.insert(ogPacketLogs).values({
        eventType: 'purchased',
        packetId: null,
        userUid: order.userUid,
        packageId: order.packageId,
        coinsAmount: pktCoins,
        detail: `Verified INR ₹${order.amountInr} (${order.packageName}) · Order ${order.orderId} · UTR ${order.utrNumber}`,
        suspiciousFlag: false,
      });

      const approvedAtIso = nowPkt.toISOString();
      await tx.insert(notifications).values({
        userUid: order.userUid,
        type: 'payment',
        title: `OG Packet Added to Bag — ${order.packageName}!`,
        body: [
          `Order ID: ${order.orderId} · UTR: ${order.utrNumber}`,
          `Added 1× ${order.packageName} to your OG Packet Bag`,
          `Amount: ₹${Number(order.amountInr).toLocaleString()}`,
          `Payment: Paid / Verified · Order Status: Completed`,
          `Time: ${approvedAtIso}`,
        ].join(' | '),
        metadata: {
          orderId: order.orderId,
          transactionId: order.utrNumber,
          packageId: order.packageId,
          packageName: order.packageName,
          coinsAmount: pktCoins,
          amountInr: Number(order.amountInr),
          paymentStatus: 'Paid / Verified',
          orderStatus: 'Completed',
          completedAt: approvedAtIso,
        },
      });
    } else {
      // Every subscription purchase starts at VIP 1 (never grants bonus points or jumps levels)
      const now = new Date();
      await syncUserVipAndDecay(order.userUid, now, tx);
      const decayConfig = await getVipDecayConfig(tx);

      const [vip] = await tx
        .select()
        .from(vipMemberships)
        .where(eq(vipMemberships.userUid, order.userUid))
        .for('update');
      const prevWasActive =
        vip?.vipStatus === 'active' && (!vip.expiresAt || vip.expiresAt.getTime() > now.getTime());
      const prevEffectiveLevel = prevWasActive ? Math.max(0, Number(vip?.vipLevel ?? 0)) : 0;
      const existingGrowth = Math.max(0, Number(vip?.vipGrowth ?? 0));
      const levelFromGrowth = computeVipLevelFromPoints(existingGrowth);
      const nextVipLevel = Math.min(MAX_VIP_LEVEL, Math.max(1, levelFromGrowth));
      const previousExpiresAt = vip?.expiresAt ? new Date(vip.expiresAt) : null;
      const isRenewal = Boolean(vip?.activatedAt);
      const baseExpiry =
        vip?.vipStatus === 'active' && vip.expiresAt && vip.expiresAt.getTime() > now.getTime()
          ? vip.expiresAt.getTime()
          : now.getTime();
      const durationDays = Math.max(1, Number(order.vipDurationDays || 30));
      const expiresAt = new Date(baseExpiry + durationDays * 86_400_000);

      await tx
        .update(vipMemberships)
        .set({
          vipLevel: nextVipLevel,
          vipStatus: 'active',
          vipGrowth: existingGrowth,
          activatedByOrderId: order.orderId,
          planLabel: `VIP ${nextVipLevel}`,
          activatedAt: vip?.activatedAt || now,
          expiresAt,
          lastDecayAt: now,
          lastDecayDateKey: null,
          graceDaysApplied: decayConfig.graceDays,
          updatedAt: now,
        })
        .where(eq(vipMemberships.userUid, order.userUid));

      await tx.insert(vipSubscriptionHistory).values({
        userUid: order.userUid,
        action: isRenewal ? 'renew' : 'activate',
        source: 'payment_order',
        orderId: order.orderId,
        packageId: order.packageId,
        packageName: order.packageName,
        months: Math.max(1, Math.round(durationDays / 30)),
        durationDays,
        startingVipLevel: 1,
        resultingVipLevel: nextVipLevel,
        previousExpiresAt,
        newExpiresAt: expiresAt,
        actorUid: params.adminUid,
        reason: params.reviewNote?.trim() || `Verified UPI Order ${order.orderId}`,
      });

      const approvedAtIso = now.toISOString();
      await tx.insert(notifications).values({
        userUid: order.userUid,
        type: 'vip',
        title: isRenewal ? `Order Completed — VIP ${nextVipLevel} Renewed!` : `Order Completed — VIP ${nextVipLevel} Activated!`,
        body: [
          `Order ID: ${order.orderId} · UTR: ${order.utrNumber}`,
          `Item: ${order.packageName} (VIP ${nextVipLevel}, valid until ${expiresAt.toLocaleDateString()})`,
          `Amount: ₹${Number(order.amountInr).toLocaleString()}`,
          `Payment: Paid / Verified · Order Status: Completed`,
          `Time: ${approvedAtIso}`,
        ].join(' | '),
        metadata: {
          orderId: order.orderId,
          transactionId: order.utrNumber,
          packageName: order.packageName,
          vipLevel: nextVipLevel,
          amountInr: Number(order.amountInr),
          expiresAt: expiresAt.toISOString(),
          paymentStatus: 'Paid / Verified',
          orderStatus: 'Completed',
          completedAt: approvedAtIso,
        },
      });
      (approvedOrder as Record<string, unknown>).vipUpgradedFrom = prevEffectiveLevel;
      (approvedOrder as Record<string, unknown>).vipUpgradedTo = nextVipLevel;
    }

    await tx.insert(auditLogs).values({
      actorUid: params.adminUid,
      actorRole: params.adminRole,
      action: 'approve_payment_order',
      targetType: 'payment_order',
      targetId: order.orderId,
      details: {
        targetUserUid: order.userUid,
        orderType: order.orderType,
        amountInr: order.amountInr,
        utr: order.utrNumber,
        reviewNote: params.reviewNote || null,
      },
    });

    return approvedOrder;
  });
  invalidateUserViewCache(approvedResult.userUid);
  // Send official Gabbar jii private confirmation DM after commit using actual DB wallet balance
  try {
    const [freshWallet] = await db
      .select({ coins: wallets.coins })
      .from(wallets)
      .where(eq(wallets.userUid, approvedResult.userUid))
      .limit(1);
    const actualWalletBalance = Math.max(0, Number(freshWallet?.coins ?? 0));
    const creditedCoins =
      approvedResult.orderType === 'coins' || approvedResult.orderType === 'og_packet'
        ? Math.max(0, Number(approvedResult.coinsAmount ?? 0))
        : approvedResult.orderType === 'grand_offer'
          ? Math.max(
              0,
              Number(
                ((approvedResult.offerPayloadJson as Record<string, unknown> | null)?.coinsAmount ??
                  approvedResult.coinsAmount ??
                  0)
              )
            )
          : 0;
    const vipTo = Number((approvedResult as Record<string, unknown>).vipUpgradedTo || 0);
    const vipDays = Number(approvedResult.vipDurationDays || 0);
    await sendGabbarJiiPaymentMessage({
      userUid: approvedResult.userUid,
      orderId: approvedResult.orderId,
      orderType: approvedResult.orderType,
      packageName: approvedResult.packageName,
      amountInr: Number(approvedResult.amountInr || 0),
      coinsCredited: creditedCoins,
      walletBalanceAfter: actualWalletBalance,
      vipLevel: vipTo > 0 ? vipTo : undefined,
      vipDurationDays: vipDays > 0 ? vipDays : undefined,
      utrNumber: approvedResult.utrNumber || undefined,
      approvedAt: approvedResult.reviewedAt || new Date(),
    });
  } catch (dmErr) {
    console.warn(
      '[Gabbar jii] Failed to deliver payment confirmation DM:',
      dmErr instanceof Error ? dmErr.message : dmErr
    );
  }
  return approvedResult as typeof approvedResult & { vipUpgradedFrom?: number; vipUpgradedTo?: number };
}

export async function rejectPaymentOrder(params: {
  adminUid: string;
  adminRole: AccountRole;
  orderId: string;
  reviewNote: string;
}) {
  return db.transaction(async (tx) => {
    const [order] = await tx
      .select()
      .from(paymentOrders)
      .where(eq(paymentOrders.orderId, params.orderId))
      .for('update');
    if (!order) throw new Error('ORDER_NOT_FOUND');
    if (order.status === 'approved') throw new Error('ORDER_ALREADY_APPROVED');

    const [rejected] = await tx
      .update(paymentOrders)
      .set({
        status: 'rejected',
        reviewedByUid: params.adminUid,
        reviewNote: params.reviewNote.trim() || 'Rejected by Admin',
        reviewedAt: new Date(),
      })
      .where(eq(paymentOrders.orderId, params.orderId))
      .returning();

    await tx.insert(notifications).values({
      userUid: order.userUid,
      type: 'payment',
      title: 'Payment Proof Rejected',
      body: `Order ${order.orderId} was rejected: ${rejected.reviewNote}`,
      metadata: { orderId: order.orderId },
    });

    await tx.insert(auditLogs).values({
      actorUid: params.adminUid,
      actorRole: params.adminRole,
      action: 'reject_payment_order',
      targetType: 'payment_order',
      targetId: order.orderId,
      details: { targetUserUid: order.userUid, reason: rejected.reviewNote, utr: order.utrNumber },
    });

    return rejected;
  });
}

export async function adminGrantVipSubscription(params: {
  adminUid: string;
  adminRole: AccountRole;
  targetUserUid: string;
  months: number;
  reason: string;
}) {
  const months = Math.floor(Number(params.months));
  if (!Number.isInteger(months) || months < 1 || months > 120) {
    throw new Error('Subscription duration must be between 1 and 120 months.');
  }
  const cleanReason = params.reason.trim();
  if (cleanReason.length < 3) {
    throw new Error('A mandatory reason (minimum 3 characters) is required to grant or renew VIP.');
  }
  const durationDays = months * 30;
  const now = new Date();

  await db.transaction(async (tx) => {
    const [targetUser] = await tx.select({ uid: users.uid }).from(users).where(eq(users.uid, params.targetUserUid));
    if (!targetUser) throw new Error('Target user not found.');

    await syncUserVipAndDecay(params.targetUserUid, now, tx);
    const decayConfig = await getVipDecayConfig(tx);

    const [vip] = await tx
      .select()
      .from(vipMemberships)
      .where(eq(vipMemberships.userUid, params.targetUserUid))
      .for('update');

    const existingGrowth = Math.max(0, Number(vip?.vipGrowth ?? 0));
    const resultingVipLevel = Math.min(MAX_VIP_LEVEL, Math.max(1, computeVipLevelFromPoints(existingGrowth)));
    const previousExpiresAt = vip?.expiresAt ? new Date(vip.expiresAt) : null;
    const baseExpiryMs =
      vip?.vipStatus === 'active' && vip.expiresAt && vip.expiresAt.getTime() > now.getTime()
        ? vip.expiresAt.getTime()
        : now.getTime();
    const expiresAt = new Date(baseExpiryMs + durationDays * 86_400_000);

    await tx
      .update(vipMemberships)
      .set({
        vipLevel: resultingVipLevel,
        vipStatus: 'active',
        vipGrowth: existingGrowth,
        activatedByAdminUid: params.adminUid,
        planLabel: `VIP ${resultingVipLevel}`,
        activatedAt: vip?.activatedAt || now,
        expiresAt,
        lastDecayAt: now,
        lastDecayDateKey: null,
        graceDaysApplied: decayConfig.graceDays,
        updatedAt: now,
      })
      .where(eq(vipMemberships.userUid, params.targetUserUid));

    const pkgLabel = `${months} ${months === 1 ? 'Month' : 'Months'} Admin Grant`;
    await tx.insert(vipSubscriptionHistory).values({
      userUid: params.targetUserUid,
      action: 'admin_grant',
      source: 'admin_grant',
      packageName: pkgLabel,
      months,
      durationDays,
      startingVipLevel: 1,
      resultingVipLevel,
      previousExpiresAt,
      newExpiresAt: expiresAt,
      actorUid: params.adminUid,
      reason: cleanReason,
    });

    await tx.insert(auditLogs).values({
      actorUid: params.adminUid,
      actorRole: params.adminRole,
      action: 'admin_grant_vip_subscription',
      targetType: 'user',
      targetId: params.targetUserUid,
      details: {
        months,
        durationDays,
        startingVipLevel: 1,
        resultingVipLevel,
        expiresAt: expiresAt.toISOString(),
        reason: cleanReason,
      },
    });

    await tx.insert(notifications).values({
      userUid: params.targetUserUid,
      type: 'vip',
      title: `VIP ${resultingVipLevel} Subscription Active`,
      body: `Admin granted ${months} ${months === 1 ? 'month' : 'months'} of VIP validity (valid until ${expiresAt.toLocaleDateString()}): ${cleanReason}`,
      metadata: { months, durationDays, vipLevel: resultingVipLevel, expiresAt: expiresAt.toISOString() },
    });
  });

  invalidateUserViewCache(params.targetUserUid);
  return getFullUserView(params.targetUserUid, { bypassCache: true });
}

export async function superAdminSetVip(params: {
  superAdminUid: string;
  actorRole?: AccountRole;
  targetUserUid: string;
  vipStatus: 'active' | 'inactive';
  durationDays?: number;
  customBenefits?: string[];
  reason: string;
}) {
  const cleanReason = params.reason.trim();
  if (cleanReason.length < 3) {
    throw new Error('Mandatory reason (minimum 3 characters) is required for VIP assignment.');
  }
  const actorRole: AccountRole = params.actorRole || 'super_admin';
  const actorLabel = actorRole === 'super_admin' ? 'Super Admin' : 'Admin';
  const now = new Date();
  const durationDays = Math.max(1, Math.floor(params.durationDays ?? 30));
  const expiresAt =
    params.vipStatus === 'active'
      ? new Date(now.getTime() + durationDays * 86_400_000)
      : null;
  const cleanBenefits =
    params.vipStatus === 'active' && Array.isArray(params.customBenefits)
      ? Array.from(new Set(params.customBenefits.map((b) => String(b || '').trim().slice(0, 80)).filter(Boolean))).slice(0, 12)
      : [];

  await db.transaction(async (tx) => {
    await syncUserVipAndDecay(params.targetUserUid, now, tx);
    const [prevVip] = await tx
      .select()
      .from(vipMemberships)
      .where(eq(vipMemberships.userUid, params.targetUserUid))
      .for('update');
    const prevGrowth = Math.max(0, Number(prevVip?.vipGrowth ?? 0));
    const safeLevel =
      params.vipStatus === 'active'
        ? Math.min(MAX_VIP_LEVEL, Math.max(1, computeVipLevelFromPoints(prevGrowth)))
        : 0;
    const previousExpiresAt = prevVip?.expiresAt ? new Date(prevVip.expiresAt) : null;

    await tx
      .update(vipMemberships)
      .set({
        vipLevel: safeLevel,
        vipStatus: params.vipStatus,
        vipGrowth: prevGrowth,
        activatedByAdminUid: params.superAdminUid,
        planLabel: params.vipStatus === 'active' ? `VIP ${safeLevel} (${actorLabel})` : null,
        activatedAt: params.vipStatus === 'active' ? (prevVip?.activatedAt || now) : null,
        expiresAt,
        customBenefits: cleanBenefits,
        lastDecayAt: params.vipStatus === 'active' ? now : prevVip?.lastDecayAt || null,
        lastDecayDateKey: params.vipStatus === 'active' ? null : prevVip?.lastDecayDateKey || null,
        updatedAt: now,
      })
      .where(eq(vipMemberships.userUid, params.targetUserUid));

    await tx.insert(vipSubscriptionHistory).values({
      userUid: params.targetUserUid,
      action: params.vipStatus === 'active' ? 'admin_vip_assign' : 'admin_vip_remove',
      source: 'super_admin_override',
      packageName:
        params.vipStatus === 'active'
          ? `${actorLabel} VIP ${safeLevel} Activation (${durationDays}d)`
          : `${actorLabel} VIP Removed (Inactive)`,
      months: Math.max(0, Math.round(durationDays / 30)),
      durationDays: params.vipStatus === 'active' ? durationDays : 0,
      startingVipLevel: safeLevel,
      resultingVipLevel: safeLevel,
      previousExpiresAt,
      newExpiresAt: expiresAt,
      actorUid: params.superAdminUid,
      reason: cleanReason,
    });

    await tx.insert(auditLogs).values({
      actorUid: params.superAdminUid,
      actorRole,
      action: params.vipStatus === 'active' ? 'admin_assign_vip' : 'admin_remove_vip',
      targetType: 'user',
      targetId: params.targetUserUid,
      details: {
        vipStatus: params.vipStatus,
        vipLevel: safeLevel,
        durationDays,
        customBenefits: cleanBenefits,
        reason: cleanReason,
      },
    });

    await tx.insert(notifications).values({
      userUid: params.targetUserUid,
      type: 'vip',
      title: params.vipStatus === 'active' ? `VIP ${safeLevel} Activated` : 'VIP Membership Removed',
      body:
        params.vipStatus === 'active'
          ? `${actorLabel} activated your VIP ${safeLevel} (${durationDays} days): ${cleanReason}`
          : `Your VIP membership was removed by ${actorLabel}: ${cleanReason}`,
    });
  });

  invalidateUserViewCache(params.targetUserUid);
  return getFullUserView(params.targetUserUid, { bypassCache: true });
}

// =========================================================================
// ATOMIC WALLET OPERATIONS (Admin credit/deduct, Transfers, Refunds)
// =========================================================================
export async function adminAdjustCoinsBatch(params: {
  adminUid: string;
  adminRole: AccountRole;
  targetUids: string[];
  deltaCoins: number;
  reason: string;
}) {
  if (!Number.isInteger(params.deltaCoins) || params.deltaCoins === 0) {
    throw new Error('deltaCoins must be a non-zero integer.');
  }

  const results = await db.transaction(async (tx) => {
    const txResults: Array<{ uid: string; coins: number }> = [];
    for (const targetUid of params.targetUids) {
      await ensureUserWalletExists(targetUid, tx);
      const [wallet] = await tx
        .select()
        .from(wallets)
        .where(eq(wallets.userUid, targetUid))
        .for('update');
      if (!wallet) throw new Error(`Wallet not found for ${targetUid}`);

      const currentCoins = Number(wallet.coins);
      const nextCoins = currentCoins + params.deltaCoins;
      if (nextCoins < 0) {
        throw new Error(`Insufficient balance for ${targetUid} (current ${currentCoins}).`);
      }

      await tx
        .update(wallets)
        .set({ coins: nextCoins, updatedAt: new Date() })
        .where(eq(wallets.userUid, targetUid));

      await tx.insert(walletTransactions).values({
        txId: `TX-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
        userUid: targetUid,
        type: params.deltaCoins > 0 ? 'admin_credit' : 'admin_deduct',
        amount: params.deltaCoins,
        balanceAfter: nextCoins,
        referenceType: 'admin_adjustment',
        referenceId: params.adminUid,
        description: params.reason.trim() || 'Admin wallet adjustment',
        actorUid: params.adminUid,
      });

      await tx.insert(notifications).values({
        userUid: targetUid,
        type: 'payment',
        title: params.deltaCoins > 0 ? 'Coins Received' : 'Wallet Adjusted',
        body:
          params.deltaCoins > 0
            ? `+${params.deltaCoins.toLocaleString()} coins credited: ${params.reason}`
            : `${params.deltaCoins.toLocaleString()} coins deducted: ${params.reason}`,
      });

      txResults.push({ uid: targetUid, coins: nextCoins });
    }

    await tx.insert(auditLogs).values({
      actorUid: params.adminUid,
      actorRole: params.adminRole,
      action: params.deltaCoins > 0 ? 'admin_credit_coins' : 'admin_deduct_coins',
      targetType: 'wallet',
      targetId: params.targetUids.join(','),
      details: { deltaCoins: params.deltaCoins, count: params.targetUids.length, reason: params.reason },
    });

    return txResults;
  });

  for (const r of results) {
    invalidateUserViewCache(r.uid);
  }
  return results;
}

// =========================================================================
// GIFTING, CHARM, VIP POINTS PROGRESSION & TOP 50 RANKINGS
// =========================================================================
export const ROOM_BACKGROUND_UNLOCK_THRESHOLDS: Array<{ id: string; minLevel: number; ambiance: string; name: string }> =
  CURATED_ROOM_BACKGROUNDS_18.map((bg) => ({
    id: bg.id,
    minLevel: bg.minRoomLevel,
    ambiance: bg.ambiance,
    name: bg.name,
  }));

export function isRoomBackgroundAllowedForLevel(bgId: string, roomLevel: number): boolean {
  const normalized = normalizeRoomBgIdRepo(bgId);
  const rule = ROOM_BACKGROUND_UNLOCK_THRESHOLDS.find((r) => r.id === normalized);
  return rule ? roomLevel >= rule.minLevel : true;
}

export function computeRoomLevelFromCumulativeExp(
  cumulativeExp: number,
  currentLevel = 1,
  levelRows?: Array<{ level: number; requiredExp: number }>
): number {
  const table =
    levelRows && levelRows.length > 0
      ? [...levelRows].sort((a, b) => a.level - b.level)
      : ROOM_LEVEL_CONFIGS_SEED.map((r) => ({ level: r.level, requiredExp: r.requiredExp }));
  let computed = Math.max(1, Math.min(30, Math.floor(Number(currentLevel || 1))));
  const exp = Math.max(0, Number(cumulativeExp || 0));
  for (const row of table) {
    if (exp >= Number(row.requiredExp) && row.level > computed) {
      computed = row.level;
    }
  }
  return Math.max(1, Math.min(30, computed));
}

function getNextExpNeededForRoomLevel(level: number): number {
  const nextLvl = Math.min(30, Math.max(2, Math.floor(level) + 1));
  const row = ROOM_LEVEL_CONFIGS_SEED.find((r) => r.level === nextLvl);
  return row ? row.requiredExp : ROOM_LEVEL_CONFIGS_SEED[ROOM_LEVEL_CONFIGS_SEED.length - 1].requiredExp;
}

export async function getGiftAnimationDurations(): Promise<Record<string, number>> {
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'gift_animation_durations'));
  const raw = (row?.value as Record<string, unknown>) || {};
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    const n = Number(v);
    if (Number.isFinite(n) && n >= 1000 && n <= 60000) {
      result[k] = Math.max(7000, Math.min(60000, Math.round(n)));
    }
  }
  return result;
}

export async function setGiftAnimationDuration(giftId: string, durationMs: number): Promise<number> {
  const clamped = Math.max(7000, Math.min(60000, Math.round(durationMs)));
  const current = await getGiftAnimationDurations();
  const next = { ...current, [giftId]: clamped };
  await db
    .insert(platformSettings)
    .values({ key: 'gift_animation_durations', value: next, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: { value: next, updatedAt: new Date() },
    });
  return clamped;
}

export type GiftCategoryValue = 'standard' | 'ring' | 'vip' | 'super';

export interface GiftAccessConfig {
  vipLevel: number; // 1..20 for VIP gifts; 0 for non-VIP
  minVipLevel: number; // optional min VIP level for Super Gifts (0 = any)
  fullScreenAnimation: boolean;
  allowedUserUids: string[]; // optional whitelist of UIDs/PublicIDs for Super Gifts
}

export async function getGiftCategories(): Promise<Record<string, GiftCategoryValue>> {
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'gift_categories'));
  const raw = (row?.value as Record<string, unknown>) || {};
  const result: Record<string, GiftCategoryValue> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v === 'ring' || v === 'vip' || v === 'super') {
      result[k] = v;
    } else {
      result[k] = 'standard';
    }
  }
  return result;
}

export async function setGiftCategory(
  giftId: string,
  category: GiftCategoryValue
): Promise<GiftCategoryValue> {
  const normalized: GiftCategoryValue =
    category === 'ring' || category === 'vip' || category === 'super' ? category : 'standard';
  const current = await getGiftCategories();
  const next = { ...current, [giftId]: normalized };
  await db
    .insert(platformSettings)
    .values({ key: 'gift_categories', value: next, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: { value: next, updatedAt: new Date() },
    });
  return normalized;
}

export interface GiftCashbackConfig {
  enabled: boolean;
  minReturnPct: number; // e.g. 15% of gift cost
  maxReturnPct: number; // e.g. 70% of gift cost
  highReturnMinPct: number; // e.g. 75% (e.g. >15K on 20K)
  highReturnMaxPct: number; // e.g. 92% (strictly < 100%)
  highReturnChancePct: number; // e.g. 22% base chance
  highReturnEveryNGifts: number; // e.g. 3 => boosted window every ~2-3 eligible gifts
  dailyUserCapCoins: number; // 0 = unlimited
  dailyGlobalBudgetCoins: number; // 0 = unlimited
  disabledGiftIds: string[];
  updatedAt?: string | null;
}

export const DEFAULT_GIFT_CASHBACK_CONFIG: GiftCashbackConfig = {
  enabled: true,
  minReturnPct: 15,
  maxReturnPct: 70,
  highReturnMinPct: 75,
  highReturnMaxPct: 90,
  highReturnChancePct: 28,
  highReturnEveryNGifts: 3,
  dailyUserCapCoins: 5_000_000,
  dailyGlobalBudgetCoins: 100_000_000,
  disabledGiftIds: [],
  updatedAt: null,
};

export async function getGiftCashbackConfig(): Promise<GiftCashbackConfig> {
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'gift_cashback_config'))
    .limit(1);
  const raw = (row?.value || {}) as Partial<GiftCashbackConfig>;
  const minReturnPct = Math.max(0, Math.min(80, Number(raw.minReturnPct ?? DEFAULT_GIFT_CASHBACK_CONFIG.minReturnPct)));
  const maxReturnPct = Math.max(minReturnPct, Math.min(95, Number(raw.maxReturnPct ?? DEFAULT_GIFT_CASHBACK_CONFIG.maxReturnPct)));
  const highReturnMinPct = Math.max(minReturnPct, Math.min(95, Number(raw.highReturnMinPct ?? DEFAULT_GIFT_CASHBACK_CONFIG.highReturnMinPct)));
  const highReturnMaxPct = Math.max(highReturnMinPct, Math.min(98, Number(raw.highReturnMaxPct ?? DEFAULT_GIFT_CASHBACK_CONFIG.highReturnMaxPct)));
  return {
    enabled: raw.enabled !== false,
    minReturnPct,
    maxReturnPct,
    highReturnMinPct,
    highReturnMaxPct,
    highReturnChancePct: Math.max(0, Math.min(100, Number(raw.highReturnChancePct ?? DEFAULT_GIFT_CASHBACK_CONFIG.highReturnChancePct))),
    highReturnEveryNGifts: Math.max(1, Math.min(20, Math.floor(Number(raw.highReturnEveryNGifts ?? DEFAULT_GIFT_CASHBACK_CONFIG.highReturnEveryNGifts)))),
    dailyUserCapCoins: Math.max(0, Math.floor(Number(raw.dailyUserCapCoins ?? DEFAULT_GIFT_CASHBACK_CONFIG.dailyUserCapCoins))),
    dailyGlobalBudgetCoins: Math.max(0, Math.floor(Number(raw.dailyGlobalBudgetCoins ?? DEFAULT_GIFT_CASHBACK_CONFIG.dailyGlobalBudgetCoins))),
    disabledGiftIds: Array.isArray(raw.disabledGiftIds) ? Array.from(new Set(raw.disabledGiftIds.map(String))) : [],
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
  };
}

export async function updateGiftCashbackConfig(patch: Partial<GiftCashbackConfig>): Promise<GiftCashbackConfig> {
  const current = await getGiftCashbackConfig();
  const minReturnPct = Math.max(0, Math.min(80, Number(patch.minReturnPct ?? current.minReturnPct)));
  const maxReturnPct = Math.max(minReturnPct, Math.min(95, Number(patch.maxReturnPct ?? current.maxReturnPct)));
  const highReturnMinPct = Math.max(minReturnPct, Math.min(95, Number(patch.highReturnMinPct ?? current.highReturnMinPct)));
  const highReturnMaxPct = Math.max(highReturnMinPct, Math.min(98, Number(patch.highReturnMaxPct ?? current.highReturnMaxPct)));
  const next: GiftCashbackConfig = {
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled,
    minReturnPct,
    maxReturnPct,
    highReturnMinPct,
    highReturnMaxPct,
    highReturnChancePct: Math.max(0, Math.min(100, Number(patch.highReturnChancePct ?? current.highReturnChancePct))),
    highReturnEveryNGifts: Math.max(1, Math.min(20, Math.floor(Number(patch.highReturnEveryNGifts ?? current.highReturnEveryNGifts)))),
    dailyUserCapCoins: Math.max(0, Math.floor(Number(patch.dailyUserCapCoins ?? current.dailyUserCapCoins))),
    dailyGlobalBudgetCoins: Math.max(0, Math.floor(Number(patch.dailyGlobalBudgetCoins ?? current.dailyGlobalBudgetCoins))),
    disabledGiftIds: Array.isArray(patch.disabledGiftIds)
      ? Array.from(new Set(patch.disabledGiftIds.map(String)))
      : current.disabledGiftIds,
    updatedAt: new Date().toISOString(),
  };
  await db
    .insert(platformSettings)
    .values({ key: 'gift_cashback_config', value: next as unknown as Record<string, unknown>, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: { value: next as unknown as Record<string, unknown>, updatedAt: new Date() },
    });
  return next;
}

export async function getGiftAccessConfigs(): Promise<Record<string, GiftAccessConfig>> {
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'gift_access_configs'));
  const raw = (row?.value as Record<string, Record<string, unknown>>) || {};
  const result: Record<string, GiftAccessConfig> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!v || typeof v !== 'object') continue;
    const vipLevel = Math.max(0, Math.min(20, Math.floor(Number(v.vipLevel ?? 0))));
    const minVipLevel = Math.max(0, Math.min(20, Math.floor(Number(v.minVipLevel ?? 0))));
    const fullScreenAnimation = Boolean(v.fullScreenAnimation);
    const allowedUserUids = Array.isArray(v.allowedUserUids)
      ? Array.from(
          new Set(
            v.allowedUserUids
              .map((u) => String(u || '').trim())
              .filter(Boolean)
          )
        ).slice(0, 100)
      : [];
    result[k] = { vipLevel, minVipLevel, fullScreenAnimation, allowedUserUids };
  }
  return result;
}

export async function setGiftAccessConfig(
  giftId: string,
  config: Partial<GiftAccessConfig>
): Promise<GiftAccessConfig> {
  const current = await getGiftAccessConfigs();
  const normalized: GiftAccessConfig = {
    vipLevel: Math.max(0, Math.min(20, Math.floor(Number(config.vipLevel ?? 0)))),
    minVipLevel: Math.max(0, Math.min(20, Math.floor(Number(config.minVipLevel ?? 0)))),
    fullScreenAnimation: Boolean(config.fullScreenAnimation),
    allowedUserUids: Array.isArray(config.allowedUserUids)
      ? Array.from(
          new Set(
            config.allowedUserUids
              .map((u) => String(u || '').trim())
              .filter(Boolean)
          )
        ).slice(0, 100)
      : [],
  };
  const next = { ...current, [giftId]: normalized };
  await db
    .insert(platformSettings)
    .values({ key: 'gift_access_configs', value: next, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: { value: next, updatedAt: new Date() },
    });
  return normalized;
}

export async function getUserContributionTotals(
  userUid: string,
  now = new Date()
): Promise<{ daily: number; weekly: number; total: number }> {
  const utcDayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const utcDayOfWeek = now.getUTCDay() || 7;
  const utcWeekStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (utcDayOfWeek - 1))
  );

  const res = await pool.query<{ daily: string; weekly: string; total: string }>(
    `SELECT
       COALESCE(SUM(CASE WHEN created_at >= $2 THEN coins_spent ELSE 0 END), 0)::text AS daily,
       COALESCE(SUM(CASE WHEN created_at >= $3 THEN coins_spent ELSE 0 END), 0)::text AS weekly,
       COALESCE(SUM(coins_spent), 0)::text AS total
     FROM gift_transactions
     WHERE sender_uid = $1`,
    [userUid, utcDayStart.toISOString(), utcWeekStart.toISOString()]
  );
  const row = res.rows[0];
  return {
    daily: Math.max(0, Number(row?.daily ?? 0)),
    weekly: Math.max(0, Number(row?.weekly ?? 0)),
    total: Math.max(0, Number(row?.total ?? 0)),
  };
}

export interface RoomContributionRow {
  rank: number;
  uid: string;
  publicId: string;
  name: string;
  photoUrl?: string | null;
  equippedFrameId?: string | null;
  gender: 'Male' | 'Female' | 'Other';
  vipLevel: number;
  charmLevel: number;
  amount: number;
  isOfficialAdmin?: boolean;
}

export async function getRoomContributionLeaderboards(
  roomIdOrCode: string,
  now = new Date()
): Promise<{
  roomId: string;
  daily: RoomContributionRow[];
  weekly: RoomContributionRow[];
  total: RoomContributionRow[];
}> {
  const [room] = await db
    .select({ id: voiceRooms.id })
    .from(voiceRooms)
    .where(or(eq(voiceRooms.id, roomIdOrCode), eq(voiceRooms.roomCode, roomIdOrCode)))
    .limit(1);
  const targetRoomId = room?.id || roomIdOrCode;
  const utcDayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const utcDayOfWeek = now.getUTCDay() || 7;
  const utcWeekStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (utcDayOfWeek - 1))
  );

  const agg = await pool.query<{
    sender_uid: string;
    daily_coins: string;
    weekly_coins: string;
    total_coins: string;
  }>(
    `SELECT
       sender_uid,
       COALESCE(SUM(CASE WHEN created_at >= $2 THEN coins_spent ELSE 0 END), 0)::text AS daily_coins,
       COALESCE(SUM(CASE WHEN created_at >= $3 THEN coins_spent ELSE 0 END), 0)::text AS weekly_coins,
       COALESCE(SUM(coins_spent), 0)::text AS total_coins
     FROM gift_transactions
     WHERE room_id = $1
     GROUP BY sender_uid`,
    [targetRoomId, utcDayStart.toISOString(), utcWeekStart.toISOString()]
  );

  const uids = agg.rows.map((r) => r.sender_uid).filter(Boolean);
  if (uids.length === 0) {
    return { roomId: targetRoomId, daily: [], weekly: [], total: [] };
  }

  const [userRows, profileRows, vipRows, charmRows, validFrames] = await Promise.all([
    db
      .select({ uid: users.uid, publicId: users.publicId, role: users.role })
      .from(users)
      .where(inArray(users.uid, uids)),
    db
      .select({
        userUid: profiles.userUid,
        displayName: profiles.displayName,
        photoUrl: profiles.photoUrl,
        equippedFrameId: profiles.equippedFrameId,
        gender: profiles.gender,
      })
      .from(profiles)
      .where(inArray(profiles.userUid, uids)),
    db
      .select({
        userUid: vipMemberships.userUid,
        vipLevel: vipMemberships.vipLevel,
        vipStatus: vipMemberships.vipStatus,
        expiresAt: vipMemberships.expiresAt,
      })
      .from(vipMemberships)
      .where(inArray(vipMemberships.userUid, uids)),
    db
      .select({
        userUid: charmRecords.userUid,
        total: sql<number>`COALESCE(SUM(${charmRecords.delta}), 0)`,
      })
      .from(charmRecords)
      .where(inArray(charmRecords.userUid, uids))
      .groupBy(charmRecords.userUid),
    resolveValidFramesForUids(uids),
  ]);

  const userMap = new Map(userRows.map((u) => [u.uid, u]));
  const profMap = new Map(profileRows.map((p) => [p.userUid, p]));
  const vipMap = new Map(vipRows.map((v) => [v.userUid, v]));
  const charmMap = new Map(charmRows.map((c) => [c.userUid, Number(c.total ?? 0)]));

  const buildList = (field: 'daily_coins' | 'weekly_coins' | 'total_coins'): RoomContributionRow[] =>
    agg.rows
      .map((r) => {
        const amount = Math.max(0, Number(r[field] ?? 0));
        const u = userMap.get(r.sender_uid);
        const p = profMap.get(r.sender_uid);
        const v = vipMap.get(r.sender_uid);
        const activeVip =
          v?.vipStatus === 'active' && (!v.expiresAt || v.expiresAt.getTime() > now.getTime())
            ? Math.max(1, Math.min(MAX_VIP_LEVEL, Number(v.vipLevel ?? 1)))
            : 0;
        const genderRaw = p?.gender;
        const gender: 'Male' | 'Female' | 'Other' =
          genderRaw === 'Female' || genderRaw === 'Other' ? genderRaw : 'Male';
        const verifiedFrame =
          p?.equippedFrameId && validFrames.has(`${r.sender_uid}:${p.equippedFrameId}`)
            ? p.equippedFrameId
            : null;
        return {
          rank: 0,
          uid: u?.publicId || r.sender_uid,
          publicId: u?.publicId || r.sender_uid,
          name: p?.displayName || `Player ${u?.publicId || ''}`.trim(),
          photoUrl: p?.photoUrl || null,
          equippedFrameId: verifiedFrame,
          gender,
          vipLevel: activeVip,
          charmLevel: computeCharmLevelFromPoints(charmMap.get(r.sender_uid) ?? 0),
          amount,
          isOfficialAdmin: isSuperAdminRole(u?.role),
        };
      })
      .filter((entry) => entry.amount > 0)
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 50)
      .map((entry, idx) => ({ ...entry, rank: idx + 1 }));

  return {
    roomId: targetRoomId,
    daily: buildList('daily_coins'),
    weekly: buildList('weekly_coins'),
    total: buildList('total_coins'),
  };
}

export async function sendGiftAtomic(params: {
  senderUid: string;
  recipientUid: string;
  giftId: string;
  quantity: number;
  roomId?: string;
  customMessage?: string;
  idempotencyKey?: string;
  usePackageItem?: boolean;
  packageItemId?: string;
  now?: Date;
}) {
  await ensureSeedData();
  const qty = Math.max(1, Math.min(999, Math.floor(params.quantity)));
  const now = params.now || new Date();
  const usePackageItem = Boolean(params.usePackageItem);
  const cleanIdempotency = params.idempotencyKey
    ? String(params.idempotencyKey).trim().slice(0, 120)
    : undefined;

  const [durationsMap, categoriesMap, accessConfigsMap, appCfg, cashbackCfg] = await Promise.all([
    getGiftAnimationDurations(),
    getGiftCategories(),
    getGiftAccessConfigs(),
    getAppConfig(),
    getGiftCashbackConfig(),
  ]);

  let recipientInternalUid: string | null = null;
  const giftResult = await db.transaction(async (tx) => {
    let [gift] = await tx
      .select()
      .from(gifts)
      .where(and(eq(gifts.id, params.giftId), eq(gifts.active, true)));
    if (!gift && usePackageItem) {
      const lookupItemId = params.packageItemId || params.giftId;
      const [shopRow] = await tx
        .select()
        .from(shopItems)
        .where(eq(shopItems.id, lookupItemId))
        .limit(1);
      if (shopRow && (shopRow.category === 'ring' || shopRow.category === 'gift')) {
        gift = {
          id: shopRow.id,
          name: shopRow.name,
          cost: Number(shopRow.priceCoins ?? 0),
          charmValue: Math.max(100, Math.round(Number(shopRow.priceCoins ?? 0) * 0.25)),
          randomCoinsMin: 0,
          randomCoinsMax: 0,
          rarity: 'Legendary',
          icon: '💍',
          emoji: '💍',
          accentColor: shopRow.previewColor || '#EC4899',
          artworkUrl: shopRow.imageUrl || null,
          animationVideoUrl: null,
          soundUrl: null,
          bannerText: `${shopRow.name} Ring Gift`,
          active: true,
          sortOrder: Number(shopRow.sortOrder ?? 999),
          createdAt: shopRow.createdAt ?? now,
          updatedAt: shopRow.updatedAt ?? now,
        } as typeof gift;
      }
    }
    if (!gift) throw new Error('UNKNOWN_GIFT');

    const animationDurationMs = Math.max(7000, durationsMap[gift.id] ?? 7000);
    const category: GiftCategoryValue =
      categoriesMap[gift.id] ??
      (gift.id.startsWith('ring-gift-') || gift.id.startsWith('ring-') ? 'ring' : 'standard');
    const accessCfg: GiftAccessConfig = accessConfigsMap[gift.id] ?? {
      vipLevel: category === 'vip' ? 1 : 0,
      minVipLevel: 0,
      fullScreenAnimation: category === 'super',
      allowedUserUids: [],
    };
    const enrichedGift = {
      ...gift,
      animationDurationMs,
      category,
      vipLevel: accessCfg.vipLevel,
      minVipLevel: accessCfg.minVipLevel,
      fullScreenAnimation: accessCfg.fullScreenAnimation,
      allowedUserUids: accessCfg.allowedUserUids,
    };

    // Authoritative server-side VIP & Super Gift eligibility verification (never trust client VIP claims)
    if (category === 'vip' || category === 'super') {
      const [[senderUserRow], [senderVipRow]] = await Promise.all([
        tx
          .select({ uid: users.uid, publicId: users.publicId, role: users.role })
          .from(users)
          .where(eq(users.uid, params.senderUid))
          .limit(1),
        tx
          .select({ vipLevel: vipMemberships.vipLevel, expiresAt: vipMemberships.expiresAt })
          .from(vipMemberships)
          .where(eq(vipMemberships.userUid, params.senderUid))
          .limit(1),
      ]);
      const isActiveVip = Boolean(
        senderVipRow?.expiresAt && new Date(senderVipRow.expiresAt).getTime() > now.getTime()
      );
      const senderEffectiveVip = isActiveVip ? Math.max(0, Number(senderVipRow?.vipLevel ?? 0)) : 0;
      const senderIsSuperAdmin = isSuperAdminRole(senderUserRow?.role);

      if (category === 'vip') {
        const requiredVip = Math.max(1, Math.min(20, Number(accessCfg.vipLevel || 1)));
        if (senderEffectiveVip < requiredVip) {
          throw new Error(`VIP_LEVEL_REQUIRED:${requiredVip}`);
        }
      } else if (category === 'super' && !senderIsSuperAdmin) {
        const requiredMinVip = Math.max(0, Math.min(20, Number(accessCfg.minVipLevel || 0)));
        if (requiredMinVip > 0 && senderEffectiveVip < requiredMinVip) {
          throw new Error(`VIP_LEVEL_REQUIRED:${requiredMinVip}`);
        }
        if (accessCfg.allowedUserUids.length > 0) {
          const allowedSet = new Set(accessCfg.allowedUserUids.map((u) => u.toLowerCase()));
          const matchesUid = allowedSet.has(params.senderUid.toLowerCase());
          const matchesPublicId = senderUserRow?.publicId
            ? allowedSet.has(String(senderUserRow.publicId).toLowerCase())
            : false;
          if (!matchesUid && !matchesPublicId) {
            throw new Error('SUPER_GIFT_RESTRICTED');
          }
        }
      }
    }

    if (cleanIdempotency) {
      const [existingWalletTx] = await tx
        .select()
        .from(walletTransactions)
        .where(
          and(
            eq(walletTransactions.userUid, params.senderUid),
            eq(walletTransactions.idempotencyKey, cleanIdempotency)
          )
        )
        .limit(1);
      if (existingWalletTx) {
        const [existingGiftTx] = existingWalletTx.referenceId
          ? await tx
              .select()
              .from(giftTransactions)
              .where(eq(giftTransactions.txId, existingWalletTx.referenceId))
              .limit(1)
          : [];
        const returnTxKey = existingGiftTx?.txId
          ? `gift-return:${existingGiftTx.txId}:${params.senderUid}`
          : null;
        const [existingReturnTx] = returnTxKey
          ? await tx
              .select({ amount: walletTransactions.amount })
              .from(walletTransactions)
              .where(
                and(
                  eq(walletTransactions.userUid, params.senderUid),
                  eq(walletTransactions.idempotencyKey, returnTxKey)
                )
              )
              .limit(1)
          : [];
        return {
          deduplicated: true,
          txId: existingGiftTx?.txId || existingWalletTx.referenceId || existingWalletTx.txId,
          gift: enrichedGift,
          quantity: Number(existingGiftTx?.quantity ?? qty),
          coinsSpent: Number(existingGiftTx?.coinsSpent ?? gift.cost * qty),
          charmAwarded: Number(existingGiftTx?.charmAwarded ?? gift.charmValue * qty),
          bonusCoins: Number(existingReturnTx?.amount ?? 0),
          vipPointsEarned: Number(existingGiftTx?.vipGrowthAwarded ?? 0),
          roomState: null as {
            id: string;
            roomLevel: number;
            roomXp: number;
            bgThemeId: string;
            expGained: number;
            leveledUp: boolean;
            unlockedBgId: string | null;
            userRoomPts?: Record<string, number>;
          } | null,
          roomXpResult: null as {
            roomId: string;
            roomName: string;
            oldLevel: number;
            roomLevel: number;
            roomXp: number;
            nextLevelRequiredExp: number;
            bgThemeId: string;
            leveledUp: boolean;
            unlockedBackgrounds: string[];
            unlockedBenefits: string[];
            levelUpAnimationUrl: string | null;
            addedXp: number;
          } | null,
          ptsResult: null as {
            awardedPts: number;
            totalUserPts: number;
            roomTotalPts: number;
          } | null,
          ptsAwarded: 0,
        };
      }
    }

    const totalCost = gift.cost * qty;
    const totalCharm = gift.charmValue * qty;
    // Server-controlled proportional Random Coin Return:
    // - Always strictly less than totalCost (0 if totalCost <= 1 or package gift).
    // - Respects admin config (enabled/disabled, eligible gifts, daily user cap, global daily budget).
    // - High-return opportunity boosted every ~highReturnEveryNGifts (default 3) eligible gifts.
    const hardReturnMax = Math.max(0, totalCost - 1);
    let rewardCoins = 0;
    const giftEligibleForCashback =
      !usePackageItem &&
      hardReturnMax > 0 &&
      cashbackCfg.enabled &&
      !cashbackCfg.disabledGiftIds.includes(gift.id) &&
      (gift.randomCoinsMax > 0 || totalCost >= 100);

    if (giftEligibleForCashback) {
      const startOfUtcDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      const [[userDailyRow], [globalDailyRow], [userGiftCountRow]] = await Promise.all([
        tx
          .select({ total: sql<number>`COALESCE(SUM(${walletTransactions.amount}), 0)` })
          .from(walletTransactions)
          .where(
            and(
              eq(walletTransactions.userUid, params.senderUid),
              eq(walletTransactions.type, 'gift_return_bonus'),
              gte(walletTransactions.createdAt, startOfUtcDay)
            )
          ),
        cashbackCfg.dailyGlobalBudgetCoins > 0
          ? tx
              .select({ total: sql<number>`COALESCE(SUM(${walletTransactions.amount}), 0)` })
              .from(walletTransactions)
              .where(
                and(
                  eq(walletTransactions.type, 'gift_return_bonus'),
                  gte(walletTransactions.createdAt, startOfUtcDay)
                )
              )
          : Promise.resolve([{ total: 0 }]),
        tx
          .select({ cnt: sql<number>`COUNT(*)` })
          .from(giftTransactions)
          .where(
            and(
              eq(giftTransactions.senderUid, params.senderUid),
              gte(giftTransactions.createdAt, startOfUtcDay)
            )
          ),
      ]);

      const userDailyUsed = Number(userDailyRow?.total ?? 0);
      const globalDailyUsed = Number(globalDailyRow?.total ?? 0);
      const userRemainingCap =
        cashbackCfg.dailyUserCapCoins > 0
          ? Math.max(0, cashbackCfg.dailyUserCapCoins - userDailyUsed)
          : hardReturnMax;
      const globalRemainingBudget =
        cashbackCfg.dailyGlobalBudgetCoins > 0
          ? Math.max(0, cashbackCfg.dailyGlobalBudgetCoins - globalDailyUsed)
          : hardReturnMax;
      const effectiveMaxAllowed = Math.min(hardReturnMax, userRemainingCap, globalRemainingBudget);

      if (effectiveMaxAllowed > 0) {
        const giftSeqToday = Number(userGiftCountRow?.cnt ?? 0) + 1;
        const isHighWindow =
          cashbackCfg.highReturnEveryNGifts > 0 &&
          giftSeqToday % cashbackCfg.highReturnEveryNGifts === 0;
        const roll = crypto.randomInt(0, 100);
        const triggersHighReturn =
          roll < (isHighWindow ? Math.min(95, cashbackCfg.highReturnChancePct + 35) : cashbackCfg.highReturnChancePct);

        if (triggersHighReturn) {
          const pctMin = cashbackCfg.highReturnMinPct;
          const pctMax = cashbackCfg.highReturnMaxPct;
          const chosenPct = pctMin + crypto.randomInt(0, Math.max(1, Math.round(pctMax - pctMin) + 1));
          rewardCoins = Math.round((totalCost * chosenPct) / 100);
        } else {
          const baseMin = Math.round((totalCost * cashbackCfg.minReturnPct) / 100);
          const baseMax = Math.round((totalCost * cashbackCfg.maxReturnPct) / 100);
          // Favor natural mid/lower proportional tiers (e.g. 3K/5K/8K/10K/14K on 20K)
          const lo = Math.min(effectiveMaxAllowed, Math.max(0, baseMin));
          const hi = Math.min(effectiveMaxAllowed, Math.max(lo, baseMax));
          rewardCoins = lo + crypto.randomInt(0, Math.max(1, hi - lo + 1));
        }
        // Respect per-gift configured max if explicitly smaller than proportional ceiling only when cashback disabled;
        // otherwise keep strictly below totalCost and within caps.
        rewardCoins = Math.max(0, Math.min(effectiveMaxAllowed, rewardCoins));
      }
    } else if (hardReturnMax > 0 && !usePackageItem && gift.randomCoinsMax > 0) {
      const scaledMin = Math.min(hardReturnMax, Math.max(0, Math.floor(gift.randomCoinsMin * qty)));
      const scaledMax = Math.min(
        hardReturnMax,
        Math.max(scaledMin, Math.floor(gift.randomCoinsMax * qty))
      );
      const span = Math.max(0, scaledMax - scaledMin);
      rewardCoins =
        span === 0
          ? scaledMin
          : scaledMin + crypto.randomInt(0, Math.max(1, Math.floor(span * 0.35) + 1));
      rewardCoins = Math.max(0, Math.min(hardReturnMax, rewardCoins));
    }

    // Resolve recipient if publicId or uid exists in users table
    const [realRecipient] = await tx
      .select({ uid: users.uid })
      .from(users)
      .where(or(eq(users.uid, params.recipientUid), eq(users.publicId, params.recipientUid)));
    recipientInternalUid = realRecipient?.uid || null;

    const [senderUserRow] = await tx
      .select({ publicId: users.publicId })
      .from(users)
      .where(eq(users.uid, params.senderUid))
      .limit(1);
    const senderPublicId = senderUserRow?.publicId || params.senderUid;

    const lockUids =
      realRecipient && realRecipient.uid !== params.senderUid
        ? [params.senderUid, realRecipient.uid].sort()
        : [params.senderUid];
    const walletRows = await tx
      .select()
      .from(wallets)
      .where(inArray(wallets.userUid, lockUids))
      .orderBy(asc(wallets.userUid))
      .for('update');

    const senderWallet = walletRows.find((w) => w.userUid === params.senderUid);
    if (senderWallet?.isFrozen) {
      throw new Error('WALLET_FROZEN: Your wallet is currently frozen by Admin moderation.');
    }
    // Package Item / Owned Ring Single-Source Deduction (0 extra coin charge)
    let consumedPackageItemId: string | null = null;
    if (usePackageItem) {
      const candidateItemIds = new Set<string>();
      if (params.packageItemId) candidateItemIds.add(params.packageItemId);
      candidateItemIds.add(gift.id);
      if (gift.id.startsWith('ring-gift-')) {
        candidateItemIds.add(gift.id.replace(/^ring-gift-/, 'ring-'));
      } else if (gift.id.startsWith('ring-')) {
        candidateItemIds.add(gift.id);
      }
      const invCandidates = await tx
        .select()
        .from(userInventory)
        .where(
          and(
            eq(userInventory.userUid, params.senderUid),
            inArray(userInventory.itemId, Array.from(candidateItemIds))
          )
        )
        .for('update');
      const ownedPkgRow = invCandidates.find(
        (r) =>
          Number(r.quantity ?? 1) >= qty &&
          (!r.expiresAt || new Date(r.expiresAt).getTime() > now.getTime())
      );
      if (!ownedPkgRow) {
        throw new Error('INSUFFICIENT_PACKAGE_ITEM: You do not have enough of this item in your Package.');
      }
      const pkgCategory = String(ownedPkgRow.category || '').toLowerCase();
      if (
        pkgCategory === 'ring' ||
        ownedPkgRow.itemId.startsWith('ring-') ||
        ownedPkgRow.itemId.startsWith('ring-gift-') ||
        gift.id.startsWith('ring-') ||
        ['frame', 'badge', 'entry', 'title', 'bubble', 'relationship_tag', 'seat_frame', 'background'].includes(pkgCategory)
      ) {
        throw new Error('PACKAGE_GIFT_ONLY: Rings and cosmetic items cannot be sent from the Gift Package tab.');
      }
      consumedPackageItemId = ownedPkgRow.itemId;
      const remainingQty = Math.max(0, Number(ownedPkgRow.quantity ?? 1) - qty);
      if (remainingQty <= 0) {
        await tx
          .delete(userInventory)
          .where(
            and(
              eq(userInventory.userUid, params.senderUid),
              eq(userInventory.itemId, ownedPkgRow.itemId)
            )
          );
        if (ownedPkgRow.category === 'ring') {
          await tx
            .update(profiles)
            .set({ equippedRingId: null, updatedAt: now })
            .where(
              and(
                eq(profiles.userUid, params.senderUid),
                eq(profiles.equippedRingId, ownedPkgRow.itemId)
              )
            );
        }
      } else {
        await tx
          .update(userInventory)
          .set({
            quantity: remainingQty,
            ...(ownedPkgRow.category === 'ring'
              ? { cpUsesRemaining: Math.max(0, Number(ownedPkgRow.cpUsesRemaining ?? 1) - qty) }
              : {}),
          })
          .where(
            and(
              eq(userInventory.userUid, params.senderUid),
              eq(userInventory.itemId, ownedPkgRow.itemId)
            )
          );
      }
      // Credit gifted ring into recipient's inventory when sending an owned ring
      if (realRecipient && realRecipient.uid !== params.senderUid && ownedPkgRow.category === 'ring') {
        await tx
          .insert(userInventory)
          .values({
            userUid: realRecipient.uid,
            itemId: ownedPkgRow.itemId,
            category: 'ring',
            quantity: qty,
            purchasedAt: now,
            expiresAt: ownedPkgRow.expiresAt ?? null,
            cpUsesRemaining: qty,
            cpConsumedCount: 0,
          })
          .onConflictDoUpdate({
            target: [userInventory.userUid, userInventory.itemId],
            set: {
              quantity: sql`COALESCE(${userInventory.quantity}, 0) + ${qty}`,
              cpUsesRemaining: sql`COALESCE(${userInventory.cpUsesRemaining}, 0) + ${qty}`,
            },
          });
      }
    }

    const walletChargeCoins = usePackageItem ? 0 : totalCost;
    const effectiveRewardCoins = usePackageItem ? 0 : rewardCoins;
    if (!usePackageItem && (!senderWallet || Number(senderWallet.coins) < walletChargeCoins)) {
      throw new Error('INSUFFICIENT_COINS');
    }

    // Sync sender VIP status/decay before checking eligibility for VIP progression points
    await syncUserVipAndDecay(params.senderUid, now, tx);
    const [senderVip] = await tx
      .select()
      .from(vipMemberships)
      .where(eq(vipMemberships.userUid, params.senderUid))
      .for('update');

    const txId = `GFT-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const currentSenderCoins = Number(senderWallet?.coins ?? 0);
    const coinsAfterSpend = currentSenderCoins - walletChargeCoins;
    const nextSenderCoins = coinsAfterSpend + effectiveRewardCoins;

    if (!usePackageItem) {
      await tx
        .update(wallets)
        .set({
          coins: nextSenderCoins,
          totalSpentCoins: Number(senderWallet!.totalSpentCoins) + walletChargeCoins,
          totalReceivedCoins: Number(senderWallet!.totalReceivedCoins) + effectiveRewardCoins,
          updatedAt: now,
        })
        .where(eq(wallets.userUid, params.senderUid));
    }

    await tx.insert(walletTransactions).values({
      txId: `TX-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
      userUid: params.senderUid,
      type: 'gift_spend',
      amount: -walletChargeCoins,
      balanceAfter: coinsAfterSpend,
      referenceType: usePackageItem ? 'package_gift' : 'gift',
      referenceId: txId,
      idempotencyKey: cleanIdempotency || `gift-spend-${txId}`,
      description: usePackageItem
        ? `Sent ${qty}x ${gift.name} from Package (${consumedPackageItemId}) to ${params.recipientUid}`
        : `Sent ${qty}x ${gift.name} to ${params.recipientUid}`,
    });

    // Credit return coins strictly to the SENDER with unique transaction-level idempotency
    if (effectiveRewardCoins > 0) {
      await tx
        .insert(walletTransactions)
        .values({
          txId: `TX-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
          userUid: params.senderUid,
          type: 'gift_return_bonus',
          amount: effectiveRewardCoins,
          balanceAfter: nextSenderCoins,
          referenceType: 'gift',
          referenceId: txId,
          idempotencyKey: `gift-return:${txId}:${params.senderUid}`,
          description: `Gift return coins (+${effectiveRewardCoins.toLocaleString()}) from ${qty}x ${gift.name}`,
        })
        .onConflictDoNothing();
    }

    // Eligible gifting earns 1 VIP point per 100 coins ONLY if sender already has an active paid VIP subscription
    const senderHasActiveVip =
      senderVip?.vipStatus === 'active' &&
      (!senderVip.expiresAt || senderVip.expiresAt.getTime() > now.getTime());
    const vipPointsEarned = !usePackageItem && senderHasActiveVip ? Math.floor(walletChargeCoins / 100) : 0;
    const prevVipLevel = senderHasActiveVip ? Math.max(0, Number(senderVip?.vipLevel ?? 0)) : 0;
    let vipUpgradedFrom = prevVipLevel;
    let vipUpgradedTo = prevVipLevel;

    if (vipPointsEarned > 0 && senderVip) {
      const nextGrowth = Math.max(0, Number(senderVip.vipGrowth ?? 0)) + vipPointsEarned;
      const nextVipLevel = Math.max(1, computeVipLevelFromPoints(nextGrowth));
      vipUpgradedTo = nextVipLevel;
      await tx
        .update(vipMemberships)
        .set({
          vipGrowth: nextGrowth,
          vipLevel: nextVipLevel,
          planLabel: `VIP ${nextVipLevel}`,
          updatedAt: now,
        })
        .where(eq(vipMemberships.userUid, params.senderUid));

      await tx.insert(vipPointLedger).values({
        userUid: params.senderUid,
        delta: vipPointsEarned,
        balanceAfter: nextGrowth,
        vipLevelAfter: nextVipLevel,
        source: 'gift_spend',
        referenceId: txId,
        idempotencyKey: `gift:${txId}`,
        description: `Earned +${vipPointsEarned} VIP pt${vipPointsEarned === 1 ? '' : 's'} for gifting ${qty}x ${gift.name} (${totalCost.toLocaleString()} coins)`,
      });
    }

    // Credit gift coins to registered recipient wallet + record gift_receive ledger + auto-unlock linked profile animations
    const targetUidForCharm = realRecipient ? realRecipient.uid : params.recipientUid;
    let recipientCoinsAfter: number | null = null;
    let unlockedProfileAnimation: { id: string; name: string; videoUrl: string; expiresAt: string | null } | null = null;
    if (realRecipient) {
      if (realRecipient.uid !== params.senderUid && !usePackageItem) {
        const recWallet = walletRows.find((w) => w.userUid === realRecipient.uid);
        if (!recWallet) {
          await tx
            .insert(wallets)
            .values({
              userUid: realRecipient.uid,
              coins: totalCost,
              totalPurchasedCoins: 0,
              totalSpentCoins: 0,
              totalReceivedCoins: totalCost,
              updatedAt: now,
            })
            .onConflictDoNothing();
          recipientCoinsAfter = totalCost;
        } else {
          recipientCoinsAfter = Number(recWallet.coins ?? 0) + totalCost;
          await tx
            .update(wallets)
            .set({
              coins: recipientCoinsAfter,
              totalReceivedCoins: Number(recWallet.totalReceivedCoins ?? 0) + totalCost,
              updatedAt: now,
            })
            .where(eq(wallets.userUid, realRecipient.uid));
        }

        await tx
          .insert(walletTransactions)
          .values({
            txId: `TX-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
            userUid: realRecipient.uid,
            type: 'gift_receive',
            amount: totalCost,
            balanceAfter: recipientCoinsAfter,
            referenceType: 'gift',
            referenceId: txId,
            idempotencyKey: `gift-receive:${txId}:${realRecipient.uid}`,
            description: `Received ${qty}x ${gift.name} (+${totalCost.toLocaleString()} coins) from ${senderPublicId}`,
            actorUid: params.senderUid,
          })
          .onConflictDoNothing();
      }

      // Auto-unlock any active profile video animation linked to this gift
      const linkedAnims = await tx
        .select()
        .from(profileAnimations)
        .where(and(eq(profileAnimations.linkedGiftId, gift.id), eq(profileAnimations.active, true)))
        .catch(() => []);
      for (const anim of linkedAnims) {
        const expiresAt = anim.durationDays
          ? new Date(now.getTime() + Number(anim.durationDays) * 86_400_000)
          : null;
        await tx
          .insert(userProfileAnimations)
          .values({
            userUid: realRecipient.uid,
            animationId: anim.id,
            sourceGiftId: gift.id,
            unlockedAt: now,
            expiresAt,
            active: true,
          })
          .onConflictDoUpdate({
            target: [userProfileAnimations.userUid, userProfileAnimations.animationId],
            set: {
              sourceGiftId: gift.id,
              unlockedAt: now,
              expiresAt,
              active: true,
            },
          });
        unlockedProfileAnimation = {
          id: anim.id,
          name: anim.name,
          videoUrl: anim.videoUrl,
          expiresAt: expiresAt ? expiresAt.toISOString() : null,
        };
      }

      const [existingCharm] = await tx
        .select({ total: sql<number>`COALESCE(SUM(${charmRecords.delta}), 0)` })
        .from(charmRecords)
        .where(eq(charmRecords.userUid, realRecipient.uid));
      const newCharmTotal = Number(existingCharm?.total ?? 0) + totalCharm;

      await tx.insert(charmRecords).values({
        userUid: realRecipient.uid,
        delta: totalCharm,
        totalAfter: newCharmTotal,
        source: 'gift_received',
        referenceId: txId,
      });

      const { weekly, monthly } = getCycleKeys(now);
      for (const pk of ['overall', weekly, monthly]) {
        await tx
          .insert(rankings)
          .values({ userUid: realRecipient.uid, periodKey: pk, charmScore: totalCharm, giftsSentScore: 0 })
          .onConflictDoUpdate({
            target: [rankings.userUid, rankings.periodKey],
            set: { charmScore: sql`${rankings.charmScore} + ${totalCharm}`, updatedAt: now },
          });
      }

      // Advance active CP charm if sender and recipient are active CP partners
      if (realRecipient.uid !== params.senderUid) {
        const [activeCp] = await tx
          .select()
          .from(cpRelationships)
          .where(
            and(
              eq(cpRelationships.status, 'active'),
              or(
                and(eq(cpRelationships.userAUid, params.senderUid), eq(cpRelationships.userBUid, realRecipient.uid)),
                and(eq(cpRelationships.userAUid, realRecipient.uid), eq(cpRelationships.userBUid, params.senderUid))
              )
            )
          )
          .for('update');
        if (activeCp) {
          await tx
            .update(cpRelationships)
            .set({ cpCharm: Number(activeCp.cpCharm ?? 0) + totalCharm })
            .where(eq(cpRelationships.id, activeCp.id));
        }

        // Auto-level active Relationship Tags (Lv.1-10) between sender & recipient
        const activeRelTags = await tx
          .select()
          .from(relationshipTags)
          .where(
            and(
              eq(relationshipTags.status, 'active'),
              or(
                and(eq(relationshipTags.userAUid, params.senderUid), eq(relationshipTags.userBUid, realRecipient.uid)),
                and(eq(relationshipTags.userAUid, realRecipient.uid), eq(relationshipTags.userBUid, params.senderUid))
              )
            )
          )
          .for('update');
        for (const tagRow of activeRelTags) {
          const nextCharm = Number(tagRow.charmScore ?? 0) + totalCharm;
          const nextLvl = computeRelationshipTagLevel(nextCharm);
          await tx
            .update(relationshipTags)
            .set({ charmScore: nextCharm, level: nextLvl, updatedAt: now })
            .where(eq(relationshipTags.id, tagRow.id));
        }
      }
    }

    // Permanent Cumulative Room EXP progression (20 Coins = 1 Room EXP) — NEVER deducted on level-up
    let roomState: {
      id: string;
      roomName: string;
      oldLevel: number;
      roomLevel: number;
      roomXp: number;
      nextLevelRequiredExp: number;
      bgThemeId: string;
      expGained: number;
      leveledUp: boolean;
      unlockedBgId: string | null;
      unlockedBenefits: string[];
      levelUpAnimationUrl: string | null;
      userRoomPts?: Record<string, number>;
    } | null = null;
    let ptsAwarded = 0;

    if (params.roomId) {
      const [roomRow] = await tx
        .select()
        .from(voiceRooms)
        .where(or(eq(voiceRooms.id, params.roomId), eq(voiceRooms.roomCode, params.roomId)))
        .for('update');

      if (roomRow) {
        // 20 coins spent on eligible room gifts = 1 Room EXP (cumulative, never reset or deducted)
        const expGained = Math.floor(totalCost / 20);
        const startLevel = Math.max(1, Math.min(30, Number(roomRow.roomLevel ?? 1)));
        const dbLevelRows = await tx
          .select({
            level: roomLevelConfigs.level,
            requiredExp: roomLevelConfigs.requiredExp,
            seatSlots: roomLevelConfigs.seatSlots,
            adminSlots: roomLevelConfigs.adminSlots,
            bgUnlockCount: roomLevelConfigs.bgUnlockCount,
            coOwnerSlots: roomLevelConfigs.coOwnerSlots,
            tier: roomLevelConfigs.tier,
            unlockSummary: roomLevelConfigs.unlockSummary,
          })
          .from(roomLevelConfigs)
          .orderBy(asc(roomLevelConfigs.level))
          .catch(() => []);

        const levelTable =
          dbLevelRows.length >= 30
            ? dbLevelRows.map((r) => ({
                level: Number(r.level),
                requiredExp: Number(r.requiredExp),
                seatSlots: Number(r.seatSlots),
                adminSlots: Number(r.adminSlots),
                bgUnlockCount: Number(r.bgUnlockCount),
                coOwnerSlots: Number(r.coOwnerSlots),
                tier: Number(r.tier),
                unlockSummary: r.unlockSummary || null,
              }))
            : ROOM_LEVEL_CONFIGS_SEED.map((r) => ({
                level: Number(r.level),
                requiredExp: Number(r.requiredExp),
                seatSlots: Number(r.seatSlots),
                adminSlots: Number(r.adminSlots),
                bgUnlockCount: Number(r.bgUnlockCount),
                coOwnerSlots: Number(r.coOwnerSlots),
                tier: Number(r.tier),
                unlockSummary: r.unlockSummary || null,
              }));

        const nextXp = Math.max(0, Number(roomRow.roomXp ?? 0)) + expGained;
        const nextLevel = computeRoomLevelFromCumulativeExp(nextXp, startLevel, levelTable);
        const leveledUp = nextLevel > startLevel;

        let nextBgThemeId = normalizeRoomBgIdRepo(roomRow.bgThemeId);
        let nextAmbiance = roomRow.ambiance || 'indigo';
        let unlockedBgId: string | null = null;
        const unlockedBenefits: string[] = [];
        let levelUpAnimationUrl: string | null = null;

        if (leveledUp) {
          const oldCfg = levelTable.find((r) => r.level === startLevel) || getRoomLevelConfigFallback(startLevel);
          const newCfg = levelTable.find((r) => r.level === nextLevel) || getRoomLevelConfigFallback(nextLevel);
          if (newCfg.seatSlots > oldCfg.seatSlots) unlockedBenefits.push(`${newCfg.seatSlots} Voice Room Seats Unlocked`);
          if (newCfg.adminSlots > oldCfg.adminSlots) unlockedBenefits.push(`${newCfg.adminSlots} Room Admin Slots`);
          if (newCfg.coOwnerSlots > oldCfg.coOwnerSlots) unlockedBenefits.push(`${newCfg.coOwnerSlots} Co-Owner Slots`);
          if (newCfg.bgUnlockCount > oldCfg.bgUnlockCount) unlockedBenefits.push(`${newCfg.bgUnlockCount} Curated Room Backgrounds`);
          for (const row of levelTable) {
            if (row.level > startLevel && row.level <= nextLevel && row.unlockSummary) {
              unlockedBenefits.push(row.unlockSummary);
            }
          }

          const newlyUnlockedBgs = ROOM_BACKGROUND_UNLOCK_THRESHOLDS.filter(
            (r) => startLevel < r.minLevel && nextLevel >= r.minLevel
          );
          if (newlyUnlockedBgs.length > 0) {
            const topBg = newlyUnlockedBgs[newlyUnlockedBgs.length - 1];
            unlockedBgId = topBg.id;
            unlockedBenefits.push(`New Background: ${topBg.name}`);
            if (!roomRow.bgUrl) {
              nextBgThemeId = topBg.id;
              nextAmbiance = topBg.ambiance;
            }
          }

          const [animRow] = await tx
            .select()
            .from(platformSettings)
            .where(eq(platformSettings.key, 'room_level_up_anim_config'))
            .limit(1)
            .catch(() => []);
          const animVal = (animRow?.value as { animationUrl?: string | null; enabled?: boolean } | null) || null;
          if (animVal && animVal.enabled !== false && animVal.animationUrl) {
            levelUpAnimationUrl = String(animVal.animationUrl);
          }
        }

        const existingSettings =
          roomRow.roomSettings && typeof roomRow.roomSettings === 'object'
            ? { ...(roomRow.roomSettings as Record<string, unknown>) }
            : {};
        const userRoomPts: Record<string, number> =
          existingSettings.userRoomPts && typeof existingSettings.userRoomPts === 'object'
            ? { ...(existingSettings.userRoomPts as Record<string, number>) }
            : {};

        const ptsCfg = appCfg.voiceRoomPts || DEFAULT_APP_CONFIG.voiceRoomPts;
        if (ptsCfg.enabled !== false && totalCost >= 100) {
          const rawGiftPts = Math.floor((totalCost / 100) * Math.max(1, Number(ptsCfg.giftPtsPer100Coins ?? 25)));
          ptsAwarded = Math.min(Number(ptsCfg.dailyUserCap ?? 5000), rawGiftPts);
          if (ptsAwarded > 0) {
            userRoomPts[senderPublicId] = (Number(userRoomPts[senderPublicId]) || 0) + ptsAwarded;
            existingSettings.userRoomPts = userRoomPts;
          }
        }

        const newSeatCapacity =
          !roomRow.isOfficial && nextLevel >= 10
            ? Math.max(15, Number(roomRow.seatCapacity || 10))
            : Number(roomRow.seatCapacity || 10);

        await tx
          .update(voiceRooms)
          .set({
            roomLevel: nextLevel,
            roomXp: nextXp,
            seatCapacity: newSeatCapacity,
            bgThemeId: nextBgThemeId,
            ambiance: nextAmbiance,
            roomSettings: existingSettings,
            updatedAt: now,
          })
          .where(eq(voiceRooms.id, roomRow.id));

        const nextReqRow = levelTable.find((r) => r.level === Math.min(30, nextLevel + 1));
        const nextLevelRequiredExp = nextReqRow ? Number(nextReqRow.requiredExp) : getNextExpNeededForRoomLevel(nextLevel);

        roomState = {
          id: roomRow.id,
          roomName: roomRow.title,
          oldLevel: startLevel,
          roomLevel: nextLevel,
          roomXp: nextXp,
          nextLevelRequiredExp,
          bgThemeId: nextBgThemeId,
          expGained,
          leveledUp,
          unlockedBgId,
          unlockedBenefits,
          levelUpAnimationUrl,
          userRoomPts,
        };
      }
    }

    // Track sender giftsSentScore in rankings
    const { weekly, monthly } = getCycleKeys(now);
    for (const pk of ['overall', weekly, monthly]) {
      await tx
        .insert(rankings)
        .values({ userUid: params.senderUid, periodKey: pk, charmScore: 0, giftsSentScore: totalCost })
        .onConflictDoUpdate({
          target: [rankings.userUid, rankings.periodKey],
          set: { giftsSentScore: sql`${rankings.giftsSentScore} + ${totalCost}`, updatedAt: now },
        });
    }

    await tx.insert(giftTransactions).values({
      txId,
      senderUid: params.senderUid,
      recipientUid: targetUidForCharm,
      roomId: roomState?.id || params.roomId || null,
      giftId: gift.id,
      giftName: gift.name,
      quantity: qty,
      coinsSpent: walletChargeCoins,
      coinsCreditedToRecipient: !usePackageItem && realRecipient && realRecipient.uid !== params.senderUid ? walletChargeCoins : 0,
      charmAwarded: totalCharm,
      vipGrowthAwarded: vipPointsEarned,
      customMessage: params.customMessage || null,
    });

    // Advance 'send_gift' daily task progress safely
    const { daily } = getCycleKeys(now);
    const dailyGiftTasks = await tx
      .select()
      .from(tasks)
      .where(and(eq(tasks.actionType, 'send_gift'), eq(tasks.active, true)));
    for (const t of dailyGiftTasks) {
      await tx
        .insert(taskProgress)
        .values({ userUid: params.senderUid, taskId: t.id, cycleKey: daily, progress: 1, claimed: false })
        .onConflictDoUpdate({
          target: [taskProgress.userUid, taskProgress.taskId, taskProgress.cycleKey],
          set: { progress: sql`LEAST(${t.targetCount}, ${taskProgress.progress} + 1)` },
        });
    }

    const roomTotalPtsAfter = roomState?.userRoomPts
      ? Object.values(roomState.userRoomPts).reduce((acc, v) => acc + Number(v || 0), 0)
      : 0;

    return {
      deduplicated: false,
      txId,
      gift: enrichedGift,
      quantity: qty,
      coinsSpent: walletChargeCoins,
      coinsCreditedToRecipient:
        !usePackageItem && realRecipient && realRecipient.uid !== params.senderUid
          ? walletChargeCoins
          : 0,
      charmAwarded: totalCharm,
      bonusCoins: effectiveRewardCoins,
      vipPointsEarned,
      vipUpgradedFrom,
      vipUpgradedTo,
      recipientInternalUid: realRecipient?.uid || null,
      recipientCoinsAfter,
      unlockedProfileAnimation,
      roomState,
      roomXpResult: roomState
        ? {
            roomId: roomState.id,
            roomName: roomState.roomName,
            oldLevel: roomState.oldLevel,
            roomLevel: roomState.roomLevel,
            roomXp: roomState.roomXp,
            nextLevelRequiredExp: roomState.nextLevelRequiredExp,
            bgThemeId: roomState.bgThemeId,
            leveledUp: roomState.leveledUp,
            unlockedBackgrounds: roomState.unlockedBgId ? [roomState.unlockedBgId] : [],
            unlockedBenefits: roomState.unlockedBenefits,
            levelUpAnimationUrl: roomState.levelUpAnimationUrl,
            addedXp: roomState.expGained,
          }
        : null,
      ptsResult: roomState
        ? {
            awardedPts: ptsAwarded,
            totalUserPts: Number(roomState.userRoomPts?.[senderPublicId] ?? ptsAwarded),
            roomTotalPts: roomTotalPtsAfter,
          }
        : null,
      ptsAwarded,
    };
  });

  invalidateUserViewCache(params.senderUid);
  if (recipientInternalUid) {
    invalidateUserViewCache(recipientInternalUid);
  }
  if (!giftResult.deduplicated) {
    const xpGain = Math.max(5, Math.min(2500, Math.floor((giftResult.coinsSpent || 0) / 100)));
    void awardUserXpAtomic(params.senderUid, xpGain).catch(() => {});
  }
  return giftResult;
}

export async function getGiftHistoryForUser(
  userUid: string,
  opts: number | { filter?: string; limit?: number } = 50
) {
  const limitNum = typeof opts === 'number' ? opts : Number(opts?.limit ?? 50);
  const filter = typeof opts === 'object' ? String(opts?.filter || 'all').toLowerCase() : 'all';
  const safeLimit = Math.max(5, Math.min(100, Math.floor(limitNum || 50)));
  const whereClause =
    filter === 'sent'
      ? eq(giftTransactions.senderUid, userUid)
      : filter === 'received'
        ? eq(giftTransactions.recipientUid, userUid)
        : or(eq(giftTransactions.senderUid, userUid), eq(giftTransactions.recipientUid, userUid));
  const rows = await db
    .select()
    .from(giftTransactions)
    .where(whereClause)
    .orderBy(desc(giftTransactions.createdAt))
    .limit(safeLimit);

  const uidSet = new Set<string>();
  const roomIdSet = new Set<string>();
  for (const r of rows) {
    if (r.senderUid) uidSet.add(r.senderUid);
    if (r.recipientUid) uidSet.add(r.recipientUid);
    if (r.roomId) roomIdSet.add(r.roomId);
  }
  const allUids = Array.from(uidSet);
  const allRoomIds = Array.from(roomIdSet);
  const [userProfiles, vipRows, charmRows, roomRows] = await Promise.all([
    allUids.length > 0
      ? db
          .select({
            uid: users.uid,
            publicId: users.publicId,
            name: profiles.displayName,
          })
          .from(users)
          .leftJoin(profiles, eq(users.uid, profiles.userUid))
          .where(inArray(users.uid, allUids))
      : Promise.resolve([]),
    allUids.length > 0
      ? db
          .select({
            userUid: vipMemberships.userUid,
            vipLevel: vipMemberships.vipLevel,
            vipStatus: vipMemberships.vipStatus,
            expiresAt: vipMemberships.expiresAt,
          })
          .from(vipMemberships)
          .where(inArray(vipMemberships.userUid, allUids))
      : Promise.resolve([]),
    allUids.length > 0
      ? db
          .select({
            userUid: charmRecords.userUid,
            total: sql<number>`COALESCE(SUM(${charmRecords.delta}), 0)`,
          })
          .from(charmRecords)
          .where(inArray(charmRecords.userUid, allUids))
          .groupBy(charmRecords.userUid)
      : Promise.resolve([]),
    allRoomIds.length > 0
      ? db
          .select({ id: voiceRooms.id, title: voiceRooms.title })
          .from(voiceRooms)
          .where(inArray(voiceRooms.id, allRoomIds))
      : Promise.resolve([]),
  ]);

  const nowMs = Date.now();
  const profileMap = new Map(userProfiles.map((p) => [p.uid, p]));
  const vipMap = new Map(
    vipRows.map((v) => {
      const active = v.vipStatus === 'active' && (!v.expiresAt || v.expiresAt.getTime() > nowMs);
      return [v.userUid, active ? Math.max(0, Number(v.vipLevel ?? 0)) : 0];
    })
  );
  const charmLvlMap = new Map(
    charmRows.map((c) => [c.userUid, computeCharmLevelFromPoints(Math.max(0, Number(c.total ?? 0)))])
  );
  const roomMap = new Map(roomRows.map((rm) => [rm.id, rm.title]));

  return rows.map((r) => {
    const senderInfo = profileMap.get(r.senderUid);
    const recInfo = profileMap.get(r.recipientUid);
    const charmVal = Number(r.charmAwarded ?? 0);
    return {
      id: r.txId,
      txId: r.txId,
      senderUid: senderInfo?.publicId || r.senderUid,
      senderName: senderInfo?.name || senderInfo?.publicId || r.senderUid,
      senderVipLevel: vipMap.get(r.senderUid) ?? 0,
      senderCharmLevel: charmLvlMap.get(r.senderUid) ?? 1,
      recipientUid: recInfo?.publicId || r.recipientUid,
      recipientName: recInfo?.name || recInfo?.publicId || r.recipientUid,
      recipientVipLevel: vipMap.get(r.recipientUid) ?? 0,
      recipientCharmLevel: charmLvlMap.get(r.recipientUid) ?? 1,
      roomId: r.roomId,
      roomTitle: r.roomId ? roomMap.get(r.roomId) || r.roomId : null,
      giftId: r.giftId,
      giftName: r.giftName,
      quantity: Number(r.quantity ?? 1),
      coinsSpent: Number(r.coinsSpent ?? 0),
      charmAwarded: charmVal,
      charmEarned: charmVal,
      vipGrowthAwarded: Number(r.vipGrowthAwarded ?? 0),
      customMessage: r.customMessage ?? null,
      direction: r.senderUid === userUid ? ('sent' as const) : ('received' as const),
      createdAt: r.createdAt.toISOString(),
    };
  });
}

// Per-user Voice Room PTS cooldown & daily cap tracker (O(1) memory, persisted to roomSettings.userRoomPts)
const userPtsTracker = new Map<
  string,
  {
    dayKey: string;
    dailyTotal: number;
    lastChatAt: number;
    lastEmoteAt: number;
    lastMinuteAt: number;
    joinedRoomKeys: Set<string>;
  }
>();

export async function awardVoiceRoomPtsAtomic(params: {
  userUid: string;
  publicId?: string;
  roomId: string;
  action?: 'join' | 'active_minute' | 'chat' | 'emote';
  eventType?: 'join' | 'active_minute' | 'chat' | 'emote';
  isVip?: boolean;
  vipLevel?: number;
}): Promise<{
  awardedPts: number;
  totalUserPts: number;
  totalRoomPts: number;
  roomTotalPts: number;
  userRoomPts: Record<string, number>;
  dailyTotal: number;
  dailyCap: number;
}> {
  const effectiveAction = params.action || params.eventType || 'active_minute';
  const effectiveIsVip = params.isVip ?? Number(params.vipLevel ?? 0) > 0;
  let resolvedPublicId = params.publicId;
  if (!resolvedPublicId) {
    const [uRow] = await db
      .select({ publicId: users.publicId })
      .from(users)
      .where(eq(users.uid, params.userUid))
      .limit(1);
    resolvedPublicId = uRow?.publicId || params.userUid;
  }

  const cfg = await getAppConfig();
  const ptsCfg = cfg.voiceRoomPts || DEFAULT_APP_CONFIG.voiceRoomPts;
  const dailyCap = Math.max(100, Number(ptsCfg.dailyUserCap ?? 5000));
  if (ptsCfg.enabled === false) {
    return {
      awardedPts: 0,
      totalUserPts: 0,
      totalRoomPts: 0,
      roomTotalPts: 0,
      userRoomPts: {},
      dailyTotal: 0,
      dailyCap,
    };
  }

  const nowMs = Date.now();
  const { daily } = getCycleKeys(new Date(nowMs));
  let tracker = userPtsTracker.get(params.userUid);
  if (!tracker || tracker.dayKey !== daily) {
    if (userPtsTracker.size > 4000) {
      const oldest = userPtsTracker.keys().next().value;
      if (oldest) userPtsTracker.delete(oldest);
    }
    tracker = {
      dayKey: daily,
      dailyTotal: 0,
      lastChatAt: 0,
      lastEmoteAt: 0,
      lastMinuteAt: 0,
      joinedRoomKeys: new Set(),
    };
    userPtsTracker.set(params.userUid, tracker);
  }

  const cooldownMs = Math.max(5, Number(ptsCfg.cooldownSeconds ?? 15)) * 1000;
  let basePts = 0;

  if (effectiveAction === 'join') {
    const joinKey = `${params.roomId}:${daily}`;
    if (!tracker.joinedRoomKeys.has(joinKey)) {
      tracker.joinedRoomKeys.add(joinKey);
      basePts = Math.max(0, Number(ptsCfg.joinPts ?? 50));
    }
  } else if (effectiveAction === 'active_minute') {
    if (nowMs - tracker.lastMinuteAt >= 50_000) {
      tracker.lastMinuteAt = nowMs;
      const mult = effectiveIsVip ? 2 : 1;
      basePts = Math.max(0, Number(ptsCfg.activeMinutePts ?? 40)) * mult;
    }
  } else if (effectiveAction === 'chat') {
    if (nowMs - tracker.lastChatAt >= cooldownMs) {
      tracker.lastChatAt = nowMs;
      basePts = Math.max(0, Number(ptsCfg.chatPts ?? 15));
    }
  } else if (effectiveAction === 'emote') {
    if (nowMs - tracker.lastEmoteAt >= cooldownMs) {
      tracker.lastEmoteAt = nowMs;
      basePts = Math.max(0, Number(ptsCfg.emotePts ?? 10));
    }
  }

  const remainingCap = Math.max(0, dailyCap - tracker.dailyTotal);
  const awardedPts = Math.min(basePts, remainingCap);
  if (awardedPts <= 0) {
    const [rm] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, params.roomId)).limit(1);
    const rmSettings = (rm?.roomSettings as Record<string, unknown>) || {};
    const curPts = (rmSettings.userRoomPts as Record<string, number>) || {};
    const sumRoomPts = Object.values(curPts).reduce((acc, v) => acc + Number(v || 0), 0);
    const userPts = Number(curPts[resolvedPublicId] ?? 0);
    return {
      awardedPts: 0,
      totalUserPts: userPts,
      totalRoomPts: userPts,
      roomTotalPts: sumRoomPts,
      userRoomPts: curPts,
      dailyTotal: tracker.dailyTotal,
      dailyCap,
    };
  }

  tracker.dailyTotal += awardedPts;

  const updated = await db.transaction(async (tx) => {
    const [rm] = await tx
      .select()
      .from(voiceRooms)
      .where(eq(voiceRooms.id, params.roomId))
      .for('update');
    if (!rm) return null;
    const settings =
      rm.roomSettings && typeof rm.roomSettings === 'object'
        ? { ...(rm.roomSettings as Record<string, unknown>) }
        : {};
    const userRoomPts: Record<string, number> =
      settings.userRoomPts && typeof settings.userRoomPts === 'object'
        ? { ...(settings.userRoomPts as Record<string, number>) }
        : {};
    userRoomPts[resolvedPublicId] = (Number(userRoomPts[resolvedPublicId]) || 0) + awardedPts;
    settings.userRoomPts = userRoomPts;
    await tx
      .update(voiceRooms)
      .set({ roomSettings: settings, updatedAt: new Date() })
      .where(eq(voiceRooms.id, rm.id));
    const roomTotalPts = Object.values(userRoomPts).reduce((acc, v) => acc + Number(v || 0), 0);
    return {
      totalRoomPts: userRoomPts[resolvedPublicId],
      roomTotalPts,
      userRoomPts,
    };
  });

  const finalUserPts = updated?.totalRoomPts ?? awardedPts;
  const finalRoomTotal = updated?.roomTotalPts ?? awardedPts;
  return {
    awardedPts,
    totalUserPts: finalUserPts,
    totalRoomPts: finalUserPts,
    roomTotalPts: finalRoomTotal,
    userRoomPts: updated?.userRoomPts ?? { [resolvedPublicId]: awardedPts },
    dailyTotal: tracker.dailyTotal,
    dailyCap,
  };
}

export type RankingCategoryKey = 'popularity' | 'vip' | 'couple' | 'room' | 'bff' | 'fans';
export type RankingPeriodKey = 'today' | 'yesterday' | 'week' | 'celebrity';

export interface RankingLeaderboardEntry {
  rank: number;
  uid: string;
  publicId: string;
  name: string;
  photoUrl: string | null;
  equippedFrameId: string | null;
  vipLevel: number;
  charmPoints: number;
  giftsSentCoins: number;
  score: number;
  scoreLabel: string;
  subtitle?: string | null;
  partnerName?: string | null;
  partnerPhotoUrl?: string | null;
  partnerPublicId?: string | null;
  roomId?: string | null;
  roomLevel?: number | null;
  tagType?: string | null;
  tagLevel?: number | null;
  isOfficialAdmin: boolean;
  accountRole: AccountRole;
}

const RANKINGS_CACHE_TTL_MS = 10_000;
const rankingsCache = new Map<string, { value: RankingLeaderboardEntry[]; expiresAt: number }>();
const rankingsInFlight = new Map<string, Promise<RankingLeaderboardEntry[]>>();

export function invalidateRankingsCache(): void {
  rankingsCache.clear();
}

function normalizeRankingPeriod(input?: string): RankingPeriodKey {
  const raw = String(input || 'today').trim().toLowerCase();
  if (raw === 'yesterday') return 'yesterday';
  if (raw === 'week' || raw === 'weekly' || raw === 'this_week') return 'week';
  if (raw === 'celebrity' || raw === 'overall' || raw === 'monthly' || raw === 'all') return 'celebrity';
  return 'today';
}

function normalizeRankingCategory(input?: string): RankingCategoryKey {
  const raw = String(input || 'popularity').trim().toLowerCase();
  if (raw === 'vip') return 'vip';
  if (raw === 'couple' || raw === 'cp') return 'couple';
  if (raw === 'room' || raw === 'rooms') return 'room';
  if (raw === 'bff') return 'bff';
  if (raw === 'fans' || raw === 'fan') return 'fans';
  return 'popularity';
}

function getTimeWindowForRankingPeriod(period: RankingPeriodKey): { start: Date | null; end: Date | null } {
  const now = new Date();
  const utcYear = now.getUTCFullYear();
  const utcMonth = now.getUTCMonth();
  const utcDate = now.getUTCDate();
  const todayStart = new Date(Date.UTC(utcYear, utcMonth, utcDate, 0, 0, 0));
  if (period === 'today') {
    return { start: todayStart, end: null };
  }
  if (period === 'yesterday') {
    const yesterdayStart = new Date(todayStart.getTime() - 86_400_000);
    return { start: yesterdayStart, end: todayStart };
  }
  if (period === 'week') {
    const dayOfWeek = todayStart.getUTCDay(); // 0=Sun
    const diffToMon = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const weekStart = new Date(todayStart.getTime() - diffToMon * 86_400_000);
    return { start: weekStart, end: null };
  }
  return { start: null, end: null };
}

export async function getTop50Rankings(
  periodInput: string = 'celebrity',
  categoryInput: string = 'popularity'
): Promise<RankingLeaderboardEntry[]> {
  const period = normalizeRankingPeriod(periodInput);
  const category = normalizeRankingCategory(categoryInput);
  const cacheKey = `${category}:${period}`;
  const nowMs = Date.now();
  const cached = rankingsCache.get(cacheKey);
  if (cached && cached.expiresAt > nowMs) {
    return cached.value;
  }
  const pending = rankingsInFlight.get(cacheKey);
  if (pending) return pending;

  const p = loadTop50RankingsUncached(period, category)
    .then((res) => {
      rankingsCache.set(cacheKey, { value: res, expiresAt: Date.now() + RANKINGS_CACHE_TTL_MS });
      return res;
    })
    .finally(() => {
      if (rankingsInFlight.get(cacheKey) === p) rankingsInFlight.delete(cacheKey);
    });
  rankingsInFlight.set(cacheKey, p);
  return p;
}

export async function resolveValidFramesForUids(uids: string[]): Promise<Set<string>> {
  const unique = Array.from(new Set(uids.filter(Boolean)));
  if (unique.length === 0) return new Set();
  const now = Date.now();
  const [invRows, roleRows] = await Promise.all([
    db
      .select({
        userUid: userInventory.userUid,
        itemId: userInventory.itemId,
        expiresAt: userInventory.expiresAt,
      })
      .from(userInventory)
      .where(inArray(userInventory.userUid, unique)),
    db
      .select({ uid: users.uid, role: users.role })
      .from(users)
      .where(inArray(users.uid, unique)),
  ]);
  const roleMap = new Map(roleRows.map((r) => [r.uid, r.role]));
  return new Set(
    invRows
      .filter((inv) => {
        if (inv.expiresAt && new Date(inv.expiresAt).getTime() <= now) return false;
        if (EXCLUSIVE_SYSTEM_ITEM_IDS.has(inv.itemId) && !isAppAdminRole(roleMap.get(inv.userUid))) {
          return false;
        }
        return true;
      })
      .map((inv) => `${inv.userUid}:${inv.itemId}`)
  );
}

async function loadTop50RankingsUncached(
  period: RankingPeriodKey,
  category: RankingCategoryKey
): Promise<RankingLeaderboardEntry[]> {
  await ensureSeedData();
  const { start, end } = getTimeWindowForRankingPeriod(period);

  if (category === 'popularity') {
    const scoreRows =
      period === 'celebrity'
        ? await db
            .select({
              userUid: charmRecords.userUid,
              totalCharm: sql<number>`COALESCE(SUM(${charmRecords.delta}), 0)`,
            })
            .from(charmRecords)
            .groupBy(charmRecords.userUid)
        : await db
            .select({
              userUid: charmRecords.userUid,
              totalCharm: sql<number>`COALESCE(SUM(${charmRecords.delta}), 0)`,
            })
            .from(charmRecords)
            .where(
              and(
                start ? sql`${charmRecords.createdAt} >= ${start}` : sql`true`,
                end ? sql`${charmRecords.createdAt} < ${end}` : sql`true`
              )
            )
            .groupBy(charmRecords.userUid);

    const positiveScores = scoreRows
      .map((r) => ({ userUid: r.userUid, score: Number(r.totalCharm ?? 0) }))
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 50);

    if (positiveScores.length === 0) return [];
    const uids = positiveScores.map((s) => s.userUid);
    const [userRows, validFrames] = await Promise.all([
      db
        .select({
          uid: users.uid,
          publicId: users.publicId,
          role: users.role,
          accountStatus: users.accountStatus,
          name: profiles.displayName,
          photoUrl: profiles.photoUrl,
          equippedFrameId: profiles.equippedFrameId,
          vipLevel: vipMemberships.vipLevel,
          vipStatus: vipMemberships.vipStatus,
        })
        .from(users)
        .innerJoin(profiles, eq(users.uid, profiles.userUid))
        .leftJoin(vipMemberships, eq(users.uid, vipMemberships.userUid))
        .where(and(inArray(users.uid, uids), eq(users.accountStatus, 'active'))),
      resolveValidFramesForUids(uids),
    ]);
    const map = new Map(userRows.map((u) => [u.uid, u]));
    const out: RankingLeaderboardEntry[] = [];
    for (const s of positiveScores) {
      const u = map.get(s.userUid);
      if (!u) continue;
      out.push({
        rank: out.length + 1,
        uid: u.publicId,
        publicId: u.publicId,
        name: u.name,
        photoUrl: u.photoUrl,
        equippedFrameId:
          u.equippedFrameId && validFrames.has(`${u.uid}:${u.equippedFrameId}`) ? u.equippedFrameId : null,
        vipLevel: u.vipStatus === 'active' ? Number(u.vipLevel ?? 0) : 0,
        charmPoints: s.score,
        giftsSentCoins: 0,
        score: s.score,
        scoreLabel: `${s.score.toLocaleString()} Charm`,
        isOfficialAdmin: isSuperAdminRole(u.role),
        accountRole: u.role as AccountRole,
      });
    }
    return out;
  }

  if (category === 'vip') {
    const rows = await db
      .select({
        uid: users.uid,
        publicId: users.publicId,
        role: users.role,
        name: profiles.displayName,
        photoUrl: profiles.photoUrl,
        equippedFrameId: profiles.equippedFrameId,
        vipLevel: vipMemberships.vipLevel,
        vipGrowth: vipMemberships.vipGrowth,
        vipStatus: vipMemberships.vipStatus,
        updatedAt: vipMemberships.updatedAt,
      })
      .from(vipMemberships)
      .innerJoin(users, eq(vipMemberships.userUid, users.uid))
      .innerJoin(profiles, eq(users.uid, profiles.userUid))
      .where(
        and(
          eq(users.accountStatus, 'active'),
          eq(vipMemberships.vipStatus, 'active'),
          gt(vipMemberships.vipLevel, 0),
          start ? sql`${vipMemberships.updatedAt} >= ${start}` : sql`true`,
          end ? sql`${vipMemberships.updatedAt} < ${end}` : sql`true`
        )
      )
      .orderBy(desc(vipMemberships.vipLevel), desc(vipMemberships.vipGrowth))
      .limit(50);

    const validFrames = await resolveValidFramesForUids(rows.map((r) => r.uid));
    return rows.map((r, idx) => ({
      rank: idx + 1,
      uid: r.publicId,
      publicId: r.publicId,
      name: r.name,
      photoUrl: r.photoUrl,
      equippedFrameId:
        r.equippedFrameId && validFrames.has(`${r.uid}:${r.equippedFrameId}`) ? r.equippedFrameId : null,
      vipLevel: Number(r.vipLevel ?? 0),
      charmPoints: Number(r.vipGrowth ?? 0),
      giftsSentCoins: 0,
      score: Number(r.vipGrowth ?? 0) || Number(r.vipLevel ?? 0),
      scoreLabel: `VIP ${Number(r.vipLevel ?? 0)} · ${Number(r.vipGrowth ?? 0).toLocaleString()} Pts`,
      subtitle: `VIP Level ${Number(r.vipLevel ?? 0)}`,
      isOfficialAdmin: isSuperAdminRole(r.role),
      accountRole: r.role as AccountRole,
    }));
  }

  if (category === 'couple') {
    const rows = await db
      .select({
        id: cpRelationships.id,
        userAUid: cpRelationships.userAUid,
        userBUid: cpRelationships.userBUid,
        cpCharm: cpRelationships.cpCharm,
        ringName: cpRelationships.ringName,
        updatedAt: cpRelationships.startedAt,
      })
      .from(cpRelationships)
      .where(
        and(
          eq(cpRelationships.status, 'active'),
          start ? sql`${cpRelationships.startedAt} >= ${start}` : sql`true`,
          end ? sql`${cpRelationships.startedAt} < ${end}` : sql`true`
        )
      )
      .orderBy(desc(cpRelationships.cpCharm))
      .limit(50);

    if (rows.length === 0) return [];
    const allUids = Array.from(new Set(rows.flatMap((r) => [r.userAUid, r.userBUid])));
    const [userRows, validFrames] = await Promise.all([
      db
        .select({
          uid: users.uid,
          publicId: users.publicId,
          role: users.role,
          accountStatus: users.accountStatus,
          name: profiles.displayName,
          photoUrl: profiles.photoUrl,
          equippedFrameId: profiles.equippedFrameId,
          vipLevel: vipMemberships.vipLevel,
          vipStatus: vipMemberships.vipStatus,
        })
        .from(users)
        .innerJoin(profiles, eq(users.uid, profiles.userUid))
        .leftJoin(vipMemberships, eq(users.uid, vipMemberships.userUid))
        .where(and(inArray(users.uid, allUids), eq(users.accountStatus, 'active'))),
      resolveValidFramesForUids(allUids),
    ]);
    const uMap = new Map(userRows.map((u) => [u.uid, u]));
    const out: RankingLeaderboardEntry[] = [];
    for (const r of rows) {
      const a = uMap.get(r.userAUid);
      const b = uMap.get(r.userBUid);
      if (!a || !b) continue;
      const cpCharm = Number(r.cpCharm ?? 0);
      const cpLevel = computeCpLevelFromCharm(cpCharm);
      out.push({
        rank: out.length + 1,
        uid: a.publicId,
        publicId: a.publicId,
        name: `${a.name} ♥ ${b.name}`,
        photoUrl: a.photoUrl,
        equippedFrameId:
          a.equippedFrameId && validFrames.has(`${a.uid}:${a.equippedFrameId}`) ? a.equippedFrameId : null,
        vipLevel: a.vipStatus === 'active' ? Number(a.vipLevel ?? 0) : 0,
        charmPoints: cpCharm,
        giftsSentCoins: 0,
        score: cpCharm,
        scoreLabel: `CP Lv.${cpLevel} · ${cpCharm.toLocaleString()}`,
        subtitle: r.ringName || 'CP Bond',
        partnerName: b.name,
        partnerPhotoUrl: b.photoUrl,
        partnerPublicId: b.publicId,
        isOfficialAdmin: isSuperAdminRole(a.role) || isSuperAdminRole(b.role),
        accountRole: a.role as AccountRole,
      });
    }
    return out;
  }

  if (category === 'room') {
    const rows = await db
      .select({
        id: voiceRooms.id,
        title: voiceRooms.title,
        coverUrl: voiceRooms.dpUrl,
        ownerUid: voiceRooms.ownerUid,
        roomLevel: voiceRooms.roomLevel,
        roomXp: voiceRooms.roomXp,
        updatedAt: voiceRooms.updatedAt,
      })
      .from(voiceRooms)
      .where(
        and(
          eq(voiceRooms.status, 'active'),
          start ? sql`${voiceRooms.updatedAt} >= ${start}` : sql`true`,
          end ? sql`${voiceRooms.updatedAt} < ${end}` : sql`true`
        )
      )
      .orderBy(desc(voiceRooms.roomXp), desc(voiceRooms.roomLevel))
      .limit(50);

    if (rows.length === 0) return [];
    const ownerUids = Array.from(new Set(rows.map((r) => r.ownerUid)));
    const [ownerRows, validOwnerFrames] = await Promise.all([
      db
        .select({
          uid: users.uid,
          publicId: users.publicId,
          role: users.role,
          name: profiles.displayName,
          photoUrl: profiles.photoUrl,
          equippedFrameId: profiles.equippedFrameId,
        })
        .from(users)
        .innerJoin(profiles, eq(users.uid, profiles.userUid))
        .where(inArray(users.uid, ownerUids)),
      resolveValidFramesForUids(ownerUids),
    ]);
    const ownerMap = new Map(ownerRows.map((o) => [o.uid, o]));

    return rows
      .filter((r) => Number(r.roomXp ?? 0) > 0 || Number(r.roomLevel ?? 1) > 1)
      .map((r, idx) => {
        const owner = ownerMap.get(r.ownerUid);
        const xp = Number(r.roomXp ?? 0);
        const verifiedOwnerFrame =
          owner?.equippedFrameId && validOwnerFrames.has(`${owner.uid}:${owner.equippedFrameId}`)
            ? owner.equippedFrameId
            : null;
        return {
          rank: idx + 1,
          uid: owner?.publicId || r.id,
          publicId: owner?.publicId || r.id,
          name: r.title,
          photoUrl: r.coverUrl || owner?.photoUrl || null,
          equippedFrameId: verifiedOwnerFrame,
          vipLevel: 0,
          charmPoints: xp,
          giftsSentCoins: 0,
          score: xp,
          scoreLabel: `Lv.${Number(r.roomLevel ?? 1)} · ${xp.toLocaleString()} XP`,
          subtitle: owner ? `Host: ${owner.name}` : `Room #${r.id}`,
          roomId: r.id,
          roomLevel: Number(r.roomLevel ?? 1),
          isOfficialAdmin: owner ? isSuperAdminRole(owner.role) : false,
          accountRole: (owner?.role as AccountRole) || 'normal_user',
        };
      });
  }

  if (category === 'fans') {
    const [friendAgg, supporterAgg] = await Promise.all([
      db
        .select({
          requesterUid: friends.requesterUid,
          addresseeUid: friends.addresseeUid,
          updatedAt: friends.updatedAt,
        })
        .from(friends)
        .where(eq(friends.status, 'accepted')),
      db
        .select({
          recipientUid: giftTransactions.recipientUid,
          supporters: sql<number>`COUNT(DISTINCT ${giftTransactions.senderUid})::int`,
          giftCount: sql<number>`COUNT(*)::int`,
        })
        .from(giftTransactions)
        .where(
          and(
            start ? sql`${giftTransactions.createdAt} >= ${start}` : sql`true`,
            end ? sql`${giftTransactions.createdAt} < ${end}` : sql`true`
          )
        )
        .groupBy(giftTransactions.recipientUid),
    ]);

    const fanPointsByUid = new Map<string, { friends: number; supporters: number; gifts: number; score: number }>();
    for (const f of friendAgg) {
      const inWindow =
        (!start || (f.updatedAt && f.updatedAt >= start)) &&
        (!end || (f.updatedAt && f.updatedAt < end));
      const friendWeight = period === 'celebrity' ? 10 : inWindow ? 15 : 2;
      for (const uid of [f.requesterUid, f.addresseeUid]) {
        const cur = fanPointsByUid.get(uid) || { friends: 0, supporters: 0, gifts: 0, score: 0 };
        cur.friends += 1;
        cur.score += friendWeight;
        fanPointsByUid.set(uid, cur);
      }
    }
    for (const s of supporterAgg) {
      if (!s.recipientUid) continue;
      const cur = fanPointsByUid.get(s.recipientUid) || { friends: 0, supporters: 0, gifts: 0, score: 0 };
      const supporters = Number(s.supporters ?? 0);
      const gifts = Number(s.giftCount ?? 0);
      cur.supporters += supporters;
      cur.gifts += gifts;
      cur.score += supporters * 25 + gifts * 5;
      fanPointsByUid.set(s.recipientUid, cur);
    }

    const sortedUids = Array.from(fanPointsByUid.entries())
      .filter(([, v]) => v.score > 0)
      .sort((a, b) => b[1].score - a[1].score)
      .slice(0, 60);

    if (sortedUids.length === 0) return [];
    const uids = sortedUids.map(([uid]) => uid);
    const [userRows, validFrames] = await Promise.all([
      db
        .select({
          uid: users.uid,
          publicId: users.publicId,
          role: users.role,
          name: profiles.displayName,
          photoUrl: profiles.photoUrl,
          equippedFrameId: profiles.equippedFrameId,
          vipLevel: vipMemberships.vipLevel,
          vipStatus: vipMemberships.vipStatus,
        })
        .from(users)
        .innerJoin(profiles, eq(users.uid, profiles.userUid))
        .leftJoin(vipMemberships, eq(users.uid, vipMemberships.userUid))
        .where(and(inArray(users.uid, uids), eq(users.accountStatus, 'active'))),
      resolveValidFramesForUids(uids),
    ]);
    const uMap = new Map(userRows.map((u) => [u.uid, u]));
    const out: RankingLeaderboardEntry[] = [];
    for (const [uid, stats] of sortedUids) {
      const u = uMap.get(uid);
      if (!u) continue;
      out.push({
        rank: out.length + 1,
        uid: u.publicId,
        publicId: u.publicId,
        name: u.name,
        photoUrl: u.photoUrl,
        equippedFrameId:
          u.equippedFrameId && validFrames.has(`${u.uid}:${u.equippedFrameId}`) ? u.equippedFrameId : null,
        vipLevel: u.vipStatus === 'active' ? Number(u.vipLevel ?? 0) : 0,
        charmPoints: stats.score,
        giftsSentCoins: 0,
        score: stats.score,
        scoreLabel: `${stats.score.toLocaleString()} Fans`,
        subtitle: `${stats.friends} Friends · ${stats.supporters} Supporters`,
        isOfficialAdmin: isSuperAdminRole(u.role),
        accountRole: u.role as AccountRole,
      });
      if (out.length >= 50) break;
    }
    return out;
  }

  // category === 'bff' (Active BFF / Relationship Tags ranked by charmScore)
  const tagRows = await db
    .select({
      id: relationshipTags.id,
      userAUid: relationshipTags.userAUid,
      userBUid: relationshipTags.userBUid,
      tagType: relationshipTags.tagType,
      charmScore: relationshipTags.charmScore,
      updatedAt: relationshipTags.updatedAt,
    })
    .from(relationshipTags)
    .where(
      and(
        eq(relationshipTags.status, 'active'),
        start ? sql`${relationshipTags.updatedAt} >= ${start}` : sql`true`,
        end ? sql`${relationshipTags.updatedAt} < ${end}` : sql`true`
      )
    )
    .orderBy(desc(relationshipTags.charmScore))
    .limit(50);

  if (tagRows.length === 0) return [];
  const allUids = Array.from(new Set(tagRows.flatMap((r) => [r.userAUid, r.userBUid])));
  const [userRows, validFrames] = await Promise.all([
    db
      .select({
        uid: users.uid,
        publicId: users.publicId,
        role: users.role,
        accountStatus: users.accountStatus,
        name: profiles.displayName,
        photoUrl: profiles.photoUrl,
        equippedFrameId: profiles.equippedFrameId,
        vipLevel: vipMemberships.vipLevel,
        vipStatus: vipMemberships.vipStatus,
      })
      .from(users)
      .innerJoin(profiles, eq(users.uid, profiles.userUid))
      .leftJoin(vipMemberships, eq(users.uid, vipMemberships.userUid))
      .where(and(inArray(users.uid, allUids), eq(users.accountStatus, 'active'))),
    resolveValidFramesForUids(allUids),
  ]);
  const uMap = new Map(userRows.map((u) => [u.uid, u]));
  const out: RankingLeaderboardEntry[] = [];
  for (const r of tagRows) {
    const a = uMap.get(r.userAUid);
    const b = uMap.get(r.userBUid);
    if (!a || !b) continue;
    const score = Number(r.charmScore ?? 0);
    let tagLvl = 1;
    for (let i = 0; i < RELATIONSHIP_TAG_THRESHOLDS.length; i++) {
      if (score >= RELATIONSHIP_TAG_THRESHOLDS[i]) tagLvl = i + 1;
    }
    out.push({
      rank: out.length + 1,
      uid: a.publicId,
      publicId: a.publicId,
      name: `${a.name} & ${b.name}`,
      photoUrl: a.photoUrl,
      equippedFrameId:
        a.equippedFrameId && validFrames.has(`${a.uid}:${a.equippedFrameId}`) ? a.equippedFrameId : null,
      vipLevel: a.vipStatus === 'active' ? Number(a.vipLevel ?? 0) : 0,
      charmPoints: score,
      giftsSentCoins: 0,
      score,
      scoreLabel: `Lv.${tagLvl} · ${score.toLocaleString()} Pts`,
      subtitle: `${String(r.tagType || 'bff').toUpperCase()} Bond`,
      partnerName: b.name,
      partnerPhotoUrl: b.photoUrl,
      partnerPublicId: b.publicId,
      tagType: r.tagType,
      tagLevel: tagLvl,
      isOfficialAdmin: isSuperAdminRole(a.role) || isSuperAdminRole(b.role),
      accountRole: a.role as AccountRole,
    });
  }
  return out;
}

export async function getMyRankForLeaderboard(
  userUid: string,
  periodInput: string,
  categoryInput: string,
  top50: RankingLeaderboardEntry[]
): Promise<{
  rank: number | null;
  score: number;
  scoreLabel: string;
  name: string;
  publicId: string;
  photoUrl: string | null;
  equippedFrameId: string | null;
  vipLevel: number;
  isOfficialAdmin: boolean;
  accountRole: AccountRole;
}> {
  const period = normalizeRankingPeriod(periodInput);
  const category = normalizeRankingCategory(categoryInput);
  const [selfRow] = await db
    .select({
      uid: users.uid,
      publicId: users.publicId,
      role: users.role,
      name: profiles.displayName,
      photoUrl: profiles.photoUrl,
      equippedFrameId: profiles.equippedFrameId,
      vipLevel: vipMemberships.vipLevel,
      vipStatus: vipMemberships.vipStatus,
      vipGrowth: vipMemberships.vipGrowth,
    })
    .from(users)
    .innerJoin(profiles, eq(users.uid, profiles.userUid))
    .leftJoin(vipMemberships, eq(users.uid, vipMemberships.userUid))
    .where(eq(users.uid, userUid));

  const validFrames = selfRow ? await resolveValidFramesForUids([selfRow.uid]) : new Set<string>();
  const resolvedFrame =
    selfRow?.equippedFrameId && validFrames.has(`${selfRow.uid}:${selfRow.equippedFrameId}`)
      ? selfRow.equippedFrameId
      : null;
  const selfPublicId = selfRow?.publicId || userUid;
  const selfVip = selfRow?.vipStatus === 'active' ? Number(selfRow.vipLevel ?? 0) : 0;
  const selfIsOfficialAdmin = isAppAdminRole(selfRow?.role);
  const selfRole = (selfRow?.role as AccountRole) || 'normal_user';

  const existing = top50.find(
    (entry) => entry.publicId === selfPublicId || entry.partnerPublicId === selfPublicId
  );
  if (existing) {
    return {
      rank: existing.rank,
      score: existing.score,
      scoreLabel: existing.scoreLabel,
      name: selfRow?.name || existing.name,
      publicId: selfPublicId,
      photoUrl: selfRow?.photoUrl ?? existing.photoUrl ?? null,
      equippedFrameId: resolvedFrame,
      vipLevel: selfVip,
      isOfficialAdmin: selfIsOfficialAdmin,
      accountRole: selfRole,
    };
  }

  const { start, end } = getTimeWindowForRankingPeriod(period);
  let score = 0;

  if (category === 'popularity') {
    const [agg] = await db
      .select({ total: sql<number>`COALESCE(SUM(${charmRecords.delta}), 0)::int` })
      .from(charmRecords)
      .where(
        and(
          eq(charmRecords.userUid, userUid),
          start ? sql`${charmRecords.createdAt} >= ${start}` : sql`true`,
          end ? sql`${charmRecords.createdAt} < ${end}` : sql`true`
        )
      );
    score = Number(agg?.total ?? 0);
  } else if (category === 'vip') {
    score = Number(selfRow?.vipGrowth ?? 0);
  } else if (category === 'couple') {
    const [cp] = await db
      .select({ cpCharm: cpRelationships.cpCharm })
      .from(cpRelationships)
      .where(
        and(
          eq(cpRelationships.status, 'active'),
          or(eq(cpRelationships.userAUid, userUid), eq(cpRelationships.userBUid, userUid))
        )
      )
      .orderBy(desc(cpRelationships.cpCharm))
      .limit(1);
    score = Number(cp?.cpCharm ?? 0);
  } else if (category === 'room') {
    const [ownRoom] = await db
      .select({ roomXp: voiceRooms.roomXp })
      .from(voiceRooms)
      .where(eq(voiceRooms.ownerUid, userUid))
      .orderBy(desc(voiceRooms.roomXp))
      .limit(1);
    score = Number(ownRoom?.roomXp ?? 0);
  } else if (category === 'bff') {
    const [tag] = await db
      .select({ charmScore: relationshipTags.charmScore })
      .from(relationshipTags)
      .where(
        and(
          eq(relationshipTags.status, 'active'),
          or(eq(relationshipTags.userAUid, userUid), eq(relationshipTags.userBUid, userUid))
        )
      )
      .orderBy(desc(relationshipTags.charmScore))
      .limit(1);
    score = Number(tag?.charmScore ?? 0);
  } else if (category === 'fans') {
    const [friendCount, supporterRow] = await Promise.all([
      db
        .select({ cnt: sql<number>`COUNT(*)::int` })
        .from(friends)
        .where(
          and(
            eq(friends.status, 'accepted'),
            or(eq(friends.requesterUid, userUid), eq(friends.addresseeUid, userUid))
          )
        ),
      db
        .select({
          supporters: sql<number>`COUNT(DISTINCT ${giftTransactions.senderUid})::int`,
          gifts: sql<number>`COUNT(*)::int`,
        })
        .from(giftTransactions)
        .where(
          and(
            eq(giftTransactions.recipientUid, userUid),
            start ? sql`${giftTransactions.createdAt} >= ${start}` : sql`true`,
            end ? sql`${giftTransactions.createdAt} < ${end}` : sql`true`
          )
        ),
    ]);
    const friendCnt = Number(friendCount[0]?.cnt ?? 0);
    const supporters = Number(supporterRow[0]?.supporters ?? 0);
    const gifts = Number(supporterRow[0]?.gifts ?? 0);
    score = friendCnt * (period === 'celebrity' ? 10 : 2) + supporters * 25 + gifts * 5;
  }

  return {
    rank: null,
    score,
    scoreLabel: `${score.toLocaleString()}`,
    name: selfRow?.name || 'You',
    publicId: selfPublicId,
    photoUrl: selfRow?.photoUrl ?? null,
    equippedFrameId: resolvedFrame,
    vipLevel: selfVip,
    isOfficialAdmin: selfIsOfficialAdmin,
    accountRole: selfRole,
  };
}

// =========================================================================
// TASKS & SHOP INVENTORY (Never unlocks VIP!)
// =========================================================================
export async function getUserTasksWithProgress(userUid: string) {
  await ensureSeedData();
  const allTasks = await db.select().from(tasks).where(eq(tasks.active, true)).orderBy(asc(tasks.sortOrder));
  const keys = getCycleKeys();

  const progRows = await db
    .select()
    .from(taskProgress)
    .where(eq(taskProgress.userUid, userUid));

  return allTasks.map((t) => {
    const cycleKey =
      t.category === 'weekly' ? keys.weekly : t.category === 'event' ? 'event' : keys.daily;
    const match = progRows.find((p) => p.taskId === t.id && p.cycleKey === cycleKey);
    return {
      ...t,
      cycleKey,
      progress: match?.progress ?? 0,
      claimed: match?.claimed ?? false,
    };
  });
}

export async function recordTaskActionProgress(userUid: string, actionType: string, increment = 1) {
  await ensureSeedData();
  const activeTasks = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.actionType, actionType), eq(tasks.active, true)));
  const keys = getCycleKeys();

  for (const t of activeTasks) {
    const cycleKey =
      t.category === 'weekly' ? keys.weekly : t.category === 'event' ? 'event' : keys.daily;
    await db
      .insert(taskProgress)
      .values({ userUid, taskId: t.id, cycleKey, progress: Math.min(t.targetCount, increment), claimed: false })
      .onConflictDoUpdate({
        target: [taskProgress.userUid, taskProgress.taskId, taskProgress.cycleKey],
        set: { progress: sql`LEAST(${t.targetCount}, ${taskProgress.progress} + ${increment})` },
      });
  }
}

export async function claimTaskRewardAtomic(userUid: string, taskId: string) {
  await ensureSeedData();
  const [taskRow] = await db.select().from(tasks).where(and(eq(tasks.id, taskId), eq(tasks.active, true)));
  if (!taskRow) throw new Error('TASK_NOT_FOUND');

  const keys = getCycleKeys();
  const cycleKey =
    taskRow.category === 'weekly' ? keys.weekly : taskRow.category === 'event' ? 'event' : keys.daily;

  const claimedResult = await db.transaction(async (tx) => {
    const [prog] = await tx
      .select()
      .from(taskProgress)
      .where(and(eq(taskProgress.userUid, userUid), eq(taskProgress.taskId, taskId), eq(taskProgress.cycleKey, cycleKey)))
      .for('update');

    // Allow daily check-in task to auto-complete on claim click
    if (taskRow.actionType === 'checkin' && !prog) {
      await tx.insert(taskProgress).values({
        userUid,
        taskId,
        cycleKey,
        progress: taskRow.targetCount,
        claimed: false,
      });
    } else if (!prog || prog.progress < taskRow.targetCount) {
      if (taskRow.actionType !== 'checkin') {
        throw new Error('TASK_NOT_COMPLETED');
      }
    }

    if (prog?.claimed) throw new Error('TASK_ALREADY_CLAIMED');

    await tx
      .update(taskProgress)
      .set({ progress: taskRow.targetCount, claimed: true, claimedAt: new Date() })
      .where(and(eq(taskProgress.userUid, userUid), eq(taskProgress.taskId, taskId), eq(taskProgress.cycleKey, cycleKey)));

    await ensureUserWalletExists(userUid, tx);
    const [wallet] = await tx.select().from(wallets).where(eq(wallets.userUid, userUid)).for('update');
    const nextCoins = Number(wallet?.coins ?? 0) + taskRow.rewardCoins;
    await tx.update(wallets).set({ coins: nextCoins, updatedAt: new Date() }).where(eq(wallets.userUid, userUid));

    await tx.insert(walletTransactions).values({
      txId: `TX-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
      userUid,
      type: 'task_reward',
      amount: taskRow.rewardCoins,
      balanceAfter: nextCoins,
      referenceType: 'task',
      referenceId: `${taskId}:${cycleKey}`,
      idempotencyKey: `task-${userUid}-${taskId}-${cycleKey}`,
      description: `Completed task: ${taskRow.title}`,
    });

    // Strict VIP rule: Tasks ONLY award coins — NEVER alter VIP status or VIP points!
    return { task: taskRow, coinsAwarded: taskRow.rewardCoins, coins: nextCoins };
  });

  invalidateUserViewCache(userUid);
  return claimedResult;
}

export const DAILY_TASK_CHEST_REWARDS: Record<number, { coins: number; label: string }> = {
  2: { coins: 500, label: 'OG Crystal Chest (2 Tasks)' },
  5: { coins: 10_000, label: 'OG Diamond Chest (5 Tasks)' },
  8: { coins: 25_000, label: 'OG Royal Gift Chest (8 Tasks)' },
};

export async function getClaimedTaskChests(userUid: string): Promise<number[]> {
  const keys = getCycleKeys();
  const prefix = `${keys.daily}:`;
  const rows = await db
    .select({ referenceId: walletTransactions.referenceId })
    .from(walletTransactions)
    .where(
      and(
        eq(walletTransactions.userUid, userUid),
        eq(walletTransactions.referenceType, 'task_chest'),
        ilike(walletTransactions.referenceId, `${prefix}%`)
      )
    );
  const steps = rows
    .map((r) => {
      const parts = String(r.referenceId || '').split(':');
      return Number(parts[parts.length - 1]);
    })
    .filter((n) => n === 2 || n === 5 || n === 8);
  return Array.from(new Set(steps)).sort((a, b) => a - b);
}

export async function claimTaskChestAtomic(userUid: string, rawStep: number) {
  await ensureSeedData();
  const step = Number(rawStep);
  const rewardCfg = DAILY_TASK_CHEST_REWARDS[step];
  if (!rewardCfg) throw new Error('INVALID_CHEST_STEP');

  const keys = getCycleKeys();
  const activeTasks = await db
    .select()
    .from(tasks)
    .where(eq(tasks.active, true));
  const eligibleTasks = activeTasks.filter(
    (t) => t.id !== 'task-friend' && !t.title.toLowerCase().includes('add a friend')
  );
  const progRows = await db
    .select()
    .from(taskProgress)
    .where(eq(taskProgress.userUid, userUid));

  const completedCount = eligibleTasks.filter((t) => {
    const cycleKey =
      t.category === 'weekly' ? keys.weekly : t.category === 'event' ? 'event' : keys.daily;
    const p = progRows.find((r) => r.taskId === t.id && r.cycleKey === cycleKey);
    return p && (p.claimed || p.progress >= t.targetCount);
  }).length;

  const effectiveThreshold = Math.min(step, eligibleTasks.length);
  if (completedCount < effectiveThreshold) {
    throw new Error(`Complete at least ${effectiveThreshold} daily tasks first (${completedCount}/${effectiveThreshold}).`);
  }

  const idempotencyKey = `taskchest-${userUid}-${keys.daily}-${step}`;
  const chestResult = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ txId: walletTransactions.txId })
      .from(walletTransactions)
      .where(eq(walletTransactions.idempotencyKey, idempotencyKey));
    if (existing) {
      throw new Error('CHEST_ALREADY_CLAIMED');
    }

    await ensureUserWalletExists(userUid, tx);
    const [wallet] = await tx.select().from(wallets).where(eq(wallets.userUid, userUid)).for('update');
    const nextCoins = Number(wallet?.coins ?? 0) + rewardCfg.coins;
    await tx.update(wallets).set({ coins: nextCoins, updatedAt: new Date() }).where(eq(wallets.userUid, userUid));

    await tx.insert(walletTransactions).values({
      txId: `TX-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
      userUid,
      type: 'task_reward',
      amount: rewardCfg.coins,
      balanceAfter: nextCoins,
      referenceType: 'task_chest',
      referenceId: `${keys.daily}:${step}`,
      idempotencyKey,
      description: `Claimed ${rewardCfg.label} (+${rewardCfg.coins.toLocaleString()} coins)`,
    });

    return { step, coinsAwarded: rewardCfg.coins, coins: nextCoins, label: rewardCfg.label };
  });

  invalidateUserViewCache(userUid);
  return chestResult;
}

export const DAILY_LOGIN_CONFIG_KEY = 'daily_login_reward_config';
const DAILY_LOGIN_PROGRESS_PREFIX = 'daily_login_progress:';
const ALLOWED_DAILY_REWARD_TYPES = new Set(['gift', 'frame', 'entry', 'bubble', 'ring', 'decoration']);

export interface DailyLoginRewardItemCfg {
  itemType: 'gift' | 'frame' | 'entry' | 'bubble' | 'ring' | 'decoration';
  itemId: string;
  name: string;
  imageUrl?: string | null;
  quantity?: number;
  durationDays?: number | null;
}

export interface DailyLoginDayCfg {
  day: number;
  coins: number;
  label?: string;
  imageUrl?: string | null;
  rewards: DailyLoginRewardItemCfg[];
}

export interface DailyLoginConfigCfg {
  enabled: boolean;
  days: DailyLoginDayCfg[];
  updatedAt?: string;
}

export const DEFAULT_DAILY_LOGIN_REWARD_CONFIG: DailyLoginConfigCfg = {
  enabled: true,
  days: [
    { day: 1, coins: 10_000, label: '10K', imageUrl: null, rewards: [] },
    { day: 2, coins: 15_000, label: '15K', imageUrl: null, rewards: [] },
    { day: 3, coins: 20_000, label: '20K', imageUrl: null, rewards: [] },
    { day: 4, coins: 25_000, label: '25K', imageUrl: null, rewards: [] },
    { day: 5, coins: 30_000, label: '30K', imageUrl: null, rewards: [] },
    { day: 6, coins: 35_000, label: '35K', imageUrl: null, rewards: [] },
    {
      day: 7,
      coins: 50_000,
      label: '50K + Gift',
      imageUrl: null,
      rewards: [
        {
          itemType: 'gift',
          itemId: 'gift-royal-chariot',
          name: 'Special Gift',
          imageUrl: null,
          quantity: 1,
          durationDays: null,
        },
      ],
    },
  ],
};

function sanitizeDailyLoginConfig(raw: unknown): DailyLoginConfigCfg {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Partial<DailyLoginConfigCfg>;
  const enabled = typeof input.enabled === 'boolean' ? input.enabled : true;
  const rawDays = Array.isArray(input.days) ? input.days : [];
  const days: DailyLoginDayCfg[] = [];

  for (let d = 1; d <= 7; d++) {
    const found = rawDays.find((row) => Number(row?.day) === d);
    const fallback = DEFAULT_DAILY_LOGIN_REWARD_CONFIG.days[d - 1];
    const coins = found
      ? Math.max(0, Math.min(1_000_000_000, Math.floor(Number(found.coins ?? fallback.coins) || 0)))
      : fallback.coins;
    const rawRewards = found && Array.isArray(found.rewards) ? found.rewards : fallback.rewards;
    const rewards: DailyLoginRewardItemCfg[] = [];
    for (const r of rawRewards.slice(0, 8)) {
      if (!r || typeof r !== 'object') continue;
      const itemType = String(r.itemType || 'gift').toLowerCase() as DailyLoginRewardItemCfg['itemType'];
      if (!ALLOWED_DAILY_REWARD_TYPES.has(itemType)) continue;
      const itemId = String(r.itemId || '').trim().slice(0, 120);
      const name = String(r.name || itemId || 'Reward').trim().slice(0, 80);
      if (!itemId) continue;
      const imageUrlRaw = typeof r.imageUrl === 'string' ? r.imageUrl.trim() : '';
      const imageUrl =
        imageUrlRaw &&
        (imageUrlRaw.startsWith('/assets/') ||
          imageUrlRaw.startsWith('/api/media/') ||
          isSafeMediaReference(imageUrlRaw))
          ? imageUrlRaw.slice(0, 500)
          : null;
      rewards.push({
        itemType,
        itemId,
        name,
        imageUrl,
        quantity: Math.max(1, Math.min(999, Math.floor(Number(r.quantity || 1) || 1))),
        durationDays:
          r.durationDays !== null && r.durationDays !== undefined && Number(r.durationDays) > 0
            ? Math.max(1, Math.min(3650, Math.floor(Number(r.durationDays))))
            : null,
      });
    }
    const dayImgRaw = found && typeof found.imageUrl === 'string' ? found.imageUrl.trim() : '';
    const imageUrl =
      dayImgRaw &&
      (dayImgRaw.startsWith('/assets/') ||
        dayImgRaw.startsWith('/api/media/') ||
        isSafeMediaReference(dayImgRaw))
        ? dayImgRaw.slice(0, 500)
        : null;
    days.push({
      day: d,
      coins,
      label: found && typeof found.label === 'string' ? found.label.trim().slice(0, 40) : undefined,
      imageUrl,
      rewards,
    });
  }

  return {
    enabled,
    days,
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : undefined,
  };
}

export async function getDailyLoginRewardConfig(): Promise<DailyLoginConfigCfg> {
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, DAILY_LOGIN_CONFIG_KEY))
    .limit(1);
  if (!row || !row.value) return DEFAULT_DAILY_LOGIN_REWARD_CONFIG;
  return sanitizeDailyLoginConfig({
    ...row.value,
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : undefined,
  });
}

export async function saveDailyLoginRewardConfig(params: {
  actorUid: string;
  actorRole: AccountRole;
  config: unknown;
}): Promise<DailyLoginConfigCfg> {
  if (!isSuperAdminRole(params.actorRole)) {
    throw new Error('Only Super Admins can update Daily Login Rewards.');
  }
  const clean = sanitizeDailyLoginConfig(params.config);
  const now = new Date();
  const payload = {
    enabled: clean.enabled,
    days: clean.days,
    updatedAt: now.toISOString(),
  };

  await db
    .insert(platformSettings)
    .values({
      key: DAILY_LOGIN_CONFIG_KEY,
      value: payload as unknown as Record<string, unknown>,
      updatedByUid: params.actorUid,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        value: payload as unknown as Record<string, unknown>,
        updatedByUid: params.actorUid,
        updatedAt: now,
      },
    });

  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    action: 'update_daily_login_config',
    targetType: 'platform_settings',
    targetId: DAILY_LOGIN_CONFIG_KEY,
    details: {
      enabled: clean.enabled,
      totalCoins: clean.days.reduce((sum, d) => sum + d.coins, 0),
    },
  });

  return payload;
}

interface DailyLoginProgressRow {
  cycleNumber: number;
  lastClaimedDay: number; // 0..7
  lastClaimedResetKey: string | null;
  claimedDays: number[];
  totalClaimed: number;
  lastClaimedAt?: string | null;
}

function normalizeProgress(raw: unknown): DailyLoginProgressRow {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<DailyLoginProgressRow>;
  const cycleNumber = Math.max(1, Math.floor(Number(obj.cycleNumber || 1) || 1));
  const lastClaimedDay = Math.max(0, Math.min(7, Math.floor(Number(obj.lastClaimedDay || 0) || 0)));
  const lastClaimedResetKey =
    typeof obj.lastClaimedResetKey === 'string' && obj.lastClaimedResetKey.trim()
      ? obj.lastClaimedResetKey.trim()
      : null;
  const claimedDays = Array.isArray(obj.claimedDays)
    ? Array.from(
        new Set(
          obj.claimedDays
            .map((d) => Math.floor(Number(d)))
            .filter((d) => d >= 1 && d <= 7)
        )
      ).sort((a, b) => a - b)
    : [];
  const totalClaimed = Math.max(0, Math.floor(Number(obj.totalClaimed || 0) || 0));
  return {
    cycleNumber,
    lastClaimedDay,
    lastClaimedResetKey,
    claimedDays,
    totalClaimed,
    lastClaimedAt: typeof obj.lastClaimedAt === 'string' ? obj.lastClaimedAt : null,
  };
}

function computeNextDayState(progress: DailyLoginProgressRow, todayKey: string) {
  const alreadyClaimedToday = progress.lastClaimedResetKey === todayKey;
  if (alreadyClaimedToday) {
    return {
      alreadyClaimedToday: true,
      canClaimToday: false,
      currentDay: Math.max(1, Math.min(7, progress.lastClaimedDay || 1)),
      cycleNumber: progress.cycleNumber,
      claimedDays: progress.claimedDays,
    };
  }
  // Rolling 7-day cycle: after Day 7 is claimed on a prior day, start new cycle at Day 1
  if (progress.lastClaimedDay >= 7) {
    return {
      alreadyClaimedToday: false,
      canClaimToday: true,
      currentDay: 1,
      cycleNumber: progress.cycleNumber + 1,
      claimedDays: [] as number[],
    };
  }
  return {
    alreadyClaimedToday: false,
    canClaimToday: true,
    currentDay: Math.min(7, progress.lastClaimedDay + 1),
    cycleNumber: progress.cycleNumber,
    claimedDays: progress.claimedDays.filter((d) => d <= progress.lastClaimedDay),
  };
}

export async function getDailyLoginStatus(userUid: string) {
  const now = new Date();
  const meta = getDailyResetMetadata(now);
  const progressKey = `${DAILY_LOGIN_PROGRESS_PREFIX}${userUid}`;
  const [config, progressRow, existingTx] = await Promise.all([
    getDailyLoginRewardConfig(),
    db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, progressKey))
      .limit(1)
      .then((rows) => rows[0] ?? null),
    db
      .select({ txId: walletTransactions.txId })
      .from(walletTransactions)
      .where(eq(walletTransactions.idempotencyKey, `daily-login-${userUid}-${meta.dailyResetKey}`))
      .limit(1)
      .then((rows) => rows[0] ?? null),
  ]);

  const progress = normalizeProgress(progressRow?.value);
  if (existingTx && progress.lastClaimedResetKey !== meta.dailyResetKey) {
    progress.lastClaimedResetKey = meta.dailyResetKey;
    if (progress.lastClaimedDay < 1) progress.lastClaimedDay = 1;
    if (!progress.claimedDays.includes(progress.lastClaimedDay)) {
      progress.claimedDays.push(progress.lastClaimedDay);
    }
  }

  const state = computeNextDayState(progress, meta.dailyResetKey);
  const totalCoinsInCycle = config.days.reduce((sum, d) => sum + d.coins, 0);
  const canClaimToday = config.enabled && state.canClaimToday;

  return {
    awarded: false,
    alreadyAwarded: state.alreadyClaimedToday,
    amount: config.days[state.currentDay - 1]?.coins ?? 0,
    dailyResetKey: meta.dailyResetKey,
    serverNow: meta.serverNow,
    nextResetAt: meta.nextResetAt,
    enabled: config.enabled,
    canClaimToday,
    alreadyClaimedToday: state.alreadyClaimedToday,
    currentDay: state.currentDay,
    cycleNumber: state.cycleNumber,
    claimedDays: state.claimedDays,
    totalCoinsInCycle,
    days: config.days,
  };
}

export async function claimDailyLoginRewardAtomic(userUid: string) {
  const now = new Date();
  const meta = getDailyResetMetadata(now);
  const idempotencyKey = `daily-login-${userUid}-${meta.dailyResetKey}`;
  const progressKey = `${DAILY_LOGIN_PROGRESS_PREFIX}${userUid}`;

  const config = await getDailyLoginRewardConfig();
  if (!config.enabled) {
    const status = await getDailyLoginStatus(userUid);
    return { ok: false, error: 'Daily Login Rewards are currently disabled.', status };
  }

  const txOutcome = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ txId: walletTransactions.txId })
      .from(walletTransactions)
      .where(eq(walletTransactions.idempotencyKey, idempotencyKey))
      .limit(1);
    if (existing) {
      return { awarded: false as const, reason: 'already_claimed' as const };
    }

    await tx
      .insert(platformSettings)
      .values({
        key: progressKey,
        value: {
          cycleNumber: 1,
          lastClaimedDay: 0,
          lastClaimedResetKey: null,
          claimedDays: [],
          totalClaimed: 0,
        },
        updatedAt: now,
      })
      .onConflictDoNothing();

    const [progressRow] = await tx
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, progressKey))
      .for('update');

    const progress = normalizeProgress(progressRow?.value);
    const state = computeNextDayState(progress, meta.dailyResetKey);
    if (!state.canClaimToday) {
      return { awarded: false as const, reason: 'already_claimed' as const };
    }

    await ensureUserWalletExists(userUid, tx);
    const [wallet] = await tx.select().from(wallets).where(eq(wallets.userUid, userUid)).for('update');
    if (!wallet || wallet.isFrozen) {
      return { awarded: false as const, reason: 'wallet_frozen' as const };
    }

    const dayConfig = config.days[state.currentDay - 1] ?? config.days[0];
    const coinsToCredit = Math.max(0, Math.floor(Number(dayConfig.coins || 0)));
    const nextCoins = Number(wallet.coins ?? 0) + coinsToCredit;

    if (coinsToCredit > 0) {
      await tx
        .update(wallets)
        .set({ coins: nextCoins, updatedAt: now })
        .where(eq(wallets.userUid, userUid));
    }

    const rewardSummaryParts: string[] = [];
    if (coinsToCredit > 0) {
      rewardSummaryParts.push(`${coinsToCredit.toLocaleString()} OG Coins`);
    }

    // Grant any attached inventory/gift rewards (NO EXP!)
    const grantedRewards: DailyLoginRewardItemCfg[] = [];
    for (const r of dayConfig.rewards || []) {
      const qty = Math.max(1, Math.floor(Number(r.quantity || 1)));
      const category =
        r.itemType === 'gift'
          ? 'gift'
          : r.itemType === 'ring'
            ? 'ring'
            : r.itemType === 'frame'
              ? 'frame'
              : r.itemType === 'entry'
                ? 'entry'
                : r.itemType === 'bubble'
                  ? 'bubble'
                  : 'decoration';
      const [existingInv] = await tx
        .select()
        .from(userInventory)
        .where(and(eq(userInventory.userUid, userUid), eq(userInventory.itemId, r.itemId)))
        .for('update');
      const nextExpiry =
        r.durationDays && r.durationDays > 0
          ? new Date(
              Math.max(
                now.getTime(),
                existingInv?.expiresAt ? new Date(existingInv.expiresAt).getTime() : now.getTime()
              ) +
                r.durationDays * 86_400_000
            )
          : existingInv?.expiresAt ?? null;
      await tx
        .insert(userInventory)
        .values({
          userUid,
          itemId: r.itemId,
          category,
          quantity: qty,
          expiresAt: nextExpiry,
          cpUsesRemaining: category === 'ring' ? qty : 0,
        })
        .onConflictDoUpdate({
          target: [userInventory.userUid, userInventory.itemId],
          set: {
            quantity: sql`${userInventory.quantity} + ${qty}`,
            expiresAt: nextExpiry,
            ...(category === 'ring'
              ? { cpUsesRemaining: sql`${userInventory.cpUsesRemaining} + ${qty}` }
              : {}),
          },
        });
      grantedRewards.push(r);
      rewardSummaryParts.push(`${qty}× ${r.name}`);
    }

    await tx.insert(walletTransactions).values({
      txId: `TX-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
      userUid,
      type: 'daily_login_reward',
      amount: coinsToCredit,
      balanceAfter: nextCoins,
      referenceType: 'daily_login',
      referenceId: `${meta.dailyResetKey}:day-${state.currentDay}`,
      idempotencyKey,
      description: `Daily Login Reward Day ${state.currentDay} (${rewardSummaryParts.join(' + ') || 'Reward'})`,
    });

    const nextClaimedDays = Array.from(new Set([...state.claimedDays, state.currentDay])).sort(
      (a, b) => a - b
    );
    await tx
      .update(platformSettings)
      .set({
        value: {
          cycleNumber: state.cycleNumber,
          lastClaimedDay: state.currentDay,
          lastClaimedResetKey: meta.dailyResetKey,
          claimedDays: nextClaimedDays,
          totalClaimed: progress.totalClaimed + 1,
          lastClaimedAt: now.toISOString(),
        } as unknown as Record<string, unknown>,
        updatedByUid: userUid,
        updatedAt: now,
      })
      .where(eq(platformSettings.key, progressKey));

    await tx.insert(notifications).values({
      userUid,
      type: 'system',
      title: `Day ${state.currentDay} Daily Login Reward Claimed!`,
      body: `You claimed ${rewardSummaryParts.join(' + ')}. Come back tomorrow for your next reward!`,
      metadata: {
        dailyResetKey: meta.dailyResetKey,
        day: state.currentDay,
        cycleNumber: state.cycleNumber,
        amount: coinsToCredit,
        rewards: grantedRewards,
      },
    });

    return {
      awarded: true as const,
      day: state.currentDay,
      coinsCredited: coinsToCredit,
      rewards: grantedRewards,
      balanceAfter: nextCoins,
    };
  });

  if (txOutcome.awarded) {
    invalidateUserViewCache(userUid);
  }
  const status = await getDailyLoginStatus(userUid);
  if (!txOutcome.awarded) {
    return {
      ok: false,
      error:
        txOutcome.reason === 'wallet_frozen'
          ? 'Your wallet is currently frozen.'
          : 'You already claimed today’s Daily Login Reward.',
      status,
    };
  }
  return {
    ok: true,
    day: txOutcome.day,
    amount: txOutcome.coinsCredited,
    rewards: txOutcome.rewards,
    balanceAfter: txOutcome.balanceAfter,
    status: {
      ...status,
      awarded: true,
      alreadyAwarded: true,
      amount: txOutcome.coinsCredited,
      lastClaimedRewards: txOutcome.rewards,
    },
  };
}

// Read-only wrapper so login/bootstrap NEVER auto-claims before the user clicks Claim.
export async function grantDailyLoginRewardIfEligible(userUid: string) {
  return getDailyLoginStatus(userUid);
}

export async function adminGetTaskProgressList(limitCount = 120) {
  const keys = getCycleKeys();
  const [rows, allUsers, allTasks] = await Promise.all([
    db
      .select()
      .from(taskProgress)
      .orderBy(desc(taskProgress.id))
      .limit(Math.max(20, Math.min(300, limitCount))),
    db.select({ uid: users.uid, publicId: users.publicId, email: users.email }).from(users),
    db.select().from(tasks),
  ]);
  const userMap = new Map(allUsers.map((u) => [u.uid, u]));
  const taskMap = new Map(allTasks.map((t) => [t.id, t]));
  return rows.map((r) => {
    const u = userMap.get(r.userUid);
    const t = taskMap.get(r.taskId);
    return {
      id: r.id,
      userPublicId: u?.publicId || r.userUid,
      userEmail: u?.email || '',
      taskId: r.taskId,
      taskTitle: t?.title || r.taskId,
      targetCount: t?.targetCount ?? 1,
      rewardCoins: t?.rewardCoins ?? 0,
      cycleKey: r.cycleKey,
      isCurrentDailyCycle: r.cycleKey === keys.daily,
      progress: r.progress,
      claimed: r.claimed,
      claimedAt: r.claimedAt ? r.claimedAt.toISOString() : null,
    };
  });
}

export async function adminUpdateUserTaskProgress(params: {
  userIdentifier: string;
  taskId: string;
  progress?: number;
  claimed?: boolean;
}) {
  const targetUser = await resolveUserByUidOrPublicId(params.userIdentifier);
  if (!targetUser) throw new Error('User not found.');
  const [taskRow] = await db.select().from(tasks).where(eq(tasks.id, params.taskId));
  if (!taskRow) throw new Error('Task not found.');
  const keys = getCycleKeys();
  const cycleKey =
    taskRow.category === 'weekly' ? keys.weekly : taskRow.category === 'event' ? 'event' : keys.daily;

  const nextProgress =
    typeof params.progress === 'number'
      ? Math.max(0, Math.min(taskRow.targetCount, Math.floor(params.progress)))
      : taskRow.targetCount;
  const nextClaimed = Boolean(params.claimed);

  const [saved] = await db
    .insert(taskProgress)
    .values({
      userUid: targetUser.uid,
      taskId: taskRow.id,
      cycleKey,
      progress: nextProgress,
      claimed: nextClaimed,
      claimedAt: nextClaimed ? new Date() : null,
    })
    .onConflictDoUpdate({
      target: [taskProgress.userUid, taskProgress.taskId, taskProgress.cycleKey],
      set: {
        progress: nextProgress,
        claimed: nextClaimed,
        claimedAt: nextClaimed ? new Date() : null,
      },
    })
    .returning();

  return {
    ...saved,
    userPublicId: targetUser.publicId,
    taskTitle: taskRow.title,
  };
}

export async function buyShopItemAtomic(params: {
  userUid: string;
  itemId: string;
  category?: string;
  priceCoins?: number;
  durationDays?: number;
}) {
  await ensureSeedData();
  if (EXCLUSIVE_SYSTEM_ITEM_IDS.has(params.itemId)) {
    throw new Error('This exclusive Official Admin frame cannot be purchased or unlocked from the Shop.');
  }
  const purchaseResult = await db.transaction(async (tx) => {
    const [catalogItem] = await tx.select().from(shopItems).where(eq(shopItems.id, params.itemId));
    if (!catalogItem) {
      throw new Error('This shop item was not found in the official catalog.');
    }
    if (!catalogItem.active) {
      throw new Error('This shop item is currently unavailable.');
    }
    const authoritativePrice = Number(catalogItem.priceCoins);
    const authoritativeCategory = catalogItem.category;
    const authoritativeDurationDays = catalogItem.durationDays;

    if (authoritativeCategory === 'ring') {
      const ch = catalogItem?.distributionChannels as { coinPurchase?: boolean } | null | undefined;
      if (ch && ch.coinPurchase === false) {
        throw new Error('This ring is currently restricted by Admin and cannot be purchased with Coins.');
      }
    }

    const [wallet] = await tx.select().from(wallets).where(eq(wallets.userUid, params.userUid)).for('update');
    if (wallet?.isFrozen) throw new Error('Your wallet is currently frozen by Admin moderation.');
    if (!wallet || Number(wallet.coins) < authoritativePrice) throw new Error('INSUFFICIENT_COINS');

    const [existingInv] = await tx
      .select()
      .from(userInventory)
      .where(and(eq(userInventory.userUid, params.userUid), eq(userInventory.itemId, params.itemId)))
      .for('update');

    if (params.itemId === NEWBIE_WELCOME_FRAME_ID || params.itemId.startsWith('frame-vip-custom-')) {
      throw new Error('This exclusive profile frame cannot be purchased in the Shop.');
    }

    const nextCoins = Number(wallet.coins) - authoritativePrice;
    await tx
      .update(wallets)
      .set({
        coins: nextCoins,
        totalSpentCoins: Number(wallet.totalSpentCoins) + authoritativePrice,
        updatedAt: new Date(),
      })
      .where(eq(wallets.userUid, params.userUid));

    const expiresAt = authoritativeDurationDays
      ? new Date(Date.now() + authoritativeDurationDays * 86_400_000)
      : null;

    await tx
      .insert(userInventory)
      .values({
        userUid: params.userUid,
        itemId: params.itemId,
        category: authoritativeCategory,
        quantity: 1,
        expiresAt,
        cpUsesRemaining: authoritativeCategory === 'ring' ? 1 : 0,
        cpConsumedCount: 0,
      })
      .onConflictDoUpdate({
        target: [userInventory.userUid, userInventory.itemId],
        set: {
          purchasedAt: new Date(),
          expiresAt,
          ...(authoritativeCategory === 'ring'
            ? {
                quantity: sql`COALESCE(${userInventory.quantity}, 0) + 1`,
                cpUsesRemaining: sql`COALESCE(${userInventory.cpUsesRemaining}, 0) + 1`,
              }
            : authoritativeCategory === 'token' || authoritativeCategory === 'gift_card'
              ? { quantity: sql`COALESCE(${userInventory.quantity}, 0) + 1` }
              : {}),
        },
      });

    const shopTxId = `TX-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    if (authoritativePrice > 0) {
      await tx.insert(walletTransactions).values({
        txId: shopTxId,
        userUid: params.userUid,
        type: 'shop_spend',
        amount: -authoritativePrice,
        balanceAfter: nextCoins,
        referenceType: 'shop_item',
        referenceId: params.itemId,
        description: `Purchased ${authoritativeCategory}: ${catalogItem?.name || params.itemId}`,
      });
    }

    const completedAtIso = new Date().toISOString();
    const itemName = catalogItem?.name || params.itemId;
    const durationLabel = authoritativeDurationDays ? `${authoritativeDurationDays} Days` : 'Permanent';
    await tx.insert(notifications).values({
      userUid: params.userUid,
      type: 'payment',
      title: `Order Completed — ${itemName}`,
      body: [
        `Transaction ID: ${shopTxId}`,
        `Item: ${itemName} (${durationLabel})`,
        `Amount: ${authoritativePrice > 0 ? `${authoritativePrice.toLocaleString()} Coins` : 'Free'}`,
        `Payment: Completed · Order Status: Delivered`,
        `Time: ${completedAtIso}`,
      ].join(' | '),
      metadata: {
        orderId: shopTxId,
        transactionId: shopTxId,
        itemId: params.itemId,
        itemName,
        category: authoritativeCategory,
        coinsSpent: authoritativePrice,
        paymentStatus: 'Completed',
        orderStatus: 'Delivered',
        completedAt: completedAtIso,
      },
    });

    return { itemId: params.itemId, coins: nextCoins, expiresAt: expiresAt?.toISOString() ?? null };
  });

  invalidateUserViewCache(params.userUid);
  return purchaseResult;
}

// =========================================================================
// SOCIAL: FRIENDS, BLOCKS, DIRECT CHAT, MOMENTS, REPORTS, NOTIFICATIONS
// =========================================================================
export function makeDmThreadId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('__');
}

export async function isBlockedBetween(uidA: string, uidB: string): Promise<boolean> {
  const rows = await db
    .select()
    .from(friends)
    .where(
      and(
        eq(friends.status, 'blocked'),
        or(
          and(eq(friends.requesterUid, uidA), eq(friends.addresseeUid, uidB)),
          and(eq(friends.requesterUid, uidB), eq(friends.addresseeUid, uidA))
        )
      )
    );
  return rows.length > 0;
}

export async function cancelFriendRequest(actorUid: string, targetIdentifierOrRelId: string | number) {
  let rel: typeof friends.$inferSelect | undefined;
  if (typeof targetIdentifierOrRelId === 'number' || /^\d+$/.test(String(targetIdentifierOrRelId))) {
    const idNum = Number(targetIdentifierOrRelId);
    const [byId] = await db.select().from(friends).where(eq(friends.id, idNum));
    if (byId && byId.requesterUid === actorUid && byId.status === 'pending') {
      rel = byId;
    }
  }
  if (!rel) {
    const resolved = await resolveUserByUidOrPublicId(String(targetIdentifierOrRelId));
    if (resolved) {
      const [byTarget] = await db
        .select()
        .from(friends)
        .where(
          and(
            eq(friends.requesterUid, actorUid),
            eq(friends.addresseeUid, resolved.uid),
            eq(friends.status, 'pending')
          )
        );
      rel = byTarget;
    }
  }
  if (!rel) throw new Error('Outgoing pending friend request not found.');
  await db.delete(friends).where(eq(friends.id, rel.id));
  return { cancelledId: rel.id, addresseeUid: rel.addresseeUid };
}

export async function unfriendUser(actorUid: string, targetIdentifier: string) {
  const resolved = await resolveUserByUidOrPublicId(targetIdentifier);
  const targetUid = resolved?.uid || targetIdentifier;
  if (!targetUid || targetUid === actorUid) {
    throw new Error('Invalid target user.');
  }
  await db
    .delete(friends)
    .where(
      and(
        eq(friends.status, 'accepted'),
        or(
          and(eq(friends.requesterUid, actorUid), eq(friends.addresseeUid, targetUid)),
          and(eq(friends.requesterUid, targetUid), eq(friends.addresseeUid, actorUid))
        )
      )
    );
  return { unfriendedUid: targetUid, unfriendedPublicId: resolved?.publicId || targetIdentifier };
}

export async function unblockUser(actorUid: string, targetIdentifier: string) {
  const resolved = await resolveUserByUidOrPublicId(targetIdentifier);
  const targetUid = resolved?.uid || targetIdentifier;
  if (!targetUid || targetUid === actorUid) {
    throw new Error('Invalid target user.');
  }
  await db
    .delete(friends)
    .where(
      and(
        eq(friends.requesterUid, actorUid),
        eq(friends.addresseeUid, targetUid),
        eq(friends.status, 'blocked')
      )
    );
  return { unblockedPublicId: resolved?.publicId || targetIdentifier };
}

let ogBabaEnsuredPromise: Promise<void> | null = null;

export async function ensureOgBabaSystemAccount(): Promise<void> {
  if (!ogBabaEnsuredPromise) {
    ogBabaEnsuredPromise = (async () => {
      const now = new Date();
      await db
        .insert(users)
        .values({
          uid: OG_BABA_UID,
          publicId: OG_BABA_PUBLIC_ID,
          email: 'ogbaba@system.ogvelocity.local',
          role: 'super_admin',
          accountStatus: 'active',
          lastSeenAt: now,
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            publicId: OG_BABA_PUBLIC_ID,
            role: 'super_admin',
            accountStatus: 'active',
            updatedAt: now,
          },
        });

      await db
        .insert(profiles)
        .values({
          userUid: OG_BABA_UID,
          displayName: OG_BABA_DISPLAY_NAME,
          handle: '@ogbaba',
          bio: 'Official OG VELOCITY Announcements, Broadcasts, App Updates & Events.',
          photoUrl: OG_BABA_AVATAR_URL,
          equippedFrameId: OFFICIAL_ADMIN_FRAME_ID,
          gender: 'Other',
          country: 'India',
          age: 25,
          ornament: 'crown',
        })
        .onConflictDoUpdate({
          target: profiles.userUid,
          set: {
            displayName: OG_BABA_DISPLAY_NAME,
            handle: '@ogbaba',
            photoUrl: sql`COALESCE(NULLIF(${profiles.photoUrl}, ''), ${OG_BABA_AVATAR_URL})`,
            equippedFrameId: OFFICIAL_ADMIN_FRAME_ID,
            updatedAt: now,
          },
        });
    })().catch((err) => {
      ogBabaEnsuredPromise = null;
      throw err;
    });
  }
  await ogBabaEnsuredPromise;
}

let gabbarJiiEnsuredPromise: Promise<void> | null = null;

export async function ensureGabbarJiiSystemAccount(): Promise<void> {
  if (!gabbarJiiEnsuredPromise) {
    gabbarJiiEnsuredPromise = (async () => {
      const now = new Date();
      await db
        .insert(users)
        .values({
          uid: GABBAR_JII_UID,
          publicId: GABBAR_JII_PUBLIC_ID,
          email: 'gabbarjii@system.ogvelocity.local',
          role: 'super_admin',
          accountStatus: 'active',
          lastSeenAt: now,
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            publicId: GABBAR_JII_PUBLIC_ID,
            role: 'super_admin',
            accountStatus: 'active',
            updatedAt: now,
          },
        });

      await db
        .insert(profiles)
        .values({
          userUid: GABBAR_JII_UID,
          displayName: GABBAR_JII_DISPLAY_NAME,
          handle: '@gabbarjii',
          bio: 'Official OG VELOCITY Payment & Verification Confirmation Account.',
          photoUrl: GABBAR_JII_AVATAR_URL,
          equippedFrameId: OFFICIAL_ADMIN_FRAME_ID,
          gender: 'Other',
          country: 'India',
          age: 28,
          ornament: 'crown',
        })
        .onConflictDoUpdate({
          target: profiles.userUid,
          set: {
            displayName: GABBAR_JII_DISPLAY_NAME,
            handle: '@gabbarjii',
            photoUrl: sql`COALESCE(NULLIF(${profiles.photoUrl}, ''), ${GABBAR_JII_AVATAR_URL})`,
            equippedFrameId: OFFICIAL_ADMIN_FRAME_ID,
            updatedAt: now,
          },
        });
    })().catch((err) => {
      gabbarJiiEnsuredPromise = null;
      throw err;
    });
  }
  await gabbarJiiEnsuredPromise;
}

export async function getGabbarJiiProfile(): Promise<{
  uid: string;
  publicId: string;
  displayName: string;
  photoUrl: string;
  equippedFrameId: string;
}> {
  await ensureGabbarJiiSystemAccount();
  const [row] = await db
    .select({
      displayName: profiles.displayName,
      photoUrl: profiles.photoUrl,
      equippedFrameId: profiles.equippedFrameId,
    })
    .from(profiles)
    .where(eq(profiles.userUid, GABBAR_JII_UID))
    .limit(1);
  return {
    uid: GABBAR_JII_UID,
    publicId: GABBAR_JII_PUBLIC_ID,
    displayName: row?.displayName || GABBAR_JII_DISPLAY_NAME,
    photoUrl: row?.photoUrl || GABBAR_JII_AVATAR_URL,
    equippedFrameId: row?.equippedFrameId || OFFICIAL_ADMIN_FRAME_ID,
  };
}

export async function updateGabbarJiiProfilePhoto(params: {
  actorUid: string;
  actorRole: AccountRole;
  photoUrl: string;
}): Promise<{
  uid: string;
  publicId: string;
  displayName: string;
  photoUrl: string;
}> {
  if (!isSuperAdminRole(params.actorRole)) {
    throw new Error('Only authorized Super Admins can update the Gabbar jii profile picture.');
  }
  const cleanUrl = String(params.photoUrl || '').trim();
  if (
    !cleanUrl ||
    (!cleanUrl.startsWith('/api/media/') &&
      !cleanUrl.startsWith('/assets/') &&
      !isSafeMediaReference(cleanUrl))
  ) {
    throw new Error('Invalid Gabbar jii profile picture URL.');
  }
  await ensureGabbarJiiSystemAccount();
  const now = new Date();
  await db
    .update(profiles)
    .set({
      photoUrl: cleanUrl,
      updatedAt: now,
    })
    .where(eq(profiles.userUid, GABBAR_JII_UID));

  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    action: 'update_gabbar_jii_avatar',
    targetType: 'profile',
    targetId: GABBAR_JII_PUBLIC_ID,
    details: { photoUrl: cleanUrl },
  });

  invalidateUserViewCache(GABBAR_JII_UID);

  return {
    uid: GABBAR_JII_UID,
    publicId: GABBAR_JII_PUBLIC_ID,
    displayName: GABBAR_JII_DISPLAY_NAME,
    photoUrl: cleanUrl,
  };
}

export async function sendGabbarJiiPaymentMessage(params: {
  userUid: string;
  orderId: string;
  orderType: string;
  packageName: string;
  amountInr: number;
  coinsCredited: number;
  walletBalanceAfter: number;
  vipLevel?: number;
  vipDurationDays?: number;
  utrNumber?: string;
  approvedAt?: Date;
}) {
  await ensureGabbarJiiSystemAccount();
  const threadId = makeDmThreadId(params.userUid, GABBAR_JII_UID);
  const idempotencyMarker = `payment:${params.orderId}`;

  const existing = await db
    .select({ id: messages.id })
    .from(messages)
    .where(
      and(
        eq(messages.scope, 'dm'),
        eq(messages.threadId, threadId),
        sql`${messages.metadata}->>'paymentOrderId' = ${params.orderId}`
      )
    )
    .limit(1);
  if (existing[0]) {
    return { skipped: true, threadId, messageId: existing[0].id };
  }

  const when = params.approvedAt ? new Date(params.approvedAt) : new Date();
  const dateLabel = when.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const lines: string[] = ['✅ Payment Approved & Verified'];
  if (params.orderType === 'coins') {
    lines.push(`Package: ${params.packageName}`);
    lines.push(`Amount Paid: ₹${Number(params.amountInr || 0).toLocaleString('en-IN')}`);
    lines.push(`Coins Credited: +${Number(params.coinsCredited || 0).toLocaleString()} OG Coins`);
  } else if (params.orderType === 'vip') {
    lines.push(`VIP Plan: ${params.packageName}`);
    lines.push(`Amount Paid: ₹${Number(params.amountInr || 0).toLocaleString('en-IN')}`);
    lines.push(
      `Activated: VIP ${params.vipLevel || 1}${params.vipDurationDays ? ` (${params.vipDurationDays} days)` : ''}`
    );
  } else if (params.orderType === 'grand_offer') {
    lines.push(`Grand Offer: ${params.packageName}`);
    lines.push(`Amount Paid: ₹${Number(params.amountInr || 0).toLocaleString('en-IN')}`);
    if (params.coinsCredited > 0) {
      lines.push(`Coins Credited: +${Number(params.coinsCredited).toLocaleString()} OG Coins`);
    }
    if (params.vipLevel) {
      lines.push(`VIP Included: VIP ${params.vipLevel}${params.vipDurationDays ? ` (${params.vipDurationDays}d)` : ''}`);
    }
  } else if (params.orderType === 'og_packet') {
    lines.push(`OG Packet: ${params.packageName}`);
    lines.push(`Amount Paid: ₹${Number(params.amountInr || 0).toLocaleString('en-IN')}`);
    lines.push(`Packet Value: ${Number(params.coinsCredited || 0).toLocaleString()} OG Coins (Added to Bag)`);
  } else {
    lines.push(`Order: ${params.packageName}`);
    lines.push(`Amount Paid: ₹${Number(params.amountInr || 0).toLocaleString('en-IN')}`);
    if (params.coinsCredited > 0) {
      lines.push(`Coins Credited: +${Number(params.coinsCredited).toLocaleString()} OG Coins`);
    }
  }

  lines.push(`Updated Wallet Balance: ${Number(params.walletBalanceAfter || 0).toLocaleString()} OG Coins`);
  lines.push(`Order ID: ${params.orderId}${params.utrNumber ? ` · UTR: ${params.utrNumber}` : ''}`);
  lines.push(`Time: ${dateLabel}`);
  lines.push(`Thank you for topping up on OG VELOCITY!`);

  const body = lines.join('\n');
  const [inserted] = await db
    .insert(messages)
    .values({
      scope: 'dm',
      threadId,
      senderUid: GABBAR_JII_UID,
      recipientUid: params.userUid,
      kind: 'chat',
      body,
      metadata: {
        systemAccount: 'gabbar_jii',
        paymentOrderId: params.orderId,
        idempotencyMarker,
        orderType: params.orderType,
        amountInr: params.amountInr,
        coinsCredited: params.coinsCredited,
        walletBalanceAfter: params.walletBalanceAfter,
      },
      readAt: null,
    })
    .returning();

  return { skipped: false, threadId, message: inserted };
}

export async function getOgBabaProfile(): Promise<{
  uid: string;
  publicId: string;
  displayName: string;
  photoUrl: string;
  equippedFrameId: string;
}> {
  await ensureOgBabaSystemAccount();
  const [row] = await db
    .select({
      displayName: profiles.displayName,
      photoUrl: profiles.photoUrl,
      equippedFrameId: profiles.equippedFrameId,
    })
    .from(profiles)
    .where(eq(profiles.userUid, OG_BABA_UID))
    .limit(1);
  return {
    uid: OG_BABA_UID,
    publicId: OG_BABA_PUBLIC_ID,
    displayName: row?.displayName || OG_BABA_DISPLAY_NAME,
    photoUrl: row?.photoUrl || OG_BABA_AVATAR_URL,
    equippedFrameId: row?.equippedFrameId || OFFICIAL_ADMIN_FRAME_ID,
  };
}

export async function updateOgBabaProfilePhoto(params: {
  actorUid: string;
  actorRole: AccountRole;
  photoUrl: string;
}): Promise<{
  uid: string;
  publicId: string;
  displayName: string;
  photoUrl: string;
}> {
  if (!isSuperAdminRole(params.actorRole)) {
    throw new Error('Only authorized Super Admins can update the OG BABA profile picture.');
  }
  const cleanUrl = String(params.photoUrl || '').trim();
  if (
    !cleanUrl ||
    (!cleanUrl.startsWith('/api/media/') &&
      !cleanUrl.startsWith('/assets/') &&
      !isSafeMediaReference(cleanUrl))
  ) {
    throw new Error('Invalid OG BABA profile picture URL.');
  }
  await ensureOgBabaSystemAccount();
  const now = new Date();
  await db
    .update(profiles)
    .set({
      photoUrl: cleanUrl,
      updatedAt: now,
    })
    .where(eq(profiles.userUid, OG_BABA_UID));

  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    action: 'update_og_baba_avatar',
    targetType: 'profile',
    targetId: OG_BABA_PUBLIC_ID,
    details: { photoUrl: cleanUrl },
  });

  invalidateUserViewCache(OG_BABA_UID);

  return {
    uid: OG_BABA_UID,
    publicId: OG_BABA_PUBLIC_ID,
    displayName: OG_BABA_DISPLAY_NAME,
    photoUrl: cleanUrl,
  };
}

let velocityOfficialEnsuredPromise: Promise<void> | null = null;

export async function ensureVelocityOfficialSystemAccount(): Promise<void> {
  if (!velocityOfficialEnsuredPromise) {
    velocityOfficialEnsuredPromise = (async () => {
      const now = new Date();
      // Scoped Moments-only official account — explicitly NOT granted super_admin permissions
      await db
        .insert(users)
        .values({
          uid: VELOCITY_OFFICIAL_UID,
          publicId: VELOCITY_OFFICIAL_PUBLIC_ID,
          email: 'velocityofficial@system.ogvelocity.local',
          role: 'user',
          accountStatus: 'active',
          lastSeenAt: now,
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            publicId: VELOCITY_OFFICIAL_PUBLIC_ID,
            role: 'user',
            accountStatus: 'active',
            updatedAt: now,
          },
        });

      await db
        .insert(profiles)
        .values({
          userUid: VELOCITY_OFFICIAL_UID,
          displayName: VELOCITY_OFFICIAL_DISPLAY_NAME,
          handle: '@velocityofficial',
          bio: 'Official OG VELOCITY Moments, Community Highlights & Event Stories.',
          photoUrl: VELOCITY_OFFICIAL_AVATAR_URL,
          gender: 'Other',
          country: 'India',
          age: 24,
          ornament: 'crown',
        })
        .onConflictDoUpdate({
          target: profiles.userUid,
          set: {
            displayName: VELOCITY_OFFICIAL_DISPLAY_NAME,
            handle: '@velocityofficial',
            photoUrl: sql`COALESCE(NULLIF(${profiles.photoUrl}, ''), ${VELOCITY_OFFICIAL_AVATAR_URL})`,
            updatedAt: now,
          },
        });
    })().catch((err) => {
      velocityOfficialEnsuredPromise = null;
      throw err;
    });
  }
  await velocityOfficialEnsuredPromise;
}

export async function getVelocityOfficialProfile(): Promise<{
  uid: string;
  publicId: string;
  displayName: string;
  photoUrl: string;
  role: 'user';
  permissions: string[];
}> {
  await ensureVelocityOfficialSystemAccount();
  const [row] = await db
    .select({
      displayName: profiles.displayName,
      photoUrl: profiles.photoUrl,
    })
    .from(profiles)
    .where(eq(profiles.userUid, VELOCITY_OFFICIAL_UID))
    .limit(1);
  return {
    uid: VELOCITY_OFFICIAL_UID,
    publicId: VELOCITY_OFFICIAL_PUBLIC_ID,
    displayName: row?.displayName || VELOCITY_OFFICIAL_DISPLAY_NAME,
    photoUrl: row?.photoUrl || VELOCITY_OFFICIAL_AVATAR_URL,
    role: 'user',
    permissions: ['moments:read', 'moments:create', 'moments:upload', 'moments:publish', 'moments:delete_own'],
  };
}

export async function updateVelocityOfficialProfilePhoto(params: {
  actorUid: string;
  actorRole: AccountRole;
  photoUrl: string;
}): Promise<{
  uid: string;
  publicId: string;
  displayName: string;
  photoUrl: string;
}> {
  if (!['admin', 'super_admin', 'content_gift_admin'].includes(params.actorRole)) {
    throw new Error('Unauthorized to update VELOCITY OFFICIAL profile picture.');
  }
  const cleanUrl = String(params.photoUrl || '').trim();
  if (
    !cleanUrl ||
    (!cleanUrl.startsWith('/api/media/') &&
      !cleanUrl.startsWith('/assets/') &&
      !isSafeMediaReference(cleanUrl))
  ) {
    throw new Error('Invalid VELOCITY OFFICIAL profile picture URL.');
  }
  await ensureVelocityOfficialSystemAccount();
  const now = new Date();
  await db
    .update(profiles)
    .set({
      photoUrl: cleanUrl,
      updatedAt: now,
    })
    .where(eq(profiles.userUid, VELOCITY_OFFICIAL_UID));

  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    action: 'update_velocity_official_avatar',
    targetType: 'profile',
    targetId: VELOCITY_OFFICIAL_PUBLIC_ID,
    details: { photoUrl: cleanUrl },
  });

  invalidateUserViewCache(VELOCITY_OFFICIAL_UID);

  return {
    uid: VELOCITY_OFFICIAL_UID,
    publicId: VELOCITY_OFFICIAL_PUBLIC_ID,
    displayName: VELOCITY_OFFICIAL_DISPLAY_NAME,
    photoUrl: cleanUrl,
  };
}

export async function listVelocityOfficialMoments(limit = 40): Promise<
  Array<{
    id: string;
    caption: string;
    mediaType: string;
    mediaUrl: string | null;
    likesCount: number;
    commentsCount: number;
    sharesCount: number;
    createdAt: Date;
  }>
> {
  await ensureVelocityOfficialSystemAccount();
  const rows = await db
    .select({
      id: posts.id,
      caption: posts.caption,
      mediaType: posts.mediaType,
      mediaUrl: posts.mediaUrl,
      likesCount: posts.likesCount,
      commentsCount: posts.commentsCount,
      sharesCount: posts.sharesCount,
      createdAt: posts.createdAt,
    })
    .from(posts)
    .where(and(eq(posts.authorUid, VELOCITY_OFFICIAL_UID), eq(posts.status, 'active')))
    .orderBy(desc(posts.createdAt))
    .limit(Math.min(100, Math.max(1, limit)));
  return rows;
}

export async function publishVelocityOfficialMoment(params: {
  actorUid: string;
  actorPublicId: string;
  actorRole: AccountRole;
  caption: string;
  mediaType: 'text' | 'photo' | 'video';
  mediaUrl: string | null;
}): Promise<{
  id: string;
  authorUid: string;
  authorPublicId: string;
  authorName: string;
  authorPhoto: string;
  caption: string;
  mediaType: string;
  mediaUrl: string | null;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  createdAt: Date;
}> {
  if (!['admin', 'super_admin', 'content_gift_admin'].includes(params.actorRole)) {
    throw new Error('Unauthorized to publish Moments under VELOCITY OFFICIAL.');
  }
  const cleanCaption = String(params.caption || '').trim().slice(0, 1000);
  const cleanMediaUrl = params.mediaUrl ? String(params.mediaUrl).trim() : null;
  if (cleanMediaUrl && !isSafeMediaReference(cleanMediaUrl, true)) {
    throw new Error('Invalid media URL or format.');
  }
  if (!cleanCaption && !cleanMediaUrl) {
    throw new Error('Caption or media (photo/video) is required to publish a Moment.');
  }
  const finalMediaType: 'text' | 'photo' | 'video' =
    params.mediaType === 'video' ? 'video' : cleanMediaUrl ? 'photo' : 'text';

  const voProfile = await getVelocityOfficialProfile();
  const id = `PST-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
  const [created] = await db
    .insert(posts)
    .values({
      id,
      authorUid: VELOCITY_OFFICIAL_UID,
      mediaType: finalMediaType,
      mediaUrl: cleanMediaUrl,
      caption: cleanCaption,
      status: 'active',
    })
    .returning();

  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    action: 'velocity_official_publish_moment',
    targetType: 'post',
    targetId: created.id,
    details: {
      authorPublicId: VELOCITY_OFFICIAL_PUBLIC_ID,
      mediaType: finalMediaType,
      hasMedia: Boolean(cleanMediaUrl),
      dispatchedByPublicId: params.actorPublicId,
    },
  });

  return {
    id: created.id,
    authorUid: VELOCITY_OFFICIAL_PUBLIC_ID,
    authorPublicId: VELOCITY_OFFICIAL_PUBLIC_ID,
    authorName: voProfile.displayName,
    authorPhoto: voProfile.photoUrl,
    caption: created.caption,
    mediaType: created.mediaType,
    mediaUrl: created.mediaUrl,
    likesCount: created.likesCount,
    commentsCount: created.commentsCount,
    sharesCount: created.sharesCount,
    createdAt: created.createdAt,
  };
}

export async function deleteVelocityOfficialMoment(params: {
  postId: string;
  actorUid: string;
  actorRole: AccountRole;
}): Promise<{ deletedPostId: string }> {
  if (!['admin', 'super_admin', 'content_gift_admin'].includes(params.actorRole)) {
    throw new Error('Unauthorized to delete VELOCITY OFFICIAL Moments.');
  }
  const [existing] = await db
    .select({ id: posts.id, authorUid: posts.authorUid })
    .from(posts)
    .where(eq(posts.id, params.postId))
    .limit(1);
  if (!existing || existing.authorUid !== VELOCITY_OFFICIAL_UID) {
    throw new Error('VELOCITY OFFICIAL Moment post not found.');
  }
  const outcome = await deleteMomentPost({
    postId: params.postId,
    actorUid: VELOCITY_OFFICIAL_UID,
    allowModerator: true,
  });
  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    action: 'velocity_official_delete_moment',
    targetType: 'post',
    targetId: params.postId,
    details: { authorPublicId: VELOCITY_OFFICIAL_PUBLIC_ID },
  });
  return outcome;
}

export async function getOgBabaReadCursor(viewerUid: string): Promise<Date | null> {
  const threadId = makeDmThreadId(viewerUid, OG_BABA_UID);
  const [row] = await db
    .select({ readAt: messages.readAt, createdAt: messages.createdAt })
    .from(messages)
    .where(
      and(
        eq(messages.scope, 'og_baba_cursor'),
        eq(messages.threadId, threadId),
        eq(messages.senderUid, viewerUid)
      )
    )
    .orderBy(desc(messages.id))
    .limit(1);
  return row?.readAt ?? row?.createdAt ?? null;
}

export async function markOgBabaRead(viewerUid: string, now = new Date()): Promise<Date> {
  const threadId = makeDmThreadId(viewerUid, OG_BABA_UID);
  const [existing] = await db
    .select({ id: messages.id })
    .from(messages)
    .where(
      and(
        eq(messages.scope, 'og_baba_cursor'),
        eq(messages.threadId, threadId),
        eq(messages.senderUid, viewerUid)
      )
    )
    .limit(1);
  if (existing) {
    await db
      .update(messages)
      .set({ readAt: now, body: now.toISOString() })
      .where(eq(messages.id, existing.id));
  } else {
    await db.insert(messages).values({
      scope: 'og_baba_cursor',
      threadId,
      senderUid: viewerUid,
      recipientUid: OG_BABA_UID,
      body: now.toISOString(),
      kind: 'system',
      readAt: now,
    });
  }
  await db
    .update(messages)
    .set({ readAt: now })
    .where(
      and(
        eq(messages.scope, 'dm'),
        eq(messages.threadId, threadId),
        eq(messages.recipientUid, viewerUid),
        isNull(messages.readAt)
      )
    );
  return now;
}

export async function countUnreadOgBabaBroadcasts(viewerUid: string): Promise<number> {
  const cursor = await getOgBabaReadCursor(viewerUid);
  const cutoff = cursor ?? new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [row] = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(notifications)
    .where(and(isNull(notifications.userUid), sql`${notifications.createdAt} > ${cutoff}`));
  return Number(row?.count ?? 0);
}

export function formatOgBabaBroadcastBody(title?: string | null, body?: string | null): string {
  const cleanTitle = String(title || '').trim();
  const cleanBody = String(body || '').trim();
  if (cleanTitle && cleanBody && cleanTitle !== cleanBody && cleanTitle !== 'Official Announcement') {
    return `📢 ${cleanTitle}\n${cleanBody}`;
  }
  return cleanBody || cleanTitle || 'Official OG VELOCITY Announcement';
}

export async function listOgBabaBroadcastMessages(
  viewerUid: string,
  viewerPublicId: string,
  limit = 40,
  beforeDate?: Date | null
) {
  await ensureOgBabaSystemAccount();
  const threadId = makeDmThreadId(viewerUid, OG_BABA_UID);
  const [cursor, globalRows, directRows] = await Promise.all([
    getOgBabaReadCursor(viewerUid),
    db
      .select()
      .from(notifications)
      .where(
        and(
          isNull(notifications.userUid),
          beforeDate ? lt(notifications.createdAt, beforeDate) : undefined
        )
      )
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(limit + 1),
    db
      .select()
      .from(messages)
      .where(
        and(
          eq(messages.scope, 'dm'),
          eq(messages.threadId, threadId),
          beforeDate ? lt(messages.createdAt, beforeDate) : undefined
        )
      )
      .orderBy(desc(messages.createdAt), desc(messages.id))
      .limit(limit + 1),
  ]);

  const cursorMs = cursor ? cursor.getTime() : 0;
  type SerializedOgMsg = {
    id: string;
    senderUid: string;
    recipientUid: string;
    senderName: string;
    senderRole: AccountRole;
    senderIsOfficial: boolean;
    body: string;
    imageUrl: string | null;
    audioUrl: string | null;
    kind: string;
    deleted: boolean;
    replyTo: null;
    readAt: string | null;
    status: 'delivered' | 'read';
    createdAt: string;
    _sortMs: number;
  };

  const merged: SerializedOgMsg[] = [];
  for (const n of globalRows) {
    const createdMs = n.createdAt.getTime();
    const isRead = cursorMs >= createdMs;
    merged.push({
      id: `ogbaba-notif-${n.id}`,
      senderUid: OG_BABA_PUBLIC_ID,
      recipientUid: viewerPublicId,
      senderName: OG_BABA_DISPLAY_NAME,
      senderRole: 'super_admin',
      senderIsOfficial: true,
      body: formatOgBabaBroadcastBody(n.title, n.body),
      imageUrl: null,
      audioUrl: null,
      kind: 'chat',
      deleted: false,
      replyTo: null,
      readAt: isRead && cursor ? cursor.toISOString() : null,
      status: isRead ? 'read' : 'delivered',
      createdAt: n.createdAt.toISOString(),
      _sortMs: createdMs,
    });
  }
  for (const m of directRows) {
    const parsed = parseDmBodyWithReply(m.body);
    const createdMs = m.createdAt.getTime();
    const isFromOgBaba = m.senderUid === OG_BABA_UID;
    merged.push({
      id: String(m.id),
      senderUid: isFromOgBaba ? OG_BABA_PUBLIC_ID : viewerPublicId,
      recipientUid: isFromOgBaba ? viewerPublicId : OG_BABA_PUBLIC_ID,
      senderName: isFromOgBaba ? OG_BABA_DISPLAY_NAME : 'You',
      senderRole: isFromOgBaba ? 'super_admin' : 'normal_user',
      senderIsOfficial: isFromOgBaba,
      body: m.kind === 'deleted' ? 'This message was deleted' : parsed.text,
      imageUrl: m.kind === 'voice' ? null : m.imageUrl,
      audioUrl: m.kind === 'voice' ? m.imageUrl : null,
      kind: m.kind || 'chat',
      deleted: m.kind === 'deleted',
      replyTo: null,
      readAt: m.readAt ? m.readAt.toISOString() : null,
      status: m.readAt ? 'read' : 'delivered',
      createdAt: m.createdAt.toISOString(),
      _sortMs: createdMs,
    });
  }

  merged.sort((a, b) => b._sortMs - a._sortMs);
  const hasMore = merged.length > limit;
  const page = merged
    .slice(0, limit)
    .reverse()
    .map(({ _sortMs: _discard, ...rest }) => rest);

  return { hasMore, messages: page };
}

export async function publishOfficialOgBabaBroadcast(params: {
  actorUid: string;
  actorPublicId: string;
  actorRole: AccountRole;
  title?: string | null;
  body: string;
  notifType?: string;
  clientRequestId?: string | null;
}): Promise<{
  notification: typeof notifications.$inferSelect;
  deduplicated: boolean;
  ogBabaMessage: {
    id: string;
    senderUid: string;
    recipientUid: string;
    senderName: string;
    senderRole: AccountRole;
    senderIsOfficial: boolean;
    body: string;
    kind: string;
    createdAt: string;
  };
}> {
  if (!isAppAdminRole(params.actorRole)) {
    throw new Error('Only authorized Admins and Super Admins can publish Official OG BABA broadcasts.');
  }
  await ensureOgBabaSystemAccount();
  const title = String(params.title || '').trim().slice(0, 140) || 'Official Announcement';
  const body = String(params.body || '').trim().slice(0, 1500);
  if (!body) {
    throw new Error('Broadcast message body is required.');
  }
  const allowedTypes = new Set(['announcement', 'broadcast', 'event', 'system']);
  const notifType = allowedTypes.has(String(params.notifType || '').trim().toLowerCase())
    ? String(params.notifType).trim().toLowerCase()
    : 'broadcast';
  const reqKey = String(params.clientRequestId || '').trim().slice(0, 80) || null;

  // Duplicate broadcast prevention: reject accidental double-submits within 60 seconds
  const dedupSince = new Date(Date.now() - 60_000);
  const recentBroadcasts = await db
    .select()
    .from(notifications)
    .where(and(isNull(notifications.userUid), sql`${notifications.createdAt} >= ${dedupSince}`))
    .orderBy(desc(notifications.createdAt))
    .limit(15);

  const duplicate = recentBroadcasts.find((n) => {
    const meta = (n.metadata ?? {}) as Record<string, unknown>;
    if (reqKey && meta.clientRequestId === reqKey) return true;
    return n.title.trim() === title && n.body.trim() === body;
  });

  const record = duplicate
    ? duplicate
    : (
        await db
          .insert(notifications)
          .values({
            userUid: null,
            type: notifType,
            title,
            body,
            metadata: {
              senderUid: OG_BABA_PUBLIC_ID,
              actorPublicId: params.actorPublicId,
              actorRole: params.actorRole,
              senderName: OG_BABA_DISPLAY_NAME,
              senderRole: 'super_admin',
              senderIsOfficial: true,
              isOfficialBroadcast: true,
              channel: OG_BABA_UID,
              ...(reqKey ? { clientRequestId: reqKey } : {}),
            },
          })
          .returning()
      )[0];

  if (!duplicate) {
    await db.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      action: 'publish_og_baba_broadcast',
      targetType: 'notification',
      targetId: String(record.id),
      details: {
        title,
        notifType,
        channel: OG_BABA_PUBLIC_ID,
        senderIsOfficial: true,
        isOfficialBroadcast: true,
      },
    });
  }

  return {
    notification: record,
    deduplicated: Boolean(duplicate),
    ogBabaMessage: {
      id: `ogbaba-notif-${record.id}`,
      senderUid: OG_BABA_PUBLIC_ID,
      recipientUid: 'ALL',
      senderName: OG_BABA_DISPLAY_NAME,
      senderRole: 'super_admin',
      senderIsOfficial: true,
      body: formatOgBabaBroadcastBody(record.title, record.body),
      kind: 'chat',
      createdAt: record.createdAt.toISOString(),
    },
  };
}

export async function listOgBabaBroadcastHistory(limit = 60): Promise<{
  ogBaba: { uid: string; publicId: string; displayName: string; photoUrl: string };
  totalRegisteredUsers: number;
  broadcasts: Array<{
    id: number;
    title: string;
    body: string;
    formattedBody: string;
    type: string;
    createdAt: string;
    dispatchedByPublicId: string | null;
    dispatchedByRole: string | null;
  }>;
}> {
  await ensureOgBabaSystemAccount();
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit || 60)));
  const [ogBaba, userCountRows, rows] = await Promise.all([
    getOgBabaProfile(),
    db
      .select({ count: sql<number>`COUNT(*)` })
      .from(users)
      .where(ne(users.uid, OG_BABA_UID)),
    db
      .select()
      .from(notifications)
      .where(isNull(notifications.userUid))
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(safeLimit),
  ]);

  return {
    ogBaba,
    totalRegisteredUsers: Number(userCountRows[0]?.count ?? 0),
    broadcasts: rows.map((n) => {
      const meta = (n.metadata ?? {}) as Record<string, unknown>;
      return {
        id: n.id,
        title: n.title,
        body: n.body,
        formattedBody: formatOgBabaBroadcastBody(n.title, n.body),
        type: n.type || 'broadcast',
        createdAt: n.createdAt.toISOString(),
        dispatchedByPublicId:
          typeof meta.actorPublicId === 'string' && meta.actorPublicId.trim()
            ? meta.actorPublicId.trim()
            : null,
        dispatchedByRole:
          typeof meta.actorRole === 'string' && meta.actorRole.trim()
            ? meta.actorRole.trim()
            : null,
      };
    }),
  };
}

export async function listDmThreadsForUser(viewerUid: string) {
  await Promise.all([ensureOgBabaSystemAccount(), ensureGabbarJiiSystemAccount()]);

  const [recentRows, latestGlobalBroadcastRows, unreadOgBabaBroadcasts] = await Promise.all([
    db
      .select()
      .from(messages)
      .where(
        and(
          eq(messages.scope, 'dm'),
          or(eq(messages.senderUid, viewerUid), eq(messages.recipientUid, viewerUid))
        )
      )
      .orderBy(desc(messages.createdAt), desc(messages.id))
      .limit(450),
    db
      .select()
      .from(notifications)
      .where(isNull(notifications.userUid))
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(1),
    countUnreadOgBabaBroadcasts(viewerUid),
  ]);

  const latestByPeer = new Map<string, typeof messages.$inferSelect>();
  const unreadByPeer = new Map<string, number>();

  for (const row of recentRows) {
    const peerUid = row.senderUid === viewerUid ? row.recipientUid : row.senderUid;
    if (!peerUid || peerUid === viewerUid) continue;
    if (!latestByPeer.has(peerUid)) {
      latestByPeer.set(peerUid, row);
    }
    if (row.recipientUid === viewerUid && !row.readAt) {
      unreadByPeer.set(peerUid, (unreadByPeer.get(peerUid) ?? 0) + 1);
    }
  }

  const peerUidSet = new Set<string>(Array.from(latestByPeer.keys()));
  peerUidSet.add(OG_BABA_UID);
  const peerUids = Array.from(peerUidSet);

  const [peerUsers, peerProfiles, peerVips, relRows] = await Promise.all([
    db
      .select({
        uid: users.uid,
        publicId: users.publicId,
        role: users.role,
        accountStatus: users.accountStatus,
        lastSeenAt: users.lastSeenAt,
        customTitleId: users.customTitleId,
        customTitleExpiresAt: users.customTitleExpiresAt,
        customTitleAssignedBy: users.customTitleAssignedBy,
        customTitleAssignedAt: users.customTitleAssignedAt,
      })
      .from(users)
      .where(inArray(users.uid, peerUids)),
    db
      .select({
        userUid: profiles.userUid,
        displayName: profiles.displayName,
        photoUrl: profiles.photoUrl,
        equippedFrameId: profiles.equippedFrameId,
        hideLastSeen: profiles.hideLastSeen,
      })
      .from(profiles)
      .where(inArray(profiles.userUid, peerUids)),
    db
      .select({
        userUid: vipMemberships.userUid,
        vipLevel: vipMemberships.vipLevel,
        vipStatus: vipMemberships.vipStatus,
        expiresAt: vipMemberships.expiresAt,
      })
      .from(vipMemberships)
      .where(inArray(vipMemberships.userUid, peerUids)),
    db
      .select({
        requesterUid: friends.requesterUid,
        addresseeUid: friends.addresseeUid,
        status: friends.status,
      })
      .from(friends)
      .where(
        or(
          and(eq(friends.requesterUid, viewerUid), inArray(friends.addresseeUid, peerUids)),
          and(eq(friends.addresseeUid, viewerUid), inArray(friends.requesterUid, peerUids))
        )
      ),
  ]);

  const blockedPeers = new Set<string>();
  const acceptedPeers = new Set<string>();
  for (const r of relRows) {
    const peer = r.requesterUid === viewerUid ? r.addresseeUid : r.requesterUid;
    if (r.status === 'blocked') blockedPeers.add(peer);
    if (r.status === 'accepted') acceptedPeers.add(peer);
  }

  const nowMs = Date.now();
  const userMap = new Map(peerUsers.map((u) => [u.uid, u]));
  const profileMap = new Map(peerProfiles.map((p) => [p.userUid, p]));
  const vipMap = new Map(
    peerVips.map((v) => {
      const active = v.vipStatus === 'active' && (!v.expiresAt || v.expiresAt.getTime() > nowMs);
      return [v.userUid, active ? Math.max(0, Number(v.vipLevel ?? 0)) : 0];
    })
  );

  const validFrames = await resolveValidFramesForUids(peerUids);

  const threads: Array<{
    partnerUid: string;
    partnerName: string;
    partnerAvatarId: string;
    partnerPhotoUrl?: string | null;
    partnerVipLevel: number;
    partnerEquippedFrameId?: string | null;
    partnerRole?: AccountRole;
    partnerIsOfficialAdmin?: boolean;
    isOfficialPinned?: boolean;
    partnerCustomTitle?: UserCustomTitle | null;
    partnerLastSeenAt?: string | null;
    partnerHideLastSeen?: boolean;
    isFriend: boolean;
    unreadCount: number;
    lastMessage: string;
    lastKind: string;
    lastMessageAt: string | null;
  }> = [];

  const buildPreview = (latest?: typeof messages.$inferSelect) => {
    if (!latest) return 'Official OG VELOCITY Announcements & Updates';
    const parsedLatest = parseDmBodyWithReply(latest.body);
    let previewText = parsedLatest.text;
    if (latest.kind === 'deleted') {
      previewText = 'This message was deleted';
    } else if (latest.kind === 'voice') {
      previewText = '🎤 Voice message';
    } else if (latest.kind === 'sticker') {
      previewText = '🐻 Sticker';
    } else if (latest.kind === 'gif') {
      previewText = '✨ GIF';
    } else if (latest.kind === 'emote') {
      previewText = '😄 Emote';
    } else if (latest.kind === 'cp_proposal') {
      previewText = '💍 CP Proposal';
    } else if (latest.kind === 'gift') {
      try {
        const parsed = JSON.parse(latest.body) as { giftName?: string; quantity?: number };
        previewText = `🎁 Sent ${parsed.quantity || 1}x ${parsed.giftName || 'Gift'}`;
      } catch {
        previewText = '🎁 Sent a Gift';
      }
    } else if (latest.kind === 'og_packet') {
      previewText = '🧧 OG Packet';
    } else if (latest.imageUrl && (!previewText || previewText === '📷 Photo')) {
      previewText = '📷 Photo';
    }
    return previewText;
  };

  // Permanently pin OG BABA Official Broadcast account at index 0 for EVERY user (existing, new & Super Admin)
  const latestBroadcast = latestGlobalBroadcastRows[0] ?? null;
  const latestDirectOgBaba = latestByPeer.get(OG_BABA_UID);
  const broadcastMs = latestBroadcast ? latestBroadcast.createdAt.getTime() : 0;
  const directOgMs = latestDirectOgBaba ? latestDirectOgBaba.createdAt.getTime() : 0;
  const ogBabaLastMessage =
    broadcastMs >= directOgMs && latestBroadcast
      ? formatOgBabaBroadcastBody(latestBroadcast.title, latestBroadcast.body).replace(/\n+/g, ' · ')
      : buildPreview(latestDirectOgBaba);
  const ogBabaLastMessageAt =
    broadcastMs >= directOgMs && latestBroadcast
      ? latestBroadcast.createdAt.toISOString()
      : latestDirectOgBaba?.createdAt
        ? latestDirectOgBaba.createdAt.toISOString()
        : null;

  threads.push({
    partnerUid: OG_BABA_PUBLIC_ID,
    partnerName: OG_BABA_DISPLAY_NAME,
    partnerAvatarId: `user-${OG_BABA_PUBLIC_ID}`,
    partnerPhotoUrl: profileMap.get(OG_BABA_UID)?.photoUrl || OG_BABA_AVATAR_URL,
    partnerVipLevel: 0,
    partnerEquippedFrameId: OFFICIAL_ADMIN_FRAME_ID,
    partnerRole: 'super_admin',
    partnerIsOfficialAdmin: true,
    isOfficialPinned: true,
    partnerCustomTitle: null,
    partnerLastSeenAt: null,
    partnerHideLastSeen: true,
    isFriend: true,
    unreadCount: (unreadByPeer.get(OG_BABA_UID) ?? 0) + unreadOgBabaBroadcasts,
    lastMessage: ogBabaLastMessage,
    lastKind: 'chat',
    lastMessageAt: ogBabaLastMessageAt,
  });

  // Show Gabbar jii official payment account thread when user has payment confirmations
  const latestGabbar = latestByPeer.get(GABBAR_JII_UID);
  if (latestGabbar) {
    threads.push({
      partnerUid: GABBAR_JII_PUBLIC_ID,
      partnerName: GABBAR_JII_DISPLAY_NAME,
      partnerAvatarId: `user-${GABBAR_JII_PUBLIC_ID}`,
      partnerPhotoUrl: profileMap.get(GABBAR_JII_UID)?.photoUrl || GABBAR_JII_AVATAR_URL,
      partnerVipLevel: 0,
      partnerEquippedFrameId: OFFICIAL_ADMIN_FRAME_ID,
      partnerRole: 'super_admin',
      partnerIsOfficialAdmin: true,
      isOfficialPinned: true,
      partnerCustomTitle: null,
      partnerLastSeenAt: null,
      partnerHideLastSeen: true,
      isFriend: true,
      unreadCount: unreadByPeer.get(GABBAR_JII_UID) ?? 0,
      lastMessage: buildPreview(latestGabbar).replace(/\n+/g, ' · '),
      lastKind: 'chat',
      lastMessageAt: latestGabbar.createdAt ? latestGabbar.createdAt.toISOString() : null,
    });
  }

  for (const [peerUid, latest] of latestByPeer.entries()) {
    if (peerUid === OG_BABA_UID || peerUid === GABBAR_JII_UID) continue;
    if (blockedPeers.has(peerUid)) continue;
    const u = userMap.get(peerUid);
    if (!u || u.accountStatus !== 'active') continue;
    const p = profileMap.get(peerUid);
    const previewText = buildPreview(latest);
    const verifiedFrame =
      p?.equippedFrameId && validFrames.has(`${peerUid}:${p.equippedFrameId}`)
        ? p.equippedFrameId
        : null;
    threads.push({
      partnerUid: u.publicId,
      partnerName: p?.displayName || `Player ${u.publicId}`,
      partnerAvatarId: `user-${u.publicId}`,
      partnerPhotoUrl: p?.photoUrl || null,
      partnerVipLevel: vipMap.get(peerUid) ?? 0,
      partnerEquippedFrameId: verifiedFrame,
      partnerRole: (u.role as AccountRole) || 'normal_user',
      partnerIsOfficialAdmin: isSuperAdminRole(u.role),
      isOfficialPinned: false,
      partnerCustomTitle: resolveUserCustomTitle(u),
      partnerLastSeenAt: p?.hideLastSeen ? null : (u.lastSeenAt ? u.lastSeenAt.toISOString() : null),
      partnerHideLastSeen: Boolean(p?.hideLastSeen),
      isFriend: acceptedPeers.has(peerUid),
      unreadCount: unreadByPeer.get(peerUid) ?? 0,
      lastMessage: previewText,
      lastKind: latest.kind || 'chat',
      lastMessageAt: latest.createdAt ? latest.createdAt.toISOString() : new Date().toISOString(),
    });
  }

  return threads;
}

export async function getUserNotifications(userUid: string) {
  return db
    .select()
    .from(notifications)
    .where(or(eq(notifications.userUid, userUid), isNull(notifications.userUid)))
    .orderBy(desc(notifications.createdAt))
    .limit(50);
}

// =========================================================================
// PUBLIC PROFILE LOOKUP (Never exposes Firebase UIDs or private fields)
// =========================================================================
export async function getPublicUserProfile(
  identifier: string,
  viewerUid?: string,
  isOnlineOverride?: boolean
) {
  const resolved = await resolveUserByUidOrPublicId(identifier);
  if (!resolved) return null;
  // Auto-expire any elapsed temporary bans before reading profile status
  const activeBans = await getActiveUserBans(resolved.uid).catch(() => [] as ActiveBanView[]);
  const full = await getFullUserView(resolved.uid);
  if (!full) return null;

  if (full.accountStatus === 'banned') {
    const completeBan = activeBans.find((b) => b.banType === 'complete') ?? null;
    const isPermanentBan = !completeBan || !completeBan.expiresAt;
    const banExpiresAt = completeBan?.expiresAt ?? null;
    const banMessage = isPermanentBan
      ? 'This user has been banned 🚫'
      : `This user is temporarily banned until ${new Date(banExpiresAt!).toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })}`;
    return {
      isBanned: true,
      isPermanentBan,
      banExpiresAt,
      banReason: completeBan?.reason || full.banReason || null,
      banMessage,
      avatar: {
        id: `user-${full.publicId}`,
        uid: full.publicId,
        publicId: full.publicId,
        name: full.name,
        handle: full.handle,
        photoUrl: full.photoUrl || undefined,
        ornament: full.ornament,
        skinTone: '#E0AC89',
        hairColor: '#1E293B',
        robeColor: '#F59E0B',
        accentColor: '#FBBF24',
      },
      vipLevel: 0,
      charm: 0,
      blessing: 0,
      friendsCount: 0,
      giftsReceived: 0,
      giftsGiven: 0,
      online: false,
      friendStatus: 'none' as const,
      guardTop3: [],
      totalGuardCoins: 0,
      joinedRooms: [],
      ownedRoom: null,
      totalGiftStars: 0,
      receivedGiftHistory: [],
    };
  }
  if (full.accountStatus !== 'active') return null;

  const [
    friendCountRow,
    giftsGivenRow,
    activeRoomRows,
    ownedRoomRows,
    viewerRelRows,
    guardRes,
    joinedRoomsList,
    userMomentsRows,
    momentsCountRow,
    giftWallRows,
    totalGiftStarsRow,
    recentReceivedRows,
    catalogGiftsCountRow,
  ] = await Promise.all([
    db
      .select({ count: sql<number>`COUNT(*)` })
      .from(friends)
      .where(
        and(
          eq(friends.status, 'accepted'),
          or(eq(friends.requesterUid, resolved.uid), eq(friends.addresseeUid, resolved.uid))
        )
      ),
    db
      .select({ total: sql<number>`COALESCE(SUM(${giftTransactions.quantity}), 0)` })
      .from(giftTransactions)
      .where(eq(giftTransactions.senderUid, resolved.uid)),
    db
      .select({
        roomId: voiceRooms.id,
        roomTitle: voiceRooms.title,
        isLocked: voiceRooms.isLocked,
      })
      .from(roomParticipants)
      .innerJoin(voiceRooms, eq(roomParticipants.roomId, voiceRooms.id))
      .where(and(eq(roomParticipants.userUid, resolved.uid), eq(voiceRooms.status, 'active')))
      .limit(1),
    db
      .select({
        roomId: voiceRooms.id,
        roomCode: voiceRooms.roomCode,
        title: voiceRooms.title,
        dpUrl: voiceRooms.dpUrl,
        roomLevel: voiceRooms.roomLevel,
        isLocked: voiceRooms.isLocked,
        isOfficial: voiceRooms.isOfficial,
        status: voiceRooms.status,
      })
      .from(voiceRooms)
      .where(and(eq(voiceRooms.ownerUid, resolved.uid), eq(voiceRooms.status, 'active')))
      .orderBy(desc(voiceRooms.createdAt))
      .limit(1)
      .catch(() => []),
    viewerUid && viewerUid !== resolved.uid
      ? db
          .select()
          .from(friends)
          .where(
            or(
              and(eq(friends.requesterUid, viewerUid), eq(friends.addresseeUid, resolved.uid)),
              and(eq(friends.requesterUid, resolved.uid), eq(friends.addresseeUid, viewerUid))
            )
          )
      : Promise.resolve([]),
    getUserGuardRanking(resolved.uid, 3, viewerUid).catch(() => ({ totalGuardCoins: 0, guards: [], hidden: false })),
    getUserJoinedRooms(resolved.uid, viewerUid).catch(() => []),
    db
      .select({
        id: posts.id,
        mediaType: posts.mediaType,
        mediaUrl: posts.mediaUrl,
        caption: posts.caption,
        likesCount: posts.likesCount,
        commentsCount: posts.commentsCount,
        createdAt: posts.createdAt,
      })
      .from(posts)
      .where(and(eq(posts.authorUid, resolved.uid), eq(posts.status, 'active')))
      .orderBy(desc(posts.createdAt))
      .limit(12)
      .catch(() => []),
    db
      .select({ count: sql<number>`COUNT(*)` })
      .from(posts)
      .where(and(eq(posts.authorUid, resolved.uid), eq(posts.status, 'active')))
      .catch(() => [{ count: 0 }]),
    db
      .select({
        giftId: giftTransactions.giftId,
        giftName: sql<string>`MAX(${giftTransactions.giftName})`,
        totalQty: sql<number>`COALESCE(SUM(${giftTransactions.quantity}), 0)`,
        artworkUrl: sql<string | null>`MAX(${gifts.artworkUrl})`,
        giftNumber: sql<number | null>`MAX(${gifts.giftNumber})`,
      })
      .from(giftTransactions)
      .leftJoin(gifts, eq(giftTransactions.giftId, gifts.id))
      .where(
        or(
          eq(giftTransactions.recipientUid, resolved.uid),
          eq(giftTransactions.recipientUid, full.publicId)
        )
      )
      .groupBy(giftTransactions.giftId)
      .orderBy(desc(sql`COALESCE(SUM(${giftTransactions.quantity}), 0)`))
      .limit(120)
      .catch(() => []),
    db
      .select({
        totalStars: sql<number>`COALESCE(SUM(${giftTransactions.charmAwarded}), 0)`,
      })
      .from(giftTransactions)
      .where(
        or(
          eq(giftTransactions.recipientUid, resolved.uid),
          eq(giftTransactions.recipientUid, full.publicId)
        )
      )
      .catch(() => [{ totalStars: 0 }]),
    // Latest 10 received gifts only for Gift Wall "Received" tab (full DB history remains intact!)
    db
      .select({
        txId: giftTransactions.txId,
        senderUid: giftTransactions.senderUid,
        senderPublicId: users.publicId,
        senderName: profiles.displayName,
        senderPhotoUrl: profiles.photoUrl,
        recipientUid: giftTransactions.recipientUid,
        roomId: giftTransactions.roomId,
        giftId: giftTransactions.giftId,
        giftName: giftTransactions.giftName,
        artworkUrl: gifts.artworkUrl,
        giftNumber: gifts.giftNumber,
        quantity: giftTransactions.quantity,
        coinsSpent: giftTransactions.coinsSpent,
        charmAwarded: giftTransactions.charmAwarded,
        customMessage: giftTransactions.customMessage,
        createdAt: giftTransactions.createdAt,
      })
      .from(giftTransactions)
      .leftJoin(users, eq(giftTransactions.senderUid, users.uid))
      .leftJoin(profiles, eq(giftTransactions.senderUid, profiles.userUid))
      .leftJoin(gifts, eq(giftTransactions.giftId, gifts.id))
      .where(
        or(
          eq(giftTransactions.recipientUid, resolved.uid),
          eq(giftTransactions.recipientUid, full.publicId)
        )
      )
      .orderBy(desc(giftTransactions.createdAt))
      .limit(10)
      .catch(() => []),
    db
      .select({ count: sql<number>`COUNT(*)` })
      .from(gifts)
      .where(eq(gifts.active, true))
      .catch(() => [{ count: 0 }]),
  ]);

  const latestSenderByGiftId = new Map<string, { photoUrl: string | null; name: string | null }>();
  for (const row of recentReceivedRows) {
    if (!latestSenderByGiftId.has(row.giftId)) {
      latestSenderByGiftId.set(row.giftId, {
        photoUrl: row.senderPhotoUrl ?? null,
        name: row.senderName ?? row.senderPublicId ?? null,
      });
    }
  }

  // Strict CP Ring Visibility Gate:
  // A user's profile must NEVER display any ring until they have BOTH purchased a ring AND completed a CP connection.
  const activeCpRingNumber = full.cpPartner?.ringNumber ? Number(full.cpPartner.ringNumber) : undefined;
  const visibleProfileRingNumbers = activeCpRingNumber ? [activeCpRingNumber] : [];
  const visibleEquippedRingId = activeCpRingNumber
    ? full.equippedRingId || `ring-${activeCpRingNumber}`
    : null;

  let friendStatus:
    | 'self'
    | 'none'
    | 'friends'
    | 'pending_outgoing'
    | 'pending_incoming'
    | 'blocked_by_me'
    | 'blocked_by_them' = viewerUid === resolved.uid ? 'self' : 'none';
  let relationId: number | null = null;

  if (viewerUid && viewerUid !== resolved.uid && viewerRelRows.length > 0) {
    const blockedByMe = viewerRelRows.find((r) => r.status === 'blocked' && r.requesterUid === viewerUid);
    const blockedByThem = viewerRelRows.find((r) => r.status === 'blocked' && r.requesterUid === resolved.uid);
    const accepted = viewerRelRows.find((r) => r.status === 'accepted');
    const pendingOut = viewerRelRows.find((r) => r.status === 'pending' && r.requesterUid === viewerUid);
    const pendingIn = viewerRelRows.find((r) => r.status === 'pending' && r.addresseeUid === viewerUid);

    if (blockedByMe) {
      friendStatus = 'blocked_by_me';
      relationId = blockedByMe.id;
    } else if (blockedByThem) {
      friendStatus = 'blocked_by_them';
      relationId = blockedByThem.id;
    } else if (accepted) {
      friendStatus = 'friends';
      relationId = accepted.id;
    } else if (pendingOut) {
      friendStatus = 'pending_outgoing';
      relationId = pendingOut.id;
    } else if (pendingIn) {
      friendStatus = 'pending_incoming';
      relationId = pendingIn.id;
    }
  }

  const activeRoom = activeRoomRows[0];
  const ownedRoomRow = ownedRoomRows[0];
  return {
    isBanned: false,
    avatar: {
      id: `user-${full.publicId}`,
      uid: full.publicId,
      publicId: full.publicId,
      name: full.name,
      handle: full.handle,
      bio: full.bio,
      photoUrl: full.photoUrl || undefined,
      coverUrl: full.coverUrl || undefined,
      gender: full.gender,
      ...(viewerUid && viewerUid === resolved.uid ? { age: full.age } : {}),
      country: full.country,
      blessing: full.charmPoints,
      cpPartner: full.cpPartner,
      customTitle: full.customTitle ?? null,
      customTitles: full.customTitles ?? (full.customTitle ? [full.customTitle] : []),
      ownedRingNumbers: visibleProfileRingNumbers,
      equippedProfileAnimationId: full.equippedProfileAnimationId,
      equippedProfileAnimationUrl: full.equippedProfileAnimationUrl,
      userLevel: full.userLevel,
      userXp: full.userXp,
      skinTone: '#E0AC89',
      hairColor: '#1E293B',
      robeColor: '#F59E0B',
      accentColor: '#FBBF24',
      ornament: full.ornament,
      isOfficialAdmin: isSuperAdminRole(full.role),
      accountRole: full.role,
    },
    equippedFrameId: full.equippedFrameId,
    equippedRingId: visibleEquippedRingId,
    equippedProfileAnimation: full.equippedProfileAnimationUrl
      ? { id: full.equippedProfileAnimationId, videoUrl: full.equippedProfileAnimationUrl }
      : null,
    customTitle: full.customTitle ?? null,
    customTitles: full.customTitles ?? (full.customTitle ? [full.customTitle] : []),
    vipLevel: full.vipLevel,
    userLevel: full.userLevel,
    userXp: full.userXp,
    charm: full.charmPoints,
    blessing: full.charmPoints,
    ringNumber: activeCpRingNumber,
    roomId: activeRoom?.roomId,
    roomTitle: activeRoom?.roomTitle,
    roomLocked: Boolean(activeRoom?.isLocked),
    friendsCount: Number(friendCountRow[0]?.count ?? 0),
    giftsReceived: Math.max(
      Number(full.giftsReceived ?? 0),
      giftWallRows.reduce((acc, row) => acc + Math.max(0, Number(row.totalQty ?? 0)), 0)
    ),
    giftsGiven: Number(giftsGivenRow[0]?.total ?? 0),
    totalGiftStars: Math.max(
      0,
      Number(totalGiftStarsRow[0]?.totalStars ?? 0)
    ),
    dailyContribution: full.dailyContribution,
    weeklyContribution: full.weeklyContribution,
    totalContribution: full.totalContribution,
    cpPartner: full.cpPartner,
    relationshipTags: full.relationshipTags || [],
    guardTop3: guardRes.guards.slice(0, 3),
    totalGuardCoins: guardRes.totalGuardCoins,
    joinedRooms: joinedRoomsList,
    ownedRoom: ownedRoomRow
      ? {
          roomId: ownedRoomRow.roomId,
          roomCode: ownedRoomRow.roomCode || ownedRoomRow.roomId,
          title: ownedRoomRow.title,
          dpUrl: ownedRoomRow.dpUrl || null,
          level: Number(ownedRoomRow.roomLevel ?? 1),
          isLocked: Boolean(ownedRoomRow.isLocked),
          isOfficial: Boolean(ownedRoomRow.isOfficial),
          online: ownedRoomRow.status === 'active',
          liveParticipantsCount: 0,
        }
      : null,
    showJoinedRooms: full.showJoinedRooms,
    hideLastSeen: full.hideLastSeen,
    totalCatalogGifts: Math.max(
      Number(catalogGiftsCountRow[0]?.count ?? 0),
      giftWallRows.length
    ),
    receivedGiftHistory: recentReceivedRows.slice(0, 10).map((r) => ({
      txId: r.txId,
      senderUid: r.senderPublicId || r.senderUid,
      senderName: r.senderName || r.senderPublicId || 'OG User',
      senderPhotoUrl: r.senderPhotoUrl ?? null,
      recipientUid: full.publicId,
      recipientName: full.name,
      roomId: r.roomId ?? null,
      giftId: r.giftId,
      giftName: r.giftName || 'Gift',
      artworkUrl: r.artworkUrl ?? null,
      giftNumber: r.giftNumber !== null && r.giftNumber !== undefined ? Number(r.giftNumber) : null,
      quantity: Number(r.quantity ?? 1),
      coinsSpent: Number(r.coinsSpent ?? 0),
      charmAwarded: Number(r.charmAwarded ?? 0),
      customMessage: r.customMessage ?? null,
      direction: 'received' as const,
      createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
    })),
    receivedGiftWall: giftWallRows
      .filter((g) => Number(g.totalQty ?? 0) > 0)
      .map((g) => {
        const latestSender = latestSenderByGiftId.get(g.giftId);
        return {
          giftId: g.giftId,
          giftName: g.giftName || 'Gift',
          totalQty: Number(g.totalQty ?? 0),
          artworkUrl: g.artworkUrl ?? null,
          giftNumber: g.giftNumber !== null && g.giftNumber !== undefined ? Number(g.giftNumber) : null,
          latestSenderPhotoUrl: latestSender?.photoUrl ?? null,
          latestSenderName: latestSender?.name ?? null,
        };
      }),
    momentsCount: Number(momentsCountRow[0]?.count ?? userMomentsRows.length),
    moments: userMomentsRows.map((m) => ({
      id: m.id,
      mediaType: m.mediaType,
      mediaUrl: m.mediaUrl ?? null,
      caption: m.caption,
      likesCount: Number(m.likesCount ?? 0),
      commentsCount: Number(m.commentsCount ?? 0),
      createdAt: m.createdAt instanceof Date ? m.createdAt.toISOString() : String(m.createdAt),
    })),
    tags: full.tags || [],
    online: full.hideLastSeen && viewerUid !== resolved.uid ? false : Boolean(isOnlineOverride),
    lastSeenAt: full.hideLastSeen && viewerUid !== resolved.uid ? null : full.lastSeenAt,
    friendStatus,
    relationId,
  };
}

// =========================================================================
// CP PROPOSALS & SYNCHRONIZED RELATIONSHIPS (Decoupled from Avatar Ring Shop)
// =========================================================================
export async function getCpStateForUser(uid: string) {
  await ensureNumericPublicIdsMigrated();
  const [proposalRows, relationshipRows] = await Promise.all([
    db
      .select()
      .from(cpProposals)
      .where(or(eq(cpProposals.fromUid, uid), eq(cpProposals.toUid, uid)))
      .orderBy(desc(cpProposals.createdAt))
      .limit(40),
    db
      .select()
      .from(cpRelationships)
      .where(or(eq(cpRelationships.userAUid, uid), eq(cpRelationships.userBUid, uid)))
      .orderBy(desc(cpRelationships.startedAt))
      .limit(15),
  ]);

  const involvedUids = Array.from(
    new Set([
      uid,
      ...proposalRows.flatMap((p) => [p.fromUid, p.toUid]),
      ...relationshipRows.flatMap((r) => [r.userAUid, r.userBUid]),
    ])
  );

  const userSummaryRows =
    involvedUids.length > 0
      ? await db
          .select({
            uid: users.uid,
            publicId: users.publicId,
            name: profiles.displayName,
            photoUrl: profiles.photoUrl,
          })
          .from(users)
          .leftJoin(profiles, eq(users.uid, profiles.userUid))
          .where(inArray(users.uid, involvedUids))
      : [];

  const infoMap = new Map(
    userSummaryRows.map((u) => [
      u.uid,
      {
        publicId: u.publicId,
        name: u.name || `Player ${u.publicId}`,
        photoUrl: u.photoUrl || null,
        avatarId: `user-${u.publicId}`,
      },
    ])
  );

  const activeRel = relationshipRows.find((r) => r.status === 'active') || null;
  let cpPartner: CpPartnerSummary | null = null;
  if (activeRel) {
    const partnerInternalUid = activeRel.userAUid === uid ? activeRel.userBUid : activeRel.userAUid;
    const partnerInfo = infoMap.get(partnerInternalUid);
    if (partnerInfo) {
      const days = Math.max(
        1,
        Math.floor((Date.now() - activeRel.startedAt.getTime()) / 86_400_000) + 1
      );
      cpPartner = {
        partnerUid: partnerInfo.publicId,
        partnerName: partnerInfo.name,
        partnerAvatarId: partnerInfo.avatarId,
        partnerPhotoUrl: partnerInfo.photoUrl,
        ringNumber: Number(activeRel.ringNumber || 1),
        ringName: activeRel.ringName,
        since: `${days} ${days === 1 ? 'day' : 'days'}`,
        cpCharm: Number(activeRel.cpCharm ?? 0),
        cpLevel: computeCpLevelFromCharm(Number(activeRel.cpCharm ?? 0)),
      };
    }
  }

  return {
    cpPartner,
    proposals: proposalRows.map((p) => {
      const from = infoMap.get(p.fromUid);
      const to = infoMap.get(p.toUid);
      return {
        id: p.id,
        fromUid: from?.publicId || p.fromUid,
        fromName: from?.name || 'Player',
        fromAvatarId: from?.avatarId || 'av-self',
        fromPhotoUrl: from?.photoUrl || null,
        toUid: to?.publicId || p.toUid,
        toName: to?.name || 'Player',
        toAvatarId: to?.avatarId || 'av-self',
        toPhotoUrl: to?.photoUrl || null,
        ringNumber: Number(p.ringNumber || 1),
        ringName: p.ringName,
        status: p.status === 'rejected' ? 'declined' : p.status,
        rawStatus: p.status,
        direction: p.fromUid === uid ? 'outgoing' : 'incoming',
        timestamp: p.createdAt.toISOString(),
        respondedAt: p.respondedAt ? p.respondedAt.toISOString() : null,
      };
    }),
    history: relationshipRows.map((r) => {
      const a = infoMap.get(r.userAUid);
      const b = infoMap.get(r.userBUid);
      const partner = r.userAUid === uid ? b : a;
      return {
        id: r.id,
        partnerUid: partner?.publicId || '',
        partnerName: partner?.name || 'Player',
        ringNumber: Number(r.ringNumber || 1),
        ringName: r.ringName,
        cpCharm: Number(r.cpCharm ?? 0),
        status: r.status,
        startedAt: r.startedAt.toISOString(),
        endedAt: r.endedAt ? r.endedAt.toISOString() : null,
      };
    }),
  };
}

export class CpDomainError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export async function proposeCpAtomic(params: {
  fromUid: string;
  toIdentifier: string;
  ringNumber: number;
  ringName: string;
}) {
  await ensureNumericPublicIdsMigrated();
  const ringNumber = Math.max(1, Math.min(20, Math.floor(Number(params.ringNumber || 1))));
  const ringName = String(params.ringName || 'Couple Bond Ring').trim().slice(0, 60) || 'Couple Bond Ring';

  const resolvedTarget = await resolveUserByUidOrPublicId(params.toIdentifier);
  if (!resolvedTarget) {
    throw new CpDomainError(404, 'Target user not found.');
  }
  if (resolvedTarget.uid === params.fromUid) {
    throw new CpDomainError(400, 'Cannot send a CP proposal to yourself.');
  }
  if (resolvedTarget.accountStatus !== 'active') {
    throw new CpDomainError(400, 'Target user account is not active.');
  }
  if (await isBlockedBetween(params.fromUid, resolvedTarget.uid)) {
    throw new CpDomainError(403, 'Cannot propose CP to a blocked user.');
  }

  return db.transaction(async (tx) => {
    const orderedUids = [params.fromUid, resolvedTarget.uid].sort();
    await tx
      .select({ uid: users.uid })
      .from(users)
      .where(inArray(users.uid, orderedUids))
      .orderBy(asc(users.uid))
      .for('update');

    const activeConflict = await tx
      .select({ id: cpRelationships.id, userAUid: cpRelationships.userAUid, userBUid: cpRelationships.userBUid })
      .from(cpRelationships)
      .where(
        and(
          eq(cpRelationships.status, 'active'),
          or(
            eq(cpRelationships.userAUid, params.fromUid),
            eq(cpRelationships.userBUid, params.fromUid),
            eq(cpRelationships.userAUid, resolvedTarget.uid),
            eq(cpRelationships.userBUid, resolvedTarget.uid)
          )
        )
      )
      .limit(1);

    if (activeConflict.length > 0) {
      throw new CpDomainError(409, 'One of the users already has an active CP partner.');
    }

    const pendingDup = await tx
      .select({ id: cpProposals.id })
      .from(cpProposals)
      .where(
        and(
          eq(cpProposals.status, 'pending'),
          or(
            and(eq(cpProposals.fromUid, params.fromUid), eq(cpProposals.toUid, resolvedTarget.uid)),
            and(eq(cpProposals.fromUid, resolvedTarget.uid), eq(cpProposals.toUid, params.fromUid))
          )
        )
      )
      .limit(1);

    if (pendingDup.length > 0) {
      throw new CpDomainError(409, 'A pending CP proposal already exists between you two.');
    }

    // Couple Ring Ownership & Strict One-Time CP Enforcement:
    // Sender MUST own this ring in user_inventory AND have an unused 1-time CP charge remaining
    const matchingShopRings = await tx
      .select({ id: shopItems.id })
      .from(shopItems)
      .where(and(eq(shopItems.category, 'ring'), eq(shopItems.ringNumber, ringNumber)));
    const allowedRingIds = Array.from(new Set([`ring-${ringNumber}`, ...matchingShopRings.map((r) => r.id)]));
    const ownedRings = await tx
      .select({
        id: userInventory.id,
        itemId: userInventory.itemId,
        expiresAt: userInventory.expiresAt,
        cpUsesRemaining: userInventory.cpUsesRemaining,
        cpConsumedCount: userInventory.cpConsumedCount,
      })
      .from(userInventory)
      .where(and(eq(userInventory.userUid, params.fromUid), inArray(userInventory.itemId, allowedRingIds)))
      .for('update');
    const unexpiredRings = ownedRings.filter(
      (r) => !r.expiresAt || new Date(r.expiresAt).getTime() > Date.now()
    );
    if (unexpiredRings.length === 0) {
      throw new CpDomainError(
        403,
        `You must purchase and own "${ringName}" in the Shop before sending a CP proposal.`
      );
    }

    const usableRing = unexpiredRings.find(
      (r) => Number(r.cpUsesRemaining ?? 0) > 0 && Number(r.cpConsumedCount ?? 0) === 0
    );
    if (!usableRing) {
      throw new CpDomainError(
        409,
        `Your "${ringName}" has already been used for its one-time CP activation and cannot collect CP again.`
      );
    }

    const pendingWithSameRing = await tx
      .select({ id: cpProposals.id })
      .from(cpProposals)
      .where(
        and(
          eq(cpProposals.fromUid, params.fromUid),
          eq(cpProposals.ringNumber, ringNumber),
          eq(cpProposals.status, 'pending')
        )
      )
      .limit(1);
    if (pendingWithSameRing.length > 0) {
      throw new CpDomainError(
        409,
        `Your "${ringName}" is already reserved by another pending CP proposal.`
      );
    }

    const priorSameRingRel = await tx
      .select({ id: cpRelationships.id })
      .from(cpRelationships)
      .where(
        and(
          eq(cpRelationships.ringNumber, ringNumber),
          eq(cpRelationships.userAUid, params.fromUid)
        )
      )
      .limit(1);
    if (priorSameRingRel.length > 0) {
      throw new CpDomainError(
        409,
        `Your "${ringName}" has already been used for a CP bond and cannot be reused.`
      );
    }

    const proposalId = `CPPROP-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const [created] = await tx
      .insert(cpProposals)
      .values({
        id: proposalId,
        fromUid: params.fromUid,
        toUid: resolvedTarget.uid,
        ringNumber,
        ringName,
        status: 'pending',
      })
      .returning();

    const [senderProfile] = await tx
      .select({ displayName: profiles.displayName })
      .from(profiles)
      .where(eq(profiles.userUid, params.fromUid));
    const [senderUser] = await tx
      .select({ publicId: users.publicId })
      .from(users)
      .where(eq(users.uid, params.fromUid));

    await tx.insert(notifications).values({
      userUid: resolvedTarget.uid,
      type: 'cp',
      title: 'New CP Proposal Received',
      body: `${senderProfile?.displayName || 'Player'} (${senderUser?.publicId || ''}) sent you a ${ringName} CP proposal.`,
      metadata: { proposalId, ringNumber, ringName, fromPublicId: senderUser?.publicId },
    });

    return {
      proposal: created,
      fromUidInternal: params.fromUid,
      toUidInternal: resolvedTarget.uid,
      fromPublicId: senderUser?.publicId || params.fromUid,
      toPublicId: resolvedTarget.publicId,
    };
  });
}

export async function respondCpProposalAtomic(params: {
  actorUid: string;
  proposalId: string;
  accept: boolean;
}) {
  const cpResult = await db.transaction(async (tx) => {
    const [proposal] = await tx
      .select()
      .from(cpProposals)
      .where(eq(cpProposals.id, params.proposalId))
      .for('update');

    if (!proposal) {
      throw new CpDomainError(404, 'CP proposal not found.');
    }
    if (proposal.toUid !== params.actorUid) {
      throw new CpDomainError(403, 'Only the proposal recipient can accept or reject this CP proposal.');
    }
    if (proposal.status !== 'pending') {
      throw new CpDomainError(409, `CP proposal is already ${proposal.status}.`);
    }

    const now = new Date();
    const PROPOSAL_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;
    if (
      params.accept &&
      proposal.createdAt &&
      now.getTime() - new Date(proposal.createdAt).getTime() > PROPOSAL_EXPIRY_MS
    ) {
      await tx
        .update(cpProposals)
        .set({ status: 'cancelled', respondedAt: now })
        .where(eq(cpProposals.id, proposal.id));
      throw new CpDomainError(409, 'This CP proposal has expired after 7 days. Ask your partner to send a new request.');
    }

    const [[toUser], [fromProfile], [toProfile]] = await Promise.all([
      tx.select({ publicId: users.publicId }).from(users).where(eq(users.uid, proposal.toUid)),
      tx.select({ displayName: profiles.displayName }).from(profiles).where(eq(profiles.userUid, proposal.fromUid)),
      tx.select({ displayName: profiles.displayName }).from(profiles).where(eq(profiles.userUid, proposal.toUid)),
    ]);

    if (!params.accept) {
      const [rejected] = await tx
        .update(cpProposals)
        .set({ status: 'rejected', respondedAt: now })
        .where(eq(cpProposals.id, proposal.id))
        .returning();

      await tx.insert(notifications).values({
        userUid: proposal.fromUid,
        type: 'cp',
        title: 'CP Proposal Declined',
        body: `${toProfile?.displayName || 'Player'} (${toUser?.publicId || ''}) declined your ${proposal.ringName} CP proposal.`,
        metadata: { proposalId: proposal.id },
      });

      return {
        status: 'rejected' as const,
        proposal: rejected,
        relationship: null,
        fromUidInternal: proposal.fromUid,
        toUidInternal: proposal.toUid,
      };
    }

    // Lock both user rows deterministically before verifying active CP conflicts & ring charge
    const orderedUids = [proposal.fromUid, proposal.toUid].sort();
    await tx
      .select({ uid: users.uid })
      .from(users)
      .where(inArray(users.uid, orderedUids))
      .orderBy(asc(users.uid))
      .for('update');

    const activeConflict = await tx
      .select({ id: cpRelationships.id })
      .from(cpRelationships)
      .where(
        and(
          eq(cpRelationships.status, 'active'),
          or(
            eq(cpRelationships.userAUid, proposal.fromUid),
            eq(cpRelationships.userBUid, proposal.fromUid),
            eq(cpRelationships.userAUid, proposal.toUid),
            eq(cpRelationships.userBUid, proposal.toUid)
          )
        )
      )
      .limit(1);

    if (activeConflict.length > 0) {
      throw new CpDomainError(409, 'One of the users already has an active CP partner.');
    }

    const matchingShopRings = await tx
      .select({ id: shopItems.id })
      .from(shopItems)
      .where(and(eq(shopItems.category, 'ring'), eq(shopItems.ringNumber, proposal.ringNumber)));
    const allowedRingIds = Array.from(
      new Set([`ring-${proposal.ringNumber}`, ...matchingShopRings.map((r) => r.id)])
    );
    const senderRingRows = await tx
      .select()
      .from(userInventory)
      .where(and(eq(userInventory.userUid, proposal.fromUid), inArray(userInventory.itemId, allowedRingIds)))
      .for('update');
    const usableSenderRing = senderRingRows.find(
      (r) =>
        (!r.expiresAt || new Date(r.expiresAt).getTime() > now.getTime()) &&
        Number(r.cpUsesRemaining ?? 0) > 0 &&
        Number(r.cpConsumedCount ?? 0) === 0
    );
    if (!usableSenderRing) {
      await tx
        .update(cpProposals)
        .set({ status: 'cancelled', respondedAt: now })
        .where(eq(cpProposals.id, proposal.id));
      throw new CpDomainError(
        409,
        'This purchased ring has already been used for its one-time CP activation and cannot be claimed again.'
      );
    }

    const [accepted] = await tx
      .update(cpProposals)
      .set({ status: 'accepted', respondedAt: now })
      .where(eq(cpProposals.id, proposal.id))
      .returning();

    // Auto-reject any other lingering pending proposals for either user
    await tx
      .update(cpProposals)
      .set({ status: 'rejected', respondedAt: now })
      .where(
        and(
          ne(cpProposals.id, proposal.id),
          eq(cpProposals.status, 'pending'),
          or(
            eq(cpProposals.fromUid, proposal.fromUid),
            eq(cpProposals.toUid, proposal.fromUid),
            eq(cpProposals.fromUid, proposal.toUid),
            eq(cpProposals.toUid, proposal.toUid)
          )
        )
      );

    const relId = `CPREL-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const [relationship] = await tx
      .insert(cpRelationships)
      .values({
        id: relId,
        userAUid: proposal.fromUid,
        userBUid: proposal.toUid,
        proposalId: proposal.id,
        ringNumber: proposal.ringNumber,
        ringName: proposal.ringName,
        cpCharm: 0,
        status: 'active',
        startedAt: now,
      })
      .returning();

    // Consume the sender's one-time CP ring charge permanently inside the same transaction
    await tx
      .update(userInventory)
      .set({
        cpUsesRemaining: 0,
        cpConsumedCount: sql`${userInventory.cpConsumedCount} + 1`,
        lastCpRelationshipId: relId,
        lastCpPartnerUid: proposal.toUid,
        lastCpUsedAt: now,
      })
      .where(eq(userInventory.id, usableSenderRing.id));

    await Promise.all([
      tx
        .update(profiles)
        .set({ cpPartnerUid: proposal.toUid, updatedAt: now })
        .where(eq(profiles.userUid, proposal.fromUid)),
      tx
        .update(profiles)
        .set({ cpPartnerUid: proposal.fromUid, updatedAt: now })
        .where(eq(profiles.userUid, proposal.toUid)),
      // Clear any stale manual Lover/CP Partner rows so active CP relationship is the single source of truth for the official Lover tag
      tx
        .update(relationshipTags)
        .set({ status: 'ended', updatedAt: now })
        .where(
          and(
            inArray(relationshipTags.tagType, ['lover', 'cp_partner']),
            or(
              eq(relationshipTags.userAUid, proposal.fromUid),
              eq(relationshipTags.userBUid, proposal.fromUid),
              eq(relationshipTags.userAUid, proposal.toUid),
              eq(relationshipTags.userBUid, proposal.toUid)
            )
          )
        ),
    ]);

    await tx.insert(notifications).values([
      {
        userUid: proposal.fromUid,
        type: 'cp',
        title: 'CP Bond Formed!',
        body: `${toProfile?.displayName || 'Player'} accepted your ${proposal.ringName} CP proposal! Your CP ring & official Lover tag are now active.`,
        metadata: { relationshipId: relId, ringNumber: proposal.ringNumber },
      },
      {
        userUid: proposal.toUid,
        type: 'cp',
        title: 'CP Bond Formed!',
        body: `You and ${fromProfile?.displayName || 'Player'} are now officially CP partners (${proposal.ringName}) with the Lover tag active!`,
        metadata: { relationshipId: relId, ringNumber: proposal.ringNumber },
      },
    ]);

    return {
      status: 'accepted' as const,
      proposal: accepted,
      relationship,
      fromUidInternal: proposal.fromUid,
      toUidInternal: proposal.toUid,
    };
  });

  if (cpResult.status === 'accepted') {
    invalidateUserViewCache(cpResult.fromUidInternal);
    invalidateUserViewCache(cpResult.toUidInternal);
  }
  return cpResult;
}

export async function breakCpRelationshipAtomic(actorUid: string) {
  const result = await db.transaction(async (tx) => {
    const [activeRel] = await tx
      .select()
      .from(cpRelationships)
      .where(
        and(
          eq(cpRelationships.status, 'active'),
          or(eq(cpRelationships.userAUid, actorUid), eq(cpRelationships.userBUid, actorUid))
        )
      )
      .for('update');

    if (!activeRel) {
      throw new CpDomainError(404, 'No active CP relationship found.');
    }

    const now = new Date();
    const partnerInternalUid =
      activeRel.userAUid === actorUid ? activeRel.userBUid : activeRel.userAUid;

    await tx
      .update(cpRelationships)
      .set({ status: 'ended', endedByUid: actorUid, endedAt: now })
      .where(eq(cpRelationships.id, activeRel.id));

    await Promise.all([
      tx
        .update(profiles)
        .set({ cpPartnerUid: null, updatedAt: now })
        .where(eq(profiles.userUid, activeRel.userAUid)),
      tx
        .update(profiles)
        .set({ cpPartnerUid: null, updatedAt: now })
        .where(eq(profiles.userUid, activeRel.userBUid)),
      tx
        .update(relationshipTags)
        .set({ status: 'ended', updatedAt: now })
        .where(
          and(
            inArray(relationshipTags.tagType, ['lover', 'cp_partner']),
            or(
              eq(relationshipTags.userAUid, activeRel.userAUid),
              eq(relationshipTags.userBUid, activeRel.userAUid),
              eq(relationshipTags.userAUid, activeRel.userBUid),
              eq(relationshipTags.userBUid, activeRel.userBUid)
            )
          )
        ),
    ]);

    const [[actorProf], [actorUser]] = await Promise.all([
      tx.select({ displayName: profiles.displayName }).from(profiles).where(eq(profiles.userUid, actorUid)),
      tx.select({ publicId: users.publicId }).from(users).where(eq(users.uid, actorUid)),
    ]);

    await tx.insert(notifications).values({
      userUid: partnerInternalUid,
      type: 'cp',
      title: 'CP Relationship Ended',
      body: `${actorProf?.displayName || 'Player'} (${actorUser?.publicId || ''}) ended your CP relationship. The CP ring has been removed from both profiles.`,
      metadata: { relationshipId: activeRel.id },
    });

    return {
      relationshipId: activeRel.id,
      userAUidInternal: activeRel.userAUid,
      userBUidInternal: activeRel.userBUid,
      partnerUidInternal: partnerInternalUid,
    };
  });
  invalidateUserViewCache(result.userAUidInternal);
  invalidateUserViewCache(result.userBUidInternal);
  return result;
}

// =========================================================================
// DYNAMIC APP CONFIG & GRANULAR SUPER ADMIN RBAC PERMISSIONS
// =========================================================================
export const APP_PERMISSIONS_CATALOG = [
  'users:read',
  'users:manage',
  'users:moderate',
  'payments:read',
  'payments:review',
  'payments:qr_manage',
  'wallet:adjust',
  'vip:manage',
  'gifts:manage',
  'events:manage',
  'tasks:manage',
  'rooms:moderate',
  'posts:moderate',
  'reports:manage',
  'announcements:manage',
  'notifications:send',
  'config:manage',
  'roles:manage',
  'audit:read',
] as const;

export type AppConfigShape = typeof DEFAULT_APP_CONFIG;

function normalizeApkUrl(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s) return '';
  if (/^https?:\/\//i.test(s) || s.startsWith('/downloads/')) {
    return s.slice(0, 600);
  }
  return '';
}

const APP_CONFIG_CACHE_TTL_MS = 20_000;
let appConfigCache: { value: AppConfigShape; expiresAt: number } | null = null;
let appConfigInFlight: Promise<AppConfigShape> | null = null;

export async function getAppConfig(): Promise<AppConfigShape> {
  if (appConfigCache && appConfigCache.expiresAt > Date.now()) {
    return appConfigCache.value;
  }
  if (appConfigInFlight) return appConfigInFlight;
  appConfigInFlight = loadAppConfigUncached().then((cfg) => {
    appConfigCache = { value: cfg, expiresAt: Date.now() + APP_CONFIG_CACHE_TTL_MS };
    return cfg;
  }).finally(() => {
    appConfigInFlight = null;
  });
  return appConfigInFlight;
}

async function loadAppConfigUncached(): Promise<AppConfigShape> {
  await ensureSeedData();
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'app_config'));
  const val = (row?.value as Partial<AppConfigShape>) || {};
  const rawBanner = (val.homeBanner || {}) as Record<string, unknown>;
  const rawSupport = (val.supportInfo || {}) as Record<string, unknown>;
  const rawAndroid = (val.androidApp || {}) as Record<string, unknown>;

  const envApkUrl = normalizeApkUrl(process.env.ANDROID_APK_URL || process.env.VITE_ANDROID_APK_URL || '');
  const dbApkUrl = normalizeApkUrl(rawAndroid.apkUrl);
  const resolvedApkUrl = dbApkUrl || envApkUrl;

  return {
    appName: String(val.appName || DEFAULT_APP_CONFIG.appName),
    tagline: String(val.tagline || DEFAULT_APP_CONFIG.tagline),
    maintenanceMode: Boolean(val.maintenanceMode ?? DEFAULT_APP_CONFIG.maintenanceMode),
    maintenanceMessage: String(val.maintenanceMessage || DEFAULT_APP_CONFIG.maintenanceMessage),
    features: { ...DEFAULT_APP_CONFIG.features, ...(val.features || {}) },
    voiceRoomLimits: { ...DEFAULT_APP_CONFIG.voiceRoomLimits, ...(val.voiceRoomLimits || {}) },
    voiceRoomPts: { ...DEFAULT_APP_CONFIG.voiceRoomPts, ...(val.voiceRoomPts || {}) },
    charmRankingConfig: { ...DEFAULT_APP_CONFIG.charmRankingConfig, ...(val.charmRankingConfig || {}) },
    homeBanner: {
      ...DEFAULT_APP_CONFIG.homeBanner,
      ...(val.homeBanner || {}),
      title: String(rawBanner.title || rawBanner.headline || DEFAULT_APP_CONFIG.homeBanner.headline),
    } as AppConfigShape['homeBanner'],
    profileDefaults: { ...DEFAULT_APP_CONFIG.profileDefaults, ...(val.profileDefaults || {}) },
    supportInfo: {
      ...DEFAULT_APP_CONFIG.supportInfo,
      ...(val.supportInfo || {}),
      supportEmail: String(rawSupport.supportEmail || DEFAULT_APP_CONFIG.supportInfo.supportEmail),
    },
    androidApp: {
      apkUrl: resolvedApkUrl,
      version: String(
        rawAndroid.version ||
          process.env.ANDROID_APK_VERSION ||
          process.env.VITE_ANDROID_APK_VERSION ||
          DEFAULT_APP_CONFIG.androidApp.version
      ),
      fileSize: String(
        rawAndroid.fileSize ||
          process.env.ANDROID_APK_SIZE ||
          process.env.VITE_ANDROID_APK_SIZE ||
          DEFAULT_APP_CONFIG.androidApp.fileSize
      ),
      minAndroidVersion: String(
        rawAndroid.minAndroidVersion || DEFAULT_APP_CONFIG.androidApp.minAndroidVersion
      ),
      releaseNotes: String(
        rawAndroid.releaseNotes ||
          process.env.ANDROID_APK_NOTES ||
          DEFAULT_APP_CONFIG.androidApp.releaseNotes
      ),
      updatedAt:
        typeof rawAndroid.updatedAt === 'string' && rawAndroid.updatedAt
          ? rawAndroid.updatedAt
          : DEFAULT_APP_CONFIG.androidApp.updatedAt,
    },
  };
}

export async function updateAppConfig(
  actorUid: string,
  actorRole: AccountRole,
  updates: Partial<AppConfigShape>
): Promise<AppConfigShape> {
  const current = await getAppConfig();
  const curAndroid = current.androidApp || DEFAULT_APP_CONFIG.androidApp;
  const updAndroid = (updates.androidApp || {}) as Partial<AppConfigShape['androidApp']>;
  const nextApkUrl =
    updAndroid.apkUrl !== undefined ? normalizeApkUrl(updAndroid.apkUrl) : curAndroid.apkUrl;

  const curPts = current.voiceRoomPts || DEFAULT_APP_CONFIG.voiceRoomPts;
  const updPts = (updates.voiceRoomPts || {}) as Partial<AppConfigShape['voiceRoomPts']>;
  const clampNum = (val: unknown, fallback: number, min: number, max: number) => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.floor(n))) : fallback;
  };

  const next: AppConfigShape = {
    appName: typeof updates.appName === 'string' && updates.appName.trim() ? updates.appName.trim().slice(0, 60) : current.appName,
    tagline: typeof updates.tagline === 'string' ? updates.tagline.trim().slice(0, 140) : current.tagline,
    maintenanceMode: typeof updates.maintenanceMode === 'boolean' ? updates.maintenanceMode : current.maintenanceMode,
    maintenanceMessage:
      typeof updates.maintenanceMessage === 'string'
        ? updates.maintenanceMessage.trim().slice(0, 240)
        : current.maintenanceMessage,
    features: { ...current.features, ...(updates.features || {}) },
    voiceRoomLimits: { ...current.voiceRoomLimits, ...(updates.voiceRoomLimits || {}) },
    voiceRoomPts: {
      enabled: typeof updPts.enabled === 'boolean' ? updPts.enabled : curPts.enabled,
      joinPts: clampNum(updPts.joinPts, curPts.joinPts, 0, 5000),
      activeMinutePts: clampNum(updPts.activeMinutePts, curPts.activeMinutePts, 0, 5000),
      chatPts: clampNum(updPts.chatPts, curPts.chatPts, 0, 2000),
      emotePts: clampNum(updPts.emotePts, curPts.emotePts, 0, 2000),
      giftPtsPer100Coins: clampNum(updPts.giftPtsPer100Coins, curPts.giftPtsPer100Coins, 0, 5000),
      cooldownSeconds: clampNum(updPts.cooldownSeconds, curPts.cooldownSeconds, 5, 300),
      dailyUserCap: clampNum(updPts.dailyUserCap, curPts.dailyUserCap, 100, 1_000_000),
    },
    charmRankingConfig: { ...current.charmRankingConfig, ...(updates.charmRankingConfig || {}) },
    homeBanner: { ...current.homeBanner, ...(updates.homeBanner || {}) },
    profileDefaults: { ...current.profileDefaults, ...(updates.profileDefaults || {}) },
    supportInfo: { ...current.supportInfo, ...(updates.supportInfo || {}) },
    androidApp: {
      apkUrl: nextApkUrl,
      version:
        typeof updAndroid.version === 'string' && updAndroid.version.trim()
          ? updAndroid.version.trim().slice(0, 32)
          : curAndroid.version,
      fileSize:
        typeof updAndroid.fileSize === 'string' && updAndroid.fileSize.trim()
          ? updAndroid.fileSize.trim().slice(0, 32)
          : curAndroid.fileSize,
      minAndroidVersion:
        typeof updAndroid.minAndroidVersion === 'string' && updAndroid.minAndroidVersion.trim()
          ? updAndroid.minAndroidVersion.trim().slice(0, 48)
          : curAndroid.minAndroidVersion,
      releaseNotes:
        typeof updAndroid.releaseNotes === 'string'
          ? updAndroid.releaseNotes.trim().slice(0, 400)
          : curAndroid.releaseNotes,
      updatedAt:
        updates.androidApp !== undefined ? new Date().toISOString() : curAndroid.updatedAt,
    },
  };

  await db.transaction(async (tx) => {
    await tx
      .insert(platformSettings)
      .values({ key: 'app_config', value: next as unknown as Record<string, unknown>, updatedByUid: actorUid, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: { value: next as unknown as Record<string, unknown>, updatedByUid: actorUid, updatedAt: new Date() },
      });
    await tx.insert(auditLogs).values({
      actorUid,
      actorRole,
      action: 'update_app_config',
      targetType: 'platform_settings',
      targetId: 'app_config',
      details: next as unknown as Record<string, unknown>,
    });
  });

  appConfigCache = { value: next, expiresAt: Date.now() + APP_CONFIG_CACHE_TTL_MS };
  return next;
}

export async function getEffectiveAdminPermissions(userUid: string, role: AccountRole): Promise<string[]> {
  if (role === 'super_admin') return ['*'];
  if (!ADMIN_PANEL_ROLES.has(role)) return [];

  const [[roleRow], [userPermRow]] = await Promise.all([
    db.select().from(rolesPermissions).where(eq(rolesPermissions.role, role)),
    db.select().from(adminUserPermissions).where(eq(adminUserPermissions.userUid, userUid)),
  ]);

  const effective = new Set<string>(Array.isArray(roleRow?.permissions) ? roleRow.permissions : []);

  if (userPermRow) {
    const notExpired = !userPermRow.expiresAt || userPermRow.expiresAt.getTime() > Date.now();
    if (notExpired) {
      if (Array.isArray(userPermRow.customPermissions)) {
        for (const p of userPermRow.customPermissions) effective.add(String(p));
      }
      if (userPermRow.permissionSetId) {
        const [pSet] = await db
          .select()
          .from(adminPermissionSets)
          .where(eq(adminPermissionSets.id, userPermRow.permissionSetId));
        if (pSet && Array.isArray(pSet.permissions)) {
          for (const p of pSet.permissions) effective.add(String(p));
        }
      }
    }
  }

  return Array.from(effective);
}

export async function getAdminPermissionSets() {
  await ensureSeedData();
  return db.select().from(adminPermissionSets).orderBy(asc(adminPermissionSets.name));
}

export async function upsertAdminPermissionSet(params: {
  actorUid: string;
  id?: string;
  name: string;
  description?: string;
  permissions: string[];
}) {
  const id =
    (params.id || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '') || `set-${crypto.randomBytes(3).toString('hex')}`;
  const cleanPerms = Array.from(new Set(params.permissions.map((p) => String(p).trim()).filter(Boolean)));
  const [saved] = await db
    .insert(adminPermissionSets)
    .values({
      id,
      name: params.name.trim().slice(0, 60),
      description: (params.description || '').trim().slice(0, 200),
      permissions: cleanPerms,
      createdByUid: params.actorUid,
    })
    .onConflictDoUpdate({
      target: adminPermissionSets.id,
      set: {
        name: params.name.trim().slice(0, 60),
        description: (params.description || '').trim().slice(0, 200),
        permissions: cleanPerms,
        updatedAt: new Date(),
      },
    })
    .returning();
  return saved;
}

export async function assignAdminUserPermissions(params: {
  actorUid: string;
  targetUid: string;
  customPermissions: string[];
  permissionSetId?: string | null;
  expiresAt?: string | null;
  reason?: string;
}) {
  const cleanPerms = Array.from(new Set(params.customPermissions.map((p) => String(p).trim()).filter(Boolean)));
  const expiresAtDate = params.expiresAt ? new Date(params.expiresAt) : null;
  if (expiresAtDate && Number.isNaN(expiresAtDate.getTime())) {
    throw new Error('Invalid expiresAt timestamp.');
  }

  return db.transaction(async (tx) => {
    const [prevRow] = await tx
      .select()
      .from(adminUserPermissions)
      .where(eq(adminUserPermissions.userUid, params.targetUid));

    const [saved] = await tx
      .insert(adminUserPermissions)
      .values({
        userUid: params.targetUid,
        customPermissions: cleanPerms,
        permissionSetId: params.permissionSetId || null,
        expiresAt: expiresAtDate,
        grantedByUid: params.actorUid,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: adminUserPermissions.userUid,
        set: {
          customPermissions: cleanPerms,
          permissionSetId: params.permissionSetId || null,
          expiresAt: expiresAtDate,
          grantedByUid: params.actorUid,
          updatedAt: new Date(),
        },
      })
      .returning();

    await tx.insert(adminPermissionHistory).values({
      targetUid: params.targetUid,
      actorUid: params.actorUid,
      action: 'update_custom_permissions',
      previousPermissions: Array.isArray(prevRow?.customPermissions) ? prevRow.customPermissions : [],
      nextPermissions: cleanPerms,
      expiresAt: expiresAtDate,
      reason: params.reason?.trim() || 'Super Admin permission update',
    });

    await tx.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: 'super_admin',
      action: 'assign_custom_permissions',
      targetType: 'user',
      targetId: params.targetUid,
      details: {
        customPermissions: cleanPerms,
        permissionSetId: params.permissionSetId || null,
        expiresAt: expiresAtDate ? expiresAtDate.toISOString() : null,
      },
    });

    return saved;
  });
}

export async function getAdminPermissionHistory(limit = 60) {
  const rows = await db
    .select()
    .from(adminPermissionHistory)
    .orderBy(desc(adminPermissionHistory.createdAt))
    .limit(limit);
  const uids = Array.from(new Set(rows.flatMap((r) => [r.targetUid, r.actorUid])));
  const uidMap = await mapUidsToPublicIds(uids);
  return rows.map((r) => ({
    ...r,
    targetPublicId: uidMap[r.targetUid] || r.targetUid,
    actorPublicId: uidMap[r.actorUid] || r.actorUid,
    createdAt: r.createdAt.toISOString(),
    expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
  }));
}

export async function addUserAdminNote(params: {
  actorUid: string;
  actorName: string;
  targetIdentifier: string;
  note: string;
}) {
  const cleanNote = params.note.trim().slice(0, 500);
  if (!cleanNote) throw new Error('Note text is required.');
  const resolved = await resolveUserByUidOrPublicId(params.targetIdentifier);
  if (!resolved) throw new Error('User not found.');

  const [userRow] = await db
    .select({ adminNotes: users.adminNotes })
    .from(users)
    .where(eq(users.uid, resolved.uid));
  const currentNotes = Array.isArray(userRow?.adminNotes) ? userRow.adminNotes : [];
  const nextNotes = [
    {
      id: `NOTE-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      note: cleanNote,
      authorUid: params.actorUid,
      authorName: params.actorName,
      createdAt: new Date().toISOString(),
    },
    ...currentNotes,
  ].slice(0, 50);

  await db
    .update(users)
    .set({ adminNotes: nextNotes, updatedAt: new Date() })
    .where(eq(users.uid, resolved.uid));
  return nextNotes;
}

export async function getAdminUserInspection(targetIdentifier: string) {
  const resolved = await resolveUserByUidOrPublicId(targetIdentifier);
  if (!resolved) return null;
  const targetUid = resolved.uid;
  const [[userRow], fullUser, walletTx, orders, subHistory, pointLedger, inventoryRows, permRow] =
    await Promise.all([
      db.select({ adminNotes: users.adminNotes, banReason: users.banReason }).from(users).where(eq(users.uid, targetUid)),
      getFullUserView(targetUid),
      db.select().from(walletTransactions).where(eq(walletTransactions.userUid, targetUid)).orderBy(desc(walletTransactions.createdAt)).limit(30),
      db.select().from(paymentOrders).where(eq(paymentOrders.userUid, targetUid)).orderBy(desc(paymentOrders.createdAt)).limit(20),
      db.select().from(vipSubscriptionHistory).where(eq(vipSubscriptionHistory.userUid, targetUid)).orderBy(desc(vipSubscriptionHistory.createdAt)).limit(25),
      db.select().from(vipPointLedger).where(eq(vipPointLedger.userUid, targetUid)).orderBy(desc(vipPointLedger.createdAt)).limit(40),
      db.select().from(userInventory).where(eq(userInventory.userUid, targetUid)),
      db.select().from(adminUserPermissions).where(eq(adminUserPermissions.userUid, targetUid)),
    ]);

  const effectivePerms = fullUser
    ? await getEffectiveAdminPermissions(targetUid, fullUser.role)
    : [];

  return {
    user: fullUser,
    banReason: userRow?.banReason || null,
    adminNotes: Array.isArray(userRow?.adminNotes) ? userRow.adminNotes : [],
    walletTransactions: walletTx,
    paymentOrders: orders,
    vipSubscriptionHistory: subHistory,
    vipPointLedger: pointLedger,
    inventory: inventoryRows,
    customPermissions: permRow[0] || null,
    effectivePermissions: effectivePerms,
  };
}

export async function adminAssignUserCustomTitle(params: {
  actorUid: string;
  actorRole: AccountRole;
  targetIdentifier: string;
  titleId: CustomTitleId | null;
  duration?: CustomTitleDuration;
}) {
  if (!isAppAdminRole(params.actorRole)) {
    throw new Error('Only authorized Admins or Super Admins can assign, edit, or remove Special Titles.');
  }
  const resolved = await resolveUserByUidOrPublicId(params.targetIdentifier);
  if (!resolved) throw new Error('Target user not found.');
  const now = new Date();

  let cleanTitleId: CustomTitleId | null = null;
  let expiresAt: Date | null = null;
  if (params.titleId) {
    const candidate = normalizeCustomTitleId(params.titleId);
    if (!candidate) {
      throw new Error('Invalid custom title selection.');
    }
    cleanTitleId = candidate;
    const dur = params.duration || 'permanent';
    if (dur === '1d') {
      expiresAt = new Date(now.getTime() + 1 * 86_400_000);
    } else if (dur === '3d') {
      expiresAt = new Date(now.getTime() + 3 * 86_400_000);
    } else if (dur === '7d') {
      expiresAt = new Date(now.getTime() + 7 * 86_400_000);
    } else if (dur === '15d') {
      expiresAt = new Date(now.getTime() + 15 * 86_400_000);
    } else if (dur === '30d') {
      expiresAt = new Date(now.getTime() + 30 * 86_400_000);
    } else if (dur === 'permanent') {
      expiresAt = null;
    } else {
      throw new Error('Duration must be 1d, 3d, 7d, 15d, 30d, or permanent.');
    }
  }

  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({
        customTitleId: cleanTitleId,
        customTitleExpiresAt: cleanTitleId ? expiresAt : null,
        customTitleAssignedBy: cleanTitleId ? params.actorUid : null,
        customTitleAssignedAt: cleanTitleId ? now : null,
        updatedAt: now,
      })
      .where(eq(users.uid, resolved.uid));

    await tx.insert(notifications).values({
      userUid: resolved.uid,
      type: 'system',
      title: cleanTitleId ? 'Custom Title Assigned!' : 'Custom Title Removed',
      body: cleanTitleId
        ? `Admin assigned the "${cleanTitleId.replace(/_/g, ' ').toUpperCase()}" title to your profile (${
            expiresAt ? `valid until ${expiresAt.toLocaleDateString()}` : 'Permanent'
          }).`
        : 'Your custom profile title was removed by Admin.',
    });

    await tx.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      action: cleanTitleId ? 'admin_assign_custom_title' : 'admin_remove_custom_title',
      targetType: 'user',
      targetId: resolved.uid,
      details: {
        titleId: cleanTitleId,
        duration: cleanTitleId ? params.duration || 'permanent' : null,
        expiresAt: expiresAt ? expiresAt.toISOString() : null,
      },
    });
  });

  invalidateUserViewCache(resolved.uid);
  const updated = await getFullUserView(resolved.uid, { bypassCache: true });
  return {
    targetUid: resolved.uid,
    targetPublicId: resolved.publicId,
    customTitle: updated?.customTitle ?? null,
    user: updated ? sanitizeUserForClient(updated) : null,
  };
}

// =========================================================================
// VOICE ROOM REOPEN & OFFICIAL ROOM SECURITY ENFORCEMENT
// =========================================================================
// (isAppAdminRole defined above)

export async function ensureOfficialRoomsSecurityState(
  roomIdsWithLiveAppAdmin?: Set<string>,
  graceRoomIds?: Set<string>
): Promise<string[]> {
  const officialRooms = await db
    .select({
      id: voiceRooms.id,
      seatCapacity: voiceRooms.seatCapacity,
      status: voiceRooms.status,
    })
    .from(voiceRooms)
    .where(eq(voiceRooms.isOfficial, true));

  const autoClosedIds: string[] = [];
  for (const r of officialRooms) {
    const hasLiveAdmin = roomIdsWithLiveAppAdmin ? roomIdsWithLiveAppAdmin.has(r.id) : true;
    const inGrace = graceRoomIds ? graceRoomIds.has(r.id) : false;
    const shouldClose = Boolean(roomIdsWithLiveAppAdmin) && !hasLiveAdmin && !inGrace && r.status === 'active';
    if (r.seatCapacity !== 15 || shouldClose) {
      await db
        .update(voiceRooms)
        .set({
          seatCapacity: 15,
          activeSpeakerSlots: 15,
          ...(shouldClose
            ? {
                status: 'closed',
                closedAt: new Date(),
                closedReason: 'This Official Voice Room is closed until an Official Admin opens it.',
              }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(voiceRooms.id, r.id));
      if (shouldClose) autoClosedIds.push(r.id);
    }
  }
  return autoClosedIds;
}

export async function reopenVoiceRoom(params: {
  roomId: string;
  actorUser: FullUserView;
}) {
  const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, params.roomId));
  if (!room) {
    const err = new Error('Voice room not found.') as Error & { statusCode?: number };
    err.statusCode = 404;
    throw err;
  }

  const actorIsAppAdmin = isAppAdminRole(params.actorUser.role);
  if (room.isOfficial) {
    if (!actorIsAppAdmin) {
      const err = new Error('Only authorized App Admins can open or reopen Official Rooms.') as Error & {
        statusCode?: number;
      };
      err.statusCode = 403;
      throw err;
    }
  } else {
    const coOwnerUids = getRoomCoOwnerUids(room);
    const isOwnerCoOwnerOrRoomAdmin =
      room.ownerUid === params.actorUser.uid ||
      coOwnerUids.includes(params.actorUser.uid) ||
      (Array.isArray(room.adminUids) && room.adminUids.includes(params.actorUser.uid)) ||
      actorIsAppAdmin;
    if (!isOwnerCoOwnerOrRoomAdmin) {
      const err = new Error('Only the room Owner, Co-Owner, or an authorized Room Admin can reopen this room.') as Error & {
        statusCode?: number;
      };
      err.statusCode = 403;
      throw err;
    }
  }

  const [updated] = await db
    .update(voiceRooms)
    .set({
      status: 'active',
      closedAt: null,
      closedReason: null,
      updatedAt: new Date(),
    })
    .where(eq(voiceRooms.id, room.id))
    .returning();

  await db.insert(auditLogs).values({
    actorUid: params.actorUser.uid,
    actorRole: params.actorUser.role,
    action: room.isOfficial ? 'official_room_opened' : 'voice_room_reopened',
    targetType: 'voice_room',
    targetId: room.id,
    details: { title: room.title, isOfficial: room.isOfficial },
  });

  const uidMap = await mapUidsToPublicIds([
    updated.ownerUid,
    ...(Array.isArray(updated.adminUids) ? updated.adminUids : []),
  ]);
  return serializeVoiceRoomForClient(updated, uidMap, 0);
}

// =========================================================================
// CUSTOM GIFT SUBMISSIONS & ADMIN APPROVAL QUEUE
// =========================================================================
export async function submitCustomGift(params: {
  creatorUid: string;
  name: string;
  cost: number;
  charmValue: number;
  rarity?: string;
  description: string;
  primaryColor?: string;
  secondaryColor?: string;
  particleStyle?: string;
  artworkUrl?: string | null;
  animationVideoUrl?: string | null;
  videoFileName?: string | null;
}) {
  const name = params.name.trim().slice(0, 60);
  const description = params.description.trim().slice(0, 240);
  const cost = Math.max(10, Math.min(1_000_000, Math.floor(Number(params.cost || 100))));
  const charmValue = Math.max(1, Math.min(2_000_000, Math.floor(Number(params.charmValue || cost * 2))));
  if (!name || !description) {
    throw new Error('Gift name and description are required.');
  }

  const rarity = ['Standard', 'Signature', 'Mythic'].includes(String(params.rarity || ''))
    ? String(params.rarity)
    : cost >= 1500
      ? 'Mythic'
      : cost >= 300
        ? 'Signature'
        : 'Standard';

  const id = `CG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const [created] = await db
    .insert(customGifts)
    .values({
      id,
      creatorUid: params.creatorUid,
      name,
      cost,
      charmValue,
      rarity,
      description,
      primaryColor: (params.primaryColor || '#A855F7').slice(0, 24),
      secondaryColor: (params.secondaryColor || '#38BDF8').slice(0, 24),
      particleStyle: (params.particleStyle || 'crown').slice(0, 24),
      artworkUrl:
        params.artworkUrl && isSafeMediaReference(params.artworkUrl) && params.artworkUrl.length <= 2_500_000
          ? params.artworkUrl.trim()
          : null,
      animationVideoUrl:
        params.animationVideoUrl &&
        isSafeMediaReference(params.animationVideoUrl, true) &&
        params.animationVideoUrl.length <= 15_000_000
          ? params.animationVideoUrl.trim()
          : null,
      videoFileName: params.videoFileName ? params.videoFileName.slice(0, 120) : null,
      status: 'pending',
    })
    .returning();

  return created;
}

export async function getUserCustomGifts(creatorUid: string) {
  const [rows, [creatorUser], [creatorProf]] = await Promise.all([
    db
      .select()
      .from(customGifts)
      .where(eq(customGifts.creatorUid, creatorUid))
      .orderBy(desc(customGifts.createdAt)),
    db.select({ publicId: users.publicId }).from(users).where(eq(users.uid, creatorUid)),
    db.select({ displayName: profiles.displayName }).from(profiles).where(eq(profiles.userUid, creatorUid)),
  ]);

  const creatorPublicId = creatorUser?.publicId || creatorUid;
  const creatorName = creatorProf?.displayName || 'Player';
  return rows.map((r) => ({
    ...r,
    creatorUid: creatorPublicId,
    creatorName,
    submittedAt: r.createdAt.toISOString(),
    reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
  }));
}

export async function adminListCustomGifts(statusFilter?: string) {
  const rows = statusFilter && ['pending', 'approved', 'rejected'].includes(statusFilter)
    ? await db
        .select()
        .from(customGifts)
        .where(eq(customGifts.status, statusFilter))
        .orderBy(desc(customGifts.createdAt))
        .limit(100)
    : await db.select().from(customGifts).orderBy(desc(customGifts.createdAt)).limit(100);

  const uidCandidates = rows.flatMap((r) => [r.creatorUid, r.reviewedByUid || '']).filter(Boolean);
  const uidMap = await mapUidsToPublicIds(uidCandidates);
  const profRows =
    uidCandidates.length > 0
      ? await db
          .select({ userUid: profiles.userUid, displayName: profiles.displayName })
          .from(profiles)
          .where(inArray(profiles.userUid, Array.from(new Set(uidCandidates))))
      : [];
  const nameMap = new Map(profRows.map((p) => [p.userUid, p.displayName]));

  return rows.map((r) => ({
    ...r,
    creatorUid: uidMap[r.creatorUid] || r.creatorUid,
    creatorName: nameMap.get(r.creatorUid) || 'Player',
    reviewedByPublicId: r.reviewedByUid ? uidMap[r.reviewedByUid] || r.reviewedByUid : null,
    submittedAt: r.createdAt.toISOString(),
    reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
  }));
}

export async function adminUpdateCustomGift(params: {
  id: string;
  actorUid: string;
  actorRole: AccountRole;
  updates: {
    name?: string;
    cost?: number;
    charmValue?: number;
    rarity?: string;
    description?: string;
    primaryColor?: string;
    secondaryColor?: string;
    particleStyle?: string;
    artworkUrl?: string | null;
  };
}) {
  const [existing] = await db.select().from(customGifts).where(eq(customGifts.id, params.id));
  if (!existing) throw new Error('Custom gift submission not found.');

  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (typeof params.updates.name === 'string' && params.updates.name.trim()) {
    patch.name = params.updates.name.trim().slice(0, 60);
  }
  if (typeof params.updates.cost === 'number' && Number.isFinite(params.updates.cost)) {
    patch.cost = Math.max(10, Math.min(1_000_000, Math.floor(params.updates.cost)));
  }
  if (typeof params.updates.charmValue === 'number' && Number.isFinite(params.updates.charmValue)) {
    patch.charmValue = Math.max(1, Math.min(2_000_000, Math.floor(params.updates.charmValue)));
  }
  if (typeof params.updates.rarity === 'string' && ['Standard', 'Signature', 'Mythic'].includes(params.updates.rarity)) {
    patch.rarity = params.updates.rarity;
  }
  if (typeof params.updates.description === 'string' && params.updates.description.trim()) {
    patch.description = params.updates.description.trim().slice(0, 240);
  }
  if (typeof params.updates.primaryColor === 'string' && params.updates.primaryColor.trim()) {
    patch.primaryColor = params.updates.primaryColor.trim().slice(0, 24);
  }
  if (typeof params.updates.secondaryColor === 'string' && params.updates.secondaryColor.trim()) {
    patch.secondaryColor = params.updates.secondaryColor.trim().slice(0, 24);
  }
  if (typeof params.updates.particleStyle === 'string' && params.updates.particleStyle.trim()) {
    patch.particleStyle = params.updates.particleStyle.trim().slice(0, 24);
  }
  if (params.updates.artworkUrl !== undefined) {
    const rawArt = params.updates.artworkUrl ? String(params.updates.artworkUrl).trim() : '';
    patch.artworkUrl = rawArt && isSafeMediaReference(rawArt) && rawArt.length <= 2_500_000 ? rawArt : null;
  }

  const [updated] = await db
    .update(customGifts)
    .set(patch)
    .where(eq(customGifts.id, params.id))
    .returning();

  // If already approved in catalog, sync edits to live gifts catalog too
  if (updated.approvedGiftId) {
    await db
      .update(gifts)
      .set({
        name: updated.name,
        cost: updated.cost,
        charmValue: updated.charmValue,
        rarity: updated.rarity,
        description: updated.description,
        primaryColor: updated.primaryColor,
        secondaryColor: updated.secondaryColor,
        particleStyle: updated.particleStyle,
        artworkUrl: updated.artworkUrl,
        updatedAt: new Date(),
      })
      .where(eq(gifts.id, updated.approvedGiftId));
  }

  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    action: 'admin_edit_custom_gift',
    targetType: 'custom_gift',
    targetId: updated.id,
    details: patch,
  });

  return updated;
}

export async function adminApproveCustomGift(params: {
  id: string;
  actorUid: string;
  actorRole: AccountRole;
  reviewNote?: string;
  cost?: number;
  charmValue?: number;
  rarity?: string;
  name?: string;
  description?: string;
}) {
  const now = new Date();
  return db.transaction(async (tx) => {
    const [sub] = await tx
      .select()
      .from(customGifts)
      .where(eq(customGifts.id, params.id))
      .for('update');
    if (!sub) throw new Error('Custom gift submission not found.');

    const resolvedName =
      typeof params.name === 'string' && params.name.trim() ? params.name.trim().slice(0, 60) : sub.name;
    const resolvedCost =
      typeof params.cost === 'number' && Number.isFinite(params.cost)
        ? Math.max(10, Math.min(1_000_000, Math.floor(params.cost)))
        : sub.cost;
    const resolvedCharm =
      typeof params.charmValue === 'number' && Number.isFinite(params.charmValue)
        ? Math.max(1, Math.min(2_000_000, Math.floor(params.charmValue)))
        : sub.charmValue;
    const resolvedRarity =
      typeof params.rarity === 'string' && ['Standard', 'Signature', 'Mythic'].includes(params.rarity)
        ? params.rarity
        : sub.rarity;
    const resolvedDescription =
      typeof params.description === 'string' && params.description.trim()
        ? params.description.trim().slice(0, 240)
        : sub.description;

    const giftId = sub.approvedGiftId || `gift-cg-${sub.id.toLowerCase()}`;
    const maxGiftRow = await tx
      .select({ maxNum: sql<number>`COALESCE(MAX(${gifts.giftNumber}), 900)` })
      .from(gifts);
    const nextGiftNumber = Math.max(901, Number(maxGiftRow[0]?.maxNum ?? 900) + 1);
    const hardMax = Math.max(0, resolvedCost - 1);
    const randomCoinsMin =
      resolvedCost <= 1 ? 0 : Math.min(hardMax, Math.max(1, Math.round(resolvedCost * 0.08)));
    const randomCoinsMax =
      resolvedCost <= 1
        ? 0
        : Math.min(hardMax, Math.max(randomCoinsMin, Math.round(resolvedCost * 0.45)));

    const [approvedGift] = await tx
      .insert(gifts)
      .values({
        id: giftId,
        name: resolvedName,
        cost: resolvedCost,
        charmValue: resolvedCharm,
        randomCoinsMin,
        randomCoinsMax,
        rarity: resolvedRarity,
        primaryColor: sub.primaryColor,
        secondaryColor: sub.secondaryColor,
        description: resolvedDescription,
        particleStyle: sub.particleStyle,
        giftNumber: nextGiftNumber,
        artworkUrl: sub.artworkUrl,
        animationUrl: sub.animationVideoUrl,
        active: true,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: gifts.id,
        set: {
          name: resolvedName,
          cost: resolvedCost,
          charmValue: resolvedCharm,
          randomCoinsMin,
          randomCoinsMax,
          rarity: resolvedRarity,
          primaryColor: sub.primaryColor,
          secondaryColor: sub.secondaryColor,
          description: resolvedDescription,
          particleStyle: sub.particleStyle,
          artworkUrl: sub.artworkUrl,
          animationUrl: sub.animationVideoUrl,
          active: true,
          updatedAt: now,
        },
      })
      .returning();

    const [updatedSub] = await tx
      .update(customGifts)
      .set({
        name: resolvedName,
        cost: resolvedCost,
        charmValue: resolvedCharm,
        rarity: resolvedRarity,
        description: resolvedDescription,
        status: 'approved',
        approvedGiftId: giftId,
        reviewedByUid: params.actorUid,
        reviewNote: params.reviewNote?.trim() || 'Approved for OG VELOCITY Gift Store',
        reviewedAt: now,
        updatedAt: now,
      })
      .where(eq(customGifts.id, sub.id))
      .returning();

    await tx.insert(notifications).values({
      userUid: sub.creatorUid,
      type: 'gift',
      title: 'Custom Gift Approved!',
      body: `Your custom gift "${resolvedName}" was approved by Admin and is now live in the Gift Store.`,
    });

    await tx.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      action: 'admin_approve_custom_gift',
      targetType: 'custom_gift',
      targetId: sub.id,
      details: { approvedGiftId: giftId, name: resolvedName, cost: resolvedCost },
    });

    return { submission: updatedSub, catalogGiftId: giftId, gift: approvedGift };
  });
}

export async function adminRejectCustomGift(params: {
  id: string;
  actorUid: string;
  actorRole: AccountRole;
  reviewNote?: string;
}) {
  const now = new Date();
  const note = (params.reviewNote || '').trim() || 'Declined during Admin gift review.';
  return db.transaction(async (tx) => {
    const [sub] = await tx
      .select()
      .from(customGifts)
      .where(eq(customGifts.id, params.id))
      .for('update');
    if (!sub) throw new Error('Custom gift submission not found.');

    if (sub.approvedGiftId) {
      await tx.update(gifts).set({ active: false, updatedAt: now }).where(eq(gifts.id, sub.approvedGiftId));
    }

    const [updated] = await tx
      .update(customGifts)
      .set({
        status: 'rejected',
        reviewedByUid: params.actorUid,
        reviewNote: note,
        reviewedAt: now,
        updatedAt: now,
      })
      .where(eq(customGifts.id, sub.id))
      .returning();

    await tx.insert(notifications).values({
      userUid: sub.creatorUid,
      type: 'gift',
      title: 'Custom Gift Not Approved',
      body: `Your gift submission "${sub.name}" was not approved: ${note}`,
    });

    await tx.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      action: 'admin_reject_custom_gift',
      targetType: 'custom_gift',
      targetId: sub.id,
      details: { reason: note },
    });

    return updated;
  });
}

// =========================================================================
// ADMIN-MANAGED SHOP ITEMS CRUD (Rings, Frames, Entry FX, Seat FX, Themes)
// =========================================================================
export interface RingDistributionChannelsConfig {
  coinPurchase: boolean;
  giftSend: boolean;
  eventReward: boolean;
  freeAdminReward: boolean;
}

const DEFAULT_RING_CHANNELS: RingDistributionChannelsConfig = {
  coinPurchase: true,
  giftSend: false,
  eventReward: false,
  freeAdminReward: false,
};

function sanitizeDistributionChannels(raw: unknown): RingDistributionChannelsConfig {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    coinPurchase: src.coinPurchase !== false,
    giftSend: Boolean(src.giftSend),
    eventReward: Boolean(src.eventReward),
    freeAdminReward: Boolean(src.freeAdminReward),
  };
}

export async function listShopItems(includeInactive = false) {
  await ensureSeedData();
  const rows = includeInactive
    ? await db.select().from(shopItems).orderBy(asc(shopItems.sortOrder), asc(shopItems.id))
    : await db
        .select()
        .from(shopItems)
        .where(eq(shopItems.active, true))
        .orderBy(asc(shopItems.sortOrder), asc(shopItems.id));
  return rows
    .filter((r) => !EXCLUSIVE_SYSTEM_ITEM_IDS.has(r.id))
    .map((r) => ({
      ...r,
      priceCoins: Number(r.priceCoins),
      durationDays: r.durationDays ?? undefined,
      imageUrl: r.imageUrl ?? undefined,
      ringNumber: r.ringNumber ?? undefined,
      seatFrameNumber: r.seatFrameNumber ?? undefined,
      styleVariant: r.styleVariant ?? undefined,
      distributionChannels: sanitizeDistributionChannels(r.distributionChannels),
    }));
}

export async function upsertShopItem(params: {
  actorUid: string;
  actorRole: AccountRole;
  item: {
    id?: string;
    name: string;
    category: string;
    description?: string;
    priceCoins: number;
    durationDays?: number | null;
    imageUrl?: string | null;
    previewColor?: string;
    ringNumber?: number | null;
    seatFrameNumber?: number | null;
    styleVariant?: string | null;
    active?: boolean;
    sortOrder?: number;
    distributionChannels?: Partial<RingDistributionChannelsConfig>;
  };
}) {
  await ensureSeedData();
  const name = String(params.item.name || '').trim().slice(0, 80);
  if (!name) throw new Error('Item name is required.');
  const allowedCategories = new Set([
    'ring',
    'frame',
    'bubble',
    'room-bubble',
    'private-bubble',
    'entry',
    'seat-fx',
    'room-theme',
  ]);
  const category = allowedCategories.has(params.item.category) ? params.item.category : 'ring';
  const priceCoins = Math.max(0, Math.floor(Number(params.item.priceCoins ?? 100000)));
  if (category === 'ring' && (priceCoins < RING_MIN_PRICE_COINS || priceCoins > RING_MAX_PRICE_COINS)) {
    throw new Error(
      `Ring price must be between ${RING_MIN_PRICE_COINS.toLocaleString()} Coins (600K) and ${RING_MAX_PRICE_COINS.toLocaleString()} Coins (5M).`
    );
  }
  const durationDays =
    params.item.durationDays === null || params.item.durationDays === undefined || Number(params.item.durationDays) <= 0
      ? null
      : Math.max(1, Math.min(3650, Math.floor(Number(params.item.durationDays))));

  let imageUrl = params.item.imageUrl ? String(params.item.imageUrl).trim() : null;
  if (imageUrl) {
    if (!isSafeMediaReference(imageUrl) || imageUrl.length > 1_200_000) {
      throw new Error('Item image must be a valid uploaded media asset, HTTPS URL, or image under 1.2MB.');
    }
  }

  let ringNumber = params.item.ringNumber ? Math.max(1, Math.floor(Number(params.item.ringNumber))) : null;
  let seatFrameNumber = params.item.seatFrameNumber
    ? Math.max(1, Math.floor(Number(params.item.seatFrameNumber)))
    : null;

  if (category === 'ring' && !ringNumber) {
    const maxRow = await db
      .select({ maxN: sql<number>`COALESCE(MAX(${shopItems.ringNumber}), 20)` })
      .from(shopItems)
      .where(eq(shopItems.category, 'ring'));
    ringNumber = Number(maxRow[0]?.maxN ?? 20) + 1;
  }
  if (category === 'frame' && !seatFrameNumber) {
    const maxRow = await db
      .select({ maxN: sql<number>`COALESCE(MAX(${shopItems.seatFrameNumber}), 20)` })
      .from(shopItems)
      .where(eq(shopItems.category, 'frame'));
    seatFrameNumber = Number(maxRow[0]?.maxN ?? 20) + 1;
  }

  const cleanedId = String(params.item.id || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '');
  if (cleanedId && EXCLUSIVE_SYSTEM_ITEM_IDS.has(cleanedId)) {
    throw new Error('Cannot add or modify reserved exclusive Official Admin items in Shop catalog.');
  }
  const id = cleanedId || `${category}-${crypto.randomBytes(4).toString('hex')}`;
  const previewColor = String(params.item.previewColor || '#38BDF8').trim().slice(0, 24);
  const description = String(params.item.description || '').trim().slice(0, 240);
  const active = params.item.active !== false;
  const sortOrder = Number.isFinite(Number(params.item.sortOrder))
    ? Math.floor(Number(params.item.sortOrder))
    : 100;
  const distributionChannels = params.item.distributionChannels
    ? sanitizeDistributionChannels({ ...DEFAULT_RING_CHANNELS, ...params.item.distributionChannels })
    : undefined;

  const [saved] = await db
    .insert(shopItems)
    .values({
      id,
      name,
      category,
      description,
      priceCoins,
      durationDays,
      imageUrl,
      previewColor,
      ringNumber,
      seatFrameNumber,
      styleVariant: params.item.styleVariant || null,
      distributionChannels: distributionChannels ?? DEFAULT_RING_CHANNELS,
      active,
      sortOrder,
    })
    .onConflictDoUpdate({
      target: shopItems.id,
      set: {
        name,
        category,
        description,
        priceCoins,
        durationDays,
        imageUrl: params.item.imageUrl !== undefined ? imageUrl : sql`${shopItems.imageUrl}`,
        previewColor,
        ringNumber,
        seatFrameNumber,
        styleVariant: params.item.styleVariant ?? null,
        ...(distributionChannels ? { distributionChannels } : {}),
        active,
        sortOrder,
        updatedAt: new Date(),
      },
    })
    .returning();

  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    action: 'upsert_shop_item',
    targetType: 'shop_item',
    targetId: saved.id,
    details: { name: saved.name, category: saved.category, priceCoins: Number(saved.priceCoins), active: saved.active },
  });

  return {
    ...saved,
    priceCoins: Number(saved.priceCoins),
    durationDays: saved.durationDays ?? undefined,
    imageUrl: saved.imageUrl ?? undefined,
    ringNumber: saved.ringNumber ?? undefined,
    seatFrameNumber: saved.seatFrameNumber ?? undefined,
    styleVariant: saved.styleVariant ?? undefined,
    distributionChannels: sanitizeDistributionChannels(saved.distributionChannels),
  };
}

export async function adminConfigureRingChannelsAtomic(params: {
  actorUid: string;
  actorRole: AccountRole;
  itemId: string;
  distributionChannels: Partial<RingDistributionChannelsConfig>;
}) {
  const [existing] = await db
    .select()
    .from(shopItems)
    .where(and(eq(shopItems.id, params.itemId), eq(shopItems.category, 'ring')));
  if (!existing) throw new Error('Ring catalog item not found.');
  const prev = sanitizeDistributionChannels(existing.distributionChannels);
  const next = sanitizeDistributionChannels({ ...prev, ...params.distributionChannels });
  const [updated] = await db
    .update(shopItems)
    .set({ distributionChannels: next, updatedAt: new Date() })
    .where(eq(shopItems.id, params.itemId))
    .returning();

  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    action: 'admin_configure_ring_channels',
    targetType: 'shop_item',
    targetId: params.itemId,
    details: { prev, next },
  });

  return {
    ...updated,
    priceCoins: Number(updated.priceCoins),
    distributionChannels: next,
  };
}

export async function adminDistributeRingsBatch(params: {
  actorUid: string;
  actorRole: AccountRole;
  actorName: string;
  ringItemId: string;
  targetIdentifiers: string[];
  channel: 'gift_send' | 'event_reward' | 'free_admin_reward';
  eventId?: string | null;
  validityKey: '1d' | '3d' | '7d' | '15d' | '30d' | 'permanent';
  equipImmediately?: boolean;
  note?: string | null;
}) {
  const [ring] = await db
    .select()
    .from(shopItems)
    .where(and(eq(shopItems.id, params.ringItemId), eq(shopItems.category, 'ring')));
  if (!ring) throw new Error('Selected ring item not found.');

  const channels = sanitizeDistributionChannels(ring.distributionChannels);
  if (params.channel === 'gift_send' && !channels.giftSend) {
    throw new Error(`Enable "Send as Gift" for ${ring.name} first before distributing via Gift channel.`);
  }
  if (params.channel === 'event_reward' && !channels.eventReward) {
    throw new Error(`Enable "Event Reward" for ${ring.name} first before distributing via Event Reward channel.`);
  }
  if (params.channel === 'free_admin_reward' && !channels.freeAdminReward) {
    throw new Error(`Enable "Free Admin Reward" for ${ring.name} first before distributing as a Free Reward.`);
  }

  let eventTitle: string | null = null;
  let cleanEventId: string | null = null;
  if (params.channel === 'event_reward' && params.eventId) {
    const [ev] = await db.select().from(events).where(eq(events.id, String(params.eventId).trim())).limit(1);
    if (!ev) throw new Error('Selected Event was not found.');
    cleanEventId = ev.id;
    eventTitle = ev.title;
  }

  const validityDaysMap: Record<string, number | null> = {
    '1d': 1,
    '3d': 3,
    '7d': 7,
    '15d': 15,
    '30d': 30,
    permanent: null,
  };
  const validityDays = validityDaysMap[params.validityKey] ?? null;
  const now = new Date();
  const expiresAt = validityDays ? new Date(now.getTime() + validityDays * 86_400_000) : null;
  const cleanNote = params.note ? String(params.note).trim().slice(0, 200) : null;

  const uniqueInputs = Array.from(
    new Set(params.targetIdentifiers.map((t) => String(t || '').trim()).filter(Boolean))
  ).slice(0, 100);
  if (uniqueInputs.length === 0) throw new Error('Specify at least one valid target player ID or username.');

  const resolvedTargets: Array<{ uid: string; publicId: string }> = [];
  const seenUids = new Set<string>();
  for (const ident of uniqueInputs) {
    const resolved = await resolveUserByUidOrPublicId(ident);
    if (resolved && !seenUids.has(resolved.uid)) {
      seenUids.add(resolved.uid);
      resolvedTargets.push({ uid: resolved.uid, publicId: resolved.publicId });
    }
  }
  if (resolvedTargets.length === 0) throw new Error('No valid active players matched your target list.');

  const channelLabel =
    params.channel === 'event_reward'
      ? `Event Reward${eventTitle ? ` (${eventTitle})` : ''}`
      : params.channel === 'gift_send'
        ? 'Official Admin Gift'
        : 'Free Admin Reward';
  const validityLabel = validityDays ? `${validityDays} day(s)` : 'Permanent';

  const createdRecords = await db.transaction(async (tx) => {
    const inserted: Array<typeof ringDistributions.$inferSelect> = [];
    for (const target of resolvedTargets) {
      const distId = `RDIST-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
      const [row] = await tx
        .insert(ringDistributions)
        .values({
          id: distId,
          ringItemId: ring.id,
          ringName: ring.name,
          ringNumber: Number(ring.ringNumber ?? 1),
          recipientUid: target.uid,
          recipientPublicId: target.publicId,
          channel: params.channel,
          eventId: cleanEventId,
          eventTitle,
          validityDays,
          expiresAt,
          equippedOnSend: Boolean(params.equipImmediately),
          coinsDeducted: 0,
          status: 'active',
          note: cleanNote,
          sentByUid: params.actorUid,
          sentByName: params.actorName || 'Admin',
        })
        .returning();
      inserted.push(row);

      await tx
        .insert(userInventory)
        .values({
          userUid: target.uid,
          itemId: ring.id,
          category: 'ring',
          quantity: 1,
          expiresAt,
          cpUsesRemaining: 1,
          cpConsumedCount: 0,
        })
        .onConflictDoUpdate({
          target: [userInventory.userUid, userInventory.itemId],
          set: {
            purchasedAt: now,
            expiresAt,
            cpUsesRemaining: 1,
            cpConsumedCount: 0,
          },
        });

      if (params.equipImmediately) {
        await tx
          .update(profiles)
          .set({ equippedRingId: ring.id, updatedAt: now })
          .where(eq(profiles.userUid, target.uid));
      }

      await tx.insert(notifications).values({
        userUid: target.uid,
        type: 'system',
        title: `Official Ring Delivered: ${ring.name}`,
        body: [
          `Reference: ${distId}`,
          `Ring: ${ring.name} (#${ring.ringNumber ?? 1})`,
          `Source: ${channelLabel}`,
          `Validity: ${validityLabel} · Coins Charged: 0`,
          ...(cleanNote ? [`Note: ${cleanNote}`] : []),
          `Note: Rings appear on your profile after completing a CP connection.`,
        ].join(' | '),
        metadata: {
          distributionId: distId,
          ringItemId: ring.id,
          ringNumber: ring.ringNumber ?? 1,
          channel: params.channel,
          validityDays,
          coinsDeducted: 0,
        },
      });
    }

    await tx.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      action: 'admin_distribute_rings_batch',
      targetType: 'shop_item',
      targetId: ring.id,
      details: {
        channel: params.channel,
        validityKey: params.validityKey,
        eventId: cleanEventId,
        recipientCount: resolvedTargets.length,
        recipientPublicIds: resolvedTargets.map((t) => t.publicId),
      },
    });

    return inserted;
  });

  for (const t of resolvedTargets) {
    invalidateUserViewCache(t.uid);
  }

  return {
    distributions: createdRecords.map((r) => ({
      ...r,
      expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
      revokedAt: r.revokedAt ? r.revokedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    })),
    recipientUids: resolvedTargets.map((t) => t.uid),
  };
}

export async function adminListRingDistributions(limit = 100) {
  const safeLimit = Math.max(10, Math.min(250, Math.floor(limit)));
  const rows = await db
    .select()
    .from(ringDistributions)
    .orderBy(desc(ringDistributions.createdAt))
    .limit(safeLimit);

  const recUids = Array.from(new Set(rows.map((r) => r.recipientUid).filter(Boolean)));
  const profRows =
    recUids.length > 0
      ? await db
          .select({ userUid: profiles.userUid, displayName: profiles.displayName })
          .from(profiles)
          .where(inArray(profiles.userUid, recUids))
      : [];
  const nameMap = new Map(profRows.map((p) => [p.userUid, p.displayName]));
  const nowMs = Date.now();

  return rows.map((r) => {
    const expired = r.status === 'active' && r.expiresAt && new Date(r.expiresAt).getTime() <= nowMs;
    return {
      ...r,
      recipientName: nameMap.get(r.recipientUid) || r.recipientPublicId,
      effectiveStatus: r.status === 'revoked' ? 'revoked' : expired ? 'expired' : r.status,
      expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
      revokedAt: r.revokedAt ? r.revokedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    };
  });
}

export async function adminRevokeRingDistribution(params: {
  actorUid: string;
  actorRole: AccountRole;
  distributionId: string;
}) {
  const result = await db.transaction(async (tx) => {
    const [dist] = await tx
      .select()
      .from(ringDistributions)
      .where(eq(ringDistributions.id, params.distributionId))
      .for('update');
    if (!dist) throw new Error('Ring distribution record not found.');
    if (dist.status === 'revoked') throw new Error('This ring distribution has already been revoked.');

    const now = new Date();
    const [updated] = await tx
      .update(ringDistributions)
      .set({ status: 'revoked', revokedByUid: params.actorUid, revokedAt: now })
      .where(eq(ringDistributions.id, dist.id))
      .returning();

    const [otherActiveDist, coinPurchaseRow] = await Promise.all([
      tx
        .select({ id: ringDistributions.id, expiresAt: ringDistributions.expiresAt })
        .from(ringDistributions)
        .where(
          and(
            eq(ringDistributions.recipientUid, dist.recipientUid),
            eq(ringDistributions.ringItemId, dist.ringItemId),
            eq(ringDistributions.status, 'active'),
            ne(ringDistributions.id, dist.id)
          )
        ),
      tx
        .select({ id: walletTransactions.id })
        .from(walletTransactions)
        .where(
          and(
            eq(walletTransactions.userUid, dist.recipientUid),
            eq(walletTransactions.type, 'shop_spend'),
            eq(walletTransactions.referenceId, dist.ringItemId)
          )
        )
        .limit(1),
    ]);

    const hasValidOtherDist = otherActiveDist.some(
      (d) => !d.expiresAt || new Date(d.expiresAt).getTime() > now.getTime()
    );
    const hasPurchasedRing = coinPurchaseRow.length > 0;

    if (!hasValidOtherDist && !hasPurchasedRing) {
      await tx
        .delete(userInventory)
        .where(and(eq(userInventory.userUid, dist.recipientUid), eq(userInventory.itemId, dist.ringItemId)));
      await tx
        .update(profiles)
        .set({ equippedRingId: null, updatedAt: now })
        .where(and(eq(profiles.userUid, dist.recipientUid), eq(profiles.equippedRingId, dist.ringItemId)));
    }

    await tx.insert(notifications).values({
      userUid: dist.recipientUid,
      type: 'system',
      title: `Ring Distribution Revoked (${dist.ringName})`,
      body: `Official ring delivery ${dist.id} (${dist.ringName}) was revoked by Administration.`,
      metadata: { distributionId: dist.id, ringItemId: dist.ringItemId },
    });

    await tx.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      action: 'admin_revoke_ring_distribution',
      targetType: 'ring_distribution',
      targetId: dist.id,
      details: {
        recipientPublicId: dist.recipientPublicId,
        ringItemId: dist.ringItemId,
        removedInventory: !hasValidOtherDist && !hasPurchasedRing,
      },
    });

    return updated;
  });

  invalidateUserViewCache(result.recipientUid);
  return {
    ...result,
    expiresAt: result.expiresAt ? result.expiresAt.toISOString() : null,
    revokedAt: result.revokedAt ? result.revokedAt.toISOString() : null,
    createdAt: result.createdAt.toISOString(),
  };
}

export async function deleteShopItem(params: {
  actorUid: string;
  actorRole: AccountRole;
  id: string;
}) {
  const [deleted] = await db.delete(shopItems).where(eq(shopItems.id, params.id)).returning();
  if (!deleted) throw new Error('Shop item not found.');
  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    action: 'delete_shop_item',
    targetType: 'shop_item',
    targetId: params.id,
    details: { name: deleted.name, category: deleted.category },
  });
  return deleted;
}

// =========================================================================
// GRANULAR USER BANS (Complete ID, Microphone, Voice Seat, Chat)
// =========================================================================
export async function getActiveUserBans(userUid: string): Promise<ActiveBanView[]> {
  const rows = await db
    .select()
    .from(userBans)
    .where(and(eq(userBans.userUid, userUid), eq(userBans.active, true)))
    .orderBy(desc(userBans.createdAt));

  const now = Date.now();
  const active: ActiveBanView[] = [];
  const expiredCompleteIds: number[] = [];

  for (const row of rows) {
    if (row.expiresAt && row.expiresAt.getTime() <= now) {
      await db
        .update(userBans)
        .set({ active: false, revokedAt: new Date(), revokedByUid: 'system-expiry' })
        .where(eq(userBans.id, row.id))
        .catch(() => {});
      if (row.banType === 'complete') expiredCompleteIds.push(row.id);
      continue;
    }
    active.push({
      id: row.id,
      banType: row.banType as BanType,
      durationDays: row.durationDays,
      expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
      reason: row.reason,
      createdAt: row.createdAt.toISOString(),
    });
  }

  if (expiredCompleteIds.length > 0 && !active.some((b) => b.banType === 'complete')) {
    await db
      .update(users)
      .set({ accountStatus: 'active', banReason: null, updatedAt: new Date() })
      .where(and(eq(users.uid, userUid), eq(users.accountStatus, 'banned')))
      .catch(() => {});
  }

  return active;
}

export async function assertUserNotBanned(userUid: string, types: BanType[]): Promise<void> {
  const activeBans = await getActiveUserBans(userUid);
  const hit = activeBans.find((b) => b.banType === 'complete' || types.includes(b.banType));
  if (!hit) return;
  const label =
    hit.banType === 'complete'
      ? 'Account banned'
      : hit.banType === 'mic'
        ? 'Microphone banned'
        : hit.banType === 'seat'
          ? 'Voice Room Seat banned'
          : 'Chat banned';
  const durationMsg = hit.expiresAt
    ? `until ${new Date(hit.expiresAt).toLocaleDateString()}`
    : 'permanently';
  throw new Error(`${label} ${durationMsg}: ${hit.reason}`);
}

export async function createUserBan(params: {
  actorUid: string;
  actorRole: AccountRole;
  targetIdentifier: string;
  banType: BanType;
  durationDays?: number | null; // null or <= 0 => permanent
  durationHours?: number | null; // e.g., 2, 7, 12, 24
  customExpiresAt?: string | null; // ISO timestamp for custom duration
  reason: string;
}) {
  const allowed: BanType[] = ['complete', 'mic', 'seat', 'chat'];
  if (!allowed.includes(params.banType)) {
    throw new Error('Invalid ban type. Use complete, mic, seat, or chat.');
  }
  const resolved = await resolveUserByUidOrPublicId(params.targetIdentifier);
  if (!resolved) throw new Error('Target user not found.');
  if (resolved.uid === params.actorUid) throw new Error('Cannot ban your own account.');
  if (resolved.role === 'super_admin' && params.actorRole !== 'super_admin') {
    throw new Error('Cannot ban Super Admin.');
  }

  const cleanReason = params.reason.trim().slice(0, 240) || 'Policy violation';
  let expiresAt: Date | null = null;
  let daysNum: number | null = null;
  let durationLabel = 'permanently';

  if (params.customExpiresAt && String(params.customExpiresAt).trim()) {
    const parsed = new Date(String(params.customExpiresAt));
    if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
      throw new Error('Custom ban expiry date/time must be in the future.');
    }
    expiresAt = parsed;
    const diffHours = Math.max(1, Math.round((parsed.getTime() - Date.now()) / 3_600_000));
    daysNum = Math.max(1, Math.ceil(diffHours / 24));
    durationLabel = `until ${parsed.toLocaleString('en-IN')}`;
  } else if (
    params.durationHours !== null &&
    params.durationHours !== undefined &&
    Number(params.durationHours) > 0
  ) {
    const hrs = Math.max(1, Math.min(24 * 3650, Math.floor(Number(params.durationHours))));
    expiresAt = new Date(Date.now() + hrs * 3_600_000);
    daysNum = hrs >= 24 ? Math.ceil(hrs / 24) : 1;
    durationLabel = hrs >= 24 && hrs % 24 === 0 ? `for ${hrs / 24} day(s)` : `for ${hrs} hour(s)`;
  } else if (
    params.durationDays !== null &&
    params.durationDays !== undefined &&
    Number(params.durationDays) > 0
  ) {
    daysNum = Math.max(1, Math.min(3650, Math.floor(Number(params.durationDays))));
    expiresAt = new Date(Date.now() + daysNum * 86_400_000);
    durationLabel = `for ${daysNum} day(s)`;
  }

  const created = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(userBans)
      .values({
        userUid: resolved.uid,
        banType: params.banType,
        durationDays: daysNum,
        expiresAt,
        reason: cleanReason,
        bannedByUid: params.actorUid,
        active: true,
      })
      .returning();

    if (params.banType === 'complete') {
      await tx
        .update(users)
        .set({ accountStatus: 'banned', banReason: cleanReason, updatedAt: new Date() })
        .where(eq(users.uid, resolved.uid));
    }

    await tx.insert(notifications).values({
      userUid: resolved.uid,
      type: 'system',
      title: `Account Restriction Applied (${params.banType.toUpperCase()})`,
      body: `${params.banType.toUpperCase()} ban applied ${durationLabel}: ${cleanReason}`,
    });

    await tx.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      action: `ban_user_${params.banType}`,
      targetType: 'user',
      targetId: resolved.uid,
      details: {
        banType: params.banType,
        durationDays: daysNum,
        durationHours: params.durationHours ?? null,
        expiresAt: expiresAt ? expiresAt.toISOString() : null,
        isPermanent: !expiresAt,
        reason: cleanReason,
        banId: row.id,
      },
    });

    return row;
  });

  invalidateUserViewCache(resolved.uid);
  return { ban: created, targetUid: resolved.uid, targetPublicId: resolved.publicId };
}

export async function revokeUserBan(params: {
  actorUid: string;
  actorRole: AccountRole;
  banId: number;
}) {
  const [ban] = await db.select().from(userBans).where(eq(userBans.id, params.banId));
  if (!ban) throw new Error('Ban record not found.');

  await db.transaction(async (tx) => {
    await tx
      .update(userBans)
      .set({ active: false, revokedByUid: params.actorUid, revokedAt: new Date() })
      .where(eq(userBans.id, ban.id));

    if (ban.banType === 'complete') {
      const remaining = await tx
        .select({ id: userBans.id })
        .from(userBans)
        .where(
          and(
            eq(userBans.userUid, ban.userUid),
            eq(userBans.banType, 'complete'),
            eq(userBans.active, true)
          )
        );
      if (remaining.length === 0) {
        await tx
          .update(users)
          .set({ accountStatus: 'active', banReason: null, updatedAt: new Date() })
          .where(eq(users.uid, ban.userUid));
      }
    }

    await tx.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      action: `revoke_ban_${ban.banType}`,
      targetType: 'user',
      targetId: ban.userUid,
      details: { banId: ban.id },
    });
  });

  invalidateUserViewCache(ban.userUid);
  return ban;
}

export async function listUserBans(params?: { userUid?: string; activeOnly?: boolean }) {
  const conds = [];
  if (params?.userUid) conds.push(eq(userBans.userUid, params.userUid));
  if (params?.activeOnly) conds.push(eq(userBans.active, true));

  const rows =
    conds.length > 0
      ? await db.select().from(userBans).where(and(...conds)).orderBy(desc(userBans.createdAt)).limit(100)
      : await db.select().from(userBans).orderBy(desc(userBans.createdAt)).limit(100);

  const allUids = Array.from(new Set(rows.flatMap((r) => [r.userUid, r.bannedByUid])));
  const uidMap = await mapUidsToPublicIds(allUids);
  const profRows =
    allUids.length > 0
      ? await db
          .select({ userUid: profiles.userUid, displayName: profiles.displayName })
          .from(profiles)
          .where(inArray(profiles.userUid, allUids))
      : [];
  const nameMap = new Map(profRows.map((p) => [p.userUid, p.displayName]));

  return rows.map((r) => ({
    ...r,
    userPublicId: uidMap[r.userUid] || r.userUid,
    userName: nameMap.get(r.userUid) || 'Player',
    bannedByPublicId: uidMap[r.bannedByUid] || r.bannedByUid,
    expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
    revokedAt: r.revokedAt ? r.revokedAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
  }));
}

// =========================================================================
// INVITE FRIENDS REFERRAL REWARDS (+25,000 Coins Each)
// =========================================================================
export async function getReferralSummaryForUser(userUid: string) {
  const [[selfUser], rows] = await Promise.all([
    db.select({ publicId: users.publicId, referredByUid: users.referredByUid }).from(users).where(eq(users.uid, userUid)),
    db.select().from(referrals).where(eq(referrals.inviterUid, userUid)).orderBy(desc(referrals.createdAt)).limit(50),
  ]);

  const invitedUids = rows.map((r) => r.invitedUid);
  const allLookupUids = selfUser?.referredByUid ? [...invitedUids, selfUser.referredByUid] : invitedUids;
  const uidMap = await mapUidsToPublicIds(allLookupUids);
  const profRows =
    invitedUids.length > 0
      ? await db
          .select({ userUid: profiles.userUid, displayName: profiles.displayName })
          .from(profiles)
          .where(inArray(profiles.userUid, invitedUids))
      : [];
  const nameMap = new Map(profRows.map((p) => [p.userUid, p.displayName]));

  return {
    inviteCode: selfUser?.publicId || '',
    rewardCoins: REFERRAL_REWARD_COINS,
    referredByPublicId: selfUser?.referredByUid ? (uidMap[selfUser.referredByUid] || null) : null,
    totalInvited: rows.length,
    totalEarnedCoins: rows.reduce((sum, r) => sum + Number(r.rewardCoins || 0), 0),
    referrals: rows.map((r) => ({
      id: r.id,
      invitedPublicId: uidMap[r.invitedUid] || r.invitedUid,
      invitedName: nameMap.get(r.invitedUid) || 'OG Player',
      rewardCoins: Number(r.rewardCoins || REFERRAL_REWARD_COINS),
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

export async function claimReferralCodeAtomic(params: { invitedUid: string; inviteCode: string }) {
  const cleanCode = String(params.inviteCode || '').trim().replace(/^#/, '');
  if (!cleanCode) throw new Error('Referral code is required.');

  const inviter = await resolveUserByUidOrPublicId(cleanCode);
  if (!inviter) throw new Error('Invalid invite code. Inviter User ID not found.');
  if (inviter.uid === params.invitedUid) {
    throw new Error('You cannot claim your own referral invite code.');
  }
  if (inviter.accountStatus !== 'active') {
    throw new Error('Inviter account is not active.');
  }

  const refResult = await db.transaction(async (tx) => {
    const orderedUids = [inviter.uid, params.invitedUid].sort();
    const lockedUsers = await tx
      .select({ uid: users.uid, publicId: users.publicId, referredByUid: users.referredByUid })
      .from(users)
      .where(inArray(users.uid, orderedUids))
      .orderBy(asc(users.uid))
      .for('update');

    const invitedUser = lockedUsers.find((u) => u.uid === params.invitedUid);
    if (!invitedUser) throw new Error('Your account could not be verified.');

    const existingRef = await tx
      .select({ id: referrals.id })
      .from(referrals)
      .where(eq(referrals.invitedUid, params.invitedUid))
      .limit(1);

    if (invitedUser.referredByUid || existingRef.length > 0) {
      throw new Error('Referral invite reward has already been claimed on your account.');
    }

    const reward = REFERRAL_REWARD_COINS;

    await tx
      .insert(referrals)
      .values({
        inviterUid: inviter.uid,
        invitedUid: params.invitedUid,
        inviteCode: inviter.publicId,
        rewardCoins: reward,
      });

    await tx
      .update(users)
      .set({ referredByUid: inviter.uid, updatedAt: new Date() })
      .where(eq(users.uid, params.invitedUid));

    for (const targetUid of orderedUids) {
      await ensureUserWalletExists(targetUid, tx);
    }

    const walletRows = await tx
      .select()
      .from(wallets)
      .where(inArray(wallets.userUid, orderedUids))
      .orderBy(asc(wallets.userUid))
      .for('update');

    const now = new Date();
    const updatedCoinsMap: Record<string, number> = {};

    for (const targetUid of orderedUids) {
      const existingWallet = walletRows.find((w) => w.userUid === targetUid);
      const nextCoins = Number(existingWallet?.coins ?? 0) + reward;
      updatedCoinsMap[targetUid] = nextCoins;
      if (existingWallet) {
        await tx
          .update(wallets)
          .set({ coins: nextCoins, updatedAt: now })
          .where(eq(wallets.userUid, targetUid));
      } else {
        await tx
          .insert(wallets)
          .values({
            userUid: targetUid,
            coins: nextCoins,
            totalPurchasedCoins: 0,
            totalSpentCoins: 0,
            totalReceivedCoins: 0,
            isFrozen: false,
            updatedAt: now,
          })
          .onConflictDoNothing();
      }
      await tx.insert(walletTransactions).values({
        txId: `TX-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
        userUid: targetUid,
        type: 'referral_reward',
        amount: reward,
        balanceAfter: nextCoins,
        referenceType: 'referral',
        referenceId: `${inviter.publicId}->${invitedUser.publicId}`,
        idempotencyKey: `ref:${targetUid}:${params.invitedUid}`,
        description:
          targetUid === inviter.uid
            ? `Friend invite bonus for inviting ${invitedUser.publicId}`
            : `Welcome invite bonus from ${inviter.publicId}`,
      });
    }

    await tx.insert(notifications).values([
      {
        userUid: inviter.uid,
        type: 'friend',
        title: '+25,000 Referral Coins Credited!',
        body: `Your invited friend (${invitedUser.publicId}) claimed your invite link! +25,000 coins added to your wallet.`,
      },
      {
        userUid: params.invitedUid,
        type: 'friend',
        title: '+25,000 Invite Welcome Bonus!',
        body: `Referral code ${inviter.publicId} verified! +25,000 coins added to your wallet.`,
      },
    ]);

    return {
      rewardCoins: reward,
      inviterUid: inviter.uid,
      inviterPublicId: inviter.publicId,
      inviterCoins: updatedCoinsMap[inviter.uid],
      invitedCoins: updatedCoinsMap[params.invitedUid],
    };
  });

  invalidateUserViewCache(inviter.uid);
  invalidateUserViewCache(params.invitedUid);
  return refResult;
}

// =========================================================================
// WITHDRAWAL REQUESTS & WALLET FREEZE (USER + ADMIN BANKING)
// =========================================================================
export const MIN_WITHDRAWAL_COINS = 10_000;

function parsePayoutDetails(raw: string | null | undefined): {
  upiOrAccount: string;
  ifscOrBank: string | null;
} {
  const parts = String(raw || '').split(' | ');
  return {
    upiOrAccount: (parts[0] || '').trim(),
    ifscOrBank: parts[1] ? parts[1].trim() : null,
  };
}

export async function createWithdrawalRequestAtomic(params: {
  userUid: string;
  amountCoins: number;
  payoutMethod: 'upi' | 'bank';
  accountHolderName: string;
  upiOrAccount: string;
  ifscOrBank?: string;
}) {
  const amountCoins = Math.floor(Number(params.amountCoins || 0));
  if (!Number.isFinite(amountCoins) || amountCoins < MIN_WITHDRAWAL_COINS) {
    throw new Error(`Minimum withdrawal amount is ${MIN_WITHDRAWAL_COINS.toLocaleString()} coins.`);
  }
  const holder = String(params.accountHolderName || '').trim().slice(0, 80);
  const destination = String(params.upiOrAccount || '').trim().slice(0, 120);
  const ifscOrBank = params.ifscOrBank ? String(params.ifscOrBank).trim().slice(0, 80) : null;
  if (holder.length < 2 || destination.length < 4) {
    throw new Error('Account holder name and UPI ID / Bank account number are required.');
  }
  const payoutMethod = params.payoutMethod === 'bank' ? 'bank' : 'upi';
  const amountInr = Math.max(1, Math.floor(amountCoins / 100)); // 100 coins = ₹1 conversion baseline
  const upiOrBankDetails = ifscOrBank ? `${destination} | ${ifscOrBank}` : destination;
  const requestId = `WDR-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
  const now = new Date();

  const wdrResult = await db.transaction(async (tx) => {
    const [wallet] = await tx.select().from(wallets).where(eq(wallets.userUid, params.userUid)).for('update');
    if (wallet?.isFrozen) {
      throw new Error('Your wallet is currently frozen. Withdrawals are suspended.');
    }
    if (!wallet || Number(wallet.coins) < amountCoins) {
      throw new Error('INSUFFICIENT_COINS');
    }

    const nextCoins = Number(wallet.coins) - amountCoins;
    await tx
      .update(wallets)
      .set({ coins: nextCoins, updatedAt: now })
      .where(eq(wallets.userUid, params.userUid));

    await tx.insert(walletTransactions).values({
      txId: `TX-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
      userUid: params.userUid,
      type: 'withdrawal_hold',
      amount: -amountCoins,
      balanceAfter: nextCoins,
      referenceType: 'withdrawal',
      referenceId: requestId,
      idempotencyKey: `wdr-hold-${requestId}`,
      description: `Withdrawal request ${requestId} (${payoutMethod.toUpperCase()} · ${holder})`,
    });

    const [created] = await tx
      .insert(withdrawalRequests)
      .values({
        requestId,
        userUid: params.userUid,
        coinsAmount: amountCoins,
        inrAmount: amountInr,
        payoutMethod,
        accountHolderName: holder,
        upiOrBankDetails,
        status: 'pending',
      })
      .returning();

    await tx.insert(notifications).values({
      userUid: params.userUid,
      type: 'payment',
      title: 'Withdrawal Request Submitted',
      body: `Withdrawal ${requestId} for ${amountCoins.toLocaleString()} coins (₹${amountInr}) is pending Admin review.`,
      metadata: { requestId, amountCoins, amountInr },
    });

    return {
      request: {
        ...created,
        amountCoins: Number(created.coinsAmount),
        amountInr: Number(created.inrAmount),
        upiOrAccount: destination,
        ifscOrBank,
        createdAt: created.createdAt.toISOString(),
        reviewedAt: created.reviewedAt ? created.reviewedAt.toISOString() : null,
      },
      coins: nextCoins,
    };
  });

  invalidateUserViewCache(params.userUid);
  return wdrResult;
}

export async function listUserWithdrawals(userUid: string) {
  const rows = await db
    .select()
    .from(withdrawalRequests)
    .where(eq(withdrawalRequests.userUid, userUid))
    .orderBy(desc(withdrawalRequests.createdAt))
    .limit(40);
  return rows.map((r) => {
    const parsed = parsePayoutDetails(r.upiOrBankDetails);
    return {
      requestId: r.requestId,
      userUid: r.userUid,
      amountCoins: Number(r.coinsAmount),
      amountInr: Number(r.inrAmount),
      payoutMethod: r.payoutMethod,
      accountHolderName: r.accountHolderName,
      upiOrAccount: parsed.upiOrAccount,
      ifscOrBank: parsed.ifscOrBank,
      status: r.status,
      reviewNote: r.reviewNote,
      reviewedByUid: r.reviewedByUid,
      createdAt: r.createdAt.toISOString(),
      reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
    };
  });
}

export async function adminListWithdrawals(statusFilter?: string) {
  const rows = statusFilter && ['pending', 'approved', 'completed', 'rejected'].includes(statusFilter)
    ? await db
        .select({
          id: withdrawalRequests.id,
          requestId: withdrawalRequests.requestId,
          userUid: withdrawalRequests.userUid,
          userPublicId: users.publicId,
          userName: profiles.displayName,
          walletFrozen: wallets.isFrozen,
          walletCoins: wallets.coins,
          coinsAmount: withdrawalRequests.coinsAmount,
          inrAmount: withdrawalRequests.inrAmount,
          payoutMethod: withdrawalRequests.payoutMethod,
          accountHolderName: withdrawalRequests.accountHolderName,
          upiOrBankDetails: withdrawalRequests.upiOrBankDetails,
          status: withdrawalRequests.status,
          reviewNote: withdrawalRequests.reviewNote,
          reviewedByUid: withdrawalRequests.reviewedByUid,
          createdAt: withdrawalRequests.createdAt,
          reviewedAt: withdrawalRequests.reviewedAt,
        })
        .from(withdrawalRequests)
        .leftJoin(users, eq(withdrawalRequests.userUid, users.uid))
        .leftJoin(profiles, eq(withdrawalRequests.userUid, profiles.userUid))
        .leftJoin(wallets, eq(withdrawalRequests.userUid, wallets.userUid))
        .where(eq(withdrawalRequests.status, statusFilter))
        .orderBy(desc(withdrawalRequests.createdAt))
        .limit(100)
    : await db
        .select({
          id: withdrawalRequests.id,
          requestId: withdrawalRequests.requestId,
          userUid: withdrawalRequests.userUid,
          userPublicId: users.publicId,
          userName: profiles.displayName,
          walletFrozen: wallets.isFrozen,
          walletCoins: wallets.coins,
          coinsAmount: withdrawalRequests.coinsAmount,
          inrAmount: withdrawalRequests.inrAmount,
          payoutMethod: withdrawalRequests.payoutMethod,
          accountHolderName: withdrawalRequests.accountHolderName,
          upiOrBankDetails: withdrawalRequests.upiOrBankDetails,
          status: withdrawalRequests.status,
          reviewNote: withdrawalRequests.reviewNote,
          reviewedByUid: withdrawalRequests.reviewedByUid,
          createdAt: withdrawalRequests.createdAt,
          reviewedAt: withdrawalRequests.reviewedAt,
        })
        .from(withdrawalRequests)
        .leftJoin(users, eq(withdrawalRequests.userUid, users.uid))
        .leftJoin(profiles, eq(withdrawalRequests.userUid, profiles.userUid))
        .leftJoin(wallets, eq(withdrawalRequests.userUid, wallets.userUid))
        .orderBy(desc(withdrawalRequests.createdAt))
        .limit(100);

  return rows.map((r) => {
    const parsed = parsePayoutDetails(r.upiOrBankDetails);
    return {
      requestId: r.requestId,
      userUid: r.userUid,
      userPublicId: r.userPublicId,
      userName: r.userName,
      walletFrozen: Boolean(r.walletFrozen),
      walletCoins: Number(r.walletCoins ?? 0),
      amountCoins: Number(r.coinsAmount),
      amountInr: Number(r.inrAmount),
      payoutMethod: r.payoutMethod,
      accountHolderName: r.accountHolderName,
      upiOrAccount: parsed.upiOrAccount,
      ifscOrBank: parsed.ifscOrBank,
      status: r.status,
      reviewNote: r.reviewNote,
      reviewedByUid: r.reviewedByUid,
      createdAt: r.createdAt.toISOString(),
      reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
    };
  });
}

export async function adminReviewWithdrawalAtomic(params: {
  adminUid: string;
  adminRole: AccountRole;
  requestId: string;
  action: 'approve' | 'complete' | 'reject';
  reviewNote?: string;
}) {
  const now = new Date();
  const reviewedResult = await db.transaction(async (tx) => {
    const [reqRow] = await tx
      .select()
      .from(withdrawalRequests)
      .where(eq(withdrawalRequests.requestId, params.requestId))
      .for('update');
    if (!reqRow) throw new Error('Withdrawal request not found.');
    if (reqRow.status === 'rejected' || reqRow.status === 'completed') {
      throw new Error(`Withdrawal already finalized as ${reqRow.status}.`);
    }

    const nextStatus =
      params.action === 'reject' ? 'rejected' : params.action === 'complete' ? 'completed' : 'approved';
    const note =
      params.reviewNote?.trim() ||
      (nextStatus === 'rejected'
        ? 'Rejected by Admin · Coins refunded'
        : nextStatus === 'completed'
          ? 'Payout completed'
          : 'Approved for payout');

    const [updated] = await tx
      .update(withdrawalRequests)
      .set({
        status: nextStatus,
        reviewedByUid: params.adminUid,
        reviewNote: note,
        reviewedAt: now,
      })
      .where(eq(withdrawalRequests.requestId, params.requestId))
      .returning();

    const coinsVal = Number(reqRow.coinsAmount);
    const inrVal = Number(reqRow.inrAmount);

    if (nextStatus === 'rejected') {
      await ensureUserWalletExists(reqRow.userUid, tx);
      const [wallet] = await tx
        .select()
        .from(wallets)
        .where(eq(wallets.userUid, reqRow.userUid))
        .for('update');
      const nextCoins = Number(wallet?.coins ?? 0) + coinsVal;
      await tx
        .update(wallets)
        .set({ coins: nextCoins, updatedAt: now })
        .where(eq(wallets.userUid, reqRow.userUid));
      await tx.insert(walletTransactions).values({
        txId: `TX-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
        userUid: reqRow.userUid,
        type: 'withdrawal_refund',
        amount: coinsVal,
        balanceAfter: nextCoins,
        referenceType: 'withdrawal',
        referenceId: reqRow.requestId,
        idempotencyKey: `wdr-refund-${reqRow.requestId}`,
        description: `Withdrawal rejected (${reqRow.requestId}) · Coins refunded`,
        actorUid: params.adminUid,
      });
    }

    await tx.insert(notifications).values({
      userUid: reqRow.userUid,
      type: 'payment',
      title: `Withdrawal ${nextStatus.toUpperCase()}`,
      body:
        nextStatus === 'rejected'
          ? `Withdrawal ${reqRow.requestId} was rejected (${note}). ${coinsVal.toLocaleString()} coins refunded.`
          : `Withdrawal ${reqRow.requestId} (${coinsVal.toLocaleString()} coins / ₹${inrVal}) is now ${nextStatus}.`,
      metadata: { requestId: reqRow.requestId, status: nextStatus },
    });

    await tx.insert(auditLogs).values({
      actorUid: params.adminUid,
      actorRole: params.adminRole,
      action: `withdrawal_${nextStatus}`,
      targetType: 'withdrawal',
      targetId: reqRow.requestId,
      details: { targetUid: reqRow.userUid, amountCoins: coinsVal, note },
    });

    const parsed = parsePayoutDetails(updated.upiOrBankDetails);
    return {
      ...updated,
      amountCoins: Number(updated.coinsAmount),
      amountInr: Number(updated.inrAmount),
      upiOrAccount: parsed.upiOrAccount,
      ifscOrBank: parsed.ifscOrBank,
    };
  });

  invalidateUserViewCache(reviewedResult.userUid);
  return reviewedResult;
}

export async function adminToggleWalletFreeze(params: {
  actorUid: string;
  actorRole: AccountRole;
  targetIdentifier: string;
  freeze: boolean;
  reason?: string;
}) {
  const resolved = await resolveUserByUidOrPublicId(params.targetIdentifier);
  if (!resolved) throw new Error('Target user not found.');
  const now = new Date();
  const cleanReason = (params.reason || '').trim().slice(0, 200) || (params.freeze ? 'Admin security hold' : 'Wallet unfrozen');

  await db.transaction(async (tx) => {
    await ensureUserWalletExists(resolved.uid, tx);
    await tx
      .update(wallets)
      .set({ isFrozen: params.freeze, updatedAt: now })
      .where(eq(wallets.userUid, resolved.uid));

    await tx.insert(notifications).values({
      userUid: resolved.uid,
      type: 'system',
      title: params.freeze ? 'Wallet Frozen' : 'Wallet Unfrozen',
      body: params.freeze
        ? `Your coin wallet has been frozen by Admin: ${cleanReason}`
        : 'Your coin wallet has been unfrozen and normal transactions are restored.',
    });

    await tx.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      action: params.freeze ? 'freeze_wallet' : 'unfreeze_wallet',
      targetType: 'wallet',
      targetId: resolved.uid,
      details: { publicId: resolved.publicId, freeze: params.freeze, reason: cleanReason },
    });
  });

  invalidateUserViewCache(resolved.uid);
  return { uid: resolved.uid, publicId: resolved.publicId, isFrozen: params.freeze };
}

// =========================================================================
// RELATIONSHIP TAGS (Lv.1-Lv.10 PROGRESSION · Bro/Sister/Soulmate/CP Partner/Confident)
// =========================================================================
export async function getUserRelationshipTags(
  uid: string,
  opts?: { activeOnly?: boolean }
): Promise<RelationshipTagSummary[]> {
  const conds = [or(eq(relationshipTags.userAUid, uid), eq(relationshipTags.userBUid, uid))];
  if (opts?.activeOnly) conds.push(eq(relationshipTags.status, 'active'));
  else conds.push(or(eq(relationshipTags.status, 'active'), eq(relationshipTags.status, 'pending')));

  const [rows, activeCpRows] = await Promise.all([
    db
      .select()
      .from(relationshipTags)
      .where(and(...conds))
      .orderBy(desc(relationshipTags.charmScore), desc(relationshipTags.createdAt))
      .limit(40),
    db
      .select()
      .from(cpRelationships)
      .where(
        and(
          eq(cpRelationships.status, 'active'),
          or(eq(cpRelationships.userAUid, uid), eq(cpRelationships.userBUid, uid))
        )
      )
      .limit(1),
  ]);

  // Official Lover Tag derives automatically from active CP Partnership (no stale/duplicate manual lover rows)
  const nowMs = Date.now();
  const nonLoverRows = rows.filter((r) => {
    if (r.tagType === 'lover' || r.tagType === 'cp_partner') return false;
    // Never return expired relationship tags as active
    if (r.status === 'active' && r.expiresAt && new Date(r.expiresAt).getTime() <= nowMs) {
      return false;
    }
    return true;
  });
  const activeCp = activeCpRows[0];
  const cpPartnerInternalUid = activeCp
    ? activeCp.userAUid === uid
      ? activeCp.userBUid
      : activeCp.userAUid
    : null;

  const otherUids = Array.from(
    new Set([
      ...nonLoverRows.map((r) => (r.userAUid === uid ? r.userBUid : r.userAUid)),
      ...(cpPartnerInternalUid ? [cpPartnerInternalUid] : []),
    ])
  );
  if (otherUids.length === 0) return [];

  const partnerRows = await db
    .select({
      uid: users.uid,
      publicId: users.publicId,
      name: profiles.displayName,
      photoUrl: profiles.photoUrl,
    })
    .from(users)
    .leftJoin(profiles, eq(users.uid, profiles.userUid))
    .where(inArray(users.uid, otherUids));

  const map = new Map(partnerRows.map((p) => [p.uid, p]));
  const result: RelationshipTagSummary[] = [];

  if (activeCp && cpPartnerInternalUid) {
    const partner = map.get(cpPartnerInternalUid);
    const cpCharm = Number(activeCp.cpCharm ?? 0);
    result.push({
      id: `cp-lover-${activeCp.id}`,
      tagType: 'lover',
      partnerUid: partner?.publicId || cpPartnerInternalUid,
      partnerName: partner?.name || `Player ${partner?.publicId || cpPartnerInternalUid}`,
      partnerPhotoUrl: partner?.photoUrl || null,
      status: 'active',
      isIncoming: false,
      charmScore: cpCharm,
      level: computeCpLevelFromCharm(cpCharm),
      startedAt: activeCp.startedAt.toISOString(),
    });
  }

  for (const r of nonLoverRows) {
    const otherUid = r.userAUid === uid ? r.userBUid : r.userAUid;
    const p = map.get(otherUid);
    const charmScore = Number(r.charmScore ?? 0);
    result.push({
      id: r.id,
      tagType: normalizeRelationshipTagKey(r.tagType),
      partnerUid: p?.publicId || otherUid,
      partnerName: p?.name || `Player ${p?.publicId || otherUid}`,
      partnerPhotoUrl: p?.photoUrl || null,
      status: r.status,
      isIncoming: r.requestedByUid !== uid,
      charmScore,
      level: computeRelationshipTagLevel(charmScore),
      tokenItemId: r.tokenItemId || null,
      tokenCoinValue: Number(r.tokenCoinValue ?? 0) || null,
      expiresAt: r.expiresAt ? new Date(r.expiresAt).toISOString() : null,
      // Always preserve true relationship establishment date (createdAt), never reset when charm/level upgrades update updatedAt
      startedAt: r.createdAt.toISOString(),
    });
  }

  return result;
}

export async function proposeOrActivateRelationshipTag(params: {
  fromUid: string;
  toIdentifier: string;
  tagType: string;
}) {
  const rawClean = String(params.tagType || '').trim().toLowerCase();
  const normalizedInput = rawClean === 'guardian' ? 'confident' : rawClean;
  if (!ALLOWED_RELATIONSHIP_TAGS.includes(normalizedInput as RelationshipTagKey)) {
    throw new Error('Invalid relationship tag. Supported: bro, bestie, sister, soulmate, lover, guardian.');
  }
  const cleanTag = normalizeRelationshipTagKey(normalizedInput);
  if (cleanTag === 'lover') {
    throw new Error('Lover Tag is the official CP Partner tag and activates automatically when two players become CP Partners.');
  }
  const target = await resolveUserByUidOrPublicId(params.toIdentifier);
  if (!target) throw new Error('Target player not found.');
  if (target.uid === params.fromUid) throw new Error('Cannot tag yourself.');
  if (await isBlockedBetween(params.fromUid, target.uid)) {
    throw new Error('Cannot create relationship tag while a block is active.');
  }

  const [userA, userB] = [params.fromUid, target.uid].sort();
  const [existing] = await db
    .select()
    .from(relationshipTags)
    .where(
      and(
        eq(relationshipTags.userAUid, userA),
        eq(relationshipTags.userBUid, userB),
        eq(relationshipTags.tagType, cleanTag)
      )
    );

  if (existing && existing.status === 'active') {
    return { saved: existing, targetInternalUid: target.uid, targetPublicId: target.publicId };
  }

  const id = existing?.id || `TAG-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
  const now = new Date();
  const [saved] = await db
    .insert(relationshipTags)
    .values({
      id,
      userAUid: userA,
      userBUid: userB,
      requestedByUid: params.fromUid,
      tagType: cleanTag,
      status: 'pending',
      charmScore: existing?.charmScore ?? 0,
      level: existing?.level ?? 1,
    })
    .onConflictDoUpdate({
      target: relationshipTags.id,
      set: {
        requestedByUid: params.fromUid,
        status: 'pending',
        updatedAt: now,
      },
    })
    .returning();

  const tagDisplayLabel = formatRelationshipTagDisplayLabel(cleanTag).toUpperCase();
  await db.insert(notifications).values({
    userUid: target.uid,
    type: 'friend',
    title: 'Relationship Tag Invitation',
    body: `You received a ${tagDisplayLabel} relationship tag invitation!`,
    metadata: { tagId: saved.id, tagType: cleanTag },
  });

  return { saved, targetInternalUid: target.uid, targetPublicId: target.publicId };
}

export async function respondRelationshipTag(params: {
  actorUid: string;
  tagId: string;
  accept: boolean;
}) {
  const result = await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(relationshipTags)
      .where(eq(relationshipTags.id, params.tagId))
      .for('update');
    if (!row) throw new Error('Relationship tag invitation not found.');
    if (row.userAUid !== params.actorUid && row.userBUid !== params.actorUid) {
      throw new Error('You are not part of this relationship tag.');
    }
    if (row.requestedByUid === params.actorUid && params.accept) {
      throw new Error('Waiting for the invited player to accept.');
    }
    if (row.status !== 'pending' && params.accept) {
      throw new Error(`This relationship tag request is already ${row.status}.`);
    }

    const now = new Date();
    let charmAwarded = 0;

    if (params.accept) {
      // Strictly enforce single-use purchased Tag Token redemption (never allow free/tokenless activation)
      if (!row.tokenItemId) {
        throw new Error('A valid purchased Tag Token is required to activate this relationship tag.');
      }

      const [invRow] = await tx
        .select()
        .from(userInventory)
        .where(
          and(
            eq(userInventory.userUid, row.requestedByUid),
            eq(userInventory.itemId, row.tokenItemId)
          )
        )
        .for('update');
      const qty = Number(invRow?.quantity ?? 0);
      if (!invRow || invRow.category !== 'token' || qty < 1) {
        // Throw cleanly so the transaction rolls back without consuming any token
        throw new Error('The sender no longer holds an available Tag Token in their inventory.');
      }

      if (qty <= 1) {
        await tx.delete(userInventory).where(eq(userInventory.id, invRow.id));
      } else {
        await tx
          .update(userInventory)
          .set({ quantity: qty - 1 })
          .where(eq(userInventory.id, invRow.id));
      }

      const coinVal = Math.max(0, Number(row.tokenCoinValue ?? 0));
      // 1 Charm per 5 Coins
      charmAwarded = Math.floor(coinVal / 5);
      if (charmAwarded > 0) {
        const recipientUid = row.userAUid === row.requestedByUid ? row.userBUid : row.userAUid;
        const [existingCharm] = await tx
          .select({ total: sql<number>`COALESCE(SUM(${charmRecords.delta}), 0)` })
          .from(charmRecords)
          .where(eq(charmRecords.userUid, recipientUid));
        const totalAfter = Number(existingCharm?.total ?? 0) + charmAwarded;
        await tx.insert(charmRecords).values({
          userUid: recipientUid,
          delta: charmAwarded,
          totalAfter,
          source: 'tag_token_accept',
          referenceId: row.id,
        });
        const { weekly, monthly } = getCycleKeys(now);
        for (const pk of ['overall', weekly, monthly]) {
          await tx
            .insert(rankings)
            .values({ userUid: recipientUid, periodKey: pk, charmScore: charmAwarded, giftsSentScore: 0 })
            .onConflictDoUpdate({
              target: [rankings.userUid, rankings.periodKey],
              set: { charmScore: sql`${rankings.charmScore} + ${charmAwarded}`, updatedAt: now },
            });
        }
      }

      const nextCharmScore = Number(row.charmScore ?? 0) + charmAwarded;
      const nextLevel = computeRelationshipTagLevel(nextCharmScore);
      const [updated] = await tx
        .update(relationshipTags)
        .set({
          status: 'active',
          charmScore: nextCharmScore,
          level: nextLevel,
          updatedAt: now,
        })
        .where(eq(relationshipTags.id, row.id))
        .returning();

      await tx.insert(auditLogs).values({
        actorUid: params.actorUid,
        actorRole: 'normal_user',
        action: 'tag_token_redeemed',
        targetType: 'relationship_tag',
        targetId: row.id,
        details: {
          requestedByUid: row.requestedByUid,
          tokenItemId: row.tokenItemId,
          tagType: row.tagType,
          remainingTokenQty: Math.max(0, qty - 1),
          charmAwarded,
        },
      });

      return updated;
    } else {
      const [updated] = await tx
        .update(relationshipTags)
        .set({
          status: 'rejected',
          updatedAt: now,
        })
        .where(eq(relationshipTags.id, row.id))
        .returning();
      return updated;
    }
  });

  invalidateUserViewCache(result.userAUid);
  invalidateUserViewCache(result.userBUid);
  return result;
}

export async function endRelationshipTag(params: { actorUid: string; tagId: string }) {
  const [row] = await db.select().from(relationshipTags).where(eq(relationshipTags.id, params.tagId));
  if (!row) throw new Error('Relationship tag not found.');
  if (row.userAUid !== params.actorUid && row.userBUid !== params.actorUid) {
    throw new Error('Unauthorized.');
  }
  const [updated] = await db
    .update(relationshipTags)
    .set({ status: 'ended', updatedAt: new Date() })
    .where(eq(relationshipTags.id, row.id))
    .returning();
  invalidateUserViewCache(row.userAUid);
  invalidateUserViewCache(row.userBUid);
  return updated;
}

// =========================================================================
// MEDIA ASSET STORAGE (supports 3MB+ client uploads & 15MB room audio tracks)
// =========================================================================
let mediaTableEnsured = false;
async function ensureMediaAssetsTableExists(): Promise<void> {
  if (mediaTableEnsured) return;
  const check = await pool.query<{ exists: string | null }>(
    `SELECT to_regclass('public.media_assets') AS exists`
  );
  if (!check.rows[0]?.exists) {
    if (!process.env.SQL_ADMIN_USER || !process.env.SQL_ADMIN_PASSWORD) {
      throw new Error('Media storage table is awaiting schema migration.');
    }
    schemaReadyPromise = null;
    await ensureDatabaseSchemaReady();
  }
  mediaTableEnsured = true;
}

const mediaAssetCache = new Map<string, { id: string; mimeType: string; buffer: Buffer; byteSize: number }>();

export async function saveMediaAsset(params: {
  ownerUid: string;
  dataUrl: string;
}): Promise<{ id: string; url: string; mimeType: string; byteSize: number }> {
  await ensureMediaAssetsTableExists();
  const raw = String(params.dataUrl || '').trim();
  const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif)|video\/(?:mp4|webm)|audio\/(?:webm|ogg|mp4|mpeg|mp3|wav|x-wav|aac|aacp|x-m4a|m4a))(?:\s*;\s*codecs=[^;,]+)?;base64,([A-Za-z0-9+/=\s]+)$/i.exec(raw);
  if (!match) {
    throw new Error('Unsupported media format. Please upload PNG, JPEG, WEBP, GIF, MP4/WEBM, or MP3/M4A/WAV/OGG/AAC audio.');
  }
  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const base64Clean = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(base64Clean, 'base64');
  if (!buffer.length) {
    throw new Error('Uploaded file is empty.');
  }
  const maxBytes = mimeType.startsWith('video/')
    ? 10_485_760
    : mimeType.startsWith('audio/')
      ? 15_728_640
      : 4_194_304;
  if (buffer.length > maxBytes) {
    throw new Error(`Processed media exceeds server limit (${Math.round(maxBytes / (1024 * 1024))} MB).`);
  }

  const id = `m_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
  let storedPayload = base64Clean;
  let returnedUrl = `/api/media/${id}`;

  if (s3Storage.isConfigured()) {
    const folder = folderFromMimeType(mimeType);
    const ext = extFromMimeType(mimeType);
    const objectKey = `media/${folder}/${id}.${ext}`;
    const uploaded = await s3Storage.putObject({
      key: objectKey,
      body: buffer,
      contentType: mimeType,
      cacheControl: 'public, max-age=31536000, immutable',
    });
    // Store lightweight S3 pointer in PostgreSQL so large media binaries do not bloat DB storage
    storedPayload = `s3://${uploaded.key}`;
    if (uploaded.publicUrl) {
      returnedUrl = uploaded.publicUrl;
    }
  }

  await db.insert(mediaAssets).values({
    id,
    ownerUid: params.ownerUid,
    mimeType,
    dataBase64: storedPayload,
    byteSize: buffer.length,
  });

  if (buffer.length <= 750_000) {
    if (mediaAssetCache.size > 120) {
      const oldestKey = mediaAssetCache.keys().next().value;
      if (oldestKey) mediaAssetCache.delete(oldestKey);
    }
    mediaAssetCache.set(id, { id, mimeType, buffer, byteSize: buffer.length });
  }

  return {
    id,
    url: returnedUrl,
    mimeType,
    byteSize: buffer.length,
  };
}

export async function getMediaAsset(
  id: string
): Promise<{ id: string; mimeType: string; buffer: Buffer; byteSize: number } | null> {
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(id)) return null;
  const cached = mediaAssetCache.get(id);
  if (cached) return cached;
  await ensureMediaAssetsTableExists();
  const [row] = await db
    .select({
      id: mediaAssets.id,
      mimeType: mediaAssets.mimeType,
      dataBase64: mediaAssets.dataBase64,
      byteSize: mediaAssets.byteSize,
    })
    .from(mediaAssets)
    .where(eq(mediaAssets.id, id))
    .limit(1);
  if (!row) return null;

  let buffer: Buffer;
  let effectiveMime = row.mimeType;
  if (row.dataBase64.startsWith('s3://')) {
    const objectKey = row.dataBase64.slice('s3://'.length);
    const fetched = await s3Storage.getObject(objectKey);
    if (!fetched) return null;
    buffer = fetched.buffer;
    if (fetched.contentType) effectiveMime = fetched.contentType;
  } else {
    buffer = Buffer.from(row.dataBase64, 'base64');
  }

  const asset = {
    id: row.id,
    mimeType: effectiveMime,
    buffer,
    byteSize: Number(row.byteSize ?? buffer.length),
  };
  if (buffer.length <= 750_000) {
    if (mediaAssetCache.size > 120) {
      const oldestKey = mediaAssetCache.keys().next().value;
      if (oldestKey) mediaAssetCache.delete(oldestKey);
    }
    mediaAssetCache.set(id, asset);
  }
  return asset;
}

export async function deleteMomentPost(params: {
  postId: string;
  actorUid: string;
  allowModerator?: boolean;
}): Promise<{ deletedPostId: string }> {
  const postId = String(params.postId || '').trim();
  if (!postId) {
    const err = new Error('Missing postId.') as Error & { statusCode?: number };
    err.statusCode = 400;
    throw err;
  }

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(posts)
      .where(eq(posts.id, postId))
      .for('update');

    if (!existing) {
      const err = new Error('Moment post not found.') as Error & { statusCode?: number };
      err.statusCode = 404;
      throw err;
    }

    if (existing.authorUid !== params.actorUid && !params.allowModerator) {
      const err = new Error('You can only delete your own Moment posts.') as Error & {
        statusCode?: number;
      };
      err.statusCode = 403;
      throw err;
    }

    await tx.delete(likes).where(eq(likes.postId, postId));
    await tx.delete(comments).where(eq(comments.postId, postId));
    await tx.delete(platformSettings).where(eq(platformSettings.key, `moment_acl:${postId}`));
    await tx.delete(posts).where(eq(posts.id, postId));

    if (existing.mediaUrl && existing.mediaUrl.startsWith('/api/media/')) {
      const assetId = existing.mediaUrl.replace('/api/media/', '').trim();
      if (/^[A-Za-z0-9_-]{8,64}$/.test(assetId)) {
        const [stillUsed] = await tx
          .select({ id: posts.id })
          .from(posts)
          .where(eq(posts.mediaUrl, existing.mediaUrl))
          .limit(1);
        if (!stillUsed) {
          await tx
            .delete(mediaAssets)
            .where(and(eq(mediaAssets.id, assetId), eq(mediaAssets.ownerUid, existing.authorUid)))
            .catch(() => {});
          mediaAssetCache.delete(assetId);
        }
      }
    }

    return { deletedPostId: postId };
  });
}

// =========================================================================
// USER ACCOUNT LEVEL (SEPARATE FROM CHARM LEVEL & VIP LEVEL)
// =========================================================================
export const USER_LEVEL_THRESHOLDS = [
  0, 100, 300, 650, 1200, 2000, 3200, 4800, 7000, 10000,
  14000, 19000, 25000, 33000, 43000, 55000, 70000, 90000, 115000, 150000,
];

export function computeUserLevelFromXp(xp: number): number {
  let lvl = 1;
  for (let i = 0; i < USER_LEVEL_THRESHOLDS.length; i++) {
    if (xp >= USER_LEVEL_THRESHOLDS[i]) lvl = i + 1;
  }
  return Math.min(50, Math.max(1, lvl));
}

export async function awardUserXpAtomic(userUid: string, deltaXp: number) {
  const gain = Math.max(0, Math.floor(deltaXp));
  if (gain <= 0) return null;
  const [prof] = await db
    .select({ userXp: profiles.userXp, userLevel: profiles.userLevel })
    .from(profiles)
    .where(eq(profiles.userUid, userUid))
    .limit(1);
  if (!prof) return null;
  const nextXp = Math.max(0, Number(prof.userXp ?? 0)) + gain;
  const nextLevel = computeUserLevelFromXp(nextXp);
  await db
    .update(profiles)
    .set({ userXp: nextXp, userLevel: nextLevel, updatedAt: new Date() })
    .where(eq(profiles.userUid, userUid));
  invalidateUserViewCache(userUid);
  return { userXp: nextXp, userLevel: nextLevel, leveledUp: nextLevel > Number(prof.userLevel ?? 1) };
}

// =========================================================================
// TAG TOKENS (PENDING REQUEST -> ACCEPT CONSUMES TOKEN + 1 CHARM PER 5 COINS)
// =========================================================================
export async function sendTagTokenRequestAtomic(params: {
  fromUid: string;
  toIdentifier: string;
  tagType: string;
  tokenItemId: string;
}) {
  const rawClean = String(params.tagType || '').trim().toLowerCase();
  const canonicalInput = rawClean === 'guardian' ? 'confident' : rawClean;
  if (!ALLOWED_RELATIONSHIP_TAGS.includes(canonicalInput as RelationshipTagKey)) {
    throw new Error('Supported tags: bro, bestie, sister, soulmate, guardian.');
  }
  const cleanTag = normalizeRelationshipTagKey(canonicalInput);
  if (cleanTag === 'lover') {
    throw new Error('Lover Tag is reserved for active CP Partners.');
  }
  const target = await resolveUserByUidOrPublicId(params.toIdentifier);
  if (!target || target.accountStatus !== 'active') throw new Error('Target player not found or unavailable.');
  if (target.uid === params.fromUid) throw new Error('Cannot send a Tag Token to yourself.');
  if (await isBlockedBetween(params.fromUid, target.uid)) {
    throw new Error('Cannot send Tag Token while a block is active.');
  }

  const cleanTokenItemId = String(params.tokenItemId || '').trim();
  if (!cleanTokenItemId) {
    throw new Error('A purchased Tag Token is required to request a relationship tag.');
  }

  const [catalog] = await db
    .select()
    .from(shopItems)
    .where(eq(shopItems.id, cleanTokenItemId))
    .limit(1);
  if (!catalog || catalog.category !== 'token') {
    throw new Error('Invalid Tag Token item.');
  }
  const coinVal = Math.max(0, Number(catalog.priceCoins ?? 0));

  const [userA, userB] = [params.fromUid, target.uid].sort();
  const tagDisplayLabel = formatRelationshipTagDisplayLabel(cleanTag).toUpperCase();

  const saved = await db.transaction(async (tx) => {
    // Row-level lock on sender's Tag Token inventory prevents concurrent multi-redemption
    const [inv] = await tx
      .select()
      .from(userInventory)
      .where(and(eq(userInventory.userUid, params.fromUid), eq(userInventory.itemId, cleanTokenItemId)))
      .for('update');
    const ownedQty = Number(inv?.quantity ?? 0);
    if (!inv || inv.category !== 'token' || ownedQty < 1) {
      throw new Error('You must own this Tag Token in your Inventory before sending a tag request.');
    }

    // Reserve 1 owned token per outgoing pending request so 1 token cannot be spammed to multiple users
    const pendingRows = await tx
      .select({ id: relationshipTags.id })
      .from(relationshipTags)
      .where(
        and(
          eq(relationshipTags.requestedByUid, params.fromUid),
          eq(relationshipTags.tokenItemId, cleanTokenItemId),
          eq(relationshipTags.status, 'pending')
        )
      )
      .for('update');
    if (pendingRows.length >= ownedQty) {
      throw new Error(
        'All owned copies of this Tag Token are already committed to pending tag requests. Purchase another Tag Token or cancel an existing pending request.'
      );
    }

    const [existing] = await tx
      .select()
      .from(relationshipTags)
      .where(
        and(
          eq(relationshipTags.userAUid, userA),
          eq(relationshipTags.userBUid, userB),
          eq(relationshipTags.tagType, cleanTag)
        )
      )
      .for('update');

    if (existing && (existing.status === 'active' || existing.status === 'pending')) {
      throw new Error(
        existing.status === 'active'
          ? `You already have an active ${tagDisplayLabel} tag with this player.`
          : `A ${tagDisplayLabel} tag request is already pending.`
      );
    }

    const id = existing?.id || `TAG-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    const now = new Date();
    const [inserted] = await tx
      .insert(relationshipTags)
      .values({
        id,
        userAUid: userA,
        userBUid: userB,
        requestedByUid: params.fromUid,
        tagType: cleanTag,
        status: 'pending',
        tokenItemId: cleanTokenItemId,
        tokenCoinValue: coinVal,
        charmScore: existing?.charmScore ?? 0,
        level: existing?.level ?? 1,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: relationshipTags.id,
        set: {
          requestedByUid: params.fromUid,
          status: 'pending',
          tokenItemId: cleanTokenItemId,
          tokenCoinValue: coinVal,
          updatedAt: now,
        },
      })
      .returning();

    await tx.insert(notifications).values({
      userUid: target.uid,
      type: 'friend',
      title: 'Tag Token Request Received',
      body: `You received a ${tagDisplayLabel} Tag Token request (${catalog.name || cleanTokenItemId})! Accept to activate the tag & earn +${Math.floor(coinVal / 5).toLocaleString()} Charm.`,
      metadata: { tagId: inserted.id, tagType: cleanTag, tokenItemId: cleanTokenItemId },
    });

    return inserted;
  });

  return { saved, targetInternalUid: target.uid, targetPublicId: target.publicId };
}

// =========================================================================
// GUARD RANKING SYSTEM (TOP GIFT SENDERS PER USER PROFILE)
// =========================================================================
export async function getUserGuardRanking(
  targetIdentifier: string,
  limit = 50,
  viewerUid?: string,
  viewerRole?: AccountRole
) {
  const resolved = await resolveUserByUidOrPublicId(targetIdentifier);
  if (!resolved) return { totalGuardCoins: 0, guards: [], hidden: false };
  const isViewerOwnerOrAdmin =
    Boolean(viewerUid && viewerUid === resolved.uid) ||
    viewerRole === 'super_admin' ||
    viewerRole === 'admin';
  if (!isViewerOwnerOrAdmin) {
    const [[prof], targetVipEnt] = await Promise.all([
      db
        .select({ hideGuardList: profiles.hideGuardList })
        .from(profiles)
        .where(eq(profiles.userUid, resolved.uid))
        .limit(1),
      getUserVipFeatureEntitlements(resolved.uid).catch(() => null),
    ]);
    const targetIsAdmin = isAppAdminRole(resolved.role);
    if (prof?.hideGuardList && (targetIsAdmin || targetVipEnt?.entitlements.hideGuardList)) {
      return { totalGuardCoins: 0, guards: [], hidden: true };
    }
  }
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));

  const agg = await pool.query<{
    sender_uid: string;
    total_coins: string;
    gift_count: string;
  }>(
    `SELECT
       gt.sender_uid,
       COALESCE(SUM(gt.coins_spent), 0)::text AS total_coins,
       COALESCE(SUM(gt.quantity), 0)::text AS gift_count
     FROM gift_transactions gt
     WHERE gt.recipient_uid = $1
       AND gt.sender_uid <> $1
       AND NOT EXISTS (
         SELECT 1
         FROM guard_removals gr
         WHERE gr.owner_uid = $1 AND gr.guard_uid = gt.sender_uid
       )
     GROUP BY gt.sender_uid
     ORDER BY SUM(gt.coins_spent) DESC
     LIMIT $2`,
    [resolved.uid, safeLimit]
  );

  const totalRes = await pool.query<{ total: string }>(
    `SELECT COALESCE(SUM(gt.coins_spent), 0)::text AS total
     FROM gift_transactions gt
     WHERE gt.recipient_uid = $1
       AND gt.sender_uid <> $1
       AND NOT EXISTS (
         SELECT 1
         FROM guard_removals gr
         WHERE gr.owner_uid = $1 AND gr.guard_uid = gt.sender_uid
       )`,
    [resolved.uid]
  );
  const totalGuardCoins = Math.max(0, Number(totalRes.rows[0]?.total ?? 0));

  const senderUids = agg.rows.map((r) => r.sender_uid).filter(Boolean);
  if (senderUids.length === 0) {
    return { totalGuardCoins, guards: [] };
  }

  const now = new Date();
  const [uRows, pRows, vRows, cRows, validFrames] = await Promise.all([
    db
      .select({ uid: users.uid, publicId: users.publicId, role: users.role, accountStatus: users.accountStatus })
      .from(users)
      .where(inArray(users.uid, senderUids)),
    db
      .select({
        userUid: profiles.userUid,
        displayName: profiles.displayName,
        photoUrl: profiles.photoUrl,
        equippedFrameId: profiles.equippedFrameId,
      })
      .from(profiles)
      .where(inArray(profiles.userUid, senderUids)),
    db
      .select({
        userUid: vipMemberships.userUid,
        vipLevel: vipMemberships.vipLevel,
        vipStatus: vipMemberships.vipStatus,
        expiresAt: vipMemberships.expiresAt,
      })
      .from(vipMemberships)
      .where(inArray(vipMemberships.userUid, senderUids)),
    db
      .select({
        userUid: charmRecords.userUid,
        total: sql<number>`COALESCE(SUM(${charmRecords.delta}), 0)`,
      })
      .from(charmRecords)
      .where(inArray(charmRecords.userUid, senderUids))
      .groupBy(charmRecords.userUid),
    resolveValidFramesForUids(senderUids),
  ]);

  const uMap = new Map(uRows.map((u) => [u.uid, u]));
  const pMap = new Map(pRows.map((p) => [p.userUid, p]));
  const vMap = new Map(vRows.map((v) => [v.userUid, v]));
  const cMap = new Map(cRows.map((c) => [c.userUid, Number(c.total ?? 0)]));

  const guards = agg.rows
    .map((r, idx) => {
      const u = uMap.get(r.sender_uid);
      if (!u || u.accountStatus !== 'active') return null;
      const p = pMap.get(r.sender_uid);
      const v = vMap.get(r.sender_uid);
      const vipLevel =
        v?.vipStatus === 'active' && (!v.expiresAt || v.expiresAt.getTime() > now.getTime())
          ? Math.max(1, Math.min(MAX_VIP_LEVEL, Number(v.vipLevel ?? 1)))
          : 0;
      const verifiedFrame =
        p?.equippedFrameId && validFrames.has(`${r.sender_uid}:${p.equippedFrameId}`)
          ? p.equippedFrameId
          : null;
      return {
        rank: idx + 1,
        uid: u.publicId,
        publicId: u.publicId,
        name: p?.displayName || `Player ${u.publicId}`,
        photoUrl: p?.photoUrl || null,
        equippedFrameId: verifiedFrame,
        isOfficialAdmin: isSuperAdminRole(u.role),
        vipLevel,
        charmLevel: computeCharmLevelFromPoints(cMap.get(r.sender_uid) ?? 0),
        totalCoins: Math.max(0, Number(r.total_coins ?? 0)),
        giftCount: Math.max(0, Number(r.gift_count ?? 0)),
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .map((entry, idx) => ({ ...entry, rank: idx + 1 }));

  return { totalGuardCoins, guards };
}

// =========================================================================
// JOINED VOICE ROOMS TRACKING & LOOKUP
// =========================================================================
export async function recordUserJoinedRoom(userUid: string, roomId: string) {
  if (!userUid || !roomId) return;
  const now = new Date();
  await db
    .insert(userJoinedRooms)
    .values({ userUid, roomId, lastJoinedAt: now, joinCount: 1 })
    .onConflictDoUpdate({
      target: [userJoinedRooms.userUid, userJoinedRooms.roomId],
      set: {
        lastJoinedAt: now,
        joinCount: sql`${userJoinedRooms.joinCount} + 1`,
      },
    })
    .catch(() => {});
}

export async function getUserJoinedRooms(targetIdentifier: string, viewerUid?: string) {
  const resolved = await resolveUserByUidOrPublicId(targetIdentifier);
  if (!resolved) return [];
  const [prof] = await db
    .select({ showJoinedRooms: profiles.showJoinedRooms })
    .from(profiles)
    .where(eq(profiles.userUid, resolved.uid))
    .limit(1);
  if (prof?.showJoinedRooms === false && viewerUid !== resolved.uid) {
    return [];
  }

  const rows = await db
    .select({
      roomId: userJoinedRooms.roomId,
      lastJoinedAt: userJoinedRooms.lastJoinedAt,
      joinCount: userJoinedRooms.joinCount,
      title: voiceRooms.title,
      roomCode: voiceRooms.roomCode,
      dpUrl: voiceRooms.dpUrl,
      category: voiceRooms.category,
      bgUrl: voiceRooms.bgUrl,
      bgThemeId: voiceRooms.bgThemeId,
      status: voiceRooms.status,
      isOfficial: voiceRooms.isOfficial,
      isLocked: voiceRooms.isLocked,
      roomLevel: voiceRooms.roomLevel,
      roomSettings: voiceRooms.roomSettings,
    })
    .from(userJoinedRooms)
    .innerJoin(voiceRooms, eq(userJoinedRooms.roomId, voiceRooms.id))
    .where(eq(userJoinedRooms.userUid, resolved.uid))
    .orderBy(desc(userJoinedRooms.lastJoinedAt))
    .limit(30);

  return rows
    .filter((r) => {
      if (!viewerUid || viewerUid === resolved.uid) return true;
      const cfg = r.roomSettings && typeof r.roomSettings === 'object' ? (r.roomSettings as Record<string, unknown>) : {};
      const blocked = Array.isArray(cfg.blockedUids) ? cfg.blockedUids.map(String) : [];
      return !blocked.includes(viewerUid);
    })
    .map((r) => ({
      roomId: r.roomId,
      roomCode: r.roomCode || r.roomId,
      title: r.title,
      dpUrl: r.dpUrl || null,
      category: r.category || 'Popular',
      level: Number(r.roomLevel ?? 1),
      bgUrl: r.bgUrl || null,
      bgThemeId: r.bgThemeId || 'bg-velocity-royal',
      online: r.status === 'active',
      isOfficial: Boolean(r.isOfficial),
      isLocked: Boolean(r.isLocked),
      roomLevel: Number(r.roomLevel ?? 1),
      liveParticipantsCount: 0,
      lastJoinedAt: r.lastJoinedAt ? r.lastJoinedAt.toISOString() : new Date().toISOString(),
    }));
}

// =========================================================================
// BLOCKED USERS LIST & MANAGEMENT
// =========================================================================
export async function listBlockedUsers(actorUid: string) {
  const rows = await db
    .select({
      id: friends.id,
      targetUid: friends.addresseeUid,
      blockedAt: friends.updatedAt,
    })
    .from(friends)
    .where(and(eq(friends.requesterUid, actorUid), eq(friends.status, 'blocked')))
    .orderBy(desc(friends.updatedAt));

  if (rows.length === 0) return [];
  const targetUids = rows.map((r) => r.targetUid);
  const [uRows, pRows] = await Promise.all([
    db.select({ uid: users.uid, publicId: users.publicId }).from(users).where(inArray(users.uid, targetUids)),
    db.select({ userUid: profiles.userUid, displayName: profiles.displayName, photoUrl: profiles.photoUrl }).from(profiles).where(inArray(profiles.userUid, targetUids)),
  ]);
  const uMap = new Map(uRows.map((u) => [u.uid, u]));
  const pMap = new Map(pRows.map((p) => [p.userUid, p]));

  return rows.map((r) => {
    const u = uMap.get(r.targetUid);
    const p = pMap.get(r.targetUid);
    const pub = u?.publicId || r.targetUid;
    return {
      relationId: r.id,
      uid: pub,
      publicId: pub,
      name: p?.displayName || `Player ${pub}`,
      photoUrl: p?.photoUrl || null,
      blockedAt: r.blockedAt ? r.blockedAt.toISOString() : new Date().toISOString(),
    };
  });
}

// =========================================================================
// PROFILE VIDEO ANIMATIONS CRUD & USER UNLOCKS
// =========================================================================
export async function listProfileAnimations(includeInactive = false) {
  const rows = includeInactive
    ? await db.select().from(profileAnimations).orderBy(desc(profileAnimations.createdAt))
    : await db.select().from(profileAnimations).where(eq(profileAnimations.active, true)).orderBy(desc(profileAnimations.createdAt));
  return rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export async function upsertProfileAnimation(params: {
  id?: string;
  name: string;
  videoUrl: string;
  thumbnailUrl?: string | null;
  linkedGiftId?: string | null;
  durationDays?: number | null;
  category?: string;
  active?: boolean;
  actorUid: string;
}) {
  const name = String(params.name || '').trim().slice(0, 60);
  const videoUrl = String(params.videoUrl || '').trim();
  if (!name || !videoUrl || !isSafeMediaReference(videoUrl, true)) {
    throw new Error('Valid animation name and MP4/WEBM video URL are required.');
  }
  const id =
    (params.id && String(params.id).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '')) ||
    `panim-${crypto.randomBytes(4).toString('hex')}`;
  const durationDays =
    params.durationDays !== null && params.durationDays !== undefined && Number(params.durationDays) > 0
      ? Math.floor(Number(params.durationDays))
      : null;
  const now = new Date();
  const [saved] = await db
    .insert(profileAnimations)
    .values({
      id,
      name,
      videoUrl,
      thumbnailUrl: params.thumbnailUrl && isSafeMediaReference(params.thumbnailUrl, false) ? params.thumbnailUrl : null,
      linkedGiftId: params.linkedGiftId ? String(params.linkedGiftId).trim() : null,
      durationDays,
      category: String(params.category || 'premium').trim().slice(0, 32),
      active: params.active !== false,
      createdByUid: params.actorUid,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: profileAnimations.id,
      set: {
        name,
        videoUrl,
        thumbnailUrl: params.thumbnailUrl && isSafeMediaReference(params.thumbnailUrl, false) ? params.thumbnailUrl : null,
        linkedGiftId: params.linkedGiftId ? String(params.linkedGiftId).trim() : null,
        durationDays,
        category: String(params.category || 'premium').trim().slice(0, 32),
        active: params.active !== false,
        updatedAt: now,
      },
    })
    .returning();
  return saved;
}

export async function deleteProfileAnimation(id: string) {
  await db.update(profileAnimations).set({ active: false, updatedAt: new Date() }).where(eq(profileAnimations.id, id));
  await db.update(profiles).set({ equippedProfileAnimationId: null }).where(eq(profiles.equippedProfileAnimationId, id));
}

export async function listUserProfileAnimations(userUid: string) {
  const nowMs = Date.now();
  const [unlockedRows, profRows] = await Promise.all([
    db
      .select({
        id: userProfileAnimations.id,
        animationId: userProfileAnimations.animationId,
        sourceGiftId: userProfileAnimations.sourceGiftId,
        unlockedAt: userProfileAnimations.unlockedAt,
        expiresAt: userProfileAnimations.expiresAt,
        active: userProfileAnimations.active,
        name: profileAnimations.name,
        videoUrl: profileAnimations.videoUrl,
        thumbnailUrl: profileAnimations.thumbnailUrl,
        linkedGiftId: profileAnimations.linkedGiftId,
        category: profileAnimations.category,
        catalogActive: profileAnimations.active,
      })
      .from(userProfileAnimations)
      .innerJoin(profileAnimations, eq(userProfileAnimations.animationId, profileAnimations.id))
      .where(eq(userProfileAnimations.userUid, userUid))
      .orderBy(desc(userProfileAnimations.unlockedAt)),
    db
      .select({ equippedProfileAnimationId: profiles.equippedProfileAnimationId })
      .from(profiles)
      .where(eq(profiles.userUid, userUid))
      .limit(1),
  ]);

  const equippedId = profRows[0]?.equippedProfileAnimationId || null;
  return unlockedRows
    .filter((r) => r.active && r.catalogActive && (!r.expiresAt || new Date(r.expiresAt).getTime() > nowMs))
    .map((r) => ({
      animationId: r.animationId,
      name: r.name,
      videoUrl: r.videoUrl,
      thumbnailUrl: r.thumbnailUrl || null,
      linkedGiftId: r.linkedGiftId || null,
      category: r.category,
      sourceGiftId: r.sourceGiftId || null,
      unlockedAt: r.unlockedAt.toISOString(),
      expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
      equipped: equippedId === r.animationId,
    }));
}

export async function equipUserProfileAnimation(userUid: string, animationId: string | null) {
  if (animationId) {
    const [owned] = await db
      .select({
        expiresAt: userProfileAnimations.expiresAt,
        active: userProfileAnimations.active,
        catalogActive: profileAnimations.active,
      })
      .from(userProfileAnimations)
      .innerJoin(profileAnimations, eq(userProfileAnimations.animationId, profileAnimations.id))
      .where(and(eq(userProfileAnimations.userUid, userUid), eq(userProfileAnimations.animationId, animationId)))
      .limit(1);
    if (!owned || !owned.active || !owned.catalogActive) {
      throw new Error('You have not unlocked this Profile Animation yet.');
    }
    if (owned.expiresAt && new Date(owned.expiresAt).getTime() <= Date.now()) {
      throw new Error('This Profile Animation has expired.');
    }
  }
  await db
    .update(profiles)
    .set({ equippedProfileAnimationId: animationId || null, updatedAt: new Date() })
    .where(eq(profiles.userUid, userUid));
  invalidateUserViewCache(userUid);
  return getFullUserView(userUid, { bypassCache: true });
}

export async function unlockProfileAnimationForUser(params: {
  targetIdentifier: string;
  animationId: string;
  durationDays?: number | null;
}) {
  const resolved = await resolveUserByUidOrPublicId(params.targetIdentifier);
  if (!resolved) throw new Error('Target user not found.');
  const [anim] = await db.select().from(profileAnimations).where(eq(profileAnimations.id, params.animationId)).limit(1);
  if (!anim) throw new Error('Profile animation not found.');
  const days = params.durationDays ?? anim.durationDays;
  const expiresAt = days && Number(days) > 0 ? new Date(Date.now() + Number(days) * 86_400_000) : null;
  const now = new Date();
  await db
    .insert(userProfileAnimations)
    .values({
      userUid: resolved.uid,
      animationId: anim.id,
      sourceGiftId: anim.linkedGiftId || null,
      unlockedAt: now,
      expiresAt,
      active: true,
    })
    .onConflictDoUpdate({
      target: [userProfileAnimations.userUid, userProfileAnimations.animationId],
      set: { unlockedAt: now, expiresAt, active: true },
    });
  invalidateUserViewCache(resolved.uid);
  return { targetUid: resolved.uid, publicId: resolved.publicId, animation: anim, expiresAt: expiresAt?.toISOString() ?? null };
}

// =========================================================================
// EMOTES & STICKERS CATALOG CRUD
// =========================================================================
export async function listEmotesCatalog(kind?: 'emote' | 'sticker', includeInactive = false) {
  const conds = [];
  if (kind) conds.push(eq(emotesCatalog.kind, kind));
  if (!includeInactive) conds.push(eq(emotesCatalog.active, true));
  const rows =
    conds.length > 0
      ? await db.select().from(emotesCatalog).where(and(...conds)).orderBy(asc(emotesCatalog.sortOrder), desc(emotesCatalog.createdAt))
      : await db.select().from(emotesCatalog).orderBy(asc(emotesCatalog.sortOrder), desc(emotesCatalog.createdAt));
  return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
}

export async function upsertEmoteCatalogItem(params: {
  id?: string;
  kind: 'emote' | 'sticker';
  name: string;
  imageUrl: string;
  motion?: string;
  emoteNumber?: number | null;
  sortOrder?: number;
  active?: boolean;
  actorUid: string;
}) {
  const name = String(params.name || '').trim().slice(0, 48);
  const imageUrl = String(params.imageUrl || '').trim();
  if (!name || !imageUrl || !isSafeMediaReference(imageUrl, false)) {
    throw new Error('Valid name and image URL are required.');
  }
  const id =
    (params.id && String(params.id).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '')) ||
    `${params.kind}-${crypto.randomBytes(4).toString('hex')}`;
  const motion = ['bounce', 'sway', 'shake', 'pulse'].includes(String(params.motion || ''))
    ? String(params.motion)
    : 'bounce';
  const [saved] = await db
    .insert(emotesCatalog)
    .values({
      id,
      kind: params.kind === 'sticker' ? 'sticker' : 'emote',
      name,
      imageUrl,
      motion,
      emoteNumber: params.emoteNumber ? Math.max(1, Math.floor(Number(params.emoteNumber))) : null,
      sortOrder: Number.isFinite(Number(params.sortOrder)) ? Math.floor(Number(params.sortOrder)) : 100,
      active: params.active !== false,
      createdByUid: params.actorUid,
    })
    .onConflictDoUpdate({
      target: emotesCatalog.id,
      set: {
        kind: params.kind === 'sticker' ? 'sticker' : 'emote',
        name,
        imageUrl,
        motion,
        emoteNumber: params.emoteNumber ? Math.max(1, Math.floor(Number(params.emoteNumber))) : null,
        sortOrder: Number.isFinite(Number(params.sortOrder)) ? Math.floor(Number(params.sortOrder)) : 100,
        active: params.active !== false,
      },
    })
    .returning();
  return saved;
}

export async function deleteEmoteCatalogItem(id: string) {
  await db.update(emotesCatalog).set({ active: false }).where(eq(emotesCatalog.id, id));
}

export async function adminListGiftHistory(limit = 100) {
  const safeLimit = Math.max(10, Math.min(250, Math.floor(limit)));
  const rows = await db
    .select()
    .from(giftTransactions)
    .orderBy(desc(giftTransactions.createdAt))
    .limit(safeLimit);
  const uids = Array.from(
    new Set(rows.flatMap((r) => [r.senderUid, r.recipientUid]).filter(Boolean))
  );
  const uidMap = uids.length > 0 ? await mapUidsToPublicIds(uids) : ({} as Record<string, string>);
  return rows.map((r) => ({
    ...r,
    senderPublicId: uidMap[r.senderUid] || r.senderUid,
    recipientPublicId: uidMap[r.recipientUid] || r.recipientUid,
    createdAt: r.createdAt ? r.createdAt.toISOString() : new Date().toISOString(),
  }));
}

// =========================================================================
// DM REPLY ENVELOPE + MESSAGE DELETION + ROOM GIFT COUNTS + ADMIN MAINTENANCE
// =========================================================================
export interface DmReplyQuote {
  id: string;
  senderName: string;
  text: string;
}

const DM_REPLY_PREFIX_RE = /^\[\[REPLY:([A-Za-z0-9+/=_-]+)\]\]\n?/;

export function encodeDmBodyWithReply(body: string, replyTo?: DmReplyQuote | null): string {
  const cleanBody = String(body || '');
  if (!replyTo || !replyTo.id || !replyTo.text) return cleanBody;
  const safeReply: DmReplyQuote = {
    id: String(replyTo.id).slice(0, 64),
    senderName: String(replyTo.senderName || 'Player').slice(0, 48),
    text: String(replyTo.text || '').slice(0, 140),
  };
  const encoded = Buffer.from(JSON.stringify(safeReply), 'utf8').toString('base64url');
  return `[[REPLY:${encoded}]]\n${cleanBody}`;
}

export function parseDmBodyWithReply(rawBody: string): {
  text: string;
  replyTo: DmReplyQuote | null;
} {
  const str = String(rawBody || '');
  const match = DM_REPLY_PREFIX_RE.exec(str);
  if (!match) return { text: str, replyTo: null };
  try {
    const jsonStr = Buffer.from(match[1], 'base64url').toString('utf8');
    const parsed = JSON.parse(jsonStr) as Partial<DmReplyQuote>;
    const replyTo: DmReplyQuote | null =
      parsed && parsed.id && parsed.text
        ? {
            id: String(parsed.id),
            senderName: String(parsed.senderName || 'Player'),
            text: String(parsed.text),
          }
        : null;
    return {
      text: str.slice(match[0].length),
      replyTo,
    };
  } catch {
    return { text: str, replyTo: null };
  }
}

export async function deleteDmMessageAtomic(params: {
  messageId: number;
  actorUid: string;
}): Promise<{
  id: number;
  threadId: string;
  senderUid: string;
  recipientUid: string | null;
}> {
  const id = Math.floor(Number(params.messageId));
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Invalid message ID.');
  }
  const [existing] = await db
    .select()
    .from(messages)
    .where(and(eq(messages.id, id), eq(messages.scope, 'dm')))
    .limit(1);
  if (!existing) {
    throw new Error('Direct message not found.');
  }
  if (existing.senderUid === OG_BABA_UID || existing.recipientUid === OG_BABA_UID) {
    throw new Error('Official OG BABA broadcast messages cannot be deleted.');
  }
  if (existing.senderUid !== params.actorUid) {
    throw new Error('You can only delete messages that you sent.');
  }
  await db
    .update(messages)
    .set({
      kind: 'deleted',
      body: 'This message was deleted',
      imageUrl: null,
    })
    .where(eq(messages.id, id));

  return {
    id: existing.id,
    threadId: existing.threadId,
    senderUid: existing.senderUid,
    recipientUid: existing.recipientUid,
  };
}

export async function deleteRoomMessageAtomic(params: {
  roomId: string;
  messageId: number;
  actorUid: string;
  actorRole: AccountRole;
}) {
  const id = Math.floor(Number(params.messageId));
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Invalid room message ID.');
  }
  const [[room], [existing]] = await Promise.all([
    db.select().from(voiceRooms).where(eq(voiceRooms.id, params.roomId)).limit(1),
    db
      .select()
      .from(messages)
      .where(and(eq(messages.id, id), eq(messages.scope, 'room'), eq(messages.threadId, params.roomId)))
      .limit(1),
  ]);
  if (!room) throw new Error('Voice room not found.');
  if (!existing) throw new Error('Message not found in this room.');

  const isAppAdmin = isAppAdminRole(params.actorRole);
  const isOwner = room.ownerUid === params.actorUid;
  const isRoomAdmin = Array.isArray(room.adminUids) && room.adminUids.includes(params.actorUid);
  const isSender = existing.senderUid === params.actorUid;
  if (!isAppAdmin && !isOwner && !isRoomAdmin && !isSender) {
    throw new Error('Only the message sender, Room Owner, or Admin can delete room photos/messages.');
  }

  await db.delete(messages).where(eq(messages.id, id));
  return { id: existing.id, roomId: params.roomId };
}

export async function getRoomGiftPurchaseCounts(roomIdOrCode: string): Promise<Record<string, number>> {
  const raw = String(roomIdOrCode || '').trim();
  if (!raw) return {};
  const [room] = await db
    .select({ id: voiceRooms.id, roomCode: voiceRooms.roomCode })
    .from(voiceRooms)
    .where(or(eq(voiceRooms.id, raw), eq(voiceRooms.roomCode, raw)))
    .limit(1);
  const candidates = Array.from(new Set([raw, room?.id, room?.roomCode].filter((x): x is string => Boolean(x))));
  const rows = await db
    .select({
      giftId: giftTransactions.giftId,
      totalQty: sql<number>`COALESCE(SUM(${giftTransactions.quantity}), 0)`,
    })
    .from(giftTransactions)
    .where(inArray(giftTransactions.roomId, candidates))
    .groupBy(giftTransactions.giftId);

  const counts: Record<string, number> = {};
  for (const row of rows) {
    if (!row.giftId) continue;
    counts[row.giftId] = Math.max(0, Number(row.totalQty ?? 0));
  }
  return counts;
}

export async function previewAllUsersCharmReset() {
  const [charmAgg, rankAgg, topUsersRows, backupRow] = await Promise.all([
    pool.query<{ total_records: string; distinct_users: string; total_charm: string }>(
      `SELECT COUNT(*)::text AS total_records,
              COUNT(DISTINCT user_uid)::text AS distinct_users,
              COALESCE(SUM(delta), 0)::text AS total_charm
       FROM charm_records`
    ),
    pool.query<{ ranking_rows: string }>(
      `SELECT COUNT(*)::text AS ranking_rows FROM rankings WHERE charm_score <> 0`
    ),
    pool.query<{ uid: string; public_id: string; display_name: string | null; charm_total: string }>(
      `SELECT u.uid, u.public_id, p.display_name, COALESCE(SUM(cr.delta), 0)::text AS charm_total
       FROM charm_records cr
       JOIN users u ON u.uid = cr.user_uid
       LEFT JOIN profiles p ON p.user_uid = u.uid
       GROUP BY u.uid, u.public_id, p.display_name
       HAVING COALESCE(SUM(cr.delta), 0) > 0
       ORDER BY SUM(cr.delta) DESC
       LIMIT 6`
    ),
    db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, 'backup_charm_reset_latest'))
      .limit(1),
  ]);

  const stats = charmAgg.rows[0];
  return {
    charmRecordsCount: Number(stats?.total_records ?? 0),
    affectedUsersCount: Number(stats?.distinct_users ?? 0),
    totalCharmPoints: Number(stats?.total_charm ?? 0),
    affectedRankingRows: Number(rankAgg.rows[0]?.ranking_rows ?? 0),
    sampleTopUsers: topUsersRows.rows.map((r) => ({
      publicId: r.public_id,
      name: r.display_name || r.public_id,
      charmPoints: Number(r.charm_total ?? 0),
    })),
    lastBackupAt: backupRow[0]?.updatedAt ? backupRow[0].updatedAt.toISOString() : null,
    confirmationPhrase: 'RESET ALL CHARM',
  };
}

export async function executeAllUsersCharmResetAtomic(adminUid: string, adminRole: string) {
  const now = new Date();
  const result = await db.transaction(async (tx) => {
    const [existingCharmRows, existingRankingsRows] = await Promise.all([
      tx
        .select({
          userUid: charmRecords.userUid,
          totalCharm: sql<number>`COALESCE(SUM(${charmRecords.delta}), 0)`,
        })
        .from(charmRecords)
        .groupBy(charmRecords.userUid),
      tx
        .select({
          id: rankings.id,
          userUid: rankings.userUid,
          periodKey: rankings.periodKey,
          charmScore: rankings.charmScore,
          giftsSentScore: rankings.giftsSentScore,
        })
        .from(rankings)
        .where(gt(rankings.charmScore, 0)),
    ]);

    const backupPayload = {
      backedUpAt: now.toISOString(),
      backedUpByUid: adminUid,
      userCharmTotals: existingCharmRows.map((r) => ({
        userUid: r.userUid,
        totalCharm: Number(r.totalCharm ?? 0),
      })),
      rankingCharmScores: existingRankingsRows.map((r) => ({
        id: r.id,
        userUid: r.userUid,
        periodKey: r.periodKey,
        charmScore: Number(r.charmScore ?? 0),
      })),
    };

    await tx
      .insert(platformSettings)
      .values({
        key: 'backup_charm_reset_latest',
        value: backupPayload as Record<string, unknown>,
        updatedByUid: adminUid,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: {
          value: backupPayload as Record<string, unknown>,
          updatedByUid: adminUid,
          updatedAt: now,
        },
      });

    const deletedCharm = await tx.delete(charmRecords).returning({ id: charmRecords.id });
    const resetRankings = await tx
      .update(rankings)
      .set({ charmScore: 0, updatedAt: now })
      .where(gt(rankings.charmScore, 0))
      .returning({ id: rankings.id });

    await tx.insert(auditLogs).values({
      actorUid: adminUid,
      actorRole: adminRole,
      action: 'admin_charm_reset_all',
      targetType: 'system',
      targetId: 'all_users_charm',
      details: {
        deletedCharmRecords: deletedCharm.length,
        affectedUsers: existingCharmRows.length,
        resetRankingRows: resetRankings.length,
        backupKey: 'backup_charm_reset_latest',
        executedAt: now.toISOString(),
      },
    });

    return {
      deletedCharmRecords: deletedCharm.length,
      affectedUsers: existingCharmRows.length,
      resetRankingRows: resetRankings.length,
      backedUpAt: now.toISOString(),
    };
  });

  invalidateUserViewCache();
  invalidateRankingsCache();
  return result;
}

export interface AdminCharmLookupResult {
  uid: string;
  publicId: string;
  name: string;
  photoUrl: string | null;
  role: string;
  accountStatus: string;
  charmPoints: number;
  charmLevel: number;
  recentLogs: Array<{
    id: number;
    delta: number;
    totalAfter: number;
    source: string;
    referenceId: string | null;
    createdAt: string;
  }>;
}

export async function lookupUserCharmSummary(identifier: string): Promise<AdminCharmLookupResult | null> {
  const cleanId = identifier.trim();
  if (!cleanId) return null;
  const user = await resolveUserByUidOrPublicId(cleanId);
  if (!user) return null;

  const [profileRows, charmAgg, recentRows] = await Promise.all([
    db
      .select({ displayName: profiles.displayName, photoUrl: profiles.photoUrl })
      .from(profiles)
      .where(eq(profiles.userUid, user.uid))
      .limit(1),
    db
      .select({ total: sql<number>`COALESCE(SUM(${charmRecords.delta}), 0)` })
      .from(charmRecords)
      .where(eq(charmRecords.userUid, user.uid)),
    db
      .select({
        id: charmRecords.id,
        delta: charmRecords.delta,
        totalAfter: charmRecords.totalAfter,
        source: charmRecords.source,
        referenceId: charmRecords.referenceId,
        createdAt: charmRecords.createdAt,
      })
      .from(charmRecords)
      .where(eq(charmRecords.userUid, user.uid))
      .orderBy(desc(charmRecords.id))
      .limit(10),
  ]);

  const charmPoints = Math.max(0, Number(charmAgg[0]?.total ?? 0));
  return {
    uid: user.uid,
    publicId: user.publicId,
    name: profileRows[0]?.displayName || user.publicId,
    photoUrl: profileRows[0]?.photoUrl ?? null,
    role: user.role,
    accountStatus: user.accountStatus,
    charmPoints,
    charmLevel: computeCharmLevelFromPoints(charmPoints),
    recentLogs: recentRows.map((r) => ({
      id: r.id,
      delta: Number(r.delta),
      totalAfter: Number(r.totalAfter),
      source: r.source,
      referenceId: r.referenceId ?? null,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

export interface AdminCharmAdjustResult {
  uid: string;
  publicId: string;
  name: string;
  operation: 'add' | 'deduct';
  amount: number;
  delta: number;
  previousCharm: number;
  updatedCharm: number;
  previousCharmLevel: number;
  updatedCharmLevel: number;
  reason: string;
  requestId: string;
  duplicate: boolean;
  timestamp: string;
}

export async function adminAdjustUserCharmAtomic(params: {
  adminUid: string;
  adminRole: string;
  targetIdentifier: string;
  operation: 'add' | 'deduct';
  amount: number;
  reason: string;
  requestId?: string;
}): Promise<AdminCharmAdjustResult> {
  const { adminUid, adminRole, targetIdentifier, operation } = params;
  if (operation !== 'add' && operation !== 'deduct') {
    throw new Error('Operation must be "add" or "deduct".');
  }
  const amount = Number(params.amount);
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 1_000_000_000) {
    throw new Error('Enter a valid positive whole number for charm amount.');
  }
  const reason = String(params.reason || '').trim().slice(0, 300);
  if (reason.length < 3) {
    throw new Error('Please provide a clear reason (at least 3 characters).');
  }

  const resolved = await resolveUserByUidOrPublicId(targetIdentifier.trim());
  if (!resolved) {
    throw new Error(`User "${targetIdentifier}" not found.`);
  }

  const requestId =
    String(params.requestId || '').trim().slice(0, 120) ||
    `CHARM-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
  const now = new Date();
  const delta = operation === 'deduct' ? -amount : amount;

  const outcome = await db.transaction(async (tx) => {
    // Row-level lock on user to prevent concurrent deduction races / negative balances
    const [lockedUser] = await tx
      .select({
        uid: users.uid,
        publicId: users.publicId,
      })
      .from(users)
      .where(eq(users.uid, resolved.uid))
      .for('update');

    if (!lockedUser) {
      throw new Error('Target user account no longer exists.');
    }

    const [profileRow] = await tx
      .select({ displayName: profiles.displayName })
      .from(profiles)
      .where(eq(profiles.userUid, lockedUser.uid))
      .limit(1);
    const targetName = profileRow?.displayName || lockedUser.publicId;

    // Idempotency guard: prevent duplicate deductions/additions from retries or double clicks
    const [existingReq] = await tx
      .select({
        id: charmRecords.id,
        delta: charmRecords.delta,
        totalAfter: charmRecords.totalAfter,
        createdAt: charmRecords.createdAt,
      })
      .from(charmRecords)
      .where(and(eq(charmRecords.userUid, lockedUser.uid), eq(charmRecords.referenceId, requestId)))
      .limit(1);

    if (existingReq) {
      const updatedCharm = Math.max(0, Number(existingReq.totalAfter ?? 0));
      const previousCharm = Math.max(0, updatedCharm - Number(existingReq.delta ?? 0));
      return {
        uid: lockedUser.uid,
        publicId: lockedUser.publicId,
        name: targetName,
        operation,
        amount,
        delta: Number(existingReq.delta),
        previousCharm,
        updatedCharm,
        previousCharmLevel: computeCharmLevelFromPoints(previousCharm),
        updatedCharmLevel: computeCharmLevelFromPoints(updatedCharm),
        reason,
        requestId,
        duplicate: true,
        timestamp: existingReq.createdAt.toISOString(),
      };
    }

    const [agg] = await tx
      .select({ total: sql<number>`COALESCE(SUM(${charmRecords.delta}), 0)` })
      .from(charmRecords)
      .where(eq(charmRecords.userUid, lockedUser.uid));

    const previousCharm = Math.max(0, Number(agg?.total ?? 0));
    if (operation === 'deduct' && amount > previousCharm) {
      throw new Error(
        `Cannot deduct ${amount.toLocaleString()} charm. User currently has ${previousCharm.toLocaleString()} charm (balance cannot go below 0).`
      );
    }

    const updatedCharm = Math.max(0, previousCharm + delta);
    const previousCharmLevel = computeCharmLevelFromPoints(previousCharm);
    const updatedCharmLevel = computeCharmLevelFromPoints(updatedCharm);

    // 1. Append immutable ledger entry in charm_records (never touches coins, VIP, or EXP)
    await tx.insert(charmRecords).values({
      userUid: lockedUser.uid,
      delta,
      totalAfter: updatedCharm,
      source: operation === 'deduct' ? 'admin_charm_deduct' : 'admin_charm_add',
      referenceId: requestId,
    });

    // 2. Sync rankings (overall exact charm balance; weekly/monthly clamped >= 0)
    const { weekly, monthly } = getCycleKeys(now);
    await tx
      .insert(rankings)
      .values({
        userUid: lockedUser.uid,
        periodKey: 'overall',
        charmScore: updatedCharm,
        giftsSentScore: 0,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [rankings.userUid, rankings.periodKey],
        set: {
          charmScore: updatedCharm,
          updatedAt: now,
        },
      });

    for (const periodKey of [weekly, monthly]) {
      const [existingRank] = await tx
        .select({ id: rankings.id, charmScore: rankings.charmScore })
        .from(rankings)
        .where(and(eq(rankings.userUid, lockedUser.uid), eq(rankings.periodKey, periodKey)))
        .limit(1);

      if (existingRank) {
        const nextPeriodCharm = Math.max(0, Number(existingRank.charmScore ?? 0) + delta);
        await tx
          .update(rankings)
          .set({ charmScore: nextPeriodCharm, updatedAt: now })
          .where(eq(rankings.id, existingRank.id));
      } else if (delta > 0) {
        await tx.insert(rankings).values({
          userUid: lockedUser.uid,
          periodKey,
          charmScore: delta,
          giftsSentScore: 0,
          updatedAt: now,
        });
      }
    }

    // 3. Permanent audit log entry with all required fields
    await tx.insert(auditLogs).values({
      actorUid: adminUid,
      actorRole: adminRole,
      action: operation === 'deduct' ? 'admin_charm_deduct' : 'admin_charm_add',
      targetType: 'user',
      targetId: lockedUser.uid,
      details: {
        adminUid,
        adminRole,
        targetUid: lockedUser.uid,
        targetPublicId: lockedUser.publicId,
        targetName,
        operation,
        amount,
        delta,
        reason,
        previousCharm,
        updatedCharm,
        previousCharmLevel,
        updatedCharmLevel,
        requestId,
        timestamp: now.toISOString(),
      },
    });

    return {
      uid: lockedUser.uid,
      publicId: lockedUser.publicId,
      name: targetName,
      operation,
      amount,
      delta,
      previousCharm,
      updatedCharm,
      previousCharmLevel,
      updatedCharmLevel,
      reason,
      requestId,
      duplicate: false,
      timestamp: now.toISOString(),
    };
  });

  invalidateUserViewCache(outcome.uid);
  invalidateRankingsCache();
  return outcome;
}

export async function previewNonOfficialRoomsCleanup() {
  const [nonOfficialRooms, officialCountRows, backupRow] = await Promise.all([
    db
      .select({
        id: voiceRooms.id,
        roomCode: voiceRooms.roomCode,
        title: voiceRooms.title,
        ownerUid: voiceRooms.ownerUid,
        hostName: voiceRooms.hostName,
        status: voiceRooms.status,
      })
      .from(voiceRooms)
      .where(eq(voiceRooms.isOfficial, false)),
    db
      .select({ count: sql<number>`COUNT(*)` })
      .from(voiceRooms)
      .where(eq(voiceRooms.isOfficial, true)),
    db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, 'backup_non_official_rooms_latest'))
      .limit(1),
  ]);

  const ownerUids = Array.from(new Set(nonOfficialRooms.map((r) => r.ownerUid).filter(Boolean)));
  const uidMap = ownerUids.length > 0 ? await mapUidsToPublicIds(ownerUids) : ({} as Record<string, string>);

  return {
    nonOfficialRoomsCount: nonOfficialRooms.length,
    officialRoomsPreservedCount: Number(officialCountRows[0]?.count ?? 0),
    rooms: nonOfficialRooms.slice(0, 20).map((r) => ({
      id: r.id,
      roomCode: r.roomCode,
      title: r.title,
      hostName: r.hostName,
      ownerPublicId: uidMap[r.ownerUid] || r.ownerUid,
      status: r.status,
    })),
    lastBackupAt: backupRow[0]?.updatedAt ? backupRow[0].updatedAt.toISOString() : null,
    confirmationPhrase: 'DELETE NON-OFFICIAL ROOMS',
  };
}

export async function executeNonOfficialRoomsCleanupAtomic(adminUid: string, adminRole: string) {
  const now = new Date();
  return db.transaction(async (tx) => {
    const targets = await tx
      .select()
      .from(voiceRooms)
      .where(eq(voiceRooms.isOfficial, false));

    const targetIds = targets.map((r) => r.id);
    const backupPayload = {
      backedUpAt: now.toISOString(),
      backedUpByUid: adminUid,
      deletedCount: targets.length,
      rooms: targets.map((r) => ({
        id: r.id,
        roomCode: r.roomCode,
        title: r.title,
        ownerUid: r.ownerUid,
        hostName: r.hostName,
        category: r.category,
        roomLevel: r.roomLevel,
        roomXp: r.roomXp,
        status: r.status,
      })),
    };

    await tx
      .insert(platformSettings)
      .values({
        key: 'backup_non_official_rooms_latest',
        value: backupPayload as Record<string, unknown>,
        updatedByUid: adminUid,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: {
          value: backupPayload as Record<string, unknown>,
          updatedByUid: adminUid,
          updatedAt: now,
        },
      });

    let deletedParticipantsCount = 0;
    let deletedRoomsCount = 0;
    if (targetIds.length > 0) {
      const delPart = await tx
        .delete(roomParticipants)
        .where(inArray(roomParticipants.roomId, targetIds))
        .returning({ id: roomParticipants.id });
      deletedParticipantsCount = delPart.length;

      await tx
        .delete(userJoinedRooms)
        .where(inArray(userJoinedRooms.roomId, targetIds))
        .catch(() => {});

      const delRooms = await tx
        .delete(voiceRooms)
        .where(inArray(voiceRooms.id, targetIds))
        .returning({ id: voiceRooms.id });
      deletedRoomsCount = delRooms.length;
    }

    await tx.insert(auditLogs).values({
      actorUid: adminUid,
      actorRole: adminRole,
      action: 'admin_delete_non_official_rooms',
      targetType: 'voice_rooms',
      targetId: 'non_official_rooms',
      details: {
        deletedRoomsCount,
        deletedParticipantsCount,
        deletedRoomIds: targetIds,
        backupKey: 'backup_non_official_rooms_latest',
        executedAt: now.toISOString(),
      },
    });

    return {
      deletedRoomIds: targetIds,
      deletedRoomsCount,
      deletedParticipantsCount,
      backedUpAt: now.toISOString(),
    };
  });
}

// =========================================================================
// PERSONAL NICKNAMES (Per-viewer alias; never changes target displayName)
// =========================================================================
export async function getUserNicknamesMap(ownerUid: string): Promise<Record<string, string>> {
  const rows = await db
    .select({
      targetUid: userNicknames.targetUid,
      nickname: userNicknames.nickname,
    })
    .from(userNicknames)
    .where(eq(userNicknames.ownerUid, ownerUid));

  if (rows.length === 0) return {};
  const uidMap = await mapUidsToPublicIds(rows.map((r) => r.targetUid));
  const out: Record<string, string> = {};
  for (const row of rows) {
    const publicId = uidMap[row.targetUid] || row.targetUid;
    if (publicId && row.nickname) {
      out[publicId] = row.nickname;
    }
  }
  return out;
}

export async function setUserNickname(params: {
  ownerUid: string;
  targetIdentifier: string;
  nickname: string;
}) {
  const target = await resolveUserByUidOrPublicId(params.targetIdentifier);
  if (!target) {
    throw new Error('Target player not found.');
  }
  if (target.uid === params.ownerUid) {
    throw new Error('You cannot set a nickname for yourself.');
  }
  const cleanNickname = String(params.nickname || '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 32);

  if (!cleanNickname) {
    await db
      .delete(userNicknames)
      .where(and(eq(userNicknames.ownerUid, params.ownerUid), eq(userNicknames.targetUid, target.uid)));
  } else {
    const now = new Date();
    await db
      .insert(userNicknames)
      .values({
        ownerUid: params.ownerUid,
        targetUid: target.uid,
        nickname: cleanNickname,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [userNicknames.ownerUid, userNicknames.targetUid],
        set: {
          nickname: cleanNickname,
          updatedAt: now,
        },
      });
  }

  const nicknamesByUid = await getUserNicknamesMap(params.ownerUid);
  return {
    nicknamesByUid,
    targetPublicId: target.publicId,
    nickname: cleanNickname || null,
  };
}

// =========================================================================
// PERSONAL MUSIC LIBRARY (Saved in PostgreSQL; playable in Voice Rooms)
// =========================================================================
export async function listUserMusicTracks(ownerUid: string) {
  const rows = await db
    .select()
    .from(userMusicTracks)
    .where(eq(userMusicTracks.ownerUid, ownerUid))
    .orderBy(desc(userMusicTracks.createdAt))
    .limit(100);
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    artist: r.artist || null,
    audioUrl: r.audioUrl,
    durationSec: r.durationSec ?? null,
    fileSizeBytes: r.fileSizeBytes ?? null,
    mimeType: r.mimeType ?? null,
    permissionConfirmed: Boolean(r.permissionConfirmed),
    createdAt: r.createdAt ? r.createdAt.toISOString() : new Date().toISOString(),
  }));
}

export async function createUserMusicTrack(params: {
  ownerUid: string;
  title: string;
  artist?: string | null;
  audioUrl: string;
  durationSec?: number | null;
  fileSizeBytes?: number | null;
  mimeType?: string | null;
  permissionConfirmed: boolean;
}) {
  if (params.permissionConfirmed !== true) {
    throw new Error('Please confirm you have permission/rights to upload and play this audio track.');
  }
  const title = String(params.title || '').trim().slice(0, 80);
  if (!title) {
    throw new Error('Track title is required.');
  }
  const audioUrl = String(params.audioUrl || '').trim();
  if (!audioUrl || !isSafeMediaReference(audioUrl, true)) {
    throw new Error('Valid uploaded audio file or HTTPS audio URL is required.');
  }
  const artist =
    typeof params.artist === 'string' && params.artist.trim()
      ? params.artist.trim().slice(0, 60)
      : null;
  const durationSec =
    Number.isFinite(Number(params.durationSec)) && Number(params.durationSec) > 0
      ? Math.min(36_000, Math.round(Number(params.durationSec)))
      : null;
  const fileSizeBytes =
    Number.isFinite(Number(params.fileSizeBytes)) && Number(params.fileSizeBytes) > 0
      ? Math.round(Number(params.fileSizeBytes))
      : null;
  const mimeType =
    typeof params.mimeType === 'string' && params.mimeType.trim()
      ? params.mimeType.trim().slice(0, 80)
      : null;

  const id = `MUS-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
  const now = new Date();
  const [inserted] = await db
    .insert(userMusicTracks)
    .values({
      id,
      ownerUid: params.ownerUid,
      title,
      artist,
      audioUrl,
      durationSec,
      fileSizeBytes,
      mimeType,
      permissionConfirmed: true,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  return {
    id: inserted.id,
    title: inserted.title,
    artist: inserted.artist || null,
    audioUrl: inserted.audioUrl,
    durationSec: inserted.durationSec ?? null,
    fileSizeBytes: inserted.fileSizeBytes ?? null,
    mimeType: inserted.mimeType ?? null,
    permissionConfirmed: Boolean(inserted.permissionConfirmed),
    createdAt: inserted.createdAt ? inserted.createdAt.toISOString() : now.toISOString(),
  };
}

export async function deleteUserMusicTrack(params: {
  trackId: string;
  actorUid: string;
  actorRole?: string;
}) {
  const cleanId = String(params.trackId || '').trim();
  if (!cleanId) throw new Error('Track ID is required.');
  const [existing] = await db
    .select()
    .from(userMusicTracks)
    .where(eq(userMusicTracks.id, cleanId))
    .limit(1);
  if (!existing) throw new Error('Track not found.');
  if (existing.ownerUid !== params.actorUid && !isAppAdminRole(params.actorRole)) {
    throw new Error('You can only delete your own music tracks.');
  }
  await db.delete(userMusicTracks).where(eq(userMusicTracks.id, cleanId));
  return { deletedId: cleanId, audioUrl: existing.audioUrl };
}

// =========================================================================
// AUTHORIZED GUARD RELATIONSHIP STATUS & REMOVAL
// =========================================================================
export async function getGuardPairStatus(params: {
  actorUid: string;
  peerIdentifier: string;
}) {
  const peer = await resolveUserByUidOrPublicId(params.peerIdentifier);
  if (!peer || peer.uid === params.actorUid) {
    return {
      hasGuard: false,
      direction: null as 'incoming' | 'outgoing' | null,
      ownerPublicId: null as string | null,
      guardPublicId: null as string | null,
      totalCoins: 0,
    };
  }

  const [incomingRes, outgoingRes] = await Promise.all([
    pool.query<{ total: string }>(
      `SELECT COALESCE(SUM(gt.coins_spent), 0)::text AS total
       FROM gift_transactions gt
       WHERE gt.recipient_uid = $1
         AND gt.sender_uid = $2
         AND NOT EXISTS (
           SELECT 1 FROM guard_removals gr
           WHERE gr.owner_uid = $1 AND gr.guard_uid = $2
         )`,
      [params.actorUid, peer.uid]
    ),
    pool.query<{ total: string }>(
      `SELECT COALESCE(SUM(gt.coins_spent), 0)::text AS total
       FROM gift_transactions gt
       WHERE gt.recipient_uid = $1
         AND gt.sender_uid = $2
         AND NOT EXISTS (
           SELECT 1 FROM guard_removals gr
           WHERE gr.owner_uid = $1 AND gr.guard_uid = $2
         )`,
      [peer.uid, params.actorUid]
    ),
  ]);

  const incomingCoins = Math.max(0, Number(incomingRes.rows[0]?.total ?? 0));
  const outgoingCoins = Math.max(0, Number(outgoingRes.rows[0]?.total ?? 0));
  const uidMap = await mapUidsToPublicIds([params.actorUid, peer.uid]);
  const actorPublicId = uidMap[params.actorUid] || params.actorUid;

  if (incomingCoins > 0) {
    return {
      hasGuard: true,
      direction: 'incoming' as const,
      ownerPublicId: actorPublicId,
      guardPublicId: peer.publicId,
      totalCoins: incomingCoins,
    };
  }
  if (outgoingCoins > 0) {
    return {
      hasGuard: true,
      direction: 'outgoing' as const,
      ownerPublicId: peer.publicId,
      guardPublicId: actorPublicId,
      totalCoins: outgoingCoins,
    };
  }

  return {
    hasGuard: false,
    direction: null as 'incoming' | 'outgoing' | null,
    ownerPublicId: null as string | null,
    guardPublicId: null as string | null,
    totalCoins: 0,
  };
}

export async function removeGuardRelationshipAtomic(params: {
  actorUid: string;
  actorRole?: string;
  guardIdentifier: string;
  ownerIdentifier?: string;
}) {
  const guardUser = await resolveUserByUidOrPublicId(params.guardIdentifier);
  if (!guardUser) throw new Error('Guard user not found.');
  const ownerUser = params.ownerIdentifier
    ? await resolveUserByUidOrPublicId(params.ownerIdentifier)
    : await resolveUserByUidOrPublicId(params.actorUid);
  if (!ownerUser) throw new Error('Profile owner not found.');
  if (ownerUser.uid === guardUser.uid) {
    throw new Error('Invalid guard relationship.');
  }

  const isAuthorized =
    params.actorUid === ownerUser.uid ||
    params.actorUid === guardUser.uid ||
    isAppAdminRole(params.actorRole);
  if (!isAuthorized) {
    throw new Error('You are not authorized to remove this Guard relationship.');
  }

  const now = new Date();
  await db
    .insert(guardRemovals)
    .values({
      ownerUid: ownerUser.uid,
      guardUid: guardUser.uid,
      removedByUid: params.actorUid,
      createdAt: now,
    })
    .onConflictDoNothing();

  const notifyUid = params.actorUid === ownerUser.uid ? guardUser.uid : ownerUser.uid;
  await db
    .insert(notifications)
    .values({
      userUid: notifyUid,
      type: 'friend',
      title: 'Guard Relationship Updated',
      body: 'A Guard relationship was removed cleanly.',
      metadata: {
        ownerPublicId: ownerUser.publicId,
        guardPublicId: guardUser.publicId,
      },
    })
    .catch(() => {});

  invalidateUserViewCache(ownerUser.uid);
  invalidateUserViewCache(guardUser.uid);

  return {
    ownerInternalUid: ownerUser.uid,
    ownerPublicId: ownerUser.publicId,
    guardInternalUid: guardUser.uid,
    guardPublicId: guardUser.publicId,
  };
}

// =========================================================================
// RING PRICE BOUNDS & FIRST TOP-UP ₹99 OFFER (5M COINS — ONE TIME ONLY)
// =========================================================================
export const RING_MIN_PRICE_COINS = 600_000;
export const RING_MAX_PRICE_COINS = 5_000_000;
export const FIRST_TOPUP_99_BASE_COINS = 2_000_000;
export const FIRST_TOPUP_99_BONUS_COINS = 5_000_000;

export async function hasUserUsedFirstTopup(userUid: string): Promise<boolean> {
  const [wallet] = await db
    .select({ firstTopupUsedAt: wallets.firstTopupUsedAt })
    .from(wallets)
    .where(eq(wallets.userUid, userUid))
    .limit(1);
  if (wallet?.firstTopupUsedAt) return true;

  const [approvedFirstOrder] = await db
    .select({ orderId: paymentOrders.orderId })
    .from(paymentOrders)
    .where(
      and(
        eq(paymentOrders.userUid, userUid),
        eq(paymentOrders.orderType, 'coins'),
        eq(paymentOrders.packageId, 'pkg-first-5m'),
        eq(paymentOrders.status, 'approved')
      )
    )
    .limit(1);
  return Boolean(approvedFirstOrder);
}

export async function hasUserUsedFirstVip(userUid: string): Promise<boolean> {
  const [approvedFirstVipOrder] = await db
    .select({ orderId: paymentOrders.orderId })
    .from(paymentOrders)
    .where(
      and(
        eq(paymentOrders.userUid, userUid),
        eq(paymentOrders.orderType, 'vip'),
        eq(paymentOrders.packageId, 'vip-first-7d'),
        eq(paymentOrders.status, 'approved')
      )
    )
    .limit(1);
  return Boolean(approvedFirstVipOrder);
}

export async function enrichCoinPackagesForUser<
  T extends { id: string; label: string; coins: number; bonusCoins: number; priceInr: number }
>(userUid: string, pkgs: T[]) {
  const used = await hasUserUsedFirstTopup(userUid);
  const firstTopupEligible = !used;
  const visiblePkgs = firstTopupEligible
    ? pkgs
    : pkgs.filter((pkg) => pkg.id !== 'pkg-first-5m');

  return {
    firstTopupEligible,
    packages: visiblePkgs.map((pkg) => {
      const isFirstPack = pkg.id === 'pkg-first-5m';
      if (isFirstPack && firstTopupEligible) {
        return {
          ...pkg,
          baseCoins: FIRST_TOPUP_99_BASE_COINS,
          coins: FIRST_TOPUP_99_BONUS_COINS,
          bonusCoins: 0,
          label: '5 Million',
          isFirstTopupBonus: true,
          bonusTag: 'First Top Up',
        };
      }
      return {
        ...pkg,
        baseCoins: Number(pkg.coins),
        isFirstTopupBonus: false,
        bonusTag: null as string | null,
      };
    }),
  };
}

export async function enrichVipPackagesForUser<
  T extends { id: string; name: string; priceInr: number; durationDays: number }
>(userUid: string, pkgs: T[]) {
  const used = await hasUserUsedFirstVip(userUid);
  const firstVipEligible = !used;
  const visiblePkgs = firstVipEligible
    ? pkgs
    : pkgs.filter((pkg) => pkg.id !== 'vip-first-7d');
  return {
    firstVipEligible,
    packages: visiblePkgs,
  };
}

// =========================================================================
// ADVANCED VIP 1-18 LEVEL BENEFIT CONFIGURATION & BONUS COINS
// =========================================================================
export interface VipLevelConfigRecord {
  level: number;
  title: string;
  nameColor: string;
  shiningEffect: 'none' | 'gold-shimmer' | 'cyan-pulse' | 'royal-prism' | 'crimson-aura';
  frameAssetUrl: string | null;
  exclusiveGiftIds: string[];
  exclusiveGiftAssetUrl: string | null;
  chatBubbleStyle: string;
  chatBubbleUrl: string | null;
  roomChatBubbleStyle: string;
  roomChatBubbleUrl: string | null;
  privateChatBubbleStyle: string;
  privateChatBubbleUrl: string | null;
  roomEntryEffectId: string | null;
  featureUnlocks: string[];
  badgeUrl: string | null;
  entryAnimationUrl: string | null;
  profileDecorationUrl: string | null;
  bonusCoins: number;
  bonusCadence: 'once' | 'daily' | 'weekly' | 'monthly';
  validityDays: number | null;
  privileges: string[];
  enabled: boolean;
  updatedByUid: string | null;
  updatedAt: string;
}

const DEFAULT_VIP_TITLES: Record<number, { title: string; color: string; effect: VipLevelConfigRecord['shiningEffect']; bonus: number }> = {
  1: { title: 'VIP Initiate', color: '#FDE68A', effect: 'none', bonus: 50_000 },
  2: { title: 'Silver Noble', color: '#E2E8F0', effect: 'none', bonus: 80_000 },
  3: { title: 'Azure Baron', color: '#38BDF8', effect: 'cyan-pulse', bonus: 120_000 },
  4: { title: 'Emerald Viscount', color: '#34D399', effect: 'cyan-pulse', bonus: 160_000 },
  5: { title: 'Sapphire Earl', color: '#60A5FA', effect: 'cyan-pulse', bonus: 220_000 },
  6: { title: 'Amethyst Duke', color: '#C084FC', effect: 'gold-shimmer', bonus: 300_000 },
  7: { title: 'Golden Prince', color: '#FBBF24', effect: 'gold-shimmer', bonus: 400_000 },
  8: { title: 'Crimson Sovereign', color: '#FB7185', effect: 'crimson-aura', bonus: 550_000 },
  9: { title: 'Solar Archduke', color: '#F59E0B', effect: 'gold-shimmer', bonus: 750_000 },
  10: { title: 'Celestial Monarch', color: '#FDE047', effect: 'royal-prism', bonus: 1_000_000 },
  11: { title: 'Astral Emperor', color: '#22D3EE', effect: 'royal-prism', bonus: 1_350_000 },
  12: { title: 'Starlight Overlord', color: '#A78BFA', effect: 'royal-prism', bonus: 1_800_000 },
  13: { title: 'Phantom Titan', color: '#F472B6', effect: 'crimson-aura', bonus: 2_300_000 },
  14: { title: 'Eclipse Regent', color: '#38BDF8', effect: 'royal-prism', bonus: 2_900_000 },
  15: { title: 'Imperial Legend', color: '#FBBF24', effect: 'gold-shimmer', bonus: 3_600_000 },
  16: { title: 'Mythic Paragon', color: '#E879F9', effect: 'royal-prism', bonus: 4_500_000 },
  17: { title: 'Eternal Apex', color: '#F97316', effect: 'crimson-aura', bonus: 5_800_000 },
  18: { title: 'OG VELOCITY SUPREME', color: '#22D3EE', effect: 'royal-prism', bonus: 8_000_000 },
  19: { title: 'Royal Crimson Crown', color: '#E11D48', effect: 'crimson-aura', bonus: 10_500_000 },
  20: { title: 'Cosmic Obsidian Sovereign', color: '#A855F7', effect: 'royal-prism', bonus: 14_000_000 },
};

export async function ensureVipLevelConfigsSeeded(): Promise<void> {
  await ensureDatabaseSchemaReady();
  const existing = await db.select({ level: vipLevelConfigs.level }).from(vipLevelConfigs);
  if (existing.length >= 20) return;
  const existingSet = new Set(existing.map((r) => r.level));
  for (let lvl = 1; lvl <= 20; lvl++) {
    if (existingSet.has(lvl)) continue;
    const def = DEFAULT_VIP_TITLES[lvl] || {
      title: `VIP ${lvl}`,
      color: '#FDE68A',
      effect: 'gold-shimmer' as const,
      bonus: lvl * 50_000,
    };
    const privileges = [
      `VIP ${lvl} Exclusive Badge & Name Color`,
      ...(lvl >= 3 ? ['Priority Voice Room Entry Aura'] : []),
      ...(lvl >= 6 ? ['Exclusive VIP Room & Private Chat Bubble Access'] : []),
      ...(lvl >= 7 ? ['Server-Wide VIP Upgrade Broadcast Notification'] : []),
      ...(lvl >= 10 ? ['High-Tier Profile Decoration & Shimmer Name'] : []),
      ...(lvl >= 15 ? [`Supreme VIP 15–20 Royal Entrance Banner`] : []),
    ];
    const bubbleStyle = lvl >= 12 ? 'royal-gold' : lvl >= 6 ? 'cyber-neon' : 'default';
    await db
      .insert(vipLevelConfigs)
      .values({
        level: lvl,
        title: def.title,
        nameColor: def.color,
        shiningEffect: def.effect,
        chatBubbleStyle: bubbleStyle,
        roomChatBubbleStyle: bubbleStyle,
        privateChatBubbleStyle: bubbleStyle,
        bonusCoins: def.bonus,
        bonusCadence: 'once',
        validityDays: 30,
        privileges,
        enabled: true,
      })
      .onConflictDoNothing();
  }
}

export async function listVipLevelConfigs(includeDisabled = false): Promise<VipLevelConfigRecord[]> {
  await ensureVipLevelConfigsSeeded();
  const rows = await db.select().from(vipLevelConfigs).orderBy(asc(vipLevelConfigs.level));
  return rows
    .filter((r) => includeDisabled || r.enabled)
    .map((r) => ({
      level: r.level,
      title: r.title,
      nameColor: r.nameColor,
      shiningEffect: (['none', 'gold-shimmer', 'cyan-pulse', 'royal-prism', 'crimson-aura'].includes(
        r.shiningEffect
      )
        ? r.shiningEffect
        : 'none') as VipLevelConfigRecord['shiningEffect'],
      frameAssetUrl: r.frameAssetUrl ?? null,
      exclusiveGiftIds: Array.isArray(r.exclusiveGiftIds) ? r.exclusiveGiftIds : [],
      exclusiveGiftAssetUrl: r.exclusiveGiftAssetUrl ?? null,
      chatBubbleStyle: r.chatBubbleStyle || 'default',
      chatBubbleUrl: r.chatBubbleUrl ?? null,
      roomChatBubbleStyle: r.roomChatBubbleStyle || r.chatBubbleStyle || 'default',
      roomChatBubbleUrl: r.roomChatBubbleUrl ?? r.chatBubbleUrl ?? null,
      privateChatBubbleStyle: r.privateChatBubbleStyle || r.chatBubbleStyle || 'default',
      privateChatBubbleUrl: r.privateChatBubbleUrl ?? r.chatBubbleUrl ?? null,
      roomEntryEffectId: r.roomEntryEffectId ?? null,
      featureUnlocks: Array.isArray(r.featureUnlocks)
        ? r.featureUnlocks.map(String)
        : r.featureUnlocks && typeof r.featureUnlocks === 'object'
          ? Object.entries(r.featureUnlocks as Record<string, boolean>)
              .filter(([, v]) => Boolean(v))
              .map(([k]) => k)
          : [],
      badgeUrl: r.badgeUrl ?? null,
      entryAnimationUrl: r.entryAnimationUrl ?? null,
      profileDecorationUrl: r.profileDecorationUrl ?? null,
      bonusCoins: Number(r.bonusCoins ?? 0),
      bonusCadence: (['once', 'daily', 'weekly', 'monthly'].includes(r.bonusCadence)
        ? r.bonusCadence
        : 'once') as VipLevelConfigRecord['bonusCadence'],
      validityDays: r.validityDays ?? null,
      privileges: Array.isArray(r.privileges) ? r.privileges : [],
      enabled: Boolean(r.enabled),
      updatedByUid: r.updatedByUid ?? null,
      updatedAt: r.updatedAt ? r.updatedAt.toISOString() : new Date().toISOString(),
    }));
}

export async function upsertVipLevelConfig(params: {
  actorUid: string;
  actorRole: AccountRole;
  level: number;
  data: Partial<Omit<VipLevelConfigRecord, 'level' | 'updatedByUid' | 'updatedAt'>>;
}): Promise<VipLevelConfigRecord> {
  await ensureVipLevelConfigsSeeded();
  const level = Math.floor(Number(params.level));
  if (!Number.isInteger(level) || level < 1 || level > 20) {
    throw new Error('VIP level must be an integer between 1 and 20.');
  }
  const [existing] = await db.select().from(vipLevelConfigs).where(eq(vipLevelConfigs.level, level));
  const checkMedia = (val: string | null | undefined, label: string): string | null => {
    if (val === undefined) return null;
    if (val === null || val === '') return null;
    const clean = String(val).trim();
    if (!isSafeMediaReference(clean) || clean.length > 2_000_000) {
      throw new Error(`${label} must be a valid uploaded media URL or HTTPS image/animation URL.`);
    }
    return clean;
  };

  const title =
    params.data.title !== undefined
      ? String(params.data.title).trim().slice(0, 48)
      : existing?.title || `VIP ${level}`;
  const nameColor =
    params.data.nameColor !== undefined
      ? String(params.data.nameColor).trim().slice(0, 32) || '#FDE68A'
      : existing?.nameColor || '#FDE68A';
  const allowedEffects = new Set(['none', 'gold-shimmer', 'cyan-pulse', 'royal-prism', 'crimson-aura']);
  const shiningEffect =
    params.data.shiningEffect && allowedEffects.has(params.data.shiningEffect)
      ? params.data.shiningEffect
      : existing?.shiningEffect || 'none';
  const bonusCadence =
    params.data.bonusCadence && ['once', 'daily', 'weekly', 'monthly'].includes(params.data.bonusCadence)
      ? params.data.bonusCadence
      : existing?.bonusCadence || 'once';
  const bonusCoins =
    params.data.bonusCoins !== undefined
      ? Math.max(0, Math.min(100_000_000, Math.floor(Number(params.data.bonusCoins) || 0)))
      : Number(existing?.bonusCoins ?? 0);
  const validityDays =
    params.data.validityDays !== undefined
      ? params.data.validityDays === null || Number(params.data.validityDays) <= 0
        ? null
        : Math.min(3650, Math.floor(Number(params.data.validityDays)))
      : existing?.validityDays ?? 30;
  const privileges =
    params.data.privileges !== undefined
      ? params.data.privileges.map((s) => String(s).trim().slice(0, 120)).filter(Boolean).slice(0, 20)
      : Array.isArray(existing?.privileges)
        ? existing.privileges
        : [];
  const exclusiveGiftIds =
    params.data.exclusiveGiftIds !== undefined
      ? params.data.exclusiveGiftIds.map((s) => String(s).trim()).filter(Boolean).slice(0, 30)
      : Array.isArray(existing?.exclusiveGiftIds)
        ? existing.exclusiveGiftIds
        : [];
  const normalizeFeatureUnlocksMap = (raw: unknown): Record<string, boolean> => {
    if (Array.isArray(raw)) {
      const map: Record<string, boolean> = {};
      for (const s of raw.slice(0, 20)) {
        const k = String(s || '').trim();
        if (k) map[k] = true;
      }
      return map;
    }
    if (raw && typeof raw === 'object') {
      const map: Record<string, boolean> = {};
      for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
        if (k) map[k] = Boolean(v);
      }
      return map;
    }
    return {};
  };
  const featureUnlocks: Record<string, boolean> =
    params.data.featureUnlocks !== undefined
      ? normalizeFeatureUnlocksMap(params.data.featureUnlocks)
      : normalizeFeatureUnlocksMap(existing?.featureUnlocks);
  const enabled = params.data.enabled !== undefined ? Boolean(params.data.enabled) : existing?.enabled ?? true;

  const frameAssetUrl =
    params.data.frameAssetUrl !== undefined
      ? checkMedia(params.data.frameAssetUrl, 'Frame asset')
      : existing?.frameAssetUrl ?? null;
  const exclusiveGiftAssetUrl =
    params.data.exclusiveGiftAssetUrl !== undefined
      ? checkMedia(params.data.exclusiveGiftAssetUrl, 'Exclusive gift asset')
      : existing?.exclusiveGiftAssetUrl ?? null;
  const chatBubbleStyle =
    params.data.chatBubbleStyle !== undefined
      ? String(params.data.chatBubbleStyle).trim().slice(0, 48) || 'default'
      : existing?.chatBubbleStyle || 'default';
  const chatBubbleUrl =
    params.data.chatBubbleUrl !== undefined
      ? checkMedia(params.data.chatBubbleUrl, 'Chat bubble asset')
      : existing?.chatBubbleUrl ?? null;
  const roomChatBubbleStyle =
    params.data.roomChatBubbleStyle !== undefined
      ? String(params.data.roomChatBubbleStyle).trim().slice(0, 48) || 'default'
      : existing?.roomChatBubbleStyle || chatBubbleStyle;
  const roomChatBubbleUrl =
    params.data.roomChatBubbleUrl !== undefined
      ? checkMedia(params.data.roomChatBubbleUrl, 'Room chat bubble asset')
      : existing?.roomChatBubbleUrl ?? null;
  const privateChatBubbleStyle =
    params.data.privateChatBubbleStyle !== undefined
      ? String(params.data.privateChatBubbleStyle).trim().slice(0, 48) || 'default'
      : existing?.privateChatBubbleStyle || chatBubbleStyle;
  const privateChatBubbleUrl =
    params.data.privateChatBubbleUrl !== undefined
      ? checkMedia(params.data.privateChatBubbleUrl, 'Private chat bubble asset')
      : existing?.privateChatBubbleUrl ?? null;
  const roomEntryEffectId =
    params.data.roomEntryEffectId !== undefined
      ? params.data.roomEntryEffectId
        ? String(params.data.roomEntryEffectId).trim().slice(0, 80)
        : null
      : existing?.roomEntryEffectId ?? null;
  const badgeUrl =
    params.data.badgeUrl !== undefined
      ? checkMedia(params.data.badgeUrl, 'Badge asset')
      : existing?.badgeUrl ?? null;
  const entryAnimationUrl =
    params.data.entryAnimationUrl !== undefined
      ? checkMedia(params.data.entryAnimationUrl, 'Entry animation asset')
      : existing?.entryAnimationUrl ?? null;
  const profileDecorationUrl =
    params.data.profileDecorationUrl !== undefined
      ? checkMedia(params.data.profileDecorationUrl, 'Profile decoration asset')
      : existing?.profileDecorationUrl ?? null;

  const now = new Date();
  const [saved] = await db
    .insert(vipLevelConfigs)
    .values({
      level,
      title,
      nameColor,
      shiningEffect,
      frameAssetUrl,
      exclusiveGiftIds,
      exclusiveGiftAssetUrl,
      chatBubbleStyle,
      chatBubbleUrl,
      roomChatBubbleStyle,
      roomChatBubbleUrl,
      privateChatBubbleStyle,
      privateChatBubbleUrl,
      roomEntryEffectId,
      featureUnlocks,
      badgeUrl,
      entryAnimationUrl,
      profileDecorationUrl,
      bonusCoins,
      bonusCadence,
      validityDays,
      privileges,
      enabled,
      updatedByUid: params.actorUid,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: vipLevelConfigs.level,
      set: {
        title,
        nameColor,
        shiningEffect,
        frameAssetUrl,
        exclusiveGiftIds,
        exclusiveGiftAssetUrl,
        chatBubbleStyle,
        chatBubbleUrl,
        roomChatBubbleStyle,
        roomChatBubbleUrl,
        privateChatBubbleStyle,
        privateChatBubbleUrl,
        roomEntryEffectId,
        featureUnlocks,
        badgeUrl,
        entryAnimationUrl,
        profileDecorationUrl,
        bonusCoins,
        bonusCadence,
        validityDays,
        privileges,
        enabled,
        updatedByUid: params.actorUid,
        updatedAt: now,
      },
    })
    .returning();

  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    action: 'vip_level_config_updated',
    targetType: 'vip_level',
    targetId: String(level),
    details: { level, title, bonusCoins, bonusCadence, enabled },
  });

  return {
    level: saved.level,
    title: saved.title,
    nameColor: saved.nameColor,
    shiningEffect: saved.shiningEffect as VipLevelConfigRecord['shiningEffect'],
    frameAssetUrl: saved.frameAssetUrl ?? null,
    exclusiveGiftIds: Array.isArray(saved.exclusiveGiftIds) ? saved.exclusiveGiftIds : [],
    exclusiveGiftAssetUrl: saved.exclusiveGiftAssetUrl ?? null,
    chatBubbleStyle: saved.chatBubbleStyle,
    chatBubbleUrl: saved.chatBubbleUrl ?? null,
    roomChatBubbleStyle: saved.roomChatBubbleStyle || saved.chatBubbleStyle || 'default',
    roomChatBubbleUrl: saved.roomChatBubbleUrl ?? null,
    privateChatBubbleStyle: saved.privateChatBubbleStyle || saved.chatBubbleStyle || 'default',
    privateChatBubbleUrl: saved.privateChatBubbleUrl ?? null,
    roomEntryEffectId: saved.roomEntryEffectId ?? null,
    featureUnlocks: Array.isArray(saved.featureUnlocks) ? saved.featureUnlocks : [],
    badgeUrl: saved.badgeUrl ?? null,
    entryAnimationUrl: saved.entryAnimationUrl ?? null,
    profileDecorationUrl: saved.profileDecorationUrl ?? null,
    bonusCoins: Number(saved.bonusCoins ?? 0),
    bonusCadence: saved.bonusCadence as VipLevelConfigRecord['bonusCadence'],
    validityDays: saved.validityDays ?? null,
    privileges: Array.isArray(saved.privileges) ? saved.privileges : [],
    enabled: Boolean(saved.enabled),
    updatedByUid: saved.updatedByUid ?? null,
    updatedAt: saved.updatedAt ? saved.updatedAt.toISOString() : now.toISOString(),
  };
}

function buildVipBonusClaimKey(level: number, cadence: string): string {
  const keys = getCycleKeys();
  if (cadence === 'daily') return `vip:${level}:daily:${keys.daily}`;
  if (cadence === 'weekly') return `vip:${level}:weekly:${keys.weekly}`;
  if (cadence === 'monthly') return `vip:${level}:monthly:${keys.monthly}`;
  return `vip:${level}:once`;
}

export async function getUserVipBonusClaimKeys(userUid: string): Promise<string[]> {
  await ensureDatabaseSchemaReady();
  const rows = await db
    .select({ claimKey: vipBonusClaims.claimKey })
    .from(vipBonusClaims)
    .where(eq(vipBonusClaims.userUid, userUid));
  return rows.map((r) => r.claimKey);
}

export async function claimVipLevelBonusAtomic(userUid: string, levelInput: number) {
  await ensureVipLevelConfigsSeeded();
  const level = Math.floor(Number(levelInput));
  if (!Number.isInteger(level) || level < 1 || level > 20) {
    throw new Error('Invalid VIP level.');
  }

  return db.transaction(async (tx) => {
    const [vip] = await tx
      .select()
      .from(vipMemberships)
      .where(eq(vipMemberships.userUid, userUid))
      .for('update');
    const isActiveVip =
      vip?.vipStatus === 'active' &&
      (!vip.expiresAt || new Date(vip.expiresAt).getTime() > Date.now());
    const userVipLevel = isActiveVip ? Number(vip?.vipLevel ?? 0) : 0;
    if (!isActiveVip || userVipLevel < level) {
      throw new Error(`Active VIP ${level} or higher is required to claim this bonus.`);
    }

    const [cfg] = await tx
      .select()
      .from(vipLevelConfigs)
      .where(eq(vipLevelConfigs.level, level));
    if (!cfg || !cfg.enabled) {
      throw new Error(`VIP ${level} benefit configuration is currently disabled.`);
    }
    const bonusCoins = Math.max(0, Number(cfg.bonusCoins ?? 0));
    if (bonusCoins <= 0) {
      throw new Error(`No bonus coins configured for VIP ${level}.`);
    }

    const claimKey = buildVipBonusClaimKey(level, cfg.bonusCadence || 'once');
    const [existingClaim] = await tx
      .select({ id: vipBonusClaims.id })
      .from(vipBonusClaims)
      .where(and(eq(vipBonusClaims.userUid, userUid), eq(vipBonusClaims.claimKey, claimKey)))
      .limit(1);
    if (existingClaim) {
      throw new Error('VIP bonus coins for this tier/period have already been claimed.');
    }

    await tx.insert(vipBonusClaims).values({
      userUid,
      vipLevel: level,
      claimKey,
      coinsAwarded: bonusCoins,
    });

    await ensureUserWalletExists(userUid, tx);
    const [wallet] = await tx
      .select()
      .from(wallets)
      .where(eq(wallets.userUid, userUid))
      .for('update');
    const nextCoins = Number(wallet?.coins ?? 0) + bonusCoins;
    await tx
      .update(wallets)
      .set({ coins: nextCoins, updatedAt: new Date() })
      .where(eq(wallets.userUid, userUid));

    await tx.insert(walletTransactions).values({
      txId: `TX-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
      userUid,
      type: 'vip_bonus',
      amount: bonusCoins,
      balanceAfter: nextCoins,
      referenceType: 'vip_level_bonus',
      referenceId: claimKey,
      idempotencyKey: `vip-bonus-${userUid}-${claimKey}`,
      description: `VIP ${level} (${cfg.title || `VIP ${level}`}) Bonus Coins`,
    });

    return {
      level,
      claimKey,
      bonusCoins,
      coins: nextCoins,
    };
  });
}

// =========================================================================
// VOICE ROOM SHARED USER-UPLOADED MUSIC (FAVORITE | SHARED | RECENT)
// =========================================================================
export interface SharedUserMusicTrackView {
  id: string;
  title: string;
  artist: string | null;
  audioUrl: string;
  durationSec: number | null;
  fileSizeBytes: number | null;
  mimeType: string | null;
  uploadedByName: string;
  uploadedByPublicId: string;
  isOwnTrack: boolean;
  isFavorite: boolean;
  lastPlayedAt: string | null;
  createdAt: string;
}

export async function listSharedUserMusicTracks(params: {
  viewerUid: string;
  query?: string;
  tab?: 'shared' | 'favorite' | 'recent';
}): Promise<SharedUserMusicTrackView[]> {
  await ensureDatabaseSchemaReady();
  const q = String(params.query || '').trim();
  const [tracksRows, favRows, recentRows] = await Promise.all([
    db
      .select({
        id: userMusicTracks.id,
        ownerUid: userMusicTracks.ownerUid,
        title: userMusicTracks.title,
        artist: userMusicTracks.artist,
        audioUrl: userMusicTracks.audioUrl,
        durationSec: userMusicTracks.durationSec,
        fileSizeBytes: userMusicTracks.fileSizeBytes,
        mimeType: userMusicTracks.mimeType,
        createdAt: userMusicTracks.createdAt,
        uploaderName: profiles.displayName,
        uploaderPublicId: users.publicId,
      })
      .from(userMusicTracks)
      .innerJoin(users, eq(userMusicTracks.ownerUid, users.uid))
      .innerJoin(profiles, eq(userMusicTracks.ownerUid, profiles.userUid))
      .where(
        and(
          eq(users.accountStatus, 'active'),
          q
            ? or(
                ilike(userMusicTracks.title, `%${q}%`),
                ilike(userMusicTracks.artist, `%${q}%`),
                ilike(profiles.displayName, `%${q}%`)
              )
            : sql`true`
        )
      )
      .orderBy(desc(userMusicTracks.createdAt))
      .limit(150),
    db
      .select({ trackId: userMusicFavorites.trackId })
      .from(userMusicFavorites)
      .where(eq(userMusicFavorites.userUid, params.viewerUid)),
    db
      .select({ trackId: userMusicRecents.trackId, playedAt: userMusicRecents.playedAt })
      .from(userMusicRecents)
      .where(eq(userMusicRecents.userUid, params.viewerUid))
      .orderBy(desc(userMusicRecents.playedAt))
      .limit(80),
  ]);

  const favSet = new Set(favRows.map((f) => f.trackId));
  const recentMap = new Map(recentRows.map((r) => [r.trackId, r.playedAt]));

  let mapped: SharedUserMusicTrackView[] = tracksRows.map((r) => ({
    id: r.id,
    title: r.title,
    artist: r.artist || null,
    audioUrl: r.audioUrl,
    durationSec: r.durationSec ?? null,
    fileSizeBytes: r.fileSizeBytes ?? null,
    mimeType: r.mimeType ?? null,
    uploadedByName: r.uploaderName || 'OG User',
    uploadedByPublicId: r.uploaderPublicId,
    isOwnTrack: r.ownerUid === params.viewerUid,
    isFavorite: favSet.has(r.id),
    lastPlayedAt: recentMap.get(r.id)?.toISOString() ?? null,
    createdAt: r.createdAt ? r.createdAt.toISOString() : new Date().toISOString(),
  }));

  if (params.tab === 'favorite') {
    mapped = mapped.filter((m) => m.isFavorite);
  } else if (params.tab === 'recent') {
    mapped = mapped
      .filter((m) => Boolean(m.lastPlayedAt))
      .sort(
        (a, b) =>
          new Date(b.lastPlayedAt || 0).getTime() - new Date(a.lastPlayedAt || 0).getTime()
      );
  }
  return mapped;
}

export async function toggleUserMusicFavorite(userUid: string, trackId: string): Promise<{ isFavorite: boolean }> {
  await ensureDatabaseSchemaReady();
  const cleanId = String(trackId || '').trim();
  const [exists] = await db
    .select({ id: userMusicTracks.id })
    .from(userMusicTracks)
    .where(eq(userMusicTracks.id, cleanId))
    .limit(1);
  if (!exists) throw new Error('Track not found.');

  const [existingFav] = await db
    .select({ id: userMusicFavorites.id })
    .from(userMusicFavorites)
    .where(and(eq(userMusicFavorites.userUid, userUid), eq(userMusicFavorites.trackId, cleanId)))
    .limit(1);
  if (existingFav) {
    await db
      .delete(userMusicFavorites)
      .where(and(eq(userMusicFavorites.userUid, userUid), eq(userMusicFavorites.trackId, cleanId)));
    return { isFavorite: false };
  }
  await db
    .insert(userMusicFavorites)
    .values({ userUid, trackId: cleanId })
    .onConflictDoNothing();
  return { isFavorite: true };
}

export async function recordUserMusicRecent(userUid: string, trackId: string): Promise<void> {
  await ensureDatabaseSchemaReady();
  const cleanId = String(trackId || '').trim();
  if (!cleanId) return;
  const [exists] = await db
    .select({ id: userMusicTracks.id })
    .from(userMusicTracks)
    .where(eq(userMusicTracks.id, cleanId))
    .limit(1);
  if (!exists) return;
  const now = new Date();
  await db
    .insert(userMusicRecents)
    .values({ userUid, trackId: cleanId, playedAt: now })
    .onConflictDoUpdate({
      target: [userMusicRecents.userUid, userMusicRecents.trackId],
      set: { playedAt: now },
    });
}

// =========================================================================
// SUPER ADMIN SAFE USER PROGRESSION & INVENTORY RESET (DRY-RUN + BACKUP + EXPLICIT APPROVAL)
// =========================================================================

export interface ProgressionResetDryRunReport {
  approvalToken: string;
  expiresAt: string;
  backupPath: string;
  backupSizeBytes: number;
  generatedAt: string;
  executed: false;
  totals: {
    totalRegisteredUsers: number;
    preservedStaffAdminAccounts: number;
    affectedRegularUsers: number;
    totalRegularCoins: number;
    estimatedPaidCoinsAcrossRegularUsers: number;
    estimatedFreeCoinsAcrossRegularUsers: number;
    totalRegularCharmPoints: number;
    totalRegularInventoryRows: number;
    totalRegularProfileAnimations: number;
    totalRegularRoomsToReset: number;
    totalApprovedPaymentOrdersPreserved: number;
    totalPermanentMembershipsPreserved: number;
  };
  usersWithPaidEntitlements: Array<{
    publicId: string;
    name: string;
    currentCoins: number;
    approvedPaidOrdersCount: number;
    totalPaidInr: number;
    totalPurchasedCoins: number;
    charmPoints: number;
    inventoryItemsCount: number;
  }>;
  affectedRegularUsersSample: Array<{
    publicId: string;
    name: string;
    coins: number;
    charmPoints: number;
    inventoryCount: number;
    hasPaidOrders: boolean;
  }>;
  preservedGuarantees: string[];
}

const pendingResetApprovals = new Map<
  string,
  {
    token: string;
    actorUid: string;
    backupPath: string;
    expiresAtMs: number;
    affectedUserUids: string[];
    paidCoinsByUid: Record<string, number>;
  }
>();

export async function createProgressionResetDryRunAndBackup(
  actorUid: string
): Promise<ProgressionResetDryRunReport> {
  await ensureDatabaseSchemaReady();
  const [actor] = await db.select().from(users).where(eq(users.uid, actorUid)).limit(1);
  if (!actor || actor.role !== 'super_admin') {
    throw new Error('Only Super Admin can generate a progression reset dry-run and backup.');
  }

  const [
    allUsers,
    allProfiles,
    allWallets,
    allCharm,
    allInventory,
    allUserProfileAnims,
    allRooms,
    allPayments,
    allJoinedRooms,
    allTaskProg,
    allRankings,
  ] = await Promise.all([
    db.select().from(users),
    db.select().from(profiles),
    db.select().from(wallets),
    db.select().from(charmRecords),
    db.select().from(userInventory),
    db.select().from(userProfileAnimations),
    db.select().from(voiceRooms),
    db.select().from(paymentOrders),
    db.select().from(userJoinedRooms),
    db.select().from(taskProgress),
    db.select().from(rankings),
  ]);

  // Step 1: Write complete full database backup BEFORE anything else
  const backupDir = '/tmp/og_velocity_db_backups';
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(backupDir, `pre_reset_backup_${stamp}.json`);
  const backupPayload = {
    createdAt: new Date().toISOString(),
    createdBySuperAdminUid: actorUid,
    counts: {
      users: allUsers.length,
      profiles: allProfiles.length,
      wallets: allWallets.length,
      charmRecords: allCharm.length,
      userInventory: allInventory.length,
      userProfileAnimations: allUserProfileAnims.length,
      voiceRooms: allRooms.length,
      paymentOrders: allPayments.length,
      userJoinedRooms: allJoinedRooms.length,
      taskProgress: allTaskProg.length,
      rankings: allRankings.length,
    },
    tables: {
      users: allUsers,
      profiles: allProfiles,
      wallets: allWallets,
      charmRecords: allCharm,
      userInventory: allInventory,
      userProfileAnimations: allUserProfileAnims,
      voiceRooms: allRooms,
      paymentOrders: allPayments,
      userJoinedRooms: allJoinedRooms,
      taskProgress: allTaskProg,
      rankings: allRankings,
    },
  };
  fs.writeFileSync(backupPath, JSON.stringify(backupPayload, null, 2), 'utf8');
  const backupSizeBytes = fs.statSync(backupPath).size;

  const profileByUid = new Map(allProfiles.map((p) => [p.userUid, p]));
  const walletByUid = new Map(allWallets.map((w) => [w.userUid, w]));
  const charmByUid = new Map<string, number>();
  for (const row of allCharm) {
    charmByUid.set(row.userUid, (charmByUid.get(row.userUid) || 0) + Number(row.delta || 0));
  }

  const invCountByUid = new Map<string, number>();
  for (const row of allInventory) {
    invCountByUid.set(row.userUid, (invCountByUid.get(row.userUid) || 0) + 1);
  }
  const animCountByUid = new Map<string, number>();
  for (const row of allUserProfileAnims) {
    animCountByUid.set(row.userUid, (animCountByUid.get(row.userUid) || 0) + 1);
  }

  const paidOrdersByUid = new Map<
    string,
    { count: number; totalInr: number; totalPurchasedCoins: number }
  >();
  let totalApprovedPaymentOrdersPreserved = 0;
  for (const ord of allPayments) {
    if (ord.status === 'approved') {
      totalApprovedPaymentOrdersPreserved += 1;
      const cur = paidOrdersByUid.get(ord.userUid) || { count: 0, totalInr: 0, totalPurchasedCoins: 0 };
      cur.count += 1;
      cur.totalInr += Number(ord.amountInr || 0);
      if (ord.orderType === 'coins') {
        cur.totalPurchasedCoins += Number(ord.coinsAmount || 0);
      }
      paidOrdersByUid.set(ord.userUid, cur);
    }
  }

  const regularUsers = allUsers.filter((u) => !isAppAdminRole(u.role));
  const staffAdminAccounts = allUsers.filter((u) => isAppAdminRole(u.role));
  const regularUidSet = new Set(regularUsers.map((u) => u.uid));

  let totalRegularCoins = 0;
  let estimatedPaidCoinsAcrossRegularUsers = 0;
  let totalRegularCharmPoints = 0;
  let totalRegularInventoryRows = 0;
  let totalRegularProfileAnimations = 0;
  const paidCoinsByUid: Record<string, number> = {};
  const usersWithPaidEntitlements: ProgressionResetDryRunReport['usersWithPaidEntitlements'] = [];
  const affectedRegularUsersSample: ProgressionResetDryRunReport['affectedRegularUsersSample'] = [];

  for (const u of regularUsers) {
    const w = walletByUid.get(u.uid);
    const p = profileByUid.get(u.uid);
    const coins = Math.max(0, Number(w?.coins ?? 0));
    const charmPts = Math.max(0, Number(charmByUid.get(u.uid) ?? 0));
    const invCnt = invCountByUid.get(u.uid) || 0;
    const animCnt = animCountByUid.get(u.uid) || 0;
    const paid = paidOrdersByUid.get(u.uid);
    const paidCoinsProtected = paid ? Math.min(coins, paid.totalPurchasedCoins) : 0;

    totalRegularCoins += coins;
    estimatedPaidCoinsAcrossRegularUsers += paidCoinsProtected;
    totalRegularCharmPoints += charmPts;
    totalRegularInventoryRows += invCnt;
    totalRegularProfileAnimations += animCnt;
    if (paidCoinsProtected > 0) {
      paidCoinsByUid[u.uid] = paidCoinsProtected;
    }

    if (paid && paid.count > 0) {
      usersWithPaidEntitlements.push({
        publicId: u.publicId,
        name: p?.displayName || u.publicId,
        currentCoins: coins,
        approvedPaidOrdersCount: paid.count,
        totalPaidInr: paid.totalInr,
        totalPurchasedCoins: paid.totalPurchasedCoins,
        charmPoints: charmPts,
        inventoryItemsCount: invCnt,
      });
    }

    if (affectedRegularUsersSample.length < 25) {
      affectedRegularUsersSample.push({
        publicId: u.publicId,
        name: p?.displayName || u.publicId,
        coins,
        charmPoints: charmPts,
        inventoryCount: invCnt,
        hasPaidOrders: Boolean(paid && paid.count > 0),
      });
    }
  }

  const totalRegularRoomsToReset = allRooms.filter(
    (r) => !r.isOfficial && regularUidSet.has(r.ownerUid)
  ).length;

  const approvalToken = `RST-${crypto.randomBytes(12).toString('hex').toUpperCase()}`;
  const expiresAtMs = Date.now() + 30 * 60_000;
  pendingResetApprovals.set(approvalToken, {
    token: approvalToken,
    actorUid,
    backupPath,
    expiresAtMs,
    affectedUserUids: regularUsers.map((u) => u.uid),
    paidCoinsByUid,
  });

  await db.insert(auditLogs).values({
    actorUid,
    actorRole: 'super_admin',
    action: 'progression_reset_dry_run_backup',
    targetType: 'system',
    targetId: approvalToken,
    details: {
      backupPath,
      backupSizeBytes,
      affectedRegularUsers: regularUsers.length,
      preservedStaffAdminAccounts: staffAdminAccounts.length,
      usersWithPaidEntitlements: usersWithPaidEntitlements.length,
      totalRegularCoins,
      estimatedPaidCoinsAcrossRegularUsers,
      totalRegularCharmPoints,
      totalRegularInventoryRows,
      totalRegularRoomsToReset,
      executed: false,
    },
  });

  return {
    approvalToken,
    expiresAt: new Date(expiresAtMs).toISOString(),
    backupPath,
    backupSizeBytes,
    generatedAt: new Date().toISOString(),
    executed: false,
    totals: {
      totalRegisteredUsers: allUsers.length,
      preservedStaffAdminAccounts: staffAdminAccounts.length,
      affectedRegularUsers: regularUsers.length,
      totalRegularCoins,
      estimatedPaidCoinsAcrossRegularUsers,
      estimatedFreeCoinsAcrossRegularUsers: Math.max(
        0,
        totalRegularCoins - estimatedPaidCoinsAcrossRegularUsers
      ),
      totalRegularCharmPoints,
      totalRegularInventoryRows,
      totalRegularProfileAnimations,
      totalRegularRoomsToReset,
      totalApprovedPaymentOrdersPreserved,
      totalPermanentMembershipsPreserved: allJoinedRooms.length,
    },
    usersWithPaidEntitlements,
    affectedRegularUsersSample,
    preservedGuarantees: [
      'Firebase Auth accounts, user UIDs, public IDs, emails, passwords, and login providers remain untouched.',
      'Super Admin, Admin, Moderator, and Support Staff accounts and permissions remain untouched.',
      'Approved payment_orders, receipts, and wallet_transactions financial audit logs are permanently preserved.',
      'Global gift, ring, frame, VIP, and shop catalogs remain intact.',
      'Permanent room memberships remain intact.',
    ],
  };
}

export async function executeApprovedProgressionReset(params: {
  actorUid: string;
  approvalToken: string;
  confirmPhrase: string;
  paidEntitlementPolicy: 'preserve_paid' | 'full_reset_with_audit';
}) {
  await ensureDatabaseSchemaReady();
  const [actor] = await db.select().from(users).where(eq(users.uid, params.actorUid)).limit(1);
  if (!actor || actor.role !== 'super_admin') {
    throw new Error('Only Super Admin can execute an approved progression reset.');
  }
  if (params.confirmPhrase !== 'RESET_ALL_REGULAR_USERS') {
    throw new Error('Confirmation phrase mismatch. Type RESET_ALL_REGULAR_USERS exactly.');
  }
  const approval = pendingResetApprovals.get(params.approvalToken);
  if (!approval || approval.actorUid !== params.actorUid || approval.expiresAtMs < Date.now()) {
    throw new Error('Approval token is invalid or expired. Generate a fresh Dry-Run & Backup first.');
  }
  if (!fs.existsSync(approval.backupPath)) {
    throw new Error('Pre-reset backup file not found. Generate a fresh Dry-Run & Backup first.');
  }

  pendingResetApprovals.delete(params.approvalToken);
  const targetUids = approval.affectedUserUids;
  const preservePaid = params.paidEntitlementPolicy === 'preserve_paid';

  let resetUsersCount = 0;
  let resetRoomsCount = 0;
  let clearedInventoryCount = 0;

  await db.transaction(async (tx) => {
    if (targetUids.length > 0) {
      resetUsersCount = targetUids.length;

      // Reset wallets (preserving purchased coin balances when preserve_paid is chosen)
      for (const uid of targetUids) {
        const nextCoins = preservePaid ? Number(approval.paidCoinsByUid[uid] || 0) : 0;
        await tx
          .update(wallets)
          .set({
            coins: nextCoins,
            totalSpentCoins: 0,
            totalReceivedCoins: 0,
            updatedAt: new Date(),
          })
          .where(eq(wallets.userUid, uid));
      }

      // Reset charm ledger to 0 for regular users
      await tx.delete(charmRecords).where(inArray(charmRecords.userUid, targetUids));

      // Reset profile XP/level and unequip decorative items (preserving identity, avatar, bio, permanent rooms)
      await tx
        .update(profiles)
        .set({
          userXp: 0,
          userLevel: 1,
          equippedFrameId: null,
          equippedRingId: null,
          equippedEntryId: null,
          equippedEmoteId: null,
          equippedProfileAnimationId: null,
          updatedAt: new Date(),
        })
        .where(inArray(profiles.userUid, targetUids));

      // Clear owned inventory & unlocked profile animations for regular users
      const deletedInv = await tx
        .delete(userInventory)
        .where(inArray(userInventory.userUid, targetUids))
        .returning({ id: userInventory.id });
      clearedInventoryCount = deletedInv.length;

      await tx
        .delete(userProfileAnimations)
        .where(inArray(userProfileAnimations.userUid, targetUids));

      await tx.delete(taskProgress).where(inArray(taskProgress.userUid, targetUids));
      await tx.delete(rankings).where(inArray(rankings.userUid, targetUids));

      // Reset regular users' Voice Room progression (level -> 0, xp -> 0) while preserving room identity, owner, co-owners, permanent members
      const updatedRooms = await tx
        .update(voiceRooms)
        .set({
          roomLevel: 0,
          roomXp: 0,
          updatedAt: new Date(),
        })
        .where(and(eq(voiceRooms.isOfficial, false), inArray(voiceRooms.ownerUid, targetUids)))
        .returning({ id: voiceRooms.id });
      resetRoomsCount = updatedRooms.length;
    }

    await tx.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: 'super_admin',
      action: 'progression_reset_executed',
      targetType: 'system',
      targetId: params.approvalToken,
      details: {
        backupPath: approval.backupPath,
        paidEntitlementPolicy: params.paidEntitlementPolicy,
        resetUsersCount,
        resetRoomsCount,
        clearedInventoryCount,
        executedAt: new Date().toISOString(),
      },
    });
  });

  invalidateUserViewCache();
  invalidateRankingsCache();

  return {
    ok: true,
    backupPath: approval.backupPath,
    paidEntitlementPolicy: params.paidEntitlementPolicy,
    resetUsersCount,
    resetRoomsCount,
    clearedInventoryCount,
    executedAt: new Date().toISOString(),
  };
}

// =========================================================================
// GLOBAL THEME, HOME BANNERS, GRAND OFFERS, EVENTS & OFFICIAL ROOMS
// =========================================================================
export interface RewardBundleItem {
  type?: 'coins' | 'animated_gift' | 'gift_card' | 'ring' | 'frame' | 'vip_days' | 'vip' | 'inventory_item';
  rewardType?: 'coins' | 'animated_gift' | 'gift_card' | 'ring' | 'frame' | 'vip_days' | 'vip' | 'inventory_item';
  amount?: number;
  itemId?: string | null;
  giftId?: string | null;
  vipLevel?: number;
  vipDays?: number;
  durationDays?: number | null;
  label?: string;
}

export async function grantRewardBundleInTx(
  tx: any,
  params: {
    userUid: string;
    rewards: RewardBundleItem[];
    sourceType: 'grand_offer' | 'event_claim';
    sourceId: string;
    actorUid?: string | null;
    descriptionPrefix: string;
  }
) {
  const now = new Date();
  let totalCoins = 0;
  let appliedVipLevel = 0;
  let grantedItemsCount = 0;
  const summaryLabels: string[] = [];

  for (let idx = 0; idx < params.rewards.length; idx++) {
    const r = params.rewards[idx];
    if (!r || typeof r !== 'object') continue;
    const kind = r.type ?? r.rewardType ?? 'coins';
    if (kind === 'coins') {
      const amt = Math.max(0, Math.floor(Number(r.amount || 0)));
      if (amt > 0) totalCoins += amt;
    } else if (kind === 'vip_days' || kind === 'vip') {
      const days = Math.max(1, Math.floor(Number(r.vipDays ?? r.durationDays ?? 7)));
      const minVipLevel = Math.max(1, Math.min(MAX_VIP_LEVEL, Math.floor(Number(r.vipLevel || 1))));
      await syncUserVipAndDecay(params.userUid, now, tx);
      const decayConfig = await getVipDecayConfig(tx);
      const [vip] = await tx
        .select()
        .from(vipMemberships)
        .where(eq(vipMemberships.userUid, params.userUid))
        .for('update');
      const existingGrowth = Math.max(0, Number(vip?.vipGrowth ?? 0));
      const levelFromGrowth = computeVipLevelFromPoints(existingGrowth);
      const targetLevel = Math.max(minVipLevel, Math.min(MAX_VIP_LEVEL, levelFromGrowth));
      const baseExpiry =
        vip?.vipStatus === 'active' && vip.expiresAt && vip.expiresAt.getTime() > now.getTime()
          ? vip.expiresAt.getTime()
          : now.getTime();
      const expiresAt = new Date(baseExpiry + days * 86_400_000);
      await tx
        .insert(vipMemberships)
        .values({
          userUid: params.userUid,
          vipLevel: targetLevel,
          vipStatus: 'active',
          vipGrowth: existingGrowth,
          planLabel: `VIP ${targetLevel}`,
          activatedAt: vip?.activatedAt || now,
          expiresAt,
          lastDecayAt: now,
          graceDaysApplied: decayConfig.graceDays,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: vipMemberships.userUid,
          set: {
            vipLevel: targetLevel,
            vipStatus: 'active',
            planLabel: `VIP ${targetLevel}`,
            activatedAt: vip?.activatedAt || now,
            expiresAt,
            lastDecayAt: now,
            updatedAt: now,
          },
        });
      appliedVipLevel = Math.max(appliedVipLevel, targetLevel);
      summaryLabels.push(r.label || `VIP ${targetLevel} (${days}d)`);
    } else {
      const itemId = String(r.itemId || r.giftId || '').trim();
      if (!itemId) continue;
      const qty = Math.max(1, Math.floor(Number(r.amount || 1)));
      const durationDays =
        r.durationDays && Number(r.durationDays) > 0 ? Math.floor(Number(r.durationDays)) : null;
      const category =
        kind === 'ring'
          ? 'ring'
          : kind === 'frame'
            ? 'frame'
            : kind === 'gift_card'
              ? 'gift_card'
              : kind === 'animated_gift'
                ? 'gift'
                : 'decoration';
      const [existingInv] = await tx
        .select()
        .from(userInventory)
        .where(and(eq(userInventory.userUid, params.userUid), eq(userInventory.itemId, itemId)))
        .for('update');
      const nextExpiry = durationDays
        ? new Date(
            Math.max(
              now.getTime(),
              existingInv?.expiresAt ? new Date(existingInv.expiresAt).getTime() : now.getTime()
            ) +
              durationDays * 86_400_000
          )
        : existingInv?.expiresAt ?? null;
      await tx
        .insert(userInventory)
        .values({
          userUid: params.userUid,
          itemId,
          category,
          quantity: qty,
          expiresAt: nextExpiry,
          cpUsesRemaining: category === 'ring' ? qty : 0,
          cpConsumedCount: 0,
        })
        .onConflictDoUpdate({
          target: [userInventory.userUid, userInventory.itemId],
          set: {
            quantity: Number(existingInv?.quantity ?? 0) + qty,
            expiresAt: nextExpiry,
            ...(category === 'ring'
              ? { cpUsesRemaining: Number(existingInv?.cpUsesRemaining ?? 0) + qty }
              : {}),
          },
        });
      grantedItemsCount += qty;
      summaryLabels.push(r.label || `${qty}x ${itemId}`);
    }
  }

  let balanceAfter = 0;
  await ensureUserWalletExists(params.userUid, tx);
  const [wallet] = await tx
    .select()
    .from(wallets)
    .where(eq(wallets.userUid, params.userUid))
    .for('update');
  balanceAfter = Number(wallet?.coins ?? 0);
  if (totalCoins > 0) {
    balanceAfter += totalCoins;
    await tx
      .update(wallets)
      .set({ coins: balanceAfter, updatedAt: now })
      .where(eq(wallets.userUid, params.userUid));
    await tx.insert(walletTransactions).values({
      txId: `TX-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
      userUid: params.userUid,
      type: params.sourceType === 'grand_offer' ? 'topup_credit' : 'event_reward',
      amount: totalCoins,
      balanceAfter,
      referenceType: params.sourceType,
      referenceId: params.sourceId,
      idempotencyKey: `${params.sourceType}-${params.userUid}-${params.sourceId}`,
      description: `${params.descriptionPrefix} (+${totalCoins.toLocaleString()} Coins)`,
      actorUid: params.actorUid ?? null,
    });
    summaryLabels.unshift(`${totalCoins.toLocaleString()} Coins`);
  }

  return { totalCoins, balanceAfter, appliedVipLevel, grantedItemsCount, summaryLabels };
}

export async function updateUserThemePreference(uid: string, themeMode: 'light' | 'dark') {
  return updateSafeProfile(uid, { themeMode });
}

export async function getAppThemeConfig(includeDraft = false) {
  await ensureSeedData();
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'app_theme'))
    .limit(1);
  const raw = (row?.value ?? {}) as {
    light?: Record<string, string>;
    dark?: Record<string, string>;
    draftLight?: Record<string, string>;
    draftDark?: Record<string, string>;
    updatedAt?: string;
    publishedAt?: string;
  };
  const baseLight = { ...DEFAULT_APP_THEME_CONFIG.light, ...(raw.light || {}) };
  const baseDark = { ...DEFAULT_APP_THEME_CONFIG.dark, ...(raw.dark || {}) };
  return {
    light: includeDraft && raw.draftLight ? { ...baseLight, ...raw.draftLight } : baseLight,
    dark: includeDraft && raw.draftDark ? { ...baseDark, ...raw.draftDark } : baseDark,
    publishedLight: baseLight,
    publishedDark: baseDark,
    hasDraft: Boolean(raw.draftLight || raw.draftDark),
    updatedAt: raw.updatedAt || DEFAULT_APP_THEME_CONFIG.updatedAt,
    publishedAt: raw.publishedAt || DEFAULT_APP_THEME_CONFIG.publishedAt,
  };
}

function sanitizePaletteTokens(
  input: Record<string, unknown> | undefined,
  fallback: Record<string, string>
) {
  const out: Record<string, string> = { ...fallback };
  if (!input || typeof input !== 'object') return out;
  for (const key of Object.keys(fallback)) {
    const val = input[key];
    if (typeof val === 'string' && val.trim() && val.trim().length <= 140) {
      out[key] = val.trim();
    }
  }
  return out;
}

export async function updateAppThemeConfig(
  actorUid: string,
  actorRole: AccountRole,
  payload: { light?: Record<string, unknown>; dark?: Record<string, unknown>; publish?: boolean }
) {
  const current = await getAppThemeConfig(true);
  const nextLight = sanitizePaletteTokens(payload.light, current.light);
  const nextDark = sanitizePaletteTokens(payload.dark, current.dark);
  const nowIso = new Date().toISOString();
  const shouldPublish = payload.publish !== false;

  const nextValue = shouldPublish
    ? {
        light: nextLight,
        dark: nextDark,
        updatedAt: nowIso,
        publishedAt: nowIso,
      }
    : {
        light: current.publishedLight,
        dark: current.publishedDark,
        draftLight: nextLight,
        draftDark: nextDark,
        updatedAt: nowIso,
        publishedAt: current.publishedAt,
      };

  await db.transaction(async (tx) => {
    await tx
      .insert(platformSettings)
      .values({ key: 'app_theme', value: nextValue, updatedByUid: actorUid, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: { value: nextValue, updatedByUid: actorUid, updatedAt: new Date() },
      });
    await tx.insert(auditLogs).values({
      actorUid,
      actorRole,
      action: shouldPublish ? 'app_theme_publish' : 'app_theme_save_draft',
      targetType: 'platform_settings',
      targetId: 'app_theme',
      details: { shouldPublish },
    });
  });

  return getAppThemeConfig(!shouldPublish);
}

export async function publishAppThemeConfig(actorUid: string, actorRole: AccountRole) {
  const current = await getAppThemeConfig(true);
  return updateAppThemeConfig(actorUid, actorRole, {
    light: current.light,
    dark: current.dark,
    publish: true,
  });
}

export async function restoreDefaultAppThemeConfig(actorUid: string, actorRole: AccountRole) {
  const nowIso = new Date().toISOString();
  const nextValue = {
    light: DEFAULT_APP_THEME_CONFIG.light,
    dark: DEFAULT_APP_THEME_CONFIG.dark,
    updatedAt: nowIso,
    publishedAt: nowIso,
  };
  await db.transaction(async (tx) => {
    await tx
      .insert(platformSettings)
      .values({ key: 'app_theme', value: nextValue, updatedByUid: actorUid, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: { value: nextValue, updatedByUid: actorUid, updatedAt: new Date() },
      });
    await tx.insert(auditLogs).values({
      actorUid,
      actorRole,
      action: 'app_theme_restore_default',
      targetType: 'platform_settings',
      targetId: 'app_theme',
      details: {},
    });
  });
  return getAppThemeConfig(false);
}

export async function getHomeBannersConfig(includeDisabled = false) {
  await ensureSeedData();
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'home_banners'))
    .limit(1);
  const rawSlides = Array.isArray((row?.value as { slides?: unknown[] } | undefined)?.slides)
    ? ((row!.value as { slides: Record<string, unknown>[] }).slides)
    : (DEFAULT_HOME_BANNERS as unknown as Record<string, unknown>[]);
  const nowMs = Date.now();
  const allowedDestinations = new Set([
    'rooms',
    'join_voice_room',
    'grand_offer',
    'offer_shop',
    'events',
    'shop',
    'ranking',
    'vip',
    'none',
  ]);
  const normalized = rawSlides
    .map((s, idx) => {
      const rawDest = String(s.destination || 'rooms');
      const destination = allowedDestinations.has(rawDest)
        ? (rawDest as
            | 'rooms'
            | 'join_voice_room'
            | 'grand_offer'
            | 'offer_shop'
            | 'events'
            | 'shop'
            | 'ranking'
            | 'vip'
            | 'none')
        : rawDest === 'voice_room'
          ? 'join_voice_room'
          : 'rooms';
      const isEnabled = s.enabled !== undefined ? s.enabled !== false : s.active !== false;
      const badge =
        typeof s.badgeText === 'string' && s.badgeText.trim()
          ? s.badgeText.trim().slice(0, 60)
          : typeof s.subtitle === 'string'
            ? s.subtitle.trim().slice(0, 60)
            : '';
      return {
        id: String(s.id || `banner-${idx + 1}`).trim(),
        title: String(s.title || 'OG VELOCITY').trim().slice(0, 80),
        badgeText: badge,
        description: String(s.description || '').trim().slice(0, 160),
        buttonText: String(s.buttonText || (destination === 'none' ? '' : 'Open')).trim().slice(0, 32),
        imageUrl: isSafeMediaReference(s.imageUrl)
          ? String(s.imageUrl)
          : DEFAULT_HOME_BANNERS[idx % DEFAULT_HOME_BANNERS.length].imageUrl,
        destination,
        offerId: typeof s.offerId === 'string' && s.offerId.trim() ? s.offerId.trim().slice(0, 80) : null,
        enabled: isEnabled,
        sortOrder: Number.isFinite(Number(s.sortOrder)) ? Number(s.sortOrder) : idx + 1,
        startsAt: typeof s.startsAt === 'string' && s.startsAt ? s.startsAt : null,
        endsAt: typeof s.endsAt === 'string' && s.endsAt ? s.endsAt : null,
      };
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);

  if (includeDisabled) return normalized;
  return normalized.filter((s) => {
    if (!s.enabled) return false;
    if (s.startsAt && Date.parse(s.startsAt) > nowMs) return false;
    if (s.endsAt && Date.parse(s.endsAt) < nowMs) return false;
    return true;
  });
}

export async function updateHomeBannersConfig(
  actorUid: string,
  actorRole: AccountRole,
  slidesInput: unknown[]
) {
  if (!Array.isArray(slidesInput) || slidesInput.length === 0) {
    throw new Error('At least one promotional banner slide is required.');
  }
  const allowedDestinations = new Set([
    'rooms',
    'join_voice_room',
    'grand_offer',
    'offer_shop',
    'events',
    'shop',
    'ranking',
    'vip',
    'none',
  ]);
  const cleanSlides = slidesInput.slice(0, 8).map((raw, idx) => {
    const s = (raw ?? {}) as Record<string, unknown>;
    const imageUrl = String(s.imageUrl || '').trim();
    if (!isSafeMediaReference(imageUrl)) {
      throw new Error(`Slide #${idx + 1} requires a valid uploaded image or HTTPS asset URL.`);
    }
    const rawDest = String(s.destination || 'rooms');
    const destination = allowedDestinations.has(rawDest)
      ? rawDest
      : rawDest === 'voice_room'
        ? 'join_voice_room'
        : 'rooms';
    const isEnabled = s.enabled !== undefined ? s.enabled !== false : s.active !== false;
    const badgeText =
      typeof s.badgeText === 'string'
        ? s.badgeText.trim().slice(0, 60)
        : typeof s.subtitle === 'string'
          ? s.subtitle.trim().slice(0, 60)
          : '';
    return {
      id: String(s.id || `banner-${idx + 1}`).trim(),
      title: String(s.title || 'OG VELOCITY').trim().slice(0, 80),
      badgeText,
      description: String(s.description || '').trim().slice(0, 160),
      buttonText: String(s.buttonText || (destination === 'none' ? '' : 'Open')).trim().slice(0, 32),
      imageUrl,
      destination,
      offerId: typeof s.offerId === 'string' && s.offerId.trim() ? s.offerId.trim().slice(0, 80) : null,
      enabled: isEnabled,
      sortOrder: Number.isFinite(Number(s.sortOrder)) ? Number(s.sortOrder) : idx + 1,
      startsAt: typeof s.startsAt === 'string' && s.startsAt ? s.startsAt : null,
      endsAt: typeof s.endsAt === 'string' && s.endsAt ? s.endsAt : null,
    };
  });

  await db.transaction(async (tx) => {
    await tx
      .insert(platformSettings)
      .values({
        key: 'home_banners',
        value: { slides: cleanSlides, updatedAt: new Date().toISOString() },
        updatedByUid: actorUid,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: {
          value: { slides: cleanSlides, updatedAt: new Date().toISOString() },
          updatedByUid: actorUid,
          updatedAt: new Date(),
        },
      });
    await tx.insert(auditLogs).values({
      actorUid,
      actorRole,
      action: 'home_banners_update',
      targetType: 'platform_settings',
      targetId: 'home_banners',
      details: { count: cleanSlides.length },
    });
  });

  return getHomeBannersConfig(true);
}

export async function listGrandOffers(userUid?: string, activeOnly = true) {
  await ensureSeedData();
  const rows = await db
    .select()
    .from(grandOffers)
    .orderBy(asc(grandOffers.sortOrder), desc(grandOffers.createdAt));
  const nowMs = Date.now();
  const filtered = activeOnly
    ? rows.filter((o) => {
        if (!o.active) return false;
        if (o.startsAt && new Date(o.startsAt).getTime() > nowMs) return false;
        if (o.endsAt && new Date(o.endsAt).getTime() < nowMs) return false;
        return true;
      })
    : rows;

  const purchaseCounts = new Map<string, number>();
  if (userUid) {
    const orderRows = await db
      .select({ packageId: paymentOrders.packageId, status: paymentOrders.status })
      .from(paymentOrders)
      .where(
        and(
          eq(paymentOrders.userUid, userUid),
          eq(paymentOrders.orderType, 'grand_offer'),
          inArray(paymentOrders.status, ['pending_review', 'approved'])
        )
      );
    for (const r of orderRows) {
      purchaseCounts.set(r.packageId, (purchaseCounts.get(r.packageId) ?? 0) + 1);
    }
  }

  return filtered.map((o) => ({
    id: o.id,
    title: o.title,
    subtitle: o.subtitle,
    description: o.description,
    offerType: o.offerType,
    posterUrl: o.posterUrl,
    originalPriceInr: Number(o.originalPriceInr),
    priceInr: Number(o.priceInr),
    coinsAmount: Number(o.coinsAmount || 0),
    vipLevel: Number(o.vipLevel || 0),
    vipDays: Number(o.vipDays || 0),
    extraRewards: Array.isArray(o.extraRewards) ? o.extraRewards : [],
    purchaseLimit: Number(o.purchaseLimit || 0),
    userPurchasedCount: purchaseCounts.get(o.id) ?? 0,
    startsAt: o.startsAt ? o.startsAt.toISOString() : null,
    endsAt: o.endsAt ? o.endsAt.toISOString() : null,
    active: Boolean(o.active),
    sortOrder: Number(o.sortOrder || 0),
  }));
}

export async function upsertGrandOffer(params: {
  actorUid: string;
  actorRole: AccountRole;
  offer: Record<string, unknown>;
}) {
  const o = params.offer;
  const id = String(o.id || `offer-${crypto.randomBytes(4).toString('hex')}`).trim();
  const title = String(o.title || '').trim().slice(0, 80);
  if (!title) throw new Error('Offer title is required.');
  const posterUrl = typeof o.posterUrl === 'string' && o.posterUrl.trim() ? o.posterUrl.trim() : null;
  if (posterUrl && !isSafeMediaReference(posterUrl)) {
    throw new Error('Poster image must be a valid uploaded asset or HTTPS image URL.');
  }
  const originalPriceInr = Math.max(1, Math.floor(Number(o.originalPriceInr || 499)));
  const priceInr = Math.max(1, Math.floor(Number(o.priceInr ?? o.discountedPriceInr ?? 199)));
  const coinsAmount = Math.max(0, Math.floor(Number(o.coinsAmount || 0)));
  const vipLevel = Math.max(0, Math.min(MAX_VIP_LEVEL, Math.floor(Number(o.vipLevel || 0))));
  const vipDays = Math.max(0, Math.floor(Number(o.vipDays || 0)));
  const purchaseLimit = Math.max(0, Math.floor(Number(o.purchaseLimit ?? 1)));
  const sortOrder = Math.floor(Number(o.sortOrder ?? 10));
  const extraRewards = Array.isArray(o.extraRewards) ? (o.extraRewards as Array<Record<string, unknown>>) : [];
  const startsAt = typeof o.startsAt === 'string' && o.startsAt ? new Date(o.startsAt) : null;
  const endsAt = typeof o.endsAt === 'string' && o.endsAt ? new Date(o.endsAt) : null;

  const [saved] = await db
    .insert(grandOffers)
    .values({
      id,
      title,
      subtitle: String(o.subtitle || '').trim().slice(0, 120),
      description: String(o.description || '').trim().slice(0, 300),
      offerType: String(o.offerType || 'coins_vip_combo').trim().slice(0, 40),
      posterUrl,
      originalPriceInr,
      priceInr,
      coinsAmount,
      vipLevel,
      vipDays,
      extraRewards,
      purchaseLimit,
      startsAt,
      endsAt,
      active: o.active !== false,
      sortOrder,
      createdByUid: params.actorUid,
    })
    .onConflictDoUpdate({
      target: grandOffers.id,
      set: {
        title,
        subtitle: String(o.subtitle || '').trim().slice(0, 120),
        description: String(o.description || '').trim().slice(0, 300),
        offerType: String(o.offerType || 'coins_vip_combo').trim().slice(0, 40),
        posterUrl,
        originalPriceInr,
        priceInr,
        coinsAmount,
        vipLevel,
        vipDays,
        extraRewards,
        purchaseLimit,
        startsAt,
        endsAt,
        active: o.active !== false,
        sortOrder,
        updatedAt: new Date(),
      },
    })
    .returning();

  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    action: 'upsert_grand_offer',
    targetType: 'grand_offer',
    targetId: saved.id,
    details: { title: saved.title, priceInr: saved.priceInr, coinsAmount },
  });

  return saved;
}

export async function deleteGrandOffer(actorUid: string, actorRole: AccountRole, offerId: string) {
  await db.delete(grandOffers).where(eq(grandOffers.id, offerId));
  await db.insert(auditLogs).values({
    actorUid,
    actorRole,
    action: 'delete_grand_offer',
    targetType: 'grand_offer',
    targetId: offerId,
    details: {},
  });
}

export async function listEventsWithUserState(userUid: string) {
  await ensureSeedData();
  const [eventRows, myParticipation, myClaims, allParticipants] = await Promise.all([
    db.select().from(events).orderBy(desc(events.createdAt)),
    db.select({ eventId: eventParticipants.eventId }).from(eventParticipants).where(eq(eventParticipants.userUid, userUid)),
    db.select({ eventId: eventClaims.eventId }).from(eventClaims).where(eq(eventClaims.userUid, userUid)),
    db
      .select({
        eventId: eventParticipants.eventId,
        count: sql<number>`COUNT(*)`,
      })
      .from(eventParticipants)
      .groupBy(eventParticipants.eventId),
  ]);
  const joinedSet = new Set(myParticipation.map((p) => p.eventId));
  const claimedSet = new Set(myClaims.map((c) => c.eventId));
  const countMap = new Map(allParticipants.map((p) => [p.eventId, Number(p.count || 0)]));

  return eventRows.map((ev) => ({
    ...ev,
    startsAt: ev.startsAt ? ev.startsAt.toISOString() : new Date().toISOString(),
    endsAt: ev.endsAt ? ev.endsAt.toISOString() : new Date().toISOString(),
    rules: ev.rules || '',
    participationRequirement: ev.participationRequirement || 'join',
    rewards: Array.isArray(ev.rewardsJson) ? ev.rewardsJson : [],
    joined: joinedSet.has(ev.id),
    claimed: claimedSet.has(ev.id),
    participantCount: countMap.get(ev.id) ?? 0,
  }));
}

export async function claimEventRewardsAtomic(userUid: string, eventId: string) {
  const result = await db.transaction(async (tx) => {
    const [ev] = await tx.select().from(events).where(eq(events.id, eventId)).limit(1);
    if (!ev) {
      throw new Error('EVENT_NOT_FOUND');
    }
    if (ev.status !== 'live') {
      throw new Error('EVENT_NOT_LIVE');
    }
    const nowMs = Date.now();
    if (ev.startsAt && new Date(ev.startsAt).getTime() > nowMs) {
      throw new Error('EVENT_NOT_STARTED');
    }
    if (ev.endsAt && new Date(ev.endsAt).getTime() < nowMs) {
      throw new Error('EVENT_ENDED');
    }

    const [existingClaim] = await tx
      .select({ id: eventClaims.id })
      .from(eventClaims)
      .where(and(eq(eventClaims.eventId, eventId), eq(eventClaims.userUid, userUid)))
      .limit(1);
    if (existingClaim) {
      throw new Error('EVENT_ALREADY_CLAIMED');
    }

    if ((ev.participationRequirement || 'join') !== 'none') {
      await tx
        .insert(eventParticipants)
        .values({ eventId, userUid, score: 0 })
        .onConflictDoNothing();
    }

    const rewardsList: RewardBundleItem[] = [];
    if (Number(ev.rewardCoins || 0) > 0) {
      rewardsList.push({
        type: 'coins',
        amount: Number(ev.rewardCoins),
        label: `${Number(ev.rewardCoins).toLocaleString()} Coins`,
      });
    }
    if (Array.isArray(ev.rewardsJson)) {
      for (const r of ev.rewardsJson as unknown as RewardBundleItem[]) {
        rewardsList.push(r);
      }
    }

    const granted = await grantRewardBundleInTx(tx, {
      userUid,
      rewards: rewardsList,
      sourceType: 'event_claim',
      sourceId: eventId,
      descriptionPrefix: `Event Reward (${ev.title})`,
    });

    await tx.insert(eventClaims).values({
      eventId,
      userUid,
      rewardsGranted: [granted as unknown as Record<string, unknown>],
    });

    await tx.insert(notifications).values({
      userUid,
      type: 'event',
      title: `Event Reward Claimed — ${ev.title}!`,
      body: `You received ${granted.summaryLabels.join(', ') || `${ev.rewardCoins} Coins`} from "${ev.title}".`,
      metadata: { eventId, title: ev.title, granted },
    });

    return { event: ev, granted };
  });

  invalidateUserViewCache(userUid);
  return result;
}

export async function generateUniqueRoomCode(): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const code = String(crypto.randomInt(100_000, 1_000_000));
    const [existing] = await db
      .select({ id: voiceRooms.id })
      .from(voiceRooms)
      .where(or(eq(voiceRooms.roomCode, code), eq(voiceRooms.id, code)))
      .limit(1);
    if (!existing) return code;
  }
  throw new Error('Failed to generate unique Room ID.');
}

export async function createOfficialVoiceRoomAdmin(params: {
  actorUid: string;
  actorRole: AccountRole;
  title: string;
  topic?: string;
  dpUrl?: string | null;
  bgThemeId?: string;
  bgUrl?: string | null;
  seatCapacity?: number;
  ownerIdentifier?: string | null;
}) {
  if (params.actorRole !== 'super_admin') {
    throw new Error('Only Super Admin can create Official Voice Rooms.');
  }
  const title = params.title.trim().slice(0, 60);
  if (!title) throw new Error('Official Room name is required.');
  const dpUrl =
    params.dpUrl && isSafeMediaReference(params.dpUrl) ? params.dpUrl.trim() : null;
  const bgUrl =
    params.bgUrl && isSafeMediaReference(params.bgUrl) ? params.bgUrl.trim() : null;
  const owner = params.ownerIdentifier
    ? await resolveUserByUidOrPublicId(params.ownerIdentifier)
    : null;
  const ownerUid = owner?.uid || params.actorUid;
  const roomCode = await generateUniqueRoomCode();
  const id = `room-official-${crypto.randomBytes(4).toString('hex')}`;

  const [created] = await db
    .insert(voiceRooms)
    .values({
      id,
      roomCode,
      title,
      topic: String(params.topic || 'Official OG VELOCITY Voice Room').trim().slice(0, 120),
      category: 'Popular',
      ownerUid,
      hostName: 'OG VELOCITY Official',
      seatCapacity: params.seatCapacity === 10 ? 10 : 15,
      activeSpeakerSlots: 15,
      isOfficial: true,
      isLocked: false,
      dpUrl,
      status: 'active',
      bgThemeId: String(params.bgThemeId || 'bg-velocity-royal'),
      bgUrl,
      ambiance: 'indigo',
      roomSettings: { roomMode: 'Party', partnerSeatMode: 'Enable All', membershipFeeCoins: 0 },
    })
    .returning();

  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: 'super_admin',
    action: 'create_official_room',
    targetType: 'voice_room',
    targetId: created.id,
    details: { title: created.title, roomCode },
  });

  return created;
}

export async function updateOfficialVoiceRoomAdmin(params: {
  actorUid: string;
  actorRole: AccountRole;
  roomId: string;
  updates: {
    title?: string;
    topic?: string;
    dpUrl?: string | null;
    bgThemeId?: string;
    bgUrl?: string | null;
    status?: 'active' | 'closed';
  };
}) {
  if (params.actorRole !== 'super_admin') {
    throw new Error('Only Super Admin can edit Official Voice Rooms.');
  }
  const [existing] = await db
    .select()
    .from(voiceRooms)
    .where(and(eq(voiceRooms.id, params.roomId), eq(voiceRooms.isOfficial, true)))
    .limit(1);
  if (!existing) throw new Error('Official Voice Room not found.');

  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (typeof params.updates.title === 'string' && params.updates.title.trim()) {
    patch.title = params.updates.title.trim().slice(0, 60);
  }
  if (typeof params.updates.topic === 'string') {
    patch.topic = params.updates.topic.trim().slice(0, 120);
  }
  if (params.updates.dpUrl !== undefined) {
    patch.dpUrl =
      params.updates.dpUrl && isSafeMediaReference(params.updates.dpUrl)
        ? params.updates.dpUrl.trim()
        : null;
  }
  if (typeof params.updates.bgThemeId === 'string' && params.updates.bgThemeId.trim()) {
    patch.bgThemeId = params.updates.bgThemeId.trim();
  }
  if (params.updates.bgUrl !== undefined) {
    patch.bgUrl =
      params.updates.bgUrl && isSafeMediaReference(params.updates.bgUrl)
        ? params.updates.bgUrl.trim()
        : null;
  }
  if (params.updates.status === 'active' || params.updates.status === 'closed') {
    patch.status = params.updates.status;
  }

  const [updated] = await db
    .update(voiceRooms)
    .set(patch)
    .where(eq(voiceRooms.id, params.roomId))
    .returning();

  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: 'super_admin',
    action: 'update_official_room',
    targetType: 'voice_room',
    targetId: updated.id,
    details: patch,
  });

  return updated;
}

export async function getOnlinePublicMembers(
  onlineUsers: Array<{ uid: string; publicId: string; voiceRoomId: string | null; voiceRoomTitle: string | null }>,
  limitCount = 60
) {
  const sliced = onlineUsers.slice(0, Math.max(1, Math.min(100, limitCount)));
  if (sliced.length === 0) return [];
  const uids = sliced.map((u) => u.uid);
  const [userRows, profileRows, vipRows] = await Promise.all([
    db.select({ uid: users.uid, publicId: users.publicId, role: users.role }).from(users).where(inArray(users.uid, uids)),
    db
      .select({
        userUid: profiles.userUid,
        displayName: profiles.displayName,
        photoUrl: profiles.photoUrl,
        equippedFrameId: profiles.equippedFrameId,
      })
      .from(profiles)
      .where(inArray(profiles.userUid, uids)),
    db.select({ userUid: vipMemberships.userUid, vipLevel: vipMemberships.vipLevel, vipStatus: vipMemberships.vipStatus }).from(vipMemberships).where(inArray(vipMemberships.userUid, uids)),
  ]);
  const uMap = new Map(userRows.map((u) => [u.uid, u]));
  const pMap = new Map(profileRows.map((p) => [p.userUid, p]));
  const vMap = new Map(vipRows.map((v) => [v.userUid, v]));

  return sliced
    .map((entry) => {
      const u = uMap.get(entry.uid);
      if (!u) return null;
      const p = pMap.get(entry.uid);
      const v = vMap.get(entry.uid);
      return {
        uid: u.publicId,
        publicId: u.publicId,
        name: p?.displayName || `Player ${u.publicId}`,
        photoUrl: p?.photoUrl || null,
        vipLevel: v?.vipStatus === 'active' ? Number(v.vipLevel || 1) : 0,
        online: true,
        voiceRoomUid: entry.voiceRoomId,
        voiceRoomTitle: entry.voiceRoomTitle,
        equippedFrameId: p?.equippedFrameId || null,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));
}

// =========================================================================
// ROOM KICKS (15-MINUTE & PERMANENT), SORTED MEMBERS, RECENT EXITS & LV21-30 BENEFITS
// =========================================================================
export interface PersistedRoomKick {
  id: string;
  targetUid: string;
  targetPublicId: string;
  targetName: string;
  targetPhotoUrl?: string | null;
  kind: '15m' | 'permanent';
  reason?: string | null;
  actorUid: string;
  actorPublicId?: string;
  actorName: string;
  kickedAt: string;
  expiresAt: string | null;
}

export function extractActiveRoomKicks(roomSettings: unknown, nowMs = Date.now()): PersistedRoomKick[] {
  const cfg = roomSettings && typeof roomSettings === 'object' ? (roomSettings as Record<string, unknown>) : {};
  const rawList = Array.isArray(cfg.roomKicks) ? cfg.roomKicks : [];
  const valid: PersistedRoomKick[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const targetUid = String(rec.targetUid || '').trim();
    if (!targetUid) continue;
    const kind = rec.kind === '15m' ? '15m' : 'permanent';
    const expiresAt = rec.expiresAt ? String(rec.expiresAt) : null;
    if (kind === '15m' && expiresAt) {
      const expMs = Date.parse(expiresAt);
      if (Number.isFinite(expMs) && expMs <= nowMs) continue;
    }
    valid.push({
      id: String(rec.id || crypto.randomUUID()),
      targetUid,
      targetPublicId: String(rec.targetPublicId || targetUid),
      targetName: String(rec.targetName || `Player ${rec.targetPublicId || targetUid}`),
      targetPhotoUrl: rec.targetPhotoUrl ? String(rec.targetPhotoUrl) : null,
      kind,
      reason: rec.reason ? String(rec.reason) : null,
      actorUid: String(rec.actorUid || ''),
      actorPublicId: rec.actorPublicId ? String(rec.actorPublicId) : undefined,
      actorName: String(rec.actorName || 'Room Staff'),
      kickedAt: String(rec.kickedAt || new Date().toISOString()),
      expiresAt,
    });
  }
  return valid;
}

export function findActiveRoomKickForUser(
  room: { ownerUid: string; isOfficial?: boolean | null; roomSettings?: unknown },
  userUid: string,
  userPublicId?: string | null,
  role?: string | null
): PersistedRoomKick | null {
  if (room.ownerUid === userUid || isAppAdminRole(role)) return null;
  const active = extractActiveRoomKicks(room.roomSettings, Date.now());
  return (
    active.find(
      (k) =>
        k.targetUid === userUid ||
        (userPublicId && (k.targetPublicId === userPublicId || k.targetUid === userPublicId))
    ) || null
  );
}

export function resolveRoomActorRoleLabel(
  room: { ownerUid?: string | null; adminUids?: unknown; roomSettings?: unknown },
  actorUid: string,
  accountRole?: string | null
): string {
  if (room.ownerUid && room.ownerUid === actorUid) return 'Owner';
  const coOwners = getRoomCoOwnerUids(room);
  if (coOwners.includes(actorUid)) return 'Co-Owner';
  const admins = Array.isArray(room.adminUids) ? room.adminUids.map(String) : [];
  if (admins.includes(actorUid)) return 'Admin';
  if (accountRole === 'super_admin') return 'Super Admin';
  if (accountRole && isAppAdminRole(accountRole)) return 'App Admin';
  return 'Admin';
}

export interface PersistedRoomOperationRecord {
  id: string;
  actionType?: 'kick' | 'unkick' | 'mute' | 'unmute' | 'lift_up' | 'lift_down' | 'role' | 'settings';
  actorName: string;
  actorUid?: string;
  actorRole?: string;
  targetName?: string;
  targetUid?: string;
  action: string;
  detail?: string;
  createdAt: string;
}

export async function appendRoomOperationRecord(params: {
  roomId: string;
  actionType: 'kick' | 'unkick' | 'mute' | 'unmute' | 'lift_up' | 'lift_down' | 'role' | 'settings';
  action: string;
  actorUid: string;
  actorPublicId: string;
  actorName: string;
  actorAccountRole?: string | null;
  actorRoleOverride?: string;
  targetUid?: string;
  targetName?: string;
  detail?: string;
}): Promise<PersistedRoomOperationRecord[]> {
  const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, params.roomId));
  if (!room) return [];

  const now = new Date();
  const settings =
    room.roomSettings && typeof room.roomSettings === 'object'
      ? { ...(room.roomSettings as Record<string, unknown>) }
      : {};
  const existingRecords = Array.isArray(settings.operationRecords)
    ? (settings.operationRecords as PersistedRoomOperationRecord[])
    : [];
  const actorRole =
    params.actorRoleOverride ||
    resolveRoomActorRoleLabel(room, params.actorUid, params.actorAccountRole);

  const entry: PersistedRoomOperationRecord = {
    id: crypto.randomUUID(),
    actionType: params.actionType,
    action: params.action.slice(0, 220),
    actorName: params.actorName,
    actorUid: params.actorPublicId,
    actorRole,
    targetName: params.targetName,
    targetUid: params.targetUid,
    detail: params.detail ? params.detail.slice(0, 220) : undefined,
    createdAt: now.toISOString(),
  };

  const nextRecords = [entry, ...existingRecords].slice(0, 100);
  settings.operationRecords = nextRecords;

  await db
    .update(voiceRooms)
    .set({ roomSettings: settings, updatedAt: now })
    .where(eq(voiceRooms.id, room.id));

  return nextRecords;
}

export async function getRoomOperationRecords(roomId: string): Promise<PersistedRoomOperationRecord[]> {
  const [room] = await db
    .select({ roomSettings: voiceRooms.roomSettings })
    .from(voiceRooms)
    .where(eq(voiceRooms.id, roomId));
  if (!room) return [];
  const settings =
    room.roomSettings && typeof room.roomSettings === 'object'
      ? (room.roomSettings as Record<string, unknown>)
      : {};
  return Array.isArray(settings.operationRecords)
    ? (settings.operationRecords as PersistedRoomOperationRecord[])
    : [];
}

export async function recordRoomKick(params: {
  roomId: string;
  targetUid: string;
  targetPublicId: string;
  targetName: string;
  targetPhotoUrl?: string | null;
  kind: '15m' | 'permanent';
  reason?: string | null;
  actorUid: string;
  actorPublicId: string;
  actorName: string;
  actorAccountRole?: string | null;
}): Promise<PersistedRoomKick[]> {
  const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, params.roomId));
  if (!room) throw new Error('Voice room not found.');
  const settings =
    room.roomSettings && typeof room.roomSettings === 'object'
      ? { ...(room.roomSettings as Record<string, unknown>) }
      : {};
  const existingKicks = extractActiveRoomKicks(settings, Date.now()).filter(
    (k) => k.targetUid !== params.targetUid && k.targetPublicId !== params.targetPublicId
  );
  const now = new Date();
  const expiresAt = params.kind === '15m' ? new Date(now.getTime() + 15 * 60_000).toISOString() : null;
  const entry: PersistedRoomKick = {
    id: crypto.randomUUID(),
    targetUid: params.targetUid,
    targetPublicId: params.targetPublicId,
    targetName: params.targetName,
    targetPhotoUrl: params.targetPhotoUrl || null,
    kind: params.kind,
    reason: params.reason ? String(params.reason).trim().slice(0, 160) : null,
    actorUid: params.actorUid,
    actorPublicId: params.actorPublicId,
    actorName: params.actorName,
    kickedAt: now.toISOString(),
    expiresAt,
  };
  const nextKicks = [entry, ...existingKicks].slice(0, 200);
  settings.roomKicks = nextKicks;

  if (params.kind === 'permanent') {
    const blocked = Array.isArray(settings.blockedUids) ? settings.blockedUids.map(String) : [];
    if (!blocked.includes(params.targetPublicId)) {
      settings.blockedUids = [...blocked, params.targetPublicId].slice(0, 200);
    }
  }

  const actorRole = resolveRoomActorRoleLabel(room, params.actorUid, params.actorAccountRole);
  const existingRecords = Array.isArray(settings.operationRecords) ? settings.operationRecords : [];
  settings.operationRecords = [
    {
      id: crypto.randomUUID(),
      actionType: 'kick',
      action:
        params.kind === '15m'
          ? `Kicked ${params.targetName} (ID ${params.targetPublicId}) for 15 minutes`
          : `Permanently kicked ${params.targetName} (ID ${params.targetPublicId}) from room`,
      actorName: params.actorName,
      actorUid: params.actorPublicId,
      actorRole,
      targetName: params.targetName,
      targetUid: params.targetPublicId,
      detail: params.reason ? String(params.reason).trim().slice(0, 160) : undefined,
      createdAt: now.toISOString(),
    },
    ...existingRecords,
  ].slice(0, 100);

  await db
    .update(voiceRooms)
    .set({ roomSettings: settings, updatedAt: now })
    .where(eq(voiceRooms.id, room.id));

  return nextKicks;
}

export async function removeRoomKick(params: {
  roomId: string;
  targetIdentifier: string;
  actorUid: string;
  actorPublicId: string;
  actorName: string;
  actorAccountRole?: string | null;
}): Promise<PersistedRoomKick[]> {
  const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, params.roomId));
  if (!room) throw new Error('Voice room not found.');
  const targetClean = params.targetIdentifier.trim();
  const settings =
    room.roomSettings && typeof room.roomSettings === 'object'
      ? { ...(room.roomSettings as Record<string, unknown>) }
      : {};
  const currentKicks = extractActiveRoomKicks(settings, Date.now());
  const removed = currentKicks.find(
    (k) => k.targetUid === targetClean || k.targetPublicId === targetClean
  );
  const nextKicks = currentKicks.filter(
    (k) => k.targetUid !== targetClean && k.targetPublicId !== targetClean
  );
  settings.roomKicks = nextKicks;

  const blocked = Array.isArray(settings.blockedUids) ? settings.blockedUids.map(String) : [];
  settings.blockedUids = blocked.filter(
    (b) => b !== targetClean && b !== removed?.targetUid && b !== removed?.targetPublicId
  );

  const actorRole = resolveRoomActorRoleLabel(room, params.actorUid, params.actorAccountRole);
  const existingRecords = Array.isArray(settings.operationRecords) ? settings.operationRecords : [];
  settings.operationRecords = [
    {
      id: crypto.randomUUID(),
      actionType: 'unkick',
      action: `Unbanned ${removed?.targetName || targetClean} from room kick list`,
      actorName: params.actorName,
      actorUid: params.actorPublicId,
      actorRole,
      targetName: removed?.targetName || targetClean,
      targetUid: removed?.targetPublicId || targetClean,
      createdAt: new Date().toISOString(),
    },
    ...existingRecords,
  ].slice(0, 100);

  await db
    .update(voiceRooms)
    .set({ roomSettings: settings, updatedAt: new Date() })
    .where(eq(voiceRooms.id, room.id));

  return nextKicks;
}

export async function getSortedRoomMembers(roomId: string, onlineUidSet: Set<string>) {
  const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
  if (!room) return [];

  const coOwnerUids = getRoomCoOwnerUids(room);
  const adminUids = Array.isArray(room.adminUids) ? room.adminUids.map(String) : [];
  const memberUids = getRoomPermanentMemberUids(room);

  const allUids = Array.from(
    new Set([
      ...(room.ownerUid && room.ownerUid !== 'system-official' ? [room.ownerUid] : []),
      ...coOwnerUids,
      ...adminUids,
      ...memberUids,
    ])
  ).filter(Boolean);

  if (allUids.length === 0) return [];

  const [uRows, pRows, vRows, validFrames, charmRows] = await Promise.all([
    db.select({ uid: users.uid, publicId: users.publicId, role: users.role }).from(users).where(inArray(users.uid, allUids)),
    db.select({ userUid: profiles.userUid, displayName: profiles.displayName, photoUrl: profiles.photoUrl, equippedFrameId: profiles.equippedFrameId }).from(profiles).where(inArray(profiles.userUid, allUids)),
    db.select({ userUid: vipMemberships.userUid, vipLevel: vipMemberships.vipLevel, vipStatus: vipMemberships.vipStatus }).from(vipMemberships).where(inArray(vipMemberships.userUid, allUids)),
    resolveValidFramesForUids(allUids),
    db
      .select({ userUid: charmRecords.userUid, total: sql<string>`COALESCE(SUM(${charmRecords.delta}), 0)` })
      .from(charmRecords)
      .where(inArray(charmRecords.userUid, allUids))
      .groupBy(charmRecords.userUid),
  ]);

  const uMap = new Map(uRows.map((u) => [u.uid, u]));
  const pMap = new Map(pRows.map((p) => [p.userUid, p]));
  const vMap = new Map(vRows.map((v) => [v.userUid, v]));
  const cMap = new Map(charmRows.map((c) => [c.userUid, computeCharmLevelFromPoints(Math.max(0, Number(c.total ?? 0)))]));

  const coOwnerSet = new Set(coOwnerUids);
  const adminSet = new Set(adminUids);
  const roleWeight = { owner: 0, co_owner: 1, admin: 2, member: 3 } as const;

  const list = allUids
    .map((uid) => {
      const u = uMap.get(uid);
      if (!u) return null;
      const p = pMap.get(uid);
      const v = vMap.get(uid);
      const roomRole: 'owner' | 'co_owner' | 'admin' | 'member' =
        uid === room.ownerUid
          ? 'owner'
          : coOwnerSet.has(uid)
            ? 'co_owner'
            : adminSet.has(uid)
              ? 'admin'
              : 'member';
      const rawFrame = p?.equippedFrameId || null;
      return {
        uid: u.publicId,
        publicId: u.publicId,
        name: p?.displayName || `Player ${u.publicId}`,
        photoUrl: p?.photoUrl || null,
        equippedFrameId: rawFrame && validFrames.has(`${uid}:${rawFrame}`) ? rawFrame : null,
        vipLevel: v?.vipStatus === 'active' ? Number(v.vipLevel || 1) : 0,
        charmLevel: cMap.get(uid) || 0,
        isOfficialAdmin: isAppAdminRole(u.role),
        roomRole,
        online: onlineUidSet.has(uid) || onlineUidSet.has(u.publicId),
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  list.sort((a, b) => {
    const rw = roleWeight[a.roomRole] - roleWeight[b.roomRole];
    if (rw !== 0) return rw;
    if (a.online !== b.online) return a.online ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  return list;
}

export async function recordUserRecentRoomExit(userUid: string, roomId: string): Promise<void> {
  if (!userUid || !roomId) return;
  const key = `user_recent_rooms:${userUid}`;
  const nowIso = new Date().toISOString();
  const [row] = await db.select().from(platformSettings).where(eq(platformSettings.key, key));
  const existing = Array.isArray((row?.value as any)?.rooms) ? ((row?.value as any).rooms as Array<{ roomId: string; exitedAt: string }>) : [];
  const filtered = existing.filter((r) => r && r.roomId && r.roomId !== roomId);
  const next = [{ roomId, exitedAt: nowIso }, ...filtered].slice(0, 30);
  await db
    .insert(platformSettings)
    .values({ key, value: { rooms: next }, updatedByUid: userUid, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: { value: { rooms: next }, updatedByUid: userUid, updatedAt: new Date() },
    })
    .catch(() => {});
}

export async function getUserRecentRoomExits(userUid: string): Promise<Record<string, string>> {
  if (!userUid) return {};
  const key = `user_recent_rooms:${userUid}`;
  const [row] = await db.select().from(platformSettings).where(eq(platformSettings.key, key)).catch(() => []);
  const raw = Array.isArray((row?.value as any)?.rooms) ? ((row?.value as any).rooms as Array<{ roomId: string; exitedAt: string }>) : [];
  const out: Record<string, string> = {};
  for (const item of raw) {
    if (item?.roomId && item?.exitedAt) out[item.roomId] = item.exitedAt;
  }
  return out;
}

const DEFAULT_HIGH_LEVEL_BENEFITS = Array.from({ length: 10 }, (_, idx) => {
  const level = 21 + idx;
  return {
    level,
    title:
      [
        'Aether Citadel',
        'Diamond Bastion',
        'Emerald Sanctuary',
        'Jade Dominion',
        'Verdant Dynasty',
        'Frost Winged Hall',
        'Violet Winged Hall',
        'Crimson Winged Hall',
        'Solar Winged Empire',
        'OG Velocity Eternal',
      ][idx] || `Room Level ${level}`,
    unlockSummary:
      level === 30
        ? 'Ultimate OG Velocity Hall Mastery · All Perks + Top Priority Boost'
        : `All Lv.1–20 Privileges + ${15 + (level - 20)} Admin Slots + Enhanced Discovery Priority`,
    adminSlots: 15 + (level - 20),
    maxCoOwners: 5,
    perks: [
      'Includes all Lv.1–20 room themes, music upload, 15 seats & 5 Co-owner slots',
      `Expanded ${15 + (level - 20)} Room Admin slots`,
      level >= 26 ? 'Winged Shield Room Crest & Supreme Room Banner Priority' : 'Enhanced Hall Ranking Multiplier',
    ],
    badgeHighlightColor: level >= 26 ? '#F59E0B' : level >= 23 ? '#22C55E' : '#EAB308',
  };
});

export async function getRoomHighLevelBenefits() {
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'room_high_level_benefits'))
    .catch(() => []);
  const stored = Array.isArray((row?.value as any)?.items) ? ((row?.value as any).items as typeof DEFAULT_HIGH_LEVEL_BENEFITS) : [];
  const byLvl = new Map(stored.map((s) => [Number(s.level), s]));
  return DEFAULT_HIGH_LEVEL_BENEFITS.map((def) => {
    const custom = byLvl.get(def.level);
    return custom
      ? {
          level: def.level,
          title: String(custom.title || def.title).slice(0, 48),
          unlockSummary: String(custom.unlockSummary || def.unlockSummary).slice(0, 160),
          adminSlots: Math.max(15, Math.min(30, Number(custom.adminSlots ?? def.adminSlots))),
          maxCoOwners: Math.max(5, Math.min(10, Number(custom.maxCoOwners ?? def.maxCoOwners))),
          perks: Array.isArray(custom.perks) && custom.perks.length > 0 ? custom.perks.map(String).slice(0, 8) : def.perks,
          badgeHighlightColor: String(custom.badgeHighlightColor || def.badgeHighlightColor),
        }
      : def;
  });
}

export async function saveRoomHighLevelBenefits(actorUid: string, items: typeof DEFAULT_HIGH_LEVEL_BENEFITS) {
  const clean = DEFAULT_HIGH_LEVEL_BENEFITS.map((def) => {
    const incoming = items.find((x) => Number(x.level) === def.level);
    return incoming
      ? {
          level: def.level,
          title: String(incoming.title || def.title).trim().slice(0, 48) || def.title,
          unlockSummary: String(incoming.unlockSummary || def.unlockSummary).trim().slice(0, 160) || def.unlockSummary,
          adminSlots: Math.max(15, Math.min(30, Math.floor(Number(incoming.adminSlots ?? def.adminSlots)))),
          maxCoOwners: Math.max(5, Math.min(10, Math.floor(Number(incoming.maxCoOwners ?? def.maxCoOwners)))),
          perks: Array.isArray(incoming.perks)
            ? incoming.perks.map((p) => String(p || '').trim().slice(0, 120)).filter(Boolean).slice(0, 8)
            : def.perks,
          badgeHighlightColor: String(incoming.badgeHighlightColor || def.badgeHighlightColor).trim().slice(0, 32),
        }
      : def;
  });
  await db
    .insert(platformSettings)
    .values({ key: 'room_high_level_benefits', value: { items: clean }, updatedByUid: actorUid, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: { value: { items: clean }, updatedByUid: actorUid, updatedAt: new Date() },
    });
  return clean;
}

// =========================================================================
// MASTER UPGRADE: ROOM LEVELS 1-30, ANIMATED SEATS, CURATED ROOM BACKGROUNDS,
// CUSTOM ROOM/USER IDS, VIP 7-18 BROADCASTS, VIP FEATURE UNLOCKS & BUBBLES
// =========================================================================

export async function listRoomLevelConfigs() {
  await ensureSeedData();
  const rows = await db.select().from(roomLevelConfigs).orderBy(asc(roomLevelConfigs.level));
  if (rows.length >= 30) {
    return rows.map((r) => ({
      level: Number(r.level),
      title: r.title || `Level ${r.level}`,
      requiredExp: Number(r.requiredExp),
      seats: Number(r.seatSlots),
      seatSlots: Number(r.seatSlots),
      adminSlots: Number(r.adminSlots),
      bgCount: Number(r.bgUnlockCount),
      bgSlots: Number(r.bgUnlockCount),
      bgUnlockCount: Number(r.bgUnlockCount),
      coOwnerSlots: Number(r.coOwnerSlots),
      tier: Number(r.tier),
      specialUnlock: r.unlockSummary || null,
      unlockSummary: r.unlockSummary || null,
      levelUpAnimationUrl: r.levelUpAnimationUrl || null,
    }));
  }
  return ROOM_LEVEL_CONFIGS_SEED.map((r) => ({
    level: Number(r.level),
    title: r.title,
    requiredExp: Number(r.requiredExp),
    seats: Number(r.seatSlots),
    seatSlots: Number(r.seatSlots),
    adminSlots: Number(r.adminSlots),
    bgCount: Number(r.bgUnlockCount),
    bgSlots: Number(r.bgUnlockCount),
    bgUnlockCount: Number(r.bgUnlockCount),
    coOwnerSlots: Number(r.coOwnerSlots),
    tier: Number(r.tier),
    specialUnlock: r.unlockSummary || null,
    unlockSummary: r.unlockSummary || null,
    levelUpAnimationUrl: null as string | null,
  }));
}

export async function upsertRoomLevelConfig(params: {
  actorUid: string;
  actorRole: AccountRole;
  level: number;
  title?: string;
  requiredExp?: number;
  seats?: number;
  seatSlots?: number;
  adminSlots?: number;
  bgCount?: number;
  bgUnlockCount?: number;
  coOwnerSlots?: number;
  tier?: number;
  specialUnlock?: string | null;
  unlockSummary?: string | null;
  levelUpAnimationUrl?: string | null;
}) {
  const level = Math.floor(Number(params.level));
  if (!Number.isInteger(level) || level < 1 || level > 30) {
    throw new Error('Room level must be between 1 and 30.');
  }
  const fallback = getRoomLevelConfigFallback(level);
  const [existing] = await db.select().from(roomLevelConfigs).where(eq(roomLevelConfigs.level, level));

  const title =
    params.title !== undefined
      ? String(params.title).trim().slice(0, 64) || fallback.title
      : existing?.title || fallback.title;
  const requiredExp =
    params.requiredExp !== undefined
      ? Math.max(0, Math.floor(Number(params.requiredExp)))
      : Number(existing?.requiredExp ?? fallback.requiredExp);
  const rawSeats = params.seatSlots !== undefined ? params.seatSlots : params.seats;
  const seatSlots =
    rawSeats !== undefined
      ? Math.max(10, Math.min(20, Math.floor(Number(rawSeats))))
      : Number(existing?.seatSlots ?? fallback.seatSlots);
  const adminSlots =
    params.adminSlots !== undefined
      ? Math.max(1, Math.min(30, Math.floor(Number(params.adminSlots))))
      : Number(existing?.adminSlots ?? fallback.adminSlots);
  const rawBg = params.bgUnlockCount !== undefined ? params.bgUnlockCount : params.bgCount;
  const bgUnlockCount =
    rawBg !== undefined
      ? Math.max(1, Math.min(50, Math.floor(Number(rawBg))))
      : Number(existing?.bgUnlockCount ?? fallback.bgUnlockCount);
  const coOwnerSlots =
    params.coOwnerSlots !== undefined
      ? Math.max(0, Math.min(12, Math.floor(Number(params.coOwnerSlots))))
      : Number(existing?.coOwnerSlots ?? fallback.coOwnerSlots);
  const tier =
    params.tier !== undefined
      ? Math.max(1, Math.min(10, Math.floor(Number(params.tier))))
      : Number(existing?.tier ?? fallback.tier);
  const rawUnlock = params.unlockSummary !== undefined ? params.unlockSummary : params.specialUnlock;
  const unlockSummary =
    rawUnlock !== undefined
      ? rawUnlock
        ? String(rawUnlock).trim().slice(0, 140)
        : ''
      : existing?.unlockSummary ?? fallback.unlockSummary ?? '';

  let levelUpAnimationUrl = existing?.levelUpAnimationUrl ?? null;
  if (params.levelUpAnimationUrl !== undefined) {
    const clean = params.levelUpAnimationUrl ? String(params.levelUpAnimationUrl).trim() : '';
    if (!clean) {
      levelUpAnimationUrl = null;
    } else if (isSafeMediaReference(clean) && clean.length <= 2_000_000) {
      levelUpAnimationUrl = clean;
    } else {
      throw new Error('Invalid level-up animation asset URL.');
    }
  }

  const now = new Date();
  const [saved] = await db
    .insert(roomLevelConfigs)
    .values({
      level,
      title,
      requiredExp,
      seatSlots,
      adminSlots,
      bgUnlockCount,
      coOwnerSlots,
      tier,
      unlockSummary,
      levelUpAnimationUrl,
      updatedByUid: params.actorUid,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: roomLevelConfigs.level,
      set: {
        title,
        requiredExp,
        seatSlots,
        adminSlots,
        bgUnlockCount,
        coOwnerSlots,
        tier,
        unlockSummary,
        levelUpAnimationUrl,
        updatedByUid: params.actorUid,
        updatedAt: now,
      },
    })
    .returning();

  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    action: 'room_level_config_updated',
    targetType: 'room_level',
    targetId: String(level),
    details: { level, requiredExp, seatSlots, adminSlots, bgUnlockCount, coOwnerSlots, tier },
  });

  return {
    level: Number(saved.level),
    title: saved.title,
    requiredExp: Number(saved.requiredExp),
    seats: Number(saved.seatSlots),
    seatSlots: Number(saved.seatSlots),
    adminSlots: Number(saved.adminSlots),
    bgCount: Number(saved.bgUnlockCount),
    bgSlots: Number(saved.bgUnlockCount),
    bgUnlockCount: Number(saved.bgUnlockCount),
    coOwnerSlots: Number(saved.coOwnerSlots),
    tier: Number(saved.tier),
    specialUnlock: saved.unlockSummary || null,
    unlockSummary: saved.unlockSummary || null,
    levelUpAnimationUrl: saved.levelUpAnimationUrl || null,
  };
}

export async function getRoomLevelUpAnimConfig() {
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'room_level_up_anim_config'))
    .limit(1);
  const val = (row?.value as Record<string, unknown> | null) || {};
  return {
    enabled: val.enabled !== false,
    durationMs: Math.max(3000, Math.min(8000, Number(val.durationMs ?? 5000))),
    animationUrl: typeof val.animationUrl === 'string' && val.animationUrl ? val.animationUrl : null,
  };
}

export async function saveRoomLevelUpAnimConfig(params: {
  actorUid: string;
  actorRole: AccountRole;
  enabled?: boolean;
  durationMs?: number;
  animationUrl?: string | null;
}) {
  const current = await getRoomLevelUpAnimConfig();
  let animationUrl = current.animationUrl;
  if (params.animationUrl !== undefined) {
    const clean = params.animationUrl ? String(params.animationUrl).trim() : '';
    if (!clean) {
      animationUrl = null;
    } else if (isSafeMediaReference(clean) && clean.length <= 2_500_000) {
      animationUrl = clean;
    } else {
      throw new Error('Invalid room level-up animation asset URL.');
    }
  }
  const next = {
    enabled: params.enabled !== undefined ? Boolean(params.enabled) : current.enabled,
    durationMs:
      params.durationMs !== undefined
        ? Math.max(3000, Math.min(8000, Math.floor(Number(params.durationMs) || 5000)))
        : current.durationMs,
    animationUrl,
  };
  await db
    .insert(platformSettings)
    .values({ key: 'room_level_up_anim_config', value: next, updatedByUid: params.actorUid, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: { value: next, updatedByUid: params.actorUid, updatedAt: new Date() },
    });
  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    action: 'room_level_up_anim_updated',
    targetType: 'platform_settings',
    targetId: 'room_level_up_anim_config',
    details: next,
  });
  return next;
}

export async function listAnimatedSeatStyles(includeDisabled = false) {
  await ensureSeedData();
  const rows = await db
    .select()
    .from(animatedSeatStyles)
    .orderBy(asc(animatedSeatStyles.sortOrder), asc(animatedSeatStyles.minRoomLevel));
  return rows
    .filter((r) => includeDisabled || (r.active && r.published))
    .map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description || '',
      minRoomLevel: Number(r.minRoomLevel ?? 20),
      vipOnlyLevel: Number(r.vipOnlyLevel ?? 0),
      animationUrl: r.animationUrl || '',
      assetUrl: r.animationUrl || null,
      thumbnailUrl: r.thumbnailUrl || null,
      accentColor: r.accentColor || '#FBBF24',
      ringColor: r.accentColor || '#FBBF24',
      glowStyle: r.description || 'gold-aura',
      styleType: r.description || 'gold-aura',
      published: Boolean(r.published),
      active: Boolean(r.active),
      enabled: Boolean(r.active),
      sortOrder: Number(r.sortOrder ?? 100),
      createdAt: r.createdAt ? r.createdAt.toISOString() : new Date().toISOString(),
    }));
}

export async function upsertAnimatedSeatStyle(params: {
  actorUid: string;
  actorRole: AccountRole;
  id?: string;
  name: string;
  description?: string;
  minRoomLevel?: number;
  vipOnlyLevel?: number;
  assetUrl?: string | null;
  animationUrl?: string | null;
  thumbnailUrl?: string | null;
  ringColor?: string;
  accentColor?: string;
  glowStyle?: string;
  enabled?: boolean;
  active?: boolean;
  published?: boolean;
  sortOrder?: number;
}) {
  const name = String(params.name || '').trim().slice(0, 64);
  if (!name) throw new Error('Animated seat name is required.');
  const cleanId =
    String(params.id || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '') || `seat-anim-${crypto.randomBytes(4).toString('hex')}`;
  const rawAnimUrl = params.animationUrl !== undefined ? params.animationUrl : params.assetUrl;
  let animationUrl = '';
  if (rawAnimUrl) {
    const clean = String(rawAnimUrl).trim();
    if (!isSafeMediaReference(clean) || clean.length > 2_000_000) {
      throw new Error('Animated seat asset must be a valid uploaded media URL or HTTPS URL.');
    }
    animationUrl = clean;
  }
  let thumbnailUrl: string | null = null;
  if (params.thumbnailUrl) {
    const clean = String(params.thumbnailUrl).trim();
    if (!isSafeMediaReference(clean) || clean.length > 2_000_000) {
      throw new Error('Animated seat thumbnail must be a valid uploaded media URL or HTTPS URL.');
    }
    thumbnailUrl = clean;
  }
  const minRoomLevel = Math.max(1, Math.min(30, Math.floor(Number(params.minRoomLevel ?? 20))));
  const vipOnlyLevel = Math.max(0, Math.min(20, Math.floor(Number(params.vipOnlyLevel ?? 0))));
  const accentColor = String(params.accentColor || params.ringColor || '#FBBF24').trim().slice(0, 24);
  const description = String(params.description || params.glowStyle || 'gold-aura').trim().slice(0, 120);
  const active = params.active !== undefined ? Boolean(params.active) : params.enabled !== false;
  const published = params.published !== undefined ? Boolean(params.published) : active;
  const sortOrder = Number.isFinite(Number(params.sortOrder)) ? Math.floor(Number(params.sortOrder)) : 100;

  const [saved] = await db
    .insert(animatedSeatStyles)
    .values({
      id: cleanId,
      name,
      description,
      animationUrl,
      thumbnailUrl,
      accentColor,
      minRoomLevel,
      vipOnlyLevel,
      published,
      active,
      sortOrder,
      createdByUid: params.actorUid,
    })
    .onConflictDoUpdate({
      target: animatedSeatStyles.id,
      set: {
        name,
        description,
        minRoomLevel,
        vipOnlyLevel,
        animationUrl: rawAnimUrl !== undefined ? animationUrl : sql`${animatedSeatStyles.animationUrl}`,
        ...(params.thumbnailUrl !== undefined ? { thumbnailUrl } : {}),
        accentColor,
        published,
        active,
        sortOrder,
        updatedAt: new Date(),
      },
    })
    .returning();

  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    action: 'upsert_animated_seat_style',
    targetType: 'animated_seat_style',
    targetId: saved.id,
    details: { name: saved.name, minRoomLevel: saved.minRoomLevel, active: saved.active },
  });

  return {
    id: saved.id,
    name: saved.name,
    description: saved.description,
    minRoomLevel: Number(saved.minRoomLevel),
    vipOnlyLevel: Number(saved.vipOnlyLevel),
    animationUrl: saved.animationUrl || '',
    assetUrl: saved.animationUrl || null,
    thumbnailUrl: saved.thumbnailUrl || null,
    accentColor: saved.accentColor,
    ringColor: saved.accentColor,
    glowStyle: saved.description || 'gold-aura',
    styleType: saved.description || 'gold-aura',
    published: Boolean(saved.published),
    active: Boolean(saved.active),
    enabled: Boolean(saved.active),
    sortOrder: Number(saved.sortOrder),
  };
}

export async function deleteAnimatedSeatStyle(params: {
  actorUid: string;
  actorRole: AccountRole;
  id: string;
}) {
  await db.delete(animatedSeatStyles).where(eq(animatedSeatStyles.id, params.id));
  await db
    .update(voiceRooms)
    .set({ animatedSeatId: null, updatedAt: new Date() })
    .where(eq(voiceRooms.animatedSeatId, params.id));
  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    action: 'delete_animated_seat_style',
    targetType: 'animated_seat_style',
    targetId: params.id,
    details: {},
  });
  return { deleted: true, id: params.id };
}

export async function listCuratedRoomBackgrounds(includeUnpublished = false) {
  await ensureSeedData();
  const rows = await db
    .select()
    .from(roomBackgrounds)
    .orderBy(asc(roomBackgrounds.sortOrder), asc(roomBackgrounds.minRoomLevel));
  return rows
    .filter((r) => includeUnpublished || (r.active && r.published !== false))
    .map((r) => ({
      id: r.id,
      name: r.name,
      category: Number(r.priceCoins ?? 0) > 0 ? 'shop-premium' : 'room-level',
      minRoomLevel: Number(r.minRoomLevel ?? 1),
      imageUrl: r.imageUrl || null,
      thumbnailUrl: r.thumbnailUrl || r.imageUrl || null,
      isAnimated: Boolean(r.isAnimated),
      isBranded: Boolean(r.isBranded),
      priceCoins: Number(r.priceCoins ?? 0),
      validityDays: r.durationDays ?? null,
      durationDays: r.durationDays ?? null,
      isFreeRoomReward: r.isFreeRoomReward !== false,
      isShopItem: Number(r.priceCoins ?? 0) > 0,
      published: r.published !== false,
      isPublished: r.published !== false,
      accent: r.accent || '#F59E0B',
      ambiance: r.ambiance || 'indigo',
      gradient: r.gradient || 'linear-gradient(160deg, #070A12 0%, #111827 52%, #05070C 100%)',
      sortOrder: Number(r.sortOrder ?? 100),
      active: Boolean(r.active),
    }));
}

export async function upsertRoomBackground(params: {
  actorUid: string;
  actorRole: AccountRole;
  id?: string;
  name: string;
  category?: string;
  minRoomLevel?: number;
  imageUrl?: string | null;
  thumbnailUrl?: string | null;
  isAnimated?: boolean;
  isBranded?: boolean;
  priceCoins?: number;
  validityDays?: number | null;
  durationDays?: number | null;
  isFreeRoomReward?: boolean;
  isPublished?: boolean;
  published?: boolean;
  accent?: string;
  ambiance?: string;
  gradient?: string;
  sortOrder?: number;
  active?: boolean;
}) {
  const name = String(params.name || '').trim().slice(0, 72);
  if (!name) throw new Error('Room background name is required.');
  const id =
    String(params.id || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '') || `bg-custom-${crypto.randomBytes(4).toString('hex')}`;
  const checkImg = (v: string | null | undefined, label: string): string | null => {
    if (!v) return null;
    const clean = String(v).trim();
    if (!isSafeMediaReference(clean) || clean.length > 4_000_000) {
      throw new Error(`${label} must be a valid uploaded asset or HTTPS image/GIF URL.`);
    }
    return clean;
  };
  const imageUrl = params.imageUrl !== undefined ? checkImg(params.imageUrl, 'Background media') : undefined;
  const thumbnailUrl = params.thumbnailUrl !== undefined ? checkImg(params.thumbnailUrl, 'Thumbnail') : undefined;
  const minRoomLevel = Math.max(1, Math.min(30, Math.floor(Number(params.minRoomLevel ?? 1))));
  const priceCoins = Math.max(0, Math.floor(Number(params.priceCoins ?? 0)));
  const rawDays = params.durationDays !== undefined ? params.durationDays : params.validityDays;
  const durationDays =
    rawDays === null || rawDays === undefined || Number(rawDays) <= 0
      ? null
      : Math.max(1, Math.min(3650, Math.floor(Number(rawDays))));
  const isFreeRoomReward = params.isFreeRoomReward !== undefined ? Boolean(params.isFreeRoomReward) : priceCoins === 0;
  const published =
    params.published !== undefined ? Boolean(params.published) : params.isPublished !== false;
  const active = params.active !== false;
  const isAnimated = Boolean(params.isAnimated);
  const isBranded = Boolean(params.isBranded);
  const accent = String(params.accent || '#F59E0B').trim().slice(0, 24);
  const ambiance = ['indigo', 'saffron', 'emerald', 'crimson', 'obsidian', 'royal'].includes(String(params.ambiance || ''))
    ? String(params.ambiance)
    : 'indigo';
  const gradient =
    String(params.gradient || 'linear-gradient(160deg, #070A12 0%, #111827 52%, #05070C 100%)').slice(0, 220);
  const sortOrder = Number.isFinite(Number(params.sortOrder)) ? Math.floor(Number(params.sortOrder)) : 50;

  const [saved] = await db
    .insert(roomBackgrounds)
    .values({
      id,
      name,
      minRoomLevel,
      imageUrl: imageUrl ?? null,
      thumbnailUrl: thumbnailUrl ?? imageUrl ?? null,
      isAnimated,
      isBranded,
      priceCoins,
      durationDays,
      isFreeRoomReward,
      published,
      accent,
      ambiance,
      gradient,
      sortOrder,
      active,
    })
    .onConflictDoUpdate({
      target: roomBackgrounds.id,
      set: {
        name,
        minRoomLevel,
        ...(imageUrl !== undefined ? { imageUrl } : {}),
        ...(thumbnailUrl !== undefined ? { thumbnailUrl } : {}),
        isAnimated,
        isBranded,
        priceCoins,
        durationDays,
        isFreeRoomReward,
        published,
        accent,
        ambiance,
        gradient,
        sortOrder,
        active,
        updatedAt: new Date(),
      },
    })
    .returning();

  if (priceCoins > 0 && active && published) {
    await db
      .insert(shopItems)
      .values({
        id: saved.id,
        name: saved.name,
        category: 'room-theme',
        description: `Lv.${saved.minRoomLevel}+ ${saved.isAnimated ? 'Animated ' : ''}Room Background`,
        priceCoins,
        durationDays,
        imageUrl: saved.thumbnailUrl || saved.imageUrl || null,
        previewColor: '#FBBF24',
        styleVariant: saved.isAnimated ? 'animated' : 'static',
        active: true,
        sortOrder,
      })
      .onConflictDoUpdate({
        target: shopItems.id,
        set: {
          name: saved.name,
          priceCoins,
          durationDays,
          imageUrl: saved.thumbnailUrl || saved.imageUrl || null,
          styleVariant: saved.isAnimated ? 'animated' : 'static',
          active: true,
          sortOrder,
          updatedAt: new Date(),
        },
      });
  } else if (priceCoins > 0) {
    await db
      .update(shopItems)
      .set({ active: false, updatedAt: new Date() })
      .where(and(eq(shopItems.id, saved.id), eq(shopItems.category, 'room-theme')));
  }

  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    action: 'upsert_room_background',
    targetType: 'room_background',
    targetId: saved.id,
    details: { name: saved.name, minRoomLevel, priceCoins, isAnimated, published, isFreeRoomReward },
  });

  return {
    ...saved,
    validityDays: saved.durationDays ?? null,
    isPublished: saved.published,
    isShopItem: Number(saved.priceCoins ?? 0) > 0,
  };
}

export async function deleteRoomBackground(params: {
  actorUid: string;
  actorRole: AccountRole;
  id: string;
}) {
  await db.delete(roomBackgrounds).where(eq(roomBackgrounds.id, params.id));
  await db
    .update(shopItems)
    .set({ active: false, updatedAt: new Date() })
    .where(and(eq(shopItems.id, params.id), eq(shopItems.category, 'room-theme')));
  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    action: 'delete_room_background',
    targetType: 'room_background',
    targetId: params.id,
    details: {},
  });
  return { deleted: true, id: params.id };
}

export async function purchaseRoomBackgroundAtomic(params: { userUid: string; bgId: string }) {
  await ensureSeedData();
  const res = await db.transaction(async (tx) => {
    const [bg] = await tx.select().from(roomBackgrounds).where(eq(roomBackgrounds.id, params.bgId));
    if (!bg || !bg.active || bg.published === false) {
      throw new Error('This room background is currently unavailable.');
    }
    const priceCoins = Math.max(0, Number(bg.priceCoins ?? 0));
    if (priceCoins <= 0) {
      throw new Error('This room background is unlocked by Room Level and does not require purchase.');
    }

    const [wallet] = await tx.select().from(wallets).where(eq(wallets.userUid, params.userUid)).for('update');
    if (wallet?.isFrozen) throw new Error('Your wallet is currently frozen by Admin moderation.');
    if (!wallet || Number(wallet.coins) < priceCoins) throw new Error('INSUFFICIENT_COINS');

    const nextCoins = Number(wallet.coins) - priceCoins;
    await tx
      .update(wallets)
      .set({
        coins: nextCoins,
        totalSpentCoins: Number(wallet.totalSpentCoins) + priceCoins,
        updatedAt: new Date(),
      })
      .where(eq(wallets.userUid, params.userUid));

    const expiresAt = bg.durationDays ? new Date(Date.now() + Number(bg.durationDays) * 86_400_000) : null;
    await tx
      .insert(userInventory)
      .values({
        userUid: params.userUid,
        itemId: bg.id,
        category: 'room-theme',
        quantity: 1,
        expiresAt,
      })
      .onConflictDoUpdate({
        target: [userInventory.userUid, userInventory.itemId],
        set: { purchasedAt: new Date(), expiresAt },
      });

    const txId = `TX-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    await tx.insert(walletTransactions).values({
      txId,
      userUid: params.userUid,
      type: 'shop_spend',
      amount: -priceCoins,
      balanceAfter: nextCoins,
      referenceType: 'room_background',
      referenceId: bg.id,
      description: `Purchased Room Background: ${bg.name}`,
    });

    return { bgId: bg.id, name: bg.name, coins: nextCoins, expiresAt: expiresAt?.toISOString() ?? null, txId };
  });
  invalidateUserViewCache(params.userUid);
  return res;
}

// ---------- LEVEL 30 CUSTOM ROOM ID & RESERVED ID SYSTEM ----------
const RESERVED_OFFICIAL_ID_TERMS = [
  'admin',
  'superadmin',
  'official',
  'ogvelocity',
  'velocity',
  'zayro',
  'staff',
  'support',
  'moderator',
  'system',
  'owner',
  'root',
  'vip',
  'fuck',
  'shit',
  'bitch',
  'porn',
  'sex',
  'nude',
  'scam',
];

function validateCustomIdFormat(raw: string): { clean: string; error?: string } {
  const clean = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  if (!/^[A-Z0-9_-]{3,16}$/.test(clean)) {
    return {
      clean,
      error: 'Custom ID must be 3–16 characters using only letters, numbers, hyphens, or underscores.',
    };
  }
  const lower = clean.toLowerCase().replace(/[_-]/g, '');
  for (const term of RESERVED_OFFICIAL_ID_TERMS) {
    if (lower.includes(term)) {
      return {
        clean,
        error: 'This ID contains a reserved, official, or restricted term and cannot be used.',
      };
    }
  }
  return { clean };
}

export async function listReservedCustomRoomIds(): Promise<Array<{ id: string; reason: string; createdAt: string }>> {
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'reserved_custom_room_ids'))
    .limit(1);
  const list = Array.isArray((row?.value as { items?: unknown } | null)?.items)
    ? ((row?.value as { items: Array<{ id: string; reason?: string; createdAt?: string }> }).items)
    : [];
  return list.map((x) => ({
    id: String(x.id).toUpperCase(),
    reason: String(x.reason || 'Reserved by Super Admin'),
    createdAt: String(x.createdAt || new Date().toISOString()),
  }));
}

export async function addReservedCustomRoomId(params: {
  actorUid: string;
  actorRole: AccountRole;
  roomCode: string;
  reason?: string;
}) {
  const clean = String(params.roomCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
  if (clean.length < 2 || clean.length > 16) {
    throw new Error('Reserved Room ID must be 2–16 alphanumeric characters.');
  }
  const existing = await listReservedCustomRoomIds();
  if (!existing.some((x) => x.id === clean)) {
    existing.unshift({
      id: clean,
      reason: String(params.reason || 'Reserved by Super Admin').slice(0, 120),
      createdAt: new Date().toISOString(),
    });
  }
  await db
    .insert(platformSettings)
    .values({
      key: 'reserved_custom_room_ids',
      value: { items: existing },
      updatedByUid: params.actorUid,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: { value: { items: existing }, updatedByUid: params.actorUid, updatedAt: new Date() },
    });
  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    action: 'add_reserved_custom_room_id',
    targetType: 'reserved_room_id',
    targetId: clean,
    details: { reason: params.reason || '' },
  });
  return existing;
}

export async function deleteReservedCustomRoomId(params: {
  actorUid: string;
  actorRole: AccountRole;
  roomCode: string;
}) {
  const clean = String(params.roomCode || '').trim().toUpperCase();
  const existing = (await listReservedCustomRoomIds()).filter((x) => x.id !== clean);
  await db
    .insert(platformSettings)
    .values({
      key: 'reserved_custom_room_ids',
      value: { items: existing },
      updatedByUid: params.actorUid,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: { value: { items: existing }, updatedByUid: params.actorUid, updatedAt: new Date() },
    });
  return existing;
}

export async function checkCustomRoomIdAvailability(rawCode: string, excludeRoomId?: string) {
  const { clean, error } = validateCustomIdFormat(rawCode);
  if (error) return { available: false, normalized: clean, reason: error };

  const reserved = await listReservedCustomRoomIds();
  if (reserved.some((r) => r.id === clean)) {
    return { available: false, normalized: clean, reason: 'This Room ID is reserved by OG VELOCITY.' };
  }

  const [conflict] = await db
    .select({ id: voiceRooms.id })
    .from(voiceRooms)
    .where(sql`UPPER(${voiceRooms.roomCode}) = ${clean}`)
    .limit(1);
  if (conflict && conflict.id !== excludeRoomId) {
    return { available: false, normalized: clean, reason: 'This Room ID is already taken by another room.' };
  }
  return { available: true, normalized: clean, reason: null };
}

export async function setCustomRoomIdAtomic(params: {
  roomId: string;
  actorUid: string;
  actorRole: AccountRole;
  customRoomCode: string;
}) {
  const isAppAdmin = params.actorRole === 'super_admin' || params.actorRole === 'admin';
  const check = await checkCustomRoomIdAvailability(params.customRoomCode, params.roomId);
  if (!check.available && !isAppAdmin) {
    throw new Error(check.reason || 'Room ID is unavailable.');
  }
  if (!check.normalized || check.normalized.length < 3) {
    throw new Error('Invalid custom Room ID.');
  }

  return db.transaction(async (tx) => {
    const [room] = await tx
      .select()
      .from(voiceRooms)
      .where(or(eq(voiceRooms.id, params.roomId), eq(voiceRooms.roomCode, params.roomId)))
      .for('update');
    if (!room) throw new Error('Voice room not found.');

    const isOwner = room.ownerUid === params.actorUid;
    if (!isOwner && !isAppAdmin) {
      throw new Error('Only the Room Owner or Super Admin can set a Custom Room ID.');
    }
    if (!isAppAdmin && Number(room.roomLevel || 1) < 30) {
      throw new Error('Custom Room ID unlocks permanently at Room Level 30.');
    }

    const [dup] = await tx
      .select({ id: voiceRooms.id })
      .from(voiceRooms)
      .where(sql`UPPER(${voiceRooms.roomCode}) = ${check.normalized}`)
      .limit(1);
    if (dup && dup.id !== room.id) {
      throw new Error('This Room ID is already in use by another room.');
    }

    const oldCode = room.roomCode;
    const now = new Date();
    const [updated] = await tx
      .update(voiceRooms)
      .set({
        roomCode: check.normalized,
        customRoomIdUpdatedAt: now,
        updatedAt: now,
      })
      .where(eq(voiceRooms.id, room.id))
      .returning();

    await tx.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      action: 'set_custom_room_id',
      targetType: 'voice_room',
      targetId: room.id,
      details: { oldCode, newCode: check.normalized, roomLevel: room.roomLevel },
    });

    return updated;
  });
}

// ---------- VIP FEATURE UNLOCKS & SERVER-WIDE VIP 7-18 NOTIFICATION ----------
export type VipFeatureUnlockKey =
  | 'customGifts2Monthly'
  | 'hideGuardList'
  | 'customGifts3Monthly'
  | 'create2PermanentRooms'
  | 'customFrame'
  | 'customOgPacketCover'
  | 'customRainCover'
  | 'globalMoments'
  | 'customTitleOnProfile'
  | 'customUserId'
  | 'vip20RoomProtection'
  | 'vip20DirectMicAccess'
  | 'vip20TopUpDiscount10';

export interface VipFeatureUnlockRuleRecord {
  key: VipFeatureUnlockKey;
  label: string;
  description: string;
  minVipLevel: number;
  enabled: boolean;
}

export async function getVipFeatureUnlocksConfig(): Promise<VipFeatureUnlockRuleRecord[]> {
  await ensureSeedData();
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'vip_feature_unlocks'))
    .limit(1);
  const rawList = Array.isArray((row?.value as { rules?: unknown } | null)?.rules)
    ? ((row?.value as { rules: Partial<VipFeatureUnlockRuleRecord>[] }).rules)
    : [];
  const byKey = new Map(rawList.map((r) => [String(r.key), r]));
  return DEFAULT_VIP_FEATURE_UNLOCKS_SEED.map((def) => {
    const custom = byKey.get(def.key);
    return {
      key: def.key as VipFeatureUnlockKey,
      label: custom?.label ? String(custom.label).slice(0, 64) : def.label,
      description: custom?.description ? String(custom.description).slice(0, 180) : def.description,
      minVipLevel:
        custom?.minVipLevel !== undefined
          ? Math.max(1, Math.min(20, Math.floor(Number(custom.minVipLevel))))
          : def.minVipLevel,
      enabled: custom?.enabled !== undefined ? Boolean(custom.enabled) : def.enabled,
    };
  });
}

export async function saveVipFeatureUnlocksConfig(params: {
  actorUid: string;
  actorRole: AccountRole;
  rules: Array<{ key: string; minVipLevel?: number; enabled?: boolean; label?: string; description?: string }>;
}) {
  const byKey = new Map(params.rules.map((r) => [String(r.key), r]));
  const clean: VipFeatureUnlockRuleRecord[] = DEFAULT_VIP_FEATURE_UNLOCKS_SEED.map((def) => {
    const inc = byKey.get(def.key);
    return {
      key: def.key as VipFeatureUnlockKey,
      label: inc?.label ? String(inc.label).trim().slice(0, 64) || def.label : def.label,
      description: inc?.description ? String(inc.description).trim().slice(0, 180) || def.description : def.description,
      minVipLevel:
        inc?.minVipLevel !== undefined
          ? Math.max(1, Math.min(20, Math.floor(Number(inc.minVipLevel))))
          : def.minVipLevel,
      enabled: inc?.enabled !== undefined ? Boolean(inc.enabled) : def.enabled,
    };
  });
  await db
    .insert(platformSettings)
    .values({ key: 'vip_feature_unlocks', value: { rules: clean }, updatedByUid: params.actorUid, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: { value: { rules: clean }, updatedByUid: params.actorUid, updatedAt: new Date() },
    });
  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    action: 'vip_feature_unlocks_updated',
    targetType: 'platform_settings',
    targetId: 'vip_feature_unlocks',
    details: { rules: clean.map((r) => ({ key: r.key, minVipLevel: r.minVipLevel, enabled: r.enabled })) },
  });
  return clean;
}

export async function isUserActiveVipLevel(userUid: string, minLevel: number): Promise<boolean> {
  if (!userUid) return false;
  const [vip] = await db
    .select({
      vipLevel: vipMemberships.vipLevel,
      vipStatus: vipMemberships.vipStatus,
      expiresAt: vipMemberships.expiresAt,
    })
    .from(vipMemberships)
    .where(eq(vipMemberships.userUid, userUid))
    .limit(1);
  if (!vip) return false;
  const isActive =
    vip.vipStatus === 'active' && (!vip.expiresAt || new Date(vip.expiresAt).getTime() > Date.now());
  return Boolean(isActive && Number(vip.vipLevel ?? 0) >= minLevel);
}

export async function getUserVipFeatureEntitlements(userUid: string) {
  const [rules, vipRows] = await Promise.all([
    getVipFeatureUnlocksConfig(),
    db.select().from(vipMemberships).where(eq(vipMemberships.userUid, userUid)).limit(1),
  ]);
  const vip = vipRows[0];
  const isActive =
    vip?.vipStatus === 'active' && (!vip.expiresAt || new Date(vip.expiresAt).getTime() > Date.now());
  const vipLevel = isActive ? Math.max(0, Number(vip?.vipLevel ?? 0)) : 0;
  const entitlements: Record<VipFeatureUnlockKey, boolean> = {
    customGifts2Monthly: false,
    hideGuardList: false,
    customGifts3Monthly: false,
    create2PermanentRooms: false,
    customFrame: false,
    customOgPacketCover: false,
    customRainCover: false,
    globalMoments: false,
    customTitleOnProfile: false,
    customUserId: false,
    vip20RoomProtection: false,
    vip20DirectMicAccess: false,
    vip20TopUpDiscount10: false,
  };
  for (const r of rules) {
    entitlements[r.key] = Boolean(r.enabled && isActive && vipLevel >= r.minVipLevel);
  }
  // Exact total monthly custom gift limit: VIP 16+ = 5 total (NOT 2 + 5), VIP 11-15 = 2 total, else 0
  const customGiftMonthlyLimit = entitlements.customGifts3Monthly
    ? 5
    : entitlements.customGifts2Monthly
      ? 2
      : 0;
  return { vipActive: isActive, vipLevel, rules, entitlements, customGiftMonthlyLimit };
}

export async function getVipServerNotificationConfig() {
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'vip_server_notification_config'))
    .limit(1);
  const val = (row?.value as Record<string, unknown> | null) || {};
  return {
    enabled: val.enabled !== undefined ? Boolean(val.enabled) : DEFAULT_VIP_SERVER_NOTIFY_CONFIG.enabled,
    minVipLevel: Math.max(
      1,
      Math.min(20, Math.floor(Number(val.minVipLevel ?? DEFAULT_VIP_SERVER_NOTIFY_CONFIG.minVipLevel)))
    ),
    maxVipLevel: Math.max(
      1,
      Math.min(20, Math.floor(Number(val.maxVipLevel ?? DEFAULT_VIP_SERVER_NOTIFY_CONFIG.maxVipLevel)))
    ),
    durationMs: Math.max(
      3000,
      Math.min(12000, Math.floor(Number(val.durationMs ?? DEFAULT_VIP_SERVER_NOTIFY_CONFIG.displayDurationMs)))
    ),
    animationAssetUrl:
      typeof val.animationAssetUrl === 'string' && val.animationAssetUrl ? val.animationAssetUrl : null,
  };
}

export async function saveVipServerNotificationConfig(params: {
  actorUid: string;
  actorRole: AccountRole;
  enabled?: boolean;
  minVipLevel?: number;
  maxVipLevel?: number;
  durationMs?: number;
  animationAssetUrl?: string | null;
}) {
  const cur = await getVipServerNotificationConfig();
  let animationAssetUrl = cur.animationAssetUrl;
  if (params.animationAssetUrl !== undefined) {
    const clean = params.animationAssetUrl ? String(params.animationAssetUrl).trim() : '';
    if (!clean) {
      animationAssetUrl = null;
    } else if (isSafeMediaReference(clean) && clean.length <= 2_500_000) {
      animationAssetUrl = clean;
    } else {
      throw new Error('Invalid VIP server notification animation URL.');
    }
  }
  const minVipLevel =
    params.minVipLevel !== undefined ? Math.max(1, Math.min(20, Math.floor(Number(params.minVipLevel)))) : cur.minVipLevel;
  const maxVipLevel =
    params.maxVipLevel !== undefined
      ? Math.max(minVipLevel, Math.min(20, Math.floor(Number(params.maxVipLevel))))
      : Math.max(minVipLevel, cur.maxVipLevel);
  const next = {
    enabled: params.enabled !== undefined ? Boolean(params.enabled) : cur.enabled,
    minVipLevel,
    maxVipLevel,
    durationMs:
      params.durationMs !== undefined
        ? Math.max(3000, Math.min(12000, Math.floor(Number(params.durationMs) || 6500)))
        : cur.durationMs,
    animationAssetUrl,
  };
  await db
    .insert(platformSettings)
    .values({
      key: 'vip_server_notification_config',
      value: next,
      updatedByUid: params.actorUid,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: { value: next, updatedByUid: params.actorUid, updatedAt: new Date() },
    });
  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    action: 'vip_server_notification_config_updated',
    targetType: 'platform_settings',
    targetId: 'vip_server_notification_config',
    details: next,
  });
  return next;
}

export async function maybeRecordVipUpgradeBroadcast(params: {
  userUid: string;
  fromLevel: number;
  toLevel: number;
}) {
  const cfg = await getVipServerNotificationConfig();
  if (!cfg.enabled) return null;
  const fromLevel = Math.max(0, Math.floor(Number(params.fromLevel || 0)));
  const toLevel = Math.max(0, Math.floor(Number(params.toLevel || 0)));
  if (toLevel <= fromLevel) return null;
  if (toLevel < cfg.minVipLevel || toLevel > cfg.maxVipLevel) return null;

  const eventKey = `vip-upgrade:${params.userUid}:lv${toLevel}`;
  const inserted = await db
    .insert(vipUpgradeBroadcasts)
    .values({
      eventKey,
      userUid: params.userUid,
      fromLevel,
      toLevel,
    })
    .onConflictDoNothing({ target: vipUpgradeBroadcasts.eventKey })
    .returning();

  if (inserted.length === 0) {
    return null;
  }

  const [full, vipCfgRows] = await Promise.all([
    getFullUserView(params.userUid, { bypassCache: true }),
    db.select().from(vipLevelConfigs).where(eq(vipLevelConfigs.level, toLevel)).limit(1),
  ]);
  if (!full) return null;
  const vipCfg = vipCfgRows[0];

  return {
    id: `vip-up-${inserted[0].id}`,
    eventKey,
    userUid: params.userUid,
    userId: full.publicId,
    publicId: full.publicId,
    userPublicId: full.publicId,
    username: full.name,
    userName: full.name,
    photoUrl: full.photoUrl || null,
    userPhotoUrl: full.photoUrl || null,
    fromLevel,
    toLevel,
    newVipLevel: toLevel,
    vipTitle: vipCfg?.title || `VIP ${toLevel}`,
    vipBadgeUrl: vipCfg?.badgeUrl || null,
    animationAssetUrl: cfg.animationAssetUrl || null,
    customBannerAssetUrl: cfg.animationAssetUrl || null,
    durationMs: cfg.durationMs,
    createdAt: new Date().toISOString(),
  };
}

// ---------- VIP 20 CUSTOM 5-DIGIT NUMERIC USER ID ----------
export function validateVip20NumericUserId(raw: string): { clean: string; error?: string } {
  const clean = String(raw || '').trim();
  if (!/^\d{5}$/.test(clean)) {
    return {
      clean,
      error: 'VIP 20 Custom User ID must be exactly 5 numeric digits (e.g. 00000, 11111, 10101).',
    };
  }
  return { clean };
}

export async function checkCustomUserIdAvailability(rawId: string, excludeUid?: string) {
  const { clean, error } = validateVip20NumericUserId(rawId);
  if (error) return { available: false, normalized: clean, reason: error };

  const [reserved] = await db
    .select({ publicId: reservedPublicIds.publicId })
    .from(reservedPublicIds)
    .where(sql`UPPER(${reservedPublicIds.publicId}) = ${clean}`)
    .limit(1);
  if (reserved) {
    return { available: false, normalized: clean, reason: 'This 5-digit User ID is reserved by OG VELOCITY.' };
  }

  const [existing] = await db
    .select({ uid: users.uid })
    .from(users)
    .where(sql`UPPER(${users.publicId}) = ${clean}`)
    .limit(1);
  if (existing && existing.uid !== excludeUid) {
    return { available: false, normalized: clean, reason: 'This 5-digit User ID is already taken.' };
  }
  return { available: true, normalized: clean, reason: null };
}

export async function setCustomUserIdAtomic(params: {
  userUid: string;
  actorRole: AccountRole;
  customUserId: string;
}) {
  const isAppAdmin = params.actorRole === 'super_admin' || params.actorRole === 'admin';
  if (!isAppAdmin) {
    const ent = await getUserVipFeatureEntitlements(params.userUid);
    if (!ent.entitlements.customUserId) {
      throw new Error('Active VIP 20 is required to set a Custom 5-Digit Numeric User ID.');
    }
  }
  const check = await checkCustomUserIdAvailability(params.customUserId, params.userUid);
  if (!check.available) {
    throw new Error(check.reason || 'This 5-digit User ID is not available.');
  }
  const oldPublicId = (await db.select({ publicId: users.publicId }).from(users).where(eq(users.uid, params.userUid)))[0]
    ?.publicId;
  await db
    .update(users)
    .set({ publicId: check.normalized, updatedAt: new Date() })
    .where(eq(users.uid, params.userUid));
  await db.insert(auditLogs).values({
    actorUid: params.userUid,
    actorRole: params.actorRole,
    action: 'vip_set_custom_user_id',
    targetType: 'user',
    targetId: params.userUid,
    details: { oldPublicId, newPublicId: check.normalized },
  });
  invalidateUserViewCache(params.userUid);
  return { publicId: check.normalized };
}

// ---------- VIP 17 ONE-TIME PERSONAL CUSTOM PROFILE FRAME ----------
export async function createVip17CustomProfileFrame(params: {
  userUid: string;
  actorRole: AccountRole;
  frameName: string;
  imageUrl: string;
  autoEquip?: boolean;
}) {
  const isAppAdmin = isAppAdminRole(params.actorRole);
  if (!isAppAdmin) {
    const ent = await getUserVipFeatureEntitlements(params.userUid);
    if (!ent.entitlements.customFrame) {
      throw new Error('Active VIP 17 or higher is required to customize your personal profile frame.');
    }
  }
  const cleanName = String(params.frameName || '').trim().slice(0, 36);
  if (cleanName.length < 2) {
    throw new Error('Frame name must be at least 2 characters.');
  }
  const cleanUrl = String(params.imageUrl || '').trim();
  if (!cleanUrl || !isSafeMediaReference(cleanUrl, false) || cleanUrl.length > 2_500_000) {
    throw new Error('Please upload a valid PNG/WEBP/JPG/GIF image (under 2.5MB) for your custom frame.');
  }

  const now = new Date();
  const customItemId = `frame-vip-custom-${params.userUid}`;

  const result = await db.transaction(async (tx) => {
    const [prof] = await tx
      .select()
      .from(profiles)
      .where(eq(profiles.userUid, params.userUid))
      .for('update');
    if (!prof) throw new Error('User profile not found.');
    if (prof.customFrameRedeemedAt && !isAppAdmin) {
      throw new Error(
        'Your VIP 17 One-Time Personal Custom Profile Frame has already been created. This privilege is strictly one-time per account.'
      );
    }

    await tx
      .insert(shopItems)
      .values({
        id: customItemId,
        name: cleanName,
        category: 'frame',
        priceCoins: 0,
        previewColor: '#F59E0B',
        description: `VIP 17 Exclusive Personal Custom Frame — Crafted for ${prof.displayName}`,
        imageUrl: cleanUrl,
        durationDays: null,
        active: false, // Exclusive personal frame — never purchasable by other users
        sortOrder: 999,
      })
      .onConflictDoUpdate({
        target: shopItems.id,
        set: {
          name: cleanName,
          imageUrl: cleanUrl,
          description: `VIP 17 Exclusive Personal Custom Frame — Crafted for ${prof.displayName}`,
          updatedAt: now,
        },
      });

    await tx
      .insert(userInventory)
      .values({
        userUid: params.userUid,
        itemId: customItemId,
        category: 'frame',
        quantity: 1,
        purchasedAt: now,
        expiresAt: null, // Permanent exclusive personal frame
      })
      .onConflictDoUpdate({
        target: [userInventory.userUid, userInventory.itemId],
        set: { purchasedAt: now, expiresAt: null, quantity: 1 },
      });

    await tx
      .update(profiles)
      .set({
        customFrameUrl: cleanUrl,
        customFrameName: cleanName,
        customFrameRedeemedAt: prof.customFrameRedeemedAt || now,
        ...(params.autoEquip !== false ? { equippedFrameId: customItemId } : {}),
        updatedAt: now,
      })
      .where(eq(profiles.userUid, params.userUid));

    await tx.insert(auditLogs).values({
      actorUid: params.userUid,
      actorRole: params.actorRole,
      action: 'vip17_custom_frame_created',
      targetType: 'profile',
      targetId: params.userUid,
      details: { itemId: customItemId, frameName: cleanName },
    });

    return { itemId: customItemId, frameName: cleanName, imageUrl: cleanUrl, redeemedAt: now.toISOString() };
  });

  invalidateUserViewCache(params.userUid);
  return result;
}

// ---------- VIP 18 CUSTOM OG PACKET COVER & RAIN RED PACKET DESIGN ----------
export async function saveVip18CustomPacketDesign(params: {
  userUid: string;
  actorRole: AccountRole;
  customOgPacketCoverUrl?: string | null;
  customRainPacketUrl?: string | null;
}) {
  const isAppAdmin = isAppAdminRole(params.actorRole);
  if (!isAppAdmin) {
    const ent = await getUserVipFeatureEntitlements(params.userUid);
    if (!ent.entitlements.customOgPacketCover && !ent.entitlements.customRainCover) {
      throw new Error('Active VIP 18 or higher is required to customize OG Packet & Rain designs.');
    }
  }
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (params.customOgPacketCoverUrl !== undefined) {
    const clean = params.customOgPacketCoverUrl ? String(params.customOgPacketCoverUrl).trim() : '';
    if (!clean) {
      patch.customOgPacketCoverUrl = null;
    } else if (isSafeMediaReference(clean, false) && clean.length <= 2_500_000) {
      patch.customOgPacketCoverUrl = clean;
    } else {
      throw new Error('Invalid custom OG Packet Cover image URL.');
    }
  }
  if (params.customRainPacketUrl !== undefined) {
    const clean = params.customRainPacketUrl ? String(params.customRainPacketUrl).trim() : '';
    if (!clean) {
      patch.customRainPacketUrl = null;
    } else if (isSafeMediaReference(clean, false) && clean.length <= 2_500_000) {
      patch.customRainPacketUrl = clean;
    } else {
      throw new Error('Invalid custom OG Packet Rain image URL.');
    }
  }

  await db.update(profiles).set(patch).where(eq(profiles.userUid, params.userUid));
  await db.insert(auditLogs).values({
    actorUid: params.userUid,
    actorRole: params.actorRole,
    action: 'vip18_custom_packet_design_updated',
    targetType: 'profile',
    targetId: params.userUid,
    details: {
      hasCover: Boolean(patch.customOgPacketCoverUrl),
      hasRain: Boolean(patch.customRainPacketUrl),
    },
  });
  invalidateUserViewCache(params.userUid);
  const [prof] = await db
    .select({
      customOgPacketCoverUrl: profiles.customOgPacketCoverUrl,
      customRainPacketUrl: profiles.customRainPacketUrl,
    })
    .from(profiles)
    .where(eq(profiles.userUid, params.userUid))
    .limit(1);
  return {
    customOgPacketCoverUrl: prof?.customOgPacketCoverUrl || null,
    customRainPacketUrl: prof?.customRainPacketUrl || null,
  };
}

// ---------- VIP 20 PERSONAL CUSTOM TITLE ----------
const FORBIDDEN_CUSTOM_TITLE_RE =
  /official|super\s*admin|app\s*admin|admin|moderator|staff|owner|system|support|og\s*velocity|velocity\s*official|developer|founder|ceo/i;
const VALID_TITLE_STYLES = new Set([
  'royal-gold',
  'neon-crimson',
  'cyber-cyan',
  'amethyst-glow',
  'obsidian-silver',
]);

export async function saveVip20PersonalCustomTitle(params: {
  userUid: string;
  actorRole: AccountRole;
  text: string | null;
  color?: string;
  style?: string;
}) {
  const isAppAdmin = isAppAdminRole(params.actorRole);
  if (!isAppAdmin) {
    const ent = await getUserVipFeatureEntitlements(params.userUid);
    if (!ent.entitlements.customTitleOnProfile) {
      throw new Error('Active VIP 20 is required to create a Personal Custom Title.');
    }
  }
  const cleanText = params.text ? String(params.text).trim().slice(0, 24) : '';
  if (!cleanText) {
    await db
      .update(profiles)
      .set({
        customVipTitleText: null,
        customVipTitleColor: null,
        customVipTitleStyle: null,
        updatedAt: new Date(),
      })
      .where(eq(profiles.userUid, params.userUid));
    invalidateUserViewCache(params.userUid);
    return null;
  }
  if (cleanText.length < 2) {
    throw new Error('Personal Custom Title must be 2–24 characters.');
  }
  if (!isSuperAdminRole(params.actorRole) && FORBIDDEN_CUSTOM_TITLE_RE.test(cleanText)) {
    throw new Error('Impersonation of Official, Admin, Super Admin, Moderator, or System titles is not allowed.');
  }
  const cleanColor = /^#[0-9A-Fa-f]{6}$/.test(String(params.color || '').trim())
    ? String(params.color).trim()
    : '#FBBF24';
  const cleanStyle = VALID_TITLE_STYLES.has(String(params.style || '').trim())
    ? String(params.style).trim()
    : 'royal-gold';

  await db
    .update(profiles)
    .set({
      customVipTitleText: cleanText,
      customVipTitleColor: cleanColor,
      customVipTitleStyle: cleanStyle,
      updatedAt: new Date(),
    })
    .where(eq(profiles.userUid, params.userUid));
  await db.insert(auditLogs).values({
    actorUid: params.userUid,
    actorRole: params.actorRole,
    action: 'vip20_custom_title_updated',
    targetType: 'profile',
    targetId: params.userUid,
    details: { text: cleanText, color: cleanColor, style: cleanStyle },
  });
  invalidateUserViewCache(params.userUid);
  return { text: cleanText, color: cleanColor, style: cleanStyle };
}

// ---------- VIP BENEFITS SUMMARY (FOR ME -> VIP BENEFITS & VIP LEVEL UP) ----------
export async function getUserVipBenefitsSummary(userUid: string, actorRole: AccountRole) {
  const [ent, profRows, myCustomGifts, myRooms] = await Promise.all([
    getUserVipFeatureEntitlements(userUid),
    db
      .select({
        hideGuardList: profiles.hideGuardList,
        customFrameUrl: profiles.customFrameUrl,
        customFrameName: profiles.customFrameName,
        customFrameRedeemedAt: profiles.customFrameRedeemedAt,
        customOgPacketCoverUrl: profiles.customOgPacketCoverUrl,
        customRainPacketUrl: profiles.customRainPacketUrl,
        customVipTitleText: profiles.customVipTitleText,
        customVipTitleColor: profiles.customVipTitleColor,
        customVipTitleStyle: profiles.customVipTitleStyle,
      })
      .from(profiles)
      .where(eq(profiles.userUid, userUid))
      .limit(1),
    getUserCustomGifts(userUid).catch(() => []),
    db
      .select({ id: voiceRooms.id, roomCode: voiceRooms.roomCode, title: voiceRooms.title, status: voiceRooms.status })
      .from(voiceRooms)
      .where(and(eq(voiceRooms.ownerUid, userUid), eq(voiceRooms.isOfficial, false), eq(voiceRooms.status, 'active'))),
  ]);

  const prof = profRows[0];
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
  const nextMonthReset = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0));
  const monthlyUsed = myCustomGifts.filter((g) => {
    const dt = g.createdAt ? new Date(g.createdAt) : null;
    return dt && dt.getTime() >= monthStart.getTime();
  }).length;
  const isAdmin = isAppAdminRole(actorRole);
  const monthlyLimit = isAdmin ? Math.max(5, ent.customGiftMonthlyLimit) : ent.customGiftMonthlyLimit;
  const monthlyRemaining = Math.max(0, monthlyLimit - monthlyUsed);
  const maxPermanentRooms = ent.entitlements.create2PermanentRooms || isAdmin ? 2 : 1;

  return {
    vipActive: ent.vipActive,
    vipLevel: ent.vipLevel,
    maxVipLevel: 20,
    entitlements: ent.entitlements,
    rules: ent.rules,
    customGifts: {
      monthlyLimit,
      monthlyUsed,
      monthlyRemaining,
      resetsAt: nextMonthReset.toISOString(),
      submissions: myCustomGifts.map((g) => ({
        id: g.id,
        name: g.name,
        cost: Number(g.cost),
        status: g.status,
        reviewNote: g.reviewNote || null,
        artworkUrl: g.artworkUrl || null,
        animationVideoUrl: g.animationVideoUrl || null,
        createdAt: g.createdAt ? new Date(g.createdAt).toISOString() : null,
      })),
    },
    guardListPrivacy: {
      unlocked: ent.entitlements.hideGuardList || isAdmin,
      hideGuardList: Boolean(prof?.hideGuardList),
    },
    permanentRooms: {
      maxRooms: maxPermanentRooms,
      ownedCount: myRooms.length,
      rooms: myRooms,
    },
    customFrame: {
      unlocked: ent.entitlements.customFrame || isAdmin,
      redeemed: Boolean(prof?.customFrameRedeemedAt),
      redeemedAt: prof?.customFrameRedeemedAt ? prof.customFrameRedeemedAt.toISOString() : null,
      frameId: prof?.customFrameRedeemedAt ? `frame-vip-custom-${userUid}` : null,
      frameName: prof?.customFrameName || null,
      imageUrl: prof?.customFrameUrl || null,
    },
    customPacketDesign: {
      unlocked: ent.entitlements.customOgPacketCover || ent.entitlements.customRainCover || isAdmin,
      customOgPacketCoverUrl: prof?.customOgPacketCoverUrl || null,
      customRainPacketUrl: prof?.customRainPacketUrl || null,
    },
    globalMoments: {
      unlocked: ent.entitlements.globalMoments || isAdmin,
    },
    vip20: {
      customTitleUnlocked: ent.entitlements.customTitleOnProfile || isAdmin,
      customTitle: prof?.customVipTitleText
        ? {
            text: prof.customVipTitleText,
            color: prof.customVipTitleColor || '#FBBF24',
            style: prof.customVipTitleStyle || 'royal-gold',
          }
        : null,
      customUserIdUnlocked: ent.entitlements.customUserId || isAdmin,
      roomProtectionActive: ent.entitlements.vip20RoomProtection,
      directMicAccessActive: ent.entitlements.vip20DirectMicAccess,
      topUpDiscount10Active: ent.entitlements.vip20TopUpDiscount10,
    },
  };
}

// ---------- ROOM & PRIVATE CHAT BUBBLE + ROOM ENTRY EFFECT RESOLVERS ----------
export async function resolveUserChatBubble(
  userUid: string,
  channel: 'room' | 'private'
): Promise<{
  bubbleId: string | null;
  bubbleUrl: string | null;
  bubbleStyle: string | null;
  bubbleColor: string | null;
}> {
  const [profRows, vipRows] = await Promise.all([
    db
      .select({
        equippedRoomBubbleId: profiles.equippedRoomBubbleId,
        equippedPrivateBubbleId: profiles.equippedPrivateBubbleId,
      })
      .from(profiles)
      .where(eq(profiles.userUid, userUid))
      .limit(1),
    db.select().from(vipMemberships).where(eq(vipMemberships.userUid, userUid)).limit(1),
  ]);
  const prof = profRows[0];
  const equippedId = channel === 'room' ? prof?.equippedRoomBubbleId : prof?.equippedPrivateBubbleId;

  if (equippedId) {
    const [inv] = await db
      .select({
        itemId: userInventory.itemId,
        expiresAt: userInventory.expiresAt,
      })
      .from(userInventory)
      .where(and(eq(userInventory.userUid, userUid), eq(userInventory.itemId, equippedId)))
      .limit(1);
    const valid = inv && (!inv.expiresAt || new Date(inv.expiresAt).getTime() > Date.now());
    if (valid) {
      const [item] = await db.select().from(shopItems).where(eq(shopItems.id, equippedId)).limit(1);
      if (item && item.active) {
        return {
          bubbleId: item.id,
          bubbleUrl: item.imageUrl || null,
          bubbleStyle: item.styleVariant || 'custom-shop',
          bubbleColor: item.previewColor || '#FBBF24',
        };
      }
    }
  }

  const vip = vipRows[0];
  const vipActive =
    vip?.vipStatus === 'active' && (!vip.expiresAt || new Date(vip.expiresAt).getTime() > Date.now());
  if (vipActive && Number(vip?.vipLevel ?? 0) > 0) {
    const [vipCfg] = await db
      .select()
      .from(vipLevelConfigs)
      .where(and(eq(vipLevelConfigs.level, Number(vip.vipLevel)), eq(vipLevelConfigs.enabled, true)))
      .limit(1);
    if (vipCfg) {
      const style = channel === 'room' ? vipCfg.roomChatBubbleStyle : vipCfg.privateChatBubbleStyle;
      const url = channel === 'room' ? vipCfg.roomChatBubbleUrl : vipCfg.privateChatBubbleUrl;
      if ((style && style !== 'default') || url) {
        return {
          bubbleId: `vip-${vipCfg.level}-${channel}-bubble`,
          bubbleUrl: url || null,
          bubbleStyle: style || 'royal-gold',
          bubbleColor: vipCfg.nameColor || '#FBBF24',
        };
      }
    }
  }

  return { bubbleId: null, bubbleUrl: null, bubbleStyle: null, bubbleColor: null };
}

export async function resolveUserRoomEntryEffect(userUid: string): Promise<{
  effectId: string;
  name: string;
  assetUrl: string | null;
  previewColor: string;
  styleVariant: string | null;
  durationMs: number;
} | null> {
  const [profRows, vipRows] = await Promise.all([
    db
      .select({ equippedEntryId: profiles.equippedEntryId })
      .from(profiles)
      .where(eq(profiles.userUid, userUid))
      .limit(1),
    db.select().from(vipMemberships).where(eq(vipMemberships.userUid, userUid)).limit(1),
  ]);
  const equippedEntryId = profRows[0]?.equippedEntryId;
  if (equippedEntryId) {
    const [inv] = await db
      .select({ itemId: userInventory.itemId, expiresAt: userInventory.expiresAt })
      .from(userInventory)
      .where(and(eq(userInventory.userUid, userUid), eq(userInventory.itemId, equippedEntryId)))
      .limit(1);
    const valid = inv && (!inv.expiresAt || new Date(inv.expiresAt).getTime() > Date.now());
    if (valid) {
      const [item] = await db.select().from(shopItems).where(eq(shopItems.id, equippedEntryId)).limit(1);
      if (item && item.active) {
        return {
          effectId: item.id,
          name: item.name,
          assetUrl: item.imageUrl || null,
          previewColor: item.previewColor || '#FBBF24',
          styleVariant: item.styleVariant || 'luxury-entry',
          durationMs: 4200,
        };
      }
    }
  }

  const vip = vipRows[0];
  const vipActive =
    vip?.vipStatus === 'active' && (!vip.expiresAt || new Date(vip.expiresAt).getTime() > Date.now());
  if (vipActive && Number(vip?.vipLevel ?? 0) > 0) {
    const [vipCfg] = await db
      .select()
      .from(vipLevelConfigs)
      .where(and(eq(vipLevelConfigs.level, Number(vip.vipLevel)), eq(vipLevelConfigs.enabled, true)))
      .limit(1);
    if (vipCfg?.roomEntryEffectId) {
      const [item] = await db.select().from(shopItems).where(eq(shopItems.id, vipCfg.roomEntryEffectId)).limit(1);
      if (item) {
        return {
          effectId: item.id,
          name: item.name,
          assetUrl: item.imageUrl || null,
          previewColor: item.previewColor || vipCfg.nameColor || '#FBBF24',
          styleVariant: item.styleVariant || 'vip-entry',
          durationMs: 4200,
        };
      }
    }
  }
  return null;
}

export async function listMasterTransactionAndRewardLogs(limit = 80) {
  const safeLimit = Math.max(10, Math.min(200, Math.floor(limit)));
  const [shopTx, vipUpgrades, rainSessions] = await Promise.all([
    db
      .select({
        txId: walletTransactions.txId,
        userUid: walletTransactions.userUid,
        type: walletTransactions.type,
        amount: walletTransactions.amount,
        balanceAfter: walletTransactions.balanceAfter,
        referenceType: walletTransactions.referenceType,
        referenceId: walletTransactions.referenceId,
        description: walletTransactions.description,
        createdAt: walletTransactions.createdAt,
      })
      .from(walletTransactions)
      .where(
        inArray(walletTransactions.type, [
          'shop_spend',
          'vip_bonus',
          'og_packet_claim',
          'og_packet_send',
          'og_packet_refund',
        ])
      )
      .orderBy(desc(walletTransactions.createdAt))
      .limit(safeLimit),
    db
      .select()
      .from(vipUpgradeBroadcasts)
      .orderBy(desc(vipUpgradeBroadcasts.createdAt))
      .limit(40),
    db
      .select()
      .from(ogPacketRainSessions)
      .orderBy(desc(ogPacketRainSessions.joinedAt))
      .limit(40),
  ]);

  const allUids = Array.from(
    new Set([
      ...shopTx.map((t) => t.userUid),
      ...vipUpgrades.map((v) => v.userUid),
      ...rainSessions.map((r) => r.userUid),
    ])
  ).filter(Boolean);
  const uidToPublic = allUids.length > 0 ? await mapUidsToPublicIds(allUids) : {};

  return {
    transactions: shopTx.map((t) => ({
      txId: t.txId,
      userId: uidToPublic[t.userUid] || t.userUid,
      type: t.type,
      amount: Number(t.amount),
      balanceAfter: Number(t.balanceAfter),
      referenceType: t.referenceType,
      referenceId: t.referenceId,
      description: t.description,
      createdAt: t.createdAt ? t.createdAt.toISOString() : new Date().toISOString(),
    })),
    vipBroadcasts: vipUpgrades.map((v) => ({
      id: v.id,
      userId: uidToPublic[v.userUid] || v.userUid,
      fromLevel: v.fromLevel,
      toLevel: v.toLevel,
      createdAt: v.createdAt ? v.createdAt.toISOString() : new Date().toISOString(),
    })),
    rainSessions: rainSessions.map((r) => ({
      id: r.id,
      packetId: r.packetId,
      userId: uidToPublic[r.userUid] || r.userUid,
      packetsGrabbed: r.packetsGrabbed,
      totalCoinsEarned: Number(r.totalCoinsEarned),
      finalized: r.finalized,
      joinedAt: r.joinedAt ? r.joinedAt.toISOString() : new Date().toISOString(),
    })),
  };
}









