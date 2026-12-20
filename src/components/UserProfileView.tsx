import React, { useEffect, useRef, useState } from 'react';
import {
  Ban,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  Edit3,
  Feather,
  Gem,
  Gift,
  Headphones,
  Heart,
  Image as ImageIcon,
  Lock,
  MapPin,
  MoreVertical,
  Radio,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import {
  getCharmLevelInfo,
  getCountryFlag,
  getCpLevelInfo,
  getGenderSymbol,
  getRelationshipTagDef,
  getRelationshipTagLevelInfo,
  getVipNameStyle,
} from '../data/zayroData';
import { AvatarArt } from '../graphics/AvatarArt';
import { GiftArtwork } from '../graphics/GiftArtwork';
import {
  ProfileCrownCharmPill,
  ProfileVipGoldPill,
  RelationshipTagSpriteArt,
  RingSpriteArt,
  StaffRoleBadge,
  UserTitlesStrip,
  VipBadgeArt,
} from '../graphics/SpriteArtwork';
import type {
  AvatarConfig,
  CpPartnerInfo,
  FriendRelationStatus,
  GuardRankEntry,
  UserCustomTitle,
} from '../types';
import { formatCompactNumber } from '../utils/numberFormat';
import { GuardRankingView } from './GuardRankingView';
import { computeRealRelationshipDays } from './RelationshipDetailsModal';
import { getVipCustomTitleStyleClasses } from './VipBenefitsSection';

export interface ProfileGiftWallItem {
  giftId: string;
  giftName: string;
  totalQty: number;
  artworkUrl?: string | null;
  giftNumber?: number | null;
}

export interface ProfileMomentPreview {
  id: string;
  mediaType: string;
  mediaUrl?: string | null;
  caption: string;
  likesCount: number;
  commentsCount: number;
  createdAt: string;
}

export interface ProfileRelTagItem {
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
}

export interface ProfileOwnedRoom {
  roomId: string;
  roomCode: string;
  title: string;
  dpUrl?: string | null;
  level: number;
  isLocked?: boolean;
  isOfficial?: boolean;
  online: boolean;
  liveParticipantsCount: number;
}

export interface ProfileMenuAction {
  id: string;
  label: string;
  icon: React.ReactNode;
  tone?: 'default' | 'danger' | 'accent';
  onClick: () => void;
}

interface UserProfileViewProps {
  isSelf: boolean;
  avatar: AvatarConfig;
  displayName: string;
  originalName?: string;
  hasNickname?: boolean;
  publicId: string;
  vipLevel: number;
  charm: number;
  userLevel?: number;
  equippedFrameId?: string | null;
  frameImageUrl?: string | null;
  heroAnimUrl?: string | null;
  specialTitle?: UserCustomTitle | null;
  specialTitles?: UserCustomTitle[];
  isOnline: boolean;
  lastSeenLabel: string;
  isBanned?: boolean;
  banMessage?: string | null;
  banExpiresAt?: string | null;
  isPermanentBan?: boolean;
  activeVoiceRoomId?: string | null;
  activeVoiceRoomTitle?: string | null;
  activeGameActivity?: { gameId: string; matchCode?: string | null; label?: string | null } | null;
  hideGuardList?: boolean;
  moments: ProfileMomentPreview[];
  momentsCount: number;
  giftsReceived: number;
  totalGiftStars: number;
  receivedGiftWall: ProfileGiftWallItem[];
  cpPartner?: CpPartnerInfo | null;
  relationshipTags: ProfileRelTagItem[];
  ownedRoom?: ProfileOwnedRoom | null;
  friendStatus?: FriendRelationStatus;
  canDirectMessage?: boolean;
  noticeBanner?: string | null;
  menuActions: ProfileMenuAction[];
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
  scrollMode?: 'container' | 'window';
  bottomBarMode?: 'sticky' | 'inline';
  onBack: () => void;
  onInspectUserById?: (uid: string) => void;
  onOpenVipModal?: () => void;
  onOpenCharmModal?: () => void;
  onOpenMoments?: () => void;
  onOpenGiftWall?: () => void;
  onOpenCpPropose?: () => void;
  onOpenCpDetails?: () => void;
  onOpenBffSection?: () => void;
  onSelectRelTag?: (rel: ProfileRelTagItem) => void;
  onOpenEditProfile?: () => void;
  onJoinRoom?: (roomId: string) => void;
  onJoinActiveVoiceRoom?: (roomId: string) => void;
  onJoinActiveGame?: (game: { gameId: string; matchCode?: string | null }) => void;
  onAddFriend?: () => void;
  onCancelFriendRequest?: () => void;
  onAcceptFriendRequest?: () => void;
  onDeclineFriendRequest?: () => void;
  onUnfriendUser?: () => void;
  onUnblockUser?: () => void;
  onOpenGiftPicker?: () => void;
  authToken?: string | null;
}

function getBffCardTheme(tagType: string): {
  card: string;
  topRibbon: string;
  pedestal: string;
  bottomStrip: string;
  gemColor: string;
} {
  const key = String(tagType || '').toLowerCase();
  if (key === 'confident' || key === 'guardian') {
    return {
      card: 'from-[#FDE68A] via-[#F5C542] to-[#C88A16] border-amber-300/60',
      topRibbon: 'from-[#D97706]/85 to-[#B45309]/85 text-amber-50',
      pedestal: 'border-amber-100/90 bg-gradient-to-b from-[#FFFDF2] to-[#FCD34D]/80',
      bottomStrip: 'bg-[#FFF7DC]/90 text-[#452400]',
      gemColor: 'text-violet-600',
    };
  }
  if (key === 'bestie') {
    return {
      card: 'from-[#FBCFE8] via-[#F472B6] to-[#BE185D] border-pink-300/60',
      topRibbon: 'from-[#DB2777]/85 to-[#9D174D]/85 text-pink-50',
      pedestal: 'border-pink-100/90 bg-gradient-to-b from-[#FFF6FB] to-[#F9A8D4]/80',
      bottomStrip: 'bg-[#FFF0F7]/90 text-[#4C0519]',
      gemColor: 'text-fuchsia-600',
    };
  }
  if (key === 'sister') {
    return {
      card: 'from-[#DDD6FE] via-[#A78BFA] to-[#6D28D9] border-violet-300/60',
      topRibbon: 'from-[#7C3AED]/85 to-[#5B21B6]/85 text-violet-50',
      pedestal: 'border-violet-100/90 bg-gradient-to-b from-[#F8F5FF] to-[#C4B5FD]/80',
      bottomStrip: 'bg-[#F4EEFF]/90 text-[#2E1065]',
      gemColor: 'text-violet-700',
    };
  }
  if (key === 'soulmate') {
    return {
      card: 'from-[#A7F3D0] via-[#34D399] to-[#047857] border-emerald-300/60',
      topRibbon: 'from-[#059669]/85 to-[#065F46]/85 text-emerald-50',
      pedestal: 'border-emerald-100/90 bg-gradient-to-b from-[#F2FFF9] to-[#6EE7B7]/80',
      bottomStrip: 'bg-[#EAFFF5]/90 text-[#022C22]',
      gemColor: 'text-emerald-700',
    };
  }
  if (key === 'lover' || key === 'cp_partner') {
    return {
      card: 'from-[#FECDD3] via-[#FB7185] to-[#BE123C] border-rose-300/60',
      topRibbon: 'from-[#E11D48]/85 to-[#9F1239]/85 text-rose-50',
      pedestal: 'border-rose-100/90 bg-gradient-to-b from-[#FFF5F6] to-[#FDA4AF]/80',
      bottomStrip: 'bg-[#FFF0F2]/90 text-[#4C0519]',
      gemColor: 'text-rose-600',
    };
  }
  // Bro / default cerulean sapphire card
  return {
    card: 'from-[#BAE6FD] via-[#60A5FA] to-[#1D4ED8] border-sky-300/60',
    topRibbon: 'from-[#2563EB]/85 to-[#1E40AF]/85 text-sky-50',
    pedestal: 'border-sky-100/90 bg-gradient-to-b from-[#F4FAFF] to-[#93C5FD]/80',
    bottomStrip: 'bg-[#EAF5FF]/90 text-[#082F49]',
    gemColor: 'text-indigo-600',
  };
}

export const UserProfileView: React.FC<UserProfileViewProps> = ({
  isSelf,
  avatar,
  displayName,
  originalName,
  hasNickname = false,
  publicId,
  vipLevel,
  charm,
  equippedFrameId,
  frameImageUrl,
  heroAnimUrl,
  specialTitle,
  specialTitles,
  isOnline,
  lastSeenLabel,
  isBanned = false,
  banMessage = null,
  banExpiresAt = null,
  isPermanentBan = false,
  activeVoiceRoomId,
  activeVoiceRoomTitle = null,
  activeGameActivity = null,
  hideGuardList = false,
  moments,
  momentsCount,
  giftsReceived,
  totalGiftStars,
  receivedGiftWall,
  cpPartner,
  relationshipTags,
  ownedRoom,
  friendStatus = 'none',
  noticeBanner,
  menuActions,
  scrollContainerRef,
  scrollMode = 'container',
  bottomBarMode = 'sticky',
  onBack,
  onInspectUserById,
  onOpenVipModal,
  onOpenCharmModal,
  onOpenMoments,
  onOpenGiftWall,
  onOpenCpPropose,
  onOpenCpDetails,
  onOpenBffSection,
  onSelectRelTag,
  onOpenEditProfile,
  onJoinRoom,
  onJoinActiveVoiceRoom,
  onJoinActiveGame,
  onAddFriend,
  onCancelFriendRequest,
  onAcceptFriendRequest,
  onDeclineFriendRequest,
  onUnfriendUser,
  onUnblockUser,
  onOpenGiftPicker,
  authToken = null,
}) => {
  const [stickyHeaderVisible, setStickyHeaderVisible] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedRoomId, setCopiedRoomId] = useState(false);
  const [guardsList, setGuardsList] = useState<GuardRankEntry[]>([]);
  const [totalGuardCoins, setTotalGuardCoins] = useState(0);
  const [showGuardRanking, setShowGuardRanking] = useState(false);
  const [guardsHiddenByPrivacy, setGuardsHiddenByPrivacy] = useState(false);

  useEffect(() => {
    const id = publicId || avatar.publicId || avatar.uid;
    if (!id) return;
    if (hideGuardList && !isSelf) {
      setGuardsHiddenByPrivacy(true);
      setGuardsList([]);
      setTotalGuardCoins(0);
      return;
    }
    let active = true;
    fetch(`/api/users/${encodeURIComponent(id)}/guards?limit=50`, {
      credentials: 'include',
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: {
            ok?: boolean;
            hidden?: boolean;
            hiddenByPrivacy?: boolean;
            totalGuardCoins?: number;
            guards?: Array<{
              rank?: number;
              guardUid?: string;
              uid?: string;
              publicId?: string;
              guardPublicId?: string;
              displayName?: string;
              name?: string;
              guardName?: string;
              photoUrl?: string | null;
              guardPhotoUrl?: string | null;
              equippedFrameId?: string | null;
              vipLevel?: number;
              charmLevel?: number;
              totalCoins?: number;
              giftCount?: number;
            }>;
          } | null
        ) => {
          if (!active || !d) return;
          if ((d.hidden || d.hiddenByPrivacy) && !isSelf) {
            setGuardsHiddenByPrivacy(true);
            setGuardsList([]);
            setTotalGuardCoins(0);
            return;
          }
          setGuardsHiddenByPrivacy(false);
          setTotalGuardCoins(Math.max(0, Number(d.totalGuardCoins ?? 0)));
          const rows = Array.isArray(d.guards) ? d.guards : [];
          const seen = new Set<string>();
          const mapped: GuardRankEntry[] = [];
          for (const g of rows) {
            const gPub = String(g.guardPublicId || g.publicId || g.guardUid || g.uid || '').trim();
            if (!gPub || seen.has(gPub)) continue;
            seen.add(gPub);
            mapped.push({
              rank: Number(g.rank || mapped.length + 1),
              uid: gPub,
              publicId: gPub,
              name: String(g.guardName || g.displayName || g.name || `Player ${gPub}`),
              photoUrl: g.guardPhotoUrl || g.photoUrl || null,
              equippedFrameId: g.equippedFrameId ?? null,
              vipLevel: Math.max(0, Number(g.vipLevel ?? 0)),
              charmLevel: Math.max(0, Number(g.charmLevel ?? 0)),
              totalCoins: Math.max(0, Number(g.totalCoins ?? 0)),
              giftCount: Math.max(0, Number(g.giftCount ?? 0)),
            });
          }
          setGuardsList(mapped);
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [publicId, avatar.publicId, avatar.uid, authToken, hideGuardList, isSelf]);
  const [lightboxMedia, setLightboxMedia] = useState<{
    kind: 'avatar' | 'cover';
    url?: string | null;
    title: string;
  } | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const copyRoomTimerRef = useRef<number | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const stickyMenuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (copyRoomTimerRef.current !== null) window.clearTimeout(copyRoomTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const top =
        scrollMode === 'window'
          ? window.scrollY
          : scrollContainerRef?.current?.scrollTop ?? 0;
      setStickyHeaderVisible(top > 136);
    };
    if (scrollMode === 'window') {
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
      return () => window.removeEventListener('scroll', onScroll);
    }
    const el = scrollContainerRef?.current;
    if (!el) return;
    el.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => el.removeEventListener('scroll', onScroll);
  }, [scrollMode, scrollContainerRef]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inTopMenu = menuContainerRef.current?.contains(target);
      const inStickyMenu = stickyMenuContainerRef.current?.contains(target);
      if (!inTopMenu && !inStickyMenu) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  const charmInfo = getCharmLevelInfo(charm);
  const charmLevel = charmInfo.current.level;
  const hasFrame = Boolean(equippedFrameId || avatar.seatFrameNumber);
  const cpLevelInfo = getCpLevelInfo(cpPartner?.cpCharm ?? 0);
  const cpDays = cpPartner ? computeRealRelationshipDays(cpPartner.since) : null;
  const featuredGift = receivedGiftWall[0] ?? null;
  const resolvedGiftsCount = Math.max(
    Math.max(0, Number(giftsReceived || 0)),
    receivedGiftWall.reduce((sum, g) => sum + Math.max(0, Number(g.totalQty || 0)), 0)
  );
  const resolvedStarsCount = Math.max(0, Number(totalGiftStars || 0));
  const isBlockedRelation =
    friendStatus === 'blocked_by_me' || friendStatus === 'blocked_by_them';
  const showActiveVoiceRoomButton = Boolean(
    !isSelf && activeVoiceRoomId && !isBlockedRelation && onJoinActiveVoiceRoom
  );

  const vipNameStyle: React.CSSProperties =
    vipLevel >= 1
      ? {
          ...getVipNameStyle(vipLevel),
          filter: 'drop-shadow(0 1px 4px rgba(0, 0, 0, 0.5))',
        }
      : {};

  const handleCopyId = () => {
    navigator.clipboard?.writeText(publicId).catch(() => {});
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    setCopiedId(true);
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopiedId(false);
    }, 1800);
  };

  const handleCopyOwnedRoomId = (e: React.MouseEvent, roomCode: string) => {
    e.stopPropagation();
    navigator.clipboard?.writeText(roomCode).catch(() => {});
    if (copyRoomTimerRef.current !== null) window.clearTimeout(copyRoomTimerRef.current);
    setCopiedRoomId(true);
    copyRoomTimerRef.current = window.setTimeout(() => {
      copyRoomTimerRef.current = null;
      setCopiedRoomId(false);
    }, 1800);
  };

  const renderMenuDropdown = () =>
    menuOpen && menuActions.length > 0 ? (
      <div className="absolute top-11 right-0 z-50 w-56 overflow-hidden rounded-2xl border border-purple-400/25 bg-[#17122B]/95 py-1.5 text-slate-100 shadow-[0_18px_40px_rgba(0,0,0,0.6)] backdrop-blur-md">
        {menuActions.map((act) => (
          <button
            key={act.id}
            type="button"
            onClick={() => {
              setMenuOpen(false);
              act.onClick();
            }}
            className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-xs font-semibold transition ${
              act.tone === 'danger'
                ? 'text-rose-400 hover:bg-rose-500/15'
                : act.tone === 'accent'
                  ? 'text-amber-300 hover:bg-amber-400/10'
                  : 'text-slate-100 hover:bg-white/10'
            }`}
          >
            <span className="shrink-0">{act.icon}</span>
            <span className="truncate">{act.label}</span>
          </button>
        ))}
      </div>
    ) : null;

  return (
    <div className="relative min-h-full bg-[#0D111D] text-white">
      {/* Compact Sticky Scroll Header */}
      <div
        className={`sticky top-0 z-40 h-0 overflow-visible transition-opacity duration-200 ${
          stickyHeaderVisible ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-purple-500/20 bg-[#141026]/95 px-3.5 pt-[max(0.6rem,env(safe-area-inset-top))] pb-2.5 backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-purple-400/35 bg-[#1E1838] text-white transition hover:bg-[#2A224C] active:scale-95"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div className="shrink-0 overflow-hidden rounded-full border border-purple-400/30 bg-[#1D1633]">
              <AvatarArt
                avatar={{ ...avatar, equippedFrameId: null, seatFrameNumber: undefined }}
                size={32}
              />
            </div>
            <span
              className="truncate font-display text-sm font-black text-white"
              style={vipNameStyle}
            >
              {displayName}
            </span>
          </div>

          <div ref={stickyMenuContainerRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="More options"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-purple-400/35 bg-[#1E1838] text-white transition hover:bg-[#2A224C] active:scale-95"
            >
              <MoreVertical className="h-4.5 w-4.5" />
            </button>
            {stickyHeaderVisible && renderMenuDropdown()}
          </div>
        </div>
      </div>

      {/* 1. Full-Width Cover Photo */}
      <div
        className="relative h-52 w-full overflow-hidden bg-gradient-to-br from-[#231942] via-[#18122B] to-[#0D111D] sm:h-56"
        onClick={() => {
          if (avatar.coverUrl) {
            setLightboxMedia({
              kind: 'cover',
              url: avatar.coverUrl,
              title: `${displayName}'s Cover Photo`,
            });
          }
        }}
        role={avatar.coverUrl ? 'button' : undefined}
        tabIndex={avatar.coverUrl ? 0 : undefined}
        onKeyDown={(e) => {
          if (avatar.coverUrl && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            setLightboxMedia({
              kind: 'cover',
              url: avatar.coverUrl,
              title: `${displayName}'s Cover Photo`,
            });
          }
        }}
      >
        {avatar.coverUrl ? (
          <img
            src={avatar.coverUrl}
            alt={`${displayName} cover`}
            className="h-full w-full object-cover object-center select-none"
          />
        ) : (
          <div
            aria-hidden="true"
            className="h-full w-full"
            style={{
              background:
                'radial-gradient(circle at 22% 25%, rgba(168,85,247,0.34), transparent 46%), radial-gradient(circle at 80% 30%, rgba(245,158,11,0.22), transparent 48%), linear-gradient(155deg, #21173C 0%, #16132B 52%, #0D111D 100%)',
            }}
          />
        )}

        {heroAnimUrl && (
          <video
            src={heroAnimUrl}
            autoPlay
            loop
            muted
            playsInline
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          />
        )}

        {/* Top & bottom subtle vignettes */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/45 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#19152C]/75 to-transparent" />

        {/* Top-Left Back & Top-Right Three-Dot Buttons */}
        <div
          className="relative z-20 flex items-center justify-between px-3.5 pt-[max(0.85rem,env(safe-area-inset-top))]"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-purple-400/40 bg-black/45 text-white backdrop-blur-md transition hover:bg-black/65 active:scale-95"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div ref={menuContainerRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Profile options"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-purple-400/40 bg-black/45 text-white backdrop-blur-md transition hover:bg-black/65 active:scale-95"
            >
              <MoreVertical className="h-4.5 w-4.5" />
            </button>
            {!stickyHeaderVisible && renderMenuDropdown()}
          </div>
        </div>

        {/* Compact Frosted Rose/Pink CP Banner on Bottom-Right of Cover Photo: Left = Partner Avatar, Right = Equipped Ring */}
        {cpPartner && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenCpDetails?.();
            }}
            aria-label={`View CP bond with ${cpPartner.partnerName}`}
            title={`CP with ${cpPartner.partnerName}`}
            className="absolute right-3 bottom-6 z-20 inline-flex items-center gap-2 rounded-full border border-pink-200/35 bg-gradient-to-r from-[#8C456E]/80 via-[#9E4F7D]/72 to-[#75365B]/85 p-1 pr-2 shadow-[0_6px_18px_rgba(0,0,0,0.45)] backdrop-blur-md transition hover:brightness-110 active:scale-95"
          >
            <div className="h-[30px] w-[30px] aspect-square shrink-0 overflow-hidden rounded-full border-2 border-pink-100/85 shadow-sm">
              <AvatarArt
                avatar={{
                  ...avatar,
                  id: cpPartner.partnerAvatarId || cpPartner.partnerUid,
                  uid: cpPartner.partnerUid,
                  publicId: cpPartner.partnerUid,
                  name: cpPartner.partnerName,
                  photoUrl: cpPartner.partnerPhotoUrl ?? undefined,
                  equippedFrameId: null,
                  seatFrameNumber: undefined,
                }}
                size={30}
              />
            </div>
            <RingSpriteArt
              ringNumber={cpPartner.ringNumber || 1}
              size={30}
              alt={cpPartner.ringName || 'CP Ring'}
            />
          </button>
        )}
      </div>

      {/* Continuous Premium Dark Profile Canvas (#19152C -> #0D111D) */}
      <div
        className={`relative z-10 -mt-4 rounded-t-[26px] border-t border-purple-500/35 bg-gradient-to-b from-[#19152C] via-[#131225] to-[#0D111D] px-4 ${
          bottomBarMode === 'sticky' ? 'pb-24' : 'pb-6'
        }`}
      >
        {/* 2. Overlapping Profile Picture + Equipped Frame (Left) & Top-Right Presence Status */}
        <div className="flex items-start justify-between gap-3">
          <button
            type="button"
            onClick={() =>
              setLightboxMedia({
                kind: 'avatar',
                url: avatar.photoUrl ?? null,
                title: displayName,
              })
            }
            aria-label={`View ${displayName}'s profile photo`}
            className={`relative -mt-12 shrink-0 overflow-visible rounded-full transition-transform hover:scale-[1.02] active:scale-95 ${
              hasFrame ? 'ml-1' : ''
            }`}
          >
            <div
              className={
                hasFrame
                  ? 'relative overflow-visible'
                  : 'rounded-full border-[3.5px] border-[#19152C] bg-[#19152C] shadow-lg'
              }
            >
              <AvatarArt
                avatar={avatar}
                size={90}
                frameId={equippedFrameId ?? undefined}
                frameImageUrl={frameImageUrl ?? undefined}
                seatFrameNumber={avatar.seatFrameNumber}
              />
            </div>
          </button>

          {/* Top-Right Live Presence Status (single source — never duplicated below name) */}
          <div className="mt-2.5 flex shrink-0 items-center justify-end">
            {activeVoiceRoomId ? (
              <button
                type="button"
                onClick={() => onJoinActiveVoiceRoom?.(activeVoiceRoomId)}
                className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/40 bg-violet-500/20 px-2.5 py-1 text-[11px] font-bold text-violet-200 transition hover:bg-violet-500/30 active:scale-95"
                title={activeVoiceRoomTitle ? `Join ${activeVoiceRoomTitle}` : 'Join Voice Room'}
              >
                <Headphones className="h-3 w-3 text-violet-300" />
                <span>In Voice Room</span>
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              </button>
            ) : activeGameActivity ? (
              <button
                type="button"
                onClick={() => onJoinActiveGame?.(activeGameActivity)}
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-200 transition hover:bg-amber-500/30 active:scale-95"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                <span>In Game{activeGameActivity.label ? ` · ${activeGameActivity.label}` : ''}</span>
              </button>
            ) : (
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                  isOnline ? 'text-emerald-400' : 'text-slate-400'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    isOnline ? 'bg-emerald-400' : 'bg-slate-500'
                  }`}
                />
                <span>{isOnline ? 'Online' : lastSeenLabel || 'Offline'}</span>
              </span>
            )}
          </div>
        </div>

        {/* Yellow Ban Status Banner (Exact text for permanent ban) */}
        {isBanned && (
          <div
            role="alert"
            className="mt-2.5 rounded-xl border border-yellow-500/70 bg-yellow-400 px-3.5 py-2 text-center text-xs font-black text-slate-950 shadow-sm"
          >
            {isPermanentBan || !banExpiresAt ? (
              <span>This user has been banned 🚫</span>
            ) : (
              <span>
                This user has been temporarily banned 🚫 · Until{' '}
                {new Date(banExpiresAt).toLocaleString()}
              </span>
            )}
            {banMessage ? (
              <div className="mt-0.5 text-[10.5px] font-bold text-slate-900/85">
                {banMessage}
              </div>
            ) : null}
          </div>
        )}

        {/* 3. Username + Inline VIP Badge Immediately Right (Never Below) */}
        <div className="mt-2">
          <div className="flex min-w-0 flex-nowrap items-center gap-2">
            <h1
              className="min-w-0 truncate font-display text-[22px] leading-tight font-black tracking-tight text-white"
              style={vipNameStyle}
            >
              {displayName}
            </h1>
            {vipLevel >= 1 && (
              <div className="shrink-0">
                <ProfileVipGoldPill level={vipLevel} onClick={onOpenVipModal} />
              </div>
            )}
            {hasNickname && originalName && (
              <span className="hidden shrink-0 text-xs font-semibold text-purple-200/55 sm:inline">({originalName})</span>
            )}
          </div>

          {/* 4. Compact Metadata Row (Presence moved to top-right) */}
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            {/* Compact Gender Icon */}
            <span
              title={avatar.gender || 'Male'}
              className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full border px-1.5 text-xs font-black ${
                avatar.gender === 'Female'
                  ? 'border-pink-400/35 bg-pink-500/15 text-pink-300'
                  : avatar.gender === 'Other'
                    ? 'border-violet-400/35 bg-violet-500/15 text-violet-300'
                    : 'border-sky-400/35 bg-sky-500/15 text-sky-300'
              }`}
            >
              <span>{getGenderSymbol(avatar.gender)}</span>
            </span>

            {isSelf && avatar.age ? (
              <span className="text-xs font-bold text-slate-300">{avatar.age}</span>
            ) : null}

            {/* Actual Charm Badge & Points */}
            <ProfileCrownCharmPill
              level={charmLevel}
              pointsLabel={formatCompactNumber(charm)}
              onClick={onOpenCharmModal}
              title={
                charmLevel >= 1
                  ? `Charm Lv.${charmLevel} · ${charm.toLocaleString()} Charm Points`
                  : `${charm.toLocaleString()} Charm Points`
              }
            />

            {/* Staff / Official Badge */}
            <StaffRoleBadge
              role={avatar.accountRole}
              isOfficialAdmin={avatar.isOfficialAdmin}
              size="xs"
            />

            {/* Equipped Active Non-Expired Special Titles ONLY */}
            <UserTitlesStrip
              titles={specialTitles ?? avatar.customTitles}
              fallbackTitle={specialTitle ?? avatar.customTitle}
              size={24}
            />

            {/* VIP 20 Personal Custom Title */}
            {avatar.customVipTitle?.text && (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-black tracking-wide shadow ${getVipCustomTitleStyleClasses(
                  avatar.customVipTitle.style
                )}`}
                style={{ color: avatar.customVipTitle.color || '#FBBF24' }}
              >
                <Crown className="h-3 w-3 shrink-0" />
                <span>{avatar.customVipTitle.text}</span>
              </span>
            )}
          </div>

          {/* 5. User ID + Copy + Country */}
          <div className="mt-2 flex flex-wrap items-center gap-2.5 text-xs text-slate-300">
            <button
              type="button"
              onClick={handleCopyId}
              className="inline-flex items-center gap-1.5 py-0.5 font-mono-tabular text-[12.5px] font-bold text-slate-200 transition hover:text-amber-300 active:scale-95"
            >
              <span className="text-purple-300/70">·</span>
              <span>ID {publicId}</span>
              {copiedId ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-slate-400" />
              )}
            </button>
            {avatar.country && (
              <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-slate-400">
                <MapPin className="h-3 w-3 text-amber-400" />
                <span>{getCountryFlag(avatar.country)}</span>
                <span>{avatar.country}</span>
              </span>
            )}
          </div>
        </div>

        {noticeBanner && (
          <div className="mt-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-3.5 py-2 text-xs font-semibold text-amber-200">
            {noticeBanner}
          </div>
        )}

        {/* 6. Moments (Direct on Dark Canvas) */}
        <section className="mt-4">
          <button
            type="button"
            onClick={onOpenMoments}
            className="flex w-full items-center justify-between text-left transition hover:opacity-90"
          >
            <div className="flex items-center gap-1.5">
              <h2 className="text-[15.5px] font-extrabold tracking-tight text-white">
                Moments
                {momentsCount > 0 && (
                  <span className="ml-1 font-mono-tabular text-xs font-bold text-purple-200/60">
                    ({momentsCount})
                  </span>
                )}
              </h2>
            </div>
            <ChevronRight className="h-4.5 w-4.5 text-slate-400" />
          </button>

          {moments.length > 0 ? (
            <div className="mt-2.5 grid grid-cols-4 gap-2 sm:grid-cols-5">
              {moments.slice(0, 4).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={onOpenMoments}
                  className="relative aspect-square overflow-hidden rounded-xl border border-purple-400/20 bg-[#1B1533] transition hover:opacity-90 active:scale-[0.98]"
                >
                  {m.mediaUrl && m.mediaType !== 'video' ? (
                    <img
                      src={m.mediaUrl}
                      alt={m.caption || 'Moment'}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  ) : m.mediaUrl && m.mediaType === 'video' ? (
                    <video
                      src={m.mediaUrl}
                      muted
                      playsInline
                      preload="metadata"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#231942] to-[#17122B] p-1.5 text-center text-[10px] font-semibold text-purple-100">
                      <span className="line-clamp-3">{m.caption || 'Moment'}</span>
                    </div>
                  )}
                </button>
              ))}
            </div>
          ) : (
            <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-slate-400">
              <ImageIcon className="h-3.5 w-3.5 text-purple-300/50" />
              <span>No moments yet.</span>
            </p>
          )}
        </section>

        {/* 7. Gift Wall (Heading Above Dark-Purple Gradient Card) */}
        <section className="mt-4">
          <button
            type="button"
            onClick={onOpenGiftWall}
            className="mb-2 flex w-full items-center justify-between text-left transition hover:opacity-90"
          >
            <h2 className="text-[15.5px] font-extrabold tracking-tight text-white">Gift Wall</h2>
            <ChevronRight className="h-4.5 w-4.5 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={onOpenGiftWall}
            className="flex w-full items-center justify-between gap-2 rounded-2xl border border-purple-400/20 bg-gradient-to-r from-[#17122C] via-[#261A44] to-[#17122C] px-3.5 py-2.5 text-left transition hover:border-purple-400/35 active:scale-[0.99]"
          >
            {/* Left: Golden-Rimmed Featured Gift */}
            <div className="flex items-center">
              <div className="relative flex h-14 w-20 shrink-0 items-center justify-center rounded-xl border border-amber-400/65 bg-gradient-to-br from-[#2B1F3F] via-[#211734] to-[#151026] p-1.5">
                {featuredGift ? (
                  featuredGift.artworkUrl ? (
                    <img
                      src={featuredGift.artworkUrl}
                      alt={featuredGift.giftName}
                      loading="lazy"
                      decoding="async"
                      className="h-10 w-14 object-contain"
                    />
                  ) : (
                    <GiftArtwork giftId={featuredGift.giftId} size={40} />
                  )
                ) : (
                  <Gift className="h-6 w-6 text-amber-400" />
                )}
                {featuredGift && (
                  <span className="absolute right-1.5 bottom-0.5 font-mono-tabular text-[11px] font-black text-amber-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                    ×{formatCompactNumber(featuredGift.totalQty)}
                  </span>
                )}
              </div>
            </div>

            <div className="h-10 w-px shrink-0 bg-purple-300/15" />

            {/* Center: Total Gifts */}
            <div className="flex flex-1 flex-col items-center justify-center">
              <span className="font-mono-tabular text-lg leading-tight font-black text-white">
                {formatCompactNumber(resolvedGiftsCount)}
              </span>
              <span className="mt-1 inline-flex min-w-[54px] items-center justify-center rounded-full bg-purple-300/20 px-2.5 py-0.5 text-[10.5px] font-bold text-purple-100">
                Gift
              </span>
            </div>

            <div className="h-10 w-px shrink-0 bg-purple-300/15" />

            {/* Right: Total Stars */}
            <div className="flex flex-1 flex-col items-center justify-center">
              <span className="font-mono-tabular text-lg leading-tight font-black text-white">
                {formatCompactNumber(resolvedStarsCount)}
              </span>
              <span className="mt-1 inline-flex min-w-[54px] items-center justify-center rounded-full bg-purple-300/20 px-2.5 py-0.5 text-[10.5px] font-bold text-purple-100">
                Star
              </span>
            </div>
          </button>
        </section>

        {/* 8. CP Section (Directly Below Gift Wall, No Outer Card) */}
        <section className="mt-4">
          <button
            type="button"
            onClick={cpPartner ? onOpenCpDetails : isSelf ? onOpenCpPropose : undefined}
            className={`flex w-full items-center justify-between text-left ${
              cpPartner || (isSelf && onOpenCpPropose) ? 'cursor-pointer hover:opacity-90' : 'cursor-default'
            }`}
          >
            <h2 className="text-[15.5px] font-extrabold tracking-tight text-white">CP</h2>
            <ChevronRight className="h-4.5 w-4.5 text-slate-400" />
          </button>

          {cpPartner ? (
            <div
              role="button"
              tabIndex={0}
              onClick={onOpenCpDetails}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenCpDetails?.();
                }
              }}
              className="mt-2 flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-pink-400/25 bg-gradient-to-r from-[#231538] via-[#2B173B] to-[#1A132F] px-3.5 py-2.5 transition hover:border-pink-400/45"
            >
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onInspectUserById?.(cpPartner.partnerUid);
                  }}
                  title={`View ${cpPartner.partnerName}'s profile`}
                  className="shrink-0 rounded-full border-2 border-pink-300/70 transition-transform hover:scale-105"
                >
                  <AvatarArt
                    avatar={{
                      ...avatar,
                      id: cpPartner.partnerAvatarId || cpPartner.partnerUid,
                      uid: cpPartner.partnerUid,
                      publicId: cpPartner.partnerUid,
                      name: cpPartner.partnerName,
                      photoUrl: cpPartner.partnerPhotoUrl ?? undefined,
                      equippedFrameId: null,
                      seatFrameNumber: undefined,
                    }}
                    size={44}
                  />
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Heart className="h-3.5 w-3.5 shrink-0 fill-pink-500 text-pink-500" />
                    <span className="truncate text-sm font-extrabold text-white">
                      {cpPartner.partnerName}
                    </span>
                    <span className="rounded-full bg-gradient-to-r from-pink-500 to-rose-500 px-1.5 py-0.5 font-mono-tabular text-[9px] font-black text-white">
                      Lv.{cpLevelInfo.level}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-purple-200/75">
                    <span className="truncate">{cpPartner.ringName}</span>
                    {cpDays !== null && (
                      <>
                        <span>·</span>
                        <span className="font-mono-tabular text-pink-300">{cpDays} Days</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <RingSpriteArt
                  ringNumber={cpPartner.ringNumber}
                  size={42}
                  alt={cpPartner.ringName}
                />
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </div>
            </div>
          ) : (
            <div className="mt-1.5 flex items-center justify-between gap-3">
              <p className="min-w-0 truncate text-xs font-medium text-slate-300">
                {displayName} doesn&apos;t have a CP yet.
              </p>
              {onOpenCpPropose && !isBlockedRelation && (
                <button
                  type="button"
                  onClick={onOpenCpPropose}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FF5FA2] to-[#EC4899] px-4 py-1.5 text-xs font-extrabold text-white transition hover:brightness-110 active:scale-95"
                >
                  <RingSpriteArt ringNumber={1} size={16} alt="Ring" />
                  <span>{isSelf ? 'Find CP' : 'Propose'}</span>
                </button>
              )}
            </div>
          )}
        </section>

        {/* 9. BFF & Relationship Tags */}
        <section className="mt-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-[15.5px] font-extrabold tracking-tight text-white">BFF</h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#362259] px-2.5 py-0.5 font-mono-tabular text-[11px] font-bold text-pink-200">
                <Heart className="h-3 w-3 fill-pink-500 text-pink-500" />
                <span>{relationshipTags.length}</span>
              </span>
            </div>
            {onOpenBffSection && (
              <button
                type="button"
                onClick={onOpenBffSection}
                aria-label="View BFF relationships"
                className="text-slate-400 transition hover:text-white"
              >
                <ChevronRight className="h-4.5 w-4.5" />
              </button>
            )}
          </div>

          {relationshipTags.length > 0 ? (
            <div className="mt-2.5 flex gap-2.5 overflow-x-auto pb-1">
              {relationshipTags.map((rel) => {
                const def = getRelationshipTagDef(rel.tagType);
                const lvlInfo =
                  typeof rel.charmScore === 'number'
                    ? getRelationshipTagLevelInfo(rel.charmScore)
                    : { level: Math.max(1, Number(rel.level || 1)) };
                const theme = getBffCardTheme(rel.tagType);
                const displayType =
                  String(rel.tagType || '').toLowerCase() === 'confident'
                    ? 'Guardian'
                    : def.label;

                return (
                  <div
                    key={rel.id || `${rel.tagType}-${rel.partnerUid}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectRelTag?.(rel)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectRelTag?.(rel);
                      }
                    }}
                    className={`relative flex w-[114px] shrink-0 cursor-pointer flex-col items-center justify-between overflow-hidden rounded-2xl border bg-gradient-to-b pt-0 pb-0 text-center transition-transform hover:scale-[1.02] ${theme.card}`}
                  >
                    {/* Top Colored Ribbon Header */}
                    <div
                      className={`w-full rounded-b-xl bg-gradient-to-r px-2 py-1 text-[11px] font-black tracking-tight shadow-xs ${theme.topRibbon}`}
                    >
                      <span className="block truncate">{displayType}</span>
                    </div>

                    {/* Center: Original HD Tag Graphic on 3D Pedestal */}
                    <div className="mt-2 flex flex-col items-center px-2">
                      <div className="relative z-10">
                        <RelationshipTagSpriteArt
                          tagType={rel.tagType}
                          level={lvlInfo.level}
                          size={42}
                        />
                      </div>
                      <div
                        aria-hidden="true"
                        className={`-mt-2 h-3 w-16 rounded-full border shadow-[0_4px_10px_rgba(15,23,42,0.32)] ${theme.pedestal}`}
                      />
                    </div>

                    {/* Partner Avatar + Name */}
                    <div className="-mt-1.5 flex w-full flex-col items-center px-2 pb-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onInspectUserById?.(rel.partnerUid);
                        }}
                        title={`View ${rel.partnerName || rel.partnerUid}'s profile`}
                        className="relative z-10 rounded-full border-2 border-amber-200 bg-[#1B142F] shadow-sm transition-transform hover:scale-110"
                      >
                        <AvatarArt
                          avatar={{
                            ...avatar,
                            uid: rel.partnerUid,
                            publicId: rel.partnerUid,
                            name: rel.partnerName || rel.partnerUid,
                            photoUrl: rel.partnerPhotoUrl ?? undefined,
                            equippedFrameId: null,
                            seatFrameNumber: undefined,
                          }}
                          size={32}
                        />
                      </button>
                      <span className="mt-1 max-w-full truncate text-[10px] font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">
                        {rel.partnerName || rel.partnerUid}
                      </span>
                    </div>

                    {/* Bottom Actual Level Strip */}
                    <div
                      className={`flex w-full items-center justify-center gap-1 py-1 font-mono-tabular text-[10.5px] font-black ${theme.bottomStrip}`}
                    >
                      <Gem className={`h-3 w-3 ${theme.gemColor}`} />
                      <span>Lv.{lvlInfo.level}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="mt-1.5 text-xs text-slate-400">No active BFF tags yet.</p>
          )}
        </section>

        {/* 10. Signature (Directly Below BFF, Compact Dark-Purple Card) */}
        <section className="mt-4">
          <div className="mb-1.5 flex items-center justify-between">
            <h2 className="text-[15.5px] font-extrabold tracking-tight text-white">Signature</h2>
            {isSelf && (
              <button
                type="button"
                onClick={onOpenEditProfile}
                aria-label="Edit signature"
                className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 transition hover:text-amber-200"
              >
                <Edit3 className="h-3 w-3" />
                <span>Edit</span>
              </button>
            )}
          </div>

          <div
            onClick={isSelf ? onOpenEditProfile : undefined}
            role={isSelf ? 'button' : undefined}
            tabIndex={isSelf ? 0 : undefined}
            onKeyDown={(e) => {
              if (isSelf && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                onOpenEditProfile?.();
              }
            }}
            className={`relative flex items-center justify-between gap-3 overflow-hidden rounded-2xl border border-purple-400/20 bg-gradient-to-r from-[#24173D] via-[#1C1633] to-[#17122B] px-3.5 py-3 ${
              isSelf ? 'cursor-pointer transition hover:border-purple-400/40' : ''
            }`}
          >
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <span
                aria-hidden="true"
                className="-mt-1 shrink-0 font-serif text-2xl leading-none font-black text-amber-400"
              >
                &ldquo;
              </span>
              <p className="min-w-0 flex-1 text-[13px] leading-relaxed break-words whitespace-pre-wrap text-slate-100">
                {avatar.bio?.trim() ? avatar.bio : 'No signature yet.'}
              </p>
            </div>

            <div className="flex shrink-0 flex-col items-end justify-center opacity-85" aria-hidden="true">
              <Feather className="h-6 w-6 text-amber-300 drop-shadow-[0_2px_6px_rgba(251,191,36,0.35)]" />
              <span className="-mt-0.5 h-[2px] w-7 rounded-full bg-gradient-to-r from-transparent via-amber-400 to-amber-200" />
            </div>
          </div>
        </section>

        {/* 11. Voice Room (Owned Voice Room Only, Seamless on Dark Canvas) */}
        <section className="mt-4">
          <button
            type="button"
            onClick={() => ownedRoom && onJoinRoom?.(ownedRoom.roomId)}
            disabled={!ownedRoom}
            className={`mb-2 flex w-full items-center justify-between text-left ${
              ownedRoom ? 'cursor-pointer hover:opacity-90' : 'cursor-default'
            }`}
          >
            <h2 className="text-[15.5px] font-extrabold tracking-tight text-white">Voice Room</h2>
            <ChevronRight className="h-4.5 w-4.5 text-slate-400" />
          </button>

          {ownedRoom ? (
            <div
              role="button"
              tabIndex={0}
              onClick={() => onJoinRoom?.(ownedRoom.roomId)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onJoinRoom?.(ownedRoom.roomId);
                }
              }}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-xl py-1 transition hover:bg-white/[0.03] active:scale-[0.99]"
            >
              <div className="flex min-w-0 items-center gap-3">
                {ownedRoom.dpUrl ? (
                  <img
                    src={ownedRoom.dpUrl}
                    alt={ownedRoom.title}
                    loading="lazy"
                    decoding="async"
                    className="h-14 w-14 shrink-0 rounded-2xl border border-purple-400/25 object-cover"
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-amber-400/35 bg-gradient-to-br from-[#2B1F43] to-[#17122B] font-display text-sm font-black text-amber-300">
                    {ownedRoom.title.slice(0, 2).toUpperCase()}
                  </div>
                )}

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[14.5px] font-extrabold text-white">
                      {ownedRoom.title}
                    </span>
                    {ownedRoom.isLocked && (
                      <Lock className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    )}
                    {ownedRoom.online && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                        <Radio className="h-2.5 w-2.5" />
                        <span>Live {ownedRoom.liveParticipantsCount}</span>
                      </span>
                    )}
                  </div>

                  <div className="mt-1 flex items-center gap-1.5 font-mono-tabular text-xs text-slate-300">
                    <span>ID: {ownedRoom.roomCode}</span>
                    <button
                      type="button"
                      onClick={(e) => handleCopyOwnedRoomId(e, ownedRoom.roomCode)}
                      aria-label={`Copy room ID ${ownedRoom.roomCode}`}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-300 transition hover:bg-white/10 hover:text-amber-300"
                    >
                      {copiedRoomId ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-400">No voice room owned yet.</p>
          )}
        </section>

        {/* 11. GUARD Strip (Reference Design: Top 3 Gold/Silver/Bronze Rings + VIEW ALL >) */}
        <section className="mt-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold tracking-[0.14em] text-slate-300 uppercase">
              GUARD
            </h2>
            {!guardsHiddenByPrivacy && guardsList.length > 0 && (
              <button
                type="button"
                onClick={() => setShowGuardRanking(true)}
                className="inline-flex items-center gap-0.5 text-[11px] font-extrabold tracking-[0.08em] text-slate-200 uppercase transition hover:text-amber-300"
              >
                <span>VIEW ALL</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {guardsHiddenByPrivacy ? (
            <div className="mt-2.5 flex items-center gap-2 rounded-2xl border border-white/10 bg-[#17122B] px-3.5 py-2.5 text-xs text-slate-400">
              <Lock className="h-3.5 w-3.5 text-purple-300" />
              <span>Guard list is hidden by privacy settings.</span>
            </div>
          ) : guardsList.length === 0 ? (
            <p className="mt-2 text-xs text-slate-400">No guards yet.</p>
          ) : (
            <div className="mt-3 flex items-start gap-5 overflow-x-auto pb-1">
              {guardsList.slice(0, 3).map((g, idx) => {
                const rank = idx + 1;
                const ringStyle =
                  rank === 1
                    ? 'border-[#E8C55A]'
                    : rank === 2
                      ? 'border-[#CBD5E1]'
                      : 'border-[#C78A62]';
                return (
                  <button
                    key={g.publicId}
                    type="button"
                    onClick={() => onInspectUserById?.(g.publicId)}
                    className="group flex w-[76px] shrink-0 flex-col items-center text-center transition active:scale-95"
                  >
                    <div className="relative flex items-center justify-center">
                      <div
                        className={`h-[64px] w-[64px] overflow-hidden rounded-full border-[3px] bg-[#181326] shadow-md ${ringStyle}`}
                      >
                        {g.photoUrl ? (
                          <img
                            src={g.photoUrl}
                            alt={g.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-sm font-black text-slate-200">
                            {g.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <span className="absolute -bottom-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-white/25 bg-[#1B1726] text-[10px] font-black text-white shadow">
                        {rank}
                      </span>
                    </div>
                    <div className="mt-2.5 flex w-full items-center justify-center gap-0.5 px-0.5">
                      <span className="truncate text-[11.5px] font-bold text-slate-100">
                        {g.name}
                      </span>
                      {g.vipLevel >= 1 && <VipBadgeArt level={g.vipLevel} size={14} />}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* 12. Fixed / Inline Dark Frosted Bottom Action Bar */}
      <div
        className={
          bottomBarMode === 'sticky'
            ? 'sticky right-0 bottom-0 left-0 z-30 border-t border-purple-500/20 bg-[#0D111D]/95 px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md'
            : 'border-t border-purple-500/20 bg-[#0D111D] px-4 pt-3 pb-24'
        }
      >
        {!isSelf && friendStatus === 'pending_incoming' && onDeclineFriendRequest && (
          <div className="mb-2 flex items-center justify-between text-[11px] text-slate-300">
            <span>Incoming friend request from {displayName}</span>
            <button
              type="button"
              onClick={onDeclineFriendRequest}
              className="inline-flex items-center gap-1 font-bold text-rose-400 hover:underline"
            >
              <UserMinus className="h-3 w-3" />
              <span>Decline</span>
            </button>
          </div>
        )}

        {isSelf ? (
          <button
            type="button"
            onClick={onOpenEditProfile}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#F59E0B] via-[#FBBF24] to-[#FACC15] px-6 text-sm font-black text-[#2A1700] transition hover:brightness-105 active:scale-[0.99]"
          >
            <Edit3 className="h-4 w-4" />
            <span>Edit Profile</span>
          </button>
        ) : (
          <div className="flex items-center gap-2.5">
            {/* 1. Primary Friend Action Pill */}
            {friendStatus === 'friends' ? (
              <button
                type="button"
                onClick={onUnfriendUser}
                title="Remove friend"
                className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full border border-amber-400/55 bg-gradient-to-r from-[#2D2212] via-[#3A2B14] to-[#2D2212] px-4 text-xs font-extrabold text-amber-200 transition hover:brightness-110 active:scale-[0.99]"
              >
                <UserCheck className="h-4 w-4 text-emerald-400" />
                <span>Friends</span>
              </button>
            ) : friendStatus === 'pending_outgoing' ? (
              <button
                type="button"
                onClick={onCancelFriendRequest}
                className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full border border-amber-400/45 bg-amber-500/15 px-4 text-xs font-extrabold text-amber-200 transition hover:bg-amber-500/25 active:scale-[0.99]"
              >
                <Clock className="h-4 w-4" />
                <span>Pending</span>
              </button>
            ) : friendStatus === 'pending_incoming' ? (
              <button
                type="button"
                onClick={onAcceptFriendRequest}
                className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#F59E0B] via-[#FBBF24] to-[#FACC15] px-4 text-xs font-black text-[#2A1700] transition hover:brightness-105 active:scale-[0.99]"
              >
                <Check className="h-4 w-4" />
                <span>Accept</span>
              </button>
            ) : friendStatus === 'blocked_by_me' ? (
              <button
                type="button"
                onClick={onUnblockUser}
                className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full border border-rose-400/45 bg-rose-500/15 px-4 text-xs font-extrabold text-rose-300 transition hover:bg-rose-500/25 active:scale-[0.99]"
              >
                <Ban className="h-4 w-4" />
                <span>Unblock</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={friendStatus === 'blocked_by_them'}
                onClick={onAddFriend}
                className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#F59E0B] via-[#FBBF24] to-[#FACC15] px-4 text-xs font-black text-[#2A1700] transition hover:brightness-105 active:scale-[0.99] disabled:opacity-45"
              >
                <UserPlus className="h-4 w-4" />
                <span>{friendStatus === 'blocked_by_them' ? 'Unavailable' : 'Add friend'}</span>
              </button>
            )}

            {/* 2. Conditional Live 'In Voice Room' Pill (ONLY when actually inside an active voice room) */}
            {showActiveVoiceRoomButton && activeVoiceRoomId && (
              <button
                type="button"
                onClick={() => onJoinActiveVoiceRoom?.(activeVoiceRoomId)}
                className="flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-full border border-purple-400/55 bg-[#1B1333] px-3.5 text-xs font-bold text-white transition hover:border-purple-300 hover:bg-[#241A42] active:scale-[0.98]"
              >
                <Headphones className="h-4 w-4 text-purple-200" />
                <span>In Voice Room</span>
                <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]" />
              </button>
            )}

            {/* 3. Circular Golden-Rimmed Gift Button */}
            <button
              type="button"
              disabled={isBlockedRelation}
              onClick={onOpenGiftPicker}
              aria-label={`Send gift to ${displayName}`}
              title={`Send gift to ${displayName}`}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-amber-400/80 bg-[#211916] text-amber-300 transition hover:bg-[#2F231D] active:scale-95 disabled:opacity-40"
            >
              <Gift className="h-4.5 w-4.5" />
            </button>
          </div>
        )}
      </div>

      {/* Full-Size Profile Picture / Cover Lightbox Modal */}
      {lightboxMedia && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxMedia(null)}
          className="fixed inset-0 z-[120] flex flex-col items-center justify-center bg-black/90 p-5 backdrop-blur-sm"
        >
          <button
            type="button"
            onClick={() => setLightboxMedia(null)}
            aria-label="Close photo preview"
            className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>

          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[82vh] max-w-md flex-col items-center gap-3"
          >
            {lightboxMedia.url ? (
              <img
                src={lightboxMedia.url}
                alt={lightboxMedia.title}
                className={`max-h-[75vh] max-w-full shadow-2xl ${
                  lightboxMedia.kind === 'avatar'
                    ? 'rounded-3xl object-contain'
                    : 'rounded-2xl object-contain'
                }`}
              />
            ) : (
              <div className="rounded-3xl bg-[#17122B] p-6 shadow-2xl">
                <AvatarArt
                  avatar={{ ...avatar, equippedFrameId: null, seatFrameNumber: undefined }}
                  size={200}
                />
              </div>
            )}
            <div className="text-center text-xs font-bold text-white/85">
              {lightboxMedia.title}
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Guard Ranking View */}
      {showGuardRanking && (
        <GuardRankingView
          isOpen={showGuardRanking}
          targetAvatar={avatar}
          totalGuardCoins={totalGuardCoins}
          guards={guardsList}
          canManageGuards={isSelf}
          onClose={() => setShowGuardRanking(false)}
          onInspectUserById={onInspectUserById}
          onRemoveGuard={
            authToken
              ? async (guardUid, ownerUid) => {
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
                  setGuardsList((prev) =>
                    prev
                      .filter((g) => g.publicId !== guardUid && g.uid !== guardUid)
                      .map((g, i) => ({ ...g, rank: i + 1 }))
                  );
                }
              : undefined
          }
        />
      )}
    </div>
  );
};
