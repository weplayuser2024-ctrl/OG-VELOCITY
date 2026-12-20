import React from 'react';
import { Lock } from 'lucide-react';

export interface CpMilestoneStageMeta {
  level: number;
  stageName?: string;
  requiredExp?: number;
}

const DEFAULT_SOUL_REALM_STAGE_NAMES: Record<number, string> = {
  1: 'Seedling Isle',
  2: 'Growing Isle',
  3: 'Blossom Garden',
  4: 'Dream Garden',
  5: 'Crystal Island',
  6: 'Starlight Villa',
  7: 'Moonlight Realm',
  8: 'Royal Paradise',
  9: 'Eternal Kingdom',
  10: 'Celestial Palace',
};

interface HeartThemeSpec {
  name: string;
  top: string;
  mid: string;
  deep: string;
  stroke: string;
  glow: string;
  badgeText: string;
  crown?: boolean;
  crownColor?: string;
  haloRing?: boolean;
  sparkles?: number;
  faceted?: boolean;
  sovereignWings?: boolean;
}

const HEART_LEVEL_THEMES: Record<number, HeartThemeSpec> = {
  1: {
    name: 'Blossom Rose',
    top: '#FFE4E6',
    mid: '#FB7185',
    deep: '#9F1239',
    stroke: '#FDA4AF',
    glow: 'rgba(251, 113, 133, 0.58)',
    badgeText: 'text-rose-200',
  },
  2: {
    name: 'Coral Sunset',
    top: '#FFEDD5',
    mid: '#FB923C',
    deep: '#9A3412',
    stroke: '#FDBA74',
    glow: 'rgba(251, 146, 60, 0.58)',
    badgeText: 'text-orange-200',
    sparkles: 1,
  },
  3: {
    name: 'Amethyst Bloom',
    top: '#F3E8FF',
    mid: '#A855F7',
    deep: '#581C87',
    stroke: '#D8B4FE',
    glow: 'rgba(168, 85, 247, 0.62)',
    badgeText: 'text-purple-200',
    faceted: true,
    sparkles: 1,
  },
  4: {
    name: 'Crystal Aqua',
    top: '#CFFAFE',
    mid: '#06B6D4',
    deep: '#155E75',
    stroke: '#67E8F9',
    glow: 'rgba(34, 211, 238, 0.62)',
    badgeText: 'text-cyan-200',
    faceted: true,
    sparkles: 2,
  },
  5: {
    name: 'Emerald Aurora',
    top: '#D1FAE5',
    mid: '#10B981',
    deep: '#065F46',
    stroke: '#6EE7B7',
    glow: 'rgba(52, 211, 153, 0.62)',
    badgeText: 'text-emerald-200',
    faceted: true,
    sparkles: 2,
  },
  6: {
    name: 'Sapphire Starlight',
    top: '#DBEAFE',
    mid: '#3B82F6',
    deep: '#1E3A8A',
    stroke: '#93C5FD',
    glow: 'rgba(96, 165, 250, 0.66)',
    badgeText: 'text-blue-200',
    faceted: true,
    sparkles: 3,
  },
  7: {
    name: 'Magenta Nebula',
    top: '#FAE8FF',
    mid: '#E879F9',
    deep: '#86198F',
    stroke: '#F0ABFC',
    glow: 'rgba(232, 121, 249, 0.72)',
    badgeText: 'text-fuchsia-200',
    haloRing: true,
    faceted: true,
    sparkles: 3,
  },
  8: {
    name: 'Sunburst Topaz',
    top: '#FEF9C3',
    mid: '#F59E0B',
    deep: '#92400E',
    stroke: '#FDE047',
    glow: 'rgba(251, 191, 36, 0.75)',
    badgeText: 'text-amber-200',
    crown: true,
    crownColor: '#FDE047',
    faceted: true,
    sparkles: 2,
  },
  9: {
    name: 'Astral Crimson',
    top: '#FEE2E2',
    mid: '#EF4444',
    deep: '#7F1D1D',
    stroke: '#FCA5A5',
    glow: 'rgba(248, 113, 113, 0.78)',
    badgeText: 'text-red-200',
    crown: true,
    crownColor: '#FACC15',
    haloRing: true,
    faceted: true,
    sparkles: 3,
  },
  10: {
    name: 'Celestial Sovereign',
    top: '#FFFBEB',
    mid: '#FDE047',
    deep: '#BE185D',
    stroke: '#FEF08A',
    glow: 'rgba(253, 224, 71, 0.9)',
    badgeText: 'text-amber-200',
    crown: true,
    crownColor: '#FEF08A',
    haloRing: true,
    faceted: true,
    sovereignWings: true,
    sparkles: 4,
  },
};

export function getHeartThemeForLevel(level: number): HeartThemeSpec {
  const clamped = Math.max(1, Math.min(10, Math.floor(Number(level) || 1)));
  return HEART_LEVEL_THEMES[clamped] || HEART_LEVEL_THEMES[1];
}

interface CpMilestoneHeartsProps {
  currentLevel: number;
  variant?: 'single' | 'row' | 'grid';
  size?: number;
  levelStages?: CpMilestoneStageMeta[];
  onSelectLevel?: (level: number) => void;
}

export function HeartSvg({
  level,
  state,
  size,
  uidPrefix,
}: {
  level: number;
  state: 'achieved' | 'current' | 'locked';
  size: number;
  uidPrefix: string;
}) {
  const theme = getHeartThemeForLevel(level);
  const gradId = `${uidPrefix}_h_${level}_${state}`;
  const isLocked = state === 'locked';
  const isCurrent = state === 'current';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      className="shrink-0 overflow-visible"
      style={
        !isLocked
          ? {
              filter: `drop-shadow(0 0 ${isCurrent ? 7 : 4}px ${theme.glow})`,
            }
          : undefined
      }
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={gradId} cx="34%" cy="28%" r="74%">
          <stop offset="0%" stopColor={isLocked ? '#38295E' : theme.top} />
          <stop offset="56%" stopColor={isLocked ? '#241845' : theme.mid} />
          <stop offset="100%" stopColor={isLocked ? '#140B29' : theme.deep} />
        </radialGradient>
      </defs>

      {isCurrent && (
        <circle
          cx="20"
          cy="21"
          r="17.5"
          fill={theme.glow}
          opacity="0.28"
          className="animate-ping"
          style={{ animationDuration: '2.4s' }}
        />
      )}

      {/* Lv.7, Lv.9, Lv.10 celestial halo orbit */}
      {!isLocked && theme.haloRing && (
        <ellipse
          cx="20"
          cy="22"
          rx="16.8"
          ry="6.6"
          transform="rotate(-14 20 22)"
          fill="none"
          stroke={theme.stroke}
          strokeWidth="0.95"
          strokeOpacity="0.68"
        />
      )}

      {/* Lv.10 golden celestial wing flourishes */}
      {!isLocked && theme.sovereignWings && (
        <g fill="#FDE047" fillOpacity="0.88" stroke="#FFFBEB" strokeWidth="0.45">
          <path d="M 6.5 19 C 2.5 16.5, 1.5 12.2, 4.2 10.5 C 5.5 13.5, 7.2 15.2, 8.8 16.2 Z" />
          <path d="M 33.5 19 C 37.5 16.5, 38.5 12.2, 35.8 10.5 C 34.5 13.5, 32.8 15.2, 31.2 16.2 Z" />
        </g>
      )}

      {/* Lv.8-10 royal crown */}
      {!isLocked && theme.crown && (
        <path
          d="M 13 10.2 L 14.8 4.8 L 18 8.2 L 20 3.8 L 22 8.2 L 25.2 4.8 L 27 10.2 Z"
          fill={theme.crownColor || '#FACC15'}
          stroke="#FFFBEB"
          strokeWidth="0.7"
          strokeLinejoin="round"
        />
      )}

      {/* Main Heart Body */}
      <path
        d="M 20 34.5 C 20 34.5, 6 25.8, 6 16.5 C 6 11.4, 9.9 8, 14.2 8 C 17 8, 18.9 9.6, 20 11.9 C 21.1 9.6, 23 8, 25.8 8 C 30.1 8, 34 11.4, 34 16.5 C 34 25.8, 20 34.5, 20 34.5 Z"
        fill={`url(#${gradId})`}
        stroke={
          isLocked
            ? 'rgba(167, 139, 250, 0.28)'
            : isCurrent
              ? theme.stroke
              : theme.stroke
        }
        strokeOpacity={isLocked ? 0.55 : isCurrent ? 1 : 0.8}
        strokeWidth={isCurrent ? 1.75 : 1.15}
      />

      {/* Inner crystal facet for Lv.3+ */}
      {!isLocked && theme.faceted && (
        <path
          d="M 20 30.5 L 11.5 18.5 L 15.2 12.2 L 20 14.8 L 24.8 12.2 L 28.5 18.5 Z"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.28"
          strokeWidth="0.75"
          strokeLinejoin="round"
        />
      )}

      {/* Glossy highlight */}
      {!isLocked && (
        <ellipse
          cx="14.2"
          cy="14.3"
          rx="3"
          ry="1.65"
          transform="rotate(-26 14.2 14.3)"
          fill="#FFFFFF"
          opacity="0.62"
        />
      )}

      {/* Progressive sparkle accents */}
      {!isLocked && (theme.sparkles ?? 0) >= 1 && (
        <circle cx="28.5" cy="13.5" r="1.15" fill="#FFFBEB" opacity="0.9" />
      )}
      {!isLocked && (theme.sparkles ?? 0) >= 2 && (
        <circle cx="10.2" cy="24.2" r="1.05" fill="#FFFBEB" opacity="0.85" />
      )}
      {!isLocked && (theme.sparkles ?? 0) >= 3 && (
        <path
          d="M 29.8 23.2 L 30.5 25 L 32.3 25.7 L 30.5 26.4 L 29.8 28.2 L 29.1 26.4 L 27.3 25.7 L 29.1 25 Z"
          fill="#FFFBEB"
          opacity="0.95"
        />
      )}
      {!isLocked && (theme.sparkles ?? 0) >= 4 && (
        <path
          d="M 20 17.5 L 21.1 20.3 L 23.9 21.4 L 21.1 22.5 L 20 25.3 L 18.9 22.5 L 16.1 21.4 L 18.9 20.3 Z"
          fill="#FFFBEB"
          opacity="0.92"
        />
      )}
    </svg>
  );
}

export const CpMilestoneHearts: React.FC<CpMilestoneHeartsProps> = ({
  currentLevel,
  variant = 'row',
  size,
  levelStages,
  onSelectLevel,
}) => {
  const clampedLevel = Math.max(1, Math.min(10, Math.floor(Number(currentLevel) || 1)));
  const uidPrefix = React.useId().replace(/:/g, '');
  const stageMap = new Map<number, CpMilestoneStageMeta>();
  if (Array.isArray(levelStages)) {
    for (const s of levelStages) {
      stageMap.set(s.level, s);
    }
  }

  const levels = Array.from({ length: 10 }, (_, idx) => {
    const level = idx + 1;
    const state: 'achieved' | 'current' | 'locked' =
      level < clampedLevel ? 'achieved' : level === clampedLevel ? 'current' : 'locked';
    const meta = stageMap.get(level);
    const theme = getHeartThemeForLevel(level);
    return {
      level,
      state,
      theme,
      stageName: meta?.stageName || DEFAULT_SOUL_REALM_STAGE_NAMES[level] || `Level ${level}`,
      requiredExp: meta?.requiredExp,
    };
  });

  // Single current-level heart for Couple Profile Center
  if (variant === 'single') {
    const activeTheme = getHeartThemeForLevel(clampedLevel);
    const activeMeta = stageMap.get(clampedLevel);
    const activeStageName =
      activeMeta?.stageName || DEFAULT_SOUL_REALM_STAGE_NAMES[clampedLevel] || `Level ${clampedLevel}`;
    return (
      <div
        className="relative flex h-13 w-13 items-center justify-center rounded-full border bg-[#1B103B]/90"
        style={{
          borderColor: activeTheme.stroke,
          boxShadow: `0 0 20px ${activeTheme.glow}`,
        }}
        title={`Lv.${clampedLevel} · ${activeStageName} (${activeTheme.name})`}
        aria-label={`Current CP Level ${clampedLevel} Heart`}
      >
        <HeartSvg
          level={clampedLevel}
          state="current"
          size={size ?? 34}
          uidPrefix={uidPrefix}
        />
      </div>
    );
  }

  // 10-Heart CP Milestone Progress (Strictly 2 rows of 5: Lv.1-5 above, Lv.6-10 below)
  if (variant === 'row') {
    return (
      <div className="rounded-2xl border border-purple-400/25 bg-[#150E2E] px-3.5 py-3 text-white shadow-lg">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <span className="text-[11px] font-extrabold tracking-wide text-purple-100">
            10-Heart CP Milestone Progress
          </span>
          <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-2.5 py-0.5 font-mono-tabular text-[11px] font-black text-amber-300">
            Lv.{clampedLevel} / 10
          </span>
        </div>

        <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {levels.map((item) => {
            const Tag = onSelectLevel ? 'button' : 'div';
            const isUnlocked = item.state !== 'locked';
            return (
              <Tag
                key={item.level}
                {...(onSelectLevel
                  ? { type: 'button' as const, onClick: () => onSelectLevel(item.level) }
                  : {})}
                title={`Lv.${item.level} · ${item.stageName} (${
                  item.state === 'current'
                    ? 'Current'
                    : item.state === 'achieved'
                      ? 'Unlocked'
                      : 'Locked'
                })`}
                style={
                  item.state === 'current'
                    ? {
                        borderColor: item.theme.stroke,
                        boxShadow: `0 0 14px ${item.theme.glow}`,
                      }
                    : undefined
                }
                className={`relative flex flex-col items-center justify-center rounded-xl border px-1 py-2 transition ${
                  item.state === 'current'
                    ? 'bg-gradient-to-b from-[#331B62] to-[#1D103D]'
                    : isUnlocked
                      ? 'border-purple-400/30 bg-[#1F1443]'
                      : 'border-purple-400/15 bg-[#110B26] opacity-45'
                }`}
              >
                <div className="relative flex h-8 w-8 items-center justify-center">
                  <HeartSvg
                    level={item.level}
                    state={item.state}
                    size={26}
                    uidPrefix={uidPrefix}
                  />
                  {item.state === 'locked' && (
                    <Lock className="absolute h-2.5 w-2.5 text-purple-200/85" />
                  )}
                </div>
                <span
                  className={`mt-1 font-mono-tabular text-[10px] font-black ${
                    item.state === 'current'
                      ? 'text-amber-300'
                      : isUnlocked
                        ? 'text-white'
                        : 'text-purple-300/70'
                  }`}
                >
                  Lv.{item.level}
                </span>
              </Tag>
            );
          })}
        </div>
      </div>
    );
  }

  // 'grid' variant (for CP Features -> CP Milestones)
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
      {levels.map((item) => {
        const Tag = onSelectLevel ? 'button' : 'div';
        return (
          <Tag
            key={item.level}
            {...(onSelectLevel
              ? { type: 'button' as const, onClick: () => onSelectLevel(item.level) }
              : {})}
            style={
              item.state === 'current'
                ? {
                    borderColor: item.theme.stroke,
                    boxShadow: `0 0 18px ${item.theme.glow}`,
                  }
                : undefined
            }
            className={`relative flex flex-col items-center rounded-2xl border p-3 text-center transition ${
              item.state === 'current'
                ? 'bg-gradient-to-b from-[#331B62] to-[#1D103D]'
                : item.state === 'achieved'
                  ? 'border-purple-400/40 bg-[#211548]'
                  : 'border-purple-400/15 bg-[#120C28] opacity-55'
            }`}
          >
            {item.state === 'current' && (
              <span className="mb-1 rounded-full border border-amber-300/50 bg-amber-400/20 px-2 py-0.5 text-[9px] font-black tracking-wider text-amber-200 uppercase">
                Current
              </span>
            )}
            <div className="relative flex h-12 w-12 items-center justify-center">
              <HeartSvg
                level={item.level}
                state={item.state}
                size={38}
                uidPrefix={uidPrefix}
              />
              {item.state === 'locked' && (
                <Lock className="absolute h-3.5 w-3.5 text-purple-200/85" />
              )}
            </div>
            <div
              className={`mt-1.5 font-mono-tabular text-xs font-black ${
                item.state === 'current'
                  ? 'text-amber-300'
                  : item.state === 'achieved'
                    ? 'text-white'
                    : 'text-purple-300/75'
              }`}
            >
              Lv.{item.level}
            </div>
            <div className="mt-0.5 line-clamp-1 text-[10.5px] font-semibold text-purple-100/90">
              {item.stageName}
            </div>
            <div className="mt-1 font-mono-tabular text-[9.5px] text-amber-200/80">
              {item.state === 'achieved'
                ? 'Unlocked'
                : item.state === 'current'
                  ? 'Active Stage'
                  : item.requiredExp !== undefined
                    ? `${item.requiredExp.toLocaleString()} EXP`
                    : 'Locked'}
            </div>
          </Tag>
        );
      })}
    </div>
  );
};
