import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Crown,
  Gem,
  Gift as GiftIcon,
  Heart,
  Loader2,
  MessageCircle,
  Radar,
  RefreshCw,
  Send,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import type { AvatarConfig, CpRequest } from '../types';
import { AvatarCircle } from './AvatarCircle';
import { resolveAssetUrl } from '../utils/assetUrl';
import { formatCompactNumber } from '../utils/numberFormat';

interface RadarCandidate {
  uid: string;
  publicId: string;
  name: string;
  handle: string;
  photoUrl: string | null;
  equippedFrameId: string | null;
  level: number;
  vipLevel: number;
  gender: string;
  country: string;
  bio: string;
  online: boolean;
  pairGuardCharm: number;
  angleDeg: number;
  radiusRatio: number;
  pendingProposal: {
    proposalId: string;
    direction: 'outgoing' | 'incoming';
    ringName: string;
  } | null;
}

interface BelowThresholdFriend {
  publicId: string;
  name: string;
  photoUrl: string | null;
  online: boolean;
  pairGuardCharm: number;
  remainingCharm: number;
}

interface RadarApiResponse {
  ok: boolean;
  enabled: boolean;
  minGuardCharm: number;
  viewerStatus: 'single' | 'coupled';
  candidates: RadarCandidate[];
  belowThresholdFriends: BelowThresholdFriend[];
  totalFriendsCount: number;
  eligibleCount: number;
}

interface RingPackagePreview {
  id: string;
  name: string;
  description: string;
  priceCoins: number;
  ringNumber: number;
  imageUrl: string | null;
  rarity: string;
  owned: boolean;
  usableForProposal: boolean;
  cpUsesRemaining: number;
}

interface GiftOptionPreview {
  id: string;
  name: string;
  cost: number;
  charmValue: number;
  rarity: string;
  artworkUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
}

interface FriendPreviewResponse {
  ok: boolean;
  friend: {
    publicId: string;
    name: string;
    handle: string;
    photoUrl: string | null;
    coverUrl: string | null;
    equippedFrameId: string | null;
    bio: string;
    level: number;
    vipLevel: number;
    gender: string;
    age: number;
    country: string;
    online: boolean;
    isFriend: boolean;
    hasActiveCp: boolean;
  };
  pairGuardCharm: number;
  minGuardCharm: number;
  eligible: boolean;
  ineligibleReason: string | null;
  hasUsableRing: boolean;
  usableOwnedRings: RingPackagePreview[];
  ringPackages: RingPackagePreview[];
  selectableGifts: GiftOptionPreview[];
  viewerCoins: number;
  existingPendingProposal: {
    id: string;
    direction: 'outgoing' | 'incoming';
    ringName: string;
    ringNumber: number;
    note: string;
    createdAt: string;
  } | null;
}

export interface CpFindRadarFlowProps {
  authToken?: string | null;
  userProfile: AvatarConfig;
  cpRequests: CpRequest[];
  autoOpenTargetPublicId?: string | null;
  radarRefreshTick?: number;
  onClearAutoOpenTarget?: () => void;
  onBuyRingNow: (returnTarget: { publicId: string; name: string }) => void;
  onOpenDirectChat?: (friendPublicId: string) => void;
  onRespondCpRequest?: (proposalId: string, accept: boolean) => Promise<void> | void;
  onCancelCpRequest?: (proposalId: string) => Promise<void> | void;
  onProposalCreated?: (payload: { proposalId: string; toPublicId: string; toName: string }) => void;
  onNotice?: (message: string) => void;
}

type FlowScreen = 'entry' | 'radar' | 'preview' | 'compose' | 'sent';

export const CpFindRadarFlow: React.FC<CpFindRadarFlowProps> = ({
  authToken,
  userProfile,
  cpRequests,
  autoOpenTargetPublicId,
  radarRefreshTick = 0,
  onClearAutoOpenTarget,
  onBuyRingNow,
  onOpenDirectChat,
  onRespondCpRequest,
  onCancelCpRequest,
  onProposalCreated,
  onNotice,
}) => {
  const [screen, setScreen] = useState<FlowScreen>(autoOpenTargetPublicId ? 'preview' : 'entry');
  const [radarData, setRadarData] = useState<RadarApiResponse | null>(null);
  const [radarLoading, setRadarLoading] = useState(false);
  const [radarError, setRadarError] = useState<string | null>(null);
  const [showNearFriends, setShowNearFriends] = useState(false);

  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(autoOpenTargetPublicId || null);
  const [previewData, setPreviewData] = useState<FriendPreviewResponse | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Proposal creation state
  const [selectedRingId, setSelectedRingId] = useState<string>('');
  const [proposalNote, setProposalNote] = useState<string>('');
  const [selectedGiftId, setSelectedGiftId] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sentSummary, setSentSummary] = useState<{
    proposalId: string;
    toPublicId: string;
    toName: string;
    ringName: string;
    giftName: string | null;
  } | null>(null);
  const [respondingId, setRespondingId] = useState<string | null>(null);

  const idempotencyKeyRef = useRef<string>('');

  const headers = useMemo<Record<string, string>>(() => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (authToken) h.Authorization = `Bearer ${authToken}`;
    return h;
  }, [authToken]);

  const incomingPending = useMemo(
    () =>
      cpRequests.filter(
        (r) =>
          r.status === 'pending' &&
          (r.toUid === userProfile.uid || r.toUid === userProfile.publicId)
      ),
    [cpRequests, userProfile.uid, userProfile.publicId]
  );

  const outgoingPending = useMemo(
    () =>
      cpRequests.filter(
        (r) =>
          r.status === 'pending' &&
          (r.fromUid === userProfile.uid || r.fromUid === userProfile.publicId)
      ),
    [cpRequests, userProfile.uid, userProfile.publicId]
  );

  const fetchRadar = useCallback(async () => {
    setRadarLoading(true);
    setRadarError(null);
    try {
      const resp = await fetch('/api/cp/radar', { headers, credentials: 'include' });
      const data = (await resp.json()) as RadarApiResponse & { error?: string };
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Unable to scan Soul-Resonance Radar.');
      }
      setRadarData(data);
    } catch (err) {
      setRadarError(err instanceof Error ? err.message : 'Unable to scan Soul-Resonance Radar.');
    } finally {
      setRadarLoading(false);
    }
  }, [headers]);

  const fetchFriendPreview = useCallback(
    async (targetPublicId: string) => {
      setSelectedTargetId(targetPublicId);
      setPreviewLoading(true);
      setPreviewError(null);
      try {
        const resp = await fetch(`/api/cp/friend-preview/${encodeURIComponent(targetPublicId)}`, {
          headers,
          credentials: 'include',
        });
        const data = (await resp.json()) as FriendPreviewResponse & { error?: string };
        if (!resp.ok || !data.ok) {
          throw new Error(data.error || 'Could not load friend preview.');
        }
        setPreviewData(data);
        if (data.usableOwnedRings.length > 0) {
          setSelectedRingId((prev) =>
            data.usableOwnedRings.some((r) => r.id === prev) ? prev : data.usableOwnedRings[0].id
          );
        } else {
          setSelectedRingId('');
        }
      } catch (err) {
        setPreviewError(err instanceof Error ? err.message : 'Could not load friend preview.');
      } finally {
        setPreviewLoading(false);
      }
    },
    [headers]
  );

  // Auto-open target friend when returning from Ring Shop purchase
  useEffect(() => {
    if (autoOpenTargetPublicId) {
      setScreen('preview');
      void fetchFriendPreview(autoOpenTargetPublicId);
      onClearAutoOpenTarget?.();
    }
  }, [autoOpenTargetPublicId, fetchFriendPreview, onClearAutoOpenTarget]);

  // Refresh radar when realtime `cp:radar:updated` fires
  useEffect(() => {
    if (radarRefreshTick > 0 && (screen === 'radar' || screen === 'entry')) {
      void fetchRadar();
    }
    if (radarRefreshTick > 0 && screen === 'preview' && selectedTargetId) {
      void fetchFriendPreview(selectedTargetId);
    }
  }, [radarRefreshTick, screen, selectedTargetId, fetchRadar, fetchFriendPreview]);

  const handleOpenRadar = () => {
    setScreen('radar');
    void fetchRadar();
  };

  const handleOpenFriendPreview = (publicId: string) => {
    setScreen('preview');
    void fetchFriendPreview(publicId);
  };

  const handleOpenCompose = (ringId?: string) => {
    if (ringId) setSelectedRingId(ringId);
    idempotencyKeyRef.current = `cp_prop_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    setSubmitError(null);
    setScreen('compose');
  };

  const selectedRing = useMemo(
    () => previewData?.usableOwnedRings.find((r) => r.id === selectedRingId) ?? previewData?.usableOwnedRings[0] ?? null,
    [previewData, selectedRingId]
  );

  const selectedGift = useMemo(
    () => previewData?.selectableGifts.find((g) => g.id === selectedGiftId) ?? null,
    [previewData, selectedGiftId]
  );

  const handleSendProposal = async () => {
    if (!previewData || !selectedRing || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const resp = await fetch('/api/cp/propose-v2', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          targetPublicId: previewData.friend.publicId,
          ringItemId: selectedRing.id,
          ringNumber: selectedRing.ringNumber,
          note: proposalNote.trim(),
          giftId: selectedGift ? selectedGift.id : null,
          idempotencyKey: idempotencyKeyRef.current || undefined,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        proposal?: {
          id: string;
          ringName: string;
          giftName: string | null;
          toPublicId: string;
          toName: string;
        };
      };
      if (!resp.ok || !data.ok || !data.proposal) {
        throw new Error(data.error || 'Failed to send CP proposal.');
      }
      setSentSummary({
        proposalId: data.proposal.id,
        toPublicId: data.proposal.toPublicId,
        toName: data.proposal.toName,
        ringName: data.proposal.ringName,
        giftName: data.proposal.giftName,
      });
      setProposalNote('');
      setSelectedGiftId('');
      setScreen('sent');
      onProposalCreated?.({
        proposalId: data.proposal.id,
        toPublicId: data.proposal.toPublicId,
        toName: data.proposal.toName,
      });
      onNotice?.(`CP Proposal sent to ${data.proposal.toName}! An interactive card was delivered to your 1-to-1 chat.`);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to send CP proposal.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickRespond = async (proposalId: string, accept: boolean) => {
    if (!onRespondCpRequest || respondingId) return;
    setRespondingId(proposalId);
    try {
      await onRespondCpRequest(proposalId, accept);
    } finally {
      setRespondingId(null);
    }
  };

  // ───────────────────────────────────────────────────────────────────────────
  // RENDER: SINGLE ENTRY SCREEN
  // ───────────────────────────────────────────────────────────────────────────
  if (screen === 'entry') {
    return (
      <div className="space-y-4">
        <div className="relative overflow-hidden rounded-3xl border border-pink-400/30 bg-gradient-to-br from-[#1b0f2f] via-[#261243] to-[#131833] p-5 text-white shadow-xl">
          <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-pink-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-14 -left-10 h-44 w-44 rounded-full bg-cyan-400/15 blur-3xl" />

          <div className="relative z-10 flex flex-col items-center text-center">
            <div className="relative mb-3">
              <div className="absolute -inset-2 animate-pulse rounded-full bg-gradient-to-r from-pink-500/35 via-fuchsia-400/30 to-cyan-400/35 blur-md" />
              <div className="relative rounded-full border-2 border-pink-300/60 p-1">
                <AvatarCircle
                  src={userProfile.photoUrl ? resolveAssetUrl(userProfile.photoUrl) : null}
                  alt={userProfile.name}
                  fallbackText={userProfile.name}
                  sizeClass="w-16 h-16"
                />
              </div>
              <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-pink-300/40 bg-slate-950/90 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-pink-200">
                Single
              </span>
            </div>

            <h2 className="mt-2 text-xl font-black tracking-tight text-white">
              CP Soul-Resonance
            </h2>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-pink-100/80">
              Scan friends who share <strong className="text-pink-200">1,000+ mutual Guard Charm</strong>, send a Couple Ring proposal directly into 1-to-1 chat, and unlock your evolving <strong className="text-cyan-200">3D CP Soul-Realm</strong>.
            </p>

            <button
              type="button"
              onClick={handleOpenRadar}
              className="mt-5 inline-flex min-h-[48px] w-full max-w-xs items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-pink-500 via-rose-500 to-fuchsia-600 px-6 py-3 text-sm font-black tracking-wide text-white shadow-lg shadow-pink-600/30 transition active:scale-[0.98] hover:brightness-110"
            >
              <Radar className="h-5 w-5" />
              <span>Find CP</span>
            </button>
          </div>
        </div>

        {/* Incoming Pending Proposals Quick Box */}
        {incomingPending.length > 0 && (
          <div className="space-y-2.5 rounded-2xl border border-pink-400/30 bg-pink-950/30 p-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-pink-200">
                <Heart className="h-3.5 w-3.5 text-pink-400" />
                Incoming CP Proposals ({incomingPending.length})
              </h3>
            </div>
            {incomingPending.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-950/60 p-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-white">{req.fromName}</p>
                  <p className="text-[11px] text-pink-200/80">
                    Proposed with <span className="font-semibold text-amber-300">{req.ringName}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={respondingId === req.id}
                    onClick={() => void handleQuickRespond(req.id, false)}
                    className="min-h-[38px] rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-white/10 disabled:opacity-50"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={respondingId === req.id}
                    onClick={() => void handleQuickRespond(req.id, true)}
                    className="min-h-[38px] rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 px-3.5 py-1.5 text-xs font-black text-white shadow hover:brightness-110 disabled:opacity-50"
                  >
                    {respondingId === req.id ? 'Processing…' : 'Accept'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Outgoing Pending Proposals */}
        {outgoingPending.length > 0 && (
          <div className="space-y-2 rounded-2xl border border-cyan-400/20 bg-slate-900/60 p-4">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-cyan-200">
              Sent Proposals Waiting ({outgoingPending.length})
            </h3>
            {outgoingPending.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/50 p-3"
              >
                <div>
                  <p className="text-xs font-bold text-white">To {req.toName}</p>
                  <p className="text-[11px] text-slate-400">{req.ringName} · Pending</p>
                </div>
                <div className="flex items-center gap-2">
                  {onOpenDirectChat && (
                    <button
                      type="button"
                      onClick={() => onOpenDirectChat(req.toUid)}
                      className="rounded-lg border border-cyan-400/30 bg-cyan-500/15 px-2.5 py-1.5 text-[11px] font-bold text-cyan-200"
                    >
                      Open Chat
                    </button>
                  )}
                  {onCancelCpRequest && (
                    <button
                      type="button"
                      onClick={() => void onCancelCpRequest(req.id)}
                      className="rounded-lg border border-rose-400/30 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-bold text-rose-200"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // RENDER: SOUL-RESONANCE RADAR SCREEN
  // ───────────────────────────────────────────────────────────────────────────
  if (screen === 'radar') {
    const candidates = radarData?.candidates ?? [];
    const belowFriends = radarData?.belowThresholdFriends ?? [];
    const minCharm = radarData?.minGuardCharm ?? 1000;

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setScreen('entry')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-slate-900/70 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </button>
          <div className="text-center">
            <h2 className="text-sm font-black tracking-wide text-white uppercase">
              Soul-Resonance Radar
            </h2>
            <p className="text-[10px] text-pink-200/80">
              Eligible Friends · {minCharm.toLocaleString()}+ Guard Charm
            </p>
          </div>
          <button
            type="button"
            onClick={() => void fetchRadar()}
            disabled={radarLoading}
            className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-white/15 bg-slate-900/70 px-3 py-1.5 text-xs font-bold text-cyan-200 hover:bg-slate-800 disabled:opacity-50"
            aria-label="Refresh radar"
          >
            <RefreshCw className={`h-4 w-4 ${radarLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Radar Visual Scanner */}
        <div className="relative mx-auto aspect-square w-full max-w-[330px] overflow-hidden rounded-full border border-pink-400/35 bg-[radial-gradient(circle_at_center,rgba(236,72,153,0.22)_0%,rgba(26,16,56,0.92)_58%,rgba(11,15,36,0.98)_100%)] shadow-2xl shadow-pink-950/50">
          {/* Concentric rings */}
          <div className="pointer-events-none absolute inset-[14%] rounded-full border border-pink-300/20" />
          <div className="pointer-events-none absolute inset-[30%] rounded-full border border-cyan-300/20" />
          <div className="pointer-events-none absolute inset-[45%] rounded-full border border-pink-300/25" />
          {/* Crosshairs */}
          <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-white/10" />
          <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-white/10" />

          {/* Sweeping radar beam */}
          <div
            className="pointer-events-none absolute inset-0 animate-spin rounded-full"
            style={{
              animationDuration: '6s',
              background:
                'conic-gradient(from 0deg, rgba(236,72,153,0.34) 0deg, rgba(56,189,248,0.12) 42deg, transparent 72deg, transparent 360deg)',
            }}
          />

          {/* Center self node */}
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
            <div className="relative rounded-full border-2 border-pink-400 bg-slate-950 p-0.5 shadow-lg shadow-pink-500/40">
              <AvatarCircle
                src={userProfile.photoUrl ? resolveAssetUrl(userProfile.photoUrl) : null}
                alt={userProfile.name}
                fallbackText={userProfile.name}
                sizeClass="w-9 h-9"
              />
            </div>
          </div>

          {/* Plotted Eligible Friends */}
          {candidates.map((cand) => {
            const rad = (cand.angleDeg * Math.PI) / 180;
            const leftPct = 50 + Math.cos(rad) * (cand.radiusRatio * 44);
            const topPct = 50 + Math.sin(rad) * (cand.radiusRatio * 44);
            return (
              <button
                key={cand.publicId}
                type="button"
                onClick={() => handleOpenFriendPreview(cand.publicId)}
                style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                className="group absolute z-20 -translate-x-1/2 -translate-y-1/2 focus:outline-none"
                title={`${cand.name} · ${cand.pairGuardCharm.toLocaleString()} Guard Charm`}
              >
                <div className="relative flex flex-col items-center">
                  <div className="relative h-11 w-11 overflow-hidden rounded-full border-2 border-pink-300 bg-slate-900 shadow-lg shadow-pink-500/35 transition-transform group-hover:scale-110">
                    {cand.photoUrl ? (
                      <img src={cand.photoUrl} alt={cand.name} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-pink-500 to-indigo-600 text-xs font-black text-white">
                        {cand.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <span
                    className={`absolute right-0 top-0 h-3 w-3 rounded-full border-2 border-slate-950 ${
                      cand.online ? 'bg-emerald-400' : 'bg-slate-500'
                    }`}
                  />
                  <span className="mt-0.5 max-w-[74px] truncate rounded-full bg-slate-950/90 px-1.5 py-0.5 text-[9px] font-bold text-white shadow">
                    {cand.name}
                  </span>
                </div>
              </button>
            );
          })}

          {radarLoading && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/50">
              <Loader2 className="h-7 w-7 animate-spin text-pink-300" />
            </div>
          )}
        </div>

        {radarError && (
          <div className="rounded-xl border border-rose-400/35 bg-rose-950/50 p-3 text-xs text-rose-200">
            {radarError}
          </div>
        )}

        {radarData && !radarData.enabled && (
          <div className="rounded-xl border border-amber-400/35 bg-amber-950/40 p-3 text-xs text-amber-200">
            CP Find is currently paused by administrators. Check back soon.
          </div>
        )}

        {/* Eligible Candidates List */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-pink-200">
              Resonant Friends ({candidates.length})
            </h3>
            <span className="text-[11px] text-slate-400">
              Tap any friend to view profile &amp; rings
            </span>
          </div>

          {!radarLoading && candidates.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-5 text-center">
              <Sparkles className="mx-auto h-7 w-7 text-pink-300/70" />
              <p className="mt-2 text-sm font-bold text-white">
                No eligible friends on radar yet
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Exchange gifts with a Single friend until your mutual Guard Charm reaches{' '}
                <strong className="text-pink-200">{minCharm.toLocaleString()}</strong> to reveal them here.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {candidates.map((cand) => (
                <div
                  key={cand.publicId}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-pink-400/20 bg-slate-900/80 p-3 transition hover:border-pink-400/50"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full border-2 border-pink-400/60 bg-slate-800">
                      {cand.photoUrl ? (
                        <img src={cand.photoUrl} alt={cand.name} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-pink-500 to-purple-600 text-sm font-black text-white">
                          {cand.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <span
                        className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-slate-900 ${
                          cand.online ? 'bg-emerald-400' : 'bg-slate-500'
                        }`}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-white">{cand.name}</p>
                        {cand.vipLevel > 0 && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                            VIP {cand.vipLevel}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400">
                        ID: {cand.publicId} · {cand.online ? 'Online' : 'Offline'}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] font-bold text-pink-300">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>{formatCompactNumber(cand.pairGuardCharm)} Guard Charm</span>
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenFriendPreview(cand.publicId)}
                    className="min-h-[40px] shrink-0 rounded-xl bg-gradient-to-r from-pink-500 to-fuchsia-600 px-3.5 py-2 text-xs font-black text-white shadow hover:brightness-110"
                  >
                    View Profile
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Friends progressing toward threshold */}
          {belowFriends.length > 0 && (
            <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-3">
              <button
                type="button"
                onClick={() => setShowNearFriends((v) => !v)}
                className="flex w-full items-center justify-between text-xs font-bold text-slate-300"
              >
                <span>Friends Building Guard Charm ({belowFriends.length})</span>
                <span className="text-[11px] text-cyan-300">{showNearFriends ? 'Hide' : 'Show'}</span>
              </button>
              {showNearFriends && (
                <div className="mt-3 space-y-2">
                  {belowFriends.map((f) => {
                    const pct = Math.min(100, Math.round((f.pairGuardCharm / Math.max(1, minCharm)) * 100));
                    return (
                      <div key={f.publicId} className="rounded-xl border border-white/5 bg-slate-950/60 p-2.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-white">{f.name}</span>
                          <span className="font-mono text-[11px] text-pink-300">
                            {f.pairGuardCharm.toLocaleString()} / {minCharm.toLocaleString()}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-pink-500 to-cyan-400"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // RENDER: CP FRIEND PROFILE PREVIEW
  // ───────────────────────────────────────────────────────────────────────────
  if (screen === 'preview') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setScreen('radar')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-slate-900/70 px-3 py-1.5 text-xs font-bold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Radar</span>
          </button>
          <span className="text-xs font-black uppercase tracking-wider text-pink-200">
            CP Profile Preview
          </span>
        </div>

        {previewLoading ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-slate-900/70 py-14 text-slate-300">
            <Loader2 className="h-7 w-7 animate-spin text-pink-400" />
            <p className="mt-2 text-xs">Loading profile &amp; Ring Shop…</p>
          </div>
        ) : previewError || !previewData ? (
          <div className="rounded-2xl border border-rose-400/30 bg-rose-950/40 p-4 text-xs text-rose-200">
            {previewError || 'Unable to load friend profile.'}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Friend Profile Header Card */}
            <div className="rounded-3xl border border-pink-400/25 bg-gradient-to-br from-[#1d1233] to-[#111936] p-4 text-white">
              <div className="flex items-center gap-3.5">
                <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full border-2 border-pink-400 bg-slate-800">
                  {previewData.friend.photoUrl ? (
                    <img
                      src={previewData.friend.photoUrl}
                      alt={previewData.friend.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-pink-500 to-indigo-600 text-lg font-black">
                      {previewData.friend.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <span
                    className={`absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-full border-2 border-slate-950 ${
                      previewData.friend.online ? 'bg-emerald-400' : 'bg-slate-500'
                    }`}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="truncate text-base font-black text-white">{previewData.friend.name}</h3>
                    <span className="rounded bg-indigo-500/25 px-1.5 py-0.5 text-[10px] font-bold text-indigo-200">
                      Lv.{previewData.friend.level}
                    </span>
                    {previewData.friend.vipLevel > 0 && (
                      <span className="rounded bg-amber-500/25 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                        VIP {previewData.friend.vipLevel}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">
                    ID: {previewData.friend.publicId} · {previewData.friend.gender} · {previewData.friend.country}
                  </p>
                  {previewData.friend.bio && (
                    <p className="mt-1 line-clamp-2 text-xs text-slate-300">{previewData.friend.bio}</p>
                  )}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-pink-400/25 bg-slate-950/60 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-pink-400" />
                  <span className="text-xs font-bold text-pink-100">
                    Mutual Guard Charm: {previewData.pairGuardCharm.toLocaleString()}
                  </span>
                </div>
                {previewData.eligible ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-black text-emerald-300">
                    <UserCheck className="h-3.5 w-3.5" />
                    CP Eligible
                  </span>
                ) : (
                  <span className="text-[11px] font-bold text-amber-300">Not Eligible</span>
                )}
              </div>

              {previewData.ineligibleReason && (
                <p className="mt-2 rounded-xl border border-amber-400/30 bg-amber-950/40 px-3 py-2 text-xs text-amber-200">
                  {previewData.ineligibleReason}
                </p>
              )}
            </div>

            {/* Ring Selection or Buy Ring Now */}
            <div className="space-y-3 rounded-3xl border border-white/10 bg-slate-900/80 p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="flex items-center gap-1.5 text-sm font-black text-white">
                    <Gem className="h-4 w-4 text-pink-400" />
                    Couple Ring Packages
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    {previewData.hasUsableRing
                      ? `You own ${previewData.usableOwnedRings.length} ready ring(s). Select one to send your proposal.`
                      : 'Buy a Couple Ring from the Ring Shop to propose to this friend.'}
                  </p>
                </div>
                <span className="text-xs font-bold text-amber-300">
                  {formatCompactNumber(previewData.viewerCoins)} Coins
                </span>
              </div>

              {/* Owned Usable Rings */}
              {previewData.usableOwnedRings.length > 0 && (
                <div className="grid grid-cols-2 gap-2.5">
                  {previewData.usableOwnedRings.map((ring) => {
                    const isPicked = selectedRing?.id === ring.id;
                    return (
                      <button
                        key={ring.id}
                        type="button"
                        onClick={() => setSelectedRingId(ring.id)}
                        className={`flex flex-col items-center rounded-2xl border p-3 text-center transition ${
                          isPicked
                            ? 'border-pink-400 bg-pink-500/20 shadow-lg shadow-pink-500/20'
                            : 'border-white/10 bg-slate-950/60 hover:border-pink-400/40'
                        }`}
                      >
                        <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl bg-slate-900">
                          {ring.imageUrl ? (
                            <img src={ring.imageUrl} alt={ring.name} className="h-12 w-12 object-contain" />
                          ) : (
                            <Gem className="h-7 w-7 text-pink-300" />
                          )}
                        </div>
                        <p className="mt-1.5 line-clamp-1 text-xs font-bold text-white">{ring.name}</p>
                        <span className="mt-0.5 text-[10px] font-extrabold text-emerald-300">
                          Owned · Ready
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Primary Action CTA */}
              {previewData.existingPendingProposal ? (
                <div className="rounded-2xl border border-cyan-400/30 bg-cyan-950/40 p-3 text-center">
                  <p className="text-xs font-bold text-cyan-200">
                    {previewData.existingPendingProposal.direction === 'outgoing'
                      ? `Pending proposal already sent (${previewData.existingPendingProposal.ringName}).`
                      : `${previewData.friend.name} already sent you a proposal (${previewData.existingPendingProposal.ringName})!`}
                  </p>
                  {onOpenDirectChat && (
                    <button
                      type="button"
                      onClick={() => onOpenDirectChat(previewData.friend.publicId)}
                      className="mt-2 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-black text-slate-950"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>Open 1-to-1 Chat</span>
                    </button>
                  )}
                </div>
              ) : previewData.hasUsableRing ? (
                <button
                  type="button"
                  disabled={!previewData.eligible}
                  onClick={() => handleOpenCompose(selectedRing?.id)}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-pink-500 via-rose-500 to-fuchsia-600 px-5 py-3 text-sm font-black text-white shadow-lg shadow-pink-600/30 hover:brightness-110 disabled:opacity-40"
                >
                  <Heart className="h-4 w-4" />
                  <span>SEND PROPOSAL</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onBuyRingNow({
                      publicId: previewData.friend.publicId,
                      name: previewData.friend.name,
                    })
                  }
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-pink-500 px-5 py-3 text-sm font-black text-white shadow-lg hover:brightness-110"
                >
                  <ShoppingBag className="h-4 w-4" />
                  <span>BUY RING NOW</span>
                </button>
              )}

              {/* Shop Ring Packages Showcase */}
              <div className="pt-2">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Ring Shop Collection ({previewData.ringPackages.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onBuyRingNow({
                        publicId: previewData.friend.publicId,
                        name: previewData.friend.name,
                      })
                    }
                    className="text-[11px] font-bold text-amber-300 hover:underline"
                  >
                    Open Ring Shop →
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {previewData.ringPackages.slice(0, 6).map((ring) => (
                    <div
                      key={ring.id}
                      className="flex flex-col items-center rounded-xl border border-white/10 bg-slate-950/60 p-2 text-center"
                    >
                      {ring.imageUrl ? (
                        <img src={ring.imageUrl} alt={ring.name} className="h-10 w-10 object-contain" />
                      ) : (
                        <Gem className="h-7 w-7 text-pink-300" />
                      )}
                      <p className="mt-1 line-clamp-1 text-[10px] font-bold text-white">{ring.name}</p>
                      <p className="text-[10px] font-semibold text-amber-300">
                        {formatCompactNumber(ring.priceCoins)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // RENDER: PROPOSAL CREATION CARD
  // ───────────────────────────────────────────────────────────────────────────
  if (screen === 'compose' && previewData && selectedRing) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setScreen('preview')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-slate-900/70 px-3 py-1.5 text-xs font-bold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </button>
          <span className="text-xs font-black uppercase tracking-wider text-pink-200">
            Create CP Proposal
          </span>
        </div>

        <div className="space-y-4 rounded-3xl border border-pink-400/35 bg-gradient-to-b from-[#23123d] via-[#191433] to-[#11182c] p-4 text-white shadow-2xl">
          {/* Sender <-> Receiver Pair Header */}
          <div className="flex items-center justify-center gap-4 pt-1">
            <div className="flex flex-col items-center">
              <AvatarCircle
                src={userProfile.photoUrl ? resolveAssetUrl(userProfile.photoUrl) : null}
                alt={userProfile.name}
                fallbackText={userProfile.name}
                sizeClass="w-12 h-12"
              />
              <span className="mt-1 max-w-[92px] truncate text-xs font-bold text-white">
                {userProfile.name}
              </span>
            </div>

            <div className="flex flex-col items-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full border border-pink-300/60 bg-pink-500/20 shadow-lg shadow-pink-500/30">
                {selectedRing.imageUrl ? (
                  <img src={selectedRing.imageUrl} alt={selectedRing.name} className="h-9 w-9 object-contain" />
                ) : (
                  <Gem className="h-6 w-6 text-pink-300" />
                )}
              </div>
              <span className="mt-1 text-[10px] font-black text-amber-300">{selectedRing.name}</span>
            </div>

            <div className="flex flex-col items-center">
              <div className="h-12 w-12 overflow-hidden rounded-full border-2 border-pink-400 bg-slate-800">
                {previewData.friend.photoUrl ? (
                  <img
                    src={previewData.friend.photoUrl}
                    alt={previewData.friend.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-pink-500 to-indigo-600 text-sm font-black">
                    {previewData.friend.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
              </div>
              <span className="mt-1 max-w-[92px] truncate text-xs font-bold text-white">
                {previewData.friend.name}
              </span>
            </div>
          </div>

          {/* Proposal Note */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-bold text-pink-100">Proposal Note</label>
              <span className="text-[10px] text-slate-400">{proposalNote.length}/240</span>
            </div>
            <textarea
              rows={3}
              maxLength={240}
              value={proposalNote}
              onChange={(e) => setProposalNote(e.target.value)}
              placeholder={`Write a heartfelt message for ${previewData.friend.name}…`}
              className="w-full rounded-2xl border border-white/15 bg-slate-950/70 p-3 text-sm text-white placeholder-slate-500 focus:border-pink-400 focus:outline-none"
            />
          </div>

          {/* Optional Gift Attachment */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-xs font-bold text-pink-100">
                <GiftIcon className="h-3.5 w-3.5 text-amber-300" />
                Attach Optional Game Gift
              </label>
              {selectedGift && (
                <button
                  type="button"
                  onClick={() => setSelectedGiftId('')}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-300"
                >
                  <X className="h-3 w-3" />
                  Remove
                </button>
              )}
            </div>
            <p className="text-[10px] text-slate-400">
              Coins are held safely in escrow: delivered with Charm &amp; Soul-Realm EXP if accepted, or 100% refunded if declined.
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {previewData.selectableGifts.map((gift) => {
                const picked = selectedGiftId === gift.id;
                const affordable = previewData.viewerCoins >= gift.cost;
                return (
                  <button
                    key={gift.id}
                    type="button"
                    disabled={!affordable}
                    onClick={() => setSelectedGiftId(picked ? '' : gift.id)}
                    className={`flex w-24 shrink-0 flex-col items-center rounded-xl border p-2 text-center transition ${
                      picked
                        ? 'border-amber-400 bg-amber-500/20'
                        : 'border-white/10 bg-slate-950/60 hover:border-white/25'
                    } ${!affordable ? 'opacity-40' : ''}`}
                  >
                    {gift.artworkUrl ? (
                      <img src={gift.artworkUrl} alt={gift.name} className="h-9 w-9 object-contain" />
                    ) : (
                      <GiftIcon className="h-7 w-7 text-pink-300" />
                    )}
                    <span className="mt-1 line-clamp-1 text-[10px] font-bold text-white">{gift.name}</span>
                    <span className="text-[10px] text-amber-300">{formatCompactNumber(gift.cost)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {submitError && (
            <div className="rounded-xl border border-rose-400/35 bg-rose-950/60 p-3 text-xs text-rose-200">
              {submitError}
            </div>
          )}

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSendProposal()}
            className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-pink-500 via-rose-500 to-fuchsia-600 px-5 py-3 text-sm font-black text-white shadow-xl shadow-pink-600/35 hover:brightness-110 disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Sending Proposal…</span>
              </>
            ) : (
              <>
                <Send className="h-4 w-4" />
                <span>
                  SEND PROPOSAL{selectedGift ? ` (+ ${selectedGift.name})` : ''}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // RENDER: PROPOSAL SENT CONFIRMATION
  // ───────────────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-4 rounded-3xl border border-emerald-400/30 bg-gradient-to-b from-[#13292c] to-[#0f172a] p-6 text-center text-white">
      <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-400" />
      <h3 className="text-lg font-black text-white">CP Proposal Delivered!</h3>
      <p className="text-xs leading-relaxed text-slate-300">
        Your interactive CP Proposal Card with{' '}
        <strong className="text-amber-300">{sentSummary?.ringName}</strong>
        {sentSummary?.giftName ? (
          <>
            {' '}
            and <strong className="text-pink-300">{sentSummary.giftName}</strong>
          </>
        ) : null}{' '}
        has been sent to <strong className="text-white">{sentSummary?.toName}</strong> in 1-to-1 Chat.
      </p>
      <div className="flex flex-col gap-2.5 pt-2 sm:flex-row sm:justify-center">
        {onOpenDirectChat && sentSummary?.toPublicId && (
          <button
            type="button"
            onClick={() => onOpenDirectChat(sentSummary.toPublicId)}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-pink-500 to-fuchsia-600 px-5 py-2.5 text-xs font-black text-white shadow"
          >
            <MessageCircle className="h-4 w-4" />
            <span>View Proposal in Chat</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setScreen('entry')}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-5 py-2.5 text-xs font-bold text-white"
        >
          <Crown className="h-4 w-4 text-amber-300" />
          <span>Back to CP Hub</span>
        </button>
      </div>
    </div>
  );
};
