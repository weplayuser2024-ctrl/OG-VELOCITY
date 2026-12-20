import React, { useState } from 'react';
import {
  Check,
  Clock,
  Gem,
  Gift as GiftIcon,
  Heart,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { ChatMessageItem } from '../types';

export type CpProposalMeta = NonNullable<ChatMessageItem['cpProposalMeta']>;

interface CpProposalChatCardProps {
  meta: CpProposalMeta;
  isSelfSender: boolean;
  viewerUid: string;
  viewerPublicId?: string;
  authToken?: string | null;
  onRespondProposal: (proposalId: string, accept: boolean) => Promise<void>;
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  pending: {
    label: 'Pending',
    cls: 'border-amber-300/45 bg-amber-500/20 text-amber-200',
  },
  accepted: {
    label: 'Accepted',
    cls: 'border-emerald-300/45 bg-emerald-500/20 text-emerald-200',
  },
  rejected: {
    label: 'Rejected',
    cls: 'border-rose-300/45 bg-rose-500/20 text-rose-200',
  },
  cancelled: {
    label: 'Cancelled',
    cls: 'border-slate-400/35 bg-slate-500/20 text-slate-300',
  },
  expired: {
    label: 'Expired',
    cls: 'border-slate-400/35 bg-slate-600/25 text-slate-300',
  },
};

export const CpProposalChatCard: React.FC<CpProposalChatCardProps> = ({
  meta,
  isSelfSender,
  viewerUid,
  viewerPublicId,
  authToken,
  onRespondProposal,
}) => {
  const [busyAction, setBusyAction] = useState<'accept' | 'reject' | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [liveDetail, setLiveDetail] = useState<CpProposalMeta | null>(null);

  const effective = liveDetail ?? meta;
  const status = effective.status || 'pending';
  const badge = STATUS_BADGE[status] ?? STATUS_BADGE.pending;

  const isReceiver =
    !isSelfSender &&
    (effective.toUid === viewerPublicId || effective.toUid === viewerUid || !effective.toUid);
  const canRespond = status === 'pending' && isReceiver;

  const handleOpenDetail = async () => {
    setDetailOpen(true);
    setDetailLoading(true);
    try {
      const headers: Record<string, string> = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const resp = await fetch(`/api/cp/proposals/${encodeURIComponent(effective.proposalId)}/detail`, {
        headers,
        credentials: 'include',
      });
      if (resp.ok) {
        const data = (await resp.json()) as {
          ok?: boolean;
          proposal?: CpProposalMeta & { id?: string };
        };
        if (data.ok && data.proposal) {
          setLiveDetail({
            ...effective,
            ...data.proposal,
            proposalId: data.proposal.id || effective.proposalId,
          });
        }
      }
    } catch {
      // keep existing card metadata
    } finally {
      setDetailLoading(false);
    }
  };

  const handleRespond = async (accept: boolean, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!canRespond || busyAction) return;
    setBusyAction(accept ? 'accept' : 'reject');
    setLocalError(null);
    try {
      await onRespondProposal(effective.proposalId, accept);
      setLiveDetail((prev) => ({
        ...(prev ?? effective),
        status: accept ? 'accepted' : 'rejected',
      }));
      setDetailOpen(false);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to process response.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <>
      <div
        onClick={() => void handleOpenDetail()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') void handleOpenDetail();
        }}
        className="w-full max-w-[300px] cursor-pointer overflow-hidden rounded-2xl border border-pink-400/45 bg-gradient-to-br from-[#2a1144] via-[#1c1338] to-[#111933] text-left text-white shadow-xl shadow-pink-950/40 transition hover:border-pink-300/75"
      >
        {/* Top Banner */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-pink-500/15 px-3.5 py-2">
          <span className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-pink-200">
            <Heart className="h-3.5 w-3.5 fill-pink-400 text-pink-400" />
            CP Proposal
          </span>
          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${badge.cls}`}>
            {badge.label}
          </span>
        </div>

        {/* Body */}
        <div className="space-y-2.5 p-3.5">
          {/* Sender & Ring */}
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-pink-300/40 bg-slate-950/80">
              {effective.ringImageUrl ? (
                <img
                  src={effective.ringImageUrl}
                  alt={effective.ringName}
                  className="h-10 w-10 object-contain"
                />
              ) : (
                <Gem className="h-6 w-6 text-pink-300" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-black text-white">{effective.fromName}</p>
              <p className="truncate text-[11px] font-bold text-amber-300">{effective.ringName}</p>
              {typeof effective.pairGuardCharm === 'number' && effective.pairGuardCharm > 0 && (
                <p className="mt-0.5 flex items-center gap-1 text-[10px] text-pink-200/80">
                  <ShieldCheck className="h-3 w-3 text-pink-400" />
                  {effective.pairGuardCharm.toLocaleString()} Guard Charm
                </p>
              )}
            </div>
          </div>

          {/* Note */}
          {effective.note && (
            <div className="rounded-xl border border-white/10 bg-slate-950/60 px-2.5 py-2 text-xs italic leading-relaxed text-pink-100/90">
              “{effective.note}”
            </div>
          )}

          {/* Optional Gift Preview */}
          {effective.giftName && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-300/25 bg-amber-500/10 px-2.5 py-1.5">
              {effective.giftImageUrl ? (
                <img
                  src={effective.giftImageUrl}
                  alt={effective.giftName}
                  className="h-7 w-7 shrink-0 object-contain"
                />
              ) : (
                <GiftIcon className="h-4 w-4 shrink-0 text-amber-300" />
              )}
              <span className="truncate text-[11px] font-bold text-amber-100">
                Attached Gift: {effective.giftName}
              </span>
            </div>
          )}

          {localError && (
            <p className="rounded-lg bg-rose-950/70 px-2 py-1 text-[11px] text-rose-200">{localError}</p>
          )}

          {/* Receiver Action Buttons */}
          {canRespond ? (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={(e) => void handleRespond(false, e)}
                className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-extrabold text-slate-100 hover:bg-white/15 disabled:opacity-50"
              >
                {busyAction === 'reject' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <X className="h-3.5 w-3.5" />
                )}
                <span>REJECT</span>
              </button>
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={(e) => void handleRespond(true, e)}
                className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-pink-500 via-rose-500 to-fuchsia-600 px-3 py-1.5 text-xs font-black text-white shadow-md shadow-pink-600/30 hover:brightness-110 disabled:opacity-50"
              >
                {busyAction === 'accept' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>ACCEPT</span>
              </button>
            </div>
          ) : (
            <p className="pt-0.5 text-center text-[10px] font-semibold text-slate-400">
              Tap card to view full proposal details
            </p>
          )}
        </div>
      </div>

      {/* Full CP Proposal Details Modal */}
      {detailOpen && (
        <div
          className="fixed inset-0 z-[135] flex items-center justify-center bg-slate-950/80 p-4"
          onClick={() => setDetailOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="CP Proposal Details"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm overflow-hidden rounded-3xl border border-pink-400/40 bg-gradient-to-b from-[#251140] to-[#10182d] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-pink-200">
                <Sparkles className="h-4 w-4 text-pink-400" />
                CP Proposal Details
              </span>
              <button
                type="button"
                onClick={() => setDetailOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-slate-200 hover:bg-white/20"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {detailLoading ? (
              <div className="flex justify-center py-10">
                <Loader2 className="h-6 w-6 animate-spin text-pink-300" />
              </div>
            ) : (
              <div className="mt-4 space-y-3.5">
                <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-950/60 p-3">
                  <div>
                    <p className="text-[10px] uppercase text-slate-400">From</p>
                    <p className="text-sm font-black text-white">{effective.fromName}</p>
                    <p className="text-[10px] text-slate-400">ID: {effective.fromUid}</p>
                  </div>
                  <Heart className="h-5 w-5 fill-pink-400 text-pink-400" />
                  <div className="text-right">
                    <p className="text-[10px] uppercase text-slate-400">To</p>
                    <p className="text-sm font-black text-white">{effective.toName}</p>
                    <p className="text-[10px] text-slate-400">ID: {effective.toUid}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-2xl border border-pink-300/25 bg-pink-500/10 p-3">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-slate-950/70">
                    {effective.ringImageUrl ? (
                      <img src={effective.ringImageUrl} alt={effective.ringName} className="h-11 w-11 object-contain" />
                    ) : (
                      <Gem className="h-7 w-7 text-pink-300" />
                    )}
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-pink-200">Couple Ring</p>
                    <p className="text-sm font-black text-amber-300">{effective.ringName}</p>
                    <span className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                </div>

                {effective.note && (
                  <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-3">
                    <p className="text-[10px] font-bold uppercase text-slate-400">Proposal Note</p>
                    <p className="mt-1 text-xs leading-relaxed text-pink-50">“{effective.note}”</p>
                  </div>
                )}

                {effective.giftName && (
                  <div className="flex items-center gap-3 rounded-2xl border border-amber-300/30 bg-amber-500/10 p-3">
                    {effective.giftImageUrl ? (
                      <img src={effective.giftImageUrl} alt={effective.giftName} className="h-10 w-10 object-contain" />
                    ) : (
                      <GiftIcon className="h-6 w-6 text-amber-300" />
                    )}
                    <div>
                      <p className="text-[10px] font-bold uppercase text-amber-200">Attached Gift</p>
                      <p className="text-xs font-black text-white">{effective.giftName}</p>
                    </div>
                  </div>
                )}

                {effective.expiresAt && status === 'pending' && (
                  <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <Clock className="h-3.5 w-3.5" />
                    Expires {new Date(effective.expiresAt).toLocaleString()}
                  </p>
                )}

                {canRespond && (
                  <div className="grid grid-cols-2 gap-2.5 pt-2">
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={(e) => void handleRespond(false, e)}
                      className="min-h-[44px] rounded-2xl border border-white/15 bg-white/10 text-xs font-extrabold text-white hover:bg-white/15 disabled:opacity-50"
                    >
                      {busyAction === 'reject' ? 'Declining…' : 'REJECT'}
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={(e) => void handleRespond(true, e)}
                      className="min-h-[44px] rounded-2xl bg-gradient-to-r from-pink-500 via-rose-500 to-fuchsia-600 text-xs font-black text-white shadow-lg disabled:opacity-50"
                    >
                      {busyAction === 'accept' ? 'Accepting…' : 'ACCEPT'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
