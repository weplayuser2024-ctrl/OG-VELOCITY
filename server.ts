import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express, { type NextFunction, type Request, type Response } from 'express';
import QRCode from 'qrcode';
import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';
import { and, desc, eq, ilike, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import appletFirebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import { db, getDbPoolHealth, isTransientPgConnectionError, pool } from './src/db/index.ts';
import {
  canUserAccessWedding,
  confirmWeddingRingExchange,
  createWeddingBooking,
  endWeddingBooking,
  ensureWeddingTableReady,
  getWeddingBookingForUser,
  getWeddingBookingRawByRoomId,
  inviteWeddingGuest,
  isWeddingPartner,
  listWeddingsForUser,
  postWeddingChatMessage,
  sendWeddingGift,
  tickWeddingLifecycle,
  updateWeddingSeat,
} from './server/weddingService.ts';
import {
  claimRelationshipChestAtomic,
  claimRoomChestAtomic,
  ensureChestsAndRelationshipTables,
  getRelationshipAdvancementState,
  getRelationshipChestConfig,
  getRoomChestClaimHistory,
  getRoomChestConfig,
  getUserRoomChestStatus,
  heartbeatUserRoomChest,
  recordRelationshipAdvancementGiftCharm,
  saveRelationshipChestConfig,
  saveRoomChestConfig,
  setRoomRelationshipSeatUid,
} from './server/chestsAndRelationships.ts';
import {
  addCpMomentComment,
  cancelCpProposalAtomic,
  celebrateCpAnniversaryAtomic,
  createCpMoment,
  deleteCpMoment,
  ensureCpCoupleTables,
  equipCpTitle,
  getCpDashboardSnapshot,
  getCpGiftsForUser,
  getCpHistory,
  getCpLeaderboard,
  getCpMomentComments,
  getCpMoments,
  getCpTitles,
  getCpVoiceRoomInfo,
  getDiscoverCpMoments,
  incrementCpMomentShare,
  logCpGiftIfPartners,
  logCpHistoryEvent,
  toggleCpMomentLike,
  validateSafeMediaUrl,
} from './server/cpCoupleService.ts';
import {
  addCpSoulRealmExpAtomic,
  adminInterveneCpRelationship,
  awardSoulRealmExpForCoupleActivity,
  awardSoulRealmExpForCoupleGift,
  claimSoulRealmRewardAtomic,
  completePlayTogetherActivityAtomic,
  createCpProposalWithChatAtomic,
  feedSoulRealmPetAtomic,
  getAdminCpOverview,
  getCpFriendPreview,
  getCpProposalDetailForUser,
  getCpSoulRealmArenaState,
  getCpSoulRealmState,
  getSoulResonanceRadar,
  listAdminCpAuditLogs,
  listAdminCpProposals,
  listAdminCpRelationships,
  listAdminSoulRealmClaimsAndActivities,
  performDailyCoupleCheckinAtomic,
  respondCpProposalWithChatAtomic,
  updateAdminCpFindConfig,
  updateAdminCpRingPackage,
  updateAdminSoulRealmConfig,
  updateSoulRealmCustomizationAtomic,
  waterLoveTreeAtomic,
} from './server/cpSoulRealmService.ts';
import {
  acknowledgeLegalDocument,
  createGroupChat,
  createPrivatePhoto,
  ensureAutoFriendshipMessage,
  ensureUpgradeTablesAndSeed,
  expirePrivatePhotoNow,
  getGroupDetail,
  getPrivatePhotoMetaMap,
  inviteUserToGroup,
  leaveGroupChat,
  listEnabledPublicMusicTracks,
  listGroupMessages,
  listLegalDocumentsForUser,
  listUserGroups,
  listVipProfileVisitors,
  openPrivatePhoto,
  recordProfileVisit,
  removeGroupMember,
  reportGroupActivity,
  resolvePrivatePhotoMedia,
  respondToGroupInvitation,
  sendGroupGift,
  sendGroupMessage,
  setGroupMemberRole,
  toggleGroupMute,
  updateGroupInfo,
} from './server/upgradeService.ts';
import {
  claimOgPacketAtomic,
  ensureMasterUpdateTablesAndSeeds,
  evaluateAndRecordGiftServerBanner,
  finalizeOgPacketRain,
  getGiftServerConfig,
  getOgPacketConfig,
  getOgPacketDetail,
  getOgPacketRainSummary,
  getRoomActiveOgPackets,
  getUserOgPacketBag,
  getUserOgPacketHistory,
  grabOgPacketRainDrop,
  joinOgPacketRainSession,
  listCustomTitlesCatalog,
  listOgPacketPackages,
  redeemOgPacketByCode,
  runOgPacketLifecycleTick,
  sendOgPacketAtomic,
  serializePacketCardMeta,
} from './server/masterUpdateService.ts';
import {
  buyStealAttemptsAtomic,
  changeFamilyMemberRoleAtomic,
  claimDailyMilestoneChestAtomic,
  claimFamilyChestAtomic,
  claimFamilyTaskAtomic,
  claimLevelChestAtomic,
  createFamilyAtomic,
  donateToFamilyAtomic,
  getFamilyChatSummary,
  getFamilyIdForUser,
  getFamilySystemConfig,
  getMyFamilyState,
  getPublicFamilyConfig,
  joinFamilyAtomic,
  kickFamilyMemberAtomic,
  leaveFamilyAtomic,
  levelUpFamilyAtomic,
  listFamilyApplications,
  listFamilyMessages,
  listFamilyNews,
  listPublicFamilies,
  postFamilyMessage,
  publishOfficialFamilyEvent,
  reviewFamilyApplicationAtomic,
  rollFamilyGachaAtomic,
  sendFamilyChatGiftAtomic,
  stealFromFamilyAtomic,
  suspendOrRestoreFamily,
  updateFamilySettingsAtomic,
  updateFamilySystemConfig,
  type FamilyRole,
} from './server/familyService.ts';
import { formatCompactNumber } from './src/utils/numberFormat.ts';
import {
  CpDomainError,
  DEFAULT_ROOM_CLOSED_REASON,
  EXCLUSIVE_SYSTEM_ITEM_IDS,
  OFFICIAL_ADMIN_FRAME_ID,
  ROOM_BACKGROUND_UNLOCK_THRESHOLDS,
  approvePaymentOrder,
  assertUserNotBanned,
  awardVoiceRoomPtsAtomic,
  breakCpRelationshipAtomic,
  buyShopItemAtomic,
  cancelFriendRequest,
  claimEventRewardsAtomic,
  claimReferralCodeAtomic,
  claimTaskChestAtomic,
  claimTaskRewardAtomic,
  claimVipLevelBonusAtomic,
  completeInitialProfileSetup,
  createDbSession,
  createPaymentOrder,
  createUserMusicTrack,
  deleteDbSession,
  deleteDmMessageAtomic,
  deleteMomentPost,
  deleteRoomMessageAtomic,
  deleteUserMusicTrack,
  encodeDmBodyWithReply,
  endRelationshipTag,
  enrichCoinPackagesForUser,
  enrichVipPackagesForUser,
  ensureDatabaseSchemaReady,
  ensureNumericPublicIdsMigrated,
  ensureOfficialRoomsSecurityState,
  ensureUserWalletExists,
  ensureVoiceRoomsHaveOwners,
  equipUserProfileAnimation,
  extractActiveRoomKicks,
  findActiveRoomKickForUser,
  findOrCreateVerifiedUser,
  generateUniqueRoomCode,
  getActiveUserBans,
  getAppConfig,
  getAppThemeConfig,
  createProgressionResetDryRunAndBackup,
  executeApprovedProgressionReset,
  getClaimedTaskChests,
  getCpStateForUser,
  getDailyResetMetadata,
  getDbSession,
  getFullUserView,
  getGiftAccessConfigs,
  getGiftAnimationDurations,
  getGiftCashbackConfig,
  getGiftCategories,
  type GiftCategoryValue,
  getGiftHistoryForUser,
  updateGiftCashbackConfig,
  getGuardPairStatus,
  getHomeBannersConfig,
  getMaxCoOwnersForRoomLevel,
  getMaxRoomAdminSlots,
  getMediaAsset,
  getOnlinePublicMembers,
  getPublicUserProfile,
  getReferralSummaryForUser,
  getRoomCoOwnerUids,
  getRoomContributionLeaderboards,
  getRoomGiftPurchaseCounts,
  getRoomHighLevelBenefits,
  getRoomOperationRecords,
  getRoomPermanentMemberUids,
  getSortedRoomMembers,
  resolveRoomActorRoleLabel,
  getTop50Rankings,
  getMyRankForLeaderboard,
  getUserCustomGifts,
  getUserGuardRanking,
  getUserJoinedRooms,
  getUserNicknamesMap,
  getUserNotifications,
  getUserRecentRoomExits,
  getUserRelationshipTags,
  getUserTasksWithProgress,
  getUserVipBonusClaimKeys,
  getVipDecayConfig,
  getDailyLoginStatus,
  claimDailyLoginRewardAtomic,
  getWalletByUserUid,
  grantDailyLoginRewardIfEligible,
  invalidateUserViewCache,
  isAppAdminRole,
  isBlockedBetween,
  isContentGiftAdminRole,
  isRoomBackgroundAllowedForLevel,
  isSafeMediaReference,
  isReservedSystemDisplayName,
  GABBAR_JII_DISPLAY_NAME,
  GABBAR_JII_PUBLIC_ID,
  GABBAR_JII_UID,
  ensureGabbarJiiSystemAccount,
  getGabbarJiiProfile,
  isGabbarJiiIdentifier,
  OG_BABA_DISPLAY_NAME,
  OG_BABA_PUBLIC_ID,
  OG_BABA_UID,
  countUnreadOgBabaBroadcasts,
  ensureOgBabaSystemAccount,
  isOgBabaIdentifier,
  isSuperAdminRole,
  listBlockedUsers,
  listDmThreadsForUser,
  listEmotesCatalog,
  listEventsWithUserState,
  listGrandOffers,
  getOgBabaProfile,
  listOgBabaBroadcastMessages,
  listProfileAnimations,
  listSharedUserMusicTracks,
  listShopItems,
  listUserMusicTracks,
  listUserProfileAnimations,
  listUserWithdrawals,
  listVipLevelConfigs,
  makeDmThreadId,
  mapUidsToPublicIds,
  markOgBabaRead,
  parseDmBodyWithReply,
  proposeCpAtomic,
  publishOfficialOgBabaBroadcast,
  recordRoomKick,
  recordTaskActionProgress,
  recordUserJoinedRoom,
  recordUserMusicRecent,
  recordUserRecentRoomExit,
  removeGuardRelationshipAtomic,
  removeRoomKick,
  reopenVoiceRoom,
  resolveUserByUidOrPublicId,
  resolveValidFramesForUids,
  respondCpProposalAtomic,
  respondRelationshipTag,
  runVipDecaySweep,
  sanitizeUserForClient,
  saveMediaAsset,
  sendGiftAtomic,
  sendTagTokenRequestAtomic,
  serializeVoiceRoomForClient,
  setUserNickname,
  submitCustomGift,
  submitPaymentProof,
  checkCustomRoomIdAvailability,
  checkCustomUserIdAvailability,
  createVip17CustomProfileFrame,
  getRoomLevelUpAnimConfig,
  getUserVipBenefitsSummary,
  getUserVipFeatureEntitlements,
  getVipFeatureUnlocksConfig,
  getVipServerNotificationConfig,
  isUserActiveVipLevel,
  listAnimatedSeatStyles,
  listCuratedRoomBackgrounds,
  listRoomLevelConfigs,
  maybeRecordVipUpgradeBroadcast,
  normalizeRoomBgIdRepo,
  saveVip18CustomPacketDesign,
  saveVip20PersonalCustomTitle,
  purchaseRoomBackgroundAtomic,
  resolveUserChatBubble,
  setCustomRoomIdAtomic,
  setCustomUserIdAtomic,
  syncOfficialAdminExclusiveFrame,
  toggleUserMusicFavorite,
  touchUserLastSeen,
  unblockUser,
  unfriendUser,
  updateSafeProfile,
  updateUserThemePreference,
  type FullUserView,
} from './src/db/repository.ts';
import {
  animatedSeatStyles,
  coinPackages,
  comments,
  cpProposals,
  cpRelationships,
  crashReports,
  eventParticipants,
  events,
  families,
  friends,
  gameMatches,
  gifts,
  groupMembers,
  likes,
  messages,
  notifications,
  ogPacketEvents,
  paymentOrders,
  platformSettings,
  posts,
  profiles,
  reports,
  roomBackgrounds,
  roomParticipants,
  shopItems,
  userInventory,
  userSessions,
  users,
  vipMemberships,
  vipPackages,
  vipPointLedger,
  vipProgressionRules,
  vipSubscriptionHistory,
  voiceRooms,
  wallets,
  walletTransactions,
} from './src/db/schema.ts';
import { ensureSeedData } from './src/db/seed.ts';
import { createAdminRouter } from './server/adminRoutes.ts';
import { createChestGachaRouter } from './server/chestGachaRoutes.ts';
import { RealtimeHub } from './server/realtime.ts';
import {
  getLiveKitConfig,
  getVoiceCapacityLimits,
  toLiveKitRoomName,
  voiceInfra,
} from './server/voiceInfrastructure.ts';
import { redisBus } from './server/redisBus.ts';
import { s3Storage } from './server/s3Storage.ts';
import { fcmPush } from './server/fcmPush.ts';
import { systemMonitor } from './server/systemMonitor.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const FIREBASE_PROJECT_ID = 'og-velocity';
const FIREBASE_WEB_API_KEY = 'AIzaSyCWMhFzpTkrcWEEjGEwkItHtGJ8AYjKg_Q';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_COOKIE_NAME = 'ogv_session';

const ENV_SESSION_SECRET = process.env.SESSION_SECRET?.trim();
if (process.env.NODE_ENV === 'production' && (!ENV_SESSION_SECRET || ENV_SESSION_SECRET.startsWith('MY_'))) {
  console.warn(
    '[Security Warning] SESSION_SECRET is not configured in production. Generating an ephemeral secret — sessions will invalidate on server restart. Set a 64-char SESSION_SECRET in .env.'
  );
}
const SESSION_SECRET =
  ENV_SESSION_SECRET && !ENV_SESSION_SECRET.startsWith('MY_')
    ? ENV_SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

// Short-lived single-use WebSocket auth tickets (avoids exposing long-lived session tokens in URL logs)
const wsTicketStore = new Map<string, { userUid: string; expiresAt: number }>();

function issueWsTicket(userUid: string): { ticket: string; expiresInSeconds: number } {
  const ticket = crypto.randomBytes(24).toString('base64url');
  const ttlSec = 30;
  const expiresAt = Date.now() + ttlSec * 1000;
  if (wsTicketStore.size > 10_000) {
    const now = Date.now();
    for (const [k, v] of wsTicketStore.entries()) {
      if (v.expiresAt <= now) wsTicketStore.delete(k);
    }
  }
  wsTicketStore.set(ticket, { userUid, expiresAt });
  if (redisBus.isConnected()) {
    void redisBus.set(`zayro:ws_ticket:${ticket}`, userUid, ttlSec);
  }
  return { ticket, expiresInSeconds: ttlSec };
}

async function consumeWsTicket(ticket: string): Promise<{ userUid: string } | null> {
  const clean = ticket.trim();
  if (!clean) return null;
  const local = wsTicketStore.get(clean);
  if (local) {
    wsTicketStore.delete(clean);
    if (local.expiresAt >= Date.now()) {
      return { userUid: local.userUid };
    }
    return null;
  }
  if (redisBus.isConnected()) {
    const key = `zayro:ws_ticket:${clean}`;
    const uid = await redisBus.get(key);
    if (uid) {
      void redisBus.del(key);
      return { userUid: uid };
    }
  }
  return null;
}

const GOOGLE_SECURETOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number; fetchedAt: number } | null = null;
let googleCertsInFlight: Promise<Record<string, string>> | null = null;

async function fetchGoogleSecureTokenCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedGoogleCerts && now < cachedGoogleCerts.expiresAt) {
    return cachedGoogleCerts.certs;
  }
  if (!forceRefresh && googleCertsInFlight) {
    return googleCertsInFlight;
  }
  const loader = (async () => {
    const resp = await fetch(GOOGLE_SECURETOKEN_CERTS_URL, {
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) {
      throw new Error(`Failed to fetch Firebase public certificates (HTTP ${resp.status}).`);
    }
    const certs = (await resp.json()) as Record<string, string>;
    const cacheControl = resp.headers.get('cache-control') || '';
    const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
    const maxAgeSec = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) : 300;
    cachedGoogleCerts = {
      certs,
      fetchedAt: Date.now(),
      expiresAt: Date.now() + maxAgeSec * 1000,
    };
    return certs;
  })();
  googleCertsInFlight = loader;
  try {
    return await loader;
  } finally {
    if (googleCertsInFlight === loader) {
      googleCertsInFlight = null;
    }
  }
}

async function verifyFirebaseIdTokenNative(
  idToken: string,
  projectId: string
): Promise<DecodedFirebaseTokenLike> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token.');
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  let header: { alg?: unknown; kid?: unknown };
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: unknown;
      kid?: unknown;
    };
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as Record<string, unknown>;
  } catch {
    throw new Error('Invalid Firebase ID token encoding.');
  }

  if (header.alg !== 'RS256') {
    throw new Error('Firebase ID token must use RS256 algorithm.');
  }
  if (typeof header.kid !== 'string' || !header.kid.trim()) {
    throw new Error('Firebase ID token is missing key ID (kid).');
  }

  let certs = await fetchGoogleSecureTokenCerts(false);
  let certPem = certs[header.kid];
  if (!certPem && (!cachedGoogleCerts || Date.now() - cachedGoogleCerts.fetchedAt > 15_000)) {
    certs = await fetchGoogleSecureTokenCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error('Firebase ID token has unrecognized key ID.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signatureOk = verifier.verify(certPem, Buffer.from(signatureB64, 'base64url'));
  if (!signatureOk) {
    throw new Error('Firebase ID token signature verification failed.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const exp = typeof payload.exp === 'number' ? payload.exp : 0;
  const iat = typeof payload.iat === 'number' ? payload.iat : Number.POSITIVE_INFINITY;
  const authTime = typeof payload.auth_time === 'number' ? payload.auth_time : undefined;
  const aud = typeof payload.aud === 'string' ? payload.aud : '';
  const iss = typeof payload.iss === 'string' ? payload.iss : '';
  const sub = typeof payload.sub === 'string' ? payload.sub : '';

  if (exp <= nowSec - 30) {
    throw new Error('Firebase ID token has expired.');
  }
  if (iat > nowSec + 300) {
    throw new Error('Firebase ID token issued-at time is in the future.');
  }
  if (authTime !== undefined && authTime > nowSec + 300) {
    throw new Error('Firebase ID token auth_time is in the future.');
  }
  if (aud !== projectId) {
    throw new Error(`Firebase ID token audience mismatch (expected ${projectId}).`);
  }
  if (iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error(`Firebase ID token issuer mismatch (expected ${projectId}).`);
  }
  if (!sub || sub.length > 128) {
    throw new Error('Firebase ID token has invalid subject claim.');
  }

  return {
    uid: sub,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    email_verified: typeof payload.email_verified === 'boolean' ? payload.email_verified : undefined,
    phone_number: typeof payload.phone_number === 'string' ? payload.phone_number : undefined,
    name: typeof payload.name === 'string' ? payload.name : undefined,
    picture: typeof payload.picture === 'string' ? payload.picture : undefined,
    firebase:
      payload.firebase && typeof payload.firebase === 'object'
        ? (payload.firebase as { sign_in_provider?: string })
        : undefined,
  };
}

function serializeNotificationForClient(
  n: {
    id: number;
    userUid: string | null;
    type: string;
    title: string;
    body: string;
    read: boolean;
    metadata: Record<string, unknown> | null;
    createdAt: Date | string;
  },
  selfPublicId: string
) {
  const meta = n.metadata && typeof n.metadata === 'object' ? n.metadata : null;
  const metaRole = typeof meta?.senderRole === 'string' ? meta.senderRole : null;
  const isSystemType =
    n.type === 'announcement' ||
    n.type === 'broadcast' ||
    n.type === 'event' ||
    n.type === 'system';
  const senderIsOfficial = Boolean(
    meta?.senderIsOfficial === true ||
      (metaRole && isAppAdminRole(metaRole)) ||
      isSystemType
  );
  const senderName =
    typeof meta?.senderName === 'string' && meta.senderName.trim()
      ? meta.senderName.trim()
      : senderIsOfficial
        ? 'OG VELOCITY'
        : null;
  const isOfficialBroadcast = Boolean(
    meta?.isOfficialBroadcast === true ||
      (n.userUid === null && (n.type === 'announcement' || n.type === 'broadcast' || senderIsOfficial))
  );
  return {
    ...n,
    userUid: n.userUid ? selfPublicId : null,
    senderName,
    senderRole: metaRole,
    senderIsOfficial,
    isOfficialBroadcast,
  };
}

function decodeJwtAudience(token: string): string | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as { aud?: unknown };
    return typeof payload.aud === 'string' ? payload.aud : null;
  } catch {
    return null;
  }
}

async function verifyTokenAcrossProjects(idToken: string): Promise<DecodedFirebaseTokenLike> {
  const allowedProjects = Array.from(
    new Set([FIREBASE_PROJECT_ID, appletFirebaseConfig.projectId].filter(Boolean))
  );
  const aud = decodeJwtAudience(idToken);
  const ordered =
    aud && allowedProjects.includes(aud)
      ? [aud, ...allowedProjects.filter((p) => p !== aud)]
      : allowedProjects;
  let lastErr: unknown = null;
  for (const projectId of ordered) {
    try {
      return await verifyFirebaseIdTokenNative(idToken, projectId);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Firebase ID token verification failed.');
}

const PRIVILEGED_PROFILE_FIELDS = new Set([
  'viplevel',
  'vip_level',
  'vipstatus',
  'vip_status',
  'vipgrowth',
  'vip_growth',
  'vipplanlabel',
  'vip_plan_label',
  'charm',
  'charmpoints',
  'charm_points',
  'coins',
  'giftsreceived',
  'gifts_received',
  'zayroid',
  'zayro_id',
  'publicid',
  'public_id',
  'uid',
  'firebaseuid',
  'firebase_uid',
  'email',
  'phone',
  'role',
  'emailverified',
  'email_verified',
  'phoneverified',
  'phone_verified',
  'accountstatus',
  'account_status',
  'provider',
]);

interface RateBucket {
  count: number;
  resetAt: number;
}
const ipRateBuckets = new Map<string, RateBucket>();
let cachedAuthorizedDomains: { byProject: Record<string, string[]>; domains: string[]; expiresAt: number } | null = null;
let lastOfficialRoomCheckAt = 0;

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of ipRateBuckets.entries()) {
    if (v.resetAt <= now) ipRateBuckets.delete(k);
  }
}, 5 * 60 * 1000).unref();

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

function consumeRateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const cur = ipRateBuckets.get(key);
  if (!cur || cur.resetAt <= now) {
    if (ipRateBuckets.size > 10_000) {
      const oldestKey = ipRateBuckets.keys().next().value;
      if (oldestKey) ipRateBuckets.delete(oldestKey);
    }
    ipRateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (cur.count >= limit) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((cur.resetAt - now) / 1000)) };
  }
  cur.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signSessionToken(params: { sid: string; userUid: string; identifier: string; expiresAt: number }) {
  const payload = Buffer.from(
    JSON.stringify({
      sid: params.sid,
      uid: params.userUid,
      id: params.identifier,
      exp: params.expiresAt,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

async function verifySessionToken(token: string) {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (!safeEqualString(sig, expectedSig)) return null;

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sid?: string;
      uid?: string;
      exp?: number;
    };
    if (!decoded.sid || !decoded.uid || !decoded.exp) return null;
    if (Date.now() > decoded.exp) {
      await deleteDbSession(decoded.sid).catch(() => {});
      return null;
    }
    const stored = await getDbSession(decoded.sid);
    if (!stored || stored.userUid !== decoded.uid) return null;
    return stored;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const out: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function extractTokenFromHeaders(headers: http.IncomingHttpHeaders): string | null {
  const authHeader = headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || null;
}

export async function authenticateWebSocketRequest(
  req: http.IncomingMessage
): Promise<{ userUid: string } | null> {
  let ticket: string | null = null;
  let token: string | null = null;
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    ticket = url.searchParams.get('ticket');
    token = url.searchParams.get('token');
  } catch {
    ticket = null;
    token = null;
  }
  if (ticket) {
    const fromTicket = await consumeWsTicket(ticket);
    if (fromTicket) return fromTicket;
  }
  if (!token) token = extractTokenFromHeaders(req.headers);
  if (!token) return null;
  const session = await verifySessionToken(token);
  return session ? { userUid: session.userUid } : null;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    process.env.NODE_ENV === 'production';
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isHttps) {
    attrs.push('Secure');
    attrs.push('Partitioned');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    process.env.NODE_ENV === 'production';
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isHttps) {
    attrs.push('Secure');
    attrs.push('Partitioned');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

async function fetchAuthorizedDomainsForApiKey(apiKey: string): Promise<string[]> {
  if (!apiKey) return [];
  const resp = await fetch(`https://identitytoolkit.googleapis.com/v1/projects?key=${apiKey}`);
  if (!resp.ok) return [];
  const data = (await resp.json()) as { authorizedDomains?: string[] };
  return Array.isArray(data.authorizedDomains) ? data.authorizedDomains : [];
}

async function fetchAuthorizedDomainsByProject(): Promise<{
  byProject: Record<string, string[]>;
  domains: string[];
}> {
  const now = Date.now();
  if (cachedAuthorizedDomains && cachedAuthorizedDomains.expiresAt > now) {
    return { byProject: cachedAuthorizedDomains.byProject, domains: cachedAuthorizedDomains.domains };
  }
  const projectKeys: Array<{ projectId: string; apiKey: string }> = [
    { projectId: FIREBASE_PROJECT_ID, apiKey: FIREBASE_WEB_API_KEY },
  ];
  if (appletFirebaseConfig.projectId && appletFirebaseConfig.apiKey) {
    projectKeys.push({
      projectId: appletFirebaseConfig.projectId,
      apiKey: appletFirebaseConfig.apiKey,
    });
  }
  const byProject: Record<string, string[]> = {};
  await Promise.all(
    projectKeys.map(async ({ projectId, apiKey }) => {
      byProject[projectId] = await fetchAuthorizedDomainsForApiKey(apiKey).catch(() => []);
    })
  );
  const domains = Array.from(new Set(Object.values(byProject).flat()));
  cachedAuthorizedDomains = { byProject, domains, expiresAt: now + 60 * 1000 };
  return { byProject, domains };
}

export interface DecodedFirebaseTokenLike {
  uid: string;
  email?: string;
  email_verified?: boolean;
  phone_number?: string;
  name?: string;
  picture?: string;
  firebase?: { sign_in_provider?: string };
}

export interface CreateAppOptions {
  verifyIdTokenFn?: (idToken: string) => Promise<DecodedFirebaseTokenLike>;
  getRealtimeHub?: () => RealtimeHub | null;
  registerRoomsCacheInvalidator?: (fn: () => void) => void;
}

export interface AuthenticatedRequest extends Request {
  authSessionSid?: string;
  authUser?: FullUserView;
}

export function isPlaceholderEnvValue(val: string) {
  const trimmed = val.trim();
  if (!trimmed) return true;
  return /^(MY_|YOUR_|EXAMPLE_|<|change-me|placeholder)/i.test(trimmed);
}

export function getLiveKitServerConfig() {
  const rawUrl = (process.env.LIVEKIT_URL?.trim() || '').replace(/\/+$/, '');
  const url = /^https:\/\//i.test(rawUrl)
    ? rawUrl.replace(/^https:\/\//i, 'wss://')
    : /^http:\/\//i.test(rawUrl)
      ? rawUrl.replace(/^http:\/\//i, 'ws://')
      : rawUrl;
  const apiKey = process.env.LIVEKIT_API_KEY?.trim() || '';
  const apiSecret = process.env.LIVEKIT_API_SECRET?.trim() || '';
  const missing: string[] = [];
  if (isPlaceholderEnvValue(rawUrl) || !/^(wss?|https?):\/\//i.test(rawUrl)) {
    missing.push('LIVEKIT_URL');
  }
  if (isPlaceholderEnvValue(apiKey)) {
    missing.push('LIVEKIT_API_KEY');
  }
  if (isPlaceholderEnvValue(apiSecret)) {
    missing.push('LIVEKIT_API_SECRET');
  }
  const configured = missing.length === 0;
  return { configured, missing, url, apiKey, apiSecret };
}

export function getIceServersConfig(userUid?: string) {
  const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ];
  let hasTurn = false;
  let turnAuthMode: 'none' | 'ephemeral_hmac' | 'static' = 'none';
  const seenUrls = new Set<string>([
    'stun:stun.l.google.com:19302',
    'stun:stun1.l.google.com:19302',
    'stun:stun2.l.google.com:19302',
  ]);

  try {
    const rawJson = process.env.ICE_SERVERS_JSON?.trim() || '';
    if (rawJson && !isPlaceholderEnvValue(rawJson)) {
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed)) {
        for (const srv of parsed) {
          if (!srv || !srv.urls) continue;
          const urlsList = (Array.isArray(srv.urls) ? srv.urls : [srv.urls])
            .map((u: unknown) => (typeof u === 'string' ? u.trim() : ''))
            .filter((u: string) => Boolean(u) && !isPlaceholderEnvValue(u));
          if (urlsList.length === 0) continue;
          const dedupKey = urlsList.join('|');
          if (!seenUrls.has(dedupKey)) {
            seenUrls.add(dedupKey);
            const entry: { urls: string | string[]; username?: string; credential?: string } = {
              urls: urlsList.length === 1 ? urlsList[0] : urlsList,
            };
            if (typeof srv.username === 'string' && !isPlaceholderEnvValue(srv.username)) {
              entry.username = srv.username.trim();
            }
            if (typeof srv.credential === 'string' && !isPlaceholderEnvValue(srv.credential)) {
              entry.credential = srv.credential.trim();
            }
            iceServers.push(entry);
          }
          if (urlsList.some((u: string) => /^turns?:/i.test(u))) {
            hasTurn = true;
            turnAuthMode = 'static';
          }
        }
      }
    }
  } catch {
    // ignore invalid ICE_SERVERS_JSON and fall through to TURN_URLS / TURN_URL
  }

  if (!hasTurn) {
    const turnRaw = process.env.TURN_URLS?.trim() || process.env.TURN_URL?.trim() || '';
    const turnSharedSecret = process.env.TURN_SHARED_SECRET?.trim() || '';
    const turnUserRaw = process.env.TURN_USERNAME?.trim() || '';
    const turnCredRaw = process.env.TURN_CREDENTIAL?.trim() || '';
    if (turnRaw && !isPlaceholderEnvValue(turnRaw)) {
      const urls = turnRaw
        .split(',')
        .map((u) => u.trim())
        .filter((u) => Boolean(u) && !isPlaceholderEnvValue(u));
      if (urls.length > 0) {
        const entry: { urls: string | string[]; username?: string; credential?: string } = {
          urls: urls.length === 1 ? urls[0] : urls,
        };
        if (turnSharedSecret && !isPlaceholderEnvValue(turnSharedSecret)) {
          // RFC / coturn use-auth-secret time-limited ephemeral HMAC-SHA1 credential
          const ttlSec = Math.max(300, Math.min(86_400, Number(process.env.TURN_CREDENTIAL_TTL_SECONDS || 3600)));
          const expiryUnix = Math.floor(Date.now() / 1000) + ttlSec;
          const subject = (userUid || 'zayro').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || 'zayro';
          const ephemeralUsername = `${expiryUnix}:${subject}`;
          const ephemeralCredential = crypto
            .createHmac('sha1', turnSharedSecret)
            .update(ephemeralUsername)
            .digest('base64');
          entry.username = ephemeralUsername;
          entry.credential = ephemeralCredential;
          turnAuthMode = 'ephemeral_hmac';
        } else {
          if (turnUserRaw && !isPlaceholderEnvValue(turnUserRaw)) {
            entry.username = turnUserRaw;
          }
          if (turnCredRaw && !isPlaceholderEnvValue(turnCredRaw)) {
            entry.credential = turnCredRaw;
          }
          if (entry.username && entry.credential) turnAuthMode = 'static';
        }
        iceServers.push(entry);
        hasTurn = urls.some((u) => /^turns?:/i.test(u)) || urls.length > 0;
      }
    }
  }

  const missingTurn: string[] = [];
  if (!hasTurn) {
    missingTurn.push('TURN_URL / TURN_URLS (or ICE_SERVERS_JSON)');
  } else {
    const hasTurnCreds = iceServers.some((srv) => Boolean(srv.username) && Boolean(srv.credential));
    if (!hasTurnCreds) {
      missingTurn.push('TURN_SHARED_SECRET (or TURN_USERNAME + TURN_CREDENTIAL)');
    }
  }

  return { hasTurn, turnAuthMode, missingTurn, iceServers };
}

export function createApp(options: CreateAppOptions = {}) {
  const verifyIdTokenFn = options.verifyIdTokenFn ?? verifyTokenAcrossProjects;

  const MAX_LATENCY_SAMPLES = 1000;
  const apiLatencySamples: number[] = [];
  let totalApiRequests = 0;
  let error5xxCount = 0;
  const recentServerErrors: Array<{ method: string; path: string; status: number; at: string }> = [];

  const getHttpMetrics = () => {
    const sorted = [...apiLatencySamples].sort((a, b) => a - b);
    const pick = (pct: number) => {
      if (sorted.length === 0) return 0;
      const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((pct / 100) * sorted.length) - 1));
      return Math.round(sorted[idx] * 10) / 10;
    };
    const avgMs =
      sorted.length > 0
        ? Math.round((sorted.reduce((sum, v) => sum + v, 0) / sorted.length) * 10) / 10
        : 0;
    return {
      totalRequests: totalApiRequests,
      sampleCount: sorted.length,
      avgMs,
      p50Ms: pick(50),
      p95Ms: pick(95),
      error5xxCount,
      recentServerErrors: recentServerErrors.slice(0, 15),
    };
  };

  const app = express();
  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  // Verified LiveKit Server Webhook endpoint (registered before express.json to preserve exact raw payload bytes for JWT SHA-256 verification)
  app.post(
    '/api/livekit/webhook',
    express.raw({ type: '*/*', limit: '256kb' }),
    async (req: Request, res: Response) => {
      const rawBody = Buffer.isBuffer(req.body)
        ? req.body.toString('utf8')
        : typeof req.body === 'string'
          ? req.body
          : '';
      const authHeader =
        (typeof req.headers.authorization === 'string' ? req.headers.authorization : '') ||
        (typeof req.headers['authorize'] === 'string' ? req.headers['authorize'] : '');
      const result = await voiceInfra.verifyAndProcessWebhook(rawBody, authHeader);
      if (!result.ok) {
        const failed = result as { ok: false; status: number; error: string };
        res.status(failed.status).json({ ok: false, error: failed.error });
        return;
      }
      res.status(200).json({
        ok: true,
        duplicate: result.duplicate,
        event: result.eventType,
        roomId: result.roomId,
      });
    }
  );

  // HMAC-SHA256 Verified Payment Gateway Webhook (registered BEFORE express.json to verify exact raw payload bytes)
  // Real-money auto-activation stays safely disabled until BOTH PAYMENT_WEBHOOK_SECRET and PAYMENT_RECONCILIATION_ENABLED=true are configured.
  app.post(
    '/api/payments/webhook',
    express.raw({ type: 'application/json', limit: '256kb' }),
    async (req: Request, res: Response) => {
      const reconciliationEnabled = String(process.env.PAYMENT_RECONCILIATION_ENABLED || '').trim().toLowerCase() === 'true';
      const secret = process.env.PAYMENT_WEBHOOK_SECRET?.trim() || '';
      if (!reconciliationEnabled || isPlaceholderEnvValue(secret)) {
        res.status(503).json({
          error:
            'Automated payment webhook fulfillment is disabled until PAYMENT_RECONCILIATION_ENABLED=true and PAYMENT_WEBHOOK_SECRET are configured.',
        });
        return;
      }

      const rawBuf = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(typeof req.body === 'string' ? req.body : '', 'utf8');
      if (rawBuf.length === 0) {
        res.status(400).json({ error: 'Empty webhook payload.' });
        return;
      }

      const rawSig = String(req.headers['x-webhook-signature'] || '').trim().toLowerCase();
      if (!rawSig) {
        res.status(401).json({ error: 'Missing X-Webhook-Signature header.' });
        return;
      }

      // Optional replay protection window (±5 minutes) if provider sends X-Webhook-Timestamp
      const rawTs = String(req.headers['x-webhook-timestamp'] || '').trim();
      if (rawTs) {
        const tsNum = Number(rawTs);
        const tsMs = tsNum > 1e12 ? tsNum : tsNum * 1000;
        if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > 5 * 60_000) {
          res.status(401).json({ error: 'Webhook timestamp outside allowed 5-minute window.' });
          return;
        }
      }

      const expectedSig = crypto.createHmac('sha256', secret).update(rawBuf).digest('hex');
      if (!safeEqualString(rawSig, expectedSig)) {
        res.status(401).json({ error: 'Invalid webhook signature.' });
        return;
      }

      let parsedBody: Record<string, unknown>;
      try {
        parsedBody = JSON.parse(rawBuf.toString('utf8')) as Record<string, unknown>;
      } catch {
        res.status(400).json({ error: 'Invalid JSON webhook payload.' });
        return;
      }

      const orderId = String(parsedBody.orderId || '').trim();
      const status = String(parsedBody.status || '').trim().toLowerCase();
      const providerTxnId = String(parsedBody.providerTxnId || parsedBody.utrNumber || '').trim();
      const paidAmountInr =
        parsedBody.amountInr !== undefined ? Number(parsedBody.amountInr) : null;

      if (!orderId || !status) {
        res.status(400).json({ error: 'orderId and status are required.' });
        return;
      }

      try {
        const [existing] = await db
          .select()
          .from(paymentOrders)
          .where(eq(paymentOrders.orderId, orderId));

        if (!existing) {
          res.status(404).json({ error: 'Payment order not found.' });
          return;
        }
        if (existing.status === 'approved') {
          res.json({ ok: true, idempotent: true, status: 'approved', orderId });
          return;
        }
        if (status !== 'captured' && status !== 'paid') {
          res.json({ ok: true, ignored: true, status });
          return;
        }
        // Strict amount reconciliation check when provider reports settled amount
        if (paidAmountInr !== null && Number.isFinite(paidAmountInr)) {
          const expectedInr = Number(existing.amountInr ?? 0);
          if (Math.abs(paidAmountInr - expectedInr) > 0.01) {
            res.status(422).json({
              error: `Amount reconciliation mismatch (expected ${expectedInr}, received ${paidAmountInr}).`,
            });
            return;
          }
        }

        if (!existing.utrNumber) {
          const ref = providerTxnId || `GW-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
          await db
            .update(paymentOrders)
            .set({
              utrNumber: ref,
              accountHolderName: existing.accountHolderName || 'Gateway Verified',
              status: 'pending_review',
              submittedAt: new Date(),
            })
            .where(eq(paymentOrders.orderId, orderId));
        }

        const approved = await approvePaymentOrder({
          adminUid: 'payment-gateway-webhook',
          adminRole: 'super_admin',
          orderId,
          reviewNote: `Gateway webhook verified (${providerTxnId || 'HMAC-RAW'})`,
        });

        const updatedUser = await getFullUserView(approved.userUid, { bypassCache: true }).catch(() => null);
        const hub = options.getRealtimeHub?.();
        if (updatedUser && hub) {
          const sanitized = sanitizeUserForClient(updatedUser);
          hub.sendToUser(approved.userUid, { type: 'wallet:updated', coins: updatedUser.coins, user: sanitized });
          hub.sendToUser(approved.userUid, { type: 'user:refresh', user: sanitized });
          if (approved.orderType === 'og_packet') {
            const bag = await getUserOgPacketBag(approved.userUid).catch(() => []);
            hub.sendToUser(approved.userUid, { type: 'og_packet:bag_updated', bag });
          }
          if (
            typeof approved.vipUpgradedTo === 'number' &&
            approved.vipUpgradedTo > Number(approved.vipUpgradedFrom ?? 0)
          ) {
            void maybeRecordVipUpgradeBroadcast({
              userUid: approved.userUid,
              fromLevel: Number(approved.vipUpgradedFrom ?? 0),
              toLevel: approved.vipUpgradedTo,
            })
              .then((evt) => {
                if (evt) hub.broadcastAll({ type: 'vip:level_up_banner', event: evt });
              })
              .catch(() => {});
          }
        }

        res.json({ ok: true, orderId: approved.orderId, status: approved.status });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Webhook processing failed.';
        if (msg === 'ORDER_ALREADY_APPROVED') {
          res.json({ ok: true, idempotent: true, status: 'approved', orderId });
          return;
        }
        res.status(400).json({ error: msg });
      }
    }
  );

  app.use(express.json({ limit: '25mb' }));

  // CSRF Origin validation for cookie-authenticated state-changing requests
  // (Skips safe methods, webhooks, and requests authenticated via Authorization: Bearer)
  app.use('/api', (req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
      next();
      return;
    }
    const hasAuthBearer = typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ');
    const hasSessionCookie = typeof req.headers.cookie === 'string' && req.headers.cookie.includes(`${SESSION_COOKIE_NAME}=`);
    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    if (!hasAuthBearer && hasSessionCookie && originHeader) {
      try {
        const originHost = new URL(originHeader).host.toLowerCase();
        const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
        const appUrlHost = process.env.APP_URL ? new URL(process.env.APP_URL).host.toLowerCase() : '';
        const isAllowedLocal =
          originHost === 'localhost' ||
          originHost.startsWith('localhost:') ||
          originHost === '127.0.0.1' ||
          originHost.startsWith('127.0.0.1:') ||
          originHeader.startsWith('capacitor://') ||
          originHeader.startsWith('https://localhost');
        if (!isAllowedLocal && originHost !== forwardedHost && (!appUrlHost || originHost !== appUrlHost)) {
          res.status(403).json({ error: 'Cross-origin state-changing request rejected.' });
          return;
        }
      } catch {
        res.status(403).json({ error: 'Invalid Origin header.' });
        return;
      }
    }
    next();
  });

  app.use('/api', (req, res, next) => {
    const start = performance.now();
    res.on('finish', () => {
      const durationMs = performance.now() - start;
      totalApiRequests += 1;
      apiLatencySamples.push(durationMs);
      if (apiLatencySamples.length > MAX_LATENCY_SAMPLES) {
        apiLatencySamples.shift();
      }
      if (res.statusCode >= 500) {
        error5xxCount += 1;
        recentServerErrors.unshift({
          method: req.method,
          path: req.path,
          status: res.statusCode,
          at: new Date().toISOString(),
        });
        if (recentServerErrors.length > 20) recentServerErrors.pop();
      }
    });
    next();
  });

  const requireVerifiedSession = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const token = extractTokenFromHeaders(req.headers);
      const session = token ? await verifySessionToken(token) : null;
      if (!session) {
        res.status(401).json({ error: 'Authentication required. Please sign in.' });
        return;
      }
      const user = await getFullUserView(session.userUid);
      if (!user || user.accountStatus !== 'active') {
        const activeBans = user ? await getActiveUserBans(user.uid).catch(() => []) : [];
        const completeBan = activeBans.find((b) => b.banType === 'complete') ?? null;
        const banReason = completeBan?.reason || user?.banReason || 'Account policy violation';
        res.status(403).json({
          ok: false,
          banned: user?.accountStatus === 'banned' || user?.accountStatus === 'suspended',
          ban: user
            ? {
                status: user.accountStatus === 'suspended' ? 'suspended' : 'banned',
                reason: banReason,
                durationDays: completeBan?.durationDays ?? null,
                expiresAt: completeBan?.expiresAt ?? null,
                isPermanent: !completeBan?.expiresAt,
              }
            : null,
          error:
            user?.accountStatus === 'banned'
              ? `Account banned: ${banReason}`
              : user?.accountStatus === 'suspended'
                ? `This account is currently suspended: ${banReason}`
                : 'Verified active account required.',
        });
        return;
      }
      req.authSessionSid = session.sid;
      req.authUser = user;
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.on('finish', () => {
          invalidateUserViewCache(session.userUid);
        });
      }
      next();
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Session error.' });
    }
  };

  app.get('/api/health', async (_req, res) => {
    const lk = getLiveKitConfig();
    const iceCfg = getIceServersConfig();
    let dbReady = true;
    try {
      await pool.query('SELECT 1');
    } catch {
      dbReady = false;
    }
    const redisStats = redisBus.getMetrics();
    const fcmStats = fcmPush.getMetrics();
    const effectiveTurnAvailable = iceCfg.hasTurn || (lk.configured && lk.builtinTurnEnabled);
    res.status(dbReady ? 200 : 503).json({
      name: 'OG VELOCITY Production Server',
      status: dbReady ? 'ok' : 'degraded',
      firebaseProjectId: FIREBASE_PROJECT_ID,
      appletProjectId: appletFirebaseConfig.projectId,
      providers: ['google.com', 'facebook.com'],
      dbReady,
      redisConfigured: redisStats.enabled,
      redisConnected: redisStats.connected,
      s3Configured: s3Storage.isConfigured(),
      fcmConfigured: fcmStats.configured,
      livekitConfigured: lk.configured,
      livekitMode: lk.configured ? (lk.isLiveKitCloud ? 'cloud' : 'self_hosted') : 'unconfigured',
      livekitInternalUrlUsed: lk.internalUrlUsed,
      builtinTurnEnabled: lk.configured && lk.builtinTurnEnabled,
      turnConfigured: effectiveTurnAvailable,
      turnAuthMode: iceCfg.hasTurn
        ? iceCfg.turnAuthMode
        : lk.configured && lk.builtinTurnEnabled
          ? 'livekit_builtin'
          : 'none',
      paymentReconciliationEnabled:
        String(process.env.PAYMENT_RECONCILIATION_ENABLED || '').trim().toLowerCase() === 'true',
    });
  });

  // Require verified session AND app admin role (admin / super_admin)
  const requireAdmin = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    void requireVerifiedSession(req, res, (err?: unknown) => {
      if (err) {
        next(err);
        return;
      }
      if (!req.authUser || !isAppAdminRole(req.authUser.role)) {
        res.status(403).json({ ok: false, error: 'Admin access required.' });
        return;
      }
      next();
    });
  };

  // Short-lived single-use WebSocket auth ticket so long-lived session tokens never appear in WS URL query logs
  app.post('/api/auth/ws-ticket', requireVerifiedSession, (req: AuthenticatedRequest, res) => {
    const issued = issueWsTicket(req.authUser!.uid);
    res.json({ ok: true, ...issued });
  });

  // Firebase Cloud Messaging (FCM) device token registration for Android & Web push notifications
  app.post('/api/push/register', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const token = String(req.body?.token || '').trim();
    const platformRaw = String(req.body?.platform || 'android').trim().toLowerCase();
    const platform = platformRaw === 'ios' ? 'ios' : platformRaw === 'web' ? 'web' : 'android';
    const deviceInfo =
      typeof req.body?.deviceLabel === 'string'
        ? req.body.deviceLabel.trim().slice(0, 120)
        : typeof req.body?.deviceInfo === 'string'
          ? req.body.deviceInfo.trim().slice(0, 120)
          : undefined;
    try {
      await fcmPush.registerDeviceToken({
        userUid: req.authUser!.uid,
        token,
        platform,
        deviceInfo,
      });
      res.json({ ok: true, fcmConfigured: fcmPush.getMetrics().configured });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Invalid push token.' });
    }
  });

  app.delete('/api/push/unregister', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const token = String(req.body?.token || req.query?.token || '').trim();
    if (token) {
      await fcmPush.unregisterDeviceToken(req.authUser!.uid, token);
    }
    res.json({ ok: true });
  });

  // Real client voice-quality telemetry (RTT, jitter, packet loss, TURN relay usage)
  app.post('/api/voice/quality-telemetry', requireVerifiedSession, (req: AuthenticatedRequest, res) => {
    const rl = consumeRateLimit(`voice_q:${req.authUser!.uid}`, 20, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Telemetry rate limit exceeded.' });
      return;
    }
    const providerRaw = String(req.body?.provider || 'livekit').trim().toLowerCase();
    const provider: 'livekit' | 'webrtc' | 'agora' =
      providerRaw === 'webrtc' ? 'webrtc' : providerRaw === 'agora' ? 'agora' : 'livekit';
    systemMonitor.recordVoiceQualitySample({
      roomId: String(req.body?.roomId || 'unknown').slice(0, 64),
      provider,
      rttMs: Number(req.body?.rttMs ?? 0),
      jitterMs: Number(req.body?.jitterMs ?? 0),
      packetLossPct: Number(req.body?.packetLossPct ?? 0),
      usingTurnRelay: Boolean(req.body?.usingTurnRelay),
      networkType: typeof req.body?.networkType === 'string' ? req.body.networkType.slice(0, 32) : undefined,
    });
    res.json({ ok: true });
  });

  // Prometheus text exposition endpoint (guarded by METRICS_BEARER_TOKEN or localhost)
  app.get('/api/metrics', (req, res) => {
    const configuredToken = process.env.METRICS_BEARER_TOKEN?.trim() || '';
    const authHeader = String(req.headers.authorization || '');
    const ip = getClientIp(req);
    const isLocal = ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
    if (configuredToken && !isPlaceholderEnvValue(configuredToken)) {
      if (!authHeader.startsWith('Bearer ') || !safeEqualString(authHeader.slice(7).trim(), configuredToken)) {
        res.status(401).type('text/plain').send('# Unauthorized\n');
        return;
      }
    } else if (!isLocal) {
      res.status(403).type('text/plain').send('# Set METRICS_BEARER_TOKEN to scrape remotely\n');
      return;
    }

    const hub = options.getRealtimeHub?.();
    const rt = hub?.getMetricsSnapshot() ?? {
      concurrentConnections: 0,
      authenticatedUsers: 0,
      activeVoiceRooms: 0,
      liveRoomParticipants: 0,
      activeGameMatches: 0,
    };
    const sys = systemMonitor.getSnapshot();
    const dbh = getDbPoolHealth();
    const httpStats = getHttpMetrics();
    const redisStats = redisBus.getMetrics();
    const processRssMb = Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10;
    const lines = [
      '# TYPE zayro_ws_connections gauge',
      `zayro_ws_connections ${rt.concurrentConnections}`,
      '# TYPE zayro_active_voice_rooms gauge',
      `zayro_active_voice_rooms ${rt.activeVoiceRooms}`,
      '# TYPE zayro_live_room_participants gauge',
      `zayro_live_room_participants ${rt.liveRoomParticipants}`,
      '# TYPE zayro_host_cpu_percent gauge',
      `zayro_host_cpu_percent ${sys.host.cpuUsagePercent}`,
      '# TYPE zayro_host_ram_used_percent gauge',
      `zayro_host_ram_used_percent ${sys.host.ramUsagePercent}`,
      '# TYPE zayro_process_rss_mb gauge',
      `zayro_process_rss_mb ${processRssMb}`,
      '# TYPE zayro_event_loop_p95_ms gauge',
      `zayro_event_loop_p95_ms ${sys.eventLoop.p95Ms}`,
      '# TYPE zayro_network_rx_kbps gauge',
      `zayro_network_rx_kbps ${sys.bandwidth.rxKbps}`,
      '# TYPE zayro_network_tx_kbps gauge',
      `zayro_network_tx_kbps ${sys.bandwidth.txKbps}`,
      '# TYPE zayro_pg_pool_total gauge',
      `zayro_pg_pool_total ${dbh.poolTotal}`,
      '# TYPE zayro_pg_pool_waiting gauge',
      `zayro_pg_pool_waiting ${dbh.poolWaiting}`,
      '# TYPE zayro_http_requests_total counter',
      `zayro_http_requests_total ${httpStats.totalRequests}`,
      '# TYPE zayro_http_p95_ms gauge',
      `zayro_http_p95_ms ${httpStats.p95Ms}`,
      '# TYPE zayro_http_5xx_total counter',
      `zayro_http_5xx_total ${httpStats.error5xxCount}`,
      '# TYPE zayro_redis_connected gauge',
      `zayro_redis_connected ${redisStats.connected ? 1 : 0}`,
      '# TYPE zayro_voice_rtt_avg_ms gauge',
      `zayro_voice_rtt_avg_ms ${sys.voiceQuality.avgRttMs}`,
      '# TYPE zayro_voice_packet_loss_pct gauge',
      `zayro_voice_packet_loss_pct ${sys.voiceQuality.avgPacketLossPct}`,
      '# TYPE zayro_voice_turn_relay_pct gauge',
      `zayro_voice_turn_relay_pct ${sys.voiceQuality.turnRelayUsagePct}`,
    ];
    res.type('text/plain; version=0.0.4').send(`${lines.join('\n')}\n`);
  });

  app.get('/api/app-config', async (_req, res) => {
    try {
      const config = await getAppConfig();
      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
      res.json({ ok: true, config });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load app config.' });
    }
  });

  app.post('/api/telemetry/crash', async (req, res) => {
    const ip = getClientIp(req);
    const rl = consumeRateLimit(`telemetry:${ip}`, 30, 5 * 60 * 1000);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Telemetry rate limit exceeded.' });
      return;
    }
    const message = String(req.body?.message || '').trim().slice(0, 600);
    if (!message) {
      res.status(400).json({ error: 'Crash message is required.' });
      return;
    }
    const rawPlatform = String(req.body?.platform || 'web').toLowerCase();
    const platform = rawPlatform === 'android' ? 'android' : 'web';
    const appVersion = String(req.body?.appVersion || '1.0.0').trim().slice(0, 32);
    const source = String(req.body?.source || 'error_boundary').trim().slice(0, 64);
    const stack = typeof req.body?.stack === 'string' ? req.body.stack.slice(0, 4000) : null;
    const url = typeof req.body?.url === 'string' ? req.body.url.slice(0, 300) : null;

    let userUid: string | null = null;
    try {
      const token = extractTokenFromHeaders(req.headers);
      if (token) {
        const session = await verifySessionToken(token);
        if (session) userUid = session.userUid;
      }
    } catch {
      userUid = null;
    }

    try {
      const [inserted] = await db
        .insert(crashReports)
        .values({ userUid, platform, appVersion, source, message, stack, url })
        .returning({ id: crashReports.id });
      res.json({ ok: true, id: inserted?.id ?? null });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to store telemetry.' });
    }
  });

  app.get('/api/auth/domain-check', async (req, res) => {
    const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(':')[0]
      .trim()
      .toLowerCase();
    const expectedDomains = [
      'ogvelocity.xyz',
      'ais-dev-tmyxn2f2uyfmeagcwxec42-997874239735.asia-southeast1.run.app',
      'ais-pre-tmyxn2f2uyfmeagcwxec42-997874239735.asia-southeast1.run.app',
    ];
    try {
      const configuredAppDomain = (
        process.env.APP_DOMAIN?.trim() ||
        (process.env.APP_URL ? new URL(process.env.APP_URL).hostname : '')
      ).toLowerCase();
      if (
        configuredAppDomain &&
        !isPlaceholderEnvValue(configuredAppDomain) &&
        !configuredAppDomain.includes('yourdomain.com') &&
        !expectedDomains.includes(configuredAppDomain)
      ) {
        expectedDomains.unshift(configuredAppDomain);
      }
    } catch {
      // ignore invalid APP_URL
    }
    try {
      const { byProject, domains: authorizedDomains } = await fetchAuthorizedDomainsByProject();
      const hostAuthorizedOn = (domainList: string[]) =>
        Boolean(rawHost) &&
        (rawHost === 'localhost' ||
          rawHost === '127.0.0.1' ||
          domainList.some(
            (d) => rawHost === d.toLowerCase() || rawHost.endsWith(`.${d.toLowerCase()}`)
          ));
      const authorizedProjects = Object.entries(byProject)
        .filter(([, domainList]) => hostAuthorizedOn(domainList))
        .map(([projectId]) => projectId);
      const isDomainAuthorized = authorizedProjects.length > 0;
      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
      res.json({
        ok: true,
        projectId: FIREBASE_PROJECT_ID,
        appletProjectId: appletFirebaseConfig.projectId,
        currentHost: rawHost,
        authorizedDomains,
        authorizedDomainsByProject: byProject,
        authorizedProjects,
        expectedDomains,
        isDomainAuthorized,
      });
    } catch {
      res.json({
        ok: false,
        projectId: FIREBASE_PROJECT_ID,
        appletProjectId: appletFirebaseConfig.projectId,
        currentHost: rawHost,
        authorizedDomains: [],
        authorizedDomainsByProject: {},
        authorizedProjects: [],
        expectedDomains,
        isDomainAuthorized: false,
      });
    }
  });

  // Explicitly block unauthenticated/password/fake bypass auth routes
  app.all(['/api/auth/login', '/api/auth/register', '/api/auth/password', '/api/auth/email'], (_req, res) => {
    res.status(403).json({
      error: 'Direct email/password authentication is disabled. Authenticate using Firebase Google or Facebook.',
    });
  });

  // Unified Firebase Multi-Provider Auth Verification (Google, Phone SMS OTP, Facebook)
  const handleVerifyFirebase = async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const limit = consumeRateLimit(`auth:${ip}`, 120, 15 * 60 * 1000);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({ error: `Too many sign-in attempts. Retry in ${limit.retryAfterSec}s.` });
      return;
    }

    const idToken = String(req.body?.idToken ?? '').trim();
    if (!idToken) {
      res.status(400).json({ error: 'Missing Firebase ID token.' });
      return;
    }

    let decoded: DecodedFirebaseTokenLike;
    try {
      decoded = await verifyIdTokenFn(idToken);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      console.error('[Auth] Firebase ID token verification failed:', code || 'unknown_code');
      if (code === 'auth/id-token-expired') {
        res.status(401).json({ error: 'Firebase session expired. Please sign in again.' });
        return;
      }
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Firebase ID token verification failed.',
      });
      return;
    }

    const signInProvider = decoded.firebase?.sign_in_provider;

    if (!decoded.uid || !signInProvider) {
      res.status(401).json({ error: 'Firebase token missing subject or provider.' });
      return;
    }

    let provider: 'google' | 'facebook';
    if (signInProvider === 'google.com') {
      if (!decoded.email || decoded.email_verified !== true) {
        console.warn('[Auth] Rejected Google sign-in without verified email for uid:', decoded.uid);
        res.status(403).json({ error: 'Verified Google email address is required.' });
        return;
      }
      provider = 'google';
    } else if (signInProvider === 'phone') {
      res.status(403).json({ error: 'Phone SMS OTP sign-in is disabled. Please sign in with Google or Facebook.' });
      return;
    } else if (signInProvider === 'facebook.com') {
      provider = 'facebook';
    } else {
      res.status(403).json({
        error: `Unsupported authentication provider "${signInProvider}". Use Google or Facebook.`,
      });
      return;
    }

    try {
      const { user, isNewUser } = await findOrCreateVerifiedUser({
        firebaseUid: decoded.uid,
        provider,
        providerId: signInProvider,
        email: decoded.email || null,
        emailVerified: Boolean(decoded.email_verified),
        phone: decoded.phone_number || null,
        phoneVerified: Boolean(decoded.phone_number),
        name: typeof decoded.name === 'string' ? decoded.name : null,
        photoUrl: typeof decoded.picture === 'string' ? decoded.picture : null,
      });

      if (user.accountStatus !== 'active') {
        const activeBans = await getActiveUserBans(user.uid).catch(() => []);
        const completeBan = activeBans.find((b) => b.banType === 'complete') ?? null;
        const banReason = completeBan?.reason || user.banReason || 'Account policy violation';
        res.status(403).json({
          ok: false,
          banned: true,
          ban: {
            status: user.accountStatus === 'suspended' ? 'suspended' : 'banned',
            reason: banReason,
            durationDays: completeBan?.durationDays ?? null,
            expiresAt: completeBan?.expiresAt ?? null,
            isPermanent: !completeBan?.expiresAt,
          },
          error:
            user.accountStatus === 'banned'
              ? `Account banned: ${banReason}`
              : `Account is ${user.accountStatus}: ${banReason}`,
        });
        return;
      }

      void touchUserLastSeen(user.uid);
      const dailyLoginStatus = await grantDailyLoginRewardIfEligible(user.uid).catch(() => null);
      const latestUser = dailyLoginStatus?.awarded
        ? (await getFullUserView(user.uid, { bypassCache: true })) || user
        : user;
      const identifier = latestUser.email || latestUser.phone || latestUser.publicId;
      const session = await createDbSession({
        userUid: latestUser.uid,
        identifier,
        provider,
        ttlMs: SESSION_TTL_MS,
      });
      const token = signSessionToken({
        sid: session.sid,
        userUid: latestUser.uid,
        identifier,
        expiresAt: session.expiresAt,
      });
      setSessionCookie(req, res, token);

      console.log(
        `[Auth] Verified ${provider} session for publicId=${latestUser.publicId} isNew=${isNewUser}`
      );
      res.json({
        ok: true,
        token,
        user: sanitizeUserForClient(latestUser),
        isNewUser,
        dailyLoginStatus,
      });
    } catch (err) {
      console.error(
        '[Auth] Failed to create/load user profile or session:',
        err instanceof Error ? err.message : err
      );
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Failed to initialize user profile on server. Please try again.',
      });
    }
  };

  app.post('/api/auth/verify-firebase', handleVerifyFirebase);
  app.post('/api/auth/verify-google', handleVerifyFirebase);

  app.get('/api/auth/session', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const token = extractTokenFromHeaders(req.headers);
    const dailyLoginStatus = await getDailyLoginStatus(req.authUser!.uid).catch(() => null);
    res.json({
      ok: true,
      token,
      user: sanitizeUserForClient(req.authUser!),
      dailyLoginStatus,
    });
  });

  app.get('/api/daily-login/status', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const status = await getDailyLoginStatus(req.authUser!.uid);
      res.json({ ok: true, status });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load daily login rewards.' });
    }
  });

  app.post('/api/daily-login/claim', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      await assertUserNotBanned(req.authUser!.uid, ['complete']);
      const result = await claimDailyLoginRewardAtomic(req.authUser!.uid);
      if (!result.ok) {
        res.status(409).json({ ok: false, error: result.error, status: result.status });
        return;
      }
      const updatedUser = await getFullUserView(req.authUser!.uid, { bypassCache: true });
      const hub = options.getRealtimeHub?.();
      if (updatedUser) {
        hub?.sendToUser(req.authUser!.uid, {
          type: 'user:refresh',
          user: sanitizeUserForClient(updatedUser),
        });
      }
      res.json({
        ok: true,
        day: result.day,
        amount: result.amount,
        rewards: result.rewards,
        balanceAfter: result.balanceAfter,
        status: result.status,
        user: updatedUser ? sanitizeUserForClient(updatedUser) : null,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to claim daily login reward.' });
    }
  });

  app.post('/api/auth/logout', async (req, res) => {
    const token = extractTokenFromHeaders(req.headers);
    if (token) {
      const session = await verifySessionToken(token);
      if (session) await deleteDbSession(session.sid);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // Media Upload & Immutable Asset Serving (handles 3MB+ client uploads cleanly)
  app.post('/api/media/upload', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const limit = consumeRateLimit(`media:${req.authUser!.uid}`, 40, 5 * 60 * 1000);
    if (!limit.allowed) {
      res.status(429).json({ error: `Too many uploads. Retry in ${limit.retryAfterSec}s.` });
      return;
    }
    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
    if (!dataUrl) {
      res.status(400).json({ error: 'Missing image/media payload.' });
      return;
    }
    try {
      const saved = await saveMediaAsset({
        ownerUid: req.authUser!.uid,
        dataUrl,
      });
      res.json({ ok: true, id: saved.id, url: saved.url, mimeType: saved.mimeType, byteSize: saved.byteSize });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed.' });
    }
  });

  app.get('/api/media/:id', async (req, res) => {
    const id = String(req.params.id || '').trim();
    try {
      const asset = await getMediaAsset(id);
      if (!asset) {
        res.status(404).json({ error: 'Media asset not found.' });
        return;
      }
      const etag = `"${asset.id}"`;
      if (req.headers['if-none-match'] === etag) {
        res.status(304).end();
        return;
      }
      res.setHeader('Content-Type', asset.mimeType);
      res.setHeader('ETag', etag);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(asset.buffer);
    } catch {
      res.status(500).json({ error: 'Failed to serve media asset.' });
    }
  });

  type CatalogSnapshot = {
    vipPkgs: (typeof vipPackages.$inferSelect)[];
    coinPkgs: (typeof coinPackages.$inferSelect)[];
    vipRules: (typeof vipProgressionRules.$inferSelect)[];
    activeGifts: Array<
      (typeof gifts.$inferSelect) & {
        animationDurationMs: number;
        category: GiftCategoryValue;
        vipLevel?: number;
        minVipLevel?: number;
        fullScreenAnimation?: boolean;
        allowedUserUids?: string[];
      }
    >;
    activeShopItems: Awaited<ReturnType<typeof listShopItems>>;
    liveEvents: (typeof events.$inferSelect)[];
    bgRows: Array<Awaited<ReturnType<typeof listCuratedRoomBackgrounds>>[number] & { minLevel: number }>;
    roomLevelConfigs: Awaited<ReturnType<typeof listRoomLevelConfigs>>;
    animatedSeatStyles: Awaited<ReturnType<typeof listAnimatedSeatStyles>>;
    vipFeatureUnlocks: Awaited<ReturnType<typeof getVipFeatureUnlocksConfig>>;
    vipServerNotifyConfig: Awaited<ReturnType<typeof getVipServerNotificationConfig>>;
    vipDecayConfig: Awaited<ReturnType<typeof getVipDecayConfig>>;
    emotesCatalog: Awaited<ReturnType<typeof listEmotesCatalog>>;
    profileAnimations: Awaited<ReturnType<typeof listProfileAnimations>>;
  };
  let sharedCatalogCache: { value: CatalogSnapshot; expiresAt: number } | null = null;
  let sharedCatalogInFlight: Promise<CatalogSnapshot> | null = null;

  const getSharedCatalogSnapshot = async (): Promise<CatalogSnapshot> => {
    if (sharedCatalogCache && sharedCatalogCache.expiresAt > Date.now()) {
      return sharedCatalogCache.value;
    }
    if (sharedCatalogInFlight) return sharedCatalogInFlight;
    sharedCatalogInFlight = Promise.all([
      db.select().from(vipPackages).where(eq(vipPackages.active, true)).orderBy(vipPackages.sortOrder),
      db.select().from(coinPackages).where(eq(coinPackages.active, true)).orderBy(coinPackages.sortOrder),
      db.select().from(vipProgressionRules).orderBy(vipProgressionRules.level),
      db.select().from(gifts).where(eq(gifts.active, true)).orderBy(gifts.giftNumber),
      listShopItems(false),
      db.select().from(events).orderBy(desc(events.createdAt)),
      listCuratedRoomBackgrounds(false),
      getVipDecayConfig(),
      getGiftAnimationDurations(),
      getGiftCategories(),
      getGiftAccessConfigs(),
      listEmotesCatalog(undefined, false),
      listProfileAnimations(false),
      listRoomLevelConfigs(),
      listAnimatedSeatStyles(false),
      getVipFeatureUnlocksConfig(),
      getVipServerNotificationConfig(),
    ])
      .then(
        ([
          vipPkgs,
          coinPkgs,
          vipRules,
          activeGifts,
          activeShopItems,
          liveEvents,
          bgRows,
          vipDecayConfig,
          giftDurations,
          giftCategories,
          giftAccessConfigs,
          emotesList,
          profileAnimsList,
          roomLevelConfigsList,
          animatedSeatsList,
          vipFeatureUnlocksList,
          vipServerNotifyCfg,
        ]) => {
          const snapshot: CatalogSnapshot = {
            vipPkgs,
            coinPkgs,
            vipRules,
            activeGifts: activeGifts.map((g) => {
              const cat: GiftCategoryValue =
                giftCategories[g.id] ?? (g.id.startsWith('ring-gift-') ? 'ring' : 'standard');
              const cfg = giftAccessConfigs[g.id];
              return {
                ...g,
                animationDurationMs: Math.max(7000, giftDurations[g.id] ?? 7000),
                category: cat,
                vipLevel: cfg?.vipLevel,
                minVipLevel: cfg?.minVipLevel,
                fullScreenAnimation: cfg?.fullScreenAnimation ?? (cat === 'super'),
                allowedUserUids: cfg?.allowedUserUids,
              };
            }),
            activeShopItems,
            liveEvents,
            bgRows: bgRows.map((bg) => ({
              ...bg,
              minLevel: Number(bg.minRoomLevel ?? 1),
            })),
            roomLevelConfigs: roomLevelConfigsList,
            animatedSeatStyles: animatedSeatsList,
            vipFeatureUnlocks: vipFeatureUnlocksList,
            vipServerNotifyConfig: vipServerNotifyCfg,
            vipDecayConfig,
            emotesCatalog: emotesList,
            profileAnimations: profileAnimsList,
          };
          sharedCatalogCache = { value: snapshot, expiresAt: Date.now() + 20_000 };
          return snapshot;
        }
      )
      .finally(() => {
        sharedCatalogInFlight = null;
      });
    return sharedCatalogInFlight;
  };

  type RoomsSnapshot = {
    rows: Array<typeof voiceRooms.$inferSelect>;
    uidMap: Record<string, string>;
    ownerMetaByUid: Record<
      string,
      { equippedFrameId: string | null; isOfficialAdmin: boolean; photoUrl: string | null }
    >;
  };
  let sharedRoomsCache: { value: RoomsSnapshot; expiresAt: number } | null = null;
  let sharedRoomsInFlight: Promise<RoomsSnapshot> | null = null;

  const getSharedRoomsSnapshot = async (): Promise<RoomsSnapshot> => {
    if (sharedRoomsCache && sharedRoomsCache.expiresAt > Date.now()) {
      return sharedRoomsCache.value;
    }
    if (sharedRoomsInFlight) return sharedRoomsInFlight;
    sharedRoomsInFlight = (async () => {
      const rows = await db
        .select()
        .from(voiceRooms)
        .orderBy(desc(voiceRooms.isOfficial), desc(voiceRooms.roomLevel));
      const ownerUids = Array.from(
        new Set(rows.map((r) => r.ownerUid).filter((u) => u && u !== 'system-official'))
      );
      const [uidMap, ownerUserRows, ownerProfRows, validOwnerFrames] = await Promise.all([
        mapUidsToPublicIds(
          rows.flatMap((r) => [
            r.ownerUid,
            ...getRoomCoOwnerUids(r),
            ...getRoomPermanentMemberUids(r),
            ...(Array.isArray(r.adminUids) ? r.adminUids : []),
          ])
        ),
        ownerUids.length > 0
          ? db.select({ uid: users.uid, role: users.role }).from(users).where(inArray(users.uid, ownerUids))
          : Promise.resolve([]),
        ownerUids.length > 0
          ? db
              .select({
                userUid: profiles.userUid,
                equippedFrameId: profiles.equippedFrameId,
                photoUrl: profiles.photoUrl,
              })
              .from(profiles)
              .where(inArray(profiles.userUid, ownerUids))
          : Promise.resolve([]),
        ownerUids.length > 0 ? resolveValidFramesForUids(ownerUids) : Promise.resolve(new Set<string>()),
      ]);
      const ownerRoleMap = new Map(ownerUserRows.map((u) => [u.uid, u.role]));
      const ownerFrameMap = new Map(ownerProfRows.map((p) => [p.userUid, p.equippedFrameId]));
      const ownerPhotoMap = new Map(ownerProfRows.map((p) => [p.userUid, p.photoUrl]));
      const ownerMetaByUid: Record<
        string,
        { equippedFrameId: string | null; isOfficialAdmin: boolean; photoUrl: string | null }
      > = {};
      for (const ownerUid of ownerUids) {
        const rawFrame = ownerFrameMap.get(ownerUid) || null;
        ownerMetaByUid[ownerUid] = {
          equippedFrameId: rawFrame && validOwnerFrames.has(`${ownerUid}:${rawFrame}`) ? rawFrame : null,
          isOfficialAdmin: isAppAdminRole(ownerRoleMap.get(ownerUid)),
          photoUrl: ownerPhotoMap.get(ownerUid) || null,
        };
      }
      const snapshot: RoomsSnapshot = { rows, uidMap, ownerMetaByUid };
      sharedRoomsCache = { value: snapshot, expiresAt: Date.now() + 5_000 };
      return snapshot;
    })().finally(() => {
      sharedRoomsInFlight = null;
    });
    return sharedRoomsInFlight;
  };
  options.registerRoomsCacheInvalidator?.(() => {
    sharedRoomsCache = null;
    sharedRoomsInFlight = null;
  });

  const listSerializedFriendRelations = async (
    uid: string,
    selfPublicId: string,
    hub: RealtimeHub | null | undefined,
    searchQuery = ''
  ) => {
    const q = searchQuery.trim().toLowerCase();
    const rows = await db
      .select()
      .from(friends)
      .where(or(eq(friends.requesterUid, uid), eq(friends.addresseeUid, uid)));

    const peerUids = Array.from(
      new Set(rows.map((r) => (r.requesterUid === uid ? r.addresseeUid : r.requesterUid)))
    );
    const peerDetails: Record<string, FullUserView> = {};
    await Promise.all(
      peerUids.map(async (pid) => {
        const p = await getFullUserView(pid);
        if (p) peerDetails[pid] = p;
      })
    );

    return rows
      .map((r) => {
        const peerUid = r.requesterUid === uid ? r.addresseeUid : r.requesterUid;
        const peer = peerDetails[peerUid];
        const reqPublic = r.requesterUid === uid ? selfPublicId : (peerDetails[r.requesterUid]?.publicId || r.requesterUid);
        const addPublic = r.addresseeUid === uid ? selfPublicId : (peerDetails[r.addresseeUid]?.publicId || r.addresseeUid);
        const activeRoom = hub ? hub.getUserActiveRoom(peerUid) : null;
        const activeGame = hub ? hub.gameEngine.getUserActiveGameActivity(peerUid) : null;
        const hidePresence = Boolean(peer?.hideLastSeen);
        const isOnline = hidePresence ? false : hub ? hub.isUserOnline(peerUid) : false;
        const activityStatus = hidePresence
          ? 'Offline'
          : activeGame
            ? `In ${activeGame.gameLabel}`
            : activeRoom
              ? 'In Voice Room'
              : isOnline
                ? 'Online'
                : 'Offline';
        return {
          ...r,
          createdAt: r.createdAt ? r.createdAt.toISOString() : new Date().toISOString(),
          updatedAt: r.updatedAt ? r.updatedAt.toISOString() : new Date().toISOString(),
          requesterUid: reqPublic,
          addresseeUid: addPublic,
          direction: r.requesterUid === uid ? ('outgoing' as const) : ('incoming' as const),
          peer: peer ? sanitizeUserForClient(peer) : null,
          online: isOnline,
          activityStatus,
          voiceRoomUid: hidePresence ? null : activeRoom?.roomId ?? null,
          voiceRoomTitle: hidePresence ? null : activeRoom?.roomTitle ?? null,
          gameActivity: hidePresence ? null : activeGame,
          lastSeenAt: hidePresence ? null : peer?.lastSeenAt ?? null,
          hideLastSeen: hidePresence,
        };
      })
      .filter((rel) => {
        if (!q) return true;
        const nameMatch = (rel.peer?.name || '').toLowerCase().includes(q);
        const idMatch = (rel.peer?.publicId || '').toLowerCase().includes(q);
        const handleMatch = (rel.peer?.handle || '').toLowerCase().includes(q);
        return nameMatch || idMatch || handleMatch;
      })
      .sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime());
  };

  const listSerializedMomentsFeed = async (viewerUid: string, sharedOnly: boolean) => {
    const [rows, aclRows, myLikes, friendRows, blockRows] = await Promise.all([
      db
        .select({
          id: posts.id,
          authorInternalUid: posts.authorUid,
          mediaType: posts.mediaType,
          mediaUrl: posts.mediaUrl,
          caption: posts.caption,
          likesCount: posts.likesCount,
          commentsCount: posts.commentsCount,
          sharesCount: posts.sharesCount,
          isGlobal: posts.isGlobal,
          createdAt: posts.createdAt,
          authorName: profiles.displayName,
          authorPublicId: users.publicId,
          authorRole: users.role,
          authorPhoto: profiles.photoUrl,
          authorEquippedFrameId: profiles.equippedFrameId,
          authorVipLevel: vipMemberships.vipLevel,
          authorVipStatus: vipMemberships.vipStatus,
        })
        .from(posts)
        .innerJoin(users, eq(posts.authorUid, users.uid))
        .innerJoin(profiles, eq(posts.authorUid, profiles.userUid))
        .leftJoin(vipMemberships, eq(posts.authorUid, vipMemberships.userUid))
        .where(eq(posts.status, 'active'))
        .orderBy(desc(posts.createdAt))
        .limit(80),
      db
        .select()
        .from(platformSettings)
        .where(ilike(platformSettings.key, 'moment_acl:%')),
      db.select().from(likes).where(eq(likes.userUid, viewerUid)),
      db
        .select()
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
    ]);

    const blockedUids = new Set(
      blockRows.map((b) => (b.requesterUid === viewerUid ? b.addresseeUid : b.requesterUid))
    );
    const acceptedFriendUids = new Set(
      friendRows.map((r) => (r.requesterUid === viewerUid ? r.addresseeUid : r.requesterUid))
    );
    const aclMap = new Map<string, { visibility: 'public' | 'selected'; allowedUids: string[] }>();
    for (const row of aclRows) {
      const postId = row.key.replace(/^moment_acl:/, '');
      const val = (row.value && typeof row.value === 'object' ? row.value : {}) as Record<string, unknown>;
      aclMap.set(postId, {
        visibility: val.visibility === 'selected' ? 'selected' : 'public',
        allowedUids: Array.isArray(val.allowedUids)
          ? val.allowedUids.map((u) => String(u || '').trim()).filter(Boolean)
          : [],
      });
    }
    const likedSet = new Set(myLikes.map((l) => l.postId));
    const filteredRows = rows.filter((p) => {
      if (blockedUids.has(p.authorInternalUid)) return false;
      const isAuthorSelf = p.authorInternalUid === viewerUid;
      const isFriend = acceptedFriendUids.has(p.authorInternalUid);
      const isOfficialAuthor = isAppAdminRole(p.authorRole);
      const isHighVipPublic =
        p.authorVipStatus === 'active' && Number(p.authorVipLevel ?? 0) >= 19;
      const acl = aclMap.get(p.id);
      if (acl?.visibility === 'selected') {
        return isAuthorSelf || acl.allowedUids.includes(viewerUid);
      }
      if (sharedOnly) {
        return isAuthorSelf || isFriend;
      }
      // Discover Privacy Rule: Public ONLY for Official accounts and active VIP 19 / VIP 20 users; everyone else is Friends-only
      if (isOfficialAuthor || isHighVipPublic || p.isGlobal) {
        return true;
      }
      return isAuthorSelf || isFriend;
    });
    const slice = filteredRows.slice(0, sharedOnly ? 40 : 50);
    const validFrames = await resolveValidFramesForUids(slice.map((p) => p.authorInternalUid));

    return slice.map(({ authorInternalUid, authorEquippedFrameId, authorRole, ...p }) => {
      const acl = aclMap.get(p.id);
      return {
        ...p,
        isGlobal: Boolean(p.isGlobal),
        authorUid: p.authorPublicId,
        authorVipLevel: p.authorVipStatus === 'active' ? Number(p.authorVipLevel ?? 0) : 0,
        authorEquippedFrameId:
          authorEquippedFrameId && validFrames.has(`${authorInternalUid}:${authorEquippedFrameId}`)
            ? authorEquippedFrameId
            : null,
        authorIsOfficialAdmin: isAppAdminRole(authorRole),
        authorRole,
        likedByMe: likedSet.has(p.id),
        visibility: acl?.visibility ?? 'public',
      };
    });
  };

  // Bootstrap Full Authenticated Payload (never pre-loads QR or UPI ID before an order!)
  app.get('/api/protected/bootstrap', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    await ensureDatabaseSchemaReady();
    await ensureSeedData();
    await ensureVoiceRoomsHaveOwners();
    const uid = req.authUser!.uid;
    await ensureUserWalletExists(uid);
    const dailyLoginStatus = await grantDailyLoginRewardIfEligible(uid).catch(() => null);
    const hub = options.getRealtimeHub?.();
    if (Date.now() - lastOfficialRoomCheckAt > 15_000) {
      lastOfficialRoomCheckAt = Date.now();
      const autoClosed = await ensureOfficialRoomsSecurityState(
        hub?.getOfficialRoomsWithLiveAppAdmin(),
        hub?.getRoomsInGracePeriod()
      ).catch(() => [] as string[]);
      if (autoClosed.length > 0) sharedRoomsCache = null;
    }
    const [
      freshUser,
      appConfig,
      sharedCatalog,
      roomsSnapshot,
      myCustomGifts,
      activeTasks,
      myNotifs,
      myOrders,
      inventoryRows,
      myVipLedger,
      myVipHistory,
      cpState,
      referralSummary,
      myWithdrawals,
      myTags,
      claimedTaskChests,
      dmThreads,
      nicknamesByUid,
      userMusicTracks,
      vipLevelConfigsList,
      vipBonusClaimedKeys,
      enrichedCoinData,
      enrichedVipData,
      appTheme,
      homeBanners,
      activeGrandOffers,
      eventsWithUserState,
      recentExitedAtByRoomId,
      roomHighLevelBenefits,
      walletRecord,
      walletTxs,
      friendRelations,
      momentsFeed,
      sharedMomentsFeed,
      unlockedProfileAnims,
      blockedUsersList,
      ogPacketBagList,
    ] = await Promise.all([
      getFullUserView(uid, { bypassCache: true }),
      getAppConfig(),
      getSharedCatalogSnapshot(),
      getSharedRoomsSnapshot(),
      getUserCustomGifts(uid),
      getUserTasksWithProgress(uid),
      getUserNotifications(uid),
      db.select().from(paymentOrders).where(eq(paymentOrders.userUid, uid)).orderBy(desc(paymentOrders.createdAt)).limit(20),
      db.select().from(userInventory).where(eq(userInventory.userUid, uid)),
      db.select().from(vipPointLedger).where(eq(vipPointLedger.userUid, uid)).orderBy(desc(vipPointLedger.createdAt)).limit(40),
      db.select().from(vipSubscriptionHistory).where(eq(vipSubscriptionHistory.userUid, uid)).orderBy(desc(vipSubscriptionHistory.createdAt)).limit(25),
      getCpStateForUser(uid),
      getReferralSummaryForUser(uid),
      listUserWithdrawals(uid),
      getUserRelationshipTags(uid, { activeOnly: false }),
      getClaimedTaskChests(uid),
      listDmThreadsForUser(uid),
      getUserNicknamesMap(uid).catch(() => ({} as Record<string, string>)),
      listUserMusicTracks(uid).catch(() => []),
      listVipLevelConfigs(false).catch(() => []),
      getUserVipBonusClaimKeys(uid).catch(() => [] as string[]),
      getSharedCatalogSnapshot()
        .then((cat) => enrichCoinPackagesForUser(uid, cat.coinPkgs))
        .catch(() => ({ firstTopupEligible: false, packages: [] as unknown[] })),
      getSharedCatalogSnapshot()
        .then((cat) => enrichVipPackagesForUser(uid, cat.vipPkgs))
        .catch(() => ({ firstVipEligible: false, packages: [] as unknown[] })),
      getAppThemeConfig(false).catch(() => null),
      getHomeBannersConfig(false).catch(() => []),
      listGrandOffers(uid, true).catch(() => []),
      listEventsWithUserState(uid).catch(() => []),
      getUserRecentRoomExits(uid).catch(() => ({} as Record<string, string>)),
      getRoomHighLevelBenefits().catch(() => []),
      getWalletByUserUid(uid).catch(() => null),
      db
        .select()
        .from(walletTransactions)
        .where(eq(walletTransactions.userUid, uid))
        .orderBy(desc(walletTransactions.createdAt))
        .limit(50)
        .catch(() => []),
      listSerializedFriendRelations(uid, req.authUser!.publicId, hub).catch(() => []),
      listSerializedMomentsFeed(uid, false).catch(() => []),
      listSerializedMomentsFeed(uid, true).catch(() => []),
      listUserProfileAnimations(uid).catch(() => []),
      listBlockedUsers(uid).catch(() => []),
      getUserOgPacketBag(uid).catch(() => []),
    ]);

    const {
      vipPkgs,
      coinPkgs,
      vipRules,
      activeGifts,
      activeShopItems,
      liveEvents,
      bgRows,
      vipDecayConfig,
      emotesCatalog: emotesList,
      profileAnimations: profileAnimsList,
      roomLevelConfigs: roomLevelConfigsList,
      animatedSeatStyles: animatedSeatsList,
      vipFeatureUnlocks: vipFeatureUnlocksList,
      vipServerNotifyConfig,
    } = sharedCatalog;
    const { rows: roomsList, uidMap: roomUidMap, ownerMetaByUid } = roomsSnapshot;
    const onlineSnapshot = hub ? hub.getOnlinePublicUsersSnapshot() : [];
    const onlineMembers = await getOnlinePublicMembers(onlineSnapshot, 60).catch(() => []);

    const effectiveUser = freshUser || req.authUser!;
    const selfPublicId = effectiveUser.publicId;
    const isEffectiveAppAdmin = isAppAdminRole(effectiveUser.role);
    const nowInvMs = Date.now();
    const sanitizedInventoryRows = inventoryRows
      .filter((inv) => {
        if (!isEffectiveAppAdmin && EXCLUSIVE_SYSTEM_ITEM_IDS.has(inv.itemId)) return false;
        if (inv.expiresAt && new Date(inv.expiresAt).getTime() <= nowInvMs) return false;
        return Number(inv.quantity ?? 1) > 0;
      })
      .map((inv) =>
        isEffectiveAppAdmin && inv.itemId === OFFICIAL_ADMIN_FRAME_ID
          ? { ...inv, expiresAt: null, userUid: selfPublicId }
          : { ...inv, userUid: selfPublicId }
      );
    if (
      isEffectiveAppAdmin &&
      !sanitizedInventoryRows.some((inv) => inv.itemId === OFFICIAL_ADMIN_FRAME_ID)
    ) {
      sanitizedInventoryRows.unshift({
        id: 0,
        userUid: selfPublicId,
        itemId: OFFICIAL_ADMIN_FRAME_ID,
        category: 'frame',
        quantity: 1,
        purchasedAt: new Date(),
        expiresAt: null,
        cpUsesRemaining: 0,
        cpConsumedCount: 0,
        lastCpRelationshipId: null,
        lastCpPartnerUid: null,
        lastCpUsedAt: null,
      });
    }
    const tasksMeta = getDailyResetMetadata();
    const finalCoinPackages =
      Array.isArray(enrichedCoinData.packages) && enrichedCoinData.packages.length > 0
        ? enrichedCoinData.packages
        : coinPkgs;
    const finalVipPackages =
      Array.isArray(enrichedVipData.packages) && enrichedVipData.packages.length > 0
        ? enrichedVipData.packages
        : vipPkgs;

    res.json({
      ok: true,
      user: sanitizeUserForClient(effectiveUser),
      wallet: walletRecord ? { ...walletRecord, userUid: selfPublicId } : null,
      walletTransactions: walletTxs.map((t) => ({ ...t, userUid: selfPublicId, actorUid: null })),
      dailyLoginStatus,
      tasksMeta,
      appConfig,
      appTheme,
      homeBanners,
      grandOffers: activeGrandOffers,
      onlineMembers,
      totalOnlineCount: onlineSnapshot.length,
      vipPackages: finalVipPackages,
      firstVipEligible: Boolean(enrichedVipData.firstVipEligible),
      coinPackages: finalCoinPackages,
      firstTopupEligible: Boolean(enrichedCoinData.firstTopupEligible),
      vipProgressionRules: vipRules,
      vipLevelConfigs: vipLevelConfigsList,
      vipFeatureUnlocks: vipFeatureUnlocksList,
      vipServerNotifyConfig,
      vipBonusClaimedKeys,
      vipDecayConfig,
      vipPointLedger: myVipLedger.map((l) => ({ ...l, userUid: selfPublicId, actorUid: null })),
      vipSubscriptionHistory: myVipHistory.map((h) => ({ ...h, userUid: selfPublicId, actorUid: null })),
      cpState,
      referralSummary,
      withdrawals: myWithdrawals.map((w) => ({ ...w, userUid: selfPublicId, reviewedByUid: null })),
      relationshipTags: myTags,
      gifts: activeGifts,
      shopItems: activeShopItems,
      customGifts: myCustomGifts,
      tasks: activeTasks,
      claimedTaskChests,
      events: eventsWithUserState.length > 0 ? eventsWithUserState : liveEvents,
      rooms: roomsList.map((r) => ({
        ...serializeVoiceRoomForClient(r, roomUidMap, hub ? hub.getRoomParticipants(r.id).length : 0),
        hasActiveGame: hub ? hub.hasActiveGameInRoom(r.id, r) : false,
        ownerPhotoUrl: ownerMetaByUid[r.ownerUid]?.photoUrl ?? null,
        ownerEquippedFrameId: ownerMetaByUid[r.ownerUid]?.equippedFrameId ?? null,
        ownerIsOfficialAdmin: ownerMetaByUid[r.ownerUid]?.isOfficialAdmin ?? false,
      })),
      recentExitedAtByRoomId,
      roomHighLevelBenefits,
      roomLevelConfigs: roomLevelConfigsList,
      animatedSeatStyles: animatedSeatsList,
      notifications: myNotifs.map((n) => serializeNotificationForClient(n, selfPublicId)),
      orders: myOrders.map((o) => ({ ...o, userUid: selfPublicId, reviewedByUid: null })),
      inventory: sanitizedInventoryRows,
      roomBackgrounds: bgRows,
      emotesCatalog: emotesList,
      profileAnimations: profileAnimsList,
      unlockedProfileAnimations: unlockedProfileAnims,
      dmThreads,
      friendRelations,
      blockedUsers: blockedUsersList,
      moments: momentsFeed,
      sharedMoments: sharedMomentsFeed,
      ogPacketBag: ogPacketBagList,
      nicknamesByUid,
      userMusicTracks,
      serverTime: tasksMeta.serverNow,
    });
  });

  app.get('/api/vip/levels-config', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const [configs, claimedKeys] = await Promise.all([
        listVipLevelConfigs(false),
        getUserVipBonusClaimKeys(req.authUser!.uid),
      ]);
      res.json({ ok: true, levels: configs, claimedKeys });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load VIP level configs.' });
    }
  });

  app.post('/api/vip/claim-bonus', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const level = Number(req.body?.level);
    try {
      const result = await claimVipLevelBonusAtomic(req.authUser!.uid, level);
      invalidateUserViewCache(req.authUser!.uid);
      const [updatedUser, claimedKeys] = await Promise.all([
        getFullUserView(req.authUser!.uid, { bypassCache: true }),
        getUserVipBonusClaimKeys(req.authUser!.uid),
      ]);
      options.getRealtimeHub?.()?.sendToUser(req.authUser!.uid, {
        type: 'wallet:updated',
        coins: result.coins,
        user: updatedUser ? sanitizeUserForClient(updatedUser) : null,
      });
      res.json({
        ok: true,
        ...result,
        claimedKeys,
        user: updatedUser ? sanitizeUserForClient(updatedUser) : null,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to claim VIP bonus.' });
    }
  });

  app.get('/api/vip/status', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const uid = req.authUser!.uid;
    const selfPublicId = req.authUser!.publicId;
    const [decayConfig, ledger, history] = await Promise.all([
      getVipDecayConfig(),
      db.select().from(vipPointLedger).where(eq(vipPointLedger.userUid, uid)).orderBy(desc(vipPointLedger.createdAt)).limit(40),
      db.select().from(vipSubscriptionHistory).where(eq(vipSubscriptionHistory.userUid, uid)).orderBy(desc(vipSubscriptionHistory.createdAt)).limit(25),
    ]);
    res.json({
      ok: true,
      user: sanitizeUserForClient(req.authUser!),
      decayConfig,
      pointLedger: ledger.map((l) => ({ ...l, userUid: selfPublicId, actorUid: null })),
      subscriptionHistory: history.map((h) => ({ ...h, userUid: selfPublicId, actorUid: null })),
    });
  });

  app.post('/api/protected/profile', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const attemptedPrivileged = Object.keys(body).filter((k) =>
      PRIVILEGED_PROFILE_FIELDS.has(k.toLowerCase())
    );
    if (attemptedPrivileged.length > 0) {
      res.status(403).json({
        error: `Modification of protected fields (${attemptedPrivileged.join(', ')}) from the client is forbidden.`,
      });
      return;
    }

    const updated = await updateSafeProfile(req.authUser!.uid, {
      name: typeof body.name === 'string' ? body.name : undefined,
      bio: typeof body.bio === 'string' ? body.bio : undefined,
      gender: body.gender === 'Male' || body.gender === 'Female' || body.gender === 'Other' ? body.gender : undefined,
      age: typeof body.age === 'number' ? body.age : undefined,
      country: typeof body.country === 'string' ? body.country : undefined,
      ornament:
        body.ornament === 'crown' ||
        body.ornament === 'lotus' ||
        body.ornament === 'halo' ||
        body.ornament === 'visor' ||
        body.ornament === 'crescent' ||
        body.ornament === 'flame'
          ? body.ornament
          : undefined,
      handle: typeof body.handle === 'string' ? body.handle : undefined,
      photoUrl: typeof body.photoUrl === 'string' ? body.photoUrl : undefined,
      coverUrl: typeof body.coverUrl === 'string' ? body.coverUrl : undefined,
      tags: Array.isArray(body.tags) ? body.tags.map(String) : undefined,
      themeMode: body.themeMode === 'light' || body.themeMode === 'dark' ? body.themeMode : undefined,
      equippedEmoteId:
        body.equippedEmoteId === null || typeof body.equippedEmoteId === 'string'
          ? (body.equippedEmoteId as string | null)
          : undefined,
    });

    res.json({ ok: true, user: sanitizeUserForClient(updated) });
  });

  app.patch('/api/profile/theme', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const mode = req.body?.themeMode === 'dark' ? 'dark' : req.body?.themeMode === 'light' ? 'light' : null;
    if (!mode) {
      res.status(400).json({ error: 'themeMode must be "light" or "dark".' });
      return;
    }
    const updated = await updateUserThemePreference(req.authUser!.uid, mode);
    const sanitized = sanitizeUserForClient(updated);
    options.getRealtimeHub?.()?.sendToUser(req.authUser!.uid, { type: 'user:refresh', user: sanitized });
    res.json({ ok: true, themeMode: mode, user: sanitized });
  });

  app.get('/api/theme', async (_req, res) => {
    const theme = await getAppThemeConfig(false).catch(() => null);
    res.json({ ok: true, theme });
  });

  app.get('/api/banners', async (_req, res) => {
    const slides = await getHomeBannersConfig(false).catch(() => []);
    res.json({ ok: true, slides });
  });

  app.get('/api/grand-offers', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const offers = await listGrandOffers(req.authUser!.uid, true).catch(() => []);
    res.json({ ok: true, offers });
  });

  app.get('/api/users/online', requireVerifiedSession, async (_req: AuthenticatedRequest, res) => {
    const hub = options.getRealtimeHub?.();
    const snapshot = hub ? hub.getOnlinePublicUsersSnapshot() : [];
    const members = await getOnlinePublicMembers(snapshot, 60).catch(() => []);
    const roomIds = Array.from(
      new Set(members.map((m) => m.voiceRoomUid).filter((id): id is string => Boolean(id)))
    );
    const joinableRoomMap = new Map<string, boolean>();
    if (roomIds.length > 0) {
      const roomRows = await db
        .select({ id: voiceRooms.id, status: voiceRooms.status, isLocked: voiceRooms.isLocked })
        .from(voiceRooms)
        .where(inArray(voiceRooms.id, roomIds))
        .catch(() => []);
      for (const r of roomRows) {
        joinableRoomMap.set(r.id, r.status !== 'closed');
      }
    }
    const uidByPublicId = new Map<string, string>();
    for (const s of snapshot) {
      if (s.publicId && s.uid) uidByPublicId.set(String(s.publicId), String(s.uid));
    }
    const seen = new Set<string>();
    const deduped = members
      .filter((m) => {
        const key = String(m.publicId || '');
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((m) => {
        const internalUid = uidByPublicId.get(String(m.publicId)) || '';
        const activeGame =
          hub && internalUid ? hub.gameEngine.getUserActiveGameActivity(internalUid) : null;
        const roomId = m.voiceRoomUid ?? null;
        const activityStatus = roomId
          ? 'in_voice_room'
          : activeGame
            ? 'in_game'
            : 'online';
        return {
          ...m,
          online: true,
          voiceRoomId: roomId,
          voiceRoomJoinable: Boolean(roomId && (joinableRoomMap.get(roomId) ?? true)),
          activityStatus,
          gameType: activeGame?.gameType ?? null,
          gameMatchCode: activeGame?.matchCode ?? null,
        };
      });
    res.json({ ok: true, onlineMembers: deduped, totalOnlineCount: deduped.length });
  });

  app.get('/api/rooms/generate-id', requireVerifiedSession, async (_req: AuthenticatedRequest, res) => {
    const roomCode = await generateUniqueRoomCode();
    res.json({ ok: true, roomCode });
  });

  // =========================================================================
  // ORDER-FIRST UPI QR REVEAL & ADMIN APPROVAL FLOW (NEVER PRE-LOADS QR)
  // =========================================================================
  app.get('/api/payments/upi-config', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const orderId = String(req.query.orderId || '').trim();
    if (!orderId) {
      res.status(400).json({
        error: 'An active payment orderId is required before accessing payment QR details.',
      });
      return;
    }

    const [order] = await db
      .select()
      .from(paymentOrders)
      .where(eq(paymentOrders.orderId, orderId));

    if (!order) {
      res.status(404).json({ error: 'Payment order not found.' });
      return;
    }
    if (order.userUid !== req.authUser!.uid) {
      res.status(403).json({ error: 'You do not have access to this payment order.' });
      return;
    }
    if (order.status === 'expired' || order.status === 'cancelled' || order.status === 'rejected') {
      res.status(410).json({ error: `This payment order is ${order.status}. Please create a new order.` });
      return;
    }
    if (order.status === 'approved') {
      res.status(400).json({ error: 'This payment order has already been approved.' });
      return;
    }
    if (order.status === 'awaiting_payment' && order.expiresAt && order.expiresAt.getTime() <= Date.now()) {
      await db
        .update(paymentOrders)
        .set({ status: 'expired' })
        .where(eq(paymentOrders.orderId, orderId));
      res.status(410).json({ error: 'Payment session expired. Please create a new order.' });
      return;
    }

    const accountName = order.accountNameUsed || 'Merchant';
    const upiId = order.upiIdUsed;
    const provider = order.providerUsed || 'UPI';
    const formattedAmt = Number(order.amountInr).toFixed(2);
    const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(accountName)}&am=${formattedAmt}&cu=INR&tr=${encodeURIComponent(order.orderId)}&tn=${encodeURIComponent(`OG VELOCITY ${order.packageName} (${order.orderId})`)}`;
    const qrDataUrl = await QRCode.toDataURL(upiUri, { width: 340, margin: 1, errorCorrectionLevel: 'M' });

    res.json({
      ok: true,
      orderId: order.orderId,
      expiresAt: order.expiresAt ? order.expiresAt.toISOString() : null,
      upiConfig: {
        accountName,
        upiId,
        provider,
        upiUri,
        qrDataUrl,
        currentVersionId: order.qrVersionId ?? null,
        active: true,
      },
    });
  });

  app.get('/api/payments/orders', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const rows = await db
      .select()
      .from(paymentOrders)
      .where(eq(paymentOrders.userUid, req.authUser!.uid))
      .orderBy(desc(paymentOrders.createdAt))
      .limit(40);
    const selfPublicId = req.authUser!.publicId;
    res.json({ ok: true, orders: rows.map((o) => ({ ...o, userUid: selfPublicId, reviewedByUid: null })) });
  });

  app.post('/api/payments/orders', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const rl = consumeRateLimit(`pay_order:${req.authUser!.uid}`, 10, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Too many payment order requests. Please wait a minute.' });
      return;
    }
    const orderType =
      req.body?.orderType === 'coins'
        ? 'coins'
        : req.body?.orderType === 'vip'
          ? 'vip'
          : req.body?.orderType === 'grand_offer'
            ? 'grand_offer'
            : req.body?.orderType === 'og_packet'
              ? 'og_packet'
              : null;
    const packageId = String(req.body?.packageId || '').trim();
    const screen = typeof req.body?.screen === 'string' && req.body.screen.trim() ? req.body.screen.trim() : undefined;
    if (!orderType || !packageId) {
      res.status(400).json({ error: 'Specify orderType ("vip" | "coins" | "grand_offer" | "og_packet") and packageId.' });
      return;
    }

    try {
      const { order, upiConfig, reused } = await createPaymentOrder({
        userUid: req.authUser!.uid,
        orderType,
        packageId,
        screen: screen || orderType,
      });

      res.json({
        ok: true,
        reused: Boolean(reused),
        order: { ...order, userUid: req.authUser!.publicId, reviewedByUid: null },
        upiConfig,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create order.' });
    }
  });

  app.post('/api/payments/orders/:orderId/submit-proof', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const orderId = String(req.params.orderId);
    const utrNumber = String(req.body?.utrNumber || '').trim();
    const accountHolderName = String(req.body?.accountHolderName || '').trim();
    const paymentDateTime = typeof req.body?.paymentDateTime === 'string' ? req.body.paymentDateTime.trim() : undefined;
    const screenshotDataUrl = typeof req.body?.screenshotDataUrl === 'string' ? req.body.screenshotDataUrl : undefined;
    const payerNote = typeof req.body?.payerNote === 'string' ? req.body.payerNote : undefined;

    if (!utrNumber) {
      res.status(400).json({ error: 'UTR / Transaction Reference number is required.' });
      return;
    }
    if (accountHolderName.length < 2) {
      res.status(400).json({ error: 'Bank Account Holder / Sender Name is required.' });
      return;
    }

    try {
      const order = await submitPaymentProof({
        userUid: req.authUser!.uid,
        orderId,
        utrNumber,
        accountHolderName,
        paymentDateTime,
        screenshotDataUrl,
        payerNote,
      });
      const user = await getFullUserView(req.authUser!.uid, { bypassCache: true });
      res.json({
        ok: true,
        order: { ...order, userUid: req.authUser!.publicId, reviewedByUid: null },
        user: user ? sanitizeUserForClient(user) : null,
        message: 'UTR & proof submitted for Admin verification. VIP/Coins activate only after Admin approval.',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Proof submission failed.';
      const code = msg === 'DUPLICATE_UTR' ? 409 : msg === 'ORDER_OWNERSHIP_MISMATCH' ? 403 : 400;
      res.status(code).json({
        error: msg === 'DUPLICATE_UTR' ? 'Duplicate UTR detected. This UTR was already submitted.' : msg,
      });
    }
  });

  // (POST /api/payments/webhook is registered before express.json() above for exact raw-body HMAC verification)

  // =========================================================================
  // WALLET, WITHDRAWALS, TRANSFERS & SHOP INVENTORY
  // =========================================================================
  app.get('/api/wallet/state', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const uid = req.authUser!.uid;
      const [walletRecord, freshUser, txs, withdrawals] = await Promise.all([
        getWalletByUserUid(uid),
        getFullUserView(uid, { bypassCache: true }),
        db
          .select()
          .from(walletTransactions)
          .where(eq(walletTransactions.userUid, uid))
          .orderBy(desc(walletTransactions.createdAt))
          .limit(50),
        listUserWithdrawals(uid),
      ]);
      const effectiveUser = freshUser || req.authUser!;
      const selfPublicId = effectiveUser.publicId;
      res.json({
        ok: true,
        user: sanitizeUserForClient(effectiveUser),
        wallet: {
          ...walletRecord,
          userUid: selfPublicId,
        },
        transactions: txs.map((t) => ({ ...t, userUid: selfPublicId, actorUid: null })),
        withdrawals: withdrawals.map((w) => ({ ...w, userUid: selfPublicId, reviewedByUid: null })),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load wallet state.',
      });
    }
  });

  app.get('/api/withdrawals', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const rows = await listUserWithdrawals(req.authUser!.uid);
    const selfPublicId = req.authUser!.publicId;
    res.json({
      ok: true,
      withdrawals: rows.map((w) => ({ ...w, userUid: selfPublicId, reviewedByUid: null })),
    });
  });

  app.post('/api/withdrawals', requireVerifiedSession, (_req, res) => {
    res.status(410).json({ ok: false, error: 'Withdrawal feature has been removed.' });
  });

  app.post('/api/wallet/transfer', requireVerifiedSession, (_req, res) => {
    res.status(403).json({
      error: 'User-to-user coin transfers are permanently disabled.',
    });
  });

  app.post('/api/shop/buy', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const rl = consumeRateLimit(`shop_buy:${req.authUser!.uid}`, 15, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Too many shop purchase requests. Please wait a moment.' });
      return;
    }
    // Strictly server-authoritative: ignore any client-supplied priceCoins, category, or durationDays
    const itemId = String(req.body?.itemId || '').trim();
    if (!itemId) {
      res.status(400).json({ error: 'Missing itemId.' });
      return;
    }
    if (EXCLUSIVE_SYSTEM_ITEM_IDS.has(itemId)) {
      res.status(403).json({
        error: 'Exclusive Official Admin frame cannot be purchased or unlocked from the Shop.',
      });
      return;
    }
    try {
      const result = await buyShopItemAtomic({
        userUid: req.authUser!.uid,
        itemId,
      });
      const [user, invRows] = await Promise.all([
        getFullUserView(req.authUser!.uid, { bypassCache: true }),
        db.select().from(userInventory).where(eq(userInventory.userUid, req.authUser!.uid)),
      ]);
      const selfPublicId = user?.publicId || req.authUser!.publicId;
      const isBuyerAdmin = isAppAdminRole(user?.role || req.authUser!.role);
      const sanitizedUser = user ? sanitizeUserForClient(user) : null;
      const hub = options.getRealtimeHub?.();
      if (sanitizedUser) {
        hub?.sendToUser(req.authUser!.uid, {
          type: 'wallet:updated',
          coins: sanitizedUser.coins,
          user: sanitizedUser,
        });
      }
      hub?.sendToUser(req.authUser!.uid, { type: 'notifications:updated' });
      res.json({
        ok: true,
        purchase: result,
        user: sanitizedUser,
        inventory: invRows
          .filter((inv) => isBuyerAdmin || !EXCLUSIVE_SYSTEM_ITEM_IDS.has(inv.itemId))
          .map((inv) => ({ ...inv, userUid: selfPublicId })),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Purchase failed.' });
    }
  });

  app.post('/api/shop/equip', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const category = String(req.body?.category || '');
    const itemId = req.body?.itemId ? String(req.body.itemId) : null;
    if (itemId && EXCLUSIVE_SYSTEM_ITEM_IDS.has(itemId)) {
      if (!isAppAdminRole(req.authUser!.role)) {
        res.status(403).json({
          error: 'Only Official App Admins and Super Admins can equip the Official Admin Frame.',
        });
        return;
      }
      await syncOfficialAdminExclusiveFrame(req.authUser!.uid, req.authUser!.role, {
        autoEquipOnGrant: false,
      });
    }
    if (itemId) {
      const [owned] = await db
        .select()
        .from(userInventory)
        .where(and(eq(userInventory.userUid, req.authUser!.uid), eq(userInventory.itemId, itemId)));
      if (!owned) {
        res.status(403).json({ error: 'You do not own this item.' });
        return;
      }
      if (owned.expiresAt && owned.expiresAt.getTime() <= Date.now()) {
        res.status(403).json({ error: 'This item has expired. Renew or repurchase it in the Shop.' });
        return;
      }
    }
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (category === 'frame') patch.equippedFrameId = itemId;
    else if (category === 'ring') patch.equippedRingId = itemId;
    else if (category === 'entry') patch.equippedEntryId = itemId;
    else if (category === 'room-bubble') patch.equippedRoomBubbleId = itemId;
    else if (category === 'private-bubble') patch.equippedPrivateBubbleId = itemId;
    else if (category === 'room-theme') patch.equippedRoomBgId = itemId;
    else {
      res.status(400).json({ error: 'Unsupported equip category.' });
      return;
    }
    await db.update(profiles).set(patch).where(eq(profiles.userUid, req.authUser!.uid));
    invalidateUserViewCache(req.authUser!.uid);
    const user = await getFullUserView(req.authUser!.uid, { bypassCache: true });
    const sanitized = user ? sanitizeUserForClient(user) : null;
    const hub = options.getRealtimeHub?.();
    if (sanitized) {
      hub?.sendToUser(req.authUser!.uid, { type: 'user:refresh', user: sanitized });
    }
    if (category === 'frame') {
      sharedRoomsCache = null;
      await hub?.refreshParticipantSocialState([req.authUser!.uid]).catch(() => {});
    }
    if (category === 'ring') {
      void logCpHistoryEvent({
        actorUid: req.authUser!.uid,
        eventType: 'ring_changed',
        title: itemId ? 'Equipped CP Ring' : 'Unequipped CP Ring',
        detail: itemId ? `Equipped ring item (${itemId}).` : 'Unequipped active profile ring.',
        metadata: { itemId },
      });
    }
    res.json({ ok: true, user: sanitized });
  });

  app.get('/api/shop/items', requireVerifiedSession, async (_req, res) => {
    try {
      const items = await listShopItems(false);
      res.json({ ok: true, items });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load shop items.' });
    }
  });

  app.get('/api/room-backgrounds', requireVerifiedSession, async (_req, res) => {
    try {
      const backgrounds = await listCuratedRoomBackgrounds(false);
      res.json({ ok: true, backgrounds });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load room backgrounds.' });
    }
  });

  app.post('/api/room-backgrounds/:bgId/buy', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await purchaseRoomBackgroundAtomic({
        userUid: req.authUser!.uid,
        bgId: String(req.params.bgId || '').trim(),
      });
      const updatedUser = await getFullUserView(req.authUser!.uid, { bypassCache: true });
      const hub = options.getRealtimeHub?.();
      if (updatedUser && hub) {
        const sanitized = sanitizeUserForClient(updatedUser);
        hub.sendToUser(req.authUser!.uid, { type: 'wallet:updated', coins: updatedUser.coins, user: sanitized });
        hub.sendToUser(req.authUser!.uid, { type: 'user:refresh', user: sanitized });
      }
      res.json({ ok: true, ...result, user: updatedUser ? sanitizeUserForClient(updatedUser) : null });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Background purchase failed.' });
    }
  });

  app.get('/api/room-levels', requireVerifiedSession, async (_req, res) => {
    try {
      const [levels, levelUpAnim] = await Promise.all([listRoomLevelConfigs(), getRoomLevelUpAnimConfig()]);
      res.json({ ok: true, levels, levelUpAnim });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load room levels.' });
    }
  });

  app.get('/api/animated-seats', requireVerifiedSession, async (_req, res) => {
    try {
      const styles = await listAnimatedSeatStyles(false);
      res.json({ ok: true, styles });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load animated seats.' });
    }
  });

  app.get('/api/vip/entitlements', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await getUserVipFeatureEntitlements(req.authUser!.uid);
      res.json({ ok: true, ...data });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load VIP entitlements.' });
    }
  });

  app.get('/api/referrals/me', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const summary = await getReferralSummaryForUser(req.authUser!.uid);
      res.json({ ok: true, referralSummary: summary });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load referral summary.' });
    }
  });

  app.post('/api/referrals/claim', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const inviteCode = String(req.body?.inviteCode || '').trim();
    if (!inviteCode) {
      res.status(400).json({ error: 'Invite code is required.' });
      return;
    }
    try {
      const result = await claimReferralCodeAtomic({
        invitedUid: req.authUser!.uid,
        inviteCode,
      });
      const hub = options.getRealtimeHub?.();
      hub?.sendToUser(result.inviterUid, { type: 'wallet:updated', coins: result.inviterCoins });
      hub?.sendToUser(req.authUser!.uid, { type: 'wallet:updated', coins: result.invitedCoins });
      const [user, referralSummary] = await Promise.all([
        getFullUserView(req.authUser!.uid, { bypassCache: true }),
        getReferralSummaryForUser(req.authUser!.uid),
      ]);
      res.json({
        ok: true,
        rewardCoins: result.rewardCoins,
        inviterPublicId: result.inviterPublicId,
        user: user ? sanitizeUserForClient(user) : null,
        referralSummary,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to claim referral reward.' });
    }
  });

  // =========================================================================
  // GIFTS, CHARM & TOP 50 RANKINGS (Weekly / Monthly / Overall)
  // =========================================================================
  app.get('/api/gifts', requireVerifiedSession, async (_req, res) => {
    const [rows, durations, categories, accessConfigs] = await Promise.all([
      db.select().from(gifts).where(eq(gifts.active, true)).orderBy(gifts.giftNumber),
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

  app.get('/api/gifts/cashback-rules', requireVerifiedSession, async (_req, res) => {
    const cfg = await getGiftCashbackConfig();
    res.json({
      ok: true,
      rules: {
        enabled: cfg.enabled,
        minReturnPct: cfg.minReturnPct,
        maxReturnPct: cfg.maxReturnPct,
        highReturnMinPct: cfg.highReturnMinPct,
        highReturnMaxPct: cfg.highReturnMaxPct,
        highReturnChancePct: cfg.highReturnChancePct,
        highReturnEveryNGifts: cfg.highReturnEveryNGifts,
        dailyUserCapCoins: cfg.dailyUserCapCoins,
      },
    });
  });

  app.get('/api/admin/cashback-config', requireAdmin, async (_req, res) => {
    const config = await getGiftCashbackConfig();
    res.json({ ok: true, config });
  });

  app.put('/api/admin/cashback-config', requireAdmin, async (req, res) => {
    const config = await updateGiftCashbackConfig({
      enabled: typeof req.body?.enabled === 'boolean' ? req.body.enabled : undefined,
      minReturnPct: req.body?.minReturnPct !== undefined ? Number(req.body.minReturnPct) : undefined,
      maxReturnPct: req.body?.maxReturnPct !== undefined ? Number(req.body.maxReturnPct) : undefined,
      highReturnMinPct: req.body?.highReturnMinPct !== undefined ? Number(req.body.highReturnMinPct) : undefined,
      highReturnMaxPct: req.body?.highReturnMaxPct !== undefined ? Number(req.body.highReturnMaxPct) : undefined,
      highReturnChancePct: req.body?.highReturnChancePct !== undefined ? Number(req.body.highReturnChancePct) : undefined,
      highReturnEveryNGifts: req.body?.highReturnEveryNGifts !== undefined ? Number(req.body.highReturnEveryNGifts) : undefined,
      dailyUserCapCoins: req.body?.dailyUserCapCoins !== undefined ? Number(req.body.dailyUserCapCoins) : undefined,
      dailyGlobalBudgetCoins: req.body?.dailyGlobalBudgetCoins !== undefined ? Number(req.body.dailyGlobalBudgetCoins) : undefined,
      disabledGiftIds: Array.isArray(req.body?.disabledGiftIds) ? req.body.disabledGiftIds.map(String) : undefined,
    });
    res.json({ ok: true, config });
  });

  // Backend-proxied YouTube Search for Video Room Theater (requires YOUTUBE_API_KEY env var)
  app.get('/api/youtube/search', requireVerifiedSession, async (req, res) => {
    const query = String(req.query.q || '').trim().slice(0, 120);
    if (!query) {
      res.json({ ok: true, items: [], configured: Boolean(process.env.YOUTUBE_API_KEY) });
      return;
    }
    const apiKey = process.env.YOUTUBE_API_KEY || '';
    if (!apiKey) {
      res.json({
        ok: true,
        configured: false,
        items: [],
        message: 'YouTube live search requires YOUTUBE_API_KEY to be configured on the server.',
      });
      return;
    }
    try {
      const url = new URL('https://www.googleapis.com/youtube/v3/search');
      url.searchParams.set('part', 'snippet');
      url.searchParams.set('type', 'video');
      url.searchParams.set('videoEmbeddable', 'true');
      url.searchParams.set('maxResults', '12');
      url.searchParams.set('q', query);
      url.searchParams.set('key', apiKey);
      const ytResp = await fetch(url.toString());
      if (!ytResp.ok) {
        res.json({ ok: true, configured: true, items: [], message: 'YouTube search temporarily unavailable.' });
        return;
      }
      const ytJson = (await ytResp.json()) as {
        items?: Array<{
          id?: { videoId?: string };
          snippet?: {
            title?: string;
            channelTitle?: string;
            thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
          };
        }>;
      };
      const items = (ytJson.items || [])
        .filter((it) => Boolean(it?.id?.videoId))
        .map((it) => ({
          videoId: String(it.id!.videoId),
          title: String(it.snippet?.title || 'YouTube Video'),
          channelTitle: String(it.snippet?.channelTitle || ''),
          thumbnailUrl: String(
            it.snippet?.thumbnails?.medium?.url || it.snippet?.thumbnails?.default?.url || ''
          ),
        }));
      res.json({ ok: true, configured: true, items });
    } catch {
      res.json({ ok: true, configured: true, items: [], message: 'Unable to reach YouTube search.' });
    }
  });

  app.get('/api/gifts/history', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const filterRaw = String(req.query.filter || 'all').toLowerCase();
      const filter = filterRaw === 'sent' ? 'sent' : filterRaw === 'received' ? 'received' : 'all';
      const limit = Math.min(80, Math.max(5, Math.floor(Number(req.query.limit || 40))));
      const items = await getGiftHistoryForUser(req.authUser!.uid, { filter, limit });
      res.json({ ok: true, items });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load gift history.' });
    }
  });

  app.get('/api/gifts/custom', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const [items, ent] = await Promise.all([
        getUserCustomGifts(req.authUser!.uid),
        getUserVipFeatureEntitlements(req.authUser!.uid).catch(() => null),
      ]);
      const nowUtc = new Date();
      const monthStart = new Date(Date.UTC(nowUtc.getUTCFullYear(), nowUtc.getUTCMonth(), 1, 0, 0, 0, 0));
      const monthlyUsed = items.filter((g) => {
        const dt = g.createdAt ? new Date(g.createdAt) : null;
        return dt && dt.getTime() >= monthStart.getTime();
      }).length;
      const isAdminCreator =
        isSuperAdminRole(req.authUser!.role) || isContentGiftAdminRole(req.authUser!.role);
      const monthlyLimit = isAdminCreator
        ? Math.max(5, ent?.customGiftMonthlyLimit ?? 0)
        : (ent?.customGiftMonthlyLimit ?? 0);
      res.json({
        ok: true,
        submissions: items,
        monthlyLimit,
        monthlyUsed,
        monthlyRemaining: Math.max(0, monthlyLimit - monthlyUsed),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load custom gifts.' });
    }
  });

  app.get('/api/gifts/my-submissions', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const items = await getUserCustomGifts(req.authUser!.uid);
      res.json({ ok: true, submissions: items });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load submissions.' });
    }
  });

  app.post('/api/gifts/submit', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const isAdminCreator =
      isSuperAdminRole(req.authUser!.role) || isContentGiftAdminRole(req.authUser!.role);
    let monthlyLimit = 5;
    let monthlyUsed = 0;
    if (!isAdminCreator) {
      const ent = await getUserVipFeatureEntitlements(req.authUser!.uid).catch(() => null);
      monthlyLimit = ent?.customGiftMonthlyLimit ?? 0;
      if (monthlyLimit <= 0) {
        res.status(403).json({
          error: 'Custom gift creation unlocks at active VIP 11 (2/month) and increases to 5/month at VIP 16.',
        });
        return;
      }
      const nowUtc = new Date();
      const monthStart = new Date(Date.UTC(nowUtc.getUTCFullYear(), nowUtc.getUTCMonth(), 1, 0, 0, 0, 0));
      const mySubmissions = await getUserCustomGifts(req.authUser!.uid).catch(() => []);
      monthlyUsed = mySubmissions.filter((g) => {
        const dt = g.createdAt ? new Date(g.createdAt) : null;
        return dt && dt.getTime() >= monthStart.getTime();
      }).length;
      if (monthlyUsed >= monthlyLimit) {
        res.status(429).json({
          error: `Monthly custom gift limit reached (${monthlyUsed}/${monthlyLimit}). Limit resets automatically at the start of next month.`,
          monthlyLimit,
          monthlyUsed,
          monthlyRemaining: 0,
        });
        return;
      }
    }
    try {
      const submission = await submitCustomGift({
        creatorUid: req.authUser!.uid,
        name: String(req.body?.name || ''),
        cost: Number(req.body?.cost || 100),
        charmValue: Number(req.body?.charmValue || req.body?.cost || 100),
        rarity: String(req.body?.rarity || 'Signature'),
        description: String(req.body?.description || ''),
        primaryColor: String(req.body?.primaryColor || '#F43F5E'),
        secondaryColor: String(req.body?.secondaryColor || '#F59E0B'),
        particleStyle: String(req.body?.particleStyle || 'heart'),
        artworkUrl: typeof req.body?.artworkUrl === 'string' ? req.body.artworkUrl : null,
        animationVideoUrl: typeof req.body?.animationVideoUrl === 'string' ? req.body.animationVideoUrl : null,
        videoFileName: typeof req.body?.videoFileName === 'string' ? req.body.videoFileName : null,
      });
      const nextUsed = monthlyUsed + 1;
      res.json({
        ok: true,
        submission,
        monthlyLimit,
        monthlyUsed: nextUsed,
        monthlyRemaining: Math.max(0, monthlyLimit - nextUsed),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Custom gift submission failed.' });
    }
  });

  // Per-room 4s throttle for expensive leaderboard/gift-count recomputations during heavy gift bursts
  const roomLeaderboardBroadcastAt = new Map<string, number>();

  app.post('/api/gifts/send', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const rl = consumeRateLimit(`gift_send:${req.authUser!.uid}`, 35, 10_000);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Gift burst rate limit reached. Please pause briefly.' });
      return;
    }
    const giftId = String(req.body?.giftId || '').trim();
    const rawRecipient = String(req.body?.recipientUid || '').trim();
    const roomId = typeof req.body?.roomId === 'string' && req.body.roomId.trim() ? req.body.roomId.trim() : undefined;
    const dmPeerUidRaw =
      typeof req.body?.dmPeerUid === 'string' && req.body.dmPeerUid.trim()
        ? req.body.dmPeerUid.trim()
        : undefined;
    const customMessage = typeof req.body?.customMessage === 'string' ? req.body.customMessage : undefined;
    const idempotencyKey =
      typeof req.body?.idempotencyKey === 'string' && req.body.idempotencyKey.trim()
        ? req.body.idempotencyKey.trim()
        : undefined;
    const usePackageItem = Boolean(req.body?.usePackageItem);
    const packageItemId =
      typeof req.body?.packageItemId === 'string' && req.body.packageItemId.trim()
        ? req.body.packageItemId.trim()
        : undefined;
    const quantity = Math.max(1, Math.min(999, Math.floor(Number(req.body?.quantity ?? 1))));

    if (!giftId || !rawRecipient) {
      res.status(400).json({ error: 'giftId and recipientUid required.' });
      return;
    }

    try {
      const resolvedRecipient = await resolveUserByUidOrPublicId(rawRecipient);
      const targetRecipientInternalUid = resolvedRecipient ? resolvedRecipient.uid : rawRecipient;
      const targetRecipientPublicId = resolvedRecipient ? resolvedRecipient.publicId : rawRecipient;

      if (!roomId && dmPeerUidRaw) {
        const resolvedDmPeer = await resolveUserByUidOrPublicId(dmPeerUidRaw);
        const dmPeerInternalUid = resolvedDmPeer?.uid || targetRecipientInternalUid;
        if (dmPeerInternalUid === req.authUser!.uid) {
          res.status(400).json({ error: 'You cannot send a DM gift to yourself.' });
          return;
        }
        if (await isBlockedBetween(req.authUser!.uid, dmPeerInternalUid)) {
          res.status(403).json({ error: 'Cannot send gift because a block is active.' });
          return;
        }
      }

      const giftRes = await sendGiftAtomic({
        senderUid: req.authUser!.uid,
        recipientUid: targetRecipientInternalUid,
        giftId,
        quantity,
        roomId,
        customMessage,
        idempotencyKey,
        usePackageItem,
        packageItemId,
      });
      const updatedUser = await getFullUserView(req.authUser!.uid, { bypassCache: true });
      const hub = options.getRealtimeHub?.();
      let dmMessageSerialized: Record<string, unknown> | null = null;

      if (!giftRes.deduplicated) {
        const coinsSpent = Number(giftRes.gift.cost ?? 0) * giftRes.quantity;
        const unitGiftCost = Number(giftRes.gift.cost ?? 0);
        const isSuperBigGift =
          unitGiftCost >= 150_000 ||
          giftRes.gift.category === 'super' ||
          Boolean(giftRes.gift.fullScreenAnimation);
        const isBigGift =
          isSuperBigGift ||
          giftRes.gift.category === 'vip' ||
          coinsSpent >= 500 ||
          giftRes.gift.rarity !== 'Standard' ||
          Boolean(customMessage);

        if (roomId) {
          const [durations, recProfileRows, roomMetaRows] = await Promise.all([
            getGiftAnimationDurations().catch(() => ({} as Record<string, number>)),
            resolvedRecipient
              ? db
                  .select({ displayName: profiles.displayName })
                  .from(profiles)
                  .where(eq(profiles.userUid, resolvedRecipient.uid))
                  .limit(1)
                  .catch(() => [] as Array<{ displayName: string }>)
              : Promise.resolve([] as Array<{ displayName: string }>),
            db
              .select({
                title: voiceRooms.title,
                roomCode: voiceRooms.roomCode,
                isLocked: voiceRooms.isLocked,
              })
              .from(voiceRooms)
              .where(eq(voiceRooms.id, roomId))
              .limit(1)
              .catch(() => [] as Array<{ title: string; roomCode: string | null; isLocked: boolean }>),
          ]);
          const recipientDisplayName = recProfileRows[0]?.displayName || targetRecipientPublicId;
          const serializedGift = {
            ...giftRes.gift,
            customArtworkUrl: giftRes.gift.artworkUrl || undefined,
            customVideoUrl: giftRes.gift.animationUrl || undefined,
            animationDurationMs: Math.max(7000, durations[giftRes.gift.id] ?? 7000),
          };
          hub?.broadcastToRoom(roomId, {
            type: 'room:gift-fx',
            roomId,
            txId: giftRes.txId,
            gift: serializedGift,
            giftImageUrl: serializedGift.customArtworkUrl || null,
            quantity: giftRes.quantity,
            coinsSpent,
            coinsCreditedToRecipient: Number(giftRes.coinsCreditedToRecipient ?? 0),
            isPackageGift: usePackageItem,
            isBigGift,
            isSuperBigGift,
            senderUid: req.authUser!.publicId,
            senderName: req.authUser!.name,
            senderPhotoUrl: req.authUser!.photoUrl || null,
            senderVipLevel: req.authUser!.vipLevel,
            senderCharmLevel: req.authUser!.charmLevel,
            recipientUid: targetRecipientPublicId,
            recipientName: recipientDisplayName,
            charmEarned: giftRes.charmAwarded,
            randomCoinsEarned: giftRes.bonusCoins,
            customMessage,
          });
          // Authoritative Gifting PK scoring: uses configured gift Charm Value (charmAwarded), NEVER coin price
          hub?.recordPkGiftCharm(
            roomId,
            targetRecipientInternalUid,
            targetRecipientPublicId,
            giftRes.charmAwarded,
            giftRes.txId
          );
          // Authoritative Relationship Advancement 5-Chest charm tracking (only counts gifts exchanged between active relationship partners occupying the 2 relationship seats)
          recordRelationshipAdvancementGiftCharm({
            roomId,
            senderUid: req.authUser!.uid,
            recipientUid: targetRecipientInternalUid,
            charmAwarded: giftRes.charmAwarded,
          })
            .then((relRes) => {
              if (relRes.updated) {
                hub?.broadcastToRoom(roomId, {
                  type: 'room:rel-adv-updated',
                  roomId,
                  pairKey: relRes.pairKey,
                  cumulativeCharm: relRes.cumulativeCharm,
                });
              }
            })
            .catch(() => {});
          const roomMeta = roomMetaRows[0];
          const evalGiftBanner = await evaluateAndRecordGiftServerBanner({
            txId: giftRes.txId,
            roomId,
            roomCode: roomMeta?.roomCode || roomId,
            roomTitle: roomMeta?.title || 'Voice Room',
            roomLocked: Boolean(roomMeta?.isLocked),
            senderUid: req.authUser!.uid,
            senderPublicId: req.authUser!.publicId,
            senderName: req.authUser!.name,
            senderPhotoUrl: req.authUser!.photoUrl || null,
            senderVipLevel: req.authUser!.vipLevel,
            recipientUid: targetRecipientInternalUid,
            recipientPublicId: targetRecipientPublicId,
            recipientName: recipientDisplayName,
            gift: serializedGift,
            quantity: giftRes.quantity,
            coinsSpent,
            charmEarned: giftRes.charmAwarded,
            customMessage: customMessage || null,
            isSuperBigGift,
          }).catch(() => ({ bannerPayload: null, bannerPayloads: [] as Record<string, unknown>[] }));
          const allBannerPayloads =
            evalGiftBanner.bannerPayloads && evalGiftBanner.bannerPayloads.length > 0
              ? evalGiftBanner.bannerPayloads
              : evalGiftBanner.bannerPayload
                ? [evalGiftBanner.bannerPayload]
                : [];
          for (const bp of allBannerPayloads) {
            hub?.broadcastAll(bp);
          }
          if (giftRes.roomXpResult) {
            sharedRoomsCache = null;
            hub?.broadcastToRoom(roomId, {
              type: 'room:exp-updated',
              roomId: giftRes.roomXpResult.roomId,
              roomLevel: giftRes.roomXpResult.roomLevel,
              roomXp: giftRes.roomXpResult.roomXp,
              nextLevelRequiredExp: giftRes.roomXpResult.nextLevelRequiredExp,
              bgThemeId: giftRes.roomXpResult.bgThemeId,
              leveledUp: giftRes.roomXpResult.leveledUp,
              unlockedBackgrounds: giftRes.roomXpResult.unlockedBackgrounds,
              unlockedBenefits: giftRes.roomXpResult.unlockedBenefits,
              addedXp: giftRes.roomXpResult.addedXp,
            });
            if (giftRes.roomXpResult.leveledUp) {
              hub?.broadcastToRoom(roomId, {
                type: 'room:level_up',
                event: {
                  id: `rlu-${giftRes.roomXpResult.roomId}-${giftRes.roomXpResult.roomLevel}-${Date.now()}`,
                  roomId: giftRes.roomXpResult.roomId,
                  roomName: giftRes.roomXpResult.roomName || roomMeta?.title || 'Voice Room',
                  oldLevel: giftRes.roomXpResult.oldLevel,
                  newLevel: giftRes.roomXpResult.roomLevel,
                  unlockedBenefits: giftRes.roomXpResult.unlockedBenefits || [],
                  levelUpAnimationUrl: giftRes.roomXpResult.levelUpAnimationUrl || null,
                  createdAt: new Date().toISOString(),
                },
              });
              hub?.broadcastAll({ type: 'room:list-updated', updatedRoomId: giftRes.roomXpResult.roomId });
            }
          }
          if (
            typeof giftRes.vipUpgradedTo === 'number' &&
            giftRes.vipUpgradedTo > Number(giftRes.vipUpgradedFrom ?? 0)
          ) {
            void maybeRecordVipUpgradeBroadcast({
              userUid: req.authUser!.uid,
              fromLevel: Number(giftRes.vipUpgradedFrom ?? 0),
              toLevel: giftRes.vipUpgradedTo,
            })
              .then((evt) => {
                if (evt) hub?.broadcastAll({ type: 'vip:level_up_banner', event: evt });
              })
              .catch(() => {});
          }
          if (giftRes.ptsResult && giftRes.ptsResult.awardedPts > 0) {
            hub?.broadcastToRoom(roomId, {
              type: 'room:pts-updated',
              roomId,
              userUid: req.authUser!.publicId,
              awardedPts: giftRes.ptsResult.awardedPts,
              totalUserPts: giftRes.ptsResult.totalUserPts,
              roomTotalPts: giftRes.ptsResult.roomTotalPts,
              eventType: 'gift',
            });
          }
          const lastLbAt = roomLeaderboardBroadcastAt.get(roomId) ?? 0;
          if (Date.now() - lastLbAt >= 4_000) {
            roomLeaderboardBroadcastAt.set(roomId, Date.now());
            void getRoomContributionLeaderboards(roomId)
              .then((contrib) => {
                hub?.broadcastToRoom(roomId, {
                  type: 'room:contribution-updated',
                  roomId: contrib.roomId,
                  daily: contrib.daily,
                  weekly: contrib.weekly,
                  total: contrib.total,
                });
              })
              .catch(() => {});
            void getRoomGiftPurchaseCounts(roomId)
              .then((giftCountsByGiftId) => {
                hub?.broadcastToRoom(roomId, {
                  type: 'room:gift-counts',
                  roomId,
                  giftCountsByGiftId,
                });
              })
              .catch(() => {});
          }
        } else if (dmPeerUidRaw && resolvedRecipient && resolvedRecipient.uid !== req.authUser!.uid) {
          const [durations, recProfileRows] = await Promise.all([
            getGiftAnimationDurations().catch(() => ({} as Record<string, number>)),
            db
              .select({ displayName: profiles.displayName })
              .from(profiles)
              .where(eq(profiles.userUid, resolvedRecipient.uid))
              .limit(1),
          ]);
          const recipientDisplayName = recProfileRows[0]?.displayName || targetRecipientPublicId;
          const serializedGift = {
            ...giftRes.gift,
            customArtworkUrl: giftRes.gift.artworkUrl || undefined,
            customVideoUrl: giftRes.gift.animationUrl || undefined,
            animationDurationMs: Math.max(7000, durations[giftRes.gift.id] ?? 7000),
          };
          const giftMeta = {
            giftId: giftRes.gift.id,
            giftName: giftRes.gift.name,
            giftCost: Number(giftRes.gift.cost ?? 0),
            quantity: giftRes.quantity,
            coinsSpent,
            charmEarned: giftRes.charmAwarded,
            bonusCoins: giftRes.bonusCoins,
            artworkUrl: giftRes.gift.artworkUrl || null,
            videoUrl: giftRes.gift.animationUrl || null,
            giftNumber: giftRes.gift.giftNumber || 1,
            rarity: giftRes.gift.rarity || 'Standard',
            customMessage: customMessage || null,
          };
          const threadId = makeDmThreadId(req.authUser!.uid, resolvedRecipient.uid);
          const [savedDm] = await db
            .insert(messages)
            .values({
              scope: 'dm',
              threadId,
              senderUid: req.authUser!.uid,
              recipientUid: resolvedRecipient.uid,
              body: JSON.stringify(giftMeta),
              imageUrl: giftRes.gift.artworkUrl || null,
              kind: 'gift',
            })
            .returning();

          dmMessageSerialized = {
            ...savedDm,
            senderUid: req.authUser!.publicId,
            recipientUid: targetRecipientPublicId,
            senderName: req.authUser!.name,
            senderPublicId: req.authUser!.publicId,
            recipientPublicId: targetRecipientPublicId,
            status: 'delivered',
            readAt: null,
            giftMeta,
          };
          hub?.sendToUser(req.authUser!.uid, { type: 'dm:message', message: dmMessageSerialized });
          hub?.sendToUser(resolvedRecipient.uid, { type: 'dm:message', message: dmMessageSerialized });
          const dmGiftFxPayload = {
            type: 'dm:gift',
            threadId,
            gift: serializedGift,
            quantity: giftRes.quantity,
            coinsSpent,
            isBigGift,
            isSuperBigGift,
            senderUid: req.authUser!.publicId,
            senderName: req.authUser!.name,
            senderPhotoUrl: req.authUser!.photoUrl || null,
            senderVipLevel: req.authUser!.vipLevel,
            senderCharmLevel: req.authUser!.charmLevel,
            recipientUid: targetRecipientPublicId,
            recipientName: recipientDisplayName,
            charmEarned: giftRes.charmAwarded,
            randomCoinsEarned: giftRes.bonusCoins,
            customMessage: customMessage || null,
          };
          hub?.sendToUser(req.authUser!.uid, dmGiftFxPayload);
          hub?.sendToUser(resolvedRecipient.uid, dmGiftFxPayload);
        }

        hub?.sendToUser(targetRecipientInternalUid, {
          type: 'gift:received',
          gift: {
            ...giftRes.gift,
            customArtworkUrl: giftRes.gift.artworkUrl || undefined,
            customVideoUrl: giftRes.gift.animationUrl || undefined,
          },
          quantity: giftRes.quantity,
          coinsSpent,
          bonusCoinsEarned: 0,
          senderUid: req.authUser!.publicId,
          senderName: req.authUser!.name,
          senderVipLevel: req.authUser!.vipLevel,
          senderCharmLevel: req.authUser!.charmLevel,
          roomId: roomId || null,
          charmEarned: giftRes.charmAwarded,
          customMessage: customMessage || null,
          unlockedProfileAnimation: giftRes.unlockedProfileAnimation || null,
        });
        if (targetRecipientInternalUid !== req.authUser!.uid) {
          void logCpGiftIfPartners({
            senderUid: req.authUser!.uid,
            recipientUid: targetRecipientInternalUid,
            giftName: giftRes.gift.name,
            quantity: giftRes.quantity,
            charmAwarded: giftRes.charmAwarded,
            coinsSpent,
          })
            .then(async (cpMatch) => {
              if (!cpMatch) {
                // Single friends exchanging gifts may cross the 1,000 Guard Charm threshold -> refresh radar
                hub?.sendToUser(req.authUser!.uid, { type: 'cp:radar:updated', reason: 'gift_charm' });
                hub?.sendToUser(targetRecipientInternalUid, { type: 'cp:radar:updated', reason: 'gift_charm' });
                return;
              }
              const expAward = await awardSoulRealmExpForCoupleGift(
                req.authUser!.uid,
                targetRecipientInternalUid,
                coinsSpent,
                giftRes.txId || `g_${Date.now()}_${req.authUser!.uid}`
              ).catch(() => null);
              const [senderCpState, recipientCpState] = await Promise.all([
                getCpStateForUser(req.authUser!.uid).catch(() => null),
                getCpStateForUser(targetRecipientInternalUid).catch(() => null),
              ]);
              if (senderCpState) {
                hub?.sendToUser(req.authUser!.uid, { type: 'cp:updated', cpState: senderCpState });
              }
              if (recipientCpState) {
                hub?.sendToUser(targetRecipientInternalUid, { type: 'cp:updated', cpState: recipientCpState });
              }
              if (expAward && expAward.applied) {
                const expPayload = {
                  type: 'cp:realm:exp_updated',
                  relationshipId: expAward.relationshipId,
                  delta: expAward.delta,
                  expAfter: expAward.expAfter,
                  levelAfter: expAward.levelAfter,
                  source: 'cp_gift',
                };
                hub?.sendToUser(req.authUser!.uid, expPayload);
                hub?.sendToUser(targetRecipientInternalUid, expPayload);
                if (expAward.leveledUp) {
                  const lvlPayload = {
                    type: 'cp:realm:level_up',
                    relationshipId: expAward.relationshipId,
                    prevLevel: expAward.prevLevel,
                    level: expAward.levelAfter,
                    stageName: expAward.stageName,
                    expAfter: expAward.expAfter,
                  };
                  const evolvedPayload = {
                    ...lvlPayload,
                    type: 'cp:realm:island_evolved',
                  };
                  hub?.sendToUser(req.authUser!.uid, lvlPayload);
                  hub?.sendToUser(targetRecipientInternalUid, lvlPayload);
                  hub?.sendToUser(req.authUser!.uid, evolvedPayload);
                  hub?.sendToUser(targetRecipientInternalUid, evolvedPayload);
                }
              }
            })
            .catch(() => {});
        }
        // Deliver offline push notification via FCM if recipient is not connected via WebSocket
        if (targetRecipientInternalUid !== req.authUser!.uid && !hub?.isUserOnline(targetRecipientInternalUid)) {
          void fcmPush
            .sendToUser({
              userUid: targetRecipientInternalUid,
              title: `${req.authUser!.name} sent you a gift!`,
              body: `${giftRes.quantity}x ${giftRes.gift.name} (+${giftRes.charmAwarded} Charm)`,
              data: {
                type: 'gift',
                roomId: roomId || '',
                senderPublicId: req.authUser!.publicId,
              },
            })
            .catch(() => {});
        }
        if (updatedUser) {
          hub?.sendToUser(req.authUser!.uid, {
            type: 'wallet:updated',
            coins: updatedUser.coins,
            user: sanitizeUserForClient(updatedUser),
          });
        }
        if (
          resolvedRecipient &&
          resolvedRecipient.uid !== req.authUser!.uid
        ) {
          const recFull = await getFullUserView(resolvedRecipient.uid, { bypassCache: true }).catch(() => null);
          if (recFull) {
            hub?.sendToUser(resolvedRecipient.uid, {
              type: 'wallet:updated',
              coins: recFull.coins,
              user: sanitizeUserForClient(recFull),
            });
            if (giftRes.unlockedProfileAnimation) {
              hub?.sendToUser(resolvedRecipient.uid, {
                type: 'user:refresh',
                user: sanitizeUserForClient(recFull),
              });
            }
          }
        }
      }

      let updatedSenderInventory: Array<Record<string, unknown>> | undefined;
      if (usePackageItem) {
        const nowCheck = Date.now();
        const senderInvRows = await db
          .select()
          .from(userInventory)
          .where(eq(userInventory.userUid, req.authUser!.uid))
          .catch(() => []);
        const senderIsAdmin = isAppAdminRole(req.authUser!.role);
        updatedSenderInventory = senderInvRows
          .filter(
            (inv) =>
              (senderIsAdmin || !EXCLUSIVE_SYSTEM_ITEM_IDS.has(inv.itemId)) &&
              (!inv.expiresAt || new Date(inv.expiresAt).getTime() > nowCheck) &&
              Number(inv.quantity ?? 1) > 0
          )
          .map((inv) => ({ ...inv, userUid: req.authUser!.publicId }));
        hub?.sendToUser(req.authUser!.uid, {
          type: 'inventory:updated',
          inventory: updatedSenderInventory,
        });
        if (resolvedRecipient && resolvedRecipient.uid !== req.authUser!.uid) {
          const recInvRows = await db
            .select()
            .from(userInventory)
            .where(eq(userInventory.userUid, resolvedRecipient.uid))
            .catch(() => []);
          const recIsAdmin = isAppAdminRole(resolvedRecipient.role);
          hub?.sendToUser(resolvedRecipient.uid, {
            type: 'inventory:updated',
            inventory: recInvRows
              .filter(
                (inv) =>
                  (recIsAdmin || !EXCLUSIVE_SYSTEM_ITEM_IDS.has(inv.itemId)) &&
                  (!inv.expiresAt || new Date(inv.expiresAt).getTime() > nowCheck) &&
                  Number(inv.quantity ?? 1) > 0
              )
              .map((inv) => ({ ...inv, userUid: resolvedRecipient.publicId })),
          });
        }
      }

      res.json({
        ok: true,
        txId: giftRes.txId,
        deduplicated: Boolean(giftRes.deduplicated),
        charmEarned: giftRes.charmAwarded,
        coinsCreditedToRecipient: Number(giftRes.coinsCreditedToRecipient ?? 0),
        randomCoinsEarned: giftRes.bonusCoins,
        vipPointsEarned: giftRes.vipPointsEarned,
        roomXpResult: giftRes.roomXpResult || null,
        ptsResult: giftRes.ptsResult || null,
        dmMessage: dmMessageSerialized,
        user: updatedUser ? sanitizeUserForClient(updatedUser) : null,
        ...(updatedSenderInventory !== undefined ? { inventory: updatedSenderInventory } : {}),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gift send failed.';
      if (msg.startsWith('VIP_LEVEL_REQUIRED:')) {
        const reqLvl = msg.split(':')[1] || '1';
        res.status(403).json({ error: `Active VIP ${reqLvl} or higher is required to send this gift.` });
        return;
      }
      if (msg === 'SUPER_GIFT_RESTRICTED') {
        res.status(403).json({ error: 'You do not have permission to send this exclusive Special Gift.' });
        return;
      }
      res.status(400).json({ error: msg === 'INSUFFICIENT_COINS' ? 'Insufficient coins balance.' : msg });
    }
  });

  app.get('/api/rankings', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const rawPeriod = String(req.query.period || 'today').toLowerCase();
    const rawCategory = String(req.query.category || 'popularity').toLowerCase();
    const leaderboard = await getTop50Rankings(rawPeriod, rawCategory);
    const myRank = await getMyRankForLeaderboard(req.authUser!.uid, rawPeriod, rawCategory, leaderboard);
    res.json({
      ok: true,
      period: rawPeriod,
      category: rawCategory,
      leaderboard,
      myRank,
      currentUser: sanitizeUserForClient(req.authUser!),
    });
  });

  // =========================================================================
  // TASKS (DAILY / WEEKLY / EVENT)
  // =========================================================================
  app.get('/api/tasks', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const [list, claimedTaskChests] = await Promise.all([
      getUserTasksWithProgress(req.authUser!.uid),
      getClaimedTaskChests(req.authUser!.uid),
    ]);
    res.json({
      ok: true,
      tasks: list,
      claimedTaskChests,
      tasksMeta: getDailyResetMetadata(),
    });
  });

  app.post('/api/tasks/:taskId/claim', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await claimTaskRewardAtomic(req.authUser!.uid, String(req.params.taskId));
      const [user, claimedTaskChests, latestTasks] = await Promise.all([
        getFullUserView(req.authUser!.uid, { bypassCache: true }),
        getClaimedTaskChests(req.authUser!.uid),
        getUserTasksWithProgress(req.authUser!.uid),
      ]);
      const hub = options.getRealtimeHub?.();
      if (user) {
        hub?.sendToUser(req.authUser!.uid, {
          type: 'wallet:updated',
          coins: user.coins,
          user: sanitizeUserForClient(user),
        });
      }
      res.json({
        ok: true,
        coinsAwarded: result.coinsAwarded,
        tasks: latestTasks,
        claimedTaskChests,
        user: user ? sanitizeUserForClient(user) : null,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Task claim failed.';
      const status = msg === 'TASK_ALREADY_CLAIMED' ? 409 : 400;
      res.status(status).json({ error: msg });
    }
  });

  app.post('/api/tasks/chests/:step/claim', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const step = Number(req.params.step);
      const result = await claimTaskChestAtomic(req.authUser!.uid, step);
      const [user, claimedTaskChests, latestTasks] = await Promise.all([
        getFullUserView(req.authUser!.uid, { bypassCache: true }),
        getClaimedTaskChests(req.authUser!.uid),
        getUserTasksWithProgress(req.authUser!.uid),
      ]);
      const hub = options.getRealtimeHub?.();
      if (user) {
        hub?.sendToUser(req.authUser!.uid, {
          type: 'wallet:updated',
          coins: user.coins,
          user: sanitizeUserForClient(user),
        });
      }
      res.json({
        ok: true,
        step: result.step,
        label: result.label,
        coinsAwarded: result.coinsAwarded,
        tasks: latestTasks,
        claimedTaskChests,
        user: user ? sanitizeUserForClient(user) : null,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Chest claim failed.';
      const status = msg === 'CHEST_ALREADY_CLAIMED' ? 409 : 400;
      res.status(status).json({ error: msg });
    }
  });

  // =========================================================================
  // VOICE ROOMS
  // =========================================================================
  app.get('/api/rooms', requireVerifiedSession, async (_req: AuthenticatedRequest, res) => {
    await ensureSeedData();
    await ensureVoiceRoomsHaveOwners();
    const hub = options.getRealtimeHub?.();
    if (Date.now() - lastOfficialRoomCheckAt > 15_000) {
      lastOfficialRoomCheckAt = Date.now();
      const autoClosed = await ensureOfficialRoomsSecurityState(
        hub?.getOfficialRoomsWithLiveAppAdmin(),
        hub?.getRoomsInGracePeriod()
      ).catch(() => [] as string[]);
      if (autoClosed.length > 0) sharedRoomsCache = null;
    }
    const { rows, uidMap, ownerMetaByUid } = await getSharedRoomsSnapshot();
    res.json({
      ok: true,
      rooms: rows.map((r) => ({
        ...serializeVoiceRoomForClient(r, uidMap, hub ? hub.getRoomParticipants(r.id).length : 0),
        hasActiveGame: hub ? hub.hasActiveGameInRoom(r.id, r) : false,
        ownerPhotoUrl: ownerMetaByUid[r.ownerUid]?.photoUrl ?? null,
        ownerEquippedFrameId: ownerMetaByUid[r.ownerUid]?.equippedFrameId ?? null,
        ownerIsOfficialAdmin: ownerMetaByUid[r.ownerUid]?.isOfficialAdmin ?? false,
      })),
    });
  });

  app.get('/api/rooms/level-benefits', requireVerifiedSession, async (_req: AuthenticatedRequest, res) => {
    try {
      const items = await getRoomHighLevelBenefits();
      res.json({ ok: true, items });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load room level benefits.' });
    }
  });

  app.get('/api/rooms/:roomId', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const requested = String(req.params.roomId || '').trim();
    if (!requested) {
      res.status(400).json({ ok: false, error: 'Missing roomId.' });
      return;
    }
    await ensureSeedData();
    await ensureVoiceRoomsHaveOwners();
    const hub = options.getRealtimeHub?.();
    if (Date.now() - lastOfficialRoomCheckAt > 15_000) {
      lastOfficialRoomCheckAt = Date.now();
      const autoClosed = await ensureOfficialRoomsSecurityState(
        hub?.getOfficialRoomsWithLiveAppAdmin(),
        hub?.getRoomsInGracePeriod()
      ).catch(() => [] as string[]);
      if (autoClosed.length > 0) sharedRoomsCache = null;
    }

    const [room] = await db
      .select()
      .from(voiceRooms)
      .where(or(eq(voiceRooms.id, requested), eq(voiceRooms.roomCode, requested)));

    if (!room) {
      res.status(404).json({ ok: false, error: 'Voice room not found.' });
      return;
    }

    const activeKick = findActiveRoomKickForUser(
      room,
      req.authUser!.uid,
      req.authUser!.publicId,
      req.authUser!.role
    );
    if (activeKick) {
      const errorMsg =
        activeKick.kind === '15m' && activeKick.expiresAt
          ? `You were kicked from this room for 15 minutes. Please try again in ${Math.max(1, Math.ceil((Date.parse(activeKick.expiresAt) - Date.now()) / 60_000))} minute(s).`
          : 'You have been permanently kicked from this room and cannot enter.';
      res.status(403).json({
        ok: false,
        code: 'ROOM_KICKED',
        kind: activeKick.kind,
        expiresAt: activeKick.expiresAt,
        error: errorMsg,
      });
      return;
    }

    const actorIsAppAdmin = isAppAdminRole(req.authUser!.role);
    const actorIsCoOwner = !room.isOfficial && getRoomCoOwnerUids(room).includes(req.authUser!.uid);
    const actorIsOwnerOrRoomAdmin = room.isOfficial
      ? actorIsAppAdmin
      : room.ownerUid === req.authUser!.uid ||
        actorIsCoOwner ||
        (Array.isArray(room.adminUids) && room.adminUids.includes(req.authUser!.uid)) ||
        actorIsAppAdmin;

    if (room.status === 'closed' && !actorIsOwnerOrRoomAdmin) {
      res.status(403).json({
        ok: false,
        closed: true,
        error: room.closedReason || DEFAULT_ROOM_CLOSED_REASON,
      });
      return;
    }

    const uidMap = await mapUidsToPublicIds([
      room.ownerUid,
      ...getRoomCoOwnerUids(room),
      ...getRoomPermanentMemberUids(room),
      ...(Array.isArray(room.adminUids) ? room.adminUids : []),
    ]);
    res.json({
      ok: true,
      room: {
        ...serializeVoiceRoomForClient(room, uidMap, hub ? hub.getRoomParticipants(room.id).length : 0),
        hasActiveGame: hub ? hub.hasActiveGameInRoom(room.id, room) : false,
      },
    });
  });

  app.get('/api/rooms/:roomId/contributions', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const roomId = String(req.params.roomId || '').trim();
    if (!roomId) {
      res.status(400).json({ ok: false, error: 'Missing roomId.' });
      return;
    }
    try {
      const data = await getRoomContributionLeaderboards(roomId);
      res.json({ ok: true, ...data });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load room contributions.' });
    }
  });

  app.post('/api/rooms/:roomId/reopen', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const roomId = String(req.params.roomId || '').trim();
    if (!roomId) {
      res.status(400).json({ error: 'Missing roomId.' });
      return;
    }
    try {
      const reopened = await reopenVoiceRoom({
        roomId,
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
      res.json({
        ok: true,
        room: reopened,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reopen room.';
      const status = msg.toLowerCase().includes('only ') ? 403 : msg.includes('not found') ? 404 : 400;
      res.status(status).json({ error: msg });
    }
  });

  app.post('/api/rooms/:roomId/verify-passcode', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const roomId = String(req.params.roomId || '').trim();
    const passcode = String(req.body?.passcode || '').trim();
    if (!roomId || !passcode) {
      res.status(400).json({ error: 'Room passcode is required.' });
      return;
    }
    const [room] = await db
      .select()
      .from(voiceRooms)
      .where(or(eq(voiceRooms.id, roomId), eq(voiceRooms.roomCode, roomId)));
    if (!room) {
      res.status(404).json({ error: 'Voice room not found.' });
      return;
    }
    if (!room.isLocked || !room.passcodeHash) {
      res.json({ ok: true });
      return;
    }
    const candidateHash = crypto
      .createHash('sha256')
      .update(`${SESSION_SECRET}:${passcode}`)
      .digest('hex');
    if (candidateHash !== room.passcodeHash) {
      res.status(403).json({ error: 'Incorrect room password. Please try again.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/rooms', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    if (req.body?.isOfficial === true && !isSuperAdminRole(req.authUser!.role)) {
      res.status(403).json({ error: 'Only Super Admin can create Official Voice Rooms.' });
      return;
    }
    const title = String(req.body?.title || '').trim();
    const topic = String(req.body?.topic || 'Open Voice Sanctuary').trim();
    const categoryRaw = String(req.body?.category || 'Popular').trim();
    const category = ['Popular', 'Music', 'Chats', 'Teenagers'].includes(categoryRaw)
      ? categoryRaw
      : 'Popular';
    const seatCapacityRaw = Number(req.body?.seatCapacity || 10);
    const seatCapacity = [10, 15].includes(seatCapacityRaw) ? seatCapacityRaw : 10;
    const ambianceRaw = String(req.body?.ambiance || 'indigo').trim().toLowerCase();
    const ambiance = ['indigo', 'saffron', 'emerald', 'crimson'].includes(ambianceRaw)
      ? ambianceRaw
      : 'indigo';
    const dpUrlRaw = typeof req.body?.dpUrl === 'string' ? req.body.dpUrl.trim() : '';
    const dpUrl =
      dpUrlRaw && isSafeMediaReference(dpUrlRaw) && dpUrlRaw.length <= 2_500_000
        ? dpUrlRaw
        : null;

    if (!title) {
      res.status(400).json({ error: 'Room name is required.' });
      return;
    }

    const customCodeRaw = String(req.body?.roomCode || '').trim();
    if (customCodeRaw && !/^\d{6}$/.test(customCodeRaw)) {
      res.status(400).json({ error: 'Room ID must be a 6-digit number (100000–999999).' });
      return;
    }

    const wantLock = Boolean(req.body?.isRoomLocked ?? req.body?.isLocked);
    const rawPasscode = String(req.body?.roomPasscode ?? req.body?.passcode ?? '').trim();
    if (wantLock && rawPasscode.length < 4) {
      res.status(400).json({ error: 'Please provide a 4-digit room password when lock is enabled.' });
      return;
    }
    const passcodeHash =
      wantLock && rawPasscode
        ? crypto.createHash('sha256').update(`${SESSION_SECRET}:${rawPasscode}`).digest('hex')
        : null;

    const roomModeRaw = String(req.body?.roomMode || 'Normal').trim();
    const roomMode = ['Normal', 'Relationship', 'Video', 'Music', 'PK', 'Party'].includes(roomModeRaw)
      ? roomModeRaw
      : 'Normal';
    const bgThemeByAmbiance: Record<string, string> = {
      indigo: 'bg-lv1-midnight-black',
      saffron: 'bg-lv1-obsidian-velvet',
      emerald: 'bg-lv1-midnight-black',
      crimson: 'bg-lv1-obsidian-velvet',
    };

    const vipEnt = await getUserVipFeatureEntitlements(req.authUser!.uid).catch(() => null);
    const maxPersonalRooms =
      isAppAdminRole(req.authUser!.role) || vipEnt?.entitlements.create2PermanentRooms ? 2 : 1;

    const id = `room-${crypto.randomBytes(4).toString('hex')}`;
    let assignedRoomCode = customCodeRaw;
    let created: typeof voiceRooms.$inferSelect;
    try {
      created = await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${req.authUser!.uid}))`);
        const existingOwned = await tx
          .select({ id: voiceRooms.id })
          .from(voiceRooms)
          .where(and(eq(voiceRooms.ownerUid, req.authUser!.uid), eq(voiceRooms.isOfficial, false)));
        if (existingOwned.length >= maxPersonalRooms) {
          throw new Error('ROOM_LIMIT_REACHED');
        }
        if (customCodeRaw) {
          const [dupInsideTx] = await tx
            .select({ id: voiceRooms.id })
            .from(voiceRooms)
            .where(or(eq(voiceRooms.roomCode, customCodeRaw), eq(voiceRooms.id, customCodeRaw)));
          if (dupInsideTx) {
            throw new Error('ROOM_CODE_TAKEN');
          }
          assignedRoomCode = customCodeRaw;
        } else {
          let candidate = '';
          for (let attempt = 0; attempt < 30; attempt += 1) {
            const code = String(crypto.randomInt(100_000, 1_000_000));
            const [dup] = await tx
              .select({ id: voiceRooms.id })
              .from(voiceRooms)
              .where(or(eq(voiceRooms.roomCode, code), eq(voiceRooms.id, code)))
              .limit(1);
            if (!dup) {
              candidate = code;
              break;
            }
          }
          if (!candidate) {
            throw new Error('Could not allocate unique 6-digit Room ID. Please retry.');
          }
          assignedRoomCode = candidate;
        }
        const [inserted] = await tx
          .insert(voiceRooms)
          .values({
            id,
            roomCode: assignedRoomCode,
            title: title.slice(0, 60),
            topic: topic.slice(0, 120),
            category,
            ownerUid: req.authUser!.uid,
            hostName: req.authUser!.name,
            seatCapacity,
            activeSpeakerSlots: Math.max(15, seatCapacity),
            isOfficial: false,
            isLocked: wantLock && Boolean(passcodeHash),
            passcodeHash,
            dpUrl,
            status: 'active',
            bgThemeId: bgThemeByAmbiance[ambiance] || 'bg-lv1-midnight-black',
            ambiance,
            roomSettings: {
              roomMode,
              partnerSeatMode: 'Enable All',
              membershipFeeCoins: 0,
            },
          })
          .returning();
        return inserted;
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'ROOM_LIMIT_REACHED') {
        res.status(409).json({
          error:
            maxPersonalRooms >= 2
              ? 'You have reached the maximum of 2 personal Voice Rooms.'
              : 'You can only create 1 personal Voice Room (unlock 2 Permanent Rooms via VIP privilege).',
        });
        return;
      }
      if (err instanceof Error && err.message === 'ROOM_CODE_TAKEN') {
        res.status(409).json({ error: `Room ID "${assignedRoomCode}" is already taken. Choose a unique Room ID.` });
        return;
      }
      throw err;
    }

    sharedRoomsCache = null;
    const hub = options.getRealtimeHub?.();
    hub?.scheduleInitialRoomGrace(created.id);
    hub?.broadcastAll({ type: 'room:list-updated', addedRoomId: created.id });

    res.json({
      ok: true,
      room: serializeVoiceRoomForClient(created, { [req.authUser!.uid]: req.authUser!.publicId }, 0),
    });
  });

  app.post('/api/rooms/:roomId/admins/toggle', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const roomId = String(req.params.roomId || '').trim();
    const rawTarget = String(req.body?.targetUid || '').trim();
    if (!roomId || !rawTarget) {
      res.status(400).json({ error: 'roomId and targetUid are required.' });
      return;
    }

    const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
    if (!room) {
      res.status(404).json({ error: 'Voice room not found.' });
      return;
    }
    if (room.isOfficial) {
      res.status(403).json({
        error: 'Official Rooms are controlled exclusively by App Admins.',
      });
      return;
    }
    if (room.status === 'closed') {
      res.status(410).json({
        ok: false,
        closed: true,
        roomId: room.id,
        reason: room.closedReason || DEFAULT_ROOM_CLOSED_REASON,
      });
      return;
    }
    const coOwnerUids = getRoomCoOwnerUids(room);
    const actorIsOwner = room.ownerUid === req.authUser!.uid;
    const actorIsCoOwner = coOwnerUids.includes(req.authUser!.uid);
    const actorIsAppAdmin = isAppAdminRole(req.authUser!.role);
    if (!actorIsOwner && !actorIsCoOwner && !actorIsAppAdmin) {
      res.status(403).json({ error: 'Only the Room Owner or Co-Owner can appoint or remove room Admins.' });
      return;
    }

    const resolvedTarget = await resolveUserByUidOrPublicId(rawTarget);
    if (!resolvedTarget) {
      res.status(404).json({ error: 'Target user not found.' });
      return;
    }
    if (resolvedTarget.uid === room.ownerUid) {
      res.status(400).json({ error: 'Room Owner already holds full Owner authority.' });
      return;
    }
    if (coOwnerUids.includes(resolvedTarget.uid)) {
      res.status(400).json({ error: 'User is already a Room Co-Owner (higher than Admin).' });
      return;
    }

    const currentAdmins = Array.isArray(room.adminUids) ? room.adminUids.map(String) : [];
    const isCurrentlyAdmin = currentAdmins.includes(resolvedTarget.uid);
    if (!isCurrentlyAdmin && !getRoomPermanentMemberUids(room).includes(resolvedTarget.uid)) {
      res.status(400).json({
        error: 'Only Room Members can be promoted to Admin. The user must join this room as a Member first.',
      });
      return;
    }
    const maxAdmins = getMaxRoomAdminSlots(room.roomLevel);
    if (!isCurrentlyAdmin && currentAdmins.length >= maxAdmins) {
      res.status(400).json({ error: `Maximum ${maxAdmins} room Admin slots reached for Room Level ${room.roomLevel}.` });
      return;
    }

    const nextAdminUids = isCurrentlyAdmin
      ? currentAdmins.filter((u) => u !== resolvedTarget.uid)
      : [...currentAdmins, resolvedTarget.uid];

    const existingRoomSettings =
      room.roomSettings && typeof room.roomSettings === 'object'
        ? (room.roomSettings as Record<string, unknown>)
        : {};
    const existingRecords = Array.isArray(existingRoomSettings.operationRecords)
      ? existingRoomSettings.operationRecords
      : [];
    const nextOperationRecords = [
      {
        id: crypto.randomUUID(),
        actionType: 'role',
        action: isCurrentlyAdmin
          ? `Removed ${resolvedTarget.publicId} from Room Admin`
          : `Appointed ${resolvedTarget.publicId} as Room Admin`,
        actorName: req.authUser!.name || req.authUser!.publicId,
        actorUid: req.authUser!.publicId,
        actorRole: resolveRoomActorRoleLabel(room, req.authUser!.uid, req.authUser!.role),
        targetUid: resolvedTarget.publicId,
        createdAt: new Date().toISOString(),
      },
      ...existingRecords,
    ].slice(0, 100);

    await db
      .update(voiceRooms)
      .set({
        adminUids: nextAdminUids,
        roomSettings: { ...existingRoomSettings, operationRecords: nextOperationRecords },
        updatedAt: new Date(),
      })
      .where(eq(voiceRooms.id, room.id));
    sharedRoomsCache = null;

    const uidMap = await mapUidsToPublicIds(nextAdminUids);
    const publicAdminUids = nextAdminUids.map((u) => uidMap[u] || u);

    const hub = options.getRealtimeHub?.();
    if (hub) {
      await hub.syncRoomAdmins(room.id, nextAdminUids, publicAdminUids);
      hub.broadcastAll({ type: 'room:list-updated', updatedRoomId: room.id });
    }

    res.json({
      ok: true,
      roomId: room.id,
      targetUid: resolvedTarget.publicId,
      isAdmin: !isCurrentlyAdmin,
      adminUids: publicAdminUids,
      operationRecords: nextOperationRecords,
    });
  });

  // Appoint or Remove Voice Room Co-Owner (Room Owner or App Admin ONLY; level-based slot enforcement)
  app.post('/api/rooms/:roomId/co-owners/toggle', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const roomId = String(req.params.roomId || '').trim();
    const rawTarget = String(req.body?.targetUid || '').trim();
    if (!roomId || !rawTarget) {
      res.status(400).json({ error: 'roomId and targetUid are required.' });
      return;
    }

    const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
    if (!room) {
      res.status(404).json({ error: 'Voice room not found.' });
      return;
    }
    if (room.isOfficial) {
      res.status(403).json({ error: 'Official Rooms are controlled exclusively by App Admins.' });
      return;
    }
    const actorIsOwnerOrAppAdmin =
      room.ownerUid === req.authUser!.uid || isAppAdminRole(req.authUser!.role);
    if (!actorIsOwnerOrAppAdmin) {
      res.status(403).json({ error: 'Only the Room Owner can appoint or remove Co-Owners.' });
      return;
    }

    const resolvedTarget = await resolveUserByUidOrPublicId(rawTarget);
    if (!resolvedTarget) {
      res.status(404).json({ error: 'Target user not found.' });
      return;
    }
    if (resolvedTarget.uid === room.ownerUid) {
      res.status(400).json({ error: 'Room Owner already holds full Owner authority.' });
      return;
    }

    const existingSettings =
      room.roomSettings && typeof room.roomSettings === 'object'
        ? { ...(room.roomSettings as Record<string, unknown>) }
        : {};
    const currentCoOwners = getRoomCoOwnerUids(room);
    const isCurrentlyCoOwner = currentCoOwners.includes(resolvedTarget.uid);
    const currentAdminsForCheck = Array.isArray(room.adminUids) ? room.adminUids.map(String) : [];
    const isJoinedMemberOrAdmin =
      getRoomPermanentMemberUids(room).includes(resolvedTarget.uid) ||
      currentAdminsForCheck.includes(resolvedTarget.uid);
    if (!isCurrentlyCoOwner && !isJoinedMemberOrAdmin) {
      res.status(400).json({
        error: 'Only Room Members can be promoted to Co-Owner. The user must join this room as a Member first.',
      });
      return;
    }
    const maxCoOwners = getMaxCoOwnersForRoomLevel(room.roomLevel);

    if (!isCurrentlyCoOwner) {
      if (maxCoOwners === 0) {
        res.status(400).json({
          error: `Co-Owner slots unlock at Room Level 6 (Current Room Level: ${room.roomLevel}).`,
          maxCoOwners,
          roomLevel: room.roomLevel,
        });
        return;
      }
      if (currentCoOwners.length >= maxCoOwners) {
        const nextUnlockLevel =
          room.roomLevel < 10 ? 10 : room.roomLevel < 15 ? 15 : room.roomLevel < 20 ? 20 : null;
        res.status(400).json({
          error: nextUnlockLevel
            ? `All ${maxCoOwners} Co-Owner slot(s) for Room Level ${room.roomLevel} are full. Reach Room Level ${nextUnlockLevel} to unlock more slots.`
            : `Maximum ${maxCoOwners} Co-Owner slots reached.`,
          maxCoOwners,
          roomLevel: room.roomLevel,
        });
        return;
      }
    }

    const nextCoOwners = isCurrentlyCoOwner
      ? currentCoOwners.filter((u) => u !== resolvedTarget.uid)
      : [...currentCoOwners, resolvedTarget.uid];
    // If promoted to Co-Owner, remove duplicate entry from adminUids cleanly
    const currentAdmins = Array.isArray(room.adminUids) ? room.adminUids.map(String) : [];
    const nextAdminUids = !isCurrentlyCoOwner
      ? currentAdmins.filter((u) => u !== resolvedTarget.uid)
      : currentAdmins;

    const existingRecords = Array.isArray(existingSettings.operationRecords)
      ? existingSettings.operationRecords
      : [];
    const nextOperationRecords = [
      {
        id: crypto.randomUUID(),
        actionType: 'role',
        action: isCurrentlyCoOwner
          ? `Removed ${resolvedTarget.publicId} from Room Co-Owner`
          : `Appointed ${resolvedTarget.publicId} as Room Co-Owner`,
        actorName: req.authUser!.name || req.authUser!.publicId,
        actorUid: req.authUser!.publicId,
        actorRole: resolveRoomActorRoleLabel(room, req.authUser!.uid, req.authUser!.role),
        targetUid: resolvedTarget.publicId,
        createdAt: new Date().toISOString(),
      },
      ...existingRecords,
    ].slice(0, 100);

    existingSettings.coOwnerUids = nextCoOwners;
    existingSettings.operationRecords = nextOperationRecords;

    await db
      .update(voiceRooms)
      .set({
        adminUids: nextAdminUids,
        roomSettings: existingSettings,
        updatedAt: new Date(),
      })
      .where(eq(voiceRooms.id, room.id));
    sharedRoomsCache = null;

    const uidMap = await mapUidsToPublicIds([...nextCoOwners, ...nextAdminUids]);
    const publicCoOwnerUids = nextCoOwners.map((u) => uidMap[u] || u);
    const publicAdminUids = nextAdminUids.map((u) => uidMap[u] || u);

    const hub = options.getRealtimeHub?.();
    if (hub) {
      await hub.syncRoomCoOwners(room.id, nextCoOwners, publicCoOwnerUids, publicAdminUids);
      hub.broadcastAll({ type: 'room:list-updated', updatedRoomId: room.id });
    }

    res.json({
      ok: true,
      roomId: room.id,
      targetUid: resolvedTarget.publicId,
      isCoOwner: !isCurrentlyCoOwner,
      coOwnerUids: publicCoOwnerUids,
      adminUids: publicAdminUids,
      maxCoOwners,
      operationRecords: nextOperationRecords,
    });
  });

  // Permanent Room Membership: Join (persisted in DB; NEVER auto-removed on room exit, logout, or restart)
  app.post('/api/rooms/:roomId/membership/join', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const roomId = String(req.params.roomId || '').trim();
    const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
    if (!room) {
      res.status(404).json({ error: 'Voice room not found.' });
      return;
    }
    const existingSettings =
      room.roomSettings && typeof room.roomSettings === 'object'
        ? { ...(room.roomSettings as Record<string, unknown>) }
        : {};
    const currentMembers = getRoomPermanentMemberUids(room);
    const nextMembers = currentMembers.includes(req.authUser!.uid)
      ? currentMembers
      : [...currentMembers, req.authUser!.uid];
    existingSettings.memberUids = nextMembers;

    await db
      .update(voiceRooms)
      .set({ roomSettings: existingSettings, updatedAt: new Date() })
      .where(eq(voiceRooms.id, room.id));
    await recordUserJoinedRoom(req.authUser!.uid, room.id).catch(() => {});
    sharedRoomsCache = null;

    const uidMap = await mapUidsToPublicIds(nextMembers);
    const publicMemberUids = nextMembers.map((u) => uidMap[u] || u);
    const hub = options.getRealtimeHub?.();
    hub?.syncRoomMembers(room.id, publicMemberUids);
    hub?.broadcastAll({ type: 'room:list-updated', updatedRoomId: room.id });

    res.json({
      ok: true,
      roomId: room.id,
      joined: true,
      memberUids: publicMemberUids,
    });
  });

  // Permanent Room Membership: Explicit Manual Unjoin ONLY
  app.post('/api/rooms/:roomId/membership/unjoin', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const roomId = String(req.params.roomId || '').trim();
    const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
    if (!room) {
      res.status(404).json({ error: 'Voice room not found.' });
      return;
    }
    if (room.ownerUid === req.authUser!.uid) {
      res.status(400).json({ error: 'Room Owner cannot unjoin their own room.' });
      return;
    }
    const existingSettings =
      room.roomSettings && typeof room.roomSettings === 'object'
        ? { ...(room.roomSettings as Record<string, unknown>) }
        : {};
    const currentMembers = getRoomPermanentMemberUids(room);
    const nextMembers = currentMembers.filter((u) => u !== req.authUser!.uid);
    existingSettings.memberUids = nextMembers;

    await db
      .update(voiceRooms)
      .set({ roomSettings: existingSettings, updatedAt: new Date() })
      .where(eq(voiceRooms.id, room.id));
    sharedRoomsCache = null;

    const uidMap = await mapUidsToPublicIds(nextMembers);
    const publicMemberUids = nextMembers.map((u) => uidMap[u] || u);
    const hub = options.getRealtimeHub?.();
    hub?.syncRoomMembers(room.id, publicMemberUids);
    hub?.broadcastAll({ type: 'room:list-updated', updatedRoomId: room.id });

    res.json({
      ok: true,
      roomId: room.id,
      joined: false,
      memberUids: publicMemberUids,
    });
  });

  // Sorted Permanent Room Members (Owner -> Co-Owner -> Admin -> Normal Member)
  app.get('/api/rooms/:roomId/members', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const roomId = String(req.params.roomId || '').trim();
    if (!roomId) {
      res.status(400).json({ error: 'Missing roomId.' });
      return;
    }
    const hub = options.getRealtimeHub?.();
    const onlineUidSet = new Set(
      (hub ? hub.getOnlinePublicUsersSnapshot() : []).map((u) => u.uid)
    );
    const members = await getSortedRoomMembers(roomId, onlineUidSet);
    res.json({ ok: true, members });
  });

  // List Active Room-Scoped Kicks (15-Minute Timed + Permanent)
  app.get('/api/rooms/:roomId/kicks', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const roomId = String(req.params.roomId || '').trim();
    const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
    if (!room) {
      res.status(404).json({ error: 'Voice room not found.' });
      return;
    }
    const canView =
      room.ownerUid === req.authUser!.uid ||
      (!room.isOfficial && getRoomCoOwnerUids(room).includes(req.authUser!.uid)) ||
      (!room.isOfficial && Array.isArray(room.adminUids) && room.adminUids.includes(req.authUser!.uid)) ||
      isAppAdminRole(req.authUser!.role);
    if (!canView) {
      res.status(403).json({ error: 'Room host or admin permission required.' });
      return;
    }
    res.json({ ok: true, kicks: extractActiveRoomKicks(room.roomSettings, Date.now()) });
  });

  // Room-Scoped Kick (15-minute timed or permanent; NEVER triggers a global ID ban)
  app.post('/api/rooms/:roomId/kick', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const roomId = String(req.params.roomId || '').trim();
    const rawTarget = String(req.body?.targetUid || '').trim();
    const kind: '15m' | 'permanent' =
      req.body?.kind === 'permanent' || req.body?.durationType === 'permanent' ? 'permanent' : '15m';
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim().slice(0, 160)
        : null;
    if (!roomId || !rawTarget) {
      res.status(400).json({ error: 'roomId and targetUid are required.' });
      return;
    }
    const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
    if (!room) {
      res.status(404).json({ error: 'Voice room not found.' });
      return;
    }
    const actorIsAppAdmin = isAppAdminRole(req.authUser!.role);
    const actorIsOwner = room.ownerUid === req.authUser!.uid;
    const actorIsCoOwner = !room.isOfficial && getRoomCoOwnerUids(room).includes(req.authUser!.uid);
    const actorIsRoomAdmin = !room.isOfficial && Array.isArray(room.adminUids) && room.adminUids.includes(req.authUser!.uid);
    const canModerate = room.isOfficial
      ? actorIsAppAdmin
      : actorIsOwner || actorIsCoOwner || actorIsRoomAdmin || actorIsAppAdmin;
    if (!canModerate) {
      res.status(403).json({ error: 'Owner, Co-Owner, or Room Admin permission required to kick.' });
      return;
    }

    const resolvedTarget = await resolveUserByUidOrPublicId(rawTarget);
    if (!resolvedTarget) {
      res.status(404).json({ error: 'Target user not found.' });
      return;
    }
    if (resolvedTarget.uid === room.ownerUid) {
      res.status(400).json({ error: 'Cannot kick the Room Owner.' });
      return;
    }
    if (isAppAdminRole(resolvedTarget.role) && !actorIsAppAdmin) {
      res.status(403).json({ error: 'Cannot kick an App Admin or Super Admin.' });
      return;
    }
    if (!actorIsAppAdmin) {
      const targetIsVip20 = await isUserActiveVipLevel(resolvedTarget.uid, 20).catch(() => false);
      if (targetIsVip20) {
        res.status(403).json({
          error: 'VIP 20 users are protected from room kicks. Only App Admins have emergency moderation authority.',
        });
        return;
      }
    }
    if (getRoomCoOwnerUids(room).includes(resolvedTarget.uid) && !actorIsOwner && !actorIsAppAdmin) {
      res.status(403).json({ error: 'Only the Room Owner can kick a Co-Owner.' });
      return;
    }

    const [targetProfile] = await db
      .select({ displayName: profiles.displayName, photoUrl: profiles.photoUrl })
      .from(profiles)
      .where(eq(profiles.userUid, resolvedTarget.uid))
      .limit(1);

    const kicks = await recordRoomKick({
      roomId: room.id,
      targetUid: resolvedTarget.uid,
      targetPublicId: resolvedTarget.publicId,
      targetName: targetProfile?.displayName || `Player ${resolvedTarget.publicId}`,
      targetPhotoUrl: targetProfile?.photoUrl ?? null,
      kind,
      reason,
      actorUid: req.authUser!.uid,
      actorPublicId: req.authUser!.publicId,
      actorName: req.authUser!.name || req.authUser!.publicId,
      actorAccountRole: req.authUser!.role,
    });
    sharedRoomsCache = null;

    const saved = kicks.find((k) => k.targetUid === resolvedTarget.uid) || null;
    const latestOpRecords = await getRoomOperationRecords(room.id).catch(() => []);
    const hub = options.getRealtimeHub?.();
    if (hub) {
      await hub.kickUserFromRoom({
        roomId: room.id,
        targetUid: resolvedTarget.uid,
        kind,
        expiresAt: saved?.expiresAt || null,
        reason,
      });
      if (latestOpRecords.length > 0) {
        hub.broadcastToRoom(room.id, {
          type: 'room:operation-records-updated',
          roomId: room.id,
          operationRecords: latestOpRecords,
        });
      }
    }
    res.json({ ok: true, kicks, kicked: saved, operationRecords: latestOpRecords });
  });

  // Remove Room-Scoped Kick / Unban from Room
  app.post('/api/rooms/:roomId/unkick', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const roomId = String(req.params.roomId || '').trim();
    const targetIdentifier = String(req.body?.targetUid || '').trim();
    if (!roomId || !targetIdentifier) {
      res.status(400).json({ error: 'roomId and targetUid are required.' });
      return;
    }
    const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
    if (!room) {
      res.status(404).json({ error: 'Voice room not found.' });
      return;
    }
    const actorIsAppAdmin = isAppAdminRole(req.authUser!.role);
    const canModerate = room.isOfficial
      ? actorIsAppAdmin
      : room.ownerUid === req.authUser!.uid ||
        getRoomCoOwnerUids(room).includes(req.authUser!.uid) ||
        (Array.isArray(room.adminUids) && room.adminUids.includes(req.authUser!.uid)) ||
        actorIsAppAdmin;
    if (!canModerate) {
      res.status(403).json({ error: 'Owner, Co-Owner, or Room Admin permission required.' });
      return;
    }
    const resolvedTarget = await resolveUserByUidOrPublicId(targetIdentifier).catch(() => null);
    const kicks = await removeRoomKick({
      roomId: room.id,
      targetIdentifier: resolvedTarget?.uid || targetIdentifier,
      actorUid: req.authUser!.uid,
      actorPublicId: req.authUser!.publicId,
      actorName: req.authUser!.name || req.authUser!.publicId,
      actorAccountRole: req.authUser!.role,
    });
    sharedRoomsCache = null;
    const latestOpRecords = await getRoomOperationRecords(room.id).catch(() => []);
    const hub = options.getRealtimeHub?.();
    if (hub) {
      hub.invalidateVoiceRoomCache?.(room.id, room.roomCode);
      if (latestOpRecords.length > 0) {
        hub.broadcastToRoom(room.id, {
          type: 'room:operation-records-updated',
          roomId: room.id,
          operationRecords: latestOpRecords,
        });
      }
      hub.broadcastAll({ type: 'room:list-updated', updatedRoomId: room.id });
    }
    res.json({ ok: true, kicks, operationRecords: latestOpRecords });
  });

  // Fetch Persisted Voice Room Operation Records (kicked, muted/unmuted, lifted up/down, role & settings changes)
  app.get('/api/rooms/:roomId/operation-records', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const roomId = String(req.params.roomId || '').trim();
    if (!roomId) {
      res.status(400).json({ error: 'roomId is required.' });
      return;
    }
    const [room] = await db
      .select({ id: voiceRooms.id, roomSettings: voiceRooms.roomSettings })
      .from(voiceRooms)
      .where(eq(voiceRooms.id, roomId));
    if (!room) {
      res.status(404).json({ error: 'Voice room not found.' });
      return;
    }
    const settings =
      room.roomSettings && typeof room.roomSettings === 'object'
        ? (room.roomSettings as Record<string, unknown>)
        : {};
    const operationRecords = Array.isArray(settings.operationRecords)
      ? settings.operationRecords
      : [];
    res.json({ ok: true, roomId: room.id, operationRecords });
  });

  // Super Admin Progression Reset: Step 1 (Full DB Backup + Dry-Run Report; NEVER executes destructive reset)
  app.post('/api/admin/progression-reset/dry-run', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    if (req.authUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Only Super Admin can generate a progression reset dry-run.' });
      return;
    }
    try {
      const report = await createProgressionResetDryRunAndBackup(req.authUser!.uid);
      res.json({ ok: true, report });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to generate dry-run report.',
      });
    }
  });

  // Super Admin Progression Reset: Step 2 (Requires Explicit Super Admin Approval Token + Confirm Phrase)
  app.post('/api/admin/progression-reset/execute', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    if (req.authUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Only Super Admin can execute an approved progression reset.' });
      return;
    }
    try {
      const approvalToken = String(req.body?.approvalToken || '').trim();
      const confirmPhrase = String(req.body?.confirmPhrase || '').trim();
      const paidEntitlementPolicy =
        req.body?.paidEntitlementPolicy === 'full_reset_with_audit'
          ? 'full_reset_with_audit'
          : 'preserve_paid';
      const result = await executeApprovedProgressionReset({
        actorUid: req.authUser!.uid,
        approvalToken,
        confirmPhrase,
        paidEntitlementPolicy,
      });
      sharedRoomsCache = null;
      options.getRealtimeHub?.()?.broadcastAll({ type: 'room:list-updated' });
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to execute progression reset.',
      });
    }
  });

  app.patch('/api/rooms/:roomId/settings', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const roomId = String(req.params.roomId || '').trim();
    const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
    if (!room) {
      res.status(404).json({ error: 'Voice room not found.' });
      return;
    }
    if (room.status === 'closed') {
      res.status(410).json({
        ok: false,
        closed: true,
        roomId: room.id,
        reason: room.closedReason || DEFAULT_ROOM_CLOSED_REASON,
      });
      return;
    }
    const isAuthorized = room.isOfficial
      ? isAppAdminRole(req.authUser!.role)
      : room.ownerUid === req.authUser!.uid ||
        getRoomCoOwnerUids(room).includes(req.authUser!.uid) ||
        (Array.isArray(room.adminUids) && room.adminUids.includes(req.authUser!.uid)) ||
        isAppAdminRole(req.authUser!.role);
    if (!isAuthorized) {
      res.status(403).json({
        error: room.isOfficial
          ? 'Only App Admins can update Official Room settings.'
          : 'Only the room Owner, Co-Owner, or Admin can update room settings.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    const changedLabels: string[] = [];

    if (typeof body.title === 'string' && body.title.trim()) {
      patch.title = body.title.trim().slice(0, 60);
      changedLabels.push(`Updated room title to "${patch.title}"`);
    }
    if (typeof body.topic === 'string') {
      patch.topic = body.topic.trim().slice(0, 120);
      changedLabels.push('Updated room topic');
    }
    if (typeof body.category === 'string' && ['Popular', 'Music', 'Chats', 'Teenagers'].includes(body.category)) {
      patch.category = body.category;
      changedLabels.push(`Changed category to ${body.category}`);
    }
    if (typeof body.dpUrl === 'string') {
      const cleanDp = body.dpUrl.trim();
      if (!cleanDp) {
        patch.dpUrl = null;
        changedLabels.push('Reset room cover photo');
      } else if (isSafeMediaReference(cleanDp) && cleanDp.length <= 2_500_000) {
        patch.dpUrl = cleanDp;
        changedLabels.push('Updated room cover photo');
      }
    }
    const isCallerAppAdmin = isAppAdminRole(req.authUser!.role);
    const curLevel = Number(room.roomLevel ?? 1);
    const isGifReference = (url: string) =>
      /^data:image\/gif;base64,/i.test(url) || /\.gif(\?.*)?$/i.test(url);

    if (typeof body.bgThemeId === 'string' && body.bgThemeId.trim()) {
      const requestedBg = normalizeRoomBgIdRepo(body.bgThemeId.trim().slice(0, 64));
      const [bgRow] = await db
        .select()
        .from(roomBackgrounds)
        .where(eq(roomBackgrounds.id, requestedBg))
        .limit(1);

      if (!isCallerAppAdmin) {
        const checkInventoryOwnership = async (itemId: string) => {
          const invRows = await db
            .select()
            .from(userInventory)
            .where(
              and(
                inArray(userInventory.userUid, [req.authUser!.uid, room.ownerUid].filter(Boolean)),
                eq(userInventory.itemId, itemId)
              )
            );
          return invRows.some((r) => !r.expiresAt || new Date(r.expiresAt).getTime() > Date.now());
        };

        if (bgRow) {
          const isPaidShopBg = Number(bgRow.priceCoins ?? 0) > 0 && !bgRow.isFreeRoomReward;
          const ownsBg = await checkInventoryOwnership(requestedBg);
          if (isPaidShopBg && !ownsBg) {
            res.status(403).json({
              error: `Purchase "${bgRow.name}" in the Room Background Shop before applying it.`,
            });
            return;
          }
          if (curLevel < Number(bgRow.minRoomLevel ?? 1) && !ownsBg) {
            res.status(403).json({
              error: `This background unlocks at Room Level ${bgRow.minRoomLevel}. Send room gifts to earn Room EXP (20 Coins = 1 EXP).`,
            });
            return;
          }
        } else if (!isRoomBackgroundAllowedForLevel(requestedBg, curLevel)) {
          const ownsBg = await checkInventoryOwnership(requestedBg);
          if (!ownsBg) {
            const reqLvl = ROOM_BACKGROUND_UNLOCK_THRESHOLDS.find((r) => r.id === requestedBg)?.minLevel ?? 1;
            res.status(403).json({
              error: `This background unlocks at Room Level ${reqLvl}. Send room gifts to earn Room EXP (20 Coins = 1 EXP).`,
            });
            return;
          }
        }
      }
      patch.bgThemeId = requestedBg;
      if (bgRow?.ambiance) patch.ambiance = bgRow.ambiance;
      changedLabels.push(`Changed room background theme`);
    }

    if (body.animatedSeatId !== undefined) {
      const seatStyleId = body.animatedSeatId ? String(body.animatedSeatId).trim().slice(0, 64) : null;
      if (!seatStyleId) {
        patch.animatedSeatId = null;
        changedLabels.push('Reset animated seat style to default');
      } else {
        if (!isCallerAppAdmin && curLevel < 20) {
          res.status(403).json({ error: 'Animated Seats unlock at Room Level 20.' });
          return;
        }
        const [seatStyle] = await db
          .select()
          .from(animatedSeatStyles)
          .where(and(eq(animatedSeatStyles.id, seatStyleId), eq(animatedSeatStyles.active, true)))
          .limit(1);
        if (!seatStyle) {
          res.status(404).json({ error: 'Animated seat style not found or disabled.' });
          return;
        }
        if (!isCallerAppAdmin && curLevel < Number(seatStyle.minRoomLevel ?? 20)) {
          res.status(403).json({
            error: `"${seatStyle.name}" requires Room Level ${seatStyle.minRoomLevel}.`,
          });
          return;
        }
        patch.animatedSeatId = seatStyle.id;
        changedLabels.push(`Applied animated seat style: ${seatStyle.name}`);
      }
    }

    const currentSettings =
      room.roomSettings && typeof room.roomSettings === 'object'
        ? { ...(room.roomSettings as Record<string, unknown>) }
        : {};
    const incomingSettings =
      body.roomSettings && typeof body.roomSettings === 'object'
        ? (body.roomSettings as Record<string, unknown>)
        : null;

    if (typeof body.bgUrl === 'string') {
      const cleanBg = body.bgUrl.trim();
      if (!cleanBg) {
        patch.bgUrl = null;
        currentSettings.customWallpaper = null;
        changedLabels.push('Cleared custom wallpaper');
      } else {
        const isGif = isGifReference(cleanBg);
        const minReqLvl = isGif ? 13 : 7;
        if (!isCallerAppAdmin && curLevel < minReqLvl) {
          res.status(403).json({
            error: isGif
              ? 'Animated GIF Background unlocks at Room Level 13.'
              : 'Custom Photo Background unlocks at Room Level 7.',
          });
          return;
        }
        if (isSafeMediaReference(cleanBg) && cleanBg.length <= 4_500_000) {
          patch.bgUrl = cleanBg;
          changedLabels.push(isGif ? 'Applied Animated GIF room background' : 'Uploaded Custom Photo room background');
        } else {
          res.status(400).json({ error: 'Invalid wallpaper image/GIF reference.' });
          return;
        }
      }
    }
    if (typeof body.isRoomLocked === 'boolean') {
      patch.isLocked = body.isRoomLocked;
      if (!body.isRoomLocked) {
        patch.passcodeHash = null;
        changedLabels.push('Disabled room password');
      } else {
        changedLabels.push('Enabled room password');
      }
    }
    if (typeof body.roomPasscode === 'string' && body.roomPasscode.trim()) {
      patch.passcodeHash = crypto
        .createHash('sha256')
        .update(`${SESSION_SECRET}:${body.roomPasscode.trim()}`)
        .digest('hex');
      changedLabels.push('Updated 4-digit room password');
    }

    if (incomingSettings) {
      if (incomingSettings.customWallpaper === null) {
        patch.bgUrl = null;
        currentSettings.customWallpaper = null;
        changedLabels.push('Removed custom wallpaper');
      } else if (
        incomingSettings.customWallpaper &&
        typeof incomingSettings.customWallpaper === 'object'
      ) {
        const cw = incomingSettings.customWallpaper as Record<string, unknown>;
        const cwUrl = typeof cw.url === 'string' ? cw.url.trim() : '';
        if (!cwUrl) {
          patch.bgUrl = null;
          currentSettings.customWallpaper = null;
          changedLabels.push('Cleared custom wallpaper');
        } else {
          const isGif = Boolean(cw.isGif) || isGifReference(cwUrl);
          const minReqLvl = isGif ? 13 : 7;
          if (!isCallerAppAdmin && curLevel < minReqLvl) {
            res.status(403).json({
              error: isGif
                ? 'Animated GIF Background unlocks at Room Level 13.'
                : 'Custom Photo Background unlocks at Room Level 7.',
            });
            return;
          }
          if (!isSafeMediaReference(cwUrl) || cwUrl.length > 4_500_000) {
            res.status(400).json({ error: 'Invalid custom wallpaper URL.' });
            return;
          }
          const posX = Math.max(0, Math.min(100, Number.isFinite(Number(cw.posX)) ? Number(cw.posX) : 50));
          const posY = Math.max(0, Math.min(100, Number.isFinite(Number(cw.posY)) ? Number(cw.posY) : 50));
          const scale = Math.max(1, Math.min(2.5, Number.isFinite(Number(cw.scale)) ? Number(cw.scale) : 1));
          patch.bgUrl = cwUrl;
          currentSettings.customWallpaper = { url: cwUrl, posX, posY, scale, isGif };
          changedLabels.push(isGif ? 'Applied Animated GIF room wallpaper' : 'Updated Custom Photo room wallpaper');
        }
      }
      if (typeof incomingSettings.announcement === 'string') {
        currentSettings.announcement = incomingSettings.announcement.trim().slice(0, 300);
        changedLabels.push('Updated room announcement');
      }
      if (
        typeof incomingSettings.roomMode === 'string' &&
        ['Normal', 'Relationship', 'Video', 'Music', 'PK', 'Party'].includes(incomingSettings.roomMode)
      ) {
        currentSettings.roomMode = incomingSettings.roomMode;
        changedLabels.push(`Switched Room Mode to ${incomingSettings.roomMode}`);
      }
      if (typeof incomingSettings.micRequestMode === 'boolean') {
        currentSettings.micRequestMode = incomingSettings.micRequestMode;
        changedLabels.push(
          incomingSettings.micRequestMode ? 'Enabled Mic Request Mode' : 'Disabled Mic Request Mode'
        );
      }
      if (typeof incomingSettings.roomTag === 'string' && incomingSettings.roomTag.trim()) {
        currentSettings.roomTag = incomingSettings.roomTag.trim().slice(0, 32);
        changedLabels.push(`Updated Room Tag to ${currentSettings.roomTag}`);
      }
      if (
        typeof incomingSettings.partnerSeatMode === 'string' &&
        ['Enable All', 'Owner & Admins', 'Locked'].includes(incomingSettings.partnerSeatMode)
      ) {
        currentSettings.partnerSeatMode = incomingSettings.partnerSeatMode;
        changedLabels.push(`Partner Seat set to ${incomingSettings.partnerSeatMode}`);
      }
      if (typeof incomingSettings.highQualityMode === 'boolean') {
        currentSettings.highQualityMode = incomingSettings.highQualityMode;
        changedLabels.push(
          incomingSettings.highQualityMode ? 'Enabled High Quality Mode' : 'Disabled High Quality Mode'
        );
      }
      if (typeof incomingSettings.banTextChat === 'boolean') {
        currentSettings.banTextChat = incomingSettings.banTextChat;
        changedLabels.push(
          incomingSettings.banTextChat ? 'Banned Text Chatting' : 'Allowed Text Chatting'
        );
      }
      if (typeof incomingSettings.banPhotoChat === 'boolean') {
        currentSettings.banPhotoChat = incomingSettings.banPhotoChat;
        changedLabels.push(
          incomingSettings.banPhotoChat ? 'Banned Photo Chatting' : 'Allowed Photo Chatting'
        );
      }
      if (typeof incomingSettings.banRedPacket === 'boolean') {
        currentSettings.banRedPacket = incomingSettings.banRedPacket;
        changedLabels.push(
          incomingSettings.banRedPacket ? 'Banned Red Packet' : 'Allowed Red Packet'
        );
      }
      if (incomingSettings.membershipFeeCoins !== undefined) {
        const fee = Math.max(0, Math.min(1_000_000, Math.floor(Number(incomingSettings.membershipFeeCoins) || 0)));
        currentSettings.membershipFeeCoins = fee;
        changedLabels.push(fee === 0 ? 'Set Membership Fees to Free' : `Set Membership Fees to ${fee} coins`);
      }
      if (Array.isArray(incomingSettings.blockedUids)) {
        const cleaned = Array.from(
          new Set(incomingSettings.blockedUids.map((u) => String(u || '').trim()).filter(Boolean))
        ).slice(0, 200);
        currentSettings.blockedUids = cleaned;
        changedLabels.push('Updated room blocklist');
      }
      if (typeof incomingSettings.associatedGroupName === 'string') {
        currentSettings.associatedGroupName = incomingSettings.associatedGroupName.trim().slice(0, 80);
        changedLabels.push(
          currentSettings.associatedGroupName
            ? `Linked group "${currentSettings.associatedGroupName}"`
            : 'Cleared associated group'
        );
      }
    }

    if (changedLabels.length > 0) {
      const existingRecords = Array.isArray(currentSettings.operationRecords)
        ? currentSettings.operationRecords
        : [];
      currentSettings.operationRecords = [
        {
          id: crypto.randomUUID(),
          actionType: 'settings',
          action: changedLabels.join(' · '),
          actorName: req.authUser!.name || req.authUser!.publicId,
          actorUid: req.authUser!.publicId,
          actorRole: resolveRoomActorRoleLabel(room, req.authUser!.uid, req.authUser!.role),
          createdAt: new Date().toISOString(),
        },
        ...existingRecords,
      ].slice(0, 100);
      patch.roomSettings = currentSettings;
    }

    const [updated] = await db
      .update(voiceRooms)
      .set(patch)
      .where(eq(voiceRooms.id, room.id))
      .returning();

    sharedRoomsCache = null;
    const hub = options.getRealtimeHub?.();
    const uidMap = await mapUidsToPublicIds([
      updated.ownerUid,
      ...(Array.isArray(updated.adminUids) ? updated.adminUids : []),
    ]);
    const serialized = serializeVoiceRoomForClient(
      updated,
      uidMap,
      hub ? hub.getRoomParticipants(updated.id).length : 0
    );

    if (hub) {
      hub.broadcastToRoom(room.id, {
        type: 'room:settings-updated',
        roomId: room.id,
        room: serialized,
      });
      hub.broadcastAll({ type: 'room:list-updated', updatedRoomId: room.id });
    }

    res.json({
      ok: true,
      room: serialized,
    });
  });

  app.delete('/api/rooms/:roomId/messages/:messageId', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const roomId = String(req.params.roomId || '').trim();
    const messageId = Math.floor(Number(req.params.messageId));
    try {
      const deleted = await deleteRoomMessageAtomic({
        roomId,
        messageId,
        actorUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
      });
      options.getRealtimeHub?.()?.broadcastToRoom(roomId, {
        type: 'room:chat-deleted',
        roomId,
        messageId: String(deleted.id),
      });
      res.json({ ok: true, messageId: String(deleted.id) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete room message.';
      const status = msg.startsWith('Only ') ? 403 : msg.includes('not found') ? 404 : 400;
      res.status(status).json({ error: msg });
    }
  });

  app.post('/api/rooms/:roomId/pts/heartbeat', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const roomId = String(req.params.roomId || '').trim();
    if (!roomId) {
      res.status(400).json({ error: 'Missing roomId.' });
      return;
    }
    const [room] = await db
      .select({ id: voiceRooms.id, status: voiceRooms.status })
      .from(voiceRooms)
      .where(or(eq(voiceRooms.id, roomId), eq(voiceRooms.roomCode, roomId)));
    if (!room || room.status === 'closed') {
      res.status(404).json({ error: 'Active voice room not found.' });
      return;
    }
    const ptsRes = await awardVoiceRoomPtsAtomic({
      roomId: room.id,
      userUid: req.authUser!.uid,
      eventType: 'active_minute',
      vipLevel: req.authUser!.vipLevel,
    });
    const hub = options.getRealtimeHub?.();
    if (ptsRes.awardedPts > 0) {
      sharedRoomsCache = null;
      hub?.broadcastToRoom(room.id, {
        type: 'room:pts-updated',
        roomId: room.id,
        userUid: req.authUser!.publicId,
        awardedPts: ptsRes.awardedPts,
        totalUserPts: ptsRes.totalUserPts,
        roomTotalPts: ptsRes.roomTotalPts,
        eventType: 'active_minute',
      });
    }
    res.json({ ok: true, ...ptsRes });
  });

  app.post('/api/rooms/:roomId/leave', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const roomId = String(req.params.roomId || '').trim();
    if (!roomId) {
      res.status(400).json({ error: 'Missing roomId.' });
      return;
    }

    const hub = options.getRealtimeHub?.();
    if (hub) {
      await hub.forceUserLeaveRoom(roomId, req.authUser!.uid, { intentional: true });
    } else {
      await db
        .delete(roomParticipants)
        .where(and(eq(roomParticipants.roomId, roomId), eq(roomParticipants.userUid, req.authUser!.uid)));
    }
    await recordUserRecentRoomExit(req.authUser!.uid, roomId).catch(() => {});

    const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
    res.json({
      ok: true,
      roomStatus: room?.status || 'closed',
    });
  });

  const checkRoomModeratorAuthority = async (roomId: string, userUid: string, accountRole: string) => {
    const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId)).limit(1);
    if (!room) return { allowed: false, room: null };
    const isAppAdmin = ['admin', 'super_admin'].includes(accountRole);
    const isOwner = room.ownerUid === userUid;
    const admins = Array.isArray(room.adminUids) ? (room.adminUids as string[]) : [];
    const rs = (room.roomSettings && typeof room.roomSettings === 'object' ? room.roomSettings : {}) as Record<string, unknown>;
    const coOwners = Array.isArray(rs.coOwnerUids) ? (rs.coOwnerUids as string[]) : [];
    return {
      allowed: isAppAdmin || isOwner || coOwners.includes(userUid) || admins.includes(userUid),
      room,
    };
  };

  // =========================================================================
  // RELATIONSHIP ADVANCEMENT (2 SPECIAL SEATS + 5 RELATIONSHIP CHESTS)
  // =========================================================================
  app.get('/api/rooms/:roomId/relationship-advancement', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const roomId = String(req.params.roomId || '').trim();
    try {
      const state = await getRelationshipAdvancementState(roomId, req.authUser!.uid);
      res.json({ ok: true, state });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load relationship advancement.' });
    }
  });

  app.post('/api/rooms/:roomId/relationship-advancement/seat', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const roomId = String(req.params.roomId || '').trim();
    const side = req.body?.side === 'right' ? 'right' : 'left';
    const action = req.body?.action === 'leave' ? 'leave' : 'sit';
    const targetRaw = typeof req.body?.targetUid === 'string' && req.body.targetUid.trim() ? req.body.targetUid.trim() : null;

    try {
      let uidToAssign: string | null = req.authUser!.uid;
      if (action === 'leave') {
        uidToAssign = null;
      } else if (targetRaw && targetRaw !== req.authUser!.uid && targetRaw !== req.authUser!.publicId) {
        const { allowed } = await checkRoomModeratorAuthority(roomId, req.authUser!.uid, req.authUser!.role);
        if (!allowed) {
          res.status(403).json({ error: 'Only Room Owner or Admin can assign another user to a relationship seat.' });
          return;
        }
        const resolved = await resolveUserByUidOrPublicId(targetRaw);
        if (!resolved) {
          res.status(404).json({ error: 'Target user not found.' });
          return;
        }
        uidToAssign = resolved.uid;
      }

      setRoomRelationshipSeatUid(roomId, side, uidToAssign);
      const state = await getRelationshipAdvancementState(roomId, req.authUser!.uid);
      const hub = options.getRealtimeHub?.();
      hub?.broadcastToRoom(roomId, {
        type: 'room:rel-adv-updated',
        roomId,
      });
      res.json({ ok: true, state });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update relationship seat.' });
    }
  });

  app.post('/api/rooms/:roomId/relationship-advancement/claim', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const roomId = String(req.params.roomId || '').trim();
    const tierKey = String(req.body?.tierKey || '').trim() as 'normal' | 'advance' | 'rare' | 'epic' | 'legendary';
    const idempotencyKey = typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey.trim() : undefined;
    if (!['normal', 'advance', 'rare', 'epic', 'legendary'].includes(tierKey)) {
      res.status(400).json({ error: 'Invalid relationship chest tier.' });
      return;
    }
    try {
      const result = await claimRelationshipChestAtomic({
        roomId,
        userUid: req.authUser!.uid,
        tierKey,
        idempotencyKey,
      });
      const updatedUser = await getFullUserView(req.authUser!.uid, { bypassCache: true });
      const hub = options.getRealtimeHub?.();
      hub?.broadcastToRoom(roomId, {
        type: 'room:rel-adv-updated',
        roomId,
      });
      res.json({
        ok: true,
        tier: result.tier,
        tierName: result.tier?.name || tierKey,
        grantedRewards: result.grantedRewards,
        rewards: result.grantedRewards,
        state: result.state,
        user: updatedUser,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to claim relationship chest.' });
    }
  });

  // =========================================================================
  // ROOM CHESTS (8 CHESTS: 6 NORMAL + 2 VIP EXCLUSIVE, SERVER TIME TRACKING)
  // =========================================================================
  app.get('/api/rooms/:roomId/room-chests', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const roomId = String(req.params.roomId || '').trim();
    try {
      const [room] = await db
        .select({ isOfficial: voiceRooms.isOfficial, roomSettings: voiceRooms.roomSettings })
        .from(voiceRooms)
        .where(eq(voiceRooms.id, roomId))
        .limit(1);
      const rs = (room?.roomSettings && typeof room.roomSettings === 'object' ? room.roomSettings : {}) as Record<string, unknown>;
      const roomMode = typeof rs.roomMode === 'string' ? rs.roomMode : 'Normal';
      const snapshot = await getUserRoomChestStatus({
        userUid: req.authUser!.uid,
        roomMode,
        isOfficialRoom: Boolean(room?.isOfficial),
      });
      res.json({ ok: true, snapshot });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load Room Chests.' });
    }
  });

  app.post('/api/rooms/:roomId/room-chests/heartbeat', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const roomId = String(req.params.roomId || '').trim();
    const isLeaving = Boolean(req.body?.isLeaving);
    try {
      const [room] = await db
        .select({ isOfficial: voiceRooms.isOfficial, roomSettings: voiceRooms.roomSettings })
        .from(voiceRooms)
        .where(eq(voiceRooms.id, roomId))
        .limit(1);
      const rs = (room?.roomSettings && typeof room.roomSettings === 'object' ? room.roomSettings : {}) as Record<string, unknown>;
      const roomMode = typeof rs.roomMode === 'string' ? rs.roomMode : 'Normal';
      const snapshot = await heartbeatUserRoomChest({
        userUid: req.authUser!.uid,
        roomId,
        roomMode,
        isOfficialRoom: Boolean(room?.isOfficial),
        isLeaving,
      });
      res.json({ ok: true, snapshot });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to sync Room Chest timer.' });
    }
  });

  app.post('/api/rooms/:roomId/room-chests/claim', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const roomId = String(req.params.roomId || '').trim();
    const slotIndex = Math.floor(Number(req.body?.slotIndex || 0));
    const idempotencyKey = typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey.trim() : undefined;
    if (!Number.isInteger(slotIndex) || slotIndex < 1 || slotIndex > 8) {
      res.status(400).json({ error: 'Invalid Room Chest slot index.' });
      return;
    }
    try {
      const [room] = await db
        .select({ isOfficial: voiceRooms.isOfficial, roomSettings: voiceRooms.roomSettings })
        .from(voiceRooms)
        .where(eq(voiceRooms.id, roomId))
        .limit(1);
      const rs = (room?.roomSettings && typeof room.roomSettings === 'object' ? room.roomSettings : {}) as Record<string, unknown>;
      const roomMode = typeof rs.roomMode === 'string' ? rs.roomMode : 'Normal';
      const result = await claimRoomChestAtomic({
        userUid: req.authUser!.uid,
        roomId,
        roomMode,
        isOfficialRoom: Boolean(room?.isOfficial),
        slotIndex,
        idempotencyKey,
      });
      const updatedUser = await getFullUserView(req.authUser!.uid, { bypassCache: true });
      res.json({
        ok: true,
        slot: result.slot,
        slotName: result.slot?.name || `Room Chest ${slotIndex}`,
        cycleKey: result.cycleKey,
        grantedRewards: result.grantedRewards,
        rewards: result.grantedRewards,
        snapshot: result.snapshot,
        user: updatedUser,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to claim Room Chest.' });
    }
  });

  // =========================================================================
  // ADMIN PANEL: RELATIONSHIP CHEST & ROOM CHEST MANAGEMENT
  // =========================================================================
  app.get('/api/admin/relationship-chests', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    if (!['admin', 'super_admin'].includes(req.authUser!.role)) {
      res.status(403).json({ error: 'Authorized administrator access required.' });
      return;
    }
    try {
      await ensureChestsAndRelationshipTables();
      const tiers = await getRelationshipChestConfig();
      res.json({ ok: true, tiers });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load relationship chest config.' });
    }
  });

  app.put('/api/admin/relationship-chests', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    if (!['admin', 'super_admin'].includes(req.authUser!.role)) {
      res.status(403).json({ error: 'Authorized administrator access required.' });
      return;
    }
    try {
      const tiers = await saveRelationshipChestConfig(req.body?.tiers, req.authUser!.uid);
      res.json({ ok: true, tiers });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save relationship chest config.' });
    }
  });

  app.get('/api/admin/room-chests', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    if (!['admin', 'super_admin'].includes(req.authUser!.role)) {
      res.status(403).json({ error: 'Authorized administrator access required.' });
      return;
    }
    try {
      await ensureChestsAndRelationshipTables();
      const config = await getRoomChestConfig();
      res.json({ ok: true, config });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load room chest config.' });
    }
  });

  app.put('/api/admin/room-chests', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    if (!['admin', 'super_admin'].includes(req.authUser!.role)) {
      res.status(403).json({ error: 'Authorized administrator access required.' });
      return;
    }
    try {
      const config = await saveRoomChestConfig(req.body?.config ?? req.body, req.authUser!.uid);
      const hub = options.getRealtimeHub?.();
      hub?.broadcastAll({
        type: 'room-chests:config-updated',
        updatedAt: new Date().toISOString(),
      });
      res.json({ ok: true, config });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save room chest config.' });
    }
  });

  app.get('/api/admin/room-chests/claims', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    if (!['admin', 'super_admin'].includes(req.authUser!.role)) {
      res.status(403).json({ error: 'Authorized administrator access required.' });
      return;
    }
    try {
      const rawLimit = Number(req.query.limit ?? 100);
      const claims = await getRoomChestClaimHistory(Number.isFinite(rawLimit) ? rawLimit : 100);
      res.json({ ok: true, claims });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load room chest claim history.' });
    }
  });

  app.get('/api/livekit/status', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const lk = getLiveKitConfig();
    const iceCfg = getIceServersConfig(req.authUser?.uid);
    const managedTurnAvailable = lk.configured && (lk.isLiveKitCloud || lk.builtinTurnEnabled);
    const turnAvailable = iceCfg.hasTurn || managedTurnAvailable;
    let livekitReachable: boolean | null = null;
    let livekitProbeError: string | null = null;
    let activeLiveKitRooms: number | null = null;

    if (String(req.query.probe || '') === '1' && lk.configured) {
      try {
        const svc = voiceInfra.getRoomServiceClient() ?? new RoomServiceClient(lk.httpHost, lk.apiKey, lk.apiSecret);
        const roomsList = await Promise.race([
          svc.listRooms(),
          new Promise<never>((_, rej) =>
            setTimeout(() => rej(new Error('LiveKit RoomService timeout')), 5000)
          ),
        ]);
        livekitReachable = true;
        activeLiveKitRooms = Array.isArray(roomsList) ? roomsList.length : 0;
      } catch (err) {
        livekitReachable = false;
        livekitProbeError = err instanceof Error ? err.message : 'LiveKit connectivity probe failed.';
      }
    }

    const hub = options.getRealtimeHub?.();
    const infraSnap = voiceInfra.getSnapshot({
      wsRooms: hub ? hub.getRoomOccupancySummary() : [],
      turnConfigured: iceCfg.hasTurn,
    });

    res.json({
      ok: true,
      configured: lk.configured,
      livekitMode: lk.configured ? (lk.isLiveKitCloud ? 'cloud' : 'self_hosted') : 'unconfigured',
      internalUrlUsed: lk.internalUrlUsed,
      missing: lk.missing,
      voiceEnv: lk.voiceEnv,
      roomPrefix: lk.roomPrefix,
      turnConfigured: iceCfg.hasTurn,
      managedTurnAvailable,
      turnAvailable,
      missingTurn: managedTurnAvailable ? [] : iceCfg.missingTurn,
      provider: lk.configured ? 'livekit' : 'webrtc',
      limits: infraSnap.limits,
      live: infraSnap.live,
      webhooks: {
        verifiedEventsTotal: infraSnap.webhooks.verifiedEventsTotal,
        rejectedEventsTotal: infraSnap.webhooks.rejectedEventsTotal,
        lastEventAt: infraSnap.webhooks.lastEventAt,
        lastEventType: infraSnap.webhooks.lastEventType,
      },
      ...(livekitReachable !== null ? { livekitReachable, activeLiveKitRooms, livekitProbeError } : {}),
    });
  });

  const handleVoiceRoomTokenRequest = async (
    req: AuthenticatedRequest,
    res: Response,
    roomIdInput: string,
    strictLiveKitOnly: boolean
  ) => {
    const rl = consumeRateLimit(`voice-token:${req.authUser!.uid}`, 30, 60_000);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: `Too many voice token requests. Retry in ${rl.retryAfterSec}s.`,
      });
      return;
    }

    const roomId = String(roomIdInput || '').trim();
    if (!roomId) {
      res.status(400).json({ ok: false, error: 'Missing roomId.' });
      return;
    }

    // Private Wedding Room LiveKit Voice Token (strict couple/invited-guest + 3-hour window enforcement)
    if (roomId.startsWith('wed-room-')) {
      const wedding = await getWeddingBookingRawByRoomId(roomId);
      if (!wedding) {
        res.status(404).json({ ok: false, error: 'Wedding room not found.' });
        return;
      }
      if (
        !canUserAccessWedding(
          wedding,
          req.authUser!.uid,
          req.authUser!.publicId,
          req.authUser!.role
        )
      ) {
        res.status(403).json({
          ok: false,
          error: 'Private Wedding Room: only the couple and invited guests may join voice.',
        });
        return;
      }
      if (wedding.status !== 'live' || Date.now() >= Date.parse(wedding.endsAt)) {
        res.status(410).json({
          ok: false,
          closed: true,
          error: 'This Wedding Room ceremony is not currently live.',
        });
        return;
      }
      let isWeddingMicBanned = false;
      try {
        await assertUserNotBanned(req.authUser!.uid, ['mic', 'complete']);
      } catch {
        isWeddingMicBanned = true;
      }
      const isSeatedInWedding =
        isWeddingPartner(wedding, req.authUser!.uid) ||
        wedding.seats.some(
          (s) =>
            s.occupantUid === req.authUser!.uid || s.occupantPublicId === req.authUser!.publicId
        );
      const canPublishWedding = !isWeddingMicBanned && isSeatedInWedding;
      const lk = getLiveKitConfig();
      const iceCfg = getIceServersConfig(req.authUser?.uid);
      const lkRoomName = toLiveKitRoomName(wedding.roomId, lk.voiceEnv);
      if (lk.configured) {
        await voiceInfra.ensureLiveKitRoom(wedding.roomId);
        const firebaseUid = req.authUser!.uid;
        const accessToken = new AccessToken(lk.apiKey, lk.apiSecret, {
          identity: firebaseUid,
          name: req.authUser!.name,
          metadata: JSON.stringify({
            uid: firebaseUid,
            publicId: req.authUser!.publicId,
            role: req.authUser!.role,
            roomId: wedding.roomId,
            voiceEnv: lk.voiceEnv,
          }),
          ttl: '3h',
        });
        accessToken.addGrant({
          roomJoin: true,
          room: lkRoomName,
          canPublish: canPublishWedding,
          canPublishData: true,
          canSubscribe: true,
        });
        const jwtToken = await accessToken.toJwt();
        const managedTurnAvailable = lk.isLiveKitCloud || lk.builtinTurnEnabled;
        res.json({
          ok: true,
          provider: 'livekit',
          livekitConfigured: true,
          livekitMode: lk.isLiveKitCloud ? 'cloud' : 'self_hosted',
          url: lk.url,
          wsUrl: lk.url,
          roomName: lkRoomName,
          token: jwtToken,
          identity: firebaseUid,
          canPublish: canPublishWedding,
          turnConfigured: iceCfg.hasTurn,
          managedTurnAvailable,
          turnAvailable: iceCfg.hasTurn || managedTurnAvailable,
          // Only override LiveKit's built-in managed TURN/ICE servers when custom TURN credentials exist
          ...(iceCfg.hasTurn ? { iceServers: iceCfg.iceServers } : {}),
        });
        return;
      }
      res.json({
        ok: true,
        provider: 'webrtc',
        livekitConfigured: false,
        roomName: lkRoomName,
        canPublish: canPublishWedding,
        iceServers: iceCfg.iceServers,
        turnConfigured: iceCfg.hasTurn,
      });
      return;
    }

    const [room] = await db
      .select()
      .from(voiceRooms)
      .where(or(eq(voiceRooms.id, roomId), eq(voiceRooms.roomCode, roomId)));
    if (!room) {
      res.status(404).json({ ok: false, error: 'Voice room not found.' });
      return;
    }
    if (room.status === 'closed') {
      res.status(410).json({
        ok: false,
        closed: true,
        reason: room.closedReason || DEFAULT_ROOM_CLOSED_REASON,
      });
      return;
    }

    const activeKick = findActiveRoomKickForUser(
      room,
      req.authUser!.uid,
      req.authUser!.publicId,
      req.authUser!.role
    );
    if (activeKick) {
      const msg =
        activeKick.kind === '15m' && activeKick.expiresAt
          ? `You were kicked from this room for 15 minutes. Please try again in ${Math.max(1, Math.ceil((Date.parse(activeKick.expiresAt) - Date.now()) / 60_000))} minute(s).`
          : 'You have been permanently kicked from this room and cannot join voice.';
      res.status(403).json({
        ok: false,
        code: 'ROOM_KICKED',
        kind: activeKick.kind,
        expiresAt: activeKick.expiresAt,
        error: msg,
      });
      return;
    }

    const roomCfg =
      room.roomSettings && typeof room.roomSettings === 'object'
        ? (room.roomSettings as Record<string, unknown>)
        : {};
    const blockedList = Array.isArray(roomCfg.blockedUids)
      ? roomCfg.blockedUids.map((u) => String(u).trim())
      : [];
    const isRoomOwnerOrAppAdmin =
      room.ownerUid === req.authUser!.uid || isAppAdminRole(req.authUser!.role);
    if (
      !isRoomOwnerOrAppAdmin &&
      (blockedList.includes(req.authUser!.publicId) || blockedList.includes(req.authUser!.uid))
    ) {
      res.status(403).json({
        ok: false,
        code: 'ROOM_BLOCKED',
        error: 'You are on this room\'s blocklist and cannot join voice.',
      });
      return;
    }

    let isMicOrCompleteBanned = false;
    try {
      await assertUserNotBanned(req.authUser!.uid, ['mic', 'complete']);
    } catch {
      isMicOrCompleteBanned = true;
    }

    const hub = options.getRealtimeHub?.();
    const limits = getVoiceCapacityLimits();
    const participants = hub?.getRoomParticipants(room.id) ?? [];
    const liveSelf = participants.find(
      (p) => p.userUid === req.authUser!.uid || p.publicId === req.authUser!.publicId
    );

    // Enforce hard capacity limits (max 20 participants/room, max 50 active rooms, max 1,000 total participants)
    // Already-joined participants refreshing their short-lived token bypass new-admission caps.
    if (!liveSelf) {
      const occupancy = hub ? hub.getRoomOccupancySummary() : [];
      const currentRoomWsCount = participants.length;
      const currentRoomSfuCount = voiceInfra.getSfuParticipantCount(room.id);
      const effectiveRoomCount = Math.max(currentRoomWsCount, currentRoomSfuCount);
      if (effectiveRoomCount >= limits.maxParticipantsPerRoom) {
        res.status(409).json({
          ok: false,
          code: 'ROOM_FULL',
          maxParticipantsPerRoom: limits.maxParticipantsPerRoom,
          currentParticipants: effectiveRoomCount,
          error: `This voice room is full (${limits.maxParticipantsPerRoom}/${limits.maxParticipantsPerRoom} participants).`,
        });
        return;
      }

      const activeRoomsSet = new Set(occupancy.map((r) => r.roomId));
      const totalWsParticipants = occupancy.reduce((sum, r) => sum + r.participants, 0);
      const isOpeningNewRoom = !activeRoomsSet.has(room.id);
      if (isOpeningNewRoom && activeRoomsSet.size >= limits.maxActiveRooms) {
        res.status(503).json({
          ok: false,
          code: 'VOICE_CAPACITY_REACHED',
          maxActiveRooms: limits.maxActiveRooms,
          activeRooms: activeRoomsSet.size,
          error: `Maximum ${limits.maxActiveRooms} simultaneous active voice rooms reached. Please join an existing room or try again shortly.`,
        });
        return;
      }
      if (totalWsParticipants >= limits.maxTotalParticipants) {
        res.status(503).json({
          ok: false,
          code: 'VOICE_CAPACITY_REACHED',
          maxTotalParticipants: limits.maxTotalParticipants,
          activeParticipants: totalWsParticipants,
          error: `Platform voice capacity (${limits.maxTotalParticipants} simultaneous participants) reached. Please retry shortly.`,
        });
        return;
      }
    }

    let dbSeatIndex: number | null = null;
    if (liveSelf === undefined) {
      const [dbPart] = await db
        .select({ seatIndex: roomParticipants.seatIndex })
        .from(roomParticipants)
        .where(and(eq(roomParticipants.roomId, room.id), eq(roomParticipants.userUid, req.authUser!.uid)));
      if (dbPart && typeof dbPart.seatIndex === 'number') {
        dbSeatIndex = dbPart.seatIndex;
      }
    }
    const effectiveSeatIndex =
      liveSelf !== undefined
        ? liveSelf.seatIndex
        : dbSeatIndex !== null
          ? dbSeatIndex
          : room.ownerUid === req.authUser!.uid
            ? 0
            : null;
    const isSeated = effectiveSeatIndex !== null && effectiveSeatIndex >= 0;

    // Strict seated-only publish policy: only seated, non-banned participants can publish audio tracks.
    // Taking/leaving seats dynamically upgrades/revokes canPublish on the SFU via RoomServiceClient.updateParticipant.
    const canPublish = !isMicOrCompleteBanned && isSeated;

    const lk = getLiveKitConfig();
    const iceCfg = getIceServersConfig(req.authUser?.uid);
    const lkRoomName = toLiveKitRoomName(room.id, lk.voiceEnv);
    const audioProfile = {
      bitrateBps: 28_000,
      lowBandwidthBitrateBps: 20_000,
      hdBitrateBps: 40_000,
      dtx: true,
      red: true,
      regionOptimized: 'IN-mobile-4g',
    };

    if (lk.configured) {
      await voiceInfra.ensureLiveKitRoom(room.id);
      const firebaseUid = req.authUser!.uid;
      const issuedAtMs = Date.now();
      const expiresAtIso = new Date(issuedAtMs + limits.tokenTtlSeconds * 1000).toISOString();
      const accessToken = new AccessToken(lk.apiKey, lk.apiSecret, {
        identity: firebaseUid,
        name: req.authUser!.name,
        metadata: JSON.stringify({
          uid: firebaseUid,
          publicId: req.authUser!.publicId,
          role: req.authUser!.role,
          roomId: room.id,
          voiceEnv: lk.voiceEnv,
        }),
        ttl: limits.tokenTtlSeconds,
      });
      accessToken.addGrant({
        room: lkRoomName,
        roomJoin: true,
        canPublish,
        canSubscribe: true,
        canPublishData: true,
      });
      const jwt = await accessToken.toJwt();
      const managedTurnAvailable = lk.isLiveKitCloud || lk.builtinTurnEnabled;

      res.json({
        ok: true,
        provider: 'livekit',
        livekitConfigured: true,
        livekitMode: lk.isLiveKitCloud ? 'cloud' : 'self_hosted',
        voiceEnv: lk.voiceEnv,
        turnConfigured: iceCfg.hasTurn,
        managedTurnAvailable,
        turnAvailable: iceCfg.hasTurn || managedTurnAvailable,
        url: lk.url,
        token: jwt,
        roomName: lkRoomName,
        appRoomId: room.id,
        identity: firebaseUid,
        publicId: req.authUser!.publicId,
        isSeated,
        seatIndex: effectiveSeatIndex,
        canPublish,
        ttlSeconds: limits.tokenTtlSeconds,
        expiresAt: expiresAtIso,
        refreshAfterMs: limits.tokenRefreshAfterMs,
        maxParticipantsPerRoom: limits.maxParticipantsPerRoom,
        maxActiveRooms: limits.maxActiveRooms,
        audioProfile,
        // Only override LiveKit's built-in managed TURN/ICE servers when custom TURN credentials exist
        ...(iceCfg.hasTurn ? { iceServers: iceCfg.iceServers } : {}),
      });
      return;
    }

    if (strictLiveKitOnly) {
      res.status(503).json({
        ok: false,
        configured: false,
        voiceEnv: lk.voiceEnv,
        missing: lk.missing,
        turnConfigured: iceCfg.hasTurn,
        missingTurn: iceCfg.missingTurn,
        error: `LiveKit credentials missing on server (${lk.missing.join(', ')}). Configure these environment variables on the server to enable /api/livekit/token.`,
      });
      return;
    }

    const agoraAppId = process.env.AGORA_APP_ID?.trim();
    if (agoraAppId && !agoraAppId.startsWith('MY_')) {
      res.json({
        ok: true,
        provider: 'agora',
        livekitConfigured: false,
        voiceEnv: lk.voiceEnv,
        appId: agoraAppId,
        channel: lkRoomName,
        uid: req.authUser!.uid,
        publicId: req.authUser!.publicId,
        isSeated,
        seatIndex: effectiveSeatIndex,
        canPublish,
        maxParticipantsPerRoom: limits.maxParticipantsPerRoom,
        maxActiveRooms: limits.maxActiveRooms,
        audioProfile,
      });
      return;
    }

    res.json({
      ok: true,
      provider: 'webrtc',
      livekitConfigured: false,
      voiceEnv: lk.voiceEnv,
      turnConfigured: iceCfg.hasTurn,
      roomName: room.id,
      appRoomId: room.id,
      identity: req.authUser!.uid,
      publicId: req.authUser!.publicId,
      isSeated,
      seatIndex: effectiveSeatIndex,
      canPublish,
      maxParticipantsPerRoom: limits.maxParticipantsPerRoom,
      maxActiveRooms: limits.maxActiveRooms,
      audioProfile,
      iceServers: iceCfg.iceServers,
    });
  };

  // Dedicated LiveKit token endpoint (strict LiveKit check)
  app.post('/api/livekit/token', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    await handleVoiceRoomTokenRequest(req, res, String(req.body?.roomId || ''), true);
  });

  // Scalable Dedicated Audio Transport Token (LiveKit SFU primary -> WebRTC mesh fallback)
  app.post('/api/rooms/:roomId/voice-token', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    await handleVoiceRoomTokenRequest(req, res, String(req.params.roomId || ''), false);
  });

  // =========================================================================
  // CP MALL — PRIVATE WEDDING ROOM BOOKING, 3-HOUR SERVER TIMER & CEREMONY API
  // =========================================================================
  app.get('/api/weddings', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await listWeddingsForUser({
        viewerUid: req.authUser!.uid,
        viewerPublicId: req.authUser!.publicId,
        viewerRole: req.authUser!.role,
        hub: options.getRealtimeHub?.(),
      });
      res.json({ ok: true, ...data });
    } catch (err) {
      const status = Number((err as { statusCode?: number })?.statusCode || 500);
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to load wedding rooms.' });
    }
  });

  app.get('/api/weddings/:id', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await getWeddingBookingForUser({
        bookingId: String(req.params.id || '').trim(),
        viewerUid: req.authUser!.uid,
        viewerPublicId: req.authUser!.publicId,
        viewerRole: req.authUser!.role,
        hub: options.getRealtimeHub?.(),
      });
      res.json({ ok: true, ...data });
    } catch (err) {
      const status = Number((err as { statusCode?: number })?.statusCode || 500);
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to load wedding room.' });
    }
  });

  app.post('/api/weddings', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const rl = consumeRateLimit(`wedding-book:${req.authUser!.uid}`, 10, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: `Too many booking requests. Retry in ${rl.retryAfterSec}s.` });
      return;
    }
    try {
      const data = await createWeddingBooking({
        actorUid: req.authUser!.uid,
        venueId: typeof req.body?.venueId === 'string' ? req.body.venueId : undefined,
        title: typeof req.body?.title === 'string' ? req.body.title : undefined,
        startsAt: req.body?.startsAt ?? null,
        guestIdentifiers: Array.isArray(req.body?.guestIdentifiers) ? req.body.guestIdentifiers : [],
        hub: options.getRealtimeHub?.(),
      });
      res.status(201).json({ ok: true, ...data });
    } catch (err) {
      const status = Number((err as { statusCode?: number })?.statusCode || 400);
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to book wedding room.' });
    }
  });

  app.post('/api/weddings/:id/invite', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const targetIdentifier = String(req.body?.targetUid || req.body?.targetPublicId || req.body?.identifier || '').trim();
      if (!targetIdentifier) {
        res.status(400).json({ error: 'Provide a valid User ID to invite.' });
        return;
      }
      const data = await inviteWeddingGuest({
        actorUid: req.authUser!.uid,
        bookingId: String(req.params.id || '').trim(),
        targetIdentifier,
        hub: options.getRealtimeHub?.(),
      });
      res.json({ ok: true, ...data });
    } catch (err) {
      const status = Number((err as { statusCode?: number })?.statusCode || 400);
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to invite guest.' });
    }
  });

  app.post('/api/weddings/:id/confirm-ring', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await confirmWeddingRingExchange({
        actorUid: req.authUser!.uid,
        bookingId: String(req.params.id || '').trim(),
        hub: options.getRealtimeHub?.(),
      });
      res.json({ ok: true, ...data });
    } catch (err) {
      const status = Number((err as { statusCode?: number })?.statusCode || 400);
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to confirm ring exchange.' });
    }
  });

  app.post('/api/weddings/:id/seat', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const actionRaw = String(req.body?.action || '').trim().toLowerCase();
      if (!['take', 'leave', 'mute', 'unmute'].includes(actionRaw)) {
        res.status(400).json({ error: 'Invalid seat action.' });
        return;
      }
      const data = await updateWeddingSeat({
        actorUid: req.authUser!.uid,
        actorPublicId: req.authUser!.publicId,
        actorRole: req.authUser!.role,
        bookingId: String(req.params.id || '').trim(),
        action: actionRaw as 'take' | 'leave' | 'mute' | 'unmute',
        seatIndex: req.body?.seatIndex !== undefined ? Number(req.body.seatIndex) : undefined,
        hub: options.getRealtimeHub?.(),
      });
      res.json({ ok: true, ...data });
    } catch (err) {
      const status = Number((err as { statusCode?: number })?.statusCode || 400);
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to update seat.' });
    }
  });

  app.post('/api/weddings/:id/chat', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const rl = consumeRateLimit(`wedding-chat:${req.authUser!.uid}`, 30, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: `Slow down. Retry in ${rl.retryAfterSec}s.` });
      return;
    }
    try {
      const data = await postWeddingChatMessage({
        actorUid: req.authUser!.uid,
        actorPublicId: req.authUser!.publicId,
        actorRole: req.authUser!.role,
        bookingId: String(req.params.id || '').trim(),
        body: String(req.body?.body || ''),
        hub: options.getRealtimeHub?.(),
      });
      res.json({ ok: true, ...data });
    } catch (err) {
      const status = Number((err as { statusCode?: number })?.statusCode || 400);
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to send message.' });
    }
  });

  app.post('/api/weddings/:id/gift', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const rl = consumeRateLimit(`wedding-gift:${req.authUser!.uid}`, 20, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: `Too many gifts. Retry in ${rl.retryAfterSec}s.` });
      return;
    }
    try {
      const giftId = String(req.body?.giftId || '').trim();
      const recipientTarget = req.body?.recipientTarget === 'partner_b' ? 'partner_b' : 'partner_a';
      const quantity = Number(req.body?.quantity || 1);
      const idempotencyKey =
        typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey : undefined;
      if (!giftId) {
        res.status(400).json({ error: 'Missing giftId.' });
        return;
      }
      const data = await sendWeddingGift({
        actorUid: req.authUser!.uid,
        actorPublicId: req.authUser!.publicId,
        actorRole: req.authUser!.role,
        bookingId: String(req.params.id || '').trim(),
        recipientTarget,
        giftId,
        quantity,
        idempotencyKey,
        hub: options.getRealtimeHub?.(),
      });
      res.json({ ok: true, ...data });
    } catch (err) {
      const status = Number((err as { statusCode?: number })?.statusCode || 400);
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to send wedding gift.' });
    }
  });

  app.post('/api/weddings/:id/end', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await endWeddingBooking({
        actorUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
        bookingId: String(req.params.id || '').trim(),
        hub: options.getRealtimeHub?.(),
      });
      res.json({ ok: true, ...data });
    } catch (err) {
      const status = Number((err as { statusCode?: number })?.statusCode || 400);
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to end wedding room.' });
    }
  });

  // =========================================================================
  // USERS SEARCH, PUBLIC PROFILE, FRIENDS, BLOCKS & PRIVATE DM CHAT
  // =========================================================================
  app.get('/api/users/search', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const rl = consumeRateLimit(`search:${req.authUser!.uid}`, 60, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: `Too many searches. Retry in ${rl.retryAfterSec}s.` });
      return;
    }
    const q = String(req.query.q || '').trim();
    const page = Math.max(1, Math.floor(Number(req.query.page || 1)));
    const limit = Math.min(30, Math.max(5, Math.floor(Number(req.query.limit || 20))));
    const offset = (page - 1) * limit;

    const rows = await db
      .select({
        uid: users.uid,
        publicId: users.publicId,
        role: users.role,
        lastSeenAt: users.lastSeenAt,
        name: profiles.displayName,
        handle: profiles.handle,
        photoUrl: profiles.photoUrl,
        equippedFrameId: profiles.equippedFrameId,
        hideLastSeen: profiles.hideLastSeen,
        vipLevel: vipMemberships.vipLevel,
        vipStatus: vipMemberships.vipStatus,
      })
      .from(users)
      .innerJoin(profiles, eq(users.uid, profiles.userUid))
      .leftJoin(vipMemberships, eq(users.uid, vipMemberships.userUid))
      .where(
        and(
          eq(users.accountStatus, 'active'),
          q
            ? or(
                ilike(users.publicId, `%${q}%`),
                ilike(profiles.displayName, `%${q}%`),
                ilike(profiles.handle, `%${q}%`)
              )
            : undefined
        )
      )
      .orderBy(desc(users.lastSeenAt), desc(users.createdAt))
      .limit(limit + 1)
      .offset(offset);

    const hasMore = rows.length > limit;
    const slice = rows.slice(0, limit);
    const uids = slice.map((r) => r.uid);
    const viewerUid = req.authUser!.uid;

    const [validFrameSet, relRows] = await Promise.all([
      resolveValidFramesForUids(uids),
      uids.length > 0
        ? db
            .select()
            .from(friends)
            .where(
              or(
                and(eq(friends.requesterUid, viewerUid), inArray(friends.addresseeUid, uids)),
                and(inArray(friends.requesterUid, uids), eq(friends.addresseeUid, viewerUid))
              )
            )
        : Promise.resolve([]),
    ]);

    const hub = options.getRealtimeHub?.();
    res.json({
      ok: true,
      page,
      hasMore,
      users: slice.map((r) => {
        let friendStatus: string = r.uid === viewerUid ? 'self' : 'none';
        let relationId: number | null = null;
        if (r.uid !== viewerUid) {
          const matches = relRows.filter((rel) => rel.requesterUid === r.uid || rel.addresseeUid === r.uid);
          const blocked = matches.find((m) => m.status === 'blocked');
          const accepted = matches.find((m) => m.status === 'accepted');
          const pendOut = matches.find((m) => m.status === 'pending' && m.requesterUid === viewerUid);
          const pendIn = matches.find((m) => m.status === 'pending' && m.addresseeUid === viewerUid);
          if (blocked) {
            friendStatus = blocked.requesterUid === viewerUid ? 'blocked_by_me' : 'blocked_by_them';
            relationId = blocked.id;
          } else if (accepted) {
            friendStatus = 'friends';
            relationId = accepted.id;
          } else if (pendOut) {
            friendStatus = 'pending_outgoing';
            relationId = pendOut.id;
          } else if (pendIn) {
            friendStatus = 'pending_incoming';
            relationId = pendIn.id;
          }
        }
        const hidePresence = r.uid !== viewerUid && Boolean(r.hideLastSeen);
        return {
          uid: r.publicId,
          publicId: r.publicId,
          name: r.name,
          handle: r.handle,
          photoUrl: r.photoUrl,
          equippedFrameId:
            r.equippedFrameId && validFrameSet.has(`${r.uid}:${r.equippedFrameId}`)
              ? r.equippedFrameId
              : null,
          accountRole: r.role,
          isOfficialAdmin: isAppAdminRole(r.role),
          vipLevel: r.vipStatus === 'active' ? Number(r.vipLevel ?? 0) : 0,
          online: hidePresence ? false : hub ? hub.isUserOnline(r.uid) : false,
          lastSeenAt: hidePresence ? null : r.lastSeenAt ? r.lastSeenAt.toISOString() : null,
          hideLastSeen: Boolean(r.hideLastSeen),
          friendStatus,
          relationId,
        };
      }),
    });
  });

  app.get('/api/users/:id/profile', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const requested = String(req.params.id || '').trim();
    const resolved = await resolveUserByUidOrPublicId(requested);
    const hub = options.getRealtimeHub?.();
    const isOnline = resolved && hub ? hub.isUserOnline(resolved.uid) : false;
    const liveActiveRoom = resolved && hub ? hub.getUserActiveRoom(resolved.uid) : null;
    const profile = await getPublicUserProfile(requested, req.authUser!.uid, isOnline || Boolean(liveActiveRoom));
    if (!profile) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }
    if (resolved && resolved.uid !== req.authUser!.uid) {
      void recordProfileVisit(req.authUser!.uid, resolved.uid).catch(() => {});
    }
    const isViewerSelf = Boolean(resolved && resolved.uid === req.authUser!.uid);
    if (!isViewerSelf && profile.avatar && 'age' in profile.avatar) {
      delete (profile.avatar as { age?: number | null }).age;
    }
    const isBlockedRelation =
      profile.friendStatus === 'blocked_by_me' || profile.friendStatus === 'blocked_by_them';
    const profileMut = profile as typeof profile & {
      roomId?: string;
      roomTitle?: string;
      activeGameActivity?: {
        gameId: string;
        gameType: string;
        label: string;
        matchId: string;
        matchCode: string;
        status: string;
        joinable: boolean;
      } | null;
    };
    if ((!isViewerSelf && profile.hideLastSeen) || isBlockedRelation) {
      profileMut.online = false;
      profileMut.lastSeenAt = null;
      delete profileMut.roomId;
      delete profileMut.roomTitle;
      profileMut.activeGameActivity = null;
      profileMut.roomLocked = false;
    } else if (hub) {
      const activeGame = resolved ? hub.gameEngine.getUserActiveGameActivity(resolved.uid) : null;
      profileMut.online = isOnline || Boolean(liveActiveRoom) || Boolean(activeGame);
      if (liveActiveRoom) {
        profileMut.roomId = liveActiveRoom.roomId;
        profileMut.roomTitle = liveActiveRoom.roomTitle;
      } else {
        delete profileMut.roomId;
        delete profileMut.roomTitle;
        profileMut.roomLocked = false;
      }
      profileMut.activeGameActivity = activeGame
        ? {
            gameId: activeGame.gameType,
            gameType: activeGame.gameType,
            label: activeGame.gameLabel,
            matchId: activeGame.matchId,
            matchCode: activeGame.matchCode,
            status: activeGame.status,
            joinable: activeGame.joinable,
          }
        : null;
    }
    if (Array.isArray(profile.joinedRooms) && hub) {
      profile.joinedRooms = profile.joinedRooms.map((r) => {
        const liveCount = hub.getRoomParticipants(r.roomId).length;
        return {
          ...r,
          liveParticipantsCount: liveCount,
          online: liveCount > 0 || r.online,
        };
      });
    }
    if (profile.ownedRoom && hub) {
      const liveCount = hub.getRoomParticipants(profile.ownedRoom.roomId).length;
      profile.ownedRoom = {
        ...profile.ownedRoom,
        liveParticipantsCount: liveCount,
        online: liveCount > 0 || profile.ownedRoom.online,
      };
    }
    res.json({ ok: true, profile });
  });

  app.get('/api/users/:id/guards', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const requested = String(req.params.id || '').trim();
    const limit = Math.min(100, Math.max(3, Math.floor(Number(req.query.limit || 50))));
    const data = await getUserGuardRanking(requested, limit, req.authUser!.uid, req.authUser!.role);
    res.json({ ok: true, ...data });
  });

  app.get('/api/rooms/:roomId/custom-id/check', requireVerifiedSession, async (req, res) => {
    try {
      const code = String(req.query.code || '').trim();
      const result = await checkCustomRoomIdAvailability(code, String(req.params.roomId || ''));
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Check failed.' });
    }
  });

  app.post('/api/rooms/:roomId/custom-id', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const updated = await setCustomRoomIdAtomic({
        roomId: String(req.params.roomId || ''),
        actorUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
        customRoomCode: String(req.body?.customRoomCode || ''),
      });
      sharedRoomsCache = null;
      const hub = options.getRealtimeHub?.();
      const uidMap = await mapUidsToPublicIds([updated.ownerUid, ...(updated.adminUids || [])]);
      const serialized = serializeVoiceRoomForClient(
        updated,
        uidMap,
        hub ? hub.getRoomParticipants(updated.id).length : 0
      );
      hub?.broadcastToRoom(updated.id, { type: 'room:settings-updated', roomId: updated.id, room: serialized });
      hub?.broadcastAll({ type: 'room:list-updated', updatedRoomId: updated.id });
      res.json({ ok: true, room: serialized });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update Custom Room ID.' });
    }
  });

  app.get('/api/profile/custom-id/check', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const code = String(req.query.code || '').trim();
      const result = await checkCustomUserIdAvailability(code, req.authUser!.uid);
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Check failed.' });
    }
  });

  app.post('/api/profile/custom-id', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await setCustomUserIdAtomic({
        userUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
        customUserId: String(req.body?.customUserId || ''),
      });
      const updatedUser = await getFullUserView(req.authUser!.uid, { bypassCache: true });
      const sanitized = updatedUser ? sanitizeUserForClient(updatedUser) : null;
      const hub = options.getRealtimeHub?.();
      if (sanitized) hub?.sendToUser(req.authUser!.uid, { type: 'user:refresh', user: sanitized });
      res.json({ ok: true, publicId: result.publicId, user: sanitized });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update Custom User ID.' });
    }
  });

  // ---------- VIP BENEFITS (VIP 1–20) SUMMARY & CUSTOMIZATION ENDPOINTS ----------
  app.get('/api/vip/benefits-summary', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const summary = await getUserVipBenefitsSummary(req.authUser!.uid, req.authUser!.role);
      res.json({ ok: true, summary });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load VIP benefits.' });
    }
  });

  app.post('/api/vip/custom-frame', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await createVip17CustomProfileFrame({
        userUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
        frameName: String(req.body?.frameName || ''),
        imageUrl: String(req.body?.imageUrl || ''),
        autoEquip: req.body?.autoEquip !== false,
      });
      const [updatedUser, invRows] = await Promise.all([
        getFullUserView(req.authUser!.uid, { bypassCache: true }),
        db.select().from(userInventory).where(eq(userInventory.userUid, req.authUser!.uid)),
      ]);
      const sanitized = updatedUser ? sanitizeUserForClient(updatedUser) : null;
      const isAdmin = isAppAdminRole(req.authUser!.role);
      const nowMs = Date.now();
      const serializedInv = invRows
        .filter(
          (inv) =>
            (isAdmin || !EXCLUSIVE_SYSTEM_ITEM_IDS.has(inv.itemId)) &&
            (!inv.expiresAt || new Date(inv.expiresAt).getTime() > nowMs) &&
            Number(inv.quantity ?? 1) > 0
        )
        .map((inv) => ({ ...inv, userUid: updatedUser?.publicId || req.authUser!.publicId }));
      const hub = options.getRealtimeHub?.();
      if (sanitized) hub?.sendToUser(req.authUser!.uid, { type: 'user:refresh', user: sanitized });
      hub?.sendToUser(req.authUser!.uid, { type: 'inventory:updated', inventory: serializedInv });
      sharedRoomsCache = null;
      await hub?.refreshParticipantSocialState([req.authUser!.uid]).catch(() => {});
      res.json({ ok: true, frame: result, user: sanitized, inventory: serializedInv });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create custom frame.' });
    }
  });

  app.post('/api/vip/custom-packet-design', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await saveVip18CustomPacketDesign({
        userUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
        customOgPacketCoverUrl:
          req.body?.customOgPacketCoverUrl !== undefined ? req.body.customOgPacketCoverUrl : undefined,
        customRainPacketUrl:
          req.body?.customRainPacketUrl !== undefined ? req.body.customRainPacketUrl : undefined,
      });
      const updatedUser = await getFullUserView(req.authUser!.uid, { bypassCache: true });
      const sanitized = updatedUser ? sanitizeUserForClient(updatedUser) : null;
      const hub = options.getRealtimeHub?.();
      if (sanitized) hub?.sendToUser(req.authUser!.uid, { type: 'user:refresh', user: sanitized });
      res.json({ ok: true, design: result, user: sanitized });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save custom packet design.' });
    }
  });

  app.post('/api/vip/custom-title', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await saveVip20PersonalCustomTitle({
        userUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
        text: req.body?.text === null ? null : String(req.body?.text || ''),
        color: typeof req.body?.color === 'string' ? req.body.color : undefined,
        style: typeof req.body?.style === 'string' ? req.body.style : undefined,
      });
      const updatedUser = await getFullUserView(req.authUser!.uid, { bypassCache: true });
      const sanitized = updatedUser ? sanitizeUserForClient(updatedUser) : null;
      const hub = options.getRealtimeHub?.();
      if (sanitized) hub?.sendToUser(req.authUser!.uid, { type: 'user:refresh', user: sanitized });
      await hub?.refreshParticipantSocialState([req.authUser!.uid]).catch(() => {});
      res.json({ ok: true, customTitle: result, user: sanitized });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save Personal Custom Title.' });
    }
  });

  app.get('/api/users/:id/joined-rooms', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const requested = String(req.params.id || '').trim();
    const hub = options.getRealtimeHub?.();
    const roomsList = await getUserJoinedRooms(requested, req.authUser!.uid);
    res.json({
      ok: true,
      joinedRooms: roomsList.map((r) => {
        const liveCount = hub ? hub.getRoomParticipants(r.roomId).length : r.liveParticipantsCount;
        return {
          ...r,
          liveParticipantsCount: liveCount,
          online: liveCount > 0 || r.online,
        };
      }),
    });
  });

  app.get('/api/profile/animations', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const [unlocked, catalog] = await Promise.all([
      listUserProfileAnimations(req.authUser!.uid),
      listProfileAnimations(false),
    ]);
    res.json({ ok: true, unlocked, catalog });
  });

  app.post('/api/profile/animations/equip', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const animationId = req.body?.animationId ? String(req.body.animationId).trim() : null;
      const user = await equipUserProfileAnimation(req.authUser!.uid, animationId);
      const unlocked = await listUserProfileAnimations(req.authUser!.uid);
      res.json({ ok: true, user: user ? sanitizeUserForClient(user) : null, unlocked });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to equip animation.' });
    }
  });

  app.delete('/api/profile/animations/equip', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const user = await equipUserProfileAnimation(req.authUser!.uid, null);
    const unlocked = await listUserProfileAnimations(req.authUser!.uid);
    res.json({ ok: true, user: user ? sanitizeUserForClient(user) : null, unlocked });
  });

  app.patch('/api/profile/privacy', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const showJoinedRooms =
      typeof req.body?.showJoinedRooms === 'boolean' ? req.body.showJoinedRooms : undefined;
    const hideLastSeen =
      typeof req.body?.hideLastSeen === 'boolean' ? req.body.hideLastSeen : undefined;
    const hideServerGiftNotifications =
      typeof req.body?.hideServerGiftNotifications === 'boolean'
        ? req.body.hideServerGiftNotifications
        : undefined;
    let hideGuardList =
      typeof req.body?.hideGuardList === 'boolean' ? req.body.hideGuardList : undefined;
    if (hideGuardList === true && !isAppAdminRole(req.authUser!.role)) {
      const ent = await getUserVipFeatureEntitlements(req.authUser!.uid).catch(() => null);
      if (!ent?.entitlements.hideGuardList) {
        res.status(403).json({
          error: 'Hide Guard List requires the active VIP Hide Guard List privilege.',
        });
        return;
      }
    }
    const updated = await updateSafeProfile(req.authUser!.uid, {
      showJoinedRooms,
      hideLastSeen,
      hideServerGiftNotifications,
      hideGuardList,
    });
    const sanitized = sanitizeUserForClient(updated);
    const hub = options.getRealtimeHub?.();
    if (hideLastSeen !== undefined) {
      hub?.updateUserPresencePrivacy(req.authUser!.uid, Boolean(sanitized.hideLastSeen));
    }
    hub?.sendToUser(req.authUser!.uid, { type: 'user:refresh', user: sanitized });
    res.json({ ok: true, user: sanitized });
  });

  app.post('/api/profile/complete-setup', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name : '';
      const genderRaw = String(req.body?.gender || '');
      const gender: 'Male' | 'Female' | 'Other' =
        genderRaw === 'Female' || genderRaw === 'Other' ? genderRaw : genderRaw === 'Male' ? 'Male' : ('' as 'Male');
      const age = Number(req.body?.age);
      const photoUrl =
        req.body?.photoUrl === undefined
          ? undefined
          : req.body.photoUrl === null
            ? null
            : String(req.body.photoUrl);

      const updated = await completeInitialProfileSetup(req.authUser!.uid, {
        name,
        gender,
        age,
        photoUrl,
      });
      const sanitized = sanitizeUserForClient(updated);
      const hub = options.getRealtimeHub?.();
      hub?.sendToUser(req.authUser!.uid, { type: 'user:refresh', user: sanitized });
      res.json({ ok: true, user: sanitized });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to save profile setup.',
      });
    }
  });

  app.get('/api/emotes', requireVerifiedSession, async (req, res) => {
    const rawKind = String(req.query.kind || '').trim();
    const kind = rawKind === 'sticker' ? 'sticker' : rawKind === 'emote' ? 'emote' : undefined;
    const items = await listEmotesCatalog(kind, false);
    res.json({ ok: true, items });
  });

  // =========================================================================
  // CP PROPOSALS & SYNCHRONIZED RELATIONSHIPS
  // =========================================================================
  app.get('/api/cp/state', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const state = await getCpStateForUser(req.authUser!.uid);
    res.json({ ok: true, ...state });
  });

  app.post('/api/cp/propose', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const toUid = String(req.body?.toUid || req.body?.toPublicId || req.body?.targetId || '').trim();
    const ringNumber = Number(req.body?.ringNumber || 1);
    const ringName = String(req.body?.ringName || 'Couple Bond Ring').trim();
    if (!toUid) {
      res.status(400).json({ error: 'Target Public User ID is required.' });
      return;
    }
    try {
      const result = await proposeCpAtomic({
        fromUid: req.authUser!.uid,
        toIdentifier: toUid,
        ringNumber,
        ringName,
      });
      const [senderState, recipientState] = await Promise.all([
        getCpStateForUser(result.fromUidInternal),
        getCpStateForUser(result.toUidInternal),
      ]);
      const hub = options.getRealtimeHub?.();
      hub?.sendToUser(result.toUidInternal, {
        type: 'cp:proposal',
        fromName: req.authUser!.name,
        fromUid: result.fromPublicId,
        ringName,
        cpState: recipientState,
      });
      hub?.sendToUser(result.fromUidInternal, { type: 'cp:updated', cpState: senderState });
      void logCpHistoryEvent({
        actorUid: result.fromUidInternal,
        partnerUid: result.toUidInternal,
        eventType: 'proposal_sent',
        title: 'Sent CP Proposal',
        detail: `${ringName} proposed to ${result.toPublicId}.`,
        metadata: { proposalId: result.proposal.id, ringNumber, ringName },
      });
      res.json({ ok: true, proposalId: result.proposal.id, cpState: senderState });
    } catch (err) {
      const status = err instanceof CpDomainError ? err.statusCode : 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'CP proposal failed.' });
    }
  });

  app.post('/api/cp/proposals/:proposalId/cancel', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const proposalId = String(req.params.proposalId || '').trim();
    if (!proposalId) {
      res.status(400).json({ error: 'Proposal ID is required.' });
      return;
    }
    try {
      const result = await cancelCpProposalAtomic({
        actorUid: req.authUser!.uid,
        proposalId,
      });
      const [senderState, recipientState] = await Promise.all([
        getCpStateForUser(result.fromUidInternal),
        getCpStateForUser(result.toUidInternal),
      ]);
      const hub = options.getRealtimeHub?.();
      hub?.sendToUser(result.fromUidInternal, { type: 'cp:updated', action: 'cancelled', cpState: senderState });
      hub?.sendToUser(result.toUidInternal, { type: 'cp:updated', action: 'cancelled', cpState: recipientState });
      res.json({ ok: true, cpState: senderState });
    } catch (err) {
      const status = err instanceof CpDomainError ? err.statusCode : 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to cancel CP proposal.' });
    }
  });

  app.post('/api/cp/proposals/:proposalId/respond', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const proposalId = String(req.params.proposalId || '').trim();
    const accept = Boolean(req.body?.accept || req.body?.action === 'accept');
    try {
      const result = await respondCpProposalWithChatAtomic(
        proposalId,
        req.authUser!.uid,
        accept ? 'accept' : 'reject'
      );
      const [fromUser, toUser, fromState, toState, fromTags, toTags, toInvRows] = await Promise.all([
        getFullUserView(result.fromUid, { bypassCache: true }),
        getFullUserView(result.toUid, { bypassCache: true }),
        getCpStateForUser(result.fromUid),
        getCpStateForUser(result.toUid),
        getUserRelationshipTags(result.fromUid, { activeOnly: false }),
        getUserRelationshipTags(result.toUid, { activeOnly: false }),
        db.select().from(userInventory).where(eq(userInventory.userUid, req.authUser!.uid)),
      ]);
      const hub = options.getRealtimeHub?.();
      const statusLabel = result.action === 'accepted' ? 'accepted' : 'rejected';

      // Push live system DM message & card update to both partners' 1-to-1 chat threads
      if (result.systemMessage) {
        const dmPayload = {
          type: 'dm:message',
          message: {
            ...result.systemMessage,
            cpProposalUpdate: {
              proposalId: result.proposalId,
              status: statusLabel,
            },
          },
        };
        hub?.sendToUser(result.fromUid, dmPayload);
        hub?.sendToUser(result.toUid, dmPayload);
      }

      hub?.sendToUser(result.fromUid, {
        type: 'cp:updated',
        action: statusLabel,
        cpState: fromState,
        user: fromUser ? sanitizeUserForClient(fromUser) : null,
      });
      hub?.sendToUser(result.toUid, {
        type: 'cp:updated',
        action: statusLabel,
        cpState: toState,
        user: toUser ? sanitizeUserForClient(toUser) : null,
      });
      hub?.sendToUser(result.fromUid, {
        type: 'tag:updated',
        tags: fromTags,
        user: fromUser ? sanitizeUserForClient(fromUser) : null,
      });
      hub?.sendToUser(result.toUid, {
        type: 'tag:updated',
        tags: toTags,
        user: toUser ? sanitizeUserForClient(toUser) : null,
      });

      if (result.action === 'accepted') {
        const acceptedPayload = {
          type: 'cp:proposal:accepted',
          proposalId: result.proposalId,
          relationshipId: result.relationship?.id ?? null,
          fromPublicId: result.fromPublicId,
          fromName: result.fromName,
          toPublicId: result.toPublicId,
          toName: result.toName,
          ringName: result.relationship?.ringName ?? 'Couple Bond Ring',
          ringNumber: result.relationship?.ringNumber ?? 1,
          ringItemId: result.relationship?.ringItemId ?? null,
        };
        const createdPayload = {
          type: 'cp:relationship:created',
          relationshipId: result.relationship?.id ?? null,
          fromPublicId: result.fromPublicId,
          toPublicId: result.toPublicId,
          ringName: result.relationship?.ringName ?? 'Couple Bond Ring',
          ringNumber: result.relationship?.ringNumber ?? 1,
          ringItemId: result.relationship?.ringItemId ?? null,
        };
        const partnerPayload = {
          type: 'cp:partner:updated',
          relationshipId: result.relationship?.id ?? null,
          action: 'created',
        };
        for (const memberUid of [result.fromUid, result.toUid]) {
          hub?.sendToUser(memberUid, acceptedPayload);
          hub?.sendToUser(memberUid, createdPayload);
          hub?.sendToUser(memberUid, partnerPayload);
          hub?.sendToUser(memberUid, { type: 'cp:radar:updated', reason: 'relationship_created' });
        }
        for (const otherUid of result.affectedOtherUsers || []) {
          hub?.sendToUser(otherUid, {
            type: 'cp:proposal:rejected',
            reason: 'auto_rejected',
          });
          hub?.sendToUser(otherUid, { type: 'cp:radar:updated', reason: 'proposal_auto_rejected' });
        }
        if (fromUser) {
          hub?.sendToUser(result.fromUid, { type: 'user:refresh', user: sanitizeUserForClient(fromUser) });
        }
        if (toUser) {
          hub?.sendToUser(result.toUid, { type: 'user:refresh', user: sanitizeUserForClient(toUser) });
        }
      } else {
        const rejectedPayload = {
          type: 'cp:proposal:rejected',
          proposalId: result.proposalId,
          fromPublicId: result.fromPublicId,
          toPublicId: result.toPublicId,
          toName: result.toName,
        };
        hub?.sendToUser(result.fromUid, rejectedPayload);
        hub?.sendToUser(result.toUid, rejectedPayload);
        hub?.sendToUser(result.fromUid, { type: 'cp:radar:updated', reason: 'proposal_rejected' });
        hub?.sendToUser(result.toUid, { type: 'cp:radar:updated', reason: 'proposal_rejected' });
        if (fromUser) {
          // Refresh sender wallet in case a reserved gift was refunded
          hub?.sendToUser(result.fromUid, { type: 'user:refresh', user: sanitizeUserForClient(fromUser) });
        }
      }

      await hub?.refreshParticipantSocialState([result.fromUid, result.toUid]);
      const selfPubId = toUser?.publicId || req.authUser!.publicId;
      res.json({
        ok: true,
        status: statusLabel,
        relationshipId: result.relationship?.id ?? null,
        ringName: result.relationship?.ringName ?? null,
        ringNumber: result.relationship?.ringNumber ?? null,
        partnerName: result.fromName,
        systemMessage: result.systemMessage,
        cpState: toState,
        user: toUser ? sanitizeUserForClient(toUser) : null,
        inventory: toInvRows.map((inv) => ({ ...inv, userUid: selfPubId })),
      });
    } catch (err) {
      const status = err instanceof CpDomainError ? err.statusCode : 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to respond to CP proposal.' });
    }
  });

  app.post('/api/cp/break', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await breakCpRelationshipAtomic(req.authUser!.uid);
      const [userA, userB, stateA, stateB, tagsA, tagsB] = await Promise.all([
        getFullUserView(result.userAUidInternal, { bypassCache: true }),
        getFullUserView(result.userBUidInternal, { bypassCache: true }),
        getCpStateForUser(result.userAUidInternal),
        getCpStateForUser(result.userBUidInternal),
        getUserRelationshipTags(result.userAUidInternal, { activeOnly: false }),
        getUserRelationshipTags(result.userBUidInternal, { activeOnly: false }),
      ]);
      void logCpHistoryEvent({
        relationshipId: result.relationshipId,
        actorUid: req.authUser!.uid,
        partnerUid: result.partnerUidInternal,
        eventType: 'relationship_ended',
        title: 'CP Bond Ended',
        detail: 'Ended active CP relationship.',
        metadata: { relationshipId: result.relationshipId },
      });
      const hub = options.getRealtimeHub?.();
      hub?.sendToUser(result.userAUidInternal, {
        type: 'cp:updated',
        action: 'ended',
        cpState: stateA,
        user: userA ? sanitizeUserForClient(userA) : null,
      });
      hub?.sendToUser(result.userBUidInternal, {
        type: 'cp:updated',
        action: 'ended',
        cpState: stateB,
        user: userB ? sanitizeUserForClient(userB) : null,
      });
      hub?.sendToUser(result.userAUidInternal, {
        type: 'tag:updated',
        tags: tagsA,
        user: userA ? sanitizeUserForClient(userA) : null,
      });
      hub?.sendToUser(result.userBUidInternal, {
        type: 'tag:updated',
        tags: tagsB,
        user: userB ? sanitizeUserForClient(userB) : null,
      });
      if (userA) hub?.sendToUser(result.userAUidInternal, { type: 'user:refresh', user: sanitizeUserForClient(userA) });
      if (userB) hub?.sendToUser(result.userBUidInternal, { type: 'user:refresh', user: sanitizeUserForClient(userB) });
      await hub?.refreshParticipantSocialState([result.userAUidInternal, result.userBUidInternal]);

      const actorUser = result.userAUidInternal === req.authUser!.uid ? userA : userB;
      const actorState = result.userAUidInternal === req.authUser!.uid ? stateA : stateB;
      res.json({
        ok: true,
        cpState: actorState,
        user: actorUser ? sanitizeUserForClient(actorUser) : null,
      });
    } catch (err) {
      const status = err instanceof CpDomainError ? err.statusCode : 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to end CP relationship.' });
    }
  });

  // Immediate Self-Breakup (Atomic Fee Deduction: Tag = 10,000 coins, CP = 100,000 coins)
  app.post('/api/relationships/breakup-immediate', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const kind = String(req.body?.kind || '').toLowerCase() === 'tag' ? 'tag' : 'cp';
    const feeCoins = kind === 'tag' ? 10_000 : 100_000;
    const tagId = typeof req.body?.tagId === 'string' ? req.body.tagId.trim() : '';

    try {
      await db.transaction(async (tx) => {
        const [walletRow] = await tx
          .select()
          .from(wallets)
          .where(eq(wallets.userUid, req.authUser!.uid))
          .for('update');
        if (!walletRow || Number(walletRow.coins ?? 0) < feeCoins) {
          throw new Error(`Insufficient coins. Immediate ${kind.toUpperCase()} breakup requires ${feeCoins.toLocaleString()} coins.`);
        }
        await tx
          .update(wallets)
          .set({
            coins: Number(walletRow.coins) - feeCoins,
            totalSpentCoins: Number(walletRow.totalSpentCoins ?? 0) + feeCoins,
            updatedAt: new Date(),
          })
          .where(eq(wallets.userUid, req.authUser!.uid));
        await tx.insert(walletTransactions).values({
          txId: `BRK-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
          userUid: req.authUser!.uid,
          type: 'relationship_breakup_fee',
          amount: -feeCoins,
          balanceAfter: Number(walletRow.coins) - feeCoins,
          referenceId: tagId || kind,
          description: `Immediate ${kind.toUpperCase()} self-breakup fee`,
          createdAt: new Date(),
        });
      });

      if (kind === 'cp') {
        const result = await breakCpRelationshipAtomic(req.authUser!.uid);
        const [userA, userB, stateA, stateB] = await Promise.all([
          getFullUserView(result.userAUidInternal, { bypassCache: true }),
          getFullUserView(result.userBUidInternal, { bypassCache: true }),
          getCpStateForUser(result.userAUidInternal),
          getCpStateForUser(result.userBUidInternal),
        ]);
        const hub = options.getRealtimeHub?.();
        hub?.sendToUser(result.userAUidInternal, { type: 'cp:updated', action: 'ended', cpState: stateA, user: userA ? sanitizeUserForClient(userA) : null });
        hub?.sendToUser(result.userBUidInternal, { type: 'cp:updated', action: 'ended', cpState: stateB, user: userB ? sanitizeUserForClient(userB) : null });
        // Notify peer via DM
        await pool.query(
          `INSERT INTO public.messages (sender_uid, recipient_uid, body, kind, created_at)
           VALUES ($1, $2, $3, 'system', now())`,
          [req.authUser!.uid, result.partnerUidInternal, `${req.authUser!.name} ended the CP relationship.`]
        ).catch(() => {});
        const actorUser = result.userAUidInternal === req.authUser!.uid ? userA : userB;
        res.json({ ok: true, feeCharged: feeCoins, kind: 'cp', user: actorUser ? sanitizeUserForClient(actorUser) : null });
        return;
      }

      if (tagId) {
        await db.execute(sql`UPDATE public.relationship_tags SET status = 'ended', updated_at = now() WHERE id = ${tagId} AND (user_a_uid = ${req.authUser!.uid} OR user_b_uid = ${req.authUser!.uid})`);
      }
      const actorUser = await getFullUserView(req.authUser!.uid, { bypassCache: true });
      res.json({ ok: true, feeCharged: feeCoins, kind: 'tag', user: actorUser ? sanitizeUserForClient(actorUser) : null });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Immediate breakup failed.' });
    }
  });

  // Ensure CP relationship preferences table exists (stores custom CP Home background scoped strictly to CP page)
  let cpPrefsTableReady = false;
  const ensureCpPrefsTable = async () => {
    if (cpPrefsTableReady) return;
    await pool.query(`
      CREATE TABLE IF NOT EXISTS public.cp_relationship_prefs (
        relationship_id text PRIMARY KEY,
        custom_background_url text,
        updated_by_uid text,
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    cpPrefsTableReady = true;
  };

  app.get('/api/cp/relationship/:userId', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      await ensureCpPrefsTable();
      const targetIdentifier = String(req.params.userId || '').trim();
      const target = await resolveUserByUidOrPublicId(targetIdentifier);
      if (!target) {
        res.status(404).json({ ok: false, error: 'Player not found.' });
        return;
      }
      const [activeRel] = await db
        .select()
        .from(cpRelationships)
        .where(
          and(
            eq(cpRelationships.status, 'active'),
            or(eq(cpRelationships.userAUid, target.uid), eq(cpRelationships.userBUid, target.uid))
          )
        )
        .orderBy(desc(cpRelationships.startedAt))
        .limit(1);

      if (!activeRel) {
        res.json({ ok: true, hasActiveCp: false, isPartner: false, ownedRingNumbers: [], recentGifts: [] });
        return;
      }

      const actorUid = req.authUser!.uid;
      const isPartner = actorUid === activeRel.userAUid || actorUid === activeRel.userBUid;
      const [prefRes, invRows, giftData] = await Promise.all([
        pool.query<{ custom_background_url: string | null }>(
          `SELECT custom_background_url FROM public.cp_relationship_prefs WHERE relationship_id = $1 LIMIT 1`,
          [activeRel.id]
        ),
        db
          .select({ itemId: userInventory.itemId })
          .from(userInventory)
          .where(
            and(
              inArray(userInventory.userUid, [activeRel.userAUid, activeRel.userBUid]),
              eq(userInventory.category, 'ring')
            )
          ),
        getCpGiftsForUser(activeRel.userAUid).catch(() => ({ gifts: [] as Array<Record<string, unknown>> })),
      ]);

      const ringNums = new Set<number>();
      if (activeRel.ringNumber) ringNums.add(Number(activeRel.ringNumber));
      for (const r of invRows) {
        const m = String(r.itemId || '').match(/^ring-(\d+)$/i);
        if (m) ringNums.add(Number(m[1]));
      }

      res.json({
        ok: true,
        hasActiveCp: true,
        relationshipId: activeRel.id,
        isPartner,
        ringNumber: Number(activeRel.ringNumber || 1),
        ringName: activeRel.ringName || 'Couple Bond Ring',
        ringItemId: activeRel.ringItemId || `ring-${Number(activeRel.ringNumber || 1)}`,
        since: activeRel.startedAt.toISOString(),
        customBackgroundUrl: prefRes.rows[0]?.custom_background_url || null,
        ownedRingNumbers: Array.from(ringNums).sort((a, b) => a - b),
        recentGifts: Array.isArray((giftData as { gifts?: unknown[] }).gifts)
          ? (giftData as { gifts: unknown[] }).gifts.slice(0, 20)
          : [],
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Failed to load CP relationship.' });
    }
  });

  app.patch('/api/cp/ring', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const actorUid = req.authUser!.uid;
      const ringNumber = Math.round(Number(req.body?.ringNumber ?? 0));
      const ringItemIdRaw = String(req.body?.ringItemId || (ringNumber > 0 ? `ring-${ringNumber}` : '')).trim();
      if (!Number.isFinite(ringNumber) || ringNumber < 1 || ringNumber > 99) {
        res.status(400).json({ ok: false, error: 'Invalid ring selection.' });
        return;
      }

      const [activeRel] = await db
        .select()
        .from(cpRelationships)
        .where(
          and(
            eq(cpRelationships.status, 'active'),
            or(eq(cpRelationships.userAUid, actorUid), eq(cpRelationships.userBUid, actorUid))
          )
        )
        .orderBy(desc(cpRelationships.startedAt))
        .limit(1);

      if (!activeRel) {
        res.status(403).json({ ok: false, error: 'Only active CP partners can equip a couple ring.' });
        return;
      }

      // Verify ownership by either partner (or already equipped on this relationship)
      const isAlreadyRelRing = Number(activeRel.ringNumber) === ringNumber;
      const [ownedRow] = isAlreadyRelRing
        ? [null]
        : await db
            .select({ id: userInventory.id, itemId: userInventory.itemId })
            .from(userInventory)
            .where(
              and(
                inArray(userInventory.userUid, [activeRel.userAUid, activeRel.userBUid]),
                eq(userInventory.category, 'ring'),
                eq(userInventory.itemId, ringItemIdRaw)
              )
            )
            .limit(1);

      if (!isAlreadyRelRing && !ownedRow) {
        res.status(403).json({ ok: false, error: 'You must own this ring in your Ring Box before equipping it.' });
        return;
      }

      const [catalogItem] = await db
        .select({ name: shopItems.name, id: shopItems.id })
        .from(shopItems)
        .where(and(eq(shopItems.category, 'ring'), eq(shopItems.ringNumber, ringNumber)))
        .limit(1);

      const resolvedName = String(catalogItem?.name || req.body?.ringName || activeRel.ringName || `Ring ${ringNumber}`).slice(0, 80);
      const resolvedItemId = String(catalogItem?.id || ringItemIdRaw);

      await db
        .update(cpRelationships)
        .set({
          ringNumber,
          ringName: resolvedName,
          ringItemId: resolvedItemId,
        })
        .where(eq(cpRelationships.id, activeRel.id));

      invalidateUserViewCache(activeRel.userAUid);
      invalidateUserViewCache(activeRel.userBUid);

      const [userA, userB, stateA, stateB] = await Promise.all([
        getFullUserView(activeRel.userAUid, { bypassCache: true }),
        getFullUserView(activeRel.userBUid, { bypassCache: true }),
        getCpStateForUser(activeRel.userAUid),
        getCpStateForUser(activeRel.userBUid),
      ]);

      const hub = options.getRealtimeHub?.();
      hub?.sendToUser(activeRel.userAUid, {
        type: 'cp:updated',
        action: 'ring_updated',
        cpState: stateA,
        user: userA ? sanitizeUserForClient(userA) : null,
      });
      hub?.sendToUser(activeRel.userBUid, {
        type: 'cp:updated',
        action: 'ring_updated',
        cpState: stateB,
        user: userB ? sanitizeUserForClient(userB) : null,
      });
      await hub?.refreshParticipantSocialState([activeRel.userAUid, activeRel.userBUid]);

      res.json({
        ok: true,
        ringNumber,
        ringName: resolvedName,
        ringItemId: resolvedItemId,
        cpState: actorUid === activeRel.userAUid ? stateA : stateB,
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Failed to set CP ring.' });
    }
  });

  app.patch('/api/cp/background', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      await ensureCpPrefsTable();
      const actorUid = req.authUser!.uid;
      const rawUrl = String(req.body?.customBackgroundUrl ?? '').trim();
      const safeUrl = rawUrl ? validateSafeMediaUrl(rawUrl) : '';

      const [activeRel] = await db
        .select()
        .from(cpRelationships)
        .where(
          and(
            eq(cpRelationships.status, 'active'),
            or(eq(cpRelationships.userAUid, actorUid), eq(cpRelationships.userBUid, actorUid))
          )
        )
        .orderBy(desc(cpRelationships.startedAt))
        .limit(1);

      if (!activeRel) {
        res.status(403).json({ ok: false, error: 'Only active CP partners can update the CP background.' });
        return;
      }

      await pool.query(
        `INSERT INTO public.cp_relationship_prefs (relationship_id, custom_background_url, updated_by_uid, updated_at)
         VALUES ($1, $2, $3, now())
         ON CONFLICT (relationship_id)
         DO UPDATE SET custom_background_url = EXCLUDED.custom_background_url, updated_by_uid = EXCLUDED.updated_by_uid, updated_at = now()`,
        [activeRel.id, safeUrl || null, actorUid]
      );

      invalidateUserViewCache(activeRel.userAUid);
      invalidateUserViewCache(activeRel.userBUid);

      const hub = options.getRealtimeHub?.();
      for (const targetUid of [activeRel.userAUid, activeRel.userBUid]) {
        hub?.sendToUser(targetUid, {
          type: 'cp:updated',
          action: 'background_updated',
          customBackgroundUrl: safeUrl || null,
        });
      }

      res.json({ ok: true, customBackgroundUrl: safeUrl || null });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Invalid background image URL.' });
    }
  });

  app.get('/api/cp/dashboard', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const dashboard = await getCpDashboardSnapshot(req.authUser!.uid);
      res.json({ ok: true, dashboard });
    } catch (err) {
      const status = err instanceof CpDomainError ? err.statusCode : 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to load CP dashboard.' });
    }
  });

  app.get('/api/cp/gifts', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await getCpGiftsForUser(req.authUser!.uid);
      res.json({ ok: true, ...data });
    } catch (err) {
      const status = err instanceof CpDomainError ? err.statusCode : 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to load CP gifts.' });
    }
  });

  app.get('/api/cp/moments', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await getCpMoments(req.authUser!.uid);
      res.json({ ok: true, ...data });
    } catch (err) {
      const status = err instanceof CpDomainError ? err.statusCode : 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to load CP moments.' });
    }
  });

  app.post('/api/cp/moments', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const rl = consumeRateLimit(`cp_moment_post:${req.authUser!.uid}`, 10, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Please wait a moment before posting another CP moment.' });
      return;
    }
    if (String(req.body?.mediaType || 'photo').toLowerCase() === 'video') {
      res.status(400).json({ error: 'CP Moments support photos only. Video upload is disabled.' });
      return;
    }
    const mediaUrl = String(req.body?.mediaUrl || '').trim();
    const caption = typeof req.body?.caption === 'string' ? req.body.caption : '';
    try {
      const { moment, partnerUidInternal } = await createCpMoment({
        uid: req.authUser!.uid,
        mediaType: 'photo',
        mediaUrl,
        caption,
      });
      const hub = options.getRealtimeHub?.();
      hub?.sendToUser(partnerUidInternal, { type: 'cp:updated', action: 'moment_added' });
      void awardSoulRealmExpForCoupleActivity(req.authUser!.uid, 'cp_moment', moment.id).then((srExp) => {
        if (srExp && srExp.applied) {
          for (const mUid of [srExp.userAUid, srExp.userBUid].filter(Boolean) as string[]) {
            hub?.sendToUser(mUid, {
              type: 'cp:realm:exp_updated',
              relationshipId: srExp.relationshipId,
              delta: srExp.delta,
              expAfter: srExp.expAfter,
              levelAfter: srExp.levelAfter,
              source: 'cp_moment',
            });
            if (srExp.leveledUp) {
              const lvlData = {
                type: 'cp:realm:level_up',
                relationshipId: srExp.relationshipId,
                prevLevel: srExp.prevLevel,
                level: srExp.levelAfter,
                stageName: srExp.stageName,
                expAfter: srExp.expAfter,
              };
              hub?.sendToUser(mUid, lvlData);
              hub?.sendToUser(mUid, { ...lvlData, type: 'cp:realm:island_evolved' });
            }
          }
        }
      }).catch(() => {});
      res.status(201).json({ ok: true, moment });
    } catch (err) {
      const status = err instanceof CpDomainError ? err.statusCode : 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to create CP moment.' });
    }
  });

  app.delete('/api/cp/moments/:momentId', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const momentId = String(req.params.momentId || '').trim();
    try {
      const { deletedId, partnerUidInternal } = await deleteCpMoment({
        uid: req.authUser!.uid,
        momentId,
      });
      const hub = options.getRealtimeHub?.();
      hub?.sendToUser(partnerUidInternal, { type: 'cp:updated', action: 'moment_deleted' });
      res.json({ ok: true, deletedId });
    } catch (err) {
      const status = err instanceof CpDomainError ? err.statusCode : 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to delete CP moment.' });
    }
  });

  app.get('/api/discover/cp-moments', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const limit = Math.max(1, Math.min(80, Number(req.query?.limit || 40)));
    try {
      const { moments } = await getDiscoverCpMoments(req.authUser!.uid, limit);
      res.json({ ok: true, moments });
    } catch (err) {
      const status = err instanceof CpDomainError ? err.statusCode : 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to load Discover CP Moments.' });
    }
  });

  app.post('/api/cp/moments/:momentId/like', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const momentId = String(req.params.momentId || '').trim();
    try {
      const result = await toggleCpMomentLike(req.authUser!.uid, momentId);
      res.json({ ok: true, liked: result.liked, likes: result.likes });
    } catch (err) {
      const status = err instanceof CpDomainError ? err.statusCode : 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to update CP moment like.' });
    }
  });

  app.get('/api/cp/moments/:momentId/comments', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const momentId = String(req.params.momentId || '').trim();
    try {
      const commentsList = await getCpMomentComments(momentId);
      res.json({ ok: true, comments: commentsList });
    } catch (err) {
      const status = err instanceof CpDomainError ? err.statusCode : 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to load CP moment comments.' });
    }
  });

  app.post('/api/cp/moments/:momentId/comments', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      await assertUserNotBanned(req.authUser!.uid, ['chat', 'complete']);
    } catch (err) {
      res.status(403).json({ error: err instanceof Error ? err.message : 'Restricted from commenting.' });
      return;
    }
    const momentId = String(req.params.momentId || '').trim();
    const body = String(req.body?.body || '').trim();
    try {
      const comment = await addCpMomentComment(req.authUser!.uid, momentId, body);
      res.status(201).json({ ok: true, comment });
    } catch (err) {
      const status = err instanceof CpDomainError ? err.statusCode : 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to post CP moment comment.' });
    }
  });

  app.get('/api/cp/titles', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await getCpTitles(req.authUser!.uid);
      res.json({ ok: true, ...data });
    } catch (err) {
      const status = err instanceof CpDomainError ? err.statusCode : 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to load CP titles.' });
    }
  });

  app.post('/api/cp/titles/equip', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const titleKey = req.body?.titleKey ? String(req.body.titleKey).trim() : null;
    try {
      const result = await equipCpTitle({ uid: req.authUser!.uid, titleKey });
      const hub = options.getRealtimeHub?.();
      hub?.sendToUser(result.partnerUidInternal, { type: 'cp:updated', action: 'title_equipped' });
      res.json({ ok: true, equippedTitleKey: result.equippedTitleKey, titleName: result.titleName });
    } catch (err) {
      const status = err instanceof CpDomainError ? err.statusCode : 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to update CP title.' });
    }
  });

  app.get('/api/cp/history', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await getCpHistory(req.authUser!.uid);
      res.json({ ok: true, ...data });
    } catch (err) {
      const status = err instanceof CpDomainError ? err.statusCode : 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to load CP history.' });
    }
  });

  app.get('/api/cp/leaderboard', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const requestedDate = typeof req.query?.date === 'string' ? req.query.date.trim() : undefined;
    try {
      const data = await getCpLeaderboard(req.authUser!.uid, 10, requestedDate);
      res.json({ ok: true, ...data });
    } catch (err) {
      const status = err instanceof CpDomainError ? err.statusCode : 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to load CP leaderboard.' });
    }
  });

  app.post('/api/cp/anniversary/celebrate', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const milestoneKey =
      typeof req.body?.milestoneKey === 'string' && req.body.milestoneKey.trim()
        ? req.body.milestoneKey.trim()
        : undefined;
    try {
      const result = await celebrateCpAnniversaryAtomic({
        uid: req.authUser!.uid,
        milestoneKey,
      });
      const hub = options.getRealtimeHub?.();
      if (!result.alreadyCelebrated) {
        hub?.sendToUser(result.partnerUidInternal, { type: 'cp:updated', action: 'anniversary_celebrated' });
        void awardSoulRealmExpForCoupleActivity(
          req.authUser!.uid,
          'anniversary',
          String(result.milestone?.key || Date.now())
        ).then((srExp) => {
          if (srExp && srExp.applied) {
            for (const mUid of [srExp.userAUid, srExp.userBUid].filter(Boolean) as string[]) {
              hub?.sendToUser(mUid, {
                type: 'cp:realm:exp_updated',
                relationshipId: srExp.relationshipId,
                delta: srExp.delta,
                expAfter: srExp.expAfter,
                levelAfter: srExp.levelAfter,
                source: 'anniversary',
              });
              if (srExp.leveledUp) {
                const lvlData = {
                  type: 'cp:realm:level_up',
                  relationshipId: srExp.relationshipId,
                  prevLevel: srExp.prevLevel,
                  level: srExp.levelAfter,
                  stageName: srExp.stageName,
                  expAfter: srExp.expAfter,
                };
                hub?.sendToUser(mUid, lvlData);
                hub?.sendToUser(mUid, { ...lvlData, type: 'cp:realm:island_evolved' });
              }
            }
          }
        }).catch(() => {});
      }
      res.json({
        ok: true,
        milestone: result.milestone,
        alreadyCelebrated: result.alreadyCelebrated,
      });
    } catch (err) {
      const status = err instanceof CpDomainError ? err.statusCode : 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to celebrate anniversary.' });
    }
  });

  app.get('/api/cp/room', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const coupleRoom = await getCpVoiceRoomInfo(req.authUser!.uid);
      res.json({ ok: true, coupleRoom });
    } catch (err) {
      const status = err instanceof CpDomainError ? err.statusCode : 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to load CP room.' });
    }
  });

  // =========================================================================
  // CP FIND (SOUL-RESONANCE RADAR), INTERACTIVE PROPOSAL CARD & CP SOUL-REALM
  // =========================================================================

  app.get('/api/cp/radar', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const hub = options.getRealtimeHub?.();
      const data = await getSoulResonanceRadar(
        req.authUser!.uid,
        (u) => Boolean(hub?.isUserOnline(u))
      );
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load Soul-Resonance Radar.' });
    }
  });

  app.get('/api/cp/friend-preview/:targetId', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const hub = options.getRealtimeHub?.();
      const targetId = String(req.params.targetId || '').trim();
      const data = await getCpFriendPreview(
        req.authUser!.uid,
        targetId,
        (u) => Boolean(hub?.isUserOnline(u))
      );
      if (!data.ok) {
        res.status(data.status || 400).json({ error: data.error });
        return;
      }
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load friend preview.' });
    }
  });

  app.post('/api/cp/propose-v2', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const targetIdentifier = String(req.body?.targetUid || req.body?.targetPublicId || '').trim();
      const ringItemId = typeof req.body?.ringItemId === 'string' ? req.body.ringItemId.trim() : undefined;
      const ringNumber = req.body?.ringNumber !== undefined ? Number(req.body.ringNumber) : undefined;
      const note = typeof req.body?.note === 'string' ? req.body.note : '';
      const giftId = typeof req.body?.giftId === 'string' && req.body.giftId.trim() ? req.body.giftId.trim() : null;
      const idempotencyKey =
        typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey.trim() : undefined;

      if (!targetIdentifier) {
        res.status(400).json({ error: 'Target friend is required.' });
        return;
      }

      const result = await createCpProposalWithChatAtomic({
        fromUid: req.authUser!.uid,
        targetIdentifier,
        ringItemId,
        ringNumber,
        note,
        giftId,
        idempotencyKey,
      });

      const [fromUser, fromState, toState] = await Promise.all([
        getFullUserView(result.fromUid, { bypassCache: true }),
        getCpStateForUser(result.fromUid),
        getCpStateForUser(result.toUid),
      ]);

      const hub = options.getRealtimeHub?.();
      if (!result.idempotentReplay && result.dmMessage) {
        // Real-time interactive proposal card in both users' 1-to-1 chat
        hub?.sendToUser(result.fromUid, { type: 'dm:message', message: result.dmMessage });
        hub?.sendToUser(result.toUid, { type: 'dm:message', message: result.dmMessage });

        // Isolated CP realtime events
        hub?.sendToUser(result.toUid, {
          type: 'cp:proposal:received',
          proposalId: result.proposal.id,
          fromPublicId: result.fromPublicId,
          fromName: result.fromName,
          ringName: result.proposal.ringName,
          ringNumber: result.proposal.ringNumber,
          ringItemId: result.proposal.ringItemId,
          note: result.proposal.note ?? '',
          giftName: result.proposal.giftName ?? null,
          cpState: toState,
        });
        hub?.sendToUser(result.toUid, {
          type: 'cp:proposal',
          fromName: result.fromName,
          ringName: result.proposal.ringName,
          cpState: toState,
        });
        hub?.sendToUser(result.fromUid, {
          type: 'cp:updated',
          action: 'proposed',
          cpState: fromState,
          user: fromUser ? sanitizeUserForClient(fromUser) : null,
        });
        hub?.sendToUser(result.fromUid, { type: 'cp:radar:updated', reason: 'proposal_sent' });
        hub?.sendToUser(result.toUid, { type: 'cp:radar:updated', reason: 'proposal_received' });
      }

      res.json({
        ok: true,
        idempotentReplay: result.idempotentReplay,
        proposal: {
          id: result.proposal.id,
          status: result.proposal.status,
          ringItemId: result.proposal.ringItemId,
          ringNumber: result.proposal.ringNumber,
          ringName: result.proposal.ringName,
          note: result.proposal.note ?? '',
          giftId: result.proposal.giftId ?? null,
          giftName: result.proposal.giftName ?? null,
          toPublicId: result.toPublicId,
          toName: result.toName,
          createdAt: result.proposal.createdAt.toISOString(),
        },
        dmMessage: result.dmMessage,
        cpState: fromState,
        user: fromUser ? sanitizeUserForClient(fromUser) : null,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to send CP proposal.' });
    }
  });

  app.get('/api/cp/proposals/:proposalId/detail', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const proposalId = String(req.params.proposalId || '').trim();
      const isAdmin = ['admin', 'super_admin'].includes(req.authUser!.role);
      const data = await getCpProposalDetailForUser(proposalId, req.authUser!.uid, isAdmin);
      if (!data.ok) {
        res.status(data.status || 404).json({ error: data.error });
        return;
      }
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load CP proposal details.' });
    }
  });

  app.get('/api/cp/soul-realm', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const hub = options.getRealtimeHub?.();
      const data = await getCpSoulRealmState(
        req.authUser!.uid,
        (u) => Boolean(hub?.isUserOnline(u))
      );
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load CP Soul-Realm.' });
    }
  });

  app.post('/api/cp/soul-realm/checkin', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await performDailyCoupleCheckinAtomic(req.authUser!.uid);
      const hub = options.getRealtimeHub?.();
      const members = [result.userAUid, result.userBUid].filter(Boolean) as string[];
      for (const mUid of members) {
        hub?.sendToUser(mUid, {
          type: 'cp:realm:exp_updated',
          relationshipId: result.relationshipId,
          delta: result.delta,
          expAfter: result.expAfter,
          levelAfter: result.levelAfter,
          checkinStreak: result.checkinStreak,
          source: 'daily_checkin',
        });
        if (result.leveledUp) {
          const lvlData = {
            type: 'cp:realm:level_up',
            relationshipId: result.relationshipId,
            prevLevel: result.prevLevel,
            level: result.levelAfter,
            stageName: result.stageName,
            expAfter: result.expAfter,
          };
          hub?.sendToUser(mUid, lvlData);
          hub?.sendToUser(mUid, { ...lvlData, type: 'cp:realm:island_evolved' });
        }
      }
      const soulRealmData = await getCpSoulRealmState(req.authUser!.uid, (u) => Boolean(hub?.isUserOnline(u)));
      res.json({ ...soulRealmData, checkin: result });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Daily check-in failed.' });
    }
  });

  app.post('/api/cp/soul-realm/water-tree', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const rl = consumeRateLimit(`cp_sr_water:${req.authUser!.uid}`, 15, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Please wait a moment before watering the Love Tree again.' });
      return;
    }
    try {
      const result = await waterLoveTreeAtomic(req.authUser!.uid);
      const hub = options.getRealtimeHub?.();
      const members = [result.userAUid, result.userBUid].filter(Boolean) as string[];
      for (const mUid of members) {
        hub?.sendToUser(mUid, {
          type: 'cp:realm:activity_completed',
          relationshipId: result.relationshipId,
          activityType: 'water_tree',
          loveTreeLevel: result.loveTreeLevel,
          loveTreeWaterCount: result.loveTreeWaterCount,
          actorName: req.authUser!.name,
          expDelta: result.delta,
        });
        hub?.sendToUser(mUid, {
          type: 'cp:realm:exp_updated',
          relationshipId: result.relationshipId,
          delta: result.delta,
          expAfter: result.expAfter,
          levelAfter: result.levelAfter,
          source: 'water_tree',
        });
        if (result.leveledUp) {
          const lvlData = {
            type: 'cp:realm:level_up',
            relationshipId: result.relationshipId,
            prevLevel: result.prevLevel,
            level: result.levelAfter,
            stageName: result.stageName,
            expAfter: result.expAfter,
          };
          hub?.sendToUser(mUid, lvlData);
          hub?.sendToUser(mUid, { ...lvlData, type: 'cp:realm:island_evolved' });
        }
      }
      const soulRealmData = await getCpSoulRealmState(req.authUser!.uid, (u) => Boolean(hub?.isUserOnline(u)));
      res.json({ ...soulRealmData, waterTree: result });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to water Love Tree.' });
    }
  });

  app.post('/api/cp/soul-realm/feed-pet', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const rl = consumeRateLimit(`cp_sr_feed:${req.authUser!.uid}`, 20, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Please slow down before feeding your Pet again.' });
      return;
    }
    try {
      const result = await feedSoulRealmPetAtomic(req.authUser!.uid);
      const hub = options.getRealtimeHub?.();
      const members = [result.userAUid, result.userBUid].filter(Boolean) as string[];
      for (const mUid of members) {
        hub?.sendToUser(mUid, {
          type: 'cp:realm:pet_updated',
          relationshipId: result.relationshipId,
          activePetId: result.activePetId,
          petLevel: result.petLevel,
          petExp: result.petExp,
          petHappiness: result.petHappiness,
          feedsToday: result.feedsToday,
          actorName: req.authUser!.name,
        });
        hub?.sendToUser(mUid, {
          type: 'cp:realm:activity_completed',
          relationshipId: result.relationshipId,
          activityType: 'feed_pet',
          actorName: req.authUser!.name,
          expDelta: result.delta,
        });
        hub?.sendToUser(mUid, {
          type: 'cp:realm:exp_updated',
          relationshipId: result.relationshipId,
          delta: result.delta,
          expAfter: result.expAfter,
          levelAfter: result.levelAfter,
          source: 'feed_pet',
        });
        if (result.leveledUp) {
          const lvlData = {
            type: 'cp:realm:level_up',
            relationshipId: result.relationshipId,
            prevLevel: result.prevLevel,
            level: result.levelAfter,
            stageName: result.stageName,
            expAfter: result.expAfter,
          };
          hub?.sendToUser(mUid, lvlData);
          hub?.sendToUser(mUid, { ...lvlData, type: 'cp:realm:island_evolved' });
        }
      }
      if (result.coinCost > 0) {
        const refreshed = await getFullUserView(req.authUser!.uid, { bypassCache: true }).catch(() => null);
        if (refreshed) {
          hub?.sendToUser(req.authUser!.uid, {
            type: 'wallet:updated',
            coins: refreshed.coins,
            user: sanitizeUserForClient(refreshed),
          });
        }
      }
      const soulRealmData = await getCpSoulRealmState(req.authUser!.uid, (u) => Boolean(hub?.isUserOnline(u)));
      res.json({ ...soulRealmData, feedPet: result });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to feed Companion Pet.' });
    }
  });

  app.post('/api/cp/soul-realm/play-together', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const rl = consumeRateLimit(`cp_sr_play:${req.authUser!.uid}`, 20, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Please wait a moment before starting another couple activity.' });
      return;
    }
    const activityId = String(req.body?.activityId || '').trim();
    if (!activityId) {
      res.status(400).json({ error: 'activityId is required.' });
      return;
    }
    try {
      const result = await completePlayTogetherActivityAtomic(req.authUser!.uid, activityId);
      const hub = options.getRealtimeHub?.();
      const members = [result.userAUid, result.userBUid].filter(Boolean) as string[];
      for (const mUid of members) {
        hub?.sendToUser(mUid, {
          type: 'cp:realm:activity_completed',
          relationshipId: result.relationshipId,
          activityType: 'play_together',
          activityId: result.activityId,
          activityTitle: result.activityTitle,
          actorName: req.authUser!.name,
          expDelta: result.delta,
        });
        hub?.sendToUser(mUid, {
          type: 'cp:realm:exp_updated',
          relationshipId: result.relationshipId,
          delta: result.delta,
          expAfter: result.expAfter,
          levelAfter: result.levelAfter,
          source: 'play_together',
        });
        if (result.leveledUp) {
          const lvlData = {
            type: 'cp:realm:level_up',
            relationshipId: result.relationshipId,
            prevLevel: result.prevLevel,
            level: result.levelAfter,
            stageName: result.stageName,
            expAfter: result.expAfter,
          };
          hub?.sendToUser(mUid, lvlData);
          hub?.sendToUser(mUid, { ...lvlData, type: 'cp:realm:island_evolved' });
        }
      }
      const soulRealmData = await getCpSoulRealmState(req.authUser!.uid, (u) => Boolean(hub?.isUserOnline(u)));
      res.json({ ...soulRealmData, playTogether: result });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to complete couple activity.' });
    }
  });

  app.get('/api/cp/soul-realm/arena', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const arena = await getCpSoulRealmArenaState(req.authUser!.uid);
      res.json(arena);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load 2v2 CP Arena.' });
    }
  });

  app.post('/api/cp/soul-realm/claim-reward', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const rewardKey = String(req.body?.rewardKey || '').trim();
      if (!rewardKey) {
        res.status(400).json({ error: 'rewardKey is required.' });
        return;
      }
      const result = await claimSoulRealmRewardAtomic(req.authUser!.uid, rewardKey);
      const hub = options.getRealtimeHub?.();
      for (const mUid of [result.userAUid, result.userBUid]) {
        const rewardPayload = {
          relationshipId: result.relationshipId,
          rewardKey: result.rewardKey,
          level: result.level,
          rewardTitle: result.rewardTitle,
          rewardCharm: result.rewardCharm,
          rewardCoins: result.rewardCoins,
          claimedByPublicId: req.authUser!.publicId,
          claimedByName: req.authUser!.name,
        };
        hub?.sendToUser(mUid, { type: 'cp:realm:reward_unlocked', ...rewardPayload });
        hub?.sendToUser(mUid, { type: 'cp:realm:reward_claimed', ...rewardPayload });
        const refreshed = await getFullUserView(mUid, { bypassCache: true }).catch(() => null);
        if (refreshed) {
          hub?.sendToUser(mUid, {
            type: 'wallet:updated',
            coins: refreshed.coins,
            user: sanitizeUserForClient(refreshed),
          });
          hub?.sendToUser(mUid, { type: 'user:refresh', user: sanitizeUserForClient(refreshed) });
        }
      }
      const soulRealmData = await getCpSoulRealmState(req.authUser!.uid, (u) => Boolean(hub?.isUserOnline(u)));
      res.json({ ...soulRealmData, claim: result });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to claim Soul-Realm reward.' });
    }
  });

  app.post('/api/cp/soul-realm/customize', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const patch: { islandTheme?: string; equippedPetId?: string | null; equippedDecorIds?: string[] } = {};
      if (typeof req.body?.islandTheme === 'string') patch.islandTheme = req.body.islandTheme.trim();
      if (req.body?.equippedPetId === null || typeof req.body?.equippedPetId === 'string') {
        patch.equippedPetId = req.body.equippedPetId;
      }
      if (Array.isArray(req.body?.equippedDecorIds)) {
        patch.equippedDecorIds = req.body.equippedDecorIds.map((v: unknown) => String(v));
      }
      const result = await updateSoulRealmCustomizationAtomic(req.authUser!.uid, patch);
      const hub = options.getRealtimeHub?.();
      for (const mUid of [result.userAUid, result.userBUid]) {
        hub?.sendToUser(mUid, {
          type: 'cp:partner:updated',
          relationshipId: result.relationshipId,
          action: 'island_customized',
          islandTheme: result.islandTheme,
          equippedPetId: result.equippedPetId,
          equippedDecorIds: result.equippedDecorIds,
        });
      }
      const soulRealmData = await getCpSoulRealmState(req.authUser!.uid, (u) => Boolean(hub?.isUserOnline(u)));
      res.json(soulRealmData);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to customize 3D Island.' });
    }
  });

  // =========================================================================
  // ADMIN CP MANAGEMENT APIS (RBAC: admin / super_admin + Audit Logs)
  // =========================================================================

  app.get('/api/admin/cp/overview', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    if (!['admin', 'super_admin'].includes(req.authUser!.role)) {
      res.status(403).json({ error: 'Authorized administrator access required.' });
      return;
    }
    try {
      const overview = await getAdminCpOverview();
      res.json(overview);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load Admin CP overview.' });
    }
  });

  app.put('/api/admin/cp/find-config', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    if (!['admin', 'super_admin'].includes(req.authUser!.role)) {
      res.status(403).json({ error: 'Authorized administrator access required.' });
      return;
    }
    try {
      const result = await updateAdminCpFindConfig(req.authUser!.uid, req.authUser!.role, {
        enabled: typeof req.body?.enabled === 'boolean' ? req.body.enabled : undefined,
        minGuardCharm: req.body?.minGuardCharm !== undefined ? Number(req.body.minGuardCharm) : undefined,
        proposalExpiryHours:
          req.body?.proposalExpiryHours !== undefined ? Number(req.body.proposalExpiryHours) : undefined,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update CP Find config.' });
    }
  });

  app.patch('/api/admin/cp/rings/:ringId', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    if (!['admin', 'super_admin'].includes(req.authUser!.role)) {
      res.status(403).json({ error: 'Authorized administrator access required.' });
      return;
    }
    try {
      const ringId = String(req.params.ringId || '').trim();
      const result = await updateAdminCpRingPackage(req.authUser!.uid, req.authUser!.role, ringId, {
        name: typeof req.body?.name === 'string' ? req.body.name : undefined,
        description: typeof req.body?.description === 'string' ? req.body.description : undefined,
        priceCoins: req.body?.priceCoins !== undefined ? Number(req.body.priceCoins) : undefined,
        active: typeof req.body?.active === 'boolean' ? req.body.active : undefined,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update ring package.' });
    }
  });

  app.get('/api/admin/cp/proposals', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    if (!['admin', 'super_admin'].includes(req.authUser!.role)) {
      res.status(403).json({ error: 'Authorized administrator access required.' });
      return;
    }
    try {
      const statusFilter = typeof req.query?.status === 'string' ? req.query.status : 'all';
      const limit = Number(req.query?.limit || 80);
      const proposals = await listAdminCpProposals(statusFilter, limit);
      res.json({ ok: true, proposals });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load CP proposals.' });
    }
  });

  app.get('/api/admin/cp/relationships', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    if (!['admin', 'super_admin'].includes(req.authUser!.role)) {
      res.status(403).json({ error: 'Authorized administrator access required.' });
      return;
    }
    try {
      const statusFilter = typeof req.query?.status === 'string' ? req.query.status : 'all';
      const limit = Number(req.query?.limit || 80);
      const relationships = await listAdminCpRelationships(statusFilter, limit);
      res.json({ ok: true, relationships });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load CP relationships.' });
    }
  });

  app.post('/api/admin/cp/relationships/:relationshipId/intervene', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    if (!['admin', 'super_admin'].includes(req.authUser!.role)) {
      res.status(403).json({ error: 'Authorized administrator access required.' });
      return;
    }
    try {
      const relationshipId = String(req.params.relationshipId || '').trim();
      const action = req.body?.action === 'end_relationship' ? 'end_relationship' : 'adjust_exp';
      const result = await adminInterveneCpRelationship(req.authUser!.uid, req.authUser!.role, relationshipId, {
        action,
        expDelta: req.body?.expDelta !== undefined ? Number(req.body.expDelta) : undefined,
        reason: typeof req.body?.reason === 'string' ? req.body.reason : undefined,
      });
      const hub = options.getRealtimeHub?.();
      for (const mUid of [result.userAUid, result.userBUid]) {
        const [cpSt, uView] = await Promise.all([
          getCpStateForUser(mUid).catch(() => null),
          getFullUserView(mUid, { bypassCache: true }).catch(() => null),
        ]);
        if (cpSt) {
          hub?.sendToUser(mUid, {
            type: 'cp:updated',
            action: action === 'end_relationship' ? 'broken' : 'admin_adjusted',
            cpState: cpSt,
            user: uView ? sanitizeUserForClient(uView) : null,
          });
        }
        hub?.sendToUser(mUid, { type: 'cp:partner:updated', relationshipId, action });
        if (action === 'adjust_exp' && 'result' in result && result.result) {
          const r = result.result;
          hub?.sendToUser(mUid, {
            type: 'cp:realm:exp_updated',
            relationshipId,
            delta: r.delta,
            expAfter: r.expAfter,
            levelAfter: r.levelAfter,
            source: 'admin_adjust',
          });
          if (r.leveledUp) {
            const lvlData = {
              type: 'cp:realm:level_up',
              relationshipId,
              prevLevel: r.prevLevel,
              level: r.levelAfter,
              stageName: r.stageName,
              expAfter: r.expAfter,
            };
            hub?.sendToUser(mUid, lvlData);
            hub?.sendToUser(mUid, { ...lvlData, type: 'cp:realm:island_evolved' });
          }
        }
      }
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Intervention failed.' });
    }
  });

  app.put('/api/admin/cp/soul-realm-config', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    if (!['admin', 'super_admin'].includes(req.authUser!.role)) {
      res.status(403).json({ error: 'Authorized administrator access required.' });
      return;
    }
    try {
      const b = req.body ?? {};
      const result = await updateAdminSoulRealmConfig(req.authUser!.uid, req.authUser!.role, {
        dailyCheckinExp: b.dailyCheckinExp !== undefined ? Number(b.dailyCheckinExp) : undefined,
        giftCoinsPerExp: b.giftCoinsPerExp !== undefined ? Number(b.giftCoinsPerExp) : undefined,
        giftExpEnabled: typeof b.giftExpEnabled === 'boolean' ? b.giftExpEnabled : undefined,
        momentPostExp: b.momentPostExp !== undefined ? Number(b.momentPostExp) : undefined,
        waterTreeEnabled: typeof b.waterTreeEnabled === 'boolean' ? b.waterTreeEnabled : undefined,
        waterTreeMinLevel: b.waterTreeMinLevel !== undefined ? Number(b.waterTreeMinLevel) : undefined,
        waterTreeExp: b.waterTreeExp !== undefined ? Number(b.waterTreeExp) : undefined,
        waterTreeCooldownHours:
          b.waterTreeCooldownHours !== undefined ? Number(b.waterTreeCooldownHours) : undefined,
        petFeedEnabled: typeof b.petFeedEnabled === 'boolean' ? b.petFeedEnabled : undefined,
        petFeedMinLevel: b.petFeedMinLevel !== undefined ? Number(b.petFeedMinLevel) : undefined,
        petFeedExp: b.petFeedExp !== undefined ? Number(b.petFeedExp) : undefined,
        petFeedCostCoins: b.petFeedCostCoins !== undefined ? Number(b.petFeedCostCoins) : undefined,
        petFeedDailyLimit: b.petFeedDailyLimit !== undefined ? Number(b.petFeedDailyLimit) : undefined,
        playTogetherActivities: Array.isArray(b.playTogetherActivities) ? b.playTogetherActivities : undefined,
        levels: Array.isArray(b.levels) ? b.levels : undefined,
        unlockables: Array.isArray(b.unlockables) ? b.unlockables : undefined,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update Soul-Realm config.' });
    }
  });

  app.get('/api/admin/cp/soul-realm-audit', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    if (!['admin', 'super_admin'].includes(req.authUser!.role)) {
      res.status(403).json({ error: 'Authorized administrator access required.' });
      return;
    }
    try {
      const limit = Number(req.query?.limit || 60);
      const data = await listAdminSoulRealmClaimsAndActivities(limit);
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load Soul-Realm audit data.' });
    }
  });

  app.get('/api/admin/cp/audit-logs', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    if (!['admin', 'super_admin'].includes(req.authUser!.role)) {
      res.status(403).json({ error: 'Authorized administrator access required.' });
      return;
    }
    try {
      const limit = Number(req.query?.limit || 60);
      const logs = await listAdminCpAuditLogs(limit);
      res.json({ ok: true, logs });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load CP audit logs.' });
    }
  });

  // =========================================================================
  // RELATIONSHIP TAGS (Bro, Bestie, Sister, Soulmate, Lover, Confident · Lv.1-10)
  // =========================================================================
  app.get('/api/tags', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const tags = await getUserRelationshipTags(req.authUser!.uid, { activeOnly: false });
    res.json({ ok: true, tags });
  });

  app.post('/api/tags/propose', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const toUid = String(req.body?.toUid || req.body?.targetId || '').trim();
    const tagType = String(req.body?.tagType || '').trim();
    const tokenItemId = String(req.body?.tokenItemId || '').trim();
    if (!toUid || !tagType) {
      res.status(400).json({ error: 'Target Player ID and tagType are required.' });
      return;
    }
    if (!tokenItemId) {
      res.status(400).json({ error: 'A purchased Tag Token is required to acquire a relationship tag.' });
      return;
    }
    try {
      const result = await sendTagTokenRequestAtomic({
        fromUid: req.authUser!.uid,
        toIdentifier: toUid,
        tagType,
        tokenItemId,
      });
      const [senderTags, targetTags] = await Promise.all([
        getUserRelationshipTags(req.authUser!.uid, { activeOnly: false }),
        getUserRelationshipTags(result.targetInternalUid, { activeOnly: false }),
      ]);
      const hub = options.getRealtimeHub?.();
      hub?.sendToUser(result.targetInternalUid, {
        type: 'tag:updated',
        tags: targetTags,
        fromName: req.authUser!.name,
      });
      hub?.sendToUser(req.authUser!.uid, { type: 'tag:updated', tags: senderTags });
      res.json({ ok: true, tags: senderTags, tag: result.saved });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to invite relationship tag.' });
    }
  });

  app.post('/api/tags/propose-token', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const toUid = String(req.body?.toUid || req.body?.targetId || '').trim();
    const tagType = String(req.body?.tagType || '').trim();
    const tokenItemId = String(req.body?.tokenItemId || '').trim();
    if (!toUid || !tagType || !tokenItemId) {
      res.status(400).json({ error: 'Target Player ID, tagType, and tokenItemId are required.' });
      return;
    }
    try {
      const result = await sendTagTokenRequestAtomic({
        fromUid: req.authUser!.uid,
        toIdentifier: toUid,
        tagType,
        tokenItemId,
      });
      const [senderTags, targetTags] = await Promise.all([
        getUserRelationshipTags(req.authUser!.uid, { activeOnly: false }),
        getUserRelationshipTags(result.targetInternalUid, { activeOnly: false }),
      ]);
      const hub = options.getRealtimeHub?.();
      hub?.sendToUser(result.targetInternalUid, {
        type: 'tag:updated',
        tags: targetTags,
        fromName: req.authUser!.name,
      });
      hub?.sendToUser(req.authUser!.uid, { type: 'tag:updated', tags: senderTags });
      res.json({ ok: true, tags: senderTags, tag: result.saved });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to send Tag Token request.' });
    }
  });

  app.post('/api/tags/:tagId/respond', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const tagId = String(req.params.tagId || '').trim();
    const accept = Boolean(req.body?.accept);
    try {
      const updated = await respondRelationshipTag({
        actorUid: req.authUser!.uid,
        tagId,
        accept,
      });
      const otherUid = updated.userAUid === req.authUser!.uid ? updated.userBUid : updated.userAUid;
      const [actorTags, otherTags, actorFull, otherFull, otherInvRows] = await Promise.all([
        getUserRelationshipTags(req.authUser!.uid, { activeOnly: false }),
        getUserRelationshipTags(otherUid, { activeOnly: false }),
        getFullUserView(req.authUser!.uid, { bypassCache: true }),
        getFullUserView(otherUid, { bypassCache: true }),
        db.select().from(userInventory).where(eq(userInventory.userUid, otherUid)),
      ]);
      const hub = options.getRealtimeHub?.();
      hub?.sendToUser(otherUid, {
        type: 'tag:updated',
        tags: otherTags,
        user: otherFull ? sanitizeUserForClient(otherFull) : null,
        inventory: otherInvRows.map((inv) => ({ ...inv, userUid: otherFull?.publicId || otherUid })),
      });
      hub?.sendToUser(req.authUser!.uid, {
        type: 'tag:updated',
        tags: actorTags,
        user: actorFull ? sanitizeUserForClient(actorFull) : null,
      });
      await hub?.refreshParticipantSocialState([req.authUser!.uid, otherUid]);
      res.json({ ok: true, tags: actorTags, user: actorFull ? sanitizeUserForClient(actorFull) : null });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to respond to tag invitation.' });
    }
  });

  app.post('/api/tags/:tagId/end', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const tagId = String(req.params.tagId || '').trim();
    try {
      const updated = await endRelationshipTag({ actorUid: req.authUser!.uid, tagId });
      const otherUid = updated.userAUid === req.authUser!.uid ? updated.userBUid : updated.userAUid;
      const [actorTags, otherTags, actorFull] = await Promise.all([
        getUserRelationshipTags(req.authUser!.uid, { activeOnly: false }),
        getUserRelationshipTags(otherUid, { activeOnly: false }),
        getFullUserView(req.authUser!.uid, { bypassCache: true }),
      ]);
      const hub = options.getRealtimeHub?.();
      hub?.sendToUser(otherUid, { type: 'tag:updated', tags: otherTags });
      await hub?.refreshParticipantSocialState([req.authUser!.uid, otherUid]);
      res.json({ ok: true, tags: actorTags, user: actorFull ? sanitizeUserForClient(actorFull) : null });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to remove relationship tag.' });
    }
  });

  // =========================================================================
  // PERSONAL NICKNAMES (Private per-viewer aliases)
  // =========================================================================
  app.get('/api/nicknames', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const nicknamesByUid = await getUserNicknamesMap(req.authUser!.uid);
    res.json({ ok: true, nicknamesByUid });
  });

  app.put('/api/nicknames/:targetUid', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const targetUid = String(req.params.targetUid || '').trim();
    const nickname = typeof req.body?.nickname === 'string' ? req.body.nickname : '';
    try {
      const result = await setUserNickname({
        ownerUid: req.authUser!.uid,
        targetIdentifier: targetUid,
        nickname,
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update nickname.' });
    }
  });

  // =========================================================================
  // MUSIC LIBRARY (Admin-managed catalog playable across Voice Rooms)
  // =========================================================================
  app.get('/api/music', requireVerifiedSession, async (_req: AuthenticatedRequest, res) => {
    const tracks = await listEnabledPublicMusicTracks();
    res.json({ ok: true, tracks });
  });

  app.get('/api/music/shared', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const rawTab = String(req.query.tab || 'shared').toLowerCase();
      const tab = rawTab === 'favorite' ? 'favorite' : rawTab === 'recent' ? 'recent' : 'shared';
      const tracks = await listSharedUserMusicTracks({
        viewerUid: req.authUser!.uid,
        query: q,
        tab,
      });
      res.json({ ok: true, tab, tracks });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load shared music.' });
    }
  });

  app.post('/api/music/:trackId/favorite', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await toggleUserMusicFavorite(req.authUser!.uid, String(req.params.trackId || ''));
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to toggle favorite.' });
    }
  });

  app.post('/api/music/:trackId/recent', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      await recordUserMusicRecent(req.authUser!.uid, String(req.params.trackId || ''));
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to record recent track.' });
    }
  });

  app.post('/api/music', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    if (!isAppAdminRole(req.authUser!.role)) {
      res.status(403).json({ error: 'Music uploading is restricted to authorized administrators via Admin Panel.' });
      return;
    }
    try {
      const track = await createUserMusicTrack({
        ownerUid: req.authUser!.uid,
        title: String(req.body?.title || ''),
        artist: typeof req.body?.artist === 'string' ? req.body.artist : null,
        audioUrl: String(req.body?.audioUrl || ''),
        durationSec: typeof req.body?.durationSec === 'number' ? req.body.durationSec : null,
        fileSizeBytes: typeof req.body?.fileSizeBytes === 'number' ? req.body.fileSizeBytes : null,
        mimeType: typeof req.body?.mimeType === 'string' ? req.body.mimeType : null,
        permissionConfirmed: Boolean(req.body?.permissionConfirmed),
      });
      const tracks = await listEnabledPublicMusicTracks();
      res.json({ ok: true, track, tracks });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save music track.' });
    }
  });

  app.delete('/api/music/:trackId', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    if (!isAppAdminRole(req.authUser!.role)) {
      res.status(403).json({ error: 'Music deletion is restricted to authorized administrators via Admin Panel.' });
      return;
    }
    try {
      await deleteUserMusicTrack({
        trackId: String(req.params.trackId || ''),
        actorUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
      });
      const tracks = await listEnabledPublicMusicTracks();
      res.json({ ok: true, tracks });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete music track.' });
    }
  });

  // =========================================================================
  // AUTHORIZED GUARD RELATIONSHIP STATUS & REMOVAL
  // =========================================================================
  app.get('/api/guards/pair/:peerUid', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const peerUid = String(req.params.peerUid || '').trim();
    const status = await getGuardPairStatus({
      actorUid: req.authUser!.uid,
      peerIdentifier: peerUid,
    });
    res.json({ ok: true, ...status });
  });

  app.delete('/api/guards/:guardUid', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const guardUid = String(req.params.guardUid || '').trim();
    const ownerUid =
      typeof req.query.ownerUid === 'string' && req.query.ownerUid.trim()
        ? req.query.ownerUid.trim()
        : typeof req.body?.ownerUid === 'string' && req.body.ownerUid.trim()
          ? req.body.ownerUid.trim()
          : undefined;
    try {
      const removed = await removeGuardRelationshipAtomic({
        actorUid: req.authUser!.uid,
        actorRole: req.authUser!.role,
        guardIdentifier: guardUid,
        ownerIdentifier: ownerUid,
      });
      const [ownerRanking, hub] = await Promise.all([
        getUserGuardRanking(removed.ownerInternalUid, 50),
        Promise.resolve(options.getRealtimeHub?.()),
      ]);
      hub?.sendToUser(removed.ownerInternalUid, {
        type: 'guard:updated',
        ownerUid: removed.ownerPublicId,
        guardUid: removed.guardPublicId,
        guards: ownerRanking.guards,
        totalGuardCoins: ownerRanking.totalGuardCoins,
      });
      hub?.sendToUser(removed.guardInternalUid, {
        type: 'guard:updated',
        ownerUid: removed.ownerPublicId,
        guardUid: removed.guardPublicId,
      });
      res.json({
        ok: true,
        removed: { ownerUid: removed.ownerPublicId, guardUid: removed.guardPublicId },
        ...ownerRanking,
      });
    } catch (err) {
      res.status(403).json({
        error: err instanceof Error ? err.message : 'Failed to remove Guard relationship.',
      });
    }
  });

  app.get('/api/friends', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const uid = req.authUser!.uid;
    const q = String(req.query.q || '');
    const hub = options.getRealtimeHub?.();
    const serialized = await listSerializedFriendRelations(uid, req.authUser!.publicId, hub, q);
    res.json({ ok: true, relations: serialized });
  });

  app.post('/api/friends/request', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const targetIdentifier = String(req.body?.targetUidOrPublicId || '').trim();
    const target = await resolveUserByUidOrPublicId(targetIdentifier);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (target.uid === req.authUser!.uid) {
      res.status(400).json({ error: 'Cannot add yourself as a friend.' });
      return;
    }
    if (await isBlockedBetween(req.authUser!.uid, target.uid)) {
      res.status(403).json({ error: 'Action blocked.' });
      return;
    }

    const existingRows = await db
      .select()
      .from(friends)
      .where(
        or(
          and(eq(friends.requesterUid, req.authUser!.uid), eq(friends.addresseeUid, target.uid)),
          and(eq(friends.requesterUid, target.uid), eq(friends.addresseeUid, req.authUser!.uid))
        )
      );

    const alreadyAccepted = existingRows.find((r) => r.status === 'accepted');
    if (alreadyAccepted) {
      res.status(409).json({ error: 'You are already friends.' });
      return;
    }
    const existingOutgoing = existingRows.find(
      (r) => r.requesterUid === req.authUser!.uid && r.status === 'pending'
    );
    if (existingOutgoing) {
      res.json({
        ok: true,
        alreadyPending: true,
        relation: {
          ...existingOutgoing,
          requesterUid: req.authUser!.publicId,
          addresseeUid: target.publicId,
        },
      });
      return;
    }

    const existingIncoming = existingRows.find(
      (r) => r.requesterUid === target.uid && r.addresseeUid === req.authUser!.uid && r.status === 'pending'
    );
    const hub = options.getRealtimeHub?.();
    if (existingIncoming) {
      const [acceptedRel] = await db
        .update(friends)
        .set({ status: 'accepted', updatedAt: new Date() })
        .where(eq(friends.id, existingIncoming.id))
        .returning();
      const autoMsg = await ensureAutoFriendshipMessage({
        requesterUid: target.uid,
        accepterUid: req.authUser!.uid,
      }).catch(() => null);
      if (autoMsg?.created && autoMsg.messageId) {
        const autoPayload = {
          id: autoMsg.messageId,
          scope: 'dm',
          threadId: autoMsg.threadId,
          senderUid: target.publicId,
          recipientUid: req.authUser!.publicId,
          body: 'Hi, we are friends now.',
          kind: 'auto_friendship',
          isAutoFriendshipMessage: true,
          createdAt: new Date().toISOString(),
          readAt: null,
          status: 'delivered',
        };
        hub?.sendToUser(target.uid, { type: 'dm:message', message: autoPayload });
        hub?.sendToUser(req.authUser!.uid, { type: 'dm:message', message: autoPayload });
      }
      hub?.sendToUser(target.uid, {
        type: 'friend:accepted',
        byName: req.authUser!.name,
        byPublicId: req.authUser!.publicId,
      });
      hub?.sendToUser(target.uid, { type: 'friend:updated', peerPublicId: req.authUser!.publicId });
      hub?.sendToUser(req.authUser!.uid, { type: 'friend:updated', peerPublicId: target.publicId });
      res.json({
        ok: true,
        autoAccepted: true,
        relation: {
          ...acceptedRel,
          requesterUid: target.publicId,
          addresseeUid: req.authUser!.publicId,
        },
      });
      return;
    }

    const [saved] = await db
      .insert(friends)
      .values({ requesterUid: req.authUser!.uid, addresseeUid: target.uid, status: 'pending' })
      .onConflictDoUpdate({
        target: [friends.requesterUid, friends.addresseeUid],
        set: { status: 'pending', updatedAt: new Date() },
      })
      .returning();

    await recordTaskActionProgress(req.authUser!.uid, 'add_friend', 1).catch(() => {});
    await db.insert(notifications).values({
      userUid: target.uid,
      type: 'friend',
      title: 'New Friend Request',
      body: `${req.authUser!.name} (${req.authUser!.publicId}) sent you a friend request.`,
    });
    hub?.sendToUser(target.uid, { type: 'friend:request', from: req.authUser!.name, fromPublicId: req.authUser!.publicId });
    hub?.sendToUser(target.uid, { type: 'friend:updated', peerPublicId: req.authUser!.publicId });
    hub?.sendToUser(req.authUser!.uid, { type: 'friend:updated', peerPublicId: target.publicId });
    res.json({
      ok: true,
      relation: { ...saved, requesterUid: req.authUser!.publicId, addresseeUid: target.publicId },
    });
  });

  app.post('/api/friends/respond', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const relationId = Number(req.body?.relationId);
    const accept = Boolean(req.body?.accept);
    const [rel] = await db.select().from(friends).where(eq(friends.id, relationId));
    if (!rel || rel.addresseeUid !== req.authUser!.uid) {
      res.status(404).json({ error: 'Friend request not found.' });
      return;
    }
    const [updated] = await db
      .update(friends)
      .set({ status: accept ? 'accepted' : 'rejected', updatedAt: new Date() })
      .where(eq(friends.id, relationId))
      .returning();
    const uidMap = await mapUidsToPublicIds([updated.requesterUid, updated.addresseeUid]);
    const hub = options.getRealtimeHub?.();
    if (accept) {
      const autoMsg = await ensureAutoFriendshipMessage({
        requesterUid: updated.requesterUid,
        accepterUid: updated.addresseeUid,
      }).catch(() => null);
      if (autoMsg?.created && autoMsg.messageId) {
        const autoPayload = {
          id: autoMsg.messageId,
          scope: 'dm',
          threadId: autoMsg.threadId,
          senderUid: uidMap[updated.requesterUid] || updated.requesterUid,
          recipientUid: uidMap[updated.addresseeUid] || updated.addresseeUid,
          body: 'Hi, we are friends now.',
          kind: 'auto_friendship',
          isAutoFriendshipMessage: true,
          createdAt: new Date().toISOString(),
          readAt: null,
          status: 'delivered',
        };
        hub?.sendToUser(updated.requesterUid, { type: 'dm:message', message: autoPayload });
        hub?.sendToUser(updated.addresseeUid, { type: 'dm:message', message: autoPayload });
      }
      hub?.sendToUser(updated.requesterUid, {
        type: 'friend:accepted',
        byName: req.authUser!.name,
        byPublicId: req.authUser!.publicId,
      });
    }
    hub?.sendToUser(updated.requesterUid, { type: 'friend:updated', peerPublicId: uidMap[updated.addresseeUid] });
    hub?.sendToUser(updated.addresseeUid, { type: 'friend:updated', peerPublicId: uidMap[updated.requesterUid] });
    res.json({
      ok: true,
      relation: {
        ...updated,
        requesterUid: uidMap[updated.requesterUid] || updated.requesterUid,
        addresseeUid: uidMap[updated.addresseeUid] || updated.addresseeUid,
      },
    });
  });

  app.post('/api/friends/cancel', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const identifier = req.body?.relationId ?? req.body?.targetUidOrPublicId ?? req.body?.targetUid;
    if (!identifier) {
      res.status(400).json({ error: 'Specify relationId or targetUidOrPublicId.' });
      return;
    }
    try {
      const result = await cancelFriendRequest(req.authUser!.uid, identifier);
      const hub = options.getRealtimeHub?.();
      hub?.sendToUser(req.authUser!.uid, { type: 'friend:updated' });
      if (result.addresseeUid) {
        hub?.sendToUser(result.addresseeUid, { type: 'friend:updated' });
      }
      res.json({ ok: true, cancelledId: result.cancelledId });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Unable to cancel friend request.' });
    }
  });

  app.delete('/api/friends/:targetId', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const targetId = String(req.params.targetId || '').trim();
    if (!targetId) {
      res.status(400).json({ error: 'Missing targetId.' });
      return;
    }
    if (isOgBabaIdentifier(targetId)) {
      res.status(403).json({ error: 'OG BABA is a permanently pinned official broadcast account and cannot be removed.' });
      return;
    }
    try {
      const result = await unfriendUser(req.authUser!.uid, targetId);
      const hub = options.getRealtimeHub?.();
      hub?.sendToUser(req.authUser!.uid, { type: 'friend:updated' });
      if (result.unfriendedUid) {
        hub?.sendToUser(result.unfriendedUid, { type: 'friend:updated' });
      }
      res.json({ ok: true, unfriendedPublicId: result.unfriendedPublicId });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to unfriend user.' });
    }
  });

  app.get('/api/friends/blocked', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const blockedUsers = await listBlockedUsers(req.authUser!.uid);
    res.json({ ok: true, blockedUsers });
  });

  app.post('/api/friends/block', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const rawTarget = String(req.body?.targetUidOrPublicId || req.body?.targetUid || '').trim();
    if (isOgBabaIdentifier(rawTarget)) {
      res.status(403).json({ error: 'OG BABA is an official broadcast account and cannot be blocked or unpinned.' });
      return;
    }
    const resolvedTarget = await resolveUserByUidOrPublicId(rawTarget);
    const targetInternalUid = resolvedTarget?.uid || rawTarget;
    if (!targetInternalUid || targetInternalUid === req.authUser!.uid) {
      res.status(400).json({ error: 'Invalid target user.' });
      return;
    }
    if (targetInternalUid === OG_BABA_UID || resolvedTarget?.role === 'super_admin') {
      res.status(403).json({ error: 'The OG VELOCITY Official account cannot be blocked or removed.' });
      return;
    }
    const [saved] = await db
      .insert(friends)
      .values({ requesterUid: req.authUser!.uid, addresseeUid: targetInternalUid, status: 'blocked' })
      .onConflictDoUpdate({
        target: [friends.requesterUid, friends.addresseeUid],
        set: { status: 'blocked', updatedAt: new Date() },
      })
      .returning();
    const hub = options.getRealtimeHub?.();
    const blockedUsers = await listBlockedUsers(req.authUser!.uid);
    hub?.sendToUser(req.authUser!.uid, {
      type: 'social:blocked-updated',
      blockedUsers,
      targetUid: resolvedTarget?.publicId || rawTarget,
      blocked: true,
    });
    hub?.sendToUser(targetInternalUid, {
      type: 'social:blocked-updated',
      byPublicId: req.authUser!.publicId,
      blocked: true,
    });
    res.json({
      ok: true,
      blockedUsers,
      relation: {
        ...saved,
        requesterUid: req.authUser!.publicId,
        addresseeUid: resolvedTarget?.publicId || rawTarget,
      },
    });
  });

  app.post('/api/friends/unblock', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const rawTarget = String(req.body?.targetUidOrPublicId || req.body?.targetUid || '').trim();
    if (!rawTarget) {
      res.status(400).json({ error: 'Missing target user ID.' });
      return;
    }
    try {
      const resolvedTarget = await resolveUserByUidOrPublicId(rawTarget);
      const result = await unblockUser(req.authUser!.uid, rawTarget);
      const blockedUsers = await listBlockedUsers(req.authUser!.uid);
      const hub = options.getRealtimeHub?.();
      hub?.sendToUser(req.authUser!.uid, {
        type: 'social:blocked-updated',
        blockedUsers,
        targetUid: resolvedTarget?.publicId || rawTarget,
        blocked: false,
      });
      if (resolvedTarget?.uid) {
        hub?.sendToUser(resolvedTarget.uid, {
          type: 'social:blocked-updated',
          byPublicId: req.authUser!.publicId,
          blocked: false,
        });
      }
      res.json({ ok: true, blockedUsers, ...result });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to unblock user.' });
    }
  });

  app.get('/api/rooms/:roomId/gift-counts', requireVerifiedSession, async (req, res) => {
    const roomId = String(req.params.roomId || '').trim();
    if (!roomId) {
      res.status(400).json({ error: 'Missing roomId.' });
      return;
    }
    const giftCountsByGiftId = await getRoomGiftPurchaseCounts(roomId);
    res.json({ ok: true, roomId, giftCountsByGiftId });
  });

  app.get('/api/messages/threads', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const threads = await listDmThreadsForUser(req.authUser!.uid);
    res.json({ ok: true, threads });
  });

  // =========================================================================
  // DISCOVER OFFICIAL ANNOUNCEMENTS (Linked to OG BABA Broadcast System)
  // =========================================================================
  app.get('/api/announcements', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const limit = Math.min(80, Math.max(10, Math.floor(Number(req.query.limit || 40))));
      await ensureOgBabaSystemAccount();
      const [ogResult, ogProfile] = await Promise.all([
        listOgBabaBroadcastMessages(req.authUser!.uid, req.authUser!.publicId, limit, null),
        getOgBabaProfile(),
      ]);
      const seen = new Set<string>();
      const announcements = [...ogResult.messages]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .filter((m) => {
          const key = String(m.id || `${m.createdAt}:${m.body}`);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .map((m) => ({
          id: m.id,
          title: (m as { title?: string }).title || 'Official Announcement',
          body: m.body,
          senderName: OG_BABA_DISPLAY_NAME,
          senderPublicId: OG_BABA_PUBLIC_ID,
          senderPhotoUrl: ogProfile.photoUrl || '/assets/cutouts/og_coin.png',
          createdAt: m.createdAt,
          type: (m as { type?: string }).type || 'announcement',
        }));
      res.json({
        ok: true,
        canPublish: isAppAdminRole(req.authUser!.role),
        ogBabaPhotoUrl: ogProfile.photoUrl || '/assets/cutouts/og_coin.png',
        announcements,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load announcements.' });
    }
  });

  app.post('/api/announcements', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      if (!isAppAdminRole(req.authUser!.role)) {
        res.status(403).json({
          error: 'Only Official Accounts and Super Admins can publish announcements.',
        });
        return;
      }
      await ensureOgBabaSystemAccount();
      const rawTitle = String(req.body?.title || 'Official Announcement').trim().slice(0, 120);
      const rawBody = String(req.body?.body || '').trim().slice(0, 1500);
      if (!rawBody) {
        res.status(400).json({ error: 'Announcement message is required.' });
        return;
      }
      const clientRequestId =
        typeof req.body?.clientRequestId === 'string' ? req.body.clientRequestId : null;
      const published = await publishOfficialOgBabaBroadcast({
        actorUid: req.authUser!.uid,
        actorPublicId: req.authUser!.publicId,
        actorRole: req.authUser!.role,
        title: rawTitle || 'Official Announcement',
        body: rawBody,
        notifType: 'announcement',
        clientRequestId,
      });
      await markOgBabaRead(req.authUser!.uid);
      const ogProfile = await getOgBabaProfile();
      const hub = options.getRealtimeHub?.();
      if (!published.deduplicated) {
        hub?.broadcastAll({
          type: 'announcement:new',
          notification: {
            ...published.notification,
            userUid: null,
            senderName: OG_BABA_DISPLAY_NAME,
            senderRole: 'super_admin',
            senderIsOfficial: true,
            isOfficialBroadcast: true,
            ogBabaPhotoUrl: ogProfile.photoUrl,
            dispatchedByPublicId: req.authUser!.publicId,
          },
          ogBabaMessage: published.ogBabaMessage,
          ogBabaPhotoUrl: ogProfile.photoUrl,
        });
      }
      res.json({
        ok: true,
        deduplicated: published.deduplicated,
        announcement: {
          id: published.ogBabaMessage.id,
          title: rawTitle || 'Official Announcement',
          body: published.ogBabaMessage.body,
          senderName: OG_BABA_DISPLAY_NAME,
          senderPublicId: OG_BABA_PUBLIC_ID,
          senderPhotoUrl: ogProfile.photoUrl || '/assets/cutouts/og_coin.png',
          createdAt: published.ogBabaMessage.createdAt,
          type: 'announcement',
        },
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to publish announcement.' });
    }
  });

  app.get('/api/messages/dm/:peerUid', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const rawPeer = String(req.params.peerUid || '').trim();
    const limit = Math.min(80, Math.max(10, Math.floor(Number(req.query.limit || 40))));
    const beforeParam = String(req.query.before || '').trim();
    let beforeDate: Date | null = null;
    if (beforeParam) {
      const d = new Date(beforeParam);
      if (!Number.isNaN(d.getTime())) beforeDate = d;
    }

    if (isOgBabaIdentifier(rawPeer)) {
      const result = await listOgBabaBroadcastMessages(
        req.authUser!.uid,
        req.authUser!.publicId,
        limit,
        beforeDate
      );
      res.json({ ok: true, hasMore: result.hasMore, messages: result.messages });
      return;
    }

    if (isGabbarJiiIdentifier(rawPeer)) {
      await ensureGabbarJiiSystemAccount();
      const gabbar = await getGabbarJiiProfile();
      const threadId = makeDmThreadId(req.authUser!.uid, GABBAR_JII_UID);
      const rows = await db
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
        .limit(limit + 1);
      const hasMore = rows.length > limit;
      const slice = hasMore ? rows.slice(0, limit) : rows;
      res.json({
        ok: true,
        hasMore,
        messages: slice.reverse().map((m) => ({
          id: String(m.id),
          senderUid: GABBAR_JII_PUBLIC_ID,
          recipientUid: req.authUser!.publicId,
          senderName: gabbar.displayName || GABBAR_JII_DISPLAY_NAME,
          senderPhotoUrl: gabbar.photoUrl,
          kind: m.kind,
          body: m.body,
          text: m.body,
          readAt: m.readAt ? m.readAt.toISOString() : null,
          createdAt: m.createdAt.toISOString(),
          isOfficialSystem: true,
        })),
      });
      return;
    }

    const resolvedPeer = await resolveUserByUidOrPublicId(rawPeer);
    const internalPeerUid = resolvedPeer?.uid || rawPeer;

    if (internalPeerUid === OG_BABA_UID) {
      const result = await listOgBabaBroadcastMessages(
        req.authUser!.uid,
        req.authUser!.publicId,
        limit,
        beforeDate
      );
      res.json({ ok: true, hasMore: result.hasMore, messages: result.messages });
      return;
    }

    if (!internalPeerUid || internalPeerUid === req.authUser!.uid) {
      res.status(400).json({ error: 'Invalid recipient.' });
      return;
    }
    if (await isBlockedBetween(req.authUser!.uid, internalPeerUid)) {
      res.status(403).json({ error: 'Messages unavailable because a block is active.' });
      return;
    }

    const threadId = makeDmThreadId(req.authUser!.uid, internalPeerUid);

    const rowsDesc = await db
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
      .limit(limit + 1);

    const hasMore = rowsDesc.length > limit;
    const rows = rowsDesc.slice(0, limit).reverse();
    const participantUids = [req.authUser!.uid, internalPeerUid];
    const [uidMap, participantRoleRows] = await Promise.all([
      mapUidsToPublicIds(participantUids),
      db
        .select({ uid: users.uid, role: users.role })
        .from(users)
        .where(inArray(users.uid, participantUids)),
    ]);
    const roleByUid = new Map(participantRoleRows.map((r) => [r.uid, r.role]));
    const privatePhotoIds: string[] = [];
    const ogPacketIds: string[] = [];
    const cpProposalIds: string[] = [];
    for (const m of rows) {
      if (m.kind === 'private_photo' && typeof m.body === 'string' && m.body.startsWith('{')) {
        try {
          const parsedP = JSON.parse(m.body) as { photoId?: string };
          if (parsedP.photoId) privatePhotoIds.push(String(parsedP.photoId));
        } catch {
          // ignore
        }
      } else if (m.kind === 'og_packet' && typeof m.body === 'string' && m.body.startsWith('{')) {
        try {
          const parsedO = JSON.parse(m.body) as { packetId?: string };
          if (parsedO.packetId) ogPacketIds.push(String(parsedO.packetId));
        } catch {
          // ignore
        }
      } else if (m.kind === 'cp_proposal') {
        const meta = (m.metadata && typeof m.metadata === 'object' ? m.metadata : null) as { proposalId?: string } | null;
        if (meta?.proposalId) {
          cpProposalIds.push(String(meta.proposalId));
        } else if (typeof m.body === 'string' && m.body.startsWith('{')) {
          try {
            const parsedC = JSON.parse(m.body) as { proposalId?: string };
            if (parsedC.proposalId) cpProposalIds.push(String(parsedC.proposalId));
          } catch {
            // ignore
          }
        }
      }
    }
    const privateMetaMap = privatePhotoIds.length > 0 ? await getPrivatePhotoMetaMap(privatePhotoIds) : {};
    const ogPacketMetaMap: Record<string, any> = {};
    if (ogPacketIds.length > 0) {
      const pktRows = await db
        .select()
        .from(ogPacketEvents)
        .where(inArray(ogPacketEvents.id, ogPacketIds))
        .catch(() => []);
      for (const r of pktRows) {
        ogPacketMetaMap[r.id] = await serializePacketCardMeta(r, req.authUser!.uid).catch(() => null);
      }
    }
    const liveProposalStatusMap = new Map<string, { status: string; respondedAt: string | null; expiresAt: string | null }>();
    if (cpProposalIds.length > 0) {
      const propRows = await db
        .select({
          id: cpProposals.id,
          status: cpProposals.status,
          respondedAt: cpProposals.respondedAt,
          expiresAt: cpProposals.expiresAt,
        })
        .from(cpProposals)
        .where(inArray(cpProposals.id, cpProposalIds))
        .catch(() => []);
      for (const pr of propRows) {
        const expiredNow =
          pr.status === 'pending' && Boolean(pr.expiresAt && pr.expiresAt.getTime() <= Date.now());
        liveProposalStatusMap.set(pr.id, {
          status: expiredNow ? 'expired' : pr.status,
          respondedAt: pr.respondedAt ? pr.respondedAt.toISOString() : null,
          expiresAt: pr.expiresAt ? pr.expiresAt.toISOString() : null,
        });
      }
    }

    const dmSenderUids = Array.from(new Set(rows.map((m) => m.senderUid).filter(Boolean)));
    const dmPrivateBubbles = new Map<
      string,
      { bubbleId: string | null; bubbleUrl: string | null; bubbleStyle: string | null; bubbleColor: string | null }
    >();
    await Promise.all(
      dmSenderUids.map(async (sUid) => {
        const b = await resolveUserChatBubble(sUid, 'private').catch(() => ({
          bubbleId: null,
          bubbleUrl: null,
          bubbleStyle: null,
          bubbleColor: null,
        }));
        dmPrivateBubbles.set(sUid, b);
      })
    );

    res.json({
      ok: true,
      hasMore,
      messages: rows.map((m) => {
        let giftMeta: Record<string, unknown> | null = null;
        let privatePhotoMeta: Record<string, unknown> | null = null;
        let momentShareMeta: Record<string, unknown> | null = null;
        let ogPacketMeta: Record<string, unknown> | null = null;
        let cpProposalMeta: Record<string, unknown> | null = null;
        if (m.kind === 'gift' && typeof m.body === 'string' && m.body.startsWith('{')) {
          try {
            giftMeta = JSON.parse(m.body) as Record<string, unknown>;
          } catch {
            giftMeta = null;
          }
        }
        if (m.kind === 'private_photo' && typeof m.body === 'string' && m.body.startsWith('{')) {
          try {
            const raw = JSON.parse(m.body) as { photoId?: string; durationSeconds?: number };
            const live = raw.photoId ? privateMetaMap[raw.photoId] : undefined;
            privatePhotoMeta = {
              photoId: raw.photoId || '',
              durationSeconds: live?.durationSeconds ?? raw.durationSeconds ?? 5,
              status: live?.status ?? 'expired',
              firstOpenedAt: live?.firstOpenedAt ?? null,
              expiresAt: live?.expiresAt ?? null,
              canOpen: Boolean(live && live.status === 'unopened' && live.recipientUid === req.authUser!.uid),
            };
          } catch {
            privatePhotoMeta = { photoId: '', durationSeconds: 5, status: 'expired', canOpen: false };
          }
        }
        if (m.kind === 'og_packet' && typeof m.body === 'string' && m.body.startsWith('{')) {
          try {
            const raw = JSON.parse(m.body) as { packetId?: string };
            ogPacketMeta = (raw.packetId ? ogPacketMetaMap[raw.packetId] : null) ?? null;
          } catch {
            ogPacketMeta = null;
          }
        }
        if (m.kind === 'moment_share' && typeof m.body === 'string' && m.body.startsWith('{')) {
          try {
            momentShareMeta = JSON.parse(m.body) as Record<string, unknown>;
          } catch {
            momentShareMeta = null;
          }
        }
        if (m.kind === 'cp_proposal') {
          let rawCard: Record<string, unknown> | null =
            m.metadata && typeof m.metadata === 'object' ? { ...(m.metadata as Record<string, unknown>) } : null;
          if (!rawCard && typeof m.body === 'string' && m.body.startsWith('{')) {
            try {
              rawCard = JSON.parse(m.body) as Record<string, unknown>;
            } catch {
              rawCard = null;
            }
          }
          if (rawCard) {
            const pId = String(rawCard.proposalId || '');
            const live = pId ? liveProposalStatusMap.get(pId) : undefined;
            cpProposalMeta = {
              ...rawCard,
              ...(live ? { status: live.status, respondedAt: live.respondedAt, expiresAt: live.expiresAt } : {}),
            };
          }
        }
        const parsed = parseDmBodyWithReply(m.body);
        let audioDurationSec: number | undefined;
        let displayBody = parsed.text;
        if (m.kind === 'voice' && parsed.text.startsWith('{')) {
          try {
            const voiceMeta = JSON.parse(parsed.text) as { durationSec?: number };
            if (Number.isFinite(Number(voiceMeta.durationSec))) {
              audioDurationSec = Math.max(1, Math.round(Number(voiceMeta.durationSec)));
            }
            displayBody = `🎤 Voice note (${audioDurationSec || 1}s)`;
          } catch {
            // keep text
          }
        } else if (m.kind === 'private_photo') {
          displayBody =
            privatePhotoMeta?.status === 'expired'
              ? 'Photo Expired'
              : `🔒 Private Photo (${Number(privatePhotoMeta?.durationSeconds ?? 5)}s)`;
        } else if (m.kind === 'moment_share') {
          displayBody = String(momentShareMeta?.caption || 'Shared a Moment');
        } else if (m.kind === 'og_packet') {
          displayBody = ogPacketMeta
            ? `🧧 OG Packet · ${formatCompactNumber(Number(ogPacketMeta.totalCoins || 0))}`
            : '🧧 OG Packet';
        } else if (m.kind === 'cp_proposal') {
          displayBody = `💍 CP Proposal: ${String(cpProposalMeta?.ringName || 'Couple Ring')}`;
        }
        const senderRole = roleByUid.get(m.senderUid) || 'normal_user';
        const pBubble = dmPrivateBubbles.get(m.senderUid);
        return {
          ...m,
          imageUrl: m.kind === 'private_photo' ? null : m.imageUrl,
          body: m.kind === 'deleted' ? 'This message was deleted' : displayBody,
          replyTo: m.kind === 'deleted' ? null : parsed.replyTo,
          deleted: m.kind === 'deleted',
          isAutoFriendshipMessage: m.kind === 'auto_friendship',
          audioUrl: m.kind === 'voice' ? m.imageUrl : null,
          ...(audioDurationSec !== undefined ? { audioDurationSec } : {}),
          senderUid: uidMap[m.senderUid] || m.senderUid,
          recipientUid: m.recipientUid ? (uidMap[m.recipientUid] || m.recipientUid) : null,
          senderRole,
          senderIsOfficial: isSuperAdminRole(senderRole) || m.senderUid === OG_BABA_UID,
          senderPrivateBubbleId: pBubble?.bubbleId || null,
          senderPrivateBubbleUrl: pBubble?.bubbleUrl || null,
          senderPrivateBubbleStyle: pBubble?.bubbleStyle || null,
          senderPrivateBubbleColor: pBubble?.bubbleColor || null,
          readAt: m.readAt ? m.readAt.toISOString() : null,
          status: m.readAt ? 'read' : 'delivered',
          ...(giftMeta ? { giftMeta } : {}),
          ...(privatePhotoMeta ? { privatePhotoMeta } : {}),
          ...(momentShareMeta ? { momentShareMeta } : {}),
          ...(ogPacketMeta ? { ogPacketMeta } : {}),
          ...(cpProposalMeta ? { cpProposalMeta } : {}),
        };
      }),
    });
  });

  app.post('/api/messages/dm/:peerUid', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      await assertUserNotBanned(req.authUser!.uid, ['chat', 'complete']);
      const rawPeer = String(req.params.peerUid || '').trim();

      // Official Gabbar jii Payment Channel is strictly system-controlled (read-only for users)
      if (isGabbarJiiIdentifier(rawPeer)) {
        res.status(403).json({
          error: 'Gabbar jii is an official payment notification account. Messages are read-only.',
        });
        return;
      }

      // Official OG BABA Broadcast Channel: strictly authorized Admin & Super Admin only
      if (isOgBabaIdentifier(rawPeer)) {
        if (!isAppAdminRole(req.authUser!.role)) {
          res.status(403).json({
            error: 'OG BABA is an official broadcast channel. Only authorized Admins and Super Admins can publish official announcements.',
          });
          return;
        }
        await ensureOgBabaSystemAccount();
        const rawBodyText = String(req.body?.body || '').trim();
        const rawTitleText = String(req.body?.title || 'Official Announcement').trim();
        const clientRequestId =
          typeof req.body?.clientRequestId === 'string' ? req.body.clientRequestId : null;
        const published = await publishOfficialOgBabaBroadcast({
          actorUid: req.authUser!.uid,
          actorPublicId: req.authUser!.publicId,
          actorRole: req.authUser!.role,
          title: rawTitleText,
          body: rawBodyText,
          notifType: typeof req.body?.type === 'string' ? req.body.type : 'broadcast',
          clientRequestId,
        });
        await markOgBabaRead(req.authUser!.uid);
        const ogProfile = await getOgBabaProfile();
        const hub = options.getRealtimeHub?.();
        if (!published.deduplicated) {
          hub?.broadcastAll({
            type: 'announcement:new',
            notification: {
              ...published.notification,
              userUid: null,
              senderName: OG_BABA_DISPLAY_NAME,
              senderRole: 'super_admin',
              senderIsOfficial: true,
              isOfficialBroadcast: true,
              ogBabaPhotoUrl: ogProfile.photoUrl,
              dispatchedByPublicId: req.authUser!.publicId,
            },
            ogBabaMessage: published.ogBabaMessage,
            ogBabaPhotoUrl: ogProfile.photoUrl,
          });
        }
        res.json({
          ok: true,
          deduplicated: published.deduplicated,
          message: {
            ...published.ogBabaMessage,
            recipientUid: req.authUser!.publicId,
            deleted: false,
            replyTo: null,
            readAt: new Date().toISOString(),
            status: 'read',
          },
        });
        return;
      }

      const resolvedPeer = await resolveUserByUidOrPublicId(rawPeer);
      const internalPeerUid = resolvedPeer?.uid || rawPeer;
      const peerPublicId = resolvedPeer?.publicId || rawPeer;

      if (internalPeerUid === OG_BABA_UID) {
        res.status(403).json({
          error: 'OG BABA is an official broadcast channel. Only authorized Admins and Super Admins can publish official announcements.',
        });
        return;
      }

      if (!internalPeerUid || internalPeerUid === req.authUser!.uid) {
        res.status(400).json({ error: 'Invalid recipient.' });
        return;
      }
      if (await isBlockedBetween(req.authUser!.uid, internalPeerUid)) {
        res.status(403).json({ error: 'Cannot message this user because a block is active.' });
        return;
      }

      const rawImageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
      const rawAudioUrl = typeof req.body?.audioUrl === 'string' ? req.body.audioUrl.trim() : '';
      const mediaRef = rawAudioUrl || rawImageUrl;
      const imageUrl =
        mediaRef && isSafeMediaReference(mediaRef, false) && mediaRef.length <= 2_500_000
          ? mediaRef
          : null;
      const rawBody = String(req.body?.body || '').trim().slice(0, 1500);
      const rawKind = String(req.body?.kind || '');
      const allowedKinds = ['chat', 'photo', 'voice', 'sticker', 'gif', 'emote', 'gift', 'room_invite', 'game_invite', 'moment_share'];
      const kind = allowedKinds.includes(rawKind)
        ? rawKind
        : rawAudioUrl && imageUrl
          ? 'voice'
          : imageUrl
            ? 'photo'
            : rawBody.startsWith('[[ROOM_INVITE:')
              ? 'room_invite'
              : rawBody.startsWith('[[GAME_INVITE:')
                ? 'game_invite'
                : 'chat';
      const audioDurationSec =
        kind === 'voice'
          ? Math.max(1, Math.min(300, Math.round(Number(req.body?.audioDurationSec || 1))))
          : undefined;
      const replyToInput =
        req.body?.replyTo && typeof req.body.replyTo === 'object'
          ? {
              id: String(req.body.replyTo.id || '').slice(0, 64),
              senderName: String(req.body.replyTo.senderName || 'Player').slice(0, 48),
              text: String(req.body.replyTo.text || '').slice(0, 140),
            }
          : null;
      const replyTo = replyToInput && replyToInput.id && replyToInput.text ? replyToInput : null;
      const plainBody =
        kind === 'voice'
          ? JSON.stringify({ durationSec: audioDurationSec || 1 })
          : rawBody ||
            (kind === 'sticker' ? 'Sticker' : kind === 'gif' ? 'GIF' : imageUrl ? '📷 Photo' : '');
      if (!plainBody && !imageUrl) {
        res.status(400).json({ error: 'Message body or media is required.' });
        return;
      }

      const encodedBody = encodeDmBodyWithReply(plainBody, replyTo);
      const threadId = makeDmThreadId(req.authUser!.uid, internalPeerUid);
      const [saved, privateBubble] = await Promise.all([
        db
          .insert(messages)
          .values({
            scope: 'dm',
            threadId,
            senderUid: req.authUser!.uid,
            recipientUid: internalPeerUid,
            body: encodedBody,
            imageUrl,
            kind,
          })
          .returning()
          .then((r) => r[0]),
        resolveUserChatBubble(req.authUser!.uid, 'private').catch(() => ({
          bubbleId: null,
          bubbleUrl: null,
          bubbleStyle: null,
          bubbleColor: null,
        })),
      ]);

      const serialized = {
        ...saved,
        body: kind === 'voice' ? `🎤 Voice note (${audioDurationSec || 1}s)` : plainBody,
        replyTo,
        deleted: false,
        audioUrl: kind === 'voice' ? imageUrl : null,
        ...(audioDurationSec !== undefined ? { audioDurationSec } : {}),
        senderUid: req.authUser!.publicId,
        recipientUid: peerPublicId,
        senderName: req.authUser!.name,
        senderRole: req.authUser!.role,
        senderIsOfficial: isSuperAdminRole(req.authUser!.role),
        senderPublicId: req.authUser!.publicId,
        recipientPublicId: peerPublicId,
        senderPrivateBubbleId: privateBubble.bubbleId,
        senderPrivateBubbleUrl: privateBubble.bubbleUrl,
        senderPrivateBubbleStyle: privateBubble.bubbleStyle,
        senderPrivateBubbleColor: privateBubble.bubbleColor,
        readAt: null,
        status: 'delivered',
        ...(req.body?.stickerId ? { stickerId: String(req.body.stickerId) } : {}),
        ...(req.body?.emoteNumber ? { emoteNumber: Number(req.body.emoteNumber) } : {}),
      };
      const hub = options.getRealtimeHub?.();
      hub?.sendToUser(req.authUser!.uid, { type: 'dm:message', message: serialized });
      hub?.sendToUser(internalPeerUid, { type: 'dm:message', message: serialized });
      if (!hub?.isUserOnline(internalPeerUid)) {
        void fcmPush
          .sendToUser({
            userUid: internalPeerUid,
            title: req.authUser!.name || 'New Message',
            body:
              kind === 'voice'
                ? `Voice note (${audioDurationSec || 1}s)`
                : String(plainBody || 'Sent you a message').slice(0, 140),
            data: {
              type: 'dm',
              senderPublicId: req.authUser!.publicId,
              threadId,
            },
          })
          .catch(() => {});
      }
      void recordTaskActionProgress(req.authUser!.uid, 'send_dm', 1).catch(() => {});

      res.json({ ok: true, message: serialized });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to send direct message.' });
    }
  });

  app.delete('/api/messages/dm/:messageId', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const messageId = Math.floor(Number(req.params.messageId));
      const deleted = await deleteDmMessageAtomic({
        messageId,
        actorUid: req.authUser!.uid,
      });
      const hub = options.getRealtimeHub?.();
      const payload = {
        type: 'dm:deleted',
        messageId: String(deleted.id),
        threadId: deleted.threadId,
      };
      hub?.sendToUser(deleted.senderUid, payload);
      if (deleted.recipientUid) {
        hub?.sendToUser(deleted.recipientUid, payload);
      }
      res.json({ ok: true, messageId: String(deleted.id) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete message.' });
    }
  });

  app.post('/api/messages/dm/:peerUid/read', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const rawPeer = String(req.params.peerUid || '').trim();
    const now = new Date();
    if (isOgBabaIdentifier(rawPeer)) {
      await markOgBabaRead(req.authUser!.uid, now);
      res.json({ ok: true, readAt: now.toISOString() });
      return;
    }
    if (isGabbarJiiIdentifier(rawPeer)) {
      const threadId = makeDmThreadId(req.authUser!.uid, GABBAR_JII_UID);
      await db
        .update(messages)
        .set({ readAt: now })
        .where(
          and(
            eq(messages.scope, 'dm'),
            eq(messages.threadId, threadId),
            eq(messages.recipientUid, req.authUser!.uid),
            isNull(messages.readAt)
          )
        );
      res.json({ ok: true, readAt: now.toISOString() });
      return;
    }
    const resolvedPeer = await resolveUserByUidOrPublicId(rawPeer);
    const internalPeerUid = resolvedPeer?.uid || rawPeer;
    if (internalPeerUid === OG_BABA_UID) {
      await markOgBabaRead(req.authUser!.uid, now);
      res.json({ ok: true, readAt: now.toISOString() });
      return;
    }
    const threadId = makeDmThreadId(req.authUser!.uid, internalPeerUid);
    await db
      .update(messages)
      .set({ readAt: now })
      .where(
        and(
          eq(messages.scope, 'dm'),
          eq(messages.threadId, threadId),
          eq(messages.recipientUid, req.authUser!.uid),
          isNull(messages.readAt)
        )
      );
    const hub = options.getRealtimeHub?.();
    if (hub) {
      const readIso = now.toISOString();
      if (internalPeerUid) {
        hub.sendToUser(internalPeerUid, {
          type: 'dm:read',
          byPublicId: req.authUser!.publicId,
          threadId,
          readAt: readIso,
        });
      }
      hub.sendToUser(req.authUser!.uid, {
        type: 'dm:read',
        byPublicId: req.authUser!.publicId,
        peerPublicId: resolvedPeer?.publicId || rawPeer,
        threadId,
        readAt: readIso,
      });
    }
    res.json({ ok: true, readAt: now.toISOString() });
  });

  app.get('/api/messages/unread-count', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const [[row], ogBabaUnread] = await Promise.all([
      db
        .select({ count: sql<number>`COUNT(*)` })
        .from(messages)
        .where(
          and(
            eq(messages.scope, 'dm'),
            eq(messages.recipientUid, req.authUser!.uid),
            isNull(messages.readAt)
          )
        ),
      countUnreadOgBabaBroadcasts(req.authUser!.uid),
    ]);
    res.json({ ok: true, unreadCount: Number(row?.count ?? 0) + ogBabaUnread });
  });

  // =========================================================================
  // MOMENTS (POSTS, PHOTO/VIDEO UPLOAD, LIKES, COMMENTS, SHARE, REPORT)
  // =========================================================================
  app.get('/api/moments', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const serialized = await listSerializedMomentsFeed(req.authUser!.uid, false);
    res.json({ ok: true, posts: serialized });
  });

  app.get('/api/moments/shared', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const serialized = await listSerializedMomentsFeed(req.authUser!.uid, true);
    res.json({ ok: true, posts: serialized });
  });

  app.post('/api/moments', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      await assertUserNotBanned(req.authUser!.uid, ['chat', 'complete']);
    } catch (err) {
      res.status(403).json({ error: err instanceof Error ? err.message : 'Restricted from posting.' });
      return;
    }
    const caption = String(req.body?.caption || '').trim().slice(0, 1000);
    const mediaType = req.body?.mediaType === 'video' ? 'video' : req.body?.mediaUrl ? 'photo' : 'text';
    const mediaUrl = typeof req.body?.mediaUrl === 'string' ? req.body.mediaUrl.trim() : null;
    if (mediaUrl && !isSafeMediaReference(mediaUrl, true)) {
      res.status(400).json({ error: 'Invalid media format.' });
      return;
    }
    if (!caption && !mediaUrl) {
      res.status(400).json({ error: 'Caption or media is required.' });
      return;
    }

    const requestedGlobal = Boolean(req.body?.isGlobal);
    let isGlobal = false;
    if (requestedGlobal) {
      const canGlobal =
        isAppAdminRole(req.authUser!.role) ||
        (await isUserActiveVipLevel(req.authUser!.uid, 19).catch(() => false));
      if (!canGlobal) {
        res.status(403).json({
          error: 'Publishing a Global Moment requires active VIP 19 or higher.',
        });
        return;
      }
      isGlobal = true;
    }

    const visibility = isGlobal ? 'public' : req.body?.visibility === 'selected' ? 'selected' : 'public';
    const rawAllowed = Array.isArray(req.body?.allowedUids)
      ? req.body.allowedUids.map((u: unknown) => String(u || '').trim()).filter(Boolean).slice(0, 100)
      : [];

    const resolvedAllowedUids: string[] = [];
    if (visibility === 'selected' && rawAllowed.length > 0) {
      for (const ident of rawAllowed) {
        const u = await resolveUserByUidOrPublicId(ident);
        if (u && !resolvedAllowedUids.includes(u.uid)) {
          resolvedAllowedUids.push(u.uid);
        }
      }
    }

    const id = `PST-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    const [created] = await db
      .insert(posts)
      .values({ id, authorUid: req.authUser!.uid, mediaType, mediaUrl, caption, isGlobal })
      .returning();

    if (visibility === 'selected') {
      await db
        .insert(platformSettings)
        .values({
          key: `moment_acl:${created.id}`,
          value: { visibility: 'selected', allowedUids: resolvedAllowedUids },
          updatedByUid: req.authUser!.uid,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: platformSettings.key,
          set: {
            value: { visibility: 'selected', allowedUids: resolvedAllowedUids },
            updatedByUid: req.authUser!.uid,
            updatedAt: new Date(),
          },
        });
    }

    await recordTaskActionProgress(req.authUser!.uid, 'post_moment', 1).catch(() => {});
    const serializedPost = {
      ...created,
      isGlobal,
      authorUid: req.authUser!.publicId,
      authorPublicId: req.authUser!.publicId,
      authorName: req.authUser!.name,
      authorPhoto: req.authUser!.photoUrl || null,
      authorVipLevel: req.authUser!.vipStatusRaw === 'active' ? req.authUser!.vipLevel : 0,
      visibility,
      allowedUids: rawAllowed,
    };
    if (isGlobal) {
      const hub = options.getRealtimeHub?.();
      hub?.broadcastAll({ type: 'moments:global-created', post: serializedPost });
    }
    res.json({
      ok: true,
      post: serializedPost,
    });
  });

  app.post('/api/moments/:postId/like', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const postId = String(req.params.postId);
    const uid = req.authUser!.uid;
    const outcome = await db.transaction(async (tx) => {
      const [post] = await tx.select({ id: posts.id }).from(posts).where(eq(posts.id, postId));
      if (!post) return { found: false as const, liked: false };

      const deleted = await tx
        .delete(likes)
        .where(and(eq(likes.postId, postId), eq(likes.userUid, uid)))
        .returning({ id: likes.id });

      if (deleted.length > 0) {
        await tx
          .update(posts)
          .set({ likesCount: sql`GREATEST(0, ${posts.likesCount} - 1)` })
          .where(eq(posts.id, postId));
        return { found: true as const, liked: false };
      }

      const inserted = await tx
        .insert(likes)
        .values({ postId, userUid: uid })
        .onConflictDoNothing()
        .returning({ id: likes.id });

      if (inserted.length > 0) {
        await tx
          .update(posts)
          .set({ likesCount: sql`${posts.likesCount} + 1` })
          .where(eq(posts.id, postId));
      }
      return { found: true as const, liked: true };
    });

    if (!outcome.found) {
      res.status(404).json({ error: 'Moment post not found.' });
      return;
    }
    res.json({ ok: true, liked: outcome.liked });
  });

  app.get('/api/moments/:postId/comments', requireVerifiedSession, async (req, res) => {
    const postId = String(req.params.postId);
    const rows = await db
      .select({
        id: comments.id,
        postId: comments.postId,
        body: comments.body,
        createdAt: comments.createdAt,
        authorName: profiles.displayName,
        authorPublicId: users.publicId,
      })
      .from(comments)
      .innerJoin(users, eq(comments.authorUid, users.uid))
      .innerJoin(profiles, eq(comments.authorUid, profiles.userUid))
      .where(eq(comments.postId, postId))
      .orderBy(comments.createdAt);
    res.json({ ok: true, comments: rows.map((c) => ({ ...c, authorUid: c.authorPublicId })) });
  });

  app.post('/api/moments/:postId/comments', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      await assertUserNotBanned(req.authUser!.uid, ['chat', 'complete']);
    } catch (err) {
      res.status(403).json({ error: err instanceof Error ? err.message : 'Restricted from commenting.' });
      return;
    }
    const postId = String(req.params.postId);
    const body = String(req.body?.body || '').trim().slice(0, 400);
    if (!body) {
      res.status(400).json({ error: 'Comment text required.' });
      return;
    }
    const [created] = await db
      .insert(comments)
      .values({ postId, authorUid: req.authUser!.uid, body })
      .returning();
    await db.update(posts).set({ commentsCount: sql`${posts.commentsCount} + 1` }).where(eq(posts.id, postId));
    res.json({
      ok: true,
      comment: {
        ...created,
        authorUid: req.authUser!.publicId,
        authorName: req.authUser!.name,
        authorPublicId: req.authUser!.publicId,
      },
    });
  });

  app.post('/api/moments/:postId/share', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const postId = String(req.params.postId || '').trim();
    if (postId.startsWith('cpm_')) {
      try {
        const found = await incrementCpMomentShare(postId, req.authUser?.uid);
        if (!found) {
          res.status(404).json({ error: 'CP moment not found.' });
          return;
        }
        res.json({ ok: true });
      } catch (err) {
        const status = err instanceof CpDomainError ? err.statusCode : 404;
        res.status(status).json({ error: err instanceof Error ? err.message : 'CP moment not found.' });
      }
      return;
    }
    const updated = await db
      .update(posts)
      .set({ sharesCount: sql`${posts.sharesCount} + 1` })
      .where(eq(posts.id, postId))
      .returning({ id: posts.id });
    if (updated.length === 0) {
      res.status(404).json({ error: 'Moment post not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.delete('/api/moments/:postId', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const postId = String(req.params.postId || '').trim();
    if (!postId) {
      res.status(400).json({ error: 'Missing postId.' });
      return;
    }
    try {
      const allowModerator =
        req.authUser!.role === 'super_admin' ||
        req.authUser!.role === 'admin' ||
        req.authUser!.role === 'moderator';
      const outcome = await deleteMomentPost({
        postId,
        actorUid: req.authUser!.uid,
        allowModerator,
      });
      res.json({ ok: true, deletedPostId: outcome.deletedPostId });
    } catch (err) {
      const status =
        typeof err === 'object' && err !== null && 'statusCode' in err
          ? Number((err as { statusCode?: number }).statusCode || 400)
          : 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Unable to delete Moment post.' });
    }
  });

  // =========================================================================
  // EVENTS, NOTIFICATIONS, REPORTS & MULTIPLAYER GAMES HISTORY
  // =========================================================================
  app.get('/api/events', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const rows = await listEventsWithUserState(req.authUser!.uid);
    res.json({ ok: true, events: rows });
  });

  app.post('/api/events/:eventId/join', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const eventId = String(req.params.eventId);
    await db
      .insert(eventParticipants)
      .values({ eventId, userUid: req.authUser!.uid, score: 0 })
      .onConflictDoNothing();
    const updatedEvents = await listEventsWithUserState(req.authUser!.uid);
    res.json({ ok: true, events: updatedEvents });
  });

  app.post('/api/events/:eventId/claim', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const eventId = String(req.params.eventId || '').trim();
    try {
      const outcome = await claimEventRewardsAtomic(req.authUser!.uid, eventId);
      const [updatedUser, updatedEvents] = await Promise.all([
        getFullUserView(req.authUser!.uid, { bypassCache: true }),
        listEventsWithUserState(req.authUser!.uid),
      ]);
      const hub = options.getRealtimeHub?.();
      if (updatedUser) {
        const sanitized = sanitizeUserForClient(updatedUser);
        hub?.sendToUser(req.authUser!.uid, {
          type: 'wallet:updated',
          coins: updatedUser.coins,
          user: sanitized,
        });
        hub?.sendToUser(req.authUser!.uid, { type: 'notifications:updated' });
      }
      res.json({
        ok: true,
        granted: outcome.granted,
        events: updatedEvents,
        user: updatedUser ? sanitizeUserForClient(updatedUser) : null,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to claim event reward.';
      const status = msg === 'EVENT_ALREADY_CLAIMED' ? 409 : 400;
      res.status(status).json({ error: msg });
    }
  });

  app.get('/api/notifications', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const rows = await getUserNotifications(req.authUser!.uid);
    const selfPublicId = req.authUser!.publicId;
    res.json({
      ok: true,
      notifications: rows.map((n) => serializeNotificationForClient(n, selfPublicId)),
    });
  });

  app.post('/api/notifications/read-all', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    await db
      .update(notifications)
      .set({ read: true })
      .where(eq(notifications.userUid, req.authUser!.uid));
    res.json({ ok: true });
  });

  app.post('/api/reports', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const ALLOWED_REPORT_TYPES = new Set(['user', 'room', 'post', 'message']);
    const rawTargetType = String(req.body?.targetType || 'user').toLowerCase().trim();
    const targetType = ALLOWED_REPORT_TYPES.has(rawTargetType) ? rawTargetType : 'user';
    const rawTargetId = String(req.body?.targetId || '').trim().slice(0, 128);
    const targetName = String(req.body?.targetName || '').trim().slice(0, 80);
    const reason = String(req.body?.reason || '').trim().slice(0, 120);
    const rawDetails = typeof req.body?.details === 'string' ? req.body.details.trim().slice(0, 1500) : '';

    // Support up to 10 validated proof photos (array evidenceUrls + legacy single evidenceUrl)
    const rawEvidenceList: string[] = [];
    if (Array.isArray(req.body?.evidenceUrls)) {
      for (const item of req.body.evidenceUrls.slice(0, 10)) {
        if (typeof item === 'string') rawEvidenceList.push(item.trim());
      }
    }
    if (typeof req.body?.evidenceUrl === 'string' && req.body.evidenceUrl.trim()) {
      rawEvidenceList.push(req.body.evidenceUrl.trim());
    }
    if (Array.isArray(req.body?.evidenceUrls) && req.body.evidenceUrls.length > 10) {
      res.status(400).json({ error: 'You can attach a maximum of 10 proof photos.' });
      return;
    }
    const evidenceUrls = Array.from(
      new Set(
        rawEvidenceList
          .filter((u) => u && (u.startsWith('/api/media/') || u.startsWith('/assets/') || isSafeMediaReference(u, false)))
          .map((u) => u.slice(0, 500))
      )
    ).slice(0, 10);

    if (!rawTargetId || !reason) {
      res.status(400).json({ error: 'Target and report category/reason are required.' });
      return;
    }
    const resolvedTarget = targetType === 'user' ? await resolveUserByUidOrPublicId(rawTargetId) : null;
    const storedTargetId = resolvedTarget?.uid || rawTargetId;
    if (targetType === 'user' && storedTargetId === req.authUser!.uid) {
      res.status(400).json({ error: 'You cannot report your own account.' });
      return;
    }
    // Anti-spam check: prevent duplicate reports against same target within 45 seconds
    const recentSame = await db
      .select({ id: reports.id, createdAt: reports.createdAt })
      .from(reports)
      .where(
        and(
          eq(reports.reporterUid, req.authUser!.uid),
          eq(reports.targetType, targetType),
          eq(reports.targetId, storedTargetId)
        )
      )
      .orderBy(desc(reports.createdAt))
      .limit(1);
    if (recentSame[0] && Date.now() - recentSame[0].createdAt.getTime() < 45_000) {
      res.status(429).json({ error: 'You already submitted a report recently. Please wait before submitting another.' });
      return;
    }

    // Store structured JSON metadata in details cleanly (zero DDL required, backward compatible)
    const structuredDetails = JSON.stringify({
      description: rawDetails,
      targetName: targetName || (resolvedTarget ? undefined : rawTargetId),
      targetPublicId: resolvedTarget?.publicId || rawTargetId,
      evidenceUrls,
      history: [
        {
          status: 'pending',
          note: 'Report submitted by user',
          actor: req.authUser!.publicId,
          at: new Date().toISOString(),
        },
      ],
    });

    const [saved] = await db
      .insert(reports)
      .values({
        reporterUid: req.authUser!.uid,
        targetType,
        targetId: storedTargetId,
        reason,
        details: structuredDetails,
        status: 'open',
      })
      .returning();

    res.json({
      ok: true,
      message: 'Your report has been submitted successfully. Our moderation team will review it.',
      report: {
        id: saved.id,
        targetType: saved.targetType,
        targetId: resolvedTarget?.publicId || rawTargetId,
        reason: saved.reason,
        evidenceCount: evidenceUrls.length,
        status: 'pending',
        createdAt: saved.createdAt.toISOString(),
      },
    });
  });

  // =========================================================================
  // VIP PROFILE VISITORS (SERVER-ENFORCED VIP EXCLUSIVE)
  // =========================================================================
  app.get('/api/visitors', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const limit = Math.min(100, Math.max(10, Math.floor(Number(req.query.limit || 60))));
      const data = await listVipProfileVisitors(req.authUser!.uid, limit);
      res.json({ ok: true, ...data });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load profile visitors.' });
    }
  });

  // =========================================================================
  // PRIVATE DISAPPEARING PHOTOS (5-10s TIMED SINGLE-VIEW DM MEDIA)
  // =========================================================================
  app.post('/api/messages/private-photo/send', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      await assertUserNotBanned(req.authUser!.uid, ['chat', 'complete']);
      const rawPeer = String(req.body?.peerUid || '').trim();
      const mediaUrl = String(req.body?.imageUrl || '').trim();
      const durationSeconds = Math.max(5, Math.min(10, Math.floor(Number(req.body?.durationSeconds || 5))));
      if (!rawPeer || !mediaUrl || !isSafeMediaReference(mediaUrl, false)) {
        res.status(400).json({ error: 'Valid recipient and uploaded photo are required.' });
        return;
      }
      const resolvedPeer = await resolveUserByUidOrPublicId(rawPeer);
      if (!resolvedPeer || resolvedPeer.uid === req.authUser!.uid) {
        res.status(400).json({ error: 'Invalid recipient.' });
        return;
      }
      if (await isBlockedBetween(req.authUser!.uid, resolvedPeer.uid)) {
        res.status(403).json({ error: 'Cannot message this user because a block is active.' });
        return;
      }

      const photoRecord = await createPrivatePhoto({
        senderUid: req.authUser!.uid,
        recipientUid: resolvedPeer.uid,
        mediaUrl,
        durationSeconds,
      });

      const threadId = makeDmThreadId(req.authUser!.uid, resolvedPeer.uid);
      const bodyJson = JSON.stringify({
        photoId: photoRecord.id,
        durationSeconds: photoRecord.durationSeconds,
      });

      const [savedMsg] = await db
        .insert(messages)
        .values({
          scope: 'dm',
          threadId,
          senderUid: req.authUser!.uid,
          recipientUid: resolvedPeer.uid,
          body: bodyJson,
          imageUrl: null, // Never expose private photo URL in plain message row
          kind: 'private_photo',
        })
        .returning();

      const buildPayload = (isRecipient: boolean) => ({
        ...savedMsg,
        imageUrl: null,
        body: `🔒 Private Photo (${photoRecord.durationSeconds}s)`,
        replyTo: null,
        deleted: false,
        senderUid: req.authUser!.publicId,
        recipientUid: resolvedPeer.publicId,
        senderName: req.authUser!.name,
        senderPublicId: req.authUser!.publicId,
        recipientPublicId: resolvedPeer.publicId,
        readAt: null,
        status: 'delivered',
        privatePhotoMeta: {
          photoId: photoRecord.id,
          durationSeconds: photoRecord.durationSeconds,
          status: 'unopened' as const,
          firstOpenedAt: null,
          expiresAt: null,
          canOpen: isRecipient,
        },
      });

      const hub = options.getRealtimeHub?.();
      hub?.sendToUser(req.authUser!.uid, { type: 'dm:message', message: buildPayload(false) });
      hub?.sendToUser(resolvedPeer.uid, { type: 'dm:message', message: buildPayload(true) });
      res.json({ ok: true, message: buildPayload(false) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to send private photo.' });
    }
  });

  app.post('/api/messages/private-photo/:photoId/open', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const photoId = String(req.params.photoId || '').trim();
      const result = await openPrivatePhoto(photoId, req.authUser!.uid);
      if (!result.ok) {
        res.status(result.expired ? 410 : 403).json({ ok: false, expired: Boolean(result.expired), error: result.error });
        return;
      }
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to open private photo.' });
    }
  });

  app.post('/api/messages/private-photo/:photoId/expire', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const photoId = String(req.params.photoId || '').trim();
      await expirePrivatePhotoNow(photoId, req.authUser!.uid);
      res.json({ ok: true, expired: true });
    } catch {
      res.json({ ok: true, expired: true });
    }
  });

  app.get('/api/messages/private-photo/:photoId/media', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const photoId = String(req.params.photoId || '').trim();
    const token = String(req.query.t || '').trim();
    const resolved = await resolvePrivatePhotoMedia(photoId, req.authUser!.uid, token);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    if (!resolved.ok || !resolved.mediaUrl) {
      res.status(410).json({ error: 'Photo Expired' });
      return;
    }
    const url = resolved.mediaUrl;
    if (url.startsWith('data:image/')) {
      const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(url);
      if (!match) {
        res.status(410).json({ error: 'Photo Expired' });
        return;
      }
      res.setHeader('Content-Type', match[1]);
      res.send(Buffer.from(match[2], 'base64'));
      return;
    }
    res.json({ ok: true, mediaUrl: url });
  });

  // =========================================================================
  // GROUP CHATS (CREATE, INVITE, MESSAGES, PHOTOS, GIFTS, MODERATION)
  // =========================================================================
  app.get('/api/groups', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await listUserGroups(req.authUser!.uid);
      res.json({ ok: true, ...data });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load groups.' });
    }
  });

  app.post('/api/groups', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      await assertUserNotBanned(req.authUser!.uid, ['chat', 'complete']);
      const rawAvatar = typeof req.body?.avatarUrl === 'string' ? req.body.avatarUrl.trim() : '';
      const avatarUrl = rawAvatar && isSafeMediaReference(rawAvatar, false) ? rawAvatar : null;
      const inviteUids = Array.isArray(req.body?.inviteUids)
        ? (req.body.inviteUids as unknown[]).map((x) => String(x || '').trim()).filter(Boolean)
        : [];
      const result = await createGroupChat({
        ownerUid: req.authUser!.uid,
        name: String(req.body?.name || ''),
        description: typeof req.body?.description === 'string' ? req.body.description : '',
        avatarUrl,
        inviteUids,
      });
      const hub = options.getRealtimeHub?.();
      for (const uid of result.invitedUids) {
        hub?.sendToUser(uid, { type: 'group:updated', groupId: result.group.id });
      }
      res.json({ ok: true, group: result.group });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create group.' });
    }
  });

  app.get('/api/groups/:groupId', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const detail = await getGroupDetail(String(req.params.groupId || ''), req.authUser!.uid);
      res.json({ ok: true, ...detail });
    } catch (err) {
      res.status(403).json({ error: err instanceof Error ? err.message : 'Access denied.' });
    }
  });

  app.patch('/api/groups/:groupId', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const rawAvatar = typeof req.body?.avatarUrl === 'string' ? req.body.avatarUrl.trim() : undefined;
      const avatarUrl =
        rawAvatar === undefined
          ? undefined
          : rawAvatar === ''
            ? null
            : isSafeMediaReference(rawAvatar, false)
              ? rawAvatar
              : undefined;
      const updated = await updateGroupInfo({
        groupId: String(req.params.groupId || ''),
        actorUid: req.authUser!.uid,
        name: typeof req.body?.name === 'string' ? req.body.name : undefined,
        description: typeof req.body?.description === 'string' ? req.body.description : undefined,
        avatarUrl,
      });
      res.json({ ok: true, group: updated });
    } catch (err) {
      res.status(403).json({ error: err instanceof Error ? err.message : 'Failed to update group.' });
    }
  });

  app.post('/api/groups/:groupId/invite', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const target = String(req.body?.targetUidOrPublicId || '').trim();
      const result = await inviteUserToGroup(String(req.params.groupId || ''), req.authUser!.uid, target);
      options.getRealtimeHub?.()?.sendToUser(result.targetUid, {
        type: 'group:updated',
        groupId: String(req.params.groupId || ''),
      });
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to invite user.' });
    }
  });

  app.post('/api/groups/:groupId/respond', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const action = req.body?.action === 'accept' ? 'accept' : 'decline';
      const result = await respondToGroupInvitation(String(req.params.groupId || ''), req.authUser!.uid, action);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to respond to invitation.' });
    }
  });

  app.post('/api/groups/:groupId/role', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const target = await resolveUserByUidOrPublicId(String(req.body?.targetUid || '').trim());
      if (!target) {
        res.status(404).json({ error: 'Member not found.' });
        return;
      }
      const role = req.body?.role === 'admin' ? 'admin' : 'member';
      await setGroupMemberRole(String(req.params.groupId || ''), req.authUser!.uid, target.uid, role);
      res.json({ ok: true });
    } catch (err) {
      res.status(403).json({ error: err instanceof Error ? err.message : 'Failed to update member role.' });
    }
  });

  app.delete('/api/groups/:groupId/members/:targetUid', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const target = await resolveUserByUidOrPublicId(String(req.params.targetUid || '').trim());
      if (!target) {
        res.status(404).json({ error: 'Member not found.' });
        return;
      }
      await removeGroupMember(String(req.params.groupId || ''), req.authUser!.uid, target.uid);
      options.getRealtimeHub?.()?.sendToUser(target.uid, {
        type: 'group:updated',
        groupId: String(req.params.groupId || ''),
      });
      res.json({ ok: true });
    } catch (err) {
      res.status(403).json({ error: err instanceof Error ? err.message : 'Failed to remove member.' });
    }
  });

  app.post('/api/groups/:groupId/leave', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      await leaveGroupChat(String(req.params.groupId || ''), req.authUser!.uid);
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to leave group.' });
    }
  });

  app.post('/api/groups/:groupId/mute', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await toggleGroupMute(String(req.params.groupId || ''), req.authUser!.uid, Boolean(req.body?.muted));
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to toggle mute.' });
    }
  });

  app.post('/api/groups/:groupId/report', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      await reportGroupActivity({
        groupId: String(req.params.groupId || ''),
        reporterUid: req.authUser!.uid,
        reason: String(req.body?.reason || 'Inappropriate content'),
        details: typeof req.body?.details === 'string' ? req.body.details : undefined,
      });
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to submit group report.' });
    }
  });

  app.get('/api/groups/:groupId/messages', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const limit = Math.min(120, Math.max(10, Math.floor(Number(req.query.limit || 80))));
      const msgs = await listGroupMessages(String(req.params.groupId || ''), req.authUser!.uid, limit);
      res.json({ ok: true, messages: msgs });
    } catch (err) {
      res.status(403).json({ error: err instanceof Error ? err.message : 'Unauthorized group access.' });
    }
  });

  app.post('/api/groups/:groupId/messages', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      await assertUserNotBanned(req.authUser!.uid, ['chat', 'complete']);
      const rawMedia = typeof req.body?.mediaUrl === 'string' ? req.body.mediaUrl.trim() : '';
      const mediaUrl = rawMedia && isSafeMediaReference(rawMedia, false) ? rawMedia : null;
      const rawKind = String(req.body?.kind || 'text');
      const kind = (['text', 'photo', 'moment_share'].includes(rawKind) ? rawKind : mediaUrl ? 'photo' : 'text') as
        | 'text'
        | 'photo'
        | 'moment_share';
      const metadata =
        req.body?.metadata && typeof req.body.metadata === 'object'
          ? (req.body.metadata as Record<string, unknown>)
          : null;
      const result = await sendGroupMessage({
        groupId: String(req.params.groupId || ''),
        senderUid: req.authUser!.uid,
        body: String(req.body?.body || ''),
        kind,
        mediaUrl,
        metadata,
      });
      const hub = options.getRealtimeHub?.();
      for (const m of result.members) {
        hub?.sendToUser(m.userUid, {
          type: 'group:message',
          groupId: String(req.params.groupId || ''),
          muted: m.muted,
          message: result.message,
        });
        if (m.userUid !== req.authUser!.uid && !m.muted && !hub?.isUserOnline(m.userUid)) {
          void fcmPush
            .sendToUser({
              userUid: m.userUid,
              title: `${result.message.senderName} (Group)`,
              body: String(result.message.body || 'New group message').slice(0, 140),
              data: { type: 'group_chat', groupId: String(req.params.groupId || '') },
            })
            .catch(() => {});
        }
      }
      res.json({ ok: true, message: result.message });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to send group message.' });
    }
  });

  app.post('/api/groups/:groupId/gift', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      await assertUserNotBanned(req.authUser!.uid, ['chat', 'complete']);
      const result = await sendGroupGift({
        groupId: String(req.params.groupId || ''),
        senderUid: req.authUser!.uid,
        recipientUidOrPublicId: String(req.body?.recipientUid || '').trim(),
        giftId: String(req.body?.giftId || '').trim(),
        quantity: Number(req.body?.quantity || 1),
        customMessage: typeof req.body?.customMessage === 'string' ? req.body.customMessage : undefined,
      });
      const hub = options.getRealtimeHub?.();
      for (const m of result.members) {
        hub?.sendToUser(m.userUid, {
          type: 'group:message',
          groupId: String(req.params.groupId || ''),
          muted: m.muted,
          message: result.message,
        });
      }
      const updatedSender = await getFullUserView(req.authUser!.uid, { bypassCache: true });
      res.json({
        ok: true,
        message: result.message,
        user: updatedSender ? sanitizeUserForClient(updatedSender) : null,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to send group gift.' });
    }
  });

  // =========================================================================
  // TERMS & CONDITIONS AND GAME RULES
  // =========================================================================
  app.get('/api/rules', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const documents = await listLegalDocumentsForUser(req.authUser!.uid, false);
      res.json({ ok: true, documents });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load terms & rules.' });
    }
  });

  app.post('/api/rules/:slug/acknowledge', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await acknowledgeLegalDocument(req.authUser!.uid, String(req.params.slug || ''));
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to acknowledge document.' });
    }
  });

  app.get('/api/games/matches', requireVerifiedSession, (_req, res) => {
    const hub = options.getRealtimeHub?.();
    res.json({ ok: true, matches: hub ? hub.gameEngine.listMatches() : [] });
  });

  app.get('/api/games/history', requireVerifiedSession, async (_req, res) => {
    const rows = await db.select().from(gameMatches).orderBy(desc(gameMatches.createdAt)).limit(25);
    const uidCandidates = rows.flatMap((m) => [
      m.hostUid,
      m.winnerUid || '',
      ...(Array.isArray(m.players) ? m.players.map((p: any) => String(p?.uid || '')) : []),
    ]);
    const uidMap = await mapUidsToPublicIds(uidCandidates);
    res.json({
      ok: true,
      history: rows.map((m) => ({
        ...m,
        hostUid: uidMap[m.hostUid] || m.hostUid,
        winnerUid: m.winnerUid ? (uidMap[m.winnerUid] || m.winnerUid) : null,
        players: Array.isArray(m.players)
          ? m.players.map((p: any) => ({ ...p, uid: uidMap[p.uid] || p.uid }))
          : [],
      })),
    });
  });

  // =========================================================================
  // MASTER UPDATE USER APIs: TITLES CATALOG, GIFT SERVER CONFIG & OG PACKET
  // =========================================================================
  app.get('/api/titles/catalog', requireVerifiedSession, async (_req, res) => {
    try {
      const titles = await listCustomTitlesCatalog({ includeDisabled: false });
      res.json({ ok: true, titles });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load titles catalog.' });
    }
  });

  app.get('/api/gift-server/config', requireVerifiedSession, async (_req, res) => {
    try {
      const config = await getGiftServerConfig();
      res.json({ ok: true, config });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load Gift Server config.' });
    }
  });

  app.get('/api/og-packet/config', requireVerifiedSession, async (_req, res) => {
    try {
      const config = await getOgPacketConfig();
      res.json({ ok: true, config });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load OG Packet config.' });
    }
  });

  app.get('/api/og-packet/packages', requireVerifiedSession, async (_req, res) => {
    try {
      const packages = await listOgPacketPackages({ includeInactive: false });
      res.json({ ok: true, packages });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load OG Packet packages.' });
    }
  });

  app.get('/api/og-packet/bag', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const bag = await getUserOgPacketBag(req.authUser!.uid);
      res.json({ ok: true, bag });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load OG Packet Bag.' });
    }
  });

  app.get('/api/og-packet/history', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const history = await getUserOgPacketHistory(req.authUser!.uid);
      res.json({ ok: true, ...history });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load OG Packet history.' });
    }
  });

  app.get('/api/og-packet/room/:roomId', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const packets = await getRoomActiveOgPackets(String(req.params.roomId || '').trim(), req.authUser!.uid);
      res.json({ ok: true, packets });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load room OG Packets.' });
    }
  });

  app.post('/api/og-packet/redeem-code', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    const rlUser = consumeRateLimit(`ogp_code_user:${req.authUser!.uid}`, 6, 60_000);
    const rlIp = consumeRateLimit(`ogp_code_ip:${req.ip || 'unknown'}`, 12, 60_000);
    if (!rlUser.allowed || !rlIp.allowed) {
      res.status(429).json({ error: 'Too many code attempts. Please wait a minute and try again.' });
      return;
    }
    try {
      const result = await redeemOgPacketByCode({
        code: String(req.body?.code || ''),
        claimerUid: req.authUser!.uid,
      });
      const updatedUser = await getFullUserView(req.authUser!.uid, { bypassCache: true });
      const hub = options.getRealtimeHub?.();
      if (updatedUser && hub) {
        const sanitized = sanitizeUserForClient(updatedUser);
        hub.sendToUser(req.authUser!.uid, { type: 'wallet:updated', coins: updatedUser.coins, user: sanitized });
        hub.sendToUser(req.authUser!.uid, { type: 'user:refresh', user: sanitized });
      }
      if (result.eventRow.roomId) {
        hub?.broadcastToRoom(result.eventRow.roomId, {
          type: 'og_packet:claimed',
          roomId: result.eventRow.roomId,
          packetId: result.eventRow.id,
          packet: result.detail.packet,
          claimerName: req.authUser!.name,
          coinsClaimed: result.coinsClaimed,
        });
      }
      if (result.fullyClaimedNow && result.eventRow.globalNotify) {
        hub?.broadcastAll({ type: 'og_packet:server_clear', packetId: result.eventRow.id });
      }
      res.json({
        ok: true,
        coinsClaimed: result.coinsClaimed,
        alreadyClaimed: result.alreadyClaimed,
        detail: result.detail,
        user: updatedUser ? sanitizeUserForClient(updatedUser) : null,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid or expired OG Packet code.' });
    }
  });

  app.post('/api/og-packet/send', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      await assertUserNotBanned(req.authUser!.uid, ['chat', 'complete']);
      const rawType = String(req.body?.packetType || 'voice_room');
      const packetType = (
        ['personal_chat', 'group_chat', 'voice_room', 'code'].includes(rawType) ? rawType : 'voice_room'
      ) as 'personal_chat' | 'group_chat' | 'voice_room' | 'code';

      const result = await sendOgPacketAtomic({
        senderUid: req.authUser!.uid,
        packetType,
        packageId: String(req.body?.packageId || ''),
        totalQty: Number(req.body?.totalQty || 1),
        distributionMode: req.body?.distributionMode === 'equal' ? 'equal' : 'random',
        blessing: typeof req.body?.blessing === 'string' ? req.body.blessing : undefined,
        coverStyle: req.body?.coverStyle,
        countdownSec: Number(req.body?.countdownSec || 10),
        globalNotify: Boolean(req.body?.globalNotify),
        roomId: typeof req.body?.roomId === 'string' ? req.body.roomId.trim() : undefined,
        targetIdentifier: typeof req.body?.targetUid === 'string' ? req.body.targetUid.trim() : undefined,
        groupId: typeof req.body?.groupId === 'string' ? req.body.groupId.trim() : undefined,
      });

      const hub = options.getRealtimeHub?.();
      hub?.sendToUser(req.authUser!.uid, {
        type: 'og_packet:bag_updated',
        bag: result.bag,
      });

      if (packetType === 'personal_chat' && result.eventRow.targetUid) {
        const threadId = makeDmThreadId(req.authUser!.uid, result.eventRow.targetUid);
        const [savedDm] = await db
          .insert(messages)
          .values({
            scope: 'dm',
            threadId,
            senderUid: req.authUser!.uid,
            recipientUid: result.eventRow.targetUid,
            body: JSON.stringify({ packetId: result.eventRow.id }),
            imageUrl: null,
            kind: 'og_packet',
          })
          .returning();

        const resolvedTarget = await resolveUserByUidOrPublicId(result.eventRow.targetUid);
        const peerPublicId = resolvedTarget?.publicId || result.eventRow.targetUid;
        const dmPayload = {
          ...savedDm,
          body: `🧧 OG Packet · ${formatCompactNumber(Number(result.eventRow.totalCoins))}`,
          replyTo: null,
          deleted: false,
          senderUid: req.authUser!.publicId,
          recipientUid: peerPublicId,
          senderName: req.authUser!.name,
          senderRole: req.authUser!.role,
          senderIsOfficial: isSuperAdminRole(req.authUser!.role),
          senderPublicId: req.authUser!.publicId,
          recipientPublicId: peerPublicId,
          readAt: null,
          status: 'delivered',
          ogPacketMeta: result.cardMeta,
        };
        hub?.sendToUser(req.authUser!.uid, { type: 'dm:message', message: dmPayload });
        hub?.sendToUser(result.eventRow.targetUid, { type: 'dm:message', message: dmPayload });
      } else if (packetType === 'group_chat' && result.eventRow.groupId) {
        const msgResult = await sendGroupMessage({
          groupId: result.eventRow.groupId,
          senderUid: req.authUser!.uid,
          kind: 'og_packet',
          body: `🧧 OG Packet · ${formatCompactNumber(Number(result.eventRow.totalCoins))} (${result.eventRow.totalQty} shares)`,
          metadata: { ogPacket: result.cardMeta },
        });
        for (const m of msgResult.members) {
          hub?.sendToUser(m.userUid, {
            type: 'group:message',
            groupId: result.eventRow.groupId,
            muted: m.muted,
            message: msgResult.message,
          });
        }
      } else if (result.eventRow.roomId) {
        const [savedRoomMsg] = await db
          .insert(messages)
          .values({
            scope: 'room',
            threadId: result.eventRow.roomId,
            senderUid: req.authUser!.uid,
            body: `🧧 Sent ${formatCompactNumber(Number(result.eventRow.totalCoins))} OG Packet (${result.eventRow.totalQty} shares)`,
            imageUrl: null,
            kind: 'og_packet',
          })
          .returning();

        hub?.broadcastToRoom(result.eventRow.roomId, {
          type: 'room:chat',
          roomId: result.eventRow.roomId,
          message: {
            ...savedRoomMsg,
            senderUid: req.authUser!.publicId,
            senderName: req.authUser!.name,
            senderPublicId: req.authUser!.publicId,
            senderPhotoUrl: req.authUser!.photoUrl || null,
            senderRole: req.authUser!.role,
            senderIsOfficial: isAppAdminRole(req.authUser!.role),
            vipLevel: req.authUser!.vipLevel,
            charmLevel: req.authUser!.charmLevel,
            ogPacketMeta: result.cardMeta,
          },
        });
        hub?.broadcastToRoom(result.eventRow.roomId, {
          type: 'og_packet:new',
          roomId: result.eventRow.roomId,
          packet: result.cardMeta,
        });
      }

      if (result.serverBanner) {
        hub?.broadcastAll({
          type: 'og_packet:server_notify',
          banner: result.serverBanner,
        });
      }

      res.json({
        ok: true,
        packet: result.cardMeta,
        serverBanner: result.serverBanner,
        bag: result.bag,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to send OG Packet.' });
    }
  });

  app.get('/api/og-packet/:packetId', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const detail = await getOgPacketDetail(String(req.params.packetId || '').trim(), req.authUser!.uid);
      res.json({ ok: true, detail });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'OG Packet not found.' });
    }
  });

  app.post('/api/og-packet/:packetId/claim', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const packetId = String(req.params.packetId || '').trim();
      const claimRes = await claimOgPacketAtomic({
        packetId,
        claimerUid: req.authUser!.uid,
        redeemCodeAttempt: typeof req.body?.code === 'string' ? req.body.code : undefined,
      });

      const updatedUser = await getFullUserView(req.authUser!.uid, { bypassCache: true });
      const hub = options.getRealtimeHub?.();
      if (updatedUser && hub) {
        const sanitized = sanitizeUserForClient(updatedUser);
        hub.sendToUser(req.authUser!.uid, { type: 'wallet:updated', coins: updatedUser.coins, user: sanitized });
        hub.sendToUser(req.authUser!.uid, { type: 'user:refresh', user: sanitized });
      }

      const evt = claimRes.eventRow;
      if (evt.roomId) {
        hub?.broadcastToRoom(evt.roomId, {
          type: 'og_packet:claimed',
          roomId: evt.roomId,
          packetId: evt.id,
          packet: claimRes.detail.packet,
          claimerName: req.authUser!.name,
          coinsClaimed: claimRes.coinsClaimed,
        });
      }
      if (evt.packetType === 'personal_chat') {
        const pktPublicMeta = claimRes.detail.packet;
        hub?.sendToUser(evt.senderUid, { type: 'og_packet:claimed', packetId: evt.id, packet: pktPublicMeta });
        if (evt.targetUid) {
          hub?.sendToUser(evt.targetUid, { type: 'og_packet:claimed', packetId: evt.id, packet: pktPublicMeta });
        }
      }
      if (evt.packetType === 'group_chat' && evt.groupId) {
        const members = await db
          .select({ userUid: groupMembers.userUid })
          .from(groupMembers)
          .where(and(eq(groupMembers.groupId, evt.groupId), eq(groupMembers.status, 'active')))
          .catch(() => []);
        for (const m of members) {
          hub?.sendToUser(m.userUid, {
            type: 'og_packet:claimed',
            groupId: evt.groupId,
            packetId: evt.id,
            packet: claimRes.detail.packet,
          });
        }
      }
      if (claimRes.fullyClaimedNow && evt.globalNotify) {
        hub?.broadcastAll({ type: 'og_packet:server_clear', packetId: evt.id });
      }

      res.json({
        ok: true,
        coinsClaimed: claimRes.coinsClaimed,
        alreadyClaimed: claimRes.alreadyClaimed,
        detail: claimRes.detail,
        user: updatedUser ? sanitizeUserForClient(updatedUser) : null,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to claim OG Packet.' });
    }
  });

  // OG Packet Coin Rain Multi-Grab Session Endpoints (Voice Room Rain only; Personal/Group/Code untouched)
  app.post('/api/og-packet/:packetId/rain/join', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const packetId = String(req.params.packetId || '').trim();
      const result = await joinOgPacketRainSession({
        packetId,
        userUid: req.authUser!.uid,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to enter OG Packet Rain.' });
    }
  });

  app.post('/api/og-packet/:packetId/rain/grab', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const packetId = String(req.params.packetId || '').trim();
      const grabRes = await grabOgPacketRainDrop({
        packetId,
        userUid: req.authUser!.uid,
      });
      if (grabRes.exhaustedNow) {
        const hub = options.getRealtimeHub?.() || null;
        await finalizeOgPacketRain(packetId, hub).catch(() => {});
      }
      // Strictly never return coin amounts during an active rain!
      res.json({
        ok: true,
        packetId: grabRes.packetId,
        packetsGrabbed: grabRes.packetsGrabbed,
        ended: grabRes.ended,
        throttled: Boolean(grabRes.throttled),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to grab rain packet.' });
    }
  });

  app.get('/api/og-packet/:packetId/rain/summary', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const packetId = String(req.params.packetId || '').trim();
      const hub = options.getRealtimeHub?.() || null;
      const summary = await getOgPacketRainSummary({
        packetId,
        userUid: req.authUser!.uid,
        hub,
      });
      const updatedUser = summary.completed
        ? await getFullUserView(req.authUser!.uid, { bypassCache: true }).catch(() => null)
        : null;
      res.json({
        ...summary,
        user: updatedUser ? sanitizeUserForClient(updatedUser) : null,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to load OG Packet Rain summary.' });
    }
  });

  // Complete Advanced Family System routes (reuses existing PostgreSQL family tables)
  app.get('/api/family/config', requireVerifiedSession, async (_req, res) => {
    try {
      const config = await getPublicFamilyConfig();
      res.json({ ok: true, config });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to load family config.' });
    }
  });

  app.get('/api/family/me', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const state = await getMyFamilyState(req.authUser!.uid);
      res.json({ ok: true, ...state });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to load family state.' });
    }
  });

  app.get('/api/family/list', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const excludeMine = req.query.excludeMine === '1' || req.query.excludeMine === 'true';
      let excludeId: string | undefined;
      if (excludeMine) {
        const state = await getMyFamilyState(req.authUser!.uid);
        excludeId = state.family?.id;
      }
      const list = await listPublicFamilies(q, excludeId);
      res.json({ ok: true, families: list });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to list families.' });
    }
  });

  app.post('/api/family/create', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await createFamilyAtomic({
        creatorUid: req.authUser!.uid,
        creatorName: req.authUser!.name || 'Player',
        name: String(req.body?.name || ''),
        sign: typeof req.body?.sign === 'string' ? req.body.sign : 'OGFAM',
        intro: typeof req.body?.intro === 'string' ? req.body.intro : undefined,
        logoUrl: typeof req.body?.logoUrl === 'string' ? req.body.logoUrl : undefined,
      });
      res.json({ ...result, ok: true });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to create family.' });
    }
  });

  app.post('/api/family/join', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const familyId = String(req.body?.familyId || '').trim();
      if (!familyId) {
        res.status(400).json({ ok: false, error: 'Family ID is required.' });
        return;
      }
      const result = await joinFamilyAtomic(
        req.authUser!.uid,
        req.authUser!.name || 'Player',
        familyId,
        typeof req.body?.message === 'string' ? req.body.message : undefined
      );
      res.json({ ...result, ok: true });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to join family.' });
    }
  });

  app.post('/api/family/leave', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await leaveFamilyAtomic(req.authUser!.uid, req.authUser!.name || 'Player');
      res.json({ ...result, ok: true });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to leave family.' });
    }
  });

  app.post('/api/family/level-up', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await levelUpFamilyAtomic(req.authUser!.uid, req.authUser!.name || 'Player');
      res.json({ ...result, ok: true });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to level up family.' });
    }
  });

  app.post('/api/family/level-chest/claim', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const level = Math.max(1, Math.floor(Number(req.body?.level || 0)));
      const result = await claimLevelChestAtomic(req.authUser!.uid, level);
      res.json({ ...result, ok: true });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to claim level chest.' });
    }
  });

  app.post('/api/family/donate', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await donateToFamilyAtomic({
        userUid: req.authUser!.uid,
        userName: req.authUser!.name || 'Player',
        coins: Number(req.body?.coins || 0),
        idempotencyKey: typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey : undefined,
      });
      const fid = await getFamilyIdForUser(req.authUser!.uid);
      if (fid) options.getRealtimeHub?.()?.broadcastAll({ type: 'family:updated', familyId: fid, event: 'donation' });
      res.json({ ...result, ok: true });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to donate to family.' });
    }
  });

  app.post('/api/family/gacha', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await rollFamilyGachaAtomic({
        userUid: req.authUser!.uid,
        userName: req.authUser!.name || 'Player',
        count: req.body?.count === 10 ? 10 : 1,
        useCoins: Boolean(req.body?.useCoins),
      });
      res.json({ ...result, ok: true });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to roll family gacha.' });
    }
  });

  app.post('/api/family/steal/buy', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await buyStealAttemptsAtomic(req.authUser!.uid, Number(req.body?.count || 1));
      res.json({ ...result, ok: true });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to purchase steal attempts.' });
    }
  });

  app.post('/api/family/steal', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const targetFamilyId = String(req.body?.targetFamilyId || '').trim();
      if (!targetFamilyId) {
        res.status(400).json({ ok: false, error: 'Target family ID is required.' });
        return;
      }
      const result = await stealFromFamilyAtomic({
        attackerUid: req.authUser!.uid,
        attackerName: req.authUser!.name || 'Player',
        targetFamilyId,
        attempts: Number(req.body?.attempts || 1),
      });
      res.json({ ...result, ok: true });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Steal failed.' });
    }
  });

  app.post('/api/family/chests/claim', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await claimFamilyChestAtomic(req.authUser!.uid, String(req.body?.chestTier || ''));
      res.json({ ...result, ok: true });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to claim chest.' });
    }
  });

  app.post('/api/family/tasks/claim', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await claimFamilyTaskAtomic(req.authUser!.uid, String(req.body?.taskId || ''));
      res.json({ ...result, ok: true });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to claim task.' });
    }
  });

  app.post('/api/family/tasks/milestone/claim', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await claimDailyMilestoneChestAtomic(req.authUser!.uid, Number(req.body?.milestoneExp || 0));
      res.json({ ...result, ok: true });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to claim daily chest.' });
    }
  });

  app.patch('/api/family/manage', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const updated = await updateFamilySettingsAtomic(req.authUser!.uid, req.authUser!.name || 'Player', req.body || {});
      options.getRealtimeHub?.()?.broadcastAll({ type: 'family:updated', familyId: updated.id, event: 'settings' });
      res.json({ ok: true, family: updated });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to update family settings.' });
    }
  });

  app.get('/api/family/applications', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const applications = await listFamilyApplications(req.authUser!.uid);
      res.json({ ok: true, applications });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to load applications.' });
    }
  });

  app.post('/api/family/applications/:id/review', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const appId = Math.floor(Number(req.params.id || 0));
      const action = req.body?.action === 'accept' ? 'accept' : 'reject';
      const fid = await getFamilyIdForUser(req.authUser!.uid);
      const result = await reviewFamilyApplicationAtomic(req.authUser!.uid, req.authUser!.name || 'Player', appId, action);
      if (fid) options.getRealtimeHub?.()?.broadcastAll({ type: 'family:updated', familyId: fid, event: 'application' });
      res.json({ ...result, ok: true });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to review application.' });
    }
  });

  app.post('/api/family/members/:uid/role', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const allowed: FamilyRole[] = ['leader', 'deputy_leader', 'elder', 'member'];
      const role = String(req.body?.role || '') as FamilyRole;
      if (!allowed.includes(role)) {
        res.status(400).json({ ok: false, error: 'Invalid role.' });
        return;
      }
      const fid = await getFamilyIdForUser(req.authUser!.uid);
      const result = await changeFamilyMemberRoleAtomic(req.authUser!.uid, req.authUser!.name || 'Player', String(req.params.uid || ''), role);
      if (fid) options.getRealtimeHub?.()?.broadcastAll({ type: 'family:updated', familyId: fid, event: 'role' });
      res.json({ ...result, ok: true });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to change member role.' });
    }
  });

  app.post('/api/family/members/:uid/kick', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const fid = await getFamilyIdForUser(req.authUser!.uid);
      const targetUid = String(req.params.uid || '');
      const result = await kickFamilyMemberAtomic(req.authUser!.uid, req.authUser!.name || 'Player', targetUid);
      if (fid) options.getRealtimeHub?.()?.broadcastAll({ type: 'family:updated', familyId: fid, event: 'kick', targetUid });
      res.json({ ...result, ok: true });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to remove member.' });
    }
  });

  app.get('/api/family/chat-summary', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const summary = await getFamilyChatSummary(req.authUser!.uid);
      res.json({ ok: true, summary });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to load family chat summary.' });
    }
  });

  app.get('/api/family/messages', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const state = await getMyFamilyState(req.authUser!.uid);
      if (!state.family) {
        res.status(403).json({ ok: false, error: 'You are not a member of any family.', messages: [] });
        return;
      }
      const rows = await listFamilyMessages(state.family.id);
      res.json({ ok: true, messages: rows, family: state.family, membership: state.membership, members: state.members });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to load family messages.' });
    }
  });

  app.post('/api/family/messages', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const kindRaw = String(req.body?.kind || 'text');
      const kind: 'text' | 'image' | 'voice' =
        kindRaw === 'image' ? 'image' : kindRaw === 'voice' ? 'voice' : 'text';
      const msg = await postFamilyMessage({
        userUid: req.authUser!.uid,
        userName: req.authUser!.name || 'Player',
        userAvatar: req.authUser!.photoUrl || null,
        vipLevel: Number(req.authUser!.vipLevel || 0),
        kind,
        body: String(req.body?.body || ''),
        imageUrl: typeof req.body?.imageUrl === 'string' ? req.body.imageUrl : null,
      });
      options.getRealtimeHub?.()?.broadcastAll({ type: 'family:updated', familyId: msg.familyId, event: 'message' });
      res.json({ ok: true, message: msg });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to post message.' });
    }
  });

  app.post('/api/family/chat/gift', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await sendFamilyChatGiftAtomic({
        senderUid: req.authUser!.uid,
        senderName: req.authUser!.name || 'Player',
        senderAvatar: req.authUser!.photoUrl || null,
        senderVipLevel: Number(req.authUser!.vipLevel || 0),
        receiverUid: String(req.body?.receiverUid || req.authUser!.uid),
        giftId: String(req.body?.giftId || ''),
        quantity: Number(req.body?.quantity || 1),
      });
      if (result.msg?.familyId) {
        options.getRealtimeHub?.()?.broadcastAll({ type: 'family:updated', familyId: result.msg.familyId, event: 'gift' });
      }
      res.json({ ...result, ok: true });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to send family gift.' });
    }
  });

  app.get('/api/family/news', requireVerifiedSession, async (req: AuthenticatedRequest, res) => {
    try {
      const scope = req.query.scope === 'family' ? 'family' : 'world';
      let familyId: string | undefined;
      if (scope === 'family') {
        const state = await getMyFamilyState(req.authUser!.uid);
        familyId = state.family?.id;
      }
      const data = await listFamilyNews(scope, familyId);
      res.json({ ok: true, ...data });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to load family news.' });
    }
  });

  // Super Admin Family Management & Audit Log
  app.get('/api/admin/families', requireAdmin, async (_req, res) => {
    try {
      const rows = await db
        .select()
        .from(families)
        .orderBy(desc(families.totalActivity))
        .limit(150);
      res.json({ ok: true, families: rows });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to list families.' });
    }
  });

  app.get('/api/admin/family/config', requireAdmin, async (_req, res) => {
    try {
      const config = await getFamilySystemConfig();
      res.json({ ok: true, config });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to load family config.' });
    }
  });

  app.put('/api/admin/family/config', requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const config = await updateFamilySystemConfig(
        req.body || {},
        req.authUser!.uid,
        req.authUser!.name || 'Super Admin'
      );
      res.json({ ok: true, config });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to save family config.' });
    }
  });

  app.post('/api/admin/family/events', requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const event = await publishOfficialFamilyEvent({
        title: String(req.body?.title || ''),
        body: String(req.body?.body || ''),
        actorUid: req.authUser!.uid,
        actorName: req.authUser!.name || 'Super Admin',
      });
      res.json({ ok: true, event });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to publish official event.' });
    }
  });

  app.post('/api/admin/families/:id/status', requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const status = req.body?.status === 'suspended' ? 'suspended' : 'active';
      const family = await suspendOrRestoreFamily(
        String(req.params.id || ''),
        status,
        req.authUser!.uid,
        req.authUser!.name || 'Super Admin',
        typeof req.body?.reason === 'string' ? req.body.reason : undefined
      );
      res.json({ ok: true, family });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to update family status.' });
    }
  });

  // Chest & Gacha Admin routes removed per policy; return clean 410 Gone JSON
  app.use('/api/rewards/admin', (_req, res) => {
    res.status(410).json({ ok: false, error: 'Chest & Gacha admin management has been removed.' });
  });

  // Mount Rewards Showcase Router
  app.use(
    '/api/rewards',
    createChestGachaRouter({
      requireAuth: requireVerifiedSession,
      getRealtimeHub: options.getRealtimeHub,
    })
  );

  // Mount Admin RBAC Router
  app.use(
    '/api/admin',
    createAdminRouter({
      requireAuth: requireVerifiedSession,
      getRealtimeHub: options.getRealtimeHub,
      invalidateCatalogCache: () => {
        sharedCatalogCache = null;
        sharedCatalogInFlight = null;
      },
      getHttpMetrics,
    })
  );

  // Guard all remaining /api/*
  app.use('/api', requireVerifiedSession, (_req, res) => {
    res.status(404).json({ ok: false, error: 'API endpoint not found.' });
  });

  // Global Express error handler: always return structured JSON for API errors & malformed payloads
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const status =
      typeof (err as { status?: number })?.status === 'number'
        ? (err as { status: number }).status
        : typeof (err as { statusCode?: number })?.statusCode === 'number'
          ? (err as { statusCode: number }).statusCode
          : 500;
    const isJsonSyntaxErr =
      err instanceof SyntaxError &&
      (status === 400 || 'body' in (err as unknown as Record<string, unknown>));
    const safeStatus = isJsonSyntaxErr ? 400 : status >= 400 && status < 600 ? status : 500;
    if (safeStatus >= 500) {
      console.error(`[API Error] ${req.method} ${req.originalUrl}:`, err);
    }
    res.status(safeStatus).json({
      ok: false,
      error: isJsonSyntaxErr
        ? 'Invalid JSON request payload.'
        : safeStatus >= 500
          ? 'Internal server error.'
          : err instanceof Error
            ? err.message
            : 'Request failed.',
    });
  });

  return app;
}

async function startServer() {
  let realtimeHub: RealtimeHub | null = null;
  let invalidateRoomsCache: (() => void) | null = null;
  const app = createApp({
    getRealtimeHub: () => realtimeHub,
    registerRoomsCacheInvalidator: (fn) => {
      invalidateRoomsCache = fn;
    },
  });
  const server = http.createServer(app);

  realtimeHub = new RealtimeHub(server, authenticateWebSocketRequest, {
    onRoomsMutated: () => invalidateRoomsCache?.(),
    onSyncVoicePermission: (roomId, userUid, canPublish) => {
      void voiceInfra.syncParticipantPermission(roomId, userUid, canPublish);
    },
    onRemoveVoiceParticipant: (roomId, userUid) => {
      void voiceInfra.removeParticipantFromRoom(roomId, userUid);
    },
  });

  const devPublicAssetsRoot = path.resolve(process.cwd(), 'public', 'assets');
  const prodDistCandidate =
    [
      path.resolve(process.cwd(), 'dist'),
      path.join(__dirname, 'dist'),
      path.join(__dirname, '../dist'),
    ].find((p) => fs.existsSync(path.join(p, 'index.html'))) || path.resolve(process.cwd(), 'dist');

  const isRunningCompiledBundle = path.basename(__dirname) === 'dist-server';
  const hasBuiltDist = fs.existsSync(path.join(prodDistCandidate, 'index.html'));
  const useProdStatic =
    isRunningCompiledBundle ||
    process.env.NODE_ENV === 'production' ||
    (process.env.DISABLE_HMR === 'true' && hasBuiltDist);
  const assetsFallbackRoot = useProdStatic
    ? path.join(prodDistCandidate, 'assets')
    : devPublicAssetsRoot;

  // Rewrite legacy /assets/family/* (for preserved Chest & Gacha DB URLs) and /assets/*.(png|jpg|jpeg|gif) -> .webp
  const legacyChestImageMap: Record<string, string> = {
    'family/gacha_crystal': '/chests/gacha_crystal.webp',
    'family/open_chest': '/chests/open_chest.webp',
    'family/donation_chest': '/chests/donation_chest.webp',
    'family/create_pedestal': '/chests/chest_3_opened.webp',
    'family/discover_banner': '/chests/chest_2_opened.webp',
    'family/steal_hero': '/chests/chest_1_locked.webp',
  };
  app.use('/assets', (req, _res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD') {
      const cleanRel = req.path.replace(/^\/+/, '');
      const baseNoExt = cleanRel.replace(/\.(png|jpe?g|gif|webp)$/i, '');
      const mappedChestPath = legacyChestImageMap[baseNoExt];
      if (mappedChestPath) {
        req.url = mappedChestPath;
      } else if (/\.(png|jpe?g|gif)$/i.test(req.path)) {
        const webpRel = cleanRel.replace(/\.(png|jpe?g|gif)$/i, '.webp');
        const webpAbs = path.join(assetsFallbackRoot, webpRel);
        if (webpAbs.startsWith(assetsFallbackRoot) && fs.existsSync(webpAbs)) {
          req.url = req.url.replace(/\.(png|jpe?g|gif)(\?.*)?$/i, '.webp$2');
        }
      }
    }
    next();
  });

  if (!useProdStatic) {
    app.use(
      '/assets',
      express.static(devPublicAssetsRoot, {
        maxAge: '1d',
        fallthrough: true,
      })
    );
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = prodDistCandidate;
    app.use(
      '/assets',
      express.static(path.join(distPath, 'assets'), {
        maxAge: '365d',
        immutable: true,
        fallthrough: true,
      })
    );
    if (fs.existsSync(devPublicAssetsRoot)) {
      app.use(
        '/assets',
        express.static(devPublicAssetsRoot, {
          maxAge: '1d',
          fallthrough: true,
        })
      );
    }
    app.use('/assets', (_req, res) => {
      res.status(404).end();
    });
    app.use(
      express.static(distPath, {
        index: false,
        maxAge: '1d',
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  let shuttingDown = false;
  let weddingTickTimer: ReturnType<typeof setInterval> | null = null;
  let ogPacketTickTimer: ReturnType<typeof setInterval> | null = null;
  let hourlySweepTimer: ReturnType<typeof setInterval> | null = null;

  // Listen immediately so Cloud Run startup/health checks pass without waiting on background DB sweeps
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`OG VELOCITY server listening on http://0.0.0.0:${PORT}`);
    void (async () => {
      await ensureDatabaseSchemaReady().catch((err) => {
        console.error('Schema readiness startup warning:', err);
      });
      await ensureNumericPublicIdsMigrated().catch((err) => {
        console.error('Public ID startup migration warning:', err);
      });
      await ensureSeedData().catch((err) => {
        console.error('Seed data initialization warning:', err);
      });
      await ensureOfficialRoomsSecurityState().catch((err) => {
        console.error('Official rooms security state initialization warning:', err);
      });
      await ensureWeddingTableReady().catch((err) => {
        console.error('Wedding bookings table initialization warning:', err);
      });
      await ensureUpgradeTablesAndSeed().catch((err) => {
        console.error('Upgrade tables initialization warning:', err);
      });
      await ensureChestsAndRelationshipTables().catch((err) => {
        console.error('Chests & relationship tables startup warning:', err);
      });
      await ensureCpCoupleTables().catch((err) => {
        console.error('CP Couple tables startup warning:', err);
      });
      await ensureMasterUpdateTablesAndSeeds().catch((err) => {
        console.error('Master update tables startup warning:', err);
      });
      await runVipDecaySweep().catch((err) => {
        console.error('Initial VIP decay sweep warning:', err);
      });
    })();
    weddingTickTimer = setInterval(() => {
      if (shuttingDown) return;
      void tickWeddingLifecycle(realtimeHub).catch((err) => {
        if (shuttingDown || isTransientPgConnectionError(err)) return;
        console.error('Wedding lifecycle tick error:', err);
      });
    }, 15_000);
    weddingTickTimer.unref();
    ogPacketTickTimer = setInterval(() => {
      if (shuttingDown) return;
      void runOgPacketLifecycleTick(realtimeHub).catch((err) => {
        if (shuttingDown || isTransientPgConnectionError(err)) return;
        console.error('OG Packet lifecycle tick error:', err);
      });
    }, 2_000);
    ogPacketTickTimer.unref();
    hourlySweepTimer = setInterval(() => {
      if (shuttingDown) return;
      void runVipDecaySweep().catch((err) => {
        if (shuttingDown || isTransientPgConnectionError(err)) return;
        console.error('Scheduled VIP decay sweep error:', err);
      });
      void db
        .delete(userSessions)
        .where(lt(userSessions.expiresAt, Date.now()))
        .catch(() => {});
    }, 3_600_000);
    hourlySweepTimer.unref();
  });

  // Graceful container shutdown (Docker SIGTERM / SIGINT)
  const gracefulShutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    if (weddingTickTimer) {
      clearInterval(weddingTickTimer);
      weddingTickTimer = null;
    }
    if (ogPacketTickTimer) {
      clearInterval(ogPacketTickTimer);
      ogPacketTickTimer = null;
    }
    if (hourlySweepTimer) {
      clearInterval(hourlySweepTimer);
      hourlySweepTimer = null;
    }
    console.log(`[Shutdown] Received ${signal}. Closing HTTP, WebSocket, Redis, and PostgreSQL connections...`);
    const forceTimer = setTimeout(() => {
      console.error('[Shutdown] Forced exit after 10s grace timeout.');
      process.exit(1);
    }, 10_000);
    forceTimer.unref?.();

    realtimeHub?.shutdown();
    voiceInfra.shutdown();
    redisBus.shutdown();
    systemMonitor.shutdown();
    server.close(() => {
      void pool
        .end()
        .catch(() => {})
        .finally(() => {
          clearTimeout(forceTimer);
          process.exit(0);
        });
    });
  };
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMainModule) {
  startServer();
}
