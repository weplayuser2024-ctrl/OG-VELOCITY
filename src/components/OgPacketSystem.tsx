import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Crown,
  History,
  KeyRound,
  Lock,
  ShoppingBag,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type {
  OgPacketAdminConfig,
  OgPacketBagItem,
  OgPacketChatCardMeta,
  OgPacketContextType,
  OgPacketCoverStyle,
  OgPacketDetailView,
  OgPacketDistributionMode,
  OgPacketHistoryRecord,
  OgPacketPackage,
  OgPacketRainCompletedEvent,
  OgPacketTop5Entry,
} from '../types';
import { OG_PACKET_COVERS, OG_PACKET_DEFAULT_PACKAGES } from '../data/zayroData';
import { OgPacketEnvelopeArt } from '../graphics/SpriteArtwork';
import { apiFetch } from '../utils/apiClient';
import { formatCompactNumber } from '../utils/numberFormat';

// =============================================================================
// 1. OG PACKET SETTINGS / SEND MODAL (Personal Chat, Group Chat, Voice Room, Code)
// =============================================================================
interface OgPacketSendModalProps {
  open: boolean;
  defaultContext: OgPacketContextType;
  roomId?: string;
  roomLevel?: number;
  roomIsPublic?: boolean;
  targetUid?: string;
  targetName?: string;
  groupId?: string;
  groupName?: string;
  onClose: () => void;
  onOpenShop: () => void;
  onSent: (packet: OgPacketChatCardMeta, bag: OgPacketBagItem[]) => void;
}

export const OgPacketSendModal: React.FC<OgPacketSendModalProps> = ({
  open,
  defaultContext,
  roomId,
  roomLevel = 1,
  roomIsPublic = true,
  targetUid,
  targetName,
  groupId,
  groupName,
  onClose,
  onOpenShop,
  onSent,
}) => {
  const [bag, setBag] = useState<OgPacketBagItem[]>([]);
  const [packages, setPackages] = useState<OgPacketPackage[]>(OG_PACKET_DEFAULT_PACKAGES);
  const [config, setConfig] = useState<OgPacketAdminConfig | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [packetType, setPacketType] = useState<OgPacketContextType>(defaultContext);
  const [selectedPkgId, setSelectedPkgId] = useState<string>(OG_PACKET_DEFAULT_PACKAGES[0].id);
  const [blessing, setBlessing] = useState('');
  const [quantity, setQuantity] = useState<number>(defaultContext === 'personal_chat' ? 1 : 5);
  const [distributionMode, setDistributionMode] = useState<OgPacketDistributionMode>('random');
  const [coverStyle, setCoverStyle] = useState<OgPacketCoverStyle>('default');
  const [countdownSec, setCountdownSec] = useState<number>(10);
  const [globalNotify, setGlobalNotify] = useState<boolean>(false);

  useEffect(() => {
    if (!open) return;
    setPacketType(defaultContext);
    setQuantity(defaultContext === 'personal_chat' ? 1 : 5);
    setError(null);
    setLoading(true);
    Promise.all([
      apiFetch('/api/og-packet/bag').then((r) => r.json()),
      apiFetch('/api/og-packet/packages').then((r) => r.json()),
      apiFetch('/api/og-packet/config').then((r) => r.json()),
    ])
      .then(([bagRes, pkgRes, cfgRes]) => {
        const loadedBag: OgPacketBagItem[] = Array.isArray(bagRes?.bag) ? bagRes.bag : [];
        const loadedPkgs: OgPacketPackage[] =
          Array.isArray(pkgRes?.packages) && pkgRes.packages.length > 0
            ? pkgRes.packages
            : OG_PACKET_DEFAULT_PACKAGES;
        setBag(loadedBag);
        setPackages(loadedPkgs);
        if (cfgRes?.config) setConfig(cfgRes.config);
        const firstOwned = loadedBag[0]?.packageId || loadedPkgs[0]?.id || OG_PACKET_DEFAULT_PACKAGES[0].id;
        setSelectedPkgId(firstOwned);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open, defaultContext]);

  const bagCountByPkg = useMemo(() => {
    const m = new Map<string, number>();
    for (const item of bag) {
      m.set(item.packageId, item.quantity);
    }
    return m;
  }, [bag]);

  const selectedPkg = useMemo(
    () => packages.find((p) => p.id === selectedPkgId) || packages[0],
    [packages, selectedPkgId]
  );
  const ownedCount = selectedPkg ? bagCountByPkg.get(selectedPkg.id) ?? 0 : 0;
  const isVoiceContext = packetType === 'voice_room' || (packetType === 'code' && Boolean(roomId));
  const safeRoomLevel = Math.max(1, Number(roomLevel || 1));
  const isCoverLocked = (styleId: OgPacketCoverStyle) => {
    if (!isVoiceContext) return false;
    const def = OG_PACKET_COVERS.find((c) => c.id === styleId);
    const reqLvl = Number(def?.requiredRoomLevel ?? 1);
    return reqLvl > safeRoomLevel;
  };
  useEffect(() => {
    if (isCoverLocked(coverStyle)) {
      setCoverStyle('default');
    }
  }, [isVoiceContext, safeRoomLevel, coverStyle]);
  const canGlobalNotify =
    Boolean(roomId) &&
    roomIsPublic &&
    (config?.serverBannerEnabled !== false) &&
    Boolean(selectedPkg && selectedPkg.coinsAmount >= (config?.serverBannerMinCoins ?? 2_000_000));

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPkg) return;
    if (ownedCount < 1) {
      setError('No available OG Packet of this amount.');
      return;
    }
    if (isCoverLocked(coverStyle)) {
      const def = OG_PACKET_COVERS.find((c) => c.id === coverStyle);
      setError(`This OG Packet style unlocks at Room Level ${def?.requiredRoomLevel ?? 1}.`);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const resp = await apiFetch('/api/og-packet/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packetType,
          packageId: selectedPkg.id,
          totalQty: packetType === 'personal_chat' ? 1 : quantity,
          distributionMode: packetType === 'personal_chat' ? 'equal' : distributionMode,
          blessing: blessing.trim() || 'Time to celebrate!',
          coverStyle,
          countdownSec: packetType === 'voice_room' ? countdownSec : 0,
          globalNotify: canGlobalNotify ? globalNotify : false,
          roomId,
          targetUid,
          groupId,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error || 'Failed to send OG Packet.');
      }
      onSent(data.packet, data.bag || []);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send OG Packet.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/75 p-2 sm:items-center">
      <div className="relative max-h-[90vh] w-full max-w-[410px] overflow-y-auto rounded-2xl border border-amber-400/30 bg-[#101424] p-4 text-white shadow-2xl">
        <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
          <div className="flex items-center gap-2">
            <OgPacketEnvelopeArt coverStyle={coverStyle} className="h-8 w-8 shrink-0" />
            <div>
              <h3 className="text-sm font-black tracking-wide text-amber-200">
                OG Packet Settings
              </h3>
              <p className="text-[11px] text-slate-400">
                {packetType === 'personal_chat'
                  ? `To ${targetName || 'Friend'}`
                  : packetType === 'group_chat'
                    ? `Group: ${groupName || 'Group Chat'}`
                    : packetType === 'code'
                      ? 'Code OG Packet (Unique Redeem Code)'
                      : 'Voice Room OG Packet'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-white/10 p-1.5 text-slate-300 hover:bg-white/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Packet Type Toggle (Normal vs Code inside Voice Room) */}
        {(defaultContext === 'voice_room' || defaultContext === 'code') && (
          <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-xl bg-white/5 p-1">
            <button
              type="button"
              onClick={() => setPacketType('voice_room')}
              className={`rounded-lg py-1.5 text-xs font-bold transition ${
                packetType === 'voice_room'
                  ? 'bg-gradient-to-r from-red-600 to-amber-500 text-white shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Normal Room Packet
            </button>
            <button
              type="button"
              onClick={() => setPacketType('code')}
              disabled={config?.allowCodePacket === false}
              className={`rounded-lg py-1.5 text-xs font-bold transition ${
                packetType === 'code'
                  ? 'bg-gradient-to-r from-purple-600 to-amber-500 text-white shadow'
                  : 'text-slate-300 hover:text-white disabled:opacity-40'
              }`}
            >
              Code Packet
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Amount & Bag Selection */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200">
                Select Amount from OG Packet Bag
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenShop();
                }}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 hover:underline"
              >
                <ShoppingBag className="h-3 w-3" />
                Buy Packets
              </button>
            </div>
            {loading ? (
              <div className="py-4 text-center text-xs text-slate-400">Loading your Bag...</div>
            ) : (
              <div className="grid grid-cols-3 gap-1.5">
                {packages.map((pkg) => {
                  const qty = bagCountByPkg.get(pkg.id) ?? 0;
                  const active = selectedPkg?.id === pkg.id;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => {
                        setSelectedPkgId(pkg.id);
                        setError(null);
                      }}
                      className={`relative rounded-xl border p-2 text-left transition ${
                        active
                          ? 'border-amber-400 bg-amber-500/15'
                          : 'border-white/10 bg-white/5 hover:border-white/25'
                      }`}
                    >
                      <div className="text-xs font-black text-amber-300">
                        {formatCompactNumber(pkg.coinsAmount)}
                      </div>
                      <div
                        className={`mt-0.5 text-[10px] font-semibold ${
                          qty > 0 ? 'text-emerald-300' : 'text-slate-400'
                        }`}
                      >
                        Bag: ×{qty}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
            {!loading && ownedCount < 1 && (
              <div className="mt-2 flex items-center justify-between rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-200">
                <span>No available OG Packet of this amount.</span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenShop();
                  }}
                  className="shrink-0 rounded-lg bg-amber-400 px-2 py-1 text-[10px] font-black text-slate-950"
                >
                  Open Shop
                </button>
              </div>
            )}
          </div>

          {/* Blessing Words */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-bold text-slate-200">Blessing Words</label>
              <span className="text-[10px] text-slate-400">{blessing.length}/50</span>
            </div>
            <input
              type="text"
              maxLength={50}
              value={blessing}
              onChange={(e) => setBlessing(e.target.value.slice(0, 50))}
              placeholder="Time to celebrate!"
              className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          {/* Quantity & Distribution */}
          {packetType !== 'personal_chat' && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-200">Quantity</label>
                <input
                  type="number"
                  min={1}
                  max={config?.maxPacketQuantity ?? 100}
                  value={quantity}
                  onChange={(e) =>
                    setQuantity(
                      Math.max(1, Math.min(config?.maxPacketQuantity ?? 100, Number(e.target.value || 1)))
                    )
                  }
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs font-bold text-white focus:border-amber-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-200">Distribution</label>
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/30 p-1">
                  {(['random', 'equal'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setDistributionMode(mode)}
                      className={`rounded-lg py-1.5 text-[11px] font-bold capitalize transition ${
                        distributionMode === mode
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-300'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 5 Cover Variants */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-200">
              OG Packet Cover
            </label>
            <div className="grid grid-cols-5 gap-1.5">
              {OG_PACKET_COVERS.map((c) => {
                const locked = isCoverLocked(c.id);
                const selected = coverStyle === c.id && !locked;
                const reqLvl = Number(c.requiredRoomLevel ?? 1);
                return (
                  <button
                    key={c.id}
                    type="button"
                    disabled={locked}
                    onClick={() => {
                      if (locked) {
                        setError(`${c.label} unlocks at Room Level ${reqLvl}.`);
                        return;
                      }
                      setCoverStyle(c.id);
                      setError(null);
                    }}
                    title={locked ? `Unlocks at Room Level ${reqLvl}` : c.label}
                    className={`relative flex flex-col items-center rounded-xl border p-1.5 transition ${
                      selected
                        ? 'border-amber-400 bg-amber-500/15'
                        : locked
                          ? 'cursor-not-allowed border-white/5 bg-black/35 opacity-60'
                          : 'border-white/10 bg-white/5 hover:border-white/25'
                    }`}
                  >
                    <div className="relative">
                      <OgPacketEnvelopeArt
                        coverStyle={c.id}
                        className={`h-9 w-9 ${locked ? 'grayscale-[55%]' : ''}`}
                      />
                      {locked && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center rounded-md bg-black/55">
                          <Lock className="h-3.5 w-3.5 text-amber-300" />
                          <span className="mt-0.5 text-[7.5px] font-black leading-none text-amber-200">
                            Lv.{reqLvl}
                          </span>
                        </div>
                      )}
                    </div>
                    <span className="mt-1 truncate text-[9px] font-semibold text-slate-200">
                      {c.label.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Voice Room Countdown & Global Server Notification */}
          {packetType === 'voice_room' && (
            <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
              <div>
                <span className="mb-1 block text-[11px] font-bold text-slate-200">
                  Rain Countdown Timer
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { sec: 10, label: '10s' },
                    { sec: 30, label: '30s' },
                    { sec: 60, label: '1m' },
                  ].map((opt) => (
                    <button
                      key={opt.sec}
                      type="button"
                      onClick={() => setCountdownSec(opt.sec)}
                      className={`rounded-lg py-1.5 text-xs font-bold transition ${
                        countdownSec === opt.sec
                          ? 'bg-red-500 text-white'
                          : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {isVoiceContext && (
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <div className="pr-2">
                <div className="text-xs font-bold text-amber-200">
                  Global Server Notification
                </div>
                <div className="text-[10px] text-slate-400">
                  {!roomIsPublic
                    ? 'Unavailable for locked or private rooms'
                    : 'Broadcast join banner across the whole server'}
                </div>
              </div>
              <button
                type="button"
                disabled={!canGlobalNotify}
                onClick={() => setGlobalNotify((v) => !v)}
                className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                  globalNotify && canGlobalNotify ? 'bg-amber-400' : 'bg-white/15'
                } disabled:opacity-40`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${
                    globalNotify && canGlobalNotify ? 'left-5' : 'left-0.5'
                  }`}
                />
              </button>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/15 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || ownedCount < 1}
            className="w-full rounded-xl bg-gradient-to-r from-red-600 via-orange-500 to-amber-400 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-lg transition active:scale-[0.99] disabled:opacity-50"
          >
            {submitting
              ? 'Sending OG Packet...'
              : `Send ${selectedPkg ? formatCompactNumber(selectedPkg.coinsAmount) : ''} OG Packet`}
          </button>
        </form>
      </div>
    </div>
  );
};

// =============================================================================
// 2. COMPACT OG PACKET CHAT CARD (Personal Chat, Group Chat, Voice Room Chat)
// =============================================================================
interface OgPacketChatCardProps {
  packet: OgPacketChatCardMeta;
  onOpen: (packet: OgPacketChatCardMeta) => void;
}

export const OgPacketChatCard: React.FC<OgPacketChatCardProps> = ({ packet, onOpen }) => {
  const [nowMs, setNowMs] = useState(Date.now());
  const rainMs = packet.rainStartsAt ? new Date(packet.rainStartsAt).getTime() : 0;
  const countdownLeft =
    packet.status === 'countdown' && rainMs > nowMs
      ? Math.ceil((rainMs - nowMs) / 1000)
      : 0;

  useEffect(() => {
    if (packet.status !== 'countdown' || !rainMs || rainMs <= Date.now()) return;
    const id = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(id);
  }, [packet.status, rainMs]);

  const coverMeta =
    OG_PACKET_COVERS.find((c) => c.id === packet.coverStyle) || OG_PACKET_COVERS[0];
  const isDone =
    packet.claimedByMe ||
    packet.status === 'fully_claimed' ||
    packet.status === 'expired';

  const statusText = packet.claimedByMe
    ? `Claimed ${packet.myClaimAmount ? `+${formatCompactNumber(packet.myClaimAmount)}` : ''}`
    : packet.status === 'fully_claimed'
      ? 'All Claimed'
      : packet.status === 'expired'
        ? 'Expired'
        : countdownLeft > 0
          ? `Opens in ${countdownLeft}s`
          : 'Tap to Open';

  return (
    <button
      type="button"
      onClick={() => onOpen(packet)}
      className={`group w-full max-w-[260px] overflow-hidden rounded-2xl border text-left shadow-md transition active:scale-[0.98] ${
        isDone ? 'border-white/15 opacity-75' : 'border-amber-300/60'
      }`}
    >
      <div
        className="flex items-center gap-2.5 px-3 py-2.5"
        style={{ background: coverMeta.cardBg }}
      >
        {packet.customCoverUrl ? (
          <img
            src={packet.customCoverUrl}
            alt="Custom OG Packet Cover"
            className="h-12 w-10 shrink-0 rounded-lg border border-amber-300/60 object-cover shadow-md"
          />
        ) : (
          <OgPacketEnvelopeArt
            coverStyle={packet.coverStyle}
            className="h-11 w-11 shrink-0 drop-shadow-md"
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-extrabold text-white">
            {packet.blessing || 'Time to celebrate!'}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-bold text-amber-100">
            <span>{statusText}</span>
            <span className="opacity-70">·</span>
            <span>{formatCompactNumber(packet.totalCoins)}</span>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between bg-[#15192b] px-3 py-1 text-[10px] font-semibold text-slate-300">
        <span className="flex items-center gap-1">
          <Sparkles className="h-3 w-3 text-amber-300" />
          OG Packet
        </span>
        <span>
          {packet.packetType === 'code'
            ? 'Code Packet'
            : `${packet.claimedQty}/${packet.totalQty} Claimed`}
        </span>
      </div>
    </button>
  );
};

// =============================================================================
// 3. OG PACKET OPEN & CLAIM DETAILS POPUP (Lucky User Highlight)
// =============================================================================
interface OgPacketDetailModalProps {
  packetId: string | null;
  onClose: () => void;
  onClaimed?: (detail: OgPacketDetailView) => void;
}

export const OgPacketDetailModal: React.FC<OgPacketDetailModalProps> = ({
  packetId,
  onClose,
  onClaimed,
}) => {
  const [detail, setDetail] = useState<OgPacketDetailView | null>(null);
  const [loading, setLoading] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [justClaimedCoins, setJustClaimedCoins] = useState<number | null>(null);

  const loadDetail = async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const resp = await apiFetch(`/api/og-packet/${encodeURIComponent(id)}`);
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || 'Failed to load OG Packet.');
      setDetail(data.detail);
      if (data.detail?.packet?.redeemCode) {
        setCodeInput(data.detail.packet.redeemCode);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load OG Packet.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!packetId) {
      setDetail(null);
      setJustClaimedCoins(null);
      return;
    }
    void loadDetail(packetId);
  }, [packetId]);

  if (!packetId) return null;

  const pkt = detail?.packet;
  const canOpen =
    pkt &&
    !pkt.claimedByMe &&
    pkt.status === 'active' &&
    pkt.claimedQty < pkt.totalQty;

  const handleOpenPacket = async () => {
    if (!pkt) return;
    setClaiming(true);
    setError(null);
    try {
      const resp = await apiFetch(`/api/og-packet/${encodeURIComponent(pkt.packetId)}/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: codeInput.trim() || undefined }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || 'Could not claim OG Packet.');
      setDetail(data.detail);
      if (!data.alreadyClaimed) {
        setJustClaimedCoins(Number(data.coinsClaimed || 0));
      }
      onClaimed?.(data.detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Claim failed.');
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/80 p-3">
      <div className="relative max-h-[88vh] w-full max-w-[390px] overflow-y-auto rounded-2xl border border-amber-400/40 bg-[#111526] text-white shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 z-10 rounded-full bg-black/40 p-1.5 text-slate-200 hover:bg-black/70"
        >
          <X className="h-4 w-4" />
        </button>

        {loading && !pkt ? (
          <div className="p-8 text-center text-xs text-slate-300">Loading OG Packet...</div>
        ) : pkt ? (
          <>
            {/* Envelope Top Banner */}
            <div className="flex flex-col items-center bg-gradient-to-b from-red-700 via-red-800 to-[#111526] px-4 pb-4 pt-5 text-center">
              <OgPacketEnvelopeArt coverStyle={pkt.coverStyle} className="h-16 w-16" />
              <div className="mt-2 flex items-center gap-1.5 text-xs font-bold text-amber-200">
                {pkt.senderPhotoUrl && (
                  <img
                    src={pkt.senderPhotoUrl}
                    alt={pkt.senderName}
                    className="h-5 w-5 rounded-full border border-amber-300 object-cover"
                  />
                )}
                <span>{pkt.senderName}'s OG Packet</span>
              </div>
              <p className="mt-1 text-sm font-black text-white">
                {pkt.blessing || 'Time to celebrate!'}
              </p>

              {(justClaimedCoins || pkt.myClaimAmount) && (
                <div className="mt-2.5 rounded-xl border border-amber-300/60 bg-amber-400/20 px-4 py-1.5">
                  <span className="text-[11px] font-bold text-amber-200">You Grabbed </span>
                  <span className="text-base font-black text-yellow-300">
                    +{formatCompactNumber(justClaimedCoins || pkt.myClaimAmount || 0)}
                  </span>
                  <span className="text-[11px] font-bold text-amber-200"> OG Coins</span>
                </div>
              )}

              {pkt.redeemCode && (
                <div className="mt-2 flex items-center gap-2 rounded-lg border border-white/20 bg-black/35 px-3 py-1 text-xs">
                  <span className="font-mono font-bold text-amber-300">{pkt.redeemCode}</span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(pkt.redeemCode || '');
                      setCopiedCode(true);
                      setTimeout(() => setCopiedCode(false), 1500);
                    }}
                    className="text-slate-200 hover:text-amber-300"
                  >
                    {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>
              )}

              {canOpen && (
                <div className="mt-3 w-full max-w-[260px] space-y-2">
                  {pkt.packetType === 'code' && (
                    <input
                      type="text"
                      value={codeInput}
                      onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                      placeholder="Enter Redeem Code"
                      className="w-full rounded-xl border border-amber-300/40 bg-black/40 px-3 py-1.5 text-center font-mono text-xs font-bold uppercase text-white focus:outline-none"
                    />
                  )}
                  <button
                    type="button"
                    disabled={claiming}
                    onClick={handleOpenPacket}
                    className="w-full rounded-full bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-500 py-2.5 text-xs font-black uppercase tracking-wider text-[#451a03] shadow-lg transition active:scale-95 disabled:opacity-50"
                  >
                    {claiming ? 'Opening...' : 'Open OG Packet'}
                  </button>
                </div>
              )}

              {pkt.status === 'countdown' && (
                <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-black/40 px-3 py-1 text-[11px] font-bold text-amber-300">
                  <Clock className="h-3.5 w-3.5" />
                  Countdown active — wait for drop!
                </div>
              )}
              {pkt.status === 'expired' && (
                <div className="mt-2 text-[11px] font-bold text-slate-300">
                  Expired · Unclaimed coins refunded to sender
                </div>
              )}
            </div>

            {error && (
              <div className="mx-4 mt-2 rounded-xl border border-red-400/40 bg-red-500/15 px-3 py-2 text-xs text-red-200">
                {error}
              </div>
            )}

            {/* Claim Summary & Claimers List */}
            <div className="p-4">
              <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-slate-400">
                <span>
                  Claimed {pkt.claimedQty}/{pkt.totalQty} ({formatCompactNumber(pkt.totalCoins - pkt.remainingCoins)} / {formatCompactNumber(pkt.totalCoins)})
                </span>
                <span className="capitalize">{pkt.distributionMode}</span>
              </div>

              {detail?.claims.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-white/5 py-5 text-center text-xs text-slate-400">
                  No claims yet — be the first to grab!
                </div>
              ) : (
                <div className="space-y-1.5">
                  {detail?.claims.map((c) => {
                    const isLucky = c.isLucky || detail.luckyClaimerUid === c.claimerPublicId;
                    return (
                      <div
                        key={c.id}
                        className={`flex items-center justify-between rounded-xl border px-2.5 py-2 ${
                          isLucky
                            ? 'border-amber-400/60 bg-amber-500/10'
                            : 'border-white/10 bg-white/[0.03]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          {c.claimerPhotoUrl ? (
                            <img
                              src={c.claimerPhotoUrl}
                              alt={c.claimerName}
                              className="h-8 w-8 shrink-0 rounded-full object-cover"
                            />
                          ) : (
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-bold">
                              {c.claimerName.slice(0, 1).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-bold text-white">
                                {c.claimerName}
                              </span>
                              {isLucky && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                                  <Crown className="h-2.5 w-2.5" />
                                  Lucky User
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {new Date(c.claimedAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </div>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="text-xs font-black text-amber-300">
                            +{formatCompactNumber(c.coinsClaimed)}
                          </div>
                          <div className="text-[9px] text-slate-400">OG Coins</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="p-6 text-center text-xs text-red-300">
            {error || 'OG Packet not found.'}
          </div>
        )}
      </div>
    </div>
  );
};

// =============================================================================
// 4. CODE PACKET REDEEM MODAL
// =============================================================================
interface OgPacketCodeRedeemModalProps {
  open: boolean;
  onClose: () => void;
  onRedeemed: (detail: OgPacketDetailView) => void;
}

export const OgPacketCodeRedeemModal: React.FC<OgPacketCodeRedeemModalProps> = ({
  open,
  onClose,
  onRedeemed,
}) => {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    try {
      const resp = await apiFetch('/api/og-packet/redeem-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: trimmed }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || 'Invalid OG Packet code.');
      setCode('');
      onRedeemed(data.detail);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Code redemption failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/75 p-3">
      <div className="w-full max-w-[350px] rounded-2xl border border-amber-400/40 bg-[#121628] p-4 text-white shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-amber-300" />
            <h3 className="text-sm font-black text-amber-200">Redeem Code OG Packet</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-white/10 p-1 text-slate-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <form onSubmit={handleRedeem} className="space-y-3">
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="e.g. OGP-7X9K2M"
            className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2.5 text-center font-mono text-sm font-black tracking-widest text-amber-200 uppercase focus:border-amber-400 focus:outline-none"
          />
          {error && (
            <div className="rounded-xl border border-red-400/40 bg-red-500/15 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}
          <button
            type="submit"
            disabled={loading || !code.trim()}
            className="w-full rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 py-2.5 text-xs font-black uppercase text-slate-950 disabled:opacity-50"
          >
            {loading ? 'Claiming...' : 'Claim OG Packet'}
          </button>
        </form>
      </div>
    </div>
  );
};

// =============================================================================
// 5. TOP 5 OG PACKET GRABBERS VOICE ROOM CHAT CARD
// =============================================================================
interface OgPacketTop5ChatCardProps {
  packetId: string;
  senderName: string;
  totalCoins: number;
  grabbers: OgPacketTop5Entry[];
  onViewAll: (packetId: string) => void;
}

export const OgPacketTop5ChatCard: React.FC<OgPacketTop5ChatCardProps> = ({
  packetId,
  senderName,
  totalCoins,
  grabbers,
  onViewAll,
}) => {
  const rankBadgeStyle = (rank: number) => {
    if (rank === 1) return 'bg-gradient-to-r from-amber-300 to-yellow-500 text-slate-950';
    if (rank === 2) return 'bg-gradient-to-r from-slate-200 to-slate-400 text-slate-950';
    if (rank === 3) return 'bg-gradient-to-r from-amber-700 to-orange-500 text-white';
    return 'bg-white/10 text-slate-200';
  };

  return (
    <div className="my-1 w-full max-w-[295px] overflow-hidden rounded-2xl border border-amber-400/45 bg-gradient-to-b from-[#23102b] to-[#111525] p-2.5 text-white shadow-lg">
      <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1.5">
        <div className="flex items-center gap-1.5">
          <Crown className="h-3.5 w-3.5 text-amber-300" />
          <span className="text-[11px] font-black tracking-wide text-amber-200">
            TOP 5 OG PACKET GRABBERS
          </span>
        </div>
        <span className="text-[10px] font-bold text-amber-300/90">
          {formatCompactNumber(totalCoins)}
        </span>
      </div>
      <div className="mb-1.5 text-[10px] text-slate-300">
        From <span className="font-bold text-white">{senderName}</span>
      </div>
      <div className="space-y-1">
        {grabbers.slice(0, 5).map((g) => (
          <div
            key={`${g.uid}-${g.rank}`}
            className="flex items-center justify-between rounded-lg bg-white/[0.04] px-2 py-1"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-black ${rankBadgeStyle(
                  g.rank
                )}`}
              >
                {g.rank}
              </span>
              {g.photoUrl ? (
                <img
                  src={g.photoUrl}
                  alt={g.name}
                  className="h-5 w-5 shrink-0 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[9px] font-bold">
                  {g.name.slice(0, 1).toUpperCase()}
                </div>
              )}
              <span className="truncate text-[11px] font-semibold text-white">{g.name}</span>
            </div>
            <span className="shrink-0 text-[11px] font-black text-amber-300">
              +{formatCompactNumber(g.coinsClaimed)}
            </span>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={() => onViewAll(packetId)}
        className="mt-2 w-full rounded-lg border border-amber-300/30 bg-amber-400/10 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-400/20"
      >
        View All
      </button>
    </div>
  );
};

// =============================================================================
// 6. OG PACKET COIN RAIN OVERLAY (Multi-Grab Falling Packets + Hidden In-Rain Values)
// =============================================================================
interface OgPacketRainOverlayProps {
  activeRain: {
    packetId: string;
    coverStyle: OgPacketCoverStyle;
    durationSec: number;
    packetCount?: number;
    speed?: 'slow' | 'normal' | 'fast';
    customEnvelopeUrl?: string | null;
    rainAnimationUrl?: string | null;
    senderName?: string;
    startedAt: number;
  } | null;
  onRainCompleted?: (summary: OgPacketRainCompletedEvent) => void;
  onGrabEnvelope?: (packetId: string) => void;
}

export const OgPacketRainOverlay: React.FC<OgPacketRainOverlayProps> = ({
  activeRain,
  onRainCompleted,
}) => {
  const [joined, setJoined] = useState(false);
  const [joining, setJoining] = useState(false);
  const [packetsGrabbed, setPacketsGrabbed] = useState(0);
  const [remainingSec, setRemainingSec] = useState(0);
  const [rainEndsAtMs, setRainEndsAtMs] = useState<number>(0);
  const [hiddenDrops, setHiddenDrops] = useState<Record<string, number>>({});
  const [popBursts, setPopBursts] = useState<Array<{ id: string; leftPct: number; topPct: number }>>([]);
  const completedRef = React.useRef<string | null>(null);
  const lastTapMsRef = React.useRef<number>(0);

  // Reset state whenever a new rain packet begins
  useEffect(() => {
    if (!activeRain) {
      setJoined(false);
      setJoining(false);
      setPacketsGrabbed(0);
      setHiddenDrops({});
      setPopBursts([]);
      setRainEndsAtMs(0);
      return;
    }
    const endMs = activeRain.startedAt + Math.max(5, activeRain.durationSec || 10) * 1000;
    setJoined(false);
    setJoining(false);
    setPacketsGrabbed(0);
    setHiddenDrops({});
    setPopBursts([]);
    setRainEndsAtMs(endMs);
    completedRef.current = null;
  }, [activeRain?.packetId, activeRain?.startedAt, activeRain?.durationSec]);

  const finalizeAndFetchSummary = React.useCallback(
    async (packetId: string) => {
      if (completedRef.current === packetId) return;
      completedRef.current = packetId;
      try {
        const res = await apiFetch(`/api/og-packet/${encodeURIComponent(packetId)}/rain/summary`);
        const data = await res.json();
        if (res.ok && data?.completed) {
          onRainCompleted?.({
            packetId,
            roomId: data.roomId || null,
            senderName: data.senderName || activeRain?.senderName || 'Player',
            totalPacketsGrabbed: Number(data.totalPacketsGrabbed || 0),
            totalCoinsEarned: Number(data.totalCoinsEarned || 0),
            totalPoolCoins: Number(data.totalPoolCoins || 0),
          });
        }
      } catch {
        // WS og_packet:rain_completed fallback handles summary display
      }
    },
    [onRainCompleted, activeRain?.senderName]
  );

  // Live countdown ticker & automatic summary fetch on rain completion
  useEffect(() => {
    if (!activeRain || !rainEndsAtMs) return;
    const tick = () => {
      const leftMs = rainEndsAtMs - Date.now();
      const leftSec = Math.max(0, Math.ceil(leftMs / 1000));
      setRemainingSec(leftSec);
      if (leftMs <= 0 && joined) {
        void finalizeAndFetchSummary(activeRain.packetId);
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [activeRain, rainEndsAtMs, joined, finalizeAndFetchSummary]);

  const handleJoinRain = async (): Promise<boolean> => {
    if (!activeRain || joining) return joined;
    if (joined) return true;
    setJoining(true);
    try {
      const res = await apiFetch(`/api/og-packet/${encodeURIComponent(activeRain.packetId)}/rain/join`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) return false;
      setJoined(true);
      setPacketsGrabbed(Number(data?.packetsGrabbed || 0));
      if (data?.rainEndsAt) {
        setRainEndsAtMs(new Date(data.rainEndsAt).getTime());
      }
      if (data?.ended) {
        void finalizeAndFetchSummary(activeRain.packetId);
      }
      return true;
    } catch {
      return false;
    } finally {
      setJoining(false);
    }
  };

  const handleTapFallingDrop = async (dropId: string, leftPct: number, e: React.MouseEvent<HTMLButtonElement>) => {
    if (!activeRain) return;
    const now = Date.now();
    if (now - lastTapMsRef.current < 160) return;
    lastTapMsRef.current = now;

    // Capture tap coordinates synchronously before any await (React clears e.currentTarget after dispatch)
    const targetEl = e.currentTarget;
    const rect = targetEl ? targetEl.getBoundingClientRect() : null;
    const parentRect = targetEl?.parentElement ? targetEl.parentElement.getBoundingClientRect() : null;
    const topPct =
      rect && parentRect && parentRect.height > 0
        ? Math.max(8, Math.min(88, ((rect.top - parentRect.top) / parentRect.height) * 100))
        : 45;

    // Auto-join on first tap if user tapped a falling packet directly
    if (!joined) {
      const ok = await handleJoinRain();
      if (!ok) return;
    }

    // Visual sparkle pop WITHOUT showing any coin value!
    const burstId = `${dropId}-${now}`;
    setPopBursts((prev) => [...prev.slice(-8), { id: burstId, leftPct, topPct }]);
    setHiddenDrops((prev) => ({ ...prev, [dropId]: now + 950 }));
    window.setTimeout(() => {
      setPopBursts((prev) => prev.filter((b) => b.id !== burstId));
    }, 600);
    window.setTimeout(() => {
      setHiddenDrops((prev) => {
        const next = { ...prev };
        delete next[dropId];
        return next;
      });
    }, 980);

    try {
      const res = await apiFetch(`/api/og-packet/${encodeURIComponent(activeRain.packetId)}/rain/grab`, {
        method: 'POST',
      });
      const data = await res.json();
      if (res.ok) {
        if (typeof data?.packetsGrabbed === 'number') {
          setPacketsGrabbed(data.packetsGrabbed);
        }
        if (data?.ended) {
          void finalizeAndFetchSummary(activeRain.packetId);
        }
      }
    } catch {
      // Transient drop failure; server already tracks prior successful grabs atomically
    }
  };

  const drops = useMemo(() => {
    if (!activeRain) return [];
    const baseDur = activeRain.speed === 'fast' ? 2.6 : activeRain.speed === 'slow' ? 4.4 : 3.4;
    const lanes = [6, 17, 29, 41, 53, 65, 76, 86];
    const visualCount = Math.max(12, Math.min(20, activeRain.packetCount ?? 16));
    return Array.from({ length: visualCount }).map((_, idx) => ({
      id: `${activeRain.packetId}-drop-${idx}`,
      leftPct: lanes[idx % lanes.length] + ((idx * 3) % 5) - 2,
      delaySec: (idx % 8) * 0.42 + Math.floor(idx / 8) * 1.15,
      fallSec: baseDur + (idx % 3) * 0.48,
      sizePx: idx % 3 === 0 ? 50 : 42,
    }));
  }, [activeRain]);

  if (!activeRain) return null;

  const rainThemes: Record<
    OgPacketCoverStyle,
    {
      hudBorder: string;
      hudBg: string;
      hudTitle: string;
      envelopeBg: string;
      envelopeBorder: string;
      envelopeShadow: string;
      sealBorder: string;
      sealBg: string;
      burstCls: string;
    }
  > = {
    default: {
      hudBorder: 'border-amber-300/70',
      hudBg: 'bg-[#180d03]/90',
      hudTitle: 'text-amber-300',
      envelopeBg: 'linear-gradient(180deg, #FF2A3E 0%, #E5192E 52%, #C30F24 100%)',
      envelopeBorder: 'rgba(255,107,122,0.72)',
      envelopeShadow: '0 8px 18px rgba(195,15,36,0.58)',
      sealBorder: '#FFF3A8',
      sealBg: 'linear-gradient(180deg, #FFE866 0%, #FFC107 55%, #EA8C00 100%)',
      burstCls: 'border-amber-200 bg-amber-400/40 text-amber-100 shadow-[0_0_14px_rgba(251,191,36,0.9)]',
    },
    royal_purple: {
      hudBorder: 'border-yellow-300/80',
      hudBg: 'bg-[#1d1403]/92',
      hudTitle: 'text-yellow-300',
      envelopeBg: 'linear-gradient(180deg, #FDE047 0%, #F59E0B 52%, #B45309 100%)',
      envelopeBorder: 'rgba(254,240,138,0.9)',
      envelopeShadow: '0 8px 20px rgba(245,158,11,0.62)',
      sealBorder: '#FFFBEB',
      sealBg: 'linear-gradient(180deg, #FEF9C3 0%, #FACC15 55%, #CA8A04 100%)',
      burstCls: 'border-yellow-200 bg-yellow-400/45 text-yellow-50 shadow-[0_0_14px_rgba(250,204,21,0.95)]',
    },
    ocean_blue: {
      hudBorder: 'border-sky-300/80',
      hudBg: 'bg-[#041426]/92',
      hudTitle: 'text-sky-300',
      envelopeBg: 'linear-gradient(180deg, #38BDF8 0%, #0284C7 55%, #0C4A6E 100%)',
      envelopeBorder: 'rgba(186,230,253,0.85)',
      envelopeShadow: '0 8px 20px rgba(2,132,199,0.62)',
      sealBorder: '#E0F2FE',
      sealBg: 'linear-gradient(180deg, #BAE6FD 0%, #38BDF8 55%, #0369A1 100%)',
      burstCls: 'border-sky-200 bg-sky-400/45 text-sky-50 shadow-[0_0_14px_rgba(56,189,248,0.95)]',
    },
    pink_love: {
      hudBorder: 'border-pink-300/80',
      hudBg: 'bg-[#21071a]/92',
      hudTitle: 'text-pink-300',
      envelopeBg: 'linear-gradient(180deg, #F472B6 0%, #DB2777 55%, #831843 100%)',
      envelopeBorder: 'rgba(251,207,232,0.88)',
      envelopeShadow: '0 8px 20px rgba(219,39,119,0.6)',
      sealBorder: '#FCE7F3',
      sealBg: 'linear-gradient(180deg, #FBCFE8 0%, #F472B6 55%, #BE185D 100%)',
      burstCls: 'border-pink-200 bg-pink-400/45 text-pink-50 shadow-[0_0_14px_rgba(244,114,182,0.95)]',
    },
    black_gold: {
      hudBorder: 'border-amber-400/80',
      hudBg: 'bg-[#09090b]/94',
      hudTitle: 'text-amber-300',
      envelopeBg: 'linear-gradient(180deg, #27272A 0%, #09090B 60%, #000000 100%)',
      envelopeBorder: 'rgba(251,191,36,0.88)',
      envelopeShadow: '0 8px 22px rgba(251,191,36,0.42)',
      sealBorder: '#FDE68A',
      sealBg: 'linear-gradient(180deg, #FEF08A 0%, #F59E0B 55%, #92400E 100%)',
      burstCls: 'border-amber-300 bg-black/75 text-amber-200 shadow-[0_0_14px_rgba(251,191,36,0.9)]',
    },
  };
  const rainTheme = rainThemes[activeRain.coverStyle] || rainThemes.default;

  return (
    <div className="pointer-events-none absolute inset-0 z-40 overflow-hidden">
      {activeRain.rainAnimationUrl && (
        <img
          src={activeRain.rainAnimationUrl}
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 mix-blend-screen"
        />
      )}

      {/* Compact Top Coin Rain HUD — NEVER displays individual or running coin amounts */}
      <div
        className={`pointer-events-auto absolute inset-x-3 top-14 z-50 flex items-center justify-between gap-2 rounded-2xl border ${rainTheme.hudBorder} ${rainTheme.hudBg} px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.65)] backdrop-blur-md`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <img
            src="/assets/cutouts/og_coin.png"
            alt="OG"
            className="h-7 w-7 shrink-0 object-contain drop-shadow-[0_0_8px_rgba(251,191,36,0.75)]"
          />
          <div className="min-w-0">
            <div className={`truncate text-[11px] font-black uppercase tracking-wide ${rainTheme.hudTitle}`}>
              OG Packet Coin Rain
            </div>
            <div className="text-[10px] font-semibold text-amber-100/90">
              {joined
                ? `Grabbed: ${packetsGrabbed} packet${packetsGrabbed === 1 ? '' : 's'} · Tap falling packets!`
                : 'Tap Claim to enter & grab falling OG packets'}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/40 bg-amber-500/20 px-2 py-0.5 text-[11px] font-black tabular-nums text-amber-200">
            <Clock className="h-3 w-3" />
            {remainingSec}s
          </span>
          {!joined && (
            <button
              type="button"
              disabled={joining}
              onClick={() => void handleJoinRain()}
              className="rounded-full border border-amber-100 bg-gradient-to-b from-yellow-200 via-amber-300 to-amber-500 px-3.5 py-1 text-[11px] font-black uppercase tracking-wide text-[#421b00] shadow transition active:scale-95 disabled:opacity-60"
            >
              {joining ? '...' : 'Claim'}
            </button>
          )}
        </div>
      </div>

      {/* Sparkle Pop Feedback on Grab (NO coin numbers shown!) */}
      {popBursts.map((b) => (
        <div
          key={b.id}
          style={{ left: `${b.leftPct}%`, top: `${b.topPct}%` }}
          className="pointer-events-none absolute z-50 -translate-x-1/2 -translate-y-1/2 animate-ping"
        >
          <span className={`inline-flex h-8 w-8 items-center justify-center rounded-full border text-xs font-black ${rainTheme.burstCls}`}>
            +1
          </span>
        </div>
      ))}

      {/* Continuous Top-to-Bottom Falling Color-Matched OG Packets (or VIP 18 Custom Rain Art) */}
      {drops.map((d) => {
        const isHidden = Boolean(hiddenDrops[d.id]);
        const packetWidth = d.sizePx >= 48 ? 56 : 48;
        const packetHeight = d.sizePx >= 48 ? 72 : 62;
        return (
          <button
            key={d.id}
            type="button"
            onClick={(e) => void handleTapFallingDrop(d.id, d.leftPct, e)}
            style={{
              left: `${d.leftPct}%`,
              width: packetWidth,
              height: packetHeight,
              ['--fall-duration' as string]: `${d.fallSec}s`,
              ['--fall-delay' as string]: `${d.delaySec}s`,
              opacity: isHidden ? 0 : 1,
              pointerEvents: isHidden ? 'none' : 'auto',
            }}
            className="og-packet-fall absolute top-0 cursor-pointer transition-transform active:scale-115"
            aria-label="Tap to grab falling OG Packet"
            title="Tap to grab OG Packet!"
          >
            {activeRain.customEnvelopeUrl ? (
              <div
                className="relative h-full w-full overflow-hidden rounded-[8px] border"
                style={{
                  borderColor: rainTheme.envelopeBorder,
                  boxShadow: rainTheme.envelopeShadow,
                }}
              >
                <img
                  src={activeRain.customEnvelopeUrl}
                  alt="Custom OG Rain Packet"
                  className="h-full w-full object-cover"
                  draggable={false}
                />
              </div>
            ) : (
              <div
                className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-[8px] border"
                style={{
                  background: rainTheme.envelopeBg,
                  borderColor: rainTheme.envelopeBorder,
                  boxShadow: rainTheme.envelopeShadow,
                }}
              >
                {/* Subtle top envelope flap sheen */}
                <div className="pointer-events-none absolute inset-x-0 top-0 h-[30%] rounded-b-[50%] bg-gradient-to-b from-white/20 to-transparent" />
                {/* Glowing coin seal with 4-point star emblem */}
                <div
                  className="relative flex h-7 w-7 items-center justify-center rounded-full border-2 shadow-[0_2px_10px_rgba(255,215,0,0.65)]"
                  style={{
                    borderColor: rainTheme.sealBorder,
                    background: rainTheme.sealBg,
                  }}
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4 text-[#FFF7CC] drop-shadow-xs" fill="currentColor" aria-hidden="true">
                    <path d="M12 2.5L14.5 9.5L21.5 12L14.5 14.5L12 21.5L9.5 14.5L2.5 12L9.5 9.5L12 2.5Z" />
                  </svg>
                </div>
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
};

// =============================================================================
// 6B. OG PACKET RAIN COMPLETED POPUP (Single Summary Modal After Rain Ends)
// =============================================================================
interface OgPacketRainCompletedModalProps {
  summary: OgPacketRainCompletedEvent | null;
  onConfirm: () => void;
}

export const OgPacketRainCompletedModal: React.FC<OgPacketRainCompletedModalProps> = ({
  summary,
  onConfirm,
}) => {
  if (!summary) return null;

  return (
    <div className="fixed inset-0 z-[135] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-[340px] overflow-hidden rounded-3xl border border-amber-300/70 bg-gradient-to-b from-[#231407] via-[#150d06] to-[#0b0a12] p-5 text-center text-white shadow-[0_20px_60px_rgba(0,0,0,0.85)]">
        <div className="pointer-events-none absolute inset-x-8 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-200 to-transparent" />
        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full border-2 border-amber-300/80 bg-amber-500/15 shadow-[0_0_24px_rgba(251,191,36,0.45)]">
          <img
            src="/assets/cutouts/og_coin.png"
            alt="Golden OG Coin"
            className="h-12 w-12 object-contain"
          />
        </div>
        <h3 className="font-display text-base font-black tracking-wider text-amber-300 uppercase">
          OG PACKET RAIN
        </h3>
        <p className="mt-1.5 text-sm font-extrabold text-white">
          Congratulations! You received {summary.totalCoinsEarned.toLocaleString()} OG Coins.
        </p>
        <p className="mt-1 text-[11px] text-amber-100/75">
          From {summary.senderName}&apos;s OG Packet Rain
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Packets Grabbed
            </div>
            <div className="mt-1 text-xl font-black tabular-nums text-white">
              {summary.totalPacketsGrabbed}
            </div>
          </div>
          <div className="rounded-2xl border border-amber-300/40 bg-amber-500/10 px-3 py-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-200/80">
              OG Coins Earned
            </div>
            <div className="mt-1 text-xl font-black tabular-nums text-amber-300">
              +{formatCompactNumber(summary.totalCoinsEarned)}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onConfirm}
          className="mt-4 min-h-[44px] w-full rounded-xl border border-amber-200/90 bg-gradient-to-b from-yellow-200 via-amber-400 to-amber-500 py-2.5 text-xs font-black uppercase tracking-wider text-[#3b1800] shadow-lg transition active:scale-[0.98]"
        >
          Confirm
        </button>
      </div>
    </div>
  );
};

// =============================================================================
// 7. OG PACKET BAG & HISTORY MODAL (Purchased / Sent / Received)
// =============================================================================
interface OgPacketHistoryModalProps {
  open: boolean;
  onClose: () => void;
  onOpenPacketDetail?: (packetId: string) => void;
}

export const OgPacketHistoryModal: React.FC<OgPacketHistoryModalProps> = ({
  open,
  onClose,
  onOpenPacketDetail,
}) => {
  const [tab, setTab] = useState<'purchased' | 'sent' | 'received'>('purchased');
  const [bag, setBag] = useState<OgPacketBagItem[]>([]);
  const [purchased, setPurchased] = useState<OgPacketHistoryRecord[]>([]);
  const [sent, setSent] = useState<OgPacketHistoryRecord[]>([]);
  const [received, setReceived] = useState<OgPacketHistoryRecord[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    apiFetch('/api/og-packet/history')
      .then((r) => r.json())
      .then((d) => {
        setBag(Array.isArray(d?.bag) ? d.bag : []);
        setPurchased(Array.isArray(d?.purchased) ? d.purchased : []);
        setSent(Array.isArray(d?.sent) ? d.sent : []);
        setReceived(Array.isArray(d?.received) ? d.received : []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open]);

  if (!open) return null;

  const list = tab === 'purchased' ? purchased : tab === 'sent' ? sent : received;

  return (
    <div className="fixed inset-0 z-[125] flex items-center justify-center bg-black/80 p-3">
      <div className="flex max-h-[85vh] w-full max-w-[400px] flex-col rounded-2xl border border-amber-400/30 bg-[#101424] text-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-amber-300" />
            <h3 className="text-sm font-black text-amber-200">OG Packet Bag & History</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-white/10 p-1 text-slate-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Current Bag Summary */}
        <div className="border-b border-white/10 bg-white/[0.03] px-4 py-2.5">
          <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            My OG Packet Bag
          </div>
          {bag.length === 0 ? (
            <div className="text-xs text-slate-400">Your OG Packet Bag is empty.</div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {bag.map((item) => (
                <span
                  key={item.packageId}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300/30 bg-amber-500/15 px-2 py-1 text-[11px] font-bold text-amber-200"
                >
                  {formatCompactNumber(item.coinsAmount)} ×{item.quantity}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-3 gap-1 border-b border-white/10 p-2">
          {(['purchased', 'sent', 'received'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-lg py-1.5 text-xs font-bold capitalize transition ${
                tab === t ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-white/5'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Records */}
        <div className="flex-1 space-y-2 overflow-y-auto p-3">
          {loading ? (
            <div className="py-8 text-center text-xs text-slate-400">Loading history...</div>
          ) : list.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">No {tab} records yet.</div>
          ) : (
            list.map((rec) => (
              <div
                key={rec.id}
                onClick={() => rec.packetId && onOpenPacketDetail?.(rec.packetId)}
                className={`rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 ${
                  rec.packetId ? 'cursor-pointer hover:border-amber-300/40' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-bold text-white">{rec.title}</span>
                  <span className="shrink-0 text-[10px] font-bold uppercase text-amber-300">
                    {rec.status}
                  </span>
                </div>
                <div className="mt-0.5 truncate text-[11px] text-slate-400">{rec.subtitle}</div>
                <div className="mt-1 text-[10px] text-slate-500">
                  {new Date(rec.createdAt).toLocaleString()}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
