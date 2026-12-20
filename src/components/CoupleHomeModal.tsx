import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  Gift,
  HeartCrack,
  ImagePlus,
  MoreHorizontal,
  Plus,
  X,
} from 'lucide-react';
import { SHOP_ITEMS } from '../data/zayroData';
import { AvatarArt } from '../graphics/AvatarArt';
import { RingSpriteArt } from '../graphics/SpriteArtwork';
import type { AvatarConfig, CpPartnerInfo, PublicUserProfile, ShopItem } from '../types';
import { uploadImageAsset } from '../utils/mediaUpload';

interface CoupleHomeModalProps {
  isOpen: boolean;
  ownerAvatar: AvatarConfig;
  ownerVipLevel: number;
  ownerCharm: number;
  cpPartner: CpPartnerInfo | null;
  ringNumbers: number[];
  blessingCount?: number;
  isSelf: boolean;
  equippedRingId?: string;
  ringCpRemainingById?: Record<string, number>;
  authToken?: string | null;
  onClose: () => void;
  onEquipRing?: (item: ShopItem) => void;
  onOpenRingShop?: () => void;
  onInspectPartner?: (profile: PublicUserProfile) => void;
  onInspectPartnerById?: (uid: string) => void;
  onCpUpdated?: () => void;
}

interface RecentCpGift {
  id?: string | number;
  giftName?: string;
  senderName?: string;
  quantity?: number;
  costCoins?: number;
  createdAt?: string;
}

const RING_CATALOG = SHOP_ITEMS.filter((i) => i.category === 'ring');

function formatCoupleDate(iso?: string): string {
  if (!iso) return new Date().toLocaleDateString('en-GB');
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function computeTogetherDays(iso?: string): number {
  if (!iso) return 1;
  const start = new Date(iso).getTime();
  if (Number.isNaN(start)) return 1;
  return Math.max(1, Math.floor((Date.now() - start) / 86_400_000) + 1);
}

export const CoupleHomeModal: React.FC<CoupleHomeModalProps> = ({
  isOpen,
  ownerAvatar,
  cpPartner,
  ringNumbers,
  isSelf,
  equippedRingId,
  authToken = null,
  onClose,
  onEquipRing,
  onOpenRingShop,
  onInspectPartner,
  onInspectPartnerById,
  onCpUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<'ring-box' | 'recent-gifts'>('ring-box');
  const [notice, setNotice] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showBreakConfirm, setShowBreakConfirm] = useState(false);
  const [breakingCp, setBreakingCp] = useState(false);
  const [bgUploading, setBgUploading] = useState(false);
  const [selectedRingNum, setSelectedRingNum] = useState<number | null>(null);
  const [equippingRing, setEquippingRing] = useState(false);

  const [serverIsPartner, setServerIsPartner] = useState<boolean>(isSelf);
  const [serverRingNum, setServerRingNum] = useState<number | null>(cpPartner?.ringNumber ?? null);
  const [serverRingNumbers, setServerRingNumbers] = useState<number[]>(ringNumbers);
  const [customBgUrl, setCustomBgUrl] = useState<string | null>(cpPartner?.customBackgroundUrl ?? null);
  const [recentGifts, setRecentGifts] = useState<RecentCpGift[]>([]);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const ownerId = ownerAvatar.publicId || ownerAvatar.uid;
    if (!ownerId) return;
    let active = true;
    fetch(`/api/cp/relationship/${encodeURIComponent(ownerId)}`, {
      credentials: 'include',
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: {
            ok?: boolean;
            hasActiveCp?: boolean;
            isPartner?: boolean;
            ringNumber?: number;
            ownedRingNumbers?: number[];
            customBackgroundUrl?: string | null;
            recentGifts?: RecentCpGift[];
          } | null
        ) => {
          if (!active || !d?.ok) return;
          setServerIsPartner(Boolean(d.isPartner || isSelf));
          if (typeof d.ringNumber === 'number' && d.ringNumber > 0) {
            setServerRingNum(d.ringNumber);
          }
          if (Array.isArray(d.ownedRingNumbers)) {
            setServerRingNumbers(d.ownedRingNumbers);
          }
          if (d.customBackgroundUrl !== undefined) {
            setCustomBgUrl(d.customBackgroundUrl || null);
          }
          if (Array.isArray(d.recentGifts)) {
            setRecentGifts(d.recentGifts);
          }
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, ownerAvatar.publicId, ownerAvatar.uid, authToken, isSelf]);

  if (!isOpen) return null;

  const canManageCp = Boolean(serverIsPartner && cpPartner);
  const equippedRingCatalogItem = equippedRingId
    ? RING_CATALOG.find((r) => r.id === equippedRingId)
    : undefined;
  const activeRingNum =
    serverRingNum ??
    cpPartner?.ringNumber ??
    equippedRingCatalogItem?.ringNumber ??
    ringNumbers[0] ??
    1;

  const effectiveRings = Array.from(
    new Set([
      ...ringNumbers,
      ...serverRingNumbers,
      ...(equippedRingCatalogItem?.ringNumber ? [equippedRingCatalogItem.ringNumber] : []),
      ...(cpPartner?.ringNumber ? [cpPartner.ringNumber] : []),
      ...(serverRingNum ? [serverRingNum] : []),
    ])
  ).sort((a, b) => a - b);

  const partnerAvatar: AvatarConfig = cpPartner
    ? {
        id: cpPartner.partnerAvatarId || cpPartner.partnerUid,
        uid: cpPartner.partnerUid,
        name: cpPartner.partnerName,
        handle: `@${cpPartner.partnerName.toLowerCase().replace(/\s+/g, '')}`,
        photoUrl: cpPartner.partnerPhotoUrl ?? undefined,
        skinTone: '#D69E76',
        hairColor: '#1E293B',
        robeColor: '#7C3AED',
        accentColor: '#DDD6FE',
        ornament: 'lotus',
      }
    : ownerAvatar;

  const daysTogether = computeTogetherDays(cpPartner?.since);
  const dateLabel = formatCoupleDate(cpPartner?.since);

  const showTransient = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 2800);
  };

  const handleSetRing = async (ringNum: number) => {
    if (!canManageCp || equippingRing) return;
    const item = RING_CATALOG.find((r) => r.ringNumber === ringNum);
    setEquippingRing(true);
    try {
      const resp = await fetch('/api/cp/ring', {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          ringNumber: ringNum,
          ringItemId: item?.id ?? `ring-${ringNum}`,
          ringName: item?.name ?? `Ring ${ringNum}`,
        }),
      });
      const d = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !d.ok) {
        showTransient(d.error || 'Could not update CP ring.');
        return;
      }
      setServerRingNum(ringNum);
      setSelectedRingNum(null);
      if (item && onEquipRing) {
        onEquipRing(item);
      }
      onCpUpdated?.();
      showTransient(`Equipped ${item?.name || `Ring #${ringNum}`} for both CP profiles!`);
    } catch {
      showTransient('Network error updating CP ring.');
    } finally {
      setEquippingRing(false);
    }
  };

  const handleBackgroundFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canManageCp) return;
    setMenuOpen(false);
    setBgUploading(true);
    try {
      const uploadedUrl = await uploadImageAsset(file, {
        authToken,
        maxDim: 1280,
        quality: 0.84,
        maxCompressedBytes: 750_000,
      });
      const resp = await fetch('/api/cp/background', {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ customBackgroundUrl: uploadedUrl }),
      });
      const d = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        customBackgroundUrl?: string | null;
        error?: string;
      };
      if (!resp.ok || !d.ok) {
        showTransient(d.error || 'Could not save custom background.');
        return;
      }
      setCustomBgUrl(d.customBackgroundUrl || uploadedUrl);
      onCpUpdated?.();
      showTransient('Custom CP background saved!');
    } catch (err) {
      showTransient(err instanceof Error ? err.message : 'Failed to upload background.');
    } finally {
      setBgUploading(false);
    }
  };

  const handleConfirmBreakCp = async () => {
    if (!canManageCp || breakingCp) return;
    setBreakingCp(true);
    try {
      const resp = await fetch('/api/cp/break', {
        method: 'POST',
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      const d = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !d.ok) {
        showTransient(d.error || 'Could not end CP relationship.');
        return;
      }
      setShowBreakConfirm(false);
      onCpUpdated?.();
      onClose();
    } catch {
      showTransient('Network error ending CP relationship.');
    } finally {
      setBreakingCp(false);
    }
  };

  const handleOpenPartnerFullProfile = () => {
    if (!cpPartner) return;
    if (onInspectPartnerById) {
      onClose();
      onInspectPartnerById(cpPartner.partnerUid);
      return;
    }
    if (!onInspectPartner) return;
    onClose();
    onInspectPartner({
      avatar: {
        ...partnerAvatar,
        uid: cpPartner.partnerUid,
        name: cpPartner.partnerName,
        cpPartner: {
          partnerUid: ownerAvatar.uid,
          partnerName: ownerAvatar.name,
          partnerAvatarId: ownerAvatar.id,
          ringNumber: activeRingNum,
          ringName: cpPartner.ringName,
          since: cpPartner.since,
          cpCharm: cpPartner.cpCharm,
          cpLevel: cpPartner.cpLevel,
        },
      },
      vipLevel: 0,
      charm: cpPartner.cpCharm ?? 0,
      ringNumber: activeRingNum,
    });
  };

  const backgroundStyle = customBgUrl
    ? { backgroundImage: `url(${customBgUrl})` }
    : {
        backgroundImage:
          'radial-gradient(circle at 50% 22%, rgba(167,139,250,0.34) 0%, rgba(76,29,149,0.22) 26%, rgba(15,10,36,0.0) 54%), radial-gradient(circle at 82% 18%, rgba(251,207,232,0.18) 0%, transparent 40%), linear-gradient(180deg, #161036 0%, #1F1545 52%, #0E0A1F 100%)',
      };

  return (
    <div className="fixed inset-0 z-[75] flex flex-col overflow-hidden bg-[#0E0A1F] text-white">
      <input
        ref={bgFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleBackgroundFileChange(e)}
      />

      {/* Upper Customizable Sanctuary Hero (Strictly scoped to this CP page) */}
      <div
        className="relative flex min-h-[300px] shrink-0 flex-col justify-between bg-cover bg-center px-4 pt-[max(0.9rem,env(safe-area-inset-top))] pb-6"
        style={backgroundStyle}
      >
        {/* Subtle dark vignette for legibility */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-black/25 to-[#1D1540]/95"
        />

        {/* Top Bar: Back arrow, Title, Three-Dot Menu (partners only) */}
        <div className="relative z-20 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm transition hover:bg-black/60 active:scale-95"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <h1 className="font-display text-lg font-black tracking-tight text-white drop-shadow">
              My Home
            </h1>
          </div>

          {canManageCp && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="CP Options"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm transition hover:bg-black/60 active:scale-95"
              >
                <MoreHorizontal className="h-5 w-5" />
              </button>

              {menuOpen && (
                <div className="absolute top-11 right-0 z-30 w-48 overflow-hidden rounded-2xl border border-white/15 bg-[#1B1436]/98 shadow-2xl backdrop-blur-md">
                  <button
                    type="button"
                    disabled={bgUploading}
                    onClick={() => bgFileInputRef.current?.click()}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-bold text-slate-100 transition hover:bg-white/10 disabled:opacity-50"
                  >
                    <ImagePlus className="h-4 w-4 text-pink-300" />
                    <span>{bgUploading ? 'Uploading...' : 'Custom Background'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setShowBreakConfirm(true);
                    }}
                    className="flex w-full items-center gap-2.5 border-t border-white/10 px-3.5 py-2.5 text-left text-xs font-bold text-rose-300 transition hover:bg-rose-500/15"
                  >
                    <HeartCrack className="h-4 w-4" />
                    <span>Break CP</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Date Pill */}
        {cpPartner && (
          <div className="relative z-10 mx-auto mt-3 rounded-full bg-black/45 px-4 py-1 text-center text-[11px] font-semibold text-white/95 backdrop-blur-sm">
            {isSelf ? 'You' : ownerAvatar.name} and{' '}
            <span className="font-extrabold italic">{cpPartner.partnerName}</span> became a couple on{' '}
            {dateLabel}
          </div>
        )}

        {/* Twin Overlapping Avatars + Selected Ring Centered Between Them + Days Together (NO Love / Blessing counters) */}
        <div className="relative z-10 mt-auto pt-10">
          {cpPartner ? (
            <div>
              <div className="flex items-center">
                <div className="relative flex items-center">
                  <div className="overflow-hidden rounded-full border-[2.5px] border-white/90 shadow-lg">
                    <AvatarArt
                      avatar={{ ...ownerAvatar, equippedFrameId: null, seatFrameNumber: undefined }}
                      size={58}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenPartnerFullProfile}
                    title={`View ${cpPartner.partnerName}'s profile`}
                    className="-ml-3 overflow-hidden rounded-full border-[2.5px] border-white/90 shadow-lg transition hover:scale-105"
                  >
                    <AvatarArt
                      avatar={{ ...partnerAvatar, equippedFrameId: null, seatFrameNumber: undefined }}
                      size={58}
                    />
                  </button>
                  <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_4px_10px_rgba(0,0,0,0.6)]">
                    <RingSpriteArt ringNumber={activeRingNum} size={46} alt={cpPartner.ringName} />
                  </div>
                </div>
              </div>
              <p className="mt-2.5 text-xs font-bold text-white drop-shadow">
                We have been married for{' '}
                <span className="font-mono-tabular text-amber-300">{daysTogether}</span>{' '}
                {daysTogether === 1 ? 'day' : 'days'}
              </p>
            </div>
          ) : (
            <div className="text-center">
              <div className="mx-auto inline-flex overflow-hidden rounded-full border-2 border-white/80">
                <AvatarArt
                  avatar={{ ...ownerAvatar, equippedFrameId: null, seatFrameNumber: undefined }}
                  size={60}
                />
              </div>
              <p className="mt-2 text-xs font-semibold text-white/85">
                {ownerAvatar.name}&apos;s Ring Collection
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Dark-Purple Rounded Sheet: Ring Box | Recent gifts */}
      <div className="relative z-10 -mt-4 flex flex-1 flex-col overflow-hidden rounded-t-3xl bg-[#1D1540] shadow-[0_-10px_30px_rgba(0,0,0,0.45)]">
        {/* Tabs */}
        <div className="grid shrink-0 grid-cols-2 border-b border-white/10 pt-2">
          <button
            type="button"
            onClick={() => setActiveTab('ring-box')}
            className={`relative pb-3 text-sm font-extrabold transition ${
              activeTab === 'ring-box' ? 'text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Ring Box
            {activeTab === 'ring-box' && (
              <span className="absolute bottom-0 left-1/2 h-1 w-8 -translate-x-1/2 rounded-full bg-white" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('recent-gifts')}
            className={`relative pb-3 text-sm font-extrabold transition ${
              activeTab === 'recent-gifts' ? 'text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Recent gifts
            {activeTab === 'recent-gifts' && (
              <span className="absolute bottom-0 left-1/2 h-1 w-8 -translate-x-1/2 rounded-full bg-white" />
            )}
          </button>
        </div>

        {notice && (
          <div className="mx-4 mt-3 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-2 text-center text-xs font-bold text-amber-200">
            {notice}
          </div>
        )}

        {/* Scrollable Sheet Content */}
        <div className="flex-1 overflow-y-auto px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {activeTab === 'ring-box' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm font-bold text-slate-200">
                  Rings: <span className="font-mono-tabular text-white">{effectiveRings.length}</span>
                </span>
                {canManageCp && onOpenRingShop && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenRingShop();
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#FF6584] to-[#EC4899] px-4 py-1.5 text-xs font-extrabold text-white shadow transition hover:brightness-110 active:scale-95"
                  >
                    <Plus className="h-3.5 w-3.5 stroke-[2.6]" />
                    <span>Add ring</span>
                  </button>
                )}
              </div>

              {effectiveRings.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#140F2D] px-4 py-8 text-center text-xs text-slate-400">
                  No rings in the Ring Box yet.
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                  {effectiveRings.map((ringNum) => {
                    const meta = RING_CATALOG.find((r) => r.ringNumber === ringNum);
                    const isEquipped = ringNum === activeRingNum;
                    const isPicked = selectedRingNum === ringNum;
                    return (
                      <button
                        key={ringNum}
                        type="button"
                        onClick={() => {
                          if (!canManageCp) return;
                          setSelectedRingNum(isPicked ? null : ringNum);
                        }}
                        className={`relative flex aspect-square flex-col items-center justify-center rounded-2xl border-2 p-2.5 transition ${
                          isEquipped
                            ? 'border-amber-300/90 bg-[#2A2152] shadow-[0_0_12px_rgba(251,191,36,0.22)]'
                            : isPicked
                              ? 'border-pink-400 bg-[#241B4B]'
                              : 'border-white/10 bg-[#171133] hover:border-white/25'
                        } ${canManageCp ? 'cursor-pointer active:scale-95' : 'cursor-default'}`}
                      >
                        <RingSpriteArt
                          ringNumber={ringNum}
                          size={58}
                          alt={meta?.name || `Ring ${ringNum}`}
                        />
                        {isEquipped && (
                          <span className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-[#231400]">
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Partner Set Ring Action Bar */}
              {canManageCp && selectedRingNum !== null && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-400/35 bg-[#151030] p-3">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-extrabold text-white">
                      {RING_CATALOG.find((r) => r.ringNumber === selectedRingNum)?.name ||
                        `Ring #${selectedRingNum}`}
                    </div>
                    <div className="text-[10.5px] text-slate-400">
                      {selectedRingNum === activeRingNum
                        ? 'Currently displayed on both CP banners'
                        : 'Set as active ring on both CP banners'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={equippingRing || selectedRingNum === activeRingNum}
                    onClick={() => void handleSetRing(selectedRingNum)}
                    className="shrink-0 rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 px-4 py-1.5 text-xs font-black text-[#261600] transition hover:brightness-105 disabled:opacity-45"
                  >
                    {selectedRingNum === activeRingNum
                      ? 'Equipped'
                      : equippingRing
                        ? 'Saving...'
                        : 'Set Ring'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {recentGifts.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#140F2D] px-4 py-10 text-center">
                  <Gift className="h-7 w-7 text-purple-300/70" />
                  <p className="mt-2 text-xs font-semibold text-slate-300">No recent gifts yet</p>
                </div>
              ) : (
                recentGifts.map((g, idx) => (
                  <div
                    key={g.id ?? idx}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#151030] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-extrabold text-white">
                        {g.giftName || 'Gift'} {g.quantity && g.quantity > 1 ? `×${g.quantity}` : ''}
                      </div>
                      <div className="text-[10.5px] text-slate-400">
                        From {g.senderName || 'Partner'}
                      </div>
                    </div>
                    {typeof g.costCoins === 'number' && g.costCoins > 0 && (
                      <span className="shrink-0 font-mono-tabular text-xs font-bold text-amber-300">
                        {g.costCoins.toLocaleString()}
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Break CP Confirmation Dialog (strictly partners only) */}
      {showBreakConfirm && canManageCp && (
        <div
          onClick={() => !breakingCp && setShowBreakConfirm(false)}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm space-y-4 rounded-3xl border border-rose-500/35 bg-[#1B1436] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HeartCrack className="h-5 w-5 text-rose-400" />
                <h3 className="font-display text-base font-black">Break CP?</h3>
              </div>
              <button
                type="button"
                disabled={breakingCp}
                onClick={() => setShowBreakConfirm(false)}
                className="rounded-full bg-white/10 p-1 text-slate-300 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-slate-300">
              This will end your CP relationship with{' '}
              <span className="font-bold text-white">{cpPartner?.partnerName}</span> and remove the
              CP banner from both profiles. Your coins, rings, and inventory items remain safe.
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={breakingCp}
                onClick={() => setShowBreakConfirm(false)}
                className="flex-1 rounded-xl border border-white/15 bg-white/10 py-2.5 text-xs font-bold text-slate-100 hover:bg-white/15"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={breakingCp}
                onClick={() => void handleConfirmBreakCp()}
                className="flex-1 rounded-xl bg-rose-600 py-2.5 text-xs font-black text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {breakingCp ? 'Ending...' : 'Confirm Break CP'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
