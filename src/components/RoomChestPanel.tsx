import React, { useEffect, useState } from 'react';
import { Clock, Crown, RefreshCw, X } from 'lucide-react';
import {
  TreasureChestArt,
  type ChestPaletteVariant,
} from '../graphics/TreasureChestArt';
import {
  ChestOpeningOverlay,
  type ChestRewardDisplayItem,
} from './ChestOpeningOverlay';
import { soundFx } from '../utils/soundFx';
import type {
  RoomChestOpeningAnimationStyle,
  RoomChestSlotRuntimeStatus,
  UserRoomChestSnapshot,
} from '../types';

interface RoomChestPanelProps {
  open: boolean;
  onClose: () => void;
  snapshot: UserRoomChestSnapshot | null;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  claimingSlot: number | null;
  onClaimSlot: (slotIndex: number) => Promise<{
    ok: boolean;
    slotName?: string;
    rewards?: ChestRewardDisplayItem[];
    error?: string;
  }>;
  onOpenVipModal?: () => void;
}

const SLOT_PALETTES: Record<number, ChestPaletteVariant> = {
  1: 'violet_spark',
  2: 'room_blue',
  3: 'room_crimson',
  4: 'vip_ivory',
  5: 'room_amethyst',
  6: 'emerald_gold',
  7: 'rose_pink',
  8: 'vip_imperial',
};

const REWARD_TYPE_LABELS: Record<string, string> = {
  coins: 'OG Coins',
  animated_gift: 'Animated Gift',
  gift: 'Gift',
  profile_frame: 'Profile Frame',
  ring: 'Ring',
  tag: 'Tag',
  vip_reward: 'VIP Reward',
  seat_effect: 'Seat Effect',
  title: 'Title',
  chat_bubble: 'Chat Bubble',
  inventory_item: 'Inventory Item',
};

function formatCountdown(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const RoomChestPanel: React.FC<RoomChestPanelProps> = ({
  open,
  onClose,
  snapshot,
  loading = false,
  error = null,
  onRetry,
  claimingSlot,
  onClaimSlot,
  onOpenVipModal,
}) => {
  const [tickDelta, setTickDelta] = useState(0);
  const [rewardReveal, setRewardReveal] = useState<{
    slotName: string;
    variant: ChestPaletteVariant;
    closedUrl?: string | null;
    openedUrl?: string | null;
    animationStyle?: RoomChestOpeningAnimationStyle;
    customAnimationUrl?: string | null;
    rewards: ChestRewardDisplayItem[];
  } | null>(null);
  const [inspectSlot, setInspectSlot] = useState<{
    slot: RoomChestSlotRuntimeStatus;
    liveState: RoomChestSlotRuntimeStatus['state'];
    liveRem: number;
    palette: ChestPaletteVariant;
  } | null>(null);
  const [inlineNotice, setInlineNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !snapshot) {
      setTickDelta(0);
      return;
    }
    setTickDelta(0);
    if (!snapshot.eligibleRoom) return;
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setTickDelta(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, snapshot?.serverNowMs, snapshot?.elapsedSeconds, snapshot?.eligibleRoom]);

  if (!open) return null;

  const slots: RoomChestSlotRuntimeStatus[] = (snapshot?.slots ?? []).slice(0, 8);

  const handleTapSlot = async (
    slot: RoomChestSlotRuntimeStatus,
    liveState: RoomChestSlotRuntimeStatus['state'],
    liveRem: number,
    palette: ChestPaletteVariant
  ) => {
    setInlineNotice(null);
    // Any non-claimable chest opens the HD Chest Reward Details Modal displaying all rewards
    if (liveState !== 'claimable') {
      setInspectSlot({ slot, liveState, liveRem, palette });
      return;
    }
    const res = await onClaimSlot(slot.slotIndex);
    if (res.ok) {
      soundFx.playChestOpen();
      setRewardReveal({
        slotName: res.slotName || slot.name,
        variant: palette,
        closedUrl: slot.closedImageUrl,
        openedUrl: slot.openedImageUrl,
        animationStyle: slot.openingAnimationStyle ?? 'gold_burst',
        customAnimationUrl: slot.openingAnimationUrl ?? null,
        rewards: res.rewards || [],
      });
    } else if (res.error) {
      setInlineNotice(res.error);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-black/25"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Double-Bordered Neon Magenta-Gold 8-Chest Bottom Panel (never alters room background) */}
      <div className="fixed inset-x-2.5 bottom-3 z-50 mx-auto max-w-[420px] animate-[slideUp_200ms_cubic-bezier(0.16,1,0.3,1)]">
        <div
          className="relative overflow-hidden rounded-[22px] p-[2px]"
          style={{
            background:
              'linear-gradient(135deg, #FDE047 0%, #EC4899 35%, #A855F7 65%, #FACC15 100%)',
            boxShadow:
              '0 0 32px rgba(217,70,239,0.48), 0 14px 36px rgba(0,0,0,0.85)',
          }}
        >
          <div className="relative overflow-hidden rounded-[20px] bg-gradient-to-b from-[#2A0A47]/97 via-[#1D0634]/98 to-[#120322]/99 p-2 backdrop-blur-md">
            <div className="pointer-events-none absolute inset-x-12 top-0 h-[2.5px] bg-gradient-to-r from-transparent via-fuchsia-300 to-transparent opacity-95" />
            <div className="pointer-events-none absolute inset-x-12 bottom-0 h-[2.5px] bg-gradient-to-r from-transparent via-fuchsia-400 to-transparent opacity-95" />

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Room Chest"
              className="absolute top-1.5 right-1.5 z-10 flex h-5.5 w-5.5 items-center justify-center rounded-full bg-black/45 text-purple-200/80 transition hover:bg-black/75 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>

            {inlineNotice && (
              <div className="mb-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 px-3 py-1 text-center text-[10.5px] font-bold text-amber-100">
                {inlineNotice}
              </div>
            )}

            {snapshot && !snapshot.eligibleRoom && (
              <div className="mb-1.5 rounded-xl border border-purple-300/35 bg-purple-900/45 px-3 py-1 text-center text-[10px] font-semibold text-purple-100">
                Stay timer paused in this room type · Tap any chest to inspect rewards
              </div>
            )}

            {loading && slots.length === 0 ? (
              <div className="grid grid-cols-4 gap-1.5">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="flex h-[84px] animate-pulse flex-col items-center justify-between rounded-[14px] border border-fuchsia-400/25 bg-[#260940]/85 px-1.5 py-2"
                  >
                    <div className="h-11 w-11 rounded-full bg-fuchsia-400/15" />
                    <div className="h-[20px] w-full rounded-full bg-fuchsia-300/15" />
                  </div>
                ))}
              </div>
            ) : error && slots.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-rose-400/30 bg-rose-950/35 px-4 py-6 text-center">
                <p className="text-xs font-semibold text-rose-100">{error}</p>
                {onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FEF08A] via-[#FACC15] to-[#D97706] px-4 py-1.5 text-[11px] font-black text-slate-950 shadow-md"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry
                  </button>
                )}
              </div>
            ) : (
              /* Exactly 8 Genuine HD Treasure Chests in 2 Rows × 4 Columns */
              <div className="grid grid-cols-4 gap-1.5">
                {slots.map((slot) => {
                  const isVip = slot.chestType === 'vip' || slot.slotIndex === 4 || slot.slotIndex === 8;
                  const liveRem = Math.max(0, slot.remainingSeconds - tickDelta);
                  let liveState = slot.state;
                  if (slot.state === 'countdown' && liveRem === 0) {
                    liveState = 'claimable';
                  }
                  const isBusy = claimingSlot === slot.slotIndex;
                  const palette: ChestPaletteVariant =
                    isVip
                      ? slot.slotIndex === 4
                        ? 'vip_ivory'
                        : 'vip_imperial'
                      : SLOT_PALETTES[slot.slotIndex] || 'room_blue';

                  const artState: 'locked' | 'claimable' | 'opened' =
                    liveState === 'opened'
                      ? 'opened'
                      : liveState === 'claimable'
                        ? 'claimable'
                        : 'locked';

                  const customUrl =
                    artState === 'opened' ? slot.openedImageUrl : slot.closedImageUrl;

                  return (
                    <button
                      key={slot.id}
                      type="button"
                      disabled={isBusy || liveState === 'disabled'}
                      onClick={() => void handleTapSlot(slot, liveState, liveRem, palette)}
                      title={`${slot.name} · Tap to view rewards or claim`}
                      className={`group relative flex flex-col items-center justify-between rounded-[14px] border px-1 pt-1 pb-1.5 transition active:scale-95 ${
                        isVip
                          ? 'border-amber-300/65 bg-gradient-to-b from-[#431466]/92 via-[#2A0A45]/96 to-[#1C0530]/98 shadow-[inset_0_0_12px_rgba(251,191,36,0.18)]'
                          : liveState === 'claimable'
                            ? 'border-amber-300/85 bg-gradient-to-b from-[#52187B]/95 via-[#310C50]/96 to-[#1E0634]/98 shadow-[inset_0_0_14px_rgba(253,224,71,0.22)]'
                            : 'border-fuchsia-400/40 bg-gradient-to-b from-[#340E53]/88 via-[#23083C]/94 to-[#160428]/98 hover:border-fuchsia-300/65'
                      }`}
                    >
                      <div className="flex h-[50px] w-full items-center justify-center">
                        <TreasureChestArt
                          variant={palette}
                          state={artState}
                          size={52}
                          customImageUrl={customUrl}
                          className={liveState === 'claimable' ? 'animate-bounce' : ''}
                        />
                      </div>

                      {liveState === 'claimable' ? (
                        <span className="mt-1 inline-flex h-[22px] w-full items-center justify-center rounded-full border border-amber-100/80 bg-gradient-to-b from-[#FEF08A] via-[#FACC15] to-[#D97706] px-1 text-[10px] font-black text-slate-950 shadow-[0_2px_10px_rgba(245,158,11,0.58)]">
                          {isBusy ? '...' : 'Claim'}
                        </span>
                      ) : liveState === 'opened' ? (
                        <span className="mt-1 inline-flex h-[22px] w-full items-center justify-center rounded-full border border-emerald-400/40 bg-emerald-500/18 px-1 text-[9.5px] font-bold text-emerald-200">
                          Opened
                        </span>
                      ) : liveState === 'vip_locked' ? (
                        <span className="mt-1 inline-flex h-[22px] w-full items-center justify-center rounded-full border border-fuchsia-300/30 bg-[#1B072E]/92 px-1 text-[9.5px] font-bold text-amber-100">
                          VIP Only
                        </span>
                      ) : liveState === 'countdown' ? (
                        <span className="mt-1 inline-flex h-[22px] w-full items-center justify-center rounded-full border border-fuchsia-300/35 bg-[#1B072E]/92 px-1 font-mono-tabular text-[10px] font-bold text-white">
                          {formatCountdown(liveRem)}
                        </span>
                      ) : liveState === 'disabled' ? (
                        <span className="mt-1 inline-flex h-[22px] w-full items-center justify-center rounded-full border border-white/10 bg-black/45 px-1 text-[9.5px] font-semibold text-slate-400">
                          Off
                        </span>
                      ) : (
                        <span className="mt-1 inline-flex h-[22px] w-full items-center justify-center rounded-full border border-fuchsia-300/28 bg-[#1B072E]/88 px-1 text-[9.5px] font-semibold text-purple-100/92">
                          Preparing
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* HD Room Chest Reward Details Inspector (on clicking any locked / countdown / VIP / opened chest) */}
      {inspectSlot && (
        <div
          className="fixed inset-0 z-[82] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setInspectSlot(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs overflow-hidden rounded-3xl border border-amber-300/65 bg-gradient-to-b from-[#341059] via-[#1D0736] to-[#120422] p-5 text-white shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h4 className="flex items-center gap-1.5 font-display text-base font-black text-amber-200">
                  {inspectSlot.slot.chestType === 'vip' && <Crown className="h-4 w-4 text-amber-300" />}
                  <span>{inspectSlot.slot.name}</span>
                </h4>
                <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-purple-200/85">
                  <Clock className="h-3 w-3" />
                  <span>
                    {inspectSlot.liveState === 'opened'
                      ? 'Already claimed this cycle'
                      : inspectSlot.liveState === 'vip_locked'
                        ? `Requires VIP ${Math.max(1, inspectSlot.slot.minVipLevel)}+ Membership`
                        : `Time remaining: ${formatCountdown(inspectSlot.liveRem)}`}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectSlot(null)}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-purple-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="my-3 flex justify-center">
              <TreasureChestArt
                variant={inspectSlot.palette}
                state={inspectSlot.liveState === 'opened' ? 'opened' : 'locked'}
                size={84}
                customImageUrl={
                  inspectSlot.liveState === 'opened'
                    ? inspectSlot.slot.openedImageUrl
                    : inspectSlot.slot.closedImageUrl
                }
              />
            </div>

            <div className="mb-1.5 flex items-center justify-between text-[11px] font-extrabold text-amber-200">
              <span>Configured Rewards ({inspectSlot.slot.rewards?.length ?? 0})</span>
              <span className="text-[10px] font-semibold text-purple-200/80">
                {inspectSlot.slot.rewardMode === 'random' ? 'Random Drop %' : 'All Included'}
              </span>
            </div>

            <div className="zayro-scroll max-h-48 space-y-1.5 overflow-y-auto pr-0.5">
              {(inspectSlot.slot.rewards ?? []).map((rw) => (
                <div
                  key={rw.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-amber-300/20 bg-white/[0.06] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-bold text-white">{rw.label}</div>
                    <div className="text-[10px] text-purple-200/80">
                      {REWARD_TYPE_LABELS[rw.rewardType] || rw.rewardType}
                      {inspectSlot.slot.rewardMode === 'random' ? ` · ${rw.probabilityPercent}%` : ''}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono-tabular text-[11px] font-black text-amber-300">
                    ×{rw.quantity.toLocaleString()} {rw.durationDays ? `(${rw.durationDays}d)` : '(Perm)'}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-4 flex gap-2">
              {inspectSlot.liveState === 'vip_locked' && onOpenVipModal ? (
                <>
                  <button
                    type="button"
                    onClick={() => setInspectSlot(null)}
                    className="h-10 flex-1 rounded-full border border-white/20 bg-white/10 text-xs font-bold text-purple-100"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setInspectSlot(null);
                      onClose();
                      onOpenVipModal();
                    }}
                    className="h-10 flex-1 rounded-full bg-gradient-to-r from-[#FEF08A] via-[#F59E0B] to-[#D97706] text-xs font-black text-slate-950 shadow-lg"
                  >
                    Unlock VIP
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setInspectSlot(null)}
                  className="h-10 w-full rounded-full bg-gradient-to-r from-[#FEF08A] via-[#F59E0B] to-[#D97706] text-xs font-black text-slate-950 shadow-lg"
                >
                  Close
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* HD 3-Phase Animated Chest-Opening Ceremony */}
      <ChestOpeningOverlay
        open={Boolean(rewardReveal)}
        title={rewardReveal ? `${rewardReveal.slotName} Opened!` : ''}
        subtitle="Room Chest rewards credited immediately"
        variant={rewardReveal?.variant || 'violet_spark'}
        customClosedUrl={rewardReveal?.closedUrl}
        customOpenedUrl={rewardReveal?.openedUrl}
        animationStyle={rewardReveal?.animationStyle || 'gold_burst'}
        customAnimationUrl={rewardReveal?.customAnimationUrl}
        rewards={rewardReveal?.rewards || []}
        onClose={() => setRewardReveal(null)}
      />
    </>
  );
};

