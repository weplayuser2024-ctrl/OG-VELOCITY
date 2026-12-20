import React, { useMemo, useState } from 'react';
import { Heart, X } from 'lucide-react';
import { AvatarArt } from '../graphics/AvatarArt';
import {
  TreasureChestArt,
  type ChestPaletteVariant,
} from '../graphics/TreasureChestArt';
import {
  GoldenBowConnector,
  OwnerCrownMedallion,
  RelationshipWreathSeat,
  TripleDiamondGoldDivider,
} from '../graphics/RoyalStageArt';
import {
  ChestOpeningOverlay,
  type ChestRewardDisplayItem,
} from './ChestOpeningOverlay';
import { soundFx } from '../utils/soundFx';
import { formatCompactNumber } from '../utils/numberFormat';
import type {
  AvatarConfig,
  RelationshipAdvancementSeatOccupant,
  RelationshipAdvancementState,
  RelationshipChestTierConfig,
  RelationshipChestTierKey,
  VoiceRoom,
} from '../types';

interface RelationshipAdvancementStageProps {
  activeRoom: VoiceRoom;
  userUid: string;
  userInternalUid: string;
  speakerEnabled: boolean;
  relAdvState: RelationshipAdvancementState | null;
  onUpdateRelSeat: (side: 'left' | 'right', action: 'sit' | 'leave') => Promise<{ ok: boolean; error?: string }>;
  onClaimRelChest: (tierKey: RelationshipChestTierKey) => Promise<{
    ok: boolean;
    tierName?: string;
    rewards?: Array<{ rewardType: string; label: string; quantity: number; durationDays: number | null }>;
    error?: string;
  }>;
  onOpenGiftForUser?: (uid: string, name: string) => void;
}

const CHEST_REWARD_TYPE_LABELS: Record<string, string> = {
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

const REL_TIER_PALETTES: Record<RelationshipChestTierKey, ChestPaletteVariant> = {
  normal: 'silver_blue',
  advance: 'royal_blue',
  rare: 'amethyst',
  epic: 'crimson_gold',
  legendary: 'legendary_gold',
};

function makeAvatarConfig(
  uid: string,
  name: string,
  photoUrl?: string | null,
  equippedFrameId?: string | null
): AvatarConfig {
  return {
    id: uid,
    uid,
    name,
    handle: `@${name.toLowerCase().replace(/[^a-z0-9]/g, '') || 'user'}`,
    photoUrl: photoUrl || undefined,
    equippedFrameId: equippedFrameId || undefined,
    skinTone: '#D69E76',
    hairColor: '#1E293B',
    robeColor: '#7C3AED',
    accentColor: '#FDE047',
    ornament: 'crown',
  };
}

export const RelationshipAdvancementStage: React.FC<RelationshipAdvancementStageProps> = ({
  activeRoom,
  userUid,
  userInternalUid,
  speakerEnabled,
  relAdvState,
  onUpdateRelSeat,
  onClaimRelChest,
  onOpenGiftForUser,
}) => {
  const [pulseMsg, setPulseMsg] = useState<string | null>(null);
  const [claimingTier, setClaimingTier] = useState<RelationshipChestTierKey | null>(null);
  const [inspectRelTier, setInspectRelTier] = useState<RelationshipChestTierConfig | null>(null);
  const [chestReveal, setChestReveal] = useState<{
    tierName: string;
    variant: ChestPaletteVariant;
    closedUrl?: string | null;
    openedUrl?: string | null;
    rewards: ChestRewardDisplayItem[];
  } | null>(null);

  const ownerAvatar = makeAvatarConfig(
    activeRoom.ownerUid,
    activeRoom.hostName || 'Owner',
    activeRoom.ownerPhotoUrl,
    activeRoom.ownerEquippedFrameId
  );

  const handleTapRelationshipSeat = async (
    side: 'left' | 'right',
    occupant: RelationshipAdvancementSeatOccupant | null
  ) => {
    const isSelfInSeat =
      occupant &&
      (occupant.uid === userInternalUid ||
        occupant.publicId === userUid ||
        occupant.uid === userUid);
    if (isSelfInSeat) {
      await onUpdateRelSeat(side, 'leave');
      return;
    }
    if (!occupant) {
      const res = await onUpdateRelSeat(side, 'sit');
      if (!res.ok && res.error) {
        setPulseMsg(res.error);
        window.setTimeout(() => setPulseMsg(null), 3000);
      }
      return;
    }
    onOpenGiftForUser?.(occupant.publicId || occupant.uid, occupant.name);
  };

  const handleTapRelationshipChest = async (tier: RelationshipChestTierConfig) => {
    if (claimingTier) return;
    const isClaimed = Boolean(relAdvState?.claimedTiersBySelf.includes(tier.tierKey));
    const canClaimNow =
      Boolean(relAdvState?.hasActiveRelationship) &&
      !isClaimed &&
      (relAdvState?.cumulativeCharm ?? 0) >= tier.requiredCharm &&
      tier.enabled;

    if (!canClaimNow) {
      setInspectRelTier(tier);
      return;
    }

    setClaimingTier(tier.tierKey);
    try {
      const res = await onClaimRelChest(tier.tierKey);
      if (res.ok) {
        if (speakerEnabled) soundFx.playChestOpen();
        setChestReveal({
          tierName: res.tierName || tier.name,
          variant: REL_TIER_PALETTES[tier.tierKey],
          closedUrl: tier.closedImageUrl,
          openedUrl: tier.openedImageUrl,
          rewards: res.rewards || [],
        });
      } else if (res.error) {
        setPulseMsg(res.error);
        window.setTimeout(() => setPulseMsg(null), 3000);
      }
    } finally {
      setClaimingTier(null);
    }
  };

  const relTiers = relAdvState?.tiers ?? [];
  const cumulativeCharm = relAdvState?.cumulativeCharm ?? 0;
  const relProgressPercent = useMemo(() => {
    if (relTiers.length === 0 || cumulativeCharm <= 0) return 0;
    const milestones = relTiers.map((t) => t.requiredCharm);
    const stepSize = 100 / milestones.length;
    for (let i = 0; i < milestones.length; i++) {
      const prev = i === 0 ? 0 : milestones[i - 1];
      const target = milestones[i];
      if (cumulativeCharm < target) {
        const ratio = Math.max(0, Math.min(1, (cumulativeCharm - prev) / Math.max(1, target - prev)));
        return Math.round((i * stepSize + ratio * stepSize) * 10) / 10;
      }
    }
    return 100;
  }, [relTiers, cumulativeCharm]);

  return (
    <div className="relative overflow-visible px-0.5 pt-0.5 pb-1 text-white">
      {/* Top Row: Owner Medallion (Left) | Relationship Advancement Banner (Center) */}
      <div className="relative flex items-start justify-between gap-1">
        <OwnerCrownMedallion
          label="Owner"
          showRibbonBanner
          onClick={() => {
            if (activeRoom.ownerUid) {
              onOpenGiftForUser?.(activeRoom.ownerUid, activeRoom.hostName || 'Owner');
            }
          }}
        >
          <AvatarArt avatar={ownerAvatar} size={40} />
        </OwnerCrownMedallion>

        <div className="flex min-w-0 flex-1 flex-col items-center pt-0.5">
          <div className="flex w-full items-center justify-center gap-1.5 text-center">
            <span className="h-[1px] w-5 shrink-0 bg-gradient-to-r from-transparent to-amber-300/85" />
            <p className="truncate text-[11px] font-bold tracking-wide text-amber-50 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
              {relAdvState?.hasActiveRelationship
                ? `${relAdvState.activeTagLabel || 'BOND'} · ${formatCompactNumber(cumulativeCharm)} Charm`
                : 'Seat Partners & Gift to Unlock Chests'}
            </p>
            <span className="h-[1px] w-5 shrink-0 bg-gradient-to-l from-transparent to-amber-300/85" />
          </div>

          <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-fuchsia-200/80 bg-gradient-to-r from-[#A855F7] via-[#9333EA] to-[#7C3AED] px-3.5 py-0.5 text-[11px] font-extrabold text-white shadow-[0_2px_10px_rgba(147,51,234,0.48),inset_0_1px_2px_rgba(255,255,255,0.32)]">
            <Heart className="h-3 w-3 fill-pink-200 text-pink-100" />
            <span>Relationship Advancement</span>
          </div>
        </div>

        <div className="w-[44px] shrink-0" aria-hidden="true" />
      </div>

      {pulseMsg && (
        <div className="mx-auto mt-1 max-w-xs rounded-full border border-amber-300/65 bg-[#2B0C47]/90 px-3 py-0.5 text-center text-[10px] font-bold text-amber-100 shadow-lg">
          {pulseMsg}
        </div>
      )}

      {/* Relationship Seats + 5 Relationship Chests */}
      <div className="mt-0.5 flex flex-col items-center">
        <div className="relative flex w-full max-w-[320px] items-center justify-center">
          <RelationshipWreathSeat
            side="left"
            name={relAdvState?.leftSeat?.name || 'Partner 1'}
            onClick={() => void handleTapRelationshipSeat('left', relAdvState?.leftSeat ?? null)}
          >
            {relAdvState?.leftSeat ? (
              <AvatarArt
                avatar={makeAvatarConfig(
                  relAdvState.leftSeat.publicId,
                  relAdvState.leftSeat.name,
                  relAdvState.leftSeat.photoUrl,
                  relAdvState.leftSeat.equippedFrameId
                )}
                size={58}
              />
            ) : (
              <span className="text-[9.5px] font-extrabold text-amber-200/85">Tap to Sit</span>
            )}
          </RelationshipWreathSeat>

          <GoldenBowConnector tagLabel={relAdvState?.activeTagLabel || null} />

          <RelationshipWreathSeat
            side="right"
            name={relAdvState?.rightSeat?.name || 'Partner 2'}
            onClick={() => void handleTapRelationshipSeat('right', relAdvState?.rightSeat ?? null)}
          >
            {relAdvState?.rightSeat ? (
              <AvatarArt
                avatar={makeAvatarConfig(
                  relAdvState.rightSeat.publicId,
                  relAdvState.rightSeat.name,
                  relAdvState.rightSeat.photoUrl,
                  relAdvState.rightSeat.equippedFrameId
                )}
                size={58}
              />
            ) : (
              <span className="text-[9.5px] font-extrabold text-sky-200/85">Tap to Sit</span>
            )}
          </RelationshipWreathSeat>
        </div>

        {/* 5 HD Relationship Chests (100K | 500K | 1M | 10M | 30M) */}
        <div className="relative mt-1.5 w-full max-w-[374px] px-2.5">
          <div className="pointer-events-none absolute inset-x-2.5 top-[19px] flex items-center">
            <span
              className="relative z-10 h-3 w-3 shrink-0 rounded-full border border-sky-100"
              style={{
                background: 'radial-gradient(circle at 35% 35%, #E0F2FE 0%, #38BDF8 55%, #1D4ED8 100%)',
                boxShadow: '0 0 8px rgba(56,189,248,0.9)',
              }}
            />
            <div className="-ml-1 h-[7px] flex-1 overflow-hidden rounded-full border border-fuchsia-300/45 bg-[#120322]/95 shadow-[inset_0_1px_3px_rgba(0,0,0,0.85)]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 via-fuchsia-500 to-amber-300 shadow-[0_0_10px_rgba(232,121,249,0.75)] transition-[width] duration-500"
                style={{ width: `${relProgressPercent}%` }}
              />
            </div>
          </div>

          <div className="relative z-10 grid grid-cols-5 gap-1 pl-2">
            {relTiers.map((tier) => {
              const isClaimed = Boolean(relAdvState?.claimedTiersBySelf.includes(tier.tierKey));
              const isUnlocked =
                Boolean(relAdvState?.hasActiveRelationship) &&
                cumulativeCharm >= tier.requiredCharm &&
                tier.enabled;
              const state: 'locked' | 'claimable' | 'opened' = isClaimed
                ? 'opened'
                : isUnlocked
                  ? 'claimable'
                  : 'locked';
              const busy = claimingTier === tier.tierKey;

              return (
                <button
                  key={tier.tierKey}
                  type="button"
                  disabled={busy || !tier.enabled}
                  onClick={() => void handleTapRelationshipChest(tier)}
                  className="group flex flex-col items-center transition hover:brightness-110 active:scale-95 disabled:opacity-50"
                  title={`${tier.name} Chest · Tap to view rewards or claim`}
                >
                  <TreasureChestArt
                    variant={REL_TIER_PALETTES[tier.tierKey]}
                    state={state}
                    size={tier.tierKey === 'legendary' ? 48 : 42}
                    customImageUrl={state === 'opened' ? tier.openedImageUrl : tier.closedImageUrl}
                    className={state === 'claimable' ? 'animate-bounce' : ''}
                  />
                  <span
                    className={`mt-0.5 font-mono-tabular text-[10px] font-black leading-none tracking-tight drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] ${
                      state === 'opened'
                        ? 'text-emerald-300'
                        : state === 'claimable'
                          ? 'text-amber-200'
                          : 'text-amber-300'
                    }`}
                  >
                    {busy ? '...' : state === 'opened' ? 'Opened' : tier.labelShort}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <TripleDiamondGoldDivider />
      </div>

      {/* HD Relationship Chest Reward Details Inspector */}
      {inspectRelTier && (
        <div
          className="fixed inset-0 z-[82] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setInspectRelTier(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs overflow-hidden rounded-3xl border border-amber-300/65 bg-gradient-to-b from-[#341059] via-[#1D0736] to-[#120422] p-5 text-white shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h4 className="font-display text-base font-black text-amber-200">
                  {inspectRelTier.name} Chest
                </h4>
                <p className="text-[11px] font-semibold text-purple-200/85">
                  Unlocks at {inspectRelTier.requiredCharm.toLocaleString()} Partner Charm ({inspectRelTier.labelShort})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectRelTier(null)}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-purple-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="my-3 flex flex-col items-center">
              <TreasureChestArt
                variant={REL_TIER_PALETTES[inspectRelTier.tierKey]}
                state={
                  relAdvState?.claimedTiersBySelf.includes(inspectRelTier.tierKey)
                    ? 'opened'
                    : 'locked'
                }
                size={84}
                customImageUrl={
                  relAdvState?.claimedTiersBySelf.includes(inspectRelTier.tierKey)
                    ? inspectRelTier.openedImageUrl
                    : inspectRelTier.closedImageUrl
                }
              />

              <div className="mt-2 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-center">
                <div className="flex items-center justify-between text-[10.5px] font-bold">
                  <span className="text-purple-200">
                    {relAdvState?.claimedTiersBySelf.includes(inspectRelTier.tierKey)
                      ? 'Already Claimed'
                      : relAdvState?.hasActiveRelationship
                        ? 'Partner Charm Progress'
                        : 'Seat Both Partners to Unlock'}
                  </span>
                  <span className="font-mono-tabular text-amber-300">
                    {formatCompactNumber(cumulativeCharm)} / {inspectRelTier.labelShort}
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#10031E]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-400 via-fuchsia-500 to-amber-300"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round((cumulativeCharm / Math.max(1, inspectRelTier.requiredCharm)) * 100)
                      )}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="mb-1.5 flex items-center justify-between text-[11px] font-extrabold text-amber-200">
              <span>Chest Rewards ({inspectRelTier.rewards.length})</span>
              <span className="text-[10px] font-semibold text-purple-200/80">
                {inspectRelTier.rewardMode === 'random' ? 'Random Drop %' : 'All Included'}
              </span>
            </div>

            <div className="zayro-scroll max-h-48 space-y-1.5 overflow-y-auto pr-0.5">
              {inspectRelTier.rewards.map((rw) => (
                <div
                  key={rw.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-amber-300/20 bg-white/[0.06] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-bold text-white">{rw.label}</div>
                    <div className="text-[10px] text-purple-200/80">
                      {CHEST_REWARD_TYPE_LABELS[rw.rewardType] || rw.rewardType}
                      {inspectRelTier.rewardMode === 'random' ? ` · ${rw.probabilityPercent}%` : ''}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono-tabular text-[11px] font-black text-amber-300">
                    ×{rw.quantity.toLocaleString()} {rw.durationDays ? `(${rw.durationDays}d)` : '(Perm)'}
                  </span>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setInspectRelTier(null)}
              className="mt-4 h-10 w-full rounded-full bg-gradient-to-r from-[#FEF08A] via-[#F59E0B] to-[#D97706] text-xs font-black text-slate-950 shadow-lg"
            >
              Close
            </button>
          </div>
        </div>
      )}

      <ChestOpeningOverlay
        open={Boolean(chestReveal)}
        title={chestReveal ? `${chestReveal.tierName} Relationship Chest!` : ''}
        subtitle="Milestone rewards permanently unlocked & synced"
        variant={chestReveal?.variant || 'legendary_gold'}
        customClosedUrl={chestReveal?.closedUrl}
        customOpenedUrl={chestReveal?.openedUrl}
        rewards={chestReveal?.rewards || []}
        onClose={() => setChestReveal(null)}
      />
    </div>
  );
};
