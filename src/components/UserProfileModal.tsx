import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  Ban,
  Copy,
  Edit3,
  Flag,
  Gift,
  Heart,
  Image,
  MessageCircle,
  Send,
  Share2,
  ShieldAlert,
  ShieldOff,
  Sparkles,
  Upload,
  UserMinus,
  X,
} from 'lucide-react';
import {
  SHOP_ITEMS,
  getCharmLevelInfo,
  getCpLevelInfo,
  getRelationshipTagLevelInfo,
} from '../data/zayroData';
import { GiftArtwork } from '../graphics/GiftArtwork';
import {
  CharmBadgeArt,
  RingSpriteArt,
} from '../graphics/SpriteArtwork';
import type {
  AvatarConfig,
  FriendRecord,
  PublicUserProfile,
  ShopItem,
  VirtualGift,
} from '../types';
import { uploadImageAsset } from '../utils/mediaUpload';
import { formatCompactNumber } from '../utils/numberFormat';
import { GiftWallModalView } from './GiftWallModalView';
import { ReportModal } from './ReportModal';
import {
  RelationshipDetailsModal,
  type RelationshipDetailsTarget,
} from './RelationshipDetailsModal';
import { ShareMomentModal, type ShareableMomentPayload } from './ShareMomentModal';
import { UserProfileView, type ProfileMenuAction } from './UserProfileView';

const CoupleHomeModal = lazy(() =>
  import('./CoupleHomeModal').then((m) => ({ default: m.CoupleHomeModal }))
);

interface UserProfileModalProps {
  profile: PublicUserProfile | null;
  authToken?: string | null;
  currentUserUid?: string;
  ownedItemIds?: string[];
  ringCpRemainingById?: Record<string, number>;
  equippedRingId?: string;
  shopItems?: ShopItem[];
  onEquipRing?: (item: ShopItem) => void;
  onOpenRingShop?: () => void;
  onClose: () => void;
  onInspectUser?: (profile: PublicUserProfile) => void;
  onInspectUserById?: (uid: string) => void;
  onJoinRoom?: (roomId: string) => void;
  onOpenVipModal?: () => void;
  onAddFriend?: (uid: string) => void;
  onCancelFriendRequest?: (uid: string) => void;
  onAcceptFriendRequest?: (uid: string) => void;
  onDeclineFriendRequest?: (uid: string) => void;
  onUnfriendUser?: (uid: string) => void;
  onBlockUser?: (uid: string) => void;
  onUnblockUser?: (uid: string) => void;
  onMessageUser?: (uid: string, name: string) => void;
  nicknamesByUid?: Record<string, string>;
  onSetNickname?: (targetUid: string, nickname: string) => Promise<void> | void;
  onRemoveGuardRelationship?: (guardUid: string, ownerUid: string) => Promise<void> | void;
  onProposeCp?: (
    toUid: string,
    toName: string,
    toAvatarId: string,
    ringNumber: number,
    ringName: string
  ) => void;
  friends?: FriendRecord[];
  gifts?: VirtualGift[];
  coins?: number;
  onSendGift?: (
    gift: VirtualGift,
    recipientName: string,
    quantity?: number,
    recipientUid?: string,
    customMessage?: string,
    opts?: { dmPeerUid?: string }
  ) => void;
  onEditSelfProfile?: () => void;
  onToggleLikeMoment?: (momentId: string) => void;
  onNotify?: (message: string) => void;
}

function formatLastSeen(lastSeenAt?: string | null): string {
  if (!lastSeenAt) return 'Offline';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(lastSeenAt).getTime()) / 1000));
  if (!Number.isFinite(diffSec)) return 'Offline';
  if (diffSec < 60) return 'Last seen just now';
  if (diffSec < 3600) return `Last seen ${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `Last seen ${Math.floor(diffSec / 3600)}h ago`;
  return `Last seen ${Math.floor(diffSec / 86400)}d ago`;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  profile,
  authToken = null,
  currentUserUid,
  ownedItemIds = [],
  ringCpRemainingById,
  equippedRingId,
  shopItems = SHOP_ITEMS,
  onEquipRing,
  onOpenRingShop,
  onClose,
  onInspectUser,
  onInspectUserById,
  onJoinRoom,
  onOpenVipModal,
  onAddFriend,
  onCancelFriendRequest,
  onAcceptFriendRequest,
  onDeclineFriendRequest,
  onUnfriendUser,
  onBlockUser,
  onUnblockUser,
  onMessageUser,
  nicknamesByUid = {},
  onSetNickname,
  onRemoveGuardRelationship,
  onProposeCp,
  friends = [],
  gifts = [],
  coins = 0,
  onSendGift,
  onEditSelfProfile,
  onToggleLikeMoment,
  onNotify,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [selectedRelDetails, setSelectedRelDetails] = useState<RelationshipDetailsTarget | null>(null);
  const [showRingCollection, setShowRingCollection] = useState(false);
  const [showRingPicker, setShowRingPicker] = useState(false);
  const [showCharmModal, setShowCharmModal] = useState(false);
  const [showMomentsModal, setShowMomentsModal] = useState(false);
  const [showGiftWallModal, setShowGiftWallModal] = useState(false);
  const [showGiftPickerModal, setShowGiftPickerModal] = useState(false);
  const [giftCategory, setGiftCategory] = useState<'gift' | 'ring' | 'lucky' | 'package' | 'vip'>('gift');
  const [selectedGiftId, setSelectedGiftId] = useState<string>('');
  const [giftQty, setGiftQty] = useState<number>(1);
  const [giftModalMsg, setGiftModalMsg] = useState('');
  const [showNicknameModal, setShowNicknameModal] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState('');
  const [nicknameSaving, setNicknameSaving] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [shareMomentTarget, setShareMomentTarget] = useState<ShareableMomentPayload | null>(null);
  const [momentLikesState, setMomentLikesState] = useState<Record<string, { liked: boolean; count: number }>>({});
  const [openCommentMomentId, setOpenCommentMomentId] = useState<string | null>(null);
  const [commentsByMoment, setCommentsByMoment] = useState<
    Record<string, Array<{ id: number | string; authorName: string; body: string; createdAt?: string }>>
  >({});
  const [momentCommentDraft, setMomentCommentDraft] = useState('');
  const [guardPairInfo, setGuardPairInfo] = useState<{
    hasGuard: boolean;
    ownerPublicId?: string;
    guardPublicId?: string;
  } | null>(null);
  const [showRemoveGuardConfirm, setShowRemoveGuardConfirm] = useState(false);
  const [removingGuard, setRemovingGuard] = useState(false);

  const ringItems = shopItems.filter((i) => i.category === 'ring');
  const ownedRingItems = ringItems.filter((r) => ownedItemIds.includes(r.id));
  const [selectedRingId, setSelectedRingId] = useState<string>('');
  const [proposalSentNotice, setProposalSentNotice] = useState('');
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const showTransientNotice = (msg: string) => {
    setProposalSentNotice(msg);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      setProposalSentNotice('');
    }, 3000);
  };

  const targetGuardIdentifier = profile?.avatar?.publicId || profile?.avatar?.uid || '';

  useEffect(() => {
    setShowMomentsModal(false);
    setShowGiftWallModal(false);
    setShowGiftPickerModal(false);
    setShowRingPicker(false);
    setSelectedRelDetails(null);
    setGuardPairInfo(null);
    if (!targetGuardIdentifier || !authToken || (currentUserUid && targetGuardIdentifier === currentUserUid)) {
      return;
    }
    let cancelled = false;
    fetch(`/api/guards/pair/${encodeURIComponent(targetGuardIdentifier)}`, {
      credentials: 'include',
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { ok?: boolean; hasGuard?: boolean; ownerPublicId?: string; guardPublicId?: string } | null) => {
        if (cancelled || !d?.ok) return;
        setGuardPairInfo({
          hasGuard: Boolean(d.hasGuard),
          ownerPublicId: d.ownerPublicId,
          guardPublicId: d.guardPublicId,
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [targetGuardIdentifier, authToken, currentUserUid]);

  if (!profile) return null;

  if (profile.isBanned) {
    return (
      <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-sm">
        <div
          role="dialog"
          aria-modal="true"
          className="w-full max-w-sm rounded-3xl border border-rose-500/35 bg-[#15122B] p-6 text-center text-white shadow-2xl"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-rose-300 bg-rose-50 text-rose-600">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h2 className="mt-4 font-display text-lg font-black text-slate-900">
            {profile.banMessage || 'This account has been banned'}
          </h2>
          <p className="mt-1.5 text-xs text-slate-500">
            Interactions, messaging, gifting, and room invites are disabled for banned accounts.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-5 w-full rounded-2xl border border-slate-200 bg-slate-100 py-2.5 text-xs font-extrabold text-slate-800 hover:bg-slate-200"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  const { avatar, vipLevel, charm, ringNumber = 1, roomId } = profile;
  const activeCp = profile.cpPartner ?? avatar.cpPartner ?? null;
  const isSelf = Boolean(currentUserUid && (avatar.uid === currentUserUid || avatar.publicId === currentUserUid));
  const charmInfo = getCharmLevelInfo(charm);
  const charmLevel = charmInfo.current.level;
  const charmPercent = charmInfo.next
    ? Math.max(
        0,
        Math.min(
          100,
          Math.round(
            ((charm - charmInfo.current.minCharm) /
              Math.max(1, charmInfo.next.minCharm - charmInfo.current.minCharm)) *
              100
          )
        )
      )
    : 100;
  const userLevel = Number(profile.userLevel ?? avatar.userLevel ?? 1);
  const userRingNumbers = Array.from(
    new Set(
      activeCp
        ? [
            ...(isSelf ? ownedRingItems.map((r) => r.ringNumber ?? 1) : avatar.ownedRingNumbers ?? []),
            ...(activeCp.ringNumber ? [activeCp.ringNumber] : []),
            ringNumber,
          ].filter((n) => n >= 1)
        : []
    )
  );
  const cpCharm = activeCp?.cpCharm ?? 0;
  const cpLevelInfo = getCpLevelInfo(cpCharm);
  const isUserOnline = profile.hideLastSeen ? false : Boolean(profile.online || roomId);
  const resolvedFrameId =
    profile.equippedFrameId ??
    avatar.equippedFrameId ??
    (avatar.seatFrameNumber ? `frame-${avatar.seatFrameNumber}` : null);
  const resolvedFrameImageUrl = resolvedFrameId
    ? shopItems.find((i) => i.id === resolvedFrameId)?.imageUrl
    : undefined;
  const friendStatus = profile.friendStatus ?? 'none';
  const isBlockedRelation =
    friendStatus === 'blocked_by_me' || friendStatus === 'blocked_by_them';
  const isUserInVoiceRoom = Boolean(
    !isSelf && !profile.hideLastSeen && !isBlockedRelation && roomId
  );
  const canDirectMessage = Boolean(!isSelf && !isBlockedRelation);
  const heroAnimUrl =
    profile.equippedProfileAnimation?.videoUrl || avatar.equippedProfileAnimationUrl || null;
  const rawSpecialTitle = profile.customTitle ?? avatar.customTitle ?? null;
  const specialTitle = (() => {
    if (!rawSpecialTitle) return null;
    if (rawSpecialTitle.expiresAt) {
      const expMs = new Date(rawSpecialTitle.expiresAt).getTime();
      if (Number.isFinite(expMs) && expMs <= Date.now()) return null;
    }
    return rawSpecialTitle;
  })();

  const targetPublicId = avatar.publicId || avatar.uid;
  const targetNickname =
    (targetPublicId && nicknamesByUid[targetPublicId]) ||
    nicknamesByUid[avatar.uid] ||
    '';
  const displayUserName = targetNickname || avatar.name;

  const cpAvailableRings = ownedRingItems.filter(
    (r) => (ringCpRemainingById?.[r.id] ?? 1) > 0
  );
  const pickedRingItem =
    cpAvailableRings.find((r) => r.id === selectedRingId) ?? cpAvailableRings[0] ?? null;
  const resolvedEquippedRingId = profile.equippedRingId ?? (isSelf ? equippedRingId : undefined);

  const openCpPartnerProfile = () => {
    if (!activeCp) return;
    if (onInspectUserById) {
      onInspectUserById(activeCp.partnerUid);
      return;
    }
    if (!onInspectUser) return;
    const partnerBioAvatar: AvatarConfig = {
      ...avatar,
      id: activeCp.partnerAvatarId || activeCp.partnerUid,
      uid: activeCp.partnerUid,
      name: activeCp.partnerName,
      photoUrl: activeCp.partnerPhotoUrl ?? undefined,
      equippedFrameId: null,
      seatFrameNumber: undefined,
      cpPartner: {
        partnerUid: avatar.uid,
        partnerName: avatar.name,
        partnerAvatarId: avatar.id,
        ringNumber: activeCp.ringNumber,
        ringName: activeCp.ringName,
        since: activeCp.since,
        cpCharm: activeCp.cpCharm,
        cpLevel: activeCp.cpLevel,
      },
    };
    onInspectUser({
      avatar: partnerBioAvatar,
      vipLevel: 0,
      charm: activeCp.cpCharm ?? 0,
      cpPartner: partnerBioAvatar.cpPartner,
      ringNumber: activeCp.ringNumber,
    });
  };

  const rawRelTags =
    Array.isArray(profile.relationshipTags) && profile.relationshipTags.length > 0
      ? profile.relationshipTags
      : (avatar.relationshipTags ?? []);
  const activeRelTags = rawRelTags.filter(
    (t) => !t.status || t.status === 'active'
  );
  const seenTagKeys = new Set<string>();
  const dedupedRelTags = activeRelTags.filter((t) => {
    const k = `${String(t.tagType || '').toLowerCase()}::${String(t.partnerUid || '')}`;
    if (seenTagKeys.has(k)) return false;
    seenTagKeys.add(k);
    return true;
  });
  const displayRelTags = activeCp
    ? dedupedRelTags.filter(
        (t) =>
          !(
            String(t.tagType || '').toLowerCase() === 'lover' &&
            t.partnerUid === activeCp.partnerUid
          )
      )
    : dedupedRelTags;

  const openCpDetailsModal = () => {
    if (!activeCp) return;
    setShowRingCollection(true);
  };
  void cpLevelInfo;

  const menuActions: ProfileMenuAction[] = [];
  if (isSelf && onEditSelfProfile) {
    menuActions.push({
      id: 'edit-self',
      label: 'Edit Profile',
      icon: <Edit3 className="h-4 w-4 text-amber-500" />,
      onClick: onEditSelfProfile,
    });
  }
  if (!isSelf && canDirectMessage && onMessageUser) {
    menuActions.push({
      id: 'send-message',
      label: 'Send Message',
      icon: <MessageCircle className="h-4 w-4 text-sky-500" />,
      onClick: () => {
        onMessageUser(avatar.uid, avatar.name);
        onClose();
      },
    });
  }
  if (!isSelf && onSetNickname) {
    menuActions.push({
      id: 'set-nickname',
      label: targetNickname ? 'Edit / Remove Nickname' : 'Set Nickname',
      icon: <Edit3 className="h-4 w-4 text-violet-600" />,
      onClick: () => {
        setNicknameDraft(targetNickname);
        setShowNicknameModal(true);
      },
    });
  }
  menuActions.push({
    id: 'copy-id',
    label: `Copy User ID (${targetPublicId})`,
    icon: <Copy className="h-4 w-4 text-slate-500" />,
    onClick: () => {
      navigator.clipboard?.writeText(targetPublicId).catch(() => {});
      onNotify?.(`Copied ID ${targetPublicId}`);
    },
  });
  if (!isSelf && friendStatus === 'friends' && onUnfriendUser) {
    menuActions.push({
      id: 'remove-friend',
      label: 'Remove Friend',
      icon: <UserMinus className="h-4 w-4 text-rose-500" />,
      tone: 'danger',
      onClick: () => {
        onUnfriendUser(avatar.uid);
        onClose();
      },
    });
  }
  if (!isSelf && guardPairInfo?.hasGuard) {
    menuActions.push({
      id: 'remove-guard',
      label: 'Remove Guard Relationship',
      icon: <ShieldOff className="h-4 w-4 text-rose-500" />,
      tone: 'danger',
      onClick: () => setShowRemoveGuardConfirm(true),
    });
  }
  if (!isSelf) {
    menuActions.push({
      id: 'report-user',
      label: 'Report User',
      icon: <Flag className="h-4 w-4 text-amber-500" />,
      tone: 'accent',
      onClick: () => {
        setShowReportModal(true);
      },
    });
  }
  if (!isSelf && friendStatus !== 'blocked_by_me' && friendStatus !== 'blocked_by_them' && onBlockUser) {
    menuActions.push({
      id: 'block-user',
      label: 'Block User',
      icon: <Ban className="h-4 w-4 text-rose-500" />,
      tone: 'danger',
      onClick: () => {
        onBlockUser(avatar.uid);
        onClose();
      },
    });
  }
  if (!isSelf && friendStatus === 'blocked_by_me' && onUnblockUser) {
    menuActions.push({
      id: 'unblock-user',
      label: 'Unblock User',
      icon: <Ban className="h-4 w-4 text-emerald-600" />,
      onClick: () => {
        onUnblockUser(avatar.uid);
        onClose();
      },
    });
  }

  const selectedGiftForModal =
    gifts.find((g) => g.id === selectedGiftId) ?? gifts[0] ?? null;

  return (
    <div className="fixed inset-0 z-[75] flex items-stretch justify-center bg-black/65 backdrop-blur-sm sm:p-4">
      <div
        ref={scrollContainerRef}
        role="dialog"
        aria-modal="true"
        className="zayro-scroll relative h-[100dvh] w-full max-w-md overflow-y-auto bg-[#0D111D] text-white shadow-2xl sm:h-[92dvh] sm:rounded-3xl"
      >
        <UserProfileView
          isSelf={isSelf}
          avatar={avatar}
          displayName={displayUserName}
          originalName={avatar.name}
          hasNickname={Boolean(targetNickname)}
          publicId={targetPublicId}
          vipLevel={vipLevel}
          charm={charm}
          userLevel={userLevel}
          equippedFrameId={resolvedFrameId}
          frameImageUrl={resolvedFrameImageUrl}
          heroAnimUrl={heroAnimUrl}
          specialTitle={specialTitle}
          specialTitles={
            profile.customTitles && profile.customTitles.length > 0
              ? profile.customTitles
              : avatar.customTitles
          }
          isOnline={isUserOnline}
          lastSeenLabel={formatLastSeen(profile.hideLastSeen ? null : profile.lastSeenAt)}
          activeVoiceRoomId={isUserInVoiceRoom ? roomId : null}
          activeVoiceRoomTitle={isUserInVoiceRoom ? (profile.roomTitle || null) : null}
          activeGameActivity={
            !profile.hideLastSeen && !isBlockedRelation ? (profile.activeGameActivity ?? null) : null
          }
          hideGuardList={Boolean(profile.hideGuardList)}
          isBanned={Boolean(profile.isBanned)}
          banMessage={profile.banMessage ?? null}
          banExpiresAt={profile.banExpiresAt ?? null}
          isPermanentBan={Boolean(profile.isPermanentBan)}
          authToken={authToken}
          moments={profile.moments ?? []}
          momentsCount={profile.momentsCount ?? profile.moments?.length ?? 0}
          giftsReceived={profile.giftsReceived ?? 0}
          totalGiftStars={profile.totalGiftStars ?? 0}
          receivedGiftWall={profile.receivedGiftWall ?? []}
          cpPartner={activeCp}
          relationshipTags={displayRelTags}
          ownedRoom={profile.ownedRoom ?? null}
          friendStatus={friendStatus}
          canDirectMessage={canDirectMessage}
          noticeBanner={proposalSentNotice || null}
          menuActions={menuActions}
          scrollContainerRef={scrollContainerRef}
          scrollMode="container"
          bottomBarMode="sticky"
          onBack={onClose}
          onInspectUserById={onInspectUserById}
          onOpenVipModal={onOpenVipModal}
          onOpenCharmModal={() => setShowCharmModal(true)}
          onOpenMoments={() => setShowMomentsModal(true)}
          onOpenGiftWall={() => setShowGiftWallModal(true)}
          onOpenCpPropose={
            !isSelf && onProposeCp
              ? () => setShowRingPicker(true)
              : undefined
          }
          onOpenCpDetails={openCpDetailsModal}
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
                uid: avatar.uid,
                publicId: targetPublicId,
                name: displayUserName,
                photoUrl: avatar.photoUrl ?? null,
                equippedFrameId: resolvedFrameId ?? null,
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
          onOpenEditProfile={onEditSelfProfile}
          onJoinRoom={(targetRoomId) => {
            onJoinRoom?.(targetRoomId);
            onClose();
          }}
          onJoinActiveVoiceRoom={(targetRoomId) => {
            onJoinRoom?.(targetRoomId);
            onClose();
          }}
          onAddFriend={() => {
            onAddFriend?.(avatar.uid);
          }}
          onCancelFriendRequest={() => {
            onCancelFriendRequest?.(avatar.uid);
          }}
          onAcceptFriendRequest={() => {
            onAcceptFriendRequest?.(avatar.uid);
          }}
          onDeclineFriendRequest={() => {
            onDeclineFriendRequest?.(avatar.uid);
          }}
          onUnfriendUser={() => {
            onUnfriendUser?.(avatar.uid);
          }}
          onUnblockUser={() => {
            onUnblockUser?.(avatar.uid);
          }}
          onOpenGiftPicker={() => {
            if (gifts.length > 0 && onSendGift) {
              setShowGiftPickerModal(true);
            } else {
              setShowGiftWallModal(true);
            }
          }}
        />
      </div>

      {/* Dedicated Real Gift Picker Modal */}
      {showGiftPickerModal && !isSelf && selectedGiftForModal && (
        <div
          onClick={() => setShowGiftPickerModal(false)}
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md space-y-4 rounded-3xl border border-amber-400/35 bg-[#15122B] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="font-display text-lg font-extrabold text-white">
                  Send Gift to {displayUserName}
                </h3>
                <p className="font-mono-tabular text-[11px] font-bold text-amber-300">
                  Balance: {formatCompactNumber(coins)} ({coins.toLocaleString()} Coins)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGiftPickerModal(false)}
                className="rounded-full bg-white/10 p-1.5 text-slate-300 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-4 overflow-x-auto border-b border-white/10 px-0.5">
              {(
                [
                  { id: 'gift', label: 'Gift' },
                  { id: 'ring', label: 'Ring' },
                  { id: 'lucky', label: 'Lucky' },
                  { id: 'package', label: 'Package' },
                  { id: 'vip', label: 'VIP' },
                ] as const
              ).map((cat) => {
                const activeCat = giftCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setGiftCategory(cat.id)}
                    className={`relative shrink-0 pb-2 text-xs transition-colors ${
                      activeCat
                        ? 'font-extrabold text-amber-600'
                        : 'font-semibold text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {cat.label}
                    {activeCat && (
                      <span className="absolute right-0 bottom-0 left-0 h-[2.5px] rounded-full bg-amber-500" />
                    )}
                  </button>
                );
              })}
            </div>

            {(() => {
              const filtered =
                giftCategory === 'gift'
                  ? gifts.filter((g) => (g.category || 'standard') !== 'ring')
                  : giftCategory === 'ring'
                    ? gifts.filter((g) => g.category === 'ring')
                    : giftCategory === 'lucky'
                      ? gifts.filter((g) => Number(g.randomCoinsMax ?? 0) > 0)
                      : giftCategory === 'package'
                        ? gifts.filter(
                            (g) =>
                              Boolean(g.customArtworkUrl || g.customVideoUrl) ||
                              g.rarity === 'Signature' ||
                              g.rarity === 'Standard'
                          )
                        : gifts.filter((g) => g.rarity === 'Mythic' || Number(g.cost ?? 0) >= 2000);
              const list = filtered.length > 0 ? filtered : giftCategory === 'gift' ? gifts : [];
              if (list.length === 0) {
                return (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 py-8 text-center text-xs text-slate-500">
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
                          ? 'border-amber-400 bg-amber-500/20 shadow-xs'
                          : 'border-white/10 bg-white/5 hover:border-amber-400/50'
                      }`}
                    >
                      <GiftArtwork giftId={g.id} gift={g} size={40} />
                      <span className="mt-1 w-full truncate text-[10.5px] font-bold text-white">
                        {g.name}
                      </span>
                      <span className="font-mono-tabular text-[10px] font-bold text-amber-300">
                        {formatCompactNumber(g.cost)}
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
                      ? 'bg-amber-400 text-[#3B2300]'
                      : 'border border-white/15 bg-white/5 text-slate-200'
                  }`}
                >
                  ×{q}
                </button>
              ))}
            </div>
            <input
              type="text"
              maxLength={30}
              value={giftModalMsg}
              onChange={(e) => setGiftModalMsg(e.target.value)}
              placeholder="Optional note..."
              className="min-w-[140px] flex-1 rounded-xl border border-white/15 bg-[#0D111D] px-3 py-1.5 text-xs text-white placeholder-slate-400 focus:border-amber-400 focus:outline-none"
            />
          </div>

            <button
              type="button"
              disabled={coins < selectedGiftForModal.cost * giftQty}
              onClick={() => {
                const cleanMsg = giftModalMsg.trim().slice(0, 30);
                onSendGift?.(
                  selectedGiftForModal,
                  displayUserName,
                  giftQty,
                  targetPublicId,
                  cleanMsg || undefined,
                  { dmPeerUid: targetPublicId }
                );
                setGiftModalMsg('');
                setShowGiftPickerModal(false);
                showTransientNotice(`Sent ${giftQty}× ${selectedGiftForModal.name} to ${displayUserName}!`);
              }}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#F59E0B] via-[#FBBF24] to-[#FDE047] text-xs font-black text-[#3B2300] shadow-md transition hover:brightness-105 disabled:opacity-45"
            >
              <Gift className="h-4 w-4" />
              <span>
                Send {giftQty}× {selectedGiftForModal.name} (
                {(selectedGiftForModal.cost * giftQty).toLocaleString()} Coins)
              </span>
            </button>
          </div>
        </div>
      )}

      {/* CP Ring Proposal Picker Modal */}
      {showRingPicker && !isSelf && (
        <div
          onClick={() => setShowRingPicker(false)}
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md space-y-3 rounded-3xl border border-pink-400/35 bg-[#15122B] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Heart className="h-4.5 w-4.5 fill-rose-500 text-rose-500" />
                <span className="font-display text-base font-extrabold text-white">
                  Propose CP to {displayUserName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowRingPicker(false)}
                className="rounded-full bg-white/10 p-1.5 text-slate-300 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {ownedRingItems.length === 0 ? (
              <div className="space-y-3 rounded-2xl border border-amber-400/35 bg-amber-500/15 p-4 text-center">
                <p className="text-xs font-semibold text-amber-200">
                  You must own a Ring before sending a CP proposal.
                </p>
                {onOpenRingShop && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowRingPicker(false);
                      onClose();
                      onOpenRingShop();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#F59E0B] to-[#FBBF24] px-4 py-2 text-xs font-black text-[#3B2300] shadow-xs"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Buy Ring in Shop</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                <p className="text-[11px] text-slate-500">
                  Each ring can form a CP bond only ONE time. Choose an unused owned ring:
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {ownedRingItems.map((ring) => {
                    const rNum = ring.ringNumber ?? 1;
                    const cpLeft = ringCpRemainingById?.[ring.id] ?? 1;
                    const isConsumed = cpLeft <= 0;
                    const active = !isConsumed && pickedRingItem?.id === ring.id;
                    return (
                      <button
                        key={ring.id}
                        type="button"
                        disabled={isConsumed}
                        onClick={() => {
                          if (!isConsumed) setSelectedRingId(ring.id);
                        }}
                        title={isConsumed ? `${ring.name} (CP Used)` : ring.name}
                        className={`flex flex-col items-center rounded-2xl border p-2 transition-all ${
                          isConsumed
                            ? 'cursor-not-allowed border-slate-100 bg-slate-50 opacity-50'
                            : active
                              ? 'border-rose-400 bg-rose-50 ring-1 ring-rose-400'
                              : 'border-white/15 bg-white/5 hover:border-pink-400/50'
                        }`}
                      >
                        <RingSpriteArt
                          ringNumber={rNum}
                          imageUrl={ring.imageUrl}
                          size={34}
                          alt={ring.name}
                        />
                        <span className="mt-1 w-full truncate text-center text-[10px] font-bold text-slate-700">
                          {ring.name.split(' ')[0]}
                        </span>
                        <span
                          className={`mt-0.5 rounded px-1.5 font-mono-tabular text-[8.5px] font-bold ${
                            isConsumed
                              ? 'bg-slate-200 text-slate-500'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {isConsumed ? 'Used' : '1× CP'}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {cpAvailableRings.length === 0 ? (
                  <div className="space-y-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-center">
                    <p className="text-[11px] font-semibold text-amber-800">
                      All owned rings have already been used for CP. Buy a new ring to propose again.
                    </p>
                    {onOpenRingShop && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowRingPicker(false);
                          onClose();
                          onOpenRingShop();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#F59E0B] to-[#FBBF24] px-4 py-1.5 text-[11px] font-black text-[#3B2300]"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>Buy New Ring in Shop</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!pickedRingItem}
                    onClick={() => {
                      if (!pickedRingItem) return;
                      const rNum = pickedRingItem.ringNumber ?? 1;
                      onProposeCp?.(
                        targetPublicId,
                        avatar.name,
                        avatar.id,
                        rNum,
                        pickedRingItem.name
                      );
                      showTransientNotice(
                        `CP proposal with ${pickedRingItem.name} sent to ${displayUserName}!`
                      );
                      setShowRingPicker(false);
                    }}
                    className="flex h-11 w-full items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-pink-500 to-rose-500 text-xs font-extrabold text-white shadow-md hover:brightness-105 disabled:opacity-40"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Send {pickedRingItem?.name || 'Owned Ring'} Proposal</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {showRingCollection && (
        <Suspense fallback={null}>
          <CoupleHomeModal
            isOpen={showRingCollection}
            ownerAvatar={avatar}
            ownerVipLevel={vipLevel}
            ownerCharm={charm}
            cpPartner={activeCp}
            ringNumbers={userRingNumbers}
            blessingCount={profile.blessing ?? avatar.blessing ?? 0}
            isSelf={isSelf}
            equippedRingId={resolvedEquippedRingId}
            ringCpRemainingById={ringCpRemainingById}
            authToken={authToken}
            onClose={() => setShowRingCollection(false)}
            onCpUpdated={() => {
              onInspectUserById?.(targetPublicId);
            }}
            onEquipRing={isSelf ? onEquipRing : undefined}
            onOpenRingShop={onOpenRingShop}
            onInspectPartner={onInspectUser}
            onInspectPartnerById={onInspectUserById}
          />
        </Suspense>
      )}

      {/* Charm Level Modal */}
      {showCharmModal && (
        <div
          onClick={() => setShowCharmModal(false)}
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-3xl border border-amber-400/35 bg-[#15122B] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                {charmLevel >= 1 && <CharmBadgeArt level={charmLevel} size={32} />}
                <div>
                  <h3 className="font-display text-base font-black text-white">
                    Charm Lv.{charmLevel} · {charmInfo.current.series}
                  </h3>
                  <p className="font-mono-tabular text-[11px] font-bold text-amber-300">
                    Total Charm: {formatCompactNumber(charm)} ({charm.toLocaleString()})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCharmModal(false)}
                className="rounded-full bg-white/10 p-1.5 text-slate-300 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {charmInfo.next && (
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <div className="flex justify-between font-mono-tabular text-[11px] text-slate-300">
                  <span>Progress to Lv.{charmInfo.next.level}</span>
                  <span className="font-bold text-amber-300">{charmPercent}%</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-400 via-pink-500 to-purple-500"
                    style={{ width: `${charmPercent}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Set / Edit Nickname Modal */}
      {showNicknameModal && (
        <div
          onClick={() => !nicknameSaving && setShowNicknameModal(false)}
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm space-y-4 rounded-3xl border border-white/15 bg-[#15122B] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  {targetNickname ? 'Edit Nickname' : 'Set Nickname'}
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Personal nickname for {avatar.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNicknameModal(false)}
                className="rounded-full bg-white/10 p-1.5 text-slate-300 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="text"
              maxLength={28}
              value={nicknameDraft}
              onChange={(e) => setNicknameDraft(e.target.value)}
              placeholder={`Enter nickname for ${avatar.name}...`}
              className="w-full rounded-xl border border-white/15 bg-[#0D111D] px-3.5 py-2.5 text-sm text-white placeholder-slate-400 focus:border-amber-500 focus:outline-none"
            />
            <div className="flex items-center justify-end gap-2">
              {targetNickname && (
                <button
                  type="button"
                  disabled={nicknameSaving}
                  onClick={async () => {
                    setNicknameSaving(true);
                    try {
                      await onSetNickname?.(targetPublicId, '');
                      setShowNicknameModal(false);
                      showTransientNotice('Nickname removed.');
                    } finally {
                      setNicknameSaving(false);
                    }
                  }}
                  className="mr-auto min-h-[40px] rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 text-xs font-bold text-rose-300 hover:bg-rose-500/25 disabled:opacity-50"
                >
                  Remove
                </button>
              )}
              <button
                type="button"
                disabled={nicknameSaving}
                onClick={() => setShowNicknameModal(false)}
                className="min-h-[40px] rounded-xl border border-white/15 bg-white/10 px-4 text-xs font-semibold text-slate-200 hover:bg-white/15"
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
                    await onSetNickname?.(targetPublicId, clean);
                    setShowNicknameModal(false);
                    showTransientNotice(clean ? `Nickname saved as "${clean}".` : 'Nickname removed.');
                  } finally {
                    setNicknameSaving(false);
                  }
                }}
                className="min-h-[40px] rounded-xl bg-gradient-to-r from-[#F59E0B] to-[#FBBF24] px-4 text-xs font-black text-[#3B2300] hover:brightness-105 disabled:opacity-50"
              >
                {nicknameSaving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Remove Guard Modal */}
      {showRemoveGuardConfirm && guardPairInfo?.hasGuard && (
        <div
          onClick={() => !removingGuard && setShowRemoveGuardConfirm(false)}
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm space-y-4 rounded-3xl border border-rose-500/35 bg-[#15122B] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-300">
                <ShieldOff className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Remove Guard Relationship
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  Remove active Guard bond with {displayUserName}?
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={removingGuard}
                onClick={() => setShowRemoveGuardConfirm(false)}
                className="min-h-[40px] rounded-xl border border-white/15 bg-white/10 px-4 text-xs font-semibold text-slate-200 hover:bg-white/15"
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
                      const d = (await resp.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
                      if (!resp.ok || !d?.ok) throw new Error(d?.error || 'Could not remove guard relationship.');
                    }
                    setGuardPairInfo({ hasGuard: false });
                    setShowRemoveGuardConfirm(false);
                    showTransientNotice('Guard relationship removed.');
                  } catch (err) {
                    showTransientNotice(err instanceof Error ? err.message : 'Unable to remove guard relationship.');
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

      {/* Interactive Moments Modal */}
      {showMomentsModal && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onClick={() => setShowMomentsModal(false)}
        >
          <div
            className="max-h-[84dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-3xl border border-white/15 bg-[#15122B] p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Image className="h-5 w-5 text-violet-400" />
                <h3 className="font-display text-base font-black text-white">
                  {displayUserName}&apos;s Moments ({profile.momentsCount ?? profile.moments?.length ?? 0})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowMomentsModal(false)}
                className="rounded-full bg-white/10 p-1.5 text-slate-300 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {profile.moments && profile.moments.length > 0 ? (
              <div className="space-y-3">
                {profile.moments.map((m) => {
                  const likeInfo = momentLikesState[m.id] ?? { liked: false, count: m.likesCount };
                  const commentsOpen = openCommentMomentId === m.id;
                  const comments = commentsByMoment[m.id] ?? [];
                  const commentCount = Math.max(m.commentsCount, comments.length);
                  return (
                    <div
                      key={m.id}
                      className="overflow-hidden rounded-2xl border border-white/10 bg-white/5"
                    >
                      {m.mediaUrl && m.mediaType !== 'video' && (
                        <img
                          src={m.mediaUrl}
                          alt={m.caption || 'Moment'}
                          loading="lazy"
                          decoding="async"
                          className="max-h-64 w-full object-cover"
                        />
                      )}
                      {m.mediaUrl && m.mediaType === 'video' && (
                        <video src={m.mediaUrl} controls playsInline className="max-h-64 w-full bg-black object-contain" />
                      )}
                      <div className="p-3 text-xs">
                        {m.caption && <p className="text-slate-100">{m.caption}</p>}
                        <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-2">
                          <div className="flex items-center gap-3.5">
                            <button
                              type="button"
                              onClick={async () => {
                                const nextLiked = !likeInfo.liked;
                                const nextCount = Math.max(0, likeInfo.count + (nextLiked ? 1 : -1));
                                setMomentLikesState((prev) => ({
                                  ...prev,
                                  [m.id]: { liked: nextLiked, count: nextCount },
                                }));
                                if (onToggleLikeMoment) {
                                  onToggleLikeMoment(m.id);
                                } else {
                                  fetch(`/api/moments/${encodeURIComponent(m.id)}/like`, {
                                    method: 'POST',
                                    credentials: 'include',
                                    headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
                                  }).catch(() => {});
                                }
                              }}
                              className={`inline-flex items-center gap-1 font-bold ${
                                likeInfo.liked ? 'text-rose-500' : 'text-slate-600 hover:text-rose-500'
                              }`}
                            >
                              <Heart className={`h-3.5 w-3.5 ${likeInfo.liked ? 'fill-current' : ''}`} />
                              <span className="font-mono-tabular">{likeInfo.count}</span>
                            </button>

                            <button
                              type="button"
                              onClick={async () => {
                                if (commentsOpen) {
                                  setOpenCommentMomentId(null);
                                  return;
                                }
                                setOpenCommentMomentId(m.id);
                                try {
                                  const resp = await fetch(`/api/moments/${encodeURIComponent(m.id)}/comments`, {
                                    credentials: 'include',
                                    headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
                                  });
                                  const d = (await resp.json().catch(() => null)) as {
                                    ok?: boolean;
                                    comments?: Array<{ id: number | string; authorName: string; body: string; createdAt?: string }>;
                                  } | null;
                                  if (resp.ok && d?.ok && Array.isArray(d.comments)) {
                                    setCommentsByMoment((prev) => ({ ...prev, [m.id]: d.comments! }));
                                  }
                                } catch {
                                  // ignore
                                }
                              }}
                              className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-violet-600"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span className="font-mono-tabular">{commentCount}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setShareMomentTarget({
                                  momentId: m.id,
                                  authorUid: targetPublicId,
                                  authorName: displayUserName,
                                  authorPhotoUrl: avatar.photoUrl ?? null,
                                  caption: m.caption,
                                  mediaUrl: m.mediaUrl ?? null,
                                  mediaType: m.mediaType === 'video' ? 'video' : 'photo',
                                })
                              }
                              className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-emerald-600"
                            >
                              <Share2 className="h-3.5 w-3.5" />
                              <span>Share</span>
                            </button>
                          </div>

                          <span className="font-mono-tabular text-[10px] text-slate-500">
                            {m.createdAt ? new Date(m.createdAt).toLocaleDateString() : ''}
                          </span>
                        </div>

                        {commentsOpen && (
                          <div className="mt-2.5 space-y-2 border-t border-slate-200/70 pt-2.5">
                            {comments.length === 0 ? (
                              <p className="text-[11px] text-slate-400">No comments yet.</p>
                            ) : (
                                <div className="max-h-36 space-y-1.5 overflow-y-auto">
                                  {comments.map((c) => (
                                    <div key={c.id} className="rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] text-slate-100">
                                      <span className="font-bold text-violet-300">{c.authorName}: </span>
                                      <span className="text-slate-200">{c.body}</span>
                                    </div>
                                  ))}
                                </div>
                            )}
                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                const text = momentCommentDraft.trim();
                                if (!text) return;
                                setMomentCommentDraft('');
                                try {
                                  const resp = await fetch(`/api/moments/${encodeURIComponent(m.id)}/comments`, {
                                    method: 'POST',
                                    credentials: 'include',
                                    headers: {
                                      'Content-Type': 'application/json',
                                      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
                                    },
                                    body: JSON.stringify({ body: text }),
                                  });
                                  const d = (await resp.json().catch(() => null)) as {
                                    ok?: boolean;
                                    comment?: { id: number | string; authorName: string; body: string; createdAt?: string };
                                  } | null;
                                  if (resp.ok && d?.ok && d.comment) {
                                    setCommentsByMoment((prev) => ({
                                      ...prev,
                                      [m.id]: [...(prev[m.id] ?? []), d.comment!],
                                    }));
                                  }
                                } catch {
                                  // ignore
                                }
                              }}
                              className="flex items-center gap-1.5"
                            >
                              <input
                                type="text"
                                value={momentCommentDraft}
                                onChange={(e) => setMomentCommentDraft(e.target.value)}
                                placeholder="Write a comment..."
                                className="flex-1 rounded-lg border border-white/15 bg-[#0D111D] px-2.5 py-1.5 text-[11px] text-white focus:border-violet-500 focus:outline-none"
                              />
                              <button
                                type="submit"
                                className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1.5 text-[11px] font-bold text-white"
                              >
                                <Send className="h-3 w-3" />
                              </button>
                            </form>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="py-6 text-center text-xs text-slate-500">
                No moments posted yet.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Advanced Report User Modal (8 categories + up to 10 proof photos) */}
      <ReportModal
        open={showReportModal && !isSelf}
        targetType="user"
        targetId={targetPublicId}
        targetName={displayUserName}
        authToken={authToken}
        onClose={() => setShowReportModal(false)}
        onSubmitted={(msg) => onNotify?.(msg)}
      />

      {/* Share Moment Modal from Profile */}
      {shareMomentTarget && (
        <ShareMomentModal
          moment={shareMomentTarget}
          friends={friends}
          authToken={authToken}
          onClose={() => setShareMomentTarget(null)}
          onShared={(label) => onNotify?.(`Moment shared to ${label}!`)}
        />
      )}

      {/* Full Gift Wall Page */}
      {showGiftWallModal && (
        <GiftWallModalView
          avatar={avatar}
          displayName={displayUserName}
          userId={targetPublicId}
          vipLevel={vipLevel}
          charm={charm}
          giftsReceived={profile.giftsReceived}
          equippedFrameId={resolvedFrameId}
          giftWall={profile.receivedGiftWall ?? []}
          receivedHistory={profile.receivedGiftHistory ?? []}
          totalCatalogGifts={profile.totalCatalogGifts}
          onClose={() => setShowGiftWallModal(false)}
        />
      )}

      {/* Clickable Relationship & CP Details Modal */}
      <RelationshipDetailsModal
        details={selectedRelDetails}
        onClose={() => setSelectedRelDetails(null)}
        onInspectUserById={(uid) => {
          setSelectedRelDetails(null);
          if (uid === activeCp?.partnerUid) {
            openCpPartnerProfile();
          } else {
            onInspectUserById?.(uid);
          }
        }}
      />
    </div>
  );
};
