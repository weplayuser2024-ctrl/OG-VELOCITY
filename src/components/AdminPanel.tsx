import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AdminCashbackPanel } from './AdminCashbackPanel';
import { VipEntryBulkPanel } from './VipEntryBulkPanel';
import {
  Activity,
  ArrowLeft,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crown,
  Edit3,
  Eye,
  Film,
  Gift,
  Image as ImageIcon,
  Layers,
  Lock,
  MicOff,
  Minus,
  Music2,
  Palette,
  Plus,
  QrCode,
  Radio,
  RefreshCw,
  Search,
  Send,
  Shield,
  Smile,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { CUSTOM_TITLE_DEFS } from '../data/zayroData';
import { CustomTitleBadgeArt, UserTitlesStrip, VipBadgeArt, ZayroCoinArt } from '../graphics/SpriteArtwork';
import { AdminDailyLoginTab } from './AdminDailyLoginTab';
import { AdminReportsTab } from './AdminReportsTab';
import { AdminFamilyPanel } from './AdminFamilyPanel';
import { GabbarJiiAdminCard } from './GabbarJiiAdminCard';
import type {
  AccountRole,
  AppConfig,
  AppThemeConfig,
  CustomTitleDefinition,
  CustomTitleDuration,
  EmoteCatalogItem,
  EmoteMotion,
  EventRewardEntry,
  GiftHistoryItem,
  GrandOfferPackage,
  GuardRankEntry,
  HomeBannerSlide,
  PaymentQrVersionRecord,
  ProfileAnimationItem,
  RingDistributionChannels,
  RingDistributionRecord,
  RoomLevelBenefitConfig,
  ShopCategory,
  ShopItem,
  ThemePaletteTokens,
  UserCustomTitle,
  VipLevelConfig,
} from '../types';
import { uploadAudioFile, uploadImageAsset, uploadVideoAsset } from '../utils/mediaUpload';
import { formatCompactNumber } from '../utils/numberFormat';
import { syncAdminRoleAndFrameInFirestore } from '../utils/firestoreSync';
import { apiFetch as sharedApiFetch, setApiAuthToken } from '../utils/apiClient';
import {
  AdminRelationshipChestManager,
  AdminRoomChestManager,
} from './AdminChestsPanels';
import {
  AdminGiftServerPanel,
  AdminMasterUpgradePanel,
  AdminOgPacketPanel,
  AdminTitleManagementPanel,
} from './AdminMasterPanels';
import { AdminCpManagementPanel } from './AdminCpManagementPanel';

interface AdminPanelProps {
  authToken: string | null;
  currentUserRole: AccountRole;
  currentUserEmail?: string | null;
  onExitAdmin: () => void;
  onRefreshApp: () => void;
  onShopItemsChanged?: () => void;
  onCustomGiftsChanged?: () => void;
}

type AdminTab =
  | 'overview'
  | 'payments'
  | 'users'
  | 'vip'
  | 'master_upgrade'
  | 'titles'
  | 'gift_server'
  | 'og_packet'
  | 'family_management'
  | 'catalog'
  | 'relationship_chests'
  | 'room_chests'
  | 'cp_management'
  | 'banners'
  | 'grand_offers'
  | 'official_rooms'
  | 'theme'
  | 'og_baba'
  | 'daily_login'
  | 'reports'
  | 'music'
  | 'rules'
  | 'moderation'
  | 'bans'
  | 'permissions'
  | 'config'
  | 'server'
  | 'security';

interface ServerMetricsPayload {
  timestamp: string;
  uptimeSeconds: number;
  registeredUsers: number;
  realtime: {
    concurrentConnections: number;
    authenticatedUsers: number;
    activeVoiceRooms: number;
    liveRoomParticipants: number;
    activeGameMatches: number;
  };
  http: {
    totalRequests: number;
    sampleCount: number;
    avgMs: number;
    p50Ms: number;
    p95Ms: number;
    error5xxCount: number;
    recentServerErrors: Array<{ method: string; path: string; status: number; at: string }>;
  };
  database: {
    poolTotal: number;
    poolIdle: number;
    poolWaiting: number;
    dbSizeBytes: number;
    dbSizeMb: number;
  };
  process: {
    rssMb: number;
    heapUsedMb: number;
    heapTotalMb: number;
    nodeVersion: string;
  };
  crashes: {
    totalReports: number;
    recent: Array<{
      id: number;
      platform: string;
      appVersion: string;
      source: string;
      message: string;
      url: string | null;
      createdAt: string;
    }>;
  };
  voiceProvider: 'livekit' | 'agora' | 'webrtc';
  voiceInfrastructure?: {
    voiceEnv: 'development' | 'testing' | 'production';
    roomPrefix: string;
    monthKey: string;
    provider: 'livekit' | 'agora' | 'webrtc';
    livekitConfigured: boolean;
    isLiveKitCloud: boolean;
    turnConfigured: boolean;
    managedTurnAvailable: boolean;
    limits: {
      maxActiveRooms: number;
      maxParticipantsPerRoom: number;
      maxTotalParticipants: number;
      tokenTtlSeconds: number;
      tokenRefreshAfterMs: number;
    };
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
    };
    usage: {
      planTier: 'build' | 'ship' | 'scale';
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
    alerts: Array<{
      id: string;
      severity: 'warning' | 'high' | 'critical';
      category: 'budget' | 'capacity' | 'webhook';
      message: string;
      pct: number;
      at: string;
    }>;
  };
}

interface AdminStats {
  totalUsers: number;
  activeUsers: number;
  suspendedUsers: number;
  bannedUsers: number;
  activeVipUsers: number;
  totalCoinsInCirculation: number;
  pendingPaymentReviews: number;
  approvedRevenueInr: number;
  totalGiftTransactions: number;
  openReports: number;
  totalVoiceRooms: number;
  liveEvents: number;
}

interface AdminPaymentRow {
  orderId: string;
  userUid: string;
  userPublicId: string | null;
  userName: string | null;
  userEmail: string | null;
  userPhone: string | null;
  orderType: 'vip' | 'coins';
  packageId: string;
  packageName: string;
  amountInr: number;
  coinsAmount: number;
  grantedVipLevel: number;
  vipDurationDays: number;
  upiIdUsed: string;
  qrVersionId?: number | null;
  accountNameUsed?: string | null;
  providerUsed?: string | null;
  utrNumber: string | null;
  accountHolderName?: string | null;
  paymentDateTime?: string | null;
  screenshotDataUrl: string | null;
  payerNote: string | null;
  status: string;
  reviewedByUid: string | null;
  reviewNote: string | null;
  createdAt: string;
  submittedAt: string | null;
  reviewedAt: string | null;
}

interface AdminUserRow {
  uid: string;
  publicId: string;
  email: string | null;
  phone: string | null;
  primaryProvider: string;
  role: AccountRole;
  accountStatus: 'active' | 'suspended' | 'banned';
  banReason: string | null;
  createdAt: string;
  lastLoginAt: string;
  name: string | null;
  handle: string | null;
  photoUrl: string | null;
  coins: number | null;
  walletFrozen?: boolean | null;
  vipLevel: number | null;
  vipStatus: string | null;
  vipGrowth: number | null;
  vipExpiresAt?: string | null;
  customTitle?: UserCustomTitle | null;
  customTitles?: UserCustomTitle[];
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  authToken,
  currentUserRole,
  currentUserEmail,
  onExitAdmin,
  onRefreshApp,
  onShopItemsChanged,
  onCustomGiftsChanged,
}) => {
  const [tab, setTab] = useState<AdminTab>(
    currentUserRole === 'content_gift_admin' ? 'catalog' : 'overview'
  );
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [titleModalUser, setTitleModalUser] = useState<AdminUserRow | null>(null);
  const [titleSelectedIds, setTitleSelectedIds] = useState<string[]>(['weekly_star']);
  const [titleCatalogOptions, setTitleCatalogOptions] = useState<CustomTitleDefinition[]>([]);
  const [titleDuration, setTitleDuration] = useState<CustomTitleDuration>('permanent');
  const [titleCustomExpiresAt, setTitleCustomExpiresAt] = useState('');
  const [titleSaving, setTitleSaving] = useState(false);

  const [stats, setStats] = useState<AdminStats | null>(null);

  // Payments
  const [paymentFilter, setPaymentFilter] = useState<string>('pending_review');
  const [payments, setPayments] = useState<AdminPaymentRow[]>([]);
  const [previewScreenshot, setPreviewScreenshot] = useState<string | null>(null);
  const [rejectReasonMap, setRejectReasonMap] = useState<Record<string, string>>({});

  // Users & Coins
  const [userSearch, setUserSearch] = useState('');
  const [usersList, setUsersList] = useState<AdminUserRow[]>([]);
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [coinDeltaInput, setCoinDeltaInput] = useState<string>('50000');
  const [coinReasonInput, setCoinReasonInput] = useState<string>('Admin Adjustment');
  // Individual Charm Management (+ Add Charm / - Deduct Charm)
  const [charmSearchId, setCharmSearchId] = useState('');
  const [charmLookupLoading, setCharmLookupLoading] = useState(false);
  const [charmTarget, setCharmTarget] = useState<{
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
  } | null>(null);
  const [charmOp, setCharmOp] = useState<'add' | 'deduct'>('deduct');
  const [charmAmountInput, setCharmAmountInput] = useState('');
  const [charmReasonInput, setCharmReasonInput] = useState('');
  const [charmConfirmPending, setCharmConfirmPending] = useState<{
    requestId: string;
    operation: 'add' | 'deduct';
    amount: number;
    reason: string;
    previousCharm: number;
    remainingCharm: number;
  } | null>(null);
  const [charmSubmitting, setCharmSubmitting] = useState(false);
  const [vipOverrideTarget, setVipOverrideTarget] = useState<AdminUserRow | null>(null);
  const [vipOverrideStatus, setVipOverrideStatus] = useState<'active' | 'inactive'>('active');
  const [vipOverrideDays, setVipOverrideDays] = useState<number>(30);
  const [vipOverrideReason, setVipOverrideReason] = useState('Super Admin status update');
  const [historyModal, setHistoryModal] = useState<{
    user: Record<string, unknown> | null;
    walletTransactions: Array<Record<string, unknown>>;
    paymentOrders: Array<Record<string, unknown>>;
    vipSubscriptionHistory?: Array<Record<string, unknown>>;
    vipPointLedger?: Array<Record<string, unknown>>;
  } | null>(null);

  // VIP Control (Months-only Grants, Decay Config, Grant/Decay Logs)
  const [vipGrantTargetId, setVipGrantTargetId] = useState('');
  const [vipGrantMonths, setVipGrantMonths] = useState('1');
  const [vipGrantReason, setVipGrantReason] = useState('');
  const [vipDecayEnabled, setVipDecayEnabled] = useState(true);
  const [vipDecayGraceDays, setVipDecayGraceDays] = useState('15');
  const [vipDecayMode, setVipDecayMode] = useState<'fixed' | 'percent'>('fixed');
  const [vipDecayDailyAmount, setVipDecayDailyAmount] = useState('50');
  const [vipDecayDailyPercent, setVipDecayDailyPercent] = useState('5');
  // VIP 1-18 Dynamic Benefit Manager
  const [vipLevelsList, setVipLevelsList] = useState<VipLevelConfig[]>([]);
  const [selectedVipLevelNum, setSelectedVipLevelNum] = useState<number>(1);
  const [vipEditTitle, setVipEditTitle] = useState('VIP 1');
  const [vipEditNameColor, setVipEditNameColor] = useState('#38BDF8');
  const [vipEditShining, setVipEditShining] = useState<
    'none' | 'gold-shimmer' | 'cyan-pulse' | 'royal-prism' | 'crimson-aura'
  >('none');
  const [vipEditBubbleStyle, setVipEditBubbleStyle] = useState('classic');
  const [vipEditBonusCoins, setVipEditBonusCoins] = useState('0');
  const [vipEditBonusCadence, setVipEditBonusCadence] = useState<'once' | 'daily' | 'weekly' | 'monthly'>('once');
  const [vipEditValidityDays, setVipEditValidityDays] = useState('30');
  const [vipEditPrivilegesText, setVipEditPrivilegesText] = useState('');
  const [vipEditEnabled, setVipEditEnabled] = useState(true);
  const [vipEditFrameUrl, setVipEditFrameUrl] = useState('');
  const [vipEditGiftUrl, setVipEditGiftUrl] = useState('');
  const [vipEditBubbleUrl, setVipEditBubbleUrl] = useState('');
  const [vipEditBadgeUrl, setVipEditBadgeUrl] = useState('');
  const [vipEditEntryUrl, setVipEditEntryUrl] = useState('');
  const [vipEditDecoUrl, setVipEditDecoUrl] = useState('');
  const [vipSavingLevel, setVipSavingLevel] = useState(false);
  const [vipUploadingField, setVipUploadingField] = useState<string | null>(null);
  const [vipSubHistory, setVipSubHistory] = useState<Array<Record<string, unknown>>>([]);
  const [vipPointLedgerRows, setVipPointLedgerRows] = useState<Array<Record<string, unknown>>>([]);

  // Catalog & Events
  const [catalogSubTab, setCatalogSubTab] = useState<
    | 'events'
    | 'gifts'
    | 'vip-gifts'
    | 'super-gifts'
    | 'packages'
    | 'tasks'
    | 'backgrounds'
    | 'shop'
    | 'rings'
    | 'custom-gifts'
    | 'animations'
    | 'emotes'
    | 'gift-history'
  >('events');
  const [eventsList, setEventsList] = useState<Array<Record<string, unknown>>>([]);
  const [giftsList, setGiftsList] = useState<Array<Record<string, unknown>>>([]);
  const [vipPkgs, setVipPkgs] = useState<Array<Record<string, unknown>>>([]);
  const [coinPkgs, setCoinPkgs] = useState<Array<Record<string, unknown>>>([]);
  const [tasksList, setTasksList] = useState<Array<Record<string, unknown>>>([]);
  const [bgsList, setBgsList] = useState<Array<Record<string, unknown>>>([]);
  const [shopItemsAdminList, setShopItemsAdminList] = useState<ShopItem[]>([]);
  const [shopEditingId, setShopEditingId] = useState<string | null>(null);
  const [shopName, setShopName] = useState('');
  const [shopCategory, setShopCategory] = useState<ShopCategory>('frame');
  const [shopPriceCoins, setShopPriceCoins] = useState('25000');
  const [shopDurationDays, setShopDurationDays] = useState('3');
  const [shopDescription, setShopDescription] = useState('');
  const [shopPreviewColor, setShopPreviewColor] = useState('#22D3EE');
  const [shopImageUrl, setShopImageUrl] = useState('');
  const [shopActive, setShopActive] = useState(true);
  const [customGiftsQueue, setCustomGiftsQueue] = useState<Array<Record<string, unknown>>>([]);
  const [customGiftOverrides, setCustomGiftOverrides] = useState<
    Record<string, { cost?: string; charmValue?: string; reviewNote?: string }>
  >({});

  // Profile Animations, Stickers & Emotes, Global Gift History
  const [animationsList, setAnimationsList] = useState<ProfileAnimationItem[]>([]);
  const [animName, setAnimName] = useState('');
  const [animVideoUrl, setAnimVideoUrl] = useState('');
  const [animThumbUrl, setAnimThumbUrl] = useState('');
  const [animLinkedGiftId, setAnimLinkedGiftId] = useState('');
  const [animDurationDays, setAnimDurationDays] = useState('');
  const [animUploading, setAnimUploading] = useState(false);
  const [animSaving, setAnimSaving] = useState(false);
  const [animUnlockUidById, setAnimUnlockUidById] = useState<Record<string, string>>({});
  const [animUnlockDaysById, setAnimUnlockDaysById] = useState<Record<string, string>>({});

  const [emotesList, setEmotesList] = useState<EmoteCatalogItem[]>([]);
  const [emoteKind, setEmoteKind] = useState<'emote' | 'sticker'>('emote');
  const [emoteName, setEmoteName] = useState('');
  const [emoteImageUrl, setEmoteImageUrl] = useState('');
  const [emoteMotion, setEmoteMotion] = useState<EmoteMotion>('bounce');
  const [emoteSortOrder, setEmoteSortOrder] = useState('100');
  const [emoteUploading, setEmoteUploading] = useState(false);
  const [emoteSaving, setEmoteSaving] = useState(false);

  const [adminGiftHistory, setAdminGiftHistory] = useState<Array<GiftHistoryItem & {
    senderPublicId?: string;
    recipientPublicId?: string;
  }>>([]);

  // Ring Distribution System
  const [ringDistributions, setRingDistributions] = useState<RingDistributionRecord[]>([]);
  const [ringDistTargetInput, setRingDistTargetInput] = useState('');
  const [ringDistSelectedUids, setRingDistSelectedUids] = useState<string[]>([]);
  const [ringDistUserSearch, setRingDistUserSearch] = useState('');
  const [ringDistRingId, setRingDistRingId] = useState('');
  const [ringDistChannel, setRingDistChannel] = useState<'free_admin_reward' | 'event_reward' | 'gift_send'>('free_admin_reward');
  const [ringDistEventId, setRingDistEventId] = useState('');
  const [ringDistValidity, setRingDistValidity] = useState<'1d' | '3d' | '7d' | '15d' | '30d' | 'permanent'>('7d');
  const [ringDistEquipNow, setRingDistEquipNow] = useState(false);
  const [ringDistNote, setRingDistNote] = useState('');
  const [ringDistSubmitting, setRingDistSubmitting] = useState(false);
  const [ringChannelSavingId, setRingChannelSavingId] = useState<string | null>(null);

  // Granular User Bans
  const [bansList, setBansList] = useState<Array<Record<string, unknown>>>([]);
  const [banSearchUid, setBanSearchUid] = useState('');
  const [banActiveOnly, setBanActiveOnly] = useState(true);
  const [banTargetUid, setBanTargetUid] = useState('');
  const [banType, setBanType] = useState<'complete' | 'mic' | 'seat' | 'chat'>('mic');
  const [banDurationPreset, setBanDurationPreset] = useState<
    '2h' | '7h' | '12h' | '24h' | '3' | '7' | '15' | '30' | 'permanent' | 'custom'
  >('24h');
  const [banCustomDays, setBanCustomDays] = useState('14');
  const [banReason, setBanReason] = useState('');

  // Quick creation & upgraded Event builder forms
  const [evtEditingId, setEvtEditingId] = useState<string | null>(null);
  const [evtTitle, setEvtTitle] = useState('');
  const [evtSub, setEvtSub] = useState('');
  const [evtDescription, setEvtDescription] = useState('');
  const [evtBannerUrl, setEvtBannerUrl] = useState('');
  const [evtRules, setEvtRules] = useState('');
  const [evtParticipation, setEvtParticipation] = useState('join');
  const [evtStatus, setEvtStatus] = useState<'live' | 'upcoming' | 'ended'>('live');
  const [evtStartsAt, setEvtStartsAt] = useState('');
  const [evtEndsAt, setEvtEndsAt] = useState('');
  const [evtReward, setEvtReward] = useState('5000');
  const [evtRewards, setEvtRewards] = useState<EventRewardEntry[]>([]);
  const [evtUploading, setEvtUploading] = useState(false);

  // App Theme Management (Super Admin)
  const [themeDraft, setThemeDraft] = useState<AppThemeConfig>({
    light: {
      bgGradient: 'linear-gradient(180deg, #F8F6FF 0%, #F1EEFF 52%, #EAEBF8 100%)',
      cardBg: '#FFFFFF',
      cardBorder: 'rgba(139, 92, 246, 0.14)',
      primaryAccent: '#7C3AED',
      secondaryAccent: '#6366F1',
      buttonGradient: 'linear-gradient(90deg, #6D28D9 0%, #8B5CF6 100%)',
      textPrimary: '#1E1B4B',
      textSecondary: '#64748B',
      navbarBg: 'rgba(255, 255, 255, 0.96)',
    },
    dark: {
      bgGradient: 'linear-gradient(180deg, #0D1021 0%, #14172E 52%, #0B0E1A 100%)',
      cardBg: 'rgba(25, 28, 52, 0.92)',
      cardBorder: 'rgba(167, 139, 250, 0.18)',
      primaryAccent: '#A78BFA',
      secondaryAccent: '#38BDF8',
      buttonGradient: 'linear-gradient(90deg, #7C3AED 0%, #6366F1 100%)',
      textPrimary: '#F8FAFC',
      textSecondary: '#94A3B8',
      navbarBg: 'rgba(17, 20, 40, 0.96)',
    },
    publishedAt: null,
    updatedAt: null,
  });
  const [themeHasDraft, setThemeHasDraft] = useState(false);
  const [themeSaving, setThemeSaving] = useState(false);

  // Home App Banners (Super Admin & Content/Gift Admin)
  const [bannerSlides, setBannerSlides] = useState<HomeBannerSlide[]>([]);
  const [bannerSaving, setBannerSaving] = useState(false);
  const [bannerUploadingIdx, setBannerUploadingIdx] = useState<number | null>(null);

  // Grand Offers (Super Admin)
  const [grandOffersList, setGrandOffersList] = useState<GrandOfferPackage[]>([]);
  const [offerEditingId, setOfferEditingId] = useState<string | null>(null);
  const [offerTitle, setOfferTitle] = useState('');
  const [offerSubtitle, setOfferSubtitle] = useState('');
  const [offerDesc, setOfferDesc] = useState('');
  const [offerType, setOfferType] = useState<GrandOfferPackage['offerType']>('coins_vip_combo');
  const [offerPosterUrl, setOfferPosterUrl] = useState('');
  const [offerOriginalInr, setOfferOriginalInr] = useState('499');
  const [offerPriceInr, setOfferPriceInr] = useState('249');
  const [offerCoins, setOfferCoins] = useState('2500000');
  const [offerVipLevel, setOfferVipLevel] = useState('1');
  const [offerVipDays, setOfferVipDays] = useState('30');
  const [offerLimit, setOfferLimit] = useState('1');
  const [offerSort, setOfferSort] = useState('1');
  const [offerActive, setOfferActive] = useState(true);
  const [offerStartsAt, setOfferStartsAt] = useState('');
  const [offerEndsAt, setOfferEndsAt] = useState('');
  const [offerRewards, setOfferRewards] = useState<EventRewardEntry[]>([]);
  const [offerSaving, setOfferSaving] = useState(false);
  const [offerUploading, setOfferUploading] = useState(false);

  // Official Voice Rooms Manager (Super Admin)
  const [offRoomEditingId, setOffRoomEditingId] = useState<string | null>(null);
  const [offRoomTitle, setOffRoomTitle] = useState('');
  const [offRoomTopic, setOffRoomTopic] = useState('');
  const [offRoomDpUrl, setOffRoomDpUrl] = useState('');
  const [offRoomBgThemeId, setOffRoomBgThemeId] = useState('bg-lv1-midnight-black');
  const [offRoomBgUrl, setOffRoomBgUrl] = useState('');
  const [offRoomCapacity, setOffRoomCapacity] = useState<10 | 15>(15);
  const [offRoomOwnerUid, setOffRoomOwnerUid] = useState('');
  const [offRoomStatus, setOffRoomStatus] = useState<'active' | 'closed'>('active');
  const [offRoomSaving, setOffRoomSaving] = useState(false);
  const [offRoomUploading, setOffRoomUploading] = useState<'dp' | 'bg' | null>(null);
  const [giftEditingId, setGiftEditingId] = useState<string | null>(null);
  const [giftName, setGiftName] = useState('');
  const [giftCost, setGiftCost] = useState('300');
  const [giftCharm, setGiftCharm] = useState('300');
  const [giftRarity, setGiftRarity] = useState<'Standard' | 'Signature' | 'Mythic'>('Signature');
  const [giftCategory, setGiftCategory] = useState<'standard' | 'ring' | 'vip' | 'super'>('standard');
  const [giftSectionTab, setGiftSectionTab] = useState<'all' | 'vip' | 'super'>('all');
  const [giftVipLevel, setGiftVipLevel] = useState('1');
  const [giftVipLevelFilter, setGiftVipLevelFilter] = useState<number>(0);
  const [giftSuperMinVip, setGiftSuperMinVip] = useState('0');
  const [giftFullScreenAnim, setGiftFullScreenAnim] = useState(true);
  const [giftAllowedUsersInput, setGiftAllowedUsersInput] = useState('');
  const [confirmDeleteGiftId, setConfirmDeleteGiftId] = useState<string | null>(null);
  const [giftPreviewModal, setGiftPreviewModal] = useState<{
    name: string;
    cost: number;
    category: string;
    vipLevel?: number;
    minVipLevel?: number;
    fullScreenAnimation?: boolean;
    artworkUrl?: string;
    animationUrl?: string;
    allowedUserUids?: string[];
  } | null>(null);
  const [giftReturnMin, setGiftReturnMin] = useState('10');
  const [giftReturnMax, setGiftReturnMax] = useState('45');
  const [giftArtworkUrl, setGiftArtworkUrl] = useState('');
  const [giftVideoUrl, setGiftVideoUrl] = useState('');
  const [giftUploadPct, setGiftUploadPct] = useState<number | null>(null);
  const [giftSaving, setGiftSaving] = useState(false);
  const [giftAnimDurationMs, setGiftAnimDurationMs] = useState('7000');
  const [taskEditingId, setTaskEditingId] = useState<string | null>(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskSubtitle, setTaskSubtitle] = useState('');
  const [taskCategory, setTaskCategory] = useState('daily');
  const [taskActionType, setTaskActionType] = useState('checkin');
  const [taskTargetCount, setTaskTargetCount] = useState('1');
  const [taskReward, setTaskReward] = useState('500');
  const [taskSortOrder, setTaskSortOrder] = useState('10');
  const [taskActive, setTaskActive] = useState(true);
  const [taskProgressList, setTaskProgressList] = useState<Array<Record<string, unknown>>>([]);
  const [progUserId, setProgUserId] = useState('');
  const [progTaskId, setProgTaskId] = useState('');
  const [progValue, setProgValue] = useState('1');
  const [progClaimed, setProgClaimed] = useState(false);
  const [bgName, setBgName] = useState('');
  const [bgGradient, setBgGradient] = useState(
    'linear-gradient(160deg, #0D0B1D 0%, #1F123E 55%, #070912 100%)'
  );
  const [pkgType, setPkgType] = useState<'vip' | 'coins'>('coins');
  const [pkgTitle, setPkgTitle] = useState('');
  const [pkgPriceInr, setPkgPriceInr] = useState('250');
  const [pkgValue, setPkgValue] = useState('3000000');
  const [pkgDays, setPkgDays] = useState('30');

  // Moderation & Announcements
  const [reportsList, setReportsList] = useState<Array<Record<string, unknown>>>([]);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annTargetUid, setAnnTargetUid] = useState('');
  const [ogBabaPhotoUrl, setOgBabaPhotoUrl] = useState<string>('/assets/cutouts/og_coin.png');
  const [ogBabaSaving, setOgBabaSaving] = useState(false);
  const [ogBabaBroadcastTitle, setOgBabaBroadcastTitle] = useState('');
  const [ogBabaBroadcastBody, setOgBabaBroadcastBody] = useState('');
  const [ogBabaBroadcastType, setOgBabaBroadcastType] = useState<'broadcast' | 'announcement' | 'event' | 'system'>('broadcast');
  const [ogBabaPreviewOpen, setOgBabaPreviewOpen] = useState(true);
  const [ogBabaSending, setOgBabaSending] = useState(false);
  const [ogBabaTotalUsers, setOgBabaTotalUsers] = useState<number>(0);
  const [ogBabaHistory, setOgBabaHistory] = useState<
    Array<{
      id: number;
      title: string;
      body: string;
      formattedBody: string;
      type: string;
      createdAt: string;
      dispatchedByPublicId: string | null;
      dispatchedByRole: string | null;
    }>
  >([]);

  // VELOCITY OFFICIAL — Additional Official ID under OG BABA with scoped Moments access only (no Super Admin)
  const [velocityOfficialPhotoUrl, setVelocityOfficialPhotoUrl] = useState<string>('/assets/cutouts/og_coin.png');
  const [velocityOfficialPublicId, setVelocityOfficialPublicId] = useState<string>('VELOCITYOFFICIAL');
  const [velocityOfficialSavingAvatar, setVelocityOfficialSavingAvatar] = useState(false);
  const [velocityOfficialCaption, setVelocityOfficialCaption] = useState('');
  const [velocityOfficialMediaType, setVelocityOfficialMediaType] = useState<'photo' | 'video'>('photo');
  const [velocityOfficialMediaUrl, setVelocityOfficialMediaUrl] = useState<string>('');
  const [velocityOfficialUploadingMedia, setVelocityOfficialUploadingMedia] = useState(false);
  const [velocityOfficialPublishing, setVelocityOfficialPublishing] = useState(false);
  const [velocityOfficialDeletingId, setVelocityOfficialDeletingId] = useState<string | null>(null);
  const [velocityOfficialMoments, setVelocityOfficialMoments] = useState<
    Array<{
      id: string;
      caption: string;
      mediaType: string;
      mediaUrl: string | null;
      likesCount: number;
      commentsCount: number;
      sharesCount: number;
      createdAt: string;
    }>
  >([]);

  // Dynamic Payment QR Management & Audit Trail (Super Admin ONLY — never hardcoded)
  const [upiAccName, setUpiAccName] = useState('');
  const [upiIdInput, setUpiIdInput] = useState('');
  const [upiProvider, setUpiProvider] = useState('');
  const [upiNote, setUpiNote] = useState('');
  const [upiActive, setUpiActive] = useState(true);
  const [upiScreens, setUpiScreens] = useState<string[]>(['coins', 'vip']);
  const [upiCustomQr, setUpiCustomQr] = useState<string | null | undefined>(undefined);
  const [upiLiveQrPreview, setUpiLiveQrPreview] = useState<string | null>(null);
  const [upiCurrentVersionNum, setUpiCurrentVersionNum] = useState<number | null>(null);
  const [upiChangeSummary, setUpiChangeSummary] = useState('');
  const [qrVersions, setQrVersions] = useState<PaymentQrVersionRecord[]>([]);
  const [previewQrVersion, setPreviewQrVersion] = useState<PaymentQrVersionRecord | null>(null);

  // User Detailed Inspector & Admin Notes
  const [inspectModal, setInspectModal] = useState<{
    user: Record<string, unknown> | null;
    banReason?: string | null;
    adminNotes: Array<{ id: string; note: string; authorName: string; createdAt: string }>;
    inventory: Array<Record<string, unknown>>;
    effectivePermissions: string[];
    walletTransactions: Array<Record<string, unknown>>;
    paymentOrders: Array<Record<string, unknown>>;
    guards?: GuardRankEntry[];
    totalGuardCoins?: number;
  } | null>(null);
  const [newAdminNote, setNewAdminNote] = useState('');

  // Granular RBAC Permissions
  const [permCatalog, setPermCatalog] = useState<string[]>([]);
  const [permSets, setPermSets] = useState<
    Array<{ id: string; name: string; description?: string; permissions: string[] }>
  >([]);
  const [permHistory, setPermHistory] = useState<Array<Record<string, unknown>>>([]);
  const [permSetName, setPermSetName] = useState('');
  const [permSetDesc, setPermSetDesc] = useState('');
  const [permSetSelected, setPermSetSelected] = useState<string[]>([]);
  const [permTargetUid, setPermTargetUid] = useState('');
  const [permTargetSetId, setPermTargetSetId] = useState('');
  const [permTargetCustom, setPermTargetCustom] = useState<string[]>([]);
  const [permTargetExpires, setPermTargetExpires] = useState('');
  const [permTargetReason, setPermTargetReason] = useState('');

  // Global App Config & Voice Rooms Moderation
  const [appConfig, setAppConfig] = useState<AppConfig | null>(null);
  const [adminRooms, setAdminRooms] = useState<Array<Record<string, unknown>>>([]);
  const [roomLevelDrafts, setRoomLevelDrafts] = useState<Record<string, string>>({});
  const [roomModTargetById, setRoomModTargetById] = useState<Record<string, string>>({});
  const [roomLevelBenefits, setRoomLevelBenefits] = useState<RoomLevelBenefitConfig[]>([]);
  const [savingRoomBenefits, setSavingRoomBenefits] = useState(false);

  const [rolesAdmins, setRolesAdmins] = useState<Array<Record<string, unknown>>>([]);
  const [roleTargetUid, setRoleTargetUid] = useState('');
  const [roleAssignValue, setRoleAssignValue] = useState<AccountRole>('moderator');
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, unknown>>>([]);
  const [serverMetrics, setServerMetrics] = useState<ServerMetricsPayload | null>(null);

  const [charmResetPreview, setCharmResetPreview] = useState<{
    affectedUsersCount: number;
    charmRecordsCount: number;
    topCharmUsers: Array<{ publicId: string; name: string; charmPoints: number }>;
    lastBackupAt?: string | null;
  } | null>(null);
  const [charmResetConfirm, setCharmResetConfirm] = useState('');
  const [charmResetLoading, setCharmResetLoading] = useState(false);
  const [charmResetRunning, setCharmResetRunning] = useState(false);

  const [roomCleanupPreview, setRoomCleanupPreview] = useState<{
    nonOfficialRoomsCount: number;
    officialRoomsCount: number;
    sampleRooms: Array<{ id: string; roomCode: string; title: string; ownerPublicId?: string }>;
    lastBackupAt?: string | null;
  } | null>(null);
  const [roomCleanupConfirm, setRoomCleanupConfirm] = useState('');
  const [roomCleanupLoading, setRoomCleanupLoading] = useState(false);
  const [roomCleanupRunning, setRoomCleanupRunning] = useState(false);

  const [progResetDryRun, setProgResetDryRun] = useState<{
    approvalToken: string;
    approvalExpiresAt: string;
    backupPath: string;
    backupSizeBytes: number;
    affectedRegularUsersCount: number;
    preservedStaffCount: number;
    preservedPaymentsCount: number;
    preservedCatalogItemsCount: number;
    paidEntitlementSummary: {
      usersWithPaidCoinsCount: number;
      totalPurchasedCoinsBalance: number;
      totalApprovedPaidOrdersCount: number;
    };
    sampleUsers: Array<{
      publicId: string;
      name: string;
      email: string | null;
      coins: number;
      purchasedCoins: number;
      charmPoints: number;
      vipLevel: number;
    }>;
  } | null>(null);
  const [progResetLoading, setProgResetLoading] = useState(false);
  const [progResetRunning, setProgResetRunning] = useState(false);
  const [progResetConfirm, setProgResetConfirm] = useState('');
  const [progResetPolicy, setProgResetPolicy] = useState<
    'preserve_paid_coins' | 'reset_all_with_audit'
  >('preserve_paid_coins');

  // Admin Music Management state
  const [adminMusicTracks, setAdminMusicTracks] = useState<
    Array<{
      id: string;
      title: string;
      artist: string | null;
      audioUrl: string;
      durationSec?: number | null;
      fileSizeBytes?: number | null;
      mimeType?: string | null;
      enabled?: boolean;
      isAdminLibrary?: boolean;
      uploadedByName?: string;
      createdAt?: string;
    }>
  >([]);
  const [musicSearch, setMusicSearch] = useState('');
  const [musicEditingId, setMusicEditingId] = useState<string | null>(null);
  const [musicTitle, setMusicTitle] = useState('');
  const [musicArtist, setMusicArtist] = useState('OG VELOCITY');
  const [musicAudioUrl, setMusicAudioUrl] = useState('');
  const [musicMimeType, setMusicMimeType] = useState('audio/mpeg');
  const [musicFileSize, setMusicFileSize] = useState(0);
  const [musicDurationSec, setMusicDurationSec] = useState(0);
  const [musicEnabled, setMusicEnabled] = useState(true);
  const [musicUploading, setMusicUploading] = useState(false);
  const [musicUploadPct, setMusicUploadPct] = useState(0);
  const [musicSaving, setMusicSaving] = useState(false);
  const [musicConfirmDeleteId, setMusicConfirmDeleteId] = useState<string | null>(null);

  // Admin Terms & Game Rules Management state
  const [adminRulesDocs, setAdminRulesDocs] = useState<
    Array<{
      slug: string;
      category: 'policy' | 'community' | 'game_rule';
      title: string;
      content: string;
      version: number;
      sortOrder: number;
      published: boolean;
      requiresAcknowledgement: boolean;
      updatedAt: string;
      updatedByUid?: string | null;
    }>
  >([]);
  const [ruleEditingSlug, setRuleEditingSlug] = useState<string | null>(null);
  const [ruleSlugInput, setRuleSlugInput] = useState('');
  const [ruleTitleInput, setRuleTitleInput] = useState('');
  const [ruleCategoryInput, setRuleCategoryInput] = useState<'policy' | 'community' | 'game_rule'>('policy');
  const [ruleSortOrder, setRuleSortOrder] = useState<number>(10);
  const [ruleContentInput, setRuleContentInput] = useState('');
  const [rulePublished, setRulePublished] = useState(true);
  const [ruleRequiresAck, setRuleRequiresAck] = useState(false);
  const [ruleBumpVersion, setRuleBumpVersion] = useState(true);
  const [rulePreviewMode, setRulePreviewMode] = useState(false);
  const [ruleSaving, setRuleSaving] = useState(false);
  const [ruleConfirmDeleteSlug, setRuleConfirmDeleteSlug] = useState<string | null>(null);

  const isSuperAdmin = currentUserRole === 'super_admin';
  const isGameAdmin = currentUserRole === 'game_admin';
  const isContentGiftAdmin = currentUserRole === 'content_gift_admin';
  const canApprove = currentUserRole === 'admin' || isSuperAdmin;
  const canModerate =
    currentUserRole === 'moderator' || currentUserRole === 'admin' || isSuperAdmin;

  useEffect(() => {
    if (isContentGiftAdmin) {
      if (tab !== 'catalog' && tab !== 'banners' && tab !== 'music') {
        setTab('catalog');
      }
      if (!['gifts', 'vip-gifts', 'super-gifts', 'animations', 'backgrounds', 'events'].includes(catalogSubTab)) {
        setCatalogSubTab('gifts');
      }
    }
  }, [isContentGiftAdmin, tab, catalogSubTab]);

  const activeAdminTokenRef = useRef<string | null>(authToken);
  activeAdminTokenRef.current = authToken || activeAdminTokenRef.current;
  if (authToken) {
    setApiAuthToken(authToken);
  }

  const apiFetch = useCallback(
    async <T,>(url: string, init?: RequestInit): Promise<T> => {
      const bearerToken = activeAdminTokenRef.current || authToken;
      const resp = await sharedApiFetch(url, {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
          ...(init?.headers || {}),
        },
      });
      const data = (await resp.json().catch(() => ({}))) as T & { error?: string };
      if (!resp.ok) {
        throw new Error(data.error || `Request failed (${resp.status})`);
      }
      return data;
    },
    [authToken]
  );

  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const flash = (ok: boolean, text: string) => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    setNotice({ ok, text });
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      setNotice(null);
    }, 4500);
  };

  const loadStats = useCallback(async () => {
    const res = await apiFetch<{ ok: boolean; stats: AdminStats }>('/api/admin/stats');
    setStats(res.stats);
  }, [apiFetch]);

  const loadPayments = useCallback(async () => {
    const q = paymentFilter ? `?status=${encodeURIComponent(paymentFilter)}` : '';
    const res = await apiFetch<{ ok: boolean; orders: AdminPaymentRow[] }>(`/api/admin/payments${q}`);
    setPayments(res.orders || []);
  }, [apiFetch, paymentFilter]);

  const loadUsers = useCallback(async () => {
    const q = userSearch.trim() ? `?q=${encodeURIComponent(userSearch.trim())}` : '';
    const res = await apiFetch<{ ok: boolean; users: AdminUserRow[] }>(`/api/admin/users${q}`);
    setUsersList(res.users || []);
  }, [apiFetch, userSearch]);

  const loadCatalog = useCallback(async () => {
    if (isGameAdmin) {
      const [ev, tk, tkProg] = await Promise.all([
        apiFetch<{ events: Array<Record<string, unknown>> }>('/api/admin/events'),
        apiFetch<{ tasks: Array<Record<string, unknown>> }>('/api/admin/tasks'),
        apiFetch<{ progress?: Array<Record<string, unknown>> }>('/api/admin/tasks/progress').catch(() => ({
          progress: [],
        })),
      ]);
      setEventsList(ev.events || []);
      setTasksList(tk.tasks || []);
      setTaskProgressList(tkProg.progress || []);
      if (!progTaskId && (tk.tasks || []).length > 0) {
        setProgTaskId(String(tk.tasks[0].id));
      }
      return;
    }

    if (isContentGiftAdmin) {
      const [ev, gf, bg, anims] = await Promise.all([
        apiFetch<{ events: Array<Record<string, unknown>> }>('/api/admin/events'),
        apiFetch<{ gifts: Array<Record<string, unknown>> }>('/api/admin/gifts'),
        apiFetch<{ backgrounds: Array<Record<string, unknown>> }>('/api/admin/backgrounds'),
        apiFetch<{ animations?: ProfileAnimationItem[] }>('/api/admin/profile-animations').catch(() => ({
          animations: [],
        })),
      ]);
      setEventsList(ev.events || []);
      setGiftsList(gf.gifts || []);
      setBgsList(bg.backgrounds || []);
      setAnimationsList(anims.animations || []);
      return;
    }

    const [ev, gf, pk, tk, tkProg, bg, sh, cg, anims, emotes, giftHist, ringDists, usrList] = await Promise.all([
      apiFetch<{ events: Array<Record<string, unknown>> }>('/api/admin/events'),
      apiFetch<{ gifts: Array<Record<string, unknown>> }>('/api/admin/gifts'),
      apiFetch<{ vipPackages: Array<Record<string, unknown>>; coinPackages: Array<Record<string, unknown>> }>(
        '/api/admin/packages'
      ),
      apiFetch<{ tasks: Array<Record<string, unknown>> }>('/api/admin/tasks'),
      apiFetch<{ progress?: Array<Record<string, unknown>> }>('/api/admin/tasks/progress').catch(() => ({
        progress: [],
      })),
      apiFetch<{ backgrounds: Array<Record<string, unknown>> }>('/api/admin/backgrounds'),
      apiFetch<{ items?: ShopItem[] }>('/api/admin/shop-items').catch(() => ({ items: [] })),
      apiFetch<{ customGifts?: Array<Record<string, unknown>> }>('/api/admin/custom-gifts').catch(() => ({
        customGifts: [],
      })),
      apiFetch<{ animations?: ProfileAnimationItem[] }>('/api/admin/profile-animations').catch(() => ({
        animations: [],
      })),
      apiFetch<{ items?: EmoteCatalogItem[] }>('/api/admin/emotes').catch(() => ({ items: [] })),
      apiFetch<{ items?: Array<GiftHistoryItem & { senderPublicId?: string; recipientPublicId?: string }> }>(
        '/api/admin/gifts/history?limit=100'
      ).catch(() => ({ items: [] })),
      apiFetch<{ distributions?: RingDistributionRecord[] }>(
        '/api/admin/rings/distributions?limit=120'
      ).catch(() => ({ distributions: [] })),
      apiFetch<{ ok: boolean; users: AdminUserRow[] }>('/api/admin/users?limit=80').catch(() => ({
        ok: false,
        users: [],
      })),
    ]);
    setEventsList(ev.events || []);
    if (!ringDistEventId && (ev.events || []).length > 0) {
      setRingDistEventId(String(ev.events[0].id));
    }
    setGiftsList(gf.gifts || []);
    setVipPkgs(pk.vipPackages || []);
    setCoinPkgs(pk.coinPackages || []);
    setTasksList(tk.tasks || []);
    setTaskProgressList(tkProg.progress || []);
    if (!progTaskId && (tk.tasks || []).length > 0) {
      setProgTaskId(String(tk.tasks[0].id));
    }
    setBgsList(bg.backgrounds || []);
    const shopItemsLoaded = sh.items || [];
    setShopItemsAdminList(shopItemsLoaded);
    if (!ringDistRingId) {
      const firstRing = shopItemsLoaded.find((i) => i.category === 'ring');
      if (firstRing) setRingDistRingId(firstRing.id);
    }
    setCustomGiftsQueue(cg.customGifts || []);
    setAnimationsList(anims.animations || []);
    setEmotesList(emotes.items || []);
    setAdminGiftHistory(giftHist.items || []);
    setRingDistributions(ringDists.distributions || []);
    if (usrList.users && usrList.users.length > 0) {
      setUsersList(usrList.users);
    }
  }, [apiFetch, isGameAdmin, isContentGiftAdmin, progTaskId, ringDistEventId, ringDistRingId]);

  const loadBans = useCallback(async () => {
    const params = new URLSearchParams();
    if (banSearchUid.trim()) params.set('userUid', banSearchUid.trim());
    if (banActiveOnly) params.set('activeOnly', 'true');
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await apiFetch<{ bans?: Array<Record<string, unknown>> }>(`/api/admin/bans${qs}`);
    setBansList(res.bans || []);
  }, [apiFetch, banSearchUid, banActiveOnly]);

  const loadOgBabaBroadcasts = useCallback(async () => {
    type OgBabaRes = {
      ok: boolean;
      ogBaba?: { photoUrl?: string };
      totalRegisteredUsers?: number;
      broadcasts?: Array<{
        id: number;
        title: string;
        body: string;
        formattedBody: string;
        type: string;
        createdAt: string;
        dispatchedByPublicId: string | null;
        dispatchedByRole: string | null;
      }>;
    };
    type VelocityOfficialRes = {
      ok: boolean;
      velocityOfficial?: { publicId?: string; photoUrl?: string };
      moments?: Array<{
        id: string;
        caption: string;
        mediaType: string;
        mediaUrl: string | null;
        likesCount: number;
        commentsCount: number;
        sharesCount: number;
        createdAt: string;
      }>;
    };

    const [ogRes, voRes] = await Promise.all([
      canApprove
        ? apiFetch<OgBabaRes>('/api/admin/og-baba/broadcasts?limit=60').catch(() => null)
        : Promise.resolve<OgBabaRes | null>(null),
      apiFetch<VelocityOfficialRes>('/api/admin/velocity-official?limit=40').catch(() => null),
    ]);
    if (ogRes) {
      if (ogRes.ogBaba?.photoUrl) {
        setOgBabaPhotoUrl(ogRes.ogBaba.photoUrl);
      }
      setOgBabaTotalUsers(Number(ogRes.totalRegisteredUsers || 0));
      setOgBabaHistory(ogRes.broadcasts || []);
    }
    if (voRes) {
      if (voRes.velocityOfficial?.photoUrl) {
        setVelocityOfficialPhotoUrl(voRes.velocityOfficial.photoUrl);
      }
      if (voRes.velocityOfficial?.publicId) {
        setVelocityOfficialPublicId(voRes.velocityOfficial.publicId);
      }
      setVelocityOfficialMoments(voRes.moments || []);
    }
  }, [apiFetch, canApprove]);

  const loadModeration = useCallback(async () => {
    const res = await apiFetch<{ reports: Array<Record<string, unknown>> }>('/api/admin/reports');
    setReportsList(res.reports || []);
    if (canApprove) {
      try {
        const ogRes = await apiFetch<{ ogBaba?: { photoUrl?: string } }>('/api/admin/og-baba');
        if (ogRes.ogBaba?.photoUrl) {
          setOgBabaPhotoUrl(ogRes.ogBaba.photoUrl);
        }
      } catch {
        // Non-blocking
      }
    }
  }, [apiFetch, canApprove]);

  const applyVipConfigToEditor = useCallback((cfg: VipLevelConfig) => {
    setSelectedVipLevelNum(cfg.level);
    setVipEditTitle(cfg.title || `VIP ${cfg.level}`);
    setVipEditNameColor(cfg.nameColor || '#38BDF8');
    setVipEditShining(cfg.shiningEffect || 'none');
    setVipEditBubbleStyle(cfg.chatBubbleStyle || 'classic');
    setVipEditBonusCoins(String(cfg.bonusCoins ?? 0));
    setVipEditBonusCadence(cfg.bonusCadence || 'once');
    setVipEditValidityDays(String(cfg.validityDays ?? 30));
    setVipEditPrivilegesText((cfg.privileges || []).join('\n'));
    setVipEditEnabled(cfg.enabled !== false);
    setVipEditFrameUrl(cfg.frameAssetUrl || '');
    setVipEditGiftUrl(cfg.exclusiveGiftAssetUrl || '');
    setVipEditBubbleUrl(cfg.chatBubbleUrl || '');
    setVipEditBadgeUrl(cfg.badgeUrl || '');
    setVipEditEntryUrl(cfg.entryAnimationUrl || '');
    setVipEditDecoUrl(cfg.profileDecorationUrl || '');
  }, []);

  const loadVipOverview = useCallback(async () => {
    const [ov, usr, lvls] = await Promise.all([
      apiFetch<{
        decayConfig?: {
          enabled: boolean;
          graceDays: number;
          mode: 'fixed' | 'percent';
          dailyAmount: number;
          dailyPercent: number;
        };
        subscriptionHistory?: Array<Record<string, unknown>>;
        pointLedger?: Array<Record<string, unknown>>;
      }>('/api/admin/vip-subscriptions/overview'),
      apiFetch<{ ok: boolean; users: AdminUserRow[] }>('/api/admin/users?limit=50'),
      apiFetch<{ ok: boolean; levels?: VipLevelConfig[] }>('/api/admin/vip/levels').catch(() => ({
        ok: false,
        levels: [],
      })),
    ]);
    if (ov.decayConfig) {
      setVipDecayEnabled(Boolean(ov.decayConfig.enabled));
      setVipDecayGraceDays(String(ov.decayConfig.graceDays ?? 15));
      setVipDecayMode(ov.decayConfig.mode === 'percent' ? 'percent' : 'fixed');
      setVipDecayDailyAmount(String(ov.decayConfig.dailyAmount ?? 50));
      setVipDecayDailyPercent(String(ov.decayConfig.dailyPercent ?? 5));
    }
    setVipSubHistory(ov.subscriptionHistory || []);
    setVipPointLedgerRows(ov.pointLedger || []);
    setUsersList(usr.users || []);
    const loadedLevels = lvls.levels || [];
    setVipLevelsList(loadedLevels);
    const active = loadedLevels.find((l) => l.level === selectedVipLevelNum) || loadedLevels[0];
    if (active) {
      applyVipConfigToEditor(active);
    }
  }, [apiFetch, applyVipConfigToEditor, selectedVipLevelNum]);

  const loadSecurity = useCallback(async () => {
    const [r, l, qrCfg, qrHist] = await Promise.all([
      apiFetch<{ admins: Array<Record<string, unknown>> }>('/api/admin/roles'),
      apiFetch<{ logs: Array<Record<string, unknown>> }>('/api/admin/audit-logs'),
      apiFetch<{
        upiConfig?: {
          accountName: string;
          upiId: string;
          provider: string;
          note?: string;
          active?: boolean;
          screens?: string[];
          customQrDataUrl?: string | null;
          qrDataUrl?: string;
          versionNumber?: number;
        };
      }>('/api/admin/upi-config').catch(() => ({ upiConfig: undefined })),
      apiFetch<{ versions?: PaymentQrVersionRecord[] }>('/api/admin/upi-config/history').catch(() => ({
        versions: [],
      })),
    ]);
    setRolesAdmins(r.admins || []);
    setAuditLogs(l.logs || []);
    if (qrCfg.upiConfig) {
      const cfg = qrCfg.upiConfig;
      setUpiAccName(cfg.accountName || '');
      setUpiIdInput(cfg.upiId || '');
      setUpiProvider(cfg.provider || '');
      setUpiNote(cfg.note || '');
      setUpiActive(cfg.active !== false);
      setUpiScreens(Array.isArray(cfg.screens) && cfg.screens.length > 0 ? cfg.screens : ['coins', 'vip']);
      setUpiCustomQr(cfg.customQrDataUrl ?? null);
      setUpiLiveQrPreview(cfg.customQrDataUrl || cfg.qrDataUrl || null);
      setUpiCurrentVersionNum(cfg.versionNumber ?? null);
    }
    setQrVersions(qrHist.versions || []);
  }, [apiFetch]);

  const loadPermissions = useCallback(async () => {
    const [cat, sets, hist, rolesRes] = await Promise.all([
      apiFetch<{ permissions: string[] }>('/api/admin/permissions/catalog'),
      apiFetch<{ sets: Array<{ id: string; name: string; description?: string; permissions: string[] }> }>(
        '/api/admin/permissions/sets'
      ),
      apiFetch<{ history: Array<Record<string, unknown>> }>('/api/admin/permissions/history'),
      apiFetch<{ admins: Array<Record<string, unknown>> }>('/api/admin/roles'),
    ]);
    setPermCatalog(cat.permissions || []);
    setPermSets(sets.sets || []);
    setPermHistory(hist.history || []);
    setRolesAdmins(rolesRes.admins || []);
  }, [apiFetch]);

  const loadConfigAndRooms = useCallback(async () => {
    const [cfgRes, roomsRes, benefitsRes] = await Promise.all([
      apiFetch<{ config: AppConfig }>('/api/admin/app-config'),
      apiFetch<{ rooms: Array<Record<string, unknown>> }>('/api/admin/rooms'),
      apiFetch<{ ok: boolean; items?: RoomLevelBenefitConfig[] }>('/api/admin/room-level-benefits').catch(() => ({
        ok: false,
        items: [],
      })),
    ]);
    setAppConfig(cfgRes.config);
    setAdminRooms(roomsRes.rooms || []);
    if (Array.isArray(benefitsRes.items)) {
      setRoomLevelBenefits(benefitsRes.items);
    }
  }, [apiFetch]);

  const loadServerMetrics = useCallback(async () => {
    const res = await apiFetch<{ ok: boolean; metrics: ServerMetricsPayload }>('/api/admin/server-metrics');
    setServerMetrics(res.metrics);
  }, [apiFetch]);

  const loadTheme = useCallback(async () => {
    const res = await apiFetch<{
      ok: boolean;
      theme: AppThemeConfig & { hasDraft?: boolean };
    }>('/api/admin/theme');
    if (res.theme) {
      setThemeDraft({
        light: res.theme.light,
        dark: res.theme.dark,
        publishedAt: res.theme.publishedAt ?? null,
        updatedAt: res.theme.updatedAt ?? null,
      });
      setThemeHasDraft(Boolean(res.theme.hasDraft));
    }
  }, [apiFetch]);

  const loadBanners = useCallback(async () => {
    const res = await apiFetch<{ ok: boolean; slides: HomeBannerSlide[] }>('/api/admin/banners');
    setBannerSlides(res.slides || []);
  }, [apiFetch]);

  const loadGrandOffers = useCallback(async () => {
    const [offersRes, giftsRes, shopRes] = await Promise.all([
      apiFetch<{ ok: boolean; offers: GrandOfferPackage[] }>('/api/admin/grand-offers'),
      apiFetch<{ gifts: Array<Record<string, unknown>> }>('/api/admin/gifts').catch(() => ({ gifts: [] })),
      apiFetch<{ items?: ShopItem[] }>('/api/admin/shop-items').catch(() => ({ items: [] })),
    ]);
    setGrandOffersList(offersRes.offers || []);
    if (giftsRes.gifts) setGiftsList(giftsRes.gifts);
    if (shopRes.items) setShopItemsAdminList(shopRes.items);
  }, [apiFetch]);

  const loadOfficialRooms = useCallback(async () => {
    const [roomsRes, bgRes] = await Promise.all([
      apiFetch<{ rooms: Array<Record<string, unknown>> }>('/api/admin/rooms'),
      apiFetch<{ backgrounds: Array<Record<string, unknown>> }>('/api/admin/backgrounds').catch(() => ({
        backgrounds: [],
      })),
    ]);
    setAdminRooms(roomsRes.rooms || []);
    if (bgRes.backgrounds) setBgsList(bgRes.backgrounds);
  }, [apiFetch]);

  const loadAdminMusic = useCallback(async () => {
    const res = await apiFetch<{ tracks: typeof adminMusicTracks }>('/api/admin/music');
    setAdminMusicTracks(Array.isArray(res.tracks) ? res.tracks : []);
  }, [apiFetch]);

  const loadAdminRules = useCallback(async () => {
    const res = await apiFetch<{ documents: typeof adminRulesDocs }>('/api/admin/rules');
    const docs = Array.isArray(res.documents) ? res.documents : [];
    setAdminRulesDocs(docs);
    setRuleEditingSlug((prev) => {
      if (prev && docs.some((d) => d.slug === prev)) return prev;
      if (docs.length > 0 && !prev) {
        const first = docs[0];
        setRuleSlugInput(first.slug);
        setRuleTitleInput(first.title);
        setRuleCategoryInput(first.category);
        setRuleSortOrder(first.sortOrder);
        setRuleContentInput(first.content);
        setRulePublished(first.published);
        setRuleRequiresAck(first.requiresAcknowledgement);
        return first.slug;
      }
      return prev;
    });
  }, [apiFetch]);

  const refreshActiveTab = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === 'overview') await loadStats();
      else if (tab === 'payments') await loadPayments();
      else if (tab === 'users') await loadUsers();
      else if (tab === 'vip') await loadVipOverview();
      else if (tab === 'catalog') await loadCatalog();
      else if (tab === 'banners') await loadBanners();
      else if (tab === 'grand_offers') await loadGrandOffers();
      else if (tab === 'official_rooms') await loadOfficialRooms();
      else if (tab === 'theme') await loadTheme();
      else if (tab === 'og_baba') await loadOgBabaBroadcasts();
      else if (tab === 'music') await loadAdminMusic();
      else if (tab === 'rules') await loadAdminRules();
      else if (tab === 'moderation') await loadModeration();
      else if (tab === 'bans') await loadBans();
      else if (tab === 'permissions') await loadPermissions();
      else if (tab === 'config') await loadConfigAndRooms();
      else if (tab === 'server') await loadServerMetrics();
      else if (tab === 'security') await loadSecurity();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to load admin data.');
    } finally {
      setLoading(false);
    }
  }, [
    tab,
    loadStats,
    loadPayments,
    loadUsers,
    loadVipOverview,
    loadCatalog,
    loadBanners,
    loadGrandOffers,
    loadOfficialRooms,
    loadTheme,
    loadOgBabaBroadcasts,
    loadAdminMusic,
    loadAdminRules,
    loadModeration,
    loadBans,
    loadPermissions,
    loadConfigAndRooms,
    loadServerMetrics,
    loadSecurity,
  ]);

  useEffect(() => {
    refreshActiveTab();
  }, [refreshActiveTab]);

  // Actions
  const handleApproveOrder = async (orderId: string) => {
    try {
      await apiFetch(`/api/admin/payments/${encodeURIComponent(orderId)}/approve`, {
        method: 'POST',
        body: JSON.stringify({ reviewNote: 'Verified UTR & screenshot' }),
      });
      flash(true, `Order ${orderId} approved! VIP/Coins activated immediately.`);
      await Promise.all([loadPayments(), loadStats()]);
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Approval failed.');
    }
  };

  const handleRejectOrder = async (orderId: string) => {
    try {
      const reason = rejectReasonMap[orderId]?.trim() || 'Invalid or unverified payment proof.';
      await apiFetch(`/api/admin/payments/${encodeURIComponent(orderId)}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reviewNote: reason }),
      });
      flash(true, `Order ${orderId} rejected. VIP remains inactive.`);
      await Promise.all([loadPayments(), loadStats()]);
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Rejection failed.');
    }
  };

  const handleToggleWalletFreeze = async (targetUid: string, freeze: boolean, label?: string) => {
    try {
      await apiFetch(`/api/admin/wallets/${encodeURIComponent(targetUid)}/freeze`, {
        method: 'POST',
        body: JSON.stringify({
          freeze,
          reason: freeze ? 'Frozen by Admin moderation via /admin' : 'Unfrozen by Admin via /admin',
        }),
      });
      flash(true, `${label || targetUid} wallet ${freeze ? 'frozen' : 'unfrozen'}.`);
      if (tab === 'users') await loadUsers();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Wallet freeze toggle failed.');
    }
  };

  const handleAdjustCoins = async (sign: 1 | -1) => {
    const mag = Math.abs(Math.floor(Number(coinDeltaInput || 0)));
    if (selectedUids.length === 0 || !mag) {
      flash(false, 'Select at least one user and enter a positive coin quantity.');
      return;
    }
    try {
      await apiFetch('/api/admin/wallets/adjust', {
        method: 'POST',
        body: JSON.stringify({
          targetUids: selectedUids,
          deltaCoins: sign * mag,
          reason: coinReasonInput.trim() || (sign > 0 ? 'Admin Coin Grant' : 'Admin Coin Deduction'),
        }),
      });
      flash(
        true,
        `${sign > 0 ? 'Added' : 'Deducted'} ${mag.toLocaleString()} Coins for ${selectedUids.length} user(s).`
      );
      await loadUsers();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Coin adjustment failed.');
    }
  };

  const handleLookupCharmUser = async (overrideQuery?: string) => {
    const query = String(overrideQuery ?? charmSearchId).trim();
    if (!query) {
      flash(false, 'Enter a User ID to look up charm balance.');
      return;
    }
    setCharmSearchId(query);
    setCharmLookupLoading(true);
    setCharmConfirmPending(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        user: {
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
        };
      }>(`/api/admin/charm/lookup?query=${encodeURIComponent(query)}`);
      setCharmTarget(res.user);
    } catch (err) {
      setCharmTarget(null);
      flash(false, err instanceof Error ? err.message : 'Failed to look up user charm.');
    } finally {
      setCharmLookupLoading(false);
    }
  };

  const handlePrepareCharmConfirmation = () => {
    if (!charmTarget) {
      flash(false, 'Search and select a user by User ID first.');
      return;
    }
    const parsed = Number(charmAmountInput);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
      flash(false, 'Enter a valid positive whole number for charm amount.');
      return;
    }
    const cleanReason = charmReasonInput.trim();
    if (cleanReason.length < 3) {
      flash(false, 'Enter a reason for this charm adjustment (minimum 3 characters).');
      return;
    }
    if (charmOp === 'deduct' && parsed > charmTarget.charmPoints) {
      flash(
        false,
        `Cannot deduct ${parsed.toLocaleString()} charm — user currently has ${charmTarget.charmPoints.toLocaleString()} charm.`
      );
      return;
    }
    const remainingCharm =
      charmOp === 'deduct'
        ? Math.max(0, charmTarget.charmPoints - parsed)
        : charmTarget.charmPoints + parsed;
    const reqId = `CHARM-${Date.now()}-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
    setCharmConfirmPending({
      requestId: reqId,
      operation: charmOp,
      amount: parsed,
      reason: cleanReason,
      previousCharm: charmTarget.charmPoints,
      remainingCharm,
    });
  };

  const handleConfirmCharmAdjust = async () => {
    if (!charmTarget || !charmConfirmPending || charmSubmitting) return;
    setCharmSubmitting(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        result: {
          operation: 'add' | 'deduct';
          amount: number;
          previousCharm: number;
          updatedCharm: number;
          previousCharmLevel: number;
          updatedCharmLevel: number;
          duplicate: boolean;
        };
      }>('/api/admin/charm/adjust', {
        method: 'POST',
        body: JSON.stringify({
          targetUid: charmTarget.uid,
          operation: charmConfirmPending.operation,
          amount: charmConfirmPending.amount,
          reason: charmConfirmPending.reason,
          requestId: charmConfirmPending.requestId,
        }),
      });
      setCharmConfirmPending(null);
      setCharmAmountInput('');
      setCharmReasonInput('');
      flash(
        true,
        res.result.duplicate
          ? 'Duplicate request prevented — charm balance already updated.'
          : `${res.result.operation === 'deduct' ? 'Deducted' : 'Added'} ${res.result.amount.toLocaleString()} Charm for ${charmTarget.name} (${res.result.previousCharm.toLocaleString()} → ${res.result.updatedCharm.toLocaleString()}, Charm Lv.${res.result.updatedCharmLevel}).`
      );
      await handleLookupCharmUser(charmTarget.publicId);
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Charm adjustment failed.');
    } finally {
      setCharmSubmitting(false);
    }
  };

  const handleSetUserStatus = async (uid: string, status: 'active' | 'suspended' | 'banned') => {
    try {
      await apiFetch(`/api/admin/users/${encodeURIComponent(uid)}/status`, {
        method: 'POST',
        body: JSON.stringify({ status, reason: `Updated to ${status} via /admin` }),
      });
      flash(true, `Account status updated to "${status}".`);
      await loadUsers();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleOpenUserHistory = async (uid: string) => {
    try {
      const data = await apiFetch<{
        user: Record<string, unknown> | null;
        walletTransactions: Array<Record<string, unknown>>;
        paymentOrders: Array<Record<string, unknown>>;
        vipSubscriptionHistory?: Array<Record<string, unknown>>;
        vipPointLedger?: Array<Record<string, unknown>>;
      }>(`/api/admin/users/${encodeURIComponent(uid)}/history`);
      setHistoryModal(data);
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to fetch user history.');
    }
  };

  const handleSubmitVipOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vipOverrideTarget) return;
    if (vipOverrideReason.trim().length < 3) {
      flash(false, 'Mandatory reason (minimum 3 characters) is required for VIP status update.');
      return;
    }
    try {
      await apiFetch(`/api/admin/users/${encodeURIComponent(vipOverrideTarget.uid)}/vip`, {
        method: 'POST',
        body: JSON.stringify({
          vipStatus: vipOverrideStatus,
          durationDays: vipOverrideDays,
          reason: vipOverrideReason.trim(),
        }),
      });
      flash(true, `VIP status updated for ${vipOverrideTarget.publicId}.`);
      setVipOverrideTarget(null);
      await loadUsers();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'VIP update failed.');
    }
  };

  const handleSaveShopItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopName.trim()) {
      flash(false, 'Item name is required.');
      return;
    }
    const parsedPrice = Math.max(0, Math.floor(Number(shopPriceCoins || 0)));
    if (shopCategory === 'ring' && (parsedPrice < 600_000 || parsedPrice > 5_000_000)) {
      flash(false, 'Ring prices must be between 600,000 and 5,000,000 Coins.');
      return;
    }
    const parsedDays = shopDurationDays.trim() ? Math.max(1, Math.floor(Number(shopDurationDays))) : null;
    try {
      await apiFetch('/api/admin/shop-items', {
        method: 'POST',
        body: JSON.stringify({
          id: shopEditingId || undefined,
          name: shopName.trim(),
          category: shopCategory,
          description: shopDescription.trim() || `${shopName.trim()} (${shopCategory})`,
          priceCoins: parsedPrice,
          durationDays: parsedDays,
          imageUrl: shopImageUrl.trim() || null,
          previewColor: shopPreviewColor || '#22D3EE',
          active: shopActive,
        }),
      });
      flash(true, shopEditingId ? `Updated shop item "${shopName.trim()}".` : `Created shop item "${shopName.trim()}".`);
      setShopEditingId(null);
      setShopName('');
      setShopDescription('');
      setShopImageUrl('');
      await loadCatalog();
      onShopItemsChanged?.();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to save shop item.');
    }
  };

  const handleToggleShopItemActive = async (item: ShopItem) => {
    try {
      await apiFetch(`/api/admin/shop-items/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: item.active === false }),
      });
      flash(true, `${item.name} ${item.active === false ? 'activated' : 'deactivated'}.`);
      await loadCatalog();
      onShopItemsChanged?.();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to toggle shop item.');
    }
  };

  const handleDeleteShopItem = async (item: ShopItem) => {
    try {
      await apiFetch(`/api/admin/shop-items/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
      flash(true, `Deleted shop item "${item.name}".`);
      await loadCatalog();
      onShopItemsChanged?.();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to delete shop item.');
    }
  };

  const handleToggleRingChannel = async (
    item: ShopItem,
    channelKey: keyof RingDistributionChannels
  ) => {
    const cur: RingDistributionChannels = {
      coinPurchase: item.distributionChannels?.coinPurchase !== false,
      giftSend: Boolean(item.distributionChannels?.giftSend),
      eventReward: Boolean(item.distributionChannels?.eventReward),
      freeAdminReward: item.distributionChannels?.freeAdminReward !== false,
    };
    const nextChannels = { ...cur, [channelKey]: !cur[channelKey] };
    setRingChannelSavingId(item.id);
    try {
      await apiFetch(`/api/admin/rings/${encodeURIComponent(item.id)}/channels`, {
        method: 'PATCH',
        body: JSON.stringify({ distributionChannels: nextChannels }),
      });
      setShopItemsAdminList((prev) =>
        prev.map((s) =>
          s.id === item.id ? { ...s, distributionChannels: nextChannels } : s
        )
      );
      flash(true, `Updated channels for ${item.name}.`);
      onShopItemsChanged?.();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to update ring channel.');
    } finally {
      setRingChannelSavingId(null);
    }
  };

  const handleDistributeRings = async (e: React.FormEvent) => {
    e.preventDefault();
    const typedTargets = ringDistTargetInput
      .split(/[\s,;]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    const targetIdentifiers = Array.from(new Set([...ringDistSelectedUids, ...typedTargets]));
    if (!ringDistRingId) {
      flash(false, 'Select a Ring first.');
      return;
    }
    if (targetIdentifiers.length === 0) {
      flash(false, 'Select at least one player or enter Public User IDs.');
      return;
    }
    if (ringDistChannel === 'event_reward' && !ringDistEventId) {
      flash(false, 'Select an Event for Event Reward distribution.');
      return;
    }
    setRingDistSubmitting(true);
    try {
      const res = await apiFetch<{ ok: boolean; distributions?: RingDistributionRecord[] }>(
        '/api/admin/rings/distribute',
        {
          method: 'POST',
          body: JSON.stringify({
            ringItemId: ringDistRingId,
            targetIdentifiers,
            channel: ringDistChannel,
            eventId: ringDistChannel === 'event_reward' ? ringDistEventId : null,
            validityKey: ringDistValidity,
            equipImmediately: ringDistEquipNow,
            note: ringDistNote.trim() || null,
          }),
        }
      );
      const count = res.distributions?.length ?? targetIdentifiers.length;
      flash(true, `Ring delivered to ${count} user(s) with 0 Coins deducted and inbox receipt sent.`);
      setRingDistTargetInput('');
      setRingDistSelectedUids([]);
      setRingDistNote('');
      await loadCatalog();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to distribute ring.');
    } finally {
      setRingDistSubmitting(false);
    }
  };

  const handleRevokeRingDistribution = async (distId: string) => {
    try {
      await apiFetch(`/api/admin/rings/distributions/${encodeURIComponent(distId)}/revoke`, {
        method: 'POST',
      });
      flash(true, `Revoked ring delivery ${distId}.`);
      await loadCatalog();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to revoke ring distribution.');
    }
  };

  const handleApproveCustomGift = async (giftId: string, defaultCost: number, defaultCharm: number) => {
    const ov = customGiftOverrides[giftId] || {};
    const cost = Math.max(1, Math.floor(Number(ov.cost ?? defaultCost)));
    const charmValue = Math.max(1, Math.floor(Number(ov.charmValue ?? defaultCharm)));
    try {
      await apiFetch(`/api/admin/custom-gifts/${encodeURIComponent(giftId)}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          cost,
          charmValue,
          reviewNote: ov.reviewNote?.trim() || 'Approved & published to Gift Dock',
        }),
      });
      flash(true, 'Custom gift approved & published live!');
      await loadCatalog();
      onCustomGiftsChanged?.();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to approve custom gift.');
    }
  };

  const handleRejectCustomGift = async (giftId: string) => {
    const ov = customGiftOverrides[giftId] || {};
    try {
      await apiFetch(`/api/admin/custom-gifts/${encodeURIComponent(giftId)}/reject`, {
        method: 'POST',
        body: JSON.stringify({
          reviewNote: ov.reviewNote?.trim() || 'Did not meet artwork guidelines.',
        }),
      });
      flash(true, 'Custom gift submission rejected.');
      await loadCatalog();
      onCustomGiftsChanged?.();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to reject custom gift.');
    }
  };

  const handleCreateBan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banTargetUid.trim()) {
      flash(false, 'Target User ID / Public ID is required.');
      return;
    }
    if (banReason.trim().length < 2) {
      flash(false, 'Ban reason (min 2 characters) is required.');
      return;
    }
    const isHourPreset = banDurationPreset.endsWith('h');
    const durationHours = isHourPreset ? Number(banDurationPreset.replace('h', '')) : null;
    const durationDays =
      banDurationPreset === 'permanent' || isHourPreset
        ? null
        : banDurationPreset === 'custom'
          ? Math.max(1, Math.floor(Number(banCustomDays || 1)))
          : Number(banDurationPreset);
    try {
      await apiFetch(`/api/admin/users/${encodeURIComponent(banTargetUid.trim())}/bans`, {
        method: 'POST',
        body: JSON.stringify({
          banType,
          durationDays,
          durationHours,
          reason: banReason.trim(),
        }),
      });
      flash(true, `Applied ${banType.toUpperCase()} ban to ${banTargetUid.trim()}.`);
      setBanReason('');
      await loadBans();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to create ban.');
    }
  };

  const handleRevokeBan = async (banId: number) => {
    try {
      await apiFetch(`/api/admin/bans/${banId}/revoke`, { method: 'POST' });
      flash(true, `Ban #${banId} revoked.`);
      await loadBans();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to revoke ban.');
    }
  };

  const handleAdminGrantVip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vipGrantTargetId.trim()) {
      flash(false, 'Enter target Public User ID.');
      return;
    }
    if (vipGrantReason.trim().length < 3) {
      flash(false, 'Mandatory audit reason (minimum 3 characters) is required.');
      return;
    }
    try {
      await apiFetch('/api/admin/vip-subscriptions/grant', {
        method: 'POST',
        body: JSON.stringify({
          targetUserUid: vipGrantTargetId.trim(),
          months: Number(vipGrantMonths || 1),
          reason: vipGrantReason.trim(),
        }),
      });
      flash(true, `Granted ${vipGrantMonths} month(s) VIP subscription to ${vipGrantTargetId.trim()}.`);
      setVipGrantReason('');
      await loadVipOverview();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'VIP subscription grant failed.');
    }
  };

  const handleSaveDecayConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/vip-decay-config', {
        method: 'PUT',
        body: JSON.stringify({
          enabled: vipDecayEnabled,
          graceDays: Number(vipDecayGraceDays || 15),
          mode: vipDecayMode,
          dailyAmount: Number(vipDecayDailyAmount || 50),
          dailyPercent: Number(vipDecayDailyPercent || 5),
        }),
      });
      flash(true, 'VIP Point Decay configuration saved.');
      await loadVipOverview();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to save decay config.');
    }
  };

  const handleRunDecaySweepNow = async () => {
    try {
      const res = await apiFetch<{
        ok: boolean;
        summary?: { expiredUpdated?: number; decayedUsers?: number; totalPointsDeducted?: number };
      }>('/api/admin/vip-decay/run', { method: 'POST' });
      const s = res.summary;
      flash(
        true,
        `Decay sweep done: ${s?.expiredUpdated ?? 0} expired, ${s?.decayedUsers ?? 0} decayed (-${s?.totalPointsDeducted ?? 0} pts).`
      );
      await loadVipOverview();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to run decay sweep.');
    }
  };

  const handleUploadVipAsset = async (
    fieldKey: string,
    file: File,
    setter: (url: string) => void
  ) => {
    setVipUploadingField(fieldKey);
    try {
      const url = await uploadImageAsset(file, {
        authToken,
        maxDim: 900,
        quality: 0.88,
        maxCompressedBytes: 650_000,
      });
      setter(url);
      flash(true, `Uploaded VIP ${fieldKey} asset.`);
    } catch (err) {
      flash(false, err instanceof Error ? err.message : `Failed to upload ${fieldKey} asset.`);
    } finally {
      setVipUploadingField(null);
    }
  };

  const handleSaveVipLevelConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setVipSavingLevel(true);
    try {
      const privileges = vipEditPrivilegesText
        .split(/\r?\n|,/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await apiFetch<{ ok: boolean; config?: VipLevelConfig }>(
        `/api/admin/vip/levels/${selectedVipLevelNum}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            title: vipEditTitle.trim() || `VIP ${selectedVipLevelNum}`,
            nameColor: vipEditNameColor.trim() || '#38BDF8',
            shiningEffect: vipEditShining,
            chatBubbleStyle: vipEditBubbleStyle.trim() || 'classic',
            bonusCoins: Math.max(0, Math.floor(Number(vipEditBonusCoins || 0))),
            bonusCadence: vipEditBonusCadence,
            validityDays: Math.max(1, Math.floor(Number(vipEditValidityDays || 30))),
            privileges,
            enabled: vipEditEnabled,
            frameAssetUrl: vipEditFrameUrl.trim() || null,
            exclusiveGiftAssetUrl: vipEditGiftUrl.trim() || null,
            chatBubbleUrl: vipEditBubbleUrl.trim() || null,
            badgeUrl: vipEditBadgeUrl.trim() || null,
            entryAnimationUrl: vipEditEntryUrl.trim() || null,
            profileDecorationUrl: vipEditDecoUrl.trim() || null,
          }),
        }
      );
      if (res.config) {
        setVipLevelsList((prev) =>
          prev.map((l) => (l.level === res.config!.level ? res.config! : l))
        );
      }
      flash(true, `Saved VIP ${selectedVipLevelNum} configuration & synced live.`);
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to save VIP level config.');
    } finally {
      setVipSavingLevel(false);
    }
  };

  const resetEventForm = () => {
    setEvtEditingId(null);
    setEvtTitle('');
    setEvtSub('');
    setEvtDescription('');
    setEvtBannerUrl('');
    setEvtRules('');
    setEvtParticipation('join');
    setEvtStatus('live');
    setEvtStartsAt('');
    setEvtEndsAt('');
    setEvtReward('5000');
    setEvtRewards([]);
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isContentGiftAdmin) {
      if (!evtEditingId) {
        flash(false, 'Select an existing event first to update its poster.');
        return;
      }
      try {
        await apiFetch('/api/admin/events', {
          method: 'POST',
          body: JSON.stringify({
            id: evtEditingId,
            bannerUrl: evtBannerUrl.trim() || null,
          }),
        });
        resetEventForm();
        flash(true, 'Event poster updated cleanly!');
        await loadCatalog();
        onRefreshApp();
      } catch (err) {
        flash(false, err instanceof Error ? err.message : 'Failed to update event poster.');
      }
      return;
    }

    if (!evtTitle.trim()) return;
    try {
      await apiFetch('/api/admin/events', {
        method: 'POST',
        body: JSON.stringify({
          id: evtEditingId || undefined,
          title: evtTitle.trim(),
          subtitle: evtSub.trim(),
          description: evtDescription.trim(),
          bannerUrl: evtBannerUrl.trim() || null,
          rules: evtRules.trim(),
          participationRequirement: evtParticipation,
          status: evtStatus,
          startsAt: evtStartsAt ? new Date(evtStartsAt).toISOString() : undefined,
          endsAt: evtEndsAt ? new Date(evtEndsAt).toISOString() : undefined,
          rewardCoins: Math.max(0, Number(evtReward || 0)),
          rewards: evtRewards,
        }),
      });
      const wasEdit = Boolean(evtEditingId);
      resetEventForm();
      flash(true, wasEdit ? 'Event updated & synced!' : 'Live event published and synced to all users!');
      await loadCatalog();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to save event.');
    }
  };

  const handleDeleteEvent = async (id: string) => {
    try {
      await apiFetch(`/api/admin/events/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (evtEditingId === id) resetEventForm();
      flash(true, 'Event removed.');
      await loadCatalog();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to delete event.');
    }
  };

  const handleSaveTheme = async (publish: boolean) => {
    setThemeSaving(true);
    try {
      const res = await apiFetch<{ ok: boolean; theme: AppThemeConfig & { hasDraft?: boolean } }>(
        '/api/admin/theme',
        {
          method: 'PUT',
          body: JSON.stringify({
            light: themeDraft.light,
            dark: themeDraft.dark,
            publish,
          }),
        }
      );
      if (res.theme) {
        setThemeDraft({
          light: res.theme.light,
          dark: res.theme.dark,
          publishedAt: res.theme.publishedAt ?? null,
          updatedAt: res.theme.updatedAt ?? null,
        });
        setThemeHasDraft(Boolean(res.theme.hasDraft));
      }
      flash(true, publish ? 'App Theme published live to all users!' : 'App Theme draft saved.');
      if (publish) onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to save theme.');
    } finally {
      setThemeSaving(false);
    }
  };

  const handlePublishDraftTheme = async () => {
    setThemeSaving(true);
    try {
      const res = await apiFetch<{ ok: boolean; theme: AppThemeConfig & { hasDraft?: boolean } }>(
        '/api/admin/theme/publish',
        { method: 'POST' }
      );
      if (res.theme) {
        setThemeDraft({
          light: res.theme.light,
          dark: res.theme.dark,
          publishedAt: res.theme.publishedAt ?? null,
          updatedAt: res.theme.updatedAt ?? null,
        });
        setThemeHasDraft(false);
      }
      flash(true, 'Draft theme published live!');
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to publish theme.');
    } finally {
      setThemeSaving(false);
    }
  };

  const handleRestoreDefaultTheme = async () => {
    setThemeSaving(true);
    try {
      const res = await apiFetch<{ ok: boolean; theme: AppThemeConfig }>(
        '/api/admin/theme/restore',
        { method: 'POST' }
      );
      if (res.theme) {
        setThemeDraft({
          light: res.theme.light,
          dark: res.theme.dark,
          publishedAt: res.theme.publishedAt ?? null,
          updatedAt: res.theme.updatedAt ?? null,
        });
        setThemeHasDraft(false);
      }
      flash(true, 'Restored default Light & Dark OG VELOCITY theme!');
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to restore default theme.');
    } finally {
      setThemeSaving(false);
    }
  };

  const handleSaveBanners = async () => {
    setBannerSaving(true);
    try {
      const ordered = bannerSlides.map((s, idx) => ({ ...s, sortOrder: idx + 1 }));
      const res = await apiFetch<{ ok: boolean; slides: HomeBannerSlide[] }>('/api/admin/banners', {
        method: 'PUT',
        body: JSON.stringify({ slides: ordered }),
      });
      setBannerSlides(res.slides || ordered);
      flash(true, 'Home promotional banners saved & synced live!');
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to save Home Banners.');
    } finally {
      setBannerSaving(false);
    }
  };

  const resetGrandOfferForm = () => {
    setOfferEditingId(null);
    setOfferTitle('');
    setOfferSubtitle('');
    setOfferDesc('');
    setOfferType('coins_vip_combo');
    setOfferPosterUrl('');
    setOfferOriginalInr('499');
    setOfferPriceInr('249');
    setOfferCoins('2500000');
    setOfferVipLevel('1');
    setOfferVipDays('30');
    setOfferLimit('1');
    setOfferSort('1');
    setOfferActive(true);
    setOfferStartsAt('');
    setOfferEndsAt('');
    setOfferRewards([]);
  };

  const handleSaveGrandOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerTitle.trim()) return;
    setOfferSaving(true);
    try {
      await apiFetch('/api/admin/grand-offers', {
        method: 'POST',
        body: JSON.stringify({
          id: offerEditingId || undefined,
          title: offerTitle.trim(),
          subtitle: offerSubtitle.trim(),
          description: offerDesc.trim(),
          offerType,
          posterUrl: offerPosterUrl.trim() || null,
          originalPriceInr: Math.max(1, Number(offerOriginalInr || 499)),
          priceInr: Math.max(1, Number(offerPriceInr || 199)),
          coinsAmount: Math.max(0, Number(offerCoins || 0)),
          vipLevel: Math.max(0, Math.min(20, Number(offerVipLevel || 0))),
          vipDays: Math.max(0, Number(offerVipDays || 0)),
          purchaseLimit: Math.max(0, Number(offerLimit || 0)),
          sortOrder: Number(offerSort || 1),
          active: offerActive,
          startsAt: offerStartsAt ? new Date(offerStartsAt).toISOString() : null,
          endsAt: offerEndsAt ? new Date(offerEndsAt).toISOString() : null,
          extraRewards: offerRewards,
        }),
      });
      const wasEdit = Boolean(offerEditingId);
      resetGrandOfferForm();
      flash(true, wasEdit ? 'Grand Offer updated!' : 'Grand Offer published!');
      await loadGrandOffers();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to save Grand Offer.');
    } finally {
      setOfferSaving(false);
    }
  };

  const handleDeleteGrandOffer = async (id: string) => {
    try {
      await apiFetch(`/api/admin/grand-offers/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (offerEditingId === id) resetGrandOfferForm();
      flash(true, 'Grand Offer deleted.');
      await loadGrandOffers();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to delete Grand Offer.');
    }
  };

  const resetOfficialRoomForm = () => {
    setOffRoomEditingId(null);
    setOffRoomTitle('');
    setOffRoomTopic('');
    setOffRoomDpUrl('');
    setOffRoomBgThemeId('bg-lv1-midnight-black');
    setOffRoomBgUrl('');
    setOffRoomCapacity(15);
    setOffRoomOwnerUid('');
    setOffRoomStatus('active');
  };

  const handleSaveOfficialRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offRoomTitle.trim()) return;
    setOffRoomSaving(true);
    try {
      if (offRoomEditingId) {
        await apiFetch(`/api/admin/official-rooms/${encodeURIComponent(offRoomEditingId)}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title: offRoomTitle.trim(),
            topic: offRoomTopic.trim(),
            dpUrl: offRoomDpUrl.trim() || null,
            bgThemeId: offRoomBgThemeId,
            bgUrl: offRoomBgUrl.trim() || null,
            status: offRoomStatus,
          }),
        });
        flash(true, 'Official Voice Room updated!');
      } else {
        await apiFetch('/api/admin/official-rooms', {
          method: 'POST',
          body: JSON.stringify({
            title: offRoomTitle.trim(),
            topic: offRoomTopic.trim() || 'Official OG VELOCITY Voice Room',
            dpUrl: offRoomDpUrl.trim() || null,
            bgThemeId: offRoomBgThemeId,
            bgUrl: offRoomBgUrl.trim() || null,
            seatCapacity: offRoomCapacity,
            ownerUid: offRoomOwnerUid.trim() || undefined,
          }),
        });
        flash(true, 'New Official Voice Room created & published!');
      }
      resetOfficialRoomForm();
      await loadOfficialRooms();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to save Official Room.');
    } finally {
      setOffRoomSaving(false);
    }
  };

  const handleToggleOfficialRoomStatus = async (roomId: string, nextStatus: 'active' | 'closed') => {
    try {
      await apiFetch(`/api/admin/official-rooms/${encodeURIComponent(roomId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      flash(true, `Official Room marked ${nextStatus}.`);
      await loadOfficialRooms();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to update Official Room status.');
    }
  };

  const getSuggestedVipGiftPrice = (level: number): number => {
    const safeLvl = Math.max(1, Math.min(20, Math.floor(level || 1)));
    const tiers = [
      5000, 10000, 15000, 25000, 40000,
      60000, 85000, 110000, 150000, 200000,
      260000, 320000, 400000, 500000, 620000,
      750000, 900000, 1100000, 1350000, 1600000,
    ];
    return tiers[safeLvl - 1] ?? 50000;
  };

  const getSuggestedSuperGiftPrice = (): number => {
    const maxNonSuper = giftsList.reduce((acc, g) => {
      const cat = String(g.category || 'standard');
      if (cat === 'super') return acc;
      return Math.max(acc, Number(g.cost ?? 0));
    }, 0);
    return Math.max(500000, Math.ceil((maxNonSuper + 100000) / 50000) * 50000);
  };

  const resetGiftForm = (targetMode?: 'all' | 'vip' | 'super') => {
    const mode =
      targetMode ??
      (catalogSubTab === 'vip-gifts' ? 'vip' : catalogSubTab === 'super-gifts' ? 'super' : giftSectionTab);
    const defaultVipLvl = giftVipLevelFilter > 0 ? giftVipLevelFilter : 1;
    setGiftEditingId(null);
    setGiftName('');
    if (mode === 'vip') {
      const suggested = getSuggestedVipGiftPrice(defaultVipLvl);
      setGiftCost(String(suggested));
      setGiftCharm(String(suggested));
      setGiftRarity('Signature');
      setGiftCategory('vip');
      setGiftReturnMin('0');
      setGiftReturnMax('0');
    } else if (mode === 'super') {
      const suggested = getSuggestedSuperGiftPrice();
      setGiftCost(String(suggested));
      setGiftCharm(String(suggested));
      setGiftRarity('Mythic');
      setGiftCategory('super');
      setGiftReturnMin('0');
      setGiftReturnMax('0');
    } else {
      setGiftCost('300');
      setGiftCharm('300');
      setGiftRarity('Signature');
      setGiftCategory('standard');
      setGiftReturnMin('10');
      setGiftReturnMax('45');
    }
    setGiftArtworkUrl('');
    setGiftVideoUrl('');
    setGiftAnimDurationMs('7000');
    setGiftUploadPct(null);
    setGiftVipLevel(String(defaultVipLvl));
    setGiftSuperMinVip('0');
    setGiftFullScreenAnim(true);
    setGiftAllowedUsersInput('');
    setConfirmDeleteGiftId(null);
  };

  const handleCreateGift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!giftName.trim()) return;
    const costVal = Math.max(1, Number(giftCost || 100));
    const charmVal = Math.max(1, Number(giftCharm || costVal));
    const minRet = Number(giftReturnMin || 0);
    const maxRet = Number(giftReturnMax || 0);
    if (!Number.isFinite(minRet) || !Number.isFinite(maxRet) || minRet < 0 || maxRet < minRet) {
      flash(false, 'Return coins max must be greater than or equal to return coins min (and >= 0).');
      return;
    }
    if (maxRet >= costVal) {
      flash(false, 'Return coins must always be strictly less than the gift coin cost.');
      return;
    }
    const parsedAllowedUsers = giftAllowedUsersInput
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    setGiftSaving(true);
    try {
      await apiFetch('/api/admin/gifts', {
        method: 'POST',
        body: JSON.stringify({
          id: giftEditingId || undefined,
          name: giftName.trim(),
          cost: costVal,
          charmValue: charmVal,
          rarity: giftRarity,
          category: giftCategory,
          randomCoinsMin: minRet,
          randomCoinsMax: maxRet,
          artworkUrl: giftArtworkUrl.trim() || null,
          animationUrl: giftVideoUrl.trim() || null,
          animationDurationMs: Math.max(7000, Math.min(30000, Number(giftAnimDurationMs || 7000))),
          vipLevel: giftCategory === 'vip' ? Math.max(1, Math.min(20, Number(giftVipLevel || 1))) : undefined,
          minVipLevel: giftCategory === 'super' ? Math.max(0, Math.min(20, Number(giftSuperMinVip || 0))) : undefined,
          fullScreenAnimation: giftCategory === 'super' ? giftFullScreenAnim : undefined,
          allowedUserUids: giftCategory === 'super' ? parsedAllowedUsers : undefined,
        }),
      });
      const wasEditing = Boolean(giftEditingId);
      const savedMode = giftCategory === 'vip' ? 'vip' : giftCategory === 'super' ? 'super' : 'all';
      resetGiftForm(savedMode);
      flash(
        true,
        wasEditing
          ? 'Gift updated in live catalog!'
          : giftCategory === 'vip'
            ? `VIP ${giftVipLevel} gift published!`
            : giftCategory === 'super'
              ? 'Special Gift published to live catalog!'
              : 'Gift added to live catalog!'
      );
      await loadCatalog();
      onCustomGiftsChanged?.();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to save gift.');
    } finally {
      setGiftSaving(false);
    }
  };

  const handleToggleGiftActive = async (id: string, active: boolean) => {
    try {
      await apiFetch(`/api/admin/gifts/${encodeURIComponent(id)}/toggle`, {
        method: 'PATCH',
        body: JSON.stringify({ active }),
      });
      flash(true, active ? 'Gift enabled in live catalog.' : 'Gift disabled.');
      await loadCatalog();
      onCustomGiftsChanged?.();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to update gift status.');
    }
  };

  const handleDeleteGift = async (id: string) => {
    try {
      const resp = await apiFetch<{ ok: boolean; mode?: 'deleted' | 'deactivated' }>(
        `/api/admin/gifts/${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      );
      setConfirmDeleteGiftId(null);
      if (giftEditingId === id) {
        resetGiftForm();
      }
      flash(
        true,
        resp?.mode === 'deleted'
          ? 'Gift permanently deleted from catalog.'
          : 'Gift has user gift history — safely disabled to preserve user Gift Walls.'
      );
      await loadCatalog();
      onCustomGiftsChanged?.();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to delete gift.');
    }
  };

  const handleDeactivateGift = async (id: string) => {
    await handleToggleGiftActive(id, false);
  };

  const handleCreatePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pkgTitle.trim()) return;
    try {
      if (pkgType === 'vip') {
        await apiFetch('/api/admin/packages/vip', {
          method: 'POST',
          body: JSON.stringify({
            name: pkgTitle.trim(),
            priceInr: Number(pkgPriceInr || 200),
            grantedVipLevel: 1,
            bonusGrowth: 0,
            durationDays: Number(pkgDays || 30),
          }),
        });
      } else {
        await apiFetch('/api/admin/packages/coins', {
          method: 'POST',
          body: JSON.stringify({
            label: pkgTitle.trim(),
            priceInr: Number(pkgPriceInr || 100),
            coins: Number(pkgValue || 1000000),
          }),
        });
      }
      setPkgTitle('');
      flash(true, 'Package saved to catalog!');
      await loadCatalog();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to save package.');
    }
  };

  const resetTaskForm = () => {
    setTaskEditingId(null);
    setTaskTitle('');
    setTaskSubtitle('');
    setTaskCategory('daily');
    setTaskActionType('checkin');
    setTaskTargetCount('1');
    setTaskReward('500');
    setTaskSortOrder('10');
    setTaskActive(true);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    try {
      const payload = {
        title: taskTitle.trim(),
        subtitle: taskSubtitle.trim(),
        category: taskCategory,
        actionType: taskActionType,
        targetCount: Math.max(1, Number(taskTargetCount || 1)),
        rewardCoins: Math.max(1, Number(taskReward || 500)),
        sortOrder: Number(taskSortOrder || 10),
        active: taskActive,
      };
      if (taskEditingId) {
        await apiFetch(`/api/admin/tasks/${encodeURIComponent(taskEditingId)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        flash(true, 'Task updated!');
      } else {
        await apiFetch('/api/admin/tasks', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        flash(true, 'Task created!');
      }
      resetTaskForm();
      await loadCatalog();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to save task.');
    }
  };

  const handleEditTask = (t: Record<string, unknown>) => {
    setTaskEditingId(String(t.id));
    setTaskTitle(String(t.title || ''));
    setTaskSubtitle(String(t.subtitle || ''));
    setTaskCategory(String(t.category || 'daily'));
    setTaskActionType(String(t.actionType || 'checkin'));
    setTaskTargetCount(String(t.targetCount ?? 1));
    setTaskReward(String(t.rewardCoins ?? 500));
    setTaskSortOrder(String(t.sortOrder ?? 10));
    setTaskActive(t.active !== false);
  };

  const handleToggleTaskActive = async (t: Record<string, unknown>) => {
    try {
      await apiFetch(`/api/admin/tasks/${encodeURIComponent(String(t.id))}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: t.active === false }),
      });
      flash(true, t.active === false ? 'Task activated!' : 'Task paused!');
      await loadCatalog();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to toggle task.');
    }
  };

  const handleDeleteTask = async (id: string) => {
    try {
      await apiFetch(`/api/admin/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (taskEditingId === id) resetTaskForm();
      flash(true, 'Task deleted!');
      await loadCatalog();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to delete task.');
    }
  };

  const handleAdminUpdateTaskProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!progUserId.trim() || !progTaskId.trim()) return;
    try {
      await apiFetch('/api/admin/tasks/progress', {
        method: 'POST',
        body: JSON.stringify({
          userIdentifier: progUserId.trim(),
          taskId: progTaskId.trim(),
          progress: Math.max(0, Number(progValue || 0)),
          claimed: progClaimed,
        }),
      });
      flash(true, `Updated task progress for ${progUserId.trim()}!`);
      setProgUserId('');
      await loadCatalog();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to update task progress.');
    }
  };

  const handleCreateBg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bgName.trim()) return;
    try {
      await apiFetch('/api/admin/backgrounds', {
        method: 'POST',
        body: JSON.stringify({ name: bgName.trim(), gradient: bgGradient }),
      });
      setBgName('');
      flash(true, 'Room background saved!');
      await loadCatalog();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to save background.');
    }
  };

  const handleResolveReport = async (id: number, status: 'resolved' | 'dismissed', removePost = false) => {
    try {
      await apiFetch(`/api/admin/reports/${id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ status, removePost, resolutionNote: `${status} via /admin` }),
      });
      flash(true, `Report #${id} marked ${status}.`);
      await loadModeration();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to resolve report.');
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) return;
    try {
      await apiFetch('/api/admin/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title: annTitle.trim(),
          body: annBody.trim(),
          targetUid: annTargetUid.trim() || undefined,
          clientRequestId: `ogbaba-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        }),
      });
      setAnnTitle('');
      setAnnBody('');
      setAnnTargetUid('');
      flash(true, 'Announcement dispatched in real time to all users!');
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to publish announcement.');
    }
  };

  const handleSendOgBabaBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ogBabaSending || !canApprove) return;
    const cleanBody = ogBabaBroadcastBody.trim();
    const cleanTitle = ogBabaBroadcastTitle.trim();
    if (!cleanBody) {
      flash(false, 'Please enter a broadcast message.');
      return;
    }
    setOgBabaSending(true);
    try {
      const res = await apiFetch<{ ok: boolean; deduplicated?: boolean }>('/api/admin/og-baba/broadcasts', {
        method: 'POST',
        body: JSON.stringify({
          title: cleanTitle || 'Official Announcement',
          body: cleanBody,
          type: ogBabaBroadcastType,
          clientRequestId: `ogbaba-admin-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        }),
      });
      setOgBabaBroadcastTitle('');
      setOgBabaBroadcastBody('');
      await loadOgBabaBroadcasts();
      flash(
        true,
        res.deduplicated
          ? 'Duplicate broadcast prevented — identical message was already delivered moments ago.'
          : 'OG BABA broadcast delivered to all online & offline users!'
      );
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to send OG BABA broadcast.');
    } finally {
      setOgBabaSending(false);
    }
  };

  const handleUploadOgBabaAvatar = async (file: File) => {
    if (!isSuperAdmin) return;
    if (!file.type.startsWith('image/')) {
      flash(false, 'Please select a valid image file (PNG, JPG, WEBP, GIF).');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      flash(false, 'Image must be 3 MB or smaller.');
      return;
    }
    setOgBabaSaving(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });
      const res = await apiFetch<{ ogBaba?: { photoUrl?: string } }>('/api/admin/og-baba/avatar', {
        method: 'PUT',
        body: JSON.stringify({ dataUrl }),
      });
      if (res.ogBaba?.photoUrl) {
        setOgBabaPhotoUrl(res.ogBaba.photoUrl);
      }
      flash(true, 'OG BABA profile picture updated instantly for all users!');
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to update OG BABA profile picture.');
    } finally {
      setOgBabaSaving(false);
    }
  };

  const handleUploadVelocityOfficialAvatar = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      flash(false, 'Please select a valid image file (PNG, JPG, WEBP, GIF).');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      flash(false, 'Image must be 3 MB or smaller.');
      return;
    }
    setVelocityOfficialSavingAvatar(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });
      const res = await apiFetch<{ velocityOfficial?: { photoUrl?: string } }>(
        '/api/admin/velocity-official/avatar',
        {
          method: 'PUT',
          body: JSON.stringify({ dataUrl }),
        }
      );
      if (res.velocityOfficial?.photoUrl) {
        setVelocityOfficialPhotoUrl(res.velocityOfficial.photoUrl);
      }
      flash(true, 'VELOCITY OFFICIAL profile picture updated!');
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to update VELOCITY OFFICIAL profile picture.');
    } finally {
      setVelocityOfficialSavingAvatar(false);
    }
  };

  const handleUploadVelocityOfficialMomentMedia = async (file: File) => {
    const isVideo = file.type.startsWith('video/');
    const isImage = file.type.startsWith('image/');
    if (!isImage && !isVideo) {
      flash(false, 'Please select a valid photo or video file.');
      return;
    }
    setVelocityOfficialUploadingMedia(true);
    try {
      const url = isVideo
        ? await uploadVideoAsset(file, { authToken })
        : await uploadImageAsset(file, { authToken });
      setVelocityOfficialMediaType(isVideo ? 'video' : 'photo');
      setVelocityOfficialMediaUrl(url);
      flash(true, `${isVideo ? 'Video' : 'Photo'} uploaded and ready to publish as VELOCITY OFFICIAL.`);
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to upload Moment media.');
    } finally {
      setVelocityOfficialUploadingMedia(false);
    }
  };

  const handlePublishVelocityOfficialMoment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (velocityOfficialPublishing || velocityOfficialUploadingMedia) return;
    const cleanCaption = velocityOfficialCaption.trim();
    const cleanMedia = velocityOfficialMediaUrl.trim();
    if (!cleanCaption && !cleanMedia) {
      flash(false, 'Add a caption or upload a photo/video to publish a Moment.');
      return;
    }
    setVelocityOfficialPublishing(true);
    try {
      await apiFetch('/api/admin/velocity-official/moments', {
        method: 'POST',
        body: JSON.stringify({
          caption: cleanCaption,
          mediaType: cleanMedia ? velocityOfficialMediaType : 'text',
          mediaUrl: cleanMedia || null,
        }),
      });
      setVelocityOfficialCaption('');
      setVelocityOfficialMediaUrl('');
      await loadOgBabaBroadcasts();
      onRefreshApp();
      flash(true, 'Published to Moments under VELOCITY OFFICIAL!');
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to publish VELOCITY OFFICIAL Moment.');
    } finally {
      setVelocityOfficialPublishing(false);
    }
  };

  const handleDeleteVelocityOfficialMoment = async (postId: string) => {
    if (velocityOfficialDeletingId) return;
    setVelocityOfficialDeletingId(postId);
    try {
      await apiFetch(`/api/admin/velocity-official/moments/${encodeURIComponent(postId)}`, {
        method: 'DELETE',
      });
      setVelocityOfficialMoments((prev) => prev.filter((p) => p.id !== postId));
      onRefreshApp();
      flash(true, 'VELOCITY OFFICIAL Moment post removed.');
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to delete Moment post.');
    } finally {
      setVelocityOfficialDeletingId(null);
    }
  };

  const handleCreateProfileAnimation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!animName.trim() || !animVideoUrl.trim()) {
      flash(false, 'Animation name and video URL are required.');
      return;
    }
    setAnimSaving(true);
    try {
      await apiFetch('/api/admin/profile-animations', {
        method: 'POST',
        body: JSON.stringify({
          name: animName.trim(),
          videoUrl: animVideoUrl.trim(),
          thumbnailUrl: animThumbUrl.trim() || null,
          linkedGiftId: animLinkedGiftId.trim() || null,
          durationDays: animDurationDays.trim() ? Number(animDurationDays) : null,
          active: true,
        }),
      });
      setAnimName('');
      setAnimVideoUrl('');
      setAnimThumbUrl('');
      setAnimLinkedGiftId('');
      setAnimDurationDays('');
      flash(true, 'Profile animation saved!');
      await loadCatalog();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to save profile animation.');
    } finally {
      setAnimSaving(false);
    }
  };

  const handleDeleteProfileAnimation = async (id: string) => {
    try {
      await apiFetch(`/api/admin/profile-animations/${encodeURIComponent(id)}`, { method: 'DELETE' });
      flash(true, 'Profile animation deleted.');
      await loadCatalog();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to delete profile animation.');
    }
  };

  const handleUnlockAnimationForUser = async (animId: string) => {
    const targetUid = String(animUnlockUidById[animId] || '').trim();
    if (!targetUid) {
      flash(false, 'Enter target Public ID or UID first.');
      return;
    }
    const rawDays = String(animUnlockDaysById[animId] || '').trim();
    try {
      await apiFetch(`/api/admin/profile-animations/${encodeURIComponent(animId)}/unlock`, {
        method: 'POST',
        body: JSON.stringify({
          targetUid,
          durationDays: rawDays ? Number(rawDays) : undefined,
        }),
      });
      setAnimUnlockUidById((prev) => ({ ...prev, [animId]: '' }));
      setAnimUnlockDaysById((prev) => ({ ...prev, [animId]: '' }));
      flash(true, `Unlocked profile animation for ${targetUid}!`);
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to unlock profile animation.');
    }
  };

  const handleCreateEmote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emoteName.trim() || !emoteImageUrl.trim()) {
      flash(false, 'Name and image URL are required.');
      return;
    }
    setEmoteSaving(true);
    try {
      await apiFetch('/api/admin/emotes', {
        method: 'POST',
        body: JSON.stringify({
          kind: emoteKind,
          name: emoteName.trim(),
          imageUrl: emoteImageUrl.trim(),
          motion: emoteMotion,
          sortOrder: Number(emoteSortOrder || 100),
          active: true,
        }),
      });
      setEmoteName('');
      setEmoteImageUrl('');
      setEmoteMotion('bounce');
      setEmoteSortOrder('100');
      flash(true, `${emoteKind === 'sticker' ? 'Sticker' : 'Emote'} added to live catalog!`);
      await loadCatalog();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to save emote/sticker.');
    } finally {
      setEmoteSaving(false);
    }
  };

  const handleDeleteEmote = async (id: string) => {
    try {
      await apiFetch(`/api/admin/emotes/${encodeURIComponent(id)}`, { method: 'DELETE' });
      flash(true, 'Item removed from catalog.');
      await loadCatalog();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to remove emote/sticker.');
    }
  };

  const handleOpenUserInspect = async (uid: string) => {
    try {
      const [data, guardsData] = await Promise.all([
        apiFetch<{
          user: Record<string, unknown> | null;
          banReason?: string | null;
          adminNotes?: Array<{ id: string; note: string; authorName: string; createdAt: string }>;
          inventory?: Array<Record<string, unknown>>;
          effectivePermissions?: string[];
          walletTransactions?: Array<Record<string, unknown>>;
          paymentOrders?: Array<Record<string, unknown>>;
        }>(`/api/admin/users/${encodeURIComponent(uid)}/inspect`),
        apiFetch<{ guards?: GuardRankEntry[]; totalGuardCoins?: number }>(
          `/api/admin/users/${encodeURIComponent(uid)}/guards`
        ).catch(() => ({ guards: [], totalGuardCoins: 0 })),
      ]);
      setInspectModal({
        user: data.user,
        banReason: data.banReason ?? null,
        adminNotes: data.adminNotes ?? [],
        inventory: data.inventory ?? [],
        effectivePermissions: data.effectivePermissions ?? [],
        walletTransactions: data.walletTransactions ?? [],
        paymentOrders: data.paymentOrders ?? [],
        guards: guardsData.guards ?? [],
        totalGuardCoins: guardsData.totalGuardCoins ?? 0,
      });
      setNewAdminNote('');
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to inspect user.');
    }
  };

  const handleAddAdminNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = String(inspectModal?.user?.uid || '');
    if (!targetId || !newAdminNote.trim()) return;
    try {
      const res = await apiFetch<{
        adminNotes: Array<{ id: string; note: string; authorName: string; createdAt: string }>;
      }>(`/api/admin/users/${encodeURIComponent(targetId)}/notes`, {
        method: 'PUT',
        body: JSON.stringify({ note: newAdminNote.trim() }),
      });
      setInspectModal((prev) => (prev ? { ...prev, adminNotes: res.adminNotes } : null));
      setNewAdminNote('');
      flash(true, 'Admin note saved.');
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to save admin note.');
    }
  };

  const handleUpdateUpiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upiAccName.trim() || !upiIdInput.trim() || !upiProvider.trim()) {
      flash(false, 'Account holder name, UPI ID, and Payment provider are required.');
      return;
    }
    if (upiScreens.length === 0) {
      flash(false, 'Select at least one purchase screen (Coin Purchase or VIP Purchase).');
      return;
    }
    try {
      const res = await apiFetch<{
        upiConfig?: { qrDataUrl?: string; versionNumber?: number };
      }>('/api/admin/upi-config', {
        method: 'PUT',
        body: JSON.stringify({
          accountName: upiAccName.trim(),
          upiId: upiIdInput.trim(),
          provider: upiProvider.trim(),
          note: upiNote.trim(),
          active: upiActive,
          screens: upiScreens,
          customQrDataUrl: upiCustomQr,
          changeSummary: upiChangeSummary.trim() || undefined,
        }),
      });
      if (res.upiConfig?.qrDataUrl) setUpiLiveQrPreview(res.upiConfig.qrDataUrl);
      if (res.upiConfig?.versionNumber) setUpiCurrentVersionNum(res.upiConfig.versionNumber);
      setUpiChangeSummary('');
      flash(true, 'Payment QR settings published! New orders will automatically use this version.');
      await loadSecurity();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to update UPI configuration.');
    }
  };

  const handleUpiQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
      flash(false, 'Please upload a valid PNG, JPEG, WEBP, or GIF QR image.');
      return;
    }
    try {
      flash(true, 'Uploading QR image...');
      const uploadedUrl = await uploadImageAsset(file, {
        authToken,
        maxDim: 1080,
        quality: 0.9,
        maxCompressedBytes: 750_000,
      });
      setUpiCustomQr(uploadedUrl);
      setUpiLiveQrPreview(uploadedUrl);
      flash(true, 'QR image ready. Tap Publish Payment QR Settings to activate.');
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to upload QR image.');
    }
  };

  const handleSavePermissionSet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!permSetName.trim()) return;
    try {
      await apiFetch('/api/admin/permissions/sets', {
        method: 'POST',
        body: JSON.stringify({
          name: permSetName.trim(),
          description: permSetDesc.trim(),
          permissions: permSetSelected,
        }),
      });
      setPermSetName('');
      setPermSetDesc('');
      setPermSetSelected([]);
      flash(true, 'Permission set saved.');
      await loadPermissions();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to save permission set.');
    }
  };

  const handleAssignUserPermissions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!permTargetUid.trim()) return;
    try {
      await apiFetch(`/api/admin/permissions/users/${encodeURIComponent(permTargetUid.trim())}`, {
        method: 'POST',
        body: JSON.stringify({
          customPermissions: permTargetCustom,
          permissionSetId: permTargetSetId || null,
          expiresAt: permTargetExpires ? new Date(permTargetExpires).toISOString() : null,
          reason: permTargetReason.trim() || undefined,
        }),
      });
      flash(true, `Permissions updated for ${permTargetUid.trim()}.`);
      setPermTargetReason('');
      await loadPermissions();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to assign user permissions.');
    }
  };

  const handleSaveAppConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appConfig) return;
    try {
      const res = await apiFetch<{ config: AppConfig }>('/api/admin/app-config', {
        method: 'PUT',
        body: JSON.stringify(appConfig),
      });
      setAppConfig(res.config);
      flash(true, 'Global app configuration updated & broadcasted!');
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to save app config.');
    }
  };

  const handleAdminCloseRoom = async (roomId: string, title: string) => {
    try {
      await apiFetch(`/api/admin/rooms/${encodeURIComponent(roomId)}`, {
        method: 'DELETE',
        body: JSON.stringify({ reason: `Room "${title}" closed by Admin moderation.` }),
      });
      flash(true, `Voice room "${title}" closed.`);
      await loadConfigAndRooms();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to close voice room.');
    }
  };

  const handleSetRoomLevel = async (roomId: string, title: string, rawLevel: string) => {
    const parsed = Math.max(1, Math.min(30, Math.floor(Number(rawLevel || 1))));
    try {
      await apiFetch(`/api/admin/rooms/${encodeURIComponent(roomId)}/level`, {
        method: 'PATCH',
        body: JSON.stringify({ roomLevel: parsed }),
      });
      flash(true, `Updated "${title}" room level to Lv.${parsed}.`);
      await loadConfigAndRooms();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to update room level.');
    }
  };

  const handleAdminReopenRoom = async (roomId: string, title: string) => {
    try {
      await apiFetch(`/api/admin/rooms/${encodeURIComponent(roomId)}/reopen`, { method: 'POST' });
      flash(true, `Voice room "${title}" reopened.`);
      await loadConfigAndRooms();
      onRefreshApp();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to reopen voice room.');
    }
  };

  const handleRoomSeatModeration = async (
    roomId: string,
    title: string,
    action: 'vacate_seat' | 'mute' | 'kick_room'
  ) => {
    const targetUid = String(roomModTargetById[roomId] || '').trim();
    if (!targetUid) {
      flash(false, 'Enter target user ID / UID to moderate inside this room.');
      return;
    }
    try {
      await apiFetch(`/api/admin/rooms/${encodeURIComponent(roomId)}/kick-seat`, {
        method: 'POST',
        body: JSON.stringify({ targetUid, action }),
      });
      setRoomModTargetById((prev) => ({ ...prev, [roomId]: '' }));
      const label =
        action === 'kick_room'
          ? 'kicked from room'
          : action === 'mute'
            ? 'mic-muted'
            : 'removed from seat';
      flash(true, `User ${targetUid} ${label} in "${title}".`);
      await loadConfigAndRooms();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Room moderation failed.');
    }
  };

  const handleAssignRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleTargetUid.trim()) return;
    try {
      const data = (await apiFetch('/api/admin/roles/assign', {
        method: 'POST',
        body: JSON.stringify({ userUid: roleTargetUid.trim(), role: roleAssignValue }),
      })) as {
        targetUid?: string;
        publicId?: string;
        role?: string;
      };
      if (data?.targetUid) {
        void syncAdminRoleAndFrameInFirestore({
          targetUid: data.targetUid,
          targetPublicId: data.publicId || roleTargetUid.trim(),
          role: data.role || roleAssignValue,
        });
      }
      flash(true, `Assigned role "${roleAssignValue}" to ${roleTargetUid.trim()}.`);
      setRoleTargetUid('');
      await loadSecurity();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Role assignment failed.');
    }
  };

  return (
    <div className="min-h-[100dvh] w-full overflow-x-clip bg-[#F6F4FF] text-slate-900 dark:bg-[#070B14] dark:text-slate-100">
      {/* Top Admin Header */}
      <header className="sticky top-0 z-30 border-b border-violet-200/80 bg-white/95 backdrop-blur-md dark:border-amber-400/25 dark:bg-[#0A101E]/95">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onExitAdmin}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/5 px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Return to App</span>
            </button>
            <div>
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-amber-400" />
                <h1 className="font-display text-base font-black tracking-wide text-slate-900 dark:text-white uppercase sm:text-lg">
                  OG VELOCITY Admin Portal
                </h1>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Role: <strong className="text-amber-700 dark:text-amber-300 uppercase">{currentUserRole}</strong>
                {currentUserEmail ? ` · ${currentUserEmail}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={refreshActiveTab}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/25"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Nav Tabs (Role-Scoped: Super Admin, App Admin, Game Admin, Content & Gift Admin) */}
        <div className="mx-auto flex max-w-7xl gap-1.5 overflow-x-auto px-4 pb-3 sm:px-6">
          {(
            [
              { id: 'overview', label: 'Overview', icon: <Trophy className="h-3.5 w-3.5" />, gameAllowed: true },
              { id: 'payments', label: 'Payments & VIP Queue', icon: <QrCode className="h-3.5 w-3.5" />, gameAllowed: false },
              { id: 'users', label: 'Users & Coins', icon: <Users className="h-3.5 w-3.5" />, gameAllowed: false },
              { id: 'vip', label: 'VIP Control', icon: <Crown className="h-3.5 w-3.5" />, gameAllowed: false },
              { id: 'master_upgrade', label: 'Master Upgrade', icon: <Crown className="h-3.5 w-3.5" />, gameAllowed: false, superOnly: true },
              { id: 'titles', label: 'Title Management', icon: <Sparkles className="h-3.5 w-3.5" />, gameAllowed: false, superOnly: true },
              { id: 'gift_server', label: 'Gift Server', icon: <Gift className="h-3.5 w-3.5" />, gameAllowed: false, superOnly: true },
              { id: 'og_packet', label: 'OG Packet', icon: <Radio className="h-3.5 w-3.5" />, gameAllowed: false, superOnly: true },
              { id: 'family_management', label: 'Family System', icon: <Shield className="h-3.5 w-3.5" />, gameAllowed: false, superOnly: true },
              {
                id: 'catalog',
                label: isGameAdmin
                  ? 'Game Events & Tasks'
                  : isContentGiftAdmin
                    ? 'Gifts, Animations & Posters'
                    : 'Gifts, Events & Catalog',
                icon: <Layers className="h-3.5 w-3.5" />,
                gameAllowed: true,
                contentAllowed: true,
              },
              {
                id: 'relationship_chests',
                label: 'Relationship Chests',
                icon: <Sparkles className="h-3.5 w-3.5" />,
                gameAllowed: false,
                adminOnly: true,
              },
              {
                id: 'room_chests',
                label: 'Room Chests',
                icon: <Gift className="h-3.5 w-3.5" />,
                gameAllowed: false,
                adminOnly: true,
              },
              {
                id: 'cp_management',
                label: 'CP Management',
                icon: <Sparkles className="h-3.5 w-3.5" />,
                gameAllowed: false,
                adminOnly: true,
              },
              {
                id: 'banners',
                label: 'App Banners',
                icon: <ImageIcon className="h-3.5 w-3.5" />,
                gameAllowed: false,
                contentAllowed: true,
                adminOnly: true,
              },
              { id: 'grand_offers', label: 'Grand Offers', icon: <Gift className="h-3.5 w-3.5" />, gameAllowed: false, superOnly: true },
              { id: 'official_rooms', label: 'Official Rooms', icon: <Crown className="h-3.5 w-3.5" />, gameAllowed: false, superOnly: true },
              { id: 'theme', label: 'App Theme', icon: <Palette className="h-3.5 w-3.5" />, gameAllowed: false, superOnly: true },
              { id: 'og_baba', label: 'OG BABA & Official IDs', icon: <Radio className="h-3.5 w-3.5" />, gameAllowed: false, contentAllowed: true, adminOnly: true },
              { id: 'daily_login', label: 'Daily Login Rewards', icon: <Gift className="h-3.5 w-3.5" />, gameAllowed: false, superOnly: true },
              { id: 'reports', label: 'Reports', icon: <Shield className="h-3.5 w-3.5" />, gameAllowed: false },
              { id: 'music', label: 'Music Management', icon: <Music2 className="h-3.5 w-3.5" />, gameAllowed: false, contentAllowed: true, adminOnly: true },
              { id: 'rules', label: 'Terms & Game Rules', icon: <BookOpen className="h-3.5 w-3.5" />, gameAllowed: false, adminOnly: true },
              { id: 'moderation', label: 'Moderation & Notices', icon: <Bell className="h-3.5 w-3.5" />, gameAllowed: false },
              { id: 'bans', label: 'User Bans', icon: <XCircle className="h-3.5 w-3.5" />, gameAllowed: false },
              { id: 'permissions', label: 'Permissions', icon: <Shield className="h-3.5 w-3.5" />, gameAllowed: false, superOnly: true },
              { id: 'config', label: 'App Config & Rooms', icon: <Layers className="h-3.5 w-3.5" />, gameAllowed: false },
              { id: 'server', label: 'Server Monitoring', icon: <Activity className="h-3.5 w-3.5" />, gameAllowed: false },
              { id: 'security', label: 'Payment QR & Audit Trail', icon: <Lock className="h-3.5 w-3.5" />, gameAllowed: false },
            ] as ReadonlyArray<{
              id: AdminTab;
              label: string;
              icon: React.ReactNode;
              gameAllowed: boolean;
              contentAllowed?: boolean;
              superOnly?: boolean;
              adminOnly?: boolean;
            }>
          )
            .filter((item) => {
              if (isContentGiftAdmin) return Boolean(item.contentAllowed);
              if (isGameAdmin) return item.gameAllowed;
              if (item.superOnly && !isSuperAdmin) return false;
              if (item.adminOnly && !canApprove) return false;
              return true;
            })
            .map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  tab === item.id
                    ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-md dark:from-amber-500 dark:to-orange-500 dark:text-slate-950'
                    : 'border border-violet-200/80 bg-white text-slate-700 hover:bg-violet-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {notice && (
          <div
            className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-xs font-bold ${
              notice.ok
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                : 'border-rose-400/40 bg-rose-500/15 text-rose-800 dark:text-rose-200'
            }`}
          >
            <span>{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* SUPER ADMIN MASTER PANELS */}
        {tab === 'master_upgrade' && isSuperAdmin && (
          <AdminMasterUpgradePanel authToken={authToken} onCatalogChanged={onRefreshApp} />
        )}
        {tab === 'titles' && isSuperAdmin && (
          <AdminTitleManagementPanel authToken={authToken} flash={flash} />
        )}
        {tab === 'daily_login' && isSuperAdmin && (
          <AdminDailyLoginTab
            authToken={authToken}
            onNotify={(msg) => flash(true, msg)}
          />
        )}
        {tab === 'reports' && (
          <AdminReportsTab
            authToken={authToken}
            onNotify={(msg) => flash(true, msg)}
          />
        )}
        {tab === 'gift_server' && isSuperAdmin && (
          <AdminGiftServerPanel authToken={authToken} flash={flash} />
        )}
        {tab === 'og_packet' && isSuperAdmin && (
          <AdminOgPacketPanel authToken={authToken} flash={flash} />
        )}
        {tab === 'family_management' && isSuperAdmin && (
          <AdminFamilyPanel />
        )}

        {/* RELATIONSHIP CHEST MANAGEMENT & ROOM CHEST MANAGEMENT */}
        {tab === 'relationship_chests' && canApprove && (
          <AdminRelationshipChestManager authToken={authToken} />
        )}
        {tab === 'cp_management' && canApprove && (
          <AdminCpManagementPanel
            authToken={authToken}
            onChanged={onShopItemsChanged || onRefreshApp}
          />
        )}
        {tab === 'room_chests' && canApprove && (
          <AdminRoomChestManager authToken={authToken} />
        )}

        {/* TAB 1: OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {[
                { label: 'Total Users', value: stats?.totalUsers ?? '—', accent: 'text-slate-900 dark:text-white' },
                { label: 'Active VIPs', value: stats?.activeVipUsers ?? '—', accent: 'text-amber-700 dark:text-amber-300' },
                {
                  label: 'Pending Payment Reviews',
                  value: stats?.pendingPaymentReviews ?? '—',
                  accent: 'text-rose-700 dark:text-rose-300',
                },
                {
                  label: 'Approved Revenue (INR)',
                  value: stats ? `₹${stats.approvedRevenueInr.toLocaleString()}` : '—',
                  accent: 'text-emerald-700 dark:text-emerald-300',
                },
                {
                  label: 'Coins in Circulation',
                  value: stats ? stats.totalCoinsInCirculation.toLocaleString() : '—',
                  accent: 'text-amber-700 dark:text-amber-300',
                },
                { label: 'Gift Transactions', value: stats?.totalGiftTransactions ?? '—', accent: 'text-pink-300' },
                { label: 'Open Reports', value: stats?.openReports ?? '—', accent: 'text-orange-300' },
                { label: 'Live Voice Rooms / Events', value: stats ? `${stats.totalVoiceRooms} / ${stats.liveEvents}` : '—', accent: 'text-cyan-700 dark:text-cyan-300' },
              ].map((card) => (
                <div
                  key={card.label}
                  className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4"
                >
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">{card.label}</div>
                  <div className={`font-mono-tabular mt-2 text-2xl font-black ${card.accent}`}>
                    {card.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setTab('payments')}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-black text-slate-950"
              >
                <QrCode className="h-4 w-4" />
                <span>Review Payment Queue ({stats?.pendingPaymentReviews ?? 0})</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('users')}
                className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-4 py-2.5 text-xs font-bold text-cyan-800 dark:text-cyan-200"
              >
                <ZayroCoinArt size={16} />
                <span>Manage Users, Coins &amp; Charm</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: PAYMENTS & VIP APPROVAL QUEUE */}
        {tab === 'payments' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Permanent UPI Payment Verification Queue
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'pending_review', label: 'Pending Review' },
                  { id: 'pending_proof', label: 'Awaiting UTR' },
                  { id: 'approved', label: 'Approved' },
                  { id: 'rejected', label: 'Rejected' },
                  { id: '', label: 'All' },
                ].map((f) => (
                  <button
                    key={f.id || 'all'}
                    type="button"
                    onClick={() => setPaymentFilter(f.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                      paymentFilter === f.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {payments.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No payment orders matching &ldquo;{paymentFilter || 'all'}&rdquo;.
              </div>
            ) : (
              <div className="space-y-3">
                {payments.map((ord) => (
                  <div
                    key={ord.orderId}
                    className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-black text-amber-700 dark:text-amber-300">{ord.orderId}</span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                              ord.status === 'approved'
                                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                : ord.status === 'rejected'
                                  ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                  : ord.status === 'pending_review'
                                    ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                                    : 'bg-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {ord.status}
                          </span>
                          <span className="rounded bg-slate-100 dark:bg-white/10 px-2 py-0.5 font-mono text-[10px] text-cyan-700 dark:text-cyan-300">
                            {ord.orderType === 'vip'
                              ? `VIP Lv.${ord.grantedVipLevel} (${ord.vipDurationDays}d)`
                              : `${ord.coinsAmount.toLocaleString()} Coins`}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          {ord.packageName} ·{' '}
                          <span className="text-emerald-700 dark:text-emerald-300">₹{ord.amountInr} INR</span>
                        </div>
                        <div className="text-slate-700 dark:text-slate-300">
                          User: <strong>{ord.userName || ord.userUid}</strong> ({ord.userPublicId || ord.userUid})
                          {ord.userEmail ? ` · ${ord.userEmail}` : ''}
                          {ord.userPhone ? ` · ${ord.userPhone}` : ''}
                        </div>
                        <div className="font-mono text-slate-500 dark:text-slate-400">
                          UPI: <span className="text-slate-800 dark:text-slate-200">{ord.upiIdUsed}</span>
                          {ord.providerUsed ? ` (${ord.providerUsed})` : ''}
                          {ord.qrVersionId ? ` · QR #${ord.qrVersionId}` : ''} · UTR:{' '}
                          <strong className="text-amber-800 dark:text-amber-200">{ord.utrNumber || 'Not submitted'}</strong>
                        </div>
                        {(ord.accountHolderName || ord.paymentDateTime) && (
                          <div className="text-cyan-800 dark:text-cyan-200">
                            {ord.accountHolderName ? `Payer Name: ${ord.accountHolderName}` : ''}
                            {ord.accountHolderName && ord.paymentDateTime ? ' · ' : ''}
                            {ord.paymentDateTime ? `Payment Time: ${ord.paymentDateTime}` : ''}
                          </div>
                        )}
                        {ord.payerNote && (
                          <div className="text-slate-500 dark:text-slate-400">Payer Note: {ord.payerNote}</div>
                        )}
                        {ord.reviewNote && (
                          <div className="text-cyan-700 dark:text-cyan-300">Review Note: {ord.reviewNote}</div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        {ord.screenshotDataUrl && (
                          <button
                            type="button"
                            onClick={() => setPreviewScreenshot(ord.screenshotDataUrl)}
                            className="group relative overflow-hidden rounded-xl border border-slate-200 dark:border-white/20 bg-slate-50 dark:bg-black/40 p-1"
                            title="Inspect Payment Screenshot"
                          >
                            <img
                              src={ord.screenshotDataUrl}
                              alt="UTR Screenshot"
                              className="h-16 w-16 rounded-lg object-cover"
                            />
                            <span className="mt-1 block text-[10px] font-bold text-cyan-700 dark:text-cyan-300">
                              View Proof
                            </span>
                          </button>
                        )}

                        {canApprove && ord.status === 'pending_review' && (
                          <div className="flex flex-col gap-2">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleApproveOrder(ord.orderId)}
                                className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Approve &amp; Activate</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRejectOrder(ord.orderId)}
                                className="inline-flex items-center gap-1 rounded-xl bg-rose-500/20 px-3.5 py-2 text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-500/35"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>Reject</span>
                              </button>
                            </div>
                            <input
                              type="text"
                              value={rejectReasonMap[ord.orderId] || ''}
                              onChange={(e) =>
                                setRejectReasonMap((m) => ({ ...m, [ord.orderId]: e.target.value }))
                              }
                              placeholder="Optional rejection reason..."
                              className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-2.5 py-1 text-[11px] text-slate-900 dark:text-white placeholder-slate-500"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: USERS & COINS */}
        {tab === 'users' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  loadUsers();
                }}
                className="flex flex-1 items-center gap-2"
              >
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search by User ID (e.g. 100001), name, email, or phone..."
                    className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white shadow-sm dark:bg-[#0D1526] py-2 pr-3 pl-9 text-xs text-slate-900 dark:text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-black text-slate-950"
                >
                  Search
                </button>
              </form>

              {canApprove && (
                <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-400/25 bg-white shadow-sm dark:bg-[#0D1526] p-2.5">
                  <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                    Selected ({selectedUids.length})
                  </span>
                  <input
                    type="number"
                    min={1}
                    value={coinDeltaInput}
                    onChange={(e) => setCoinDeltaInput(e.target.value)}
                    className="w-28 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-2 py-1 font-mono text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={coinReasonInput}
                    onChange={(e) => setCoinReasonInput(e.target.value)}
                    placeholder="Reason"
                    className="w-36 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-2 py-1 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => handleAdjustCoins(1)}
                    className="rounded-lg bg-emerald-500 px-3 py-1 text-xs font-black text-slate-950"
                  >
                    + Add Coins
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAdjustCoins(-1)}
                    className="rounded-lg bg-rose-500/25 px-3 py-1 text-xs font-bold text-rose-800 dark:text-rose-200"
                  >
                    - Deduct
                  </button>
                </div>
              )}
            </div>

            {/* ADMIN CHARM MANAGEMENT (+ Add Charm / ➖ Deduct Charm) */}
            {canApprove && (
              <div className="space-y-3 rounded-2xl border border-pink-400/30 bg-white shadow-sm dark:bg-[#0D1526] p-4 shadow-lg">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-pink-200">
                      <Crown className="h-4 w-4 text-pink-400" />
                      <span>Charm Management (+ Add Charm / ➖ Deduct Charm)</span>
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Search any user by User ID to view current charm and safely add or deduct exact charm points.
                      Atomic balance protection prevents negative balances and never modifies Coins, VIP, or EXP.
                    </p>
                  </div>
                  <div className="inline-flex rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setCharmOp('add');
                        setCharmConfirmPending(null);
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors ${
                        charmOp === 'add'
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Charm</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCharmOp('deduct');
                        setCharmConfirmPending(null);
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors ${
                        charmOp === 'deduct'
                          ? 'bg-rose-500 text-slate-900 dark:text-white'
                          : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Minus className="h-3.5 w-3.5" />
                      <span>Deduct Charm</span>
                    </button>
                  </div>
                </div>

                {/* User ID Lookup Bar */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleLookupCharmUser();
                  }}
                  className="flex flex-wrap items-center gap-2"
                >
                  <div className="relative min-w-[220px] flex-1 max-w-sm">
                    <Search className="absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
                    <input
                      type="text"
                      value={charmSearchId}
                      onChange={(e) => setCharmSearchId(e.target.value)}
                      placeholder="Enter User ID (e.g. 100001)..."
                      className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 py-2 pr-3 pl-8 font-mono text-xs text-slate-900 dark:text-white placeholder-slate-500 focus:border-pink-400 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={charmLookupLoading}
                    className="rounded-xl bg-pink-500 px-4 py-2 text-xs font-black text-white hover:bg-pink-400 disabled:opacity-50"
                  >
                    {charmLookupLoading ? 'Searching...' : 'Find User'}
                  </button>
                </form>

                {charmTarget && (() => {
                  const parsedAmt = Math.floor(Number(charmAmountInput || 0));
                  const validPositive = Number.isSafeInteger(parsedAmt) && parsedAmt > 0;
                  const exceedsBalance = charmOp === 'deduct' && validPositive && parsedAmt > charmTarget.charmPoints;
                  const previewRemaining = !validPositive
                    ? charmTarget.charmPoints
                    : charmOp === 'deduct'
                      ? Math.max(0, charmTarget.charmPoints - parsedAmt)
                      : charmTarget.charmPoints + parsedAmt;

                  return (
                    <div className="space-y-3 rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/35 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-white/10 pb-3">
                        <div className="flex items-center gap-3">
                          <div className="flex aspect-square h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-pink-400/50 bg-pink-500/20 text-sm font-black text-pink-200">
                            {charmTarget.photoUrl ? (
                              <img
                                src={charmTarget.photoUrl}
                                alt={charmTarget.name}
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                                className="h-full w-full object-cover object-center"
                              />
                            ) : (
                              charmTarget.name.slice(0, 2).toUpperCase()
                            )}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-extrabold text-slate-900 dark:text-white">{charmTarget.name}</span>
                              <span className="rounded bg-slate-100 dark:bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-700 dark:text-cyan-300">
                                ID {charmTarget.publicId}
                              </span>
                              <span className="rounded bg-pink-500/20 px-1.5 py-0.5 text-[10px] font-bold text-pink-200 uppercase">
                                Charm Lv.{charmTarget.charmLevel}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              Role: <span className="text-amber-700 dark:text-amber-300 uppercase">{charmTarget.role}</span> · Status:{' '}
                              <span className="text-emerald-700 dark:text-emerald-300 uppercase">{charmTarget.accountStatus}</span>
                            </div>
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">Current Charm</div>
                          <div className="font-mono text-xl font-black text-pink-300">
                            {charmTarget.charmPoints.toLocaleString()}
                          </div>
                        </div>
                      </div>

                      {/* Inputs for Amount + Reason */}
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        <div>
                          <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                            {charmOp === 'deduct' ? 'Deduct Charm Amount' : 'Add Charm Amount'}
                          </label>
                          <input
                            type="number"
                            min={1}
                            step={1}
                            value={charmAmountInput}
                            onChange={(e) => {
                              setCharmAmountInput(e.target.value);
                              setCharmConfirmPending(null);
                            }}
                            placeholder="Exact amount (e.g. 500)"
                            className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/50 px-3 py-2 font-mono text-xs text-slate-900 dark:text-white placeholder-slate-500 focus:border-pink-400 focus:outline-none"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                            Reason (Required for Audit Log)
                          </label>
                          <input
                            type="text"
                            value={charmReasonInput}
                            onChange={(e) => {
                              setCharmReasonInput(e.target.value);
                              setCharmConfirmPending(null);
                            }}
                            maxLength={250}
                            placeholder={
                              charmOp === 'deduct'
                                ? 'e.g. Reversing duplicate test charm grant'
                                : 'e.g. Event winner charm reward'
                            }
                            className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/50 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-500 focus:border-pink-400 focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Live Remaining Balance Preview */}
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white/[0.04] px-3 py-2 text-xs">
                        <div className="flex flex-wrap items-center gap-4 font-mono">
                          <span className="text-slate-700 dark:text-slate-300">
                            Current: <strong className="text-slate-900 dark:text-white">{charmTarget.charmPoints.toLocaleString()}</strong>
                          </span>
                          <span className={charmOp === 'deduct' ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-700 dark:text-emerald-300'}>
                            {charmOp === 'deduct' ? 'Deduct:' : 'Add:'}{' '}
                            <strong>
                              {charmOp === 'deduct' ? '-' : '+'}
                              {validPositive ? parsedAmt.toLocaleString() : '0'}
                            </strong>
                          </span>
                          <span className="text-pink-200">
                            Remaining: <strong>{previewRemaining.toLocaleString()}</strong>
                          </span>
                        </div>

                        {exceedsBalance ? (
                          <span className="text-[11px] font-bold text-rose-400">
                            Exceeds current charm balance (cannot go below 0)
                          </span>
                        ) : (
                          !charmConfirmPending && (
                            <button
                              type="button"
                              disabled={!validPositive || charmReasonInput.trim().length < 3 || exceedsBalance}
                              onClick={handlePrepareCharmConfirmation}
                              className={`rounded-xl px-4 py-1.5 text-xs font-black transition-colors disabled:opacity-45 ${
                                charmOp === 'deduct'
                                  ? 'bg-rose-500 text-slate-900 dark:text-white hover:bg-rose-400'
                                  : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                              }`}
                            >
                              {charmOp === 'deduct' ? '➖ Review Deduction' : '+ Review Addition'}
                            </button>
                          )
                        )}
                      </div>

                      {/* Explicit Confirm / Cancel Bar */}
                      {charmConfirmPending && (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/50 bg-amber-500/15 p-3">
                          <div className="text-xs text-amber-100">
                            <div className="font-extrabold">
                              Confirm {charmConfirmPending.operation === 'deduct' ? 'Charm Deduction' : 'Charm Addition'} for{' '}
                              {charmTarget.name} (ID {charmTarget.publicId})
                            </div>
                            <div className="mt-0.5 text-[11px] text-amber-800 dark:text-amber-200/90">
                              {charmConfirmPending.previousCharm.toLocaleString()} →{' '}
                              <strong>{charmConfirmPending.remainingCharm.toLocaleString()}</strong> Charm · Reason:{' '}
                              &ldquo;{charmConfirmPending.reason}&rdquo;
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={charmSubmitting}
                              onClick={() => setCharmConfirmPending(null)}
                              className="rounded-xl border border-slate-200 dark:border-white/20 bg-slate-100 dark:bg-white/10 px-3.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-white/20 disabled:opacity-50"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={charmSubmitting}
                              onClick={handleConfirmCharmAdjust}
                              className={`rounded-xl px-4 py-1.5 text-xs font-black disabled:opacity-50 ${
                                charmConfirmPending.operation === 'deduct'
                                  ? 'bg-rose-500 text-slate-900 dark:text-white hover:bg-rose-400'
                                  : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                              }`}
                            >
                              {charmSubmitting
                                ? 'Processing...'
                                : charmConfirmPending.operation === 'deduct'
                                  ? 'Confirm Deduct Charm'
                                  : 'Confirm Add Charm'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}

            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/5 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                  <tr>
                    <th className="p-3">
                      <input
                        type="checkbox"
                        checked={usersList.length > 0 && selectedUids.length === usersList.length}
                        onChange={(e) =>
                          setSelectedUids(e.target.checked ? usersList.map((u) => u.uid) : [])
                        }
                      />
                    </th>
                    <th className="p-3">User</th>
                    <th className="p-3">Contact / Role</th>
                    <th className="p-3">Coins</th>
                    <th className="p-3">VIP Status</th>
                    <th className="p-3">Account</th>
                    <th className="p-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {usersList.map((u) => {
                    const checked = selectedUids.includes(u.uid);
                    return (
                      <tr key={u.uid} className="hover:bg-slate-200 dark:hover:bg-white/5">
                        <td className="p-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedUids((prev) =>
                                e.target.checked ? [...prev, u.uid] : prev.filter((id) => id !== u.uid)
                              )
                            }
                          />
                        </td>
                        <td className="p-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-slate-900 dark:text-white">{u.name || 'OG Player'}</span>
                            <UserTitlesStrip
                              titles={u.customTitles}
                              fallbackTitle={u.customTitle}
                              size={16}
                            />
                          </div>
                          <div className="font-mono text-[11px] text-cyan-700 dark:text-cyan-300">{u.publicId}</div>
                          {((u.customTitles && u.customTitles.length > 0) || u.customTitle) && (
                            <div className="text-[10px] text-amber-700 dark:text-amber-300/90">
                              Titles ({(u.customTitles && u.customTitles.length) || 1}):{' '}
                              {(u.customTitles && u.customTitles.length > 0
                                ? u.customTitles
                                : u.customTitle
                                  ? [u.customTitle]
                                  : []
                              )
                                .map((t) => t.label)
                                .join(', ')}
                            </div>
                          )}
                        </td>
                        <td className="p-3">
                          <div className="text-slate-700 dark:text-slate-300">{u.email || u.phone || u.primaryProvider}</div>
                          <div className="text-[10px] font-bold text-amber-700 dark:text-amber-300 uppercase">{u.role}</div>
                        </td>
                        <td className="p-3 font-mono font-bold text-amber-700 dark:text-amber-300">
                          <div>{Number(u.coins ?? 0).toLocaleString()}</div>
                          {u.walletFrozen && (
                            <span className="mt-0.5 inline-block rounded bg-rose-500/25 px-1.5 py-0.5 text-[9px] font-extrabold text-rose-800 dark:text-rose-200">
                              FROZEN
                            </span>
                          )}
                        </td>
                        <td className="p-3">
                          {u.vipStatus === 'active' ? (
                            <div>
                              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-700 dark:text-amber-300">
                                VIP {u.vipLevel} · Active
                              </span>
                              {u.vipExpiresAt && (
                                <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                                  Exp: {new Date(u.vipExpiresAt).toLocaleDateString()}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div>
                              <span className="text-slate-500 dark:text-slate-400">Not Active</span>
                              {u.vipGrowth ? (
                                <div className="mt-0.5 text-[10px] text-slate-500">
                                  {Number(u.vipGrowth).toLocaleString()} pts saved
                                </div>
                              ) : null}
                            </div>
                          )}
                        </td>
                        <td className="p-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              u.accountStatus === 'active'
                                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                : u.accountStatus === 'suspended'
                                  ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                  : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {u.accountStatus}
                          </span>
                        </td>
                        <td className="p-3">
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenUserInspect(u.uid)}
                              className="rounded-lg bg-cyan-500/20 px-2 py-1 text-[10px] font-bold text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/35"
                            >
                              Inspect
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenUserHistory(u.uid)}
                              className="rounded-lg bg-slate-100 dark:bg-white/10 px-2 py-1 text-[10px] font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/20"
                            >
                              <Eye className="inline h-3 w-3 mr-1" />History
                            </button>
                            {canApprove && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCharmOp('deduct');
                                    handleLookupCharmUser(u.publicId);
                                  }}
                                  className="rounded-lg bg-pink-500/20 px-2 py-1 text-[10px] font-bold text-pink-200 hover:bg-pink-500/35"
                                >
                                  Charm
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleWalletFreeze(u.uid, !u.walletFrozen, u.name || u.publicId)
                                  }
                                  className={`rounded-lg px-2 py-1 text-[10px] font-bold ${
                                    u.walletFrozen
                                      ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200'
                                      : 'bg-rose-500/15 text-rose-800 dark:text-rose-200'
                                  }`}
                                >
                                  {u.walletFrozen ? 'Unfreeze Wallet' : 'Freeze Wallet'}
                                </button>
                              </>
                            )}
                            {canModerate && u.accountStatus === 'active' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleSetUserStatus(u.uid, 'suspended')}
                                  className="rounded-lg bg-amber-500/20 px-2 py-1 text-[10px] font-bold text-amber-800 dark:text-amber-200"
                                >
                                  Suspend
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSetUserStatus(u.uid, 'banned')}
                                  className="rounded-lg bg-rose-500/20 px-2 py-1 text-[10px] font-bold text-rose-800 dark:text-rose-200"
                                >
                                  Ban
                                </button>
                              </>
                            )}
                            {canModerate && u.accountStatus !== 'active' && (
                              <button
                                type="button"
                                onClick={() => handleSetUserStatus(u.uid, 'active')}
                                className="rounded-lg bg-emerald-500/20 px-2 py-1 text-[10px] font-bold text-emerald-800 dark:text-emerald-200"
                              >
                                Restore
                              </button>
                            )}
                            {isSuperAdmin && (
                              <button
                                type="button"
                                onClick={() => {
                                  setTitleModalUser(u);
                                  const existingIds =
                                    u.customTitles && u.customTitles.length > 0
                                      ? u.customTitles.map((t) => String(t.titleId || t.id))
                                      : u.customTitle
                                        ? [String(u.customTitle.titleId || u.customTitle.id)]
                                        : ['weekly_star'];
                                  setTitleSelectedIds(existingIds);
                                  setTitleDuration('permanent');
                                  setTitleCustomExpiresAt('');
                                  void apiFetch<{ ok: boolean; titles: CustomTitleDefinition[] }>(
                                    '/api/admin/titles'
                                  )
                                    .then((res) => setTitleCatalogOptions(res.titles || []))
                                    .catch(() => {});
                                }}
                                className="rounded-lg bg-amber-500/20 px-2 py-1 text-[10px] font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-500/35"
                              >
                                {(u.customTitles && u.customTitles.length > 0) || u.customTitle
                                  ? 'Edit Titles'
                                  : 'Assign Titles'}
                              </button>
                            )}
                            {isSuperAdmin && (
                              <button
                                type="button"
                                onClick={() => {
                                  setVipOverrideTarget(u);
                                  setVipOverrideStatus(u.vipStatus === 'active' ? 'active' : 'active');
                                }}
                                className="rounded-lg bg-purple-500/25 px-2 py-1 text-[10px] font-bold text-purple-800 dark:text-purple-200"
                              >
                                <Crown className="inline h-3 w-3 mr-1" />VIP Status
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3B: VIP CONTROL (VIP 1-20 Benefits Editor, Admin Duration Grants, Decay Config & History) */}
        {tab === 'vip' && (
          <div className="space-y-6">
            {/* Advanced VIP 1-20 Level Benefit Manager */}
            <div className="rounded-2xl border border-cyan-400/30 bg-white shadow-sm dark:bg-[#0D1526] p-5 text-xs shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-white/10 pb-3">
                <div>
                  <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                    VIP 1 – 20 Benefits, Visuals &amp; Bonus Coins Manager
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Customize frames, exclusive gifts, chat bubbles, badges, titles, shining effects, bonus coins, and privileges for every VIP level. Changes sync in real time.
                  </p>
                </div>
                <span className="rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-bold text-cyan-800 dark:text-cyan-200">
                  VIP {selectedVipLevelNum} / 20
                </span>
              </div>

              {/* Level 1-20 Selector Pills */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {Array.from({ length: 20 }, (_, i) => i + 1).map((lvl) => {
                  const row = vipLevelsList.find((c) => c.level === lvl);
                  const active = selectedVipLevelNum === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => {
                        if (row) {
                          applyVipConfigToEditor(row);
                        } else {
                          setSelectedVipLevelNum(lvl);
                          setVipEditTitle(`VIP ${lvl}`);
                        }
                      }}
                      className={`rounded-xl border px-2.5 py-1 font-mono text-[11px] font-extrabold transition ${
                        active
                          ? 'border-amber-300 bg-amber-400 text-slate-950 shadow'
                          : row && !row.enabled
                            ? 'border-rose-500/40 bg-rose-950/30 text-rose-700 dark:text-rose-300'
                            : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/35 text-slate-700 dark:text-slate-300 hover:border-cyan-400/50'
                      }`}
                    >
                      V{lvl}
                    </button>
                  );
                })}
              </div>

              <form onSubmit={handleSaveVipLevelConfig} className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="space-y-3 lg:col-span-8">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">VIP Level Title</label>
                      <input
                        type="text"
                        required
                        value={vipEditTitle}
                        onChange={(e) => setVipEditTitle(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">Name Color</label>
                      <div className="mt-1 flex items-center gap-2">
                        <input
                          type="color"
                          value={vipEditNameColor}
                          onChange={(e) => setVipEditNameColor(e.target.value)}
                          className="h-9 w-11 cursor-pointer rounded-lg border border-slate-200 dark:border-white/20 bg-transparent"
                        />
                        <input
                          type="text"
                          value={vipEditNameColor}
                          onChange={(e) => setVipEditNameColor(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-2.5 py-2 font-mono text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">Shining Effect</label>
                      <select
                        value={vipEditShining}
                        onChange={(e) =>
                          setVipEditShining(
                            e.target.value as
                              | 'none'
                              | 'gold-shimmer'
                              | 'cyan-pulse'
                              | 'royal-prism'
                              | 'crimson-aura'
                          )
                        }
                        className="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white"
                      >
                        <option value="none">Solid Color (None)</option>
                        <option value="gold-shimmer">Gold Shimmer</option>
                        <option value="cyan-pulse">Cyan Pulse</option>
                        <option value="royal-prism">Royal Prism Rainbow</option>
                        <option value="crimson-aura">Crimson Aura</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">Bonus Coins</label>
                      <input
                        type="number"
                        min={0}
                        value={vipEditBonusCoins}
                        onChange={(e) => setVipEditBonusCoins(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 font-mono text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">Bonus Cadence</label>
                      <select
                        value={vipEditBonusCadence}
                        onChange={(e) =>
                          setVipEditBonusCadence(
                            e.target.value as 'once' | 'daily' | 'weekly' | 'monthly'
                          )
                        }
                        className="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white"
                      >
                        <option value="once">One-Time</option>
                        <option value="daily">Daily</option>
                        <option value="weekly">Weekly</option>
                        <option value="monthly">Monthly</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">Validity (Days)</label>
                      <input
                        type="number"
                        min={1}
                        max={3650}
                        value={vipEditValidityDays}
                        onChange={(e) => setVipEditValidityDays(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 font-mono text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">Chat Bubble Style</label>
                      <input
                        type="text"
                        value={vipEditBubbleStyle}
                        onChange={(e) => setVipEditBubbleStyle(e.target.value)}
                        placeholder="e.g. royal-gold"
                        className="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  {/* Visual Asset Uploaders / URLs */}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {[
                      { key: 'frame', label: 'Profile / Seat Frame URL', value: vipEditFrameUrl, set: setVipEditFrameUrl },
                      { key: 'gift', label: 'Exclusive VIP Gift URL', value: vipEditGiftUrl, set: setVipEditGiftUrl },
                      { key: 'bubble', label: 'Chat Bubble Asset URL', value: vipEditBubbleUrl, set: setVipEditBubbleUrl },
                      { key: 'badge', label: 'VIP Badge Asset URL', value: vipEditBadgeUrl, set: setVipEditBadgeUrl },
                      { key: 'entry', label: 'Entry Animation / Banner URL', value: vipEditEntryUrl, set: setVipEditEntryUrl },
                      { key: 'decoration', label: 'Profile Decoration URL', value: vipEditDecoUrl, set: setVipEditDecoUrl },
                    ].map((asset) => (
                      <div key={asset.key} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300">{asset.label}</span>
                          <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/30">
                            <Upload className="h-3 w-3" />
                            <span>{vipUploadingField === asset.key ? 'Uploading...' : 'Upload'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(ev) => {
                                const f = ev.target.files?.[0];
                                ev.target.value = '';
                                if (f) void handleUploadVipAsset(asset.key, f, asset.set);
                              }}
                            />
                          </label>
                        </div>
                        <input
                          type="text"
                          value={asset.value}
                          onChange={(ev) => asset.set(ev.target.value)}
                          placeholder="Optional image/animation URL"
                          className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-2.5 py-1.5 text-[11px] text-slate-900 dark:text-white placeholder-slate-500"
                        />
                      </div>
                    ))}
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      VIP Privileges (one per line)
                    </label>
                    <textarea
                      rows={3}
                      value={vipEditPrivilegesText}
                      onChange={(e) => setVipEditPrivilegesText(e.target.value)}
                      placeholder="Exclusive VIP Badge&#10;Custom Entrance Banner&#10;Daily Bonus Coins"
                      className="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 px-3 py-2">
                      <input
                        type="checkbox"
                        checked={vipEditEnabled}
                        onChange={(e) => setVipEditEnabled(e.target.checked)}
                        className="h-4 w-4 accent-cyan-400"
                      />
                      <span className="font-bold text-slate-900 dark:text-white">Enable VIP {selectedVipLevelNum} Tier</span>
                    </label>

                    <button
                      type="submit"
                      disabled={vipSavingLevel || !canApprove}
                      className="rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 px-5 py-2.5 text-xs font-black text-slate-950 shadow-lg hover:brightness-105 disabled:opacity-50"
                    >
                      {vipSavingLevel ? 'Saving VIP Config...' : `Save VIP ${selectedVipLevelNum} Benefits`}
                    </button>
                  </div>
                </div>

                {/* Live VIP Preview Panel */}
                <div className="flex flex-col justify-between rounded-2xl border border-amber-400/35 bg-gradient-to-br from-[#172042] via-[#101833] to-[#0A1024] p-4 lg:col-span-4">
                  <div>
                    <div className="text-[10px] font-black tracking-wider text-amber-700 dark:text-amber-300 uppercase">
                      Live VIP {selectedVipLevelNum} Preview
                    </div>
                    <div className="mt-3 flex items-center gap-3 rounded-2xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/35 p-3">
                      <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-amber-300/60 bg-indigo-950">
                        <span className="font-display text-sm font-black text-slate-900 dark:text-white">OG</span>
                        {vipEditFrameUrl && (
                          <img
                            src={vipEditFrameUrl}
                            alt="VIP Frame Preview"
                            className="pointer-events-none absolute -inset-2 h-18 w-18 object-contain"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`truncate font-display text-sm font-black ${
                              vipEditShining !== 'none' ? `vip-fx-${vipEditShining}` : ''
                            }`}
                            style={vipEditShining === 'none' ? { color: vipEditNameColor } : undefined}
                          >
                            OG VELOCITY Member
                          </span>
                          {vipEditBadgeUrl ? (
                            <img src={vipEditBadgeUrl} alt="VIP Badge" className="h-5 w-auto object-contain" />
                          ) : (
                            <VipBadgeArt level={selectedVipLevelNum} size={22} />
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                          {vipEditTitle || `VIP ${selectedVipLevelNum}`}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 space-y-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/25 p-3 text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Bonus Reward:</span>
                        <span className="font-mono font-bold text-amber-700 dark:text-amber-300">
                          +{Number(vipEditBonusCoins || 0).toLocaleString()} Coins ({vipEditBonusCadence})
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Validity:</span>
                        <span className="font-mono font-bold text-slate-900 dark:text-white">{vipEditValidityDays || 30} Days</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Status:</span>
                        <span className={vipEditEnabled ? 'font-bold text-emerald-700 dark:text-emerald-300' : 'font-bold text-rose-700 dark:text-rose-300'}>
                          {vipEditEnabled ? 'Active' : 'Disabled'}
                        </span>
                      </div>
                    </div>

                    {(vipEditGiftUrl || vipEditBubbleUrl || vipEditEntryUrl || vipEditDecoUrl) && (
                      <div className="mt-3 grid grid-cols-4 gap-1.5">
                        {[
                          { label: 'Gift', url: vipEditGiftUrl },
                          { label: 'Bubble', url: vipEditBubbleUrl },
                          { label: 'Entry', url: vipEditEntryUrl },
                          { label: 'Deco', url: vipEditDecoUrl },
                        ]
                          .filter((x) => Boolean(x.url))
                          .map((x) => (
                            <div
                              key={x.label}
                              className="flex flex-col items-center rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/35 p-1"
                            >
                              <img src={x.url} alt={x.label} className="h-9 w-9 object-contain" />
                              <span className="text-[9px] text-slate-500 dark:text-slate-400">{x.label}</span>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                  <p className="mt-3 text-[10px] text-slate-500 dark:text-slate-400">
                    All connected profiles, VIP modals, and Voice Rooms receive updates instantly upon saving.
                  </p>
                </div>
              </form>
              <VipEntryBulkPanel
                currentLevel={selectedVipLevelNum}
                currentEntryUrl={vipEditEntryUrl}
                onRestoreDefault={() => setVipEditEntryUrl('')}
                onSaved={(msg) => setNotice({ ok: true, text: msg })}
              />
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Admin & Super Admin: Grant/Extend Subscription by Months Only */}
              <form
                onSubmit={handleAdminGrantVip}
                className="space-y-3 rounded-2xl border border-amber-400/25 bg-white shadow-sm dark:bg-[#0D1526] p-5 text-xs lg:col-span-6"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Grant / Extend VIP Subscription (Months Only)
                  </h3>
                  <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                    Starts at VIP 1
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Admins can grant or extend VIP subscription duration (in months) with a mandatory audit reason. VIP level selection is disabled — new subscriptions start at VIP 1 and renewals preserve existing earned level.
                </p>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Target Public User ID
                  </label>
                  <input
                    type="text"
                    required
                    value={vipGrantTargetId}
                    onChange={(e) => setVipGrantTargetId(e.target.value)}
                    placeholder="e.g. 100002"
                    className="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 font-mono text-slate-900 dark:text-white"
                  />
                  {usersList.length > 0 && (
                    <select
                      aria-label="Quick pick user"
                      value={vipGrantTargetId}
                      onChange={(e) => setVipGrantTargetId(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-1.5 text-[11px] text-slate-700 dark:text-slate-300"
                    >
                      <option value="">-- Pick from recent users --</option>
                      {usersList.map((u) => (
                        <option key={u.uid} value={u.publicId}>
                          {u.name || 'OG Player'} ({u.publicId}) · VIP {u.vipLevel ?? 0} ({u.vipStatus})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Subscription Duration (Months)
                  </label>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {[1, 3, 6, 12, 60].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setVipGrantMonths(String(m))}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                          Number(vipGrantMonths) === m
                            ? 'bg-amber-500 text-slate-950'
                            : 'border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/30 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {m === 60 ? '5 Years (60m)' : `${m}m`}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    required
                    value={vipGrantMonths}
                    onChange={(e) => setVipGrantMonths(e.target.value)}
                    className="mt-2 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 font-mono text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Mandatory Audit Reason (min 3 chars)
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={vipGrantReason}
                    onChange={(e) => setVipGrantReason(e.target.value)}
                    placeholder="e.g. Offline bank verification / compensation"
                    className="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white"
                  />
                </div>

                {canApprove ? (
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 py-2.5 text-xs font-black text-slate-950"
                  >
                    Grant / Extend VIP Subscription
                  </button>
                ) : (
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/5 p-2.5 text-center text-slate-500 dark:text-slate-400">
                    Admin or Super Admin role required to grant VIP subscriptions.
                  </div>
                )}
              </form>

              {/* Super Admin Only: VIP Point Decay Settings */}
              <form
                onSubmit={handleSaveDecayConfig}
                className="space-y-3 rounded-2xl border border-purple-400/25 bg-white shadow-sm dark:bg-[#0D1526] p-5 text-xs lg:col-span-6"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    VIP Point Decay Engine Settings
                  </h3>
                  <span className="rounded-full bg-purple-500/20 px-2.5 py-0.5 text-[10px] font-bold text-purple-800 dark:text-purple-200">
                    Super Admin Only
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Expired VIP points enter a grace period first. After the grace period expires, points decay once per UTC day until renewed.
                </p>

                <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 px-3 py-2">
                  <span className="font-bold text-slate-900 dark:text-white">Enable Automatic Daily Decay</span>
                  <input
                    type="checkbox"
                    disabled={!isSuperAdmin}
                    checked={vipDecayEnabled}
                    onChange={(e) => setVipDecayEnabled(e.target.checked)}
                    className="h-4 w-4 accent-purple-500"
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Grace Period (Days)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={365}
                      disabled={!isSuperAdmin}
                      value={vipDecayGraceDays}
                      onChange={(e) => setVipDecayGraceDays(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 font-mono text-slate-900 dark:text-white disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Decay Mode
                    </label>
                    <select
                      disabled={!isSuperAdmin}
                      value={vipDecayMode}
                      onChange={(e) => setVipDecayMode(e.target.value === 'percent' ? 'percent' : 'fixed')}
                      className="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white disabled:opacity-50"
                    >
                      <option value="fixed">Fixed Points / Day</option>
                      <option value="percent">Percentage / Day</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Fixed Daily Points
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={50000}
                      disabled={!isSuperAdmin}
                      value={vipDecayDailyAmount}
                      onChange={(e) => setVipDecayDailyAmount(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 font-mono text-slate-900 dark:text-white disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Daily Percent (%)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      disabled={!isSuperAdmin}
                      value={vipDecayDailyPercent}
                      onChange={(e) => setVipDecayDailyPercent(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 font-mono text-slate-900 dark:text-white disabled:opacity-50"
                    />
                  </div>
                </div>

                {isSuperAdmin ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="submit"
                      className="flex-1 rounded-xl bg-purple-500 py-2.5 text-xs font-black text-white hover:bg-purple-400"
                    >
                      Save Decay Config
                    </button>
                    <button
                      type="button"
                      onClick={handleRunDecaySweepNow}
                      className="rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3.5 py-2.5 text-xs font-bold text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/25"
                    >
                      Run Sweep Now
                    </button>
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/5 p-2.5 text-center text-slate-500 dark:text-slate-400">
                    Read-only for regular Admins. Only Super Admin can modify VIP decay rules.
                  </div>
                )}
              </form>
            </div>

            {/* VIP Grant / Renewal Logs & VIP Point Decay Ledger */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-xs">
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4">
                <h4 className="font-display text-sm font-bold text-amber-700 dark:text-amber-300">
                  Subscription Grant &amp; Renewal History ({vipSubHistory.length})
                </h4>
                <div className="mt-3 max-h-80 space-y-1.5 overflow-y-auto pr-1">
                  {vipSubHistory.length === 0 ? (
                    <p className="text-slate-500 dark:text-slate-400">No subscription events logged yet.</p>
                  ) : (
                    vipSubHistory.map((row) => (
                      <div key={String(row.id)} className="flex justify-between gap-2 rounded-xl bg-slate-50 dark:bg-black/35 px-3 py-2">
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            {String(row.userName || 'Player')} ({String(row.userPublicId || row.userUid)}) · {String(row.packageName || row.actionType)}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {String(row.reason || '')} {row.actorPublicId ? `· by ${String(row.actorPublicId)} (${String(row.actorRole || '')})` : ''}
                          </div>
                        </div>
                        <div className="text-right font-mono">
                          <div className="font-bold text-emerald-700 dark:text-emerald-300">+{Number(row.daysGranted || 0)}d · VIP {Number(row.vipLevelAssigned || 1)}</div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {row.expiresAtAfter ? `Exp: ${new Date(String(row.expiresAtAfter)).toLocaleDateString()}` : ''}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4">
                <h4 className="font-display text-sm font-bold text-cyan-700 dark:text-cyan-300">
                  VIP Point Decay &amp; Earned Points Logs ({vipPointLedgerRows.length})
                </h4>
                <div className="mt-3 max-h-80 space-y-1.5 overflow-y-auto pr-1">
                  {vipPointLedgerRows.length === 0 ? (
                    <p className="text-slate-500 dark:text-slate-400">No point ledger entries recorded yet.</p>
                  ) : (
                    vipPointLedgerRows.map((l) => (
                      <div key={String(l.id)} className="flex justify-between gap-2 rounded-xl bg-slate-50 dark:bg-black/35 px-3 py-2">
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            {String(l.userName || 'Player')} ({String(l.userPublicId || l.userUid)}) · {String(l.eventType)}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {String(l.reason || '')} · {new Date(String(l.createdAt)).toLocaleString()}
                          </div>
                        </div>
                        <div className="text-right font-mono">
                          <div className={Number(l.deltaPoints) >= 0 ? 'font-bold text-emerald-700 dark:text-emerald-300' : 'font-bold text-rose-700 dark:text-rose-300'}>
                            {Number(l.deltaPoints) >= 0 ? `+${l.deltaPoints}` : String(l.deltaPoints)}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {Number(l.pointsAfter).toLocaleString()} pts (Lv.{Number(l.vipLevelAfter)})
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: CATALOG & EVENTS */}
        {tab === 'catalog' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'events', label: isContentGiftAdmin ? 'Event Posters' : 'Events', gameAllowed: true, contentAllowed: true },
                  { id: 'gifts', label: 'Gifts', gameAllowed: false, contentAllowed: true },
                  { id: 'vip-gifts', label: 'VIP Gifts', gameAllowed: false, contentAllowed: true },
                  { id: 'super-gifts', label: 'Special Gifts', gameAllowed: false, contentAllowed: true },
                  { id: 'packages', label: 'Packages', gameAllowed: false },
                  { id: 'tasks', label: 'Tasks', gameAllowed: true },
                  { id: 'backgrounds', label: 'Backgrounds', gameAllowed: false, contentAllowed: true },
                  { id: 'shop', label: 'Rings & Frames Shop', gameAllowed: false },
                  { id: 'rings', label: 'Ring Distribution', gameAllowed: false },
                  { id: 'custom-gifts', label: 'Custom Gifts Queue', gameAllowed: false },
                  { id: 'animations', label: 'Profile Animations', gameAllowed: false, contentAllowed: true },
                  { id: 'emotes', label: 'Stickers & Emotes', gameAllowed: false },
                  { id: 'gift-history', label: 'Gift History', gameAllowed: false },
                ] as ReadonlyArray<{
                  id: typeof catalogSubTab;
                  label: string;
                  gameAllowed: boolean;
                  contentAllowed?: boolean;
                }>
              )
                .filter((sub) => {
                  if (isContentGiftAdmin) return Boolean(sub.contentAllowed);
                  if (isGameAdmin) return sub.gameAllowed;
                  return true;
                })
                .map((sub) => {
                  const isActive = catalogSubTab === sub.id;
                  const activeCls =
                    sub.id === 'vip-gifts'
                      ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow-sm'
                      : sub.id === 'super-gifts'
                        ? 'bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white shadow-sm'
                        : 'bg-violet-600 text-white dark:bg-cyan-500 dark:text-slate-950';
                  const inactiveCls =
                    sub.id === 'vip-gifts'
                      ? 'border border-amber-300/80 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-amber-300'
                      : sub.id === 'super-gifts'
                        ? 'border border-fuchsia-300/80 bg-fuchsia-50 text-fuchsia-800 hover:bg-fuchsia-100 dark:border-fuchsia-400/25 dark:bg-fuchsia-500/10 dark:text-fuchsia-300'
                        : 'border border-violet-200/80 bg-white text-slate-700 hover:bg-violet-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300';
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        setCatalogSubTab(sub.id);
                        setConfirmDeleteGiftId(null);
                        if (sub.id === 'gifts') {
                          setGiftSectionTab('all');
                          if (!giftEditingId) resetGiftForm('all');
                        } else if (sub.id === 'vip-gifts') {
                          setGiftSectionTab('vip');
                          if (!giftEditingId) resetGiftForm('vip');
                        } else if (sub.id === 'super-gifts') {
                          setGiftSectionTab('super');
                          if (!giftEditingId) resetGiftForm('super');
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                        isActive ? activeCls : inactiveCls
                      }`}
                    >
                      {sub.id === 'vip-gifts' && <Crown className="h-3.5 w-3.5" />}
                      {sub.id === 'super-gifts' && <Sparkles className="h-3.5 w-3.5" />}
                      <span>{sub.label}</span>
                    </button>
                  );
                })}
            </div>

            {catalogSubTab === 'events' && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <form
                  onSubmit={handleCreateEvent}
                  className="space-y-3 rounded-2xl border border-violet-200/80 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#0D1526] lg:col-span-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {isContentGiftAdmin
                        ? 'Update Existing Event Poster'
                        : evtEditingId
                          ? 'Edit Live Event'
                          : 'Create / Publish Live Event'}
                    </h3>
                    {evtEditingId && (
                      <button
                        type="button"
                        onClick={resetEventForm}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-bold text-slate-600 hover:text-slate-900 dark:border-white/15 dark:bg-white/5 dark:text-slate-300 dark:hover:text-white"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>

                  {isContentGiftAdmin ? (
                    <div className="space-y-3">
                      <div className="rounded-xl border border-violet-200 bg-violet-50 p-3 text-[11px] font-medium text-violet-900 dark:border-violet-400/25 dark:bg-violet-500/10 dark:text-violet-200">
                        Poster Update Only — select an existing event from the right to update its poster banner. Rewards, rules, and dates are managed by Admin / Super Admin.
                      </div>
                      {evtEditingId ? (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs font-bold text-slate-800 dark:border-white/10 dark:bg-black/30 dark:text-white">
                          Selected Event: {evtTitle || evtEditingId}
                        </div>
                      ) : (
                        <div className="rounded-xl border border-dashed border-slate-300 p-3 text-center text-[11px] text-slate-500 dark:border-white/15 dark:text-slate-400">
                          Click &ldquo;Edit Poster&rdquo; on any event on the right.
                        </div>
                      )}
                      <div className="space-y-1.5">
                        <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                          Event Poster URL or Upload
                        </label>
                        <input
                          type="text"
                          value={evtBannerUrl}
                          onChange={(e) => setEvtBannerUrl(e.target.value)}
                          placeholder="/assets/banners/poster_events.jpg or https://..."
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                        />
                        <label className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-violet-300 bg-violet-50 px-3 py-2 text-[11px] font-bold text-violet-700 hover:bg-violet-100 dark:border-cyan-400/35 dark:bg-cyan-500/15 dark:text-cyan-200">
                          <Upload className="h-3.5 w-3.5" />
                          <span>{evtUploading ? 'Uploading Poster...' : 'Upload Event Poster Image'}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              try {
                                setEvtUploading(true);
                                const url = await uploadImageAsset(file, {
                                  authToken,
                                  maxDim: 1200,
                                  quality: 0.88,
                                  maxCompressedBytes: 750_000,
                                });
                                setEvtBannerUrl(url);
                                flash(true, 'Event poster uploaded!');
                              } catch (err) {
                                flash(false, err instanceof Error ? err.message : 'Poster upload failed.');
                              } finally {
                                setEvtUploading(false);
                              }
                            }}
                          />
                        </label>
                        {evtBannerUrl && (
                          <img
                            src={evtBannerUrl}
                            alt="Event poster preview"
                            className="h-28 w-full rounded-xl border border-slate-200 object-cover dark:border-white/10"
                          />
                        )}
                      </div>
                      <button
                        type="submit"
                        disabled={!evtEditingId || evtUploading}
                        className="w-full rounded-xl bg-violet-600 py-2.5 text-xs font-black text-white hover:bg-violet-700 disabled:opacity-45 dark:bg-emerald-500 dark:text-slate-950"
                      >
                        Update Event Poster
                      </button>
                    </div>
                  ) : (
                    <>
                      <input
                        type="text"
                        required
                        value={evtTitle}
                        onChange={(e) => setEvtTitle(e.target.value)}
                        placeholder="Event Title (e.g. Weekend Voice Crown Gala)"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                      />
                      <input
                        type="text"
                        value={evtSub}
                        onChange={(e) => setEvtSub(e.target.value)}
                        placeholder="Short Subtitle"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                      />
                      <textarea
                        rows={2}
                        value={evtDescription}
                        onChange={(e) => setEvtDescription(e.target.value)}
                        placeholder="Event description shown to players..."
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                      />
                      <textarea
                        rows={2}
                        value={evtRules}
                        onChange={(e) => setEvtRules(e.target.value)}
                        placeholder="Event rules & eligibility notes..."
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                      />

                      <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-white/10 dark:bg-black/30">
                        <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                          Event Poster Banner
                        </label>
                        <input
                          type="text"
                          value={evtBannerUrl}
                          onChange={(e) => setEvtBannerUrl(e.target.value)}
                          placeholder="/assets/banners/poster_events.jpg or https://..."
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                        />
                        <label className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-violet-300 bg-violet-50 px-3 py-1.5 text-[11px] font-bold text-violet-700 hover:bg-violet-100 dark:border-cyan-400/35 dark:bg-cyan-500/15 dark:text-cyan-200">
                          <Upload className="h-3.5 w-3.5" />
                          <span>{evtUploading ? 'Uploading...' : 'Upload Event Poster'}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              try {
                                setEvtUploading(true);
                                const url = await uploadImageAsset(file, {
                                  authToken,
                                  maxDim: 1200,
                                  quality: 0.88,
                                  maxCompressedBytes: 750_000,
                                });
                                setEvtBannerUrl(url);
                                flash(true, 'Event poster uploaded!');
                              } catch (err) {
                                flash(false, err instanceof Error ? err.message : 'Poster upload failed.');
                              } finally {
                                setEvtUploading(false);
                              }
                            }}
                          />
                        </label>
                        {evtBannerUrl && (
                          <img
                            src={evtBannerUrl}
                            alt="Event poster preview"
                            className="h-24 w-full rounded-lg border border-slate-200 object-cover dark:border-white/10"
                          />
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                            Participation Requirement
                          </label>
                          <select
                            value={evtParticipation}
                            onChange={(e) => setEvtParticipation(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                          >
                            <option value="join">Join Button (Direct)</option>
                            <option value="voice_room_time">Voice Room Activity</option>
                            <option value="gift_send">Send Gifts</option>
                            <option value="games">Play Games</option>
                            <option value="vip_only">VIP Members Only</option>
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                            Event Status
                          </label>
                          <select
                            value={evtStatus}
                            onChange={(e) => setEvtStatus(e.target.value as 'live' | 'upcoming' | 'ended')}
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                          >
                            <option value="live">Live</option>
                            <option value="upcoming">Upcoming</option>
                            <option value="ended">Ended</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                            Starts At
                          </label>
                          <input
                            type="datetime-local"
                            value={evtStartsAt}
                            onChange={(e) => setEvtStartsAt(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                            Ends At
                          </label>
                          <input
                            type="datetime-local"
                            value={evtEndsAt}
                            onChange={(e) => setEvtEndsAt(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                          Base Reward Coins
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={evtReward}
                          onChange={(e) => setEvtReward(e.target.value)}
                          placeholder="Reward Coins"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                        />
                      </div>

                      {/* Multi-Reward Builder */}
                      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-black/30">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                            Extra Event Rewards ({evtRewards.length})
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setEvtRewards((prev) => [
                                ...prev,
                                {
                                  id: `rew-${Date.now()}-${prev.length}`,
                                  rewardType: 'coins',
                                  label: 'Bonus Coins',
                                  amount: 5000,
                                },
                              ])
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-violet-700"
                          >
                            <Plus className="h-3 w-3" /> Add Reward
                          </button>
                        </div>
                        {evtRewards.map((rw, idx) => (
                          <div
                            key={rw.id}
                            className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-2 dark:border-white/10 dark:bg-[#0D1526]"
                          >
                            <div className="flex items-center gap-1.5">
                              <select
                                value={rw.rewardType}
                                onChange={(e) => {
                                  const nextType = e.target.value as EventRewardEntry['rewardType'];
                                  setEvtRewards((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, rewardType: nextType } : item))
                                  );
                                }}
                                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                              >
                                <option value="coins">Coins</option>
                                <option value="animated_gift">Animated Gift</option>
                                <option value="gift_card">Gift Card</option>
                                <option value="ring">Ring</option>
                                <option value="frame">Profile Frame</option>
                                <option value="vip">VIP Days</option>
                                <option value="inventory_item">Inventory Item</option>
                              </select>
                              <input
                                type="text"
                                value={rw.label}
                                onChange={(e) =>
                                  setEvtRewards((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item))
                                  )
                                }
                                placeholder="Reward label"
                                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                              />
                              <button
                                type="button"
                                onClick={() => setEvtRewards((prev) => prev.filter((_, i) => i !== idx))}
                                className="rounded-lg bg-rose-500/15 p-1 text-rose-600 hover:bg-rose-500/25 dark:text-rose-300"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <div className="grid grid-cols-3 gap-1.5">
                              <input
                                type="number"
                                value={rw.amount ?? ''}
                                onChange={(e) =>
                                  setEvtRewards((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, amount: Number(e.target.value || 0) } : item
                                    )
                                  )
                                }
                                placeholder="Qty / Coins"
                                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                              />
                              <input
                                type="text"
                                value={rw.itemId ?? ''}
                                onChange={(e) =>
                                  setEvtRewards((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, itemId: e.target.value || null } : item
                                    )
                                  )
                                }
                                placeholder="Item ID (optional)"
                                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                              />
                              <input
                                type="number"
                                value={rw.vipLevel ?? rw.durationDays ?? ''}
                                onChange={(e) => {
                                  const v = Number(e.target.value || 0);
                                  setEvtRewards((prev) =>
                                    prev.map((item, i) =>
                                      i === idx
                                        ? item.rewardType === 'vip'
                                          ? { ...item, vipLevel: v, vipDays: item.vipDays || 7 }
                                          : { ...item, durationDays: v || null }
                                        : item
                                    )
                                  );
                                }}
                                placeholder={rw.rewardType === 'vip' ? 'VIP Lv' : 'Days'}
                                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                              />
                            </div>
                          </div>
                        ))}
                      </div>

                      <button
                        type="submit"
                        disabled={evtUploading}
                        className="w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-black text-white hover:bg-emerald-600 disabled:opacity-50 dark:text-slate-950"
                      >
                        <Plus className="mr-1 inline h-3.5 w-3.5" />
                        {evtEditingId ? 'Save Event Changes' : 'Publish Live Event'}
                      </button>
                    </>
                  )}
                </form>

                <div className="space-y-2 lg:col-span-7">
                  {eventsList.map((ev) => {
                    const evRewards = Array.isArray(ev.rewards)
                      ? (ev.rewards as EventRewardEntry[])
                      : Array.isArray(ev.rewardsJson)
                        ? (ev.rewardsJson as EventRewardEntry[])
                        : [];
                    return (
                      <div
                        key={String(ev.id)}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-200/80 bg-white p-3.5 text-xs shadow-sm dark:border-white/10 dark:bg-[#0D1526]"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          {ev.bannerUrl ? (
                            <img
                              src={String(ev.bannerUrl)}
                              alt={String(ev.title)}
                              className="h-14 w-24 shrink-0 rounded-xl border border-slate-200 object-cover dark:border-white/10"
                            />
                          ) : (
                            <div className="flex h-14 w-24 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-500 dark:text-slate-400 dark:border-white/10 dark:bg-white/5">
                              <Calendar className="h-5 w-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate font-bold text-slate-900 dark:text-white">
                                {String(ev.title)}
                              </span>
                              <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold uppercase text-violet-700 dark:bg-cyan-500/20 dark:text-cyan-200">
                                {String(ev.status || 'live')}
                              </span>
                            </div>
                            <div className="mt-0.5 text-slate-500 dark:text-slate-400">
                              {String(ev.subtitle || '')} · {Number(ev.rewardCoins || 0).toLocaleString()} Coins
                              {evRewards.length > 0 ? ` + ${evRewards.length} extra reward(s)` : ''}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEvtEditingId(String(ev.id));
                              setEvtTitle(String(ev.title || ''));
                              setEvtSub(String(ev.subtitle || ''));
                              setEvtDescription(String(ev.description || ''));
                              setEvtBannerUrl(String(ev.bannerUrl || ''));
                              setEvtRules(String(ev.rules || ''));
                              setEvtParticipation(String(ev.participationRequirement || 'join'));
                              setEvtStatus(
                                (['live', 'upcoming', 'ended'].includes(String(ev.status))
                                  ? String(ev.status)
                                  : 'live') as 'live' | 'upcoming' | 'ended'
                              );
                              setEvtStartsAt(
                                ev.startsAt ? new Date(String(ev.startsAt)).toISOString().slice(0, 16) : ''
                              );
                              setEvtEndsAt(
                                ev.endsAt ? new Date(String(ev.endsAt)).toISOString().slice(0, 16) : ''
                              );
                              setEvtReward(String(Number(ev.rewardCoins || 0)));
                              setEvtRewards(evRewards);
                            }}
                            className="rounded-lg bg-violet-100 px-2.5 py-1.5 text-[11px] font-bold text-violet-700 hover:bg-violet-200 dark:bg-cyan-500/20 dark:text-cyan-200 dark:hover:bg-cyan-500/35"
                          >
                            {isContentGiftAdmin ? 'Edit Poster' : 'Edit'}
                          </button>
                          {!isContentGiftAdmin && (
                            <button
                              type="button"
                              onClick={() => handleDeleteEvent(String(ev.id))}
                              className="rounded-lg bg-rose-500/15 p-2 text-rose-600 hover:bg-rose-500/25 dark:text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {(catalogSubTab === 'gifts' || catalogSubTab === 'vip-gifts' || catalogSubTab === 'super-gifts') && (() => {
              const activeGiftMode: 'all' | 'vip' | 'super' =
                catalogSubTab === 'vip-gifts'
                  ? 'vip'
                  : catalogSubTab === 'super-gifts'
                    ? 'super'
                    : giftSectionTab;
              const vipGiftsList = giftsList.filter((g) => String(g.category || 'standard') === 'vip');
              const superGiftsList = giftsList.filter((g) => String(g.category || 'standard') === 'super');
              const standardGiftsList = giftsList.filter(
                (g) => !['vip', 'super'].includes(String(g.category || 'standard'))
              );
              const maxStandardCost = standardGiftsList.reduce(
                (acc, g) => Math.max(acc, Number(g.cost ?? 0)),
                0
              );
              const maxVipCost = vipGiftsList.reduce(
                (acc, g) => Math.max(acc, Number(g.cost ?? 0)),
                0
              );
              const highestNonSuperCost = Math.max(maxStandardCost, maxVipCost);
              const suggestedVipPrice = getSuggestedVipGiftPrice(Number(giftVipLevel || 1));
              const suggestedSuperPrice = getSuggestedSuperGiftPrice();
              const currentCostNum = Math.max(0, Number(giftCost || 0));

              const displayedGifts =
                activeGiftMode === 'vip'
                  ? giftVipLevelFilter > 0
                    ? vipGiftsList.filter((g) => Number(g.vipLevel ?? 1) === giftVipLevelFilter)
                    : vipGiftsList
                  : activeGiftMode === 'super'
                    ? superGiftsList
                    : standardGiftsList;

              return (
                <div className="space-y-4">
                  {/* Dedicated Gift Section Banner & Quick Switcher */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1526] p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCatalogSubTab('gifts');
                          setGiftSectionTab('all');
                          if (!giftEditingId) resetGiftForm('all');
                        }}
                        className={`rounded-xl px-3.5 py-2 text-xs font-black transition ${
                          activeGiftMode === 'all'
                            ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                        }`}
                      >
                        Standard &amp; Ring Gifts ({standardGiftsList.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCatalogSubTab('vip-gifts');
                          setGiftSectionTab('vip');
                          if (!giftEditingId) resetGiftForm('vip');
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black transition ${
                          activeGiftMode === 'vip'
                            ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow'
                            : 'text-amber-700 dark:text-amber-300 hover:bg-amber-500/10'
                        }`}
                      >
                        <Crown className="h-3.5 w-3.5" />
                        <span>VIP Gifts ({vipGiftsList.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCatalogSubTab('super-gifts');
                          setGiftSectionTab('super');
                          if (!giftEditingId) resetGiftForm('super');
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black transition ${
                          activeGiftMode === 'super'
                            ? 'bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white shadow'
                            : 'text-fuchsia-700 dark:text-fuchsia-300 hover:bg-fuchsia-500/10'
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Special Gifts ({superGiftsList.length})</span>
                      </button>
                    </div>
                    <div className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
                      Max Standard: {maxStandardCost.toLocaleString()} C · Max VIP: {maxVipCost.toLocaleString()} C
                    </div>
                  </div>

                  {/* VIP 1–20 Level Matrix Filter */}
                  {activeGiftMode === 'vip' && (
                    <div className="rounded-2xl border border-amber-400/25 bg-amber-50/70 dark:bg-amber-500/5 p-3">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-black uppercase tracking-wider text-amber-800 dark:text-amber-300">
                          VIP 1 – VIP 20 Exclusive Gift Slots (Tier-Based Pricing · Active VIP Required)
                        </span>
                        {giftVipLevelFilter > 0 && (
                          <button
                            type="button"
                            onClick={() => setGiftVipLevelFilter(0)}
                            className="text-[10.5px] font-bold text-amber-700 dark:text-amber-300 underline"
                          >
                            Show All VIP Levels
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
                        {Array.from({ length: 20 }, (_, i) => i + 1).map((lvl) => {
                          const count = vipGiftsList.filter(
                            (g) => Number(g.vipLevel ?? 1) === lvl && Boolean(g.active)
                          ).length;
                          const selected = giftVipLevelFilter === lvl;
                          return (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() => {
                                setGiftVipLevelFilter(selected ? 0 : lvl);
                                setGiftCategory('vip');
                                setGiftVipLevel(String(lvl));
                                if (!giftEditingId) {
                                  const tierPrice = getSuggestedVipGiftPrice(lvl);
                                  setGiftCost(String(tierPrice));
                                  setGiftCharm(String(tierPrice));
                                }
                              }}
                              className={`flex flex-col items-center rounded-xl border px-1.5 py-1.5 text-[10px] font-black transition ${
                                selected
                                  ? 'border-amber-400 bg-amber-500 text-slate-950 shadow'
                                  : count > 0
                                    ? 'border-amber-400/40 bg-amber-500/15 text-amber-900 dark:text-amber-200'
                                    : 'border-slate-200 dark:border-white/10 bg-white dark:bg-black/30 text-slate-600 dark:text-slate-400 hover:border-amber-400/40'
                              }`}
                            >
                              <span>VIP {lvl}</span>
                              <span className="text-[9px] font-bold opacity-80">{count} gift{count === 1 ? '' : 's'}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Special Gift Premium Overview */}
                  {activeGiftMode === 'super' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-fuchsia-400/30 bg-fuchsia-50/80 dark:bg-fuchsia-500/10 px-3.5 py-2.5">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-fuchsia-800 dark:text-fuchsia-200">
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>Special Gift Premium Tier</span>
                        </div>
                        <p className="text-[11px] text-fuchsia-900/80 dark:text-fuchsia-200/80">
                          Special Gifts play full-screen HD animations in Voice Rooms and are priced above regular &amp; VIP gifts (current highest regular/VIP: {highestNonSuperCost.toLocaleString()} Coins). Admin has full pricing control.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setGiftCost(String(suggestedSuperPrice));
                          if (!giftEditingId) setGiftCharm(String(suggestedSuperPrice));
                        }}
                        className="shrink-0 rounded-xl border border-fuchsia-400/40 bg-white dark:bg-black/40 px-3 py-1.5 text-[11px] font-black text-fuchsia-800 dark:text-fuchsia-200 hover:bg-fuchsia-100 dark:hover:bg-fuchsia-500/20"
                      >
                        Apply Suggested ({suggestedSuperPrice.toLocaleString()} C)
                      </button>
                    </div>
                  )}

                  {(activeGiftMode === 'all' || activeGiftMode === 'super') && (
                    <AdminCashbackPanel />
                  )}

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <form
                      onSubmit={handleCreateGift}
                      className="space-y-3 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4 lg:col-span-5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                          {giftEditingId
                            ? `Edit ${giftCategory === 'vip' ? 'VIP Gift' : giftCategory === 'super' ? 'Special Gift' : 'Gift'}`
                            : giftCategory === 'vip'
                              ? `Create VIP ${giftVipLevel} Exclusive Gift`
                              : giftCategory === 'super'
                                ? 'Create Special Gift (HD Full-Screen)'
                                : 'Add Gift to Catalog'}
                        </h3>
                        {giftEditingId && (
                          <button
                            type="button"
                            onClick={() => resetGiftForm(activeGiftMode)}
                            className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/5 px-2 py-1 text-[10px] font-bold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                          >
                            Cancel Edit
                          </button>
                        )}
                      </div>

                      <input
                        type="text"
                        required
                        value={giftName}
                        onChange={(e) => setGiftName(e.target.value)}
                        placeholder={
                          giftCategory === 'vip'
                            ? 'VIP Gift Name (e.g. Royal Imperial Crown)'
                            : giftCategory === 'super'
                              ? 'Special Gift Name (e.g. Celestial Dragon Emperor)'
                              : 'Gift Name'
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                      />

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                            Coin Cost
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={giftCost}
                            onChange={(e) => {
                              setGiftCost(e.target.value);
                              if (!giftEditingId) setGiftCharm(e.target.value);
                            }}
                            placeholder="Coin Cost"
                            className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                            Charm Value
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={giftCharm}
                            onChange={(e) => setGiftCharm(e.target.value)}
                            placeholder="Charm Value"
                            className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>

                      {giftCategory === 'super' && highestNonSuperCost > 0 && currentCostNum <= highestNonSuperCost && (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/40 bg-amber-50 dark:bg-amber-500/10 px-2.5 py-2 text-[10.5px] text-amber-900 dark:text-amber-200">
                          <span>
                            Special Gifts are normally priced higher than regular &amp; VIP gifts (max: {highestNonSuperCost.toLocaleString()} C). You may still save any custom price.
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setGiftCost(String(suggestedSuperPrice));
                              if (!giftEditingId) setGiftCharm(String(suggestedSuperPrice));
                            }}
                            className="shrink-0 rounded-lg bg-amber-500 px-2 py-1 text-[10px] font-black text-slate-950"
                          >
                            Set {suggestedSuperPrice.toLocaleString()}
                          </button>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                            Gift Category
                          </label>
                          <select
                            value={giftCategory}
                            onChange={(e) => {
                              const next = e.target.value as 'standard' | 'ring' | 'vip' | 'super';
                              setGiftCategory(next);
                              if (next === 'vip') {
                                setCatalogSubTab('vip-gifts');
                                setGiftSectionTab('vip');
                              } else if (next === 'super') {
                                setCatalogSubTab('super-gifts');
                                setGiftSectionTab('super');
                                setGiftFullScreenAnim(true);
                              } else {
                                setCatalogSubTab('gifts');
                                setGiftSectionTab('all');
                              }
                            }}
                            className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                          >
                            <option value="standard">Standard Gift</option>
                            <option value="ring">Ring Gift</option>
                            <option value="vip">VIP Exclusive Gift (V1–V20)</option>
                            <option value="super">Special Gift (Full-Screen HD)</option>
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                            Rarity
                          </label>
                          <select
                            value={giftRarity}
                            onChange={(e) => setGiftRarity(e.target.value as 'Standard' | 'Signature' | 'Mythic')}
                            className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                          >
                            <option value="Standard">Standard</option>
                            <option value="Signature">Signature</option>
                            <option value="Mythic">Mythic</option>
                          </select>
                        </div>
                      </div>

                      {/* VIP Exclusive Level Assignment */}
                      {giftCategory === 'vip' && (
                        <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-2.5 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <label className="block text-[10.5px] font-black text-amber-800 dark:text-amber-300">
                              Assigned VIP Level (Required Active VIP)
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                setGiftCost(String(suggestedVipPrice));
                                if (!giftEditingId) setGiftCharm(String(suggestedVipPrice));
                              }}
                              className="rounded-lg border border-amber-400/40 bg-white/90 dark:bg-black/40 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-500/20"
                            >
                              Tier Price: {suggestedVipPrice.toLocaleString()} C
                            </button>
                          </div>
                          <select
                            value={giftVipLevel}
                            onChange={(e) => {
                              const lvl = Number(e.target.value || 1);
                              setGiftVipLevel(e.target.value);
                              if (!giftEditingId) {
                                const tierPrice = getSuggestedVipGiftPrice(lvl);
                                setGiftCost(String(tierPrice));
                                setGiftCharm(String(tierPrice));
                              }
                            }}
                            className="w-full rounded-xl border border-amber-400/35 bg-white dark:bg-black/50 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                          >
                            {Array.from({ length: 20 }, (_, i) => i + 1).map((lvl) => (
                              <option key={lvl} value={String(lvl)}>
                                VIP {lvl} (V{lvl}+ Active Members Only · Suggested {getSuggestedVipGiftPrice(lvl).toLocaleString()} C)
                              </option>
                            ))}
                          </select>
                          <p className="text-[10px] text-amber-800/80 dark:text-amber-200/80">
                            Only users with Active VIP level ≥ VIP {giftVipLevel} can see and send this gift in Voice Rooms.
                          </p>
                        </div>
                      )}

                      {/* Special Gift Eligibility & Full-Screen Configuration */}
                      {giftCategory === 'super' && (
                        <div className="rounded-xl border border-fuchsia-400/35 bg-fuchsia-500/10 p-2.5 space-y-2">
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="mb-1 block text-[10px] font-black text-fuchsia-800 dark:text-fuchsia-200">
                                Min VIP Level (0 = Any)
                              </label>
                              <select
                                value={giftSuperMinVip}
                                onChange={(e) => setGiftSuperMinVip(e.target.value)}
                                className="w-full rounded-xl border border-fuchsia-400/30 bg-white dark:bg-black/50 px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white"
                              >
                                <option value="0">Any User (VIP 0+)</option>
                                {Array.from({ length: 20 }, (_, i) => i + 1).map((lvl) => (
                                  <option key={lvl} value={String(lvl)}>
                                    Active VIP {lvl}+
                                  </option>
                                ))}
                              </select>
                            </div>
                            <label className="flex cursor-pointer items-center gap-2 self-end rounded-xl border border-fuchsia-400/30 bg-white/80 dark:bg-black/40 px-2.5 py-2 text-[11px] font-bold text-fuchsia-900 dark:text-fuchsia-200">
                              <input
                                type="checkbox"
                                checked={giftFullScreenAnim}
                                onChange={(e) => setGiftFullScreenAnim(e.target.checked)}
                                className="h-3.5 w-3.5 accent-fuchsia-600"
                              />
                              <span>Full-Screen HD</span>
                            </label>
                          </div>
                          <div>
                            <label className="mb-1 block text-[10px] font-black text-fuchsia-800 dark:text-fuchsia-200">
                              Restricted Allowed User IDs (optional, comma-separated)
                            </label>
                            <input
                              type="text"
                              value={giftAllowedUsersInput}
                              onChange={(e) => setGiftAllowedUsersInput(e.target.value)}
                              placeholder="Leave empty for all eligible users, or e.g. 100001, 100025"
                              className="w-full rounded-xl border border-fuchsia-400/30 bg-white dark:bg-black/50 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                            Return Coins Min (&lt; Cost)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={Math.max(0, Number(giftCost || 1) - 1)}
                            value={giftReturnMin}
                            onChange={(e) => setGiftReturnMin(e.target.value)}
                            placeholder="0"
                            className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                            Return Coins Max (&lt; Cost)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={Math.max(0, Number(giftCost || 1) - 1)}
                            value={giftReturnMax}
                            onChange={(e) => setGiftReturnMax(e.target.value)}
                            placeholder="0"
                            className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>
                      <p className="text-[10px] text-amber-700 dark:text-amber-300/90">
                        Return coins must be strictly less than coin cost ({Math.max(1, Number(giftCost || 1)).toLocaleString()} C).
                      </p>

                      <div>
                        <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                          Gift Animation Duration (ms, 7000–30000)
                        </label>
                        <input
                          type="number"
                          min={7000}
                          max={30000}
                          step={500}
                          value={giftAnimDurationMs}
                          onChange={(e) => setGiftAnimDurationMs(e.target.value)}
                          placeholder="7000"
                          className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                        />
                      </div>

                      {/* Cover Image Upload */}
                      <div className="space-y-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 p-2.5">
                        <div className="flex items-center justify-between text-[10.5px]">
                          <span className="font-bold text-slate-800 dark:text-slate-200">Gift Cover Image (Icon)</span>
                          {giftArtworkUrl && (
                            <button
                              type="button"
                              onClick={() => setGiftArtworkUrl('')}
                              className="text-rose-700 dark:text-rose-300 hover:underline"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {giftArtworkUrl && (
                            <img
                              src={giftArtworkUrl}
                              alt="Gift cover preview"
                              className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 dark:border-white/15 object-cover"
                            />
                          )}
                          <label className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-3 py-2 text-[11px] font-bold text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/25">
                            <Upload className="h-3.5 w-3.5" />
                            <span>{giftArtworkUrl ? 'Change Cover Image' : 'Upload Cover Image'}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/gif"
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (!file) return;
                                try {
                                  setGiftUploadPct(5);
                                  const url = await uploadImageAsset(file, {
                                    authToken,
                                    maxDim: 512,
                                    maxRawBytes: 10 * 1024 * 1024,
                                    onProgress: (pct) => setGiftUploadPct(pct),
                                  });
                                  setGiftArtworkUrl(url);
                                  flash(true, 'Gift cover image uploaded!');
                                } catch (err) {
                                  flash(false, err instanceof Error ? err.message : 'Cover upload failed.');
                                } finally {
                                  setGiftUploadPct(null);
                                }
                              }}
                            />
                          </label>
                        </div>
                      </div>

                      {/* Full-Screen Video Animation Upload */}
                      <div className="space-y-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 p-2.5">
                        <div className="flex items-center justify-between text-[10.5px]">
                          <span className="font-bold text-slate-800 dark:text-slate-200">
                            Gift Video Animation (HD · Max 10 MB)
                          </span>
                          {giftVideoUrl && (
                            <button
                              type="button"
                              onClick={() => setGiftVideoUrl('')}
                              className="text-rose-700 dark:text-rose-300 hover:underline"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        <label className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/15 px-3 py-2 text-[11px] font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-500/25">
                          <Upload className="h-3.5 w-3.5" />
                          <span>{giftVideoUrl ? 'Replace Animation Video' : 'Upload Video (MP4 / WebM · 10 MB)'}</span>
                          <input
                            type="file"
                            accept="video/mp4,video/webm,video/quicktime"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              try {
                                setGiftUploadPct(5);
                                const url = await uploadVideoAsset(file, {
                                  authToken,
                                  maxBytes: 10 * 1024 * 1024,
                                  onProgress: (pct) => setGiftUploadPct(pct),
                                });
                                setGiftVideoUrl(url);
                                flash(true, 'Gift animation video uploaded!');
                              } catch (err) {
                                flash(false, err instanceof Error ? err.message : 'Video upload failed.');
                              } finally {
                                setGiftUploadPct(null);
                              }
                            }}
                          />
                        </label>
                        {giftVideoUrl && (
                          <div className="flex items-center gap-2 rounded-lg bg-slate-50 dark:bg-black/40 p-1.5 text-[10px] text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">Video ready: {giftVideoUrl}</span>
                          </div>
                        )}
                        {giftUploadPct !== null && (
                          <div className="space-y-1">
                            <div className="flex justify-between text-[10px] text-cyan-800 dark:text-cyan-200">
                              <span>Uploading asset...</span>
                              <span className="font-mono-tabular">{giftUploadPct}%</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                              <div
                                className="h-full bg-gradient-to-r from-cyan-400 to-amber-400 transition-all"
                                style={{ width: `${giftUploadPct}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={!giftName.trim()}
                          onClick={() =>
                            setGiftPreviewModal({
                              name: giftName.trim() || 'Gift Preview',
                              cost: Math.max(1, Number(giftCost || 100)),
                              category: giftCategory,
                              vipLevel: giftCategory === 'vip' ? Number(giftVipLevel || 1) : undefined,
                              minVipLevel: giftCategory === 'super' ? Number(giftSuperMinVip || 0) : undefined,
                              fullScreenAnimation: giftCategory === 'super' ? giftFullScreenAnim : undefined,
                              artworkUrl: giftArtworkUrl.trim() || undefined,
                              animationUrl: giftVideoUrl.trim() || undefined,
                              allowedUserUids: giftAllowedUsersInput
                                .split(/[\s,]+/)
                                .map((s) => s.trim())
                                .filter(Boolean),
                            })
                          }
                          className="rounded-xl border border-slate-300 dark:border-white/15 bg-slate-100 dark:bg-white/5 px-3.5 py-2.5 text-xs font-bold text-slate-800 dark:text-white hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-40"
                        >
                          Preview
                        </button>
                        <button
                          type="submit"
                          disabled={giftSaving || giftUploadPct !== null}
                          className="flex-1 rounded-xl bg-amber-500 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                        >
                          {giftSaving
                            ? 'Saving...'
                            : giftEditingId
                              ? 'Update Gift'
                              : giftCategory === 'vip'
                                ? `Publish VIP ${giftVipLevel} Gift`
                                : giftCategory === 'super'
                                  ? 'Publish Special Gift'
                                  : 'Save Gift to Catalog'}
                        </button>
                      </div>
                    </form>

                    <div className="space-y-2 lg:col-span-7">
                      {displayedGifts.length === 0 ? (
                        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-white/60 dark:bg-[#0D1526]/60 px-6 py-12 text-center">
                          <Crown className="mb-2 h-8 w-8 text-amber-500/70" />
                          <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                            {activeGiftMode === 'vip'
                              ? giftVipLevelFilter > 0
                                ? `No VIP ${giftVipLevelFilter} gifts created yet.`
                                : 'No VIP exclusive gifts created yet.'
                              : activeGiftMode === 'super'
                                ? 'No Special Gifts created yet.'
                                : 'No standard gifts found.'}
                          </p>
                          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            Use the form on the left to upload cover artwork, HD animation video, and publish immediately.
                          </p>
                        </div>
                      ) : (
                        displayedGifts.map((g) => {
                          const gCat = String(g.category || 'standard');
                          const allowedList = Array.isArray(g.allowedUserUids)
                            ? (g.allowedUserUids as unknown[]).map(String)
                            : [];
                          return (
                            <div
                              key={String(g.id)}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-3 text-xs"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                {g.artworkUrl ? (
                                  <img
                                    src={String(g.artworkUrl)}
                                    alt={String(g.name)}
                                    className="h-11 w-11 shrink-0 rounded-xl border border-slate-200 dark:border-white/10 object-cover"
                                  />
                                ) : (
                                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/5 text-amber-700 dark:text-amber-300">
                                    <Crown className="h-4 w-4" />
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-bold text-slate-900 dark:text-white">{String(g.name)}</span>
                                    <span className="font-mono text-amber-700 dark:text-amber-300">
                                      ({Number(g.cost).toLocaleString()} Coins)
                                    </span>
                                    {gCat === 'vip' && (
                                      <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[9.5px] font-black text-amber-800 dark:text-amber-200">
                                        VIP {Number(g.vipLevel ?? 1)}+
                                      </span>
                                    )}
                                    {gCat === 'super' && (
                                      <span className="rounded-full bg-fuchsia-500/20 px-2 py-0.5 text-[9.5px] font-black text-fuchsia-800 dark:text-fuchsia-200">
                                        SUPER GIFT{Number(g.minVipLevel ?? 0) > 0 ? ` · V${Number(g.minVipLevel)}+` : ''}
                                      </span>
                                    )}
                                    {gCat === 'ring' && (
                                      <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[9.5px] font-bold text-rose-800 dark:text-rose-200">
                                        Ring Gift
                                      </span>
                                    )}
                                    {Boolean(g.animationUrl) && (
                                      <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-[9.5px] font-bold text-cyan-800 dark:text-cyan-200">
                                        {gCat === 'super' && g.fullScreenAnimation !== false ? 'Full-Screen HD' : 'Video FX'}
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                                    {String(g.rarity)} · Return +{Number(g.randomCoinsMin ?? 0).toLocaleString()}–+
                                    {Number(g.randomCoinsMax ?? 0).toLocaleString()} · {Math.max(7000, Number(g.animationDurationMs ?? 7000))}ms ·{' '}
                                    <span className={g.active ? 'font-bold text-emerald-600 dark:text-emerald-400' : 'font-bold text-rose-600 dark:text-rose-400'}>
                                      {g.active ? 'Active' : 'Disabled'}
                                    </span>
                                    {allowedList.length > 0 && ` · Allowed IDs: ${allowedList.join(', ')}`}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setGiftPreviewModal({
                                      name: String(g.name || ''),
                                      cost: Number(g.cost ?? 0),
                                      category: gCat,
                                      vipLevel: gCat === 'vip' ? Number(g.vipLevel ?? 1) : undefined,
                                      minVipLevel: gCat === 'super' ? Number(g.minVipLevel ?? 0) : undefined,
                                      fullScreenAnimation: Boolean(g.fullScreenAnimation),
                                      artworkUrl: g.artworkUrl ? String(g.artworkUrl) : undefined,
                                      animationUrl: g.animationUrl ? String(g.animationUrl) : undefined,
                                      allowedUserUids: allowedList,
                                    })
                                  }
                                  className="rounded-lg bg-slate-100 dark:bg-white/10 px-2 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/20"
                                >
                                  Preview
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setGiftEditingId(String(g.id));
                                    setGiftName(String(g.name || ''));
                                    setGiftCost(String(Number(g.cost ?? 100)));
                                    setGiftCharm(String(Number(g.charmValue ?? g.cost ?? 100)));
                                    setGiftRarity(
                                      (['Standard', 'Signature', 'Mythic'].includes(String(g.rarity))
                                        ? g.rarity
                                        : 'Signature') as 'Standard' | 'Signature' | 'Mythic'
                                    );
                                    const editCat = (['standard', 'ring', 'vip', 'super'].includes(gCat)
                                      ? gCat
                                      : 'standard') as 'standard' | 'ring' | 'vip' | 'super';
                                    setGiftCategory(editCat);
                                    setGiftVipLevel(String(Number(g.vipLevel ?? 1)));
                                    setGiftSuperMinVip(String(Number(g.minVipLevel ?? 0)));
                                    setGiftFullScreenAnim(g.fullScreenAnimation !== false);
                                    setGiftAllowedUsersInput(allowedList.join(', '));
                                    setGiftReturnMin(String(Number(g.randomCoinsMin ?? 0)));
                                    setGiftReturnMax(String(Number(g.randomCoinsMax ?? 0)));
                                    setGiftArtworkUrl(g.artworkUrl ? String(g.artworkUrl) : '');
                                    setGiftVideoUrl(g.animationUrl ? String(g.animationUrl) : '');
                                    setGiftAnimDurationMs(String(Math.max(7000, Number(g.animationDurationMs ?? 7000))));
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/20 px-2.5 py-1 text-[11px] font-bold text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/30"
                                >
                                  <Edit3 className="h-3 w-3" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleGiftActive(String(g.id), !Boolean(g.active))}
                                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                                    g.active
                                      ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 hover:bg-amber-500/30'
                                      : 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/30'
                                  }`}
                                >
                                  {g.active ? 'Disable' : 'Enable'}
                                </button>
                                {confirmDeleteGiftId === String(g.id) ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteGift(String(g.id))}
                                      className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-black text-white hover:bg-rose-500"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteGiftId(null)}
                                      className="rounded-lg bg-slate-200 dark:bg-white/10 px-2 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteGiftId(String(g.id))}
                                    aria-label={`Delete ${String(g.name)}`}
                                    className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2 py-1 text-[11px] font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-500/25"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    <span>Delete</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Live Gift Preview Modal */}
                  {giftPreviewModal && (
                    <div
                      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
                      onClick={() => setGiftPreviewModal(null)}
                    >
                      <div
                        className="w-full max-w-md overflow-hidden rounded-3xl border border-amber-400/40 bg-[#0B1022] text-white shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                          <div className="flex items-center gap-2">
                            <Sparkles className="h-4 w-4 text-amber-400" />
                            <span className="text-sm font-black">Gift Preview</span>
                            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                              {giftPreviewModal.category === 'vip'
                                ? `VIP ${giftPreviewModal.vipLevel ?? 1}`
                                : giftPreviewModal.category === 'super'
                                  ? 'Special Gift'
                                  : giftPreviewModal.category}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setGiftPreviewModal(null)}
                            className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold hover:bg-white/20"
                          >
                            Close
                          </button>
                        </div>
                        <div className="p-4 space-y-3">
                          {giftPreviewModal.animationUrl ? (
                            <video
                              src={giftPreviewModal.animationUrl}
                              autoPlay
                              loop
                              muted
                              playsInline
                              controls
                              className="max-h-64 w-full rounded-2xl border border-white/10 bg-black object-contain"
                            />
                          ) : giftPreviewModal.artworkUrl ? (
                            <img
                              src={giftPreviewModal.artworkUrl}
                              alt={giftPreviewModal.name}
                              className="mx-auto h-44 w-44 rounded-2xl border border-amber-400/30 object-cover shadow-lg"
                            />
                          ) : (
                            <div className="flex h-36 items-center justify-center rounded-2xl border border-dashed border-white/15 text-xs text-slate-400">
                              No cover image or animation uploaded yet
                            </div>
                          )}
                          <div className="flex items-center justify-between rounded-2xl bg-white/5 px-3.5 py-2.5">
                            <div>
                              <div className="text-sm font-black text-white">{giftPreviewModal.name}</div>
                              <div className="text-[11px] text-slate-300">
                                {giftPreviewModal.fullScreenAnimation ? 'Full-Screen HD Animation · ' : ''}
                                {giftPreviewModal.allowedUserUids && giftPreviewModal.allowedUserUids.length > 0
                                  ? `Restricted to ${giftPreviewModal.allowedUserUids.length} user(s)`
                                  : giftPreviewModal.vipLevel
                                    ? `Requires Active VIP ${giftPreviewModal.vipLevel}+`
                                    : giftPreviewModal.minVipLevel
                                      ? `Requires Active VIP ${giftPreviewModal.minVipLevel}+`
                                      : 'Available to eligible senders'}
                              </div>
                            </div>
                            <span className="rounded-full bg-amber-500/20 px-3 py-1 font-mono text-xs font-black text-amber-300">
                              {giftPreviewModal.cost.toLocaleString()} C
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {catalogSubTab === 'packages' && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <form
                  onSubmit={handleCreatePackage}
                  className="space-y-3 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4 lg:col-span-5"
                >
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">Create Coin / VIP Package</h3>
                  <select
                    value={pkgType}
                    onChange={(e) => setPkgType(e.target.value as 'vip' | 'coins')}
                    className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="coins">Coin Package (INR)</option>
                    {isSuperAdmin && <option value="vip">VIP Subscription (INR · Super Admin Only)</option>}
                  </select>
                  <input
                    type="text"
                    required
                    value={pkgTitle}
                    onChange={(e) => setPkgTitle(e.target.value)}
                    placeholder={pkgType === 'vip' ? 'VIP Plan Name (e.g. 12 Months VIP)' : 'Coin Pack Label'}
                    className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="number"
                    min={1}
                    value={pkgPriceInr}
                    onChange={(e) => setPkgPriceInr(e.target.value)}
                    placeholder="Price INR"
                    className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  {pkgType === 'coins' ? (
                    <input
                      type="number"
                      min={1}
                      value={pkgValue}
                      onChange={(e) => setPkgValue(e.target.value)}
                      placeholder="Coins Amount"
                      className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  ) : (
                    <>
                      <input
                        type="number"
                        min={1}
                        value={pkgDays}
                        onChange={(e) => setPkgDays(e.target.value)}
                        placeholder="Duration Days (e.g. 30, 90, 180, 1825)"
                        className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                      />
                      <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                        Starting VIP is locked to <strong>VIP 1</strong> with 0 bonus points. Only price and duration are configurable.
                      </div>
                    </>
                  )}
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-cyan-500 py-2.5 text-xs font-black text-slate-950"
                  >
                    Save Package
                  </button>
                </form>
                <div className="space-y-3 lg:col-span-7 text-xs">
                  <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-3">
                    <div className="mb-2 font-bold text-amber-700 dark:text-amber-300">VIP Packages ({vipPkgs.length})</div>
                    {vipPkgs.map((p) => (
                      <div key={String(p.id)} className="flex justify-between py-1 border-b border-slate-200 dark:border-white/5 last:border-0">
                        <span>{String(p.name)} (VIP {Number(p.grantedVipLevel)} · {Number(p.durationDays)}d)</span>
                        <span className="font-mono text-emerald-700 dark:text-emerald-300">₹{Number(p.priceInr)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-3">
                    <div className="mb-2 font-bold text-cyan-700 dark:text-cyan-300">Coin Packages ({coinPkgs.length})</div>
                    {coinPkgs.map((p) => (
                      <div key={String(p.id)} className="flex justify-between py-1 border-b border-slate-200 dark:border-white/5 last:border-0">
                        <span>{String(p.label)} ({Number(p.coins).toLocaleString()} Coins)</span>
                        <span className="font-mono text-amber-700 dark:text-amber-300">₹{Number(p.priceInr)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {catalogSubTab === 'tasks' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <form
                    onSubmit={handleSaveTask}
                    className="space-y-3 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4 lg:col-span-5"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                        {taskEditingId ? 'Edit Daily Task' : 'Add Daily / Event Task'}
                      </h3>
                      {taskEditingId && (
                        <button
                          type="button"
                          onClick={resetTaskForm}
                          className="rounded-lg bg-slate-100 dark:bg-white/10 px-2 py-1 text-[10px] font-bold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                        >
                          Cancel Edit
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      required
                      value={taskTitle}
                      onChange={(e) => setTaskTitle(e.target.value)}
                      placeholder="Task Title (e.g. Daily Login)"
                      className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={taskSubtitle}
                      onChange={(e) => setTaskSubtitle(e.target.value)}
                      placeholder="Subtitle / Rule description"
                      className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={taskCategory}
                        onChange={(e) => setTaskCategory(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                      >
                        <option value="daily">Daily</option>
                        <option value="weekly">Weekly</option>
                        <option value="event">Event</option>
                      </select>
                      <select
                        value={taskActionType}
                        onChange={(e) => setTaskActionType(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                      >
                        <option value="checkin">Daily Check-In</option>
                        <option value="send_gift">Send Gift</option>
                        <option value="receive_gift">Receive Gift</option>
                        <option value="play_game">Play Multiplayer Game</option>
                        <option value="voice_time">Join Voice Room</option>
                        <option value="send_message">Send Room Message</option>
                        <option value="post_moment">Post Moment</option>
                        <option value="add_friend">Add Friend</option>
                        <option value="invite_friend">Invite Friend</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="mb-1 block text-[10px] text-slate-500 dark:text-slate-400">Target Count</label>
                        <input
                          type="number"
                          min={1}
                          value={taskTargetCount}
                          onChange={(e) => setTaskTargetCount(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] text-slate-500 dark:text-slate-400">Reward Coins</label>
                        <input
                          type="number"
                          min={1}
                          value={taskReward}
                          onChange={(e) => setTaskReward(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] text-slate-500 dark:text-slate-400">Sort Order</label>
                        <input
                          type="number"
                          value={taskSortOrder}
                          onChange={(e) => setTaskSortOrder(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-slate-800 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={taskActive}
                        onChange={(e) => setTaskActive(e.target.checked)}
                        className="rounded border-slate-200 dark:border-white/20"
                      />
                      <span>Task Active (Visible to users)</span>
                    </label>
                    <button
                      type="submit"
                      className="w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-black text-slate-950 hover:bg-emerald-400"
                    >
                      {taskEditingId ? 'Update Task' : 'Create Task'}
                    </button>
                  </form>

                  <div className="space-y-2 lg:col-span-7 text-xs">
                    {tasksList.map((t) => {
                      const isActiveTask = t.active !== false;
                      return (
                        <div
                          key={String(t.id)}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-3"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900 dark:text-white">{String(t.title)}</span>
                              <span className="rounded-full bg-purple-500/20 px-2 py-0.5 text-[9px] font-bold text-purple-800 dark:text-purple-200 uppercase">
                                {String(t.category || 'daily')}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${
                                  isActiveTask
                                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                }`}
                              >
                                {isActiveTask ? 'ACTIVE' : 'PAUSED'}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              {String(t.subtitle || '—')} · action: <span className="text-slate-700 dark:text-slate-300">{String(t.actionType)}</span> · target: {String(t.targetCount ?? 1)} · order #{String(t.sortOrder ?? 0)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="mr-1 font-mono font-bold text-amber-700 dark:text-amber-300">
                              +{Number(t.rewardCoins).toLocaleString()} Coins
                            </span>
                            <button
                              type="button"
                              onClick={() => handleToggleTaskActive(t)}
                              className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/5 px-2 py-1 text-[10px] font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10"
                            >
                              {isActiveTask ? 'Pause' : 'Enable'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditTask(t)}
                              aria-label="Edit task"
                              className="rounded-lg border border-cyan-400/40 bg-cyan-500/15 p-1.5 text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/25"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteTask(String(t.id))}
                              aria-label="Delete task"
                              className="rounded-lg border border-rose-400/40 bg-rose-500/15 p-1.5 text-rose-800 dark:text-rose-200 hover:bg-rose-500/25"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* User Daily Task Progress Control */}
                <div className="rounded-2xl border border-cyan-400/20 bg-white shadow-sm dark:bg-[#0D1526] p-4 space-y-3">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    User Task Progress Control
                  </h3>
                  <form
                    onSubmit={handleAdminUpdateTaskProgress}
                    className="grid grid-cols-1 gap-2 sm:grid-cols-5"
                  >
                    <input
                      type="text"
                      required
                      value={progUserId}
                      onChange={(e) => setProgUserId(e.target.value)}
                      placeholder="User Public ID or UID"
                      className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                    <select
                      value={progTaskId}
                      onChange={(e) => setProgTaskId(e.target.value)}
                      className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      {tasksList.map((t) => (
                        <option key={String(t.id)} value={String(t.id)}>
                          {String(t.title)} (target {String(t.targetCount ?? 1)})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      value={progValue}
                      onChange={(e) => setProgValue(e.target.value)}
                      placeholder="Progress"
                      className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                    <label className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 px-3 py-2 text-xs text-slate-800 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={progClaimed}
                        onChange={(e) => setProgClaimed(e.target.checked)}
                      />
                      <span>Claimed</span>
                    </label>
                    <button
                      type="submit"
                      className="rounded-xl bg-cyan-500 px-3 py-2 text-xs font-black text-slate-950 hover:bg-cyan-400"
                    >
                      Set Progress
                    </button>
                  </form>

                  {taskProgressList.length > 0 && (
                    <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/35">
                      <table className="w-full text-left text-[11px]">
                        <thead className="border-b border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400">
                          <tr>
                            <th className="px-3 py-2">User</th>
                            <th className="px-3 py-2">Task</th>
                            <th className="px-3 py-2">Progress</th>
                            <th className="px-3 py-2">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5 text-slate-800 dark:text-slate-200">
                          {taskProgressList.slice(0, 40).map((row, i) => (
                            <tr key={`${String(row.userUid)}-${String(row.taskId)}-${i}`}>
                              <td className="px-3 py-1.5 font-mono">
                                {String(row.userName || row.userPublicId || row.userUid)} ({String(row.userPublicId || row.userUid)})
                              </td>
                              <td className="px-3 py-1.5">{String(row.taskTitle || row.taskId)}</td>
                              <td className="px-3 py-1.5 font-mono">
                                {Number(row.progress ?? 0)} / {Number(row.targetCount ?? 1)}
                              </td>
                              <td className="px-3 py-1.5">
                                {row.claimed ? (
                                  <span className="text-emerald-700 dark:text-emerald-300 font-bold">Claimed</span>
                                ) : (
                                  <span className="text-amber-700 dark:text-amber-300">Open</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {catalogSubTab === 'backgrounds' && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <form
                  onSubmit={handleCreateBg}
                  className="space-y-3 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4 lg:col-span-5"
                >
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">Add Room Background</h3>
                  <input
                    type="text"
                    required
                    value={bgName}
                    onChange={(e) => setBgName(e.target.value)}
                    placeholder="Theme Name"
                    className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={bgGradient}
                    onChange={(e) => setBgGradient(e.target.value)}
                    placeholder="CSS linear-gradient(...)"
                    className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-purple-500 py-2.5 text-xs font-black text-white"
                  >
                    Save Background
                  </button>
                </form>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:col-span-7 text-xs">
                  {bgsList.map((b) => (
                    <div
                      key={String(b.id)}
                      className="rounded-xl border border-slate-200 dark:border-white/10 p-3 font-bold text-slate-900 dark:text-white"
                      style={{ background: String(b.gradient) }}
                    >
                      {String(b.name)}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {catalogSubTab === 'shop' && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <form
                  onSubmit={handleSaveShopItem}
                  className="space-y-3 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4 lg:col-span-5"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {shopEditingId ? 'Edit Shop Item' : 'Add Ring / Frame / Gear'}
                    </h3>
                    {shopEditingId && (
                      <button
                        type="button"
                        onClick={() => {
                          setShopEditingId(null);
                          setShopName('');
                          setShopDescription('');
                          setShopImageUrl('');
                        }}
                        className="text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="Item Name (e.g. Celestial Aurora Frame)"
                    className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <select
                    value={shopCategory}
                    onChange={(e) => setShopCategory(e.target.value as ShopCategory)}
                    className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="frame">Profile / Seat Frame</option>
                    <option value="ring">CP Bond Ring</option>
                    <option value="entry">Room Entry Effect</option>
                    <option value="seat-fx">Seat FX</option>
                    <option value="room-bubble">Room Chat Bubble</option>
                    <option value="private-bubble">Private Chat Bubble</option>
                    <option value="bubble">Legacy Chat Bubble</option>
                    <option value="room-theme">Room Background</option>
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <input
                        type="number"
                        min={shopCategory === 'ring' ? 600000 : 0}
                        max={shopCategory === 'ring' ? 5000000 : undefined}
                        value={shopPriceCoins}
                        onChange={(e) => setShopPriceCoins(e.target.value)}
                        placeholder={
                          shopCategory === 'ring'
                            ? 'Ring Price (600,000 – 5,000,000)'
                            : 'Price (Coins)'
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                      />
                      {shopCategory === 'ring' && (
                        <div className="mt-1 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                          Allowed Ring range: 600,000 – 5,000,000 Coins
                        </div>
                      )}
                    </div>
                    <input
                      type="number"
                      min={1}
                      value={shopDurationDays}
                      onChange={(e) => setShopDurationDays(e.target.value)}
                      placeholder="Days (blank = Permanent)"
                      className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <input
                    type="text"
                    value={shopDescription}
                    onChange={(e) => setShopDescription(e.target.value)}
                    placeholder="Short Description"
                    className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-slate-700 dark:text-slate-300">Accent Color</label>
                    <input
                      type="color"
                      value={shopPreviewColor}
                      onChange={(e) => setShopPreviewColor(e.target.value)}
                      className="h-7 w-10 cursor-pointer rounded border border-slate-200 dark:border-white/20 bg-transparent"
                    />
                    <label className="ml-auto inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-3 py-1.5 text-[11px] font-bold text-cyan-800 dark:text-cyan-200">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Upload Image</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          try {
                            flash(true, 'Uploading shop item image...');
                            const uploaded = await uploadImageAsset(f, {
                              authToken,
                              maxDim: 640,
                              quality: 0.86,
                              maxCompressedBytes: 550_000,
                            });
                            setShopImageUrl(uploaded);
                            flash(true, 'Shop item image uploaded cleanly.');
                          } catch (err) {
                            flash(false, err instanceof Error ? err.message : 'Failed to upload shop item image.');
                          }
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <input
                    type="text"
                    value={shopImageUrl}
                    onChange={(e) => setShopImageUrl(e.target.value)}
                    placeholder="Or paste image URL / data URI"
                    className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={shopActive}
                      onChange={(e) => setShopActive(e.target.checked)}
                    />
                    <span>Active in Shop</span>
                  </label>
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-teal-400 py-2.5 text-xs font-black text-slate-950"
                  >
                    {shopEditingId ? 'Update Shop Item' : 'Publish Shop Item'}
                  </button>
                </form>

                <div className="space-y-2 lg:col-span-7 text-xs">
                  {shopItemsAdminList.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-3"
                    >
                      <div className="flex items-center gap-3">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            className="h-10 w-10 rounded-xl border border-slate-200 dark:border-white/15 object-contain"
                          />
                        ) : (
                          <div
                            className="h-10 w-10 rounded-xl border border-slate-200 dark:border-white/15"
                            style={{ backgroundColor: item.previewColor }}
                          />
                        )}
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            {item.name}{' '}
                            <span className="text-[10px] text-cyan-700 dark:text-cyan-300 uppercase">[{item.category}]</span>
                          </div>
                          <div className="font-mono text-[11px] text-amber-700 dark:text-amber-300">
                            {item.priceCoins.toLocaleString()} Coins ·{' '}
                            {item.durationDays ? `${item.durationDays}d` : 'Permanent'} ·{' '}
                            <span className={item.active === false ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-700 dark:text-emerald-300'}>
                              {item.active === false ? 'Inactive' : 'Active'}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setShopEditingId(item.id);
                            setShopName(item.name);
                            setShopCategory(item.category);
                            setShopPriceCoins(String(item.priceCoins));
                            setShopDurationDays(item.durationDays ? String(item.durationDays) : '');
                            setShopDescription(item.description || '');
                            setShopPreviewColor(item.previewColor || '#22D3EE');
                            setShopImageUrl(item.imageUrl || '');
                            setShopActive(item.active !== false);
                          }}
                          className="rounded-lg bg-slate-100 dark:bg-white/10 px-2.5 py-1 text-[11px] font-bold text-slate-900 dark:text-white"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleShopItemActive(item)}
                          className="rounded-lg bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-800 dark:text-amber-200"
                        >
                          {item.active === false ? 'Activate' : 'Hide'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteShopItem(item)}
                          className="rounded-lg bg-rose-500/20 px-2 py-1 text-[11px] font-bold text-rose-700 dark:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {catalogSubTab === 'rings' && (() => {
              const adminRings = shopItemsAdminList.filter((i) => i.category === 'ring');
              const selectedRingObj = adminRings.find((r) => r.id === ringDistRingId) ?? adminRings[0];
              const qRingUser = ringDistUserSearch.trim().toLowerCase();
              const filteredRingUsers = usersList
                .filter((u) => {
                  if (!qRingUser) return true;
                  return (
                    u.publicId.toLowerCase().includes(qRingUser) ||
                    (u.name || '').toLowerCase().includes(qRingUser) ||
                    (u.email || '').toLowerCase().includes(qRingUser)
                  );
                })
                .slice(0, 24);
              return (
                <div className="space-y-4">
                  {/* Section 1: Per-Ring Distribution Channel Controls */}
                  <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                          Ring Availability &amp; Distribution Channels
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Control where each ring is available: Coin Shop Purchase, Send as Gift, Event Reward, or Free Admin Reward.
                        </p>
                      </div>
                      <span className="font-mono-tabular text-xs font-bold text-cyan-700 dark:text-cyan-300">
                        {adminRings.length} Ring(s)
                      </span>
                    </div>

                    {adminRings.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                        No rings found in catalog yet. Add a ring under &ldquo;Rings &amp; Frames Shop&rdquo;.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                        {adminRings.map((ring) => {
                          const ch: RingDistributionChannels = {
                            coinPurchase: ring.distributionChannels?.coinPurchase !== false,
                            giftSend: Boolean(ring.distributionChannels?.giftSend),
                            eventReward: Boolean(ring.distributionChannels?.eventReward),
                            freeAdminReward: ring.distributionChannels?.freeAdminReward !== false,
                          };
                          const isBusy = ringChannelSavingId === ring.id;
                          return (
                            <div
                              key={ring.id}
                              className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/35 p-3"
                            >
                              <div className="mb-2.5 flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="truncate text-xs font-bold text-slate-900 dark:text-white">
                                    #{ring.ringNumber ?? 1} · {ring.name}
                                  </div>
                                  <div className="font-mono-tabular text-[10px] text-amber-700 dark:text-amber-300">
                                    {ring.priceCoins.toLocaleString()} Coins
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setRingDistRingId(ring.id)}
                                  className="rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-2.5 py-1 text-[10px] font-bold text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/25"
                                >
                                  Select to Send
                                </button>
                              </div>
                              <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
                                {(
                                  [
                                    { key: 'coinPurchase', label: 'Coin Shop Buy' },
                                    { key: 'giftSend', label: 'Send as Gift' },
                                    { key: 'eventReward', label: 'Event Reward' },
                                    { key: 'freeAdminReward', label: 'Free Admin Reward' },
                                  ] as const
                                ).map((opt) => {
                                  const on = ch[opt.key];
                                  return (
                                    <button
                                      key={opt.key}
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleToggleRingChannel(ring, opt.key)}
                                      className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 font-semibold transition ${
                                        on
                                          ? 'border-emerald-400/45 bg-emerald-500/20 text-emerald-800 dark:text-emerald-200'
                                          : 'border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-slate-400'
                                      } disabled:opacity-50`}
                                    >
                                      <span>{opt.label}</span>
                                      <span>{on ? 'ON' : 'OFF'}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Section 2: Batch Distribute Rings + History */}
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <form
                      onSubmit={handleDistributeRings}
                      className="space-y-3 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4 lg:col-span-5"
                    >
                      <div>
                        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                          Distribute Ring to Users (0 Coins)
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Batch grant rings to 1 or multiple players without coin deduction. Sends an official receipt to each recipient inbox.
                        </p>
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          Select Ring
                        </label>
                        <select
                          value={selectedRingObj?.id || ringDistRingId}
                          onChange={(e) => setRingDistRingId(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                        >
                          {adminRings.map((r) => (
                            <option key={r.id} value={r.id}>
                              #{r.ringNumber ?? 1} · {r.name} ({r.priceCoins.toLocaleString()} Coins)
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                            Channel
                          </label>
                          <select
                            value={ringDistChannel}
                            onChange={(e) =>
                              setRingDistChannel(
                                e.target.value as 'free_admin_reward' | 'event_reward' | 'gift_send'
                              )
                            }
                            className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                          >
                            <option value="free_admin_reward">Free Admin Reward</option>
                            <option value="event_reward">Event Reward</option>
                            <option value="gift_send">Official Admin Gift</option>
                          </select>
                        </div>

                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                            Validity Duration
                          </label>
                          <select
                            value={ringDistValidity}
                            onChange={(e) =>
                              setRingDistValidity(
                                e.target.value as '1d' | '3d' | '7d' | '15d' | '30d' | 'permanent'
                              )
                            }
                            className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                          >
                            <option value="1d">1 Day</option>
                            <option value="3d">3 Days</option>
                            <option value="7d">7 Days</option>
                            <option value="15d">15 Days</option>
                            <option value="30d">30 Days</option>
                            <option value="permanent">Permanent</option>
                          </select>
                        </div>
                      </div>

                      {ringDistChannel === 'event_reward' && (
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                            Linked Event
                          </label>
                          <select
                            value={ringDistEventId}
                            onChange={(e) => setRingDistEventId(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                          >
                            {eventsList.length === 0 ? (
                              <option value="">No events available</option>
                            ) : (
                              eventsList.map((ev) => (
                                <option key={String(ev.id)} value={String(ev.id)}>
                                  {String(ev.title || ev.id)}
                                </option>
                              ))
                            )}
                          </select>
                        </div>
                      )}

                      <div>
                        <div className="mb-1 flex items-center justify-between text-[11px]">
                          <span className="font-bold text-slate-700 dark:text-slate-300">
                            Select Recipients ({ringDistSelectedUids.length} picked)
                          </span>
                          {ringDistSelectedUids.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setRingDistSelectedUids([])}
                              className="text-[10px] font-bold text-rose-700 dark:text-rose-300 hover:underline"
                            >
                              Clear Selected
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          value={ringDistUserSearch}
                          onChange={(e) => setRingDistUserSearch(e.target.value)}
                          placeholder="Search player name or Public ID..."
                          className="mb-2 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                        />
                        <div className="zayro-scroll max-h-36 space-y-1 overflow-y-auto rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 p-2">
                          {filteredRingUsers.length === 0 ? (
                            <p className="py-2 text-center text-[11px] text-slate-500">
                              No matching users loaded. Enter Public IDs below.
                            </p>
                          ) : (
                            filteredRingUsers.map((u) => {
                              const picked = ringDistSelectedUids.includes(u.publicId);
                              return (
                                <button
                                  key={u.uid}
                                  type="button"
                                  onClick={() =>
                                    setRingDistSelectedUids((prev) =>
                                      prev.includes(u.publicId)
                                        ? prev.filter((id) => id !== u.publicId)
                                        : [...prev, u.publicId]
                                    )
                                  }
                                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11px] transition ${
                                    picked
                                      ? 'border border-cyan-400/50 bg-cyan-500/20 text-slate-900 dark:text-white'
                                      : 'border border-transparent bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'
                                  }`}
                                >
                                  <span className="truncate font-semibold">{u.name}</span>
                                  <span className="font-mono-tabular text-[10px] text-cyan-700 dark:text-cyan-300">
                                    {u.publicId} {picked ? '✓' : '+'}
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          Or Paste Public User IDs (comma / space separated)
                        </label>
                        <input
                          type="text"
                          value={ringDistTargetInput}
                          onChange={(e) => setRingDistTargetInput(e.target.value)}
                          placeholder="e.g. 100001, 100002, 100005"
                          className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 font-mono text-xs text-slate-900 dark:text-white"
                        />
                      </div>

                      <input
                        type="text"
                        maxLength={200}
                        value={ringDistNote}
                        onChange={(e) => setRingDistNote(e.target.value)}
                        placeholder="Official note / reason (optional)"
                        className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                      />

                      <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={ringDistEquipNow}
                          onChange={(e) => setRingDistEquipNow(e.target.checked)}
                        />
                        <span>Equip Ring Immediately for Recipients</span>
                      </label>

                      <button
                        type="submit"
                        disabled={ringDistSubmitting}
                        className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-teal-400 py-2.5 text-xs font-black text-slate-950 disabled:opacity-50"
                      >
                        {ringDistSubmitting ? 'Delivering Rings...' : 'Distribute Ring Batch'}
                      </button>
                    </form>

                    <div className="space-y-2.5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4 lg:col-span-7">
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                            Ring Distribution History
                          </h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Audit log of official ring deliveries with one-click revoke.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void loadCatalog()}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/5 px-2.5 py-1 text-[11px] font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Refresh
                        </button>
                      </div>

                      {ringDistributions.length === 0 ? (
                        <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                          No ring distributions recorded yet.
                        </div>
                      ) : (
                        <div className="zayro-scroll max-h-[540px] space-y-2 overflow-y-auto pr-1 text-xs">
                          {ringDistributions.map((dist) => {
                            const statusVal = dist.effectiveStatus || dist.status || 'active';
                            const isActive = statusVal === 'active';
                            return (
                              <div
                                key={dist.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/35 p-3"
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-bold text-slate-900 dark:text-white">
                                      #{dist.ringNumber} · {dist.ringName}
                                    </span>
                                    <span
                                      className={`rounded-md px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase ${
                                        statusVal === 'active'
                                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                          : statusVal === 'revoked'
                                            ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                            : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                      }`}
                                    >
                                      {statusVal}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-700 dark:text-slate-300">
                                    To <span className="font-semibold text-cyan-700 dark:text-cyan-300">{dist.recipientName || dist.recipientPublicId}</span>{' '}
                                    <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                                      ({dist.recipientPublicId || dist.recipientUid})
                                    </span>{' '}
                                    · Channel: <span className="text-amber-800 dark:text-amber-200">{dist.channel}</span>
                                    {dist.eventTitle ? ` (${dist.eventTitle})` : ''}
                                  </div>
                                  <div className="font-mono-tabular text-[10px] text-slate-500 dark:text-slate-400">
                                    Ref {dist.id} ·{' '}
                                    {dist.validityDays ? `${dist.validityDays}d` : 'Permanent'} · 0 Coins · By {dist.sentByName || 'Admin'} ·{' '}
                                    {new Date(dist.createdAt).toLocaleString()}
                                  </div>
                                </div>
                                {isActive && (
                                  <button
                                    type="button"
                                    onClick={() => handleRevokeRingDistribution(dist.id)}
                                    className="rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 py-1.5 text-[11px] font-bold text-rose-800 dark:text-rose-200 hover:bg-rose-500 hover:text-white"
                                  >
                                    Revoke
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {catalogSubTab === 'custom-gifts' && (
              <div className="space-y-3">
                {customGiftsQueue.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    No custom gift submissions in the queue.
                  </div>
                ) : (
                  customGiftsQueue.map((cg) => {
                    const gid = String(cg.id);
                    const ov = customGiftOverrides[gid] || {};
                    const statusStr = String(cg.status || 'pending');
                    return (
                      <div
                        key={gid}
                        className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4 text-xs"
                      >
                        <div className="flex items-center gap-3">
                          {cg.animationVideoUrl ? (
                            <video
                              src={String(cg.animationVideoUrl)}
                              autoPlay
                              loop
                              muted
                              playsInline
                              className="h-14 w-14 rounded-xl object-cover"
                            />
                          ) : cg.artworkUrl ? (
                            <img
                              src={String(cg.artworkUrl)}
                              alt={String(cg.name)}
                              className="h-14 w-14 rounded-xl object-contain"
                            />
                          ) : (
                            <div
                              className="flex h-14 w-14 items-center justify-center rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40"
                              style={{ borderColor: String(cg.primaryColor || '#F43F5E') }}
                            >
                              <Crown className="h-6 w-6" style={{ color: String(cg.primaryColor || '#F43F5E') }} />
                            </div>
                          )}
                          <div>
                            <div className="font-bold text-slate-900 dark:text-white">
                              {String(cg.name)}{' '}
                              <span
                                className={`ml-1 rounded-full px-2 py-0.5 text-[10px] uppercase ${
                                  statusStr === 'approved'
                                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                    : statusStr === 'rejected'
                                      ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                      : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                {statusStr}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              Creator: {String(cg.creatorName || cg.creatorUid)} · Cost: {Number(cg.cost).toLocaleString()} Coins · Charm: +{Number(cg.charmValue).toLocaleString()}
                            </div>
                            {Boolean(cg.description) && (
                              <div className="text-[11px] text-slate-700 dark:text-slate-300">{String(cg.description)}</div>
                            )}
                          </div>
                        </div>

                        {statusStr === 'pending' && canApprove && (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="number"
                              min={1}
                              value={ov.cost ?? String(cg.cost)}
                              onChange={(e) =>
                                setCustomGiftOverrides((prev) => ({
                                  ...prev,
                                  [gid]: { ...prev[gid], cost: e.target.value },
                                }))
                              }
                              placeholder="Coins"
                              className="w-24 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-2 py-1 text-[11px] text-amber-700 dark:text-amber-300"
                            />
                            <input
                              type="number"
                              min={1}
                              value={ov.charmValue ?? String(cg.charmValue)}
                              onChange={(e) =>
                                setCustomGiftOverrides((prev) => ({
                                  ...prev,
                                  [gid]: { ...prev[gid], charmValue: e.target.value },
                                }))
                              }
                              placeholder="Charm"
                              className="w-24 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-2 py-1 text-[11px] text-rose-700 dark:text-rose-300"
                            />
                            <input
                              type="text"
                              value={ov.reviewNote ?? ''}
                              onChange={(e) =>
                                setCustomGiftOverrides((prev) => ({
                                  ...prev,
                                  [gid]: { ...prev[gid], reviewNote: e.target.value },
                                }))
                              }
                              placeholder="Review note..."
                              className="w-36 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-2 py-1 text-[11px] text-slate-900 dark:text-white"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                handleApproveCustomGift(gid, Number(cg.cost || 100), Number(cg.charmValue || 100))
                              }
                              className="rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-black text-slate-950"
                            >
                              Approve &amp; Publish
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRejectCustomGift(gid)}
                              className="rounded-lg bg-rose-500/20 px-3 py-1.5 text-[11px] font-bold text-rose-800 dark:text-rose-200"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {catalogSubTab === 'animations' && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <form
                  onSubmit={handleCreateProfileAnimation}
                  className="space-y-3 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4 lg:col-span-5"
                >
                  <div className="flex items-center gap-2">
                    <Film className="h-4 w-4 text-cyan-700 dark:text-cyan-300" />
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      Add Profile Hero Video Animation
                    </h3>
                  </div>
                  <input
                    type="text"
                    required
                    value={animName}
                    onChange={(e) => setAnimName(e.target.value)}
                    placeholder="Animation Name (e.g. Celestial Firework)"
                    className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <div className="space-y-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 p-2.5">
                    <div className="text-[10.5px] font-bold text-slate-800 dark:text-slate-200">
                      Video Asset (MP4 / WebM)
                    </div>
                    <input
                      type="text"
                      value={animVideoUrl}
                      onChange={(e) => setAnimVideoUrl(e.target.value)}
                      placeholder="Video URL or upload below"
                      className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-2.5 py-1.5 text-[11px] text-slate-900 dark:text-white"
                    />
                    <label className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-3 py-2 text-[11px] font-bold text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/25">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{animUploading ? 'Uploading...' : 'Upload Animation Video'}</span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          try {
                            setAnimUploading(true);
                            const url = await uploadVideoAsset(file, { authToken, maxBytes: 12 * 1024 * 1024 });
                            setAnimVideoUrl(url);
                            flash(true, 'Animation video uploaded!');
                          } catch (err) {
                            flash(false, err instanceof Error ? err.message : 'Video upload failed.');
                          } finally {
                            setAnimUploading(false);
                          }
                        }}
                      />
                    </label>
                  </div>
                  <div className="space-y-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 p-2.5">
                    <div className="text-[10.5px] font-bold text-slate-800 dark:text-slate-200">
                      Thumbnail Image (Optional)
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={animThumbUrl}
                        onChange={(e) => setAnimThumbUrl(e.target.value)}
                        placeholder="Thumbnail URL (optional)"
                        className="flex-1 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-2.5 py-1.5 text-[11px] text-slate-900 dark:text-white"
                      />
                      <label className="cursor-pointer rounded-lg border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/5 px-2.5 py-1.5 text-[11px] font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10">
                        Upload
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            try {
                              const url = await uploadImageAsset(file, { authToken, maxDim: 512 });
                              setAnimThumbUrl(url);
                              flash(true, 'Thumbnail uploaded!');
                            } catch (err) {
                              flash(false, err instanceof Error ? err.message : 'Thumbnail upload failed.');
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                        Unlock via Gift (Optional)
                      </label>
                      <select
                        value={animLinkedGiftId}
                        onChange={(e) => setAnimLinkedGiftId(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                      >
                        <option value="">None (Admin Unlock)</option>
                        {giftsList.map((g) => (
                          <option key={String(g.id)} value={String(g.id)}>
                            {String(g.name)} ({Number(g.cost).toLocaleString()} C)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                        Duration Days (Blank = Perm)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={animDurationDays}
                        onChange={(e) => setAnimDurationDays(e.target.value)}
                        placeholder="e.g. 30"
                        className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={animSaving || animUploading}
                    className="w-full rounded-xl bg-cyan-500 py-2.5 text-xs font-black text-slate-950 disabled:opacity-50"
                  >
                    {animSaving ? 'Saving...' : 'Publish Profile Animation'}
                  </button>
                </form>

                <div className="space-y-2 lg:col-span-7">
                  {animationsList.length === 0 ? (
                    <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      No profile animations configured yet.
                    </div>
                  ) : (
                    animationsList.map((anim) => (
                      <div
                        key={anim.id}
                        className="space-y-2.5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-3.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <video
                              src={anim.videoUrl}
                              poster={anim.thumbnailUrl || undefined}
                              autoPlay
                              loop
                              muted
                              playsInline
                              className="h-14 w-24 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 object-cover"
                            />
                            <div>
                              <div className="font-bold text-slate-900 dark:text-white">{anim.name}</div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {anim.linkedGiftId ? `Linked Gift: ${anim.linkedGiftId}` : 'Admin Unlock'} ·{' '}
                                {anim.durationDays ? `${anim.durationDays}d` : 'Permanent'}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteProfileAnimation(anim.id)}
                            className="rounded-lg bg-rose-500/20 p-2 text-rose-700 dark:text-rose-300 hover:bg-rose-500/35"
                            title="Delete Animation"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 dark:border-white/10 pt-2">
                          <input
                            type="text"
                            value={animUnlockUidById[anim.id] || ''}
                            onChange={(e) =>
                              setAnimUnlockUidById((prev) => ({ ...prev, [anim.id]: e.target.value }))
                            }
                            placeholder="Target Public ID or UID"
                            className="flex-1 min-w-[140px] rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-2.5 py-1.5 text-[11px] text-slate-900 dark:text-white"
                          />
                          <input
                            type="number"
                            min={1}
                            value={animUnlockDaysById[anim.id] || ''}
                            onChange={(e) =>
                              setAnimUnlockDaysById((prev) => ({ ...prev, [anim.id]: e.target.value }))
                            }
                            placeholder="Days (opt)"
                            className="w-24 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-2.5 py-1.5 text-[11px] text-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() => handleUnlockAnimationForUser(anim.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-black text-slate-950 hover:bg-amber-400"
                          >
                            <Sparkles className="h-3 w-3" />
                            Unlock for User
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {catalogSubTab === 'emotes' && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <form
                  onSubmit={handleCreateEmote}
                  className="space-y-3 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4 lg:col-span-5"
                >
                  <div className="flex items-center gap-2">
                    <Smile className="h-4 w-4 text-amber-700 dark:text-amber-300" />
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      Add Voice Room Sticker / Emote
                    </h3>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={emoteKind}
                      onChange={(e) => setEmoteKind(e.target.value === 'sticker' ? 'sticker' : 'emote')}
                      className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="emote">Voice Emote</option>
                      <option value="sticker">Chat Sticker</option>
                    </select>
                    <select
                      value={emoteMotion}
                      onChange={(e) => setEmoteMotion(e.target.value as EmoteMotion)}
                      className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="bounce">Motion: Bounce</option>
                      <option value="sway">Motion: Sway</option>
                      <option value="shake">Motion: Shake</option>
                      <option value="pulse">Motion: Pulse</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    required
                    value={emoteName}
                    onChange={(e) => setEmoteName(e.target.value)}
                    placeholder="Emote / Sticker Name"
                    className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <div className="space-y-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 p-2.5">
                    <input
                      type="text"
                      value={emoteImageUrl}
                      onChange={(e) => setEmoteImageUrl(e.target.value)}
                      placeholder="Image URL or upload PNG/WebP/GIF below"
                      className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-2.5 py-1.5 text-[11px] text-slate-900 dark:text-white"
                    />
                    <label className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/15 px-3 py-2 text-[11px] font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-500/25">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{emoteUploading ? 'Uploading...' : 'Upload Sticker / Emote Image'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          try {
                            setEmoteUploading(true);
                            const url = await uploadImageAsset(file, { authToken, maxDim: 512 });
                            setEmoteImageUrl(url);
                            flash(true, 'Image uploaded!');
                          } catch (err) {
                            flash(false, err instanceof Error ? err.message : 'Image upload failed.');
                          } finally {
                            setEmoteUploading(false);
                          }
                        }}
                      />
                    </label>
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">Sort Order</label>
                    <input
                      type="number"
                      value={emoteSortOrder}
                      onChange={(e) => setEmoteSortOrder(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={emoteSaving || emoteUploading}
                    className="w-full rounded-xl bg-amber-500 py-2.5 text-xs font-black text-slate-950 disabled:opacity-50"
                  >
                    {emoteSaving ? 'Saving...' : 'Save Sticker / Emote'}
                  </button>
                </form>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:col-span-7 content-start">
                  {emotesList.length === 0 ? (
                    <div className="col-span-full rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      No custom emotes or stickers yet.
                    </div>
                  ) : (
                    emotesList.map((em) => (
                      <div
                        key={em.id}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-3 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <img
                            src={em.imageUrl}
                            alt={em.name}
                            className="h-11 w-11 shrink-0 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 object-contain p-1"
                          />
                          <div className="min-w-0">
                            <div className="truncate font-bold text-slate-900 dark:text-white">{em.name}</div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase">
                              {em.kind} · {em.motion} · #{em.sortOrder ?? 100}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteEmote(em.id)}
                          className="rounded-lg bg-rose-500/20 p-2 text-rose-700 dark:text-rose-300 hover:bg-rose-500/35"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {catalogSubTab === 'gift-history' && (
              <div className="space-y-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4 text-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Gift className="h-4 w-4 text-rose-700 dark:text-rose-300" />
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      Global Gift Transaction Ledger ({adminGiftHistory.length})
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadCatalog()}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/5 px-2.5 py-1 text-[11px] font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Refresh
                  </button>
                </div>
                {adminGiftHistory.length === 0 ? (
                  <p className="py-6 text-center text-slate-500 dark:text-slate-400">No gift transactions recorded yet.</p>
                ) : (
                  <div className="max-h-[520px] space-y-1.5 overflow-y-auto pr-1">
                    {adminGiftHistory.map((gh) => (
                      <div
                        key={gh.txId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/35 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-white">
                            <span className="text-cyan-700 dark:text-cyan-300">{gh.senderPublicId || gh.senderUid}</span>
                            {' → '}
                            <span className="text-pink-300">{gh.recipientPublicId || gh.recipientUid}</span>
                            {' · '}
                            {gh.giftName} ×{gh.quantity}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {gh.roomId ? `Room: ${gh.roomId} · ` : 'Direct Gift · '}
                            {new Date(gh.createdAt).toLocaleString()}
                          </div>
                        </div>
                        <div className="text-right font-mono">
                          <div className="font-bold text-amber-700 dark:text-amber-300">
                            {formatCompactNumber(gh.coinsSpent)} C
                          </div>
                          <div className="text-[10px] text-rose-700 dark:text-rose-300">
                            +{formatCompactNumber(gh.charmAwarded)} Charm
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* DEDICATED OG BABA OFFICIAL BROADCAST & VELOCITY OFFICIAL MOMENTS ID */}
        {tab === 'og_baba' && (canApprove || isContentGiftAdmin) && (
          <div className="space-y-8">
            {canApprove && (
            <div className="space-y-6">
            {/* OG BABA Identity Header Card */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 via-violet-50 to-white p-5 shadow-md dark:border-amber-400/35 dark:from-[#19152C] dark:via-[#171936] dark:to-[#0D111D] dark:shadow-xl">
              <div className="flex items-center gap-4">
                <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full border-2 border-amber-400 bg-white shadow-[0_0_20px_rgba(251,191,36,0.25)] dark:bg-slate-900 dark:shadow-[0_0_24px_rgba(251,191,36,0.3)]">
                  <img
                    src={ogBabaPhotoUrl || '/assets/cutouts/og_coin.png'}
                    alt="OG BABA"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-lg font-black text-slate-900 dark:text-white">OG BABA</h2>
                    <span className="text-xs font-bold text-amber-700 dark:text-amber-300">Official Broadcast Account</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                    Permanently pinned at the top of every user&apos;s Chat · Reaches{' '}
                    <span className="font-mono-tabular font-bold text-slate-900 dark:text-white">
                      {formatCompactNumber(ogBabaTotalUsers)}
                    </span>{' '}
                    registered users (online &amp; offline)
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isSuperAdmin ? (
                  <label
                    className={`inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-black transition ${
                      ogBabaSaving
                        ? 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                        : 'bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 hover:brightness-105'
                    }`}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{ogBabaSaving ? 'Updating DP...' : 'Change OG BABA DP'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      disabled={ogBabaSaving}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) void handleUploadOgBabaAvatar(file);
                      }}
                      className="hidden"
                    />
                  </label>
                ) : (
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    OG BABA DP updates are Super Admin only
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void loadOgBabaBroadcasts()}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Broadcast Composer + Live Chat Preview */}
              <div className="space-y-4 lg:col-span-6">
                <form
                  onSubmit={handleSendOgBabaBroadcast}
                  className="space-y-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        Compose OG BABA Broadcast
                      </h3>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400">
                        Sent strictly under OG BABA&apos;s official identity — never your personal account.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOgBabaPreviewOpen((prev) => !prev)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-cyan-400/45 bg-cyan-50 px-3 py-1.5 text-xs font-bold text-cyan-800 hover:bg-cyan-100 dark:border-cyan-400/35 dark:bg-cyan-500/10 dark:text-cyan-200 dark:hover:bg-cyan-500/20"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>{ogBabaPreviewOpen ? 'Hide Preview' : 'Preview'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        Headline (optional)
                      </label>
                      <input
                        type="text"
                        maxLength={140}
                        value={ogBabaBroadcastTitle}
                        onChange={(e) => setOgBabaBroadcastTitle(e.target.value)}
                        placeholder="e.g. Weekend PK Festival Live Now!"
                        className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#090E1C] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        Category
                      </label>
                      <select
                        value={ogBabaBroadcastType}
                        onChange={(e) =>
                          setOgBabaBroadcastType(
                            e.target.value as 'broadcast' | 'announcement' | 'event' | 'system'
                          )
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#090E1C] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white focus:border-amber-400/60 focus:outline-none"
                      >
                        <option value="broadcast">Official Broadcast</option>
                        <option value="announcement">Announcement</option>
                        <option value="event">Event Update</option>
                        <option value="system">System Notice</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <label className="font-semibold text-slate-700 dark:text-slate-300">Broadcast Message</label>
                      <span className="font-mono-tabular text-slate-600 dark:text-slate-400">
                        {ogBabaBroadcastBody.length} / 1500
                      </span>
                    </div>
                    <textarea
                      rows={5}
                      required
                      maxLength={1500}
                      value={ogBabaBroadcastBody}
                      onChange={(e) => setOgBabaBroadcastBody(e.target.value)}
                      placeholder="Write the official message to deliver to all registered users inside OG BABA chat..."
                      className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#090E1C] px-3.5 py-2.5 text-xs leading-relaxed text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
                    />
                  </div>

                  {/* Live Preview */}
                  {ogBabaPreviewOpen && (
                    <div className="rounded-2xl border border-amber-300 bg-gradient-to-b from-amber-50/90 to-violet-50/80 p-4 dark:border-amber-400/25 dark:from-[#19152C] dark:to-[#0D111D]">
                      <div className="mb-2.5 flex items-center justify-between text-[11px] text-amber-800 dark:text-amber-200/90">
                        <span className="font-bold">Live User Chat Preview</span>
                        <span className="text-slate-600 dark:text-slate-400">📌 Pinned at top of Chat</span>
                      </div>
                      <div className="flex items-start gap-3">
                        <img
                          src={ogBabaPhotoUrl || '/assets/cutouts/og_coin.png'}
                          alt="OG BABA"
                          referrerPolicy="no-referrer"
                          className="h-10 w-10 shrink-0 rounded-full border border-amber-400/70 object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-black text-amber-700 dark:text-amber-300">OG BABA</span>
                            <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">Verified Official</span>
                            <span className="text-[10px] text-slate-600 dark:text-slate-400">· Just now</span>
                          </div>
                          <div className="mt-1.5 rounded-2xl rounded-tl-sm border border-amber-200 bg-white px-3.5 py-2.5 text-xs whitespace-pre-wrap text-slate-900 shadow-xs dark:border-amber-400/25 dark:bg-[#1E1938] dark:text-slate-100">
                            {ogBabaBroadcastTitle.trim() &&
                            ogBabaBroadcastTitle.trim() !== ogBabaBroadcastBody.trim() &&
                            ogBabaBroadcastTitle.trim() !== 'Official Announcement' ? (
                              <>
                                <div className="mb-1 font-bold text-amber-800 dark:text-amber-200">
                                  📢 {ogBabaBroadcastTitle.trim()}
                                </div>
                                <div>
                                  {ogBabaBroadcastBody.trim() ||
                                    'Type your broadcast message above to preview it here.'}
                                </div>
                              </>
                            ) : (
                              ogBabaBroadcastBody.trim() ||
                              'Type your broadcast message above to preview it here.'
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={ogBabaSending || !ogBabaBroadcastBody.trim()}
                    className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400 px-4 py-3 text-xs font-black text-slate-950 shadow-lg transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    <span>
                      {ogBabaSending ? 'Sending OG BABA Broadcast...' : 'Send Broadcast'}
                    </span>
                  </button>
                </form>
              </div>

              {/* Broadcast History with Date & Time */}
              <div className="space-y-3 lg:col-span-6">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Broadcast History ({ogBabaHistory.length})
                  </h3>
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">
                    Delivered to online &amp; offline users
                  </span>
                </div>

                {ogBabaHistory.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-8 text-center text-xs text-slate-600 dark:text-slate-400">
                    No OG BABA broadcasts sent yet.
                  </div>
                ) : (
                  <div className="max-h-[560px] space-y-2.5 overflow-y-auto pr-1">
                    {ogBabaHistory.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-amber-700 dark:text-amber-300">OG BABA</span>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize text-cyan-700 dark:text-cyan-300">{item.type}</span>
                          </div>
                          <span className="font-mono-tabular text-slate-700 dark:text-slate-300">
                            {new Date(item.createdAt).toLocaleString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <div className="mt-2 text-xs whitespace-pre-wrap leading-relaxed text-slate-900 dark:text-white">
                          {item.formattedBody}
                        </div>
                        {item.dispatchedByPublicId && (
                          <div className="mt-2 text-[10px] text-slate-500 dark:text-slate-400">
                            Internal audit: Sent by ID {item.dispatchedByPublicId} (
                            {item.dispatchedByRole || 'admin'}) · Displayed publicly as OG BABA
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            </div>
            )}

            {/* Gabbar jii — Official Payment & Verification Notification Account */}
            {isSuperAdmin && (
              <div className="space-y-3 border-t border-amber-400/20 pt-6">
                <GabbarJiiAdminCard
                  authToken={authToken}
                  onNotify={(msg) => flash(true, msg)}
                />
              </div>
            )}

            {/* VELOCITY OFFICIAL — Additional Official ID for Moments Publishing Only (No Super Admin Privileges) */}
            <div className="space-y-5 border-t border-violet-200/80 pt-6 dark:border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-violet-300 bg-gradient-to-r from-violet-50 via-indigo-50 to-white p-5 shadow-md dark:border-violet-400/35 dark:from-[#1B1336] dark:via-[#141935] dark:to-[#0D111D] dark:shadow-xl">
                <div className="flex items-center gap-4">
                  <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full border-2 border-violet-500 bg-white shadow-md dark:border-violet-400 dark:bg-slate-900">
                    <img
                      src={velocityOfficialPhotoUrl || '/assets/cutouts/og_coin.png'}
                      alt="VELOCITY OFFICIAL"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-lg font-black text-slate-900 dark:text-white">
                        VELOCITY OFFICIAL
                      </h2>
                      <span className="rounded-lg bg-violet-100 px-2 py-0.5 font-mono-tabular text-[11px] font-extrabold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                        ID: {velocityOfficialPublicId}
                      </span>
                      <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                        Moments Publishing Access Only
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                      Official Moments publisher ID · Create, upload photos/videos, and publish directly to Discover Moments · Standard scoped role (no Super Admin permissions)
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label
                    className={`inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-black transition ${
                      velocityOfficialSavingAvatar
                        ? 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                        : 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white hover:brightness-105'
                    }`}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{velocityOfficialSavingAvatar ? 'Updating DP...' : 'Change DP'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      disabled={velocityOfficialSavingAvatar}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) void handleUploadVelocityOfficialAvatar(file);
                      }}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => void loadOgBabaBroadcasts()}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 dark:border-white/15 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Refresh</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* VELOCITY OFFICIAL Moments Composer */}
                <form
                  onSubmit={handlePublishVelocityOfficialMoment}
                  className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-6 dark:border-white/10 dark:bg-[#0D1526]"
                >
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Create &amp; Publish Moments Post
                    </h3>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      Publishes live in Discover → Moments under VELOCITY OFFICIAL.
                    </p>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <label className="font-semibold text-slate-700 dark:text-slate-300">
                        Moment Caption
                      </label>
                      <span className="font-mono-tabular text-slate-600 dark:text-slate-400">
                        {velocityOfficialCaption.length} / 1000
                      </span>
                    </div>
                    <textarea
                      rows={4}
                      maxLength={1000}
                      value={velocityOfficialCaption}
                      onChange={(e) => setVelocityOfficialCaption(e.target.value)}
                      placeholder="Share an official announcement, event poster, highlight reel, or community update in Moments..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-900 placeholder:text-slate-500 focus:border-violet-500 focus:outline-none dark:border-white/15 dark:bg-[#090E1C] dark:text-white"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-violet-300 bg-violet-50 px-3.5 py-2 text-xs font-bold text-violet-700 transition hover:bg-violet-100 dark:border-violet-400/35 dark:bg-violet-500/15 dark:text-violet-200 dark:hover:bg-violet-500/25">
                      <ImageIcon className="h-3.5 w-3.5" />
                      <span>{velocityOfficialUploadingMedia ? 'Uploading...' : 'Upload Photo'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={velocityOfficialUploadingMedia}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) void handleUploadVelocityOfficialMomentMedia(file);
                        }}
                        className="hidden"
                      />
                    </label>
                    <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-400/35 dark:bg-indigo-500/15 dark:text-indigo-200 dark:hover:bg-indigo-500/25">
                      <Film className="h-3.5 w-3.5" />
                      <span>{velocityOfficialUploadingMedia ? 'Uploading...' : 'Upload Video'}</span>
                      <input
                        type="file"
                        accept="video/*"
                        disabled={velocityOfficialUploadingMedia}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) void handleUploadVelocityOfficialMomentMedia(file);
                        }}
                        className="hidden"
                      />
                    </label>
                    {velocityOfficialMediaUrl && (
                      <button
                        type="button"
                        onClick={() => setVelocityOfficialMediaUrl('')}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-200"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Remove Media</span>
                      </button>
                    )}
                  </div>

                  {velocityOfficialMediaUrl && (
                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-white/15 dark:bg-[#090E1C]">
                      {velocityOfficialMediaType === 'video' ? (
                        <video
                          src={velocityOfficialMediaUrl}
                          controls
                          playsInline
                          className="max-h-60 w-full object-contain bg-black"
                        />
                      ) : (
                        <img
                          src={velocityOfficialMediaUrl}
                          alt="Moment preview"
                          className="max-h-60 w-full object-contain"
                        />
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={
                      velocityOfficialPublishing ||
                      velocityOfficialUploadingMedia ||
                      (!velocityOfficialCaption.trim() && !velocityOfficialMediaUrl.trim())
                    }
                    className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 px-4 py-3 text-xs font-black text-white shadow-lg transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>
                      {velocityOfficialPublishing
                        ? 'Publishing Moment...'
                        : 'Publish Moment as VELOCITY OFFICIAL'}
                    </span>
                  </button>
                </form>

                {/* Published VELOCITY OFFICIAL Moments */}
                <div className="space-y-3 lg:col-span-6">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      VELOCITY OFFICIAL Moments ({velocityOfficialMoments.length})
                    </h3>
                    <span className="text-[11px] text-slate-600 dark:text-slate-400">
                      Live in Discover → Moments
                    </span>
                  </div>

                  {velocityOfficialMoments.length === 0 ? (
                    <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-600 shadow-sm dark:border-white/10 dark:bg-[#0D1526] dark:text-slate-400">
                      No Moments published under VELOCITY OFFICIAL yet.
                    </div>
                  ) : (
                    <div className="max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
                      {velocityOfficialMoments.map((post) => (
                        <div
                          key={post.id}
                          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#0D1526]"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                              <span className="font-bold text-violet-700 dark:text-violet-300">
                                VELOCITY OFFICIAL
                              </span>
                              <span>·</span>
                              <span className="capitalize">{post.mediaType}</span>
                              <span>·</span>
                              <span className="font-mono-tabular">
                                {new Date(post.createdAt).toLocaleString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled={velocityOfficialDeletingId === post.id}
                              onClick={() => void handleDeleteVelocityOfficialMoment(post.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[10.5px] font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-200"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>{velocityOfficialDeletingId === post.id ? 'Deleting...' : 'Delete'}</span>
                            </button>
                          </div>
                          {post.caption && (
                            <p className="mt-2 text-xs leading-relaxed whitespace-pre-wrap text-slate-900 dark:text-white">
                              {post.caption}
                            </p>
                          )}
                          {post.mediaUrl && (
                            <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-white/10 dark:bg-black/40">
                              {post.mediaType === 'video' ? (
                                <video
                                  src={post.mediaUrl}
                                  controls
                                  playsInline
                                  className="max-h-44 w-full object-contain bg-black"
                                />
                              ) : (
                                <img
                                  src={post.mediaUrl}
                                  alt="VELOCITY OFFICIAL Moment"
                                  className="max-h-44 w-full object-cover"
                                />
                              )}
                            </div>
                          )}
                          <div className="mt-2 flex items-center gap-3 font-mono-tabular text-[10.5px] text-slate-600 dark:text-slate-400">
                            <span>♥ {post.likesCount} Likes</span>
                            <span>💬 {post.commentsCount} Comments</span>
                            <span>↗ {post.sharesCount} Shares</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: MODERATION & ANNOUNCEMENTS */}
        {tab === 'moderation' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              {isSuperAdmin && (
                <div className="rounded-2xl border border-amber-300 bg-gradient-to-br from-amber-50 to-violet-50 p-5 shadow-sm dark:border-amber-400/30 dark:from-[#161B33] dark:to-[#0D1526]">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full border-2 border-amber-400/70 bg-white shadow-md dark:bg-slate-900 dark:shadow-amber-500/20">
                        <img
                          src={ogBabaPhotoUrl || '/assets/cutouts/og_coin.png'}
                          alt="OG BABA"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-display text-sm font-black text-slate-900 dark:text-white">OG BABA</span>
                          <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-black text-amber-700 dark:text-amber-300">
                            OFFICIAL DP
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          Super Admin only · Updates instantly for all users
                        </p>
                      </div>
                    </div>
                    <label
                      className={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-black transition ${
                        ogBabaSaving
                          ? 'bg-slate-700 text-slate-700 dark:text-slate-300'
                          : 'bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 hover:brightness-105'
                      }`}
                    >
                      {ogBabaSaving ? 'Updating...' : 'Change DP'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        disabled={ogBabaSaving}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) void handleUploadOgBabaAvatar(file);
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              )}

              <form
                onSubmit={handlePublishAnnouncement}
                className="space-y-3 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-5"
              >
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {canApprove ? 'OG BABA Official Global Broadcast' : 'Send Direct User Notice'}
                </h3>
                <input
                  type="text"
                  required
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder={canApprove ? 'Official Broadcast Title' : 'Notice Title'}
                  className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <textarea
                  rows={3}
                  required
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  placeholder={
                    canApprove
                      ? 'Message delivered via OG BABA to all online & offline users...'
                      : 'Direct message to a specific user ID...'
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  required={!canApprove}
                  value={annTargetUid}
                  onChange={(e) => setAnnTargetUid(e.target.value)}
                  placeholder={
                    canApprove
                      ? 'Optional User ID (e.g. 100001) or leave blank for OG BABA Broadcast to ALL'
                      : 'Required User ID (e.g. 100001) — global broadcast requires Admin/Super Admin'
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-teal-400 py-2.5 text-xs font-black text-slate-950"
                >
                  {canApprove && !annTargetUid.trim() ? 'Dispatch OG BABA Broadcast' : 'Send Notice'}
                </button>
              </form>
            </div>

            <div className="space-y-3 lg:col-span-7">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                User &amp; Content Reports ({reportsList.length})
              </h3>
              {reportsList.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  No moderation reports yet.
                </div>
              ) : (
                reportsList.map((rep) => (
                  <div
                    key={String(rep.id)}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4 text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        [{String(rep.targetType)}] {String(rep.targetId)} ·{' '}
                        <span className="text-amber-700 dark:text-amber-300 uppercase">{String(rep.status)}</span>
                      </div>
                      <div className="text-slate-700 dark:text-slate-300">Reason: {String(rep.reason)}</div>
                      {Boolean(rep.details) && <div className="text-slate-500 dark:text-slate-400">{String(rep.details)}</div>}
                    </div>
                    {canModerate && String(rep.status) === 'open' && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleResolveReport(Number(rep.id), 'resolved', rep.targetType === 'post')}
                          className="rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-black text-slate-950"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResolveReport(Number(rep.id), 'dismissed', false)}
                          className="rounded-lg bg-slate-100 dark:bg-white/10 px-3 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 5B: GRANULAR USER BANS */}
        {tab === 'bans' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleCreateBan}
              className="space-y-3 rounded-2xl border border-rose-400/25 bg-white shadow-sm dark:bg-[#0D1526] p-5 text-xs lg:col-span-5"
            >
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Issue Granular User Ban
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Restrict a user&apos;s Complete ID, Voice Mic, Voice Room Seats, or Chat messaging for 1–30 days or permanently.
              </p>
              <input
                type="text"
                required
                value={banTargetUid}
                onChange={(e) => setBanTargetUid(e.target.value)}
                placeholder="Target Public ID (e.g. 100002) or UID"
                className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 font-mono text-slate-900 dark:text-white"
              />
              <select
                value={banType}
                onChange={(e) => setBanType(e.target.value as 'complete' | 'mic' | 'seat' | 'chat')}
                className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white"
              >
                <option value="mic">Microphone Ban (Mute across all rooms)</option>
                <option value="seat">Voice Seat Ban (Cannot take seats)</option>
                <option value="chat">Chat Ban (No DM / Room Chat)</option>
                <option value="complete">Complete ID Ban (Full account lock)</option>
              </select>
              <select
                value={banDurationPreset}
                onChange={(e) =>
                  setBanDurationPreset(
                    e.target.value as '2h' | '7h' | '12h' | '24h' | '3' | '7' | '15' | '30' | 'permanent' | 'custom'
                  )
                }
                className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white"
              >
                <option value="2h">2 Hours</option>
                <option value="7h">7 Hours</option>
                <option value="12h">12 Hours</option>
                <option value="24h">24 Hours</option>
                <option value="3">3 Days</option>
                <option value="7">7 Days</option>
                <option value="15">15 Days</option>
                <option value="30">30 Days</option>
                <option value="permanent">Permanent</option>
                <option value="custom">Custom Days...</option>
              </select>
              {banDurationPreset === 'custom' && (
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={banCustomDays}
                  onChange={(e) => setBanCustomDays(e.target.value)}
                  placeholder="Number of days"
                  className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white"
                />
              )}
              <textarea
                rows={2}
                required
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                placeholder="Reason for ban (mandatory)..."
                className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={!canModerate}
                className="w-full rounded-xl bg-rose-500 py-2.5 font-black text-white hover:bg-rose-400 disabled:opacity-40"
              >
                Apply Ban
              </button>
            </form>

            <div className="space-y-3 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Ban Records ({bansList.length})
                </h3>
                <div className="flex items-center gap-2 text-xs">
                  <input
                    type="text"
                    value={banSearchUid}
                    onChange={(e) => setBanSearchUid(e.target.value)}
                    placeholder="Filter by UID / ID..."
                    className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-1.5 text-slate-900 dark:text-white"
                  />
                  <label className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={banActiveOnly}
                      onChange={(e) => setBanActiveOnly(e.target.checked)}
                    />
                    <span>Active Only</span>
                  </label>
                  <button
                    type="button"
                    onClick={loadBans}
                    className="rounded-xl bg-cyan-500/20 px-3 py-1.5 font-bold text-cyan-800 dark:text-cyan-200"
                  >
                    Filter
                  </button>
                </div>
              </div>

              {bansList.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  No ban records matching filter.
                </div>
              ) : (
                bansList.map((b) => {
                  const isActiveBan = Boolean(b.active);
                  return (
                    <div
                      key={String(b.id)}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                          <span>{String(b.userName || b.userPublicId || b.userUid)}</span>
                          <span className="font-mono text-cyan-700 dark:text-cyan-300">
                            ({String(b.userPublicId || b.userUid)})
                          </span>
                          <span className="rounded bg-rose-500/20 px-2 py-0.5 text-[10px] font-black text-rose-700 dark:text-rose-300 uppercase">
                            {String(b.banType)}
                          </span>
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                              isActiveBan
                                ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                                : 'bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {isActiveBan ? 'Active' : 'Revoked / Expired'}
                          </span>
                        </div>
                        <div className="mt-1 text-slate-700 dark:text-slate-300">Reason: {String(b.reason)}</div>
                        <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                          {b.expiresAt
                            ? `Expires: ${new Date(String(b.expiresAt)).toLocaleString()}`
                            : 'Duration: Permanent'}{' '}
                          · Issued {new Date(String(b.createdAt)).toLocaleDateString()}
                        </div>
                      </div>
                      {isActiveBan && canModerate && (
                        <button
                          type="button"
                          onClick={() => handleRevokeBan(Number(b.id))}
                          className="rounded-xl bg-emerald-500 px-3 py-1.5 text-[11px] font-black text-slate-950"
                        >
                          Revoke Ban
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 6: GRANULAR RBAC PERMISSIONS */}
        {tab === 'permissions' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <form
                onSubmit={handleSavePermissionSet}
                className="space-y-3 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Create / Update Permission Set
                  </h3>
                  <span className="rounded bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold text-purple-700 dark:text-purple-300 uppercase">
                    Super Admin Only
                  </span>
                </div>
                <input
                  type="text"
                  required
                  disabled={!isSuperAdmin}
                  value={permSetName}
                  onChange={(e) => setPermSetName(e.target.value)}
                  placeholder="Set Name (e.g. Payment Reviewer)"
                  className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white disabled:opacity-50"
                />
                <input
                  type="text"
                  disabled={!isSuperAdmin}
                  value={permSetDesc}
                  onChange={(e) => setPermSetDesc(e.target.value)}
                  placeholder="Description"
                  className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white disabled:opacity-50"
                />
                <div className="grid max-h-48 grid-cols-2 gap-1.5 overflow-y-auto rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 p-2.5">
                  {permCatalog.map((perm) => (
                    <label key={perm} className="flex items-center gap-2 text-[11px] text-slate-800 dark:text-slate-200">
                      <input
                        type="checkbox"
                        disabled={!isSuperAdmin}
                        checked={permSetSelected.includes(perm)}
                        onChange={(e) =>
                          setPermSetSelected((prev) =>
                            e.target.checked ? [...prev, perm] : prev.filter((p) => p !== perm)
                          )
                        }
                      />
                      <span className="font-mono">{perm}</span>
                    </label>
                  ))}
                </div>
                <button
                  type="submit"
                  disabled={!isSuperAdmin}
                  className="w-full rounded-xl bg-purple-500 py-2.5 font-black text-white disabled:opacity-40"
                >
                  Save Permission Set
                </button>
              </form>

              <form
                onSubmit={handleAssignUserPermissions}
                className="space-y-3 rounded-2xl border border-cyan-400/25 bg-white shadow-sm dark:bg-[#0D1526] p-5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Assign Staff / User Permissions
                  </h3>
                  <span className="rounded bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold text-cyan-800 dark:text-cyan-200 uppercase">
                    Super Admin Only
                  </span>
                </div>
                <input
                  type="text"
                  required
                  disabled={!isSuperAdmin}
                  value={permTargetUid}
                  onChange={(e) => setPermTargetUid(e.target.value)}
                  placeholder="User Public ID (e.g. 100002) or UID"
                  className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 font-mono text-slate-900 dark:text-white disabled:opacity-50"
                />
                <select
                  disabled={!isSuperAdmin}
                  value={permTargetSetId}
                  onChange={(e) => setPermTargetSetId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white disabled:opacity-50"
                >
                  <option value="">-- Optional Permission Set --</option>
                  {permSets.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.permissions.length} perms)
                    </option>
                  ))}
                </select>
                <div className="grid max-h-40 grid-cols-2 gap-1.5 overflow-y-auto rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 p-2.5">
                  {permCatalog.map((perm) => (
                    <label key={perm} className="flex items-center gap-2 text-[11px] text-slate-800 dark:text-slate-200">
                      <input
                        type="checkbox"
                        disabled={!isSuperAdmin}
                        checked={permTargetCustom.includes(perm)}
                        onChange={(e) =>
                          setPermTargetCustom((prev) =>
                            e.target.checked ? [...prev, perm] : prev.filter((p) => p !== perm)
                          )
                        }
                      />
                      <span className="font-mono">{perm}</span>
                    </label>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="datetime-local"
                    disabled={!isSuperAdmin}
                    value={permTargetExpires}
                    onChange={(e) => setPermTargetExpires(e.target.value)}
                    className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white disabled:opacity-50"
                  />
                  <input
                    type="text"
                    disabled={!isSuperAdmin}
                    value={permTargetReason}
                    onChange={(e) => setPermTargetReason(e.target.value)}
                    placeholder="Reason for grant"
                    className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white disabled:opacity-50"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!isSuperAdmin}
                  className="w-full rounded-xl bg-cyan-500 py-2.5 font-black text-slate-950 disabled:opacity-40"
                >
                  Apply Custom Permissions
                </button>
              </form>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-xs">
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4">
                <h4 className="font-display mb-2 text-sm font-bold text-amber-700 dark:text-amber-300">
                  Saved Permission Sets ({permSets.length})
                </h4>
                <div className="space-y-2">
                  {permSets.map((s) => (
                    <div key={s.id} className="rounded-xl bg-slate-50 dark:bg-black/35 p-3">
                      <div className="font-bold text-slate-900 dark:text-white">{s.name}</div>
                      {s.description && <div className="text-[11px] text-slate-500 dark:text-slate-400">{s.description}</div>}
                      <div className="mt-1 flex flex-wrap gap-1">
                        {s.permissions.map((p) => (
                          <span key={p} className="rounded bg-slate-100 dark:bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-cyan-800 dark:text-cyan-200">
                            {p}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4">
                <h4 className="font-display mb-2 text-sm font-bold text-cyan-700 dark:text-cyan-300">
                  Permission Assignment History ({permHistory.length})
                </h4>
                <div className="max-h-72 space-y-1.5 overflow-y-auto">
                  {permHistory.map((h) => (
                    <div key={String(h.id)} className="rounded-xl bg-slate-50 dark:bg-black/35 px-3 py-2">
                      <div className="flex justify-between font-bold text-slate-900 dark:text-white">
                        <span>Target: {String(h.targetPublicId || h.targetUid)}</span>
                        <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          {new Date(String(h.createdAt)).toLocaleString()}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        By {String(h.actorPublicId || h.actorUid)} · {String(h.reason || '')}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 7: GLOBAL APP CONFIG & ACTIVE VOICE ROOMS MODERATION */}
        {tab === 'config' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
            <form
              onSubmit={handleSaveAppConfig}
              className="space-y-3 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-5 lg:col-span-6"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">Global App Configuration</h3>
                <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300 uppercase">
                  Super Admin Only
                </span>
              </div>
              {appConfig && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      disabled={!isSuperAdmin}
                      value={appConfig.appName}
                      onChange={(e) => setAppConfig({ ...appConfig, appName: e.target.value })}
                      placeholder="App Name"
                      className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white disabled:opacity-50"
                    />
                    <input
                      type="text"
                      disabled={!isSuperAdmin}
                      value={appConfig.tagline}
                      onChange={(e) => setAppConfig({ ...appConfig, tagline: e.target.value })}
                      placeholder="Tagline"
                      className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white disabled:opacity-50"
                    />
                  </div>
                  <label className="flex items-center justify-between rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2">
                    <span className="font-bold text-rose-800 dark:text-rose-200">Maintenance Mode</span>
                    <input
                      type="checkbox"
                      disabled={!isSuperAdmin}
                      checked={appConfig.maintenanceMode}
                      onChange={(e) => setAppConfig({ ...appConfig, maintenanceMode: e.target.checked })}
                      className="h-4 w-4 accent-rose-500"
                    />
                  </label>
                  <input
                    type="text"
                    disabled={!isSuperAdmin}
                    value={appConfig.maintenanceMessage}
                    onChange={(e) => setAppConfig({ ...appConfig, maintenanceMessage: e.target.value })}
                    placeholder="Maintenance notice message"
                    className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white disabled:opacity-50"
                  />
                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 p-3">
                    {(Object.keys(appConfig.features) as Array<keyof AppConfig['features']>).map((fk) => (
                      <label key={fk} className="flex items-center justify-between gap-2 text-[11px] text-slate-800 dark:text-slate-200">
                        <span>{fk}</span>
                        <input
                          type="checkbox"
                          disabled={!isSuperAdmin}
                          checked={appConfig.features[fk]}
                          onChange={(e) =>
                            setAppConfig({
                              ...appConfig,
                              features: { ...appConfig.features, [fk]: e.target.checked },
                            })
                          }
                        />
                      </label>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      disabled={!isSuperAdmin}
                      value={appConfig.homeBanner.title}
                      onChange={(e) =>
                        setAppConfig({
                          ...appConfig,
                          homeBanner: { ...appConfig.homeBanner, title: e.target.value },
                        })
                      }
                      placeholder="Home Banner Title"
                      className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white disabled:opacity-50"
                    />
                    <input
                      type="text"
                      disabled={!isSuperAdmin}
                      value={appConfig.supportInfo.supportEmail}
                      onChange={(e) =>
                        setAppConfig({
                          ...appConfig,
                          supportInfo: { ...appConfig.supportInfo, supportEmail: e.target.value },
                        })
                      }
                      placeholder="Support Email"
                      className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white disabled:opacity-50"
                    />
                  </div>
                  <div className="space-y-2 rounded-xl border border-emerald-400/25 bg-emerald-950/20 p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold tracking-wide text-emerald-700 dark:text-emerald-300 uppercase">
                        Android APK Download Settings
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400">
                        Leave URL empty for Coming Soon
                      </span>
                    </div>
                    <input
                      type="url"
                      disabled={!isSuperAdmin}
                      value={appConfig.androidApp?.apkUrl ?? ''}
                      onChange={(e) => {
                        const prev = appConfig.androidApp ?? {
                          apkUrl: '',
                          version: '1.0.0',
                          fileSize: '28.4 MB',
                          minAndroidVersion: 'Android 8.0+ (API 26)',
                          releaseNotes: '',
                          updatedAt: null,
                        };
                        setAppConfig({
                          ...appConfig,
                          androidApp: { ...prev, apkUrl: e.target.value },
                        });
                      }}
                      placeholder="Signed HTTPS APK Download URL (e.g. https://storage.googleapis.com/.../og-velocity-v1.0.0.apk)"
                      className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white disabled:opacity-50"
                    />
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="text"
                        disabled={!isSuperAdmin}
                        value={appConfig.androidApp?.version ?? '1.0.0'}
                        onChange={(e) => {
                          const prev = appConfig.androidApp ?? {
                            apkUrl: '',
                            version: '1.0.0',
                            fileSize: '28.4 MB',
                            minAndroidVersion: 'Android 8.0+ (API 26)',
                            releaseNotes: '',
                            updatedAt: null,
                          };
                          setAppConfig({
                            ...appConfig,
                            androidApp: { ...prev, version: e.target.value },
                          });
                        }}
                        placeholder="Version (1.0.0)"
                        className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white disabled:opacity-50"
                      />
                      <input
                        type="text"
                        disabled={!isSuperAdmin}
                        value={appConfig.androidApp?.fileSize ?? '28.4 MB'}
                        onChange={(e) => {
                          const prev = appConfig.androidApp ?? {
                            apkUrl: '',
                            version: '1.0.0',
                            fileSize: '28.4 MB',
                            minAndroidVersion: 'Android 8.0+ (API 26)',
                            releaseNotes: '',
                            updatedAt: null,
                          };
                          setAppConfig({
                            ...appConfig,
                            androidApp: { ...prev, fileSize: e.target.value },
                          });
                        }}
                        placeholder="Size (28.4 MB)"
                        className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white disabled:opacity-50"
                      />
                      <input
                        type="text"
                        disabled={!isSuperAdmin}
                        value={appConfig.androidApp?.minAndroidVersion ?? 'Android 8.0+ (API 26)'}
                        onChange={(e) => {
                          const prev = appConfig.androidApp ?? {
                            apkUrl: '',
                            version: '1.0.0',
                            fileSize: '28.4 MB',
                            minAndroidVersion: 'Android 8.0+ (API 26)',
                            releaseNotes: '',
                            updatedAt: null,
                          };
                          setAppConfig({
                            ...appConfig,
                            androidApp: { ...prev, minAndroidVersion: e.target.value },
                          });
                        }}
                        placeholder="Min Android Version"
                        className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white disabled:opacity-50"
                      />
                    </div>
                  </div>
                  <div className="space-y-2 rounded-xl border border-cyan-400/25 bg-cyan-950/20 p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold tracking-wide text-cyan-700 dark:text-cyan-300 uppercase">
                        Voice Room PTS Rules &amp; Multipliers
                      </span>
                      <span className="text-[10px] text-emerald-700 dark:text-emerald-300">
                        Admin Editable · Live Server Sync
                      </span>
                    </div>
                    {(() => {
                      const pts = appConfig.voiceRoomPts ?? {
                        enabled: true,
                        joinPts: 50,
                        activeMinutePts: 40,
                        chatPts: 15,
                        emotePts: 10,
                        giftPtsPer100Coins: 25,
                        cooldownSeconds: 15,
                        dailyUserCap: 5000,
                      };
                      const setPts = (patch: Partial<typeof pts>) =>
                        setAppConfig({
                          ...appConfig,
                          voiceRoomPts: { ...pts, ...patch },
                        });
                      return (
                        <>
                          <label className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/35 px-2.5 py-1.5 text-[11px] text-slate-800 dark:text-slate-200">
                            <span className="font-bold">Enable Voice Room PTS Rewards</span>
                            <input
                              type="checkbox"
                              checked={pts.enabled}
                              onChange={(e) => setPts({ enabled: e.target.checked })}
                              className="h-4 w-4 accent-cyan-400"
                            />
                          </label>
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            <div>
                              <span className="block text-[9.5px] text-slate-500 dark:text-slate-400">Join Room PTS</span>
                              <input
                                type="number"
                                min={0}
                                max={1000}
                                value={pts.joinPts}
                                onChange={(e) => setPts({ joinPts: Number(e.target.value || 0) })}
                                className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-2 py-1.5 font-mono text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <span className="block text-[9.5px] text-slate-500 dark:text-slate-400">Active / Min PTS</span>
                              <input
                                type="number"
                                min={0}
                                max={1000}
                                value={pts.activeMinutePts}
                                onChange={(e) => setPts({ activeMinutePts: Number(e.target.value || 0) })}
                                className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-2 py-1.5 font-mono text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <span className="block text-[9.5px] text-slate-500 dark:text-slate-400">Chat Msg PTS</span>
                              <input
                                type="number"
                                min={0}
                                max={500}
                                value={pts.chatPts}
                                onChange={(e) => setPts({ chatPts: Number(e.target.value || 0) })}
                                className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-2 py-1.5 font-mono text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <span className="block text-[9.5px] text-slate-500 dark:text-slate-400">Emote PTS</span>
                              <input
                                type="number"
                                min={0}
                                max={500}
                                value={pts.emotePts}
                                onChange={(e) => setPts({ emotePts: Number(e.target.value || 0) })}
                                className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-2 py-1.5 font-mono text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <span className="block text-[9.5px] text-slate-500 dark:text-slate-400">Gift / 100 Coins</span>
                              <input
                                type="number"
                                min={0}
                                max={500}
                                value={pts.giftPtsPer100Coins}
                                onChange={(e) => setPts({ giftPtsPer100Coins: Number(e.target.value || 0) })}
                                className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-2 py-1.5 font-mono text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <span className="block text-[9.5px] text-slate-500 dark:text-slate-400">Cooldown (sec)</span>
                              <input
                                type="number"
                                min={1}
                                max={300}
                                value={pts.cooldownSeconds}
                                onChange={(e) => setPts({ cooldownSeconds: Number(e.target.value || 15) })}
                                className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-2 py-1.5 font-mono text-slate-900 dark:text-white"
                              />
                            </div>
                            <div className="col-span-2">
                              <span className="block text-[9.5px] text-slate-500 dark:text-slate-400">Daily User PTS Cap</span>
                              <input
                                type="number"
                                min={100}
                                max={100000}
                                value={pts.dailyUserCap}
                                onChange={(e) => setPts({ dailyUserCap: Number(e.target.value || 5000) })}
                                className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-2 py-1.5 font-mono text-slate-900 dark:text-white"
                              />
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-amber-500 py-2.5 font-black text-slate-950 hover:bg-amber-400"
                  >
                    {isSuperAdmin ? 'Publish Global App Config' : 'Save Voice Room PTS Rules'}
                  </button>
                </>
              )}
            </form>

            <div className="space-y-3 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-5 lg:col-span-6">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Voice Rooms Moderation ({adminRooms.length})
              </h3>
              <div className="max-h-[440px] space-y-2 overflow-y-auto pr-1">
                {adminRooms.map((rm) => {
                  const roomId = String(rm.id);
                  const currentLv = Number(rm.roomLevel ?? 1);
                  const draftLv = roomLevelDrafts[roomId] ?? String(currentLv);
                  return (
                    <div
                      key={roomId}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/35 p-3"
                    >
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">
                          {String(rm.title)}{' '}
                          <span className="font-mono text-[10px] text-cyan-700 dark:text-cyan-300">#{String(rm.roomCode)}</span>{' '}
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] text-amber-700 dark:text-amber-300">
                            Lv.{currentLv}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Owner: {String(rm.ownerUid)} · Status:{' '}
                          <span className={rm.status === 'active' ? 'text-emerald-700 dark:text-emerald-300 uppercase' : 'text-rose-700 dark:text-rose-300 uppercase'}>
                            {String(rm.status)}
                          </span>{' '}
                          · Live: {Number(rm.liveParticipantsCount || 0)}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {canApprove && (
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={1}
                              max={30}
                              value={draftLv}
                              onChange={(e) =>
                                setRoomLevelDrafts((prev) => ({ ...prev, [roomId]: e.target.value }))
                              }
                              aria-label={`Level for ${String(rm.title)}`}
                              className="w-14 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/50 px-2 py-1 font-mono text-[11px] text-amber-800 dark:text-amber-200"
                            />
                            <button
                              type="button"
                              onClick={() => handleSetRoomLevel(roomId, String(rm.title), draftLv)}
                              className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-black text-slate-950 hover:bg-amber-400"
                            >
                              Set Lv.
                            </button>
                          </div>
                        )}
                        {canModerate && String(rm.status) === 'active' && (
                          <button
                            type="button"
                            onClick={() => handleAdminCloseRoom(roomId, String(rm.title))}
                            className="rounded-lg bg-rose-500/20 px-3 py-1.5 text-[11px] font-bold text-rose-800 dark:text-rose-200 hover:bg-rose-500/35"
                          >
                            Close Room
                          </button>
                        )}
                        {canApprove && String(rm.status) !== 'active' && (
                          <button
                            type="button"
                            onClick={() => handleAdminReopenRoom(roomId, String(rm.title))}
                            className="rounded-lg bg-emerald-500/20 px-3 py-1.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-500/35"
                          >
                            Reopen Room
                          </button>
                        )}
                      </div>
                      {canModerate && String(rm.status) === 'active' && (
                        <div className="flex w-full flex-wrap items-center gap-1.5 border-t border-slate-200 dark:border-white/10 pt-2">
                          <input
                            type="text"
                            value={roomModTargetById[roomId] || ''}
                            onChange={(e) =>
                              setRoomModTargetById((prev) => ({ ...prev, [roomId]: e.target.value }))
                            }
                            placeholder="Target User ID / UID..."
                            className="flex-1 min-w-[130px] rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/50 px-2.5 py-1 text-[11px] text-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() => handleRoomSeatModeration(roomId, String(rm.title), 'vacate_seat')}
                            className="rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 text-[10.5px] font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-500/25"
                          >
                            Vacate Seat
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRoomSeatModeration(roomId, String(rm.title), 'mute')}
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-2.5 py-1 text-[10.5px] font-bold text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/25"
                          >
                            <MicOff className="h-3 w-3" />
                            Mute Mic
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRoomSeatModeration(roomId, String(rm.title), 'kick_room')}
                            className="rounded-lg border border-rose-400/35 bg-rose-500/15 px-2.5 py-1 text-[10.5px] font-bold text-rose-800 dark:text-rose-200 hover:bg-rose-500/25"
                          >
                            Kick Room
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {isSuperAdmin && (
              <div className="space-y-3 rounded-2xl border border-cyan-400/30 bg-white shadow-sm dark:bg-[#0D1526] p-5 lg:col-span-12">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-white/10">
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Room Level 21 – 30 High-Level Benefits Manager
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Configure titles, admin slots, co-owner caps, and perks unlocked at Room Levels 21–30.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={savingRoomBenefits || roomLevelBenefits.length === 0}
                    onClick={async () => {
                      setSavingRoomBenefits(true);
                      try {
                        const res = await apiFetch<{ ok: boolean; items: RoomLevelBenefitConfig[] }>(
                          '/api/admin/room-level-benefits',
                          {
                            method: 'PUT',
                            body: JSON.stringify({ items: roomLevelBenefits }),
                          }
                        );
                        setRoomLevelBenefits(res.items || []);
                        flash(true, 'Room Level 21–30 benefits saved & synced.');
                        onRefreshApp();
                      } catch (err) {
                        flash(false, err instanceof Error ? err.message : 'Failed to save Room Level benefits.');
                      } finally {
                        setSavingRoomBenefits(false);
                      }
                    }}
                    className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-black text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                  >
                    {savingRoomBenefits ? 'Saving...' : 'Save Level 21–30 Benefits'}
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {roomLevelBenefits.map((item, idx) => (
                    <div
                      key={item.level}
                      className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-black/35"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-black text-amber-600 dark:text-amber-300">
                          Room Lv.{item.level}
                        </span>
                        <div className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                          <label className="flex items-center gap-1">
                            Admins
                            <input
                              type="number"
                              min={1}
                              max={30}
                              value={item.adminSlots}
                              onChange={(e) => {
                                const v = Number(e.target.value || item.adminSlots);
                                setRoomLevelBenefits((prev) =>
                                  prev.map((row, i) => (i === idx ? { ...row, adminSlots: v } : row))
                                );
                              }}
                              className="w-12 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-slate-900 dark:border-white/15 dark:bg-black/50 dark:text-white"
                            />
                          </label>
                          <label className="flex items-center gap-1">
                            Co-Owners
                            <input
                              type="number"
                              min={1}
                              max={15}
                              value={item.maxCoOwners}
                              onChange={(e) => {
                                const v = Number(e.target.value || item.maxCoOwners);
                                setRoomLevelBenefits((prev) =>
                                  prev.map((row, i) => (i === idx ? { ...row, maxCoOwners: v } : row))
                                );
                              }}
                              className="w-12 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-slate-900 dark:border-white/15 dark:bg-black/50 dark:text-white"
                            />
                          </label>
                        </div>
                      </div>
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) =>
                          setRoomLevelBenefits((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, title: e.target.value } : row))
                          )
                        }
                        placeholder={`Lv.${item.level} Title`}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:border-white/15 dark:bg-black/50 dark:text-white"
                      />
                      <input
                        type="text"
                        value={item.unlockSummary}
                        onChange={(e) =>
                          setRoomLevelBenefits((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, unlockSummary: e.target.value } : row))
                          )
                        }
                        placeholder="Unlock Summary"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-900 dark:border-white/15 dark:bg-black/50 dark:text-white"
                      />
                      <textarea
                        rows={2}
                        value={item.perks.join('\n')}
                        onChange={(e) =>
                          setRoomLevelBenefits((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? {
                                    ...row,
                                    perks: e.target.value
                                      .split('\n')
                                      .map((s) => s.trim())
                                      .filter(Boolean),
                                  }
                                : row
                            )
                          )
                        }
                        placeholder="Perks (one per line)"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-900 dark:border-white/15 dark:bg-black/50 dark:text-white"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 8: DYNAMIC PAYMENT QR MANAGEMENT, AUDIT TRAIL, ROLES & LOGS */}
        {tab === 'security' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Dynamic Payment QR Config + Live Preview Before Publish (Super Admin ONLY) */}
              <form
                onSubmit={handleUpdateUpiConfig}
                className="space-y-4 rounded-2xl border border-amber-400/25 bg-white shadow-sm dark:bg-[#0D1526] p-5 lg:col-span-7"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Dynamic Payment QR Management
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Live database-backed payment QR for Coin &amp; VIP Purchase screens. Active pending orders keep their original snapshot.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {upiCurrentVersionNum !== null && (
                      <span className="rounded bg-cyan-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-800 dark:text-cyan-200">
                        Active v{upiCurrentVersionNum}
                      </span>
                    )}
                    <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300 uppercase">
                      Super Admin Only
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                  <div className="space-y-2.5 sm:col-span-7">
                    <input
                      type="text"
                      required
                      disabled={!isSuperAdmin}
                      value={upiAccName}
                      onChange={(e) => setUpiAccName(e.target.value)}
                      placeholder="Account Holder Name"
                      className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white disabled:opacity-50"
                    />
                    <input
                      type="text"
                      required
                      disabled={!isSuperAdmin}
                      value={upiIdInput}
                      onChange={(e) => setUpiIdInput(e.target.value)}
                      placeholder="Merchant UPI ID (e.g. merchant@bank)"
                      className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 font-mono text-xs text-slate-900 dark:text-white disabled:opacity-50"
                    />
                    <input
                      type="text"
                      required
                      disabled={!isSuperAdmin}
                      value={upiProvider}
                      onChange={(e) => setUpiProvider(e.target.value)}
                      placeholder="Payment Provider (e.g. YesPop / PhonePe / GPay)"
                      className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white disabled:opacity-50"
                    />
                    <input
                      type="text"
                      disabled={!isSuperAdmin}
                      value={upiNote}
                      onChange={(e) => setUpiNote(e.target.value)}
                      placeholder="Checkout Note (shown on payment instructions)"
                      className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white disabled:opacity-50"
                    />

                    <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 px-3 py-2 text-xs">
                      <span className="font-bold text-slate-900 dark:text-white">Payment Method Status</span>
                      <span className="flex items-center gap-2">
                        <span className={upiActive ? 'font-bold text-emerald-700 dark:text-emerald-300' : 'font-bold text-rose-700 dark:text-rose-300'}>
                          {upiActive ? 'Active' : 'Paused'}
                        </span>
                        <input
                          type="checkbox"
                          disabled={!isSuperAdmin}
                          checked={upiActive}
                          onChange={(e) => setUpiActive(e.target.checked)}
                          className="h-4 w-4 accent-emerald-500"
                        />
                      </span>
                    </label>

                    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 px-3 py-2 text-xs">
                      <div className="mb-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        Enabled Purchase Screens
                      </div>
                      <div className="flex flex-wrap gap-3">
                        {[
                          { id: 'coins', label: 'Coin Purchase' },
                          { id: 'vip', label: 'VIP Purchase' },
                        ].map((scr) => (
                          <label key={scr.id} className="flex items-center gap-1.5 text-[11px] text-slate-800 dark:text-slate-200">
                            <input
                              type="checkbox"
                              disabled={!isSuperAdmin}
                              checked={upiScreens.includes(scr.id)}
                              onChange={(e) =>
                                setUpiScreens((prev) =>
                                  e.target.checked
                                    ? Array.from(new Set([...prev, scr.id]))
                                    : prev.filter((s) => s !== scr.id)
                                )
                              }
                            />
                            <span>{scr.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>

                    {isSuperAdmin && (
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="flex flex-1 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-amber-400/40 bg-slate-50 dark:bg-black/30 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:bg-black/45">
                          <Upload className="h-4 w-4 text-amber-700 dark:text-amber-300" />
                          <span>{upiCustomQr ? 'Replace Uploaded QR Image' : 'Upload New UPI QR Image'}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={handleUpiQrUpload}
                            className="hidden"
                          />
                        </label>
                        {upiCustomQr && (
                          <button
                            type="button"
                            onClick={() => {
                              setUpiCustomQr(null);
                              setUpiLiveQrPreview(null);
                            }}
                            className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/5 px-3 py-2 text-[11px] font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10"
                          >
                            Use Auto-QR
                          </button>
                        )}
                      </div>
                    )}

                    <input
                      type="text"
                      disabled={!isSuperAdmin}
                      value={upiChangeSummary}
                      onChange={(e) => setUpiChangeSummary(e.target.value)}
                      placeholder="Audit Change Note (optional)"
                      className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white disabled:opacity-50"
                    />
                  </div>

                  {/* Live Preview Before Publish */}
                  <div className="flex flex-col items-center justify-between rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/35 p-4 text-center sm:col-span-5">
                    <div className="text-[11px] font-extrabold tracking-wider text-amber-700 dark:text-amber-300 uppercase">
                      Preview Before Publishing
                    </div>
                    {upiLiveQrPreview ? (
                      <div className="my-3 rounded-2xl bg-white p-2.5 shadow-lg">
                        <img
                          src={upiLiveQrPreview}
                          alt="Payment QR Preview"
                          className="h-40 w-40 object-contain"
                        />
                      </div>
                    ) : (
                      <div className="my-3 flex h-44 w-44 items-center justify-center rounded-2xl border border-dashed border-slate-200 dark:border-white/20 bg-slate-50 dark:bg-black/30 p-3 text-[11px] text-slate-500 dark:text-slate-400">
                        Auto-generated QR will appear after publishing from UPI ID
                      </div>
                    )}
                    <div className="w-full space-y-1 text-xs">
                      <div className="truncate font-bold text-slate-900 dark:text-white">{upiAccName || 'Account Name'}</div>
                      <div className="truncate font-mono text-[11px] text-cyan-700 dark:text-cyan-300">{upiIdInput || 'UPI ID'}</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        {upiProvider || 'Provider'} · {upiActive ? 'Active' : 'Paused'}
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!isSuperAdmin}
                  className="w-full rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 py-2.5 text-xs font-black text-slate-950 disabled:opacity-40"
                >
                  Save &amp; Publish Payment Settings
                </button>
              </form>

              {/* RBAC Role Assignment (Super Admin ONLY) */}
              <div className="space-y-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-5 lg:col-span-5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">Staff &amp; Admin Roles</h3>
                  <span className="rounded bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold text-purple-700 dark:text-purple-300 uppercase">
                    Super Admin Only
                  </span>
                </div>

                {isSuperAdmin && (
                  <form onSubmit={handleAssignRole} className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      required
                      value={roleTargetUid}
                      onChange={(e) => setRoleTargetUid(e.target.value)}
                      placeholder="User ID (e.g. 100001) or UID"
                      className="flex-1 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                    <select
                      value={roleAssignValue}
                      onChange={(e) => setRoleAssignValue(e.target.value as AccountRole)}
                      className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="normal_user">normal_user</option>
                      <option value="support_staff">support_staff</option>
                      <option value="moderator">moderator</option>
                      <option value="game_admin">game_admin</option>
                      <option value="content_gift_admin">content_gift_admin</option>
                      <option value="admin">admin</option>
                      <option value="super_admin">super_admin</option>
                    </select>
                    <button
                      type="submit"
                      className="rounded-xl bg-purple-500 px-4 py-2 text-xs font-black text-white"
                    >
                      Assign
                    </button>
                  </form>
                )}

                <div className="space-y-1.5 text-xs">
                  {rolesAdmins.map((adm) => (
                    <div
                      key={String(adm.userUid)}
                      className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-black/30 px-3 py-2"
                    >
                      <span>
                        <strong>{String(adm.name || adm.userUid)}</strong> ({String(adm.publicId || '')})
                      </span>
                      <span className="font-mono text-amber-700 dark:text-amber-300 uppercase">{String(adm.role)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Payment QR Audit Trail (Chronological Version History with Preview Links) */}
            <div className="rounded-2xl border border-amber-400/25 bg-white shadow-sm dark:bg-[#0D1526] p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Audit Trail — Payment QR Update History ({qrVersions.length})
                </h3>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Chronological record of every QR &amp; UPI configuration change
                </span>
              </div>
              {qrVersions.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">No QR update history recorded yet.</p>
              ) : (
                <div className="max-h-80 space-y-2 overflow-y-auto pr-1 text-xs">
                  {qrVersions.map((ver) => (
                    <div
                      key={ver.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/35 px-3.5 py-2.5"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] font-black text-amber-700 dark:text-amber-300">
                            v{ver.versionNumber}
                          </span>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {ver.accountName} · <span className="font-mono text-cyan-700 dark:text-cyan-300">{ver.upiId}</span>
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">({ver.provider})</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              ver.active
                                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {ver.active ? 'Active' : 'Paused'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-700 dark:text-slate-300">
                          Updated by{' '}
                          <strong>{ver.updatedByName || 'Super Admin'}</strong> (
                          {ver.updatedByPublicId || ver.updatedByUid || 'system'}) on{' '}
                          {new Date(ver.createdAt).toLocaleString()}
                        </div>
                        {ver.changeSummary && (
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            Summary: {ver.changeSummary} · Screens: {(ver.screens || []).join(', ')}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewQrVersion(ver)}
                        className="inline-flex items-center gap-1 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 text-[11px] font-bold text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/30"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Preview Version</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Audit Logs */}
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-5">
              <h3 className="font-display mb-3 text-base font-bold text-slate-900 dark:text-white">
                Immutable Admin Audit Trail
              </h3>
              <div className="max-h-80 space-y-1.5 overflow-y-auto text-xs">
                {auditLogs.map((log) => (
                  <div
                    key={String(log.id)}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/5 bg-slate-50 dark:bg-black/30 px-3 py-2"
                  >
                    <div>
                      <span className="font-mono font-bold text-cyan-700 dark:text-cyan-300">{String(log.action)}</span>{' '}
                      <span className="text-slate-500 dark:text-slate-400">
                        by {String(log.actorUid)} ({String(log.actorRole)}) → {String(log.targetType)}:
                        {String(log.targetId)}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-slate-500">
                      {new Date(String(log.createdAt)).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB: LIVE SERVER INFRASTRUCTURE, LATENCY & CRASH TELEMETRY */}
        {tab === 'server' && (
          <div className="space-y-6 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-400/25 bg-white shadow-sm dark:bg-[#0D1526] p-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Live Production Infrastructure Telemetry
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Real metrics sampled directly from PostgreSQL, WebSocket Hub, HTTP API middleware, and client crash reports.
                </p>
              </div>
              {serverMetrics && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg border border-cyan-400/30 bg-cyan-500/15 px-2.5 py-1 font-mono text-[11px] font-bold text-cyan-800 dark:text-cyan-200 uppercase">
                    Voice: {serverMetrics.voiceProvider}
                  </span>
                  <span className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/35 px-2.5 py-1 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                    Node {serverMetrics.process.nodeVersion} · Uptime {Math.floor(serverMetrics.uptimeSeconds / 60)}m {serverMetrics.uptimeSeconds % 60}s
                  </span>
                </div>
              )}
            </div>

            {!serverMetrics ? (
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-8 text-center text-slate-500 dark:text-slate-400">
                Loading live server telemetry...
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4">
                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Registered Users</div>
                    <div className="mt-1 font-mono text-2xl font-black text-slate-900 dark:text-white">
                      {serverMetrics.registeredUsers.toLocaleString()}
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">PostgreSQL users table</div>
                  </div>
                  <div className="rounded-2xl border border-emerald-400/25 bg-white shadow-sm dark:bg-[#0D1526] p-4">
                    <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">Concurrent WS / Online</div>
                    <div className="mt-1 font-mono text-2xl font-black text-slate-900 dark:text-white">
                      {serverMetrics.realtime.concurrentConnections}
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                      Unique authenticated users: {serverMetrics.realtime.authenticatedUsers}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-cyan-400/25 bg-white shadow-sm dark:bg-[#0D1526] p-4">
                    <div className="text-[11px] font-bold text-cyan-700 dark:text-cyan-300">Active Voice Rooms</div>
                    <div className="mt-1 font-mono text-2xl font-black text-slate-900 dark:text-white">
                      {serverMetrics.realtime.activeVoiceRooms}
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                      Live room participants: {serverMetrics.realtime.liveRoomParticipants}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-amber-400/25 bg-white shadow-sm dark:bg-[#0D1526] p-4">
                    <div className="text-[11px] font-bold text-amber-700 dark:text-amber-300">Active Game Matches</div>
                    <div className="mt-1 font-mono text-2xl font-black text-slate-900 dark:text-white">
                      {serverMetrics.realtime.activeGameMatches}
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">Authoritative WS lobbies/playing</div>
                  </div>
                </div>

                {serverMetrics.voiceInfrastructure && (
                  <div className="space-y-4 rounded-2xl border border-cyan-400/25 bg-white shadow-sm dark:bg-[#0D1526] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-extrabold tracking-wide text-cyan-800 dark:text-cyan-200 uppercase">
                          LiveKit Voice Capacity, Webhooks &amp; Monthly Billing Monitor
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Enforced ceilings ({serverMetrics.voiceInfrastructure.limits.maxActiveRooms} rooms ·{' '}
                          {serverMetrics.voiceInfrastructure.limits.maxParticipantsPerRoom}/room ·{' '}
                          {serverMetrics.voiceInfrastructure.limits.maxTotalParticipants.toLocaleString()} total), verified SFU webhook metering, and monthly budget alerts.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
                        <span className="rounded-md border border-indigo-400/35 bg-indigo-500/15 px-2 py-1 font-bold text-indigo-200 uppercase">
                          Env: {serverMetrics.voiceInfrastructure.voiceEnv} ({serverMetrics.voiceInfrastructure.roomPrefix}:*)
                        </span>
                        <span className="rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2 py-1 font-bold text-emerald-800 dark:text-emerald-200 uppercase">
                          TURN: {serverMetrics.voiceInfrastructure.turnConfigured ? 'Custom Relay' : serverMetrics.voiceInfrastructure.managedTurnAvailable ? 'LiveKit Cloud Managed' : 'STUN Only'}
                        </span>
                        <span className="rounded-md border border-amber-400/35 bg-amber-500/15 px-2 py-1 font-bold text-amber-800 dark:text-amber-200 uppercase">
                          TTL: {Math.round(serverMetrics.voiceInfrastructure.limits.tokenTtlSeconds / 60)}m
                        </span>
                      </div>
                    </div>

                    {serverMetrics.voiceInfrastructure.alerts.length > 0 && (
                      <div className="space-y-1.5">
                        {serverMetrics.voiceInfrastructure.alerts.slice(0, 4).map((alert) => (
                          <div
                            key={alert.id}
                            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px] ${
                              alert.severity === 'critical'
                                ? 'border-rose-500/40 bg-rose-500/15 text-rose-800 dark:text-rose-200'
                                : alert.severity === 'high'
                                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                                  : 'border-yellow-500/35 bg-yellow-500/10 text-yellow-200'
                            }`}
                          >
                            <span className="font-semibold">
                              [{alert.severity.toUpperCase()} · {alert.category.toUpperCase()}] {alert.message}
                            </span>
                            <span className="font-mono text-[10px] opacity-80">
                              {new Date(alert.at).toLocaleTimeString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                      <div className="space-y-2 rounded-xl bg-slate-50 dark:bg-black/35 p-3">
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          <span>Active Voice Rooms</span>
                          <span className="font-mono text-cyan-700 dark:text-cyan-300">
                            {serverMetrics.voiceInfrastructure.live.activeRooms} / {serverMetrics.voiceInfrastructure.limits.maxActiveRooms}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full bg-gradient-to-r from-cyan-400 to-blue-500 transition-all"
                            style={{
                              width: `${Math.min(100, serverMetrics.voiceInfrastructure.live.roomUtilizationPct)}%`,
                            }}
                          />
                        </div>
                        <div className="flex justify-between font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          <span>SFU tracked: {serverMetrics.voiceInfrastructure.live.sfuTrackedRooms}</span>
                          <span>Peak: {serverMetrics.voiceInfrastructure.live.peakConcurrentRooms}</span>
                        </div>
                      </div>

                      <div className="space-y-2 rounded-xl bg-slate-50 dark:bg-black/35 p-3">
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          <span>Simultaneous Voice Users</span>
                          <span className="font-mono text-emerald-700 dark:text-emerald-300">
                            {serverMetrics.voiceInfrastructure.live.activeParticipants} / {serverMetrics.voiceInfrastructure.limits.maxTotalParticipants}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full bg-gradient-to-r from-emerald-400 to-teal-500 transition-all"
                            style={{
                              width: `${Math.min(100, serverMetrics.voiceInfrastructure.live.participantUtilizationPct)}%`,
                            }}
                          />
                        </div>
                        <div className="flex justify-between font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          <span>SFU tracked: {serverMetrics.voiceInfrastructure.live.sfuTrackedParticipants}</span>
                          <span>Peak: {serverMetrics.voiceInfrastructure.live.peakConcurrentParticipants}</span>
                        </div>
                      </div>

                      <div className="space-y-2 rounded-xl bg-slate-50 dark:bg-black/35 p-3">
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          <span>Est. Monthly Spend ({serverMetrics.voiceInfrastructure.usage.planTier.toUpperCase()})</span>
                          <span className="font-mono text-amber-700 dark:text-amber-300">
                            ${serverMetrics.voiceInfrastructure.usage.estimatedMonthlyCostUsd.toFixed(2)} / ${serverMetrics.voiceInfrastructure.usage.monthlyBudgetUsd}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full transition-all ${
                              serverMetrics.voiceInfrastructure.usage.budgetUtilizationPct >= 85
                                ? 'bg-gradient-to-r from-amber-500 to-rose-500'
                                : 'bg-gradient-to-r from-amber-400 to-yellow-300'
                            }`}
                            style={{
                              width: `${Math.min(100, serverMetrics.voiceInfrastructure.usage.budgetUtilizationPct)}%`,
                            }}
                          />
                        </div>
                        <div className="flex justify-between font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          <span>{serverMetrics.voiceInfrastructure.usage.participantMinutesTotal.toLocaleString()} min</span>
                          <span>~{serverMetrics.voiceInfrastructure.usage.estimatedBandwidthGb} GB</span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 font-mono text-[10px] text-slate-700 dark:text-slate-300 sm:grid-cols-4">
                      <div className="rounded-lg bg-slate-50 dark:bg-black/25 px-2.5 py-2">
                        <div className="text-slate-500 dark:text-slate-400">Verified Webhooks</div>
                        <div className="text-sm font-black text-emerald-700 dark:text-emerald-300">
                          {serverMetrics.voiceInfrastructure.webhooks.verifiedEventsTotal}
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-50 dark:bg-black/25 px-2.5 py-2">
                        <div className="text-slate-500 dark:text-slate-400">Rejected Webhooks</div>
                        <div className={`text-sm font-black ${serverMetrics.voiceInfrastructure.webhooks.rejectedEventsTotal > 0 ? 'text-rose-400' : 'text-slate-800 dark:text-slate-200'}`}>
                          {serverMetrics.voiceInfrastructure.webhooks.rejectedEventsTotal}
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-50 dark:bg-black/25 px-2.5 py-2">
                        <div className="text-slate-500 dark:text-slate-400">Included Plan Min</div>
                        <div className="text-sm font-black text-slate-900 dark:text-white">
                          {serverMetrics.voiceInfrastructure.usage.includedMinutes.toLocaleString()}
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-50 dark:bg-black/25 px-2.5 py-2">
                        <div className="text-slate-500 dark:text-slate-400">Alert Webhook</div>
                        <div className="text-sm font-black text-cyan-700 dark:text-cyan-300">
                          {serverMetrics.voiceInfrastructure.usage.alertWebhookConfigured ? 'Enabled' : 'Dashboard Only'}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  <div className="space-y-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4">
                    <div className="text-xs font-extrabold tracking-wide text-slate-800 dark:text-slate-200 uppercase">
                      API Latency &amp; Reliability
                    </div>
                    <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                      <div className="rounded-xl bg-slate-50 dark:bg-black/35 p-2.5">
                        <div className="text-slate-500 dark:text-slate-400">Total API Calls</div>
                        <div className="text-base font-black text-slate-900 dark:text-white">{serverMetrics.http.totalRequests}</div>
                      </div>
                      <div className="rounded-xl bg-slate-50 dark:bg-black/35 p-2.5">
                        <div className="text-slate-500 dark:text-slate-400">5xx Errors</div>
                        <div className={`text-base font-black ${serverMetrics.http.error5xxCount > 0 ? 'text-rose-400' : 'text-emerald-700 dark:text-emerald-300'}`}>
                          {serverMetrics.http.error5xxCount}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 dark:bg-black/35 p-2.5">
                        <div className="text-slate-500 dark:text-slate-400">Avg / p50</div>
                        <div className="text-base font-black text-cyan-700 dark:text-cyan-300">
                          {serverMetrics.http.avgMs} / {serverMetrics.http.p50Ms} ms
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 dark:bg-black/35 p-2.5">
                        <div className="text-slate-500 dark:text-slate-400">p95 Latency</div>
                        <div className="text-base font-black text-amber-700 dark:text-amber-300">{serverMetrics.http.p95Ms} ms</div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4">
                    <div className="text-xs font-extrabold tracking-wide text-slate-800 dark:text-slate-200 uppercase">
                      PostgreSQL Pool &amp; Storage
                    </div>
                    <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                      <div className="rounded-xl bg-slate-50 dark:bg-black/35 p-2.5">
                        <div className="text-slate-500 dark:text-slate-400">Pool Total</div>
                        <div className="text-base font-black text-slate-900 dark:text-white">{serverMetrics.database.poolTotal}</div>
                      </div>
                      <div className="rounded-xl bg-slate-50 dark:bg-black/35 p-2.5">
                        <div className="text-slate-500 dark:text-slate-400">Idle / Waiting</div>
                        <div className="text-base font-black text-cyan-700 dark:text-cyan-300">
                          {serverMetrics.database.poolIdle} / {serverMetrics.database.poolWaiting}
                        </div>
                      </div>
                      <div className="col-span-2 rounded-xl bg-slate-50 dark:bg-black/35 p-2.5">
                        <div className="text-slate-500 dark:text-slate-400">Database Disk Size</div>
                        <div className="text-base font-black text-emerald-700 dark:text-emerald-300">
                          {serverMetrics.database.dbSizeMb} MB
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4">
                    <div className="text-xs font-extrabold tracking-wide text-slate-800 dark:text-slate-200 uppercase">
                      Runtime Memory &amp; Crashes
                    </div>
                    <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                      <div className="rounded-xl bg-slate-50 dark:bg-black/35 p-2.5">
                        <div className="text-slate-500 dark:text-slate-400">Process RSS</div>
                        <div className="text-base font-black text-slate-900 dark:text-white">{serverMetrics.process.rssMb} MB</div>
                      </div>
                      <div className="rounded-xl bg-slate-50 dark:bg-black/35 p-2.5">
                        <div className="text-slate-500 dark:text-slate-400">Heap Used</div>
                        <div className="text-base font-black text-purple-700 dark:text-purple-300">
                          {serverMetrics.process.heapUsedMb} / {serverMetrics.process.heapTotalMb} MB
                        </div>
                      </div>
                      <div className="col-span-2 rounded-xl bg-slate-50 dark:bg-black/35 p-2.5">
                        <div className="text-slate-500 dark:text-slate-400">Client Crash Reports</div>
                        <div className={`text-base font-black ${serverMetrics.crashes.totalReports > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-300'}`}>
                          {serverMetrics.crashes.totalReports}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4">
                    <h4 className="mb-2 text-xs font-extrabold tracking-wide text-slate-800 dark:text-slate-200 uppercase">
                      Recent Server 5xx Errors ({serverMetrics.http.recentServerErrors.length})
                    </h4>
                    {serverMetrics.http.recentServerErrors.length === 0 ? (
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-300">No 5xx server errors recorded in active process.</p>
                    ) : (
                      <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
                        {serverMetrics.http.recentServerErrors.map((err, idx) => (
                          <div key={`${err.at}-${idx}`} className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-black/35 px-3 py-2 font-mono text-[11px]">
                            <span className="text-rose-700 dark:text-rose-300">
                              {err.status} {err.method} {err.path}
                            </span>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400">
                              {new Date(err.at).toLocaleTimeString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white shadow-sm dark:bg-[#0D1526] p-4">
                    <h4 className="mb-2 text-xs font-extrabold tracking-wide text-slate-800 dark:text-slate-200 uppercase">
                      Recent Client Crash Reports ({serverMetrics.crashes.recent.length})
                    </h4>
                    {serverMetrics.crashes.recent.length === 0 ? (
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-300">No client crashes logged.</p>
                    ) : (
                      <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
                        {serverMetrics.crashes.recent.map((cr) => (
                          <div key={cr.id} className="rounded-xl border border-slate-200 dark:border-white/5 bg-slate-50 dark:bg-black/35 p-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[10px] font-bold text-amber-700 dark:text-amber-300 uppercase">
                                {cr.platform} v{cr.appVersion} · {cr.source}
                              </span>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                {new Date(cr.createdAt).toLocaleString()}
                              </span>
                            </div>
                            <div className="mt-1 break-words text-[11px] text-rose-800 dark:text-rose-200">{cr.message}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {canApprove && (
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div className="space-y-3 rounded-2xl border border-amber-400/35 bg-white shadow-sm dark:bg-[#0D1526] p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-xs font-extrabold tracking-wide text-amber-700 dark:text-amber-300 uppercase">
                            One-Time Charm Reset (Admin Only)
                          </h4>
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            Resets all users&apos; Charm points and ranking charm scores to 0 after saving an automatic DB backup. Coins, VIP, tokens, and gifts are never modified.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={charmResetLoading}
                          onClick={async () => {
                            setCharmResetLoading(true);
                            try {
                              const res = await apiFetch<{
                                ok: boolean;
                                affectedUsersCount: number;
                                charmRecordsCount: number;
                                topCharmUsers?: Array<{ publicId: string; name: string; charmPoints: number }>;
                                lastBackupAt?: string | null;
                              }>('/api/admin/maintenance/charm-reset/preview');
                              setCharmResetPreview({
                                affectedUsersCount: Number(res.affectedUsersCount || 0),
                                charmRecordsCount: Number(res.charmRecordsCount || 0),
                                topCharmUsers: Array.isArray(res.topCharmUsers) ? res.topCharmUsers : [],
                                lastBackupAt: res.lastBackupAt ?? null,
                              });
                            } catch (err) {
                              flash(false, err instanceof Error ? err.message : 'Preview failed.');
                            } finally {
                              setCharmResetLoading(false);
                            }
                          }}
                          className="shrink-0 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-[11px] font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
                        >
                          {charmResetLoading ? 'Loading...' : 'Preview Reset'}
                        </button>
                      </div>

                      {charmResetPreview && (
                        <div className="space-y-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/35 p-3 text-[11px]">
                          <div className="flex flex-wrap gap-3 font-mono">
                            <span className="text-amber-700 dark:text-amber-300">
                              Users w/ Charm: <strong>{charmResetPreview.affectedUsersCount}</strong>
                            </span>
                            <span className="text-cyan-700 dark:text-cyan-300">
                              Charm Records: <strong>{charmResetPreview.charmRecordsCount}</strong>
                            </span>
                            {charmResetPreview.lastBackupAt && (
                              <span className="text-slate-500 dark:text-slate-400">
                                Last Backup: {new Date(charmResetPreview.lastBackupAt).toLocaleString()}
                              </span>
                            )}
                          </div>
                          {charmResetPreview.topCharmUsers.length > 0 && (
                            <div className="space-y-1 text-[10px] text-slate-700 dark:text-slate-300">
                              {charmResetPreview.topCharmUsers.slice(0, 4).map((u) => (
                                <div key={u.publicId} className="flex justify-between rounded bg-slate-100 dark:bg-white/5 px-2 py-1">
                                  <span>{u.name} ({u.publicId})</span>
                                  <span className="font-mono text-pink-300">{u.charmPoints.toLocaleString()} Charm</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          type="text"
                          value={charmResetConfirm}
                          onChange={(e) => setCharmResetConfirm(e.target.value)}
                          placeholder="Type RESET ALL CHARM to confirm"
                          className="min-w-0 flex-1 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 font-mono text-xs text-slate-900 dark:text-white placeholder-slate-500"
                        />
                        <button
                          type="button"
                          disabled={charmResetRunning || charmResetConfirm.trim() !== 'RESET ALL CHARM'}
                          onClick={async () => {
                            setCharmResetRunning(true);
                            try {
                              const res = await apiFetch<{
                                ok: boolean;
                                resetUsersCount: number;
                                deletedRecordsCount: number;
                              }>('/api/admin/maintenance/charm-reset/execute', {
                                method: 'POST',
                                body: JSON.stringify({ confirmationText: charmResetConfirm.trim() }),
                              });
                              setCharmResetConfirm('');
                              setCharmResetPreview(null);
                              flash(
                                true,
                                `Reset Charm to 0 for ${res.resetUsersCount} users (${res.deletedRecordsCount} records cleared). Backup saved.`
                              );
                              onRefreshApp();
                            } catch (err) {
                              flash(false, err instanceof Error ? err.message : 'Charm reset failed.');
                            } finally {
                              setCharmResetRunning(false);
                            }
                          }}
                          className="shrink-0 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-black text-slate-950 hover:bg-amber-400 disabled:opacity-40"
                        >
                          {charmResetRunning ? 'Resetting...' : 'Execute Charm Reset'}
                        </button>
                      </div>
                    </div>

                    {isSuperAdmin && (
                      <div className="space-y-3 rounded-2xl border border-purple-400/40 bg-white shadow-sm dark:bg-[#0D1526] p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h4 className="text-xs font-extrabold tracking-wide text-purple-700 dark:text-purple-300 uppercase">
                              Safe Progression &amp; Inventory Reset (Super Admin · Dry-Run &amp; Backup First)
                            </h4>
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              Resets regular users&apos; free progression (free coins, diamonds, charm, VIP tier, titles, inventory, tasks, game rewards) while preserving Firebase Auth accounts, UIDs, staff/admin roles, permanent room memberships, catalogs, and payment records. Step 1 ONLY creates a full JSON backup and dry-run report — nothing is modified until you explicitly approve Step 2.
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={progResetLoading}
                            onClick={async () => {
                              setProgResetLoading(true);
                              try {
                                const res = await apiFetch<{
                                  ok: boolean;
                                  approvalToken: string;
                                  approvalExpiresAt: string;
                                  backupPath: string;
                                  backupSizeBytes: number;
                                  affectedRegularUsersCount: number;
                                  preservedStaffCount: number;
                                  preservedPaymentsCount: number;
                                  preservedCatalogItemsCount: number;
                                  paidEntitlementSummary: {
                                    usersWithPaidCoinsCount: number;
                                    totalPurchasedCoinsBalance: number;
                                    totalApprovedPaidOrdersCount: number;
                                  };
                                  sampleUsers: Array<{
                                    publicId: string;
                                    name: string;
                                    email: string | null;
                                    coins: number;
                                    purchasedCoins: number;
                                    charmPoints: number;
                                    vipLevel: number;
                                  }>;
                                }>('/api/admin/progression-reset/dry-run', { method: 'POST' });
                                setProgResetDryRun(res);
                                flash(
                                  true,
                                  `Dry-run complete & full backup saved (${Math.round(res.backupSizeBytes / 1024)} KB). No user data was modified.`
                                );
                              } catch (err) {
                                flash(
                                  false,
                                  err instanceof Error ? err.message : 'Progression reset dry-run failed.'
                                );
                              } finally {
                                setProgResetLoading(false);
                              }
                            }}
                            className="shrink-0 rounded-xl border border-purple-400/50 bg-purple-500/20 px-3 py-1.5 text-[11px] font-bold text-purple-100 hover:bg-purple-500/35 disabled:opacity-50"
                          >
                            {progResetLoading ? 'Backing up...' : 'Step 1: Backup & Dry-Run'}
                          </button>
                        </div>

                        {progResetDryRun && (
                          <div className="space-y-2.5 rounded-xl border border-purple-400/25 bg-slate-50 dark:bg-black/35 p-3 text-[11px]">
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                              <div className="rounded-lg bg-slate-100 dark:bg-white/5 p-2">
                                <div className="text-[10px] text-slate-500 dark:text-slate-400">Regular Users</div>
                                <div className="font-mono-tabular text-sm font-black text-amber-700 dark:text-amber-300">
                                  {progResetDryRun.affectedRegularUsersCount}
                                </div>
                              </div>
                              <div className="rounded-lg bg-slate-100 dark:bg-white/5 p-2">
                                <div className="text-[10px] text-slate-500 dark:text-slate-400">Preserved Staff</div>
                                <div className="font-mono-tabular text-sm font-black text-emerald-700 dark:text-emerald-300">
                                  {progResetDryRun.preservedStaffCount}
                                </div>
                              </div>
                              <div className="rounded-lg bg-slate-100 dark:bg-white/5 p-2">
                                <div className="text-[10px] text-slate-500 dark:text-slate-400">Paid Coin Holders</div>
                                <div className="font-mono-tabular text-sm font-black text-cyan-700 dark:text-cyan-300">
                                  {progResetDryRun.paidEntitlementSummary.usersWithPaidCoinsCount}
                                </div>
                              </div>
                              <div className="rounded-lg bg-slate-100 dark:bg-white/5 p-2">
                                <div className="text-[10px] text-slate-500 dark:text-slate-400">Backup Size</div>
                                <div className="font-mono-tabular text-sm font-black text-purple-800 dark:text-purple-200">
                                  {(progResetDryRun.backupSizeBytes / 1024).toFixed(1)} KB
                                </div>
                              </div>
                            </div>
                            <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400 break-all">
                              Backup File: {progResetDryRun.backupPath} · Token expires:{' '}
                              {new Date(progResetDryRun.approvalExpiresAt).toLocaleTimeString()}
                            </div>

                            <div className="space-y-2 border-t border-slate-200 dark:border-white/10 pt-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <label className="text-[10.5px] font-bold text-slate-700 dark:text-slate-300">
                                  Paid Entitlements Policy:
                                </label>
                                <select
                                  value={progResetPolicy}
                                  onChange={(e) =>
                                    setProgResetPolicy(
                                      e.target.value === 'reset_all_with_audit'
                                        ? 'reset_all_with_audit'
                                        : 'preserve_paid_coins'
                                    )
                                  }
                                  className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/50 px-2.5 py-1 text-[11px] font-semibold text-slate-900 dark:text-white"
                                >
                                  <option value="preserve_paid_coins">
                                    Preserve Paid / Purchased Coins (Recommended)
                                  </option>
                                  <option value="reset_all_with_audit">
                                    Reset All Coins With Financial Audit Log
                                  </option>
                                </select>
                              </div>

                              <div className="flex flex-col gap-2 sm:flex-row">
                                <input
                                  type="text"
                                  value={progResetConfirm}
                                  onChange={(e) => setProgResetConfirm(e.target.value)}
                                  placeholder="Type RESET_ALL_REGULAR_USERS to approve"
                                  className="min-w-0 flex-1 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 font-mono text-xs text-slate-900 dark:text-white placeholder-slate-500"
                                />
                                <button
                                  type="button"
                                  disabled={
                                    progResetRunning ||
                                    progResetConfirm.trim() !== 'RESET_ALL_REGULAR_USERS'
                                  }
                                  onClick={async () => {
                                    setProgResetRunning(true);
                                    try {
                                      const res = await apiFetch<{
                                        ok: boolean;
                                        resetUsersCount: number;
                                        backupPath: string;
                                      }>('/api/admin/progression-reset/execute', {
                                        method: 'POST',
                                        body: JSON.stringify({
                                          approvalToken: progResetDryRun.approvalToken,
                                          confirmPhrase: progResetConfirm.trim(),
                                          paidEntitlementPolicy: progResetPolicy,
                                        }),
                                      });
                                      setProgResetConfirm('');
                                      setProgResetDryRun(null);
                                      flash(
                                        true,
                                        `Progression reset completed for ${res.resetUsersCount} regular users. Backup archived at ${res.backupPath}.`
                                      );
                                      onRefreshApp();
                                    } catch (err) {
                                      flash(
                                        false,
                                        err instanceof Error ? err.message : 'Progression reset failed.'
                                      );
                                    } finally {
                                      setProgResetRunning(false);
                                    }
                                  }}
                                  className="shrink-0 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-black text-white hover:bg-rose-500 disabled:opacity-40"
                                >
                                  {progResetRunning ? 'Executing...' : 'Step 2: Approve & Execute'}
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="space-y-3 rounded-2xl border border-rose-400/35 bg-white shadow-sm dark:bg-[#0D1526] p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-xs font-extrabold tracking-wide text-rose-700 dark:text-rose-300 uppercase">
                            Remove All Non-Official Rooms (Admin Only)
                          </h4>
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            Removes all user-created rooms after saving a backup snapshot. All Official rooms and user accounts stay intact; users can create new rooms anytime.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={roomCleanupLoading}
                          onClick={async () => {
                            setRoomCleanupLoading(true);
                            try {
                              const res = await apiFetch<{
                                ok: boolean;
                                nonOfficialRoomsCount: number;
                                officialRoomsCount: number;
                                sampleRooms?: Array<{ id: string; roomCode: string; title: string; ownerPublicId?: string }>;
                                lastBackupAt?: string | null;
                              }>('/api/admin/maintenance/non-official-rooms/preview');
                              setRoomCleanupPreview({
                                nonOfficialRoomsCount: Number(res.nonOfficialRoomsCount || 0),
                                officialRoomsCount: Number(res.officialRoomsCount || 0),
                                sampleRooms: Array.isArray(res.sampleRooms) ? res.sampleRooms : [],
                                lastBackupAt: res.lastBackupAt ?? null,
                              });
                            } catch (err) {
                              flash(false, err instanceof Error ? err.message : 'Preview failed.');
                            } finally {
                              setRoomCleanupLoading(false);
                            }
                          }}
                          className="shrink-0 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-1.5 text-[11px] font-bold text-rose-800 dark:text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                        >
                          {roomCleanupLoading ? 'Loading...' : 'Preview Cleanup'}
                        </button>
                      </div>

                      {roomCleanupPreview && (
                        <div className="space-y-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/35 p-3 text-[11px]">
                          <div className="flex flex-wrap gap-3 font-mono">
                            <span className="text-rose-700 dark:text-rose-300">
                              Non-Official to Delete: <strong>{roomCleanupPreview.nonOfficialRoomsCount}</strong>
                            </span>
                            <span className="text-emerald-700 dark:text-emerald-300">
                              Official Preserved: <strong>{roomCleanupPreview.officialRoomsCount}</strong>
                            </span>
                            {roomCleanupPreview.lastBackupAt && (
                              <span className="text-slate-500 dark:text-slate-400">
                                Last Backup: {new Date(roomCleanupPreview.lastBackupAt).toLocaleString()}
                              </span>
                            )}
                          </div>
                          {roomCleanupPreview.sampleRooms.length > 0 && (
                            <div className="space-y-1 text-[10px] text-slate-700 dark:text-slate-300">
                              {roomCleanupPreview.sampleRooms.slice(0, 4).map((rm) => (
                                <div key={rm.id} className="flex justify-between rounded bg-slate-100 dark:bg-white/5 px-2 py-1">
                                  <span className="truncate">{rm.title}</span>
                                  <span className="font-mono text-slate-500 dark:text-slate-400">{rm.roomCode}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          type="text"
                          value={roomCleanupConfirm}
                          onChange={(e) => setRoomCleanupConfirm(e.target.value)}
                          placeholder="Type DELETE NON-OFFICIAL ROOMS"
                          className="min-w-0 flex-1 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 font-mono text-xs text-slate-900 dark:text-white placeholder-slate-500"
                        />
                        <button
                          type="button"
                          disabled={roomCleanupRunning || roomCleanupConfirm.trim() !== 'DELETE NON-OFFICIAL ROOMS'}
                          onClick={async () => {
                            setRoomCleanupRunning(true);
                            try {
                              const res = await apiFetch<{
                                ok: boolean;
                                deletedRoomsCount: number;
                              }>('/api/admin/maintenance/non-official-rooms/execute', {
                                method: 'POST',
                                body: JSON.stringify({ confirmationText: roomCleanupConfirm.trim() }),
                              });
                              setRoomCleanupConfirm('');
                              setRoomCleanupPreview(null);
                              flash(
                                true,
                                `Deleted ${res.deletedRoomsCount} non-official room(s). Official rooms preserved and backup saved.`
                              );
                              onRefreshApp();
                            } catch (err) {
                              flash(false, err instanceof Error ? err.message : 'Room cleanup failed.');
                            } finally {
                              setRoomCleanupRunning(false);
                            }
                          }}
                          className="shrink-0 rounded-xl bg-rose-500 px-3.5 py-2 text-xs font-black text-white hover:bg-rose-400 disabled:opacity-40"
                        >
                          {roomCleanupRunning ? 'Deleting...' : 'Delete Non-Official Rooms'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* APP BANNERS TAB (Super Admin, App Admin, Content & Gift Admin) */}
        {tab === 'banners' && (isSuperAdmin || canApprove || isContentGiftAdmin) && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-200/80 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#0D1526]">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Home Promotional Carousel Banners ({bannerSlides.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Manage swipeable 16:9 home carousel slides, posters, destinations, and order.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setBannerSlides((prev) => [
                      ...prev,
                      {
                        id: `slide-${Date.now()}`,
                        title: 'New Promotional Banner',
                        badgeText: 'Featured',
                        description: 'Join live voice rooms and win rewards!',
                        buttonText: 'Explore Now',
                        imageUrl: '/assets/banners/poster_join_room.jpg',
                        destination: 'rooms',
                        enabled: true,
                        sortOrder: prev.length + 1,
                        startsAt: null,
                        endsAt: null,
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-violet-300 bg-violet-50 px-3.5 py-2 text-xs font-bold text-violet-700 hover:bg-violet-100 dark:border-cyan-400/35 dark:bg-cyan-500/15 dark:text-cyan-200"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Slide
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nowMs = Date.now();
                    const expiredCount = bannerSlides.filter(
                      (s) => Boolean(s.endsAt && Date.parse(s.endsAt) < nowMs)
                    ).length;
                    if (expiredCount === 0) {
                      flash(true, 'No expired promotional banners found.');
                      return;
                    }
                    const remaining = bannerSlides.filter(
                      (s) => !(s.endsAt && Date.parse(s.endsAt) < nowMs)
                    );
                    if (remaining.length === 0) {
                      flash(false, 'Keep at least one active banner slide before deleting expired slides.');
                      return;
                    }
                    setBannerSlides(remaining.map((s, i) => ({ ...s, sortOrder: i + 1 })));
                    flash(
                      true,
                      `Removed ${expiredCount} expired banner${expiredCount > 1 ? 's' : ''}. Click Save & Publish Banners to apply live.`
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-200"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete Expired
                </button>
                <button
                  type="button"
                  disabled={bannerSaving}
                  onClick={handleSaveBanners}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 text-xs font-black text-white shadow disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {bannerSaving ? 'Saving...' : 'Save & Publish Banners'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {bannerSlides.map((slide, idx) => {
                const isExpiredSlide = Boolean(slide.endsAt && Date.parse(slide.endsAt) < Date.now());
                return (
                <div
                  key={slide.id}
                  className={`space-y-3 rounded-2xl border bg-white p-4 shadow-sm dark:bg-[#0D1526] ${
                    isExpiredSlide
                      ? 'border-rose-400/60 dark:border-rose-400/45'
                      : 'border-violet-200/80 dark:border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-violet-100 px-2 py-0.5 font-mono text-[11px] font-bold text-violet-700 dark:bg-white/10 dark:text-amber-300">
                        Slide #{idx + 1}
                      </span>
                      {isExpiredSlide && (
                        <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-black uppercase text-rose-600 dark:text-rose-300">
                          Expired
                        </span>
                      )}
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={slide.enabled}
                          onChange={(e) =>
                            setBannerSlides((prev) =>
                              prev.map((s, i) => (i === idx ? { ...s, enabled: e.target.checked } : s))
                            )
                          }
                        />
                        Enabled
                      </label>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          setBannerSlides((prev) => {
                            if (idx === 0) return prev;
                            const next = [...prev];
                            [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                            return next;
                          })
                        }
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/10"
                      >
                        <ChevronUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === bannerSlides.length - 1}
                        onClick={() =>
                          setBannerSlides((prev) => {
                            if (idx >= prev.length - 1) return prev;
                            const next = [...prev];
                            [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                            return next;
                          })
                        }
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/10"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={bannerSlides.length <= 1}
                        onClick={() => setBannerSlides((prev) => prev.filter((_, i) => i !== idx))}
                        className="rounded-lg bg-rose-500/15 p-1.5 text-rose-600 hover:bg-rose-500/25 disabled:opacity-35 dark:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {slide.imageUrl && (
                    <img
                      src={slide.imageUrl}
                      alt={slide.title}
                      className="aspect-[16/7] w-full rounded-xl border border-slate-200 object-cover dark:border-white/10"
                    />
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={slide.title}
                      onChange={(e) =>
                        setBannerSlides((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, title: e.target.value } : s))
                        )
                      }
                      placeholder="Headline Title"
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                    />
                    <input
                      type="text"
                      value={slide.badgeText || ''}
                      onChange={(e) =>
                        setBannerSlides((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, badgeText: e.target.value } : s))
                        )
                      }
                      placeholder="Badge Text (e.g. Limited Offer)"
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                    />
                  </div>

                  <input
                    type="text"
                    value={slide.description}
                    onChange={(e) =>
                      setBannerSlides((prev) =>
                        prev.map((s, i) => (i === idx ? { ...s, description: e.target.value } : s))
                      )
                    }
                    placeholder="Short Banner Description"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                  />

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={slide.buttonText}
                      onChange={(e) =>
                        setBannerSlides((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, buttonText: e.target.value } : s))
                        )
                      }
                      placeholder="CTA Button Label"
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                    />
                    <select
                      value={slide.destination}
                      onChange={(e) =>
                        setBannerSlides((prev) =>
                          prev.map((s, i) =>
                            i === idx
                              ? { ...s, destination: e.target.value as HomeBannerSlide['destination'] }
                              : s
                          )
                        )
                      }
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                    >
                      <option value="offer_shop">Visit Offer (Offer Shop)</option>
                      <option value="join_voice_room">Join Voice Room (Most Active)</option>
                      <option value="events">View Event</option>
                      <option value="none">No Action</option>
                      <option value="grand_offer">Grand Offer Bundles</option>
                      <option value="rooms">Voice Rooms Directory</option>
                      <option value="shop">Shop</option>
                      <option value="ranking">Ranking</option>
                      <option value="vip">VIP Center</option>
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={slide.imageUrl}
                      onChange={(e) =>
                        setBannerSlides((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, imageUrl: e.target.value } : s))
                        )
                      }
                      placeholder="Banner Image URL"
                      className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-violet-300 bg-violet-50 px-3 py-2 text-xs font-bold text-violet-700 hover:bg-violet-100 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-200">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{bannerUploadingIdx === idx ? 'Uploading...' : 'Upload'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          try {
                            setBannerUploadingIdx(idx);
                            const url = await uploadImageAsset(file, {
                              authToken,
                              maxDim: 1280,
                              quality: 0.88,
                              maxCompressedBytes: 750_000,
                            });
                            setBannerSlides((prev) =>
                              prev.map((s, i) => (i === idx ? { ...s, imageUrl: url } : s))
                            );
                            flash(true, `Banner #${idx + 1} image uploaded!`);
                          } catch (err) {
                            flash(false, err instanceof Error ? err.message : 'Banner upload failed.');
                          } finally {
                            setBannerUploadingIdx(null);
                          }
                        }}
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                        Starts At (Optional)
                      </label>
                      <input
                        type="datetime-local"
                        value={slide.startsAt ? new Date(slide.startsAt).toISOString().slice(0, 16) : ''}
                        onChange={(e) =>
                          setBannerSlides((prev) =>
                            prev.map((s, i) =>
                              i === idx
                                ? { ...s, startsAt: e.target.value ? new Date(e.target.value).toISOString() : null }
                                : s
                            )
                          )
                        }
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                        Ends At (Optional)
                      </label>
                      <input
                        type="datetime-local"
                        value={slide.endsAt ? new Date(slide.endsAt).toISOString().slice(0, 16) : ''}
                        onChange={(e) =>
                          setBannerSlides((prev) =>
                            prev.map((s, i) =>
                              i === idx
                                ? { ...s, endsAt: e.target.value ? new Date(e.target.value).toISOString() : null }
                                : s
                            )
                          )
                        }
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                      />
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          </div>
        )}

        {/* GRAND OFFERS TAB (Super Admin ONLY) */}
        {tab === 'grand_offers' && isSuperAdmin && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <form
              onSubmit={handleSaveGrandOffer}
              className="space-y-3 rounded-2xl border border-violet-200/80 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#0D1526] lg:col-span-5"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {offerEditingId ? 'Edit Grand Offer' : 'Create Grand Offer Package'}
                </h3>
                {offerEditingId && (
                  <button
                    type="button"
                    onClick={resetGrandOfferForm}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-bold text-slate-600 dark:border-white/15 dark:bg-white/5 dark:text-slate-300"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <input
                type="text"
                required
                value={offerTitle}
                onChange={(e) => setOfferTitle(e.target.value)}
                placeholder="Offer Title (e.g. Royal Launch Mega Pack)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
              />
              <input
                type="text"
                value={offerSubtitle}
                onChange={(e) => setOfferSubtitle(e.target.value)}
                placeholder="Badge / Subtitle (e.g. 50% OFF · Best Value)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
              />
              <textarea
                rows={2}
                value={offerDesc}
                onChange={(e) => setOfferDesc(e.target.value)}
                placeholder="Offer description..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
              />

              <select
                value={offerType}
                onChange={(e) => setOfferType(e.target.value as GrandOfferPackage['offerType'])}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
              >
                <option value="coins_bundle">Coins Bundle</option>
                <option value="vip_discount">VIP Discount</option>
                <option value="coins_vip_combo">Coins + VIP Combo</option>
                <option value="vip_gifts_combo">VIP + Gifts Combo</option>
                <option value="coins_cosmetics_combo">Coins + Cosmetics Combo</option>
                <option value="ultimate_combo">Ultimate Combo</option>
              </select>

              <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-white/10 dark:bg-black/30">
                <input
                  type="text"
                  value={offerPosterUrl}
                  onChange={(e) => setOfferPosterUrl(e.target.value)}
                  placeholder="Poster URL or upload"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                />
                <label className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-violet-300 bg-violet-50 px-3 py-1.5 text-[11px] font-bold text-violet-700 hover:bg-violet-100 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-200">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{offerUploading ? 'Uploading...' : 'Upload Offer Poster'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        setOfferUploading(true);
                        const url = await uploadImageAsset(file, {
                          authToken,
                          maxDim: 1200,
                          quality: 0.88,
                          maxCompressedBytes: 750_000,
                        });
                        setOfferPosterUrl(url);
                        flash(true, 'Offer poster uploaded!');
                      } catch (err) {
                        flash(false, err instanceof Error ? err.message : 'Offer poster upload failed.');
                      } finally {
                        setOfferUploading(false);
                      }
                    }}
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    Original Price (INR)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={offerOriginalInr}
                    onChange={(e) => setOfferOriginalInr(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    Offer Price (INR)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={offerPriceInr}
                    onChange={(e) => setOfferPriceInr(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    Coins
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={offerCoins}
                    onChange={(e) => setOfferCoins(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    VIP Level (0-20)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={offerVipLevel}
                    onChange={(e) => setOfferVipLevel(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    VIP Days
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={offerVipDays}
                    onChange={(e) => setOfferVipDays(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    Purchase Limit
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={offerLimit}
                    onChange={(e) => setOfferLimit(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    Sort Order
                  </label>
                  <input
                    type="number"
                    value={offerSort}
                    onChange={(e) => setOfferSort(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                  />
                </div>
                <label className="flex items-end gap-2 pb-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={offerActive}
                    onChange={(e) => setOfferActive(e.target.checked)}
                  />
                  Active
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    Starts At
                  </label>
                  <input
                    type="datetime-local"
                    value={offerStartsAt}
                    onChange={(e) => setOfferStartsAt(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    Ends At
                  </label>
                  <input
                    type="datetime-local"
                    value={offerEndsAt}
                    onChange={(e) => setOfferEndsAt(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                  />
                </div>
              </div>

              {/* Extra Rewards Builder */}
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-black/30">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    Bonus Rewards ({offerRewards.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setOfferRewards((prev) => [
                        ...prev,
                        {
                          id: `offer-rew-${Date.now()}-${prev.length}`,
                          rewardType: 'animated_gift',
                          label: 'Bonus Gift',
                          amount: 1,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-[10px] font-bold text-white"
                  >
                    <Plus className="h-3 w-3" /> Add Item
                  </button>
                </div>
                {offerRewards.map((rw, idx) => (
                  <div
                    key={rw.id}
                    className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-2 dark:border-white/10 dark:bg-[#0D1526]"
                  >
                    <select
                      value={rw.rewardType}
                      onChange={(e) => {
                        const t = e.target.value as EventRewardEntry['rewardType'];
                        setOfferRewards((prev) => prev.map((it, i) => (i === idx ? { ...it, rewardType: t } : it)));
                      }}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                    >
                      <option value="coins">Coins</option>
                      <option value="animated_gift">Animated Gift</option>
                      <option value="gift_card">Gift Card</option>
                      <option value="ring">Ring</option>
                      <option value="frame">Frame</option>
                      <option value="vip">VIP</option>
                      <option value="inventory_item">Inventory Item</option>
                    </select>
                    <input
                      type="text"
                      value={rw.label}
                      onChange={(e) =>
                        setOfferRewards((prev) =>
                          prev.map((it, i) => (i === idx ? { ...it, label: e.target.value } : it))
                        )
                      }
                      placeholder="Label"
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                    />
                    <input
                      type="number"
                      value={rw.amount ?? 1}
                      onChange={(e) =>
                        setOfferRewards((prev) =>
                          prev.map((it, i) => (i === idx ? { ...it, amount: Number(e.target.value || 1) } : it))
                        )
                      }
                      placeholder="Qty"
                      className="w-16 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setOfferRewards((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded-lg bg-rose-500/15 p-1 text-rose-600 dark:text-rose-300"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="submit"
                disabled={offerSaving || offerUploading}
                className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 py-2.5 text-xs font-black text-white shadow disabled:opacity-50"
              >
                {offerSaving ? 'Saving...' : offerEditingId ? 'Save Grand Offer' : 'Publish Grand Offer'}
              </button>
            </form>

            <div className="space-y-2.5 lg:col-span-7">
              {grandOffersList.map((offer) => (
                <div
                  key={offer.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-200/80 bg-white p-3.5 text-xs shadow-sm dark:border-white/10 dark:bg-[#0D1526]"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    {offer.posterUrl ? (
                      <img
                        src={offer.posterUrl}
                        alt={offer.title}
                        className="h-14 w-24 shrink-0 rounded-xl border border-slate-200 object-cover dark:border-white/10"
                      />
                    ) : (
                      <div className="flex h-14 w-24 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-violet-50 text-violet-600 dark:border-white/10 dark:bg-white/5 dark:text-amber-300">
                        <Gift className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-slate-900 dark:text-white">{offer.title}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            offer.active
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                              : 'bg-slate-200 text-slate-600 dark:bg-white/10 dark:text-slate-400'
                          }`}
                        >
                          {offer.active ? 'Active' : 'Paused'}
                        </span>
                      </div>
                      <div className="mt-0.5 text-slate-500 dark:text-slate-400">
                        ₹{offer.priceInr}{' '}
                        <span className="line-through opacity-60">₹{offer.originalPriceInr}</span> ·{' '}
                        {formatCompactNumber(offer.coinsAmount)} Coins
                        {offer.vipLevel > 0 ? ` · VIP ${offer.vipLevel} (${offer.vipDays}d)` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setOfferEditingId(offer.id);
                        setOfferTitle(offer.title);
                        setOfferSubtitle(offer.subtitle || '');
                        setOfferDesc(offer.description || '');
                        setOfferType(offer.offerType);
                        setOfferPosterUrl(offer.posterUrl || '');
                        setOfferOriginalInr(String(offer.originalPriceInr));
                        setOfferPriceInr(String(offer.priceInr));
                        setOfferCoins(String(offer.coinsAmount));
                        setOfferVipLevel(String(offer.vipLevel));
                        setOfferVipDays(String(offer.vipDays));
                        setOfferLimit(String(offer.purchaseLimit));
                        setOfferSort(String(offer.sortOrder));
                        setOfferActive(offer.active);
                        setOfferStartsAt(
                          offer.startsAt ? new Date(offer.startsAt).toISOString().slice(0, 16) : ''
                        );
                        setOfferEndsAt(
                          offer.endsAt ? new Date(offer.endsAt).toISOString().slice(0, 16) : ''
                        );
                        setOfferRewards(offer.extraRewards || []);
                      }}
                      className="rounded-lg bg-violet-100 px-2.5 py-1.5 text-[11px] font-bold text-violet-700 hover:bg-violet-200 dark:bg-cyan-500/20 dark:text-cyan-200"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteGrandOffer(offer.id)}
                      className="rounded-lg bg-rose-500/15 p-2 text-rose-600 hover:bg-rose-500/25 dark:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* OFFICIAL VOICE ROOMS TAB (Super Admin ONLY) */}
        {tab === 'official_rooms' && isSuperAdmin && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <form
              onSubmit={handleSaveOfficialRoom}
              className="space-y-3 rounded-2xl border border-violet-200/80 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#0D1526] lg:col-span-5"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {offRoomEditingId ? 'Edit Official Voice Room' : 'Create Official Voice Room'}
                </h3>
                {offRoomEditingId && (
                  <button
                    type="button"
                    onClick={resetOfficialRoomForm}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-bold text-slate-600 dark:border-white/15 dark:bg-white/5 dark:text-slate-300"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <input
                type="text"
                required
                value={offRoomTitle}
                onChange={(e) => setOffRoomTitle(e.target.value)}
                placeholder="Official Room Name (e.g. OG VELOCITY VIP Lounge)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
              />
              <input
                type="text"
                value={offRoomTopic}
                onChange={(e) => setOffRoomTopic(e.target.value)}
                placeholder="Room Topic / Welcome Notice"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
              />

              <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-white/10 dark:bg-black/30">
                <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                  Room DP / Cover Photo
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={offRoomDpUrl}
                    onChange={(e) => setOffRoomDpUrl(e.target.value)}
                    placeholder="DP URL or upload"
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                  />
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-violet-300 bg-violet-50 px-2.5 py-1.5 text-[11px] font-bold text-violet-700 dark:border-cyan-400/35 dark:bg-cyan-500/15 dark:text-cyan-200">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{offRoomUploading === 'dp' ? '...' : 'Upload DP'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        try {
                          setOffRoomUploading('dp');
                          const url = await uploadImageAsset(file, { authToken, maxDim: 640 });
                          setOffRoomDpUrl(url);
                          flash(true, 'Official room DP uploaded!');
                        } catch (err) {
                          flash(false, err instanceof Error ? err.message : 'DP upload failed.');
                        } finally {
                          setOffRoomUploading(null);
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    Background Theme
                  </label>
                  <select
                    value={offRoomBgThemeId}
                    onChange={(e) => setOffRoomBgThemeId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                  >
                    <option value="bg-lv1-midnight-black">Midnight Black (Lv.1)</option>
                    {bgsList.map((bg) => (
                      <option key={String(bg.id)} value={String(bg.id)}>
                        {String(bg.name || bg.id)}
                      </option>
                    ))}
                  </select>
                </div>
                {!offRoomEditingId ? (
                  <div>
                    <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                      Seat Capacity
                    </label>
                    <select
                      value={offRoomCapacity}
                      onChange={(e) => setOffRoomCapacity(Number(e.target.value) === 10 ? 10 : 15)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                    >
                      <option value={10}>10 Seats</option>
                      <option value={15}>15 Seats</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                      Room Status
                    </label>
                    <select
                      value={offRoomStatus}
                      onChange={(e) => setOffRoomStatus(e.target.value as 'active' | 'closed')}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                    >
                      <option value="active">Active</option>
                      <option value="closed">Closed</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={offRoomBgUrl}
                  onChange={(e) => setOffRoomBgUrl(e.target.value)}
                  placeholder="Custom Background Image URL (optional)"
                  className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                />
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-violet-300 bg-violet-50 px-3 py-2 text-[11px] font-bold text-violet-700 dark:border-cyan-400/35 dark:bg-cyan-500/15 dark:text-cyan-200">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{offRoomUploading === 'bg' ? '...' : 'BG'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        setOffRoomUploading('bg');
                        const url = await uploadImageAsset(file, { authToken, maxDim: 1280 });
                        setOffRoomBgUrl(url);
                        flash(true, 'Room background uploaded!');
                      } catch (err) {
                        flash(false, err instanceof Error ? err.message : 'Background upload failed.');
                      } finally {
                        setOffRoomUploading(null);
                      }
                    }}
                  />
                </label>
              </div>

              {!offRoomEditingId && (
                <input
                  type="text"
                  value={offRoomOwnerUid}
                  onChange={(e) => setOffRoomOwnerUid(e.target.value)}
                  placeholder="Owner UID / Public ID (optional, defaults to Super Admin)"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                />
              )}

              <button
                type="submit"
                disabled={offRoomSaving || Boolean(offRoomUploading)}
                className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 py-2.5 text-xs font-black text-white shadow disabled:opacity-50"
              >
                {offRoomSaving
                  ? 'Saving...'
                  : offRoomEditingId
                    ? 'Save Official Room'
                    : 'Create Official Voice Room'}
              </button>
            </form>

            <div className="space-y-2.5 lg:col-span-7">
              {adminRooms
                .filter((rm) => Boolean(rm.isOfficial))
                .map((rm) => {
                  const isClosed = String(rm.status || 'active') === 'closed';
                  return (
                    <div
                      key={String(rm.id)}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-200/80 bg-white p-3.5 text-xs shadow-sm dark:border-white/10 dark:bg-[#0D1526]"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        {rm.dpUrl ? (
                          <img
                            src={String(rm.dpUrl)}
                            alt={String(rm.title)}
                            className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 object-cover dark:border-white/10"
                          />
                        ) : (
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white">
                            <Crown className="h-5 w-5" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {String(rm.title)}
                            </span>
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                              ID {String(rm.roomCode || rm.id)}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                isClosed
                                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                                  : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                              }`}
                            >
                              {isClosed ? 'Closed' : 'Active'}
                            </span>
                          </div>
                          <div className="mt-0.5 text-slate-500 dark:text-slate-400">
                            {String(rm.topic || 'Official Room')} · Live: {Number(rm.liveCount || 0)} ·{' '}
                            {Number(rm.seatCapacity || 15)} Seats
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setOffRoomEditingId(String(rm.id));
                            setOffRoomTitle(String(rm.title || ''));
                            setOffRoomTopic(String(rm.topic || ''));
                            setOffRoomDpUrl(String(rm.dpUrl || ''));
                            setOffRoomBgThemeId(String(rm.bgThemeId || 'bg-lv1-midnight-black'));
                            setOffRoomBgUrl(String(rm.bgUrl || ''));
                            setOffRoomCapacity(Number(rm.seatCapacity) === 10 ? 10 : 15);
                            setOffRoomStatus(isClosed ? 'closed' : 'active');
                          }}
                          className="rounded-lg bg-violet-100 px-2.5 py-1.5 text-[11px] font-bold text-violet-700 hover:bg-violet-200 dark:bg-cyan-500/20 dark:text-cyan-200"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleOfficialRoomStatus(String(rm.id), isClosed ? 'active' : 'closed')
                          }
                          className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                            isClosed
                              ? 'bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-300'
                              : 'bg-rose-500/15 text-rose-600 hover:bg-rose-500/25 dark:text-rose-300'
                          }`}
                        >
                          {isClosed ? 'Activate' : 'Close'}
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        {/* GLOBAL APP THEME TAB (Super Admin ONLY) */}
        {tab === 'theme' && isSuperAdmin && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-200/80 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#0D1526]">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Global App Theme Manager (Light &amp; Dark Tokens)
                  </h2>
                  {themeHasDraft && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                      Unpublished Draft
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Save draft to preview, publish live to push CSS tokens to all users in real time, or restore defaults.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={themeSaving}
                  onClick={handleRestoreDefaultTheme}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-white/5 dark:text-slate-200"
                >
                  Restore Default
                </button>
                <button
                  type="button"
                  disabled={themeSaving}
                  onClick={() => handleSaveTheme(false)}
                  className="rounded-xl border border-violet-300 bg-violet-50 px-3.5 py-2 text-xs font-bold text-violet-700 hover:bg-violet-100 dark:border-cyan-400/35 dark:bg-cyan-500/15 dark:text-cyan-200"
                >
                  Save Draft
                </button>
                {themeHasDraft && (
                  <button
                    type="button"
                    disabled={themeSaving}
                    onClick={handlePublishDraftTheme}
                    className="rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-black text-slate-950"
                  >
                    Publish Saved Draft
                  </button>
                )}
                <button
                  type="button"
                  disabled={themeSaving}
                  onClick={() => handleSaveTheme(true)}
                  className="rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 text-xs font-black text-white shadow disabled:opacity-50"
                >
                  {themeSaving ? 'Saving...' : 'Save & Publish Live'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {(['light', 'dark'] as const).map((mode) => {
                const palette = themeDraft[mode];
                const tokenFields: Array<{ key: keyof ThemePaletteTokens; label: string }> = [
                  { key: 'bgGradient', label: 'Background Gradient / Color' },
                  { key: 'cardBg', label: 'Card Surface Color' },
                  { key: 'cardBorder', label: 'Card Border' },
                  { key: 'primaryAccent', label: 'Primary Accent' },
                  { key: 'secondaryAccent', label: 'Secondary Accent' },
                  { key: 'buttonGradient', label: 'Button Gradient / Color' },
                  { key: 'textPrimary', label: 'Primary Text' },
                  { key: 'textSecondary', label: 'Secondary Text' },
                  { key: 'navbarBg', label: 'Bottom Navbar Surface' },
                ];
                return (
                  <div
                    key={mode}
                    className="space-y-3 rounded-2xl border border-violet-200/80 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#0D1526]"
                  >
                    <h3 className="font-display text-sm font-bold uppercase text-slate-900 dark:text-white">
                      {mode === 'light' ? 'Light Mode Tokens (Default)' : 'Dark Mode Tokens'}
                    </h3>

                    {/* Live Mini Preview */}
                    <div
                      className="rounded-2xl border p-3.5"
                      style={{
                        background: palette.bgGradient,
                        borderColor: palette.cardBorder,
                      }}
                    >
                      <div
                        className="rounded-xl border p-3 shadow-sm"
                        style={{
                          background: palette.cardBg,
                          borderColor: palette.cardBorder,
                        }}
                      >
                        <div className="text-xs font-extrabold" style={{ color: palette.textPrimary }}>
                          {mode === 'light' ? 'Light Mode Live Preview' : 'Dark Mode Live Preview'}
                        </div>
                        <div className="mt-0.5 text-[11px]" style={{ color: palette.textSecondary }}>
                          Card surface, typography, and button tokens
                        </div>
                        <div className="mt-2.5 flex items-center gap-2">
                          <span
                            className="rounded-lg px-3 py-1 text-[11px] font-bold text-slate-900 dark:text-white"
                            style={{ background: palette.buttonGradient }}
                          >
                            Primary Action
                          </span>
                          <span className="text-[11px] font-bold" style={{ color: palette.primaryAccent }}>
                            Accent Link
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {tokenFields.map((tf) => {
                        const val = palette[tf.key];
                        const isHex = /^#[0-9a-fA-F]{6}$/.test(val.trim());
                        return (
                          <div key={tf.key} className="grid grid-cols-12 items-center gap-2">
                            <label className="col-span-4 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                              {tf.label}
                            </label>
                            <div className="col-span-8 flex items-center gap-1.5">
                              {isHex && (
                                <input
                                  type="color"
                                  value={val.trim()}
                                  onChange={(e) =>
                                    setThemeDraft((prev) => ({
                                      ...prev,
                                      [mode]: { ...prev[mode], [tf.key]: e.target.value },
                                    }))
                                  }
                                  className="h-8 w-8 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-transparent p-0.5 dark:border-white/15"
                                />
                              )}
                              <input
                                type="text"
                                value={val}
                                onChange={(e) =>
                                  setThemeDraft((prev) => ({
                                    ...prev,
                                    [mode]: { ...prev[mode], [tf.key]: e.target.value },
                                  }))
                                }
                                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== ADMIN MUSIC MANAGEMENT ==================== */}
        {tab === 'music' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-200/80 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#0D1526]">
              <div>
                <h2 className="flex items-center gap-2 font-display text-lg font-black text-slate-900 dark:text-white">
                  <Music2 className="h-5 w-5 text-violet-600 dark:text-violet-300" />
                  <span>Music Management</span>
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Upload, preview, enable/disable, replace, or delete official music tracks playable in Voice Rooms. Regular users cannot upload tracks.
                </p>
              </div>
              <span className="rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-extrabold text-violet-700 dark:border-violet-400/30 dark:bg-violet-500/15 dark:text-violet-200">
                {adminMusicTracks.filter((t) => t.enabled !== false).length} Active / {adminMusicTracks.length} Total
              </span>
            </div>

            <div className="grid gap-5 lg:grid-cols-12">
              {/* Upload / Edit Form */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!musicTitle.trim()) {
                    flash(false, 'Please enter a music name.');
                    return;
                  }
                  if (!musicAudioUrl.trim()) {
                    flash(false, 'Please upload an audio file first.');
                    return;
                  }
                  setMusicSaving(true);
                  try {
                    const res = await apiFetch<{ tracks: typeof adminMusicTracks }>('/api/admin/music', {
                      method: 'POST',
                      body: JSON.stringify({
                        id: musicEditingId || undefined,
                        title: musicTitle.trim(),
                        artist: musicArtist.trim() || 'OG VELOCITY',
                        audioUrl: musicAudioUrl.trim(),
                        mimeType: musicMimeType,
                        fileSizeBytes: musicFileSize,
                        durationSec: musicDurationSec,
                        enabled: musicEnabled,
                      }),
                    });
                    setAdminMusicTracks(Array.isArray(res.tracks) ? res.tracks : []);
                    flash(true, musicEditingId ? 'Music track updated.' : 'Music track uploaded to official library.');
                    setMusicEditingId(null);
                    setMusicTitle('');
                    setMusicArtist('OG VELOCITY');
                    setMusicAudioUrl('');
                    setMusicFileSize(0);
                    setMusicDurationSec(0);
                    setMusicEnabled(true);
                    onRefreshApp();
                  } catch (err) {
                    flash(false, err instanceof Error ? err.message : 'Failed to save music track.');
                  } finally {
                    setMusicSaving(false);
                  }
                }}
                className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-5 dark:border-white/10 dark:bg-[#0D1526]"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    {musicEditingId ? 'Edit / Replace Track' : 'Upload New Track'}
                  </h3>
                  {musicEditingId && (
                    <button
                      type="button"
                      onClick={() => {
                        setMusicEditingId(null);
                        setMusicTitle('');
                        setMusicArtist('OG VELOCITY');
                        setMusicAudioUrl('');
                        setMusicFileSize(0);
                        setMusicDurationSec(0);
                        setMusicEnabled(true);
                      }}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/10"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300">
                    Audio File (MP3, WAV, M4A, AAC, OGG, WebM · Max 25 MB)
                  </label>
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-violet-300 bg-violet-50/70 px-3 py-3 text-xs font-extrabold text-violet-700 transition hover:bg-violet-100/70 dark:border-violet-400/40 dark:bg-violet-500/10 dark:text-violet-200">
                    <Upload className="h-4 w-4" />
                    <span>
                      {musicUploading
                        ? `Uploading (${musicUploadPct}%)...`
                        : musicAudioUrl
                          ? 'Replace Audio File'
                          : 'Choose Audio File'}
                    </span>
                    <input
                      type="file"
                      disabled={musicUploading}
                      accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/webm,audio/mp4,audio/aac,audio/m4a,.mp3,.wav,.m4a,.aac,.ogg,.webm"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        if (file.size > 25 * 1024 * 1024) {
                          flash(false, 'Audio file exceeds 25 MB maximum size.');
                          return;
                        }
                        setMusicUploading(true);
                        setMusicUploadPct(10);
                        try {
                          const probedSec = await new Promise<number>((resolve) => {
                            try {
                              const url = URL.createObjectURL(file);
                              const probe = new Audio(url);
                              let done = false;
                              const finish = (v: number) => {
                                if (done) return;
                                done = true;
                                URL.revokeObjectURL(url);
                                resolve(Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
                              };
                              const t = window.setTimeout(() => finish(0), 2500);
                              probe.onloadedmetadata = () => {
                                window.clearTimeout(t);
                                finish(probe.duration);
                              };
                              probe.onerror = () => {
                                window.clearTimeout(t);
                                finish(0);
                              };
                            } catch {
                              resolve(0);
                            }
                          });
                          const uploadedUrl = await uploadAudioFile(file, {
                            authToken: activeAdminTokenRef.current,
                            maxBytes: 25 * 1024 * 1024,
                            onProgress: (pct) => setMusicUploadPct(pct),
                          });
                          setMusicAudioUrl(uploadedUrl);
                          setMusicMimeType(file.type || 'audio/mpeg');
                          setMusicFileSize(file.size);
                          setMusicDurationSec(probedSec);
                          if (!musicTitle.trim()) {
                            setMusicTitle(file.name.replace(/\.[^/.]+$/, '').slice(0, 100));
                          }
                          flash(true, 'Audio uploaded! Preview below and click Save Track.');
                        } catch (err) {
                          flash(false, err instanceof Error ? err.message : 'Audio upload failed.');
                        } finally {
                          setMusicUploading(false);
                        }
                      }}
                    />
                  </label>
                </div>

                {musicAudioUrl && (
                  <div className="rounded-xl border border-emerald-300/50 bg-emerald-50/70 p-2.5 dark:border-emerald-400/25 dark:bg-emerald-500/10">
                    <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                      <span>Audio Preview Ready</span>
                      <span>
                        {musicDurationSec > 0
                          ? `${Math.floor(musicDurationSec / 60)}:${String(musicDurationSec % 60).padStart(2, '0')}`
                          : ''}{' '}
                        {musicFileSize > 0 ? `· ${(musicFileSize / (1024 * 1024)).toFixed(1)} MB` : ''}
                      </span>
                    </div>
                    <audio controls preload="metadata" src={musicAudioUrl} className="h-9 w-full" />
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300">
                    Music Name
                  </label>
                  <input
                    type="text"
                    value={musicTitle}
                    onChange={(e) => setMusicTitle(e.target.value)}
                    maxLength={120}
                    placeholder="e.g. Midnight Velocity Chill"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300">
                    Artist Name
                  </label>
                  <input
                    type="text"
                    value={musicArtist}
                    onChange={(e) => setMusicArtist(e.target.value)}
                    maxLength={100}
                    placeholder="e.g. OG VELOCITY Official"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                  />
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 dark:border-white/10 dark:bg-black/30 dark:text-slate-200">
                  <span>Enabled in Voice Room Music Library</span>
                  <input
                    type="checkbox"
                    checked={musicEnabled}
                    onChange={(e) => setMusicEnabled(e.target.checked)}
                    className="h-4 w-4 accent-violet-600"
                  />
                </label>

                <button
                  type="submit"
                  disabled={musicSaving || musicUploading || !musicAudioUrl || !musicTitle.trim()}
                  className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 py-2.5 text-xs font-black text-white shadow transition hover:opacity-95 disabled:opacity-50"
                >
                  {musicSaving
                    ? 'Saving...'
                    : musicEditingId
                      ? 'Save Changes & Replace'
                      : 'Publish Track to Library'}
                </button>
              </form>

              {/* Track List */}
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-7 dark:border-white/10 dark:bg-[#0D1526]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Official Music Catalog
                  </h3>
                  <div className="relative min-w-[200px]">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={musicSearch}
                      onChange={(e) => setMusicSearch(e.target.value)}
                      placeholder="Filter by title or artist..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                    />
                  </div>
                </div>

                {adminMusicTracks.filter((t) => {
                  const q = musicSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    t.title.toLowerCase().includes(q) ||
                    String(t.artist || '').toLowerCase().includes(q)
                  );
                }).length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
                    No music tracks yet. Upload an audio file using the form on the left.
                  </div>
                ) : (
                  <div className="max-h-[600px] space-y-2.5 overflow-y-auto pr-1">
                    {adminMusicTracks
                      .filter((t) => {
                        const q = musicSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          t.title.toLowerCase().includes(q) ||
                          String(t.artist || '').toLowerCase().includes(q)
                        );
                      })
                      .map((track) => {
                        const isEnabled = track.enabled !== false;
                        return (
                          <div
                            key={track.id}
                            className={`rounded-xl border p-3 transition ${
                              isEnabled
                                ? 'border-slate-200 bg-slate-50/80 dark:border-white/10 dark:bg-black/25'
                                : 'border-amber-300/50 bg-amber-50/40 opacity-80 dark:border-amber-400/20 dark:bg-amber-500/5'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="truncate text-xs font-black text-slate-900 dark:text-white">
                                    {track.title}
                                  </span>
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                                      isEnabled
                                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                    }`}
                                  >
                                    {isEnabled ? 'Enabled' : 'Disabled'}
                                  </span>
                                </div>
                                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                  {track.artist || 'OG VELOCITY'}
                                  {track.durationSec
                                    ? ` · ${Math.floor(track.durationSec / 60)}:${String(track.durationSec % 60).padStart(2, '0')}`
                                    : ''}
                                  {track.fileSizeBytes
                                    ? ` · ${(track.fileSizeBytes / (1024 * 1024)).toFixed(1)} MB`
                                    : ''}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      const res = await apiFetch<{ tracks: typeof adminMusicTracks }>(
                                        `/api/admin/music/${encodeURIComponent(track.id)}/toggle`,
                                        {
                                          method: 'PATCH',
                                          body: JSON.stringify({ enabled: !isEnabled }),
                                        }
                                      );
                                      setAdminMusicTracks(Array.isArray(res.tracks) ? res.tracks : []);
                                      flash(true, !isEnabled ? 'Track enabled.' : 'Track disabled.');
                                    } catch (err) {
                                      flash(false, err instanceof Error ? err.message : 'Toggle failed.');
                                    }
                                  }}
                                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                                    isEnabled
                                      ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200'
                                      : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200'
                                  }`}
                                >
                                  {isEnabled ? 'Disable' : 'Enable'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMusicEditingId(track.id);
                                    setMusicTitle(track.title);
                                    setMusicArtist(track.artist || 'OG VELOCITY');
                                    setMusicAudioUrl(track.audioUrl);
                                    setMusicMimeType(track.mimeType || 'audio/mpeg');
                                    setMusicFileSize(Number(track.fileSizeBytes || 0));
                                    setMusicDurationSec(Number(track.durationSec || 0));
                                    setMusicEnabled(track.enabled !== false);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-violet-300 bg-violet-50 px-2.5 py-1 text-[11px] font-bold text-violet-700 hover:bg-violet-100 dark:border-violet-400/30 dark:bg-violet-500/15 dark:text-violet-200"
                                >
                                  <Edit3 className="h-3 w-3" />
                                  <span>Replace / Edit</span>
                                </button>
                                {musicConfirmDeleteId === track.id ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          const res = await apiFetch<{ tracks: typeof adminMusicTracks }>(
                                            `/api/admin/music/${encodeURIComponent(track.id)}`,
                                            { method: 'DELETE' }
                                          );
                                          setAdminMusicTracks(Array.isArray(res.tracks) ? res.tracks : []);
                                          setMusicConfirmDeleteId(null);
                                          if (musicEditingId === track.id) setMusicEditingId(null);
                                          flash(true, 'Track deleted permanently.');
                                        } catch (err) {
                                          flash(false, err instanceof Error ? err.message : 'Delete failed.');
                                        }
                                      }}
                                      className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-black text-white"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setMusicConfirmDeleteId(null)}
                                      className="rounded-lg border border-slate-300 px-2 py-1 text-[11px] font-bold text-slate-600 dark:border-white/15 dark:text-slate-300"
                                    >
                                      No
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setMusicConfirmDeleteId(track.id)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-200"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="mt-2.5">
                              <audio controls preload="none" src={track.audioUrl} className="h-8 w-full" />
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== ADMIN TERMS & CONDITIONS AND GAME RULES ==================== */}
        {tab === 'rules' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-200/80 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#0D1526]">
              <div>
                <h2 className="flex items-center gap-2 font-display text-lg font-black text-slate-900 dark:text-white">
                  <BookOpen className="h-5 w-5 text-violet-600 dark:text-violet-300" />
                  <span>Terms &amp; Conditions and Game Rules</span>
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Create, edit, preview, and publish Terms, Community Guidelines, Voice/Gifting Rules, and Game Rules (Ludo, Chess, Carrom, 8 Ball Pool) live without rebuilding the app.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRuleEditingSlug(null);
                  setRuleSlugInput('');
                  setRuleTitleInput('');
                  setRuleCategoryInput('policy');
                  setRuleSortOrder((adminRulesDocs.length + 1) * 10);
                  setRuleContentInput('');
                  setRulePublished(true);
                  setRuleRequiresAck(false);
                  setRuleBumpVersion(true);
                  setRulePreviewMode(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-3.5 py-2 text-xs font-black text-white shadow hover:opacity-95"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Document</span>
              </button>
            </div>

            <div className="grid gap-5 lg:grid-cols-12">
              {/* Document List */}
              <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm lg:col-span-4 dark:border-white/10 dark:bg-[#0D1526]">
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="text-xs font-black uppercase text-slate-600 dark:text-slate-300">
                    Documents ({adminRulesDocs.length})
                  </span>
                </div>
                <div className="max-h-[640px] space-y-1.5 overflow-y-auto pr-1">
                  {adminRulesDocs.map((doc) => {
                    const selected = ruleEditingSlug === doc.slug;
                    return (
                      <button
                        key={doc.slug}
                        type="button"
                        onClick={() => {
                          setRuleEditingSlug(doc.slug);
                          setRuleSlugInput(doc.slug);
                          setRuleTitleInput(doc.title);
                          setRuleCategoryInput(doc.category);
                          setRuleSortOrder(doc.sortOrder);
                          setRuleContentInput(doc.content);
                          setRulePublished(doc.published);
                          setRuleRequiresAck(doc.requiresAcknowledgement);
                          setRuleBumpVersion(true);
                          setRuleConfirmDeleteSlug(null);
                        }}
                        className={`w-full rounded-xl border p-2.5 text-left transition ${
                          selected
                            ? 'border-violet-500 bg-violet-50 shadow-sm dark:border-violet-400/60 dark:bg-violet-500/15'
                            : 'border-slate-200 bg-slate-50/70 hover:border-violet-300 dark:border-white/10 dark:bg-black/25 dark:hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-black text-slate-900 dark:text-white">
                            {doc.title}
                          </span>
                          <span className="shrink-0 rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-700 dark:bg-white/10 dark:text-slate-300">
                            v{doc.version}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                          <span className="uppercase">
                            {doc.category === 'game_rule'
                              ? 'Game Rule'
                              : doc.category === 'community'
                                ? 'Community'
                                : 'Policy'}
                          </span>
                          <span className={doc.published ? 'font-bold text-emerald-600 dark:text-emerald-300' : 'font-bold text-amber-600 dark:text-amber-300'}>
                            {doc.published ? 'Published' : 'Draft'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Editor / Preview */}
              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-8 dark:border-white/10 dark:bg-[#0D1526]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-white/10">
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      {ruleEditingSlug ? `Editing: ${ruleTitleInput || ruleEditingSlug}` : 'Create New Rule Document'}
                    </h3>
                    {ruleEditingSlug && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Slug: <span className="font-mono">{ruleEditingSlug}</span>
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRulePreviewMode((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        rulePreviewMode
                          ? 'border-violet-500 bg-violet-600 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-white/5 dark:text-slate-200'
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>{rulePreviewMode ? 'Back to Editor' : 'Preview'}</span>
                    </button>

                    {ruleEditingSlug && (
                      ruleConfirmDeleteSlug === ruleEditingSlug ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await apiFetch<{ documents: typeof adminRulesDocs }>(
                                  `/api/admin/rules/${encodeURIComponent(ruleEditingSlug)}`,
                                  { method: 'DELETE' }
                                );
                                setAdminRulesDocs(Array.isArray(res.documents) ? res.documents : []);
                                setRuleEditingSlug(null);
                                setRuleSlugInput('');
                                setRuleTitleInput('');
                                setRuleContentInput('');
                                setRuleConfirmDeleteSlug(null);
                                flash(true, 'Rule document deleted.');
                              } catch (err) {
                                flash(false, err instanceof Error ? err.message : 'Failed to delete document.');
                              }
                            }}
                            className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-black text-white"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setRuleConfirmDeleteSlug(null)}
                            className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-600 dark:border-white/15 dark:text-slate-300"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setRuleConfirmDeleteSlug(ruleEditingSlug)}
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-200"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      )
                    )}
                  </div>
                </div>

                {rulePreviewMode ? (
                  <div className="space-y-3 rounded-2xl border border-violet-200/80 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-black/30">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5 dark:border-white/10">
                      <h4 className="font-display text-base font-black text-slate-900 dark:text-white">
                        {ruleTitleInput || 'Untitled Document'}
                      </h4>
                      <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-[10px] font-extrabold text-violet-700 dark:bg-violet-500/20 dark:text-violet-200">
                        {ruleCategoryInput === 'game_rule'
                          ? 'Game Rule'
                          : ruleCategoryInput === 'community'
                            ? 'Community'
                            : 'Policy'}
                      </span>
                    </div>
                    <div className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                      {ruleContentInput || 'No content yet.'}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300">
                          Document Title
                        </label>
                        <input
                          type="text"
                          value={ruleTitleInput}
                          onChange={(e) => setRuleTitleInput(e.target.value)}
                          placeholder="e.g. Ludo Game Rules"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300">
                          Category
                        </label>
                        <select
                          value={ruleCategoryInput}
                          onChange={(e) =>
                            setRuleCategoryInput(e.target.value as 'policy' | 'community' | 'game_rule')
                          }
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                        >
                          <option value="policy">Policy &amp; Terms</option>
                          <option value="community">Community &amp; Safety</option>
                          <option value="game_rule">Game Rules</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300">
                          Slug Identifier {ruleEditingSlug ? '(Locked)' : '(Auto if blank)'}
                        </label>
                        <input
                          type="text"
                          disabled={Boolean(ruleEditingSlug)}
                          value={ruleSlugInput}
                          onChange={(e) => setRuleSlugInput(e.target.value)}
                          placeholder="e.g. ludo-rules"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 disabled:opacity-60 dark:border-white/15 dark:bg-black/40 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300">
                          Display Sort Order
                        </label>
                        <input
                          type="number"
                          value={ruleSortOrder}
                          onChange={(e) => setRuleSortOrder(Number(e.target.value) || 0)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300">
                        Rule Content
                      </label>
                      <textarea
                        rows={12}
                        value={ruleContentInput}
                        onChange={(e) => setRuleContentInput(e.target.value)}
                        placeholder="Write clear terms, eligibility, fair-play rules, and guidelines..."
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                      />
                    </div>

                    <div className="flex flex-wrap gap-4 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2.5 text-xs font-bold text-slate-700 dark:border-white/10 dark:bg-black/25 dark:text-slate-200">
                      <label className="flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={rulePublished}
                          onChange={(e) => setRulePublished(e.target.checked)}
                          className="h-4 w-4 accent-violet-600"
                        />
                        <span>Published (Visible to Users)</span>
                      </label>
                      <label className="flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={ruleRequiresAck}
                          onChange={(e) => setRuleRequiresAck(e.target.checked)}
                          className="h-4 w-4 accent-violet-600"
                        />
                        <span>Require User Acknowledgement</span>
                      </label>
                      <label className="flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={ruleBumpVersion}
                          onChange={(e) => setRuleBumpVersion(e.target.checked)}
                          className="h-4 w-4 accent-violet-600"
                        />
                        <span>Increment Version Number</span>
                      </label>
                    </div>
                  </div>
                )}

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={ruleSaving || !ruleTitleInput.trim() || !ruleContentInput.trim()}
                    onClick={async () => {
                      setRuleSaving(true);
                      try {
                        const res = await apiFetch<{
                          document: (typeof adminRulesDocs)[number];
                          documents: typeof adminRulesDocs;
                        }>('/api/admin/rules', {
                          method: 'POST',
                          body: JSON.stringify({
                            slug: ruleEditingSlug || ruleSlugInput.trim() || undefined,
                            title: ruleTitleInput.trim(),
                            category: ruleCategoryInput,
                            sortOrder: ruleSortOrder,
                            content: ruleContentInput.trim(),
                            published: rulePublished,
                            requiresAcknowledgement: ruleRequiresAck,
                            bumpVersion: ruleBumpVersion,
                          }),
                        });
                        setAdminRulesDocs(Array.isArray(res.documents) ? res.documents : []);
                        if (res.document?.slug) {
                          setRuleEditingSlug(res.document.slug);
                          setRuleSlugInput(res.document.slug);
                        }
                        flash(true, `Published "${res.document?.title || ruleTitleInput}" (v${res.document?.version || 1}) live.`);
                      } catch (err) {
                        flash(false, err instanceof Error ? err.message : 'Failed to publish rule document.');
                      } finally {
                        setRuleSaving(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2.5 text-xs font-black text-white shadow transition hover:opacity-95 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{ruleSaving ? 'Publishing...' : 'Save & Publish Live'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Older QR Version Preview Modal */}
      {previewQrVersion && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setPreviewQrVersion(null)}
        >
          <div
            className="w-full max-w-sm space-y-3 rounded-3xl border border-amber-400/35 bg-white shadow-sm dark:bg-[#0D1526] p-5 text-center text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                QR Audit Version v{previewQrVersion.versionNumber}
              </span>
              <button
                type="button"
                onClick={() => setPreviewQrVersion(null)}
                className="rounded-lg p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {(previewQrVersion.qrPreviewDataUrl || previewQrVersion.customQrDataUrl) && (
              <div className="mx-auto inline-block rounded-2xl bg-white p-3">
                <img
                  src={previewQrVersion.qrPreviewDataUrl || previewQrVersion.customQrDataUrl || ''}
                  alt={`QR Version ${previewQrVersion.versionNumber}`}
                  className="h-52 w-52 object-contain"
                />
              </div>
            )}
            <div className="space-y-1 text-left rounded-xl bg-slate-50 dark:bg-black/35 p-3">
              <div className="font-bold text-slate-900 dark:text-white">{previewQrVersion.accountName}</div>
              <div className="font-mono text-cyan-700 dark:text-cyan-300">{previewQrVersion.upiId}</div>
              <div className="text-slate-500 dark:text-slate-400">
                Provider: {previewQrVersion.provider} · Screens: {(previewQrVersion.screens || []).join(', ')}
              </div>
              <div className="text-slate-500 dark:text-slate-400">
                Updated by {previewQrVersion.updatedByName || 'Super Admin'} on{' '}
                {new Date(previewQrVersion.createdAt).toLocaleString()}
              </div>
              {previewQrVersion.changeSummary && (
                <div className="text-amber-800 dark:text-amber-200">{previewQrVersion.changeSummary}</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* User Detailed Inspector & Admin Notes Modal */}
      {inspectModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setInspectModal(null)}
        >
          <div
            className="zayro-scroll max-h-[88dvh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-3xl border border-cyan-400/35 bg-white shadow-sm dark:bg-[#0D1526] p-5 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  User Inspector · {String(inspectModal.user?.name || 'Player')} (
                  {String(inspectModal.user?.publicId || inspectModal.user?.uid || '')})
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {String(inspectModal.user?.email || '')} · Role:{' '}
                  <strong className="text-amber-700 dark:text-amber-300 uppercase">{String(inspectModal.user?.role || '')}</strong>
                </p>
              </div>
              <button type="button" onClick={() => setInspectModal(null)}>
                <X className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              </button>
            </div>

            {inspectModal.banReason && (
              <div className="rounded-xl border border-rose-400/30 bg-rose-500/15 px-3 py-2 text-rose-800 dark:text-rose-200">
                Moderation Reason: {inspectModal.banReason}
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-slate-50 dark:bg-black/35 p-3">
                <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase">Coins</div>
                <div className="font-mono text-sm font-black text-amber-700 dark:text-amber-300">
                  {Number(inspectModal.user?.coins ?? 0).toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-black/35 p-3">
                <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase">VIP</div>
                <div className="font-mono text-sm font-black text-purple-700 dark:text-purple-300">
                  Lv.{Number(inspectModal.user?.vipLevel ?? 0)} ({String(inspectModal.user?.vipStatus || 'Not Active')})
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-black/35 p-3">
                <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase">Inventory Items</div>
                <div className="font-mono text-sm font-black text-cyan-700 dark:text-cyan-300">
                  {inspectModal.inventory.length}
                </div>
              </div>
            </div>

            {inspectModal.effectivePermissions.length > 0 && (
              <div>
                <div className="mb-1 font-bold text-purple-700 dark:text-purple-300">Effective RBAC Permissions</div>
                <div className="flex flex-wrap gap-1">
                  {inspectModal.effectivePermissions.map((p) => (
                    <span key={p} className="rounded bg-purple-500/20 px-2 py-0.5 font-mono text-[10px] text-purple-800 dark:text-purple-200">
                      {p}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 p-3">
              <div className="mb-1.5 font-bold text-amber-700 dark:text-amber-300">
                Top Guards (Total: {formatCompactNumber(inspectModal.totalGuardCoins ?? 0)} C)
              </div>
              {!inspectModal.guards || inspectModal.guards.length === 0 ? (
                <div className="text-[11px] text-slate-500 dark:text-slate-400">No guards yet for this user.</div>
              ) : (
                <div className="space-y-1">
                  {inspectModal.guards.slice(0, 5).map((g) => (
                    <div key={g.uid} className="flex items-center justify-between rounded-lg bg-slate-100 dark:bg-white/5 px-2.5 py-1.5">
                      <span>
                        <strong className="text-amber-700 dark:text-amber-300">#{g.rank}</strong> {g.name}{' '}
                        <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">({g.publicId})</span>
                      </span>
                      <span className="font-mono text-[11px] text-cyan-700 dark:text-cyan-300">
                        {formatCompactNumber(g.totalCoins)} C · {g.giftCount} gifts
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form onSubmit={handleAddAdminNote} className="space-y-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 p-3">
              <div className="font-bold text-cyan-700 dark:text-cyan-300">Admin Notes ({inspectModal.adminNotes.length})</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newAdminNote}
                  onChange={(e) => setNewAdminNote(e.target.value)}
                  placeholder="Add internal investigation or moderation note..."
                  className="flex-1 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-cyan-500 px-3.5 py-2 font-black text-slate-950"
                >
                  Save Note
                </button>
              </div>
              <div className="max-h-36 space-y-1.5 overflow-y-auto">
                {inspectModal.adminNotes.map((n) => (
                  <div key={n.id} className="rounded-lg bg-slate-100 dark:bg-white/5 px-3 py-1.5">
                    <div className="text-slate-900 dark:text-white">{n.note}</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      {n.authorName} · {new Date(n.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Screenshot Lightbox */}
      {previewScreenshot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setPreviewScreenshot(null)}
        >
          <div className="relative max-w-lg" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setPreviewScreenshot(null)}
              className="absolute -top-3 -right-3 rounded-full bg-white p-1.5 text-slate-950 shadow-lg"
            >
              <X className="h-4 w-4" />
            </button>
            <img src={previewScreenshot} alt="Payment Proof" className="max-h-[82dvh] rounded-2xl" />
          </div>
        </div>
      )}

      {/* Super Admin VIP Status Modal */}
      {vipOverrideTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <form
            onSubmit={handleSubmitVipOverride}
            className="w-full max-w-sm space-y-3 rounded-2xl border border-purple-400/35 bg-white shadow-sm dark:bg-[#0D1526] p-5 text-xs"
          >
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Super Admin VIP Status · {vipOverrideTarget.publicId}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Activate, extend, or revoke VIP membership. Earned VIP level is preserved automatically.
            </p>
            <select
              value={vipOverrideStatus}
              onChange={(e) => setVipOverrideStatus(e.target.value as 'active' | 'inactive')}
              className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white"
            >
              <option value="active">Active</option>
              <option value="inactive">Not Active (Revoke)</option>
            </select>
            {vipOverrideStatus === 'active' && (
              <input
                type="number"
                min={1}
                value={vipOverrideDays}
                onChange={(e) => setVipOverrideDays(Number(e.target.value))}
                placeholder="Duration Days"
                className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white"
              />
            )}
            <input
              type="text"
              value={vipOverrideReason}
              onChange={(e) => setVipOverrideReason(e.target.value)}
              placeholder="Audit Reason"
              className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-slate-900 dark:text-white"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setVipOverrideTarget(null)}
                className="flex-1 rounded-xl border border-slate-200 dark:border-white/15 py-2 font-bold text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-purple-500 py-2 font-black text-white"
              >
                Apply VIP
              </button>
            </div>
          </form>
        </div>
      )}

      {/* User Transaction History Modal */}
      {historyModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setHistoryModal(null)}
        >
          <div
            className="zayro-scroll max-h-[85dvh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl border border-cyan-400/30 bg-white shadow-sm dark:bg-[#0D1526] p-5 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Account History · {String(historyModal.user?.publicId || '')}
              </h3>
              <button type="button" onClick={() => setHistoryModal(null)}>
                <X className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              </button>
            </div>
            <div>
              <div className="mb-1.5 font-bold text-amber-700 dark:text-amber-300">Wallet Ledger</div>
              <div className="space-y-1">
                {historyModal.walletTransactions.map((tx) => (
                  <div key={String(tx.txId)} className="flex justify-between rounded bg-slate-50 dark:bg-black/30 px-3 py-1.5">
                    <span>{String(tx.description || tx.type)}</span>
                    <span className={Number(tx.amount) >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}>
                      {Number(tx.amount) >= 0 ? `+${tx.amount}` : String(tx.amount)} (Bal: {String(tx.balanceAfter)})
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-1.5 font-bold text-cyan-700 dark:text-cyan-300">Payment Orders</div>
              <div className="space-y-1">
                {historyModal.paymentOrders.map((po) => (
                  <div key={String(po.orderId)} className="flex justify-between rounded bg-slate-50 dark:bg-black/30 px-3 py-1.5">
                    <span>{String(po.packageName)} ({String(po.utrNumber || 'no UTR')})</span>
                    <span className="font-bold uppercase text-amber-800 dark:text-amber-200">{String(po.status)}</span>
                  </div>
                ))}
              </div>
            </div>
            {Array.isArray(historyModal.vipSubscriptionHistory) && historyModal.vipSubscriptionHistory.length > 0 && (
              <div>
                <div className="mb-1.5 font-bold text-amber-700 dark:text-amber-300">VIP Subscription History</div>
                <div className="space-y-1">
                  {historyModal.vipSubscriptionHistory.map((sh) => (
                    <div key={String(sh.id)} className="flex justify-between rounded bg-slate-50 dark:bg-black/30 px-3 py-1.5">
                      <span>{String(sh.packageName || sh.actionType)} · {String(sh.reason || '')}</span>
                      <span className="font-mono text-emerald-700 dark:text-emerald-300">+{String(sh.daysGranted)}d · VIP {String(sh.vipLevelAssigned)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {Array.isArray(historyModal.vipPointLedger) && historyModal.vipPointLedger.length > 0 && (
              <div>
                <div className="mb-1.5 font-bold text-purple-700 dark:text-purple-300">VIP Point Ledger</div>
                <div className="space-y-1">
                  {historyModal.vipPointLedger.map((pl) => (
                    <div key={String(pl.id)} className="flex justify-between rounded bg-slate-50 dark:bg-black/30 px-3 py-1.5">
                      <span>{String(pl.eventType)} · {String(pl.reason)}</span>
                      <span className={Number(pl.deltaPoints) >= 0 ? 'font-mono text-emerald-700 dark:text-emerald-300' : 'font-mono text-rose-700 dark:text-rose-300'}>
                        {Number(pl.deltaPoints) >= 0 ? `+${pl.deltaPoints}` : String(pl.deltaPoints)} (Bal: {String(pl.pointsAfter)})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {/* Multi-Title Assignment Modal (Super Admin) */}
      {isSuperAdmin && titleModalUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => !titleSaving && setTitleModalUser(null)}
        >
          <div
            className="zayro-scroll max-h-[88dvh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl border border-amber-400/35 bg-white shadow-sm dark:bg-[#0D1526] p-5 text-xs text-slate-900 dark:text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Assign Profile Titles · {titleModalUser.name || titleModalUser.publicId}
                </h3>
                <p className="font-mono text-[11px] text-cyan-700 dark:text-cyan-300">
                  ID: {titleModalUser.publicId} · Select one or multiple titles
                </p>
              </div>
              <button
                type="button"
                disabled={titleSaving}
                onClick={() => setTitleModalUser(null)}
                className="rounded-lg p-1 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {(titleModalUser.customTitles?.length || titleModalUser.customTitle) && (
              <div className="space-y-2 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-800 dark:text-amber-200">
                    Active Profile Titles
                  </span>
                  <button
                    type="button"
                    disabled={titleSaving}
                    onClick={async () => {
                      setTitleSaving(true);
                      try {
                        await apiFetch(`/api/admin/users/${encodeURIComponent(titleModalUser.uid)}/titles`, {
                          method: 'DELETE',
                        });
                        flash(true, `Removed all titles from ${titleModalUser.name || titleModalUser.publicId}.`);
                        setTitleModalUser(null);
                        await loadUsers();
                        onRefreshApp();
                      } catch (err) {
                        flash(false, err instanceof Error ? err.message : 'Failed to remove titles.');
                      } finally {
                        setTitleSaving(false);
                      }
                    }}
                    className="rounded-lg border border-rose-400/40 bg-rose-500/20 px-2.5 py-1 text-[10px] font-bold text-rose-800 dark:text-rose-200"
                  >
                    Remove All
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(titleModalUser.customTitles && titleModalUser.customTitles.length > 0
                    ? titleModalUser.customTitles
                    : titleModalUser.customTitle
                      ? [titleModalUser.customTitle]
                      : []
                  ).map((ct) => {
                    const tid = String(ct.titleId || ct.id);
                    return (
                      <div
                        key={tid}
                        className="flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-black/30 px-2 py-1"
                      >
                        <CustomTitleBadgeArt titleId={tid} imageUrl={ct.imageUrl} label={ct.label} size={18} />
                        <span className="text-[10px] font-bold text-white">{ct.label}</span>
                        <button
                          type="button"
                          disabled={titleSaving}
                          onClick={async () => {
                            setTitleSaving(true);
                            try {
                              await apiFetch(
                                `/api/admin/users/${encodeURIComponent(titleModalUser.uid)}/titles/${encodeURIComponent(tid)}`,
                                { method: 'DELETE' }
                              );
                              flash(true, `Removed ${ct.label}`);
                              setTitleModalUser(null);
                              await loadUsers();
                              onRefreshApp();
                            } catch (err) {
                              flash(false, err instanceof Error ? err.message : 'Failed to remove title.');
                            } finally {
                              setTitleSaving(false);
                            }
                          }}
                          className="rounded bg-rose-500/30 p-0.5 text-rose-200 hover:bg-rose-500/50"
                          title="Remove this title"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase">
                <span>Select Titles ({titleSelectedIds.length} selected)</span>
                <button
                  type="button"
                  onClick={() => setTitleSelectedIds([])}
                  className="text-[10px] font-bold text-slate-400 hover:text-white"
                >
                  Clear Selection
                </button>
              </div>
              <div className="grid max-h-60 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
                {(titleCatalogOptions.length > 0
                  ? titleCatalogOptions.filter((t) => t.enabled)
                  : CUSTOM_TITLE_DEFS.map((d) => ({
                      id: d.id,
                      name: d.label,
                      imageUrl: d.imageUrl,
                      enabled: true,
                    }))
                ).map((def) => {
                  const selected = titleSelectedIds.includes(def.id);
                  return (
                    <button
                      key={def.id}
                      type="button"
                      onClick={() =>
                        setTitleSelectedIds((prev) =>
                          prev.includes(def.id) ? prev.filter((x) => x !== def.id) : [...prev, def.id]
                        )
                      }
                      className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border p-2 transition ${
                        selected
                          ? 'border-amber-400 bg-amber-500/20 shadow-[0_0_16px_rgba(245,158,11,0.25)]'
                          : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070B14] hover:border-slate-200 dark:border-white/25'
                      }`}
                    >
                      <CustomTitleBadgeArt titleId={def.id} imageUrl={def.imageUrl} label={def.name} size={22} />
                      <span className="text-[10px] font-bold text-slate-800 dark:text-slate-200">{def.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase">Duration</div>
              <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
                {(
                  [
                    { key: '1d', label: '1 Day' },
                    { key: '3d', label: '3 Days' },
                    { key: '7d', label: '7 Days' },
                    { key: '15d', label: '15 Days' },
                    { key: '30d', label: '30 Days' },
                    { key: 'permanent', label: 'Permanent' },
                    { key: 'custom', label: 'Custom' },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.key}
                    type="button"
                    onClick={() => setTitleDuration(d.key)}
                    className={`rounded-xl border py-2 text-[10px] font-extrabold transition ${
                      titleDuration === d.key
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-800 dark:text-cyan-200'
                        : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070B14] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              {titleDuration === 'custom' && (
                <input
                  type="datetime-local"
                  value={titleCustomExpiresAt}
                  onChange={(e) => setTitleCustomExpiresAt(e.target.value)}
                  className="mt-2 w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white [color-scheme:dark]"
                />
              )}
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={titleSaving}
                onClick={() => setTitleModalUser(null)}
                className="flex-1 rounded-xl border border-slate-200 dark:border-white/15 py-2.5 font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={titleSaving || titleSelectedIds.length === 0}
                onClick={async () => {
                  if (titleDuration === 'custom' && !titleCustomExpiresAt) {
                    flash(false, 'Pick an expiry date & time.');
                    return;
                  }
                  setTitleSaving(true);
                  try {
                    await apiFetch('/api/admin/titles/assign', {
                      method: 'POST',
                      body: JSON.stringify({
                        targetIdentifiers: [titleModalUser.uid],
                        titleIds: titleSelectedIds,
                        duration: titleDuration,
                        expiresAt:
                          titleDuration === 'custom'
                            ? new Date(titleCustomExpiresAt).toISOString()
                            : null,
                        replaceExisting: true,
                      }),
                    });
                    flash(
                      true,
                      `Updated ${titleSelectedIds.length} title(s) for ${titleModalUser.name || titleModalUser.publicId}.`
                    );
                    setTitleModalUser(null);
                    await loadUsers();
                    onRefreshApp();
                  } catch (err) {
                    flash(false, err instanceof Error ? err.message : 'Failed to assign custom titles.');
                  } finally {
                    setTitleSaving(false);
                  }
                }}
                className="flex-1 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 py-2.5 font-black text-white shadow hover:opacity-95 disabled:opacity-50"
              >
                {titleSaving ? 'Saving...' : 'Save User Titles'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
