import React, { useEffect, useState } from 'react';
import { Crown } from 'lucide-react';
import carromCoverImg from '../assets/images/game_cover_carrom_hd.webp';
import chessCoverImg from '../assets/images/game_cover_chess_hd.webp';
import ludoCoverImg from '../assets/images/game_cover_ludo_hd.webp';
import poolCoverImg from '../assets/images/game_cover_pool_hd.webp';

export interface GameSplashConfig {
  id: string;
  label: string;
  subtitle: string;
  accent: string;
  coverImg?: string;
}

const DEFAULT_GAME_SPLASH_MAP: Record<string, GameSplashConfig> = {
  carrom: {
    id: 'carrom',
    label: 'VELOCITY CARROM',
    subtitle: 'Official OG VELOCITY Arena',
    accent: 'from-fuchsia-400 via-amber-300 to-amber-500',
    coverImg: carromCoverImg,
  },
  ludo: {
    id: 'ludo',
    label: 'VELOCITY LUDO',
    subtitle: 'Official OG VELOCITY Arena',
    accent: 'from-emerald-300 via-amber-300 to-amber-500',
    coverImg: ludoCoverImg,
  },
  chess: {
    id: 'chess',
    label: 'VELOCITY CHESS',
    subtitle: 'Official OG VELOCITY Arena',
    accent: 'from-amber-200 via-yellow-400 to-amber-600',
    coverImg: chessCoverImg,
  },
  pool: {
    id: 'pool',
    label: 'VELOCITY 8 POOL',
    subtitle: 'Official OG VELOCITY Arena',
    accent: 'from-sky-300 via-cyan-200 to-amber-300',
    coverImg: poolCoverImg,
  },
};

export function resolveGameSplashConfig(gameId: string, customTitle?: string): GameSplashConfig {
  const key = String(gameId || '').toLowerCase();
  if (DEFAULT_GAME_SPLASH_MAP[key]) return DEFAULT_GAME_SPLASH_MAP[key];
  const upper = (customTitle || gameId || 'GAME').toUpperCase();
  return {
    id: key,
    label: upper.startsWith('VELOCITY') ? upper : `VELOCITY ${upper}`,
    subtitle: 'Official OG VELOCITY Arena',
    accent: 'from-amber-200 via-amber-400 to-purple-400',
  };
}

interface GameLogoSplashProps {
  gameId: string;
  customTitle?: string;
  durationMs?: number;
  preloadAssets?: string[];
  onComplete: () => void;
}

/**
 * Displays the official OG VELOCITY game logo splash for exactly 3 seconds
 * with smooth entrance/exit animation while preloading game assets.
 */
export const GameLogoSplash: React.FC<GameLogoSplashProps> = ({
  gameId,
  customTitle,
  durationMs = 3000,
  preloadAssets = [],
  onComplete,
}) => {
  const [phase, setPhase] = useState<'enter' | 'hold' | 'exit'>('enter');
  const [progress, setProgress] = useState(0);
  const config = resolveGameSplashConfig(gameId, customTitle);

  useEffect(() => {
    // Preload cover & extra assets during the 3-second splash
    const urls = [config.coverImg, ...preloadAssets].filter(Boolean) as string[];
    urls.forEach((src) => {
      const img = new Image();
      img.src = src;
    });

    const enterTimer = window.setTimeout(() => setPhase('hold'), 60);
    const exitTimer = window.setTimeout(() => setPhase('exit'), Math.max(500, durationMs - 380));
    const doneTimer = window.setTimeout(() => onComplete(), durationMs);

    const startedAt = Date.now();
    const progId = window.setInterval(() => {
      const pct = Math.min(100, Math.round(((Date.now() - startedAt) / durationMs) * 100));
      setProgress(pct);
    }, 50);

    return () => {
      window.clearTimeout(enterTimer);
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
      window.clearInterval(progId);
    };
  }, [gameId, durationMs, onComplete]);

  return (
    <div
      role="status"
      aria-label={`Loading ${config.label}`}
      className={`fixed inset-0 z-[180] flex flex-col items-center justify-center bg-[#090612] text-white transition-opacity duration-350 ${
        phase === 'enter' ? 'opacity-0' : phase === 'exit' ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* Subtle radial vignette — zero harsh neon */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(124,58,237,0.22) 0%, rgba(18,12,34,0.85) 55%, #090612 100%)',
        }}
      />

      <div
        className={`relative flex flex-col items-center px-6 text-center transition-all duration-500 ${
          phase === 'enter'
            ? 'scale-90 translate-y-3 opacity-0'
            : phase === 'exit'
              ? 'scale-105 -translate-y-2 opacity-0'
              : 'scale-100 translate-y-0 opacity-100'
        }`}
      >
        {/* OG VELOCITY Brand Emblem */}
        <div className="mb-4 flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 px-3 py-1">
          <Crown className="h-3.5 w-3.5 text-amber-300" />
          <span className="font-display text-[10px] font-black tracking-[0.2em] text-amber-200 uppercase">
            OG VELOCITY
          </span>
        </div>

        {/* Game Artwork Frame */}
        <div className="relative mb-5 h-28 w-28 overflow-hidden rounded-3xl border-2 border-amber-300/65 bg-[#150F26] p-1 shadow-[0_14px_38px_rgba(0,0,0,0.65)]">
          {config.coverImg ? (
            <img
              src={config.coverImg}
              alt={config.label}
              className="h-full w-full rounded-[20px] object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center rounded-[20px] bg-gradient-to-br from-purple-800 to-amber-600 text-2xl font-black text-white">
              {config.label.slice(0, 2)}
            </div>
          )}
        </div>

        {/* Official Game Title */}
        <h1
          className={`bg-gradient-to-r bg-clip-text font-display text-2xl font-black tracking-[0.08em] text-transparent sm:text-3xl ${config.accent}`}
        >
          {config.label}
        </h1>
        <p className="mt-1 text-xs font-medium tracking-wide text-purple-200/75">
          {config.subtitle}
        </p>

        {/* Smooth 3s Loading Bar */}
        <div className="mt-6 h-1.5 w-48 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-purple-400 transition-[width] duration-75 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
};

export default GameLogoSplash;
