import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { resolveAssetUrl } from '../utils/assetUrl';
import { ReportModal } from './ReportModal';
import {
  Armchair,
  ArrowDownCircle,
  ArrowUpCircle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Crown,
  Disc3,
  Film,
  Flame,
  Flag,
  Gamepad2,
  Gift,
  Heart,
  HelpCircle,
  Image as ImageIcon,
  KeyRound,
  Lock,
  LogOut,
  MessageCircle,
  Mic,
  MicOff,
  Minus,
  MoreHorizontal,
  Music,
  Pause,
  Play,
  Plus,
  Power,
  RefreshCw,
  Repeat,
  Repeat1,
  Search,
  Send,
  Settings,
  SkipBack,
  SkipForward,
  Smile,
  Sparkles,
  Star,
  Store,
  Swords,
  ThumbsUp,
  Trash2,
  Tv,
  Unlock,
  Upload,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';

const GamesSection = lazy(() =>
  import('./GamesSection').then((m) => ({ default: m.GamesSection }))
);
import {
  ROOM_BACKGROUND_THEMES,
  ROOM_EMOTES,
  ROOM_LEVEL_INFO,
  SHOP_ITEMS,
  getAdminSlotCount,
  getCharmLevelInfo,
  getCpLevelInfo,
  getCustomShopItemImage,
  getGenderSymbol,
  getRelationshipTagDef,
  getRelationshipTagLevelInfo,
  getRoomBackgroundRequiredLevel,
  getRoomNextExp,
  getVipNameStyle,
  isRoomBackgroundUnlocked,
} from '../data/zayroData';
import {
  isRoomBackgroundBranded,
  normalizeRoomBgThemeId,
  resolveRoomBackgroundImage,
} from '../data/roomBackgroundAssets';
import { AvatarArt } from '../graphics/AvatarArt';
import { GiftArtwork } from '../graphics/GiftArtwork';
import {
  AdjacentTagConnectorArt,
  CharmBadgeArt,
  CharmBadgePill,
  ChatFrameMessage,
  EmoteSpriteArt,
  ProfileCrownCharmPill,
  RingSpriteArt,
  RoomLevelBadgeArt,
  RoomRoleIcon,
  OfficialBadge,
  StaffRoleBadge,
  VipBadgeArt,
  ZayroCoinArt,
  resolveChatFrameNumber,
  resolveRoomRoleForUid,
} from '../graphics/SpriteArtwork';
import { apiFetch, isRateLimitActive } from '../utils/apiClient';
import { uploadAudioFile, uploadImageAsset, uploadVideoAsset } from '../utils/mediaUpload';
import { formatCompactNumber } from '../utils/numberFormat';
import {
  OgPacketChatCard,
  OgPacketCodeRedeemModal,
  OgPacketDetailModal,
  OgPacketRainOverlay,
  OgPacketSendModal,
  OgPacketTop5ChatCard,
} from './OgPacketSystem';
import {
  PkBlazingVsEmblem,
  PkBottomCrownTrim,
  PkTopCornerBracket,
} from '../graphics/PkArenaFrame';
import {
  RelationshipDetailsModal,
  type RelationshipDetailsTarget,
} from './RelationshipDetailsModal';
import { RelationshipAdvancementStage } from './RelationshipAdvancementStage';
import {
  VideoRoomPlaylistDrawer,
  type VideoPlaylistEntry,
} from './VideoRoomPlaylistDrawer';
import {
  PkVictoryOverlay,
  type PkVictoryContributor,
} from './PkVictoryOverlay';
import { RoomChestPanel } from './RoomChestPanel';
import { TreasureChestArt } from '../graphics/TreasureChestArt';
import {
  OrnatePedestalSeatFrame,
  RoyalPalaceBackdrop,
} from '../graphics/RoyalStageArt';
import {
  syncRelationshipChestClaimToFirestore,
  syncRelationshipChestProgressToFirestore,
  syncRoomChestClaimToFirestore,
} from '../utils/firestoreSync';
import type {
  AccountRole,
  AnimatedSeatStyle,
  AvatarConfig,
  ClosedRoomNotice,
  CuratedRoomBackground,
  EmoteCatalogItem,
  EmoteMotion,
  RoomHierarchyRole,
  FriendRecord,
  OgPacketChatCardMeta,
  OgPacketCoverStyle,
  OgPacketRainCompletedEvent,
  PublicUserProfile,
  RelationshipAdvancementState,
  RelationshipChestTierKey,
  RoomEntryEffectEvent,
  RoomKickRecord,
  RoomLevelBenefitConfig,
  RoomLevelConfig,
  RoomLevelUpEvent,
  RoomListener,
  RoomMemberInfo,
  RoomOperationRecord,
  RoomSettingsConfig,
  RoomTaskItem,
  SeatInviteNotice,
  SharedMusicTrack,
  ShopItem,
  UserCustomTitle,
  UserMusicTrack,
  UserRoomChestSnapshot,
  VirtualGift,
  VoiceRoom,
  VoiceSeat,
} from '../types';

export interface VipEntryShowcase {
  name: string;
  vipLevel: number;
  effectId?: string;
  fullScreenCinematic?: boolean;
}

interface ContributionBucketRow {
  uid: string;
  publicId?: string;
  name: string;
  vipLevel: number;
  photoUrl?: string | null;
  amount: number;
}

export interface RoomContributionBuckets {
  daily: ContributionBucketRow[];
  weekly: ContributionBucketRow[];
  total: ContributionBucketRow[];
}

interface VoiceRoomStageProps {
  authToken?: string | null;
  rooms: VoiceRoom[];
  activeRoom: VoiceRoom | null;
  liveRoomContributions?: RoomContributionBuckets | null;
  closedRoomNotice?: ClosedRoomNotice | null;
  onDismissClosedRoomNotice?: () => void;
  onReopenRoom?: (roomId: string) => Promise<void> | void;
  isAppAdmin?: boolean;
  userRole?: AccountRole;
  userCustomTitle?: UserCustomTitle | null;
  shopItems?: ShopItem[];
  userUid: string;
  userInternalUid?: string;
  userName: string;
  userPhotoUrl?: string;
  coins: number;
  charm: number;
  vipLevel: number;
  userVipStatus?: 'Active' | 'Not Active';
  hasCreatedRoom: boolean;
  roomTasks: RoomTaskItem[];
  gifts: VirtualGift[];
  userSeatIndex: number | null;
  isMicMuted: boolean;
  isLiveMicActive: boolean;
  speakerEnabled: boolean;
  voiceSpeakerVolume?: number;
  onChangeVoiceSpeakerVolume?: (volume: number) => void;
  equippedBubbleColor?: string;
  equippedBubbleId?: string;
  equippedFrameId?: string;
  equippedSeatEffect?: string;
  ownedItemIds?: string[];
  ownedItemExpiries?: Record<string, number>;
  tokenQtyById?: Record<string, number>;
  vipEntryBanner: VipEntryShowcase | null;
  outgoingPendingFriendUids?: string[];
  userMusicTracks?: UserMusicTrack[];
  onOpenMusicLibrary?: () => void;
  onToggleMicRequestMode?: (roomId: string, enabled: boolean) => void;
  onSendMicRequest?: (roomId: string, seatIndex?: number) => void;
  onCancelMicRequest?: (roomId: string) => void;
  onRespondMicRequest?: (
    roomId: string,
    payload: { requestId?: string; targetUid?: string; accept: boolean; seatIndex?: number }
  ) => void;
  roomVideoSync?: {
    roomId: string;
    sourceType: 'youtube' | 'local' | 'uploaded';
    youtubeUrl: string;
    mediaUrl?: string;
    playing: boolean;
    currentTimeSec?: number;
    title?: string;
    updatedByName?: string;
  } | null;
  incomingSeatInvite?: SeatInviteNotice | null;
  onDismissIncomingSeatInvite?: () => void;
  onSendSeatInvite?: (roomId: string, targetUid: string, seatIndex: number) => void;
  onRespondSeatInvite?: (inviteId: string, accept: boolean) => void;
  onToggleLiftUser?: (roomId: string, targetUid: string, lift: boolean) => void;
  onOpenVipModal?: () => void;
  onSyncVideoRoom?: (payload: {
    sourceType: 'youtube' | 'local' | 'uploaded';
    youtubeUrl: string;
    mediaUrl?: string;
    playing: boolean;
    currentTimeSec?: number;
    title?: string;
  }) => void;
  onDismissVipEntry: () => void;
  onOpenRingShop?: () => void;
  onOpenOgPacketShop?: () => void;
  onSelectRoom: (roomId: string) => void;
  onMinimizeRoom?: () => void;
  onExitRoom: () => void;
  onOpenCreateRoom: () => void;
  onJumpToMyRoom: () => void;
  onToggleRoomMember: (roomId: string) => void;
  onJoinRoomMembership?: (roomId: string) => Promise<boolean> | void;
  onUnjoinRoomMembership?: (roomId: string) => Promise<boolean> | void;
  onUpdateRoomSettings: (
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
  ) => void;
  onToggleCoOwner?: (roomId: string, targetUid: string, targetName: string) => void;
  onToggleAdmin: (roomId: string, targetUid: string, targetName: string) => void;
  onKickUser: (
    roomId: string,
    targetUid: string,
    targetName: string,
    kind?: '15m' | 'permanent',
    reason?: string
  ) => Promise<void> | void;
  recentExitedAtByRoomId?: Record<string, string>;
  roomHighLevelBenefits?: RoomLevelBenefitConfig[];
  onLiftUserToSeat: (roomId: string, listener: RoomListener) => void;
  onToggleMuteByUid: (roomId: string, targetUid: string) => void;
  onAddFriendByUid: (uid: string) => string;
  onJoinSeat: (seatIndex: number) => void;
  onLeaveSeat: () => void;
  onToggleMicMute: () => void;
  onToggleSpeaker: () => void;
  voiceAudioBlocked?: boolean;
  onUnlockVoiceAudio?: () => void;
  onToggleLockSeat: (seatIndex: number) => void;
  onToggleMuteSeat: (seatIndex: number) => void;
  onToggleMuteEmptySeat?: (seatIndex: number) => void;
  onOpenTopUp?: () => void;
  onSendMessage: (text: string, imageUrl?: string) => void;
  onDeleteRoomMessage?: (roomId: string, messageId: string) => Promise<void> | void;
  onSyncRoomMusic?: (payload: {
    action: 'add' | 'order' | 'play' | 'pause' | 'seek' | 'next' | 'prev' | 'stop' | 'remove' | 'set_repeat';
    url?: string;
    title?: string;
    artist?: string;
    trackId?: string;
    durationSec?: number;
    currentTimeSec?: number;
    autoPlay?: boolean;
    repeatMode?: 'off' | 'one' | 'all';
  }) => void;
  onSendEmote: (
    emoteNumber: number,
    label: string,
    symbol: string,
    motion: EmoteMotion,
    extra?: { emoteId?: string; imageUrl?: string; stickerId?: string }
  ) => void;
  emotesCatalog?: EmoteCatalogItem[];
  friends: FriendRecord[];
  giftAnimationsEnabled: boolean;
  onToggleGiftAnimations: () => void;
  onInviteFriendToRoom: (roomId: string, friend: FriendRecord) => void;
  onSendGift: (
    gift: VirtualGift,
    recipientName: string,
    quantity?: number,
    recipientUid?: string,
    customMessage?: string,
    opts?: { dmPeerUid?: string; usePackageItem?: boolean; packageItemId?: string }
  ) => void;
  onClaimRoomTask: (taskId: string) => void;
  onInspectUser: (profile: PublicUserProfile) => void;
  onMessageUser: (uid: string, name: string) => void;
  onSendBackMessage: (uid: string, name: string, text: string) => void;
  onProposeCp?: (
    toUid: string,
    toName: string,
    toAvatarId: string,
    ringNumber: number,
    ringName: string
  ) => void;
  onTogglePkActive: (roomId: string) => void;
  onSetPkConfig: (
    roomId: string,
    config: {
      mode?: 'gifting' | 'voting';
      format?: '1v1' | 'multiplayer';
      durationMinutes?: 3 | 5 | 10 | 15 | 30 | 45 | 60;
    }
  ) => void;
  onStartPk: (
    roomId: string,
    config?: {
      mode?: 'gifting' | 'voting';
      format?: '1v1' | 'multiplayer';
      durationMinutes?: 3 | 5 | 10 | 15 | 30 | 45 | 60;
    }
  ) => void;
  onEndPk: (roomId: string) => void;
  onClosePk?: (roomId: string) => void;
  onJoinPkTeam: (roomId: string, side: 'pink' | 'blue') => void;
  onVotePkTeam: (roomId: string, side: 'pink' | 'blue') => void;
  onReportUser?: (targetType: 'user' | 'room', targetId: string, reason: string) => void;
  relAdvEventTick?: number;
  roomChestEventTick?: number;
  onSyncServerUser?: (user: Record<string, unknown>) => void;
  onRefreshUserAccount?: () => void;
  roomLevelConfigs?: RoomLevelConfig[];
  animatedSeatStyles?: AnimatedSeatStyle[];
  curatedRoomBackgrounds?: CuratedRoomBackground[];
  roomLevelUpEvent?: RoomLevelUpEvent | null;
  onDismissRoomLevelUp?: () => void;
  roomEntryEffectQueue?: RoomEntryEffectEvent[];
  onDismissRoomEntryEffect?: () => void;
  onOgRainCompleted?: (summary: OgPacketRainCompletedEvent) => void;
}

interface SelectedRoomTarget {
  uid: string;
  name: string;
  avatar: AvatarConfig;
  vipLevel: number;
  charm: number;
  seatIndex?: number;
  isMuted?: boolean;
  isListener?: boolean;
  customTitle?: UserCustomTitle | null;
  isLifted?: boolean;
}

const ROOM_DIRECTORY_TABS = ['Recent', 'Joining', 'Online', 'Games', 'Official'] as const;

export const VoiceRoomStage: React.FC<VoiceRoomStageProps> = ({
  authToken,
  rooms,
  activeRoom,
  liveRoomContributions = null,
  onReopenRoom,
  isAppAdmin = false,
  userRole = 'normal_user',
  userCustomTitle = null,
  shopItems,
  userUid,
  userInternalUid,
  userName,
  userPhotoUrl,
  coins,
  charm,
  vipLevel,
  userVipStatus = 'Not Active',
  hasCreatedRoom,
  roomTasks,
  gifts,
  userSeatIndex,
  isMicMuted,
  isLiveMicActive,
  speakerEnabled,
  voiceSpeakerVolume = 1,
  onChangeVoiceSpeakerVolume,
  equippedBubbleColor,
  equippedBubbleId,
  equippedFrameId,
  equippedSeatEffect,
  ownedItemIds = [],
  ownedItemExpiries = {},
  tokenQtyById = {},
  vipEntryBanner,
  outgoingPendingFriendUids = [],
  userMusicTracks = [],
  onOpenMusicLibrary,
  onToggleMicRequestMode,
  onSendMicRequest,
  onCancelMicRequest,
  onRespondMicRequest,
  roomVideoSync = null,
  incomingSeatInvite = null,
  onDismissIncomingSeatInvite,
  onSendSeatInvite,
  onRespondSeatInvite,
  onToggleLiftUser,
  onOpenVipModal,
  onSyncVideoRoom,
  onDismissVipEntry,
  onOpenRingShop,
  onOpenOgPacketShop,
  onSelectRoom,
  onMinimizeRoom,
  onExitRoom,
  onOpenCreateRoom,
  onJumpToMyRoom,
  onToggleRoomMember,
  onJoinRoomMembership,
  onUnjoinRoomMembership,
  onUpdateRoomSettings,
  onToggleCoOwner,
  onToggleAdmin,
  onKickUser,
  onLiftUserToSeat,
  onToggleMuteByUid,
  onAddFriendByUid,
  onJoinSeat,
  onLeaveSeat,
  onToggleMicMute,
  onToggleSpeaker,
  voiceAudioBlocked = false,
  onUnlockVoiceAudio,
  onToggleLockSeat,
  onToggleMuteSeat,
  onToggleMuteEmptySeat,
  onOpenTopUp,
  onSendMessage,
  onDeleteRoomMessage,
  onSyncRoomMusic,
  onSendEmote,
  emotesCatalog = [],
  friends,
  giftAnimationsEnabled,
  onToggleGiftAnimations,
  onInviteFriendToRoom,
  onSendGift,
  onClaimRoomTask,
  onInspectUser,
  onMessageUser,
  onSendBackMessage,
  onProposeCp,
  onTogglePkActive,
  onSetPkConfig,
  onStartPk,
  onEndPk,
  onClosePk,
  onJoinPkTeam,
  onVotePkTeam,
  onReportUser,
  relAdvEventTick = 0,
  roomChestEventTick = 0,
  onSyncServerUser,
  onRefreshUserAccount,
  recentExitedAtByRoomId = {},
  roomHighLevelBenefits = [],
  roomLevelConfigs = [],
  animatedSeatStyles = [],
  curatedRoomBackgrounds = [],
  roomLevelUpEvent = null,
  onDismissRoomLevelUp,
  roomEntryEffectQueue = [],
  onDismissRoomEntryEffect,
  onOgRainCompleted,
}) => {
  const [showUnjoinConfirm, setShowUnjoinConfirm] = useState(false);
  const [showPkSettingsModal, setShowPkSettingsModal] = useState(false);
  const [pkDraftMode, setPkDraftMode] = useState<'gifting' | 'voting'>('gifting');
  const [pkDraftFormat, setPkDraftFormat] = useState<'1v1' | 'multiplayer'>('multiplayer');
  const [pkDraftDuration, setPkDraftDuration] = useState<3 | 5 | 10 | 15 | 30 | 45 | 60>(5);
  const [showRoomSearch, setShowRoomSearch] = useState(false);
  const [roomSearchQuery, setRoomSearchQuery] = useState('');
  const [directoryTab, setDirectoryTab] = useState<(typeof ROOM_DIRECTORY_TABS)[number]>('Recent');
  const [chatInput, setChatInput] = useState('');
  const [selectedRecipient, setSelectedRecipient] = useState<string>(
    activeRoom?.hostName || 'Ananya'
  );
  const [selectedRecipientUid, setSelectedRecipientUid] = useState<string>('');
  const [customGiftUid, setCustomGiftUid] = useState<string>('');
  const [showGiftUidInput, setShowGiftUidInput] = useState<boolean>(false);
  const [selectedGiftId, setSelectedGiftId] = useState<string>(gifts[0]?.id || 'rose');
  const [giftCategoryFilter, setGiftCategoryFilter] = useState<
    'package' | 'gift' | 'special' | 'vip'
  >('gift');
  const [showGiftHelpTip, setShowGiftHelpTip] = useState(false);
  const [showRoomChestPanel, setShowRoomChestPanel] = useState(false);
  const [roomChestSnapshot, setRoomChestSnapshot] = useState<UserRoomChestSnapshot | null>(null);
  const [roomChestLoading, setRoomChestLoading] = useState(false);
  const [roomChestError, setRoomChestError] = useState<string | null>(null);
  const [claimingRoomChestSlot, setClaimingRoomChestSlot] = useState<number | null>(null);
  const [relAdvState, setRelAdvState] = useState<RelationshipAdvancementState | null>(null);
  const [giftQty, setGiftQty] = useState<number>(1);
  const [bigGiftMessage, setBigGiftMessage] = useState<string>('');
  const [giftComboCount, setGiftComboCount] = useState<number>(0);
  const [giftComboKey, setGiftComboKey] = useState<string>('');
  const [giftComboPulse, setGiftComboPulse] = useState<boolean>(false);
  const giftComboTimerRef = useRef<number | null>(null);
  const [showGiftDock, setShowGiftDock] = useState(false);
  const [showGiftRecipientPicker, setShowGiftRecipientPicker] = useState(false);
  const [showGiftNoteInput, setShowGiftNoteInput] = useState(false);
  const [showGiftQtyMenu, setShowGiftQtyMenu] = useState(false);
  const [showVideoPlaylistDrawer, setShowVideoPlaylistDrawer] = useState(false);
  const [videoPlaylist, setVideoPlaylist] = useState<VideoPlaylistEntry[]>([]);
  const [dismissedPkRoundId, setDismissedPkRoundId] = useState<string | null>(null);

  useEffect(() => {
    const onCommitted = (ev: Event) => {
      const detail = (ev as CustomEvent<{ giftId?: string; recipientUid?: string; quantity?: number }>).detail;
      if (!detail?.giftId || !detail?.recipientUid) return;
      const key = `${detail.giftId}:${detail.recipientUid}`;
      setGiftComboKey((prevKey) => {
        if (prevKey !== key) {
          setGiftComboCount(Math.max(1, Number(detail.quantity ?? 1)));
          return key;
        }
        setGiftComboCount((c) => Math.min(999, c + Math.max(1, Number(detail.quantity ?? 1))));
        return key;
      });
      setGiftComboPulse(true);
      window.setTimeout(() => setGiftComboPulse(false), 260);
      if (giftComboTimerRef.current) window.clearTimeout(giftComboTimerRef.current);
      giftComboTimerRef.current = window.setTimeout(() => {
        setGiftComboCount(0);
        setGiftComboKey('');
      }, 5500);
    };
    window.addEventListener('og-gift-committed', onCommitted);
    return () => {
      window.removeEventListener('og-gift-committed', onCommitted);
      if (giftComboTimerRef.current) window.clearTimeout(giftComboTimerRef.current);
    };
  }, []);
  const [emptySeatMenuIndex, setEmptySeatMenuIndex] = useState<number | null>(null);
  const [showSeatInvitePicker, setShowSeatInvitePicker] = useState(false);
  const [onlineMemberMenuUid, setOnlineMemberMenuUid] = useState<string | null>(null);
  const [showProfileActionsMenu, setShowProfileActionsMenu] = useState(false);
  const [confirmEndPk, setConfirmEndPk] = useState(false);
  const [showEmoteDock, setShowEmoteDock] = useState(false);
  const [showRoomMenu, setShowRoomMenu] = useState(false);
  const [showGameRoomOverlay, setShowGameRoomOverlay] = useState(false);
  const [showReportRoomModal, setShowReportRoomModal] = useState(false);
  const [showOgPacketSendModal, setShowOgPacketSendModal] = useState(false);
  const [showOgPacketCodeModal, setShowOgPacketCodeModal] = useState(false);
  const [activeOgPacketId, setActiveOgPacketId] = useState<string | null>(null);
  const [roomOgPackets, setRoomOgPackets] = useState<OgPacketChatCardMeta[]>([]);
  const [activeOgPacketRain, setActiveOgPacketRain] = useState<{
    packetId: string;
    coverStyle: OgPacketCoverStyle;
    durationSec: number;
    packetCount?: number;
    speed?: 'slow' | 'normal' | 'fast';
    customEnvelopeUrl?: string | null;
    rainAnimationUrl?: string | null;
    senderName?: string;
    startedAt: number;
  } | null>(null);
  const [ogCountdownNowMs, setOgCountdownNowMs] = useState<number>(() => Date.now());
  const rainTimerRef = useRef<number | null>(null);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showRoomLevelsDrawer, setShowRoomLevelsDrawer] = useState(false);
  const [showInviteFriendsModal, setShowInviteFriendsModal] = useState(false);
  const [invitedFriendUids, setInvitedFriendUids] = useState<string[]>([]);
  const [showRegulationModal, setShowRegulationModal] = useState(false);
  const [youtubeUrlDraft, setYoutubeUrlDraft] = useState('');
  const [localVideoObjectUrl, setLocalVideoObjectUrl] = useState<string | null>(null);
  const [localVideoTitle, setLocalVideoTitle] = useState('');
  const [uploadingRoomVideo, setUploadingRoomVideo] = useState(false);
  const [roomVideoVolume, setRoomVideoVolume] = useState<number>(0.75);
  const [videoPlayerMinimized, setVideoPlayerMinimized] = useState(false);
  const syncedVideoRef = useRef<HTMLVideoElement | null>(null);
  const [customRoomIdDraft, setCustomRoomIdDraft] = useState('');
  const [customRoomIdCheck, setCustomRoomIdCheck] = useState<{
    checking: boolean;
    available?: boolean;
    reason?: string;
    normalized?: string;
  }>({ checking: false });
  const [savingCustomRoomId, setSavingCustomRoomId] = useState(false);

  // Online / Members / Contribution Sheet state
  const [showListenersDrawer, setShowListenersDrawer] = useState(false);
  const [sheetTab, setSheetTab] = useState<'online' | 'members' | 'contribution'>('contribution');
  const [contribPeriod, setContribPeriod] = useState<'Daily' | 'Weekly' | 'Total'>('Daily');
  const [showContribTip, setShowContribTip] = useState(false);
  const [realContribData, setRealContribData] = useState<RoomContributionBuckets | null>(null);
  const [roomMembersList, setRoomMembersList] = useState<RoomMemberInfo[]>([]);
  const [roomMembersLoading, setRoomMembersLoading] = useState(false);
  const [roomKicksList, setRoomKicksList] = useState<RoomKickRecord[]>([]);
  const [roomKicksLoading, setRoomKicksLoading] = useState(false);
  const [kickModalTarget, setKickModalTarget] = useState<{ uid: string; name: string } | null>(null);
  const [kickKind, setKickKind] = useState<'15m' | 'permanent'>('15m');
  const [kickReason, setKickReason] = useState('');
  const [kickingSubmitting, setKickingSubmitting] = useState(false);
  const [fetchedOperationRecords, setFetchedOperationRecords] = useState<RoomOperationRecord[] | null>(null);
  const [operationRecordsLoading, setOperationRecordsLoading] = useState(false);

  const [roomNameDraft, setRoomNameDraft] = useState('');
  const [roomPasscodeDraft, setRoomPasscodeDraft] = useState('');
  const [settingsSubPage, setSettingsSubPage] = useState<
    | 'main'
    | 'title'
    | 'cover'
    | 'announcement'
    | 'mode'
    | 'tag'
    | 'background'
    | 'animated-seats'
    | 'custom-room-id'
    | 'partner-seat'
    | 'fees'
    | 'admins'
    | 'blocklist'
    | 'operation-record'
    | 'associated-groups'
  >('main');
  const [announcementDraft, setAnnouncementDraft] = useState('');
  const [roomTagDraft, setRoomTagDraft] = useState('');
  const [membershipFeeDraft, setMembershipFeeDraft] = useState('0');
  const [blockUidDraft, setBlockUidDraft] = useState('');
  const [associatedGroupDraft, setAssociatedGroupDraft] = useState('');
  const [showPinEditor, setShowPinEditor] = useState(false);
  const [actionTarget, setActionTarget] = useState<SelectedRoomTarget | null>(null);
  const [selectedRelDetails, setSelectedRelDetails] = useState<RelationshipDetailsTarget | null>(null);
  const [showCardReplyInput, setShowCardReplyInput] = useState(false);
  const [showCardCpId, setShowCardCpId] = useState(false);
  const [showSeatCpPicker, setShowSeatCpPicker] = useState(false);
  const [selectedSeatCpRingNum, setSelectedSeatCpRingNum] = useState<number>(1);
  const [cardReplyDraft, setCardReplyDraft] = useState('');
  const [roomAlertNotice, setRoomAlertNotice] = useState<string | null>(null);
  const [uploadProgressPct, setUploadProgressPct] = useState<number | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<{
    url: string;
    messageId?: string;
    senderUid?: string;
    senderName?: string;
  } | null>(null);
  const [pendingPhotoPreview, setPendingPhotoPreview] = useState<{
    file: File;
    previewUrl: string;
    caption: string;
  } | null>(null);
  const [sendingPhoto, setSendingPhoto] = useState(false);
  const roomPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const actionNoticeTimerRef = useRef<number | null>(null);
  const pendingPhotoPreviewUrlRef = useRef<string | null>(null);
  const localVideoObjectUrlRef = useRef<string | null>(null);
  pendingPhotoPreviewUrlRef.current = pendingPhotoPreview?.previewUrl ?? null;

  useEffect(() => {
    return () => {
      if (actionNoticeTimerRef.current !== null) {
        window.clearTimeout(actionNoticeTimerRef.current);
      }
      if (rainTimerRef.current !== null) {
        window.clearTimeout(rainTimerRef.current);
      }
      if (pendingPhotoPreviewUrlRef.current) {
        try {
          URL.revokeObjectURL(pendingPhotoPreviewUrlRef.current);
        } catch {
          // ignore
        }
      }
      if (localVideoObjectUrlRef.current) {
        try {
          URL.revokeObjectURL(localVideoObjectUrlRef.current);
        } catch {
          // ignore
        }
      }
    };
  }, []);
  const [showMusicDrawer, setShowMusicDrawer] = useState(false);
  const [musicViewMode, setMusicViewMode] = useState<'queue' | 'choose'>('queue');
  const [musicPickerTab, setMusicPickerTab] = useState<'favorite' | 'shared' | 'recent'>('shared');
  const [musicLibrarySearch, setMusicLibrarySearch] = useState('');
  const [sharedMusicTracks, setSharedMusicTracks] = useState<SharedMusicTrack[]>([]);
  const [sharedMusicLoading, setSharedMusicLoading] = useState(false);
  const [showMusicDrawerVolume, setShowMusicDrawerVolume] = useState(false);
  const [showMicRequestsDrawer, setShowMicRequestsDrawer] = useState(false);
  const [musicUploading, setMusicUploading] = useState(false);
  const [roomMusicVolume, setRoomMusicVolume] = useState<number>(() => {
    if (typeof window === 'undefined') return 0.65;
    const saved = Number(window.localStorage.getItem('ogv_room_music_vol'));
    return Number.isFinite(saved) ? Math.max(0, Math.min(1, saved)) : 0.65;
  });
  const [showBottomVolumeMix, setShowBottomVolumeMix] = useState(false);
  const [musicCurrentSec, setMusicCurrentSec] = useState(0);
  const [musicDurationSec, setMusicDurationSec] = useState(0);
  const roomMusicAudioRef = useRef<HTMLAudioElement | null>(null);
  const [wallpaperDraft, setWallpaperDraft] = useState<{
    url: string;
    posX: number;
    posY: number;
    scale: number;
  } | null>(null);
  const [savingWallpaper, setSavingWallpaper] = useState(false);
  const [reopeningRoom, setReopeningRoom] = useState(false);
  const [inviteSeatPickerTarget, setInviteSeatPickerTarget] = useState<SelectedRoomTarget | null>(null);
  const settingsAdminsRef = useRef<HTMLDivElement | null>(null);

  const openSettingsModal = (
    initialSubPage:
      | 'main'
      | 'title'
      | 'cover'
      | 'announcement'
      | 'mode'
      | 'tag'
      | 'background'
      | 'partner-seat'
      | 'fees'
      | 'admins'
      | 'blocklist'
      | 'operation-record'
      | 'associated-groups' = 'main'
  ) => {
    if (!activeRoom) return;
    setRoomNameDraft(activeRoom.title);
    setRoomPasscodeDraft(activeRoom.roomPasscode || '');
    setAnnouncementDraft(activeRoom.roomSettings?.announcement || activeRoom.topic || '');
    setRoomTagDraft(activeRoom.roomSettings?.roomTag || activeRoom.category || 'Game');
    setMembershipFeeDraft(String(activeRoom.roomSettings?.membershipFeeCoins ?? 0));
    setAssociatedGroupDraft(activeRoom.roomSettings?.associatedGroupName || '');
    setBlockUidDraft('');
    setShowPinEditor(false);
    const cw = activeRoom.roomSettings?.customWallpaper;
    if (cw?.url) {
      setWallpaperDraft({
        url: cw.url,
        posX: Number(cw.posX ?? 50),
        posY: Number(cw.posY ?? 50),
        scale: Number(cw.scale ?? 1),
      });
    } else if (activeRoom.bgUrl) {
      setWallpaperDraft({ url: activeRoom.bgUrl, posX: 50, posY: 50, scale: 1 });
    } else {
      setWallpaperDraft(null);
    }
    setSettingsSubPage(initialSubPage);
    setShowSettingsModal(true);
  };

  const activeShopCatalog = useMemo(
    () => (shopItems && shopItems.length > 0 ? shopItems : SHOP_ITEMS),
    [shopItems]
  );

  const bondRingItems = useMemo(
    () =>
      activeShopCatalog.filter(
        (i) => i.category === 'ring' && ownedItemIds.includes(i.id)
      ),
    [activeShopCatalog, ownedItemIds]
  );
  const selfChatFrameNum = resolveChatFrameNumber(equippedBubbleId);

  const filteredRooms = useMemo(() => {
    const query = roomSearchQuery.trim().toLowerCase();
    const matched = rooms.filter((r) => {
      const matchesSearch =
        !query ||
        r.uid.toLowerCase().includes(query) ||
        r.title.toLowerCase().includes(query);
      const isJoiningRoom =
        r.isUserCreated ||
        r.ownerUid === userUid ||
        r.memberUids.includes(userUid) ||
        (r.coOwnerUids ?? []).includes(userUid) ||
        r.adminUids.includes(userUid) ||
        r.id === activeRoom?.id;
      const isGameActiveRoom = Boolean(r.hasActiveGame);
      const matchesTab =
        directoryTab === 'Recent' ||
        (directoryTab === 'Joining' && isJoiningRoom) ||
        (directoryTab === 'Online' && r.status !== 'closed' && r.listenerCount > 0) ||
        (directoryTab === 'Games' && isGameActiveRoom) ||
        (directoryTab === 'Official' && Boolean(r.isOfficial));
      return matchesSearch && matchesTab;
    });

    if (directoryTab === 'Recent') {
      const exited = matched.filter((r) => Boolean(recentExitedAtByRoomId[r.id]));
      const pool = exited.length > 0 ? exited : matched;
      const seen = new Set<string>();
      return [...pool]
        .filter((r) => {
          if (seen.has(r.id)) return false;
          seen.add(r.id);
          return true;
        })
        .sort((a, b) => {
          const aTime = recentExitedAtByRoomId[a.id] ? Date.parse(recentExitedAtByRoomId[a.id]) : 0;
          const bTime = recentExitedAtByRoomId[b.id] ? Date.parse(recentExitedAtByRoomId[b.id]) : 0;
          if (aTime !== bTime) return bTime - aTime;
          return b.listenerCount - a.listenerCount;
        })
        .slice(0, 7);
    }
    if (directoryTab === 'Online' || directoryTab === 'Games' || directoryTab === 'Official' || directoryTab === 'Joining') {
      return [...matched].sort((a, b) => b.listenerCount - a.listenerCount);
    }
    return matched;
  }, [rooms, roomSearchQuery, directoryTab, userUid, activeRoom?.id, recentExitedAtByRoomId]);

  const recentExitedRooms = useMemo(() => {
    const seen = new Set<string>();
    return rooms
      .filter((r) => Boolean(recentExitedAtByRoomId[r.id]))
      .filter((r) => {
        if (seen.has(r.id)) return false;
        seen.add(r.id);
        return true;
      })
      .sort((a, b) => {
        const aTime = Date.parse(recentExitedAtByRoomId[a.id] || '') || 0;
        const bTime = Date.parse(recentExitedAtByRoomId[b.id] || '') || 0;
        return bTime - aTime;
      })
      .slice(0, 7);
  }, [rooms, recentExitedAtByRoomId]);

  const currentRoomId = activeRoom?.id || null;

  useEffect(() => {
    if (!currentRoomId) {
      setRoomOgPackets([]);
      setActiveOgPacketRain(null);
      return;
    }
    let cancelled = false;
    apiFetch(`/api/og-packet/room/${encodeURIComponent(currentRoomId)}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data?.packets) ? (data.packets as OgPacketChatCardMeta[]) : [];
        setRoomOgPackets(list);
        const now = Date.now();
        const raining = list.find((p) => {
          if (p.status !== 'active' || !p.rainStartsAt || !p.rainDurationSec) return false;
          const start = Date.parse(p.rainStartsAt);
          return Number.isFinite(start) && now >= start && now < start + p.rainDurationSec * 1000;
        });
        if (raining && raining.rainStartsAt) {
          const remainingMs = Math.max(
            1500,
            Date.parse(raining.rainStartsAt) + (raining.rainDurationSec || 12) * 1000 - now
          );
          setActiveOgPacketRain({
            packetId: raining.packetId,
            coverStyle: raining.coverStyle,
            durationSec: Math.ceil(remainingMs / 1000),
            startedAt: Date.now(),
          });
          if (rainTimerRef.current) window.clearTimeout(rainTimerRef.current);
          rainTimerRef.current = window.setTimeout(() => setActiveOgPacketRain(null), remainingMs);
        } else {
          setActiveOgPacketRain(null);
        }
      })
      .catch(() => {});

    const onPacketEvent = (e: Event) => {
      const detail = (e as CustomEvent<Record<string, unknown>>).detail;
      if (!detail) return;
      const evType = String(detail.type || '');
      const evRoomId = typeof detail.roomId === 'string' ? detail.roomId : '';
      const pkt = detail.packet as OgPacketChatCardMeta | undefined;

      if (evType === 'og_packet:new' && pkt && (!evRoomId || evRoomId === currentRoomId)) {
        setRoomOgPackets((prev) =>
          prev.some((x) => x.packetId === pkt.packetId)
            ? prev.map((x) => (x.packetId === pkt.packetId ? pkt : x))
            : [pkt, ...prev]
        );
      } else if (evType === 'og_packet:rain_start' && pkt && (!evRoomId || evRoomId === currentRoomId)) {
        setRoomOgPackets((prev) =>
          prev.some((x) => x.packetId === pkt.packetId)
            ? prev.map((x) => (x.packetId === pkt.packetId ? pkt : x))
            : [pkt, ...prev]
        );
        const durSec = Number(detail.rainDurationSec || pkt.rainDurationSec || 12);
        if (durSec > 0) {
          const rawSpeed = detail.rainSpeed;
          const speed = rawSpeed === 'slow' || rawSpeed === 'fast' ? rawSpeed : 'normal';
          setActiveOgPacketRain({
            packetId: pkt.packetId,
            coverStyle: pkt.coverStyle,
            durationSec: durSec,
            packetCount: Number(detail.rainPacketCount || 24),
            speed,
            customEnvelopeUrl:
              typeof detail.customEnvelopeAssetUrl === 'string'
                ? detail.customEnvelopeAssetUrl
                : null,
            rainAnimationUrl:
              typeof detail.rainAnimationAssetUrl === 'string'
                ? detail.rainAnimationAssetUrl
                : null,
            senderName: pkt.senderName,
            startedAt: Date.now(),
          });
          if (rainTimerRef.current) window.clearTimeout(rainTimerRef.current);
          rainTimerRef.current = window.setTimeout(() => setActiveOgPacketRain(null), (durSec + 2) * 1000);
        }
      } else if (evType === 'og_packet:rain_completed') {
        const pid = String(detail.packetId || '');
        if (pid) {
          setActiveOgPacketRain((curr) => (curr?.packetId === pid ? null : curr));
        }
      } else if (evType === 'og_packet:claimed' && pkt) {
        setRoomOgPackets((prev) =>
          prev.map((x) => (x.packetId === pkt.packetId ? pkt : x))
        );
        if (pkt.status === 'fully_claimed') {
          setActiveOgPacketRain((curr) => (curr?.packetId === pkt.packetId ? null : curr));
        }
      } else if (evType === 'og_packet:expired') {
        const pid = String(detail.packetId || '');
        if (pid) {
          setRoomOgPackets((prev) =>
            prev.map((x) => (x.packetId === pid ? { ...x, status: 'expired', remainingCoins: 0 } : x))
          );
          setActiveOgPacketRain((curr) => (curr?.packetId === pid ? null : curr));
        }
      }
    };

    window.addEventListener('og-packet-event', onPacketEvent);
    return () => {
      cancelled = true;
      window.removeEventListener('og-packet-event', onPacketEvent);
    };
  }, [currentRoomId]);

  useEffect(() => {
    const vid = syncedVideoRef.current;
    if (!vid) return;
    vid.volume = Math.max(0, Math.min(1, roomVideoVolume));
  }, [roomVideoVolume, roomVideoSync?.mediaUrl]);

  useEffect(() => {
    const vid = syncedVideoRef.current;
    if (!vid || !roomVideoSync || roomVideoSync.sourceType !== 'uploaded') return;
    if (
      typeof roomVideoSync.currentTimeSec === 'number' &&
      Number.isFinite(roomVideoSync.currentTimeSec) &&
      Math.abs(vid.currentTime - roomVideoSync.currentTimeSec) > 2.2
    ) {
      try {
        vid.currentTime = Math.max(0, roomVideoSync.currentTimeSec);
      } catch {
        // ignore seek before metadata
      }
    }
    if (roomVideoSync.playing) {
      void vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }, [roomVideoSync?.playing, roomVideoSync?.currentTimeSec, roomVideoSync?.mediaUrl, roomVideoSync?.sourceType]);

  useEffect(() => {
    if (!roomLevelUpEvent || !onDismissRoomLevelUp) return;
    const timer = window.setTimeout(() => onDismissRoomLevelUp(), 5500);
    return () => window.clearTimeout(timer);
  }, [roomLevelUpEvent, onDismissRoomLevelUp]);

  const activeEntryEffect = roomEntryEffectQueue[0] ?? null;
  useEffect(() => {
    if (!activeEntryEffect || !onDismissRoomEntryEffect) return;
    const ms = Math.max(2500, Math.min(8000, Number(activeEntryEffect.durationMs || 4200)));
    const timer = window.setTimeout(() => onDismissRoomEntryEffect(), ms);
    return () => window.clearTimeout(timer);
  }, [activeEntryEffect, onDismissRoomEntryEffect]);

  const hasPendingCountdownPacket = roomOgPackets.some((p) => p.status === 'countdown');
  useEffect(() => {
    if (!hasPendingCountdownPacket) return;
    setOgCountdownNowMs(Date.now());
    const id = window.setInterval(() => setOgCountdownNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [hasPendingCountdownPacket]);

  const handleGrabRainEnvelope = async (packetId: string) => {
    try {
      const resp = await apiFetch(`/api/og-packet/${encodeURIComponent(packetId)}/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.detail?.packet) {
        const pkt = data.detail.packet as OgPacketChatCardMeta;
        setRoomOgPackets((prev) => prev.map((x) => (x.packetId === pkt.packetId ? pkt : x)));
        if (!data.alreadyClaimed && Number(data.coinsClaimed || 0) > 0) {
          notifyAlert(`Grabbed +${formatCompactNumber(Number(data.coinsClaimed))} OG Coins!`);
        }
        onRefreshUserAccount?.();
      }
    } catch {
      // Fallback: still open details popup
    }
    setActiveOgPacketId(packetId);
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setChatInput('');
  };

  const handleRoomDpUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!activeRoom || !file) return;
    setUploadProgressPct(10);
    try {
      const uploadedUrl = await uploadImageAsset(file, {
        authToken,
        maxDim: 720,
        quality: 0.85,
        maxCompressedBytes: 550_000,
        onProgress: (pct) => setUploadProgressPct(pct),
      });
      onUpdateRoomSettings(activeRoom.id, { dpUrl: uploadedUrl });
    } catch (err) {
      notifyAlert(err instanceof Error ? err.message : 'Could not upload Room DP image.');
    } finally {
      setUploadProgressPct(null);
    }
  };

  const handleRoomBgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!activeRoom || !file) return;
    const isGif = file.type === 'image/gif' || file.name.toLowerCase().endsWith('.gif');
    if (isGif && activeRoom.level < 13 && !isAppAdmin) {
      notifyAlert('Animated GIF Room Backgrounds unlock at Room Level 13.');
      return;
    }
    if (!isGif && activeRoom.level < 7 && !isAppAdmin) {
      notifyAlert('Custom Photo Room Backgrounds unlock at Room Level 7.');
      return;
    }
    setUploadProgressPct(10);
    try {
      const uploadedUrl = await uploadImageAsset(file, {
        authToken,
        maxDim: 1440,
        quality: 0.85,
        maxCompressedBytes: isGif ? 3_500_000 : 850_000,
        onProgress: (pct) => setUploadProgressPct(pct),
      });
      setWallpaperDraft({ url: uploadedUrl, posX: 50, posY: 50, scale: 1 });
    } catch (err) {
      notifyAlert(err instanceof Error ? err.message : 'Could not upload wallpaper image.');
    } finally {
      setUploadProgressPct(null);
    }
  };

  const handleRoomChatPhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!activeRoom || !file) return;
    if (!hasModAuthority && activeRoom.roomSettings?.banPhotoChat) {
      notifyAlert('Photo sharing in chat is disabled by the room host.');
      return;
    }
    if (pendingPhotoPreview?.previewUrl) {
      URL.revokeObjectURL(pendingPhotoPreview.previewUrl);
    }
    setPendingPhotoPreview({
      file,
      previewUrl: URL.createObjectURL(file),
      caption: '',
    });
  };

  const handleConfirmSendRoomPhoto = async () => {
    if (!activeRoom || !pendingPhotoPreview || sendingPhoto) return;
    setSendingPhoto(true);
    setUploadProgressPct(15);
    try {
      const uploadedUrl = await uploadImageAsset(pendingPhotoPreview.file, {
        authToken,
        maxDim: 1280,
        quality: 0.84,
        maxCompressedBytes: 750_000,
        onProgress: (pct) => setUploadProgressPct(pct),
      });
      onSendMessage(pendingPhotoPreview.caption.trim(), uploadedUrl);
      URL.revokeObjectURL(pendingPhotoPreview.previewUrl);
      setPendingPhotoPreview(null);
    } catch (err) {
      notifyAlert(err instanceof Error ? err.message : 'Could not upload chat photo.');
    } finally {
      setSendingPhoto(false);
      setUploadProgressPct(null);
    }
  };

  const fetchSharedMusicList = async (
    tab: 'favorite' | 'shared' | 'recent' = musicPickerTab,
    query: string = musicLibrarySearch
  ) => {
    setSharedMusicLoading(true);
    try {
      const qs = new URLSearchParams({ tab, q: query.trim() });
      const res = await fetch(`/api/music/shared?${qs.toString()}`, {
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; tracks?: SharedMusicTrack[] };
        if (data?.ok && Array.isArray(data.tracks)) {
          setSharedMusicTracks(data.tracks);
        }
      }
    } catch {
      // Keep current list on transient network error
    } finally {
      setSharedMusicLoading(false);
    }
  };

  useEffect(() => {
    if (!showMusicDrawer || musicViewMode !== 'choose') return;
    const timer = window.setTimeout(() => {
      void fetchSharedMusicList(musicPickerTab, musicLibrarySearch);
    }, 140);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showMusicDrawer, musicViewMode, musicPickerTab, musicLibrarySearch, authToken]);

  const handleToggleMusicFavorite = async (trackId: string) => {
    try {
      const res = await fetch(`/api/music/${encodeURIComponent(trackId)}/favorite`, {
        method: 'POST',
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      if (!res.ok) return;
      const data = (await res.json()) as { ok?: boolean; isFavorite?: boolean };
      if (data?.ok) {
        setSharedMusicTracks((prev) => {
          const updated = prev.map((t) =>
            t.id === trackId ? { ...t, isFavorite: Boolean(data.isFavorite) } : t
          );
          return musicPickerTab === 'favorite' ? updated.filter((t) => t.isFavorite) : updated;
        });
      }
    } catch {
      // ignore
    }
  };

  const handleRoomMusicAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!activeRoom || !file) return;
    setMusicUploading(true);
    try {
      const probedDurationSec = await new Promise<number | undefined>((resolve) => {
        try {
          const objUrl = URL.createObjectURL(file);
          const probe = new Audio(objUrl);
          let settled = false;
          const finish = (val?: number) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(probeTimer);
            probe.onloadedmetadata = null;
            probe.onerror = null;
            URL.revokeObjectURL(objUrl);
            resolve(val && Number.isFinite(val) && val > 0 ? Math.round(val) : undefined);
          };
          const probeTimer = window.setTimeout(() => finish(undefined), 2500);
          probe.onloadedmetadata = () => finish(probe.duration);
          probe.onerror = () => finish(undefined);
        } catch {
          resolve(undefined);
        }
      });
      const uploadedUrl = await uploadAudioFile(file, {
        authToken,
        maxBytes: 15 * 1024 * 1024,
      });
      const cleanTitle = file.name.replace(/\.[^/.]+$/, '').slice(0, 72) || 'Uploaded Song';
      let savedTrackId: string | undefined;
      try {
        const saveRes = await fetch('/api/music', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
          },
          body: JSON.stringify({
            title: cleanTitle,
            artist: userName,
            audioUrl: uploadedUrl,
            durationSec: probedDurationSec ?? null,
            fileSizeBytes: file.size,
            mimeType: file.type || 'audio/mpeg',
            permissionConfirmed: true,
          }),
        });
        if (saveRes.ok) {
          const saved = (await saveRes.json()) as { track?: { id?: string } };
          savedTrackId = saved?.track?.id;
        }
      } catch {
        // Still allow ordering into room queue
      }
      onSyncRoomMusic?.({
        action: 'order',
        url: uploadedUrl,
        title: cleanTitle,
        artist: userName,
        trackId: savedTrackId,
        durationSec: probedDurationSec,
        autoPlay: !roomMusic?.isPlaying,
      });
      if (musicViewMode === 'choose') {
        void fetchSharedMusicList(musicPickerTab, musicLibrarySearch);
      }
    } catch (err) {
      notifyAlert(err instanceof Error ? err.message : 'Failed to upload music file.');
    } finally {
      setMusicUploading(false);
    }
  };

  // Strictly for error messages, permission warnings, and security alerts (never routine room successes)
  const notifyAlert = (msg: string) => {
    if (actionNoticeTimerRef.current !== null) {
      window.clearTimeout(actionNoticeTimerRef.current);
    }
    setRoomAlertNotice(msg);
    actionNoticeTimerRef.current = window.setTimeout(() => {
      actionNoticeTimerRef.current = null;
      setRoomAlertNotice(null);
    }, 3200);
  };

  useEffect(() => {
    if (!activeRoom?.id) {
      setRealContribData(null);
      return;
    }
    let cancelled = false;
    void fetch(`/api/rooms/${encodeURIComponent(activeRoom.id)}/contributions`, {
      credentials: 'include',
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { ok?: boolean; daily?: ContributionBucketRow[]; weekly?: ContributionBucketRow[]; total?: ContributionBucketRow[] } | null) => {
        if (!cancelled && d?.ok) {
          setRealContribData({
            daily: Array.isArray(d.daily) ? d.daily : [],
            weekly: Array.isArray(d.weekly) ? d.weekly : [],
            total: Array.isArray(d.total) ? d.total : [],
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeRoom?.id, authToken]);

  useEffect(() => {
    if (liveRoomContributions) {
      setRealContribData(liveRoomContributions);
    }
  }, [liveRoomContributions]);

  const currentRoomMode = activeRoom?.roomSettings?.roomMode || 'Normal';
  const isVideoRoom = currentRoomMode === 'Video';
  const isRelationshipRoom = currentRoomMode === 'Relationship';
  const micRequestMode = Boolean(activeRoom?.roomSettings?.micRequestMode);
  const pendingMicRequests = activeRoom?.micRequests ?? [];
  const myPendingMicRequest = pendingMicRequests.find(
    (req) => req.userId === userUid || req.publicId === userUid
  );

  const isVipActiveNow = userVipStatus === 'Active' && vipLevel > 0;

  const heartbeatAuthTokenRef = useRef<string | null>(authToken);
  heartbeatAuthTokenRef.current = authToken;

  // Room Chest Real-Time Heartbeat (tracks stay time accurately, stops immediately on exit)
  useEffect(() => {
    const roomId = activeRoom?.id;
    const tokenAtMount = heartbeatAuthTokenRef.current;
    if (!roomId || !tokenAtMount) {
      setRoomChestSnapshot(null);
      setRoomChestError(null);
      return;
    }
    let cancelled = false;
    const sendHeartbeat = async (isLeaving = false) => {
      const currentToken = heartbeatAuthTokenRef.current;
      if (!currentToken) return;
      if (!isLeaving && isRateLimitActive()) return;
      try {
        const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/room-chests/heartbeat`, {
          method: 'POST',
          credentials: 'include',
          keepalive: isLeaving,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${currentToken}`,
          },
          body: JSON.stringify({ isLeaving }),
        });
        if (!res.ok || cancelled || isLeaving) return;
        const data = (await res.json()) as { ok?: boolean; snapshot?: UserRoomChestSnapshot };
        if (data?.ok && data.snapshot && !cancelled) {
          setRoomChestSnapshot(data.snapshot);
          setRoomChestError(null);
        }
      } catch {
        // silent retry on next interval
      }
    };
    void sendHeartbeat(false);
    const interval = window.setInterval(() => {
      void sendHeartbeat(false);
    }, 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      void sendHeartbeat(true);
    };
  }, [activeRoom?.id]);

  const loadRoomChests = async (roomIdOverride?: string) => {
    const roomId = roomIdOverride || activeRoom?.id;
    if (!roomId || !authToken) return;
    setRoomChestLoading(true);
    setRoomChestError(null);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/room-chests`, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        snapshot?: UserRoomChestSnapshot;
        error?: string;
      } | null;
      if (!res.ok || !data?.ok || !data.snapshot) {
        setRoomChestError(data?.error || 'Could not load Room Chests right now.');
        return;
      }
      setRoomChestSnapshot(data.snapshot);
    } catch {
      setRoomChestError('Network error loading Room Chests.');
    } finally {
      setRoomChestLoading(false);
    }
  };

  // Refresh Room Chest snapshot immediately whenever the bottom panel opens or Admin updates config
  useEffect(() => {
    const roomId = activeRoom?.id;
    if (!showRoomChestPanel || !roomId || !authToken) return;
    void loadRoomChests(roomId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showRoomChestPanel, activeRoom?.id, authToken, roomChestEventTick, currentRoomMode]);

  // Sync Relationship Advancement state for Relationship Mode rooms
  const fetchRelAdv = async (roomId: string) => {
    if (!authToken) return;
    try {
      const relRes = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/relationship-advancement`, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (relRes.ok) {
        const rData = (await relRes.json()) as {
          ok?: boolean;
          state?: RelationshipAdvancementState | null;
        };
        if (rData?.ok && rData.state) {
          setRelAdvState(rData.state);
          // Permanently mirror active relationship pair's chest progress into Firestore
          const st = rData.state;
          if (st.hasActiveRelationship && st.leftSeat?.uid && st.rightSeat?.uid) {
            const unlockedTiers = st.tiers
              .filter((t) => t.enabled && st.cumulativeCharm >= t.requiredCharm)
              .map((t) => t.tierKey);
            void syncRelationshipChestProgressToFirestore({
              userAUid: st.leftSeat.uid,
              userBUid: st.rightSeat.uid,
              cumulativeCharm: st.cumulativeCharm,
              activeTagLabel: st.activeTagLabel,
              unlockedTiers,
              roomId,
            });
          }
        }
      }
    } catch {
      // keep existing state on transient error
    }
  };

  useEffect(() => {
    const roomId = activeRoom?.id;
    if (!roomId || !isRelationshipRoom || !authToken) return;
    void fetchRelAdv(roomId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRoom?.id, isRelationshipRoom, authToken, relAdvEventTick]);

  const handleUpdateRelAdvSeat = async (
    side: 'left' | 'right',
    action: 'sit' | 'leave'
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!activeRoom?.id || !authToken) return { ok: false, error: 'Sign in required' };
    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(activeRoom.id)}/relationship-advancement/seat`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
          body: JSON.stringify({ side, action }),
        }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        state?: RelationshipAdvancementState;
        error?: string;
      };
      if (!res.ok || !data.ok) return { ok: false, error: data.error || 'Could not update seat' };
      if (data.state) setRelAdvState(data.state);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error updating relationship seat' };
    }
  };

  const handleClaimRelAdvChest = async (tierKey: RelationshipChestTierKey) => {
    if (!activeRoom?.id || !authToken) return { ok: false, error: 'Sign in required' };
    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(activeRoom.id)}/relationship-advancement/claim`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
          body: JSON.stringify({ tierKey }),
        }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        tierName?: string;
        tier?: { name?: string };
        rewards?: Array<{ rewardType: string; label: string; quantity: number; durationDays: number | null }>;
        grantedRewards?: Array<{ rewardType: string; label: string; quantity: number; durationDays: number | null }>;
        state?: RelationshipAdvancementState;
        user?: Record<string, unknown>;
        error?: string;
      };
      if (!res.ok || !data.ok) return { ok: false, error: data.error || 'Could not claim chest' };
      const resolvedRewards = data.rewards || data.grantedRewards || [];
      const resolvedTierName = data.tierName || data.tier?.name;
      if (data.state) {
        setRelAdvState(data.state);
        // Permanently persist both updated progress and immutable claim record in Firebase Firestore
        const st = data.state;
        if (st.leftSeat?.uid && st.rightSeat?.uid) {
          const claimedTierObj = st.tiers.find((t) => t.tierKey === tierKey);
          const unlockedTiers = st.tiers
            .filter((t) => t.enabled && st.cumulativeCharm >= t.requiredCharm)
            .map((t) => t.tierKey);
          const rewardsSummary = resolvedRewards
            .map((r) => (r.rewardType === 'coins' ? `${r.quantity} Coins` : r.label))
            .join(', ');
          void syncRelationshipChestProgressToFirestore({
            userAUid: st.leftSeat.uid,
            userBUid: st.rightSeat.uid,
            cumulativeCharm: st.cumulativeCharm,
            activeTagLabel: st.activeTagLabel,
            unlockedTiers,
            roomId: activeRoom.id,
          });
          void syncRelationshipChestClaimToFirestore({
            userAUid: st.leftSeat.uid,
            userBUid: st.rightSeat.uid,
            tierKey,
            tierName: resolvedTierName || claimedTierObj?.name || tierKey,
            requiredCharm: claimedTierObj?.requiredCharm ?? 0,
            cumulativeCharmAtClaim: st.cumulativeCharm,
            rewardsSummary,
            roomId: activeRoom.id,
          });
        }
      }
      if (data.user) onSyncServerUser?.(data.user);
      return { ok: true, tierName: resolvedTierName, rewards: resolvedRewards };
    } catch {
      return { ok: false, error: 'Network error claiming relationship chest' };
    }
  };

  const handleClaimRoomChestSlot = async (slotIndex: number) => {
    if (!activeRoom?.id || !authToken) return { ok: false, error: 'Sign in required' };
    setClaimingRoomChestSlot(slotIndex);
    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(activeRoom.id)}/room-chests/claim`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
          body: JSON.stringify({ slotIndex }),
        }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        slotName?: string;
        cycleKey?: string;
        slot?: { name?: string };
        rewards?: Array<{ rewardType: string; label: string; quantity: number; durationDays: number | null }>;
        grantedRewards?: Array<{ rewardType: string; label: string; quantity: number; durationDays: number | null }>;
        snapshot?: UserRoomChestSnapshot;
        user?: Record<string, unknown>;
        error?: string;
      };
      if (!res.ok || !data.ok) return { ok: false, error: data.error || 'Could not claim chest' };
      const resolvedRewards = data.rewards || data.grantedRewards || [];
      const resolvedSlotName = data.slotName || data.slot?.name || `Room Chest ${slotIndex}`;
      if (data.snapshot) setRoomChestSnapshot(data.snapshot);
      if (data.user) onSyncServerUser?.(data.user);
      const rewardsSummary = resolvedRewards
        .map((r) => (r.rewardType === 'coins' ? `${r.quantity} Coins` : r.label))
        .join(', ');
      void syncRoomChestClaimToFirestore({
        slotIndex,
        slotName: resolvedSlotName,
        cycleKey: data.cycleKey || 'never',
        rewardsSummary,
        roomId: activeRoom.id,
      });
      return { ok: true, slotName: resolvedSlotName, rewards: resolvedRewards };
    } catch {
      return { ok: false, error: 'Network error claiming room chest' };
    } finally {
      setClaimingRoomChestSlot(null);
    }
  };

  const hasReadyRoomChest = Boolean(
    roomChestSnapshot?.slots.some((s) => s.state === 'claimable')
  );

  const canSendVipGift = (g: VirtualGift) => {
    if (g.category !== 'vip') return false;
    const reqVip = Math.max(1, Number(g.vipLevel ?? 1));
    if (isAppAdmin) return true;
    return isVipActiveNow && vipLevel >= reqVip;
  };

  const canSendSuperGift = (g: VirtualGift) => {
    if (g.category !== 'super') return false;
    if (isAppAdmin) return true;
    const minVip = Math.max(0, Number(g.minVipLevel ?? 0));
    if (minVip > 0 && (!isVipActiveNow || vipLevel < minVip)) return false;
    const allowed = g.allowedUserUids ?? [];
    if (allowed.length > 0) {
      const uidSet = new Set(
        [userUid, userInternalUid].filter(Boolean).map((v) => String(v).toLowerCase())
      );
      if (!allowed.some((id) => uidSet.has(String(id).toLowerCase()))) return false;
    }
    return true;
  };

  const resolveOwnedPackageEntry = (
    gift: VirtualGift
  ): { itemId: string; qty: number; expiresAt?: number } | null => {
    const nonGiftCategories = new Set([
      'ring',
      'frame',
      'badge',
      'entry',
      'title',
      'bubble',
      'relationship_tag',
      'seat_frame',
      'background',
    ]);
    const cat = String(gift.category || '').toLowerCase();
    if (nonGiftCategories.has(cat)) return null;
    if (/^ring(?:-gift)?-\d+$/i.test(gift.id)) return null;
    const now = Date.now();
    const exp = ownedItemExpiries[gift.id];
    if (exp && exp <= now) return null;
    const qty = Number(tokenQtyById[gift.id] ?? 0);
    if (qty > 0) {
      return { itemId: gift.id, qty, expiresAt: exp };
    }
    return null;
  };

  const filteredDockGifts = useMemo(() => {
    if (giftCategoryFilter === 'package') {
      const now = Date.now();
      const nonGiftCategories = new Set([
        'ring',
        'frame',
        'badge',
        'entry',
        'title',
        'bubble',
        'relationship_tag',
        'seat_frame',
        'background',
      ]);
      return gifts.filter((g) => {
        const cat = String(g.category || '').toLowerCase();
        if (nonGiftCategories.has(cat)) return false;
        if (/^ring(?:-gift)?-\d+$/i.test(g.id)) return false;
        const exp = ownedItemExpiries[g.id];
        if (exp && exp <= now) return false;
        const qty = Number(tokenQtyById[g.id] ?? 0);
        return qty > 0;
      });
    }
    if (giftCategoryFilter === 'gift') {
      return gifts.filter((g) => (g.category || 'standard') === 'standard');
    }
    if (giftCategoryFilter === 'special') {
      return gifts.filter(
        (g) =>
          canSendSuperGift(g) ||
          (g.category !== 'vip' &&
            g.category !== 'ring' &&
            ['Epic', 'Legendary', 'Mythic', 'Signature'].includes(g.rarity))
      );
    }
    return gifts
      .filter((g) => canSendVipGift(g))
      .sort((a, b) => Number(a.vipLevel ?? 1) - Number(b.vipLevel ?? 1));
  }, [
    gifts,
    activeShopCatalog,
    giftCategoryFilter,
    isVipActiveNow,
    vipLevel,
    isAppAdmin,
    userUid,
    userInternalUid,
    ownedItemIds,
    ownedItemExpiries,
    tokenQtyById,
  ]);

  const selectedGift =
    filteredDockGifts.find((g) => g.id === selectedGiftId) ??
    filteredDockGifts[0] ??
    null;

  const roomRecipientCandidates: Array<{ uid: string; name: string; avatar: AvatarConfig }> = [];
  if (activeRoom) {
    for (const s of activeRoom.seats) {
      if (s.occupant && !roomRecipientCandidates.some((c) => c.uid === s.occupant!.uid)) {
        roomRecipientCandidates.push({
          uid: s.occupant.uid,
          name: s.occupant.name,
          avatar: s.occupant,
        });
      }
    }
    for (const l of activeRoom.listeners) {
      if (!roomRecipientCandidates.some((c) => c.uid === l.uid)) {
        const av: AvatarConfig = {
          id: l.avatarId || `lis-${l.uid}`,
          uid: l.uid,
          name: l.name,
          handle: `@${l.name.toLowerCase().replace(/\s+/g, '') || 'user'}`,
          photoUrl: l.photoUrl || undefined,
          equippedFrameId: l.equippedFrameId ?? null,
          isOfficialAdmin: Boolean(l.isOfficialAdmin),
          accountRole: l.accountRole,
          skinTone: '#D69E76',
          hairColor: '#1E293B',
          robeColor: '#06B6D4',
          accentColor: '#A5F3FC',
          ornament: 'lotus',
        };
        roomRecipientCandidates.push({ uid: l.uid, name: l.name, avatar: av });
      }
    }
  }

  const activeRecipientCandidate =
    roomRecipientCandidates.find((c) => c.uid === selectedRecipientUid) ??
    roomRecipientCandidates.find((c) => c.name === selectedRecipient) ??
    roomRecipientCandidates[0];

  const activeBg =
    ROOM_BACKGROUND_THEMES.find((b) => b.id === activeRoom?.bgThemeId) ??
    ROOM_BACKGROUND_THEMES[0];
  const nextExpTarget = activeRoom ? getRoomNextExp(activeRoom.level) : 15_000;
  const activeLevelInfo = activeRoom
    ? ROOM_LEVEL_INFO[Math.max(0, Math.min(29, activeRoom.level - 1))]
    : null;

  useEffect(() => {
    if (!showListenersDrawer || sheetTab !== 'members' || !activeRoom?.id) return;
    let cancelled = false;
    setRoomMembersLoading(true);
    void fetch(`/api/rooms/${encodeURIComponent(activeRoom.id)}/members`, {
      credentials: 'include',
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { ok?: boolean; members?: RoomMemberInfo[] } | null) => {
        if (!cancelled && d?.ok && Array.isArray(d.members)) {
          setRoomMembersList(d.members);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setRoomMembersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showListenersDrawer, sheetTab, activeRoom?.id, activeRoom?.memberUids.length, authToken]);

  useEffect(() => {
    if (!showSettingsModal || settingsSubPage !== 'blocklist' || !activeRoom?.id) return;
    let cancelled = false;
    setRoomKicksLoading(true);
    void fetch(`/api/rooms/${encodeURIComponent(activeRoom.id)}/kicks`, {
      credentials: 'include',
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { ok?: boolean; kicks?: RoomKickRecord[] } | null) => {
        if (!cancelled && d?.ok && Array.isArray(d.kicks)) {
          setRoomKicksList(d.kicks);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setRoomKicksLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showSettingsModal, settingsSubPage, activeRoom?.id, authToken]);

  useEffect(() => {
    setFetchedOperationRecords(null);
  }, [activeRoom?.id]);

  useEffect(() => {
    if (!showSettingsModal || settingsSubPage !== 'operation-record' || !activeRoom?.id) return;
    let cancelled = false;
    setOperationRecordsLoading(true);
    void fetch(`/api/rooms/${encodeURIComponent(activeRoom.id)}/operation-records`, {
      credentials: 'include',
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { ok?: boolean; operationRecords?: RoomOperationRecord[] } | null) => {
        if (!cancelled && d?.ok && Array.isArray(d.operationRecords)) {
          setFetchedOperationRecords(d.operationRecords);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setOperationRecordsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showSettingsModal, settingsSubPage, activeRoom?.id, authToken]);

  const isOwner = activeRoom ? activeRoom.ownerUid === userUid : false;
  const isCoOwner = activeRoom ? (activeRoom.coOwnerUids ?? []).includes(userUid) : false;
  const isAdmin = activeRoom ? activeRoom.adminUids.includes(userUid) : false;
  const hasModAuthority = isOwner || isCoOwner || isAdmin;
  const hasDealAuthority = isOwner || isCoOwner || isAdmin || isAppAdmin;
  const canManageAdmins = isOwner || isCoOwner || isAppAdmin;
  const canManageCoOwners = isOwner || isAppAdmin;
  const roomCoOwnerUids = activeRoom?.coOwnerUids ?? [];
  const maxCoOwnerSlots = activeRoom
    ? (activeRoom.maxCoOwners ??
      (activeRoom.level >= 20
        ? 5
        : activeRoom.level >= 15
          ? 3
          : activeRoom.level >= 10
            ? 2
            : activeRoom.level >= 6
              ? 1
              : 0))
    : 0;
  const canControlMusic = hasDealAuthority || userSeatIndex !== null;
  const isJoinedMember = activeRoom ? activeRoom.memberUids.includes(userUid) : false;
  const isClosedRoom = activeRoom?.status === 'closed';

  // Strict client-side mirror of backend room moderation hierarchy:
  // AppAdmin(5) > Owner(4) > Co-Owner(3) > Admin(2) > Normal(1).
  const getRoomRoleRankUi = (targetUid: string, targetAccountRole?: string | null): number => {
    if (targetAccountRole === 'super_admin' || targetAccountRole === 'admin') return 5;
    if (!activeRoom) return 1;
    if (activeRoom.ownerUid === targetUid) return 4;
    if (!activeRoom.isOfficial && roomCoOwnerUids.includes(targetUid)) return 3;
    if (!activeRoom.isOfficial && activeRoom.adminUids.includes(targetUid)) return 2;
    return 1;
  };
  const myRoomRoleRank = isAppAdmin ? 5 : isOwner ? 4 : isCoOwner ? 3 : isAdmin ? 2 : 1;
  const canModerateRoomTargetUi = (
    targetUid: string,
    targetPublicId?: string | null,
    targetAccountRole?: string | null
  ): boolean => {
    if (!activeRoom) return false;
    if (targetUid === userUid || (targetPublicId && targetPublicId === userUid)) return false;
    if (targetUid === activeRoom.ownerUid || (targetPublicId && targetPublicId === activeRoom.ownerUid)) {
      return false;
    }
    const targetRank = Math.max(
      getRoomRoleRankUi(targetUid, targetAccountRole),
      targetPublicId ? getRoomRoleRankUi(targetPublicId, targetAccountRole) : 1
    );
    return myRoomRoleRank > 1 && myRoomRoleRank > targetRank;
  };

  const roomMusic = activeRoom?.roomSettings?.roomMusic ?? null;
  const roomMusicRepeatMode: 'off' | 'one' | 'all' =
    roomMusic?.repeatMode === 'one' || roomMusic?.repeatMode === 'all' ? roomMusic.repeatMode : 'off';
  const roomMusicQueue = useMemo(
    () => (roomMusic?.queue ?? roomMusic?.playlist ?? []).filter((t) => Boolean(t?.url)),
    [roomMusic]
  );
  const currentMusicTrack = useMemo(
    () =>
      roomMusicQueue.find((t) => t.id === roomMusic?.currentTrackId) ??
      roomMusicQueue[0] ??
      null,
    [roomMusicQueue, roomMusic?.currentTrackId]
  );

  const formatMusicTimeHMS = (raw: number): string => {
    if (!Number.isFinite(raw) || raw < 0) return '00:00:00';
    const whole = Math.floor(raw);
    const hrs = Math.floor(whole / 3600);
    const mins = Math.floor((whole % 3600) / 60);
    const secs = whole % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleOrderSharedTrack = (track: SharedMusicTrack) => {
    if (!canControlMusic) {
      notifyAlert('Take a mic seat or ask host/admin to order songs.');
      return;
    }
    onSyncRoomMusic?.({
      action: 'order',
      url: track.audioUrl,
      title: track.title,
      artist: track.artist || track.uploadedByName || undefined,
      trackId: track.id,
      durationSec: track.durationSec ?? undefined,
      autoPlay: !roomMusic?.isPlaying,
    });
    void fetch(`/api/music/${encodeURIComponent(track.id)}/recent`, {
      method: 'POST',
      credentials: 'include',
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
    }).catch(() => {});
  };

  const handleCycleRepeatMode = () => {
    if (!canControlMusic) return;
    const nextMode: 'off' | 'one' | 'all' =
      roomMusicRepeatMode === 'off' ? 'all' : roomMusicRepeatMode === 'all' ? 'one' : 'off';
    onSyncRoomMusic?.({ action: 'set_repeat', repeatMode: nextMode });
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('ogv_room_music_vol', String(roomMusicVolume));
    }
    const audioEl = roomMusicAudioRef.current;
    if (audioEl) {
      audioEl.volume = speakerEnabled ? roomMusicVolume : 0;
      audioEl.muted = !speakerEnabled;
    }
  }, [roomMusicVolume, speakerEnabled]);

  const activeRoomIdForMusic = activeRoom?.id ?? '';
  const currentMusicTrackId = currentMusicTrack?.id ?? '';
  const currentMusicTrackUrl = currentMusicTrack?.url ?? '';
  const currentMusicTrackDuration = Number(currentMusicTrack?.durationSec ?? 0);
  const isRoomMusicPlaying = Boolean(roomMusic?.isPlaying);
  const roomMusicStartedAtMs = Number(roomMusic?.startedAtMs ?? 0);
  const roomMusicSeekSec = Number(roomMusic?.currentTimeSec ?? roomMusic?.positionSec ?? 0);

  useEffect(() => {
    const audioEl = roomMusicAudioRef.current;
    if (!audioEl) return;
    if (!activeRoomIdForMusic || !currentMusicTrackId || !currentMusicTrackUrl) {
      if (!audioEl.paused) audioEl.pause();
      audioEl.removeAttribute('data-track-id');
      setMusicCurrentSec(0);
      setMusicDurationSec(0);
      return;
    }
    if (audioEl.getAttribute('data-track-id') !== currentMusicTrackId) {
      audioEl.src = currentMusicTrackUrl;
      audioEl.setAttribute('data-track-id', currentMusicTrackId);
      setMusicCurrentSec(Math.max(0, roomMusicSeekSec));
      setMusicDurationSec(currentMusicTrackDuration > 0 ? currentMusicTrackDuration : 0);
    }
    audioEl.volume = speakerEnabled ? roomMusicVolume : 0;
    audioEl.muted = !speakerEnabled;
    const targetSec =
      isRoomMusicPlaying && roomMusicStartedAtMs > 0
        ? Math.max(0, (Date.now() - roomMusicStartedAtMs) / 1000)
        : Math.max(0, roomMusicSeekSec);
    if (Number.isFinite(targetSec) && Math.abs(audioEl.currentTime - targetSec) > 2.2) {
      try {
        audioEl.currentTime = targetSec;
        setMusicCurrentSec(targetSec);
      } catch {
        // Metadata not ready yet
      }
    }
    if (isRoomMusicPlaying) {
      if (audioEl.paused) {
        void audioEl.play().catch(() => {});
      }
    } else if (!audioEl.paused) {
      audioEl.pause();
    }
  }, [
    activeRoomIdForMusic,
    currentMusicTrackId,
    currentMusicTrackUrl,
    currentMusicTrackDuration,
    isRoomMusicPlaying,
    roomMusicStartedAtMs,
    roomMusicSeekSec,
    roomMusicVolume,
    speakerEnabled,
  ]);

  const extractYoutubeEmbedUrl = (rawUrl?: string | null): string | null => {
    const clean = (rawUrl || '').trim();
    if (!clean) return null;
    const ytMatch =
      /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/))([A-Za-z0-9_-]{11})/.exec(clean) ||
      (/^([A-Za-z0-9_-]{11})$/.exec(clean));
    if (!ytMatch) return null;
    return `https://www.youtube-nocookie.com/embed/${ytMatch[1]}?autoplay=1&rel=0`;
  };

  // Real Backend Contributor Leaderboard (Daily / Weekly / Total from real gift transactions)
  const contributorRows = useMemo(() => {
    if (!activeRoom) return [];
    const bucketKey: 'daily' | 'weekly' | 'total' =
      contribPeriod === 'Daily' ? 'daily' : contribPeriod === 'Weekly' ? 'weekly' : 'total';
    const backendList = (liveRoomContributions ?? realContribData)?.[bucketKey];

    const byKey = new Map<
      string,
      {
        uid: string;
        name: string;
        avatar: AvatarConfig;
        vipLevel: number;
        charmLevel: number;
        coinsSpent: number;
      }
    >();

    const buildAvatarForRow = (
      uid: string,
      name: string,
      photoUrl?: string | null
    ): AvatarConfig => {
      const seat = activeRoom.seats.find(
        (s) => s.occupant?.uid === uid || s.occupant?.publicId === uid
      );
      const lis = activeRoom.listeners.find((l) => l.uid === uid);
      const isMe = uid === userUid;
      if (isMe) {
        return {
          id: 'user-self',
          uid: userUid,
          name: userName,
          handle: `@${userName.toLowerCase()}`,
          photoUrl: photoUrl || seat?.occupant?.photoUrl || undefined,
          equippedFrameId: equippedFrameId ?? seat?.occupant?.equippedFrameId ?? null,
          skinTone: '#E0AC89',
          hairColor: '#1E293B',
          robeColor: '#F59E0B',
          accentColor: '#FBBF24',
          ornament: 'crown',
          isOfficialAdmin: Boolean(isAppAdmin),
          accountRole: userRole,
        };
      }
      if (seat?.occupant) return seat.occupant;
      return {
        id: lis?.avatarId ?? `u-${uid}`,
        uid,
        name: name || lis?.name || `User ${uid.slice(-4)}`,
        handle: `@user`,
        photoUrl: photoUrl || lis?.photoUrl || undefined,
        equippedFrameId: lis?.equippedFrameId ?? null,
        skinTone: '#D69E76',
        hairColor: '#1E293B',
        robeColor: '#06B6D4',
        accentColor: '#A5F3FC',
        ornament: 'lotus',
        isOfficialAdmin: Boolean(lis?.isOfficialAdmin),
        accountRole: lis?.accountRole,
      };
    };

    if (Array.isArray(backendList) && backendList.length > 0) {
      for (const item of backendList) {
        const displayUid = item.publicId || item.uid;
        const avatar = buildAvatarForRow(displayUid, item.name, item.photoUrl);
        byKey.set(displayUid, {
          uid: displayUid,
          name: item.name || avatar.name,
          avatar,
          vipLevel: Number(item.vipLevel ?? 0),
          charmLevel: getCharmLevelInfo(Number((item as { charmPoints?: number }).charmPoints ?? 0)).current.level,
          coinsSpent: Number(item.amount ?? 0),
        });
      }
    }

    // Merge live session deltas / fallback when backend bucket hasn't loaded yet
    const spentMap: Record<string, number> = { ...(activeRoom.coinsSpentByUid ?? {}) };
    const candidateUids = new Set<string>([...Object.keys(spentMap), userUid]);
    activeRoom.seats.forEach((s) => s.occupant && candidateUids.add(s.occupant.uid));
    activeRoom.listeners.forEach((l) => candidateUids.add(l.uid));

    for (const uid of candidateUids) {
      if (byKey.has(uid)) continue;
      const seat = activeRoom.seats.find((s) => s.occupant?.uid === uid);
      const lis = activeRoom.listeners.find((l) => l.uid === uid);
      const avatar = buildAvatarForRow(uid, lis?.name || seat?.occupant?.name || '');
      const isMe = uid === userUid;
      const rowVip = isMe ? vipLevel : (seat?.vipLevel ?? lis?.vipLevel ?? 0);
      const rowCharm = isMe ? charm : (seat?.charmValue ?? lis?.charm ?? 0);
      const fallbackSpend = spentMap[uid] ?? 0;
      if (fallbackSpend > 0 || isMe) {
        byKey.set(uid, {
          uid,
          name: avatar.name,
          avatar,
          vipLevel: rowVip,
          charmLevel: getCharmLevelInfo(rowCharm).current.level,
          coinsSpent: fallbackSpend,
        });
      }
    }

    return Array.from(byKey.values())
      .filter((r) => r.coinsSpent > 0 || r.uid === userUid)
      .sort((a, b) => b.coinsSpent - a.coinsSpent);
  }, [activeRoom, contribPeriod, liveRoomContributions, realContribData, userUid, userName, vipLevel, charm, isAppAdmin]);

  const userContribIndex = contributorRows.findIndex((r) => r.uid === userUid);
  const userContribRow = userContribIndex >= 0 ? contributorRows[userContribIndex] : null;
  const top3Contributors = contributorRows.slice(0, 3);

  const entryItem = vipEntryBanner?.effectId
    ? SHOP_ITEMS.find((i) => i.id === vipEntryBanner.effectId)
    : undefined;

  const entryEffectMeta = (() => {
    const variant = entryItem?.styleVariant || 'flame';
    if (variant === 'car') {
      return {
        icon: '🏎️',
        gradient: 'linear-gradient(90deg, rgba(56,189,248,0.65), rgba(37,99,235,0.45), rgba(13,12,24,0.85))',
        border: '#38BDF8',
      };
    }
    if (variant === 'river') {
      return {
        icon: '🌊',
        gradient: 'linear-gradient(90deg, rgba(34,211,238,0.65), rgba(6,182,212,0.4), rgba(13,12,24,0.85))',
        border: '#22D3EE',
      };
    }
    if (variant === 'golden-palace') {
      return {
        icon: '🏛️',
        gradient: 'linear-gradient(90deg, rgba(253,224,71,0.7), rgba(245,158,11,0.45), rgba(13,12,24,0.85))',
        border: '#FDE047',
      };
    }
    if (variant === 'throne') {
      return {
        icon: '👑',
        gradient: 'linear-gradient(90deg, rgba(239,68,68,0.65), rgba(245,158,11,0.4), rgba(13,12,24,0.85))',
        border: '#EF4444',
      };
    }
    if (variant === 'crab') {
      return {
        icon: '🦀',
        gradient: 'linear-gradient(90deg, rgba(249,115,22,0.65), rgba(244,63,94,0.4), rgba(13,12,24,0.85))',
        border: '#F97316',
      };
    }
    return {
      icon: '🔥',
      gradient: 'linear-gradient(90deg, rgba(251,191,36,0.65), rgba(168,85,247,0.4), rgba(13,12,24,0.85))',
      border: '#FBBF24',
    };
  })();

  const openTargetByUid = (uid: string, fallbackName: string) => {
    if (!activeRoom) return;
    setInviteSeatPickerTarget(null);
    const seatMatch = activeRoom.seats.find(
      (s) => s.occupant?.uid === uid || s.occupant?.publicId === uid
    );
    if (seatMatch?.occupant) {
      setActionTarget({
        uid: seatMatch.occupant.uid,
        name: seatMatch.occupant.name,
        avatar: seatMatch.occupant,
        vipLevel: seatMatch.isUser ? vipLevel : (seatMatch.vipLevel ?? 0),
        charm: seatMatch.isUser ? charm : (seatMatch.charmValue ?? 0),
        seatIndex: seatMatch.seatIndex,
        isMuted: seatMatch.isMuted,
        customTitle: seatMatch.isUser
          ? (userCustomTitle ?? seatMatch.occupant.customTitle ?? null)
          : (seatMatch.occupant.customTitle ?? null),
        isLifted: Boolean(seatMatch.isLifted || seatMatch.occupant.isLifted),
      });
      return;
    }
    const listenerMatch = activeRoom.listeners.find((l) => l.uid === uid);
    const displayName = listenerMatch?.name ?? fallbackName;
    const av: AvatarConfig = {
      id: listenerMatch?.avatarId || `ext-${uid}`,
      uid,
      publicId: uid,
      name: displayName,
      photoUrl: listenerMatch?.photoUrl || undefined,
      equippedFrameId: listenerMatch?.equippedFrameId ?? null,
      isOfficialAdmin: Boolean(listenerMatch?.isOfficialAdmin),
      accountRole: listenerMatch?.accountRole,
      handle: `@${displayName.toLowerCase().replace(/\s+/g, '') || 'user'}`,
      customTitle: listenerMatch?.customTitle ?? null,
      isLifted: Boolean(listenerMatch?.isLifted),
      skinTone: '#D69E76',
      hairColor: '#1E293B',
      robeColor: '#06B6D4',
      accentColor: '#A5F3FC',
      ornament: 'crown',
    };
    setActionTarget({
      uid,
      name: displayName,
      avatar: av,
      vipLevel: listenerMatch?.vipLevel ?? 0,
      charm: listenerMatch?.charm ?? 0,
      isMuted: listenerMatch?.isMuted,
      isListener: true,
      customTitle: listenerMatch?.customTitle ?? null,
      isLifted: Boolean(listenerMatch?.isLifted),
    });
  };

  const openCpPartnerProfileFromCard = (target: SelectedRoomTarget) => {
    const cp = target.avatar.cpPartner;
    if (!cp || !activeRoom) return;
    const seatMatch = activeRoom.seats.find((s) => s.occupant?.uid === cp.partnerUid);
    const partnerAvatar: AvatarConfig = seatMatch?.occupant ?? {
      id: cp.partnerAvatarId || `cp-${cp.partnerUid}`,
      uid: cp.partnerUid,
      name: cp.partnerName,
      photoUrl: cp.partnerPhotoUrl || undefined,
      handle: `@${cp.partnerName.toLowerCase().replace(/\s+/g, '')}`,
      skinTone: '#D69E76',
      hairColor: '#1E293B',
      robeColor: '#06B6D4',
      accentColor: '#A5F3FC',
      ornament: 'lotus',
    };
    const reciprocalCp = {
      partnerUid: target.uid,
      partnerName: target.name,
      partnerAvatarId: target.avatar.id,
      ringNumber: cp.ringNumber,
      ringName: cp.ringName,
      cpCharm: cp.cpCharm,
      since: cp.since,
    };
    onInspectUser({
      avatar: { ...partnerAvatar, cpPartner: reciprocalCp },
      vipLevel: seatMatch?.isUser ? vipLevel : (seatMatch?.vipLevel ?? 0),
      charm: seatMatch?.isUser ? charm : (seatMatch?.charmValue ?? (cp.cpCharm ?? 0)),
      cpPartner: reciprocalCp,
      ringNumber: cp.ringNumber,
      roomId: activeRoom.id,
      roomTitle: activeRoom.title,
    });
    setActionTarget(null);
    setShowCardReplyInput(false);
    setShowCardCpId(false);
  };

  // Enlarged seat DPs; Seat 0 reserved exclusively for Room Owner ("Leave" when absent)
  const renderCircularSeat = (
    seat: VoiceSeat,
    isTopSeat: boolean,
    pkBadgeSide?: 'pink' | 'blue',
    isVideoCompact?: boolean,
    compactExtraSeat?: boolean,
    hidePkPill?: boolean
  ) => {
    const isStandardRoom = !activeRoom?.isOfficial;
    const avatarSize = isVideoCompact
      ? 36
      : compactExtraSeat
        ? 40
        : pkBadgeSide
          ? 46
          : isStandardRoom
            ? isTopSeat
              ? 58
              : 48
            : isTopSeat
              ? 48
              : 40;
    const emptyRingClass = isVideoCompact
      ? 'h-[36px] w-[36px]'
      : compactExtraSeat
        ? 'h-[40px] w-[40px]'
        : pkBadgeSide
          ? 'h-[46px] w-[46px]'
          : isStandardRoom
            ? isTopSeat
              ? 'h-[58px] w-[58px]'
              : 'h-[48px] w-[48px]'
            : isTopSeat
              ? 'h-[48px] w-[48px]'
              : 'h-[40px] w-[40px]';

    const seatTileSizeClass = isVideoCompact
      ? 'w-[54px] h-[56px]'
      : compactExtraSeat
        ? 'w-[58px] h-[60px]'
        : pkBadgeSide
          ? 'w-[68px] h-[74px]'
          : isStandardRoom
            ? isTopSeat
              ? 'w-[78px] h-[80px]'
              : 'w-[68px] h-[70px]'
            : isTopSeat
              ? 'w-[68px] h-[70px]'
              : 'w-[60px] h-[62px]';

    const ringBorderClass =
      pkBadgeSide === 'pink'
        ? 'border-2 border-pink-400 shadow-[0_0_12px_rgba(236,72,153,0.55)]'
        : pkBadgeSide === 'blue'
          ? 'border-2 border-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.55)]'
          : '';

    const isOwnerOnlySeat = seat.seatIndex === 0;
    const rawOccupant = seat.occupant;
    const occupant =
      isOwnerOnlySeat && rawOccupant && activeRoom && rawOccupant.uid !== activeRoom.ownerUid
        ? null
        : rawOccupant;

    if (!occupant) {
      const seatMutedFlag = Boolean(seat.isSeatMuted && !isOwnerOnlySeat);
      const ownerAvatarPhoto = activeRoom?.ownerPhotoUrl || activeRoom?.dpUrl || null;
      const isOwnerPresentInRoom = Boolean(
        activeRoom &&
          (activeRoom.ownerPresent === true ||
            isOwner ||
            activeRoom.seats.some((s) => s.occupant && s.occupant.uid === activeRoom.ownerUid) ||
            activeRoom.listeners.some(
              (l) => l.uid === activeRoom.ownerUid || l.roomRole === 'owner'
            ))
      );
      return (
        <div
          key={seat.seatIndex}
          className={`relative flex shrink-0 flex-col items-center justify-start ${seatTileSizeClass}`}
        >
          <button
            type="button"
            disabled={!hasModAuthority && (seat.isLocked || isClosedRoom)}
            onClick={() => {
              if (isClosedRoom) {
                notifyAlert('Room is currently closed. Waiting for Owner or Room Admin to enter.');
                return;
              }
              if (isOwnerOnlySeat && !isOwner) {
                notifyAlert('Owner Seat is reserved exclusively for the Room Owner.');
                return;
              }
              if (hasModAuthority && !isOwnerOnlySeat) {
                setShowSeatInvitePicker(false);
                setEmptySeatMenuIndex(seat.seatIndex);
                return;
              }
              if (seat.isLocked) {
                notifyAlert('This seat is locked by room moderation.');
                return;
              }
              if (isOwner && !isOwnerOnlySeat) {
                notifyAlert('Owner Seat (Seat 1) is permanent; Room Owner cannot switch seat positions.');
                return;
              }
              if (micRequestMode && !hasDealAuthority && !isOwnerOnlySeat) {
                if (myPendingMicRequest) {
                  onCancelMicRequest?.(activeRoom!.id);
                } else {
                  onSendMicRequest?.(activeRoom!.id, seat.seatIndex);
                }
                return;
              }
              onJoinSeat(seat.seatIndex);
            }}
            className="group relative flex flex-col items-center disabled:cursor-not-allowed"
          >
            {isOwnerOnlySeat && activeRoom ? (
              <div className="relative flex flex-col items-center">
                <div
                  className={`relative flex items-center justify-center overflow-hidden rounded-full border-2 border-amber-400/70 bg-[#120D1E]/85 ${
                    isOwnerPresentInRoom ? 'opacity-100' : 'opacity-80'
                  } ${emptyRingClass}`}
                >
                  {ownerAvatarPhoto ? (
                    <img
                      src={ownerAvatarPhoto}
                      alt={activeRoom.hostName}
                      className={`h-full w-full object-cover ${
                        isOwnerPresentInRoom ? '' : 'grayscale-[22%]'
                      }`}
                    />
                  ) : (
                    <span className="font-display text-sm font-black text-amber-200">
                      {(activeRoom.hostName || 'O').slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  {!isOwnerPresentInRoom && (
                    <div className="pointer-events-none absolute inset-0 bg-slate-950/35" />
                  )}
                </div>
                {!isOwnerPresentInRoom && (
                  <span className="pointer-events-none absolute -bottom-1 z-20 rounded-full border border-amber-300/70 bg-slate-950/90 px-1.5 py-[1px] text-[7.5px] font-black tracking-wide text-amber-200 shadow">
                    Leave
                  </span>
                )}
              </div>
            ) : (
              <div
                className={`relative flex items-center justify-center rounded-full border transition-colors ${emptyRingClass} ${
                  pkBadgeSide === 'pink'
                    ? 'border-2 border-rose-400 bg-rose-500/15 text-rose-200'
                    : pkBadgeSide === 'blue'
                      ? 'border-2 border-sky-400 bg-sky-500/15 text-sky-200'
                      : seat.isLocked
                        ? 'border-slate-500/60 bg-slate-950/75 text-white'
                        : seatMutedFlag
                          ? 'border-rose-400/70 bg-rose-950/50 text-rose-300'
                          : 'border-[1.5px] border-purple-400/60 bg-[#120D1E]/75 text-amber-300 hover:border-purple-300'
                }`}
              >
                {seat.isLocked ? (
                  <Lock className="h-4 w-4 text-white" />
                ) : seatMutedFlag ? (
                  <MicOff className="h-4 w-4 text-rose-300" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                {seat.isLocked && seatMutedFlag && (
                  <span className="absolute -right-0.5 -bottom-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-rose-600 text-white ring-1 ring-slate-950">
                    <MicOff className="h-2 w-2" />
                  </span>
                )}
              </div>
            )}
            {pkBadgeSide && !hidePkPill ? (
              <span
                className={`-mt-1.5 inline-flex h-4 items-center gap-0.5 rounded-full px-1.5 text-[8px] font-black text-white shadow ${
                  pkBadgeSide === 'pink'
                    ? 'bg-gradient-to-r from-rose-500 to-pink-600'
                    : 'bg-gradient-to-r from-sky-500 to-blue-600'
                }`}
              >
                <Crown className="h-2.5 w-2.5" />
                <span>PK</span>
              </span>
            ) : !hidePkPill ? (
              <span
                className={`mt-1 block h-[16px] w-full truncate text-center leading-[16px] font-semibold ${
                  compactExtraSeat ? 'text-[7.5px]' : 'text-[8.5px]'
                } ${
                  isOwnerOnlySeat
                    ? 'text-amber-200'
                    : seatMutedFlag
                      ? 'text-rose-300'
                      : 'text-slate-300'
                }`}
              >
                {isOwnerOnlySeat
                  ? activeRoom?.hostName || 'Owner'
                  : seat.isLocked
                    ? 'Locked'
                    : seatMutedFlag
                      ? 'Muted'
                      : `Seat ${seat.seatIndex + 1}`}
              </span>
            ) : null}
          </button>
        </div>
      );
    }

    const seatCharm = seat.isUser ? charm : (seat.charmValue ?? Math.round(seat.giftScore / 5));
    const seatVip = Math.min(20, seat.isUser ? vipLevel : (seat.vipLevel ?? 0));
    const resolvedSeatFrameId = seat.isUser
      ? equippedFrameId
      : occupant.equippedFrameId ||
        (occupant.seatFrameNumber ? `frame-${occupant.seatFrameNumber}` : undefined);
    const resolvedSeatFrameImageUrl = resolvedSeatFrameId
      ? activeShopCatalog.find((s) => s.id === resolvedSeatFrameId)?.imageUrl ??
        getCustomShopItemImage(resolvedSeatFrameId)
      : undefined;
    const hasBlazingFx =
      seat.seatEffect === 'Blazing Fire' ||
      (seat.isUser && equippedSeatEffect === 'Blazing Fire Seat FX');
    const isSeatSpeaking =
      !seat.isMuted &&
      (seat.isUser ? isLiveMicActive : Boolean(seat.isSpeaking || (seat.audioLevel ?? 0) > 0.08));

    const resolvedCustomTitle = seat.isUser
      ? (userCustomTitle ?? occupant.customTitle ?? null)
      : (occupant.customTitle ?? null);
    const isSeatLifted = Boolean(seat.isLifted || occupant.isLifted);

    return (
      <div
        key={seat.seatIndex}
        className={`relative flex shrink-0 flex-col items-center justify-start ${seatTileSizeClass}`}
      >
        <div
          onClick={() => {
            setSelectedRecipient(occupant.name);
            setInviteSeatPickerTarget(null);
            setActionTarget({
              uid: occupant.uid,
              name: occupant.name,
              avatar: occupant,
              vipLevel: seatVip,
              charm: seatCharm,
              seatIndex: seat.seatIndex,
              isMuted: seat.isMuted,
              customTitle: resolvedCustomTitle,
              isLifted: isSeatLifted,
            });
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setSelectedRecipient(occupant.name);
              setInviteSeatPickerTarget(null);
              setActionTarget({
                uid: occupant.uid,
                name: occupant.name,
                avatar: occupant,
                vipLevel: seatVip,
                charm: seatCharm,
                seatIndex: seat.seatIndex,
                isMuted: seat.isMuted,
                customTitle: resolvedCustomTitle,
                isLifted: isSeatLifted,
              });
            }
          }}
          className={`relative cursor-pointer overflow-visible rounded-full transition-transform hover:scale-105 ${ringBorderClass}`}
          style={
            isSeatLifted
              ? { boxShadow: '0 0 18px rgba(250,204,21,0.75)' }
              : hasBlazingFx
                ? { boxShadow: '0 0 16px rgba(249,115,22,0.5)' }
                : activeAnimatedSeatStyle
                  ? {
                      boxShadow: `0 0 14px ${activeAnimatedSeatStyle.accentColor || '#F59E0B'}66`,
                    }
                  : undefined
          }
        >
          {activeAnimatedSeatStyle && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -inset-[2px] z-10 rounded-full animate-pulse"
              style={{
                border: `1.5px solid ${activeAnimatedSeatStyle.accentColor || '#F59E0B'}CC`,
                boxShadow: `inset 0 0 8px ${activeAnimatedSeatStyle.accentColor || '#F59E0B'}55`,
              }}
            />
          )}
          {isSeatSpeaking && (
            <>
              <span className="voice-speaking-ring" aria-hidden="true" />
              <span className="voice-speaking-ring-2" aria-hidden="true" />
            </>
          )}
          {hasBlazingFx && (
            <span className="absolute -top-0.5 -left-0.5 z-20 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-orange-500/90 text-white">
              <Flame className="h-2 w-2" />
            </span>
          )}
          {isSeatLifted && (
            <span
              title="Lifted Up"
              className="absolute -top-1 -right-1 z-20 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow-[0_0_10px_rgba(251,191,36,0.9)]"
            >
              <ArrowUpCircle className="h-3 w-3" />
            </span>
          )}
          {seat.activeEmote && (
            <div
              style={{ width: avatarSize, height: avatarSize }}
              className="pointer-events-none absolute inset-0 m-auto z-30 flex items-center justify-center overflow-hidden rounded-full bg-[#090F1D]/90"
            >
              <EmoteSpriteArt
                emoteNumber={seat.activeEmote.emoteNumber}
                imageUrl={seat.activeEmote.imageUrl}
                size={avatarSize}
                alt={seat.activeEmote.label}
                animated
                motion={seat.activeEmote.motion}
              />
            </div>
          )}
          <div className={seat.activeEmote ? 'opacity-0 transition-opacity duration-150' : 'opacity-100 transition-opacity duration-150'}>
            <AvatarArt
              avatar={occupant}
              size={avatarSize}
              isMuted={seat.isMuted}
              frameId={resolvedSeatFrameId}
              frameImageUrl={resolvedSeatFrameImageUrl}
              seatFrameNumber={seat.isUser ? undefined : occupant.seatFrameNumber}
            />
          </div>
          {seat.isMuted && (
            <span className="absolute right-0 bottom-0 z-30 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-rose-600 text-white shadow">
              <MicOff className="h-2 w-2" />
            </span>
          )}
        </div>

        {pkBadgeSide && !hidePkPill && (
          <span
            className={`-mt-1.5 z-10 inline-flex h-4 shrink-0 items-center gap-0.5 rounded-full px-1.5 text-[8px] font-black text-white shadow ${
              pkBadgeSide === 'pink'
                ? 'bg-gradient-to-r from-pink-500 to-rose-500'
                : 'bg-gradient-to-r from-sky-500 to-blue-600'
            }`}
          >
            <Crown className="h-2.5 w-2.5" />
            <span>PK</span>
          </span>
        )}

        {/* Fixed single-line seat username — all user badges, titles & tags hidden on voice seats for 100% seat stability */}
        <button
          type="button"
          onClick={() => {
            setInviteSeatPickerTarget(null);
            setActionTarget({
              uid: occupant.uid,
              name: occupant.name,
              avatar: occupant,
              vipLevel: seatVip,
              charm: seatCharm,
              seatIndex: seat.seatIndex,
              isMuted: seat.isMuted,
              customTitle: resolvedCustomTitle,
              isLifted: isSeatLifted,
            });
          }}
          className="mt-1 flex h-[16px] w-full shrink-0 flex-nowrap items-center justify-center overflow-hidden rounded px-0.5 hover:bg-white/10"
          title={occupant.name}
        >
          <span
            className={`block max-w-full truncate leading-[16px] font-bold ${
              isVideoCompact || compactExtraSeat ? 'text-[8.5px]' : 'text-[10px]'
            }`}
            style={getVipNameStyle(seatVip)}
          >
            {occupant.name}
          </span>
        </button>
      </div>
    );
  };

  // ROOMS DIRECTORY VIEW (Light Mode default + sleek Dark Mode)
  if (!activeRoom) {
    const myCreatedRoom = rooms.find(
      (r) => !r.isOfficial && (r.isUserCreated || r.ownerUid === userUid)
    );
    const hasSearchQuery = roomSearchQuery.trim().length > 0;
    const sortRoomsByActivity = (list: VoiceRoom[]) =>
      [...list].sort((a, b) => {
        const aOnline = a.status !== 'closed' && Number(a.listenerCount ?? 0) > 0;
        const bOnline = b.status !== 'closed' && Number(b.listenerCount ?? 0) > 0;
        if (aOnline !== bOnline) return aOnline ? -1 : 1;
        const diff = Number(b.listenerCount ?? 0) - Number(a.listenerCount ?? 0);
        if (diff !== 0) return diff;
        return Number(b.level ?? 1) - Number(a.level ?? 1);
      });
    const orderedDirectoryRooms = sortRoomsByActivity(filteredRooms);

    const myRoomHostAv = myCreatedRoom?.seats.find(
      (s) => s.occupant?.uid === myCreatedRoom.ownerUid
    )?.occupant;

    return (
      <div className="space-y-3.5 pb-2">
        {/* Top Voice Room Header Bar with Compact Create Voice Room (+) Icon */}
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h1 className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
            Voice Rooms
          </h1>
          <button
            type="button"
            onClick={onOpenCreateRoom}
            aria-label="Create Voice Room"
            title="Create Voice Room"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-violet-200 bg-white text-violet-600 shadow-sm transition-all hover:bg-violet-50 active:scale-95 dark:border-purple-400/45 dark:bg-gradient-to-br dark:from-[#2B1658] dark:to-[#150E2B] dark:text-purple-100 dark:hover:border-fuchsia-300/80 dark:hover:text-white"
          >
            <Plus className="h-4.5 w-4.5 stroke-[2.5]" />
          </button>
        </div>

        {/* User's Own Room Card (or Create Your Own Voice Room CTA) */}
        {myCreatedRoom ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-violet-200/80 bg-gradient-to-r from-white via-violet-50/70 to-purple-50/80 p-3.5 shadow-sm dark:border-purple-400/35 dark:from-[#16102B] dark:via-[#1D1338] dark:to-[#241340]">
            <div className="flex min-w-0 items-center gap-3">
              {myCreatedRoom.dpUrl || myRoomHostAv?.photoUrl ? (
                <img
                  src={myCreatedRoom.dpUrl || myRoomHostAv?.photoUrl}
                  alt={myCreatedRoom.title}
                  className="h-14 w-14 shrink-0 rounded-2xl border border-violet-200 object-cover shadow-xs dark:border-purple-400/35"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-violet-200 bg-violet-100 dark:border-purple-400/35 dark:bg-[#1E133B]">
                  <RoomLevelBadgeArt level={myCreatedRoom.level} size={38} />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-[10px] font-extrabold tracking-wider text-violet-600 uppercase dark:text-purple-300">
                  My Voice Room
                </div>
                <h2 className="font-display truncate text-[15px] font-extrabold text-slate-900 dark:text-white">
                  {myCreatedRoom.title}
                </h2>
                <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-semibold text-violet-700 dark:text-purple-200">Lv.{myCreatedRoom.level}</span>
                  <span className="text-slate-400">·</span>
                  {myCreatedRoom.status !== 'closed' && myCreatedRoom.listenerCount > 0 ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      {myCreatedRoom.listenerCount} Online
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-500 dark:text-slate-400">
                      <span className="h-1.5 w-1.5 rounded-full bg-slate-400 dark:bg-slate-500" />
                      Offline
                    </span>
                  )}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onSelectRoom(myCreatedRoom.id);
                setSelectedRecipient(myCreatedRoom.hostName);
              }}
              className="shrink-0 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 px-3.5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:brightness-105 active:scale-95"
            >
              Enter My Room
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-violet-300 bg-gradient-to-r from-white via-violet-50/70 to-purple-50/80 p-3.5 shadow-sm dark:border-purple-400/40 dark:from-[#150F28] dark:via-[#1C1236] dark:to-[#22123C]">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-violet-600 dark:bg-purple-500/20 dark:text-purple-300">
                <Mic className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display truncate text-sm font-extrabold text-slate-900 dark:text-white">
                  Create Your Own Voice Room
                </h2>
                <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-300">
                  Host live audio parties, PK battles &amp; invite friends
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenCreateRoom}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 px-3.5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:brightness-105 active:scale-95"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create</span>
            </button>
          </div>
        )}

        {/* Underline Directory Tabs + Search */}
        <div className="flex items-center justify-between gap-2 border-b border-violet-100 pb-0.5 dark:border-purple-400/15">
          <div className="flex items-center gap-4 overflow-x-auto sm:gap-5">
            {ROOM_DIRECTORY_TABS.map((tab) => {
              const active = directoryTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setDirectoryTab(tab)}
                  className={`relative pb-2.5 text-sm font-bold whitespace-nowrap transition-colors ${
                    active
                      ? 'text-violet-700 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {tab}
                  {active && (
                    <span className="absolute right-0 bottom-0 left-0 h-[3px] rounded-full bg-gradient-to-r from-violet-600 to-purple-500 dark:from-purple-400 dark:to-fuchsia-400" />
                  )}
                </button>
              );
            })}
          </div>
          <div className="mb-1.5 flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowRoomSearch((v) => !v)}
              aria-label="Search Room ID"
              className={`flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                showRoomSearch
                  ? 'border-violet-400 bg-violet-100 text-violet-700 dark:border-purple-400 dark:bg-purple-500/25 dark:text-purple-100'
                  : 'border-violet-200 bg-white text-slate-600 hover:border-violet-300 hover:text-slate-900 dark:border-purple-400/30 dark:bg-[#120D26] dark:text-slate-200 dark:hover:border-purple-300/60 dark:hover:text-white'
              }`}
            >
              <Search className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {showRoomSearch && (
          <div className="relative">
            <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={roomSearchQuery}
              onChange={(e) => setRoomSearchQuery(e.target.value)}
              placeholder="Search Room ID or Room Name..."
              className="w-full rounded-2xl border border-purple-400/25 bg-[#110C24] py-2.5 pr-4 pl-10 text-sm text-white placeholder-slate-500 shadow-xs focus:border-purple-400 focus:outline-none"
            />
          </div>
        )}

        {/* Voice Room Cards (Recent Rooms remain available inside the dedicated Recent tab) */}
        <div className="space-y-2.5">
          {orderedDirectoryRooms.map((room) => {
            const hostAv = room.seats.find((s) => s.occupant?.uid === room.ownerUid)?.occupant;
            const isOwnedByMe = !room.isOfficial && (room.isUserCreated || room.ownerUid === userUid);
            return (
              <button
                key={room.id}
                type="button"
                onClick={() => {
                  onSelectRoom(room.id);
                  setSelectedRecipient(room.hostName);
                }}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-purple-400/30 bg-gradient-to-r from-[#120D27]/95 via-[#1A1136]/90 to-[#22103C]/90 px-3.5 py-3 text-left shadow-[0_6px_22px_rgba(15,10,36,0.45)] transition-colors hover:border-purple-300/55"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  {room.dpUrl ? (
                    <img
                      src={room.dpUrl}
                      alt={room.title}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-13 w-13 shrink-0 rounded-2xl border border-purple-400/25 object-cover object-center"
                    />
                  ) : hostAv?.photoUrl ? (
                    <img
                      src={hostAv.photoUrl}
                      alt={room.title}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-13 w-13 shrink-0 rounded-2xl border border-purple-400/25 object-cover object-center"
                    />
                  ) : (
                    <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl border border-purple-400/25 bg-[#191033]">
                      <RoomLevelBadgeArt level={room.level} size={36} />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {room.isRoomLocked && (
                        <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      )}
                      <h3 className="font-display truncate text-[15px] font-bold text-white">
                        {room.title}
                      </h3>
                      {room.isOfficial && <OfficialBadge size="xs" />}
                      {isOwnedByMe && (
                        <span className="shrink-0 rounded-full bg-purple-600/80 px-2 py-0.5 text-[10px] font-bold text-purple-50">
                          Yours
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-300">
                      {room.status === 'closed' ? (
                        <>
                          <Lock className="h-3 w-3 shrink-0 text-rose-400" />
                          <span className="font-semibold text-rose-300">Closed</span>
                        </>
                      ) : room.listenerCount > 0 ? (
                        <>
                          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
                          <span className="font-semibold text-emerald-400">
                            {room.listenerCount} Online
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="h-2 w-2 shrink-0 rounded-full bg-slate-500" />
                          <span className="font-semibold text-slate-400">
                            Offline
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <RoomLevelBadgeArt level={room.level} size={22} />
                  <span className="inline-flex h-7 items-center justify-center rounded-full bg-gradient-to-r from-violet-600 to-purple-600 px-3.5 text-[11px] font-black text-white shadow-xs dark:bg-[#1EE6F5] dark:from-[#1EE6F5] dark:to-[#1EE6F5] dark:text-slate-950">
                    Join
                  </span>
                </div>
              </button>
            );
          })}

          {orderedDirectoryRooms.length === 0 && (
            <div className="rounded-2xl border border-violet-100 bg-white px-4 py-6 text-center text-xs text-slate-500 shadow-xs dark:border-purple-400/20 dark:bg-[#120D26]/75 dark:text-slate-400">
              {hasSearchQuery
                ? `No voice rooms matched "${roomSearchQuery.trim()}".`
                : directoryTab === 'Official'
                  ? 'No official rooms available right now.'
                  : 'No rooms available in this tab yet.'}
            </div>
          )}
        </div>
      </div>
    );
  }

  // PK Helper State (exact 50% on 0 or tie, smooth dynamic lightning bar shift)
  const pk = activeRoom.pkState;
  const pkActive = !!pk?.active;
  const pkPinkVal = pk?.pinkScore ?? 0;
  const pkBlueVal = pk?.blueScore ?? 0;
  const pkTotalScore = pkPinkVal + pkBlueVal;
  const pinkPercent =
    pkTotalScore === 0 || pkPinkVal === pkBlueVal
      ? 50
      : Math.max(8, Math.min(92, Math.round((pkPinkVal / pkTotalScore) * 1000) / 10));
  const pkMins = pk ? String(Math.floor(pk.secondsLeft / 60)).padStart(2, '0') : '05';
  const pkSecs = pk ? String(pk.secondsLeft % 60).padStart(2, '0') : '00';

  const topSeatSliceEnd = activeRoom.isOfficial ? 3 : 2;
  const topSeats = activeRoom.seats.slice(0, topSeatSliceEnd);
  const hasLevel9ExtraSeats = !activeRoom.isOfficial && activeRoom.level >= 10;
  const activeAnimatedSeatStyle =
    !activeRoom?.animatedSeatId || (activeRoom.level < 20 && !isAppAdmin)
      ? null
      : animatedSeatStyles.find((s) => s.id === activeRoom.animatedSeatId && s.enabled !== false) ?? null;
  const standardBottomEnd = activeRoom.isOfficial ? activeRoom.seats.length : 10;
  const bottomSeats = activeRoom.seats.slice(topSeatSliceEnd, standardBottomEnd);
  const level9ExtraSeats = hasLevel9ExtraSeats
    ? Array.from({ length: 5 }, (_, idx) =>
        activeRoom.seats[10 + idx] ?? {
          seatIndex: 10 + idx,
          occupant: null,
          role: 'empty' as const,
          isMuted: false,
          isLocked: false,
          isSpeaking: false,
          audioLevel: 0,
          giftScore: 0,
        }
      )
    : [];

  // Detect active CP or Relationship Tag connections seated next to each other
  const findAdjacentSeatRelationship = (
    seatA: VoiceSeat | null | undefined,
    seatB: VoiceSeat | null | undefined
  ): {
    tagType: string;
    level: number;
    charmScore: number;
    startedAt: string | null;
    ringNumber: number | null;
    ringName: string | null;
  } | null => {
    const a = seatA?.occupant;
    const b = seatB?.occupant;
    if (!a || !b) return null;
    const aIds = new Set([a.uid, a.publicId].filter(Boolean) as string[]);
    const bIds = new Set([b.uid, b.publicId].filter(Boolean) as string[]);

    const isCpLinked =
      (a.cpPartner?.partnerUid && bIds.has(a.cpPartner.partnerUid)) ||
      (b.cpPartner?.partnerUid && aIds.has(b.cpPartner.partnerUid));

    const aTags = (
      (seatA?.relationshipTags && seatA.relationshipTags.length > 0
        ? seatA.relationshipTags
        : a.relationshipTags) || []
    ).filter((t) => !t.status || t.status === 'active');
    const bTags = (
      (seatB?.relationshipTags && seatB.relationshipTags.length > 0
        ? seatB.relationshipTags
        : b.relationshipTags) || []
    ).filter((t) => !t.status || t.status === 'active');

    const match =
      aTags.find((t) => bIds.has(t.partnerUid)) ||
      bTags.find((t) => aIds.has(t.partnerUid)) ||
      null;

    if (isCpLinked) {
      const cpData = a.cpPartner || b.cpPartner;
      const charmScore = Math.max(
        a.cpPartner?.cpCharm ?? 0,
        b.cpPartner?.cpCharm ?? 0,
        match?.charmScore ?? 0
      );
      return {
        tagType: 'lover',
        level: getCpLevelInfo(charmScore).level,
        charmScore,
        startedAt: a.cpPartner?.since ?? b.cpPartner?.since ?? match?.startedAt ?? null,
        ringNumber: cpData?.ringNumber ?? match?.ringNumber ?? null,
        ringName: cpData?.ringName ?? match?.ringName ?? null,
      };
    }

    if (match) {
      const charmScore = match.charmScore ?? 0;
      const normalizedType =
        match.tagType === 'cp_partner' ? 'lover' : String(match.tagType || 'bro').toLowerCase();
      return {
        tagType: normalizedType,
        level: match.level || getRelationshipTagLevelInfo(charmScore).level,
        charmScore,
        startedAt: match.startedAt ?? null,
        ringNumber: match.ringNumber ?? null,
        ringName: match.ringName ?? null,
      };
    }

    return null;
  };

  const renderSeatRowWithCpHearts = (
    rowSeats: VoiceSeat[],
    isTop: boolean,
    colsClass: string,
    maxWidthClass: string,
    isVideoCompact?: boolean
  ) => {
    const isStandardRoom = !activeRoom?.isOfficial;
    const rowAvatarSize = isVideoCompact
      ? 36
      : isStandardRoom
        ? isTop
          ? 58
          : 48
        : isTop
          ? 48
          : 40;
    const iconSize = isVideoCompact ? 13 : 16;
    const stripWidth = isVideoCompact ? 26 : 36;
    const stripHeight = isVideoCompact ? 16 : 20;
    const connectorTopPx = Math.round(rowAvatarSize / 2);

    const adjacentPairs: Array<{
      index: number;
      seatA: VoiceSeat;
      seatB: VoiceSeat;
      rel: NonNullable<ReturnType<typeof findAdjacentSeatRelationship>>;
    }> = [];
    for (let i = 0; i < rowSeats.length - 1; i++) {
      const seatA = rowSeats[i];
      const seatB = rowSeats[i + 1];
      const rel = findAdjacentSeatRelationship(seatA, seatB);
      if (rel) {
        adjacentPairs.push({ index: i, seatA, seatB, rel });
      }
    }

    return (
      <div
        className={`relative mx-auto grid items-start justify-items-center ${
          isVideoCompact ? 'gap-x-1 gap-y-1.5' : 'gap-x-2.5 gap-y-2'
        } ${maxWidthClass} ${colsClass}`}
      >
        {rowSeats.map((seat) => renderCircularSeat(seat, isTop, undefined, isVideoCompact))}
        {adjacentPairs.length > 0 && rowSeats.length > 1 && (
          <div className="pointer-events-none absolute inset-0 z-25">
            {adjacentPairs.map(({ index, seatA, seatB, rel }) => {
              const occA = seatA.occupant!;
              const occB = seatB.occupant!;
              const leftPct = ((index + 1) / rowSeats.length) * 100;
              const tagDef = getRelationshipTagDef(rel.tagType);
              return (
                <button
                  key={`adj-rel-${seatA.seatIndex}-${seatB.seatIndex}-${rel.tagType}`}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedRelDetails({
                      tagType: rel.tagType,
                      level: rel.level,
                      charmScore: rel.charmScore,
                      startedAt: rel.startedAt,
                      ringNumber: rel.ringNumber,
                      ringName: rel.ringName,
                      userA: {
                        uid: occA.uid,
                        publicId: occA.publicId || occA.uid,
                        name: occA.name,
                        photoUrl: occA.photoUrl ?? null,
                        equippedFrameId: occA.equippedFrameId ?? null,
                      },
                      userB: {
                        uid: occB.uid,
                        publicId: occB.publicId || occB.uid,
                        name: occB.name,
                        photoUrl: occB.photoUrl ?? null,
                        equippedFrameId: occB.equippedFrameId ?? null,
                      },
                    });
                  }}
                  style={{
                    left: `${leftPct}%`,
                    top: `${connectorTopPx}px`,
                    width: `${stripWidth + 8}px`,
                    height: `${stripHeight + 10}px`,
                  }}
                  title={`${tagDef.label} · ${occA.name} & ${occB.name}`}
                  className="pointer-events-auto absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center border-0 bg-transparent shadow-none transition-transform hover:scale-105 active:scale-95"
                >
                  <AdjacentTagConnectorArt
                    tagType={rel.tagType}
                    level={rel.level}
                    hideLevelText
                    size={isVideoCompact ? 24 : 32}
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const bottomSeatRows: VoiceSeat[][] = [];
  for (let i = 0; i < bottomSeats.length; i += 4) {
    bottomSeatRows.push(bottomSeats.slice(i, i + 4));
  }

  const renderBottomDockPanel = () => (
    <div className="relative mt-1.5 shrink-0 space-y-2 border-t border-white/10 pt-2">
      {showEmoteDock && (
        <div className="zayro-scroll max-h-64 overflow-y-auto rounded-2xl border border-cyan-400/35 bg-[#071124]/96 p-2.5 shadow-[0_12px_36px_rgba(2,8,24,0.85)] backdrop-blur-md">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="bg-gradient-to-r from-white via-cyan-200 to-sky-400 bg-clip-text text-[11.5px] font-black tracking-wide text-transparent">
              Live Emotes ({ROOM_EMOTES.length})
            </span>
            <button
              type="button"
              onClick={() => setShowEmoteDock(false)}
              className="rounded-full p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
              aria-label="Close Emotes"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-6 gap-1.5">
            {ROOM_EMOTES.map((em) => (
              <button
                key={em.id}
                type="button"
                onClick={() => {
                  onSendEmote(em.emoteNumber, em.label, em.symbol, em.motion, {
                    emoteId: em.id,
                    imageUrl: em.imageUrl,
                  });
                  setShowEmoteDock(false);
                }}
                title={em.label}
                className="flex items-center justify-center rounded-xl border border-cyan-400/20 bg-[#0C1C38]/90 p-1.5 transition-colors hover:border-cyan-300/70 hover:bg-[#13294F]"
              >
                <EmoteSpriteArt
                  emoteNumber={em.emoteNumber}
                  imageUrl={em.imageUrl}
                  size={38}
                  alt={em.label}
                />
              </button>
            ))}
            {emotesCatalog
              .filter((item) => item.kind === 'emote' && item.active !== false)
              .map((em) => (
                <button
                  key={em.id}
                  type="button"
                  onClick={() => {
                    onSendEmote(em.emoteNumber ?? 1, em.name, '✨', em.motion, {
                      emoteId: em.id,
                      imageUrl: em.imageUrl,
                    });
                    setShowEmoteDock(false);
                  }}
                  title={em.name}
                  className="flex items-center justify-center rounded-xl border border-cyan-400/30 bg-[#0C1C38]/90 p-1.5 transition-colors hover:border-cyan-300/75 hover:bg-[#13294F]"
                >
                  <EmoteSpriteArt
                    emoteNumber={em.emoteNumber ?? 1}
                    imageUrl={em.imageUrl}
                    size={38}
                    alt={em.name}
                  />
                </button>
              ))}
          </div>
        </div>
      )}

      {showRoomMenu && (
        <div className="absolute inset-x-1 bottom-full z-40 mb-2 rounded-3xl border border-purple-400/30 bg-gradient-to-b from-[#19152C]/98 to-[#0D111D]/98 p-3.5 text-xs shadow-[0_14px_38px_rgba(0,0,0,0.72)] backdrop-blur-md">
          <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2">
            <span className="font-display text-xs font-extrabold tracking-wide text-white">
              Room Tools
            </span>
            <div className="flex items-center gap-2.5">
              <div className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-black/40 px-2.5 py-0.5 font-mono-tabular text-[11px] font-bold text-amber-300">
                <ZayroCoinArt size={13} />
                <span>{formatCompactNumber(coins)}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowRoomMenu(false)}
                aria-label="Close Room Tools"
                className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-slate-300 hover:bg-white/20 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {(hasModAuthority || pkActive) && (
              <button
                type="button"
                onClick={() => {
                  if (activeRoom.pkState) {
                    setPkDraftMode(activeRoom.pkState.mode ?? 'gifting');
                    setPkDraftFormat(activeRoom.pkState.format ?? 'multiplayer');
                    setPkDraftDuration(activeRoom.pkState.durationMinutes ?? 5);
                  }
                  setShowPkSettingsModal(true);
                  setShowRoomMenu(false);
                }}
                className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border p-2 text-center transition active:scale-95 ${
                  pkActive
                    ? 'border-rose-400 bg-rose-500/25 text-white'
                    : 'border-white/10 bg-[#141026] text-slate-200 hover:border-rose-400/50'
                }`}
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/20 text-rose-300">
                  <Swords className="h-4.5 w-4.5" />
                </span>
                <span className="w-full truncate text-[10px] font-bold">
                  {pkActive ? 'PK Live' : 'PK'}
                </span>
              </button>
            )}

            {!isClosedRoom && (
              <button
                type="button"
                onClick={() => {
                  setShowBottomVolumeMix((v) => !v);
                  setShowRoomMenu(false);
                }}
                className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border p-2 text-center transition active:scale-95 ${
                  showBottomVolumeMix
                    ? 'border-cyan-400 bg-cyan-500/25 text-white'
                    : 'border-white/10 bg-[#141026] text-slate-200 hover:border-cyan-400/50'
                }`}
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-300">
                  <Volume2 className="h-4.5 w-4.5" />
                </span>
                <span className="w-full truncate text-[10px] font-bold">Mixer</span>
              </button>
            )}

            <button
              type="button"
              disabled={isClosedRoom || (!hasModAuthority && Boolean(activeRoom.roomSettings?.banPhotoChat))}
              onClick={() => {
                setShowRoomMenu(false);
                roomPhotoInputRef.current?.click();
              }}
              className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-[#141026] p-2 text-center text-slate-200 transition active:scale-95 hover:border-sky-400/50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
                <ImageIcon className="h-4.5 w-4.5" />
              </span>
              <span className="w-full truncate text-[10px] font-bold">Send Photo</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMusicViewMode('queue');
                setShowMusicDrawer(true);
                setShowRoomMenu(false);
              }}
              className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border p-2 text-center transition active:scale-95 ${
                roomMusic?.isPlaying || currentMusicTrack
                  ? 'border-fuchsia-400 bg-fuchsia-500/25 text-white'
                  : 'border-white/10 bg-[#141026] text-slate-200 hover:border-fuchsia-400/50'
              }`}
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-fuchsia-500/20 text-fuchsia-300">
                <Music className="h-4.5 w-4.5" />
              </span>
              <span className="w-full truncate text-[10px] font-bold">Music</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowRoomMenu(false);
                setShowGameRoomOverlay(true);
              }}
              className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border p-2 text-center transition active:scale-95 ${
                showGameRoomOverlay
                  ? 'border-emerald-400 bg-emerald-500/25 text-white'
                  : 'border-white/10 bg-[#141026] text-slate-200 hover:border-emerald-400/50'
              }`}
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
                <Gamepad2 className="h-4.5 w-4.5" />
              </span>
              <span className="w-full truncate text-[10px] font-bold">Game Room</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowRoomMenu(false);
                if (activeRoom.roomSettings?.banRedPacket) {
                  notifyAlert('OG Packet is currently banned in this room.');
                  return;
                }
                setShowOgPacketSendModal(true);
              }}
              className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border p-2 text-center transition active:scale-95 ${
                activeRoom.roomSettings?.banRedPacket
                  ? 'border-white/10 bg-[#141026] text-slate-400 opacity-55'
                  : 'border-amber-400/35 bg-[#1b1224] text-amber-200 hover:border-amber-400/70'
              }`}
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-500/20">
                <img
                  src="/assets/packets/og_packet_default.png"
                  alt="OG Packet"
                  className="h-5 w-5 object-contain"
                />
              </span>
              <span className="w-full truncate text-[10px] font-bold">OG Packet</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowRoomMenu(false);
                setShowOgPacketCodeModal(true);
              }}
              className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-[#141026] p-2 text-center text-slate-200 transition active:scale-95 hover:border-amber-400/50"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
                <KeyRound className="h-4.5 w-4.5" />
              </span>
              <span className="w-full truncate text-[10px] font-bold">Code Redeem</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!hasModAuthority) {
                  notifyAlert('Only Room Owner or Admin can switch to Normal Video.');
                  return;
                }
                const nextMode = isVideoRoom ? 'Normal' : 'Video';
                setShowGiftDock(false);
                setShowRoomMenu(false);
                onUpdateRoomSettings(activeRoom.id, { roomSettings: { roomMode: nextMode } });
              }}
              className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border p-2 text-center transition active:scale-95 ${
                isVideoRoom
                  ? 'border-cyan-400 bg-cyan-500/25 text-white'
                  : 'border-white/10 bg-[#141026] text-slate-200 hover:border-cyan-400/50'
              }`}
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/25 text-indigo-300">
                <Video className="h-4.5 w-4.5" />
              </span>
              <span className="w-full truncate text-[10px] font-bold">
                {isVideoRoom ? 'Exit Video' : 'Video'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!hasDealAuthority) {
                  notifyAlert('Only Room Host, Room Admin, or App Admin can toggle Mic Request Mode.');
                  return;
                }
                const nextEnabled = !micRequestMode;
                onToggleMicRequestMode?.(activeRoom.id, nextEnabled);
                setShowRoomMenu(false);
              }}
              className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border p-2 text-center transition active:scale-95 ${
                micRequestMode
                  ? 'border-amber-400 bg-amber-500/25 text-white'
                  : 'border-white/10 bg-[#141026] text-slate-200 hover:border-amber-400/50'
              }`}
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-500/25 text-purple-300">
                <Mic className="h-4.5 w-4.5" />
              </span>
              <span className="w-full truncate text-[10px] font-bold">
                {micRequestMode ? 'Mic Req ON' : 'Mic Queue'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!hasDealAuthority) {
                  notifyAlert('Only Room Owner or Admin can toggle Relationship mode.');
                  return;
                }
                const nextMode = isRelationshipRoom ? 'Normal' : 'Relationship';
                setShowGiftDock(false);
                setShowRoomMenu(false);
                onUpdateRoomSettings(activeRoom.id, { roomSettings: { roomMode: nextMode } });
              }}
              className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border p-2 text-center transition active:scale-95 ${
                isRelationshipRoom
                  ? 'border-fuchsia-400 bg-fuchsia-500/25 text-white'
                  : 'border-white/10 bg-[#141026] text-slate-200 hover:border-fuchsia-400/50'
              }`}
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-fuchsia-500/25 text-fuchsia-300">
                <Heart className="h-4.5 w-4.5" />
              </span>
              <span className="w-full truncate text-[10px] font-bold">
                {isRelationshipRoom ? 'Exit Bond' : 'Relationship'}
              </span>
            </button>

            {currentRoomMode !== 'Normal' && (
              <button
                type="button"
                onClick={() => {
                  if (!hasDealAuthority) {
                    notifyAlert('Only Room Owner or Admin can switch room mode.');
                    return;
                  }
                  setShowGiftDock(false);
                  setShowRoomMenu(false);
                  onUpdateRoomSettings(activeRoom.id, { roomSettings: { roomMode: 'Normal' } });
                }}
                className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-[#141026] p-2 text-center text-slate-200 transition active:scale-95 hover:border-cyan-400/50"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/20 text-teal-300">
                  <Armchair className="h-4.5 w-4.5" />
                </span>
                <span className="w-full truncate text-[10px] font-bold">Normal</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Reference Image 3 Gift Panel Bottom Sheet (Voice Room Seats Remain Visible Above) */}
      {showGiftDock && (
        <div className="fixed inset-x-0 bottom-0 z-[72] mx-auto flex max-h-[58dvh] w-full max-w-lg animate-[slideUp_200ms_cubic-bezier(0.16,1,0.3,1)] flex-col overflow-hidden rounded-t-[28px] border-t border-fuchsia-400/35 bg-gradient-to-b from-[#230E3C]/98 via-[#18092B]/98 to-[#110620]/99 px-3 pt-2 pb-[calc(env(safe-area-inset-bottom)+10px)] text-white shadow-[0_-18px_50px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:px-3.5">
          {/* Drag Handle Bar */}
          <div className="mx-auto mb-2 h-1 w-10 shrink-0 rounded-full bg-fuchsia-300/60" />

          {/* Top Row: Receiver Avatar with Golden Crown + Quick Shop/Close Buttons */}
          <div className="shrink-0">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowGiftRecipientPicker((v) => !v)}
                title={`Send Gift To: ${customGiftUid.trim() ? `ID ${customGiftUid.trim()}` : activeRecipientCandidate?.name || selectedRecipient}`}
                className="group flex items-center gap-2 text-left"
              >
                <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-fuchsia-300/65 bg-[#2A1344] shadow-[0_0_16px_rgba(217,70,239,0.35)] transition group-hover:brightness-110">
                  <Crown className="pointer-events-none absolute -top-2.5 left-1/2 h-4 w-4 -translate-x-1/2 fill-amber-300 text-amber-200 drop-shadow-[0_1px_4px_rgba(245,158,11,0.85)]" />
                  {activeRecipientCandidate ? (
                    <AvatarArt avatar={activeRecipientCandidate.avatar} size={38} />
                  ) : (
                    <Users className="h-4.5 w-4.5 text-amber-300" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[11px] font-bold text-fuchsia-100">
                    {customGiftUid.trim()
                      ? `ID ${customGiftUid.trim()}`
                      : activeRecipientCandidate?.name || selectedRecipient}
                  </div>
                  <div className="text-[9.5px] font-semibold text-fuchsia-300/75">
                    Tap to change receiver
                  </div>
                </div>
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowGiftRecipientPicker((v) => !v)}
                  aria-label="Select Seated Receiver"
                  title="Select Seated Receiver"
                  className={`flex h-9 w-9 items-center justify-center rounded-full border transition ${
                    showGiftRecipientPicker
                      ? 'border-fuchsia-400 bg-fuchsia-500/25 text-white'
                      : 'border-white/15 bg-white/[0.08] text-fuchsia-100 hover:bg-white/15'
                  }`}
                >
                  <Armchair className="h-4 w-4" />
                </button>
                {onOpenRingShop && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowGiftDock(false);
                      onOpenRingShop();
                    }}
                    aria-label="Open Gift & Ring Store"
                    title="Open Store"
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.08] text-fuchsia-100 transition hover:bg-white/15"
                  >
                    <Store className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowGiftDock(false);
                    setShowGiftRecipientPicker(false);
                    setShowGiftQtyMenu(false);
                    setShowGiftHelpTip(false);
                  }}
                  aria-label="Close Gift Drawer"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.08] text-slate-200 transition hover:bg-white/15 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Expandable Recipient Strip + User ID Input */}
            {showGiftRecipientPicker && (
              <div className="mt-2 space-y-2 rounded-2xl border border-fuchsia-400/30 bg-[#140826]/95 p-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-bold text-fuchsia-200">
                    Receiver: {customGiftUid.trim() ? `ID ${customGiftUid.trim()}` : activeRecipientCandidate?.name || selectedRecipient}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowGiftUidInput((v) => !v)}
                    className="rounded-full border border-fuchsia-400/35 bg-[#2A1344] px-2.5 py-0.5 text-[10px] font-bold text-fuchsia-100 hover:bg-[#3A1B5C]"
                  >
                    {showGiftUidInput ? 'Hide ID' : 'By User ID'}
                  </button>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {roomRecipientCandidates.slice(0, 10).map((cand) => {
                    const isPicked =
                      !customGiftUid.trim() && activeRecipientCandidate?.uid === cand.uid;
                    return (
                      <button
                        key={cand.uid}
                        type="button"
                        onClick={() => {
                          setCustomGiftUid('');
                          setSelectedRecipientUid(cand.uid);
                          setSelectedRecipient(cand.name);
                          setShowGiftRecipientPicker(false);
                        }}
                        className={`relative flex shrink-0 items-center gap-1.5 rounded-full border py-0.5 pr-2.5 pl-0.5 text-[11px] font-bold transition ${
                          isPicked
                            ? 'border-fuchsia-400 bg-fuchsia-600/35 text-white'
                            : 'border-white/15 bg-white/[0.06] text-slate-200 hover:border-fuchsia-400/50'
                        }`}
                      >
                        <AvatarArt avatar={cand.avatar} size={24} />
                        <span className="max-w-[70px] truncate">{cand.name}</span>
                      </button>
                    );
                  })}
                </div>
                {showGiftUidInput && (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={customGiftUid}
                      onChange={(e) => setCustomGiftUid(e.target.value)}
                      placeholder="Enter User ID (e.g. 100001)"
                      className="ogv-dark-input w-full rounded-xl border border-fuchsia-400/35 bg-[#0C0518] px-3 py-1.5 font-mono-tabular text-[11px] text-white placeholder-slate-400 focus:border-fuchsia-400 focus:outline-none"
                    />
                    {customGiftUid && (
                      <button
                        type="button"
                        onClick={() => setCustomGiftUid('')}
                        className="shrink-0 rounded-lg bg-white/10 px-2.5 py-1.5 text-[10px] font-bold text-slate-200"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 4 Clean Category Tabs: Package | Gift | Special | VIP */}
            <div className="mt-2.5 grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'package', label: 'Package' },
                  { id: 'gift', label: 'Gift' },
                  { id: 'special', label: 'Special' },
                  { id: 'vip', label: 'VIP' },
                ] as const
              ).map((cat) => {
                const isActive = giftCategoryFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setGiftCategoryFilter(cat.id)}
                    className={`flex h-8 items-center justify-center gap-1 rounded-full border text-[12px] font-bold transition-all ${
                      isActive
                        ? 'border-fuchsia-300/80 bg-gradient-to-r from-[#8B5CF6] via-[#A855F7] to-[#D946EF] text-white shadow-[0_0_16px_rgba(192,38,211,0.55)]'
                        : 'border-white/12 bg-white/[0.06] text-purple-100/80 hover:bg-white/12 hover:text-white'
                    }`}
                  >
                    {cat.id === 'vip' && <Crown className="h-3 w-3 text-amber-300" />}
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Receiver's Charm +X Row with (?) Info Button */}
            <div className="my-2 flex items-center justify-between gap-2 px-0.5">
              <div className="min-w-0 truncate text-[12px] font-semibold text-purple-100/90">
                {selectedGift ? (
                  <>
                    Receiver&apos;s Charm{' '}
                    <span className="font-mono-tabular font-black text-white">
                      +{(selectedGift.charmValue * giftQty).toLocaleString()}
                    </span>
                    {(selectedGift.randomCoinsMax ?? 0) > 0 && (
                      <span className="ml-2 text-[11px] font-bold text-amber-300">
                        · Lucky up to {((selectedGift.randomCoinsMax ?? 0) * giftQty).toLocaleString()}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-purple-200/75">
                    {giftCategoryFilter === 'vip'
                      ? isVipActiveNow
                        ? `Exclusive VIP ${vipLevel} Gifts`
                        : 'Activate VIP membership to unlock VIP Gifts'
                      : 'Select a gift to send'}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowGiftHelpTip((v) => !v)}
                aria-label="Gift & Charm Info"
                title="Gift & Charm Info"
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs transition ${
                  showGiftHelpTip
                    ? 'border-fuchsia-300 bg-fuchsia-500/30 text-white'
                    : 'border-white/30 bg-white/[0.06] text-purple-100 hover:border-white/60'
                }`}
              >
                <HelpCircle className="h-3.5 w-3.5" />
              </button>
            </div>

            {showGiftHelpTip && (
              <div className="mb-2 rounded-xl border border-fuchsia-400/30 bg-[#130824] px-3 py-2 text-[10.5px] leading-relaxed text-purple-100/85">
                <p>
                  Sending gifts grants Charm to the receiver, boosts room contribution, and advances Relationship Chests when exchanged between active relationship partners.
                </p>
                <p className="mt-1 text-amber-200/90">
                  Random Coin Return: Eligible gifts may return proportional OG Coins immediately after server confirmation (typically low/moderate returns; higher return opportunities occur periodically). Exact rules, limits, and caps are server-configured and subject to regional availability.
                </p>
              </div>
            )}

            {showGiftNoteInput && (
              <div className="mb-2 flex items-center gap-2 rounded-xl border border-fuchsia-400/35 bg-[#120722] px-2.5 py-1.5">
                <input
                  type="text"
                  maxLength={260}
                  value={bigGiftMessage}
                  onChange={(e) => {
                    const raw = e.target.value;
                    const words = raw.trim().split(/\s+/).filter(Boolean);
                    setBigGiftMessage(words.length > 30 ? words.slice(0, 30).join(' ') : raw);
                  }}
                  placeholder="Optional gift message (max 30 words)..."
                  className="ogv-dark-input min-w-0 flex-1 bg-transparent text-[11px] text-white placeholder-slate-400 focus:outline-none"
                />
                <span className="shrink-0 font-mono-tabular text-[10px] text-fuchsia-200/75">
                  {bigGiftMessage.trim() ? bigGiftMessage.trim().split(/\s+/).filter(Boolean).length : 0}/30w
                </span>
              </div>
            )}
          </div>

          {/* 4-Column Gift Grid (Reference Image 3) */}
          <div className="zayro-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5">
            {filteredDockGifts.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-fuchsia-400/30 bg-white/[0.04] px-4 py-7 text-center">
                {giftCategoryFilter === 'vip' ? (
                  <>
                    <Crown className="mb-2 h-7 w-7 text-amber-400" />
                    <p className="text-xs font-extrabold text-white">
                      {isVipActiveNow
                        ? `No VIP Gifts assigned up to VIP ${vipLevel} yet`
                        : 'Unlock Exclusive VIP Gifts'}
                    </p>
                    <p className="mt-1 max-w-xs text-[11px] text-slate-300">
                      {isVipActiveNow
                        ? 'Upgrade your VIP tier or check back as new VIP gifts are published.'
                        : 'Activate VIP membership to access exclusive VIP gifts.'}
                    </p>
                    {!isVipActiveNow && onOpenVipModal && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowGiftDock(false);
                          onOpenVipModal();
                        }}
                        className="mt-3 rounded-full bg-gradient-to-r from-[#A855F7] to-[#EC4899] px-4 py-1.5 text-[11px] font-black text-white shadow"
                      >
                        Activate VIP
                      </button>
                    )}
                  </>
                ) : giftCategoryFilter === 'package' ? (
                  <>
                    <Gift className="mb-2 h-7 w-7 text-fuchsia-300" />
                    <p className="text-xs font-extrabold text-white">No gifts in your package</p>
                  </>
                ) : (
                  <p className="text-xs text-slate-300">No gifts available in this tab yet.</p>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-2 pb-1">
                {filteredDockGifts.map((gift) => {
                  const isSelected = selectedGift?.id === gift.id;
                  const isPackageMode = giftCategoryFilter === 'package';
                  const ownedPkg = isPackageMode
                    ? (() => {
                        const qty = Number(tokenQtyById[gift.id] ?? 0);
                        if (qty <= 0) return null;
                        return { itemId: gift.id, qty, expiresAt: ownedItemExpiries[gift.id] };
                      })()
                    : null;
                  const isRingGift = gift.category === 'ring';
                  const isVipGift = gift.category === 'vip';
                  const isSuperGift = gift.category === 'super';
                  const isLuckyGift = (gift.randomCoinsMax ?? 0) > 0 && !isVipGift && !isSuperGift;
                  const topBadge = ownedPkg
                    ? { text: `×${ownedPkg.qty}`, cls: 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white' }
                    : isVipGift
                      ? { text: `VIP ${gift.vipLevel ?? 1}`, cls: 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950' }
                      : isLuckyGift
                        ? { text: 'Lottery', cls: 'bg-gradient-to-r from-[#7C3AED] to-[#A855F7] text-white' }
                        : isSuperGift || ['Epic', 'Legendary', 'Mythic', 'Signature'].includes(gift.rarity)
                          ? { text: 'Event', cls: 'bg-gradient-to-r from-[#F97316] to-[#EF4444] text-white' }
                          : isRingGift
                            ? { text: 'Bond', cls: 'bg-gradient-to-r from-[#EC4899] to-[#DB2777] text-white' }
                            : null;

                  return (
                    <button
                      key={gift.id}
                      type="button"
                      onClick={() => setSelectedGiftId(gift.id)}
                      className={`relative flex flex-col items-center justify-between overflow-hidden rounded-2xl border px-1.5 pt-2.5 pb-1.5 text-center transition-all ${
                        isSelected
                          ? 'border-fuchsia-400 bg-gradient-to-b from-[#3E1B66] via-[#2A114A] to-[#1D0B35] shadow-[0_0_16px_rgba(217,70,239,0.38)]'
                          : 'border-white/[0.08] bg-white/[0.04] hover:border-fuchsia-400/45 hover:bg-white/[0.08]'
                      }`}
                    >
                      {topBadge && (
                        <span
                          className={`absolute top-1 right-1 rounded-full px-1.5 py-[1.5px] text-[8px] font-black tracking-tight shadow-sm ${topBadge.cls}`}
                        >
                          {topBadge.text}
                        </span>
                      )}
                      <div className="flex h-12 w-12 items-center justify-center">
                        <GiftArtwork giftId={gift.id} gift={gift} size={46} />
                      </div>
                      <span className="mt-1 line-clamp-1 w-full text-[10.5px] font-bold text-[#F5ECFF]">
                        {gift.name}
                      </span>
                      <span className="mt-0.5 inline-flex items-center gap-0.5 font-mono-tabular text-[10.5px] font-extrabold text-amber-200">
                        <ZayroCoinArt size={12} />
                        {gift.cost.toLocaleString()}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bottom Bar: Coin Balance + '+' Top-Up | Note Heart | Qty Dropdown | Purple-Magenta Send */}
          <div className="relative mt-2 flex shrink-0 items-center justify-between gap-2 border-t border-white/10 pt-2">
            {/* Coin Balance + Top-Up '+' */}
            <button
              type="button"
              onClick={() => {
                if (onOpenTopUp) {
                  setShowGiftDock(false);
                  onOpenTopUp();
                } else {
                  notifyAlert('Open Top-Up from the Home or Me tab to add coins.');
                }
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.07] pr-2 pl-2.5 font-mono-tabular text-xs font-black text-white transition hover:border-amber-300/60"
              title="Top Up Coins"
            >
              <ZayroCoinArt size={17} />
              <span>{coins.toLocaleString()}</span>
              <span className="ml-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-white/15 text-white">
                <Plus className="h-3 w-3 stroke-[3]" />
              </span>
            </button>

            <div className="flex items-center gap-1.5">
              {/* Gift Note / Love Combo Icon Button */}
              <button
                type="button"
                onClick={() => setShowGiftNoteInput((v) => !v)}
                aria-label="Toggle Gift Note"
                title="Add optional gift note"
                className={`flex h-9 w-9 items-center justify-center rounded-full border transition ${
                  showGiftNoteInput || bigGiftMessage.trim()
                    ? 'border-fuchsia-400 bg-fuchsia-500/30 text-fuchsia-200'
                    : 'border-white/15 bg-white/[0.07] text-slate-300 hover:text-white'
                }`}
              >
                <Heart className="h-4 w-4 fill-current" />
              </button>

              {/* Compact Quantity Selector (1 v) */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowGiftQtyMenu((v) => !v)}
                  className="inline-flex h-9 min-w-[54px] items-center justify-center gap-1 rounded-full border border-white/20 bg-white/[0.08] px-3 font-mono-tabular text-xs font-extrabold text-white transition hover:border-fuchsia-400/60"
                >
                  <span>{giftQty}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-purple-200" />
                </button>

                {showGiftQtyMenu && (
                  <div className="absolute right-0 bottom-full mb-1.5 flex flex-col overflow-hidden rounded-2xl border border-fuchsia-400/40 bg-[#1E0C34] p-1 shadow-2xl">
                    {[1, 5, 10, 33, 99].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => {
                          setGiftQty(q);
                          setShowGiftQtyMenu(false);
                        }}
                        className={`rounded-xl px-4 py-1.5 text-center font-mono-tabular text-xs font-extrabold ${
                          giftQty === q
                            ? 'bg-fuchsia-500/30 text-fuchsia-100'
                            : 'text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        x{q}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Vibrant Purple-Magenta Send Button + Real-Time Combo Badge */}
              {(() => {
                const isPackageSend = giftCategoryFilter === 'package';
                const selectedOwnedPkg =
                  isPackageSend && selectedGift ? resolveOwnedPackageEntry(selectedGift) : null;
                const sendDisabled = !selectedGift
                  ? true
                  : isPackageSend
                    ? !selectedOwnedPkg || giftQty > selectedOwnedPkg.qty
                    : coins < selectedGift.cost * giftQty;
                const currentTargetUid =
                  customGiftUid.trim().toUpperCase() || activeRecipientCandidate?.uid || '';
                const comboMatchesCurrent =
                  selectedGift &&
                  giftComboCount > 0 &&
                  giftComboKey === `${selectedGift.id}:${currentTargetUid}`;
                const displayCombo = (() => {
                  const tiers = [1, 2, 3, 4, 5, 10, 20, 50, 99];
                  if (giftComboCount >= 99) return giftComboCount;
                  const exact = tiers.find((t) => t === giftComboCount);
                  return exact ?? giftComboCount;
                })();
                return (
                  <div className="flex items-center gap-1.5">
                    {comboMatchesCurrent && (
                      <span
                        className={`inline-flex h-8 items-center rounded-full border border-amber-300/75 bg-gradient-to-r from-amber-500/25 via-fuchsia-500/30 to-amber-500/25 px-2.5 font-mono-tabular text-xs font-black text-amber-200 shadow-sm transition-transform duration-200 ${
                          giftComboPulse ? 'scale-115' : 'scale-100'
                        }`}
                      >
                        ×{displayCombo}
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={sendDisabled}
                      onClick={() => {
                        if (!selectedGift) return;
                        const typedUid = customGiftUid.trim().toUpperCase();
                        const matchedCustom = typedUid
                          ? roomRecipientCandidates.find((c) => c.uid.toUpperCase() === typedUid)
                          : undefined;
                        const finalUid = typedUid || activeRecipientCandidate?.uid;
                        const finalName = typedUid
                          ? (matchedCustom?.name ?? `User ${typedUid}`)
                          : (activeRecipientCandidate?.name || selectedRecipient);
                        const nextKey = `${selectedGift.id}:${finalUid || ''}`;
                        if (giftComboKey && giftComboKey !== nextKey) {
                          setGiftComboCount(0);
                          setGiftComboKey('');
                        }
                        const cleanNote = bigGiftMessage
                          ? bigGiftMessage.replace(/\s+/g, ' ').trim().split(' ').slice(0, 30).join(' ').slice(0, 260) || undefined
                          : undefined;
                        onSendGift(
                          selectedGift,
                          finalName,
                          giftQty,
                          finalUid,
                          cleanNote,
                          selectedOwnedPkg
                            ? { usePackageItem: true, packageItemId: selectedOwnedPkg.itemId }
                            : undefined
                        );
                        setBigGiftMessage('');
                        setShowGiftQtyMenu(false);
                      }}
                      className="inline-flex h-9 items-center justify-center rounded-full bg-gradient-to-r from-[#A855F7] via-[#C026D3] to-[#D946EF] px-6 text-xs font-black text-white shadow-[0_6px_18px_rgba(192,38,211,0.5)] transition hover:brightness-110 active:scale-95 disabled:opacity-40"
                    >
                      {selectedOwnedPkg ? 'Send Owned' : 'Send'}
                    </button>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Separate Music & Voice Speaker Volume Popover */}
      {showBottomVolumeMix && !isClosedRoom && (
        <div className="rounded-2xl border border-violet-200 bg-white/98 px-3 py-2.5 text-xs text-slate-900 shadow-xl backdrop-blur-md dark:border-cyan-400/30 dark:bg-[#0A101D]/95 dark:text-white">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-900 dark:text-white">Room Audio Mix</span>
            <button
              type="button"
              onClick={() => setShowBottomVolumeMix(false)}
              aria-label="Close Audio Mix"
              className="rounded-md p-0.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-fuchsia-200 bg-fuchsia-50/70 px-2.5 py-1.5 dark:border-fuchsia-400/25 dark:bg-black/40">
              <div className="mb-1 flex items-center justify-between text-[10.5px] font-semibold text-fuchsia-700 dark:text-fuchsia-200">
                <span className="inline-flex items-center gap-1">
                  <Music className="h-3 w-3" />
                  Music Volume
                </span>
                <span className="font-mono-tabular">{Math.round(roomMusicVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(roomMusicVolume * 100)}
                onChange={(e) => setRoomMusicVolume(Number(e.target.value) / 100)}
                aria-label="Room Music Volume"
                className="w-full accent-fuchsia-500 dark:accent-fuchsia-400"
              />
            </div>
            <div className="rounded-xl border border-cyan-200 bg-cyan-50/70 px-2.5 py-1.5 dark:border-cyan-400/25 dark:bg-black/40">
              <div className="mb-1 flex items-center justify-between text-[10.5px] font-semibold text-cyan-700 dark:text-cyan-200">
                <span className="inline-flex items-center gap-1">
                  <Mic className="h-3 w-3" />
                  Voice / Mic Volume
                </span>
                <span className="font-mono-tabular">{Math.round(voiceSpeakerVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(voiceSpeakerVolume * 100)}
                onChange={(e) => onChangeVoiceSpeakerVolume?.(Number(e.target.value) / 100)}
                aria-label="Voice Speaker Volume"
                className="w-full accent-cyan-600 dark:accent-cyan-400"
              />
            </div>
          </div>
        </div>
      )}

      {/* Optional Mic Queue Pill (shown subtly above toolbar ONLY when Mic Request Mode is enabled) */}
      {micRequestMode && (
        <div className="flex items-center justify-end px-1">
          {hasDealAuthority ? (
            <button
              type="button"
              onClick={() => setShowMicRequestsDrawer(true)}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                pendingMicRequests.length > 0
                  ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                  : 'border-amber-400/35 bg-amber-500/10 text-amber-200'
              }`}
            >
              <Mic className="h-3 w-3" />
              <span>Mic Queue ({pendingMicRequests.length})</span>
            </button>
          ) : (
            userSeatIndex === null && (
              <button
                type="button"
                onClick={() => {
                  if (myPendingMicRequest) {
                    onCancelMicRequest?.(activeRoom.id);
                  } else {
                    onSendMicRequest?.(activeRoom.id);
                  }
                }}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                  myPendingMicRequest
                    ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                    : 'border-cyan-400/45 bg-cyan-500/20 text-cyan-100'
                }`}
              >
                <Mic className="h-3 w-3" />
                <span>{myPendingMicRequest ? 'Cancel Request' : 'Request Mic'}</span>
              </button>
            )
          )}
        </div>
      )}

      {/* Exact 7-Item Voice Room Bottom Toolbar: Speaker | Mic | Send messages... | Emotes | Gifting | Room Chest | + */}
      <div className="flex items-center gap-0.5 rounded-full border border-amber-300/45 bg-[#120624]/94 px-1 py-1 shadow-[0_6px_24px_rgba(0,0,0,0.68)] backdrop-blur-md sm:gap-1 sm:px-1.5">
        <input
          ref={roomPhotoInputRef}
          type="file"
          accept="image/*"
          onChange={handleRoomChatPhotoSelect}
          className="hidden"
        />

        {/* 1. Speaker */}
        <button
          type="button"
          onClick={onToggleSpeaker}
          aria-label={speakerEnabled ? 'Mute Speaker' : 'Unmute Speaker'}
          title={speakerEnabled ? 'Speaker On' : 'Speaker Off'}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition active:scale-95 ${
            speakerEnabled
              ? 'border-white/20 bg-white/[0.08] text-white hover:border-amber-300/60'
              : 'border-rose-400/45 bg-rose-500/20 text-rose-200'
          }`}
        >
          {speakerEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
        </button>

        {/* 2. Microphone */}
        <button
          type="button"
          onClick={onToggleMicMute}
          aria-label={isMicMuted ? 'Unmute Microphone' : 'Mute Microphone'}
          title={
            userSeatIndex === null
              ? isMicMuted
                ? 'Mic preference: Muted when joining seat'
                : 'Mic preference: On when joining seat'
              : isMicMuted
                ? 'Unmute microphone'
                : 'Mute microphone'
          }
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition active:scale-95 ${
            isMicMuted
              ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
              : userSeatIndex !== null && isLiveMicActive
                ? 'border-emerald-300 bg-emerald-500 text-slate-950 shadow-[0_0_12px_rgba(16,185,129,0.55)]'
                : 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200'
          }`}
        >
          {isMicMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>

        {/* 3. Send Messages Input */}
        <form
          onSubmit={(e) => {
            if (!hasModAuthority && activeRoom.roomSettings?.banTextChat) {
              e.preventDefault();
              notifyAlert('Text chatting is disabled by the room host.');
              return;
            }
            handleChatSubmit(e);
          }}
          className="relative flex min-w-0 flex-1 items-center"
        >
          <input
            type="text"
            value={chatInput}
            disabled={isClosedRoom || (!hasModAuthority && Boolean(activeRoom.roomSettings?.banTextChat))}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder={
              isClosedRoom
                ? 'Room closed'
                : !hasModAuthority && activeRoom.roomSettings?.banTextChat
                  ? 'Chat disabled'
                  : 'Send messages...'
            }
            className="h-8 w-full min-w-0 rounded-full border border-fuchsia-300/25 bg-[#23103C]/90 pr-7 pl-3 text-[11.5px] text-white placeholder-purple-200/55 focus:border-fuchsia-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          />
          {chatInput.trim() && !isClosedRoom && (
            <button
              type="submit"
              aria-label="Send message"
              className="absolute right-1 flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-r from-fuchsia-500 to-purple-500 text-white shadow"
            >
              <Send className="h-3 w-3" />
            </button>
          )}
        </form>

        {/* 4. Emotes */}
        <button
          type="button"
          onClick={() => {
            setShowGiftDock(false);
            setShowRoomChestPanel(false);
            setShowEmoteDock((v) => !v);
          }}
          aria-label="Room Emotes"
          title="Emotes"
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition active:scale-95 ${
            showEmoteDock
              ? 'border-amber-300 bg-amber-400/25 text-amber-200'
              : 'border-white/20 bg-white/[0.08] text-white hover:border-amber-300/60'
          }`}
        >
          <Smile className="h-4 w-4" />
        </button>

        {/* 5. Gifting (Genuine HD Reference Gift Sprite) */}
        <button
          type="button"
          onClick={() => {
            setShowEmoteDock(false);
            setShowRoomChestPanel(false);
            setShowGiftDock((v) => !v);
          }}
          aria-label="Open Gift Panel"
          title="Send Gift"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-amber-300/40 bg-[#2A0E46] transition hover:brightness-110 active:scale-95"
        >
          <img
            src="/assets/auction/toolbar_gift.png"
            alt="Gift"
            draggable={false}
            className="h-6 w-6 object-contain drop-shadow-[0_1px_4px_rgba(236,72,153,0.65)]"
          />
        </button>

        {/* 6. Room Chest (Genuine HD Reference Chest Sprite) */}
        <button
          type="button"
          onClick={() => {
            setShowGiftDock(false);
            setShowEmoteDock(false);
            setShowRoomMenu(false);
            setShowRoomChestPanel((v) => !v);
          }}
          aria-label="Room Chest"
          title="Room Chest"
          className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition active:scale-95 ${
            showRoomChestPanel || hasReadyRoomChest
              ? 'border-amber-300 bg-amber-500/20 shadow-[0_0_12px_rgba(245,158,11,0.5)]'
              : 'border-amber-300/40 bg-[#2A1142] hover:border-amber-300/75'
          }`}
        >
          <img
            src="/assets/auction/toolbar_chest.png"
            alt="Room Chest"
            draggable={false}
            className={`h-6 w-6 object-contain ${hasReadyRoomChest ? 'animate-bounce' : ''}`}
          />
          {hasReadyRoomChest && (
            <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-300 opacity-80" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-400 ring-1 ring-[#120624]" />
            </span>
          )}
        </button>

        {/* 7. Plus (+) */}
        <button
          type="button"
          onClick={() => {
            setShowGiftDock(false);
            setShowRoomChestPanel(false);
            setShowRoomMenu((v) => !v);
          }}
          aria-label="Room Tools"
          title="More Room Tools"
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition active:scale-95 ${
            showRoomMenu
              ? 'border-fuchsia-400 bg-fuchsia-500/25 text-white'
              : 'border-white/25 bg-white/[0.08] text-white hover:border-fuchsia-400/60'
          }`}
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  // ACTIVE VOICE ROOM STAGE (True Full-Screen Edge-to-Edge Layout)
  const customWp = activeRoom.roomSettings?.customWallpaper;
  const normalizedRoomBgId = normalizeRoomBgThemeId(activeRoom.bgThemeId);
  const resolvedStageBg = customWp?.url || activeRoom.bgUrl || resolveRoomBackgroundImage(normalizedRoomBgId);
  const showBrandedBgWatermark = !customWp?.url && !activeRoom.bgUrl && isRoomBackgroundBranded(normalizedRoomBgId);
  const useRoyalPalaceStage = isRelationshipRoom;
  return (
    <div
      style={!useRoyalPalaceStage && !resolvedStageBg ? { background: activeBg.gradient } : undefined}
      className="fixed inset-0 z-50 h-dvh w-full overflow-hidden"
    >
      {useRoyalPalaceStage ? (
        <RoyalPalaceBackdrop />
      ) : (
        resolvedStageBg && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
          >
            <img
              src={resolvedStageBg}
              alt=""
              className="h-full w-full object-cover"
              style={{
                objectPosition: customWp ? `${customWp.posX}% ${customWp.posY}%` : 'center center',
                transform: customWp && customWp.scale !== 1 ? `scale(${customWp.scale})` : undefined,
                transformOrigin: customWp ? `${customWp.posX}% ${customWp.posY}%` : 'center center',
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(7,11,20,0.42) 0%, rgba(7,11,20,0.8) 100%)',
              }}
            />
            {showBrandedBgWatermark && (
              <div className="pointer-events-none absolute right-3 bottom-16 select-none text-[10px] font-black tracking-[0.34em] text-amber-200/20 uppercase">
                OG VELOCITY
              </div>
            )}
          </div>
        )
      )}
      <audio
        ref={roomMusicAudioRef}
        preload="auto"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setMusicDurationSec(d);
        }}
        onDurationChange={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setMusicDurationSec(d);
        }}
        onTimeUpdate={(e) => {
          setMusicCurrentSec(e.currentTarget.currentTime);
        }}
        onEnded={() => {
          const audioEl = roomMusicAudioRef.current;
          if (roomMusicRepeatMode === 'one' && audioEl) {
            audioEl.currentTime = 0;
            void audioEl.play().catch(() => {});
            if (canControlMusic && currentMusicTrack) {
              onSyncRoomMusic?.({ action: 'seek', currentTimeSec: 0 });
            }
            return;
          }
          if (canControlMusic && roomMusicQueue.length > 0) {
            onSyncRoomMusic?.({ action: 'next' });
          }
        }}
        className="hidden"
      />
      <div className="relative z-10 mx-auto flex h-full w-[390.748px] max-w-full flex-col justify-between px-2.5 pt-[max(0.65rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4 sm:pt-4 sm:pb-4">
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Top Bar: Back + Room DP -> Room Name -> Room Level + Join (left) | Top-3 Avatars + Invite + Settings + Exit (right) */}
          <div className="flex items-center justify-between gap-1">
            <div className="flex min-w-0 items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  if (onMinimizeRoom) {
                    onMinimizeRoom();
                  } else {
                    onExitRoom();
                  }
                }}
                aria-label="Minimize Voice Room"
                title="Back (keep room active)"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white transition hover:bg-black/65 active:scale-95"
              >
                <ChevronLeft className="h-3.5 w-3.5 stroke-[2.5]" />
              </button>

              <div className="flex min-w-0 items-center gap-1.5 rounded-full border border-white/15 bg-black/45 py-0.5 pr-1.5 pl-1 backdrop-blur-sm">
                {/* 1. Room DP */}
                <div className="relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/25 bg-gradient-to-br from-violet-600 to-fuchsia-600 shadow-xs">
                  {activeRoom.dpUrl ? (
                    <img
                      src={activeRoom.dpUrl}
                      alt={activeRoom.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="font-display text-[10px] font-black text-white">
                      {activeRoom.title.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>

                {/* 2. Room Name & ID (clean non-overlapping width) */}
                <div className="min-w-0 px-0.5 py-0.5 text-left select-none">
                  <div className="flex items-center gap-1">
                    <span className="max-w-[84px] truncate text-[11px] font-bold text-white sm:max-w-[140px]">
                      {activeRoom.title}
                    </span>
                    {activeRoom.isRoomLocked && <Lock className="h-2.5 w-2.5 shrink-0 text-amber-300" />}
                  </div>
                  <div className="font-mono-tabular text-[8.5px] text-slate-300">
                    ID {activeRoom.uid}
                  </div>
                </div>

                {/* 3. Room Level option (clicking ONLY this opens Room EXP & Benefits) */}
                <button
                  type="button"
                  onClick={() => setShowRoomLevelsDrawer((v) => !v)}
                  title="View Room Level, EXP & Benefits"
                  aria-label="Room Level and EXP"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition hover:bg-white/15 active:scale-95"
                >
                  <RoomLevelBadgeArt level={activeRoom.level} size={18} />
                </button>

                {/* 4. Compact Circular Heart Room Membership Icon (+ badge when not joined) */}
                {!isOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      if (isJoinedMember) {
                        setShowUnjoinConfirm(true);
                      } else if (onJoinRoomMembership) {
                        void onJoinRoomMembership(activeRoom.id);
                      } else {
                        onToggleRoomMember(activeRoom.id);
                      }
                    }}
                    title={isJoinedMember ? 'Joined Room Member (Tap to manage)' : 'Join Room Membership'}
                    aria-label={isJoinedMember ? 'Joined Room Member' : 'Join Room Membership'}
                    className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition active:scale-90 ${
                      isJoinedMember
                        ? 'border-teal-300/60 bg-teal-500/30 text-teal-200 hover:bg-teal-500/40'
                        : 'border-cyan-300/60 bg-gradient-to-br from-teal-400/90 to-cyan-500/90 text-slate-950 shadow-xs hover:brightness-110'
                    }`}
                  >
                    <Heart
                      className={`h-3.5 w-3.5 ${
                        isJoinedMember ? 'fill-teal-300 text-teal-200' : 'text-slate-950 stroke-[2.4]'
                      }`}
                    />
                    {!isJoinedMember && (
                      <span className="absolute -right-0.5 -bottom-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-slate-950 bg-white text-[9px] leading-none font-black text-teal-700">
                        +
                      </span>
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* Top-Right: Compact Invite Friend + Contribution Pill + 3 Icon-Only Controls Below */}
            <div className="flex shrink-0 flex-col items-end gap-1">
              <div className="flex items-center gap-1 sm:gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowInviteFriendsModal(true)}
                  aria-label="Invite Friend"
                  title="Invite Friend"
                  className="inline-flex h-6 items-center gap-1 rounded-full border border-purple-300/40 bg-purple-600/75 px-2 text-[9.5px] font-bold text-white backdrop-blur-sm transition hover:bg-purple-500 active:scale-95"
                >
                  <UserPlus className="h-3 w-3 shrink-0" />
                  <span>Invite</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSheetTab('contribution');
                    setShowListenersDrawer((v) => !v);
                  }}
                  className="flex items-center gap-1 rounded-full border border-white/15 bg-black/45 px-2 py-0.5 hover:border-cyan-400/50"
                  title="View Online, Members & Contribution"
                >
                  <div className="flex -space-x-1">
                    {top3Contributors.map((c, idx) => (
                      <div key={c.uid} className="relative">
                        <AvatarArt avatar={c.avatar} size={19} />
                        <span
                          className={`absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full px-1 font-mono-tabular text-[6.5px] font-black text-slate-950 ${
                            idx === 0
                              ? 'bg-amber-300'
                              : idx === 1
                                ? 'bg-slate-200'
                                : 'bg-orange-300'
                          }`}
                        >
                          {formatCompactNumber(c.coinsSpent)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <span className="ml-0.5 rounded-full bg-white/10 px-1 py-0.5 font-mono-tabular text-[9.5px] font-bold text-white">
                    {activeRoom.listenerCount}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => openSettingsModal('main')}
                  aria-label="Room Setting"
                  title="Room Setting"
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-black/45 text-amber-200 backdrop-blur-sm transition hover:border-amber-300/60 hover:bg-black/70"
                >
                  <Settings className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowRegulationModal(true)}
                  aria-label="Room Rule"
                  title="Room Rule"
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-black/45 text-cyan-200 backdrop-blur-sm transition hover:border-cyan-300/60 hover:bg-black/70"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Clean Optional Report Control (Normal / Action / Video pills moved into bottom + menu) */}
          {onReportUser && activeRoom.ownerUid !== userUid && (
            <div className="mt-1.5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowReportRoomModal(true)}
                aria-label="Report Room"
                title="Report Voice Room"
                className="flex h-7 w-7 items-center justify-center rounded-full border border-amber-400/35 bg-amber-500/15 text-amber-200 hover:bg-amber-500 hover:text-slate-950"
              >
                <Flag className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {voiceAudioBlocked && speakerEnabled && onUnlockVoiceAudio && (
            <button
              type="button"
              onClick={onUnlockVoiceAudio}
              className="mt-1.5 flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-400/50 bg-cyan-500/20 px-3 py-2 text-xs font-bold text-cyan-100 shadow-lg backdrop-blur-sm transition hover:bg-cyan-500/30"
            >
              <span>Tap to Enable Room Voice Audio</span>
            </button>
          )}

          {uploadProgressPct !== null && (
            <div className="mt-1.5 rounded-xl border border-cyan-400/35 bg-[#0D1526]/90 px-3 py-1.5 text-[11px] font-semibold text-cyan-200">
              <div className="flex items-center justify-between">
                <span>Uploading media...</span>
                <span className="font-mono-tabular">{uploadProgressPct}%</span>
              </div>
              <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-cyan-400 transition-all duration-200"
                  style={{ width: `${uploadProgressPct}%` }}
                />
              </div>
            </div>
          )}

          {/* Essential room errors render as a floating bottom toast so nothing ever appears above the owner's seat */}

          {/* VIP Entrance Showcase: VIP 0 NEVER renders; VIP 18 uses light white & light blue theme on standard ribbon; VIP 15-17 use cinematic banner */}
          {vipEntryBanner &&
          vipEntryBanner.vipLevel >= 1 &&
          vipEntryBanner.vipLevel < 18 &&
          (vipEntryBanner.fullScreenCinematic || vipEntryBanner.vipLevel >= 15) ? (
            <div
              role="presentation"
              className="pointer-events-none fixed inset-0 z-[65] flex items-center justify-center overflow-hidden"
            >
              {/* Soft full-screen radial aura + light rays (non-blocking) */}
              <div
                className="absolute inset-0 animate-pulse"
                style={{
                  background:
                    'radial-gradient(circle at 50% 42%, rgba(250,204,21,0.22) 0%, rgba(168,85,247,0.18) 38%, rgba(15,23,42,0.08) 72%, transparent 100%)',
                }}
              />
              <div
                className="animate-entry-ribbon relative mx-4 flex w-full max-w-md flex-col items-center rounded-3xl border border-amber-300/60 bg-gradient-to-br from-[#1C1034]/90 via-[#2E1065]/90 to-[#0B1224]/92 px-6 py-5 text-center shadow-[0_0_60px_rgba(250,204,21,0.45)] backdrop-blur-sm"
              >
                <div className="mb-2 flex items-center gap-2 rounded-full border border-amber-300/50 bg-amber-500/20 px-3 py-0.5 text-[10px] font-black uppercase tracking-[0.2em] text-amber-200">
                  <Crown className="h-3.5 w-3.5 text-amber-300" />
                  <span>Sovereign Apex VIP {vipEntryBanner.vipLevel} Arrival</span>
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                </div>
                <div className="my-1 drop-shadow-[0_0_18px_rgba(250,204,21,0.8)]">
                  <VipBadgeArt level={vipEntryBanner.vipLevel} size={68} />
                </div>
                <div className="mt-2 flex items-center justify-center gap-2">
                  {entryEffectMeta.icon && (
                    <span className="text-lg" aria-hidden="true">
                      {entryEffectMeta.icon}
                    </span>
                  )}
                  <span
                    className="font-display text-2xl font-black tracking-wide drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]"
                    style={getVipNameStyle(vipEntryBanner.vipLevel)}
                  >
                    {vipEntryBanner.name}
                  </span>
                </div>
                <p className="mt-1 text-xs font-semibold text-amber-100/90">
                  has entered the Voice Sanctuary
                </p>
              </div>
            </div>
          ) : vipEntryBanner && vipEntryBanner.vipLevel >= 1 ? (
            (() => {
              const isVip18 = vipEntryBanner.vipLevel === 18;
              const isVip19 = vipEntryBanner.vipLevel === 19;
              const isVip20 = vipEntryBanner.vipLevel >= 20;
              return (
                <div
                  onClick={onDismissVipEntry}
                  role="presentation"
                  className="pointer-events-none absolute inset-x-3 top-14 z-40 flex justify-center"
                >
                  <div className="animate-entry-ribbon relative flex w-full max-w-[344px] items-center py-1 pl-1">
                    {/* Horizontal Ribbon: VIP 18 white+blue, VIP 19 Royal Crimson+Platinum Gold, VIP 20 Cosmic Purple+Diamond Gold+Obsidian */}
                    <div
                      className={`relative ml-5 flex h-9 flex-1 items-center overflow-hidden pl-7 pr-8 ${
                        isVip20
                          ? 'shadow-[0_6px_30px_rgba(168,85,247,0.65)]'
                          : isVip19
                            ? 'shadow-[0_6px_28px_rgba(220,38,38,0.6)]'
                            : isVip18
                              ? 'shadow-[0_6px_26px_rgba(56,189,248,0.45)]'
                              : 'shadow-[0_6px_26px_rgba(217,70,239,0.45)]'
                      }`}
                      style={{
                        background: isVip20
                          ? 'linear-gradient(90deg, rgba(15,10,29,0.97) 0%, rgba(88,28,135,0.95) 45%, rgba(251,191,36,0.42) 78%, rgba(15,10,29,0) 100%)'
                          : isVip19
                            ? 'linear-gradient(90deg, rgba(127,29,29,0.97) 0%, rgba(185,28,28,0.94) 48%, rgba(245,158,11,0.5) 78%, rgba(127,29,29,0) 100%)'
                            : isVip18
                              ? 'linear-gradient(90deg, rgba(255,255,255,0.97) 0%, rgba(224,242,254,0.96) 50%, rgba(125,211,252,0.75) 80%, rgba(56,189,248,0) 100%)'
                              : 'linear-gradient(90deg, rgba(168,85,247,0.92) 0%, rgba(236,72,153,0.94) 48%, rgba(192,38,211,0.55) 78%, rgba(168,85,247,0) 100%)',
                        maskImage: 'linear-gradient(90deg, black 0%, black 78%, transparent 100%)',
                        WebkitMaskImage: 'linear-gradient(90deg, black 0%, black 78%, transparent 100%)',
                      }}
                    >
                      <span
                        className={`pointer-events-none absolute top-0 right-6 left-0 h-[1.5px] bg-gradient-to-r ${
                          isVip20
                            ? 'from-amber-300 via-purple-300 to-transparent'
                            : isVip19
                              ? 'from-amber-200 via-rose-200 to-transparent'
                              : isVip18
                                ? 'from-sky-300 via-white to-transparent'
                                : 'from-white via-slate-100/90 to-transparent'
                        }`}
                        aria-hidden="true"
                      />
                      <span
                        className={`pointer-events-none absolute right-10 bottom-0 left-0 h-[1px] bg-gradient-to-r ${
                          isVip20
                            ? 'from-fuchsia-400/80 via-amber-300/60 to-transparent'
                            : isVip19
                              ? 'from-amber-300/85 via-rose-300/50 to-transparent'
                              : isVip18
                                ? 'from-sky-400/80 via-sky-200/50 to-transparent'
                                : 'from-pink-200/70 via-white/30 to-transparent'
                        }`}
                        aria-hidden="true"
                      />
                      <span
                        className={`pointer-events-none absolute top-1.5 left-24 h-1.5 w-1.5 animate-pulse rounded-full ${
                          isVip18 ? 'bg-sky-400 shadow-[0_0_8px_#38bdf8]' : 'bg-amber-200 shadow-[0_0_8px_#fde68a]'
                        }`}
                        aria-hidden="true"
                      />
                      <span
                        className={`pointer-events-none absolute right-24 bottom-1.5 h-1.5 w-1.5 animate-pulse rounded-full ${
                          isVip18 ? 'bg-white shadow-[0_0_8px_#7dd3fc]' : 'bg-pink-100 shadow-[0_0_8px_#fff]'
                        }`}
                        aria-hidden="true"
                      />
                      <span
                        className="animate-ribbon-sheen pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                        aria-hidden="true"
                      />

                      <div
                        className={`relative flex items-center gap-1.5 text-sm font-black italic tracking-wide ${
                          isVip18 ? '' : 'drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)]'
                        }`}
                      >
                        {entryEffectMeta.icon && (
                          <span className="text-xs not-italic" aria-hidden="true">
                            {entryEffectMeta.icon}
                          </span>
                        )}
                        <span
                          className="max-w-[145px] truncate"
                          style={
                            isVip18
                              ? { color: '#0369A1', textShadow: '0 1px 0 #FFFFFF' }
                              : isVip19
                                ? { color: '#FEF3C7', textShadow: '0 1px 6px rgba(127,29,29,0.9)' }
                                : isVip20
                                  ? { color: '#FDE68A', textShadow: '0 1px 8px rgba(168,85,247,0.95)' }
                                  : getVipNameStyle(vipEntryBanner.vipLevel)
                          }
                        >
                          {vipEntryBanner.name}
                        </span>
                        <span
                          className={`text-xs font-semibold not-italic ${
                            isVip18 ? 'text-sky-700' : isVip20 ? 'text-purple-100' : isVip19 ? 'text-amber-100' : 'text-white/95'
                          }`}
                        >
                          entered
                        </span>
                      </div>
                    </div>

                    <div
                      className={`absolute left-0 z-10 flex items-center justify-center ${
                        isVip20
                          ? 'drop-shadow-[0_3px_14px_rgba(168,85,247,0.95)]'
                          : isVip19
                            ? 'drop-shadow-[0_3px_14px_rgba(239,68,68,0.9)]'
                            : isVip18
                              ? 'drop-shadow-[0_3px_12px_rgba(56,189,248,0.85)]'
                              : 'drop-shadow-[0_3px_10px_rgba(245,158,11,0.75)]'
                      }`}
                    >
                      <VipBadgeArt level={vipEntryBanner.vipLevel} size={44} />
                    </div>
                  </div>
                </div>
              );
            })()
          ) : null}

          {/* Live Seat Invitation Floating Banner */}
          {incomingSeatInvite && incomingSeatInvite.roomId === activeRoom.id && (
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-cyan-300/60 bg-gradient-to-r from-[#0F2442]/95 to-[#1D123D]/95 px-3 py-2 text-xs shadow-[0_0_24px_rgba(34,211,238,0.35)] backdrop-blur-md">
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-cyan-300/60 bg-cyan-500/20 text-cyan-200">
                  <Armchair className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="truncate font-extrabold text-white">
                    {incomingSeatInvite.fromName} invited you to{' '}
                    <span className="text-amber-300">Seat #{incomingSeatInvite.seatIndex + 1}</span>
                  </div>
                  <div className="truncate text-[10px] text-cyan-200/80">
                    Tap Accept to sit directly on Seat #{incomingSeatInvite.seatIndex + 1}
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onRespondSeatInvite?.(incomingSeatInvite.inviteId, true);
                    onDismissIncomingSeatInvite?.();
                  }}
                  className="rounded-full bg-emerald-400 px-3 py-1 text-[11px] font-black text-slate-950 hover:bg-emerald-300"
                >
                  Accept
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRespondSeatInvite?.(incomingSeatInvite.inviteId, false);
                    onDismissIncomingSeatInvite?.();
                  }}
                  className="rounded-full bg-rose-500/25 px-3 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-500/40"
                >
                  Decline
                </button>
              </div>
            </div>
          )}

          {/* Live Floating Lift-Up Spotlight Overlay */}
          {(() => {
            const liftedMap = new Map<
              string,
              {
                uid: string;
                name: string;
                avatar: AvatarConfig;
                vipLevel: number;
                customTitle?: UserCustomTitle | null;
              }
            >();
            for (const s of activeRoom.seats) {
              if (s.occupant && (s.isLifted || s.occupant.isLifted)) {
                const key = s.occupant.publicId || s.occupant.uid;
                liftedMap.set(key, {
                  uid: key,
                  name: s.occupant.name,
                  avatar: s.occupant,
                  vipLevel: s.isUser ? vipLevel : (s.vipLevel ?? 0),
                  customTitle: s.isUser
                    ? (userCustomTitle ?? s.occupant.customTitle ?? null)
                    : (s.occupant.customTitle ?? null),
                });
              }
            }
            for (const l of activeRoom.listeners) {
              if (l.isLifted && !liftedMap.has(l.uid)) {
                liftedMap.set(l.uid, {
                  uid: l.uid,
                  name: l.name,
                  avatar: {
                    id: l.avatarId || `lifted-${l.uid}`,
                    uid: l.uid,
                    publicId: l.uid,
                    name: l.name,
                    handle: l.uid,
                    photoUrl: l.photoUrl || undefined,
                    equippedFrameId: l.equippedFrameId ?? null,
                    isOfficialAdmin: Boolean(l.isOfficialAdmin),
                    accountRole: l.accountRole,
                    customTitle: l.customTitle ?? null,
                    skinTone: '#D69E76',
                    hairColor: '#1E293B',
                    robeColor: '#06B6D4',
                    accentColor: '#A5F3FC',
                    ornament: 'crown',
                  },
                  vipLevel: l.vipLevel ?? 0,
                  customTitle: l.customTitle ?? null,
                });
              }
            }
            const liftedUsers = Array.from(liftedMap.values());
            if (liftedUsers.length === 0) return null;
            return (
              <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2">
                {liftedUsers.map((lu) => (
                  <div
                    key={`lifted-spot-${lu.uid}`}
                    className="flex items-center gap-2 rounded-full border border-amber-300/70 bg-gradient-to-r from-[#2D1458]/90 via-[#1E293B]/90 to-[#2D1458]/90 py-1 pr-2.5 pl-1.5 shadow-[0_0_24px_rgba(251,191,36,0.45)] backdrop-blur-md"
                  >
                    <button
                      type="button"
                      onClick={() => openTargetByUid(lu.uid, lu.name)}
                      className="flex items-center gap-1.5 text-left"
                    >
                      <div className="relative">
                        <AvatarArt avatar={lu.avatar} size={28} />
                        <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-amber-400 text-slate-950">
                          <ArrowUpCircle className="h-2.5 w-2.5" />
                        </span>
                      </div>
                      <span
                        className="max-w-[92px] truncate text-[11px] font-black"
                        style={getVipNameStyle(lu.vipLevel)}
                      >
                        {lu.name}
                      </span>
                      {lu.vipLevel > 0 && <VipBadgeArt level={lu.vipLevel} size={13} />}
                    </button>
                    {hasDealAuthority && (
                      <button
                        type="button"
                        onClick={() => {
                          onToggleLiftUser?.(activeRoom.id, lu.uid, false);
                        }}
                        title="Lift Down"
                        className="rounded-full bg-white/15 px-2 py-0.5 text-[9.5px] font-bold text-amber-200 hover:bg-rose-500/40 hover:text-white"
                      >
                        Down
                      </button>
                    )}
                  </div>
                ))}
              </div>
            );
          })()}

          {/* Full-Screen Room Settings Drawer — Structured Grouped List in OG VELOCITY Dark Neon Palette */}
          {showSettingsModal && (() => {
            const rs = activeRoom.roomSettings || {};
            const currentTheme = ROOM_BACKGROUND_THEMES.find((t) => t.id === activeRoom.bgThemeId);
            const roomMode = rs.roomMode || 'Normal';
            const roomTag = rs.roomTag || activeRoom.category || 'Game';
            const partnerSeatMode = rs.partnerSeatMode || 'Enable All';
            const highQualityMode = rs.highQualityMode ?? true;
            const banTextChat = Boolean(rs.banTextChat);
            const banPhotoChat = Boolean(rs.banPhotoChat);
            const banRedPacket = Boolean(rs.banRedPacket);
            const membershipFee = Number(rs.membershipFeeCoins ?? 0);
            const blockedUids = Array.isArray(rs.blockedUids) ? rs.blockedUids : [];
            const liveRoomOpRecords = Array.isArray(rs.operationRecords) ? rs.operationRecords : [];
            const operationRecords =
              fetchedOperationRecords && fetchedOperationRecords.length >= liveRoomOpRecords.length
                ? fetchedOperationRecords
                : liveRoomOpRecords;
            const associatedGroupName = rs.associatedGroupName || '';
            const announcementText = rs.announcement || activeRoom.topic || '';
            const bgLabel = activeRoom.bgUrl ? 'Custom' : currentTheme?.name || 'Nebula';

            const roomParticipantsList: Array<{
              uid: string;
              publicId: string;
              name: string;
              vipLevel: number;
              seatIndex?: number;
              isMuted?: boolean;
            }> = [];
            const seenParticipantUids = new Set<string>();
            for (const s of activeRoom.seats) {
              if (!s.occupant || seenParticipantUids.has(s.occupant.uid)) continue;
              seenParticipantUids.add(s.occupant.uid);
              roomParticipantsList.push({
                uid: s.occupant.uid,
                publicId: s.occupant.publicId || s.occupant.uid,
                name: s.occupant.name,
                vipLevel: s.isUser ? vipLevel : (s.vipLevel ?? 0),
                seatIndex: s.seatIndex,
                isMuted: s.isMuted,
              });
            }
            for (const l of activeRoom.listeners) {
              if (seenParticipantUids.has(l.uid)) continue;
              seenParticipantUids.add(l.uid);
              roomParticipantsList.push({
                uid: l.uid,
                publicId: l.uid,
                name: l.name,
                vipLevel: l.vipLevel ?? 0,
                isMuted: l.isMuted,
              });
            }

            const subTitleMap: Record<typeof settingsSubPage, string> = {
              main: 'Settings',
              title: 'Room Title',
              cover: 'Room Cover',
              announcement: 'Announcement',
              mode: 'Room Mode',
              tag: 'Room Tag',
              background: 'Room Background',
              'animated-seats': 'Animated Seats (Lv.20)',
              'custom-room-id': 'Custom Room ID (Lv.30)',
              'partner-seat': 'Partner Seat',
              fees: 'Membership Fees',
              admins: 'Admin',
              blocklist: 'Kicked Users',
              'operation-record': 'Operation Record',
              'associated-groups': 'Associated Groups',
            };

            const renderSwitch = (
              label: string,
              checked: boolean,
              onToggle: () => void,
              disabled = false
            ) => (
              <div className="flex min-h-[54px] items-center justify-between gap-3 px-4 py-3">
                <span className="text-[15px] font-medium text-slate-900 dark:text-white">{label}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  aria-label={label}
                  disabled={disabled}
                  onClick={onToggle}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-all duration-200 ${
                    disabled ? 'cursor-not-allowed opacity-45' : 'cursor-pointer'
                  } ${
                    checked
                      ? 'border-violet-400 bg-gradient-to-r from-violet-600 to-purple-500 shadow-sm dark:border-cyan-300/60 dark:from-cyan-400 dark:to-purple-500'
                      : 'border-slate-300 bg-slate-200 dark:border-white/15 dark:bg-white/10'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition-transform duration-200 ${
                      checked ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            );

            const requireModeratorAction = (fn: () => void) => {
              if (!hasModAuthority) {
                notifyAlert('Only Room Owner or Admin can modify this setting.');
                return;
              }
              fn();
            };

            return (
              <div className="fixed inset-0 z-[60] flex flex-col bg-[#F7F5FC] text-slate-900 dark:bg-gradient-to-b dark:from-[#1A102B] dark:via-[#100B1B] dark:to-[#08060F] dark:text-white">
                {/* Clean Centered Header */}
                <header className="mx-auto grid w-full max-w-xl grid-cols-[48px_1fr_48px] items-center border-b border-violet-100 bg-white/95 px-2 py-2.5 backdrop-blur-md dark:border-purple-400/15 dark:bg-[#120C20]/95">
                  <button
                    type="button"
                    onClick={() => {
                      if (settingsSubPage !== 'main') {
                        setSettingsSubPage('main');
                      } else {
                        setShowSettingsModal(false);
                      }
                    }}
                    className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 transition hover:bg-violet-50 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-white/10 dark:hover:text-white"
                    aria-label={settingsSubPage !== 'main' ? 'Back to Settings' : 'Close Settings'}
                  >
                    <ChevronLeft className="h-6 w-6" />
                  </button>
                  <h3 className="truncate text-center font-display text-[17px] font-bold tracking-tight text-slate-900 dark:text-white">
                    {subTitleMap[settingsSubPage]}
                  </h3>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setShowSettingsModal(false)}
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 transition hover:bg-violet-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                      aria-label="Close Room Settings"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                </header>

                <div className="zayro-scroll mx-auto w-full max-w-xl flex-1 space-y-3 overflow-y-auto px-3 py-3.5 pb-10">
                  {settingsSubPage === 'main' && (
                    <>
                      {/* Group 1: Title, Cover, Announcement, Room Mode, Room Tag, Room Background */}
                      <div className="overflow-hidden rounded-2xl border border-violet-100 bg-white shadow-xs divide-y divide-violet-100 dark:border-purple-400/20 dark:bg-[#150F24]/95 dark:divide-white/[0.07]">
                        <button
                          type="button"
                          onClick={() =>
                            requireModeratorAction(() => {
                              setRoomNameDraft(activeRoom.title);
                              setSettingsSubPage('title');
                            })
                          }
                          className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-violet-50/70 dark:hover:bg-white/[0.03]"
                        >
                          <span className="shrink-0 text-[15px] font-medium text-slate-900 dark:text-white">Title</span>
                          <span className="flex min-w-0 items-center gap-1.5 text-sm text-slate-400">
                            <span className="max-w-[180px] truncate">{activeRoom.title}</span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => requireModeratorAction(() => setSettingsSubPage('cover'))}
                          className="flex min-h-[58px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition hover:bg-violet-50/70 dark:hover:bg-white/[0.03]"
                        >
                          <span className="shrink-0 text-[15px] font-medium text-slate-900 dark:text-white">Cover</span>
                          <span className="flex items-center gap-2">
                            {activeRoom.dpUrl ? (
                              <img
                                src={activeRoom.dpUrl}
                                alt={activeRoom.title}
                                className="h-10 w-10 rounded-full border border-purple-400/40 object-cover"
                              />
                            ) : (
                              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-purple-400/40 bg-gradient-to-br from-purple-600/40 to-cyan-500/30 text-xs font-bold text-cyan-200">
                                {activeRoom.title.slice(0, 2).toUpperCase()}
                              </span>
                            )}
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            requireModeratorAction(() => {
                              setAnnouncementDraft(announcementText);
                              setSettingsSubPage('announcement');
                            })
                          }
                          className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-violet-50/70 dark:hover:bg-white/[0.03]"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-[15px] font-medium text-slate-900 dark:text-white">Announcement</div>
                            <div className="mt-0.5 truncate text-xs text-slate-400">
                              {announcementText || 'Tap to add room announcement'}
                            </div>
                          </div>
                          <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                        </button>

                        <button
                          type="button"
                          onClick={() => requireModeratorAction(() => setSettingsSubPage('mode'))}
                          className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-violet-50/70 dark:hover:bg-white/[0.03]"
                        >
                          <span className="text-[15px] font-medium text-slate-900 dark:text-white">Room Mode</span>
                          <span className="flex items-center gap-1.5 text-sm text-slate-400">
                            <span>{roomMode}</span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            requireModeratorAction(() => {
                              setRoomTagDraft(roomTag);
                              setSettingsSubPage('tag');
                            })
                          }
                          className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-violet-50/70 dark:hover:bg-white/[0.03]"
                        >
                          <span className="text-[15px] font-medium text-slate-900 dark:text-white">Room Tag</span>
                          <span className="flex items-center gap-1.5 text-sm text-slate-400">
                            <span>{roomTag}</span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => requireModeratorAction(() => setSettingsSubPage('background'))}
                          className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-violet-50/70 dark:hover:bg-white/[0.03]"
                        >
                          <span className="text-[15px] font-medium text-slate-900 dark:text-white">Room Background</span>
                          <span className="flex items-center gap-1.5 text-sm text-slate-400">
                            <span>{bgLabel}</span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                          </span>
                        </button>
                      </div>

                      {/* Group 2: Partner Seat */}
                      <div className="overflow-hidden rounded-2xl border border-violet-100 bg-white shadow-xs dark:border-purple-400/20 dark:bg-[#150F24]/95">
                        <button
                          type="button"
                          onClick={() => requireModeratorAction(() => setSettingsSubPage('partner-seat'))}
                          className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-violet-50/70 dark:hover:bg-white/[0.03]"
                        >
                          <span className="text-[15px] font-medium text-slate-900 dark:text-white">Partner Seat</span>
                          <span className="flex items-center gap-1.5 text-sm text-slate-400">
                            <span>{partnerSeatMode}</span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                          </span>
                        </button>
                      </div>

                      {/* Group 3: High Quality Mode, Ban Text Chatting, Ban Photo Chatting, Ban OG Packet, Gift Animations */}
                      <div className="overflow-hidden rounded-2xl border border-violet-100 bg-white shadow-xs dark:border-purple-400/20 dark:bg-[#150F24]/95 divide-y divide-violet-100 dark:divide-white/[0.07]">
                        {renderSwitch(
                          'High Quality Mode',
                          highQualityMode,
                          () =>
                            requireModeratorAction(() => {
                              const next = !highQualityMode;
                              onUpdateRoomSettings(activeRoom.id, {
                                roomSettings: { highQualityMode: next },
                              });
                            }),
                          !hasModAuthority
                        )}
                        {renderSwitch(
                          'Ban Text Chatting',
                          banTextChat,
                          () =>
                            requireModeratorAction(() => {
                              const next = !banTextChat;
                              onUpdateRoomSettings(activeRoom.id, {
                                roomSettings: { banTextChat: next },
                              });
                            }),
                          !hasModAuthority
                        )}
                        {renderSwitch(
                          'Ban Photo Chatting',
                          banPhotoChat,
                          () =>
                            requireModeratorAction(() => {
                              const next = !banPhotoChat;
                              onUpdateRoomSettings(activeRoom.id, {
                                roomSettings: { banPhotoChat: next },
                              });
                            }),
                          !hasModAuthority
                        )}
                        {renderSwitch(
                          'Ban OG Packet',
                          banRedPacket,
                          () =>
                            requireModeratorAction(() => {
                              const next = !banRedPacket;
                              onUpdateRoomSettings(activeRoom.id, {
                                roomSettings: { banRedPacket: next },
                              });
                            }),
                          !hasModAuthority
                        )}
                        {renderSwitch(
                          'Gift Animations',
                          giftAnimationsEnabled,
                          () => {
                            onToggleGiftAnimations();
                          }
                        )}
                      </div>

                      {/* Group 4: Password */}
                      <div className="overflow-hidden rounded-2xl border border-violet-100 bg-white shadow-xs dark:border-purple-400/20 dark:bg-[#150F24]/95">
                        <div className="flex min-h-[54px] items-center justify-between gap-3 px-4 py-3">
                          <button
                            type="button"
                            onClick={() =>
                              requireModeratorAction(() => setShowPinEditor((prev) => !prev))
                            }
                            className="flex flex-1 items-center justify-between pr-2 text-left"
                          >
                            <span className="text-[15px] font-medium text-slate-900 dark:text-white">Password</span>
                            {activeRoom.isRoomLocked && activeRoom.roomPasscode ? (
                              <span className="font-mono-tabular text-xs font-semibold text-amber-300">
                                PIN: {activeRoom.roomPasscode}
                              </span>
                            ) : null}
                          </button>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={Boolean(activeRoom.isRoomLocked)}
                            aria-label="Password"
                            disabled={!hasModAuthority}
                            onClick={() =>
                              requireModeratorAction(() => {
                                if (activeRoom.isRoomLocked) {
                                  onUpdateRoomSettings(activeRoom.id, { isRoomLocked: false });
                                  setShowPinEditor(false);
                                } else {
                                  setShowPinEditor(true);
                                }
                              })
                            }
                            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-all duration-200 ${
                              !hasModAuthority ? 'cursor-not-allowed opacity-45' : 'cursor-pointer'
                            } ${
                              activeRoom.isRoomLocked
                                ? 'border-cyan-300/60 bg-gradient-to-r from-cyan-400 to-purple-500 shadow-[0_0_14px_rgba(34,211,238,0.4)]'
                                : 'border-white/15 bg-white/10'
                            }`}
                          >
                            <span
                              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition-transform duration-200 ${
                                activeRoom.isRoomLocked ? 'translate-x-6' : 'translate-x-1'
                              }`}
                            />
                          </button>
                        </div>

                        {(showPinEditor || activeRoom.isRoomLocked) && hasModAuthority && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const clean = roomPasscodeDraft.replace(/\D/g, '').slice(0, 4);
                              if (clean.length !== 4) {
                                notifyAlert('Enter a 4-digit numeric password.');
                                return;
                              }
                              onUpdateRoomSettings(activeRoom.id, {
                                isRoomLocked: true,
                                roomPasscode: clean,
                              });
                              setRoomPasscodeDraft(clean);
                              setShowPinEditor(false);
                            }}
                            className="flex items-center gap-2 border-t border-white/[0.07] bg-[#100B1C] px-4 py-3"
                          >
                            <Lock className="h-4 w-4 shrink-0 text-amber-300" />
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={4}
                              value={roomPasscodeDraft}
                              onChange={(e) =>
                                setRoomPasscodeDraft(e.target.value.replace(/\D/g, '').slice(0, 4))
                              }
                              placeholder="Enter 4-digit PIN"
                              className="h-11 min-w-0 flex-1 rounded-xl border border-purple-400/25 bg-[#0A0712] px-3 font-mono-tabular text-sm tracking-widest text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                            />
                            <button
                              type="submit"
                              className="h-11 rounded-xl bg-gradient-to-r from-cyan-400 to-purple-500 px-4 text-xs font-bold text-slate-950 transition hover:brightness-110"
                            >
                              Save
                            </button>
                          </form>
                        )}
                      </div>

                      {/* Group 5: Membership Fees, Admin, Blocklist, Operation Record */}
                      <div className="overflow-hidden rounded-2xl border border-violet-100 bg-white shadow-xs dark:border-purple-400/20 dark:bg-[#150F24]/95 divide-y divide-violet-100 dark:divide-white/[0.07]">
                        <button
                          type="button"
                          onClick={() =>
                            requireModeratorAction(() => {
                              setMembershipFeeDraft(String(membershipFee));
                              setSettingsSubPage('fees');
                            })
                          }
                          className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-violet-50/70 dark:hover:bg-white/[0.03]"
                        >
                          <span className="text-[15px] font-medium text-slate-900 dark:text-white">Membership Fees</span>
                          <span className="flex items-center gap-1.5 text-sm text-slate-400">
                            <span className="font-mono-tabular">
                              {membershipFee === 0 ? 'Free' : `${membershipFee.toLocaleString()} Coins`}
                            </span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSettingsSubPage('admins')}
                          className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-violet-50/70 dark:hover:bg-white/[0.03]"
                        >
                          <span className="text-[15px] font-medium text-slate-900 dark:text-white">Admin</span>
                          <span className="flex items-center gap-1.5 text-sm text-slate-400">
                            <span className="font-mono-tabular">
                              {activeRoom.adminUids.length}/{getAdminSlotCount(activeRoom.level)}
                            </span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSettingsSubPage('blocklist')}
                          className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-violet-50/70 dark:hover:bg-white/[0.03]"
                        >
                          <span className="text-[15px] font-medium text-slate-900 dark:text-white">Kicked Users</span>
                          <span className="flex items-center gap-1.5 text-sm text-slate-400">
                            {(roomKicksList.length > 0 || blockedUids.length > 0) && (
                              <span className="font-mono-tabular">
                                {roomKicksList.length + blockedUids.length}
                              </span>
                            )}
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSettingsSubPage('operation-record')}
                          className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-violet-50/70 dark:hover:bg-white/[0.03]"
                        >
                          <span className="text-[15px] font-medium text-slate-900 dark:text-white">Operation Record</span>
                          <span className="flex items-center gap-1.5 text-sm text-slate-400">
                            {operationRecords.length > 0 && (
                              <span className="font-mono-tabular">{operationRecords.length}</span>
                            )}
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                          </span>
                        </button>
                      </div>

                      {/* Group 6: Associated Groups */}
                      <div className="overflow-hidden rounded-2xl border border-violet-100 bg-white shadow-xs dark:border-purple-400/20 dark:bg-[#150F24]/95">
                        <button
                          type="button"
                          onClick={() =>
                            requireModeratorAction(() => {
                              setAssociatedGroupDraft(associatedGroupName);
                              setSettingsSubPage('associated-groups');
                            })
                          }
                          className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-violet-50/70 dark:hover:bg-white/[0.03]"
                        >
                          <span className="text-[15px] font-medium text-slate-900 dark:text-white">Associated Groups</span>
                          <span className="flex items-center gap-1.5 text-sm text-slate-400">
                            {associatedGroupName && (
                              <span className="max-w-[160px] truncate">{associatedGroupName}</span>
                            )}
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                          </span>
                        </button>
                      </div>

                      {/* Group 7: Animated Seats (Lv.20) & Custom Room ID (Lv.30) */}
                      <div className="overflow-hidden rounded-2xl border border-violet-100 bg-white shadow-xs divide-y divide-violet-100 dark:border-purple-400/20 dark:bg-[#150F24]/95 dark:divide-white/[0.07]">
                        <button
                          type="button"
                          onClick={() =>
                            requireModeratorAction(() => {
                              setSettingsSubPage('animated-seats');
                            })
                          }
                          className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-violet-50/70 dark:hover:bg-white/[0.03]"
                        >
                          <div className="flex items-center gap-2">
                            <Sparkles className="h-4 w-4 text-amber-400" />
                            <span className="text-[15px] font-medium text-slate-900 dark:text-white">
                              Animated Seats
                            </span>
                          </div>
                          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-400">
                            <span>
                              {activeRoom.level >= 20 || isAppAdmin
                                ? activeAnimatedSeatStyle?.name || 'Classic'
                                : 'Lv.20'}
                            </span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCustomRoomIdDraft(activeRoom.uid);
                            setCustomRoomIdCheck({ checking: false });
                            setSettingsSubPage('custom-room-id');
                          }}
                          className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-violet-50/70 dark:hover:bg-white/[0.03]"
                        >
                          <span className="text-[15px] font-medium text-slate-900 dark:text-white">Room ID</span>
                          <span className="flex items-center gap-1.5 font-mono-tabular text-sm text-slate-400">
                            <span>ID: {activeRoom.uid}</span>
                            {activeRoom.level >= 30 && (
                              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-300">
                                Custom
                              </span>
                            )}
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                          </span>
                        </button>
                      </div>
                    </>
                  )}

                  {settingsSubPage === 'title' && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const trimmed = roomNameDraft.trim();
                        if (!trimmed) return;
                        onUpdateRoomSettings(activeRoom.id, { title: trimmed });
                        setSettingsSubPage('main');
                      }}
                      className="space-y-4 rounded-2xl border border-violet-100 bg-white shadow-xs dark:border-purple-400/20 dark:bg-[#150F24]/95 p-4"
                    >
                      <div>
                        <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                          Room Title
                        </label>
                        <input
                          type="text"
                          maxLength={60}
                          value={roomNameDraft}
                          onChange={(e) => setRoomNameDraft(e.target.value)}
                          placeholder="Enter room title"
                          className="h-12 w-full rounded-xl border border-violet-200 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder-slate-400 focus:border-violet-500 focus:outline-none dark:border-purple-400/25 dark:bg-[#0A0712] dark:text-white dark:placeholder-slate-500 dark:focus:border-cyan-400"
                        />
                      </div>
                      <button
                        type="submit"
                        className="h-12 w-full rounded-xl bg-gradient-to-r from-cyan-400 to-purple-500 text-sm font-bold text-slate-950 shadow-lg shadow-purple-500/25 transition hover:brightness-110"
                      >
                        Save Title
                      </button>
                    </form>
                  )}

                  {settingsSubPage === 'cover' && (
                    <div className="space-y-4 rounded-2xl border border-violet-100 bg-white shadow-xs dark:border-purple-400/20 dark:bg-[#150F24]/95 p-5 text-center">
                      <div className="mx-auto flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border-2 border-purple-400/40 bg-[#0A0712]">
                        {activeRoom.dpUrl ? (
                          <img
                            src={activeRoom.dpUrl}
                            alt={activeRoom.title}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="font-display text-2xl font-bold text-cyan-300">
                            {activeRoom.title.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-col gap-2.5">
                        <label className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-purple-500 text-sm font-bold text-slate-950 transition hover:brightness-110">
                          <Upload className="h-4 w-4" />
                          <span>Upload New Cover Photo</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleRoomDpUpload}
                            className="hidden"
                          />
                        </label>
                        {activeRoom.dpUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateRoomSettings(activeRoom.id, { dpUrl: '' });
                            }}
                            className="h-11 rounded-xl border border-white/15 bg-white/5 text-xs font-semibold text-slate-200 hover:bg-white/10"
                          >
                            Remove Cover Photo
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {settingsSubPage === 'announcement' && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const trimmed = announcementDraft.trim();
                        onUpdateRoomSettings(activeRoom.id, {
                          roomSettings: { announcement: trimmed },
                        });
                        setSettingsSubPage('main');
                      }}
                      className="space-y-4 rounded-2xl border border-violet-100 bg-white shadow-xs dark:border-purple-400/20 dark:bg-[#150F24]/95 p-4"
                    >
                      <div>
                        <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                          Room Announcement
                        </label>
                        <textarea
                          rows={4}
                          maxLength={300}
                          value={announcementDraft}
                          onChange={(e) => setAnnouncementDraft(e.target.value)}
                          placeholder="Share rules, schedule, or welcome message..."
                          className="w-full rounded-xl border border-purple-400/25 bg-[#0A0712] p-3.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        className="h-12 w-full rounded-xl bg-gradient-to-r from-cyan-400 to-purple-500 text-sm font-bold text-slate-950 shadow-lg shadow-purple-500/25 transition hover:brightness-110"
                      >
                        Save Announcement
                      </button>
                    </form>
                  )}

                  {settingsSubPage === 'mode' && (
                    <div className="overflow-hidden rounded-2xl border border-violet-100 bg-white shadow-xs dark:border-purple-400/20 dark:bg-[#150F24]/95 divide-y divide-violet-100 dark:divide-white/[0.07]">
                      {(['Normal', 'Relationship', 'Video', 'Music', 'PK', 'Party'] as const).map((modeOption) => {
                        const selected = roomMode === modeOption;
                        return (
                          <button
                            key={modeOption}
                            type="button"
                            onClick={() => {
                              onUpdateRoomSettings(activeRoom.id, {
                                roomSettings: { roomMode: modeOption },
                              });
                              setSettingsSubPage('main');
                            }}
                            className="flex min-h-[54px] w-full items-center justify-between px-4 py-3 text-left transition hover:bg-violet-50/70 dark:hover:bg-white/[0.03]"
                          >
                            <div className="flex items-center gap-2">
                              <span className="text-[15px] font-medium text-slate-900 dark:text-white">{modeOption}</span>
                            </div>
                            {selected && <Check className="h-5 w-5 text-cyan-400" />}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {settingsSubPage === 'tag' && (
                    <div className="space-y-3">
                      <div className="overflow-hidden rounded-2xl border border-violet-100 bg-white shadow-xs dark:border-purple-400/20 dark:bg-[#150F24]/95 divide-y divide-violet-100 dark:divide-white/[0.07]">
                        {(['Game', 'Music', 'Chats', 'Popular', 'Teenagers', 'Chill'] as const).map(
                          (tagOption) => {
                            const selected = roomTag === tagOption;
                            return (
                              <button
                                key={tagOption}
                                type="button"
                                onClick={() => {
                                  const categoryMap: Partial<Record<string, VoiceRoom['category']>> = {
                                    Music: 'Music',
                                    Chats: 'Chats',
                                    Popular: 'Popular',
                                    Teenagers: 'Teenagers',
                                  };
                                  onUpdateRoomSettings(activeRoom.id, {
                                    category: categoryMap[tagOption],
                                    roomSettings: { roomTag: tagOption },
                                  });
                                  setSettingsSubPage('main');
                                }}
                                className="flex min-h-[52px] w-full items-center justify-between px-4 py-3 text-left transition hover:bg-violet-50/70 dark:hover:bg-white/[0.03]"
                              >
                                <span className="text-[15px] font-medium text-slate-900 dark:text-white">{tagOption}</span>
                                {selected && <Check className="h-5 w-5 text-cyan-400" />}
                              </button>
                            );
                          }
                        )}
                      </div>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const trimmed = roomTagDraft.trim().slice(0, 32);
                          if (!trimmed) return;
                          onUpdateRoomSettings(activeRoom.id, {
                            roomSettings: { roomTag: trimmed },
                          });
                          setSettingsSubPage('main');
                        }}
                        className="flex gap-2 rounded-2xl border border-violet-100 bg-white shadow-xs dark:border-purple-400/20 dark:bg-[#150F24]/95 p-3"
                      >
                        <input
                          type="text"
                          maxLength={32}
                          value={roomTagDraft}
                          onChange={(e) => setRoomTagDraft(e.target.value)}
                          placeholder="Custom Room Tag..."
                          className="h-11 min-w-0 flex-1 rounded-xl border border-purple-400/25 bg-[#0A0712] px-3 text-sm text-white focus:border-cyan-400 focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="h-11 rounded-xl bg-gradient-to-r from-cyan-400 to-purple-500 px-4 text-xs font-bold text-slate-950"
                        >
                          Apply
                        </button>
                      </form>
                    </div>
                  )}

                  {settingsSubPage === 'background' && (
                    <div className="space-y-3">
                      <div className="overflow-hidden rounded-2xl border border-violet-100 bg-white shadow-xs dark:border-purple-400/20 dark:bg-[#150F24]/95 divide-y divide-violet-100 dark:divide-white/[0.07]">
                        {ROOM_BACKGROUND_THEMES.map((theme) => {
                          const selected = !activeRoom.bgUrl && normalizeRoomBgThemeId(activeRoom.bgThemeId) === theme.id;
                          const thumbImg = resolveRoomBackgroundImage(theme.id);
                          const requiredLv = getRoomBackgroundRequiredLevel(theme.id);
                          const unlocked = isRoomBackgroundUnlocked(theme.id, activeRoom.level) || isAppAdmin;
                          return (
                            <button
                              key={theme.id}
                              type="button"
                              onClick={() => {
                                if (!unlocked) {
                                  notifyAlert(`${theme.name} unlocks at Room Level ${requiredLv} (Current: Lv.${activeRoom.level}).`);
                                  return;
                                }
                                onUpdateRoomSettings(activeRoom.id, {
                                  bgThemeId: theme.id,
                                  bgUrl: '',
                                  roomSettings: { customWallpaper: null },
                                });
                                setWallpaperDraft(null);
                                setSettingsSubPage('main');
                              }}
                              className={`flex min-h-[58px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition ${
                                unlocked ? 'hover:bg-violet-50/70 dark:hover:bg-white/[0.03]' : 'opacity-60 hover:bg-rose-950/15'
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <div
                                  className="h-10 w-14 shrink-0 overflow-hidden rounded-lg border border-white/15 bg-cover bg-center"
                                  style={
                                    thumbImg
                                      ? { backgroundImage: `url(${thumbImg})` }
                                      : { background: theme.gradient }
                                  }
                                />
                                <div>
                                  <div className="flex items-center gap-1.5 text-[14px] font-medium text-white">
                                    <span>{theme.name}</span>
                                    {isRoomBackgroundBranded(theme.id) && (
                                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                                        OG Edition
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] font-semibold text-slate-400">
                                    {unlocked ? `Unlocked · Lv.${requiredLv}+` : `Unlocks at Room Level ${requiredLv}`}
                                  </div>
                                </div>
                              </div>
                              {!unlocked ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                                  <Lock className="h-3 w-3" />
                                  Lv.{requiredLv}
                                </span>
                              ) : selected ? (
                                <Check className="h-5 w-5 text-cyan-400" />
                              ) : null}
                            </button>
                          );
                        })}
                      </div>

                      {/* Purchased Shop Room Backgrounds */}
                      {(() => {
                        const ownedShopBgs = curatedRoomBackgrounds.filter(
                          (bg) => bg.isShopItem && bg.published && (ownedItemIds.includes(`roombg-${bg.id}`) || ownedItemIds.includes(bg.id) || isAppAdmin)
                        );
                        if (ownedShopBgs.length === 0) return null;
                        return (
                          <div className="space-y-2 rounded-2xl border border-amber-400/25 bg-[#150F24]/95 p-3.5">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-amber-200">Purchased Shop Backgrounds</span>
                              <span className="text-[10px] font-semibold text-slate-400">{ownedShopBgs.length} owned</span>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              {ownedShopBgs.map((bg) => {
                                const applied = activeRoom.bgUrl === bg.imageUrl;
                                return (
                                  <button
                                    key={bg.id}
                                    type="button"
                                    onClick={() => {
                                      onUpdateRoomSettings(activeRoom.id, {
                                        bgUrl: bg.imageUrl || undefined,
                                        roomSettings: { customWallpaper: null },
                                      });
                                      setWallpaperDraft(null);
                                      setSettingsSubPage('main');
                                    }}
                                    className={`overflow-hidden rounded-xl border p-2 text-left transition ${
                                      applied
                                        ? 'border-cyan-400 bg-cyan-500/10'
                                        : 'border-white/10 bg-black/30 hover:border-amber-300/40'
                                    }`}
                                  >
                                    <img
                                      src={bg.imageUrl || bg.thumbnailUrl || undefined}
                                      alt={bg.name}
                                      className="h-16 w-full rounded-lg object-cover"
                                    />
                                    <div className="mt-1.5 flex items-center justify-between gap-1">
                                      <span className="truncate text-[11px] font-bold text-white">{bg.name}</span>
                                      {applied && <Check className="h-3.5 w-3.5 shrink-0 text-cyan-300" />}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

                      <div className="flex flex-col gap-3 rounded-2xl border border-violet-100 bg-white shadow-xs dark:border-purple-400/20 dark:bg-[#150F24]/95 p-3.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-white">Custom Photo (Lv.7) &amp; Animated GIF (Lv.13)</span>
                          <span className="font-mono-tabular text-[10.5px] font-semibold text-cyan-300">
                            Room Lv.{activeRoom.level}
                          </span>
                        </div>
                        {activeRoom.level < 7 && !isAppAdmin ? (
                          <div className="flex items-center gap-2.5 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-3 text-xs font-semibold text-amber-200">
                            <Lock className="h-4 w-4 shrink-0 text-amber-300" />
                            <span>Custom Photo Background unlocks at Room Level 7 (Animated GIF at Level 13).</span>
                          </div>
                        ) : (
                          <>
                            <div className="grid grid-cols-2 gap-2">
                              <label className="flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-2 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25">
                                <Upload className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">{wallpaperDraft?.url ? 'Replace Photo' : 'Upload Photo (Lv.7)'}</span>
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp"
                                  onChange={handleRoomBgUpload}
                                  className="hidden"
                                />
                              </label>
                              {activeRoom.level >= 13 || isAppAdmin ? (
                                <label className="flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-fuchsia-400/40 bg-fuchsia-500/15 px-2 text-[11px] font-semibold text-fuchsia-200 hover:bg-fuchsia-500/25">
                                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                                  <span className="truncate">Upload GIF (Lv.13)</span>
                                  <input
                                    type="file"
                                    accept="image/gif"
                                    onChange={handleRoomBgUpload}
                                    className="hidden"
                                  />
                                </label>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => notifyAlert('Animated GIF Background unlocks at Room Level 13.')}
                                  className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2 text-[11px] font-semibold text-slate-400"
                                >
                                  <Lock className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                                  <span className="truncate">GIF BG (Lv.13)</span>
                                </button>
                              )}
                            </div>

                            {wallpaperDraft?.url && (
                              <div className="space-y-3 rounded-xl border border-white/10 bg-black/40 p-3">
                                <div className="mx-auto h-48 w-32 overflow-hidden rounded-2xl border border-cyan-400/40 bg-black">
                                  <img
                                    src={wallpaperDraft.url}
                                    alt="Wallpaper crop preview"
                                    className="h-full w-full object-cover"
                                    style={{
                                      objectPosition: `${wallpaperDraft.posX}% ${wallpaperDraft.posY}%`,
                                      transform: `scale(${wallpaperDraft.scale})`,
                                      transformOrigin: `${wallpaperDraft.posX}% ${wallpaperDraft.posY}%`,
                                    }}
                                  />
                                </div>
                                <div className="space-y-2 text-[11px] text-slate-300">
                                  <label className="block">
                                    <div className="mb-0.5 flex justify-between font-mono-tabular">
                                      <span>Horizontal Pan</span>
                                      <span>{Math.round(wallpaperDraft.posX)}%</span>
                                    </div>
                                    <input
                                      type="range"
                                      min={0}
                                      max={100}
                                      value={wallpaperDraft.posX}
                                      onChange={(e) =>
                                        setWallpaperDraft((prev) =>
                                          prev ? { ...prev, posX: Number(e.target.value) } : prev
                                        )
                                      }
                                      className="w-full accent-cyan-400"
                                    />
                                  </label>
                                  <label className="block">
                                    <div className="mb-0.5 flex justify-between font-mono-tabular">
                                      <span>Vertical Pan</span>
                                      <span>{Math.round(wallpaperDraft.posY)}%</span>
                                    </div>
                                    <input
                                      type="range"
                                      min={0}
                                      max={100}
                                      value={wallpaperDraft.posY}
                                      onChange={(e) =>
                                        setWallpaperDraft((prev) =>
                                          prev ? { ...prev, posY: Number(e.target.value) } : prev
                                        )
                                      }
                                      className="w-full accent-cyan-400"
                                    />
                                  </label>
                                  <label className="block">
                                    <div className="mb-0.5 flex justify-between font-mono-tabular">
                                      <span>Zoom Scale</span>
                                      <span>{wallpaperDraft.scale.toFixed(2)}×</span>
                                    </div>
                                    <input
                                      type="range"
                                      min={1}
                                      max={2.2}
                                      step={0.05}
                                      value={wallpaperDraft.scale}
                                      onChange={(e) =>
                                        setWallpaperDraft((prev) =>
                                          prev ? { ...prev, scale: Number(e.target.value) } : prev
                                        )
                                      }
                                      className="w-full accent-purple-400"
                                    />
                                  </label>
                                </div>
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    disabled={savingWallpaper}
                                    onClick={() => {
                                      setSavingWallpaper(true);
                                      onUpdateRoomSettings(activeRoom.id, {
                                        bgUrl: wallpaperDraft.url,
                                        roomSettings: { customWallpaper: wallpaperDraft },
                                      });
                                      setSavingWallpaper(false);
                                      setSettingsSubPage('main');
                                    }}
                                    className="h-10 flex-1 rounded-xl bg-gradient-to-r from-cyan-400 to-purple-500 text-xs font-extrabold text-slate-950 disabled:opacity-50"
                                  >
                                    {savingWallpaper ? 'Saving...' : 'Save Wallpaper'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onUpdateRoomSettings(activeRoom.id, {
                                        bgUrl: '',
                                        roomSettings: { customWallpaper: null },
                                      });
                                      setWallpaperDraft(null);
                                    }}
                                    className="h-10 rounded-xl bg-white/10 px-3 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
                                  >
                                    Remove
                                  </button>
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {settingsSubPage === 'animated-seats' && (
                    <div className="space-y-3 rounded-2xl border border-purple-400/20 bg-[#150F24]/95 p-4 text-white">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-sm font-bold">Animated Seat Styles</div>
                          <div className="text-[11px] text-slate-400">
                            Unlocks at Room Level 20. Fixed seat dimensions with zero overlap.
                          </div>
                        </div>
                        <span className="rounded-lg bg-amber-500/15 px-2 py-0.5 font-mono-tabular text-[11px] font-bold text-amber-300">
                          Lv.{activeRoom.level}/20
                        </span>
                      </div>
                      {activeRoom.level < 20 && !isAppAdmin ? (
                        <div className="flex items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-3 text-xs font-semibold text-amber-200">
                          <Lock className="h-4 w-4 shrink-0 text-amber-300" />
                          <span>Reach Room Level 20 to unlock Animated Seats for all speakers.</span>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateRoomSettings(activeRoom.id, { animatedSeatId: null });
                              setSettingsSubPage('main');
                            }}
                            className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs font-bold ${
                              !activeRoom.animatedSeatId
                                ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                                : 'border-white/10 bg-black/30 text-slate-300'
                            }`}
                          >
                            <span>Classic Seats (Default)</span>
                            {!activeRoom.animatedSeatId && <Check className="h-4 w-4 text-cyan-300" />}
                          </button>
                          {animatedSeatStyles
                            .filter((s) => s.enabled)
                            .map((seatStyle) => {
                              const selected = activeRoom.animatedSeatId === seatStyle.id;
                              const unlocked = activeRoom.level >= seatStyle.minRoomLevel || isAppAdmin;
                              return (
                                <button
                                  key={seatStyle.id}
                                  type="button"
                                  onClick={() => {
                                    if (!unlocked) {
                                      notifyAlert(`${seatStyle.name} requires Room Level ${seatStyle.minRoomLevel}.`);
                                      return;
                                    }
                                    onUpdateRoomSettings(activeRoom.id, { animatedSeatId: seatStyle.id });
                                    setSettingsSubPage('main');
                                  }}
                                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left transition ${
                                    selected
                                      ? 'border-amber-400 bg-amber-500/15'
                                      : 'border-white/10 bg-black/30 hover:border-white/25'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5">
                                    <span
                                      className="h-7 w-7 rounded-full animate-pulse"
                                      style={{
                                        border: `2px solid ${seatStyle.accentColor || '#F59E0B'}`,
                                        boxShadow: `0 0 10px ${seatStyle.accentColor || '#F59E0B'}77`,
                                      }}
                                    />
                                    <div>
                                      <div className="text-xs font-bold text-white">{seatStyle.name}</div>
                                      <div className="text-[10px] text-slate-400">
                                        Lv.{seatStyle.minRoomLevel}+ · {seatStyle.styleType}
                                      </div>
                                    </div>
                                  </div>
                                  {selected ? (
                                    <Check className="h-4 w-4 text-amber-300" />
                                  ) : !unlocked ? (
                                    <Lock className="h-3.5 w-3.5 text-slate-400" />
                                  ) : null}
                                </button>
                              );
                            })}
                        </div>
                      )}
                    </div>
                  )}

                  {settingsSubPage === 'custom-room-id' && (
                    <div className="space-y-3 rounded-2xl border border-purple-400/20 bg-[#150F24]/95 p-4 text-white">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-sm font-bold">Room ID</div>
                          <div className="font-mono-tabular text-xs text-cyan-300">Current: {activeRoom.uid}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(activeRoom.uid).catch(() => {});
                            notifyAlert(`Copied Room ID: ${activeRoom.uid}`);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy</span>
                        </button>
                      </div>
                      {activeRoom.level < 30 && !isAppAdmin ? (
                        <div className="flex items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-3 text-xs font-semibold text-amber-200">
                          <Lock className="h-4 w-4 shrink-0 text-amber-300" />
                          <span>Custom Room ID unlocks at Room Level 30 (Current: Lv.{activeRoom.level}).</span>
                        </div>
                      ) : !isOwner && !isAppAdmin ? (
                        <div className="text-xs text-slate-400">Only the Room Owner can change the Custom Room ID.</div>
                      ) : (
                        <div className="space-y-2.5 border-t border-white/10 pt-3">
                          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Choose Custom Room ID (4–12 letters/numbers)
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              maxLength={12}
                              value={customRoomIdDraft}
                              onChange={(e) => {
                                setCustomRoomIdDraft(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                                setCustomRoomIdCheck({ checking: false });
                              }}
                              placeholder="e.g. OG7777"
                              className="h-10 min-w-0 flex-1 rounded-xl border border-purple-400/30 bg-[#0A0712] px-3 font-mono-tabular text-sm font-bold tracking-wider text-white focus:border-cyan-400 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                const val = customRoomIdDraft.trim();
                                if (!val) return;
                                setCustomRoomIdCheck({ checking: true });
                                try {
                                  const resp = await apiFetch(
                                    `/api/rooms/${encodeURIComponent(activeRoom.id)}/custom-id/check?value=${encodeURIComponent(val)}`
                                  );
                                  const data = (await resp.json().catch(() => ({}))) as {
                                    available?: boolean;
                                    reason?: string;
                                    normalized?: string;
                                  };
                                  setCustomRoomIdCheck({
                                    checking: false,
                                    available: Boolean(data.available),
                                    reason: data.reason,
                                    normalized: data.normalized,
                                  });
                                } catch {
                                  setCustomRoomIdCheck({ checking: false, available: false, reason: 'Check failed' });
                                }
                              }}
                              className="h-10 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 text-xs font-bold text-cyan-200"
                            >
                              {customRoomIdCheck.checking ? '...' : 'Check'}
                            </button>
                          </div>
                          {customRoomIdCheck.available !== undefined && (
                            <div
                              className={`text-xs font-semibold ${
                                customRoomIdCheck.available ? 'text-emerald-300' : 'text-rose-300'
                              }`}
                            >
                              {customRoomIdCheck.available
                                ? `Available: ${customRoomIdCheck.normalized || customRoomIdDraft}`
                                : customRoomIdCheck.reason || 'Unavailable'}
                            </div>
                          )}
                          <button
                            type="button"
                            disabled={savingCustomRoomId || !customRoomIdDraft.trim()}
                            onClick={async () => {
                              setSavingCustomRoomId(true);
                              try {
                                const resp = await apiFetch(
                                  `/api/rooms/${encodeURIComponent(activeRoom.id)}/custom-id`,
                                  {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ customRoomId: customRoomIdDraft.trim() }),
                                  }
                                );
                                const data = (await resp.json().catch(() => ({}))) as {
                                  ok?: boolean;
                                  roomCode?: string;
                                  error?: string;
                                };
                                if (!resp.ok || !data.ok) {
                                  notifyAlert(data.error || 'Could not save Custom Room ID.');
                                } else {
                                  notifyAlert(`Custom Room ID saved: ${data.roomCode}`);
                                  onRefreshUserAccount?.();
                                  setSettingsSubPage('main');
                                }
                              } finally {
                                setSavingCustomRoomId(false);
                              }
                            }}
                            className="h-10 w-full rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-xs font-extrabold text-slate-950 disabled:opacity-50"
                          >
                            {savingCustomRoomId ? 'Saving...' : 'Save Custom Room ID'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {settingsSubPage === 'partner-seat' && (
                    <div className="overflow-hidden rounded-2xl border border-violet-100 bg-white shadow-xs dark:border-purple-400/20 dark:bg-[#150F24]/95 divide-y divide-violet-100 dark:divide-white/[0.07]">
                      {(['Enable All', 'Owner & Admins', 'Locked'] as const).map((option) => {
                        const selected = partnerSeatMode === option;
                        return (
                          <button
                            key={option}
                            type="button"
                            onClick={() => {
                              onUpdateRoomSettings(activeRoom.id, {
                                roomSettings: { partnerSeatMode: option },
                              });
                              setSettingsSubPage('main');
                            }}
                            className="flex min-h-[54px] w-full items-center justify-between px-4 py-3 text-left transition hover:bg-violet-50/70 dark:hover:bg-white/[0.03]"
                          >
                            <span className="text-[15px] font-medium text-slate-900 dark:text-white">{option}</span>
                            {selected && <Check className="h-5 w-5 text-cyan-400" />}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {settingsSubPage === 'fees' && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const parsed = Math.max(
                          0,
                          Math.min(1_000_000, Math.floor(Number(membershipFeeDraft) || 0))
                        );
                        onUpdateRoomSettings(activeRoom.id, {
                          roomSettings: { membershipFeeCoins: parsed },
                        });
                        setSettingsSubPage('main');
                      }}
                      className="space-y-4 rounded-2xl border border-violet-100 bg-white shadow-xs dark:border-purple-400/20 dark:bg-[#150F24]/95 p-4"
                    >
                      <div>
                        <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                          Room Membership Fee (Coins, 0 = Free)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={1000000}
                          value={membershipFeeDraft}
                          onChange={(e) => setMembershipFeeDraft(e.target.value)}
                          className="h-12 w-full rounded-xl border border-purple-400/25 bg-[#0A0712] px-3.5 font-mono-tabular text-sm text-white focus:border-cyan-400 focus:outline-none"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateRoomSettings(activeRoom.id, {
                              roomSettings: { membershipFeeCoins: 0 },
                            });
                            setMembershipFeeDraft('0');
                            setSettingsSubPage('main');
                          }}
                          className="h-12 flex-1 rounded-xl border border-white/15 bg-white/5 text-sm font-semibold text-white"
                        >
                          Free
                        </button>
                        <button
                          type="submit"
                          className="h-12 flex-1 rounded-xl bg-gradient-to-r from-cyan-400 to-purple-500 text-sm font-bold text-slate-950"
                        >
                          Save Fee
                        </button>
                      </div>
                    </form>
                  )}

                  {settingsSubPage === 'admins' && (
                    <div
                      ref={settingsAdminsRef}
                      className="space-y-3 rounded-2xl border border-violet-100 bg-white shadow-xs dark:border-purple-400/20 dark:bg-[#150F24]/95 p-4"
                    >
                      {/* Co-Owner Unlock Tiers & Slot Overview */}
                      <div className="rounded-xl border border-purple-400/30 bg-[#0D0918] p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-bold text-purple-200">
                            <RoomRoleIcon role="co_owner" size={14} />
                            Room Co-Owners ({roomCoOwnerUids.length}/{maxCoOwnerSlots})
                          </span>
                          <span className="rounded-full border border-purple-400/35 bg-purple-500/15 px-2 py-0.5 font-mono-tabular text-[10px] font-bold text-purple-200">
                            Room Lv.{activeRoom.level}
                          </span>
                        </div>
                        <p className="mt-1 text-[10.5px] text-slate-400">
                          Co-Owners inherit delegated room controls (appoint/remove Admins, mic requests, seat invites, mute/kick, PK &amp; room settings). Only the Room Owner can appoint/remove Co-Owners.
                        </p>
                        <div className="mt-2 grid grid-cols-5 gap-1 text-center text-[9px]">
                          {[
                            { label: 'Lv 0–5', slots: 0, minLv: 0 },
                            { label: 'Lv 6–9', slots: 1, minLv: 6 },
                            { label: 'Lv 10–14', slots: 2, minLv: 10 },
                            { label: 'Lv 15–19', slots: 3, minLv: 15 },
                            { label: 'Lv 20+', slots: 5, minLv: 20 },
                          ].map((tier) => {
                            const unlocked = activeRoom.level >= tier.minLv && tier.slots > 0;
                            return (
                              <div
                                key={tier.label}
                                className={`rounded-lg border px-1 py-1 ${
                                  unlocked
                                    ? 'border-purple-400/50 bg-purple-500/20 text-purple-100'
                                    : 'border-white/10 bg-white/5 text-slate-400'
                                }`}
                              >
                                <div className="font-bold">{tier.label}</div>
                                <div className="font-mono-tabular text-[9.5px] font-black">
                                  {tier.slots === 0 ? 'Locked' : `${tier.slots} Slot${tier.slots > 1 ? 's' : ''}`}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs text-slate-300">
                        <span className="inline-flex items-center gap-1.5 font-bold text-white">
                          <RoomRoleIcon role="admin" size={14} />
                          Room Admins ({activeRoom.adminUids.length}/{getAdminSlotCount(activeRoom.level)})
                        </span>
                        <span className="text-[10px] text-slate-400">
                          Owner (Gold) · Co-Owner (Purple) · Admin (Blue)
                        </span>
                      </div>

                      <div className="space-y-2">
                        {roomParticipantsList.map((p) => {
                          const isRowOwner = p.uid === activeRoom.ownerUid;
                          const isRowCoOwner = roomCoOwnerUids.includes(p.uid);
                          const isRowAdmin = activeRoom.adminUids.includes(p.uid);
                          const rowRole = isRowOwner
                            ? 'owner'
                            : isRowCoOwner
                              ? 'co_owner'
                              : isRowAdmin
                                ? 'admin'
                                : 'member';
                          return (
                            <div
                              key={p.uid}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0D0918] px-3 py-2.5 text-xs"
                            >
                              <div className="flex items-center gap-1.5">
                                <RoomRoleIcon role={rowRole} size={13} />
                                <span className="font-bold" style={getVipNameStyle(p.vipLevel)}>
                                  {p.name}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => openTargetByUid(p.publicId, p.name)}
                                  className="font-mono-tabular text-[11px] text-cyan-300 underline"
                                >
                                  {p.publicId}
                                </button>
                                {isRowOwner && (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-300">
                                    Owner
                                  </span>
                                )}
                                {!isRowOwner && isRowCoOwner && (
                                  <span className="text-[10px] font-bold text-purple-300">Co-Owner</span>
                                )}
                                {!isRowOwner && !isRowCoOwner && isRowAdmin && (
                                  <span className="text-[10px] font-bold text-sky-300">Admin</span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {canManageCoOwners && !isRowOwner && onToggleCoOwner && (
                                  <button
                                    type="button"
                                    disabled={!isRowCoOwner && (maxCoOwnerSlots === 0 || roomCoOwnerUids.length >= maxCoOwnerSlots)}
                                    onClick={() => {
                                      if (!isRowCoOwner && !activeRoom.memberUids.includes(p.uid)) {
                                        notifyAlert('User must join room membership first before becoming Co-Owner.');
                                        return;
                                      }
                                      onToggleCoOwner(activeRoom.id, p.uid, p.name);
                                    }}
                                    title={
                                      !isRowCoOwner && maxCoOwnerSlots === 0
                                        ? 'Co-Owner slots unlock at Room Level 5'
                                        : !isRowCoOwner && !activeRoom.memberUids.includes(p.uid)
                                          ? 'Requires room membership first'
                                          : undefined
                                    }
                                    className={`min-h-[34px] rounded-lg px-2.5 py-1 text-[10.5px] font-bold disabled:opacity-40 ${
                                      isRowCoOwner
                                        ? 'bg-purple-500/25 text-purple-200 border border-purple-400/40'
                                        : 'bg-purple-500/15 text-purple-300 border border-purple-400/25'
                                    }`}
                                  >
                                    {isRowCoOwner ? 'Remove Co-Owner' : 'Make Co-Owner'}
                                  </button>
                                )}
                                {canManageAdmins && !isRowOwner && !isRowCoOwner && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (!isRowAdmin && !activeRoom.memberUids.includes(p.uid)) {
                                        notifyAlert('User must join room membership first before becoming Room Admin.');
                                        return;
                                      }
                                      onToggleAdmin(activeRoom.id, p.uid, p.name);
                                    }}
                                    className={`min-h-[34px] rounded-lg px-2.5 py-1 text-[10.5px] font-bold ${
                                      isRowAdmin
                                        ? 'bg-rose-500/20 text-rose-300'
                                        : 'bg-sky-500/20 text-sky-300'
                                    }`}
                                  >
                                    {isRowAdmin ? 'Remove Admin' : 'Make Admin'}
                                  </button>
                                )}
                                {hasModAuthority && !isRowOwner && !(isRowCoOwner && !canManageCoOwners) && p.seatIndex !== undefined && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => onToggleMuteSeat(p.seatIndex!)}
                                      className="min-h-[34px] rounded-lg bg-white/10 px-2.5 py-1 text-[10.5px] text-white"
                                    >
                                      {p.isMuted ? 'Unmute' : 'Mute'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setKickModalTarget({ uid: p.uid, name: p.name });
                                        setKickKind('15m');
                                        setKickReason('');
                                      }}
                                      className="min-h-[34px] rounded-lg bg-rose-500 px-2.5 py-1 text-[10.5px] font-bold text-white"
                                    >
                                      Kick
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {settingsSubPage === 'blocklist' && (
                    <div className="space-y-4 rounded-2xl border border-violet-100 bg-white shadow-xs dark:border-purple-400/20 dark:bg-[#150F24]/95 p-4">
                      <div>
                        <div className="mb-2 flex items-center justify-between">
                          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                            Kicked Users (Room Scoped)
                          </h4>
                          {roomKicksLoading && (
                            <span className="text-[11px] text-slate-400">Refreshing...</span>
                          )}
                        </div>
                        {roomKicksList.length === 0 ? (
                          <p className="rounded-xl border border-dashed border-violet-200 py-4 text-center text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
                            No active 15-minute or permanent room kicks.
                          </p>
                        ) : (
                          <div className="divide-y divide-violet-100 dark:divide-white/[0.07]">
                            {roomKicksList.map((k) => {
                              const minsLeft = k.expiresAt
                                ? Math.max(1, Math.ceil((Date.parse(k.expiresAt) - Date.now()) / 60_000))
                                : null;
                              return (
                                <div
                                  key={k.id}
                                  className="flex min-h-[54px] items-center justify-between gap-2 py-2.5 text-xs"
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="truncate font-bold text-slate-900 dark:text-white">
                                        {k.targetName}
                                      </span>
                                      <span
                                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                          k.kind === 'permanent'
                                            ? 'bg-rose-500/20 text-rose-400'
                                            : 'bg-amber-500/20 text-amber-400'
                                        }`}
                                      >
                                        {k.kind === 'permanent' ? 'Permanent' : `15m (${minsLeft ?? 15}m left)`}
                                      </span>
                                    </div>
                                    <div className="font-mono-tabular text-[10.5px] text-slate-500 dark:text-slate-400">
                                      ID: {k.targetPublicId || k.targetUid} · by {k.actorName}
                                      {k.reason ? ` · "${k.reason}"` : ''}
                                    </div>
                                  </div>
                                  {hasModAuthority && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          const r = await fetch(
                                            `/api/rooms/${encodeURIComponent(activeRoom.id)}/unkick`,
                                            {
                                              method: 'POST',
                                              credentials: 'include',
                                              headers: {
                                                'Content-Type': 'application/json',
                                                ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
                                              },
                                              body: JSON.stringify({ targetUid: k.targetUid }),
                                            }
                                          );
                                          const d = (await r.json().catch(() => ({}))) as {
                                            ok?: boolean;
                                            kicks?: RoomKickRecord[];
                                          };
                                          if (r.ok && d.ok && Array.isArray(d.kicks)) {
                                            setRoomKicksList(d.kicks);
                                          }
                                        } catch {
                                          notifyAlert('Could not remove room kick.');
                                        }
                                      }}
                                      className="min-h-[34px] shrink-0 rounded-lg bg-emerald-500/20 px-3 text-xs font-bold text-emerald-600 hover:bg-emerald-500/30 dark:text-emerald-300"
                                    >
                                      Unban
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {hasModAuthority && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const targetId = blockUidDraft.trim();
                            if (!targetId) return;
                            if (targetId === activeRoom.ownerUid) {
                              notifyAlert('Cannot block the Room Owner.');
                              return;
                            }
                            const next = Array.from(new Set([...blockedUids, targetId]));
                            onUpdateRoomSettings(activeRoom.id, {
                              roomSettings: { blockedUids: next },
                            });
                            setBlockUidDraft('');
                          }}
                          className="flex gap-2 border-t border-violet-100 pt-3 dark:border-white/10"
                        >
                          <input
                            type="text"
                            value={blockUidDraft}
                            onChange={(e) => setBlockUidDraft(e.target.value)}
                            placeholder="Add User ID to permanent blocklist..."
                            className="h-11 min-w-0 flex-1 rounded-xl border border-purple-400/25 bg-[#0A0712] px-3 font-mono-tabular text-sm text-white focus:border-cyan-400 focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="h-11 rounded-xl bg-rose-500 px-4 text-xs font-bold text-white"
                          >
                            Block
                          </button>
                        </form>
                      )}
                      {blockedUids.length > 0 && (
                        <div className="divide-y divide-violet-100 dark:divide-white/[0.07]">
                          {blockedUids.map((uid) => (
                            <div
                              key={uid}
                              className="flex min-h-[48px] items-center justify-between py-2 text-sm"
                            >
                              <span className="font-mono-tabular text-slate-900 dark:text-white">ID: {uid}</span>
                              {hasModAuthority && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = blockedUids.filter((u) => u !== uid);
                                    onUpdateRoomSettings(activeRoom.id, {
                                      roomSettings: { blockedUids: next },
                                    });
                                  }}
                                  className="min-h-[36px] rounded-lg bg-white/10 px-3 text-xs font-semibold text-cyan-300"
                                >
                                  Unblock
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {settingsSubPage === 'operation-record' && (
                    <div className="rounded-2xl border border-violet-100 bg-white p-4 shadow-xs dark:border-purple-400/20 dark:bg-[#150F24]/95">
                      {operationRecordsLoading && operationRecords.length === 0 ? (
                        <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                          Loading operation records...
                        </p>
                      ) : operationRecords.length === 0 ? (
                        <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                          No room moderation or setting actions recorded yet.
                        </p>
                      ) : (
                        <div className="divide-y divide-violet-100 dark:divide-white/[0.07]">
                          {operationRecords.map((rec) => {
                            const actionLower = (rec.action || '').toLowerCase();
                            const inferredType =
                              rec.actionType ||
                              (actionLower.includes('unban')
                                ? 'unkick'
                                : actionLower.includes('kick')
                                  ? 'kick'
                                  : actionLower.includes('unmute')
                                    ? 'unmute'
                                    : actionLower.includes('mute')
                                      ? 'mute'
                                      : actionLower.includes('lifted up')
                                        ? 'lift_up'
                                        : actionLower.includes('lifted down')
                                          ? 'lift_down'
                                          : actionLower.includes('appointed') || actionLower.includes('removed')
                                            ? 'role'
                                            : 'settings');
                            const typeMeta: Record<string, { label: string; cls: string }> = {
                              kick: {
                                label: 'Kicked',
                                cls: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-300',
                              },
                              unkick: {
                                label: 'Unbanned',
                                cls: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-300',
                              },
                              mute: {
                                label: 'Muted',
                                cls: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-300',
                              },
                              unmute: {
                                label: 'Unmuted',
                                cls: 'border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-400/35 dark:bg-cyan-500/15 dark:text-cyan-300',
                              },
                              lift_up: {
                                label: 'Lifted Up',
                                cls: 'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-400/35 dark:bg-violet-500/15 dark:text-violet-300',
                              },
                              lift_down: {
                                label: 'Lifted Down',
                                cls: 'border-slate-200 bg-slate-100 text-slate-700 dark:border-white/15 dark:bg-white/10 dark:text-slate-300',
                              },
                              role: {
                                label: 'Role',
                                cls: 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-400/35 dark:bg-indigo-500/15 dark:text-indigo-300',
                              },
                              settings: {
                                label: 'Settings',
                                cls: 'border-purple-200 bg-purple-50 text-purple-700 dark:border-purple-400/35 dark:bg-purple-500/15 dark:text-purple-300',
                              },
                            };
                            const badge = typeMeta[inferredType] || typeMeta.settings;
                            return (
                              <div key={rec.id} className="space-y-1.5 py-3 text-xs">
                                <div className="flex items-start justify-between gap-2">
                                  <span
                                    className={`inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${badge.cls}`}
                                  >
                                    {badge.label}
                                  </span>
                                  <span className="font-mono-tabular text-[10px] text-slate-500 dark:text-slate-400">
                                    {new Date(rec.createdAt).toLocaleString()}
                                  </span>
                                </div>
                                <div className="font-semibold text-slate-900 dark:text-white">
                                  {rec.action}
                                </div>
                                {rec.detail && (
                                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                                    Reason: {rec.detail}
                                  </div>
                                )}
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                                  <span>By:</span>
                                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                                    {rec.actorName}
                                  </span>
                                  {rec.actorRole && (
                                    <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-violet-700 dark:bg-purple-500/25 dark:text-purple-200">
                                      {rec.actorRole}
                                    </span>
                                  )}
                                  {rec.actorUid && (
                                    <span className="font-mono-tabular text-[10px] text-slate-400">
                                      (ID {rec.actorUid})
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {settingsSubPage === 'associated-groups' && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const trimmed = associatedGroupDraft.trim().slice(0, 80);
                        onUpdateRoomSettings(activeRoom.id, {
                          roomSettings: { associatedGroupName: trimmed },
                        });
                        setSettingsSubPage('main');
                      }}
                      className="space-y-4 rounded-2xl border border-violet-100 bg-white shadow-xs dark:border-purple-400/20 dark:bg-[#150F24]/95 p-4"
                    >
                      <div>
                        <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                          Associated Club / Group Name
                        </label>
                        <input
                          type="text"
                          maxLength={80}
                          value={associatedGroupDraft}
                          onChange={(e) => setAssociatedGroupDraft(e.target.value)}
                          placeholder="Enter group or clan name..."
                          className="h-12 w-full rounded-xl border border-purple-400/25 bg-[#0A0712] px-3.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        className="h-12 w-full rounded-xl bg-gradient-to-r from-cyan-400 to-purple-500 text-sm font-bold text-slate-950"
                      >
                        Save Associated Group
                      </button>
                    </form>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Online / Members / Contribution Bottom Sheet */}
          {showListenersDrawer && (
            <div className="fixed inset-x-0 bottom-0 z-[60] mx-auto flex max-h-[82%] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border-t border-violet-200 bg-white text-slate-900 shadow-[0_-12px_40px_rgba(15,23,42,0.18)] dark:border-cyan-400/25 dark:bg-[#0D1526] dark:text-white dark:shadow-[0_-12px_40px_rgba(0,0,0,0.75)]">
              {/* Top Handle + Small Clickable Details Strip right above tabs */}
              <div className="flex flex-col items-center pt-2">
                <div className="h-1 w-10 rounded-full bg-slate-300 dark:bg-white/25" />
                <button
                  type="button"
                  onClick={() => setShowContribTip((v) => !v)}
                  className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-3 py-0.5 text-[10px] font-bold text-violet-700 hover:bg-violet-100 dark:border-cyan-400/25 dark:bg-[#132038] dark:text-cyan-200 dark:hover:bg-[#192946]"
                >
                  <span>
                    {sheetTab === 'contribution'
                      ? 'Top Coin Spenders · Tap for details'
                      : sheetTab === 'online'
                        ? `${activeRoom.listenerCount} Online Users · Tap ID for Actions`
                        : `${activeRoom.memberUids.length} Joined Members`}
                  </span>
                  <ChevronUp className={`h-3 w-3 transition-transform ${showContribTip ? 'rotate-180' : ''}`} />
                </button>
              </div>

              {showContribTip && (
                <div className="mx-4 mt-1.5 flex items-center justify-between rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-100">
                  <span>
                    Shows total Coins spent on gifts &amp; packs in {activeRoom.title}. Tap any user row to view profile or manage.
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowContribTip(false)}
                    className="ml-2 text-amber-700 dark:text-amber-300"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Sheet Tabs: Online | Members | Contribution */}
              <div className="mt-2 flex items-center justify-between border-b border-violet-100 px-4 dark:border-white/10">
                <div className="flex flex-1 items-center justify-around">
                  {(
                    [
                      { id: 'online', label: `Online ${activeRoom.listenerCount}` },
                      { id: 'members', label: `Members ${activeRoom.memberUids.length}` },
                      { id: 'contribution', label: 'Contribution' },
                    ] as const
                  ).map((t) => {
                    const active = sheetTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSheetTab(t.id)}
                        className={`relative pb-2.5 text-xs font-bold transition-colors ${
                          active
                            ? 'text-violet-700 dark:text-white'
                            : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                        }`}
                      >
                        {t.label}
                        {active && (
                          <span className="absolute right-2 bottom-0 left-2 h-0.5 rounded-full bg-violet-600 dark:bg-cyan-400" />
                        )}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => setShowListenersDrawer(false)}
                  aria-label="Close Sheet"
                  className="mb-1 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* TAB: CONTRIBUTION (Daily / Weekly / Total + Coins Spent per user) */}
              {sheetTab === 'contribution' && (
                <>
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      {(['Daily', 'Weekly', 'Total'] as const).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setContribPeriod(p)}
                          className={`rounded-full px-3.5 py-1 text-[11px] font-bold transition-colors ${
                            contribPeriod === p
                              ? 'border border-violet-300 bg-violet-100 text-violet-700 dark:border-cyan-400/35 dark:bg-cyan-500/20 dark:text-cyan-300'
                              : 'bg-slate-100 text-slate-600 hover:text-slate-900 dark:bg-[#132038] dark:text-slate-400 dark:hover:text-white'
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowContribTip((v) => !v)}
                      aria-label="Contribution Help"
                      className="text-slate-400 hover:text-violet-600 dark:hover:text-cyan-300"
                    >
                      <HelpCircle className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="zayro-scroll flex-1 space-y-1 overflow-y-auto px-4 pb-3">
                    {contributorRows.map((row, idx) => {
                      const rank = idx + 1;
                      return (
                        <div
                          key={row.uid}
                          onClick={() => openTargetByUid(row.uid, row.name)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') openTargetByUid(row.uid, row.name);
                          }}
                          className="flex cursor-pointer items-center justify-between rounded-2xl px-2 py-2 hover:bg-violet-50/80 dark:hover:bg-[#132038]"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div className="flex w-6 shrink-0 items-center justify-center">
                              {rank === 1 ? (
                                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-100 font-mono-tabular text-[11px] font-black text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                                  👑1
                                </span>
                              ) : rank === 2 ? (
                                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-200 font-mono-tabular text-[11px] font-black text-slate-700 dark:bg-slate-400/20 dark:text-slate-200">
                                  👑2
                                </span>
                              ) : rank === 3 ? (
                                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-100 font-mono-tabular text-[11px] font-black text-orange-700 dark:bg-orange-500/20 dark:text-orange-300">
                                  👑3
                                </span>
                              ) : (
                                <span className="font-mono-tabular text-xs font-bold text-slate-400">
                                  {rank}
                                </span>
                              )}
                            </div>

                            <AvatarArt avatar={row.avatar} size={36} />

                            <div className="min-w-0">
                              <div className="flex items-center gap-1">
                                <span
                                  className="truncate text-xs font-extrabold text-slate-900 dark:text-white"
                                  style={
                                    row.vipLevel >= 12 ? getVipNameStyle(row.vipLevel) : undefined
                                  }
                                >
                                  {row.name}
                                </span>
                                  <StaffRoleBadge
                                    role={row.avatar.accountRole}
                                    isOfficialAdmin={Boolean(row.avatar.isOfficialAdmin)}
                                    size="xs"
                                  />
                                  <VipBadgeArt level={row.vipLevel} size={15} />
                                  <CharmBadgeArt level={row.charmLevel} size={14} />
                                </div>
                                <div className="font-mono-tabular text-[9.5px] text-slate-500 dark:text-slate-400">
                                  {row.uid}
                                </div>
                              </div>
                            </div>

                            <div className="shrink-0 text-right">
                              <div className="inline-flex items-center gap-1 font-mono-tabular text-xs font-black text-amber-600 dark:text-amber-300">
                                <ZayroCoinArt size={13} />
                                <span>{row.coinsSpent.toLocaleString()}</span>
                              </div>
                              <div className="text-[9.5px] font-semibold text-slate-400">
                                Coins Spent
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Sticky Current User Footer */}
                    <div className="flex items-center justify-between border-t border-violet-100 bg-violet-50/70 px-4 py-2.5 dark:border-white/10 dark:bg-[#0A101D]">
                      <div className="flex items-center gap-2.5">
                        <span className="w-6 text-center font-mono-tabular text-xs font-black text-slate-500 dark:text-slate-400">
                          {userContribIndex >= 0 ? `#${userContribIndex + 1}` : '-'}
                        </span>
                        {userContribRow && <AvatarArt avatar={userContribRow.avatar} size={34} />}
                        <div>
                          <div className="flex items-center gap-1">
                            <span
                              className="text-xs font-extrabold text-slate-900 dark:text-white"
                              style={vipLevel >= 12 ? getVipNameStyle(vipLevel) : undefined}
                            >
                              {userName}
                            </span>
                            <StaffRoleBadge role={userRole} isOfficialAdmin={isAppAdmin} size="xs" />
                            {vipLevel > 0 && (
                              <button
                                type="button"
                                onClick={() => onOpenVipModal?.()}
                                className="transition-transform hover:scale-105"
                                title="View VIP Privileges"
                              >
                                <VipBadgeArt level={vipLevel} size={14} />
                              </button>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400">Your {contribPeriod} Spend</div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="inline-flex items-center gap-1 font-mono-tabular text-xs font-black text-amber-300">
                          <ZayroCoinArt size={13} />
                          <span>{(userContribRow?.coinsSpent ?? 0).toLocaleString()}</span>
                        </div>
                        <div className="text-[9.5px] font-semibold text-slate-400">Coins Spent</div>
                      </div>
                    </div>
                  </>
                )}

                {/* TAB: ONLINE USERS (All Online Room Participants: Seated + Audience, Smooth Scroll, ... Admin Menu) */}
                {sheetTab === 'online' && (() => {
                  const onlineCombined: Array<{
                    uid: string;
                    publicId: string;
                    name: string;
                    photoUrl?: string | null;
                    vipLevel: number;
                    charm: number;
                    isMuted: boolean;
                    isOfficialAdmin?: boolean;
                    accountRole?: AccountRole;
                    roomRole?: RoomHierarchyRole;
                    customTitle?: UserCustomTitle | null;
                    seatIndex: number | null;
                    listenerRef?: RoomListener;
                  }> = [];
                  const seenUids = new Set<string>();
                  for (const s of activeRoom.seats) {
                    if (!s.occupant) continue;
                    const key = s.occupant.publicId || s.occupant.uid;
                    if (seenUids.has(key)) continue;
                    seenUids.add(key);
                    onlineCombined.push({
                      uid: s.occupant.uid,
                      publicId: key,
                      name: s.occupant.name,
                      photoUrl: s.occupant.photoUrl ?? null,
                      vipLevel: s.vipLevel ?? 0,
                      charm: s.charmValue ?? 0,
                      isMuted: s.isMuted,
                      isOfficialAdmin: s.occupant.isOfficialAdmin,
                      accountRole: s.occupant.accountRole,
                      roomRole: s.roomRole,
                      customTitle: s.occupant.customTitle ?? null,
                      seatIndex: s.seatIndex,
                    });
                  }
                  for (const lis of activeRoom.listeners) {
                    if (seenUids.has(lis.uid)) continue;
                    seenUids.add(lis.uid);
                    onlineCombined.push({
                      uid: lis.uid,
                      publicId: lis.uid,
                      name: lis.name,
                      photoUrl: lis.photoUrl ?? null,
                      vipLevel: lis.vipLevel,
                      charm: lis.charm,
                      isMuted: Boolean(lis.isMuted),
                      isOfficialAdmin: lis.isOfficialAdmin,
                      accountRole: lis.accountRole,
                      roomRole: lis.roomRole,
                      customTitle: lis.customTitle ?? null,
                      seatIndex: null,
                      listenerRef: lis,
                    });
                  }
                  return (
                    <div className="zayro-scroll flex-1 space-y-2 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {onlineCombined.length} online in room
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setShowListenersDrawer(false);
                            setShowInviteFriendsModal(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-3 py-1.5 text-[11px] font-bold text-cyan-700 hover:bg-cyan-500/25 dark:text-cyan-200"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          <span>Invite Friends</span>
                        </button>
                      </div>
                      {onlineCombined.length === 0 ? (
                        <p className="py-6 text-center text-xs text-slate-400">
                          No active users online in this room.
                        </p>
                      ) : (
                        onlineCombined.map((u) => {
                          const resolvedRole = resolveRoomRoleForUid(
                            activeRoom,
                            u.uid,
                            u.publicId,
                            u.roomRole
                          );
                          const isTargetOwner =
                            u.uid === activeRoom.ownerUid || u.publicId === activeRoom.ownerUid;
                          const isTargetCoOwner =
                            roomCoOwnerUids.includes(u.uid) || roomCoOwnerUids.includes(u.publicId);
                          const isTargetAdmin =
                            activeRoom.adminUids.includes(u.uid) || activeRoom.adminUids.includes(u.publicId);
                          const isTargetMember =
                            activeRoom.memberUids.includes(u.uid) || activeRoom.memberUids.includes(u.publicId);
                          const isSelfRow = u.uid === userUid || u.publicId === userUid;
                          const canModThisUser = canModerateRoomTargetUi(
                            u.uid,
                            u.publicId,
                            u.accountRole
                          );
                          const showThreeDotMenu =
                            !isSelfRow &&
                            ((canManageAdmins && !isTargetOwner && !isTargetCoOwner) || canModThisUser);
                          const isMenuOpen = onlineMemberMenuUid === u.publicId;

                          return (
                            <div
                              key={u.publicId}
                              className="rounded-2xl border border-violet-100 bg-slate-50 px-3 py-2.5 text-xs dark:border-white/10 dark:bg-[#132038]"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => openTargetByUid(u.publicId, u.name)}
                                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                                >
                                  {u.photoUrl ? (
                                    <img
                                      src={u.photoUrl}
                                      alt={u.name}
                                      className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-white/15"
                                    />
                                  ) : (
                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-500/20 text-xs font-black text-violet-300">
                                      {u.name.slice(0, 1).toUpperCase()}
                                    </div>
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-1">
                                      <RoomRoleIcon role={resolvedRole} size={13} />
                                      <span
                                        className="truncate font-bold text-slate-900 dark:text-white"
                                        style={u.vipLevel >= 12 ? getVipNameStyle(u.vipLevel) : undefined}
                                      >
                                        {u.name}
                                      </span>
                                      <StaffRoleBadge
                                        role={u.accountRole}
                                        isOfficialAdmin={Boolean(u.isOfficialAdmin)}
                                        size="xs"
                                      />
                                      {u.vipLevel >= 1 && <VipBadgeArt level={u.vipLevel} size={15} />}
                                    </div>
                                    <div className="mt-0.5 flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                                      <span className="font-mono-tabular">ID {u.publicId}</span>
                                      <span>·</span>
                                      <span
                                        className={
                                          u.seatIndex !== null
                                            ? 'font-bold text-emerald-600 dark:text-emerald-300'
                                            : 'text-slate-400'
                                        }
                                      >
                                        {u.seatIndex !== null ? `Seat ${u.seatIndex + 1}` : 'Audience'}
                                      </span>
                                    </div>
                                  </div>
                                </button>

                                <div className="flex shrink-0 items-center gap-1.5">
                                  {!isSelfRow && (
                                    <button
                                      type="button"
                                      onClick={() => onAddFriendByUid(u.publicId)}
                                      className="inline-flex h-8 items-center gap-1 rounded-xl border border-violet-200 bg-violet-100 px-2.5 text-[11px] font-extrabold text-violet-800 hover:bg-violet-200 dark:border-cyan-400/35 dark:bg-cyan-500/15 dark:text-cyan-100 dark:hover:bg-cyan-500/25"
                                    >
                                      <UserPlus className="h-3.5 w-3.5" />
                                      <span className="hidden xs:inline">Add</span>
                                    </button>
                                  )}
                                  {showThreeDotMenu && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setOnlineMemberMenuUid((prev) =>
                                          prev === u.publicId ? null : u.publicId
                                        )
                                      }
                                      aria-label={`Manage ${u.name}`}
                                      className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-white/15 dark:bg-[#1B2B4B] dark:text-slate-200 dark:hover:bg-[#23375E]"
                                    >
                                      <MoreHorizontal className="h-4 w-4" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              {isMenuOpen && showThreeDotMenu && (
                                <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-200/80 pt-2 dark:border-white/10">
                                  {canManageAdmins && !isTargetOwner && !isTargetCoOwner && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (!isTargetAdmin && !isTargetMember) {
                                          notifyAlert(
                                            'User must join room membership first before becoming Room Admin.'
                                          );
                                          return;
                                        }
                                        onToggleAdmin(activeRoom.id, u.publicId, u.name);
                                        setOnlineMemberMenuUid(null);
                                      }}
                                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                                        isTargetAdmin
                                          ? 'border border-rose-400/40 bg-rose-500/15 text-rose-300'
                                          : isTargetMember
                                            ? 'border border-sky-400/45 bg-sky-500/20 text-sky-200'
                                            : 'border border-white/15 bg-white/5 text-slate-400'
                                      }`}
                                    >
                                      <RoomRoleIcon role="admin" size={12} />
                                      <span>
                                        {isTargetAdmin
                                          ? 'Remove Admin'
                                          : isTargetMember
                                            ? 'Make Admin'
                                            : 'Join Room Required'}
                                      </span>
                                    </button>
                                  )}
                                  {canModThisUser && u.seatIndex !== null && u.seatIndex > 0 && onToggleLiftUser && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onToggleLiftUser(activeRoom.id, u.publicId, true);
                                        setOnlineMemberMenuUid(null);
                                      }}
                                      className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1.5 text-[11px] font-bold text-slate-950"
                                    >
                                      <ArrowUpCircle className="h-3 w-3" />
                                      <span>Lift Up</span>
                                    </button>
                                  )}
                                  {canModThisUser && u.seatIndex === null && u.listenerRef && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onLiftUserToSeat(activeRoom.id, u.listenerRef!);
                                        setOnlineMemberMenuUid(null);
                                      }}
                                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-[11px] font-bold text-slate-950"
                                    >
                                      <Armchair className="h-3 w-3" />
                                      <span>Invite to Seat</span>
                                    </button>
                                  )}
                                  {canModThisUser && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (u.seatIndex !== null) {
                                            onToggleMuteSeat(u.seatIndex);
                                          } else {
                                            onToggleMuteByUid(activeRoom.id, u.publicId);
                                          }
                                          setOnlineMemberMenuUid(null);
                                        }}
                                        className="rounded-lg bg-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-800 dark:bg-[#192946] dark:text-slate-100"
                                      >
                                        {u.isMuted ? 'Unmute' : 'Mute'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setKickModalTarget({ uid: u.publicId, name: u.name });
                                          setKickKind('15m');
                                          setKickReason('');
                                          setOnlineMemberMenuUid(null);
                                        }}
                                        className="rounded-lg bg-rose-500 px-2.5 py-1.5 text-[11px] font-bold text-white"
                                      >
                                        Kick
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  );
                })()}

              {/* TAB: MEMBERS (Sorted Owner -> Co-Owner -> Admin -> Member + Online Status) */}
              {sheetTab === 'members' && (
                <div className="zayro-scroll flex-1 space-y-2 overflow-y-auto p-4">
                  {roomMembersLoading && roomMembersList.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400">
                      Loading room members...
                    </div>
                  ) : roomMembersList.length > 0 ? (
                    roomMembersList.map((m) => (
                      <div
                        key={m.uid}
                        onClick={() => openTargetByUid(m.publicId || m.uid, m.name)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') openTargetByUid(m.publicId || m.uid, m.name);
                        }}
                        className="flex cursor-pointer items-center justify-between rounded-2xl border border-violet-100 bg-slate-50 px-3 py-2 text-xs hover:bg-violet-50/70 dark:border-white/10 dark:bg-[#132038] dark:hover:bg-[#192946]"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                              m.online
                                ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.75)]'
                                : 'bg-slate-400 dark:bg-slate-500'
                            }`}
                            title={m.online ? 'Online' : 'Offline'}
                          />
                          {m.photoUrl ? (
                            <img
                              src={m.photoUrl}
                              alt={m.name}
                              className="h-8 w-8 shrink-0 rounded-full object-cover"
                            />
                          ) : (
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-500/20 text-[11px] font-bold text-violet-300">
                              {m.name.slice(0, 1).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <RoomRoleIcon role={m.roomRole} size={13} />
                              <span
                                className="truncate font-bold text-slate-900 dark:text-white"
                                style={m.vipLevel >= 12 ? getVipNameStyle(m.vipLevel) : undefined}
                              >
                                {m.name}
                              </span>
                              <VipBadgeArt level={m.vipLevel} size={14} />
                            </div>
                            <div className="font-mono-tabular text-[10px] text-slate-500 dark:text-slate-400">
                              ID {m.publicId || m.uid} · {m.online ? 'Online' : 'Offline'}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            m.roomRole === 'owner'
                              ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300'
                              : m.roomRole === 'co_owner'
                                ? 'bg-purple-500/20 text-purple-600 dark:text-purple-300'
                                : m.roomRole === 'admin'
                                  ? 'bg-sky-500/20 text-sky-600 dark:text-sky-300'
                                  : 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-200'
                          }`}
                        >
                          {m.roomRole === 'owner'
                            ? 'Owner'
                            : m.roomRole === 'co_owner'
                              ? 'Co-Owner'
                              : m.roomRole === 'admin'
                                ? 'Admin'
                                : 'Member'}
                        </span>
                      </div>
                    ))
                  ) : (
                    activeRoom.memberUids.map((uid) => {
                      const seatOccupant = activeRoom.seats.find((s) => s.occupant?.uid === uid)?.occupant;
                      const listenerRec = activeRoom.listeners.find((l) => l.uid === uid);
                      const isOnlineNow = Boolean(seatOccupant || listenerRec);
                      const memberName =
                        uid === userUid
                          ? userName
                          : seatOccupant?.name ?? listenerRec?.name ?? `Member ${uid.slice(-4)}`;
                      const memberRole = resolveRoomRoleForUid(activeRoom, uid);
                      return (
                        <div
                          key={uid}
                          className="flex items-center justify-between rounded-2xl border border-violet-100 bg-slate-50 px-3 py-2 text-xs dark:border-white/10 dark:bg-[#132038]"
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                isOnlineNow ? 'bg-emerald-500' : 'bg-slate-400'
                              }`}
                            />
                            <RoomRoleIcon role={memberRole} size={13} />
                            <span className="font-bold text-slate-900 dark:text-white">{memberName}</span>
                            <span className="font-mono-tabular text-[10.5px] text-slate-500 dark:text-slate-400">
                              {uid}
                            </span>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              memberRole === 'owner'
                                ? 'bg-amber-500/20 text-amber-300'
                                : memberRole === 'co_owner'
                                  ? 'bg-purple-500/20 text-purple-300'
                                  : memberRole === 'admin'
                                    ? 'bg-sky-500/20 text-sky-300'
                                    : 'bg-cyan-500/20 text-cyan-200'
                            }`}
                          >
                            {memberRole === 'owner'
                              ? 'Owner'
                              : memberRole === 'co_owner'
                                ? 'Co-Owner'
                                : memberRole === 'admin'
                                  ? 'Admin'
                                  : 'Member'}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          )}

          {/* Room EXP & Levels Overlay Drawer (Lv.1–30 Cumulative EXP) */}
          {showRoomLevelsDrawer && (() => {
            const levelRows =
              roomLevelConfigs.length > 0
                ? roomLevelConfigs
                : ROOM_LEVEL_INFO.map((rl) => ({
                    level: rl.level,
                    requiredExp: rl.requiredExp,
                    seats: rl.seats,
                    adminSlots: rl.adminSlots,
                    bgSlots: rl.bgSlots,
                    coOwnerSlots: rl.coOwnerSlots,
                    tier: rl.tier,
                    title: rl.title,
                  }));
            const currentRow = levelRows.find((r) => r.level === activeRoom.level) ?? levelRows[0];
            const nextRow = levelRows.find((r) => r.level === activeRoom.level + 1) ?? null;
            const prevExp = currentRow?.requiredExp ?? 0;
            const targetExp = nextRow?.requiredExp ?? prevExp;
            const expPct = !nextRow
              ? 100
              : Math.max(
                  0,
                  Math.min(100, Math.round(((activeRoom.xp - prevExp) / Math.max(1, targetExp - prevExp)) * 100))
                );
            return (
              <div className="zayro-scroll fixed inset-x-2.5 top-14 z-[60] mx-auto max-h-[80%] max-w-xl space-y-3 overflow-y-auto rounded-2xl border border-violet-200 bg-white/98 p-3.5 text-slate-900 shadow-2xl backdrop-blur-md dark:border-amber-400/25 dark:bg-[#0A101D]/95 dark:text-white">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <RoomLevelBadgeArt level={activeRoom.level} size={36} />
                    <div>
                      <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                        Room Level {activeRoom.level}/30 ({currentRow?.title || activeLevelInfo?.title})
                      </h3>
                      <p className="font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
                        EXP: {formatCompactNumber(activeRoom.xp)}
                        {nextRow ? ` / ${formatCompactNumber(nextRow.requiredExp)}` : ' (MAX)'} ·{' '}
                        20 Coins = 1 Room EXP
                      </p>
                      <p className="mt-0.5 font-mono-tabular text-[11px] font-bold text-violet-700 dark:text-cyan-300">
                        Seats: {currentRow?.seats ?? 10} · Admins: {currentRow?.adminSlots ?? getAdminSlotCount(activeRoom.level)} · Co-Owners: {currentRow?.coOwnerSlots ?? 0} · BGs: {currentRow?.bgSlots ?? 2} · Tier {currentRow?.tier ?? 1}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowRoomLevelsDrawer(false)}
                    className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-violet-100 dark:border-white/15 dark:bg-transparent dark:text-slate-300 dark:hover:text-white"
                  >
                    Close
                  </button>
                </div>

                {/* Cumulative EXP Progress Bar */}
                <div className="rounded-xl border border-amber-400/25 bg-[#0D1526] p-2.5">
                  <div className="mb-1 flex items-center justify-between font-mono-tabular text-[11px] text-amber-200">
                    <span>Cumulative EXP (Never Deducted)</span>
                    <span>{expPct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 via-yellow-300 to-cyan-400 transition-all"
                      style={{ width: `${expPct}%` }}
                    />
                  </div>
                </div>

                {/* Exclusive Room Level Milestone Perks */}
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                  {[
                    { lv: 7, label: 'Photo BG' },
                    { lv: 13, label: 'GIF BG' },
                    { lv: 15, label: 'Video Player' },
                    { lv: 20, label: 'Animated Seats' },
                    { lv: 30, label: 'Custom Room ID' },
                  ].map((m) => {
                    const unlocked = activeRoom.level >= m.lv;
                    return (
                      <div
                        key={m.lv}
                        className={`rounded-lg border px-2 py-1.5 text-center text-[10px] font-bold ${
                          unlocked
                            ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                            : 'border-white/10 bg-white/5 text-slate-400'
                        }`}
                      >
                        <div>Lv.{m.lv}</div>
                        <div className="truncate">{m.label}</div>
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {roomTasks.map((rt) => (
                    <div
                      key={rt.id}
                      className="flex items-center justify-between rounded-xl border border-violet-100 bg-violet-50/60 p-3 text-xs dark:border-white/10 dark:bg-[#0D1526]"
                    >
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">{rt.title}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">{rt.rule}</div>
                      </div>
                      <button
                        type="button"
                        disabled={rt.claimed}
                        onClick={() => onClaimRoomTask(rt.id)}
                        className="rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-white/10 dark:disabled:text-slate-400"
                      >
                        {rt.claimed
                          ? 'Claimed'
                          : `+${vipLevel > 1 && rt.vipDouble ? rt.rewardExp * 2 : rt.rewardExp} EXP`}
                      </button>
                    </div>
                  ))}
                </div>

                {roomHighLevelBenefits.length > 0 && (
                  <div className="space-y-2 rounded-xl border border-violet-200 bg-violet-50/70 p-3 dark:border-purple-400/25 dark:bg-[#120D24]">
                    <div className="text-xs font-extrabold text-violet-800 dark:text-purple-200">
                      High-Level Room Benefits (Lv.21 – Lv.30)
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {roomHighLevelBenefits.map((b) => (
                        <div
                          key={b.level}
                          className={`flex items-start gap-2 rounded-lg border p-2 text-[11px] ${
                            activeRoom.level >= b.level
                              ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-400/35 dark:bg-emerald-500/10'
                              : 'border-violet-200/80 bg-white dark:border-white/10 dark:bg-black/25'
                          }`}
                        >
                          <RoomLevelBadgeArt level={b.level} size={24} />
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white">
                              Lv.{b.level} · {b.title}
                            </div>
                            <div className="text-[10px] text-slate-600 dark:text-slate-300">{b.unlockSummary}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="zayro-scroll max-h-56 overflow-y-auto rounded-xl border border-violet-200/80 dark:border-white/10">
                  <table className="w-full text-left font-mono-tabular text-[10.5px]">
                    <thead className="sticky top-0 bg-violet-50 text-slate-600 dark:bg-[#0D1526] dark:text-slate-400">
                      <tr>
                        <th className="px-2 py-1.5">Lv</th>
                        <th className="px-2 py-1.5">EXP</th>
                        <th className="px-2 py-1.5">Seats</th>
                        <th className="px-2 py-1.5">Admin</th>
                        <th className="px-2 py-1.5">BG</th>
                        <th className="px-2 py-1.5">Co-Own</th>
                        <th className="px-2 py-1.5">Tier</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-violet-100 text-slate-700 dark:divide-white/5 dark:text-slate-300">
                      {levelRows.map((rl) => (
                        <tr
                          key={rl.level}
                          className={rl.level === activeRoom.level ? 'bg-amber-500/15' : undefined}
                        >
                          <td className="flex items-center gap-1 px-2 py-1.5 font-bold text-slate-900 dark:text-white">
                            <RoomLevelBadgeArt level={rl.level} size={16} />
                            <span>{rl.level}</span>
                          </td>
                          <td className="px-2 py-1.5 font-semibold text-amber-600 dark:text-amber-300">
                            {formatCompactNumber(rl.requiredExp)}
                          </td>
                          <td className="px-2 py-1.5">{rl.seats}</td>
                          <td className="px-2 py-1.5 font-semibold text-emerald-600 dark:text-emerald-300">{rl.adminSlots}</td>
                          <td className="px-2 py-1.5">{rl.bgSlots}</td>
                          <td className="px-2 py-1.5 text-purple-300">{rl.coOwnerSlots}</td>
                          <td className="px-2 py-1.5 text-cyan-300">T{rl.tier}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {/* CLOSED ROOM INSIDE STAGE OVERLAY (Matches Reference: Padlock + "This VR is closed" + listening pill) */}
          {isClosedRoom ? (
            <div className="mt-2 flex flex-col items-center">
              <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-[#0A0A12]/72 px-6 py-7 text-center shadow-2xl backdrop-blur-md">
                <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-full border border-purple-400/25 bg-purple-500/20 text-purple-300 shadow-inner">
                  <Lock className="h-5 w-5" />
                </div>
                <h3 className="font-display text-base font-extrabold text-white">
                  This VR is closed
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">
                  The owner, co-owners and admins are offline or not in this VR. Seats open when one of them is here.
                </p>
                {onReopenRoom && (activeRoom.isOfficial ? isAppAdmin : hasModAuthority) && (
                  <button
                    type="button"
                    disabled={reopeningRoom}
                    onClick={async () => {
                      setReopeningRoom(true);
                      try {
                        await onReopenRoom(activeRoom.id);
                      } finally {
                        setReopeningRoom(false);
                      }
                    }}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-4 py-1.5 text-[11px] font-extrabold text-slate-950 shadow hover:bg-emerald-400 disabled:opacity-60"
                  >
                    <Power className="h-3.5 w-3.5" />
                    <span>{reopeningRoom ? 'Reopening...' : 'Open VR'}</span>
                  </button>
                )}
              </div>

              <div className="mt-2.5 flex w-full max-w-sm items-center justify-between gap-2">
                <div className="mx-auto inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/55 px-3 py-1 text-[11px] font-semibold text-slate-200">
                  <Users className="h-3.5 w-3.5 text-slate-400" />
                  <span>{activeRoom.listenerCount} listening</span>
                </div>
              </div>

              <div className="mt-2 flex w-full max-w-sm items-center justify-end">
                <div className="inline-flex items-center gap-2 rounded-full border border-purple-400/25 bg-[#120E20]/80 px-3 py-1 text-[11px] text-slate-300 backdrop-blur-sm">
                  <Music className="h-3.5 w-3.5 text-purple-300" />
                  <span className="max-w-[140px] truncate">
                    {roomVideoSync?.title || 'No song'}
                  </span>
                </div>
              </div>
            </div>
          ) : isVideoRoom ? (
            <div className="mt-1.5 space-y-2 rounded-3xl border border-cyan-400/30 bg-[#0B1426]/90 p-3 backdrop-blur-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-cyan-200">
                  <Tv className="h-4 w-4 text-cyan-300" />
                  <span>
                    Video Theater {roomVideoSync?.title ? `· ${roomVideoSync.title}` : ''}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {hasModAuthority &&
                    (activeRoom.level >= 15 || isAppAdmin ? (
                      <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-purple-400/40 bg-purple-500/20 px-2.5 py-1 text-[10px] font-bold text-purple-200 hover:bg-purple-500/30">
                        <Film className="h-3 w-3" />
                        <span>{uploadingRoomVideo ? 'Uploading...' : 'Upload Video (Sync)'}</span>
                        <input
                          type="file"
                          accept="video/mp4,video/webm,video/quicktime"
                          disabled={uploadingRoomVideo}
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            setUploadingRoomVideo(true);
                            setUploadProgressPct(10);
                            try {
                              const uploadedUrl = await uploadVideoAsset(file, {
                                authToken,
                                maxBytes: 10 * 1024 * 1024,
                                onProgress: (pct) => setUploadProgressPct(pct),
                              });
                              if (localVideoObjectUrl) URL.revokeObjectURL(localVideoObjectUrl);
                              localVideoObjectUrlRef.current = null;
                              setLocalVideoObjectUrl(null);
                              setLocalVideoTitle(file.name);
                              setVideoPlayerMinimized(false);
                              onSyncVideoRoom?.({
                                sourceType: 'uploaded',
                                mediaUrl: uploadedUrl,
                                youtubeUrl: '',
                                playing: true,
                                currentTimeSec: 0,
                                title: file.name,
                              });
                            } catch (err) {
                              notifyAlert(err instanceof Error ? err.message : 'Video upload failed.');
                            } finally {
                              setUploadingRoomVideo(false);
                              setUploadProgressPct(null);
                            }
                          }}
                        />
                      </label>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          notifyAlert('Synced Room Video Player upload unlocks at Room Level 15.')
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] font-bold text-slate-400"
                        title="Unlocks at Room Level 15"
                      >
                        <Lock className="h-3 w-3 text-amber-300" />
                        <span>Video Upload (Lv.15)</span>
                      </button>
                    ))}
                  {/* Compact 3-line Playlist Button (inside Video Theater header) */}
                  <button
                    type="button"
                    onClick={() => setShowVideoPlaylistDrawer(true)}
                    aria-label="Open playlist"
                    title="YouTube Search & Playlist"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/30"
                  >
                    <span className="flex flex-col gap-[3px]">
                      <span className="block h-[1.5px] w-3.5 rounded-full bg-current" />
                      <span className="block h-[1.5px] w-3.5 rounded-full bg-current" />
                      <span className="block h-[1.5px] w-3.5 rounded-full bg-current" />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVideoPlayerMinimized((v) => !v)}
                    className="rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-[10px] font-bold text-slate-200 hover:bg-white/20"
                  >
                    {videoPlayerMinimized ? 'Expand' : 'Minimize'}
                  </button>
                  {(isAppAdmin || activeRoom.ownerUid === userUid || (activeRoom.adminUids ?? []).includes(userUid)) &&
                    (roomVideoSync?.mediaUrl || roomVideoSync?.youtubeUrl || localVideoObjectUrl) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (localVideoObjectUrl) URL.revokeObjectURL(localVideoObjectUrl);
                          localVideoObjectUrlRef.current = null;
                          setLocalVideoObjectUrl(null);
                          onSyncVideoRoom?.({
                            sourceType: 'youtube',
                            youtubeUrl: '',
                            mediaUrl: '',
                            playing: false,
                            currentTimeSec: 0,
                            title: '',
                          });
                        }}
                        className="rounded-lg border border-rose-400/35 bg-rose-500/20 px-2 py-1 text-[10px] font-bold text-rose-200 hover:bg-rose-500/30"
                      >
                        Close
                      </button>
                    )}
                </div>
              </div>

              {!videoPlayerMinimized && (
                <>
                  {roomVideoSync?.sourceType === 'uploaded' && roomVideoSync.mediaUrl ? (
                    <div className="overflow-hidden rounded-2xl border border-cyan-400/30 bg-black">
                      <video
                        ref={syncedVideoRef}
                        src={resolveAssetUrl(roomVideoSync.mediaUrl)}
                        controls={hasModAuthority}
                        autoPlay={roomVideoSync.playing}
                        playsInline
                        onPlay={(e) => {
                          if (!hasModAuthority) return;
                          onSyncVideoRoom?.({
                            sourceType: 'uploaded',
                            mediaUrl: roomVideoSync.mediaUrl,
                            youtubeUrl: '',
                            playing: true,
                            currentTimeSec: Math.round(e.currentTarget.currentTime),
                            title: roomVideoSync.title,
                          });
                        }}
                        onPause={(e) => {
                          if (!hasModAuthority) return;
                          onSyncVideoRoom?.({
                            sourceType: 'uploaded',
                            mediaUrl: roomVideoSync.mediaUrl,
                            youtubeUrl: '',
                            playing: false,
                            currentTimeSec: Math.round(e.currentTarget.currentTime),
                            title: roomVideoSync.title,
                          });
                        }}
                        onSeeked={(e) => {
                          if (!hasModAuthority) return;
                          onSyncVideoRoom?.({
                            sourceType: 'uploaded',
                            mediaUrl: roomVideoSync.mediaUrl,
                            youtubeUrl: '',
                            playing: !e.currentTarget.paused,
                            currentTimeSec: Math.round(e.currentTarget.currentTime),
                            title: roomVideoSync.title,
                          });
                        }}
                        className="aspect-video max-h-44 w-full object-contain"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#0B1224] px-2.5 py-1.5 text-[10px] text-slate-300">
                        <span className="truncate font-semibold text-cyan-200">
                          Synced Video · {roomVideoSync.title || 'Room Video'}
                        </span>
                        <div className="flex items-center gap-3">
                          <label className="flex items-center gap-1">
                            <span>Video</span>
                            <input
                              type="range"
                              min={0}
                              max={1}
                              step={0.05}
                              value={roomVideoVolume}
                              onChange={(e) => setRoomVideoVolume(Number(e.target.value))}
                              className="w-16 accent-cyan-400"
                            />
                          </label>
                          {onChangeVoiceSpeakerVolume && (
                            <label className="flex items-center gap-1">
                              <span>Voice</span>
                              <input
                                type="range"
                                min={0}
                                max={1}
                                step={0.05}
                                value={voiceSpeakerVolume}
                                onChange={(e) => onChangeVoiceSpeakerVolume(Number(e.target.value))}
                                className="w-16 accent-amber-400"
                              />
                            </label>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : localVideoObjectUrl ? (
                    <div className="overflow-hidden rounded-2xl border border-white/15 bg-black">
                      <video
                        src={localVideoObjectUrl}
                        controls
                        autoPlay
                        playsInline
                        className="aspect-video max-h-40 w-full object-contain"
                      />
                      <div className="px-2.5 py-1 text-[10px] text-slate-300">
                        Playing local file: {localVideoTitle}
                      </div>
                    </div>
                  ) : extractYoutubeEmbedUrl(roomVideoSync?.youtubeUrl) ? (
                    <div className="relative overflow-hidden rounded-2xl border border-cyan-400/25 bg-black">
                      <iframe
                        src={extractYoutubeEmbedUrl(roomVideoSync?.youtubeUrl)!}
                        title={roomVideoSync?.title || 'Room Video'}
                        allow="autoplay; encrypted-media; picture-in-picture"
                        allowFullScreen
                        className="aspect-video max-h-40 w-full border-0"
                      />
                      <button
                        type="button"
                        onClick={() => setShowVideoPlaylistDrawer(true)}
                        aria-label="Open playlist"
                        className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-lg bg-black/65 text-white backdrop-blur-sm hover:bg-black/85"
                      >
                        <span className="flex flex-col gap-[3px]">
                          <span className="block h-[1.5px] w-3.5 rounded-full bg-current" />
                          <span className="block h-[1.5px] w-3.5 rounded-full bg-current" />
                          <span className="block h-[1.5px] w-3.5 rounded-full bg-current" />
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex aspect-video max-h-32 flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-black/40 px-3 text-center text-xs text-slate-400">
                      <Tv className="mb-1 h-6 w-6 text-cyan-300/70" />
                      <span>
                        {isAppAdmin || activeRoom.ownerUid === userUid || (activeRoom.adminUids ?? []).includes(userUid)
                          ? 'Tap the 3-line playlist icon to search YouTube and queue videos.'
                          : 'Waiting for Room Owner or Admin to play a video.'}
                      </span>
                    </div>
                  )}
                  <div className="relative">
                    {showVideoPlaylistDrawer && (
                      <div className="fixed inset-x-0 bottom-0 z-[125] mx-auto flex h-[62dvh] max-w-[460px] flex-col overflow-hidden rounded-t-3xl border-t border-amber-400/40 shadow-2xl">
                        <VideoRoomPlaylistDrawer
                          open={showVideoPlaylistDrawer}
                          canManage={
                            isAppAdmin ||
                            activeRoom.ownerUid === userUid ||
                            (activeRoom.adminUids ?? []).includes(userUid)
                          }
                          currentVideoId={
                            /(?:youtu\.be\/|v=|embed\/)([A-Za-z0-9_-]{11})/.exec(roomVideoSync?.youtubeUrl || '')?.[1] ||
                            null
                          }
                          playlist={videoPlaylist}
                          onClose={() => setShowVideoPlaylistDrawer(false)}
                          onUpdatePlaylist={(nextQ) => setVideoPlaylist(nextQ)}
                          onPlayVideo={(entry, nextQ) => {
                            if (nextQ) setVideoPlaylist(nextQ);
                            if (localVideoObjectUrl) URL.revokeObjectURL(localVideoObjectUrl);
                            localVideoObjectUrlRef.current = null;
                            setLocalVideoObjectUrl(null);
                            onSyncVideoRoom?.({
                              sourceType: 'youtube',
                              youtubeUrl: `https://www.youtube.com/watch?v=${entry.videoId}`,
                              mediaUrl: '',
                              playing: true,
                              currentTimeSec: 0,
                              title: entry.title,
                            });
                            setShowVideoPlaylistDrawer(false);
                          }}
                        />
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* 12 Video Room Seats arranged strictly in 2 rows of 6 */}
              {(() => {
                const videoSeats: VoiceSeat[] = Array.from({ length: 12 }, (_, idx) =>
                  activeRoom.seats[idx] ?? {
                    seatIndex: idx,
                    occupant: null,
                    isUser: false,
                    isLocked: false,
                    isMuted: false,
                    isSpeaking: false,
                    audioLevel: 0,
                    giftScore: 0,
                    role: 'empty' as const,
                  }
                );
                return (
                  <div className="space-y-1.5 pt-1">
                    {renderSeatRowWithCpHearts(videoSeats.slice(0, 6), false, 'grid-cols-6', 'w-full', true)}
                    {renderSeatRowWithCpHearts(videoSeats.slice(6, 12), false, 'grid-cols-6', 'w-full', true)}
                  </div>
                );
              })()}
            </div>
          ) : pkActive && pk ? (
            (() => {
              const isVotingPk = pk.mode === 'voting';
              const isTeamGiftingPk = pk.mode === 'gifting' && pk.format === 'multiplayer';
              const alreadyVoted = pk.votedUids.includes(userUid);
              const pkBottom8: VoiceSeat[] = Array.from({ length: 8 }, (_, idx) =>
                bottomSeats[idx] ?? {
                  seatIndex: topSeatSliceEnd + idx,
                  occupant: null,
                  role: 'empty' as const,
                  isMuted: false,
                  isLocked: false,
                  isSpeaking: false,
                  audioLevel: 0,
                  giftScore: 0,
                }
              );
              const openGiftForPkSeat = (seat: VoiceSeat) => {
                if (!seat.occupant) {
                  notifyAlert(`Seat ${seat.seatIndex + 1} is empty. Tap the seat to sit down first.`);
                  return;
                }
                setCustomGiftUid('');
                setSelectedRecipientUid(seat.occupant.publicId || seat.occupant.uid);
                setSelectedRecipient(seat.occupant.name);
                setShowGiftDock(true);
              };
              const PulseConnector = ({ tone = 'neutral' }: { tone?: 'pink' | 'blue' | 'neutral' }) => (
                <svg
                  width="26"
                  height="16"
                  viewBox="0 0 36 18"
                  fill="none"
                  className="pointer-events-none shrink-0"
                  aria-hidden="true"
                >
                  <path
                    d="M1 9H9L12.5 3L16.5 15L20.5 5L23.5 12L26 9H35"
                    stroke={tone === 'pink' ? '#F472B6' : tone === 'blue' ? '#38BDF8' : '#E2E8F0'}
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{
                      filter:
                        tone === 'pink'
                          ? 'drop-shadow(0 0 5px rgba(244,114,182,0.9))'
                          : tone === 'blue'
                            ? 'drop-shadow(0 0 5px rgba(56,189,248,0.9))'
                            : 'drop-shadow(0 0 5px rgba(255,255,255,0.85))',
                    }}
                  />
                </svg>
              );

              return (
                <div className="mt-1 space-y-1.5 rounded-2xl border border-white/15 bg-[#090F20]/90 p-2 backdrop-blur-md">
                  {/* Top 2 Main Seats */}
                  <div className="relative flex items-center justify-center gap-5 pt-0.5">
                    {topSeats[0] &&
                      renderCircularSeat(
                        topSeats[0],
                        true,
                        isTeamGiftingPk ? undefined : 'pink',
                        false,
                        false,
                        true
                      )}
                    {topSeats[1] &&
                      renderCircularSeat(
                        topSeats[1],
                        true,
                        isTeamGiftingPk ? undefined : 'blue',
                        false,
                        false,
                        true
                      )}
                  </div>

                  {/* Winner / Draw Announcement Banner */}
                  {pk.lastResult && !pk.running && (
                    <div
                      className={`flex items-center justify-between rounded-xl border px-3 py-1.5 text-[11px] font-extrabold ${
                        pk.lastResult.winner === 'pink'
                          ? 'border-rose-400/45 bg-rose-500/15 text-rose-100'
                          : pk.lastResult.winner === 'blue'
                            ? 'border-sky-400/45 bg-sky-500/15 text-sky-100'
                            : 'border-amber-300/40 bg-amber-500/15 text-amber-100'
                      }`}
                    >
                      <span>
                        {pk.lastResult.winner === 'pink'
                          ? 'Red Team Wins'
                          : pk.lastResult.winner === 'blue'
                            ? 'Blue Team Wins'
                            : 'PK Round Draw'}
                      </span>
                      <span className="font-mono-tabular text-[10px]">
                        {formatCompactNumber(pk.lastResult.pinkScore)} vs {formatCompactNumber(pk.lastResult.blueScore)}{' '}
                        {pk.lastResult.mode === 'gifting' ? 'Charm' : 'Votes'}
                      </span>
                    </div>
                  )}

                  {/* ============== SLIM PREMIUM PK ARENA (Red vs Blue) ============== */}
                  <div className="overflow-hidden rounded-2xl border border-white/15 bg-[#0B1224]">
                    {/* Compact PK Header: Red Tag | Centered Timer | Blue Tag | PK OFF Button (Moderators Only) */}
                    <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#070C1A] px-2.5 py-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-extrabold text-rose-200">
                        <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
                        RED
                      </span>

                      <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#101A33] px-3 py-0.5 font-mono-tabular text-[11.5px] font-black text-white">
                        <Swords className="h-3 w-3 text-amber-300" />
                        <span>PK</span>
                        <span className="text-amber-300">
                          {pk.running
                            ? `${pkMins}:${pkSecs}`
                            : `${String(pk.durationMinutes ?? 5).padStart(2, '0')}:00`}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/20 px-2 py-0.5 text-[10px] font-extrabold text-sky-200">
                          BLUE
                          <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                        </span>
                        {hasModAuthority && (
                          <button
                            type="button"
                            onClick={() => setConfirmEndPk(true)}
                            className="inline-flex items-center gap-1 rounded-full border border-rose-400/50 bg-rose-600 px-2 py-0.5 text-[10px] font-black text-white transition hover:bg-rose-500 active:scale-95"
                            title="End PK"
                          >
                            <Power className="h-2.5 w-2.5" />
                            <span>PK OFF</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Inline PK OFF Confirmation Bar */}
                    {confirmEndPk && hasModAuthority && (
                      <div className="flex items-center justify-between gap-2 border-b border-rose-400/30 bg-rose-950/75 px-3 py-1.5 text-[11px]">
                        <span className="font-semibold text-rose-100">
                          End PK and restore normal room?
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmEndPk(false)}
                            className="rounded-lg bg-white/10 px-2.5 py-1 text-[10px] font-bold text-slate-200 hover:bg-white/20"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmEndPk(false);
                              if (pk.running) {
                                onEndPk(activeRoom.id);
                              }
                              onClosePk?.(activeRoom.id);
                            }}
                            className="rounded-lg bg-rose-500 px-2.5 py-1 text-[10px] font-black text-white hover:bg-rose-400"
                          >
                            Confirm OFF
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Slim Red vs Blue Progress Meter */}
                    <div className="relative flex h-6 w-full overflow-hidden border-b border-white/10 font-mono-tabular text-[11px] font-black text-white">
                      <div
                        className="flex items-center justify-start gap-1 bg-gradient-to-r from-rose-600 to-rose-500 pl-2.5 transition-[width] duration-400 ease-out"
                        style={{ width: `${pinkPercent}%` }}
                      >
                        <Gift className="h-3 w-3 shrink-0 text-amber-200" />
                        <span className="truncate">{formatCompactNumber(pk.pinkScore)}</span>
                      </div>
                      <div className="flex flex-1 items-center justify-end gap-1 bg-gradient-to-r from-blue-600 to-sky-600 pr-2.5 transition-all duration-400 ease-out">
                        <span className="truncate">{formatCompactNumber(pk.blueScore)}</span>
                        <Gift className="h-3 w-3 shrink-0 text-amber-200" />
                      </div>
                    </div>

                    {/* Balanced Split 2x2 Red vs 2x2 Blue Seats */}
                    <div className="relative grid grid-cols-2">
                      <div className="pointer-events-none absolute inset-y-0 left-1/2 z-10 w-[1px] -translate-x-1/2 bg-white/15" />
                      <div className="pointer-events-none absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/20 bg-[#0B1224] px-2 py-0.5 text-[10px] font-black tracking-tight text-amber-300 shadow">
                        VS
                      </div>

                      {/* LEFT: Red Team (4 Seats) */}
                      <div className="grid grid-cols-2 justify-items-center gap-x-1 gap-y-2 bg-gradient-to-b from-rose-950/55 to-rose-950/25 px-1.5 py-2.5">
                        {pkBottom8.slice(0, 4).map((seat, seatPos) => {
                          const occ = seat.occupant;
                          const seatKey = occ ? occ.publicId || occ.uid : '';
                          const seatPkPts = seatKey ? Number(pk.participantScores?.[seatKey] ?? 0) : 0;
                          const isLastPinkSeat = seatPos === 3;
                          return (
                            <div key={seat.seatIndex} className="flex flex-col items-center">
                              {renderCircularSeat(seat, false, 'pink', false, false, true)}
                              {isVotingPk ? (
                                isLastPinkSeat ? (
                                  <button
                                    type="button"
                                    disabled={alreadyVoted || !pk.running}
                                    onClick={() => {
                                      if (alreadyVoted) return;
                                      if (!pk.running) {
                                        notifyAlert('Waiting for Host/Admin to start Voting PK.');
                                        return;
                                      }
                                      onVotePkTeam(activeRoom.id, 'pink');
                                    }}
                                    className="-mt-1 inline-flex h-[19px] min-w-[62px] items-center justify-center gap-1 rounded-full bg-rose-600 px-2 font-mono-tabular text-[9.5px] font-black text-white transition hover:bg-rose-500 disabled:opacity-55"
                                  >
                                    <ThumbsUp className="h-2.5 w-2.5 shrink-0" />
                                    <span>{alreadyVoted ? 'Voted' : 'Vote'}</span>
                                  </button>
                                ) : (
                                  <div className="h-[19px]" />
                                )
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (occ) {
                                      openGiftForPkSeat(seat);
                                    } else {
                                      onJoinPkTeam(activeRoom.id, 'pink');
                                    }
                                  }}
                                  title={occ ? `Send Gift to ${occ.name}` : 'Join Red PK Team'}
                                  className="-mt-1 inline-flex h-[18px] min-w-[54px] items-center justify-center gap-0.5 rounded-full border border-rose-300/40 bg-rose-600/90 px-2 font-mono-tabular text-[9.5px] font-black text-white transition hover:bg-rose-500"
                                >
                                  <Gift className="h-2.5 w-2.5 shrink-0 text-amber-200" />
                                  <span>{formatCompactNumber(seatPkPts)}</span>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* RIGHT: Blue Team (4 Seats) */}
                      <div className="grid grid-cols-2 justify-items-center gap-x-1 gap-y-2 bg-gradient-to-b from-blue-950/55 to-blue-950/25 px-1.5 py-2.5">
                        {pkBottom8.slice(4, 8).map((seat, seatPos) => {
                          const occ = seat.occupant;
                          const seatKey = occ ? occ.publicId || occ.uid : '';
                          const seatPkPts = seatKey ? Number(pk.participantScores?.[seatKey] ?? 0) : 0;
                          const isLastBlueSeat = seatPos === 3;
                          return (
                            <div key={seat.seatIndex} className="flex flex-col items-center">
                              {renderCircularSeat(seat, false, 'blue', false, false, true)}
                              {isVotingPk ? (
                                isLastBlueSeat ? (
                                  <button
                                    type="button"
                                    disabled={alreadyVoted || !pk.running}
                                    onClick={() => {
                                      if (alreadyVoted) return;
                                      if (!pk.running) {
                                        notifyAlert('Waiting for Host/Admin to start Voting PK.');
                                        return;
                                      }
                                      onVotePkTeam(activeRoom.id, 'blue');
                                    }}
                                    className="-mt-1 inline-flex h-[19px] min-w-[62px] items-center justify-center gap-1 rounded-full bg-blue-600 px-2 font-mono-tabular text-[9.5px] font-black text-white transition hover:bg-blue-500 disabled:opacity-55"
                                  >
                                    <ThumbsUp className="h-2.5 w-2.5 shrink-0" />
                                    <span>{alreadyVoted ? 'Voted' : 'Vote'}</span>
                                  </button>
                                ) : (
                                  <div className="h-[19px]" />
                                )
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (occ) {
                                      openGiftForPkSeat(seat);
                                    } else {
                                      onJoinPkTeam(activeRoom.id, 'blue');
                                    }
                                  }}
                                  title={occ ? `Send Gift to ${occ.name}` : 'Join Blue PK Team'}
                                  className="-mt-1 inline-flex h-[18px] min-w-[54px] items-center justify-center gap-0.5 rounded-full border border-sky-300/40 bg-blue-600/90 px-2 font-mono-tabular text-[9.5px] font-black text-white transition hover:bg-blue-500"
                                >
                                  <Gift className="h-2.5 w-2.5 shrink-0 text-amber-200" />
                                  <span>{formatCompactNumber(seatPkPts)}</span>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()
          ) : showGameRoomOverlay ? (
            /* INLINE VOICE ROOM GAME MODE: single compact horizontal seat row at top + playable board inside room background */
            <div className="mt-1 space-y-2">
              <div className="grid w-full grid-cols-8 gap-1 px-1 py-1">
                {Array.from({ length: 8 }, (_, idx) =>
                  activeRoom.seats[idx] ?? {
                    seatIndex: idx,
                    occupant: null,
                    isUser: false,
                    isLocked: false,
                    isMuted: false,
                    isSpeaking: false,
                    audioLevel: 0,
                    giftScore: 0,
                  }
                ).map((seat) => {
                  const occ = seat.occupant;
                  const isSeatSpeaking = Boolean(
                    occ &&
                      !seat.isMuted &&
                      (seat.isUser ? isLiveMicActive : Boolean(seat.isSpeaking || (seat.audioLevel ?? 0) > 0.08))
                  );
                  const seatVip = occ ? Math.min(20, seat.isUser ? vipLevel : (seat.vipLevel ?? 0)) : 0;
                  const resolvedSeatFrameId = occ
                    ? seat.isUser
                      ? equippedFrameId
                      : occ.equippedFrameId ||
                        (occ.seatFrameNumber ? `frame-${occ.seatFrameNumber}` : undefined)
                    : undefined;
                  const resolvedSeatFrameImageUrl = resolvedSeatFrameId
                    ? activeShopCatalog.find((s) => s.id === resolvedSeatFrameId)?.imageUrl ??
                      getCustomShopItemImage(resolvedSeatFrameId)
                    : undefined;
                  const resolvedCustomTitle = occ
                    ? seat.isUser
                      ? (userCustomTitle ?? occ.customTitle ?? null)
                      : (occ.customTitle ?? null)
                    : null;

                  return (
                    <button
                      key={`game-inline-seat-${seat.seatIndex}`}
                      type="button"
                      onClick={() => {
                        if (occ) {
                          setSelectedRecipient(occ.name);
                          setInviteSeatPickerTarget(null);
                          setActionTarget({
                            uid: occ.uid,
                            name: occ.name,
                            avatar: occ,
                            vipLevel: seatVip,
                            charm: seat.isUser ? charm : (seat.charmValue ?? Math.round(seat.giftScore / 5)),
                            seatIndex: seat.seatIndex,
                            isMuted: seat.isMuted,
                            customTitle: resolvedCustomTitle,
                            isLifted: Boolean(seat.isLifted || occ.isLifted),
                          });
                        } else if (!isClosedRoom) {
                          onJoinSeat(seat.seatIndex);
                        }
                      }}
                      className="flex w-[54px] shrink-0 flex-col items-center gap-0.5 text-center"
                    >
                      <div className="relative flex h-11 w-11 items-center justify-center">
                        {occ ? (
                          <div
                            className={`relative h-10 w-10 overflow-hidden rounded-full border-2 bg-[#16102A] ${
                              isSeatSpeaking
                                ? 'border-emerald-400 ring-2 ring-emerald-400/50'
                                : 'border-white/30'
                            }`}
                          >
                            {occ.photoUrl ? (
                              <img
                                src={resolveAssetUrl(occ.photoUrl)}
                                alt={occ.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center bg-purple-900 text-[11px] font-black text-white">
                                {(occ.name || 'U').slice(0, 1).toUpperCase()}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="flex h-10 w-10 items-center justify-center rounded-full border border-dashed border-white/30 bg-black/30 text-white/55">
                            {seat.isLocked ? (
                              <Lock className="h-3.5 w-3.5 text-amber-300/80" />
                            ) : (
                              <Plus className="h-4 w-4" />
                            )}
                          </div>
                        )}
                        {occ && resolvedSeatFrameImageUrl && (
                          <img
                            src={resolveAssetUrl(resolvedSeatFrameImageUrl)}
                            alt=""
                            className="pointer-events-none absolute inset-0 h-11 w-11 scale-110 object-contain"
                          />
                        )}
                        {occ && (seat.isMuted || seat.isSeatMuted) && (
                          <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-black bg-rose-600 text-white">
                            <MicOff className="h-2.5 w-2.5" />
                          </span>
                        )}
                      </div>
                      <span className="w-full truncate text-[9.5px] font-bold text-white/90 drop-shadow">
                        {occ ? occ.name : seat.seatIndex + 1}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="px-0.5">
                <Suspense
                  fallback={
                    <div className="flex h-40 items-center justify-center rounded-2xl border border-amber-400/30 bg-[#140D26]/90 text-xs font-bold text-amber-200">
                      Loading Game...
                    </div>
                  }
                >
                  <GamesSection
                    embeddedMode
                    onCloseEmbedded={() => setShowGameRoomOverlay(false)}
                    friends={friends}
                    currentUserUid={userUid}
                    currentUserName={userName}
                    authToken={authToken}
                    onEarnCoins={() => {
                      onRefreshUserAccount?.();
                    }}
                  />
                </Suspense>
              </div>
            </div>
          ) : isRelationshipRoom ? (
            /* RELATIONSHIP ADVANCEMENT STAGE (2 Wreath Seats + Golden Bow + 5 Relationship Chests) */
            <div className="mt-0.5 space-y-1">
              <RelationshipAdvancementStage
                activeRoom={activeRoom}
                userUid={userUid}
                userInternalUid={userInternalUid || userUid}
                speakerEnabled={speakerEnabled}
                relAdvState={relAdvState}
                onUpdateRelSeat={handleUpdateRelAdvSeat}
                onClaimRelChest={handleClaimRelAdvChest}
                onOpenGiftForUser={(targetUid, targetName) => {
                  setCustomGiftUid('');
                  setSelectedRecipientUid(targetUid);
                  setSelectedRecipient(targetName);
                  setShowGiftDock(true);
                }}
              />

              {/* Compact Fixed-Size 2x4 Ornate 3D Glowing Purple-Gold Circular Member Pedestals */}
              <div className="space-y-1.5 pt-0.5">
                {bottomSeatRows.slice(0, 2).map((rowSeats, rIdx) => (
                  <div
                    key={`relationship-pedestal-row-${rIdx}`}
                    className="mx-auto grid w-full grid-cols-4 justify-items-center gap-x-1 gap-y-1"
                  >
                    {rowSeats.map((seat) => {
                      const occ = seat.occupant;
                      const seatMutedFlag = Boolean(seat.isSeatMuted && seat.seatIndex !== 0);
                      const isSeatSpeaking = Boolean(
                        occ &&
                          !seat.isMuted &&
                          (seat.isUser ? isLiveMicActive : Boolean(seat.isSpeaking || (seat.audioLevel ?? 0) > 0.08))
                      );
                      const seatVip = occ ? Math.min(20, seat.isUser ? vipLevel : (seat.vipLevel ?? 0)) : 0;
                      const seatCharm = occ
                        ? seat.isUser
                          ? charm
                          : (seat.charmValue ?? Math.round(seat.giftScore / 5))
                        : 0;
                      const resolvedSeatFrameId = occ
                        ? seat.isUser
                          ? equippedFrameId
                          : occ.equippedFrameId ||
                            (occ.seatFrameNumber ? `frame-${occ.seatFrameNumber}` : undefined)
                        : undefined;
                      const resolvedSeatFrameImageUrl = resolvedSeatFrameId
                        ? activeShopCatalog.find((s) => s.id === resolvedSeatFrameId)?.imageUrl ??
                          getCustomShopItemImage(resolvedSeatFrameId)
                        : undefined;
                      const resolvedCustomTitle = occ
                        ? seat.isUser
                          ? (userCustomTitle ?? occ.customTitle ?? null)
                          : (occ.customTitle ?? null)
                        : null;

                      const handlePedestalTap = () => {
                        if (occ) {
                          setSelectedRecipient(occ.name);
                          setInviteSeatPickerTarget(null);
                          setActionTarget({
                            uid: occ.uid,
                            name: occ.name,
                            avatar: occ,
                            vipLevel: seatVip,
                            charm: seatCharm,
                            seatIndex: seat.seatIndex,
                            isMuted: seat.isMuted,
                            customTitle: resolvedCustomTitle,
                            isLifted: Boolean(seat.isLifted || occ.isLifted),
                          });
                          return;
                        }
                        if (isClosedRoom) {
                          notifyAlert('Room is currently closed. Waiting for Owner or Room Admin to enter.');
                          return;
                        }
                        if (hasModAuthority && seat.seatIndex !== 0) {
                          setEmptySeatMenuIndex(seat.seatIndex);
                          return;
                        }
                        if (seat.isLocked) {
                          notifyAlert('This seat is locked by room moderation.');
                          return;
                        }
                        if (isOwner && seat.seatIndex !== 0) {
                          notifyAlert('Owner Seat (Seat 1) is permanent; Room Owner cannot switch seat positions.');
                          return;
                        }
                        if (micRequestMode && !hasDealAuthority && seat.seatIndex !== 0) {
                          if (myPendingMicRequest) {
                            onCancelMicRequest?.(activeRoom.id);
                          } else {
                            onSendMicRequest?.(activeRoom.id, seat.seatIndex);
                          }
                          return;
                        }
                        onJoinSeat(seat.seatIndex);
                      };

                      return (
                        <OrnatePedestalSeatFrame
                          key={seat.seatIndex}
                          name={
                            occ
                              ? occ.name
                              : seat.isLocked
                                ? 'Locked'
                                : seatMutedFlag
                                  ? 'Muted'
                                  : `Seat ${seat.seatIndex + 1}`
                          }
                          nameStyle={occ && seatVip >= 2 ? getVipNameStyle(seatVip) : undefined}
                          isSpeaking={isSeatSpeaking}
                          isEmpty={!occ}
                          isLocked={!occ && seat.isLocked}
                          isMuted={Boolean(occ ? seat.isMuted : seatMutedFlag)}
                          onClick={handlePedestalTap}
                        >
                          {occ ? (
                            <>
                              {seat.activeEmote ? (
                                <EmoteSpriteArt
                                  emoteNumber={seat.activeEmote.emoteNumber}
                                  imageUrl={seat.activeEmote.imageUrl}
                                  size={38}
                                  alt={seat.activeEmote.label}
                                  animated
                                  motion={seat.activeEmote.motion}
                                />
                              ) : (
                                <AvatarArt
                                  avatar={occ}
                                  size={40}
                                  isMuted={seat.isMuted}
                                  frameId={resolvedSeatFrameId}
                                  frameImageUrl={resolvedSeatFrameImageUrl}
                                  seatFrameNumber={seat.isUser ? undefined : occ.seatFrameNumber}
                                />
                              )}
                              {seat.isMuted && (
                                <span className="absolute right-0.5 bottom-0.5 z-20 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-rose-600 text-white shadow">
                                  <MicOff className="h-2 w-2" />
                                </span>
                              )}
                            </>
                          ) : seat.isLocked ? (
                            <Lock className="h-4 w-4 text-slate-200" />
                          ) : seatMutedFlag ? (
                            <MicOff className="h-4 w-4 text-rose-300" />
                          ) : (
                            <Plus className="h-4 w-4 text-amber-300/90" />
                          )}
                        </OrnatePedestalSeatFrame>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* STANDARD 10-SEAT (2 Top + 8 Bottom, Larger Seats) OR OFFICIAL 15-SEAT (3 Top + 12 Bottom) */
            <div className="mt-1.5 space-y-2">
              {/* Top Seats + Right-Hand Side Voice Room Music Disc Option */}
              {activeRoom.isOfficial ? (
                <div className="space-y-1.5">
                  {!isClosedRoom && (
                    <div className="flex justify-end pr-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setMusicViewMode('queue');
                          setShowMusicDrawer(true);
                        }}
                        aria-label="Open Voice Room Music Player"
                        className="group inline-flex max-w-[148px] items-center gap-1.5 rounded-full border border-cyan-400/45 bg-[#08152D]/90 py-1 pr-2.5 pl-1 text-left text-white shadow-[0_6px_18px_rgba(3,10,28,0.72)] backdrop-blur-md transition hover:border-cyan-300/80 hover:bg-[#0E2144]/95 active:scale-95"
                      >
                        <span
                          className={`relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-cyan-300/55 bg-gradient-to-br from-[#0F244A] via-[#133A6E] to-[#06B6D4] shadow-[0_0_10px_rgba(34,211,238,0.5)] ${
                            roomMusic?.isPlaying ? 'animate-spin' : ''
                          }`}
                          style={roomMusic?.isPlaying ? { animationDuration: '5s' } : undefined}
                        >
                          <Disc3 className="h-3.5 w-3.5 text-cyan-100" />
                          <span className="absolute h-1.5 w-1.5 rounded-full bg-[#08152D] ring-1 ring-cyan-200/70" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[10px] font-bold leading-tight text-white group-hover:text-cyan-100">
                            {currentMusicTrack ? currentMusicTrack.title : 'Music'}
                          </span>
                          <span className="block truncate font-mono-tabular text-[8px] text-cyan-300/85">
                            {currentMusicTrack
                              ? roomMusic?.isPlaying
                                ? 'Playing'
                                : 'Paused'
                              : 'Listen'}
                          </span>
                        </span>
                      </button>
                    </div>
                  )}
                  {renderSeatRowWithCpHearts(topSeats, true, 'grid-cols-3', 'max-w-[310px]')}
                </div>
              ) : (
                <div className="relative flex w-full items-center justify-center">
                  <div className="w-full pr-[76px] sm:pr-0">
                    {renderSeatRowWithCpHearts(topSeats, true, 'grid-cols-2', 'max-w-[200px] sm:max-w-[240px]')}
                  </div>

                  {/* Right-Hand Side Floating Voice Room Music Disc Pill (Never Below Seats) */}
                  {!isClosedRoom && (
                    <button
                      type="button"
                      onClick={() => {
                        setMusicViewMode('queue');
                        setShowMusicDrawer(true);
                      }}
                      aria-label="Open Voice Room Music Player"
                      className="group absolute top-[20px] right-0 z-20 inline-flex max-w-[92px] items-center gap-1.5 rounded-l-full rounded-r-xl border border-r-0 border-cyan-400/45 bg-[#08152D]/90 py-1 pr-2 pl-1 text-left text-white shadow-[0_6px_18px_rgba(3,10,28,0.75)] backdrop-blur-md transition hover:border-cyan-300/80 hover:bg-[#0E2144]/95 active:scale-95 sm:max-w-[138px] sm:rounded-full sm:border-r sm:pr-3"
                    >
                      <span
                        className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-cyan-300/55 bg-gradient-to-br from-[#0F244A] via-[#133A6E] to-[#06B6D4] shadow-[0_0_12px_rgba(34,211,238,0.5)] ${
                          roomMusic?.isPlaying ? 'animate-spin' : ''
                        }`}
                        style={roomMusic?.isPlaying ? { animationDuration: '5s' } : undefined}
                      >
                        <Disc3 className="h-3.5 w-3.5 text-cyan-100" />
                        <span className="absolute h-1.5 w-1.5 rounded-full bg-[#08152D] ring-1 ring-cyan-200/70" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[10px] font-bold leading-tight text-white group-hover:text-cyan-100 sm:text-[10.5px]">
                          {currentMusicTrack ? currentMusicTrack.title : 'Music'}
                        </span>
                        <span className="block truncate font-mono-tabular text-[8px] text-cyan-300/85">
                          {currentMusicTrack
                            ? roomMusic?.isPlaying
                              ? 'Live'
                              : 'Paused'
                            : 'Tap song'}
                        </span>
                      </span>
                    </button>
                  )}
                </div>
              )}

              <div className="space-y-2">
                {bottomSeatRows.map((rowSeats, rIdx) => (
                  <React.Fragment key={`bottom-row-${rIdx}`}>
                    {renderSeatRowWithCpHearts(rowSeats, false, 'grid-cols-4', 'w-full')}
                  </React.Fragment>
                ))}
                {/* Room Level 9+ Five Additional Compact Microphone Seats (Normal Voice Rooms ONLY) */}
                {hasLevel9ExtraSeats && level9ExtraSeats.length === 5 && (
                  <div className="mx-auto grid w-full grid-cols-5 justify-items-center gap-1 pt-0.5">
                    {level9ExtraSeats.map((seat) =>
                      renderCircularSeat(seat, false, undefined, false, true)
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Room Chat Feed (supports Photos + VIP Two-Color Names + Clickable IDs) */}
          <div className="zayro-scroll mt-1.5 h-[1008.21px] min-h-0 space-y-1.5 overflow-y-auto pr-1">
            {activeRoom.messages.map((msg) => {
              const senderSeat = msg.senderUid
                ? activeRoom.seats.find((s) => s.occupant?.uid === msg.senderUid)
                : undefined;
              const msgAvatar = senderSeat?.occupant;
              const isSelfMsg = msg.senderUid === userUid || msg.senderName === userName;
              const msgVip = isSelfMsg ? vipLevel : (senderSeat?.vipLevel ?? 0);
              const msgCharm = isSelfMsg ? charm : (senderSeat?.charmValue ?? 0);
              const msgCharmLvl = getCharmLevelInfo(msgCharm).current.level;
              const activeBubble = isSelfMsg ? equippedBubbleColor : msg.bubbleColor;

              const msgDisplayRole = resolveRoomRoleForUid(
                activeRoom,
                msg.senderUid,
                msgAvatar?.publicId,
                msg.senderRoomRole || senderSeat?.roomRole || senderSeat?.role
              );

              if (msg.kind === 'og_packet' && msg.ogPacketMeta) {
                const livePkt =
                  roomOgPackets.find((p) => p.packetId === msg.ogPacketMeta?.packetId) ??
                  msg.ogPacketMeta;
                return (
                  <div key={msg.id} className="flex max-w-lg items-start gap-2">
                    {msgAvatar && (
                      <button
                        type="button"
                        onClick={() =>
                          msg.senderUid && openTargetByUid(msg.senderUid, msg.senderName)
                        }
                        className="mt-0.5 shrink-0"
                      >
                        <AvatarArt avatar={msgAvatar} size={28} />
                      </button>
                    )}
                    <div className="min-w-0">
                      <div className="mb-1 flex flex-wrap items-center gap-1">
                        <RoomRoleIcon role={msgDisplayRole} size={12} />
                        <span
                          className="text-xs font-bold"
                          style={msgVip >= 2 ? getVipNameStyle(msgVip) : { color: msg.senderColor }}
                        >
                          {msg.senderName}
                        </span>
                        {msgVip >= 1 && <VipBadgeArt level={msgVip} size={15} />}
                      </div>
                      <OgPacketChatCard
                        packet={livePkt}
                        onOpen={(selected) => setActiveOgPacketId(selected.packetId)}
                      />
                    </div>
                  </div>
                );
              }

              if (msg.kind === 'og_packet_top5' && msg.ogPacketTop5Meta) {
                return (
                  <div key={msg.id} className="max-w-lg">
                    <OgPacketTop5ChatCard
                      packetId={msg.ogPacketTop5Meta.packetId}
                      senderName={msg.ogPacketTop5Meta.senderName}
                      totalCoins={msg.ogPacketTop5Meta.totalCoins}
                      grabbers={msg.ogPacketTop5Meta.grabbers}
                      onViewAll={(pid) => setActiveOgPacketId(pid)}
                    />
                  </div>
                );
              }

              if (msg.kind === 'system') {
                return (
                  <div
                    key={msg.id}
                    className="max-w-lg rounded-xl border border-white/10 bg-black/45 px-3 py-1.5 text-[11px] text-slate-200 backdrop-blur-sm"
                  >
                    <span className="inline-flex flex-wrap items-center gap-1 align-middle">
                      <span className="font-bold" style={{ color: msg.senderColor }}>
                        {msg.senderName}
                      </span>
                      {msg.senderIsOfficial && <OfficialBadge size="xs" />}
                      <span className="font-bold" style={{ color: msg.senderColor }}>:</span>
                    </span>{' '}
                    <span>{msg.text}</span>
                  </div>
                );
              }

              if (isSelfMsg && selfChatFrameNum && !msg.imageUrl && !msg.emoteNumber) {
                return (
                  <div key={msg.id} className="max-w-lg space-y-1">
                    <div className="flex flex-wrap items-center gap-1 pl-1">
                      <RoomRoleIcon role={msgDisplayRole} size={12} />
                      <span
                        className="text-xs font-bold"
                        style={
                          msgVip >= 2 ? getVipNameStyle(msgVip) : { color: msg.senderColor }
                        }
                      >
                        {msg.senderName}
                      </span>
                      <StaffRoleBadge
                        role={msg.senderRole || (isSelfMsg ? userRole : msgAvatar?.accountRole)}
                        isOfficialAdmin={Boolean(
                          msg.senderIsOfficial || msgAvatar?.isOfficialAdmin || (isSelfMsg && isAppAdmin)
                        )}
                        size="xs"
                      />
                      {msgVip >= 1 && <VipBadgeArt level={msgVip} size={15} />}
                      {msg.senderUid && <CharmBadgeArt level={msgCharmLvl} size={14} />}
                    </div>
                    <ChatFrameMessage
                      frameNumber={selfChatFrameNum}
                      avatarNode={
                        msgAvatar ? <AvatarArt avatar={msgAvatar} size={36} /> : undefined
                      }
                    >
                      <span className="text-xs font-semibold">{msg.text}</span>
                    </ChatFrameMessage>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="flex max-w-lg items-start gap-2">
                  {msgAvatar && (
                    <button
                      type="button"
                      onClick={() =>
                        msg.senderUid && openTargetByUid(msg.senderUid, msg.senderName)
                      }
                      className="mt-0.5 shrink-0"
                    >
                      <AvatarArt avatar={msgAvatar} size={28} />
                    </button>
                  )}
                  <div className="min-w-0">
                    <div className="mb-1 flex flex-wrap items-center gap-1">
                      <RoomRoleIcon role={msgDisplayRole} size={12} />
                      <span
                        className="text-xs font-bold"
                        style={
                          msgVip >= 2 ? getVipNameStyle(msgVip) : { color: msg.senderColor }
                        }
                      >
                        {msg.senderName}
                      </span>
                      <StaffRoleBadge
                        role={msg.senderRole || (isSelfMsg ? userRole : msgAvatar?.accountRole)}
                        isOfficialAdmin={Boolean(
                          msg.senderIsOfficial || msgAvatar?.isOfficialAdmin || (isSelfMsg && isAppAdmin)
                        )}
                        size="xs"
                      />
                      {msgVip >= 1 && <VipBadgeArt level={msgVip} size={15} />}
                      {msg.senderUid && <CharmBadgeArt level={msgCharmLvl} size={14} />}
                      {msg.senderUid && (
                        <button
                          type="button"
                          onClick={() => openTargetByUid(msg.senderUid!, msg.senderName)}
                          className="font-mono-tabular text-[9.5px] text-cyan-300 underline-offset-2 hover:underline"
                          title="Click ID to Mute or Add Friend"
                        >
                          [{msg.senderUid}]
                        </button>
                      )}
                    </div>
                    <div
                      style={
                        msg.senderRoomBubbleUrl
                          ? {
                              borderColor: msg.senderRoomBubbleColor || activeBubble || 'rgba(251,191,36,0.55)',
                              backgroundImage: `linear-gradient(rgba(10,12,24,0.72), rgba(14,18,34,0.78)), url(${resolveAssetUrl(msg.senderRoomBubbleUrl)})`,
                              backgroundSize: 'cover',
                              backgroundPosition: 'center',
                              boxShadow: `0 0 12px ${(msg.senderRoomBubbleColor || activeBubble || '#F59E0B')}44`,
                            }
                          : (msg.senderRoomBubbleColor || activeBubble)
                            ? {
                                borderColor: msg.senderRoomBubbleColor || activeBubble,
                                background: `linear-gradient(180deg, rgba(16,11,20,0.92) 0%, ${(msg.senderRoomBubbleColor || activeBubble)}38 100%)`,
                                boxShadow: `0 0 12px ${(msg.senderRoomBubbleColor || activeBubble)}44`,
                              }
                            : undefined
                      }
                      className="inline-block max-w-full min-w-[88px] whitespace-pre-wrap break-words rounded-2xl border border-white/15 bg-slate-950/45 px-4 py-2 text-xs font-semibold text-white shadow-[0_4px_18px_rgba(0,0,0,0.28)] backdrop-blur-md"
                    >
                      {msg.imageUrl && (
                        <div className="mb-1 flex items-end gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxPhoto({
                                url: msg.imageUrl!,
                                messageId: msg.id,
                                senderUid: msg.senderUid,
                                senderName: msg.senderName,
                              })
                            }
                            className="block overflow-hidden rounded-xl border border-white/15"
                          >
                            <img
                              src={msg.imageUrl}
                              alt="Room upload"
                              className="max-h-36 w-auto rounded-xl object-cover"
                            />
                          </button>
                          {onDeleteRoomMessage && (isSelfMsg || hasDealAuthority) && (
                            <button
                              type="button"
                              onClick={() => void onDeleteRoomMessage(activeRoom.id, msg.id)}
                              aria-label="Delete photo"
                              title="Delete photo"
                              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-rose-400/30 bg-rose-500/15 text-rose-200 hover:bg-rose-500/35"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                      {msg.kind === 'gift' && msg.giftMeta ? (
                        <div className="min-w-[205px] max-w-[270px] rounded-xl bg-[#271C3A]/90 px-2.5 py-2 text-white">
                          <div className="flex items-center justify-between gap-2.5">
                            <div className="min-w-0 flex-1 text-[11.5px] leading-snug">
                              <span className="text-purple-100/90">Sent </span>
                              <span className="font-black text-white">{msg.giftMeta.recipientName}</span>
                              <span className="text-purple-100/90"> </span>
                              <span className="font-extrabold text-amber-200">
                                {msg.giftMeta.giftName}
                                {Number(msg.giftMeta.quantity || 1) > 1 ? ` ×${msg.giftMeta.quantity}` : ''}
                              </span>
                              {msg.giftMeta.customMessage && (
                                <p className="mt-0.5 line-clamp-3 text-[11px] font-normal text-purple-100/80">
                                  {msg.giftMeta.customMessage}
                                </p>
                              )}
                            </div>
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-amber-300/30 bg-black/35">
                              {msg.giftMeta.giftImageUrl ? (
                                <img
                                  src={msg.giftMeta.giftImageUrl}
                                  alt={msg.giftMeta.giftName}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <GiftArtwork
                                  giftId={msg.giftMeta.giftId}
                                  gift={gifts.find((g) => g.id === msg.giftMeta?.giftId)}
                                  size={44}
                                />
                              )}
                            </div>
                          </div>
                          <div className="mt-2 border-t border-white/10 pt-1.5 text-[10.5px] font-semibold text-purple-100/80">
                            {msg.giftMeta.isPackageGift ? (
                              <span>Package Gift · </span>
                            ) : (
                              <>
                                Receiver&apos;s{' '}
                                <span className="font-black text-amber-200">
                                  Gold +{Number(msg.giftMeta.coinsCredited || msg.giftMeta.coinsSpent || 0).toLocaleString()}
                                </span>
                                {', '}
                              </>
                            )}
                            <span className="font-black text-pink-200">
                              Charm +{Number(msg.giftMeta.charmEarned || 0).toLocaleString()}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <>
                          {msg.emoteNumber && (
                            <div className="mb-1 flex items-center gap-2">
                              <EmoteSpriteArt
                                emoteNumber={msg.emoteNumber}
                                size={34}
                                alt={msg.text}
                                animated
                              />
                            </div>
                          )}
                          {msg.text && <span>{msg.text}</span>}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {renderBottomDockPanel()}
      </div>

      {/* Empty Seat Controls Modal — Compact Icon-Only Controls + Seat Invite Picker */}
      {emptySeatMenuIndex !== null && activeRoom && (() => {
        const targetSeatObj = activeRoom.seats.find((s) => s.seatIndex === emptySeatMenuIndex);
        if (!targetSeatObj) return null;
        const isLockedNow = Boolean(targetSeatObj.isLocked);
        const isSeatMutedNow = Boolean(targetSeatObj.isSeatMuted);
        const inviteCandidates: Array<{
          uid: string;
          publicId?: string;
          name: string;
          photoUrl?: string | null;
          fromSeatIndex?: number;
          avatar?: AvatarConfig;
        }> = [];
        const seenInviteUids = new Set<string>([userUid, activeRoom.ownerUid]);
        if (userInternalUid) seenInviteUids.add(userInternalUid);

        // Seated users on other guest seats
        for (const s of activeRoom.seats) {
          if (s.seatIndex <= 0 || s.seatIndex === emptySeatMenuIndex || !s.occupant) continue;
          const id = s.occupant.publicId || s.occupant.uid;
          if (!id || seenInviteUids.has(s.occupant.uid) || seenInviteUids.has(id)) continue;
          seenInviteUids.add(s.occupant.uid);
          seenInviteUids.add(id);
          inviteCandidates.push({
            uid: s.occupant.uid,
            publicId: s.occupant.publicId,
            name: s.occupant.name,
            photoUrl: s.occupant.photoUrl,
            fromSeatIndex: s.seatIndex,
            avatar: s.occupant,
          });
        }
        // Listeners below seats
        for (const l of activeRoom.listeners) {
          const id = l.uid;
          if (!id || seenInviteUids.has(l.uid)) continue;
          seenInviteUids.add(l.uid);
          inviteCandidates.push({
            uid: l.uid,
            publicId: l.uid,
            name: l.name,
            photoUrl: l.photoUrl,
          });
        }

        const closeSeatMenu = () => {
          setShowSeatInvitePicker(false);
          setEmptySeatMenuIndex(null);
        };

        return (
          <div
            onClick={closeSeatMenu}
            role="presentation"
            className="fixed inset-0 z-[72] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[290px] overflow-hidden rounded-3xl border border-white/15 bg-[#0D1526] p-3.5 text-white shadow-2xl"
            >
              <div className="mb-3 flex items-center justify-between">
                <h4 className="font-display text-sm font-black text-white">
                  #{emptySeatMenuIndex + 1}
                </h4>
                <button
                  type="button"
                  onClick={closeSeatMenu}
                  aria-label="Close"
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-slate-300 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Compact Icon-Only Controls Row (zero text labels) */}
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  aria-label={isSeatMutedNow ? 'Unmute seat' : 'Mute seat'}
                  title={isSeatMutedNow ? 'Unmute seat' : 'Mute seat'}
                  onClick={() => {
                    onToggleMuteEmptySeat?.(emptySeatMenuIndex);
                    closeSeatMenu();
                  }}
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl border transition active:scale-95 ${
                    isSeatMutedNow
                      ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                      : 'border-rose-400/50 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                  }`}
                >
                  {isSeatMutedNow ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
                </button>

                <button
                  type="button"
                  aria-label={isLockedNow ? 'Unlock seat' : 'Lock seat'}
                  title={isLockedNow ? 'Unlock seat' : 'Lock seat'}
                  onClick={() => {
                    onToggleLockSeat(emptySeatMenuIndex);
                    closeSeatMenu();
                  }}
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl border transition active:scale-95 ${
                    isLockedNow
                      ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30'
                      : 'border-amber-400/50 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                  }`}
                >
                  {isLockedNow ? <Unlock className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
                </button>

                {onSendSeatInvite && !isLockedNow && (
                  <button
                    type="button"
                    aria-label="Invite user"
                    title="Invite user"
                    onClick={() => setShowSeatInvitePicker((v) => !v)}
                    className={`flex h-12 w-12 items-center justify-center rounded-2xl border transition active:scale-95 ${
                      showSeatInvitePicker
                        ? 'border-fuchsia-400 bg-fuchsia-500/30 text-white'
                        : 'border-violet-400/50 bg-violet-500/20 text-violet-200 hover:bg-violet-500/30'
                    }`}
                  >
                    <UserPlus className="h-5 w-5" />
                  </button>
                )}

                {!isLockedNow && !isOwner && (
                  <button
                    type="button"
                    aria-label="Take seat"
                    title="Take seat"
                    onClick={() => {
                      const idx = emptySeatMenuIndex;
                      closeSeatMenu();
                      onJoinSeat(idx);
                    }}
                    className="flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-300/55 bg-gradient-to-br from-violet-600 to-cyan-500 text-white shadow transition active:scale-95"
                  >
                    <Armchair className="h-5 w-5" />
                  </button>
                )}
              </div>

              {/* Invite User Participant List (Listeners + Seated Users on Other Guest Seats) */}
              {showSeatInvitePicker && onSendSeatInvite && (
                <div className="mt-3 max-h-56 space-y-1.5 overflow-y-auto rounded-2xl border border-white/10 bg-[#080D1A] p-2">
                  {inviteCandidates.length === 0 ? (
                    <div className="py-4 text-center text-[11px] text-slate-400">
                      No participants available to invite.
                    </div>
                  ) : (
                    inviteCandidates.map((cand) => (
                      <div
                        key={cand.publicId || cand.uid}
                        className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] px-2 py-1.5"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          {cand.photoUrl ? (
                            <img
                              src={cand.photoUrl}
                              alt={cand.name}
                              className="h-7 w-7 shrink-0 rounded-full object-cover"
                            />
                          ) : cand.avatar ? (
                            <AvatarArt avatar={cand.avatar} size={28} />
                          ) : (
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] font-bold">
                              {cand.name.slice(0, 1).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-white">{cand.name}</div>
                            <div className="text-[10px] text-slate-400">
                              {cand.fromSeatIndex !== undefined
                                ? `Seat ${cand.fromSeatIndex + 1}`
                                : 'Listening'}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label={`Invite ${cand.name}`}
                          onClick={() => {
                            onSendSeatInvite(
                              activeRoom.id,
                              cand.publicId || cand.uid,
                              emptySeatMenuIndex
                            );
                            closeSeatMenu();
                          }}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white transition hover:bg-violet-500 active:scale-95"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Centered Redesigned Voice Room User Profile Popup (Inspired by Reference, Real Cover Photo, No Direct Make Admin/Co-Owner) */}
      {actionTarget && (() => {
        const targetIds = [actionTarget.uid, actionTarget.avatar.publicId].filter(Boolean) as string[];
        const isSelfTarget = targetIds.includes(userUid);
        const isAlreadyFriend = friends.some(
          (f) => targetIds.includes(f.uid) || (f.publicId ? targetIds.includes(f.publicId) : false)
        );
        const isOutgoingPending = outgoingPendingFriendUids.some((id) => targetIds.includes(id));
        const targetSeatedObj = activeRoom.seats.find(
          (s) => s.occupant && (targetIds.includes(s.occupant.uid) || (s.occupant.publicId ? targetIds.includes(s.occupant.publicId) : false))
        );
        const canModTarget = canModerateRoomTargetUi(
          actionTarget.uid,
          actionTarget.avatar.publicId,
          actionTarget.avatar.accountRole
        );
        const targetCharmInfo = getCharmLevelInfo(actionTarget.charm);
        const targetRole = resolveRoomRoleForUid(activeRoom, actionTarget.uid, actionTarget.avatar.publicId);

        const closeCard = () => {
          setActionTarget(null);
          setShowCardReplyInput(false);
          setShowProfileActionsMenu(false);
          setShowSeatCpPicker(false);
          setInviteSeatPickerTarget(null);
          setCardReplyDraft('');
        };

        return (
          <div
            onClick={closeCard}
            role="presentation"
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-[348px] overflow-hidden rounded-[28px] border border-cyan-400/25 bg-[#0D1526] text-white shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
            >
              {/* Actual User Cover Photo or OG VELOCITY Default Cover (No 3D illustration) */}
              <div
                className="relative h-28 w-full"
                style={
                  actionTarget.avatar.coverUrl
                    ? {
                        backgroundImage: `linear-gradient(180deg, rgba(7,11,20,0.18), rgba(13,21,38,0.85)), url(${actionTarget.avatar.coverUrl})`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                      }
                    : {
                        background:
                          'radial-gradient(circle at 22% 28%, rgba(139,92,246,0.52), transparent 58%), radial-gradient(circle at 80% 30%, rgba(34,211,238,0.34), transparent 55%), linear-gradient(135deg, #090F22 0%, #161036 55%, #0D1B35 100%)',
                      }
                }
              >
                {/* Top-Right Three-Dot Actions Menu + Close */}
                <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowProfileActionsMenu((v) => !v)}
                    aria-label="More User Actions"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-xs transition hover:bg-black/65"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={closeCard}
                    aria-label="Close Profile Card"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-xs transition hover:bg-black/65"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Slim Frosted Rose/Pink CP Banner on Cover Photo (No Blessing / No Love Counter) */}
                {actionTarget.avatar.cpPartner && (
                  <button
                    type="button"
                    onClick={() => openCpPartnerProfileFromCard(actionTarget)}
                    title={`CP with ${actionTarget.avatar.cpPartner.partnerName}`}
                    className="absolute right-3 bottom-2.5 z-10 flex items-center gap-2 rounded-full border border-pink-300/45 bg-gradient-to-r from-[#8b2f5d]/75 via-[#a64270]/70 to-[#5e2348]/75 py-0.5 pr-1 pl-2 shadow-[0_4px_14px_rgba(0,0,0,0.4)] backdrop-blur-md transition hover:brightness-110 active:scale-95"
                  >
                    <RingSpriteArt
                      ringNumber={actionTarget.avatar.cpPartner.ringNumber ?? 1}
                      size={26}
                      alt={actionTarget.avatar.cpPartner.ringName || 'CP Ring'}
                    />
                    <span className="truncate text-[10px] font-bold text-pink-100 max-w-[66px]">
                      {actionTarget.avatar.cpPartner.partnerName}
                    </span>
                    <div className="h-6.5 w-6.5 shrink-0 overflow-hidden rounded-full border border-pink-200/80 bg-[#1B122C]">
                      {actionTarget.avatar.cpPartner.partnerPhotoUrl ? (
                        <img
                          src={actionTarget.avatar.cpPartner.partnerPhotoUrl}
                          alt={actionTarget.avatar.cpPartner.partnerName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-[10px] font-black text-pink-200">
                          {actionTarget.avatar.cpPartner.partnerName.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                    </div>
                  </button>
                )}

                {/* Authorized Actions Dropdown (NO Make Admin / Make Co-Owner here) */}
                {showProfileActionsMenu && (
                  <div className="absolute top-12 right-3 z-30 w-44 overflow-hidden rounded-2xl border border-white/15 bg-[#0C1427]/98 py-1 text-xs text-white shadow-2xl backdrop-blur-md">
                    <button
                      type="button"
                      onClick={() => {
                        onInspectUser({
                          avatar: actionTarget.avatar,
                          vipLevel: actionTarget.vipLevel,
                          charm: actionTarget.charm,
                          cpPartner: actionTarget.avatar.cpPartner ?? null,
                          ringNumber: actionTarget.avatar.cpPartner?.ringNumber ?? 1,
                          roomId: activeRoom.id,
                          roomTitle: activeRoom.title,
                        });
                        closeCard();
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left font-semibold hover:bg-white/10"
                    >
                      <UserCheck className="h-3.5 w-3.5 text-cyan-300" />
                      <span>View Full Profile</span>
                    </button>

                    {!isSelfTarget && (
                      <button
                        type="button"
                        onClick={() => {
                          onMessageUser(actionTarget.uid, actionTarget.name);
                          closeCard();
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left font-semibold hover:bg-white/10"
                      >
                        <MessageCircle className="h-3.5 w-3.5 text-violet-300" />
                        <span>Direct Chat</span>
                      </button>
                    )}

                    {onProposeCp && !isSelfTarget && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowProfileActionsMenu(false);
                          setShowSeatCpPicker((v) => !v);
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left font-semibold hover:bg-white/10"
                      >
                        <Heart className="h-3.5 w-3.5 text-pink-400" />
                        <span>Propose CP</span>
                      </button>
                    )}

                    {!isSelfTarget &&
                      actionTarget.uid !== activeRoom.ownerUid &&
                      !targetSeatedObj &&
                      onSendSeatInvite && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowProfileActionsMenu(false);
                            setInviteSeatPickerTarget((prev) =>
                              prev?.uid === actionTarget.uid ? null : actionTarget
                            );
                          }}
                          className="flex w-full items-center gap-2 px-3 py-2 text-left font-semibold hover:bg-white/10"
                        >
                          <Armchair className="h-3.5 w-3.5 text-cyan-300" />
                          <span>Invite to Seat</span>
                        </button>
                      )}

                    {/* Lift Up (Removes seated user from seat, revokes mic, keeps as listener) */}
                    {canModTarget &&
                      targetSeatedObj &&
                      targetSeatedObj.seatIndex > 0 &&
                      onToggleLiftUser && (
                        <button
                          type="button"
                          onClick={() => {
                            const targetId = actionTarget.avatar.publicId || actionTarget.uid;
                            onToggleLiftUser(activeRoom.id, targetId, true);
                            closeCard();
                          }}
                          className="flex w-full items-center gap-2 px-3 py-2 text-left font-bold text-amber-300 hover:bg-white/10"
                        >
                          <ArrowUpCircle className="h-3.5 w-3.5" />
                          <span>Lift Up (Remove Seat)</span>
                        </button>
                      )}

                    {canModTarget && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            if (actionTarget.seatIndex !== undefined) {
                              onToggleMuteSeat(actionTarget.seatIndex);
                            } else {
                              onToggleMuteByUid(activeRoom.id, actionTarget.uid);
                            }
                            closeCard();
                          }}
                          className="flex w-full items-center gap-2 px-3 py-2 text-left font-semibold hover:bg-white/10"
                        >
                          {actionTarget.isMuted ? (
                            <Mic className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <MicOff className="h-3.5 w-3.5 text-amber-300" />
                          )}
                          <span>{actionTarget.isMuted ? 'Unmute Mic' : 'Mute Mic'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setKickModalTarget({ uid: actionTarget.uid, name: actionTarget.name });
                            setKickKind('15m');
                            setKickReason('');
                            closeCard();
                          }}
                          className="flex w-full items-center gap-2 px-3 py-2 text-left font-bold text-rose-400 hover:bg-rose-500/15"
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                          <span>Kick from Room</span>
                        </button>
                      </>
                    )}

                    {isSelfTarget && userSeatIndex !== null && !(isOwner && userSeatIndex === 0) && (
                      <button
                        type="button"
                        onClick={() => {
                          onLeaveSeat();
                          closeCard();
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left font-bold text-amber-300 hover:bg-white/10"
                      >
                        <ArrowDownCircle className="h-3.5 w-3.5" />
                        <span>Leave Seat</span>
                      </button>
                    )}

                    {onReportUser && !isSelfTarget && (
                      <button
                        type="button"
                        onClick={() => {
                          onReportUser(
                            'user',
                            actionTarget.uid,
                            `Reported ${actionTarget.name} inside ${activeRoom.title}`
                          );
                          notifyAlert(`Reported ${actionTarget.name} to moderation`);
                          closeCard();
                        }}
                        className="flex w-full items-center gap-2 border-t border-white/10 px-3 py-2 text-left font-semibold text-amber-300 hover:bg-white/10"
                      >
                        <Flag className="h-3.5 w-3.5" />
                        <span>Report User</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Card Body */}
              <div className="relative px-4 pt-3 pb-5">
                {/* Overlapping Avatar + Username + Owned Badges Row Below Username + ID Row */}
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      onInspectUser({
                        avatar: actionTarget.avatar,
                        vipLevel: actionTarget.vipLevel,
                        charm: actionTarget.charm,
                        cpPartner: actionTarget.avatar.cpPartner ?? null,
                        ringNumber: actionTarget.avatar.cpPartner?.ringNumber ?? 1,
                        roomId: activeRoom.id,
                        roomTitle: activeRoom.title,
                      });
                      closeCard();
                    }}
                    className="relative -mt-10 shrink-0 overflow-visible"
                    title="Open Full Profile"
                  >
                    <AvatarArt
                      avatar={actionTarget.avatar}
                      size={66}
                      frameId={
                        actionTarget.uid === userUid
                          ? equippedFrameId
                          : actionTarget.avatar.equippedFrameId ||
                            (actionTarget.avatar.seatFrameNumber
                              ? `frame-${actionTarget.avatar.seatFrameNumber}`
                              : undefined)
                      }
                      seatFrameNumber={
                        actionTarget.uid === userUid ? undefined : actionTarget.avatar.seatFrameNumber
                      }
                    />
                    {(isSelfTarget ||
                      Boolean(targetSeatedObj) ||
                      activeRoom.listeners.some((l) => l.uid === actionTarget.uid)) && (
                      <span className="absolute right-1 bottom-1 h-3 w-3 rounded-full border-2 border-white bg-emerald-400 dark:border-[#0D1526]" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <RoomRoleIcon role={targetRole} size={15} />
                      <span
                        className="min-w-0 truncate font-display text-lg font-black text-white"
                        style={getVipNameStyle(actionTarget.vipLevel)}
                      >
                        {actionTarget.name}
                      </span>
                      {actionTarget.vipLevel >= 1 && (
                        <button
                          type="button"
                          onClick={() => onOpenVipModal?.()}
                          className="inline-flex shrink-0 items-center transition hover:scale-105"
                          title={`VIP ${actionTarget.vipLevel}`}
                        >
                          <VipBadgeArt level={actionTarget.vipLevel} size={22} />
                        </button>
                      )}
                      <span
                        className="shrink-0 text-sm leading-none"
                        title={actionTarget.avatar.gender || 'Male'}
                      >
                        {getGenderSymbol(actionTarget.avatar.gender)}
                      </span>
                      <StaffRoleBadge
                        role={actionTarget.uid === userUid ? userRole : actionTarget.avatar.accountRole}
                        isOfficialAdmin={Boolean(
                          actionTarget.avatar.isOfficialAdmin || (actionTarget.uid === userUid && isAppAdmin)
                        )}
                        size="xs"
                      />
                    </div>

                    {/* Owned Badges Compact Row Directly Below Username (Charm) */}
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <ProfileCrownCharmPill
                        level={targetCharmInfo.current.level}
                        pointsLabel={formatCompactNumber(actionTarget.charm)}
                        title={`Charm Lv.${targetCharmInfo.current.level} · ${actionTarget.charm.toLocaleString()} pts`}
                      />
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(actionTarget.uid).catch(() => {});
                          notifyAlert(`Copied ID ${actionTarget.uid}`);
                        }}
                        className="inline-flex items-center gap-1 font-mono-tabular font-semibold hover:text-white"
                      >
                        <span>ID: {actionTarget.uid}</span>
                        <Copy className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>

                {actionTarget.avatar.bio && (
                  <p className="mt-2.5 line-clamp-2 rounded-xl bg-slate-100/90 px-3 py-1.5 text-[11.5px] text-slate-600 dark:bg-white/5 dark:text-slate-300">
                    {actionTarget.avatar.bio}
                  </p>
                )}

                {/* 3 Signature Circular Action Buttons: Flirt | Gift | Add Friend */}
                {!isSelfTarget ? (
                  <div className="mt-5 flex items-center justify-around gap-3">
                    {/* Flirt */}
                    <button
                      type="button"
                      onClick={() => setShowCardReplyInput((v) => !v)}
                      className="flex flex-col items-center gap-1.5 transition active:scale-95"
                    >
                      <span className="flex h-13 w-13 items-center justify-center rounded-full bg-gradient-to-br from-sky-400 to-blue-500 text-white shadow-lg shadow-sky-500/30">
                        <Sparkles className="h-6 w-6" />
                      </span>
                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        Flirt
                      </span>
                    </button>

                    {/* Gift */}
                    <button
                      type="button"
                      onClick={() => {
                        setCustomGiftUid('');
                        setSelectedRecipientUid(actionTarget.uid);
                        setSelectedRecipient(actionTarget.name);
                        setShowGiftDock(true);
                        closeCard();
                      }}
                      className="flex flex-col items-center gap-1.5 transition active:scale-95"
                    >
                      <span className="flex h-13 w-13 items-center justify-center rounded-full bg-gradient-to-br from-rose-400 to-pink-500 text-white shadow-lg shadow-rose-500/30">
                        <Gift className="h-6 w-6" />
                      </span>
                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        Gift
                      </span>
                    </button>

                    {/* Add Friend / Friends / Pending */}
                    {isAlreadyFriend ? (
                      <button
                        type="button"
                        onClick={() => {
                          onMessageUser(actionTarget.uid, actionTarget.name);
                          closeCard();
                        }}
                        className="flex flex-col items-center gap-1.5 transition active:scale-95"
                      >
                        <span className="flex h-13 w-13 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-teal-500 text-white shadow-lg shadow-emerald-500/30">
                          <UserCheck className="h-6 w-6" />
                        </span>
                        <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-300">
                          Friends
                        </span>
                      </button>
                    ) : isOutgoingPending ? (
                      <div className="flex flex-col items-center gap-1.5 opacity-85">
                        <span className="flex h-13 w-13 items-center justify-center rounded-full bg-amber-500/20 text-amber-500 dark:text-amber-300">
                          <Check className="h-6 w-6" />
                        </span>
                        <span className="text-[11px] font-bold text-amber-600 dark:text-amber-300">
                          Pending
                        </span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onAddFriendByUid(actionTarget.avatar.publicId || actionTarget.uid);
                          closeCard();
                        }}
                        className="flex flex-col items-center gap-1.5 transition active:scale-95"
                      >
                        <span className="flex h-13 w-13 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-green-500 text-white shadow-lg shadow-emerald-500/30">
                          <UserPlus className="h-6 w-6" />
                        </span>
                        <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                          Add Friend
                        </span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="mt-4 flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onInspectUser({
                          avatar: actionTarget.avatar,
                          vipLevel: actionTarget.vipLevel,
                          charm: actionTarget.charm,
                          cpPartner: actionTarget.avatar.cpPartner ?? null,
                          ringNumber: actionTarget.avatar.cpPartner?.ringNumber ?? 1,
                          roomId: activeRoom.id,
                          roomTitle: activeRoom.title,
                        });
                        closeCard();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-2xl bg-violet-600 px-4 py-2 text-xs font-bold text-white shadow"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>Open My Profile</span>
                    </button>
                    {userSeatIndex !== null && !(isOwner && userSeatIndex === 0) && (
                      <button
                        type="button"
                        onClick={() => {
                          onLeaveSeat();
                          closeCard();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-2xl border border-amber-400/45 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-600 dark:text-amber-200"
                      >
                        <ArrowDownCircle className="h-3.5 w-3.5" />
                        <span>Leave Seat</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Quick Flirt / Back-Message Bar */}
                {showCardReplyInput && !isSelfTarget && (
                  <div className="mt-3 space-y-2 rounded-2xl border border-sky-400/30 bg-slate-50 p-2.5 dark:bg-[#081020]">
                    <div className="flex flex-wrap gap-1.5">
                      {['Hey! Nice voice ✨', 'Great vibe here 🎵', 'Want to be friends? 💫'].map(
                        (quickLine) => (
                          <button
                            key={quickLine}
                            type="button"
                            onClick={() => {
                              onSendBackMessage(actionTarget.uid, actionTarget.name, quickLine);
                              closeCard();
                            }}
                            className="rounded-full border border-sky-400/30 bg-sky-500/15 px-2.5 py-1 text-[10.5px] font-bold text-sky-700 hover:bg-sky-500/25 dark:text-sky-200"
                          >
                            {quickLine}
                          </button>
                        )
                      )}
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!cardReplyDraft.trim()) return;
                        onSendBackMessage(actionTarget.uid, actionTarget.name, cardReplyDraft);
                        closeCard();
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        value={cardReplyDraft}
                        onChange={(e) => setCardReplyDraft(e.target.value)}
                        placeholder={`Send a flirt or message to ${actionTarget.name}...`}
                        className="ogv-dark-input min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none dark:border-white/15 dark:bg-[#0D162B] dark:text-white"
                      />
                      <button
                        type="submit"
                        className="rounded-xl bg-sky-500 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-sky-400"
                      >
                        Send
                      </button>
                    </form>
                  </div>
                )}

                {/* CP Bond Ring Picker (opened via ... -> Propose CP) */}
                {showSeatCpPicker && onProposeCp && !isSelfTarget && (
                  <div className="mt-3 space-y-2 rounded-2xl border border-rose-400/35 bg-[#0A101D] p-2.5 text-[11px] text-white">
                    {bondRingItems.length === 0 ? (
                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-amber-200">
                          Purchase &amp; own a Ring in the Shop before sending a CP proposal.
                        </div>
                        {onOpenRingShop && (
                          <button
                            type="button"
                            onClick={() => {
                              closeCard();
                              onOpenRingShop();
                            }}
                            className="w-full rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 py-1.5 text-[11px] font-extrabold text-white"
                          >
                            Buy Ring in Shop
                          </button>
                        )}
                      </div>
                    ) : (
                      <>
                        <div className="font-bold text-rose-200">
                          Pick an Owned CP Bond Ring for {actionTarget.name}:
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {bondRingItems.map((ring) => {
                            const rNum = ring.ringNumber ?? 1;
                            const chosen =
                              (bondRingItems.find((r) => r.ringNumber === selectedSeatCpRingNum)
                                ?.ringNumber ?? bondRingItems[0]?.ringNumber) === rNum;
                            return (
                              <button
                                key={ring.id}
                                type="button"
                                onClick={() => setSelectedSeatCpRingNum(rNum)}
                                className={`flex items-center gap-1 rounded-xl border px-2 py-1 ${
                                  chosen
                                    ? 'border-rose-400 bg-rose-500/25 text-white'
                                    : 'border-white/10 bg-[#132038] text-slate-300'
                                }`}
                              >
                                <RingSpriteArt ringNumber={rNum} size={22} alt={ring.name} imageUrl={ring.imageUrl} />
                                <span className="text-[10px] font-bold">#{rNum}</span>
                              </button>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const ringObj =
                              bondRingItems.find((r) => r.ringNumber === selectedSeatCpRingNum) ??
                              bondRingItems[0];
                            if (!ringObj) return;
                            onProposeCp(
                              actionTarget.avatar.publicId || actionTarget.uid,
                              actionTarget.name,
                              actionTarget.avatar.id,
                              ringObj.ringNumber ?? 1,
                              ringObj.name
                            );
                            closeCard();
                          }}
                          className="w-full rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 py-1.5 text-[11px] font-extrabold text-white"
                        >
                          Send Bond Ring Proposal
                        </button>
                      </>
                    )}
                  </div>
                )}

                {/* Invite to Seat Picker */}
                {inviteSeatPickerTarget?.uid === actionTarget.uid && onSendSeatInvite && (() => {
                  const openSeats = activeRoom.seats.filter(
                    (s) => s.seatIndex > 0 && !s.occupant && !s.isLocked
                  );
                  return (
                    <div className="mt-3 space-y-1.5 rounded-2xl border border-cyan-400/35 bg-[#0A101D] p-2.5 text-[11px] text-white">
                      <div className="font-bold text-cyan-200">
                        Invite {actionTarget.name} to an unlocked seat:
                      </div>
                      {openSeats.length === 0 ? (
                        <div className="text-[10.5px] text-slate-400">
                          No unlocked empty guest seats available.
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {openSeats.map((s) => (
                            <button
                              key={s.seatIndex}
                              type="button"
                              onClick={() => {
                                onSendSeatInvite(
                                  activeRoom.id,
                                  actionTarget.avatar.publicId || actionTarget.uid,
                                  s.seatIndex
                                );
                                closeCard();
                              }}
                              className="rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1 font-bold text-cyan-100 hover:bg-cyan-500/30"
                            >
                              Seat #{s.seatIndex + 1}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Invite Friends to Voice Room Modal */}
      {showInviteFriendsModal && (
        <div
          onClick={() => setShowInviteFriendsModal(false)}
          role="presentation"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-violet-200 bg-white p-4 text-slate-900 shadow-2xl dark:border-cyan-400/30 dark:bg-[#0D1526] dark:text-white"
          >
            <div className="flex items-center justify-between border-b border-violet-100 pb-2.5 dark:border-white/10">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">Invite Friends</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Invite friends to {activeRoom.title} (ID {activeRoom.uid})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowInviteFriendsModal(false)}
                aria-label="Close Invite Friends"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="zayro-scroll mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
              {friends.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  No friends yet. Add friends by UID first!
                </p>
              ) : (
                friends.map((fr) => {
                  const av: AvatarConfig = {
                    id: fr.avatarId || fr.uid,
                    uid: fr.uid,
                    publicId: fr.publicId || fr.uid,
                    name: fr.name,
                    handle: `@${fr.name.toLowerCase().replace(/\s+/g, '') || 'user'}`,
                    photoUrl: fr.photoUrl || undefined,
                    equippedFrameId: fr.equippedFrameId ?? null,
                    skinTone: '#D69E76',
                    hairColor: '#1E293B',
                    robeColor: '#7C3AED',
                    accentColor: '#38BDF8',
                    ornament: 'crown',
                  };
                  const isInvited = invitedFriendUids.includes(fr.uid);
                  return (
                    <div
                      key={fr.uid}
                      className="flex items-center justify-between rounded-2xl border border-violet-100 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-[#132038]"
                    >
                      <div className="flex items-center gap-2.5">
                        <AvatarArt avatar={av} size={34} frameId={fr.equippedFrameId ?? undefined} />
                        <div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white">{fr.name}</div>
                          <div className="font-mono-tabular text-[10px] text-slate-500 dark:text-slate-400">
                            {fr.uid} · {fr.status}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isInvited}
                        onClick={() => {
                          onInviteFriendToRoom(activeRoom.id, fr);
                          setInvitedFriendUids((prev) => [...prev, fr.uid]);
                        }}
                        className={`rounded-xl px-3 py-1.5 text-[11px] font-bold whitespace-nowrap ${
                          isInvited
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                            : 'bg-gradient-to-r from-violet-600 to-purple-600 text-white hover:opacity-95 dark:from-cyan-500 dark:to-teal-400 dark:text-slate-950'
                        }`}
                      >
                        {isInvited ? 'Invited' : 'Invite'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Room Photo Preview Modal (Cancel, Change Photo, Caption, Send) */}
      {pendingPhotoPreview && (
        <div
          onClick={() => {
            if (sendingPhoto) return;
            URL.revokeObjectURL(pendingPhotoPreview.previewUrl);
            setPendingPhotoPreview(null);
          }}
          role="presentation"
          className="fixed inset-0 z-[65] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-3 rounded-3xl border border-violet-200 bg-white p-4 text-slate-900 shadow-2xl dark:border-cyan-400/30 dark:bg-[#0D1526] dark:text-white"
          >
            <div className="flex items-center justify-between border-b border-violet-100 pb-2 dark:border-white/10">
              <h3 className="font-display text-sm font-bold">Preview Photo</h3>
              <button
                type="button"
                disabled={sendingPhoto}
                onClick={() => {
                  URL.revokeObjectURL(pendingPhotoPreview.previewUrl);
                  setPendingPhotoPreview(null);
                }}
                aria-label="Cancel Photo"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex max-h-64 items-center justify-center overflow-hidden rounded-2xl border border-violet-100 bg-slate-100 dark:border-white/10 dark:bg-black/50">
              <img
                src={pendingPhotoPreview.previewUrl}
                alt="Selected photo preview"
                className="max-h-64 w-auto object-contain"
              />
            </div>
            <input
              type="text"
              maxLength={120}
              value={pendingPhotoPreview.caption}
              onChange={(e) =>
                setPendingPhotoPreview((prev) =>
                  prev ? { ...prev, caption: e.target.value } : prev
                )
              }
              placeholder="Optional caption..."
              className="h-10 w-full rounded-xl border border-violet-200 bg-slate-50 px-3 text-xs text-slate-900 placeholder-slate-400 focus:border-violet-500 focus:outline-none dark:border-white/15 dark:bg-black/45 dark:text-white dark:focus:border-cyan-400"
            />
            {uploadProgressPct !== null && (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-cyan-400 transition-all"
                  style={{ width: `${Math.min(100, uploadProgressPct)}%` }}
                />
              </div>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={sendingPhoto}
                onClick={() => {
                  URL.revokeObjectURL(pendingPhotoPreview.previewUrl);
                  setPendingPhotoPreview(null);
                }}
                className="h-10 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-bold text-slate-200 hover:bg-white/10 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sendingPhoto}
                onClick={() => roomPhotoInputRef.current?.click()}
                className="h-10 flex-1 rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-3 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50"
              >
                Change Photo
              </button>
              <button
                type="button"
                disabled={sendingPhoto}
                onClick={() => void handleConfirmSendRoomPhoto()}
                className="h-10 flex-1 rounded-xl bg-gradient-to-r from-cyan-400 to-teal-400 px-3 text-xs font-black text-slate-950 disabled:opacity-50"
              >
                {sendingPhoto ? 'Sending...' : 'Send Photo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Redesigned Voice Room Music Player Sheet (Ordered Queue + Song Picker) */}
      {showMusicDrawer && (
        <div
          onClick={() => setShowMusicDrawer(false)}
          role="presentation"
          className="fixed inset-0 z-[65] flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
        >
          {musicViewMode === 'queue' ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative flex h-[78dvh] max-h-[620px] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-cyan-400/30 bg-gradient-to-b from-[#0C1730] via-[#091226] to-[#060C1A] text-white shadow-[0_-12px_40px_rgba(3,10,28,0.85)] sm:rounded-3xl"
            >
              {/* Queue Sheet Header */}
              <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3.5">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono-tabular text-base font-black text-cyan-300">
                    {roomMusicQueue.length}
                  </span>
                  <span className="text-sm font-bold text-white">
                    {roomMusicQueue.length === 1 ? 'song ordered' : 'songs ordered'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMusicDrawer(false)}
                  aria-label="Close Room Music"
                  className="rounded-full p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Queue List or Empty State */}
              <div className="zayro-scroll relative min-h-0 flex-1 overflow-y-auto px-4 py-3">
                {roomMusicQueue.length === 0 ? (
                  <div className="flex h-full min-h-[220px] flex-col items-center justify-center text-center">
                    <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-cyan-400/20 bg-cyan-500/10 text-cyan-300/75 shadow-inner">
                      <Music className="h-8 w-8" />
                    </div>
                    <p className="text-sm font-semibold text-slate-300">No song ordered</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Tap CHOOSE to pick or upload a song for the room
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 pb-20">
                    {roomMusicQueue.map((track, idx) => {
                      const isCurrent = currentMusicTrack?.id === track.id;
                      return (
                        <div
                          key={track.id}
                          className={`flex items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 transition ${
                            isCurrent
                              ? 'border-cyan-400/55 bg-cyan-500/15 shadow-[0_0_18px_rgba(34,211,238,0.18)]'
                              : 'border-white/10 bg-[#0E1B36]/80 hover:border-white/20'
                          }`}
                        >
                          <button
                            type="button"
                            disabled={!canControlMusic}
                            onClick={() =>
                              canControlMusic &&
                              onSyncRoomMusic?.({
                                action: 'play',
                                trackId: track.id,
                                currentTimeSec: 0,
                              })
                            }
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                          >
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono-tabular text-[11px] font-black ${
                                isCurrent
                                  ? 'bg-cyan-400 text-slate-950'
                                  : 'bg-white/10 text-slate-300'
                              }`}
                            >
                              {isCurrent && roomMusic?.isPlaying ? (
                                <Disc3 className="h-4 w-4 animate-spin" style={{ animationDuration: '3s' }} />
                              ) : (
                                idx + 1
                              )}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-extrabold text-white">
                                {track.title}
                              </div>
                              <div className="truncate text-[10px] text-slate-400">
                                {track.artist ? `${track.artist} · ` : ''}
                                {track.addedByName ? `Ordered by ${track.addedByName}` : 'Room Queue'}
                              </div>
                            </div>
                          </button>
                          {canControlMusic && (
                            <button
                              type="button"
                              onClick={() => onSyncRoomMusic?.({ action: 'remove', trackId: track.id })}
                              aria-label="Remove Ordered Song"
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Floating Circular CHOOSE Button */}
                <button
                  type="button"
                  onClick={() => {
                    setMusicViewMode('choose');
                    setShowMusicDrawerVolume(false);
                  }}
                  aria-label="Choose Song"
                  className="fixed right-6 bottom-[132px] z-20 flex h-14 w-14 flex-col items-center justify-center rounded-full border border-cyan-200/60 bg-gradient-to-br from-sky-400 via-cyan-500 to-blue-600 text-slate-950 shadow-[0_8px_24px_rgba(6,182,212,0.55)] transition hover:scale-105 active:scale-95 sm:absolute sm:right-4 sm:bottom-4"
                >
                  <Music className="h-4 w-4" />
                  <span className="mt-0.5 text-[8.5px] font-black tracking-wider uppercase">
                    CHOOSE
                  </span>
                </button>
              </div>

              {/* Optional Collapsible Volume Mix Panel inside Music Sheet */}
              {showMusicDrawerVolume && (
                <div className="shrink-0 space-y-2 border-t border-cyan-400/20 bg-[#0A152C] px-4 py-3">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="rounded-xl border border-white/10 bg-black/35 px-3 py-2">
                      <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-200">
                        <span className="inline-flex items-center gap-1.5">
                          {roomMusicVolume === 0 ? (
                            <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                          ) : (
                            <Music className="h-3.5 w-3.5 text-cyan-300" />
                          )}
                          Music Volume
                        </span>
                        <span className="font-mono-tabular text-cyan-200">
                          {Math.round(roomMusicVolume * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(roomMusicVolume * 100)}
                        onChange={(e) => setRoomMusicVolume(Number(e.target.value) / 100)}
                        aria-label="Room Music Volume"
                        className="w-full accent-cyan-400"
                      />
                    </div>
                    <div className="rounded-xl border border-white/10 bg-black/35 px-3 py-2">
                      <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-200">
                        <span className="inline-flex items-center gap-1.5">
                          {voiceSpeakerVolume === 0 ? (
                            <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                          ) : (
                            <Mic className="h-3.5 w-3.5 text-sky-300" />
                          )}
                          Voice / Mic Volume
                        </span>
                        <span className="font-mono-tabular text-sky-200">
                          {Math.round(voiceSpeakerVolume * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(voiceSpeakerVolume * 100)}
                        onChange={(e) => onChangeVoiceSpeakerVolume?.(Number(e.target.value) / 100)}
                        aria-label="Voice and Mic Volume"
                        className="w-full accent-sky-400"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Bottom Playback Controls & Timeline Bar */}
              <div className="shrink-0 border-t border-white/10 bg-[#081022] px-4 pt-3 pb-4">
                <div className="mb-3 flex items-center justify-around">
                  <button
                    type="button"
                    disabled={!canControlMusic || !currentMusicTrack}
                    onClick={() =>
                      currentMusicTrack &&
                      onSyncRoomMusic?.({
                        action: roomMusic?.isPlaying ? 'pause' : 'play',
                        trackId: currentMusicTrack.id,
                        currentTimeSec: roomMusicAudioRef.current?.currentTime ?? 0,
                      })
                    }
                    aria-label={roomMusic?.isPlaying ? 'Pause Song' : 'Play Song'}
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-cyan-400/40 bg-cyan-500/15 text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-40"
                  >
                    {roomMusic?.isPlaying ? (
                      <Pause className="h-4 w-4" />
                    ) : (
                      <Play className="h-4 w-4 translate-x-0.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={!canControlMusic || roomMusicQueue.length === 0}
                    onClick={() => onSyncRoomMusic?.({ action: 'next' })}
                    aria-label="Next Song"
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/5 text-slate-200 transition hover:bg-white/15 disabled:opacity-40"
                  >
                    <SkipForward className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    disabled={!canControlMusic}
                    onClick={handleCycleRepeatMode}
                    aria-label={`Repeat Mode: ${roomMusicRepeatMode}`}
                    title={`Repeat: ${roomMusicRepeatMode === 'one' ? 'Loop Single' : roomMusicRepeatMode === 'all' ? 'Loop Queue' : 'Off'}`}
                    className={`flex h-10 w-10 items-center justify-center rounded-full border transition disabled:opacity-40 ${
                      roomMusicRepeatMode !== 'off'
                        ? 'border-cyan-400 bg-cyan-500/25 text-cyan-200'
                        : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/15'
                    }`}
                  >
                    {roomMusicRepeatMode === 'one' ? (
                      <Repeat1 className="h-4 w-4" />
                    ) : (
                      <Repeat className="h-4 w-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowMusicDrawerVolume((v) => !v)}
                    aria-label="Toggle Volume Controls"
                    className={`flex h-10 w-10 items-center justify-center rounded-full border transition ${
                      showMusicDrawerVolume
                        ? 'border-cyan-400 bg-cyan-500/25 text-cyan-200'
                        : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/15'
                    }`}
                  >
                    {roomMusicVolume === 0 ? (
                      <VolumeX className="h-4 w-4" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={!canControlMusic || roomMusicQueue.length === 0}
                    onClick={() => onSyncRoomMusic?.({ action: 'prev' })}
                    aria-label="Previous Song"
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/5 text-slate-200 transition hover:bg-white/15 disabled:opacity-40"
                  >
                    <SkipBack className="h-4 w-4" />
                  </button>
                </div>

                {/* Live Timeline Seek Bar (00:00:00 — 00:00:00) */}
                <div className="flex items-center gap-2.5">
                  <span className="font-mono-tabular text-[10px] font-semibold text-slate-400">
                    {formatMusicTimeHMS(musicCurrentSec)}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, Math.floor(musicDurationSec))}
                    value={Math.min(
                      Math.max(1, Math.floor(musicDurationSec)),
                      Math.floor(musicCurrentSec)
                    )}
                    disabled={!canControlMusic || !currentMusicTrack || musicDurationSec <= 0}
                    onChange={(e) => {
                      const nextSec = Number(e.target.value);
                      setMusicCurrentSec(nextSec);
                      if (roomMusicAudioRef.current) {
                        roomMusicAudioRef.current.currentTime = nextSec;
                      }
                      if (canControlMusic) {
                        onSyncRoomMusic?.({ action: 'seek', currentTimeSec: nextSec });
                      }
                    }}
                    aria-label="Seek Song Timeline"
                    className="h-1 flex-1 accent-cyan-400 disabled:opacity-50"
                  />
                  <span className="font-mono-tabular text-[10px] font-semibold text-slate-400">
                    {formatMusicTimeHMS(musicDurationSec)}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            /* Song Picker (CHOOSE) Sheet — Favorite | Shared | Recent */
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex h-[84dvh] max-h-[680px] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-cyan-400/30 bg-gradient-to-b from-[#0C1730] via-[#091226] to-[#060C1A] text-white shadow-[0_-12px_40px_rgba(3,10,28,0.85)] sm:rounded-3xl"
            >
              {/* Picker Header: Back + Search Input */}
              <div className="flex shrink-0 items-center gap-2 border-b border-white/10 px-3.5 py-3">
                <button
                  type="button"
                  onClick={() => setMusicViewMode('queue')}
                  aria-label="Back to Ordered Songs"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-200 hover:bg-white/10"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={musicLibrarySearch}
                    onChange={(e) => setMusicLibrarySearch(e.target.value)}
                    placeholder="Enter a singer's name/song's title"
                    className="h-9 w-full rounded-full border border-white/15 bg-black/45 pr-3 pl-9 text-xs text-white placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
                  />
                </div>
              </div>

              {/* Tabs: Favorite | Shared | Recent */}
              <div className="grid shrink-0 grid-cols-3 border-b border-white/10 bg-[#0A142B]/80">
                {(['favorite', 'shared', 'recent'] as const).map((tabKey) => {
                  const isActive = musicPickerTab === tabKey;
                  const label =
                    tabKey === 'favorite' ? 'Favorite' : tabKey === 'shared' ? 'Shared' : 'Recent';
                  return (
                    <button
                      key={tabKey}
                      type="button"
                      onClick={() => setMusicPickerTab(tabKey)}
                      className={`relative py-2.5 text-xs font-bold transition ${
                        isActive ? 'text-cyan-300' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {label}
                      {isActive && (
                        <span className="absolute right-8 bottom-0 left-8 h-0.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.85)]" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* User-Uploaded Song List */}
              <div className="zayro-scroll min-h-0 flex-1 divide-y divide-white/10 overflow-y-auto px-4">
                {sharedMusicLoading ? (
                  <div className="flex flex-col items-center justify-center py-14 text-xs text-slate-400">
                    <RefreshCw className="mb-2 h-5 w-5 animate-spin text-cyan-400" />
                    <span>Loading songs...</span>
                  </div>
                ) : sharedMusicTracks.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-400/20 bg-cyan-500/10 text-cyan-300">
                      <Music className="h-6 w-6" />
                    </div>
                      <p className="text-xs font-bold text-slate-200">
                      {musicPickerTab === 'favorite'
                        ? 'No favorite songs yet'
                        : musicPickerTab === 'recent'
                          ? 'No recently played songs yet'
                          : 'No official songs available yet'}
                    </p>
                    <p className="mt-1 max-w-[240px] text-[11px] text-slate-400">
                      Official music tracks are curated and published by OG VELOCITY Administrators.
                    </p>
                  </div>
                ) : (
                  sharedMusicTracks.map((track) => (
                    <div
                      key={track.id}
                      className="flex items-center justify-between gap-2.5 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-bold text-white">
                          {track.title}
                        </div>
                        <div className="mt-0.5 truncate text-[10.5px] text-slate-400">
                          {track.artist || 'OG VELOCITY'}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleToggleMusicFavorite(track.id)}
                          aria-label={track.isFavorite ? 'Remove Favorite' : 'Add Favorite'}
                          className="rounded-full p-1.5 transition hover:bg-white/10"
                        >
                          <Heart
                            className={`h-4 w-4 transition ${
                              track.isFavorite
                                ? 'fill-cyan-400 text-cyan-400'
                                : 'text-slate-400 hover:text-cyan-200'
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOrderSharedTrack(track)}
                          className="rounded-full bg-gradient-to-r from-cyan-400 to-sky-500 px-4 py-1.5 text-[11px] font-extrabold text-slate-950 shadow-[0_2px_10px_rgba(34,211,238,0.35)] transition hover:brightness-110 active:scale-95"
                        >
                          Order
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Footer: Refresh */}
              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-white/10 bg-[#081022] px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => void fetchSharedMusicList(musicPickerTab, musicLibrarySearch)}
                  disabled={sharedMusicLoading}
                  className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-4 py-1.5 text-xs font-bold text-cyan-300 transition hover:bg-cyan-500/20 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${sharedMusicLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>

                {onOpenMusicLibrary && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMusicDrawer(false);
                      onOpenMusicLibrary();
                    }}
                    className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-slate-300 hover:text-white"
                  >
                    Library ({userMusicTracks.length})
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mic Request Queue Modal (Host / Room Admin / Official App Admin) */}
      {showMicRequestsDrawer && (
        <div
          onClick={() => setShowMicRequestsDrawer(false)}
          role="presentation"
          className="fixed inset-0 z-[65] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-3 rounded-3xl border border-violet-200 bg-white p-4 text-slate-900 shadow-2xl dark:border-amber-400/35 dark:bg-[#0E1328] dark:text-white"
          >
            <div className="flex items-center justify-between border-b border-violet-100 pb-2.5 dark:border-white/10">
              <div className="flex items-center gap-2">
                <Mic className="h-4 w-4 text-amber-500 dark:text-amber-300" />
                <div>
                  <h3 className="font-display text-sm font-bold">Mic Requests</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {pendingMicRequests.length} waiting in queue
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {hasDealAuthority && (
                  <button
                    type="button"
                    onClick={() => {
                      onToggleMicRequestMode?.(activeRoom.id, !micRequestMode);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-[10.5px] font-bold ${
                      micRequestMode
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300'
                    }`}
                  >
                    {micRequestMode ? 'Mode: ON' : 'Mode: OFF'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowMicRequestsDrawer(false)}
                  aria-label="Close Mic Requests"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="zayro-scroll max-h-72 space-y-2 overflow-y-auto pr-1">
              {pendingMicRequests.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  No pending mic requests right now.
                </p>
              ) : (
                pendingMicRequests.map((req) => (
                  <div
                    key={req.requestId || req.userId}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-violet-100 bg-slate-50 px-3 py-2.5 dark:border-white/10 dark:bg-[#141A33]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-bold text-slate-900 dark:text-white">{req.name}</span>
                        {(req.vipLevel ?? 0) >= 1 && (
                          <VipBadgeArt level={req.vipLevel ?? 0} size={14} />
                        )}
                      </div>
                      <div className="mt-0.5 text-[10.5px] text-slate-400">
                        ID {req.publicId || req.userId}
                        {typeof req.preferredSeatIndex === 'number'
                          ? ` · Seat #${req.preferredSeatIndex + 1}`
                          : ' · Any open seat'}
                      </div>
                    </div>

                    {hasDealAuthority && (
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onRespondMicRequest?.(activeRoom.id, {
                              requestId: req.requestId,
                              targetUid: req.userId,
                              accept: true,
                              seatIndex: req.preferredSeatIndex ?? undefined,
                            });
                          }}
                          className="rounded-xl bg-emerald-500 px-3 py-1.5 text-[11px] font-black text-slate-950 hover:bg-emerald-400"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onRespondMicRequest?.(activeRoom.id, {
                              requestId: req.requestId,
                              targetUid: req.userId,
                              accept: false,
                            });
                          }}
                          className="rounded-xl bg-rose-500/25 px-3 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-500/40"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {lightboxPhoto && (
        <div
          onClick={() => setLightboxPhoto(null)}
          role="presentation"
          className="fixed inset-0 z-[65] flex flex-col items-center justify-center gap-3 bg-black/88 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-lg items-center justify-end gap-2"
          >
            {lightboxPhoto.senderUid && lightboxPhoto.senderUid !== userUid && onReportUser && (
              <button
                type="button"
                onClick={() => {
                  onReportUser(
                    'user',
                    lightboxPhoto.senderUid!,
                    `Reported room chat photo from ${lightboxPhoto.senderName || lightboxPhoto.senderUid} in ${activeRoom.title}`
                  );
                  notifyAlert('Photo reported to moderation.');
                  setLightboxPhoto(null);
                }}
                className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/20 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/35"
              >
                <Flag className="h-3.5 w-3.5" />
                Report
              </button>
            )}
            {lightboxPhoto.messageId &&
              onDeleteRoomMessage &&
              (lightboxPhoto.senderUid === userUid || hasDealAuthority) && (
                <button
                  type="button"
                  onClick={() => {
                    void onDeleteRoomMessage(activeRoom.id, lightboxPhoto.messageId!);
                    setLightboxPhoto(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-rose-400/40 bg-rose-500/25 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500 hover:text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              )}
            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              aria-label="Close photo"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <img
            src={lightboxPhoto.url}
            alt="Full preview"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[80dvh] max-w-full rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}

      {/* Voice Room Rules Modal */}
      {showRegulationModal && (
        <div
          onClick={() => setShowRegulationModal(false)}
          role="presentation"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-violet-200 bg-white p-5 text-slate-900 shadow-2xl dark:border-purple-400/35 dark:bg-[#120A24] dark:text-white"
          >
            <div className="flex items-center justify-between border-b border-violet-100 pb-3 dark:border-white/10">
              <div className="flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-violet-600 dark:text-amber-300" />
                <h3 className="font-display text-base font-extrabold text-violet-700 dark:text-amber-300">
                  Voice Room Rules
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowRegulationModal(false)}
                aria-label="Close Voice Room Rules"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600 dark:text-slate-200">
              <div className="rounded-xl border border-violet-100 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-white/5">
                <span className="font-bold text-violet-700 dark:text-cyan-300">1. Respect Everyone:</span> Be courteous to hosts, speakers, and listeners at all times.
              </div>
              <div className="rounded-xl border border-violet-100 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-white/5">
                <span className="font-bold text-violet-700 dark:text-cyan-300">2. Safe Conduct:</span> Harassment, hate speech, explicit content, or illegal topics are strictly prohibited.
              </div>
              <div className="rounded-xl border border-violet-100 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-white/5">
                <span className="font-bold text-violet-700 dark:text-cyan-300">3. No Spam or Scams:</span> External scam links, phishing, or unauthorized payment solicitations are banned.
              </div>
              <div className="rounded-xl border border-violet-100 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-white/5">
                <span className="font-bold text-violet-700 dark:text-cyan-300">4. Privacy & Guardianship:</span> Protect personal information; minors may only participate with guardian awareness.
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowRegulationModal(false)}
              className="mt-4 w-full rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 py-2.5 text-xs font-extrabold text-white transition hover:brightness-110 dark:from-purple-500 dark:to-fuchsia-500"
            >
              Got It
            </button>
          </div>
        </div>
      )}

      {/* Explicit Unjoin Permanent Room Membership Confirmation Modal */}
      {showUnjoinConfirm && (
        <div
          onClick={() => setShowUnjoinConfirm(false)}
          role="presentation"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-rose-200 bg-white p-5 text-slate-900 shadow-2xl dark:border-rose-400/35 dark:bg-[#120A24] dark:text-white"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-white/10">
              <div className="flex items-center gap-2">
                <LogOut className="h-4 w-4 text-rose-500 dark:text-rose-400" />
                <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  Unjoin Room Membership?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowUnjoinConfirm(false)}
                aria-label="Close Unjoin Dialog"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              You are currently a permanent member of{' '}
              <span className="font-bold text-slate-900 dark:text-white">{activeRoom.title}</span>. Exiting the room,
              logging out, or refreshing will never remove your membership — only confirming below
              will unjoin you.
            </p>
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowUnjoinConfirm(false)}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-100 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-200 dark:border-white/15 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUnjoinConfirm(false);
                  if (onUnjoinRoomMembership) {
                    void onUnjoinRoomMembership(activeRoom.id);
                  } else {
                    onToggleRoomMember(activeRoom.id);
                  }
                }}
                className="flex-1 rounded-xl bg-gradient-to-r from-rose-500 to-pink-600 py-2.5 text-xs font-extrabold text-white shadow hover:brightness-110"
              >
                Confirm Unjoin
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Dedicated PK Settings & Control Panel Modal */}
      {showPkSettingsModal && activeRoom && (() => {
        const livePk = activeRoom.pkState;
        const isLive = Boolean(livePk?.active);
        const isRunning = Boolean(livePk?.running);
        const selectedMode = isLive ? (livePk?.mode ?? pkDraftMode) : pkDraftMode;
        const selectedFormat = selectedMode === 'voting'
          ? '1v1'
          : isLive
            ? (livePk?.format ?? pkDraftFormat)
            : pkDraftFormat;
        const selectedDuration = isLive ? (livePk?.durationMinutes ?? pkDraftDuration) : pkDraftDuration;
        const pinkTeamUids = livePk?.pinkTeamUids ?? [];
        const blueTeamUids = livePk?.blueTeamUids ?? [];
        const inPink = pinkTeamUids.includes(userUid);
        const inBlue = blueTeamUids.includes(userUid);
        const seatedParticipants = activeRoom.seats.filter((s) => Boolean(s.occupant));

        const applyMode = (mode: 'gifting' | 'voting') => {
          setPkDraftMode(mode);
          if (mode === 'voting') setPkDraftFormat('1v1');
          if (isLive && hasDealAuthority && !isRunning) {
            onSetPkConfig(activeRoom.id, {
              mode,
              ...(mode === 'voting' ? { format: '1v1' as const } : {}),
            });
          }
        };

        const applyFormat = (format: '1v1' | 'multiplayer') => {
          setPkDraftFormat(format);
          if (isLive && hasDealAuthority && !isRunning) {
            onSetPkConfig(activeRoom.id, { format });
          }
        };

        const applyDuration = (mins: 3 | 5 | 10 | 15 | 30 | 45 | 60) => {
          setPkDraftDuration(mins);
          if (isLive && hasDealAuthority && !isRunning) {
            onSetPkConfig(activeRoom.id, { durationMinutes: mins });
          }
        };

        return (
          <div
            onClick={() => setShowPkSettingsModal(false)}
            role="presentation"
            className="fixed inset-0 z-[72] flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[86dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-violet-200 bg-white text-slate-900 shadow-2xl dark:border-rose-400/35 dark:bg-[#0C1224] dark:text-white dark:shadow-[0_20px_60px_rgba(0,0,0,0.75)]"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-violet-100 bg-gradient-to-r from-rose-50 via-violet-50 to-sky-50 px-4 py-3 dark:border-white/10 dark:from-rose-500/20 dark:via-purple-500/15 dark:to-sky-500/20">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 to-sky-500 text-white shadow">
                    <Swords className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-black tracking-wide text-slate-900 dark:text-white">
                      PK Settings &amp; Controls
                    </h3>
                    <p className="text-[10px] text-slate-500 dark:text-slate-300">
                      {isRunning
                        ? 'Live PK battle in progress'
                        : isLive
                          ? 'PK stage is open — configure or start round'
                          : 'Configure mode, teams, duration & launch PK'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPkSettingsModal(false)}
                  aria-label="Close PK Settings"
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:border-white/15 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/15 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Scrollable Settings Body */}
              <div className="flex-1 space-y-4 overflow-y-auto p-4">
                {/* 1. PK Mode */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                      PK Mode
                    </span>
                    {isRunning && (
                      <span className="text-[10px] font-semibold text-amber-300">
                        Locked while running
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!hasDealAuthority || isRunning}
                      onClick={() => applyMode('gifting')}
                      className={`flex flex-col items-start rounded-2xl border px-3 py-2.5 text-left transition disabled:opacity-55 ${
                        selectedMode === 'gifting'
                          ? 'border-pink-400 bg-gradient-to-br from-pink-500/25 to-rose-600/20 text-white shadow-[0_0_14px_rgba(236,72,153,0.3)]'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <span className="text-xs font-extrabold">Gifting PK</span>
                      <span className="mt-0.5 text-[10px] text-slate-300">
                        Score by Charm gifts
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={!hasDealAuthority || isRunning}
                      onClick={() => applyMode('voting')}
                      className={`flex flex-col items-start rounded-2xl border px-3 py-2.5 text-left transition disabled:opacity-55 ${
                        selectedMode === 'voting'
                          ? 'border-sky-400 bg-gradient-to-br from-sky-500/25 to-blue-600/20 text-white shadow-[0_0_14px_rgba(56,189,248,0.3)]'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <span className="text-xs font-extrabold">Voting PK</span>
                      <span className="mt-0.5 text-[10px] text-slate-300">
                        1v1 audience vote battle
                      </span>
                    </button>
                  </div>
                </div>

                {/* 2. PK Format (Gifting PK) */}
                {selectedMode === 'gifting' && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                      Battle Format
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={!hasDealAuthority || isRunning}
                        onClick={() => applyFormat('1v1')}
                        className={`rounded-xl border px-3 py-2 text-xs font-extrabold transition disabled:opacity-55 ${
                          selectedFormat === '1v1'
                            ? 'border-amber-300 bg-amber-400/25 text-amber-100'
                            : 'border-white/10 bg-white/5 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        1v1 PK Mode
                      </button>
                      <button
                        type="button"
                        disabled={!hasDealAuthority || isRunning}
                        onClick={() => applyFormat('multiplayer')}
                        className={`rounded-xl border px-3 py-2 text-xs font-extrabold transition disabled:opacity-55 ${
                          selectedFormat === 'multiplayer'
                            ? 'border-cyan-300 bg-cyan-400/25 text-cyan-100'
                            : 'border-white/10 bg-white/5 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        Multiplayer PK (4v4)
                      </button>
                    </div>
                  </div>
                )}

                {/* 3. PK Duration / Time Selection */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                    PK Duration
                  </span>
                  <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
                    {([3, 5, 10, 15, 30, 45, 60] as const).map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        disabled={!hasDealAuthority || isRunning}
                        onClick={() => applyDuration(mins)}
                        className={`rounded-xl border py-1.5 font-mono-tabular text-[11px] font-bold transition disabled:opacity-50 ${
                          selectedDuration === mins
                            ? 'border-amber-300 bg-amber-400 text-slate-950 shadow'
                            : 'border-white/10 bg-white/5 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                </div>

                {/* 4. Team Selection */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                    Team Selection
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onJoinPkTeam(activeRoom.id, 'pink');
                      }}
                      className={`flex items-center justify-between rounded-2xl border px-3 py-2.5 text-xs font-extrabold transition ${
                        inPink
                          ? 'border-pink-300 bg-gradient-to-r from-pink-500 to-rose-500 text-white shadow'
                          : 'border-pink-400/35 bg-pink-500/15 text-pink-100 hover:bg-pink-500/25'
                      }`}
                    >
                      <span>Pink Team</span>
                      <span className="font-mono-tabular text-[11px] opacity-90">
                        {pinkTeamUids.length}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onJoinPkTeam(activeRoom.id, 'blue');
                      }}
                      className={`flex items-center justify-between rounded-2xl border px-3 py-2.5 text-xs font-extrabold transition ${
                        inBlue
                          ? 'border-sky-300 bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow'
                          : 'border-sky-400/35 bg-sky-500/15 text-sky-100 hover:bg-sky-500/25'
                      }`}
                    >
                      <span>Blue Team</span>
                      <span className="font-mono-tabular text-[11px] opacity-90">
                        {blueTeamUids.length}
                      </span>
                    </button>
                  </div>
                </div>

                {/* 5. Participants On Stage & PK Invitation */}
                <div className="space-y-2 rounded-2xl border border-white/10 bg-[#080D1B] p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-200">
                      Seated Participants ({seatedParticipants.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowPkSettingsModal(false);
                        setShowInviteFriendsModal(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-500/20 px-2.5 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/30"
                    >
                      <UserPlus className="h-3 w-3" />
                      <span>Invite Friends</span>
                    </button>
                  </div>
                  {seatedParticipants.length === 0 ? (
                    <p className="text-[11px] text-slate-400">
                      No speakers seated yet. Tap any seat in the room to join.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {seatedParticipants.map((seat) => {
                        const occ = seat.occupant!;
                        const side =
                          pinkTeamUids.includes(occ.uid) || (seat.seatIndex >= 2 && seat.seatIndex <= 5)
                            ? 'pink'
                            : blueTeamUids.includes(occ.uid) || (seat.seatIndex >= 6 && seat.seatIndex <= 9)
                              ? 'blue'
                              : null;
                        return (
                          <span
                            key={`pk-part-${seat.seatIndex}`}
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                              side === 'pink'
                                ? 'border-pink-400/40 bg-pink-500/15 text-pink-100'
                                : side === 'blue'
                                  ? 'border-sky-400/40 bg-sky-500/15 text-sky-100'
                                  : 'border-white/15 bg-white/5 text-slate-200'
                            }`}
                          >
                            <span>S{seat.seatIndex + 1}</span>
                            <span className="max-w-[90px] truncate">{occ.name}</span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Footer Action Buttons (Owner / Co-Owner / Room Admin) */}
              <div className="border-t border-white/10 bg-[#080E1E] p-3.5">
                {hasDealAuthority ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {!isLive ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onSetPkConfig(activeRoom.id, {
                              mode: selectedMode,
                              format: selectedFormat,
                              durationMinutes: selectedDuration,
                            });
                            setShowPkSettingsModal(false);
                          }}
                          className="flex-1 rounded-xl border border-white/15 bg-white/10 py-2.5 text-xs font-extrabold text-white hover:bg-white/15"
                        >
                          Open PK Stage
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onStartPk(activeRoom.id, {
                              mode: selectedMode,
                              format: selectedFormat,
                              durationMinutes: selectedDuration,
                            });
                            setShowPkSettingsModal(false);
                          }}
                          className="flex-1 rounded-xl bg-gradient-to-r from-pink-500 via-rose-500 to-sky-500 py-2.5 text-xs font-black text-white shadow-lg hover:brightness-110"
                        >
                          Start PK Battle
                        </button>
                      </>
                    ) : !isRunning ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onStartPk(activeRoom.id, {
                              mode: selectedMode,
                              format: selectedFormat,
                              durationMinutes: selectedDuration,
                            });
                            setShowPkSettingsModal(false);
                          }}
                          className="flex-1 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 py-2.5 text-xs font-black text-slate-950 shadow-lg hover:brightness-110"
                        >
                          {livePk?.lastResult ? 'Start New Round' : 'Start PK Battle'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (onClosePk) {
                              onClosePk(activeRoom.id);
                            } else {
                              onTogglePkActive(activeRoom.id);
                            }
                            setShowPkSettingsModal(false);
                          }}
                          className="rounded-xl border border-rose-400/40 bg-rose-500/20 px-4 py-2.5 text-xs font-extrabold text-rose-100 hover:bg-rose-500/35"
                        >
                          Close PK
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onEndPk(activeRoom.id);
                            setShowPkSettingsModal(false);
                          }}
                          className="flex-1 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 py-2.5 text-xs font-black text-white shadow hover:brightness-110"
                        >
                          End Current Round
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (onClosePk) {
                              onClosePk(activeRoom.id);
                            } else {
                              onTogglePkActive(activeRoom.id);
                            }
                            setShowPkSettingsModal(false);
                          }}
                          className="rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-extrabold text-slate-100 hover:bg-rose-500/30"
                        >
                          Close PK
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowPkSettingsModal(false)}
                    className="w-full rounded-xl bg-white/10 py-2.5 text-xs font-extrabold text-white hover:bg-white/15"
                  >
                    Done
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}
      {/* Clickable Relationship / CP Details Modal */}
      <RelationshipDetailsModal
        details={selectedRelDetails}
        onClose={() => setSelectedRelDetails(null)}
        onInspectUserById={(uid) => {
          const matchedSeat = activeRoom?.seats.find(
            (s) => s.occupant && (s.occupant.uid === uid || s.occupant.publicId === uid)
          );
          if (matchedSeat?.occupant) {
            setSelectedRelDetails(null);
            onInspectUser({
              avatar: matchedSeat.occupant,
              vipLevel: matchedSeat.vipLevel ?? 0,
              charm: matchedSeat.charmValue ?? 0,
            });
          } else if (selectedRelDetails) {
            const person =
              selectedRelDetails.userA.uid === uid || selectedRelDetails.userA.publicId === uid
                ? selectedRelDetails.userA
                : selectedRelDetails.userB;
            setSelectedRelDetails(null);
            onInspectUser({
              avatar: {
                id: person.publicId || person.uid,
                uid: person.uid,
                publicId: person.publicId || person.uid,
                name: person.name,
                handle: `@${person.name.toLowerCase().replace(/\s+/g, '')}`,
                photoUrl: person.photoUrl ?? undefined,
                equippedFrameId: person.equippedFrameId ?? null,
                skinTone: '#D69E76',
                hairColor: '#1E293B',
                robeColor: '#7C3AED',
                accentColor: '#38BDF8',
                ornament: 'crown',
              },
              vipLevel: 0,
              charm: 0,
            });
          }
        }}
      />

      {/* 2-Option Room-Scoped Kick Dialog (15-Minute vs Permanent) */}
      {kickModalTarget && activeRoom && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => !kickingSubmitting && setKickModalTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-3.5 rounded-3xl border border-rose-400/30 bg-[#120D22] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-500/20 text-rose-400">
                  <UserMinus className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="font-display text-sm font-extrabold">
                    Kick {kickModalTarget.name}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Affects this voice room only (never global account)
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={kickingSubmitting}
                onClick={() => setKickModalTarget(null)}
                className="rounded-full p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => setKickKind('15m')}
                className={`rounded-2xl border p-3 text-left transition ${
                  kickKind === '15m'
                    ? 'border-amber-400 bg-amber-500/15'
                    : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                }`}
              >
                <div className="text-xs font-extrabold text-amber-300">15-Minute Kick</div>
                <div className="mt-0.5 text-[11px] text-slate-300">
                  Removes user from room immediately and blocks re-entry for 15 minutes.
                </div>
              </button>
              <button
                type="button"
                onClick={() => setKickKind('permanent')}
                className={`rounded-2xl border p-3 text-left transition ${
                  kickKind === 'permanent'
                    ? 'border-rose-400 bg-rose-500/20'
                    : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                }`}
              >
                <div className="text-xs font-extrabold text-rose-300">Permanent Kick</div>
                <div className="mt-0.5 text-[11px] text-slate-300">
                  Permanently blocks user from re-entering this voice room until unbanned.
                </div>
              </button>
            </div>

            <input
              type="text"
              maxLength={120}
              value={kickReason}
              onChange={(e) => setKickReason(e.target.value)}
              placeholder="Optional reason..."
              className="h-10 w-full rounded-xl border border-white/15 bg-black/40 px-3 text-xs text-white placeholder-slate-400 focus:border-rose-400 focus:outline-none"
            />

            <div className="flex gap-2">
              <button
                type="button"
                disabled={kickingSubmitting}
                onClick={() => setKickModalTarget(null)}
                className="flex-1 rounded-xl border border-white/15 bg-white/5 py-2.5 text-xs font-bold text-slate-200 hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={kickingSubmitting}
                onClick={async () => {
                  setKickingSubmitting(true);
                  try {
                    await onKickUser(
                      activeRoom.id,
                      kickModalTarget.uid,
                      kickModalTarget.name,
                      kickKind,
                      kickReason.trim() || undefined
                    );
                    setKickModalTarget(null);
                  } finally {
                    setKickingSubmitting(false);
                  }
                }}
                className="flex-1 rounded-xl bg-rose-500 py-2.5 text-xs font-extrabold text-white shadow hover:bg-rose-400 disabled:opacity-50"
              >
                {kickingSubmitting
                  ? 'Kicking...'
                  : kickKind === 'permanent'
                    ? 'Confirm Permanent Kick'
                    : 'Confirm 15m Kick'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Room Chest Bottom Sheet (8 Chests — 6 Normal + 2 Exclusive VIP Crown Chests) */}
      <RoomChestPanel
        open={showRoomChestPanel}
        onClose={() => setShowRoomChestPanel(false)}
        snapshot={roomChestSnapshot}
        loading={roomChestLoading}
        error={roomChestError}
        onRetry={() => void loadRoomChests()}
        claimingSlot={claimingRoomChestSlot}
        onClaimSlot={handleClaimRoomChestSlot}
        onOpenVipModal={onOpenVipModal}
      />

      {/* Essential Error Alert (floats unobtrusively near bottom dock, never above owner seat or shifting layout) */}
      {roomAlertNotice && (
        <div className="pointer-events-none fixed inset-x-4 bottom-24 z-[70] mx-auto max-w-md">
          <div
            role="alert"
            className="pointer-events-auto flex items-center justify-between gap-2 rounded-xl border border-amber-400/45 bg-amber-950/92 px-3 py-2 text-[11px] font-semibold text-amber-100 shadow-2xl backdrop-blur-md"
          >
            <span>{roomAlertNotice}</span>
            <button
              type="button"
              onClick={() => setRoomAlertNotice(null)}
              aria-label="Dismiss alert"
              className="shrink-0 rounded-full p-0.5 text-amber-300/80 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* OG Packet Countdown Indicator Pill */}
      {(() => {
        const countdownPkt = roomOgPackets.find((p) => {
          if (p.status !== 'countdown' || !p.rainStartsAt) return false;
          return Date.parse(p.rainStartsAt) > ogCountdownNowMs;
        });
        if (!countdownPkt || !countdownPkt.rainStartsAt) return null;
        const secsLeft = Math.max(
          1,
          Math.ceil((Date.parse(countdownPkt.rainStartsAt) - ogCountdownNowMs) / 1000)
        );
        return (
          <button
            type="button"
            onClick={() => setActiveOgPacketId(countdownPkt.packetId)}
            className="fixed top-14 left-1/2 z-[64] flex -translate-x-1/2 items-center gap-2 rounded-full border border-amber-300/70 bg-gradient-to-r from-red-700/95 via-amber-600/95 to-red-700/95 px-3.5 py-1.5 text-[11px] font-black text-white shadow-[0_6px_22px_rgba(245,158,11,0.45)] backdrop-blur-md"
          >
            <img
              src="/assets/packets/og_packet_default.png"
              alt="OG Packet"
              className="h-4 w-4 object-contain"
            />
            <span>
              {countdownPkt.senderName}'s {formatCompactNumber(countdownPkt.totalCoins)} OG Packet drops in {secsLeft}s
            </span>
          </button>
        );
      })()}

      {/* Room Level-Up 4–6s Golden/Metallic Celebration Overlay (Non-blocking + Skip) */}
      {roomLevelUpEvent && (
        <div className="pointer-events-none fixed inset-x-3 top-16 z-[74] flex justify-center">
          <div className="pointer-events-auto relative w-full max-w-sm overflow-hidden rounded-2xl border border-amber-300/65 bg-gradient-to-br from-[#1C1306]/96 via-[#291B07]/96 to-[#100A03]/96 p-4 text-center shadow-[0_14px_45px_rgba(245,158,11,0.45)] backdrop-blur-md">
            <button
              type="button"
              onClick={() => onDismissRoomLevelUp?.()}
              className="absolute top-2.5 right-2.5 rounded-full border border-white/20 bg-black/50 px-2.5 py-0.5 text-[10px] font-bold text-amber-100 hover:bg-black/75"
            >
              Skip
            </button>
            {roomLevelUpEvent.animationAssetUrl ? (
              <img
                src={resolveAssetUrl(roomLevelUpEvent.animationAssetUrl)}
                alt="Room Level Up"
                className="mx-auto mb-2 h-16 w-16 rounded-xl object-contain"
              />
            ) : (
              <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full border border-amber-300/70 bg-gradient-to-br from-amber-300 via-yellow-400 to-amber-600 text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.7)]">
                <Crown className="h-6 w-6" />
              </div>
            )}
            <div className="text-[10px] font-black tracking-[0.26em] text-amber-300 uppercase">
              Room Level Upgraded
            </div>
            <div className="mt-1 font-display text-lg font-black text-white">
              Lv.{roomLevelUpEvent.oldLevel} → Lv.{roomLevelUpEvent.newLevel}
            </div>
            <div className="text-xs font-semibold text-amber-100/90">
              {roomLevelUpEvent.roomTitle} · {roomLevelUpEvent.newTitle}
            </div>
            {roomLevelUpEvent.unlockedBenefits.length > 0 && (
              <div className="mt-2 flex flex-wrap justify-center gap-1">
                {roomLevelUpEvent.unlockedBenefits.slice(0, 4).map((perk) => (
                  <span
                    key={perk}
                    className="rounded-full border border-amber-300/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200"
                  >
                    {perk}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Premium Room Entry Effect Banner Queue (Separate from VIP Entry Animation) */}
      {activeEntryEffect && (
        <div className="pointer-events-none fixed inset-x-3 top-32 z-[73] flex justify-center">
          <div
            className="pointer-events-auto relative flex w-full max-w-sm items-center gap-3 overflow-hidden rounded-2xl border border-cyan-300/50 bg-gradient-to-r from-[#0B1228]/95 via-[#181236]/95 to-[#0D1A33]/95 px-3.5 py-2.5 shadow-[0_10px_32px_rgba(34,211,238,0.35)] backdrop-blur-md"
            style={
              activeEntryEffect.accentColor
                ? {
                    borderColor: `${activeEntryEffect.accentColor}AA`,
                    boxShadow: `0 10px 30px ${activeEntryEffect.accentColor}44`,
                  }
                : undefined
            }
          >
            {activeEntryEffect.effectImageUrl ? (
              <img
                src={resolveAssetUrl(activeEntryEffect.effectImageUrl)}
                alt={activeEntryEffect.effectName}
                className="h-11 w-11 shrink-0 rounded-xl border border-white/20 object-cover"
              />
            ) : (
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-300/40 bg-cyan-500/20 text-cyan-200">
                <Sparkles className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-xs font-extrabold text-white">
                  {activeEntryEffect.userName}
                </span>
                {(activeEntryEffect.vipLevel ?? 0) >= 1 && (
                  <VipBadgeArt level={activeEntryEffect.vipLevel ?? 1} size={14} />
                )}
              </div>
              <div className="truncate text-[10.5px] font-semibold text-cyan-200">
                Entered with {activeEntryEffect.effectName}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onDismissRoomEntryEffect?.()}
              className="shrink-0 rounded-full border border-white/20 bg-black/45 px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:bg-black/75"
            >
              Skip
            </button>
          </div>
        </div>
      )}

      {/* OG Packet Multi-Grab Falling Coin Rain Overlay */}
      <OgPacketRainOverlay
        activeRain={activeOgPacketRain}
        onRainCompleted={(summary) => {
          setActiveOgPacketRain(null);
          onOgRainCompleted?.(summary);
          onRefreshUserAccount?.();
        }}
      />

      {/* OG Packet Voice Room Modals */}
      <OgPacketSendModal
        open={showOgPacketSendModal}
        defaultContext="voice_room"
        roomId={activeRoom.id}
        roomLevel={activeRoom.level ?? 1}
        roomIsPublic={!activeRoom.isRoomLocked && !activeRoom.roomPasscode}
        onClose={() => setShowOgPacketSendModal(false)}
        onOpenShop={() => {
          setShowOgPacketSendModal(false);
          onMinimizeRoom?.();
          if (onOpenOgPacketShop) {
            onOpenOgPacketShop();
          } else {
            onOpenRingShop?.();
          }
        }}
        onSent={(pkt) => {
          setRoomOgPackets((prev) =>
            prev.some((x) => x.packetId === pkt.packetId) ? prev : [pkt, ...prev]
          );
          if (pkt.redeemCode) {
            notifyAlert(`Code OG Packet created: ${pkt.redeemCode}`);
          } else {
            notifyAlert('OG Packet sent to Voice Room!');
          }
          onRefreshUserAccount?.();
        }}
      />

      <OgPacketCodeRedeemModal
        open={showOgPacketCodeModal}
        onClose={() => setShowOgPacketCodeModal(false)}
        onRedeemed={(detail) => {
          setRoomOgPackets((prev) =>
            prev.map((x) => (x.packetId === detail.packet.packetId ? detail.packet : x))
          );
          notifyAlert(
            `Claimed +${formatCompactNumber(detail.packet.myClaimAmount || 0)} OG Coins!`
          );
          onRefreshUserAccount?.();
          setActiveOgPacketId(detail.packet.packetId);
        }}
      />

      <OgPacketDetailModal
        packetId={activeOgPacketId}
        onClose={() => setActiveOgPacketId(null)}
        onClaimed={(detail) => {
          setRoomOgPackets((prev) =>
            prev.map((x) => (x.packetId === detail.packet.packetId ? detail.packet : x))
          );
          onRefreshUserAccount?.();
        }}
      />

      {/* Advanced Report Voice Room Modal (8 categories + up to 10 proof photos) */}
      {activeRoom && (
        <ReportModal
          open={showReportRoomModal}
          targetType="room"
          targetId={activeRoom.uid || activeRoom.id}
          targetName={activeRoom.title}
          authToken={authToken}
          onClose={() => setShowReportRoomModal(false)}
          onSubmitted={(msg) => notifyAlert(msg)}
        />
      )}
      {/* PK Victory Celebration Overlay (1v1 Champion & Multiplayer Top-3) */}
      {activeRoom?.pkState?.lastResult &&
        !activeRoom.pkState.running &&
        activeRoom.pkState.lastResult.roundId !== dismissedPkRoundId &&
        (() => {
          const res = activeRoom.pkState.lastResult;
          const scoresMap = activeRoom.pkState.participantScores || {};
          const pinkUids = new Set(activeRoom.pkState.pinkTeamUids || []);
          const contributors: PkVictoryContributor[] = Object.entries(scoresMap)
            .map(([uid, pts]) => {
              const seatMatch = activeRoom.seats.find(
                (s) => s.occupant && (s.occupant.publicId === uid || s.occupant.uid === uid)
              )?.occupant;
              const team: 'pink' | 'blue' = pinkUids.has(uid) ? 'pink' : 'blue';
              return {
                uid,
                name: seatMatch?.name || uid,
                photoUrl: seatMatch?.photoUrl || null,
                points: Number(pts || 0),
                team,
              };
            })
            .filter((c) => c.points > 0)
            .sort((a, b) => b.points - a.points);
          return (
            <PkVictoryOverlay
              winner={res.winner}
              format={res.format}
              pinkScore={res.pinkScore}
              blueScore={res.blueScore}
              topContributors={contributors}
              onClose={() => setDismissedPkRoundId(res.roundId)}
            />
          );
        })()}
    </div>
  );
};

