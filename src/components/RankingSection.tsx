import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  Crown,
  Flag,
  Flame,
  Heart,
  Home,
  Sparkles,
  Trophy,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  OFFICIAL_ADMIN_FRAME_ID,
  OFFICIAL_ADMIN_FRAME_URL,
  getVipNameStyle,
  isOfficialAppAdminRole,
} from '../data/zayroData';
import { AvatarArt } from '../graphics/AvatarArt';
import {
  RelationshipTagSpriteArt,
  RoomLevelBadgeArt,
  StaffRoleBadge,
  VipBadgeArt,
} from '../graphics/SpriteArtwork';
import { resolveAssetUrl } from '../utils/assetUrl';
import { formatCompactNumber } from '../utils/numberFormat';
import { apiFetch } from '../utils/apiClient';
import { ogRealtime } from '../utils/realtimeClient';
import type {
  AvatarConfig,
  PublicUserProfile,
  RankingLeaderboardRow,
  RankingMyRankSummary,
  VoiceRoom,
} from '../types';

type RankingCategory = 'Popularity' | 'VIP' | 'Couple' | 'Room' | 'BFF' | 'Fans';
type RankingPeriod = 'Today' | 'Yesterday' | 'This Week' | 'Celebrity';

interface RankingSectionProps {
  userProfile: AvatarConfig;
  userVipLevel: number;
  userCharm: number;
  userVipGrowth: number;
  userGiftsGivenCoins?: number;
  rooms: VoiceRoom[];
  authToken?: string | null;
  onClose?: () => void;
  onInspectUser: (profile: PublicUserProfile) => void;
  onInspectUserById?: (uid: string) => void;
  onJoinRoom: (roomId: string) => void;
  onGetGifts: () => void;
}

const CATEGORIES: Array<{
  id: RankingCategory;
  api: string;
  desc: string;
}> = [
  { id: 'Popularity', api: 'popularity', desc: 'Charm points earned from gifts & community love' },
  { id: 'VIP', api: 'vip', desc: 'Top VIP supporters ranked by coin spend & prestige' },
  { id: 'Couple', api: 'couple', desc: 'Strongest CP pairs ranked by Couple points & level' },
  { id: 'Room', api: 'room', desc: 'Most active Voice Rooms ranked by Room XP & level' },
  { id: 'BFF', api: 'bff', desc: 'Top BFF & Relationship Tag bonds by bond points' },
  { id: 'Fans', api: 'fans', desc: 'Most supported creators by friends & unique fans' },
];

const PERIODS: Array<{ id: RankingPeriod; api: string }> = [
  { id: 'Today', api: 'today' },
  { id: 'Yesterday', api: 'yesterday' },
  { id: 'This Week', api: 'week' },
  { id: 'Celebrity', api: 'celebrity' },
];

/* HD Sliced Row Card & Laurel Themes Cycling Across Ranks 4..50 (Exact Reference Parity) */
const ROW_THEMES = [
  {
    bgSprite: '/assets/ranking/row_bg_blue.webp',
    laurelSprite: '/assets/ranking/avatar_laurel_blue.webp',
    scoreText: 'text-sky-200 drop-shadow-[0_0_8px_rgba(56,189,248,0.65)]',
    subText: 'text-sky-200/75',
  },
  {
    bgSprite: '/assets/ranking/row_bg_pink.webp',
    laurelSprite: '/assets/ranking/avatar_laurel_pink.webp',
    scoreText: 'text-pink-200 drop-shadow-[0_0_8px_rgba(244,114,182,0.65)]',
    subText: 'text-pink-200/75',
  },
  {
    bgSprite: '/assets/ranking/row_bg_gold.webp',
    laurelSprite: '/assets/ranking/avatar_laurel_gold.webp',
    scoreText: 'text-amber-200 drop-shadow-[0_0_8px_rgba(251,191,36,0.65)]',
    subText: 'text-amber-200/75',
  },
  {
    bgSprite: '/assets/ranking/row_bg_purple.webp',
    laurelSprite: '/assets/ranking/avatar_laurel_purple.webp',
    scoreText: 'text-violet-200 drop-shadow-[0_0_8px_rgba(192,132,252,0.65)]',
    subText: 'text-violet-200/75',
  },
] as const;

/* Exact Geometric Coordinates for the Sliced HD Podium Sprites */
const PODIUM_CONFIG = {
  1: {
    sprite: '/assets/ranking/podium_1.webp',
    aspect: '308 / 358',
    holeLeftPct: 50.0,
    holeTopPct: 47.2,
    holeWidthPct: 52.0,
    avatarPx: 76,
    nameColor: 'text-amber-100',
    scoreColor: 'text-amber-300',
    glowShadow: 'drop-shadow-[0_0_20px_rgba(251,191,36,0.45)]',
  },
  2: {
    sprite: '/assets/ranking/podium_2.webp',
    aspect: '266 / 308',
    holeLeftPct: 51.1,
    holeTopPct: 50.3,
    holeWidthPct: 51.5,
    avatarPx: 62,
    nameColor: 'text-sky-100',
    scoreColor: 'text-cyan-300',
    glowShadow: 'drop-shadow-[0_0_18px_rgba(56,189,248,0.42)]',
  },
  3: {
    sprite: '/assets/ranking/podium_3.webp',
    aspect: '268 / 308',
    holeLeftPct: 49.6,
    holeTopPct: 49.7,
    holeWidthPct: 49.8,
    avatarPx: 62,
    nameColor: 'text-pink-100',
    scoreColor: 'text-fuchsia-300',
    glowShadow: 'drop-shadow-[0_0_18px_rgba(236,72,153,0.42)]',
  },
} as const;

function buildAvatarFromRow(row: RankingLeaderboardRow): AvatarConfig {
  return {
    id: `rank-${row.uid}`,
    uid: row.uid,
    publicId: row.publicId,
    name: row.name,
    handle: `@${row.name.toLowerCase().replace(/\s+/g, '')}`,
    photoUrl: row.photoUrl || undefined,
    equippedFrameId: row.equippedFrameId ?? null,
    skinTone: '#D69E76',
    hairColor: '#1E293B',
    robeColor: '#1D4ED8',
    accentColor: '#93C5FD',
    ornament: 'crown',
    isOfficialAdmin: Boolean(row.isOfficialAdmin),
    accountRole: row.accountRole,
  };
}

function renderCategoryIcon(cat: RankingCategory, active: boolean) {
  const cls = `h-[18px] w-[18px] transition-transform ${
    active ? 'scale-105 drop-shadow-[0_0_8px_rgba(251,191,36,0.85)]' : ''
  }`;
  switch (cat) {
    case 'Popularity':
      return <Flame className={`${cls} text-amber-400`} fill={active ? 'currentColor' : 'none'} />;
    case 'VIP':
      return <Crown className={`${cls} text-yellow-400`} />;
    case 'Couple':
      return <Heart className={`${cls} text-pink-400`} />;
    case 'Room':
      return <Home className={`${cls} text-amber-300`} />;
    case 'BFF':
      return <Users className={`${cls} text-fuchsia-400`} />;
    case 'Fans':
      return <Flag className={`${cls} text-fuchsia-300`} />;
  }
}

/* HD Reference Golden Laurel Rank Badge (4..50) */
const GoldLaurelRankBadge: React.FC<{ rank: number }> = ({ rank }) => (
  <div className="relative flex h-11 w-11 shrink-0 items-center justify-center">
    <img
      src={resolveAssetUrl('/assets/ranking/rank_wreath_gold.webp')}
      alt=""
      aria-hidden="true"
      loading="lazy"
      decoding="async"
      draggable={false}
      className="pointer-events-none h-11 w-11 object-contain select-none drop-shadow-[0_0_6px_rgba(251,191,36,0.5)]"
    />
    <span
      className={`font-mono-tabular absolute inset-0 flex items-center justify-center pb-1 font-black text-amber-200 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] ${
        rank >= 10 ? 'text-[13px]' : 'text-[16px]'
      }`}
    >
      {rank}
    </span>
  </div>
);

/* HD Reference Top-3 Winged-Crown Pedestal */
const WingedPodiumCard: React.FC<{
  place: 1 | 2 | 3;
  row?: RankingLeaderboardRow;
  category: RankingCategory;
  onSelect?: (row: RankingLeaderboardRow) => void;
}> = ({ place, row, category, onSelect }) => {
  const isFirst = place === 1;
  const cfg = PODIUM_CONFIG[place];
  const hasOfficialAdminFrame = Boolean(
    row &&
      row.equippedFrameId === OFFICIAL_ADMIN_FRAME_ID &&
      (row.isOfficialAdmin || isOfficialAppAdminRole(row.accountRole))
  );

  return (
    <button
      type="button"
      disabled={!row}
      onClick={() => row && onSelect?.(row)}
      className={`group relative flex w-full flex-col items-center text-center transition-transform ${
        row ? 'cursor-pointer hover:-translate-y-0.5 active:scale-[0.98]' : 'cursor-default opacity-85'
      } ${isFirst ? 'z-20 -mt-3' : 'z-10 mt-3'}`}
    >
      {/* Layered HD Winged-Crown Pedestal + Real User Avatar Perfectly Aligned in Hollow Window */}
      <div
        className={`relative w-full ${
          isFirst ? 'max-w-[152px] sm:max-w-[172px]' : 'max-w-[126px] sm:max-w-[144px]'
        } ${cfg.glowShadow}`}
        style={{ aspectRatio: cfg.aspect }}
      >
        {/* Real User Circular Portrait Seated Behind the Ornate Metallic Ring & #1/#2/#3 Shield */}
        <div
          className="absolute z-0 flex items-center justify-center overflow-hidden rounded-full bg-[#091731]"
          style={{
            left: `${cfg.holeLeftPct}%`,
            top: `${cfg.holeTopPct}%`,
            width: `${cfg.holeWidthPct}%`,
            aspectRatio: '1 / 1',
            transform: 'translate(-50%, -50%)',
          }}
        >
          {row ? (
            <div className="flex h-full w-full items-center justify-center">
              <AvatarArt
                avatar={{
                  ...buildAvatarFromRow(row),
                  equippedFrameId: undefined,
                  seatFrameNumber: undefined,
                }}
                size={cfg.avatarPx}
              />
            </div>
          ) : (
            <User className="h-9 w-9 text-slate-500/80" />
          )}
        </div>

        {/* Sliced HD Winged-Crown Frame + Shield + Glowing Pedestal Overlay */}
        <img
          src={resolveAssetUrl(cfg.sprite)}
          alt={`Rank #${place} Pedestal`}
          loading="lazy"
          decoding="async"
          draggable={false}
          className="pointer-events-none relative z-10 h-full w-full object-contain select-none"
        />

        {hasOfficialAdminFrame && (
          <img
            src={resolveAssetUrl(OFFICIAL_ADMIN_FRAME_URL)}
            alt="OG VELOCITY Official Frame"
            loading="eager"
            decoding="auto"
            draggable={false}
            className="pointer-events-none absolute z-20 aspect-square object-contain select-none"
            style={{
              left: `${cfg.holeLeftPct}%`,
              top: `${cfg.holeTopPct}%`,
              width: `${cfg.holeWidthPct * 1.63}%`,
              transform: 'translate(-49.1%, -49.6%)',
            }}
          />
        )}
      </div>

      {/* Real Database User Identity, Badges & Live Score */}
      <div className="-mt-1 w-full max-w-[128px] px-0.5">
        <p
          className={`truncate text-[11.5px] font-extrabold leading-tight ${
            row && row.vipLevel > 0 ? '' : cfg.nameColor
          }`}
          style={row && row.vipLevel > 0 ? getVipNameStyle(row.vipLevel) : undefined}
        >
          {row ? row.name : `Rank #${place}`}
        </p>
        <div className="mt-0.5 flex min-h-[16px] items-center justify-center gap-1">
          {row && row.vipLevel > 0 && <VipBadgeArt level={row.vipLevel} size={15} />}
          {row && category === 'Room' && row.roomLevel ? (
            <RoomLevelBadgeArt level={row.roomLevel} />
          ) : (
            row && (
              <span className="font-mono-tabular truncate text-[9px] font-semibold text-slate-300/80">
                ID {row.publicId}
              </span>
            )
          )}
        </div>
        <p className={`mt-0.5 truncate font-mono-tabular text-[10.5px] font-black ${cfg.scoreColor}`}>
          {row ? formatCompactNumber(row.score) : 'Open Slot'}
        </p>
      </div>
    </button>
  );
};

export const RankingSection: React.FC<RankingSectionProps> = ({
  userProfile,
  userVipLevel,
  userCharm,
  rooms,
  authToken,
  onClose,
  onInspectUser,
  onInspectUserById,
  onJoinRoom,
  onGetGifts,
}) => {
  const [activeCategory, setActiveCategory] = useState<RankingCategory>('Popularity');
  const [activePeriod, setActivePeriod] = useState<RankingPeriod>('Today');
  const [rows, setRows] = useState<RankingLeaderboardRow[]>([]);
  const [myRank, setMyRank] = useState<RankingMyRankSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const refreshTimerRef = useRef<number | null>(null);

  const loadRankings = useCallback(
    async (silent = false) => {
      const catApi = CATEGORIES.find((c) => c.id === activeCategory)?.api ?? 'popularity';
      const periodApi = PERIODS.find((p) => p.id === activePeriod)?.api ?? 'today';
      if (!silent) setLoading(true);
      try {
        const resp = await apiFetch(
          `/api/rankings?period=${encodeURIComponent(periodApi)}&category=${encodeURIComponent(catApi)}`,
          {
            headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
          }
        );
        if (!resp.ok) return;
        const data = (await resp.json()) as {
          ok?: boolean;
          leaderboard?: RankingLeaderboardRow[];
          myRank?: RankingMyRankSummary;
        };
        if (data?.ok) {
          setRows(Array.isArray(data.leaderboard) ? data.leaderboard.slice(0, 50) : []);
          if (data.myRank) setMyRank(data.myRank);
        }
      } catch {
        // preserve current leaderboard during transient network errors
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [activeCategory, activePeriod, authToken]
  );

  useEffect(() => {
    void loadRankings(false);
  }, [loadRankings]);

  // Real-time automatic leaderboard sync on gifts, wallet, CP, BFF, or friendship events
  useEffect(() => {
    const unsub = ogRealtime.subscribe((msg) => {
      const t = String(msg.type || '');
      if (
        t === 'gift:sent' ||
        t === 'room:gift' ||
        t === 'wallet:updated' ||
        t === 'user:refresh' ||
        t === 'friends:updated' ||
        t === 'cp:updated' ||
        t === 'rankings:updated' ||
        t === 'game:reward-awarded' ||
        t === 'charm:reset-all'
      ) {
        if (refreshTimerRef.current !== null) {
          window.clearTimeout(refreshTimerRef.current);
        }
        refreshTimerRef.current = window.setTimeout(() => {
          void loadRankings(true);
        }, 1200);
      }
    });
    return () => {
      unsub();
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
      }
    };
  }, [loadRankings]);

  const handleRowClick = (row: RankingLeaderboardRow) => {
    if (activeCategory === 'Room' && row.roomId) {
      const target = rooms.find((r) => r.id === row.roomId);
      onJoinRoom(target ? target.id : row.roomId);
      return;
    }
    if (onInspectUserById && row.publicId) {
      onInspectUserById(row.publicId);
      return;
    }
    onInspectUser({
      avatar: buildAvatarFromRow(row),
      vipLevel: row.vipLevel,
      charm: row.charmPoints,
      equippedFrameId: row.equippedFrameId ?? null,
    });
  };

  const handleSelfInspect = () => {
    const selfId = userProfile.publicId || userProfile.uid;
    if (onInspectUserById && selfId) {
      onInspectUserById(selfId);
      return;
    }
    onInspectUser({
      avatar: userProfile,
      vipLevel: userVipLevel,
      charm: userCharm,
      equippedFrameId: userProfile.equippedFrameId ?? null,
    });
  };

  const first = rows[0];
  const second = rows[1];
  const third = rows[2];
  const restRows = rows.slice(3, 50);

  const effectiveMyRank = myRank ?? {
    rank: null,
    score: activeCategory === 'Popularity' ? userCharm : 0,
    scoreLabel: String(activeCategory === 'Popularity' ? userCharm : 0),
    name: userProfile.name,
    publicId: userProfile.publicId || userProfile.uid,
    photoUrl: userProfile.photoUrl ?? null,
    equippedFrameId: userProfile.equippedFrameId ?? null,
    vipLevel: userVipLevel,
  };

  const scoreUnitLabel =
    activeCategory === 'Popularity'
      ? 'Charm'
      : activeCategory === 'VIP'
        ? 'VIP Pts'
        : activeCategory === 'Room'
          ? 'Room XP'
          : activeCategory === 'Fans'
            ? 'Fans'
            : 'Points';

  return (
    <div className="relative mx-auto flex min-h-[calc(100dvh-74px)] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-sky-400/25 bg-[#010716] text-white shadow-[0_24px_64px_rgba(1,7,22,0.95)]">
      {/* Cosmic Sapphire Sweeping Light-Streak Backdrop (Matching Reference Image) */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 90% 45% at 50% 0%, rgba(14,165,233,0.34) 0%, rgba(3,17,48,0.88) 46%, #010716 100%)',
        }}
      />
      <div
        className="pointer-events-none absolute -top-10 -left-16 h-64 w-64 rotate-12 rounded-full opacity-45 blur-3xl"
        style={{ background: 'linear-gradient(135deg, #38BDF8, #1D4ED8)' }}
      />
      <div
        className="pointer-events-none absolute -top-10 -right-16 h-64 w-64 -rotate-12 rounded-full opacity-45 blur-3xl"
        style={{ background: 'linear-gradient(225deg, #38BDF8, #1D4ED8)' }}
      />
      <div
        className="pointer-events-none absolute right-0 bottom-0 left-0 h-32 opacity-35 blur-2xl"
        style={{ background: 'radial-gradient(ellipse at 50% 100%, #0EA5E9 0%, transparent 72%)' }}
      />

      {/* Top Ornate Header: Back Chevron | HD Golden-Winged Crowned "Ranking" Crest | HD 3D Golden Trophy */}
      <div className="relative z-10 flex items-center justify-between px-3 pt-2 pb-0.5">
        <button
          type="button"
          onClick={() => onClose?.()}
          aria-label="Back from Ranking"
          className="flex h-11 w-11 items-center justify-center rounded-full text-white/95 transition hover:bg-sky-500/20 active:scale-95"
        >
          <ChevronLeft className="h-7 w-7 stroke-[2.4]" />
        </button>

        {/* Sliced HD Golden-Winged Crowned Ranking Banner */}
        <div className="relative flex flex-1 items-center justify-center px-1">
          <img
            src={resolveAssetUrl('/assets/ranking/ranking_crest.webp')}
            alt="OG VELOCITY Ranking"
            decoding="async"
            draggable={false}
            className="h-[68px] w-auto max-w-[245px] object-contain select-none drop-shadow-[0_0_20px_rgba(56,189,248,0.45)] sm:h-[78px] sm:max-w-[285px]"
          />
        </div>

        <button
          type="button"
          onClick={() => setShowRulesModal(true)}
          aria-label="Ranking Rules and Rewards"
          className="flex h-11 w-11 items-center justify-center rounded-full transition hover:scale-105 active:scale-95"
        >
          <img
            src={resolveAssetUrl('/assets/ranking/ranking_trophy.webp')}
            alt="Ranking Rules"
            loading="lazy"
            decoding="async"
            draggable={false}
            className="h-9 w-9 object-contain select-none drop-shadow-[0_0_12px_rgba(251,191,36,0.65)]"
          />
        </button>
      </div>

      {/* 6 Glowing Category Tabs (Popularity | VIP | Couple | Room | BFF | Fans) */}
      <div className="relative z-10 mt-1.5 px-2.5 sm:px-4">
        <div className="grid grid-cols-6 gap-1.5">
          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-xl border px-0.5 py-1.5 text-center transition-all ${
                  active
                    ? 'border-sky-200 bg-gradient-to-b from-sky-500/45 via-blue-700/55 to-[#04112B] shadow-[0_0_18px_rgba(56,189,248,0.72),inset_0_1px_1px_rgba(255,255,255,0.45)]'
                    : 'border-sky-400/40 bg-[#030D22]/90 shadow-[inset_0_0_8px_rgba(14,165,233,0.16)] hover:border-sky-300/70 hover:bg-[#071838]'
                }`}
              >
                {renderCategoryIcon(cat.id, active)}
                <span
                  className={`w-full truncate text-[9.5px] font-extrabold tracking-tight sm:text-[11px] ${
                    active ? 'text-amber-300 drop-shadow-[0_0_6px_rgba(251,191,36,0.5)]' : 'text-white'
                  }`}
                >
                  {cat.id}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4 Time Period Selector Bar (Today | Yesterday | This Week | Celebrity) */}
      <div className="relative z-10 mt-2.5 px-3 sm:px-4">
        <div className="grid grid-cols-4 items-center gap-1 rounded-full border border-sky-400/65 bg-gradient-to-b from-[#041432] to-[#020A1E] p-[3px] shadow-[0_0_18px_rgba(14,165,233,0.32),inset_0_1px_0_rgba(125,211,252,0.28)]">
          {PERIODS.map((p) => {
            const active = activePeriod === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setActivePeriod(p.id)}
                className={`min-h-[34px] rounded-full px-1.5 py-1 text-[11px] font-black tracking-tight transition-all sm:text-[12px] ${
                  active
                    ? 'border border-amber-100/80 bg-gradient-to-b from-[#FFF3A1] via-[#FACC15] to-[#F59E0B] text-slate-950 shadow-[0_0_16px_rgba(250,204,21,0.75)]'
                    : 'text-slate-100 hover:text-white'
                }`}
              >
                {p.id}
              </button>
            );
          })}
        </div>
      </div>

      {/* Top 3 HD Winged-Crown Pedestal Showcase (#2 Left | #1 Center | #3 Right) */}
      <div className="relative z-10 mt-2 px-2 pb-1.5 sm:px-6">
        <div className="mx-auto grid max-w-xl grid-cols-3 items-end gap-0.5 sm:gap-2">
          <WingedPodiumCard
            place={2}
            row={second}
            category={activeCategory}
            onSelect={handleRowClick}
          />
          <WingedPodiumCard
            place={1}
            row={first}
            category={activeCategory}
            onSelect={handleRowClick}
          />
          <WingedPodiumCard
            place={3}
            row={third}
            category={activeCategory}
            onSelect={handleRowClick}
          />
        </div>
      </div>

      {/* Ranks 4 to 50 Scrollable HD Neon-Wave Cards */}
      <div className="zayro-scroll relative z-10 flex-1 space-y-2 overflow-y-auto px-2.5 pt-1 pb-24 sm:px-4">
        {loading && rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-sky-400 border-t-amber-300" />
            <p className="text-xs font-semibold text-sky-200/80">
              Loading Top 50 {activeCategory} Rankings…
            </p>
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-sky-400/30 bg-[#051228]/90 px-4 py-10 text-center">
            <img
              src={resolveAssetUrl('/assets/ranking/ranking_trophy.webp')}
              alt=""
              loading="lazy"
              decoding="async"
              className="mx-auto h-11 w-11 object-contain opacity-85"
            />
            <p className="mt-2 text-sm font-bold text-white">
              No ranked entries yet for {activeCategory} ({activePeriod})
            </p>
            <p className="mt-1 text-xs text-slate-300/80">
              Send gifts, host Voice Rooms, build CP/BFF bonds, and climb Rank #1–#50 live.
            </p>
            <button
              type="button"
              onClick={onGetGifts}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 px-5 py-2 text-xs font-black text-slate-950 shadow-[0_0_18px_rgba(251,191,36,0.5)] transition hover:brightness-110"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Send Gifts & Climb
            </button>
          </div>
        ) : (
          <>
            {restRows.map((row, idx) => {
              const theme = ROW_THEMES[idx % ROW_THEMES.length];
              const isSelf =
                row.publicId === (userProfile.publicId || userProfile.uid) ||
                row.partnerPublicId === (userProfile.publicId || userProfile.uid);
              return (
                <button
                  key={`${activeCategory}-${activePeriod}-${row.rank}-${row.uid}`}
                  type="button"
                  onClick={() => handleRowClick(row)}
                  className={`group relative flex min-h-[66px] w-full items-center gap-2 overflow-hidden rounded-[20px] px-3 py-1.5 text-left transition-all hover:brightness-110 active:scale-[0.99] sm:min-h-[72px] sm:gap-3 sm:px-4 ${
                    isSelf ? 'ring-1 ring-emerald-400/85' : ''
                  }`}
                >
                  {/* Sliced HD Neon-Wave Horizontal Card Surface (Border + Shimmer + Wave + Halftone Dots) */}
                  <img
                    src={resolveAssetUrl(theme.bgSprite)}
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    className="pointer-events-none absolute inset-0 h-full w-full object-fill select-none"
                  />

                  {/* HD Golden Laurel Rank Wreath + Real Rank Position (4..50) */}
                  <div className="relative z-10">
                    <GoldLaurelRankBadge rank={row.rank} />
                  </div>

                  {/* Real User Avatar Seated Inside Sliced HD Ornate Laurel Frame (or Official Admin GIF) */}
                  <div className="relative z-10 flex h-[54px] w-[54px] shrink-0 items-center justify-center overflow-visible sm:h-[58px] sm:w-[58px]">
                    {row.equippedFrameId === OFFICIAL_ADMIN_FRAME_ID &&
                    (row.isOfficialAdmin || isOfficialAppAdminRole(row.accountRole)) ? (
                      <AvatarArt
                        avatar={buildAvatarFromRow(row)}
                        size={34}
                        frameId={OFFICIAL_ADMIN_FRAME_ID}
                      />
                    ) : (
                      <>
                        <div className="relative z-0 flex h-[36px] w-[36px] items-center justify-center overflow-hidden rounded-full bg-[#07152D] sm:h-[38px] sm:w-[38px]">
                          <AvatarArt
                            avatar={{
                              ...buildAvatarFromRow(row),
                              equippedFrameId: undefined,
                              seatFrameNumber: undefined,
                            }}
                            size={38}
                          />
                        </div>
                        <img
                          src={resolveAssetUrl(theme.laurelSprite)}
                          alt=""
                          aria-hidden="true"
                          draggable={false}
                          className="pointer-events-none absolute inset-0 z-10 h-full w-full object-contain select-none"
                        />
                      </>
                    )}
                  </div>

                  {/* Real Username, Public ID & Earned Badges */}
                  <div className="relative z-10 min-w-0 flex-1 pr-1">
                    <div className="flex flex-wrap items-center gap-1">
                      <span
                        className="truncate text-[13px] font-extrabold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] sm:text-[14px]"
                        style={row.vipLevel > 0 ? getVipNameStyle(row.vipLevel) : undefined}
                      >
                        {row.name}
                      </span>
                      {row.vipLevel > 0 && <VipBadgeArt level={row.vipLevel} size={16} />}
                      {row.accountRole && row.accountRole !== 'normal_user' && (
                        <StaffRoleBadge role={row.accountRole} />
                      )}
                      {activeCategory === 'BFF' && row.tagType && (
                        <RelationshipTagSpriteArt
                          tagType={row.tagType}
                          level={row.tagLevel ?? 1}
                          size={18}
                        />
                      )}
                      {activeCategory === 'Room' && row.roomLevel && (
                        <RoomLevelBadgeArt level={row.roomLevel} />
                      )}
                    </div>
                    <p className={`mt-0.5 truncate font-mono-tabular text-[10.5px] font-medium ${theme.subText}`}>
                      {activeCategory === 'Room'
                        ? (row.subtitle && !/^ID\s+/i.test(row.subtitle)
                            ? row.subtitle
                            : `Room Lv.${row.roomLevel ?? 1}`)
                        : (row.subtitle || `ID ${row.publicId}`)}
                    </p>
                  </div>

                  {/* Live Score Overlaid Over the Luminous Wave */}
                  <div className="relative z-10 shrink-0 pr-1 text-right">
                    <p className={`font-mono-tabular text-[13px] font-black sm:text-[14px] ${theme.scoreText}`}>
                      {formatCompactNumber(row.score)}
                    </p>
                    <p className="text-[9.5px] font-bold uppercase tracking-wider text-white/75">
                      {scoreUnitLabel}
                    </p>
                  </div>
                </button>
              );
            })}

            <div className="pt-1 pb-2 text-center text-[10.5px] font-semibold text-sky-200/65">
              Showing Top {rows.length} of 50 ranked {activeCategory} entries · Live synced
            </div>
          </>
        )}
      </div>

      {/* Sticky Bottom "My Rank" Emerald-Teal Capsule Bar (Exact Match to Reference) */}
      <div className="sticky bottom-0 z-20 bg-gradient-to-t from-[#010716] via-[#010716]/96 to-transparent px-2.5 pt-2 pb-3 sm:px-4">
        <div className="relative flex items-center gap-2.5 overflow-hidden rounded-[22px] border border-emerald-400/70 bg-gradient-to-r from-[#021923] via-[#042F3B] to-[#021923] px-3.5 py-2 shadow-[0_0_26px_rgba(16,185,129,0.34),inset_0_1px_1px_rgba(110,231,183,0.45)]">
          {/* Top Cyan-Emerald Light Flare */}
          <div
            className="pointer-events-none absolute top-0 left-1/2 h-[2px] w-2/3 -translate-x-1/2 opacity-90"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, #67E8F9 35%, #FFFFFF 50%, #34D399 65%, transparent 100%)',
            }}
          />

          {/* Logged-in User Rank Position or '—' */}
          <div className="flex min-w-[30px] items-center justify-center">
            <span className="font-mono-tabular text-lg font-black text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.4)]">
              {effectiveMyRank.rank ? `#${effectiveMyRank.rank}` : '—'}
            </span>
          </div>

          {/* Logged-in User Avatar Inside Sliced HD Glowing Silver-Cyan Ring (or Official Admin GIF) */}
          <div className="relative flex h-[50px] w-[50px] shrink-0 items-center justify-center overflow-visible">
            {(effectiveMyRank.equippedFrameId ?? userProfile.equippedFrameId) === OFFICIAL_ADMIN_FRAME_ID &&
            (effectiveMyRank.isOfficialAdmin ||
              isOfficialAppAdminRole(effectiveMyRank.accountRole) ||
              isOfficialAppAdminRole(userProfile.accountRole) ||
              Boolean(userProfile.isOfficialAdmin)) ? (
              <AvatarArt
                avatar={{
                  ...userProfile,
                  photoUrl: (effectiveMyRank.photoUrl ?? userProfile.photoUrl) || undefined,
                  equippedFrameId: OFFICIAL_ADMIN_FRAME_ID,
                  isOfficialAdmin: true,
                }}
                size={32}
                frameId={OFFICIAL_ADMIN_FRAME_ID}
              />
            ) : (
              <>
                <div className="relative z-0 flex h-[38px] w-[38px] items-center justify-center overflow-hidden rounded-full bg-[#081A35]">
                  <AvatarArt
                    avatar={{
                      ...userProfile,
                      photoUrl: (effectiveMyRank.photoUrl ?? userProfile.photoUrl) || undefined,
                      equippedFrameId: undefined,
                      seatFrameNumber: undefined,
                    }}
                    size={38}
                  />
                </div>
                <img
                  src={resolveAssetUrl('/assets/ranking/my_rank_avatar_ring.webp')}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  className="pointer-events-none absolute inset-0 z-10 h-full w-full object-contain select-none"
                />
              </>
            )}
          </div>

          {/* My Rank + Live Category Score */}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13.5px] font-black tracking-tight text-white">My Rank</p>
            <p className="truncate font-mono-tabular text-[11px] font-semibold text-emerald-200/90">
              {activeCategory} : {formatCompactNumber(effectiveMyRank.score)}
            </p>
          </div>

          {/* Glowing Emerald "You" Pill */}
          <button
            type="button"
            onClick={handleSelfInspect}
            className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full border border-emerald-300/80 bg-gradient-to-b from-emerald-500/85 via-teal-600/85 to-emerald-800/90 px-4 py-1 text-xs font-extrabold text-white shadow-[0_0_16px_rgba(16,185,129,0.55),inset_0_1px_0_rgba(255,255,255,0.35)] transition hover:brightness-110 active:scale-95"
          >
            <User className="h-3.5 w-3.5 fill-emerald-100 text-emerald-100" />
            <span>You</span>
          </button>
        </div>
      </div>

      {/* Functional Ranking Rules & Rewards Modal (Trophy Icon) */}
      {showRulesModal && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShowRulesModal(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-amber-400/40 bg-[#061126] p-5 text-white shadow-[0_24px_64px_rgba(0,0,0,0.9)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-amber-300" />
                <h3 className="text-base font-black text-amber-200">OG VELOCITY Ranking Rules</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="rounded-full p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                aria-label="Close Ranking Rules"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-2.5 text-xs text-slate-200">
              {CATEGORIES.map((c) => (
                <div
                  key={c.id}
                  className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-[#0A1A36]/90 p-2.5"
                >
                  <div className="mt-0.5">{renderCategoryIcon(c.id, true)}</div>
                  <div>
                    <p className="font-extrabold text-white">{c.id}</p>
                    <p className="text-[11px] text-slate-300">{c.desc}</p>
                  </div>
                </div>
              ))}
              <p className="pt-1 text-[11px] text-slate-400">
                Leaderboards rank Top 1–50 real players across Today, Yesterday, This Week, and Celebrity (All-Time) and update automatically in real time.
              </p>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowRulesModal(false);
                  onGetGifts();
                }}
                className="rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 px-4 py-2 text-xs font-black text-slate-950"
              >
                Boost Rank
              </button>
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-white"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
