import React, { useState } from 'react';
import { Calendar, Heart, MoreVertical, Sparkles, X } from 'lucide-react';
import type { AvatarConfig } from '../types';
import { AvatarArt } from '../graphics/AvatarArt';
import { RelationshipTagSpriteArt, RingSpriteArt } from '../graphics/SpriteArtwork';
import {
  getCpLevelInfo,
  getRelationshipTagDef,
  getRelationshipTagLevelInfo,
} from '../data/zayroData';
import { formatCompactNumber } from '../utils/numberFormat';
import { apiFetch } from '../utils/apiClient';

export interface RelationshipDetailsPerson {
  uid: string;
  publicId?: string;
  name: string;
  photoUrl?: string | null;
  equippedFrameId?: string | null;
}

export interface RelationshipDetailsTarget {
  tagType: string;
  level?: number;
  charmScore?: number;
  startedAt?: string | null;
  ringNumber?: number | null;
  ringName?: string | null;
  userA: RelationshipDetailsPerson;
  userB: RelationshipDetailsPerson;
}

interface RelationshipDetailsModalProps {
  details: RelationshipDetailsTarget | null;
  currentUserUid?: string;
  tagId?: string;
  onClose: () => void;
  onInspectUserById?: (uid: string) => void;
  onChangeRing?: () => void;
  onChangeUpperBackground?: () => void;
  onChangeCpCover?: () => void;
  onSendMutualBreakup?: () => void;
  onBreakupComplete?: (message: string) => void;
}

export function computeRealRelationshipDays(startedAt?: string | null): number | null {
  if (!startedAt) return null;
  const parsed = Date.parse(startedAt);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  const elapsedMs = Math.max(0, Date.now() - parsed);
  return Math.max(1, Math.floor(elapsedMs / 86_400_000) + 1);
}

export function formatRelationshipEstablishedDate(startedAt?: string | null): string | null {
  if (!startedAt) return null;
  const parsed = Date.parse(startedAt);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return new Date(parsed).toLocaleDateString('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function buildFallbackAvatar(person: RelationshipDetailsPerson): AvatarConfig {
  return {
    id: `rel-${person.publicId || person.uid}`,
    uid: person.uid,
    publicId: person.publicId || person.uid,
    name: person.name || 'Player',
    handle: `@${(person.name || 'player').toLowerCase().replace(/\s+/g, '')}`,
    photoUrl: person.photoUrl || undefined,
    equippedFrameId: person.equippedFrameId ?? null,
    skinTone: '#D69E76',
    hairColor: '#1E293B',
    robeColor: '#7C3AED',
    accentColor: '#F472B6',
    ornament: 'crown',
  };
}

export const RelationshipDetailsModal: React.FC<RelationshipDetailsModalProps> = ({
  details,
  currentUserUid,
  tagId,
  onClose,
  onInspectUserById,
  onChangeRing,
  onChangeUpperBackground,
  onChangeCpCover,
  onSendMutualBreakup,
  onBreakupComplete,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmImmediate, setConfirmImmediate] = useState(false);
  const [breaking, setBreaking] = useState(false);
  const [breakError, setBreakError] = useState<string | null>(null);

  if (!details) return null;

  const isParticipant = Boolean(
    currentUserUid &&
      (details.userA.uid === currentUserUid ||
        details.userA.publicId === currentUserUid ||
        details.userB.uid === currentUserUid ||
        details.userB.publicId === currentUserUid)
  );

  const rawKey = String(details.tagType || 'bro').trim().toLowerCase();
  const isCpOrLover = rawKey === 'lover' || rawKey === 'cp' || rawKey === 'cp_partner';
  const def = getRelationshipTagDef(isCpOrLover ? 'lover' : rawKey);
  const charmScore = Math.max(0, Number(details.charmScore ?? 0));

  const cpLevelInfo = isCpOrLover ? getCpLevelInfo(charmScore) : null;
  const tagLevelInfo = !isCpOrLover ? getRelationshipTagLevelInfo(charmScore) : null;

  const resolvedLevel = isCpOrLover
    ? Math.max(1, details.level ?? cpLevelInfo?.level ?? 1)
    : Math.max(1, details.level ?? tagLevelInfo?.level ?? 1);

  const progressPct = isCpOrLover
    ? Math.max(0, Math.min(100, cpLevelInfo?.percent ?? 0))
    : Math.max(0, Math.min(100, tagLevelInfo?.percent ?? 0));
  const nextThreshold = isCpOrLover ? cpLevelInfo?.nextMin ?? null : tagLevelInfo?.nextMin ?? null;
  const levelTitle = isCpOrLover ? cpLevelInfo?.title ?? 'Soul Spark' : def.label;

  const realDays = computeRealRelationshipDays(details.startedAt);
  const establishedDate = formatRelationshipEstablishedDate(details.startedAt);

  // Theme palette matched directly to the CP LV3 / Apprentice LV3 / Besties LV1 reference cards
  const theme = isCpOrLover
    ? {
        cardBg: 'from-[#FF9EC4] via-[#FF89B8] to-[#F779AE]',
        ribbonBg: 'from-[#8B7CF6] via-[#9C6BFF] to-[#7D6CF0]',
        borderGold: 'border-[#FDE2B4]',
        accentText: 'text-[#FFF4E0]',
        subLabel: 'Be together',
        bannerTitle: `CP LV${resolvedLevel}`,
        typeLabel: 'Lover / CP Partner',
        heartGlow: 'bg-white/25',
      }
    : rawKey === 'confident' || rawKey === 'guardian' || rawKey === 'apprentice'
      ? {
          cardBg: 'from-[#FFB27B] via-[#FFA468] to-[#F49357]',
          ribbonBg: 'from-[#F97316] via-[#FB923C] to-[#EA580C]',
          borderGold: 'border-[#FDE6B8]',
          accentText: 'text-[#FFF8EB]',
          subLabel: `Become ${def.label}`,
          bannerTitle: `${def.label} LV${resolvedLevel}`,
          typeLabel: `${def.label} Bond`,
          heartGlow: 'bg-amber-200/25',
        }
      : rawKey === 'bestie'
        ? {
            cardBg: 'from-[#FFA3C6] via-[#FF8FB9] to-[#F77BA9]',
            ribbonBg: 'from-[#EC4899] via-[#F472B6] to-[#DB2777]',
            borderGold: 'border-[#FDE2B4]',
            accentText: 'text-[#FFF4F8]',
            subLabel: 'Become Besties',
            bannerTitle: `Besties LV${resolvedLevel}`,
            typeLabel: 'BFF / Bestie Bond',
            heartGlow: 'bg-pink-100/25',
          }
        : rawKey === 'soulmate' || rawKey === 'sister'
          ? {
              cardBg: 'from-[#C084FC] via-[#A855F7] to-[#9333EA]',
              ribbonBg: 'from-[#7C3AED] via-[#8B5CF6] to-[#6D28D9]',
              borderGold: 'border-[#FDE6B8]',
              accentText: 'text-[#FAF5FF]',
              subLabel: `Become ${def.label}`,
              bannerTitle: `${def.label} LV${resolvedLevel}`,
              typeLabel: `${def.label} Bond`,
              heartGlow: 'bg-purple-200/25',
            }
          : {
              cardBg: 'from-[#60A5FA] via-[#3B82F6] to-[#2563EB]',
              ribbonBg: 'from-[#0284C7] via-[#0EA5E9] to-[#1D4ED8]',
              borderGold: 'border-[#FDE6B8]',
              accentText: 'text-[#EFF6FF]',
              subLabel: `Become ${def.label}`,
              bannerTitle: `${def.label} LV${resolvedLevel}`,
              typeLabel: `${def.label} Bond`,
              heartGlow: 'bg-sky-100/25',
            };

  const avatarA = buildFallbackAvatar(details.userA);
  const avatarB = buildFallbackAvatar(details.userB);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${theme.bannerTitle} Relationship Details`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[390px] overflow-hidden rounded-[26px] border border-white/20 bg-[#12162A] p-3 shadow-[0_24px_60px_rgba(0,0,0,0.85)]"
      >
        {/* Top-right 3-dot Menu (Participants Only) + Close Button */}
        <div className="absolute top-2.5 right-2.5 z-30 flex items-center gap-1.5">
          {isParticipant && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Relationship options"
                className="flex h-7 w-7 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white transition hover:bg-black/80"
              >
                <MoreVertical className="h-4 w-4" />
              </button>
              {menuOpen && (
                <div className="absolute top-8 right-0 w-52 overflow-hidden rounded-2xl border border-amber-300/30 bg-[#1B122C] p-1 text-[11.5px] font-semibold text-white shadow-2xl">
                  {isCpOrLover && onChangeRing && (
                    <button
                      type="button"
                      onClick={() => { setMenuOpen(false); onChangeRing(); }}
                      className="block w-full rounded-xl px-3 py-2 text-left hover:bg-white/10"
                    >
                      Change equipped ring
                    </button>
                  )}
                  {isCpOrLover && onChangeUpperBackground && (
                    <button
                      type="button"
                      onClick={() => { setMenuOpen(false); onChangeUpperBackground(); }}
                      className="block w-full rounded-xl px-3 py-2 text-left hover:bg-white/10"
                    >
                      Change upper background photo
                    </button>
                  )}
                  {isCpOrLover && onChangeCpCover && (
                    <button
                      type="button"
                      onClick={() => { setMenuOpen(false); onChangeCpCover(); }}
                      className="block w-full rounded-xl px-3 py-2 text-left hover:bg-white/10"
                    >
                      Change CP cover image
                    </button>
                  )}
                  {onSendMutualBreakup && (
                    <button
                      type="button"
                      onClick={() => { setMenuOpen(false); onSendMutualBreakup(); }}
                      className="block w-full rounded-xl px-3 py-2 text-left text-amber-200 hover:bg-white/10"
                    >
                      Send breakup request (0 fee)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); setBreakError(null); setConfirmImmediate(true); }}
                    className="block w-full rounded-xl px-3 py-2 text-left text-rose-300 hover:bg-rose-500/20"
                  >
                    Immediate breakup ({isCpOrLover ? '100K' : '10K'} coins)
                  </button>
                </div>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close relationship details"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white transition hover:bg-black/80"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Reference-Matched Ornate Relationship Showcase Card */}
        <div
          className={`relative overflow-hidden rounded-[20px] bg-gradient-to-br p-2.5 shadow-inner ${theme.cardBg}`}
        >
          {/* Decorative Ornate Gold Inner Frame */}
          <div
            className={`relative rounded-[16px] border-[1.5px] ${theme.borderGold} px-3 pt-6 pb-3.5`}
          >
            {/* Gold Corner Flourishes */}
            <span className="pointer-events-none absolute top-1 left-1.5 text-[10px] text-[#FFF1C9]/90">✦</span>
            <span className="pointer-events-none absolute top-1 right-1.5 text-[10px] text-[#FFF1C9]/90">✦</span>
            <span className="pointer-events-none absolute bottom-1 left-1.5 text-[10px] text-[#FFF1C9]/90">✦</span>
            <span className="pointer-events-none absolute bottom-1 right-1.5 text-[10px] text-[#FFF1C9]/90">✦</span>

            {/* Top-Center Level Banner Capsule */}
            <div className="absolute -top-3.5 left-1/2 z-20 -translate-x-1/2">
              <div
                className={`inline-flex items-center gap-2 rounded-full border border-[#FDE8BD] bg-gradient-to-r px-5 py-1 shadow-[0_4px_14px_rgba(0,0,0,0.3)] ${theme.ribbonBg}`}
              >
                <span className="text-[10px] text-[#FDE8BD]">«</span>
                <span className="font-display text-xs font-black tracking-wide text-white whitespace-nowrap drop-shadow-sm">
                  {theme.bannerTitle}
                </span>
                <span className="text-[10px] text-[#FDE8BD]">»</span>
              </div>
            </div>

            {/* 3-Column Showcase: User A | Glowing Heart + Graphic + Days | User B */}
            <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              {/* Left User */}
              <button
                type="button"
                onClick={() => {
                  if (onInspectUserById) {
                    onClose();
                    onInspectUserById(details.userA.publicId || details.userA.uid);
                  }
                }}
                className="flex min-w-0 flex-col items-center gap-1.5 transition-transform hover:scale-[1.03]"
              >
                <div className="relative overflow-visible rounded-full border-2 border-[#FFF1C9]/85 bg-white/15 p-0.5 shadow-lg">
                  <AvatarArt
                    avatar={avatarA}
                    size={56}
                    frameId={details.userA.equippedFrameId ?? undefined}
                  />
                </div>
                <span className="max-w-[96px] truncate text-center text-[11px] font-extrabold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]">
                  {details.userA.name}
                </span>
              </button>

              {/* Center Heart Aura + Existing Tag / Ring Graphic + Real Days */}
              <div className="flex flex-col items-center justify-center px-1 text-center">
                <div
                  className={`relative flex h-[74px] w-[74px] items-center justify-center rounded-full ${theme.heartGlow} ring-2 ring-white/35 shadow-[0_0_24px_rgba(255,255,255,0.38)]`}
                >
                  {isCpOrLover ? (
                    <RingSpriteArt
                      ringNumber={details.ringNumber || 1}
                      size={52}
                      alt={details.ringName || 'CP Ring'}
                    />
                  ) : (
                    <RelationshipTagSpriteArt
                      tagType={def.key}
                      level={resolvedLevel}
                      size={52}
                    />
                  )}
                </div>
                <div className={`mt-1.5 text-[10px] font-bold tracking-wide drop-shadow-sm ${theme.accentText}`}>
                  {theme.subLabel}
                </div>
                <div className="mt-0.5 font-mono-tabular text-xs font-black text-[#FFF7CC] drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
                  {realDays !== null ? `${realDays} ${realDays === 1 ? 'day' : 'days'}` : 'Active Bond'}
                </div>
              </div>

              {/* Right User */}
              <button
                type="button"
                onClick={() => {
                  if (onInspectUserById) {
                    onClose();
                    onInspectUserById(details.userB.publicId || details.userB.uid);
                  }
                }}
                className="flex min-w-0 flex-col items-center gap-1.5 transition-transform hover:scale-[1.03]"
              >
                <div className="relative overflow-visible rounded-full border-2 border-[#FFF1C9]/85 bg-white/15 p-0.5 shadow-lg">
                  <AvatarArt
                    avatar={avatarB}
                    size={56}
                    frameId={details.userB.equippedFrameId ?? undefined}
                  />
                </div>
                <span className="max-w-[96px] truncate text-center text-[11px] font-extrabold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]">
                  {details.userB.name}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Real Database Metadata & Level Progress */}
        <div className="mt-3 space-y-2.5 rounded-2xl border border-white/10 bg-[#0B1020] p-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-white">
              <Heart className="h-3.5 w-3.5 fill-rose-400 text-rose-400" />
              <span>{theme.typeLabel}</span>
            </div>
            <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-2.5 py-0.5 font-mono-tabular text-[10.5px] font-extrabold text-amber-200">
              Lv.{resolvedLevel} · {levelTitle}
            </span>
          </div>

          {/* Real Charm Level Progress Bar */}
          <div>
            <div className="mb-1 flex items-center justify-between text-[11px] text-slate-300">
              <span className="inline-flex items-center gap-1 font-semibold">
                <Sparkles className="h-3 w-3 text-cyan-300" />
                <span>Relationship Progress</span>
              </span>
              <span className="font-mono-tabular font-bold text-cyan-200">
                {nextThreshold
                  ? `${formatCompactNumber(charmScore)} / ${formatCompactNumber(nextThreshold)}`
                  : `${formatCompactNumber(charmScore)} (MAX)`}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full bg-gradient-to-r transition-all duration-300 ${theme.ribbonBg}`}
                style={{ width: `${Math.max(4, progressPct)}%` }}
              />
            </div>
          </div>

          {/* Real Creation Date & Elapsed Days */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-purple-300" />
              <span>{establishedDate ? `Created ${establishedDate}` : 'Verified Active Relationship'}</span>
            </span>
            {realDays !== null && (
              <span className="font-mono-tabular font-extrabold text-amber-300">
                {realDays} {realDays === 1 ? 'Day' : 'Days'} Together
              </span>
            )}
          </div>
        </div>

        {/* Immediate Self-Breakup Confirmation Popup (Exact Fee: 10K Tag / 100K CP) */}
        {confirmImmediate && (
          <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-[320px] rounded-2xl border border-rose-400/40 bg-[#1B122B] p-4 text-center text-white shadow-2xl">
              <h4 className="text-sm font-black text-rose-200">
                Confirm Immediate Breakup
              </h4>
              <p className="mt-2 text-xs leading-relaxed text-purple-100/85">
                Ending this {isCpOrLover ? 'CP relationship' : 'Tag relationship'} immediately deducts{' '}
                <span className="font-black text-amber-300">
                  {isCpOrLover ? '100K' : '10K'} OG Coins
                </span>{' '}
                from your wallet and removes it from both accounts.
              </p>
              <p className="mt-1 text-[10.5px] text-emerald-300/90">
                Tip: Mutual breakup via DM costs 0 coins.
              </p>
              {breakError && (
                <p className="mt-2 rounded-lg bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-bold text-rose-200">
                  {breakError}
                </p>
              )}
              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmImmediate(false)}
                  className="flex-1 rounded-xl border border-white/15 bg-white/10 py-2 text-xs font-bold text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={breaking}
                  onClick={async () => {
                    setBreaking(true);
                    setBreakError(null);
                    try {
                      const resp = await apiFetch('/api/relationships/breakup-immediate', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          kind: isCpOrLover ? 'cp' : 'tag',
                          tagId,
                        }),
                      });
                      const data = (await resp.json()) as { ok?: boolean; error?: string };
                      if (!resp.ok || !data.ok) {
                        setBreakError(data.error || 'Unable to complete immediate breakup.');
                        return;
                      }
                      setConfirmImmediate(false);
                      onBreakupComplete?.(
                        `Ended ${isCpOrLover ? 'CP' : 'Tag'} relationship (${isCpOrLover ? '100K' : '10K'} coins fee charged).`
                      );
                      onClose();
                    } catch {
                      setBreakError('Network error while ending relationship.');
                    } finally {
                      setBreaking(false);
                    }
                  }}
                  className="flex-1 rounded-xl bg-rose-600 py-2 text-xs font-black text-white hover:bg-rose-500 disabled:opacity-50"
                >
                  {breaking ? 'Processing...' : `Pay ${isCpOrLover ? '100K' : '10K'} & End`}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
