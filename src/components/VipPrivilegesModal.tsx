import React, { useEffect, useState } from 'react';
import {
  Award,
  Bell,
  CalendarCheck,
  Check,
  ChevronLeft,
  Cloud,
  Crown,
  Gift,
  HeartHandshake,
  IdCard,
  MessageCircle,
  MessageSquare,
  Palette,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import { VIP_PLANS, VIP_TIERS, getVipNameStyle } from '../data/zayroData';
import { AvatarArt } from '../graphics/AvatarArt';
import { VipBadgeArt } from '../graphics/SpriteArtwork';
import type { AvatarConfig, VipFeatureUnlocksConfig, VipLevelConfig } from '../types';
import { VipBenefitsSection } from './VipBenefitsSection';

interface VipSubscriptionPlanOption {
  id: string;
  name: string;
  priceInr: number;
  durationDays?: number;
  coinsIncluded?: number;
  vipLevel?: number;
  perks?: string[];
}

interface VipPrivilegesModalProps {
  isOpen: boolean;
  onClose: () => void;
  userProfile: AvatarConfig;
  vipLevel: number;
  vipGrowth: number;
  vipStatus: 'Not Active' | 'Active';
  vipExpiresAt?: string | null;
  vipPackages?: VipSubscriptionPlanOption[];
  vipLevelConfigs?: VipLevelConfig[];
  vipFeatureUnlocks?: VipFeatureUnlocksConfig | null;
  vipBonusClaimedKeys?: string[];
  onClaimVipBonus?: (level: number) => Promise<{ ok: boolean; message: string } | void>;
  onSelectPlan?: (planId: string) => Promise<void> | void;
  onSendToFriend?: () => void;
  onRenewNow: () => void;
  authToken?: string | null;
  onRefreshUserAccount?: () => Promise<void> | void;
  onOpenTopUp?: () => void;
  onOpenDiscover?: () => void;
  onJoinRoomById?: (roomId: string) => void;
  onOpenRoomsHub?: () => void;
  onToggleHideGuardList?: (hide: boolean) => Promise<void> | void;
}

const VIP_PRIVILEGE_ITEMS: Array<{
  id: string;
  title: string;
  subtitle: string;
  unlockLevel: number;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'signin',
    title: 'Sign-in Rewards',
    subtitle: 'Up to 100K coins daily bonus',
    unlockLevel: 1,
    icon: CalendarCheck,
  },
  {
    id: 'chat-bubble',
    title: 'Chat Bubble',
    subtitle: 'VIP exclusive bubbles',
    unlockLevel: 1,
    icon: MessageCircle,
  },
  {
    id: 'vip-badge',
    title: 'VIP Badge',
    subtitle: 'Special VIP badge on your profile',
    unlockLevel: 1,
    icon: Award,
  },
  {
    id: 'nickname-color',
    title: 'Nickname Color',
    subtitle: 'Stand out from the crowd',
    unlockLevel: 1,
    icon: Palette,
  },
  {
    id: 'chat-roaming',
    title: 'Chat Roaming',
    subtitle: 'Cloud syncs chat messages',
    unlockLevel: 1,
    icon: Cloud,
  },
  {
    id: 'entrance-effect',
    title: 'Entrance Effect',
    subtitle: 'Unlocks at VIP2',
    unlockLevel: 2,
    icon: Sparkles,
  },
  {
    id: 'room-bubble',
    title: 'Room Bubble',
    subtitle: 'Unlocks at VIP2',
    unlockLevel: 2,
    icon: MessageSquare,
  },
  {
    id: 'moments-card',
    title: 'Moments Card',
    subtitle: 'Unlocks at VIP2',
    unlockLevel: 2,
    icon: IdCard,
  },
  {
    id: 'more-friends',
    title: 'More Friends',
    subtitle: 'Unlocks at VIP2',
    unlockLevel: 2,
    icon: UserPlus,
  },
  {
    id: 'vip-gifts',
    title: 'VIP Gifts',
    subtitle: 'Unlocks at VIP3',
    unlockLevel: 3,
    icon: Gift,
  },
  {
    id: 'better-friends',
    title: 'Better Friends',
    subtitle: 'Unlocks at VIP4',
    unlockLevel: 4,
    icon: HeartHandshake,
  },
  {
    id: 'serverwide-notice',
    title: 'Serverwide Notice',
    subtitle: 'Unlocks at VIP15',
    unlockLevel: 15,
    icon: Bell,
  },
];

export const VipPrivilegesModal: React.FC<VipPrivilegesModalProps> = ({
  isOpen,
  onClose,
  userProfile,
  vipLevel,
  vipGrowth,
  vipStatus,
  vipExpiresAt,
  vipPackages,
  vipLevelConfigs = [],
  vipFeatureUnlocks = null,
  vipBonusClaimedKeys = [],
  onClaimVipBonus,
  onSelectPlan,
  onSendToFriend,
  onRenewNow,
  authToken,
  onRefreshUserAccount,
  onOpenTopUp,
  onOpenDiscover,
  onJoinRoomById,
  onOpenRoomsHub,
  onToggleHideGuardList,
}) => {
  const [viewMode, setViewMode] = useState<'overview' | 'benefits' | 'subscribe'>('overview');
  const [subscribingPlanId, setSubscribingPlanId] = useState<string | null>(null);
  const [claimingBonus, setClaimingBonus] = useState(false);
  const [bonusFeedback, setBonusFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setViewMode('overview');
      setSubscribingPlanId(null);
      setBonusFeedback(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const isActive = vipStatus === 'Active' && vipLevel > 0;
  const activeTierLevel = isActive ? Math.min(20, Math.max(1, vipLevel)) : 1;
  const currentTier =
    VIP_TIERS.find((t) => t.level === activeTierLevel) ?? VIP_TIERS[0];
  const nextTier =
    VIP_TIERS.find((t) => t.level === activeTierLevel + 1) ?? null;
  const activeConfig = vipLevelConfigs.find((c) => c.level === activeTierLevel) ?? null;
  const activeShiningClass =
    activeConfig?.shiningEffect && activeConfig.shiningEffect !== 'none'
      ? `vip-fx-${activeConfig.shiningEffect}`
      : '';
  const todayStr = new Date().toISOString().slice(0, 10);
  const bonusCadence = activeConfig?.bonusCadence || 'once';
  const expectedPeriodKey =
    bonusCadence === 'daily'
      ? `daily:${todayStr}`
      : bonusCadence === 'monthly'
        ? `monthly:${todayStr.slice(0, 7)}`
        : bonusCadence === 'weekly'
          ? `weekly:${todayStr.slice(0, 7)}`
          : 'once';
  const bonusAlreadyClaimed = vipBonusClaimedKeys.some((k) =>
    bonusCadence === 'weekly'
      ? k.startsWith(`${activeTierLevel}:weekly:`)
      : k === `${activeTierLevel}:${expectedPeriodKey}`
  );
  const canClaimBonus = Boolean(
    isActive &&
      activeConfig &&
      activeConfig.enabled &&
      activeConfig.bonusCoins > 0 &&
      onClaimVipBonus &&
      !bonusAlreadyClaimed
  );

  const displayVipPlans = (vipPackages && vipPackages.length > 0 ? vipPackages : VIP_PLANS).map((p) => {
    const durationDays =
      'durationDays' in p && p.durationDays
        ? p.durationDays
        : p.id.includes('180')
          ? 180
          : p.id.includes('90')
            ? 90
            : p.id.includes('365') || p.id.includes('year')
              ? 365
              : 30;
    const perks =
      Array.isArray(p.perks) && p.perks.length > 0
        ? p.perks
        : ['Starts at VIP 1 (1,000 VIP pts / month)', 'VIP Shield Badge & Chat Styling', 'Daily VIP Coin Check-in Rewards'];
    return {
      id: p.id,
      name: p.name,
      priceInr: p.priceInr,
      durationDays,
      perks,
    };
  });

  const floorGrowth = vipGrowth < currentTier.minGrowth ? 0 : currentTier.minGrowth;
  const targetGrowth = vipGrowth < currentTier.minGrowth ? currentTier.minGrowth : nextTier?.minGrowth ?? currentTier.minGrowth;
  const isMaxVipReached = activeTierLevel >= 20 && vipGrowth >= 45_000_000;
  const progressPct = isMaxVipReached
    ? 100
    : Math.min(
        100,
        Math.max(
          4,
          Math.round(((vipGrowth - floorGrowth) / Math.max(1, targetGrowth - floorGrowth)) * 100)
        )
      );

  const formattedExpiry = vipExpiresAt
    ? new Date(vipExpiresAt).toLocaleDateString('en-CA').replace(/-/g, '/')
    : isActive
      ? 'Active'
      : 'Membership Inactive';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="My Membership"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-[#FBF9F5] text-slate-900 shadow-2xl dark:bg-[#0D1526] dark:text-slate-100 sm:rounded-3xl"
      >
        {/* Status notice bar if not active */}
        {!isActive && viewMode === 'overview' && (
          <div className="border-b border-amber-200/70 bg-amber-50 px-4 py-2 text-[11px] leading-snug text-amber-800 dark:border-amber-500/20 dark:bg-amber-950/35 dark:text-amber-200">
            This privilege is unavailable to you. Activate or renew your subscription to claim VIP perks.
          </div>
        )}

        {/* Top Header */}
        <header className="flex items-center justify-between border-b border-slate-200/80 bg-white px-4 py-3 dark:border-white/10 dark:bg-[#131C33]">
          {viewMode !== 'overview' ? (
            <button
              type="button"
              onClick={() => setViewMode('overview')}
              aria-label="Back to VIP Privileges"
              className="flex h-8 w-8 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close My Membership"
              className="flex h-8 w-8 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
          )}
          <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
            {viewMode === 'subscribe'
              ? 'VIP Subscription Plans'
              : viewMode === 'benefits'
                ? 'VIP Benefits (V1 – V20)'
                : 'My Membership'}
          </h2>
          {viewMode !== 'overview' ? (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close VIP Modal"
              className="flex h-8 w-8 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setViewMode('benefits')}
              className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] font-extrabold text-amber-700 transition hover:bg-amber-500/25 dark:text-amber-300"
            >
              Benefits
            </button>
          )}
        </header>

        {viewMode === 'benefits' ? (
          <div className="zayro-scroll flex-1 overflow-y-auto bg-[#F8F6FF] px-4 pt-4 pb-6 dark:bg-[#080E1C]">
            <VipBenefitsSection
              embedded
              userProfile={userProfile}
              vipLevel={vipLevel}
              vipStatus={vipStatus}
              authToken={authToken}
              onRefreshUserAccount={onRefreshUserAccount}
              onOpenVipUpgrade={() => setViewMode('subscribe')}
              onOpenTopUp={() => {
                onClose();
                onOpenTopUp?.();
              }}
              onOpenDiscover={() => {
                onClose();
                onOpenDiscover?.();
              }}
              onJoinRoomById={(roomId) => {
                onClose();
                onJoinRoomById?.(roomId);
              }}
              onOpenRoomsHub={() => {
                onClose();
                onOpenRoomsHub?.();
              }}
              onToggleHideGuardList={onToggleHideGuardList}
            />
          </div>
        ) : viewMode === 'subscribe' ? (
          <div className="zayro-scroll flex-1 space-y-3 overflow-y-auto bg-[#F8F6FF] px-4 pt-4 pb-5 text-slate-900 dark:bg-[#0D1526] dark:text-white">
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50/80 px-3.5 py-2.5 dark:border-amber-400/35 dark:bg-[#132038]">
              <div className="flex items-center gap-2">
                <Crown className="h-4 w-4 text-amber-600 dark:text-amber-300" />
                <div>
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                    {isActive ? 'Renew or Extend Membership' : 'Activate OG VELOCITY VIP'}
                  </div>
                  <div className="text-[10px] text-violet-700 dark:text-cyan-300">
                    All packages preserve your earned VIP growth &amp; privileges
                  </div>
                </div>
              </div>
              <span className="rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:border-amber-300/40 dark:bg-amber-500/15 dark:text-amber-200">
                UPI
              </span>
            </div>

            <div className="space-y-3">
              {displayVipPlans.map((plan) => (
                <div
                  key={plan.id}
                  className="rounded-2xl border border-violet-100 bg-white p-4 shadow-sm dark:border-amber-400/35 dark:bg-[#132038] dark:shadow-lg"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">{plan.name}</h3>
                      <p className="mt-0.5 text-[11px] font-semibold text-violet-600 dark:text-cyan-300">
                        {plan.durationDays} Days · Starts at VIP 1
                      </p>
                    </div>
                    <div className="rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1 font-mono-tabular text-sm font-black text-amber-800 dark:border-amber-300/40 dark:bg-amber-500/15 dark:text-amber-300">
                      ₹{plan.priceInr} INR
                    </div>
                  </div>
                  <ul className="mt-2.5 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {plan.perks.map((perk) => (
                      <li key={perk} className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    disabled={subscribingPlanId === plan.id}
                    onClick={async () => {
                      if (onSelectPlan) {
                        setSubscribingPlanId(plan.id);
                        try {
                          onClose();
                          await onSelectPlan(plan.id);
                        } finally {
                          setSubscribingPlanId(null);
                        }
                      } else {
                        onClose();
                        onRenewNow();
                      }
                    }}
                    className="mt-3.5 w-full rounded-xl bg-gradient-to-r from-[#EED08B] via-[#E3BA5F] to-[#D4A542] py-2.5 text-xs font-extrabold text-[#4D3206] shadow-md transition hover:brightness-105 disabled:opacity-50"
                  >
                    {subscribingPlanId === plan.id
                      ? 'Opening UPI Checkout...'
                      : `${isActive ? 'Renew / Extend' : 'Subscribe via UPI'} · ₹${plan.priceInr} INR`}
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : (
        <>
        {/* Scrollable Body */}
        <div className="zayro-scroll flex-1 overflow-y-auto px-4 pt-4 pb-5">
          {/* Metallic VIP Membership Card */}
          <div
            className={`relative overflow-hidden rounded-2xl border p-4 shadow-md ${
              isActive
                ? activeTierLevel === 20
                  ? 'border-purple-300/80 bg-gradient-to-br from-[#1C0D38] via-[#3B1768] to-[#0A0812] text-white'
                  : activeTierLevel === 19
                    ? 'border-rose-300/80 bg-gradient-to-br from-[#4B0B1E] via-[#7A102B] to-[#23060E] text-white'
                    : 'border-amber-300/80 bg-gradient-to-br from-[#2B1F4E] via-[#3B2667] to-[#17122B] text-white'
                : 'border-slate-300/80 bg-gradient-to-br from-[#D6D8DC] via-[#C3C6CC] to-[#AEAFB4] text-slate-800'
            }`}
          >
            {/* Subtle watermark */}
            <div className="pointer-events-none absolute right-4 bottom-2 font-display text-4xl font-black tracking-widest opacity-10 select-none">
              VELOCITY
            </div>

            <div className="relative z-10 flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <AvatarArt avatar={userProfile} size={48} />
                <div className="min-w-0">
                  <div
                    className={`font-display truncate text-base font-black tracking-tight ${isActive ? activeShiningClass : ''}`}
                    style={
                      isActive
                        ? activeConfig?.nameColor && !activeShiningClass
                          ? { color: activeConfig.nameColor }
                          : getVipNameStyle(activeTierLevel)
                        : undefined
                    }
                  >
                    {userProfile.name}
                  </div>
                  <div
                    className={`mt-0.5 font-mono-tabular text-[11px] font-semibold ${
                      isActive ? 'text-amber-200/90' : 'text-slate-600'
                    }`}
                  >
                    {formattedExpiry}
                  </div>
                </div>
              </div>

              {/* Right Hexagonal Shield VIP Badge */}
              {isActive ? (
                activeConfig?.badgeUrl ? (
                  <img
                    src={activeConfig.badgeUrl}
                    alt={`VIP ${activeTierLevel}`}
                    className="h-14 w-auto shrink-0 object-contain drop-shadow"
                  />
                ) : (
                  <VipBadgeArt level={activeTierLevel} size={58} />
                )
              ) : (
                <div
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-white/75 bg-gradient-to-b from-slate-300 to-slate-400 shadow-inner"
                  style={{
                    clipPath: 'polygon(50% 0%, 95% 25%, 95% 75%, 50% 100%, 5% 75%, 5% 25%)',
                  }}
                >
                  <span className="font-display text-xl font-black text-white drop-shadow">
                    V1
                  </span>
                </div>
              )}
            </div>

            {/* Growth & Tier Progress */}
            <div className="relative z-10 mt-4">
              <div
                className={`flex items-center gap-1.5 text-xs font-bold ${
                  isActive ? 'text-amber-100' : 'text-slate-600'
                }`}
              >
                <span>
                  Growth {vipGrowth >= 1000 ? `${Math.round((vipGrowth / (vipGrowth >= 1_000_000 ? 1_000_000 : 1_000)) * 10) / 10}${vipGrowth >= 1_000_000 ? 'M' : 'K'}` : vipGrowth.toLocaleString()}
                  {!isMaxVipReached && (
                    <span className="opacity-75">
                      {' / '}
                      {targetGrowth >= 1_000_000
                        ? `${Math.round((targetGrowth / 1_000_000) * 10) / 10}M`
                        : `${Math.round((targetGrowth / 1_000) * 10) / 10}K`}
                    </span>
                  )}
                </span>
                <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-current text-[9px] opacity-75">
                  ?
                </span>
              </div>

              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/40">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    isActive
                      ? 'bg-gradient-to-r from-amber-300 via-yellow-400 to-orange-400'
                      : 'bg-white'
                  }`}
                  style={{ width: `${isActive ? progressPct : Math.min(28, progressPct)}%` }}
                />
              </div>

              <div className="mt-1.5 flex items-center justify-between text-[11px] font-bold">
                <span className={isActive ? 'text-amber-200' : 'text-slate-600'}>
                  V{activeTierLevel}
                </span>
                <span className={isActive ? 'text-amber-100/90' : 'text-slate-600'}>
                  {isActive
                    ? isMaxVipReached
                      ? 'MAX LEVEL'
                      : activeConfig?.title || currentTier.title
                    : 'The privilege is unavailable'}
                </span>
                <span className={isActive ? 'text-amber-200' : 'text-slate-600'}>
                  {isMaxVipReached ? 'MAX LEVEL' : nextTier ? `V${nextTier.level}` : 'MAX LEVEL'}
                </span>
              </div>
            </div>
          </div>

          {/* Active VIP Bonus Coin Claim Banner */}
          {isActive && activeConfig && activeConfig.bonusCoins > 0 && onClaimVipBonus && (
            <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-amber-300/80 bg-gradient-to-r from-amber-50 to-yellow-100/80 px-3.5 py-2.5 shadow-sm">
              <div className="min-w-0">
                <div className="text-xs font-black text-amber-950">
                  VIP {activeTierLevel} Bonus · +{activeConfig.bonusCoins.toLocaleString()} Coins
                </div>
                <div className="text-[10px] font-semibold text-amber-800/90 capitalize">
                  {activeConfig.bonusCadence} VIP Reward · {activeConfig.title}
                </div>
              </div>
              <button
                type="button"
                disabled={!canClaimBonus || claimingBonus}
                onClick={async () => {
                  setClaimingBonus(true);
                  setBonusFeedback(null);
                  try {
                    const res = await onClaimVipBonus(activeTierLevel);
                    if (res && typeof res === 'object' && 'message' in res) {
                      setBonusFeedback(res.message);
                    }
                  } finally {
                    setClaimingBonus(false);
                  }
                }}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                  bonusAlreadyClaimed
                    ? 'border border-emerald-400/60 bg-emerald-100 text-emerald-800'
                    : 'bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 shadow hover:brightness-105 disabled:opacity-50'
                }`}
              >
                {bonusAlreadyClaimed ? '✓ Claimed' : claimingBonus ? 'Claiming...' : 'Claim Coins'}
              </button>
            </div>
          )}
          {bonusFeedback && (
            <div className="mt-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-center text-[11px] font-bold text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-950/40 dark:text-emerald-200">
              {bonusFeedback}
            </div>
          )}

          {/* Privileges Heading */}
          <div className="mt-5 text-center">
            <div className="inline-flex items-center gap-2.5">
              <span className="h-[2px] w-4 rounded-full bg-amber-400/75" />
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                VIP Privileges
              </h3>
              <span className="h-[2px] w-4 rounded-full bg-amber-400/75" />
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              The higher your VIP level is, the more privileges you get.
            </p>
          </div>

          {/* 3x4 Privilege Grid */}
          <div className="mt-4 grid grid-cols-3 gap-x-2 gap-y-4">
            {VIP_PRIVILEGE_ITEMS.map((priv) => {
              const Icon = priv.icon;
              const unlocked = isActive && vipLevel >= priv.unlockLevel;
              return (
                <div
                  key={priv.id}
                  className="flex flex-col items-center text-center"
                >
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-full border transition ${
                      unlocked
                        ? 'border-amber-400 bg-gradient-to-b from-amber-100 to-amber-200 text-amber-700 shadow-sm dark:bg-amber-500/20 dark:from-amber-500/30 dark:to-amber-500/15 dark:text-amber-300'
                        : 'border-amber-200/70 bg-[#FAF3E1] text-amber-500/80 dark:border-white/10 dark:bg-white/5 dark:text-amber-300/60'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="mt-1.5 text-xs leading-tight font-bold text-slate-900 dark:text-slate-100">
                    {priv.title}
                  </div>
                  <div className="mt-0.5 text-[10px] leading-snug text-slate-400 dark:text-slate-400">
                    {priv.subtitle}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Active Level Bubbles & VIP Feature Unlocks Matrix */}
          {(activeConfig || vipFeatureUnlocks) && (
            <div className="mt-5 rounded-2xl border border-amber-300/30 bg-amber-50/60 p-3 dark:border-amber-400/25 dark:bg-white/[0.04]">
              <div className="mb-2 flex items-center justify-between">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-900 dark:text-amber-200">
                  VIP Exclusive Feature Unlocks
                </h4>
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                  {isActive ? `Active VIP ${vipLevel}` : 'Requires Active VIP'}
                </span>
              </div>

              {activeConfig && (activeConfig.roomChatBubbleUrl || activeConfig.privateChatBubbleUrl || activeConfig.roomEntryEffectId) && (
                <div className="mb-2.5 flex flex-wrap gap-1.5 text-[10px]">
                  {activeConfig.roomChatBubbleUrl && (
                    <span className="rounded-lg border border-amber-400/40 bg-amber-400/15 px-2 py-0.5 font-bold text-amber-900 dark:text-amber-200">
                      Room Chat Bubble Included
                    </span>
                  )}
                  {activeConfig.privateChatBubbleUrl && (
                    <span className="rounded-lg border border-cyan-400/40 bg-cyan-400/15 px-2 py-0.5 font-bold text-cyan-900 dark:text-cyan-200">
                      Private DM Bubble Included
                    </span>
                  )}
                  {activeConfig.roomEntryEffectId && (
                    <span className="rounded-lg border border-purple-400/40 bg-purple-400/15 px-2 py-0.5 font-bold text-purple-900 dark:text-purple-200">
                      Room Entry Effect Included
                    </span>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {[
                  { key: 'customGifts2Monthly', label: '2 Custom Gifts / Month', min: vipFeatureUnlocks?.customGifts2Monthly ?? 11 },
                  { key: 'hideGuardList', label: 'Hide Guard List Privacy', min: vipFeatureUnlocks?.hideGuardList ?? 15 },
                  { key: 'customGifts3Monthly', label: '5 Custom Gifts / Month', min: vipFeatureUnlocks?.customGifts3Monthly ?? 16 },
                  { key: 'create2PermanentRooms', label: '2 Permanent Voice Rooms', min: vipFeatureUnlocks?.create2PermanentRooms ?? 17 },
                  { key: 'customFrame', label: 'One-Time Custom Frame', min: vipFeatureUnlocks?.customFrame ?? 17 },
                  { key: 'customOgPacketCover', label: 'Custom OG Packet & Rain', min: vipFeatureUnlocks?.customOgPacketCover ?? 18 },
                  { key: 'globalMoments', label: 'Global Moments Broadcast', min: vipFeatureUnlocks?.globalMoments ?? 19 },
                  { key: 'customTitleOnProfile', label: 'Personal Custom Title', min: vipFeatureUnlocks?.customTitleOnProfile ?? 20 },
                  { key: 'customUserId', label: 'Custom 5-Digit Numeric ID', min: vipFeatureUnlocks?.customUserId ?? 20 },
                  { key: 'vip20RoomProtection', label: 'Room Protection & Direct Mic', min: vipFeatureUnlocks?.vip20RoomProtection ?? 20 },
                  { key: 'vip20TopUpDiscount10', label: 'Permanent 10% Top-Up Off', min: vipFeatureUnlocks?.vip20TopUpDiscount10 ?? 20 },
                ].map((feat) => {
                  const isUnlocked = isActive && vipLevel >= feat.min;
                  return (
                    <div
                      key={feat.key}
                      className={`flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-1.5 ${
                        isUnlocked
                          ? 'border-emerald-400/50 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
                          : 'border-slate-200 bg-white/70 text-slate-600 dark:border-white/10 dark:bg-black/20 dark:text-slate-400'
                      }`}
                    >
                      <span className="truncate font-semibold">{feat.label}</span>
                      <span className="shrink-0 rounded-md bg-black/10 px-1.5 py-0.5 text-[9px] font-black dark:bg-white/10">
                        {isUnlocked ? '✓' : `VIP ${feat.min}`}
                      </span>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setViewMode('benefits')}
                className="mt-3 min-h-[42px] w-full rounded-xl bg-gradient-to-r from-[#2B1F4E] via-[#4C1D95] to-[#1E1B4B] px-3.5 text-xs font-extrabold text-amber-200 shadow transition hover:brightness-110"
              >
                Open VIP Benefits &amp; Customization Controls
              </button>
            </div>
          )}

          {/* V1–V20 Badge Tiers Showcase */}
          <div className="mt-6">
            <div className="mb-2.5 flex items-center justify-between">
              <h4 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                VIP Badges (V1 – V20)
              </h4>
              <span className="text-[10px] font-bold text-violet-600 dark:text-amber-300">
                V19 Royal Crimson · V20 Cosmic Obsidian
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {VIP_TIERS.map((tier) => {
                const isCurrent = isActive && activeTierLevel === tier.level;
                const unlocked = isActive && activeTierLevel >= tier.level;
                return (
                  <div
                    key={tier.level}
                    className={`flex flex-col items-center rounded-xl border p-2 text-center ${
                      isCurrent
                        ? 'border-amber-400 bg-amber-50/90 dark:bg-amber-500/15'
                        : tier.level === 20
                          ? 'border-purple-400/50 bg-[#140B29] text-white'
                          : tier.level === 19
                            ? 'border-rose-400/50 bg-[#2E0A16] text-white'
                            : unlocked
                              ? 'border-violet-200 bg-white dark:border-white/15 dark:bg-white/5'
                              : 'border-slate-200 bg-slate-50/80 opacity-75 dark:border-white/10 dark:bg-white/[0.03]'
                    }`}
                  >
                    <VipBadgeArt level={tier.level} size={32} />
                    <span
                      className={`mt-1 text-[10px] font-black ${
                        tier.level >= 19 ? 'text-amber-200' : 'text-slate-800 dark:text-slate-100'
                      }`}
                      style={tier.level <= 18 ? getVipNameStyle(tier.level) : undefined}
                    >
                      V{tier.level}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sticky Bottom CTA Footer */}
        <footer className="flex items-center gap-3 border-t border-slate-200/80 bg-white px-4 py-3 dark:border-white/10 dark:bg-[#131C33]">
          <button
            type="button"
            onClick={() => {
              onClose();
              onSendToFriend?.();
            }}
            className="min-h-[44px] flex-1 rounded-full border-2 border-[#E3C16E] bg-white px-4 py-2 text-sm font-extrabold text-[#8A6214] transition hover:bg-amber-50 dark:bg-transparent dark:text-amber-200 dark:hover:bg-amber-500/10"
          >
            Send to Friend
          </button>
          <button
            type="button"
            onClick={() => {
              if (onSelectPlan) {
                setViewMode('subscribe');
              } else {
                onClose();
                onRenewNow();
              }
            }}
            className="min-h-[44px] flex-[1.35] rounded-full bg-gradient-to-r from-[#EED08B] via-[#E3BA5F] to-[#D4A542] px-4 py-2 text-sm font-extrabold text-[#4D3206] shadow-md transition hover:brightness-105"
          >
            {isActive ? 'Renew Now' : 'Activate VIP'}
          </button>
        </footer>
        </>
        )}
      </div>
    </div>
  );
};
