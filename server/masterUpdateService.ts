import crypto from 'crypto';
import { and, asc, desc, eq, gte, inArray, lte, ne, or, sql } from 'drizzle-orm';
import { db, ensureTableWithAdminFallback, pool } from '../src/db/index.ts';
import {
  auditLogs,
  customTitles,
  gifts,
  giftServerHistory,
  groupMembers,
  notifications,
  ogPacketClaims,
  ogPacketEvents,
  ogPacketLogs,
  ogPacketPackages,
  ogPacketRainGrabs,
  ogPacketRainSessions,
  paymentOrders,
  platformSettings,
  profiles,
  roomParticipants,
  titleAssignmentHistory,
  userCustomTitles,
  userOgPacketBag,
  users,
  vipMemberships,
  voiceRooms,
  wallets,
  walletTransactions,
} from '../src/db/schema.ts';
import {
  CUSTOM_TITLE_DEFS,
  LEGACY_CUSTOM_TITLE_ALIASES,
  OG_PACKET_DEFAULT_PACKAGES,
} from '../src/data/zayroData.ts';
import {
  ensureUserWalletExists,
  getFullUserView,
  invalidateUserViewCache,
  isAppAdminRole,
  isUserActiveVipLevel,
  resolveUserByUidOrPublicId,
} from '../src/db/repository.ts';
import type {
  CustomTitleAssignmentHistoryItem,
  CustomTitleDefinition,
  GiftServerConfig,
  GiftServerHistoryRecord,
  OgPacketAdminConfig,
  OgPacketAdminLogRecord,
  OgPacketBagItem,
  OgPacketChatCardMeta,
  OgPacketClaimRecord,
  OgPacketContextType,
  OgPacketCoverStyle,
  OgPacketDetailView,
  OgPacketDistributionMode,
  OgPacketHistoryRecord,
  OgPacketPackage,
  OgPacketServerBannerEvent,
  OgPacketTop5Entry,
  UserCustomTitle,
} from '../src/types.ts';
import { formatCompactNumber } from '../src/utils/numberFormat.ts';

const GIFT_SERVER_CONFIG_KEY = 'gift_server_config';
const OG_PACKET_CONFIG_KEY = 'og_packet_config';

export const DEFAULT_GIFT_SERVER_CONFIG: GiftServerConfig = {
  globalEnabled: true,
  minCoinValue: 150_000,
  minComboQty: 1,
  bannerDurationMs: 3000,
  scrollSpeed: 'normal',
  customBannerAssetUrl: null,
  customFrameAssetUrl: null,
  disabledGiftIds: [],
  updatedByUid: null,
  updatedAt: null,
};

export const DEFAULT_OG_PACKET_CONFIG: OgPacketAdminConfig = {
  enabled: true,
  allowPersonalChat: true,
  allowGroupChat: true,
  allowVoiceRoom: true,
  allowCodePacket: true,
  allowRain: true,
  rainDurationSec: 10,
  rainPacketCount: 24,
  rainMinCoinsPerDrop: 0,
  rainMaxCoinsPerDrop: 0,
  rainAnimationAssetUrl: null,
  rainSpeed: 'normal',
  minPacketAmount: 2_000_000,
  maxPacketQuantity: 100,
  dailySendLimit: 50,
  defaultExpiryHours: 24,
  serverBannerEnabled: true,
  serverBannerMinCoins: 2_000_000,
  serverBannerDurationMs: 8500,
  serverBannerScrollSpeed: 'normal',
  showTop5Grabbers: true,
  customBannerAssetUrl: null,
  customEnvelopeAssetUrl: null,
  updatedByUid: null,
  updatedAt: null,
};

// =============================================================================
// RUNTIME BOOTSTRAP & SEEDING (IDEMPOTENT)
// =============================================================================
let masterBootstrapPromise: Promise<void> | null = null;

export async function ensureMasterUpdateTablesAndSeeds(): Promise<void> {
  if (masterBootstrapPromise) return masterBootstrapPromise;
  masterBootstrapPromise = (async () => {
    await ensureTableWithAdminFallback(
      'custom_titles',
      `CREATE TABLE IF NOT EXISTS public.custom_titles (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        image_url TEXT NOT NULL,
        enabled BOOLEAN NOT NULL DEFAULT true,
        is_system BOOLEAN NOT NULL DEFAULT false,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_by_uid TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );`
    );

    await ensureTableWithAdminFallback(
      'user_custom_titles',
      `CREATE TABLE IF NOT EXISTS public.user_custom_titles (
        id SERIAL PRIMARY KEY NOT NULL,
        user_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
        title_id TEXT NOT NULL REFERENCES public.custom_titles(id) ON DELETE CASCADE,
        active BOOLEAN NOT NULL DEFAULT true,
        expires_at TIMESTAMPTZ,
        assigned_by_uid TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (user_uid, title_id)
      );`
    );

    await ensureTableWithAdminFallback(
      'title_assignment_history',
      `CREATE TABLE IF NOT EXISTS public.title_assignment_history (
        id SERIAL PRIMARY KEY NOT NULL,
        target_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
        title_id TEXT NOT NULL,
        title_name TEXT NOT NULL,
        action TEXT NOT NULL,
        expires_at TIMESTAMPTZ,
        actor_uid TEXT,
        note TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );`
    );

    await ensureTableWithAdminFallback(
      'gift_server_history',
      `CREATE TABLE IF NOT EXISTS public.gift_server_history (
        id SERIAL PRIMARY KEY NOT NULL,
        tx_id TEXT NOT NULL,
        room_id TEXT,
        room_code TEXT,
        room_title TEXT,
        sender_uid TEXT NOT NULL,
        sender_name TEXT NOT NULL,
        recipient_uid TEXT NOT NULL,
        recipient_name TEXT NOT NULL,
        gift_id TEXT NOT NULL,
        gift_name TEXT NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 1,
        coins_spent BIGINT NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );`
    );

    await ensureTableWithAdminFallback(
      'og_packet_packages',
      `CREATE TABLE IF NOT EXISTS public.og_packet_packages (
        id TEXT PRIMARY KEY NOT NULL,
        label TEXT NOT NULL,
        coins_amount BIGINT NOT NULL,
        price_inr INTEGER NOT NULL,
        cover_image_url TEXT,
        active BOOLEAN NOT NULL DEFAULT true,
        sort_order INTEGER NOT NULL DEFAULT 0,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );`
    );

    await ensureTableWithAdminFallback(
      'user_og_packet_bag',
      `CREATE TABLE IF NOT EXISTS public.user_og_packet_bag (
        id SERIAL PRIMARY KEY NOT NULL,
        user_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
        package_id TEXT NOT NULL,
        coins_amount BIGINT NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 0,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (user_uid, package_id)
      );`
    );

    await ensureTableWithAdminFallback(
      'og_packet_events',
      `CREATE TABLE IF NOT EXISTS public.og_packet_events (
        id TEXT PRIMARY KEY NOT NULL,
        packet_type TEXT NOT NULL,
        sender_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
        target_uid TEXT,
        group_id TEXT,
        room_id TEXT,
        room_code TEXT,
        room_title TEXT,
        is_public_room BOOLEAN NOT NULL DEFAULT false,
        package_id TEXT NOT NULL,
        total_coins BIGINT NOT NULL,
        remaining_coins BIGINT NOT NULL,
        total_qty INTEGER NOT NULL DEFAULT 1,
        claimed_qty INTEGER NOT NULL DEFAULT 0,
        distribution_mode TEXT NOT NULL DEFAULT 'random',
        blessing TEXT NOT NULL DEFAULT 'Time to celebrate!',
        cover_style TEXT NOT NULL DEFAULT 'default',
        countdown_sec INTEGER NOT NULL DEFAULT 10,
        rain_starts_at TIMESTAMPTZ,
        rain_duration_sec INTEGER NOT NULL DEFAULT 10,
        global_notify BOOLEAN NOT NULL DEFAULT false,
        redeem_code TEXT UNIQUE,
        status TEXT NOT NULL DEFAULT 'active',
        refunded_coins BIGINT NOT NULL DEFAULT 0,
        top5_broadcasted BOOLEAN NOT NULL DEFAULT false,
        expires_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );`
    );

    await ensureTableWithAdminFallback(
      'og_packet_claims',
      `CREATE TABLE IF NOT EXISTS public.og_packet_claims (
        id SERIAL PRIMARY KEY NOT NULL,
        packet_id TEXT NOT NULL REFERENCES public.og_packet_events(id) ON DELETE CASCADE,
        claimer_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
        coins_claimed BIGINT NOT NULL,
        is_lucky BOOLEAN NOT NULL DEFAULT false,
        claimed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (packet_id, claimer_uid)
      );`
    );

    await ensureTableWithAdminFallback(
      'og_packet_logs',
      `CREATE TABLE IF NOT EXISTS public.og_packet_logs (
        id SERIAL PRIMARY KEY NOT NULL,
        event_type TEXT NOT NULL,
        packet_id TEXT,
        user_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
        package_id TEXT,
        coins_amount BIGINT NOT NULL DEFAULT 0,
        detail TEXT,
        suspicious_flag BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );`
    );

    // Ensure all 28 new titles exist in custom_titles & migrate legacy system paths
    for (let i = 0; i < CUSTOM_TITLE_DEFS.length; i++) {
      const def = CUSTOM_TITLE_DEFS[i];
      await db
        .insert(customTitles)
        .values({
          id: def.id,
          name: def.label,
          imageUrl: def.imageUrl,
          enabled: true,
          isSystem: true,
          sortOrder: i + 1,
        })
        .onConflictDoUpdate({
          target: customTitles.id,
          set: {
            isSystem: true,
            // Refresh legacy cutout paths to new /assets/titles/ PNG assets automatically
            imageUrl: sql`CASE WHEN ${customTitles.imageUrl} LIKE '/assets/cutouts/titles/%' THEN ${def.imageUrl} ELSE ${customTitles.imageUrl} END`,
            updatedAt: new Date(),
          },
        });
    }

    // Safely migrate legacy single-title assignments on users -> user_custom_titles
    const usersWithLegacy = await db
      .select({
        uid: users.uid,
        customTitleId: users.customTitleId,
        customTitleExpiresAt: users.customTitleExpiresAt,
        customTitleAssignedBy: users.customTitleAssignedBy,
      })
      .from(users)
      .where(sql`${users.customTitleId} IS NOT NULL AND ${users.customTitleId} <> ''`);

    for (const u of usersWithLegacy) {
      const raw = String(u.customTitleId || '').trim().toLowerCase();
      const mapped = LEGACY_CUSTOM_TITLE_ALIASES[raw] || raw;
      if (!mapped) continue;
      if (mapped !== raw) {
        await db
          .update(users)
          .set({ customTitleId: mapped })
          .where(eq(users.uid, u.uid))
          .catch(() => {});
      }
      const [existsCat] = await db
        .select({ id: customTitles.id })
        .from(customTitles)
        .where(eq(customTitles.id, mapped))
        .limit(1);
      if (!existsCat) continue;
      const notExpired =
        !u.customTitleExpiresAt || new Date(u.customTitleExpiresAt).getTime() > Date.now();
      if (!notExpired) continue;
      await db
        .insert(userCustomTitles)
        .values({
          userUid: u.uid,
          titleId: mapped,
          active: true,
          expiresAt: u.customTitleExpiresAt || null,
          assignedByUid: u.customTitleAssignedBy || 'migration',
        })
        .onConflictDoNothing();
    }

    // Seed OG Packet Packages if empty
    const existingPkgs = await db.select({ id: ogPacketPackages.id }).from(ogPacketPackages).limit(1);
    if (existingPkgs.length === 0) {
      for (const pkg of OG_PACKET_DEFAULT_PACKAGES) {
        await db
          .insert(ogPacketPackages)
          .values({
            id: pkg.id,
            label: pkg.label,
            coinsAmount: pkg.coinsAmount,
            priceInr: pkg.priceInr,
            coverImageUrl: pkg.coverImageUrl || '/assets/packets/og_packet_default.png',
            active: true,
            sortOrder: pkg.sortOrder,
          })
          .onConflictDoNothing();
      }
    }

    // Seed default platform settings
    await db
      .insert(platformSettings)
      .values({
        key: GIFT_SERVER_CONFIG_KEY,
        value: DEFAULT_GIFT_SERVER_CONFIG as unknown as Record<string, unknown>,
      })
      .onConflictDoNothing();

    await db
      .insert(platformSettings)
      .values({
        key: OG_PACKET_CONFIG_KEY,
        value: DEFAULT_OG_PACKET_CONFIG as unknown as Record<string, unknown>,
      })
      .onConflictDoNothing();
  })().catch((err) => {
    masterBootstrapPromise = null;
    console.warn('Master update bootstrap warning:', err instanceof Error ? err.message : err);
  });

  return masterBootstrapPromise;
}

// =============================================================================
// 1. MULTI-TITLE CATALOG, ASSIGNMENT & HISTORY SERVICE
// =============================================================================
export async function listCustomTitlesCatalog(opts?: {
  includeDisabled?: boolean;
}): Promise<CustomTitleDefinition[]> {
  await ensureMasterUpdateTablesAndSeeds();
  const rows = await db
    .select()
    .from(customTitles)
    .orderBy(asc(customTitles.sortOrder), asc(customTitles.name));

  return rows
    .filter((r) => (opts?.includeDisabled ? true : r.enabled))
    .map((r) => ({
      id: r.id,
      name: r.name,
      imageUrl: r.imageUrl,
      enabled: r.enabled,
      isSystem: r.isSystem,
      sortOrder: r.sortOrder,
      createdAt: r.createdAt?.toISOString() ?? null,
      updatedAt: r.updatedAt?.toISOString() ?? null,
    }));
}

export async function getUsersActiveCustomTitlesMap(
  userUids: string[]
): Promise<Record<string, UserCustomTitle[]>> {
  const uniqueUids = Array.from(new Set(userUids.filter(Boolean)));
  if (uniqueUids.length === 0) return {};
  await ensureMasterUpdateTablesAndSeeds();
  const nowMs = Date.now();

  const rows = await db
    .select({
      userUid: userCustomTitles.userUid,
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
    .where(and(inArray(userCustomTitles.userUid, uniqueUids), eq(userCustomTitles.active, true)))
    .orderBy(asc(customTitles.sortOrder), desc(userCustomTitles.createdAt));

  const map: Record<string, UserCustomTitle[]> = {};
  for (const r of rows) {
    if (!r.enabled) continue;
    if (r.expiresAt && new Date(r.expiresAt).getTime() <= nowMs) continue;
    if (!map[r.userUid]) map[r.userUid] = [];
    map[r.userUid].push({
      id: r.titleId,
      titleId: r.titleId,
      label: r.name,
      imageUrl: r.imageUrl,
      expiresAt: r.expiresAt ? new Date(r.expiresAt).toISOString() : null,
      assignedAt: r.createdAt ? new Date(r.createdAt).toISOString() : null,
      assignedBy: r.assignedByUid ?? null,
      active: true,
    });
  }
  return map;
}

export async function getUserActiveCustomTitles(userUid: string): Promise<UserCustomTitle[]> {
  const map = await getUsersActiveCustomTitlesMap([userUid]);
  return map[userUid] || [];
}

export async function createCustomTitleCatalogItem(params: {
  name: string;
  imageUrl: string;
  enabled?: boolean;
  actorUid: string;
}): Promise<CustomTitleDefinition> {
  await ensureMasterUpdateTablesAndSeeds();
  const cleanName = params.name.trim();
  const cleanImg = params.imageUrl.trim();
  if (!cleanName || cleanName.length > 40) {
    throw new Error('Title name must be between 1 and 40 characters.');
  }
  if (!cleanImg) {
    throw new Error('Title graphic image is required.');
  }
  const slugBase = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 28) || 'custom_title';
  const id = `${slugBase}_${crypto.randomBytes(3).toString('hex')}`;

  const [maxRow] = await db
    .select({ maxSort: sql<number>`COALESCE(MAX(${customTitles.sortOrder}), 28)` })
    .from(customTitles);
  const sortOrder = Number(maxRow?.maxSort ?? 28) + 1;

  const [created] = await db
    .insert(customTitles)
    .values({
      id,
      name: cleanName.toUpperCase(),
      imageUrl: cleanImg,
      enabled: params.enabled !== false,
      isSystem: false,
      sortOrder,
      createdByUid: params.actorUid,
    })
    .returning();

  return {
    id: created.id,
    name: created.name,
    imageUrl: created.imageUrl,
    enabled: created.enabled,
    isSystem: created.isSystem,
    sortOrder: created.sortOrder,
    createdAt: created.createdAt.toISOString(),
    updatedAt: created.updatedAt.toISOString(),
  };
}

export async function updateCustomTitleCatalogItem(params: {
  id: string;
  name?: string;
  imageUrl?: string;
  enabled?: boolean;
  sortOrder?: number;
}): Promise<CustomTitleDefinition> {
  await ensureMasterUpdateTablesAndSeeds();
  const [existing] = await db
    .select()
    .from(customTitles)
    .where(eq(customTitles.id, params.id))
    .limit(1);
  if (!existing) throw new Error('Title not found.');

  const updates: Partial<typeof customTitles.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (typeof params.name === 'string' && params.name.trim()) {
    updates.name = params.name.trim().toUpperCase().slice(0, 40);
  }
  if (typeof params.imageUrl === 'string' && params.imageUrl.trim()) {
    updates.imageUrl = params.imageUrl.trim();
  }
  if (typeof params.enabled === 'boolean') {
    updates.enabled = params.enabled;
  }
  if (typeof params.sortOrder === 'number' && Number.isFinite(params.sortOrder)) {
    updates.sortOrder = Math.max(0, Math.round(params.sortOrder));
  }

  const [updated] = await db
    .update(customTitles)
    .set(updates)
    .where(eq(customTitles.id, params.id))
    .returning();

  // Invalidate cached views for any users holding this title
  const holders = await db
    .select({ userUid: userCustomTitles.userUid })
    .from(userCustomTitles)
    .where(eq(userCustomTitles.titleId, params.id));
  for (const h of holders) invalidateUserViewCache(h.userUid);

  return {
    id: updated.id,
    name: updated.name,
    imageUrl: updated.imageUrl,
    enabled: updated.enabled,
    isSystem: updated.isSystem,
    sortOrder: updated.sortOrder,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  };
}

export async function deleteCustomTitleCatalogItem(id: string): Promise<void> {
  await ensureMasterUpdateTablesAndSeeds();
  const [existing] = await db
    .select()
    .from(customTitles)
    .where(eq(customTitles.id, id))
    .limit(1);
  if (!existing) throw new Error('Title not found.');

  const activeHolders = await db
    .select({ id: userCustomTitles.id, expiresAt: userCustomTitles.expiresAt })
    .from(userCustomTitles)
    .where(and(eq(userCustomTitles.titleId, id), eq(userCustomTitles.active, true)));

  const nowMs = Date.now();
  const stillActive = activeHolders.some(
    (h) => !h.expiresAt || new Date(h.expiresAt).getTime() > nowMs
  );
  if (stillActive) {
    throw new Error('Cannot delete an active title that is currently assigned to users. Remove it from users first or disable it.');
  }

  await db.delete(customTitles).where(eq(customTitles.id, id));
}

function computeTitleExpiryDate(
  duration?: string | null,
  customExpiresAt?: string | null
): Date | null {
  if (customExpiresAt && String(customExpiresAt).trim()) {
    const d = new Date(customExpiresAt);
    if (Number.isNaN(d.getTime()) || d.getTime() <= Date.now()) {
      throw new Error('Expiry date must be a valid future date.');
    }
    return d;
  }
  const dur = (duration || 'permanent').toLowerCase();
  const nowMs = Date.now();
  if (dur === '1d') return new Date(nowMs + 1 * 86_400_000);
  if (dur === '3d') return new Date(nowMs + 3 * 86_400_000);
  if (dur === '7d') return new Date(nowMs + 7 * 86_400_000);
  if (dur === '15d') return new Date(nowMs + 15 * 86_400_000);
  if (dur === '30d') return new Date(nowMs + 30 * 86_400_000);
  if (dur === 'permanent' || dur === '') return null;
  throw new Error('Invalid duration specified.');
}

export async function assignCustomTitlesBulk(params: {
  actorUid: string;
  actorRole: string;
  targetIdentifiers: string[];
  titleIds: string[];
  duration?: string;
  expiresAt?: string | null;
  replaceExisting?: boolean;
  note?: string;
}): Promise<{
  assignedCount: number;
  updatedUsers: Array<{ uid: string; publicId: string; customTitles: UserCustomTitle[] }>;
}> {
  await ensureMasterUpdateTablesAndSeeds();
  const targetList = Array.from(new Set(params.targetIdentifiers.map((t) => String(t).trim()).filter(Boolean)));
  const titleList = Array.from(new Set(params.titleIds.map((t) => String(t).trim().toLowerCase()).filter(Boolean)));
  if (targetList.length === 0) throw new Error('Select at least one target user.');
  if (titleList.length === 0 && !params.replaceExisting) {
    throw new Error('Select at least one title.');
  }

  const catalogRows =
    titleList.length > 0
      ? await db
          .select()
          .from(customTitles)
          .where(inArray(customTitles.id, titleList))
      : [];
  const catalogById = new Map(catalogRows.map((c) => [c.id, c]));
  for (const tid of titleList) {
    const cat = catalogById.get(tid);
    if (!cat) throw new Error(`Title "${tid}" does not exist.`);
    if (!cat.enabled) throw new Error(`Title "${cat.name}" is currently disabled.`);
  }

  const expiresAtDate = computeTitleExpiryDate(params.duration, params.expiresAt);
  const resolvedUsers: Array<{ uid: string; publicId: string }> = [];
  for (const ident of targetList) {
    const r = await resolveUserByUidOrPublicId(ident);
    if (!r) throw new Error(`User "${ident}" not found.`);
    resolvedUsers.push({ uid: r.uid, publicId: r.publicId });
  }

  const now = new Date();
  let assignedCount = 0;

  await db.transaction(async (tx) => {
    for (const u of resolvedUsers) {
      if (params.replaceExisting) {
        const existingActive = await tx
          .select({ titleId: userCustomTitles.titleId })
          .from(userCustomTitles)
          .where(and(eq(userCustomTitles.userUid, u.uid), eq(userCustomTitles.active, true)));

        for (const oldRow of existingActive) {
          if (!titleList.includes(oldRow.titleId)) {
            await tx
              .update(userCustomTitles)
              .set({ active: false, updatedAt: now })
              .where(and(eq(userCustomTitles.userUid, u.uid), eq(userCustomTitles.titleId, oldRow.titleId)));
            await tx.insert(titleAssignmentHistory).values({
              targetUid: u.uid,
              titleId: oldRow.titleId,
              titleName: catalogById.get(oldRow.titleId)?.name || oldRow.titleId.toUpperCase(),
              action: 'removed',
              expiresAt: null,
              actorUid: params.actorUid,
              note: params.note || 'Replaced by Super Admin',
            });
          }
        }
      }

      for (const tid of titleList) {
        const cat = catalogById.get(tid)!;
        await tx
          .insert(userCustomTitles)
          .values({
            userUid: u.uid,
            titleId: tid,
            active: true,
            expiresAt: expiresAtDate,
            assignedByUid: params.actorUid,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: [userCustomTitles.userUid, userCustomTitles.titleId],
            set: {
              active: true,
              expiresAt: expiresAtDate,
              assignedByUid: params.actorUid,
              updatedAt: now,
            },
          });

        await tx.insert(titleAssignmentHistory).values({
          targetUid: u.uid,
          titleId: tid,
          titleName: cat.name,
          action: 'assigned',
          expiresAt: expiresAtDate,
          actorUid: params.actorUid,
          note: params.note || null,
        });
        assignedCount += 1;
      }

      // Sync primary legacy column on users table for backward compatibility
      const primaryTid = titleList[0] ?? null;
      await tx
        .update(users)
        .set({
          customTitleId: primaryTid,
          customTitleExpiresAt: primaryTid ? expiresAtDate : null,
          customTitleAssignedBy: primaryTid ? params.actorUid : null,
          customTitleAssignedAt: primaryTid ? now : null,
          updatedAt: now,
        })
        .where(eq(users.uid, u.uid));

      if (titleList.length > 0) {
        const names = titleList.map((id) => catalogById.get(id)!.name).join(', ');
        await tx.insert(notifications).values({
          userUid: u.uid,
          type: 'system',
          title: titleList.length > 1 ? 'Profile Titles Assigned!' : 'Profile Title Assigned!',
          body: `Super Admin assigned ${names} to your profile (${
            expiresAtDate ? `expires ${expiresAtDate.toLocaleDateString()}` : 'Permanent'
          }).`,
        });
      }
    }

    await tx.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      action: 'super_admin_assign_titles',
      targetType: 'user_titles',
      targetId: resolvedUsers.map((u) => u.publicId).join(',').slice(0, 120),
      details: {
        titleIds: titleList,
        targetCount: resolvedUsers.length,
        expiresAt: expiresAtDate ? expiresAtDate.toISOString() : null,
      },
    });
  });

  const updatedUsers: Array<{ uid: string; publicId: string; customTitles: UserCustomTitle[] }> = [];
  for (const u of resolvedUsers) {
    invalidateUserViewCache(u.uid);
    const activeTitles = await getUserActiveCustomTitles(u.uid);
    updatedUsers.push({ uid: u.uid, publicId: u.publicId, customTitles: activeTitles });
  }
  return { assignedCount, updatedUsers };
}

export async function removeCustomTitleFromUser(params: {
  actorUid: string;
  actorRole: string;
  targetIdentifier: string;
  titleId?: string | null; // omit to remove all active titles
  note?: string;
}) {
  await ensureMasterUpdateTablesAndSeeds();
  const resolved = await resolveUserByUidOrPublicId(params.targetIdentifier);
  if (!resolved) throw new Error('User not found.');
  const now = new Date();
  const cleanTitleId = params.titleId ? params.titleId.trim().toLowerCase() : null;

  await db.transaction(async (tx) => {
    const existing = await tx
      .select({
        titleId: userCustomTitles.titleId,
        name: customTitles.name,
      })
      .from(userCustomTitles)
      .leftJoin(customTitles, eq(userCustomTitles.titleId, customTitles.id))
      .where(
        and(
          eq(userCustomTitles.userUid, resolved.uid),
          eq(userCustomTitles.active, true),
          ...(cleanTitleId ? [eq(userCustomTitles.titleId, cleanTitleId)] : [])
        )
      );

    if (cleanTitleId) {
      await tx
        .update(userCustomTitles)
        .set({ active: false, updatedAt: now })
        .where(and(eq(userCustomTitles.userUid, resolved.uid), eq(userCustomTitles.titleId, cleanTitleId)));
    } else {
      await tx
        .update(userCustomTitles)
        .set({ active: false, updatedAt: now })
        .where(eq(userCustomTitles.userUid, resolved.uid));
    }

    for (const row of existing) {
      await tx.insert(titleAssignmentHistory).values({
        targetUid: resolved.uid,
        titleId: row.titleId,
        titleName: row.name || row.titleId.toUpperCase(),
        action: 'removed',
        expiresAt: null,
        actorUid: params.actorUid,
        note: params.note || 'Removed by Super Admin',
      });
    }

    const remaining = await tx
      .select({
        titleId: userCustomTitles.titleId,
        expiresAt: userCustomTitles.expiresAt,
      })
      .from(userCustomTitles)
      .where(and(eq(userCustomTitles.userUid, resolved.uid), eq(userCustomTitles.active, true)))
      .limit(1);
    const nextPrimary = remaining[0];
    await tx
      .update(users)
      .set({
        customTitleId: nextPrimary?.titleId ?? null,
        customTitleExpiresAt: nextPrimary?.expiresAt ?? null,
        customTitleAssignedBy: nextPrimary ? params.actorUid : null,
        customTitleAssignedAt: nextPrimary ? now : null,
        updatedAt: now,
      })
      .where(eq(users.uid, resolved.uid));
  });

  invalidateUserViewCache(resolved.uid);
  const customTitlesAfter = await getUserActiveCustomTitles(resolved.uid);
  return {
    targetUid: resolved.uid,
    targetPublicId: resolved.publicId,
    customTitles: customTitlesAfter,
  };
}

export async function listTitleAssignmentHistory(opts?: {
  targetIdentifier?: string;
  limit?: number;
}): Promise<CustomTitleAssignmentHistoryItem[]> {
  await ensureMasterUpdateTablesAndSeeds();
  let filterUid: string | null = null;
  if (opts?.targetIdentifier) {
    const r = await resolveUserByUidOrPublicId(opts.targetIdentifier);
    if (!r) return [];
    filterUid = r.uid;
  }

  const rows = await db
    .select({
      id: titleAssignmentHistory.id,
      targetUid: titleAssignmentHistory.targetUid,
      titleId: titleAssignmentHistory.titleId,
      titleName: titleAssignmentHistory.titleName,
      action: titleAssignmentHistory.action,
      expiresAt: titleAssignmentHistory.expiresAt,
      actorUid: titleAssignmentHistory.actorUid,
      note: titleAssignmentHistory.note,
      createdAt: titleAssignmentHistory.createdAt,
    })
    .from(titleAssignmentHistory)
    .where(filterUid ? eq(titleAssignmentHistory.targetUid, filterUid) : undefined)
    .orderBy(desc(titleAssignmentHistory.createdAt))
    .limit(Math.max(10, Math.min(200, opts?.limit ?? 80)));

  const uidSet = new Set<string>();
  for (const r of rows) {
    uidSet.add(r.targetUid);
    if (r.actorUid) uidSet.add(r.actorUid);
  }
  const allUids = Array.from(uidSet);
  const [userRows, profileRows] =
    allUids.length > 0
      ? await Promise.all([
          db.select({ uid: users.uid, publicId: users.publicId }).from(users).where(inArray(users.uid, allUids)),
          db.select({ userUid: profiles.userUid, displayName: profiles.displayName }).from(profiles).where(inArray(profiles.userUid, allUids)),
        ])
      : [[], []];
  const pubMap = new Map(userRows.map((u) => [u.uid, u.publicId]));
  const nameMap = new Map(profileRows.map((p) => [p.userUid, p.displayName]));

  return rows.map((r) => ({
    id: r.id,
    targetUid: r.targetUid,
    targetPublicId: pubMap.get(r.targetUid) || r.targetUid,
    targetName: nameMap.get(r.targetUid) || 'User',
    titleId: r.titleId,
    titleName: r.titleName,
    action: r.action,
    expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
    actorUid: r.actorUid || null,
    actorName: r.actorUid ? nameMap.get(r.actorUid) || pubMap.get(r.actorUid) || 'Super Admin' : 'System',
    note: r.note || null,
    createdAt: r.createdAt.toISOString(),
  }));
}

// =============================================================================
// 2. GIFT SERVER NOTIFICATION MANAGEMENT & FILTERING
// =============================================================================
export async function getGiftServerConfig(): Promise<GiftServerConfig> {
  await ensureMasterUpdateTablesAndSeeds();
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, GIFT_SERVER_CONFIG_KEY))
    .limit(1);
  const raw = (row?.value || {}) as Partial<GiftServerConfig>;
  return {
    globalEnabled: raw.globalEnabled !== false,
    minCoinValue: Math.max(0, Number(raw.minCoinValue ?? DEFAULT_GIFT_SERVER_CONFIG.minCoinValue)),
    minComboQty: Math.max(1, Number(raw.minComboQty ?? DEFAULT_GIFT_SERVER_CONFIG.minComboQty)),
    bannerDurationMs: Math.max(2000, Math.min(20000, Number(raw.bannerDurationMs ?? 3000))),
    scrollSpeed:
      raw.scrollSpeed === 'slow' || raw.scrollSpeed === 'fast' ? raw.scrollSpeed : 'normal',
    customBannerAssetUrl: raw.customBannerAssetUrl || null,
    customFrameAssetUrl: raw.customFrameAssetUrl || null,
    disabledGiftIds: Array.isArray(raw.disabledGiftIds) ? raw.disabledGiftIds.map(String) : [],
    updatedByUid: raw.updatedByUid || null,
    updatedAt: raw.updatedAt || null,
  };
}

export async function updateGiftServerConfig(
  patch: Partial<GiftServerConfig>,
  adminUid: string
): Promise<GiftServerConfig> {
  const current = await getGiftServerConfig();
  const next: GiftServerConfig = {
    globalEnabled: typeof patch.globalEnabled === 'boolean' ? patch.globalEnabled : current.globalEnabled,
    minCoinValue:
      typeof patch.minCoinValue === 'number' && Number.isFinite(patch.minCoinValue)
        ? Math.max(0, Math.round(patch.minCoinValue))
        : current.minCoinValue,
    minComboQty:
      typeof patch.minComboQty === 'number' && Number.isFinite(patch.minComboQty)
        ? Math.max(1, Math.round(patch.minComboQty))
        : current.minComboQty,
    bannerDurationMs:
      typeof patch.bannerDurationMs === 'number' && Number.isFinite(patch.bannerDurationMs)
        ? Math.max(2000, Math.min(20000, Math.round(patch.bannerDurationMs)))
        : current.bannerDurationMs,
    scrollSpeed:
      patch.scrollSpeed === 'slow' || patch.scrollSpeed === 'fast' || patch.scrollSpeed === 'normal'
        ? patch.scrollSpeed
        : current.scrollSpeed,
    customBannerAssetUrl:
      patch.customBannerAssetUrl !== undefined ? patch.customBannerAssetUrl || null : current.customBannerAssetUrl,
    customFrameAssetUrl:
      patch.customFrameAssetUrl !== undefined ? patch.customFrameAssetUrl || null : current.customFrameAssetUrl,
    disabledGiftIds: Array.isArray(patch.disabledGiftIds)
      ? Array.from(new Set(patch.disabledGiftIds.map(String)))
      : current.disabledGiftIds,
    updatedByUid: adminUid,
    updatedAt: new Date().toISOString(),
  };

  await db
    .insert(platformSettings)
    .values({
      key: GIFT_SERVER_CONFIG_KEY,
      value: next as unknown as Record<string, unknown>,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: { value: next as unknown as Record<string, unknown>, updatedAt: new Date() },
    });

  return next;
}

export async function toggleGiftServerNotifyForGift(
  giftId: string,
  enabled: boolean,
  adminUid: string
): Promise<GiftServerConfig> {
  const current = await getGiftServerConfig();
  const disabledSet = new Set(current.disabledGiftIds);
  if (enabled) {
    disabledSet.delete(giftId);
  } else {
    disabledSet.add(giftId);
  }
  return updateGiftServerConfig({ disabledGiftIds: Array.from(disabledSet) }, adminUid);
}

export function sanitizeGiftCustomMessage(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F<>]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  // Cap at 30 words cleanly
  const words = cleaned.split(' ').slice(0, 30);
  const blockedPattern = /\b(fuck|shit|bitch|asshole|nigger|faggot|rape|suicide|porn|nude|scam|hack|free coins)\b/gi;
  return words.join(' ').replace(blockedPattern, '***').slice(0, 260);
}

export async function evaluateAndRecordGiftServerBanner(params: {
  txId: string;
  roomId?: string;
  roomCode?: string;
  roomTitle?: string;
  roomLocked?: boolean;
  senderUid: string;
  senderPublicId: string;
  senderName: string;
  senderPhotoUrl?: string | null;
  senderVipLevel?: number;
  recipientUid: string;
  recipientPublicId: string;
  recipientName: string;
  gift: {
    id: string;
    name: string;
    cost: number;
    giftNumber?: number;
    customArtworkUrl?: string | null;
    particleStyle?: string;
  };
  quantity: number;
  coinsSpent: number;
  charmEarned: number;
  customMessage?: string | null;
  isSuperBigGift?: boolean;
}): Promise<{
  config: GiftServerConfig;
  bannerPayload: Record<string, unknown> | null;
  bannerPayloads: Record<string, unknown>[];
}> {
  const cfg = await getGiftServerConfig();
  if (!cfg.globalEnabled) {
    return { config: cfg, bannerPayload: null, bannerPayloads: [] };
  }
  if (cfg.disabledGiftIds.includes(params.gift.id)) {
    return { config: cfg, bannerPayload: null, bannerPayloads: [] };
  }
  const unitCost = Math.max(
    0,
    Number(params.gift.cost || 0) || Math.round(Number(params.coinsSpent || 0) / Math.max(1, params.quantity))
  );
  // Qualify ONLY when individual gift unit meets the configured threshold (default 150,000 coins)
  const effectiveMin = Math.max(150_000, Number(cfg.minCoinValue || 150_000));
  if (unitCost < effectiveMin && Number(params.coinsSpent || 0) < effectiveMin) {
    return { config: cfg, bannerPayload: null, bannerPayloads: [] };
  }
  if (unitCost < cfg.minCoinValue) {
    return { config: cfg, bannerPayload: null, bannerPayloads: [] };
  }
  if (params.quantity < cfg.minComboQty) {
    return { config: cfg, bannerPayload: null, bannerPayloads: [] };
  }

  const moderatedMessage = sanitizeGiftCustomMessage(params.customMessage);
  const unitCount = Math.max(1, Math.min(25, Math.floor(params.quantity || 1)));
  const unitCharm = Math.round(Number(params.charmEarned || 0) / Math.max(1, params.quantity || 1));

  await db
    .insert(giftServerHistory)
    .values({
      txId: params.txId,
      roomId: params.roomId || null,
      roomCode: params.roomCode || null,
      roomTitle: params.roomTitle || null,
      senderUid: params.senderUid,
      senderName: params.senderName,
      recipientUid: params.recipientUid,
      recipientName: params.recipientName,
      giftId: params.gift.id,
      giftName: params.gift.name,
      quantity: params.quantity,
      coinsSpent: params.coinsSpent,
    })
    .catch(() => {});

  const durationMs = Math.max(2000, Math.min(3500, Number(cfg.bannerDurationMs || 3000)));
  const bannerPayloads: Record<string, unknown>[] = [];
  for (let i = 0; i < unitCount; i++) {
    const unitId = unitCount === 1 ? params.txId : `${params.txId}-u${i + 1}`;
    bannerPayloads.push({
      type: 'gift:global-banner',
      id: unitId,
      roomId: params.roomId || '',
      roomCode: params.roomCode || params.roomId || '',
      roomTitle: params.roomTitle || (params.roomId ? 'Voice Room' : 'Chat'),
      roomLocked: Boolean(params.roomLocked),
      senderUid: params.senderPublicId,
      senderName: params.senderName,
      senderPhotoUrl: params.senderPhotoUrl || null,
      senderVipLevel: Math.max(0, Number(params.senderVipLevel ?? 0)),
      gift: params.gift,
      quantity: 1,
      recipientUid: params.recipientPublicId,
      recipientName: params.recipientName,
      coinsSpent: unitCost,
      charmEarned: unitCharm,
      customMessage: moderatedMessage,
      isSuperBigGift: Boolean(params.isSuperBigGift),
      bannerDurationMs: durationMs,
      scrollSpeed: cfg.scrollSpeed,
      customBannerAssetUrl: cfg.customBannerAssetUrl || null,
      createdAt: new Date().toISOString(),
    });
  }

  return { config: cfg, bannerPayload: bannerPayloads[0] || null, bannerPayloads };
}

export async function listGiftServerHistory(limit = 60): Promise<GiftServerHistoryRecord[]> {
  await ensureMasterUpdateTablesAndSeeds();
  const rows = await db
    .select()
    .from(giftServerHistory)
    .orderBy(desc(giftServerHistory.createdAt))
    .limit(Math.max(10, Math.min(200, limit)));

  return rows.map((r) => ({
    id: r.id,
    txId: r.txId,
    roomId: r.roomId,
    roomCode: r.roomCode,
    roomTitle: r.roomTitle,
    senderUid: r.senderUid,
    senderName: r.senderName,
    recipientUid: r.recipientUid,
    recipientName: r.recipientName,
    giftId: r.giftId,
    giftName: r.giftName,
    quantity: r.quantity,
    coinsSpent: Number(r.coinsSpent || 0),
    createdAt: r.createdAt.toISOString(),
  }));
}

// =============================================================================
// 3. COMPLETE OG PACKET SYSTEM (SHOP -> BAG -> SEND -> CLAIM -> RAIN -> REFUND)
// =============================================================================
export async function getOgPacketConfig(): Promise<OgPacketAdminConfig> {
  await ensureMasterUpdateTablesAndSeeds();
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, OG_PACKET_CONFIG_KEY))
    .limit(1);
  const raw = (row?.value || {}) as Partial<OgPacketAdminConfig>;
  return {
    enabled: raw.enabled !== false,
    allowPersonalChat: raw.allowPersonalChat !== false,
    allowGroupChat: raw.allowGroupChat !== false,
    allowVoiceRoom: raw.allowVoiceRoom !== false,
    allowCodePacket: raw.allowCodePacket !== false,
    allowRain: raw.allowRain !== false,
    rainDurationSec: Math.max(5, Math.min(30, Number(raw.rainDurationSec ?? 10))),
    rainPacketCount: Math.max(5, Math.min(100, Number(raw.rainPacketCount ?? 24))),
    rainMinCoinsPerDrop: Math.max(0, Number(raw.rainMinCoinsPerDrop ?? 0)),
    rainMaxCoinsPerDrop: Math.max(0, Number(raw.rainMaxCoinsPerDrop ?? 0)),
    rainAnimationAssetUrl: raw.rainAnimationAssetUrl || null,
    rainSpeed: raw.rainSpeed === 'slow' || raw.rainSpeed === 'fast' ? raw.rainSpeed : 'normal',
    minPacketAmount: Math.max(1, Number(raw.minPacketAmount ?? 2_000_000)),
    maxPacketQuantity: Math.max(1, Math.min(500, Number(raw.maxPacketQuantity ?? 100))),
    dailySendLimit: Math.max(1, Math.min(1000, Number(raw.dailySendLimit ?? 50))),
    defaultExpiryHours: Math.max(1, Math.min(168, Number(raw.defaultExpiryHours ?? 24))),
    serverBannerEnabled: raw.serverBannerEnabled !== false,
    serverBannerMinCoins: Math.max(0, Number(raw.serverBannerMinCoins ?? 2_000_000)),
    serverBannerDurationMs: Math.max(3000, Math.min(20000, Number(raw.serverBannerDurationMs ?? 8500))),
    serverBannerScrollSpeed:
      raw.serverBannerScrollSpeed === 'slow' || raw.serverBannerScrollSpeed === 'fast'
        ? raw.serverBannerScrollSpeed
        : 'normal',
    showTop5Grabbers: raw.showTop5Grabbers !== false,
    customBannerAssetUrl: raw.customBannerAssetUrl || null,
    customEnvelopeAssetUrl: raw.customEnvelopeAssetUrl || null,
    updatedByUid: raw.updatedByUid || null,
    updatedAt: raw.updatedAt || null,
  };
}

export async function updateOgPacketConfig(
  patch: Partial<OgPacketAdminConfig>,
  adminUid: string
): Promise<OgPacketAdminConfig> {
  const current = await getOgPacketConfig();
  const next: OgPacketAdminConfig = {
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled,
    allowPersonalChat:
      typeof patch.allowPersonalChat === 'boolean' ? patch.allowPersonalChat : current.allowPersonalChat,
    allowGroupChat:
      typeof patch.allowGroupChat === 'boolean' ? patch.allowGroupChat : current.allowGroupChat,
    allowVoiceRoom:
      typeof patch.allowVoiceRoom === 'boolean' ? patch.allowVoiceRoom : current.allowVoiceRoom,
    allowCodePacket:
      typeof patch.allowCodePacket === 'boolean' ? patch.allowCodePacket : current.allowCodePacket,
    allowRain: typeof patch.allowRain === 'boolean' ? patch.allowRain : current.allowRain,
    rainDurationSec:
      typeof patch.rainDurationSec === 'number' && Number.isFinite(patch.rainDurationSec)
        ? Math.max(5, Math.min(30, Math.round(patch.rainDurationSec)))
        : current.rainDurationSec,
    rainPacketCount:
      typeof patch.rainPacketCount === 'number' && Number.isFinite(patch.rainPacketCount)
        ? Math.max(5, Math.min(100, Math.round(patch.rainPacketCount)))
        : (current.rainPacketCount ?? 24),
    rainMinCoinsPerDrop:
      typeof patch.rainMinCoinsPerDrop === 'number' && Number.isFinite(patch.rainMinCoinsPerDrop)
        ? Math.max(0, Math.round(patch.rainMinCoinsPerDrop))
        : (current.rainMinCoinsPerDrop ?? 0),
    rainMaxCoinsPerDrop:
      typeof patch.rainMaxCoinsPerDrop === 'number' && Number.isFinite(patch.rainMaxCoinsPerDrop)
        ? Math.max(0, Math.round(patch.rainMaxCoinsPerDrop))
        : (current.rainMaxCoinsPerDrop ?? 0),
    rainAnimationAssetUrl:
      patch.rainAnimationAssetUrl !== undefined
        ? patch.rainAnimationAssetUrl || null
        : (current.rainAnimationAssetUrl ?? null),
    rainSpeed:
      patch.rainSpeed === 'slow' || patch.rainSpeed === 'fast' || patch.rainSpeed === 'normal'
        ? patch.rainSpeed
        : current.rainSpeed,
    minPacketAmount:
      typeof patch.minPacketAmount === 'number' && Number.isFinite(patch.minPacketAmount)
        ? Math.max(1, Math.round(patch.minPacketAmount))
        : current.minPacketAmount,
    maxPacketQuantity:
      typeof patch.maxPacketQuantity === 'number' && Number.isFinite(patch.maxPacketQuantity)
        ? Math.max(1, Math.min(500, Math.round(patch.maxPacketQuantity)))
        : current.maxPacketQuantity,
    dailySendLimit:
      typeof patch.dailySendLimit === 'number' && Number.isFinite(patch.dailySendLimit)
        ? Math.max(1, Math.min(1000, Math.round(patch.dailySendLimit)))
        : current.dailySendLimit,
    defaultExpiryHours:
      typeof patch.defaultExpiryHours === 'number' && Number.isFinite(patch.defaultExpiryHours)
        ? Math.max(1, Math.min(168, Math.round(patch.defaultExpiryHours)))
        : current.defaultExpiryHours,
    serverBannerEnabled:
      typeof patch.serverBannerEnabled === 'boolean'
        ? patch.serverBannerEnabled
        : current.serverBannerEnabled,
    serverBannerMinCoins:
      typeof patch.serverBannerMinCoins === 'number' && Number.isFinite(patch.serverBannerMinCoins)
        ? Math.max(0, Math.round(patch.serverBannerMinCoins))
        : current.serverBannerMinCoins,
    serverBannerDurationMs:
      typeof patch.serverBannerDurationMs === 'number' && Number.isFinite(patch.serverBannerDurationMs)
        ? Math.max(3000, Math.min(20000, Math.round(patch.serverBannerDurationMs)))
        : current.serverBannerDurationMs,
    serverBannerScrollSpeed:
      patch.serverBannerScrollSpeed === 'slow' ||
      patch.serverBannerScrollSpeed === 'fast' ||
      patch.serverBannerScrollSpeed === 'normal'
        ? patch.serverBannerScrollSpeed
        : current.serverBannerScrollSpeed,
    showTop5Grabbers:
      typeof patch.showTop5Grabbers === 'boolean' ? patch.showTop5Grabbers : current.showTop5Grabbers,
    customBannerAssetUrl:
      patch.customBannerAssetUrl !== undefined
        ? patch.customBannerAssetUrl || null
        : current.customBannerAssetUrl,
    customEnvelopeAssetUrl:
      patch.customEnvelopeAssetUrl !== undefined
        ? patch.customEnvelopeAssetUrl || null
        : current.customEnvelopeAssetUrl,
    updatedByUid: adminUid,
    updatedAt: new Date().toISOString(),
  };

  await db
    .insert(platformSettings)
    .values({
      key: OG_PACKET_CONFIG_KEY,
      value: next as unknown as Record<string, unknown>,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: { value: next as unknown as Record<string, unknown>, updatedAt: new Date() },
    });

  return next;
}

export async function listOgPacketPackages(opts?: {
  includeInactive?: boolean;
}): Promise<OgPacketPackage[]> {
  await ensureMasterUpdateTablesAndSeeds();
  const rows = await db
    .select()
    .from(ogPacketPackages)
    .orderBy(asc(ogPacketPackages.sortOrder), asc(ogPacketPackages.coinsAmount));

  return rows
    .filter((r) => (opts?.includeInactive ? true : r.active))
    .map((r) => ({
      id: r.id,
      label: r.label,
      coinsAmount: Number(r.coinsAmount),
      priceInr: Number(r.priceInr),
      coverImageUrl: r.coverImageUrl || '/assets/packets/og_packet_default.png',
      active: r.active,
      sortOrder: r.sortOrder,
      updatedAt: r.updatedAt?.toISOString() ?? null,
    }));
}

export async function upsertOgPacketPackage(params: {
  id?: string;
  label: string;
  coinsAmount: number;
  priceInr: number;
  coverImageUrl?: string | null;
  active?: boolean;
  sortOrder?: number;
}): Promise<OgPacketPackage> {
  await ensureMasterUpdateTablesAndSeeds();
  const id =
    (params.id || '').trim() || `ogp-${crypto.randomBytes(3).toString('hex')}`;
  const label = params.label.trim();
  const coinsAmount = Math.max(1000, Math.round(Number(params.coinsAmount || 0)));
  const priceInr = Math.max(1, Math.round(Number(params.priceInr || 1)));
  if (!label) throw new Error('Package label is required.');

  const [saved] = await db
    .insert(ogPacketPackages)
    .values({
      id,
      label,
      coinsAmount,
      priceInr,
      coverImageUrl: params.coverImageUrl || '/assets/packets/og_packet_default.png',
      active: params.active !== false,
      sortOrder: Math.max(0, Math.round(Number(params.sortOrder ?? 10))),
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: ogPacketPackages.id,
      set: {
        label,
        coinsAmount,
        priceInr,
        coverImageUrl: params.coverImageUrl || '/assets/packets/og_packet_default.png',
        active: params.active !== false,
        sortOrder: Math.max(0, Math.round(Number(params.sortOrder ?? 10))),
        updatedAt: new Date(),
      },
    })
    .returning();

  return {
    id: saved.id,
    label: saved.label,
    coinsAmount: Number(saved.coinsAmount),
    priceInr: Number(saved.priceInr),
    coverImageUrl: saved.coverImageUrl,
    active: saved.active,
    sortOrder: saved.sortOrder,
    updatedAt: saved.updatedAt.toISOString(),
  };
}

export async function deleteOgPacketPackage(packageId: string): Promise<void> {
  await ensureMasterUpdateTablesAndSeeds();
  await db.delete(ogPacketPackages).where(eq(ogPacketPackages.id, packageId));
}

export async function getUserOgPacketBag(userUid: string): Promise<OgPacketBagItem[]> {
  await ensureMasterUpdateTablesAndSeeds();
  const [bagRows, pkgRows] = await Promise.all([
    db
      .select()
      .from(userOgPacketBag)
      .where(and(eq(userOgPacketBag.userUid, userUid), gte(userOgPacketBag.quantity, 1)))
      .orderBy(asc(userOgPacketBag.coinsAmount)),
    db.select().from(ogPacketPackages),
  ]);
  const pkgMap = new Map(pkgRows.map((p) => [p.id, p]));
  return bagRows.map((b) => {
    const pkg = pkgMap.get(b.packageId);
    return {
      id: b.id,
      packageId: b.packageId,
      label: pkg?.label || `${formatCompactNumber(Number(b.coinsAmount))} OG Packet`,
      coinsAmount: Number(b.coinsAmount),
      quantity: Number(b.quantity),
      coverImageUrl: pkg?.coverImageUrl || '/assets/packets/og_packet_default.png',
      updatedAt: b.updatedAt?.toISOString() ?? null,
    };
  });
}

export async function grantOgPacketToBagInTx(
  executor: any,
  params: {
    userUid: string;
    packageId: string;
    coinsAmount: number;
    quantity: number;
    eventType: 'purchased' | 'admin_granted';
    detail?: string;
  }
): Promise<void> {
  const qty = Math.max(1, Math.round(params.quantity));
  const now = new Date();
  await executor
    .insert(userOgPacketBag)
    .values({
      userUid: params.userUid,
      packageId: params.packageId,
      coinsAmount: params.coinsAmount,
      quantity: qty,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [userOgPacketBag.userUid, userOgPacketBag.packageId],
      set: {
        quantity: sql`${userOgPacketBag.quantity} + ${qty}`,
        coinsAmount: params.coinsAmount,
        updatedAt: now,
      },
    });

  await executor.insert(ogPacketLogs).values({
    eventType: params.eventType,
    packetId: null,
    userUid: params.userUid,
    packageId: params.packageId,
    coinsAmount: params.coinsAmount * qty,
    detail: params.detail || `Added ${qty}× ${formatCompactNumber(params.coinsAmount)} OG Packet to Bag`,
    suspiciousFlag: false,
  });
}

export async function adminGrantOgPacketToUser(params: {
  targetIdentifier: string;
  packageId: string;
  quantity: number;
  note?: string;
  actorUid: string;
  actorRole: string;
}): Promise<{ targetUid: string; targetPublicId: string; bag: OgPacketBagItem[] }> {
  await ensureMasterUpdateTablesAndSeeds();
  const resolved = await resolveUserByUidOrPublicId(params.targetIdentifier);
  if (!resolved) throw new Error('Target user not found.');
  const [pkg] = await db
    .select()
    .from(ogPacketPackages)
    .where(eq(ogPacketPackages.id, params.packageId))
    .limit(1);
  if (!pkg) throw new Error('OG Packet package not found.');
  const qty = Math.max(1, Math.min(100, Math.round(params.quantity || 1)));

  await db.transaction(async (tx) => {
    await grantOgPacketToBagInTx(tx, {
      userUid: resolved.uid,
      packageId: pkg.id,
      coinsAmount: Number(pkg.coinsAmount),
      quantity: qty,
      eventType: 'admin_granted',
      detail: params.note?.trim() || `Promotional grant by Super Admin (${qty}× ${pkg.label})`,
    });
    await tx.insert(notifications).values({
      userUid: resolved.uid,
      type: 'system',
      title: 'OG Packet Added to Your Bag!',
      body: `You received ${qty}× ${pkg.label} in your OG Packet Bag. Open Chat or any Voice Room to send it!`,
    });
    await tx.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      action: 'admin_grant_og_packet',
      targetType: 'user',
      targetId: resolved.uid,
      details: { packageId: pkg.id, quantity: qty, coinsAmount: Number(pkg.coinsAmount) },
    });
  });

  const bag = await getUserOgPacketBag(resolved.uid);
  return { targetUid: resolved.uid, targetPublicId: resolved.publicId, bag };
}

function generateUniqueRedeemCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'OGP-';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export async function serializePacketCardMeta(
  row: typeof ogPacketEvents.$inferSelect,
  viewerUid?: string | null
): Promise<OgPacketChatCardMeta> {
  const [senderUser, senderProfile, senderVip, myClaim] = await Promise.all([
    db.select({ publicId: users.publicId }).from(users).where(eq(users.uid, row.senderUid)).limit(1),
    db
      .select({ displayName: profiles.displayName, photoUrl: profiles.photoUrl })
      .from(profiles)
      .where(eq(profiles.userUid, row.senderUid))
      .limit(1),
    db
      .select({ vipLevel: vipMemberships.vipLevel })
      .from(vipMemberships)
      .where(eq(vipMemberships.userUid, row.senderUid))
      .limit(1),
    viewerUid
      ? db
          .select({ coinsClaimed: ogPacketClaims.coinsClaimed })
          .from(ogPacketClaims)
          .where(
            and(
              eq(ogPacketClaims.packetId, row.id),
              eq(ogPacketClaims.claimerUid, viewerUid)
            )
          )
          .limit(1)
      : Promise.resolve([]),
  ]);

  return {
    packetId: row.id,
    packetType: row.packetType as OgPacketContextType,
    senderUid: senderUser[0]?.publicId || row.senderUid,
    senderName: senderProfile[0]?.displayName || 'Player',
    senderPhotoUrl: senderProfile[0]?.photoUrl || null,
    senderVipLevel: Number(senderVip[0]?.vipLevel ?? 0),
    packageId: row.packageId,
    totalCoins: Number(row.totalCoins),
    totalQty: row.totalQty,
    claimedQty: row.claimedQty,
    remainingCoins: Number(row.remainingCoins),
    distributionMode: row.distributionMode as OgPacketDistributionMode,
    blessing: row.blessing,
    coverStyle: (row.coverStyle as OgPacketCoverStyle) || 'default',
    customCoverUrl: row.customCoverUrl || null,
    customRainPacketUrl: row.customRainPacketUrl || null,
    countdownSec: row.countdownSec,
    rainStartsAt: row.rainStartsAt ? row.rainStartsAt.toISOString() : null,
    rainDurationSec: row.rainDurationSec,
    status: row.status,
    claimedByMe: myClaim.length > 0,
    myClaimAmount: myClaim[0] ? Number(myClaim[0].coinsClaimed) : null,
    redeemCode:
      row.packetType === 'code' && (viewerUid === row.senderUid || myClaim.length > 0)
        ? row.redeemCode || null
        : row.packetType === 'code'
          ? row.redeemCode || null
          : null,
    expiresAt: row.expiresAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

export async function sendOgPacketAtomic(params: {
  senderUid: string;
  packetType: OgPacketContextType;
  packageId: string;
  totalQty: number;
  distributionMode: OgPacketDistributionMode;
  blessing?: string;
  coverStyle?: OgPacketCoverStyle;
  countdownSec?: number;
  globalNotify?: boolean;
  roomId?: string;
  targetIdentifier?: string;
  groupId?: string;
}): Promise<{
  eventRow: typeof ogPacketEvents.$inferSelect;
  cardMeta: OgPacketChatCardMeta;
  serverBanner: OgPacketServerBannerEvent | null;
  bag: OgPacketBagItem[];
}> {
  await ensureMasterUpdateTablesAndSeeds();
  const config = await getOgPacketConfig();
  if (!config.enabled) {
    throw new Error('OG Packet system is currently disabled by Super Admin.');
  }
  if (params.packetType === 'personal_chat' && !config.allowPersonalChat) {
    throw new Error('Personal Chat OG Packets are currently disabled.');
  }
  if (params.packetType === 'group_chat' && !config.allowGroupChat) {
    throw new Error('Group Chat OG Packets are currently disabled.');
  }
  if (params.packetType === 'voice_room' && !config.allowVoiceRoom) {
    throw new Error('Voice Room OG Packets are currently disabled.');
  }
  if (params.packetType === 'code' && !config.allowCodePacket) {
    throw new Error('Code OG Packets are currently disabled.');
  }

  // Daily send limit check
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const sentToday = await db
    .select({ id: ogPacketEvents.id })
    .from(ogPacketEvents)
    .where(
      and(
        eq(ogPacketEvents.senderUid, params.senderUid),
        gte(ogPacketEvents.createdAt, startOfDay)
      )
    );
  if (sentToday.length >= config.dailySendLimit) {
    throw new Error(`Daily OG Packet send limit (${config.dailySendLimit}) reached.`);
  }

  const blessing = (params.blessing || '').trim().slice(0, 50) || 'Time to celebrate!';
  const coverStyle: OgPacketCoverStyle = (
    ['default', 'royal_purple', 'ocean_blue', 'pink_love', 'black_gold'].includes(
      String(params.coverStyle || 'default')
    )
      ? params.coverStyle
      : 'default'
  ) as OgPacketCoverStyle;

  const isPersonal = params.packetType === 'personal_chat';
  const totalQty = isPersonal
    ? 1
    : Math.max(1, Math.min(config.maxPacketQuantity, Math.round(params.totalQty || 1)));
  const distributionMode: OgPacketDistributionMode =
    isPersonal || params.distributionMode === 'equal' ? 'equal' : 'random';

  let resolvedTargetUid: string | null = null;
  if (isPersonal) {
    if (!params.targetIdentifier) throw new Error('Recipient is required for Personal Chat OG Packet.');
    const resolvedTarget = await resolveUserByUidOrPublicId(params.targetIdentifier);
    if (!resolvedTarget) throw new Error('Recipient not found.');
    if (resolvedTarget.uid === params.senderUid) {
      throw new Error('You cannot send a Personal Chat OG Packet to yourself.');
    }
    resolvedTargetUid = resolvedTarget.uid;
  }

  let roomMeta: {
    id: string;
    roomCode: string;
    title: string;
    isPublic: boolean;
    banOgPacket: boolean;
  } | null = null;
  if (params.roomId || params.packetType === 'voice_room' || params.packetType === 'code') {
    if (params.roomId) {
      const [roomRow] = await db
        .select({
          id: voiceRooms.id,
          roomCode: voiceRooms.roomCode,
          title: voiceRooms.title,
          level: voiceRooms.roomLevel,
          isLocked: voiceRooms.isLocked,
          passcodeHash: voiceRooms.passcodeHash,
          status: voiceRooms.status,
          roomSettings: voiceRooms.roomSettings,
        })
        .from(voiceRooms)
        .where(eq(voiceRooms.id, params.roomId))
        .limit(1);
      if (!roomRow || roomRow.status !== 'active') {
        throw new Error('Voice Room not found or closed.');
      }
      const coverLevelRequirements: Record<OgPacketCoverStyle, number> = {
        default: 1,
        royal_purple: 12,
        ocean_blue: 18,
        pink_love: 23,
        black_gold: 27,
      };
      const reqLvl = coverLevelRequirements[coverStyle] ?? 1;
      const actualRoomLevel = Math.max(1, Number(roomRow.level ?? 1));
      if (actualRoomLevel < reqLvl) {
        throw new Error(`This OG Packet style unlocks at Room Level ${reqLvl}. Current room level is ${actualRoomLevel}.`);
      }
      const settingsObj = (roomRow.roomSettings || {}) as { banRedPacket?: boolean; membershipFeeCoins?: number };
      if (settingsObj.banRedPacket) {
        throw new Error('OG Packets are currently banned by Room Settings in this Voice Room.');
      }
      const isPublic = !roomRow.isLocked && !roomRow.passcodeHash && Number(settingsObj.membershipFeeCoins || 0) <= 0;
      roomMeta = {
        id: roomRow.id,
        roomCode: roomRow.roomCode || roomRow.id,
        title: roomRow.title,
        isPublic,
        banOgPacket: Boolean(settingsObj.banRedPacket),
      };
    } else if (params.packetType === 'voice_room') {
      throw new Error('Voice Room ID is required.');
    }
  }

  if (params.packetType === 'group_chat') {
    if (!params.groupId) throw new Error('Group ID is required.');
    const [mem] = await db
      .select({ status: groupMembers.status })
      .from(groupMembers)
      .where(and(eq(groupMembers.groupId, params.groupId), eq(groupMembers.userUid, params.senderUid)))
      .limit(1);
    if (!mem || mem.status !== 'active') {
      throw new Error('You must be an active member of this group to send an OG Packet.');
    }
  }

  const allowedCountdown = [10, 30, 60];
  const countdownSec =
    params.packetType === 'voice_room' && allowedCountdown.includes(Number(params.countdownSec))
      ? Number(params.countdownSec)
      : params.packetType === 'voice_room'
        ? 10
        : 0;

  const now = new Date();
  const rainStartsAt =
    params.packetType === 'voice_room' ? new Date(now.getTime() + countdownSec * 1000) : null;
  const expiresAt = new Date(now.getTime() + config.defaultExpiryHours * 3_600_000);
  const packetId = `OGP-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
  const redeemCode = params.packetType === 'code' ? generateUniqueRedeemCode() : null;

  const eventRow = await db.transaction(async (tx) => {
    const [bagRow] = await tx
      .select()
      .from(userOgPacketBag)
      .where(
        and(
          eq(userOgPacketBag.userUid, params.senderUid),
          eq(userOgPacketBag.packageId, params.packageId)
        )
      )
      .for('update');

    if (!bagRow || Number(bagRow.quantity) < 1) {
      throw new Error('No available OG Packet of this amount.');
    }

    const totalCoins = Number(bagRow.coinsAmount);
    if (totalCoins < config.minPacketAmount) {
      throw new Error(`Minimum OG Packet amount is ${formatCompactNumber(config.minPacketAmount)}.`);
    }
    if (totalQty > totalCoins) {
      throw new Error('Quantity cannot exceed packet coin pool.');
    }

    const nextQty = Number(bagRow.quantity) - 1;
    if (nextQty <= 0) {
      await tx.delete(userOgPacketBag).where(eq(userOgPacketBag.id, bagRow.id));
    } else {
      await tx
        .update(userOgPacketBag)
        .set({ quantity: nextQty, updatedAt: now })
        .where(eq(userOgPacketBag.id, bagRow.id));
    }

    const canGlobalNotify =
      Boolean(params.globalNotify) &&
      config.serverBannerEnabled &&
      Boolean(roomMeta?.isPublic) &&
      totalCoins >= config.serverBannerMinCoins;

    const initialStatus =
      params.packetType === 'voice_room' && countdownSec > 0 ? 'countdown' : 'active';

    // VIP 18+: attach sender's custom OG Packet Cover & custom Rain Red Packet Design for all room viewers
    let senderCustomCoverUrl: string | null = null;
    let senderCustomRainPacketUrl: string | null = null;
    const [[senderRoleRow], [senderCustomProf], senderIsVip18] = await Promise.all([
      tx.select({ role: users.role }).from(users).where(eq(users.uid, params.senderUid)).limit(1),
      tx
        .select({
          customOgPacketCoverUrl: profiles.customOgPacketCoverUrl,
          customRainPacketUrl: profiles.customRainPacketUrl,
        })
        .from(profiles)
        .where(eq(profiles.userUid, params.senderUid))
        .limit(1),
      isUserActiveVipLevel(params.senderUid, 18).catch(() => false),
    ]);
    if (senderIsVip18 || isAppAdminRole(senderRoleRow?.role)) {
      senderCustomCoverUrl = senderCustomProf?.customOgPacketCoverUrl || null;
      senderCustomRainPacketUrl = senderCustomProf?.customRainPacketUrl || null;
    }

    const [created] = await tx
      .insert(ogPacketEvents)
      .values({
        id: packetId,
        packetType: params.packetType,
        senderUid: params.senderUid,
        targetUid: resolvedTargetUid,
        groupId: params.groupId || null,
        roomId: roomMeta?.id || null,
        roomCode: roomMeta?.roomCode || null,
        roomTitle: roomMeta?.title || null,
        isPublicRoom: Boolean(roomMeta?.isPublic),
        packageId: params.packageId,
        totalCoins,
        remainingCoins: totalCoins,
        totalQty,
        claimedQty: 0,
        distributionMode,
        blessing,
        coverStyle,
        customCoverUrl: senderCustomCoverUrl,
        customRainPacketUrl: senderCustomRainPacketUrl,
        countdownSec,
        rainStartsAt,
        rainDurationSec: config.rainDurationSec,
        globalNotify: canGlobalNotify,
        redeemCode,
        status: initialStatus,
        refundedCoins: 0,
        top5Broadcasted: false,
        expiresAt,
      })
      .returning();

    await tx.insert(ogPacketLogs).values({
      eventType: 'sent',
      packetId,
      userUid: params.senderUid,
      packageId: params.packageId,
      coinsAmount: totalCoins,
      detail: `${params.packetType} · ${totalQty} shares · ${distributionMode}${roomMeta ? ` · Room ${roomMeta.roomCode}` : ''}`,
      suspiciousFlag: false,
    });

    return created;
  });

  const [cardMeta, bag] = await Promise.all([
    serializePacketCardMeta(eventRow, params.senderUid),
    getUserOgPacketBag(params.senderUid),
  ]);

  let serverBanner: OgPacketServerBannerEvent | null = null;
  if (eventRow.globalNotify && eventRow.roomId && eventRow.isPublicRoom) {
    serverBanner = {
      id: eventRow.id,
      packetId: eventRow.id,
      senderUid: cardMeta.senderUid,
      senderName: cardMeta.senderName,
      senderPhotoUrl: cardMeta.senderPhotoUrl || null,
      packageId: eventRow.packageId,
      totalCoins: Number(eventRow.totalCoins),
      amountLabel: formatCompactNumber(Number(eventRow.totalCoins)),
      blessing: eventRow.blessing,
      roomId: eventRow.roomId,
      roomCode: eventRow.roomCode || eventRow.roomId,
      roomTitle: eventRow.roomTitle || 'Voice Room',
      roomLocked: false,
      coverStyle,
      bannerDurationMs: config.serverBannerDurationMs,
      scrollSpeed: config.serverBannerScrollSpeed,
      customBannerAssetUrl: config.customBannerAssetUrl || null,
      customIconAssetUrl: config.customEnvelopeAssetUrl || null,
      createdAt: eventRow.createdAt.toISOString(),
    };
  }

  return { eventRow, cardMeta, serverBanner, bag };
}

export async function claimOgPacketAtomic(params: {
  packetId: string;
  claimerUid: string;
  redeemCodeAttempt?: string;
}): Promise<{
  coinsClaimed: number;
  alreadyClaimed: boolean;
  fullyClaimedNow: boolean;
  detail: OgPacketDetailView;
  eventRow: typeof ogPacketEvents.$inferSelect;
}> {
  await ensureMasterUpdateTablesAndSeeds();
  const now = new Date();

  const txResult = await db.transaction(async (tx) => {
    const [evt] = await tx
      .select()
      .from(ogPacketEvents)
      .where(eq(ogPacketEvents.id, params.packetId))
      .for('update');

    if (!evt) throw new Error('OG Packet not found.');

    // Check existing claim first (idempotent / duplicate claim guard)
    const [existingClaim] = await tx
      .select()
      .from(ogPacketClaims)
      .where(
        and(
          eq(ogPacketClaims.packetId, evt.id),
          eq(ogPacketClaims.claimerUid, params.claimerUid)
        )
      )
      .limit(1);

    if (existingClaim) {
      return {
        coinsClaimed: Number(existingClaim.coinsClaimed),
        alreadyClaimed: true,
        fullyClaimedNow: evt.status === 'fully_claimed',
        eventRow: evt,
      };
    }

    if (evt.status === 'expired' || evt.expiresAt.getTime() <= now.getTime()) {
      throw new Error('This OG Packet has expired.');
    }
    if (evt.status === 'cancelled') {
      throw new Error('This OG Packet was cancelled.');
    }
    if (evt.status === 'fully_claimed' || evt.claimedQty >= evt.totalQty || Number(evt.remainingCoins) <= 0) {
      throw new Error('All shares of this OG Packet have already been claimed.');
    }

    // Countdown guard for Voice Room packets
    if (evt.status === 'countdown' && evt.rainStartsAt && evt.rainStartsAt.getTime() > now.getTime()) {
      const waitSec = Math.ceil((evt.rainStartsAt.getTime() - now.getTime()) / 1000);
      throw new Error(`OG Packet opens in ${waitSec}s!`);
    }

    // Context eligibility checks
    if (evt.packetType === 'personal_chat') {
      if (params.claimerUid !== evt.targetUid) {
        throw new Error('Only the intended recipient can open this Personal Chat OG Packet.');
      }
    } else if (evt.packetType === 'group_chat' && evt.groupId) {
      const [mem] = await tx
        .select({ status: groupMembers.status })
        .from(groupMembers)
        .where(and(eq(groupMembers.groupId, evt.groupId), eq(groupMembers.userUid, params.claimerUid)))
        .limit(1);
      if (!mem || mem.status !== 'active') {
        throw new Error('You must be a member of this group to claim this OG Packet.');
      }
    } else if (evt.packetType === 'code') {
      const expectedCode = String(evt.redeemCode || '').trim().toUpperCase();
      const gotCode = String(params.redeemCodeAttempt || '').trim().toUpperCase();
      if (!gotCode || gotCode !== expectedCode) {
        throw new Error('Invalid OG Packet redeem code.');
      }
    }

    // Fair pool-capped claim calculation (Total claimed strictly <= totalCoins)
    const remainingQty = Math.max(1, evt.totalQty - evt.claimedQty);
    const remainingCoins = Math.max(0, Number(evt.remainingCoins));
    let coinsClaimed = 0;

    if (remainingQty <= 1) {
      coinsClaimed = remainingCoins;
    } else if (evt.distributionMode === 'equal') {
      const exactFloor = Math.floor(Number(evt.totalCoins) / evt.totalQty);
      coinsClaimed = Math.min(remainingCoins - (remainingQty - 1), Math.max(1, exactFloor));
    } else {
      // Double-mean random algorithm bounded safely so every remaining share gets >= 1 coin
      const maxAllowed = Math.max(1, remainingCoins - (remainingQty - 1));
      const doubleMean = Math.max(1, Math.floor((remainingCoins / remainingQty) * 2));
      const upper = Math.min(maxAllowed, doubleMean);
      coinsClaimed =
        upper <= 1 ? 1 : 1 + crypto.randomInt(0, upper);
    }

    coinsClaimed = Math.max(1, Math.min(remainingCoins, coinsClaimed));
    const nextRemainingCoins = remainingCoins - coinsClaimed;
    const nextClaimedQty = evt.claimedQty + 1;
    const isNowFull = nextClaimedQty >= evt.totalQty || nextRemainingCoins <= 0;
    const nextStatus = isNowFull ? 'fully_claimed' : 'active';

    await tx.insert(ogPacketClaims).values({
      packetId: evt.id,
      claimerUid: params.claimerUid,
      coinsClaimed,
      isLucky: false,
      claimedAt: now,
    });

    const [updatedEvt] = await tx
      .update(ogPacketEvents)
      .set({
        claimedQty: nextClaimedQty,
        remainingCoins: nextRemainingCoins,
        status: nextStatus,
      })
      .where(eq(ogPacketEvents.id, evt.id))
      .returning();

    // Update Lucky User highlight whenever packet updates (highest random/claim wins Lucky)
    if (evt.distributionMode === 'random' || isNowFull) {
      const topClaim = await tx
        .select({ id: ogPacketClaims.id })
        .from(ogPacketClaims)
        .where(eq(ogPacketClaims.packetId, evt.id))
        .orderBy(desc(ogPacketClaims.coinsClaimed), asc(ogPacketClaims.claimedAt))
        .limit(1);
      if (topClaim[0]) {
        await tx
          .update(ogPacketClaims)
          .set({ isLucky: false })
          .where(eq(ogPacketClaims.packetId, evt.id));
        await tx
          .update(ogPacketClaims)
          .set({ isLucky: true })
          .where(eq(ogPacketClaims.id, topClaim[0].id));
      }
    }

    // Credit claimer wallet atomically
    await ensureUserWalletExists(params.claimerUid, tx);
    const [wallet] = await tx
      .select()
      .from(wallets)
      .where(eq(wallets.userUid, params.claimerUid))
      .for('update');
    const nextBalance = Number(wallet?.coins ?? 0) + coinsClaimed;
    await tx
      .update(wallets)
      .set({ coins: nextBalance, updatedAt: now })
      .where(eq(wallets.userUid, params.claimerUid));

    await tx.insert(walletTransactions).values({
      txId: `TX-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
      userUid: params.claimerUid,
      type: 'og_packet_claim',
      amount: coinsClaimed,
      balanceAfter: nextBalance,
      referenceType: 'og_packet',
      referenceId: evt.id,
      idempotencyKey: `ogp-claim-${evt.id}-${params.claimerUid}`,
      description: `Claimed ${formatCompactNumber(coinsClaimed)} Coins from OG Packet ${evt.id}`,
      actorUid: params.claimerUid,
    });

    await tx.insert(ogPacketLogs).values({
      eventType: 'claimed',
      packetId: evt.id,
      userUid: params.claimerUid,
      packageId: evt.packageId,
      coinsAmount: coinsClaimed,
      detail: `Share ${nextClaimedQty}/${evt.totalQty}`,
      suspiciousFlag: false,
    });

    return {
      coinsClaimed,
      alreadyClaimed: false,
      fullyClaimedNow: isNowFull,
      eventRow: updatedEvt,
    };
  });

  if (!txResult.alreadyClaimed) {
    invalidateUserViewCache(params.claimerUid);
  }
  const detail = await getOgPacketDetail(txResult.eventRow.id, params.claimerUid);
  return { ...txResult, detail };
}

export async function redeemOgPacketByCode(params: {
  code: string;
  claimerUid: string;
}): Promise<{
  coinsClaimed: number;
  alreadyClaimed: boolean;
  fullyClaimedNow: boolean;
  detail: OgPacketDetailView;
  eventRow: typeof ogPacketEvents.$inferSelect;
}> {
  await ensureMasterUpdateTablesAndSeeds();
  const cleanCode = params.code.trim().toUpperCase();
  if (!cleanCode || cleanCode.length < 4) {
    throw new Error('Enter a valid OG Packet code.');
  }

  const [evt] = await db
    .select()
    .from(ogPacketEvents)
    .where(eq(ogPacketEvents.redeemCode, cleanCode))
    .limit(1);

  if (!evt) {
    await db
      .insert(ogPacketLogs)
      .values({
        eventType: 'suspicious_code_guess',
        packetId: null,
        userUid: params.claimerUid,
        coinsAmount: 0,
        detail: `Failed OG Packet code redeem attempt: ${cleanCode.slice(0, 20)}`,
        suspiciousFlag: true,
      })
      .catch(() => {});
    throw new Error('Invalid or expired OG Packet code.');
  }

  return claimOgPacketAtomic({
    packetId: evt.id,
    claimerUid: params.claimerUid,
    redeemCodeAttempt: cleanCode,
  });
}

export async function getOgPacketDetail(
  packetId: string,
  viewerUid?: string | null
): Promise<OgPacketDetailView> {
  await ensureMasterUpdateTablesAndSeeds();
  const [evt] = await db
    .select()
    .from(ogPacketEvents)
    .where(eq(ogPacketEvents.id, packetId))
    .limit(1);
  if (!evt) throw new Error('OG Packet not found.');

  const [cardMeta, claimRows] = await Promise.all([
    serializePacketCardMeta(evt, viewerUid),
    db
      .select({
        id: ogPacketClaims.id,
        packetId: ogPacketClaims.packetId,
        claimerUid: ogPacketClaims.claimerUid,
        coinsClaimed: ogPacketClaims.coinsClaimed,
        isLucky: ogPacketClaims.isLucky,
        claimedAt: ogPacketClaims.claimedAt,
      })
      .from(ogPacketClaims)
      .where(eq(ogPacketClaims.packetId, packetId))
      .orderBy(desc(ogPacketClaims.coinsClaimed), asc(ogPacketClaims.claimedAt)),
  ]);

  const claimerUids = Array.from(new Set(claimRows.map((c) => c.claimerUid)));
  const [uRows, pRows, vRows] =
    claimerUids.length > 0
      ? await Promise.all([
          db.select({ uid: users.uid, publicId: users.publicId }).from(users).where(inArray(users.uid, claimerUids)),
          db.select({ userUid: profiles.userUid, displayName: profiles.displayName, photoUrl: profiles.photoUrl }).from(profiles).where(inArray(profiles.userUid, claimerUids)),
          db.select({ userUid: vipMemberships.userUid, vipLevel: vipMemberships.vipLevel }).from(vipMemberships).where(inArray(vipMemberships.userUid, claimerUids)),
        ])
      : [[], [], []];
  const pubMap = new Map(uRows.map((u) => [u.uid, u.publicId]));
  const profMap = new Map(pRows.map((p) => [p.userUid, p]));
  const vipMap = new Map(vRows.map((v) => [v.userUid, Number(v.vipLevel || 0)]));

  const claims: OgPacketClaimRecord[] = claimRows.map((c) => ({
    id: c.id,
    packetId: c.packetId,
    claimerUid: pubMap.get(c.claimerUid) || c.claimerUid,
    claimerPublicId: pubMap.get(c.claimerUid) || c.claimerUid,
    claimerName: profMap.get(c.claimerUid)?.displayName || 'Player',
    claimerPhotoUrl: profMap.get(c.claimerUid)?.photoUrl || null,
    claimerVipLevel: vipMap.get(c.claimerUid) || 0,
    coinsClaimed: Number(c.coinsClaimed),
    isLucky: Boolean(c.isLucky),
    claimedAt: c.claimedAt.toISOString(),
  }));

  const top5: OgPacketTop5Entry[] = claims.slice(0, 5).map((c, idx) => ({
    rank: idx + 1,
    uid: c.claimerPublicId,
    publicId: c.claimerPublicId,
    name: c.claimerName,
    photoUrl: c.claimerPhotoUrl || null,
    vipLevel: c.claimerVipLevel || 0,
    coinsClaimed: c.coinsClaimed,
    claimedAt: c.claimedAt,
  }));

  const lucky = claims.find((c) => c.isLucky) || claims[0] || null;

  return {
    packet: {
      ...cardMeta,
      roomId: evt.roomId,
      roomCode: evt.roomCode,
      roomTitle: evt.roomTitle,
      groupId: evt.groupId,
      targetUid: evt.targetUid,
      isPublicRoom: evt.isPublicRoom,
      globalNotify: evt.globalNotify,
      refundedCoins: Number(evt.refundedCoins || 0),
    },
    claims,
    top5,
    luckyClaimerUid: lucky?.claimerPublicId || null,
  };
}

export async function getRoomActiveOgPackets(
  roomId: string,
  viewerUid: string
): Promise<OgPacketChatCardMeta[]> {
  await ensureMasterUpdateTablesAndSeeds();
  const rows = await db
    .select()
    .from(ogPacketEvents)
    .where(
      and(
        eq(ogPacketEvents.roomId, roomId),
        inArray(ogPacketEvents.status, ['countdown', 'active', 'fully_claimed'])
      )
    )
    .orderBy(desc(ogPacketEvents.createdAt))
    .limit(12);

  const list: OgPacketChatCardMeta[] = [];
  for (const r of rows) {
    list.push(await serializePacketCardMeta(r, viewerUid));
  }
  return list;
}

export async function getUserOgPacketHistory(userUid: string): Promise<{
  bag: OgPacketBagItem[];
  purchased: OgPacketHistoryRecord[];
  sent: OgPacketHistoryRecord[];
  received: OgPacketHistoryRecord[];
}> {
  await ensureMasterUpdateTablesAndSeeds();
  const [bag, orderRows, sentRows, claimRows] = await Promise.all([
    getUserOgPacketBag(userUid),
    db
      .select()
      .from(paymentOrders)
      .where(and(eq(paymentOrders.userUid, userUid), eq(paymentOrders.orderType, 'og_packet')))
      .orderBy(desc(paymentOrders.createdAt))
      .limit(50),
    db
      .select()
      .from(ogPacketEvents)
      .where(eq(ogPacketEvents.senderUid, userUid))
      .orderBy(desc(ogPacketEvents.createdAt))
      .limit(50),
    db
      .select({
        claimId: ogPacketClaims.id,
        packetId: ogPacketClaims.packetId,
        coinsClaimed: ogPacketClaims.coinsClaimed,
        claimedAt: ogPacketClaims.claimedAt,
        packetType: ogPacketEvents.packetType,
        senderUid: ogPacketEvents.senderUid,
        roomCode: ogPacketEvents.roomCode,
        totalCoins: ogPacketEvents.totalCoins,
      })
      .from(ogPacketClaims)
      .innerJoin(ogPacketEvents, eq(ogPacketClaims.packetId, ogPacketEvents.id))
      .where(eq(ogPacketClaims.claimerUid, userUid))
      .orderBy(desc(ogPacketClaims.claimedAt))
      .limit(50),
  ]);

  const senderUids = Array.from(new Set(claimRows.map((c) => c.senderUid)));
  const senderProfiles =
    senderUids.length > 0
      ? await db
          .select({ userUid: profiles.userUid, displayName: profiles.displayName })
          .from(profiles)
          .where(inArray(profiles.userUid, senderUids))
      : [];
  const senderMap = new Map(senderProfiles.map((p) => [p.userUid, p.displayName]));

  const purchased: OgPacketHistoryRecord[] = orderRows.map((o) => ({
    id: `ord-${o.orderId}`,
    category: 'purchased',
    orderId: o.orderId,
    title: o.packageName,
    subtitle:
      o.status === 'approved'
        ? `Added to Bag · UTR ${o.utrNumber || 'Verified'}`
        : o.status === 'pending_review'
          ? 'Pending Admin Verification'
          : `Status: ${o.status}`,
    coinsAmount: Number(o.coinsAmount || 0),
    priceInr: Number(o.amountInr || 0),
    status: o.status,
    createdAt: o.createdAt.toISOString(),
  }));

  const sent: OgPacketHistoryRecord[] = sentRows.map((s) => ({
    id: `sent-${s.id}`,
    category: 'sent',
    packetId: s.id,
    title: `${formatCompactNumber(Number(s.totalCoins))} OG Packet (${s.claimedQty}/${s.totalQty})`,
    subtitle:
      s.refundedCoins > 0
        ? `${s.blessing} · Refunded ${formatCompactNumber(Number(s.refundedCoins))}`
        : s.blessing,
    coinsAmount: Number(s.totalCoins),
    status: s.status,
    roomCode: s.roomCode,
    createdAt: s.createdAt.toISOString(),
  }));

  const received: OgPacketHistoryRecord[] = claimRows.map((c) => ({
    id: `recv-${c.claimId}`,
    category: 'received',
    packetId: c.packetId,
    title: `+${formatCompactNumber(Number(c.coinsClaimed))} OG Coins`,
    subtitle: `From ${senderMap.get(c.senderUid) || 'Player'}${c.roomCode ? ` · Room ${c.roomCode}` : ''}`,
    coinsAmount: Number(c.coinsClaimed),
    status: 'claimed',
    partnerName: senderMap.get(c.senderUid) || 'Player',
    roomCode: c.roomCode,
    createdAt: c.claimedAt.toISOString(),
  }));

  return { bag, purchased, sent, received };
}

export async function listAdminOgPacketLogs(opts?: {
  limit?: number;
  suspiciousOnly?: boolean;
}): Promise<OgPacketAdminLogRecord[]> {
  await ensureMasterUpdateTablesAndSeeds();
  const rows = await db
    .select()
    .from(ogPacketLogs)
    .where(opts?.suspiciousOnly ? eq(ogPacketLogs.suspiciousFlag, true) : undefined)
    .orderBy(desc(ogPacketLogs.createdAt))
    .limit(Math.max(10, Math.min(200, opts?.limit ?? 100)));

  const uids = Array.from(new Set(rows.map((r) => r.userUid)));
  const [uRows, pRows] =
    uids.length > 0
      ? await Promise.all([
          db.select({ uid: users.uid, publicId: users.publicId }).from(users).where(inArray(users.uid, uids)),
          db.select({ userUid: profiles.userUid, displayName: profiles.displayName }).from(profiles).where(inArray(profiles.userUid, uids)),
        ])
      : [[], []];
  const pubMap = new Map(uRows.map((u) => [u.uid, u.publicId]));
  const nameMap = new Map(pRows.map((p) => [p.userUid, p.displayName]));

  return rows.map((r) => ({
    id: r.id,
    eventType: r.eventType,
    packetId: r.packetId,
    userUid: r.userUid,
    userPublicId: pubMap.get(r.userUid) || r.userUid,
    userName: nameMap.get(r.userUid) || 'Player',
    packageId: r.packageId,
    coinsAmount: Number(r.coinsAmount || 0),
    detail: r.detail,
    suspiciousFlag: Boolean(r.suspiciousFlag),
    createdAt: r.createdAt.toISOString(),
  }));
}

// =============================================================================
// 4. AUTHORITATIVE LIFECYCLE TICK (COUNTDOWN -> RAIN -> TOP 5 -> SINGLE REFUND)
// =============================================================================
let lifecycleRunning = false;

export async function runOgPacketLifecycleTick(hub?: {
  broadcastToRoom: (roomId: string, msg: Record<string, unknown>) => void;
  sendToUser: (uid: string, msg: Record<string, unknown>) => void;
  broadcastAll: (msg: Record<string, unknown>) => void;
} | null): Promise<void> {
  if (lifecycleRunning) return;
  lifecycleRunning = true;
  try {
    await ensureMasterUpdateTablesAndSeeds();
    const now = new Date();
    const config = await getOgPacketConfig();

    // 1. Activate voice_room countdowns whose rainStartsAt has arrived
    const readyCountdowns = await db
      .select()
      .from(ogPacketEvents)
      .where(
        and(
          eq(ogPacketEvents.status, 'countdown'),
          lte(ogPacketEvents.rainStartsAt, now)
        )
      )
      .limit(20);

    for (const evt of readyCountdowns) {
      const [activated] = await db
        .update(ogPacketEvents)
        .set({ status: 'active' })
        .where(and(eq(ogPacketEvents.id, evt.id), eq(ogPacketEvents.status, 'countdown')))
        .returning();
      if (activated && activated.roomId) {
        const meta = await serializePacketCardMeta(activated, null);
        hub?.broadcastToRoom(activated.roomId, {
          type: 'og_packet:rain_start',
          roomId: activated.roomId,
          packet: meta,
          rainDurationSec: config.allowRain ? activated.rainDurationSec : 0,
          rainPacketCount: config.rainPacketCount ?? 24,
          rainSpeed: config.rainSpeed,
          customEnvelopeAssetUrl: config.customEnvelopeAssetUrl || null,
          rainAnimationAssetUrl: config.rainAnimationAssetUrl || null,
        });
      }
    }

    // 2. Finalize finished Voice Room Coin Rains & broadcast TOP 5 OG PACKET GRABBERS once
    const top5Candidates = await db
      .select()
      .from(ogPacketEvents)
      .where(
        and(
          eq(ogPacketEvents.packetType, 'voice_room'),
          eq(ogPacketEvents.top5Broadcasted, false),
          or(
            eq(ogPacketEvents.status, 'fully_claimed'),
            and(
              eq(ogPacketEvents.status, 'active'),
              sql`${ogPacketEvents.rainStartsAt} IS NOT NULL AND (${ogPacketEvents.rainStartsAt} + make_interval(secs => ${ogPacketEvents.rainDurationSec})) <= ${now}`
            )
          )
        )
      )
      .limit(20);

    for (const evt of top5Candidates) {
      await finalizeOgPacketRain(evt.id, hub).catch((err) => {
        console.warn('[OG Packet] finalizeOgPacketRain warning:', err);
      });
    }

    // 3. Auto-expire packets & refund unclaimed remaining coins ONCE to sender's wallet
    const expiredList = await db
      .select()
      .from(ogPacketEvents)
      .where(
        and(
          inArray(ogPacketEvents.status, ['countdown', 'active']),
          lte(ogPacketEvents.expiresAt, now)
        )
      )
      .limit(25);

    for (const evt of expiredList) {
      let refundedAmount = 0;
      const updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .select()
          .from(ogPacketEvents)
          .where(eq(ogPacketEvents.id, evt.id))
          .for('update');
        if (!row || (row.status !== 'countdown' && row.status !== 'active')) {
          return null;
        }
        const rem = Math.max(0, Number(row.remainingCoins || 0));
        const alreadyRefunded = Number(row.refundedCoins || 0);
        const refundNow = rem > 0 && alreadyRefunded === 0 ? rem : 0;

        const [expRow] = await tx
          .update(ogPacketEvents)
          .set({
            status: 'expired',
            remainingCoins: 0,
            refundedCoins: alreadyRefunded + refundNow,
          })
          .where(eq(ogPacketEvents.id, row.id))
          .returning();

        if (refundNow > 0) {
          refundedAmount = refundNow;
          await ensureUserWalletExists(row.senderUid, tx);
          const [w] = await tx
            .select()
            .from(wallets)
            .where(eq(wallets.userUid, row.senderUid))
            .for('update');
          const nextCoins = Number(w?.coins ?? 0) + refundNow;
          await tx
            .update(wallets)
            .set({ coins: nextCoins, updatedAt: now })
            .where(eq(wallets.userUid, row.senderUid));
          await tx.insert(walletTransactions).values({
            txId: `TX-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
            userUid: row.senderUid,
            type: 'og_packet_refund',
            amount: refundNow,
            balanceAfter: nextCoins,
            referenceType: 'og_packet',
            referenceId: row.id,
            idempotencyKey: `ogp-refund-${row.id}`,
            description: `Expired OG Packet ${row.id} refund (+${formatCompactNumber(refundNow)} Coins)`,
            actorUid: 'system',
          });
          await tx.insert(ogPacketLogs).values({
            eventType: 'refunded',
            packetId: row.id,
            userUid: row.senderUid,
            packageId: row.packageId,
            coinsAmount: refundNow,
            detail: `Auto-expired after ${row.claimedQty}/${row.totalQty} claims; refunded ${formatCompactNumber(refundNow)} Coins`,
            suspiciousFlag: false,
          });
          await tx.insert(notifications).values({
            userUid: row.senderUid,
            type: 'system',
            title: 'OG Packet Expired — Unclaimed Coins Refunded',
            body: `${formatCompactNumber(refundNow)} unclaimed OG Coins from packet ${row.id} have been refunded to your wallet.`,
          });
        }
        return expRow;
      });

      if (updated) {
        if (updated.globalNotify) {
          hub?.broadcastAll({ type: 'og_packet:server_clear', packetId: updated.id });
        }
        if (updated.roomId) {
          hub?.broadcastToRoom(updated.roomId, {
            type: 'og_packet:expired',
            roomId: updated.roomId,
            packetId: updated.id,
          });
        }
        if (refundedAmount > 0) {
          invalidateUserViewCache(updated.senderUid);
          hub?.sendToUser(updated.senderUid, {
            type: 'user:refresh',
            reason: 'og_packet_refund',
          });
        }
      }
    }
  } finally {
    lifecycleRunning = false;
  }
}

// =============================================================================
// 5. OG PACKET COIN RAIN MULTI-GRAB ENGINE (HIDDEN IN-RAIN COINS + ATOMIC POOL)
// =============================================================================
const RAIN_GRAB_MIN_INTERVAL_MS = 180;

function computeRainEndsAt(evt: typeof ogPacketEvents.$inferSelect): Date {
  const startMs = evt.rainStartsAt
    ? evt.rainStartsAt.getTime()
    : evt.createdAt.getTime();
  const durationSec = Math.max(5, Math.min(30, Number(evt.rainDurationSec || 10)));
  return new Date(startMs + durationSec * 1000);
}

export async function joinOgPacketRainSession(params: {
  packetId: string;
  userUid: string;
}): Promise<{
  ok: true;
  packetId: string;
  packetsGrabbed: number;
  ended: boolean;
  rainEndsAt: string;
  rainDurationSec: number;
  rainPacketCount: number;
  rainSpeed: 'slow' | 'normal' | 'fast';
  totalPoolCoins: number;
  senderName: string;
  customEnvelopeAssetUrl: string | null;
  rainAnimationAssetUrl: string | null;
}> {
  await ensureMasterUpdateTablesAndSeeds();
  const config = await getOgPacketConfig();
  const now = new Date();

  const [evt] = await db
    .select()
    .from(ogPacketEvents)
    .where(eq(ogPacketEvents.id, params.packetId))
    .limit(1);

  if (!evt) throw new Error('OG Packet not found.');
  if (evt.packetType !== 'voice_room') {
    throw new Error('Coin Rain is only available for Voice Room OG Packets.');
  }
  if (evt.status === 'cancelled' || evt.status === 'expired' || evt.expiresAt.getTime() <= now.getTime()) {
    throw new Error('This OG Packet has expired.');
  }
  if (evt.status === 'countdown' && evt.rainStartsAt && evt.rainStartsAt.getTime() > now.getTime()) {
    const waitSec = Math.ceil((evt.rainStartsAt.getTime() - now.getTime()) / 1000);
    throw new Error(`OG Packet rain starts in ${waitSec}s!`);
  }

  // If countdown has reached zero but lifecycle tick hasn't flipped status yet, activate immediately
  let activeEvt = evt;
  if (evt.status === 'countdown' && (!evt.rainStartsAt || evt.rainStartsAt.getTime() <= now.getTime())) {
    const [flipped] = await db
      .update(ogPacketEvents)
      .set({ status: 'active' })
      .where(and(eq(ogPacketEvents.id, evt.id), eq(ogPacketEvents.status, 'countdown')))
      .returning();
    if (flipped) activeEvt = flipped;
  }

  const rainEndsAt = computeRainEndsAt(activeEvt);
  const ended =
    activeEvt.status === 'fully_claimed' ||
    Number(activeEvt.remainingCoins || 0) <= 0 ||
    now.getTime() >= rainEndsAt.getTime();

  const [session] = await db
    .insert(ogPacketRainSessions)
    .values({
      packetId: activeEvt.id,
      userUid: params.userUid,
      packetsGrabbed: 0,
      totalCoinsEarned: 0,
      finalized: ended,
      joinedAt: now,
    })
    .onConflictDoUpdate({
      target: [ogPacketRainSessions.packetId, ogPacketRainSessions.userUid],
      set: {
        packetId: activeEvt.id,
      },
    })
    .returning();

  const [senderProf] = await db
    .select({ displayName: profiles.displayName })
    .from(profiles)
    .where(eq(profiles.userUid, activeEvt.senderUid))
    .limit(1);

  // IMPORTANT: Never return totalCoinsEarned during an active rain!
  return {
    ok: true,
    packetId: activeEvt.id,
    packetsGrabbed: Number(session?.packetsGrabbed || 0),
    ended,
    rainEndsAt: rainEndsAt.toISOString(),
    rainDurationSec: Math.max(5, Math.min(30, Number(activeEvt.rainDurationSec || config.rainDurationSec || 10))),
    rainPacketCount: config.rainPacketCount ?? 24,
    rainSpeed: config.rainSpeed,
    totalPoolCoins: Number(activeEvt.totalCoins || 0),
    senderName: senderProf?.displayName || 'Player',
    customEnvelopeAssetUrl:
      activeEvt.customRainPacketUrl ||
      activeEvt.customCoverUrl ||
      config.customEnvelopeAssetUrl ||
      null,
    rainAnimationAssetUrl: config.rainAnimationAssetUrl || null,
  };
}

export async function grabOgPacketRainDrop(params: {
  packetId: string;
  userUid: string;
}): Promise<{
  ok: true;
  packetId: string;
  packetsGrabbed: number;
  ended: boolean;
  throttled?: boolean;
  exhaustedNow: boolean;
}> {
  await ensureMasterUpdateTablesAndSeeds();
  const config = await getOgPacketConfig();
  const now = new Date();
  const maxDropsPerUser = Math.max(5, Math.min(100, Number(config.rainPacketCount ?? 24)));

  const result = await db.transaction(async (tx) => {
    const [evt] = await tx
      .select()
      .from(ogPacketEvents)
      .where(eq(ogPacketEvents.id, params.packetId))
      .for('update');

    if (!evt) throw new Error('OG Packet not found.');
    if (evt.packetType !== 'voice_room') {
      throw new Error('Coin Rain grab is only supported on Voice Room OG Packets.');
    }

    // Ensure session exists & lock it
    await tx
      .insert(ogPacketRainSessions)
      .values({
        packetId: evt.id,
        userUid: params.userUid,
        packetsGrabbed: 0,
        totalCoinsEarned: 0,
        finalized: false,
        joinedAt: now,
      })
      .onConflictDoNothing({
        target: [ogPacketRainSessions.packetId, ogPacketRainSessions.userUid],
      });

    const [session] = await tx
      .select()
      .from(ogPacketRainSessions)
      .where(
        and(
          eq(ogPacketRainSessions.packetId, evt.id),
          eq(ogPacketRainSessions.userUid, params.userUid)
        )
      )
      .for('update');

    const currentGrabbed = Number(session?.packetsGrabbed || 0);
    const rainEndsAt = computeRainEndsAt(evt);
    const remainingCoins = Math.max(0, Number(evt.remainingCoins || 0));

    if (
      evt.status === 'fully_claimed' ||
      evt.status === 'expired' ||
      evt.status === 'cancelled' ||
      remainingCoins <= 0 ||
      now.getTime() >= rainEndsAt.getTime()
    ) {
      return {
        packetsGrabbed: currentGrabbed,
        ended: true,
        throttled: false,
        exhaustedNow: false,
      };
    }

    if (evt.status === 'countdown' && evt.rainStartsAt && evt.rainStartsAt.getTime() > now.getTime()) {
      return {
        packetsGrabbed: currentGrabbed,
        ended: false,
        throttled: true,
        exhaustedNow: false,
      };
    }

    // Anti-bot / rapid-tap throttle (>= 180ms between server credits)
    if (session?.lastGrabAt && now.getTime() - session.lastGrabAt.getTime() < RAIN_GRAB_MIN_INTERVAL_MS) {
      return {
        packetsGrabbed: currentGrabbed,
        ended: false,
        throttled: true,
        exhaustedNow: false,
      };
    }

    if (currentGrabbed >= maxDropsPerUser) {
      return {
        packetsGrabbed: currentGrabbed,
        ended: false,
        throttled: true,
        exhaustedNow: false,
      };
    }

    // Compute bounded random coin drop strictly <= remainingCoins
    let coinsAwarded = 1;
    if (remainingCoins <= 10) {
      coinsAwarded = remainingCoins;
    } else {
      const estSlotsLeft = Math.max(3, Math.min(28, maxDropsPerUser - currentGrabbed + 4));
      const baseSlice = Math.max(1, Math.floor(remainingCoins / estSlotsLeft));
      const cfgMin = Number(config.rainMinCoinsPerDrop || 0);
      const cfgMax = Number(config.rainMaxCoinsPerDrop || 0);
      const minDrop = cfgMin > 0
        ? Math.max(1, Math.min(remainingCoins, cfgMin))
        : Math.max(1, Math.floor(baseSlice * 0.25));
      const maxDrop = cfgMax > 0
        ? Math.max(minDrop, Math.min(remainingCoins, cfgMax))
        : Math.max(minDrop, Math.min(remainingCoins, Math.floor(baseSlice * 1.45)));
      coinsAwarded =
        minDrop >= maxDrop
          ? minDrop
          : minDrop + crypto.randomInt(0, maxDrop - minDrop + 1);
    }
    coinsAwarded = Math.max(1, Math.min(remainingCoins, coinsAwarded));

    const nextRemaining = remainingCoins - coinsAwarded;
    const exhaustedNow = nextRemaining <= 0;
    const nextGrabbed = currentGrabbed + 1;
    const nextUserTotal = Number(session?.totalCoinsEarned || 0) + coinsAwarded;

    // Update pool atomically
    await tx
      .update(ogPacketEvents)
      .set({
        remainingCoins: nextRemaining,
        status: exhaustedNow ? 'fully_claimed' : 'active',
      })
      .where(eq(ogPacketEvents.id, evt.id));

    // Record individual grab
    const [grabRow] = await tx
      .insert(ogPacketRainGrabs)
      .values({
        packetId: evt.id,
        sessionId: session!.id,
        userUid: params.userUid,
        coinsAwarded,
        createdAt: now,
      })
      .returning();

    // Update participant rain session
    await tx
      .update(ogPacketRainSessions)
      .set({
        packetsGrabbed: nextGrabbed,
        totalCoinsEarned: nextUserTotal,
        lastGrabAt: now,
      })
      .where(eq(ogPacketRainSessions.id, session!.id));

    // Immediately credit wallet atomically so early disconnect NEVER loses coins
    await ensureUserWalletExists(params.userUid, tx);
    const [wallet] = await tx
      .select()
      .from(wallets)
      .where(eq(wallets.userUid, params.userUid))
      .for('update');
    const nextBalance = Number(wallet?.coins ?? 0) + coinsAwarded;
    await tx
      .update(wallets)
      .set({ coins: nextBalance, updatedAt: now })
      .where(eq(wallets.userUid, params.userUid));

    await tx.insert(walletTransactions).values({
      txId: `TX-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
      userUid: params.userUid,
      type: 'og_packet_rain_grab',
      amount: coinsAwarded,
      balanceAfter: nextBalance,
      referenceType: 'og_packet',
      referenceId: evt.id,
      idempotencyKey: `ogp-rain-grab:${grabRow.id}`,
      description: `OG Packet Coin Rain drop #${nextGrabbed} (${evt.id})`,
      actorUid: params.userUid,
    });

    return {
      packetsGrabbed: nextGrabbed,
      ended: exhaustedNow,
      throttled: false,
      exhaustedNow,
    };
  });

  if (!result.throttled) {
    invalidateUserViewCache(params.userUid);
  }

  // IMPORTANT: Never expose coinsAwarded or totalCoinsEarned in this response!
  return {
    ok: true,
    packetId: params.packetId,
    packetsGrabbed: result.packetsGrabbed,
    ended: result.ended,
    throttled: result.throttled,
    exhaustedNow: result.exhaustedNow,
  };
}

export async function finalizeOgPacketRain(
  packetId: string,
  hub?: {
    broadcastToRoom: (roomId: string, msg: Record<string, unknown>) => void;
    sendToUser: (uid: string, msg: Record<string, unknown>) => void;
    broadcastAll: (msg: Record<string, unknown>) => void;
  } | null
): Promise<{
  finalizedParticipants: number;
  senderName: string;
}> {
  await ensureMasterUpdateTablesAndSeeds();
  const config = await getOgPacketConfig();
  const now = new Date();

  const txData = await db.transaction(async (tx) => {
    const [evt] = await tx
      .select()
      .from(ogPacketEvents)
      .where(eq(ogPacketEvents.id, packetId))
      .for('update');
    if (!evt) return null;

    const sessions = await tx
      .select()
      .from(ogPacketRainSessions)
      .where(eq(ogPacketRainSessions.packetId, evt.id));

    const unfinalized = sessions.filter((s) => !s.finalized);

    let totalClaimersWithCoins = 0;
    for (const s of sessions) {
      const earned = Number(s.totalCoinsEarned || 0);
      if (earned > 0) {
        totalClaimersWithCoins += 1;
        await tx
          .insert(ogPacketClaims)
          .values({
            packetId: evt.id,
            claimerUid: s.userUid,
            coinsClaimed: earned,
            isLucky: false,
            claimedAt: now,
          })
          .onConflictDoUpdate({
            target: [ogPacketClaims.packetId, ogPacketClaims.claimerUid],
            set: {
              coinsClaimed: earned,
            },
          });
      }
      if (!s.finalized) {
        await tx
          .update(ogPacketRainSessions)
          .set({ finalized: true })
          .where(eq(ogPacketRainSessions.id, s.id));
        if (earned > 0) {
          await tx.insert(ogPacketLogs).values({
            eventType: 'rain_completed',
            packetId: evt.id,
            userUid: s.userUid,
            packageId: evt.packageId,
            coinsAmount: earned,
            detail: `Grabbed ${s.packetsGrabbed} packets in Coin Rain`,
            suspiciousFlag: false,
          });
        }
      }
    }

    // Highlight Lucky User (highest coinsClaimed)
    const topClaim = await tx
      .select({ id: ogPacketClaims.id })
      .from(ogPacketClaims)
      .where(eq(ogPacketClaims.packetId, evt.id))
      .orderBy(desc(ogPacketClaims.coinsClaimed), asc(ogPacketClaims.claimedAt))
      .limit(1);
    if (topClaim[0]) {
      await tx
        .update(ogPacketClaims)
        .set({ isLucky: false })
        .where(eq(ogPacketClaims.packetId, evt.id));
      await tx
        .update(ogPacketClaims)
        .set({ isLucky: true })
        .where(eq(ogPacketClaims.id, topClaim[0].id));
    }

    const shouldBroadcastTop5 = !evt.top5Broadcasted;
    await tx
      .update(ogPacketEvents)
      .set({
        claimedQty: Math.max(evt.claimedQty, totalClaimersWithCoins),
        top5Broadcasted: true,
      })
      .where(eq(ogPacketEvents.id, evt.id));

    const [senderProf] = await tx
      .select({ displayName: profiles.displayName })
      .from(profiles)
      .where(eq(profiles.userUid, evt.senderUid))
      .limit(1);

    return {
      evt,
      senderName: senderProf?.displayName || 'Player',
      unfinalized,
      shouldBroadcastTop5,
    };
  });

  if (!txData) return { finalizedParticipants: 0, senderName: 'Player' };

  const { evt, senderName, unfinalized, shouldBroadcastTop5 } = txData;

  for (const s of unfinalized) {
    invalidateUserViewCache(s.userUid);
    const updatedUser = await getFullUserView(s.userUid, { bypassCache: true }).catch(() => null);
    hub?.sendToUser(s.userUid, {
      type: 'og_packet:rain_completed',
      event: {
        packetId: evt.id,
        roomId: evt.roomId || null,
        senderName,
        totalPacketsGrabbed: Number(s.packetsGrabbed || 0),
        totalCoinsEarned: Number(s.totalCoinsEarned || 0),
        totalPoolCoins: Number(evt.totalCoins || 0),
      },
    });
    if (updatedUser) {
      hub?.sendToUser(s.userUid, {
        type: 'wallet:updated',
        coins: updatedUser.coins,
      });
      hub?.sendToUser(s.userUid, {
        type: 'user:refresh',
        reason: 'og_packet_rain_completed',
      });
    }
  }

  if (shouldBroadcastTop5 && evt.roomId && config.showTop5Grabbers) {
    const detail = await getOgPacketDetail(evt.id, null).catch(() => null);
    if (detail && detail.top5.length > 0) {
      hub?.broadcastToRoom(evt.roomId, {
        type: 'og_packet:top5',
        roomId: evt.roomId,
        packetId: evt.id,
        senderName: detail.packet.senderName,
        totalCoins: detail.packet.totalCoins,
        totalQty: detail.packet.totalQty,
        grabbers: detail.top5,
      });
    }
    if (evt.globalNotify && Number(evt.remainingCoins || 0) <= 0) {
      hub?.broadcastAll({ type: 'og_packet:server_clear', packetId: evt.id });
    }
  }

  return {
    finalizedParticipants: unfinalized.length,
    senderName,
  };
}

export async function getOgPacketRainSummary(params: {
  packetId: string;
  userUid: string;
  hub?: {
    broadcastToRoom: (roomId: string, msg: Record<string, unknown>) => void;
    sendToUser: (uid: string, msg: Record<string, unknown>) => void;
    broadcastAll: (msg: Record<string, unknown>) => void;
  } | null;
}): Promise<{
  ok: true;
  completed: boolean;
  packetId: string;
  roomId: string | null;
  senderName: string;
  totalPacketsGrabbed: number;
  totalCoinsEarned?: number;
  totalPoolCoins: number;
  rainEndsAt: string;
  top5?: OgPacketTop5Entry[];
}> {
  await ensureMasterUpdateTablesAndSeeds();
  const now = new Date();
  const [evt] = await db
    .select()
    .from(ogPacketEvents)
    .where(eq(ogPacketEvents.id, params.packetId))
    .limit(1);
  if (!evt) throw new Error('OG Packet not found.');

  const rainEndsAt = computeRainEndsAt(evt);
  const completed =
    evt.status === 'fully_claimed' ||
    evt.status === 'expired' ||
    evt.status === 'cancelled' ||
    Number(evt.remainingCoins || 0) <= 0 ||
    now.getTime() >= rainEndsAt.getTime();

  if (completed) {
    await finalizeOgPacketRain(evt.id, params.hub || null).catch(() => {});
  }

  const [[session], [senderProf]] = await Promise.all([
    db
      .select()
      .from(ogPacketRainSessions)
      .where(
        and(
          eq(ogPacketRainSessions.packetId, evt.id),
          eq(ogPacketRainSessions.userUid, params.userUid)
        )
      )
      .limit(1),
    db
      .select({ displayName: profiles.displayName })
      .from(profiles)
      .where(eq(profiles.userUid, evt.senderUid))
      .limit(1),
  ]);

  const senderName = senderProf?.displayName || 'Player';
  const totalPacketsGrabbed = Number(session?.packetsGrabbed || 0);

  if (!completed) {
    // Still active: DO NOT leak coin totals!
    return {
      ok: true,
      completed: false,
      packetId: evt.id,
      roomId: evt.roomId || null,
      senderName,
      totalPacketsGrabbed,
      totalPoolCoins: Number(evt.totalCoins || 0),
      rainEndsAt: rainEndsAt.toISOString(),
    };
  }

  const detail = await getOgPacketDetail(evt.id, params.userUid).catch(() => null);
  return {
    ok: true,
    completed: true,
    packetId: evt.id,
    roomId: evt.roomId || null,
    senderName,
    totalPacketsGrabbed,
    totalCoinsEarned: Number(session?.totalCoinsEarned || 0),
    totalPoolCoins: Number(evt.totalCoins || 0),
    rainEndsAt: rainEndsAt.toISOString(),
    top5: detail?.top5 || [],
  };
}

