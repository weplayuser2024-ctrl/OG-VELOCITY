import React, { useState } from 'react';
import { ChevronLeft, Crown, Gift, ShieldOff, Trash2 } from 'lucide-react';
import { AvatarArt } from '../graphics/AvatarArt';
import { VipBadgeArt } from '../graphics/SpriteArtwork';
import type { AvatarConfig, GuardRankEntry } from '../types';
import { formatCompactNumber } from '../utils/numberFormat';

interface GuardRankingViewProps {
  isOpen: boolean;
  loading?: boolean;
  targetAvatar: AvatarConfig;
  totalGuardCoins: number;
  guards: GuardRankEntry[];
  currentUserUid?: string;
  canManageGuards?: boolean;
  onClose: () => void;
  onInspectUserById?: (uid: string) => void;
  onRemoveGuard?: (guardUid: string, ownerUid: string) => Promise<void> | void;
}

const PODIUM_STYLES = {
  1: {
    frameGradient: 'from-[#FFE89C] via-[#EAB308] to-[#B45309]',
    innerBg: 'from-[#FFFBEB] via-[#FEF3C7] to-[#FDE68A]',
    crownColor: 'text-amber-300',
    gemFill: '#FB7185',
    textColor: 'text-amber-950',
    scoreColor: 'text-rose-600',
  },
  2: {
    frameGradient: 'from-[#E2E8F0] via-[#94A3B8] to-[#475569]',
    innerBg: 'from-[#F8FAFC] via-[#E2E8F0] to-[#CBD5E1]',
    crownColor: 'text-sky-300',
    gemFill: '#A855F7',
    textColor: 'text-slate-900',
    scoreColor: 'text-rose-600',
  },
  3: {
    frameGradient: 'from-[#FECDD3] via-[#FB7185] to-[#BE123C]',
    innerBg: 'from-[#FFF1F2] via-[#FFE4E6] to-[#FECDD3]',
    crownColor: 'text-amber-200',
    gemFill: '#F59E0B',
    textColor: 'text-rose-950',
    scoreColor: 'text-rose-700',
  },
} as const;

export const GuardRankingView: React.FC<GuardRankingViewProps> = ({
  isOpen,
  loading = false,
  targetAvatar,
  totalGuardCoins,
  guards,
  currentUserUid,
  canManageGuards = false,
  onClose,
  onInspectUserById,
  onRemoveGuard,
}) => {
  const [confirmEntry, setConfirmEntry] = useState<GuardRankEntry | null>(null);
  const [removingUid, setRemovingUid] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);

  if (!isOpen) return null;

  const ownerUid = targetAvatar.publicId || targetAvatar.uid;
  const isViewerOwner = Boolean(
    canManageGuards ||
      (currentUserUid &&
        (currentUserUid === targetAvatar.uid || currentUserUid === targetAvatar.publicId))
  );

  const canRemoveEntry = (entry: GuardRankEntry) => {
    if (!onRemoveGuard) return false;
    if (isViewerOwner) return true;
    return Boolean(
      currentUserUid && (currentUserUid === entry.uid || currentUserUid === entry.publicId)
    );
  };

  const handleConfirmRemove = async () => {
    if (!confirmEntry || !onRemoveGuard) return;
    const guardUid = confirmEntry.publicId || confirmEntry.uid;
    setRemovingUid(guardUid);
    setRemoveError(null);
    try {
      await onRemoveGuard(guardUid, ownerUid);
      setConfirmEntry(null);
    } catch (err) {
      setRemoveError(err instanceof Error ? err.message : 'Unable to remove guard relationship.');
    } finally {
      setRemovingUid(null);
    }
  };

  const podiumSlots: Array<{ entry: GuardRankEntry | undefined; rank: 1 | 2 | 3 }> = [
    { entry: guards[1], rank: 2 },
    { entry: guards[0], rank: 1 },
    { entry: guards[2], rank: 3 },
  ];

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-[#12101A] text-white">
      {/* Top App Bar */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.06] bg-[#12101A]/95 px-4 pt-4 pb-2.5 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.06] text-white transition hover:bg-white/[0.14]"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <h1 className="font-display text-lg font-extrabold tracking-tight text-white">Guard</h1>
        </div>
        {isViewerOwner && guards.length > 0 && (
          <span className="text-[11px] font-medium text-slate-400">
            Tap shield to manage
          </span>
        )}
      </header>

      <div className="flex-1 overflow-y-auto px-4 pb-8">
        {/* Total Guard Summary Card */}
        <div className="mt-3 flex items-center gap-3.5 rounded-2xl border border-rose-400/20 bg-gradient-to-r from-[#261926] via-[#211724] to-[#1A1526] px-4 py-3.5 shadow-lg">
          <div className="shrink-0 overflow-visible rounded-full border-2 border-white/25 p-0.5">
            <AvatarArt avatar={targetAvatar} size={56} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-slate-200">Total Guard</div>
            <div className="mt-1 flex items-center gap-1.5 font-mono-tabular text-2xl font-black text-[#FF4D79]">
              <Gift className="h-5 w-5 shrink-0 text-[#FF4D79]" />
              <span>{Math.max(0, totalGuardCoins).toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Guard Ranking Section */}
        <h2 className="mt-5 font-display text-base font-extrabold tracking-tight text-white">
          Guard Ranking
        </h2>

        {loading ? (
          <div className="mt-8 rounded-2xl border border-white/10 bg-[#1B1726] py-12 text-center text-xs text-slate-400">
            Loading Guard Ranking...
          </div>
        ) : guards.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-white/10 bg-[#1B1726] py-12 text-center text-xs text-slate-400">
            No guards recorded yet — gifts sent to this user rank here.
          </div>
        ) : (
          <>
            {/* Top 3 Ornate Shield Podiums (#2 | #1 | #3) */}
            <div className="mt-5 grid grid-cols-3 items-end gap-2.5 pt-3 pb-4">
              {podiumSlots.map(({ entry, rank }) => {
                if (!entry) {
                  return <div key={`guard-empty-${rank}`} className="h-32" />;
                }
                const style = PODIUM_STYLES[rank];
                const isFirst = rank === 1;
                const removable = canRemoveEntry(entry);
                return (
                  <div
                    key={entry.uid}
                    className={`relative flex flex-col items-center text-center ${
                      isFirst ? '-translate-y-2.5' : ''
                    }`}
                  >
                    {removable && (
                      <button
                        type="button"
                        onClick={() => {
                          setRemoveError(null);
                          setConfirmEntry(entry);
                        }}
                        title="Remove Guard Relationship"
                        aria-label={`Remove guard ${entry.name}`}
                        className="absolute top-1 right-0 z-30 flex h-7 w-7 items-center justify-center rounded-full border border-rose-400/50 bg-[#1A0D18]/90 text-rose-300 shadow hover:bg-rose-500 hover:text-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onInspectUserById?.(entry.publicId || entry.uid);
                      }}
                      className="group relative flex w-full flex-col items-center text-center transition-transform hover:scale-[1.03]"
                    >
                      {/* Top Crown Crest */}
                      <div
                        className={`relative z-20 -mb-2.5 flex items-center justify-center rounded-full bg-[#12101A] px-1.5 py-0.5 shadow ${
                          isFirst ? 'scale-110' : ''
                        }`}
                      >
                        <Crown className={`h-4 w-4 ${style.crownColor} fill-current`} />
                      </div>

                      {/* Ornate Shield Frame */}
                      <div
                        className={`relative w-full rounded-t-2xl rounded-b-[26px] bg-gradient-to-b p-[2.5px] shadow-[0_10px_24px_rgba(0,0,0,0.48)] ${style.frameGradient}`}
                      >
                        <div
                          className={`flex flex-col items-center rounded-t-[14px] rounded-b-[23px] bg-gradient-to-b px-1.5 pt-3 pb-3 ${style.innerBg}`}
                        >
                          <div className="overflow-visible rounded-full border-2 border-white shadow-md">
                            <AvatarArt
                              avatar={{
                                ...targetAvatar,
                                uid: entry.uid,
                                publicId: entry.publicId,
                                name: entry.name,
                                photoUrl: entry.photoUrl ?? undefined,
                                equippedFrameId: entry.equippedFrameId ?? null,
                                accountRole: undefined,
                                isOfficialAdmin: entry.equippedFrameId === 'frame-official-admin',
                              }}
                              size={isFirst ? 54 : 46}
                              frameId={entry.equippedFrameId ?? undefined}
                            />
                          </div>

                          <div className="mt-2 flex w-full items-center justify-center gap-0.5 px-0.5">
                            <span className={`truncate text-[11px] font-black ${style.textColor}`}>
                              {entry.name}
                            </span>
                            {entry.vipLevel >= 1 && <VipBadgeArt level={entry.vipLevel} size={14} />}
                          </div>

                          <div
                            className={`mt-0.5 font-mono-tabular text-[11px] font-black ${style.scoreColor}`}
                          >
                            {isFirst ? formatCompactNumber(entry.totalCoins) : entry.totalCoins.toLocaleString()}
                          </div>
                        </div>
                      </div>

                      {/* Bottom Gem Tip */}
                      <div
                        className="relative z-20 -mt-1.5 h-3 w-3 rotate-45 rounded-[2px] border border-white/80 shadow"
                        style={{ backgroundColor: style.gemFill }}
                      />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Ranks 4+ Rows (and 1-3 only if viewer can manage/remove them) */}
            <div className="mt-2 space-y-2">
              {guards.map((g) => {
                const removable = canRemoveEntry(g);
                if (g.rank <= 3 && !removable) return null;
                return (
                  <div
                    key={g.uid}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/[0.06] bg-[#1C1929] px-3.5 py-2.5 transition hover:border-purple-400/35 hover:bg-[#231F33]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onInspectUserById?.(g.publicId || g.uid);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span className="w-6 text-center font-mono-tabular text-sm font-black text-slate-300">
                        {g.rank}
                      </span>
                      <AvatarArt
                        avatar={{
                          ...targetAvatar,
                          uid: g.uid,
                          publicId: g.publicId,
                          name: g.name,
                          photoUrl: g.photoUrl ?? undefined,
                          equippedFrameId: g.equippedFrameId ?? null,
                          accountRole: undefined,
                          isOfficialAdmin: g.equippedFrameId === 'frame-official-admin',
                        }}
                        size={42}
                        frameId={g.equippedFrameId ?? undefined}
                      />
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-white">{g.name}</span>
                        {g.vipLevel >= 1 && <VipBadgeArt level={g.vipLevel} size={16} />}
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <div className="text-right leading-tight">
                        <div className="font-mono-tabular text-sm font-black text-[#FF4D79]">
                          {g.totalCoins.toLocaleString()}
                        </div>
                        <div className="mt-0.5 text-[11px] font-semibold text-slate-400">Guard</div>
                      </div>
                      {removable && (
                        <button
                          type="button"
                          onClick={() => {
                            setRemoveError(null);
                            setConfirmEntry(g);
                          }}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-rose-400/35 bg-rose-500/15 text-rose-300 transition hover:bg-rose-500 hover:text-white"
                          title="Remove Guard Relationship"
                          aria-label={`Remove guard ${g.name}`}
                        >
                          <ShieldOff className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Confirm Remove Guard Modal */}
      {confirmEntry && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm dark:bg-black/75">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm rounded-3xl border border-rose-200 bg-white p-5 text-slate-900 shadow-2xl dark:border-rose-400/30 dark:bg-[#12162A] dark:text-white"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300">
                <ShieldOff className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold">Remove Guard Relationship</h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Remove {confirmEntry.name} from {targetAvatar.name}&apos;s Guard list?
                </p>
              </div>
            </div>

            <p className="mt-3 rounded-xl border border-violet-100 bg-violet-50/70 px-3 py-2 text-[11px] text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
              Historical coin balances and charm totals remain untouched; only the active Guard bond is removed.
            </p>

            {removeError && (
              <div className="mt-3 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-400/40 dark:bg-rose-500/15 dark:text-rose-200">
                {removeError}
              </div>
            )}

            <div className="mt-4 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={Boolean(removingUid)}
                onClick={() => setConfirmEntry(null)}
                className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-100 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(removingUid)}
                onClick={() => void handleConfirmRemove()}
                className="min-h-[40px] rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {removingUid ? 'Removing...' : 'Remove Guard'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
