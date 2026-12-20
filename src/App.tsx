import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Check, Gamepad2, Headphones, Lock, Power, ShieldAlert, Sparkles, Trophy, WifiOff, X } from 'lucide-react';
import { getRedirectResult, onAuthStateChanged, onIdTokenChanged, type Auth, type User } from '@firebase/auth';
import { AuthScreen, mapFirebaseAuthError, type AuthErrorInfo, type VerifiedLoginPayload } from './components/AuthScreen';
import {
  auth,
  firebasePersistenceReady,
  getAllAuthInstances,
  resolveAuthForCurrentDomain,
  signOutAllFirebaseInstances,
  signOutOtherFirebaseInstances,
} from './firebase';
import { BottomNav } from './components/BottomNav';
import { HomeHub } from './components/HomeHub';
import type { MeViewMode } from './components/MeProfileShop';
import { ProfileSetupScreen } from './components/ProfileSetupScreen';
import {
  ServerNotificationBanner,
  type GiftServerBannerPayload,
  type UnifiedServerNotification,
} from './components/ServerNotificationBanner';
import { OgPacketRainCompletedModal } from './components/OgPacketSystem';
import {
  CpAcceptedCelebrationModal,
  type CpAcceptedCelebrationData,
} from './components/CpAcceptedCelebrationModal';
import { normalizeRoomBgThemeId } from './data/roomBackgroundAssets';
import type { ActivePaymentOrderPayload } from './components/UpiPaymentModal';
import type { RoomContributionBuckets, VipEntryShowcase } from './components/VoiceRoomStage';
import {
  apiFetch,
  clearApiResponseCache,
  isRateLimitActive,
  markRateLimited,
  parseRetryAfterMs,
  setApiAuthToken,
} from './utils/apiClient';
import { resolveAssetUrl } from './utils/assetUrl';
import { playIncomingChatSound, primeChatAudio } from './utils/chatSound';
import { lazyWithRetry } from './utils/lazyWithRetry';

const CreateRoomModal = lazyWithRetry(() =>
  import('./components/CreateRoomModal').then((m) => ({ default: m.CreateRoomModal }))
);
const MusicLibraryModal = lazyWithRetry(() =>
  import('./components/MusicLibraryModal').then((m) => ({ default: m.MusicLibraryModal }))
);
const UpiPaymentModal = lazyWithRetry(() =>
  import('./components/UpiPaymentModal').then((m) => ({ default: m.UpiPaymentModal }))
);
const UserProfileModal = lazyWithRetry(() =>
  import('./components/UserProfileModal').then((m) => ({ default: m.UserProfileModal }))
);
const VipPrivilegesModal = lazyWithRetry(() =>
  import('./components/VipPrivilegesModal').then((m) => ({ default: m.VipPrivilegesModal }))
);

const AdminPanel = lazyWithRetry(() =>
  import('./components/AdminPanel').then((m) => ({ default: m.AdminPanel }))
);
const ChatSection = lazyWithRetry(() =>
  import('./components/ChatSection').then((m) => ({ default: m.ChatSection }))
);
const DiscoverSection = lazyWithRetry(() =>
  import('./components/DiscoverSection').then((m) => ({ default: m.DiscoverSection }))
);
const FamilySystem = lazyWithRetry(() =>
  import('./components/FamilySystem').then((m) => ({ default: m.FamilySystem }))
);
const MeProfileShop = lazyWithRetry(() =>
  import('./components/MeProfileShop').then((m) => ({ default: m.MeProfileShop }))
);
const VoiceRoomStage = lazyWithRetry(() =>
  import('./components/VoiceRoomStage').then((m) => ({ default: m.VoiceRoomStage }))
);
import {
  COIN_PACKAGES,
  INITIAL_DAILY_TASKS,
  INITIAL_ROOM_TASKS,
  ROOM_BACKGROUND_THEMES,
  SHOP_ITEMS,
  USER_PROFILE,
  VIP_PLANS,
  VIRTUAL_GIFTS,
  getAdminSlotCount,
  getCharmLevelInfo,
  getCpLevelInfo,
  getRoomBackgroundRequiredLevel,
  getRoomNextExp,
  getVipNameColor,
  isOfficialAppAdminRole,
  isRoomBackgroundUnlocked,
  registerCustomProfileFrameImage,
  setDynamicShopItemsCache,
} from './data/zayroData';
import { AmbientCanvas } from './graphics/AmbientCanvas';
import { GiftArtwork } from './graphics/GiftArtwork';
import { GiftStageCanvas } from './graphics/GiftStageCanvas';
import { OfficialBadge } from './graphics/SpriteArtwork';
import { DailyLoginRewardModal } from './components/DailyLoginRewardModal';
import type {
  AccountBanLockState,
  AccountRole,
  ActiveGiftEvent,
  AppConfig,
  AppThemeConfig,
  AuthProvider,
  AvatarConfig,
  BackendEventRecord,
  BackendNotificationRecord,
  BackendOrderRecord,
  BackendWalletTx,
  BigGiftGlobalBanner,
  BlockedUserRecord,
  ChatMessageItem,
  ChatMessageReplyQuote,
  ChatThread,
  ClosedRoomNotice,
  CpRequest,
  CustomGiftSubmission,
  DailyLoginStatus,
  DailyTaskItem,
  EmoteCatalogItem,
  EmoteMotion,
  FriendRecord,
  GrandOfferPackage,
  GuardRankEntry,
  HomeBannerSlide,
  MicRequest,
  MomentPost,
  AnimatedSeatStyleRecord,
  CuratedRoomBackgroundRecord,
  NavSection,
  OgPacketBagItem,
  OgPacketChatCardMeta,
  OgPacketRainCompletedEvent,
  OgPacketServerBannerEvent,
  OgPacketTop5Entry,
  OnlineMemberSummary,
  ProfileAnimationItem,
  PublicUserProfile,
  ReferralSummary,
  RelationshipTagKey,
  RelationshipTagSummary,
  RoomEntryEffectEvent,
  RoomLevelBenefitConfig,
  RoomLevelConfigRecord,
  RoomLevelUpEvent,
  RoomListener,
  RoomMusicState,
  RoomSettingsConfig,
  RoomTaskItem,
  SeatInviteNotice,
  ShopCategory,
  ShopItem,
  TasksResetMeta,
  UserCustomTitle,
  UserMusicTrack,
  UserProfileAnimationRecord,
  VipDecayConfig,
  VipFeatureUnlocksConfig,
  VipLevelConfig,
  VipPointLedgerRecord,
  VipServerNotificationEvent,
  VipSubscriptionHistoryRecord,
  VirtualGift,
  VoiceRoom,
} from './types';
import {
  resetFirestoreSyncCaches,
  syncGiftTransactionToFirestore,
  syncOwnFirestorePresenceAndProfile,
  syncOwnOfficialAdminFrameInFirestore,
  syncVoiceRoomPointsToFirestore,
  syncVoiceRoomSeatToFirestore,
  syncVoiceRoomStateToFirestore,
} from './utils/firestoreSync';
import { formatCompactNumber } from './utils/numberFormat';
import { ogRealtime } from './utils/realtimeClient';
import { soundFx } from './utils/soundFx';

const ADMIN_ROLES = new Set<AccountRole>(['support_staff', 'moderator', 'admin', 'super_admin']);
const ADMIN_PANEL_ACCESS_ROLES = new Set<AccountRole>([
  'support_staff',
  'moderator',
  'game_admin',
  'content_gift_admin',
  'admin',
  'super_admin',
]);
const DEFAULT_ROOM_CLOSED_MESSAGE =
  'This room has been closed because the Owner and Admin are no longer present.';

function extractRequestedRoomIdFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const qRoom = params.get('room')?.trim();
  if (qRoom) return qRoom;
  const pathMatch = window.location.pathname.match(/^\/rooms\/([^/]+)/);
  if (pathMatch?.[1]) {
    try {
      return decodeURIComponent(pathMatch[1]).trim() || null;
    } catch {
      return pathMatch[1].trim() || null;
    }
  }
  return null;
}

interface BackendRoomSummary {
  id: string;
  roomCode: string;
  title: string;
  topic?: string;
  category: string;
  ownerUid: string;
  hostName: string;
  ownerPhotoUrl?: string | null;
  ownerEquippedFrameId?: string | null;
  ownerIsOfficialAdmin?: boolean;
  coOwnerUids?: string[];
  maxCoOwners?: number;
  adminUids?: string[];
  memberUids?: string[];
  isOfficial?: boolean;
  seatCapacity?: number;
  roomLevel?: number;
  roomXp?: number;
  bgThemeId?: string;
  bgUrl?: string | null;
  dpUrl?: string | null;
  animatedSeatId?: string | null;
  isLocked?: boolean;
  lockedSeats?: number[];
  mutedSeats?: number[];
  roomSettings?: RoomSettingsConfig;
  onlineCount?: number;
  hasActiveGame?: boolean;
  status?: 'active' | 'closed';
  closedReason?: string | null;
}

function normalizeMicRequests(raw: unknown): MicRequest[] {
  if (!Array.isArray(raw)) return [];
  const out: MicRequest[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const userId = String(r.userId || r.userUid || r.publicId || '').trim();
    if (!userId) continue;
    out.push({
      requestId: typeof r.requestId === 'string' ? r.requestId : undefined,
      userId,
      publicId: typeof r.publicId === 'string' ? r.publicId : userId,
      name: String(r.name || 'Guest'),
      photoUrl: typeof r.photoUrl === 'string' ? r.photoUrl : null,
      vipLevel: Number(r.vipLevel ?? 0),
      preferredSeatIndex:
        typeof r.preferredSeatIndex === 'number' && Number.isInteger(r.preferredSeatIndex)
          ? r.preferredSeatIndex
          : null,
      requestedAt: String(r.requestedAt || new Date().toISOString()),
    });
  }
  return out;
}

function mapBackendRoomToVoiceRoom(
  br: BackendRoomSummary,
  currentUid: string,
  existing?: VoiceRoom
): VoiceRoom {
  const roomLevelVal = Number(br.roomLevel ?? 1);
  const capacity =
    br.isOfficial
      ? 15
      : roomLevelVal >= 10
        ? 15
        : br.seatCapacity && [10, 15].includes(br.seatCapacity)
          ? br.seatCapacity
          : 10;
  const lockedSeatsList = Array.isArray(br.lockedSeats)
    ? br.lockedSeats.map(Number).filter((n) => Number.isInteger(n) && n > 0)
    : existing?.lockedSeats ?? [];
  const lockedSet = new Set(lockedSeatsList);
  const rawMutedSeats = Array.isArray(br.mutedSeats)
    ? br.mutedSeats
    : Array.isArray(br.roomSettings?.mutedSeats)
      ? br.roomSettings.mutedSeats
      : existing?.mutedSeats ?? [];
  const mutedSeatsList = rawMutedSeats.map(Number).filter((n) => Number.isInteger(n) && n > 0);
  const mutedSeatSet = new Set(mutedSeatsList);
  const existingByIdx = new Map((existing?.seats ?? []).map((s) => [s.seatIndex, s]));
  const baseSeats = Array.from({ length: capacity }, (_, i) => {
    const prevSeat = existingByIdx.get(i);
    if (prevSeat) return prevSeat;
    return {
      seatIndex: i,
      occupant: null,
      role: 'empty' as const,
      isMuted: false,
      isSeatMuted: false,
      isLocked: false,
      isSpeaking: false,
      audioLevel: 0,
      giftScore: 0,
    };
  });
  const existingSeats = baseSeats.map((s) => ({
    ...s,
    isLocked: s.seatIndex > 0 && lockedSet.has(s.seatIndex),
    isSeatMuted: s.seatIndex > 0 && mutedSeatSet.has(s.seatIndex),
  }));
  const foundTheme = ROOM_BACKGROUND_THEMES.find((t) => t.id === br.bgThemeId);
  const rawSettings = br.roomSettings ?? existing?.roomSettings;
  const ptsSource = rawSettings?.userPtsByUid ?? rawSettings?.userRoomPts;
  const normalizedSettings = rawSettings
    ? {
        ...rawSettings,
        userPtsByUid: ptsSource ?? rawSettings.userPtsByUid,
        roomTotalPts:
          rawSettings.roomTotalPts ??
          (ptsSource
            ? Object.values(ptsSource).reduce((sum, n) => sum + Number(n || 0), 0)
            : 0),
      }
    : undefined;
  const coOwnerUids = Array.isArray(br.coOwnerUids)
    ? br.coOwnerUids
    : Array.isArray(rawSettings?.coOwnerUids)
      ? rawSettings.coOwnerUids
      : existing?.coOwnerUids ?? [];
  const memberUids = Array.isArray(br.memberUids)
    ? br.memberUids
    : Array.isArray(rawSettings?.memberUids)
      ? rawSettings.memberUids
      : existing?.memberUids ?? [br.ownerUid];
  const computedMaxCoOwners =
    typeof br.maxCoOwners === 'number'
      ? br.maxCoOwners
      : roomLevelVal >= 29
        ? 6
        : roomLevelVal >= 25
          ? 5
          : roomLevelVal >= 21
            ? 4
            : roomLevelVal >= 15
              ? 3
              : roomLevelVal >= 7
                ? 2
                : roomLevelVal >= 5
                  ? 1
                  : 0;
  return {
    id: br.id,
    uid: br.roomCode || br.id,
    title: br.title,
    topic: br.topic || 'Live Voice Sanctuary',
    category: (br.category as VoiceRoom['category']) || 'Popular',
    tags: [br.category || 'Voice'],
    hostName: br.hostName,
    ownerUid: br.ownerUid,
    ownerPhotoUrl: br.ownerPhotoUrl ?? existing?.ownerPhotoUrl ?? null,
    ownerEquippedFrameId: br.ownerEquippedFrameId ?? existing?.ownerEquippedFrameId ?? null,
    ownerIsOfficialAdmin: br.ownerIsOfficialAdmin ?? existing?.ownerIsOfficialAdmin ?? false,
    coOwnerUids,
    maxCoOwners: computedMaxCoOwners,
    adminUids: Array.isArray(br.adminUids) ? br.adminUids : [],
    memberUids,
    dpUrl: br.dpUrl || existing?.dpUrl || undefined,
    isOfficial: Boolean(br.isOfficial),
    isUserCreated: !br.isOfficial && br.ownerUid === currentUid,
    roomType: 'voice',
    level: roomLevelVal,
    xp: Number(br.roomXp ?? 0),
    listenerCount:
      br.onlineCount !== undefined && br.onlineCount !== null
        ? Math.max(0, Number(br.onlineCount))
        : (existing?.listenerCount ?? existing?.listeners?.length ?? 0),
    ambiance: foundTheme?.ambiance ?? 'saffron',
    bgThemeId: normalizeRoomBgThemeId(br.bgThemeId),
    bgUrl: br.bgUrl || undefined,
    animatedSeatId: br.animatedSeatId ?? existing?.animatedSeatId ?? null,
    isRoomLocked: Boolean(br.isLocked),
    roomSettings: normalizedSettings,
    hasActiveGame: br.hasActiveGame !== undefined ? Boolean(br.hasActiveGame) : existing?.hasActiveGame ?? false,
    status: br.status || 'active',
    closedReason: br.closedReason || null,
    lockedSeats: lockedSeatsList,
    mutedSeats: mutedSeatsList,
    seats: existingSeats,
    coinsSpentByUid: existing?.coinsSpentByUid ?? {},
    listeners: existing?.listeners ?? [],
    micRequests: existing?.micRequests ?? [],
    messages: existing?.messages ?? [],
    giftCountsByGiftId: existing?.giftCountsByGiftId,
    pkState: existing?.pkState,
  };
}

function sortChatThreadsNewestFirst(list: ChatThread[]): ChatThread[] {
  return [...list].sort((a, b) => {
    const aPinned = a.isOfficialPinned ? 1 : 0;
    const bPinned = b.isOfficialPinned ? 1 : 0;
    if (aPinned !== bPinned) return bPinned - aPinned;
    const aTs = a.lastMessageAt ? Date.parse(a.lastMessageAt) : 0;
    const bTs = b.lastMessageAt ? Date.parse(b.lastMessageAt) : 0;
    if (aTs !== bTs) return bTs - aTs;
    if (a.unread !== b.unread) return b.unread - a.unread;
    return (b.online ? 1 : 0) - (a.online ? 1 : 0);
  });
}

function mapBackendDmMessage(
  m: {
    id?: number | string;
    senderUid?: string;
    senderName?: string;
    senderRole?: AccountRole;
    senderIsOfficial?: boolean;
    body?: string;
    imageUrl?: string | null;
    audioUrl?: string | null;
    audioDurationSec?: number;
    kind?: string;
    deleted?: boolean;
    replyTo?: ChatMessageReplyQuote | null;
    readAt?: string | null;
    status?: 'sending' | 'sent' | 'delivered' | 'read';
    giftMeta?: ChatMessageItem['giftMeta'];
    privatePhotoMeta?: ChatMessageItem['privatePhotoMeta'];
    momentShareMeta?: ChatMessageItem['momentShareMeta'];
    ogPacketMeta?: ChatMessageItem['ogPacketMeta'];
    cpProposalMeta?: ChatMessageItem['cpProposalMeta'];
    senderPrivateBubbleId?: string | null;
    senderPrivateBubbleUrl?: string | null;
    senderPrivateBubbleStyle?: string | null;
    senderPrivateBubbleColor?: string | null;
    autoGenerated?: boolean;
    createdAt?: string;
  },
  selfUids: Set<string>,
  selfName: string,
  peerName: string,
  bubbleColor?: string
): ChatMessageItem {
  const senderUid = String(m.senderUid || '');
  const isSelfMsg = selfUids.has(senderUid);
  const isDeleted = Boolean(m.deleted || m.kind === 'deleted');
  let giftMeta = m.giftMeta;
  if (!isDeleted && !giftMeta && m.kind === 'gift' && typeof m.body === 'string' && m.body.trim().startsWith('{')) {
    try {
      giftMeta = JSON.parse(m.body) as ChatMessageItem['giftMeta'];
    } catch {
      giftMeta = undefined;
    }
  }
  let momentShareMeta: ChatMessageItem['momentShareMeta'] = m.momentShareMeta ?? null;
  if (!isDeleted && !momentShareMeta && m.kind === 'moment_share' && typeof m.body === 'string' && m.body.trim().startsWith('{')) {
    try {
      momentShareMeta = (JSON.parse(m.body) as ChatMessageItem['momentShareMeta']) ?? null;
    } catch {
      momentShareMeta = null;
    }
  }
  let cpProposalMeta: ChatMessageItem['cpProposalMeta'] = m.cpProposalMeta ?? null;
  if (!isDeleted && !cpProposalMeta && m.kind === 'cp_proposal' && typeof m.body === 'string' && m.body.trim().startsWith('{')) {
    try {
      cpProposalMeta = (JSON.parse(m.body) as ChatMessageItem['cpProposalMeta']) ?? null;
    } catch {
      cpProposalMeta = null;
    }
  }
  const normalizedKind = (
    [
      'chat',
      'photo',
      'private_photo',
      'voice',
      'deleted',
      'sticker',
      'gif',
      'emote',
      'gift',
      'room_invite',
      'game_invite',
      'moment_share',
      'auto_friendship',
      'og_packet',
      'cp_proposal',
      'cp_system',
    ].includes(String(m.kind || ''))
      ? m.kind
      : 'chat'
  ) as ChatMessageItem['kind'];
  const isPrivatePhoto = normalizedKind === 'private_photo';
  const isOgPacket = normalizedKind === 'og_packet';
  return {
    id: String(m.id ?? `dm-${Date.now()}`),
    senderId: senderUid,
    senderName: isSelfMsg ? selfName : m.senderName || peerName,
    senderRole: m.senderRole,
    senderIsOfficial:
      m.senderIsOfficial !== undefined
        ? Boolean(m.senderIsOfficial)
        : m.senderRole
          ? isOfficialAppAdminRole(m.senderRole)
          : undefined,
    text: isDeleted
      ? 'This message was deleted'
      : isPrivatePhoto
        ? m.privatePhotoMeta?.status === 'expired'
          ? 'Photo Expired'
          : 'Private Photo'
        : isOgPacket
          ? String(m.body || '🧧 OG Packet')
          : normalizedKind === 'moment_share'
            ? String(momentShareMeta?.caption || 'Shared a Moment')
            : String(m.body || (m.imageUrl ? '📷 Photo' : '')),
    imageUrl: isDeleted || normalizedKind === 'voice' || isPrivatePhoto || isOgPacket ? undefined : m.imageUrl || undefined,
    audioUrl: isDeleted ? null : normalizedKind === 'voice' ? m.audioUrl || m.imageUrl || null : null,
    audioDurationSec: m.audioDurationSec,
    kind: isDeleted ? 'deleted' : normalizedKind,
    privatePhotoMeta: isPrivatePhoto ? (m.privatePhotoMeta ?? null) : null,
    ogPacketMeta: isOgPacket ? (m.ogPacketMeta ?? null) : null,
    cpProposalMeta: normalizedKind === 'cp_proposal' ? cpProposalMeta : null,
    momentShareMeta,
    autoGenerated: Boolean(m.autoGenerated || normalizedKind === 'auto_friendship'),
    deleted: isDeleted,
    replyTo: isDeleted ? null : m.replyTo ?? null,
    status: m.readAt ? 'read' : m.status || 'delivered',
    readAt: m.readAt ?? null,
    giftMeta,
    timestamp: m.createdAt
      ? new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : 'Now',
    isSelf: isSelfMsg,
    bubbleColor: m.senderPrivateBubbleColor || (isSelfMsg ? bubbleColor : undefined),
    senderPrivateBubbleId: m.senderPrivateBubbleId ?? null,
    senderPrivateBubbleUrl: m.senderPrivateBubbleUrl ?? null,
    senderPrivateBubbleStyle: m.senderPrivateBubbleStyle ?? null,
    senderPrivateBubbleColor: m.senderPrivateBubbleColor ?? null,
  };
}

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isCheckingSession, setIsCheckingSession] = useState<boolean>(true);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sessionRetryNonce, setSessionRetryNonce] = useState<number>(0);
  const [authError, setAuthError] = useState<AuthErrorInfo | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<AccountRole>('normal_user');

  const isAuthenticatedRef = useRef<boolean>(false);
  const authenticatedUidRef = useRef<string | null>(null);
  const authenticatedFirebaseUidRef = useRef<string | null>(null);
  const lastFirebaseIdTokenRef = useRef<string | null>(null);
  const isLoggingOutRef = useRef<boolean>(false);
  const startupDoneRef = useRef<boolean>(false);
  const inFlightVerifyRef = useRef<{ uid: string; promise: Promise<VerifiedLoginPayload> } | null>(null);
  const hydrateInFlightRef = useRef<Promise<void> | null>(null);
  const pendingRoomLinkRef = useRef<string | null>(extractRequestedRoomIdFromLocation());
  const activeRoomIdRef = useRef<string | null>(null);
  const userSeatIndexRef = useRef<number | null>(null);
  const isMicMutedRef = useRef<boolean>(false);
  const exitingRoomIdRef = useRef<string | null>(null);
  const pendingRoomJoinIdRef = useRef<string | null>(null);
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(
    () => typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')
  );
  const [activeSection, setActiveSection] = useState<NavSection>('home');
  const [userProfile, setUserProfile] = useState<AvatarConfig>(() => ({
    ...USER_PROFILE,
    email: '',
  }));

  const [vipStatus, setVipStatus] = useState<'Not Active' | 'Active'>('Not Active');
  const [giftsReceivedCount, setGiftsReceivedCount] = useState<number>(0);
  const [accountStatus, setAccountStatus] = useState<'Active' | 'Suspended'>('Active');

  const [appConfig, setAppConfig] = useState<AppConfig | null>(null);
  const [appTheme, setAppTheme] = useState<AppThemeConfig | null>(null);
  const [homeBanners, setHomeBanners] = useState<HomeBannerSlide[]>([]);
  const [grandOffers, setGrandOffers] = useState<GrandOfferPackage[]>([]);
  const [onlineMembers, setOnlineMembers] = useState<OnlineMemberSummary[]>([]);
  const [totalOnlineCount, setTotalOnlineCount] = useState<number>(0);
  const [hasMoreMessagesByUid, setHasMoreMessagesByUid] = useState<Record<string, boolean>>({});
  const oldestMsgCreatedAtRef = useRef<Record<string, string>>({});
  const [vipPackages, setVipPackages] = useState<
    Array<{ id: string; name: string; priceInr: number; durationDays?: number; coinsIncluded?: number; vipLevel?: number; perks?: string[] }>
  >(() =>
    VIP_PLANS.map((p) => ({
      id: p.id,
      name: p.name,
      priceInr: p.priceInr,
      durationDays: p.durationDays,
      vipLevel: p.grantedVipLevel,
      perks: p.perks,
    }))
  );
  const [coinPackages, setCoinPackages] = useState<
    Array<{
      id: string;
      label: string;
      coins: number;
      baseCoins?: number;
      bonusCoins?: number;
      isFirstTopupBonus?: boolean;
      priceInr: number;
      highlight?: string;
    }>
  >(() =>
    COIN_PACKAGES.map((c) => ({
      id: c.id,
      label: c.label,
      coins: c.coins + (c.bonusCoins ?? 0),
      baseCoins: c.coins,
      bonusCoins: c.bonusCoins ?? 0,
      priceInr: c.priceInr,
      highlight: c.highlight,
    }))
  );
  const [firstTopupEligible, setFirstTopupEligible] = useState<boolean>(true);
  const [firstVipEligible, setFirstVipEligible] = useState<boolean>(true);
  const [vipLevelConfigs, setVipLevelConfigs] = useState<VipLevelConfig[]>([]);
  const [vipBonusClaimedKeys, setVipBonusClaimedKeys] = useState<string[]>([]);
  const [roomLevelConfigs, setRoomLevelConfigs] = useState<RoomLevelConfigRecord[]>([]);
  const [animatedSeatStyles, setAnimatedSeatStyles] = useState<AnimatedSeatStyleRecord[]>([]);
  const [curatedRoomBackgrounds, setCuratedRoomBackgrounds] = useState<CuratedRoomBackgroundRecord[]>([]);
  const [vipFeatureUnlocks, setVipFeatureUnlocks] = useState<VipFeatureUnlocksConfig | null>(null);
  const [roomLevelUpEvent, setRoomLevelUpEvent] = useState<RoomLevelUpEvent | null>(null);
  const [roomEntryEffectQueue, setRoomEntryEffectQueue] = useState<RoomEntryEffectEvent[]>([]);
  const [ogRainCompletedSummary, setOgRainCompletedSummary] = useState<OgPacketRainCompletedEvent | null>(null);
  const [accountBanLock, setAccountBanLock] = useState<AccountBanLockState | null>(null);
  const [orders, setOrders] = useState<BackendOrderRecord[]>([]);
  const [walletTransactions, setWalletTransactions] = useState<BackendWalletTx[]>([]);
  const [events, setEvents] = useState<BackendEventRecord[]>([]);
  const [notifications, setNotifications] = useState<BackendNotificationRecord[]>([]);
  const [pendingFriendRequests, setPendingFriendRequests] = useState<
    Array<{ id: number; requesterUid: string; name: string; publicId: string; photoUrl?: string; createdAt?: string }>
  >([]);
  const [activePaymentOrder, setActivePaymentOrder] = useState<ActivePaymentOrderPayload | null>(null);
  const [relAdvEventTick, setRelAdvEventTick] = useState(0);
  const [roomChestEventTick, setRoomChestEventTick] = useState(0);
  const [appNotice, setAppNotice] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    () => (typeof navigator !== 'undefined' ? navigator.onLine !== false : true)
  );

  const authTokenRef = useRef<string | null>(authToken);
  authTokenRef.current = authToken;
  const toastTimeoutRef = useRef<number | null>(null);
  const roomsRefreshTimerRef = useRef<number | null>(null);
  const onlineRefreshTimerRef = useRef<number | null>(null);
  const exitingRoomTimerRef = useRef<number | null>(null);
  const lastHydratedAtRef = useRef<number>(0);
  const lastBgPresenceRefreshAtRef = useRef<number>(0);

  const dailyRewardToastKeyRef = useRef<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setAppNotice(msg);
    if (toastTimeoutRef.current) {
      window.clearTimeout(toastTimeoutRef.current);
    }
    toastTimeoutRef.current = window.setTimeout(() => {
      toastTimeoutRef.current = null;
      setAppNotice((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  const [dailyLoginStatus, setDailyLoginStatus] = useState<DailyLoginStatus | null>(null);
  const [showDailyLoginModal, setShowDailyLoginModal] = useState<boolean>(false);
  const [claimingDailyLogin, setClaimingDailyLogin] = useState<boolean>(false);
  const dailyRewardPopupShownKeyRef = useRef<string | null>(null);

  const applyDailyLoginStatus = useCallback(
    (status?: DailyLoginStatus | null) => {
      if (!status) return;
      setDailyLoginStatus(status);
      if (status.alreadyClaimedToday || status.alreadyAwarded || status.awarded) {
        setDailyLoginClaimed(true);
      } else {
        setDailyLoginClaimed(false);
      }
      // Auto-open the 7-day popup once per eligible UTC day when user can claim
      if (
        status.enabled &&
        status.canClaimToday &&
        !status.alreadyClaimedToday &&
        Array.isArray(status.days) &&
        status.days.length === 7
      ) {
        const key = `${status.dailyResetKey}:${status.currentDay}`;
        if (dailyRewardPopupShownKeyRef.current !== key) {
          dailyRewardPopupShownKeyRef.current = key;
          setShowDailyLoginModal(true);
        }
      }
      if (status.awarded) {
        const key = status.dailyResetKey || 'today';
        if (dailyRewardToastKeyRef.current !== key) {
          dailyRewardToastKeyRef.current = key;
          const giftSuffix =
            status.lastClaimedRewards && status.lastClaimedRewards.length > 0
              ? ` + ${status.lastClaimedRewards.map((r) => r.name).join(', ')}`
              : '';
          showToast(
            `Day ${status.currentDay} Claimed: +${Number(status.amount || 0).toLocaleString()} OG Coins${giftSuffix}!`
          );
          soundFx.playVictory();
        }
      }
    },
    [showToast]
  );

  const handleClaimDailyLogin = useCallback(async () => {
    setClaimingDailyLogin(true);
    try {
      const token = authToken || localStorage.getItem('zayro_session_token') || '';
      const resp = await fetch('/api/daily-login/claim', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        balanceAfter?: number;
        status?: DailyLoginStatus;
        user?: Record<string, unknown> | null;
      };
      if (data.status) {
        applyDailyLoginStatus(data.status);
      }
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Could not claim today’s reward.');
      }
      if (typeof data.balanceAfter === 'number') {
        setCoins(data.balanceAfter);
      }
    } finally {
      setClaimingDailyLogin(false);
    }
  }, [authToken, applyDailyLoginStatus]);

  // VIP Growth: starts at 0 for new users (VIP 0 · Not Active)
  const [vipGrowth, setVipGrowth] = useState<number>(0);
  const [subscribedVipLevel, setSubscribedVipLevel] = useState<number>(0);
  const [vipEarnedLevel, setVipEarnedLevel] = useState<number>(0);
  const [vipLabel, setVipLabel] = useState<string | null>(null);
  const [vipExpiresAt, setVipExpiresAt] = useState<string | null>(null);
  const [vipGraceEndsAt, setVipGraceEndsAt] = useState<string | null>(null);
  const [vipNextDecayAt, setVipNextDecayAt] = useState<string | null>(null);
  const [vipInGracePeriod, setVipInGracePeriod] = useState<boolean>(false);
  const [vipGraceDays, setVipGraceDays] = useState<number>(15);
  const [vipDecayConfig, setVipDecayConfig] = useState<VipDecayConfig | null>(null);
  const [vipPointLedger, setVipPointLedger] = useState<VipPointLedgerRecord[]>([]);
  const [vipSubscriptionHistory, setVipSubscriptionHistory] = useState<VipSubscriptionHistoryRecord[]>([]);

  const [rooms, setRooms] = useState<VoiceRoom[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [isRoomMinimized, setIsRoomMinimized] = useState<boolean>(false);
  const [closedRoomNotice, setClosedRoomNotice] = useState<ClosedRoomNotice | null>(null);
  const [pendingLockedRoomId, setPendingLockedRoomId] = useState<string | null>(null);
  const [pinEntry, setPinEntry] = useState<string>('');
  const [pinError, setPinError] = useState<string>('');
  const [unlockedRoomIds, setUnlockedRoomIds] = useState<string[]>([]);
  const [recentExitedAtByRoomId, setRecentExitedAtByRoomId] = useState<Record<string, string>>({});
  const [roomHighLevelBenefits, setRoomHighLevelBenefits] = useState<RoomLevelBenefitConfig[]>([]);
  const [hasCreatedRoom, setHasCreatedRoom] = useState<boolean>(false);
  const [inspectedUser, setInspectedUser] = useState<PublicUserProfile | null>(null);
  const [highlightMomentId, setHighlightMomentId] = useState<string | null>(null);

  const [coins, setCoins] = useState<number>(0);
  const [dailyLoginClaimed, setDailyLoginClaimed] = useState<boolean>(false);
  const [tasksMeta, setTasksMeta] = useState<TasksResetMeta | null>(null);
  const [showVipPrivilegesModal, setShowVipPrivilegesModal] = useState<boolean>(false);
  const [nicknamesByUid, setNicknamesByUid] = useState<Record<string, string>>({});
  const [userMusicTracks, setUserMusicTracks] = useState<UserMusicTrack[]>([]);
  const [showMusicLibraryModal, setShowMusicLibraryModal] = useState<boolean>(false);
  const [serverBannerQueue, setServerBannerQueue] = useState<UnifiedServerNotification[]>([]);
  const currentServerBanner = serverBannerQueue[0] ?? null;
  const [ogPacketBag, setOgPacketBag] = useState<OgPacketBagItem[]>([]);
  const [meShopCategory, setMeShopCategory] = useState<'ring' | 'og_packet'>('ring');
  const [incomingSeatInvite, setIncomingSeatInvite] = useState<SeatInviteNotice | null>(null);
  const [activeChatPeer, setActiveChatPeer] = useState<{ uid: string; nonce: number } | null>(null);
  const [isChatConversationOpen, setIsChatConversationOpen] = useState<boolean>(false);
  const [isInternalFullScreen, setIsInternalFullScreen] = useState<boolean>(false);
  const [familyOverlay, setFamilyOverlay] = useState<{ tab: 'profile' | 'manage' } | null>(null);

  useEffect(() => {
    if (!familyOverlay) return;
    const onPopState = () => setFamilyOverlay(null);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [familyOverlay]);
  const [charm, setCharm] = useState<number>(0);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [speakerEnabled, setSpeakerEnabled] = useState<boolean>(true);
  const [voiceSpeakerVolume, setVoiceSpeakerVolume] = useState<number>(() => {
    if (typeof window === 'undefined') return 1;
    const saved = Number(window.localStorage.getItem('ogv_voice_speaker_vol'));
    return Number.isFinite(saved) ? Math.max(0, Math.min(1, saved)) : 1;
  });
  const [giftAnimationsEnabled, setGiftAnimationsEnabled] = useState<boolean>(true);
  const [giftAnimationQueue, setGiftAnimationQueue] = useState<ActiveGiftEvent[]>([]);
  const activeGiftEvent = giftAnimationQueue[0] ?? null;
  const [officialBroadcastBanner, setOfficialBroadcastBanner] = useState<{
    id: string;
    senderName: string;
    senderIsOfficial: boolean;
    type: string;
    title: string;
    body: string;
  } | null>(null);
  const officialBannerTimerRef = useRef<number | null>(null);
  const recentRoomEntryRef = useRef<Map<string, number>>(new Map());
  const roomSessionIdByRoomRef = useRef<Map<string, string>>(new Map());
  const seenEntryEventIdsRef = useRef<Set<string>>(new Set());
  const seenGiftTxIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setApiAuthToken(authToken);
  }, [authToken]);

  useEffect(() => {
    if (serverBannerQueue.length === 0) return;
    const head = serverBannerQueue[0];
    const durationMs = Math.max(2000, Math.min(20000, Number(head?.durationMs || 3000)));
    const timer = window.setTimeout(() => {
      setServerBannerQueue((prev) => prev.slice(1));
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [serverBannerQueue]);

  // Social, Tasks, Moments, CP Requests, Custom Gifts & Intimate Space
  const [dailyTasks, setDailyTasks] = useState<DailyTaskItem[]>(INITIAL_DAILY_TASKS);
  const [claimedTaskChests, setClaimedTaskChests] = useState<number[]>([]);
  const [roomTasks, setRoomTasks] = useState<RoomTaskItem[]>(INITIAL_ROOM_TASKS);
  const [friends, setFriends] = useState<FriendRecord[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserRecord[]>([]);
  const [outgoingPendingFriendUids, setOutgoingPendingFriendUids] = useState<string[]>([]);
  const [cpRequests, setCpRequests] = useState<CpRequest[]>([]);
  const [cpRealtimeTick, setCpRealtimeTick] = useState(0);
  const [cpCelebration, setCpCelebration] = useState<CpAcceptedCelebrationData | null>(null);
  const [customGifts, setCustomGifts] = useState<CustomGiftSubmission[]>([]);
  const [serverGifts, setServerGifts] = useState<VirtualGift[]>([]);
  const [emotesCatalog, setEmotesCatalog] = useState<EmoteCatalogItem[]>([]);
  const [profileAnimationsCatalog, setProfileAnimationsCatalog] = useState<ProfileAnimationItem[]>([]);
  const [userProfileAnimations, setUserProfileAnimations] = useState<UserProfileAnimationRecord[]>([]);
  const [shopItems, setShopItems] = useState<ShopItem[]>(SHOP_ITEMS);
  const [referralSummary, setReferralSummary] = useState<ReferralSummary | null>(null);
  const [userGiftsGivenCoins, setUserGiftsGivenCoins] = useState<number>(0);
  const [chatThreads, setChatThreads] = useState<ChatThread[]>([]);
  const [moments, setMoments] = useState<MomentPost[]>([]);
  const [sharedMoments, setSharedMoments] = useState<MomentPost[]>([]);
  const [receivedGiftIds, setReceivedGiftIds] = useState<string[]>([]);

  // Me Profile & Shop state (zero items for fresh account; 3-day duration on frames)
  const [meDefaultTab, setMeDefaultTab] = useState<MeViewMode>('menu');
  const [ownedItemExpiries, setOwnedItemExpiries] = useState<Record<string, number>>({});
  const [ownedItemIds, setOwnedItemIds] = useState<string[]>([]);
  const [tokenQtyById, setTokenQtyById] = useState<Record<string, number>>({});
  const [ringCpRemainingById, setRingCpRemainingById] = useState<Record<string, number>>({});
  const [equippedItems, setEquippedItems] = useState<Partial<Record<ShopCategory, string>>>({});

  const [relationshipTags, setRelationshipTags] = useState<RelationshipTagSummary[]>([]);
  const [walletFrozen, setWalletFrozen] = useState<boolean>(false);
  const [themeMode] = useState<'light' | 'dark'>('dark');

  useEffect(() => {
    document.documentElement.classList.add('dark');
    document.documentElement.classList.remove('ogv-theme-light');
    try {
      window.localStorage.setItem('ogv_theme_mode', 'dark');
    } catch {
      // Ignore storage access errors
    }
  }, []);
  const [roomVideoSync, setRoomVideoSync] = useState<{
    roomId: string;
    sourceType: 'youtube' | 'local' | 'uploaded';
    youtubeUrl: string;
    mediaUrl?: string;
    playing: boolean;
    currentTimeSec?: number;
    title: string;
    updatedBy?: string;
    updatedByName?: string;
    ts: number;
  } | null>(null);

  // Live microphone state for Voice Rooms (backed strictly by LiveKit / WebRTC + WebAudio AnalyserNode)
  const [userSeatIndex, setUserSeatIndex] = useState<number | null>(null);
  const [isMicMuted, setIsMicMuted] = useState<boolean>(false);
  const [isLiveMicActive, setIsLiveMicActive] = useState<boolean>(false);
  const [voiceAudioBlocked, setVoiceAudioBlocked] = useState<boolean>(false);
  const [vipEntryBanner, setVipEntryBanner] = useState<VipEntryShowcase | null>(null);
  const [profileCompleted, setProfileCompleted] = useState<boolean>(true);
  const [pendingGameInvite, setPendingGameInvite] = useState<{
    gameId: string;
    matchCode?: string;
    inviteId?: string;
    nonce: number;
  } | null>(null);
  const [incomingGameInvite, setIncomingGameInvite] = useState<{
    inviteId: string;
    matchId: string;
    gameType: 'chess' | 'carrom' | 'pool' | 'ludo';
    inviterUid: string;
    inviterName: string;
    inviterPhotoUrl?: string | null;
  } | null>(null);
  const [roomContributionsByRoom, setRoomContributionsByRoom] = useState<
    Record<string, RoomContributionBuckets>
  >({});

  const roomParticipantUidsRef = useRef<string[]>([]);
  const prevSpeakingEmitRef = useRef<boolean>(false);
  const pendingSeatOpRef = useRef<{ roomId: string; seatIndex: number | null; atMs: number } | null>(null);
  const pendingMuteOpRef = useRef<{ roomId: string; isMuted: boolean; atMs: number } | null>(null);
  const userProfileRef = useRef<AvatarConfig>(userProfile);
  const effectiveVipLevelRef = useRef<number>(0);
  const charmRef = useRef<number>(charm);
  const equippedBubbleColorRef = useRef<string | undefined>(undefined);
  const giftTimeoutRef = useRef<number | null>(null);
  const vipEntryTimeoutRef = useRef<number | null>(null);
  const emoteTimeoutsByKeyRef = useRef<Record<string, number>>({});
  const typingTimersByPeerRef = useRef<Record<string, number>>({});

  const enqueueGiftAnimation = useCallback((payload: ActiveGiftEvent) => {
    const stepQty = Math.max(1, Number(payload.unitQuantity ?? payload.quantity ?? 1));
    const comboKey =
      payload.comboKey ||
      `${payload.senderName.trim().toLowerCase()}::${(payload.recipientUid || payload.recipientName).trim().toLowerCase()}::${payload.gift.id}`;
    const normalized: ActiveGiftEvent = {
      ...payload,
      comboKey,
      unitQuantity: stepQty,
      comboCount: Math.max(1, Number(payload.comboCount ?? stepQty)),
      comboSeq: Math.max(1, Number(payload.comboSeq ?? 1)),
      updatedAt: Date.now(),
    };
    setGiftAnimationQueue((prev) => {
      if (
        prev.length > 0 &&
        prev[0].comboKey === comboKey &&
        !prev[0].gift.customVideoUrl &&
        !normalized.gift.customVideoUrl
      ) {
        const current = prev[0];
        const merged: ActiveGiftEvent = {
          ...current,
          comboCount: Math.max(1, Number(current.comboCount ?? current.quantity ?? 1)) + stepQty,
          comboSeq: Math.max(1, Number(current.comboSeq ?? 1)) + 1,
          coinsSpent: Number(current.coinsSpent ?? 0) + Number(normalized.coinsSpent ?? 0),
          charmEarned: Number(current.charmEarned ?? 0) + Number(normalized.charmEarned ?? 0),
          randomCoinsEarned:
            Number(current.randomCoinsEarned ?? 0) + Number(normalized.randomCoinsEarned ?? 0),
          isSelfSender: current.isSelfSender || normalized.isSelfSender,
          updatedAt: Date.now(),
        };
        return [merged, ...prev.slice(1)];
      }
      return [...prev.slice(-19), normalized];
    });
  }, []);

  const handleGiftPlaybackComplete = useCallback((eventId: string) => {
    setGiftAnimationQueue((prev) => prev.filter((ev) => ev.eventId !== eventId));
  }, []);

  const applyServerUserSnapshot = useCallback(
    (srvUser: {
      uid: string;
      publicId?: string;
      email?: string | null;
      phone?: string | null;
      role?: AccountRole;
      name: string;
      photoUrl?: string | null;
      coverUrl?: string | null;
      handle: string;
      charmPoints?: number;
      userLevel?: number;
      userXp?: number;
      vipLevel?: number;
      vipEarnedLevel?: number;
      vipStatus?: 'Not Active' | 'Active';
      vipGrowth?: number;
      vipPlanLabel?: string | null;
      vipExpiresAt?: string | null;
      vipGraceEndsAt?: string | null;
      vipNextDecayAt?: string | null;
      vipInGracePeriod?: boolean;
      vipGraceDays?: number;
      cpPartner?: AvatarConfig['cpPartner'];
      coins?: number;
      giftsReceived?: number;
      accountStatus?: string;
      bio?: string;
      gender?: 'Male' | 'Female' | 'Other';
      age?: number;
      country?: string;
      ornament?: AvatarConfig['ornament'];
      equippedFrameId?: string | null;
      equippedRingId?: string | null;
      equippedEntryId?: string | null;
      equippedRoomBubbleId?: string | null;
      equippedPrivateBubbleId?: string | null;
      equippedRoomBgId?: string | null;
      equippedEmoteId?: string | null;
      equippedProfileAnimationId?: string | null;
      equippedProfileAnimationUrl?: string | null;
      showJoinedRooms?: boolean;
      hideLastSeen?: boolean;
      hideGuardList?: boolean;
      hideServerGiftNotifications?: boolean;
      profileCompleted?: boolean;
      themeMode?: 'dark' | 'light';
      themeExplicit?: boolean;
      walletFrozen?: boolean;
      relationshipTags?: RelationshipTagSummary[];
      isOfficialAdmin?: boolean;
      customTitle?: UserCustomTitle | null;
      customTitles?: UserCustomTitle[];
      customVipTitle?: AvatarConfig['customVipTitle'];
      customFrameUrl?: string | null;
      customFrameName?: string | null;
      customFrameRedeemedAt?: string | null;
      customOgPacketCoverUrl?: string | null;
      customRainPacketUrl?: string | null;
      newbieFrameGrantedAt?: string | null;
      dailyContribution?: number;
      weeklyContribution?: number;
      totalContribution?: number;
    }) => {
      if (srvUser.customFrameUrl) {
        registerCustomProfileFrameImage(`frame-vip-custom-${srvUser.uid}`, srvUser.customFrameUrl);
        if (srvUser.publicId) {
          registerCustomProfileFrameImage(`frame-vip-custom-${srvUser.publicId}`, srvUser.customFrameUrl);
        }
      }
      setVerifiedEmail(srvUser.email || srvUser.phone || srvUser.publicId || srvUser.uid);
      if (typeof srvUser.profileCompleted === 'boolean') {
        setProfileCompleted(srvUser.profileCompleted);
      }
      if (srvUser.role) {
        setUserRole(srvUser.role);
      }
      if (srvUser.walletFrozen !== undefined) {
        setWalletFrozen(Boolean(srvUser.walletFrozen));
      }
      if (Array.isArray(srvUser.relationshipTags)) {
        setRelationshipTags(srvUser.relationshipTags);
      }
      setUserProfile((prev) => ({
        ...prev,
        uid: srvUser.uid,
        publicId: srvUser.publicId ?? prev.publicId,
        email: srvUser.email ?? '',
        name: srvUser.name || prev.name,
        photoUrl: srvUser.photoUrl ?? prev.photoUrl,
        coverUrl: srvUser.coverUrl ?? prev.coverUrl,
        handle: srvUser.handle || prev.handle,
        bio: srvUser.bio !== undefined ? srvUser.bio : prev.bio,
        gender: srvUser.gender ?? prev.gender,
        age: srvUser.age ?? prev.age,
        country: srvUser.country ?? prev.country,
        ornament: srvUser.ornament ?? prev.ornament,
        themeMode: srvUser.themeMode ?? prev.themeMode,
        equippedFrameId:
          srvUser.equippedFrameId !== undefined ? (srvUser.equippedFrameId || null) : prev.equippedFrameId,
        equippedEmoteId:
          srvUser.equippedEmoteId !== undefined ? srvUser.equippedEmoteId : prev.equippedEmoteId,
        equippedProfileAnimationId:
          srvUser.equippedProfileAnimationId !== undefined
            ? srvUser.equippedProfileAnimationId
            : prev.equippedProfileAnimationId,
        equippedProfileAnimationUrl:
          srvUser.equippedProfileAnimationUrl !== undefined
            ? srvUser.equippedProfileAnimationUrl
            : prev.equippedProfileAnimationUrl,
        showJoinedRooms:
          srvUser.showJoinedRooms !== undefined
            ? Boolean(srvUser.showJoinedRooms)
            : prev.showJoinedRooms,
        hideLastSeen:
          srvUser.hideLastSeen !== undefined
            ? Boolean(srvUser.hideLastSeen)
            : prev.hideLastSeen,
        hideGuardList:
          srvUser.hideGuardList !== undefined
            ? Boolean(srvUser.hideGuardList)
            : prev.hideGuardList,
        equippedRoomBubbleId:
          srvUser.equippedRoomBubbleId !== undefined
            ? (srvUser.equippedRoomBubbleId || null)
            : prev.equippedRoomBubbleId,
        equippedPrivateBubbleId:
          srvUser.equippedPrivateBubbleId !== undefined
            ? (srvUser.equippedPrivateBubbleId || null)
            : prev.equippedPrivateBubbleId,
        equippedRoomBgId:
          srvUser.equippedRoomBgId !== undefined
            ? (srvUser.equippedRoomBgId || null)
            : prev.equippedRoomBgId,
        hideServerGiftNotifications:
          srvUser.hideServerGiftNotifications !== undefined
            ? Boolean(srvUser.hideServerGiftNotifications)
            : prev.hideServerGiftNotifications,
        userLevel:
          srvUser.userLevel !== undefined ? Number(srvUser.userLevel) : prev.userLevel,
        userXp:
          srvUser.userXp !== undefined ? Number(srvUser.userXp) : prev.userXp,
        cpPartner: srvUser.cpPartner !== undefined ? srvUser.cpPartner : prev.cpPartner,
        isOfficialAdmin:
          srvUser.role !== undefined
            ? srvUser.role === 'super_admin'
            : srvUser.isOfficialAdmin !== undefined
              ? Boolean(srvUser.isOfficialAdmin)
              : prev.isOfficialAdmin,
        accountRole: srvUser.role ?? prev.accountRole,
        customTitle: srvUser.customTitle !== undefined ? srvUser.customTitle : prev.customTitle,
        customTitles: Array.isArray(srvUser.customTitles) ? srvUser.customTitles : prev.customTitles,
        customVipTitle:
          srvUser.customVipTitle !== undefined ? srvUser.customVipTitle : prev.customVipTitle,
        customFrameUrl:
          srvUser.customFrameUrl !== undefined ? srvUser.customFrameUrl : prev.customFrameUrl,
        customFrameName:
          srvUser.customFrameName !== undefined ? srvUser.customFrameName : prev.customFrameName,
        customFrameRedeemedAt:
          srvUser.customFrameRedeemedAt !== undefined
            ? srvUser.customFrameRedeemedAt
            : prev.customFrameRedeemedAt,
        customOgPacketCoverUrl:
          srvUser.customOgPacketCoverUrl !== undefined
            ? srvUser.customOgPacketCoverUrl
            : prev.customOgPacketCoverUrl,
        customRainPacketUrl:
          srvUser.customRainPacketUrl !== undefined
            ? srvUser.customRainPacketUrl
            : prev.customRainPacketUrl,
        newbieFrameGrantedAt:
          srvUser.newbieFrameGrantedAt !== undefined
            ? srvUser.newbieFrameGrantedAt
            : prev.newbieFrameGrantedAt,
        dailyContribution:
          srvUser.dailyContribution !== undefined
            ? Number(srvUser.dailyContribution)
            : prev.dailyContribution,
        weeklyContribution:
          srvUser.weeklyContribution !== undefined
            ? Number(srvUser.weeklyContribution)
            : prev.weeklyContribution,
        totalContribution:
          srvUser.totalContribution !== undefined
            ? Number(srvUser.totalContribution)
            : prev.totalContribution,
      }));
      setCoins(Number(srvUser.coins ?? 0));
      setCharm(Number(srvUser.charmPoints ?? 0));
      setVipGrowth(Number(srvUser.vipGrowth ?? 0));
      setSubscribedVipLevel(Math.min(20, Number(srvUser.vipLevel ?? 0)));
      if (srvUser.vipEarnedLevel !== undefined) {
        setVipEarnedLevel(Math.min(20, Number(srvUser.vipEarnedLevel ?? 0)));
      }
      setVipStatus(srvUser.vipStatus === 'Active' ? 'Active' : 'Not Active');
      setVipLabel(srvUser.vipPlanLabel ?? null);
      if (srvUser.vipExpiresAt !== undefined) setVipExpiresAt(srvUser.vipExpiresAt ?? null);
      if (srvUser.vipGraceEndsAt !== undefined) setVipGraceEndsAt(srvUser.vipGraceEndsAt ?? null);
      if (srvUser.vipNextDecayAt !== undefined) setVipNextDecayAt(srvUser.vipNextDecayAt ?? null);
      if (srvUser.vipInGracePeriod !== undefined) setVipInGracePeriod(Boolean(srvUser.vipInGracePeriod));
      if (srvUser.vipGraceDays !== undefined) setVipGraceDays(Number(srvUser.vipGraceDays ?? 15));
      setGiftsReceivedCount(Number(srvUser.giftsReceived ?? 0));
      const rawStatus = String(srvUser.accountStatus || 'active').toLowerCase();
      setAccountStatus(rawStatus === 'suspended' || rawStatus === 'banned' ? 'Suspended' : 'Active');

      if (
        srvUser.equippedFrameId !== undefined ||
        srvUser.equippedRingId !== undefined ||
        srvUser.equippedEntryId !== undefined ||
        srvUser.equippedRoomBubbleId !== undefined ||
        srvUser.equippedPrivateBubbleId !== undefined ||
        srvUser.equippedRoomBgId !== undefined
      ) {
        setEquippedItems((prev) => ({
          ...prev,
          frame: srvUser.equippedFrameId !== undefined ? (srvUser.equippedFrameId || undefined) : prev.frame,
          ring: srvUser.equippedRingId !== undefined ? (srvUser.equippedRingId || undefined) : prev.ring,
          entry: srvUser.equippedEntryId !== undefined ? (srvUser.equippedEntryId || undefined) : prev.entry,
          'room-bubble':
            srvUser.equippedRoomBubbleId !== undefined
              ? (srvUser.equippedRoomBubbleId || undefined)
              : prev['room-bubble'],
          'private-bubble':
            srvUser.equippedPrivateBubbleId !== undefined
              ? (srvUser.equippedPrivateBubbleId || undefined)
              : prev['private-bubble'],
          'room-theme':
            srvUser.equippedRoomBgId !== undefined
              ? (srvUser.equippedRoomBgId || undefined)
              : prev['room-theme'],
        }));
      }
    },
    []
  );

  // Enforce Dark Mode permanently across HTML root classes, CSS variables, and localStorage
  useEffect(() => {
    if (typeof document !== 'undefined') {
      const root = document.documentElement;
      root.classList.add('dark');
      root.classList.remove('ogv-theme-light');
      const palette = appTheme ? appTheme.dark : null;
      if (palette) {
        root.style.setProperty('--ogv-surface', palette.cardBg);
        root.style.setProperty('--ogv-border', palette.cardBorder);
        root.style.setProperty('--ogv-text', palette.textPrimary);
        root.style.setProperty('--ogv-muted', palette.textSecondary);
        root.style.setProperty('--ogv-accent', palette.primaryAccent);
        root.style.setProperty('--ogv-secondary', palette.secondaryAccent);
        root.style.setProperty('--ogv-navbar', palette.navbarBg);
        root.style.setProperty('--ogv-bg-gradient', palette.bgGradient);
        root.style.setProperty('--ogv-btn-gradient', palette.buttonGradient);
      }
    }
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('ogv_theme_mode', 'dark');
    }
  }, [appTheme]);

  // Sync browser /admin URL history
  useEffect(() => {
    const onPopState = () => {
      setIsAdminRoute(window.location.pathname.startsWith('/admin'));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openAdminConsole = useCallback(() => {
    if (!ADMIN_PANEL_ACCESS_ROLES.has(userRole)) return;
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/admin')) {
      window.history.pushState(null, '', '/admin');
    }
    setIsAdminRoute(true);
  }, [userRole]);

  const exitAdminConsole = useCallback(() => {
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')) {
      window.history.pushState(null, '', '/');
    }
    setIsAdminRoute(false);
  }, []);

  const applyVerifiedPayloadToApp = useCallback(
    (payload: VerifiedLoginPayload) => {
      if (!payload.token || !payload.uid) return;
      authTokenRef.current = payload.token;
      setApiAuthToken(payload.token);
      setAuthToken(payload.token);
      authenticatedUidRef.current = payload.uid;
      isAuthenticatedRef.current = true;
      const isCompleted = payload.profileCompleted !== false && !payload.isNewUser;
      setProfileCompleted(isCompleted);
      applyServerUserSnapshot({
        uid: payload.uid,
        publicId: payload.publicId,
        role: payload.role,
        email: payload.identifier.includes('@') ? payload.identifier : null,
        phone: payload.identifier.startsWith('+') ? payload.identifier : null,
        name: payload.name,
        photoUrl: payload.photoUrl,
        handle: payload.handle,
        charmPoints: payload.charmPoints,
        vipLevel: payload.vipLevel,
        vipStatus: payload.vipStatus,
        vipGrowth: payload.vipGrowth,
        vipPlanLabel: payload.vipPlanLabel,
        coins: payload.coins,
        giftsReceived: payload.giftsReceived,
        accountStatus: payload.accountStatus,
        profileCompleted: isCompleted,
      });

      if (typeof window !== 'undefined' && window.location.pathname.startsWith('/admin') && ADMIN_PANEL_ACCESS_ROLES.has(payload.role)) {
        setIsAdminRoute(true);
      } else if (typeof window !== 'undefined' && window.location.pathname !== '/') {
        const roomFromPath = window.location.pathname.match(/^\/rooms\/([^/]+)/)?.[1];
        const nextUrl = roomFromPath
          ? `/?room=${encodeURIComponent(roomFromPath)}`
          : `/${window.location.search}`;
        window.history.replaceState(null, '', nextUrl);
        setIsAdminRoute(false);
      }
      setAuthError(null);
      setIsAuthenticated(true);
      setActiveSection('home');
    },
    [applyServerUserSnapshot]
  );

  const fetchAuthWithBackoff = useCallback(
    async (
      url: string,
      init: RequestInit,
      opts?: { timeoutMs?: number; maxRetries?: number; isCancelled?: () => boolean }
    ): Promise<Response> => {
      const timeoutMs = opts?.timeoutMs ?? 16_000;
      const maxRetries = opts?.maxRetries ?? 2;
      let lastErr: unknown = null;

      for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
        if (opts?.isCancelled?.()) {
          throw new Error('AUTH_CHECK_CANCELLED');
        }
        const controller = new AbortController();
        const timer = window.setTimeout(() => {
          controller.abort(new Error('Connection timed out while verifying your session.'));
        }, timeoutMs);

        try {
          const resp = await fetch(url, {
            ...init,
            signal: controller.signal,
          });
          window.clearTimeout(timer);

          const isRetryableStatus =
            resp.status === 429 || resp.status === 502 || resp.status === 503 || resp.status === 504;
          if (!isRetryableStatus || attempt >= maxRetries) {
            if (resp.status === 429) {
              markRateLimited(parseRetryAfterMs(resp, 8_000));
            }
            return resp;
          }

          const retryMs =
            resp.status === 429
              ? Math.min(6_000, parseRetryAfterMs(resp, 1_500 * (attempt + 1)))
              : 1_000 * (attempt + 1);
          if (resp.status === 429) {
            markRateLimited(retryMs);
          }
          const jitter = Math.floor(Math.random() * 250);
          await new Promise((resolve) => window.setTimeout(resolve, retryMs + jitter));
        } catch (err) {
          window.clearTimeout(timer);
          if (opts?.isCancelled?.()) {
            throw new Error('AUTH_CHECK_CANCELLED');
          }
          const isAbortLike =
            (err instanceof DOMException && err.name === 'AbortError') ||
            (err instanceof Error &&
              (err.name === 'AbortError' ||
                err.message.toLowerCase().includes('aborted') ||
                err.message.toLowerCase().includes('timed out')));
          lastErr = isAbortLike
            ? new Error('Connection timed out while verifying your session. Please try again.')
            : err;
          if (attempt >= Math.min(1, maxRetries)) {
            throw lastErr;
          }
          await new Promise((resolve) => window.setTimeout(resolve, 1_000 * (attempt + 1)));
        }
      }

      throw lastErr instanceof Error
        ? lastErr
        : new Error('Unable to reach the authentication server. Please try again.');
    },
    []
  );

  const verifyFirebaseUserPayload = useCallback(
    async (
      fbUser: User,
      opts?: { forceRefresh?: boolean; preferredProvider?: AuthProvider }
    ): Promise<VerifiedLoginPayload> => {
      if (inFlightVerifyRef.current?.uid === fbUser.uid) {
        return inFlightVerifyRef.current.promise;
      }

      const promise = (async (): Promise<VerifiedLoginPayload> => {
        let idToken = await fbUser.getIdToken(Boolean(opts?.forceRefresh));
        lastFirebaseIdTokenRef.current = idToken;
        let verifyResp = await fetchAuthWithBackoff(
          '/api/auth/verify-firebase',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ idToken }),
          },
          { timeoutMs: 18_000, maxRetries: 2 }
        );

        // If a cached Firebase token expired while the app was backgrounded, force-refresh once before failing
        if (verifyResp.status === 401 && !opts?.forceRefresh) {
          try {
            idToken = await fbUser.getIdToken(true);
            lastFirebaseIdTokenRef.current = idToken;
            verifyResp = await fetchAuthWithBackoff(
              '/api/auth/verify-firebase',
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ idToken }),
              },
              { timeoutMs: 18_000, maxRetries: 1 }
            );
          } catch {
            // Fall through to normal error handling below
          }
        }

        const verifyData = (await verifyResp.json().catch(() => ({}))) as {
          ok?: boolean;
          banned?: boolean;
          ban?: AccountBanLockState;
          error?: string;
          token?: string;
          isNewUser?: boolean;
          dailyLoginStatus?: DailyLoginStatus | null;
          user?: Parameters<typeof applyServerUserSnapshot>[0] & {
            provider?: AuthProvider;
          };
        };

        if (!verifyResp.ok || !verifyData.ok || !verifyData.token || !verifyData.user) {
          if (verifyResp.status === 403 && verifyData.banned && verifyData.ban) {
            ogRealtime.disconnect();
            setActiveRoomId(null);
            setUserSeatIndex(null);
            setAccountBanLock({
              status: verifyData.ban.status === 'suspended' ? 'suspended' : 'banned',
              reason: verifyData.ban.reason || 'Account policy violation',
              durationDays: verifyData.ban.durationDays ?? null,
              expiresAt: verifyData.ban.expiresAt ?? null,
              isPermanent: Boolean(verifyData.ban.isPermanent ?? !verifyData.ban.expiresAt),
            });
            setAuthError(null);
            const banErr = new Error(verifyData.error || 'This account has been banned') as Error & {
              status?: number;
            };
            banErr.status = 403;
            throw banErr;
          }
          const isRateLimitedOrTransient =
            verifyResp.status === 429 ||
            verifyResp.status === 502 ||
            verifyResp.status === 503 ||
            verifyResp.status === 504;
          const message =
            verifyData.error ||
            (verifyResp.status === 429
              ? 'Server is temporarily busy. Please wait a few seconds and try again.'
              : 'Backend verification of your Google session failed. Please try again.');
          if (isRateLimitedOrTransient) {
            console.warn('[Auth] Backend verify-firebase temporarily throttled:', verifyResp.status, message);
          } else {
            console.error('[Auth] Backend verify-firebase rejected:', verifyResp.status, message);
          }
          if (verifyResp.status === 401 || verifyResp.status === 403) {
            await signOutAllFirebaseInstances();
            authenticatedFirebaseUidRef.current = null;
          }
          setAuthError({
            code:
              verifyResp.status === 403
                ? 'auth/backend-rejected'
                : verifyResp.status === 429
                  ? 'auth/rate-limited'
                  : 'auth/backend-error',
            message,
          });
          const errWithStatus = new Error(message) as Error & { status?: number };
          errWithStatus.status = verifyResp.status;
          throw errWithStatus;
        }
        setAccountBanLock(null);

        authenticatedFirebaseUidRef.current = fbUser.uid;
        if (verifyData.dailyLoginStatus) {
          applyDailyLoginStatus(verifyData.dailyLoginStatus);
        }

        const srv = verifyData.user;
        const rawStatus = String(srv.accountStatus || 'active').toLowerCase();
        return {
          provider: opts?.preferredProvider || srv.provider || 'google',
          name: srv.name,
          identifier: srv.email || srv.phone || srv.publicId || srv.uid,
          photoUrl: srv.photoUrl || fbUser.photoURL || undefined,
          token: verifyData.token,
          uid: srv.uid,
          publicId: srv.publicId || srv.uid,
          handle: srv.handle,
          role: srv.role || 'normal_user',
          charmPoints: Number(srv.charmPoints ?? 0),
          vipLevel: Number(srv.vipLevel ?? 0),
          vipStatus: srv.vipStatus === 'Active' ? 'Active' : 'Not Active',
          vipGrowth: Number(srv.vipGrowth ?? 0),
          vipPlanLabel: srv.vipPlanLabel ?? null,
          coins: Number(srv.coins ?? 0),
          giftsReceived: Number(srv.giftsReceived ?? 0),
          accountStatus:
            rawStatus === 'banned'
              ? 'Banned'
              : rawStatus === 'suspended'
                ? 'Suspended'
                : 'Active',
          isNewUser: Boolean(verifyData.isNewUser),
          profileCompleted: srv.profileCompleted !== false && !verifyData.isNewUser,
        };
      })();

      inFlightVerifyRef.current = { uid: fbUser.uid, promise };
      try {
        return await promise;
      } finally {
        if (inFlightVerifyRef.current?.promise === promise) {
          inFlightVerifyRef.current = null;
        }
      }
    },
    [applyDailyLoginStatus, fetchAuthWithBackoff]
  );

  // Capture ?ref=CODE referral code from invite links on first load
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      const refCode = url.searchParams.get('ref')?.trim().toUpperCase();
      if (refCode) {
        localStorage.setItem('ogv_pending_ref', refCode);
        url.searchParams.delete('ref');
        window.history.replaceState(null, '', url.pathname + url.search);
      }
    } catch {
      // Ignore malformed URL
    }
  }, []);

  // Authoritative Firebase persistence + getRedirectResult + onAuthStateChanged + backend session restore
  useEffect(() => {
    let cancelled = false;
    startupDoneRef.current = false;
    setIsCheckingSession(true);
    setSessionError(null);

    const withTimeout = <T,>(promise: Promise<T>, ms: number, timeoutMessage: string): Promise<T> =>
      new Promise<T>((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error(timeoutMessage)), ms);
        promise.then(
          (val) => {
            window.clearTimeout(timer);
            resolve(val);
          },
          (err) => {
            window.clearTimeout(timer);
            reject(err);
          }
        );
      });

    let resolvedPrimaryAuth: Auth | null = auth;
    const authInstancesForListener = getAllAuthInstances();
    const unsubCallbacks = authInstancesForListener.map((inst) =>
      onAuthStateChanged(inst, async (fbUser) => {
        if (cancelled || !startupDoneRef.current || isLoggingOutRef.current || !fbUser) {
          return;
        }
        // Ignore stale cached users on secondary Firebase instances so another Gmail can never hijack login
        if (resolvedPrimaryAuth && inst !== resolvedPrimaryAuth) {
          return;
        }
        if (isAuthenticatedRef.current && authenticatedFirebaseUidRef.current === fbUser.uid) {
          return;
        }
        try {
          const payload = await verifyFirebaseUserPayload(fbUser, { forceRefresh: false });
          if (!cancelled && !isLoggingOutRef.current && !isAuthenticatedRef.current) {
            applyVerifiedPayloadToApp(payload);
          }
        } catch {
          // Error state and logging handled inside verifyFirebaseUserPayload
        }
      })
    );

    const unsubTokenCallbacks = authInstancesForListener.map((inst) =>
      onIdTokenChanged(inst, async (fbUser) => {
        if (
          cancelled ||
          !startupDoneRef.current ||
          isLoggingOutRef.current ||
          !fbUser ||
          !isAuthenticatedRef.current ||
          authenticatedFirebaseUidRef.current !== fbUser.uid ||
          (resolvedPrimaryAuth && inst !== resolvedPrimaryAuth)
        ) {
          return;
        }
        try {
          const freshToken = await fbUser.getIdToken(false);
          if (!freshToken || freshToken === lastFirebaseIdTokenRef.current) {
            return;
          }
          lastFirebaseIdTokenRef.current = freshToken;
          if (isRateLimitActive()) {
            return;
          }
          const resp = await fetch('/api/auth/verify-firebase', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ idToken: freshToken }),
          });
          if (resp.status === 429) {
            markRateLimited(parseRetryAfterMs(resp, 8_000));
            return;
          }
          if (resp.ok) {
            const data = (await resp.json().catch(() => null)) as { ok?: boolean; token?: string } | null;
            if (!cancelled && data?.ok && data.token) {
              authTokenRef.current = data.token;
              setApiAuthToken(data.token);
              setAuthToken(data.token);
            }
          }
        } catch {
          // Non-fatal silent token sync retry on next API call
        }
      })
    );

    (async () => {
      let transientFbVerifyErr: Error | null = null;
      try {
        await withTimeout(
          firebasePersistenceReady,
          8000,
          'Firebase persistence initialization timed out'
        ).catch((err) => {
          console.warn('[Auth] Persistence readiness warning:', err instanceof Error ? err.message : err);
        });

        // Resolve the single authoritative Firebase Auth instance for this domain first
        const domainResolution = await withTimeout(
          resolveAuthForCurrentDomain(),
          6000,
          'Domain check timed out'
        ).catch(() => ({
          auth,
          projectId: '',
          isDomainAuthorized: Boolean(auth),
          currentHost: typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '',
        }));
        const primaryAuth = domainResolution.auth || auth;
        resolvedPrimaryAuth = primaryAuth;

        if (primaryAuth) {
          // Always process redirect result on the authoritative Auth instance BEFORE backend cookies
          try {
            const redirectResult = await withTimeout(
              getRedirectResult(primaryAuth),
              15000,
              'Google redirect verification timed out. Please try again.'
            );
            if (!cancelled && redirectResult?.user) {
              await signOutOtherFirebaseInstances(primaryAuth);
              const payload = await verifyFirebaseUserPayload(redirectResult.user, {
                forceRefresh: true,
              });
              if (!cancelled) {
                applyVerifiedPayloadToApp(payload);
                return;
              }
            }
          } catch (redirectErr) {
            const isTimeout =
              redirectErr instanceof Error &&
              redirectErr.message.includes('timed out');
            const mapped = isTimeout
              ? { code: 'auth/redirect-timeout', message: redirectErr.message }
              : mapFirebaseAuthError(redirectErr);
            console.error('[Auth] getRedirectResult error:', mapped.code);
            if (!cancelled) {
              setAuthError(mapped);
              setIsAuthenticated(false);
              isAuthenticatedRef.current = false;
              authenticatedUidRef.current = null;
              authenticatedFirebaseUidRef.current = null;
            }
            return;
          }

          // Wait ONLY for the authoritative Auth instance to finish hydrating
          const authWithReady = primaryAuth as Auth & { authStateReady?: () => Promise<void> };
          if (typeof authWithReady.authStateReady === 'function') {
            await withTimeout(
              authWithReady.authStateReady(),
              8000,
              'Firebase authStateReady timed out'
            ).catch((err) => {
              console.warn('[Auth] authStateReady warning:', err instanceof Error ? err.message : err);
            });
          }

          const hydratedFbUser = primaryAuth.currentUser || null;
          if (!cancelled && hydratedFbUser) {
            void signOutOtherFirebaseInstances(primaryAuth);
          }

          // First try lightweight existing backend HTTP-only session cookie on reload
          // so refreshes do not hammer POST /api/auth/verify-firebase unnecessarily.
          try {
            const cookieResp = await fetchAuthWithBackoff(
              '/api/auth/session',
              { method: 'GET', credentials: 'include' },
              { timeoutMs: 16_000, maxRetries: 2, isCancelled: () => cancelled }
            );
            if (cookieResp.status === 403) {
              const banBody = (await cookieResp.json().catch(() => null)) as {
                banned?: boolean;
                ban?: AccountBanLockState;
              } | null;
              if (!cancelled && banBody?.banned && banBody.ban) {
                ogRealtime.disconnect();
                setAccountBanLock({
                  status: banBody.ban.status === 'suspended' ? 'suspended' : 'banned',
                  reason: banBody.ban.reason || 'Account policy violation',
                  durationDays: banBody.ban.durationDays ?? null,
                  expiresAt: banBody.ban.expiresAt ?? null,
                  isPermanent: Boolean(banBody.ban.isPermanent ?? !banBody.ban.expiresAt),
                });
                setIsAuthenticated(false);
                setSessionError(null);
                return;
              }
            }
            if (cookieResp.ok) {
              const data = (await cookieResp.json().catch(() => null)) as {
                ok?: boolean;
                token?: string | null;
                dailyLoginStatus?: DailyLoginStatus | null;
                user?: Parameters<typeof applyServerUserSnapshot>[0];
              } | null;
              if (!cancelled && data?.ok && data.user) {
                const fbEmail = hydratedFbUser?.email?.trim().toLowerCase() || null;
                const srvEmail = data.user.email?.trim().toLowerCase() || null;
                const isSameAccount = !hydratedFbUser || !fbEmail || !srvEmail || fbEmail === srvEmail;
                if (isSameAccount) {
                  if (data.token) {
                    authTokenRef.current = data.token;
                    setApiAuthToken(data.token);
                    setAuthToken(data.token);
                  }
                  authenticatedUidRef.current = data.user.uid;
                  if (hydratedFbUser) {
                    authenticatedFirebaseUidRef.current = hydratedFbUser.uid;
                  }
                  isAuthenticatedRef.current = true;
                  applyServerUserSnapshot(data.user);
                  if (data.dailyLoginStatus) {
                    applyDailyLoginStatus(data.dailyLoginStatus);
                  }
                  setAccountBanLock(null);
                  setAuthError(null);
                  setSessionError(null);
                  setIsAuthenticated(true);
                  return;
                }
              }
            }
          } catch (cookieErr) {
            if (cancelled || (cookieErr instanceof Error && cookieErr.message === 'AUTH_CHECK_CANCELLED')) {
              return;
            }
            transientFbVerifyErr =
              cookieErr instanceof Error ? cookieErr : new Error('Unable to verify your session right now.');
          }

          // If no valid cookie matched, exchange the hydrated Firebase user with backend
          if (!cancelled && hydratedFbUser) {
            try {
              const payload = await verifyFirebaseUserPayload(hydratedFbUser, {
                forceRefresh: false,
              });
              if (!cancelled) {
                applyVerifiedPayloadToApp(payload);
                return;
              }
            } catch (verifyErr) {
              if (cancelled || (verifyErr instanceof Error && verifyErr.message === 'AUTH_CHECK_CANCELLED')) {
                return;
              }
              const errStatus = (verifyErr as Error & { status?: number })?.status;
              if (errStatus === 401 || errStatus === 403) {
                if (!cancelled) {
                  setIsAuthenticated(false);
                  isAuthenticatedRef.current = false;
                  authenticatedUidRef.current = null;
                  authenticatedFirebaseUidRef.current = null;
                }
                return;
              }
              transientFbVerifyErr =
                verifyErr instanceof Error ? verifyErr : new Error('Unable to verify session right now.');
            }
          }
        } else {
          // No primary Firebase auth instance; fall back directly to HTTP-only session cookie
          const resp = await fetchAuthWithBackoff(
            '/api/auth/session',
            { method: 'GET', credentials: 'include' },
            { timeoutMs: 16_000, maxRetries: 2, isCancelled: () => cancelled }
          );
          if (resp.status === 403) {
            const banBody = (await resp.json().catch(() => null)) as {
              banned?: boolean;
              ban?: AccountBanLockState;
            } | null;
            if (!cancelled && banBody?.banned && banBody.ban) {
              ogRealtime.disconnect();
              setAccountBanLock({
                status: banBody.ban.status === 'suspended' ? 'suspended' : 'banned',
                reason: banBody.ban.reason || 'Account policy violation',
                durationDays: banBody.ban.durationDays ?? null,
                expiresAt: banBody.ban.expiresAt ?? null,
                isPermanent: Boolean(banBody.ban.isPermanent ?? !banBody.ban.expiresAt),
              });
              setIsAuthenticated(false);
              setSessionError(null);
              return;
            }
          }
          if (resp.ok) {
            const data = (await resp.json().catch(() => null)) as {
              ok?: boolean;
              token?: string | null;
              dailyLoginStatus?: DailyLoginStatus | null;
              user?: Parameters<typeof applyServerUserSnapshot>[0];
            } | null;
            if (!cancelled && data?.ok && data.user) {
              if (data.token) {
                authTokenRef.current = data.token;
                setApiAuthToken(data.token);
                setAuthToken(data.token);
              }
              authenticatedUidRef.current = data.user.uid;
              isAuthenticatedRef.current = true;
              applyServerUserSnapshot(data.user);
              if (data.dailyLoginStatus) {
                applyDailyLoginStatus(data.dailyLoginStatus);
              }
              setAccountBanLock(null);
              setAuthError(null);
              setSessionError(null);
              setIsAuthenticated(true);
              return;
            }
          }
        }

        if (!cancelled) {
          if (transientFbVerifyErr) {
            setSessionError(transientFbVerifyErr.message);
          }
          isAuthenticatedRef.current = false;
          authenticatedUidRef.current = null;
          authenticatedFirebaseUidRef.current = null;
          setIsAuthenticated(false);
          setVerifiedEmail(null);
          authTokenRef.current = null;
          setApiAuthToken(null);
          setAuthToken(null);
          setUserRole('normal_user');
        }
      } catch (err) {
        if (cancelled || (err instanceof Error && err.message === 'AUTH_CHECK_CANCELLED')) {
          return;
        }
        const rawMsg = err instanceof Error ? err.message : 'Unable to verify your session right now.';
        const isAbortOrTimeout =
          (err instanceof DOMException && err.name === 'AbortError') ||
          rawMsg.toLowerCase().includes('aborted') ||
          rawMsg.toLowerCase().includes('timed out');
        const msg = isAbortOrTimeout
          ? 'Connection timed out while checking your session. Please tap Retry.'
          : rawMsg;
        if (isAbortOrTimeout) {
          console.warn('[Auth] Startup session verification timed out:', msg);
        } else {
          console.error('[Auth] Startup session verification error:', msg);
        }
        if (!cancelled) {
          setSessionError(msg);
          isAuthenticatedRef.current = false;
          authenticatedUidRef.current = null;
          authenticatedFirebaseUidRef.current = null;
          setIsAuthenticated(false);
          setVerifiedEmail(null);
          authTokenRef.current = null;
          setApiAuthToken(null);
          setAuthToken(null);
        }
      } finally {
        startupDoneRef.current = true;
        if (!cancelled) {
          setIsCheckingSession(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      for (const unsub of unsubCallbacks) unsub();
      for (const unsub of unsubTokenCallbacks) unsub();
    };
  }, [
    applyDailyLoginStatus,
    applyServerUserSnapshot,
    applyVerifiedPayloadToApp,
    fetchAuthWithBackoff,
    verifyFirebaseUserPayload,
    sessionRetryNonce,
  ]);

  const hydrateBackendState = useCallback(
    async (opts?: { force?: boolean }) => {
      if (hydrateInFlightRef.current) {
        return hydrateInFlightRef.current;
      }
      if (!opts?.force && lastHydratedAtRef.current > 0 && Date.now() - lastHydratedAtRef.current < 2_500) {
        return;
      }
      if (!opts?.force && isRateLimitActive() && lastHydratedAtRef.current > 0) {
        return;
      }

      const run = (async () => {
        try {
          const bootResp = await apiFetch('/api/protected/bootstrap');

          if (bootResp.status === 403) {
            const banBody = (await bootResp.json().catch(() => null)) as {
              banned?: boolean;
              ban?: AccountBanLockState;
            } | null;
            if (banBody?.banned && banBody.ban) {
              ogRealtime.disconnect();
              setActiveRoomId(null);
              setUserSeatIndex(null);
              setAccountBanLock({
                status: banBody.ban.status === 'suspended' ? 'suspended' : 'banned',
                reason: banBody.ban.reason || 'Account policy violation',
                durationDays: banBody.ban.durationDays ?? null,
                expiresAt: banBody.ban.expiresAt ?? null,
                isPermanent: Boolean(banBody.ban.isPermanent ?? !banBody.ban.expiresAt),
              });
              return;
            }
          }

          if (!bootResp.ok) {
            return;
          }

          const boot = (await bootResp.json()) as {
            ok?: boolean;
            appConfig?: AppConfig;
            appTheme?: AppThemeConfig | null;
            homeBanners?: HomeBannerSlide[];
            grandOffers?: GrandOfferPackage[];
            onlineMembers?: OnlineMemberSummary[];
            totalOnlineCount?: number;
            shopItems?: ShopItem[];
            customGifts?: CustomGiftSubmission[];
            emotesCatalog?: EmoteCatalogItem[];
            profileAnimations?: ProfileAnimationItem[];
            unlockedProfileAnimations?: UserProfileAnimationRecord[];
            referralSummary?: ReferralSummary;
            gifts?: Array<{
              id: string;
              name: string;
              cost: number;
              charmValue: number;
              randomCoinsMin?: number;
              randomCoinsMax?: number;
              rarity?: string;
              category?: 'standard' | 'ring' | 'vip' | 'super';
              primaryColor?: string;
              secondaryColor?: string;
              description?: string;
              particleStyle?: string;
              giftNumber?: number;
              artworkUrl?: string | null;
              animationUrl?: string | null;
              animationDurationMs?: number | null;
              vipLevel?: number;
              minVipLevel?: number;
              fullScreenAnimation?: boolean;
              allowedUserUids?: string[];
            }>;
            user?: Parameters<typeof applyServerUserSnapshot>[0];
            wallet?: {
              coins?: number;
              isFrozen?: boolean;
            } | null;
            walletTransactions?: BackendWalletTx[];
            vipPackages?: Array<{ id: string; name: string; priceInr: number; durationDays?: number; grantedVipLevel?: number; perks?: string[] }>;
            coinPackages?: Array<{
              id: string;
              label: string;
              coins: number;
              baseCoins?: number;
              bonusCoins?: number;
              isFirstTopupBonus?: boolean;
              priceInr: number;
              highlight?: string;
            }>;
            firstTopupEligible?: boolean;
            firstVipEligible?: boolean;
            vipLevelConfigs?: VipLevelConfig[];
            vipBonusClaimedKeys?: string[];
            vipDecayConfig?: VipDecayConfig;
            vipPointLedger?: VipPointLedgerRecord[];
            vipSubscriptionHistory?: VipSubscriptionHistoryRecord[];
            cpState?: {
              cpPartner?: AvatarConfig['cpPartner'];
              proposals?: CpRequest[];
            };
            tasks?: Array<{
              id: string;
              title: string;
              subtitle?: string | null;
              rewardCoins: number;
              progress?: number;
              targetCount?: number;
              claimed?: boolean;
            }>;
            claimedTaskChests?: number[];
            events?: BackendEventRecord[];
            notifications?: BackendNotificationRecord[];
            orders?: BackendOrderRecord[];
            relationshipTags?: RelationshipTagSummary[];
            inventory?: Array<{
              itemId: string;
              quantity?: number;
              expiresAt?: string | null;
              cpUsesRemaining?: number;
              cpConsumedCount?: number;
            }>;
            rooms?: BackendRoomSummary[];
            recentExitedAtByRoomId?: Record<string, string>;
            roomHighLevelBenefits?: RoomLevelBenefitConfig[];
            nicknamesByUid?: Record<string, string>;
            userMusicTracks?: UserMusicTrack[];
            tasksMeta?: TasksResetMeta | null;
            dailyLoginStatus?: DailyLoginStatus | null;
            ogPacketBag?: OgPacketBagItem[];
            blockedUsers?: BlockedUserRecord[];
            dmThreads?: Array<{
              partnerUid: string;
              partnerName: string;
              partnerAvatarId?: string;
              partnerPhotoUrl?: string | null;
              partnerVipLevel?: number;
              partnerEquippedFrameId?: string | null;
              partnerRole?: AccountRole;
              partnerIsOfficialAdmin?: boolean;
              isOfficialPinned?: boolean;
              partnerCustomTitle?: UserCustomTitle | null;
              isFriend?: boolean;
              unreadCount?: number;
              lastMessage?: string;
              lastKind?: string;
              lastMessageAt?: string | null;
            }>;
            friendRelations?: Array<{
              id: number;
              status: string;
              direction: 'incoming' | 'outgoing';
              online?: boolean;
              lastSeenAt?: string | null;
              voiceRoomUid?: string | null;
              voiceRoomTitle?: string | null;
              voiceRoomJoinable?: boolean;
              activityStatus?: string;
              gameActivity?: FriendRecord['gameActivity'];
              createdAt?: string | null;
              updatedAt?: string | null;
              peer?: {
                uid: string;
                publicId?: string;
                name: string;
                photoUrl?: string | null;
                equippedFrameId?: string | null;
                vipLevel?: number;
                role?: AccountRole;
                isOfficialAdmin?: boolean;
              } | null;
            }>;
            moments?: Array<{
              id: string;
              authorUid: string;
              authorName: string;
              authorPhoto?: string | null;
              authorVipLevel?: number;
              authorEquippedFrameId?: string | null;
              authorIsOfficialAdmin?: boolean;
              authorRole?: string;
              mediaType?: string;
              mediaUrl?: string | null;
              caption?: string;
              visibility?: string;
              allowedUids?: string[];
              likesCount?: number;
              likedByMe?: boolean;
              createdAt?: string;
            }>;
            sharedMoments?: Array<{
              id: string;
              authorUid: string;
              authorName: string;
              authorPhoto?: string | null;
              authorVipLevel?: number;
              authorEquippedFrameId?: string | null;
              authorIsOfficialAdmin?: boolean;
              authorRole?: string;
              mediaType?: string;
              mediaUrl?: string | null;
              caption?: string;
              visibility?: string;
              allowedUids?: string[];
              likesCount?: number;
              likedByMe?: boolean;
              createdAt?: string;
            }>;
          };

          lastHydratedAtRef.current = Date.now();

          if (Array.isArray(boot.ogPacketBag)) {
            setOgPacketBag(boot.ogPacketBag);
          }
          if (boot.recentExitedAtByRoomId && typeof boot.recentExitedAtByRoomId === 'object') {
            setRecentExitedAtByRoomId(boot.recentExitedAtByRoomId);
          }
          if (Array.isArray(boot.roomHighLevelBenefits)) {
            setRoomHighLevelBenefits(boot.roomHighLevelBenefits);
          }
          if (boot.nicknamesByUid && typeof boot.nicknamesByUid === 'object') {
            setNicknamesByUid(boot.nicknamesByUid);
          }
          if (Array.isArray(boot.userMusicTracks)) {
            setUserMusicTracks(boot.userMusicTracks);
          }
          if (boot.tasksMeta) setTasksMeta(boot.tasksMeta);
          if (boot.dailyLoginStatus) applyDailyLoginStatus(boot.dailyLoginStatus);
          if (boot.appConfig) setAppConfig(boot.appConfig);
          if (boot.appTheme) setAppTheme(boot.appTheme);
          if (Array.isArray(boot.homeBanners)) setHomeBanners(boot.homeBanners);
          if (Array.isArray(boot.grandOffers)) setGrandOffers(boot.grandOffers);
          if (Array.isArray(boot.onlineMembers)) setOnlineMembers(boot.onlineMembers);
          if (typeof boot.totalOnlineCount === 'number') setTotalOnlineCount(boot.totalOnlineCount);
          if (Array.isArray(boot.shopItems) && boot.shopItems.length > 0) {
            setShopItems(boot.shopItems);
            setDynamicShopItemsCache(boot.shopItems);
          }
          if (Array.isArray(boot.customGifts)) {
            setCustomGifts(boot.customGifts);
          }
          if (Array.isArray(boot.emotesCatalog)) {
            setEmotesCatalog(boot.emotesCatalog);
          }
          if (Array.isArray(boot.profileAnimations)) {
            setProfileAnimationsCatalog(boot.profileAnimations);
          }
          if (Array.isArray(boot.unlockedProfileAnimations)) {
            setUserProfileAnimations(boot.unlockedProfileAnimations);
          }
          if (Array.isArray(boot.blockedUsers)) {
            setBlockedUsers(boot.blockedUsers);
          }
          if (Array.isArray(boot.gifts) && boot.gifts.length > 0) {
            setServerGifts(
              boot.gifts.map((g, idx) => ({
                id: String(g.id),
                name: String(g.name),
                cost: Number(g.cost ?? 10),
                charmValue: Number(g.charmValue ?? 10),
                randomCoinsMin: Number(g.randomCoinsMin ?? 5),
                randomCoinsMax: Number(g.randomCoinsMax ?? 15),
                rarity: (['Standard', 'Signature', 'Mythic'].includes(String(g.rarity))
                  ? g.rarity
                  : 'Standard') as VirtualGift['rarity'],
                category: (['standard', 'ring', 'vip', 'super'].includes(String(g.category))
                  ? g.category
                  : 'standard') as VirtualGift['category'],
                vipLevel: typeof g.vipLevel === 'number' ? g.vipLevel : undefined,
                minVipLevel: typeof g.minVipLevel === 'number' ? g.minVipLevel : undefined,
                fullScreenAnimation: typeof g.fullScreenAnimation === 'boolean' ? g.fullScreenAnimation : undefined,
                allowedUserUids: Array.isArray(g.allowedUserUids) ? g.allowedUserUids.map(String) : undefined,
                primaryColor: String(g.primaryColor || '#A855F7'),
                secondaryColor: String(g.secondaryColor || '#38BDF8'),
                description: String(g.description || ''),
                particleStyle: (g.particleStyle || 'heart') as VirtualGift['particleStyle'],
                giftNumber: Number(g.giftNumber ?? idx + 1),
                customArtworkUrl: g.artworkUrl || undefined,
                customVideoUrl: g.animationUrl || undefined,
                animationDurationMs: Math.max(7000, Number(g.animationDurationMs ?? 7000)),
                isCustomApproved:
                  String(g.id).startsWith('gift-cg-') || Boolean(g.artworkUrl || g.animationUrl),
              }))
            );
          }
          if (boot.referralSummary) {
            setReferralSummary(boot.referralSummary);
          }
          if (boot.user) applyServerUserSnapshot(boot.user);
          if (boot.wallet) {
            if (typeof boot.wallet.coins === 'number') setCoins(Number(boot.wallet.coins));
            if (typeof boot.wallet.isFrozen === 'boolean') setWalletFrozen(Boolean(boot.wallet.isFrozen));
          }
          if (Array.isArray(boot.walletTransactions)) {
            setWalletTransactions(boot.walletTransactions);
          }
          if (boot.vipDecayConfig) setVipDecayConfig(boot.vipDecayConfig);
          if (Array.isArray(boot.vipPointLedger)) setVipPointLedger(boot.vipPointLedger);
          if (Array.isArray(boot.vipSubscriptionHistory)) setVipSubscriptionHistory(boot.vipSubscriptionHistory);
          if (Array.isArray(boot.relationshipTags)) setRelationshipTags(boot.relationshipTags);
          if (boot.cpState) {
            setUserProfile((prev) => ({ ...prev, cpPartner: boot.cpState!.cpPartner ?? null }));
            if (Array.isArray(boot.cpState.proposals)) setCpRequests(boot.cpState.proposals);
          }
          if (Array.isArray(boot.vipPackages) && boot.vipPackages.length > 0) {
            setVipPackages(
              boot.vipPackages.map((p) => ({
                id: p.id,
                name: p.name,
                priceInr: Number(p.priceInr),
                durationDays: Number(p.durationDays ?? 30),
                vipLevel: Number(p.grantedVipLevel ?? 1),
                perks: Array.isArray(p.perks) ? p.perks : [],
              }))
            );
          }
          if (Array.isArray(boot.coinPackages) && boot.coinPackages.length > 0) {
            setCoinPackages(
              boot.coinPackages.map((c) => ({
                id: c.id,
                label: c.label,
                coins: Number(c.coins) + (c.isFirstTopupBonus ? 0 : Number(c.bonusCoins ?? 0)),
                baseCoins: c.baseCoins !== undefined ? Number(c.baseCoins) : Number(c.coins),
                bonusCoins: Number(c.bonusCoins ?? 0),
                isFirstTopupBonus: Boolean(c.isFirstTopupBonus),
                priceInr: Number(c.priceInr),
                highlight: c.highlight,
              }))
            );
          }
          if (boot.firstTopupEligible !== undefined) {
            setFirstTopupEligible(Boolean(boot.firstTopupEligible));
          }
          if (boot.firstVipEligible !== undefined) {
            setFirstVipEligible(Boolean(boot.firstVipEligible));
          }
          if (Array.isArray(boot.vipLevelConfigs)) {
            setVipLevelConfigs(boot.vipLevelConfigs);
          }
          const bootAny = boot as unknown as Record<string, unknown>;
          if (Array.isArray(bootAny.roomLevelConfigs)) {
            setRoomLevelConfigs(bootAny.roomLevelConfigs as RoomLevelConfigRecord[]);
          }
          if (Array.isArray(bootAny.animatedSeatStyles)) {
            setAnimatedSeatStyles(bootAny.animatedSeatStyles as AnimatedSeatStyleRecord[]);
          }
          if (Array.isArray(bootAny.roomBackgrounds)) {
            setCuratedRoomBackgrounds(bootAny.roomBackgrounds as CuratedRoomBackgroundRecord[]);
          }
          if (Array.isArray(bootAny.vipFeatureUnlocks)) {
            const cfgMap: VipFeatureUnlocksConfig = { rules: bootAny.vipFeatureUnlocks };
            for (const rule of bootAny.vipFeatureUnlocks as Array<{ key?: string; minVipLevel?: number; enabled?: boolean }>) {
              if (rule && typeof rule.key === 'string' && typeof rule.minVipLevel === 'number') {
                (cfgMap as Record<string, unknown>)[rule.key] = rule.enabled === false ? 99 : rule.minVipLevel;
              }
            }
            setVipFeatureUnlocks(cfgMap);
          } else if (bootAny.vipFeatureUnlocks && typeof bootAny.vipFeatureUnlocks === 'object') {
            setVipFeatureUnlocks(bootAny.vipFeatureUnlocks as VipFeatureUnlocksConfig);
          }
          if (Array.isArray(boot.vipBonusClaimedKeys)) {
            setVipBonusClaimedKeys(boot.vipBonusClaimedKeys.map(String));
          }
          if (Array.isArray(boot.tasks)) {
            setDailyTasks(
              boot.tasks.map((t) => ({
                id: String(t.id),
                title: String(t.title),
                subtitle: t.subtitle ? String(t.subtitle) : undefined,
                rewardCoins: Number(t.rewardCoins ?? 0),
                progress: Number(t.progress ?? 0),
                target: Number(t.targetCount ?? 1),
                claimed: Boolean(t.claimed),
              }))
            );
            const checkin = boot.tasks.find((t) => t.id === 'task-checkin');
            if (checkin) setDailyLoginClaimed(Boolean(checkin.claimed));
          }
          if (Array.isArray(boot.claimedTaskChests)) {
            setClaimedTaskChests(boot.claimedTaskChests.map(Number));
          }
          if (Array.isArray(boot.events)) setEvents(boot.events);
          if (Array.isArray(boot.notifications)) setNotifications(boot.notifications);
          if (Array.isArray(boot.orders)) setOrders(boot.orders);

          if (Array.isArray(boot.inventory)) {
            const now = Date.now();
            const ids: string[] = [];
            const expiries: Record<string, number> = {};
            const cpMap: Record<string, number> = {};
            const qtyMap: Record<string, number> = {};
            for (const row of boot.inventory) {
              if (row.expiresAt) {
                const expMs = new Date(row.expiresAt).getTime();
                if (expMs <= now) continue;
                expiries[row.itemId] = expMs;
              }
              if (!ids.includes(row.itemId)) ids.push(row.itemId);
              cpMap[row.itemId] =
                Number(row.cpConsumedCount ?? 0) > 0 ? 0 : Number(row.cpUsesRemaining ?? 1);
              qtyMap[row.itemId] = Math.max(1, Number(row.quantity ?? 1));
            }
            setOwnedItemIds(ids);
            setOwnedItemExpiries(expiries);
            setRingCpRemainingById(cpMap);
            setTokenQtyById(qtyMap);
          }

          if (Array.isArray(boot.rooms)) {
            const currentUid = boot.user?.uid ?? userProfileRef.current.uid ?? authenticatedUidRef.current ?? '';
            setHasCreatedRoom(boot.rooms.some((r) => !r.isOfficial && r.ownerUid === currentUid));
            setRooms((prev) =>
              boot.rooms!.map((br) =>
                mapBackendRoomToVoiceRoom(
                  br,
                  currentUid,
                  prev.find((p) => p.id === br.id)
                )
              )
            );
          }

          if (Array.isArray(boot.friendRelations)) {
            const acceptedFriends: FriendRecord[] = [];
            const outgoingIds: string[] = [];
            const incomingPending: Array<{
              id: number;
              requesterUid: string;
              name: string;
              publicId: string;
              photoUrl?: string;
              createdAt?: string;
            }> = [];
            for (const rel of boot.friendRelations) {
              if (!rel.peer) continue;
              if (rel.status === 'accepted') {
                const peerPublicId = rel.peer.publicId || rel.peer.uid;
                const vRoomUid = rel.voiceRoomUid || undefined;
                const vRoomTitle = rel.voiceRoomTitle || undefined;
                const activityStatus =
                  rel.activityStatus ||
                  (vRoomUid
                    ? 'In Voice Room'
                    : rel.gameActivity?.gameLabel
                      ? `In ${rel.gameActivity.gameLabel}`
                      : rel.online
                        ? 'Online'
                        : 'Offline');
                acceptedFriends.push({
                  uid: peerPublicId,
                  publicId: peerPublicId,
                  name: rel.peer.name,
                  avatarId: peerPublicId,
                  photoUrl: rel.peer.photoUrl || undefined,
                  equippedFrameId: rel.peer.equippedFrameId ?? null,
                  isOfficialAdmin:
                    rel.peer.isOfficialAdmin !== undefined
                      ? Boolean(rel.peer.isOfficialAdmin)
                      : isOfficialAppAdminRole(rel.peer.role),
                  vipLevel: Number(rel.peer.vipLevel ?? 0),
                  online: Boolean(rel.online || vRoomUid || rel.gameActivity),
                  lastSeenAt: rel.lastSeenAt ?? null,
                  voiceRoomUid: vRoomUid,
                  voiceRoomTitle: vRoomTitle,
                  voiceRoomJoinable: rel.voiceRoomJoinable ?? Boolean(vRoomUid),
                  gameActivity: rel.gameActivity ?? null,
                  activityStatus,
                  status: activityStatus,
                  createdAt: rel.createdAt ?? null,
                  updatedAt: rel.updatedAt ?? null,
                });
              } else if (rel.status === 'pending' && rel.direction === 'incoming') {
                incomingPending.push({
                  id: rel.id,
                  requesterUid: rel.peer.uid,
                  name: rel.peer.name,
                  publicId: rel.peer.publicId || rel.peer.uid,
                  photoUrl: rel.peer.photoUrl || undefined,
                  createdAt: rel.createdAt || undefined,
                });
              } else if (rel.status === 'pending' && rel.direction === 'outgoing') {
                if (rel.peer.uid) outgoingIds.push(rel.peer.uid);
                if (rel.peer.publicId) outgoingIds.push(rel.peer.publicId);
              }
            }
            incomingPending.sort((a, b) => {
              const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
              const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
              return tb - ta;
            });

            const backendDmThreads = Array.isArray(boot.dmThreads) ? boot.dmThreads : [];
            const dmMetaByPartner = new Map(backendDmThreads.map((dt) => [dt.partnerUid, dt]));

            setFriends(acceptedFriends);
            setOutgoingPendingFriendUids(Array.from(new Set(outgoingIds)));
            setPendingFriendRequests(incomingPending);
            setChatThreads((prev) => {
              const existingMap = new Map<string, ChatThread>();
              for (const t of prev) {
                existingMap.set(t.friendUid, t);
                if (t.friendPublicId) existingMap.set(t.friendPublicId, t);
              }
              const nextThreads: ChatThread[] = [];
              const seenUids = new Set<string>();
              for (const fr of acceptedFriends) {
                const cur = existingMap.get(fr.uid) || (fr.publicId ? existingMap.get(fr.publicId) : undefined);
                const dmMeta = dmMetaByPartner.get(fr.uid) || (fr.publicId ? dmMetaByPartner.get(fr.publicId) : undefined);
                seenUids.add(fr.uid);
                if (fr.publicId) seenUids.add(fr.publicId);
                if (cur) {
                  nextThreads.push({
                    ...cur,
                    friendPublicId: fr.publicId || fr.uid,
                    friendName: fr.name,
                    photoUrl: fr.photoUrl,
                    friendVipLevel: fr.vipLevel,
                    friendRole: dmMeta?.partnerRole ?? cur.friendRole,
                    friendCustomTitle: dmMeta?.partnerCustomTitle ?? cur.friendCustomTitle ?? null,
                    equippedFrameId: dmMeta?.partnerEquippedFrameId ?? fr.equippedFrameId ?? null,
                    isOfficialAdmin:
                      dmMeta?.partnerIsOfficialAdmin ??
                      fr.isOfficialAdmin ??
                      isOfficialAppAdminRole(dmMeta?.partnerRole ?? cur.friendRole),
                    isOfficialPinned: Boolean(dmMeta?.isOfficialPinned || cur.isOfficialPinned),
                    online: fr.online,
                    lastSeenAt: fr.lastSeenAt ?? null,
                    voiceRoomUid: fr.voiceRoomUid,
                    voiceRoomTitle: fr.voiceRoomTitle,
                    status: fr.status,
                    lastMessagePreview: dmMeta?.lastMessage ?? cur.lastMessagePreview,
                    lastMessageAt: dmMeta?.lastMessageAt ?? cur.lastMessageAt ?? null,
                    unread: dmMeta ? Math.max(cur.unread, Number(dmMeta.unreadCount ?? 0)) : cur.unread,
                  });
                } else {
                  nextThreads.push({
                    friendUid: fr.uid,
                    friendPublicId: fr.publicId || fr.uid,
                    friendName: fr.name,
                    avatarId: fr.avatarId,
                    photoUrl: fr.photoUrl,
                    friendVipLevel: fr.vipLevel,
                    friendRole: dmMeta?.partnerRole,
                    friendCustomTitle: dmMeta?.partnerCustomTitle ?? null,
                    equippedFrameId: dmMeta?.partnerEquippedFrameId ?? fr.equippedFrameId ?? null,
                    isOfficialAdmin:
                      dmMeta?.partnerIsOfficialAdmin ??
                      fr.isOfficialAdmin ??
                      isOfficialAppAdminRole(dmMeta?.partnerRole),
                    isOfficialPinned: Boolean(dmMeta?.isOfficialPinned),
                    online: fr.online,
                    lastSeenAt: fr.lastSeenAt ?? null,
                    voiceRoomUid: fr.voiceRoomUid,
                    voiceRoomTitle: fr.voiceRoomTitle,
                    status: fr.status,
                    lastMessagePreview: dmMeta?.lastMessage,
                    lastMessageAt: dmMeta?.lastMessageAt ?? null,
                    unread: Number(dmMeta?.unreadCount ?? 0),
                    messages: [],
                  });
                }
              }
              for (const dt of backendDmThreads) {
                if (!dt.partnerUid || seenUids.has(dt.partnerUid)) continue;
                seenUids.add(dt.partnerUid);
                const cur = existingMap.get(dt.partnerUid);
                nextThreads.push({
                  friendUid: dt.partnerUid,
                  friendPublicId: dt.partnerUid,
                  friendName: dt.partnerName || 'Player',
                  avatarId: dt.partnerAvatarId || dt.partnerUid,
                  photoUrl: dt.partnerPhotoUrl || undefined,
                  friendPhotoUrl: dt.partnerPhotoUrl || undefined,
                  friendVipLevel: Number(dt.partnerVipLevel ?? 0),
                  friendRole: dt.partnerRole ?? cur?.friendRole,
                  friendCustomTitle: dt.partnerCustomTitle ?? null,
                  equippedFrameId: dt.partnerEquippedFrameId ?? null,
                  isOfficialAdmin:
                    Boolean(dt.partnerIsOfficialAdmin) ||
                    isOfficialAppAdminRole(dt.partnerRole ?? cur?.friendRole),
                  isOfficialPinned: Boolean(dt.isOfficialPinned),
                  status: 'Online',
                  online: Boolean(dt.isOfficialPinned),
                  lastMessagePreview: dt.lastMessage,
                  lastMessageAt: dt.lastMessageAt ?? cur?.lastMessageAt ?? null,
                  unread: Number(dt.unreadCount ?? cur?.unread ?? 0),
                  messages: cur?.messages ?? [],
                });
              }
              return sortChatThreadsNewestFirst(nextThreads);
            });
          }

          if (Array.isArray(boot.moments)) {
            setMoments(
              boot.moments.map((p) => ({
                id: p.id,
                authorUid: p.authorUid,
                authorName: p.authorName,
                authorPhotoUrl: p.authorPhoto || null,
                authorVipLevel: Number(p.authorVipLevel ?? 0),
                authorEquippedFrameId: p.authorEquippedFrameId ?? null,
                authorIsOfficialAdmin: Boolean(p.authorIsOfficialAdmin),
                authorRole: p.authorRole,
                avatarId: p.authorUid || 'member',
                mediaType: p.mediaType === 'video' ? 'video' : 'photo',
                mediaUrl: p.mediaUrl || undefined,
                mediaTitle: `${p.authorName}'s Moment`,
                caption: p.caption || '',
                visibility: p.visibility === 'selected' ? 'selected' : 'public',
                allowedUids: Array.isArray(p.allowedUids) ? p.allowedUids : [],
                mediaGradient:
                  p.mediaType === 'video'
                    ? 'linear-gradient(135deg, #4c0519 0%, #7c2d12 45%, #0f172a 100%)'
                    : 'linear-gradient(135deg, #064e3b 0%, #1e3a8a 50%, #090b12 100%)',
                timestamp: p.createdAt ? new Date(p.createdAt).toLocaleString() : 'Recently',
                likes: Number(p.likesCount ?? 0),
                liked: Boolean(p.likedByMe),
              }))
            );
          }

          if (Array.isArray(boot.sharedMoments)) {
            setSharedMoments(
              boot.sharedMoments.map((p) => ({
                id: p.id,
                authorUid: p.authorUid,
                authorName: p.authorName,
                authorPhotoUrl: p.authorPhoto || null,
                authorVipLevel: Number(p.authorVipLevel ?? 0),
                authorEquippedFrameId: p.authorEquippedFrameId ?? null,
                authorIsOfficialAdmin: Boolean(p.authorIsOfficialAdmin),
                authorRole: p.authorRole,
                avatarId: p.authorUid || 'member',
                mediaType: p.mediaType === 'video' ? 'video' : 'photo',
                mediaUrl: p.mediaUrl || undefined,
                mediaTitle: `${p.authorName}'s Moment`,
                caption: p.caption || '',
                visibility: p.visibility === 'selected' ? 'selected' : 'public',
                allowedUids: Array.isArray(p.allowedUids) ? p.allowedUids : [],
                mediaGradient:
                  p.mediaType === 'video'
                    ? 'linear-gradient(135deg, #4c0519 0%, #7c2d12 45%, #0f172a 100%)'
                    : 'linear-gradient(135deg, #064e3b 0%, #1e3a8a 50%, #090b12 100%)',
                timestamp: p.createdAt ? new Date(p.createdAt).toLocaleString() : 'Recently',
                likes: Number(p.likesCount ?? 0),
                liked: Boolean(p.likedByMe),
              }))
            );
          }
        } catch {
          // Network retry handled naturally on next action or WS event
        }
      })();
      hydrateInFlightRef.current = run;
      try {
        await run;
      } finally {
        if (hydrateInFlightRef.current === run) {
          hydrateInFlightRef.current = null;
        }
      }
    },
    [applyDailyLoginStatus, applyServerUserSnapshot]
  );

  useEffect(() => {
    if (isAuthenticated) {
      void hydrateBackendState({ force: true });
    }
  }, [isAuthenticated, hydrateBackendState]);

  // Auto-refresh Daily Tasks & 100K Daily Login Bonus at 00:00 Server Time (UTC)
  useEffect(() => {
    if (!isAuthenticated || !tasksMeta?.nextResetAt) return;
    const targetMs = new Date(tasksMeta.nextResetAt).getTime();
    if (!Number.isFinite(targetMs)) return;
    const delayMs = Math.max(1500, Math.min(86_400_000, targetMs - Date.now() + 1200));
    const timer = window.setTimeout(() => {
      dailyRewardToastKeyRef.current = null;
      void apiFetch('/api/tasks')
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { tasksMeta?: TasksResetMeta | null } | null) => {
          if (d?.tasksMeta) setTasksMeta(d.tasksMeta);
        })
        .catch(() => {});
      void hydrateBackendState({ force: true });
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [isAuthenticated, tasksMeta?.nextResetAt, hydrateBackendState]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (isAuthenticatedRef.current) {
        void hydrateBackendState();
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [hydrateBackendState]);

  const myCharmLevel = getCharmLevelInfo(charm).current.level;
  useEffect(() => {
    if (!isAuthenticated || !userProfile.uid) return;
    const timer = window.setTimeout(() => {
      const isOfficial = isOfficialAppAdminRole(userRole);
      void syncOwnFirestorePresenceAndProfile({
        publicId: userProfile.publicId || userProfile.uid,
        name: userProfile.name,
        handle: userProfile.handle,
        photoUrl: userProfile.photoUrl ?? null,
        equippedFrameId: equippedItems.frame ?? null,
        isOfficialAdmin: isOfficial,
        vipLevel: vipStatus === 'Active' ? subscribedVipLevel : 0,
        charmLevel: myCharmLevel,
        online: true,
        email: userProfile.email ?? null,
      });
      if (isOfficial) {
        void syncOwnOfficialAdminFrameInFirestore({
          publicId: userProfile.publicId || userProfile.uid,
          role: userRole,
        });
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [
    isAuthenticated,
    userProfile.uid,
    userProfile.publicId,
    userProfile.name,
    userProfile.handle,
    userProfile.photoUrl,
    userProfile.email,
    userRole,
    equippedItems.frame,
    vipStatus,
    subscribedVipLevel,
    myCharmLevel,
  ]);

  // Server determines authoritative active VIP tier (0 when Not Active, >= 1 when Active)
  const effectiveVipLevel = vipStatus === 'Active' ? Math.max(1, Math.min(20, subscribedVipLevel)) : 0;

  const handleClaimReferralCode = useCallback(
    async (rawCode: string): Promise<{ ok: boolean; message: string }> => {
      const inviteCode = rawCode.trim().toUpperCase();
      if (!inviteCode) {
        return { ok: false, message: 'Enter an invite code to claim your reward.' };
      }
      try {
        const resp = await apiFetch('/api/referrals/claim', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ inviteCode }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          rewardCoins?: number;
          inviterPublicId?: string;
          user?: Parameters<typeof applyServerUserSnapshot>[0];
          referralSummary?: ReferralSummary;
        };
        if (!resp.ok || !data.ok) {
          return { ok: false, message: data.error || 'Could not claim invite code.' };
        }
        if (typeof window !== 'undefined') {
          localStorage.removeItem('ogv_pending_ref');
        }
        if (data.user) applyServerUserSnapshot(data.user);
        if (data.referralSummary) setReferralSummary(data.referralSummary);
        soundFx.playVictory();
        const msg = `Referral linked! +${Number(data.rewardCoins ?? 25000).toLocaleString()} Coins credited.`;
        showToast(msg);
        void hydrateBackendState();
        return { ok: true, message: msg };
      } catch {
        return { ok: false, message: 'Network error claiming invite code.' };
      }
    },
    [apiFetch, applyServerUserSnapshot, hydrateBackendState, showToast]
  );

  useEffect(() => {
    if (!isAuthenticated || !referralSummary || typeof window === 'undefined') return;
    const pendingRef = localStorage.getItem('ogv_pending_ref')?.trim().toUpperCase();
    if (!pendingRef) return;
    if (
      referralSummary.referredByPublicId ||
      pendingRef === referralSummary.inviteCode.toUpperCase() ||
      pendingRef === (userProfile.publicId || '').toUpperCase()
    ) {
      localStorage.removeItem('ogv_pending_ref');
      return;
    }
    void handleClaimReferralCode(pendingRef).then((res) => {
      if (!res.ok) {
        localStorage.removeItem('ogv_pending_ref');
      }
    });
  }, [isAuthenticated, referralSummary, userProfile.publicId, handleClaimReferralCode]);

  const inspectUserProfile = useCallback(
    (profile: PublicUserProfile) => {
      setInspectedUser(profile);
      const lookupId = profile.avatar.publicId || profile.avatar.uid;
      if (!lookupId) return;
      void apiFetch(`/api/users/${encodeURIComponent(lookupId)}/profile`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { ok?: boolean; profile?: PublicUserProfile } | null) => {
          if (d?.ok && d.profile) {
            setInspectedUser(d.profile);
          }
        })
        .catch(() => {});
    },
    [apiFetch]
  );

  const inspectUserById = useCallback(
    (uidOrPublicId: string) => {
      const clean = uidOrPublicId.trim();
      if (!clean) return;
      void apiFetch(`/api/users/${encodeURIComponent(clean)}/profile`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { ok?: boolean; profile?: PublicUserProfile } | null) => {
          if (d?.ok && d.profile) {
            setInspectedUser(d.profile);
          } else {
            showToast('Player profile could not be loaded.');
          }
        })
        .catch(() => showToast('Unable to load user profile.'));
    },
    [apiFetch, showToast]
  );

  const activeRoom = activeRoomId ? (rooms.find((r) => r.id === activeRoomId) ?? null) : null;

  const approvedCustomGifts: VirtualGift[] = customGifts
    .filter((g) => g.status === 'approved')
    .map((g, idx) => ({
      id: g.id,
      name: g.name,
      cost: g.cost,
      charmValue: g.charmValue,
      randomCoinsMin: Math.max(5, Math.round(g.cost * 0.08)),
      randomCoinsMax: Math.max(15, Math.round(g.cost * 0.2)),
      rarity: g.cost >= 1500 ? 'Mythic' : g.cost >= 300 ? 'Signature' : 'Standard',
      primaryColor: g.primaryColor,
      secondaryColor: g.secondaryColor,
      description: g.description,
      particleStyle: g.particleStyle,
      giftNumber: 900 + idx,
      customArtworkUrl: g.artworkUrl,
      customVideoUrl: g.animationVideoUrl,
      isCustomApproved: true,
    }));

  const allGifts: VirtualGift[] =
    serverGifts.length > 0 ? serverGifts : [...VIRTUAL_GIFTS, ...approvedCustomGifts];

  const equippedBubbleColor = shopItems.find((i) => i.id === equippedItems.bubble)?.previewColor;
  const equippedFrameId = equippedItems.frame;
  const equippedSeatEffect = shopItems.find((i) => i.id === equippedItems['seat-fx'])?.name;

  const unreadChats = chatThreads.reduce((sum, t) => sum + t.unread, 0);

  const handleToggleSpeaker = () => {
    setSpeakerEnabled((prev) => {
      const next = !prev;
      soundFx.enabled = next;
      ogRealtime.setSpeakerMuted(!next);
      if (next) {
        void ogRealtime.unlockAudioPlayback();
        soundFx.playMove();
      }
      return next;
    });
  };

  // Full audio teardown: call ONLY when leaving the voice room, kicked, or signing out
  const stopMicrophone = useCallback(() => {
    roomParticipantUidsRef.current = [];
    prevSpeakingEmitRef.current = false;
    pendingSeatOpRef.current = null;
    pendingMuteOpRef.current = null;
    setIsLiveMicActive(false);
    ogRealtime.leaveVoiceAudio();
  }, []);

  // Release local microphone ONLY while keeping remote room audio playback active (for audience listeners)
  const releaseLocalMicKeepListening = useCallback(() => {
    prevSpeakingEmitRef.current = false;
    setIsLiveMicActive(false);
    ogRealtime.stopLocalMicOnly();
    const roomId = activeRoomIdRef.current;
    if (roomId) {
      void ogRealtime.syncRoomPeers(roomId, roomParticipantUidsRef.current, {
        seated: false,
        muted: true,
      });
    }
  }, []);

  const hydrateBackendStateRef = useRef(hydrateBackendState);
  const enqueueGiftAnimationRef = useRef(enqueueGiftAnimation);
  const apiFetchRef = useRef(apiFetch);
  const showToastRef = useRef(showToast);
  const stopMicrophoneRef = useRef(stopMicrophone);
  const releaseLocalMicKeepListeningRef = useRef(releaseLocalMicKeepListening);

  useEffect(() => {
    userProfileRef.current = userProfile;
  }, [userProfile]);

  useEffect(() => {
    effectiveVipLevelRef.current = effectiveVipLevel;
  }, [effectiveVipLevel]);

  useEffect(() => {
    charmRef.current = charm;
  }, [charm]);

  useEffect(() => {
    equippedBubbleColorRef.current = equippedBubbleColor;
  }, [equippedBubbleColor]);

  useEffect(() => {
    authTokenRef.current = authToken;
    setApiAuthToken(authToken);
    ogRealtime.updateAuthToken(authToken);
  }, [authToken]);

  useEffect(() => {
    hydrateBackendStateRef.current = hydrateBackendState;
    enqueueGiftAnimationRef.current = enqueueGiftAnimation;
    apiFetchRef.current = apiFetch;
    showToastRef.current = showToast;
    stopMicrophoneRef.current = stopMicrophone;
    releaseLocalMicKeepListeningRef.current = releaseLocalMicKeepListening;
  }, [
    hydrateBackendState,
    enqueueGiftAnimation,
    apiFetch,
    showToast,
    stopMicrophone,
    releaseLocalMicKeepListening,
  ]);

  useEffect(() => {
    activeRoomIdRef.current = activeRoomId;
  }, [activeRoomId]);

  useEffect(() => {
    userSeatIndexRef.current = userSeatIndex;
  }, [userSeatIndex]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('ogv_voice_speaker_vol', String(voiceSpeakerVolume));
    }
    ogRealtime.setSpeakerVolume(voiceSpeakerVolume);
  }, [voiceSpeakerVolume]);

  useEffect(() => {
    isMicMutedRef.current = isMicMuted;
  }, [isMicMuted]);

  useEffect(() => {
    return ogRealtime.onAudioAlertStateChange((alertState) => {
      setVoiceAudioBlocked(alertState.audioPlaybackBlocked);
      setIsLiveMicActive(
        Boolean(
          userSeatIndexRef.current !== null &&
            !isMicMutedRef.current &&
            alertState.isLocalMicLive
        )
      );
    });
  }, []);

  // Connect persistent WebSocket hub when authenticated (NEVER disconnect on token/profile/callback updates!)
  useEffect(() => {
    if (!isAuthenticated || !userProfile.uid) {
      ogRealtime.disconnect();
      return;
    }

    ogRealtime.connect(authTokenRef.current, userProfile.uid);

    const unsubscribe = ogRealtime.subscribe((msg) => {
      const type = String(msg.type || '');

      if (type === 'error') {
        if (msg.message) showToastRef.current(String(msg.message));
        return;
      }

      if (type === 'welcome') {
        if (activeRoomIdRef.current) {
          const rId = activeRoomIdRef.current;
          const existingSessionId = roomSessionIdByRoomRef.current.get(rId);
          ogRealtime.send({
            type: 'room:join',
            roomId: rId,
            ...(existingSessionId ? { roomSessionId: existingSessionId } : {}),
            isMuted: isMicMutedRef.current,
          });
        }
        return;
      }

      if (type === 'room:list-updated') {
        if (typeof msg.removedRoomId === 'string' && msg.removedRoomId) {
          const removedId = msg.removedRoomId;
          setRooms((prev) => prev.filter((r) => r.id !== removedId));
        }
        if (roomsRefreshTimerRef.current) {
          window.clearTimeout(roomsRefreshTimerRef.current);
        }
        // Debounce + add jitter (400–1200ms) so concurrent clients do not burst /api/rooms simultaneously
        const jitterMs = 400 + Math.floor(Math.random() * 800);
        roomsRefreshTimerRef.current = window.setTimeout(() => {
          roomsRefreshTimerRef.current = null;
          if (isRateLimitActive() || document.visibilityState === 'hidden') return;
          void apiFetchRef.current('/api/rooms')
            .then((r) => (r.ok ? r.json() : null))
            .then((d: { ok?: boolean; rooms?: BackendRoomSummary[] } | null) => {
              if (!d?.ok || !Array.isArray(d.rooms)) return;
              const currentUid = authenticatedUidRef.current || '';
              setHasCreatedRoom(d.rooms.some((r) => !r.isOfficial && r.ownerUid === currentUid));
              setRooms((prev) =>
                d.rooms!.map((br) =>
                  mapBackendRoomToVoiceRoom(
                    br,
                    currentUid,
                    prev.find((p) => p.id === br.id)
                  )
                )
              );
            })
            .catch(() => {});
        }, jitterMs);
        return;
      }

      if (type === 'room:host-reconnecting') {
        if (String(msg.roomId || '') === activeRoomIdRef.current) {
          const secs = Math.max(1, Number(msg.graceSeconds ?? 30));
          showToastRef.current(`Owner connection interrupted. Waiting ${secs}s for reconnection...`);
        }
        return;
      }

      if (type === 'room:host-reconnected') {
        return;
      }

      if (type === 'room:admins-updated') {
        const roomId = String(msg.roomId || '');
        const nextAdminUids = Array.isArray(msg.adminUids) ? msg.adminUids.map(String) : [];
        setRooms((prev) =>
          prev.map((room) => (room.id === roomId ? { ...room, adminUids: nextAdminUids } : room))
        );
        return;
      }

      if (type === 'room:roles-updated') {
        const roomId = String(msg.roomId || '');
        const nextCoOwnerUids = Array.isArray(msg.coOwnerUids) ? msg.coOwnerUids.map(String) : undefined;
        const nextAdminUids = Array.isArray(msg.adminUids) ? msg.adminUids.map(String) : undefined;
        setRooms((prev) =>
          prev.map((room) =>
            room.id === roomId
              ? {
                  ...room,
                  coOwnerUids: nextCoOwnerUids ?? room.coOwnerUids,
                  adminUids: nextAdminUids ?? room.adminUids,
                }
              : room
          )
        );
        return;
      }

      if (type === 'room:members-updated') {
        const roomId = String(msg.roomId || '');
        const nextMemberUids = Array.isArray(msg.memberUids) ? msg.memberUids.map(String) : [];
        setRooms((prev) =>
          prev.map((room) => (room.id === roomId ? { ...room, memberUids: nextMemberUids } : room))
        );
        return;
      }

      if (type === 'room:pk-updated') {
        const roomId = String(msg.roomId || '');
        const pkPayload = (msg.pkState as VoiceRoom['pkState'] | null | undefined) ?? undefined;
        if (roomId) {
          setRooms((prev) =>
            prev.map((room) => {
              if (room.id !== roomId) return room;
              if (
                pkPayload &&
                room.pkState &&
                pkPayload.roundId &&
                room.pkState.roundId === pkPayload.roundId &&
                typeof pkPayload.scoreVersion === 'number' &&
                typeof room.pkState.scoreVersion === 'number' &&
                pkPayload.scoreVersion < room.pkState.scoreVersion &&
                pkPayload.running === room.pkState.running
              ) {
                // Ignore stale out-of-order score update for the same running PK round
                return room;
              }
              return {
                ...room,
                pkState: pkPayload ?? undefined,
              };
            })
          );
        }
        return;
      }

      if (type === 'room:pk-result') {
        const roomId = String(msg.roomId || '');
        const result = msg.result as
          | {
              roundId?: string;
              mode: 'gifting' | 'voting';
              format?: '1v1' | 'multiplayer';
              winner: 'pink' | 'blue' | 'draw';
              pinkScore: number;
              blueScore: number;
              endedAt: string;
            }
          | undefined;
        if (roomId && result) {
          const winnerLabel =
            result.winner === 'pink'
              ? 'Pink Side Wins!'
              : result.winner === 'blue'
                ? 'Blue Side Wins!'
                : 'PK Ended in a Draw!';
          const metricLabel = result.mode === 'gifting' ? 'Charm' : 'Votes';
          setRooms((prev) =>
            prev.map((room) =>
              room.id === roomId
                ? {
                    ...room,
                    pkState: room.pkState
                      ? {
                          ...room.pkState,
                          running: false,
                          secondsLeft: 0,
                          lastResult: {
                            roundId: result.roundId || room.pkState.roundId || `pk-${Date.now()}`,
                            mode: result.mode,
                            format: result.format || room.pkState.format || '1v1',
                            winner: result.winner,
                            pinkScore: result.pinkScore,
                            blueScore: result.blueScore,
                            endedAt: result.endedAt,
                          },
                        }
                      : room.pkState,
                    messages: [
                      ...room.messages,
                      {
                        id: `pk-res-${Date.now()}`,
                        senderName: 'PK Referee',
                        senderColor: result.winner === 'blue' ? '#38BDF8' : '#EC4899',
                        text: `${winnerLabel} Final ${metricLabel}: Pink ${result.pinkScore.toLocaleString()} vs Blue ${result.blueScore.toLocaleString()}`,
                        timestamp: 'Now',
                        kind: 'system' as const,
                      },
                    ],
                  }
                : room
            )
          );
          if (roomId === activeRoomIdRef.current) {
            soundFx.playVictory();
            showToastRef.current(`${winnerLabel} (${result.pinkScore} vs ${result.blueScore})`);
          }
        }
        return;
      }

      if (type === 'room:settings-updated') {
        const roomId = String(msg.roomId || '');
        const updatedRoom = msg.room as BackendRoomSummary | undefined;
        const nextRoomSettings =
          msg.roomSettings && typeof msg.roomSettings === 'object'
            ? (msg.roomSettings as RoomSettingsConfig)
            : undefined;
        if (roomId && updatedRoom) {
          setRooms((prev) =>
            prev.map((room) =>
              room.id === roomId
                ? mapBackendRoomToVoiceRoom(updatedRoom, authenticatedUidRef.current || '', room)
                : room
            )
          );
        } else if (roomId && (nextRoomSettings || msg.micRequestMode !== undefined)) {
          setRooms((prev) =>
            prev.map((room) =>
              room.id === roomId
                ? {
                    ...room,
                    roomSettings: {
                      ...(room.roomSettings || {}),
                      ...(nextRoomSettings || {}),
                      ...(msg.micRequestMode !== undefined
                        ? { micRequestMode: Boolean(msg.micRequestMode) }
                        : {}),
                    },
                  }
                : room
            )
          );
        }
        return;
      }

      if (type === 'room:mic-requests-updated') {
        const roomId = String(msg.roomId || '');
        const nextList = normalizeMicRequests(msg.micRequests);
        const hasMode = msg.micRequestMode !== undefined;
        if (roomId) {
          setRooms((prev) =>
            prev.map((room) =>
              room.id === roomId
                ? {
                    ...room,
                    micRequests: nextList,
                    roomSettings: hasMode
                      ? { ...(room.roomSettings || {}), micRequestMode: Boolean(msg.micRequestMode) }
                      : room.roomSettings,
                  }
                : room
            )
          );
        }
        return;
      }

      if (type === 'room:mic-request-accepted') {
        const roomId = String(msg.roomId || '');
        const seatIdx = Number(msg.seatIndex ?? 1);
        const byName = String(msg.byName || 'Host');
        if (roomId === activeRoomIdRef.current) {
          const desiredMuted = isMicMutedRef.current;
          pendingSeatOpRef.current = { roomId, seatIndex: seatIdx, atMs: Date.now() };
          userSeatIndexRef.current = seatIdx;
          setUserSeatIndex(seatIdx);
          ogRealtime.syncLocalMicMuteState(desiredMuted);
          if (desiredMuted) {
            ogRealtime.send({ type: 'room:mute', isMuted: true });
            setIsLiveMicActive(false);
          } else {
            void ogRealtime
              .enableMicAndBroadcast(roomId, roomParticipantUidsRef.current)
              .then((stream) => {
                setIsLiveMicActive(Boolean(!isMicMutedRef.current && (stream || ogRealtime.isLocalMicLive())));
              });
          }
          soundFx.playVictory();
        }
        return;
      }

      if (type === 'room:mic-request-rejected') {
        const roomId = String(msg.roomId || '');
        const byName = String(msg.byName || 'Host');
        if (roomId === activeRoomIdRef.current) {
          soundFx.playMove();
          showToastRef.current(`${byName} declined your Mic Request.`);
        }
        return;
      }

      if (type === 'guard:updated') {
        const ownerUid = String(msg.ownerUid || '');
        const guards = Array.isArray(msg.guards)
          ? (msg.guards as PublicUserProfile['guardTop3'])
          : null;
        const totalGuardCoins =
          msg.totalGuardCoins !== undefined ? Number(msg.totalGuardCoins) : undefined;
        if (ownerUid) {
          setInspectedUser((prev) => {
            if (!prev) return prev;
            const isMatchingOwner =
              prev.avatar.uid === ownerUid || prev.avatar.publicId === ownerUid;
            if (!isMatchingOwner) return prev;
            return {
              ...prev,
              guardTop3: guards ? guards.slice(0, 3) : prev.guardTop3,
              totalGuardCoins: totalGuardCoins ?? prev.totalGuardCoins,
            };
          });
        }
        return;
      }

      if (type === 'room:music-updated') {
        const roomId = String(msg.roomId || '');
        const roomMusic = (msg.roomMusic as RoomMusicState | undefined) ?? undefined;
        if (roomId) {
          setRooms((prev) =>
            prev.map((room) =>
              room.id === roomId
                ? {
                    ...room,
                    roomSettings: {
                      ...(room.roomSettings || {}),
                      roomMusic,
                    },
                  }
                : room
            )
          );
        }
        return;
      }

      if (type === 'room:chat-deleted') {
        const roomId = String(msg.roomId || '');
        const messageId = String(msg.messageId || '');
        if (roomId && messageId) {
          setRooms((prev) =>
            prev.map((room) =>
              room.id === roomId
                ? { ...room, messages: room.messages.filter((m) => m.id !== messageId) }
                : room
            )
          );
        }
        return;
      }

      if (type === 'room:status-changed') {
        const roomId = String(msg.roomId || '');
        const nextStatus = msg.status === 'closed' ? 'closed' : 'active';
        const reason = typeof msg.reason === 'string' ? msg.reason : null;
        setRooms((prev) =>
          prev.map((room) =>
            room.id === roomId
              ? {
                  ...room,
                  status: nextStatus,
                  closedReason: reason,
                  seats:
                    nextStatus === 'closed'
                      ? room.seats.map((s) => ({
                          ...s,
                          occupant: null,
                          role: 'empty' as const,
                          isUser: false,
                          isSpeaking: false,
                          audioLevel: 0,
                        }))
                      : room.seats,
                }
              : room
          )
        );
        if (roomId === activeRoomIdRef.current && nextStatus === 'closed') {
          setUserSeatIndex(null);
          ogRealtime.setMicMuted(true);
          setIsLiveMicActive(false);
        }
        return;
      }

      if (type === 'room:exp-updated') {
        const roomId = String(msg.roomId || '');
        const nextLevel = Number(msg.roomLevel ?? 1);
        const nextXp = Number(msg.roomXp ?? 0);
        const nextBg = typeof msg.bgThemeId === 'string' ? msg.bgThemeId : undefined;
        if (roomId) {
          setRooms((prev) =>
            prev.map((room) => {
              if (room.id !== roomId) return room;
              return {
                ...room,
                level: nextLevel,
                xp: nextXp,
                bgThemeId: nextBg ?? room.bgThemeId,
              };
            })
          );
          if (msg.leveledUp && roomId === activeRoomIdRef.current) {
            soundFx.playVictory();
          }
          void syncVoiceRoomStateToFirestore({
            roomId,
            roomLevel: nextLevel,
            roomXp: nextXp,
            bgThemeId: nextBg,
          });
        }
        return;
      }

      if (type === 'room:contribution-updated') {
        const roomId = String(msg.roomId || '');
        if (roomId) {
          setRoomContributionsByRoom((prev) => ({
            ...prev,
            [roomId]: {
              daily: Array.isArray(msg.daily)
                ? (msg.daily as RoomContributionBuckets['daily'])
                : prev[roomId]?.daily || [],
              weekly: Array.isArray(msg.weekly)
                ? (msg.weekly as RoomContributionBuckets['weekly'])
                : prev[roomId]?.weekly || [],
              total: Array.isArray(msg.total)
                ? (msg.total as RoomContributionBuckets['total'])
                : prev[roomId]?.total || [],
            },
          }));
        }
        return;
      }

      if (type === 'room:pts-updated') {
        const roomId = String(msg.roomId || '');
        const ptsUserUid = String(msg.userUid || '');
        const userTotalPts = Number(msg.userTotalPts ?? 0);
        const roomTotalPts = msg.roomTotalPts !== undefined ? Number(msg.roomTotalPts) : undefined;
        if (roomId) {
          setRooms((prev) =>
            prev.map((room) => {
              if (room.id !== roomId) return room;
              const prevMap = room.roomSettings?.userPtsByUid ?? {};
              return {
                ...room,
                roomSettings: {
                  ...(room.roomSettings || {}),
                  roomTotalPts: roomTotalPts ?? room.roomSettings?.roomTotalPts ?? 0,
                  userPtsByUid: ptsUserUid ? { ...prevMap, [ptsUserUid]: userTotalPts } : prevMap,
                },
              };
            })
          );
        }
        return;
      }

      if (type === 'room:video-sync') {
        const roomId = String(msg.roomId || '');
        if (roomId) {
          const src =
            msg.sourceType === 'uploaded'
              ? 'uploaded'
              : msg.sourceType === 'local'
                ? 'local'
                : 'youtube';
          setRoomVideoSync({
            roomId,
            sourceType: src,
            youtubeUrl: String(msg.youtubeUrl || ''),
            mediaUrl: typeof msg.mediaUrl === 'string' ? msg.mediaUrl : undefined,
            playing: Boolean(msg.playing),
            currentTimeSec: typeof msg.currentTimeSec === 'number' ? msg.currentTimeSec : undefined,
            title: String(msg.title || ''),
            updatedBy: typeof msg.updatedBy === 'string' ? msg.updatedBy : undefined,
            updatedByName: typeof msg.updatedByName === 'string' ? msg.updatedByName : undefined,
            ts: Date.now(),
          });
        }
        return;
      }

      if (type === 'room:rel-adv-updated') {
        setRelAdvEventTick((t) => t + 1);
        return;
      }

      if (type === 'room-chests:config-updated') {
        setRoomChestEventTick((t) => t + 1);
        return;
      }

      if (type === 'room:gift-counts') {
        const roomId = String(msg.roomId || '');
        const giftCountsByGiftId =
          msg.giftCountsByGiftId && typeof msg.giftCountsByGiftId === 'object'
            ? (msg.giftCountsByGiftId as Record<string, number>)
            : null;
        if (roomId && giftCountsByGiftId) {
          setRooms((prev) =>
            prev.map((room) =>
              room.id === roomId ? { ...room, giftCountsByGiftId } : room
            )
          );
        }
        return;
      }

      if (type === 'room:deleted') {
        const removedId = String(msg.roomId || '');
        if (removedId) {
          setRooms((prev) => prev.filter((r) => r.id !== removedId));
          if (activeRoomIdRef.current === removedId) {
            stopMicrophoneRef.current();
            setUserSeatIndex(null);
            setActiveRoomId(null);
            setRoomUrlParam(null);
            showToastRef.current('This room was removed during admin maintenance.');
          }
        }
        void hydrateBackendStateRef.current();
        return;
      }

      if (type === 'charm:reset-all') {
        setCharm(0);
        setRooms((prev) =>
          prev.map((room) => ({
            ...room,
            seats: room.seats.map((seat) => ({ ...seat, charmValue: 0 })),
            listeners: room.listeners.map((l) => ({ ...l, charm: 0 })),
          }))
        );
        void hydrateBackendStateRef.current();
        showToastRef.current('All user Charm scores were reset to 0 by Admin maintenance.');
        return;
      }

      if (type === 'tag:updated') {
        if (Array.isArray(msg.tags)) {
          const nextTags = msg.tags as RelationshipTagSummary[];
          setRelationshipTags(nextTags);
          setUserProfile((prev) => ({
            ...prev,
            relationshipTags: nextTags
              .filter((t) => t.status === 'active')
              .map((t) => ({
                id: t.id,
                partnerUid: t.partnerUid,
                partnerName: t.partnerName,
                partnerPhotoUrl: t.partnerPhotoUrl ?? null,
                tagType: t.tagType,
                level: t.level,
                charmScore: t.charmScore,
                status: t.status,
              })),
          }));
        }
        if (msg.user) {
          applyServerUserSnapshot(msg.user as Parameters<typeof applyServerUserSnapshot>[0]);
        }
        if (msg.fromName) {
          showToastRef.current(`${String(msg.fromName)} sent you a Relationship Tag invitation!`);
        } else if (msg.dealCompleted) {
          showToastRef.current('Relationship Tag deal completed and activated!');
        }
        return;
      }

      if (type === 'room:closed') {
        const closedId = String(msg.roomId || '');
        const reason =
          typeof msg.reason === 'string' && msg.reason.trim()
            ? msg.reason.trim()
            : DEFAULT_ROOM_CLOSED_MESSAGE;
        setRooms((prev) =>
          prev.map((room) =>
            room.id === closedId
              ? {
                  ...room,
                  status: 'closed',
                  closedReason: reason,
                  seats: room.seats.map((s) => ({
                    ...s,
                    occupant: null,
                    role: 'empty' as const,
                    isUser: false,
                    isSpeaking: false,
                    audioLevel: 0,
                  })),
                }
              : room
          )
        );
        if (activeRoomIdRef.current === closedId) {
          setUserSeatIndex(null);
          ogRealtime.setMicMuted(true);
          setIsLiveMicActive(false);
        }
        return;
      }

      if (type === 'auth:banned') {
        const rawBan = (msg.ban && typeof msg.ban === 'object' ? msg.ban : null) as Partial<AccountBanLockState> | null;
        ogRealtime.setMicMuted(true);
        setIsLiveMicActive(false);
        setActiveRoomId(null);
        setUserSeatIndex(null);
        ogRealtime.disconnect();
        setAccountBanLock({
          status: rawBan?.status === 'suspended' ? 'suspended' : 'banned',
          reason: String(rawBan?.reason || msg.reason || 'Account policy violation'),
          durationDays: rawBan?.durationDays ?? null,
          expiresAt: rawBan?.expiresAt ?? null,
          isPermanent: Boolean(rawBan?.isPermanent ?? !rawBan?.expiresAt),
        });
        return;
      }

      if (
        type === 'wallet:updated' ||
        type === 'payment:approved' ||
        type === 'payment:rejected' ||
        type === 'user:refresh' ||
        type === 'event:updated' ||
        type === 'catalog:updated' ||
        type === 'tasks:updated'
      ) {
        if ((type === 'wallet:updated' || type === 'user:refresh') && msg.user && typeof msg.user === 'object') {
          applyServerUserSnapshot(msg.user as Parameters<typeof applyServerUserSnapshot>[0]);
        }
        void hydrateBackendStateRef.current();
        if (type === 'payment:approved') {
          soundFx.playVictory();
          showToastRef.current('Payment approved! Coins / VIP have been activated.');
        } else if (type === 'payment:rejected') {
          showToastRef.current('Payment order rejected. Check your Order Tracker for details.');
        }
        return;
      }

      if (type === 'inventory:updated' && Array.isArray(msg.inventory)) {
        const now = Date.now();
        const ids: string[] = [];
        const expiries: Record<string, number> = {};
        const cpMap: Record<string, number> = {};
        const qtyMap: Record<string, number> = {};
        for (const row of msg.inventory as Array<{
          itemId: string;
          expiresAt?: string | null;
          cpConsumedCount?: number;
          cpUsesRemaining?: number;
          quantity?: number;
        }>) {
          if (!row?.itemId) continue;
          if (row.expiresAt) {
            const expMs = new Date(row.expiresAt).getTime();
            if (expMs <= now) continue;
            expiries[row.itemId] = expMs;
          }
          if (!ids.includes(row.itemId)) ids.push(row.itemId);
          cpMap[row.itemId] =
            Number(row.cpConsumedCount ?? 0) > 0 ? 0 : Number(row.cpUsesRemaining ?? 1);
          qtyMap[row.itemId] = Math.max(1, Number(row.quantity ?? 1));
        }
        setOwnedItemIds(ids);
        setOwnedItemExpiries(expiries);
        setRingCpRemainingById(cpMap);
        setTokenQtyById(qtyMap);
        return;
      }

      if (type === 'moments:global-created') {
        void hydrateBackendStateRef.current();
        return;
      }

      if (type === 'profile:title_updated') {
        const targetPublicId = String(msg.targetPublicId || '').trim();
        const nextTitle = (msg.customTitle ?? null) as UserCustomTitle | null;
        const nextTitles = Array.isArray(msg.customTitles)
          ? (msg.customTitles as UserCustomTitle[])
          : nextTitle
            ? [nextTitle]
            : [];
        if (targetPublicId) {
          setUserProfile((prev) =>
            prev.publicId === targetPublicId || prev.uid === targetPublicId
              ? { ...prev, customTitle: nextTitle, customTitles: nextTitles }
              : prev
          );
          setInspectedUser((prev) =>
            prev &&
            (prev.avatar.publicId === targetPublicId || prev.avatar.uid === targetPublicId)
              ? {
                  ...prev,
                  customTitle: nextTitle,
                  customTitles: nextTitles,
                  avatar: { ...prev.avatar, customTitle: nextTitle, customTitles: nextTitles },
                }
              : prev
          );
          setChatThreads((prev) =>
            prev.map((t) =>
              t.friendPublicId === targetPublicId || t.friendUid === targetPublicId
                ? { ...t, friendCustomTitle: nextTitle }
                : t
            )
          );
          setRooms((prev) =>
            prev.map((room) => ({
              ...room,
              seats: room.seats.map((s) =>
                s.occupant &&
                (s.occupant.publicId === targetPublicId || s.occupant.uid === targetPublicId)
                  ? { ...s, occupant: { ...s.occupant, customTitle: nextTitle, customTitles: nextTitles } }
                  : s
              ),
              listeners: room.listeners.map((l) =>
                l.uid === targetPublicId ? { ...l, customTitle: nextTitle } : l
              ),
            }))
          );
        }
        return;
      }

      if (type === 'game:invited') {
        const inv = (msg.invite && typeof msg.invite === 'object' ? msg.invite : msg) as Record<string, unknown>;
        const inviteId = String(inv.inviteId || '');
        const matchId = String(inv.matchCode || inv.matchId || '');
        const rawGame = String(inv.gameType || 'chess');
        const gameType: 'chess' | 'carrom' | 'pool' | 'ludo' =
          rawGame === 'carrom' || rawGame === 'pool' || rawGame === 'ludo' ? rawGame : 'chess';
        const inviterName = String(inv.fromName || inv.inviterName || 'A player');
        const inviterUid = String(inv.fromUid || inv.inviterUid || '');
        const inviterPhotoUrl =
          typeof inv.fromPhotoUrl === 'string'
            ? inv.fromPhotoUrl
            : typeof inv.inviterPhotoUrl === 'string'
              ? inv.inviterPhotoUrl
              : null;
        if (inviteId && matchId) {
          setIncomingGameInvite({
            inviteId,
            matchId,
            gameType,
            inviterUid,
            inviterName,
            inviterPhotoUrl,
          });
          soundFx.playVictory();
        }
        return;
      }

      if (type === 'game:invite-cancelled') {
        const cancelledId = String(msg.inviteId || '');
        setIncomingGameInvite((prev) => (prev && (!cancelledId || prev.inviteId === cancelledId) ? null : prev));
        showToastRef.current('Game invitation was cancelled.');
        return;
      }

      if (type === 'game:invite-declined') {
        showToastRef.current(`${String(msg.byName || msg.toName || msg.declinedByName || 'Opponent')} declined your game invitation.`);
        return;
      }

      if (type === 'game:reward-awarded') {
        const pts = Number(msg.pointsAwarded ?? 170);
        const winnerUid = String(msg.winnerUid || '');
        const liveProf = userProfileRef.current;
        void hydrateBackendStateRef.current();
        if (
          winnerUid &&
          (winnerUid === authenticatedUidRef.current ||
            winnerUid === liveProf.uid ||
            winnerUid === liveProf.publicId)
        ) {
          soundFx.playVictory();
          showToastRef.current(`Victory! +${pts} PTS credited and rankings updated.`);
        }
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('ogv:rankings-updated'));
        }
        return;
      }

      if (type === 'rankings:updated') {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('ogv:rankings-updated'));
        }
        return;
      }

      if (type === 'app:config-updated' && msg.config) {
        setAppConfig(msg.config as AppConfig);
        return;
      }

      if (type === 'theme:updated' && msg.theme) {
        setAppTheme(msg.theme as AppThemeConfig);
        return;
      }

      if (type === 'banners:updated' && Array.isArray(msg.slides)) {
        setHomeBanners((msg.slides as HomeBannerSlide[]).filter((s) => s.enabled));
        return;
      }

      if (type === 'grand-offers:updated') {
        void apiFetch('/api/grand-offers')
          .then((r) => (r.ok ? r.json() : null))
          .then((d: { ok?: boolean; offers?: GrandOfferPackage[] } | null) => {
            if (d?.ok && Array.isArray(d.offers)) setGrandOffers(d.offers);
          })
          .catch(() => {});
        return;
      }

      if (type === 'user:role-updated' && msg.userUid && msg.role) {
        const updatedUid = String(msg.userUid);
        const updatedRole = String(msg.role) as AccountRole;
        const isOfficial = updatedRole === 'super_admin';
        if (
          userProfileRef.current.uid === updatedUid ||
          userProfileRef.current.publicId === updatedUid
        ) {
          setUserRole(updatedRole);
          setUserProfile((prev) => ({
            ...prev,
            accountRole: updatedRole,
            isOfficialAdmin: isOfficial,
          }));
        }
        setChatThreads((prev) =>
          prev.map((th) =>
            th.friendUid === updatedUid
              ? { ...th, friendRole: updatedRole, isOfficialAdmin: isOfficial }
              : th
          )
        );
        setInspectedUser((prev) =>
          prev && (prev.avatar.uid === updatedUid || prev.avatar.publicId === updatedUid)
            ? {
                ...prev,
                avatar: {
                  ...prev.avatar,
                  accountRole: updatedRole,
                  isOfficialAdmin: isOfficial,
                },
              }
            : prev
        );
        setRooms((prev) =>
          prev.map((r) => ({
            ...r,
            seats: r.seats.map((s) =>
              s.occupant && (s.occupant.uid === updatedUid || s.occupant.publicId === updatedUid)
                ? {
                    ...s,
                    occupant: {
                      ...s.occupant,
                      accountRole: updatedRole,
                      isOfficialAdmin: isOfficial,
                    },
                  }
                : s
            ),
            listeners: r.listeners.map((l) =>
              l.uid === updatedUid
                ? { ...l, accountRole: updatedRole, isOfficialAdmin: isOfficial }
                : l
            ),
          }))
        );
        return;
      }

      if (type === 'ogbaba:avatar_updated') {
        const nextPhotoUrl = typeof msg.photoUrl === 'string' ? msg.photoUrl.trim() : '';
        if (nextPhotoUrl) {
          setChatThreads((prev) =>
            prev.map((t) =>
              t.friendUid === 'OGBABA' || t.friendPublicId === 'OGBABA' || t.isOfficialPinned
                ? { ...t, photoUrl: nextPhotoUrl, friendPhotoUrl: nextPhotoUrl }
                : t
            )
          );
        }
        return;
      }

      if (
        type === 'announcement:new' ||
        type === 'notification:new' ||
        type === 'notifications:updated'
      ) {
        const rawNotif = msg.notification as
          | {
              id?: number | string;
              type?: string;
              title?: string;
              body?: string;
              senderName?: string | null;
              senderIsOfficial?: boolean;
              isOfficialBroadcast?: boolean;
              ogBabaPhotoUrl?: string | null;
              dispatchedByPublicId?: string | null;
              createdAt?: string;
              metadata?: Record<string, unknown> | null;
            }
          | undefined;
        const rawOgMsg = msg.ogBabaMessage as
          | {
              id?: string;
              senderUid?: string;
              senderName?: string;
              body?: string;
              createdAt?: string;
            }
          | undefined;
        const broadcastOgPhotoUrl =
          (typeof msg.ogBabaPhotoUrl === 'string' && msg.ogBabaPhotoUrl.trim()) ||
          (typeof rawNotif?.ogBabaPhotoUrl === 'string' && rawNotif.ogBabaPhotoUrl.trim()) ||
          '';
        if (rawNotif && (rawNotif.title || rawNotif.body)) {
          const meta =
            rawNotif.metadata && typeof rawNotif.metadata === 'object' ? rawNotif.metadata : null;
          const isVerifiedOfficial = Boolean(
            rawNotif.senderIsOfficial ||
              rawNotif.isOfficialBroadcast ||
              meta?.senderIsOfficial ||
              type === 'announcement:new' ||
              rawNotif.type === 'announcement' ||
              rawNotif.type === 'broadcast' ||
              rawNotif.type === 'event'
          );
          if (isVerifiedOfficial) {
            const senderName =
              (typeof rawNotif.senderName === 'string' && rawNotif.senderName.trim()) ||
              (typeof meta?.senderName === 'string' && meta.senderName.trim()) ||
              'OG BABA';
            if (officialBannerTimerRef.current) {
              window.clearTimeout(officialBannerTimerRef.current);
            }
            setOfficialBroadcastBanner({
              id: String(rawNotif.id ?? `ann-${Date.now()}`),
              senderName,
              senderIsOfficial: true,
              type: String(rawNotif.type || (type === 'announcement:new' ? 'announcement' : 'system')),
              title: String(rawNotif.title || 'Official Announcement'),
              body: String(rawNotif.body || ''),
            });
            officialBannerTimerRef.current = window.setTimeout(() => {
              setOfficialBroadcastBanner(null);
            }, 9000);

            // Real-time delivery into the permanently pinned OG BABA chat thread (with deduplication)
            if (type === 'announcement:new' || rawOgMsg) {
              const ogMsgId = rawOgMsg?.id || `ogbaba-notif-${String(rawNotif.id ?? Date.now())}`;
              const cleanTitle = String(rawNotif.title || '').trim();
              const cleanBody = String(rawNotif.body || '').trim();
              const formattedText =
                rawOgMsg?.body ||
                (cleanTitle && cleanBody && cleanTitle !== cleanBody && cleanTitle !== 'Official Announcement'
                  ? `📢 ${cleanTitle}\n${cleanBody}`
                  : cleanBody || cleanTitle);
              const createdIso = rawOgMsg?.createdAt || rawNotif.createdAt || new Date().toISOString();
              const msgItem: ChatThread['messages'][number] = {
                id: ogMsgId,
                senderId: 'OGBABA',
                senderName: 'OG BABA',
                senderRole: 'super_admin',
                senderIsOfficial: true,
                text: formattedText,
                kind: 'chat',
                timestamp: new Date(createdIso).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                }),
                isSelf: false,
                status: 'delivered',
              };
              const isSelfDispatcher = Boolean(
                rawNotif.dispatchedByPublicId &&
                  rawNotif.dispatchedByPublicId === userProfileRef.current.publicId
              );
              setChatThreads((prev) => {
                const hasOgBaba = prev.some(
                  (t) => t.friendUid === 'OGBABA' || t.friendPublicId === 'OGBABA' || t.isOfficialPinned
                );
                if (hasOgBaba) {
                  return sortChatThreadsNewestFirst(
                    prev.map((t) => {
                      if (t.friendUid !== 'OGBABA' && t.friendPublicId !== 'OGBABA' && !t.isOfficialPinned) {
                        return t;
                      }
                      const exists = t.messages.some((m) => m.id === ogMsgId);
                      const resolvedPhoto =
                        broadcastOgPhotoUrl || t.photoUrl || t.friendPhotoUrl || '/assets/cutouts/og_coin.png';
                      return {
                        ...t,
                        friendName: 'OG BABA',
                        photoUrl: resolvedPhoto,
                        friendPhotoUrl: resolvedPhoto,
                        isOfficialPinned: true,
                        isOfficialAdmin: true,
                        lastMessagePreview: formattedText.replace(/\n+/g, ' · '),
                        lastMessageAt: createdIso,
                        unread: exists || isSelfDispatcher ? t.unread : t.unread + 1,
                        messages: exists ? t.messages : [...t.messages, msgItem],
                      };
                    })
                  );
                }
                const initialPhoto = broadcastOgPhotoUrl || '/assets/cutouts/og_coin.png';
                return sortChatThreadsNewestFirst([
                  {
                    friendUid: 'OGBABA',
                    friendPublicId: 'OGBABA',
                    friendName: 'OG BABA',
                    avatarId: 'user-OGBABA',
                    photoUrl: initialPhoto,
                    friendPhotoUrl: initialPhoto,
                    friendVipLevel: 0,
                    friendRole: 'super_admin',
                    equippedFrameId: 'frame-official-admin',
                    isOfficialAdmin: true,
                    isOfficialPinned: true,
                    status: 'Online',
                    online: true,
                    lastMessagePreview: formattedText.replace(/\n+/g, ' · '),
                    lastMessageAt: createdIso,
                    unread: isSelfDispatcher ? 0 : 1,
                    messages: [msgItem],
                  },
                  ...prev,
                ]);
              });
            }
          }
        }
        void apiFetchRef.current('/api/notifications')
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.notifications) setNotifications(d.notifications);
          })
          .catch(() => {});
        return;
      }

      if (type === 'friend:request') {
        void hydrateBackendStateRef.current();
        showToastRef.current(`${String(msg.from || 'A player')} sent you a friend request!`);
        return;
      }

      if (type === 'friend:accepted') {
        void hydrateBackendStateRef.current();
        showToastRef.current(`${String(msg.byName || 'A player')} accepted your friend request!`);
        return;
      }

      if (type === 'friend:updated' || type === 'tag:updated') {
        void hydrateBackendStateRef.current();
        return;
      }

      if (type === 'presence:update') {
        const targetUid = String(msg.userUid || msg.uid || '');
        const targetPublicId = String(msg.publicId || targetUid);
        const isOnline = Boolean(msg.online);
        const lastSeenAt = typeof msg.lastSeenAt === 'string' ? msg.lastSeenAt : null;
        const hasVoiceRoomField = Object.prototype.hasOwnProperty.call(msg, 'voiceRoomUid');
        const voiceRoomUid =
          typeof msg.voiceRoomUid === 'string' && msg.voiceRoomUid ? msg.voiceRoomUid : undefined;
        const voiceRoomTitle =
          typeof msg.voiceRoomTitle === 'string' && msg.voiceRoomTitle ? msg.voiceRoomTitle : undefined;
        const resolvedStatus: FriendRecord['status'] = voiceRoomUid
          ? 'In Voice Room'
          : isOnline
            ? 'Online'
            : 'Offline';
        if (targetUid || targetPublicId) {
          setFriends((prev) =>
            prev.map((fr) =>
              fr.uid === targetUid ||
              fr.uid === targetPublicId ||
              fr.publicId === targetUid ||
              fr.publicId === targetPublicId
                ? {
                    ...fr,
                    online: isOnline || Boolean(voiceRoomUid),
                    lastSeenAt: lastSeenAt ?? fr.lastSeenAt,
                    voiceRoomUid: hasVoiceRoomField ? voiceRoomUid : isOnline ? fr.voiceRoomUid : undefined,
                    voiceRoomTitle: hasVoiceRoomField
                      ? voiceRoomTitle
                      : isOnline
                        ? fr.voiceRoomTitle
                        : undefined,
                    status: resolvedStatus,
                  }
                : fr
            )
          );
          setChatThreads((prev) =>
            prev.map((t) =>
              t.friendUid === targetUid ||
              t.friendUid === targetPublicId ||
              t.friendPublicId === targetUid ||
              t.friendPublicId === targetPublicId
                ? {
                    ...t,
                    online: isOnline || Boolean(voiceRoomUid),
                    lastSeenAt: lastSeenAt ?? t.lastSeenAt,
                    voiceRoomUid: hasVoiceRoomField ? voiceRoomUid : isOnline ? t.voiceRoomUid : undefined,
                    voiceRoomTitle: hasVoiceRoomField
                      ? voiceRoomTitle
                      : isOnline
                        ? t.voiceRoomTitle
                        : undefined,
                    status: resolvedStatus,
                  }
                : t
            )
          );
          setInspectedUser((prev) => {
            if (!prev) return prev;
            const pUid = prev.avatar.uid;
            const pPublicId = prev.avatar.publicId || prev.avatar.uid;
            const matches =
              pUid === targetUid ||
              pUid === targetPublicId ||
              pPublicId === targetUid ||
              pPublicId === targetPublicId;
            if (!matches) return prev;
            const isBlocked =
              prev.friendStatus === 'blocked_by_me' || prev.friendStatus === 'blocked_by_them';
            if (prev.hideLastSeen || isBlocked) {
              return {
                ...prev,
                online: false,
                roomId: undefined,
                roomTitle: undefined,
                lastSeenAt: null,
              };
            }
            const nextRoomId = hasVoiceRoomField
              ? voiceRoomUid
              : isOnline
                ? prev.roomId
                : undefined;
            const nextRoomTitle = hasVoiceRoomField
              ? voiceRoomTitle
              : isOnline
                ? prev.roomTitle
                : undefined;
            return {
              ...prev,
              online: isOnline || Boolean(nextRoomId),
              roomId: nextRoomId,
              roomTitle: nextRoomTitle,
              lastSeenAt: lastSeenAt ?? prev.lastSeenAt,
            };
          });
        }
        if (onlineRefreshTimerRef.current) {
          window.clearTimeout(onlineRefreshTimerRef.current);
        }
        onlineRefreshTimerRef.current = window.setTimeout(() => {
          onlineRefreshTimerRef.current = null;
          if (isRateLimitActive() || document.visibilityState === 'hidden') return;
          void apiFetch('/api/users/online')
            .then((r) => (r.ok ? r.json() : null))
            .then((d: { ok?: boolean; onlineMembers?: OnlineMemberSummary[]; totalOnlineCount?: number } | null) => {
              if (d?.ok) {
                if (Array.isArray(d.onlineMembers)) setOnlineMembers(d.onlineMembers);
                if (typeof d.totalOnlineCount === 'number') setTotalOnlineCount(d.totalOnlineCount);
              }
            })
            .catch(() => {});
        }, 5_000);
        return;
      }

      if (type === 'cp:proposal' || type === 'cp:proposal:received') {
        const cpState = msg.cpState as
          | { cpPartner?: AvatarConfig['cpPartner']; proposals?: CpRequest[] }
          | undefined;
        if (cpState?.proposals) setCpRequests(cpState.proposals);
        setCpRealtimeTick((t) => t + 1);
        showToastRef.current(`${String(msg.fromName || 'A player')} sent you a CP Ring proposal (${String(msg.ringName || 'Bond Ring')})!`);
        return;
      }

      if (type === 'cp:proposal:accepted' || type === 'cp:relationship:created') {
        setCpRealtimeTick((t) => t + 1);
        void hydrateBackendStateRef.current();
        if (type === 'cp:proposal:accepted') {
          soundFx.playVictory();
          const liveProf = userProfileRef.current;
          const selfPub = liveProf.publicId || liveProf.uid;
          const isFromSelf = String(msg.fromPublicId || '') === selfPub;
          const partnerName = isFromSelf
            ? String(msg.toName || 'CP Partner')
            : String(msg.fromName || 'CP Partner');
          setCpCelebration({
            relationshipId: msg.relationshipId ? String(msg.relationshipId) : null,
            partnerName,
            selfName: liveProf.name,
            ringName: String(msg.ringName || 'Couple Bond Ring'),
            ringNumber: typeof msg.ringNumber === 'number' ? msg.ringNumber : 1,
          });
        }
        return;
      }

      if (type === 'cp:proposal:rejected') {
        setCpRealtimeTick((t) => t + 1);
        const propId = msg.proposalId ? String(msg.proposalId) : '';
        if (propId) {
          setChatThreads((prev) =>
            prev.map((t) => ({
              ...t,
              messages: t.messages.map((m) =>
                m.cpProposalMeta?.proposalId === propId
                  ? { ...m, cpProposalMeta: { ...m.cpProposalMeta, status: 'rejected' } }
                  : m
              ),
            }))
          );
        }
        void hydrateBackendStateRef.current();
        if (msg.toName) {
          showToastRef.current(`CP proposal declined by ${String(msg.toName)}.`);
        }
        return;
      }

      if (type === 'ws:reconnected') {
        setCpRealtimeTick((t) => t + 1);
        return;
      }

      if (
        type === 'cp:partner:updated' ||
        type === 'cp:radar:updated' ||
        type === 'cp:realm:exp_updated' ||
        type === 'cp:realm:level_up' ||
        type === 'cp:realm:island_evolved' ||
        type === 'cp:realm:reward_unlocked' ||
        type === 'cp:realm:reward_claimed' ||
        type === 'cp:realm:pet_updated' ||
        type === 'cp:realm:activity_completed'
      ) {
        setCpRealtimeTick((t) => t + 1);
        if (type === 'cp:realm:island_evolved' || type === 'cp:realm:level_up') {
          soundFx.playVictory();
          if (type === 'cp:realm:level_up') {
            showToastRef.current(
              `CP Soul-Realm evolved to Level ${String(msg.level || '')} · ${String(msg.stageName || 'New Island Stage')}!`
            );
          }
        } else if (type === 'cp:realm:reward_unlocked') {
          showToastRef.current(`Soul-Realm reward claimed: ${String(msg.rewardTitle || 'Milestone Reward')}!`);
        } else if (type === 'cp:realm:pet_updated') {
          const selfName = userProfileRef.current.name;
          if (msg.actorName && String(msg.actorName) !== selfName) {
            showToastRef.current(`${String(msg.actorName)} fed your Soul-Realm Companion Pet!`);
          }
        } else if (type === 'cp:realm:activity_completed') {
          const selfName = userProfileRef.current.name;
          if (msg.actorName && String(msg.actorName) !== selfName) {
            const label =
              msg.activityType === 'water_tree'
                ? 'watered your Love Tree'
                : msg.activityTitle
                ? `completed "${String(msg.activityTitle)}"`
                : 'completed a Soul-Realm activity';
            showToastRef.current(`${String(msg.actorName)} ${label} (+${String(msg.expDelta ?? 0)} EXP)!`);
          }
        }
        return;
      }

      if (type === 'cp:updated') {
        setCpRealtimeTick((t) => t + 1);
        const cpState = msg.cpState as
          | { cpPartner?: AvatarConfig['cpPartner']; proposals?: CpRequest[] }
          | undefined;
        if (cpState) {
          setUserProfile((prev) => ({ ...prev, cpPartner: cpState.cpPartner ?? null }));
          if (Array.isArray(cpState.proposals)) setCpRequests(cpState.proposals);
        }
        if (msg.user) {
          applyServerUserSnapshot(msg.user as Parameters<typeof applyServerUserSnapshot>[0]);
        }
        void hydrateBackendStateRef.current();
        if (msg.action === 'accepted') {
          soundFx.playVictory();
          showToastRef.current('CP Bond accepted and synced across both profiles!');
        } else if (msg.action === 'broken' || msg.action === 'ended') {
          showToastRef.current('CP relationship has ended.');
        } else if (msg.action === 'rejected') {
          showToastRef.current('CP proposal was declined.');
        }
        return;
      }

      if (type === 'social:blocked-updated') {
        void hydrateBackendStateRef.current();
        return;
      }

      if (type === 'dm:read') {
        const readerPeerKey = String(msg.peerPublicId || '');
        const peerKey = String(msg.byPublicId || msg.readerUid || msg.peerUid || '');
        const readAt = typeof msg.readAt === 'string' ? msg.readAt : new Date().toISOString();
        if (readerPeerKey) {
          // Cross-device sync for the reader: immediately clear unread badge for this thread
          setChatThreads((prev) =>
            prev.map((t) =>
              t.friendUid === readerPeerKey || t.friendPublicId === readerPeerKey
                ? { ...t, unread: 0 }
                : t
            )
          );
        }
        if (peerKey && peerKey !== readerPeerKey) {
          setChatThreads((prev) =>
            prev.map((t) =>
              t.friendUid === peerKey || t.friendPublicId === peerKey
                ? {
                    ...t,
                    messages: t.messages.map((m) =>
                      m.isSelf ? { ...m, status: 'read', readAt } : m
                    ),
                  }
                : t
            )
          );
        }
        return;
      }

      if (type === 'dm:typing') {
        const peerKey = String(msg.fromPublicId || '');
        const isTyping = Boolean(msg.isTyping);
        if (peerKey) {
          if (typingTimersByPeerRef.current[peerKey]) {
            window.clearTimeout(typingTimersByPeerRef.current[peerKey]);
            delete typingTimersByPeerRef.current[peerKey];
          }
          setChatThreads((prev) =>
            prev.map((t) =>
              t.friendUid === peerKey || t.friendPublicId === peerKey ? { ...t, isTyping } : t
            )
          );
          if (isTyping) {
            typingTimersByPeerRef.current[peerKey] = window.setTimeout(() => {
              delete typingTimersByPeerRef.current[peerKey];
              setChatThreads((prev) =>
                prev.map((t) =>
                  t.friendUid === peerKey || t.friendPublicId === peerKey ? { ...t, isTyping: false } : t
                )
              );
            }, 3500);
          }
        }
        return;
      }

      if (type === 'dm:deleted') {
        const messageId = String(msg.messageId || '');
        if (messageId) {
          setChatThreads((prev) =>
            prev.map((t) =>
              t.messages.some((m) => m.id === messageId)
                ? {
                    ...t,
                    messages: t.messages.map((m) =>
                      m.id === messageId
                        ? {
                            ...m,
                            kind: 'deleted',
                            deleted: true,
                            text: 'This message was deleted',
                            imageUrl: undefined,
                            audioUrl: null,
                            replyTo: null,
                          }
                        : m
                    ),
                  }
                : t
            )
          );
        }
        return;
      }

      if (type === 'dm:message' || type === 'dm:new') {
        const raw = msg.message as
          | {
              id?: number | string;
              senderUid?: string;
              recipientUid?: string;
              senderName?: string;
              senderRole?: AccountRole;
              senderIsOfficial?: boolean;
              body?: string;
              imageUrl?: string | null;
              audioUrl?: string | null;
              audioDurationSec?: number;
              kind?: string;
              deleted?: boolean;
              replyTo?: ChatMessageReplyQuote | null;
              status?: 'sending' | 'sent' | 'delivered' | 'read';
              readAt?: string | null;
              giftMeta?: ChatThread['messages'][number]['giftMeta'];
              ogPacketMeta?: ChatThread['messages'][number]['ogPacketMeta'];
              cpProposalMeta?: ChatThread['messages'][number]['cpProposalMeta'];
              cpProposalUpdate?: { proposalId: string; status: 'accepted' | 'rejected' };
              createdAt?: string;
            }
          | undefined;
        if (!raw || !raw.senderUid || !raw.recipientUid) return;
        const liveProf = userProfileRef.current;
        const selfUids = new Set([liveProf.uid, liveProf.publicId || ''].filter(Boolean));
        const isSelf = selfUids.has(raw.senderUid);
        const peerUid = isSelf ? raw.recipientUid : raw.senderUid;
        const peerName = raw.senderName || 'Player';
        const activityAt = raw.createdAt || new Date().toISOString();
        const msgObj = mapBackendDmMessage(raw, selfUids, liveProf.name, peerName, equippedBubbleColorRef.current);

        if (!isSelf) {
          playIncomingChatSound(msgObj.id, { isOutgoing: false });
        }

        setChatThreads((prev) => {
          const patchProposalStatus = (msgs: ChatThread['messages']) =>
            raw.cpProposalUpdate
              ? msgs.map((m) =>
                  m.cpProposalMeta?.proposalId === raw.cpProposalUpdate!.proposalId
                    ? {
                        ...m,
                        cpProposalMeta: {
                          ...m.cpProposalMeta,
                          status: raw.cpProposalUpdate!.status,
                        },
                      }
                    : m
                )
              : msgs;
          const existing = prev.find((t) => t.friendUid === peerUid || t.friendPublicId === peerUid);
          if (existing) {
            const already = existing.messages.some((m) => m.id === msgObj.id);
            const baseMsgs = patchProposalStatus(existing.messages);
            const updated = prev.map((t) =>
              t.friendUid === peerUid || t.friendPublicId === peerUid
                ? {
                    ...t,
                    isTyping: false,
                    lastMessagePreview: msgObj.text,
                    lastMessageAt: activityAt,
                    unread: isSelf ? 0 : already ? t.unread : t.unread + 1,
                    messages: already ? baseMsgs : [...baseMsgs, msgObj],
                  }
                : t
            );
            return sortChatThreadsNewestFirst(updated);
          }
          return sortChatThreadsNewestFirst([
            {
              friendUid: peerUid,
              friendPublicId: peerUid,
              friendName: peerName,
              friendRole: !isSelf ? raw.senderRole : undefined,
              isOfficialAdmin: !isSelf ? Boolean(raw.senderIsOfficial) : undefined,
              avatarId: peerUid,
              status: 'Online',
              online: true,
              isTyping: false,
              lastMessagePreview: msgObj.text,
              lastMessageAt: activityAt,
              unread: isSelf ? 0 : 1,
              messages: [msgObj],
            },
            ...prev,
          ]);
        });
        return;
      }

      if (type === 'group:message' || type === 'group:updated') {
        if (type === 'group:message') {
          const gm = msg.message as { id?: number | string; senderUid?: string; senderPublicId?: string } | undefined;
          const liveProf = userProfileRef.current;
          const selfUids = new Set([liveProf.uid, liveProf.publicId || ''].filter(Boolean));
          const isSelfGroupMsg = Boolean(
            gm && ((gm.senderUid && selfUids.has(gm.senderUid)) || (gm.senderPublicId && selfUids.has(gm.senderPublicId)))
          );
          if (gm && !isSelfGroupMsg) {
            playIncomingChatSound(`grp-${gm.id}`, { isOutgoing: false, isMuted: Boolean(msg.muted) });
          }
        }
        window.dispatchEvent(new CustomEvent('og-group-event', { detail: msg }));
        return;
      }

      if (type === 'dm:private_photo_updated') {
        const photoId = String(msg.photoId || '');
        const nextStatus = String(msg.status || 'expired') as 'unopened' | 'viewing' | 'expired';
        if (photoId) {
          setChatThreads((prev) =>
            prev.map((t) => ({
              ...t,
              messages: t.messages.map((m) =>
                m.privatePhotoMeta?.photoId === photoId
                  ? {
                      ...m,
                      text: nextStatus === 'expired' ? 'Photo Expired' : m.text,
                      privatePhotoMeta: {
                        ...m.privatePhotoMeta,
                        status: nextStatus,
                        expiredAt: nextStatus === 'expired' ? new Date().toISOString() : m.privatePhotoMeta.expiredAt,
                      },
                    }
                  : m
              ),
            }))
          );
        }
        return;
      }

      if (type === 'dm:gift') {
        const rawGift = msg.gift as
          | (VirtualGift & { artworkUrl?: string | null; animationUrl?: string | null })
          | undefined;
        if (!rawGift) return;
        const liveProf = userProfileRef.current;
        const isSelfSender =
          msg.senderUid === liveProf.uid || msg.senderUid === liveProf.publicId;
        if (isSelfSender) return;
        const normalizedGift: VirtualGift = {
          ...rawGift,
          customArtworkUrl: rawGift.customArtworkUrl || rawGift.artworkUrl || undefined,
          customVideoUrl: rawGift.customVideoUrl || rawGift.animationUrl || undefined,
          animationDurationMs: Math.max(7000, Number(rawGift.animationDurationMs ?? 7000)),
        };
        const qty = Math.max(1, Number(msg.quantity ?? 1));
        const coinsSpent = Number(msg.coinsSpent ?? Number(normalizedGift.cost ?? 0) * qty);
        const isSuperBigGift = Boolean(msg.isSuperBigGift || Number(normalizedGift.cost ?? 0) >= 150_000);
        const durationMs = Math.max(7000, Number(normalizedGift.animationDurationMs ?? 7000));
        const payload: ActiveGiftEvent = {
          eventId: `ws-dm-gift-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          gift: normalizedGift,
          senderName: String(msg.senderName || 'Player'),
          senderPhotoUrl: typeof msg.senderPhotoUrl === 'string' ? msg.senderPhotoUrl : undefined,
          recipientUid: typeof msg.recipientUid === 'string' ? msg.recipientUid : undefined,
          recipientName: String(msg.recipientName || msg.recipientUid || 'You'),
          quantity: qty,
          coinsSpent,
          charmEarned: Number(msg.charmEarned ?? 0),
          randomCoinsEarned: 0,
          customMessage: typeof msg.customMessage === 'string' ? msg.customMessage : undefined,
          isBigGift: Boolean(msg.isBigGift || coinsSpent >= 500),
          isSuperBigGift,
        };
        soundFx.playGiftFanfare(normalizedGift.rarity || 'Standard');
        enqueueGiftAnimationRef.current(payload);
        showToastRef.current(`${payload.senderName} sent you ${qty > 1 ? `${qty}× ` : ''}${normalizedGift.name} in DM!`);
        return;
      }

      if (type === 'gift:global-banner') {
        const rawGift = msg.gift as
          | (BigGiftGlobalBanner['gift'] & { artworkUrl?: string | null })
          | undefined;
        const bannerId = String(
          msg.id || `gb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
        );
        if (rawGift && rawGift.id) {
          const durationMs = Math.max(2000, Math.min(3500, Number(msg.bannerDurationMs ?? 3000)));
          const qty = Math.max(1, Number(msg.quantity ?? 1));
          const payload: GiftServerBannerPayload = {
            id: bannerId,
            roomId: String(msg.roomId || ''),
            roomCode: typeof msg.roomCode === 'string' ? msg.roomCode : undefined,
            roomTitle: String(msg.roomTitle || 'Voice Room'),
            roomLocked: Boolean(msg.roomLocked),
            senderUid: String(msg.senderUid || ''),
            senderName: String(msg.senderName || 'Player'),
            senderPhotoUrl: typeof msg.senderPhotoUrl === 'string' ? msg.senderPhotoUrl : null,
            senderVipLevel: msg.senderVipLevel !== undefined ? Number(msg.senderVipLevel) : undefined,
            gift: {
              id: String(rawGift.id),
              name: String(rawGift.name || 'Gift'),
              cost: Number(rawGift.cost ?? 0),
              giftNumber: rawGift.giftNumber ? Number(rawGift.giftNumber) : undefined,
              customArtworkUrl: rawGift.customArtworkUrl || rawGift.artworkUrl || null,
              particleStyle: rawGift.particleStyle,
            },
            quantity: qty,
            recipientUid: String(msg.recipientUid || ''),
            recipientName: String(msg.recipientName || 'Host'),
            coinsSpent: Number(msg.coinsSpent ?? Number(rawGift.cost ?? 0) * qty),
            charmEarned: msg.charmEarned !== undefined ? Number(msg.charmEarned) : undefined,
            customMessage: typeof msg.customMessage === 'string' ? msg.customMessage : null,
            isSuperBigGift: Boolean(msg.isSuperBigGift),
            bannerDurationMs: durationMs,
            scrollSpeed:
              msg.scrollSpeed === 'slow' || msg.scrollSpeed === 'fast' ? msg.scrollSpeed : 'normal',
            customBannerAssetUrl:
              typeof msg.customBannerAssetUrl === 'string' ? msg.customBannerAssetUrl : null,
          };
          setServerBannerQueue((prev) =>
            prev.some((b) => b.id === bannerId)
              ? prev
              : [...prev.slice(-49), { kind: 'gift', id: bannerId, durationMs, payload }]
          );
        }
        return;
      }

      if (type === 'og_packet:server_notify') {
        const banner = msg.banner as OgPacketServerBannerEvent | undefined;
        if (banner && banner.packetId) {
          const durationMs = Math.max(3000, Math.min(20000, Number(banner.bannerDurationMs ?? 8000)));
          setServerBannerQueue((prev) =>
            prev.some((b) => b.kind === 'og_packet' && b.packetId === banner.packetId)
              ? prev
              : [
                  ...prev.slice(-14),
                  {
                    kind: 'og_packet',
                    id: `ogp-${banner.packetId}`,
                    packetId: banner.packetId,
                    durationMs,
                    payload: banner,
                  },
                ]
          );
        }
        return;
      }

      if (type === 'og_packet:server_clear') {
        const packetId = String(msg.packetId || '');
        if (packetId) {
          setServerBannerQueue((prev) =>
            prev.filter((b) => !(b.kind === 'og_packet' && b.packetId === packetId))
          );
        }
        return;
      }

      if (type === 'og_packet:bag_updated') {
        if (Array.isArray(msg.bag)) {
          setOgPacketBag(msg.bag as OgPacketBagItem[]);
        }
        return;
      }

      if (type === 'vip:level_up_banner') {
        const banner = (msg.event || msg.banner) as VipServerNotificationEvent | undefined;
        const upgradedLevel = Number(banner?.newVipLevel ?? banner?.toLevel ?? 0);
        if (banner && upgradedLevel > 0) {
          const normalizedBanner: VipServerNotificationEvent = {
            ...banner,
            newVipLevel: upgradedLevel,
            toLevel: upgradedLevel,
          };
          const bannerId = String(normalizedBanner.eventKey || `vip-up-${normalizedBanner.userUid}-${upgradedLevel}-${Date.now()}`);
          const durationMs = Math.max(4000, Math.min(18000, Number(normalizedBanner.durationMs ?? 8000)));
          setServerBannerQueue((prev) =>
            prev.some((b) => b.id === bannerId)
              ? prev
              : [
                  ...prev.slice(-14),
                  {
                    kind: 'vip_level_up',
                    id: bannerId,
                    durationMs,
                    payload: normalizedBanner,
                  },
                ]
          );
        }
        return;
      }

      if (type === 'room:level_up') {
        const evt = (msg.event || msg) as RoomLevelUpEvent | undefined;
        if (evt && evt.roomId && evt.newLevel) {
          setRooms((prev) =>
            prev.map((r) =>
              r.id === evt.roomId
                ? { ...r, level: Number(evt.newLevel), xp: Number(evt.totalExp ?? r.xp) }
                : r
            )
          );
          setRoomLevelUpEvent(evt);
        }
        return;
      }

      if (type === 'room:entry-effect') {
        const entryEvtId = typeof msg.entryEventId === 'string' && msg.entryEventId ? msg.entryEventId : '';
        if (entryEvtId) {
          if (seenEntryEventIdsRef.current.has(`fx:${entryEvtId}`)) return;
          seenEntryEventIdsRef.current.add(`fx:${entryEvtId}`);
        }
        const effect = (msg.effect || msg) as RoomEntryEffectEvent | undefined;
        if (effect && effect.userName) {
          setRoomEntryEffectQueue((prev) => [...prev.slice(-6), effect]);
        }
        return;
      }

      if (type === 'og_packet:rain_completed') {
        const evt = (msg.event || msg) as OgPacketRainCompletedEvent | undefined;
        window.dispatchEvent(new CustomEvent('og-packet-event', { detail: msg }));
        if (evt && evt.packetId) {
          setOgRainCompletedSummary(evt);
        }
        return;
      }

      if (type === 'og_packet:new' || type === 'og_packet:rain_start') {
        window.dispatchEvent(new CustomEvent('og-packet-event', { detail: msg }));
        return;
      }

      if (type === 'og_packet:claimed') {
        window.dispatchEvent(new CustomEvent('og-packet-event', { detail: msg }));
        const pktId = String(msg.packetId || '');
        const updatedPkt = (msg.packet ?? null) as OgPacketChatCardMeta | null;
        if (pktId && updatedPkt) {
          setChatThreads((prev) =>
            prev.map((t) => ({
              ...t,
              messages: t.messages.map((m) =>
                m.ogPacketMeta?.packetId === pktId ? { ...m, ogPacketMeta: updatedPkt } : m
              ),
            }))
          );
          setRooms((prev) =>
            prev.map((r) => ({
              ...r,
              messages: r.messages.map((m) =>
                m.ogPacketMeta?.packetId === pktId ? { ...m, ogPacketMeta: updatedPkt } : m
              ),
            }))
          );
        }
        return;
      }

      if (type === 'og_packet:expired') {
        window.dispatchEvent(new CustomEvent('og-packet-event', { detail: msg }));
        const pktId = String(msg.packetId || '');
        if (pktId) {
          setChatThreads((prev) =>
            prev.map((t) => ({
              ...t,
              messages: t.messages.map((m) =>
                m.ogPacketMeta?.packetId === pktId
                  ? { ...m, ogPacketMeta: { ...m.ogPacketMeta, status: 'expired' } }
                  : m
              ),
            }))
          );
          setRooms((prev) =>
            prev.map((r) => ({
              ...r,
              messages: r.messages.map((m) =>
                m.ogPacketMeta?.packetId === pktId
                  ? { ...m, ogPacketMeta: { ...m.ogPacketMeta, status: 'expired' } }
                  : m
              ),
            }))
          );
        }
        return;
      }

      if (type === 'og_packet:top5') {
        const roomId = String(msg.roomId || '');
        const packetId = String(msg.packetId || '');
        const grabbers = Array.isArray(msg.grabbers) ? (msg.grabbers as OgPacketTop5Entry[]) : [];
        if (roomId && packetId && grabbers.length > 0) {
          const top5MsgId = `ogp-top5-${packetId}`;
          setRooms((prev) =>
            prev.map((r) => {
              if (r.id !== roomId) return r;
              if (r.messages.some((m) => m.id === top5MsgId)) return r;
              return {
                ...r,
                messages: [
                  ...r.messages,
                  {
                    id: top5MsgId,
                    senderName: 'OG Packet',
                    senderColor: '#FDE68A',
                    text: 'TOP 5 OG PACKET GRABBERS',
                    timestamp: new Date().toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    }),
                    kind: 'og_packet_top5' as const,
                    ogPacketTop5Meta: {
                      packetId,
                      senderName: String(msg.senderName || 'Host'),
                      totalCoins: Number(msg.totalCoins ?? 0),
                      totalQty: Number(msg.totalQty ?? grabbers.length),
                      grabbers,
                    },
                  },
                ],
              };
            })
          );
        }
        return;
      }

      if (type === 'gift:received') {
        const senderName = String(msg.senderName || 'Someone');
        const giftName = String(msg.giftName || 'Gift');
        const qty = Math.max(1, Number(msg.quantity ?? 1));
        const charmEarned = Number(msg.charmEarned ?? 0);
        if (!activeRoomIdRef.current) {
          showToastRef.current(`${senderName} sent you ${qty > 1 ? `${qty}× ` : ''}${giftName}! (+${formatCompactNumber(charmEarned)} Charm)`);
        }
        soundFx.playVictory();
        void hydrateBackendStateRef.current();
        return;
      }

      if (
        type === 'room:joined' ||
        type === 'room:roster-updated' ||
        type === 'room:participant-joined' ||
        type === 'room:participant-left'
      ) {
        const roomId = String(msg.roomId || '');
        const participants = (msg.participants as Array<{
          userUid: string;
          publicId?: string;
          name: string;
          photoUrl?: string | null;
          equippedFrameId?: string | null;
          vipLevel: number;
          charmPoints?: number;
          charmLevel?: number;
          seatIndex: number | null;
          role: 'owner' | 'co_owner' | 'admin' | 'speaker' | 'listener';
          roomRole?: 'owner' | 'co_owner' | 'admin' | 'member' | 'visitor';
          isMuted: boolean;
          isSpeaking: boolean;
          isOfficialAdmin?: boolean;
          accountRole?: AccountRole;
          customTitle?: UserCustomTitle | null;
          isLifted?: boolean;
          liftedAt?: string | null;
          relationshipTags?: Array<{
            id?: string;
            partnerUid: string;
            partnerName?: string;
            partnerPhotoUrl?: string | null;
            tagType: string;
            level: number;
            charmScore?: number;
            status?: string;
            startedAt?: string | null;
            ringNumber?: number | null;
            ringName?: string | null;
          }>;
        }>) || [];

        const liveSelfProfile = userProfileRef.current;
        const liveCharm = charmRef.current;
        const selfKey = liveSelfProfile.publicId || liveSelfProfile.uid;
        const myParticipant = participants.find(
          (p) => p.userUid === selfKey || p.userUid === liveSelfProfile.uid || p.publicId === selfKey
        );

        // Guard against stale in-flight roster packets overriding a fresh seat-take or seat-leave
        const pendingOp = pendingSeatOpRef.current;
        const hasFreshPendingOp = Boolean(
          pendingOp &&
            pendingOp.roomId === roomId &&
            Date.now() - pendingOp.atMs < 2500
        );
        const isSelfRosterEntry = (p: (typeof participants)[number]) =>
          p.userUid === selfKey || p.userUid === liveSelfProfile.uid || p.publicId === selfKey;
        let activePendingOp = hasFreshPendingOp ? pendingOp : null;
        if (pendingOp && pendingOp.roomId === roomId) {
          const seatTakenByOther =
            pendingOp.seatIndex !== null &&
            participants.some(
              (p) => p.seatIndex === pendingOp.seatIndex && !isSelfRosterEntry(p)
            );
          const serverMatchesOp = (myParticipant?.seatIndex ?? null) === pendingOp.seatIndex;
          if (serverMatchesOp || seatTakenByOther || !hasFreshPendingOp) {
            pendingSeatOpRef.current = null;
            activePendingOp = null;
          }
        }

        const effectiveMySeatIndex = activePendingOp
          ? activePendingOp.seatIndex
          : myParticipant
            ? myParticipant.seatIndex
            : userSeatIndexRef.current;

        const mySeated = effectiveMySeatIndex !== null;

        const pendingMute = pendingMuteOpRef.current;
        const hasFreshPendingMute = Boolean(
          pendingMute &&
            pendingMute.roomId === roomId &&
            Date.now() - pendingMute.atMs < 1800
        );
        let activePendingMute = hasFreshPendingMute ? pendingMute : null;
        if (pendingMute && pendingMute.roomId === roomId) {
          const serverMatchesMute = Boolean(myParticipant?.isMuted) === pendingMute.isMuted;
          if (serverMatchesMute || !hasFreshPendingMute) {
            pendingMuteOpRef.current = null;
            activePendingMute = null;
          }
        }

        // Preserve client mic preference whenever unseated or when a local mic/seat change is in flight
        const serverMuted = !mySeated
          ? isMicMutedRef.current
          : activePendingMute
            ? activePendingMute.isMuted
            : activePendingOp
              ? isMicMutedRef.current
              : myParticipant
                ? Boolean(myParticipant.isMuted)
                : isMicMutedRef.current;

        if (myParticipant || activePendingOp) {
          userSeatIndexRef.current = effectiveMySeatIndex;
          setUserSeatIndex(effectiveMySeatIndex);
          if (mySeated && serverMuted !== isMicMutedRef.current) {
            isMicMutedRef.current = serverMuted;
            setIsMicMuted(serverMuted);
            ogRealtime.syncLocalMicMuteState(serverMuted);
          }
        }

        if (roomId === activeRoomIdRef.current) {
          const allUids = participants.map((p) => p.userUid).filter(Boolean);
          roomParticipantUidsRef.current = allUids;
          void ogRealtime
            .syncRoomPeers(roomId, allUids, {
              seated: mySeated,
              muted: mySeated ? serverMuted : true,
            })
            .then((stream) => {
              setIsLiveMicActive(
                Boolean(
                  userSeatIndexRef.current !== null &&
                    !isMicMutedRef.current &&
                    (stream || ogRealtime.isLocalMicLive())
                )
              );
            });
        }

        const joinedLockedList =
          type === 'room:joined' && Array.isArray(msg.lockedSeats)
            ? msg.lockedSeats.map(Number).filter((n) => Number.isInteger(n) && n > 0)
            : null;
        const joinedLockedSet = joinedLockedList ? new Set(joinedLockedList) : null;
        const joinedPkState =
          type === 'room:joined' && msg.pkState !== undefined
            ? ((msg.pkState as VoiceRoom['pkState'] | null) ?? undefined)
            : undefined;
        const joinedSeatCapacity =
          type === 'room:joined' && typeof msg.seatCapacity === 'number'
            ? Number(msg.seatCapacity)
            : undefined;

        setRooms((prev) =>
          prev.map((room) => {
            if (room.id !== roomId) return room;
            const seatMap = new Map(participants.filter((p) => p.seatIndex !== null).map((p) => [p.seatIndex!, p]));
            if (activePendingOp) {
              for (const [sIdx, p] of Array.from(seatMap.entries())) {
                if (isSelfRosterEntry(p)) {
                  seatMap.delete(sIdx);
                }
              }
              if (
                activePendingOp.seatIndex !== null &&
                !seatMap.has(activePendingOp.seatIndex) &&
                !(joinedLockedSet && joinedLockedSet.has(activePendingOp.seatIndex))
              ) {
                seatMap.set(
                  activePendingOp.seatIndex,
                  myParticipant
                    ? {
                        ...myParticipant,
                        seatIndex: activePendingOp.seatIndex,
                        role:
                          activePendingOp.seatIndex === 0
                            ? 'owner'
                            : myParticipant.role === 'listener'
                              ? 'speaker'
                              : myParticipant.role,
                        isMuted: serverMuted,
                      }
                    : {
                        userUid: selfKey,
                        publicId: liveSelfProfile.publicId,
                        name: liveSelfProfile.name,
                        photoUrl: liveSelfProfile.photoUrl ?? null,
                        equippedFrameId: liveSelfProfile.equippedFrameId ?? null,
                        vipLevel: effectiveVipLevelRef.current,
                        charmPoints: liveCharm,
                        seatIndex: activePendingOp.seatIndex,
                        role: activePendingOp.seatIndex === 0 ? 'owner' : 'speaker',
                        isMuted: serverMuted,
                        isSpeaking: false,
                      }
                );
              }
            }
            const targetCapacity = Math.max(
              room.seats.length,
              joinedSeatCapacity ?? (!room.isOfficial && room.level >= 9 ? 15 : room.seats.length)
            );
            const paddedSeats =
              room.seats.length >= targetCapacity
                ? room.seats
                : [
                    ...room.seats,
                    ...Array.from({ length: targetCapacity - room.seats.length }, (_, offset) => ({
                      seatIndex: room.seats.length + offset,
                      occupant: null,
                      role: 'empty' as const,
                      isMuted: false,
                      isSeatMuted: false,
                      isLocked: false,
                      isSpeaking: false,
                      audioLevel: 0,
                      giftScore: 0,
                    })),
                  ];
            const joinedMutedList =
              type === 'room:joined' && Array.isArray(msg.mutedSeats)
                ? (msg.mutedSeats as unknown[]).map(Number).filter((n) => Number.isInteger(n) && n > 0)
                : null;
            const joinedMutedSet = joinedMutedList ? new Set(joinedMutedList) : null;
            const nextSeats = paddedSeats.map((seat) => {
              const effectiveLocked = joinedLockedSet
                ? seat.seatIndex > 0 && joinedLockedSet.has(seat.seatIndex)
                : seat.isLocked;
              const effectiveSeatMuted = joinedMutedSet
                ? seat.seatIndex > 0 && joinedMutedSet.has(seat.seatIndex)
                : Boolean(seat.isSeatMuted);
              const p = seatMap.get(seat.seatIndex);
              if (!p) {
                return {
                  ...seat,
                  isLocked: effectiveLocked,
                  isSeatMuted: effectiveSeatMuted,
                  occupant: null,
                  role: 'empty' as const,
                  roomRole: undefined,
                  isUser: false,
                  isMuted: false,
                  isSpeaking: false,
                  audioLevel: 0,
                  isLifted: false,
                  liftedAt: null,
                  relationshipTags: [],
                };
              }
              const isSelf =
                p.userUid === liveSelfProfile.uid ||
                p.userUid === liveSelfProfile.publicId ||
                p.publicId === liveSelfProfile.publicId;
              const prevSameOccupantPhoto =
                seat.occupant &&
                (seat.occupant.uid === p.userUid ||
                  seat.occupant.publicId === p.publicId ||
                  seat.occupant.publicId === p.userUid)
                  ? seat.occupant.photoUrl
                  : undefined;
              const av: AvatarConfig = isSelf
                ? {
                    ...liveSelfProfile,
                    photoUrl: liveSelfProfile.photoUrl || p.photoUrl || prevSameOccupantPhoto || undefined,
                    relationshipTags: p.relationshipTags ?? [],
                    customTitle: p.customTitle !== undefined ? p.customTitle : liveSelfProfile.customTitle,
                    isLifted: Boolean(p.isLifted),
                    liftedAt: p.liftedAt ?? null,
                  }
                : {
                    id: p.userUid,
                    uid: p.userUid,
                    publicId: p.publicId,
                    name: p.name,
                    handle: `@${p.name.toLowerCase().replace(/\s+/g, '')}`,
                    photoUrl: p.photoUrl || prevSameOccupantPhoto || undefined,
                    equippedFrameId: p.equippedFrameId ?? null,
                    relationshipTags: p.relationshipTags ?? [],
                    skinTone: '#D69E76',
                    hairColor: '#1E293B',
                    robeColor: '#7C3AED',
                    accentColor: '#38BDF8',
                    ornament: 'crown',
                    isOfficialAdmin: Boolean(p.isOfficialAdmin),
                    accountRole: p.accountRole,
                    customTitle: p.customTitle ?? null,
                    isLifted: Boolean(p.isLifted),
                    liftedAt: p.liftedAt ?? null,
                  };
              return {
                ...seat,
                isLocked: effectiveLocked,
                isSeatMuted: effectiveSeatMuted,
                occupant: av,
                role:
                  p.role === 'owner'
                    ? ('owner' as const)
                    : p.role === 'co_owner'
                      ? ('co_owner' as const)
                      : p.role === 'admin'
                        ? ('admin' as const)
                        : ('speaker' as const),
                roomRole: p.roomRole,
                isUser: isSelf,
                isMuted: effectiveSeatMuted ? true : p.isMuted,
                isSpeaking: effectiveSeatMuted ? false : p.isSpeaking,
                audioLevel: p.isSpeaking && !p.isMuted ? 0.4 : 0,
                isLifted: Boolean(p.isLifted),
                liftedAt: p.liftedAt ?? null,
                vipLevel: Math.min(20, p.vipLevel),
                charmValue: isSelf
                  ? liveCharm
                  : Number(p.charmPoints ?? 0),
                relationshipTags: p.relationshipTags ?? [],
              };
            });

            const nextListeners: RoomListener[] = participants
              .filter((p) => (isSelfRosterEntry(p) ? effectiveMySeatIndex === null : p.seatIndex === null))
              .map((p) => ({
                uid: p.userUid,
                name: p.name,
                avatarId: p.userUid,
                photoUrl: p.photoUrl ?? null,
                equippedFrameId: p.equippedFrameId ?? null,
                vipLevel: Math.min(20, p.vipLevel),
                charm: Number(p.charmPoints ?? 0),
                isMuted: p.isMuted,
                isOfficialAdmin: Boolean(p.isOfficialAdmin),
                accountRole: p.accountRole,
                roomRole: p.roomRole,
                customTitle: p.customTitle ?? null,
                isLifted: Boolean(p.isLifted),
                liftedAt: p.liftedAt ?? null,
              }));

            // CRITICAL: NEVER wipe room chat messages on reconnect/refresh/room:joined!
            // Chat is cleared only when the user genuinely exits or enters a new room session.
            let initialMsgs = room.messages;
            const isReconnectEvent = Boolean(msg.isReconnect);
            const serverEntryEventId =
              typeof msg.entryEventId === 'string' && msg.entryEventId ? msg.entryEventId : '';
            const entryParticipant =
              isReconnectEvent
                ? null
                : type === 'room:participant-joined'
                  ? ((msg.participant as { userUid?: string; publicId?: string; name?: string } | undefined) ?? null)
                  : type === 'room:joined'
                    ? {
                        userUid: selfKey,
                        publicId: liveSelfProfile.publicId,
                        name: liveSelfProfile.name,
                      }
                    : null;
            if (entryParticipant && entryParticipant.name) {
              const dedupKey = serverEntryEventId
                ? `msg:${serverEntryEventId}`
                : `msg:${roomId}:${entryParticipant.publicId || entryParticipant.userUid || entryParticipant.name}`;
              const alreadyAnnounced = serverEntryEventId
                ? seenEntryEventIdsRef.current.has(dedupKey)
                : Date.now() - (recentRoomEntryRef.current.get(dedupKey) ?? 0) < 120_000;
              if (!alreadyAnnounced) {
                if (serverEntryEventId) {
                  seenEntryEventIdsRef.current.add(dedupKey);
                } else {
                  recentRoomEntryRef.current.set(dedupKey, Date.now());
                }
                const entryText = `${entryParticipant.name} entered`;
                const entryMsgId = serverEntryEventId ? `entry-${serverEntryEventId}` : `entry-${roomId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                if (!initialMsgs.some((m) => m.id === entryMsgId)) {
                  initialMsgs = [
                    ...initialMsgs,
                    {
                      id: entryMsgId,
                      senderName: 'System',
                      senderColor: '#FDE68A',
                      text: entryText,
                      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                      kind: 'system' as const,
                    },
                  ];
                }
              }
            }

            const joinedGiftCounts =
              type === 'room:joined' && msg.giftCountsByGiftId && typeof msg.giftCountsByGiftId === 'object'
                ? (msg.giftCountsByGiftId as Record<string, number>)
                : room.giftCountsByGiftId;

            const joinedStatus =
              type === 'room:joined' && (msg.roomStatus === 'closed' || msg.roomStatus === 'active')
                ? (msg.roomStatus as 'active' | 'closed')
                : room.status;
            const joinedReason =
              type === 'room:joined' && msg.closedReason !== undefined
                ? (msg.closedReason ? String(msg.closedReason) : null)
                : room.closedReason;

            const joinedRoomMusic =
              type === 'room:joined' && msg.roomMusic !== undefined
                ? (msg.roomMusic as RoomMusicState | null)
                : room.roomSettings?.roomMusic;
            const joinedMicMode =
              type === 'room:joined' && msg.micRequestMode !== undefined
                ? Boolean(msg.micRequestMode)
                : room.roomSettings?.micRequestMode;
            const joinedMicRequests =
              type === 'room:joined' && Array.isArray(msg.micRequests)
                ? normalizeMicRequests(msg.micRequests)
                : room.micRequests;

            const nextOwnerPresent =
              typeof msg.ownerPresent === 'boolean'
                ? msg.ownerPresent
                : participants.some(
                    (p) => p.userUid === room.ownerUid || p.publicId === room.ownerUid || p.role === 'owner'
                  );

            return {
              ...room,
              status: joinedStatus,
              closedReason: joinedReason,
              ownerPresent: nextOwnerPresent,
              lockedSeats: joinedLockedList ?? room.lockedSeats,
              mutedSeats: joinedMutedList ?? room.mutedSeats,
              giftCountsByGiftId: joinedGiftCounts,
              pkState: type === 'room:joined' ? joinedPkState : room.pkState,
              roomSettings: {
                ...(room.roomSettings || {}),
                ...(joinedMutedList ? { mutedSeats: joinedMutedList } : {}),
                ...(joinedRoomMusic !== undefined ? { roomMusic: joinedRoomMusic } : {}),
                ...(joinedMicMode !== undefined ? { micRequestMode: joinedMicMode } : {}),
              },
              micRequests: joinedMicRequests,
              listenerCount: Math.max(1, participants.length),
              listeners: nextListeners,
              seats: nextSeats,
              messages: initialMsgs,
            };
          })
        );
        return;
      }

      if (type === 'room:speaking-updated') {
        const roomId = String(msg.roomId || '');
        const targetUid = String(msg.userUid || '');
        const speakingNow = Boolean(msg.isSpeaking);
        const mutedNow = typeof msg.isMuted === 'boolean' ? msg.isMuted : undefined;
        if (!roomId || !targetUid) return;
        setRooms((prev) =>
          prev.map((room) => {
            if (room.id !== roomId) return room;
            let changed = false;
            const nextSeats = room.seats.map((seat) => {
              const occ = seat.occupant;
              const match = occ && (occ.uid === targetUid || occ.publicId === targetUid);
              if (!match) return seat;
              const nextMuted = mutedNow !== undefined ? mutedNow : seat.isMuted;
              const effectiveSpeaking = nextMuted ? false : speakingNow;
              const nextAudioLevel = effectiveSpeaking ? Math.max(0.28, seat.audioLevel ?? 0) : 0;
              if (seat.isSpeaking === effectiveSpeaking && seat.isMuted === nextMuted) {
                return seat;
              }
              changed = true;
              return {
                ...seat,
                isMuted: nextMuted,
                isSpeaking: effectiveSpeaking,
                audioLevel: nextAudioLevel,
              };
            });
            return changed ? { ...room, seats: nextSeats } : room;
          })
        );
        return;
      }

      if (type === 'room:seat-rejected') {
        const rejectedRoomId = String(msg.roomId || '');
        const reason = String(msg.reason || 'Seat is unavailable.');
        const serverSeatIndex =
          typeof msg.currentSeatIndex === 'number' ? Number(msg.currentSeatIndex) : null;
        pendingSeatOpRef.current = null;
        if (rejectedRoomId === activeRoomIdRef.current) {
          showToastRef.current(reason);
          userSeatIndexRef.current = serverSeatIndex;
          setUserSeatIndex(serverSeatIndex);
          if (serverSeatIndex === null) {
            // Only release local mic when actually unseated — keep listening to active room speakers!
            releaseLocalMicKeepListeningRef.current();
          } else {
            const liveSelf = userProfileRef.current;
            setRooms((prev) =>
              prev.map((room) =>
                room.id === rejectedRoomId
                  ? {
                      ...room,
                      seats: room.seats.map((seat) =>
                        seat.seatIndex === serverSeatIndex
                          ? {
                              ...seat,
                              occupant: seat.occupant || liveSelf,
                              role: serverSeatIndex === 0 ? 'owner' : seat.role === 'empty' ? 'speaker' : seat.role,
                              isUser: true,
                              isMuted: isMicMutedRef.current,
                            }
                          : seat.isUser
                            ? {
                                ...seat,
                                occupant: null,
                                role: 'empty',
                                isUser: false,
                                isSpeaking: false,
                                audioLevel: 0,
                              }
                            : seat
                      ),
                    }
                  : room
              )
            );
          }
        }
        return;
      }

      if (type === 'room:seat-locks-updated') {
        const roomId = String(msg.roomId || '');
        const nextLocked = Array.isArray(msg.lockedSeats)
          ? msg.lockedSeats.map(Number).filter((n) => Number.isInteger(n) && n > 0)
          : [];
        const lockSet = new Set(nextLocked);
        setRooms((prev) =>
          prev.map((room) =>
            room.id === roomId
              ? {
                  ...room,
                  lockedSeats: nextLocked,
                  seats: room.seats.map((seat) => ({
                    ...seat,
                    isLocked: seat.seatIndex > 0 && lockSet.has(seat.seatIndex),
                  })),
                }
              : room
          )
        );
        return;
      }

      if (type === 'room:seat-mutes-updated') {
        const roomId = String(msg.roomId || '');
        const nextMutedSeats = Array.isArray(msg.mutedSeats)
          ? msg.mutedSeats.map(Number).filter((n) => Number.isInteger(n) && n > 0)
          : [];
        const muteSet = new Set(nextMutedSeats);
        if (roomId === activeRoomIdRef.current && userSeatIndexRef.current !== null && muteSet.has(userSeatIndexRef.current)) {
          isMicMutedRef.current = true;
          setIsMicMuted(true);
          setIsLiveMicActive(false);
          ogRealtime.setMicMuted(true);
        }
        setRooms((prev) =>
          prev.map((room) =>
            room.id === roomId
              ? {
                  ...room,
                  mutedSeats: nextMutedSeats,
                  roomSettings: {
                    ...(room.roomSettings ?? {}),
                    mutedSeats: nextMutedSeats,
                  },
                  seats: room.seats.map((seat) => {
                    const seatMuted = seat.seatIndex > 0 && muteSet.has(seat.seatIndex);
                    return {
                      ...seat,
                      isSeatMuted: seatMuted,
                      isMuted: seatMuted ? true : seat.isMuted,
                      isSpeaking: seatMuted ? false : seat.isSpeaking,
                    };
                  }),
                }
              : room
          )
        );
        return;
      }

      if (type === 'room:seat-lift-updated') {
        const roomId = String(msg.roomId || '');
        const targetUid = String(msg.targetUid || '');
        const lifted = Boolean(msg.isLifted ?? msg.lifted);
        const removedFromSeat = Boolean(msg.removedFromSeat);
        const liftedAt = typeof msg.liftedAt === 'string' ? msg.liftedAt : null;
        if (!roomId || !targetUid) return;
        const liveSelf = userProfileRef.current;
        const isSelfTarget = targetUid === liveSelf.uid || targetUid === liveSelf.publicId;
        if (removedFromSeat && isSelfTarget && roomId === activeRoomIdRef.current) {
          userSeatIndexRef.current = null;
          setUserSeatIndex(null);
          isMicMutedRef.current = true;
          setIsMicMuted(true);
          setIsLiveMicActive(false);
          releaseLocalMicKeepListeningRef.current();
          showToastRef.current('You were lifted off your seat and moved to the audience.');
        }
        setRooms((prev) =>
          prev.map((room) => {
            if (room.id !== roomId) return room;
            return {
              ...room,
              seats: room.seats.map((seat) => {
                const occ = seat.occupant;
                const match = occ && (occ.uid === targetUid || occ.publicId === targetUid);
                if (!match) return seat;
                if (removedFromSeat) {
                  return {
                    ...seat,
                    occupant: null,
                    role: 'empty' as const,
                    roomRole: undefined,
                    isUser: false,
                    isMuted: false,
                    isSpeaking: false,
                    audioLevel: 0,
                    isLifted: false,
                    liftedAt: null,
                    relationshipTags: [],
                  };
                }
                return {
                  ...seat,
                  isLifted: lifted,
                  liftedAt,
                  occupant: { ...occ, isLifted: lifted, liftedAt },
                };
              }),
              listeners: room.listeners.map((l) =>
                l.uid === targetUid ? { ...l, isLifted: lifted, liftedAt } : l
              ),
            };
          })
        );
        return;
      }

      if (type === 'room:operation-records-updated') {
        const roomId = String(msg.roomId || '');
        const records = Array.isArray(msg.operationRecords) ? msg.operationRecords : null;
        if (!roomId || !records) return;
        setRooms((prev) =>
          prev.map((room) =>
            room.id === roomId
              ? {
                  ...room,
                  roomSettings: {
                    ...(room.roomSettings ?? {}),
                    operationRecords: records,
                  },
                }
              : room
          )
        );
        return;
      }

      if (type === 'room:seat-invite-received') {
        const inviteId = String(msg.inviteId || '');
        const roomId = String(msg.roomId || '');
        if (!inviteId || !roomId) return;
        setIncomingSeatInvite({
          inviteId,
          roomId,
          roomTitle: String(msg.roomTitle || 'Voice Room'),
          seatIndex: Math.max(1, Number(msg.seatIndex ?? 1)),
          fromUid: String(msg.inviterUid || ''),
          fromName: String(msg.inviterName || 'Host'),
          fromPhotoUrl: typeof msg.inviterPhotoUrl === 'string' ? msg.inviterPhotoUrl : null,
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Number(msg.expiresAt || Date.now() + 60_000)).toISOString(),
        });
        soundFx.playMove();
        return;
      }

      if (type === 'room:seat-invite-sent') {
        // Silenced inside Voice Room to keep stage uncluttered above owner's seat
        return;
      }

      if (type === 'room:seat-invite-declined') {
        // Silenced inside Voice Room to keep stage uncluttered above owner's seat
        return;
      }

      if (type === 'room:chat') {
        const roomId = String(msg.roomId || '');
        const raw = msg.message as
          | {
              id?: string | number;
              senderUid?: string;
              senderName?: string;
              senderRoomRole?: 'owner' | 'co_owner' | 'admin' | 'member' | 'visitor';
              senderRole?: AccountRole;
              senderIsOfficial?: boolean;
              vipLevel?: number;
              body?: string;
              imageUrl?: string | null;
              kind?: string;
              ogPacketMeta?: OgPacketChatCardMeta | null;
              senderRoomBubbleId?: string | null;
              senderRoomBubbleUrl?: string | null;
              senderRoomBubbleStyle?: string | null;
              senderRoomBubbleColor?: string | null;
              createdAt?: string;
            }
          | undefined;
        if (!raw || (!raw.body && !raw.imageUrl && raw.kind !== 'og_packet')) return;
        const msgId = String(raw.id ?? `rc-${Date.now()}`);
        const resolvedKind =
          raw.kind === 'system'
            ? ('system' as const)
            : raw.kind === 'og_packet'
              ? ('og_packet' as const)
              : ('chat' as const);
        setRooms((prev) =>
          prev.map((r) => {
            if (r.id !== roomId) return r;
            if (r.messages.some((m) => m.id === msgId)) return r;
            return {
              ...r,
              messages: [
                ...r.messages,
                {
                  id: msgId,
                  senderUid: raw.senderUid,
                  senderName: raw.senderName || 'Player',
                  senderRoomRole: raw.senderRoomRole,
                  senderRole: raw.senderRole,
                  senderIsOfficial:
                    raw.senderIsOfficial !== undefined
                      ? Boolean(raw.senderIsOfficial)
                      : raw.senderRole
                        ? isOfficialAppAdminRole(raw.senderRole)
                        : undefined,
                  senderColor: getVipNameColor(Math.min(20, Number(raw.vipLevel ?? 0))),
                  text: raw.body || (raw.imageUrl ? '📷 Photo' : ''),
                  imageUrl: raw.imageUrl || undefined,
                  timestamp: raw.createdAt
                    ? new Date(raw.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                    : 'Now',
                  kind: resolvedKind,
                  ogPacketMeta: raw.ogPacketMeta ?? null,
                  senderRoomBubbleId: raw.senderRoomBubbleId ?? null,
                  senderRoomBubbleUrl: raw.senderRoomBubbleUrl ?? null,
                  senderRoomBubbleStyle: raw.senderRoomBubbleStyle ?? null,
                  senderRoomBubbleColor: raw.senderRoomBubbleColor ?? null,
                },
              ],
            };
          })
        );
        return;
      }

      if (type === 'room:vip-entrance') {
        const entryEvtId = typeof msg.entryEventId === 'string' && msg.entryEventId ? msg.entryEventId : '';
        if (entryEvtId) {
          if (seenEntryEventIdsRef.current.has(`vip:${entryEvtId}`)) return;
          seenEntryEventIdsRef.current.add(`vip:${entryEvtId}`);
        }
        const vipLvl = Math.min(20, Number(msg.vipLevel ?? 0));
        if (vipLvl < 1) {
          return;
        }
        const fullCinematic = (Boolean(msg.fullScreenCinematic) || vipLvl >= 15) && vipLvl < 18;
        if (vipEntryTimeoutRef.current) clearTimeout(vipEntryTimeoutRef.current);
        setVipEntryBanner({
          name: String(msg.name || 'VIP Guest'),
          vipLevel: vipLvl,
          effectId: 'entry-golden-flame',
          fullScreenCinematic: fullCinematic,
        });
        vipEntryTimeoutRef.current = window.setTimeout(
          () => setVipEntryBanner(null),
          fullCinematic ? 4800 : 3200
        );
        return;
      }

      if (type === 'room:gift-fx') {
        const rawGiftObj = msg.gift as
          | (VirtualGift & { artworkUrl?: string | null; animationUrl?: string | null })
          | undefined;
        const resolvedGift: VirtualGift | null = rawGiftObj
          ? {
              ...rawGiftObj,
              customArtworkUrl: rawGiftObj.customArtworkUrl || rawGiftObj.artworkUrl || undefined,
              customVideoUrl: rawGiftObj.customVideoUrl || rawGiftObj.animationUrl || undefined,
              animationDurationMs: Math.max(7000, Number(rawGiftObj.animationDurationMs ?? msg.giftDurationMs ?? 7000)),
            }
          : msg.giftId
            ? {
                id: String(msg.giftId),
                name: String(msg.giftName || 'Gift'),
                cost: Number(msg.giftCost ?? 0),
                charmValue: Number(msg.charmAdded ?? 0),
                randomCoinsMin: 0,
                randomCoinsMax: 0,
                rarity: (['Standard', 'Signature', 'Mythic'].includes(String(msg.giftRarity))
                  ? msg.giftRarity
                  : 'Standard') as VirtualGift['rarity'],
                primaryColor: '#F472B6',
                secondaryColor: '#FBBF24',
                description: '',
                particleStyle: 'heart',
                giftNumber: Number(msg.giftNumber ?? 1),
                customArtworkUrl: typeof msg.giftArtworkUrl === 'string' ? msg.giftArtworkUrl : undefined,
                customVideoUrl: typeof msg.giftAnimationUrl === 'string' ? msg.giftAnimationUrl : undefined,
                animationDurationMs: Math.max(7000, Number(msg.giftDurationMs ?? 7000)),
              }
            : null;
        if (!resolvedGift) return;
        const targetRoomId = String(msg.roomId || activeRoomIdRef.current || '');
        const qty = Math.max(1, Number(msg.quantity ?? 1));
        const coinsSpent = Number(msg.coinsSpent ?? msg.totalCost ?? Number(resolvedGift.cost ?? 0) * qty);
        const coinsCredited = Number(msg.coinsCreditedToRecipient ?? 0);
        const charmEarned = Number(msg.charmEarned ?? msg.charmAdded ?? 0);
        const bonusCoins = Number(msg.randomCoinsEarned ?? 0);
        const isPackageGift = Boolean(msg.isPackageGift);
        const txId = typeof msg.txId === 'string' && msg.txId ? msg.txId : `ws-gft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const senderNameStr = String(msg.senderName || 'Player');
        const recipientNameStr = String(msg.recipientName || msg.recipientUid || 'Host');
        const giftImageUrl =
          (typeof msg.giftImageUrl === 'string' && msg.giftImageUrl) ||
          resolvedGift.customArtworkUrl ||
          null;
        const customNote = typeof msg.customMessage === 'string' ? msg.customMessage : null;

        // ALWAYS deliver real-time gift transaction message into bottom room chat for EVERY participant (deduplicated by txId)
        if (targetRoomId && !seenGiftTxIdsRef.current.has(txId)) {
          seenGiftTxIdsRef.current.add(txId);
          const now = new Date();
          const timestamp = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
          const giftMsgId = `gift-${txId}`;
          const valueParts: string[] = [];
          if (coinsSpent > 0) valueParts.push(`${coinsSpent.toLocaleString()} Coins`);
          if (coinsCredited > 0) valueParts.push(`+${coinsCredited.toLocaleString()} Credited`);
          if (charmEarned > 0) valueParts.push(`+${charmEarned.toLocaleString()} Charm`);
          if (bonusCoins > 0) valueParts.push(`+${bonusCoins.toLocaleString()} Bonus`);
          const textLine = `sent ${qty > 1 ? `${qty}x ` : ''}${resolvedGift.name} to ${recipientNameStr}${
            customNote ? ` · "${customNote}"` : ''
          }${valueParts.length > 0 ? ` (${valueParts.join(' · ')})` : ''}`;

          setRooms((prev) =>
            prev.map((r) => {
              if (r.id !== targetRoomId) return r;
              if (r.messages.some((m) => m.id === giftMsgId)) return r;
              return {
                ...r,
                messages: [
                  ...r.messages,
                  {
                    id: giftMsgId,
                    senderUid: typeof msg.senderUid === 'string' ? msg.senderUid : undefined,
                    senderName: senderNameStr,
                    senderColor: '#FBBF24',
                    text: textLine,
                    imageUrl: giftImageUrl || undefined,
                    timestamp,
                    kind: 'gift' as const,
                    giftMeta: {
                      txId,
                      giftId: resolvedGift.id,
                      giftName: resolvedGift.name,
                      giftImageUrl,
                      quantity: qty,
                      senderName: senderNameStr,
                      recipientName: recipientNameStr,
                      coinsSpent,
                      coinsCredited,
                      charmEarned,
                      bonusCoins,
                      isPackageGift,
                      customMessage: customNote,
                    },
                  },
                ],
              };
            })
          );
        }

        const liveProf = userProfileRef.current;
        if (msg.senderUid === liveProf.uid || msg.senderUid === liveProf.publicId) {
          return;
        }
        const isSuperBigGift = Boolean(msg.isSuperBigGift || msg.isBigAnnouncement || coinsSpent >= 130_000);
        const payload: ActiveGiftEvent = {
          eventId: `ws-gift-${txId}`,
          gift: resolvedGift,
          senderName: senderNameStr,
          senderPhotoUrl: typeof msg.senderPhotoUrl === 'string' ? msg.senderPhotoUrl : undefined,
          recipientUid: typeof msg.recipientUid === 'string' ? msg.recipientUid : undefined,
          recipientName: recipientNameStr,
          quantity: qty,
          unitQuantity: qty,
          isSelfSender: false,
          coinsSpent,
          charmEarned,
          randomCoinsEarned: bonusCoins,
          customMessage: customNote || undefined,
          isBigGift: Boolean(msg.isBigGift || isSuperBigGift || coinsSpent >= 500),
          isSuperBigGift,
        };
        enqueueGiftAnimationRef.current(payload);
        return;
      }

      if (type === 'room:emote') {
        const roomId = String(msg.roomId || '');
        const senderUid = String(msg.userUid || '');
        const senderPublicId = String(msg.publicId || senderUid);
        const emoteNumber = Number(msg.emoteNumber ?? 1);
        const label = String(msg.label || 'Emote');
        const imageUrl = typeof msg.imageUrl === 'string' && msg.imageUrl ? msg.imageUrl : undefined;
        const motion = (msg.motion as EmoteMotion) || 'bounce';
        const triggeredAt = Number(msg.triggeredAt ?? Date.now());
        if (!roomId || (!senderUid && !senderPublicId)) return;
        const nextEmote = { emoteNumber, label, motion, imageUrl, triggeredAt };
        setRooms((prev) =>
          prev.map((room) =>
            room.id === roomId
              ? {
                  ...room,
                  seats: room.seats.map((seat) => {
                    const occ = seat.occupant;
                    const matches =
                      occ &&
                      (occ.uid === senderUid ||
                        occ.uid === senderPublicId ||
                        occ.publicId === senderUid ||
                        occ.publicId === senderPublicId);
                    return matches ? { ...seat, activeEmote: nextEmote } : seat;
                  }),
                }
              : room
          )
        );
        const emoteSeatKey = `${roomId}:${senderUid || senderPublicId}`;
        if (emoteTimeoutsByKeyRef.current[emoteSeatKey]) {
          window.clearTimeout(emoteTimeoutsByKeyRef.current[emoteSeatKey]);
        }
        emoteTimeoutsByKeyRef.current[emoteSeatKey] = window.setTimeout(() => {
          delete emoteTimeoutsByKeyRef.current[emoteSeatKey];
          setRooms((prev) =>
            prev.map((room) =>
              room.id === roomId
                ? {
                    ...room,
                    seats: room.seats.map((seat) =>
                      seat.activeEmote?.triggeredAt === triggeredAt
                        ? { ...seat, activeEmote: undefined }
                        : seat
                    ),
                  }
                : room
            )
          );
        }, 3200);
        return;
      }

      if (type === 'room:kicked') {
        const kickedRoomId = String(msg.roomId || '');
        if (kickedRoomId === activeRoomIdRef.current) {
          stopMicrophoneRef.current();
          userSeatIndexRef.current = null;
          setUserSeatIndex(null);
          setActiveRoomId(null);
          if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.delete('room');
            window.history.replaceState(null, '', url.pathname + url.search);
          }
          const kickKindLabel = msg.kind === 'permanent' ? 'permanently removed' : 'removed for 15 minutes';
          const kickText =
            typeof msg.message === 'string' && msg.message.trim()
              ? msg.message.trim()
              : `You were ${kickKindLabel} from this voice room.`;
          showToastRef.current(kickText);
        }
      }
    });

    return () => {
      unsubscribe();
      ogRealtime.disconnect();
    };
  }, [isAuthenticated, userProfile.uid]);

  // Periodically prune expired 3-day frames from client view state
  useEffect(() => {
    const pruneExpired = () => {
      const now = Date.now();
      const expiredIds = Object.entries(ownedItemExpiries)
        .filter(([, exp]) => exp <= now)
        .map(([id]) => id);
      if (expiredIds.length === 0) return;

      setOwnedItemIds((prev) => prev.filter((id) => !expiredIds.includes(id)));
      setOwnedItemExpiries((prev) => {
        const next = { ...prev };
        for (const id of expiredIds) delete next[id];
        return next;
      });
      setEquippedItems((prev) => {
        const next = { ...prev };
        for (const cat of Object.keys(next) as ShopCategory[]) {
          if (next[cat] && expiredIds.includes(next[cat]!)) {
            delete next[cat];
          }
        }
        return next;
      });
    };
    const timer = window.setInterval(pruneExpired, 60_000);
    return () => clearInterval(timer);
  }, [ownedItemExpiries]);



  useEffect(() => {
    return () => {
      stopMicrophone();
      if (giftTimeoutRef.current) clearTimeout(giftTimeoutRef.current);
      if (vipEntryTimeoutRef.current) clearTimeout(vipEntryTimeoutRef.current);
      Object.values(emoteTimeoutsByKeyRef.current).forEach((t) => clearTimeout(t));
      emoteTimeoutsByKeyRef.current = {};
      Object.values(typingTimersByPeerRef.current).forEach((t) => clearTimeout(t));
      typingTimersByPeerRef.current = {};
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
      if (roomsRefreshTimerRef.current) clearTimeout(roomsRefreshTimerRef.current);
      if (exitingRoomTimerRef.current) clearTimeout(exitingRoomTimerRef.current);
    };
  }, [stopMicrophone]);

  // Voice Room 60s Active Minute PTS Heartbeat + Firestore sync
  useEffect(() => {
    if (!isAuthenticated || !activeRoomId) return;
    const roomId = activeRoomId;
    const timer = window.setInterval(() => {
      if (isRateLimitActive()) return;
      const currentSelfUid = userProfileRef.current.publicId || userProfileRef.current.uid;
      void apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/pts/heartbeat`, {
        method: 'POST',
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((res: { ok?: boolean; ptsAwarded?: number; userTotalPts?: number; roomTotalPts?: number } | null) => {
          if (!res?.ok) return;
          if (typeof res.userTotalPts === 'number') {
            setRooms((prev) =>
              prev.map((rm) =>
                rm.id === roomId
                  ? {
                      ...rm,
                      roomSettings: {
                        ...(rm.roomSettings || {}),
                        roomTotalPts: res.roomTotalPts ?? rm.roomSettings?.roomTotalPts ?? 0,
                        userPtsByUid: {
                          ...(rm.roomSettings?.userPtsByUid ?? {}),
                          [currentSelfUid]: res.userTotalPts!,
                        },
                      },
                    }
                  : rm
              )
            );
            void syncVoiceRoomPointsToFirestore({
              roomId,
              userUid: currentSelfUid,
              points: res.userTotalPts,
              roomTotalPts: res.roomTotalPts,
            });
          }
        })
        .catch(() => {});
    }, 60_000);
    return () => clearInterval(timer);
  }, [isAuthenticated, activeRoomId]);

  // Real-time audio levels from Web Audio AnalyserNode (skips React re-renders when levels haven't changed)
  useEffect(() => {
    if (activeSection !== 'rooms' || !activeRoomId) return;

    const intervalId = window.setInterval(() => {
      const liveSeatIndex = userSeatIndexRef.current;
      const liveMuted = isMicMutedRef.current;
      const liveProfile = userProfileRef.current;
      const liveVip = effectiveVipLevelRef.current;
      const liveCharm = charmRef.current;

      const rawMicLevel = liveSeatIndex !== null && !liveMuted ? ogRealtime.getLocalMicLevel() : 0;
      const userMicLevel = Math.round(rawMicLevel * 20) / 20;
      const isUserSpeaking = liveSeatIndex !== null && !liveMuted && userMicLevel > 0.08;
      if (isUserSpeaking !== prevSpeakingEmitRef.current) {
        prevSpeakingEmitRef.current = isUserSpeaking;
        ogRealtime.send({ type: 'room:speaking', isSpeaking: isUserSpeaking });
      }
      const micLiveNow = liveSeatIndex !== null && !liveMuted && ogRealtime.isLocalMicLive();
      setIsLiveMicActive((prev) => (prev === micLiveNow ? prev : micLiveNow));
      const remoteLevels = ogRealtime.getRemoteAudioLevels();

      setRooms((prevRooms) => {
        const targetRoom = prevRooms.find((r) => r.id === activeRoomId);
        if (!targetRoom) return prevRooms;

        let anySeatChanged = false;
        const nextSeats = targetRoom.seats.map((seat) => {
          if (!seat.occupant) return seat;
          if (seat.isUser) {
            const nextLevel = liveMuted ? 0 : userMicLevel;
            const occupantChanged =
              seat.occupant.uid !== liveProfile.uid ||
              seat.occupant.name !== liveProfile.name ||
              seat.occupant.photoUrl !== liveProfile.photoUrl ||
              seat.occupant.publicId !== liveProfile.publicId;
            const changed =
              seat.isMuted !== liveMuted ||
              seat.isSpeaking !== isUserSpeaking ||
              Math.abs((seat.audioLevel ?? 0) - nextLevel) >= 0.04 ||
              seat.vipLevel !== liveVip ||
              seat.charmValue !== liveCharm ||
              occupantChanged;
            if (!changed) return seat;
            anySeatChanged = true;
            return {
              ...seat,
              occupant: liveProfile,
              isMuted: liveMuted,
              isSpeaking: isUserSpeaking,
              audioLevel: nextLevel,
              vipLevel: liveVip,
              charmValue: liveCharm,
            };
          }
          if (seat.isMuted) {
            if (!seat.isSpeaking && (seat.audioLevel ?? 0) === 0) return seat;
            anySeatChanged = true;
            return { ...seat, isSpeaking: false, audioLevel: 0 };
          }
          const peerKey = seat.occupant.publicId || seat.occupant.uid;
          const rawRemote = remoteLevels[peerKey] ?? remoteLevels[seat.occupant.uid] ?? 0;
          const liveRemoteLevel = Math.round(rawRemote * 20) / 20;
          const speakingNow = liveRemoteLevel > 0.08;
          const nextRemoteLevel = speakingNow ? liveRemoteLevel : 0;
          if (
            seat.isSpeaking === speakingNow &&
            Math.abs((seat.audioLevel ?? 0) - nextRemoteLevel) < 0.04
          ) {
            return seat;
          }
          anySeatChanged = true;
          return {
            ...seat,
            isSpeaking: speakingNow,
            audioLevel: nextRemoteLevel,
          };
        });

        if (!anySeatChanged) return prevRooms;
        return prevRooms.map((room) =>
          room.id === activeRoomId ? { ...room, seats: nextSeats } : room
        );
      });
    }, 150);

    return () => clearInterval(intervalId);
  }, [activeSection, activeRoomId]);

  // Display-only PK countdown ticker synchronized to server endsAtMs (server handles authoritative finish & result)
  const hasRunningPk = rooms.some((r) => Boolean(r.pkState?.active && r.pkState?.running));
  useEffect(() => {
    if (!hasRunningPk) return;
    const pkTimer = window.setInterval(() => {
      setRooms((prev) => {
        if (!prev.some((r) => r.pkState?.active && r.pkState?.running)) {
          return prev;
        }
        const nowMs = Date.now();
        return prev.map((room) => {
          const pk = room.pkState;
          if (!pk || !pk.active || !pk.running) return room;
          const computedLeft =
            typeof pk.endsAtMs === 'number' && pk.endsAtMs > 0
              ? Math.max(0, Math.ceil((pk.endsAtMs - nowMs) / 1000))
              : Math.max(0, pk.secondsLeft - 1);
          if (computedLeft === pk.secondsLeft) return room;
          return {
            ...room,
            pkState: { ...pk, secondsLeft: computedLeft },
          };
        });
      });
    }, 1000);
    return () => clearInterval(pkTimer);
  }, [hasRunningPk]);

  const handleVerifyFirebaseUser = useCallback(
    (fbUser: User, preferredProvider?: AuthProvider) =>
      verifyFirebaseUserPayload(fbUser, { forceRefresh: true, preferredProvider }),
    [verifyFirebaseUserPayload]
  );

  const handleLogin = (payload: VerifiedLoginPayload) => {
    if (!payload.token || !payload.uid) {
      return;
    }
    applyVerifiedPayloadToApp(payload);
    soundFx.playVictory();
  };

  const handleLogout = async () => {
    isLoggingOutRef.current = true;
    isAuthenticatedRef.current = false;
    authenticatedUidRef.current = null;
    authenticatedFirebaseUidRef.current = null;
    lastFirebaseIdTokenRef.current = null;
    try {
      stopMicrophone();
      try {
        await syncOwnFirestorePresenceAndProfile({
          publicId: userProfile.publicId || userProfile.uid,
          name: userProfile.name,
          handle: userProfile.handle,
          photoUrl: userProfile.photoUrl ?? null,
          equippedFrameId: equippedItems.frame ?? null,
          vipLevel: vipStatus === 'Active' ? subscribedVipLevel : 0,
          online: false,
          email: userProfile.email ?? null,
        });
      } catch {
        // Best-effort offline sync
      }
      resetFirestoreSyncCaches();
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'include',
          headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
        });
      } catch {
        // Ignore network errors during logout cleanup
      }
      try {
        await signOutAllFirebaseInstances();
      } catch {
        // Ignore Firebase signOut error
      }
      ogRealtime.disconnect();
      pendingRoomLinkRef.current = null;
      pendingRoomJoinIdRef.current = null;
      exitingRoomIdRef.current = null;
      setClosedRoomNotice(null);
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.searchParams.delete('room');
        window.history.replaceState(null, '', url.pathname + url.search);
      }
      setActiveRoomId(null);
      setUserSeatIndex(null);
      authTokenRef.current = null;
      setApiAuthToken(null);
      clearApiResponseCache();
      lastHydratedAtRef.current = 0;
      setAuthToken(null);
      setVerifiedEmail(null);
      setAuthError(null);
      setAccountBanLock(null);
      setFirstTopupEligible(false);
      setVipBonusClaimedKeys([]);
      setUserRole('normal_user');
      setIsAdminRoute(false);
      setCoins(0);
      setCharm(0);
      setVipGrowth(0);
      setSubscribedVipLevel(0);
      setVipStatus('Not Active');
      setVipLabel(null);
      setGiftsReceivedCount(0);
      setOrders([]);
      setWalletTransactions([]);
      setOwnedItemIds([]);
      setOwnedItemExpiries({});
      setRingCpRemainingById({});
      setEquippedItems({});
      setFriends([]);
      setOutgoingPendingFriendUids([]);
      setPendingFriendRequests([]);
      setChatThreads([]);
      setMoments([]);
      setSharedMoments([]);
      setBlockedUsers([]);
      setUserProfileAnimations([]);
      setTokenQtyById({});
      setNicknamesByUid({});
      setUserMusicTracks([]);
      setShowMusicLibraryModal(false);
      setServerBannerQueue([]);
      setOgPacketBag([]);
      setGiftAnimationQueue([]);
      setIncomingGameInvite(null);
      setPendingGameInvite(null);
      setProfileCompleted(true);
      setIsAuthenticated(false);
      setActiveSection('home');
    } finally {
      isLoggingOutRef.current = false;
    }
  };

  const handleJoinSeat = async (seatIndex: number) => {
    if (!activeRoomId) return;
    const targetRoom = rooms.find((r) => r.id === activeRoomId);
    if (!targetRoom) return;
    if (targetRoom.status === 'closed') {
      showToast('Room is closed until the Owner or Room Admin enters.');
      return;
    }
    const liveSelf = userProfileRef.current;
    const isRoomOwner = targetRoom.ownerUid === liveSelf.uid || targetRoom.ownerUid === liveSelf.publicId;
    if (seatIndex === 0 && !isRoomOwner) return;
    if (isRoomOwner && seatIndex !== 0) return;
    const targetSeat = targetRoom.seats.find((s) => s.seatIndex === seatIndex);
    if (!targetSeat || targetSeat.isLocked || targetSeat.occupant) return;

    // 1. Instant single-click seat occupancy (independent of Mic ON/OFF state)
    soundFx.playMove();
    void ogRealtime.unlockAudioPlayback();
    const preservedMuted = isMicMutedRef.current;
    pendingSeatOpRef.current = { roomId: activeRoomId, seatIndex, atMs: Date.now() };
    userSeatIndexRef.current = seatIndex;
    setUserSeatIndex(seatIndex);

    setRooms((prev) =>
      prev.map((room) => {
        if (room.id !== activeRoomId) return room;
        return {
          ...room,
          seats: room.seats.map((seat) => {
            if (seat.isUser) {
              return {
                ...seat,
                occupant: null,
                role: 'empty',
                isUser: false,
                isSpeaking: false,
                audioLevel: 0,
              };
            }
            if (seat.seatIndex === seatIndex && !seat.occupant && !seat.isLocked) {
              return {
                ...seat,
                occupant: liveSelf,
                role: seat.seatIndex === 0 ? 'owner' : 'speaker',
                isUser: true,
                isMuted: preservedMuted,
                isSpeaking: false,
                audioLevel: 0,
                vipLevel: effectiveVipLevel,
                charmValue: charmRef.current,
              };
            }
            return seat;
          }),
        };
      })
    );

    // 2. Notify server authoritatively (preserving user's mic mute preference)
    ogRealtime.send({ type: 'room:seat-take', roomId: activeRoomId, seatIndex, isMuted: preservedMuted });
    void syncVoiceRoomSeatToFirestore({
      roomId: activeRoomId,
      seatIndex,
      occupant: {
        publicId: liveSelf.publicId,
        name: liveSelf.name,
        photoUrl: liveSelf.photoUrl,
        vipLevel: effectiveVipLevel,
        isMuted: preservedMuted,
      },
    });

    // 3. Establish live bidirectional audio & mic publishing immediately without unseating
    const seatPeerUids = targetRoom.seats
      .map((s) => s.occupant?.publicId || s.occupant?.uid)
      .filter((id): id is string => Boolean(id && id !== liveSelf.uid && id !== liveSelf.publicId));
    const allPeerUids = Array.from(new Set([...roomParticipantUidsRef.current, ...seatPeerUids]));

    const stream = await ogRealtime.syncRoomPeers(activeRoomId, allPeerUids, {
      seated: true,
      muted: preservedMuted,
    });
    const micLive = Boolean(stream || ogRealtime.isLocalMicLive());
    setIsLiveMicActive(userSeatIndexRef.current !== null && !isMicMutedRef.current && micLive);
    if (!isMicMutedRef.current && !micLive && userSeatIndexRef.current !== null) {
      const micErr = ogRealtime.getAudioAlertState().lastMicError;
      if (micErr) {
        showToast(micErr);
      }
    }
  };

  const handleLeaveSeat = useCallback(
    (allowOwnerVacate = false) => {
      if (!allowOwnerVacate && activeRoomId) {
        const current = rooms.find((r) => r.id === activeRoomId);
        if (current?.ownerUid === userProfile.uid || current?.ownerUid === userProfile.publicId) return;
      }
      const prevSeatIndex = userSeatIndexRef.current;
      if (allowOwnerVacate) {
        pendingSeatOpRef.current = null;
        pendingMuteOpRef.current = null;
        // Leaving or switching rooms: full audio teardown
        stopMicrophone();
      } else {
        if (activeRoomId) {
          pendingSeatOpRef.current = { roomId: activeRoomId, seatIndex: null, atMs: Date.now() };
          if (prevSeatIndex !== null) {
            void syncVoiceRoomSeatToFirestore({
              roomId: activeRoomId,
              seatIndex: prevSeatIndex,
              occupant: null,
            });
          }
        }
        // Stepping down into audience: release mic ONLY so user keeps hearing active speakers
        ogRealtime.send({ type: 'room:seat-leave' });
        releaseLocalMicKeepListening();
      }
      userSeatIndexRef.current = null;
      setUserSeatIndex(null);
      if (!activeRoomId) return;
      setRooms((prev) =>
        prev.map((room) => {
          if (room.id !== activeRoomId) return room;
          return {
            ...room,
            seats: room.seats.map((seat) =>
              seat.isUser
                ? {
                    ...seat,
                    occupant: null,
                    role: 'empty',
                    isUser: false,
                    isSpeaking: false,
                    audioLevel: 0,
                  }
                : seat
            ),
          };
        })
      );
    },
    [activeRoomId, releaseLocalMicKeepListening, rooms, stopMicrophone, userProfile.publicId, userProfile.uid]
  );

  const setRoomUrlParam = useCallback((roomId: string | null) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (roomId) {
      url.searchParams.set('room', roomId);
    } else {
      url.searchParams.delete('room');
    }
    window.history.replaceState(null, '', url.pathname + url.search);
  }, []);

  const enterRoomDirect = useCallback(
    (roomId: string) => {
      if (activeRoomId && activeRoomId !== roomId) {
        roomSessionIdByRoomRef.current.delete(activeRoomId);
        handleLeaveSeat(true);
        ogRealtime.send({ type: 'room:leave' });
        void apiFetch(`/api/rooms/${encodeURIComponent(activeRoomId)}/leave`, { method: 'POST' }).catch(() => {});
      }
      const nextRoomSessionId = `rs-${roomId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      roomSessionIdByRoomRef.current.set(roomId, nextRoomSessionId);
      exitingRoomIdRef.current = null;
      pendingSeatOpRef.current = null;
      pendingMuteOpRef.current = null;
      pendingRoomJoinIdRef.current = roomId;
      setClosedRoomNotice(null);
      setIsRoomMinimized(false);
      setActiveRoomId(roomId);
      setRoomUrlParam(roomId);
      void ogRealtime.unlockAudioPlayback();
      void ogRealtime.fetchVoiceRoomToken(roomId, authToken).catch(() => {});
      ogRealtime.send({
        type: 'room:join',
        roomId,
        roomSessionId: nextRoomSessionId,
        isMuted: isMicMutedRef.current,
      });
      const targetRoom = rooms.find((r) => r.id === roomId);
      const isOwnerEntering =
        targetRoom?.ownerUid === userProfile.uid ||
        (Boolean(userProfile.publicId) && targetRoom?.ownerUid === userProfile.publicId);
      const isPrivilegedReopen = Boolean(
        targetRoom &&
          (isOwnerEntering ||
            targetRoom.adminUids.includes(userProfile.uid) ||
            (targetRoom.isOfficial && ADMIN_ROLES.has(userRole)))
      );
      setRooms((prev) =>
        prev.map((room) =>
          room.id === roomId
            ? {
                ...room,
                messages: [],
                ...(isOwnerEntering ? { ownerPresent: true } : {}),
                ...(room.status === 'closed' && isPrivilegedReopen
                  ? { status: 'active' as const, closedReason: null }
                  : {}),
              }
            : room
        )
      );

      if (isOwnerEntering && targetRoom) {
        setRooms((prev) =>
          prev.map((room) => {
            if (room.id !== roomId) return room;
            return {
              ...room,
              seats: room.seats.map((seat) => {
                if (seat.seatIndex === 0) {
                  return {
                    ...seat,
                    occupant: userProfile,
                    role: 'owner',
                    isUser: true,
                    isLocked: false,
                    isMuted: isMicMuted,
                    isSpeaking: !isMicMuted,
                    audioLevel: isMicMuted ? 0 : 0.45,
                    vipLevel: effectiveVipLevel,
                    charmValue: charm,
                  };
                }
                if (seat.isUser || seat.occupant?.uid === userProfile.uid) {
                  return {
                    ...seat,
                    occupant: null,
                    role: 'empty',
                    isUser: false,
                    isSpeaking: false,
                    audioLevel: 0,
                  };
                }
                return seat;
              }),
            };
          })
        );
        userSeatIndexRef.current = 0;
        setUserSeatIndex(0);
      } else {
        const existingSeat = targetRoom?.seats.find(
          (s) => s.isUser || s.occupant?.uid === userProfile.uid
        );
        const nextSeat = existingSeat ? existingSeat.seatIndex : null;
        userSeatIndexRef.current = nextSeat;
        setUserSeatIndex(nextSeat);
      }

      if (speakerEnabled) {
        soundFx.playMove();
      }

      if (vipEntryTimeoutRef.current) clearTimeout(vipEntryTimeoutRef.current);
      if (effectiveVipLevel >= 1) {
        const isFullCinematic = effectiveVipLevel >= 15 && effectiveVipLevel < 18;
        setVipEntryBanner({
          name: userProfile.name,
          vipLevel: effectiveVipLevel,
          effectId: equippedItems.entry || 'entry-golden-flame',
          fullScreenCinematic: isFullCinematic,
        });
        vipEntryTimeoutRef.current = window.setTimeout(() => {
          setVipEntryBanner(null);
        }, isFullCinematic ? 4800 : 3200);
      } else {
        setVipEntryBanner(null);
      }
    },
    [
      activeRoomId,
      apiFetch,
      charm,
      effectiveVipLevel,
      equippedItems.entry,
      handleLeaveSeat,
      isMicMuted,
      rooms,
      setRoomUrlParam,
      speakerEnabled,
      userProfile,
      userRole,
    ]
  );

  const openRoomByIdOrLink = useCallback(
    async (roomIdOrCode: string): Promise<boolean> => {
      const cleanId = roomIdOrCode.trim();
      if (!cleanId) return false;
      try {
        const resp = await apiFetch(`/api/rooms/${encodeURIComponent(cleanId)}`);
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          closed?: boolean;
          roomId?: string;
          roomTitle?: string;
          reason?: string;
          error?: string;
          room?: BackendRoomSummary;
        };

        if (!resp.ok || !data.ok || !data.room) {
          setRoomUrlParam(null);
          showToast(data.error || 'Voice room could not be found.');
          setActiveSection('rooms');
          return false;
        }

        const mapped = mapBackendRoomToVoiceRoom(
          data.room,
          userProfile.uid,
          rooms.find((r) => r.id === data.room!.id)
        );
        setRooms((prev) => {
          const exists = prev.some((r) => r.id === mapped.id);
          return exists ? prev.map((r) => (r.id === mapped.id ? mapped : r)) : [mapped, ...prev];
        });

        const isOwnerOrAdmin =
          mapped.ownerUid === userProfile.uid ||
          mapped.ownerUid === userProfile.publicId ||
          mapped.adminUids.includes(userProfile.uid) ||
          Boolean(mapped.isOfficial && ADMIN_ROLES.has(userRole));
        if (
          mapped.isRoomLocked &&
          (mapped.hasPasscode || mapped.roomPasscode) &&
          !isOwnerOrAdmin &&
          !unlockedRoomIds.includes(mapped.id)
        ) {
          setClosedRoomNotice(null);
          setPendingLockedRoomId(mapped.id);
          setPinEntry('');
          setPinError('');
          return false;
        }

        enterRoomDirect(mapped.id);
        setActiveSection('rooms');
        return true;
      } catch {
        showToast('Unable to verify voice room status right now.');
        return false;
      }
    },
    [apiFetch, enterRoomDirect, rooms, setRoomUrlParam, showToast, unlockedRoomIds, userProfile.publicId, userProfile.uid, userRole]
  );

  useEffect(() => {
    if (!isAuthenticated || !pendingRoomLinkRef.current) return;
    const requested = pendingRoomLinkRef.current;
    pendingRoomLinkRef.current = null;
    void openRoomByIdOrLink(requested);
  }, [isAuthenticated, openRoomByIdOrLink]);

  const handleSelectRoom = (roomId: string): boolean => {
    const targetRoom = rooms.find((r) => r.id === roomId);
    if (!targetRoom) {
      void openRoomByIdOrLink(roomId);
      return false;
    }
    const isOwnerOrAdmin =
      targetRoom.ownerUid === userProfile.uid ||
      targetRoom.ownerUid === userProfile.publicId ||
      Boolean(targetRoom.coOwnerUids?.includes(userProfile.uid)) ||
      Boolean(targetRoom.coOwnerUids?.includes(userProfile.publicId || '')) ||
      Boolean(targetRoom.adminUids.includes(userProfile.uid)) ||
      Boolean(targetRoom.adminUids.includes(userProfile.publicId || '')) ||
      (targetRoom.isOfficial && ADMIN_ROLES.has(userRole));
    if (targetRoom.status === 'closed' && !isOwnerOrAdmin) {
      // Allow entering stage solely to display the Room Closed state; normal users cannot reopen/activate it.
      enterRoomDirect(roomId);
      return true;
    }
    if (
      targetRoom.isRoomLocked &&
      (targetRoom.hasPasscode || targetRoom.roomPasscode) &&
      !isOwnerOrAdmin &&
      !unlockedRoomIds.includes(roomId)
    ) {
      setPendingLockedRoomId(roomId);
      setPinEntry('');
      setPinError('');
      return false;
    }
    enterRoomDirect(roomId);
    return true;
  };

  const handleUnlockRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingLockedRoomId) return;
    const id = pendingLockedRoomId;
    const targetRoom = rooms.find((r) => r.id === id);
    if (!targetRoom) {
      setPendingLockedRoomId(null);
      return;
    }
    if (targetRoom.roomPasscode && pinEntry === targetRoom.roomPasscode) {
      setUnlockedRoomIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      setPendingLockedRoomId(null);
      setPinEntry('');
      setPinError('');
      enterRoomDirect(id);
      setActiveSection('rooms');
      return;
    }
    try {
      const resp = await apiFetch(`/api/rooms/${encodeURIComponent(id)}/verify-passcode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: pinEntry }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        setPinError(data.error || 'Incorrect 4-digit passcode. Please try again.');
        return;
      }
      setUnlockedRoomIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      setPendingLockedRoomId(null);
      setPinEntry('');
      setPinError('');
      enterRoomDirect(id);
      setActiveSection('rooms');
    } catch {
      setPinError('Unable to verify room passcode.');
    }
  };

  const handleExitRoom = () => {
    const exitingId = activeRoomId;
    if (exitingId) {
      roomSessionIdByRoomRef.current.delete(exitingId);
      setRecentExitedAtByRoomId((prev) => ({ ...prev, [exitingId]: new Date().toISOString() }));
      exitingRoomIdRef.current = exitingId;
      if (exitingRoomTimerRef.current) {
        window.clearTimeout(exitingRoomTimerRef.current);
      }
      exitingRoomTimerRef.current = window.setTimeout(() => {
        exitingRoomTimerRef.current = null;
        if (exitingRoomIdRef.current === exitingId) {
          exitingRoomIdRef.current = null;
        }
      }, 4000);
    }
    handleLeaveSeat(true);
    ogRealtime.send({ type: 'room:leave' });
    setRooms((prev) =>
      prev.map((room) => (room.id === exitingId ? { ...room, messages: [] } : room))
    );
    if (exitingId) {
      void apiFetch(`/api/rooms/${encodeURIComponent(exitingId)}/leave`, { method: 'POST' })
        .then(() =>
          apiFetch('/api/rooms')
            .then((r) => (r.ok ? r.json() : null))
            .then((d: { ok?: boolean; rooms?: BackendRoomSummary[] } | null) => {
              if (!d?.ok || !Array.isArray(d.rooms)) return;
              const currentUid = authenticatedUidRef.current || '';
              setRooms((prev) =>
                d.rooms!.map((br) => {
                  const mapped = mapBackendRoomToVoiceRoom(
                    br,
                    currentUid,
                    prev.find((p) => p.id === br.id)
                  );
                  return br.id === exitingId ? { ...mapped, messages: [] } : mapped;
                })
              );
            })
        )
        .catch(() => {});
    }
    pendingRoomJoinIdRef.current = null;
    setRoomUrlParam(null);
    setClosedRoomNotice(null);
    setIsRoomMinimized(false);
    setActiveRoomId(null);
    setVipEntryBanner(null);
    soundFx.playMove();
  };

  const handleDismissClosedRoomNotice = () => {
    setClosedRoomNotice(null);
    setRoomUrlParam(null);
    void hydrateBackendState();
  };

  const handleReopenRoom = async (roomId: string) => {
    try {
      const resp = await apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/reopen`, {
        method: 'POST',
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        showToast(data.error || 'Could not reopen voice room.');
        return;
      }
      setClosedRoomNotice(null);
      await hydrateBackendState();
      enterRoomDirect(roomId);
      setActiveSection('rooms');
      soundFx.playVictory();
    } catch {
      showToast('Network error reopening voice room.');
    }
  };

  const handleJoinRoomMembership = async (roomId: string): Promise<boolean> => {
    try {
      const resp = await apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/membership/join`, {
        method: 'POST',
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        memberUids?: string[];
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        showToast(data.error || 'Could not join room membership.');
        return false;
      }
      const nextMembers = Array.isArray(data.memberUids) ? data.memberUids : undefined;
      setRooms((prev) =>
        prev.map((room) => {
          if (room.id !== roomId) return room;
          const selfKey = userProfile.publicId || userProfile.uid;
          return {
            ...room,
            memberUids:
              nextMembers ??
              Array.from(new Set([...room.memberUids, selfKey])),
          };
        })
      );
      soundFx.playVictory();
      return true;
    } catch {
      showToast('Network error joining room membership.');
      return false;
    }
  };

  const handleUnjoinRoomMembership = async (roomId: string): Promise<boolean> => {
    try {
      const resp = await apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/membership/unjoin`, {
        method: 'POST',
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        memberUids?: string[];
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        showToast(data.error || 'Could not unjoin room membership.');
        return false;
      }
      const nextMembers = Array.isArray(data.memberUids) ? data.memberUids : undefined;
      setRooms((prev) =>
        prev.map((room) => {
          if (room.id !== roomId) return room;
          const selfKeys = new Set([userProfile.uid, userProfile.publicId || ''].filter(Boolean));
          return {
            ...room,
            memberUids:
              nextMembers ?? room.memberUids.filter((id) => !selfKeys.has(id)),
          };
        })
      );
      soundFx.playMove();
      return true;
    } catch {
      showToast('Network error leaving room membership.');
      return false;
    }
  };

  const handleToggleRoomMember = (roomId: string) => {
    const room = rooms.find((r) => r.id === roomId);
    if (!room) return;
    const isAlreadyMember =
      room.memberUids.includes(userProfile.uid) ||
      (userProfile.publicId ? room.memberUids.includes(userProfile.publicId) : false);
    if (isAlreadyMember) {
      void handleUnjoinRoomMembership(roomId);
    } else {
      void handleJoinRoomMembership(roomId);
    }
  };

  const handleUpdateRoomSettings = (
    roomId: string,
    updates: {
      title?: string;
      category?: VoiceRoom['category'];
      dpUrl?: string;
      bgThemeId?: string;
      bgUrl?: string;
      animatedSeatId?: string | null;
      isRoomLocked?: boolean;
      roomPasscode?: string;
      roomSettings?: Partial<RoomSettingsConfig>;
    }
  ) => {
    if (updates.bgThemeId && !ADMIN_ROLES.has(userRole)) {
      const targetRoomObj = rooms.find((r) => r.id === roomId);
      const currentLv = targetRoomObj?.level ?? 1;
      if (!isRoomBackgroundUnlocked(updates.bgThemeId, currentLv)) {
        const reqLv = getRoomBackgroundRequiredLevel(updates.bgThemeId);
        showToast(`Background unlocks at Room Level ${reqLv} (Current Lv.${currentLv}).`);
        return;
      }
    }
    const foundTheme = updates.bgThemeId
      ? ROOM_BACKGROUND_THEMES.find((t) => t.id === updates.bgThemeId)
      : undefined;
    setRooms((prev) =>
      prev.map((room) => {
        if (room.id !== roomId) return room;
        const selfKeys = [userProfile.uid, userProfile.publicId || ''].filter(Boolean);
        const canEdit = room.isOfficial
          ? ADMIN_ROLES.has(userRole)
          : selfKeys.includes(room.ownerUid) ||
            (room.coOwnerUids ?? []).some((id) => selfKeys.includes(id)) ||
            room.adminUids.some((id) => selfKeys.includes(id)) ||
            ADMIN_ROLES.has(userRole);
        if (!canEdit) return room;
        const mergedSettings: RoomSettingsConfig | undefined = updates.roomSettings
          ? { ...(room.roomSettings || {}), ...updates.roomSettings }
          : room.roomSettings;
        return {
          ...room,
          title: updates.title ?? room.title,
          category: updates.category ?? room.category,
          tags: updates.category ? [updates.category] : room.tags,
          dpUrl: updates.dpUrl !== undefined ? updates.dpUrl : room.dpUrl,
          bgThemeId: updates.bgThemeId ?? room.bgThemeId,
          bgUrl: updates.bgUrl !== undefined ? updates.bgUrl || undefined : room.bgUrl,
          animatedSeatId:
            updates.animatedSeatId !== undefined
              ? updates.animatedSeatId || null
              : room.animatedSeatId,
          ambiance: foundTheme?.ambiance ?? room.ambiance,
          isRoomLocked:
            updates.isRoomLocked !== undefined ? updates.isRoomLocked : room.isRoomLocked,
          roomPasscode:
            updates.roomPasscode !== undefined ? updates.roomPasscode : room.roomPasscode,
          roomSettings: mergedSettings,
        };
      })
    );
    void apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    })
      .then(async (r) => {
        if (!r.ok) {
          const errPayload = (await r.json().catch(() => ({}))) as { error?: string };
          showToast(errPayload.error || 'Could not update room settings.');
          void hydrateBackendState();
          return;
        }
        const payload = (await r.json()) as { room?: BackendRoomSummary };
        if (payload?.room) {
          setRooms((prev) =>
            prev.map((rm) =>
              rm.id === roomId ? mapBackendRoomToVoiceRoom(payload.room!, userProfile.uid, rm) : rm
            )
          );
        }
      })
      .catch(() => {
        showToast('Network error updating room settings.');
        void hydrateBackendState();
      });
    soundFx.playMove();
  };

  const handleToggleCoOwner = (roomId: string, targetUid: string, targetName: string) => {
    const now = new Date();
    const timestamp = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const targetRoom = rooms.find((r) => r.id === roomId);
    const selfKeys = [userProfile.uid, userProfile.publicId || ''].filter(Boolean);
    const isOwnerOrAppAdmin = Boolean(
      targetRoom && (selfKeys.includes(targetRoom.ownerUid) || ADMIN_ROLES.has(userRole))
    );
    if (!targetRoom || !isOwnerOrAppAdmin || targetUid === targetRoom.ownerUid) {
      showToast('Only the Room Owner can assign or remove Co-Owners.');
      return;
    }

    void (async () => {
      try {
        const resp = await apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/co-owners/toggle`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetUid }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          coOwnerUids?: string[];
          adminUids?: string[];
          isCoOwner?: boolean;
          maxCoOwners?: number;
          error?: string;
        };
        if (!resp.ok || !data.ok) {
          showToast(data.error || 'Could not update Room Co-Owner.');
          return;
        }
        const nextCoOwners = Array.isArray(data.coOwnerUids) ? data.coOwnerUids : targetRoom.coOwnerUids ?? [];
        const nextAdmins = Array.isArray(data.adminUids) ? data.adminUids : targetRoom.adminUids;
        const granted = Boolean(data.isCoOwner);
        setRooms((prev) =>
          prev.map((room) => {
            if (room.id !== roomId) return room;
            return {
              ...room,
              coOwnerUids: nextCoOwners,
              adminUids: nextAdmins,
              maxCoOwners: data.maxCoOwners ?? room.maxCoOwners,
              seats: room.seats.map((seat) =>
                seat.occupant && (seat.occupant.uid === targetUid || seat.occupant.publicId === targetUid)
                  ? {
                      ...seat,
                      role: granted ? 'co_owner' : 'speaker',
                      roomRole: granted ? 'co_owner' : 'member',
                    }
                  : seat
              ),
              messages: [
                ...room.messages,
                {
                  id: `sys-co-${Date.now()}`,
                  senderName: 'System',
                  senderColor: '#A855F7',
                  text: granted
                    ? `${targetName} was appointed as Room Co-Owner.`
                    : `${targetName} was removed from Room Co-Owner.`,
                  timestamp,
                  kind: 'system',
                },
              ],
            };
          })
        );
        soundFx.playVictory();
      } catch {
        showToast('Network error updating Room Co-Owner.');
      }
    })();
  };

  const handleToggleAdmin = (roomId: string, targetUid: string, targetName: string) => {
    const now = new Date();
    const timestamp = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const targetRoom = rooms.find((r) => r.id === roomId);
    const selfKeys = [userProfile.uid, userProfile.publicId || ''].filter(Boolean);
    const canManageAdmins = Boolean(
      targetRoom &&
        (selfKeys.includes(targetRoom.ownerUid) ||
          (targetRoom.coOwnerUids ?? []).some((id) => selfKeys.includes(id)) ||
          ADMIN_ROLES.has(userRole))
    );
    if (!targetRoom || !canManageAdmins || targetUid === targetRoom.ownerUid) {
      return;
    }
    const isCurrentlyAdmin = targetRoom.adminUids.includes(targetUid);
    const maxAdmins = getAdminSlotCount(targetRoom.level);
    if (!isCurrentlyAdmin && targetRoom.adminUids.length >= maxAdmins) {
      showToast(`Maximum ${maxAdmins} Admin slots reached.`);
      return;
    }

    void (async () => {
      try {
        const resp = await apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/admins/toggle`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetUid }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          adminUids?: string[];
          isAdmin?: boolean;
          error?: string;
        };
        if (!resp.ok || !data.ok) {
          showToast(data.error || 'Could not update Room Admin.');
          return;
        }
        const nextAdminUids = Array.isArray(data.adminUids)
          ? data.adminUids
          : isCurrentlyAdmin
            ? targetRoom.adminUids.filter((id) => id !== targetUid)
            : [...targetRoom.adminUids, targetUid];
        const granted = Boolean(data.isAdmin);
        setRooms((prev) =>
          prev.map((room) => {
            if (room.id !== roomId) return room;
            return {
              ...room,
              adminUids: nextAdminUids,
              seats: room.seats.map((seat) =>
                seat.occupant && (seat.occupant.uid === targetUid || seat.occupant.publicId === targetUid)
                  ? {
                      ...seat,
                      role: granted ? 'admin' : 'speaker',
                      roomRole: granted ? 'admin' : 'member',
                    }
                  : seat
              ),
              messages: [
                ...room.messages,
                {
                  id: `sys-adm-${Date.now()}`,
                  senderName: 'System',
                  senderColor: '#38BDF8',
                  text: granted
                    ? `${targetName} was appointed as Room Admin.`
                    : `${targetName} was removed from Room Admin.`,
                  timestamp,
                  kind: 'system',
                },
              ],
            };
          })
        );
        soundFx.playVictory();
      } catch {
        showToast('Network error updating Room Admin.');
      }
    })();
  };

  const handleKickUser = async (
    roomId: string,
    targetUid: string,
    targetName: string,
    kind: '15m' | 'permanent' = '15m',
    reason?: string
  ) => {
    const targetRoom = rooms.find((r) => r.id === roomId);
    const selfKeys = [userProfile.uid, userProfile.publicId || ''].filter(Boolean);
    const canMod = Boolean(
      targetRoom &&
        (selfKeys.includes(targetRoom.ownerUid) ||
          (targetRoom.coOwnerUids ?? []).some((id) => selfKeys.includes(id)) ||
          targetRoom.adminUids.some((id) => selfKeys.includes(id)) ||
          ADMIN_ROLES.has(userRole))
    );
    if (!canMod || targetUid === targetRoom?.ownerUid) return;

    try {
      const resp = await apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/kick`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUid, kind, reason }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        showToast(data.error || 'Could not kick user from voice room.');
        return;
      }
    } catch {
      showToast('Network error while kicking user from voice room.');
      return;
    }

    const now = new Date();
    const timestamp = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const isSelfTarget = targetUid === userProfile.uid || targetUid === userProfile.publicId;
    if (isSelfTarget) {
      releaseLocalMicKeepListening();
      setUserSeatIndex(null);
    }
    setRooms((prev) =>
      prev.map((room) => {
        if (room.id !== roomId) return room;
        return {
          ...room,
          listenerCount: Math.max(1, room.listenerCount - 1),
          listeners: room.listeners.filter((l) => l.uid !== targetUid),
          seats: room.seats.map((seat) =>
            seat.occupant && (seat.occupant.uid === targetUid || seat.occupant.publicId === targetUid)
              ? {
                  ...seat,
                  occupant: null,
                  role: 'empty',
                  isUser: false,
                  isMuted: false,
                  isSpeaking: false,
                  audioLevel: 0,
                }
              : seat
          ),
          messages: [
            ...room.messages,
            {
              id: `sys-kick-${Date.now()}`,
              senderName: 'System',
              senderColor: '#FB7185',
              text: `${targetName} (${targetUid}) was ${
                kind === 'permanent' ? 'permanently removed' : 'removed for 15 minutes'
              } from this voice room.`,
              timestamp,
              kind: 'system',
            },
          ],
        };
      })
    );
    showToast(
      kind === 'permanent'
        ? `${targetName} permanently kicked from this room.`
        : `${targetName} kicked from this room for 15 minutes.`
    );
    soundFx.playMove();
  };

  const handleLiftUserToSeat = (roomId: string, listener: RoomListener) => {
    const room = rooms.find((r) => r.id === roomId);
    if (!room || room.status === 'closed') {
      showToast('Voice room is unavailable.');
      return;
    }
    const liveSelf = userProfileRef.current;
    const canMod =
      room.ownerUid === liveSelf.uid ||
      room.ownerUid === liveSelf.publicId ||
      room.adminUids.includes(liveSelf.uid) ||
      (room.roomSettings?.coOwnerUids ?? []).includes(liveSelf.uid) ||
      ADMIN_ROLES.has(userRole);
    if (!canMod) {
      showToast('Only the Room Owner, Co-Owner, or Room Admin can invite users onto a seat.');
      return;
    }

    const bottomStart = room.isOfficial ? 3 : 2;
    const openSeat =
      room.seats.find((s) => s.seatIndex >= bottomStart && !s.occupant && !s.isLocked) ??
      room.seats.find((s) => s.seatIndex > 0 && !s.occupant && !s.isLocked);
    if (!openSeat) {
      showToast('All guest microphone seats are currently occupied or locked.');
      return;
    }

    const isSelf = listener.uid === liveSelf.uid || listener.uid === liveSelf.publicId;
    if (isSelf) {
      void handleJoinSeat(openSeat.seatIndex);
      return;
    }

    ogRealtime.send({
      type: 'room:seat-invite',
      roomId,
      targetUid: listener.uid,
      seatIndex: openSeat.seatIndex,
    });
    soundFx.playMove();
  };

  const handleToggleMuteByUid = (roomId: string, targetUid: string) => {
    const targetRoom = rooms.find((r) => r.id === roomId);
    const matchingSeat = targetRoom?.seats.find(
      (s) => s.occupant && (s.occupant.uid === targetUid || s.occupant.publicId === targetUid)
    );
    const matchingListener = targetRoom?.listeners.find((l) => l.uid === targetUid);
    const currentMuted = Boolean(matchingSeat?.isMuted ?? matchingListener?.isMuted);
    const nextMuted = !currentMuted;
    const isSelfTarget =
      Boolean(matchingSeat?.isUser) ||
      targetUid === userProfile.uid ||
      targetUid === userProfile.publicId;

    if (isSelfTarget) {
      pendingMuteOpRef.current = { roomId, isMuted: nextMuted, atMs: Date.now() };
      isMicMutedRef.current = nextMuted;
      setIsMicMuted(nextMuted);
      ogRealtime.setMicMuted(nextMuted);
      if (userSeatIndexRef.current !== null) {
        const liveSelf = userProfileRef.current;
        void syncVoiceRoomSeatToFirestore({
          roomId,
          seatIndex: userSeatIndexRef.current,
          occupant: {
            publicId: liveSelf.publicId,
            name: liveSelf.name,
            photoUrl: liveSelf.photoUrl,
            vipLevel: effectiveVipLevelRef.current,
            isMuted: nextMuted,
          },
        });
      }
      if (!nextMuted && userSeatIndexRef.current !== null) {
        void ogRealtime.unlockAudioPlayback();
        const diag = ogRealtime.getDiagnostics();
        const isLiveKitConnected =
          diag.voiceTransportProvider === 'livekit' && diag.livekitState === 'connected';
        if (!isLiveKitConnected && !ogRealtime.isLocalMicLive()) {
          void ogRealtime
            .enableMicAndBroadcast(roomId, roomParticipantUidsRef.current)
            .then((stream) => {
              setIsLiveMicActive(
                Boolean(
                  userSeatIndexRef.current !== null &&
                    !isMicMutedRef.current &&
                    (stream || ogRealtime.isLocalMicLive())
                )
              );
            });
        } else {
          setIsLiveMicActive(ogRealtime.isLocalMicLive());
        }
      } else {
        setIsLiveMicActive(false);
      }
    } else {
      ogRealtime.send({
        type: 'room:force-mute',
        roomId,
        targetUid,
        isMuted: nextMuted,
      });
    }

    setRooms((prev) =>
      prev.map((room) => {
        if (room.id !== roomId) return room;
        return {
          ...room,
          seats: room.seats.map((seat) => {
            if (!seat.occupant || (seat.occupant.uid !== targetUid && seat.occupant.publicId !== targetUid)) {
              return seat;
            }
            return { ...seat, isMuted: nextMuted, isSpeaking: nextMuted ? false : seat.isSpeaking };
          }),
          listeners: room.listeners.map((lis) =>
            lis.uid === targetUid ? { ...lis, isMuted: nextMuted } : lis
          ),
        };
      })
    );
    soundFx.playMove();
  };

  const handleToggleLockSeat = (seatIndex: number) => {
    if (!activeRoomId || seatIndex === 0) return;
    const currentRoom = rooms.find((r) => r.id === activeRoomId);
    const currentSeat = currentRoom?.seats.find((s) => s.seatIndex === seatIndex);
    const nextLocked = currentSeat?.occupant ? true : !Boolean(currentSeat?.isLocked);

    ogRealtime.send({
      type: 'room:seat-lock',
      roomId: activeRoomId,
      seatIndex,
      locked: nextLocked,
    });

    setRooms((prev) =>
      prev.map((room) => {
        if (room.id !== activeRoomId) return room;
        const prevLocked = Array.isArray(room.lockedSeats) ? room.lockedSeats : [];
        const updatedLockedList = nextLocked
          ? Array.from(new Set([...prevLocked, seatIndex]))
          : prevLocked.filter((n) => n !== seatIndex);
        return {
          ...room,
          lockedSeats: updatedLockedList,
          seats: room.seats.map((seat) => {
            if (seat.seatIndex !== seatIndex) return seat;
            if (seat.occupant && nextLocked) {
              if (seat.isUser) {
                userSeatIndexRef.current = null;
                setUserSeatIndex(null);
              }
              return {
                ...seat,
                occupant: null,
                role: 'empty',
                isUser: false,
                isMuted: false,
                isSpeaking: false,
                audioLevel: 0,
                isLocked: true,
              };
            }
            return { ...seat, isLocked: nextLocked };
          }),
        };
      })
    );
    soundFx.playMove();
  };

  const handleToggleMuteEmptySeat = (seatIndex: number) => {
    if (!activeRoomId || seatIndex <= 0) return;
    const currentRoom = rooms.find((r) => r.id === activeRoomId);
    const currentSeat = currentRoom?.seats.find((s) => s.seatIndex === seatIndex);
    const nextMuted = !Boolean(currentSeat?.isSeatMuted);

    ogRealtime.send({
      type: 'room:seat-mute',
      roomId: activeRoomId,
      seatIndex,
      muted: nextMuted,
    });

    setRooms((prev) =>
      prev.map((room) => {
        if (room.id !== activeRoomId) return room;
        const prevMuted = Array.isArray(room.mutedSeats) ? room.mutedSeats : [];
        const updatedMutedList = nextMuted
          ? Array.from(new Set([...prevMuted, seatIndex])).sort((a, b) => a - b)
          : prevMuted.filter((n) => n !== seatIndex);
        return {
          ...room,
          mutedSeats: updatedMutedList,
          roomSettings: {
            ...(room.roomSettings ?? {}),
            mutedSeats: updatedMutedList,
          },
          seats: room.seats.map((seat) => {
            if (seat.seatIndex !== seatIndex) return seat;
            return {
              ...seat,
              isSeatMuted: nextMuted,
              isMuted: nextMuted ? true : seat.isMuted,
              isSpeaking: nextMuted ? false : seat.isSpeaking,
            };
          }),
        };
      })
    );
    soundFx.playMove();
  };

  const handleToggleMuteSeat = (seatIndex: number) => {
    if (!activeRoomId) return;
    const targetRoom = rooms.find((r) => r.id === activeRoomId);
    const targetSeat = targetRoom?.seats.find((s) => s.seatIndex === seatIndex);
    if (!targetSeat?.occupant) return;
    const nextMuted = !targetSeat.isMuted;

    if (targetSeat.isUser) {
      pendingMuteOpRef.current = { roomId: activeRoomId, isMuted: nextMuted, atMs: Date.now() };
      isMicMutedRef.current = nextMuted;
      setIsMicMuted(nextMuted);
      ogRealtime.setMicMuted(nextMuted);
      const liveSelf = userProfileRef.current;
      void syncVoiceRoomSeatToFirestore({
        roomId: activeRoomId,
        seatIndex,
        occupant: {
          publicId: liveSelf.publicId,
          name: liveSelf.name,
          photoUrl: liveSelf.photoUrl,
          vipLevel: effectiveVipLevelRef.current,
          isMuted: nextMuted,
        },
      });
      if (!nextMuted) {
        void ogRealtime.unlockAudioPlayback();
        const diag = ogRealtime.getDiagnostics();
        const isLiveKitConnected =
          diag.voiceTransportProvider === 'livekit' && diag.livekitState === 'connected';
        if (!isLiveKitConnected && !ogRealtime.isLocalMicLive()) {
          void ogRealtime
            .enableMicAndBroadcast(activeRoomId, roomParticipantUidsRef.current)
            .then((stream) => {
              setIsLiveMicActive(
                Boolean(
                  userSeatIndexRef.current !== null &&
                    !isMicMutedRef.current &&
                    (stream || ogRealtime.isLocalMicLive())
                )
              );
            });
        } else {
          setIsLiveMicActive(ogRealtime.isLocalMicLive());
        }
      } else {
        setIsLiveMicActive(false);
      }
    } else {
      ogRealtime.send({
        type: 'room:force-mute',
        roomId: activeRoomId,
        targetUid: targetSeat.occupant.publicId || targetSeat.occupant.uid,
        isMuted: nextMuted,
      });
    }

    setRooms((prev) =>
      prev.map((room) => {
        if (room.id !== activeRoomId) return room;
        return {
          ...room,
          seats: room.seats.map((seat) =>
            seat.seatIndex === seatIndex
              ? { ...seat, isMuted: nextMuted, isSpeaking: nextMuted ? false : seat.isSpeaking }
              : seat
          ),
        };
      })
    );
    soundFx.playMove();
  };

  const handleSendMessage = (text: string, imageUrl?: string) => {
    if (!activeRoomId) return;
    const clean = text.trim();
    if (!clean && !imageUrl) return;
    ogRealtime.send({
      type: 'room:chat',
      text: clean || (imageUrl ? '📷 Photo' : ''),
      imageUrl,
    });
    soundFx.playMove();
  };

  const handleDeleteRoomMessage = async (roomId: string, messageId: string) => {
    try {
      const resp = await apiFetch(
        `/api/rooms/${encodeURIComponent(roomId)}/messages/${encodeURIComponent(messageId)}`,
        { method: 'DELETE' }
      );
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        showToast(data.error || 'Could not delete message.');
        return;
      }
      setRooms((prev) =>
        prev.map((rm) =>
          rm.id === roomId
            ? { ...rm, messages: rm.messages.filter((m) => m.id !== messageId) }
            : rm
        )
      );
    } catch {
      showToast('Network error deleting room message.');
    }
  };

  const handleSyncRoomMusic = (payload: {
    action: 'add' | 'order' | 'play' | 'pause' | 'seek' | 'next' | 'prev' | 'stop' | 'remove' | 'set_repeat';
    url?: string;
    title?: string;
    artist?: string;
    trackId?: string;
    durationSec?: number;
    currentTimeSec?: number;
    autoPlay?: boolean;
    repeatMode?: 'off' | 'one' | 'all';
  }) => {
    if (!activeRoomId) return;
    ogRealtime.send({ type: 'room:music-sync', roomId: activeRoomId, ...payload });
  };

  const handleClaimVipBonus = async (level: number) => {
    try {
      const resp = await apiFetch('/api/vip/claim-bonus', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ level }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        coinsAwarded?: number;
        coins?: number;
        claimKey?: string;
        claimedKeys?: string[];
      };
      if (!resp.ok || !data.ok) {
        showToast(data.error || 'Could not claim VIP bonus right now.');
        return;
      }
      if (typeof data.coins === 'number') {
        setCoins(data.coins);
      }
      if (Array.isArray(data.claimedKeys)) {
        setVipBonusClaimedKeys(data.claimedKeys);
      } else if (data.claimKey) {
        setVipBonusClaimedKeys((prev) =>
          prev.includes(data.claimKey!) ? prev : [...prev, data.claimKey!]
        );
      }
      soundFx.playVictory();
      showToast(`Claimed +${Number(data.coinsAwarded ?? 0).toLocaleString()} VIP ${level} Bonus Coins!`);
      void hydrateBackendState();
    } catch {
      showToast('Network error claiming VIP bonus.');
    }
  };

  // Voice Room Emotes appear ONLY on the seated avatar in the Voice Room (never on profiles or chat text)
  const handleSendEmote = (
    emoteNumber: number,
    label: string,
    symbol: string,
    motion: EmoteMotion,
    extra?: { emoteId?: string; imageUrl?: string; stickerId?: string }
  ) => {
    const triggeredAt = Date.now();
    const nextEmote = {
      emoteNumber,
      label,
      motion,
      imageUrl: extra?.imageUrl,
      triggeredAt,
    };

    if (activeRoomId) {
      ogRealtime.send({
        type: 'room:emote',
        emoteNumber,
        emoteId: extra?.emoteId,
        stickerId: extra?.stickerId,
        imageUrl: extra?.imageUrl,
        label,
        symbol,
        motion,
        triggeredAt,
      });

      setRooms((prev) =>
        prev.map((room) =>
          room.id === activeRoomId
            ? {
                ...room,
                seats: room.seats.map((seat) =>
                  seat.isUser || seat.occupant?.uid === userProfile.uid
                    ? { ...seat, activeEmote: nextEmote }
                    : seat
                ),
              }
            : room
        )
      );

      const selfEmoteKey = `${activeRoomId}:${userProfile.publicId || userProfile.uid}`;
      if (emoteTimeoutsByKeyRef.current[selfEmoteKey]) {
        window.clearTimeout(emoteTimeoutsByKeyRef.current[selfEmoteKey]);
      }
      emoteTimeoutsByKeyRef.current[selfEmoteKey] = window.setTimeout(() => {
        delete emoteTimeoutsByKeyRef.current[selfEmoteKey];
        setRooms((prev) =>
          prev.map((room) => ({
            ...room,
            seats: room.seats.map((seat) =>
              seat.activeEmote?.triggeredAt === triggeredAt
                ? { ...seat, activeEmote: undefined }
                : seat
            ),
          }))
        );
      }, 3200);
    }

    soundFx.playBeat(true);
  };

  const grantRoomExp = useCallback(
    (roomId: string, expGained: number, extraSystemText?: string) => {
      const now = new Date();
      const timestamp = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

      setRooms((prev) =>
        prev.map((room) => {
          if (room.id !== roomId) return room;

          let nextXp = room.xp + expGained;
          let nextLevel = room.level;
          let leveledUp = false;

          while (nextLevel < 30 && nextXp >= getRoomNextExp(nextLevel)) {
            nextXp -= getRoomNextExp(nextLevel);
            nextLevel += 1;
            leveledUp = true;
          }
          if (nextLevel >= 30) {
            nextXp = Math.min(getRoomNextExp(30), nextXp);
          }

          const updatedMessages = [...room.messages];
          if (extraSystemText) {
            updatedMessages.push({
              id: `exp-${Date.now()}`,
              senderName: 'System',
              senderColor: '#34D399',
              text: extraSystemText,
              timestamp,
              kind: 'system',
            });
          }
          if (leveledUp) {
            updatedMessages.push({
              id: `lvl-${Date.now()}-${nextLevel}`,
              senderName: 'System',
              senderColor: '#F59E0B',
              text: `Room reached Level ${nextLevel}/30! ${getAdminSlotCount(nextLevel)} Admin Slots unlocked.`,
              timestamp,
              kind: 'system',
            });
          }

          return {
            ...room,
            level: nextLevel,
            xp: nextXp,
            messages: updatedMessages,
          };
        })
      );
    },
    []
  );

  // Sending a gift executes atomically on the backend (PostgreSQL FOR UPDATE + Gift FX broadcast)
  const handleSendGift = (
    gift: VirtualGift,
    recipientName: string,
    quantity = 1,
    recipientUid?: string,
    customMessage?: string,
    opts?: { dmPeerUid?: string; usePackageItem?: boolean; packageItemId?: string }
  ) => {
    const qty = Math.max(1, quantity);
    const isPackageGift = Boolean(opts?.usePackageItem);
    const totalCost = isPackageGift ? 0 : gift.cost * qty;
    if (!isPackageGift && coins < totalCost) {
      showToast('Insufficient coins balance.');
      return;
    }

    const cleanMessage = customMessage
      ? customMessage.replace(/\s+/g, ' ').trim().split(' ').slice(0, 30).join(' ').slice(0, 260) || undefined
      : undefined;
    const resolvedRecipientUid = recipientUid || userProfile.uid;
    const isDmGift = Boolean(opts?.dmPeerUid);
    const targetRoomId = isDmGift ? undefined : (activeRoomId ?? rooms[0]?.id);
    const idempotencyKey = `gift-${userProfile.uid}-${gift.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    void (async () => {
      try {
        const resp = await apiFetch('/api/gifts/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            giftId: gift.id,
            recipientUid: resolvedRecipientUid,
            roomId: targetRoomId,
            dmPeerUid: opts?.dmPeerUid,
            customMessage: cleanMessage,
            quantity: qty,
            idempotencyKey,
            usePackageItem: isPackageGift,
            packageItemId: opts?.packageItemId,
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          txId?: string;
          deduplicated?: boolean;
          error?: string;
          charmEarned?: number;
          coinsCreditedToRecipient?: number;
          randomCoinsEarned?: number;
          roomExpEarned?: number;
          room?: { roomLevel?: number; roomXp?: number; bgThemeId?: string };
          inventory?: Array<{
            itemId: string;
            expiresAt?: string | null;
            cpConsumedCount?: number;
            cpUsesRemaining?: number;
            quantity?: number;
          }>;
          dmMessage?: {
            id?: number | string;
            senderUid?: string;
            recipientUid?: string;
            body?: string;
            imageUrl?: string | null;
            kind?: string;
            giftMeta?: ChatThread['messages'][number]['giftMeta'];
            createdAt?: string;
          } | null;
          user?: Parameters<typeof applyServerUserSnapshot>[0];
        };
        if (!resp.ok || !data.ok) {
          showToast(data.error || 'Gift send failed.');
          return;
        }
        if (data.deduplicated) return;
        if (data.user) {
          applyServerUserSnapshot(data.user);
        }
        if (Array.isArray(data.inventory)) {
          const nowMs = Date.now();
          const ids: string[] = [];
          const expiries: Record<string, number> = {};
          const cpMap: Record<string, number> = {};
          const qtyMap: Record<string, number> = {};
          for (const row of data.inventory) {
            if (!row?.itemId) continue;
            if (row.expiresAt) {
              const expMs = new Date(row.expiresAt).getTime();
              if (expMs <= nowMs) continue;
              expiries[row.itemId] = expMs;
            }
            if (!ids.includes(row.itemId)) ids.push(row.itemId);
            cpMap[row.itemId] =
              Number(row.cpConsumedCount ?? 0) > 0 ? 0 : Number(row.cpUsesRemaining ?? 1);
            qtyMap[row.itemId] = Math.max(1, Number(row.quantity ?? 1));
          }
          setOwnedItemIds(ids);
          setOwnedItemExpiries(expiries);
          setRingCpRemainingById(cpMap);
          setTokenQtyById(qtyMap);
        }
        void hydrateBackendState();

        const charmEarned = Number(data.charmEarned ?? gift.charmValue * qty);
        const randomCoinsEarned = Number(data.randomCoinsEarned ?? 0);
        const roomExpEarned = Number(data.roomExpEarned ?? Math.floor(totalCost / 10));
        const isBigGift = totalCost >= 500 || gift.rarity !== 'Standard' || Boolean(cleanMessage);
        const isSuperBigGift = gift.cost >= 150_000;
        const durationMs = Math.max(7000, Number(gift.animationDurationMs ?? 7000));

        setUserGiftsGivenCoins((prev) => prev + totalCost);
        setReceivedGiftIds((prev) => (prev.includes(gift.id) ? prev : [...prev, gift.id]));

        const now = new Date();
        const timestamp = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

        if (isDmGift && opts?.dmPeerUid && data.dmMessage) {
          const dm = data.dmMessage;
          const dmMsgId = String(dm.id ?? `dm-gift-${Date.now()}`);
          const peerKey = opts.dmPeerUid;
          setChatThreads((prev) =>
            prev.map((t) => {
              if (t.friendUid !== peerKey && t.friendPublicId !== peerKey) return t;
              if (t.messages.some((m) => m.id === dmMsgId)) return t;
              return {
                ...t,
                messages: [
                  ...t.messages,
                  {
                    id: dmMsgId,
                    senderId: dm.senderUid || userProfile.publicId || userProfile.uid,
                    senderName: userProfile.name,
                    text: String(dm.body || ''),
                    imageUrl: dm.imageUrl || undefined,
                    kind: 'gift',
                    status: 'delivered',
                    giftMeta: dm.giftMeta,
                    timestamp,
                    isSelf: true,
                    bubbleColor: equippedBubbleColor,
                  },
                ],
              };
            })
          );
        }

        if (targetRoomId) {
          setRooms((prev) =>
            prev.map((room) => {
              if (room.id !== targetRoomId) return room;
              let nextXp = data.room?.roomXp ?? room.xp + roomExpEarned;
              let nextLevel = data.room?.roomLevel ?? room.level;
              if (data.room?.roomLevel === undefined) {
                while (nextLevel < 30 && nextXp >= getRoomNextExp(nextLevel)) {
                  nextXp -= getRoomNextExp(nextLevel);
                  nextLevel += 1;
                }
              }
              return {
                ...room,
                level: nextLevel,
                xp: nextXp,
                bgThemeId: data.room?.bgThemeId ?? room.bgThemeId,
                coinsSpentByUid: {
                  ...(room.coinsSpentByUid ?? {}),
                  [userProfile.uid]: (room.coinsSpentByUid?.[userProfile.uid] ?? 0) + totalCost,
                },
                seats: room.seats.map((seat) => {
                  const matchesUid = recipientUid && seat.occupant?.uid === recipientUid;
                  const matchesName = seat.occupant?.name === recipientName;
                  return matchesUid || matchesName
                    ? {
                        ...seat,
                        giftScore: seat.giftScore + totalCost,
                        charmValue: (seat.charmValue ?? 0) + charmEarned,
                      }
                    : seat;
                }),
                messages: (() => {
                  const txKey = typeof data.txId === 'string' && data.txId ? data.txId : `self-${Date.now()}`;
                  const giftMsgId = `gift-${txKey}`;
                  if (seenGiftTxIdsRef.current.has(txKey) || room.messages.some((m) => m.id === giftMsgId)) {
                    return room.messages;
                  }
                  seenGiftTxIdsRef.current.add(txKey);
                  const creditedCoins = Number(data.coinsCreditedToRecipient ?? 0);
                  const valueParts: string[] = [];
                  if (totalCost > 0) valueParts.push(`${totalCost.toLocaleString()} Coins`);
                  if (creditedCoins > 0) valueParts.push(`+${creditedCoins.toLocaleString()} Credited`);
                  if (charmEarned > 0) valueParts.push(`+${charmEarned.toLocaleString()} Charm`);
                  if (randomCoinsEarned > 0) valueParts.push(`+${randomCoinsEarned.toLocaleString()} Bonus`);
                  return [
                    ...room.messages,
                    {
                      id: giftMsgId,
                      senderUid: userProfile.uid,
                      senderName: userProfile.name,
                      senderColor: '#FBBF24',
                      text: `sent ${qty > 1 ? `${qty}x ` : ''}${gift.name} to ${recipientName}${
                        cleanMessage ? ` · "${cleanMessage}"` : ''
                      }${valueParts.length > 0 ? ` (${valueParts.join(' · ')})` : ''}`,
                      imageUrl: gift.customArtworkUrl || undefined,
                      timestamp,
                      kind: 'gift' as const,
                      giftMeta: {
                        txId: txKey,
                        giftId: gift.id,
                        giftName: gift.name,
                        giftImageUrl: gift.customArtworkUrl || null,
                        quantity: qty,
                        senderName: userProfile.name,
                        recipientName,
                        coinsSpent: totalCost,
                        coinsCredited: creditedCoins,
                        charmEarned,
                        bonusCoins: randomCoinsEarned,
                        isPackageGift: Boolean(opts?.usePackageItem),
                        customMessage: cleanMessage || null,
                      },
                    },
                  ];
                })(),
              };
            })
          );
        }

        void syncGiftTransactionToFirestore({
          id: idempotencyKey,
          senderUid: userProfile.publicId || userProfile.uid,
          senderName: userProfile.name,
          recipientUid: resolvedRecipientUid,
          recipientName,
          giftId: gift.id,
          giftName: gift.name,
          quantity: qty,
          coinsSpent: totalCost,
          charmEarned,
          roomId: targetRoomId || null,
          customMessage: cleanMessage || null,
          idempotencyKey,
        });

        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('og-gift-committed', {
              detail: {
                giftId: gift.id,
                recipientUid: resolvedRecipientUid,
                quantity: qty,
                randomCoinsEarned,
              },
            })
          );
        }

        if (randomCoinsEarned > 0) {
          showToast(
            `Congratulations! You received ${formatCompactNumber(randomCoinsEarned)} coins.`
          );
        }

        const giftPayload: ActiveGiftEvent = {
          eventId: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          gift: {
            ...gift,
            animationDurationMs: durationMs,
          },
          senderName: userProfile.name,
          senderPhotoUrl: userProfile.photoUrl || undefined,
          recipientUid: resolvedRecipientUid,
          recipientName,
          quantity: qty,
          unitQuantity: qty,
          isSelfSender: true,
          coinsSpent: totalCost,
          charmEarned,
          randomCoinsEarned,
          customMessage: cleanMessage,
          isBigGift,
          isSuperBigGift,
        };
        enqueueGiftAnimation(giftPayload);
        void hydrateBackendState();
      } catch {
        showToast('Network error while sending gift.');
      }
    })();
  };

  // Server-authoritative PK Battle Handlers (Owner / Co-Owner / Room Admin control; synced live across all room users)
  const canControlRoomPk = (room: VoiceRoom | undefined): boolean => {
    if (!room) return false;
    const selfKeys = [userProfile.uid, userProfile.publicId || ''].filter(Boolean);
    return (
      selfKeys.includes(room.ownerUid) ||
      (room.coOwnerUids ?? []).some((id) => selfKeys.includes(id)) ||
      room.adminUids.some((id) => selfKeys.includes(id)) ||
      ADMIN_ROLES.has(userRole)
    );
  };

  const handleTogglePkActive = (roomId: string) => {
    const room = rooms.find((r) => r.id === roomId);
    if (!canControlRoomPk(room)) {
      showToast('Only Room Owner, Co-Owner, or Room Admin can manage PK.');
      return;
    }
    const currentlyActive = Boolean(room?.pkState?.active);
    if (currentlyActive) {
      ogRealtime.send({ type: 'room:pk-close', roomId });
    } else {
      ogRealtime.send({
        type: 'room:pk-configure',
        roomId,
        active: true,
        mode: room?.pkState?.mode ?? 'gifting',
        format: room?.pkState?.format ?? 'multiplayer',
        durationMinutes: room?.pkState?.durationMinutes ?? 5,
      });
    }
    soundFx.playMove();
  };

  const handleSetPkConfig = (
    roomId: string,
    config: {
      mode?: 'gifting' | 'voting';
      format?: '1v1' | 'multiplayer';
      durationMinutes?: 3 | 5 | 10 | 15 | 30 | 45 | 60;
    }
  ) => {
    const room = rooms.find((r) => r.id === roomId);
    if (!canControlRoomPk(room)) return;
    ogRealtime.send({
      type: 'room:pk-configure',
      roomId,
      active: true,
      ...config,
    });
    soundFx.playMove();
  };

  const handleStartPk = (
    roomId: string,
    config?: {
      mode?: 'gifting' | 'voting';
      format?: '1v1' | 'multiplayer';
      durationMinutes?: 3 | 5 | 10 | 15 | 30 | 45 | 60;
    }
  ) => {
    const room = rooms.find((r) => r.id === roomId);
    if (!canControlRoomPk(room)) {
      showToast('Only Room Owner, Co-Owner, or Room Admin can start PK.');
      return;
    }
    const mode = config?.mode ?? room?.pkState?.mode ?? 'gifting';
    const format = mode === 'voting' ? '1v1' : (config?.format ?? room?.pkState?.format ?? 'multiplayer');
    const durationMinutes = config?.durationMinutes ?? room?.pkState?.durationMinutes ?? 5;
    ogRealtime.send({
      type: 'room:pk-start',
      roomId,
      mode,
      format,
      durationMinutes,
    });
    soundFx.playVictory();
  };

  const handleEndPk = (roomId: string) => {
    const room = rooms.find((r) => r.id === roomId);
    if (!canControlRoomPk(room)) return;
    ogRealtime.send({ type: 'room:pk-end', roomId });
    soundFx.playMove();
  };

  const handleClosePk = (roomId: string) => {
    const room = rooms.find((r) => r.id === roomId);
    if (!canControlRoomPk(room)) return;
    ogRealtime.send({ type: 'room:pk-close', roomId });
    soundFx.playMove();
  };

  const handleJoinPkTeam = (roomId: string, side: 'pink' | 'blue') => {
    ogRealtime.send({ type: 'room:pk-join-side', roomId, side });
    soundFx.playMove();
  };

  const handleVotePkTeam = (roomId: string, side: 'pink' | 'blue') => {
    const room = rooms.find((r) => r.id === roomId);
    const pk = room?.pkState;
    if (!pk || !pk.active || pk.mode !== 'voting') return;
    const selfKeys = [userProfile.uid, userProfile.publicId || ''].filter(Boolean);
    if (pk.votedUids.some((id) => selfKeys.includes(id))) {
      showToast('You have already voted in this Voting PK round.');
      return;
    }
    ogRealtime.send({ type: 'room:pk-vote', roomId, side });
    soundFx.playMove();
  };

  const handleClaimRoomTask = (taskId: string) => {
    const task = roomTasks.find((t) => t.id === taskId);
    if (!task || task.claimed || task.progress < task.target) return;
    const reward = task.vipDouble && effectiveVipLevel >= 2 ? task.rewardExp * 2 : task.rewardExp;
    setRoomTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, claimed: true } : t)));
    const targetId = activeRoomId ?? rooms[0]?.id;
    if (targetId) {
      grantRoomExp(targetId, reward, `Claimed Room Task "${task.title}" (+${reward} Room EXP).`);
    }
    soundFx.playVictory();
  };

  // Create persistent voice room in PostgreSQL (strict 1 personal room per account)
  const handleCreateRoom = async (data: {
    title: string;
    topic: string;
    category: VoiceRoom['category'];
    ambiance: VoiceRoom['ambiance'];
    roomType: VoiceRoom['roomType'];
    seatCapacity: 10 | 15 | 19;
    roomCode?: string;
    dpUrl?: string;
    isRoomLocked?: boolean;
    roomPasscode?: string;
  }): Promise<boolean> => {
    if (hasCreatedRoom) {
      showToast('Each user can create at most 1 personal Voice Room.');
      return false;
    }
    try {
      const resp = await apiFetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: data.title,
          topic: data.topic,
          category: data.category,
          ambiance: data.ambiance,
          seatCapacity: data.seatCapacity,
          roomCode: data.roomCode,
          dpUrl: data.dpUrl,
          isRoomLocked: data.isRoomLocked,
          roomPasscode: data.roomPasscode,
        }),
      });
      const resData = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        room?: { id: string };
      };
      if (!resp.ok || !resData.ok || !resData.room) {
        showToast(resData.error || 'Could not create voice room.');
        return false;
      }
      await hydrateBackendState();
      setHasCreatedRoom(true);
      enterRoomDirect(resData.room.id);
      setActiveSection('rooms');
      soundFx.playVictory();
      return true;
    } catch {
      showToast('Network error creating voice room.');
      return false;
    }
  };

  // Home Hub handlers (Daily Tasks backed by PostgreSQL; NEVER grants VIP)
  const mapServerTasksToItems = useCallback(
    (
      list: Array<{
        id: string;
        title: string;
        description: string;
        targetCount: number;
        progress: number;
        rewardCoins: number;
        claimed: boolean;
        actionType: string;
        category?: string;
        coverImageUrl?: string | null;
      }>
    ): DailyTaskItem[] =>
      list.map((t) => ({
        id: t.id,
        title: t.title,
        description: t.description,
        target: Number(t.targetCount ?? 1),
        progress: Number(t.progress ?? 0),
        rewardCoins: Number(t.rewardCoins ?? 0),
        rewardVipXp: 0,
        claimed: Boolean(t.claimed),
        action:
          t.actionType === 'voice_time' || t.actionType === 'send_emote'
            ? 'rooms'
            : t.actionType === 'send_gift'
              ? 'shop'
              : t.actionType === 'play_game'
                ? 'games'
                : t.actionType === 'post_moment'
                  ? 'discover'
                  : t.actionType === 'send_dm'
                    ? 'chat'
                    : 'home',
        coverImageUrl: t.coverImageUrl || undefined,
      })),
    []
  );

  const handleRefreshTasks = useCallback(() => {
    void (async () => {
      try {
        const resp = await apiFetch('/api/tasks');
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          tasks?: Parameters<typeof mapServerTasksToItems>[0];
          claimedTaskChests?: number[];
        };
        if (resp.ok && data.ok) {
          if (Array.isArray(data.tasks)) {
            setDailyTasks(mapServerTasksToItems(data.tasks));
          }
          if (Array.isArray(data.claimedTaskChests)) {
            setClaimedTaskChests(data.claimedTaskChests.map(Number));
          }
        }
      } catch {
        // non-blocking background refresh
      }
    })();
  }, [mapServerTasksToItems]);

  const claimingChestStepsRef = useRef<Set<number>>(new Set());

  const handleClaimTask = (taskId: string) => {
    void (async () => {
      try {
        const resp = await apiFetch(`/api/tasks/${encodeURIComponent(taskId)}/claim`, {
          method: 'POST',
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          coinsAwarded?: number;
          tasks?: Parameters<typeof mapServerTasksToItems>[0];
          claimedTaskChests?: number[];
          error?: string;
          user?: Parameters<typeof applyServerUserSnapshot>[0];
        };
        if (!resp.ok || !data.ok) {
          showToast(data.error || 'Task not ready to claim.');
          return;
        }
        if (data.user) applyServerUserSnapshot(data.user);
        if (Array.isArray(data.tasks)) {
          setDailyTasks(mapServerTasksToItems(data.tasks));
        } else {
          setDailyTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, claimed: true } : t)));
        }
        if (Array.isArray(data.claimedTaskChests)) {
          setClaimedTaskChests(data.claimedTaskChests.map(Number));
        }
        soundFx.playVictory();
        showToast(`Claimed +${Number(data.coinsAwarded ?? 0).toLocaleString()} Coins!`);
      } catch {
        showToast('Unable to claim task right now.');
      }
    })();
  };

  const handleClaimTaskChest = (step: number, _rewardCoins: number) => {
    if (claimingChestStepsRef.current.has(step) || claimedTaskChests.includes(step)) return;
    claimingChestStepsRef.current.add(step);
    void (async () => {
      try {
        const resp = await apiFetch(`/api/tasks/chests/${encodeURIComponent(String(step))}/claim`, {
          method: 'POST',
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          label?: string;
          coinsAwarded?: number;
          tasks?: Parameters<typeof mapServerTasksToItems>[0];
          claimedTaskChests?: number[];
          error?: string;
          user?: Parameters<typeof applyServerUserSnapshot>[0];
        };
        if (!resp.ok || !data.ok) {
          showToast(data.error || 'Complete more daily tasks to unlock this chest.');
          return;
        }
        if (data.user) applyServerUserSnapshot(data.user);
        if (Array.isArray(data.tasks)) {
          setDailyTasks(mapServerTasksToItems(data.tasks));
        }
        if (Array.isArray(data.claimedTaskChests)) {
          setClaimedTaskChests(data.claimedTaskChests.map(Number));
        } else {
          setClaimedTaskChests((prev) => (prev.includes(step) ? prev : [...prev, step]));
        }
        soundFx.playVictory();
        showToast(
          `Unlocked ${data.label || 'Milestone Chest'}: +${Number(data.coinsAwarded ?? 0).toLocaleString()} Coins!`
        );
      } catch {
        showToast('Unable to claim chest reward right now.');
      } finally {
        claimingChestStepsRef.current.delete(step);
      }
    })();
  };

  const handleInviteFriendApp = () => {
    soundFx.playVictory();
    showToast('Share your OG VELOCITY ID to invite friends!');
  };

  const handleAddFriendByUid = (rawUid: string): string => {
    const cleanUid = rawUid.trim();
    if (!cleanUid) return 'Enter a valid User ID.';
    if (cleanUid === userProfile.uid || (userProfile.publicId && cleanUid === userProfile.publicId)) {
      return 'That is your own permanent OG VELOCITY ID.';
    }
    void (async () => {
      try {
        const resp = await apiFetch('/api/friends/request', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetUidOrPublicId: cleanUid }),
        });
        const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
        if (!resp.ok || !data.ok) {
          showToast(data.error || 'Could not send friend request.');
          return;
        }
        setOutgoingPendingFriendUids((prev) =>
          prev.includes(cleanUid) ? prev : [...prev, cleanUid]
        );
        showToast(`Friend request sent to ${cleanUid}!`);
        void hydrateBackendState();
        if (inspectedUser && (inspectedUser.avatar.uid === cleanUid || inspectedUser.avatar.publicId === cleanUid)) {
          inspectUserById(cleanUid);
        }
      } catch {
        showToast('Failed to send friend request.');
      }
    })();
    return `Sending friend request to ${cleanUid}...`;
  };

  const handleCancelFriendRequest = async (targetUid: string): Promise<string> => {
    try {
      const resp = await apiFetch('/api/friends/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUidOrPublicId: targetUid }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        showToast(data.error || 'Unable to cancel friend request.');
        return data.error || 'Unable to cancel friend request.';
      }
      setOutgoingPendingFriendUids((prev) => prev.filter((id) => id !== targetUid));
      showToast('Friend request cancelled.');
      void hydrateBackendState();
      if (inspectedUser && (inspectedUser.avatar.uid === targetUid || inspectedUser.avatar.publicId === targetUid)) {
        inspectUserById(targetUid);
      }
      return 'Friend request cancelled.';
    } catch {
      showToast('Failed to cancel friend request.');
      return 'Failed to cancel friend request.';
    }
  };

  const handleRespondFriendRequest = (relationId: number, accept: boolean) => {
    void (async () => {
      try {
        const resp = await apiFetch('/api/friends/respond', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ relationId, accept }),
        });
        if (resp.ok) {
          soundFx.playVictory();
          showToast(accept ? 'Friend request accepted!' : 'Friend request declined.');
          void hydrateBackendState();
          if (inspectedUser) {
            inspectUserById(inspectedUser.avatar.publicId || inspectedUser.avatar.uid);
          }
        }
      } catch {
        showToast('Failed to respond to friend request.');
      }
    })();
  };

  const handleRespondByPeerUid = (peerUid: string, accept: boolean) => {
    const rel =
      inspectedUser?.relationId &&
      (inspectedUser.avatar.uid === peerUid || inspectedUser.avatar.publicId === peerUid)
        ? { id: inspectedUser.relationId }
        : pendingFriendRequests.find((r) => r.requesterUid === peerUid || r.publicId === peerUid);
    if (!rel?.id) {
      showToast('Pending friend request not found.');
      return;
    }
    handleRespondFriendRequest(rel.id, accept);
  };

  const handleUnfriendUser = (targetUid: string, targetName: string) => {
    void (async () => {
      try {
        const resp = await apiFetch(`/api/friends/${encodeURIComponent(targetUid)}`, {
          method: 'DELETE',
        });
        if (resp.ok) {
          showToast(`Removed ${targetName} from friends.`);
          setChatThreads((prev) => prev.filter((t) => t.friendUid !== targetUid));
          void hydrateBackendState();
          if (inspectedUser && (inspectedUser.avatar.uid === targetUid || inspectedUser.avatar.publicId === targetUid)) {
            inspectUserById(targetUid);
          }
        }
      } catch {
        showToast('Failed to unfriend user.');
      }
    })();
  };

  const handleBlockUser = (targetUid: string, targetName: string) => {
    void (async () => {
      try {
        const resp = await apiFetch('/api/friends/block', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetUid }),
        });
        if (resp.ok) {
          showToast(`Blocked ${targetName}.`);
          setChatThreads((prev) => prev.filter((t) => t.friendUid !== targetUid));
          void hydrateBackendState();
          if (inspectedUser && (inspectedUser.avatar.uid === targetUid || inspectedUser.avatar.publicId === targetUid)) {
            inspectUserById(targetUid);
          }
        }
      } catch {
        showToast('Failed to block user.');
      }
    })();
  };

  const handleUnblockUser = (targetUid: string, targetName: string) => {
    void (async () => {
      try {
        const resp = await apiFetch('/api/friends/unblock', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetUid }),
        });
        if (resp.ok) {
          showToast(`Unblocked ${targetName}.`);
          void hydrateBackendState();
          if (inspectedUser && (inspectedUser.avatar.uid === targetUid || inspectedUser.avatar.publicId === targetUid)) {
            inspectUserById(targetUid);
          }
        }
      } catch {
        showToast('Failed to unblock user.');
      }
    })();
  };

  const handleReportContent = (
    targetType: 'user' | 'post' | 'room',
    targetId: string,
    reason: string
  ) => {
    void (async () => {
      try {
        const resp = await apiFetch('/api/reports', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetType, targetId, reason }),
        });
        if (resp.ok) {
          showToast('Report submitted to OG VELOCITY moderation.');
        }
      } catch {
        showToast('Failed to submit report.');
      }
    })();
  };

  const handleJoinEvent = async (eventId: string) => {
    const resp = await apiFetch(`/api/events/${encodeURIComponent(eventId)}/join`, {
      method: 'POST',
    });
    if (resp.ok) {
      const data = (await resp.json().catch(() => null)) as { events?: BackendEventRecord[] } | null;
      if (Array.isArray(data?.events)) {
        setEvents(data.events);
      }
      soundFx.playVictory();
      showToast('Joined event! Check eligibility to claim your rewards.');
    }
  };

  const handleClaimEvent = async (eventId: string) => {
    try {
      const resp = await apiFetch(`/api/events/${encodeURIComponent(eventId)}/claim`, {
        method: 'POST',
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        events?: BackendEventRecord[];
        user?: Parameters<typeof applyServerUserSnapshot>[0];
      };
      if (!resp.ok || !data.ok) {
        const msg =
          data.error === 'EVENT_ALREADY_CLAIMED'
            ? 'You have already claimed this event reward.'
            : data.error || 'Complete the participation requirement before claiming.';
        showToast(msg);
        return;
      }
      if (Array.isArray(data.events)) setEvents(data.events);
      if (data.user) applyServerUserSnapshot(data.user);
      soundFx.playVictory();
      showToast('Event rewards claimed and added to your account!');
      void hydrateBackendState();
    } catch {
      showToast('Unable to claim event reward right now.');
    }
  };

  const handleMarkNotificationsRead = () => {
    void apiFetch('/api/notifications/read-all', { method: 'POST' })
      .then((r) => {
        if (r.ok) {
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
        }
      })
      .catch(() => {});
  };

  // Chat handlers (backed by PostgreSQL DM persistence & WebSocket dm:send; open to all non-blocked users)
  const handleSelectChatThread = (friendUid: string) => {
    setChatThreads((prev) =>
      prev.map((t) =>
        t.friendUid === friendUid || t.friendPublicId === friendUid ? { ...t, unread: 0 } : t
      )
    );
    void apiFetch(`/api/messages/dm/${encodeURIComponent(friendUid)}/read`, {
      method: 'POST',
    }).catch(() => {});
    void apiFetch(`/api/messages/dm/${encodeURIComponent(friendUid)}?limit=40`)
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: {
            hasMore?: boolean;
            messages?: Array<{
              id: number | string;
              senderUid: string;
              body: string;
              imageUrl?: string | null;
              audioUrl?: string | null;
              audioDurationSec?: number;
              kind?: string;
              deleted?: boolean;
              replyTo?: ChatMessageReplyQuote | null;
              readAt?: string | null;
              status?: 'sending' | 'sent' | 'delivered' | 'read';
              giftMeta?: ChatThread['messages'][number]['giftMeta'];
              createdAt?: string;
            }>;
          } | null
        ) => {
          if (!d?.messages) return;
          const oldest = d.messages[0]?.createdAt;
          if (oldest) oldestMsgCreatedAtRef.current[friendUid] = oldest;
          setHasMoreMessagesByUid((prev) => ({ ...prev, [friendUid]: Boolean(d.hasMore) }));
          const selfUids = new Set([userProfile.uid, userProfile.publicId || ''].filter(Boolean));
          setChatThreads((prev) =>
            prev.map((t) =>
              t.friendUid === friendUid || t.friendPublicId === friendUid
                ? {
                    ...t,
                    unread: 0,
                    messages: d.messages!.map((m) =>
                      mapBackendDmMessage(m, selfUids, userProfile.name, t.friendName)
                    ),
                  }
                : t
            )
          );
        }
      )
      .catch(() => {});
  };

  const handleLoadOlderMessages = (friendUid: string) => {
    const beforeCursor = oldestMsgCreatedAtRef.current[friendUid];
    if (!beforeCursor) return;
    void apiFetch(
      `/api/messages/dm/${encodeURIComponent(friendUid)}?limit=40&before=${encodeURIComponent(beforeCursor)}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: {
            hasMore?: boolean;
            messages?: Array<{
              id: number | string;
              senderUid: string;
              body: string;
              imageUrl?: string | null;
              audioUrl?: string | null;
              audioDurationSec?: number;
              kind?: string;
              deleted?: boolean;
              replyTo?: ChatMessageReplyQuote | null;
              readAt?: string | null;
              status?: 'sending' | 'sent' | 'delivered' | 'read';
              giftMeta?: ChatThread['messages'][number]['giftMeta'];
              createdAt?: string;
            }>;
          } | null
        ) => {
          if (!d?.messages) return;
          const oldest = d.messages[0]?.createdAt;
          if (oldest) oldestMsgCreatedAtRef.current[friendUid] = oldest;
          setHasMoreMessagesByUid((prev) => ({ ...prev, [friendUid]: Boolean(d.hasMore) }));
          const selfUids = new Set([userProfile.uid, userProfile.publicId || ''].filter(Boolean));
          setChatThreads((prev) =>
            prev.map((t) => {
              if (t.friendUid !== friendUid && t.friendPublicId !== friendUid) return t;
              const existingIds = new Set(t.messages.map((m) => m.id));
              const olderMapped = d.messages!
                .filter((m) => !existingIds.has(String(m.id)))
                .map((m) => mapBackendDmMessage(m, selfUids, userProfile.name, t.friendName));
              return { ...t, messages: [...olderMapped, ...t.messages] };
            })
          );
        }
      )
      .catch(() => {});
  };

  const sendDirectMessageWithFallback = (
    friendUid: string,
    bodyText: string,
    imageUrl?: string,
    kind: 'chat' | 'photo' | 'voice' | 'sticker' | 'gif' | 'emote' | 'gift' | 'room_invite' | 'game_invite' = 'chat',
    replyTo?: ChatMessageReplyQuote | null,
    audioDurationSec?: number
  ) => {
    const clean = bodyText.trim() || (imageUrl ? '📷 Photo' : '');
    if (!clean && !imageUrl) return;
    if (ogRealtime.getDiagnostics().connected) {
      ogRealtime.send({
        type: 'dm:send',
        recipientUid: friendUid,
        body: clean,
        imageUrl: kind === 'voice' ? undefined : imageUrl,
        audioUrl: kind === 'voice' ? imageUrl : undefined,
        audioDurationSec,
        replyTo: replyTo ?? undefined,
        kind,
      });
      soundFx.playMove();
      return;
    }
    // HTTP Fallback when WebSocket is temporarily offline/reconnecting
    void apiFetch(`/api/messages/dm/${encodeURIComponent(friendUid)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        body: clean,
        imageUrl: kind === 'voice' ? undefined : imageUrl,
        audioUrl: kind === 'voice' ? imageUrl : undefined,
        audioDurationSec,
        replyTo: replyTo ?? undefined,
        kind,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (res: {
          ok?: boolean;
          message?: {
            id?: number | string;
            senderUid?: string;
            body?: string;
            imageUrl?: string | null;
            audioUrl?: string | null;
            audioDurationSec?: number;
            kind?: string;
            replyTo?: ChatMessageReplyQuote | null;
            readAt?: string | null;
            createdAt?: string;
          };
        } | null) => {
          if (!res?.ok || !res.message) return;
          const m = res.message;
          const selfUids = new Set([userProfile.uid, userProfile.publicId || ''].filter(Boolean));
          const msgObj = mapBackendDmMessage(
            { ...m, senderUid: m.senderUid || userProfile.uid },
            selfUids,
            userProfile.name,
            userProfile.name,
            equippedBubbleColor
          );
          const nowIso = m.createdAt || new Date().toISOString();
          setChatThreads((prev) =>
            sortChatThreadsNewestFirst(
              prev.map((t) =>
                t.friendUid === friendUid
                  ? {
                      ...t,
                      lastMessagePreview: msgObj.text,
                      lastMessageAt: nowIso,
                      messages: t.messages.some((x) => x.id === msgObj.id)
                        ? t.messages
                        : [...t.messages, msgObj],
                    }
                  : t
              )
            )
          );
          soundFx.playMove();
        }
      )
      .catch(() => {
        showToast('Message failed to send. Check network connection.');
      });
  };

  const handleSendChatMessage = (
    friendUid: string,
    text: string,
    imageUrl?: string,
    kind?: 'chat' | 'photo' | 'sticker' | 'gif' | 'emote',
    replyTo?: ChatMessageReplyQuote | null
  ) => {
    const resolvedKind = kind || (imageUrl ? 'photo' : 'chat');
    sendDirectMessageWithFallback(friendUid, text, imageUrl, resolvedKind, replyTo);
  };

  const handleSendVoiceMessage = (
    friendUid: string,
    audioUrl: string,
    durationSec: number,
    replyTo?: ChatMessageReplyQuote | null
  ) => {
    sendDirectMessageWithFallback(
      friendUid,
      `🎤 Voice note (${durationSec}s)`,
      audioUrl,
      'voice',
      replyTo,
      durationSec
    );
  };

  const handleDeleteDmMessage = (messageId: string) => {
    if (!messageId) return;
    if (ogRealtime.getDiagnostics().connected) {
      ogRealtime.send({ type: 'dm:delete', messageId });
      return;
    }
    void apiFetch(`/api/messages/dm/${encodeURIComponent(messageId)}`, { method: 'DELETE' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { ok?: boolean } | null) => {
        if (!d?.ok) return;
        setChatThreads((prev) =>
          prev.map((t) => ({
            ...t,
            messages: t.messages.map((m) =>
              m.id === messageId
                ? {
                    ...m,
                    kind: 'deleted',
                    deleted: true,
                    text: 'This message was deleted',
                    imageUrl: undefined,
                    audioUrl: null,
                    replyTo: null,
                  }
                : m
            ),
          }))
        );
      })
      .catch(() => {});
  };

  const handleDmTypingChange = (friendUid: string, isTyping: boolean) => {
    if (!friendUid || !ogRealtime.getDiagnostics().connected) return;
    ogRealtime.send({ type: 'dm:typing', recipientUid: friendUid, isTyping });
  };

  const handleJoinFriendVoiceRoom = (roomUid: string) => {
    void openRoomByIdOrLink(roomUid);
  };

  const handleMessageUser = (uid: string, name: string) => {
    if (!uid || uid === userProfile.uid || uid === userProfile.publicId) return;
    const existing = chatThreads.find((t) => t.friendUid === uid || t.friendPublicId === uid);
    if (!existing) {
      setChatThreads((prev) => [
        {
          friendUid: uid,
          friendPublicId: uid,
          friendName: name,
          avatarId: uid,
          status: 'Online',
          online: true,
          unread: 0,
          messages: [],
        },
        ...prev,
      ]);
    }
    const resolvedThreadUid = existing?.friendUid || uid;
    setActiveChatPeer({ uid: resolvedThreadUid, nonce: Date.now() });
    handleSelectChatThread(resolvedThreadUid);
    setActiveSection('chat');
  };

  const handleSendBackMessage = (
    uid: string,
    name: string,
    text: string,
    kind: 'chat' | 'photo' | 'emote' | 'gift' | 'room_invite' | 'game_invite' = 'chat'
  ) => {
    const clean = text.trim();
    if (!clean || !uid || uid === userProfile.uid || uid === userProfile.publicId) return;
    const existing = chatThreads.find((t) => t.friendUid === uid || t.friendPublicId === uid);
    if (!existing) {
      setChatThreads((prev) => [
        {
          friendUid: uid,
          friendPublicId: uid,
          friendName: name,
          avatarId: uid,
          status: 'Online',
          online: true,
          unread: 0,
          messages: [],
        },
        ...prev,
      ]);
    }
    sendDirectMessageWithFallback(existing?.friendUid || uid, clean, undefined, kind);
  };

  // Discover Moments handlers (PostgreSQL backed)
  const handleToggleLikeMoment = (momentId: string) => {
    void (async () => {
      try {
        const resp = await apiFetch(`/api/moments/${encodeURIComponent(momentId)}/like`, {
          method: 'POST',
        });
        const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; liked?: boolean };
        if (resp.ok && data.ok) {
          setMoments((prev) =>
            prev.map((m) =>
              m.id === momentId
                ? {
                    ...m,
                    liked: Boolean(data.liked),
                    likes: data.liked ? m.likes + 1 : Math.max(0, m.likes - 1),
                  }
                : m
            )
          );
          soundFx.playMove();
        }
      } catch {
        // Ignore transient like error
      }
    })();
  };

  const handleAddMoment = (
    caption: string,
    mediaType: 'photo' | 'video',
    mediaUrl?: string,
    visibility: 'public' | 'selected' = 'public',
    allowedUids: string[] = [],
    isGlobal = false
  ) => {
    void (async () => {
      try {
        const resp = await apiFetch('/api/moments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ caption, mediaType, mediaUrl, visibility, allowedUids, isGlobal }),
        });
        const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
        if (!resp.ok || !data.ok) {
          showToast(data.error || 'Could not publish moment.');
          return;
        }
        soundFx.playVictory();
        void hydrateBackendState();
      } catch {
        showToast('Network error publishing moment.');
      }
    })();
  };

  const handleDeleteMoment = async (momentId: string) => {
    try {
      const resp = await apiFetch(`/api/moments/${encodeURIComponent(momentId)}`, {
        method: 'DELETE',
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        showToast(data.error || 'Could not delete moment.');
        return;
      }
      setMoments((prev) => prev.filter((m) => m.id !== momentId));
      setSharedMoments((prev) => prev.filter((m) => m.id !== momentId));
      showToast('Moment deleted.');
    } catch {
      showToast('Network error deleting moment.');
    }
  };

  const handleSetNickname = async (targetUid: string, nickname: string) => {
    const cleanTarget = targetUid.trim();
    if (!cleanTarget) return;
    const trimmedNick = nickname.trim().slice(0, 32);
    try {
      const resp = await apiFetch(`/api/nicknames/${encodeURIComponent(cleanTarget)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname: trimmedNick }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        nicknamesByUid?: Record<string, string>;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        showToast(data.error || 'Could not save nickname.');
        return;
      }
      if (data.nicknamesByUid) {
        setNicknamesByUid(data.nicknamesByUid);
      } else {
        setNicknamesByUid((prev) => {
          const next = { ...prev };
          if (!trimmedNick) delete next[cleanTarget];
          else next[cleanTarget] = trimmedNick;
          return next;
        });
      }
      showToast(trimmedNick ? `Nickname "${trimmedNick}" updated.` : 'Nickname removed.');
    } catch {
      showToast('Network error saving nickname.');
    }
  };

  const handleRemoveGuardRelationship = async (guardUid: string, ownerUid: string) => {
    const cleanGuard = guardUid.trim();
    const cleanOwner = ownerUid.trim();
    if (!cleanGuard) return;
    try {
      const query = cleanOwner ? `?ownerUid=${encodeURIComponent(cleanOwner)}` : '';
      const resp = await apiFetch(`/api/guards/${encodeURIComponent(cleanGuard)}${query}`, {
        method: 'DELETE',
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        guards?: GuardRankEntry[];
        totalGuardCoins?: number;
      };
      if (!resp.ok || !data.ok) {
        showToast(data.error || 'Unable to remove Guard relationship.');
        return;
      }
      if (Array.isArray(data.guards)) {
        setInspectedUser((prev) => {
          if (!prev) return prev;
          const isOwner = prev.avatar.uid === cleanOwner || prev.avatar.publicId === cleanOwner;
          if (!isOwner) return prev;
          return {
            ...prev,
            guardTop3: data.guards!.slice(0, 3),
            totalGuardCoins: Number(data.totalGuardCoins ?? prev.totalGuardCoins ?? 0),
          };
        });
      }
      soundFx.playMove();
      showToast('Guard relationship removed.');
    } catch {
      showToast('Network error removing Guard relationship.');
    }
  };

  const handleInviteFriendToRoom = (roomId: string, friend: FriendRecord) => {
    const room = rooms.find((r) => r.id === roomId);
    if (!room) return;
    const inviteToken = `[[ROOM_INVITE:${JSON.stringify({
      roomId: room.id,
      roomCode: room.uid,
      title: room.title,
      dpUrl: room.dpUrl || undefined,
      subtitle: `Friends · ${room.uid}`,
    })}]]`;
    handleSendBackMessage(friend.uid, friend.name, inviteToken, 'room_invite');
    setRooms((prev) =>
      prev.map((r) =>
        r.id === roomId
          ? {
              ...r,
              messages: [
                ...r.messages,
                {
                  id: `inv-${Date.now()}`,
                  senderName: 'System',
                  senderColor: '#22D3EE',
                  text: `${userProfile.name} invited ${friend.name} (${friend.uid}) to the room.`,
                  timestamp: 'Now',
                  kind: 'system',
                },
              ],
            }
          : r
      )
    );
    soundFx.playVictory();
  };

  const handleInviteFriendToGame = (friend: FriendRecord, gameTitle: string, gameId = 'chess') => {
    const normalizedGame: 'chess' | 'carrom' | 'pool' | 'ludo' =
      gameId === 'carrom' || gameId === 'pool' || gameId === 'ludo' ? gameId : 'chess';
    ogRealtime.send({
      type: 'game:invite',
      targetUid: friend.uid,
      gameType: normalizedGame,
    });
    const inviteToken = `[[GAME_INVITE:${JSON.stringify({
      gameId: normalizedGame,
      gameTitle,
      inviteCode: `${userProfile.publicId || userProfile.uid}-${Date.now().toString(36).slice(-4).toUpperCase()}`,
      subtitle: `Friends · ${userProfile.publicId || userProfile.uid}`,
    })}]]`;
    handleSendBackMessage(friend.uid, friend.name, inviteToken, 'game_invite');
    setActiveSection('home');
    setPendingGameInvite({ gameId: normalizedGame, nonce: Date.now() });
    showToast(`Invitation sent to ${friend.name} for ${gameTitle}. Waiting for opponent to join...`);
    soundFx.playVictory();
  };

  // CP (Couple / Partner) Synchronized Backend Workflow (Decoupled from Shop Rings)
  const handleProposeCp = (
    toUid: string,
    _toName: string,
    _toAvatarId: string,
    ringNumber: number,
    ringName: string
  ) => {
    const cleanTarget = toUid.trim();
    if (!cleanTarget || cleanTarget === userProfile.uid || cleanTarget === userProfile.publicId) {
      showToast('Please select another user to propose CP.');
      return;
    }
    void (async () => {
      try {
        const resp = await apiFetch('/api/cp/propose', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ toUid: cleanTarget, ringNumber, ringName }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          cpState?: {
            cpPartner?: AvatarConfig['cpPartner'];
            proposals?: CpRequest[];
          };
        };
        if (!resp.ok || !data.ok) {
          showToast(data.error || 'Could not send CP proposal.');
          return;
        }
        if (data.cpState) {
          setUserProfile((prev) => ({ ...prev, cpPartner: data.cpState!.cpPartner ?? null }));
          if (Array.isArray(data.cpState.proposals)) setCpRequests(data.cpState.proposals);
        }
        soundFx.playGiftFanfare('Signature');
        showToast(`CP Bond proposal (${ringName}) sent!`);
      } catch {
        showToast('Network error while sending CP proposal.');
      }
    })();
  };

  const handleRespondCpRequest = async (requestId: string, accept: boolean): Promise<void> => {
    try {
      const resp = await apiFetch(`/api/cp/proposals/${encodeURIComponent(requestId)}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accept }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        relationshipId?: string | null;
        ringName?: string | null;
        ringNumber?: number | null;
        partnerName?: string | null;
        cpState?: {
          cpPartner?: AvatarConfig['cpPartner'];
          proposals?: CpRequest[];
        };
        user?: Parameters<typeof applyServerUserSnapshot>[0];
        inventory?: Array<{
          itemId: string;
          expiresAt?: string | null;
          cpUsesRemaining?: number;
          cpConsumedCount?: number;
        }>;
      };
      if (!resp.ok || !data.ok) {
        const errMsg = data.error || 'Failed to respond to CP proposal.';
        showToast(errMsg);
        throw new Error(errMsg);
      }
      if (data.cpState) {
        setUserProfile((prev) => ({ ...prev, cpPartner: data.cpState!.cpPartner ?? null }));
        if (Array.isArray(data.cpState.proposals)) setCpRequests(data.cpState.proposals);
      }
      if (Array.isArray(data.inventory)) {
        const cpMap: Record<string, number> = {};
        for (const row of data.inventory) {
          cpMap[row.itemId] =
            Number(row.cpConsumedCount ?? 0) > 0 ? 0 : Number(row.cpUsesRemaining ?? 1);
        }
        setRingCpRemainingById(cpMap);
      }
      if (data.user) {
        applyServerUserSnapshot(data.user);
      }
      setCpRealtimeTick((t) => t + 1);
      setChatThreads((prev) =>
        prev.map((t) => ({
          ...t,
          messages: t.messages.map((m) =>
            m.cpProposalMeta?.proposalId === requestId
              ? {
                  ...m,
                  cpProposalMeta: {
                    ...m.cpProposalMeta,
                    status: accept ? 'accepted' : 'rejected',
                  },
                }
              : m
          ),
        }))
      );
      void hydrateBackendState();
      if (accept) {
        soundFx.playVictory();
        setCpCelebration({
          relationshipId: data.relationshipId ?? null,
          partnerName: data.partnerName || 'CP Partner',
          selfName: userProfile.name,
          ringName: data.ringName || 'Couple Bond Ring',
          ringNumber: data.ringNumber ?? 1,
        });
      } else {
        soundFx.playMove();
        showToast('CP proposal declined.');
      }
    } catch (err) {
      if (err instanceof Error && err.message) throw err;
      showToast('Network error responding to CP proposal.');
      throw new Error('Network error responding to CP proposal.');
    }
  };

  const handleBreakCp = () => {
    void (async () => {
      try {
        const resp = await apiFetch('/api/cp/break', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          cpState?: {
            cpPartner?: AvatarConfig['cpPartner'];
            proposals?: CpRequest[];
          };
        };
        if (!resp.ok || !data.ok) {
          showToast(data.error || 'Could not unbind CP.');
          return;
        }
        setUserProfile((prev) => ({ ...prev, cpPartner: null }));
        if (data.cpState) {
          if (Array.isArray(data.cpState.proposals)) setCpRequests(data.cpState.proposals);
        }
        soundFx.playMove();
        showToast('CP relationship unbound.');
      } catch {
        showToast('Network error ending CP relationship.');
      }
    })();
  };

  const handleCancelCpRequest = async (requestId: string) => {
    try {
      const resp = await apiFetch(`/api/cp/proposals/${encodeURIComponent(requestId)}/cancel`, {
        method: 'POST',
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        cpState?: {
          cpPartner?: AvatarConfig['cpPartner'];
          proposals?: CpRequest[];
        };
      };
      if (!resp.ok || !data.ok) {
        showToast(data.error || 'Could not cancel CP proposal.');
        return;
      }
      if (data.cpState && Array.isArray(data.cpState.proposals)) {
        setCpRequests(data.cpState.proposals);
      }
      soundFx.playMove();
      showToast('CP proposal cancelled.');
    } catch {
      showToast('Network error cancelling CP proposal.');
    }
  };

  const handleChangeThemeMode = useCallback(
    async (_mode: 'light' | 'dark') => {
      setUserProfile((prev) => ({ ...prev, themeMode: 'dark' }));
      try {
        window.localStorage.setItem('ogv_theme_mode', 'dark');
        await apiFetch('/api/protected/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ themeMode: 'dark' }),
        });
      } catch {
        // Dark mode remains enforced even if offline
      }
    },
    [apiFetch]
  );

  // Profile & Shop handlers (UID and verified identity stay locked; wallet/VIP strictly server-backed)
  const handleUpdateProfile = (updates: Partial<AvatarConfig>) => {
    setUserProfile((prev) => ({
      ...prev,
      name: updates.name ?? prev.name,
      handle: updates.handle ?? prev.handle,
      bio: updates.bio ?? prev.bio,
      gender: updates.gender ?? prev.gender,
      age: updates.age ?? prev.age,
      country: updates.country ?? prev.country,
      tags: updates.tags ?? prev.tags,
      ornament: updates.ornament ?? prev.ornament,
      themeMode: updates.themeMode ?? prev.themeMode,
      equippedEmoteId:
        updates.equippedEmoteId !== undefined ? updates.equippedEmoteId : prev.equippedEmoteId,
      photoUrl: updates.photoUrl !== undefined ? updates.photoUrl : prev.photoUrl,
      coverUrl: updates.coverUrl !== undefined ? updates.coverUrl : prev.coverUrl,
      uid: prev.uid,
    }));
    void apiFetch('/api/protected/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: updates.name,
        bio: updates.bio,
        gender: updates.gender,
        age: updates.age,
        country: updates.country,
        ornament: updates.ornament,
        handle: updates.handle,
        photoUrl: updates.photoUrl,
        coverUrl: updates.coverUrl,
        themeMode: updates.themeMode,
        equippedEmoteId: updates.equippedEmoteId,
      }),
    }).catch(() => {});
  };

  const handleRespondRelationshipTag = async (tagId: string, accept: boolean) => {
    try {
      const resp = await apiFetch(`/api/tags/${encodeURIComponent(tagId)}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accept }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        tags?: RelationshipTagSummary[];
        user?: Parameters<typeof applyServerUserSnapshot>[0];
      };
      if (!resp.ok || !data.ok) {
        showToast(data.error || 'Unable to respond to invitation.');
        return;
      }
      if (Array.isArray(data.tags)) setRelationshipTags(data.tags);
      if (data.user) applyServerUserSnapshot(data.user);
      soundFx.playVictory();
      showToast(accept ? 'Relationship Tag activated!' : 'Tag invitation declined.');
    } catch {
      showToast('Network error responding to invitation.');
    }
  };

  const handleEndRelationshipTag = async (tagId: string) => {
    try {
      const resp = await apiFetch(`/api/tags/${encodeURIComponent(tagId)}/end`, {
        method: 'POST',
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        tags?: RelationshipTagSummary[];
        user?: Parameters<typeof applyServerUserSnapshot>[0];
      };
      if (!resp.ok || !data.ok) {
        showToast(data.error || 'Unable to remove relationship tag.');
        return;
      }
      if (Array.isArray(data.tags)) setRelationshipTags(data.tags);
      if (data.user) applyServerUserSnapshot(data.user);
      showToast('Relationship Tag removed.');
    } catch {
      showToast('Network error removing tag.');
    }
  };

  const handleProposeTagWithToken = async (
    toUid: string,
    tagType: RelationshipTagKey,
    tokenItemId: string
  ): Promise<{ ok: boolean; message: string }> => {
    try {
      const resp = await apiFetch('/api/tags/propose-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ toUid, tagType, tokenItemId }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        tags?: RelationshipTagSummary[];
      };
      if (!resp.ok || !data.ok) {
        return { ok: false, message: data.error || 'Could not send Tag Token request.' };
      }
      if (Array.isArray(data.tags)) setRelationshipTags(data.tags);
      soundFx.playVictory();
      return { ok: true, message: 'Tag Token request sent! Consumes 1 token & awards Charm upon Accept.' };
    } catch {
      return { ok: false, message: 'Network error sending Tag Token request.' };
    }
  };

  const handleEquipProfileAnimation = async (animationId: string | null) => {
    try {
      const resp = await apiFetch('/api/profile/animations/equip', {
        method: animationId ? 'POST' : 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: animationId ? JSON.stringify({ animationId }) : undefined,
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        user?: Parameters<typeof applyServerUserSnapshot>[0];
      };
      if (!resp.ok || !data.ok) {
        showToast(data.error || 'Could not update profile animation.');
        return;
      }
      if (data.user) applyServerUserSnapshot(data.user);
      await hydrateBackendState();
      showToast(animationId ? 'Profile video animation equipped!' : 'Profile video animation removed.');
    } catch {
      showToast('Network error updating profile animation.');
    }
  };

  const handleToggleShowJoinedRooms = async (show: boolean) => {
    setUserProfile((prev) => ({ ...prev, showJoinedRooms: show }));
    try {
      await apiFetch('/api/profile/privacy', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ showJoinedRooms: show }),
      });
      showToast(show ? 'Joined rooms visible on your profile.' : 'Joined rooms hidden on your profile.');
    } catch {
      showToast('Failed to update privacy setting.');
    }
  };

  const handleToggleHideLastSeen = async (hide: boolean) => {
    setUserProfile((prev) => ({ ...prev, hideLastSeen: hide }));
    try {
      const resp = await apiFetch('/api/profile/privacy', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hideLastSeen: hide }),
      });
      if (!resp.ok) {
        setUserProfile((prev) => ({ ...prev, hideLastSeen: !hide }));
        showToast('Failed to update last seen privacy.');
        return;
      }
      showToast(hide ? 'Last seen & online status hidden.' : 'Online status visible to others.');
    } catch {
      setUserProfile((prev) => ({ ...prev, hideLastSeen: !hide }));
      showToast('Failed to update privacy setting.');
    }
  };

  const handleToggleHideServerGiftNotifications = async (hide: boolean) => {
    setUserProfile((prev) => ({ ...prev, hideServerGiftNotifications: hide }));
    if (hide) {
      setServerBannerQueue([]);
    }
    try {
      const resp = await apiFetch('/api/profile/privacy', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hideServerGiftNotifications: hide }),
      });
      if (!resp.ok) {
        setUserProfile((prev) => ({ ...prev, hideServerGiftNotifications: !hide }));
        showToast('Failed to update server gift notification setting.');
        return;
      }
      showToast(
        hide
          ? 'Global server gift banners hidden (gifts & room effects remain active).'
          : 'Global server gift banners enabled.'
      );
    } catch {
      setUserProfile((prev) => ({ ...prev, hideServerGiftNotifications: !hide }));
      showToast('Failed to update server gift notification setting.');
    }
  };

  const handleToggleHideGuardList = async (hide: boolean) => {
    setUserProfile((prev) => ({ ...prev, hideGuardList: hide }));
    try {
      const resp = await apiFetch('/api/profile/privacy', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hideGuardList: hide }),
      });
      if (!resp.ok) {
        const errData = (await resp.json().catch(() => ({}))) as { error?: string };
        setUserProfile((prev) => ({ ...prev, hideGuardList: !hide }));
        showToast(errData.error || 'VIP requirement not met for hiding guard list.');
        return;
      }
      showToast(hide ? 'Your Guard List is now hidden on your profile.' : 'Your Guard List is now visible.');
    } catch {
      setUserProfile((prev) => ({ ...prev, hideGuardList: !hide }));
      showToast('Failed to update guard list privacy.');
    }
  };

  // Silent fallback background refresh for Online Members & Friends (yields when live WebSocket is healthy)
  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    const silentPresenceRefresh = () => {
      if (!active || document.visibilityState === 'hidden' || isRateLimitActive()) return;
      const now = Date.now();
      if (ogRealtime.isSocketConnected() && now - lastBgPresenceRefreshAtRef.current < 180_000) {
        return;
      }
      lastBgPresenceRefreshAtRef.current = now;
      void apiFetch('/api/users/online')
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { ok?: boolean; onlineMembers?: OnlineMemberSummary[]; totalOnlineCount?: number } | null) => {
          if (!active || !d?.ok) return;
          if (Array.isArray(d.onlineMembers)) setOnlineMembers(d.onlineMembers);
          if (typeof d.totalOnlineCount === 'number') setTotalOnlineCount(d.totalOnlineCount);
        })
        .catch(() => {});
      void apiFetch('/api/friends')
        .then((r) => (r.ok ? r.json() : null))
        .then(
          (
            fData: {
              relations?: Array<{
                id: number;
                status: string;
                direction: 'incoming' | 'outgoing';
                online?: boolean;
                lastSeenAt?: string | null;
                voiceRoomUid?: string | null;
                voiceRoomTitle?: string | null;
                voiceRoomJoinable?: boolean;
                activityStatus?: string;
                gameActivity?: FriendRecord['gameActivity'];
                createdAt?: string | null;
                updatedAt?: string | null;
                peer?: {
                  uid: string;
                  publicId?: string;
                  name: string;
                  photoUrl?: string | null;
                  equippedFrameId?: string | null;
                  vipLevel?: number;
                  role?: AccountRole;
                  isOfficialAdmin?: boolean;
                } | null;
              }>;
            } | null
          ) => {
            if (!active || !Array.isArray(fData?.relations)) return;
            const nextFriends: FriendRecord[] = [];
            for (const rel of fData.relations) {
              if (!rel.peer || rel.status !== 'accepted') continue;
              const peerPublicId = rel.peer.publicId || rel.peer.uid;
              const vRoomUid = rel.voiceRoomUid || undefined;
              const activityStatus =
                rel.activityStatus ||
                (vRoomUid
                  ? 'In Voice Room'
                  : rel.gameActivity?.gameLabel
                    ? `In ${rel.gameActivity.gameLabel}`
                    : rel.online
                      ? 'Online'
                      : 'Offline');
              nextFriends.push({
                uid: peerPublicId,
                publicId: peerPublicId,
                name: rel.peer.name,
                avatarId: peerPublicId,
                photoUrl: rel.peer.photoUrl || undefined,
                equippedFrameId: rel.peer.equippedFrameId ?? null,
                isOfficialAdmin:
                  rel.peer.isOfficialAdmin !== undefined
                    ? Boolean(rel.peer.isOfficialAdmin)
                    : isOfficialAppAdminRole(rel.peer.role),
                vipLevel: Number(rel.peer.vipLevel ?? 0),
                online: Boolean(rel.online || vRoomUid || rel.gameActivity),
                lastSeenAt: rel.lastSeenAt ?? null,
                voiceRoomUid: vRoomUid,
                voiceRoomTitle: rel.voiceRoomTitle || undefined,
                voiceRoomJoinable: rel.voiceRoomJoinable ?? Boolean(vRoomUid),
                gameActivity: rel.gameActivity ?? null,
                activityStatus,
                status: activityStatus,
                createdAt: rel.createdAt ?? null,
                updatedAt: rel.updatedAt ?? null,
              });
            }
            setFriends(nextFriends);
          }
        )
        .catch(() => {});
    };

    const intervalId = window.setInterval(silentPresenceRefresh, 90_000);
    window.addEventListener('pointerdown', primeChatAudio, { once: true });
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('pointerdown', primeChatAudio);
    };
  }, [isAuthenticated]);

  const openOgPacketShop = useCallback(() => {
    setIsRoomMinimized(true);
    setMeShopCategory('og_packet');
    setMeDefaultTab('shop');
    setActiveSection('me');
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent('og-select-og-packet-shop'));
    }, 60);
  }, []);

  const handleCreatePaymentOrder = async (
    orderType: 'vip' | 'coins' | 'grand_offer' | 'og_packet',
    packageId: string
  ) => {
    try {
      const resp = await apiFetch('/api/payments/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderType, packageId, screen: orderType }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        order?: ActivePaymentOrderPayload['order'];
        upiConfig?: ActivePaymentOrderPayload['upiConfig'];
      };
      if (!resp.ok || !data.ok || !data.order || !data.upiConfig) {
        showToast(data.error || 'Could not initiate payment order.');
        return;
      }
      setActivePaymentOrder({ order: data.order, upiConfig: data.upiConfig });
      void hydrateBackendState();
    } catch {
      showToast('Unable to connect to payment server.');
    }
  };

  const handlePurchaseGrandOffer = async (offerId: string) => {
    await handleCreatePaymentOrder('grand_offer', offerId);
  };

  const handleReopenOrderModal = (order: BackendOrderRecord) => {
    void (async () => {
      try {
        const resp = await apiFetch(
          `/api/payments/upi-config?orderId=${encodeURIComponent(order.orderId)}`
        );
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          expiresAt?: string | null;
          upiConfig?: ActivePaymentOrderPayload['upiConfig'];
        };
        if (resp.ok && data.ok && data.upiConfig) {
          setActivePaymentOrder({
            order: {
              orderId: order.orderId,
              orderType: order.orderType,
              packageId: order.packageId,
              packageName: order.packageName,
              amountInr: order.amountInr,
              originalAmountInr: (order as { originalAmountInr?: number | null }).originalAmountInr ?? null,
              discountAmountInr: (order as { discountAmountInr?: number }).discountAmountInr ?? 0,
              discountReason: (order as { discountReason?: string | null }).discountReason ?? null,
              coinsAmount: order.coinsAmount,
              baseCoinsAmount: order.baseCoinsAmount ?? undefined,
              isFirstTopupBonus: Boolean(order.isFirstTopupBonus),
              grantedVipLevel: order.grantedVipLevel,
              qrVersionId: data.upiConfig.currentVersionId ?? data.upiConfig.qrVersionId ?? order.qrVersionId ?? null,
              expiresAt: data.expiresAt ?? order.expiresAt ?? null,
              status: order.status,
              utrNumber: order.utrNumber,
            },
            upiConfig: data.upiConfig,
          });
        } else {
          showToast(data.error || 'This payment session is no longer active.');
        }
      } catch {
        showToast('Could not load UPI QR details for this order.');
      }
    })();
  };

  const handleBuyCoins = async (packageId: string): Promise<{ ok: boolean; message: string }> => {
    await handleCreatePaymentOrder('coins', packageId);
    return {
      ok: false,
      message: 'Scan the official UPI QR and submit your UTR for Admin approval.',
    };
  };

  const handleBuyVip = async (planId: string): Promise<{ ok: boolean; message: string }> => {
    await handleCreatePaymentOrder('vip', planId);
    return {
      ok: false,
      message: 'Scan the official UPI QR and submit your UTR. VIP activates only after Admin approval.',
    };
  };

  const handleBuyShopItem = (item: ShopItem) => {
    if (
      coins < item.priceCoins ||
      (item.category !== 'token' && item.category !== 'ring' && ownedItemIds.includes(item.id))
    ) {
      return;
    }
    void (async () => {
      try {
        const resp = await apiFetch('/api/shop/buy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            itemId: item.id,
            category: item.category,
            priceCoins: item.priceCoins,
            durationDays: item.durationDays,
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          user?: Parameters<typeof applyServerUserSnapshot>[0];
          inventory?: Array<{
            itemId: string;
            quantity?: number;
            expiresAt?: string | null;
            cpUsesRemaining?: number;
            cpConsumedCount?: number;
          }>;
        };
        if (!resp.ok || !data.ok) {
          showToast(data.error || 'Shop purchase failed.');
          return;
        }
        if (data.user) applyServerUserSnapshot(data.user);
        setOwnedItemIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
        if (Array.isArray(data.inventory)) {
          const cpMap: Record<string, number> = {};
          const qtyMap: Record<string, number> = {};
          for (const row of data.inventory) {
            cpMap[row.itemId] =
              Number(row.cpConsumedCount ?? 0) > 0 ? 0 : Number(row.cpUsesRemaining ?? 1);
            qtyMap[row.itemId] = Math.max(1, Number(row.quantity ?? 1));
          }
          setRingCpRemainingById(cpMap);
          setTokenQtyById(qtyMap);
        } else if (item.category === 'ring') {
          setRingCpRemainingById((prev) => ({ ...prev, [item.id]: 1 }));
        } else if (item.category === 'token') {
          setTokenQtyById((prev) => ({ ...prev, [item.id]: (prev[item.id] ?? 0) + 1 }));
        }
        if (item.durationDays) {
          setOwnedItemExpiries((prev) => ({
            ...prev,
            [item.id]: Date.now() + item.durationDays! * 86_400_000,
          }));
        }
        if (item.category !== 'ring' && item.category !== 'token') {
          await apiFetch('/api/shop/equip', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ category: item.category, itemId: item.id }),
          }).catch(() => {});
          setEquippedItems((prev) => ({ ...prev, [item.category]: item.id }));
        }
        soundFx.playVictory();
        void hydrateBackendState();
      } catch {
        showToast('Network error purchasing shop item.');
      }
    })();
  };

  const handleEquipShopItem = (item: ShopItem) => {
    if (!ownedItemIds.includes(item.id)) return;
    const isCurrentlyEquipped = equippedItems[item.category] === item.id;
    const nextItemId = isCurrentlyEquipped ? null : item.id;
    void (async () => {
      try {
        const resp = await apiFetch('/api/shop/equip', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ category: item.category, itemId: nextItemId }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          user?: Parameters<typeof applyServerUserSnapshot>[0];
        };
        if (!resp.ok || !data.ok) {
          showToast(data.error || 'Cannot update equipped item.');
          return;
        }
        if (data.user) applyServerUserSnapshot(data.user);
        setEquippedItems((prev) => {
          const next = { ...prev };
          if (nextItemId) {
            next[item.category] = nextItemId;
          } else {
            delete next[item.category];
          }
          return next;
        });
        if (item.category === 'frame') {
          setUserProfile((prev) => ({ ...prev, equippedFrameId: nextItemId }));
        }
        soundFx.playMove();
      } catch {
        showToast('Network error updating equipped item.');
      }
    })();
  };

  if (isCheckingSession) {
    return (
      <div className="relative flex min-h-[100dvh] w-full items-center justify-center overflow-x-clip bg-gradient-to-b from-[#1E132B] via-[#130F1B] to-[#0B0912] p-4 text-slate-100">
        <AmbientCanvas ambiance="saffron" energy={0.3} />
        <div className="relative z-10 flex max-w-sm flex-col items-center gap-3 rounded-2xl border border-purple-400/20 bg-[#161024]/90 px-8 py-6 text-center backdrop-blur-md">
          {sessionError ? (
            <>
              <p className="text-sm font-bold text-rose-300">Session Verification Failed</p>
              <p className="text-xs text-slate-300">{sessionError}</p>
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSessionRetryNonce((n) => n + 1)}
                  className="rounded-xl bg-gradient-to-r from-cyan-500 to-purple-500 px-4 py-2 text-xs font-extrabold text-white"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-white/15"
                >
                  Sign Out
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-cyan-400 border-t-transparent" />
              <p className="text-xs font-semibold tracking-wide text-slate-300">
                Verifying OG VELOCITY session...
              </p>
            </>
          )}
        </div>
      </div>
    );
  }

  if (accountBanLock) {
    const expiryLabel = accountBanLock.isPermanent || !accountBanLock.expiresAt
      ? 'Permanent Suspension'
      : new Date(accountBanLock.expiresAt).toLocaleString(undefined, {
          dateStyle: 'medium',
          timeStyle: 'short',
        });
    const durationLabel = accountBanLock.isPermanent
      ? 'Permanent'
      : accountBanLock.durationDays
        ? `${accountBanLock.durationDays} ${accountBanLock.durationDays === 1 ? 'Day' : 'Days'}`
        : 'Temporary';
    return (
      <div className="relative flex min-h-[100dvh] w-full items-center justify-center overflow-x-clip bg-gradient-to-b from-[#1A0D1E] via-[#120A1A] to-[#08060F] p-4 text-slate-100 sm:p-5">
        <AmbientCanvas ambiance="saffron" energy={0.2} />
        <div className="relative z-10 w-full max-w-md rounded-3xl border border-rose-500/45 bg-[#120B1F]/95 p-7 text-center shadow-[0_24px_70px_rgba(244,63,94,0.28)] backdrop-blur-xl">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-rose-400/45 bg-rose-500/20 text-rose-300 shadow-[0_0_24px_rgba(244,63,94,0.35)]">
            <ShieldAlert className="h-9 w-9" />
          </div>
          <p className="text-[11px] font-black tracking-[0.2em] text-rose-400 uppercase">
            OG VELOCITY SECURITY
          </p>
          <h1 className="font-display mt-1.5 text-2xl font-black text-white">
            Account Suspended
          </h1>
          <p className="mt-2 rounded-xl border border-rose-400/30 bg-rose-500/15 px-3.5 py-2 text-sm font-bold text-rose-200">
            This account has been banned
          </p>

          <div className="mt-5 space-y-2.5 rounded-2xl border border-white/10 bg-black/45 p-4 text-left text-xs">
            <div className="flex items-start justify-between gap-3">
              <span className="shrink-0 font-semibold text-slate-400">Reason</span>
              <span className="text-right font-bold text-white">{accountBanLock.reason}</span>
            </div>
            <div className="h-px bg-white/10" />
            <div className="flex items-center justify-between gap-3">
              <span className="font-semibold text-slate-400">Duration</span>
              <span className="font-bold text-amber-300">{durationLabel}</span>
            </div>
            <div className="h-px bg-white/10" />
            <div className="flex items-center justify-between gap-3">
              <span className="font-semibold text-slate-400">Access Restores</span>
              <span className="font-mono-tabular font-bold text-cyan-200">{expiryLabel}</span>
            </div>
          </div>

          <p className="mt-4 text-[11px] leading-relaxed text-slate-400">
            Voice rooms, chats, games, shop purchases, and profile actions are disabled while this suspension is active.
          </p>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="mt-6 w-full rounded-2xl border border-white/15 bg-white/10 py-3 text-xs font-extrabold text-white transition hover:bg-white/20"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="relative min-h-[100dvh] w-full overflow-x-clip bg-gradient-to-b from-[#1E132B] via-[#130F1B] to-[#0B0912] text-slate-100">
        <AmbientCanvas ambiance="saffron" energy={0.35} />
        <div className="relative z-10">
          <AuthScreen
            onLogin={handleLogin}
            onVerifyFirebaseUser={handleVerifyFirebaseUser}
            initialError={authError}
            onClearError={() => setAuthError(null)}
          />
        </div>
      </div>
    );
  }

  // Mandatory Profile Setup gate for newly registered or incomplete Google/social accounts
  if (!profileCompleted) {
    return (
      <ProfileSetupScreen
        authToken={authToken}
        email={userProfile.email || (verifiedEmail?.includes('@') ? verifiedEmail : null)}
        publicId={userProfile.publicId || userProfile.uid}
        handle={userProfile.handle}
        initialName={userProfile.name}
        initialPhotoUrl={userProfile.photoUrl ?? null}
        initialGender={userProfile.gender}
        initialAge={userProfile.age}
        onComplete={(updatedUser) => {
          applyServerUserSnapshot(updatedUser as Parameters<typeof applyServerUserSnapshot>[0]);
          setProfileCompleted(true);
          setActiveSection('home');
          showToast('Profile setup complete! Welcome to OG VELOCITY.');
        }}
        onSwitchAccount={() => void handleLogout()}
      />
    );
  }

  if (isAdminRoute && ADMIN_PANEL_ACCESS_ROLES.has(userRole)) {
    return (
      <div className="relative min-h-[100dvh] w-full overflow-x-clip bg-[#F6F4FF] text-slate-900 dark:bg-gradient-to-b dark:from-[#10142A] dark:via-[#0D1021] dark:to-[#090B17] dark:text-slate-100">
        <Suspense
          fallback={
            <div className="flex min-h-[100dvh] items-center justify-center text-xs font-bold text-slate-600 dark:text-slate-300">
              Loading Admin Portal...
            </div>
          }
        >
          <AdminPanel
            authToken={authToken}
            currentUserRole={userRole}
            currentUserEmail={verifiedEmail}
            onExitAdmin={exitAdminConsole}
            onRefreshApp={() => void hydrateBackendState()}
            onShopItemsChanged={() => void hydrateBackendState()}
            onCustomGiftsChanged={() => void hydrateBackendState()}
          />
        </Suspense>
      </div>
    );
  }

  if (appConfig?.maintenanceMode && !ADMIN_PANEL_ACCESS_ROLES.has(userRole)) {
    return (
      <div className="relative flex min-h-[100dvh] w-full items-center justify-center overflow-x-clip bg-[#F6F4FF] p-4 text-slate-900 dark:bg-gradient-to-b dark:from-[#12152E] dark:via-[#0D1021] dark:to-[#090B17] dark:text-slate-100 sm:p-6">
        <AmbientCanvas ambiance="saffron" energy={0.25} />
        <div className="relative z-10 max-w-md rounded-3xl border border-violet-200 bg-white/95 p-7 text-center shadow-2xl backdrop-blur-md dark:border-amber-400/35 dark:bg-[#161936]/90">
          <h1 className="font-display text-xl font-black text-violet-700 dark:text-amber-300">
            {appConfig.appName || 'OG VELOCITY'} Maintenance
          </h1>
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-200">
            {appConfig.maintenanceMessage || 'Scheduled maintenance is in progress. Please check back shortly.'}
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-5 rounded-xl border border-slate-200 bg-slate-100 px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-200 dark:border-white/15 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/15"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const activeThemePalette = appTheme ? appTheme.dark : null;

  return (
    <div
      style={
        activeThemePalette
          ? {
              background: activeThemePalette.bgGradient,
              color: activeThemePalette.textPrimary,
            }
          : undefined
      }
      className="relative min-h-[100dvh] w-full overflow-x-clip bg-[var(--ogv-bg)] text-[var(--ogv-text)] transition-colors"
    >
      <AmbientCanvas ambiance={activeRoom?.ambiance ?? 'saffron'} energy={0.42} />

      <div className="relative z-10 flex min-h-[100dvh] w-full flex-col">
        {!isOnline && (
          <div className="sticky top-0 z-[75] flex items-center justify-center gap-2 border-b border-amber-400/35 bg-amber-950/90 px-4 pt-[max(0.375rem,env(safe-area-inset-top))] pb-1.5 text-[11px] font-bold text-amber-200 backdrop-blur-md">
            <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span>You are offline — reconnecting automatically when network returns.</span>
          </div>
        )}
        {appNotice && (
          <div
            className={`pointer-events-none fixed inset-x-3 z-[70] mx-auto max-w-md ${
              activeRoomId
                ? 'bottom-[calc(5.25rem+env(safe-area-inset-bottom))]'
                : 'top-[max(0.75rem,env(safe-area-inset-top))]'
            }`}
          >
            <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-2xl border border-cyan-400/40 bg-[#0D1526]/95 px-4 py-2.5 text-xs font-semibold text-white shadow-xl backdrop-blur-md">
              <span>{appNotice}</span>
              <button
                type="button"
                onClick={() => setAppNotice(null)}
                className="rounded-full p-0.5 text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Global Incoming Multiplayer Game Invitation Modal */}
        {incomingGameInvite && (
          <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/70 p-4 backdrop-blur-md">
            <div className="w-full max-w-sm rounded-3xl border border-cyan-400/45 bg-gradient-to-b from-[#1A1330] via-[#130E24] to-[#0B0916] p-5 text-white shadow-[0_24px_70px_rgba(34,211,238,0.28)]">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-black tracking-wider text-cyan-300 uppercase">
                  <Gamepad2 className="h-4 w-4" />
                  <span>Multiplayer Game Invite</span>
                </div>
                <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-black text-amber-300">
                  <Trophy className="h-3 w-3" />
                  +170 PTS
                </span>
              </div>

              <div className="mt-4 flex items-center gap-3 rounded-2xl border border-white/10 bg-black/35 p-3">
                {incomingGameInvite.inviterPhotoUrl ? (
                  <img
                    src={incomingGameInvite.inviterPhotoUrl}
                    alt={incomingGameInvite.inviterName}
                    className="h-12 w-12 shrink-0 rounded-full border-2 border-cyan-400/70 object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-cyan-400/70 bg-gradient-to-br from-purple-600 to-cyan-500 text-base font-black text-white">
                    {incomingGameInvite.inviterName.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-extrabold text-white">
                    {incomingGameInvite.inviterName}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-300">
                    invited you to play{' '}
                    <span className="font-black text-cyan-300">
                      {incomingGameInvite.gameType === 'chess'
                        ? 'Multiplayer Chess'
                        : incomingGameInvite.gameType === 'carrom'
                          ? 'Carrom Disc Pool'
                          : incomingGameInvite.gameType === 'pool'
                            ? '8-Ball Pool'
                            : 'Ludo King'}
                    </span>
                  </div>
                </div>
              </div>

              <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
                The match starts automatically only after you accept and enter the game board.
              </p>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    ogRealtime.send({
                      type: 'game:invite-decline',
                      inviteId: incomingGameInvite.inviteId,
                    });
                    setIncomingGameInvite(null);
                  }}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 py-2.5 text-xs font-extrabold text-rose-200 transition hover:bg-rose-500/25"
                >
                  <X className="h-4 w-4" />
                  <span>Decline</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const inv = incomingGameInvite;
                    setIncomingGameInvite(null);
                    setActiveRoomId(null);
                    setActiveSection('home');
                    setPendingGameInvite({
                      gameId: inv.gameType,
                      matchCode: inv.matchId,
                      inviteId: inv.inviteId,
                      nonce: Date.now(),
                    });
                    soundFx.playVictory();
                  }}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-4 py-2.5 text-xs font-black text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:brightness-110"
                >
                  <Check className="h-4 w-4 stroke-[3]" />
                  <span>Accept &amp; Join</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Unified Server Notification Banner Queue (Gift Server + OG Packet + VIP 7-18 FIFO) */}
        {!userProfile.hideServerGiftNotifications && currentServerBanner ? (
          <ServerNotificationBanner
            item={currentServerBanner}
            currentRoomId={activeRoom?.id || null}
            onJoinRoom={(roomId) => {
              if (currentServerBanner.kind === 'vip_level_up') return;
              const targetCode =
                currentServerBanner.kind === 'gift'
                  ? currentServerBanner.payload.roomCode || currentServerBanner.payload.roomId || roomId
                  : currentServerBanner.payload.roomCode || currentServerBanner.payload.roomId || roomId;
              setServerBannerQueue((prev) => prev.slice(1));
              void openRoomByIdOrLink(targetCode);
            }}
            onViewProfile={(publicId) => {
              setServerBannerQueue((prev) => prev.slice(1));
              inspectUserById(publicId);
            }}
            onDismiss={() => setServerBannerQueue((prev) => prev.slice(1))}
          />
        ) : null}

        {officialBroadcastBanner && (
          <div className="pointer-events-none fixed inset-x-2.5 top-[calc(3.5rem+env(safe-area-inset-top))] z-[85] mx-auto max-w-xl sm:inset-x-3">
            <div className="pointer-events-auto flex items-start justify-between gap-2.5 rounded-2xl border border-amber-300/75 bg-gradient-to-r from-[#1A1205]/95 via-[#241908]/95 to-[#0D1324]/95 px-3.5 py-2.5 shadow-[0_10px_32px_rgba(245,158,11,0.38)] backdrop-blur-md">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-extrabold text-amber-200">
                    {officialBroadcastBanner.senderName}
                  </span>
                  {officialBroadcastBanner.senderIsOfficial && (
                    <OfficialBadge size="xs" showBrand />
                  )}
                  <span className="rounded-full bg-amber-400/20 px-1.5 py-[1px] text-[9px] font-bold text-amber-200 uppercase">
                    {officialBroadcastBanner.type === 'event'
                      ? 'Official Event'
                      : officialBroadcastBanner.type === 'system'
                        ? 'System Notice'
                        : 'Official Broadcast'}
                  </span>
                </div>
                <div className="mt-1 text-xs font-extrabold text-white">
                  {officialBroadcastBanner.title}
                </div>
                {officialBroadcastBanner.body && (
                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-amber-100/90">
                    {officialBroadcastBanner.body}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setOfficialBroadcastBanner(null)}
                aria-label="Dismiss official broadcast"
                className="shrink-0 rounded-full p-1 text-amber-200/80 hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <main
          className={
            activeSection === 'rooms' && activeRoom
              ? 'w-full flex-1'
              : `mx-auto w-full max-w-xl flex-1 px-2.5 pt-[max(0.65rem,env(safe-area-inset-top))] sm:px-4 sm:pt-4 ${
                  isInternalFullScreen
                    ? 'pb-[max(1rem,env(safe-area-inset-bottom))]'
                    : 'pb-[calc(5.25rem+env(safe-area-inset-bottom))]'
                }`
          }
        >
          {activeSection === 'home' && (
            <HomeHub
              userProfile={userProfile}
              userRole={userRole}
              notifications={notifications}
              authToken={authToken}
              coins={coins}
              charm={charm}
              vipLevel={effectiveVipLevel}
              vipGrowth={vipGrowth}
              vipLabel={vipLabel}
              userGiftsGivenCoins={userGiftsGivenCoins}
              dailyLoginClaimed={dailyLoginClaimed}
              ownedItemIds={ownedItemIds}
              ownedItemExpiries={ownedItemExpiries}
              equippedItems={equippedItems}
              dailyTasks={dailyTasks}
              tasksMeta={tasksMeta}
              claimedTaskChests={claimedTaskChests}
              friends={friends}
              rooms={rooms}
              homeBanners={homeBanners}
              grandOffers={grandOffers}
              events={events}
              onlineMembers={onlineMembers}
              recentExitedAtByRoomId={recentExitedAtByRoomId}
              totalOnlineCount={totalOnlineCount}
              onJoinEvent={handleJoinEvent}
              onClaimEvent={handleClaimEvent}
              onPurchaseGrandOffer={handlePurchaseGrandOffer}
              onOpenMe={() => {
                setMeDefaultTab('profile');
                setActiveSection('me');
              }}
              onOpenVipModal={() => setShowVipPrivilegesModal(true)}
              onOpenTopUp={() => {
                setMeDefaultTab('topup');
                setActiveSection('me');
              }}
              onOpenOfferShop={() => {
                setMeDefaultTab('offers');
                setActiveSection('me');
              }}
              onOpenShop={() => {
                setMeShopCategory('ring');
                setMeDefaultTab('shop');
                setActiveSection('me');
              }}
              onOpenCpLife={() => {
                setMeDefaultTab('cp');
                setActiveSection('me');
              }}
              onOpenAdmin={openAdminConsole}
              onMarkNotificationsRead={handleMarkNotificationsRead}
              onBuyShopItem={handleBuyShopItem}
              onEquipShopItem={handleEquipShopItem}
              onJoinRoom={(roomId) => {
                if (handleSelectRoom(roomId)) {
                  setActiveSection('rooms');
                }
              }}
              onSeeAllRooms={() => {
                if (activeRoomId) {
                  handleExitRoom();
                } else {
                  setClosedRoomNotice(null);
                  setRoomUrlParam(null);
                  setActiveRoomId(null);
                }
                setActiveSection('rooms');
              }}
              onClaimTask={handleClaimTask}
              onClaimTaskChest={handleClaimTaskChest}
              onRefreshTasks={handleRefreshTasks}
              onBannerNotice={showToast}
              onAddFriendByUid={handleAddFriendByUid}
              onInviteFriendToGame={handleInviteFriendToGame}
              onJoinFriendGame={(gameActivity) => {
                setPendingGameInvite({
                  gameId: gameActivity.gameType,
                  matchCode: gameActivity.matchCode || gameActivity.matchId,
                  nonce: Date.now(),
                });
                setActiveSection('home');
                window.setTimeout(() => {
                  window.dispatchEvent(
                    new CustomEvent('og-join-game-invite', {
                      detail: {
                        gameId: gameActivity.gameType,
                        matchCode: gameActivity.matchCode || gameActivity.matchId,
                      },
                    })
                  );
                }, 80);
              }}
              pendingGameInvite={pendingGameInvite}
              onConsumePendingGameInvite={() => setPendingGameInvite(null)}
              onEarnCoins={() => {
                void hydrateBackendState();
              }}
              onInspectUser={inspectUserProfile}
              onInspectUserById={inspectUserById}
              onInternalFullScreenChange={setIsInternalFullScreen}
            />
          )}

          {activeSection === 'rooms' && (
            <Suspense
              fallback={
                <div className="flex min-h-[60dvh] items-center justify-center text-xs font-bold text-slate-300">
                  Loading Voice Room...
                </div>
              }
            >
              <VoiceRoomStage
              authToken={authToken}
              rooms={rooms}
              activeRoom={isRoomMinimized ? null : activeRoom}
              liveRoomContributions={activeRoom ? roomContributionsByRoom[activeRoom.id] ?? null : null}
              closedRoomNotice={closedRoomNotice}
              onDismissClosedRoomNotice={handleDismissClosedRoomNotice}
              onReopenRoom={handleReopenRoom}
              isAppAdmin={ADMIN_ROLES.has(userRole)}
              userRole={userRole}
              userCustomTitle={userProfile.customTitle ?? null}
              shopItems={shopItems}
              userUid={userProfile.publicId || userProfile.uid}
              userInternalUid={userProfile.uid}
              userName={userProfile.name}
              userPhotoUrl={userProfile.photoUrl}
              coins={coins}
              charm={charm}
              vipLevel={effectiveVipLevel}
              userVipStatus={vipStatus}
              hasCreatedRoom={hasCreatedRoom}
              roomTasks={roomTasks}
              gifts={allGifts}
              userSeatIndex={userSeatIndex}
              isMicMuted={isMicMuted}
              isLiveMicActive={isLiveMicActive}
              speakerEnabled={speakerEnabled}
              equippedBubbleColor={equippedBubbleColor}
              equippedBubbleId={equippedItems.bubble}
              equippedFrameId={equippedFrameId}
              equippedSeatEffect={equippedSeatEffect}
              ownedItemIds={ownedItemIds}
              ownedItemExpiries={ownedItemExpiries}
              tokenQtyById={tokenQtyById}
              vipEntryBanner={vipEntryBanner}
              outgoingPendingFriendUids={outgoingPendingFriendUids}
              userMusicTracks={userMusicTracks}
              onOpenMusicLibrary={() => setShowMusicLibraryModal(true)}
              onToggleMicRequestMode={(roomId, enabled) => {
                ogRealtime.send({ type: 'room:mic-request-mode', roomId, enabled });
              }}
              onSendMicRequest={(roomId, seatIndex) => {
                ogRealtime.send({ type: 'room:mic-request-send', roomId, seatIndex });
              }}
              onCancelMicRequest={(roomId) => {
                ogRealtime.send({ type: 'room:mic-request-cancel', roomId });
              }}
              onRespondMicRequest={(roomId, payload) => {
                ogRealtime.send({ type: 'room:mic-request-respond', roomId, ...payload });
              }}
              roomVideoSync={roomVideoSync && roomVideoSync.roomId === activeRoom?.id ? roomVideoSync : null}
              relAdvEventTick={relAdvEventTick}
              roomChestEventTick={roomChestEventTick}
              onSyncServerUser={(srvUser) => {
                applyServerUserSnapshot(srvUser as Parameters<typeof applyServerUserSnapshot>[0]);
              }}
              onRefreshUserAccount={() => {
                if (authTokenRef.current) {
                  void hydrateBackendState();
                }
              }}
              incomingSeatInvite={incomingSeatInvite}
              onDismissIncomingSeatInvite={() => setIncomingSeatInvite(null)}
              onSendSeatInvite={(roomId, targetUid, seatIndex) => {
                ogRealtime.send({ type: 'room:seat-invite', roomId, targetUid, seatIndex });
              }}
              onRespondSeatInvite={(inviteId, accept) => {
                ogRealtime.send({
                  type: 'room:seat-invite-respond',
                  inviteId,
                  accept,
                  isMuted: isMicMutedRef.current,
                });
                setIncomingSeatInvite(null);
              }}
              onToggleLiftUser={(roomId, targetUid, lift) => {
                ogRealtime.send({
                  type: lift ? 'room:seat-lift-up' : 'room:seat-lift-down',
                  roomId,
                  targetUid,
                });
              }}
              onOpenVipModal={() => setShowVipPrivilegesModal(true)}
              onSyncVideoRoom={(payload) => {
                ogRealtime.send({ type: 'room:video-sync', ...payload });
              }}
              onDismissVipEntry={() => setVipEntryBanner(null)}
              onOpenRingShop={() => {
                setMeShopCategory('ring');
                setMeDefaultTab('shop');
                setActiveSection('me');
              }}
              onOpenOgPacketShop={openOgPacketShop}
              onSelectRoom={handleSelectRoom}
              onMinimizeRoom={() => setIsRoomMinimized(true)}
              onExitRoom={handleExitRoom}
              onOpenCreateRoom={() => setIsCreateModalOpen(true)}
              onJumpToMyRoom={() => {
                const myRoom = rooms.find(
                  (r) => r.isUserCreated || r.ownerUid === userProfile.uid || r.ownerUid === userProfile.publicId
                );
                if (myRoom && handleSelectRoom(myRoom.id)) {
                  setActiveSection('rooms');
                }
              }}
              onToggleRoomMember={handleToggleRoomMember}
              onJoinRoomMembership={handleJoinRoomMembership}
              onUnjoinRoomMembership={handleUnjoinRoomMembership}
              onUpdateRoomSettings={handleUpdateRoomSettings}
              onToggleCoOwner={handleToggleCoOwner}
              onToggleAdmin={handleToggleAdmin}
              onKickUser={handleKickUser}
              recentExitedAtByRoomId={recentExitedAtByRoomId}
              roomHighLevelBenefits={roomHighLevelBenefits}
              roomLevelConfigs={roomLevelConfigs}
              animatedSeatStyles={animatedSeatStyles}
              curatedRoomBackgrounds={curatedRoomBackgrounds}
              roomLevelUpEvent={roomLevelUpEvent}
              onDismissRoomLevelUp={() => setRoomLevelUpEvent(null)}
              roomEntryEffectQueue={roomEntryEffectQueue}
              onDismissRoomEntryEffect={() => setRoomEntryEffectQueue((prev) => prev.slice(1))}
              onOgRainCompleted={(summary) => setOgRainCompletedSummary(summary)}
              onLiftUserToSeat={handleLiftUserToSeat}
              onToggleMuteByUid={handleToggleMuteByUid}
              onAddFriendByUid={handleAddFriendByUid}
              onJoinSeat={handleJoinSeat}
              onLeaveSeat={handleLeaveSeat}
              onToggleMicMute={() => {
                const next = !isMicMutedRef.current;
                const roomIdNow = activeRoomIdRef.current;
                const seatIdxNow = userSeatIndexRef.current;
                const seatedNow = seatIdxNow !== null;
                isMicMutedRef.current = next;
                setIsMicMuted(next);
                if (roomIdNow) {
                  pendingMuteOpRef.current = { roomId: roomIdNow, isMuted: next, atMs: Date.now() };
                  setRooms((prev) =>
                    prev.map((room) =>
                      room.id === roomIdNow
                        ? {
                            ...room,
                            seats: room.seats.map((seat) =>
                              seat.isUser
                                ? { ...seat, isMuted: next, isSpeaking: next ? false : seat.isSpeaking }
                                : seat
                            ),
                          }
                        : room
                    )
                  );
                }
                if (seatedNow && roomIdNow && seatIdxNow !== null) {
                  const liveSelf = userProfileRef.current;
                  void syncVoiceRoomSeatToFirestore({
                    roomId: roomIdNow,
                    seatIndex: seatIdxNow,
                    occupant: {
                      publicId: liveSelf.publicId,
                      name: liveSelf.name,
                      photoUrl: liveSelf.photoUrl,
                      vipLevel: effectiveVipLevelRef.current,
                      isMuted: next,
                    },
                  });
                  ogRealtime.setMicMuted(next);
                  if (!next) {
                    void ogRealtime.unlockAudioPlayback();
                    const diag = ogRealtime.getDiagnostics();
                    const isLiveKitConnected =
                      diag.voiceTransportProvider === 'livekit' && diag.livekitState === 'connected';
                    if (!isLiveKitConnected && !ogRealtime.isLocalMicLive()) {
                      void ogRealtime
                        .enableMicAndBroadcast(roomIdNow, roomParticipantUidsRef.current)
                        .then((stream) => {
                          setIsLiveMicActive(
                            Boolean(
                              userSeatIndexRef.current !== null &&
                                !isMicMutedRef.current &&
                                (stream || ogRealtime.isLocalMicLive())
                            )
                          );
                        });
                    } else {
                      setIsLiveMicActive(ogRealtime.isLocalMicLive());
                    }
                  } else {
                    setIsLiveMicActive(false);
                  }
                } else {
                  setIsLiveMicActive(false);
                  if (roomIdNow) {
                    ogRealtime.send({ type: 'room:mute', isMuted: next });
                  }
                }
              }}
              onToggleSpeaker={handleToggleSpeaker}
              voiceAudioBlocked={voiceAudioBlocked}
              onUnlockVoiceAudio={() => void ogRealtime.unlockAudioPlayback()}
              voiceSpeakerVolume={voiceSpeakerVolume}
              onChangeVoiceSpeakerVolume={setVoiceSpeakerVolume}
              onToggleLockSeat={handleToggleLockSeat}
              onToggleMuteSeat={handleToggleMuteSeat}
              onToggleMuteEmptySeat={handleToggleMuteEmptySeat}
              onOpenTopUp={() => {
                setIsRoomMinimized(true);
                setMeDefaultTab('topup');
                setActiveSection('me');
              }}
              onSendMessage={handleSendMessage}
              onDeleteRoomMessage={handleDeleteRoomMessage}
              onSyncRoomMusic={handleSyncRoomMusic}
              onSendEmote={handleSendEmote}
              emotesCatalog={emotesCatalog}
              friends={friends}
              giftAnimationsEnabled={giftAnimationsEnabled}
              onToggleGiftAnimations={() => setGiftAnimationsEnabled((v) => !v)}
              onInviteFriendToRoom={handleInviteFriendToRoom}
              onSendGift={handleSendGift}
              onClaimRoomTask={handleClaimRoomTask}
              onInspectUser={inspectUserProfile}
              onMessageUser={handleMessageUser}
              onSendBackMessage={handleSendBackMessage}
              onProposeCp={handleProposeCp}
              onTogglePkActive={handleTogglePkActive}
              onSetPkConfig={handleSetPkConfig}
              onStartPk={handleStartPk}
              onEndPk={handleEndPk}
              onClosePk={handleClosePk}
              onJoinPkTeam={handleJoinPkTeam}
              onVotePkTeam={handleVotePkTeam}
              onReportUser={handleReportContent}
            />
            </Suspense>
          )}

          {activeSection === 'chat' && (
            <Suspense
              fallback={
                <div className="flex min-h-[50dvh] items-center justify-center text-xs font-bold text-slate-300">
                  Loading Chats...
                </div>
              }
            >
              <ChatSection
              threads={chatThreads}
              coins={coins}
              gifts={allGifts}
              userProfile={userProfile}
              currentUserUid={userProfile.publicId || userProfile.uid}
              authToken={authToken}
              emotesCatalog={emotesCatalog}
              blockedUsers={blockedUsers}
              nicknamesByUid={nicknamesByUid}
              onSetNickname={handleSetNickname}
              onRemoveGuardRelationship={handleRemoveGuardRelationship}
              equippedBubbleColor={equippedBubbleColor}
              equippedBubbleId={equippedItems.bubble}
              pendingFriendRequests={pendingFriendRequests}
              outgoingPendingFriendUids={outgoingPendingFriendUids}
              sharedMoments={sharedMoments}
              onSelectThread={handleSelectChatThread}
              onSendChatMessage={handleSendChatMessage}
              onSendVoiceMessage={handleSendVoiceMessage}
              onDeleteMessage={handleDeleteDmMessage}
              onTypingChange={handleDmTypingChange}
              onSendGift={handleSendGift}
              onJoinFriendVoiceRoom={handleJoinFriendVoiceRoom}
              onJoinGameMatch={(gameId, matchCode) => {
                setPendingGameInvite({ gameId, matchCode, nonce: Date.now() });
                setActiveSection('home');
                window.setTimeout(() => {
                  window.dispatchEvent(
                    new CustomEvent('og-join-game-invite', { detail: { gameId, matchCode } })
                  );
                }, 90);
              }}
              onAddFriendByUid={handleAddFriendByUid}
              onCancelFriendRequest={handleCancelFriendRequest}
              onRespondFriendRequest={handleRespondFriendRequest}
              onUnfriendUser={handleUnfriendUser}
              onBlockUser={handleBlockUser}
              onUnblockUser={handleUnblockUser}
              onLoadOlderMessages={handleLoadOlderMessages}
              hasMoreMessagesByUid={hasMoreMessagesByUid}
              onInspectUserById={inspectUserById}
              friends={friends}
              onOpenMoment={(momentId) => {
                setHighlightMomentId(momentId);
                setActiveSection('discover');
              }}
              onRefreshState={() => void hydrateBackendState()}
              onNotify={showToast}
              activePeerUid={activeChatPeer?.uid ?? null}
              activePeerNonce={activeChatPeer?.nonce ?? 0}
              onActiveConversationChange={setIsChatConversationOpen}
              onOpenShop={openOgPacketShop}
              onRespondCpRequest={handleRespondCpRequest}
              onReportUser={(uid, _name, reason) => handleReportContent('user', uid, reason)}
              onOpenFamily={(tab) => {
                window.history.pushState({ ogvFamilyOverlay: true }, '');
                setFamilyOverlay({ tab: tab || 'profile' });
              }}
            />
            </Suspense>
          )}

          {activeSection === 'discover' && (
            <Suspense
              fallback={
                <div className="flex min-h-[50dvh] items-center justify-center text-xs font-bold text-slate-300">
                  Loading Discover...
                </div>
              }
            >
              <DiscoverSection
              moments={moments}
              rooms={rooms}
              friends={friends}
              ownedItemIds={ownedItemIds}
              ringCpRemainingById={ringCpRemainingById}
              shopItems={shopItems}
              events={events}
              authToken={authToken}
              currentUserUid={userProfile.uid}
              currentUserPublicId={userProfile.publicId}
              userProfile={userProfile}
              vipLevel={effectiveVipLevel}
              vipStatus={vipStatus}
              gifts={allGifts}
              coins={coins}
              highlightMomentId={highlightMomentId}
              onClearHighlightMoment={() => setHighlightMomentId(null)}
              onToggleLikeMoment={handleToggleLikeMoment}
              onDeleteMoment={handleDeleteMoment}
              onAddMoment={handleAddMoment}
              onInspectUser={inspectUserProfile}
              onInspectUserById={(targetUid) => void inspectUserById(targetUid)}
              onProposeCp={handleProposeCp}
              onOpenRingShop={() => {
                setMeDefaultTab('shop');
                setActiveSection('me');
              }}
              onRewardsUpdated={() => {
                void hydrateBackendState();
              }}
              onJoinRoom={(roomId) => {
                if (handleSelectRoom(roomId)) {
                  setActiveSection('rooms');
                }
              }}
              onJoinEvent={handleJoinEvent}
              onClaimEvent={handleClaimEvent}
              onReportContent={handleReportContent}
              onClaimGiftPack={() => {
                setActiveSection('home');
                showToast('Complete Daily Tasks on Home to earn verified coins.');
              }}
              onFullScreenChange={setIsInternalFullScreen}
            />
            </Suspense>
          )}

          {activeSection === 'me' && (
            <Suspense
              fallback={
                <div className="flex min-h-[50dvh] items-center justify-center text-xs font-bold text-slate-300">
                  Loading Profile &amp; Shop...
                </div>
              }
            >
              <MeProfileShop
              key={`me-${meDefaultTab}`}
              authToken={authToken}
              userProfile={userProfile}
              coins={coins}
              charm={charm}
              vipGrowth={vipGrowth}
              vipLevel={effectiveVipLevel}
              vipEarnedLevel={vipEarnedLevel}
              vipStatus={vipStatus}
              vipLabel={vipLabel}
              vipExpiresAt={vipExpiresAt}
              vipGraceEndsAt={vipGraceEndsAt}
              vipNextDecayAt={vipNextDecayAt}
              vipInGracePeriod={vipInGracePeriod}
              vipGraceDays={vipGraceDays}
              vipDecayConfig={vipDecayConfig}
              vipPointLedger={vipPointLedger}
              vipSubscriptionHistory={vipSubscriptionHistory}
              giftsReceivedCount={giftsReceivedCount}
              accountStatus={accountStatus}
              ownedItemIds={ownedItemIds}
              ownedItemExpiries={ownedItemExpiries}
              ringCpRemainingById={ringCpRemainingById}
              tokenQtyById={tokenQtyById}
              equippedItems={equippedItems}
              shopItems={shopItems}
              profileAnimationsCatalog={profileAnimationsCatalog}
              userProfileAnimations={userProfileAnimations}
              relationshipTags={relationshipTags}
              blockedUsers={blockedUsers}
              referralSummary={referralSummary}
              moments={moments}
              rooms={rooms}
              friends={friends}
              cpRequests={cpRequests}
              receivedGiftIds={receivedGiftIds}
              vipPackages={vipPackages}
              coinPackages={coinPackages}
              grandOffers={grandOffers}
              firstTopupEligible={firstTopupEligible}
              firstVipEligible={firstVipEligible}
              vipLevelConfigs={vipLevelConfigs}
              vipBonusClaimedKeys={vipBonusClaimedKeys}
              onClaimVipBonus={handleClaimVipBonus}
              orders={orders}
              walletFrozen={walletFrozen}
              themeMode="dark"
              walletTransactions={walletTransactions}
              defaultTab={meDefaultTab}
              initialShopCategory={meShopCategory}
              ogPacketBag={ogPacketBag}
              giftAnimationsEnabled={giftAnimationsEnabled}
              onToggleGiftAnimations={() => setGiftAnimationsEnabled((v) => !v)}
              onToggleThemeMode={() => {
                void handleChangeThemeMode('dark');
              }}
              onChangeThemeMode={() => {
                void handleChangeThemeMode('dark');
              }}
              onUpdateProfile={handleUpdateProfile}
              onCreatePaymentOrder={handleCreatePaymentOrder}
              onReopenOrderModal={handleReopenOrderModal}
              onBuyCoins={handleBuyCoins}
              onBuyVip={handleBuyVip}
              onBuyShopItem={handleBuyShopItem}
              onEquipShopItem={handleEquipShopItem}
              onJoinRoom={(roomId) => {
                if (handleSelectRoom(roomId)) {
                  setActiveSection('rooms');
                }
              }}
              onProposeCp={handleProposeCp}
              onRespondCpRequest={handleRespondCpRequest}
              onCancelCpRequest={handleCancelCpRequest}
              onBreakCp={handleBreakCp}
              gifts={allGifts}
              activeRoom={activeRoom}
              isMicMuted={isMicMuted}
              onSendGift={handleSendGift}
              onOpenCreateRoom={() => setIsCreateModalOpen(true)}
              onProposeTagWithToken={handleProposeTagWithToken}
              onRespondRelationshipTag={handleRespondRelationshipTag}
              onEndRelationshipTag={handleEndRelationshipTag}
              onEquipProfileAnimation={handleEquipProfileAnimation}
              onToggleShowJoinedRooms={handleToggleShowJoinedRooms}
              onToggleHideLastSeen={handleToggleHideLastSeen}
              onToggleHideServerGiftNotifications={handleToggleHideServerGiftNotifications}
              onToggleHideGuardList={handleToggleHideGuardList}
              curatedRoomBackgrounds={curatedRoomBackgrounds}
              vipFeatureUnlocks={vipFeatureUnlocks}
              onRefreshUserAccount={() => {
                if (authTokenRef.current) {
                  void hydrateBackendState();
                }
              }}
              onUnblockUser={(uid, name) => handleUnblockUser(uid, name)}
              onClaimReferralCode={handleClaimReferralCode}
              onInviteFriendApp={handleInviteFriendApp}
              onInspectUser={inspectUserProfile}
              onInspectUserById={inspectUserById}
              onOpenVipModal={() => setShowVipPrivilegesModal(true)}
              onOpenMusicLibrary={() => setShowMusicLibraryModal(true)}
              musicTracksCount={userMusicTracks.length}
              onRemoveGuard={handleRemoveGuardRelationship}
              onLogout={handleLogout}
              onOpenDiscover={() => {
                setIsInternalFullScreen(false);
                setActiveSection('discover');
              }}
              onOpenRoomsHub={() => {
                setIsInternalFullScreen(false);
                setActiveSection('rooms');
              }}
              onOpenDirectChat={(publicId) => {
                setIsInternalFullScreen(false);
                const matched = chatThreads.find(
                  (t) => t.friendPublicId === publicId || t.friendUid === publicId
                );
                handleMessageUser(publicId, matched?.friendName || 'Friend');
              }}
              cpRealtimeTick={cpRealtimeTick}
              onInternalFullScreenChange={setIsInternalFullScreen}
            />
            </Suspense>
          )}
        </main>
      </div>

      {/* Exact Reference Floating Voice Room Exit Pill (slightly more compact, single-click exit) */}
      {activeRoom && (isRoomMinimized || activeSection !== 'rooms') && (
        <div className="fixed bottom-[calc(4.65rem+env(safe-area-inset-bottom))] left-1/2 z-[84] flex max-w-[calc(100vw-20px)] -translate-x-1/2 items-center gap-2 rounded-full border border-white/15 bg-[#1B1F2A]/92 py-1 pr-1.5 pl-1 shadow-[0_10px_24px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-md">
          <button
            type="button"
            onClick={() => {
              setIsRoomMinimized(false);
              setActiveSection('rooms');
            }}
            aria-label={`Return to ${activeRoom.title}`}
            className="flex min-w-0 items-center gap-2 rounded-full pr-1 text-left transition hover:opacity-90 active:scale-[0.98]"
          >
            <span className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/25 bg-gradient-to-br from-violet-600 to-fuchsia-600 shadow-inner">
              {activeRoom.dpUrl ? (
                <img
                  src={resolveAssetUrl(activeRoom.dpUrl)}
                  alt={activeRoom.title}
                  className="h-full w-full object-cover"
                />
              ) : userProfile.photoUrl ? (
                <img
                  src={resolveAssetUrl(userProfile.photoUrl)}
                  alt={activeRoom.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="font-display text-[11px] font-black text-white">
                  {activeRoom.title.slice(0, 2).toUpperCase()}
                </span>
              )}
            </span>
            <span className="max-w-[136px] truncate text-xs font-semibold tracking-tight text-white">
              {activeRoom.title}
            </span>
          </button>

          <button
            type="button"
            onClick={handleExitRoom}
            aria-label="Exit Voice Room"
            title="Exit Voice Room"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1ED760] text-white shadow-[0_0_12px_rgba(30,215,96,0.68)] transition hover:brightness-110 active:scale-90"
          >
            <Power className="h-4 w-4 stroke-[2.6]" />
          </button>
        </div>
      )}

      {familyOverlay && (
        <div className="fixed inset-0 z-[78] overflow-y-auto bg-[#0D111D]">
          <Suspense
            fallback={
              <div className="flex min-h-[100dvh] items-center justify-center bg-[#0D111D] text-xs font-bold text-[#9CA3AF]">
                Loading Family...
              </div>
            }
          >
            <FamilySystem
              coins={coins}
              currentUserUid={userProfile.uid}
              authToken={authToken}
              gifts={allGifts}
              initialTab={familyOverlay.tab}
              fullScreen
              onBack={() => setFamilyOverlay(null)}
              onInspectUser={(uid) => void inspectUserById(uid)}
              onRefreshAccount={() => {
                if (authTokenRef.current) {
                  void hydrateBackendState();
                }
              }}
            />
          </Suspense>
        </div>
      )}

      {!(activeSection === 'chat' && isChatConversationOpen) &&
        !(activeSection === 'rooms' && Boolean(activeRoom) && !isRoomMinimized) &&
        !isInternalFullScreen &&
        !familyOverlay &&
        !inspectedUser && (
        <BottomNav
          activeSection={activeSection}
          unreadChats={unreadChats}
          onNavigate={(section) => {
            setInspectedUser(null);
            setShowVipPrivilegesModal(false);
            setIsInternalFullScreen(false);
            if (section !== 'chat') setIsChatConversationOpen(false);
            if (section === 'me') setMeDefaultTab('menu');
            if (section === 'rooms' && activeRoom) {
              setIsRoomMinimized(false);
            }
            setActiveSection(section);
          }}
        />
      )}

      <GiftStageCanvas
        activeEvent={giftAnimationsEnabled ? activeGiftEvent : null}
        soundMuted={Boolean(activeRoom) && !speakerEnabled}
        onPlaybackComplete={handleGiftPlaybackComplete}
        onComboSend={(ev) =>
          handleSendGift(
            ev.gift,
            ev.recipientName,
            Math.max(1, Number(ev.unitQuantity ?? ev.quantity ?? 1)),
            ev.recipientUid
          )
        }
      />

      {inspectedUser && (
        <Suspense fallback={null}>
          <UserProfileModal
            key={inspectedUser.avatar.uid}
            profile={inspectedUser}
            authToken={authToken}
            currentUserUid={userProfile.uid}
            ownedItemIds={ownedItemIds}
            ringCpRemainingById={ringCpRemainingById}
            equippedRingId={equippedItems.ring}
            shopItems={shopItems}
            onEquipRing={handleEquipShopItem}
            onOpenRingShop={() => {
              setMeDefaultTab('shop');
              setActiveSection('me');
            }}
            onOpenVipModal={() => setShowVipPrivilegesModal(true)}
            onClose={() => setInspectedUser(null)}
            onInspectUser={inspectUserProfile}
            onInspectUserById={inspectUserById}
            onJoinRoom={(roomId) => {
              if (!roomId) return;
              if (handleSelectRoom(roomId)) {
                setActiveSection('rooms');
              }
            }}
            onAddFriend={(uid) => handleAddFriendByUid(uid)}
            onCancelFriendRequest={(uid) => void handleCancelFriendRequest(uid)}
            onAcceptFriendRequest={(uid) => handleRespondByPeerUid(uid, true)}
            onDeclineFriendRequest={(uid) => handleRespondByPeerUid(uid, false)}
            onUnfriendUser={(uid) => handleUnfriendUser(uid, inspectedUser?.avatar.name || uid)}
            onBlockUser={(uid) => handleBlockUser(uid, inspectedUser?.avatar.name || uid)}
            onUnblockUser={(uid) => handleUnblockUser(uid, inspectedUser?.avatar.name || uid)}
            onMessageUser={handleMessageUser}
            nicknamesByUid={nicknamesByUid}
            onSetNickname={handleSetNickname}
            onRemoveGuardRelationship={handleRemoveGuardRelationship}
            onProposeCp={handleProposeCp}
            friends={friends}
            gifts={allGifts}
            coins={coins}
            onSendGift={handleSendGift}
            onEditSelfProfile={() => {
              setInspectedUser(null);
              setMeDefaultTab('edit');
              setActiveSection('me');
            }}
            onToggleLikeMoment={handleToggleLikeMoment}
            onNotify={showToast}
          />
        </Suspense>
      )}

      <OgPacketRainCompletedModal
        summary={ogRainCompletedSummary}
        onConfirm={() => {
          setOgRainCompletedSummary(null);
          if (authTokenRef.current) {
            void hydrateBackendState();
          }
        }}
      />

      {showVipPrivilegesModal && (
        <Suspense fallback={null}>
          <VipPrivilegesModal
            isOpen={showVipPrivilegesModal}
            onClose={() => setShowVipPrivilegesModal(false)}
            userProfile={userProfile}
            vipLevel={effectiveVipLevel}
            vipGrowth={vipGrowth}
            vipStatus={vipStatus}
            vipExpiresAt={vipExpiresAt}
            vipPackages={vipPackages}
            vipLevelConfigs={vipLevelConfigs}
            vipFeatureUnlocks={vipFeatureUnlocks}
            vipBonusClaimedKeys={vipBonusClaimedKeys}
            onClaimVipBonus={handleClaimVipBonus}
            onSelectPlan={async (planId) => {
              await handleCreatePaymentOrder('vip', planId);
            }}
            onSendToFriend={() => {
              setMeDefaultTab('vip');
              setActiveSection('me');
              showToast('Select a VIP plan or invite friends from Membership & Shop.');
            }}
            onRenewNow={() => {
              setMeDefaultTab('vip');
              setActiveSection('me');
            }}
            authToken={authToken}
            onRefreshUserAccount={() => {
              if (authTokenRef.current) {
                void hydrateBackendState();
              }
            }}
            onOpenTopUp={() => {
              setMeDefaultTab('topup');
              setActiveSection('me');
            }}
            onOpenDiscover={() => {
              setActiveSection('discover');
            }}
            onJoinRoomById={(roomId) => {
              if (handleSelectRoom(roomId)) {
                setActiveSection('rooms');
              }
            }}
            onOpenRoomsHub={() => {
              setActiveSection('rooms');
            }}
            onToggleHideGuardList={handleToggleHideGuardList}
          />
        </Suspense>
      )}

      {isCreateModalOpen && (
        <Suspense fallback={null}>
          <CreateRoomModal
            isOpen={isCreateModalOpen}
            coins={coins}
            authToken={authToken}
            hasCreatedRoom={hasCreatedRoom}
            onClose={() => setIsCreateModalOpen(false)}
            onCreateRoom={handleCreateRoom}
          />
        </Suspense>
      )}

      {showMusicLibraryModal && (
        <Suspense fallback={null}>
          <MusicLibraryModal
            isOpen={showMusicLibraryModal}
            authToken={authToken}
            tracks={userMusicTracks}
            roomTitle={activeRoom?.title}
            isInVoiceRoom={Boolean(activeRoom)}
            canManageRoomMusic={Boolean(
              activeRoom &&
                (activeRoom.isOfficial
                  ? ADMIN_ROLES.has(userRole)
                  : ADMIN_ROLES.has(userRole) ||
                    activeRoom.ownerUid === userProfile.uid ||
                    activeRoom.ownerUid === userProfile.publicId ||
                    activeRoom.adminUids.includes(userProfile.uid) ||
                    activeRoom.adminUids.includes(userProfile.publicId || ''))
            )}
            onClose={() => setShowMusicLibraryModal(false)}
            onTrackAdded={(track) =>
              setUserMusicTracks((prev) =>
                prev.some((t) => t.id === track.id) ? prev : [track, ...prev]
              )
            }
            onTrackDeleted={(trackId) =>
              setUserMusicTracks((prev) => prev.filter((t) => t.id !== trackId))
            }
            onAddAndPlayInRoom={(track) => {
              if (!activeRoom) return;
              handleSyncRoomMusic({
                action: 'add',
                url: track.audioUrl,
                title: track.title,
                durationSec: track.durationSec ?? undefined,
                autoPlay: true,
              });
              setShowMusicLibraryModal(false);
              setActiveSection('rooms');
              showToast(`Playing "${track.title}" in ${activeRoom.title}`);
            }}
          />
        </Suspense>
      )}

      {activePaymentOrder && (
        <Suspense fallback={null}>
          <UpiPaymentModal
            activeOrder={activePaymentOrder}
            authToken={authToken}
            onClose={() => setActivePaymentOrder(null)}
            onProofSubmitted={(_order, message) => {
              setActivePaymentOrder(null);
              showToast(message);
              void hydrateBackendState();
            }}
          />
        </Suspense>
      )}

      {/* 4-Digit Room Passcode Unlock Modal */}
      {pendingLockedRoomId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-sm dark:bg-black/75"
          onClick={() => setPendingLockedRoomId(null)}
        >
          <form
            onSubmit={handleUnlockRoomSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-3xl border border-amber-300 bg-white p-5 text-slate-900 shadow-2xl dark:border-amber-400/35 dark:bg-[#0D1526] dark:text-slate-100"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                  <Lock className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">Room Locked</h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Enter 4-digit passcode to enter
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingLockedRoomId(null)}
                aria-label="Close unlock prompt"
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              value={pinEntry}
              onChange={(e) => {
                setPinEntry(e.target.value.replace(/\D/g, '').slice(0, 4));
                setPinError('');
              }}
              placeholder="••••"
              className="mt-4 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-center font-mono-tabular text-lg font-bold tracking-[0.5em] text-violet-700 outline-none focus:border-violet-500 dark:border-white/15 dark:bg-black/40 dark:text-amber-300 dark:focus:border-amber-400"
            />

            {pinError && <p className="mt-2 text-center text-[11px] text-rose-600 dark:text-rose-400">{pinError}</p>}

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setPendingLockedRoomId(null)}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-100 py-2 text-xs font-bold text-slate-700 dark:border-white/15 dark:bg-white/5 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={pinEntry.length !== 4}
                className="flex-1 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 py-2 text-xs font-extrabold text-slate-950 disabled:opacity-40"
              >
                Unlock Room
              </button>
            </div>
          </form>
        </div>
      )}

      <CpAcceptedCelebrationModal
        celebration={cpCelebration}
        onEnterSoulRealm={() => {
          setCpCelebration(null);
          setActiveChatPeer(null);
          setIsChatConversationOpen(false);
          setMeDefaultTab('cp');
          setActiveSection('me');
        }}
        onClose={() => setCpCelebration(null)}
      />

      <DailyLoginRewardModal
        open={showDailyLoginModal && Boolean(isAuthenticated)}
        status={dailyLoginStatus}
        claiming={claimingDailyLogin}
        onClose={() => setShowDailyLoginModal(false)}
        onClaim={handleClaimDailyLogin}
      />
    </div>
  );
}
