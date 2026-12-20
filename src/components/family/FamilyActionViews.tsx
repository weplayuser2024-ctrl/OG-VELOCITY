import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  Crown,
  Gift,
  HelpCircle,
  Minus,
  Plus,
  Send,
  Shield,
  Smile,
  Sparkles,
  Swords,
  Ticket,
  X,
} from 'lucide-react';
import type { VirtualGift } from '../../types';
import { apiFetch } from '../../utils/apiClient';
import { formatCompactNumber } from '../../utils/numberFormat';
import {
  DEFAULT_FAMILY_EMBLEM,
  DONATION_CHEST_SRC,
  GACHA_CRYSTAL_SRC,
  OG_COIN_SRC,
  THIEF_BANNER_SRC,
  getRoleMeta,
  type FamilyGachaItemCfg,
  type FamilyMemberRow,
  type FamilyMembership,
  type FamilyMessageRow,
  type FamilyPublicConfig,
  type FamilySummary,
} from './familyTypes';

const QUICK_EMOJIS = ['🔥', '👑', '💜', '🎉', '👏', '😂', '❤️', '🛡️', '⚔️', '✨', '🙌', '🥳'];

interface CommonProps {
  onBack: () => void;
  onRefresh: () => Promise<void>;
  onRefreshAccount?: () => void;
  flash: (msg: string) => void;
}

/* =========================== FAMILY GACHA =========================== */
export const FamilyGachaView: React.FC<
  CommonProps & {
    coins: number;
    membership: FamilyMembership;
    config: FamilyPublicConfig;
    freeSpinsRemaining: number;
  }
> = ({ onBack, onRefresh, onRefreshAccount, flash, coins, membership, config, freeSpinsRemaining }) => {
  const [spinning, setSpinning] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [lastRewards, setLastRewards] = useState<FamilyGachaItemCfg[] | null>(null);

  const handleSpin = async (count: 1 | 10, useCoins = false) => {
    if (spinning) return;
    setSpinning(true);
    setLastRewards(null);
    try {
      const resp = await apiFetch('/api/family/gacha', {
        method: 'POST',
        body: JSON.stringify({ count, useCoins }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        rewards?: FamilyGachaItemCfg[];
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        flash(data.error || 'Unable to spin Gacha.');
        return;
      }
      window.setTimeout(() => {
        setLastRewards(data.rewards || []);
        setSpinning(false);
        void onRefresh();
        onRefreshAccount?.();
      }, 650);
    } catch {
      setSpinning(false);
      flash('Network error during Gacha spin.');
    }
  };

  const canFree = freeSpinsRemaining > 0;
  const needCards1 = config.gachaSpinCardCost;
  const needCards10 = config.gachaSpinCardCost * 10;

  return (
    <div className="space-y-3 rounded-2xl border border-white/10 bg-[#0D111D] p-3.5 text-white">
      {/* Header */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#171B29] text-slate-200 hover:bg-white/10"
        >
          <ChevronLeft className="h-4.5 w-4.5" />
        </button>
        <div className="text-center">
          <div className="font-display text-sm font-bold tracking-wide text-white">Family Gacha</div>
        </div>
        <button
          type="button"
          onClick={() => setShowHelp(true)}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#171B29] text-slate-300 hover:text-white"
        >
          <HelpCircle className="h-4 w-4" />
        </button>
      </div>

      {/* Balances */}
      <div className="grid grid-cols-2 gap-2">
        <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#171B29] px-3 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <img src={OG_COIN_SRC} alt="OG Coin" className="h-5 w-5 shrink-0 object-contain" />
            <span className="truncate font-mono text-xs font-bold tabular-nums text-amber-300">
              {coins.toLocaleString()}
            </span>
          </div>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#171B29] px-3 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <Ticket className="h-4 w-4 shrink-0 text-violet-300" />
            <span className="truncate font-mono text-xs font-bold tabular-nums text-white">
              Cards: {membership.gachaCards}
            </span>
          </div>
        </div>
      </div>

      {/* Compact Purple & Gold Gacha Machine */}
      <div className="relative overflow-hidden rounded-2xl border border-violet-500/25 bg-[#171B29] px-4 py-5 text-center">
        <div className="mx-auto flex h-44 w-44 items-center justify-center rounded-full border border-amber-400/25 bg-[#0D111D]">
          <img
            src={GACHA_CRYSTAL_SRC}
            alt="Family Gacha Machine"
            className={`h-36 w-36 object-contain transition-transform duration-500 ${
              spinning ? 'scale-110 rotate-12' : ''
            }`}
          />
        </div>
        <div className="mt-2 text-[11px] font-medium text-slate-300">
          {canFree
            ? `${freeSpinsRemaining} Free Daily Spin available`
            : `1 Card or ${formatCompactNumber(config.gachaCardCostCoins)} OG Coins per spin`}
        </div>
        <div className="mt-0.5 text-[10.5px] text-slate-400">
          Unlimited Barrier ({membership.stealAttempts} Steal Attempts in bag)
        </div>
      </div>

      {/* Spin Buttons */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={spinning}
          onClick={() => void handleSpin(1, !canFree && membership.gachaCards < needCards1)}
          className="flex min-h-[48px] flex-col items-center justify-center rounded-xl border border-violet-400/35 bg-violet-600 px-3 py-2 text-white transition hover:bg-violet-500 disabled:opacity-50"
        >
          <span className="text-xs font-bold">{spinning ? 'Spinning...' : 'Spin x1'}</span>
          <span className="text-[10px] text-violet-100">
            {canFree
              ? 'Free Today'
              : membership.gachaCards >= needCards1
                ? `${needCards1} Card`
                : `${formatCompactNumber(config.gachaCardCostCoins)} Coins`}
          </span>
        </button>
        <button
          type="button"
          disabled={spinning}
          onClick={() => void handleSpin(10, membership.gachaCards < needCards10)}
          className="flex min-h-[48px] flex-col items-center justify-center rounded-xl border border-amber-300/40 bg-amber-500 px-3 py-2 text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
        >
          <span className="text-xs font-extrabold">{spinning ? 'Spinning...' : 'Spin x10'}</span>
          <span className="text-[10px] font-semibold text-slate-900">
            {membership.gachaCards >= needCards10
              ? `${needCards10} Cards`
              : `${formatCompactNumber(config.gachaCardCostCoins * 10)} Coins`}
          </span>
        </button>
      </div>

      {/* Grand Rewards & Real Probabilities */}
      <div className="rounded-2xl border border-white/10 bg-[#171B29] p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-bold text-amber-300">Grand Rewards &amp; Odds</span>
          <span className="text-[10px] text-slate-400">Verified Server Odds</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {config.gachaPool.map((item) => (
            <div
              key={item.id}
              className="flex flex-col items-center rounded-xl border border-white/5 bg-[#0D111D] p-2 text-center"
            >
              <div
                className="mb-1 flex h-8 w-8 items-center justify-center rounded-lg"
                style={{ backgroundColor: `${item.color}20`, color: item.color }}
              >
                {item.type === 'barrier' ? (
                  <Shield className="h-4 w-4" />
                ) : item.type === 'steal' ? (
                  <Swords className="h-4 w-4" />
                ) : item.type === 'coins' || item.type === 'fund' ? (
                  <img src={OG_COIN_SRC} alt="" className="h-4.5 w-4.5 object-contain" />
                ) : item.type === 'gift' ? (
                  <Gift className="h-4 w-4" />
                ) : (
                  <Crown className="h-4 w-4" />
                )}
              </div>
              <div className="line-clamp-1 text-[10.5px] font-semibold text-white">{item.name}</div>
              <div className="mt-0.5 font-mono text-[10px] tabular-nums text-amber-300">
                {item.probabilityPercent}%
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Result Modal */}
      {lastRewards && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-amber-400/30 bg-[#171B29] p-4 text-center">
            <h3 className="font-display text-base font-bold text-amber-300">Rewards Received</h3>
            <div className="my-3 grid max-h-60 grid-cols-2 gap-2 overflow-y-auto">
              {lastRewards.map((r, i) => (
                <div key={`${r.id}-${i}`} className="rounded-xl border border-white/10 bg-[#0D111D] p-2.5 text-xs">
                  <div className="font-bold text-white">{r.name}</div>
                  <div className="mt-0.5 text-[10px] text-slate-400">
                    {r.rarity} · ×{formatCompactNumber(r.amount)}
                  </div>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setLastRewards(null)}
              className="w-full rounded-xl bg-amber-500 py-2.5 text-xs font-extrabold text-slate-950"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Help Modal */}
      {showHelp && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#171B29] p-4 text-xs text-slate-200">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-display text-sm font-bold text-white">Gacha Rules</span>
              <button type="button" onClick={() => setShowHelp(false)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="space-y-1.5 text-[11.5px] leading-relaxed text-slate-300">
              <li>Every member gets {config.dailyFreeSpins} free spin per day (resets 00:00 IST).</li>
              <li>Extra spins consume {config.gachaSpinCardCost} Gacha Card or {config.gachaCardCostCoins.toLocaleString()} OG Coins.</li>
              <li>Barrier shields and Steal Attempts stack without an inventory cap.</li>
              <li>All probabilities shown are applied directly on the backend server.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};

/* =========================== FAMILY DONATION =========================== */
export const FamilyDonationView: React.FC<
  CommonProps & {
    coins: number;
    family: FamilySummary;
    config: FamilyPublicConfig;
  }
> = ({ onBack, onRefresh, onRefreshAccount, flash, coins, family, config }) => {
  const presets = config.donationPresets?.length
    ? config.donationPresets
    : [10_000, 50_000, 100_000, 500_000, 1_000_000, 2_500_000];
  const [selected, setSelected] = useState<number>(presets[0]);
  const [busy, setBusy] = useState(false);

  const stepAmount = (dir: -1 | 1) => {
    const delta = selected >= 100_000 ? 50_000 : 10_000;
    setSelected((prev) => Math.max(10_000, prev + dir * delta));
  };

  const handleDonate = async () => {
    if (busy || coins < selected) {
      if (coins < selected) flash('Insufficient OG Coins balance.');
      return;
    }
    setBusy(true);
    try {
      const resp = await apiFetch('/api/family/donate', {
        method: 'POST',
        body: JSON.stringify({
          coins: selected,
          idempotencyKey: `fdon-${family.id}-${selected}-${Math.floor(Date.now() / 1500)}`,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; activityAdded?: number; error?: string };
      if (!resp.ok || !data.ok) {
        flash(data.error || 'Donation failed.');
        return;
      }
      flash(`Donated ${selected.toLocaleString()} coins (+${formatCompactNumber(data.activityAdded || 0)} Activity)`);
      await onRefresh();
      onRefreshAccount?.();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-white/10 bg-[#0D111D] p-3.5 text-white">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#171B29] text-slate-200"
        >
          <ChevronLeft className="h-4.5 w-4.5" />
        </button>
        <div className="font-display text-sm font-bold text-white">Family Donation</div>
        <div className="w-9" />
      </div>

      {/* Total Family Fund Hero */}
      <div className="rounded-2xl border border-amber-400/20 bg-[#171B29] p-4 text-center">
        <div className="text-[11px] font-medium text-slate-400">Total Family Fund</div>
        <div className="mt-1 flex items-center justify-center gap-2">
          <img src={OG_COIN_SRC} alt="OG Coin" className="h-6 w-6 object-contain" />
          <span className="font-mono text-2xl font-extrabold tabular-nums text-amber-300">
            {Number(family.treasuryFunds || 0).toLocaleString()}
          </span>
        </div>
        <img
          src={DONATION_CHEST_SRC}
          alt="Family Treasury Chest"
          className="mx-auto mt-2 h-28 w-28 object-contain"
        />
        <div className="mt-1 text-[11px] text-slate-400">
          Your Balance: <span className="font-mono text-white">{coins.toLocaleString()}</span>
        </div>
      </div>

      {/* 6 Presets */}
      <div className="grid grid-cols-3 gap-2">
        {presets.slice(0, 6).map((amt) => {
          const active = selected === amt;
          return (
            <button
              key={amt}
              type="button"
              onClick={() => setSelected(amt)}
              className={`flex min-h-[56px] flex-col items-center justify-center rounded-xl border px-2 py-2 transition ${
                active
                  ? 'border-violet-400 bg-violet-600/25 text-white'
                  : 'border-white/10 bg-[#171B29] text-slate-300 hover:border-white/25'
              }`}
            >
              <img src={OG_COIN_SRC} alt="" className="mb-1 h-4 w-4 object-contain" />
              <span className="font-mono text-[11px] font-bold tabular-nums">{amt.toLocaleString()}</span>
            </button>
          );
        })}
      </div>

      {/* - / Amount / + Stepper */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#171B29] p-2">
        <button
          type="button"
          onClick={() => stepAmount(-1)}
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[#0D111D] text-white"
        >
          <Minus className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-1.5 font-mono text-sm font-bold tabular-nums text-amber-300">
          <img src={OG_COIN_SRC} alt="" className="h-4.5 w-4.5 object-contain" />
          <span>{selected.toLocaleString()}</span>
        </div>
        <button
          type="button"
          onClick={() => stepAmount(1)}
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[#0D111D] text-white"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      <button
        type="button"
        disabled={busy || coins < selected}
        onClick={() => void handleDonate()}
        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 text-sm font-extrabold text-slate-950 transition hover:bg-amber-400 disabled:opacity-45"
      >
        <Crown className="h-4 w-4" />
        <span>{busy ? 'Donating...' : coins < selected ? 'Insufficient Balance' : 'Donate'}</span>
      </button>
    </div>
  );
};

/* =========================== FAMILY STEAL =========================== */
export const FamilyStealView: React.FC<
  CommonProps & {
    family: FamilySummary;
    membership: FamilyMembership;
    config: FamilyPublicConfig;
  }
> = ({ onBack, onRefresh, onRefreshAccount, flash, family, membership, config }) => {
  const [opponents, setOpponents] = useState<FamilySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [perTap, setPerTap] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [buying, setBuying] = useState(false);

  const loadOpponents = async () => {
    setLoading(true);
    try {
      const resp = await apiFetch('/api/family/list?excludeMine=1');
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; families?: FamilySummary[] };
      if (resp.ok && data.ok) setOpponents(data.families || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOpponents();
  }, []);

  const handleBuyAttempt = async () => {
    if (buying) return;
    setBuying(true);
    try {
      const resp = await apiFetch('/api/family/steal/buy', {
        method: 'POST',
        body: JSON.stringify({ count: 1 }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        flash(data.error || 'Could not add Steal attempt.');
        return;
      }
      flash('+1 Steal Attempt added (10K Coins).');
      await onRefresh();
      onRefreshAccount?.();
    } finally {
      setBuying(false);
    }
  };

  const handleSteal = async (target: FamilySummary) => {
    if (!family.allowStealAccess) {
      flash('Steal access is disabled in Family Manage settings.');
      return;
    }
    setBusyId(target.id);
    try {
      const resp = await apiFetch('/api/family/steal', {
        method: 'POST',
        body: JSON.stringify({ targetFamilyId: target.id, attempts: perTap }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; message?: string; error?: string };
      if (!resp.ok || !data.ok) {
        flash(data.error || 'Steal failed.');
        return;
      }
      flash(data.message || 'Attack completed.');
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const stealDisabled = family.allowStealAccess === false;

  return (
    <div className="space-y-3 rounded-2xl border border-white/10 bg-[#0D111D] p-3.5 text-white">
      {/* Banner Header */}
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#171B29]">
        <img
          src={THIEF_BANNER_SRC}
          alt="Family Steal"
          className="h-32 w-full object-cover object-left"
        />
        <div className="absolute inset-0 bg-gradient-to-l from-[#0D111D]/90 via-[#0D111D]/45 to-transparent" />
        <button
          type="button"
          onClick={onBack}
          className="absolute top-3 left-3 flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-black/45 text-white"
        >
          <ChevronLeft className="h-4.5 w-4.5" />
        </button>
        <div className="absolute right-4 bottom-4 text-right">
          <div className="font-display text-xl font-bold text-white">Steal</div>
          <div className="text-[11px] text-slate-300">Break barriers to raid Family Fund</div>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#171B29] px-3 py-2.5">
        <div className="flex items-center gap-2 text-xs">
          <Swords className="h-4 w-4 text-violet-300" />
          <span className="text-slate-400">Attempts:</span>
          <span className="font-mono font-bold tabular-nums text-white">{membership.stealAttempts}</span>
          <button
            type="button"
            disabled={buying}
            onClick={() => void handleBuyAttempt()}
            className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-500 text-slate-950 hover:bg-amber-400"
            title="Buy +1 Steal Attempt (10K coins)"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-slate-400">Per tap:</span>
          <select
            value={perTap}
            onChange={(e) => setPerTap(Number(e.target.value))}
            className="rounded-lg border border-white/10 bg-[#0D111D] px-2 py-1 font-mono text-xs text-white"
          >
            {Array.from({ length: Math.min(5, config.stealMaxAttemptsPerTap || 5) }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n} Steal{n > 1 ? 's' : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {stealDisabled && (
        <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          Access to Steal is currently OFF in your Family Manage settings.
        </div>
      )}

      {/* Opponent List (Strictly NO Barrier Count or Fund exposed!) */}
      <div className="space-y-2">
        {loading ? (
          <div className="py-8 text-center text-xs text-slate-400">Loading opponent families...</div>
        ) : opponents.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#171B29] py-8 text-center text-xs text-slate-400">
            No opponent families available yet.
          </div>
        ) : (
          opponents.map((op) => (
            <div
              key={op.id}
              className="flex items-center justify-between gap-2.5 rounded-xl border border-white/10 bg-[#171B29] px-3 py-2.5"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <img
                  src={op.logoUrl || DEFAULT_FAMILY_EMBLEM}
                  alt={op.name}
                  className="h-10 w-10 aspect-square shrink-0 rounded-full border border-white/15 object-cover"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-bold text-white">{op.name}</span>
                    <span className="text-[10px] font-semibold text-violet-300">Lv.{op.level}</span>
                  </div>
                  <div className="truncate text-[10.5px] text-slate-400">
                    Leader: {op.leaderName || 'Leader'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={stealDisabled || busyId === op.id || membership.stealAttempts < perTap}
                onClick={() => void handleSteal(op)}
                className="min-h-[38px] shrink-0 rounded-xl bg-violet-600 px-4 text-xs font-bold text-white transition hover:bg-violet-500 disabled:opacity-40"
              >
                {busyId === op.id ? '...' : 'Steal'}
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

/* =========================== FAMILY CHAT =========================== */
export const FamilyChatView: React.FC<
  CommonProps & {
    family: FamilySummary;
    members: FamilyMemberRow[];
    gifts: VirtualGift[];
    currentUserUid?: string;
    onInspectUser?: (uid: string) => void;
  }
> = ({ onBack, onRefresh, onRefreshAccount, flash, family, members, gifts, currentUserUid, onInspectUser }) => {
  const [messages, setMessages] = useState<FamilyMessageRow[]>([]);
  const [text, setText] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [showGift, setShowGift] = useState(false);
  const [targetUid, setTargetUid] = useState<string>(members[0]?.userUid || currentUserUid || '');
  const [sending, setSending] = useState(false);

  const loadChat = async () => {
    const resp = await apiFetch('/api/family/messages');
    const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; messages?: FamilyMessageRow[] };
    if (resp.ok && data.ok) setMessages((data.messages || []).slice().reverse());
  };

  useEffect(() => {
    void loadChat();
    const id = window.setInterval(() => void loadChat(), 8000);
    return () => window.clearInterval(id);
  }, []);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    const body = text.trim();
    setText('');
    try {
      const resp = await apiFetch('/api/family/messages', {
        method: 'POST',
        body: JSON.stringify({ body }),
      });
      if (!resp.ok) {
        const d = (await resp.json().catch(() => ({}))) as { error?: string };
        flash(d.error || 'Message failed.');
        return;
      }
      await loadChat();
    } finally {
      setSending(false);
    }
  };

  const handleSendGift = async (giftId: string) => {
    setSending(true);
    try {
      const resp = await apiFetch('/api/family/chat/gift', {
        method: 'POST',
        body: JSON.stringify({ receiverUid: targetUid || currentUserUid, giftId, quantity: 1 }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        flash(data.error || 'Gift failed.');
        return;
      }
      setShowGift(false);
      flash('Gift sent in Family Chat!');
      await loadChat();
      await onRefresh();
      onRefreshAccount?.();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-[520px] flex-col rounded-2xl border border-white/10 bg-[#0D111D] text-white">
      <div className="flex items-center justify-between border-b border-white/10 bg-[#171B29] px-3 py-2.5 rounded-t-2xl">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0D111D] text-slate-200"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-white">{family.name} Chat</div>
            <div className="truncate text-[10px] text-slate-400">Private · {members.length} members</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowGift((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-[11px] font-bold text-slate-950"
        >
          <Gift className="h-3.5 w-3.5" />
          <span>Gift</span>
        </button>
      </div>

      {family.announcement && (
        <div className="border-b border-white/10 bg-[#171B29]/70 px-3 py-1.5 text-[10.5px] text-amber-200/90 truncate">
          Announcement: {family.announcement}
        </div>
      )}

      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
        {messages.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">Start chatting with your Family!</div>
        ) : (
          messages.map((m) => {
            if (m.kind === 'system') {
              return (
                <div key={m.id} className="text-center text-[10.5px] text-slate-400">
                  {m.body}
                </div>
              );
            }
            const roleMeta = getRoleMeta(m.senderRole);
            return (
              <div key={m.id} className="flex items-start gap-2">
                <button
                  type="button"
                  onClick={() => onInspectUser?.(m.senderUid)}
                  className="h-8 w-8 aspect-square shrink-0 overflow-hidden rounded-full border border-white/15 bg-[#171B29]"
                >
                  {m.senderAvatar ? (
                    <img src={m.senderAvatar} alt="" className="h-full w-full object-cover object-center" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[10px] font-bold">
                      {m.senderName.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                </button>
                <div className="min-w-0 flex-1 rounded-xl border border-white/5 bg-[#171B29] px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`truncate text-[11px] font-bold ${roleMeta.colorClass}`}>
                      {m.senderName} <span className="text-[9.5px] opacity-75">· {roleMeta.label}</span>
                    </span>
                    <span className="font-mono text-[9.5px] text-slate-500">
                      {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  {m.kind === 'gift' && m.giftData ? (
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <div className="text-xs text-amber-200">
                        Sent <span className="font-bold">{m.giftData.giftName}</span> ×{m.giftData.quantity} to {m.giftData.receiverName}
                        <div className="text-[10px] text-slate-400">
                          Charm +{m.giftData.charmReward.toLocaleString()}
                        </div>
                      </div>
                      <img src={m.giftData.giftIcon} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" />
                    </div>
                  ) : (
                    <div className="mt-0.5 break-words text-xs text-slate-100">{m.body}</div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {showEmoji && (
        <div className="flex flex-wrap gap-1.5 border-t border-white/10 bg-[#171B29] px-3 py-2">
          {QUICK_EMOJIS.map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => setText((prev) => `${prev}${em}`)}
              className="rounded-lg bg-[#0D111D] px-2 py-1 text-sm hover:bg-white/10"
            >
              {em}
            </button>
          ))}
        </div>
      )}

      {showGift && (
        <div className="space-y-2 border-t border-white/10 bg-[#171B29] p-3">
          <div className="flex items-center justify-between gap-2">
            <select
              value={targetUid}
              onChange={(e) => setTargetUid(e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#0D111D] px-2 py-1.5 text-xs text-white"
            >
              {members.map((mem) => (
                <option key={mem.userUid} value={mem.userUid}>
                  Send to: {mem.displayName || mem.publicId || 'Member'}
                </option>
              ))}
            </select>
            <button type="button" onClick={() => setShowGift(false)} className="text-slate-400">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid max-h-36 grid-cols-3 gap-1.5 overflow-y-auto">
            {gifts.slice(0, 12).map((g) => (
              <button
                key={g.id}
                type="button"
                disabled={sending}
                onClick={() => void handleSendGift(g.id)}
                className="flex flex-col items-center rounded-xl border border-white/10 bg-[#0D111D] p-2 text-center hover:border-amber-400/50"
              >
                {g.customArtworkUrl ? (
                  <img src={g.customArtworkUrl} alt="" className="h-7 w-7 rounded object-cover" />
                ) : (
                  <Sparkles className="h-5 w-5 text-amber-300" />
                )}
                <span className="mt-1 line-clamp-1 text-[10px] font-semibold text-white">{g.name}</span>
                <span className="font-mono text-[9.5px] text-amber-300">{formatCompactNumber(g.cost)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={(e) => void handleSend(e)} className="flex items-center gap-2 border-t border-white/10 bg-[#171B29] p-2.5 rounded-b-2xl">
        <button
          type="button"
          onClick={() => setShowEmoji((v) => !v)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0D111D] text-slate-300 hover:text-white"
        >
          <Smile className="h-4 w-4" />
        </button>
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Message family..."
          className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0D111D] px-3 py-2 text-xs text-white focus:border-violet-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !text.trim()}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white hover:bg-violet-500 disabled:opacity-45"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
};
