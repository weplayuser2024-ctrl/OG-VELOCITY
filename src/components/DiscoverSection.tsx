import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Flag,
  Globe,
  Heart,
  Image,
  Megaphone,
  MessageCircle,
  Plus,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Video,
  X,
} from 'lucide-react';
import { ogRealtime } from '../utils/realtimeClient';
import { getVipNameStyle } from '../data/zayroData';
import { AvatarArt } from '../graphics/AvatarArt';
import { VipBadgeArt } from '../graphics/SpriteArtwork';
import type {
  AvatarConfig,
  BackendEventRecord,
  DiscoverCpMomentItem,
  FriendRecord,
  MomentPost,
  PublicUserProfile,
  ShopItem,
  VirtualGift,
  VoiceRoom,
} from '../types';
import { resolveAssetUrl } from '../utils/assetUrl';
import { uploadImageAsset, uploadVideoAsset } from '../utils/mediaUpload';
import { ShareMomentModal, type ShareableMomentPayload } from './ShareMomentModal';
import { FamilySystem } from './FamilySystem';

interface MomentCommentItem {
  id: number | string;
  postId: string;
  authorUid: string;
  authorName: string;
  authorPublicId?: string;
  body: string;
  createdAt?: string;
}

interface OfficialAnnouncementItem {
  id: string;
  title: string;
  body: string;
  senderName: string;
  senderPublicId: string;
  senderPhotoUrl?: string | null;
  createdAt: string;
  type?: string;
}

interface DiscoverSectionProps {
  moments: MomentPost[];
  rooms?: VoiceRoom[];
  friends?: FriendRecord[];
  ownedItemIds?: string[];
  ringCpRemainingById?: Record<string, number>;
  shopItems?: ShopItem[];
  events?: BackendEventRecord[];
  authToken?: string | null;
  currentUserUid?: string;
  currentUserPublicId?: string;
  userProfile?: AvatarConfig | null;
  vipLevel?: number;
  vipStatus?: 'Not Active' | 'Active';
  gifts?: VirtualGift[];
  coins?: number;
  highlightMomentId?: string | null;
  onClearHighlightMoment?: () => void;
  onToggleLikeMoment: (momentId: string) => void;
  onDeleteMoment?: (momentId: string) => Promise<void> | void;
  onAddMoment: (
    caption: string,
    mediaType: 'photo' | 'video',
    mediaUrl?: string,
    visibility?: 'public' | 'selected',
    allowedUids?: string[],
    isGlobal?: boolean
  ) => void;
  onInspectUser: (profile: PublicUserProfile) => void;
  onInspectUserById?: (uid: string) => void;
  onJoinRoom?: (roomId: string) => void;
  onClaimGiftPack?: () => void;
  onJoinEvent?: (eventId: string) => Promise<void> | void;
  onClaimEvent?: (eventId: string) => Promise<void> | void;
  onReportContent?: (targetType: 'post' | 'user', targetId: string, reason: string) => void;
  onProposeCp?: (
    toUid: string,
    toName: string,
    toAvatarId: string,
    ringNumber: number,
    ringName: string
  ) => void;
  onOpenRingShop?: () => void;
  onRewardsUpdated?: () => void;
  onFullScreenChange?: (isFullScreen: boolean) => void;
}

export const DiscoverSection: React.FC<DiscoverSectionProps> = ({
  moments,
  friends = [],
  authToken = null,
  currentUserUid,
  currentUserPublicId,
  userProfile = null,
  vipLevel = 0,
  vipStatus = 'Not Active',
  gifts = [],
  coins = 0,
  highlightMomentId = null,
  onClearHighlightMoment,
  onToggleLikeMoment,
  onDeleteMoment,
  onAddMoment,
  onInspectUser,
  onInspectUserById,
  onReportContent,
  onRewardsUpdated,
  onFullScreenChange,
}) => {
  const [showComposer, setShowComposer] = useState(false);
  const [captionInput, setCaptionInput] = useState('');
  const [mediaType, setMediaType] = useState<'photo' | 'video'>('photo');
  const [uploadedMediaUrl, setUploadedMediaUrl] = useState<string | undefined>(undefined);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingMoment, setDeletingMoment] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [mediaUploadError, setMediaUploadError] = useState<string | null>(null);
  const [mediaUploading, setMediaUploading] = useState(false);
  const [mediaUploadProgress, setMediaUploadProgress] = useState(0);
  const [lastMediaFile, setLastMediaFile] = useState<File | null>(null);
  const [activeCommentPostId, setActiveCommentPostId] = useState<string | null>(null);
  const [activeCommentKind, setActiveCommentKind] = useState<'moment' | 'cp_moment'>('moment');
  const [commentsByPost, setCommentsByPost] = useState<Record<string, MomentCommentItem[]>>({});
  const [commentDraft, setCommentDraft] = useState('');
  const [shareTarget, setShareTarget] = useState<ShareableMomentPayload | null>(null);
  const [sharedCounts, setSharedCounts] = useState<Record<string, number>>({});
  const [discoverNotice, setDiscoverNotice] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<'public' | 'selected'>('public');
  const [selectedFriendUids, setSelectedFriendUids] = useState<string[]>([]);
  const [isGlobalMoment, setIsGlobalMoment] = useState(false);
  const canPostGlobalMoment =
    (vipStatus === 'Active' && vipLevel >= 19) || Boolean(userProfile?.isOfficialAdmin);
  const [discoverTab, setDiscoverTab] = useState<'moment' | 'cp_moments' | 'family' | 'announcement'>('moment');
  const hasActiveCp = Boolean(userProfile?.cpPartner?.partnerUid);
  const [cpMoments, setCpMoments] = useState<DiscoverCpMomentItem[]>([]);
  const [cpMomentsLoading, setCpMomentsLoading] = useState(false);
  const [showCpComposer, setShowCpComposer] = useState(false);
  const [cpCaptionInput, setCpCaptionInput] = useState('');
  const [cpUploadedUrl, setCpUploadedUrl] = useState<string | null>(null);
  const [cpUploadedName, setCpUploadedName] = useState('');
  const [cpUploading, setCpUploading] = useState(false);
  const [cpUploadPct, setCpUploadPct] = useState(0);
  const [cpUploadError, setCpUploadError] = useState<string | null>(null);
  const [cpPosting, setCpPosting] = useState(false);
  const [cpDeletingId, setCpDeletingId] = useState<string | null>(null);
  const [announcements, setAnnouncements] = useState<OfficialAnnouncementItem[]>([]);
  const [announcementsLoading, setAnnouncementsLoading] = useState(false);
  const [canPublishAnnouncement, setCanPublishAnnouncement] = useState(false);
  const [showAnnouncementComposer, setShowAnnouncementComposer] = useState(false);
  const [announcementTitle, setAnnouncementTitle] = useState('');
  const [announcementBody, setAnnouncementBody] = useState('');
  const [announcementSending, setAnnouncementSending] = useState(false);
  const noticeTimerRef = useRef<number | null>(null);

  const discoverScrollRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      onFullScreenChange?.(false);
    };
  }, [onFullScreenChange]);

  useEffect(() => {
    const isFam = discoverTab === 'family';
    onFullScreenChange?.(isFam);
    if (isFam && typeof window !== 'undefined') {
      window.history.pushState({ ogvFamily: true }, '');
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [discoverTab, onFullScreenChange]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPop = () => {
      if (discoverTab === 'family') {
        setDiscoverTab('moment');
        const y = discoverScrollRef.current;
        window.requestAnimationFrame(() => window.scrollTo({ top: y, behavior: 'auto' }));
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [discoverTab]);

  useEffect(() => {
    if (discoverTab !== 'announcement') return;
    let active = true;
    setAnnouncementsLoading(true);
    fetch('/api/announcements?limit=40', {
      credentials: 'include',
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: {
            ok?: boolean;
            canPublish?: boolean;
            announcements?: OfficialAnnouncementItem[];
          } | null
        ) => {
          if (!active || !d?.ok) return;
          setCanPublishAnnouncement(Boolean(d.canPublish));
          if (Array.isArray(d.announcements)) {
            const seen = new Set<string>();
            const deduped = [...d.announcements]
              .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
              .filter((item) => {
                const key = String(item.id || `${item.createdAt}:${item.body}`);
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
              });
            setAnnouncements(deduped);
          }
        }
      )
      .catch(() => {})
      .finally(() => {
        if (active) setAnnouncementsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [discoverTab, authToken]);

  const fetchDiscoverCpMoments = async (silent = false) => {
    if (!silent) setCpMomentsLoading(true);
    try {
      const resp = await fetch('/api/discover/cp-moments?limit=40', {
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      const d = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        moments?: DiscoverCpMomentItem[];
      };
      if (resp.ok && d.ok && Array.isArray(d.moments)) {
        setCpMoments(d.moments);
      }
    } catch {
      // ignore network error
    } finally {
      if (!silent) setCpMomentsLoading(false);
    }
  };

  useEffect(() => {
    if (discoverTab !== 'cp_moments') return;
    void fetchDiscoverCpMoments(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [discoverTab, authToken]);

  useEffect(() => {
    const unsub = ogRealtime.subscribe((msg) => {
      if (msg.type === 'cp:updated' && discoverTab === 'cp_moments') {
        void fetchDiscoverCpMoments(true);
        return;
      }
      if (msg.type !== 'announcement:new') return;
      const rawMsg = msg.ogBabaMessage as
        | { id?: string; title?: string; body?: string; createdAt?: string; type?: string }
        | undefined;
      const notif = msg.notification as
        | { id?: string; title?: string; body?: string; createdAt?: string; ogBabaPhotoUrl?: string }
        | undefined;
      const id = String(rawMsg?.id || notif?.id || `ann-${Date.now()}`);
      const body = String(rawMsg?.body || notif?.body || '').trim();
      if (!body) return;
      const item: OfficialAnnouncementItem = {
        id,
        title: String(rawMsg?.title || notif?.title || 'Official Announcement'),
        body,
        senderName: 'OG BABA',
        senderPublicId: 'OGBABA',
        senderPhotoUrl: String(msg.ogBabaPhotoUrl || notif?.ogBabaPhotoUrl || '/assets/cutouts/og_coin.png'),
        createdAt: String(rawMsg?.createdAt || notif?.createdAt || new Date().toISOString()),
        type: 'announcement',
      };
      setAnnouncements((prev) => {
        if (prev.some((x) => x.id === item.id)) return prev;
        return [item, ...prev];
      });
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [discoverTab, authToken]);

  useEffect(() => {
    if (!highlightMomentId) return;
    const el = document.getElementById(`discover-moment-${highlightMomentId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    const timer = window.setTimeout(() => {
      onClearHighlightMoment?.();
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [highlightMomentId, moments.length, onClearHighlightMoment]);

  const flashDiscoverNotice = (msg: string, ms = 2400) => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    setDiscoverNotice(msg);
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      setDiscoverNotice(null);
    }, ms);
  };

  const buildFallbackAvatar = (
    uid: string,
    name: string,
    avatarId?: string,
    photoUrl?: string,
    extra?: {
      equippedFrameId?: string | null;
      isOfficialAdmin?: boolean;
      accountRole?: AvatarConfig['accountRole'];
    }
  ): AvatarConfig => ({
    id: avatarId || uid,
    uid,
    name: name || 'Player',
    handle: `@${(name || 'player').toLowerCase().replace(/\s+/g, '')}`,
    photoUrl,
    equippedFrameId: extra?.equippedFrameId ?? null,
    isOfficialAdmin: extra?.isOfficialAdmin,
    accountRole: extra?.accountRole,
    skinTone: '#D69E76',
    hairColor: '#1E293B',
    robeColor: '#7C3AED',
    accentColor: '#DDD6FE',
    ornament: 'lotus',
  });

  const runMediaUpload = async (file: File) => {
    setMediaUploadError(null);
    setLastMediaFile(file);
    const isVideo = file.type.startsWith('video/');
    setMediaType(isVideo ? 'video' : 'photo');
    setUploadedFileName(file.name);
    setMediaUploading(true);
    setMediaUploadProgress(10);
    try {
      const uploadedUrl = isVideo
        ? await uploadVideoAsset(file, {
            authToken,
            maxBytes: 5_000_000,
            onProgress: (pct) => setMediaUploadProgress(pct),
          })
        : await uploadImageAsset(file, {
            authToken,
            maxDim: 1280,
            quality: 0.84,
            maxCompressedBytes: 750_000,
            onProgress: (pct) => setMediaUploadProgress(pct),
          });
      setUploadedMediaUrl(uploadedUrl);
    } catch (err) {
      setMediaUploadError(err instanceof Error ? err.message : 'Could not upload media file. Tap Retry.');
    } finally {
      setMediaUploading(false);
    }
  };

  const handleMediaFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void runMediaUpload(file);
  };

  const openCommentsDrawer = async (postId: string, kind: 'moment' | 'cp_moment' = 'moment') => {
    setActiveCommentKind(kind);
    setActiveCommentPostId(postId);
    const endpoint =
      kind === 'cp_moment'
        ? `/api/cp/moments/${encodeURIComponent(postId)}/comments`
        : `/api/moments/${encodeURIComponent(postId)}/comments`;
    try {
      const resp = await fetch(endpoint, {
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      if (resp.ok) {
        const data = (await resp.json()) as { ok?: boolean; comments?: MomentCommentItem[] };
        if (data.ok && Array.isArray(data.comments)) {
          setCommentsByPost((prev) => ({ ...prev, [postId]: data.comments! }));
        }
      }
    } catch {
      // ignore fetch error
    }
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCommentPostId || !commentDraft.trim()) return;
    const text = commentDraft.trim();
    setCommentDraft('');
    const endpoint =
      activeCommentKind === 'cp_moment'
        ? `/api/cp/moments/${encodeURIComponent(activeCommentPostId)}/comments`
        : `/api/moments/${encodeURIComponent(activeCommentPostId)}/comments`;
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ body: text }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        comment?: MomentCommentItem;
      };
      if (resp.ok && data.ok && data.comment) {
        setCommentsByPost((prev) => ({
          ...prev,
          [activeCommentPostId]: [...(prev[activeCommentPostId] ?? []), data.comment!],
        }));
        if (activeCommentKind === 'cp_moment') {
          setCpMoments((prev) =>
            prev.map((m) =>
              m.id === activeCommentPostId ? { ...m, commentsCount: m.commentsCount + 1 } : m
            )
          );
        }
      }
    } catch {
      // ignore comment error
    }
  };

  const handleCpPhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCpUploadError(null);
    if (file.type.startsWith('video/') || /\.(mp4|mov|webm|m4v|avi|mkv)$/i.test(file.name)) {
      setCpUploadError('CP Moments support photos only. Video upload is disabled.');
      return;
    }
    if (!file.type.startsWith('image/')) {
      setCpUploadError('Please select a valid photo (JPG, PNG, or WebP).');
      return;
    }
    setCpUploadedName(file.name);
    setCpUploading(true);
    setCpUploadPct(10);
    try {
      const url = await uploadImageAsset(file, {
        authToken,
        maxDim: 1440,
        quality: 0.85,
        maxCompressedBytes: 750_000,
        onProgress: (pct) => setCpUploadPct(pct),
      });
      setCpUploadedUrl(url);
    } catch (err) {
      setCpUploadError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setCpUploading(false);
    }
  };

  const handlePostCpMoment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasActiveCp) {
      setCpUploadError('Only active CP couples can upload CP Moments.');
      return;
    }
    if (!cpUploadedUrl || cpPosting) return;
    setCpPosting(true);
    setCpUploadError(null);
    try {
      const resp = await fetch('/api/cp/moments', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          mediaType: 'photo',
          mediaUrl: cpUploadedUrl,
          caption: cpCaptionInput.trim(),
        }),
      });
      const d = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !d.ok) {
        setCpUploadError(d.error || 'Could not publish CP Moment.');
        return;
      }
      setCpCaptionInput('');
      setCpUploadedUrl(null);
      setCpUploadedName('');
      setShowCpComposer(false);
      flashDiscoverNotice('CP Photo Moment published!', 2400);
      await fetchDiscoverCpMoments(true);
    } catch {
      setCpUploadError('Network error while publishing CP Moment.');
    } finally {
      setCpPosting(false);
    }
  };

  const handleToggleCpMomentLike = async (momentId: string) => {
    try {
      const resp = await fetch(`/api/cp/moments/${encodeURIComponent(momentId)}/like`, {
        method: 'POST',
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      const d = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        liked?: boolean;
        likes?: number;
      };
      if (resp.ok && d.ok) {
        setCpMoments((prev) =>
          prev.map((m) =>
            m.id === momentId
              ? {
                  ...m,
                  liked: Boolean(d.liked),
                  likes: typeof d.likes === 'number' ? d.likes : m.likes,
                }
              : m
          )
        );
      }
    } catch {
      // ignore like error
    }
  };

  const handleDeleteCpMoment = async (momentId: string) => {
    if (cpDeletingId) return;
    setCpDeletingId(momentId);
    try {
      const resp = await fetch(`/api/cp/moments/${encodeURIComponent(momentId)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      const d = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (resp.ok && d.ok) {
        setCpMoments((prev) => prev.filter((m) => m.id !== momentId));
        flashDiscoverNotice('CP Moment deleted.', 2200);
      } else {
        flashDiscoverNotice(d.error || 'Could not delete CP Moment.', 2400);
      }
    } catch {
      flashDiscoverNotice('Network error deleting CP Moment.', 2400);
    } finally {
      setCpDeletingId(null);
    }
  };

  const handlePost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!captionInput.trim() && !uploadedMediaUrl) return;
    if (visibility === 'selected' && selectedFriendUids.length === 0) {
      flashDiscoverNotice('Select at least one friend when posting with Selected Friends visibility.', 2600);
      return;
    }
    const effectiveGlobal = Boolean(isGlobalMoment && canPostGlobalMoment);
    onAddMoment(
      captionInput.trim() ||
        (mediaType === 'video' ? 'Shared a video moment' : 'Shared a photo moment'),
      mediaType,
      uploadedMediaUrl,
      effectiveGlobal ? 'public' : visibility,
      !effectiveGlobal && visibility === 'selected' ? selectedFriendUids : [],
      effectiveGlobal
    );
    setCaptionInput('');
    setUploadedMediaUrl(undefined);
    setUploadedFileName('');
    setVisibility('public');
    setSelectedFriendUids([]);
    setIsGlobalMoment(false);
    setShowComposer(false);
    flashDiscoverNotice(effectiveGlobal ? 'Global Moment broadcast to all users!' : 'Moment published!', 2400);
  };

  if (discoverTab === 'family') {
    return (
      <div className="fixed inset-0 z-[72] overflow-y-auto bg-[#0D111D]">
        <FamilySystem
          coins={coins}
          currentUserUid={currentUserUid}
          authToken={authToken}
          gifts={gifts}
          fullScreen
          onBack={() => {
            setDiscoverTab('moment');
            const y = discoverScrollRef.current;
            window.requestAnimationFrame(() => window.scrollTo({ top: y, behavior: 'auto' }));
          }}
          onInspectUser={onInspectUserById}
          onRefreshAccount={onRewardsUpdated}
        />
      </div>
    );
  }

  return (
    <div className="relative mx-auto max-w-2xl space-y-4 pb-10 text-white">
      {/* Discover Header + Moment | CP Moments | Family | News Tabs */}
      <div className="space-y-3 rounded-3xl border border-white/10 bg-[#141729] px-4 py-3.5 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-xs">
              {discoverTab === 'announcement' ? (
                <Megaphone className="h-5 w-5" />
              ) : discoverTab === 'cp_moments' ? (
                <Heart className="h-5 w-5 fill-amber-300 text-amber-200" />
              ) : (
                <Sparkles className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <h1 className="truncate font-display text-lg font-extrabold leading-tight text-white">
                {discoverTab === 'announcement'
                  ? 'Announcements'
                  : discoverTab === 'cp_moments'
                    ? 'CP Moments'
                    : 'Moments'}
              </h1>
              <p className="truncate text-[11px] text-slate-400">
                {discoverTab === 'announcement'
                  ? 'Official updates & events from OG VELOCITY'
                  : discoverTab === 'cp_moments'
                    ? 'Photo memories from active CP couples'
                    : 'Share photos, videos & updates with your community'}
              </p>
            </div>
          </div>
          {discoverTab === 'moment' ? (
            <button
              type="button"
              onClick={() => setShowComposer((v) => !v)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95"
            >
              {showComposer ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              <span>{showComposer ? 'Close' : 'Post Moment'}</span>
            </button>
          ) : discoverTab === 'cp_moments' ? (
            hasActiveCp ? (
              <button
                type="button"
                onClick={() => setShowCpComposer((v) => !v)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-400 to-amber-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-sm hover:brightness-105"
              >
                {showCpComposer ? <X className="h-3.5 w-3.5" /> : <Camera className="h-3.5 w-3.5" />}
                <span>{showCpComposer ? 'Close' : 'Post CP Photo'}</span>
              </button>
            ) : null
          ) : discoverTab === 'announcement' && canPublishAnnouncement ? (
            <button
              type="button"
              onClick={() => setShowAnnouncementComposer((v) => !v)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-sm hover:brightness-105"
            >
              {showAnnouncementComposer ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              <span>{showAnnouncementComposer ? 'Close' : 'Publish'}</span>
            </button>
          ) : null}
        </div>

        {/* Segmented Tab Bar: Moment | CP | Family | News */}
        <div className="grid grid-cols-4 gap-1 rounded-2xl border border-white/10 bg-[#0B0F1E] p-1">
          <button
            type="button"
            onClick={() => setDiscoverTab('moment')}
            className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-extrabold transition ${
              discoverTab === 'moment'
                ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Sparkles className="h-3 w-3 shrink-0" />
            <span className="truncate">Moment</span>
          </button>
          <button
            type="button"
            onClick={() => setDiscoverTab('cp_moments')}
            className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-extrabold transition ${
              discoverTab === 'cp_moments'
                ? 'bg-gradient-to-r from-fuchsia-600 to-amber-500 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Heart className="h-3 w-3 shrink-0" />
            <span className="truncate">CP</span>
          </button>
          <button
            type="button"
            onClick={() => {
              discoverScrollRef.current = window.scrollY;
              setDiscoverTab('family');
            }}
            className="inline-flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-extrabold text-slate-400 transition hover:text-white"
          >
            <Users className="h-3 w-3 shrink-0" />
            <span className="truncate">Family</span>
          </button>
          <button
            type="button"
            onClick={() => setDiscoverTab('announcement')}
            className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-extrabold transition ${
              discoverTab === 'announcement'
                ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Megaphone className="h-3 w-3 shrink-0" />
            <span className="truncate">News</span>
          </button>
        </div>
      </div>

      {discoverNotice && (
        <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-200">
          {discoverNotice}
        </div>
      )}

      {/* Family System renders full-screen above before Discover chrome */}

      {/* CP Moments Tab (Photo-Only Public Couple Feed) */}
      {discoverTab === 'cp_moments' && (
        <div className="space-y-3.5">
          {hasActiveCp && showCpComposer && (
            <form
              onSubmit={handlePostCpMoment}
              className="space-y-3 rounded-3xl border border-amber-400/35 bg-[#191138] p-4 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-amber-200">
                  <Camera className="h-4 w-4 text-amber-300" />
                  <span>Share CP Photo Moment (Photos Only)</span>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25">
                  <Upload className="h-3.5 w-3.5" />
                  <span className="max-w-[160px] truncate">
                    {cpUploading
                      ? `Uploading (${cpUploadPct}%)...`
                      : cpUploadedName || 'Select Photo'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/*"
                    onChange={handleCpPhotoFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              {cpUploading && (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-amber-400 transition-all duration-200"
                    style={{ width: `${cpUploadPct}%` }}
                  />
                </div>
              )}

              {cpUploadedUrl && (
                <div className="relative overflow-hidden rounded-2xl border border-purple-400/25 bg-black/50 p-1">
                  <img
                    src={resolveAssetUrl(cpUploadedUrl)}
                    alt="CP Moment Preview"
                    className="max-h-64 w-full rounded-xl object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setCpUploadedUrl(null);
                      setCpUploadedName('');
                    }}
                    className="absolute top-3 right-3 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {cpUploadError && (
                <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                  {cpUploadError}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  maxLength={300}
                  value={cpCaptionInput}
                  onChange={(e) => setCpCaptionInput(e.target.value)}
                  placeholder="Write a caption for your CP photo..."
                  className="min-w-[200px] flex-1 rounded-xl border border-purple-400/25 bg-[#0D0920] px-3.5 py-2.5 text-sm text-white placeholder-purple-300/50 focus:border-amber-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={cpPosting || cpUploading || !cpUploadedUrl}
                  className="rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-5 py-2.5 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-50"
                >
                  {cpPosting ? 'Publishing...' : 'Publish Photo'}
                </button>
              </div>
            </form>
          )}

          {cpMomentsLoading ? (
            <div className="rounded-3xl border border-purple-400/20 bg-[#14102B] p-10 text-center text-xs text-purple-200/80">
              Loading CP Moments...
            </div>
          ) : cpMoments.length === 0 ? (
            <div className="rounded-3xl border border-purple-400/20 bg-[#14102B] p-10 text-center">
              <Heart className="mx-auto h-8 w-8 text-amber-300/80" />
              <p className="mt-2 text-sm font-bold text-white">No CP Moments yet</p>
              <p className="mt-1 text-xs text-purple-200/75">
                {hasActiveCp
                  ? 'Tap Post CP Photo above to share a photo memory as a couple.'
                  : 'Photo moments shared by active CP couples will appear here.'}
              </p>
            </div>
          ) : (
            cpMoments.map((m) => (
              <article
                key={m.id}
                className="overflow-hidden rounded-3xl border border-purple-400/25 bg-[#150F2E] p-4 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2 pb-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex shrink-0 items-center -space-x-2">
                      <button
                        type="button"
                        onClick={() => onInspectUserById?.(m.authorPublicId)}
                        className="h-9 w-9 overflow-hidden rounded-full border-2 border-amber-400/80 bg-[#0D0820]"
                      >
                        {m.authorPhotoUrl ? (
                          <img
                            src={resolveAssetUrl(m.authorPhotoUrl)}
                            alt={m.authorName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center text-[11px] font-bold text-white">
                            {m.authorName.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onInspectUserById?.(m.partnerPublicId)}
                        className="h-9 w-9 overflow-hidden rounded-full border-2 border-fuchsia-400/80 bg-[#0D0820]"
                      >
                        {m.partnerPhotoUrl ? (
                          <img
                            src={resolveAssetUrl(m.partnerPhotoUrl)}
                            alt={m.partnerName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center text-[11px] font-bold text-white">
                            {m.partnerName.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </button>
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-xs font-extrabold text-white">
                          {m.authorName} &amp; {m.partnerName}
                        </span>
                        {m.ringName && (
                          <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[9.5px] font-bold text-amber-200">
                            {m.ringName}
                          </span>
                        )}
                      </div>
                      <div className="font-mono-tabular text-[10.5px] text-purple-200/70">
                        {new Date(m.createdAt).toLocaleString()}
                      </div>
                    </div>
                  </div>

                  {m.isOwn && (
                    <button
                      type="button"
                      disabled={cpDeletingId === m.id}
                      onClick={() => void handleDeleteCpMoment(m.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-400/35 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>

                {m.caption && (
                  <p className="mb-2.5 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed font-medium text-purple-50">
                    {m.caption}
                  </p>
                )}

                <div className="overflow-hidden rounded-2xl border border-purple-400/20 bg-black/50">
                  <img
                    src={resolveAssetUrl(m.mediaUrl)}
                    alt={m.caption || 'CP Moment photo'}
                    loading="lazy"
                    className="max-h-96 w-full object-cover"
                  />
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-purple-400/15 pt-2.5 text-xs">
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => void handleToggleCpMomentLike(m.id)}
                      className={`inline-flex items-center gap-1.5 font-bold transition ${
                        m.liked
                          ? 'text-rose-400'
                          : 'text-purple-200 hover:text-rose-400'
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${m.liked ? 'fill-current' : ''}`} />
                      <span className="font-mono-tabular">{m.likes}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void openCommentsDrawer(m.id, 'cp_moment')}
                      className="inline-flex items-center gap-1.5 font-semibold text-purple-200 hover:text-amber-300"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span className="font-mono-tabular">
                        {commentsByPost[m.id]?.length ?? m.commentsCount}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setShareTarget({
                          momentId: m.id,
                          authorUid: m.authorPublicId,
                          authorName: `${m.authorName} & ${m.partnerName}`,
                          authorPhotoUrl: m.authorPhotoUrl,
                          caption: m.caption,
                          mediaUrl: m.mediaUrl,
                          mediaType: 'photo',
                        })
                      }
                      className="inline-flex items-center gap-1.5 font-semibold text-purple-200 hover:text-emerald-300"
                    >
                      <Share2 className="h-4 w-4" />
                      <span>Share</span>
                      {(sharedCounts[m.id] ?? m.sharesCount) > 0 && (
                        <span className="font-mono-tabular">
                          ({sharedCounts[m.id] ?? m.sharesCount})
                        </span>
                      )}
                    </button>
                  </div>

                  {!m.isOwn && (
                    <button
                      type="button"
                      onClick={() => {
                        onReportContent?.('post', m.id, 'Inappropriate CP moment content');
                        flashDiscoverNotice('Reported CP moment to moderation team.', 2400);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-300/75 hover:text-rose-400"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      <span>Report</span>
                    </button>
                  )}
                </div>
              </article>
            ))
          )}
        </div>
      )}

      {/* Official Announcement Tab Content */}
      {discoverTab === 'announcement' && (
        <div className="space-y-3.5">
          {canPublishAnnouncement && showAnnouncementComposer && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const cleanBody = announcementBody.trim();
                const cleanTitle = announcementTitle.trim() || 'Official Announcement';
                if (!cleanBody || announcementSending) return;
                setAnnouncementSending(true);
                try {
                  const resp = await fetch('/api/announcements', {
                    method: 'POST',
                    credentials: 'include',
                    headers: {
                      'Content-Type': 'application/json',
                      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
                    },
                    body: JSON.stringify({
                      title: cleanTitle,
                      body: cleanBody,
                      clientRequestId: `disc-ann-${Date.now()}`,
                    }),
                  });
                  const d = (await resp.json().catch(() => ({}))) as {
                    ok?: boolean;
                    error?: string;
                    announcement?: OfficialAnnouncementItem;
                  };
                  if (!resp.ok || !d.ok) {
                    flashDiscoverNotice(d.error || 'Could not publish announcement.', 2800);
                    return;
                  }
                  if (d.announcement) {
                    setAnnouncements((prev) =>
                      prev.some((x) => x.id === d.announcement!.id)
                        ? prev
                        : [d.announcement!, ...prev]
                    );
                  }
                  setAnnouncementTitle('');
                  setAnnouncementBody('');
                  setShowAnnouncementComposer(false);
                  flashDiscoverNotice('Official announcement published!', 2400);
                } catch {
                  flashDiscoverNotice('Network error publishing announcement.', 2600);
                } finally {
                  setAnnouncementSending(false);
                }
              }}
              className="space-y-2.5 rounded-3xl border border-amber-400/35 bg-[#141729] p-4 shadow-sm"
            >
              <div className="flex items-center gap-2 text-xs font-extrabold text-amber-300">
                <ShieldCheck className="h-4 w-4" />
                <span>Publish Official Announcement (OG BABA)</span>
              </div>
              <input
                type="text"
                maxLength={120}
                value={announcementTitle}
                onChange={(e) => setAnnouncementTitle(e.target.value)}
                placeholder="Announcement title..."
                className="w-full rounded-xl border border-white/15 bg-[#0D111D] px-3.5 py-2 text-sm text-white placeholder-slate-400 focus:border-amber-400 focus:outline-none"
              />
              <textarea
                rows={3}
                maxLength={1500}
                value={announcementBody}
                onChange={(e) => setAnnouncementBody(e.target.value)}
                placeholder="Write the official announcement message..."
                className="w-full resize-none rounded-xl border border-white/15 bg-[#0D111D] px-3.5 py-2 text-sm text-white placeholder-slate-400 focus:border-amber-400 focus:outline-none"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={announcementSending || !announcementBody.trim()}
                  className="rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2 text-xs font-black text-slate-950 hover:brightness-105 disabled:opacity-50"
                >
                  {announcementSending ? 'Publishing...' : 'Publish Announcement'}
                </button>
              </div>
            </form>
          )}

          {announcementsLoading ? (
            <div className="rounded-3xl border border-white/10 bg-[#141729] p-10 text-center text-xs text-slate-400">
              Loading official announcements...
            </div>
          ) : announcements.length === 0 ? (
            <div className="rounded-3xl border border-white/10 bg-[#141729] p-10 text-center">
              <Megaphone className="mx-auto h-8 w-8 text-amber-400" />
              <p className="mt-2 text-sm font-bold text-white">No announcements yet</p>
              <p className="mt-1 text-xs text-slate-400">
                Official OG VELOCITY broadcasts and event updates will appear here.
              </p>
            </div>
          ) : (
            announcements.map((ann) => (
              <article
                key={ann.id}
                className="rounded-3xl border border-amber-400/25 bg-[#141729] p-4 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <img
                      src={ann.senderPhotoUrl || '/assets/cutouts/og_coin.png'}
                      alt={ann.senderName}
                      className="h-9 w-9 shrink-0 rounded-full border border-amber-400/60 bg-[#0D111D] object-cover"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-black text-white">
                          {ann.senderName}
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-amber-400/45 bg-amber-500/20 px-2 py-0.5 text-[9.5px] font-black text-amber-200">
                          <ShieldCheck className="h-2.5 w-2.5" />
                          <span>Official</span>
                        </span>
                      </div>
                      <p className="font-mono-tabular text-[10px] text-slate-400">
                        {new Date(ann.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                </div>
                {ann.title && (
                  <h3 className="mt-3 font-display text-sm font-extrabold text-amber-200">
                    {ann.title}
                  </h3>
                )}
                <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-200">
                  {ann.body}
                </p>
              </article>
            ))
          )}
        </div>
      )}

      {/* Post Composer */}
      {discoverTab === 'moment' && showComposer && (
        <form
          onSubmit={handlePost}
          className="space-y-3 rounded-3xl border border-violet-200 bg-white p-4 shadow-sm dark:border-white/15 dark:bg-[#141729]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-[#0B0F1E]">
              <button
                type="button"
                onClick={() => setMediaType('photo')}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  mediaType === 'photo'
                    ? 'bg-violet-600 font-bold text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Image className="h-3.5 w-3.5" />
                Photo
              </button>
              <button
                type="button"
                onClick={() => setMediaType('video')}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  mediaType === 'video'
                    ? 'bg-violet-600 font-bold text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Video className="h-3.5 w-3.5" />
                Video
              </button>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-100 dark:border-violet-400/35 dark:bg-violet-500/15 dark:text-violet-200">
              <Upload className="h-3.5 w-3.5" />
              <span className="max-w-[160px] truncate">
                {mediaUploading
                  ? `Uploading (${mediaUploadProgress}%)...`
                  : uploadedFileName || 'Upload Photo or Video'}
              </span>
              <input
                type="file"
                accept="image/*,video/*"
                onChange={handleMediaFileChange}
                className="hidden"
              />
            </label>
          </div>

          {mediaUploading && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
              <div
                className="h-full bg-violet-600 transition-all duration-200"
                style={{ width: `${mediaUploadProgress}%` }}
              />
            </div>
          )}

          {uploadedMediaUrl && (
            <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-black/5 p-1.5 dark:border-white/10 dark:bg-black/40">
              {mediaType === 'video' ? (
                <video src={uploadedMediaUrl} controls className="max-h-60 w-full rounded-xl object-contain" />
              ) : (
                <img src={uploadedMediaUrl} alt="Preview" className="max-h-60 w-full rounded-xl object-cover" />
              )}
              <button
                type="button"
                onClick={() => {
                  setUploadedMediaUrl(undefined);
                  setUploadedFileName('');
                }}
                aria-label="Remove media"
                className="absolute top-3 right-3 flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {mediaUploadError && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-400/40 dark:bg-rose-500/15 dark:text-rose-200">
              <span>{mediaUploadError}</span>
              {lastMediaFile && !mediaUploading && (
                <button
                  type="button"
                  onClick={() => void runMediaUpload(lastMediaFile)}
                  className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-2.5 dark:border-white/10 dark:bg-[#0D111D]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">Visibility</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsGlobalMoment(false);
                    setVisibility('public');
                  }}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                    !isGlobalMoment && visibility === 'public'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white text-slate-600 dark:bg-white/10 dark:text-slate-300'
                  }`}
                >
                  Public
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsGlobalMoment(false);
                    setVisibility('selected');
                  }}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                    !isGlobalMoment && visibility === 'selected'
                      ? 'bg-violet-600 text-white'
                      : 'bg-white text-slate-600 dark:bg-white/10 dark:text-slate-300'
                  }`}
                >
                  Selected Friends ({selectedFriendUids.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!canPostGlobalMoment) {
                      flashDiscoverNotice('Global Moments unlock at active VIP 19!', 2400);
                      return;
                    }
                    setIsGlobalMoment((v) => !v);
                    setVisibility('public');
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                    isGlobalMoment && canPostGlobalMoment
                      ? 'bg-gradient-to-r from-amber-500 via-purple-600 to-fuchsia-600 text-white shadow'
                      : canPostGlobalMoment
                        ? 'border border-purple-400/50 bg-purple-50 text-purple-700 dark:bg-purple-500/15 dark:text-purple-200'
                        : 'border border-slate-200 bg-slate-100 text-slate-400 dark:border-white/10 dark:bg-white/5 dark:text-slate-500'
                  }`}
                >
                  <Globe className="h-3 w-3" />
                  <span>{canPostGlobalMoment ? 'Global Moment' : 'Global (VIP 19)'}</span>
                </button>
              </div>
            </div>
            {visibility === 'selected' && (
              <div className="max-h-28 space-y-1 overflow-y-auto border-t border-slate-200 pt-2 dark:border-white/10">
                {friends.length === 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Add friends first to share private moments.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {friends.map((fr) => {
                      const fId = fr.publicId || fr.uid;
                      const picked = selectedFriendUids.includes(fId);
                      return (
                        <button
                          key={fId}
                          type="button"
                          onClick={() =>
                            setSelectedFriendUids((prev) =>
                              prev.includes(fId) ? prev.filter((id) => id !== fId) : [...prev, fId]
                            )
                          }
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                            picked
                              ? 'border-violet-500 bg-violet-600 text-white'
                              : 'border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-[#141729] dark:text-slate-300'
                          }`}
                        >
                          {picked ? '✓ ' : ''}
                          {fr.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={captionInput}
              onChange={(e) => setCaptionInput(e.target.value)}
              placeholder={`Write a caption for your ${mediaType}...`}
              className="min-w-[200px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-violet-500 focus:outline-none dark:border-white/15 dark:bg-[#0D111D] dark:text-white"
            />
            <button
              type="submit"
              disabled={mediaUploading || (!captionInput.trim() && !uploadedMediaUrl)}
              className="rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:opacity-95 disabled:opacity-50"
            >
              Publish
            </button>
          </div>
        </form>
      )}

      {/* Moments Feed */}
      {discoverTab === 'moment' && (moments.length === 0 ? (
        <div className="rounded-3xl border border-violet-100 bg-white p-10 text-center shadow-sm dark:border-white/10 dark:bg-[#141729]">
          <Sparkles className="mx-auto h-8 w-8 text-violet-400" />
          <p className="mt-2 text-sm font-bold text-slate-800 dark:text-white">No Moments yet</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Tap Post Moment above to share your first photo or video with OG VELOCITY.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {moments.map((m) => {
            const authorAv = buildFallbackAvatar(
              m.authorUid,
              m.authorName,
              m.avatarId,
              m.authorPhotoUrl || undefined,
              {
                equippedFrameId: m.authorEquippedFrameId ?? null,
                isOfficialAdmin: m.authorIsOfficialAdmin,
                accountRole: m.authorRole as AvatarConfig['accountRole'],
              }
            );
            const authorVip = m.authorVipLevel ?? 0;
            const isOwn =
              Boolean(currentUserUid && m.authorUid === currentUserUid) ||
              Boolean(currentUserPublicId && m.authorUid === currentUserPublicId);
            const isHighlighted = Boolean(highlightMomentId && highlightMomentId === m.id);

            return (
              <article
                id={`discover-moment-${m.id}`}
                key={m.id}
                className={`overflow-hidden rounded-3xl border bg-white p-4 shadow-sm transition dark:bg-[#141729] ${
                  isHighlighted
                    ? 'border-violet-500 ring-2 ring-violet-400/50 dark:border-violet-400'
                    : 'border-violet-100 dark:border-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2 pb-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (onInspectUserById) {
                        onInspectUserById(m.authorUid);
                        return;
                      }
                      onInspectUser({
                        avatar: authorAv,
                        vipLevel: authorVip,
                        charm: 0,
                        ringNumber: 0,
                      });
                    }}
                    className="flex min-w-0 items-center gap-2.5 text-left"
                  >
                    <AvatarArt avatar={authorAv} size={40} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="truncate text-sm font-bold text-slate-900 dark:text-white"
                          style={getVipNameStyle(authorVip)}
                        >
                          {m.authorName}
                        </span>
                        {authorVip >= 1 && <VipBadgeArt level={authorVip} size={18} />}
                        {m.isGlobal && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-r from-amber-500/20 via-purple-500/25 to-fuchsia-500/25 px-2 py-0.5 text-[10px] font-extrabold text-purple-700 ring-1 ring-purple-400/40 dark:text-amber-200">
                            <Globe className="h-2.5 w-2.5" />
                            <span>Global Moment</span>
                          </span>
                        )}
                      </div>
                      <div className="font-mono-tabular text-[11px] text-slate-400">{m.timestamp}</div>
                    </div>
                  </button>

                  {isOwn && onDeleteMoment && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(m.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-100 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-200"
                      title="Delete Moment"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>

                {/* 2. Post Text / Caption strictly ABOVE media */}
                {m.caption && m.mediaUrl && (
                  <p className="mb-2.5 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed font-medium text-slate-800 dark:text-slate-100">
                    {m.caption}
                  </p>
                )}

                {/* 3. Uploaded Photo or Video Media */}
                {m.mediaUrl ? (
                  <div className="overflow-hidden rounded-2xl border border-slate-100 bg-black/5 shadow-xs dark:border-white/10 dark:bg-black/60">
                    {m.mediaType === 'video' ? (
                      <video
                        src={m.mediaUrl}
                        controls
                        playsInline
                        className="max-h-96 w-full bg-black object-contain"
                      />
                    ) : (
                      <img
                        src={m.mediaUrl}
                        alt={m.caption || 'Moment photo'}
                        loading="lazy"
                        className="max-h-96 w-full object-cover"
                      />
                    )}
                  </div>
                ) : (
                  <div
                    className="relative flex min-h-[140px] flex-col items-center justify-center rounded-2xl px-5 py-6 text-center"
                    style={{ background: m.mediaGradient }}
                  >
                    <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-lg bg-black/45 px-2 py-0.5 text-[10px] font-semibold text-white">
                      {m.mediaType === 'video' ? (
                        <Video className="h-3 w-3 text-cyan-300" />
                      ) : (
                        <Camera className="h-3 w-3 text-amber-300" />
                      )}
                      <span>{m.mediaType === 'video' ? 'Video' : 'Moment'}</span>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm font-bold text-white">
                      {m.caption}
                    </p>
                  </div>
                )}

                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs dark:border-white/10">
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => onToggleLikeMoment(m.id)}
                      className={`inline-flex items-center gap-1.5 font-bold transition ${
                        m.liked
                          ? 'text-rose-500'
                          : 'text-slate-600 hover:text-rose-500 dark:text-slate-300 dark:hover:text-rose-400'
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${m.liked ? 'fill-current' : ''}`} />
                      <span className="font-mono-tabular">{m.likes}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void openCommentsDrawer(m.id)}
                      className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-violet-600 dark:text-slate-300 dark:hover:text-violet-300"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span className="font-mono-tabular">{commentsByPost[m.id]?.length ?? 0}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setShareTarget({
                          momentId: m.id,
                          authorUid: m.authorUid,
                          authorName: m.authorName,
                          authorPhotoUrl: m.authorPhotoUrl,
                          caption: m.caption,
                          mediaUrl: m.mediaUrl,
                          mediaType: m.mediaType,
                        })
                      }
                      className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-emerald-600 dark:text-slate-300 dark:hover:text-emerald-300"
                      title="Share Moment to Chat or Group"
                    >
                      <Share2 className="h-4 w-4" />
                      <span>Share</span>
                      {(sharedCounts[m.id] ?? 0) > 0 && (
                        <span className="font-mono-tabular">({sharedCounts[m.id]})</span>
                      )}
                    </button>
                  </div>

                  {!isOwn && (
                    <button
                      type="button"
                      onClick={() => {
                        onReportContent?.('post', m.id, 'Inappropriate moment content');
                        flashDiscoverNotice('Reported moment to moderation team.', 2400);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-rose-500"
                      title="Report Moment"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      <span>Report</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ))}

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && onDeleteMoment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm space-y-4 rounded-3xl border border-rose-200 bg-white p-5 text-center shadow-2xl dark:border-rose-400/35 dark:bg-[#141729]">
            <h4 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
              Delete Moment?
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              This will permanently remove your Moment post for all users.
            </p>
            <div className="flex items-center justify-center gap-2.5">
              <button
                type="button"
                disabled={deletingMoment}
                onClick={() => setConfirmDeleteId(null)}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-100 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-200 dark:border-white/15 dark:bg-white/5 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingMoment}
                onClick={async () => {
                  const target = confirmDeleteId;
                  setDeletingMoment(true);
                  try {
                    await onDeleteMoment(target);
                    setConfirmDeleteId(null);
                  } finally {
                    setDeletingMoment(false);
                  }
                }}
                className="flex-1 rounded-xl bg-rose-500 py-2.5 text-xs font-black text-white hover:bg-rose-400 disabled:opacity-50"
              >
                {deletingMoment ? 'Deleting...' : 'Delete Post'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Comments Drawer */}
      {activeCommentPostId && (
        <div
          onClick={() => setActiveCommentPostId(null)}
          role="presentation"
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55 p-4 backdrop-blur-xs sm:items-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-violet-200 bg-white p-4 text-slate-900 shadow-2xl dark:border-white/15 dark:bg-[#141729] dark:text-white"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 dark:border-white/10">
              <span className="font-display text-sm font-bold">Comments</span>
              <button
                type="button"
                onClick={() => setActiveCommentPostId(null)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-800 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="zayro-scroll my-3 max-h-60 space-y-2 overflow-y-auto pr-1">
              {(commentsByPost[activeCommentPostId] ?? []).length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">
                  No comments yet. Start the conversation!
                </p>
              ) : (
                (commentsByPost[activeCommentPostId] ?? []).map((c) => (
                  <div key={c.id} className="rounded-xl bg-slate-100 px-3 py-2 text-xs dark:bg-white/5">
                    <div className="font-bold text-violet-700 dark:text-violet-300">{c.authorName}</div>
                    <div className="mt-0.5 text-slate-700 dark:text-slate-200">{c.body}</div>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleSubmitComment} className="flex items-center gap-2">
              <input
                type="text"
                value={commentDraft}
                onChange={(e) => setCommentDraft(e.target.value)}
                placeholder="Write a comment..."
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/15 dark:bg-[#0D111D] dark:text-white"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-violet-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-violet-500"
              >
                <Send className="h-3.5 w-3.5" />
                Post
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Share Moment Modal */}
      {shareTarget && (
        <ShareMomentModal
          moment={shareTarget}
          friends={friends}
          authToken={authToken}
          onClose={() => setShareTarget(null)}
          onShared={(label) => {
            setSharedCounts((prev) => ({
              ...prev,
              [shareTarget.momentId]: (prev[shareTarget.momentId] ?? 0) + 1,
            }));
            flashDiscoverNotice(`Moment shared to ${label}!`, 2400);
          }}
        />
      )}
    </div>
  );
};
