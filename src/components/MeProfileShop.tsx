import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Ban,
  BellOff,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  DoorOpen,
  Edit3,
  Eye,
  Film,
  Gamepad2,
  Gift,
  Heart,
  Image,
  Lock,
  LogOut,
  MapPin,
  Mic,
  Moon,
  Plus,
  Settings,
  Share2,
  Shield,
  ShoppingBag,
  Sparkles,
  Star,
  Sun,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import {
  CHARM_LEVELS,
  CP_LEVELS,
  NEWBIE_WELCOME_FRAME_ID,
  NEWBIE_WELCOME_FRAME_META,
  OFFICIAL_ADMIN_FRAME_ID,
  OFFICIAL_ADMIN_FRAME_META,
  OG_PACKET_DEFAULT_PACKAGES,
  SHOP_ITEMS,
  VIP_TIERS,
  getCharmLevelInfo,
  getCpLevelInfo,
  getRelationshipTagDef,
  getRelationshipTagLevelInfo,
  getVipNameStyle,
  getVipTierByGrowth,
  isOfficialAppAdminRole,
} from '../data/zayroData';
import { AvatarArt } from '../graphics/AvatarArt';
import {
  CharmBadgeArt,
  CustomTitleBadgeArt,
  OgPacketEnvelopeArt,
  RingSpriteArt,
  SeatFrameSpriteArt,
  StaffRoleBadge,
  TokenSpriteArt,
  VipBadgeArt,
  ZayroCoinArt,
} from '../graphics/SpriteArtwork';
import { OgPacketHistoryModal } from './OgPacketSystem';
import { apiFetch } from '../utils/apiClient';
import { AllBadgeGalleryView } from './AllBadgeGalleryView';
import { AvatarCircle } from './AvatarCircle';
import { GiftWallModalView } from './GiftWallModalView';
import { ImageCropperModal } from './ImageCropperModal';
import { TopUpShopView } from './TopUpShopView';
import { CpCoupleHub } from './CpCoupleHub';
import {
  RelationshipDetailsModal,
  type RelationshipDetailsTarget,
} from './RelationshipDetailsModal';
import {
  UserProfileView,
  type ProfileMenuAction,
  type ProfileOwnedRoom,
} from './UserProfileView';
import { VipBenefitsSection } from './VipBenefitsSection';
import type {
  AvatarConfig,
  BackendOrderRecord,
  BackendWalletTx,
  BlockedUserRecord,
  CpRequest,
  CuratedRoomBackgroundRecord,
  FriendRecord,
  GiftHistoryItem,
  GrandOfferPackage,
  GuardRankEntry,
  JoinedRoomSummary,
  LegalDocumentRecord,
  MomentPost,
  OgPacketBagItem,
  OgPacketPackage,
  ProfileAnimationItem,
  ProfileVisitorRecord,
  PublicUserProfile,
  ReferralSummary,
  RelationshipTagKey,
  RelationshipTagSummary,
  ShopCategory,
  ShopItem,
  UserCustomTitle,
  UserProfileAnimationRecord,
  VipDecayConfig,
  VipFeatureUnlocksConfig,
  VipLevelConfig,
  VipPointLedgerRecord,
  VipSubscriptionHistoryRecord,
  VirtualGift,
  VoiceRoom,
} from '../types';
import { resolveRoomBackgroundImage } from '../data/roomBackgroundAssets';
import { uploadImageAsset } from '../utils/mediaUpload';
import { formatCompactNumber } from '../utils/numberFormat';
import { soundFx } from '../utils/soundFx';
const CoupleHomeModal = lazy(() =>
  import('./CoupleHomeModal').then((m) => ({ default: m.CoupleHomeModal }))
);
const GuardRankingView = lazy(() =>
  import('./GuardRankingView').then((m) => ({ default: m.GuardRankingView }))
);

export type MeViewMode =
  | 'menu'
  | 'profile'
  | 'shop'
  | 'topup'
  | 'offers'
  | 'vip'
  | 'vip_benefits'
  | 'charm'
  | 'badges'
  | 'edit'
  | 'moments'
  | 'gifts'
  | 'visitors'
  | 'rules'
  | 'cp'
  | 'invite'
  | 'privacy';

interface MeProfileShopProps {
  authToken?: string | null;
  userProfile: AvatarConfig;
  coins: number;
  charm: number;
  vipGrowth: number;
  vipLevel: number;
  vipEarnedLevel?: number;
  vipStatus?: 'Not Active' | 'Active';
  vipLabel: string | null;
  vipExpiresAt?: string | null;
  vipGraceEndsAt?: string | null;
  vipNextDecayAt?: string | null;
  vipInGracePeriod?: boolean;
  vipGraceDays?: number;
  vipDecayConfig?: VipDecayConfig | null;
  vipPointLedger?: VipPointLedgerRecord[];
  vipSubscriptionHistory?: VipSubscriptionHistoryRecord[];
  giftsReceivedCount?: number;
  accountStatus?: 'Active' | 'Suspended';
  ownedItemIds: string[];
  ownedItemExpiries?: Record<string, number>;
  ringCpRemainingById?: Record<string, number>;
  tokenQtyById?: Record<string, number>;
  equippedItems: Partial<Record<ShopCategory, string>>;
  profileAnimationsCatalog?: ProfileAnimationItem[];
  userProfileAnimations?: UserProfileAnimationRecord[];
  relationshipTags?: RelationshipTagSummary[];
  blockedUsers?: BlockedUserRecord[];
  moments: MomentPost[];
  rooms: VoiceRoom[];
  friends?: FriendRecord[];
  cpRequests?: CpRequest[];
  receivedGiftIds: string[];
  vipPackages?: Array<{ id: string; name: string; priceInr: number; durationDays?: number; coinsIncluded?: number; vipLevel?: number; perks?: string[] }>;
  coinPackages?: Array<{
    id: string;
    label: string;
    coins: number;
    baseCoins?: number;
    priceInr: number;
    highlight?: string;
    isFirstTopupBonus?: boolean;
    bonusTag?: string;
  }>;
  grandOffers?: GrandOfferPackage[];
  firstTopupEligible?: boolean;
  firstVipEligible?: boolean;
  vipLevelConfigs?: VipLevelConfig[];
  vipBonusClaimedKeys?: string[];
  onClaimVipBonus?: (level: number) => Promise<{ ok: boolean; message: string } | void>;
  orders?: BackendOrderRecord[];
  walletFrozen?: boolean;
  themeMode?: 'dark' | 'light';
  walletTransactions?: BackendWalletTx[];
  defaultTab?: MeViewMode;
  giftAnimationsEnabled?: boolean;
  onToggleGiftAnimations?: () => void;
  onToggleThemeMode?: () => void;
  onChangeThemeMode?: (mode: 'light' | 'dark') => void;
  onUpdateProfile: (updates: Partial<AvatarConfig>) => void;
  ogPacketBag?: OgPacketBagItem[];
  curatedRoomBackgrounds?: CuratedRoomBackgroundRecord[];
  vipFeatureUnlocks?: VipFeatureUnlocksConfig | null;
  initialShopCategory?:
    | 'ring'
    | 'tokens'
    | 'decorations'
    | 'room_bg'
    | 'entry'
    | 'room_bubble'
    | 'private_bubble'
    | 'voice'
    | 'items'
    | 'og_packet'
    | 'inventory'
    | 'all';
  onCreatePaymentOrder?: (
    orderType: 'vip' | 'coins' | 'grand_offer' | 'og_packet',
    packageId: string
  ) => Promise<void>;
  onReopenOrderModal?: (order: BackendOrderRecord) => void;
  onBuyCoins: (packageId: string) => Promise<{ ok: boolean; message: string }>;
  onBuyVip: (planId: string) => Promise<{ ok: boolean; message: string }>;
  onBuyShopItem: (item: ShopItem) => void;
  onEquipShopItem: (item: ShopItem) => void;
  onJoinRoom: (roomId: string) => void;
  onInspectUser?: (profile: PublicUserProfile) => void;
  onInspectUserById?: (uid: string) => void;
  onProposeCp?: (
    toUid: string,
    toName: string,
    toAvatarId: string,
    ringNumber: number,
    ringName: string
  ) => void;
  onRespondCpRequest?: (requestId: string, accept: boolean) => void;
  onCancelCpRequest?: (requestId: string) => Promise<void> | void;
  onBreakCp?: () => void;
  gifts?: VirtualGift[];
  activeRoom?: VoiceRoom | null;
  isMicMuted?: boolean;
  onSendGift?: (
    gift: VirtualGift,
    recipientName: string,
    quantity?: number,
    recipientUid?: string,
    customMessage?: string,
    opts?: { dmPeerUid?: string }
  ) => void;
  onOpenCreateRoom?: () => void;
  onProposeTagWithToken?: (
    toUid: string,
    tagType: RelationshipTagKey,
    tokenItemId: string
  ) => Promise<{ ok: boolean; message: string }>;
  onRespondRelationshipTag?: (tagId: string, accept: boolean) => void;
  onEndRelationshipTag?: (tagId: string) => void;
  onEquipProfileAnimation?: (animationId: string | null) => void;
  onToggleShowJoinedRooms?: (show: boolean) => void;
  onToggleHideLastSeen?: (hide: boolean) => void;
  onToggleHideGuardList?: (hide: boolean) => void;
  onToggleHideServerGiftNotifications?: (hide: boolean) => void;
  onRefreshUserAccount?: () => void;
  onUnblockUser?: (uid: string, name: string) => void;
  shopItems?: ShopItem[];
  referralSummary?: ReferralSummary | null;
  onClaimReferralCode?: (code: string) => Promise<{ ok: boolean; message: string }>;
  onInviteFriendApp?: () => void;
  onOpenVipModal?: () => void;
  onOpenMusicLibrary?: () => void;
  musicTracksCount?: number;
  onRemoveGuard?: (guardUid: string, ownerUid: string) => Promise<void> | void;
  onLogout?: () => void;
  onOpenDiscover?: () => void;
  onOpenRoomsHub?: () => void;
  onOpenDirectChat?: (publicId: string) => void;
  cpRealtimeTick?: number;
  onInternalFullScreenChange?: (isFullScreen: boolean) => void;
}

function formatRemainingDuration(expiresAt?: number, durationDays?: number): string {
  if (expiresAt) {
    const diffMs = Math.max(0, expiresAt - Date.now());
    const totalHours = Math.floor(diffMs / 3_600_000);
    const days = Math.floor(totalHours / 24);
    const hours = totalHours % 24;
    if (days > 0) return `${days}d ${hours}h left`;
    if (hours > 0) return `${hours}h left`;
    return '<1h left';
  }
  return durationDays ? `${durationDays} Days` : 'Permanent';
}

const ORNAMENTS: AvatarConfig['ornament'][] = [
  'crown',
  'lotus',
  'halo',
  'visor',
  'crescent',
  'flame',
];

export const MeProfileShop: React.FC<MeProfileShopProps> = ({
  authToken,
  userProfile,
  coins,
  charm,
  vipGrowth,
  vipLevel,
  vipEarnedLevel = 0,
  vipStatus = vipLevel > 0 ? 'Active' : 'Not Active',
  vipLabel,
  vipExpiresAt = null,
  vipGraceEndsAt = null,
  vipNextDecayAt = null,
  vipInGracePeriod = false,
  vipGraceDays = 15,
  vipDecayConfig = null,
  vipPointLedger = [],
  vipSubscriptionHistory = [],
  giftsReceivedCount,
  ownedItemIds,
  ownedItemExpiries = {},
  ringCpRemainingById = {},
  tokenQtyById = {},
  equippedItems,
  profileAnimationsCatalog = [],
  userProfileAnimations = [],
  relationshipTags = [],
  blockedUsers = [],
  moments,
  rooms,
  friends = [],
  cpRequests = [],
  receivedGiftIds,
  vipPackages,
  coinPackages,
  grandOffers = [],
  firstTopupEligible = true,
  firstVipEligible = true,
  orders = [],
  walletFrozen = false,
  themeMode = 'dark',
  walletTransactions = [],
  defaultTab = 'profile',
  onChangeThemeMode,
  onUpdateProfile,
  onCreatePaymentOrder,
  onReopenOrderModal,
  onBuyCoins,
  onBuyVip,
  onBuyShopItem,
  onEquipShopItem,
  onJoinRoom,
  onInspectUser,
  onInspectUserById,
  onProposeCp,
  onRespondCpRequest,
  onCancelCpRequest,
  onBreakCp,
  gifts = [],
  activeRoom = null,
  isMicMuted = false,
  onSendGift,
  onOpenCreateRoom,
  onProposeTagWithToken,
  onRespondRelationshipTag,
  onEndRelationshipTag,
  onEquipProfileAnimation,
  onToggleShowJoinedRooms,
  onToggleHideLastSeen,
  onToggleHideGuardList,
  onToggleHideServerGiftNotifications,
  onRefreshUserAccount,
  onUnblockUser,
  shopItems,
  referralSummary = null,
  onClaimReferralCode,
  onInviteFriendApp,
  onOpenVipModal,
  onRemoveGuard,
  onLogout,
  onOpenDiscover,
  onOpenRoomsHub,
  onOpenDirectChat,
  cpRealtimeTick = 0,
  onInternalFullScreenChange,
  ogPacketBag: propOgPacketBag,
  curatedRoomBackgrounds = [],
  vipFeatureUnlocks = null,
  initialShopCategory = 'ring',
}) => {
  const [activeView, setActiveView] = useState<MeViewMode>(defaultTab);
  const [returnRootView, setReturnRootView] = useState<'menu' | 'profile' | 'shop' | 'cp'>(
    defaultTab === 'menu' ? 'menu' : 'profile'
  );
  const [cpReturnTarget, setCpReturnTarget] = useState<{ publicId: string; name: string } | null>(null);
  const [autoOpenCpTarget, setAutoOpenCpTarget] = useState<string | null>(null);
  const menuScrollRef = useRef<number>(0);
  const prevViewRef = useRef<MeViewMode>(defaultTab);
  useEffect(() => {
    setActiveView(defaultTab);
    if (defaultTab === 'menu' || defaultTab === 'profile') {
      setReturnRootView(defaultTab);
    }
  }, [defaultTab]);
  useEffect(() => {
    const prev = prevViewRef.current;
    if (prev === 'menu' && activeView !== 'menu') {
      menuScrollRef.current = typeof window !== 'undefined' ? window.scrollY : 0;
      if (typeof window !== 'undefined') {
        window.history.pushState({ ogvMeView: activeView }, '');
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    } else if (prev !== 'menu' && activeView === 'menu' && typeof window !== 'undefined') {
      const saved = menuScrollRef.current;
      window.requestAnimationFrame(() => window.scrollTo({ top: saved, behavior: 'auto' }));
    }
    prevViewRef.current = activeView;
    onInternalFullScreenChange?.(activeView !== 'menu');
    return () => {
      onInternalFullScreenChange?.(false);
    };
  }, [activeView, onInternalFullScreenChange]);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPop = () => {
      if (activeView !== 'menu') {
        setActiveView('menu');
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [activeView]);
  const [shopCategory, setShopCategory] = useState<
    | 'ring'
    | 'tokens'
    | 'decorations'
    | 'room_bg'
    | 'entry'
    | 'room_bubble'
    | 'private_bubble'
    | 'voice'
    | 'items'
    | 'og_packet'
    | 'inventory'
    | 'all'
  >(initialShopCategory);
  const [previewShopItem, setPreviewShopItem] = useState<ShopItem | null>(null);
  const [previewBgItem, setPreviewBgItem] = useState<CuratedRoomBackgroundRecord | null>(null);
  const [buyingBgId, setBuyingBgId] = useState<string | null>(null);
  const [customUserIdInput, setCustomUserIdInput] = useState('');
  const [customUserIdStatus, setCustomUserIdStatus] = useState<{
    checking?: boolean;
    available?: boolean;
    reason?: string;
    saving?: boolean;
    message?: string;
  }>({});
  useEffect(() => {
    if (initialShopCategory) {
      setShopCategory(initialShopCategory);
    }
  }, [initialShopCategory]);
  useEffect(() => {
    const onSelectOgPacketShop = () => {
      setActiveView('shop');
      setShopCategory('og_packet');
    };
    window.addEventListener('og-select-og-packet-shop', onSelectOgPacketShop);
    return () => window.removeEventListener('og-select-og-packet-shop', onSelectOgPacketShop);
  }, []);
  const [ogPacketPackages, setOgPacketPackages] = useState<OgPacketPackage[]>(OG_PACKET_DEFAULT_PACKAGES);
  const [ogPacketBagState, setOgPacketBagState] = useState<OgPacketBagItem[]>([]);
  const [showOgPacketHistory, setShowOgPacketHistory] = useState(false);
  const [creatingOgPacketOrderId, setCreatingOgPacketOrderId] = useState<string | null>(null);
  const effectiveOgPacketBag = propOgPacketBag ?? ogPacketBagState;

  useEffect(() => {
    if (activeView !== 'shop') return;
    let cancelled = false;
    Promise.all([
      apiFetch('/api/og-packet/packages')
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      Array.isArray(propOgPacketBag)
        ? Promise.resolve(null)
        : apiFetch('/api/og-packet/bag')
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
    ]).then(([pkgRes, bagRes]) => {
      if (cancelled) return;
      if (Array.isArray(pkgRes?.packages) && pkgRes.packages.length > 0) {
        setOgPacketPackages(pkgRes.packages);
      }
      if (Array.isArray(bagRes?.bag)) {
        setOgPacketBagState(bagRes.bag);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeView, propOgPacketBag]);
  const [nameInput, setNameInput] = useState(userProfile.name);
  const [bioInput, setBioInput] = useState((userProfile.bio || '').slice(0, 100));
  const [genderInput, setGenderInput] = useState<'Male' | 'Female' | 'Other'>(
    userProfile.gender || 'Male'
  );
  const [countryInput, setCountryInput] = useState<string>(userProfile.country || 'India');
  const [selectedRelDetails, setSelectedRelDetails] = useState<RelationshipDetailsTarget | null>(null);
  const [showRingCollection, setShowRingCollection] = useState(false);
  const [cpTargetUid, setCpTargetUid] = useState(friends[0]?.publicId || friends[0]?.uid || '');
  const [cpTargetNameDraft, setCpTargetNameDraft] = useState('');
  const [cpRingNumber, setCpRingNumber] = useState(1);
  const [copiedOwnId, setCopiedOwnId] = useState(false);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [parentalMode, setParentalMode] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [purchaseNotice, setPurchaseNotice] = useState<string | null>(null);
  const [mediaUploadPct, setMediaUploadPct] = useState<number | null>(null);
  const [cropJob, setCropJob] = useState<{ mode: 'avatar' | 'cover'; file: File } | null>(null);
  const [visitorsLoading, setVisitorsLoading] = useState(false);
  const [visitorsVipRequired, setVisitorsVipRequired] = useState(false);
  const [visitorsTotal, setVisitorsTotal] = useState(0);
  const [visitorsList, setVisitorsList] = useState<ProfileVisitorRecord[]>([]);
  const [rulesLoading, setRulesLoading] = useState(false);
  const [rulesDocs, setRulesDocs] = useState<LegalDocumentRecord[]>([]);
  const [selectedRuleSlug, setSelectedRuleSlug] = useState<string | null>(null);
  const [rulesCategoryFilter, setRulesCategoryFilter] = useState<'all' | 'policy' | 'community' | 'game_rule'>('all');
  const [acknowledgingSlug, setAcknowledgingSlug] = useState<string | null>(null);
  const [selectedVipPreview] = useState<number>(Math.max(1, vipLevel));

  const [claimInviteInput, setClaimInviteInput] = useState('');
  const [claimingInvite, setClaimingInvite] = useState(false);
  const [claimInviteFeedback, setClaimInviteFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  // Track B/C Profile overview widgets: Guards, Joined Rooms, Profile Video Animations, Tag Token Propose modal
  const [guardsList, setGuardsList] = useState<GuardRankEntry[]>([]);
  const [guardTotalCoins, setGuardTotalCoins] = useState(0);
  const [showGuardModal, setShowGuardModal] = useState(false);
  const [joinedRoomsList, setJoinedRoomsList] = useState<JoinedRoomSummary[]>([]);
  const [showJoinedRoomsModal, setShowJoinedRoomsModal] = useState(false);
  const [showCharmModal, setShowCharmModal] = useState(false);
  const [showAnimModal, setShowAnimModal] = useState(false);
  const [showTitlesModal, setShowTitlesModal] = useState(false);
  const [ownGiftWall, setOwnGiftWall] = useState<
    Array<{
      giftId: string;
      giftName: string;
      totalQty: number;
      artworkUrl?: string | null;
      giftNumber?: number | null;
      latestSenderPhotoUrl?: string | null;
      latestSenderName?: string | null;
    }>
  >([]);
  const [ownGiftHistory, setOwnGiftHistory] = useState<GiftHistoryItem[]>([]);
  const [ownTotalCatalogGifts, setOwnTotalCatalogGifts] = useState<number | undefined>(undefined);
  const [ownGiftsReceived, setOwnGiftsReceived] = useState<number>(0);
  const [ownTotalGiftStars, setOwnTotalGiftStars] = useState<number>(0);
  const [ownOwnedRoom, setOwnOwnedRoom] = useState<ProfileOwnedRoom | null>(null);
  const [ownApiMoments, setOwnApiMoments] = useState<
    Array<{
      id: string;
      mediaType: string;
      mediaUrl?: string | null;
      caption: string;
      likesCount: number;
      commentsCount: number;
      createdAt: string;
    }>
  >([]);
  const [ownApiMomentsCount, setOwnApiMomentsCount] = useState<number | null>(null);
  const [tagModalToken, setTagModalToken] = useState<ShopItem | null>(null);
  const [tagModalTargetUid, setTagModalTargetUid] = useState(
    friends[0]?.publicId || friends[0]?.uid || ''
  );
  const [tagModalType, setTagModalType] = useState<RelationshipTagKey>('bro');
  const [tagModalSubmitting, setTagModalSubmitting] = useState(false);
  const [tagModalFeedback, setTagModalFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const transientTimersRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    const timers = transientTimersRef.current;
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
    };
  }, []);

  const scheduleUiTimeout = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      transientTimersRef.current.delete(id);
      fn();
    }, ms);
    transientTimersRef.current.add(id);
  };

  useEffect(() => {
    if ((activeView !== 'profile' && activeView !== 'charm' && activeView !== 'gifts') || !authToken) return;
    const selfId = userProfile.publicId || userProfile.uid;
    if (!selfId) return;
    let cancelled = false;
    const hdrs = { Authorization: `Bearer ${authToken}` };

    void apiFetch(`/api/users/${encodeURIComponent(selfId)}/guards?limit=50`, {
      headers: hdrs,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { ok?: boolean; guards?: GuardRankEntry[]; totalGuardCoins?: number } | null) => {
        if (cancelled || !d?.ok) return;
        if (Array.isArray(d.guards)) setGuardsList(d.guards);
        setGuardTotalCoins(Number(d.totalGuardCoins ?? 0));
      })
      .catch(() => {});

    void apiFetch(`/api/users/${encodeURIComponent(selfId)}/joined-rooms`, {
      headers: hdrs,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { ok?: boolean; joinedRooms?: JoinedRoomSummary[] } | null) => {
        if (cancelled || !d?.ok) return;
        if (Array.isArray(d.joinedRooms)) setJoinedRoomsList(d.joinedRooms);
      })
      .catch(() => {});

    void apiFetch(`/api/users/${encodeURIComponent(selfId)}/profile`, {
      headers: hdrs,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: {
            ok?: boolean;
            profile?: {
              totalCatalogGifts?: number;
              giftsReceived?: number;
              totalGiftStars?: number;
              ownedRoom?: ProfileOwnedRoom | null;
              receivedGiftHistory?: GiftHistoryItem[];
              receivedGiftWall?: Array<{
                giftId: string;
                giftName: string;
                totalQty: number;
                artworkUrl?: string | null;
                giftNumber?: number | null;
                latestSenderPhotoUrl?: string | null;
                latestSenderName?: string | null;
              }>;
              moments?: Array<{
                id: string;
                mediaType: string;
                mediaUrl?: string | null;
                caption: string;
                likesCount: number;
                commentsCount: number;
                createdAt: string;
              }>;
              momentsCount?: number;
            };
          } | null
        ) => {
          if (cancelled || !d?.ok || !d.profile) return;
          if (Array.isArray(d.profile.receivedGiftWall)) {
            setOwnGiftWall(d.profile.receivedGiftWall);
          }
          if (Array.isArray(d.profile.receivedGiftHistory)) {
            setOwnGiftHistory(d.profile.receivedGiftHistory.slice(0, 10));
          }
          if (typeof d.profile.totalCatalogGifts === 'number') {
            setOwnTotalCatalogGifts(d.profile.totalCatalogGifts);
          }
          if (typeof d.profile.giftsReceived === 'number') {
            setOwnGiftsReceived(Math.max(0, d.profile.giftsReceived));
          }
          if (typeof d.profile.totalGiftStars === 'number') {
            setOwnTotalGiftStars(Math.max(0, d.profile.totalGiftStars));
          }
          if (d.profile.ownedRoom !== undefined) {
            setOwnOwnedRoom(d.profile.ownedRoom ?? null);
          }
          if (Array.isArray(d.profile.moments)) {
            setOwnApiMoments(d.profile.moments);
          }
          if (typeof d.profile.momentsCount === 'number') {
            setOwnApiMomentsCount(d.profile.momentsCount);
          }
        }
      )
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [activeView, authToken, userProfile.publicId, userProfile.uid]);

  useEffect(() => {
    if (activeView !== 'visitors' || !authToken) return;
    let cancelled = false;
    setVisitorsLoading(true);
    void apiFetch('/api/visitors?limit=80', {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: {
            ok?: boolean;
            vipRequired?: boolean;
            totalVisits?: number;
            visitors?: ProfileVisitorRecord[];
          } | null
        ) => {
          if (cancelled || !d?.ok) return;
          setVisitorsVipRequired(Boolean(d.vipRequired));
          setVisitorsTotal(Number(d.totalVisits ?? 0));
          setVisitorsList(Array.isArray(d.visitors) ? d.visitors : []);
        }
      )
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setVisitorsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeView, authToken, vipStatus, vipLevel]);

  useEffect(() => {
    if (activeView !== 'rules' || !authToken) return;
    let cancelled = false;
    setRulesLoading(true);
    void apiFetch('/api/rules', {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { ok?: boolean; documents?: LegalDocumentRecord[] } | null) => {
        if (cancelled || !d?.ok) return;
        const list = Array.isArray(d.documents) ? d.documents : [];
        setRulesDocs(list);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setRulesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeView, authToken]);

  const openCpPartnerProfile = () => {
    if (!userProfile.cpPartner) return;
    const cp = userProfile.cpPartner;
    if (onInspectUserById) {
      onInspectUserById(cp.partnerUid);
      return;
    }
    if (!onInspectUser) return;
    onInspectUser({
      avatar: {
        id: cp.partnerAvatarId || 'av-neutral',
        uid: cp.partnerUid,
        name: cp.partnerName,
        handle: `@${cp.partnerName.toLowerCase().replace(/\s+/g, '')}`,
        photoUrl: cp.partnerPhotoUrl ?? undefined,
        skinTone: '#D69E76',
        hairColor: '#1E293B',
        robeColor: '#06B6D4',
        accentColor: '#A5F3FC',
        ornament: 'lotus',
        cpPartner: {
          partnerUid: userProfile.uid,
          partnerName: userProfile.name,
          partnerAvatarId: userProfile.id,
          ringNumber: cp.ringNumber,
          ringName: cp.ringName,
          since: cp.since,
          cpCharm: cp.cpCharm,
        },
      },
      vipLevel: 0,
      charm: cp.cpCharm ?? 0,
      cpPartner: {
        partnerUid: userProfile.uid,
        partnerName: userProfile.name,
        partnerAvatarId: userProfile.id,
        ringNumber: cp.ringNumber,
        ringName: cp.ringName,
        since: cp.since,
        cpCharm: cp.cpCharm,
      },
      ringNumber: cp.ringNumber,
    });
  };

  const catalogItems = shopItems && shopItems.length > 0 ? shopItems : SHOP_ITEMS;
  const isOfficialAppAdmin = Boolean(
    userProfile.isOfficialAdmin || isOfficialAppAdminRole(userProfile.accountRole)
  );
  const { current: charmInfo, next: nextCharmInfo } = getCharmLevelInfo(charm);
  const isVipActive = vipStatus === 'Active';
  const { current: growthVipTier, next: nextVipTier } = getVipTierByGrowth(vipGrowth, isVipActive);
  const effectiveVipLevel = isVipActive ? Math.min(20, Math.max(vipLevel, growthVipTier.level)) : 0;
  const equippedRing = catalogItems.find((i) => i.id === equippedItems.ring);
  const equippedFrame =
    equippedItems.frame === OFFICIAL_ADMIN_FRAME_ID && isOfficialAppAdmin
      ? OFFICIAL_ADMIN_FRAME_META
      : catalogItems.find((i) => i.id === equippedItems.frame);
  const ringCatalog = catalogItems.filter((i) => i.category === 'ring');
  const ownedRings = ringCatalog.filter((r) => ownedItemIds.includes(r.id));
  const cpAvailableRings = ownedRings.filter((r) => (ringCpRemainingById[r.id] ?? 1) > 0);
  const selectedBondRing =
    cpAvailableRings.find((r) => r.ringNumber === cpRingNumber) ?? cpAvailableRings[0];

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({
      name: nameInput.trim() || userProfile.name,
      bio: bioInput.trim().slice(0, 100),
      gender: genderInput,
      country: countryInput,
    });
    setSavedBanner(true);
    soundFx.playVictory();
    scheduleUiTimeout(() => setSavedBanner(false), 2200);
  };

  const handleAvatarPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCropJob({ mode: 'avatar', file });
  };

  const handleCoverPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCropJob({ mode: 'cover', file });
  };

  const handleConfirmCroppedUpload = async (croppedFile: File) => {
    const mode = cropJob?.mode ?? 'avatar';
    setCropJob(null);
    setMediaUploadPct(10);
    setPurchaseNotice(mode === 'avatar' ? 'Uploading cropped profile photo...' : 'Uploading cropped cover photo...');
    try {
      const uploadedUrl = await uploadImageAsset(croppedFile, {
        authToken,
        maxDim: mode === 'avatar' ? 720 : 1440,
        quality: 0.88,
        maxCompressedBytes: mode === 'avatar' ? 550_000 : 850_000,
        onProgress: (pct) => setMediaUploadPct(pct),
      });
      if (mode === 'avatar') {
        onUpdateProfile({ photoUrl: uploadedUrl });
        setPurchaseNotice('Profile photo updated!');
      } else {
        onUpdateProfile({ coverUrl: uploadedUrl });
        setPurchaseNotice('Profile cover photo updated!');
      }
      soundFx.playVictory();
      scheduleUiTimeout(() => setPurchaseNotice(null), 2600);
    } catch (err) {
      setPurchaseNotice(err instanceof Error ? err.message : 'Could not upload photo. Please try again.');
    } finally {
      setMediaUploadPct(null);
    }
  };

  const handleAcknowledgeRule = async (slug: string) => {
    if (!authToken || acknowledgingSlug) return;
    setAcknowledgingSlug(slug);
    try {
      const apiBase = String(import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '');
      const resp = await fetch(`${apiBase}/api/rules/${encodeURIComponent(slug)}/acknowledge`, {
        method: 'POST',
        credentials: 'include',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (resp.ok) {
        setRulesDocs((prev) =>
          prev.map((doc) =>
            doc.slug === slug
              ? { ...doc, acknowledged: true, needsAcknowledgement: false, acknowledgedVersion: doc.version }
              : doc
          )
        );
      }
    } finally {
      setAcknowledgingSlug(null);
    }
  };

  const publicCatalogItems = catalogItems.filter(
    (i) =>
      i.id !== OFFICIAL_ADMIN_FRAME_ID &&
      i.id !== NEWBIE_WELCOME_FRAME_ID &&
      !i.id.startsWith('frame-vip-custom-')
  );
  const coinPurchasableCatalog = publicCatalogItems.filter(
    (i) => i.category !== 'ring' || i.distributionChannels?.coinPurchase !== false
  );
  const ownsOfficialAdminFrame =
    isOfficialAppAdmin && ownedItemIds.includes(OFFICIAL_ADMIN_FRAME_ID);
  const ownsNewbieFrame =
    ownedItemIds.includes(NEWBIE_WELCOME_FRAME_ID) &&
    (!ownedItemExpiries[NEWBIE_WELCOME_FRAME_ID] ||
      ownedItemExpiries[NEWBIE_WELCOME_FRAME_ID] > Date.now());
  const vipCustomFrameId = ownedItemIds.find((id) => id.startsWith('frame-vip-custom-'));
  const vipCustomFrameItem: ShopItem | null =
    vipCustomFrameId && userProfile.customFrameUrl
      ? {
          id: vipCustomFrameId,
          name: userProfile.customFrameName || 'VIP 17 Personal Custom Frame',
          category: 'frame',
          priceCoins: 0,
          previewColor: '#F59E0B',
          description: 'Exclusive one-time VIP 17 personal custom profile frame.',
          imageUrl: userProfile.customFrameUrl,
          styleVariant: 'vip17-custom',
          active: true,
          sortOrder: -2,
        }
      : null;

  const inventoryItemsBase = publicCatalogItems.filter(
    (i) => ownedItemIds.includes(i.id) || (tokenQtyById[i.id] ?? 0) > 0
  );
  const specialOwnedFrames: ShopItem[] = [
    ...(ownsOfficialAdminFrame ? [OFFICIAL_ADMIN_FRAME_META] : []),
    ...(vipCustomFrameItem ? [vipCustomFrameItem] : []),
    ...(ownsNewbieFrame ? [NEWBIE_WELCOME_FRAME_META] : []),
  ];
  const inventoryItems = [
    ...specialOwnedFrames,
    ...inventoryItemsBase.filter((b) => !specialOwnedFrames.some((s) => s.id === b.id)),
  ];

  const visibleShopItems = (
    shopCategory === 'inventory'
      ? inventoryItems
      : shopCategory === 'all'
        ? coinPurchasableCatalog
        : shopCategory === 'ring'
          ? coinPurchasableCatalog.filter((i) => i.category === 'ring')
          : shopCategory === 'tokens'
            ? publicCatalogItems.filter((i) => i.category === 'token')
            : shopCategory === 'decorations'
              ? publicCatalogItems.filter((i) => i.category === 'frame')
              : shopCategory === 'room_bg'
                ? publicCatalogItems.filter((i) => i.category === 'room-theme')
                : shopCategory === 'entry'
                  ? publicCatalogItems.filter((i) => i.category === 'entry')
                  : shopCategory === 'room_bubble'
                    ? publicCatalogItems.filter((i) => i.category === 'room-bubble' || i.category === 'bubble')
                    : shopCategory === 'private_bubble'
                      ? publicCatalogItems.filter((i) => i.category === 'private-bubble')
                      : shopCategory === 'voice'
                        ? publicCatalogItems.filter(
                            (i) =>
                              i.category === 'entry' ||
                              i.category === 'seat-fx' ||
                              i.category === 'room-theme'
                          )
                        : publicCatalogItems.filter((i) => i.category === 'seat-fx' || i.category === 'room-theme')
  )
    .slice()
    .sort(
      (a, b) =>
        (a.sortOrder ?? a.tokenNumber ?? a.ringNumber ?? 999) -
        (b.sortOrder ?? b.tokenNumber ?? b.ringNumber ?? 999)
    );

  const shopRoomBackgrounds = curatedRoomBackgrounds.filter(
    (bg) => bg.published !== false && bg.active !== false && (bg.isShopItem || bg.priceCoins > 0)
  );

  const inventoryTotalCount = new Set([
    ...ownedItemIds,
    ...Object.entries(tokenQtyById)
      .filter(([, q]) => q > 0)
      .map(([id]) => id),
  ]).size;

  const previewVipInfo = VIP_TIERS.find((v) => v.level === selectedVipPreview) ?? VIP_TIERS[1];

  const ownedTitles: UserCustomTitle[] = (() => {
    const rawList =
      Array.isArray(userProfile.customTitles) && userProfile.customTitles.length > 0
        ? userProfile.customTitles
        : userProfile.customTitle
          ? [userProfile.customTitle]
          : [];
    const nowMs = Date.now();
    return rawList.filter((title) => {
      if (!title) return false;
      if (title.expiresAt) {
        const expMs = new Date(title.expiresAt).getTime();
        if (Number.isFinite(expMs) && expMs <= nowMs) return false;
      }
      return true;
    });
  })();

  const highestUserRoomLevel = Math.max(
    1,
    ...rooms
      .filter(
        (r) =>
          r.ownerUid === userProfile.uid ||
          r.ownerUid === (userProfile.publicId || userProfile.uid) ||
          joinedRoomsList.some((jr) => jr.roomId === r.id)
      )
      .map((r) => Math.max(1, Number(r.level || 1)))
  );

  return (
    <div className="space-y-4 text-white">
      {/* Sub-view Back Header (hidden on Hub/Profile/Shop/Edit/TopUp/Badges/Moments which have dedicated headers) */}
      {activeView !== 'menu' &&
        activeView !== 'profile' &&
        activeView !== 'shop' &&
        activeView !== 'edit' &&
        activeView !== 'topup' &&
        activeView !== 'badges' &&
        activeView !== 'moments' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-500/20 bg-[#0D1526] px-4 py-3 shadow-sm">
          <button
            type="button"
            onClick={() => setActiveView(returnRootView)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-violet-700 hover:text-violet-900 dark:text-cyan-300 dark:hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>
              {returnRootView === 'menu'
                ? 'Back to Me'
                : returnRootView === 'shop'
                  ? 'Back to Shop'
                  : 'Back to Profile'}
            </span>
          </button>

          <div className="flex items-center gap-2 font-mono-tabular text-xs font-bold text-amber-300">
            <ZayroCoinArt size={18} />
            <span>{formatCompactNumber(coins)} Coins</span>
            <button
              type="button"
              onClick={() => setActiveView('topup')}
              aria-label="Top Up Coins"
              title="Direct Coin Top-Up"
              className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 shadow-sm transition-transform hover:scale-105"
            >
              <Plus className="h-3.5 w-3.5 stroke-[3]" />
            </button>
          </div>
        </div>
      )}

      {/* Clean Me Hub ('menu'): avatar header opens Profile, 3 quick actions, theme mode, visitors, rules, gift notification toggle, settings */}
      {activeView === 'menu' && (
        <div className="space-y-3.5">
          {/* Top Me Profile Hero Card (Tap anywhere on avatar/header to open Edit Profile directly) */}
          <section className="relative overflow-hidden rounded-3xl border border-violet-100 bg-white p-4 shadow-sm dark:border-cyan-500/20 dark:bg-gradient-to-br dark:from-[#111B33] dark:via-[#0D1526] dark:to-[#0A0F1E]">
            <button
              type="button"
              onClick={() => {
                setReturnRootView('menu');
                setActiveView('edit');
              }}
              className="flex w-full items-center justify-between gap-3 text-left"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3.5">
                <div className="relative shrink-0">
                  <AvatarArt
                    avatar={userProfile}
                    size={62}
                    frameId={equippedItems.frame}
                    frameImageUrl={equippedFrame?.imageUrl}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="truncate font-display text-lg font-black text-slate-900 dark:text-white"
                      style={getVipNameStyle(effectiveVipLevel)}
                    >
                      {userProfile.name}
                    </span>
                    <StaffRoleBadge role={userProfile.accountRole} isOfficialAdmin={userProfile.isOfficialAdmin} size="xs" />
                    {vipStatus === 'Active' && effectiveVipLevel >= 1 && (
                      <VipBadgeArt level={effectiveVipLevel} size={22} />
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                    <span>ID: {userProfile.publicId || userProfile.uid}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-300">
                      <ZayroCoinArt size={14} />
                      {formatCompactNumber(coins)}
                    </span>
                    <span
                      role="button"
                      tabIndex={0}
                      aria-label="Top Up Coins"
                      title="Open Coin Top-Up"
                      onClick={(e) => {
                        e.stopPropagation();
                        setReturnRootView('menu');
                        setActiveView('topup');
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          e.stopPropagation();
                          setReturnRootView('menu');
                          setActiveView('topup');
                        }
                      }}
                      className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 shadow-xs transition-transform hover:scale-105"
                    >
                      <Plus className="h-3 w-3 stroke-[3]" />
                    </span>
                  </div>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-slate-400 dark:text-slate-500" />
            </button>
          </section>

          {/* 3-Icon Quick Actions: Edit Profile, Shop, VIP Center */}
          <section className="grid grid-cols-3 gap-2.5 rounded-3xl border border-violet-100 bg-white p-3.5 text-center shadow-sm dark:border-white/10 dark:bg-[#0D1526]">
            <button
              type="button"
              onClick={() => {
                setReturnRootView('menu');
                setActiveView('edit');
              }}
              className="flex min-h-[76px] flex-col items-center justify-center gap-2 rounded-2xl transition hover:bg-violet-50/70 active:scale-95 dark:hover:bg-white/5"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-100 text-violet-600 dark:bg-cyan-500/15 dark:text-cyan-300">
                <Edit3 className="h-5 w-5" />
              </div>
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Edit Profile</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setReturnRootView('menu');
                setActiveView('shop');
              }}
              className="flex min-h-[76px] flex-col items-center justify-center gap-2 rounded-2xl transition hover:bg-amber-50/70 active:scale-95 dark:hover:bg-white/5"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
                <ShoppingBag className="h-5 w-5" />
              </div>
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Shop</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setReturnRootView('menu');
                if (onOpenVipModal) {
                  onOpenVipModal();
                } else {
                  setActiveView('vip');
                }
              }}
              className="flex min-h-[76px] flex-col items-center justify-center gap-2 rounded-2xl transition hover:bg-teal-50/70 active:scale-95 dark:hover:bg-white/5"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-100 text-teal-600 dark:bg-teal-500/15 dark:text-teal-300">
                <Crown className="h-5 w-5" />
              </div>
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">VIP Center</span>
            </button>
          </section>

          {/* Dark Mode is permanent; Light Mode toggle removed */}

          {/* Clean Me Activity Links */}
          <section className="divide-y divide-violet-100/70 overflow-hidden rounded-3xl border border-violet-100 bg-white shadow-sm dark:divide-white/5 dark:border-white/10 dark:bg-[#0D1526]">
            <button
              type="button"
              onClick={() => {
                setReturnRootView('menu');
                setActiveView('vip_benefits');
              }}
              className="flex min-h-[56px] w-full items-center justify-between px-4 py-3.5 text-left transition hover:bg-amber-50/70 dark:hover:bg-amber-500/10"
            >
              <div className="flex items-center gap-3.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400/25 to-purple-500/25 text-amber-600 dark:text-amber-300">
                  <Crown className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900 dark:text-white">
                    <span>VIP BENEFITS</span>
                    <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-black text-amber-700 dark:text-amber-300">
                      V1–V20
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Custom gifts, guard privacy, custom frame, packet art &amp; VIP 20 perks
                  </div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-400 dark:text-slate-500" />
            </button>

            <button
              type="button"
              onClick={() => {
                setReturnRootView('menu');
                setActiveView('badges');
              }}
              className="flex w-full items-center justify-between px-4 py-3.5 text-left transition hover:bg-violet-50/60 dark:hover:bg-white/5"
            >
              <div className="flex items-center gap-3.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
                  <Award className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">All Badge Gallery</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Explore Charm, VIP, Profile &amp; Room level badges
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {charmInfo.level >= 1 && <CharmBadgeArt level={charmInfo.level} size={24} />}
                <ChevronRight className="h-4 w-4 text-slate-400 dark:text-slate-500" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setReturnRootView('menu');
                setActiveView('visitors');
              }}
              className="flex w-full items-center justify-between px-4 py-3.5 text-left transition hover:bg-violet-50/60 dark:hover:bg-white/5"
            >
              <div className="flex items-center gap-3.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
                  <Eye className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                    <span>Visitors</span>
                    <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                      VIP
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    See who viewed your profile with exact visit times
                  </div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-400 dark:text-slate-500" />
            </button>

            <label className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3.5 transition hover:bg-violet-50/60 dark:hover:bg-white/5">
              <div className="flex items-center gap-3.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-fuchsia-100 text-fuchsia-600 dark:bg-fuchsia-500/15 dark:text-fuchsia-300">
                  <BellOff className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    Hide Server Gift Notifications
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Hide global top gift banners while keeping gifts &amp; charm active
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(userProfile.hideServerGiftNotifications)}
                onChange={(e) => onToggleHideServerGiftNotifications?.(e.target.checked)}
                className="h-4.5 w-4.5 shrink-0 accent-violet-600 dark:accent-cyan-400"
              />
            </label>

            <button
              type="button"
              onClick={() => {
                setReturnRootView('menu');
                setActiveView('rules');
              }}
              className="flex w-full items-center justify-between px-4 py-3.5 text-left transition hover:bg-violet-50/60 dark:hover:bg-white/5"
            >
              <div className="flex items-center gap-3.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                  <BookOpen className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    Terms &amp; Conditions and Game Rules
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    App policies, voice room rules, Ludo, Chess, Carrom &amp; Pool rules
                  </div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-400 dark:text-slate-500" />
            </button>

            <button
              type="button"
              onClick={() => {
                setReturnRootView('menu');
                setActiveView('invite');
              }}
              className="flex w-full items-center justify-between px-4 py-3.5 text-left transition hover:bg-violet-50/60 dark:hover:bg-white/5"
            >
              <div className="flex items-center gap-3.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <UserPlus className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">Invite Friend</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Code {referralSummary?.inviteCode || `OGV-${userProfile.publicId || userProfile.uid}`} (+25,000 Coins)
                  </div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-400 dark:text-slate-500" />
            </button>

            <button
              type="button"
              onClick={() => {
                setReturnRootView('menu');
                setActiveView('privacy');
              }}
              className="flex w-full items-center justify-between px-4 py-3.5 text-left transition hover:bg-violet-50/60 dark:hover:bg-white/5"
            >
              <div className="flex items-center gap-3.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300">
                  <Shield className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">Privacy &amp; Settings</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Visibility, notifications &amp; safety controls</div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-400 dark:text-slate-500" />
            </button>

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="flex w-full items-center justify-between px-4 py-3.5 text-left transition hover:bg-rose-50 dark:hover:bg-rose-500/10"
              >
                <div className="flex items-center gap-3.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
                    <LogOut className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-rose-600 dark:text-rose-300">Logout</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Sign out of your account</div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400 dark:text-slate-500" />
              </button>
            )}
          </section>
        </div>
      )}

      {walletFrozen && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800 dark:border-rose-400/50 dark:bg-rose-500/15 dark:text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-300" />
          <span>
            Wallet Frozen by Admin Moderation — Gift sending and Shop purchases are temporarily suspended. Contact Super Admin support for review.
          </span>
        </div>
      )}

      {purchaseNotice && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-200">
          <div>{purchaseNotice}</div>
          {mediaUploadPct !== null && (
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
              <div
                className="h-full bg-emerald-500 transition-all duration-200 dark:bg-emerald-400"
                style={{ width: `${mediaUploadPct}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* SUB-VIEW: VIP BENEFITS (VIP 1–20 User Privileges & Customization) */}
      {activeView === 'vip_benefits' && (
        <VipBenefitsSection
          userProfile={userProfile}
          vipLevel={effectiveVipLevel}
          vipStatus={vipStatus}
          authToken={authToken}
          onRefreshUserAccount={onRefreshUserAccount}
          onOpenVipUpgrade={() => {
            if (onOpenVipModal) {
              onOpenVipModal();
            } else {
              setActiveView('vip');
            }
          }}
          onOpenTopUp={() => {
            setReturnRootView('menu');
            setActiveView('topup');
          }}
          onOpenDiscover={onOpenDiscover}
          onJoinRoomById={onJoinRoom}
          onOpenRoomsHub={onOpenRoomsHub}
          onToggleHideGuardList={onToggleHideGuardList}
        />
      )}

      {/* SUB-VIEW: All Badge Gallery */}
      {activeView === 'badges' && (
        <AllBadgeGalleryView
          userProfile={userProfile}
          charm={charm}
          vipLevel={effectiveVipLevel}
          vipEarnedLevel={vipEarnedLevel}
          vipGrowth={vipGrowth}
          highestRoomLevel={highestUserRoomLevel}
          relationshipTags={relationshipTags}
          ownedTitles={ownedTitles}
          onBack={() => setActiveView(returnRootView)}
        />
      )}

      {/* Unified Premium Dark Profile View */}
      {activeView === 'profile' && (() => {
        const selfIdStr = userProfile.publicId || userProfile.uid;
        const myCpCharm = userProfile.cpPartner?.cpCharm ?? 0;
        const myCpLvl = getCpLevelInfo(myCpCharm);
        const activeRelTags = relationshipTags.filter((t) => !t.status || t.status === 'active');
        const seenTagKeys = new Set<string>();
        const dedupedRelTags = activeRelTags.filter((t) => {
          const k = `${String(t.tagType || '').toLowerCase()}::${String(t.partnerUid || '')}`;
          if (seenTagKeys.has(k)) return false;
          seenTagKeys.add(k);
          return true;
        });
        const displayRelTags = userProfile.cpPartner
          ? dedupedRelTags.filter(
              (t) =>
                !(
                  String(t.tagType || '').toLowerCase() === 'lover' &&
                  t.partnerUid === userProfile.cpPartner?.partnerUid
                )
            )
          : dedupedRelTags;

        const openMyCpDetailsModal = () => {
          if (!userProfile.cpPartner) return;
          setShowRingCollection(true);
        };
        void myCpLvl;

        const ownMomentsFeed =
          ownApiMoments.length > 0
            ? ownApiMoments
            : moments
                .filter(
                  (m) =>
                    m.authorUid === userProfile.uid ||
                    m.authorUid === selfIdStr
                )
                .map((m) => ({
                  id: m.id,
                  mediaType: m.mediaType || 'photo',
                  mediaUrl: m.mediaUrl ?? null,
                  caption: m.caption || m.mediaTitle || '',
                  likesCount: m.likes ?? 0,
                  commentsCount: 0,
                  createdAt: m.timestamp || '',
                }));
        const ownMomentsTotal = ownApiMomentsCount ?? ownMomentsFeed.length;

        const fallbackGiftWall =
          ownGiftWall.length > 0
            ? ownGiftWall
            : receivedGiftIds.slice(0, 12).map((gid) => {
                const giftMeta = gifts.find((g) => g.id === gid);
                return {
                  giftId: gid,
                  giftName: giftMeta?.name || 'Gift',
                  totalQty: 1,
                  artworkUrl: giftMeta?.customArtworkUrl ?? null,
                  giftNumber: giftMeta?.giftNumber ?? null,
                };
              });

        const fallbackOwnedRoomObj = rooms.find(
          (r) => r.ownerUid === userProfile.uid || r.ownerUid === selfIdStr
        );
        const resolvedOwnedRoom: ProfileOwnedRoom | null =
          ownOwnedRoom ??
          (fallbackOwnedRoomObj
            ? {
                roomId: fallbackOwnedRoomObj.id,
                roomCode: fallbackOwnedRoomObj.uid || fallbackOwnedRoomObj.id,
                title: fallbackOwnedRoomObj.title,
                dpUrl: fallbackOwnedRoomObj.dpUrl ?? null,
                level: Math.max(1, Number(fallbackOwnedRoomObj.level || 1)),
                isLocked: Boolean(
                  fallbackOwnedRoomObj.isRoomLocked || fallbackOwnedRoomObj.hasPasscode
                ),
                isOfficial: Boolean(fallbackOwnedRoomObj.isOfficial),
                online:
                  (fallbackOwnedRoomObj.listenerCount || 0) > 0 ||
                  Boolean(fallbackOwnedRoomObj.seats?.some((s) => Boolean(s.occupant))),
                liveParticipantsCount: fallbackOwnedRoomObj.listenerCount || 0,
              }
            : null);

        const selfMenuActions: ProfileMenuAction[] = [
          {
            id: 'edit-profile',
            label: 'Edit Profile',
            icon: <Edit3 className="h-4 w-4 text-amber-500" />,
            onClick: () => {
              setReturnRootView('profile');
              setActiveView('edit');
            },
          },
          {
            id: 'profile-effects',
            label: 'Profile Effects',
            icon: <Film className="h-4 w-4 text-violet-600" />,
            onClick: () => setShowAnimModal(true),
          },
          {
            id: 'my-titles',
            label: `My Titles (${ownedTitles.length})`,
            icon: <Award className="h-4 w-4 text-amber-600" />,
            onClick: () => setShowTitlesModal(true),
          },
          {
            id: 'guard-ranking',
            label: 'Guard Ranking',
            icon: <Shield className="h-4 w-4 text-sky-600" />,
            onClick: () => setShowGuardModal(true),
          },
          {
            id: 'joined-rooms',
            label: `Joined Rooms (${joinedRoomsList.length})`,
            icon: <DoorOpen className="h-4 w-4 text-indigo-600" />,
            onClick: () => setShowJoinedRoomsModal(true),
          },
          {
            id: 'copy-id',
            label: `Copy User ID (${selfIdStr})`,
            icon: <Copy className="h-4 w-4 text-slate-500" />,
            onClick: () => {
              navigator.clipboard?.writeText(selfIdStr).catch(() => {});
              setPurchaseNotice(`Copied ID ${selfIdStr}`);
              scheduleUiTimeout(() => setPurchaseNotice(null), 1800);
            },
          },
          {
            id: 'privacy-settings',
            label: 'Privacy & Settings',
            icon: <Settings className="h-4 w-4 text-slate-600" />,
            onClick: () => {
              setReturnRootView('profile');
              setActiveView('privacy');
            },
          },
        ];

        return (
          <div className="mx-auto w-full max-w-md overflow-x-clip rounded-3xl border border-purple-500/25 bg-[#0D111D] shadow-xl">
            <UserProfileView
              isSelf
              avatar={userProfile}
              displayName={userProfile.name}
              publicId={selfIdStr}
              vipLevel={vipStatus === 'Active' ? effectiveVipLevel : 0}
              charm={charm}
              userLevel={Math.max(1, Number(userProfile.userLevel || highestUserRoomLevel || 1))}
              equippedFrameId={equippedItems.frame}
              frameImageUrl={equippedFrame?.imageUrl}
              heroAnimUrl={userProfile.equippedProfileAnimationUrl}
              specialTitle={ownedTitles[0] ?? null}
              specialTitles={ownedTitles}
              isOnline
              lastSeenLabel="Online"
              authToken={authToken}
              moments={ownMomentsFeed}
              momentsCount={ownMomentsTotal}
              giftsReceived={Math.max(ownGiftsReceived, Number(giftsReceivedCount ?? 0))}
              totalGiftStars={ownTotalGiftStars}
              receivedGiftWall={fallbackGiftWall}
              cpPartner={userProfile.cpPartner ?? null}
              relationshipTags={displayRelTags}
              ownedRoom={resolvedOwnedRoom}
              menuActions={selfMenuActions}
              scrollMode="window"
              bottomBarMode="inline"
              onBack={() => setActiveView('menu')}
              onInspectUserById={onInspectUserById}
              onOpenVipModal={() => {
                setReturnRootView('profile');
                if (onOpenVipModal) {
                  onOpenVipModal();
                } else {
                  setActiveView('vip');
                }
              }}
              onOpenCharmModal={() => setShowCharmModal(true)}
              onOpenMoments={() => {
                setReturnRootView('profile');
                setActiveView('moments');
              }}
              onOpenGiftWall={() => {
                setReturnRootView('profile');
                setActiveView('gifts');
              }}
              onOpenCpPropose={() => {
                setReturnRootView('profile');
                setActiveView('cp');
              }}
              onOpenCpDetails={openMyCpDetailsModal}
              onOpenBffSection={() => {
                setReturnRootView('profile');
                setActiveView('cp');
              }}
              onSelectRelTag={(rel) => {
                const lvlInfo =
                  typeof rel.charmScore === 'number'
                    ? getRelationshipTagLevelInfo(rel.charmScore)
                    : { level: rel.level || 1 };
                setSelectedRelDetails({
                  tagType: rel.tagType,
                  level: lvlInfo.level,
                  charmScore: rel.charmScore ?? 0,
                  startedAt: rel.startedAt ?? null,
                  userA: {
                    uid: userProfile.uid,
                    publicId: selfIdStr,
                    name: userProfile.name,
                    photoUrl: userProfile.photoUrl ?? null,
                    equippedFrameId: equippedItems.frame ?? null,
                  },
                  userB: {
                    uid: rel.partnerUid,
                    publicId: rel.partnerUid,
                    name: rel.partnerName || rel.partnerUid,
                    photoUrl: rel.partnerPhotoUrl ?? null,
                    equippedFrameId: null,
                  },
                });
              }}
              onOpenEditProfile={() => {
                setReturnRootView('profile');
                setActiveView('edit');
              }}
              onJoinRoom={(id) => onJoinRoom(id)}
            />
          </div>
        );
      })()}

      {/* SUB-VIEW: Light Lavender & White Shop matching Reference UI */}
      {activeView === 'shop' && (
        <div className="relative mx-auto w-full max-w-md overflow-hidden rounded-3xl border border-violet-100 bg-gradient-to-b from-[#F8F6FF] via-[#F2EEFF] to-[#EAEBF8] pb-4 shadow-sm dark:border-violet-400/25 dark:from-[#0F1326] dark:via-[#12162E] dark:to-[#0A0D1B]">
          {/* Top Header: Back < + Crown & Shop + Inventory Pill */}
          <div className="flex items-center justify-between px-4 pt-3.5 pb-2.5">
            <button
              type="button"
              onClick={() => {
                if (cpReturnTarget) {
                  setAutoOpenCpTarget(cpReturnTarget.publicId);
                  setCpReturnTarget(null);
                  setActiveView('cp');
                  return;
                }
                setActiveView(returnRootView);
              }}
              aria-label="Back"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-violet-100 bg-white text-slate-700 shadow-xs hover:bg-violet-50 dark:border-white/15 dark:bg-[#1A1F38] dark:text-white dark:hover:bg-white/10"
            >
              <ChevronLeft className="h-4.5 w-4.5" />
            </button>

            <div className="relative flex flex-col items-center">
              <Crown className="-mb-0.5 h-4 w-4 text-amber-400" />
              <div className="flex items-center gap-2">
                <span className="h-1 w-5 rounded-full bg-gradient-to-r from-transparent via-violet-500 to-indigo-500" />
                <h2 className="font-display text-xl font-black tracking-tight text-indigo-900 dark:text-white">
                  Shop
                </h2>
                <span className="h-1 w-5 rounded-full bg-gradient-to-l from-transparent via-violet-500 to-indigo-500" />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShopCategory(shopCategory === 'inventory' ? 'ring' : 'inventory')}
              aria-label="My Inventory"
              title="My Inventory"
              className={`flex h-9 items-center gap-1.5 rounded-full border px-3 text-[11px] font-extrabold transition-colors ${
                shopCategory === 'inventory'
                  ? 'border-violet-600 bg-violet-600 text-white shadow-xs'
                  : 'border-violet-200 bg-white text-violet-800 shadow-xs hover:bg-violet-50 dark:border-amber-400/45 dark:bg-[#1E223D] dark:text-amber-300'
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>Inventory</span>
            </button>
          </div>

          {/* Balance Strip */}
          <div className="mx-3 mt-1 flex items-center justify-between rounded-2xl border border-violet-100 bg-white px-3.5 py-2 shadow-xs dark:border-white/10 dark:bg-[#171B33]">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Balance:</span>
            <div className="flex items-center gap-2.5 font-mono-tabular text-xs font-extrabold">
              <span className="inline-flex items-center gap-1 text-slate-900 dark:text-amber-300">
                <ZayroCoinArt size={15} />
                <span>{formatCompactNumber(coins)}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setReturnRootView('shop');
                  setActiveView('topup');
                }}
                aria-label="Top Up Coins"
                title="Open Coin Top-Up"
                className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 shadow-xs hover:scale-105"
              >
                <Plus className="h-3.5 w-3.5 stroke-[3]" />
              </button>
            </div>
          </div>

          {cpReturnTarget && (
            <div className="mx-3 mt-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-pink-400/40 bg-gradient-to-r from-pink-500/15 to-fuchsia-500/15 px-3.5 py-2 text-xs">
              <span className="font-bold text-pink-900 dark:text-pink-100">
                Buying Couple Ring for <strong>{cpReturnTarget.name}</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  setAutoOpenCpTarget(cpReturnTarget.publicId);
                  setCpReturnTarget(null);
                  setActiveView('cp');
                }}
                className="rounded-xl bg-gradient-to-r from-pink-500 to-fuchsia-600 px-3 py-1 text-[11px] font-black text-white shadow"
              >
                Return to Proposal →
              </button>
            </div>
          )}

          {/* Category Tabs */}
          <div className="mx-3 mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                {
                  id: 'ring',
                  label: 'Relationship',
                  icon: <Heart className="h-3 w-3 fill-current" />,
                },
                {
                  id: 'tokens',
                  label: 'Tag Tokens',
                  icon: <Sparkles className="h-3 w-3 text-pink-500 dark:text-pink-300" />,
                },
                {
                  id: 'decorations',
                  label: 'Frames',
                  icon: <Gift className="h-3 w-3 text-indigo-500 dark:text-cyan-300" />,
                },
                {
                  id: 'room_bg',
                  label: 'Room Background',
                  icon: <Image className="h-3 w-3 text-amber-500 dark:text-amber-300" />,
                },
                {
                  id: 'entry',
                  label: 'Room Entry Effects',
                  icon: <DoorOpen className="h-3 w-3 text-fuchsia-500 dark:text-fuchsia-300" />,
                },
                {
                  id: 'room_bubble',
                  label: 'Room Chat Bubble',
                  icon: <Sparkles className="h-3 w-3 text-cyan-500 dark:text-cyan-300" />,
                },
                {
                  id: 'private_bubble',
                  label: 'Private Chat Bubble',
                  icon: <Heart className="h-3 w-3 text-rose-500 dark:text-rose-300" />,
                },
                {
                  id: 'og_packet',
                  label: 'OG Packet',
                  icon: <OgPacketEnvelopeArt size={13} />,
                },
                {
                  id: 'inventory',
                  label: `My Inventory (${inventoryTotalCount})`,
                  icon: <ShoppingBag className="h-3 w-3 text-amber-500 dark:text-amber-300" />,
                },
                {
                  id: 'all',
                  label: 'All',
                  icon: <Gamepad2 className="h-3 w-3 text-teal-600 dark:text-teal-300" />,
                },
              ] as const
            ).map((cat) => {
              const active = shopCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setShopCategory(cat.id)}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold transition-all ${
                    active
                      ? 'bg-gradient-to-r from-violet-600 to-purple-500 text-white shadow-sm'
                      : 'border border-violet-100 bg-white text-slate-700 hover:bg-violet-50 dark:border-white/10 dark:bg-[#171B33] dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {cat.icon}
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>

          {/* Section Title Capsule */}
          <div className="mx-4 mt-2 mb-3 flex items-center justify-center gap-2 rounded-full border border-violet-200 bg-gradient-to-r from-violet-100 via-purple-200/80 to-pink-100 py-1.5 shadow-xs dark:border-violet-400/35 dark:from-[#1D1B38] dark:via-[#2A2250] dark:to-[#1D1B38]">
            <Crown className="h-3.5 w-3.5 text-amber-500 dark:text-amber-300" />
            <span className="font-display text-sm font-black tracking-wide text-indigo-950 dark:text-amber-100">
              {shopCategory === 'ring'
                ? 'Rings Collection'
                : shopCategory === 'tokens'
                  ? 'Relationship Tag Tokens (1 Charm / 5 Coins)'
                  : shopCategory === 'decorations'
                    ? 'Avatar & Seat Frames'
                    : shopCategory === 'room_bg'
                      ? 'Premium Room Backgrounds'
                      : shopCategory === 'entry'
                        ? 'Premium Room Entry Effects'
                        : shopCategory === 'room_bubble'
                          ? 'Room Chat Bubbles'
                          : shopCategory === 'private_bubble'
                            ? 'Private DM Chat Bubbles'
                            : shopCategory === 'voice'
                              ? 'Voice Room Effects'
                              : shopCategory === 'items'
                                ? 'Seat & Room Items'
                                : shopCategory === 'og_packet'
                                  ? 'OG Packet Store (INR UPI → Bag)'
                                  : shopCategory === 'inventory'
                                    ? 'My Inventory · Purchased Gear'
                                    : 'All OG VELOCITY Gear'}
            </span>
            <Crown className="h-3.5 w-3.5 text-amber-500 dark:text-amber-300" />
          </div>

          {/* Dedicated Curated Shop Room Backgrounds Grid (when on room_bg tab) */}
          {shopCategory === 'room_bg' && shopRoomBackgrounds.length > 0 && (
            <div className="mb-3 grid grid-cols-2 gap-2.5 px-3">
              {shopRoomBackgrounds.map((bg) => {
                const invId = `room-bg-${bg.id}`;
                const owned = ownedItemIds.includes(invId) || ownedItemIds.includes(bg.id);
                const imgSrc = resolveRoomBackgroundImage(bg.id, bg.thumbnailUrl || bg.imageUrl);
                const canAfford = coins >= bg.priceCoins;
                return (
                  <div
                    key={bg.id}
                    className="overflow-hidden rounded-2xl border border-amber-300/30 bg-[#14172a] text-white shadow"
                  >
                    <div className="relative h-28 w-full overflow-hidden">
                      <img src={imgSrc} alt={bg.name} className="h-full w-full object-cover" />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent p-2">
                        <div className="truncate text-xs font-extrabold text-amber-100">{bg.name}</div>
                        <div className="flex items-center justify-between text-[9px] text-amber-200/80">
                          <span>{bg.isAnimated ? 'Animated' : 'HD Static'}</span>
                          <span>{bg.validityDays ? `${bg.validityDays} Days` : 'Permanent'}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewBgItem(bg)}
                        className="absolute top-1.5 right-1.5 rounded-full bg-black/65 px-2 py-0.5 text-[9px] font-bold text-amber-200 backdrop-blur-sm hover:bg-black/85"
                      >
                        Preview
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-1.5 p-2">
                      <span className="text-[10px] font-black text-amber-300">
                        {formatCompactNumber(bg.priceCoins)} Coins
                      </span>
                      {owned ? (
                        <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-300">
                          Owned
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford || buyingBgId === bg.id}
                          onClick={async () => {
                            setBuyingBgId(bg.id);
                            try {
                              const resp = await apiFetch(`/api/room-backgrounds/${encodeURIComponent(bg.id)}/buy`, {
                                method: 'POST',
                              });
                              const data = await resp.json().catch(() => ({}));
                              if (!resp.ok) {
                                setPurchaseNotice(data?.error || 'Could not purchase Room Background.');
                              } else {
                                setPurchaseNotice(`Purchased ${bg.name}! Apply it from your Voice Room Backgrounds.`);
                                onRefreshUserAccount?.();
                              }
                            } finally {
                              setBuyingBgId(null);
                            }
                          }}
                          className="rounded-full bg-gradient-to-r from-amber-400 to-yellow-500 px-3 py-0.5 text-[10px] font-black text-slate-950 disabled:opacity-45"
                        >
                          {buyingBgId === bg.id ? '...' : 'Buy'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {shopCategory === 'og_packet' ? (
            <div className="space-y-3 px-3 pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/35 bg-[#1B1329] p-3">
                <div>
                  <div className="text-xs font-extrabold text-amber-200">My OG Packet Bag</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {effectiveOgPacketBag.length === 0 ? (
                      <span className="text-[11px] text-slate-400">
                        Empty — buy an OG Packet below via UPI to stock your Bag.
                      </span>
                    ) : (
                      effectiveOgPacketBag.map((b) => (
                        <span
                          key={b.packageId}
                          className="rounded-lg border border-amber-300/30 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-200"
                        >
                          {formatCompactNumber(b.coinsAmount)} ×{b.quantity}
                        </span>
                      ))
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowOgPacketHistory(true)}
                  className="shrink-0 rounded-xl bg-amber-400 px-3 py-1.5 text-[11px] font-black text-slate-950 hover:brightness-105"
                >
                  Bag &amp; History
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {ogPacketPackages.map((pkg) => {
                  const ownedQty =
                    effectiveOgPacketBag.find((b) => b.packageId === pkg.id)?.quantity ?? 0;
                  const busy = creatingOgPacketOrderId === pkg.id;
                  return (
                    <div
                      key={pkg.id}
                      className="flex flex-col items-center justify-between rounded-2xl border border-amber-400/30 bg-[#171B33] p-2.5 text-center shadow-sm"
                    >
                      <div className="text-xs font-black text-amber-300">
                        {formatCompactNumber(pkg.coinsAmount)}
                      </div>
                      <div className="text-[10px] font-semibold text-slate-300">OG Packet</div>
                      <div className="my-2 flex h-16 items-center justify-center">
                        <OgPacketEnvelopeArt
                          imageUrl={pkg.coverImageUrl}
                          size={58}
                          alt={pkg.label}
                        />
                      </div>
                      {ownedQty > 0 && (
                        <span className="mb-1.5 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[9px] font-bold text-emerald-300">
                          In Bag: ×{ownedQty}
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={busy || !onCreatePaymentOrder}
                        onClick={async () => {
                          if (!onCreatePaymentOrder) return;
                          setCreatingOgPacketOrderId(pkg.id);
                          try {
                            await onCreatePaymentOrder('og_packet', pkg.id);
                          } finally {
                            setCreatingOgPacketOrderId(null);
                          }
                        }}
                        className="w-full rounded-full bg-gradient-to-r from-red-600 via-orange-500 to-amber-400 py-1.5 text-[10px] font-black text-white shadow hover:brightness-105 disabled:opacity-50"
                      >
                        {busy ? 'Opening UPI...' : `₹${pkg.priceInr.toLocaleString()} · Buy`}
                      </button>
                    </div>
                  );
                })}
              </div>
              <p className="text-center text-[10px] text-slate-400">
                Purchased OG Packets are added to your OG Packet Bag upon Admin UPI verification (never directly to wallet coins).
              </p>
              <OgPacketHistoryModal
                open={showOgPacketHistory}
                onClose={() => setShowOgPacketHistory(false)}
              />
            </div>
          ) : null}

          {shopCategory === 'inventory' && visibleShopItems.length === 0 && (
            <div className="mx-3 mb-4 rounded-2xl border border-violet-100 bg-white p-5 text-center text-xs text-slate-600 shadow-xs dark:border-purple-400/30 dark:bg-[#120D1E]/90 dark:text-slate-300">
              <p>You have not purchased any items yet. Buy rings, frames, or entry effects in the Shop to see them here.</p>
              <button
                type="button"
                onClick={() => setShopCategory('ring')}
                className="mt-3 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-1.5 text-xs font-extrabold text-white"
              >
                Browse Rings
              </button>
            </div>
          )}

          {/* 3-Column Crisp Item Cards matching Shop Reference */}
          {shopCategory !== 'og_packet' && (
          <div className="grid grid-cols-3 gap-2.5 px-3 pb-2">
            {visibleShopItems.map((item) => {
              const isToken = item.category === 'token';
              const tokenQty = isToken ? tokenQtyById[item.id] ?? 0 : 0;
              const owned = isToken ? tokenQty > 0 : ownedItemIds.includes(item.id);
              const equipped = !isToken && equippedItems[item.category] === item.id;
              const canAfford = coins >= item.priceCoins;
              const coinLabel = `${formatCompactNumber(item.priceCoins)} Coin`;
              const cpReady = owned && item.category === 'ring' && (ringCpRemainingById[item.id] ?? 1) > 0;

              return (
                <div
                  key={item.id}
                  className="relative flex flex-col items-center justify-between overflow-hidden rounded-2xl border border-violet-100 bg-white/95 p-2 text-center shadow-xs dark:border-white/10 dark:bg-[#171B33]"
                >
                  <div className="line-clamp-1 w-full text-[10px] font-bold text-slate-800 dark:text-slate-100">
                    {item.name}
                  </div>
                  {isToken && tokenQty > 0 ? (
                    <span className="mt-0.5 rounded bg-pink-100 px-1.5 py-0.5 font-mono-tabular text-[8px] font-extrabold text-pink-700 uppercase dark:bg-pink-500/25 dark:text-pink-200">
                      Owned: ×{tokenQty}
                    </span>
                  ) : isToken ? (
                    <span className="mt-0.5 rounded bg-violet-100 px-1.5 py-0.5 font-mono-tabular text-[8px] font-extrabold text-violet-700 dark:bg-cyan-500/15 dark:text-cyan-200">
                      +{formatCompactNumber(Math.floor(item.priceCoins / 5))} Charm
                    </span>
                  ) : (
                    (shopCategory === 'inventory' || item.durationDays) && (
                      <div className="mt-0.5 flex flex-wrap items-center justify-center gap-1">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[8px] font-extrabold uppercase ${
                            ownedItemExpiries[item.id] || item.durationDays
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200'
                              : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                          }`}
                        >
                          {shopCategory === 'inventory'
                            ? formatRemainingDuration(ownedItemExpiries[item.id], item.durationDays)
                            : `${item.durationDays} Days`}
                        </span>
                        {shopCategory === 'inventory' && item.category === 'ring' && (tokenQtyById[item.id] ?? 1) > 1 && (
                          <span className="rounded bg-violet-100 px-1.5 py-0.5 font-mono text-[8px] font-extrabold text-violet-700 dark:bg-violet-500/25 dark:text-violet-200">
                            ×{tokenQtyById[item.id]}
                          </span>
                        )}
                        {shopCategory === 'inventory' && equipped && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[8px] font-black text-emerald-700 uppercase dark:text-emerald-300">
                            Equipped
                          </span>
                        )}
                      </div>
                    )
                  )}

                  {/* Cutout Art Preview */}
                  <div className="my-1.5 flex h-18 items-center justify-center bg-transparent">
                    {isToken ? (
                      <TokenSpriteArt
                        tokenNumber={item.tokenNumber ?? 1}
                        size={62}
                        alt={item.name}
                        imageUrl={item.imageUrl}
                      />
                    ) : item.ringNumber ? (
                      <RingSpriteArt
                        ringNumber={item.ringNumber}
                        size={68}
                        alt={item.name}
                        imageUrl={item.imageUrl}
                      />
                    ) : item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="h-16 w-16 rounded-xl object-contain"
                      />
                    ) : item.seatFrameNumber ? (
                      <SeatFrameSpriteArt
                        frameNumber={item.seatFrameNumber}
                        size={62}
                        alt={item.name}
                      />
                    ) : item.category === 'frame' ? (
                      <div
                        className="flex h-12 w-12 items-center justify-center rounded-full border-3 text-base"
                        style={{
                          borderColor: item.previewColor,
                          boxShadow: `0 0 10px ${item.previewColor}55`,
                        }}
                      >
                        {item.styleVariant === 'fire'
                          ? '🔥'
                          : item.styleVariant === 'ice'
                            ? '❄️'
                            : item.styleVariant === 'flower'
                              ? '🌸'
                              : item.styleVariant === 'chair'
                                ? '🪑'
                                : item.styleVariant === 'room'
                                  ? '🏛️'
                                  : '✨'}
                      </div>
                    ) : item.category === 'entry' ? (
                      <span className="text-3xl">
                        {item.styleVariant === 'car'
                          ? '🏎️'
                          : item.styleVariant === 'river'
                            ? '🌊'
                            : item.styleVariant === 'golden-palace'
                              ? '🏛️'
                              : item.styleVariant === 'throne'
                                ? '👑'
                                : item.styleVariant === 'crab'
                                  ? '🦀'
                                  : '🔥'}
                      </span>
                    ) : item.category === 'room-bubble' || item.category === 'private-bubble' || item.category === 'bubble' ? (
                      <div
                        className="flex h-12 w-24 items-center justify-center rounded-xl border px-2 text-[9px] font-bold text-white shadow-inner"
                        style={{
                          borderColor: item.previewColor || '#F59E0B',
                          background: item.imageUrl
                            ? `linear-gradient(rgba(10,12,24,0.6), rgba(10,12,24,0.68)), url(${item.imageUrl}) center/cover`
                            : `${item.previewColor || '#F59E0B'}33`,
                        }}
                      >
                        Hello OG!
                      </div>
                    ) : item.category === 'room-theme' ? (
                      <img
                        src={resolveRoomBackgroundImage(item.id, item.imageUrl)}
                        alt={item.name}
                        className="h-16 w-16 rounded-xl border border-amber-300/30 object-cover"
                      />
                    ) : (
                      <Sparkles className="h-8 w-8" style={{ color: item.previewColor }} />
                    )}
                  </div>

                  {(item.category === 'room-theme' ||
                    item.category === 'entry' ||
                    item.category === 'room-bubble' ||
                    item.category === 'private-bubble') && (
                    <button
                      type="button"
                      onClick={() => setPreviewShopItem(item)}
                      className="mb-1 text-[9px] font-bold text-violet-600 hover:underline dark:text-amber-300"
                    >
                      Live Preview
                    </button>
                  )}

                  {isToken && shopCategory === 'inventory' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setTagModalFeedback(null);
                        setTagModalTargetUid(friends[0]?.publicId || friends[0]?.uid || '');
                        setTagModalType('bro');
                        setTagModalToken(item);
                      }}
                      className="w-full rounded-full bg-gradient-to-r from-pink-500 to-rose-500 py-1 text-[10px] font-extrabold text-white hover:opacity-95"
                    >
                      Use Token (×{tokenQty})
                    </button>
                  ) : !isToken && owned && item.category === 'ring' && shopCategory !== 'inventory' ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (cpReady) {
                          setReturnRootView('shop');
                          setActiveView('cp');
                        } else {
                          onEquipShopItem(item);
                          setPurchaseNotice(
                            equipped ? `Unequipped ${item.name}.` : `Equipped ${item.name}!`
                          );
                        }
                      }}
                      className={`w-full rounded-full py-1 text-[10px] font-extrabold transition ${
                        cpReady
                          ? 'bg-gradient-to-r from-violet-600 to-purple-500 text-white shadow-xs hover:opacity-95'
                          : 'bg-violet-500/80 text-white/95 hover:bg-violet-600'
                      }`}
                    >
                      {cpReady ? '1× CP Ready' : 'CP Used'}
                    </button>
                  ) : !isToken && owned ? (
                    <button
                      type="button"
                      onClick={() => {
                        onEquipShopItem(item);
                        setPurchaseNotice(
                          equipped ? `Removed ${item.name} (kept in Inventory).` : `Equipped ${item.name}!`
                        );
                      }}
                      className={`min-h-[34px] w-full rounded-full py-1 text-[10px] font-extrabold transition ${
                        equipped
                          ? shopCategory === 'inventory'
                            ? 'border border-rose-400/50 bg-rose-500/15 text-rose-700 hover:bg-rose-500/25 dark:text-rose-200'
                            : 'bg-emerald-500 text-white hover:bg-emerald-600'
                          : 'bg-gradient-to-r from-violet-600 to-purple-500 text-white hover:opacity-95'
                      }`}
                    >
                      {shopCategory === 'inventory'
                        ? equipped
                          ? 'Remove'
                          : 'Use'
                        : equipped
                          ? 'Equipped'
                          : 'Use'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => {
                        onBuyShopItem(item);
                        setPurchaseNotice(
                          isToken ? `Purchased ${item.name}! Stack updated.` : `Unlocked ${item.name}!`
                        );
                      }}
                      className="inline-flex w-full items-center justify-center gap-1 rounded-full bg-gradient-to-r from-violet-600 to-purple-500 py-1 font-mono-tabular text-[10px] font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-45"
                    >
                      <ZayroCoinArt size={12} />
                      <span>{coinLabel}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          )}
        </div>
      )}

      {/* SUB-VIEW: Gold Shop / Coin Top-Up + VIP Shop + Offer Shop (Exact Reference Design) */}
      {(activeView === 'topup' || activeView === 'offers') && (
        <TopUpShopView
          initialTab={activeView === 'offers' ? 'offers' : 'coins'}
          coins={coins}
          vipLevel={effectiveVipLevel}
          vipStatus={vipStatus}
          coinPackages={coinPackages}
          vipPackages={vipPackages}
          grandOffers={grandOffers}
          firstTopupEligible={firstTopupEligible}
          firstVipEligible={firstVipEligible}
          orders={orders}
          purchaseNotice={purchaseNotice}
          onBack={() => setActiveView(returnRootView)}
          onCreatePaymentOrder={onCreatePaymentOrder}
          onBuyCoins={onBuyCoins}
          onBuyVip={onBuyVip}
          onReopenOrderModal={onReopenOrderModal}
          onNotice={setPurchaseNotice}
        />
      )}

      {/* SUB-VIEW: VIP Center & Gold Shop + Wallet Ledger */}
      {activeView === 'vip' && (() => {
        const expiryMs = vipExpiresAt ? new Date(vipExpiresAt).getTime() : 0;
        const daysUntilExpiry = expiryMs > Date.now() ? Math.ceil((expiryMs - Date.now()) / (24 * 60 * 60 * 1000)) : 0;
        const isExpiringSoon = vipStatus === 'Active' && expiryMs > 0 && daysUntilExpiry <= 7;
        const graceEndsFormatted = vipGraceEndsAt ? new Date(vipGraceEndsAt).toLocaleDateString() : null;
        const nextDecayFormatted = vipNextDecayAt ? new Date(vipNextDecayAt).toLocaleDateString() : null;
        const expiresFormatted = vipExpiresAt ? new Date(vipExpiresAt).toLocaleDateString() : null;
        const decayActiveAfterGrace = vipStatus !== 'Active' && !vipInGracePeriod && vipGrowth > 0 && Boolean(vipExpiresAt);

        return (
        <div className="space-y-5">
          <TopUpShopView
            initialTab="vip"
            coins={coins}
            vipLevel={effectiveVipLevel}
            vipStatus={vipStatus}
            coinPackages={coinPackages}
            vipPackages={vipPackages}
            grandOffers={grandOffers}
            firstTopupEligible={firstTopupEligible}
            firstVipEligible={firstVipEligible}
            orders={orders}
            purchaseNotice={purchaseNotice}
            onBack={() => setActiveView(returnRootView)}
            onCreatePaymentOrder={onCreatePaymentOrder}
            onBuyCoins={onBuyCoins}
            onBuyVip={onBuyVip}
            onReopenOrderModal={onReopenOrderModal}
            onNotice={setPurchaseNotice}
          />
          <VipBenefitsSection
            userProfile={userProfile}
            vipLevel={effectiveVipLevel}
            vipStatus={vipStatus}
            authToken={authToken}
            onRefreshUserAccount={onRefreshUserAccount}
            onOpenTopUp={() => {
              setReturnRootView('menu');
              setActiveView('topup');
            }}
            onOpenDiscover={onOpenDiscover}
            onJoinRoomById={onJoinRoom}
            onOpenRoomsHub={onOpenRoomsHub}
            onToggleHideGuardList={onToggleHideGuardList}
          />
          <div className="rounded-3xl border border-amber-200 bg-white p-6 shadow-sm dark:border-amber-400/25 dark:bg-[#0D1526] dark:shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-violet-100 pb-4 dark:border-white/10">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  My Membership · VIP Levels (Lv. 1 – 20)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Earn <strong className="text-amber-600 dark:text-amber-300">1 VIP Point per 100 Coins</strong> spent on eligible gifts while your VIP subscription is Active. All subscriptions start at VIP 1.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenVipModal?.()}
                className="transition-transform hover:scale-105"
                title="View VIP Privileges"
              >
                <VipBadgeArt level={effectiveVipLevel} size={50} />
              </button>
            </div>

            {/* VIP Expiry / Grace / Decay Alerts */}
            {isExpiringSoon && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-200">
                <span>
                  Your VIP subscription expires in <strong>{daysUntilExpiry} day(s)</strong> ({expiresFormatted}). Renew early to extend validity and prevent point decay!
                </span>
              </div>
            )}
            {vipStatus !== 'Active' && vipInGracePeriod && vipGrowth > 0 && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-cyan-300 bg-cyan-50 px-4 py-2.5 text-xs text-cyan-800 dark:border-cyan-400/40 dark:bg-cyan-500/15 dark:text-cyan-200">
                <span>
                  <strong>Grace Period Active ({vipGraceDays} days):</strong> Your VIP expired on {expiresFormatted || 'recently'}. Point decay is paused until <strong>{graceEndsFormatted}</strong> (Next decay: {nextDecayFormatted}). Renew to stop decay and restore VIP {Math.max(1, vipEarnedLevel || 1)}.
                </span>
              </div>
            )}
            {decayActiveAfterGrace && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs text-rose-800 dark:border-rose-400/45 dark:bg-rose-500/15 dark:text-rose-200">
                <span>
                  <strong>VIP Point Decay Active:</strong> Grace period ended ({graceEndsFormatted}). Remaining {vipGrowth.toLocaleString()} VIP points decay daily ({vipDecayConfig?.mode === 'percent' ? `${vipDecayConfig.dailyPercent}%/day` : `${vipDecayConfig?.dailyAmount ?? 50} pts/day`}). Renew any VIP plan to stop decay immediately!
                </span>
              </div>
            )}

            {/* Status Grid */}
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-violet-100 bg-slate-50 p-3 dark:border-white/10 dark:bg-[#132038]">
                <div className="text-[10px] font-bold text-slate-500 uppercase dark:text-slate-400">VIP Status</div>
                <div className={`mt-1 text-sm font-extrabold ${vipStatus === 'Active' ? 'text-emerald-600 dark:text-emerald-300' : 'text-rose-600 dark:text-rose-300'}`}>
                  {vipStatus}
                </div>
              </div>
              <div className="rounded-2xl border border-violet-100 bg-slate-50 p-3 dark:border-white/10 dark:bg-[#132038]">
                <div className="text-[10px] font-bold text-slate-500 uppercase dark:text-slate-400">VIP Level</div>
                <div className="mt-1 font-mono-tabular text-sm font-extrabold text-amber-600 dark:text-amber-300">
                  {vipStatus === 'Active' && effectiveVipLevel > 0
                    ? `VIP ${effectiveVipLevel}`
                    : vipEarnedLevel > 0
                      ? `Inactive (Saved Lv.${vipEarnedLevel})`
                      : 'Not Active'}
                </div>
              </div>
              <div className="rounded-2xl border border-violet-100 bg-slate-50 p-3 dark:border-white/10 dark:bg-[#132038]">
                <div className="text-[10px] font-bold text-slate-500 uppercase dark:text-slate-400">Expiry Date</div>
                <div className="mt-1 font-mono-tabular text-xs font-bold text-slate-900 dark:text-white">
                  {expiresFormatted || 'No Active Plan'}
                </div>
              </div>
              <div className="rounded-2xl border border-violet-100 bg-slate-50 p-3 dark:border-white/10 dark:bg-[#132038]">
                <div className="text-[10px] font-bold text-slate-500 uppercase dark:text-slate-400">Grace / Next Decay</div>
                <div className="mt-1 font-mono-tabular text-[11px] font-bold text-violet-700 dark:text-cyan-200">
                  {vipStatus === 'Active'
                    ? `${vipGraceDays}d grace after expiry`
                    : nextDecayFormatted
                      ? `Decay: ${nextDecayFormatted}`
                      : `${vipGraceDays}d grace`}
                </div>
              </div>
            </div>

            <div className="mt-4">
              <div className="flex items-center justify-between font-mono-tabular text-xs text-amber-700 dark:text-amber-300">
                <span>
                  {vipStatus === 'Active'
                    ? `Current VIP ${effectiveVipLevel} Growth: ${formatCompactNumber(vipGrowth)}`
                    : `Saved VIP Growth: ${formatCompactNumber(vipGrowth)} ${vipEarnedLevel > 0 ? `(Tier Lv.${vipEarnedLevel})` : ''}`}
                </span>
                {nextVipTier ? (
                  <span className="text-slate-500 dark:text-slate-400">
                    Next VIP {nextVipTier.level}: {formatCompactNumber(nextVipTier.minGrowth)}
                  </span>
                ) : (
                  <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-black tracking-wide text-amber-300">
                    MAX LEVEL
                  </span>
                )}
              </div>
              <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-violet-100 dark:bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-300"
                  style={{
                    width: `${
                      vipStatus !== 'Active'
                        ? 0
                        : nextVipTier
                          ? Math.min(100, Math.max(4, Math.round((vipGrowth / Math.max(1, nextVipTier.minGrowth)) * 100)))
                          : 100
                    }%`,
                  }}
                />
              </div>
            </div>

            {/* Entrance Effect Preview Banner */}
            <div
              className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-200 bg-gradient-to-r from-amber-50 via-violet-50 to-indigo-50 px-4 py-3 dark:border-amber-400/40 dark:from-[#1B1834] dark:to-[#070B14]"
            >
              <div className="flex items-center gap-3">
                <VipBadgeArt level={previewVipInfo.level} size={40} />
                <div>
                  <div className="text-xs font-semibold">
                    <span className="text-amber-600 dark:text-amber-300">Entrance Preview · </span>
                    <span style={getVipNameStyle(previewVipInfo.level)}>{previewVipInfo.title}</span>
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    {userProfile.name} entered
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">{previewVipInfo.perk}</div>
                </div>
              </div>
              <div className="font-mono-tabular text-xs font-bold text-amber-700 dark:text-amber-200">
                {formatCompactNumber(previewVipInfo.minGrowth)} Pts
              </div>
            </div>
          </div>

          {/* VIP Subscriptions handled in the TopUpShopView VIP Shop above */}

          {/* VIP Point Ledger & Subscription History */}
          {(vipPointLedger.length > 0 || vipSubscriptionHistory.length > 0) && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-3xl border border-violet-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0D1526] dark:shadow-xl">
                <h3 className="font-display text-base font-bold text-amber-600 dark:text-amber-300">VIP Point Ledger</h3>
                {vipPointLedger.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">No VIP point transactions recorded yet.</p>
                ) : (
                  <div className="mt-3 max-h-64 space-y-1.5 overflow-y-auto pr-1 text-xs">
                    {vipPointLedger.map((row) => (
                      <div key={row.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-[#132038]">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">{row.reason}</div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {row.eventType} · {new Date(row.createdAt).toLocaleString()}
                          </div>
                        </div>
                        <div className="text-right font-mono-tabular">
                          <div className={row.deltaPoints >= 0 ? 'font-bold text-emerald-600 dark:text-emerald-300' : 'font-bold text-rose-600 dark:text-rose-300'}>
                            {row.deltaPoints >= 0 ? `+${row.deltaPoints}` : row.deltaPoints} pts
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">Bal: {row.pointsAfter.toLocaleString()} (Lv.{row.vipLevelAfter})</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-3xl border border-violet-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0D1526] dark:shadow-xl">
                <h3 className="font-display text-base font-bold text-violet-700 dark:text-cyan-300">VIP Subscription History</h3>
                {vipSubscriptionHistory.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">No VIP subscriptions or grants recorded yet.</p>
                ) : (
                  <div className="mt-3 max-h-64 space-y-1.5 overflow-y-auto pr-1 text-xs">
                    {vipSubscriptionHistory.map((h) => (
                      <div key={h.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-[#132038]">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {h.packageName || h.actionType}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {h.reason || `${h.daysGranted} days`} · {new Date(h.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                        <div className="text-right font-mono-tabular">
                          <div className="font-bold text-amber-600 dark:text-amber-300">VIP {h.vipLevelAssigned}</div>
                          <div className="text-[10px] text-emerald-600 dark:text-emerald-300">
                            {h.expiresAtAfter ? `Exp: ${new Date(h.expiresAtAfter).toLocaleDateString()}` : `${h.daysGranted}d`}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Coin Top-Up & Orders handled in TopUpShopView above */}

          {/* Payment Orders Status Tracker */}
          {orders.length > 0 && (
            <div className="rounded-3xl border border-violet-100 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-[#0D1526] dark:shadow-xl">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">My UPI Payment Orders</h3>
              <div className="mt-3 space-y-2">
                {orders.map((ord) => (
                  <div
                    key={ord.orderId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-100 bg-slate-50 px-4 py-3 text-xs dark:border-white/10 dark:bg-[#132038]"
                  >
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {ord.packageName} · ₹{ord.amountInr} INR
                      </div>
                      <div className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                        {ord.orderId}
                        {ord.utrNumber ? ` · UTR: ${ord.utrNumber}` : ''}
                      </div>
                      {ord.reviewNote && (
                        <div className="mt-0.5 text-[11px] text-rose-600 dark:text-rose-300">Note: {ord.reviewNote}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase ${
                          ord.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                            : ord.status === 'rejected'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                              : ord.status === 'pending_review'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200'
                                : 'bg-violet-100 text-violet-700 dark:bg-cyan-500/20 dark:text-cyan-200'
                        }`}
                      >
                        {ord.status.replace('_', ' ')}
                      </span>
                      {ord.status === 'pending_proof' && onReopenOrderModal && (
                        <button
                          type="button"
                          onClick={() => onReopenOrderModal(ord)}
                          className="rounded-xl bg-violet-600 px-3 py-1.5 text-[11px] font-extrabold text-white dark:bg-cyan-500 dark:text-slate-950"
                        >
                          Submit UTR
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Wallet Transaction Ledger */}
          <div className="rounded-3xl border border-violet-100 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-[#0D1526] dark:shadow-xl">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">Wallet Ledger</h3>
            <div className="zayro-scroll mt-3 max-h-56 space-y-2 overflow-y-auto pr-1">
                {walletTransactions.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">No wallet transactions yet.</p>
                ) : (
                  walletTransactions.map((tx) => (
                    <div
                      key={tx.txId}
                      className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-[#132038]"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-slate-900 dark:text-white">{tx.description}</div>
                        <div className="font-mono-tabular text-[10px] text-slate-500 dark:text-slate-400">
                          {tx.txId} · Balance: {Number(tx.balanceAfter).toLocaleString()}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 font-mono-tabular font-extrabold ${
                          tx.amount >= 0 ? 'text-emerald-600 dark:text-emerald-300' : 'text-rose-600 dark:text-rose-300'
                        }`}
                      >
                        {tx.amount >= 0 ? `+${tx.amount.toLocaleString()}` : tx.amount.toLocaleString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* SUB-VIEW: Charm Levels (Lv. 1 - 21) & Joined Rooms */}
      {activeView === 'charm' && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-rose-200 bg-white p-6 shadow-sm dark:border-rose-400/25 dark:bg-[#0D1526] dark:shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-violet-100 pb-4 dark:border-white/10">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  Charm Levels (Lv. 1 – 30)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Current: Lv.{charmInfo.level} · {charm.toLocaleString()} Charm ·{' '}
                  {nextCharmInfo
                    ? `Need ${Math.max(1, nextCharmInfo.minCharm - charm).toLocaleString()} for Lv.${nextCharmInfo.level}`
                    : 'Max Charm Level Achieved'}
                </p>
              </div>
              {charmInfo.level > 0 ? (
                <CharmBadgeArt level={charmInfo.level} size={52} />
              ) : (
                <span className="rounded-full border border-violet-200 bg-violet-50 px-3 py-1 font-mono-tabular text-xs font-bold text-slate-700 dark:border-white/15 dark:bg-white/5 dark:text-slate-300">
                  Lv.0 · Unranked
                </span>
              )}
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5 md:grid-cols-7">
              {CHARM_LEVELS.map((tier) => {
                const unlocked = charm > 0 && charm >= tier.minCharm;
                const isCurrent = charmInfo.level === tier.level;
                return (
                  <div
                    key={tier.level}
                    className={`flex flex-col items-center rounded-2xl border p-3 text-center ${
                      isCurrent
                        ? 'border-rose-400 bg-rose-50 dark:bg-rose-500/15'
                        : unlocked
                          ? 'border-violet-100 bg-slate-50 dark:border-white/15 dark:bg-[#132038]'
                          : 'border-slate-200 bg-slate-100/70 opacity-65 dark:border-white/5 dark:bg-[#070B14]'
                    }`}
                  >
                    <CharmBadgeArt level={tier.level} size={48} />
                    <div className="mt-1.5 text-xs font-bold text-slate-900 dark:text-white">Lv.{tier.level}</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">{tier.series}</div>
                    <div className="mt-0.5 font-mono-tabular text-[11px] font-semibold text-rose-600 dark:text-rose-300">
                      {tier.minCharm.toLocaleString()}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-3xl border border-violet-100 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-[#0D1526]">
            <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">Joined Voice Rooms</h3>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {joinedRoomsList.length > 0
                ? joinedRoomsList.slice(0, 6).map((rm) => (
                    <div
                      key={rm.roomId}
                      className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3 dark:bg-[#132038]"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-slate-900 dark:text-white">{rm.title}</div>
                        <div className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                          Room Lv.{rm.level}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onJoinRoom(rm.roomId)}
                        className="shrink-0 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-bold text-white dark:bg-cyan-500 dark:text-slate-950"
                      >
                        Enter
                      </button>
                    </div>
                  ))
                : rooms.slice(0, 3).map((rm) => (
                    <div
                      key={rm.id}
                      className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3 dark:bg-[#132038]"
                    >
                      <div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">{rm.title}</div>
                        <div className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                          Room Lv.{rm.level}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onJoinRoom(rm.id)}
                        className="rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-bold text-white dark:bg-cyan-500 dark:text-slate-950"
                      >
                        Enter
                      </button>
                    </div>
                  ))}
            </div>
          </div>
        </div>
      )}

      {/* SUB-VIEW: Edit Profile & Photo Management */}
      {activeView === 'edit' && (
        <form
          onSubmit={handleSaveProfile}
          className="space-y-5 rounded-3xl border border-violet-100 bg-white p-5 shadow-sm dark:border-cyan-500/20 dark:bg-[#0D1526] dark:shadow-2xl sm:p-6"
        >
          {/* Top Header: < | Edit Profile | Save */}
          <div className="flex items-center justify-between border-b border-violet-100 pb-3 dark:border-white/10">
            <button
              type="button"
              onClick={() => setActiveView(returnRootView === 'menu' ? 'menu' : 'profile')}
              aria-label="Back"
              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-700 hover:bg-violet-50 dark:text-slate-200 dark:hover:bg-white/10"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">Edit Profile</h2>
            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 px-4 py-1.5 text-xs font-extrabold text-white shadow hover:brightness-105 dark:from-cyan-500 dark:to-teal-400 dark:text-slate-950"
            >
              Save
            </button>
          </div>

          {savedBanner && (
            <div className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 py-2 text-xs font-bold text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-300">
              <Check className="h-4 w-4" />
              Profile &amp; Photo Settings Saved
            </div>
          )}

          {/* Cover Photo Preview + Avatar Overlap + Photo Management Controls */}
          <div className="space-y-3 pt-1">
            <div className="relative h-28 w-full overflow-hidden rounded-2xl border border-violet-200/80 bg-gradient-to-br from-[#EFE9FF] via-[#FCEEF6] to-[#FFF4D6] dark:border-white/15">
              {userProfile.coverUrl ? (
                <img
                  src={userProfile.coverUrl}
                  alt="Cover preview"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xs font-semibold text-slate-500">
                  Default Cover Banner
                </div>
              )}
              <label className="absolute right-2.5 bottom-2.5 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-[11px] font-bold text-white backdrop-blur-sm transition hover:bg-black/75">
                <Camera className="h-3.5 w-3.5" />
                <span>Change Cover</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleCoverPhotoUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex flex-col items-center gap-3 pt-1">
              <div className="relative overflow-visible">
                <AvatarArt avatar={userProfile} size={88} frameId={equippedItems.frame} frameImageUrl={equippedFrame?.imageUrl} />
                <label
                  title="Change Profile Photo"
                  className="absolute right-0 bottom-0 z-20 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-violet-600 text-white shadow hover:bg-violet-500 dark:border-[#0D1526] dark:bg-cyan-400 dark:text-slate-950 dark:hover:bg-cyan-300"
                >
                  <Camera className="h-4 w-4" />
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarPhotoUpload}
                    className="hidden"
                  />
                </label>
              </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3 py-1.5 text-[11px] font-semibold text-violet-700 hover:bg-violet-100 dark:border-cyan-400/35 dark:bg-[#132038] dark:text-cyan-200 dark:hover:bg-[#192946]">
                <Upload className="h-3.5 w-3.5" />
                <span>Cover Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleCoverPhotoUpload}
                  className="hidden"
                />
              </label>
              {userProfile.photoUrl && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdateProfile({ photoUrl: '' });
                    setPurchaseNotice('Profile photo removed.');
                  }}
                  className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-200 dark:hover:bg-rose-500/25"
                >
                  Remove Photo
                </button>
              )}
              {userProfile.coverUrl && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdateProfile({ coverUrl: '' });
                    setPurchaseNotice('Cover photo removed.');
                  }}
                  className="rounded-xl border border-slate-200 bg-slate-100 px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 dark:border-white/15 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
                >
                  Reset Cover
                </button>
              )}
            </div>
            </div>
          </div>

          {/* Name */}
          <div>
            <label htmlFor="prof-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Display Name
            </label>
            <input
              id="prof-name"
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-violet-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/10 dark:bg-[#132038] dark:text-white dark:focus:border-cyan-400"
            />
          </div>

          {/* Bio with 100-char counter */}
          <div>
            <label htmlFor="prof-bio" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Bio
            </label>
            <textarea
              id="prof-bio"
              rows={3}
              maxLength={100}
              value={bioInput}
              onChange={(e) => setBioInput(e.target.value.slice(0, 100))}
              className="mt-1.5 w-full resize-none rounded-xl border border-violet-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/10 dark:bg-[#132038] dark:text-white dark:focus:border-cyan-400"
            />
            <div className="mt-1 text-right font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
              {bioInput.length}/100
            </div>
          </div>

          {/* Gender */}
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Gender</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">locked for 48 hours after a change</span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(['Male', 'Female', 'Other'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGenderInput(g)}
                  className={`rounded-xl py-2.5 text-xs font-bold transition-colors ${
                    genderInput === g
                      ? 'border border-violet-500 bg-violet-100 text-violet-900 dark:border-cyan-400 dark:bg-cyan-500/20 dark:text-white'
                      : 'border border-violet-100 bg-slate-50 text-slate-600 hover:bg-violet-50 dark:border-white/5 dark:bg-[#132038] dark:text-slate-300 dark:hover:bg-[#192946]'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          {/* Country */}
          <div>
            <label htmlFor="prof-country" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Country
            </label>
            <select
              id="prof-country"
              value={countryInput}
              onChange={(e) => setCountryInput(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-violet-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/10 dark:bg-[#132038] dark:text-white dark:focus:border-cyan-400"
            >
              <option value="India">🇮🇳 India</option>
              <option value="United States">🇺🇸 United States</option>
              <option value="UAE">🇦🇪 UAE</option>
              <option value="United Kingdom">🇬🇧 United Kingdom</option>
              <option value="Canada">🇨🇦 Canada</option>
              <option value="Singapore">🇸🇬 Singapore</option>
            </select>
          </div>

          {/* Verified Gmail (Locked) */}
          <div>
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">Verified Gmail</div>
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-100 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-white/10 dark:bg-[#132038]">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-emerald-500 dark:text-emerald-400" />
                <span className="truncate text-slate-700 dark:text-slate-200">
                  {userProfile.email || 'Verified @gmail.com'}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-emerald-500 dark:text-emerald-400" />
                <span className="font-mono-tabular text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">
                  VERIFIED
                </span>
              </div>
            </div>
          </div>

          {/* User ID (Permanent) */}
          <div className="border-t border-violet-100 pt-3 dark:border-white/10">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">User ID (Permanent)</div>
            <div className="mt-1 flex items-center justify-between gap-2 rounded-xl border border-violet-100 bg-slate-50 px-3 py-2.5 font-mono-tabular text-xs text-slate-700 dark:border-white/10 dark:bg-[#070B14] dark:text-slate-300">
              <span className="inline-flex items-center gap-2">
                <Lock className="h-3.5 w-3.5 text-amber-500 dark:text-amber-300" />
                <span>{userProfile.publicId || userProfile.uid}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  const idToCopy = userProfile.publicId || userProfile.uid;
                  navigator.clipboard?.writeText(idToCopy).catch(() => {});
                  setCopiedOwnId(true);
                  scheduleUiTimeout(() => setCopiedOwnId(false), 1800);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-violet-100 px-2.5 py-1 text-[10px] font-bold text-violet-700 hover:bg-violet-200 dark:bg-white/10 dark:text-cyan-200 dark:hover:bg-white/20"
              >
                {copiedOwnId ? <Check className="h-3 w-3 text-emerald-500 dark:text-emerald-400" /> : <Copy className="h-3 w-3" />}
                <span>{copiedOwnId ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Reference Gift Wall (Gift Wall | Gift Badge | Received Latest 10) */}
      {activeView === 'gifts' && (
        <GiftWallModalView
          avatar={userProfile}
          displayName={userProfile.name}
          userId={userProfile.publicId || userProfile.uid}
          vipLevel={effectiveVipLevel}
          charm={charm}
          giftsReceived={ownGiftsReceived}
          equippedFrameId={equippedItems.frame}
          frameImageUrl={equippedFrame?.imageUrl}
          giftWall={ownGiftWall}
          receivedHistory={ownGiftHistory}
          totalCatalogGifts={ownTotalCatalogGifts}
          onClose={() => setActiveView(returnRootView)}
        />
      )}

      {/* SUB-VIEW: Moments */}
      {activeView === 'moments' && (() => {
        const selfIdStr = userProfile.publicId || userProfile.uid;
        const combinedMoments =
          ownApiMoments.length > 0
            ? ownApiMoments
            : moments
                .filter((m) => m.authorUid === userProfile.uid || m.authorUid === selfIdStr)
                .map((m) => ({
                  id: m.id,
                  mediaType: m.mediaType || 'photo',
                  mediaUrl: m.mediaUrl ?? null,
                  caption: m.caption || m.mediaTitle || '',
                  likesCount: m.likes ?? 0,
                  commentsCount: 0,
                  createdAt: m.timestamp || '',
                }));
        return (
          <div className="rounded-3xl border border-violet-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0D1526]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-white/10">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveView(returnRootView === 'menu' ? 'menu' : 'profile')}
                  aria-label="Back to Profile"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-white/10 dark:text-white"
                >
                  <ChevronLeft className="h-4.5 w-4.5" />
                </button>
                <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  My Moments ({ownApiMomentsCount ?? combinedMoments.length})
                </h2>
              </div>
            </div>
            {combinedMoments.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">No moments posted yet.</p>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {combinedMoments.map((m) => (
                  <div
                    key={m.id}
                    className="overflow-hidden rounded-2xl border border-slate-100 bg-slate-50 dark:border-white/10 dark:bg-[#132038]"
                  >
                    {m.mediaUrl && m.mediaType !== 'video' ? (
                      <img
                        src={m.mediaUrl}
                        alt={m.caption || 'Moment'}
                        loading="lazy"
                        className="h-44 w-full object-cover"
                      />
                    ) : m.mediaUrl && m.mediaType === 'video' ? (
                      <video
                        src={m.mediaUrl}
                        controls
                        playsInline
                        preload="metadata"
                        className="h-44 w-full bg-black object-cover"
                      />
                    ) : null}
                    <div className="p-3 text-xs">
                      <p className="text-slate-700 dark:text-slate-200">{m.caption || 'Moment'}</p>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                        <span>❤️ {m.likesCount} · 💬 {m.commentsCount}</span>
                        {m.createdAt && (
                          <span>
                            {Number.isNaN(Date.parse(m.createdAt))
                              ? m.createdAt
                              : new Date(m.createdAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* SUB-VIEW: CP Couple Hub, Ring Collection & Relationship Tag Tokens */}
      {activeView === 'cp' && (
        <CpCoupleHub
          authToken={authToken}
          userProfile={userProfile}
          coins={coins}
          friends={friends}
          shopItems={catalogItems}
          ownedItemIds={ownedItemIds}
          equippedItems={equippedItems}
          ringCpRemainingById={ringCpRemainingById}
          cpRequests={cpRequests}
          gifts={gifts}
          rooms={rooms}
          activeRoom={activeRoom}
          isMicMuted={isMicMuted}
          onOpenRingBox={() => setShowRingCollection(true)}
          onOpenShopRings={() => {
            setShopCategory('ring');
            setActiveView('shop');
          }}
          onBuyShopItem={onBuyShopItem}
          onEquipShopItem={onEquipShopItem}
          onProposeCp={onProposeCp}
          onRespondCpRequest={onRespondCpRequest}
          onCancelCpRequest={onCancelCpRequest}
          onBreakCp={onBreakCp}
          onSendGift={onSendGift}
          onJoinRoom={onJoinRoom}
          onOpenCreateRoom={onOpenCreateRoom}
          onInspectUserById={onInspectUserById}
          onOpenDirectChat={onOpenDirectChat}
          onBackToProfile={() => setActiveView('profile')}
          onBuyRingForCpTarget={(target) => {
            setCpReturnTarget(target);
            setShopCategory('ring');
            setReturnRootView('cp');
            setActiveView('shop');
          }}
          autoOpenCpTargetPublicId={autoOpenCpTarget}
          onClearAutoOpenCpTarget={() => setAutoOpenCpTarget(null)}
          cpRealtimeTick={cpRealtimeTick}
          onOpenCpDetailCard={() => {
            if (!userProfile.cpPartner) return;
            const cpLvl = getCpLevelInfo(userProfile.cpPartner.cpCharm ?? 0);
            setSelectedRelDetails({
              tagType: 'lover',
              level: cpLvl.level,
              charmScore: userProfile.cpPartner.cpCharm ?? 0,
              startedAt: userProfile.cpPartner.since ?? null,
              ringNumber: userProfile.cpPartner.ringNumber ?? null,
              ringName: userProfile.cpPartner.ringName ?? null,
              userA: {
                uid: userProfile.uid,
                publicId: userProfile.publicId || userProfile.uid,
                name: userProfile.name,
                photoUrl: userProfile.photoUrl ?? null,
                equippedFrameId: equippedItems.frame ?? null,
              },
              userB: {
                uid: userProfile.cpPartner.partnerUid,
                publicId: userProfile.cpPartner.partnerUid,
                name: userProfile.cpPartner.partnerName,
                photoUrl: userProfile.cpPartner.partnerPhotoUrl ?? null,
                equippedFrameId: null,
              },
            });
          }}
          onNotice={(msg) => setPurchaseNotice(msg)}
        >
          {/* Relationship Tag Tokens, Requests & Active Bonds */}
          <div className="space-y-3 rounded-2xl border border-pink-200 bg-pink-50/40 p-4 dark:border-pink-400/25 dark:bg-[#132038]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Relationship Tag Tokens &amp; Requests ({relationshipTags.length})
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Buy stackable Tag Tokens in the Shop and send a tag request (Bro, Bestie, Sister, Soulmate, Lover, Confident). Accepting grants +1 Charm per 5 Token Coins.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShopCategory('tokens');
                  setActiveView('shop');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 px-3 py-1.5 text-xs font-extrabold text-white shadow hover:brightness-110"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Buy Tag Tokens</span>
              </button>
            </div>

            {(() => {
              const ownedTokens = catalogItems.filter(
                (i) => i.category === 'token' && (tokenQtyById[i.id] ?? 0) > 0
              );
              if (ownedTokens.length === 0) return null;
              return (
                <div className="flex flex-wrap gap-2">
                  {ownedTokens.map((tok) => (
                    <button
                      key={tok.id}
                      type="button"
                      onClick={() => {
                        setTagModalFeedback(null);
                        setTagModalTargetUid(friends[0]?.publicId || friends[0]?.uid || '');
                        setTagModalType('bro');
                        setTagModalToken(tok);
                      }}
                      className="inline-flex items-center gap-2 rounded-xl border border-pink-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 hover:border-pink-500 dark:border-pink-400/35 dark:bg-[#070B14] dark:text-white dark:hover:border-pink-400"
                    >
                      <TokenSpriteArt
                        tokenNumber={tok.tokenNumber ?? 1}
                        imageUrl={tok.imageUrl}
                        size={22}
                        alt={tok.name}
                      />
                      <span>{tok.name}</span>
                      <span className="rounded bg-pink-100 px-1.5 py-0.5 font-mono-tabular text-[10px] text-pink-700 dark:bg-pink-500/25 dark:text-pink-200">
                        ×{tokenQtyById[tok.id] ?? 0}
                      </span>
                    </button>
                  ))}
                </div>
              );
            })()}

            {relationshipTags.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No active or pending relationship tags yet.
              </p>
            ) : (
              <div className="space-y-2">
                {relationshipTags.map((rel) => {
                  const def = getRelationshipTagDef(rel.tagType);
                  const lvlInfo = getRelationshipTagLevelInfo(rel.charmScore);
                  const previewCharm = Math.floor(Number(rel.tokenCoinValue ?? 0) / 5);
                  return (
                    <div
                      key={rel.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-100 bg-white p-3 text-xs dark:border-white/10 dark:bg-[#070B14]"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-b ${def.gradient} text-lg shadow`}
                        >
                          {def.emoji}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                            <span>{def.label}</span>
                            <span className="rounded bg-violet-100 px-1.5 py-0.5 font-mono-tabular text-[10px] text-violet-700 dark:bg-white/10 dark:text-cyan-200">
                              Lv.{lvlInfo.level}
                            </span>
                            <span className="text-slate-600 dark:text-slate-300">· {rel.partnerName} ({rel.partnerUid})</span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            Status: <span className="font-bold uppercase text-amber-600 dark:text-amber-300">{rel.status}</span>
                            {previewCharm > 0 && rel.status === 'pending'
                              ? ` · Grants +${previewCharm.toLocaleString()} Charm on Accept`
                              : ` · ${rel.charmScore.toLocaleString()} Tag Charm`}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {rel.status === 'pending' && rel.isIncoming && (
                          <>
                            <button
                              type="button"
                              onClick={() => onRespondRelationshipTag?.(rel.id, true)}
                              className="rounded-xl bg-emerald-500 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-emerald-600 dark:text-slate-950 dark:hover:bg-emerald-400"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => onRespondRelationshipTag?.(rel.id, false)}
                              className="rounded-xl bg-slate-200 px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-rose-100 hover:text-rose-700 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-rose-500/25 dark:hover:text-rose-200"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {rel.status === 'pending' && !rel.isIncoming && (
                          <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[10px] font-bold text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200">
                            Pending Acceptance
                          </span>
                        )}
                        {rel.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => onEndRelationshipTag?.(rel.id)}
                            className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-200 dark:hover:bg-rose-500/25"
                          >
                            End Tag
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </CpCoupleHub>
      )}

      {/* SUB-VIEW: VIP Profile Visitors */}
      {activeView === 'visitors' && (
        <div className="space-y-4 rounded-3xl border border-violet-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0D1526]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                  Profile Visitors
                </h2>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                  VIP EXCLUSIVE
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Real profile views sorted newest first · Blocked users &amp; self-visits are excluded
              </p>
            </div>
            {!visitorsVipRequired && (
              <span className="rounded-full bg-violet-100 px-3 py-1 font-mono-tabular text-xs font-bold text-violet-700 dark:bg-white/10 dark:text-violet-200">
                {visitorsTotal} Visits
              </span>
            )}
          </div>

          {visitorsLoading ? (
            <div className="rounded-2xl border border-violet-100 bg-slate-50 p-6 text-center text-xs text-slate-500 dark:border-white/10 dark:bg-[#132038] dark:text-slate-400">
              Loading profile visitors...
            </div>
          ) : visitorsVipRequired ? (
            <div className="space-y-3 rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-violet-50 p-6 text-center dark:border-amber-400/30 dark:from-amber-500/10 dark:via-[#132038] dark:to-violet-950/30">
              <Crown className="mx-auto h-9 w-9 text-amber-500" />
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                VIP Membership Required
              </h3>
              <p className="mx-auto max-w-sm text-xs text-slate-600 dark:text-slate-300">
                Upgrade or renew VIP to view real-time visitors who open your profile, including their exact visit date and time.
              </p>
              <button
                type="button"
                onClick={() => (onOpenVipModal ? onOpenVipModal() : setActiveView('vip'))}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:opacity-95"
              >
                <Crown className="h-4 w-4" />
                <span>Activate VIP</span>
              </button>
            </div>
          ) : visitorsList.length === 0 ? (
            <div className="rounded-2xl border border-violet-100 bg-slate-50 p-6 text-center text-xs text-slate-500 dark:border-white/10 dark:bg-[#132038] dark:text-slate-400">
              No profile visits recorded yet. Real member visits will appear here automatically.
            </div>
          ) : (
            <div className="space-y-2">
              {visitorsList.map((v) => {
                const dt = new Date(v.visitedAt);
                const dateLabel = Number.isNaN(dt.getTime())
                  ? v.visitedAt
                  : `${dt.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} · ${dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onInspectUserById?.(v.publicId || v.visitorUid)}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl border border-violet-100 bg-slate-50/80 px-3.5 py-2.5 text-left transition hover:border-violet-300 dark:border-white/10 dark:bg-[#132038] dark:hover:border-cyan-400/40"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <AvatarCircle src={v.photoUrl} alt={v.displayName} fallbackText={v.displayName} sizeClass="h-[42px] w-[42px]" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
                            {v.displayName}
                          </span>
                          {v.vipLevel >= 1 && <VipBadgeArt level={v.vipLevel} size={18} />}
                        </div>
                        <div className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                          ID: {v.publicId}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="inline-flex items-center gap-1 font-mono-tabular text-[10px] font-semibold text-violet-700 dark:text-cyan-300">
                        <Clock className="h-3 w-3" />
                        <span>{dateLabel}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400">
            Privacy Notice: Profile visits are logged securely on the server only when another member opens your profile. Visits from users who enable Hide Last Seen or who are blocked are respected according to privacy rules.
          </div>
        </div>
      )}

      {/* SUB-VIEW: Terms & Conditions and Game Rules */}
      {activeView === 'rules' && (() => {
        const filteredDocs = rulesDocs.filter(
          (doc) => rulesCategoryFilter === 'all' || doc.category === rulesCategoryFilter
        );
        const activeDoc =
          rulesDocs.find((d) => d.slug === selectedRuleSlug) ?? filteredDocs[0] ?? null;
        return (
          <div className="space-y-4 rounded-3xl border border-violet-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0D1526]">
            <div>
              <div className="flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-violet-600 dark:text-cyan-300" />
                <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                  Terms &amp; Conditions and Game Rules
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Official OG VELOCITY policies, community guidelines, voice room rules, gifting rules, and fair-play game rules.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'policy', label: 'Policies' },
                  { id: 'community', label: 'Community & Rooms' },
                  { id: 'game_rule', label: 'Game Rules' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRulesCategoryFilter(tab.id)}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                    rulesCategoryFilter === tab.id
                      ? 'bg-violet-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {rulesLoading ? (
              <div className="rounded-2xl border border-violet-100 bg-slate-50 p-6 text-center text-xs text-slate-500 dark:border-white/10 dark:bg-[#132038]">
                Loading official rules &amp; policies...
              </div>
            ) : filteredDocs.length === 0 ? (
              <div className="rounded-2xl border border-violet-100 bg-slate-50 p-6 text-center text-xs text-slate-500 dark:border-white/10 dark:bg-[#132038]">
                No documents available in this category.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="space-y-1.5 md:col-span-5">
                  {filteredDocs.map((doc) => {
                    const selected = activeDoc?.slug === doc.slug;
                    return (
                      <button
                        key={doc.slug}
                        type="button"
                        onClick={() => setSelectedRuleSlug(doc.slug)}
                        className={`flex w-full items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left transition ${
                          selected
                            ? 'border-violet-500 bg-violet-50 text-violet-900 dark:border-cyan-400 dark:bg-cyan-500/15 dark:text-white'
                            : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-violet-300 dark:border-white/10 dark:bg-[#132038] dark:text-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold">{doc.title}</div>
                          <div className="mt-0.5 font-mono-tabular text-[10px] text-slate-500 dark:text-slate-400">
                            v{doc.version} · {new Date(doc.updatedAt).toLocaleDateString()}
                          </div>
                        </div>
                        {doc.acknowledged ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                        ) : doc.needsAcknowledgement ? (
                          <span className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                            Review
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                {activeDoc && (
                  <div className="flex flex-col justify-between space-y-3 rounded-2xl border border-violet-100 bg-slate-50 p-4 md:col-span-7 dark:border-white/10 dark:bg-[#132038]">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5 dark:border-white/10">
                        <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                          {activeDoc.title}
                        </h3>
                        <span className="font-mono-tabular text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                          Version {activeDoc.version} · Updated {new Date(activeDoc.updatedAt).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="mt-3 whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                        {activeDoc.content}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-3 dark:border-white/10">
                      {activeDoc.acknowledged ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Acknowledged (v{activeDoc.acknowledgedVersion || activeDoc.version})</span>
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Please review and acknowledge these rules.
                        </span>
                      )}
                      {!activeDoc.acknowledged && (
                        <button
                          type="button"
                          disabled={acknowledgingSlug === activeDoc.slug}
                          onClick={() => void handleAcknowledgeRule(activeDoc.slug)}
                          className="rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-50"
                        >
                          {acknowledgingSlug === activeDoc.slug ? 'Saving...' : 'I Acknowledge'}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* SUB-VIEW: Privacy & Settings */}
      {activeView === 'privacy' && (
        <div className="space-y-4 rounded-3xl border border-violet-100 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-[#0D1526]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Settings className="h-5 w-5 text-violet-600 dark:text-cyan-300" />
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Privacy &amp; Settings
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('edit')}
              className="rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-violet-500 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
            >
              Open Full Edit Profile
            </button>
          </div>

          {/* Photo Management Panel inside Settings */}
          <div className="rounded-2xl border border-violet-100 bg-slate-50 p-4 dark:border-cyan-400/20 dark:bg-[#132038]">
            <div className="text-sm font-bold text-slate-900 dark:text-white">Photo Management</div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Update, crop, or clear your profile photo and cover banner
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              <AvatarArt
                avatar={userProfile}
                size={44}
                frameId={equippedItems.frame}
                frameImageUrl={equippedFrame?.imageUrl}
              />
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-2 text-xs font-bold text-white hover:bg-violet-500 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400">
                <Camera className="h-3.5 w-3.5" />
                <span>Change Profile Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarPhotoUpload}
                  className="hidden"
                />
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-violet-400 dark:border-white/15 dark:bg-[#070B14] dark:text-white dark:hover:border-cyan-400">
                <Upload className="h-3.5 w-3.5" />
                <span>Change Cover Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleCoverPhotoUpload}
                  className="hidden"
                />
              </label>
              {userProfile.photoUrl && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdateProfile({ photoUrl: '' });
                    setPurchaseNotice('Profile photo removed.');
                  }}
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-200"
                >
                  Remove Photo
                </button>
              )}
              {userProfile.coverUrl && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdateProfile({ coverUrl: '' });
                    setPurchaseNotice('Cover photo removed.');
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 dark:border-white/15 dark:bg-white/5 dark:text-slate-300"
                >
                  Reset Cover
                </button>
              )}
            </div>
          </div>

          <div className="space-y-3">
            {/* Hide Server Gift Notifications Toggle */}
            <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 p-4 dark:border-transparent dark:bg-[#132038]">
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">Hide Server Gift Notifications</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Hide global server-wide gift announcement banners without affecting gift delivery, coins, charm, or PK scoring
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(userProfile.hideServerGiftNotifications)}
                onChange={(e) => onToggleHideServerGiftNotifications?.(e.target.checked)}
                className="h-4.5 w-4.5 accent-violet-600 dark:accent-cyan-400"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 p-4 dark:border-transparent dark:bg-[#132038]">
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">Show Joined Rooms on Profile</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Allow visitors viewing your profile to see and enter rooms you recently joined
                </div>
              </div>
              <input
                type="checkbox"
                checked={userProfile.showJoinedRooms !== false}
                onChange={(e) => onToggleShowJoinedRooms?.(e.target.checked)}
                className="h-4.5 w-4.5 accent-violet-600 dark:accent-cyan-400"
              />
            </label>

            <div className="space-y-2.5 rounded-2xl border border-slate-100 bg-slate-50 p-4 dark:border-transparent dark:bg-[#132038]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Ban className="h-4 w-4 text-rose-500 dark:text-rose-400" />
                  <span>Blocked Users ({blockedUsers.length})</span>
                </div>
              </div>
              {blockedUsers.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">No blocked users.</p>
              ) : (
                <div className="space-y-2">
                  {blockedUsers.map((bu) => (
                    <div
                      key={bu.uid}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-white/10 dark:bg-[#070B14]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                          <span className="truncate">{bu.name}</span>
                          {Number(bu.vipLevel ?? 0) >= 1 && (
                            <VipBadgeArt level={Number(bu.vipLevel ?? 0)} size={14} />
                          )}
                        </div>
                        <div className="font-mono-tabular text-[10px] text-slate-500 dark:text-slate-400">
                          ID: {bu.publicId || bu.uid}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onUnblockUser?.(bu.uid, bu.name)}
                        className="shrink-0 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/30"
                      >
                        Unblock
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 p-4 dark:border-transparent dark:bg-[#132038]">
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">Hide Last Seen &amp; Online Presence</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Hide your online status and last seen time from profiles, DM chats, and friend lists
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(userProfile.hideLastSeen)}
                onChange={(e) => onToggleHideLastSeen?.(e.target.checked)}
                className="h-4.5 w-4.5 accent-violet-600 dark:accent-cyan-400"
              />
            </label>

            {/* VIP Hide Guard List Privacy Toggle */}
            <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-amber-200/70 bg-amber-50/40 p-4 dark:border-amber-400/20 dark:bg-[#132038]">
              <div className="pr-3">
                <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                  <span>Hide Guard List</span>
                  <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-black text-amber-700 dark:text-amber-300">
                    VIP {vipFeatureUnlocks?.hideGuardList ?? 15}+
                  </span>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Keep your Guards hidden from public profile visitors (requires active VIP {vipFeatureUnlocks?.hideGuardList ?? 15}+)
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(userProfile.hideGuardList)}
                onChange={(e) => onToggleHideGuardList?.(e.target.checked)}
                className="h-4.5 w-4.5 accent-amber-500"
              />
            </label>

            {/* VIP Custom User ID Editor */}
            <div className="rounded-2xl border border-amber-200/70 bg-amber-50/40 p-4 dark:border-amber-400/20 dark:bg-[#132038]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                    <span>Custom User ID</span>
                    <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-black text-amber-700 dark:text-amber-300">
                      VIP {vipFeatureUnlocks?.customUserId ?? 12}+
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Current ID: <span className="font-mono-tabular font-bold text-amber-600 dark:text-amber-300">{userProfile.publicId || userProfile.uid}</span>
                  </div>
                </div>
              </div>
              <div className="mt-2.5 flex gap-2">
                <input
                  type="text"
                  value={customUserIdInput}
                  onChange={(e) => {
                    const val = e.target.value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 14);
                    setCustomUserIdInput(val);
                    setCustomUserIdStatus({});
                  }}
                  placeholder="Enter new 4-14 char ID..."
                  className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 focus:border-amber-400 focus:outline-none dark:border-white/15 dark:bg-black/30 dark:text-white"
                />
                <button
                  type="button"
                  disabled={customUserIdInput.trim().length < 4 || customUserIdStatus.checking}
                  onClick={async () => {
                    setCustomUserIdStatus({ checking: true });
                    try {
                      const r = await apiFetch(
                        `/api/profile/custom-id/check?candidate=${encodeURIComponent(customUserIdInput.trim())}`
                      );
                      const d = await r.json().catch(() => ({}));
                      setCustomUserIdStatus({
                        available: Boolean(d.available),
                        reason: d.reason || (d.available ? 'ID is available!' : 'Not available'),
                      });
                    } catch {
                      setCustomUserIdStatus({ available: false, reason: 'Check failed' });
                    }
                  }}
                  className="shrink-0 rounded-xl border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-200 disabled:opacity-45"
                >
                  Check
                </button>
                <button
                  type="button"
                  disabled={!customUserIdStatus.available || customUserIdStatus.saving}
                  onClick={async () => {
                    setCustomUserIdStatus((prev) => ({ ...prev, saving: true }));
                    try {
                      const r = await apiFetch('/api/profile/custom-id', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ customId: customUserIdInput.trim() }),
                      });
                      const d = await r.json().catch(() => ({}));
                      if (!r.ok) {
                        setCustomUserIdStatus({ available: false, reason: d.error || 'Could not update ID.' });
                      } else {
                        setCustomUserIdInput('');
                        setCustomUserIdStatus({ message: `Updated ID to ${d.publicId}!` });
                        onRefreshUserAccount?.();
                      }
                    } catch {
                      setCustomUserIdStatus({ available: false, reason: 'Network error' });
                    }
                  }}
                  className="shrink-0 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 px-3 py-1.5 text-[11px] font-black text-slate-950 disabled:opacity-45"
                >
                  Apply
                </button>
              </div>
              {(customUserIdStatus.reason || customUserIdStatus.message) && (
                <div
                  className={`mt-1.5 text-[11px] font-semibold ${
                    customUserIdStatus.message || customUserIdStatus.available
                      ? 'text-emerald-600 dark:text-emerald-300'
                      : 'text-rose-600 dark:text-rose-300'
                  }`}
                >
                  {customUserIdStatus.message || customUserIdStatus.reason}
                </div>
              )}
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 p-4 dark:border-transparent dark:bg-[#132038]">
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">Parental Control Mode</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Require confirmation before high-value INR top-ups
                </div>
              </div>
              <input
                type="checkbox"
                checked={parentalMode}
                onChange={(e) => setParentalMode(e.target.checked)}
                className="h-4 w-4 accent-violet-600 dark:accent-cyan-400"
              />
            </label>

            {onLogout && (
              <div className="flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 p-4 dark:border-red-400/20 dark:bg-red-500/5">
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">Account Session</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Signed in as {userProfile.email || userProfile.uid}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-bold text-red-600 transition-colors hover:bg-red-100 dark:border-red-400/40 dark:bg-red-500/15 dark:text-red-200 dark:hover:bg-red-500/25"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-VIEW: Invite Friend & Referral Rewards */}
      {activeView === 'invite' && (() => {
        const activeInviteCode = referralSummary?.inviteCode || `OGV-${userProfile.publicId || userProfile.uid}`;
        const shareLink =
          typeof window !== 'undefined'
            ? `${window.location.origin}/?ref=${encodeURIComponent(activeInviteCode)}`
            : `/?ref=${encodeURIComponent(activeInviteCode)}`;
        const rewardEach = referralSummary?.rewardCoins ?? 25000;
        return (
          <div className="space-y-5 rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm dark:border-emerald-400/25 dark:bg-[#0D1526] dark:shadow-xl">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow dark:text-slate-950">
                <UserPlus className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Invite Friends &amp; Earn</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  +{rewardEach.toLocaleString()} Coins for you &amp; +{rewardEach.toLocaleString()} Coins for your friend on every verified referral!
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5 text-center dark:border-emerald-400/20 dark:bg-[#132038]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Friends Invited</div>
                <div className="mt-0.5 font-mono-tabular text-xl font-black text-emerald-600 dark:text-emerald-300">
                  {referralSummary?.totalInvited ?? 0}
                </div>
              </div>
              <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-3.5 text-center dark:border-amber-400/20 dark:bg-[#132038]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Referral Coins Earned</div>
                <div className="mt-0.5 inline-flex items-center justify-center gap-1 font-mono-tabular text-xl font-black text-amber-600 dark:text-amber-300">
                  <ZayroCoinArt size={16} />
                  <span>{(referralSummary?.totalEarnedCoins ?? 0).toLocaleString()}</span>
                </div>
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-emerald-200 bg-slate-50 p-4 dark:border-emerald-400/30 dark:bg-[#132038]">
              <div>
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">Your Personal Invite Code &amp; Link</div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-100 bg-white px-3.5 py-2.5 dark:border-white/10 dark:bg-[#070B14]">
                  <div>
                    <div className="font-mono-tabular text-sm font-black tracking-wider text-emerald-600 dark:text-emerald-300">
                      {activeInviteCode}
                    </div>
                    <div className="max-w-[220px] truncate text-[10px] text-slate-500 dark:text-slate-400">{shareLink}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(shareLink).catch(() => {});
                      setInviteCopied(true);
                      onInviteFriendApp?.();
                      setPurchaseNotice('Invite link copied! Share it with friends to earn +25,000 Coins.');
                      scheduleUiTimeout(() => setInviteCopied(false), 2000);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-600 dark:text-slate-950 dark:hover:bg-emerald-400"
                  >
                    {inviteCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{inviteCopied ? 'Copied!' : 'Copy Invite Link'}</span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={async () => {
                  if (navigator.share) {
                    try {
                      await navigator.share({
                        title: 'Join OG VELOCITY',
                        text: `Join me on OG VELOCITY with code ${activeInviteCode} to get +25,000 Coins!`,
                        url: shareLink,
                      });
                    } catch {
                      navigator.clipboard?.writeText(shareLink).catch(() => {});
                    }
                  } else {
                    navigator.clipboard?.writeText(shareLink).catch(() => {});
                  }
                  onInviteFriendApp?.();
                  setPurchaseNotice('Invite link ready! Friends get +25,000 Coins upon claiming.');
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 py-3 text-xs font-extrabold text-white shadow hover:brightness-105 dark:from-emerald-400 dark:to-teal-400 dark:text-slate-950"
              >
                <Share2 className="h-4 w-4" />
                <span>Share Invite Link (+25,000 Coins Each)</span>
              </button>
            </div>

            {onClaimReferralCode && (
              <div className="space-y-2.5 rounded-2xl border border-violet-200 bg-slate-50 p-4 dark:border-cyan-400/25 dark:bg-[#132038]">
                <div className="text-xs font-bold text-slate-900 dark:text-white">Claim a Friend&apos;s Invite Code</div>
                {referralSummary?.referredByPublicId ? (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-500/10 dark:text-emerald-200">
                    Referral reward already claimed (Invited by User #{referralSummary.referredByPublicId}).
                  </div>
                ) : (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const clean = claimInviteInput.trim();
                      if (!clean) return;
                      setClaimingInvite(true);
                      setClaimInviteFeedback(null);
                      try {
                        const res = await onClaimReferralCode(clean);
                        setClaimInviteFeedback(res);
                        if (res.ok) setClaimInviteInput('');
                      } finally {
                        setClaimingInvite(false);
                      }
                    }}
                    className="flex flex-wrap gap-2"
                  >
                    <input
                      type="text"
                      value={claimInviteInput}
                      onChange={(e) => setClaimInviteInput(e.target.value)}
                      placeholder="Enter code (e.g. OGV-100001)"
                      className="min-w-0 flex-1 rounded-xl border border-violet-200 bg-white px-3 py-2 font-mono-tabular text-xs text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/15 dark:bg-[#070B14] dark:text-white dark:focus:border-cyan-400"
                    />
                    <button
                      type="submit"
                      disabled={claimingInvite || !claimInviteInput.trim()}
                      className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-violet-500 disabled:opacity-50 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
                    >
                      {claimingInvite ? 'Claiming...' : 'Claim +25,000'}
                    </button>
                  </form>
                )}
                {claimInviteFeedback && (
                  <div
                    className={`text-xs font-semibold ${
                      claimInviteFeedback.ok ? 'text-emerald-600 dark:text-emerald-300' : 'text-rose-600 dark:text-rose-300'
                    }`}
                  >
                    {claimInviteFeedback.message}
                  </div>
                )}
              </div>
            )}

            {(referralSummary?.referrals?.length ?? 0) > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                  Referral History ({referralSummary!.referrals.length})
                </h3>
                <div className="space-y-2">
                  {referralSummary!.referrals.map((ref) => (
                    <div
                      key={ref.id}
                      className="flex items-center justify-between rounded-2xl border border-violet-100 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-white/10 dark:bg-[#132038]"
                    >
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">{ref.invitedName}</div>
                        <div className="font-mono-tabular text-[10px] text-slate-500 dark:text-slate-400">
                          ID {ref.invitedPublicId} · {new Date(ref.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                      <span className="font-mono-tabular font-extrabold text-emerald-600 dark:text-emerald-300">
                        +{ref.rewardCoins.toLocaleString()} Coins
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {showRingCollection && (
        <Suspense fallback={null}>
          <CoupleHomeModal
            isOpen={showRingCollection}
            ownerAvatar={userProfile}
            ownerVipLevel={effectiveVipLevel}
            ownerCharm={charm}
            cpPartner={userProfile.cpPartner ?? null}
            ringNumbers={
              userProfile.cpPartner
                ? Array.from(
                    new Set([
                      ...ownedRings.map((r) => r.ringNumber ?? 1),
                      ...(userProfile.cpPartner?.ringNumber ? [userProfile.cpPartner.ringNumber] : []),
                    ])
                  )
                : []
            }
            blessingCount={userProfile.blessing ?? 0}
            isSelf={true}
            equippedRingId={equippedItems.ring}
            ringCpRemainingById={ringCpRemainingById}
            authToken={authToken}
            onClose={() => setShowRingCollection(false)}
            onCpUpdated={() => {
              onRefreshUserAccount?.();
            }}
            onEquipRing={(ringItem) => {
              onEquipShopItem(ringItem);
              setPurchaseNotice(`Equipped ${ringItem.name}!`);
            }}
            onOpenRingShop={() => {
              setShopCategory('ring');
              setActiveView('shop');
            }}
            onInspectPartner={onInspectUser}
            onInspectPartnerById={onInspectUserById}
          />
        </Suspense>
      )}

      {/* Profile Hero Video Animations Modal */}
      {showAnimModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm dark:bg-black/80"
          onClick={() => setShowAnimModal(false)}
        >
          <div
            className="zayro-scroll max-h-[88vh] w-full max-w-md space-y-4 overflow-y-auto rounded-3xl border border-violet-200 bg-white p-5 text-slate-900 shadow-2xl dark:border-cyan-400/35 dark:bg-[#0D1526] dark:text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-violet-100 pb-3 dark:border-white/10">
              <div className="flex items-center gap-2">
                <Film className="h-5 w-5 text-violet-600 dark:text-cyan-300" />
                <h3 className="font-display text-lg font-black">Profile Video Animations</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAnimModal(false)}
                className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {userProfile.equippedProfileAnimationId && (
              <div className="flex items-center justify-between rounded-2xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs dark:border-emerald-400/35 dark:bg-emerald-500/15">
                <span className="font-bold text-emerald-700 dark:text-emerald-200">Hero animation currently active</span>
                <button
                  type="button"
                  onClick={() => onEquipProfileAnimation?.(null)}
                  className="rounded-lg bg-rose-100 px-2.5 py-1 font-bold text-rose-700 hover:bg-rose-200 dark:bg-rose-500/25 dark:text-rose-200 dark:hover:bg-rose-500/40"
                >
                  Remove
                </button>
              </div>
            )}

            <div className="space-y-2.5">
              <div className="text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                Unlocked ({userProfileAnimations.length})
              </div>
              {userProfileAnimations.length === 0 ? (
                <div className="rounded-2xl border border-violet-100 bg-slate-50 p-4 text-center text-xs text-slate-500 dark:border-white/10 dark:bg-[#070B14] dark:text-slate-400">
                  Receive linked gifts or special event unlocks to earn animated Profile Hero videos!
                </div>
              ) : (
                userProfileAnimations.map((anim) => {
                  const isEquipped =
                    anim.equipped || userProfile.equippedProfileAnimationId === anim.animationId;
                  return (
                    <div
                      key={anim.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-violet-100 bg-slate-50 p-3 text-xs dark:border-white/10 dark:bg-[#070B14]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <video
                          src={anim.videoUrl}
                          autoPlay
                          loop
                          muted
                          playsInline
                          className="h-14 w-20 shrink-0 rounded-xl border border-violet-200 object-cover dark:border-white/15"
                        />
                        <div className="min-w-0">
                          <div className="truncate font-bold text-slate-900 dark:text-white">{anim.name}</div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {anim.expiresAt
                              ? `Expires ${new Date(anim.expiresAt).toLocaleDateString()}`
                              : 'Permanent'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onEquipProfileAnimation?.(isEquipped ? null : anim.animationId)
                        }
                        className={`shrink-0 rounded-xl px-3 py-1.5 font-extrabold ${
                          isEquipped
                            ? 'border border-emerald-400 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-200'
                            : 'bg-violet-600 text-white hover:bg-violet-500 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400'
                        }`}
                      >
                        {isEquipped ? 'Unequip' : 'Equip'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {profileAnimationsCatalog.filter(
              (c) => !userProfileAnimations.some((u) => u.animationId === c.id)
            ).length > 0 && (
              <div className="space-y-2 border-t border-violet-100 pt-3 dark:border-white/10">
                <div className="text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                  Catalog Previews
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {profileAnimationsCatalog
                    .filter((c) => !userProfileAnimations.some((u) => u.animationId === c.id))
                    .map((cat) => (
                      <div
                        key={cat.id}
                        className="rounded-2xl border border-violet-100 bg-slate-50 p-2 text-center text-xs opacity-80 dark:border-white/10 dark:bg-[#070B14]"
                      >
                        <video
                          src={cat.videoUrl}
                          muted
                          loop
                          playsInline
                          autoPlay
                          className="h-16 w-full rounded-xl object-cover"
                        />
                        <div className="mt-1.5 truncate font-bold text-slate-800 dark:text-slate-200">{cat.name}</div>
                        <div className="text-[10px] text-amber-600 dark:text-amber-300">Locked · Gift / Event Unlock</div>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Joined / Advanced Rooms Drawer Modal */}
      {showJoinedRoomsModal && (
        <div
          className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm dark:bg-black/80"
          onClick={() => setShowJoinedRoomsModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[82vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-violet-200 bg-white text-slate-900 shadow-2xl dark:border-cyan-400/30 dark:bg-[#0D1526] dark:text-white"
          >
            <div className="flex items-center justify-between border-b border-violet-100 px-5 py-4 dark:border-white/10">
              <div>
                <h3 className="font-display text-base font-black text-slate-900 dark:text-white">Advanced Room</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Your accessible rooms ({joinedRoomsList.length})
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onToggleShowJoinedRooms?.(userProfile.showJoinedRooms === false)}
                  className="rounded-xl border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-bold text-violet-700 hover:bg-violet-100 dark:border-cyan-400/30 dark:bg-cyan-500/15 dark:text-cyan-200 dark:hover:bg-cyan-500/25"
                >
                  {userProfile.showJoinedRooms === false ? 'Hidden' : 'Visible'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowJoinedRoomsModal(false)}
                  aria-label="Close"
                  className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="zayro-scroll flex-1 space-y-2 overflow-y-auto p-4">
              {joinedRoomsList.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  Join a voice room to see it listed here.
                </div>
              ) : (
                joinedRoomsList.map((jr) => (
                  <button
                    key={jr.roomId}
                    type="button"
                    onClick={() => {
                      setShowJoinedRoomsModal(false);
                      onJoinRoom(jr.roomId);
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl border border-violet-100 bg-slate-50 p-3 text-left transition hover:border-violet-300 hover:bg-violet-50/70 dark:border-white/10 dark:bg-[#132038] dark:hover:border-cyan-400/50 dark:hover:bg-[#192A48]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {jr.dpUrl ? (
                        <img
                          src={jr.dpUrl}
                          alt={jr.title}
                          className="h-12 w-12 shrink-0 rounded-xl border border-violet-200 object-cover dark:border-white/15"
                        />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-violet-200 bg-violet-100 font-display text-sm font-black text-violet-700 dark:border-cyan-400/30 dark:bg-cyan-500/15 dark:text-cyan-200">
                          {jr.title.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-extrabold text-slate-900 dark:text-white">
                            {jr.title}
                          </span>
                          {jr.isLocked && <Lock className="h-3.5 w-3.5 shrink-0 text-amber-500 dark:text-amber-300" />}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                          <span>ID {jr.roomCode}</span>
                          <span>·</span>
                          <span>Lv.{jr.level}</span>
                        </div>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${
                        jr.online
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                          : 'bg-slate-200 text-slate-600 dark:bg-white/10 dark:text-slate-400'
                      }`}
                    >
                      {jr.online ? `Live (${jr.liveParticipantsCount})` : 'Offline'}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Guard Ranking View */}
      {showGuardModal && (
        <Suspense fallback={null}>
          <GuardRankingView
            isOpen={showGuardModal}
            targetAvatar={userProfile}
            totalGuardCoins={guardTotalCoins}
            guards={guardsList}
            currentUserUid={userProfile.publicId || userProfile.uid}
            canManageGuards
            onClose={() => setShowGuardModal(false)}
            onInspectUserById={onInspectUserById}
            onRemoveGuard={async (guardUid, ownerUid) => {
              if (onRemoveGuard) {
                await onRemoveGuard(guardUid, ownerUid);
              } else if (authToken) {
                const resp = await fetch(
                  `/api/guards/${encodeURIComponent(guardUid)}?ownerUid=${encodeURIComponent(ownerUid)}`,
                  {
                    method: 'DELETE',
                    credentials: 'include',
                    headers: { Authorization: `Bearer ${authToken}` },
                  }
                );
                const data = (await resp.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
                if (!resp.ok || !data?.ok) {
                  throw new Error(data?.error || 'Could not remove guard relationship.');
                }
              }
              setGuardsList((prev) =>
                prev.filter((g) => g.publicId !== guardUid && g.uid !== guardUid)
              );
              setPurchaseNotice('Guard relationship removed.');
            }}
          />
        </Suspense>
      )}

      {/* Charm Level Modal */}
      {showCharmModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm dark:bg-black/80"
          onClick={() => setShowCharmModal(false)}
        >
          <div
            className="w-full max-w-md space-y-4 rounded-3xl border border-amber-200 bg-white p-5 text-slate-900 shadow-2xl dark:border-amber-400/35 dark:bg-[#0D1526] dark:text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-violet-100 pb-3 dark:border-white/10">
              <div className="flex items-center gap-2.5">
                {charmInfo.level >= 1 && <CharmBadgeArt level={charmInfo.level} size={30} />}
                <div>
                  <h3 className="font-display text-base font-black text-slate-900 dark:text-white">
                    Charm Lv.{charmInfo.level} · {charmInfo.series}
                  </h3>
                  <p className="font-mono-tabular text-[11px] text-amber-600 dark:text-amber-300">
                    Total Charm: {formatCompactNumber(charm)} ({charm.toLocaleString()})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCharmModal(false)}
                className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {nextCharmInfo && (
              <div className="rounded-2xl border border-violet-100 bg-slate-50 p-3 dark:border-white/10 dark:bg-[#070B14]">
                <div className="flex justify-between font-mono-tabular text-[11px] text-slate-600 dark:text-slate-300">
                  <span>Need {(nextCharmInfo.minCharm - charm).toLocaleString()} for Lv.{nextCharmInfo.level}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCharmModal(false);
                      setActiveView('charm');
                    }}
                    className="font-bold text-violet-700 hover:underline dark:text-cyan-300"
                  >
                    Full Ladder &gt;
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* My Titles Modal (Strictly Owned Non-Expired Titles Only) */}
      {showTitlesModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setShowTitlesModal(false)}
        >
          <div
            className="max-h-[82vh] w-full max-w-md space-y-4 overflow-y-auto rounded-3xl border border-purple-400/35 bg-[#0D1526] p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-purple-400" />
                <h3 className="font-display text-base font-black text-white">
                  My Titles ({ownedTitles.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowTitlesModal(false)}
                className="rounded-full bg-white/10 p-1.5 text-slate-300 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {ownedTitles.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-8 text-center">
                <Shield className="mx-auto h-8 w-8 text-slate-500" />
                <p className="mt-2 text-sm font-bold text-white">No Titles Owned Yet</p>
                <p className="mt-1 text-xs text-slate-400">
                  Titles you receive from events, rankings, or official awards will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {ownedTitles.map((title) => (
                  <div
                    key={title.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-purple-400/40 bg-purple-500/15 p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <CustomTitleBadgeArt
                        titleId={title.id}
                        imageUrl={title.imageUrl}
                        label={title.label}
                        size={34}
                      />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-extrabold text-white">{title.label}</div>
                        <div className="mt-0.5 font-mono-tabular text-[10px] text-slate-300">
                          {title.expiresAt
                            ? `Expires ${new Date(title.expiresAt).toLocaleDateString()}`
                            : 'Permanent Title'}
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                      Owned
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Propose Relationship Tag with Owned Token Modal */}
      {tagModalToken && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm dark:bg-black/80"
          onClick={() => !tagModalSubmitting && setTagModalToken(null)}
        >
          <div
            className="w-full max-w-md space-y-4 rounded-3xl border border-pink-200 bg-white p-5 text-xs text-slate-900 shadow-2xl dark:border-pink-400/40 dark:bg-[#0D1526] dark:text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-violet-100 pb-3 dark:border-white/10">
              <div className="flex items-center gap-2.5">
                <TokenSpriteArt
                  tokenNumber={tagModalToken.tokenNumber ?? 1}
                  imageUrl={tagModalToken.imageUrl}
                  size={36}
                  alt={tagModalToken.name}
                />
                <div>
                  <h3 className="font-display text-base font-black text-slate-900 dark:text-white">
                    Send Relationship Tag Request
                  </h3>
                  <p className="text-[11px] text-pink-600 dark:text-pink-200">
                    Token: {tagModalToken.name} (Owned ×{tokenQtyById[tagModalToken.id] ?? 0})
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={tagModalSubmitting}
                onClick={() => setTagModalToken(null)}
                className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                Recipient Public User ID
              </label>
              <input
                type="text"
                value={tagModalTargetUid}
                onChange={(e) => setTagModalTargetUid(e.target.value)}
                placeholder="e.g. 100002"
                className="w-full rounded-xl border border-violet-200 bg-slate-50 px-3 py-2 font-mono-tabular text-slate-900 focus:border-pink-400 focus:outline-none dark:border-white/15 dark:bg-[#070B14] dark:text-white"
              />
              {friends.length > 0 && (
                <select
                  value={friends.some((f) => (f.publicId || f.uid) === tagModalTargetUid) ? tagModalTargetUid : ''}
                  onChange={(e) => {
                    if (e.target.value) setTagModalTargetUid(e.target.value);
                  }}
                  className="w-full rounded-xl border border-violet-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-700 dark:border-white/15 dark:bg-[#070B14] dark:text-slate-300"
                >
                  <option value="">-- Quick pick Friend --</option>
                  {friends.map((f) => (
                    <option key={f.uid} value={f.publicId || f.uid}>
                      {f.name} ({f.publicId || f.uid})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <div className="mb-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                Select Relationship Tag
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(['bro', 'bestie', 'sister', 'soulmate', 'lover', 'confident'] as const).map(
                  (key) => {
                    const def = getRelationshipTagDef(key);
                    const selected = tagModalType === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setTagModalType(key)}
                        className={`flex flex-col items-center gap-1 rounded-xl border p-2 transition ${
                          selected
                            ? 'border-pink-400 bg-pink-50 text-pink-900 dark:bg-pink-500/20 dark:text-white'
                            : 'border-violet-100 bg-slate-50 text-slate-700 hover:border-pink-200 dark:border-white/10 dark:bg-[#070B14] dark:text-slate-300 dark:hover:border-white/25'
                        }`}
                      >
                        <span className="text-base">{def.emoji}</span>
                        <span className="text-[11px] font-bold">{def.label}</span>
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-[11px] text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-200">
              Cost: <strong>1× {tagModalToken.name}</strong> · Grants partner{' '}
              <strong>+{Math.floor(tagModalToken.priceCoins / 5).toLocaleString()} Charm</strong>{' '}
              (1 Charm per 5 Coins) once accepted.
            </div>

            {tagModalFeedback && (
              <div
                className={`rounded-xl px-3 py-2 font-bold ${
                  tagModalFeedback.ok
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200'
                    : 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200'
                }`}
              >
                {tagModalFeedback.message}
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                disabled={tagModalSubmitting}
                onClick={() => setTagModalToken(null)}
                className="flex-1 rounded-xl border border-slate-200 py-2.5 font-bold text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={tagModalSubmitting || !tagModalTargetUid.trim()}
                onClick={async () => {
                  if (!onProposeTagWithToken || !tagModalTargetUid.trim()) return;
                  setTagModalSubmitting(true);
                  setTagModalFeedback(null);
                  try {
                    const res = await onProposeTagWithToken(
                      tagModalTargetUid.trim(),
                      tagModalType,
                      tagModalToken.id
                    );
                    setTagModalFeedback(res);
                    if (res.ok) {
                      setPurchaseNotice(res.message);
                      scheduleUiTimeout(() => setTagModalToken(null), 900);
                    }
                  } finally {
                    setTagModalSubmitting(false);
                  }
                }}
                className="flex-1 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 py-2.5 font-extrabold text-white shadow disabled:opacity-45"
              >
                {tagModalSubmitting ? 'Sending...' : 'Send Tag Request'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clickable Relationship & CP Details Modal */}
      <RelationshipDetailsModal
        details={selectedRelDetails}
        onClose={() => setSelectedRelDetails(null)}
        onInspectUserById={(uid) => {
          setSelectedRelDetails(null);
          if (uid === userProfile.cpPartner?.partnerUid) {
            openCpPartnerProfile();
          } else {
            onInspectUserById?.(uid);
          }
        }}
      />

      {/* Live Shop Preview Modal (Room Background / Entry Effect / Room Bubble / Private Bubble) */}
      {(previewShopItem || previewBgItem) && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => {
            setPreviewShopItem(null);
            setPreviewBgItem(null);
          }}
        >
          <div
            className="w-full max-w-[360px] overflow-hidden rounded-3xl border border-amber-300/50 bg-[#101424] p-4 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="text-sm font-black text-amber-200">
                {previewBgItem ? previewBgItem.name : previewShopItem?.name}
              </div>
              <button
                type="button"
                onClick={() => {
                  setPreviewShopItem(null);
                  setPreviewBgItem(null);
                }}
                className="rounded-full bg-white/10 p-1 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {previewBgItem || previewShopItem?.category === 'room-theme' ? (
              <div className="relative h-64 w-full overflow-hidden rounded-2xl border border-white/15">
                <img
                  src={resolveRoomBackgroundImage(
                    previewBgItem?.id || previewShopItem?.id,
                    previewBgItem?.imageUrl || previewShopItem?.imageUrl
                  )}
                  alt="Room Layout Preview"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 flex flex-col justify-between bg-gradient-to-b from-black/45 via-transparent to-black/75 p-3">
                  <div className="flex items-center justify-between text-[10px] font-bold text-amber-200">
                    <span>Voice Room Preview</span>
                    <span>10 / 15 Seats</span>
                  </div>
                  <div className="grid grid-cols-5 gap-2 px-1">
                    {Array.from({ length: 10 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="mx-auto flex h-9 w-9 items-center justify-center rounded-full border border-amber-300/40 bg-black/45 text-[9px] text-amber-200/80"
                      >
                        {idx + 1}
                      </div>
                    ))}
                  </div>
                  <div className="rounded-xl bg-black/55 px-2.5 py-1 text-[10px] text-slate-200">
                    Clean center keeps seats &amp; chat crystal clear.
                  </div>
                </div>
              </div>
            ) : previewShopItem?.category === 'entry' ? (
              <div className="rounded-2xl border border-amber-300/60 bg-gradient-to-r from-[#241204] via-[#4a2608] to-[#1a0d03] p-4 text-center shadow-lg">
                <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                  Room Entry Effect Preview
                </div>
                {previewShopItem.imageUrl && (
                  <img
                    src={previewShopItem.imageUrl}
                    alt={previewShopItem.name}
                    className="mx-auto my-2 h-24 w-24 rounded-xl object-contain"
                  />
                )}
                <div className="mt-1 text-sm font-black text-white">
                  {userProfile.name} entered the Voice Room!
                </div>
                <div className="mt-0.5 text-[11px] text-amber-200/80">
                  {previewShopItem.description || previewShopItem.name}
                </div>
              </div>
            ) : (
              <div className="space-y-2 rounded-2xl border border-white/10 bg-[#0b0f1e] p-4">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {previewShopItem?.category === 'private-bubble'
                    ? 'Private DM Chat Bubble Preview'
                    : 'Voice Room Chat Bubble Preview'}
                </div>
                <div
                  className="inline-block max-w-full rounded-2xl border px-3.5 py-2 text-xs font-semibold text-white shadow"
                  style={
                    previewShopItem?.imageUrl
                      ? {
                          backgroundImage: `linear-gradient(135deg, rgba(10,12,24,0.72), rgba(14,18,34,0.78)), url(${previewShopItem.imageUrl})`,
                          backgroundSize: 'cover',
                          backgroundPosition: 'center',
                          borderColor: previewShopItem.previewColor || '#F59E0B',
                        }
                      : {
                          borderColor: previewShopItem?.previewColor || '#F59E0B',
                          backgroundColor: `${previewShopItem?.previewColor || '#F59E0B'}28`,
                        }
                  }
                >
                  {userProfile.name}: Welcome to OG VELOCITY! ✨🔥
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Interactive Photo Cropper for Profile Picture (1:1 circle) & Cover Photo (16:9) */}
      {cropJob && (
        <ImageCropperModal
          open
          file={cropJob.file}
          mode={cropJob.mode}
          onCancel={() => setCropJob(null)}
          onConfirm={(croppedFile) => void handleConfirmCroppedUpload(croppedFile)}
        />
      )}
    </div>
  );
};
