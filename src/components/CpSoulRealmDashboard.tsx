import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Calendar,
  CalendarCheck2,
  Camera,
  ChevronDown,
  ChevronRight,
  Coins,
  Check,
  Crown,
  Droplets,
  Eye,
  Flame,
  Gamepad2,
  Gem,
  Gift as GiftIcon,
  Heart,
  History,
  LayoutGrid,
  Loader2,
  Lock,
  MessageCircle,
  Mic,
  Palette,
  PawPrint,
  Send,
  ShieldAlert,
  Sparkles,
  Swords,
  Trophy,
  User,
  Utensils,
  X,
} from 'lucide-react';
import { CpSoulRealmIsland3D } from './CpSoulRealmIsland3D';
import { CpMilestoneHearts } from './CpMilestoneHearts';
import { formatCompactNumber } from '../utils/numberFormat';
import { resolveAssetUrl } from '../utils/assetUrl';
import { ZayroCoinArt } from '../graphics/SpriteArtwork';
import type { VirtualGift } from '../types';
import type { CpSubView } from './CpCoupleHub';

interface SoulRealmLevelItem {
  level: number;
  title: string;
  islandStageName: string;
  islandAssetUrl?: string | null;
  requiredExp: number;
  unlockSummary: string;
  rewardKey: string;
  rewardTitle: string;
  rewardCoins: number;
  rewardCharm: number;
  unlocked: boolean;
  claimed: boolean;
  partnerClaimed?: boolean;
}

interface SoulRealmUnlockable {
  id: string;
  kind: 'theme' | 'pet' | 'decor';
  name: string;
  description: string;
  requiredLevel: number;
  accentHex: string;
  unlocked: boolean;
  equipped: boolean;
}

interface PlayTogetherActivity {
  id: string;
  title: string;
  description: string;
  rewardExp: number;
  dailyLimit: number;
  minLevel: number;
  enabled: boolean;
  unlocked: boolean;
  completedToday: number;
  remainingToday: number;
}

interface SoulRealmPayload {
  relationshipId: string;
  startedAt: string;
  daysTogether: number;
  ringItemId: string;
  ringNumber: number;
  ringName: string;
  ringImageUrl: string | null;
  cpCharm: number;
  pairGuardCharm: number;
  soulRealmExp: number;
  soulRealmLevel: number;
  currentStage: {
    level: number;
    title: string;
    islandStageName: string;
    requiredExp: number;
    unlockSummary?: string;
    rewardCoins?: number;
    rewardCharm?: number;
  };
  nextStage: {
    level: number;
    title: string;
    islandStageName: string;
    requiredExp: number;
  } | null;
  remainingExpToNext: number;
  progressPercent: number;
  islandTheme: string;
  equippedPetId: string | null;
  equippedDecorIds: string[];
  checkedInToday: boolean;
  checkinStreak: number;
  dailyCheckinExp: number;
  giftExpConfig?: {
    enabled: boolean;
    giftCoinsPerExp: number;
  };
  loveTree: {
    enabled: boolean;
    unlocked: boolean;
    minLevel: number;
    level: number;
    waterCount: number;
    rewardExp: number;
    cooldownHours: number;
    lastWateredAt: string | null;
    nextWaterAvailableAt: string | null;
    canWater: boolean;
  };
  pet: {
    enabled: boolean;
    unlocked: boolean;
    minLevel: number;
    activePetId: string | null;
    level: number;
    exp: number;
    nextLevelExp: number;
    happiness: number;
    feedCount: number;
    feedsToday: number;
    dailyLimit: number;
    costCoins: number;
    rewardExp: number;
    lastFedAt: string | null;
    canFeed: boolean;
  };
  playTogether: PlayTogetherActivity[];
  self: {
    publicId: string;
    name: string;
    photoUrl: string | null;
    coins?: number;
  };
  partner: {
    publicId: string;
    name: string;
    photoUrl: string | null;
    level: number;
    vipLevel: number;
    online: boolean;
  };
  levels: SoulRealmLevelItem[];
  unlockables: SoulRealmUnlockable[];
  recentExpEvents: Array<{
    id: number;
    delta: number;
    expAfter: number;
    levelAfter: number;
    source: string;
    actorName?: string;
    createdAt: string;
  }>;
  recentActivities?: Array<{
    id: number;
    activityType: string;
    activityKey: string;
    expAwarded: number;
    coinCost: number;
    actorName: string;
    createdAt: string;
  }>;
}

interface ArenaCoupleEntry {
  rank: number;
  relationshipId: string;
  isCurrentUserCouple: boolean;
  soulRealmLevel: number;
  soulRealmExp: number;
  cpCharm: number;
  powerRating: number;
  ringName: string;
  ringNumber: number;
  userA: { publicId: string; name: string; photoUrl: string | null };
  userB: { publicId: string; name: string; photoUrl: string | null };
}

interface ArenaPayload {
  ok: boolean;
  myCoupleRank: number | null;
  myPower: number;
  entries: ArenaCoupleEntry[];
}

export type RealmNavTab = 'overview' | 'features' | 'roadmap' | 'arena';

export interface CpHubFeatureCounts {
  totalGifts: number;
  totalMoments: number;
  unlockedTitles: number;
  cpRank: number | null;
  totalCouples: number;
  ownedRingsCount: number;
  cpCharm: number;
  cpCharmLevel: number;
  coupleRoomOnline: number | null;
}

interface CpSoulRealmDashboardProps {
  authToken?: string | null;
  refreshTick?: number;
  coins?: number;
  gifts?: VirtualGift[];
  activeTab?: RealmNavTab;
  onTabChange?: (tab: RealmNavTab) => void;
  hubCounts?: CpHubFeatureCounts;
  relationshipTagsSlot?: React.ReactNode;
  onBackToProfile?: () => void;
  onInspectPartner?: (publicId: string) => void;
  onOpenDirectChat?: (publicId: string) => void;
  onOpenSubView?: (view: CpSubView) => void;
  onOpenCpDetailCard?: () => void;
  onOpenAnniversary?: () => void;
  onOpenRingBox?: () => void;
  onOpenEndCp?: () => void;
  onSendGift?: (
    gift: VirtualGift,
    recipientName: string,
    quantity?: number,
    recipientUid?: string,
    customMessage?: string,
    opts?: { dmPeerUid?: string }
  ) => void;
  onNotice?: (message: string) => void;
}

function formatCountdownMs(ms: number): string {
  if (ms <= 0) return 'Ready';
  const totalSec = Math.floor(ms / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export const CpSoulRealmDashboard: React.FC<CpSoulRealmDashboardProps> = ({
  authToken,
  refreshTick = 0,
  coins,
  gifts = [],
  activeTab,
  onTabChange,
  hubCounts,
  relationshipTagsSlot,
  onBackToProfile,
  onInspectPartner,
  onOpenDirectChat,
  onOpenSubView,
  onOpenCpDetailCard,
  onOpenAnniversary,
  onOpenRingBox,
  onOpenEndCp,
  onSendGift,
  onNotice,
}) => {
  const [realm, setRealm] = useState<SoulRealmPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [internalNavTab, setInternalNavTab] = useState<RealmNavTab>('overview');

  const navTab = activeTab ?? internalNavTab;
  const setNavTab = useCallback(
    (next: RealmNavTab) => {
      if (onTabChange) {
        onTabChange(next);
      } else {
        setInternalNavTab(next);
      }
    },
    [onTabChange]
  );

  // Expandable accordions inside CP Features (collapsed by default for compact layout)
  const [openFeatureGroup, setOpenFeatureGroup] = useState<
    'activities' | 'customize' | 'settings' | null
  >(null);

  const [checkinBusy, setCheckinBusy] = useState(false);
  const [wateringBusy, setWateringBusy] = useState(false);
  const [feedingBusy, setFeedingBusy] = useState(false);
  const [playingActId, setPlayingActId] = useState<string | null>(null);
  const [claimingKey, setClaimingKey] = useState<string | null>(null);
  const [savingCustom, setSavingCustom] = useState(false);

  // 3D Animation FX triggers & Roadmap stage preview
  const [waterBurstTick, setWaterBurstTick] = useState(0);
  const [feedBurstTick, setFeedBurstTick] = useState(0);
  const [evolutionTick, setEvolutionTick] = useState(0);
  const [previewLevel, setPreviewLevel] = useState<number | null>(null);

  // Modals
  const [showSendGiftModal, setShowSendGiftModal] = useState(false);
  const [selectedGiftId, setSelectedGiftId] = useState('');
  const [giftQty, setGiftQty] = useState(1);
  const [giftNote, setGiftNote] = useState('');
  const [sendingGift, setSendingGift] = useState(false);

  const [showPlayTogetherModal, setShowPlayTogetherModal] = useState(false);
  const [selectedRoadmapLevel, setSelectedRoadmapLevel] = useState<SoulRealmLevelItem | null>(null);
  const [levelUpCelebration, setLevelUpCelebration] = useState<{
    prevLevel: number;
    newLevel: number;
    stage: SoulRealmLevelItem;
  } | null>(null);

  // Arena State
  const [arena, setArena] = useState<ArenaPayload | null>(null);
  const [arenaLoading, setArenaLoading] = useState(false);

  // Live Love Tree Cooldown ticker
  const [nowMs, setNowMs] = useState(() => Date.now());
  const prevLevelRef = useRef<number | null>(null);

  const headers = useMemo<Record<string, string>>(() => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (authToken) h.Authorization = `Bearer ${authToken}`;
    return h;
  }, [authToken]);

  const applyRealmState = useCallback((nextRealm: SoulRealmPayload | null) => {
    if (!nextRealm) {
      setRealm(null);
      return;
    }
    if (prevLevelRef.current !== null && nextRealm.soulRealmLevel > prevLevelRef.current) {
      const stage =
        nextRealm.levels.find((l) => l.level === nextRealm.soulRealmLevel) || nextRealm.levels[0];
      setEvolutionTick((t) => t + 1);
      if (stage) {
        setLevelUpCelebration({
          prevLevel: prevLevelRef.current,
          newLevel: nextRealm.soulRealmLevel,
          stage,
        });
      }
    }
    prevLevelRef.current = nextRealm.soulRealmLevel;
    setRealm(nextRealm);
  }, []);

  const fetchSoulRealm = useCallback(async () => {
    try {
      const resp = await fetch('/api/cp/soul-realm', { headers, credentials: 'include' });
      const data = (await resp.json()) as {
        ok?: boolean;
        soulRealm?: SoulRealmPayload | null;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Failed to load CP Soul-Realm.');
      }
      applyRealmState(data.soulRealm ?? null);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load CP Soul-Realm.');
    } finally {
      setLoading(false);
    }
  }, [applyRealmState, headers]);

  const fetchArena = useCallback(async () => {
    setArenaLoading(true);
    try {
      const resp = await fetch('/api/cp/soul-realm/arena', { headers, credentials: 'include' });
      const data = (await resp.json()) as ArenaPayload;
      if (resp.ok && data.ok) {
        setArena(data);
      }
    } finally {
      setArenaLoading(false);
    }
  }, [headers]);

  useEffect(() => {
    void fetchSoulRealm();
  }, [fetchSoulRealm, refreshTick]);

  useEffect(() => {
    if (navTab === 'arena') {
      void fetchArena();
    }
  }, [navTab, fetchArena, refreshTick]);

  useEffect(() => {
    if (!realm?.loveTree?.nextWaterAvailableAt) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [realm?.loveTree?.nextWaterAvailableAt]);

  const handleDailyCheckin = async () => {
    if (!realm || realm.checkedInToday || checkinBusy) return;
    setCheckinBusy(true);
    try {
      const resp = await fetch('/api/cp/soul-realm/checkin', {
        method: 'POST',
        headers,
        credentials: 'include',
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        soulRealm?: SoulRealmPayload;
        checkin?: { delta?: number; leveledUp?: boolean; levelAfter?: number };
      };
      if (!resp.ok || !data.ok) throw new Error(data.error || 'Daily check-in failed.');
      if (data.soulRealm) applyRealmState(data.soulRealm);
      onNotice?.(
        data.checkin?.leveledUp
          ? `Soul-Realm Evolved to Level ${data.checkin.levelAfter}! (+${data.checkin.delta} EXP)`
          : `Daily Bond Check-In complete! +${data.checkin?.delta ?? realm.dailyCheckinExp} Shared CP EXP`
      );
    } catch (err) {
      onNotice?.(err instanceof Error ? err.message : 'Daily check-in failed.');
    } finally {
      setCheckinBusy(false);
    }
  };

  const handleWaterLoveTree = async () => {
    if (!realm || wateringBusy) return;
    if (!realm.loveTree.unlocked) {
      onNotice?.(`Water Love Tree unlocks at Soul-Realm Level ${realm.loveTree.minLevel}!`);
      return;
    }
    if (!realm.loveTree.canWater) {
      const rem = realm.loveTree.nextWaterAvailableAt
        ? Math.max(0, new Date(realm.loveTree.nextWaterAvailableAt).getTime() - Date.now())
        : 0;
      onNotice?.(
        rem > 0
          ? `Love Tree cooling down — next watering in ${formatCountdownMs(rem)}.`
          : 'Love Tree watering is currently paused.'
      );
      return;
    }
    setWateringBusy(true);
    try {
      const resp = await fetch('/api/cp/soul-realm/water-tree', {
        method: 'POST',
        headers,
        credentials: 'include',
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        soulRealm?: SoulRealmPayload;
        waterTree?: { delta?: number; loveTreeLevel?: number };
      };
      if (!resp.ok || !data.ok) throw new Error(data.error || 'Unable to water Love Tree.');
      if (data.soulRealm) applyRealmState(data.soulRealm);
      setWaterBurstTick((t) => t + 1);
      onNotice?.(
        `Love Tree nourished! Tree Lv.${data.waterTree?.loveTreeLevel ?? realm.loveTree.level} (+${
          data.waterTree?.delta ?? realm.loveTree.rewardExp
        } EXP)`
      );
    } catch (err) {
      onNotice?.(err instanceof Error ? err.message : 'Unable to water Love Tree.');
    } finally {
      setWateringBusy(false);
    }
  };

  const handleFeedPet = async () => {
    if (!realm || feedingBusy) return;
    if (!realm.pet.unlocked) {
      onNotice?.(`Companion Pets unlock at Soul-Realm Level ${realm.pet.minLevel} (Blossom Garden)!`);
      return;
    }
    if (!realm.pet.canFeed) {
      onNotice?.(
        `Daily Pet feeding limit reached (${realm.pet.feedsToday}/${realm.pet.dailyLimit} today).`
      );
      return;
    }
    setFeedingBusy(true);
    try {
      const resp = await fetch('/api/cp/soul-realm/feed-pet', {
        method: 'POST',
        headers,
        credentials: 'include',
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        soulRealm?: SoulRealmPayload;
        feedPet?: { delta?: number; petLevel?: number; petHappiness?: number };
      };
      if (!resp.ok || !data.ok) throw new Error(data.error || 'Unable to feed Companion Pet.');
      if (data.soulRealm) applyRealmState(data.soulRealm);
      setFeedBurstTick((t) => t + 1);
      onNotice?.(
        `Companion Pet fed! Pet Lv.${data.feedPet?.petLevel ?? realm.pet.level} · Happiness ${
          data.feedPet?.petHappiness ?? 100
        }% (+${data.feedPet?.delta ?? realm.pet.rewardExp} EXP)`
      );
    } catch (err) {
      onNotice?.(err instanceof Error ? err.message : 'Unable to feed Companion Pet.');
    } finally {
      setFeedingBusy(false);
    }
  };

  const handleCompletePlayTogether = async (activityId: string) => {
    if (playingActId) return;
    setPlayingActId(activityId);
    try {
      const resp = await fetch('/api/cp/soul-realm/play-together', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ activityId }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        soulRealm?: SoulRealmPayload;
        playTogether?: { delta?: number; activityTitle?: string };
      };
      if (!resp.ok || !data.ok) throw new Error(data.error || 'Activity failed.');
      if (data.soulRealm) applyRealmState(data.soulRealm);
      setEvolutionTick((t) => t + 1);
      onNotice?.(
        `${data.playTogether?.activityTitle || 'Couple Activity'} complete! +${
          data.playTogether?.delta ?? 0
        } Shared EXP`
      );
    } catch (err) {
      onNotice?.(err instanceof Error ? err.message : 'Activity failed.');
    } finally {
      setPlayingActId(null);
    }
  };

  const handleClaimReward = async (rewardKey: string) => {
    if (claimingKey) return;
    setClaimingKey(rewardKey);
    try {
      const resp = await fetch('/api/cp/soul-realm/claim-reward', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ rewardKey }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        soulRealm?: SoulRealmPayload;
        claim?: { rewardTitle?: string; rewardCharm?: number; rewardCoins?: number };
      };
      if (!resp.ok || !data.ok) throw new Error(data.error || 'Failed to claim reward.');
      if (data.soulRealm) {
        applyRealmState(data.soulRealm);
        if (selectedRoadmapLevel?.rewardKey === rewardKey) {
          const updatedItem = data.soulRealm.levels.find((l) => l.rewardKey === rewardKey);
          if (updatedItem) setSelectedRoadmapLevel(updatedItem);
        }
      }
      onNotice?.(
        `Claimed "${data.claim?.rewardTitle}" (+${data.claim?.rewardCharm ?? 0} Charm${
          (data.claim?.rewardCoins ?? 0) > 0 ? `, +${data.claim?.rewardCoins} Coins` : ''
        })!`
      );
    } catch (err) {
      onNotice?.(err instanceof Error ? err.message : 'Failed to claim reward.');
    } finally {
      setClaimingKey(null);
    }
  };

  const handleCustomize = async (patch: {
    islandTheme?: string;
    equippedPetId?: string | null;
    equippedDecorIds?: string[];
  }) => {
    if (savingCustom) return;
    setSavingCustom(true);
    try {
      const resp = await fetch('/api/cp/soul-realm/customize', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify(patch),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        soulRealm?: SoulRealmPayload;
      };
      if (!resp.ok || !data.ok) throw new Error(data.error || 'Unable to update 3D Island.');
      if (data.soulRealm) applyRealmState(data.soulRealm);
      onNotice?.('3D Soul-Realm Sanctuary updated & synced with your partner!');
    } catch (err) {
      onNotice?.(err instanceof Error ? err.message : 'Unable to update 3D Island.');
    } finally {
      setSavingCustom(false);
    }
  };

  const handleSendGiftSubmit = () => {
    if (!realm || !onSendGift) return;
    const gift = gifts.find((g) => g.id === selectedGiftId) ?? gifts[0];
    if (!gift) return;
    const total = gift.cost * giftQty;
    const availableCoins = typeof coins === 'number' ? coins : (realm.self.coins ?? 0);
    if (availableCoins < total) {
      onNotice?.(`Insufficient Coins. Need ${total.toLocaleString()} Coins.`);
      return;
    }
    setSendingGift(true);
    onSendGift(gift, realm.partner.name, giftQty, realm.partner.publicId, giftNote.trim() || undefined, {
      dmPeerUid: realm.partner.publicId,
    });
    setShowSendGiftModal(false);
    setGiftNote('');
    setGiftQty(1);
    window.setTimeout(() => {
      setSendingGift(false);
      void fetchSoulRealm();
    }, 950);
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center rounded-3xl border border-amber-400/25 bg-[#120C29] py-14 text-purple-200">
        <Loader2 className="h-8 w-8 animate-spin text-amber-300" />
        <p className="mt-2 text-xs font-semibold">Entering your CP Soul-Realm…</p>
      </div>
    );
  }

  if (error || !realm) {
    return (
      <div className="rounded-2xl border border-rose-400/30 bg-rose-950/40 p-4 text-xs text-rose-200">
        {error || 'No active CP Soul-Realm found.'}
      </div>
    );
  }

  const effectiveCoins = typeof coins === 'number' ? coins : (realm.self.coins ?? 0);
  const themes = realm.unlockables.filter((u) => u.kind === 'theme');
  const pets = realm.unlockables.filter((u) => u.kind === 'pet');
  const decors = realm.unlockables.filter((u) => u.kind === 'decor');

  const waterCooldownRemainingMs = realm.loveTree.nextWaterAvailableAt
    ? Math.max(0, new Date(realm.loveTree.nextWaterAvailableAt).getTime() - nowMs)
    : 0;
  const activeStageMeta = previewLevel
    ? realm.levels.find((l) => l.level === previewLevel) ?? realm.currentStage
    : realm.currentStage;
  const selectedGiftObj = gifts.find((g) => g.id === selectedGiftId) ?? gifts[0] ?? null;
  const claimableRoadmapCount = realm.levels.filter((l) => l.unlocked && !l.claimed).length;
  const cpCharmDisplay = hubCounts?.cpCharm ?? realm.cpCharm;
  const cpCharmLevelDisplay = hubCounts?.cpCharmLevel ?? realm.soulRealmLevel;

  return (
    <div className="space-y-3">
      {/* =================================================================== */}
      {/* VIEW 1: ACTIVE COUPLE MAIN DASHBOARD (STRICT 1 -> 6 ORDER)          */}
      {/* =================================================================== */}
      {navTab === 'overview' && (
        <>
          {/* 1. COMPACT TOP HEADER (Back to Profile + Coin Balance) */}
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-400/25 bg-[#160F31] px-3 py-2 text-white shadow-lg">
            <div className="flex min-w-0 items-center gap-2">
              {onBackToProfile && (
                <button
                  type="button"
                  onClick={onBackToProfile}
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-purple-400/25 bg-purple-950/70 px-2.5 py-1.5 text-[11px] font-bold text-purple-100 transition hover:bg-purple-900/70"
                >
                  <ArrowLeft className="h-3.5 w-3.5 text-amber-300" />
                  <span>Back</span>
                </button>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate font-display text-xs font-black tracking-wide text-amber-200 sm:text-sm">
                    CP SOUL-REALM
                  </span>
                  <span className="shrink-0 rounded-md border border-amber-400/30 bg-amber-500/15 px-1.5 py-0.5 text-[9.5px] font-black text-amber-300">
                    Lv.{realm.soulRealmLevel}
                  </span>
                </div>
                <p className="truncate text-[10px] text-purple-300/80">
                  {realm.currentStage.islandStageName}
                </p>
              </div>
            </div>

            <div className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-2.5 py-1.5 font-mono-tabular text-xs font-extrabold text-amber-300">
              <ZayroCoinArt size={15} />
              <span>{effectiveCoins.toLocaleString()}</span>
            </div>
          </div>

          {/* 2. COMPACT CP PARTNER CARD (Both Avatars, Names, Ring, Level, Days) */}
          <div className="rounded-3xl border border-amber-400/25 bg-gradient-to-br from-[#27154D] via-[#1B103A] to-[#120B2B] p-3.5 text-white shadow-xl">
            <div className="flex items-center justify-between gap-2">
              {/* Partner A (Self) */}
              <div className="flex min-w-0 flex-1 flex-col items-center text-center">
                <div className="h-12 w-12 overflow-hidden rounded-full border-2 border-amber-300/85 bg-[#120B2B] shadow-[0_0_16px_rgba(251,191,36,0.22)]">
                  {realm.self.photoUrl ? (
                    <img
                      src={resolveAssetUrl(realm.self.photoUrl)}
                      alt={realm.self.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-purple-500 to-indigo-700 text-xs font-black">
                      {realm.self.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                </div>
                <p className="mt-1.5 w-full truncate text-xs font-extrabold text-white">
                  {realm.self.name}
                </p>
              </div>

              {/* Center Current-Level Heart, CP Level & Existing Title */}
              <div className="flex shrink-0 flex-col items-center text-center">
                <CpMilestoneHearts
                  currentLevel={realm.soulRealmLevel}
                  variant="single"
                  levelStages={realm.levels.map((l) => ({
                    level: l.level,
                    stageName: l.islandStageName,
                    requiredExp: l.requiredExp,
                  }))}
                />
                <div className="mt-1.5 flex items-center gap-1">
                  <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 font-mono-tabular text-[10px] font-black text-amber-300">
                    Lv.{realm.soulRealmLevel}
                  </span>
                  <span className="rounded-full border border-purple-400/35 bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold text-purple-100">
                    {realm.daysTogether}d
                  </span>
                </div>
                <span className="mt-0.5 max-w-[120px] truncate text-[10px] font-semibold text-amber-200/90">
                  {realm.ringName}
                </span>
              </div>

              {/* Partner B */}
              <button
                type="button"
                onClick={() => onInspectPartner?.(realm.partner.publicId)}
                className="flex min-w-0 flex-1 flex-col items-center text-center focus:outline-none"
              >
                <div className="relative h-12 w-12 overflow-hidden rounded-full border-2 border-purple-300/85 bg-[#120B2B] shadow-[0_0_16px_rgba(192,132,252,0.28)]">
                  {realm.partner.photoUrl ? (
                    <img
                      src={resolveAssetUrl(realm.partner.photoUrl)}
                      alt={realm.partner.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-fuchsia-500 to-purple-700 text-xs font-black">
                      {realm.partner.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <span
                    className={`absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-[#120B2B] ${
                      realm.partner.online ? 'bg-emerald-400' : 'bg-slate-500'
                    }`}
                  />
                </div>
                <p className="mt-1.5 w-full truncate text-xs font-extrabold text-white">
                  {realm.partner.name}
                </p>
              </button>
            </div>
          </div>

          {/* 3. 10-HEART CP MILESTONE PROGRESS (5 ABOVE + 5 BELOW) */}
          <CpMilestoneHearts
            currentLevel={realm.soulRealmLevel}
            variant="row"
            levelStages={realm.levels.map((l) => ({
              level: l.level,
              stageName: l.islandStageName,
              requiredExp: l.requiredExp,
            }))}
          />

          {/* 4. SHARED EXP PROGRESS BAR */}
          <div className="rounded-2xl border border-purple-400/25 bg-[#150E2E] px-3.5 py-2.5 text-white">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="flex min-w-0 items-center gap-1.5 font-black text-amber-200">
                <Crown className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                <span className="truncate">
                  Stage {realm.soulRealmLevel} · {realm.currentStage.islandStageName}
                </span>
              </span>
              <span className="shrink-0 font-mono-tabular text-[11px] font-bold text-amber-300">
                {formatCompactNumber(realm.soulRealmExp)}
                {realm.nextStage ? ` / ${formatCompactNumber(realm.nextStage.requiredExp)} EXP` : ' EXP (MAX)'}
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#24194A]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-purple-500 via-fuchsia-500 to-amber-400 transition-all duration-500"
                style={{ width: `${Math.max(realm.soulRealmExp > 0 ? 3 : 0, realm.progressPercent)}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-purple-200/80">
              <span>
                {realm.nextStage
                  ? `${formatCompactNumber(realm.remainingExpToNext)} EXP to Lv.${realm.nextStage.level}`
                  : 'Maximum Evolution Reached'}
              </span>
              {onOpenDirectChat && (
                <button
                  type="button"
                  onClick={() => onOpenDirectChat(realm.partner.publicId)}
                  className="inline-flex items-center gap-1 font-bold text-amber-300 hover:underline"
                >
                  <MessageCircle className="h-3 w-3" />
                  <span>Chat</span>
                </button>
              )}
            </div>
          </div>

          {/* 4. ONE LARGE 3D SOUL-ISLAND VISUALIZATION */}
          <div className="space-y-2">
            {previewLevel !== null && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/40 bg-[#1F1542] px-3 py-2 text-xs text-amber-100">
                <span className="truncate">
                  Preview Lv.{previewLevel}: <strong>{activeStageMeta.islandStageName}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewLevel(null)}
                  className="shrink-0 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-black text-slate-950"
                >
                  Live Lv.{realm.soulRealmLevel}
                </button>
              </div>
            )}
            <CpSoulRealmIsland3D
              level={previewLevel ?? realm.soulRealmLevel}
              stageName={activeStageMeta.islandStageName}
              islandTheme={realm.islandTheme}
              equippedPetId={
                previewLevel && previewLevel >= 3
                  ? realm.equippedPetId || 'pet_starlight_fox'
                  : realm.equippedPetId
              }
              equippedDecorIds={realm.equippedDecorIds}
              partnerNames={[realm.self.name, realm.partner.name]}
              loveTreeLevel={realm.loveTree.level}
              loveTreeUnlocked={previewLevel ? previewLevel >= 2 : realm.loveTree.unlocked}
              waterBurstTick={waterBurstTick}
              feedBurstTick={feedBurstTick}
              evolutionTransitionTick={evolutionTick}
              isPreviewMode={previewLevel !== null}
            />
          </div>

          {/* 5. THREE COMPACT ACTION BUTTONS (Water Tree, Feed Pet, Send Gift) */}
          <div className="grid grid-cols-3 gap-2">
            {/* Water Tree */}
            <button
              type="button"
              disabled={wateringBusy}
              onClick={() => void handleWaterLoveTree()}
              className={`flex min-h-[58px] flex-col items-center justify-center rounded-2xl border px-2 py-2 text-center transition ${
                !realm.loveTree.unlocked
                  ? 'border-purple-400/15 bg-[#140E2C] text-purple-300/60'
                  : realm.loveTree.canWater
                    ? 'border-amber-400/40 bg-gradient-to-br from-[#2B1954] to-[#1B123C] text-white hover:brightness-110'
                    : 'border-purple-400/25 bg-[#171033] text-purple-200'
              }`}
            >
              <div className="flex items-center gap-1">
                {realm.loveTree.unlocked ? (
                  <Droplets className="h-4 w-4 text-amber-300" />
                ) : (
                  <Lock className="h-3.5 w-3.5 text-purple-400/70" />
                )}
                <span className="text-xs font-black">
                  {wateringBusy ? 'Watering…' : 'Water Tree'}
                </span>
              </div>
              <span className="mt-0.5 text-[10px] font-semibold text-amber-200/90">
                {!realm.loveTree.unlocked
                  ? `Unlocks Lv.${realm.loveTree.minLevel}`
                  : waterCooldownRemainingMs > 0
                    ? formatCountdownMs(waterCooldownRemainingMs)
                    : `+${realm.loveTree.rewardExp} EXP`}
              </span>
            </button>

            {/* Feed Pet */}
            <button
              type="button"
              disabled={feedingBusy}
              onClick={() => void handleFeedPet()}
              className={`flex min-h-[58px] flex-col items-center justify-center rounded-2xl border px-2 py-2 text-center transition ${
                !realm.pet.unlocked
                  ? 'border-purple-400/15 bg-[#140E2C] text-purple-300/60'
                  : realm.pet.canFeed
                    ? 'border-amber-400/40 bg-gradient-to-br from-[#2B1954] to-[#1B123C] text-white hover:brightness-110'
                    : 'border-purple-400/25 bg-[#171033] text-purple-200'
              }`}
            >
              <div className="flex items-center gap-1">
                {realm.pet.unlocked ? (
                  <Utensils className="h-4 w-4 text-amber-300" />
                ) : (
                  <Lock className="h-3.5 w-3.5 text-purple-400/70" />
                )}
                <span className="text-xs font-black">
                  {feedingBusy ? 'Feeding…' : 'Feed Pet'}
                </span>
              </div>
              <span className="mt-0.5 text-[10px] font-semibold text-amber-200/90">
                {!realm.pet.unlocked
                  ? `Unlocks Lv.${realm.pet.minLevel}`
                  : `${realm.pet.feedsToday}/${realm.pet.dailyLimit} · +${realm.pet.rewardExp} EXP`}
              </span>
            </button>

            {/* Send Gift */}
            <button
              type="button"
              onClick={() => {
                if (!selectedGiftId && gifts[0]) setSelectedGiftId(gifts[0].id);
                setShowSendGiftModal(true);
              }}
              className="flex min-h-[58px] flex-col items-center justify-center rounded-2xl border border-amber-400/45 bg-gradient-to-br from-purple-700/60 via-fuchsia-700/45 to-amber-500/30 px-2 py-2 text-center text-white shadow-md transition hover:brightness-110"
            >
              <div className="flex items-center gap-1">
                <GiftIcon className="h-4 w-4 text-amber-300" />
                <span className="text-xs font-black">Send Gift</span>
              </div>
              <span className="mt-0.5 text-[10px] font-semibold text-amber-200">
                {realm.giftExpConfig?.giftCoinsPerExp ?? 20}c = 1 EXP
              </span>
            </button>
          </div>

          {/* 6. TWO COMPACT NAVIGATION CARDS (Rewards Roadmap & CP Features) */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setNavTab('roadmap')}
              className="flex min-h-[60px] items-center justify-between gap-2 rounded-2xl border border-amber-400/35 bg-gradient-to-br from-[#231546] to-[#140E2C] px-3.5 py-2.5 text-left text-white shadow transition hover:border-amber-300/60"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15">
                  <Trophy className="h-4.5 w-4.5 text-amber-300" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-black text-white">Rewards Roadmap</p>
                  <p className="truncate text-[10px] font-semibold text-amber-300">
                    {claimableRoadmapCount > 0
                      ? `${claimableRoadmapCount} Claimable`
                      : `Lv.${realm.soulRealmLevel}/10 Stages`}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-amber-300/80" />
            </button>

            <button
              type="button"
              onClick={() => setNavTab('features')}
              className="flex min-h-[60px] items-center justify-between gap-2 rounded-2xl border border-purple-400/35 bg-gradient-to-br from-[#26164C] to-[#140E2C] px-3.5 py-2.5 text-left text-white shadow transition hover:border-amber-300/60"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-purple-400/35 bg-purple-500/20">
                  <LayoutGrid className="h-4.5 w-4.5 text-amber-300" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-black text-white">CP Features</p>
                  <p className="truncate text-[10px] font-semibold text-purple-200/85">
                    {!realm.checkedInToday ? 'Check-In Ready · 8 Tools' : 'Gifts · Room · 3D · Arena'}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-purple-300/80" />
            </button>
          </div>
        </>
      )}

      {/* =================================================================== */}
      {/* VIEW 2: DEDICATED REWARDS ROADMAP (Lv.1–10 STAGES)                  */}
      {/* =================================================================== */}
      {navTab === 'roadmap' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-400/25 bg-[#160F31] px-3.5 py-2.5 text-white">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setNavTab('overview')}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-purple-400/25 bg-purple-950/70 px-2.5 py-1.5 text-[11px] font-bold text-purple-100 hover:bg-purple-900/70"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-amber-300" />
                <span>Soul-Realm</span>
              </button>
              <div>
                <h3 className="font-display text-sm font-black text-amber-200">
                  Rewards Roadmap (Lv.1–10)
                </h3>
                <p className="text-[10px] text-purple-300/80">
                  Current Stage: Lv.{realm.soulRealmLevel} · {formatCompactNumber(realm.soulRealmExp)} EXP
                </p>
              </div>
            </div>
            <div className="inline-flex items-center gap-1 rounded-xl border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 font-mono-tabular text-xs font-extrabold text-amber-300">
              <ZayroCoinArt size={15} />
              <span>{effectiveCoins.toLocaleString()}</span>
            </div>
          </div>

          <div className="space-y-2.5">
            {realm.levels.map((lvl) => (
              <div
                key={lvl.level}
                onClick={() => setSelectedRoadmapLevel(lvl)}
                className={`flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                  lvl.unlocked
                    ? 'border-amber-400/35 bg-[#1A1238] text-white hover:border-amber-300/60'
                    : 'border-purple-400/15 bg-[#120C28] text-purple-200/70 opacity-80 hover:opacity-100'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-lg px-2 py-0.5 font-mono-tabular text-[10px] font-black ${
                        lvl.level === realm.soulRealmLevel
                          ? 'bg-amber-400 text-slate-950'
                          : lvl.unlocked
                            ? 'bg-purple-500/35 text-amber-200'
                            : 'bg-white/10 text-purple-300/70'
                      }`}
                    >
                      LV.{lvl.level}
                    </span>
                    <p className="truncate text-xs font-black text-white">{lvl.islandStageName}</p>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewLevel(lvl.level);
                        setNavTab('overview');
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-amber-400/35 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 hover:bg-amber-500/25"
                    >
                      <Eye className="h-3 w-3" />
                      3D
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-purple-200/85">{lvl.unlockSummary}</p>
                  <p className="mt-0.5 text-[10px] font-semibold text-amber-300">
                    Requires {formatCompactNumber(lvl.requiredExp)} EXP · +{lvl.rewardCharm} Charm
                    {lvl.rewardCoins > 0 ? ` · +${lvl.rewardCoins} Coins` : ''}
                    {lvl.partnerClaimed ? ' · Partner Claimed ✓' : ''}
                  </p>
                </div>
                {lvl.claimed ? (
                  <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-[11px] font-black text-emerald-300">
                    <Check className="h-3.5 w-3.5" />
                    Claimed
                  </span>
                ) : lvl.unlocked ? (
                  <button
                    type="button"
                    disabled={claimingKey === lvl.rewardKey}
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleClaimReward(lvl.rewardKey);
                    }}
                    className="min-h-[40px] rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-3.5 py-1.5 text-xs font-black text-slate-950 shadow hover:brightness-110 disabled:opacity-50"
                  >
                    {claimingKey === lvl.rewardKey ? 'Claiming…' : 'Claim Reward'}
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-xl border border-purple-400/20 bg-purple-950/60 px-3 py-1.5 text-[11px] font-bold text-purple-300/75">
                    <Lock className="h-3 w-3" />
                    Locked
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* VIEW 3: DEDICATED CP FEATURES PAGE (8 COMPACT CARDS + ACCORDIONS)   */}
      {/* =================================================================== */}
      {navTab === 'features' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-400/25 bg-[#160F31] px-3.5 py-2.5 text-white">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setNavTab('overview')}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-purple-400/25 bg-purple-950/70 px-2.5 py-1.5 text-[11px] font-bold text-purple-100 hover:bg-purple-900/70"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-amber-300" />
                <span>Soul-Realm</span>
              </button>
              <div>
                <h3 className="font-display text-sm font-black text-amber-200">CP Features</h3>
                <p className="text-[10px] text-purple-300/80">
                  {realm.self.name} &amp; {realm.partner.name} · {realm.daysTogether}d Bond
                </p>
              </div>
            </div>
            <div className="inline-flex items-center gap-1 rounded-xl border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 font-mono-tabular text-xs font-extrabold text-amber-300">
              <ZayroCoinArt size={15} />
              <span>{effectiveCoins.toLocaleString()}</span>
            </div>
          </div>

          {/* 8 Required Compact Feature Cards */}
          {onOpenSubView && (
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  {
                    view: 'gifts' as CpSubView,
                    title: 'CP Gifts',
                    subtitle: `${(hubCounts?.totalGifts ?? 0).toLocaleString()} exchanged`,
                    icon: GiftIcon,
                  },
                  {
                    view: 'moments' as CpSubView,
                    title: 'CP Moments',
                    subtitle: `${(hubCounts?.totalMoments ?? 0).toLocaleString()} memories`,
                    icon: Camera,
                  },
                  {
                    view: 'room' as CpSubView,
                    title: 'CP Room',
                    subtitle:
                      hubCounts?.coupleRoomOnline !== null &&
                      hubCounts?.coupleRoomOnline !== undefined
                        ? `Live · ${hubCounts.coupleRoomOnline} online`
                        : 'Couple voice lounge',
                    icon: Mic,
                  },
                  {
                    view: 'titles' as CpSubView,
                    title: 'CP Titles',
                    subtitle: `${hubCounts?.unlockedTitles ?? 1} unlocked`,
                    icon: Crown,
                  },
                  {
                    view: 'history' as CpSubView,
                    title: 'CP History',
                    subtitle: 'Bond timeline',
                    icon: History,
                  },
                  {
                    view: 'leaderboard' as CpSubView,
                    title: 'CP Leaderboard',
                    subtitle:
                      hubCounts?.cpRank !== null && hubCounts?.cpRank !== undefined
                        ? `Rank #${hubCounts.cpRank}`
                        : `${hubCounts?.totalCouples ?? 0} couples`,
                    icon: Trophy,
                  },
                  {
                    view: 'rings' as CpSubView,
                    title: 'CP Ring Collection',
                    subtitle: `${hubCounts?.ownedRingsCount ?? 1} owned`,
                    icon: Gem,
                  },
                  {
                    view: 'milestones' as CpSubView,
                    title: 'CP Milestones',
                    subtitle: `Lv.${realm.soulRealmLevel}/10 · ${formatCompactNumber(cpCharmDisplay)} Charm`,
                    icon: Heart,
                  },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.view}
                    type="button"
                    onClick={() => onOpenSubView(item.view)}
                    className="flex min-h-[64px] items-center gap-2.5 rounded-2xl border border-purple-400/25 bg-gradient-to-br from-[#211548] to-[#130C2B] p-3 text-left text-white transition hover:border-amber-400/50 active:scale-[0.98]"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-500/15">
                      <Icon className="h-4.5 w-4.5 text-amber-300" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-black text-white">{item.title}</p>
                      <p className="truncate text-[10px] font-medium text-purple-200/80">
                        {item.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Expandable Section 1: Play Together, Daily Check-In & 2v2 Arena */}
          <div className="overflow-hidden rounded-2xl border border-purple-400/25 bg-[#150E2E] text-white">
            <button
              type="button"
              onClick={() =>
                setOpenFeatureGroup((g) => (g === 'activities' ? null : 'activities'))
              }
              className="flex min-h-[50px] w-full items-center justify-between gap-2 px-4 py-3 text-left"
            >
              <div className="flex items-center gap-2.5">
                <Gamepad2 className="h-4 w-4 text-amber-300" />
                <div>
                  <p className="text-xs font-black text-white">
                    Play Together, Check-In &amp; 2v2 Arena
                  </p>
                  <p className="text-[10px] text-purple-200/80">
                    {realm.checkedInToday
                      ? `${realm.checkinStreak}d streak active · Tree Lv.${realm.loveTree.level}`
                      : `Daily Check-In ready (+${realm.dailyCheckinExp} EXP)`}
                  </p>
                </div>
              </div>
              <ChevronDown
                className={`h-4 w-4 text-amber-300 transition-transform ${
                  openFeatureGroup === 'activities' ? 'rotate-180' : ''
                }`}
              />
            </button>
            {openFeatureGroup === 'activities' && (
              <div className="space-y-2.5 border-t border-purple-400/20 p-3.5">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    disabled={realm.checkedInToday || checkinBusy}
                    onClick={() => void handleDailyCheckin()}
                    className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-black transition ${
                      realm.checkedInToday
                        ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                        : 'border-amber-400/45 bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950'
                    }`}
                  >
                    <CalendarCheck2 className="h-4 w-4" />
                    <span>
                      {checkinBusy
                        ? 'Saving…'
                        : realm.checkedInToday
                          ? `Checked In (${realm.checkinStreak}d ✓)`
                          : `Daily Check-In (+${realm.dailyCheckinExp})`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowPlayTogetherModal(true)}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-purple-400/35 bg-purple-600/25 px-3 py-2 text-xs font-black text-white hover:bg-purple-600/35"
                  >
                    <Sparkles className="h-4 w-4 text-amber-300" />
                    <span>Play Together</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNavTab('arena')}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-2 text-xs font-black text-amber-200 hover:bg-amber-500/25"
                  >
                    <Swords className="h-4 w-4 text-amber-300" />
                    <span>2v2 CP Arena</span>
                  </button>
                </div>

                {/* Compact Pet & Tree Status */}
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-xl border border-purple-400/20 bg-[#100A24] px-3 py-2">
                    <span className="font-bold text-amber-200">Love Tree Lv.{realm.loveTree.level}</span>
                    <p className="text-[10px] text-purple-200/75">
                      Watered {realm.loveTree.waterCount}×
                    </p>
                  </div>
                  <div className="rounded-xl border border-purple-400/20 bg-[#100A24] px-3 py-2">
                    <span className="font-bold text-amber-200">
                      {realm.pet.unlocked
                        ? `Pet Lv.${realm.pet.level} · ${realm.pet.happiness}%`
                        : `Pet Unlocks Lv.${realm.pet.minLevel}`}
                    </span>
                    <p className="text-[10px] text-purple-200/75">Fed {realm.pet.feedCount}×</p>
                  </div>
                </div>

                {realm.recentExpEvents.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-purple-300">
                      Recent Shared EXP
                    </p>
                    {realm.recentExpEvents.slice(0, 4).map((ev) => (
                      <div
                        key={ev.id}
                        className="flex items-center justify-between rounded-xl border border-white/5 bg-[#100A24] px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="truncate capitalize text-purple-100">
                          {ev.actorName ? `${ev.actorName} · ` : ''}
                          {ev.source.replace(/_/g, ' ')}
                        </span>
                        <span className="shrink-0 font-mono-tabular font-black text-amber-300">
                          {ev.delta >= 0 ? `+${ev.delta}` : ev.delta} EXP
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Expandable Section 2: 3D Island Customization (Themes, Pets, Decor) */}
          <div className="overflow-hidden rounded-2xl border border-purple-400/25 bg-[#150E2E] text-white">
            <button
              type="button"
              onClick={() =>
                setOpenFeatureGroup((g) => (g === 'customize' ? null : 'customize'))
              }
              className="flex min-h-[50px] w-full items-center justify-between gap-2 px-4 py-3 text-left"
            >
              <div className="flex items-center gap-2.5">
                <Palette className="h-4 w-4 text-amber-300" />
                <div>
                  <p className="text-xs font-black text-white">3D Island Customization</p>
                  <p className="text-[10px] text-purple-200/80">
                    Sky themes, orbiting pets &amp; landmarks
                  </p>
                </div>
              </div>
              <ChevronDown
                className={`h-4 w-4 text-amber-300 transition-transform ${
                  openFeatureGroup === 'customize' ? 'rotate-180' : ''
                }`}
              />
            </button>
            {openFeatureGroup === 'customize' && (
              <div className="space-y-3 border-t border-purple-400/20 p-3.5">
                {/* Island Sky & Biome Themes */}
                <div className="space-y-1.5">
                  <h4 className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-amber-200">
                    <Palette className="h-3.5 w-3.5" />
                    Island Biome Themes
                  </h4>
                  <div className="grid grid-cols-2 gap-2">
                    {themes.map((th) => (
                      <button
                        key={th.id}
                        type="button"
                        disabled={!th.unlocked || savingCustom}
                        onClick={() => void handleCustomize({ islandTheme: th.id })}
                        className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition ${
                          th.equipped
                            ? 'border-amber-400 bg-amber-500/20 text-white'
                            : th.unlocked
                              ? 'border-purple-400/25 bg-[#100A24] text-purple-100 hover:border-amber-400/50'
                              : 'border-white/5 bg-[#100A24] text-purple-300/45 opacity-60'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span className="flex items-center gap-1 truncate text-xs font-bold">
                            {!th.unlocked && <Lock className="h-3 w-3 shrink-0" />}
                            {th.name}
                          </span>
                          <span
                            className="h-3 w-3 shrink-0 rounded-full"
                            style={{ backgroundColor: th.accentHex }}
                          />
                        </div>
                        <span className="mt-1 text-[10px]">
                          {th.equipped
                            ? 'ACTIVE'
                            : th.unlocked
                              ? 'Tap to Equip'
                              : `Unlocks Lv.${th.requiredLevel}`}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Companion Pets */}
                <div className="space-y-1.5">
                  <h4 className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-amber-200">
                    <PawPrint className="h-3.5 w-3.5" />
                    Companion Pets
                  </h4>
                  <div className="grid grid-cols-2 gap-2">
                    {pets.map((pet) => (
                      <button
                        key={pet.id}
                        type="button"
                        disabled={!pet.unlocked || savingCustom}
                        onClick={() =>
                          void handleCustomize({
                            equippedPetId: pet.equipped ? null : pet.id,
                          })
                        }
                        className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition ${
                          pet.equipped
                            ? 'border-amber-400 bg-amber-500/20 text-white'
                            : pet.unlocked
                              ? 'border-purple-400/25 bg-[#100A24] text-purple-100 hover:border-amber-400/50'
                              : 'border-white/5 bg-[#100A24] text-purple-300/45 opacity-60'
                        }`}
                      >
                        <span className="flex items-center gap-1 text-xs font-bold">
                          {!pet.unlocked && <Lock className="h-3 w-3 shrink-0" />}
                          {pet.name}
                        </span>
                        <span className="mt-1 text-[10px]">
                          {pet.equipped
                            ? 'ORBITING (Tap to Rest)'
                            : pet.unlocked
                              ? 'Tap to Summon'
                              : `Unlocks Lv.${pet.requiredLevel}`}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sanctuary Decorations */}
                <div className="space-y-1.5">
                  <h4 className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-amber-200">
                    <Flame className="h-3.5 w-3.5" />
                    3D Island Decorations
                  </h4>
                  <div className="grid grid-cols-2 gap-2">
                    {decors.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        disabled={!d.unlocked || savingCustom}
                        onClick={() => {
                          const next = d.equipped
                            ? realm.equippedDecorIds.filter((id) => id !== d.id)
                            : [...realm.equippedDecorIds, d.id];
                          void handleCustomize({ equippedDecorIds: next });
                        }}
                        className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition ${
                          d.equipped
                            ? 'border-amber-400 bg-amber-500/20 text-white'
                            : d.unlocked
                              ? 'border-purple-400/25 bg-[#100A24] text-purple-100 hover:border-amber-400/50'
                              : 'border-white/5 bg-[#100A24] text-purple-300/45 opacity-60'
                        }`}
                      >
                        <span className="flex items-center gap-1 text-xs font-bold">
                          {!d.unlocked && <Lock className="h-3 w-3 shrink-0" />}
                          {d.name}
                        </span>
                        <span className="mt-1 text-[10px]">
                          {d.equipped
                            ? 'PLACED ON ISLAND'
                            : d.unlocked
                              ? 'Tap to Place'
                              : `Unlocks Lv.${d.requiredLevel}`}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Expandable Section 3: Couple Settings, Anniversary, Tags & End Bond */}
          <div className="overflow-hidden rounded-2xl border border-purple-400/25 bg-[#150E2E] text-white">
            <button
              type="button"
              onClick={() => setOpenFeatureGroup((g) => (g === 'settings' ? null : 'settings'))}
              className="flex min-h-[50px] w-full items-center justify-between gap-2 px-4 py-3 text-left"
            >
              <div className="flex items-center gap-2.5">
                <Award className="h-4 w-4 text-amber-300" />
                <div>
                  <p className="text-xs font-black text-white">
                    Anniversary, Couple Card &amp; Bond Settings
                  </p>
                  <p className="text-[10px] text-purple-200/80">
                    Certificate, Ring Box, Partner Profile, Tags &amp; End CP
                  </p>
                </div>
              </div>
              <ChevronDown
                className={`h-4 w-4 text-amber-300 transition-transform ${
                  openFeatureGroup === 'settings' ? 'rotate-180' : ''
                }`}
              />
            </button>
            {openFeatureGroup === 'settings' && (
              <div className="space-y-3 border-t border-purple-400/20 p-3.5">
                <div className="flex flex-wrap gap-2">
                  {onOpenAnniversary && (
                    <button
                      type="button"
                      onClick={onOpenAnniversary}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      <span>Our Anniversary ({realm.daysTogether}d)</span>
                    </button>
                  )}
                  {onOpenCpDetailCard && (
                    <button
                      type="button"
                      onClick={onOpenCpDetailCard}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-purple-400/30 bg-purple-950/60 px-3 py-1.5 text-[11px] font-bold text-purple-100 hover:bg-purple-900/60"
                    >
                      <Award className="h-3.5 w-3.5 text-amber-300" />
                      <span>Couple Certificate</span>
                    </button>
                  )}
                  {onOpenRingBox && (
                    <button
                      type="button"
                      onClick={onOpenRingBox}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-purple-400/30 bg-purple-950/60 px-3 py-1.5 text-[11px] font-bold text-purple-100 hover:bg-purple-900/60"
                    >
                      <Gem className="h-3.5 w-3.5 text-amber-300" />
                      <span>Ring Box</span>
                    </button>
                  )}
                  {onInspectPartner && (
                    <button
                      type="button"
                      onClick={() => onInspectPartner(realm.partner.publicId)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-purple-400/30 bg-purple-950/60 px-3 py-1.5 text-[11px] font-bold text-purple-100 hover:bg-purple-900/60"
                    >
                      <User className="h-3.5 w-3.5 text-amber-300" />
                      <span>Partner Profile</span>
                    </button>
                  )}
                  {onOpenEndCp && (
                    <button
                      type="button"
                      onClick={onOpenEndCp}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-500/25"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      <span>End CP Bond</span>
                    </button>
                  )}
                </div>

                {relationshipTagsSlot && (
                  <div className="border-t border-purple-400/20 pt-3">{relationshipTagsSlot}</div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* VIEW 4: DEDICATED 2v2 CP ARENA                                      */}
      {/* =================================================================== */}
      {navTab === 'arena' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-400/25 bg-[#160F31] px-3.5 py-2.5 text-white">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setNavTab('features')}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-purple-400/25 bg-purple-950/70 px-2.5 py-1.5 text-[11px] font-bold text-purple-100 hover:bg-purple-900/70"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-amber-300" />
                <span>CP Features</span>
              </button>
              <div>
                <h3 className="font-display text-sm font-black text-amber-200">
                  2v2 CP Soul-Realm Arena
                </h3>
                <p className="text-[10px] text-purple-300/80">
                  Ranked by Island Level, Shared EXP &amp; Charm
                </p>
              </div>
            </div>
            {arena?.myCoupleRank && (
              <div className="rounded-xl border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 text-right font-mono-tabular">
                <p className="text-[10px] font-black text-amber-300">
                  #{arena.myCoupleRank} · {formatCompactNumber(arena.myPower)} PWR
                </p>
              </div>
            )}
          </div>

          <div className="space-y-2.5 rounded-2xl border border-purple-400/25 bg-[#150E2E] p-3.5 text-white">
            {arenaLoading && !arena ? (
              <div className="flex items-center justify-center py-8 text-xs text-purple-200">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-amber-300" />
                Loading live CP Arena standings…
              </div>
            ) : !arena || arena.entries.length === 0 ? (
              <p className="py-6 text-center text-xs text-purple-200/80">
                No active couples ranked in the Arena yet.
              </p>
            ) : (
              <div className="space-y-2">
                {arena.entries.map((row) => (
                  <div
                    key={row.relationshipId}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3 text-xs ${
                      row.isCurrentUserCouple
                        ? 'border-amber-400/55 bg-amber-500/15'
                        : 'border-purple-400/15 bg-[#100A24]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-black ${
                          row.rank === 1
                            ? 'bg-amber-400 text-slate-950'
                            : row.rank === 2
                              ? 'bg-slate-300 text-slate-950'
                              : row.rank === 3
                                ? 'bg-amber-700 text-white'
                                : 'bg-white/10 text-purple-200'
                        }`}
                      >
                        #{row.rank}
                      </span>
                      <div className="flex shrink-0 -space-x-2">
                        {row.userA.photoUrl ? (
                          <img
                            src={resolveAssetUrl(row.userA.photoUrl)}
                            alt={row.userA.name}
                            className="h-8 w-8 rounded-full border border-amber-300 object-cover"
                          />
                        ) : (
                          <div className="flex h-8 w-8 items-center justify-center rounded-full border border-amber-300 bg-[#1B123C] text-[10px] font-black">
                            {row.userA.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        {row.userB.photoUrl ? (
                          <img
                            src={resolveAssetUrl(row.userB.photoUrl)}
                            alt={row.userB.name}
                            className="h-8 w-8 rounded-full border border-purple-300 object-cover"
                          />
                        ) : (
                          <div className="flex h-8 w-8 items-center justify-center rounded-full border border-purple-300 bg-[#1B123C] text-[10px] font-black">
                            {row.userB.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-extrabold text-white">
                          {row.userA.name} &amp; {row.userB.name}
                        </p>
                        <p className="truncate text-[10px] text-purple-200/75">
                          {row.ringName} · Island Lv.{row.soulRealmLevel}
                        </p>
                      </div>
                    </div>
                    <div className="text-right font-mono-tabular">
                      <p className="font-black text-amber-300">
                        {formatCompactNumber(row.powerRating)} PWR
                      </p>
                      <p className="text-[10px] text-purple-200/80">
                        {formatCompactNumber(row.soulRealmExp)} EXP · {formatCompactNumber(row.cpCharm)} Charm
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {onOpenSubView && (
              <button
                type="button"
                onClick={() => onOpenSubView('room')}
                className="min-h-[44px] w-full rounded-xl border border-amber-400/35 bg-amber-500/15 py-2.5 text-xs font-black text-amber-200 hover:bg-amber-500/25"
              >
                Launch Couple Voice Room →
              </button>
            )}
          </div>
        </div>
      )}

      {/* MODAL: LEVEL-UP & ISLAND EVOLUTION CELEBRATION */}
      {levelUpCelebration && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/85 p-4">
          <div className="w-full max-w-sm space-y-4 rounded-3xl border border-amber-300/50 bg-gradient-to-b from-[#2f124c] via-[#1c133b] to-[#110a24] p-6 text-center text-white shadow-2xl">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-300/50 bg-amber-500/20">
              <Crown className="h-8 w-8 text-amber-300" />
            </div>
            <div>
              <p className="text-[11px] font-black uppercase tracking-widest text-amber-300">
                Island Evolved · Lv.{levelUpCelebration.prevLevel} → Lv.{levelUpCelebration.newLevel}
              </p>
              <h3 className="mt-1 text-xl font-black">{levelUpCelebration.stage.islandStageName}</h3>
              <p className="mt-1.5 text-xs text-purple-100/85">
                {levelUpCelebration.stage.unlockSummary}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-3 text-xs">
              <p className="font-bold text-amber-300">{levelUpCelebration.stage.rewardTitle}</p>
              <p className="mt-0.5 text-[11px] text-purple-200">
                +{levelUpCelebration.stage.rewardCoins} Coins · +{levelUpCelebration.stage.rewardCharm} Charm
              </p>
            </div>
            <div className="flex flex-col gap-2">
              {!levelUpCelebration.stage.claimed && (
                <button
                  type="button"
                  disabled={claimingKey === levelUpCelebration.stage.rewardKey}
                  onClick={async () => {
                    await handleClaimReward(levelUpCelebration.stage.rewardKey);
                    setLevelUpCelebration(null);
                  }}
                  className="min-h-[44px] w-full rounded-2xl bg-gradient-to-r from-amber-400 to-amber-500 py-2.5 text-xs font-black text-slate-950 shadow-lg hover:brightness-110"
                >
                  Claim Level {levelUpCelebration.newLevel} Reward
                </button>
              )}
              <button
                type="button"
                onClick={() => setLevelUpCelebration(null)}
                className="min-h-[40px] rounded-2xl border border-white/15 bg-white/5 py-2 text-xs font-bold text-slate-200 hover:bg-white/10"
              >
                Explore Evolved 3D Island
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ROADMAP LEVEL DETAIL + 3D STAGE PREVIEW */}
      {selectedRoadmapLevel && (
        <div className="fixed inset-0 z-[125] flex items-center justify-center bg-slate-950/80 p-4">
          <div className="w-full max-w-md space-y-4 rounded-3xl border border-amber-400/35 bg-[#171036] p-5 text-white shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <span className="rounded-lg bg-amber-400/20 px-2 py-0.5 text-[10px] font-black text-amber-300">
                  LEVEL {selectedRoadmapLevel.level}
                </span>
                <h3 className="mt-1.5 text-lg font-black">{selectedRoadmapLevel.islandStageName}</h3>
                <p className="text-[11px] text-purple-300">{selectedRoadmapLevel.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRoadmapLevel(null)}
                className="rounded-lg p-1 text-purple-300 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 rounded-2xl border border-purple-400/20 bg-[#100A24] p-3.5 text-xs">
              <p className="text-purple-100">{selectedRoadmapLevel.unlockSummary}</p>
              <p className="font-mono text-amber-300">
                Required Shared EXP: {formatCompactNumber(selectedRoadmapLevel.requiredExp)}
              </p>
              <p className="text-emerald-300">
                Milestone Reward: +{selectedRoadmapLevel.rewardCoins} Coins &amp; +
                {selectedRoadmapLevel.rewardCharm} Charm
              </p>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setPreviewLevel(selectedRoadmapLevel.level);
                  setSelectedRoadmapLevel(null);
                  setNavTab('overview');
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2 text-xs font-extrabold text-amber-200 hover:bg-amber-500/25"
              >
                <Eye className="h-3.5 w-3.5" />
                Preview in 3D
              </button>
              {selectedRoadmapLevel.unlocked && !selectedRoadmapLevel.claimed && (
                <button
                  type="button"
                  disabled={claimingKey === selectedRoadmapLevel.rewardKey}
                  onClick={() => void handleClaimReward(selectedRoadmapLevel.rewardKey)}
                  className="min-h-[40px] rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-4 py-2 text-xs font-black text-slate-950"
                >
                  {claimingKey === selectedRoadmapLevel.rewardKey ? 'Claiming…' : 'Claim Reward'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: PLAY TOGETHER ACTIVITIES */}
      {showPlayTogetherModal && (
        <div className="fixed inset-0 z-[125] flex items-center justify-center bg-slate-950/80 p-4">
          <div className="w-full max-w-md space-y-3 rounded-3xl border border-purple-400/35 bg-[#171036] p-5 text-white shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-black">
                <Gamepad2 className="h-5 w-5 text-amber-300" />
                Play Together · Couple Activities
              </h3>
              <button
                type="button"
                onClick={() => setShowPlayTogetherModal(false)}
                className="rounded-lg p-1 text-purple-300 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2.5">
              {realm.playTogether
                .filter((a) => a.enabled)
                .map((act) => (
                  <div
                    key={act.id}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3 ${
                      act.unlocked
                        ? 'border-purple-400/25 bg-[#100A24]'
                        : 'border-white/5 bg-[#100A24] opacity-60'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-black">{act.title}</p>
                      <p className="mt-0.5 text-[11px] text-purple-200/75">{act.description}</p>
                      <p className="mt-1 text-[10px] font-bold text-amber-300">
                        +{act.rewardExp} EXP · {act.completedToday}/{act.dailyLimit} today
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!act.unlocked || act.remainingToday <= 0 || playingActId === act.id}
                      onClick={() => void handleCompletePlayTogether(act.id)}
                      className="min-h-[38px] shrink-0 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-3 py-2 text-xs font-black text-slate-950 disabled:opacity-40"
                    >
                      {!act.unlocked
                        ? `Lv.${act.minLevel}`
                        : playingActId === act.id
                          ? 'Playing…'
                          : act.remainingToday <= 0
                            ? 'Done ✓'
                            : 'Play'}
                    </button>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SEND COUPLE GIFT */}
      {showSendGiftModal && (
        <div className="fixed inset-0 z-[125] flex items-center justify-center bg-slate-950/80 p-4">
          <div className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-amber-400/35 bg-[#171036] p-5 text-white shadow-2xl">
            <div className="flex items-center justify-between pb-3">
              <div>
                <h3 className="text-base font-black">Send Gift to {realm.partner.name}</h3>
                <p className="font-mono-tabular text-[11px] text-amber-300">
                  Wallet Balance: {effectiveCoins.toLocaleString()} Coins
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSendGiftModal(false)}
                className="rounded-lg p-1 text-purple-300 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {gifts.length === 0 ? (
              <p className="py-8 text-center text-xs text-purple-200/80">
                No gifts loaded right now. Try refreshing or open Gifts from CP Features.
              </p>
            ) : (
              <>
                <div className="grid max-h-60 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
                  {gifts.slice(0, 30).map((g) => {
                    const selected = selectedGiftObj?.id === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setSelectedGiftId(g.id)}
                        className={`flex flex-col items-center rounded-xl border p-2.5 text-center transition ${
                          selected
                            ? 'border-amber-400 bg-amber-500/20'
                            : 'border-purple-400/20 bg-[#100A24] hover:border-purple-300/40'
                        }`}
                      >
                        {g.customArtworkUrl ? (
                          <img
                            src={resolveAssetUrl(g.customArtworkUrl)}
                            alt={g.name}
                            className="h-10 w-10 object-contain"
                          />
                        ) : (
                          <GiftIcon className="h-8 w-8 text-amber-300" />
                        )}
                        <span className="mt-1.5 line-clamp-1 text-[11px] font-bold">{g.name}</span>
                        <span className="font-mono-tabular text-[10px] font-semibold text-amber-300">
                          {g.cost.toLocaleString()} Coins
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4 space-y-3 border-t border-purple-400/20 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-purple-200">Quantity</span>
                    <div className="flex gap-1.5">
                      {[1, 5, 10, 99].map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => setGiftQty(q)}
                          className={`rounded-lg px-2.5 py-1 font-mono-tabular text-xs font-bold ${
                            giftQty === q
                              ? 'bg-amber-400 text-slate-950'
                              : 'border border-purple-400/20 bg-[#100A24] text-purple-200'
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
                    placeholder="Optional couple note (max 30 chars)"
                    className="w-full rounded-xl border border-purple-400/25 bg-[#100A24] px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                  {selectedGiftObj && (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-purple-200/80">
                        Total Cost (+
                        {Math.max(
                          10,
                          Math.floor(
                            (selectedGiftObj.cost * giftQty) /
                              Math.max(1, realm.giftExpConfig?.giftCoinsPerExp ?? 20)
                          )
                        )}{' '}
                        Soul EXP)
                      </span>
                      <span className="font-mono-tabular font-bold text-amber-300">
                        {(selectedGiftObj.cost * giftQty).toLocaleString()} Coins
                      </span>
                    </div>
                  )}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowSendGiftModal(false)}
                      className="rounded-xl border border-purple-400/25 px-4 py-2 text-xs font-bold text-purple-200"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={
                        sendingGift ||
                        !selectedGiftObj ||
                        effectiveCoins < selectedGiftObj.cost * giftQty
                      }
                      onClick={handleSendGiftSubmit}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-4 py-2 text-xs font-black text-slate-950 disabled:opacity-40"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Send Gift</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
