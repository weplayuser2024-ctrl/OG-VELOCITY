import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Crown,
  Gift,
  Heart,
  Lock,
  Plus,
  Search,
  Shield,
  Sparkles,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { SHOP_ITEMS, getDailyTaskCoverUrl } from '../data/zayroData';
import { AvatarArt } from '../graphics/AvatarArt';
import {
  OfficialBadge,
  RingSpriteArt,
  SeatFrameSpriteArt,
  ZayroCoinArt,
} from '../graphics/SpriteArtwork';
import { apiFetch } from '../utils/apiClient';
import { resolveAssetUrl } from '../utils/assetUrl';
import { formatCompactNumber } from '../utils/numberFormat';
import type {
  AccountRole,
  AvatarConfig,
  BackendEventRecord,
  BackendNotificationRecord,
  DailyTaskItem,
  FriendRecord,
  GrandOfferPackage,
  HomeBannerSlide,
  OnlineMemberSummary,
  PublicUserProfile,
  ShopCategory,
  ShopItem,
  TasksResetMeta,
  VoiceRoom,
} from '../types';
import { GamesSection } from './GamesSection';

const RankingSection = lazy(() =>
  import('./RankingSection').then((m) => ({ default: m.RankingSection }))
);

interface HomeHubProps {
  userProfile: AvatarConfig;
  userRole?: AccountRole;
  notifications?: BackendNotificationRecord[];
  authToken?: string | null;
  coins: number;
  charm: number;
  vipLevel: number;
  vipGrowth: number;
  vipLabel: string | null;
  userGiftsGivenCoins?: number;
  ownedItemIds?: string[];
  ownedItemExpiries?: Record<string, number>;
  equippedItems: Partial<Record<ShopCategory, string>>;
  dailyTasks: DailyTaskItem[];
  claimedTaskChests?: number[];
  friends: FriendRecord[];
  rooms: VoiceRoom[];
  dailyLoginClaimed?: boolean;
  tasksMeta?: TasksResetMeta | null;
  homeBanners?: HomeBannerSlide[];
  grandOffers?: GrandOfferPackage[];
  events?: BackendEventRecord[];
  onlineMembers?: OnlineMemberSummary[];
  recentExitedAtByRoomId?: Record<string, string>;
  totalOnlineCount?: number;
  onJoinEvent?: (eventId: string) => Promise<void> | void;
  onClaimEvent?: (eventId: string) => Promise<void> | void;
  onPurchaseGrandOffer?: (offerId: string) => Promise<void> | void;
  onOpenMe: () => void;
  onOpenVipModal?: () => void;
  onOpenTopUp: () => void;
  onOpenOfferShop?: () => void;
  onOpenShop: () => void;
  onOpenCpLife?: () => void;
  onOpenAdmin?: () => void;
  onMarkNotificationsRead?: () => void;
  onBuyShopItem?: (item: ShopItem) => void;
  onEquipShopItem?: (item: ShopItem) => void;
  onJoinRoom: (roomId: string) => void;
  onSeeAllRooms: () => void;
  onClaimTask: (taskId: string) => void;
  onClaimTaskChest?: (step: number, rewardCoins: number) => void;
  onRefreshTasks?: () => void;
  onBannerNotice?: (message: string) => void;
  onAddFriendByUid: (uid: string) => string;
  onInviteFriendToGame?: (friend: FriendRecord, gameTitle: string, gameId?: string) => void;
  onJoinFriendGame?: (gameActivity: NonNullable<FriendRecord['gameActivity']>) => void;
  pendingGameInvite?: { gameId: string; matchCode?: string; inviteId?: string; nonce: number } | null;
  onConsumePendingGameInvite?: () => void;
  onEarnCoins: (amount: number, reason: string) => void;
  onInspectUser: (profile: PublicUserProfile) => void;
  onInspectUserById?: (uid: string) => void;
  onInternalFullScreenChange?: (isFullScreen: boolean) => void;
}

const FALLBACK_HOME_BANNERS: HomeBannerSlide[] = [
  {
    id: 'banner-join-room',
    title: 'Play Together\nMake New Friends',
    badgeText: 'Voice Chat Platform',
    description: 'Join live HD voice stages, team up & vibe together',
    buttonText: 'Join Now',
    imageUrl: '/assets/banners/poster_join_room.jpg',
    destination: 'rooms',
    enabled: true,
    sortOrder: 1,
  },
  {
    id: 'banner-grand-offer',
    title: 'Grand Offer\nVIP & Coin Bundles',
    badgeText: 'Limited Time Deal',
    description: 'Exclusive discounted coin packs, VIP & combo rewards',
    buttonText: 'View Offers',
    imageUrl: '/assets/banners/poster_grand_offer.jpg',
    destination: 'grand_offer',
    enabled: true,
    sortOrder: 2,
  },
  {
    id: 'banner-events',
    title: 'Festival Events\nWin Exclusive Prizes',
    badgeText: 'Live Events',
    description: 'Join active tournaments & claim rings, frames & coins',
    buttonText: 'Explore Events',
    imageUrl: '/assets/banners/poster_events.jpg',
    destination: 'events',
    enabled: true,
    sortOrder: 3,
  },
];

function formatItemDuration(expiresAt?: number, durationDays?: number): string {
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

export const HomeHub: React.FC<HomeHubProps> = ({
  userProfile,
  userRole = 'normal_user',
  notifications = [],
  authToken = null,
  coins,
  charm,
  vipLevel,
  vipGrowth,
  userGiftsGivenCoins = 0,
  ownedItemIds = [],
  ownedItemExpiries = {},
  equippedItems,
  dailyTasks,
  claimedTaskChests = [],
  friends,
  rooms,
  homeBanners = [],
  grandOffers = [],
  events = [],
  onlineMembers = [],
  recentExitedAtByRoomId = {},
  totalOnlineCount = 0,
  onJoinEvent,
  onClaimEvent,
  onPurchaseGrandOffer,
  onOpenMe,
  onOpenVipModal,
  onOpenTopUp,
  onOpenOfferShop,
  onOpenShop,
  onOpenCpLife,
  onOpenAdmin,
  onMarkNotificationsRead,
  onBuyShopItem,
  onEquipShopItem,
  onJoinRoom,
  onSeeAllRooms,
  onClaimTask,
  onClaimTaskChest,
  onRefreshTasks,
  onBannerNotice,
  onAddFriendByUid,
  onInviteFriendToGame,
  onJoinFriendGame,
  pendingGameInvite = null,
  onConsumePendingGameInvite,
  onEarnCoins,
  onInspectUser,
  onInspectUserById,
  onInternalFullScreenChange,
}) => {
  const [activeQuickPanel, setActiveQuickPanel] = useState<
    'ranking' | 'tasks' | 'friends' | 'shop' | 'events' | 'grand_offer' | 'online_members' | null
  >(null);
  useEffect(() => {
    const isFullScreenPanel =
      activeQuickPanel === 'ranking' ||
      activeQuickPanel === 'tasks' ||
      activeQuickPanel === 'friends';
    onInternalFullScreenChange?.(isFullScreenPanel);
    return () => {
      onInternalFullScreenChange?.(false);
    };
  }, [activeQuickPanel, onInternalFullScreenChange]);
  const [fullShopCat, setFullShopCat] = useState<'all' | 'ring' | 'frame' | 'entry' | 'inventory'>('all');
  const [shopNotice, setShopNotice] = useState('');
  const [friendSearchUid, setFriendSearchUid] = useState('');
  const [friendNotice, setFriendNotice] = useState('');
  const [showNotifPopover, setShowNotifPopover] = useState(false);
  const [bannerIndex, setBannerIndex] = useState(0);
  const [eventBusyId, setEventBusyId] = useState<string | null>(null);
  const [offerBusyId, setOfferBusyId] = useState<string | null>(null);
  const [unboxedTaskPreview, setUnboxedTaskPreview] = useState<DailyTaskItem | null>(null);
  const [liveEvents, setLiveEvents] = useState<BackendEventRecord[]>(events);
  const [liveOffers, setLiveOffers] = useState<GrandOfferPackage[]>(grandOffers);
  const [liveOnlineMembers, setLiveOnlineMembers] = useState<OnlineMemberSummary[]>(onlineMembers);
  const [liveOnlineTotal, setLiveOnlineTotal] = useState<number>(totalOnlineCount);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [offersLoading, setOffersLoading] = useState(false);
  const bannerTouchXRef = useRef<number | null>(null);
  const onlineFetchInFlightRef = useRef(false);

  useEffect(() => {
    setLiveEvents(events);
  }, [events]);

  useEffect(() => {
    setLiveOffers(grandOffers);
  }, [grandOffers]);

  useEffect(() => {
    if (onlineMembers.length > 0) setLiveOnlineMembers(onlineMembers);
    if (totalOnlineCount > 0) setLiveOnlineTotal(totalOnlineCount);
  }, [onlineMembers, totalOnlineCount]);

  // Silent 30-second refresh scoped strictly to Online Users section (no loading flash or scroll jump)
  useEffect(() => {
    let active = true;
    const refreshOnlineSection = async () => {
      if (!active || document.visibilityState === 'hidden' || onlineFetchInFlightRef.current) return;
      onlineFetchInFlightRef.current = true;
      try {
        const res = await apiFetch('/api/users/online', {
          headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
        });
        if (!res.ok) return;
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          onlineMembers?: OnlineMemberSummary[];
          totalOnlineCount?: number;
        } | null;
        if (!active || !data?.ok) return;
        if (Array.isArray(data.onlineMembers)) {
          const seen = new Set<string>();
          const deduped: OnlineMemberSummary[] = [];
          for (const m of data.onlineMembers) {
            const key = m.publicId || m.uid;
            if (!key || seen.has(key)) continue;
            seen.add(key);
            deduped.push(m);
          }
          setLiveOnlineMembers(deduped);
        }
        if (typeof data.totalOnlineCount === 'number') {
          setLiveOnlineTotal(data.totalOnlineCount);
        }
      } catch {
        // Keep previous online list silently on transient error
      } finally {
        onlineFetchInFlightRef.current = false;
      }
    };
    const timer = window.setInterval(() => {
      void refreshOnlineSection();
    }, 30_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [authToken]);

  const activeBanners = useMemo(() => {
    const now = Date.now();
    const list = (homeBanners.length > 0 ? homeBanners : FALLBACK_HOME_BANNERS)
      .filter((b) => {
        if (!b.enabled) return false;
        if (b.startsAt && new Date(b.startsAt).getTime() > now) return false;
        if (b.endsAt && new Date(b.endsAt).getTime() < now) return false;
        return true;
      })
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    return list.length > 0 ? list : FALLBACK_HOME_BANNERS;
  }, [homeBanners]);

  useEffect(() => {
    if (bannerIndex >= activeBanners.length) {
      setBannerIndex(0);
    }
  }, [activeBanners.length, bannerIndex]);

  useEffect(() => {
    if (activeBanners.length <= 1) return;
    const timer = window.setInterval(() => {
      setBannerIndex((prev) => (prev + 1) % activeBanners.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [activeBanners.length]);

  useEffect(() => {
    if (activeQuickPanel === 'tasks') {
      onRefreshTasks?.();
    }
  }, [activeQuickPanel, onRefreshTasks]);

  useEffect(() => {
    if (activeQuickPanel !== 'events') return;
    let cancelled = false;
    setEventsLoading(true);
    apiFetch('/api/events', {
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { events?: BackendEventRecord[] } | null) => {
        if (!cancelled && Array.isArray(data?.events)) {
          setLiveEvents(data.events);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setEventsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeQuickPanel, authToken]);

  useEffect(() => {
    if (activeQuickPanel !== 'grand_offer') return;
    let cancelled = false;
    setOffersLoading(true);
    apiFetch('/api/grand-offers', {
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { offers?: GrandOfferPackage[] } | null) => {
        if (!cancelled && Array.isArray(data?.offers)) {
          setLiveOffers(data.offers);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setOffersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeQuickPanel, authToken]);

  const onlineFriendsCount = friends.filter(
    (f) => Boolean(f.online) || f.status === 'Online' || f.status === 'In Voice Room'
  ).length;

  const canOpenAdmin =
    userRole === 'support_staff' ||
    userRole === 'moderator' ||
    userRole === 'game_admin' ||
    userRole === 'content_gift_admin' ||
    userRole === 'admin' ||
    userRole === 'super_admin';

  const unreadNotifsCount = notifications.filter((n) => !n.read).length;

  const handleFriendSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!friendSearchUid.trim()) return;
    const msg = onAddFriendByUid(friendSearchUid.trim());
    setFriendNotice(msg);
    setFriendSearchUid('');
  };

  const formattedCoins = formatCompactNumber(coins);

  const visibleDailyTasks = useMemo(
    () =>
      dailyTasks.filter(
        (t) =>
          t.id !== 'task-friend' &&
          !t.title.toLowerCase().includes('add a friend')
      ),
    [dailyTasks]
  );

  const fullShopItems = (
    fullShopCat === 'inventory'
      ? SHOP_ITEMS.filter((i) => ownedItemIds.includes(i.id))
      : fullShopCat === 'all'
        ? SHOP_ITEMS.filter((i) => i.distributionChannels?.coinPurchase !== false)
        : SHOP_ITEMS.filter(
            (i) => i.category === fullShopCat && i.distributionChannels?.coinPurchase !== false
          )
  )
    .slice()
    .sort((a, b) => (a.ringNumber ?? 999) - (b.ringNumber ?? 999));

  const displayOnlineMembers = useMemo<OnlineMemberSummary[]>(() => {
    const source: OnlineMemberSummary[] =
      liveOnlineMembers.length > 0
        ? liveOnlineMembers
        : onlineMembers.length > 0
          ? onlineMembers
          : [
              {
                uid: userProfile.uid,
                publicId: userProfile.publicId || userProfile.uid,
                name: userProfile.name || 'You',
                photoUrl: userProfile.photoUrl ?? null,
                equippedFrameId: equippedItems.frame ?? null,
                vipLevel,
                online: true,
                activityStatus: 'online',
                isOfficialAdmin: userProfile.isOfficialAdmin,
              },
              ...friends
                .filter((f) => Boolean(f.online) || f.status === 'Online' || f.status === 'In Voice Room' || Boolean(f.gameActivity))
                .map((f) => ({
                  uid: f.uid,
                  publicId: f.publicId || f.uid,
                  name: f.name,
                  photoUrl: f.photoUrl ?? null,
                  equippedFrameId: f.equippedFrameId ?? null,
                  vipLevel: Number(f.vipLevel ?? 0),
                  online: true,
                  activityStatus: (f.voiceRoomUid ? 'in_voice_room' : f.gameActivity ? 'in_game' : 'online') as OnlineMemberSummary['activityStatus'],
                  isOfficialAdmin: f.isOfficialAdmin,
                  voiceRoomId: f.voiceRoomUid ?? null,
                  voiceRoomTitle: f.voiceRoomTitle ?? null,
                  voiceRoomJoinable: f.voiceRoomJoinable ?? Boolean(f.voiceRoomUid),
                  gameType: f.gameActivity?.gameType ?? null,
                  gameMatchCode: f.gameActivity?.matchCode ?? null,
                })),
            ];
    const seen = new Set<string>();
    const deduped: OnlineMemberSummary[] = [];
    for (const m of source) {
      const k = m.publicId || m.uid;
      if (!k || seen.has(k)) continue;
      seen.add(k);
      deduped.push(m);
    }
    return deduped;
  }, [liveOnlineMembers, onlineMembers, userProfile, equippedItems.frame, vipLevel, friends]);

  const liveOnlineNumber = Math.max(liveOnlineTotal, totalOnlineCount, displayOnlineMembers.length);

  const sortedFriends = useMemo(() => {
    const getPriority = (f: FriendRecord): number => {
      const statusText = String(f.activityStatus || f.status || '').toLowerCase();
      if (Boolean(f.voiceRoomUid) || statusText === 'in voice room') return 0;
      if (Boolean(f.gameActivity) || statusText === 'in game' || statusText.includes('game')) return 1;
      if (Boolean(f.online) || statusText === 'online') return 2;
      return 3;
    };
    return [...friends].sort((a, b) => {
      const pa = getPriority(a);
      const pb = getPriority(b);
      if (pa !== pb) return pa - pb;
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [friends]);

  const handleBannerAction = (slide: HomeBannerSlide) => {
    switch (slide.destination) {
      case 'none':
        return;
      case 'offer_shop':
        if (onOpenOfferShop) {
          onOpenOfferShop();
        } else {
          setActiveQuickPanel('grand_offer');
        }
        break;
      case 'grand_offer':
        if (onOpenOfferShop) {
          onOpenOfferShop();
        } else {
          setActiveQuickPanel('grand_offer');
        }
        break;
      case 'join_voice_room': {
        const eligibleRooms = rooms
          .filter((r) => {
            if (r.status === 'closed') return false;
            if (r.isRoomLocked) return false;
            const onlineCount = Math.max(0, Number(r.listenerCount ?? 0));
            if (onlineCount <= 0) return false;
            if (onlineCount >= 500) return false;
            return true;
          })
          .sort((a, b) => Number(b.listenerCount ?? 0) - Number(a.listenerCount ?? 0));
        const topRoom = eligibleRooms[0];
        if (topRoom) {
          onJoinRoom(topRoom.id);
        } else {
          onBannerNotice?.('No eligible active public Voice Room is open right now.');
        }
        break;
      }
      case 'rooms':
        onSeeAllRooms();
        break;
      case 'events':
        setActiveQuickPanel('events');
        break;
      case 'shop':
        onOpenShop();
        break;
      case 'ranking':
        setActiveQuickPanel('ranking');
        break;
      case 'vip':
        onOpenVipModal?.();
        break;
      default:
        onSeeAllRooms();
    }
  };

  return (
    <div className="-mx-2.5 -mt-[max(0.65rem,env(safe-area-inset-top))] min-h-full pb-4 sm:-mx-4 sm:-mt-4">
      <div className="mx-auto w-full max-w-xl space-y-3 px-2.5 pt-[max(0.65rem,env(safe-area-inset-top))] sm:px-4 sm:pt-3.5">
        {/* Top Bar: Avatar + online dot | Compact Golden Coin + Matching Plus Icon | Events | Bell | Authorized Admin */}
        <div className="relative flex items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={onOpenMe}
              className="relative h-[38.2471px] shrink-0 rounded-full ring-2 ring-violet-200 transition-opacity hover:opacity-90 dark:ring-purple-400/50"
              aria-label="Open Me Profile"
            >
              <AvatarArt avatar={userProfile} size={40} frameId={equippedItems.frame} />
              <span
                className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-500 dark:border-[#131830]"
                aria-hidden="true"
              />
            </button>

            {/* Compact Golden Coin & Balanced Plus Icon */}
            <div className="inline-flex min-w-0 items-center gap-1 rounded-full border border-amber-200/90 bg-gradient-to-r from-[#FFF9E6] to-[#FEF2CC] py-1 pr-1.5 pl-1.5 shadow-[0_2px_10px_rgba(245,158,11,0.12)] dark:border-amber-400/25 dark:bg-[#191C36] dark:from-[#1A1D36] dark:to-[#1E1A30] sm:gap-1.5">
              <ZayroCoinArt size={22} />
              <span className="max-w-[78px] truncate font-mono-tabular text-[13px] font-black tracking-tight text-slate-900 dark:text-amber-300 sm:max-w-[128px] sm:text-[15px]">
                {formattedCoins}
              </span>
              <button
                type="button"
                onClick={onOpenTopUp}
                aria-label="Top Up Coins"
                title="Go to Coin Top-Up"
                className="ml-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FBBF24] text-slate-950 shadow-xs transition-transform active:scale-95 hover:bg-amber-300"
              >
                <Plus className="h-3.5 w-3.5 stroke-[3]" />
              </button>
            </div>
          </div>

          {/* Right Action Controls: Events, Notifications, Authorized Admin */}
          <div className="relative flex shrink-0 items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() => setActiveQuickPanel('events')}
              aria-label="Events"
              title="Events"
              className="flex h-9 flex-col items-center justify-center rounded-2xl px-1 text-slate-800 transition-colors hover:bg-violet-100/70 dark:text-slate-100 dark:hover:bg-white/10 sm:h-10 sm:px-1.5"
            >
              <div className="relative flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-b from-amber-400 to-orange-500 text-white shadow-xs">
                <Calendar className="h-3.5 w-3.5" />
              </div>
              <span className="mt-0.5 text-[9px] leading-none font-extrabold text-slate-800 dark:text-slate-200 sm:text-[9.5px]">
                Events
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowNotifPopover((v) => !v);
                if (!showNotifPopover && unreadNotifsCount > 0) {
                  onMarkNotificationsRead?.();
                }
              }}
              aria-label="Notifications"
              title="Notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-full bg-white/85 text-slate-800 shadow-xs ring-1 ring-violet-100 transition-colors hover:bg-white dark:bg-[#191C36] dark:text-white dark:ring-white/10 sm:h-10 sm:w-10"
            >
              <Bell className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
              {unreadNotifsCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-rose-500 px-1 text-[9.5px] font-black text-white shadow">
                  {unreadNotifsCount > 9 ? '9+' : unreadNotifsCount}
                </span>
              )}
            </button>

            {canOpenAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                aria-label="Open Admin Panel"
                title="Open Admin Control Portal"
                className="flex h-9 flex-col items-center justify-center rounded-2xl border border-violet-200 bg-white px-1.5 text-violet-700 shadow-xs transition-colors hover:bg-violet-50 dark:border-amber-400/40 dark:bg-[#231942] dark:text-amber-300 sm:h-10 sm:px-2"
              >
                <Shield className="h-3.5 w-3.5" />
                <span className="mt-0.5 text-[8px] leading-none font-black uppercase sm:text-[8.5px]">
                  Admin
                </span>
              </button>
            )}

            {showNotifPopover && (
              <div className="absolute top-12 right-0 z-40 w-80 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-violet-200 bg-white p-3 text-slate-900 shadow-2xl dark:border-purple-400/30 dark:bg-[#15122B] dark:text-white">
                <div className="mb-2 flex items-center justify-between border-b border-slate-200 pb-2 text-xs font-bold dark:border-white/10">
                  <span>Notifications</span>
                  <button type="button" onClick={() => setShowNotifPopover(false)}>
                    <X className="h-3.5 w-3.5 text-slate-400" />
                  </button>
                </div>
                {notifications.length === 0 ? (
                  <p className="py-3 text-center text-[11px] text-slate-500 dark:text-slate-400">
                    No new notifications yet.
                  </p>
                ) : (
                  <div className="max-h-64 space-y-2 overflow-y-auto text-[11px]">
                    {notifications.slice(0, 12).map((n) => {
                      const meta = (n.metadata && typeof n.metadata === 'object' ? n.metadata : null) as Record<string, unknown> | null;
                      const isOfficialNotif = Boolean(
                        n.senderIsOfficial ||
                          n.isOfficialBroadcast ||
                          n.type === 'announcement' ||
                          n.type === 'broadcast' ||
                          meta?.senderIsOfficial ||
                          meta?.isOfficialBroadcast
                      );
                      const officialSenderName =
                        n.senderName ||
                        (typeof meta?.senderName === 'string' && meta.senderName.trim()
                          ? meta.senderName.trim()
                          : 'OG VELOCITY');
                      return (
                        <div
                          key={n.id}
                          className={`rounded-xl border p-2.5 ${
                            isOfficialNotif
                              ? 'border-amber-200 bg-amber-50/70 dark:border-amber-400/35 dark:bg-amber-950/35'
                              : 'border-slate-100 bg-slate-50 dark:border-white/10 dark:bg-black/35'
                          }`}
                        >
                          {isOfficialNotif && (
                            <div className="mb-1 flex flex-wrap items-center gap-1.5">
                              <span className="text-[10.5px] font-extrabold text-amber-800 dark:text-amber-200">
                                {officialSenderName}
                              </span>
                              <OfficialBadge size="xs" />
                            </div>
                          )}
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-bold text-violet-800 dark:text-violet-200">{n.title}</span>
                            {n.createdAt && (
                              <span className="shrink-0 text-[9px] text-slate-400">
                                {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-slate-600 dark:text-slate-300">{n.body}</div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Interactive Promotional Banner Slider (Auto-Slide + Touch/Pointer Swipe) */}
        <section
          aria-label="Featured Banners"
          className="relative overflow-hidden rounded-2xl border border-violet-200/70 bg-white shadow-[0_8px_24px_rgba(30,27,75,0.08)] dark:border-white/10 dark:bg-[#151932]"
          onPointerDown={(e) => {
            bannerTouchXRef.current = e.clientX;
          }}
          onPointerUp={(e) => {
            if (bannerTouchXRef.current === null || activeBanners.length <= 1) return;
            const dx = e.clientX - bannerTouchXRef.current;
            bannerTouchXRef.current = null;
            if (Math.abs(dx) > 36) {
              setBannerIndex((prev) =>
                dx < 0
                  ? (prev + 1) % activeBanners.length
                  : (prev - 1 + activeBanners.length) % activeBanners.length
              );
            }
          }}
          onTouchStart={(e) => {
            bannerTouchXRef.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (bannerTouchXRef.current === null || activeBanners.length <= 1) return;
            const dx = (e.changedTouches[0]?.clientX ?? bannerTouchXRef.current) - bannerTouchXRef.current;
            bannerTouchXRef.current = null;
            if (Math.abs(dx) > 36) {
              setBannerIndex((prev) =>
                dx < 0
                  ? (prev + 1) % activeBanners.length
                  : (prev - 1 + activeBanners.length) % activeBanners.length
              );
            }
          }}
        >
          <div
            className="flex transition-transform duration-500 ease-out"
            style={{ transform: `translateX(-${bannerIndex * 100}%)` }}
          >
            {activeBanners.map((slide) => {
              const isActionable = slide.destination !== 'none';
              return (
              <div
                key={slide.id}
                role={isActionable ? 'button' : undefined}
                tabIndex={isActionable ? 0 : undefined}
                onClick={() => {
                  if (isActionable) handleBannerAction(slide);
                }}
                onKeyDown={(e) => {
                  if (isActionable && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    handleBannerAction(slide);
                  }
                }}
                className={`relative h-[142px] w-full shrink-0 select-none sm:h-[172px] ${
                  isActionable ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                <img
                  src={resolveAssetUrl(slide.imageUrl)}
                  alt={slide.title.replace(/\n/g, ' ')}
                  loading="eager"
                  decoding="async"
                  className="h-full w-full object-cover object-center"
                  draggable={false}
                />
                <div
                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#F6F2FF]/95 via-[#F3EDFF]/78 via-48% to-transparent dark:from-[#120F28]/92 dark:via-[#120F28]/72"
                  aria-hidden="true"
                />
                <div className="relative z-10 flex h-full flex-col justify-between p-3.5 sm:p-4">
                  {slide.badgeText ? (
                    <span className="inline-flex w-fit items-center gap-1 rounded-full bg-white/85 px-2.5 py-0.5 text-[10px] font-bold text-[#1E1B4B] shadow-xs dark:bg-white/15 dark:text-white">
                      {slide.badgeText}
                    </span>
                  ) : (
                    <span />
                  )}

                  <div className="max-w-[68%]">
                    <h2 className="font-display whitespace-pre-line text-[17px] leading-[1.12] font-black tracking-tight text-[#1E1B4B] sm:text-xl dark:text-white">
                      {slide.title}
                    </h2>
                  </div>

                  <div>
                    {isActionable && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#6D28D9] to-[#8B5CF6] px-3.5 py-1.5 text-[11px] font-extrabold text-white shadow-sm">
                        <span>
                          {slide.buttonText ||
                            (slide.destination === 'offer_shop' || slide.destination === 'grand_offer'
                              ? 'Visit Offer'
                              : slide.destination === 'join_voice_room'
                                ? 'Join Voice Room'
                                : slide.destination === 'events'
                                  ? 'View Event'
                                  : 'Open')}
                        </span>
                        <span aria-hidden="true">→</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
              );
            })}
          </div>

          {activeBanners.length > 1 && (
            <div className="pointer-events-none absolute inset-x-0 bottom-2 z-20 flex items-center justify-center gap-1.5">
              {activeBanners.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setBannerIndex(idx);
                  }}
                  aria-label={`Banner slide ${idx + 1}`}
                  className={`pointer-events-auto h-1.5 rounded-full transition-all ${
                    idx === bannerIndex
                      ? 'w-4 bg-white shadow'
                      : 'w-1.5 bg-white/55 hover:bg-white/80'
                  }`}
                />
              ))}
            </div>
          )}
        </section>

        {/* Four Exact Reference Shortcut Buttons — Ranking, Task, Friends, CP Couple */}
        <section className="grid grid-cols-4 gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setActiveQuickPanel('ranking')}
            aria-label="Ranking"
            className="group relative aspect-[420/386] w-full overflow-hidden rounded-[18px] shadow-[0_6px_18px_rgba(245,158,11,0.28)] transition-transform duration-150 hover:scale-[1.02] active:scale-95 focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <img
              src={resolveAssetUrl('/assets/ref_hd/home_btn_ranking.webp')}
              alt="Ranking"
              loading="eager"
              decoding="async"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover select-none"
              draggable={false}
            />
          </button>

          <button
            type="button"
            onClick={() => setActiveQuickPanel('tasks')}
            aria-label="Task"
            className="group relative aspect-[420/386] w-full overflow-hidden rounded-[18px] shadow-[0_6px_18px_rgba(37,99,235,0.28)] transition-transform duration-150 hover:scale-[1.02] active:scale-95 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <img
              src={resolveAssetUrl('/assets/ref_hd/home_btn_task.webp')}
              alt="Task"
              loading="eager"
              decoding="async"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover select-none"
              draggable={false}
            />
            {visibleDailyTasks.some((t) => t.progress >= t.target && !t.claimed) && (
              <span className="absolute top-1.5 right-1.5 z-10 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white shadow-md ring-2 ring-white/80">
                !
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveQuickPanel('friends')}
            aria-label="Friends"
            className="group relative aspect-[420/386] w-full overflow-hidden rounded-[18px] shadow-[0_6px_18px_rgba(147,51,234,0.3)] transition-transform duration-150 hover:scale-[1.02] active:scale-95 focus-visible:outline-2 focus-visible:outline-purple-400"
          >
            <img
              src={resolveAssetUrl('/assets/ref_hd/home_btn_friends.webp')}
              alt="Friends"
              loading="eager"
              decoding="async"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover select-none"
              draggable={false}
            />
            {onlineFriendsCount > 0 && (
              <span className="absolute top-1.5 right-1.5 z-10 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 font-mono-tabular text-[8.5px] font-black text-white shadow-md ring-2 ring-white/80">
                {onlineFriendsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              if (onOpenCpLife) {
                onOpenCpLife();
              } else {
                onOpenMe();
              }
            }}
            aria-label="CP Couple"
            className="group relative aspect-[420/386] w-full overflow-hidden rounded-[18px] shadow-[0_6px_18px_rgba(236,72,153,0.3)] transition-transform duration-150 hover:scale-[1.02] active:scale-95 focus-visible:outline-2 focus-visible:outline-pink-400"
          >
            <img
              src={resolveAssetUrl('/assets/ref_hd/home_btn_cp_couple.webp')}
              alt="CP Couple"
              loading="eager"
              decoding="async"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover select-none"
              draggable={false}
            />
          </button>
        </section>

        {/* Popular Games Section */}
        <GamesSection
          friends={friends}
          currentUserUid={userProfile.uid}
          currentUserName={userProfile.name}
          authToken={authToken}
          pendingGameInvite={pendingGameInvite}
          onConsumePendingGameInvite={onConsumePendingGameInvite}
          onInviteFriend={onInviteFriendToGame}
          onEarnCoins={onEarnCoins}
        />

        {/* All Online Members Card matching Reference */}
        <section className="rounded-2xl border border-violet-100 bg-white p-3.5 shadow-[0_6px_20px_rgba(30,27,75,0.06)] dark:border-white/10 dark:bg-[#151932]">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <div className="flex min-w-0 items-center gap-2">
              <span className="h-4 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-violet-500 to-purple-700" aria-hidden="true" />
              <h2 className="truncate font-display text-sm font-black text-[#1E1B4B] dark:text-white sm:text-base">
                All Online Members
              </h2>
            </div>

            <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
              <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-600 dark:text-emerald-400 sm:text-[11px]">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>Online: {liveOnlineNumber.toLocaleString()}</span>
              </span>
              <button
                type="button"
                onClick={() => setActiveQuickPanel('online_members')}
                className="inline-flex items-center gap-0.5 text-[10.5px] font-bold text-[#1E1B4B] hover:opacity-75 dark:text-slate-200 sm:text-[11px]"
              >
                <span>View All</span>
                <span aria-hidden="true">→</span>
              </button>
            </div>
          </div>

          <div className="zayro-scroll mt-3 flex gap-3 overflow-x-auto pb-1">
            {displayOnlineMembers.map((member, memberIdx) => {
              const av: AvatarConfig = {
                id: member.uid,
                uid: member.uid,
                publicId: member.publicId,
                name: member.name,
                handle: `@${member.name.toLowerCase().replace(/\s+/g, '')}`,
                photoUrl: member.photoUrl || undefined,
                equippedFrameId: member.equippedFrameId ?? null,
                isOfficialAdmin: member.isOfficialAdmin,
                skinTone: '#D69E76',
                hairColor: '#1E293B',
                robeColor: '#7C3AED',
                accentColor: '#DDD6FE',
                ornament: 'lotus',
              };
              const canJoinRoom = Boolean(member.voiceRoomId && member.voiceRoomJoinable !== false);
              return (
                <div
                  key={member.publicId || member.uid}
                  className="flex w-16 shrink-0 flex-col items-center text-center"
                >
                  <button
                    type="button"
                    onClick={() => onInspectUserById?.(member.publicId || member.uid)}
                    className={`flex w-full flex-col items-center transition-transform active:scale-95 ${
                      memberIdx === 0 ? '-mr-[2px] -mb-[3px] pr-[-1px] pb-[-1px]' : ''
                    }`}
                  >
                    <div className="relative">
                      <AvatarArt avatar={av} size={46} frameId={member.equippedFrameId ?? undefined} />
                      <span
                        className={`absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-[#151932] ${
                          member.activityStatus === 'in_voice_room'
                            ? 'bg-violet-400'
                            : member.activityStatus === 'in_game'
                              ? 'bg-amber-400'
                              : 'bg-emerald-500'
                        }`}
                        title={
                          member.activityStatus === 'in_voice_room'
                            ? 'In Voice Room'
                            : member.activityStatus === 'in_game'
                              ? 'In Game'
                              : 'Online'
                        }
                      />
                    </div>
                    <span className="mt-1 w-full truncate text-[10.5px] font-semibold text-slate-700 dark:text-slate-200">
                      {member.name}
                    </span>
                    {member.activityStatus === 'in_game' && !canJoinRoom && (
                      <span className="mt-0.5 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[8.5px] font-bold text-amber-300">
                        In Game
                      </span>
                    )}
                  </button>
                  {canJoinRoom && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onJoinRoom(member.voiceRoomId!);
                      }}
                      title={member.voiceRoomTitle ? `Join ${member.voiceRoomTitle}` : 'Join Voice Room'}
                      className="mt-1 inline-flex h-5 items-center justify-center rounded-full bg-gradient-to-r from-[#6D28D9] to-[#8B5CF6] px-2.5 text-[9.5px] font-extrabold text-white shadow-xs transition hover:brightness-110 active:scale-95"
                    >
                      Join
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* FULL-SCREEN OVERLAY: ALL ONLINE MEMBERS */}
      {activeQuickPanel === 'online_members' && (
        <div className="fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-x-clip overflow-y-auto bg-[#F8F6FF] pb-[env(safe-area-inset-bottom)] text-slate-900 dark:bg-[#0D1021] dark:text-white">
          <header className="sticky top-0 z-20 flex items-center justify-between border-b border-violet-100 bg-white/95 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur-md dark:border-white/10 dark:bg-[#131830]/95 sm:px-4">
            <button
              type="button"
              onClick={() => setActiveQuickPanel(null)}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-white/10 dark:text-white"
            >
              <ChevronLeft className="h-4.5 w-4.5" />
            </button>
            <div className="text-center">
              <h2 className="font-display text-sm font-black">All Online Members</h2>
              <p className="text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                Online Now: {liveOnlineNumber.toLocaleString()}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveQuickPanel(null)}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-white/10 dark:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          <div className="mx-auto grid w-full max-w-2xl grid-cols-1 gap-2.5 p-4 sm:grid-cols-2">
            {displayOnlineMembers.map((member) => {
              const av: AvatarConfig = {
                id: member.uid,
                uid: member.uid,
                publicId: member.publicId,
                name: member.name,
                handle: `@${member.name.toLowerCase().replace(/\s+/g, '')}`,
                photoUrl: member.photoUrl || undefined,
                equippedFrameId: member.equippedFrameId ?? null,
                isOfficialAdmin: member.isOfficialAdmin,
                skinTone: '#D69E76',
                hairColor: '#1E293B',
                robeColor: '#7C3AED',
                accentColor: '#DDD6FE',
                ornament: 'lotus',
              };
              return (
                <div
                  key={member.publicId || member.uid}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-violet-100 bg-white p-3 shadow-xs dark:border-white/10 dark:bg-[#151932]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveQuickPanel(null);
                      onInspectUserById?.(member.publicId || member.uid);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <div className="relative shrink-0">
                      <AvatarArt avatar={av} size={44} frameId={member.equippedFrameId ?? undefined} />
                      <span className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-500 dark:border-[#151932]" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-extrabold">{member.name}</div>
                      <div className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                        ID: {member.publicId}
                      </div>
                      {member.voiceRoomTitle && (
                        <div className="mt-0.5 truncate text-[10px] font-bold text-violet-600 dark:text-violet-300">
                          In Voice Room: {member.voiceRoomTitle}
                        </div>
                      )}
                    </div>
                  </button>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {member.voiceRoomId && member.voiceRoomJoinable !== false && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveQuickPanel(null);
                          onJoinRoom(member.voiceRoomId!);
                        }}
                        className="rounded-xl bg-violet-100 px-2.5 py-1.5 text-[11px] font-bold text-violet-700 hover:bg-violet-200 dark:bg-violet-500/20 dark:text-violet-200"
                      >
                        Join
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setActiveQuickPanel(null);
                        onInspectUserById?.(member.publicId || member.uid);
                      }}
                      className="rounded-xl bg-gradient-to-r from-[#6D28D9] to-[#8B5CF6] px-3 py-1.5 text-[11px] font-bold text-white"
                    >
                      Profile
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* FULL-SCREEN OVERLAY: GRAND OFFERS */}
      {activeQuickPanel === 'grand_offer' && (
        <div className="fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-x-clip overflow-y-auto bg-[#F8F6FF] pb-[env(safe-area-inset-bottom)] text-slate-900 dark:bg-[#0D1021] dark:text-white">
          <header className="sticky top-0 z-20 flex items-center justify-between border-b border-violet-100 bg-white/95 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur-md dark:border-white/10 dark:bg-[#131830]/95 sm:px-4">
            <button
              type="button"
              onClick={() => setActiveQuickPanel(null)}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-white/10 dark:text-white"
            >
              <ChevronLeft className="h-4.5 w-4.5" />
            </button>
            <div className="flex items-center gap-1.5">
              <Crown className="h-4 w-4 text-amber-500" />
              <span className="font-display text-sm font-black">Grand Offers &amp; VIP Bundles</span>
            </div>
            <button
              type="button"
              onClick={() => setActiveQuickPanel(null)}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-white/10 dark:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          <div className="mx-auto w-full max-w-xl flex-1 space-y-3.5 p-4">
            {offersLoading && liveOffers.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                Loading Grand Offers...
              </div>
            ) : liveOffers.length === 0 ? (
              <div className="rounded-3xl border border-violet-100 bg-white p-6 text-center shadow-sm dark:border-white/10 dark:bg-[#151932]">
                <Sparkles className="mx-auto h-7 w-7 text-amber-500" />
                <h3 className="mt-2 font-display text-base font-black">No Active Grand Offers</h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Check back soon for special discounted coin &amp; VIP bundles!
                </p>
              </div>
            ) : (
              liveOffers.map((offer) => {
                const usedCount = Number(offer.userPurchasedCount ?? 0);
                const limitReached = offer.purchaseLimit > 0 && usedCount >= offer.purchaseLimit;
                return (
                  <div
                    key={offer.id}
                    className="overflow-hidden rounded-3xl border border-violet-100 bg-white shadow-sm dark:border-white/10 dark:bg-[#151932]"
                  >
                    {offer.posterUrl && (
                      <img
                        src={resolveAssetUrl(offer.posterUrl)}
                        alt={offer.title}
                        className="h-36 w-full object-cover"
                      />
                    )}
                    <div className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-flex rounded-full bg-violet-100 px-2.5 py-0.5 text-[10px] font-extrabold text-violet-700 uppercase dark:bg-violet-500/20 dark:text-violet-200">
                            {offer.offerType.replace(/_/g, ' ')}
                          </span>
                          <h3 className="mt-1.5 font-display text-base font-black">{offer.title}</h3>
                          {offer.subtitle && (
                            <p className="text-xs font-semibold text-violet-600 dark:text-violet-300">
                              {offer.subtitle}
                            </p>
                          )}
                        </div>
                        <div className="text-right">
                          {offer.originalPriceInr > offer.priceInr && (
                            <div className="text-[11px] text-slate-400 line-through">
                              ₹{offer.originalPriceInr}
                            </div>
                          )}
                          <div className="font-mono-tabular text-lg font-black text-emerald-600 dark:text-emerald-400">
                            ₹{offer.priceInr}
                          </div>
                        </div>
                      </div>

                      {offer.description && (
                        <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                          {offer.description}
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {offer.coinsAmount > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-200">
                            <ZayroCoinArt size={13} />
                            +{formatCompactNumber(offer.coinsAmount)} Coins
                          </span>
                        )}
                        {offer.vipLevel > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2.5 py-1 text-[11px] font-bold text-purple-800 dark:bg-purple-500/20 dark:text-purple-200">
                            <Crown className="h-3 w-3" />
                            VIP {offer.vipLevel} ({offer.vipDays}d)
                          </span>
                        )}
                        {(offer.extraRewards || []).map((r) => (
                          <span
                            key={r.id}
                            className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-1 text-[11px] font-bold text-sky-800 dark:bg-sky-500/20 dark:text-sky-200"
                          >
                            <Gift className="h-3 w-3" />
                            {r.label}
                          </span>
                        ))}
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-3">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {offer.purchaseLimit > 0
                            ? `Purchased ${usedCount}/${offer.purchaseLimit}`
                            : 'Unlimited purchases'}
                        </span>
                        <button
                          type="button"
                          disabled={limitReached || offerBusyId === offer.id}
                          onClick={async () => {
                            if (!onPurchaseGrandOffer) return;
                            setOfferBusyId(offer.id);
                            try {
                              await onPurchaseGrandOffer(offer.id);
                              setActiveQuickPanel(null);
                            } finally {
                              setOfferBusyId(null);
                            }
                          }}
                          className="rounded-full bg-gradient-to-r from-[#6D28D9] to-[#8B5CF6] px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-110 disabled:opacity-45"
                        >
                          {limitReached
                            ? 'Limit Reached'
                            : offerBusyId === offer.id
                              ? 'Opening UPI...'
                              : `Buy Offer · ₹${offer.priceInr}`}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* FULL-SCREEN OVERLAY: EVENTS */}
      {activeQuickPanel === 'events' && (
        <div className="fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-x-clip overflow-y-auto bg-[#F8F6FF] pb-[env(safe-area-inset-bottom)] text-slate-900 dark:bg-[#0D1021] dark:text-white">
          <header className="sticky top-0 z-20 flex items-center justify-between border-b border-violet-100 bg-white/95 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur-md dark:border-white/10 dark:bg-[#131830]/95 sm:px-4">
            <button
              type="button"
              onClick={() => setActiveQuickPanel(null)}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-white/10 dark:text-white"
            >
              <ChevronLeft className="h-4.5 w-4.5" />
            </button>
            <div className="flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-violet-600 dark:text-amber-300" />
              <span className="font-display text-sm font-black">OG VELOCITY Events</span>
            </div>
            <button
              type="button"
              onClick={() => setActiveQuickPanel(null)}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-white/10 dark:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          <div className="mx-auto w-full max-w-xl flex-1 space-y-3.5 p-4">
            {eventsLoading && liveEvents.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                Loading live events...
              </div>
            ) : liveEvents.length === 0 ? (
              <div className="rounded-3xl border border-violet-100 bg-white p-6 text-center shadow-sm dark:border-white/10 dark:bg-[#151932]">
                <Sparkles className="mx-auto h-7 w-7 text-amber-500" />
                <h3 className="mt-2 font-display text-base font-black">Live Events &amp; Rewards</h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Check back soon for new tournaments, gifting challenges, and seasonal bonuses!
                </p>
                <button
                  type="button"
                  onClick={() => setActiveQuickPanel('tasks')}
                  className="mt-4 rounded-full bg-gradient-to-r from-[#6D28D9] to-[#8B5CF6] px-5 py-2 text-xs font-black text-white"
                >
                  Open Daily Tasks
                </button>
              </div>
            ) : (
              liveEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="overflow-hidden rounded-3xl border border-violet-100 bg-white shadow-sm dark:border-white/10 dark:bg-[#151932]"
                >
                  {ev.bannerUrl && (
                    <img
                      src={resolveAssetUrl(ev.bannerUrl)}
                      alt={ev.title}
                      className="h-36 w-full object-cover"
                    />
                  )}
                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-base font-black">{ev.title}</h3>
                      {ev.status && (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 uppercase dark:bg-emerald-500/20 dark:text-emerald-300">
                          {ev.status}
                        </span>
                      )}
                    </div>
                    {ev.subtitle && (
                      <p className="mt-1 text-xs font-semibold text-violet-600 dark:text-purple-200">
                        {ev.subtitle}
                      </p>
                    )}
                    {ev.description && (
                      <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                        {ev.description}
                      </p>
                    )}
                    {ev.rules && (
                      <div className="mt-2.5 rounded-xl border border-slate-200/80 bg-slate-50 p-2.5 text-[11px] text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
                        <strong className="text-slate-800 dark:text-white">Rules: </strong>
                        {ev.rules}
                      </div>
                    )}
                    {ev.participationRequirement && (
                      <div className="mt-2 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                        Requirement: {ev.participationRequirement}
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {ev.rewardCoins > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-200">
                          <ZayroCoinArt size={13} />
                          +{formatCompactNumber(ev.rewardCoins)} Coins
                        </span>
                      )}
                      {(ev.rewards || []).map((r) => (
                        <span
                          key={r.id}
                          className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-1 text-[11px] font-bold text-violet-800 dark:bg-violet-500/20 dark:text-violet-200"
                        >
                          <Gift className="h-3 w-3" />
                          {r.label}
                        </span>
                      ))}
                    </div>

                    <div className="mt-4 flex items-center justify-end gap-2">
                      {!ev.joined && onJoinEvent && (
                        <button
                          type="button"
                          disabled={eventBusyId === ev.id}
                          onClick={async () => {
                            setEventBusyId(ev.id);
                            try {
                              await onJoinEvent(ev.id);
                            } finally {
                              setEventBusyId(null);
                            }
                          }}
                          className="rounded-full bg-gradient-to-r from-[#6D28D9] to-[#8B5CF6] px-4 py-2 text-xs font-extrabold text-white shadow-sm disabled:opacity-50"
                        >
                          {eventBusyId === ev.id ? 'Joining...' : 'Join Event'}
                        </button>
                      )}
                      {ev.joined && onClaimEvent && (
                        <button
                          type="button"
                          disabled={Boolean(ev.claimed) || eventBusyId === ev.id}
                          onClick={async () => {
                            setEventBusyId(ev.id);
                            try {
                              await onClaimEvent(ev.id);
                            } finally {
                              setEventBusyId(null);
                            }
                          }}
                          className={`rounded-full px-4 py-2 text-xs font-extrabold transition ${
                            ev.claimed
                              ? 'border border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-300'
                              : 'bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 shadow-sm hover:brightness-105'
                          }`}
                        >
                          {ev.claimed
                            ? '✓ Claimed'
                            : eventBusyId === ev.id
                              ? 'Claiming...'
                              : 'Claim Reward'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* FULL-SCREEN OVERLAY: RANKING (DO NOT MODIFY RankingSection internals) */}
      {activeQuickPanel === 'ranking' && (
        <div className="fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-x-clip overflow-y-auto bg-[#030917] px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] text-white sm:p-4">
          <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-start">
            <Suspense fallback={<div className="py-12 text-center text-xs text-slate-400">Loading rankings...</div>}>
              <RankingSection
                userProfile={userProfile}
                userVipLevel={vipLevel}
                userCharm={charm}
                userVipGrowth={vipGrowth}
                userGiftsGivenCoins={userGiftsGivenCoins}
                rooms={rooms}
                authToken={authToken}
                onClose={() => setActiveQuickPanel(null)}
                onInspectUser={onInspectUser}
                onInspectUserById={onInspectUserById}
                onJoinRoom={(roomId) => {
                  setActiveQuickPanel(null);
                  onJoinRoom(roomId);
                }}
                onGetGifts={() => {
                  setActiveQuickPanel(null);
                  if (rooms[0]) {
                    onJoinRoom(rooms[0].id);
                  } else {
                    onOpenShop();
                  }
                }}
              />
            </Suspense>
          </div>
        </div>
      )}

      {/* FULL-SCREEN OVERLAY: DAILY TASKS matching exact Light/Dark Reference */}
      {activeQuickPanel === 'tasks' && (() => {
        const doneCount = visibleDailyTasks.filter((t) => t.claimed || t.progress >= t.target).length;
        const pct = Math.min(100, Math.round((doneCount / Math.max(1, visibleDailyTasks.length)) * 100));
        return (
          <div className="fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-x-clip overflow-y-auto bg-gradient-to-b from-[#F8F6FF] via-[#F1EEFF] to-[#EAEBF8] pb-[env(safe-area-inset-bottom)] text-slate-900 dark:bg-gradient-to-b dark:from-[#120E24] dark:via-[#0D0A1A] dark:to-[#080612] dark:text-white">
            <header className="sticky top-0 z-20 flex items-center justify-between border-b border-violet-100/80 bg-white/95 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur-md dark:border-white/10 dark:bg-[#131830]/95 sm:px-4">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveQuickPanel(null)}
                  aria-label="Back"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <span className="font-display text-lg font-black text-[#1E1B4B] dark:text-white">
                  Daily Task
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-[#FFF7DC] px-3 py-1 font-mono-tabular text-xs font-black text-slate-900 dark:border-amber-400/30 dark:bg-[#1B1633] dark:text-amber-300">
                  <ZayroCoinArt size={15} />
                  <span>{formattedCoins}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveQuickPanel(null)}
                  aria-label="Close Daily Task"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>
            </header>

            <div className="mx-auto w-full max-w-xl flex-1 space-y-3.5 p-3.5 sm:p-5">
              {/* Clean Daily Task Heading */}
              <div className="pt-1 text-center">
                <h2 className="font-display text-xl font-black tracking-tight text-[#1E1B4B] dark:text-white">
                  Daily Task
                </h2>
              </div>

              {/* White Today's tasks + 3 Chests Container matching Reference */}
              <div className="rounded-3xl border border-violet-100 bg-white px-4 pt-4 pb-3.5 shadow-[0_8px_24px_rgba(30,27,75,0.06)] dark:border-white/10 dark:bg-[#151932]">
                <div className="flex items-center text-sm font-black text-[#1E1B4B] dark:text-white">
                  <span>
                    Today&apos;s tasks{' '}
                    <strong className="font-mono-tabular text-base font-black text-violet-600 dark:text-violet-300">
                      {doneCount}/{visibleDailyTasks.length}
                    </strong>
                  </span>
                </div>

                <div className="relative mt-3 grid grid-cols-3 gap-2 text-center sm:gap-3">
                  {/* Horizontal Progress Rail behind chests */}
                  <div className="pointer-events-none absolute top-[43%] right-8 left-8 h-2 -translate-y-1/2 overflow-hidden rounded-full bg-violet-100 dark:bg-[#231942]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#A855F7] to-[#7C3AED] transition-all duration-500"
                      style={{ width: `${Math.max(doneCount > 0 ? 12 : 4, pct)}%` }}
                    />
                  </div>

                  {[
                    {
                      step: 2,
                      requiredCount: Math.min(2, Math.max(1, visibleDailyTasks.length)),
                      label: '500',
                      isGift: false,
                      rewardCoins: 500,
                      lockedImg: resolveAssetUrl('/assets/chests/chest_1_locked.webp'),
                      openedImg: resolveAssetUrl('/assets/chests/chest_1_opened.webp'),
                      unlocked: doneCount >= Math.min(2, Math.max(1, visibleDailyTasks.length)),
                    },
                    {
                      step: 5,
                      requiredCount: Math.min(5, Math.max(1, visibleDailyTasks.length)),
                      label: '10K',
                      isGift: false,
                      rewardCoins: 10000,
                      lockedImg: resolveAssetUrl('/assets/chests/chest_2_locked.webp'),
                      openedImg: resolveAssetUrl('/assets/chests/chest_2_opened.webp'),
                      unlocked: doneCount >= Math.min(5, Math.max(1, visibleDailyTasks.length)),
                    },
                    {
                      step: 8,
                      requiredCount: Math.min(8, Math.max(1, visibleDailyTasks.length)),
                      label: 'Gift',
                      isGift: true,
                      rewardCoins: 25000,
                      lockedImg: resolveAssetUrl('/assets/chests/chest_3_locked.webp'),
                      openedImg: resolveAssetUrl('/assets/chests/chest_3_opened.webp'),
                      unlocked: doneCount >= Math.min(8, Math.max(1, visibleDailyTasks.length)),
                    },
                  ].map((chest) => {
                    const isChestClaimed = claimedTaskChests.includes(chest.step);
                    const canClaimChest = chest.unlocked && !isChestClaimed;
                    return (
                      <button
                        key={chest.step}
                        type="button"
                        disabled={!canClaimChest}
                        onClick={() => onClaimTaskChest?.(chest.step, chest.rewardCoins)}
                        className="group relative z-10 flex flex-col items-center disabled:cursor-default"
                      >
                        <div className="flex h-14 w-full items-center justify-center sm:h-16">
                          <img
                            src={isChestClaimed ? chest.openedImg : chest.lockedImg}
                            alt={`Chest ${chest.step}`}
                            className={`h-13 w-auto object-contain transition-transform sm:h-14 ${
                              canClaimChest ? 'scale-105 group-hover:scale-110' : ''
                            }`}
                            draggable={false}
                          />
                        </div>
                        <span
                          className="mt-1 inline-flex min-w-14 items-center justify-center bg-[#2E3A59] px-3 py-0.5 font-mono-tabular text-xs font-black text-white dark:bg-[#2A2D4F]"
                          style={{
                            clipPath: 'polygon(14% 0%, 86% 0%, 100% 50%, 86% 100%, 14% 100%, 0% 50%)',
                          }}
                        >
                          {chest.step}
                        </span>
                        <span className="mt-1 inline-flex items-center gap-1 text-xs font-black text-slate-900 dark:text-slate-100">
                          {chest.isGift ? (
                            <>
                              <span aria-hidden="true">🎁</span>
                              <span>{chest.label}</span>
                            </>
                          ) : (
                            <>
                              <ZayroCoinArt size={14} />
                              <span>{chest.label}</span>
                            </>
                          )}
                        </span>
                        {isChestClaimed ? (
                          <span className="mt-1.5 inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-extrabold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                            ✓ Claimed
                          </span>
                        ) : canClaimChest ? (
                          <span className="mt-1.5 inline-flex items-center rounded-full bg-[#FACC15] px-4 py-1 text-[11px] font-black text-slate-950 shadow-xs hover:bg-amber-300">
                            Claim
                          </span>
                        ) : (
                          <span className="mt-1.5 inline-flex items-center rounded-full bg-[#E8ECF4] px-3.5 py-1 text-[11px] font-bold text-slate-500 dark:bg-white/10 dark:text-slate-400">
                            Waiting
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Clean White Daily Task Rows (NO timer, NO Add a Friend, NO 0/1 counters) */}
              <div className="space-y-2.5">
                {visibleDailyTasks.map((task) => {
                  const ready = task.progress >= task.target && !task.claimed;
                  return (
                    <div
                      key={task.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-violet-100 bg-white px-3.5 py-3.5 shadow-[0_4px_14px_rgba(30,27,75,0.04)] dark:border-white/10 dark:bg-[#151932]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {(() => {
                          const coverSrc = resolveAssetUrl(
                            getDailyTaskCoverUrl(task.id, task.coverImageUrl)
                          );
                          const isCutoutEmote = coverSrc.includes('/emotes/') || coverSrc.includes('/cutouts/');
                          return (
                            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-violet-200/80 bg-[#F4F0FF] shadow-xs dark:border-white/15 dark:bg-[#1E1A38]">
                              <img
                                src={coverSrc}
                                alt={task.title}
                                loading="lazy"
                                decoding="async"
                                className={`h-full w-full ${
                                  isCutoutEmote ? 'object-contain p-1.5' : 'object-cover'
                                }`}
                                draggable={false}
                              />
                            </div>
                          );
                        })()}
                        <div className="min-w-0">
                          <div className="text-[14px] font-black text-[#1E1B4B] dark:text-white">
                            {task.title}
                          </div>
                          {task.subtitle && (
                            <div className="mt-0.5 text-[11.5px] leading-snug text-slate-600 dark:text-slate-300">
                              {task.subtitle}
                            </div>
                          )}
                          <div className="mt-1 inline-flex items-center gap-1 font-mono-tabular text-xs font-extrabold text-rose-600 dark:text-amber-300">
                            <ZayroCoinArt size={15} />
                            <span>x{task.rewardCoins.toLocaleString()}</span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!ready && !task.claimed}
                        onClick={() => {
                          if (task.claimed) {
                            setUnboxedTaskPreview(task);
                            return;
                          }
                          if (ready) {
                            onClaimTask(task.id);
                          }
                        }}
                        className={`min-h-[36px] min-w-[82px] shrink-0 rounded-full px-4 py-1.5 text-xs font-extrabold transition ${
                          task.claimed
                            ? 'border border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-300'
                            : ready
                              ? 'bg-gradient-to-r from-[#FACC15] to-[#F59E0B] text-slate-950 shadow-sm hover:brightness-105'
                              : 'bg-[#ECEFF6] text-slate-500 dark:bg-white/10 dark:text-slate-400'
                        }`}
                      >
                        {task.claimed ? 'Claimed' : ready ? 'Claim' : 'Waiting'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {unboxedTaskPreview && (
              <div
                onClick={() => setUnboxedTaskPreview(null)}
                role="presentation"
                className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs dark:bg-black/75"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-xs rounded-3xl border border-amber-300 bg-white p-5 text-center text-slate-900 shadow-2xl dark:border-amber-400/45 dark:bg-[#151932] dark:text-white"
                >
                  <div className="mx-auto h-16 w-16 overflow-hidden rounded-2xl border border-amber-300 bg-amber-50 shadow-sm dark:border-amber-400/50 dark:bg-amber-500/20">
                    <img
                      src={resolveAssetUrl(
                        getDailyTaskCoverUrl(unboxedTaskPreview.id, unboxedTaskPreview.coverImageUrl)
                      )}
                      alt={unboxedTaskPreview.title}
                      className="h-full w-full object-cover"
                      draggable={false}
                    />
                  </div>
                  <h3 className="mt-3 font-display text-base font-extrabold text-amber-700 dark:text-amber-200">
                    Reward Claimed
                  </h3>
                  <p className="mt-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {unboxedTaskPreview.title}
                  </p>
                  <div className="mt-3 rounded-2xl border border-emerald-300 bg-emerald-50 px-3 py-2 font-mono-tabular text-sm font-black text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-300">
                    +{unboxedTaskPreview.rewardCoins.toLocaleString()} Coins Credited
                  </div>
                  <button
                    type="button"
                    onClick={() => setUnboxedTaskPreview(null)}
                    className="mt-4 w-full rounded-xl bg-gradient-to-r from-[#6D28D9] to-[#8B5CF6] py-2 text-xs font-black text-white"
                  >
                    Close
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* FULL-SCREEN OVERLAY: FRIENDS */}
      {activeQuickPanel === 'friends' && (
        <div className="fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-x-clip overflow-y-auto bg-[#F8F6FF] pb-[env(safe-area-inset-bottom)] text-slate-900 dark:bg-[#0D1021] dark:text-white">
          <header className="sticky top-0 z-20 flex items-center justify-between border-b border-violet-100 bg-white/95 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur-md dark:border-white/10 dark:bg-[#131830]/95 sm:px-4">
            <button
              type="button"
              onClick={() => setActiveQuickPanel(null)}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-white/10 dark:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Back</span>
            </button>
            <div className="flex items-center gap-1.5">
              <Users className="h-4 w-4 text-violet-600 dark:text-violet-300" />
              <span className="font-display text-sm font-extrabold">
                Friends ({onlineFriendsCount} Online / {friends.length})
              </span>
            </div>
            <div className="w-16" />
          </header>

          <div className="mx-auto w-full max-w-3xl flex-1 space-y-4 p-4 sm:p-6">
            <div className="rounded-3xl border border-violet-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#151932]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold">Your Friends</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Tap any friend to open their Profile Page or add by User ID
                  </p>
                </div>
                <form onSubmit={handleFriendSearch} className="flex w-full items-center gap-2 sm:w-auto">
                  <div className="relative min-w-0 flex-1 sm:w-52 sm:flex-none">
                    <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={friendSearchUid}
                      onChange={(e) => setFriendSearchUid(e.target.value)}
                      placeholder="Enter User ID (e.g. 100001)"
                      className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 placeholder-slate-400 focus:border-violet-500 focus:outline-none dark:border-white/15 dark:bg-[#0D1021] dark:text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D28D9] to-[#8B5CF6] px-4 py-2 text-xs font-extrabold text-white hover:brightness-105"
                  >
                    <UserPlus className="h-4 w-4" />
                    Add Friend
                  </button>
                </form>
              </div>
              {friendNotice && (
                <p className="mt-2.5 text-xs font-semibold text-violet-600 dark:text-cyan-300">
                  {friendNotice}
                </p>
              )}
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {sortedFriends.map((fr) => {
                  const friendAvatar: AvatarConfig = {
                    id: fr.avatarId || fr.uid,
                    uid: fr.uid,
                    publicId: fr.publicId || fr.uid,
                    name: fr.name,
                    handle: `@${fr.name.toLowerCase().replace(/\s+/g, '')}`,
                    photoUrl: fr.photoUrl,
                    equippedFrameId: fr.equippedFrameId ?? null,
                    isOfficialAdmin: fr.isOfficialAdmin,
                    skinTone: '#D69E76',
                    hairColor: '#1E293B',
                    robeColor: '#7C3AED',
                    accentColor: '#DDD6FE',
                    ornament: 'lotus',
                  };
                  const rawStatus = String(fr.activityStatus || fr.status || '').toLowerCase();
                  const inVoice = Boolean(fr.voiceRoomUid) || rawStatus === 'in voice room';
                  const inGame =
                    !inVoice &&
                    (Boolean(fr.gameActivity) || rawStatus === 'in game' || rawStatus.includes('game'));
                  const isOnlineNow = !inVoice && !inGame && (Boolean(fr.online) || rawStatus === 'online');
                  const displayStatusLabel = inVoice
                    ? 'In Voice Room'
                    : inGame
                      ? 'In Game'
                      : isOnlineNow
                        ? 'Online'
                        : 'Offline';
                  const canJoinFriendVoice = inVoice && Boolean(fr.voiceRoomUid) && fr.voiceRoomJoinable !== false;
                  const canJoinFriendGame = inGame && Boolean(fr.gameActivity) && fr.gameActivity?.joinable !== false;
                  return (
                    <div
                      key={fr.uid}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-violet-100 bg-[#F8F6FF] px-3.5 py-3 transition-colors hover:border-violet-300 dark:border-white/10 dark:bg-[#1C2142] dark:hover:border-violet-400/50"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (onInspectUserById) {
                            onInspectUserById(fr.uid);
                            return;
                          }
                          onInspectUser({
                            avatar: friendAvatar,
                            vipLevel: fr.vipLevel ?? 0,
                            charm: 0,
                            cpPartner: null,
                            ringNumber: 0,
                            lastSeenAt: fr.lastSeenAt,
                            online: Boolean(fr.online || inVoice || inGame),
                            friendStatus: 'friends',
                            roomId: rooms.find((r) => r.uid === fr.voiceRoomUid)?.id,
                            roomTitle: rooms.find((r) => r.uid === fr.voiceRoomUid)?.title,
                          });
                        }}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <div className="relative shrink-0">
                          <AvatarArt avatar={friendAvatar} size={42} frameId={fr.equippedFrameId ?? undefined} />
                          {(isOnlineNow || inVoice || inGame) && (
                            <span className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500 dark:border-[#1C2142]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-sm font-semibold">
                            <span className="truncate">{fr.name}</span>
                            {fr.bondTag && (
                              <span className="shrink-0 text-xs text-rose-500 dark:text-rose-300">
                                {fr.bondTag}
                              </span>
                            )}
                          </div>
                          <div className="font-mono-tabular text-[11px] text-violet-600 dark:text-cyan-300">
                            ID: {fr.publicId || fr.uid}
                          </div>
                        </div>
                      </button>

                      {canJoinFriendVoice ? (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveQuickPanel(null);
                            onJoinRoom(fr.voiceRoomUid!);
                          }}
                          title={fr.voiceRoomTitle ? `Join ${fr.voiceRoomTitle}` : 'Join Voice Room'}
                          className="shrink-0 rounded-full bg-violet-600 px-3 py-1 text-[11px] font-bold text-white shadow-xs hover:bg-violet-700"
                        >
                          In Voice Room
                        </button>
                      ) : canJoinFriendGame && fr.gameActivity ? (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveQuickPanel(null);
                            onJoinFriendGame?.(fr.gameActivity!);
                          }}
                          title={`Open ${fr.gameActivity.gameLabel}`}
                          className="shrink-0 rounded-full bg-amber-500 px-3 py-1 text-[11px] font-bold text-slate-950 shadow-xs hover:bg-amber-400"
                        >
                          In Game
                        </button>
                      ) : (
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                            displayStatusLabel === 'Offline'
                              ? 'bg-slate-200/70 text-slate-500 dark:bg-white/5 dark:text-slate-400'
                              : inVoice
                                ? 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200'
                                : inGame
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200'
                                  : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                          }`}
                        >
                          {displayStatusLabel}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FULL-SCREEN OVERLAY: QUICK SHOP */}
      {activeQuickPanel === 'shop' && (
        <div className="fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-x-clip overflow-y-auto bg-[#F8F6FF] pb-[env(safe-area-inset-bottom)] text-slate-900 dark:bg-[#0D1021] dark:text-white">
          <header className="sticky top-0 z-20 flex items-center justify-between border-b border-violet-100 bg-white/95 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur-md dark:border-white/10 dark:bg-[#131830]/95 sm:px-4">
            <button
              type="button"
              onClick={() => setActiveQuickPanel(null)}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-white/10 dark:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Back</span>
            </button>

            <div className="flex items-center gap-1.5">
              <Crown className="h-4 w-4 text-amber-500" />
              <span className="font-display text-lg font-black text-violet-700 dark:text-amber-300">
                Shop
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setActiveQuickPanel(null);
                onOpenShop();
              }}
              className="rounded-full bg-gradient-to-r from-[#6D28D9] to-[#8B5CF6] px-3 py-1.5 text-xs font-extrabold text-white"
            >
              Full Shop
            </button>
          </header>

          <div className="mx-auto w-full max-w-3xl flex-1 space-y-4 p-4 sm:p-6">
            {shopNotice && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-200">
                {shopNotice}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', label: 'All Items' },
                  { id: 'ring', label: 'Rings' },
                  { id: 'frame', label: 'Frames (3 Days)' },
                  { id: 'entry', label: 'Entry Effects' },
                  { id: 'inventory', label: `Inventory (${ownedItemIds.length})` },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setFullShopCat(cat.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                    fullShopCat === cat.id
                      ? 'bg-gradient-to-r from-[#6D28D9] to-[#8B5CF6] text-white shadow-sm'
                      : 'border border-violet-100 bg-white text-slate-700 hover:bg-violet-50 dark:border-white/10 dark:bg-[#151932] dark:text-slate-300'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {fullShopItems.map((item) => {
                const owned = ownedItemIds.includes(item.id);
                const equipped = equippedItems[item.category] === item.id;
                const canAfford = coins >= item.priceCoins;
                return (
                  <div
                    key={item.id}
                    className="flex flex-col items-center justify-between rounded-2xl border border-violet-100 bg-white p-2.5 text-center shadow-xs dark:border-white/10 dark:bg-[#151932]"
                  >
                    <div className="line-clamp-1 w-full text-[11px] font-extrabold text-slate-900 dark:text-white">
                      {item.name}
                    </div>
                    <div className="my-2 flex h-14 items-center justify-center">
                      {item.ringNumber ? (
                        <RingSpriteArt ringNumber={item.ringNumber} size={54} alt={item.name} />
                      ) : item.seatFrameNumber ? (
                        <SeatFrameSpriteArt frameNumber={item.seatFrameNumber} size={52} alt={item.name} />
                      ) : (
                        <Sparkles className="h-7 w-7" style={{ color: item.previewColor }} />
                      )}
                    </div>
                    {(owned && fullShopCat === 'inventory') || item.durationDays ? (
                      <span className="mb-1 rounded-full bg-violet-50 px-2 py-0.5 text-[9px] font-bold text-violet-700 dark:bg-white/10 dark:text-slate-300">
                        {owned && fullShopCat === 'inventory'
                          ? formatItemDuration(ownedItemExpiries[item.id], item.durationDays)
                          : `${item.durationDays} Days`}
                      </span>
                    ) : null}
                    {owned ? (
                      <button
                        type="button"
                        onClick={() => {
                          onEquipShopItem?.(item);
                          setShopNotice(`Equipped ${item.name}!`);
                        }}
                        className={`w-full rounded-full py-1.5 text-[10.5px] font-extrabold ${
                          equipped
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/25 dark:text-emerald-200'
                            : 'bg-gradient-to-r from-[#6D28D9] to-[#8B5CF6] text-white'
                        }`}
                      >
                        {equipped ? (
                          <span className="inline-flex items-center gap-0.5">
                            <Check className="h-3 w-3" /> Equipped
                          </span>
                        ) : (
                          'Equip'
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAfford || !onBuyShopItem}
                        onClick={() => {
                          if (!onBuyShopItem) {
                            setActiveQuickPanel(null);
                            onOpenShop();
                            return;
                          }
                          onBuyShopItem(item);
                          setShopNotice(`Unlocked ${item.name}!`);
                        }}
                        className="inline-flex w-full items-center justify-center gap-1 rounded-full bg-gradient-to-r from-[#6D28D9] to-[#8B5CF6] py-1.5 font-mono-tabular text-[10.5px] font-extrabold text-white disabled:opacity-45"
                      >
                        <ZayroCoinArt size={12} />
                        <span>{formatCompactNumber(item.priceCoins)}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
