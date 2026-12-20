import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  Gift,
  HelpCircle,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { ZayroCoinArt } from '../graphics/SpriteArtwork';
import { resolveAssetUrl } from '../utils/assetUrl';

interface ChestGachaShowcaseProps {
  authToken?: string | null;
  mode?: 'both' | 'chests' | 'gacha';
  onRewardsUpdated?: () => void;
}

interface CatalogChest {
  id: string;
  name: string;
  description: string;
  category: string;
  coverImageUrl: string | null;
  closedImageUrl: string;
  openedImageUrl: string;
  openingAnimationUrl: string | null;
  openingAnimationStyle: string;
  rewards: Array<{
    id: string;
    rewardType: string;
    label: string;
    rarity: string;
    quantity: number;
    effectiveProbabilityPercent?: number;
    probabilityPercent: number;
    imageUrl?: string | null;
    validityDays?: number | null;
  }>;
  viewerStatus: {
    claimsCount: number;
    canClaim: boolean;
    ineligibleReason: string | null;
    nextClaimAt: string | null;
  };
}

interface CatalogGacha {
  id: string;
  name: string;
  description: string;
  coverImageUrl: string | null;
  openingAnimationUrl: string | null;
  openingAnimationStyle: string;
  costCurrency: 'coins';
  costPerSpin: number;
  multiSpinOptions: number[];
  multiSpinDiscountPercent: number;
  freeDailyAttempts: number;
  dailySpinLimit: number;
  nonWithdrawableNotice?: string;
  rewards: Array<{
    id: string;
    rewardType: string;
    name: string;
    rarity: string;
    quantity: number;
    effectiveProbabilityPercent?: number;
    probabilityPercent: number;
    imageUrl?: string | null;
    durationDays?: number | null;
    color?: string | null;
  }>;
  viewerStatus: {
    spinsUsedToday: number;
    remainingFreeToday: number;
    remainingDailyLimit: number;
    canSpin: boolean;
  };
}

interface DeliveredReward {
  rewardType: string;
  label: string;
  rarity: string;
  quantity: number;
  imageUrl?: string | null;
  validityDays?: number | null;
  nestedFromChest?: string;
}

const RARITY_BORDER: Record<string, string> = {
  common: 'border-slate-400/35 bg-slate-800/40 text-slate-200',
  rare: 'border-sky-400/45 bg-sky-900/30 text-sky-200',
  epic: 'border-purple-400/55 bg-purple-900/35 text-purple-200',
  legendary: 'border-amber-400/65 bg-amber-900/35 text-amber-200',
  mythic: 'border-rose-400/70 bg-rose-900/35 text-rose-100',
};

export const ChestGachaShowcase: React.FC<ChestGachaShowcaseProps> = ({
  authToken = null,
  mode = 'both',
  onRewardsUpdated,
}) => {
  const [loading, setLoading] = useState(false);
  const [chests, setChests] = useState<CatalogChest[]>([]);
  const [gachas, setGachas] = useState<CatalogGacha[]>([]);
  const [walletCoins, setWalletCoins] = useState(0);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Active Chest Modal
  const [activeChest, setActiveChest] = useState<CatalogChest | null>(null);
  const [chestStage, setChestStage] = useState<'closed' | 'opening' | 'opened'>('closed');
  const [chestRewardsWon, setChestRewardsWon] = useState<DeliveredReward[]>([]);
  const [chestBusy, setChestBusy] = useState(false);

  // Active Gacha Modal
  const [activeGacha, setActiveGacha] = useState<CatalogGacha | null>(null);
  const [gachaSpinning, setGachaSpinning] = useState(false);
  const [gachaRewardsWon, setGachaRewardsWon] = useState<DeliveredReward[]>([]);
  const [showOddsModal, setShowOddsModal] = useState(false);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await fetch('/api/rewards/catalog', {
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        ok?: boolean;
        chests?: CatalogChest[];
        gachas?: CatalogGacha[];
        walletCoins?: number;
      };
      if (data.ok) {
        setChests(data.chests || []);
        setGachas(data.gachas || []);
        setWalletCoins(Number(data.walletCoins || 0));
      }
    } catch {
      // non-blocking
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  const mountedRef = useRef(true);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const showFlash = (ok: boolean, text: string) => {
    if (!mountedRef.current) return;
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    setNotice({ ok, text });
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      if (mountedRef.current) setNotice(null);
    }, 3500);
  };

  const handleOpenChestClaim = async (chest: CatalogChest) => {
    if (chestBusy) return;
    setChestBusy(true);
    setChestStage('opening');
    setChestRewardsWon([]);
    try {
      const idempotencyKey = `open_${chest.id}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const resp = await fetch(`/api/rewards/chests/${encodeURIComponent(chest.id)}/claim`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ idempotencyKey }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        deliveredRewards?: DeliveredReward[];
        walletCoins?: number;
      };
      if (!resp.ok || !data.ok) {
        setChestStage('closed');
        showFlash(false, data.error || 'Could not claim chest.');
        return;
      }
      await new Promise((r) => window.setTimeout(r, 950));
      if (!mountedRef.current) return;
      setChestStage('opened');
      setChestRewardsWon(data.deliveredRewards || []);
      if (typeof data.walletCoins === 'number') setWalletCoins(data.walletCoins);
      showFlash(true, 'Chest opened! Reward delivered to your account.');
      onRewardsUpdated?.();
      void loadCatalog();
    } catch {
      if (!mountedRef.current) return;
      setChestStage('closed');
      showFlash(false, 'Network error while claiming chest.');
    } finally {
      if (mountedRef.current) setChestBusy(false);
    }
  };

  const handleSpinGacha = async (gacha: CatalogGacha, count: number) => {
    if (gachaSpinning) return;
    setGachaSpinning(true);
    setGachaRewardsWon([]);
    try {
      const idempotencyKey = `spin_${gacha.id}_${count}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const resp = await fetch(`/api/rewards/gachas/${encodeURIComponent(gacha.id)}/spin`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ count, idempotencyKey }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        rewards?: DeliveredReward[];
        walletCoins?: number;
      };
      if (!mountedRef.current) return;
      if (!resp.ok || !data.ok) {
        showFlash(false, data.error || 'Could not spin Gacha.');
        return;
      }
      await new Promise((r) => window.setTimeout(r, 900));
      if (!mountedRef.current) return;
      setGachaRewardsWon(data.rewards || []);
      if (typeof data.walletCoins === 'number') setWalletCoins(data.walletCoins);
      showFlash(true, `Won ${(data.rewards || []).length} reward(s)! Delivered instantly.`);
      onRewardsUpdated?.();
      void loadCatalog();
    } catch {
      if (mountedRef.current) showFlash(false, 'Network error while spinning Gacha.');
    } finally {
      if (mountedRef.current) setGachaSpinning(false);
    }
  };

  if (!loading && chests.length === 0 && gachas.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3">
      {notice && (
        <div
          className={`rounded-2xl border px-3.5 py-2 text-xs font-bold ${
            notice.ok
              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
              : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* TREASURE CHESTS VAULT */}
      {(mode === 'both' || mode === 'chests') && chests.length > 0 && (
        <section className="rounded-3xl border border-amber-400/35 bg-gradient-to-b from-[#160B2D]/95 via-[#0C081B]/95 to-[#070612] p-3.5 shadow-[0_0_24px_rgba(245,158,11,0.16)]">
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
                <Gift className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-display text-sm font-black tracking-wide text-amber-200">
                  Treasure Chests Vault
                </h3>
                <p className="text-[10px] text-slate-400">
                  Open exclusive chests for Frames, Rings, VIP Boosts &amp; Gold Coins
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadCatalog()}
              className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/10"
              aria-label="Refresh chests"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {chests.map((chest) => (
              <button
                key={chest.id}
                type="button"
                onClick={() => {
                  setActiveChest(chest);
                  setChestStage('closed');
                  setChestRewardsWon([]);
                }}
                className="group relative flex flex-col items-center overflow-hidden rounded-2xl border border-purple-400/35 bg-gradient-to-b from-[#1D1038] via-[#110A24] to-[#090614] p-3 text-center transition hover:scale-[1.02] hover:border-amber-300/75"
              >
                <span className="absolute top-2 right-2 rounded-md border border-amber-400/35 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-black uppercase text-amber-200">
                  {chest.category}
                </span>
                <img
                  src={resolveAssetUrl(chest.closedImageUrl)}
                  alt={chest.name}
                  loading="lazy"
                  decoding="async"
                  className="mt-2 h-16 w-16 object-contain drop-shadow-[0_0_14px_rgba(250,204,21,0.45)] transition-transform duration-300 group-hover:scale-110"
                />
                <div className="mt-2 line-clamp-1 text-xs font-black text-white">{chest.name}</div>
                <div className="mt-1 text-[10px] font-bold">
                  {chest.viewerStatus.canClaim ? (
                    <span className="text-emerald-300">Ready to Open</span>
                  ) : (
                    <span className="inline-flex items-center gap-0.5 text-slate-400">
                      <Lock className="h-2.5 w-2.5" />
                      {chest.viewerStatus.ineligibleReason || 'Locked'}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* LUCKY GACHA SHOWCASE */}
      {(mode === 'both' || mode === 'gacha') && gachas.length > 0 && (
        <section className="rounded-3xl border border-fuchsia-400/40 bg-gradient-to-b from-[#1B0936]/95 via-[#0E0720]/95 to-[#070512] p-3.5 shadow-[0_0_26px_rgba(217,70,239,0.2)]">
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-fuchsia-500/20 text-fuchsia-300">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-display text-sm font-black tracking-wide text-fuchsia-200">
                  OG VELOCITY Lucky Gacha
                </h3>
                <p className="text-[10px] text-slate-400">
                  Daily free attempts · Transparent odds · Instant virtual delivery
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-[10px] font-bold">
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-black/50 px-2 py-0.5 text-amber-200">
                <ZayroCoinArt size={12} />
                {walletCoins.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {gachas.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  setActiveGacha(g);
                  setGachaRewardsWon([]);
                  setShowOddsModal(false);
                }}
                className="group relative flex items-center justify-between gap-3 overflow-hidden rounded-2xl border border-fuchsia-400/40 bg-[#120826] p-3 text-left transition hover:scale-[1.01] hover:border-cyan-300/70"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <img
                    src={resolveAssetUrl(g.coverImageUrl || '/assets/chests/gacha_crystal.webp')}
                    alt={g.name}
                    loading="lazy"
                    decoding="async"
                    className="h-14 w-14 shrink-0 rounded-xl border border-fuchsia-300/50 object-cover shadow-[0_0_16px_rgba(217,70,239,0.45)]"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-black text-white">{g.name}</div>
                    <div className="mt-1 flex flex-wrap gap-1 text-[10px] font-bold">
                      {g.viewerStatus.remainingFreeToday > 0 && (
                        <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-emerald-300">
                          {g.viewerStatus.remainingFreeToday} Free Today
                        </span>
                      )}
                      <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-amber-200">
                        {g.costPerSpin.toLocaleString()} Coins
                      </span>
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-fuchsia-300 transition-transform group-hover:translate-x-0.5" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* CHEST OPENING MODAL (Closed -> Opening Animation -> Opened Graphic + Delivered Rewards) */}
      {activeChest && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => !chestBusy && setActiveChest(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-amber-400/45 bg-gradient-to-b from-[#1B0D36] via-[#0F0820] to-[#070511] p-5 text-center text-white shadow-[0_0_60px_rgba(245,158,11,0.3)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-black uppercase text-amber-200">
                {activeChest.category} Vault
              </span>
              <button
                type="button"
                disabled={chestBusy}
                onClick={() => setActiveChest(null)}
                className="rounded-full border border-white/15 bg-white/5 p-1.5 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <h3 className="mt-2 font-display text-lg font-black text-white">{activeChest.name}</h3>
            <p className="mt-0.5 text-xs text-slate-300">{activeChest.description}</p>

            {/* Closed -> Opening Animation -> Opened Graphic Stage */}
            <div className="relative my-4 flex h-48 items-center justify-center overflow-hidden rounded-2xl border border-purple-400/35 bg-black/55">
              {chestStage === 'opening' && (
                <div className="pointer-events-none absolute inset-0 animate-pulse bg-gradient-to-tr from-amber-500/35 via-fuchsia-500/30 to-cyan-500/35" />
              )}
              {chestStage === 'opening' && activeChest.openingAnimationUrl && /\.(mp4|webm)$/i.test(activeChest.openingAnimationUrl) ? (
                <video
                  src={activeChest.openingAnimationUrl}
                  autoPlay
                  muted
                  playsInline
                  className="h-44 w-44 rounded-xl object-contain"
                />
              ) : (
                <img
                  src={resolveAssetUrl(chestStage === 'opened' ? activeChest.openedImageUrl : activeChest.closedImageUrl)}
                  alt={activeChest.name}
                  decoding="async"
                  className={`h-36 w-36 object-contain drop-shadow-[0_0_24px_rgba(250,204,21,0.6)] transition-all duration-500 ${
                    chestStage === 'opening' ? 'scale-125 animate-bounce' : 'scale-100'
                  }`}
                />
              )}
            </div>

            {/* Won Rewards Banner */}
            {chestStage === 'opened' && chestRewardsWon.length > 0 && (
              <div className="mb-4 space-y-2 rounded-2xl border border-emerald-400/40 bg-emerald-950/35 p-3">
                <div className="text-[11px] font-black uppercase tracking-wider text-emerald-300">
                  Unlocked &amp; Delivered!
                </div>
                {chestRewardsWon.map((rw, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold ${
                      RARITY_BORDER[rw.rarity] || RARITY_BORDER.rare
                    }`}
                  >
                    <span className="truncate">
                      {rw.label}
                      {rw.nestedFromChest ? ` (from ${rw.nestedFromChest})` : ''}
                    </span>
                    <span className="ml-2 shrink-0 uppercase text-[10px]">{rw.rarity}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Action Button */}
            {chestStage !== 'opened' ? (
              <button
                type="button"
                disabled={chestBusy || !activeChest.viewerStatus.canClaim}
                onClick={() => void handleOpenChestClaim(activeChest)}
                className="w-full rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-500 py-3 text-xs font-black tracking-wide text-slate-950 shadow-[0_0_22px_rgba(251,191,36,0.45)] transition hover:brightness-110 disabled:opacity-50"
              >
                {chestBusy
                  ? 'Opening Treasure Chest...'
                  : activeChest.viewerStatus.canClaim
                    ? 'OPEN CHEST NOW'
                    : activeChest.viewerStatus.ineligibleReason || 'Unavailable'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveChest(null)}
                className="w-full rounded-2xl border border-amber-400/45 bg-amber-500/20 py-2.5 text-xs font-black text-amber-200"
              >
                Awesome! Close Vault
              </button>
            )}

            {/* Transparent Drop Table */}
            <div className="mt-4 max-h-36 space-y-1.5 overflow-y-auto rounded-2xl border border-white/10 bg-black/45 p-3 text-left">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                Possible Rewards &amp; Odds
              </div>
              {activeChest.rewards.map((rw) => (
                <div key={rw.id} className="flex items-center justify-between text-[11px]">
                  <span className="truncate font-semibold text-slate-200">{rw.label}</span>
                  <span className="ml-2 shrink-0 font-mono text-amber-300">
                    {rw.effectiveProbabilityPercent ?? rw.probabilityPercent}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* GACHA MACHINE MODAL */}
      {activeGacha && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => !gachaSpinning && setActiveGacha(null)}
        >
          <div
            className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-fuchsia-400/50 bg-gradient-to-b from-[#1E083D] via-[#0F0622] to-[#060410] p-5 text-center text-white shadow-[0_0_65px_rgba(217,70,239,0.4)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowOddsModal((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full border border-fuchsia-400/40 bg-fuchsia-500/15 px-2.5 py-1 text-[11px] font-bold text-fuchsia-200"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                <span>Odds</span>
              </button>
              <span className="font-display text-sm font-black tracking-wide text-amber-200">
                {activeGacha.name}
              </span>
              <button
                type="button"
                disabled={gachaSpinning}
                onClick={() => setActiveGacha(null)}
                className="rounded-full border border-white/15 bg-white/5 p-1.5 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Balance & Limits Bar */}
            <div className="mt-3 flex items-center justify-center gap-2 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-black/50 px-2.5 py-1 text-amber-200">
                <ZayroCoinArt size={15} />
                <span>{walletCoins.toLocaleString()} Coins</span>
              </span>
              <span className="rounded-full border border-cyan-400/35 bg-cyan-500/15 px-2.5 py-1 text-cyan-200">
                Left Today: {activeGacha.viewerStatus.remainingDailyLimit}
              </span>
            </div>

            {/* Crystal Gacha Stage */}
            <div className="relative my-4 flex h-44 items-center justify-center overflow-hidden rounded-2xl border border-fuchsia-400/35 bg-black/50">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(217,70,239,0.28),transparent_70%)]" />
              <img
                src={resolveAssetUrl(activeGacha.coverImageUrl || '/assets/chests/gacha_crystal.webp')}
                alt={activeGacha.name}
                decoding="async"
                className={`h-36 w-36 rounded-full border-2 border-fuchsia-400/65 object-cover shadow-[0_0_32px_rgba(217,70,239,0.65)] transition-transform duration-700 ${
                  gachaSpinning ? 'animate-spin scale-110' : ''
                }`}
              />
            </div>

            {/* Grand Rewards Carousel */}
            <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
              {activeGacha.rewards.slice(0, 6).map((rw) => (
                <div
                  key={rw.id}
                  className={`w-24 shrink-0 rounded-xl border p-2 text-center ${
                    RARITY_BORDER[rw.rarity] || RARITY_BORDER.rare
                  }`}
                >
                  <img
                    src={resolveAssetUrl(rw.imageUrl || '/assets/chests/gacha_crystal.webp')}
                    alt={rw.name}
                    loading="lazy"
                    decoding="async"
                    className="mx-auto h-10 w-10 rounded-lg object-cover"
                  />
                  <div className="mt-1 line-clamp-1 text-[10px] font-bold">{rw.name}</div>
                  <div className="text-[9px] font-mono opacity-80">
                    {rw.effectiveProbabilityPercent ?? rw.probabilityPercent}%
                  </div>
                </div>
              ))}
            </div>

            {/* Spin Results */}
            {gachaRewardsWon.length > 0 && (
              <div className="mb-3 space-y-1.5 rounded-2xl border border-emerald-400/45 bg-emerald-950/35 p-3">
                <div className="text-[11px] font-black uppercase text-emerald-300">
                  Spin Rewards Delivered!
                </div>
                <div className="max-h-32 space-y-1 overflow-y-auto">
                  {gachaRewardsWon.map((rw, idx) => (
                    <div
                      key={idx}
                      className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs font-bold ${
                        RARITY_BORDER[rw.rarity] || RARITY_BORDER.rare
                      }`}
                    >
                      <span className="truncate">{rw.label}</span>
                      <span className="ml-2 shrink-0 text-[10px] uppercase">{rw.rarity}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Spin Buttons */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={gachaSpinning || !activeGacha.viewerStatus.canSpin}
                onClick={() => void handleSpinGacha(activeGacha, 1)}
                className="rounded-2xl bg-gradient-to-r from-cyan-400 to-blue-500 py-3 text-xs font-black text-slate-950 shadow-lg hover:brightness-110 disabled:opacity-50"
              >
                {gachaSpinning
                  ? 'Spinning...'
                  : activeGacha.viewerStatus.remainingFreeToday > 0
                    ? `FREE SPIN (${activeGacha.viewerStatus.remainingFreeToday})`
                    : `1x · ${activeGacha.costPerSpin.toLocaleString()} Coins`}
              </button>

              {(() => {
                const multiCount = activeGacha.multiSpinOptions.includes(10)
                  ? 10
                  : activeGacha.multiSpinOptions[activeGacha.multiSpinOptions.length - 1] || 5;
                const discountPct = Math.max(0, Number(activeGacha.multiSpinDiscountPercent || 0));
                const multiCost = Math.round(
                  activeGacha.costPerSpin * multiCount * (1 - discountPct / 100)
                );
                return (
                  <button
                    type="button"
                    disabled={gachaSpinning || activeGacha.viewerStatus.remainingDailyLimit < multiCount}
                    onClick={() => void handleSpinGacha(activeGacha, multiCount)}
                    className="relative rounded-2xl bg-gradient-to-r from-fuchsia-500 via-purple-500 to-amber-400 py-3 text-xs font-black text-white shadow-lg hover:brightness-110 disabled:opacity-50"
                  >
                    {discountPct > 0 && (
                      <span className="absolute -top-2 right-2 rounded-full bg-rose-500 px-2 py-0.5 text-[9px] font-black text-white shadow">
                        -{discountPct}%
                      </span>
                    )}
                    {multiCount}x · {multiCost.toLocaleString()} Coins
                  </button>
                );
              })()}
            </div>

            {/* Accurate Probability Disclosure Drawer */}
            {showOddsModal && (
              <div className="mt-3 rounded-2xl border border-white/15 bg-black/55 p-3 text-left">
                <div className="mb-1.5 text-[10px] font-black uppercase text-fuchsia-300">
                  Verified Drop Probabilities
                </div>
                <div className="space-y-1">
                  {activeGacha.rewards.map((rw) => (
                    <div key={rw.id} className="flex items-center justify-between text-[11px]">
                      <span className="truncate text-slate-200">
                        {rw.name}{' '}
                        <span className="text-[10px] text-slate-400">
                          ({rw.durationDays ? `${rw.durationDays}d` : 'Permanent'})
                        </span>
                      </span>
                      <span className="ml-2 font-mono font-bold text-amber-300">
                        {rw.effectiveProbabilityPercent ?? rw.probabilityPercent}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Non-withdrawable Virtual Items Policy Notice */}
            <div className="mt-3 flex items-center justify-center gap-1.5 text-[10px] text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>
                {activeGacha.nonWithdrawableNotice ||
                  'All Gacha rewards are non-withdrawable virtual in-app items.'}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
