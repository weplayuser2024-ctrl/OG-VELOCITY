import React, { useMemo, useState } from 'react';
import { CalendarDays, Check, Crown, Gift, Loader2, Lock, X } from 'lucide-react';
import { ZayroCoinArt } from '../graphics/SpriteArtwork';
import { resolveAssetUrl } from '../utils/assetUrl';
import type { DailyLoginDayConfig, DailyLoginStatus } from '../types';

interface DailyLoginRewardModalProps {
  open: boolean;
  status: DailyLoginStatus | null;
  onClose: () => void;
  onClaim: () => Promise<void>;
  claiming?: boolean;
  previewMode?: boolean;
}

function formatCompactCoins(amount: number): string {
  const n = Math.max(0, Math.floor(Number(amount || 0)));
  if (n >= 1_000_000) {
    const val = n / 1_000_000;
    return `${Number.isInteger(val) ? val : Number(val.toFixed(1))}M`;
  }
  if (n >= 1_000) {
    const val = n / 1_000;
    return `${Number.isInteger(val) ? val : Number(val.toFixed(1))}K`;
  }
  return n.toLocaleString();
}

function getDayCardLabel(day: DailyLoginDayConfig): string {
  if (day.label && day.label.trim()) return day.label.trim();
  const coinText = day.coins > 0 ? formatCompactCoins(day.coins) : '';
  const hasItems = Array.isArray(day.rewards) && day.rewards.length > 0;
  if (coinText && hasItems) return `${coinText} + Gift`;
  if (hasItems) return day.rewards[0]?.name || 'Gift';
  return coinText || '0';
}

export const DailyLoginRewardModal: React.FC<DailyLoginRewardModalProps> = ({
  open,
  status,
  onClose,
  onClaim,
  claiming = false,
  previewMode = false,
}) => {
  const [claimError, setClaimError] = useState<string | null>(null);

  const days = useMemo(() => {
    const list = status?.days && status.days.length === 7 ? status.days : [];
    return [...list].sort((a, b) => a.day - b.day);
  }, [status?.days]);

  const topRow = useMemo(() => days.slice(0, 4), [days]);
  const day5 = days[4];
  const day6 = days[5];
  const day7 = days[6];

  const claimedSet = useMemo(() => new Set(status?.claimedDays || []), [status?.claimedDays]);
  const currentDay = Math.max(1, Math.min(7, Number(status?.currentDay || 1)));
  const canClaim = Boolean(previewMode ? false : status?.canClaimToday && !status?.alreadyClaimedToday);
  const alreadyClaimedToday = Boolean(status?.alreadyClaimedToday && !previewMode);

  if (!open || !status || days.length < 7) return null;

  const handleClaimClick = async () => {
    if (!canClaim || claiming) return;
    setClaimError(null);
    try {
      await onClaim();
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : 'Unable to claim reward. Please try again.');
    }
  };

  const renderRewardArtwork = (day: DailyLoginDayConfig, isDay7 = false) => {
    const customDayImg = day.imageUrl ? resolveAssetUrl(day.imageUrl) : null;
    const firstItem = day.rewards?.[0] || null;
    const firstItemImg = firstItem?.imageUrl ? resolveAssetUrl(firstItem.imageUrl) : null;

    if (isDay7) {
      return (
        <div className="flex items-center justify-center gap-1.5">
          {customDayImg ? (
            <img
              src={customDayImg}
              alt={`Day ${day.day} reward`}
              className="h-8 w-8 rounded-md object-contain"
            />
          ) : (
            <ZayroCoinArt size={30} />
          )}
          {firstItem && (
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-300/45 bg-amber-400/10">
              {firstItemImg ? (
                <img src={firstItemImg} alt={firstItem.name} className="h-6 w-6 rounded object-contain" />
              ) : (
                <Gift className="h-4.5 w-4.5 text-amber-300" />
              )}
            </div>
          )}
        </div>
      );
    }

    if (customDayImg) {
      return (
        <img
          src={customDayImg}
          alt={`Day ${day.day} reward`}
          className="h-7 w-7 rounded-md object-contain"
        />
      );
    }
    if (day.coins <= 0 && firstItem) {
      return firstItemImg ? (
        <img src={firstItemImg} alt={firstItem.name} className="h-7 w-7 rounded-md object-contain" />
      ) : (
        <Gift className="h-6 w-6 text-amber-300" />
      );
    }
    return <ZayroCoinArt size={26} />;
  };

  const renderDayCard = (day: DailyLoginDayConfig, isWide = false) => {
    const isClaimed = claimedSet.has(day.day);
    const isCurrent = day.day === currentDay && !isClaimed && !alreadyClaimedToday;
    const isTodayDone = day.day === currentDay && isClaimed;
    const isLocked = !isClaimed && !isCurrent;

    return (
      <div
        key={day.day}
        className={`relative flex flex-col items-center justify-between rounded-xl border px-1.5 py-2 text-center transition ${
          isWide ? 'col-span-2 min-h-[78px] px-2.5 py-2' : 'min-h-[78px]'
        } ${
          isCurrent
            ? 'border-amber-300/90 bg-gradient-to-b from-[#4B2B1D] via-[#3A213F] to-[#261636] ring-1 ring-amber-300/45'
            : isClaimed
              ? 'border-emerald-400/50 bg-[#1F1533]'
              : isWide
                ? 'border-amber-400/35 bg-gradient-to-b from-[#2E1E4A] to-[#1D1233]'
                : 'border-purple-300/20 bg-[#1D1333]/90'
        }`}
      >
        <div className="flex w-full items-center justify-center gap-1">
          <span
            className={`text-[10px] font-bold tracking-wide ${
              isCurrent ? 'text-amber-200' : isClaimed ? 'text-emerald-300' : 'text-purple-200/85'
            }`}
          >
            Day {day.day}
          </span>
        </div>

        {/* Status badge top-right */}
        {isClaimed ? (
          <span
            aria-label="Claimed"
            className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white"
          >
            <Check className="h-2.5 w-2.5 stroke-[3]" />
          </span>
        ) : isLocked ? (
          <span
            aria-label="Locked"
            className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-black/45 text-purple-200/70"
          >
            <Lock className="h-2 w-2" />
          </span>
        ) : null}

        <div className={`my-0.5 flex items-center justify-center ${isLocked ? 'opacity-65' : ''}`}>
          {renderRewardArtwork(day, isWide)}
        </div>

        <div className="w-full">
          <p
            className={`truncate font-mono-tabular text-[10.5px] font-black leading-tight ${
              isCurrent
                ? 'text-amber-200'
                : isTodayDone
                  ? 'text-emerald-200'
                  : isWide
                    ? 'text-amber-200'
                    : 'text-white/90'
            }`}
          >
            {getDayCardLabel(day)}
          </p>
          {isWide && day.rewards && day.rewards.length > 0 && (
            <p className="mt-0.5 truncate text-[9px] font-semibold text-amber-200/80">
              {day.rewards.map((r) => `${r.quantity && r.quantity > 1 ? `${r.quantity}× ` : ''}${r.name}`).join(' · ')}
            </p>
          )}
        </div>
      </div>
    );
  };

  const totalCoins = status.totalCoinsInCycle ?? days.reduce((s, d) => s + d.coins, 0);

  return (
    <div
      className="fixed inset-0 z-[160] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Daily Login Reward"
    >
      <div className="relative w-full max-w-[336px] overflow-hidden rounded-2xl border border-amber-400/50 bg-gradient-to-b from-[#2E164E] via-[#21103A] to-[#160B28] shadow-2xl">
        {/* Compact brand bar */}
        <div className="flex items-center justify-between border-b border-amber-400/20 px-3 py-2">
          <div className="flex items-center gap-1.5">
            <Crown className="h-4 w-4 text-amber-400" />
            <span className="font-display text-xs font-black tracking-[0.12em] text-amber-300">
              OG VELOCITY
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Daily Login Reward"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-white/5 text-purple-100 transition hover:bg-white/15"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Compact Title header */}
        <div className="px-3 pb-2 pt-2.5">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-amber-300/35 bg-amber-400/10 text-amber-300">
              <CalendarDays className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-black leading-tight text-amber-200">
                Daily Login Reward
              </h2>
              <p className="text-[10.5px] leading-tight text-purple-200/80">
                Day 7 includes a special bonus gift!
              </p>
            </div>
          </div>

          {previewMode && (
            <div className="mt-2 rounded-lg border border-amber-300/35 bg-amber-500/10 px-2.5 py-1 text-center text-[10px] font-bold text-amber-200">
              Preview — Cycle Total: {totalCoins.toLocaleString()} OG Coins
            </div>
          )}
        </div>

        {/* 7-Day Reward Grid: Compact 4-col */}
        <div className="space-y-1.5 px-3">
          <div className="grid grid-cols-4 gap-1.5">{topRow.map((d) => renderDayCard(d, false))}</div>
          <div className="grid grid-cols-4 gap-1.5">
            {day5 && renderDayCard(day5, false)}
            {day6 && renderDayCard(day6, false)}
            {day7 && renderDayCard(day7, true)}
          </div>
        </div>

        {/* Compact footer + Claim button */}
        <div className="px-3 pb-3 pt-2.5">
          <div className="mb-2 flex items-center justify-between rounded-lg border border-purple-300/15 bg-black/25 px-2.5 py-1.5 text-[10.5px]">
            <span className="font-semibold text-purple-200/80">7-Day Total</span>
            <span className="inline-flex items-center gap-1 font-mono-tabular font-black text-amber-300">
              <ZayroCoinArt size={12} />
              {totalCoins.toLocaleString()}
              {day7?.rewards?.length ? ' + Gift' : ''}
            </span>
          </div>

          {claimError && (
            <p className="mb-1.5 rounded-lg border border-rose-400/40 bg-rose-500/15 px-2.5 py-1 text-center text-[10px] font-semibold text-rose-200">
              {claimError}
            </p>
          )}

          {canClaim ? (
            <button
              type="button"
              onClick={() => void handleClaimClick()}
              disabled={claiming}
              className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-amber-200/60 bg-gradient-to-b from-amber-300 to-amber-500 px-3 text-sm font-black text-[#26113E] shadow transition hover:brightness-105 active:scale-[0.99] disabled:opacity-60"
            >
              {claiming ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Claiming...</span>
                </>
              ) : (
                <span>Claim</span>
              )}
            </button>
          ) : alreadyClaimedToday ? (
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3 text-xs font-black text-emerald-200"
            >
              <Check className="h-3.5 w-3.5 stroke-[3]" />
              <span>Claimed Today</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[36px] w-full items-center justify-center rounded-xl border border-amber-300/35 bg-amber-400/15 px-3 text-xs font-black text-amber-200"
            >
              Close Preview
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
