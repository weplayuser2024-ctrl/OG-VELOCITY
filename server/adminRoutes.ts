import crypto from 'crypto';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import appletFirebaseConfig from '../firebase-applet-config.json' with { type: 'json' };
import { db, getDbPoolHealth, pool } from '../src/db/index.ts';
import QRCode from 'qrcode';
import { voiceInfra } from './voiceInfrastructure.ts';
import { systemMonitor } from './systemMonitor.ts';
import { redisBus } from './redisBus.ts';
import { s3Storage } from './s3Storage.ts';
import { fcmPush } from './fcmPush.ts';
import {
  ADMIN_PANEL_ROLES,
  APP_PERMISSIONS_CATALOG,
  addUserAdminNote,
  adminAdjustCoinsBatch,
  adminApproveCustomGift,
  adminAssignUserCustomTitle,
  adminConfigureRingChannelsAtomic,
  adminDistributeRingsBatch,
  adminGetTaskProgressList,
  adminGrantVipSubscription,
  adminListCustomGifts,
  adminListGiftHistory,
  adminListRingDistributions,
  adminRejectCustomGift,
  adminRevokeRingDistribution,
  adminToggleWalletFreeze,
  adminUpdateCustomGift,
  adminAdjustUserCharmAtomic,
  adminUpdateUserTaskProgress,
  approvePaymentOrder,
  assignAdminUserPermissions,
  createOfficialVoiceRoomAdmin,
  createUserBan,
  deleteEmoteCatalogItem,
  deleteGrandOffer,
  deleteProfileAnimation,
  deleteShopItem,
  ensureOfficialRoomsSecurityState,
  executeAllUsersCharmResetAtomic,
  executeNonOfficialRoomsCleanupAtomic,
  getAdminPermissionHistory,
  getAdminPermissionSets,
  getAdminUserInspection,
  getAppConfig,
  getAppThemeConfig,
  getEffectiveAdminPermissions,
  getFullUserView,
  getGiftAnimationDurations,
  getGiftCategories,
  getHomeBannersConfig,
  getPaymentQrVersions,
  getPermanentUpiConfig,
  getRoomHighLevelBenefits,
  getUserGuardRanking,
  getVipDecayConfig,
  invalidateUserViewCache,
  isAppAdminRole,
  isContentGiftAdminRole,
  isSafeMediaReference,
  listEmotesCatalog,
  listGrandOffers,
  listProfileAnimations,
  listShopItems,
  listUserBans,
  listVipLevelConfigs,
  lookupUserCharmSummary,
  mapUidsToPublicIds,
  OG_BABA_DISPLAY_NAME,
  OG_BABA_PUBLIC_ID,
  OG_BABA_UID,
  ensureOgBabaSystemAccount,
  formatOgBabaBroadcastBody,
  getOgBabaProfile,
  listOgBabaBroadcastHistory,
  makeDmThreadId,
  markOgBabaRead,
  previewAllUsersCharmReset,
  previewNonOfficialRoomsCleanup,
  publishAppThemeConfig,
  publishOfficialOgBabaBroadcast,
  rejectPaymentOrder,
  reopenVoiceRoom,
  resolveUserByUidOrPublicId,
  resolveUserCustomTitle,
  restoreDefaultAppThemeConfig,
  revokeUserBan,
  runVipDecaySweep,
  sanitizeUserForClient,
  saveMediaAsset,
  saveRoomHighLevelBenefits,
  getGiftAccessConfigs,
  setGiftAccessConfig,
  setGiftAnimationDuration,
  setGiftCategory,
  type GiftCategoryValue,
  superAdminSetVip,
  syncOfficialAdminExclusiveFrame,
  unlockProfileAnimationForUser,
  updateAppConfig,
  updateAppThemeConfig,
  updateHomeBannersConfig,
  updateOfficialVoiceRoomAdmin,
  getDailyLoginRewardConfig,
  saveDailyLoginRewardConfig,
  GABBAR_JII_PUBLIC_ID,
  GABBAR_JII_DISPLAY_NAME,
  GABBAR_JII_UID,
  getGabbarJiiProfile,
  updateGabbarJiiProfilePhoto,
  updateOgBabaProfilePhoto,
  updatePermanentUpiConfig,
  updateVipDecayConfig,
  upsertAdminPermissionSet,
  upsertEmoteCatalogItem,
  upsertGrandOffer,
  upsertProfileAnimation,
  upsertShopItem,
  upsertVipLevelConfig,
  deleteVelocityOfficialMoment,
  getVelocityOfficialProfile,
  listVelocityOfficialMoments,
  publishVelocityOfficialMoment,
  updateVelocityOfficialProfilePhoto,
  addReservedCustomRoomId,
  deleteAnimatedSeatStyle,
  deleteReservedCustomRoomId,
  deleteRoomBackground,
  getRoomLevelUpAnimConfig,
  getVipFeatureUnlocksConfig,
  getVipServerNotificationConfig,
  listAnimatedSeatStyles,
  listCuratedRoomBackgrounds,
  listMasterTransactionAndRewardLogs,
  listReservedCustomRoomIds,
  listRoomLevelConfigs,
  maybeRecordVipUpgradeBroadcast,
  saveRoomLevelUpAnimConfig,
  saveVipFeatureUnlocksConfig,
  saveVipServerNotificationConfig,
  setCustomRoomIdAtomic,
  upsertAnimatedSeatStyle,
  upsertRoomBackground,
  upsertRoomLevelConfig,
  type AccountRole,
  type BanType,
  type CustomTitleDuration,
  type CustomTitleId,
  type FullUserView,
} from '../src/db/repository.ts';
import {
  deleteAdminMusicTrack,
  deleteLegalDocumentAdmin,
  listAllAdminMusicTracks,
  listLegalDocumentsForUser,
  toggleAdminMusicTrack,
  upsertAdminMusicTrack,
  upsertLegalDocumentAdmin,
} from './upgradeService.ts';
import {
  adminGrantOgPacketToUser,
  assignCustomTitlesBulk,
  createCustomTitleCatalogItem,
  deleteCustomTitleCatalogItem,
  deleteOgPacketPackage,
  getGiftServerConfig,
  getOgPacketConfig,
  getUserOgPacketBag,
  getUsersActiveCustomTitlesMap,
  listAdminOgPacketLogs,
  listCustomTitlesCatalog,
  listGiftServerHistory,
  listOgPacketPackages,
  listTitleAssignmentHistory,
  removeCustomTitleFromUser,
  toggleGiftServerNotifyForGift,
  updateCustomTitleCatalogItem,
  updateGiftServerConfig,
  updateOgPacketConfig,
  upsertOgPacketPackage,
} from './masterUpdateService.ts';
import {
  adminUsers,
  auditLogs,
  coinPackages,
  crashReports,
  events,
  giftTransactions,
  gifts,
  messages,
  notifications,
  paymentOrders,
  platformSettings,
  posts,
  profiles,
  reports,
  rolesPermissions,
  roomBackgrounds,
  tasks,
  users,
  vipMemberships,
  vipPackages,
  vipPointLedger,
  vipSubscriptionHistory,
  voiceRooms,
  walletTransactions,
  wallets,
} from '../src/db/schema.ts';
import type { RealtimeHub } from './realtime.ts';

export interface AdminAuthedRequest extends Request {
  authUser?: FullUserView;
}

export function createAdminRouter(options: {
  requireAuth: (req: Request, res: Response, next: NextFunction) => void;
  getRealtimeHub?: () => RealtimeHub | null;
  invalidateCatalogCache?: () => void;
  getHttpMetrics?: () => {
    totalRequests: number;
    sampleCount: number;
    avgMs: number;
    p50Ms: number;
    p95Ms: number;
    error5xxCount: number;
    recentServerErrors: Array<{ method: string; path: string; status: number; at: string }>;
  };
}) {
  const router = Router();

  const requireAdminRole = (allowedRoles?: AccountRole[], requiredPermission?: string) => {
    return async (req: AdminAuthedRequest, res: Response, next: NextFunction) => {
      const user = req.authUser;
      if (!user || !ADMIN_PANEL_ROLES.has(user.role)) {
        res.status(403).json({ error: 'Admin panel access denied.' });
        return;
      }
      if (user.role === 'super_admin') {
        next();
        return;
      }
      const roleAllowed = !allowedRoles || allowedRoles.includes(user.role);
      if (roleAllowed) {
        next();
        return;
      }
      if (requiredPermission) {
        const effectivePerms = await getEffectiveAdminPermissions(user.uid, user.role);
        if (effectivePerms.includes('*') || effectivePerms.includes(requiredPermission)) {
          next();
          return;
        }
      }
      res.status(403).json({ error: `Role "${user.role}" does not have permission for this action.` });
    };
  };

  const GAME_ADMIN_ALLOWED_PATTERNS: RegExp[] = [
    /^\/stats$/,
    /^\/events(\/[^/]+)?$/,
    /^\/tasks(\/progress|\/[^/]+)?$/,
  ];

  const CONTENT_GIFT_ADMIN_ALLOWED_PATTERNS: RegExp[] = [
    /^\/stats$/,
    /^\/gifts(\/history|\/[^/]+)?$/,
    /^\/emotes(\/[^/]+)?$/,
    /^\/profile-animations(\/[^/]+)?$/,
    /^\/backgrounds(\/[^/]+)?$/,
    /^\/events(\/[^/]+)?$/,
    /^\/banners$/,
    /^\/music(\/[^/]+(\/toggle)?)?$/,
  ];

  const enforceRoleScope = (req: AdminAuthedRequest, res: Response, next: NextFunction) => {
    const user = req.authUser;
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (user.role === 'game_admin') {
      const reqPath = req.path || '/';
      const permitted = GAME_ADMIN_ALLOWED_PATTERNS.some((rx) => rx.test(reqPath));
      if (!permitted) {
        res.status(403).json({
          error: 'Game Admin role is strictly limited to authorized game, event, and task management features.',
        });
        return;
      }
    }
    if (isContentGiftAdminRole(user.role)) {
      const reqPath = req.path || '/';
      const permitted = CONTENT_GIFT_ADMIN_ALLOWED_PATTERNS.some((rx) => rx.test(reqPath));
      if (!permitted) {
        res.status(403).json({
          error:
            'Content & Gift Admin role is strictly limited to gifts/animations, room backgrounds, event posters, and home banners.',
        });
        return;
      }
    }
    next();
  };

  router.use(options.requireAuth, requireAdminRole(), enforceRoleScope);

  // 1. Dashboard Overview Stats
  router.get('/stats', async (_req, res) => {
    try {
      const [
        userCounts,
        vipCounts,
        walletAgg,
        pendingPayments,
        approvedRev,
        giftAgg,
        openReports,
        roomCount,
        eventCount,
      ] = await Promise.all([
        db
          .select({
            total: sql<number>`COUNT(*)`,
            active: sql<number>`COUNT(*) FILTER (WHERE ${users.accountStatus} = 'active')`,
            suspended: sql<number>`COUNT(*) FILTER (WHERE ${users.accountStatus} = 'suspended')`,
            banned: sql<number>`COUNT(*) FILTER (WHERE ${users.accountStatus} = 'banned')`,
          })
          .from(users),
        db
          .select({ activeVip: sql<number>`COUNT(*) FILTER (WHERE ${vipMemberships.vipStatus} = 'active')` })
          .from(vipMemberships),
        db.select({ totalCoins: sql<number>`COALESCE(SUM(${wallets.coins}), 0)` }).from(wallets),
        db
          .select({ count: sql<number>`COUNT(*)` })
          .from(paymentOrders)
          .where(eq(paymentOrders.status, 'pending_review')),
        db
          .select({ inr: sql<number>`COALESCE(SUM(${paymentOrders.amountInr}), 0)` })
          .from(paymentOrders)
          .where(eq(paymentOrders.status, 'approved')),
        db.select({ count: sql<number>`COUNT(*)` }).from(giftTransactions),
        db.select({ count: sql<number>`COUNT(*)` }).from(reports).where(eq(reports.status, 'open')),
        db.select({ count: sql<number>`COUNT(*)` }).from(voiceRooms).where(eq(voiceRooms.status, 'active')),
        db.select({ count: sql<number>`COUNT(*)` }).from(events).where(eq(events.status, 'live')),
      ]);

      res.json({
        ok: true,
        stats: {
          totalUsers: Number(userCounts[0]?.total ?? 0),
          activeUsers: Number(userCounts[0]?.active ?? 0),
          suspendedUsers: Number(userCounts[0]?.suspended ?? 0),
          bannedUsers: Number(userCounts[0]?.banned ?? 0),
          activeVipUsers: Number(vipCounts[0]?.activeVip ?? 0),
          totalCoinsInCirculation: Number(walletAgg[0]?.totalCoins ?? 0),
          pendingPaymentReviews: Number(pendingPayments[0]?.count ?? 0),
          approvedRevenueInr: Number(approvedRev[0]?.inr ?? 0),
          totalGiftTransactions: Number(giftAgg[0]?.count ?? 0),
          openReports: Number(openReports[0]?.count ?? 0),
          totalVoiceRooms: Number(roomCount[0]?.count ?? 0),
          liveEvents: Number(eventCount[0]?.count ?? 0),
        },
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load stats.' });
    }
  });

  // 1B. Live Server Infrastructure, DB Pool, Realtime & Crash Telemetry Metrics (NO fake metrics)
  router.get('/server-metrics', requireAdminRole(['admin', 'super_admin']), async (_req, res) => {
    try {
      const [userCountRes, dbSizeRes, crashCountRes, recentCrashes] = await Promise.all([
        db.select({ total: sql<number>`COUNT(*)` }).from(users),
        pool
          .query<{ size_bytes: string }>('SELECT pg_database_size(current_database()) AS size_bytes')
          .catch(() => ({ rows: [{ size_bytes: '0' }] })),
        db.select({ total: sql<number>`COUNT(*)` }).from(crashReports).catch(() => [{ total: 0 }]),
        db
          .select({
            id: crashReports.id,
            platform: crashReports.platform,
            appVersion: crashReports.appVersion,
            source: crashReports.source,
            message: crashReports.message,
            url: crashReports.url,
            createdAt: crashReports.createdAt,
          })
          .from(crashReports)
          .orderBy(desc(crashReports.createdAt))
          .limit(12)
          .catch(() => []),
      ]);

      const hub = options.getRealtimeHub?.();
      const rt = hub
        ? hub.getMetricsSnapshot()
        : {
            concurrentConnections: 0,
            authenticatedUsers: 0,
            activeVoiceRooms: 0,
            liveRoomParticipants: 0,
            activeGameMatches: 0,
          };

      const http = options.getHttpMetrics?.() || {
        totalRequests: 0,
        sampleCount: 0,
        avgMs: 0,
        p50Ms: 0,
        p95Ms: 0,
        error5xxCount: 0,
        recentServerErrors: [],
      };

      const mem = process.memoryUsage();
      const dbSizeBytes = Number(dbSizeRes.rows[0]?.size_bytes ?? 0);

      const turnConfigured = Boolean(
        (process.env.ICE_SERVERS_JSON && /turns?:/i.test(process.env.ICE_SERVERS_JSON)) ||
          (process.env.TURN_URLS && process.env.TURN_URLS.trim()) ||
          (process.env.TURN_URL && process.env.TURN_URL.trim())
      );
      const voiceInfrastructure = voiceInfra.getSnapshot({
        wsRooms: hub ? hub.getRoomOccupancySummary() : [],
        turnConfigured,
      });

      const dbHealth = getDbPoolHealth();
      res.json({
        ok: true,
        metrics: {
          timestamp: new Date().toISOString(),
          uptimeSeconds: Math.round(process.uptime()),
          registeredUsers: Number(userCountRes[0]?.total ?? 0),
          realtime: rt,
          http,
          database: {
            ...dbHealth,
            dbSizeBytes,
            dbSizeMb: Math.round((dbSizeBytes / (1024 * 1024)) * 100) / 100,
          },
          process: {
            rssMb: Math.round((mem.rss / (1024 * 1024)) * 10) / 10,
            heapUsedMb: Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10,
            heapTotalMb: Math.round((mem.heapTotal / (1024 * 1024)) * 10) / 10,
            nodeVersion: process.version,
          },
          system: systemMonitor.getSnapshot(),
          redis: redisBus.getMetrics(),
          storage: s3Storage.getMetrics(),
          push: fcmPush.getMetrics(),
          crashes: {
            totalReports: Number(crashCountRes[0]?.total ?? 0),
            recent: recentCrashes,
          },
          voiceProvider: voiceInfrastructure.provider,
          voiceInfrastructure,
        },
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load server metrics.' });
    }
  });

  // 2. Users Management (search, inspect, suspend/ban/restore, history)
  router.get('/users', async (req, res) => {
    const q = String(req.query.q || '').trim();
    const limit = Math.min(100, Math.max(10, Number(req.query.limit || 50)));

    const rows = await db
      .select({
        uid: users.uid,
        publicId: users.publicId,
        email: users.email,
        phone: users.phone,
        primaryProvider: users.primaryProvider,
        role: users.role,
        accountStatus: users.accountStatus,
        banReason: users.banReason,
        customTitleId: users.customTitleId,
        customTitleExpiresAt: users.customTitleExpiresAt,
        customTitleAssignedBy: users.customTitleAssignedBy,
        customTitleAssignedAt: users.customTitleAssignedAt,
        createdAt: users.createdAt,
        lastLoginAt: users.lastLoginAt,
        name: profiles.displayName,
        handle: profiles.handle,
        photoUrl: profiles.photoUrl,
        coins: wallets.coins,
        walletFrozen: wallets.isFrozen,
        vipLevel: vipMemberships.vipLevel,
        vipStatus: vipMemberships.vipStatus,
        vipGrowth: vipMemberships.vipGrowth,
        vipExpiresAt: vipMemberships.expiresAt,
        vipActivatedAt: vipMemberships.activatedAt,
        vipPlanLabel: vipMemberships.planLabel,
        vipCustomBenefits: vipMemberships.customBenefits,
      })
      .from(users)
      .leftJoin(profiles, eq(users.uid, profiles.userUid))
      .leftJoin(wallets, eq(users.uid, wallets.userUid))
      .leftJoin(vipMemberships, eq(users.uid, vipMemberships.userUid))
      .where(
        q
          ? or(
              eq(users.uid, q),
              ilike(users.publicId, `%${q}%`),
              ilike(users.email, `%${q}%`),
              ilike(users.phone, `%${q}%`),
              ilike(profiles.displayName, `%${q}%`)
            )
          : undefined
      )
      .orderBy(desc(users.createdAt))
      .limit(limit);

    const uids = rows.map((r) => r.uid);
    const activeTitlesMap: Awaited<ReturnType<typeof getUsersActiveCustomTitlesMap>> =
      await getUsersActiveCustomTitlesMap(uids).catch(() => ({}));

    res.json({
      ok: true,
      users: rows.map((r) => {
        const legacyTitle = resolveUserCustomTitle(r);
        const multiList = activeTitlesMap[r.uid] || [];
        const customTitlesList = multiList.length > 0 ? multiList : legacyTitle ? [legacyTitle] : [];
        return {
          ...r,
          customTitle: customTitlesList[0] ?? null,
          customTitles: customTitlesList,
        };
      }),
    });
  });

  router.post(
    '/users/:uid/title',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const targetIdentifier = String(req.params.uid || '').trim();
        const rawTitleIds = Array.isArray(req.body?.titleIds)
          ? req.body.titleIds.map((x: unknown) => String(x || '').trim()).filter(Boolean)
          : req.body?.titleId
            ? [String(req.body.titleId).trim()]
            : [];
        const duration = String(req.body?.duration || 'permanent').trim() || 'permanent';
        const expiresAt = typeof req.body?.expiresAt === 'string' ? req.body.expiresAt : null;

        let targetUid = targetIdentifier;
        let targetPublicId = targetIdentifier;
        let customTitlesAfter: any[] = [];

        if (rawTitleIds.length === 0) {
          const rm = await removeCustomTitleFromUser({
            actorUid: req.authUser!.uid,
            actorRole: req.authUser!.role,
            targetIdentifier,
          });
          targetUid = rm.targetUid;
          targetPublicId = rm.targetPublicId;
          customTitlesAfter = rm.customTitles;
        } else {
          const assigned = await assignCustomTitlesBulk({
            actorUid: req.authUser!.uid,
            actorRole: req.authUser!.role,
            targetIdentifiers: [targetIdentifier],
            titleIds: rawTitleIds,
            duration,
            expiresAt,
            replaceExisting: req.body?.replaceExisting !== false,
            note: typeof req.body?.note === 'string' ? req.body.note : undefined,
          });
          const first = assigned.updatedUsers[0];
          if (first) {
            targetUid = first.uid;
            targetPublicId = first.publicId;
            customTitlesAfter = first.customTitles;
          }
        }

        const updatedUser = await getFullUserView(targetUid, { bypassCache: true });
        const sanitized = updatedUser ? sanitizeUserForClient(updatedUser) : null;
        const hub = options.getRealtimeHub?.();
        if (sanitized) {
          hub?.sendToUser(targetUid, { type: 'user:refresh', user: sanitized });
          void hub?.refreshParticipantSocialState([targetUid]).catch(() => {});
        }
        hub?.broadcastAll({
          type: 'profile:title_updated',
          targetPublicId,
          customTitle: customTitlesAfter[0] ?? null,
          customTitles: customTitlesAfter,
        });
        res.json({
          ok: true,
          targetUid,
          targetPublicId,
          customTitle: customTitlesAfter[0] ?? null,
          customTitles: customTitlesAfter,
          user: sanitized,
        });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to assign custom title.' });
      }
    }
  );

  router.delete(
    '/users/:uid/title',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const result = await removeCustomTitleFromUser({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          targetIdentifier: String(req.params.uid || '').trim(),
        });
        const updatedUser = await getFullUserView(result.targetUid, { bypassCache: true });
        const sanitized = updatedUser ? sanitizeUserForClient(updatedUser) : null;
        const hub = options.getRealtimeHub?.();
        if (sanitized) {
          hub?.sendToUser(result.targetUid, { type: 'user:refresh', user: sanitized });
          void hub?.refreshParticipantSocialState([result.targetUid]).catch(() => {});
        }
        hub?.broadcastAll({
          type: 'profile:title_updated',
          targetPublicId: result.targetPublicId,
          customTitle: null,
          customTitles: [],
        });
        res.json({ ok: true, ...result, customTitle: null, user: sanitized });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to remove custom title.' });
      }
    }
  );

  router.get('/users/:uid/history', async (req, res) => {
    const resolved = await resolveUserByUidOrPublicId(String(req.params.uid));
    if (!resolved) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const targetUid = resolved.uid;
    const [walletTx, orders, subHistory, pointLedger, userDetail] = await Promise.all([
      db
        .select()
        .from(walletTransactions)
        .where(eq(walletTransactions.userUid, targetUid))
        .orderBy(desc(walletTransactions.createdAt))
        .limit(30),
      db
        .select()
        .from(paymentOrders)
        .where(eq(paymentOrders.userUid, targetUid))
        .orderBy(desc(paymentOrders.createdAt))
        .limit(20),
      db
        .select()
        .from(vipSubscriptionHistory)
        .where(eq(vipSubscriptionHistory.userUid, targetUid))
        .orderBy(desc(vipSubscriptionHistory.createdAt))
        .limit(25),
      db
        .select()
        .from(vipPointLedger)
        .where(eq(vipPointLedger.userUid, targetUid))
        .orderBy(desc(vipPointLedger.createdAt))
        .limit(40),
      getFullUserView(targetUid),
    ]);
    res.json({
      ok: true,
      user: userDetail,
      walletTransactions: walletTx,
      paymentOrders: orders,
      vipSubscriptionHistory: subHistory,
      vipPointLedger: pointLedger,
    });
  });

  router.post(
    '/users/:uid/status',
    requireAdminRole(['moderator', 'admin', 'super_admin']),
    async (req: AdminAuthedRequest, res) => {
      const resolved = await resolveUserByUidOrPublicId(String(req.params.uid));
      const targetUid = resolved?.uid || String(req.params.uid);
      const status = String(req.body?.status || '').toLowerCase();
      const reason = String(req.body?.reason || '').trim();
      if (!['active', 'suspended', 'banned'].includes(status)) {
        res.status(400).json({ error: 'Invalid account status.' });
        return;
      }
      if (targetUid === req.authUser!.uid) {
        res.status(400).json({ error: 'Cannot suspend/ban your own account.' });
        return;
      }

      const [targetUser] = await db.select().from(users).where(eq(users.uid, targetUid));
      if (!targetUser) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      if (targetUser.role === 'super_admin' && req.authUser!.role !== 'super_admin') {
        res.status(403).json({ error: 'Cannot change Super Admin status.' });
        return;
      }
      if (targetUser.role === 'admin' && !['admin', 'super_admin'].includes(req.authUser!.role)) {
        res.status(403).json({ error: 'Only Admin or Super Admin can change an App Admin account status.' });
        return;
      }

      await db.transaction(async (tx) => {
        await tx
          .update(users)
          .set({
            accountStatus: status,
            banReason: status === 'active' ? null : reason || 'Moderated by Admin',
            updatedAt: new Date(),
          })
          .where(eq(users.uid, targetUid));

        await tx.insert(auditLogs).values({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          action: `user_status_${status}`,
          targetType: 'user',
          targetId: targetUid,
          details: { status, reason },
        });
      });

      invalidateUserViewCache(targetUid);
      if (status === 'banned' || status === 'suspended') {
        const hub = options.getRealtimeHub?.();
        if (hub) {
          await hub
            .enforceRealtimeBan(targetUid, 'complete', reason || 'Moderated by Admin')
            .catch(() => undefined);
        }
      }
      const updated = await getFullUserView(targetUid, { bypassCache: true });
      res.json({ ok: true, user: updated });
    }
  );

  // Admin & Super Admin: Grant/Extend VIP Subscription by Duration (Months Only — No VIP Level selection)
  router.post(
    '/vip-subscriptions/grant',
    requireAdminRole(['admin', 'super_admin']),
    async (req: AdminAuthedRequest, res) => {
      if (req.body?.vipLevel !== undefined && req.body?.vipLevel !== null) {
        res.status(400).json({
          error:
            'VIP level selection is forbidden on subscription grants. Subscriptions always start at VIP 1 (or preserve earned progression).',
        });
        return;
      }
      const rawTarget = String(req.body?.targetUserUid || req.body?.targetUid || '').trim();
      const months = Number(req.body?.months);
      const reason = String(req.body?.reason || '').trim();
      if (!rawTarget) {
        res.status(400).json({ error: 'Target Public User ID is required.' });
        return;
      }
      if (reason.length < 3) {
        res.status(400).json({ error: 'Mandatory reason (at least 3 characters) is required.' });
        return;
      }
      const resolved = await resolveUserByUidOrPublicId(rawTarget);
      if (!resolved) {
        res.status(404).json({ error: 'Target user not found.' });
        return;
      }
      try {
        const beforeUser = await getFullUserView(resolved.uid, { bypassCache: true }).catch(() => null);
        const beforeVip = String(beforeUser?.vipStatus || '').toLowerCase() === 'active' ? Number(beforeUser?.vipLevel || 0) : 0;
        const updated = await adminGrantVipSubscription({
          adminUid: req.authUser!.uid,
          adminRole: req.authUser!.role,
          targetUserUid: resolved.uid,
          months,
          reason,
        });
        const hub = options.getRealtimeHub?.();
        hub?.sendToUser(resolved.uid, {
          type: 'user:refresh',
          user: updated ? sanitizeUserForClient(updated) : null,
        });
        const afterVip = String(updated?.vipStatus || '').toLowerCase() === 'active' ? Number(updated?.vipLevel || 0) : 0;
        if (afterVip > beforeVip) {
          void maybeRecordVipUpgradeBroadcast({
            userUid: resolved.uid,
            fromLevel: beforeVip,
            toLevel: afterVip,
          })
            .then((evt) => {
              if (evt) hub?.broadcastAll({ type: 'vip:level_up_banner', event: evt });
            })
            .catch(() => {});
        }
        res.json({ ok: true, user: updated ? sanitizeUserForClient(updated) : null });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'VIP grant failed.' });
      }
    }
  );

  // Admin VIP Control Overview: Subscription Grant History, Renewal History & Point Decay Logs
  router.get(
    '/vip-subscriptions/overview',
    requireAdminRole(['admin', 'super_admin', 'support_staff']),
    async (_req, res) => {
      try {
        const [subRows, ledgerRows, decayConfig] = await Promise.all([
          db
            .select()
            .from(vipSubscriptionHistory)
            .orderBy(desc(vipSubscriptionHistory.createdAt))
            .limit(60),
          db
            .select()
            .from(vipPointLedger)
            .orderBy(desc(vipPointLedger.createdAt))
            .limit(80),
          getVipDecayConfig(),
        ]);

        const allUids = Array.from(
          new Set([
            ...subRows.flatMap((r) => [r.userUid, r.actorUid || '']),
            ...ledgerRows.flatMap((r) => [r.userUid, r.actorUid || '']),
          ].filter(Boolean))
        );
        const uidMap = await mapUidsToPublicIds(allUids);
        const profileRows =
          allUids.length > 0
            ? await db
                .select({ userUid: profiles.userUid, displayName: profiles.displayName })
                .from(profiles)
                .where(sql`${profiles.userUid} = ANY(ARRAY[${sql.join(allUids.map((u) => sql`${u}`), sql`, `)}]::text[])`)
            : [];
        const nameMap = new Map(profileRows.map((p) => [p.userUid, p.displayName]));

        res.json({
          ok: true,
          decayConfig,
          subscriptionHistory: subRows.map((r) => ({
            ...r,
            userPublicId: uidMap[r.userUid] || r.userUid,
            userName: nameMap.get(r.userUid) || 'Player',
            actorPublicId: r.actorUid ? uidMap[r.actorUid] || r.actorUid : null,
            actorName: r.actorUid ? nameMap.get(r.actorUid) || 'Admin' : null,
          })),
          pointLedger: ledgerRows.map((l) => ({
            ...l,
            userPublicId: uidMap[l.userUid] || l.userUid,
            userName: nameMap.get(l.userUid) || 'Player',
            actorPublicId: l.actorUid ? uidMap[l.actorUid] || l.actorUid : null,
          })),
        });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load VIP overview.' });
      }
    }
  );

  // Admin VIP 1-20 Per-Level Benefit Configuration (Frames, Gifts, Bubbles, Titles, Colors, Shimmer, Bonus Coins, Privileges)
  router.get(
    '/vip/levels',
    requireAdminRole(['admin', 'super_admin', 'support_staff']),
    async (_req, res) => {
      try {
        const levels = await listVipLevelConfigs(true);
        res.json({ ok: true, levels });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load VIP 1-20 levels.' });
      }
    }
  );

  router.put(
    '/vip/levels/:level',
    requireAdminRole(['admin', 'super_admin'], 'vip:manage'),
    async (req: AdminAuthedRequest, res) => {
      try {
        const level = Number(req.params.level);
        const saved = await upsertVipLevelConfig({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          level,
          data: {
            title: typeof req.body?.title === 'string' ? req.body.title : undefined,
            nameColor: typeof req.body?.nameColor === 'string' ? req.body.nameColor : undefined,
            shiningEffect: req.body?.shiningEffect,
            frameAssetUrl: req.body?.frameAssetUrl,
            exclusiveGiftIds: Array.isArray(req.body?.exclusiveGiftIds)
              ? req.body.exclusiveGiftIds.map(String)
              : undefined,
            exclusiveGiftAssetUrl: req.body?.exclusiveGiftAssetUrl,
            chatBubbleStyle: typeof req.body?.chatBubbleStyle === 'string' ? req.body.chatBubbleStyle : undefined,
            chatBubbleUrl: req.body?.chatBubbleUrl,
            roomChatBubbleStyle:
              typeof req.body?.roomChatBubbleStyle === 'string' ? req.body.roomChatBubbleStyle : undefined,
            roomChatBubbleUrl: req.body?.roomChatBubbleUrl,
            privateChatBubbleStyle:
              typeof req.body?.privateChatBubbleStyle === 'string' ? req.body.privateChatBubbleStyle : undefined,
            privateChatBubbleUrl: req.body?.privateChatBubbleUrl,
            roomEntryEffectId:
              req.body?.roomEntryEffectId !== undefined ? (req.body.roomEntryEffectId ? String(req.body.roomEntryEffectId) : null) : undefined,
            featureUnlocks: Array.isArray(req.body?.featureUnlocks)
              ? req.body.featureUnlocks.map(String)
              : undefined,
            badgeUrl: req.body?.badgeUrl,
            entryAnimationUrl: req.body?.entryAnimationUrl,
            profileDecorationUrl: req.body?.profileDecorationUrl,
            bonusCoins: req.body?.bonusCoins !== undefined ? Number(req.body.bonusCoins) : undefined,
            bonusCadence: req.body?.bonusCadence,
            validityDays:
              req.body?.validityDays === null || req.body?.validityDays === ''
                ? null
                : req.body?.validityDays !== undefined
                  ? Number(req.body.validityDays)
                  : undefined,
            privileges: Array.isArray(req.body?.privileges)
              ? req.body.privileges.map(String)
              : undefined,
            enabled: typeof req.body?.enabled === 'boolean' ? req.body.enabled : undefined,
          },
        });
        options.invalidateCatalogCache?.();
        options.getRealtimeHub?.()?.broadcastAll({ type: 'catalog:updated', kind: 'vip', level });
        res.json({ ok: true, config: saved });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save VIP level config.' });
      }
    }
  );

  // Room Level 21-30 Benefits Management (Super Admin only for edits)
  router.get(
    '/room-level-benefits',
    requireAdminRole(['admin', 'super_admin', 'support_staff']),
    async (_req, res) => {
      try {
        const items = await getRoomHighLevelBenefits();
        res.json({ ok: true, items });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load room level benefits.' });
      }
    }
  );

  router.put(
    '/room-level-benefits',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      if (req.authUser!.role !== 'super_admin') {
        res.status(403).json({ error: 'Only Super Admin can configure Room Level 21-30 benefits.' });
        return;
      }
      try {
        const incoming = Array.isArray(req.body?.items) ? req.body.items : [];
        const saved = await saveRoomHighLevelBenefits(req.authUser!.uid, incoming);
        options.getRealtimeHub?.()?.broadcastAll({ type: 'catalog:updated', kind: 'room_level_benefits' });
        res.json({ ok: true, items: saved });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save room level benefits.' });
      }
    }
  );

  // Super Admin ONLY: Configure VIP Decay Rules & Trigger Sweep
  router.put(
    '/vip-decay-config',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      if (req.authUser!.role !== 'super_admin') {
        res.status(403).json({ error: 'Only Super Admin can configure VIP point decay settings.' });
        return;
      }
      const next = await updateVipDecayConfig(req.authUser!.uid, {
        enabled: typeof req.body?.enabled === 'boolean' ? req.body.enabled : undefined,
        graceDays: req.body?.graceDays !== undefined ? Number(req.body.graceDays) : undefined,
        mode: req.body?.mode === 'percent' ? 'percent' : req.body?.mode === 'fixed' ? 'fixed' : undefined,
        dailyAmount: req.body?.dailyAmount !== undefined ? Number(req.body.dailyAmount) : undefined,
        dailyPercent: req.body?.dailyPercent !== undefined ? Number(req.body.dailyPercent) : undefined,
      });
      res.json({ ok: true, decayConfig: next });
    }
  );

  router.post(
    '/vip-decay/run',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      if (req.authUser!.role !== 'super_admin') {
        res.status(403).json({ error: 'Only Super Admin can manually run the VIP decay sweep.' });
        return;
      }
      const summary = await runVipDecaySweep(new Date());
      await db.insert(auditLogs).values({
        actorUid: req.authUser!.uid,
        actorRole: 'super_admin',
        action: 'manual_vip_decay_sweep',
        targetType: 'vip_decay',
        targetId: 'global',
        details: summary,
      });
      res.json({ ok: true, summary });
    }
  );

  // Admin & Super Admin: Activate / Renew / Remove VIP Membership (No manual level override)
  router.post(
    '/users/:uid/vip',
    requireAdminRole(['admin', 'super_admin'], 'vip:manage'),
    async (req: AdminAuthedRequest, res) => {
      const resolved = await resolveUserByUidOrPublicId(String(req.params.uid));
      if (!resolved) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      const targetUid = resolved.uid;
      const vipStatus = req.body?.vipStatus === 'active' ? 'active' : 'inactive';
      const durationDays = Number(req.body?.durationDays ?? 30);
      const customBenefits = Array.isArray(req.body?.customBenefits)
        ? req.body.customBenefits.map((b: unknown) => String(b).trim()).filter(Boolean)
        : undefined;
      const reason = String(req.body?.reason || '').trim();
      if (reason.length < 3) {
        res.status(400).json({ error: 'Mandatory reason (minimum 3 characters) is required for VIP assignment.' });
        return;
      }

      const beforeUser = await getFullUserView(targetUid, { bypassCache: true }).catch(() => null);
      const beforeVip = String(beforeUser?.vipStatus || '').toLowerCase() === 'active' ? Number(beforeUser?.vipLevel || 0) : 0;
      const updated = await superAdminSetVip({
        superAdminUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
        targetUserUid: targetUid,
        vipStatus,
        durationDays,
        customBenefits,
        reason,
      });

      const hub = options.getRealtimeHub?.();
      hub?.sendToUser(targetUid, {
        type: 'user:refresh',
        user: updated ? sanitizeUserForClient(updated) : null,
      });
      const afterVip = String(updated?.vipStatus || '').toLowerCase() === 'active' ? Number(updated?.vipLevel || 0) : 0;
      if (afterVip > beforeVip) {
        void maybeRecordVipUpgradeBroadcast({
          userUid: targetUid,
          fromLevel: beforeVip,
          toLevel: afterVip,
        })
          .then((evt) => {
            if (evt) hub?.broadcastAll({ type: 'vip:level_up_banner', event: evt });
          })
          .catch(() => {});
      }
      res.json({ ok: true, user: updated ? sanitizeUserForClient(updated) : null });
    }
  );

  // 2b. Granular User Bans Management (Complete ID, Microphone, Voice Seat, Chat)
  router.get(
    '/bans',
    requireAdminRole(['moderator', 'admin', 'super_admin'], 'users:moderate'),
    async (req, res) => {
      try {
        const rawUid = String(req.query.userUid || '').trim();
        let resolvedUid: string | undefined;
        if (rawUid) {
          const found = await resolveUserByUidOrPublicId(rawUid);
          if (!found) {
            res.json({ ok: true, bans: [] });
            return;
          }
          resolvedUid = found.uid;
        }
        const activeOnly = req.query.activeOnly === 'true';
        const bans = await listUserBans({ userUid: resolvedUid, activeOnly });
        res.json({ ok: true, bans });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load user bans.' });
      }
    }
  );

  router.get(
    '/users/:uid/bans',
    requireAdminRole(['moderator', 'admin', 'super_admin'], 'users:moderate'),
    async (req, res) => {
      const resolved = await resolveUserByUidOrPublicId(String(req.params.uid));
      if (!resolved) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      const bans = await listUserBans({ userUid: resolved.uid });
      res.json({ ok: true, bans });
    }
  );

  router.post(
    '/users/:uid/bans',
    requireAdminRole(['moderator', 'admin', 'super_admin'], 'users:moderate'),
    async (req: AdminAuthedRequest, res) => {
      const banType = String(req.body?.banType || 'complete').trim().toLowerCase() as BanType;
      const durationRaw = req.body?.durationDays;
      const durationDays =
        durationRaw === null || durationRaw === undefined || durationRaw === ''
          ? null
          : Number(durationRaw);
      const durationHoursRaw = req.body?.durationHours;
      const durationHours =
        durationHoursRaw === null || durationHoursRaw === undefined || durationHoursRaw === ''
          ? null
          : Number(durationHoursRaw);
      const customExpiresAt =
        typeof req.body?.customExpiresAt === 'string' && req.body.customExpiresAt.trim()
          ? req.body.customExpiresAt.trim()
          : null;
      const reason = String(req.body?.reason || '').trim();
      if (reason.length < 2) {
        res.status(400).json({ error: 'Ban reason (at least 2 characters) is required.' });
        return;
      }
      try {
        const result = await createUserBan({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          targetIdentifier: String(req.params.uid),
          banType,
          durationDays,
          durationHours,
          customExpiresAt,
          reason,
        });
        const hub = options.getRealtimeHub?.();
        if (hub) {
          await hub.enforceRealtimeBan(result.targetUid, banType, reason, {
            durationDays: result.ban?.durationDays ?? durationDays,
            expiresAt: result.ban?.expiresAt ? new Date(result.ban.expiresAt).toISOString() : null,
            isPermanent: !result.ban?.expiresAt,
          });
          const refreshed = await getFullUserView(result.targetUid, { bypassCache: true });
          if (refreshed && banType !== 'complete') {
            hub.sendToUser(result.targetUid, {
              type: 'user:refresh',
              user: sanitizeUserForClient(refreshed),
            });
          }
        }
        res.json({ ok: true, ban: result.ban, targetPublicId: result.targetPublicId });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to apply ban.' });
      }
    }
  );

  const handleRevokeBan = async (req: AdminAuthedRequest, res: Response) => {
    const banId = Number(req.params.banId);
    if (!Number.isInteger(banId) || banId <= 0) {
      res.status(400).json({ error: 'Invalid banId.' });
      return;
    }
    try {
      const revoked = await revokeUserBan({
        actorUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
        banId,
      });
      const refreshed = await getFullUserView(revoked.userUid, { bypassCache: true });
      if (refreshed) {
        options.getRealtimeHub?.()?.sendToUser(revoked.userUid, {
          type: 'user:refresh',
          user: sanitizeUserForClient(refreshed),
        });
      }
      res.json({ ok: true, revoked });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to revoke ban.' });
    }
  };

  router.post(
    '/bans/:banId/revoke',
    requireAdminRole(['moderator', 'admin', 'super_admin'], 'users:moderate'),
    handleRevokeBan
  );
  router.delete(
    '/bans/:banId',
    requireAdminRole(['moderator', 'admin', 'super_admin'], 'users:moderate'),
    handleRevokeBan
  );

  // 2c. Shop Rings, Frames & Effects CRUD
  router.get('/shop-items', async (_req, res) => {
    try {
      const items = await listShopItems(true);
      res.json({ ok: true, items });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load shop items.' });
    }
  });

  router.post(
    '/shop-items',
    requireAdminRole(['admin', 'super_admin'], 'config:manage'),
    async (req: AdminAuthedRequest, res) => {
      try {
        const saved = await upsertShopItem({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          item: {
            id: typeof req.body?.id === 'string' ? req.body.id : undefined,
            name: String(req.body?.name || ''),
            category: String(req.body?.category || 'ring'),
            description: typeof req.body?.description === 'string' ? req.body.description : '',
            priceCoins: Number(req.body?.priceCoins ?? 100000),
            durationDays:
              req.body?.durationDays === null || req.body?.durationDays === undefined || req.body?.durationDays === ''
                ? null
                : Number(req.body.durationDays),
            imageUrl: typeof req.body?.imageUrl === 'string' ? req.body.imageUrl : null,
            previewColor: typeof req.body?.previewColor === 'string' ? req.body.previewColor : '#38BDF8',
            ringNumber: req.body?.ringNumber !== undefined && req.body?.ringNumber !== null ? Number(req.body.ringNumber) : null,
            seatFrameNumber:
              req.body?.seatFrameNumber !== undefined && req.body?.seatFrameNumber !== null
                ? Number(req.body.seatFrameNumber)
                : null,
            styleVariant: typeof req.body?.styleVariant === 'string' ? req.body.styleVariant : null,
            active: req.body?.active !== false,
            sortOrder: req.body?.sortOrder !== undefined ? Number(req.body.sortOrder) : 100,
            distributionChannels:
              req.body?.distributionChannels && typeof req.body.distributionChannels === 'object'
                ? req.body.distributionChannels
                : undefined,
          },
        });
        options.invalidateCatalogCache?.();
        options.getRealtimeHub?.()?.broadcastAll({ type: 'catalog:updated', kind: 'shop' });
        res.json({ ok: true, item: saved });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save shop item.' });
      }
    }
  );

  router.patch(
    '/shop-items/:id',
    requireAdminRole(['admin', 'super_admin'], 'config:manage'),
    async (req: AdminAuthedRequest, res) => {
      try {
        const id = String(req.params.id || '').trim();
        const existingList = await listShopItems(true);
        const existing = existingList.find((i) => i.id === id);
        if (!existing) {
          res.status(404).json({ error: 'Shop item not found.' });
          return;
        }
        const saved = await upsertShopItem({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          item: {
            id,
            name: typeof req.body?.name === 'string' ? req.body.name : existing.name,
            category: typeof req.body?.category === 'string' ? req.body.category : existing.category,
            description: typeof req.body?.description === 'string' ? req.body.description : existing.description,
            priceCoins: req.body?.priceCoins !== undefined ? Number(req.body.priceCoins) : existing.priceCoins,
            durationDays:
              req.body?.durationDays !== undefined
                ? req.body.durationDays === null || req.body.durationDays === ''
                  ? null
                  : Number(req.body.durationDays)
                : (existing.durationDays ?? null),
            imageUrl: req.body?.imageUrl !== undefined ? req.body.imageUrl : undefined,
            previewColor: typeof req.body?.previewColor === 'string' ? req.body.previewColor : existing.previewColor,
            ringNumber: req.body?.ringNumber !== undefined ? (req.body.ringNumber ? Number(req.body.ringNumber) : null) : (existing.ringNumber ?? null),
            seatFrameNumber:
              req.body?.seatFrameNumber !== undefined
                ? req.body.seatFrameNumber
                  ? Number(req.body.seatFrameNumber)
                  : null
                : (existing.seatFrameNumber ?? null),
            styleVariant: typeof req.body?.styleVariant === 'string' ? req.body.styleVariant : (existing.styleVariant ?? null),
            active: typeof req.body?.active === 'boolean' ? req.body.active : existing.active,
            sortOrder: req.body?.sortOrder !== undefined ? Number(req.body.sortOrder) : existing.sortOrder,
            distributionChannels:
              req.body?.distributionChannels && typeof req.body.distributionChannels === 'object'
                ? req.body.distributionChannels
                : existing.distributionChannels,
          },
        });
        options.invalidateCatalogCache?.();
        options.getRealtimeHub?.()?.broadcastAll({ type: 'catalog:updated', kind: 'shop' });
        res.json({ ok: true, item: saved });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update shop item.' });
      }
    }
  );

  router.delete(
    '/shop-items/:id',
    requireAdminRole(['admin', 'super_admin'], 'config:manage'),
    async (req: AdminAuthedRequest, res) => {
      try {
        const deleted = await deleteShopItem({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          id: String(req.params.id || '').trim(),
        });
        options.invalidateCatalogCache?.();
        options.getRealtimeHub?.()?.broadcastAll({ type: 'catalog:updated', kind: 'shop' });
        res.json({ ok: true, deleted });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete shop item.' });
      }
    }
  );

  // 2d. Ring Distribution Channels, Batch Send, History & Revoke
  router.patch(
    '/rings/:itemId/channels',
    requireAdminRole(['admin', 'super_admin'], 'config:manage'),
    async (req: AdminAuthedRequest, res) => {
      try {
        const rawChannels = (req.body?.distributionChannels ?? req.body ?? {}) as Record<string, unknown>;
        const updated = await adminConfigureRingChannelsAtomic({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          itemId: String(req.params.itemId || '').trim(),
          distributionChannels: {
            coinPurchase:
              typeof rawChannels.coinPurchase === 'boolean' ? rawChannels.coinPurchase : undefined,
            giftSend: typeof rawChannels.giftSend === 'boolean' ? rawChannels.giftSend : undefined,
            eventReward:
              typeof rawChannels.eventReward === 'boolean' ? rawChannels.eventReward : undefined,
            freeAdminReward:
              typeof rawChannels.freeAdminReward === 'boolean' ? rawChannels.freeAdminReward : undefined,
          },
        });
        options.invalidateCatalogCache?.();
        options.getRealtimeHub?.()?.broadcastAll({ type: 'catalog:updated', kind: 'shop' });
        res.json({ ok: true, item: updated });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update ring channels.' });
      }
    }
  );

  router.get(
    '/rings/distributions',
    requireAdminRole(['admin', 'super_admin', 'support_staff']),
    async (req, res) => {
      try {
        const limit = Math.min(250, Math.max(10, Math.floor(Number(req.query.limit || 100))));
        const distributions = await adminListRingDistributions(limit);
        res.json({ ok: true, distributions });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load ring distributions.' });
      }
    }
  );

  router.post(
    '/rings/distribute',
    requireAdminRole(['admin', 'super_admin'], 'users:manage'),
    async (req: AdminAuthedRequest, res) => {
      try {
        const ringItemId = String(req.body?.ringItemId || '').trim();
        const rawTargets = Array.isArray(req.body?.targetIdentifiers)
          ? req.body.targetIdentifiers.map(String)
          : Array.isArray(req.body?.targetUids)
            ? req.body.targetUids.map(String)
            : typeof req.body?.targetUid === 'string'
              ? [req.body.targetUid]
              : [];
        const rawChannel = String(req.body?.channel || 'free_admin_reward').trim();
        const channel =
          rawChannel === 'gift_send' || rawChannel === 'event_reward' || rawChannel === 'free_admin_reward'
            ? rawChannel
            : 'free_admin_reward';
        const rawValidity = String(req.body?.validityKey || 'permanent').trim();
        const validityKey = ['1d', '3d', '7d', '15d', '30d', 'permanent'].includes(rawValidity)
          ? (rawValidity as '1d' | '3d' | '7d' | '15d' | '30d' | 'permanent')
          : 'permanent';
        const outcome = await adminDistributeRingsBatch({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          actorName: req.authUser!.name || 'Admin',
          ringItemId,
          targetIdentifiers: rawTargets,
          channel,
          eventId: typeof req.body?.eventId === 'string' ? req.body.eventId : null,
          validityKey,
          equipImmediately: Boolean(req.body?.equipImmediately),
          note: typeof req.body?.note === 'string' ? req.body.note : null,
        });
        const hub = options.getRealtimeHub?.();
        if (hub) {
          for (const uid of outcome.recipientUids) {
            const view = await getFullUserView(uid, { bypassCache: true }).catch(() => null);
            if (view) {
              hub.sendToUser(uid, { type: 'user:refresh', user: sanitizeUserForClient(view) });
            }
            hub.sendToUser(uid, { type: 'notifications:updated' });
          }
        }
        res.json({ ok: true, distributions: outcome.distributions });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to distribute ring.' });
      }
    }
  );

  router.post(
    '/rings/distributions/:id/revoke',
    requireAdminRole(['admin', 'super_admin'], 'users:manage'),
    async (req: AdminAuthedRequest, res) => {
      try {
        const result = await adminRevokeRingDistribution({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          distributionId: String(req.params.id || '').trim(),
        });
        const hub = options.getRealtimeHub?.();
        if (hub && result?.recipientUid) {
          const view = await getFullUserView(result.recipientUid, { bypassCache: true }).catch(() => null);
          if (view) {
            hub.sendToUser(result.recipientUid, {
              type: 'user:refresh',
              user: sanitizeUserForClient(view),
            });
          }
          hub.sendToUser(result.recipientUid, { type: 'notifications:updated' });
        }
        res.json({ ok: true, distribution: result });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to revoke ring.' });
      }
    }
  );

  // 3. Coin Wallet Adjustments (Single & Multi-User)
  router.post(
    '/wallets/adjust',
    requireAdminRole(['admin', 'super_admin']),
    async (req: AdminAuthedRequest, res) => {
      const rawTargets = Array.isArray(req.body?.targetUids)
        ? req.body.targetUids.map((s: unknown) => String(s).trim()).filter(Boolean)
        : req.body?.targetUid
          ? [String(req.body.targetUid).trim()]
          : [];
      const resolvedTargets: string[] = [];
      for (const rawId of rawTargets) {
        const found = await resolveUserByUidOrPublicId(rawId);
        if (!found) {
          res.status(404).json({ error: `User "${rawId}" not found.` });
          return;
        }
        resolvedTargets.push(found.uid);
      }
      const targetUids = Array.from(new Set(resolvedTargets));
      const deltaCoins = Number(req.body?.deltaCoins);
      const reason = String(req.body?.reason || '').trim();

      if (targetUids.length === 0 || !Number.isInteger(deltaCoins) || deltaCoins === 0) {
        res.status(400).json({ error: 'Provide targetUids[] and a non-zero integer deltaCoins.' });
        return;
      }

      try {
        const results = await adminAdjustCoinsBatch({
          adminUid: req.authUser!.uid,
          adminRole: req.authUser!.role,
          targetUids,
          deltaCoins,
          reason: reason || (deltaCoins > 0 ? 'Admin Coin Grant' : 'Admin Coin Deduction'),
        });
        for (const r of results) {
          options.getRealtimeHub?.()?.sendToUser(r.uid, { type: 'wallet:updated', coins: r.coins });
        }
        res.json({ ok: true, results });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Coin adjustment failed.' });
      }
    }
  );

  // 3b. Individual User Charm Lookup & Atomic Add / Deduct Charm (Admin & Super Admin Only)
  router.get(
    '/charm/lookup',
    requireAdminRole(['admin', 'super_admin']),
    async (req, res) => {
      try {
        const query = String(req.query.query || req.query.userId || '').trim();
        if (!query) {
          res.status(400).json({ error: 'Enter a User ID to look up charm balance.' });
          return;
        }
        const summary = await lookupUserCharmSummary(query);
        if (!summary) {
          res.status(404).json({ error: `No user found matching "${query}".` });
          return;
        }
        res.json({ ok: true, user: summary });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to look up user charm.' });
      }
    }
  );

  router.post(
    '/charm/adjust',
    requireAdminRole(['admin', 'super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const targetIdentifier = String(req.body?.targetUid || req.body?.userId || '').trim();
        const rawOp = String(req.body?.operation || '').trim().toLowerCase();
        const operation = rawOp === 'add' || rawOp === 'deduct' ? rawOp : null;
        const amount = Number(req.body?.amount);
        const reason = String(req.body?.reason || '').trim();
        const requestId = typeof req.body?.requestId === 'string' ? req.body.requestId.trim() : undefined;

        if (!targetIdentifier) {
          res.status(400).json({ error: 'Target User ID is required.' });
          return;
        }
        if (!operation) {
          res.status(400).json({ error: 'Operation must be "add" or "deduct".' });
          return;
        }
        if (!Number.isSafeInteger(amount) || amount <= 0) {
          res.status(400).json({ error: 'Charm amount must be a positive whole number.' });
          return;
        }
        if (reason.length < 3) {
          res.status(400).json({ error: 'Reason is required (minimum 3 characters).' });
          return;
        }

        const result = await adminAdjustUserCharmAtomic({
          adminUid: req.authUser!.uid,
          adminRole: req.authUser!.role,
          targetIdentifier,
          operation,
          amount,
          reason,
          requestId,
        });

        const updatedUser = await getFullUserView(result.uid, { bypassCache: true }).catch(() => null);
        const hub = options.getRealtimeHub?.();
        if (hub && updatedUser) {
          hub.sendToUser(result.uid, {
            type: 'user:refresh',
            user: sanitizeUserForClient(updatedUser),
          });
        }
        res.json({
          ok: true,
          result,
          user: updatedUser ? sanitizeUserForClient(updatedUser) : null,
        });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Charm adjustment failed.' });
      }
    }
  );

  // 4. Payment Orders Verification Queue (Permanent UPI QR + UTR + Screenshot)
  router.get('/payments', async (req, res) => {
    const statusFilter = String(req.query.status || '').trim();
    const rows = await db
      .select({
        orderId: paymentOrders.orderId,
        userUid: paymentOrders.userUid,
        userPublicId: users.publicId,
        userName: profiles.displayName,
        userEmail: users.email,
        userPhone: users.phone,
        orderType: paymentOrders.orderType,
        packageId: paymentOrders.packageId,
        packageName: paymentOrders.packageName,
        amountInr: paymentOrders.amountInr,
        coinsAmount: paymentOrders.coinsAmount,
        grantedVipLevel: paymentOrders.grantedVipLevel,
        vipDurationDays: paymentOrders.vipDurationDays,
        upiIdUsed: paymentOrders.upiIdUsed,
        qrVersionId: paymentOrders.qrVersionId,
        accountNameUsed: paymentOrders.accountNameUsed,
        providerUsed: paymentOrders.providerUsed,
        expiresAt: paymentOrders.expiresAt,
        utrNumber: paymentOrders.utrNumber,
        accountHolderName: paymentOrders.accountHolderName,
        paymentDateTime: paymentOrders.paymentDateTime,
        screenshotDataUrl: paymentOrders.screenshotDataUrl,
        payerNote: paymentOrders.payerNote,
        status: paymentOrders.status,
        reviewedByUid: paymentOrders.reviewedByUid,
        reviewNote: paymentOrders.reviewNote,
        createdAt: paymentOrders.createdAt,
        submittedAt: paymentOrders.submittedAt,
        reviewedAt: paymentOrders.reviewedAt,
      })
      .from(paymentOrders)
      .leftJoin(users, eq(paymentOrders.userUid, users.uid))
      .leftJoin(profiles, eq(paymentOrders.userUid, profiles.userUid))
      .where(statusFilter ? eq(paymentOrders.status, statusFilter) : undefined)
      .orderBy(desc(paymentOrders.createdAt))
      .limit(100);

    res.json({ ok: true, orders: rows });
  });

  // 4b. Withdrawal Option Removed (preserve historical DB table; disable admin actions)
  router.get('/withdrawals', (_req, res) => {
    res.status(410).json({ ok: false, error: 'Withdrawal feature has been removed.' });
  });

  router.post('/withdrawals/:requestId/review', (_req, res) => {
    res.status(410).json({ ok: false, error: 'Withdrawal feature has been removed.' });
  });

  router.post(
    '/wallets/:uid/freeze',
    requireAdminRole(['admin', 'super_admin'], 'wallet:adjust'),
    async (req: AdminAuthedRequest, res) => {
      try {
        const result = await adminToggleWalletFreeze({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          targetIdentifier: String(req.params.uid || '').trim(),
          freeze: Boolean(req.body?.freeze),
          reason: typeof req.body?.reason === 'string' ? req.body.reason : undefined,
        });
        const updatedUser = await getFullUserView(result.uid, { bypassCache: true });
        if (updatedUser) {
          options.getRealtimeHub?.()?.sendToUser(result.uid, {
            type: 'user:refresh',
            user: sanitizeUserForClient(updatedUser),
          });
        }
        res.json({ ok: true, ...result, user: updatedUser ? sanitizeUserForClient(updatedUser) : null });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update wallet freeze state.' });
      }
    }
  );

  router.post(
    '/payments/:orderId/approve',
    requireAdminRole(['admin', 'super_admin']),
    async (req: AdminAuthedRequest, res) => {
      const orderId = String(req.params.orderId);
      const reviewNote = String(req.body?.reviewNote || '').trim();
      try {
        const order = await approvePaymentOrder({
          adminUid: req.authUser!.uid,
          adminRole: req.authUser!.role,
          orderId,
          reviewNote,
        });
        const updatedUser = await getFullUserView(order.userUid, { bypassCache: true });
        const hub = options.getRealtimeHub?.();
        hub?.sendToUser(order.userUid, {
          type: 'payment:approved',
          order: updatedUser ? { ...order, userUid: updatedUser.publicId, reviewedByUid: null } : order,
          user: updatedUser ? sanitizeUserForClient(updatedUser) : null,
        });
        if (order.orderType === 'og_packet') {
          const bag = await getUserOgPacketBag(order.userUid).catch(() => []);
          hub?.sendToUser(order.userUid, {
            type: 'og_packet:bag_updated',
            bag,
          });
        }
        if (
          typeof order.vipUpgradedTo === 'number' &&
          order.vipUpgradedTo > Number(order.vipUpgradedFrom ?? 0)
        ) {
          void maybeRecordVipUpgradeBroadcast({
            userUid: order.userUid,
            fromLevel: Number(order.vipUpgradedFrom ?? 0),
            toLevel: order.vipUpgradedTo,
          })
            .then((evt) => {
              if (evt) hub?.broadcastAll({ type: 'vip:level_up_banner', event: evt });
            })
            .catch(() => {});
        }
        hub?.sendToUser(order.userUid, { type: 'notifications:updated' });
        // Push live DM notification from Gabbar jii so Chat unread badge updates immediately
        void getGabbarJiiProfile()
          .then((gabbar) => {
            hub?.sendToUser(order.userUid, {
              type: 'dm:new',
              peerUid: GABBAR_JII_PUBLIC_ID,
              message: {
                id: `gabbar-${order.orderId}`,
                senderUid: GABBAR_JII_PUBLIC_ID,
                recipientUid: updatedUser?.publicId || order.userUid,
                senderName: gabbar.displayName || GABBAR_JII_DISPLAY_NAME,
                senderPhotoUrl: gabbar.photoUrl,
                kind: 'chat',
                body: `✅ Payment Approved & Verified — ${order.packageName} (₹${Number(order.amountInr || 0).toLocaleString('en-IN')}). Check Gabbar jii chat for full receipt & updated wallet balance.`,
                createdAt: new Date().toISOString(),
                isOfficialSystem: true,
              },
            });
          })
          .catch(() => {});
        res.json({ ok: true, order, user: updatedUser });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Approval failed.';
        const status = msg === 'ORDER_ALREADY_APPROVED' ? 409 : 400;
        res.status(status).json({ error: msg });
      }
    }
  );

  router.post(
    '/payments/:orderId/reject',
    requireAdminRole(['admin', 'super_admin']),
    async (req: AdminAuthedRequest, res) => {
      const orderId = String(req.params.orderId);
      const reviewNote = String(req.body?.reviewNote || 'Invalid or unverified payment proof.').trim();
      try {
        const order = await rejectPaymentOrder({
          adminUid: req.authUser!.uid,
          adminRole: req.authUser!.role,
          orderId,
          reviewNote,
        });
        const updatedUser = await getFullUserView(order.userUid, { bypassCache: true });
        options.getRealtimeHub?.()?.sendToUser(order.userUid, {
          type: 'payment:rejected',
          order: updatedUser ? { ...order, userUid: updatedUser.publicId, reviewedByUid: null } : order,
          user: updatedUser ? sanitizeUserForClient(updatedUser) : null,
        });
        res.json({ ok: true, order, user: updatedUser });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Rejection failed.' });
      }
    }
  );

  // 5. Super Admin ONLY: Dynamic Payment QR Management + Version History & Audit Trail
  router.get(
    '/upi-config',
    requireAdminRole(['admin', 'super_admin'], 'payments:qr_manage'),
    async (_req, res) => {
      const cfg = await getPermanentUpiConfig();
      const upiUri = `upi://pay?pa=${encodeURIComponent(cfg.upiId)}&pn=${encodeURIComponent(cfg.accountName)}&cu=INR`;
      const qrDataUrl =
        cfg.customQrDataUrl || (await QRCode.toDataURL(upiUri, { width: 320, margin: 1 }));
      res.json({ ok: true, upiConfig: { ...cfg, upiUri, qrDataUrl } });
    }
  );

  router.get(
    '/upi-config/history',
    requireAdminRole(['admin', 'super_admin'], 'payments:qr_manage'),
    async (_req, res) => {
      const versions = await getPaymentQrVersions(80);
      res.json({ ok: true, versions });
    }
  );

  router.put(
    '/upi-config',
    requireAdminRole(['super_admin'], 'payments:qr_manage'),
    async (req: AdminAuthedRequest, res) => {
      try {
        const next = await updatePermanentUpiConfig(req.authUser!.uid, {
          actorRole: req.authUser!.role,
          accountName: typeof req.body?.accountName === 'string' ? req.body.accountName : undefined,
          upiId: typeof req.body?.upiId === 'string' ? req.body.upiId : undefined,
          provider: typeof req.body?.provider === 'string' ? req.body.provider : undefined,
          customQrDataUrl:
            req.body?.customQrDataUrl === null || typeof req.body?.customQrDataUrl === 'string'
              ? req.body.customQrDataUrl
              : undefined,
          note: typeof req.body?.note === 'string' ? req.body.note : undefined,
          active: typeof req.body?.active === 'boolean' ? req.body.active : undefined,
          screens: Array.isArray(req.body?.screens) ? req.body.screens.map(String) : undefined,
          changeSummary:
            typeof req.body?.changeSummary === 'string' ? req.body.changeSummary : undefined,
        });
        options.getRealtimeHub?.()?.broadcastAll({ type: 'catalog:updated', kind: 'upiConfig' });
        res.json({ ok: true, upiConfig: next });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Failed to update UPI QR configuration.',
        });
      }
    }
  );

  // 6. Gift CRUD (Return coins are strictly < gift cost)
  const computeDefaultReturnCoins = (costVal: number): { min: number; max: number } => {
    if (costVal <= 1) return { min: 0, max: 0 };
    const hardMax = Math.max(0, costVal - 1);
    const min = Math.min(hardMax, Math.max(1, Math.round(costVal * 0.08)));
    const max = Math.min(hardMax, Math.max(min, Math.round(costVal * 0.65)));
    return { min, max };
  };

  router.get('/gifts', async (_req, res) => {
    const [rows, durations, categories, accessConfigs] = await Promise.all([
      db.select().from(gifts).orderBy(gifts.giftNumber),
      getGiftAnimationDurations(),
      getGiftCategories(),
      getGiftAccessConfigs(),
    ]);
    res.json({
      ok: true,
      gifts: rows.map((g) => {
        const category = categories[g.id] ?? (g.id.startsWith('ring-gift-') ? 'ring' : 'standard');
        const access = accessConfigs[g.id] ?? {
          vipLevel: category === 'vip' ? 1 : 0,
          minVipLevel: 0,
          fullScreenAnimation: category === 'super',
          allowedUserUids: [],
        };
        return {
          ...g,
          animationDurationMs: Math.max(7000, durations[g.id] ?? 7000),
          category,
          vipLevel: access.vipLevel,
          minVipLevel: access.minVipLevel,
          fullScreenAnimation: access.fullScreenAnimation,
          allowedUserUids: access.allowedUserUids,
        };
      }),
    });
  });

  router.post(
    '/gifts',
    requireAdminRole(['admin', 'super_admin', 'content_gift_admin'], 'gifts:manage'),
    async (req: AdminAuthedRequest, res) => {
      const id =
        String(req.body?.id || '').trim().toLowerCase().replace(/[^a-z0-9-_]/g, '') ||
        `gift-${crypto.randomBytes(3).toString('hex')}`;
      const name = String(req.body?.name || '').trim();
      const cost = Math.max(1, Math.floor(Number(req.body?.cost || 100)));
      const charmValue = Math.max(1, Math.floor(Number(req.body?.charmValue || cost)));
      if (!name) {
        res.status(400).json({ error: 'Gift name is required.' });
        return;
      }

      const rawCategory = String(req.body?.category || '').trim().toLowerCase();
      const category: GiftCategoryValue =
        rawCategory === 'ring' || id.startsWith('ring-gift-')
          ? 'ring'
          : rawCategory === 'vip'
            ? 'vip'
            : rawCategory === 'super'
              ? 'super'
              : 'standard';

      const vipLevel =
        category === 'vip'
          ? Math.max(1, Math.min(20, Math.floor(Number(req.body?.vipLevel ?? 1))))
          : 0;
      const minVipLevel =
        category === 'super'
          ? Math.max(0, Math.min(20, Math.floor(Number(req.body?.minVipLevel ?? 0))))
          : 0;
      const fullScreenAnimation =
        category === 'super'
          ? req.body?.fullScreenAnimation !== false
          : Boolean(req.body?.fullScreenAnimation);
      const allowedUserUids: string[] = Array.isArray(req.body?.allowedUserUids)
        ? Array.from(
            new Set<string>(
              (req.body.allowedUserUids as unknown[])
                .map((u) => String(u || '').trim())
                .filter(Boolean)
            )
          ).slice(0, 100)
        : typeof req.body?.allowedUserUids === 'string'
          ? Array.from(
              new Set<string>(
                req.body.allowedUserUids
                  .split(/[,\s]+/)
                  .map((u: string) => u.trim())
                  .filter(Boolean)
              )
            ).slice(0, 100)
          : [];

      const defaults = computeDefaultReturnCoins(cost);
      const hasMin = req.body?.randomCoinsMin !== undefined && req.body?.randomCoinsMin !== '';
      const hasMax = req.body?.randomCoinsMax !== undefined && req.body?.randomCoinsMax !== '';
      const randomCoinsMin = hasMin
        ? Math.max(0, Math.floor(Number(req.body.randomCoinsMin)))
        : defaults.min;
      const randomCoinsMax = hasMax
        ? Math.max(0, Math.floor(Number(req.body.randomCoinsMax)))
        : Math.max(randomCoinsMin, defaults.max);

      if (cost <= 1 && (randomCoinsMin > 0 || randomCoinsMax > 0)) {
        res.status(400).json({ error: 'Gifts priced at 1 coin must have 0 return coins.' });
        return;
      }
      if (cost > 1 && (randomCoinsMin >= cost || randomCoinsMax >= cost)) {
        res.status(400).json({
          error: `Return Coins Min & Max must be strictly less than gift price (${cost.toLocaleString()} Coins).`,
        });
        return;
      }
      if (randomCoinsMax < randomCoinsMin) {
        res.status(400).json({ error: 'Return Coins Max cannot be smaller than Return Coins Min.' });
        return;
      }

      const artworkProvided = req.body?.artworkUrl !== undefined;
      const animationProvided = req.body?.animationUrl !== undefined;
      const rawArtworkUrl =
        typeof req.body?.artworkUrl === 'string' && req.body.artworkUrl.trim()
          ? req.body.artworkUrl.trim()
          : null;
      const rawAnimationUrl =
        typeof req.body?.animationUrl === 'string' && req.body.animationUrl.trim()
          ? req.body.animationUrl.trim()
          : null;
      if (rawArtworkUrl && !isSafeMediaReference(rawArtworkUrl, false)) {
        res.status(400).json({ error: 'Gift artwork must be a valid image URL or uploaded asset.' });
        return;
      }
      if (rawAnimationUrl && !isSafeMediaReference(rawAnimationUrl, true)) {
        res.status(400).json({ error: 'Gift animation must be a valid media URL or uploaded clip.' });
        return;
      }

      const rarityRaw = String(req.body?.rarity || 'Signature');
      const rarity = ['Standard', 'Signature', 'Mythic'].includes(rarityRaw) ? rarityRaw : 'Signature';

      const [saved] = await db
        .insert(gifts)
        .values({
          id,
          name,
          cost,
          charmValue,
          randomCoinsMin,
          randomCoinsMax,
          rarity,
          primaryColor: String(req.body?.primaryColor || '#22D3EE'),
          secondaryColor: String(req.body?.secondaryColor || '#FBBF24'),
          description: String(req.body?.description || (category === 'ring' ? 'Luxury OG VELOCITY Ring Gift' : 'Custom OG VELOCITY gift')),
          particleStyle: String(req.body?.particleStyle || (category === 'ring' ? 'crown' : 'heart')),
          giftNumber: Math.max(1, Math.floor(Number(req.body?.giftNumber || (category === 'ring' ? 120 : 10)))),
          artworkUrl: rawArtworkUrl,
          animationUrl: rawAnimationUrl,
          active: req.body?.active !== false,
        })
        .onConflictDoUpdate({
          target: gifts.id,
          set: {
            name,
            cost,
            charmValue,
            randomCoinsMin,
            randomCoinsMax,
            rarity,
            description: String(req.body?.description || (category === 'ring' ? 'Luxury OG VELOCITY Ring Gift' : 'Custom OG VELOCITY gift')),
            ...(req.body?.giftNumber !== undefined
              ? { giftNumber: Math.max(1, Math.floor(Number(req.body.giftNumber || 10))) }
              : {}),
            ...(artworkProvided ? { artworkUrl: rawArtworkUrl } : {}),
            ...(animationProvided ? { animationUrl: rawAnimationUrl } : {}),
            active: req.body?.active !== false,
            updatedAt: new Date(),
          },
        })
        .returning();

      const rawDuration = Number(req.body?.animationDurationMs);
      const [animationDurationMs, savedCategory, savedAccess] = await Promise.all([
        Number.isFinite(rawDuration)
          ? setGiftAnimationDuration(saved.id, Math.max(7000, rawDuration))
          : getGiftAnimationDurations().then((m) => Math.max(7000, m[saved.id] ?? 7000)),
        setGiftCategory(saved.id, category),
        setGiftAccessConfig(saved.id, {
          vipLevel,
          minVipLevel,
          fullScreenAnimation,
          allowedUserUids,
        }),
      ]);

      await db.insert(auditLogs).values({
        actorUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
        action: 'upsert_gift',
        targetType: 'gift',
        targetId: saved.id,
        details: {
          name: saved.name,
          cost: saved.cost,
          category: savedCategory,
          vipLevel: savedAccess.vipLevel,
          minVipLevel: savedAccess.minVipLevel,
          fullScreenAnimation: savedAccess.fullScreenAnimation,
          allowedUserUidsCount: savedAccess.allowedUserUids.length,
          randomCoinsMin: saved.randomCoinsMin,
          randomCoinsMax: saved.randomCoinsMax,
          animationDurationMs,
        },
      });

      options.invalidateCatalogCache?.();
      options.getRealtimeHub?.()?.broadcastAll({ type: 'catalog:updated', kind: 'gifts' });
      res.json({
        ok: true,
        gift: {
          ...saved,
          animationDurationMs,
          category: savedCategory,
          vipLevel: savedAccess.vipLevel,
          minVipLevel: savedAccess.minVipLevel,
          fullScreenAnimation: savedAccess.fullScreenAnimation,
          allowedUserUids: savedAccess.allowedUserUids,
        },
      });
    }
  );

  router.patch(
    '/gifts/:id/toggle',
    requireAdminRole(['admin', 'super_admin', 'content_gift_admin'], 'gifts:manage'),
    async (req: AdminAuthedRequest, res) => {
      const id = String(req.params.id);
      const active = Boolean(req.body?.active);
      await db.update(gifts).set({ active, updatedAt: new Date() }).where(eq(gifts.id, id));
      await db.insert(auditLogs).values({
        actorUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
        action: active ? 'activate_gift' : 'deactivate_gift',
        targetType: 'gift',
        targetId: id,
      });
      options.invalidateCatalogCache?.();
      options.getRealtimeHub?.()?.broadcastAll({ type: 'catalog:updated', kind: 'gifts' });
      res.json({ ok: true, id, active });
    }
  );

  router.delete(
    '/gifts/:id',
    requireAdminRole(['admin', 'super_admin', 'content_gift_admin'], 'gifts:manage'),
    async (req: AdminAuthedRequest, res) => {
      const id = String(req.params.id);
      const existingHistory = await db
        .select({ id: giftTransactions.id })
        .from(giftTransactions)
        .where(eq(giftTransactions.giftId, id))
        .limit(1);

      let mode: 'deleted' | 'deactivated' = 'deactivated';
      if (existingHistory.length === 0) {
        await db.delete(gifts).where(eq(gifts.id, id));
        mode = 'deleted';
      } else {
        await db.update(gifts).set({ active: false, updatedAt: new Date() }).where(eq(gifts.id, id));
        mode = 'deactivated';
      }

      await db.insert(auditLogs).values({
        actorUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
        action: mode === 'deleted' ? 'delete_gift' : 'deactivate_gift',
        targetType: 'gift',
        targetId: id,
      });
      options.invalidateCatalogCache?.();
      options.getRealtimeHub?.()?.broadcastAll({ type: 'catalog:updated', kind: 'gifts' });
      res.json({ ok: true, id, mode });
    }
  );

  // 6b. User-Submitted Custom Gifts Approval Queue
  router.get(
    '/custom-gifts',
    requireAdminRole(['admin', 'super_admin'], 'gifts:manage'),
    async (_req, res) => {
      try {
        const items = await adminListCustomGifts();
        res.json({ ok: true, customGifts: items });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load custom gifts.' });
      }
    }
  );

  router.patch(
    '/custom-gifts/:id',
    requireAdminRole(['admin', 'super_admin'], 'gifts:manage'),
    async (req: AdminAuthedRequest, res) => {
      try {
        const updated = await adminUpdateCustomGift({
          id: String(req.params.id || '').trim(),
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          updates: {
            name: typeof req.body?.name === 'string' ? req.body.name : undefined,
            cost: req.body?.cost !== undefined ? Number(req.body.cost) : undefined,
            charmValue: req.body?.charmValue !== undefined ? Number(req.body.charmValue) : undefined,
            rarity: typeof req.body?.rarity === 'string' ? req.body.rarity : undefined,
            description: typeof req.body?.description === 'string' ? req.body.description : undefined,
            primaryColor: typeof req.body?.primaryColor === 'string' ? req.body.primaryColor : undefined,
            secondaryColor: typeof req.body?.secondaryColor === 'string' ? req.body.secondaryColor : undefined,
            particleStyle: typeof req.body?.particleStyle === 'string' ? req.body.particleStyle : undefined,
          },
        });
        res.json({ ok: true, customGift: updated });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update custom gift.' });
      }
    }
  );

  router.post(
    '/custom-gifts/:id/approve',
    requireAdminRole(['admin', 'super_admin'], 'gifts:manage'),
    async (req: AdminAuthedRequest, res) => {
      try {
        const result = await adminApproveCustomGift({
          id: String(req.params.id || '').trim(),
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          reviewNote: typeof req.body?.reviewNote === 'string' ? req.body.reviewNote : undefined,
          cost: req.body?.cost !== undefined ? Number(req.body.cost) : undefined,
          charmValue: req.body?.charmValue !== undefined ? Number(req.body.charmValue) : undefined,
          rarity: typeof req.body?.rarity === 'string' ? req.body.rarity : undefined,
          name: typeof req.body?.name === 'string' ? req.body.name : undefined,
          description: typeof req.body?.description === 'string' ? req.body.description : undefined,
        });
        const hub = options.getRealtimeHub?.();
        hub?.broadcastAll({ type: 'catalog:updated', kind: 'gifts' });
        hub?.sendToUser(result.submission.creatorUid, {
          type: 'notification:new',
          notification: {
            title: 'Custom Gift Approved!',
            body: `"${result.gift.name}" is now live in the Gift Catalog.`,
          },
        });
        res.json({ ok: true, ...result });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Custom gift approval failed.' });
      }
    }
  );

  router.post(
    '/custom-gifts/:id/reject',
    requireAdminRole(['admin', 'super_admin'], 'gifts:manage'),
    async (req: AdminAuthedRequest, res) => {
      try {
        const updated = await adminRejectCustomGift({
          id: String(req.params.id || '').trim(),
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          reviewNote: typeof req.body?.reviewNote === 'string' ? req.body.reviewNote : undefined,
        });
        options.getRealtimeHub?.()?.sendToUser(updated.creatorUid, {
          type: 'notification:new',
          notification: {
            title: 'Custom Gift Reviewed',
            body: `"${updated.name}" was rejected: ${updated.reviewNote || 'Did not meet guidelines.'}`,
          },
        });
        res.json({ ok: true, customGift: updated });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Custom gift rejection failed.' });
      }
    }
  );

  // 7. Live Event Management (syncs immediately to User App!)
  router.get('/events', async (_req, res) => {
    const rows = await db.select().from(events).orderBy(desc(events.createdAt));
    res.json({
      ok: true,
      events: rows.map((ev) => ({
        ...ev,
        rewards: Array.isArray(ev.rewardsJson) ? ev.rewardsJson : [],
      })),
    });
  });

  router.post(
    '/events',
    requireAdminRole(['game_admin', 'admin', 'super_admin', 'content_gift_admin'], 'events:manage'),
    async (req: AdminAuthedRequest, res) => {
      const id = String(req.body?.id || `evt-${crypto.randomBytes(4).toString('hex')}`).trim();
      if (isContentGiftAdminRole(req.authUser!.role)) {
        // Content & Gift Admin may ONLY update the poster bannerUrl on existing events
        const [existing] = await db.select().from(events).where(eq(events.id, id)).limit(1);
        if (!existing) {
          res.status(403).json({
            error: 'Content & Gift Admin can only update posters on existing events, not create rewards.',
          });
          return;
        }
        const nextBanner = typeof req.body?.bannerUrl === 'string' && req.body.bannerUrl.trim() ? req.body.bannerUrl.trim() : null;
        if (nextBanner && !isSafeMediaReference(nextBanner)) {
          res.status(400).json({ error: 'Invalid event poster image URL or upload.' });
          return;
        }
        const [updated] = await db
          .update(events)
          .set({ bannerUrl: nextBanner, updatedAt: new Date() })
          .where(eq(events.id, id))
          .returning();
        await db.insert(auditLogs).values({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          action: 'update_event_poster',
          targetType: 'event',
          targetId: id,
          details: { bannerUrl: nextBanner },
        });
        options.invalidateCatalogCache?.();
        options.getRealtimeHub?.()?.broadcastAll({ type: 'event:updated', event: updated });
        res.json({ ok: true, event: { ...updated, rewards: Array.isArray(updated.rewardsJson) ? updated.rewardsJson : [] } });
        return;
      }

      const title = String(req.body?.title || '').trim();
      if (!title) {
        res.status(400).json({ error: 'Event title is required.' });
        return;
      }
      const bannerUrl =
        typeof req.body?.bannerUrl === 'string' && req.body.bannerUrl.trim()
          ? req.body.bannerUrl.trim()
          : null;
      if (bannerUrl && !isSafeMediaReference(bannerUrl)) {
        res.status(400).json({ error: 'Invalid event poster image URL or upload.' });
        return;
      }
      const rules = String(req.body?.rules || '').trim().slice(0, 1200);
      const participationRequirement = String(req.body?.participationRequirement || 'join').trim().slice(0, 40);
      const rewardsJson = Array.isArray(req.body?.rewards) ? req.body.rewards : [];
      const rewardCoins = Math.max(0, Math.floor(Number(req.body?.rewardCoins || 0)));
      const now = new Date();
      const startsAt = req.body?.startsAt ? new Date(String(req.body.startsAt)) : now;
      const endsAt = req.body?.endsAt ? new Date(String(req.body.endsAt)) : new Date(now.getTime() + 7 * 86_400_000);
      const status = String(req.body?.status || 'live');

      const [saved] = await db
        .insert(events)
        .values({
          id,
          title,
          subtitle: String(req.body?.subtitle || '').trim(),
          description: String(req.body?.description || '').trim(),
          rules,
          participationRequirement,
          rewardsJson,
          bannerUrl,
          eventType: String(req.body?.eventType || 'tournament'),
          rewardCoins,
          startsAt,
          endsAt,
          status,
          createdByUid: req.authUser!.uid,
        })
        .onConflictDoUpdate({
          target: events.id,
          set: {
            title,
            subtitle: String(req.body?.subtitle || '').trim(),
            description: String(req.body?.description || '').trim(),
            rules,
            participationRequirement,
            rewardsJson,
            bannerUrl,
            eventType: String(req.body?.eventType || 'tournament'),
            rewardCoins,
            startsAt,
            endsAt,
            status,
            updatedAt: new Date(),
          },
        })
        .returning();

      await db.insert(auditLogs).values({
        actorUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
        action: 'upsert_event',
        targetType: 'event',
        targetId: saved.id,
        details: { title: saved.title, status: saved.status, rewardCoins, rewardCount: rewardsJson.length },
      });

      options.invalidateCatalogCache?.();
      options.getRealtimeHub?.()?.broadcastAll({ type: 'event:updated', event: saved });
      res.json({
        ok: true,
        event: { ...saved, rewards: Array.isArray(saved.rewardsJson) ? saved.rewardsJson : [] },
      });
    }
  );

  router.delete(
    '/events/:id',
    requireAdminRole(['game_admin', 'admin', 'super_admin'], 'events:manage'),
    async (req: AdminAuthedRequest, res) => {
      if (isContentGiftAdminRole(req.authUser!.role)) {
        res.status(403).json({ error: 'Content & Gift Admin cannot delete events.' });
        return;
      }
      const id = String(req.params.id);
      await db.delete(events).where(eq(events.id, id));
      options.invalidateCatalogCache?.();
      options.getRealtimeHub?.()?.broadcastAll({ type: 'event:updated', deletedId: id });
      res.json({ ok: true });
    }
  );

  // 8. Tasks & Backgrounds & Packages Management
  router.get('/tasks', async (_req, res) => {
    const rows = await db.select().from(tasks).orderBy(tasks.sortOrder);
    res.json({ ok: true, tasks: rows });
  });

  router.post(
    '/tasks',
    requireAdminRole(['game_admin', 'admin', 'super_admin'], 'tasks:manage'),
    async (req: AdminAuthedRequest, res) => {
      const id = String(req.body?.id || `task-${crypto.randomBytes(3).toString('hex')}`).trim();
      const title = String(req.body?.title || '').trim();
      if (!title) {
        res.status(400).json({ error: 'Task title is required.' });
        return;
      }
      const subtitle = String(req.body?.subtitle || '').trim();
      const category = String(req.body?.category || 'daily').trim() || 'daily';
      const actionType = String(req.body?.actionType || 'checkin').trim() || 'checkin';
      const targetCount = Math.max(1, Math.floor(Number(req.body?.targetCount || 1)));
      const rewardCoins = Math.max(1, Math.floor(Number(req.body?.rewardCoins || 200)));
      const active = req.body?.active !== false;
      const sortOrder = Math.floor(Number(req.body?.sortOrder ?? 10));

      const [saved] = await db
        .insert(tasks)
        .values({
          id,
          title,
          subtitle,
          category,
          actionType,
          targetCount,
          rewardCoins,
          active,
          sortOrder,
        })
        .onConflictDoUpdate({
          target: tasks.id,
          set: {
            title,
            subtitle,
            category,
            actionType,
            targetCount,
            rewardCoins,
            active,
            sortOrder,
            updatedAt: new Date(),
          },
        })
        .returning();
      options.getRealtimeHub?.()?.broadcastAll({ type: 'tasks:updated', taskId: saved.id });
      res.json({ ok: true, task: saved });
    }
  );

  router.patch(
    '/tasks/:id',
    requireAdminRole(['game_admin', 'admin', 'super_admin'], 'tasks:manage'),
    async (req: AdminAuthedRequest, res) => {
      const id = String(req.params.id || '').trim();
      const [existing] = await db.select().from(tasks).where(eq(tasks.id, id));
      if (!existing) {
        res.status(404).json({ error: 'Task not found.' });
        return;
      }
      const patch: Record<string, unknown> = { updatedAt: new Date() };
      if (typeof req.body?.title === 'string' && req.body.title.trim()) patch.title = req.body.title.trim();
      if (typeof req.body?.subtitle === 'string') patch.subtitle = req.body.subtitle.trim();
      if (typeof req.body?.category === 'string' && req.body.category.trim()) patch.category = req.body.category.trim();
      if (typeof req.body?.actionType === 'string' && req.body.actionType.trim()) patch.actionType = req.body.actionType.trim();
      if (req.body?.targetCount !== undefined) patch.targetCount = Math.max(1, Math.floor(Number(req.body.targetCount)));
      if (req.body?.rewardCoins !== undefined) patch.rewardCoins = Math.max(1, Math.floor(Number(req.body.rewardCoins)));
      if (req.body?.sortOrder !== undefined) patch.sortOrder = Math.floor(Number(req.body.sortOrder));
      if (typeof req.body?.active === 'boolean') patch.active = req.body.active;

      const [updated] = await db.update(tasks).set(patch).where(eq(tasks.id, id)).returning();
      options.getRealtimeHub?.()?.broadcastAll({ type: 'tasks:updated', taskId: updated.id });
      res.json({ ok: true, task: updated });
    }
  );

  router.delete(
    '/tasks/:id',
    requireAdminRole(['game_admin', 'admin', 'super_admin'], 'tasks:manage'),
    async (req: AdminAuthedRequest, res) => {
      const id = String(req.params.id || '').trim();
      await db.delete(tasks).where(eq(tasks.id, id));
      options.getRealtimeHub?.()?.broadcastAll({ type: 'tasks:updated', deletedId: id });
      res.json({ ok: true, deletedId: id });
    }
  );

  router.get('/tasks/progress', async (req, res) => {
    const limit = Number(req.query.limit || 120);
    const list = await adminGetTaskProgressList(limit);
    res.json({ ok: true, progress: list });
  });

  router.post(
    '/tasks/progress',
    requireAdminRole(['game_admin', 'admin', 'super_admin'], 'tasks:manage'),
    async (req: AdminAuthedRequest, res) => {
      try {
        const userIdentifier = String(req.body?.userIdentifier || '').trim();
        const taskId = String(req.body?.taskId || '').trim();
        if (!userIdentifier || !taskId) {
          res.status(400).json({ error: 'userIdentifier and taskId are required.' });
          return;
        }
        const saved = await adminUpdateUserTaskProgress({
          userIdentifier,
          taskId,
          progress: req.body?.progress !== undefined ? Number(req.body.progress) : undefined,
          claimed: req.body?.claimed !== undefined ? Boolean(req.body.claimed) : undefined,
        });
        options.getRealtimeHub?.()?.broadcastAll({ type: 'tasks:updated', taskId });
        res.json({ ok: true, progress: saved });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update task progress.' });
      }
    }
  );

  router.get('/packages', async (_req, res) => {
    const [vipPkgs, coinPkgs] = await Promise.all([
      db.select().from(vipPackages).orderBy(vipPackages.sortOrder),
      db.select().from(coinPackages).orderBy(coinPackages.sortOrder),
    ]);
    res.json({ ok: true, vipPackages: vipPkgs, coinPackages: coinPkgs });
  });

  router.post(
    '/packages/vip',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      if (req.authUser!.role !== 'super_admin') {
        res.status(403).json({ error: 'Only Super Admin can configure VIP subscription packages.' });
        return;
      }
      if (
        (req.body?.grantedVipLevel !== undefined && Number(req.body.grantedVipLevel) !== 1) ||
        (req.body?.bonusGrowth !== undefined && Number(req.body.bonusGrowth) !== 0)
      ) {
        res.status(400).json({
          error:
            'Every VIP subscription package must start at VIP 1 with 0 bonus points. Only price and duration are configurable.',
        });
        return;
      }
      const id = String(req.body?.id || `vip-${crypto.randomBytes(3).toString('hex')}`).trim();
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'Package name required.' });
        return;
      }
      const priceInr = Math.max(1, Math.floor(Number(req.body?.priceInr || 200)));
      const durationDays = Math.max(1, Math.floor(Number(req.body?.durationDays || 30)));
      const perks = Array.isArray(req.body?.perks)
        ? req.body.perks.map(String)
        : ['Starts at VIP 1', `${durationDays} Days Membership Validity`, 'Earn 1 VIP Pt / 100 Coins Gifted'];

      const [saved] = await db
        .insert(vipPackages)
        .values({
          id,
          name,
          priceInr,
          durationDays,
          grantedVipLevel: 1,
          bonusGrowth: 0,
          perks,
          active: req.body?.active !== false,
        })
        .onConflictDoUpdate({
          target: vipPackages.id,
          set: {
            name,
            priceInr,
            durationDays,
            grantedVipLevel: 1,
            bonusGrowth: 0,
            perks,
            active: req.body?.active !== false,
            updatedAt: new Date(),
          },
        })
        .returning();

      await db.insert(auditLogs).values({
        actorUid: req.authUser!.uid,
        actorRole: 'super_admin',
        action: 'upsert_vip_package',
        targetType: 'vip_package',
        targetId: saved.id,
        details: { name: saved.name, priceInr: saved.priceInr, durationDays: saved.durationDays, grantedVipLevel: 1 },
      });

      options.getRealtimeHub?.()?.broadcastAll({ type: 'catalog:updated', kind: 'vipPackages' });
      res.json({ ok: true, package: saved });
    }
  );

  router.post(
    '/packages/coins',
    requireAdminRole(['admin', 'super_admin']),
    async (req: AdminAuthedRequest, res) => {
      const id = String(req.body?.id || `pkg-${crypto.randomBytes(3).toString('hex')}`).trim();
      const label = String(req.body?.label || '').trim();
      if (!label) {
        res.status(400).json({ error: 'Package label required.' });
        return;
      }
      const [saved] = await db
        .insert(coinPackages)
        .values({
          id,
          label,
          coins: Math.max(1, Math.floor(Number(req.body?.coins || 100000))),
          bonusCoins: Math.max(0, Math.floor(Number(req.body?.bonusCoins || 0))),
          priceInr: Math.max(1, Math.floor(Number(req.body?.priceInr || 100))),
          highlight: typeof req.body?.highlight === 'string' ? req.body.highlight : null,
          active: req.body?.active !== false,
        })
        .onConflictDoUpdate({
          target: coinPackages.id,
          set: {
            label,
            coins: Math.max(1, Math.floor(Number(req.body?.coins || 100000))),
            bonusCoins: Math.max(0, Math.floor(Number(req.body?.bonusCoins || 0))),
            priceInr: Math.max(1, Math.floor(Number(req.body?.priceInr || 100))),
            active: req.body?.active !== false,
            updatedAt: new Date(),
          },
        })
        .returning();
      res.json({ ok: true, package: saved });
    }
  );

  router.get('/backgrounds', async (_req, res) => {
    try {
      const rows = await listCuratedRoomBackgrounds(true);
      res.json({ ok: true, backgrounds: rows });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load backgrounds.' });
    }
  });

  router.post(
    '/backgrounds',
    requireAdminRole(['admin', 'super_admin', 'content_gift_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const saved = await upsertRoomBackground({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          id: typeof req.body?.id === 'string' ? req.body.id : undefined,
          name: String(req.body?.name || ''),
          category: typeof req.body?.category === 'string' ? req.body.category : undefined,
          minRoomLevel: req.body?.minRoomLevel !== undefined ? Number(req.body.minRoomLevel) : undefined,
          imageUrl: req.body?.imageUrl !== undefined ? (req.body.imageUrl ? String(req.body.imageUrl) : null) : undefined,
          thumbnailUrl:
            req.body?.thumbnailUrl !== undefined
              ? req.body.thumbnailUrl
                ? String(req.body.thumbnailUrl)
                : null
              : undefined,
          isAnimated: Boolean(req.body?.isAnimated),
          isBranded: Boolean(req.body?.isBranded),
          priceCoins: req.body?.priceCoins !== undefined ? Number(req.body.priceCoins) : undefined,
          validityDays:
            req.body?.validityDays === null || req.body?.validityDays === ''
              ? null
              : req.body?.validityDays !== undefined
                ? Number(req.body.validityDays)
                : undefined,
          isFreeRoomReward:
            req.body?.isFreeRoomReward !== undefined ? Boolean(req.body.isFreeRoomReward) : undefined,
          isPublished: req.body?.isPublished !== undefined ? Boolean(req.body.isPublished) : true,
          ambiance: typeof req.body?.ambiance === 'string' ? req.body.ambiance : undefined,
          gradient: typeof req.body?.gradient === 'string' ? req.body.gradient : undefined,
          sortOrder: req.body?.sortOrder !== undefined ? Number(req.body.sortOrder) : undefined,
          active: req.body?.active !== false,
        });
        options.invalidateCatalogCache?.();
        options.getRealtimeHub?.()?.broadcastAll({ type: 'catalog:updated', kind: 'backgrounds' });
        res.json({ ok: true, background: saved });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save room background.' });
      }
    }
  );

  router.delete(
    '/backgrounds/:id',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const result = await deleteRoomBackground({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          id: String(req.params.id || ''),
        });
        options.invalidateCatalogCache?.();
        options.getRealtimeHub?.()?.broadcastAll({ type: 'catalog:updated', kind: 'backgrounds' });
        res.json({ ok: true, ...result });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete room background.' });
      }
    }
  );

  // 9. Announcements & User Notifications
  router.post(
    '/announcements',
    requireAdminRole(['admin', 'super_admin', 'support_staff']),
    async (req: AdminAuthedRequest, res) => {
      const title = String(req.body?.title || '').trim();
      const body = String(req.body?.body || '').trim();
      const rawTargetUid = req.body?.targetUid ? String(req.body.targetUid).trim() : null;
      const rawType = String(req.body?.type || '').trim().toLowerCase();
      if (!title || !body) {
        res.status(400).json({ error: 'Announcement title and body are required.' });
        return;
      }

      // Strictly derived from verified server auth session — never client-supplied
      const senderRole = req.authUser!.role;
      const isGlobalBroadcastRequest = !rawTargetUid;

      // Official global OG BABA broadcasts are strictly restricted to authorized Admins & Super Admins
      if (isGlobalBroadcastRequest && !isAppAdminRole(senderRole)) {
        res.status(403).json({
          error: 'Only authorized Admins and Super Admins can send Official OG BABA broadcasts.',
        });
        return;
      }

      const resolvedTarget = rawTargetUid ? await resolveUserByUidOrPublicId(rawTargetUid) : null;
      if (rawTargetUid && !resolvedTarget) {
        res.status(404).json({ error: 'Target user not found.' });
        return;
      }
      const targetUid = resolvedTarget?.uid || null;
      const allowedTypes = new Set(['announcement', 'broadcast', 'event', 'system']);
      const notifType = allowedTypes.has(rawType)
        ? rawType
        : targetUid
          ? 'system'
          : 'broadcast';

      const senderIsOfficial = isAppAdminRole(senderRole);
      const isOfficialBroadcast = !targetUid && senderIsOfficial;
      const hub = options.getRealtimeHub?.();

      // Global official broadcast -> publish atomically via OG BABA with 60s duplicate prevention
      if (isOfficialBroadcast) {
        const published = await publishOfficialOgBabaBroadcast({
          actorUid: req.authUser!.uid,
          actorPublicId: req.authUser!.publicId,
          actorRole: senderRole,
          title,
          body,
          notifType,
          clientRequestId: typeof req.body?.clientRequestId === 'string' ? req.body.clientRequestId : null,
        });
        await markOgBabaRead(req.authUser!.uid);
        const ogProfile = await getOgBabaProfile();
        const enrichedNotif = {
          ...published.notification,
          senderName: OG_BABA_DISPLAY_NAME,
          senderRole: 'super_admin' as const,
          senderIsOfficial: true,
          isOfficialBroadcast: true,
          ogBabaPhotoUrl: ogProfile.photoUrl,
          dispatchedByPublicId: req.authUser!.publicId,
        };
        if (!published.deduplicated) {
          hub?.broadcastAll({
            type: 'announcement:new',
            notification: { ...enrichedNotif, userUid: null },
            ogBabaMessage: published.ogBabaMessage,
            ogBabaPhotoUrl: ogProfile.photoUrl,
          });
        }
        res.json({
          ok: true,
          deduplicated: published.deduplicated,
          notification: enrichedNotif,
          ogBabaMessage: published.ogBabaMessage,
          ogBaba: ogProfile,
        });
        return;
      }

      const senderName = senderIsOfficial
        ? OG_BABA_DISPLAY_NAME
        : req.authUser!.name || 'OG VELOCITY Admin';

      const officialMetadata: Record<string, unknown> = {
        senderUid: senderIsOfficial ? OG_BABA_PUBLIC_ID : req.authUser!.publicId,
        senderName,
        senderRole,
        senderIsOfficial,
        isOfficialBroadcast: false,
      };
      const [created] = await db
        .insert(notifications)
        .values({
          userUid: targetUid,
          type: notifType,
          title,
          body,
          metadata: officialMetadata,
        })
        .returning();

      await db.insert(auditLogs).values({
        actorUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
        action: 'publish_announcement',
        targetType: 'notification',
        targetId: String(created.id),
        details: { title, targetUid, notifType, senderIsOfficial, isOfficialBroadcast: false },
      });

      const enrichedNotif = {
        ...created,
        senderName,
        senderRole,
        senderIsOfficial,
        isOfficialBroadcast: false,
      };

      if (targetUid && resolvedTarget) {
        // Also deliver targeted Super Admin notices directly inside the recipient's pinned OG BABA conversation
        if (senderIsOfficial) {
          await ensureOgBabaSystemAccount();
          const threadId = makeDmThreadId(targetUid, OG_BABA_UID);
          const formattedBody = formatOgBabaBroadcastBody(title, body);
          const [dmRow] = await db
            .insert(messages)
            .values({
              scope: 'dm',
              threadId,
              senderUid: OG_BABA_UID,
              recipientUid: targetUid,
              body: formattedBody,
              kind: 'chat',
            })
            .returning();
          hub?.sendToUser(targetUid, {
            type: 'dm:message',
            message: {
              ...dmRow,
              body: formattedBody,
              replyTo: null,
              deleted: false,
              audioUrl: null,
              senderUid: OG_BABA_PUBLIC_ID,
              recipientUid: resolvedTarget.publicId,
              senderName: OG_BABA_DISPLAY_NAME,
              senderRole: 'super_admin',
              senderIsOfficial: true,
              readAt: null,
              status: 'delivered',
            },
          });
        }
        hub?.sendToUser(targetUid, {
          type: 'notification:new',
          notification: { ...enrichedNotif, userUid: resolvedTarget.publicId },
        });
      }
      res.json({ ok: true, notification: enrichedNotif });
    }
  );

  // Authorized Admins & Super Admins — OG BABA profile & Broadcast History
  router.get(
    '/og-baba',
    requireAdminRole(['admin', 'super_admin']),
    async (_req: AdminAuthedRequest, res: Response) => {
      try {
        const profile = await getOgBabaProfile();
        res.json({ ok: true, ogBaba: profile });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load OG BABA profile.' });
      }
    }
  );

  router.get(
    '/og-baba/broadcasts',
    requireAdminRole(['admin', 'super_admin']),
    async (req: AdminAuthedRequest, res: Response) => {
      try {
        const limit = Math.min(100, Math.max(10, Number(req.query.limit || 60)));
        const data = await listOgBabaBroadcastHistory(limit);
        res.json({ ok: true, ...data });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load OG BABA broadcast history.' });
      }
    }
  );

  router.post(
    '/og-baba/broadcasts',
    requireAdminRole(['admin', 'super_admin']),
    async (req: AdminAuthedRequest, res: Response) => {
      try {
        const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
        const rawBody = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
        const rawType = typeof req.body?.type === 'string' ? req.body.type.trim().toLowerCase() : 'broadcast';
        const clientRequestId =
          typeof req.body?.clientRequestId === 'string' ? req.body.clientRequestId.trim() : null;
        if (!rawBody) {
          res.status(400).json({ error: 'Broadcast message text is required.' });
          return;
        }
        const published = await publishOfficialOgBabaBroadcast({
          actorUid: req.authUser!.uid,
          actorPublicId: req.authUser!.publicId,
          actorRole: req.authUser!.role,
          title: rawTitle || 'Official Announcement',
          body: rawBody,
          notifType: rawType,
          clientRequestId,
        });
        await markOgBabaRead(req.authUser!.uid);
        const ogProfile = await getOgBabaProfile();
        const enrichedNotif = {
          ...published.notification,
          senderName: OG_BABA_DISPLAY_NAME,
          senderRole: 'super_admin' as const,
          senderIsOfficial: true,
          isOfficialBroadcast: true,
          ogBabaPhotoUrl: ogProfile.photoUrl,
          dispatchedByPublicId: req.authUser!.publicId,
        };
        const hub = options.getRealtimeHub?.();
        if (!published.deduplicated) {
          hub?.broadcastAll({
            type: 'announcement:new',
            notification: { ...enrichedNotif, userUid: null },
            ogBabaMessage: published.ogBabaMessage,
            ogBabaPhotoUrl: ogProfile.photoUrl,
          });
        }
        res.json({
          ok: true,
          deduplicated: published.deduplicated,
          notification: enrichedNotif,
          ogBabaMessage: published.ogBabaMessage,
          ogBaba: ogProfile,
        });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to send OG BABA broadcast.' });
      }
    }
  );

  // Super Admin ONLY — OG BABA Official Account DP management (instant global sync)
  router.put(
    '/og-baba/avatar',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res: Response) => {
    try {
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
      let finalPhotoUrl = typeof req.body?.photoUrl === 'string' ? req.body.photoUrl.trim() : '';
      if (dataUrl) {
        if (!/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(dataUrl)) {
          res.status(400).json({ error: 'Only PNG, JPG, WEBP, or GIF images are allowed for OG BABA DP.' });
          return;
        }
        const saved = await saveMediaAsset({
          ownerUid: req.authUser!.uid,
          dataUrl,
        });
        finalPhotoUrl = saved.url;
      }
      if (!finalPhotoUrl) {
        res.status(400).json({ error: 'Provide an image upload or valid image URL.' });
        return;
      }
      const updated = await updateOgBabaProfilePhoto({
        actorUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
        photoUrl: finalPhotoUrl,
      });
      const hub = options.getRealtimeHub?.();
      hub?.broadcastAll({
        type: 'ogbaba:avatar_updated',
        photoUrl: updated.photoUrl,
        displayName: updated.displayName,
        publicId: updated.publicId,
      });
      res.json({ ok: true, ogBaba: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update OG BABA profile picture.' });
    }
  });

  // VELOCITY OFFICIAL — Official Moments-scoped ID under OG BABA section (NO Super Admin role granted)
  router.get(
    '/velocity-official',
    requireAdminRole(['admin', 'super_admin', 'content_gift_admin']),
    async (req: AdminAuthedRequest, res: Response) => {
      try {
        const limit = Math.min(80, Math.max(10, Number(req.query.limit || 40)));
        const [profile, voMoments] = await Promise.all([
          getVelocityOfficialProfile(),
          listVelocityOfficialMoments(limit),
        ]);
        res.json({ ok: true, velocityOfficial: profile, moments: voMoments });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to load VELOCITY OFFICIAL profile.',
        });
      }
    }
  );

  router.put(
    '/velocity-official/avatar',
    requireAdminRole(['admin', 'super_admin', 'content_gift_admin']),
    async (req: AdminAuthedRequest, res: Response) => {
      try {
        const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
        let finalPhotoUrl = typeof req.body?.photoUrl === 'string' ? req.body.photoUrl.trim() : '';
        if (dataUrl) {
          if (!/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(dataUrl)) {
            res.status(400).json({ error: 'Only PNG, JPG, WEBP, or GIF images are allowed.' });
            return;
          }
          const saved = await saveMediaAsset({
            ownerUid: req.authUser!.uid,
            dataUrl,
          });
          finalPhotoUrl = saved.url;
        }
        if (!finalPhotoUrl) {
          res.status(400).json({ error: 'Provide an image upload or valid image URL.' });
          return;
        }
        const updated = await updateVelocityOfficialProfilePhoto({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          photoUrl: finalPhotoUrl,
        });
        res.json({ ok: true, velocityOfficial: updated });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Failed to update VELOCITY OFFICIAL profile picture.',
        });
      }
    }
  );

  router.post(
    '/velocity-official/moments',
    requireAdminRole(['admin', 'super_admin', 'content_gift_admin']),
    async (req: AdminAuthedRequest, res: Response) => {
      try {
        const caption = typeof req.body?.caption === 'string' ? req.body.caption.trim() : '';
        const mediaUrl = typeof req.body?.mediaUrl === 'string' && req.body.mediaUrl.trim()
          ? req.body.mediaUrl.trim()
          : null;
        const rawMediaType = String(req.body?.mediaType || '').toLowerCase();
        const mediaType: 'text' | 'photo' | 'video' =
          rawMediaType === 'video' ? 'video' : mediaUrl ? 'photo' : 'text';

        const created = await publishVelocityOfficialMoment({
          actorUid: req.authUser!.uid,
          actorPublicId: req.authUser!.publicId,
          actorRole: req.authUser!.role,
          caption,
          mediaType,
          mediaUrl,
        });
        res.json({ ok: true, post: created });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Failed to publish VELOCITY OFFICIAL Moment.',
        });
      }
    }
  );

  router.delete(
    '/velocity-official/moments/:postId',
    requireAdminRole(['admin', 'super_admin', 'content_gift_admin']),
    async (req: AdminAuthedRequest, res: Response) => {
      try {
        const postId = String(req.params.postId || '').trim();
        if (!postId) {
          res.status(400).json({ error: 'Missing Moment post ID.' });
          return;
        }
        const outcome = await deleteVelocityOfficialMoment({
          postId,
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
        });
        res.json({ ok: true, deletedPostId: outcome.deletedPostId });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Failed to delete VELOCITY OFFICIAL Moment.',
        });
      }
    }
  );

  // 10. Reports Moderation (5-10 proof photos, full history, status workflow, no auto-ban)
  const parseReportDetails = (rawDetails: string | null | undefined) => {
    const raw = String(rawDetails || '').trim();
    if (!raw) return { description: '', evidenceUrls: [] as string[], history: [] as Array<Record<string, unknown>>, targetName: '' };
    if (raw.startsWith('{')) {
      try {
        const parsed = JSON.parse(raw) as {
          description?: string;
          evidenceUrls?: string[];
          history?: Array<Record<string, unknown>>;
          targetName?: string;
          targetPublicId?: string;
        };
        return {
          description: typeof parsed.description === 'string' ? parsed.description : '',
          evidenceUrls: Array.isArray(parsed.evidenceUrls)
            ? parsed.evidenceUrls.filter((u) => typeof u === 'string').slice(0, 10)
            : [],
          history: Array.isArray(parsed.history) ? parsed.history : [],
          targetName: typeof parsed.targetName === 'string' ? parsed.targetName : '',
        };
      } catch {
        // fall through to legacy text format
      }
    }
    const evMatches = raw.match(/Evidence:\s*(\S+)/gi) || [];
    const evidenceUrls = evMatches.map((m) => m.replace(/^Evidence:\s*/i, '').trim()).filter(Boolean);
    const description = raw.replace(/Evidence:\s*\S+/gi, '').trim();
    return { description, evidenceUrls, history: [], targetName: '' };
  };

  router.get(
    '/reports',
    requireAdminRole(['moderator', 'admin', 'super_admin']),
    async (req, res) => {
      const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : '';
      const rows = await db.select().from(reports).orderBy(desc(reports.createdAt)).limit(200);
      const uidSet = new Set<string>();
      for (const r of rows) {
        if (r.reporterUid) uidSet.add(r.reporterUid);
        if (r.targetType === 'user' && r.targetId) uidSet.add(r.targetId);
        if (r.resolvedByUid) uidSet.add(r.resolvedByUid);
      }
      const uidList = Array.from(uidSet);
      const [userRows, profileRows] =
        uidList.length > 0
          ? await Promise.all([
              db
                .select({ uid: users.uid, publicId: users.publicId, accountStatus: users.accountStatus })
                .from(users)
                .where(inArray(users.uid, uidList)),
              db
                .select({ userUid: profiles.userUid, displayName: profiles.displayName, photoUrl: profiles.photoUrl })
                .from(profiles)
                .where(inArray(profiles.userUid, uidList)),
            ])
          : [[], []];
      const userMap = new Map(userRows.map((u) => [u.uid, u]));
      const profMap = new Map(profileRows.map((p) => [p.userUid, p]));

      const normalized = rows
        .map((r) => {
          const parsed = parseReportDetails(r.details);
          const reporterU = userMap.get(r.reporterUid);
          const reporterP = profMap.get(r.reporterUid);
          const targetU = r.targetType === 'user' ? userMap.get(r.targetId) : undefined;
          const targetP = r.targetType === 'user' ? profMap.get(r.targetId) : undefined;
          const resolverU = r.resolvedByUid ? userMap.get(r.resolvedByUid) : undefined;
          const uiStatus =
            r.status === 'open'
              ? 'pending'
              : r.status === 'dismissed'
                ? 'rejected'
                : r.status;
          return {
            id: r.id,
            targetType: r.targetType,
            targetId: targetU?.publicId || r.targetId,
            targetUid: r.targetType === 'user' ? r.targetId : null,
            targetName: targetP?.displayName || parsed.targetName || r.targetId,
            targetPhotoUrl: targetP?.photoUrl || null,
            targetAccountStatus: targetU?.accountStatus || null,
            reporterPublicId: reporterU?.publicId || r.reporterUid,
            reporterName: reporterP?.displayName || reporterU?.publicId || 'User',
            reason: r.reason,
            description: parsed.description,
            evidenceUrls: parsed.evidenceUrls,
            history: parsed.history,
            status: uiStatus,
            rawStatus: r.status,
            resolutionNote: r.resolutionNote || '',
            resolvedBy: resolverU?.publicId || null,
            resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
            createdAt: r.createdAt.toISOString(),
          };
        })
        .filter((r) => (!statusFilter || statusFilter === 'all' ? true : r.status === statusFilter));

      res.json({ ok: true, reports: normalized });
    }
  );

  const handleUpdateReportStatus = async (req: AdminAuthedRequest, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid report ID.' });
      return;
    }
    const rawStatus = String(req.body?.status || 'resolved').trim().toLowerCase();
    const mappedStatus =
      rawStatus === 'pending' || rawStatus === 'open'
        ? 'open'
        : rawStatus === 'under_review'
          ? 'under_review'
          : rawStatus === 'rejected' || rawStatus === 'dismissed'
            ? 'dismissed'
            : 'resolved';
    const uiStatus =
      mappedStatus === 'open'
        ? 'pending'
        : mappedStatus === 'dismissed'
          ? 'rejected'
          : mappedStatus;
    const note = String(req.body?.resolutionNote || req.body?.note || '').trim().slice(0, 600);
    const removePost = Boolean(req.body?.removePost);
    const issueWarning = Boolean(req.body?.issueWarning);

    const [existing] = await db.select().from(reports).where(eq(reports.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }

    const parsed = parseReportDetails(existing.details);
    const nextHistory = [
      ...parsed.history,
      {
        status: issueWarning ? 'warning_issued' : uiStatus,
        note: note || (issueWarning ? 'Official warning issued to target user' : `Marked ${uiStatus}`),
        actor: req.authUser!.publicId,
        at: new Date().toISOString(),
      },
    ];
    const nextDetails = JSON.stringify({
      description: parsed.description,
      targetName: parsed.targetName,
      evidenceUrls: parsed.evidenceUrls,
      history: nextHistory,
    });

    const [updated] = await db
      .update(reports)
      .set({
        status: mappedStatus,
        details: nextDetails,
        resolvedByUid: req.authUser!.uid,
        resolutionNote: note || (uiStatus === 'under_review' ? 'Under moderation review' : 'Handled by moderation team'),
        resolvedAt: mappedStatus === 'resolved' || mappedStatus === 'dismissed' ? new Date() : existing.resolvedAt,
      })
      .where(eq(reports.id, id))
      .returning();

    if (updated && removePost && updated.targetType === 'post') {
      await db.update(posts).set({ status: 'removed' }).where(eq(posts.id, updated.targetId));
    }

    if (updated && issueWarning && updated.targetType === 'user') {
      await db.insert(notifications).values({
        userUid: updated.targetId,
        type: 'system',
        title: 'Official Moderation Warning',
        body: note || 'Our moderation team has issued a warning regarding a recent report. Please follow OG VELOCITY community guidelines.',
        metadata: { reportId: id, warning: true },
      });
      options.getRealtimeHub?.()?.sendToUser(updated.targetId, { type: 'notifications:updated' });
    }

    await db.insert(auditLogs).values({
      actorUid: req.authUser!.uid,
      actorRole: req.authUser!.role,
      action: issueWarning ? 'report_issue_warning' : `report_${uiStatus}`,
      targetType: 'report',
      targetId: String(id),
      details: { note, removePost, issueWarning, targetId: existing.targetId, targetType: existing.targetType },
    });

    res.json({ ok: true, report: { ...updated, status: uiStatus, evidenceUrls: parsed.evidenceUrls, history: nextHistory } });
  };

  router.post(
    '/reports/:id/resolve',
    requireAdminRole(['moderator', 'admin', 'super_admin']),
    handleUpdateReportStatus
  );
  router.patch(
    '/reports/:id',
    requireAdminRole(['moderator', 'admin', 'super_admin']),
    handleUpdateReportStatus
  );

  // 10b. Daily Login Reward Config (Super Admin only)
  router.get(
    '/daily-login-config',
    requireAdminRole(['super_admin']),
    async (_req, res) => {
      try {
        const config = await getDailyLoginRewardConfig();
        res.json({ ok: true, config });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load daily login config.' });
      }
    }
  );

  router.put(
    '/daily-login-config',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const saved = await saveDailyLoginRewardConfig({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          config: req.body?.config ?? req.body,
        });
        res.json({ ok: true, config: saved });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save daily login config.' });
      }
    }
  );

  // 10c. Gabbar jii Official Payment Account (Super Admin only)
  router.get(
    '/gabbar-jii',
    requireAdminRole(['super_admin']),
    async (_req, res) => {
      try {
        const profile = await getGabbarJiiProfile();
        res.json({ ok: true, profile });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load Gabbar jii profile.' });
      }
    }
  );

  router.post(
    '/gabbar-jii/avatar',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const photoUrl = String(req.body?.photoUrl || '').trim();
        const profile = await updateGabbarJiiProfilePhoto({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          photoUrl,
        });
        options.getRealtimeHub?.()?.broadcastAll({
          type: 'system_account:updated',
          uid: GABBAR_JII_UID,
          publicId: GABBAR_JII_PUBLIC_ID,
          photoUrl: profile.photoUrl,
        });
        res.json({ ok: true, profile });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update Gabbar jii photo.' });
      }
    }
  );

  // 11. Admin Roles & Audit Logs
  router.get('/roles', async (_req, res) => {
    const [roles, admins] = await Promise.all([
      db.select().from(rolesPermissions),
      db
        .select({
          userUid: adminUsers.userUid,
          role: adminUsers.role,
          active: adminUsers.active,
          publicId: users.publicId,
          email: users.email,
          name: profiles.displayName,
        })
        .from(adminUsers)
        .leftJoin(users, eq(adminUsers.userUid, users.uid))
        .leftJoin(profiles, eq(adminUsers.userUid, profiles.userUid)),
    ]);
    res.json({ ok: true, roles, admins });
  });

  router.post(
    '/roles/assign',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      if (req.authUser!.role !== 'super_admin') {
        res.status(403).json({ error: 'Only Super Admin can assign admin panel roles.' });
        return;
      }
      const rawTarget = String(req.body?.userUid || '').trim();
      const rawRole = String(req.body?.role || 'normal_user').trim();
      const ALLOWED_ROLES = new Set<AccountRole>([
        'normal_user',
        'support_staff',
        'moderator',
        'game_admin',
        'content_gift_admin',
        'admin',
        'super_admin',
      ]);
      if (!ALLOWED_ROLES.has(rawRole as AccountRole)) {
        res.status(400).json({ error: `Invalid role "${rawRole}".` });
        return;
      }
      const role = rawRole as AccountRole;
      if (!rawTarget) {
        res.status(400).json({ error: 'Missing userUid.' });
        return;
      }
      const resolved = await resolveUserByUidOrPublicId(rawTarget);
      if (!resolved) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      const targetUid = resolved.uid;

      await db.transaction(async (tx) => {
        await tx.update(users).set({ role, updatedAt: new Date() }).where(eq(users.uid, targetUid));
        if (ADMIN_PANEL_ROLES.has(role)) {
          await tx
            .insert(adminUsers)
            .values({ userUid: targetUid, role, assignedByUid: req.authUser!.uid, active: true })
            .onConflictDoUpdate({
              target: adminUsers.userUid,
              set: { role, assignedByUid: req.authUser!.uid, active: true, updatedAt: new Date() },
            });
        } else {
          await tx.delete(adminUsers).where(eq(adminUsers.userUid, targetUid));
        }

        await syncOfficialAdminExclusiveFrame(targetUid, role, {
          autoEquipOnGrant: isAppAdminRole(role),
          executor: tx,
        });

        await tx.insert(auditLogs).values({
          actorUid: req.authUser!.uid,
          actorRole: 'super_admin',
          action: 'assign_role',
          targetType: 'user',
          targetId: targetUid,
          details: { role, hasOfficialAdminFrame: isAppAdminRole(role) },
        });
      });

      invalidateUserViewCache(targetUid);
      const updatedUser = await getFullUserView(targetUid, { bypassCache: true }).catch(() => null);
      const sanitizedUser = updatedUser ? sanitizeUserForClient(updatedUser) : null;
      const hub = options.getRealtimeHub?.();
      if (sanitizedUser) {
        hub?.sendToUser(targetUid, { type: 'user:refresh', user: sanitizedUser });
      }
      hub?.broadcastAll({
        type: 'user:role-updated',
        userUid: resolved.publicId,
        role,
        isOfficialAdmin: role === 'super_admin',
      });
      await hub?.refreshParticipantSocialState([targetUid]).catch(() => {});
      res.json({
        ok: true,
        targetUid,
        publicId: resolved.publicId,
        role,
        isAppAdmin: isAppAdminRole(role),
        hasOfficialAdminFrame: isAppAdminRole(role),
        user: sanitizedUser,
      });
    }
  );

  router.get('/audit-logs', async (_req, res) => {
    const rows = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(150);
    res.json({ ok: true, logs: rows });
  });

  // 12. User Detailed Inspection & Admin Notes
  router.get(
    '/users/:uid/inspect',
    requireAdminRole(['admin', 'super_admin', 'moderator'], 'users:read'),
    async (req, res) => {
      const inspection = await getAdminUserInspection(String(req.params.uid || '').trim());
      if (!inspection || !inspection.user) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      res.json({ ok: true, ...inspection });
    }
  );

  router.put(
    '/users/:uid/notes',
    requireAdminRole(['admin', 'super_admin', 'moderator'], 'users:manage'),
    async (req: AdminAuthedRequest, res) => {
      try {
        const notes = await addUserAdminNote({
          actorUid: req.authUser!.uid,
          actorName: req.authUser!.name,
          targetIdentifier: String(req.params.uid || '').trim(),
          note: String(req.body?.note || ''),
        });
        res.json({ ok: true, adminNotes: notes });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save admin note.' });
      }
    }
  );

  // 13. Granular RBAC Permissions Management
  router.get('/permissions/catalog', (_req, res) => {
    res.json({ ok: true, permissions: APP_PERMISSIONS_CATALOG });
  });

  router.get('/permissions/sets', async (_req, res) => {
    const sets = await getAdminPermissionSets();
    res.json({ ok: true, sets });
  });

  router.post(
    '/permissions/sets',
    requireAdminRole(['super_admin'], 'roles:manage'),
    async (req: AdminAuthedRequest, res) => {
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'Permission set name is required.' });
        return;
      }
      const saved = await upsertAdminPermissionSet({
        actorUid: req.authUser!.uid,
        id: typeof req.body?.id === 'string' ? req.body.id : undefined,
        name,
        description: typeof req.body?.description === 'string' ? req.body.description : undefined,
        permissions: Array.isArray(req.body?.permissions) ? req.body.permissions.map(String) : [],
      });
      res.json({ ok: true, set: saved });
    }
  );

  router.post(
    '/permissions/users/:uid',
    requireAdminRole(['super_admin'], 'roles:manage'),
    async (req: AdminAuthedRequest, res) => {
      const resolved = await resolveUserByUidOrPublicId(String(req.params.uid || '').trim());
      if (!resolved) {
        res.status(404).json({ error: 'Target user not found.' });
        return;
      }
      try {
        const saved = await assignAdminUserPermissions({
          actorUid: req.authUser!.uid,
          targetUid: resolved.uid,
          customPermissions: Array.isArray(req.body?.customPermissions)
            ? req.body.customPermissions.map(String)
            : [],
          permissionSetId:
            typeof req.body?.permissionSetId === 'string' && req.body.permissionSetId.trim()
              ? req.body.permissionSetId.trim()
              : null,
          expiresAt:
            typeof req.body?.expiresAt === 'string' && req.body.expiresAt.trim()
              ? req.body.expiresAt.trim()
              : null,
          reason: typeof req.body?.reason === 'string' ? req.body.reason : undefined,
        });
        res.json({ ok: true, userPermissions: saved });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to assign permissions.' });
      }
    }
  );

  router.get('/permissions/history', async (_req, res) => {
    const history = await getAdminPermissionHistory(60);
    res.json({ ok: true, history });
  });

  // 14. Dynamic Global App Config (Super Admin Control)
  router.get('/app-config', async (_req, res) => {
    const config = await getAppConfig();
    res.json({ ok: true, config });
  });

  router.put(
    '/app-config',
    requireAdminRole(['admin', 'super_admin'], 'config:manage'),
    async (req: AdminAuthedRequest, res) => {
      const payload =
        req.authUser!.role === 'super_admin'
          ? ((req.body ?? {}) as Record<string, unknown>)
          : { voiceRoomPts: (req.body as Record<string, unknown>)?.voiceRoomPts ?? {} };
      const config = await updateAppConfig(
        req.authUser!.uid,
        req.authUser!.role,
        payload
      );
      options.getRealtimeHub?.()?.broadcastAll({ type: 'app:config-updated', config });
      res.json({ ok: true, config });
    }
  );

  // 15. Live Voice Rooms Moderation, Official Room Control & Closure
  router.get('/rooms', async (_req, res) => {
    const hub = options.getRealtimeHub?.();
    await ensureOfficialRoomsSecurityState(hub?.getOfficialRoomsWithLiveAppAdmin());
    const rows = await db.select().from(voiceRooms).orderBy(desc(voiceRooms.createdAt)).limit(80);
    const uidMap = await mapUidsToPublicIds(rows.map((r) => r.ownerUid));
    res.json({
      ok: true,
      rooms: rows.map((r) => ({
        ...r,
        ownerUid: uidMap[r.ownerUid] || r.ownerUid,
        lockedSeats: Array.isArray(r.lockedSeats) ? r.lockedSeats : [],
        liveParticipantsCount: hub ? hub.getRoomParticipants(r.id).length : 0,
      })),
    });
  });

  router.post(
    '/rooms/:roomId/reopen',
    requireAdminRole(['admin', 'super_admin'], 'rooms:moderate'),
    async (req: AdminAuthedRequest, res) => {
      try {
        const reopened = await reopenVoiceRoom({
          roomId: String(req.params.roomId || '').trim(),
          actorUser: req.authUser!,
        });
        const hub = options.getRealtimeHub?.();
        if (!reopened.isOfficial) {
          hub?.scheduleInitialRoomGrace(reopened.id);
        }
        hub?.broadcastToRoom(reopened.id, {
          type: 'room:status-changed',
          roomId: reopened.id,
          status: 'active',
          reason: null,
        });
        hub?.broadcastAll({ type: 'room:list-updated', updatedRoomId: reopened.id });
        res.json({ ok: true, room: reopened });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to reopen room.' });
      }
    }
  );

  router.patch(
    '/rooms/:roomId/level',
    requireAdminRole(['admin', 'super_admin'], 'rooms:moderate'),
    async (req: AdminAuthedRequest, res) => {
      const roomId = String(req.params.roomId || '').trim();
      const level = Math.max(1, Math.min(30, Math.floor(Number(req.body?.roomLevel || 15))));
      const [updated] = await db
        .update(voiceRooms)
        .set({ roomLevel: level, updatedAt: new Date() })
        .where(eq(voiceRooms.id, roomId))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Voice room not found.' });
        return;
      }
      await db.insert(auditLogs).values({
        actorUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
        action: 'admin_set_room_level',
        targetType: 'voice_room',
        targetId: roomId,
        details: { roomLevel: level },
      });
      const hub = options.getRealtimeHub?.();
      hub?.broadcastToRoom(roomId, {
        type: 'room:settings-updated',
        roomId,
        room: { ...updated, roomLevel: level },
      });
      hub?.broadcastAll({ type: 'room:list-updated', updatedRoomId: roomId });
      res.json({ ok: true, room: updated });
    }
  );

  router.delete(
    '/rooms/:roomId',
    requireAdminRole(['moderator', 'admin', 'super_admin'], 'rooms:moderate'),
    async (req: AdminAuthedRequest, res) => {
      const roomId = String(req.params.roomId || '').trim();
      const reason = String(req.body?.reason || 'Closed by App Admin moderation.').trim();
      const hub = options.getRealtimeHub?.();
      let closed = false;
      if (hub) {
        closed = await hub.closeRoom(roomId, reason);
      } else {
        const [updated] = await db
          .update(voiceRooms)
          .set({ status: 'closed', closedAt: new Date(), closedReason: reason, updatedAt: new Date() })
          .where(eq(voiceRooms.id, roomId))
          .returning();
        closed = Boolean(updated);
      }
      await db.insert(auditLogs).values({
        actorUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
        action: 'admin_close_room',
        targetType: 'voice_room',
        targetId: roomId,
        details: { reason },
      });
      res.json({ ok: true, closed });
    }
  );

  // 16. App Publishing, Production Build, Domain Connection & Deployment Management
  interface DeploymentStateRecord {
    primaryDomain: string;
    previewDomain: string;
    sharedDomain: string;
    customDomains: string[];
    publishStatus: 'draft' | 'building' | 'ready' | 'live' | 'failed';
    lastBuildStatus: 'idle' | 'running' | 'success' | 'failed';
    lastBuildAt: string | null;
    lastBuildDurationMs: number | null;
    lastBuildLogs: string;
    lastBuildError: string | null;
    publishedVersion: number;
    publishedAt: string | null;
    publishedBy: string | null;
    environmentMode: string;
  }

  const DEFAULT_DEPLOYMENT_STATE: DeploymentStateRecord = {
    primaryDomain: 'ogvelocity.xyz',
    previewDomain: 'ais-dev-tmyxn2f2uyfmeagcwxec42-997874239735.asia-southeast1.run.app',
    sharedDomain: 'ais-pre-tmyxn2f2uyfmeagcwxec42-997874239735.asia-southeast1.run.app',
    customDomains: ['ogvelocity.xyz'],
    publishStatus: 'draft',
    lastBuildStatus: 'idle',
    lastBuildAt: null,
    lastBuildDurationMs: null,
    lastBuildLogs: '',
    lastBuildError: null,
    publishedVersion: 0,
    publishedAt: null,
    publishedBy: null,
    environmentMode: process.env.NODE_ENV || 'development',
  };

  let activeBuildRunning = false;

  async function loadDeploymentState(): Promise<DeploymentStateRecord> {
    const [row] = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, 'deployment_state'));
    const raw = (row?.value ?? {}) as Partial<DeploymentStateRecord>;
    return {
      ...DEFAULT_DEPLOYMENT_STATE,
      ...raw,
      customDomains: Array.isArray(raw.customDomains) && raw.customDomains.length > 0
        ? raw.customDomains.map(String)
        : DEFAULT_DEPLOYMENT_STATE.customDomains,
      environmentMode: process.env.NODE_ENV || 'development',
    };
  }

  async function saveDeploymentState(next: DeploymentStateRecord, updatedByUid: string) {
    await db
      .insert(platformSettings)
      .values({
        key: 'deployment_state',
        value: next as unknown as Record<string, unknown>,
        updatedByUid,
      })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: {
          value: next as unknown as Record<string, unknown>,
          updatedByUid,
          updatedAt: new Date(),
        },
      });
  }

  async function fetchFirebaseAuthorizedDomainsMap() {
    const entries: Array<{ projectId: string; apiKey: string }> = [
      { projectId: 'og-velocity', apiKey: process.env.FIREBASE_WEB_API_KEY || 'AIzaSyCWMhFzpTkrcWEEjGEwkItHtGJ8AYjKg_Q' },
      ...(appletFirebaseConfig.projectId && appletFirebaseConfig.apiKey
        ? [{ projectId: appletFirebaseConfig.projectId, apiKey: appletFirebaseConfig.apiKey }]
        : []),
    ];
    const results: Record<string, string[]> = {};
    await Promise.all(
      entries.map(async ({ projectId, apiKey }) => {
        try {
          const resp = await fetch(`https://identitytoolkit.googleapis.com/v1/projects?key=${apiKey}`);
          if (!resp.ok) {
            results[projectId] = [];
            return;
          }
          const json = (await resp.json()) as { authorizedDomains?: string[] };
          results[projectId] = Array.isArray(json.authorizedDomains) ? json.authorizedDomains : [];
        } catch {
          results[projectId] = [];
        }
      })
    );
    return results;
  }

  router.get(
    '/deployment/status',
    requireAdminRole(['admin', 'super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const state = await loadDeploymentState();
        const distHtmlPath = path.resolve(process.cwd(), 'dist', 'index.html');
        const distReady = fs.existsSync(distHtmlPath);
        const authorizedDomainsByProject = await fetchFirebaseAuthorizedDomainsMap();
        const allAuthorized = Array.from(new Set(Object.values(authorizedDomainsByProject).flat()));
        const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
          .split(':')[0]
          .trim()
          .toLowerCase();

        const requiredHosts = Array.from(
          new Set(
            [state.primaryDomain, state.previewDomain, state.sharedDomain, rawHost]
              .map((h) => h.trim().toLowerCase())
              .filter(Boolean)
          )
        );
        const domainChecks = requiredHosts.map((host) => ({
          host,
          authorized: allAuthorized.some(
            (d) => host === d.toLowerCase() || host.endsWith(`.${d.toLowerCase()}`)
          ),
        }));

        res.json({
          ok: true,
          deployment: {
            ...state,
            distReady,
            buildInProgress: activeBuildRunning,
            currentHost: rawHost,
            authorizedDomainsByProject,
            domainChecks,
          },
        });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to inspect deployment status.' });
      }
    }
  );

  router.put(
    '/deployment/domains',
    requireAdminRole(['admin', 'super_admin']),
    async (req: AdminAuthedRequest, res) => {
      if (!isAppAdminRole(req.authUser!.role)) {
        res.status(403).json({ error: 'Only App Admins can update domain configuration.' });
        return;
      }
      const cleanDomain = (v: unknown) =>
        String(v || '')
          .trim()
          .toLowerCase()
          .replace(/^https?:\/\//, '')
          .replace(/\/.*$/, '');

      const cur = await loadDeploymentState();
      const primaryDomain = req.body?.primaryDomain ? cleanDomain(req.body.primaryDomain) : cur.primaryDomain;
      const previewDomain = req.body?.previewDomain ? cleanDomain(req.body.previewDomain) : cur.previewDomain;
      const sharedDomain = req.body?.sharedDomain ? cleanDomain(req.body.sharedDomain) : cur.sharedDomain;
      const customDomains = Array.isArray(req.body?.customDomains)
        ? Array.from(new Set<string>(req.body.customDomains.map(cleanDomain).filter(Boolean)))
        : Array.from(new Set<string>([primaryDomain, ...cur.customDomains].filter(Boolean)));

      if (!primaryDomain) {
        res.status(400).json({ error: 'Primary website domain is required.' });
        return;
      }

      const next: DeploymentStateRecord = {
        ...cur,
        primaryDomain,
        previewDomain,
        sharedDomain,
        customDomains,
      };
      await saveDeploymentState(next, req.authUser!.uid);
      await db.insert(auditLogs).values({
        actorUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
        action: 'update_deployment_domains',
        targetType: 'deployment',
        targetId: 'global',
        details: { primaryDomain, previewDomain, sharedDomain, customDomains },
      });
      res.json({ ok: true, deployment: next });
    }
  );

  router.post(
    '/deployment/build',
    requireAdminRole(['admin', 'super_admin']),
    async (req: AdminAuthedRequest, res) => {
      if (activeBuildRunning) {
        res.status(409).json({ error: 'A production build is already in progress.' });
        return;
      }
      activeBuildRunning = true;
      const startedAt = Date.now();
      const cur = await loadDeploymentState();
      await saveDeploymentState(
        {
          ...cur,
          publishStatus: 'building',
          lastBuildStatus: 'running',
          lastBuildError: null,
        },
        req.authUser!.uid
      );

      try {
        const result = await new Promise<{ code: number; output: string }>((resolve) => {
          const child = spawn('npm', ['run', 'build'], {
            cwd: process.cwd(),
            shell: false,
            env: { ...process.env, FORCE_COLOR: '0' },
          });
          let out = '';
          const append = (chunk: Buffer) => {
            out += chunk.toString('utf8');
            if (out.length > 24_000) {
              out = out.slice(-24_000);
            }
          };
          child.stdout?.on('data', append);
          child.stderr?.on('data', append);
          child.on('error', (err) => {
            resolve({ code: 1, output: `${out}\n${err.message}`.trim() });
          });
          child.on('close', (code) => {
            resolve({ code: code ?? 1, output: out.trim() });
          });
        });

        const durationMs = Date.now() - startedAt;
        const distReady = fs.existsSync(path.resolve(process.cwd(), 'dist', 'index.html'));
        const success = result.code === 0 && distReady;
        const next: DeploymentStateRecord = {
          ...cur,
          publishStatus: success ? (cur.publishedVersion > 0 ? 'live' : 'ready') : 'failed',
          lastBuildStatus: success ? 'success' : 'failed',
          lastBuildAt: new Date().toISOString(),
          lastBuildDurationMs: durationMs,
          lastBuildLogs: result.output || (success ? 'Vite production build completed.' : 'Build failed with no output.'),
          lastBuildError: success ? null : `Production build exited with code ${result.code}`,
        };
        await saveDeploymentState(next, req.authUser!.uid);
        await db.insert(auditLogs).values({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          action: success ? 'production_build_success' : 'production_build_failed',
          targetType: 'deployment',
          targetId: 'global',
          details: { durationMs, code: result.code, distReady },
        });
        res.status(success ? 200 : 500).json({
          ok: success,
          deployment: { ...next, distReady, buildInProgress: false },
          error: success ? undefined : next.lastBuildError,
        });
      } finally {
        activeBuildRunning = false;
      }
    }
  );

  router.post(
    '/deployment/publish',
    requireAdminRole(['admin', 'super_admin']),
    async (req: AdminAuthedRequest, res) => {
      if (activeBuildRunning) {
        res.status(409).json({ error: 'Wait for the active production build to finish before publishing.' });
        return;
      }
      const distReady = fs.existsSync(path.resolve(process.cwd(), 'dist', 'index.html'));
      if (!distReady) {
        res.status(400).json({
          error: 'No production bundle found in dist/. Run Production Build first before publishing.',
        });
        return;
      }
      const cur = await loadDeploymentState();
      const next: DeploymentStateRecord = {
        ...cur,
        publishStatus: 'live',
        lastBuildStatus: cur.lastBuildStatus === 'idle' ? 'success' : cur.lastBuildStatus,
        publishedVersion: cur.publishedVersion + 1,
        publishedAt: new Date().toISOString(),
        publishedBy: `${req.authUser!.name} (${req.authUser!.publicId})`,
      };
      await saveDeploymentState(next, req.authUser!.uid);
      await db.insert(auditLogs).values({
        actorUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
        action: 'publish_production_release',
        targetType: 'deployment',
        targetId: `v${next.publishedVersion}`,
        details: {
          publishedVersion: next.publishedVersion,
          primaryDomain: next.primaryDomain,
          customDomains: next.customDomains,
        },
      });
      res.json({
        ok: true,
        deployment: { ...next, distReady: true, buildInProgress: false },
      });
    }
  );

  // =========================================================================
  // TRACK B: PROFILE VIDEO ANIMATIONS, EMOTES/STICKERS, GIFT HISTORY, GUARDS & LIVE ROOM MODERATION
  // =========================================================================
  router.get('/profile-animations', async (_req, res) => {
    const animations = await listProfileAnimations(true);
    res.json({ ok: true, animations });
  });

  router.post(
    '/profile-animations',
    requireAdminRole(['admin', 'super_admin', 'content_gift_admin'], 'gifts:manage'),
    async (req: AdminAuthedRequest, res) => {
      try {
        const saved = await upsertProfileAnimation({
          id: typeof req.body?.id === 'string' ? req.body.id : undefined,
          name: String(req.body?.name || ''),
          videoUrl: String(req.body?.videoUrl || ''),
          thumbnailUrl: typeof req.body?.thumbnailUrl === 'string' ? req.body.thumbnailUrl : null,
          linkedGiftId: typeof req.body?.linkedGiftId === 'string' && req.body.linkedGiftId.trim() ? req.body.linkedGiftId.trim() : null,
          durationDays: req.body?.durationDays !== undefined && req.body?.durationDays !== '' && req.body?.durationDays !== null ? Number(req.body.durationDays) : null,
          category: typeof req.body?.category === 'string' ? req.body.category : 'premium',
          active: req.body?.active !== false,
          actorUid: req.authUser!.uid,
        });
        options.getRealtimeHub?.()?.broadcastAll({ type: 'catalog:updated', kind: 'profileAnimations' });
        res.json({ ok: true, animation: saved });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save profile animation.' });
      }
    }
  );

  router.delete(
    '/profile-animations/:id',
    requireAdminRole(['admin', 'super_admin', 'content_gift_admin'], 'gifts:manage'),
    async (req, res) => {
      await deleteProfileAnimation(String(req.params.id || '').trim());
      options.getRealtimeHub?.()?.broadcastAll({ type: 'catalog:updated', kind: 'profileAnimations' });
      res.json({ ok: true });
    }
  );

  router.post(
    '/profile-animations/:id/unlock',
    requireAdminRole(['admin', 'super_admin'], 'users:manage'),
    async (req: AdminAuthedRequest, res) => {
      try {
        const targetUid = String(req.body?.targetUid || '').trim();
        if (!targetUid) {
          res.status(400).json({ error: 'targetUid is required.' });
          return;
        }
        const durationDays =
          req.body?.durationDays !== undefined && req.body?.durationDays !== '' && req.body?.durationDays !== null
            ? Number(req.body.durationDays)
            : undefined;
        const result = await unlockProfileAnimationForUser({
          targetIdentifier: targetUid,
          animationId: String(req.params.id || '').trim(),
          durationDays,
        });
        const updated = await getFullUserView(result.targetUid, { bypassCache: true });
        if (updated) {
          options.getRealtimeHub?.()?.sendToUser(result.targetUid, {
            type: 'user:refresh',
            user: sanitizeUserForClient(updated),
          });
        }
        res.json({ ok: true, ...result });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to unlock profile animation.' });
      }
    }
  );

  router.get('/emotes', async (_req, res) => {
    const items = await listEmotesCatalog(undefined, true);
    res.json({ ok: true, items });
  });

  router.post(
    '/emotes',
    requireAdminRole(['admin', 'super_admin', 'content_gift_admin'], 'gifts:manage'),
    async (req: AdminAuthedRequest, res) => {
      try {
        const saved = await upsertEmoteCatalogItem({
          id: typeof req.body?.id === 'string' ? req.body.id : undefined,
          kind: req.body?.kind === 'sticker' ? 'sticker' : 'emote',
          name: String(req.body?.name || ''),
          imageUrl: String(req.body?.imageUrl || ''),
          motion: typeof req.body?.motion === 'string' ? req.body.motion : 'bounce',
          emoteNumber: req.body?.emoteNumber ? Number(req.body.emoteNumber) : null,
          sortOrder: req.body?.sortOrder !== undefined ? Number(req.body.sortOrder) : 100,
          active: req.body?.active !== false,
          actorUid: req.authUser!.uid,
        });
        options.getRealtimeHub?.()?.broadcastAll({ type: 'catalog:updated', kind: 'emotes' });
        res.json({ ok: true, item: saved });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save emote/sticker.' });
      }
    }
  );

  router.delete(
    '/emotes/:id',
    requireAdminRole(['admin', 'super_admin', 'content_gift_admin'], 'gifts:manage'),
    async (req, res) => {
      await deleteEmoteCatalogItem(String(req.params.id || '').trim());
      options.getRealtimeHub?.()?.broadcastAll({ type: 'catalog:updated', kind: 'emotes' });
      res.json({ ok: true });
    }
  );

  router.get('/gifts/history', async (req, res) => {
    const limit = Math.min(250, Math.max(10, Math.floor(Number(req.query.limit || 100))));
    const items = await adminListGiftHistory(limit);
    res.json({ ok: true, items });
  });

  router.get('/users/:uid/guards', async (req, res) => {
    const data = await getUserGuardRanking(String(req.params.uid || '').trim(), 50);
    res.json({ ok: true, ...data });
  });

  router.post(
    '/rooms/:roomId/kick-seat',
    requireAdminRole(['moderator', 'admin', 'super_admin'], 'rooms:moderate'),
    async (req: AdminAuthedRequest, res) => {
      try {
        const roomId = String(req.params.roomId || '').trim();
        const targetIdentifier = String(req.body?.targetUid || '').trim();
        const action = String(req.body?.action || 'vacate_seat').trim(); // 'vacate_seat' | 'mute' | 'unmute' | 'kick_room'
        const resolved = await resolveUserByUidOrPublicId(targetIdentifier);
        if (!resolved) {
          res.status(404).json({ error: 'Target user not found.' });
          return;
        }
        const hub = options.getRealtimeHub?.();
        if (!hub) {
          res.status(503).json({ error: 'Realtime hub unavailable.' });
          return;
        }
        if (action === 'kick_room') {
          await hub.forceUserLeaveRoom(roomId, resolved.uid, { intentional: true });
        } else if (action === 'mute') {
          await hub.enforceRealtimeBan(resolved.uid, 'mic', 'Muted by Admin moderation');
        } else {
          await hub.enforceRealtimeBan(resolved.uid, 'seat', 'Seat cleared by Admin moderation');
        }
        res.json({ ok: true });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Room seat moderation failed.' });
      }
    }
  );

  // =========================================================================
  // ADMIN-ONLY ONE-TIME MAINTENANCE (PREVIEW -> BACKUP -> TYPED CONFIRM)
  // =========================================================================
  router.get(
    '/maintenance/charm-reset/preview',
    requireAdminRole(['admin', 'super_admin']),
    async (_req, res) => {
      try {
        const preview = await previewAllUsersCharmReset();
        res.json({ ok: true, ...preview });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to preview charm reset.' });
      }
    }
  );

  router.post(
    '/maintenance/charm-reset/execute',
    requireAdminRole(['admin', 'super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const phrase = String(req.body?.confirmationText || '').trim();
        if (phrase !== 'RESET ALL CHARM') {
          res.status(400).json({ error: 'Type RESET ALL CHARM exactly to confirm this action.' });
          return;
        }
        const result = await executeAllUsersCharmResetAtomic(req.authUser!.uid, req.authUser!.role);
        options.getRealtimeHub?.()?.broadcastAll({
          type: 'charm:reset-all',
          executedAt: new Date().toISOString(),
        });
        res.json({ ok: true, ...result });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Charm reset failed.' });
      }
    }
  );

  router.get(
    '/maintenance/non-official-rooms/preview',
    requireAdminRole(['admin', 'super_admin']),
    async (_req, res) => {
      try {
        const preview = await previewNonOfficialRoomsCleanup();
        res.json({ ok: true, ...preview });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to preview non-official rooms cleanup.' });
      }
    }
  );

  router.post(
    '/maintenance/non-official-rooms/execute',
    requireAdminRole(['admin', 'super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const phrase = String(req.body?.confirmationText || '').trim();
        if (phrase !== 'DELETE NON-OFFICIAL ROOMS') {
          res.status(400).json({ error: 'Type DELETE NON-OFFICIAL ROOMS exactly to confirm this action.' });
          return;
        }
        const result = await executeNonOfficialRoomsCleanupAtomic(req.authUser!.uid, req.authUser!.role);
        if (result.deletedRoomIds.length > 0) {
          await options.getRealtimeHub?.()?.forceCloseNonOfficialRooms(result.deletedRoomIds);
        } else {
          options.getRealtimeHub?.()?.broadcastAll({ type: 'room:list-updated' });
        }
        res.json({ ok: true, ...result });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Room cleanup failed.' });
      }
    }
  );

  // =========================================================================
  // GLOBAL THEME, HOME PROMO BANNERS, GRAND OFFERS & UNLIMITED OFFICIAL ROOMS
  // =========================================================================
  router.get('/theme', requireAdminRole(['super_admin']), async (_req, res) => {
    const theme = await getAppThemeConfig(true);
    res.json({ ok: true, theme });
  });

  router.put('/theme', requireAdminRole(['super_admin']), async (req: AdminAuthedRequest, res) => {
    try {
      const theme = await updateAppThemeConfig(req.authUser!.uid, req.authUser!.role, {
        light: req.body?.light,
        dark: req.body?.dark,
        publish: req.body?.publish === true,
      });
      if (req.body?.publish === true) {
        options.invalidateCatalogCache?.();
        options.getRealtimeHub?.()?.broadcastAll({ type: 'theme:updated', theme });
      }
      res.json({ ok: true, theme });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save theme.' });
    }
  });

  router.post('/theme/publish', requireAdminRole(['super_admin']), async (req: AdminAuthedRequest, res) => {
    try {
      const theme = await publishAppThemeConfig(req.authUser!.uid, req.authUser!.role);
      options.invalidateCatalogCache?.();
      options.getRealtimeHub?.()?.broadcastAll({ type: 'theme:updated', theme });
      res.json({ ok: true, theme });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to publish theme.' });
    }
  });

  router.post('/theme/restore', requireAdminRole(['super_admin']), async (req: AdminAuthedRequest, res) => {
    try {
      const theme = await restoreDefaultAppThemeConfig(req.authUser!.uid, req.authUser!.role);
      options.invalidateCatalogCache?.();
      options.getRealtimeHub?.()?.broadcastAll({ type: 'theme:updated', theme });
      res.json({ ok: true, theme });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to restore default theme.' });
    }
  });

  router.get(
    '/banners',
    requireAdminRole(['super_admin', 'admin', 'content_gift_admin']),
    async (_req, res) => {
      const slides = await getHomeBannersConfig(true);
      res.json({ ok: true, slides });
    }
  );

  router.put(
    '/banners',
    requireAdminRole(['super_admin', 'admin', 'content_gift_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const slides = await updateHomeBannersConfig(
          req.authUser!.uid,
          req.authUser!.role,
          Array.isArray(req.body?.slides) ? req.body.slides : []
        );
        options.invalidateCatalogCache?.();
        const published = await getHomeBannersConfig(false);
        options.getRealtimeHub?.()?.broadcastAll({ type: 'banners:updated', slides: published });
        res.json({ ok: true, slides });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update banners.' });
      }
    }
  );

  router.get('/grand-offers', requireAdminRole(['super_admin']), async (_req, res) => {
    const offers = await listGrandOffers(undefined, false);
    res.json({ ok: true, offers });
  });

  router.post('/grand-offers', requireAdminRole(['super_admin']), async (req: AdminAuthedRequest, res) => {
    try {
      const saved = await upsertGrandOffer({
        actorUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
        offer: (req.body ?? {}) as Record<string, unknown>,
      });
      options.invalidateCatalogCache?.();
      const offers = await listGrandOffers(undefined, true);
      options.getRealtimeHub?.()?.broadcastAll({ type: 'grand-offers:updated', offers });
      res.json({ ok: true, offer: saved });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save Grand Offer.' });
    }
  });

  router.delete('/grand-offers/:id', requireAdminRole(['super_admin']), async (req: AdminAuthedRequest, res) => {
    try {
      await deleteGrandOffer(req.authUser!.uid, req.authUser!.role, String(req.params.id || '').trim());
      options.invalidateCatalogCache?.();
      const offers = await listGrandOffers(undefined, true);
      options.getRealtimeHub?.()?.broadcastAll({ type: 'grand-offers:updated', offers });
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete Grand Offer.' });
    }
  });

  router.post('/official-rooms', requireAdminRole(['super_admin']), async (req: AdminAuthedRequest, res) => {
    try {
      const created = await createOfficialVoiceRoomAdmin({
        actorUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
        title: String(req.body?.title || ''),
        topic: typeof req.body?.topic === 'string' ? req.body.topic : undefined,
        dpUrl: typeof req.body?.dpUrl === 'string' ? req.body.dpUrl : null,
        bgThemeId: typeof req.body?.bgThemeId === 'string' ? req.body.bgThemeId : undefined,
        bgUrl: typeof req.body?.bgUrl === 'string' ? req.body.bgUrl : null,
        seatCapacity: req.body?.seatCapacity !== undefined ? Number(req.body.seatCapacity) : 15,
        ownerIdentifier: typeof req.body?.ownerUid === 'string' ? req.body.ownerUid : null,
      });
      options.getRealtimeHub?.()?.broadcastAll({ type: 'room:list-updated', addedRoomId: created.id });
      res.json({ ok: true, room: created });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create Official Room.' });
    }
  });

  router.patch('/official-rooms/:roomId', requireAdminRole(['super_admin']), async (req: AdminAuthedRequest, res) => {
    try {
      const updated = await updateOfficialVoiceRoomAdmin({
        actorUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
        roomId: String(req.params.roomId || '').trim(),
        updates: {
          title: typeof req.body?.title === 'string' ? req.body.title : undefined,
          topic: typeof req.body?.topic === 'string' ? req.body.topic : undefined,
          dpUrl: req.body?.dpUrl !== undefined ? (req.body.dpUrl ? String(req.body.dpUrl) : null) : undefined,
          bgThemeId: typeof req.body?.bgThemeId === 'string' ? req.body.bgThemeId : undefined,
          bgUrl: req.body?.bgUrl !== undefined ? (req.body.bgUrl ? String(req.body.bgUrl) : null) : undefined,
          status: req.body?.status === 'active' || req.body?.status === 'closed' ? req.body.status : undefined,
        },
      });
      const hub = options.getRealtimeHub?.();
      hub?.broadcastToRoom(updated.id, { type: 'room:settings-updated', roomId: updated.id, room: updated });
      hub?.broadcastAll({ type: 'room:list-updated', updatedRoomId: updated.id });
      res.json({ ok: true, room: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update Official Room.' });
    }
  });

  // =========================================================================
  // ADMIN MUSIC MANAGEMENT (Upload, Replace, Preview, Enable/Disable, Delete)
  // =========================================================================
  router.get(
    '/music',
    requireAdminRole(['admin', 'super_admin', 'content_gift_admin']),
    async (_req: AdminAuthedRequest, res) => {
      try {
        const tracks = await listAllAdminMusicTracks();
        res.json({ ok: true, tracks });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load music library.' });
      }
    }
  );

  router.post(
    '/music',
    requireAdminRole(['admin', 'super_admin', 'content_gift_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const id = typeof req.body?.id === 'string' && req.body.id.trim() ? req.body.id.trim() : undefined;
        const title = String(req.body?.title || '').trim();
        const artist = String(req.body?.artist || 'OG VELOCITY').trim();
        const audioUrl = String(req.body?.audioUrl || '').trim();
        const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : 'audio/mpeg';
        const fileSizeBytes = Number(req.body?.fileSizeBytes || 0);
        const durationSec = Math.max(0, Math.round(Number(req.body?.durationSec || 0)));
        const enabled = req.body?.enabled !== false;

        if (!title || title.length < 1 || title.length > 120) {
          res.status(400).json({ error: 'Music name must be between 1 and 120 characters.' });
          return;
        }
        const allowedAudioMimes = [
          'audio/mpeg',
          'audio/mp3',
          'audio/wav',
          'audio/x-wav',
          'audio/ogg',
          'audio/webm',
          'audio/mp4',
          'audio/aac',
          'audio/m4a',
          'audio/x-m4a',
          'audio/flac',
        ];
        if (mimeType && !allowedAudioMimes.includes(mimeType)) {
          res.status(400).json({ error: 'Unsupported audio format. Upload MP3, WAV, M4A, AAC, OGG, or WebM audio.' });
          return;
        }
        if (fileSizeBytes > 25 * 1024 * 1024) {
          res.status(400).json({ error: 'Audio file size exceeds the 25 MB limit.' });
          return;
        }
        if (!audioUrl || (!audioUrl.startsWith('/') && !/^https?:\/\//i.test(audioUrl) && !audioUrl.startsWith('data:audio/'))) {
          res.status(400).json({ error: 'A valid uploaded audio file URL is required.' });
          return;
        }

        const saved = await upsertAdminMusicTrack({
          id,
          adminUid: req.authUser!.uid,
          title,
          artist,
          audioUrl,
          durationSec,
          fileSizeBytes,
          mimeType,
          enabled,
        });
        await db.insert(auditLogs).values({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          action: id ? 'update_admin_music' : 'create_admin_music',
          targetType: 'music_track',
          targetId: saved.id,
          details: { title: saved.title, artist: saved.artist, enabled: saved.enabled },
        });
        const tracks = await listAllAdminMusicTracks();
        res.json({ ok: true, track: saved, tracks });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save music track.' });
      }
    }
  );

  router.patch(
    '/music/:id/toggle',
    requireAdminRole(['admin', 'super_admin', 'content_gift_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const id = String(req.params.id || '').trim();
        const enabled = Boolean(req.body?.enabled);
        const updated = await toggleAdminMusicTrack(id, enabled);
        await db.insert(auditLogs).values({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          action: enabled ? 'enable_admin_music' : 'disable_admin_music',
          targetType: 'music_track',
          targetId: id,
        });
        const tracks = await listAllAdminMusicTracks();
        res.json({ ok: true, track: updated, tracks });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to toggle music track.' });
      }
    }
  );

  router.delete(
    '/music/:id',
    requireAdminRole(['admin', 'super_admin', 'content_gift_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const id = String(req.params.id || '').trim();
        await deleteAdminMusicTrack(id);
        await db.insert(auditLogs).values({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          action: 'delete_admin_music',
          targetType: 'music_track',
          targetId: id,
        });
        const tracks = await listAllAdminMusicTracks();
        res.json({ ok: true, tracks });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete music track.' });
      }
    }
  );

  // =========================================================================
  // ADMIN TERMS & CONDITIONS AND GAME RULES MANAGEMENT
  // =========================================================================
  router.get(
    '/rules',
    requireAdminRole(['admin', 'super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const documents = await listLegalDocumentsForUser(req.authUser!.uid, true);
        res.json({ ok: true, documents });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load terms & rules.' });
      }
    }
  );

  router.post(
    '/rules',
    requireAdminRole(['admin', 'super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const rawCategory = String(req.body?.category || 'policy');
        const category = (['policy', 'community', 'game_rule'].includes(rawCategory)
          ? rawCategory
          : 'policy') as 'policy' | 'community' | 'game_rule';
        const saved = await upsertLegalDocumentAdmin({
          slug: typeof req.body?.slug === 'string' && req.body.slug.trim() ? req.body.slug.trim() : undefined,
          category,
          title: String(req.body?.title || ''),
          content: String(req.body?.content || ''),
          sortOrder: req.body?.sortOrder !== undefined ? Number(req.body.sortOrder) : undefined,
          requiresAcknowledgement: Boolean(req.body?.requiresAcknowledgement),
          published: req.body?.published !== false,
          bumpVersion: req.body?.bumpVersion !== false,
          adminUid: req.authUser!.uid,
        });
        await db.insert(auditLogs).values({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          action: 'upsert_legal_document',
          targetType: 'legal_document',
          targetId: saved.slug,
          details: { title: saved.title, version: saved.version, published: saved.published },
        });
        const documents = await listLegalDocumentsForUser(req.authUser!.uid, true);
        res.json({ ok: true, document: saved, documents });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save rule document.' });
      }
    }
  );

  router.delete(
    '/rules/:slug',
    requireAdminRole(['admin', 'super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const slug = String(req.params.slug || '').trim();
        await deleteLegalDocumentAdmin(slug);
        await db.insert(auditLogs).values({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          action: 'delete_legal_document',
          targetType: 'legal_document',
          targetId: slug,
        });
        const documents = await listLegalDocumentsForUser(req.authUser!.uid, true);
        res.json({ ok: true, documents });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete rule document.' });
      }
    }
  );

  // =========================================================================
  // SUPER ADMIN MASTER UPDATE: TITLES, GIFT SERVER & OG PACKET MANAGEMENT
  // =========================================================================
  router.get(
    '/titles',
    requireAdminRole(['super_admin']),
    async (_req, res) => {
      try {
        const titles = await listCustomTitlesCatalog({ includeDisabled: true });
        res.json({ ok: true, titles });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load titles catalog.' });
      }
    }
  );

  router.post(
    '/titles',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const created = await createCustomTitleCatalogItem({
          name: String(req.body?.name || ''),
          imageUrl: String(req.body?.imageUrl || ''),
          enabled: req.body?.enabled !== false,
          actorUid: req.authUser!.uid,
        });
        const titles = await listCustomTitlesCatalog({ includeDisabled: true });
        options.getRealtimeHub?.()?.broadcastAll({ type: 'titles:updated', titles });
        res.json({ ok: true, title: created, titles });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create title.' });
      }
    }
  );

  router.put(
    '/titles/:titleId',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const updated = await updateCustomTitleCatalogItem({
          id: String(req.params.titleId || '').trim(),
          name: typeof req.body?.name === 'string' ? req.body.name : undefined,
          imageUrl: typeof req.body?.imageUrl === 'string' ? req.body.imageUrl : undefined,
          enabled: typeof req.body?.enabled === 'boolean' ? req.body.enabled : undefined,
          sortOrder: typeof req.body?.sortOrder === 'number' ? req.body.sortOrder : undefined,
        });
        const titles = await listCustomTitlesCatalog({ includeDisabled: true });
        options.getRealtimeHub?.()?.broadcastAll({ type: 'titles:updated', titles });
        res.json({ ok: true, title: updated, titles });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update title.' });
      }
    }
  );

  router.delete(
    '/titles/:titleId',
    requireAdminRole(['super_admin']),
    async (req, res) => {
      try {
        await deleteCustomTitleCatalogItem(String(req.params.titleId || '').trim());
        const titles = await listCustomTitlesCatalog({ includeDisabled: true });
        options.getRealtimeHub?.()?.broadcastAll({ type: 'titles:updated', titles });
        res.json({ ok: true, titles });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete title.' });
      }
    }
  );

  router.post(
    '/titles/assign',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const targetIdentifiers = Array.isArray(req.body?.targetIdentifiers)
          ? req.body.targetIdentifiers.map(String)
          : req.body?.targetIdentifier
            ? [String(req.body.targetIdentifier)]
            : [];
        const titleIds = Array.isArray(req.body?.titleIds)
          ? req.body.titleIds.map(String)
          : req.body?.titleId
            ? [String(req.body.titleId)]
            : [];
        const resAssign = await assignCustomTitlesBulk({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          targetIdentifiers,
          titleIds,
          duration: typeof req.body?.duration === 'string' ? req.body.duration : 'permanent',
          expiresAt: typeof req.body?.expiresAt === 'string' ? req.body.expiresAt : null,
          replaceExisting: Boolean(req.body?.replaceExisting),
          note: typeof req.body?.note === 'string' ? req.body.note : undefined,
        });
        const hub = options.getRealtimeHub?.();
        for (const u of resAssign.updatedUsers) {
          const full = await getFullUserView(u.uid, { bypassCache: true }).catch(() => null);
          if (full) {
            hub?.sendToUser(u.uid, { type: 'user:refresh', user: sanitizeUserForClient(full) });
          }
          hub?.broadcastAll({
            type: 'profile:title_updated',
            targetPublicId: u.publicId,
            customTitle: u.customTitles[0] ?? null,
            customTitles: u.customTitles,
          });
        }
        const history = await listTitleAssignmentHistory({ limit: 80 });
        res.json({ ok: true, ...resAssign, history });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to assign titles.' });
      }
    }
  );

  router.delete(
    '/users/:uid/titles/:titleId?',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const resRm = await removeCustomTitleFromUser({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          targetIdentifier: String(req.params.uid || '').trim(),
          titleId: req.params.titleId ? String(req.params.titleId).trim() : null,
          note: typeof req.body?.note === 'string' ? req.body.note : undefined,
        });
        const full = await getFullUserView(resRm.targetUid, { bypassCache: true }).catch(() => null);
        const hub = options.getRealtimeHub?.();
        if (full) {
          hub?.sendToUser(resRm.targetUid, { type: 'user:refresh', user: sanitizeUserForClient(full) });
        }
        hub?.broadcastAll({
          type: 'profile:title_updated',
          targetPublicId: resRm.targetPublicId,
          customTitle: resRm.customTitles[0] ?? null,
          customTitles: resRm.customTitles,
        });
        res.json({ ok: true, ...resRm, user: full ? sanitizeUserForClient(full) : null });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to remove user title.' });
      }
    }
  );

  router.get(
    '/titles/history',
    requireAdminRole(['super_admin']),
    async (req, res) => {
      try {
        const target = typeof req.query.target === 'string' ? req.query.target : undefined;
        const history = await listTitleAssignmentHistory({ targetIdentifier: target, limit: 120 });
        res.json({ ok: true, history });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load title assignment history.' });
      }
    }
  );

  // Gift Server Management (Super Admin)
  router.get(
    '/gift-server/config',
    requireAdminRole(['super_admin']),
    async (_req, res) => {
      try {
        const [config, history] = await Promise.all([
          getGiftServerConfig(),
          listGiftServerHistory(80),
        ]);
        res.json({ ok: true, config, history });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load Gift Server config.' });
      }
    }
  );

  router.put(
    '/gift-server/config',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const config = await updateGiftServerConfig(req.body || {}, req.authUser!.uid);
        options.getRealtimeHub?.()?.broadcastAll({ type: 'gift_server:updated', config });
        res.json({ ok: true, config });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update Gift Server config.' });
      }
    }
  );

  router.patch(
    '/gift-server/gifts/:giftId',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const giftId = String(req.params.giftId || '').trim();
        const enabled = req.body?.enabled !== false;
        const config = await toggleGiftServerNotifyForGift(giftId, enabled, req.authUser!.uid);
        options.getRealtimeHub?.()?.broadcastAll({ type: 'gift_server:updated', config });
        res.json({ ok: true, config });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update gift notification toggle.' });
      }
    }
  );

  router.get(
    '/gift-server/history',
    requireAdminRole(['super_admin']),
    async (_req, res) => {
      try {
        const history = await listGiftServerHistory(100);
        res.json({ ok: true, history });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load Gift Server history.' });
      }
    }
  );

  // OG Packet Management (Super Admin)
  router.get(
    '/og-packet/config',
    requireAdminRole(['super_admin']),
    async (_req, res) => {
      try {
        const [config, packages, logs] = await Promise.all([
          getOgPacketConfig(),
          listOgPacketPackages({ includeInactive: true }),
          listAdminOgPacketLogs({ limit: 120 }),
        ]);
        res.json({ ok: true, config, packages, logs });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load OG Packet management.' });
      }
    }
  );

  router.put(
    '/og-packet/config',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const config = await updateOgPacketConfig(req.body || {}, req.authUser!.uid);
        options.getRealtimeHub?.()?.broadcastAll({ type: 'og_packet:config_updated', config });
        res.json({ ok: true, config });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update OG Packet config.' });
      }
    }
  );

  router.get(
    '/og-packet/packages',
    requireAdminRole(['super_admin']),
    async (_req, res) => {
      try {
        const packages = await listOgPacketPackages({ includeInactive: true });
        res.json({ ok: true, packages });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load OG Packet packages.' });
      }
    }
  );

  router.post(
    '/og-packet/packages',
    requireAdminRole(['super_admin']),
    async (req, res) => {
      try {
        const saved = await upsertOgPacketPackage({
          id: typeof req.body?.id === 'string' ? req.body.id : undefined,
          label: String(req.body?.label || ''),
          coinsAmount: Number(req.body?.coinsAmount || 0),
          priceInr: Number(req.body?.priceInr || 0),
          coverImageUrl: typeof req.body?.coverImageUrl === 'string' ? req.body.coverImageUrl : null,
          active: req.body?.active !== false,
          sortOrder: typeof req.body?.sortOrder === 'number' ? req.body.sortOrder : undefined,
        });
        const packages = await listOgPacketPackages({ includeInactive: true });
        options.getRealtimeHub?.()?.broadcastAll({ type: 'og_packet:packages_updated', packages });
        res.json({ ok: true, package: saved, packages });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save OG Packet package.' });
      }
    }
  );

  router.delete(
    '/og-packet/packages/:packageId',
    requireAdminRole(['super_admin']),
    async (req, res) => {
      try {
        await deleteOgPacketPackage(String(req.params.packageId || '').trim());
        const packages = await listOgPacketPackages({ includeInactive: true });
        options.getRealtimeHub?.()?.broadcastAll({ type: 'og_packet:packages_updated', packages });
        res.json({ ok: true, packages });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete OG Packet package.' });
      }
    }
  );

  router.get(
    '/og-packet/logs',
    requireAdminRole(['super_admin']),
    async (req, res) => {
      try {
        const suspiciousOnly = req.query.suspicious === 'true';
        const logs = await listAdminOgPacketLogs({ suspiciousOnly, limit: 150 });
        res.json({ ok: true, logs });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load OG Packet logs.' });
      }
    }
  );

  router.post(
    '/og-packet/grant',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const result = await adminGrantOgPacketToUser({
          targetIdentifier: String(req.body?.targetIdentifier || ''),
          packageId: String(req.body?.packageId || ''),
          quantity: Number(req.body?.quantity || 1),
          note: typeof req.body?.note === 'string' ? req.body.note : undefined,
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
        });
        options.getRealtimeHub?.()?.sendToUser(result.targetUid, {
          type: 'og_packet:bag_updated',
          bag: result.bag,
        });
        options.getRealtimeHub?.()?.sendToUser(result.targetUid, { type: 'notifications:updated' });
        res.json({ ok: true, ...result });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to grant OG Packet.' });
      }
    }
  );

  // =========================================================================
  // MASTER UPGRADE SUPER ADMIN CONTROLS (ROOM LEVELS 1-30, LEVEL-UP ANIM,
  // ANIMATED SEATS, RESERVED ROOM IDS, VIP FEATURE UNLOCKS, VIP 7-18 NOTIFY, LOGS)
  // =========================================================================

  router.get(
    '/room-levels',
    requireAdminRole(['admin', 'super_admin', 'support_staff']),
    async (_req, res) => {
      try {
        const [levels, levelUpAnim] = await Promise.all([listRoomLevelConfigs(), getRoomLevelUpAnimConfig()]);
        res.json({ ok: true, levels, levelUpAnim });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load room levels.' });
      }
    }
  );

  router.put(
    '/room-levels/:level',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const saved = await upsertRoomLevelConfig({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          level: Number(req.params.level),
          requiredExp: req.body?.requiredExp !== undefined ? Number(req.body.requiredExp) : undefined,
          seats: req.body?.seats !== undefined ? Number(req.body.seats) : undefined,
          adminSlots: req.body?.adminSlots !== undefined ? Number(req.body.adminSlots) : undefined,
          bgCount: req.body?.bgCount !== undefined ? Number(req.body.bgCount) : undefined,
          coOwnerSlots: req.body?.coOwnerSlots !== undefined ? Number(req.body.coOwnerSlots) : undefined,
          tier: req.body?.tier !== undefined ? Number(req.body.tier) : undefined,
          specialUnlock: req.body?.specialUnlock !== undefined ? req.body.specialUnlock : undefined,
          levelUpAnimationUrl: req.body?.levelUpAnimationUrl !== undefined ? req.body.levelUpAnimationUrl : undefined,
        });
        options.invalidateCatalogCache?.();
        options.getRealtimeHub?.()?.broadcastAll({ type: 'catalog:updated', kind: 'room_levels' });
        res.json({ ok: true, config: saved });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update room level.' });
      }
    }
  );

  router.get(
    '/room-level-up-animation',
    requireAdminRole(['admin', 'super_admin']),
    async (_req, res) => {
      try {
        const config = await getRoomLevelUpAnimConfig();
        res.json({ ok: true, config });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load level-up animation.' });
      }
    }
  );

  router.put(
    '/room-level-up-animation',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const config = await saveRoomLevelUpAnimConfig({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          enabled: typeof req.body?.enabled === 'boolean' ? req.body.enabled : undefined,
          durationMs: req.body?.durationMs !== undefined ? Number(req.body.durationMs) : undefined,
          animationUrl: req.body?.animationUrl !== undefined ? req.body.animationUrl : undefined,
        });
        options.invalidateCatalogCache?.();
        res.json({ ok: true, config });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save level-up animation.' });
      }
    }
  );

  router.get(
    '/animated-seats',
    requireAdminRole(['admin', 'super_admin']),
    async (_req, res) => {
      try {
        const styles = await listAnimatedSeatStyles(true);
        res.json({ ok: true, styles });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load animated seats.' });
      }
    }
  );

  router.post(
    '/animated-seats',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const saved = await upsertAnimatedSeatStyle({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          id: typeof req.body?.id === 'string' ? req.body.id : undefined,
          name: String(req.body?.name || ''),
          minRoomLevel: req.body?.minRoomLevel !== undefined ? Number(req.body.minRoomLevel) : 20,
          assetUrl: req.body?.assetUrl !== undefined ? req.body.assetUrl : undefined,
          ringColor: typeof req.body?.ringColor === 'string' ? req.body.ringColor : '#FBBF24',
          glowStyle: typeof req.body?.glowStyle === 'string' ? req.body.glowStyle : 'gold-aura',
          enabled: req.body?.enabled !== false,
          sortOrder: req.body?.sortOrder !== undefined ? Number(req.body.sortOrder) : 100,
        });
        options.invalidateCatalogCache?.();
        options.getRealtimeHub?.()?.broadcastAll({ type: 'catalog:updated', kind: 'animated_seats' });
        res.json({ ok: true, style: saved });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save animated seat style.' });
      }
    }
  );

  router.delete(
    '/animated-seats/:id',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const result = await deleteAnimatedSeatStyle({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          id: String(req.params.id || ''),
        });
        options.invalidateCatalogCache?.();
        options.getRealtimeHub?.()?.broadcastAll({ type: 'catalog:updated', kind: 'animated_seats' });
        res.json({ ok: true, ...result });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete animated seat.' });
      }
    }
  );

  router.get(
    '/custom-room-ids/reserved',
    requireAdminRole(['admin', 'super_admin']),
    async (_req, res) => {
      try {
        const items = await listReservedCustomRoomIds();
        res.json({ ok: true, items });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load reserved room IDs.' });
      }
    }
  );

  router.post(
    '/custom-room-ids/reserved',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const items = await addReservedCustomRoomId({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          roomCode: String(req.body?.roomCode || ''),
          reason: typeof req.body?.reason === 'string' ? req.body.reason : undefined,
        });
        res.json({ ok: true, items });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to reserve Room ID.' });
      }
    }
  );

  router.delete(
    '/custom-room-ids/reserved/:code',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const items = await deleteReservedCustomRoomId({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          roomCode: String(req.params.code || ''),
        });
        res.json({ ok: true, items });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to remove reserved Room ID.' });
      }
    }
  );

  router.post(
    '/custom-room-ids/:roomId/reset',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const newCode = String(req.body?.roomCode || crypto.randomInt(100_000, 1_000_000));
        const updated = await setCustomRoomIdAtomic({
          roomId: String(req.params.roomId || ''),
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          customRoomCode: newCode,
        });
        options.getRealtimeHub?.()?.broadcastAll({ type: 'room:list-updated', updatedRoomId: updated.id });
        res.json({ ok: true, roomId: updated.id, roomCode: updated.roomCode });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to reset room ID.' });
      }
    }
  );

  router.get(
    '/vip/feature-unlocks',
    requireAdminRole(['admin', 'super_admin']),
    async (_req, res) => {
      try {
        const rules = await getVipFeatureUnlocksConfig();
        res.json({ ok: true, rules });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load VIP feature unlocks.' });
      }
    }
  );

  router.put(
    '/vip/feature-unlocks',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const rules = await saveVipFeatureUnlocksConfig({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          rules: Array.isArray(req.body?.rules) ? req.body.rules : [],
        });
        options.invalidateCatalogCache?.();
        options.getRealtimeHub?.()?.broadcastAll({ type: 'catalog:updated', kind: 'vip_features' });
        res.json({ ok: true, rules });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save VIP feature unlocks.' });
      }
    }
  );

  router.get(
    '/vip/server-notification-config',
    requireAdminRole(['admin', 'super_admin']),
    async (_req, res) => {
      try {
        const config = await getVipServerNotificationConfig();
        res.json({ ok: true, config });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load VIP notification config.' });
      }
    }
  );

  router.put(
    '/vip/server-notification-config',
    requireAdminRole(['super_admin']),
    async (req: AdminAuthedRequest, res) => {
      try {
        const config = await saveVipServerNotificationConfig({
          actorUid: req.authUser!.uid,
          actorRole: req.authUser!.role,
          enabled: typeof req.body?.enabled === 'boolean' ? req.body.enabled : undefined,
          minVipLevel: req.body?.minVipLevel !== undefined ? Number(req.body.minVipLevel) : undefined,
          maxVipLevel: req.body?.maxVipLevel !== undefined ? Number(req.body.maxVipLevel) : undefined,
          durationMs: req.body?.durationMs !== undefined ? Number(req.body.durationMs) : undefined,
          animationAssetUrl: req.body?.animationAssetUrl !== undefined ? req.body.animationAssetUrl : undefined,
        });
        options.invalidateCatalogCache?.();
        res.json({ ok: true, config });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save VIP notification config.' });
      }
    }
  );

  router.get(
    '/master-logs',
    requireAdminRole(['admin', 'super_admin']),
    async (req, res) => {
      try {
        const limit = Number(req.query.limit || 80);
        const data = await listMasterTransactionAndRewardLogs(limit);
        res.json({ ok: true, ...data });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load master logs.' });
      }
    }
  );

  return router;
}



