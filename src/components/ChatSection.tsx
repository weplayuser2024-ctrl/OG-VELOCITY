import React, { useEffect, useRef, useState } from 'react';
import {
  Ban,
  Check,
  CheckCheck,
  ChevronLeft,
  Clock,
  Copy,
  Edit3,
  Flag,
  Gamepad2,
  Gift,
  ImagePlus,
  Lock,
  MessageCircle,
  Mic,
  MoreHorizontal,
  Plus,
  Radio,
  Reply,
  Search,
  Send,
  ShieldOff,
  Smile,
  Sparkles,
  Square,
  Sticker,
  Trash2,
  UserPlus,
  Users,
  Volume2,
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';
import { PrivatePhotoViewer } from './PrivatePhotoViewer';
import { GroupChatPanel } from './GroupChatPanel';
import { FamilyChatScreen } from './family/FamilyChatScreen';
import { DEFAULT_FAMILY_EMBLEM, type FamilyChatSummary } from './family/familyTypes';
import { apiFetch } from '../utils/apiClient';
import { ogRealtime } from '../utils/realtimeClient';
import { CHAT_STICKERS, ROOM_EMOTES, USER_PROFILE, getVipNameStyle } from '../data/zayroData';
import { AvatarArt } from '../graphics/AvatarArt';
import { GiftArtwork } from '../graphics/GiftArtwork';
import {
  ChatFrameMessage,
  EmoteSpriteArt,
  OfficialBadge,
  StaffRoleBadge,
  StickerSpriteArt,
  VipBadgeArt,
  resolveChatFrameNumber,
} from '../graphics/SpriteArtwork';
import {
  OgPacketChatCard,
  OgPacketDetailModal,
  OgPacketSendModal,
} from './OgPacketSystem';
import { CpProposalChatCard } from './CpProposalChatCard';
import type {
  AvatarConfig,
  BlockedUserRecord,
  ChatMessageReplyQuote,
  ChatThread,
  EmoteCatalogItem,
  EmoteMotion,
  FriendRecord,
  FriendRelationStatus,
  MomentPost,
  OgPacketChatCardMeta,
  VirtualGift,
} from '../types';
import { uploadAudioAsset, uploadImageAsset } from '../utils/mediaUpload';

function formatLastSeenLabel(lastSeenAt?: string | null): string {
  if (!lastSeenAt) return 'Offline';
  const ts = Date.parse(lastSeenAt);
  if (!Number.isFinite(ts)) return 'Offline';
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (diffMin < 1) return 'Last seen just now';
  if (diffMin < 60) return `Last seen ${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Last seen ${diffHr}h ago`;
  return `Last seen ${new Date(ts).toLocaleDateString()}`;
}

const QUICK_EMOJIS = [
  '😂', '❤️', '🔥', '😍', '🥺', '😭', '🎉', '✨',
  '🙌', '😘', '🥰', '😎', '🤩', '💯', '👑', '🌹',
  '🎁', '🫶', '🥳', '🤝', '👏', '💫', '💎', '🦋',
];

const CURATED_GIFS: Array<{
  id: string;
  label: string;
  imageUrl: string;
  motion: EmoteMotion;
  accent: string;
}> = [
  { id: 'gif-party', label: 'Glow Cheer', imageUrl: '/assets/emotes/panda_emote_03.webp', motion: 'pulse', accent: 'from-amber-500/30 to-rose-500/30 border-amber-300/40' },
  { id: 'gif-love', label: 'Heart Eyes', imageUrl: '/assets/emotes/panda_emote_13.webp', motion: 'pulse', accent: 'from-rose-500/30 to-pink-500/30 border-rose-300/40' },
  { id: 'gif-champion', label: 'Champion', imageUrl: '/assets/emotes/panda_emote_18.webp', motion: 'pulse', accent: 'from-amber-400/30 to-yellow-600/30 border-amber-300/40' },
  { id: 'gif-laugh', label: 'HAHAHA', imageUrl: '/assets/emotes/panda_emote_17.webp', motion: 'pulse', accent: 'from-cyan-500/30 to-sky-500/30 border-cyan-300/40' },
  { id: 'gif-kiss', label: 'Blow Kiss', imageUrl: '/assets/emotes/panda_emote_04.webp', motion: 'pulse', accent: 'from-pink-500/30 to-fuchsia-500/30 border-pink-300/40' },
  { id: 'gif-hug', label: 'Teddy Hug', imageUrl: '/assets/emotes/panda_emote_20.webp', motion: 'pulse', accent: 'from-emerald-500/30 to-teal-500/30 border-emerald-300/40' },
  { id: 'gif-cool', label: 'Thug Life', imageUrl: '/assets/emotes/panda_emote_16.webp', motion: 'pulse', accent: 'from-sky-500/30 to-indigo-500/30 border-sky-300/40' },
  { id: 'gif-angel', label: 'Panda Angel', imageUrl: '/assets/emotes/panda_emote_25.webp', motion: 'pulse', accent: 'from-indigo-500/30 to-cyan-500/30 border-cyan-300/40' },
];

interface PendingFriendRequestItem {
  id: number;
  requesterUid: string;
  name: string;
  publicId: string;
  photoUrl?: string;
  createdAt?: string;
}

interface SearchUserResult {
  uid: string;
  publicId: string;
  name: string;
  handle: string;
  photoUrl?: string | null;
  vipLevel: number;
  online: boolean;
  lastSeenAt?: string | null;
  equippedFrameId?: string | null;
  friendStatus?: FriendRelationStatus;
}

interface ChatSectionProps {
  threads: ChatThread[];
  coins: number;
  gifts: VirtualGift[];
  userProfile?: AvatarConfig;
  currentUserUid?: string;
  authToken?: string | null;
  emotesCatalog?: EmoteCatalogItem[];
  blockedUsers?: BlockedUserRecord[];
  nicknamesByUid?: Record<string, string>;
  equippedBubbleId?: string;
  equippedBubbleColor?: string;
  pendingFriendRequests?: PendingFriendRequestItem[];
  outgoingPendingFriendUids?: string[];
  sharedMoments?: MomentPost[];
  onSelectThread: (friendUid: string) => void;
  onSetNickname?: (targetUid: string, nickname: string) => Promise<void> | void;
  onRemoveGuardRelationship?: (guardUid: string, ownerUid: string) => Promise<void> | void;
  onSendChatMessage: (
    friendUid: string,
    text: string,
    imageUrl?: string,
    kind?: 'chat' | 'photo' | 'sticker' | 'gif' | 'emote',
    replyTo?: ChatMessageReplyQuote | null
  ) => void;
  onSendVoiceMessage?: (
    friendUid: string,
    audioUrl: string,
    durationSec: number,
    replyTo?: ChatMessageReplyQuote | null
  ) => void;
  onDeleteMessage?: (messageId: string) => void;
  onTypingChange?: (friendUid: string, isTyping: boolean) => void;
  onSendGift: (
    gift: VirtualGift,
    recipientName: string,
    quantity?: number,
    recipientUid?: string,
    customMessage?: string,
    opts?: { dmPeerUid?: string }
  ) => void;
  onJoinFriendVoiceRoom: (roomUid: string) => void;
  onJoinGameMatch?: (gameType: string, matchId: string) => void;
  onAddFriendByUid: (uid: string) => Promise<string> | string;
  onCancelFriendRequest?: (targetUid: string) => Promise<string> | string;
  onRespondFriendRequest?: (relationId: number, accept: boolean) => void;
  onUnfriendUser?: (targetUid: string, targetName: string) => void;
  onBlockUser?: (targetUid: string, targetName: string) => void;
  onUnblockUser?: (targetUid: string, targetName: string) => void;
  onReportUser?: (targetUid: string, targetName: string, reason: string) => void;
  onLoadOlderMessages?: (friendUid: string) => void;
  hasMoreMessagesByUid?: Record<string, boolean>;
  onInspectUserById?: (uid: string) => void;
  friends?: FriendRecord[];
  onOpenMoment?: (momentId: string) => void;
  onOpenShop?: () => void;
  onRefreshState?: () => void;
  onNotify?: (message: string) => void;
  activePeerUid?: string | null;
  activePeerNonce?: number;
  onActiveConversationChange?: (isOpen: boolean) => void;
  onRespondCpRequest?: (proposalId: string, accept: boolean) => Promise<void>;
  onOpenFamily?: (initialTab?: 'profile' | 'manage') => void;
}

export const ChatSection: React.FC<ChatSectionProps> = ({
  threads,
  coins,
  gifts,
  userProfile = USER_PROFILE,
  authToken = null,
  emotesCatalog = [],
  blockedUsers = [],
  nicknamesByUid = {},
  equippedBubbleId,
  equippedBubbleColor,
  pendingFriendRequests = [],
  outgoingPendingFriendUids = [],
  onSelectThread,
  onSetNickname,
  onRemoveGuardRelationship,
  onSendChatMessage,
  onSendVoiceMessage,
  onDeleteMessage,
  onTypingChange,
  onSendGift,
  onJoinFriendVoiceRoom,
  onJoinGameMatch,
  onAddFriendByUid,
  onCancelFriendRequest,
  onRespondFriendRequest,
  onUnfriendUser,
  onBlockUser,
  onUnblockUser,
  onReportUser,
  onLoadOlderMessages,
  hasMoreMessagesByUid = {},
  onInspectUserById,
  friends = [],
  onOpenMoment,
  onOpenShop,
  onRefreshState,
  onNotify,
  activePeerUid,
  activePeerNonce,
  onActiveConversationChange,
  onRespondCpRequest,
  onOpenFamily,
}) => {
  const [showIdSearch, setShowIdSearch] = useState(true);
  const [showAddFriend, setShowAddFriend] = useState(false);
  const [showFriendRequests, setShowFriendRequests] = useState(false);
  const [showGroupPanel, setShowGroupPanel] = useState(false);
  const [familyChatSummary, setFamilyChatSummary] = useState<FamilyChatSummary | null>(null);
  const [familyChatOpen, setFamilyChatOpen] = useState(false);
  const [showOgPacketModal, setShowOgPacketModal] = useState(false);
  const [activeOgPacketId, setActiveOgPacketId] = useState<string | null>(null);
  const [ogPacketOverrides, setOgPacketOverrides] = useState<Record<string, OgPacketChatCardMeta>>({});
  const [showPrivatePhotoPicker, setShowPrivatePhotoPicker] = useState(false);
  const [privatePhotoDuration, setPrivatePhotoDuration] = useState<number>(7);
  const [sendingPrivatePhoto, setSendingPrivatePhoto] = useState(false);
  const [localExpiredPhotoIds, setLocalExpiredPhotoIds] = useState<Record<string, boolean>>({});
  const [activePrivateViewer, setActivePrivateViewer] = useState<{
    photoId: string;
    senderName: string;
    mediaUrl: string;
    durationSeconds: number;
    expiresAtIso: string;
  } | null>(null);
  const [idQuery, setIdQuery] = useState('');
  const [addUidInput, setAddUidInput] = useState('');
  const [addNotice, setAddNotice] = useState('');
  const [searchResults, setSearchResults] = useState<SearchUserResult[]>([]);
  const [searchPage, setSearchPage] = useState(1);
  const [searchHasMore, setSearchHasMore] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [onlyInRoom, setOnlyInRoom] = useState(false);
  const [selectedUid, setSelectedUid] = useState<string>(activePeerUid || threads[0]?.friendUid || '');
  const [mobileConvoOpen, setMobileConvoOpen] = useState(Boolean(activePeerUid));
  const [draft, setDraft] = useState('');
  const [pendingPhotos, setPendingPhotos] = useState<
    Array<{
      id: string;
      file: File;
      previewUrl: string;
      uploadedUrl?: string;
      progress: number;
      status: 'uploading' | 'ready' | 'error';
      error?: string;
    }>
  >([]);
  const [trayTab, setTrayTab] = useState<'emoji' | 'sticker' | 'gif' | 'emote' | null>(null);
  const [showPlusMenu, setShowPlusMenu] = useState(false);
  const [showConvoMenu, setShowConvoMenu] = useState(false);
  const [showNicknameModal, setShowNicknameModal] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState('');
  const [nicknameSaving, setNicknameSaving] = useState(false);
  const [guardPairInfo, setGuardPairInfo] = useState<{
    hasGuard: boolean;
    direction?: string;
    ownerPublicId?: string;
    guardPublicId?: string;
    totalCoins?: number;
  } | null>(null);
  const [showRemoveGuardConfirm, setShowRemoveGuardConfirm] = useState(false);
  const [removingGuard, setRemovingGuard] = useState(false);
  const [convoActionNotice, setConvoActionNotice] = useState<string | null>(null);
  const [viewportStyle, setViewportStyle] = useState<{ height: string; top: string }>({
    height: '100dvh',
    top: '0px',
  });
  const [showGiftModal, setShowGiftModal] = useState(false);
  const [selectedGiftId, setSelectedGiftId] = useState<string>(gifts[0]?.id || '');
  const [dmGiftCategory, setDmGiftCategory] = useState<'gift' | 'ring' | 'lucky' | 'package' | 'vip'>('gift');
  const [giftQty, setGiftQty] = useState<number>(1);
  const [giftModalMsg, setGiftModalMsg] = useState('');
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [lightboxZoom, setLightboxZoom] = useState<number>(1);
  const [replyingTo, setReplyingTo] = useState<ChatMessageReplyQuote | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceUploading, setVoiceUploading] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [liveReaction, setLiveReaction] = useState<{
    emoteNumber: number;
    imageUrl?: string;
    label: string;
    motion: EmoteMotion;
    key: number;
  } | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const recordingSecondsRef = useRef<number>(0);
  const typingTimerRef = useRef<number | null>(null);
  const typingActiveRef = useRef<boolean>(false);
  const copiedMsgTimerRef = useRef<number | null>(null);
  const focusScrollTimerRef = useRef<number | null>(null);
  const pendingPhotosRef = useRef(pendingPhotos);
  pendingPhotosRef.current = pendingPhotos;

  useEffect(() => {
    return () => {
      if (copiedMsgTimerRef.current !== null) {
        window.clearTimeout(copiedMsgTimerRef.current);
      }
      if (focusScrollTimerRef.current !== null) {
        window.clearTimeout(focusScrollTimerRef.current);
      }
      for (const p of pendingPhotosRef.current) {
        try {
          URL.revokeObjectURL(p.previewUrl);
        } catch {
          // ignore revoke failure
        }
      }
    };
  }, []);

  useEffect(() => {
    const onPacketEvent = (e: Event) => {
      const detail = (e as CustomEvent<Record<string, unknown>>).detail;
      if (!detail) return;
      const pkt = detail.packet as OgPacketChatCardMeta | undefined;
      if (pkt?.packetId) {
        setOgPacketOverrides((prev) => ({ ...prev, [pkt.packetId]: pkt }));
      }
    };
    window.addEventListener('og-packet-event', onPacketEvent);
    return () => window.removeEventListener('og-packet-event', onPacketEvent);
  }, []);

  const resolveNickname = (uid?: string | null, publicId?: string | null): string => {
    const byPub = publicId ? nicknamesByUid[publicId] : undefined;
    if (byPub && byPub.trim()) return byPub.trim();
    const byUid = uid ? nicknamesByUid[uid] : undefined;
    if (byUid && byUid.trim()) return byUid.trim();
    return '';
  };

  const selfChatFrameNum = resolveChatFrameNumber(equippedBubbleId);
  const blockedIdSet = new Set(
    blockedUsers.flatMap((b) => [b.uid, b.publicId]).filter(Boolean)
  );
  const uniqueFriendRequests = pendingFriendRequests.filter(
    (req, idx, arr) =>
      arr.findIndex((r) =>
        r.requesterUid && req.requesterUid
          ? r.requesterUid === req.requesterUid
          : r.id === req.id
      ) === idx
  );

  const visibleThreads = threads
    .filter((t) => {
      if (
        !t.isOfficialPinned &&
        (blockedIdSet.has(t.friendUid) || (t.friendPublicId && blockedIdSet.has(t.friendPublicId)))
      ) {
        return false;
      }
      const matchesQuery =
        !idQuery.trim() ||
        t.friendUid.toLowerCase().includes(idQuery.trim().toLowerCase()) ||
        t.friendName.toLowerCase().includes(idQuery.trim().toLowerCase());
      const matchesInRoom = !onlyInRoom || (t.status === 'In Voice Room' && !!t.voiceRoomUid);
      return matchesQuery && matchesInRoom;
    })
    .slice()
    .sort((a, b) => {
      const aPinned = a.isOfficialPinned ? 1 : 0;
      const bPinned = b.isOfficialPinned ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;
      const aTs = a.lastMessageAt ? Date.parse(a.lastMessageAt) : 0;
      const bTs = b.lastMessageAt ? Date.parse(b.lastMessageAt) : 0;
      if (aTs !== bTs) return bTs - aTs;
      if (a.unread !== b.unread) return b.unread - a.unread;
      return (b.online ? 1 : 0) - (a.online ? 1 : 0);
    });

  const activeThread =
    visibleThreads.find((t) => t.friendUid === selectedUid) ?? visibleThreads[0] ?? threads[0];
  const selectedGiftForModal =
    gifts.find((g) => g.id === selectedGiftId) ?? gifts[0] ?? null;
  const activePeerTargetId = activeThread
    ? activeThread.friendPublicId || activeThread.friendUid
    : '';
  const activePeerNickname = activeThread
    ? resolveNickname(activeThread.friendUid, activeThread.friendPublicId)
    : '';
  const activeDisplayName = activeThread
    ? activePeerNickname || activeThread.friendName
    : '';
  const otherUnreadCount = threads.reduce(
    (sum, t) => sum + (t.friendUid !== activeThread?.friendUid ? t.unread || 0 : 0),
    0
  );

  useEffect(() => {
    if (activePeerUid) {
      setSelectedUid(activePeerUid);
      setMobileConvoOpen(true);
    }
  }, [activePeerUid, activePeerNonce]);

  useEffect(() => {
    setReplyingTo(null);
    setVoiceError(null);
    setShowConvoMenu(false);
    setShowPlusMenu(false);
    setConvoActionNotice(null);
    setGuardPairInfo(null);
    return () => {
      if (typingTimerRef.current) {
        window.clearTimeout(typingTimerRef.current);
        typingTimerRef.current = null;
      }
      if (typingActiveRef.current && activeThread?.friendUid) {
        typingActiveRef.current = false;
        onTypingChange?.(activeThread.friendUid, false);
      }
    };
  }, [activeThread?.friendUid]);

  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) window.clearInterval(recordingTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore cleanup stop
        }
      }
      if (recordingStreamRef.current) {
        recordingStreamRef.current.getTracks().forEach((tr) => tr.stop());
      }
    };
  }, []);

  useEffect(() => {
    if (mobileConvoOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [mobileConvoOpen, activeThread?.messages.length]);

  const loadFamilyChatSummary = React.useCallback(async () => {
    try {
      const resp = await apiFetch('/api/family/chat-summary');
      const d = (await resp.json().catch(() => ({}))) as { ok?: boolean; summary?: FamilyChatSummary | null };
      if (resp.ok && d.ok) {
        setFamilyChatSummary(d.summary || null);
        if (!d.summary) setFamilyChatOpen(false);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadFamilyChatSummary();
    const unsub = ogRealtime.subscribe((evt) => {
      if (evt.type === 'family:updated') {
        void loadFamilyChatSummary();
      }
    });
    return () => unsub();
  }, [loadFamilyChatSummary]);

  const familyUnreadCount = React.useMemo(() => {
    if (!familyChatSummary || familyChatOpen) return 0;
    try {
      const lastRead = Number(
        localStorage.getItem(`ogv_family_chat_read_${userProfile.uid || 'me'}_${familyChatSummary.familyId}`) || 0
      );
      if (familyChatSummary.latestMessageId > lastRead) {
        return Math.min(99, Math.max(1, familyChatSummary.latestMessageId - lastRead));
      }
    } catch {
      return 0;
    }
    return 0;
  }, [familyChatSummary, familyChatOpen, userProfile.uid]);

  useEffect(() => {
    const isOpen = Boolean((mobileConvoOpen && activeThread) || familyChatOpen);
    onActiveConversationChange?.(isOpen);
    return () => {
      onActiveConversationChange?.(false);
    };
  }, [mobileConvoOpen, activeThread, familyChatOpen, onActiveConversationChange]);

  useEffect(() => {
    if (!mobileConvoOpen || typeof window === 'undefined') return;
    const vv = window.visualViewport;
    if (!vv) {
      setViewportStyle({ height: '100dvh', top: '0px' });
      return;
    }
    const syncViewport = () => {
      const keyboardOpen = window.innerHeight - vv.height > 80;
      if (keyboardOpen) {
        setViewportStyle({
          height: `${Math.round(vv.height)}px`,
          top: `${Math.max(0, Math.round(vv.offsetTop))}px`,
        });
      } else {
        setViewportStyle({
          height: '100dvh',
          top: '0px',
        });
      }
      messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
    };
    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
    };
  }, [mobileConvoOpen]);

  useEffect(() => {
    if (!mobileConvoOpen || !activeThread) return;
    const lastMsg = activeThread.messages[activeThread.messages.length - 1];
    if (activeThread.unread > 0 || (lastMsg && !lastMsg.isSelf && !lastMsg.readAt)) {
      fetch(`/api/messages/dm/${encodeURIComponent(activeThread.friendUid)}/read`, {
        method: 'POST',
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      }).catch(() => {});
    }
  }, [mobileConvoOpen, activeThread?.friendUid, activeThread?.unread, activeThread?.messages.length, authToken]);

  useEffect(() => {
    if (!mobileConvoOpen || !activePeerTargetId || !authToken) {
      setGuardPairInfo(null);
      return;
    }
    let cancelled = false;
    fetch(`/api/guards/pair/${encodeURIComponent(activePeerTargetId)}`, {
      credentials: 'include',
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: {
        ok?: boolean;
        hasGuard?: boolean;
        direction?: string;
        ownerPublicId?: string;
        guardPublicId?: string;
        totalCoins?: number;
      } | null) => {
        if (cancelled || !d?.ok) return;
        setGuardPairInfo({
          hasGuard: Boolean(d.hasGuard),
          direction: d.direction,
          ownerPublicId: d.ownerPublicId,
          guardPublicId: d.guardPublicId,
          totalCoins: d.totalCoins,
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [mobileConvoOpen, activePeerTargetId, authToken]);

  const photoUploading = pendingPhotos.some((p) => p.status === 'uploading');
  const readyPhotos = pendingPhotos.filter((p) => p.status === 'ready' && p.uploadedUrl);

  const handleSelect = (uid: string) => {
    setSelectedUid(uid);
    setMobileConvoOpen(true);
    onSelectThread(uid);
  };

  const handleDraftChange = (val: string) => {
    setDraft(val);
    if (!activeThread || !onTypingChange) return;
    const hasText = val.trim().length > 0;
    if (hasText && !typingActiveRef.current) {
      typingActiveRef.current = true;
      onTypingChange(activeThread.friendUid, true);
    }
    if (typingTimerRef.current) {
      window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    if (hasText) {
      typingTimerRef.current = window.setTimeout(() => {
        typingTimerRef.current = null;
        if (typingActiveRef.current) {
          typingActiveRef.current = false;
          onTypingChange(activeThread.friendUid, false);
        }
      }, 2400);
    } else if (typingActiveRef.current) {
      typingActiveRef.current = false;
      onTypingChange(activeThread.friendUid, false);
    }
  };

  const handleCopyMessage = (msgId: string, text: string) => {
    if (!text) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text).catch(() => {});
    }
    if (copiedMsgTimerRef.current !== null) {
      window.clearTimeout(copiedMsgTimerRef.current);
    }
    setCopiedMsgId(msgId);
    copiedMsgTimerRef.current = window.setTimeout(() => {
      copiedMsgTimerRef.current = null;
      setCopiedMsgId((cur) => (cur === msgId ? null : cur));
    }, 1600);
  };

  const stopVoiceRecording = (cancel = false) => {
    if (recordingTimerRef.current) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    const rec = mediaRecorderRef.current;
    if (!rec) {
      setIsRecordingVoice(false);
      return;
    }
    if (cancel) {
      rec.ondataavailable = null;
      rec.onstop = () => {
        recordingStreamRef.current?.getTracks().forEach((tr) => tr.stop());
        recordingStreamRef.current = null;
      };
    }
    if (rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // ignore stop errors
      }
    }
    setIsRecordingVoice(false);
  };

  const handleToggleVoiceRecording = async () => {
    if (!activeThread || voiceUploading) return;
    if (isRecordingVoice) {
      stopVoiceRecording(false);
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceError('Voice recording is not supported in this browser.');
      return;
    }
    setVoiceError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordingStreamRef.current = stream;
      recordingChunksRef.current = [];
      recordingSecondsRef.current = 0;
      setRecordingSeconds(0);
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordingChunksRef.current.push(ev.data);
        }
      };
      const targetPeerUid = activeThread.friendUid;
      const quoteForVoice = replyingTo;
      recorder.onstop = () => {
        recordingStreamRef.current?.getTracks().forEach((tr) => tr.stop());
        recordingStreamRef.current = null;
        mediaRecorderRef.current = null;
        if (recordingTimerRef.current) {
          window.clearInterval(recordingTimerRef.current);
          recordingTimerRef.current = null;
        }
        const durationSec = Math.max(1, recordingSecondsRef.current);
        const chunks = recordingChunksRef.current;
        recordingChunksRef.current = [];
        if (chunks.length === 0) return;
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 400) return;
        setVoiceUploading(true);
        void uploadAudioAsset(blob, { authToken })
          .then((audioUrl) => {
            onSendVoiceMessage?.(targetPeerUid, audioUrl, durationSec, quoteForVoice);
            setReplyingTo(null);
          })
          .catch((err) => {
            setVoiceError(err instanceof Error ? err.message : 'Failed to upload voice note.');
          })
          .finally(() => {
            setVoiceUploading(false);
            setRecordingSeconds(0);
          });
      };
      recorder.start(250);
      setIsRecordingVoice(true);
      recordingTimerRef.current = window.setInterval(() => {
        recordingSecondsRef.current += 1;
        setRecordingSeconds(recordingSecondsRef.current);
        if (recordingSecondsRef.current >= 120) {
          stopVoiceRecording(false);
        }
      }, 1000);
    } catch {
      setVoiceError('Microphone permission is required for voice notes.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || photoUploading || (!draft.trim() && readyPhotos.length === 0)) return;
    if (typingTimerRef.current) {
      window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    if (typingActiveRef.current) {
      typingActiveRef.current = false;
      onTypingChange?.(activeThread.friendUid, false);
    }

    const caption = draft.trim();
    if (readyPhotos.length > 0) {
      readyPhotos.forEach((p, idx) => {
        const textForPhoto = idx === 0 && caption ? caption : 'Sent a photo';
        onSendChatMessage(
          activeThread.friendUid,
          textForPhoto,
          p.uploadedUrl!,
          'photo',
          idx === 0 ? replyingTo : undefined
        );
      });
      pendingPhotos.forEach((p) => {
        try {
          URL.revokeObjectURL(p.previewUrl);
        } catch {
          // ignore revoke
        }
      });
      setPendingPhotos([]);
    } else if (caption) {
      onSendChatMessage(activeThread.friendUid, caption, undefined, 'chat', replyingTo);
    }

    setDraft('');
    setReplyingTo(null);
    setTrayTab(null);
  };

  const uploadSingleQueuedPhoto = async (photoId: string, file: File) => {
    setPendingPhotos((prev) =>
      prev.map((p) =>
        p.id === photoId ? { ...p, status: 'uploading', progress: 12, error: undefined } : p
      )
    );
    try {
      const uploadedUrl = await uploadImageAsset(file, {
        authToken,
        maxDim: 1080,
        quality: 0.82,
        maxCompressedBytes: 680_000,
        onProgress: (pct) => {
          setPendingPhotos((prev) =>
            prev.map((p) => (p.id === photoId ? { ...p, progress: pct } : p))
          );
        },
      });
      setPendingPhotos((prev) =>
        prev.map((p) =>
          p.id === photoId ? { ...p, status: 'ready', progress: 100, uploadedUrl } : p
        )
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      setPendingPhotos((prev) =>
        prev.map((p) => (p.id === photoId ? { ...p, status: 'error', error: msg } : p))
      );
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []).slice(0, 8);
    e.target.value = '';
    if (fileList.length === 0 || !activeThread) return;
    const queued = fileList.map((file, idx) => ({
      id: `dm-photo-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
      file,
      previewUrl: URL.createObjectURL(file),
      progress: 8,
      status: 'uploading' as const,
    }));
    setPendingPhotos((prev) => [...prev, ...queued].slice(0, 9));
    for (const item of queued) {
      void uploadSingleQueuedPhoto(item.id, item.file);
    }
  };

  const handlePrivatePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeThread || sendingPrivatePhoto) return;
    setSendingPrivatePhoto(true);
    try {
      const uploadedUrl = await uploadImageAsset(file, {
        authToken,
        maxDim: 1280,
        quality: 0.85,
        maxCompressedBytes: 750_000,
      });
      const resp = await fetch('/api/messages/private-photo/send', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          recipientUid: activeThread.friendPublicId || activeThread.friendUid,
          mediaUrl: uploadedUrl,
          durationSeconds: privatePhotoDuration,
        }),
      });
      const data = (await resp.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!resp.ok || !data?.ok) {
        setConvoActionNotice(data?.error || 'Could not send Private Photo.');
        return;
      }
      setShowPrivatePhotoPicker(false);
      setShowPlusMenu(false);
      onRefreshState?.();
    } catch {
      setConvoActionNotice('Failed to upload Private Photo.');
    } finally {
      setSendingPrivatePhoto(false);
    }
  };

  const handleOpenPrivatePhoto = async (photoId: string, senderName: string) => {
    try {
      const resp = await fetch(`/api/messages/private-photo/${encodeURIComponent(photoId)}/open`, {
        method: 'POST',
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      const data = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        mediaUrl?: string;
        durationSeconds?: number;
        expiresAt?: string;
        error?: string;
      } | null;
      if (!resp.ok || !data?.ok || !data.mediaUrl || !data.expiresAt) {
        setLocalExpiredPhotoIds((prev) => ({ ...prev, [photoId]: true }));
        setConvoActionNotice(data?.error || 'Photo Expired.');
        return;
      }
      setActivePrivateViewer({
        photoId,
        senderName,
        mediaUrl: data.mediaUrl,
        durationSeconds: Number(data.durationSeconds ?? 7),
        expiresAtIso: data.expiresAt,
      });
    } catch {
      setConvoActionNotice('Unable to open Private Photo.');
    }
  };

  const handleRemoveQueuedPhoto = (photoId: string) => {
    setPendingPhotos((prev) => {
      const target = prev.find((p) => p.id === photoId);
      if (target) {
        try {
          URL.revokeObjectURL(target.previewUrl);
        } catch {
          // ignore
        }
      }
      return prev.filter((p) => p.id !== photoId);
    });
  };

  useEffect(() => {
    setSearchPage(1);
  }, [addUidInput]);

  useEffect(() => {
    const q = addUidInput.trim();
    if (!showAddFriend || q.length < 2) {
      setSearchResults([]);
      setSearchHasMore(false);
      setSearchLoading(false);
      return;
    }
    let cancelled = false;
    setSearchLoading(true);
    const timer = window.setTimeout(() => {
      fetch(`/api/users/search?q=${encodeURIComponent(q)}&page=${searchPage}&limit=12`, {
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { ok?: boolean; users?: SearchUserResult[]; hasMore?: boolean } | null) => {
          if (cancelled) return;
          setSearchLoading(false);
          if (data?.ok && Array.isArray(data.users)) {
            const filtered = data.users.filter((u) => u.uid !== userProfile.uid);
            setSearchResults((prev) =>
              searchPage > 1
                ? [
                    ...prev,
                    ...filtered.filter((u) => !prev.some((existing) => existing.uid === u.uid)),
                  ]
                : filtered
            );
            setSearchHasMore(Boolean(data.hasMore));
          }
        })
        .catch(() => {
          if (!cancelled) setSearchLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [addUidInput, searchPage, showAddFriend, authToken, userProfile.uid]);

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addUidInput.trim()) return;
    const msg = await Promise.resolve(onAddFriendByUid(addUidInput.trim()));
    setAddNotice(msg);
    setAddUidInput('');
  };

  return (
    <div className="space-y-4">
      {/* Chats Header Bar */}
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Chats</h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowFriendRequests((v) => !v);
              setShowAddFriend(false);
            }}
            title="Friend Requests"
            aria-label="Friend Requests"
            className={`relative flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${
              showFriendRequests
                ? 'border-violet-400 bg-violet-100 text-violet-700 dark:border-cyan-400 dark:bg-cyan-500/20 dark:text-cyan-200'
                : 'border-violet-200 bg-white text-slate-700 shadow-xs hover:bg-violet-50 dark:border-white/10 dark:bg-[#132038] dark:text-slate-200 dark:hover:bg-[#192946]'
            }`}
          >
            <UserPlus className="h-4.5 w-4.5" />
            {uniqueFriendRequests.length > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-rose-500 px-1 font-mono-tabular text-[9px] font-black text-white shadow-xs">
                {uniqueFriendRequests.length > 99 ? '99+' : uniqueFriendRequests.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowGroupPanel(true);
              setShowAddFriend(false);
              setShowFriendRequests(false);
            }}
            title="Group Chats"
            aria-label="Group Chats"
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-violet-200 bg-white px-3 text-xs font-extrabold text-violet-700 shadow-xs transition-colors hover:bg-violet-50 dark:border-white/10 dark:bg-[#132038] dark:text-cyan-200 dark:hover:bg-[#192946]"
          >
            <Users className="h-4 w-4" />
            <span>Group</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAddFriend((v) => !v);
              setShowFriendRequests(false);
            }}
            title="Add Friend by UID"
            aria-label="Add Friend"
            className={`flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${
              showAddFriend
                ? 'border-violet-400 bg-violet-100 text-violet-700 dark:border-cyan-400 dark:bg-cyan-500/20 dark:text-cyan-200'
                : 'border-violet-200 bg-white text-slate-700 shadow-xs hover:bg-violet-50 dark:border-white/10 dark:bg-[#132038] dark:text-slate-200 dark:hover:bg-[#192946]'
            }`}
          >
            <Plus className="h-4.5 w-4.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowIdSearch((v) => !v)}
            title="Search by User ID"
            aria-label="Search Chats"
            className={`flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${
              showIdSearch
                ? 'border-violet-400 bg-violet-100 text-violet-700 dark:border-cyan-400 dark:bg-cyan-500/20 dark:text-cyan-200'
                : 'border-violet-200 bg-white text-slate-700 shadow-xs hover:bg-violet-50 dark:border-white/10 dark:bg-[#132038] dark:text-slate-200 dark:hover:bg-[#192946]'
            }`}
          >
            <Search className="h-4.5 w-4.5" />
          </button>
        </div>
      </div>

      {/* Top User ID Search Bar + In-Room Filter */}
      {showIdSearch && (
        <div className="space-y-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={idQuery}
              onChange={(e) => setIdQuery(e.target.value)}
              placeholder="Search chats by User ID (e.g. 100001) or name..."
              className="w-full rounded-2xl border border-violet-200 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 placeholder-slate-400 shadow-xs focus:border-violet-500 focus:outline-none dark:border-white/10 dark:bg-[#0D1526] dark:text-white dark:placeholder-slate-500 dark:focus:border-cyan-400"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyInRoom(false)}
              className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                !onlyInRoom
                  ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white dark:bg-cyan-500 dark:from-cyan-500 dark:to-cyan-500 dark:text-slate-950'
                  : 'border border-violet-200 bg-white text-slate-600 dark:border-white/10 dark:bg-[#0D1526] dark:text-slate-300'
              }`}
            >
              All Chats
            </button>
            <button
              type="button"
              onClick={() => setOnlyInRoom(true)}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                onlyInRoom
                  ? 'bg-emerald-500 text-white dark:text-slate-950'
                  : 'border border-violet-200 bg-white text-slate-600 dark:border-white/10 dark:bg-[#0D1526] dark:text-slate-300'
              }`}
            >
              <Users className="h-3 w-3" />
              <span>In Voice Room</span>
            </button>
          </div>
        </div>
      )}

      {/* Incoming Friend Requests Panel */}
      {showFriendRequests && (
        <div className="space-y-2.5 rounded-2xl border border-violet-200 bg-white p-3.5 shadow-sm dark:border-cyan-400/30 dark:bg-[#0D1526]">
          <div className="flex items-center justify-between border-b border-violet-100 pb-2 dark:border-white/10">
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-violet-600 dark:text-cyan-300" />
              <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Friend Requests ({uniqueFriendRequests.length})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowFriendRequests(false)}
              aria-label="Close Friend Requests"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {uniqueFriendRequests.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
              No pending friend requests right now.
            </p>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {uniqueFriendRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between gap-2.5 rounded-xl border border-violet-100 bg-slate-50 px-3 py-2.5 text-xs dark:border-white/10 dark:bg-[#070B14]"
                >
                  <button
                    type="button"
                    onClick={() => onInspectUserById?.(req.publicId || req.requesterUid)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left hover:opacity-90"
                  >
                    {req.photoUrl ? (
                      <img
                        src={req.photoUrl}
                        alt={req.name}
                        className="h-10 w-10 shrink-0 rounded-full border border-violet-200 object-cover dark:border-white/15"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-100 font-display text-sm font-bold text-violet-700 dark:bg-cyan-500/20 dark:text-cyan-200">
                        {(req.name || 'U').slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="truncate font-bold text-slate-900 dark:text-white">
                        {req.name}
                      </div>
                      <div className="font-mono-tabular text-[10px] text-slate-500 dark:text-slate-400">
                        ID {req.publicId || req.requesterUid}
                      </div>
                      {req.createdAt && (
                        <div className="mt-0.5 text-[10px] font-medium text-violet-600 dark:text-cyan-300">
                          Received:{' '}
                          {new Date(req.createdAt).toLocaleDateString([], {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}{' '}
                          ·{' '}
                          {new Date(req.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      )}
                    </div>
                  </button>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onRespondFriendRequest?.(req.id, true)}
                      className="rounded-xl bg-emerald-500 px-3 py-1.5 text-[11px] font-extrabold text-white shadow-xs hover:bg-emerald-600 dark:text-slate-950"
                    >
                      Add Back
                    </button>
                    <button
                      type="button"
                      onClick={() => onRespondFriendRequest?.(req.id, false)}
                      className="rounded-xl bg-rose-100 px-3 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:hover:bg-rose-500/35"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Optional Add Friend Inline Bar + Live Directory Search */}
      {showAddFriend && (
        <div className="space-y-2 rounded-2xl border border-violet-200 bg-white p-3 shadow-sm dark:border-cyan-400/25 dark:bg-[#0D1526]">
          <form onSubmit={handleAddFriend} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={addUidInput}
              onChange={(e) => setAddUidInput(e.target.value)}
              placeholder="Search Name or OG VELOCITY ID (e.g. 100001)..."
              className="min-w-[200px] flex-1 rounded-xl border border-violet-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-violet-500 focus:outline-none dark:border-white/10 dark:bg-[#070B14] dark:text-white dark:placeholder-slate-500 dark:focus:border-cyan-400"
            />
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 px-4 py-2 text-xs font-extrabold text-white hover:brightness-105 dark:from-cyan-500 dark:to-teal-400 dark:text-slate-950"
            >
              <UserPlus className="h-4 w-4 shrink-0" />
              <span>Add Friend</span>
            </button>
            {addNotice && <span className="w-full text-xs text-emerald-600 dark:text-emerald-300">{addNotice}</span>}
          </form>
          {searchResults.length > 0 && (
            <div className="space-y-2">
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {searchResults.map((u) => {
                  const isAlreadyFriend =
                    u.friendStatus === 'friends' ||
                    threads.some(
                      (t) =>
                        t.friendUid === u.uid ||
                        t.friendUid === u.publicId ||
                        t.friendPublicId === u.uid ||
                        t.friendPublicId === u.publicId
                    );
                  const isOutgoingPending =
                    u.friendStatus === 'pending_outgoing' ||
                    outgoingPendingFriendUids.includes(u.uid) ||
                    outgoingPendingFriendUids.includes(u.publicId);
                  const status: FriendRelationStatus = isAlreadyFriend
                    ? 'friends'
                    : isOutgoingPending
                      ? 'pending_outgoing'
                      : (u.friendStatus ?? 'none');
                  return (
                    <div
                      key={u.uid}
                      className="flex items-center justify-between gap-2 rounded-xl border border-violet-100 bg-slate-50 px-3 py-2 text-xs dark:border-white/10 dark:bg-[#070B14]"
                    >
                      <button
                        type="button"
                        onClick={() => onInspectUserById?.(u.publicId || u.uid)}
                        className="min-w-0 flex-1 text-left hover:opacity-90"
                      >
                        <div className="truncate font-bold text-slate-900 dark:text-white">
                          {u.name}{' '}
                          {u.online && (
                            <span className="text-[10px] text-emerald-600 dark:text-emerald-400">● Online</span>
                          )}
                        </div>
                        <div className="font-mono-tabular text-[10px] text-slate-500 dark:text-slate-400">
                          {u.publicId} · {u.handle}
                        </div>
                      </button>
                      {status === 'friends' ? (
                        <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                          Friends
                        </span>
                      ) : status === 'pending_outgoing' ? (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!onCancelFriendRequest) return;
                            const msg = await Promise.resolve(onCancelFriendRequest(u.publicId || u.uid));
                            setAddNotice(msg);
                            setSearchResults((prev) =>
                              prev.map((row) =>
                                row.uid === u.uid ? { ...row, friendStatus: 'none' } : row
                              )
                            );
                          }}
                          className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-700 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-200"
                        >
                          Cancel Req
                        </button>
                      ) : status === 'pending_incoming' ? (
                        <span className="rounded-lg bg-violet-100 px-2.5 py-1 text-[10px] font-bold text-violet-700 dark:bg-cyan-500/20 dark:text-cyan-200">
                          Requested You
                        </span>
                      ) : status === 'blocked_by_me' ? (
                        <button
                          type="button"
                          onClick={() => {
                            onUnblockUser?.(u.publicId || u.uid, u.name);
                            setSearchResults((prev) =>
                              prev.map((row) =>
                                row.uid === u.uid ? { ...row, friendStatus: 'none' } : row
                              )
                            );
                          }}
                          className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-[10px] font-bold text-rose-700 dark:border-rose-400/40 dark:bg-rose-500/15 dark:text-rose-200"
                        >
                          Unblock
                        </button>
                      ) : status === 'blocked_by_them' ? (
                        <span className="rounded-lg bg-slate-200 px-2 py-1 text-[10px] text-slate-500 dark:bg-white/10 dark:text-slate-400">
                          Unavailable
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            const msg = await Promise.resolve(onAddFriendByUid(u.publicId || u.uid));
                            setAddNotice(msg);
                            setSearchResults((prev) =>
                              prev.map((row) =>
                                row.uid === u.uid
                                  ? { ...row, friendStatus: 'pending_outgoing' }
                                  : row
                              )
                            );
                          }}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 px-3.5 py-2 text-xs font-extrabold text-white hover:brightness-105 dark:bg-cyan-500 dark:from-cyan-500 dark:to-cyan-500 dark:text-slate-950"
                        >
                          <UserPlus className="h-4 w-4 shrink-0" />
                          <span>Add Friend</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              {searchHasMore && (
                <button
                  type="button"
                  disabled={searchLoading}
                  onClick={() => setSearchPage((p) => p + 1)}
                  className="w-full rounded-xl border border-violet-200 bg-slate-50 py-1.5 text-[11px] font-bold text-violet-700 hover:bg-violet-50 disabled:opacity-50 dark:border-white/10 dark:bg-[#070B14] dark:text-cyan-300 dark:hover:bg-white/5"
                >
                  {searchLoading ? 'Loading...' : 'Load More Users'}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Full-Width Chat Threads List */}
      <div className="space-y-2.5">
        {/* Pinned Private Family Group Chat (visible ONLY to current family members) */}
        {familyChatSummary && (
          <button
            type="button"
            onClick={() => setFamilyChatOpen(true)}
            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#8B5CF6]/45 bg-[#171B29] p-3.5 text-left transition hover:border-[#8B5CF6]"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="relative shrink-0">
                <img
                  src={familyChatSummary.logoUrl || DEFAULT_FAMILY_EMBLEM}
                  alt={familyChatSummary.familyName}
                  className="h-11 w-11 rounded-full border border-[#8B5CF6]/60 object-cover"
                />
                <span className="absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-[#0D111D] bg-[#8B5CF6] text-[8px] font-black text-white">
                  F
                </span>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-bold text-white">
                    {familyChatSummary.familyName}
                  </span>
                  <span className="shrink-0 rounded bg-[#8B5CF6]/20 px-1.5 py-0.5 text-[9.5px] font-bold text-[#A78BFA]">
                    Family
                  </span>
                  <span className="shrink-0 text-[10px] font-semibold text-[#9CA3AF]">
                    {familyChatSummary.memberCount}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs text-[#9CA3AF]">
                  {familyChatSummary.lastMessagePreview}
                </p>
              </div>
            </div>
            {familyUnreadCount > 0 && (
              <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#8B5CF6] px-1.5 font-mono text-[10px] font-bold text-white">
                {familyUnreadCount > 99 ? '99+' : familyUnreadCount}
              </span>
            )}
          </button>
        )}

        {familyChatOpen && (
          <FamilyChatScreen
            currentUserUid={userProfile.uid}
            authToken={authToken}
            gifts={gifts}
            unreadBadgeCount={threads.reduce((sum, t) => sum + (t.unread || 0), 0)}
            onBack={() => {
              setFamilyChatOpen(false);
              void loadFamilyChatSummary();
            }}
            onOpenFamilyHome={() => {
              setFamilyChatOpen(false);
              onOpenFamily?.('profile');
            }}
            onOpenFamilySettings={() => {
              setFamilyChatOpen(false);
              onOpenFamily?.('manage');
            }}
            onInspectUser={onInspectUserById}
            onRefreshAccount={onRefreshState}
          />
        )}

        {visibleThreads.length === 0 ? (
          <div className="rounded-2xl border border-violet-100 bg-white p-6 text-center text-xs text-slate-500 shadow-xs dark:border-white/5 dark:bg-[#0D1526] dark:text-slate-400">
            No conversations yet. Open any user profile to send a Direct Message, or tap <strong className="text-violet-600 dark:text-cyan-300">+</strong> above to search OG VELOCITY users by name or ID.
          </div>
        ) : (
          visibleThreads.map((thread) => {
            const avatar: AvatarConfig = {
              id: thread.avatarId || 'av-neutral',
              uid: thread.friendUid,
              publicId: thread.friendPublicId || thread.friendUid,
              name: thread.friendName,
              handle: `@${thread.friendName.toLowerCase().replace(/\s+/g, '')}`,
              photoUrl: thread.friendPhotoUrl ?? thread.photoUrl ?? undefined,
              equippedFrameId: thread.equippedFrameId ?? null,
              accountRole: thread.friendRole,
              isOfficialAdmin:
                thread.isOfficialPinned ||
                thread.isOfficialAdmin ||
                thread.friendRole === 'super_admin',
              skinTone: '#D69E76',
              hairColor: '#1E293B',
              robeColor: '#06B6D4',
              accentColor: '#A5F3FC',
              ornament: 'crown',
            };
            const isSelected = activeThread?.friendUid === thread.friendUid && mobileConvoOpen;
            const lastMsg = thread.messages[thread.messages.length - 1];
            const inRoom = thread.status === 'In Voice Room' && thread.voiceRoomUid;
            const isOnline = inRoom || thread.status === 'Online';
            const friendVip = thread.friendVipLevel ?? 0;

            const threadNick = resolveNickname(thread.friendUid, thread.friendPublicId);
            const threadDisplayName = threadNick || thread.friendName;

            return (
              <div
                key={thread.friendUid}
                onClick={() => handleSelect(thread.friendUid)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelect(thread.friendUid);
                  }
                }}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-colors ${
                  thread.isOfficialPinned
                    ? 'border-violet-200 bg-gradient-to-r from-violet-50/90 via-white to-amber-50/60 shadow-sm hover:border-violet-300 dark:border-amber-400/25 dark:from-[#17122B] dark:via-[#0D1526] dark:to-[#132038]'
                    : isSelected
                      ? 'border-violet-400 bg-violet-50/70 dark:border-cyan-400/50 dark:bg-[#132038]'
                      : 'border-violet-100 bg-white shadow-xs hover:border-violet-300 dark:border-white/5 dark:bg-[#0D1526] dark:hover:border-white/20'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="relative shrink-0 overflow-visible">
                    <AvatarArt
                      avatar={avatar}
                      size={44}
                      frameId={thread.equippedFrameId ?? undefined}
                    />
                    {isOnline && (
                      <span className="absolute right-0 bottom-0 z-30 h-3 w-3 rounded-full border-2 border-white bg-emerald-500 dark:border-[#0D1526] dark:bg-emerald-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {thread.isOfficialPinned && (
                        <span
                          className="shrink-0 text-xs leading-none"
                          title="Pinned Official OG VELOCITY Account"
                          aria-label="Pinned Official Chat"
                        >
                          📌
                        </span>
                      )}
                      <span
                        className="truncate text-sm font-bold text-slate-900 dark:text-white"
                        style={friendVip >= 12 ? getVipNameStyle(friendVip) : undefined}
                      >
                        {threadDisplayName}
                      </span>
                      <StaffRoleBadge
                        role={thread.friendRole}
                        isOfficialAdmin={thread.isOfficialAdmin || thread.isOfficialPinned}
                        size="xs"
                      />
                      {friendVip >= 1 && <VipBadgeArt level={friendVip} size={22} />}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                      {thread.isTyping ? (
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400 animate-pulse">typing...</span>
                      ) : inRoom ? (
                        'In a voice room'
                      ) : lastMsg?.deleted || lastMsg?.kind === 'deleted' ? (
                        <span className="italic text-slate-400 dark:text-slate-500">Message was deleted</span>
                      ) : lastMsg?.kind === 'og_packet' || lastMsg?.ogPacketMeta ? (
                        '🧧 OG Packet'
                      ) : lastMsg?.kind === 'voice' ? (
                        `🎤 Voice note${lastMsg.audioDurationSec ? ` (${lastMsg.audioDurationSec}s)` : ''}`
                      ) : lastMsg?.kind === 'gift' || lastMsg?.giftMeta ? (
                        (() => {
                          const gm = lastMsg.giftMeta;
                          if (gm?.giftName) {
                            return `🎁 Sent ${gm.quantity || 1}x ${gm.giftName}`;
                          }
                          try {
                            const parsed = JSON.parse(lastMsg.text || '{}') as { giftName?: string; quantity?: number };
                            return `🎁 Sent ${parsed.quantity || 1}x ${parsed.giftName || 'Gift'}`;
                          } catch {
                            return '🎁 Sent a Gift';
                          }
                        })()
                      ) : lastMsg?.kind === 'sticker' || lastMsg?.text?.startsWith('[[STICKER:') ? (
                        '🐻 Sent a Sticker'
                      ) : lastMsg?.kind === 'gif' || lastMsg?.text?.startsWith('[[GIF:') ? (
                        '✨ Sent a GIF'
                      ) : lastMsg?.kind === 'emote' || lastMsg?.text?.startsWith('[EMOTE:') ? (
                        '😄 Sent an Emote'
                      ) : lastMsg?.imageUrl ? (
                        `📷 ${lastMsg.text || 'Photo'}`
                      ) : lastMsg?.text?.startsWith('[[ROOM_INVITE:') ? (
                        '🎙️ Invited you to a Voice Room'
                      ) : lastMsg?.text?.startsWith('[[GAME_INVITE:') ? (
                        '🎮 Invited you to a Game'
                      ) : lastMsg ? (
                        lastMsg.text
                      ) : (
                        thread.lastMessagePreview || 'Tap to message'
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <span className="font-mono-tabular text-[10px] text-slate-400 dark:text-slate-500">
                    {lastMsg?.timestamp ||
                      (inRoom
                        ? 'In a voice room'
                        : isOnline
                          ? 'Online'
                          : formatLastSeenLabel(thread.lastSeenAt))}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {thread.unread > 0 && (
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 font-mono-tabular text-[10px] font-bold text-white">
                        {thread.unread}
                      </span>
                    )}
                    {inRoom && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onJoinFriendVoiceRoom(thread.voiceRoomUid!);
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-bold text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-400 dark:hover:bg-emerald-500/30"
                      >
                        <Mic className="h-2.5 w-2.5" />
                        In a voice room
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Dedicated Full-Screen Active Conversation Window (keyboard-safe 100dvh + visualViewport, above BottomNav) */}
      {mobileConvoOpen && activeThread && (
        <div
          style={{ height: viewportStyle.height, top: viewportStyle.top }}
          className="fixed inset-x-0 z-[70] flex flex-col overflow-hidden bg-[#F7F5FC] text-slate-900 dark:bg-gradient-to-b dark:from-[#0C1426] dark:via-[#070B14] dark:to-[#050810] dark:text-white"
        >
          {/* Top Sticky Conversation Header */}
          <header className="relative z-30 shrink-0 border-b border-violet-100 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur-md dark:border-white/10 dark:bg-[#0A101D]/95">
            <div className="mx-auto flex max-w-xl items-center justify-between gap-1.5 px-2.5 py-2 sm:gap-2 sm:px-3 sm:py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileConvoOpen(false);
                    setShowConvoMenu(false);
                    setPendingPhotos([]);
                  }}
                  className="relative flex h-10 shrink-0 items-center justify-center gap-1 rounded-full border border-violet-200 bg-slate-50 px-2.5 text-slate-700 hover:bg-violet-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:bg-white/15"
                  aria-label="Back to chat list"
                >
                  <ChevronLeft className="h-5 w-5" />
                  {otherUnreadCount > 0 && (
                    <span className="rounded-full bg-rose-500 px-1.5 py-0.5 font-mono-tabular text-[10px] font-black text-white">
                      {otherUnreadCount > 99 ? '99+' : otherUnreadCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onInspectUserById?.(activeThread.friendPublicId || activeThread.friendUid)
                  }
                  className="flex min-w-0 items-center gap-2.5 text-left hover:opacity-90"
                >
                  <div className="relative shrink-0 overflow-visible">
                    <AvatarArt
                      avatar={{
                        id: activeThread.avatarId || 'av-neutral',
                        uid: activeThread.friendUid,
                        publicId: activeThread.friendPublicId || activeThread.friendUid,
                        name: activeThread.friendName,
                        handle: `@${activeThread.friendName.toLowerCase().replace(/\s+/g, '')}`,
                        photoUrl: activeThread.friendPhotoUrl ?? activeThread.photoUrl ?? undefined,
                        equippedFrameId: activeThread.equippedFrameId ?? null,
                        accountRole: activeThread.friendRole,
                        isOfficialAdmin:
                          activeThread.isOfficialAdmin ??
                          (activeThread.friendRole
                            ? activeThread.friendRole === 'admin' ||
                              activeThread.friendRole === 'super_admin'
                            : undefined),
                        skinTone: '#D69E76',
                        hairColor: '#1E293B',
                        robeColor: '#06B6D4',
                        accentColor: '#A5F3FC',
                        ornament: 'crown',
                      }}
                      size={40}
                      frameId={activeThread.equippedFrameId ?? undefined}
                    />
                    {(activeThread.status === 'Online' || activeThread.status === 'In Voice Room') && (
                      <span className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-500 dark:border-[#0A101D] dark:bg-emerald-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {activeThread.isOfficialPinned && (
                        <span
                          className="shrink-0 text-xs leading-none"
                          title="Pinned Official OG VELOCITY Account"
                          aria-label="Pinned Official Chat"
                        >
                          📌
                        </span>
                      )}
                      <h2
                        className="font-display truncate text-base font-extrabold text-slate-900 dark:text-white"
                        style={(activeThread.friendVipLevel ?? 0) >= 12 ? getVipNameStyle(activeThread.friendVipLevel ?? 0) : undefined}
                      >
                        {activeDisplayName}
                      </h2>
                      <StaffRoleBadge
                        role={activeThread.friendRole}
                        isOfficialAdmin={activeThread.isOfficialAdmin || activeThread.isOfficialPinned}
                        size="xs"
                      />
                      {(activeThread.friendVipLevel ?? 0) >= 1 && (
                        <VipBadgeArt level={activeThread.friendVipLevel ?? 1} size={18} />
                      )}
                    </div>
                    <p className="font-mono-tabular truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {activePeerNickname ? `${activeThread.friendName} · ` : ''}
                      <span
                        className={
                          activeThread.isTyping
                            ? 'font-bold text-emerald-600 dark:text-emerald-300 animate-pulse'
                            : activeThread.status === 'Online' || activeThread.status === 'In Voice Room'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                        }
                      >
                        {activeThread.isTyping
                          ? 'typing...'
                          : activeThread.status === 'In Voice Room'
                            ? 'In Voice Room'
                            : activeThread.status === 'Online'
                              ? 'Online'
                              : formatLastSeenLabel(activeThread.lastSeenAt)}
                      </span>
                    </p>
                  </div>
                </button>
              </div>

              <div className="relative flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowConvoMenu((v) => !v)}
                  aria-label="Conversation options"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-violet-200 bg-slate-50 text-slate-700 hover:border-violet-400 hover:bg-violet-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-cyan-400/40 dark:hover:bg-white/10"
                >
                  <MoreHorizontal className="h-5 w-5" />
                </button>

                {showConvoMenu && (
                  <div
                    role="menu"
                    className="absolute top-12 right-0 z-50 w-64 overflow-hidden rounded-2xl border border-violet-200 bg-white py-1.5 shadow-2xl dark:border-white/15 dark:bg-[#0F192E]"
                  >
                    {!activeThread.isOfficialPinned && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowConvoMenu(false);
                          setNicknameDraft(activePeerNickname);
                          setShowNicknameModal(true);
                        }}
                        className="flex w-full items-center gap-3 px-4 py-3 text-left text-xs font-semibold text-slate-800 hover:bg-violet-50 dark:text-white dark:hover:bg-white/10"
                      >
                        <Edit3 className="h-4 w-4 text-violet-600 dark:text-cyan-300" />
                        <span>{activePeerNickname ? 'Edit / Remove Nickname' : 'Set Nickname'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setShowConvoMenu(false);
                        onInspectUserById?.(activeThread.friendPublicId || activeThread.friendUid);
                      }}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left text-xs font-semibold text-slate-800 hover:bg-violet-50 dark:text-white dark:hover:bg-white/10"
                    >
                      <Users className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />
                      <span>View Profile</span>
                    </button>

                    {guardPairInfo?.hasGuard && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowConvoMenu(false);
                          setShowRemoveGuardConfirm(true);
                        }}
                        className="flex w-full items-center gap-3 px-4 py-3 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/15"
                      >
                        <ShieldOff className="h-4 w-4 text-rose-500 dark:text-rose-400" />
                        <span>Remove Guard Relationship</span>
                      </button>
                    )}

                    {onUnfriendUser && !activeThread.isOfficialPinned && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowConvoMenu(false);
                          onUnfriendUser(activeThread.friendUid, activeThread.friendName);
                        }}
                        className="flex w-full items-center gap-3 px-4 py-3 text-left text-xs font-semibold text-amber-700 hover:bg-amber-50 dark:text-amber-200 dark:hover:bg-white/10"
                      >
                        <Trash2 className="h-4 w-4 text-amber-500 dark:text-amber-300" />
                        <span>Unfriend</span>
                      </button>
                    )}

                    {!activeThread.isOfficialPinned && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowConvoMenu(false);
                          onReportUser?.(
                            activeThread.friendUid,
                            activeThread.friendName,
                            'Inappropriate DM behavior'
                          );
                          setConvoActionNotice(`Reported ${activeDisplayName} to moderators.`);
                        }}
                        className="flex w-full items-center gap-3 px-4 py-3 text-left text-xs font-semibold text-slate-700 hover:bg-violet-50 dark:text-slate-200 dark:hover:bg-white/10"
                      >
                        <Flag className="h-4 w-4 text-amber-500 dark:text-amber-300" />
                        <span>Report User</span>
                      </button>
                    )}

                    {!activeThread.isOfficialPinned &&
                      (blockedIdSet.has(activeThread.friendUid) ||
                      (activeThread.friendPublicId && blockedIdSet.has(activeThread.friendPublicId)) ? (
                        <button
                          type="button"
                          onClick={() => {
                            setShowConvoMenu(false);
                            onUnblockUser?.(activeThread.friendUid, activeThread.friendName);
                          }}
                          className="flex w-full items-center gap-3 px-4 py-3 text-left text-xs font-semibold text-emerald-600 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-white/10"
                        >
                          <Ban className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />
                          <span>Unblock User</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setShowConvoMenu(false);
                            onBlockUser?.(activeThread.friendUid, activeThread.friendName);
                            setMobileConvoOpen(false);
                          }}
                          className="flex w-full items-center gap-3 px-4 py-3 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/15"
                        >
                          <Ban className="h-4 w-4 text-rose-500 dark:text-rose-400" />
                          <span>Block User</span>
                        </button>
                      ))}
                  </div>
                )}
              </div>
            </div>

            {/* Full-Width Gold-Bordered Live Room Join Banner */}
            {activeThread.voiceRoomUid && (
              <div className="mx-auto max-w-3xl px-3 pb-2.5">
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 via-white to-violet-50 px-3.5 py-2 shadow-sm dark:border-amber-400/60 dark:from-[#1A1628] dark:via-[#1C1A33] dark:to-[#131C31] dark:shadow-[0_4px_18px_rgba(251,191,36,0.14)]">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-400/20 dark:text-amber-300">
                      <Radio className="h-4 w-4 animate-pulse" />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-slate-900 dark:text-amber-100">
                        {activeDisplayName} is in a live room
                      </div>
                      <div className="truncate text-[11px] font-medium text-amber-700 dark:text-amber-300/85">
                        {activeThread.voiceRoomTitle || 'OG VELOCITY Voice Room'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileConvoOpen(false);
                      onJoinFriendVoiceRoom(activeThread.voiceRoomUid!);
                    }}
                    className="min-h-[36px] shrink-0 rounded-xl border border-amber-300/70 bg-gradient-to-r from-amber-400 to-yellow-300 px-4 text-xs font-extrabold text-slate-950 shadow hover:brightness-105"
                  >
                    Join
                  </button>
                </div>
              </div>
            )}

            {convoActionNotice && (
              <div className="mx-auto max-w-3xl px-3 pb-2">
                <div className="flex items-center justify-between rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-200">
                  <span>{convoActionNotice}</span>
                  <button
                    type="button"
                    onClick={() => setConvoActionNotice(null)}
                    className="text-emerald-600 hover:text-emerald-900 dark:text-emerald-200/80 dark:hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </header>

          {/* Scrollable Messages Area */}
          <div className="zayro-scroll relative mx-auto flex w-full max-w-3xl flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
            {hasMoreMessagesByUid[activeThread.friendUid] && onLoadOlderMessages && (
              <div className="flex justify-center pb-1">
                <button
                  type="button"
                  onClick={() => onLoadOlderMessages(activeThread.friendUid)}
                  className="rounded-full border border-violet-200 bg-white px-3.5 py-1 text-[11px] font-semibold text-violet-700 shadow-xs hover:bg-violet-50 dark:border-white/10 dark:bg-[#0D1526] dark:text-cyan-300 dark:hover:bg-white/5"
                >
                  Load older messages
                </button>
              </div>
            )}

            {liveReaction && (
              <div
                key={liveReaction.key}
                className="pointer-events-none sticky top-2 z-20 mx-auto flex w-fit items-center gap-2 rounded-full border border-cyan-400/40 bg-[#070B14]/90 px-3 py-1.5 shadow-[0_0_24px_rgba(34,211,238,0.4)] backdrop-blur-md"
              >
                <EmoteSpriteArt
                  emoteNumber={liveReaction.emoteNumber}
                  imageUrl={liveReaction.imageUrl}
                  size={32}
                  alt={liveReaction.label}
                  animated
                  motion={liveReaction.motion}
                />
                <span className="text-xs font-extrabold text-cyan-200">
                  Live Reaction: {liveReaction.label}
                </span>
              </div>
            )}

            {activeThread.messages.length === 0 ? (
              <div className="my-auto flex flex-col items-center justify-center py-12 text-center text-slate-400">
                <MessageCircle className="h-8 w-8 text-cyan-300/70" />
                <p className="mt-2 text-xs">
                  Say hello to {activeThread.friendName} — send a message, sticker, GIF, emote, gift, or photo!
                </p>
              </div>
            ) : (
              activeThread.messages.map((msg) => {
                const isDeletedMsg = Boolean(msg.deleted || msg.kind === 'deleted');
                const isReadReceipt = Boolean(msg.readAt || msg.status === 'read');
                const renderReceiptTick = msg.isSelf ? (
                  isReadReceipt ? (
                    <CheckCheck className="inline-block h-3.5 w-3.5 text-cyan-400" aria-label="Read" />
                  ) : (
                    <Check className="inline-block h-3 w-3 text-slate-400" aria-label="Delivered" />
                  )
                ) : null;

                if (isDeletedMsg) {
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${msg.isSelf ? 'justify-end' : 'justify-start'}`}
                    >
                      <div className="max-w-[75%] rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs italic text-slate-400">
                        <span>This message was deleted</span>
                        <span className="ml-2 font-mono-tabular text-[9px] text-slate-500">
                          {msg.timestamp}
                        </span>
                      </div>
                    </div>
                  );
                }

                const emoteMatch = /^\[EMOTE:(\d+):([^\]]+)\]$/.exec(msg.text || '');
                const matchedCatalogEmote =
                  msg.kind === 'emote'
                    ? emotesCatalog.find((e) => e.kind === 'emote' && (e.name === msg.text || e.imageUrl === msg.imageUrl))
                    : undefined;
                const matchedEmote = emoteMatch
                  ? ROOM_EMOTES.find((e) => e.emoteNumber === Number(emoteMatch[1]))
                  : matchedCatalogEmote
                    ? {
                        emoteNumber: matchedCatalogEmote.emoteNumber ?? 1,
                        label: matchedCatalogEmote.name,
                        motion: matchedCatalogEmote.motion,
                        imageUrl: matchedCatalogEmote.imageUrl,
                      }
                    : undefined;
                const stickerMatch = /^\[\[STICKER:([^:\]]+):([^\]]+)\]\]$/.exec((msg.text || '').trim());
                const gifMatch = /^\[\[GIF:([^:\]]+)(?::([^\]]+))?\]\]$/.exec((msg.text || '').trim());

                const roomInviteMatch = /^\[\[ROOM_INVITE:([\s\S]+)\]\]$/.exec((msg.text || '').trim());
                const gameInviteMatch = /^\[\[GAME_INVITE:([\s\S]+)\]\]$/.exec((msg.text || '').trim());
                let parsedRoomInvite: {
                  roomId?: string;
                  roomCode?: string;
                  title?: string;
                  dpUrl?: string | null;
                  subtitle?: string;
                } | null = null;
                let parsedGameInvite: {
                  gameType?: string;
                  gameId?: string;
                  matchId?: string;
                  inviteCode?: string;
                  title?: string;
                  gameTitle?: string;
                  subtitle?: string;
                } | null = null;

                if (roomInviteMatch) {
                  try {
                    parsedRoomInvite = JSON.parse(roomInviteMatch[1]);
                  } catch {
                    parsedRoomInvite = null;
                  }
                }
                if (gameInviteMatch) {
                  try {
                    parsedGameInvite = JSON.parse(gameInviteMatch[1]);
                  } catch {
                    parsedGameInvite = null;
                  }
                }

                let parsedGiftMeta = msg.giftMeta ?? null;
                if (!parsedGiftMeta && msg.kind === 'gift' && typeof msg.text === 'string' && msg.text.trim().startsWith('{')) {
                  try {
                    parsedGiftMeta = JSON.parse(msg.text) as NonNullable<typeof msg.giftMeta>;
                  } catch {
                    parsedGiftMeta = null;
                  }
                }

                const friendAv: AvatarConfig = {
                  id: activeThread.avatarId || 'av-neutral',
                  uid: activeThread.friendUid,
                  publicId: activeThread.friendPublicId || activeThread.friendUid,
                  name: activeThread.friendName,
                  handle: `@${activeThread.friendName.toLowerCase().replace(/\s+/g, '')}`,
                  photoUrl: activeThread.friendPhotoUrl ?? activeThread.photoUrl ?? undefined,
                  equippedFrameId: activeThread.equippedFrameId ?? null,
                  accountRole: activeThread.friendRole,
                  isOfficialAdmin:
                    activeThread.isOfficialAdmin ??
                    (activeThread.friendRole
                      ? activeThread.friendRole === 'admin' ||
                        activeThread.friendRole === 'super_admin'
                      : undefined),
                  skinTone: '#D69E76',
                  hairColor: '#1E293B',
                  robeColor: '#06B6D4',
                  accentColor: '#A5F3FC',
                  ornament: 'crown',
                };
                const msgAvatar = msg.isSelf ? userProfile : friendAv;
                const useChatFrame =
                  msg.isSelf &&
                  !!selfChatFrameNum &&
                  !msg.imageUrl &&
                  !matchedEmote &&
                  !parsedRoomInvite &&
                  !parsedGameInvite &&
                  !parsedGiftMeta &&
                  msg.kind !== 'og_packet' &&
                  msg.kind !== 'cp_proposal' &&
                  msg.kind !== 'cp_system';

                if (msg.kind === 'cp_system') {
                  const isAcceptedNotice = (msg.text || '').includes('Accepted') || (msg.text || '').includes('❤️');
                  return (
                    <div key={msg.id} className="my-2 flex justify-center px-2">
                      <div
                        className={`max-w-[90%] rounded-2xl border px-4 py-2 text-center text-xs font-bold shadow ${
                          isAcceptedNotice
                            ? 'border-pink-400/40 bg-gradient-to-r from-pink-600/25 via-rose-500/25 to-amber-500/20 text-pink-100'
                            : 'border-white/15 bg-slate-900/80 text-slate-300'
                        }`}
                      >
                        <p>{msg.text}</p>
                        <span className="mt-0.5 block font-mono-tabular text-[9px] text-slate-400">
                          {msg.timestamp}
                        </span>
                      </div>
                    </div>
                  );
                }

                if (msg.kind === 'cp_proposal') {
                  let cpMeta = msg.cpProposalMeta ?? null;
                  if (!cpMeta && typeof msg.text === 'string' && msg.text.trim().startsWith('{')) {
                    try {
                      cpMeta = JSON.parse(msg.text) as NonNullable<typeof msg.cpProposalMeta>;
                    } catch {
                      cpMeta = null;
                    }
                  }
                  if (cpMeta) {
                    return (
                      <div
                        key={msg.id}
                        className={`flex items-start gap-2.5 ${msg.isSelf ? 'flex-row-reverse' : 'flex-row'}`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onInspectUserById?.(
                              msg.isSelf
                                ? userProfile.publicId || userProfile.uid
                                : activeThread.friendPublicId || activeThread.friendUid
                            )
                          }
                          className="shrink-0 overflow-visible"
                        >
                          <AvatarArt avatar={msgAvatar} size={36} />
                        </button>
                        <div className="flex flex-col">
                          <CpProposalChatCard
                            meta={cpMeta}
                            isSelfSender={Boolean(msg.isSelf)}
                            viewerUid={userProfile.uid}
                            viewerPublicId={userProfile.publicId}
                            authToken={authToken}
                            onRespondProposal={async (proposalId, accept) => {
                              if (onRespondCpRequest) {
                                await onRespondCpRequest(proposalId, accept);
                              } else {
                                const h: Record<string, string> = { 'Content-Type': 'application/json' };
                                if (authToken) h.Authorization = `Bearer ${authToken}`;
                                const r = await fetch(`/api/cp/proposals/${encodeURIComponent(proposalId)}/respond`, {
                                  method: 'POST',
                                  headers: h,
                                  credentials: 'include',
                                  body: JSON.stringify({ accept }),
                                });
                                const d = (await r.json()) as { error?: string };
                                if (!r.ok) throw new Error(d.error || 'Failed to respond to CP proposal.');
                                onRefreshState?.();
                              }
                            }}
                          />
                          <div className="mt-1 flex items-center justify-end gap-1 font-mono-tabular text-[9px] text-slate-400">
                            <span>{msg.timestamp}</span>
                            {renderReceiptTick}
                          </div>
                        </div>
                      </div>
                    );
                  }
                }

                if (msg.kind === 'og_packet' && msg.ogPacketMeta) {
                  const pkt = ogPacketOverrides[msg.ogPacketMeta.packetId] ?? msg.ogPacketMeta;
                  return (
                    <div
                      key={msg.id}
                      className={`flex items-start gap-2.5 ${msg.isSelf ? 'flex-row-reverse' : 'flex-row'}`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onInspectUserById?.(
                            msg.isSelf
                              ? userProfile.publicId || userProfile.uid
                              : activeThread.friendPublicId || activeThread.friendUid
                          )
                        }
                        className="shrink-0 overflow-visible"
                      >
                        <AvatarArt avatar={msgAvatar} size={36} />
                      </button>
                      <div className="flex flex-col">
                        <OgPacketChatCard
                          packet={pkt}
                          onOpen={(selected) => setActiveOgPacketId(selected.packetId)}
                        />
                        <div className="mt-1 flex items-center justify-end gap-1 font-mono-tabular text-[9px] text-slate-400">
                          <span>{msg.timestamp}</span>
                          {renderReceiptTick}
                        </div>
                      </div>
                    </div>
                  );
                }

                if (parsedGiftMeta || msg.kind === 'gift') {
                  const gm = parsedGiftMeta;
                  const catalogGift = gm?.giftId ? gifts.find((g) => g.id === gm.giftId) : undefined;
                  const qty = Math.max(1, Number(gm?.quantity ?? 1));
                  const totalGiftCoins = Number(gm?.coinsSpent ?? Number(gm?.giftCost ?? gm?.cost ?? 0) * qty);
                  const charmVal = Number(gm?.charmEarned ?? gm?.charmValue ?? 0);
                  const giftLabel = gm?.giftName || catalogGift?.name || 'Special Gift';
                  return (
                    <div
                      key={msg.id}
                      className={`flex items-start gap-2.5 ${msg.isSelf ? 'flex-row-reverse' : 'flex-row'}`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onInspectUserById?.(
                            msg.isSelf ? userProfile.publicId || userProfile.uid : activeThread.friendPublicId || activeThread.friendUid
                          )
                        }
                        className="shrink-0 overflow-visible"
                      >
                        <AvatarArt avatar={msgAvatar} size={36} />
                      </button>
                      <div className="max-w-[295px] rounded-2xl border border-amber-300/40 bg-gradient-to-br from-[#28163B] via-[#1B1330] to-[#0E182B] p-3 text-left text-white shadow-[0_8px_24px_rgba(244,63,94,0.2)] sm:max-w-[330px]">
                        <div className="flex items-center gap-3">
                          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-rose-300/35 bg-black/30">
                            {gm?.artworkUrl ? (
                              <img src={gm.artworkUrl} alt={giftLabel} className="h-11 w-11 object-contain" />
                            ) : gm?.giftId ? (
                              <GiftArtwork giftId={gm.giftId} gift={catalogGift} size={46} />
                            ) : (
                              <Gift className="h-7 w-7 text-rose-300" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-[10px] font-extrabold tracking-wide text-rose-300 uppercase">
                              {msg.isSelf ? `Sent Gift to ${activeThread.friendName}` : `${activeThread.friendName} Sent a Gift`}
                            </div>
                            <div className="truncate font-display text-sm font-black text-amber-200">
                              {qty > 1 ? `${qty}× ` : ''}{giftLabel}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono-tabular text-[11px] font-bold">
                              {totalGiftCoins > 0 && (
                                <span className="text-amber-300">{totalGiftCoins.toLocaleString()} Coins</span>
                              )}
                              {charmVal > 0 && (
                                <span className="text-pink-300">+{charmVal.toLocaleString()} Charm</span>
                              )}
                            </div>
                          </div>
                        </div>
                        {gm?.customMessage && (
                          <p className="mt-2 rounded-lg border border-white/10 bg-black/25 px-2.5 py-1 text-[11px] italic text-cyan-100">
                            “{gm.customMessage}”
                          </p>
                        )}
                        <div className="mt-1.5 flex items-center justify-end gap-1 font-mono-tabular text-[9px] text-slate-400">
                          <span>{msg.timestamp}</span>
                          {renderReceiptTick}
                        </div>
                      </div>
                    </div>
                  );
                }

                if (parsedRoomInvite || parsedGameInvite) {
                  const isRoom = Boolean(parsedRoomInvite);
                  const invitedGameKey = String(
                    parsedGameInvite?.gameId || parsedGameInvite?.gameType || 'carrom'
                  ).toLowerCase();
                  const invitedMatchCode = String(
                    parsedGameInvite?.inviteCode || parsedGameInvite?.matchId || 'SQUAD'
                  );
                  const invitedRoomTarget = String(
                    parsedRoomInvite?.roomId || parsedRoomInvite?.roomCode || ''
                  );
                  const cardTitle = isRoom
                    ? parsedRoomInvite?.title || 'OG VELOCITY Voice Room'
                    : parsedGameInvite?.gameTitle || parsedGameInvite?.title || 'Multiplayer Match';
                  const cardSub = isRoom
                    ? parsedRoomInvite?.subtitle ||
                      `Friends · ${parsedRoomInvite?.roomCode || parsedRoomInvite?.roomId || 'Room'}`
                    : parsedGameInvite?.subtitle ||
                      `${invitedGameKey.toUpperCase()} · ${invitedMatchCode}`;
                  const headerCopy = isRoom
                    ? 'I’m having fun in Voice Room, join me.'
                    : `I’m playing ${invitedGameKey.toUpperCase()}, join me.`;

                  return (
                    <div
                      key={msg.id}
                      className={`flex items-start gap-2.5 ${msg.isSelf ? 'flex-row-reverse' : 'flex-row'}`}
                    >
                      <button
                        type="button"
                        onClick={() => onInspectUserById?.(msg.isSelf ? userProfile.publicId || userProfile.uid : activeThread.friendPublicId || activeThread.friendUid)}
                        className="shrink-0 overflow-visible"
                      >
                        <AvatarArt avatar={msgAvatar} size={38} />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (isRoom && invitedRoomTarget) {
                            setMobileConvoOpen(false);
                            onJoinFriendVoiceRoom(invitedRoomTarget);
                          } else if (!isRoom) {
                            setMobileConvoOpen(false);
                            onJoinGameMatch?.(invitedGameKey, invitedMatchCode);
                          }
                        }}
                        className="group relative max-w-[295px] rounded-2xl border border-cyan-400/40 bg-gradient-to-br from-[#132038] via-[#1B1438] to-[#0D1526] p-3.5 text-left text-white shadow-[0_10px_28px_rgba(34,211,238,0.18)] transition-transform hover:scale-[1.01] hover:border-amber-300/60 sm:max-w-[330px]"
                      >
                        <p className="text-[13px] leading-snug font-medium text-cyan-100">
                          {headerCopy}
                        </p>
                        <div className="mt-2.5 flex items-center gap-3 rounded-xl border border-white/10 bg-black/25 p-2">
                          {isRoom && parsedRoomInvite?.dpUrl ? (
                            <img
                              src={parsedRoomInvite.dpUrl}
                              alt={cardTitle}
                              className="h-[52px] w-[52px] shrink-0 rounded-xl border border-amber-300/40 object-cover shadow-sm"
                            />
                          ) : (
                            <div
                              className={`flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl border border-white/20 text-white shadow-sm ${
                                isRoom
                                  ? 'bg-gradient-to-br from-[#0F172A] via-[#155E75] to-[#312E81]'
                                  : 'bg-gradient-to-br from-amber-500 via-rose-500 to-purple-700'
                              }`}
                            >
                              {isRoom ? <Mic className="h-6 w-6 text-cyan-300" /> : <Gamepad2 className="h-6 w-6 text-white" />}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[14px] font-extrabold text-amber-300 group-hover:text-cyan-200">
                              {cardTitle}
                            </div>
                            <div className="mt-0.5 truncate font-mono-tabular text-[11px] font-medium text-slate-300">
                              {cardSub}
                            </div>
                          </div>
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[10px]">
                          <span className="font-bold text-cyan-300">Tap to join →</span>
                          <span className="flex items-center gap-1 font-mono-tabular text-[9px] text-slate-400">
                            <span>{msg.timestamp}</span>
                            {renderReceiptTick}
                          </span>
                        </div>
                      </button>
                    </div>
                  );
                }

                if (stickerMatch || msg.kind === 'sticker') {
                  const sNum = stickerMatch ? Number(stickerMatch[1]) || 1 : 1;
                  const sLabel = stickerMatch ? stickerMatch[2] : msg.text || 'Sticker';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${msg.isSelf ? 'items-end' : 'items-start'}`}
                    >
                      <div className="rounded-2xl bg-transparent p-1">
                        <StickerSpriteArt
                          stickerNumber={sNum}
                          imageUrl={msg.imageUrl}
                          size={88}
                          alt={sLabel}
                          className="animate-emote-bounce drop-shadow-[0_6px_14px_rgba(0,0,0,0.45)]"
                        />
                      </div>
                      <div className="mt-0.5 flex items-center gap-1 font-mono-tabular text-[10px] text-slate-400">
                        <span>{msg.timestamp}</span>
                        {renderReceiptTick}
                      </div>
                    </div>
                  );
                }

                if (gifMatch || msg.kind === 'gif') {
                  const gLabel = gifMatch ? gifMatch[1] : msg.text || 'Reaction GIF';
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${msg.isSelf ? 'justify-end' : 'justify-start'}`}
                    >
                      <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-purple-400/35 bg-gradient-to-br from-[#1B1336]/95 to-[#0D1A33]/95 px-4 py-3 shadow-lg">
                        {msg.imageUrl ? (
                          <img
                            src={msg.imageUrl}
                            alt={gLabel}
                            className="h-20 w-20 rounded-xl object-contain"
                          />
                        ) : (
                          <EmoteSpriteArt emoteNumber={3} size={64} alt={gLabel} />
                        )}
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-purple-500/30 px-1.5 py-0.5 font-mono-tabular text-[9px] font-black text-purple-200 uppercase">
                            GIF
                          </span>
                          <span className="text-xs font-bold text-white">{gLabel}</span>
                        </div>
                        <div className="flex w-full items-center justify-end gap-1 font-mono-tabular text-[9px] text-slate-400">
                          <span>{msg.timestamp}</span>
                          {renderReceiptTick}
                        </div>
                      </div>
                    </div>
                  );
                }

                const quoteSnippet =
                  msg.kind === 'voice'
                    ? `🎤 Voice note (${msg.audioDurationSec || 1}s)`
                    : msg.imageUrl && !msg.text
                      ? '📷 Photo'
                      : (msg.text || '').slice(0, 90);
                const canDeleteOwnMsg = Boolean(msg.isSelf && onDeleteMessage && /^\d+$/.test(String(msg.id)));
                const renderMsgActionBar = () => (
                  <div className="mt-1 flex items-center gap-1 opacity-80">
                    <button
                      type="button"
                      onClick={() =>
                        setReplyingTo({
                          id: msg.id,
                          senderName: msg.isSelf ? userProfile.name : activeThread.friendName,
                          text: quoteSnippet || 'Message',
                        })
                      }
                      title="Reply"
                      className="rounded-md bg-white/5 p-1 text-slate-300 hover:bg-white/15 hover:text-cyan-300"
                    >
                      <Reply className="h-3 w-3" />
                    </button>
                    {msg.text && msg.kind !== 'voice' && (
                      <button
                        type="button"
                        onClick={() => handleCopyMessage(msg.id, msg.text)}
                        title="Copy"
                        className="rounded-md bg-white/5 p-1 text-slate-300 hover:bg-white/15 hover:text-emerald-300"
                      >
                        {copiedMsgId === msg.id ? (
                          <Check className="h-3 w-3 text-emerald-400" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                    )}
                    {canDeleteOwnMsg && (
                      <button
                        type="button"
                        onClick={() => onDeleteMessage?.(msg.id)}
                        title="Delete"
                        className="rounded-md bg-white/5 p-1 text-slate-300 hover:bg-rose-500/20 hover:text-rose-300"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );

                const msgSenderRole = msg.isSelf
                  ? userProfile.accountRole
                  : msg.senderRole || activeThread.friendRole;
                const msgIsOfficialBroadcast = Boolean(
                  msg.senderIsOfficial && (!msgSenderRole || msgSenderRole === 'super_admin')
                );
                const msgHasStaffHeader = Boolean(
                  msgIsOfficialBroadcast ||
                    msgSenderRole === 'super_admin' ||
                    msgSenderRole === 'admin' ||
                    msgSenderRole === 'game_admin' ||
                    (!msgSenderRole && (msg.isSelf ? userProfile.isOfficialAdmin : activeThread.isOfficialAdmin))
                );
                const msgSenderDisplayName = msg.isSelf ? userProfile.name : activeDisplayName;

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.isSelf ? 'items-end' : 'items-start'}`}
                  >
                    {msgHasStaffHeader && (
                      <div
                        className={`mb-1 flex items-center gap-1.5 px-1 ${
                          msg.isSelf ? 'flex-row-reverse' : 'flex-row'
                        }`}
                      >
                        <span
                          className={`text-[11px] font-bold ${
                            msgSenderRole === 'admin'
                              ? 'text-sky-200'
                              : msgSenderRole === 'game_admin'
                                ? 'text-emerald-200'
                                : 'text-amber-200'
                          }`}
                        >
                          {msgSenderDisplayName}
                        </span>
                        {msgIsOfficialBroadcast ? (
                          <OfficialBadge size="xs" />
                        ) : (
                          <StaffRoleBadge
                            role={msgSenderRole}
                            isOfficialAdmin={
                              !msgSenderRole &&
                              (msg.isSelf ? userProfile.isOfficialAdmin : activeThread.isOfficialAdmin)
                            }
                            size="xs"
                          />
                        )}
                      </div>
                    )}
                    {matchedEmote ? (
                      <div className="flex flex-col items-center gap-1 rounded-2xl border border-cyan-400/30 bg-[#132038]/85 px-4 py-2.5 shadow-lg">
                        <EmoteSpriteArt
                          emoteNumber={matchedEmote.emoteNumber}
                          imageUrl={msg.imageUrl || (matchedEmote as { imageUrl?: string }).imageUrl}
                          size={56}
                          alt={matchedEmote.label}
                          animated
                          motion={matchedEmote.motion}
                        />
                        <div className="flex items-center gap-1 font-mono-tabular text-[10px] text-cyan-200">
                          <span>{matchedEmote.label} · {msg.timestamp}</span>
                          {renderReceiptTick}
                        </div>
                      </div>
                    ) : msg.kind === 'private_photo' ? (
                      (() => {
                        const pm = msg.privatePhotoMeta;
                        const photoId = pm?.photoId || '';
                        const isExpired =
                          !photoId ||
                          pm?.status === 'expired' ||
                          Boolean(localExpiredPhotoIds[photoId]);
                        const durationSec = pm?.durationSeconds ?? 7;
                        return (
                          <div
                            className={`max-w-[82%] rounded-2xl border px-3.5 py-3 shadow-xs sm:max-w-[70%] ${
                              isExpired
                                ? 'border-slate-200 bg-slate-100 text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400'
                                : 'border-violet-300 bg-gradient-to-br from-violet-950/90 via-purple-900/90 to-slate-950 text-white'
                            }`}
                          >
                            {isExpired ? (
                              <div className="flex items-center gap-2.5 text-xs font-bold">
                                <Lock className="h-4 w-4 shrink-0 opacity-70" />
                                <span>Photo Expired</span>
                              </div>
                            ) : msg.isSelf ? (
                              <div className="flex items-center gap-2.5 text-xs font-bold">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15">
                                  <Lock className="h-4 w-4 text-violet-200" />
                                </span>
                                <div>
                                  <div>Private Photo Sent ({durationSec}s)</div>
                                  <div className="text-[10px] font-normal text-violet-200/80">
                                    View-once disappearing photo
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleOpenPrivatePhoto(photoId, msg.senderName)}
                                className="flex w-full items-center gap-3 text-left"
                              >
                                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur-md ring-1 ring-white/25">
                                  <Lock className="h-5 w-5 text-amber-300" />
                                </span>
                                <div>
                                  <div className="text-xs font-extrabold text-white">
                                    Private Photo · {durationSec}s
                                  </div>
                                  <div className="text-[10.5px] text-violet-200">
                                    Tap to view once · Auto-expires
                                  </div>
                                </div>
                              </button>
                            )}
                            <div className="mt-1.5 flex items-center justify-end gap-1 font-mono-tabular text-[10px] opacity-75">
                              <span>{msg.timestamp}</span>
                              {renderReceiptTick}
                            </div>
                          </div>
                        );
                      })()
                    ) : msg.kind === 'moment_share' && msg.momentShareMeta ? (
                      <button
                        type="button"
                        onClick={() => onOpenMoment?.(msg.momentShareMeta!.momentId)}
                        className="max-w-[82%] overflow-hidden rounded-2xl border border-violet-200 bg-white text-left shadow-sm transition hover:border-violet-400 sm:max-w-[70%] dark:border-white/15 dark:bg-[#141A33]"
                      >
                        {msg.momentShareMeta.mediaUrl && (
                          <img
                            src={msg.momentShareMeta.mediaUrl}
                            alt="Shared Moment"
                            className="h-36 w-full object-cover"
                          />
                        )}
                        <div className="p-3">
                          <div className="text-[10px] font-extrabold tracking-wide text-violet-600 uppercase dark:text-violet-300">
                            Shared Moment · {msg.momentShareMeta.authorName || 'User'}
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-xs font-semibold text-slate-800 dark:text-white">
                            {msg.momentShareMeta.caption || 'Tap to view Moment'}
                          </p>
                          <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400">
                            <span>Tap to open post</span>
                            <span>{msg.timestamp}</span>
                          </div>
                        </div>
                      </button>
                    ) : msg.kind === 'auto_friendship' || msg.autoGenerated ? (
                      <div className="max-w-[85%] rounded-2xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-2.5 text-slate-800 shadow-xs dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-100">
                        <div className="mb-1 inline-flex items-center gap-1 rounded-full bg-emerald-600/15 px-2 py-0.5 text-[9.5px] font-extrabold tracking-wide text-emerald-700 uppercase dark:bg-emerald-400/20 dark:text-emerald-200">
                          <Sparkles className="h-2.5 w-2.5" />
                          <span>Automatic friendship confirmation</span>
                        </div>
                        <p className="text-xs font-semibold leading-relaxed">{msg.text}</p>
                        <div className="mt-1 text-right font-mono-tabular text-[10px] opacity-70">
                          {msg.timestamp}
                        </div>
                      </div>
                    ) : msg.kind === 'voice' && msg.audioUrl ? (
                      <div
                        className={`max-w-[85%] rounded-2xl border px-3.5 py-2.5 text-sm shadow-xs sm:max-w-[70%] ${
                          msg.isSelf
                            ? 'border-violet-300 bg-gradient-to-br from-violet-600 to-purple-600 text-white dark:border-cyan-300/35 dark:from-cyan-500/20 dark:to-purple-500/20 dark:text-white'
                            : 'border-violet-100 bg-white text-slate-800 dark:border-white/15 dark:bg-white/10 dark:text-slate-100'
                        }`}
                      >
                        {msg.replyTo && (
                          <div className="mb-1.5 rounded-lg border-l-2 border-violet-400 bg-black/10 px-2.5 py-1 text-[11px] dark:border-cyan-400 dark:bg-black/25">
                            <div className="font-bold text-violet-700 dark:text-cyan-300">{msg.replyTo.senderName}</div>
                            <div className="truncate opacity-85">{msg.replyTo.text}</div>
                          </div>
                        )}
                        <div className="flex items-center gap-2">
                          <Volume2 className={`h-4 w-4 shrink-0 ${msg.isSelf ? 'text-white' : 'text-violet-600 dark:text-cyan-300'}`} />
                          <audio
                            controls
                            preload="metadata"
                            src={msg.audioUrl}
                            className="h-8 max-w-[210px] sm:max-w-[250px]"
                          />
                        </div>
                        <div className={`mt-1 flex items-center justify-between gap-2 font-mono-tabular text-[10px] ${msg.isSelf ? 'text-violet-100 dark:text-slate-300' : 'text-slate-400 dark:text-slate-300'}`}>
                          <span>{msg.audioDurationSec ? `${msg.audioDurationSec}s` : 'Voice note'}</span>
                          <span className="flex items-center gap-1">
                            <span>{msg.timestamp}</span>
                            {renderReceiptTick}
                          </span>
                        </div>
                      </div>
                    ) : useChatFrame && selfChatFrameNum ? (
                      <ChatFrameMessage
                        frameNumber={selfChatFrameNum}
                        avatarNode={<AvatarArt avatar={msgAvatar} size={34} />}
                      >
                        {msg.replyTo && (
                          <div className="mb-1 rounded-lg border-l-2 border-amber-300 bg-black/30 px-2 py-0.5 text-[10px]">
                            <div className="font-bold text-amber-200">{msg.replyTo.senderName}</div>
                            <div className="truncate opacity-80">{msg.replyTo.text}</div>
                          </div>
                        )}
                        {msg.text && <p className="text-xs leading-snug font-bold">{msg.text}</p>}
                        <div className="mt-0.5 flex items-center justify-end gap-1 font-mono-tabular text-[9px] opacity-80">
                          <span>{msg.timestamp}</span>
                          {renderReceiptTick}
                        </div>
                      </ChatFrameMessage>
                    ) : (
                      (() => {
                        const pBubbleUrl = msg.senderPrivateBubbleUrl || null;
                        const pBubbleColor =
                          msg.senderPrivateBubbleColor ||
                          (msg.isSelf ? msg.bubbleColor || equippedBubbleColor : undefined);
                        const hasCustomPrivateBubble = Boolean(pBubbleUrl || pBubbleColor);
                        return (
                          <div
                            style={
                              pBubbleUrl
                                ? {
                                    backgroundImage: `linear-gradient(135deg, rgba(10,12,24,0.72), rgba(14,18,34,0.78)), url(${pBubbleUrl})`,
                                    backgroundSize: 'cover',
                                    backgroundPosition: 'center',
                                    borderColor: pBubbleColor || 'rgba(251,191,36,0.65)',
                                  }
                                : pBubbleColor
                                  ? {
                                      borderColor: pBubbleColor,
                                      backgroundColor: `${pBubbleColor}26`,
                                    }
                                  : undefined
                            }
                            className={`relative max-w-[82%] overflow-hidden rounded-2xl border px-3.5 py-2.5 text-sm shadow-xs sm:max-w-[70%] ${
                              pBubbleUrl
                                ? 'text-white shadow-[0_6px_18px_rgba(0,0,0,0.35)]'
                                : msg.isSelf
                                  ? hasCustomPrivateBubble
                                    ? 'text-slate-900 dark:text-white'
                                    : 'border-violet-300 bg-gradient-to-br from-violet-600 to-purple-600 text-white dark:border-cyan-300/35 dark:from-cyan-500/20 dark:to-purple-500/20 dark:text-white'
                                  : hasCustomPrivateBubble
                                    ? 'text-slate-900 dark:text-white'
                                    : 'border-violet-100 bg-white text-slate-800 dark:border-white/15 dark:bg-white/10 dark:text-slate-100'
                            }`}
                          >
                            {msg.replyTo && (
                              <div className="mb-1.5 rounded-lg border-l-2 border-violet-300 bg-black/15 px-2.5 py-1 text-[11px] dark:border-cyan-400 dark:bg-black/30">
                                <div className={`font-bold ${pBubbleUrl || msg.isSelf ? 'text-white' : 'text-violet-700 dark:text-cyan-300'}`}>{msg.replyTo.senderName}</div>
                                <div className="truncate opacity-85">{msg.replyTo.text}</div>
                              </div>
                            )}
                            {msg.imageUrl && (
                              <button
                                type="button"
                                onClick={() => {
                                  setLightboxZoom(1);
                                  setLightboxImage(msg.imageUrl!);
                                }}
                                className="mb-1.5 block overflow-hidden rounded-xl border border-violet-200 dark:border-white/15"
                              >
                                <img
                                  src={msg.imageUrl}
                                  alt="Shared DM"
                                  className="max-h-60 w-full object-cover transition-transform hover:scale-[1.02]"
                                />
                              </button>
                            )}
                            {msg.text && (
                              <p className="whitespace-pre-wrap break-words leading-relaxed">
                                {msg.text}
                              </p>
                            )}
                            <div
                              className={`mt-1 flex items-center justify-end gap-1 font-mono-tabular text-[10px] ${
                                pBubbleUrl
                                  ? 'text-amber-100/90'
                                  : msg.isSelf && !hasCustomPrivateBubble
                                    ? 'text-violet-100 dark:text-slate-400'
                                    : 'text-slate-400'
                              }`}
                            >
                              <span>{msg.timestamp}</span>
                              {renderReceiptTick}
                            </div>
                          </div>
                        );
                      })()
                    )}
                    {renderMsgActionBar()}
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Clean Bottom Sticky Composer Bar: [Mic] [Pill Input + Smiley] [Gift] [+ / Send] */}
          <div className="relative shrink-0 border-t border-violet-100 bg-white/95 px-2.5 py-2 pb-[max(0.625rem,env(safe-area-inset-bottom))] backdrop-blur-md dark:border-white/10 dark:bg-[#0A101D]/95 sm:px-3 sm:py-2.5">
            <div className="mx-auto max-w-xl space-y-2">
              {replyingTo && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs dark:border-cyan-400/30 dark:bg-[#0E182B]">
                  <div className="min-w-0 border-l-2 border-violet-500 pl-2 dark:border-cyan-400">
                    <div className="font-bold text-violet-700 dark:text-cyan-300">Replying to {replyingTo.senderName}</div>
                    <div className="truncate text-slate-600 dark:text-slate-300">{replyingTo.text}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyingTo(null)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {voiceError && (
                <div className="flex items-center justify-between rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-1.5 text-xs text-rose-200">
                  <span>{voiceError}</span>
                  <button type="button" onClick={() => setVoiceError(null)}>
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {isRecordingVoice && (
                <div className="flex items-center justify-between rounded-xl border border-rose-400/50 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-100">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-ping" />
                    <span className="font-mono-tabular">
                      Recording voice note ({Math.floor(recordingSeconds / 60)}:
                      {String(recordingSeconds % 60).padStart(2, '0')})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => stopVoiceRecording(true)}
                      className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:bg-white/20"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => stopVoiceRecording(false)}
                      className="rounded-lg bg-rose-500 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-400"
                    >
                      Send Voice
                    </button>
                  </div>
                </div>
              )}

              {/* + Expanded Media Drawer (Normal Photo, Private Photo, OG Packet, Stickers, GIFs, Emotes) */}
              {showPlusMenu && !trayTab && (
                <div className="space-y-2 rounded-2xl border border-violet-200 bg-white p-3 shadow-xl dark:border-white/10 dark:bg-[#070B14] dark:shadow-2xl">
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                    <label className="flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border border-violet-100 bg-violet-50/70 py-2.5 text-center transition hover:border-violet-400 dark:border-white/10 dark:bg-[#111A2E] dark:hover:border-cyan-400/50">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-cyan-500/15 text-cyan-600 dark:text-cyan-300">
                        <ImagePlus className="h-4.5 w-4.5" />
                      </div>
                      <span className="text-[10.5px] font-semibold text-slate-800 dark:text-slate-200">Normal Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={(e) => {
                          setShowPlusMenu(false);
                          handlePhotoUpload(e);
                        }}
                        className="hidden"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => setShowPrivatePhotoPicker((v) => !v)}
                      className={`flex flex-col items-center gap-1.5 rounded-xl border py-2.5 text-center transition ${
                        showPrivatePhotoPicker
                          ? 'border-rose-400 bg-rose-50 dark:bg-rose-500/20'
                          : 'border-violet-100 bg-violet-50/70 hover:border-rose-400 dark:border-white/10 dark:bg-[#111A2E]'
                      }`}
                    >
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-300">
                        <Lock className="h-4.5 w-4.5" />
                      </div>
                      <span className="text-[10.5px] font-semibold text-slate-800 dark:text-slate-200">Private Photo</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowPlusMenu(false);
                        setShowPrivatePhotoPicker(false);
                        setShowOgPacketModal(true);
                      }}
                      className="flex flex-col items-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-500/10 py-2.5 text-center transition hover:border-amber-400 dark:bg-[#1b1520]"
                    >
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-red-500/20 text-amber-400">
                        <img
                          src="/assets/packets/og_packet_default.png"
                          alt="OG Packet"
                          className="h-5 w-5 object-contain"
                        />
                      </div>
                      <span className="text-[10.5px] font-bold text-amber-700 dark:text-amber-300">OG Packet</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowPlusMenu(false);
                        setShowPrivatePhotoPicker(false);
                        setTrayTab('sticker');
                      }}
                      className="flex flex-col items-center gap-1.5 rounded-xl border border-violet-100 bg-violet-50/70 py-2.5 text-center transition hover:border-amber-400 dark:border-white/10 dark:bg-[#111A2E] dark:hover:border-amber-400/50"
                    >
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300">
                        <Sticker className="h-4.5 w-4.5" />
                      </div>
                      <span className="text-[10.5px] font-semibold text-slate-800 dark:text-slate-200">Stickers</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowPlusMenu(false);
                        setShowPrivatePhotoPicker(false);
                        setTrayTab('gif');
                      }}
                      className="flex flex-col items-center gap-1.5 rounded-xl border border-violet-100 bg-violet-50/70 py-2.5 text-center transition hover:border-purple-400 dark:border-white/10 dark:bg-[#111A2E] dark:hover:border-purple-400/50"
                    >
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-purple-500/15 text-purple-600 dark:text-purple-300">
                        <Sparkles className="h-4.5 w-4.5" />
                      </div>
                      <span className="text-[10.5px] font-semibold text-slate-800 dark:text-slate-200">GIFs</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowPlusMenu(false);
                        setShowPrivatePhotoPicker(false);
                        setTrayTab('emote');
                      }}
                      className="flex flex-col items-center gap-1.5 rounded-xl border border-violet-100 bg-violet-50/70 py-2.5 text-center transition hover:border-emerald-400 dark:border-white/10 dark:bg-[#111A2E] dark:hover:border-emerald-400/50"
                    >
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                        <Smile className="h-4.5 w-4.5" />
                      </div>
                      <span className="text-[10.5px] font-semibold text-slate-800 dark:text-slate-200">Emotes</span>
                    </button>
                  </div>

                  {showPrivatePhotoPicker && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 dark:border-rose-400/30 dark:bg-rose-950/25">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-rose-700 dark:text-rose-200">
                          <Clock className="h-3.5 w-3.5" />
                          <span>Disappearing Timer (5–10s)</span>
                        </div>
                        <div className="flex items-center gap-1">
                          {[5, 6, 7, 8, 9, 10].map((sec) => (
                            <button
                              key={sec}
                              type="button"
                              onClick={() => setPrivatePhotoDuration(sec)}
                              className={`h-7 w-7 rounded-lg text-[11px] font-extrabold transition ${
                                privatePhotoDuration === sec
                                  ? 'bg-rose-600 text-white shadow'
                                  : 'bg-white text-slate-700 dark:bg-white/10 dark:text-slate-200'
                              }`}
                            >
                              {sec}s
                            </button>
                          ))}
                        </div>
                      </div>
                      <label className="mt-2.5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-fuchsia-600 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-105">
                        <Lock className="h-3.5 w-3.5" />
                        <span>
                          {sendingPrivatePhoto
                            ? 'Encrypting & Sending...'
                            : `Choose Private Photo (${privatePhotoDuration}s View Once)`}
                        </span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          disabled={sendingPrivatePhoto}
                          onChange={(e) => void handlePrivatePhotoSelect(e)}
                          className="hidden"
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* Tabbed Media Tray: Emoji / Stickers / GIFs / Emotes */}
              {trayTab && (
                <div className="rounded-2xl border border-violet-200 bg-white p-2.5 shadow-xl dark:border-cyan-400/25 dark:bg-[#070B14] dark:shadow-2xl">
                  <div className="mb-2 flex items-center justify-between gap-1 border-b border-violet-100 pb-2 dark:border-white/10">
                    <div className="flex items-center gap-1">
                      {(
                        [
                          ['emoji', 'Emoji'],
                          ['sticker', 'Stickers'],
                          ['gif', 'GIFs'],
                          ['emote', 'Emotes'],
                        ] as const
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setTrayTab(key)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                            trayTab === key
                              ? 'bg-violet-600 text-white dark:bg-cyan-500 dark:text-slate-950'
                              : 'text-slate-600 hover:bg-violet-50 dark:text-slate-300 dark:hover:bg-white/10'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setTrayTab(null)}
                      aria-label="Close tray"
                      className="rounded-lg p-1 text-slate-500 hover:bg-violet-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {trayTab === 'emoji' && (
                    <div className="grid max-h-44 grid-cols-8 gap-1.5 overflow-y-auto p-1">
                      {QUICK_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => setDraft((prev) => `${prev}${em}`)}
                          className="flex h-9 items-center justify-center rounded-lg bg-violet-50 text-xl transition hover:scale-110 hover:bg-violet-100 dark:bg-white/5 dark:hover:bg-white/15"
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  )}

                  {trayTab === 'sticker' && (
                    <div className="grid max-h-52 grid-cols-5 gap-2 overflow-y-auto p-1 sm:grid-cols-6">
                      {CHAT_STICKERS.map((stk) => (
                        <button
                          key={stk.id}
                          type="button"
                          onClick={() => {
                            onSendChatMessage(
                              activeThread.friendUid,
                              `[[STICKER:${stk.stickerNumber}:${stk.label}]]`,
                              stk.imageUrl,
                              'sticker'
                            );
                            setTrayTab(null);
                          }}
                          title={stk.label}
                          className="flex flex-col items-center rounded-xl border border-white/10 bg-[#111A2E] p-1.5 transition hover:scale-105 hover:border-cyan-400/50"
                        >
                          <StickerSpriteArt stickerNumber={stk.stickerNumber} size={44} alt={stk.label} />
                          <span className="mt-0.5 w-full truncate text-center text-[9px] text-slate-300">
                            {stk.label}
                          </span>
                        </button>
                      ))}
                      {emotesCatalog
                        .filter((item) => item.kind === 'sticker' && item.active !== false)
                        .map((stk) => (
                          <button
                            key={stk.id}
                            type="button"
                            onClick={() => {
                              onSendChatMessage(
                                activeThread.friendUid,
                                `[[STICKER:${stk.emoteNumber ?? 1}:${stk.name}]]`,
                                stk.imageUrl,
                                'sticker'
                              );
                              setTrayTab(null);
                            }}
                            className="flex flex-col items-center rounded-xl border border-cyan-400/25 bg-[#111A2E] p-1.5 transition hover:scale-105"
                          >
                            <img src={stk.imageUrl} alt={stk.name} className="h-11 w-11 object-contain" />
                            <span className="mt-0.5 w-full truncate text-center text-[9px] text-cyan-200">
                              {stk.name}
                            </span>
                          </button>
                        ))}
                    </div>
                  )}

                  {trayTab === 'gif' && (
                    <div className="grid max-h-52 grid-cols-2 gap-2 overflow-y-auto p-1 sm:grid-cols-4">
                      {CURATED_GIFS.map((gif) => (
                        <button
                          key={gif.id}
                          type="button"
                          onClick={() => {
                            onSendChatMessage(
                              activeThread.friendUid,
                              `[[GIF:${gif.label}:${gif.motion}]]`,
                              gif.imageUrl,
                              'gif'
                            );
                            setTrayTab(null);
                          }}
                          className={`flex items-center gap-2 rounded-xl border bg-gradient-to-br p-2 text-left transition hover:brightness-110 ${gif.accent}`}
                        >
                          <img src={gif.imageUrl} alt={gif.label} className="h-10 w-10 shrink-0 rounded-lg object-contain" />
                          <div className="min-w-0">
                            <div className="truncate text-[11px] font-extrabold text-white">{gif.label}</div>
                            <div className="text-[9px] font-bold text-purple-200 uppercase">Live Emote</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {trayTab === 'emote' && (
                    <div className="grid max-h-56 grid-cols-6 gap-1.5 overflow-y-auto p-1">
                      {ROOM_EMOTES.map((em) => (
                        <button
                          key={em.id}
                          type="button"
                          onClick={() => {
                            onSendChatMessage(
                              activeThread.friendUid,
                              `[EMOTE:${em.emoteNumber}:${em.label}]`,
                              em.imageUrl,
                              'emote'
                            );
                            setLiveReaction({
                              emoteNumber: em.emoteNumber,
                              imageUrl: em.imageUrl,
                              label: em.label,
                              motion: em.motion,
                              key: Date.now(),
                            });
                            setTrayTab(null);
                          }}
                          title={`Send ${em.label}`}
                          className="flex items-center justify-center rounded-xl border border-cyan-400/20 bg-[#0D1A33] p-1.5 transition hover:border-cyan-400/60 hover:bg-[#13264A]"
                        >
                          <EmoteSpriteArt
                            emoteNumber={em.emoteNumber}
                            imageUrl={em.imageUrl}
                            size={36}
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
                              const num = em.emoteNumber ?? 1;
                              onSendChatMessage(
                                activeThread.friendUid,
                                `[EMOTE:${num}:${em.name}]`,
                                em.imageUrl,
                                'emote'
                              );
                              setLiveReaction({
                                emoteNumber: num,
                                imageUrl: em.imageUrl,
                                label: em.name,
                                motion: em.motion,
                                key: Date.now(),
                              });
                              setTrayTab(null);
                            }}
                            title={`Send ${em.name}`}
                            className="flex items-center justify-center rounded-xl border border-cyan-400/30 bg-[#0D1A33] p-1.5 transition hover:border-cyan-300/70"
                          >
                            <EmoteSpriteArt
                              emoteNumber={em.emoteNumber ?? 1}
                              imageUrl={em.imageUrl}
                              size={36}
                              alt={em.name}
                            />
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              )}

              {pendingPhotos.length > 0 && (
                <div className="rounded-2xl border border-cyan-400/35 bg-[#111C33] p-2.5">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-cyan-200">
                    <span>
                      {readyPhotos.length}/{pendingPhotos.length} photos ready
                      {photoUploading ? ' · Optimizing & uploading...' : ' · Tap Send'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        pendingPhotos.forEach((p) => {
                          try {
                            URL.revokeObjectURL(p.previewUrl);
                          } catch {
                            // ignore
                          }
                        });
                        setPendingPhotos([]);
                      }}
                      className="text-[10px] font-bold text-slate-400 hover:text-white"
                    >
                      Clear all
                    </button>
                  </div>
                  <div className="zayro-scroll flex items-center gap-2 overflow-x-auto pb-1">
                    {pendingPhotos.map((p) => (
                      <div
                        key={p.id}
                        className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-black/40"
                      >
                        <img
                          src={p.previewUrl}
                          alt="Queued photo"
                          className="h-full w-full object-cover"
                        />
                        {p.status === 'uploading' && (
                          <div className="absolute inset-x-0 bottom-0 bg-black/75 p-1">
                            <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
                              <div
                                className="h-full bg-cyan-400 transition-all duration-200"
                                style={{ width: `${p.progress}%` }}
                              />
                            </div>
                          </div>
                        )}
                        {p.status === 'error' && (
                          <button
                            type="button"
                            onClick={() => void uploadSingleQueuedPhoto(p.id, p.file)}
                            title={p.error || 'Retry upload'}
                            className="absolute inset-0 flex flex-col items-center justify-center bg-rose-950/85 text-[9px] font-extrabold text-rose-200"
                          >
                            <span>Retry</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveQueuedPhoto(p.id)}
                          aria-label="Remove queued photo"
                          className="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/80 text-white hover:bg-rose-500"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Bottom Bar: Read-Only Official Banner on OG BABA for normal users, or Broadcast / DM Composer */}
              {activeThread.isOfficialPinned &&
              userProfile?.accountRole !== 'super_admin' &&
              userProfile?.accountRole !== 'admin' ? (
                <div className="flex items-center justify-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-center text-xs font-semibold text-amber-800 dark:border-amber-400/25 dark:bg-[#121C33]/90 dark:text-amber-200/95">
                  <span>📌</span>
                  <span>Official OG BABA Broadcast Channel · Announcements, App Updates &amp; Events</span>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="flex items-center gap-1.5 sm:gap-2">
                  {onSendVoiceMessage && !activeThread.isOfficialPinned && (
                    <button
                      type="button"
                      disabled={voiceUploading}
                      onClick={() => void handleToggleVoiceRecording()}
                      title={isRecordingVoice ? 'Stop & Send Voice Note' : 'Record Voice Note'}
                      aria-label={isRecordingVoice ? 'Stop & Send Voice Note' : 'Record Voice Note'}
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition sm:h-11 sm:w-11 ${
                        isRecordingVoice
                          ? 'animate-pulse border-rose-400 bg-rose-500 text-white'
                          : 'border-violet-200 bg-slate-50 text-slate-700 hover:border-violet-400 hover:text-violet-700 dark:border-white/10 dark:bg-[#121C33] dark:text-slate-200 dark:hover:border-emerald-400/50 dark:hover:text-emerald-300'
                      }`}
                    >
                      {isRecordingVoice ? <Square className="h-4 w-4" /> : <Mic className="h-5 w-5" />}
                    </button>
                  )}

                  <div className="relative flex min-w-0 flex-1 items-center rounded-full border border-violet-200 bg-slate-50 pr-1 pl-3 focus-within:border-violet-500 dark:border-white/10 dark:bg-[#121C33] dark:focus-within:border-cyan-400/60 sm:pr-1.5 sm:pl-4">
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) => handleDraftChange(e.target.value)}
                      onFocus={() => {
                        setShowPlusMenu(false);
                        if (focusScrollTimerRef.current !== null) {
                          window.clearTimeout(focusScrollTimerRef.current);
                        }
                        focusScrollTimerRef.current = window.setTimeout(() => {
                          focusScrollTimerRef.current = null;
                          messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
                        }, 120);
                      }}
                      placeholder={
                        activeThread.isOfficialPinned
                          ? 'Publish official OG BABA broadcast to all users...'
                          : 'Type a message...'
                      }
                      className="h-10 min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder-slate-400 focus:outline-none dark:text-white sm:h-11"
                    />
                    {!activeThread.isOfficialPinned && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowPlusMenu(false);
                          setTrayTab((prev) => (prev ? null : 'emoji'));
                        }}
                        title="Emoji, Stickers, GIFs & Emotes"
                        aria-label="Emoji, Stickers, GIFs & Emotes"
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition ${
                          trayTab
                            ? 'bg-violet-100 text-violet-700 dark:bg-cyan-500/20 dark:text-cyan-300'
                            : 'text-amber-500 hover:bg-violet-100/70 dark:text-amber-300 dark:hover:bg-white/10'
                        }`}
                      >
                        <Smile className="h-5 w-5" />
                      </button>
                    )}
                  </div>

                  {gifts.length > 0 && !activeThread.isOfficialPinned && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedGiftId((prev) => prev || gifts[0]?.id || '');
                        setGiftQty(1);
                        setShowGiftModal(true);
                      }}
                      title="Send Gift"
                      aria-label="Send Gift"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-rose-600 hover:border-rose-400 hover:bg-rose-100 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25 sm:h-11 sm:w-11"
                    >
                      <Gift className="h-5 w-5" />
                    </button>
                  )}

                  {draft.trim().length > 0 || readyPhotos.length > 0 || activeThread.isOfficialPinned ? (
                    <button
                      type="submit"
                      disabled={photoUploading || (activeThread.isOfficialPinned && draft.trim().length === 0)}
                      aria-label={activeThread.isOfficialPinned ? 'Publish Official Broadcast' : 'Send message'}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-lg hover:brightness-105 disabled:opacity-45 dark:from-cyan-500 dark:to-teal-400 dark:text-slate-950 sm:h-11 sm:w-11"
                    >
                      <Send className="h-4.5 w-4.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                      setTrayTab(null);
                      setShowPlusMenu((v) => !v);
                    }}
                    aria-label="More attachment options"
                    title="Photo, Stickers, GIFs & Emotes"
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition sm:h-11 sm:w-11 ${
                      showPlusMenu
                        ? 'rotate-45 border-violet-400 bg-violet-100 text-violet-700 dark:border-cyan-400 dark:bg-cyan-500/20 dark:text-cyan-200'
                        : 'border-violet-200 bg-slate-50 text-slate-700 hover:border-violet-400 dark:border-white/10 dark:bg-[#121C33] dark:text-slate-200 dark:hover:border-cyan-400/50'
                    }`}
                  >
                    <Plus className="h-5 w-5" />
                  </button>
                )}
              </form>
              )}
            </div>
          </div>

          {/* Personal Nickname Modal */}
          {showNicknameModal && (
            <div
              onClick={() => !nicknameSaving && setShowNicknameModal(false)}
              className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                className="w-full max-w-sm space-y-4 rounded-3xl border border-violet-200 bg-white p-5 text-slate-900 shadow-2xl dark:border-cyan-400/30 dark:bg-[#0D1526] dark:text-white"
              >
                <div className="flex items-center justify-between border-b border-violet-100 pb-3 dark:border-white/10">
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      {activePeerNickname ? 'Edit Nickname' : 'Set Nickname'}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Only visible to you for {activeThread.friendName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowNicknameModal(false)}
                    className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/20"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <input
                  type="text"
                  maxLength={28}
                  value={nicknameDraft}
                  onChange={(e) => setNicknameDraft(e.target.value)}
                  placeholder={`Enter nickname for ${activeThread.friendName}...`}
                  className="w-full rounded-xl border border-violet-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-violet-500 focus:outline-none dark:border-white/15 dark:bg-[#070B14] dark:text-white dark:placeholder-slate-500 dark:focus:border-cyan-400"
                />

                <div className="flex items-center justify-end gap-2">
                  {activePeerNickname && (
                    <button
                      type="button"
                      disabled={nicknameSaving}
                      onClick={async () => {
                        setNicknameSaving(true);
                        try {
                          await onSetNickname?.(activePeerTargetId, '');
                          setShowNicknameModal(false);
                          setConvoActionNotice('Nickname removed.');
                        } finally {
                          setNicknameSaving(false);
                        }
                      }}
                      className="mr-auto min-h-[40px] rounded-xl border border-rose-300 bg-rose-50 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-200 dark:hover:bg-rose-500/25"
                    >
                      Remove
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={nicknameSaving}
                    onClick={() => setShowNicknameModal(false)}
                    className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-100 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={nicknameSaving}
                    onClick={async () => {
                      setNicknameSaving(true);
                      try {
                        const clean = nicknameDraft.trim();
                        await onSetNickname?.(activePeerTargetId, clean);
                        setShowNicknameModal(false);
                        setConvoActionNotice(
                          clean ? `Nickname updated to "${clean}".` : 'Nickname removed.'
                        );
                      } finally {
                        setNicknameSaving(false);
                      }
                    }}
                    className="min-h-[40px] rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 px-4 text-xs font-extrabold text-white hover:brightness-105 disabled:opacity-50 dark:bg-cyan-500 dark:from-cyan-500 dark:to-cyan-500 dark:text-slate-950"
                  >
                    {nicknameSaving ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Remove Guard Relationship Confirmation Modal */}
          {showRemoveGuardConfirm && guardPairInfo?.hasGuard && (
            <div
              onClick={() => !removingGuard && setShowRemoveGuardConfirm(false)}
              className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                className="w-full max-w-sm space-y-4 rounded-3xl border border-rose-200 bg-white p-5 text-slate-900 shadow-2xl dark:border-rose-400/30 dark:bg-[#12162A] dark:text-white"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300">
                    <ShieldOff className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Remove Guard Relationship
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      End the active Guard bond between you and {activeDisplayName}?
                    </p>
                  </div>
                </div>
                <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
                  Existing coin balances and charm totals remain preserved; only the Guard link is removed.
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={removingGuard}
                    onClick={() => setShowRemoveGuardConfirm(false)}
                    className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-100 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={removingGuard}
                    onClick={async () => {
                      const guardUid = guardPairInfo.guardPublicId;
                      const ownerUid = guardPairInfo.ownerPublicId;
                      if (!guardUid || !ownerUid) return;
                      setRemovingGuard(true);
                      try {
                        if (onRemoveGuardRelationship) {
                          await onRemoveGuardRelationship(guardUid, ownerUid);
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
                        setGuardPairInfo({ hasGuard: false });
                        setShowRemoveGuardConfirm(false);
                        setConvoActionNotice('Guard relationship removed.');
                      } catch (err) {
                        setConvoActionNotice(
                          err instanceof Error ? err.message : 'Unable to remove guard relationship.'
                        );
                      } finally {
                        setRemovingGuard(false);
                      }
                    }}
                    className="min-h-[40px] rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-50"
                  >
                    {removingGuard ? 'Removing...' : 'Remove Guard'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Dedicated Gift Picker Modal */}
          {showGiftModal && selectedGiftForModal && (
            <div className="fixed inset-0 z-[55] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
              <div className="w-full max-w-md space-y-4 rounded-3xl border border-violet-200 bg-white p-5 text-slate-900 shadow-2xl dark:border-rose-400/35 dark:bg-[#0D1526] dark:text-white">
                <div className="flex items-center justify-between border-b border-violet-100 pb-3 dark:border-white/10">
                  <div>
                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      Send Gift to {activeThread.friendName}
                    </h3>
                    <p className="font-mono-tabular text-[11px] text-amber-600 dark:text-amber-300">
                      Balance: {coins.toLocaleString()} Coins
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowGiftModal(false)}
                    className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/20"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Underline Gift Categories (Gift, Ring, Lucky, Package, VIP) */}
                <div className="flex items-center gap-4 overflow-x-auto border-b border-violet-100 px-0.5 dark:border-white/10">
                  {(
                    [
                      { id: 'gift', label: 'Gift' },
                      { id: 'ring', label: 'Ring' },
                      { id: 'lucky', label: 'Lucky' },
                      { id: 'package', label: 'Package' },
                      { id: 'vip', label: 'VIP' },
                    ] as const
                  ).map((cat) => {
                    const activeCat = dmGiftCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setDmGiftCategory(cat.id)}
                        className={`relative shrink-0 pb-2 text-xs transition-colors ${
                          activeCat
                            ? 'font-extrabold text-violet-700 dark:text-white'
                            : 'font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                        }`}
                      >
                        {cat.label}
                        {activeCat && (
                          <span className="absolute right-0 bottom-0 left-0 h-[2.5px] rounded-full bg-violet-600 dark:bg-violet-300" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {(() => {
                  const filteredDmGifts =
                    dmGiftCategory === 'gift'
                      ? gifts.filter((g) => (g.category || 'standard') !== 'ring')
                      : dmGiftCategory === 'ring'
                        ? gifts.filter((g) => g.category === 'ring')
                        : dmGiftCategory === 'lucky'
                          ? gifts.filter((g) => Number(g.randomCoinsMax ?? 0) > 0)
                          : dmGiftCategory === 'package'
                            ? gifts.filter(
                                (g) =>
                                  Boolean(g.customArtworkUrl || g.customVideoUrl) ||
                                  g.rarity === 'Signature' ||
                                  g.rarity === 'Standard'
                              )
                            : gifts.filter((g) => g.rarity === 'Mythic' || Number(g.cost ?? 0) >= 2000);
                  const list = filteredDmGifts.length > 0 ? filteredDmGifts : dmGiftCategory === 'gift' ? gifts : [];
                  if (list.length === 0) {
                    return (
                      <div className="rounded-2xl border border-dashed border-violet-200 bg-slate-50 py-8 text-center text-xs text-slate-500 dark:border-white/10 dark:bg-[#141A30] dark:text-slate-400">
                        No gifts in this category yet.
                      </div>
                    );
                  }
                  return (
                    <div className="grid max-h-60 grid-cols-4 gap-2 overflow-y-auto pr-1">
                      {list.map((g) => {
                        const active = g.id === selectedGiftForModal.id;
                        return (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => setSelectedGiftId(g.id)}
                            className={`flex flex-col items-center rounded-2xl border p-2 text-center transition ${
                              active
                                ? 'border-violet-500 bg-violet-50 shadow-sm dark:border-violet-400 dark:bg-[#2B2447]'
                                : 'border-violet-100 bg-slate-50 hover:border-violet-300 dark:border-white/10 dark:bg-[#19162B] dark:hover:border-white/25'
                            }`}
                          >
                            <GiftArtwork giftId={g.id} gift={g} size={40} />
                            <span className="mt-1 truncate w-full text-[10.5px] font-bold text-slate-900 dark:text-white">
                              {g.name}
                            </span>
                            <span className="font-mono-tabular text-[10px] font-bold text-amber-600 dark:text-amber-300">
                              {g.cost.toLocaleString()}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {[1, 5, 10].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setGiftQty(q)}
                        className={`rounded-lg px-2.5 py-1 font-mono-tabular text-xs font-bold ${
                          giftQty === q
                            ? 'bg-amber-400 text-slate-950'
                            : 'border border-violet-200 bg-slate-50 text-slate-700 dark:border-white/10 dark:bg-[#070B14] dark:text-slate-300'
                        }`}
                      >
                        x{q}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    maxLength={40}
                    value={giftModalMsg}
                    onChange={(e) => setGiftModalMsg(e.target.value)}
                    placeholder="Optional note..."
                    className="min-w-[140px] flex-1 rounded-xl border border-violet-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:border-rose-400 focus:outline-none dark:border-white/10 dark:bg-[#070B14] dark:text-white dark:placeholder-slate-500"
                  />
                </div>

                <button
                  type="button"
                  disabled={coins < selectedGiftForModal.cost * giftQty}
                  onClick={() => {
                    const cleanMsg = giftModalMsg.trim().slice(0, 40);
                    onSendGift(
                      selectedGiftForModal,
                      activeThread.friendName,
                      giftQty,
                      activeThread.friendUid,
                      cleanMsg || undefined,
                      { dmPeerUid: activeThread.friendUid }
                    );
                    setGiftModalMsg('');
                    setShowGiftModal(false);
                  }}
                  className="w-full rounded-2xl bg-gradient-to-r from-rose-500 to-amber-500 py-3 text-xs font-extrabold text-white shadow-lg hover:from-rose-400 hover:to-amber-400 disabled:opacity-45"
                >
                  Send {giftQty}x {selectedGiftForModal.name} (
                  {(selectedGiftForModal.cost * giftQty).toLocaleString()} Coins)
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          role="presentation"
          className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-black/92 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mb-3 flex items-center gap-2 rounded-full border border-white/15 bg-[#0D1526]/95 px-3 py-1.5 text-xs font-bold text-white shadow-xl"
          >
            <button
              type="button"
              onClick={() => setLightboxZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
              aria-label="Zoom out"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <span className="min-w-12 text-center font-mono-tabular text-cyan-200">
              {Math.round(lightboxZoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setLightboxZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
              aria-label="Zoom in"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setLightboxZoom(1)}
              aria-label="Reset zoom"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              aria-label="Close photo"
              className="ml-1 flex h-8 w-8 items-center justify-center rounded-full bg-rose-500/80 text-white hover:bg-rose-500"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div
            onClick={(e) => e.stopPropagation()}
            className="zayro-scroll flex max-h-[82dvh] max-w-[94vw] items-center justify-center overflow-auto rounded-2xl"
          >
            <img
              src={lightboxImage}
              alt="Full preview"
              style={{ transform: `scale(${lightboxZoom})`, transformOrigin: 'center center' }}
              className="max-h-[80dvh] max-w-full rounded-2xl object-contain shadow-2xl transition-transform duration-150"
            />
          </div>
        </div>
      )}

      {/* Disappearing Private Photo Single-View Modal */}
      {activePrivateViewer && (
        <PrivatePhotoViewer
          open={Boolean(activePrivateViewer)}
          photoId={activePrivateViewer.photoId}
          senderName={activePrivateViewer.senderName}
          mediaUrl={activePrivateViewer.mediaUrl}
          durationSeconds={activePrivateViewer.durationSeconds}
          expiresAtIso={activePrivateViewer.expiresAtIso}
          authToken={authToken}
          onExpired={(pid) => {
            setLocalExpiredPhotoIds((prev) => ({ ...prev, [pid]: true }));
            setActivePrivateViewer(null);
            onRefreshState?.();
          }}
          onReport={(pid, senderName) => {
            setActivePrivateViewer(null);
            if (activeThread) {
              onReportUser?.(
                activeThread.friendPublicId || activeThread.friendUid,
                senderName,
                `Reported private photo (${pid})`
              );
            }
          }}
        />
      )}

      {/* OG Packet Modals for Personal DM */}
      {activeThread && (
        <OgPacketSendModal
          open={showOgPacketModal}
          defaultContext="personal_chat"
          targetUid={activeThread.friendPublicId || activeThread.friendUid}
          targetName={activeDisplayName}
          onClose={() => setShowOgPacketModal(false)}
          onOpenShop={() => {
            setShowOgPacketModal(false);
            setMobileConvoOpen(false);
            onOpenShop?.();
          }}
          onSent={(packet) => {
            setOgPacketOverrides((prev) => ({ ...prev, [packet.packetId]: packet }));
            onNotify?.('OG Packet sent!');
            onRefreshState?.();
          }}
        />
      )}

      <OgPacketDetailModal
        packetId={activeOgPacketId}
        onClose={() => setActiveOgPacketId(null)}
        onClaimed={(detail) => {
          setOgPacketOverrides((prev) => ({
            ...prev,
            [detail.packet.packetId]: detail.packet,
          }));
          onRefreshState?.();
        }}
      />

      {/* Group Chats Panel */}
      <GroupChatPanel
        open={showGroupPanel}
        authToken={authToken}
        userProfile={userProfile}
        friends={friends}
        gifts={gifts}
        coins={coins}
        onClose={() => setShowGroupPanel(false)}
        onInspectUserById={onInspectUserById}
        onOpenMoment={(momentId) => {
          setShowGroupPanel(false);
          onOpenMoment?.(momentId);
        }}
        onOpenShop={() => {
          setShowGroupPanel(false);
          onOpenShop?.();
        }}
        onCoinsUpdated={onRefreshState}
        onNotify={onNotify}
      />
    </div>
  );
};
