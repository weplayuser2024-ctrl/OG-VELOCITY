import React, { useState } from 'react';
import { Check, ChevronLeft, Crown, Gift, Sparkles } from 'lucide-react';
import { COIN_PACKAGES, VIP_PLANS } from '../data/zayroData';
import { ZayroCoinArt } from '../graphics/SpriteArtwork';
import type { BackendOrderRecord, GrandOfferPackage } from '../types';
import { resolveAssetUrl } from '../utils/assetUrl';
import { formatCompactNumber } from '../utils/numberFormat';

export interface TopUpCoinPackageItem {
  id: string;
  label: string;
  coins: number;
  baseCoins?: number;
  bonusCoins?: number;
  isFirstTopupBonus?: boolean;
  bonusTag?: string | null;
  priceInr: number;
  highlight?: string;
}

export interface TopUpVipPackageItem {
  id: string;
  name: string;
  priceInr: number;
  durationDays?: number;
  vipLevel?: number;
  perks?: string[];
}

interface TopUpShopViewProps {
  initialTab?: 'coins' | 'vip' | 'offers';
  coins: number;
  coinPackages?: TopUpCoinPackageItem[];
  vipPackages?: TopUpVipPackageItem[];
  grandOffers?: GrandOfferPackage[];
  firstTopupEligible: boolean;
  firstVipEligible?: boolean;
  orders: BackendOrderRecord[];
  purchaseNotice?: string | null;
  onBack: () => void;
  onCreatePaymentOrder?: (
    orderType: 'coins' | 'vip' | 'grand_offer',
    packageId: string
  ) => Promise<void>;
  onBuyCoins: (packageId: string) => Promise<{ ok: boolean; message: string }>;
  onBuyVip: (planId: string) => Promise<{ ok: boolean; message: string }>;
  onReopenOrderModal?: (order: BackendOrderRecord) => void;
  onNotice?: (message: string) => void;
  vipLevel?: number;
  vipStatus?: 'Not Active' | 'Active';
}

const ALLOWED_COIN_PACKAGE_IDS = [
  'pkg-first-5m',
  'pkg-2m',
  'pkg-5m',
  'pkg-15m',
  'pkg-33m',
  'pkg-70m',
] as const;

const ALLOWED_VIP_PACKAGE_IDS = [
  'vip-first-7d',
  'vip-10d',
  'vip-1m',
  'vip-3m',
  'vip-6m',
  'vip-1y',
] as const;

const COIN_CARD_ASSET_MAP: Record<string, string> = {
  'pkg-first-5m': '/assets/ref_hd/coin_card_first_5m.webp',
  'pkg-2m': '/assets/ref_hd/coin_card_2m.webp',
  'pkg-5m': '/assets/ref_hd/coin_card_5m.webp',
  'pkg-15m': '/assets/ref_hd/coin_card_15m.webp',
  'pkg-33m': '/assets/ref_hd/coin_card_33m.webp',
  'pkg-70m': '/assets/ref_hd/coin_card_70m.webp',
};

const VIP_CARD_ASSET_MAP: Record<string, string> = {
  'vip-first-7d': '/assets/ref_hd/vip_card_first_7d.webp',
  'vip-10d': '/assets/ref_hd/vip_card_10d.webp',
  'vip-1m': '/assets/ref_hd/vip_card_1m.webp',
  'vip-3m': '/assets/ref_hd/vip_card_3m.webp',
  'vip-6m': '/assets/ref_hd/vip_card_6m.webp',
  'vip-1y': '/assets/ref_hd/vip_card_1y.webp',
};

// Mini stacked gold coins tab icon matching reference segmented switcher
const MiniCoinStackIcon: React.FC = () => (
  <svg viewBox="0 0 24 22" className="h-[18px] w-[18px] shrink-0" aria-hidden="true">
    <defs>
      <linearGradient id="mini-coin-g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="55%" stopColor="#FACC15" />
        <stop offset="100%" stopColor="#EA580C" />
      </linearGradient>
    </defs>
    <ellipse cx="9" cy="17" rx="6.5" ry="2.6" fill="#B45309" />
    <ellipse cx="9" cy="15.5" rx="6.5" ry="2.6" fill="url(#mini-coin-g)" />
    <ellipse cx="9" cy="13" rx="6.5" ry="2.6" fill="#B45309" />
    <ellipse cx="9" cy="11.5" rx="6.5" ry="2.6" fill="url(#mini-coin-g)" />
    <ellipse cx="14.5" cy="16" rx="5.5" ry="2.2" fill="#B45309" />
    <ellipse cx="14.5" cy="14.6" rx="5.5" ry="2.2" fill="url(#mini-coin-g)" />
    <ellipse cx="11.5" cy="8.5" rx="6" ry="2.4" fill="#B45309" />
    <ellipse
      cx="11.5"
      cy="7"
      rx="6"
      ry="2.4"
      fill="url(#mini-coin-g)"
      stroke="#FEF9C3"
      strokeWidth="0.6"
    />
  </svg>
);

export const TopUpShopView: React.FC<TopUpShopViewProps> = ({
  initialTab = 'coins',
  coins,
  coinPackages,
  vipPackages,
  grandOffers = [],
  firstTopupEligible = true,
  firstVipEligible = true,
  orders,
  purchaseNotice,
  onBack,
  onCreatePaymentOrder,
  onBuyCoins,
  onBuyVip,
  onReopenOrderModal,
  onNotice,
  vipLevel = 0,
  vipStatus = 'Not Active',
}) => {
  const [activeTab, setActiveTab] = useState<'coins' | 'vip' | 'offers'>(initialTab);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const hasVip20Discount = vipStatus === 'Active' && vipLevel >= 20;
  const calcVip20FinalInr = (priceInr: number) =>
    hasVip20Discount ? Math.max(1, priceInr - Math.max(1, Math.floor(priceInr * 0.1))) : priceInr;

  // Strictly whitelist ONLY the 6 official reference Coin Shop packages — zero old/legacy packages
  const coinSourceById = new Map<string, TopUpCoinPackageItem>();
  for (const fallback of COIN_PACKAGES) {
    coinSourceById.set(fallback.id, fallback);
  }
  if (coinPackages && coinPackages.length > 0) {
    for (const pkg of coinPackages) {
      if ((ALLOWED_COIN_PACKAGE_IDS as readonly string[]).includes(pkg.id)) {
        coinSourceById.set(pkg.id, pkg);
      }
    }
  }

  // Hide First Top-Up offer permanently once user completes their first verified top-up (no Claimed badge or card)
  const firstPack = firstTopupEligible ? coinSourceById.get('pkg-first-5m') : undefined;
  const pack2m = coinSourceById.get('pkg-2m')!;
  const pack5m = coinSourceById.get('pkg-5m')!;
  const pack15m = coinSourceById.get('pkg-15m')!;
  const pack33m = coinSourceById.get('pkg-33m')!;
  const pack70m = coinSourceById.get('pkg-70m')!;
  const topRowCoinPacks = [firstPack, pack2m, pack5m].filter(
    (p): p is TopUpCoinPackageItem => Boolean(p)
  );
  const midRowCoinPacks = [pack15m, pack33m].filter(Boolean);

  // Strictly whitelist ONLY the 6 official reference VIP Shop packages — zero old/legacy packages
  const vipSourceById = new Map<string, TopUpVipPackageItem>();
  for (const fallback of VIP_PLANS) {
    vipSourceById.set(fallback.id, fallback);
  }
  if (vipPackages && vipPackages.length > 0) {
    for (const plan of vipPackages) {
      if ((ALLOWED_VIP_PACKAGE_IDS as readonly string[]).includes(plan.id)) {
        vipSourceById.set(plan.id, plan);
      }
    }
  }

  const allVipPacks = ALLOWED_VIP_PACKAGE_IDS.map((id) => vipSourceById.get(id)).filter(
    (plan): plan is TopUpVipPackageItem => Boolean(plan)
  );

  const handleCoinPurchase = async (pkg: TopUpCoinPackageItem) => {
    if (submittingId) return;
    if (pkg.id === 'pkg-first-5m' && !firstTopupEligible) {
      onNotice?.('First Top Up offer is no longer available on this account.');
      return;
    }
    setSubmittingId(pkg.id);
    try {
      if (onCreatePaymentOrder) {
        await onCreatePaymentOrder('coins', pkg.id);
      } else {
        const res = await onBuyCoins(pkg.id);
        onNotice?.(res.message);
      }
    } finally {
      setSubmittingId(null);
    }
  };

  const handleVipPurchase = async (plan: TopUpVipPackageItem) => {
    if (submittingId) return;
    if (plan.id === 'vip-first-7d' && !firstVipEligible) {
      onNotice?.('First VIP (7 Days for ₹49) has already been claimed on this account.');
      return;
    }
    setSubmittingId(plan.id);
    try {
      if (onCreatePaymentOrder) {
        await onCreatePaymentOrder('vip', plan.id);
      } else {
        const res = await onBuyVip(plan.id);
        onNotice?.(res.message);
      }
    } finally {
      setSubmittingId(null);
    }
  };

  const handleOfferPurchase = async (offer: GrandOfferPackage) => {
    if (submittingId || !onCreatePaymentOrder) return;
    setSubmittingId(offer.id);
    try {
      await onCreatePaymentOrder('grand_offer', offer.id);
    } finally {
      setSubmittingId(null);
    }
  };

  const shopSubtitle =
    activeTab === 'coins' ? 'Gold Shop' : activeTab === 'vip' ? 'VIP Shop' : 'Offer Shop';

  return (
    <div className="mx-auto max-w-xl rounded-[28px] border border-[#E5E0F8] bg-gradient-to-b from-[#FFFFFF] via-[#FCF9FF] to-[#F6F3FF] px-3 pt-3.5 pb-6 text-[#171A2F] shadow-[0_14px_38px_rgba(91,33,182,0.12)] sm:px-4">
      {/* Header matching Reference: < | OG VELOCITY + Gold/VIP Shop | Coin Balance */}
      <div className="flex items-center justify-between gap-2 pb-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#1A1D33] transition hover:bg-[#EEEBF9] active:scale-95"
        >
          <ChevronLeft className="h-6 w-6 stroke-[2.5]" />
        </button>

        <div className="min-w-0 text-center">
          <div className="font-display text-[22px] leading-none font-black tracking-tight sm:text-2xl">
            <span className="bg-gradient-to-r from-[#9333EA] to-[#4F46E5] bg-clip-text text-transparent">
              OG
            </span>{' '}
            <span className="text-[#141830]">VELOCITY</span>
          </div>
          <div className="mt-1 flex items-center justify-center gap-2 text-[13px] font-bold text-[#5C607B]">
            {activeTab === 'vip' && (
              <span className="h-[1.5px] w-10 bg-gradient-to-r from-transparent via-[#A855F7]/70 to-[#7C3AED]" />
            )}
            <span>{shopSubtitle}</span>
            {activeTab === 'vip' && (
              <span className="h-[1.5px] w-10 bg-gradient-to-l from-transparent via-[#A855F7]/70 to-[#7C3AED]" />
            )}
          </div>
        </div>

        <div className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/80 px-2 py-1 font-mono-tabular text-base font-black text-[#1E2238]">
          <ZayroCoinArt size={24} />
          <span>{formatCompactNumber(coins)}</span>
        </div>
      </div>

      {/* 3-Tab Segmented Switcher matching Reference Pill Track */}
      <div className="mt-2 grid grid-cols-3 items-center rounded-full border border-[#E4E1F5] bg-[#EFEEF8] p-1 shadow-inner">
        <button
          type="button"
          onClick={() => setActiveTab('coins')}
          className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full px-2 text-xs font-extrabold whitespace-nowrap transition-all sm:text-[13px] ${
            activeTab === 'coins'
              ? 'bg-gradient-to-r from-[#9333EA] via-[#6D28D9] to-[#1D4ED8] text-white shadow-[0_5px_14px_rgba(99,102,241,0.38)]'
              : 'text-[#555978] hover:text-[#1E2238]'
          }`}
        >
          <MiniCoinStackIcon />
          <span>Coin Shop</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('vip')}
          className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full px-2 text-xs font-extrabold whitespace-nowrap transition-all sm:text-[13px] ${
            activeTab === 'vip'
              ? 'bg-gradient-to-r from-[#A855F7] via-[#6366F1] to-[#06B6D4] text-white shadow-[0_5px_14px_rgba(14,165,233,0.38)]'
              : 'text-[#555978] hover:text-[#1E2238]'
          }`}
        >
          <Crown className="h-4 w-4 shrink-0 fill-current" />
          <span>VIP</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('offers')}
          className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full px-2 text-xs font-extrabold whitespace-nowrap transition-all sm:text-[13px] ${
            activeTab === 'offers'
              ? 'bg-gradient-to-r from-[#8B5CF6] via-[#6366F1] to-[#0EA5E9] text-white shadow-[0_5px_14px_rgba(99,102,241,0.38)]'
              : 'text-[#555978] hover:text-[#1E2238]'
          }`}
        >
          <Gift className="h-4 w-4 shrink-0" />
          <span>Offer Shop</span>
        </button>
      </div>

      {purchaseNotice && (
        <div className="mt-3 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          {purchaseNotice}
        </div>
      )}

      {/* TAB 1: GOLD SHOP / COIN SHOP — EXACT HD REFERENCE CARDS (FIRST TOP UP HIDDEN PERMANENTLY ONCE USED) */}
      {activeTab === 'coins' && (
        <div className="mt-3.5 space-y-2.5">
          {hasVip20Discount && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-400/50 bg-gradient-to-r from-[#1A0D35] via-[#2B1554] to-[#111D3B] px-3.5 py-2.5 text-white shadow-md">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-black text-amber-300">
                  <Crown className="h-3.5 w-3.5" />
                  <span>VIP 20 Permanent 10% Top-Up Discount Active</span>
                </div>
                <div className="text-[11px] text-slate-200">
                  Pay 10% less on every coin pack · Receive 100% full original coin quantity
                </div>
              </div>
              <span className="shrink-0 rounded-lg bg-emerald-500/25 px-2 py-1 font-mono text-xs font-black text-emerald-300">
                -10%
              </span>
            </div>
          )}

          {/* Top Row: First Top Up (only if eligible) + 2 Million ₹99 + 5 Million ₹199 */}
          <div className={`grid items-end gap-2 ${topRowCoinPacks.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {topRowCoinPacks.map((pkg) => {
              const isFirst = pkg.id === 'pkg-first-5m';
              const busy = submittingId === pkg.id;
              const imgSrc = COIN_CARD_ASSET_MAP[pkg.id];
              const finalInr = calcVip20FinalInr(pkg.priceInr);
              return (
                <button
                  key={pkg.id}
                  type="button"
                  disabled={busy}
                  aria-label={`${isFirst ? 'First Top Up ' : ''}${pkg.label} for ₹${finalInr}`}
                  onClick={() => void handleCoinPurchase(pkg)}
                  className={`group relative block w-full overflow-visible bg-transparent p-0 text-left transition-transform duration-150 hover:scale-[1.015] active:scale-[0.97] disabled:opacity-60 ${
                    isFirst ? '-mt-1.5' : ''
                  }`}
                >
                  <img
                    src={resolveAssetUrl(imgSrc)}
                    alt={`${pkg.label} ₹${finalInr}`}
                    loading="eager"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="h-auto w-full select-none drop-shadow-[0_6px_14px_rgba(79,70,229,0.22)]"
                    draggable={false}
                  />
                  {hasVip20Discount && (
                    <span className="mt-1 flex items-center justify-center gap-1 rounded-lg bg-[#1A0D35] px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-emerald-300 shadow">
                      <span className="text-slate-400 line-through">₹{pkg.priceInr}</span>
                      <span>₹{finalInr}</span>
                    </span>
                  )}
                  {busy && (
                    <span className="absolute inset-0 flex items-center justify-center rounded-2xl bg-indigo-950/45 text-xs font-black text-white backdrop-blur-[1px]">
                      Opening...
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Middle Row: 15 Million ₹499 & 33 Million ₹999 */}
          <div className="grid grid-cols-2 gap-2.5">
            {midRowCoinPacks.map((pkg) => {
              const busy = submittingId === pkg.id;
              const imgSrc = COIN_CARD_ASSET_MAP[pkg.id];
              const finalInr = calcVip20FinalInr(pkg.priceInr);
              return (
                <button
                  key={pkg.id}
                  type="button"
                  disabled={busy}
                  aria-label={`${pkg.label} for ₹${finalInr}`}
                  onClick={() => void handleCoinPurchase(pkg)}
                  className="group relative block w-full bg-transparent p-0 text-left transition-transform duration-150 hover:scale-[1.015] active:scale-[0.97] disabled:opacity-60"
                >
                  <img
                    src={resolveAssetUrl(imgSrc)}
                    alt={`${pkg.label} ₹${finalInr}`}
                    loading="eager"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="h-auto w-full select-none drop-shadow-[0_8px_16px_rgba(79,70,229,0.22)]"
                    draggable={false}
                  />
                  {hasVip20Discount && (
                    <span className="mt-1 flex items-center justify-center gap-1.5 rounded-lg bg-[#1A0D35] px-2 py-0.5 font-mono text-[11px] font-extrabold text-emerald-300 shadow">
                      <span className="text-slate-400 line-through">₹{pkg.priceInr}</span>
                      <span>VIP 20: ₹{finalInr}</span>
                    </span>
                  )}
                  {busy && (
                    <span className="absolute inset-0 flex items-center justify-center rounded-2xl bg-indigo-950/45 text-xs font-black text-white backdrop-blur-[1px]">
                      Opening...
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Bottom Full-Width Banner: 70 Million ₹1,999 */}
          {pack70m && (
            <button
              type="button"
              disabled={submittingId === pack70m.id}
              aria-label={`${pack70m.label} for ₹${calcVip20FinalInr(pack70m.priceInr)}`}
              onClick={() => void handleCoinPurchase(pack70m)}
              className="group relative block w-full bg-transparent p-0 text-left transition-transform duration-150 hover:scale-[1.01] active:scale-[0.98] disabled:opacity-60"
            >
              <img
                src={resolveAssetUrl(COIN_CARD_ASSET_MAP['pkg-70m'])}
                alt={`${pack70m.label} ₹${calcVip20FinalInr(pack70m.priceInr)}`}
                loading="eager"
                decoding="async"
                referrerPolicy="no-referrer"
                className="h-auto w-full select-none drop-shadow-[0_10px_20px_rgba(37,99,235,0.25)]"
                draggable={false}
              />
              {hasVip20Discount && (
                <span className="mt-1 flex items-center justify-center gap-2 rounded-lg bg-[#1A0D35] px-2.5 py-1 font-mono text-xs font-extrabold text-emerald-300 shadow">
                  <span className="text-slate-400 line-through">Original ₹{pack70m.priceInr}</span>
                  <span>VIP 20 (-10%): ₹{calcVip20FinalInr(pack70m.priceInr)}</span>
                </span>
              )}
              {submittingId === pack70m.id && (
                <span className="absolute inset-0 flex items-center justify-center rounded-2xl bg-indigo-950/45 text-sm font-black text-white backdrop-blur-[1px]">
                  Opening Payment...
                </span>
              )}
            </button>
          )}
        </div>
      )}

      {/* TAB 2: VIP SHOP — EXACT HD REFERENCE 2-COLUMN 6-CARD GRID INCLUDING FIRST VIP */}
      {activeTab === 'vip' && (
        <div className="mt-3.5 grid grid-cols-2 items-end gap-2.5">
          {allVipPacks.map((plan) => {
            const isFirstVip = plan.id === 'vip-first-7d';
            const isClaimed = isFirstVip && !firstVipEligible;
            const busy = submittingId === plan.id;
            const imgSrc = VIP_CARD_ASSET_MAP[plan.id];
            return (
              <button
                key={plan.id}
                type="button"
                disabled={busy}
                aria-label={`${isFirstVip ? 'First VIP ' : ''}${plan.name} for ₹${plan.priceInr}`}
                onClick={() => void handleVipPurchase(plan)}
                className={`group relative block w-full overflow-visible bg-transparent p-0 text-left transition-transform duration-150 hover:scale-[1.015] active:scale-[0.97] disabled:opacity-60 ${
                  isFirstVip ? '-mt-1.5' : ''
                }`}
              >
                <img
                  src={resolveAssetUrl(imgSrc)}
                  alt={`${plan.name} ₹${plan.priceInr}`}
                  loading="eager"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className={`h-auto w-full select-none drop-shadow-[0_8px_18px_rgba(91,33,182,0.22)] ${
                    isClaimed ? 'opacity-65 grayscale-[30%]' : ''
                  }`}
                  draggable={false}
                />
                {busy && (
                  <span className="absolute inset-0 flex items-center justify-center rounded-2xl bg-indigo-950/45 text-xs font-black text-white backdrop-blur-[1px]">
                    Opening...
                  </span>
                )}
                {isClaimed && !busy && (
                  <span className="absolute right-2 bottom-2 inline-flex items-center gap-0.5 rounded-full bg-emerald-600/95 px-2 py-0.5 text-[9.5px] font-black text-white shadow">
                    <Check className="h-2.5 w-2.5" />
                    <span>Claimed</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* TAB 3: OFFER SHOP (ACTIVE GRAND OFFERS) */}
      {activeTab === 'offers' && (
        <div className="mt-4 space-y-2.5">
          {grandOffers.length === 0 ? (
            <div className="rounded-2xl border border-[#E5E0F8] bg-white p-6 text-center shadow-sm">
              <Sparkles className="mx-auto h-7 w-7 text-[#7C3AED]" />
              <div className="mt-2 font-display text-sm font-bold text-[#1A1D33]">
                No Special Offers Live Right Now
              </div>
              <p className="mt-1 text-xs text-[#646883]">
                Check Coin Shop and VIP Shop for active packages and instant UPI top-ups.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {grandOffers.map((offer) => {
                const busy = submittingId === offer.id;
                return (
                  <div
                    key={offer.id}
                    className="relative flex flex-col justify-between overflow-hidden rounded-[22px] bg-gradient-to-br from-[#9333EA] via-[#6D28D9] to-[#2563EB] p-4 text-white shadow-[0_10px_24px_rgba(91,33,182,0.22)]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-base font-black text-white">
                          {offer.title}
                        </span>
                        {offer.originalPriceInr > offer.priceInr && (
                          <span className="font-mono-tabular text-xs font-bold text-white/70 line-through">
                            ₹{Number(offer.originalPriceInr).toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                      {offer.description && (
                        <p className="mt-1 text-xs text-white/85">{offer.description}</p>
                      )}
                      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs font-bold text-amber-200">
                        {offer.coinsAmount > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <ZayroCoinArt size={14} />
                            <span>{formatCompactNumber(offer.coinsAmount)} Coins</span>
                          </span>
                        )}
                        {offer.vipDays > 0 && (
                          <span className="text-cyan-200">
                            · VIP {Math.max(1, offer.vipLevel)} ({offer.vipDays}d)
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleOfferPurchase(offer)}
                      className="mt-3.5 w-full rounded-full bg-white py-2 font-display text-sm font-black text-[#5B21B6] shadow-sm transition hover:brightness-105 disabled:opacity-60"
                    >
                      {busy
                        ? 'Creating Order...'
                        : `Buy ₹${Number(offer.priceInr).toLocaleString('en-IN')}`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Accurate Purchase History & UPI Order Records */}
      {orders.length > 0 && (
        <div className="mt-4 rounded-2xl border border-[#E5E0F8] bg-white p-3.5 shadow-sm">
          <h3 className="font-display text-sm font-bold text-[#1A1D33]">Purchase History</h3>
          <div className="mt-2.5 space-y-2">
            {orders.map((ord) => (
              <div
                key={ord.orderId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#ECE8FA] bg-[#F9F8FE] px-3 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-bold text-[#1A1D33]">
                    {ord.packageName} · ₹{Number(ord.amountInr).toLocaleString('en-IN')}
                  </div>
                  <div className="font-mono-tabular text-[10.5px] text-[#646883]">
                    {ord.orderId}
                    {ord.utrNumber ? ` · UTR: ${ord.utrNumber}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                      ord.status === 'approved'
                        ? 'bg-emerald-100 text-emerald-700'
                        : ord.status === 'rejected'
                          ? 'bg-rose-100 text-rose-700'
                          : ord.status === 'pending_review'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-sky-100 text-sky-700'
                    }`}
                  >
                    {ord.status.replace('_', ' ')}
                  </span>
                  {ord.status === 'pending_proof' && onReopenOrderModal && (
                    <button
                      type="button"
                      onClick={() => onReopenOrderModal(ord)}
                      className="rounded-lg bg-[#6D28D9] px-2.5 py-1 text-[10.5px] font-extrabold text-white"
                    >
                      Submit UTR
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
