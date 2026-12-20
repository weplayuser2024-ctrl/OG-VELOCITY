import React from 'react';
import { Crown, Trophy, X } from 'lucide-react';
import { formatCompactNumber } from '../utils/numberFormat';

export interface PkVictoryContributor {
  uid: string;
  name: string;
  photoUrl?: string | null;
  points: number;
  team: 'pink' | 'blue';
}

interface PkVictoryOverlayProps {
  winner: 'pink' | 'blue' | 'draw';
  format: '1v1' | 'multiplayer';
  pinkScore: number;
  blueScore: number;
  topContributors: PkVictoryContributor[];
  onClose: () => void;
}

export const PkVictoryOverlay: React.FC<PkVictoryOverlayProps> = ({
  winner,
  format,
  pinkScore,
  blueScore,
  topContributors,
  onClose,
}) => {
  const winningTeamLabel =
    winner === 'draw' ? 'DRAW MATCH' : winner === 'pink' ? 'RED TEAM VICTORY' : 'BLUE TEAM VICTORY';
  const champion = topContributors[0];
  const top3 = topContributors.slice(0, 3);
  const rankBadges = [
    { label: '1st', border: 'border-amber-300', bg: 'bg-amber-500/20', text: 'text-amber-200' },
    { label: '2nd', border: 'border-slate-300', bg: 'bg-slate-400/20', text: 'text-slate-100' },
    { label: '3rd', border: 'border-orange-300', bg: 'bg-orange-500/20', text: 'text-orange-200' },
  ];

  return (
    <div className="fixed inset-0 z-[140] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-[340px] overflow-hidden rounded-3xl border border-amber-300/60 bg-gradient-to-b from-[#2A1446] via-[#1B0E30] to-[#11081F] p-5 text-center text-white shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close victory overlay"
          className="absolute top-3 right-3 flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-white/20"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full border border-amber-300/60 bg-amber-500/20">
          {winner === 'draw' ? (
            <Trophy className="h-6 w-6 text-purple-200" />
          ) : (
            <Crown className="h-6 w-6 text-amber-300" />
          )}
        </div>
        <h3 className="font-display text-lg font-black tracking-wide text-amber-200">
          {winningTeamLabel}
        </h3>
        <div className="mt-1 flex items-center justify-center gap-3 font-mono-tabular text-xs font-extrabold">
          <span className="text-rose-300">RED {formatCompactNumber(pinkScore)}</span>
          <span className="text-white/40">vs</span>
          <span className="text-sky-300">BLUE {formatCompactNumber(blueScore)}</span>
        </div>

        {/* 1v1 Champion Showcase */}
        {format === '1v1' && champion && winner !== 'draw' && (
          <div className="mt-4 flex flex-col items-center">
            <div className="h-20 w-20 aspect-square overflow-hidden rounded-full border-3 border-amber-300 bg-black/40 shadow-lg">
              {champion.photoUrl ? (
                <img
                  src={champion.photoUrl}
                  alt={champion.name}
                  className="h-full w-full object-cover object-center"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-2xl font-black text-amber-200">
                  {champion.name.slice(0, 1).toUpperCase()}
                </div>
              )}
            </div>
            <div className="mt-2 text-sm font-black text-white">{champion.name}</div>
            <div className="font-mono text-[10.5px] text-purple-200/75">ID: {champion.uid}</div>
            <div className="mt-1.5 rounded-full border border-amber-300/40 bg-amber-500/15 px-3 py-0.5 font-mono-tabular text-xs font-black text-amber-200">
              {formatCompactNumber(champion.points)} PTS
            </div>
          </div>
        )}

        {/* Multiplayer Top-3 Gold / Silver / Bronze Contributors */}
        {format === 'multiplayer' && top3.length > 0 && (
          <div className="mt-4 space-y-2 text-left">
            <p className="text-center text-[10px] font-black uppercase tracking-wider text-purple-200/75">
              Top Contributors
            </p>
            {top3.map((c, idx) => {
              const style = rankBadges[idx] || rankBadges[2];
              return (
                <div
                  key={c.uid}
                  className={`flex items-center gap-2.5 rounded-xl border px-2.5 py-2 ${style.border} ${style.bg}`}
                >
                  <span className={`w-7 shrink-0 text-center text-[11px] font-black ${style.text}`}>
                    {style.label}
                  </span>
                  <div className="h-9 w-9 aspect-square shrink-0 overflow-hidden rounded-full border border-white/30 bg-black/40">
                    {c.photoUrl ? (
                      <img
                        src={c.photoUrl}
                        alt={c.name}
                        className="h-full w-full object-cover object-center"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs font-black">
                        {c.name.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-extrabold text-white">{c.name}</div>
                    <div className="font-mono text-[10px] text-white/65">ID: {c.uid}</div>
                  </div>
                  <span className={`font-mono-tabular text-xs font-black ${style.text}`}>
                    {formatCompactNumber(c.points)}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-2xl bg-gradient-to-r from-amber-400 to-amber-500 py-2.5 text-xs font-black text-slate-950 shadow hover:brightness-105"
        >
          Continue
        </button>
      </div>
    </div>
  );
};
