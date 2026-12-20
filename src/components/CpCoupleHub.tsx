import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Calendar,
  Camera,
  Check,
  ChevronRight,
  Crown,
  Gem,
  Gift,
  Heart,
  History,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  AvatarConfig,
  CpDashboardSnapshot,
  CpGiftsResponse,
  CpHistoryEntry,
  CpLeaderboardEntry,
  CpLeaderboardResponse,
  CpMomentItem,
  CpRequest,
  CpTitleItem,
  CpVoiceRoomSummary,
  FriendRecord,
  ShopItem,
  VirtualGift,
  VoiceRoom,
} from '../types';
import { CP_LEVELS, getCpLevelInfo } from '../data/zayroData';
import { RingSpriteArt } from '../graphics/SpriteArtwork';
import { resolveAssetUrl } from '../utils/assetUrl';
import { uploadImageAsset } from '../utils/mediaUpload';
import { formatCompactNumber } from '../utils/numberFormat';
import { CpFindRadarFlow } from './CpFindRadarFlow';
import { CpMilestoneHearts } from './CpMilestoneHearts';
import { CpSoulRealmDashboard, type RealmNavTab } from './CpSoulRealmDashboard';

export type CpSubView =
  | 'overview'
  | 'rings'
  | 'gifts'
  | 'moments'
  | 'room'
  | 'titles'
  | 'history'
  | 'leaderboard'
  | 'milestones';

interface SearchedUserResult {
  uid: string;
  publicId: string;
  name: string;
  photoUrl?: string | null;
  vipLevel?: number;
  cpPartner?: { partnerName?: string } | null;
}

export interface CpCoupleHubProps {
  authToken?: string | null;
  userProfile: AvatarConfig;
  coins: number;
  friends: FriendRecord[];
  shopItems: ShopItem[];
  ownedItemIds: string[];
  equippedItems: Partial<Record<string, string>>;
  ringCpRemainingById: Record<string, number>;
  cpRequests: CpRequest[];
  gifts: VirtualGift[];
  rooms: VoiceRoom[];
  activeRoom?: VoiceRoom | null;
  isMicMuted?: boolean;
  onOpenRingBox: () => void;
  onOpenShopRings: () => void;
  onBuyShopItem: (item: ShopItem) => void;
  onEquipShopItem: (item: ShopItem) => void;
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
  onSendGift?: (
    gift: VirtualGift,
    recipientName: string,
    quantity?: number,
    recipientUid?: string,
    customMessage?: string,
    opts?: { dmPeerUid?: string }
  ) => void;
  onJoinRoom?: (roomId: string) => void;
  onOpenCreateRoom?: () => void;
  onInspectUserById?: (publicId: string) => void;
  onOpenCpDetailCard?: () => void;
  onOpenDirectChat?: (publicId: string) => void;
  onBackToProfile?: () => void;
  onBuyRingForCpTarget?: (target: { publicId: string; name: string }) => void;
  autoOpenCpTargetPublicId?: string | null;
  onClearAutoOpenCpTarget?: () => void;
  cpRealtimeTick?: number;
  onNotice?: (message: string) => void;
  children?: React.ReactNode;
}

function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatDateTimeShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function AvatarCircle({
  name,
  photoUrl,
  size = 56,
  online,
  accent = 'cyan',
}: {
  name: string;
  photoUrl?: string | null;
  size?: number;
  online?: boolean;
  accent?: 'cyan' | 'rose' | 'amber';
}) {
  const borderClass =
    accent === 'rose'
      ? 'border-rose-400/50'
      : accent === 'amber'
      ? 'border-amber-400/50'
      : 'border-cyan-400/45';
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <div
        className={`flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 ${borderClass} bg-slate-200 dark:bg-[#0A101D]`}
      >
        {photoUrl ? (
          <img
            src={resolveAssetUrl(photoUrl)}
            alt={name}
            className="h-full w-full object-cover"
          />
        ) : (
          <span className="font-display text-sm font-bold text-slate-700 dark:text-slate-200">
            {(name || 'P').slice(0, 2).toUpperCase()}
          </span>
        )}
      </div>
      {online && (
        <span
          title="Online"
          className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-400 dark:border-[#0D1526]"
        />
      )}
    </div>
  );
}

function getRingRarityLabel(ring: ShopItem): string {
  const v = String(ring.styleVariant || '').toLowerCase();
  const num = Number(ring.ringNumber ?? 1);
  if (v.includes('mythic') || num >= 8) return 'Mythic';
  if (v.includes('legend') || num >= 6) return 'Legendary';
  if (v.includes('epic') || num >= 4) return 'Epic';
  if (v.includes('rare') || num >= 2) return 'Rare';
  return 'Royal';
}

function AnniversarySunsetBackdrop() {
  return (
    <svg
      viewBox="0 0 420 110"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 h-full w-full select-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="annivSky" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#121A36" />
          <stop offset="32%" stopColor="#262552" />
          <stop offset="56%" stopColor="#6D3B68" />
          <stop offset="72%" stopColor="#D97757" />
          <stop offset="86%" stopColor="#3D2C66" />
          <stop offset="100%" stopColor="#1B1E46" />
        </linearGradient>
        <radialGradient id="annivSun" cx="62%" cy="62%" r="32%">
          <stop offset="0%" stopColor="#FFF7D6" stopOpacity="0.98" />
          <stop offset="30%" stopColor="#FDBA74" stopOpacity="0.82" />
          <stop offset="68%" stopColor="#EC4899" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#1E1B4B" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="annivLeftScrim" x1="0%" y1="50%" x2="100%" y2="50%">
          <stop offset="0%" stopColor="#121A35" stopOpacity="0.96" />
          <stop offset="36%" stopColor="#151D3B" stopOpacity="0.78" />
          <stop offset="58%" stopColor="#151D3B" stopOpacity="0.12" />
          <stop offset="84%" stopColor="#191D42" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#151B3B" stopOpacity="0.72" />
        </linearGradient>
      </defs>

      {/* Twilight sunset sky */}
      <rect width="420" height="110" fill="url(#annivSky)" />
      {/* Glowing sun */}
      <rect width="420" height="110" fill="url(#annivSun)" />
      <circle cx="262" cy="70" r="22" fill="#FEF3C7" opacity="0.88" />

      {/* Soft distant hills */}
      <path
        d="M 110 110 Q 175 74, 240 88 T 365 78 L 420 88 L 420 110 Z"
        fill="#281E47"
        opacity="0.72"
      />
      <path
        d="M 135 110 Q 210 86, 285 95 T 420 90 L 420 110 Z"
        fill="#161430"
        opacity="0.88"
      />

      {/* Tiny distant birds in the twilight sky */}
      <path
        d="M 204 42 Q 207 39 210 42 Q 213 39 216 42"
        fill="none"
        stroke="#271B42"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.75"
      />
      <path
        d="M 294 31 Q 296 29 298 31 Q 300 29 302 31"
        fill="none"
        stroke="#271B42"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.65"
      />

      {/* Romantic couple silhouette embracing against the sunset */}
      <g fill="#120F24">
        {/* Left partner silhouette */}
        <circle cx="239" cy="48" r="10.5" />
        <path d="M 218 110 C 218 82, 224 63, 238 61 C 248 60, 256 68, 260 80 L 263 110 Z" />
        {/* Right partner silhouette leaning gently */}
        <circle cx="261" cy="54" r="9.2" />
        <path d="M 248 110 C 249 85, 253 68, 262 66 C 272 65, 280 76, 284 110 Z" />
        {/* Hair flowing highlight */}
        <path d="M 268 55 C 276 62, 279 74, 278 88 L 268 85 Z" />
      </g>

      {/* Left/right scrim so foreground typography & button stay razor sharp */}
      <rect width="420" height="110" fill="url(#annivLeftScrim)" />
    </svg>
  );
}

export const CpCoupleHub: React.FC<CpCoupleHubProps> = ({
  authToken,
  userProfile,
  coins,
  friends,
  shopItems,
  ownedItemIds,
  equippedItems,
  ringCpRemainingById,
  cpRequests,
  gifts,
  rooms,
  activeRoom,
  isMicMuted,
  onOpenRingBox,
  onOpenShopRings,
  onBuyShopItem,
  onEquipShopItem,
  onProposeCp,
  onRespondCpRequest,
  onCancelCpRequest,
  onBreakCp,
  onSendGift,
  onJoinRoom,
  onOpenCreateRoom,
  onInspectUserById,
  onOpenCpDetailCard,
  onOpenDirectChat,
  onBackToProfile,
  onBuyRingForCpTarget,
  autoOpenCpTargetPublicId,
  onClearAutoOpenCpTarget,
  cpRealtimeTick = 0,
  onNotice,
  children,
}) => {
  const apiFetch = useCallback(
    (input: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers || {});
      if (authToken && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${authToken}`);
      }
      return fetch(input, {
        ...init,
        credentials: 'include',
        headers,
      });
    },
    [authToken]
  );

  const [subView, setSubView] = useState<CpSubView>('overview');
  const [realmTab, setRealmTab] = useState<RealmNavTab>('overview');
  const [showAllMilestones, setShowAllMilestones] = useState(false);
  const [showAnniversaryModal, setShowAnniversaryModal] = useState(false);

  // Server snapshot state
  const [dashboard, setDashboard] = useState<CpDashboardSnapshot | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  // Proposal 3-step flow state
  const [showPartnerSearch, setShowPartnerSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchedUserResult[]>([]);
  const [cpTargetUid, setCpTargetUid] = useState('');
  const [cpTargetName, setCpTargetName] = useState('');
  const [cpTargetPhoto, setCpTargetPhoto] = useState<string | null>(null);
  const [cpRingNumber, setCpRingNumber] = useState<number>(1);
  const [showConfirmProposalModal, setShowConfirmProposalModal] = useState(false);
  const [cancellingProposalId, setCancellingProposalId] = useState<string | null>(null);

  // Unbind confirmation modal
  const [showEndCpModal, setShowEndCpModal] = useState(false);
  const [endingCp, setEndingCp] = useState(false);

  // Anniversary celebration state
  const [celebratingAnniv, setCelebratingAnniv] = useState(false);

  // Gifts subpage state
  const [giftsData, setGiftsData] = useState<CpGiftsResponse | null>(null);
  const [giftsLoading, setGiftsLoading] = useState(false);
  const [giftsError, setGiftsError] = useState<string | null>(null);
  const [giftsTab, setGiftsTab] = useState<'received' | 'given'>('received');
  const [showSendGiftModal, setShowSendGiftModal] = useState(false);
  const [selectedGiftId, setSelectedGiftId] = useState<string>('');
  const [giftQty, setGiftQty] = useState<number>(1);
  const [giftNote, setGiftNote] = useState('');
  const [sendingGift, setSendingGift] = useState(false);

  // Moments subpage state (photo-only)
  const [momentsList, setMomentsList] = useState<CpMomentItem[]>([]);
  const [momentsLoading, setMomentsLoading] = useState(false);
  const [momentsError, setMomentsError] = useState<string | null>(null);
  const [showAddMomentModal, setShowAddMomentModal] = useState(false);
  const [momentCaption, setMomentCaption] = useState('');
  const [momentFile, setMomentFile] = useState<File | null>(null);
  const [momentPreviewUrl, setMomentPreviewUrl] = useState<string | null>(null);
  const [momentUploadPct, setMomentUploadPct] = useState(0);
  const [momentSubmitting, setMomentSubmitting] = useState(false);
  const [momentFormError, setMomentFormError] = useState<string | null>(null);
  const [activeMomentViewer, setActiveMomentViewer] = useState<CpMomentItem | null>(null);
  const [deletingMomentId, setDeletingMomentId] = useState<string | null>(null);
  const momentFileInputRef = useRef<HTMLInputElement | null>(null);

  // Room subpage state
  const [coupleRoomData, setCoupleRoomData] = useState<CpVoiceRoomSummary | null>(null);
  const [roomLoading, setRoomLoading] = useState(false);

  // Titles subpage state
  const [titlesList, setTitlesList] = useState<CpTitleItem[]>([]);
  const [titlesLoading, setTitlesLoading] = useState(false);
  const [titlesError, setTitlesError] = useState<string | null>(null);
  const [equippingTitleKey, setEquippingTitleKey] = useState<string | null>(null);

  // History subpage state
  const [historyList, setHistoryList] = useState<CpHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // Leaderboard subpage state (Daily Top 10 IST)
  const [leaderboardList, setLeaderboardList] = useState<CpLeaderboardEntry[]>([]);
  const [leaderboardMyRank, setLeaderboardMyRank] = useState<number | null>(null);
  const [leaderboardMyDailyExp, setLeaderboardMyDailyExp] = useState<number>(0);
  const [leaderboardTotal, setLeaderboardTotal] = useState<number>(0);
  const [leaderboardIstDate, setLeaderboardIstDate] = useState<string>('');
  const [leaderboardIsToday, setLeaderboardIsToday] = useState<boolean>(true);
  const [leaderboardAvailableDates, setLeaderboardAvailableDates] = useState<string[]>([]);
  const [selectedLeaderboardDate, setSelectedLeaderboardDate] = useState<string | undefined>(undefined);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);

  // Derived rings catalog
  const allRingItems = useMemo(
    () =>
      shopItems
        .filter((i) => i.category === 'ring')
        .sort((a, b) => (a.ringNumber ?? 999) - (b.ringNumber ?? 999)),
    [shopItems]
  );

  const ownedRings = useMemo(
    () => allRingItems.filter((r) => ownedItemIds.includes(r.id)),
    [allRingItems, ownedItemIds]
  );

  const cpAvailableRings = useMemo(
    () => ownedRings.filter((r) => (ringCpRemainingById[r.id] ?? 1) > 0),
    [ownedRings, ringCpRemainingById]
  );

  const equippedRing = useMemo(
    () => allRingItems.find((r) => r.id === equippedItems.ring) ?? null,
    [allRingItems, equippedItems.ring]
  );

  const selectedBondRing = useMemo(() => {
    const exact = cpAvailableRings.find((r) => (r.ringNumber ?? 1) === cpRingNumber);
    return exact ?? cpAvailableRings[0] ?? null;
  }, [cpAvailableRings, cpRingNumber]);

  const hasActiveCp = Boolean(userProfile.cpPartner || dashboard?.hasActiveCp);
  const activePartnerUid =
    dashboard?.partner?.publicId || userProfile.cpPartner?.partnerUid || '';
  const activePartnerName =
    dashboard?.partner?.name || userProfile.cpPartner?.partnerName || 'Partner';
  const activePartnerPhoto =
    dashboard?.partner?.photoUrl ?? userProfile.cpPartner?.partnerPhotoUrl ?? null;
  const effectiveCpCharm = dashboard?.hasActiveCp
    ? dashboard.cpCharm
    : userProfile.cpPartner?.cpCharm ?? 0;
  const effectiveCpLvl = useMemo(() => getCpLevelInfo(effectiveCpCharm), [effectiveCpCharm]);
  const activeRingNumber = dashboard?.hasActiveCp
    ? dashboard.ringNumber
    : userProfile.cpPartner?.ringNumber ?? 1;
  const activeRingName = dashboard?.hasActiveCp
    ? dashboard.ringName
    : userProfile.cpPartner?.ringName || 'Couple Bond Ring';
  const activeRingCatalogItem = useMemo(
    () => allRingItems.find((r) => (r.ringNumber ?? 1) === activeRingNumber) ?? null,
    [allRingItems, activeRingNumber]
  );

  // Load dashboard snapshot
  const loadDashboard = useCallback(async () => {
    setDashboardLoading(true);
    setDashboardError(null);
    try {
      const resp = await apiFetch('/api/cp/dashboard');
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        dashboard?: CpDashboardSnapshot;
        error?: string;
      };
      if (!resp.ok || !data.ok || !data.dashboard) {
        setDashboardError(data.error || 'Unable to load CP dashboard.');
        return;
      }
      setDashboard(data.dashboard);
      if (data.dashboard.coupleRoom) {
        setCoupleRoomData(data.dashboard.coupleRoom);
      }
    } catch {
      setDashboardError('Network error while loading CP dashboard.');
    } finally {
      setDashboardLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadDashboard();
  }, [
    loadDashboard,
    userProfile.cpPartner?.partnerUid,
    userProfile.cpPartner?.cpCharm,
    cpRequests.length,
    equippedItems.ring,
  ]);

  // Subpage data loaders
  const loadGifts = useCallback(async () => {
    setGiftsLoading(true);
    setGiftsError(null);
    try {
      const resp = await apiFetch('/api/cp/gifts');
      const data = (await resp.json().catch(() => ({}))) as CpGiftsResponse & {
        ok?: boolean;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        setGiftsError(data.error || 'Could not load CP gifts.');
        return;
      }
      setGiftsData(data);
    } catch {
      setGiftsError('Network error while loading CP gifts.');
    } finally {
      setGiftsLoading(false);
    }
  }, [apiFetch]);

  const loadMoments = useCallback(async () => {
    setMomentsLoading(true);
    setMomentsError(null);
    try {
      const resp = await apiFetch('/api/cp/moments');
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        moments?: CpMomentItem[];
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        setMomentsError(data.error || 'Could not load CP moments.');
        return;
      }
      setMomentsList(Array.isArray(data.moments) ? data.moments : []);
    } catch {
      setMomentsError('Network error while loading CP moments.');
    } finally {
      setMomentsLoading(false);
    }
  }, [apiFetch]);

  const loadRoomInfo = useCallback(async () => {
    setRoomLoading(true);
    try {
      const resp = await apiFetch('/api/cp/room');
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        coupleRoom?: CpVoiceRoomSummary | null;
      };
      if (resp.ok && data.ok) {
        setCoupleRoomData(data.coupleRoom ?? null);
      }
    } finally {
      setRoomLoading(false);
    }
  }, [apiFetch]);

  const loadTitles = useCallback(async () => {
    setTitlesLoading(true);
    setTitlesError(null);
    try {
      const resp = await apiFetch('/api/cp/titles');
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        titles?: CpTitleItem[];
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        setTitlesError(data.error || 'Could not load CP titles.');
        return;
      }
      setTitlesList(Array.isArray(data.titles) ? data.titles : []);
    } catch {
      setTitlesError('Network error while loading CP titles.');
    } finally {
      setTitlesLoading(false);
    }
  }, [apiFetch]);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const resp = await apiFetch('/api/cp/history');
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        events?: CpHistoryEntry[];
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        setHistoryError(data.error || 'Could not load CP history.');
        return;
      }
      setHistoryList(Array.isArray(data.events) ? data.events : []);
    } catch {
      setHistoryError('Network error while loading CP history.');
    } finally {
      setHistoryLoading(false);
    }
  }, [apiFetch]);

  const loadLeaderboard = useCallback(
    async (requestedDate?: string) => {
      setLeaderboardLoading(true);
      setLeaderboardError(null);
      try {
        const queryStr = requestedDate ? `?date=${encodeURIComponent(requestedDate)}` : '';
        const resp = await apiFetch(`/api/cp/leaderboard${queryStr}`);
        const data = (await resp.json().catch(() => ({}))) as Partial<CpLeaderboardResponse> & {
          ok?: boolean;
          error?: string;
        };
        if (!resp.ok || !data.ok) {
          setLeaderboardError(data.error || 'Could not load CP leaderboard.');
          return;
        }
        setLeaderboardList(Array.isArray(data.entries) ? data.entries : []);
        setLeaderboardMyRank(data.myRank ?? null);
        setLeaderboardMyDailyExp(Number(data.myDailyExp ?? 0));
        setLeaderboardTotal(Number(data.totalCouples ?? 0));
        setLeaderboardIstDate(String(data.istDate || ''));
        setLeaderboardIsToday(data.isToday !== false);
        setLeaderboardAvailableDates(
          Array.isArray(data.availableDates) ? data.availableDates : []
        );
      } catch {
        setLeaderboardError('Network error while loading CP leaderboard.');
      } finally {
        setLeaderboardLoading(false);
      }
    },
    [apiFetch]
  );

  useEffect(() => {
    if (subView === 'gifts') void loadGifts();
    else if (subView === 'moments') void loadMoments();
    else if (subView === 'room') void loadRoomInfo();
    else if (subView === 'titles') void loadTitles();
    else if (subView === 'history') void loadHistory();
    else if (subView === 'leaderboard') void loadLeaderboard(selectedLeaderboardDate);
  }, [
    subView,
    cpRealtimeTick,
    selectedLeaderboardDate,
    loadGifts,
    loadMoments,
    loadRoomInfo,
    loadTitles,
    loadHistory,
    loadLeaderboard,
  ]);

  // Live user search for Find a Partner
  useEffect(() => {
    const q = searchQuery.trim();
    if (!showPartnerSearch || q.length < 2) {
      setSearchResults([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearchLoading(true);
      try {
        const resp = await apiFetch(`/api/users/search?q=${encodeURIComponent(q)}`);
        const data = (await resp.json().catch(() => ({}))) as {
          users?: SearchedUserResult[];
          results?: SearchedUserResult[];
        };
        if (!cancelled && resp.ok) {
          const list = Array.isArray(data.users)
            ? data.users
            : Array.isArray(data.results)
            ? data.results
            : [];
          const selfId = userProfile.publicId || userProfile.uid;
          setSearchResults(
            list.filter((u) => u.publicId !== selfId && u.uid !== userProfile.uid).slice(0, 12)
          );
        }
      } catch {
        if (!cancelled) setSearchResults([]);
      } finally {
        if (!cancelled) setSearchLoading(false);
      }
    }, 280);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, showPartnerSearch, userProfile.publicId, userProfile.uid]);

  // Cleanup blob preview URL when moment modal closes
  useEffect(() => {
    return () => {
      if (momentPreviewUrl && momentPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(momentPreviewUrl);
      }
    };
  }, [momentPreviewUrl]);

  // Actions
  const handleCelebrateAnniversary = async (milestoneKey?: string) => {
    if (celebratingAnniv) return;
    setCelebratingAnniv(true);
    try {
      const resp = await apiFetch('/api/cp/anniversary/celebrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ milestoneKey }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        alreadyCelebrated?: boolean;
        milestone?: { label: string };
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        onNotice?.(data.error || 'Could not celebrate anniversary right now.');
        return;
      }
      onNotice?.(
        data.alreadyCelebrated
          ? `${data.milestone?.label || 'Anniversary'} was already celebrated.`
          : `Celebrated ${data.milestone?.label || 'CP Anniversary'} with ${activePartnerName}!`
      );
      await loadDashboard();
    } catch {
      onNotice?.('Network error celebrating anniversary.');
    } finally {
      setCelebratingAnniv(false);
    }
  };

  const handleEquipTitle = async (titleKey: string | null) => {
    setEquippingTitleKey(titleKey ?? '__unequip__');
    try {
      const resp = await apiFetch('/api/cp/titles/equip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ titleKey }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        titleName?: string | null;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        onNotice?.(data.error || 'Could not update CP title.');
        return;
      }
      onNotice?.(
        data.titleName ? `Equipped CP Title: ${data.titleName}` : 'Unequipped CP Title.'
      );
      await Promise.all([loadTitles(), loadDashboard()]);
    } catch {
      onNotice?.('Network error updating CP title.');
    } finally {
      setEquippingTitleKey(null);
    }
  };

  const handleMomentFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMomentFormError(null);
    if (file.type.startsWith('video/') || /\.(mp4|mov|webm|m4v|avi|mkv)$/i.test(file.name)) {
      setMomentFormError('CP Moments support photos only. Video uploads are disabled.');
      return;
    }
    if (!file.type.startsWith('image/')) {
      setMomentFormError('Please select a valid photo (JPG, PNG, or WebP).');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setMomentFormError('Photo must be 12 MB or smaller.');
      return;
    }
    setMomentFile(file);
    if (momentPreviewUrl && momentPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(momentPreviewUrl);
    }
    setMomentPreviewUrl(URL.createObjectURL(file));
  };

  const handleCreateMomentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasActiveCp) {
      setMomentFormError('Active CP partnership required to upload CP Moments.');
      return;
    }
    if (!momentFile) {
      setMomentFormError('Please choose a photo to upload.');
      return;
    }
    setMomentSubmitting(true);
    setMomentFormError(null);
    setMomentUploadPct(10);
    try {
      const uploadedUrl = await uploadImageAsset(momentFile, {
        authToken,
        maxDim: 1440,
        quality: 0.85,
        onProgress: (p) => setMomentUploadPct(p),
      });

      const resp = await apiFetch('/api/cp/moments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mediaType: 'photo',
          mediaUrl: uploadedUrl,
          caption: momentCaption.trim(),
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        moment?: CpMomentItem;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        setMomentFormError(data.error || 'Could not save CP moment.');
        return;
      }
      setShowAddMomentModal(false);
      setMomentFile(null);
      setMomentCaption('');
      setMomentUploadPct(0);
      if (momentPreviewUrl && momentPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(momentPreviewUrl);
      }
      setMomentPreviewUrl(null);
      onNotice?.('CP Photo Moment published!');
      await Promise.all([loadMoments(), loadDashboard()]);
    } catch (err) {
      setMomentFormError(err instanceof Error ? err.message : 'Upload failed. Please try again.');
    } finally {
      setMomentSubmitting(false);
    }
  };

  const handleDeleteMoment = async (momentId: string) => {
    setDeletingMomentId(momentId);
    try {
      const resp = await apiFetch(`/api/cp/moments/${encodeURIComponent(momentId)}`, {
        method: 'DELETE',
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        onNotice?.(data.error || 'Could not delete CP moment.');
        return;
      }
      setMomentsList((prev) => prev.filter((m) => m.id !== momentId));
      if (activeMomentViewer?.id === momentId) setActiveMomentViewer(null);
      onNotice?.('CP Moment deleted.');
      void loadDashboard();
    } catch {
      onNotice?.('Network error deleting CP moment.');
    } finally {
      setDeletingMomentId(null);
    }
  };

  const handleSendPartnerGift = () => {
    if (!onSendGift || !activePartnerUid) return;
    const gift = gifts.find((g) => g.id === selectedGiftId) ?? gifts[0];
    if (!gift) return;
    const total = gift.cost * giftQty;
    if (coins < total) {
      onNotice?.(`Insufficient coins. Need ${total.toLocaleString()} coins.`);
      return;
    }
    setSendingGift(true);
    onSendGift(gift, activePartnerName, giftQty, activePartnerUid, giftNote.trim() || undefined, {
      dmPeerUid: activePartnerUid,
    });
    setShowSendGiftModal(false);
    setGiftNote('');
    setGiftQty(1);
    window.setTimeout(() => {
      setSendingGift(false);
      void loadDashboard();
      if (subView === 'gifts') void loadGifts();
    }, 900);
  };

  const handleConfirmProposal = () => {
    const targetId = cpTargetUid.trim();
    if (!selectedBondRing || !targetId) return;
    const matchedFriend = friends.find((f) => (f.publicId || f.uid) === targetId);
    const targetName = cpTargetName || matchedFriend?.name || `User ${targetId}`;
    onProposeCp?.(
      targetId,
      targetName,
      matchedFriend?.avatarId || 'av-neutral',
      selectedBondRing.ringNumber ?? 1,
      selectedBondRing.name
    );
    setShowConfirmProposalModal(false);
    onNotice?.(`Sending CP Bond proposal (${selectedBondRing.name}) to ${targetId}...`);
  };

  const handleConfirmEndCp = () => {
    setEndingCp(true);
    onBreakCp?.();
    setShowEndCpModal(false);
    window.setTimeout(() => {
      setEndingCp(false);
      setSubView('overview');
      void loadDashboard();
    }, 600);
  };

  const handleCancelOutgoingRequest = async (proposalId: string) => {
    if (cancellingProposalId) return;
    setCancellingProposalId(proposalId);
    try {
      if (onCancelCpRequest) {
        await onCancelCpRequest(proposalId);
      } else {
        const resp = await apiFetch(`/api/cp/proposals/${encodeURIComponent(proposalId)}/cancel`, {
          method: 'POST',
        });
        const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
        if (!resp.ok || !data.ok) {
          onNotice?.(data.error || 'Could not cancel CP proposal.');
          return;
        }
        onNotice?.('CP proposal cancelled.');
      }
      await loadDashboard();
    } finally {
      setCancellingProposalId(null);
    }
  };

  const selectedSendGift = useMemo(
    () => gifts.find((g) => g.id === selectedGiftId) ?? gifts[0] ?? null,
    [gifts, selectedGiftId]
  );

  const subViewCardClass = hasActiveCp
    ? 'dark mx-auto max-w-2xl space-y-4 rounded-3xl border border-amber-400/25 bg-[#120D28] p-4 text-white shadow-xl sm:p-5'
    : 'space-y-4 rounded-3xl border border-rose-200 bg-white p-5 shadow-sm dark:border-rose-400/25 dark:bg-[#0D1526]';

  // =========================================================================
  // SUBPAGE HEADER HELPER
  // =========================================================================
  const renderSubViewHeader = (
    title: string,
    subtitle: string,
    rightAction?: React.ReactNode
  ) => (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 border-b pb-4 ${
        hasActiveCp
          ? 'border-purple-400/20'
          : 'border-slate-200 dark:border-white/10'
      }`}
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setSubView('overview')}
          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
            hasActiveCp
              ? 'border-purple-400/25 bg-purple-950/70 text-purple-100 hover:bg-purple-900/70'
              : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-white/15 dark:bg-[#132038] dark:text-slate-200 dark:hover:bg-[#1a2b4a]'
          }`}
        >
          <ArrowLeft className={`h-3.5 w-3.5 ${hasActiveCp ? 'text-amber-300' : ''}`} />
          <span>{hasActiveCp ? 'CP Features' : 'CP Hub'}</span>
        </button>
        <div>
          <h2
            className={`font-display text-lg font-bold ${
              hasActiveCp ? 'text-amber-200' : 'text-slate-900 dark:text-white'
            }`}
          >
            {title}
          </h2>
          <p
            className={`text-[11px] ${
              hasActiveCp ? 'text-purple-200/80' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {subtitle}
          </p>
        </div>
      </div>
      {rightAction}
    </div>
  );

  // =========================================================================
  // SUBPAGE: CP RINGS (ONLY OWNED RINGS)
  // =========================================================================
  if (subView === 'rings') {
    return (
      <div className={subViewCardClass}>
        {renderSubViewHeader(
          'CP Ring Collection',
          `${ownedRings.length} owned ${ownedRings.length === 1 ? 'ring' : 'rings'} unlocked in your collection`
        )}

        {ownedRings.length === 0 ? (
          <div className="rounded-2xl border border-purple-400/25 bg-[#191138] p-8 text-center">
            <Gem className="mx-auto h-8 w-8 text-amber-300/80" />
            <p className="mt-3 text-sm font-bold text-white">No CP Rings Owned Yet</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {ownedRings.map((ring) => {
              const isEquipped = equippedItems.ring === ring.id;
              const cpReady = (ringCpRemainingById[ring.id] ?? 1) > 0;
              const rarityLabel = getRingRarityLabel(ring);
              return (
                <div
                  key={ring.id}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 transition ${
                    isEquipped
                      ? 'border-amber-400/60 bg-gradient-to-br from-[#281652] to-[#170F34] shadow-[0_0_18px_rgba(251,191,36,0.16)]'
                      : 'border-purple-400/25 bg-[#181035]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-amber-400/30 bg-[#100926]">
                      <RingSpriteArt
                        ringNumber={ring.ringNumber ?? 1}
                        imageUrl={ring.imageUrl}
                        size={44}
                        alt={ring.name}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-white">{ring.name}</span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                            isEquipped
                              ? 'border border-amber-400/50 bg-amber-400/20 text-amber-200'
                              : 'border border-purple-400/30 bg-purple-500/15 text-purple-200'
                          }`}
                        >
                          {isEquipped ? 'Equipped' : 'Unequipped'}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                        <span>Ring Lv.{ring.ringNumber ?? 1}</span>
                        <span className="text-purple-400/70">·</span>
                        <span>{rarityLabel}</span>
                      </div>
                      {ring.description && (
                        <p className="mt-1 line-clamp-2 text-[11px] text-purple-200/75">
                          {ring.description}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 border-t border-purple-400/20 pt-2.5">
                    {!hasActiveCp && cpReady && (
                      <button
                        type="button"
                        onClick={() => {
                          setCpRingNumber(ring.ringNumber ?? 1);
                          setSubView('overview');
                        }}
                        className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
                      >
                        Use for Proposal
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onEquipShopItem(ring)}
                      className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                        isEquipped
                          ? 'border border-purple-300/30 bg-purple-950/70 text-purple-100 hover:bg-purple-900/70'
                          : 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 hover:brightness-110'
                      }`}
                    >
                      {isEquipped ? 'Unequip' : 'Equip Ring'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // SUBPAGE: CP GIFTS
  // =========================================================================
  if (subView === 'gifts') {
    const activeList = giftsTab === 'received' ? giftsData?.received ?? [] : giftsData?.given ?? [];
    return (
      <div className={subViewCardClass}>
        {renderSubViewHeader(
          'CP Gifts',
          `Lifetime couple totals & today's latest gifts with ${activePartnerName}`,
          hasActiveCp && onSendGift ? (
            <button
              type="button"
              onClick={() => {
                if (!selectedGiftId && gifts[0]) setSelectedGiftId(gifts[0].id);
                setShowSendGiftModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:brightness-110"
            >
              <Gift className="h-3.5 w-3.5" />
              <span>Send Gift</span>
            </button>
          ) : null
        )}

        {/* Three Lifetime Summary Cards (Compact K/M/B formatting) */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl border border-purple-400/25 bg-[#191138] p-3 text-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-purple-200/80">
              TOTAL CP GIFTS
            </div>
            <div className="mt-1 font-mono-tabular text-lg font-extrabold text-white">
              {formatCompactNumber(giftsData?.totalCount ?? 0)}
            </div>
          </div>
          <div className="rounded-2xl border border-purple-400/25 bg-[#191138] p-3 text-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-purple-200/80">
              CP CHARM ADDED
            </div>
            <div className="mt-1 font-mono-tabular text-lg font-extrabold text-fuchsia-300">
              {formatCompactNumber(giftsData?.totalCharm ?? 0)}
            </div>
          </div>
          <div className="rounded-2xl border border-amber-400/30 bg-[#1C123B] p-3 text-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-200/85">
              TOTAL VALUE
            </div>
            <div className="mt-1 font-mono-tabular text-lg font-extrabold text-amber-300">
              {formatCompactNumber(giftsData?.totalCoins ?? 0)}
            </div>
          </div>
        </div>

        {/* Daily IST Gift Tabs */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setGiftsTab('received')}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                  giftsTab === 'received'
                    ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950'
                    : 'border border-purple-400/25 bg-[#181035] text-purple-200 hover:bg-[#23174B]'
                }`}
              >
                Received ({giftsData?.receivedCount ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setGiftsTab('given')}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                  giftsTab === 'given'
                    ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950'
                    : 'border border-purple-400/25 bg-[#181035] text-purple-200 hover:bg-[#23174B]'
                }`}
              >
                Given ({giftsData?.givenCount ?? 0})
              </button>
            </div>
            <button
              type="button"
              onClick={() => void loadGifts()}
              className="inline-flex items-center gap-1 rounded-xl border border-purple-400/25 bg-[#181035] px-2.5 py-1.5 text-[11px] font-semibold text-purple-200 hover:bg-[#23174B]"
            >
              <RefreshCw className={`h-3 w-3 ${giftsLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
          <p className="text-[10.5px] text-purple-300/75">
            Showing up to 5 latest gifts today ({giftsData?.istDayKey || 'IST'} · Daily list resets 12:00 AM IST)
          </p>
        </div>

        {giftsLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-purple-200/80">
            <Loader2 className="h-4 w-4 animate-spin text-amber-300" />
            <span>Loading CP gift records...</span>
          </div>
        ) : giftsError ? (
          <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 p-4 text-xs text-rose-200">
            {giftsError}
          </div>
        ) : activeList.length === 0 ? (
          <div className="rounded-2xl border border-purple-400/20 bg-[#191138] p-6 text-center">
            <Gift className="mx-auto h-7 w-7 text-amber-300/80" />
            <p className="mt-2 text-xs font-semibold text-white">
              No {giftsTab} CP gifts today yet.
            </p>
            <p className="mt-1 text-[11px] text-purple-200/75">
              Today&apos;s top 5 {giftsTab} gifts reset daily at 12:00 AM IST while lifetime totals remain saved.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {activeList.map((entry) => (
              <div
                key={entry.txId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-purple-400/25 bg-[#191138] p-3"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-amber-400/25 bg-[#100926]">
                    {entry.giftArtworkUrl ? (
                      <img
                        src={resolveAssetUrl(entry.giftArtworkUrl)}
                        alt={entry.giftName}
                        className="h-9 w-9 object-contain"
                      />
                    ) : (
                      <Gift className="h-5 w-5 text-amber-300" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                      <span>{entry.giftName}</span>
                      <span className="rounded bg-purple-500/25 px-1.5 py-0.5 font-mono-tabular text-[10px] text-amber-200">
                        ×{entry.quantity}
                      </span>
                    </div>
                    <div className="text-[11px] text-purple-200/75">
                      {entry.direction === 'received'
                        ? `From ${entry.senderName}`
                        : `To ${entry.recipientName}`}{' '}
                      · {formatDateTimeShort(entry.createdAt)}
                    </div>
                    {entry.customMessage && (
                      <div className="mt-0.5 text-[11px] italic text-purple-200/90">
                        &ldquo;{entry.customMessage}&rdquo;
                      </div>
                    )}
                  </div>
                </div>
                <div className="text-right font-mono-tabular">
                  <div className="text-xs font-bold text-fuchsia-300">
                    +{formatCompactNumber(entry.charmAwarded)} Charm
                  </div>
                  <div className="text-[10.5px] font-semibold text-amber-300">
                    {formatCompactNumber(entry.coinsSpent)} Coins
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Send Gift Modal */}
        {showSendGiftModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
            <div className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-white/15 dark:bg-[#0D1526]">
              <div className="flex items-center justify-between pb-3">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Send Gift to {activePartnerName}
                  </h3>
                  <p className="font-mono-tabular text-[11px] text-amber-600 dark:text-amber-300">
                    Available Balance: {coins.toLocaleString()} Coins
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSendGiftModal(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
                {gifts.slice(0, 30).map((g) => {
                  const selected = selectedSendGift?.id === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setSelectedGiftId(g.id)}
                      className={`flex flex-col items-center rounded-xl border p-2.5 text-center transition ${
                        selected
                          ? 'border-cyan-400 bg-cyan-500/15'
                          : 'border-slate-200 bg-slate-50 hover:border-slate-300 dark:border-white/10 dark:bg-[#132038] dark:hover:border-white/25'
                      }`}
                    >
                      {g.customArtworkUrl ? (
                        <img
                          src={resolveAssetUrl(g.customArtworkUrl)}
                          alt={g.name}
                          className="h-10 w-10 object-contain"
                        />
                      ) : (
                        <Gift className="h-8 w-8 text-rose-400" />
                      )}
                      <span className="mt-1.5 line-clamp-1 text-[11px] font-bold text-slate-900 dark:text-white">
                        {g.name}
                      </span>
                      <span className="font-mono-tabular text-[10px] font-semibold text-amber-600 dark:text-amber-300">
                        {g.cost.toLocaleString()} Coins
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 space-y-3 border-t border-slate-200 pt-3 dark:border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Quantity
                  </span>
                  <div className="flex gap-1.5">
                    {[1, 5, 10, 99].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setGiftQty(q)}
                        className={`rounded-lg px-2.5 py-1 font-mono-tabular text-xs font-bold ${
                          giftQty === q
                            ? 'bg-cyan-500 text-slate-950'
                            : 'border border-slate-200 bg-slate-50 text-slate-700 dark:border-white/10 dark:bg-[#132038] dark:text-slate-300'
                        }`}
                      >
                        ×{q}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="text"
                  maxLength={30}
                  value={giftNote}
                  onChange={(e) => setGiftNote(e.target.value)}
                  placeholder="Optional short note (max 30 chars)"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-cyan-400 focus:outline-none dark:border-white/15 dark:bg-[#070B14] dark:text-white"
                />
                {selectedSendGift && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Total Cost</span>
                    <span className="font-mono-tabular font-bold text-amber-600 dark:text-amber-300">
                      {(selectedSendGift.cost * giftQty).toLocaleString()} Coins
                    </span>
                  </div>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSendGiftModal(false)}
                    className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 dark:border-white/15 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={
                      sendingGift ||
                      !selectedSendGift ||
                      coins < selectedSendGift.cost * giftQty
                    }
                    onClick={handleSendPartnerGift}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-cyan-400 disabled:opacity-40"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Send Gift</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // SUBPAGE: CP MOMENTS (PHOTO-ONLY)
  // =========================================================================
  if (subView === 'moments') {
    return (
      <div className={subViewCardClass}>
        {renderSubViewHeader(
          'CP Moments',
          `Shared photo memories with ${activePartnerName} · Visible in Discover`,
          hasActiveCp ? (
            <button
              type="button"
              onClick={() => {
                setMomentFormError(null);
                setShowAddMomentModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:brightness-110"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Photo Moment</span>
            </button>
          ) : null
        )}

        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-purple-400/25 bg-[#191138] px-3 py-1.5 text-xs font-bold text-amber-200">
            <Camera className="h-3.5 w-3.5 text-amber-300" />
            <span>Photos Only ({momentsList.length})</span>
          </span>
          <button
            type="button"
            onClick={() => void loadMoments()}
            className="inline-flex items-center gap-1 rounded-xl border border-purple-400/25 bg-[#181035] px-2.5 py-1.5 text-[11px] font-semibold text-purple-200 hover:bg-[#23174B]"
          >
            <RefreshCw className={`h-3 w-3 ${momentsLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {!hasActiveCp && (
          <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
            Active CP partnership required to upload CP Moments.
          </div>
        )}

        {momentsLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-purple-200/80">
            <Loader2 className="h-4 w-4 animate-spin text-amber-300" />
            <span>Loading CP Moments...</span>
          </div>
        ) : momentsError ? (
          <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 p-4 text-xs text-rose-200">
            {momentsError}
          </div>
        ) : momentsList.length === 0 ? (
          <div className="rounded-2xl border border-purple-400/20 bg-[#191138] p-8 text-center">
            <Camera className="mx-auto h-7 w-7 text-amber-300/80" />
            <p className="mt-2 text-xs font-semibold text-white">No CP Photo Moments yet.</p>
            <p className="mt-1 text-[11px] text-purple-200/75">
              Upload a couple photo memory to celebrate together and appear in Discover &rarr; CP Moments.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {momentsList.map((m) => (
              <div
                key={m.id}
                className="overflow-hidden rounded-2xl border border-purple-400/25 bg-[#191138]"
              >
                <button
                  type="button"
                  onClick={() => setActiveMomentViewer(m)}
                  className="relative block aspect-[4/3] w-full overflow-hidden bg-[#0D0820] text-left"
                >
                  <img
                    src={resolveAssetUrl(m.mediaUrl)}
                    alt={m.caption || 'CP Moment'}
                    className="h-full w-full object-cover transition hover:scale-[1.02]"
                  />
                </button>
                <div className="p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-white">{m.authorName}</div>
                      <div className="text-[10px] text-purple-200/70">
                        {formatDateTimeShort(m.createdAt)}
                      </div>
                    </div>
                    {m.isOwn && (
                      <button
                        type="button"
                        disabled={deletingMomentId === m.id}
                        onClick={() => void handleDeleteMoment(m.id)}
                        title="Delete Moment"
                        className="rounded-lg p-1.5 text-purple-300/75 hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  {m.caption && (
                    <p className="mt-1.5 line-clamp-2 text-xs text-purple-100/90">{m.caption}</p>
                  )}
                  <div className="mt-2 flex items-center gap-3 text-[10.5px] text-purple-300/80">
                    <span>♥ {m.likesCount ?? 0}</span>
                    <span>💬 {m.commentsCount ?? 0}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Add Photo Moment Modal */}
        {showAddMomentModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
            <form
              onSubmit={handleCreateMomentSubmit}
              className="w-full max-w-md space-y-4 rounded-2xl border border-amber-400/25 bg-[#120D28] p-5 text-white shadow-xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-amber-200">
                  Add CP Photo Moment
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddMomentModal(false)}
                  className="rounded-lg p-1 text-purple-300 hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2">
                <input
                  ref={momentFileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/*"
                  onChange={handleMomentFileChange}
                  className="hidden"
                />
                {momentPreviewUrl ? (
                  <div className="relative overflow-hidden rounded-xl border border-purple-400/25 bg-black">
                    <img
                      src={momentPreviewUrl}
                      alt="Moment preview"
                      className="max-h-56 w-full object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setMomentFile(null);
                        setMomentPreviewUrl(null);
                      }}
                      className="absolute top-2 right-2 rounded-lg bg-black/70 p-1 text-white hover:bg-black"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => momentFileInputRef.current?.click()}
                    className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-purple-400/40 bg-[#1A1238] px-4 py-8 text-xs text-purple-200 hover:border-amber-400"
                  >
                    <Upload className="h-6 w-6 text-amber-300" />
                    <span className="font-bold text-white">Select Photo</span>
                    <span className="text-[11px] text-purple-300/80">
                      JPG, PNG, WebP (max 12MB) · Photos only
                    </span>
                  </button>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-purple-200/80">
                  Caption ({momentCaption.length}/300)
                </label>
                <textarea
                  rows={3}
                  maxLength={300}
                  value={momentCaption}
                  onChange={(e) => setMomentCaption(e.target.value)}
                  placeholder="Write a memory note for you & your partner..."
                  className="mt-1 w-full rounded-xl border border-purple-400/25 bg-[#0D0920] px-3 py-2 text-xs text-white placeholder-purple-300/50 focus:border-amber-400 focus:outline-none"
                />
              </div>

              {momentSubmitting && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-purple-200">
                    <span>Uploading photo...</span>
                    <span className="font-mono-tabular">{momentUploadPct}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full bg-amber-400 transition-all"
                      style={{ width: `${Math.max(8, momentUploadPct)}%` }}
                    />
                  </div>
                </div>
              )}

              {momentFormError && (
                <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 p-2.5 text-xs text-rose-200">
                  {momentFormError}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={momentSubmitting}
                  onClick={() => setShowAddMomentModal(false)}
                  className="rounded-xl border border-purple-400/30 px-4 py-2 text-xs font-bold text-purple-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={momentSubmitting || !momentFile}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-40"
                >
                  {momentSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Publish Photo</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Moment Detail Viewer Modal */}
        {activeMomentViewer && (
          <div className="fixed inset-0 z-[115] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
            <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-amber-400/25 bg-[#120D28] text-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-purple-400/20 px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <AvatarCircle
                    name={activeMomentViewer.authorName}
                    photoUrl={activeMomentViewer.authorPhotoUrl}
                    size={32}
                  />
                  <div>
                    <div className="text-xs font-bold">{activeMomentViewer.authorName}</div>
                    <div className="text-[10px] text-purple-300/75">
                      {formatDateTimeShort(activeMomentViewer.createdAt)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {activeMomentViewer.isOwn && (
                    <button
                      type="button"
                      disabled={deletingMomentId === activeMomentViewer.id}
                      onClick={() => void handleDeleteMoment(activeMomentViewer.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-500/25"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveMomentViewer(null)}
                    className="rounded-lg p-1.5 text-purple-200 hover:bg-white/10"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="flex max-h-[65dvh] items-center justify-center bg-black">
                <img
                  src={resolveAssetUrl(activeMomentViewer.mediaUrl)}
                  alt={activeMomentViewer.caption || 'CP Moment'}
                  className="max-h-[65dvh] w-full object-contain"
                />
              </div>
              {activeMomentViewer.caption && (
                <div className="border-t border-purple-400/20 px-4 py-3 text-xs text-purple-100">
                  {activeMomentViewer.caption}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // SUBPAGE: CP ROOM
  // =========================================================================
  if (subView === 'room') {
    const isCurrentlyInCoupleRoom = Boolean(
      coupleRoomData && activeRoom && activeRoom.id === coupleRoomData.id
    );
    return (
      <div className={subViewCardClass}>
        {renderSubViewHeader(
          'CP Voice Room',
          'Join your live couple voice room or start one together',
          <button
            type="button"
            onClick={() => void loadRoomInfo()}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-white/15 dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${roomLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        )}

        {/* Couple Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-[#132038]">
          <div className="flex items-center gap-3">
            <AvatarCircle
              name={userProfile.name}
              photoUrl={userProfile.photoUrl}
              size={44}
              online
            />
            <Heart className="h-4 w-4 fill-rose-500 text-rose-500" />
            <AvatarCircle
              name={activePartnerName}
              photoUrl={activePartnerPhoto}
              size={44}
              online={Boolean(dashboard?.partner?.isOnline)}
              accent="rose"
            />
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                {userProfile.name} &amp; {activePartnerName}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                CP Lv.{effectiveCpLvl.level} · {effectiveCpLvl.title}
              </div>
            </div>
          </div>
          {isCurrentlyInCoupleRoom && (
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              {isMicMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              <span>Connected in Room</span>
            </span>
          )}
        </div>

        {roomLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Checking live couple voice room...</span>
          </div>
        ) : coupleRoomData ? (
          <div className="space-y-4 rounded-2xl border border-cyan-400/30 bg-slate-50 p-4 dark:bg-[#132038]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                    LIVE
                  </span>
                  <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                    ID {coupleRoomData.roomCode}
                  </span>
                </div>
                <h3 className="mt-1 font-display text-base font-bold text-slate-900 dark:text-white">
                  {coupleRoomData.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Host: {coupleRoomData.hostName} · {coupleRoomData.memberCount} online
                  {coupleRoomData.isPartnerInside ? ` · ${activePartnerName} is inside now` : ''}
                </p>
              </div>
              {onJoinRoom && (
                <button
                  type="button"
                  onClick={() => onJoinRoom(coupleRoomData.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-cyan-400"
                >
                  <Mic className="h-3.5 w-3.5" />
                  <span>{isCurrentlyInCoupleRoom ? 'Return to Room' : 'Enter Room'}</span>
                </button>
              )}
            </div>

            {coupleRoomData.members.length > 0 && (
              <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-white/10">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Current Room Members ({coupleRoomData.members.length})
                </div>
                <div className="flex flex-wrap gap-2">
                  {coupleRoomData.members.map((mem) => (
                    <div
                      key={mem.uid}
                      className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-[#0A101D]"
                    >
                      <AvatarCircle name={mem.name} photoUrl={mem.photoUrl} size={24} online />
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {mem.name}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400">
                        {mem.seatIndex !== null ? `Seat ${mem.seatIndex + 1}` : 'Listener'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center dark:border-white/10 dark:bg-[#132038]">
            <Users className="mx-auto h-7 w-7 text-slate-400" />
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              No Active Couple Voice Room Yet
            </div>
            <p className="mx-auto max-w-md text-xs text-slate-500 dark:text-slate-400">
              Neither you nor {activePartnerName} currently has an open voice room. Create a live
              voice room or join any active room below.
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              {onOpenCreateRoom && (
                <button
                  type="button"
                  onClick={onOpenCreateRoom}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-cyan-400"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create Voice Room</span>
                </button>
              )}
              {rooms.length > 0 && onJoinRoom && (
                <button
                  type="button"
                  onClick={() => onJoinRoom(rooms[0].id)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/10"
                >
                  Join Active Room: {rooms[0].title}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // SUBPAGE: CP TITLES
  // =========================================================================
  if (subView === 'titles') {
    return (
      <div className={subViewCardClass}>
        {renderSubViewHeader(
          'CP Titles',
          'Earn couple titles through CP Levels, CP Charm, and Days Together'
        )}

        {titlesLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Loading CP titles...</span>
          </div>
        ) : titlesError ? (
          <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-200">
            {titlesError}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {titlesList.map((title) => (
              <div
                key={title.key}
                className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                  title.equipped
                    ? 'border-cyan-400/50 bg-cyan-50/50 dark:border-cyan-400/40 dark:bg-[#13243d]'
                    : 'border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#132038]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {title.unlocked ? (
                      <Award className="h-4 w-4 shrink-0" style={{ color: title.accentColor }} />
                    ) : (
                      <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    )}
                    <span
                      className={`truncate text-xs font-bold ${
                        title.unlocked
                          ? 'text-slate-900 dark:text-white'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {title.name}
                    </span>
                    {title.partnerEquipped && (
                      <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-rose-600 dark:text-rose-300">
                        Partner Wearing
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {title.requirementLabel}
                  </div>
                </div>
                {title.unlocked ? (
                  <button
                    type="button"
                    disabled={equippingTitleKey !== null}
                    onClick={() => void handleEquipTitle(title.equipped ? null : title.key)}
                    className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold ${
                      title.equipped
                        ? 'border border-slate-300 bg-slate-200 text-slate-700 dark:border-white/15 dark:bg-white/10 dark:text-slate-200'
                        : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                    }`}
                  >
                    {title.equipped ? 'Unequip' : 'Equip'}
                  </button>
                ) : (
                  <span className="shrink-0 rounded-lg bg-slate-200/80 px-2.5 py-1 text-[10px] font-bold text-slate-500 dark:bg-white/5 dark:text-slate-400">
                    Locked
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // SUBPAGE: CP HISTORY (FOCUSED BOND TIMELINE)
  // =========================================================================
  if (subView === 'history') {
    return (
      <div className={subViewCardClass}>
        {renderSubViewHeader(
          'CP History',
          'Bond timeline · CP formation & Soul-Realm level milestones',
          <button
            type="button"
            onClick={() => void loadHistory()}
            className="inline-flex items-center gap-1 rounded-xl border border-purple-400/25 bg-[#181035] px-3 py-1.5 text-xs font-semibold text-purple-200 hover:bg-[#23174B]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${historyLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        )}

        {historyLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-purple-200/80">
            <Loader2 className="h-4 w-4 animate-spin text-amber-300" />
            <span>Loading bond timeline...</span>
          </div>
        ) : historyError ? (
          <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 p-4 text-xs text-rose-200">
            {historyError}
          </div>
        ) : historyList.length === 0 ? (
          <div className="rounded-2xl border border-purple-400/20 bg-[#191138] p-6 text-center text-xs text-purple-200/80">
            No bond timeline milestones recorded yet.
          </div>
        ) : (
          <div className="relative space-y-3 pl-5 before:absolute before:top-3 before:bottom-3 before:left-2 before:w-0.5 before:bg-gradient-to-b before:from-amber-400 before:via-purple-500 before:to-purple-700/40">
            {historyList.map((evt) => {
              const isFormation = evt.eventType === 'couple_formed';
              return (
                <div
                  key={evt.id}
                  className={`relative rounded-2xl border p-3.5 ${
                    isFormation
                      ? 'border-amber-400/45 bg-gradient-to-br from-[#271650] to-[#170F34]'
                      : 'border-purple-400/25 bg-[#191138]'
                  }`}
                >
                  <span
                    className={`absolute top-4 -left-[18px] flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-[#120D28] ${
                      isFormation ? 'bg-amber-400' : 'bg-fuchsia-400'
                    }`}
                  />
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-400/30 bg-[#100926] text-amber-300">
                        {isFormation ? (
                          <Heart className="h-4 w-4 fill-amber-400 text-amber-300" />
                        ) : (
                          <Crown className="h-4 w-4 text-amber-300" />
                        )}
                      </div>
                      <div>
                        <div className="text-xs font-extrabold text-amber-200">{evt.title}</div>
                        <div className="mt-0.5 text-[11px] text-purple-100/90">{evt.detail}</div>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono-tabular text-[10.5px] font-semibold text-amber-300/90">
                      {formatDateShort(evt.createdAt)}
                    </span>
                  </div>

                  {isFormation && evt.partnerA && evt.partnerB && (
                    <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-purple-400/20 bg-[#110B26] px-3 py-2">
                      <div className="flex items-center gap-2">
                        <AvatarCircle
                          name={evt.partnerA.name}
                          photoUrl={evt.partnerA.photoUrl}
                          size={30}
                          accent="amber"
                        />
                        <span className="text-xs font-bold text-white">{evt.partnerA.name}</span>
                      </div>
                      <Heart className="h-3.5 w-3.5 fill-fuchsia-400 text-fuchsia-300" />
                      <div className="flex items-center gap-2">
                        <AvatarCircle
                          name={evt.partnerB.name}
                          photoUrl={evt.partnerB.photoUrl}
                          size={30}
                          accent="rose"
                        />
                        <span className="text-xs font-bold text-white">{evt.partnerB.name}</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // SUBPAGE: CP LEADERBOARD (DAILY TOP 10 · RESETS 12:00 AM IST)
  // =========================================================================
  if (subView === 'leaderboard') {
    return (
      <div className={subViewCardClass}>
        {renderSubViewHeader(
          'CP Leaderboard',
          'Top 10 Couples · Daily Soul-Realm Upgrade EXP · Resets 12:00 AM IST',
          <button
            type="button"
            onClick={() => void loadLeaderboard(selectedLeaderboardDate)}
            className="inline-flex items-center gap-1 rounded-xl border border-purple-400/25 bg-[#181035] px-3 py-1.5 text-xs font-semibold text-purple-200 hover:bg-[#23174B]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${leaderboardLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        )}

        {/* Daily IST Date Selector (Today + Past Daily Winners) */}
        {leaderboardAvailableDates.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedLeaderboardDate(undefined)}
              className={`rounded-xl px-3 py-1 text-[11px] font-bold transition ${
                !selectedLeaderboardDate || leaderboardIsToday
                  ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950'
                  : 'border border-purple-400/25 bg-[#181035] text-purple-200 hover:bg-[#23174B]'
              }`}
            >
              Today (IST)
            </button>
            {leaderboardAvailableDates
              .filter((d) => d !== leaderboardIstDate || !leaderboardIsToday)
              .slice(0, 6)
              .map((dateStr) => (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => setSelectedLeaderboardDate(dateStr)}
                  className={`rounded-xl px-3 py-1 font-mono-tabular text-[11px] font-semibold transition ${
                    selectedLeaderboardDate === dateStr
                      ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950'
                      : 'border border-purple-400/25 bg-[#181035] text-purple-200 hover:bg-[#23174B]'
                  }`}
                >
                  {dateStr}
                </button>
              ))}
          </div>
        )}

        {hasActiveCp && leaderboardIsToday && (
          <div className="flex items-center justify-between rounded-2xl border border-amber-400/35 bg-gradient-to-r from-[#24154A] to-[#170F34] px-4 py-3 text-xs">
            <div>
              <div className="font-bold text-white">
                Your Daily Standing ({leaderboardIstDate || 'Today IST'})
              </div>
              <div className="text-[11px] text-amber-200/85">
                +{formatCompactNumber(leaderboardMyDailyExp)} Soul-Realm EXP earned today
              </div>
            </div>
            <span className="font-mono-tabular text-sm font-extrabold text-amber-300">
              {leaderboardMyRank !== null ? `#${leaderboardMyRank} / Top 10` : 'Unranked Today'}
            </span>
          </div>
        )}

        {leaderboardLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-purple-200/80">
            <Loader2 className="h-4 w-4 animate-spin text-amber-300" />
            <span>Loading Daily Top 10 Leaderboard...</span>
          </div>
        ) : leaderboardError ? (
          <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 p-4 text-xs text-rose-200">
            {leaderboardError}
          </div>
        ) : leaderboardList.length === 0 ? (
          <div className="rounded-2xl border border-purple-400/20 bg-[#191138] p-6 text-center text-xs text-purple-200/80">
            No couples have earned Soul-Realm upgrade EXP on {leaderboardIstDate || 'this IST day'} yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {leaderboardList.slice(0, 10).map((row) => {
              const rankCardStyle =
                row.rank === 1
                  ? 'border-amber-400/70 bg-gradient-to-r from-[#3B2614]/80 via-[#27184A] to-[#181036] shadow-[0_0_20px_rgba(251,191,36,0.22)]'
                  : row.rank === 2
                    ? 'border-slate-300/50 bg-gradient-to-r from-[#282B4B] to-[#181036]'
                    : row.rank === 3
                      ? 'border-amber-600/55 bg-gradient-to-r from-[#2F1D2C] to-[#181036]'
                      : row.isCurrentUserCouple
                        ? 'border-amber-400/45 bg-[#231648]'
                        : 'border-purple-400/20 bg-[#191138]';

              const rankBadgeStyle =
                row.rank === 1
                  ? 'bg-amber-400 text-slate-950'
                  : row.rank === 2
                    ? 'bg-slate-200 text-slate-900'
                    : row.rank === 3
                      ? 'bg-amber-600 text-white'
                      : 'bg-[#100926] text-purple-200 border border-purple-400/25';

              return (
                <div
                  key={`${row.relationshipId}-${row.rank}`}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 ${rankCardStyle}`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-mono-tabular text-xs font-extrabold ${rankBadgeStyle}`}
                    >
                      #{row.rank}
                    </div>
                    <div className="flex shrink-0 items-center -space-x-2">
                      <AvatarCircle
                        name={row.userA.name}
                        photoUrl={row.userA.photoUrl}
                        size={36}
                        accent="amber"
                      />
                      <AvatarCircle
                        name={row.userB.name}
                        photoUrl={row.userB.photoUrl}
                        size={36}
                        accent="rose"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-white">
                        {row.userA.name} &amp; {row.userB.name}
                      </div>
                      <div className="text-[11px] text-purple-200/80">
                        Soul-Realm Lv.{row.soulRealmLevel ?? row.cpLevel}
                        {row.soulRealmStageName ? ` · ${row.soulRealmStageName}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="text-right font-mono-tabular">
                    <div className="text-xs font-extrabold text-amber-300">
                      +{formatCompactNumber(row.dailySoulRealmExp ?? 0)} EXP
                    </div>
                    <div className="text-[10px] text-purple-200/70">
                      Daily Upgrade EXP
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // SUBPAGE: CP MILESTONES & ANNIVERSARY (SYNCHRONIZED 10-HEART SYSTEM)
  // =========================================================================
  const daysTogether = dashboard?.daysTogether ?? 1;
  const syncedSoulLevel = dashboard?.soulRealmLevel ?? 1;
  const syncedSoulExp = dashboard?.soulRealmExp ?? 0;
  const syncedSoulStage = dashboard?.soulRealmStageName || 'Seedling Isle';
  const syncedNextExp = dashboard?.soulRealmNextRequiredExp ?? null;

  if (subView === 'milestones') {
    return (
      <div className={subViewCardClass}>
        {renderSubViewHeader(
          'CP Milestones',
          `Soul-Realm Lv.${syncedSoulLevel} (${syncedSoulStage}) · ${daysTogether} ${
            daysTogether === 1 ? 'Day' : 'Days'
          } Together`,
          dashboardLoading ? <Loader2 className="h-4 w-4 animate-spin text-amber-300" /> : undefined
        )}

        {/* Current CP Stats Strip */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl border border-purple-400/25 bg-[#191138] p-3 text-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-purple-200/80">
              Current CP Level
            </div>
            <div className="mt-1 font-mono-tabular text-base font-extrabold text-amber-300">
              Lv.{syncedSoulLevel} / 10
            </div>
          </div>
          <div className="rounded-2xl border border-purple-400/25 bg-[#191138] p-3 text-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-purple-200/80">
              Current CP Charm
            </div>
            <div className="mt-1 font-mono-tabular text-base font-extrabold text-fuchsia-300">
              {formatCompactNumber(effectiveCpCharm)}
            </div>
          </div>
          <div className="rounded-2xl border border-amber-400/25 bg-[#1C123B] p-3 text-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-200/85">
              Next Level Req
            </div>
            <div className="mt-1 font-mono-tabular text-sm font-extrabold text-white">
              {syncedNextExp !== null
                ? `${formatCompactNumber(Math.max(0, syncedNextExp - syncedSoulExp))} EXP`
                : 'Max Lv.10'}
            </div>
          </div>
        </div>

        {/* Synchronized 10-Heart Progression (Lv.1 - Lv.10) */}
        <div className="rounded-2xl border border-purple-400/25 bg-[#191138] p-4 shadow">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-300" />
              <h3 className="font-display text-sm font-extrabold text-white">
                10-Heart CP Milestone Progression
              </h3>
            </div>
            <span className="font-mono-tabular text-xs font-bold text-amber-300">
              {formatCompactNumber(syncedSoulExp)}
              {syncedNextExp !== null ? ` / ${formatCompactNumber(syncedNextExp)} EXP` : ' EXP'}
            </span>
          </div>

          <CpMilestoneHearts currentLevel={syncedSoulLevel} variant="grid" />

          <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-[#24194A]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-purple-500 via-fuchsia-500 to-amber-400 transition-all duration-500"
              style={{
                width: `${
                  syncedSoulExp > 0
                    ? Math.max(4, Math.min(100, dashboard?.soulRealmProgressPercent ?? 0))
                    : 0
                }%`,
              }}
            />
          </div>
        </div>

        {/* Our Anniversary Scenic Card */}
        <div className="relative min-h-[86px] overflow-hidden rounded-2xl border border-amber-400/25 bg-[#140E2C]">
          <AnniversarySunsetBackdrop />
          <div className="relative z-10 flex items-center justify-between gap-3 px-4 py-4">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-300/35 bg-purple-600/30 text-amber-200 backdrop-blur-sm">
                <Calendar className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-[14px] font-bold text-white">Our Anniversary</div>
                <div className="truncate text-[15px] font-extrabold text-amber-300">
                  {daysTogether} {daysTogether === 1 ? 'Day' : 'Days'} Together
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled={celebratingAnniv}
              onClick={() => {
                if (dashboard?.anniversary.celebratableMilestone) {
                  void handleCelebrateAnniversary(dashboard.anniversary.celebratableMilestone.key);
                } else {
                  setShowAnniversaryModal(true);
                }
              }}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-full border border-amber-300/45 bg-[#2D1D5D]/95 px-4 py-2 text-xs font-bold text-white transition hover:bg-[#3A2775] disabled:opacity-50"
            >
              <span>{celebratingAnniv ? 'Saving...' : 'Celebrate'}</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // MAIN OVERVIEW (ACTIVE COUPLE DASHBOARD OR EMPTY STATE + PROPOSAL FLOW)
  // =========================================================================
  const selfPublicId = userProfile.publicId || userProfile.uid;

  const renderRequestsSection = () => (
    <div className="space-y-2.5">
      <h3 className="text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
        CP Proposal Requests ({cpRequests.length})
      </h3>
      {cpRequests.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">No CP requests yet.</p>
      ) : (
        cpRequests.map((req) => {
          const isIncoming =
            req.direction === 'incoming' ||
            req.toUid === selfPublicId ||
            req.toUid === userProfile.uid;
          return (
            <div
              key={req.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-white/10 dark:bg-[#132038]"
            >
              <div className="flex items-center gap-3">
                <RingSpriteArt ringNumber={req.ringNumber} size={38} alt={req.ringName} />
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {isIncoming
                      ? `${req.fromName} (${req.fromUid}) proposed to you`
                      : `You proposed to ${req.toName} (${req.toUid})`}
                  </div>
                  <div className="text-[11px] text-rose-600 dark:text-rose-200">
                    {req.ringName} · Status:{' '}
                    <span className="font-bold uppercase">{req.status}</span> · {req.timestamp}
                  </div>
                </div>
              </div>

              {req.status === 'pending' && isIncoming && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onRespondCpRequest?.(req.id, true)}
                    className="rounded-xl bg-emerald-500 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-emerald-600 dark:text-slate-950 dark:hover:bg-emerald-400"
                  >
                    Accept CP
                  </button>
                  <button
                    type="button"
                    onClick={() => onRespondCpRequest?.(req.id, false)}
                    className="rounded-xl bg-slate-200 px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-rose-100 hover:text-rose-700 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-rose-500/25 dark:hover:text-rose-200"
                  >
                    Decline
                  </button>
                </div>
              )}
              {req.status === 'pending' && !isIncoming && (
                <div className="flex items-center gap-2">
                  <span className="rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200">
                    Awaiting Partner
                  </span>
                  <button
                    type="button"
                    disabled={cancellingProposalId === req.id}
                    onClick={() => void handleCancelOutgoingRequest(req.id)}
                    className="rounded-xl border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-200 dark:hover:bg-rose-500/25"
                  >
                    {cancellingProposalId === req.id ? 'Cancelling...' : 'Cancel Request'}
                  </button>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );

  return (
    <div
      className={
        hasActiveCp
          ? 'mx-auto max-w-2xl space-y-4'
          : 'space-y-5 rounded-3xl border border-rose-200 bg-white p-5 shadow-sm sm:p-6 dark:border-rose-400/25 dark:bg-[#0D1526]'
      }
    >
      {/* Top Header shown only in Empty State (No Active CP) */}
      {!hasActiveCp && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              CP Life &amp; Ring Collection
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Each purchased ring grants 1× CP activation. Manage your CP partner, rings, moments,
              gifts, and milestones.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSubView('leaderboard')}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-[#132038] dark:text-slate-200 dark:hover:bg-[#1a2b4a]"
            >
              <Trophy className="h-3.5 w-3.5 text-amber-400" />
              <span>Leaderboard</span>
            </button>
            <button
              type="button"
              onClick={onOpenRingBox}
              className="inline-flex items-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-extrabold text-amber-800 hover:bg-amber-100 dark:border-amber-400/45 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500/25"
            >
              <RingSpriteArt
                ringNumber={equippedRing?.ringNumber ?? ownedRings[0]?.ringNumber ?? 1}
                size={22}
                alt="Ring Collection"
              />
              <span>Couple Room Ring Box ({ownedRings.length})</span>
            </button>
          </div>
        </div>
      )}

      {dashboardError && (
        <div className="flex items-center justify-between rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
          <span>{dashboardError}</span>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="font-bold underline"
          >
            Retry
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* ACTIVE COUPLE DASHBOARD (CP SOUL-REALM ONLY — COMPACT & CLEAN)    */}
      {/* ================================================================= */}
      {hasActiveCp ? (
        <CpSoulRealmDashboard
          authToken={authToken}
          refreshTick={cpRealtimeTick}
          coins={coins}
          gifts={gifts}
          activeTab={realmTab}
          onTabChange={setRealmTab}
          hubCounts={{
            totalGifts: dashboard?.counts.totalGifts ?? 0,
            totalMoments: dashboard?.counts.totalMoments ?? 0,
            unlockedTitles: dashboard?.counts.unlockedTitles ?? 1,
            cpRank: dashboard?.cpRank ?? null,
            totalCouples: dashboard?.totalActiveCouples ?? 0,
            ownedRingsCount: ownedRings.length,
            cpCharm: effectiveCpCharm,
            cpCharmLevel: effectiveCpLvl.level,
            coupleRoomOnline: dashboard?.coupleRoom ? dashboard.coupleRoom.memberCount : null,
          }}
          relationshipTagsSlot={
            children || cpRequests.length > 0 ? (
              <div className="space-y-3">
                {children}
                {cpRequests.length > 0 && renderRequestsSection()}
              </div>
            ) : undefined
          }
          onBackToProfile={onBackToProfile}
          onInspectPartner={onInspectUserById}
          onOpenDirectChat={onOpenDirectChat}
          onOpenSubView={(view) => {
            setRealmTab('features');
            setSubView(view);
          }}
          onOpenCpDetailCard={onOpenCpDetailCard}
          onOpenAnniversary={() => setShowAnniversaryModal(true)}
          onOpenRingBox={onOpenRingBox}
          onOpenEndCp={() => setShowEndCpModal(true)}
          onSendGift={onSendGift}
          onNotice={onNotice}
        />
      ) : (
        /* ================================================================= */
        /* SINGLE STATE: CP FIND + SOUL-RESONANCE RADAR ECOSYSTEM            */
        /* ================================================================= */
        <div className="space-y-4">
          <CpFindRadarFlow
            authToken={authToken}
            userProfile={userProfile}
            cpRequests={cpRequests}
            autoOpenTargetPublicId={autoOpenCpTargetPublicId}
            radarRefreshTick={cpRealtimeTick}
            onClearAutoOpenTarget={onClearAutoOpenCpTarget}
            onBuyRingNow={(target) => {
              if (onBuyRingForCpTarget) {
                onBuyRingForCpTarget(target);
              } else {
                onOpenShopRings();
              }
            }}
            onOpenDirectChat={onOpenDirectChat}
            onRespondCpRequest={onRespondCpRequest}
            onCancelCpRequest={onCancelCpRequest}
            onProposalCreated={() => {
              void loadDashboard();
            }}
            onNotice={onNotice}
          />

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-200 bg-slate-50 p-4 sm:p-5 dark:border-indigo-400/25 dark:bg-[#132038]">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-rose-400/30 bg-rose-500/10">
                <Heart className="h-5 w-5 text-rose-400" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  No active CP yet.
                </div>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  Find a partner, choose an owned Bond Ring, and send a synchronized CP proposal.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowPartnerSearch((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-cyan-400"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Find a Partner</span>
              </button>
              <button
                type="button"
                onClick={() => setSubView('rings')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-[#0A101D] dark:text-slate-200 dark:hover:bg-white/10"
              >
                <Gem className="h-3.5 w-3.5 text-amber-400" />
                <span>View Ring Collection</span>
              </button>
              <button
                type="button"
                onClick={() => setSubView('history')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-[#0A101D] dark:text-slate-200 dark:hover:bg-white/10"
              >
                <History className="h-3.5 w-3.5 text-indigo-400" />
                <span>History</span>
              </button>
            </div>
          </div>

          {/* Live Partner Search Drawer */}
          {showPartnerSearch && (
            <div className="space-y-3 rounded-2xl border border-cyan-400/30 bg-slate-50 p-4 dark:bg-[#132038]">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Search Registered Players
                </div>
                <button
                  type="button"
                  onClick={() => setShowPartnerSearch(false)}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Close
                </button>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by display name or Public User ID..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs text-slate-900 focus:border-cyan-400 focus:outline-none dark:border-white/15 dark:bg-[#070B14] dark:text-white"
                />
              </div>
              {searchLoading ? (
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Searching players...</span>
                </div>
              ) : searchQuery.trim().length >= 2 && searchResults.length === 0 ? (
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  No matching players found.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {searchResults.map((u) => {
                    const alreadyTaken = Boolean(u.cpPartner);
                    return (
                      <div
                        key={u.publicId || u.uid}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-white/10 dark:bg-[#0A101D]"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <AvatarCircle name={u.name} photoUrl={u.photoUrl} size={34} />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-slate-900 dark:text-white">
                              {u.name}
                            </div>
                            <div className="font-mono-tabular text-[10px] text-slate-500 dark:text-slate-400">
                              ID: {u.publicId || u.uid}
                              {alreadyTaken ? ' · In a CP' : ''}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={alreadyTaken}
                          onClick={() => {
                            setCpTargetUid(u.publicId || u.uid);
                            setCpTargetName(u.name);
                            setCpTargetPhoto(u.photoUrl ?? null);
                            setShowPartnerSearch(false);
                          }}
                          className="shrink-0 rounded-lg bg-cyan-500 px-2.5 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-cyan-400 disabled:opacity-40"
                        >
                          {alreadyTaken ? 'Taken' : 'Select'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Guided 3-Step CP Bond Ring Proposal Flow */}
          <div className="space-y-3.5 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-[#132038]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  Send CP Bond Ring Proposal
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Step 1: Choose partner · Step 2: Select owned Bond Ring · Step 3: Confirm proposal
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubView('rings')}
                className="text-xs font-bold text-cyan-600 hover:underline dark:text-cyan-300"
              >
                Browse Rings
              </button>
            </div>

            {ownedRings.length === 0 || cpAvailableRings.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs dark:border-amber-400/35 dark:bg-amber-500/10">
                <div>
                  <div className="font-bold text-amber-800 dark:text-amber-200">
                    {ownedRings.length === 0
                      ? 'Ring Purchase Required'
                      : 'All Owned Rings Have Used Their 1-Time CP Charge'}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                    {ownedRings.length === 0
                      ? 'You must purchase & own a Ring in the Shop before sending a CP proposal.'
                      : 'Each purchased ring grants 1 CP activation. Buy another ring in the Shop to propose again.'}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSubView('rings')}
                    className="rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-cyan-400"
                  >
                    Buy Ring
                  </button>
                  <button
                    type="button"
                    onClick={onOpenShopRings}
                    className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-800 dark:text-amber-200"
                  >
                    Open Shop
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="cp-target-id"
                      className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                    >
                      1. Partner Public User ID or Friend
                    </label>
                    <input
                      id="cp-target-id"
                      type="text"
                      value={cpTargetUid}
                      onChange={(e) => {
                        setCpTargetUid(e.target.value);
                        const matched = friends.find(
                          (f) => f.publicId === e.target.value || f.uid === e.target.value
                        );
                        setCpTargetName(matched?.name || '');
                        setCpTargetPhoto(matched?.photoUrl ?? null);
                      }}
                      placeholder="Enter Public User ID (e.g. 100002)"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono-tabular text-xs text-slate-900 focus:border-cyan-400 focus:outline-none dark:border-white/15 dark:bg-[#070B14] dark:text-white"
                    />
                    {friends.length > 0 && (
                      <select
                        aria-label="Quick pick from Friends"
                        value={
                          friends.some((f) => (f.publicId || f.uid) === cpTargetUid)
                            ? cpTargetUid
                            : ''
                        }
                        onChange={(e) => {
                          if (!e.target.value) return;
                          const fr = friends.find((f) => (f.publicId || f.uid) === e.target.value);
                          setCpTargetUid(e.target.value);
                          setCpTargetName(fr?.name || '');
                          setCpTargetPhoto(fr?.photoUrl ?? null);
                        }}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] text-slate-700 focus:border-cyan-400 focus:outline-none dark:border-white/15 dark:bg-[#070B14] dark:text-slate-300"
                      >
                        <option value="">-- Quick pick from Friends --</option>
                        {friends.map((f) => (
                          <option key={f.uid} value={f.publicId || f.uid}>
                            {f.name} ({f.publicId || f.uid})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="cp-ring-select"
                      className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                    >
                      2. Choose Owned Ring (1× CP Charge)
                    </label>
                    <select
                      id="cp-ring-select"
                      value={selectedBondRing?.ringNumber ?? ''}
                      onChange={(e) => setCpRingNumber(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-cyan-400 focus:outline-none dark:border-white/15 dark:bg-[#070B14] dark:text-white"
                    >
                      {ownedRings.map((r) => {
                        const usable = (ringCpRemainingById[r.id] ?? 1) > 0;
                        return (
                          <option key={r.id} value={r.ringNumber ?? 1} disabled={!usable}>
                            Ring #{r.ringNumber}: {r.name}{' '}
                            {usable ? '(1× CP Ready)' : '(CP Used)'}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-2.5">
                    <RingSpriteArt
                      ringNumber={selectedBondRing?.ringNumber ?? 1}
                      size={40}
                      alt={selectedBondRing?.name || 'Bond Ring'}
                      imageUrl={selectedBondRing?.imageUrl}
                    />
                    <div className="text-xs">
                      <div className="font-bold text-slate-900 dark:text-white">
                        {selectedBondRing?.name || `Ring #${cpRingNumber}`}
                      </div>
                      <div className="text-[11px] text-rose-600 dark:text-rose-300">
                        1× CP Activation Ready
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!selectedBondRing || !cpTargetUid.trim()}
                    onClick={() => setShowConfirmProposalModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-cyan-400 disabled:opacity-40"
                  >
                    <Heart className="h-3.5 w-3.5" />
                    <span>Review &amp; Send Proposal</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* CP Bond Level Milestones (Empty State) */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-[#132038]">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-rose-600 dark:text-rose-200">
                CP Bond Level Milestones (Gift Charms Exchanged)
              </div>
              <button
                type="button"
                onClick={() => setShowAllMilestones((v) => !v)}
                className="text-[11px] font-bold text-cyan-600 hover:underline dark:text-cyan-300"
              >
                {showAllMilestones ? 'Show Lv.1–5' : 'Show All Lv.1–10'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {(showAllMilestones ? CP_LEVELS : CP_LEVELS.slice(0, 5)).map((tier) => {
                const idx = tier.level - 1;
                const prevMin = idx === 0 ? 0 : CP_LEVELS[idx - 1].minCharm;
                const step = tier.minCharm - prevMin;
                return (
                  <div
                    key={tier.level}
                    className="rounded-xl border border-slate-200 bg-white/80 p-2.5 text-center dark:border-white/10 dark:bg-[#0A101D]"
                  >
                    <div className="flex items-center justify-center gap-1 text-[10px] font-black text-rose-600 dark:text-rose-300">
                      <span>CP Lv.{tier.level}</span>
                    </div>
                    <div className="mt-0.5 truncate text-[10px] font-semibold text-slate-800 dark:text-white">
                      {tier.title}
                    </div>
                    <div className="mt-0.5 font-mono-tabular text-[9px] text-amber-600 dark:text-amber-300">
                      {idx === 0
                        ? '0 Charms'
                        : `+${step.toLocaleString()} (${tier.minCharm.toLocaleString()})`}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {renderRequestsSection()}
        </div>
      )}

      {/* Preserved Relationship Tag Tokens Slot (Single state main view; Active state inside CP Features) */}
      {!hasActiveCp && children}

      {/* ================================================================= */}
      {/* MODAL: OUR ANNIVERSARY MILESTONES                                 */}
      {/* ================================================================= */}
      {showAnniversaryModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-4 rounded-[22px] border border-white/15 bg-[#12172E] p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-400/30 bg-indigo-500/20 text-indigo-200">
                  <Calendar className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-extrabold text-white">
                    Our Anniversary
                  </h3>
                  <p className="text-xs font-semibold text-amber-300">
                    {daysTogether} {daysTogether === 1 ? 'Day' : 'Days'} Together · Since{' '}
                    {dashboard?.startedAt
                      ? formatDateShort(dashboard.startedAt)
                      : userProfile.cpPartner?.since || 'Active'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAnniversaryModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              {(dashboard?.anniversary.milestones || []).map((m) => {
                const daysRemaining = Math.max(0, m.days - daysTogether);
                return (
                  <div
                    key={m.key}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                      m.celebrated
                        ? 'border-emerald-400/30 bg-emerald-500/10'
                        : m.reached
                        ? 'border-amber-400/35 bg-amber-500/10'
                        : 'border-white/10 bg-[#18203B]'
                    }`}
                  >
                    <div>
                      <div className="font-bold text-white">{m.label}</div>
                      <div className="text-[11px] text-slate-400">
                        {m.celebrated
                          ? 'Celebrated together'
                          : m.reached
                          ? 'Milestone reached!'
                          : `${daysRemaining} ${daysRemaining === 1 ? 'day' : 'days'} remaining`}
                      </div>
                    </div>
                    {m.celebrated ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                        <Check className="h-3 w-3" />
                        <span>Celebrated</span>
                      </span>
                    ) : m.reached ? (
                      <button
                        type="button"
                        disabled={celebratingAnniv}
                        onClick={() => void handleCelebrateAnniversary(m.key)}
                        className="rounded-full bg-[#362B7A] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#46379C] disabled:opacity-50"
                      >
                        {celebratingAnniv ? 'Saving...' : 'Celebrate'}
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-mono-tabular text-[11px] font-semibold text-slate-400">
                        <Lock className="h-3 w-3" />
                        <span>Day {m.days}</span>
                      </span>
                    )}
                  </div>
                );
              })}
              {(!dashboard?.anniversary.milestones ||
                dashboard.anniversary.milestones.length === 0) && (
                <div className="rounded-xl border border-white/10 bg-[#18203B] p-4 text-center text-xs text-slate-300">
                  Stay active together to unlock anniversary milestones!
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowAnniversaryModal(false)}
                className="rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-bold text-slate-200 hover:bg-white/10"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: CONFIRM CP PROPOSAL (STEP 3)                               */}
      {/* ================================================================= */}
      {showConfirmProposalModal && selectedBondRing && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-white/15 dark:bg-[#0D1526]">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Confirm CP Proposal
              </h3>
              <button
                type="button"
                onClick={() => setShowConfirmProposalModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-white/10 dark:bg-[#132038]">
              <div className="flex items-center gap-3">
                <AvatarCircle
                  name={cpTargetName || cpTargetUid}
                  photoUrl={cpTargetPhoto}
                  size={40}
                  accent="rose"
                />
                <div>
                  <div className="text-[10px] uppercase text-slate-500 dark:text-slate-400">
                    Recipient
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {cpTargetName || `User ${cpTargetUid}`}
                  </div>
                  <div className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                    Public ID: {cpTargetUid.trim()}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3 border-t border-slate-200 pt-2.5 dark:border-white/10">
                <RingSpriteArt
                  ringNumber={selectedBondRing.ringNumber ?? 1}
                  imageUrl={selectedBondRing.imageUrl}
                  size={38}
                  alt={selectedBondRing.name}
                />
                <div>
                  <div className="text-[10px] uppercase text-slate-500 dark:text-slate-400">
                    Selected Bond Ring
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {selectedBondRing.name}
                  </div>
                  <div className="text-[11px] text-amber-600 dark:text-amber-300">
                    Uses 1× CP activation charge upon partner acceptance
                  </div>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowConfirmProposalModal(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 dark:border-white/15 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmProposal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-cyan-400"
              >
                <UserCheck className="h-3.5 w-3.5" />
                <span>Send Proposal</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: END CP / UNBIND EXPLICIT CONFIRMATION                      */}
      {/* ================================================================= */}
      {showEndCpModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-rose-400/35 bg-white p-5 shadow-xl dark:bg-[#0D1526]">
            <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-300">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h3 className="font-display text-base font-bold">End CP Relationship?</h3>
            </div>
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 dark:border-white/10 dark:bg-[#132038] dark:text-slate-300">
              <p>
                You are about to unbind your active CP partnership with{' '}
                <strong className="text-slate-900 dark:text-white">{activePartnerName}</strong> (
                <span className="font-mono-tabular">{activePartnerUid}</span>).
              </p>
              <ul className="list-disc space-y-1 pl-4 text-[11px] text-slate-600 dark:text-slate-400">
                <li>Active CP status and linked Lover tag will end immediately for both partners.</li>
                <li>Your CP History record is preserved for reference.</li>
                <li>Owned rings remain in your inventory (1× CP charges already consumed are not refunded).</li>
                <li>Both users become eligible for new CP proposals afterward.</li>
              </ul>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={endingCp}
                onClick={() => setShowEndCpModal(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 dark:border-white/15 dark:text-slate-300"
              >
                Keep CP Bond
              </button>
              <button
                type="button"
                disabled={endingCp}
                onClick={handleConfirmEndCp}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {endingCp ? 'Ending...' : 'Confirm End CP'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
