import React, { useEffect, useState } from 'react';
import { Crown, Sparkles } from 'lucide-react';
import {
  TreasureChestArt,
  type ChestPaletteVariant,
} from '../graphics/TreasureChestArt';
import { ZayroCoinArt } from '../graphics/SpriteArtwork';
import type { RoomChestOpeningAnimationStyle } from '../types';

export interface ChestRewardDisplayItem {
  rewardType: string;
  label: string;
  quantity: number;
  durationDays: number | null;
}

interface ChestOpeningOverlayProps {
  open: boolean;
  title: string;
  subtitle?: string;
  variant: ChestPaletteVariant;
  customClosedUrl?: string | null;
  customOpenedUrl?: string | null;
  animationStyle?: RoomChestOpeningAnimationStyle;
  customAnimationUrl?: string | null;
  rewards: ChestRewardDisplayItem[];
  onClose: () => void;
}

const ANIMATION_STYLE_PRESETS: Record<
  RoomChestOpeningAnimationStyle,
  {
    cardBorder: string;
    cardBg: string;
    radialGlow: string;
    rayColor: string;
    ringBorder: string;
    sparkleColorA: string;
    sparkleColorB: string;
  }
> = {
  gold_burst: {
    cardBorder: 'border-amber-300/75',
    cardBg: 'from-[#360E5B] via-[#1E0736] to-[#110321]',
    radialGlow:
      'radial-gradient(circle, rgba(254,240,138,0.85) 0%, rgba(245,158,11,0.35) 38%, rgba(217,70,239,0.16) 66%, transparent 78%)',
    rayColor: '#FEF08A',
    ringBorder: 'border-amber-200 bg-amber-200/35',
    sparkleColorA: 'text-amber-200',
    sparkleColorB: 'text-fuchsia-300',
  },
  neon_vortex: {
    cardBorder: 'border-fuchsia-400/80',
    cardBg: 'from-[#3D0A5E] via-[#20053B] to-[#0D021E]',
    radialGlow:
      'radial-gradient(circle, rgba(244,114,182,0.85) 0%, rgba(168,85,247,0.42) 40%, rgba(56,189,248,0.18) 68%, transparent 80%)',
    rayColor: '#F0ABFC',
    ringBorder: 'border-fuchsia-300 bg-fuchsia-400/30',
    sparkleColorA: 'text-fuchsia-200',
    sparkleColorB: 'text-cyan-300',
  },
  royal_beam: {
    cardBorder: 'border-yellow-300/85',
    cardBg: 'from-[#42155C] via-[#26093A] to-[#12031E]',
    radialGlow:
      'radial-gradient(circle, rgba(253,224,71,0.92) 0%, rgba(251,146,60,0.4) 38%, rgba(192,38,211,0.18) 68%, transparent 80%)',
    rayColor: '#FDE047',
    ringBorder: 'border-yellow-200 bg-amber-300/35',
    sparkleColorA: 'text-yellow-200',
    sparkleColorB: 'text-amber-300',
  },
  crystal_shatter: {
    cardBorder: 'border-cyan-300/80',
    cardBg: 'from-[#182154] via-[#130C38] to-[#0B041D]',
    radialGlow:
      'radial-gradient(circle, rgba(165,243,252,0.88) 0%, rgba(56,189,248,0.4) 40%, rgba(168,85,247,0.2) 68%, transparent 80%)',
    rayColor: '#A5F3FC',
    ringBorder: 'border-cyan-200 bg-cyan-300/30',
    sparkleColorA: 'text-cyan-200',
    sparkleColorB: 'text-purple-200',
  },
};

/**
 * Premium 3-Phase Animated HD Chest-Opening Ceremony
 * Phase 1 ("shake"): Chest swells over energy beams and vibrates
 * Phase 2 ("burst"): Luminous flash + lid springs open + sparkling particles / custom overlay
 * Phase 3 ("reveal"): Staggered metallic gold reward cards display cleanly
 */
export const ChestOpeningOverlay: React.FC<ChestOpeningOverlayProps> = ({
  open,
  title,
  subtitle,
  variant,
  customClosedUrl,
  customOpenedUrl,
  animationStyle = 'gold_burst',
  customAnimationUrl,
  rewards,
  onClose,
}) => {
  const [phase, setPhase] = useState<'shake' | 'burst' | 'reveal'>('shake');

  useEffect(() => {
    if (!open) return;
    setPhase('shake');
    const t1 = window.setTimeout(() => setPhase('burst'), 460);
    const t2 = window.setTimeout(() => setPhase('reveal'), 920);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [open, title]);

  if (!open) return null;

  const isOpenedArt = phase !== 'shake';
  const stylePreset = ANIMATION_STYLE_PRESETS[animationStyle] ?? ANIMATION_STYLE_PRESETS.gold_burst;
  const trimmedAnimUrl = customAnimationUrl ? customAnimationUrl.trim() : '';
  const isVideoAnim = /\.(mp4|webm|mov)(\?.*)?$/i.test(trimmedAnimUrl);

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`relative flex w-full max-w-[332px] flex-col items-center overflow-visible rounded-[28px] border ${stylePreset.cardBorder} bg-gradient-to-b ${stylePreset.cardBg} px-5 pt-6 pb-5 text-center text-white shadow-[0_0_50px_rgba(245,158,11,0.38),0_20px_50px_rgba(0,0,0,0.85)]`}
      >
        {/* Top & Bottom Neon-Gold Accent Beams */}
        <div className="pointer-events-none absolute inset-x-10 top-0 h-[2px] bg-gradient-to-r from-transparent via-amber-300 to-transparent" />
        <div className="pointer-events-none absolute inset-x-10 bottom-0 h-[2px] bg-gradient-to-r from-transparent via-fuchsia-400 to-transparent" />

        {/* Radiant Rotating Sunburst / Vortex Behind Chest */}
        <div className="relative flex h-[126px] w-[126px] items-center justify-center">
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute -inset-6 rounded-full transition-all duration-500 ${
              phase === 'burst'
                ? 'scale-125 opacity-100'
                : phase === 'reveal'
                  ? 'scale-105 opacity-85'
                  : 'scale-90 opacity-60'
            }`}
            style={{ background: stylePreset.radialGlow }}
          />

          {/* Spinning Light Rays */}
          <svg
            width="156"
            height="156"
            viewBox="0 0 160 160"
            aria-hidden="true"
            className={`pointer-events-none absolute opacity-75 ${
              animationStyle === 'neon_vortex'
                ? 'animate-[spin_6s_linear_infinite]'
                : animationStyle === 'royal_beam'
                  ? 'animate-[spin_10s_linear_infinite]'
                  : 'animate-[spin_14s_linear_infinite]'
            }`}
          >
            {Array.from({ length: animationStyle === 'crystal_shatter' ? 8 : 12 }).map((_, idx, arr) => (
              <polygon
                key={idx}
                points={animationStyle === 'crystal_shatter' ? '80,80 68,6 92,6' : '80,80 74,4 86,4'}
                fill={stylePreset.rayColor}
                fillOpacity={idx % 2 === 0 ? '0.36' : '0.16'}
                transform={`rotate(${idx * (360 / arr.length)} 80 80)`}
              />
            ))}
          </svg>

          {/* Optional Admin Custom Opening Animation Overlay */}
          {trimmedAnimUrl && isOpenedArt && (
            <div className="pointer-events-none absolute -inset-7 z-20 flex items-center justify-center overflow-hidden rounded-full opacity-90 mix-blend-screen">
              {isVideoAnim ? (
                <video
                  src={trimmedAnimUrl}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="h-full w-full object-cover"
                />
              ) : (
                <img
                  src={trimmedAnimUrl}
                  alt=""
                  className="h-full w-full object-contain"
                />
              )}
            </div>
          )}

          {/* Burst Flash Ring */}
          {phase === 'burst' && (
            <div
              className={`pointer-events-none absolute inset-0 animate-ping rounded-full border-4 ${stylePreset.ringBorder}`}
            />
          )}

          {/* HD Chest Artwork */}
          <div
            className={`relative z-10 transition-transform duration-300 ${
              phase === 'shake'
                ? 'animate-[chestShake_460ms_ease-in-out_infinite]'
                : phase === 'burst'
                  ? 'scale-115 -translate-y-1'
                  : 'scale-105'
            }`}
          >
            <TreasureChestArt
              variant={variant}
              state={isOpenedArt ? 'opened' : 'claimable'}
              size={104}
              customImageUrl={isOpenedArt ? customOpenedUrl : customClosedUrl}
            />
          </div>

          {/* Floating Sparkles on Open */}
          {isOpenedArt && (
            <>
              <Sparkles className={`pointer-events-none absolute -top-1 left-2 h-5 w-5 animate-bounce ${stylePreset.sparkleColorA}`} />
              <Sparkles className={`pointer-events-none absolute top-2 right-1 h-4 w-4 animate-pulse ${stylePreset.sparkleColorB}`} />
            </>
          )}
        </div>

        {/* Title */}
        <h3 className="mt-1 font-display text-lg font-black tracking-wide text-amber-200 drop-shadow-[0_2px_8px_rgba(245,158,11,0.55)]">
          {title}
        </h3>
        {subtitle && (
          <p className="mt-0.5 text-[11px] font-semibold text-purple-200/85">
            {subtitle}
          </p>
        )}

        {/* Reward List (Appears Smoothly in Reveal Phase) */}
        <div
          className={`mt-4 w-full space-y-2 transition-all duration-300 ${
            phase === 'reveal'
              ? 'translate-y-0 opacity-100'
              : 'translate-y-3 opacity-0 pointer-events-none'
          }`}
        >
          {rewards.length === 0 ? (
            <div className="rounded-2xl border border-amber-300/35 bg-white/[0.06] px-3 py-2.5 text-xs font-bold text-amber-100">
              Rewards credited to your account!
            </div>
          ) : (
            rewards.map((rw, idx) => (
              <div
                key={`${rw.label}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-2xl border border-amber-300/45 bg-gradient-to-r from-[#2D0C4B]/90 via-[#22083B]/90 to-[#2D0C4B]/90 px-3.5 py-2.5 text-xs shadow-[inset_0_1px_4px_rgba(253,224,71,0.18)]"
              >
                <div className="flex min-w-0 items-center gap-2.5 font-extrabold text-white">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-amber-300/40 bg-amber-400/15">
                    {rw.rewardType === 'coins' ? (
                      <ZayroCoinArt size={18} />
                    ) : (
                      <Crown className="h-4 w-4 text-amber-300" />
                    )}
                  </span>
                  <span className="truncate">{rw.label}</span>
                </div>
                <span className="shrink-0 rounded-full border border-amber-300/50 bg-amber-400/15 px-2.5 py-0.5 font-mono-tabular text-[11px] font-black text-amber-200">
                  {rw.rewardType === 'coins'
                    ? `+${rw.quantity.toLocaleString()}`
                    : rw.durationDays
                      ? `${rw.durationDays}D`
                      : 'Permanent'}
                </span>
              </div>
            ))
          )}
        </div>

        {/* Collect / Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="mt-5 h-11 w-full rounded-full border border-amber-100/90 bg-gradient-to-b from-[#FEF08A] via-[#FACC15] to-[#D97706] font-display text-sm font-black tracking-wide text-slate-950 shadow-[0_6px_20px_rgba(245,158,11,0.55)] transition hover:brightness-105 active:scale-95"
        >
          {phase === 'reveal' ? 'Collect Rewards' : 'Open Now'}
        </button>
      </div>
    </div>
  );
};

