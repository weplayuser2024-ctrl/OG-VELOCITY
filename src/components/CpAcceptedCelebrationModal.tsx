import React, { useEffect } from 'react';
import { Gem, Heart, Sparkles } from 'lucide-react';

export interface CpAcceptedCelebrationData {
  relationshipId?: string | null;
  partnerName: string;
  selfName?: string;
  ringName: string;
  ringNumber?: number;
  ringImageUrl?: string | null;
}

interface CpAcceptedCelebrationModalProps {
  celebration: CpAcceptedCelebrationData | null;
  onEnterSoulRealm: () => void;
  onClose: () => void;
}

export const CpAcceptedCelebrationModal: React.FC<CpAcceptedCelebrationModalProps> = ({
  celebration,
  onEnterSoulRealm,
  onClose,
}) => {
  useEffect(() => {
    if (!celebration) return;
    const timer = window.setTimeout(() => {
      onEnterSoulRealm();
    }, 4800);
    return () => window.clearTimeout(timer);
  }, [celebration, onEnterSoulRealm]);

  if (!celebration) return null;

  return (
    <div
      className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-950/85 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="CP Couple Celebration"
    >
      <div className="relative w-full max-w-sm overflow-hidden rounded-3xl border border-pink-400/50 bg-gradient-to-b from-[#2b1046] via-[#1c1038] to-[#0f162c] p-6 text-center text-white shadow-2xl shadow-pink-600/40">
        <div className="pointer-events-none absolute -top-14 left-1/2 h-44 w-44 -translate-x-1/2 rounded-full bg-pink-500/30 blur-3xl" />

        {/* Luminous Ring Activation Emblem */}
        <div className="relative mx-auto mb-4 flex h-28 w-28 items-center justify-center">
          <div className="absolute inset-0 animate-ping rounded-full border-2 border-pink-400/40" />
          <div
            className="absolute inset-2 animate-spin rounded-full border-2 border-dashed border-amber-300/60"
            style={{ animationDuration: '9s' }}
          />
          <div className="relative flex h-20 w-20 items-center justify-center rounded-full border-2 border-pink-300 bg-gradient-to-br from-pink-500/30 to-amber-400/20 shadow-xl shadow-pink-500/40">
            {celebration.ringImageUrl ? (
              <img
                src={celebration.ringImageUrl}
                alt={celebration.ringName}
                className="h-14 w-14 object-contain drop-shadow-lg"
              />
            ) : (
              <Gem className="h-10 w-10 text-amber-300" />
            )}
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-500/15 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-amber-200">
          <Sparkles className="h-3 w-3" />
          <span>Ring Activated &amp; Equipped</span>
        </div>

        <h2 className="mt-3 text-xl font-black tracking-tight text-white">
          CONGRATULATIONS! YOU ARE NOW CP COUPLES!
        </h2>

        <p className="mt-2 text-xs leading-relaxed text-pink-100/85">
          {celebration.selfName ? `${celebration.selfName} & ` : ''}
          <strong className="text-pink-300">{celebration.partnerName}</strong> are now officially bonded with{' '}
          <strong className="text-amber-300">{celebration.ringName}</strong>!
        </p>

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={onEnterSoulRealm}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-pink-500 via-rose-500 to-amber-500 px-5 py-3 text-sm font-black text-white shadow-lg shadow-pink-500/35 hover:brightness-110"
          >
            <Heart className="h-4 w-4 fill-current" />
            <span>Enter CP Soul-Realm</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] text-xs font-semibold text-slate-400 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
};
