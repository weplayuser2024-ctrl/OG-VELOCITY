export type NavSection = 'home' | 'rooms' | 'chat' | 'discover' | 'me';

export type GiftId = string;

export type AuthProvider = 'gmail' | 'google' | 'phone' | 'facebook';

export type ShopCategory =
  | 'ring'
  | 'bubble'
  | 'room-bubble'
  | 'private-bubble'
  | 'frame'
  | 'entry'
  | 'seat-fx'
  | 'room-theme'
  | 'token'
  | 'og_packet';

export type RelationshipTagKey =
  | 'bro'
  | 'bestie'
  | 'sister'
  | 'soulmate'
  | 'lover'
  | 'confident'
  | 'cp_partner';

export interface RelationshipTagSummary {
  id: string;
  tagType: RelationshipTagKey;
  partnerUid: string;
  partnerName: string;
  partnerPhotoUrl?: string | null;
  status: 'pending' | 'active' | 'ended' | 'rejected' | string;
  isIncoming: boolean;
  charmScore: number;
  level: number; // 1..10
  tokenItemId?: string | null;
  tokenCoinValue?: number | null;
  expiresAt?: string | null;
  startedAt: string;
}

export interface RingDistributionChannels {
  coinPurchase: boolean;
  giftSend: boolean;
  eventReward: boolean;
  freeAdminReward: boolean;
}

export interface RingDistributionRecord {
  id: string;
  ringItemId: string;
  ringNumber: number;
  ringName: string;
  recipientUid: string;
  recipientPublicId?: string;
  recipientName?: string;
  channel: 'gift_send' | 'event_reward' | 'free_admin_reward' | string;
  eventId?: string | null;
  eventTitle?: string | null;
  validityDays?: number | null;
  validityKey?: '1d' | '3d' | '7d' | '15d' | '30d' | 'permanent' | string;
  expiresAt?: string | null;
  equippedOnSend?: boolean;
  coinsDeducted?: number;
  status: 'active' | 'revoked' | 'expired' | string;
  effectiveStatus?: 'active' | 'revoked' | 'expired' | string;
  sentByUid?: string | null;
  sentByName?: string | null;
  note?: string | null;
  createdAt: string;
  revokedAt?: string | null;
}

export interface ShopItem {
  id: string;
  name: string;
  category: ShopCategory;
  priceCoins: number;
  previewColor: string;
  description: string;
  imageUrl?: string;
  ringNumber?: number;
  tokenNumber?: number;
  seatFrameNumber?: number;
  chatFrameNumber?: number;
  styleVariant?: string;
  durationDays?: number;
  active?: boolean;
  sortOrder?: number;
  distributionChannels?: RingDistributionChannels;
}

export interface CharmLevelInfo {
  level: number;
  series:
    | 'Unranked'
    | 'Star Series'
    | 'Diamond Series'
    | 'Normal Crown'
    | 'Advanced Crown'
    | 'Hard Crown'
    | 'Supreme Emblem';
  minCharm: number;
}

export interface VipTierInfo {
  level: number;
  minGrowth: number;
  title: string;
  perk: string;
  giftReward?: string;
  frameUnlock?: string;
  accentColor: string;
}

export interface RoomLevelInfo {
  level: number;
  title: string;
  requiredExp: number;
  seats: number;
  memberLimit: string;
  adminSlots: number;
  bgUnlockCount: number;
  bgSlots?: number;
  coOwnerSlots: number;
  tier: number;
  levelUpAnimationUrl?: string | null;
  unlockSummary?: string;
  enabled?: boolean;
}

export interface RoomBackgroundTheme {
  id: string;
  name: string;
  gradient: string;
  imageUrl?: string;
  thumbnailUrl?: string;
  accent: string;
  ambiance: VoiceRoom['ambiance'];
  minLevel?: number;
  priceCoins?: number;
  durationDays?: number | null;
  isFreeRoomReward?: boolean;
  isBranded?: boolean;
  isAnimated?: boolean;
  published?: boolean;
  sortOrder?: number;
}

export interface RoomTaskItem {
  id: string;
  title: string;
  rule: string;
  progress: number;
  target: number;
  rewardExp: number;
  vipDouble: boolean;
  claimed: boolean;
}

export interface MomentPost {
  id: string;
  authorUid: string;
  authorName: string;
  authorPhotoUrl?: string | null;
  authorVipLevel?: number;
  authorEquippedFrameId?: string | null;
  authorIsOfficialAdmin?: boolean;
  authorRole?: string;
  avatarId: string;
  mediaType: 'photo' | 'video';
  mediaUrl?: string;
  caption: string;
  mediaTitle: string;
  mediaGradient: string;
  timestamp: string;
  likes: number;
  liked: boolean;
  visibility?: 'public' | 'selected';
  allowedUids?: string[];
  isGlobal?: boolean;
}

export type BuiltinCustomTitleId =
  | 'pk_king'
  | 'hoster'
  | 'singer'
  | 'cp_master'
  | 'ranking_topper'
  | 'best_couple'
  | 'vip_master'
  | 'pk_queen'
  | 'admin'
  | 'official'
  | 'creater'
  | 'influencer'
  | 'weekly_star'
  | 'rich_user'
  | 'vip_legend'
  | 'gold_king'
  | 'room_prince'
  | 'room_princess'
  | 'the_legend'
  | 'pk_hoster'
  | 'crown_master'
  | 'wanted_user'
  | 'voice_king'
  | 'best_lover'
  | 'love_birds'
  | 'best_bro'
  | 'top_gifter'
  | 'loyal_partner';

export type CustomTitleId = BuiltinCustomTitleId | (string & {});

export type CustomTitleDuration = '1d' | '3d' | '7d' | '15d' | '30d' | 'permanent' | 'custom';

export interface CustomTitleDefinition {
  id: string;
  name: string;
  imageUrl: string;
  enabled: boolean;
  isSystem?: boolean;
  sortOrder: number;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface UserCustomTitle {
  id: CustomTitleId;
  titleId?: CustomTitleId;
  label: string;
  imageUrl: string;
  expiresAt?: string | null;
  assignedAt?: string | null;
  assignedBy?: string | null;
  active?: boolean;
}

export interface CustomTitleAssignmentHistoryItem {
  id: number;
  targetUid: string;
  targetPublicId?: string;
  targetName?: string | null;
  titleId: string;
  titleName: string;
  action: 'assigned' | 'updated' | 'removed' | 'expired' | string;
  expiresAt?: string | null;
  actorUid?: string | null;
  actorName?: string | null;
  note?: string | null;
  createdAt: string;
}

export interface ChatMessageReplyQuote {
  id: string;
  senderName: string;
  text: string;
}

export interface ChatMessageItem {
  id: string;
  senderId: string;
  senderName: string;
  senderRole?: AccountRole;
  senderIsOfficial?: boolean;
  text: string;
  imageUrl?: string;
  audioUrl?: string | null;
  audioDurationSec?: number;
  kind?:
    | 'chat'
    | 'photo'
    | 'private_photo'
    | 'voice'
    | 'deleted'
    | 'sticker'
    | 'gif'
    | 'emote'
    | 'gift'
    | 'room_invite'
    | 'game_invite'
    | 'moment_share'
    | 'auto_friendship'
    | 'og_packet'
    | 'cp_proposal'
    | 'cp_system';
  cpProposalMeta?: {
    proposalId: string;
    status: 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'expired';
    fromUid: string;
    fromName: string;
    fromPhotoUrl?: string | null;
    toUid: string;
    toName: string;
    toPhotoUrl?: string | null;
    ringItemId?: string | null;
    ringNumber: number;
    ringName: string;
    ringImageUrl?: string | null;
    note?: string;
    giftId?: string | null;
    giftName?: string | null;
    giftImageUrl?: string | null;
    giftCost?: number;
    pairGuardCharm?: number;
    createdAt?: string;
    expiresAt?: string | null;
    respondedAt?: string | null;
  } | null;
  ogPacketMeta?: OgPacketChatCardMeta | null;
  privatePhotoMeta?: {
    photoId: string;
    durationSeconds: number;
    status: 'unopened' | 'viewing' | 'expired';
    openedAt?: string | null;
    expiresAt?: string | null;
    expiredAt?: string | null;
    isSelfSender?: boolean;
  } | null;
  momentShareMeta?: {
    momentId: string;
    authorUid?: string;
    authorName?: string;
    authorPhotoUrl?: string | null;
    caption?: string;
    mediaUrl?: string | null;
    mediaType?: string;
  } | null;
  autoGenerated?: boolean;
  deleted?: boolean;
  replyTo?: ChatMessageReplyQuote | null;
  emoteNumber?: number;
  stickerId?: string;
  readAt?: string | null;
  status?: 'sending' | 'sent' | 'delivered' | 'read';
  giftMeta?: {
    giftId: string;
    giftName: string;
    cost?: number;
    giftCost?: number;
    coinsSpent?: number;
    charmValue?: number;
    charmEarned?: number;
    quantity: number;
    customMessage?: string | null;
    artworkUrl?: string | null;
    videoUrl?: string | null;
    giftNumber?: number;
    bonusCoins?: number;
    rarity?: string;
  };
  timestamp: string;
  isSelf: boolean;
  bubbleColor?: string;
  bubbleFrameNumber?: number;
  senderPrivateBubbleId?: string | null;
  senderPrivateBubbleUrl?: string | null;
  senderPrivateBubbleStyle?: string | null;
  senderPrivateBubbleColor?: string | null;
}

export interface ChatThread {
  friendUid: string;
  friendPublicId?: string;
  friendName: string;
  avatarId: string;
  photoUrl?: string;
  friendPhotoUrl?: string;
  friendVipLevel?: number;
  friendRole?: AccountRole;
  friendCustomTitle?: UserCustomTitle | null;
  friendCustomTitles?: UserCustomTitle[];
  equippedFrameId?: string | null;
  isOfficialAdmin?: boolean;
  isOfficialPinned?: boolean;
  status: FriendRecord['status'];
  online?: boolean;
  isTyping?: boolean;
  lastSeenAt?: string | null;
  voiceRoomUid?: string;
  voiceRoomTitle?: string;
  lastMessagePreview?: string;
  lastMessageAt?: string | null;
  unread: number;
  messages: ChatMessageItem[];
}

export interface CoinPackage {
  id: string;
  coins: number;
  baseCoins?: number;
  bonusCoins?: number;
  label: string;
  priceInr: number;
  highlight?: string;
  isFirstTopupBonus?: boolean;
  bonusTag?: string | null;
}

export interface VipPlan {
  id: string;
  name: string;
  durationDays: number;
  priceInr: number;
  grantedVipLevel: number;
  perks: string[];
}

export interface DailyTaskItem {
  id: string;
  title: string;
  subtitle?: string;
  rewardCoins: number;
  progress: number;
  target: number;
  claimed: boolean;
  coverImageUrl?: string;
}

export interface FriendRecord {
  uid: string;
  publicId?: string;
  name: string;
  avatarId: string;
  photoUrl?: string;
  equippedFrameId?: string | null;
  isOfficialAdmin?: boolean;
  vipLevel?: number;
  customTitle?: UserCustomTitle | null;
  status: string;
  activityStatus?: string;
  online?: boolean;
  lastSeenAt?: string | null;
  voiceRoomUid?: string;
  voiceRoomTitle?: string;
  voiceRoomJoinable?: boolean;
  gameActivity?: {
    gameType: string;
    gameLabel: string;
    matchId: string;
    matchCode?: string | null;
    status?: string;
    joinable?: boolean;
  } | null;
  bondTag?: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export type EmoteMotion = 'bounce' | 'sway' | 'shake' | 'pulse';

export interface ActiveEmoteState {
  emoteNumber: number;
  label: string;
  motion: EmoteMotion;
  imageUrl?: string;
  triggeredAt: number;
}

export interface CpPartnerInfo {
  relationshipId?: string;
  partnerUid: string;
  partnerName: string;
  partnerAvatarId: string;
  partnerPhotoUrl?: string | null;
  ringNumber: number;
  ringName: string;
  since: string;
  cpCharm?: number;
  cpLevel?: number;
  customBackgroundUrl?: string | null;
}

export interface CpRequest {
  id: string;
  fromUid: string;
  fromName: string;
  fromAvatarId: string;
  fromPhotoUrl?: string | null;
  toUid: string;
  toName: string;
  toAvatarId: string;
  toPhotoUrl?: string | null;
  ringNumber: number;
  ringName: string;
  status: 'pending' | 'accepted' | 'declined' | 'rejected';
  direction?: 'incoming' | 'outgoing';
  timestamp: string;
  respondedAt?: string | null;
}

export interface VipDecayConfig {
  enabled: boolean;
  graceDays: number;
  mode: 'fixed' | 'percent';
  dailyAmount: number;
  dailyPercent: number;
}

export interface VipPointLedgerRecord {
  id: number;
  userUid: string;
  deltaPoints: number;
  pointsAfter: number;
  vipLevelAfter: number;
  eventType: string;
  reason: string;
  actorUid?: string | null;
  actorPublicId?: string | null;
  createdAt: string;
}

export interface VipSubscriptionHistoryRecord {
  id: number;
  userUid: string;
  userPublicId?: string | null;
  userName?: string | null;
  actionType: string;
  packageId?: string | null;
  packageName?: string | null;
  monthsGranted: number;
  daysGranted: number;
  vipLevelAssigned: number;
  expiresAtBefore?: string | null;
  expiresAtAfter?: string | null;
  reason?: string | null;
  actorUid?: string | null;
  actorPublicId?: string | null;
  actorRole?: string | null;
  createdAt: string;
}

export interface CpRelationshipHistoryRecord {
  id: string;
  partnerUid: string;
  partnerName: string;
  partnerAvatarId: string;
  partnerPhotoUrl?: string | null;
  ringNumber: number;
  ringName: string;
  cpCharm: number;
  status: 'active' | 'ended';
  startedAt: string;
  endedAt?: string | null;
}

export interface AvatarConfig {
  id: string;
  uid: string;
  publicId?: string;
  name: string;
  handle: string;
  bio?: string;
  photoUrl?: string;
  coverUrl?: string;
  gender?: 'Male' | 'Female' | 'Other';
  age?: number;
  country?: string;
  blessing?: number;
  dailyContribution?: number;
  weeklyContribution?: number;
  totalContribution?: number;
  tags?: string[];
  email?: string;
  themeMode?: 'dark' | 'light';
  themeExplicit?: boolean;
  equippedEmoteId?: string | null;
  activeEmote?: ActiveEmoteState;
  cpPartner?: CpPartnerInfo | null;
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
  equippedFrameId?: string | null;
  equippedRingId?: string | null;
  equippedEntryId?: string | null;
  equippedRoomBubbleId?: string | null;
  equippedPrivateBubbleId?: string | null;
  equippedRoomBgId?: string | null;
  lastSeenAt?: string | null;
  seatFrameNumber?: number;
  chatFrameNumber?: number;
  ownedRingNumbers?: number[];
  skinTone: string;
  hairColor: string;
  robeColor: string;
  accentColor: string;
  ornament: 'crown' | 'lotus' | 'halo' | 'visor' | 'crescent' | 'flame';
  isOfficialAdmin?: boolean;
  accountRole?: AccountRole;
  customTitle?: UserCustomTitle | null;
  customTitles?: UserCustomTitle[];
  customVipTitle?: {
    text: string;
    color: string;
    style: string;
  } | null;
  customFrameUrl?: string | null;
  customFrameName?: string | null;
  customFrameRedeemedAt?: string | null;
  customOgPacketCoverUrl?: string | null;
  customRainPacketUrl?: string | null;
  newbieFrameGrantedAt?: string | null;
  equippedProfileAnimationId?: string | null;
  equippedProfileAnimationUrl?: string | null;
  showJoinedRooms?: boolean;
  hideLastSeen?: boolean;
  hideGuardList?: boolean;
  hideServerGiftNotifications?: boolean;
  userLevel?: number;
  userXp?: number;
  isLifted?: boolean;
  liftedAt?: string | null;
}

export type RoomHierarchyRole = 'owner' | 'co_owner' | 'admin' | 'member' | 'visitor';

export interface VoiceSeat {
  seatIndex: number;
  occupant: AvatarConfig | null;
  role: 'owner' | 'co_owner' | 'admin' | 'speaker' | 'empty';
  roomRole?: RoomHierarchyRole;
  isMuted: boolean;
  isSeatMuted?: boolean;
  isLocked: boolean;
  isSpeaking: boolean;
  audioLevel: number;
  isUser?: boolean;
  isLifted?: boolean;
  liftedAt?: string | null;
  giftScore: number;
  charmValue?: number;
  vipLevel?: number;
  bondTag?: string;
  seatEffect?: string;
  activeEmote?: ActiveEmoteState;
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
}

export interface RoomListener {
  uid: string;
  name: string;
  avatarId: string;
  photoUrl?: string | null;
  equippedFrameId?: string | null;
  vipLevel: number;
  charm: number;
  isMuted?: boolean;
  isOfficialAdmin?: boolean;
  accountRole?: AccountRole;
  customTitle?: UserCustomTitle | null;
  isLifted?: boolean;
  liftedAt?: string | null;
  roomRole?: RoomHierarchyRole;
}

export interface SeatInviteNotice {
  inviteId: string;
  roomId: string;
  roomTitle: string;
  seatIndex: number;
  fromUid: string;
  fromName: string;
  fromPhotoUrl?: string | null;
  createdAt: string;
  expiresAt: string;
}

export interface MicRequest {
  requestId?: string;
  userId: string;
  publicId?: string;
  name: string;
  photoUrl?: string | null;
  vipLevel?: number;
  preferredSeatIndex?: number | null;
  requestedAt: string;
}

export interface RoomChatMessage {
  id: string;
  senderUid?: string;
  senderName: string;
  senderColor: string;
  senderRoomRole?: RoomHierarchyRole;
  senderRole?: AccountRole;
  senderIsOfficial?: boolean;
  bubbleColor?: string;
  senderRoomBubbleColor?: string | null;
  bubbleFrameNumber?: number;
  senderRoomBubbleId?: string | null;
  senderRoomBubbleUrl?: string | null;
  senderRoomBubbleStyle?: string | null;
  text: string;
  imageUrl?: string;
  emoteNumber?: number;
  timestamp: string;
  kind: 'chat' | 'gift' | 'system' | 'emote' | 'tag' | 'og_packet' | 'og_packet_top5';
  giftMeta?: {
    txId?: string;
    giftId: string;
    giftName: string;
    giftImageUrl?: string | null;
    quantity: number;
    senderName: string;
    recipientName: string;
    coinsSpent: number;
    coinsCredited?: number;
    charmEarned: number;
    bonusCoins?: number;
    isPackageGift?: boolean;
    customMessage?: string | null;
  } | null;
  ogPacketMeta?: OgPacketChatCardMeta | null;
  ogPacketTop5Meta?: {
    packetId: string;
    senderName: string;
    totalCoins: number;
    totalQty: number;
    grabbers: OgPacketTop5Entry[];
  } | null;
}

export interface RoomPkResult {
  roundId: string;
  mode: 'gifting' | 'voting';
  format: '1v1' | 'multiplayer';
  winner: 'pink' | 'blue' | 'draw';
  pinkScore: number;
  blueScore: number;
  endedAt: string;
}

export interface RoomPkState {
  active: boolean;
  roundId?: string;
  mode: 'gifting' | 'voting';
  format: '1v1' | 'multiplayer';
  durationMinutes?: 3 | 5 | 10 | 15 | 30 | 45 | 60;
  running: boolean;
  startedAtMs?: number | null;
  endsAtMs?: number | null;
  secondsLeft: number;
  pinkScore: number;
  blueScore: number;
  pinkVotes?: number;
  blueVotes?: number;
  pinkTeamUids: string[];
  blueTeamUids: string[];
  votedUids: string[];
  votersByUid?: Record<string, 'pink' | 'blue'>;
  participantScores?: Record<string, number>;
  scoreVersion?: number;
  lastResult?: RoomPkResult | null;
}

export type RoomOperationActionType =
  | 'kick'
  | 'unkick'
  | 'mute'
  | 'unmute'
  | 'lift_up'
  | 'lift_down'
  | 'role'
  | 'settings';

export interface RoomOperationRecord {
  id: string;
  actionType?: RoomOperationActionType;
  actorName: string;
  actorUid?: string;
  actorRole?: string;
  targetName?: string;
  targetUid?: string;
  action: string;
  detail?: string;
  createdAt: string;
}

export interface UserMusicTrack {
  id: string;
  ownerUid: string;
  title: string;
  artist?: string | null;
  audioUrl: string;
  durationSec?: number | null;
  fileSizeBytes?: number | null;
  mimeType?: string | null;
  permissionConfirmed?: boolean;
  createdAt?: string;
}

export interface BigGiftGlobalBanner {
  id: string;
  roomId: string;
  roomCode?: string;
  roomTitle: string;
  roomLocked?: boolean;
  senderUid: string;
  senderName: string;
  senderPhotoUrl?: string | null;
  gift: {
    id: string;
    name: string;
    cost: number;
    giftNumber?: number;
    customArtworkUrl?: string | null;
    particleStyle?: string;
  };
  quantity: number;
  recipientUid: string;
  recipientName: string;
  coinsSpent?: number;
  charmEarned?: number;
  customMessage?: string | null;
  isSuperBigGift?: boolean;
  createdAt: string;
}

export interface CustomWallpaperConfig {
  url: string;
  posX: number; // 0..100 (% focal point X)
  posY: number; // 0..100 (% focal point Y)
  scale: number; // 1..2.5 zoom scale
}

export interface RoomMusicTrack {
  id: string;
  title: string;
  artist?: string | null;
  url: string;
  addedByUid?: string;
  addedByName?: string;
  durationSec?: number;
  addedAt?: string;
}

export interface RoomMusicState {
  queue?: RoomMusicTrack[];
  playlist?: RoomMusicTrack[];
  currentTrackId: string | null;
  isPlaying: boolean;
  repeatMode?: 'off' | 'one' | 'all';
  currentTimeSec?: number;
  startedAtMs?: number | null;
  positionSec?: number;
  updatedAtMs?: number;
  updatedAt?: string;
  updatedBy?: string;
  updatedByUid?: string;
  updatedByName?: string;
}

export interface RoomVideoSyncState {
  sourceType: 'youtube' | 'uploaded';
  youtubeVideoId?: string | null;
  youtubeUrl?: string | null;
  videoUrl?: string | null;
  title?: string | null;
  playing: boolean;
  currentTimeSec: number;
  playbackUpdatedAtMs: number;
  updatedByUid?: string | null;
  updatedByName?: string | null;
}

export interface RoomSettingsConfig {
  announcement?: string;
  roomMode?: 'Normal' | 'Relationship' | 'Video' | 'Music' | 'Game' | 'PK' | 'Chill' | 'Party';
  roomTag?: string;
  partnerSeatMode?: 'Enable All' | 'Owner & Admins' | 'Locked';
  micRequestMode?: boolean;
  highQualityMode?: boolean;
  banTextChat?: boolean;
  banPhotoChat?: boolean;
  banRedPacket?: boolean;
  membershipFeeCoins?: number;
  blockedUids?: string[];
  associatedGroupName?: string;
  operationRecords?: RoomOperationRecord[];
  customWallpaper?: CustomWallpaperConfig | null;
  roomMusic?: RoomMusicState | null;
  videoState?: RoomVideoSyncState | null;
  userRoomPts?: Record<string, number>;
  userPtsByUid?: Record<string, number>;
  roomTotalPts?: number;
  coOwnerUids?: string[];
  memberUids?: string[];
  mutedSeats?: number[];
}

export interface VoiceRoom {
  id: string;
  uid: string;
  title: string;
  topic: string;
  category: 'Popular' | 'Music' | 'Chats' | 'Teenagers';
  tags: string[];
  hostName: string;
  ownerUid: string;
  ownerPhotoUrl?: string | null;
  ownerEquippedFrameId?: string | null;
  ownerIsOfficialAdmin?: boolean;
  coOwnerUids?: string[];
  maxCoOwners?: number;
  adminUids: string[];
  memberUids: string[];
  dpUrl?: string;
  animatedSeatId?: string | null;
  customRoomIdUpdatedAt?: string | null;
  isOfficial: boolean;
  isUserCreated?: boolean;
  isRoomLocked?: boolean;
  hasPasscode?: boolean;
  roomPasscode?: string;
  coinsSpentByUid?: Record<string, number>;
  pkState?: RoomPkState;
  hasActiveGame?: boolean;
  roomType: 'voice' | 'youtube';
  level: number; // 1 to 30
  xp: number;
  listenerCount: number;
  ambiance: 'saffron' | 'emerald' | 'indigo' | 'crimson';
  bgThemeId?: string;
  bgUrl?: string;
  roomSettings?: RoomSettingsConfig;
  youtubeVideoId?: string;
  youtubeTitle?: string;
  youtubeQueue?: { title: string; videoId: string }[];
  status?: 'active' | 'closed';
  closedReason?: string | null;
  ownerPresent?: boolean;
  lockedSeats?: number[];
  mutedSeats?: number[];
  giftCountsByGiftId?: Record<string, number>;
  seats: VoiceSeat[];
  listeners: RoomListener[];
  micRequests: MicRequest[];
  messages: RoomChatMessage[];
}

export interface ClosedRoomNotice {
  roomId: string;
  roomTitle?: string;
  reason: string;
  closedAt?: string;
}

export interface VirtualGift {
  id: GiftId;
  name: string;
  cost: number;
  charmValue: number;
  randomCoinsMin: number;
  randomCoinsMax: number;
  rarity: 'Standard' | 'Signature' | 'Mythic';
  category?: 'standard' | 'ring' | 'vip' | 'super';
  vipLevel?: number;
  minVipLevel?: number;
  fullScreenAnimation?: boolean;
  allowedUserUids?: string[];
  primaryColor: string;
  secondaryColor: string;
  description: string;
  particleStyle: 'lotus' | 'crown' | 'phoenix' | 'lantern' | 'rose' | 'meteor' | 'heart' | 'vehicle';
  giftNumber: number;
  customArtworkUrl?: string;
  customVideoUrl?: string;
  animationDurationMs?: number;
  isCustomApproved?: boolean;
}

export interface CustomGiftSubmission {
  id: string;
  name: string;
  cost: number;
  charmValue: number;
  description: string;
  primaryColor: string;
  secondaryColor: string;
  particleStyle: VirtualGift['particleStyle'];
  animationVideoUrl?: string;
  videoFileName?: string;
  artworkUrl?: string;
  creatorUid: string;
  creatorName: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewNote?: string;
  submittedAt: string;
}

export interface SupportRingEvent {
  eventId: string;
  senderName: string;
  recipientUid: string;
  recipientName: string;
  ringNumber: number;
  ringName: string;
  blessingAdded: number;
}

export interface ActiveGiftEvent {
  eventId: string;
  gift: VirtualGift;
  senderName: string;
  senderPhotoUrl?: string;
  recipientUid?: string;
  recipientName: string;
  quantity?: number;
  unitQuantity?: number;
  comboKey?: string;
  comboCount?: number;
  comboSeq?: number;
  isSelfSender?: boolean;
  updatedAt?: number;
  coinsSpent?: number;
  charmEarned?: number;
  randomCoinsEarned?: number;
  customMessage?: string;
  isBigGift?: boolean;
  isSuperBigGift?: boolean;
}

export interface TasksResetMeta {
  serverNow: string;
  nextResetAt: string;
  dailyResetKey: string;
  resetLabel?: string;
}

export type DailyLoginRewardItemType = 'gift' | 'frame' | 'entry' | 'bubble' | 'ring' | 'decoration';

export interface DailyLoginRewardItem {
  itemType: DailyLoginRewardItemType;
  itemId: string;
  name: string;
  imageUrl?: string | null;
  quantity?: number;
  durationDays?: number | null;
}

export interface DailyLoginDayConfig {
  day: number; // 1..7
  coins: number;
  label?: string;
  imageUrl?: string | null;
  rewards: DailyLoginRewardItem[];
}

export interface DailyLoginRewardConfig {
  enabled: boolean;
  days: DailyLoginDayConfig[];
  updatedAt?: string;
}

export interface DailyLoginStatus {
  awarded: boolean;
  alreadyAwarded?: boolean;
  amount: number;
  dailyResetKey: string;
  serverNow: string;
  nextResetAt: string;
  // 7-day rolling reward state (NO EXP)
  enabled: boolean;
  canClaimToday: boolean;
  alreadyClaimedToday: boolean;
  currentDay: number; // 1..7 (day eligible to claim today, or just-claimed day today)
  cycleNumber: number;
  claimedDays: number[]; // days already claimed in the active cycle
  totalCoinsInCycle: number;
  days: DailyLoginDayConfig[];
  lastClaimedRewards?: DailyLoginRewardItem[];
}

export type FriendRelationStatus =
  | 'self'
  | 'none'
  | 'friends'
  | 'pending_outgoing'
  | 'pending_incoming'
  | 'blocked_by_me'
  | 'blocked_by_them';

export interface ProfileAnimationItem {
  id: string;
  name: string;
  videoUrl: string;
  thumbnailUrl?: string | null;
  linkedGiftId?: string | null;
  durationDays?: number | null;
  category?: string;
  active?: boolean;
  createdAt?: string;
}

export interface UserProfileAnimationRecord {
  id: number;
  animationId: string;
  name: string;
  videoUrl: string;
  thumbnailUrl?: string | null;
  linkedGiftId?: string | null;
  unlockedAt: string;
  expiresAt?: string | null;
  equipped: boolean;
}

export interface GuardRankEntry {
  rank: number;
  uid: string;
  publicId: string;
  name: string;
  photoUrl?: string | null;
  equippedFrameId?: string | null;
  vipLevel: number;
  charmLevel: number;
  totalCoins: number;
  giftCount: number;
}

export interface JoinedRoomSummary {
  roomId: string;
  roomCode: string;
  title: string;
  dpUrl?: string | null;
  category: string;
  level: number;
  isLocked?: boolean;
  isOfficial?: boolean;
  online: boolean;
  liveParticipantsCount: number;
  lastJoinedAt: string;
}

export interface BlockedUserRecord {
  uid: string;
  publicId: string;
  name: string;
  photoUrl?: string | null;
  vipLevel?: number;
  blockedAt: string;
}

export interface EmoteCatalogItem {
  id: string;
  kind: 'emote' | 'sticker';
  name: string;
  imageUrl: string;
  motion: EmoteMotion;
  emoteNumber?: number | null;
  sortOrder?: number;
  active?: boolean;
}

export interface PublicUserProfile {
  avatar: AvatarConfig;
  isBanned?: boolean;
  isPermanentBan?: boolean;
  banExpiresAt?: string | null;
  banReason?: string | null;
  banMessage?: string | null;
  equippedFrameId?: string | null;
  equippedRingId?: string | null;
  equippedProfileAnimation?: ProfileAnimationItem | null;
  vipLevel: number;
  charm: number;
  userLevel?: number;
  userXp?: number;
  blessing?: number;
  ringNumber?: number;
  roomId?: string;
  roomTitle?: string;
  roomLocked?: boolean;
  activeGameActivity?: {
    gameId: string;
    gameType?: string;
    label?: string | null;
    matchId?: string;
    matchCode?: string | null;
    status?: string;
    joinable?: boolean;
  } | null;
  hideGuardList?: boolean;
  relationshipTags?: RelationshipTagSummary[];
  friendsCount?: number;
  giftsReceived?: number;
  giftsGiven?: number;
  dailyContribution?: number;
  weeklyContribution?: number;
  totalContribution?: number;
  totalGuardCoins?: number;
  guardTop3?: GuardRankEntry[];
  joinedRooms?: JoinedRoomSummary[];
  ownedRoom?: {
    roomId: string;
    roomCode: string;
    title: string;
    dpUrl?: string | null;
    level: number;
    isLocked?: boolean;
    isOfficial?: boolean;
    online: boolean;
    liveParticipantsCount: number;
  } | null;
  totalCatalogGifts?: number;
  totalGiftStars?: number;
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
  momentsCount?: number;
  moments?: Array<{
    id: string;
    mediaType: string;
    mediaUrl?: string | null;
    caption: string;
    likesCount: number;
    commentsCount: number;
    createdAt: string;
  }>;
  cpPartner?: CpPartnerInfo | null;
  activeEmote?: ActiveEmoteState;
  customTitle?: UserCustomTitle | null;
  customTitles?: UserCustomTitle[];
  tags?: Array<{ title: string; level: number; partnerName: string; color: string }>;
  online?: boolean;
  lastSeenAt?: string | null;
  hideLastSeen?: boolean;
  friendStatus?: FriendRelationStatus;
  relationId?: number | null;
}

export type AccountRole =
  | 'normal_user'
  | 'support_staff'
  | 'moderator'
  | 'game_admin'
  | 'content_gift_admin'
  | 'admin'
  | 'super_admin';

export interface ThemePaletteTokens {
  bgGradient: string;
  cardBg: string;
  cardBorder: string;
  primaryAccent: string;
  secondaryAccent: string;
  buttonGradient: string;
  textPrimary: string;
  textSecondary: string;
  navbarBg: string;
}

export interface AppThemeConfig {
  light: ThemePaletteTokens;
  dark: ThemePaletteTokens;
  publishedAt?: string | null;
  updatedAt?: string | null;
  updatedByUid?: string | null;
}

export interface HomeBannerSlide {
  id: string;
  title: string;
  badgeText?: string;
  description: string;
  buttonText: string;
  imageUrl: string;
  destination:
    | 'rooms'
    | 'join_voice_room'
    | 'grand_offer'
    | 'offer_shop'
    | 'events'
    | 'shop'
    | 'ranking'
    | 'vip'
    | 'none';
  offerId?: string | null;
  enabled: boolean;
  sortOrder: number;
  startsAt?: string | null;
  endsAt?: string | null;
}

export interface EventRewardEntry {
  id: string;
  rewardType: 'coins' | 'animated_gift' | 'gift_card' | 'ring' | 'frame' | 'vip' | 'inventory_item';
  label: string;
  amount?: number;
  itemId?: string | null;
  vipLevel?: number;
  vipDays?: number;
  durationDays?: number | null;
  imageUrl?: string | null;
}

export interface GrandOfferPackage {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  offerType:
    | 'coins_bundle'
    | 'vip_discount'
    | 'coins_vip_combo'
    | 'vip_gifts_combo'
    | 'coins_cosmetics_combo'
    | 'ultimate_combo';
  posterUrl?: string | null;
  originalPriceInr: number;
  priceInr: number;
  coinsAmount: number;
  vipLevel: number;
  vipDays: number;
  extraRewards: EventRewardEntry[];
  startsAt?: string | null;
  endsAt?: string | null;
  purchaseLimit: number;
  userPurchasedCount?: number;
  active: boolean;
  sortOrder: number;
}

export interface OnlineMemberSummary {
  uid: string;
  publicId: string;
  name: string;
  photoUrl?: string | null;
  equippedFrameId?: string | null;
  vipLevel: number;
  online?: boolean;
  activityStatus?: 'online' | 'in_voice_room' | 'in_game' | 'offline';
  isOfficialAdmin?: boolean;
  accountRole?: AccountRole;
  voiceRoomId?: string | null;
  voiceRoomTitle?: string | null;
  voiceRoomJoinable?: boolean;
  gameType?: string | null;
  gameMatchCode?: string | null;
}

export interface ProfileVisitorRecord {
  id: number;
  visitorUid: string;
  publicId: string;
  displayName: string;
  photoUrl?: string | null;
  equippedFrameId?: string | null;
  vipLevel: number;
  visitedAt: string;
}

export interface GroupChatSummary {
  id: string;
  name: string;
  description?: string | null;
  avatarUrl?: string | null;
  ownerUid: string;
  myRole: 'owner' | 'admin' | 'member';
  myStatus: 'active' | 'invited';
  muted: boolean;
  memberCount: number;
  lastMessagePreview?: string | null;
  lastMessageAt?: string | null;
  createdAt: string;
}

export interface GroupMemberRecord {
  uid: string;
  publicId: string;
  name: string;
  photoUrl?: string | null;
  equippedFrameId?: string | null;
  vipLevel: number;
  role: 'owner' | 'admin' | 'member';
  status: 'active' | 'invited';
  joinedAt?: string | null;
}

export interface GroupMessageRecord {
  id: number;
  groupId: string;
  senderUid: string;
  senderPublicId: string;
  senderName: string;
  senderPhotoUrl?: string | null;
  senderVipLevel?: number;
  kind: 'chat' | 'photo' | 'gift' | 'moment_share' | 'system' | 'og_packet';
  text: string;
  mediaUrl?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
  isSelf?: boolean;
}

export interface LegalDocumentRecord {
  slug: string;
  title: string;
  category: string;
  content: string;
  version: number;
  published: boolean;
  requiresAcknowledgement: boolean;
  sortOrder: number;
  updatedAt: string;
  acknowledged?: boolean;
  acknowledgedVersion?: number;
  needsAcknowledgement?: boolean;
}

export interface FriendRequestRecord {
  id: number;
  uid: string;
  publicId: string;
  name: string;
  photoUrl?: string | null;
  equippedFrameId?: string | null;
  vipLevel?: number;
  isOfficialAdmin?: boolean;
  createdAt: string;
}

export interface PaymentQrVersionRecord {
  id: number;
  versionNumber: number;
  upiId: string;
  accountName: string;
  provider: string;
  customQrDataUrl?: string | null;
  qrPreviewDataUrl?: string | null;
  note?: string | null;
  active: boolean;
  screens: string[];
  updatedByUid?: string | null;
  updatedByPublicId?: string | null;
  updatedByName?: string | null;
  changeSummary?: string | null;
  createdAt: string;
}

export interface VoiceRoomPtsConfig {
  enabled: boolean;
  joinPts: number;
  activeMinutePts: number;
  chatPts: number;
  emotePts: number;
  giftPtsPer100Coins: number;
  cooldownSeconds: number;
  dailyUserCap: number;
}

export interface GiftHistoryItem {
  id?: string;
  txId: string;
  senderUid: string;
  senderName?: string | null;
  senderPhotoUrl?: string | null;
  senderVipLevel?: number;
  senderCharmLevel?: number;
  recipientUid: string;
  recipientName?: string | null;
  recipientVipLevel?: number;
  recipientCharmLevel?: number;
  roomId?: string | null;
  roomTitle?: string | null;
  giftId: string;
  giftName: string;
  artworkUrl?: string | null;
  giftNumber?: number | null;
  quantity: number;
  coinsSpent: number;
  charmAwarded: number;
  charmEarned?: number;
  vipGrowthAwarded?: number;
  customMessage?: string | null;
  direction: 'sent' | 'received';
  createdAt: string;
}

export interface AppConfig {
  appName: string;
  tagline: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  features: {
    voiceRooms: boolean;
    discoverMoments: boolean;
    games: boolean;
    cpSystem: boolean;
    gifting: boolean;
    coinPurchases: boolean;
    vipPurchases: boolean;
  };
  voiceRoomLimits: {
    maxRoomsPerUser: number;
    defaultSeatCapacity: number;
    reconnectGraceSeconds: number;
  };
  voiceRoomPts?: VoiceRoomPtsConfig;
  charmRankingConfig: {
    leaderboardLimit: number;
    showWeekly: boolean;
    showMonthly: boolean;
  };
  homeBanner: {
    title: string;
    subtitle: string;
    enabled: boolean;
  };
  profileDefaults: {
    defaultBio: string;
    defaultCountry: string;
  };
  supportInfo: {
    supportEmail: string;
    notice: string;
  };
  androidApp?: {
    apkUrl: string;
    version: string;
    fileSize: string;
    minAndroidVersion: string;
    releaseNotes: string;
    updatedAt: string | null;
  };
}

export interface BackendOrderRecord {
  orderId: string;
  userUid: string;
  orderType: 'vip' | 'coins' | 'grand_offer' | 'og_packet';
  packageId: string;
  packageName: string;
  amountInr: number;
  coinsAmount: number;
  baseCoinsAmount?: number | null;
  isFirstTopupBonus?: boolean;
  grantedVipLevel: number;
  vipDurationDays: number;
  offerPayloadJson?: Record<string, unknown> | null;
  upiIdUsed: string;
  qrVersionId?: number | null;
  accountNameUsed?: string | null;
  providerUsed?: string | null;
  expiresAt?: string | null;
  utrNumber: string | null;
  accountHolderName?: string | null;
  paymentDateTime?: string | null;
  screenshotDataUrl?: string | null;
  payerNote?: string | null;
  status: 'awaiting_payment' | 'pending_proof' | 'pending_review' | 'approved' | 'rejected' | 'expired' | 'cancelled' | string;
  reviewNote?: string | null;
  createdAt: string;
  submittedAt?: string | null;
  reviewedAt?: string | null;
}

export interface BackendEventRecord {
  id: string;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  rules?: string | null;
  participationRequirement?: string | null;
  bannerUrl?: string | null;
  eventType?: string;
  rewardCoins: number;
  rewards?: EventRewardEntry[];
  startsAt?: string | null;
  endsAt?: string | null;
  status: string;
  joined?: boolean;
  claimed?: boolean;
  participantCount?: number;
}

export interface BackendNotificationRecord {
  id: number;
  userUid: string | null;
  type: string;
  title: string;
  body: string;
  senderName?: string | null;
  senderRole?: AccountRole | null;
  senderIsOfficial?: boolean;
  isOfficialBroadcast?: boolean;
  metadata?: Record<string, unknown> | null;
  read: boolean;
  createdAt: string;
}

export interface BackendWalletTx {
  txId: string;
  type: string;
  amount: number;
  balanceAfter: number;
  description?: string | null;
  createdAt: string;
}

export interface RankingLeaderboardRow {
  rank: number;
  uid: string;
  publicId: string;
  name: string;
  photoUrl?: string | null;
  equippedFrameId?: string | null;
  vipLevel: number;
  charmPoints: number;
  giftsSentCoins: number;
  score: number;
  scoreLabel?: string;
  subtitle?: string | null;
  partnerName?: string | null;
  partnerPhotoUrl?: string | null;
  partnerPublicId?: string | null;
  roomId?: string | null;
  roomLevel?: number | null;
  tagType?: string | null;
  tagLevel?: number | null;
  isOfficialAdmin?: boolean;
  accountRole?: AccountRole;
}

export interface RankingMyRankSummary {
  rank: number | null;
  score: number;
  scoreLabel: string;
  name: string;
  publicId: string;
  photoUrl?: string | null;
  equippedFrameId?: string | null;
  vipLevel: number;
  isOfficialAdmin?: boolean;
  accountRole?: AccountRole;
}

export interface VipLevelConfig {
  level: number;
  title: string;
  nameColor: string;
  shiningEffect: 'none' | 'gold-shimmer' | 'cyan-pulse' | 'royal-prism' | 'crimson-aura';
  frameAssetUrl: string | null;
  exclusiveGiftIds: string[];
  exclusiveGiftAssetUrl: string | null;
  chatBubbleStyle: string;
  chatBubbleUrl: string | null;
  roomChatBubbleStyle?: string;
  roomChatBubbleUrl?: string | null;
  privateChatBubbleStyle?: string;
  privateChatBubbleUrl?: string | null;
  roomEntryEffectId?: string | null;
  badgeUrl: string | null;
  entryAnimationUrl: string | null;
  profileDecorationUrl: string | null;
  featureUnlocks?: Record<string, boolean>;
  bonusCoins: number;
  bonusCadence: 'once' | 'daily' | 'weekly' | 'monthly';
  validityDays: number | null;
  privileges: string[];
  enabled: boolean;
  updatedByUid?: string | null;
  updatedAt?: string;
}

export interface VipFeatureUnlockRule {
  key:
    | 'customFrame'
    | 'customGifts3Monthly'
    | 'customOgPacketCover'
    | 'customRainCover'
    | 'customUserId'
    | 'customTitleOnProfile'
    | 'hideGuardList'
    | 'create2PermanentRooms';
  label: string;
  description: string;
  minVipLevel: number;
  enabled: boolean;
}

export interface VipFeatureUnlocksConfig {
  customGifts2Monthly?: number;
  customFrame?: number;
  customGifts3Monthly?: number;
  customOgPacketCover?: number;
  customRainCover?: number;
  globalMoments?: number;
  customUserId?: number;
  customTitleOnProfile?: number;
  hideGuardList?: number;
  create2PermanentRooms?: number;
  vip20RoomProtection?: number;
  vip20DirectMicAccess?: number;
  vip20TopUpDiscount10?: number;
  rules?: VipFeatureUnlockRule[];
}

export interface CuratedRoomBackground {
  id: string;
  name: string;
  minRoomLevel: number;
  minLevel?: number;
  imageUrl?: string | null;
  thumbnailUrl?: string | null;
  isAnimated?: boolean;
  isBranded?: boolean;
  priceCoins: number;
  validityDays?: number | null;
  durationDays?: number | null;
  isFreeRoomReward?: boolean;
  isShopItem?: boolean;
  published?: boolean;
  isPublished?: boolean;
  active?: boolean;
  ambiance?: string;
  gradient?: string;
  sortOrder?: number;
}

export type CuratedRoomBackgroundRecord = CuratedRoomBackground;

export interface RoomLevelConfig {
  level: number;
  title?: string;
  requiredExp: number;
  seats: number;
  seatSlots?: number;
  adminSlots: number;
  bgSlots?: number;
  bgCount?: number;
  bgUnlockCount?: number;
  coOwnerSlots: number;
  tier: number;
  specialUnlock?: string | null;
  unlockSummary?: string | null;
  levelUpAnimationUrl?: string | null;
}

export type RoomLevelConfigRecord = RoomLevelConfig;

export interface CustomTitleCatalogItem {
  id: string;
  name: string;
  imageUrl: string;
  enabled: boolean;
  sortOrder?: number;
}

export interface RoomEntryEffectEvent {
  id?: string;
  userUid?: string;
  userName: string;
  vipLevel?: number;
  effectId: string;
  effectName: string;
  effectImageUrl?: string | null;
  accentColor?: string;
  durationMs?: number;
}

export interface VipServerNotificationConfig {
  enabled: boolean;
  minVipLevel: number;
  maxVipLevel: number;
  bannerDurationMs: number;
  durationMs?: number;
  customAssetUrl?: string | null;
  animationAssetUrl?: string | null;
}

export interface VipServerNotificationEvent {
  id: string;
  eventKey?: string;
  userUid: string;
  publicId: string;
  userPublicId?: string;
  userName: string;
  photoUrl?: string | null;
  userPhotoUrl?: string | null;
  fromLevel: number;
  toLevel: number;
  newVipLevel?: number;
  vipTitle?: string;
  vipBadgeUrl?: string | null;
  animationAssetUrl?: string | null;
  customBannerAssetUrl?: string | null;
  durationMs?: number;
  createdAt: string;
}

export interface RoomLevelUpEvent {
  eventId: string;
  roomId: string;
  roomCode: string;
  roomTitle: string;
  oldLevel: number;
  newLevel: number;
  newTitle?: string;
  totalExp: number;
  unlockedBenefits: string[];
  unlockedBgId?: string | null;
  animationUrl?: string | null;
  animationAssetUrl?: string | null;
  durationMs: number;
}

export interface AnimatedSeatStyle {
  id: string;
  name: string;
  description?: string;
  animationUrl?: string | null;
  assetUrl?: string | null;
  thumbnailUrl?: string | null;
  accentColor?: string;
  ringColor?: string;
  glowStyle?: string;
  styleType?: string;
  minRoomLevel: number;
  vipOnlyLevel?: number;
  published?: boolean;
  active?: boolean;
  enabled?: boolean;
  sortOrder: number;
}

export type AnimatedSeatStyleRecord = AnimatedSeatStyle;

export interface OgPacketRainCompletedEvent {
  packetId: string;
  roomId?: string | null;
  senderName: string;
  totalPacketsGrabbed: number;
  totalCoinsEarned: number;
  totalPoolCoins: number;
}

export interface SharedMusicTrack {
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

export interface AccountBanLockState {
  status: 'banned' | 'suspended';
  reason: string;
  durationDays: number | null;
  expiresAt: string | null;
  isPermanent: boolean;
}

export interface ReferralSummary {
  inviteCode: string;
  rewardCoins: number;
  referredByPublicId: string | null;
  totalInvited: number;
  totalEarnedCoins: number;
  referrals: Array<{
    id: number;
    invitedPublicId: string;
    invitedName: string;
    rewardCoins: number;
    createdAt: string;
  }>;
}

export interface GameVoicePeer {
  publicId: string;
  name: string;
  muted: boolean;
}

export interface RoomKickRecord {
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

export interface RoomMemberInfo {
  uid: string;
  publicId: string;
  name: string;
  photoUrl?: string | null;
  equippedFrameId?: string | null;
  vipLevel: number;
  charmLevel?: number;
  isOfficialAdmin?: boolean;
  roomRole: 'owner' | 'co_owner' | 'admin' | 'member';
  online: boolean;
  joinedAt?: string | null;
}

export interface RoomLevelBenefitConfig {
  level: number;
  title: string;
  unlockSummary: string;
  adminSlots: number;
  maxCoOwners: number;
  perks: string[];
  badgeHighlightColor?: string;
}

// =============================================================================
// RELATIONSHIP ADVANCEMENT & 5 RELATIONSHIP CHESTS + 8 ROOM CHESTS
// =============================================================================
export type ChestRewardItemType =
  | 'coins'
  | 'animated_gift'
  | 'gift'
  | 'profile_frame'
  | 'ring'
  | 'tag'
  | 'vip_reward'
  | 'seat_effect'
  | 'title'
  | 'chat_bubble'
  | 'inventory_item';

export interface ConfigurableChestReward {
  id: string;
  rewardType: ChestRewardItemType;
  label: string;
  itemId?: string | null;
  imageUrl?: string | null;
  quantity: number;
  durationDays?: number | null; // null or 0 = permanent
  probabilityPercent: number; // used when rewardMode === 'random'
  enabled: boolean;
}

export type RelationshipChestTierKey =
  | 'normal'
  | 'advance'
  | 'rare'
  | 'epic'
  | 'legendary';

export interface RelationshipChestTierConfig {
  tierKey: RelationshipChestTierKey;
  name: string;
  requiredCharm: number; // 100_000 | 500_000 | 1_000_000 | 10_000_000 | 30_000_000
  labelShort: string; // '100K' | '500K' | '1M' | '10M' | '30M'
  enabled: boolean;
  rewardMode: 'fixed' | 'random';
  distributeToBothPartners: boolean;
  closedImageUrl?: string | null;
  openedImageUrl?: string | null;
  rewards: ConfigurableChestReward[];
}

export interface RelationshipAdvancementSeatOccupant {
  uid: string;
  publicId: string;
  name: string;
  photoUrl?: string | null;
  equippedFrameId?: string | null;
  vipLevel?: number;
}

export interface RelationshipAdvancementState {
  roomId: string;
  leftSeat: RelationshipAdvancementSeatOccupant | null;
  rightSeat: RelationshipAdvancementSeatOccupant | null;
  hasActiveRelationship: boolean;
  activeTagKey: string | null;
  activeTagLabel: string | null;
  pairKey: string | null;
  cumulativeCharm: number;
  claimedTiersBySelf: RelationshipChestTierKey[];
  claimedTiersByPair: Record<string, string[]>;
  tiers: RelationshipChestTierConfig[];
}

export type RoomChestOpeningAnimationStyle =
  | 'gold_burst'
  | 'neon_vortex'
  | 'royal_beam'
  | 'crystal_shatter';

export interface RoomChestSlotConfig {
  slotIndex: number; // 1..8 (4 and 8 are VIP by default)
  id: string;
  name: string;
  chestType: 'normal' | 'vip';
  minVipLevel: number; // 0 for normal, >=1 for VIP
  requiredSeconds: number; // configurable in minutes or hours in Admin Panel
  closedImageUrl?: string | null;
  openedImageUrl?: string | null;
  openingAnimationStyle?: RoomChestOpeningAnimationStyle;
  openingAnimationUrl?: string | null;
  rewardMode: 'fixed' | 'random';
  enabled: boolean;
  rewards: ConfigurableChestReward[];
}

export interface RoomChestSystemConfig {
  resetSchedule: 'daily' | 'weekly' | 'never';
  eligibleRoomTypes: string[]; // ['Normal', 'Relationship', 'Music', 'Party', 'PK', 'Video', 'Official']
  chests: RoomChestSlotConfig[];
}

export interface RoomChestSlotRuntimeStatus {
  slotIndex: number;
  id: string;
  name: string;
  chestType: 'normal' | 'vip';
  minVipLevel: number;
  requiredSeconds: number;
  remainingSeconds: number;
  state: 'preparing' | 'countdown' | 'claimable' | 'opened' | 'vip_locked' | 'disabled';
  closedImageUrl?: string | null;
  openedImageUrl?: string | null;
  openingAnimationStyle?: RoomChestOpeningAnimationStyle;
  openingAnimationUrl?: string | null;
  rewardMode: 'fixed' | 'random';
  enabled: boolean;
  rewards: ConfigurableChestReward[];
}

export interface UserRoomChestSnapshot {
  cycleKey: string;
  resetSchedule: 'daily' | 'weekly' | 'never';
  eligibleRoom: boolean;
  elapsedSeconds: number;
  isVipActive: boolean;
  userVipLevel: number;
  serverNowMs: number;
  slots: RoomChestSlotRuntimeStatus[];
}

export interface RoomChestClaimHistoryRecord {
  id: number;
  userUid: string;
  publicId: string;
  userName: string;
  cycleKey: string;
  slotIndex: number;
  chestId: string;
  chestName: string;
  isVip: boolean;
  rewards: Array<{
    rewardType: string;
    label: string;
    quantity: number;
    durationDays: number | null;
  }>;
  createdAt: string;
}

// =============================================================================
// CP COUPLE HUB TYPES
// =============================================================================
export interface CpPartnerMemberSummary {
  uid: string;
  publicId: string;
  name: string;
  photoUrl?: string | null;
  gender?: string | null;
  vipLevel: number;
  equippedFrameId?: string | null;
  equippedRingId?: string | null;
  equippedTitleKey?: string | null;
  isOnline?: boolean;
}

export interface CpAnniversaryMilestone {
  key: string;
  label: string;
  days: number;
  reached: boolean;
  celebrated: boolean;
  celebratedAt?: string | null;
}

export interface CpVoiceRoomMemberSummary {
  uid: string;
  publicId: string;
  name: string;
  photoUrl?: string | null;
  role: string;
  seatIndex: number | null;
  isSpeaking: boolean;
  isMuted: boolean;
}

export interface CpVoiceRoomSummary {
  id: string;
  roomCode: string;
  title: string;
  topic: string;
  category: string;
  ownerUid: string;
  hostName: string;
  status: string;
  dpUrl?: string | null;
  bgUrl?: string | null;
  memberCount: number;
  isPartnerInside: boolean;
  isSelfInside: boolean;
  members: CpVoiceRoomMemberSummary[];
}

export interface CpDashboardSnapshot {
  hasActiveCp: boolean;
  relationshipId: string | null;
  self: CpPartnerMemberSummary | null;
  partner: CpPartnerMemberSummary | null;
  ringNumber: number;
  ringName: string;
  ringItemId: string | null;
  ringImageUrl: string | null;
  ringDescription: string | null;
  ringPriceCoins: number | null;
  cpCharm: number;
  cpLevel: number;
  cpLevelTitle: string;
  cpNextMinCharm: number | null;
  cpProgressPercent: number;
  soulRealmExp?: number;
  soulRealmLevel?: number;
  soulRealmStageName?: string;
  soulRealmNextRequiredExp?: number | null;
  soulRealmProgressPercent?: number;
  cpRank: number | null;
  totalActiveCouples: number;
  startedAt: string | null;
  daysTogether: number;
  anniversary: {
    milestones: CpAnniversaryMilestone[];
    nextMilestone: CpAnniversaryMilestone | null;
    celebratableMilestone: CpAnniversaryMilestone | null;
    celebratedCount: number;
  };
  equippedTitleKey: string | null;
  equippedTitleName: string | null;
  partnerEquippedTitleName: string | null;
  counts: {
    totalGifts: number;
    totalGiftCoins: number;
    totalMoments: number;
    unlockedTitles: number;
    historyEvents: number;
  };
  coupleRoom: CpVoiceRoomSummary | null;
}

export interface CpGiftEntry {
  id: number;
  txId: string;
  giftId: string;
  giftName: string;
  giftArtworkUrl?: string | null;
  giftPrimaryColor?: string | null;
  giftRarity?: string | null;
  quantity: number;
  coinsSpent: number;
  charmAwarded: number;
  direction: 'received' | 'given';
  senderUid: string;
  senderName: string;
  senderPhotoUrl?: string | null;
  recipientUid: string;
  recipientName: string;
  recipientPhotoUrl?: string | null;
  customMessage?: string | null;
  createdAt: string;
}

export interface CpGiftsResponse {
  hasActiveCp: boolean;
  totalCount: number;
  totalCoins: number;
  totalCharm: number;
  receivedCount: number;
  givenCount: number;
  istDayKey?: string;
  received: CpGiftEntry[];
  given: CpGiftEntry[];
}

export interface CpMomentItem {
  id: string;
  relationshipId: string;
  authorUid: string;
  authorPublicId: string;
  authorName: string;
  authorPhotoUrl?: string | null;
  partnerUid?: string;
  partnerPublicId?: string;
  partnerName?: string;
  partnerPhotoUrl?: string | null;
  ringName?: string;
  isOwn: boolean;
  mediaType: 'photo' | 'video';
  mediaUrl: string;
  caption: string;
  likesCount?: number;
  liked?: boolean;
  commentsCount?: number;
  sharesCount?: number;
  createdAt: string;
}

export interface DiscoverCpMomentItem {
  id: string;
  relationshipId: string;
  authorUid: string;
  authorPublicId: string;
  authorName: string;
  authorPhotoUrl?: string | null;
  partnerUid: string;
  partnerPublicId: string;
  partnerName: string;
  partnerPhotoUrl?: string | null;
  ringNumber: number;
  ringName: string;
  isOwn: boolean;
  mediaType: 'photo';
  mediaUrl: string;
  caption: string;
  likes: number;
  liked: boolean;
  commentsCount: number;
  sharesCount: number;
  createdAt: string;
}

export interface CpTitleItem {
  key: string;
  name: string;
  category: 'level' | 'anniversary' | 'charm';
  requirementLabel: string;
  unlocked: boolean;
  equipped: boolean;
  partnerEquipped: boolean;
  accentColor: string;
}

export interface CpHistoryEntry {
  id: string;
  eventType:
    | 'proposal_sent'
    | 'proposal_accepted'
    | 'proposal_rejected'
    | 'proposal_cancelled'
    | 'relationship_activated'
    | 'couple_formed'
    | 'soul_realm_level_up'
    | 'ring_changed'
    | 'gift_charm'
    | 'anniversary_celebrated'
    | 'title_equipped'
    | 'relationship_ended'
    | 'moment_added';
  title: string;
  detail: string;
  createdAt: string;
  level?: number;
  stageName?: string;
  partnerA?: {
    publicId: string;
    name: string;
    photoUrl?: string | null;
  };
  partnerB?: {
    publicId: string;
    name: string;
    photoUrl?: string | null;
  };
  metadata?: Record<string, unknown>;
}

export interface CpLeaderboardEntry {
  rank: number;
  relationshipId: string;
  userA: {
    publicId: string;
    name: string;
    photoUrl?: string | null;
    vipLevel: number;
  };
  userB: {
    publicId: string;
    name: string;
    photoUrl?: string | null;
    vipLevel: number;
  };
  ringNumber: number;
  ringName: string;
  ringImageUrl?: string | null;
  cpCharm: number;
  cpLevel: number;
  cpLevelTitle: string;
  soulRealmLevel: number;
  soulRealmStageName?: string;
  dailySoulRealmExp: number;
  daysTogether: number;
  startedAt: string;
  isCurrentUserCouple: boolean;
}

export interface CpLeaderboardResponse {
  entries: CpLeaderboardEntry[];
  myRank: number | null;
  myDailyExp: number;
  totalCouples: number;
  istDate: string;
  isToday: boolean;
  availableDates: string[];
}

// =============================================================================
// GIFT SERVER NOTIFICATION SYSTEM & ADMIN SETTINGS
// =============================================================================
export interface GiftServerConfig {
  globalEnabled: boolean;
  minCoinValue: number;
  minComboQty: number;
  bannerDurationMs: number;
  scrollSpeed: 'slow' | 'normal' | 'fast';
  customBannerAssetUrl?: string | null;
  customFrameAssetUrl?: string | null;
  disabledGiftIds: string[];
  updatedByUid?: string | null;
  updatedAt?: string | null;
}

export interface GiftServerHistoryRecord {
  id: number;
  txId: string;
  roomId?: string | null;
  roomCode?: string | null;
  roomTitle?: string | null;
  senderUid: string;
  senderPublicId?: string | null;
  senderName: string;
  recipientUid: string;
  recipientPublicId?: string | null;
  recipientName: string;
  giftId: string;
  giftName: string;
  quantity: number;
  coinsSpent: number;
  createdAt: string;
}

// =============================================================================
// COMPLETE OG PACKET SYSTEM
// =============================================================================
export type OgPacketCoverStyle =
  | 'default'
  | 'royal_purple'
  | 'ocean_blue'
  | 'pink_love'
  | 'black_gold';

export type OgPacketContextType = 'personal_chat' | 'group_chat' | 'voice_room' | 'code';

export type OgPacketDistributionMode = 'equal' | 'random';

export interface OgPacketPackage {
  id: string;
  label: string;
  coinsAmount: number;
  priceInr: number;
  coverImageUrl?: string | null;
  active: boolean;
  sortOrder: number;
  updatedAt?: string | null;
}

export interface OgPacketBagItem {
  id?: number;
  packageId: string;
  label: string;
  coinsAmount: number;
  quantity: number;
  coverImageUrl?: string | null;
  updatedAt?: string | null;
}

export interface OgPacketChatCardMeta {
  packetId: string;
  packetType: OgPacketContextType;
  senderUid: string;
  senderName: string;
  senderPhotoUrl?: string | null;
  senderVipLevel?: number;
  senderCharmLevel?: number;
  packageId: string;
  totalCoins: number;
  totalQty: number;
  claimedQty: number;
  remainingCoins: number;
  distributionMode: OgPacketDistributionMode;
  blessing: string;
  coverStyle: OgPacketCoverStyle;
  customCoverUrl?: string | null;
  customRainPacketUrl?: string | null;
  countdownSec: number;
  rainStartsAt?: string | null;
  rainDurationSec?: number;
  status: 'countdown' | 'active' | 'fully_claimed' | 'expired' | 'cancelled' | string;
  claimedByMe?: boolean;
  myClaimAmount?: number | null;
  redeemCode?: string | null;
  expiresAt?: string | null;
  createdAt: string;
}

export interface OgPacketClaimRecord {
  id: number;
  packetId: string;
  claimerUid: string;
  claimerPublicId: string;
  claimerName: string;
  claimerPhotoUrl?: string | null;
  claimerVipLevel?: number;
  coinsClaimed: number;
  isLucky: boolean;
  claimedAt: string;
}

export interface OgPacketTop5Entry {
  rank: number;
  uid: string;
  publicId: string;
  name: string;
  photoUrl?: string | null;
  vipLevel?: number;
  coinsClaimed: number;
  claimedAt?: string;
}

export interface OgPacketDetailView {
  packet: OgPacketChatCardMeta & {
    roomId?: string | null;
    roomCode?: string | null;
    roomTitle?: string | null;
    groupId?: string | null;
    targetUid?: string | null;
    isPublicRoom?: boolean;
    globalNotify?: boolean;
    refundedCoins?: number;
  };
  claims: OgPacketClaimRecord[];
  top5: OgPacketTop5Entry[];
  luckyClaimerUid?: string | null;
}

export interface OgPacketHistoryRecord {
  id: string;
  category: 'purchased' | 'sent' | 'received';
  packetId?: string | null;
  orderId?: string | null;
  title: string;
  subtitle?: string | null;
  coinsAmount: number;
  priceInr?: number | null;
  status: string;
  partnerName?: string | null;
  roomCode?: string | null;
  createdAt: string;
}

export interface OgPacketServerBannerEvent {
  id: string; // packetId
  packetId: string;
  senderUid: string;
  senderName: string;
  senderPhotoUrl?: string | null;
  packageId: string;
  totalCoins: number;
  amountLabel: string;
  blessing: string;
  roomId: string;
  roomCode: string;
  roomTitle: string;
  roomLocked?: boolean;
  coverStyle: OgPacketCoverStyle;
  bannerDurationMs?: number;
  scrollSpeed?: 'slow' | 'normal' | 'fast';
  customBannerAssetUrl?: string | null;
  customIconAssetUrl?: string | null;
  createdAt: string;
}

export interface OgPacketAdminConfig {
  enabled: boolean;
  allowPersonalChat: boolean;
  allowGroupChat: boolean;
  allowVoiceRoom: boolean;
  allowCodePacket: boolean;
  allowRain: boolean;
  rainDurationSec: number; // 5..30 default 10
  rainPacketCount?: number; // 5..100 default 24
  rainMinCoinsPerDrop?: number; // 0 = auto from pool
  rainMaxCoinsPerDrop?: number; // 0 = auto from pool
  rainAnimationAssetUrl?: string | null;
  rainSpeed: 'slow' | 'normal' | 'fast';
  minPacketAmount: number;
  maxPacketQuantity: number;
  dailySendLimit: number;
  defaultExpiryHours: number;
  serverBannerEnabled: boolean;
  serverBannerMinCoins: number;
  serverBannerDurationMs: number;
  serverBannerScrollSpeed: 'slow' | 'normal' | 'fast';
  showTop5Grabbers: boolean;
  customBannerAssetUrl?: string | null;
  customEnvelopeAssetUrl?: string | null;
  updatedByUid?: string | null;
  updatedAt?: string | null;
}

export interface OgPacketRainCompletedEvent {
  packetId: string;
  roomId?: string | null;
  senderName: string;
  totalPacketsGrabbed: number;
  totalCoinsEarned: number;
  totalPoolCoins: number;
}

export interface OgPacketAdminLogRecord {
  id: number;
  eventType: string;
  packetId?: string | null;
  userUid: string;
  userPublicId?: string;
  userName?: string | null;
  packageId?: string | null;
  coinsAmount: number;
  detail?: string | null;
  suspiciousFlag?: boolean;
  createdAt: string;
}

export type UnifiedServerNotification =
  | {
      kind: 'gift';
      id: string;
      banner: BigGiftGlobalBanner;
      durationMs: number;
      scrollSpeed: 'slow' | 'normal' | 'fast';
      customBannerAssetUrl?: string | null;
    }
  | {
      kind: 'og_packet';
      id: string;
      banner: OgPacketServerBannerEvent;
      durationMs: number;
      scrollSpeed: 'slow' | 'normal' | 'fast';
      customBannerAssetUrl?: string | null;
    }
  | {
      kind: 'vip_level_up';
      id: string;
      banner: VipServerNotificationEvent;
      durationMs: number;
      customBannerAssetUrl?: string | null;
    };



