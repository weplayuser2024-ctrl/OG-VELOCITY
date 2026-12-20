import React, { useState } from 'react';
import { ChevronLeft, Check, Lock } from 'lucide-react';
import { FamilySignBadge } from './FamilySignBadge';
import { FAMILY_SIGN_TIERS, OG_COIN_SRC, type FamilyPublicConfig, type FamilySummary } from './familyTypes';

interface FamilySignPageProps {
  family: FamilySummary;
  config: FamilyPublicConfig;
  isLeader: boolean;
  onBack: () => void;
  onConfirmSign: (newSign: string) => Promise<boolean>;
}

export const FamilySignPage: React.FC<FamilySignPageProps> = ({
  family,
  config,
  isLeader,
  onBack,
  onConfirmSign,
}) => {
  const [draft, setDraft] = useState((family.sign || 'OGFAM').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const weeklyActivity = Number(family.weeklyActivity || 0);
  const milestones =
    Array.isArray(config.signMilestones) && config.signMilestones.length === 5
      ? config.signMilestones
      : FAMILY_SIGN_TIERS.map((t) => t.requiredActivity);

  const nextTierIdx = milestones.findIndex((req) => weeklyActivity < req);
  const nextReq = nextTierIdx >= 0 ? milestones[nextTierIdx] : null;
  const remaining = nextReq !== null ? Math.max(0, nextReq - weeklyActivity) : 0;

  const cleanDraft = draft.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7);
  const isValid = cleanDraft.length >= 4 && cleanDraft.length <= 7;
  const isChanged = cleanDraft !== (family.sign || '').toUpperCase();
  const signCost = Number(config.signChangeCostCoins ?? 2000);

  const handleConfirm = async () => {
    setError(null);
    if (!isLeader) {
      onBack();
      return;
    }
    if (!isValid) {
      setError('Family Sign must be 4–7 letters or numbers.');
      return;
    }
    if (!isChanged) {
      onBack();
      return;
    }
    setSaving(true);
    try {
      const ok = await onConfirmSign(cleanDraft);
      if (ok) onBack();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#0D111D] text-white">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#292D40] bg-[#0D111D]/95 px-3 py-3 backdrop-blur-sm">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="flex h-9 w-9 items-center justify-center rounded-xl text-white hover:bg-white/5"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <h1 className="font-display text-base font-extrabold tracking-tight text-white">Family Sign</h1>
        <button
          type="button"
          disabled={saving || (isLeader && isChanged && !isValid)}
          onClick={() => void handleConfirm()}
          className="rounded-xl px-3 py-1.5 text-sm font-bold text-[#8B5CF6] transition hover:bg-[#8B5CF6]/10 disabled:opacity-40"
        >
          {saving ? 'Saving...' : 'Confirm'}
        </button>
      </header>

      <div className="mx-auto max-w-xl space-y-4 px-3.5 py-4">
        {/* Progress & 5-Tier Card */}
        <div className="rounded-2xl border border-[#292D40] bg-[#171B29] p-4">
          <div className="text-3xl font-black tracking-tight text-[#8B5CF6]">
            {weeklyActivity.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-[#9CA3AF]">
            Weekly Activeness (Clear every Sunday at 00:00 IST / GMT+5:30)
          </div>

          {/* Leader Sign Text Customization */}
          <div className="mt-4 rounded-xl border border-[#292D40] bg-[#0D111D] p-3">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-bold text-white">Customize Sign Name (4–7 chars)</span>
              {isLeader && (
                <span className="inline-flex items-center gap-1 font-semibold text-[#F5C451]">
                  <img src={OG_COIN_SRC} alt="" className="h-3.5 w-3.5 object-contain" />
                  {signCost.toLocaleString()}
                </span>
              )}
            </div>
            <input
              type="text"
              value={cleanDraft}
              disabled={!isLeader}
              maxLength={7}
              onChange={(e) => {
                setError(null);
                setDraft(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7));
              }}
              placeholder="OGFAM"
              className="mt-2 w-full rounded-lg border border-[#292D40] bg-[#171B29] px-3 py-2 font-mono text-sm font-bold tracking-widest text-white uppercase focus:border-[#8B5CF6] focus:outline-none disabled:opacity-60"
            />
            {error && <p className="mt-1.5 text-[11px] font-semibold text-rose-400">{error}</p>}
            {!isLeader && (
              <p className="mt-1.5 text-[10.5px] text-[#9CA3AF]">
                Only the Family Leader can customize the Family Sign text.
              </p>
            )}
          </div>

          {/* 5 Horizontal Sign Tiers */}
          <div className="mt-4 space-y-2.5">
            {FAMILY_SIGN_TIERS.map((meta, idx) => {
              const req = Number(milestones[idx] ?? meta.requiredActivity);
              const unlocked = weeklyActivity >= req;
              const isNextTarget = idx === nextTierIdx;
              const isEquipped = Number(family.signTier || 0) === meta.tier;

              return (
                <div key={meta.tier} className="relative">
                  {isNextTarget && remaining > 0 && (
                    <div className="mb-1 flex justify-end">
                      <span className="rounded-md bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        {remaining.toLocaleString()} is still required
                      </span>
                    </div>
                  )}
                  <div
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition ${
                      isEquipped
                        ? 'border-[#8B5CF6] bg-[#1F1A38]'
                        : unlocked
                          ? 'border-[#292D40] bg-[#0D111D]'
                          : 'border-[#292D40] bg-[#0D111D]/70'
                    }`}
                  >
                    <FamilySignBadge
                      text={cleanDraft || family.sign || 'OGFAM'}
                      tier={meta.tier}
                      size="md"
                      locked={!unlocked}
                    />
                    <div className="min-w-0 flex-1 text-right">
                      <div className="flex items-center justify-end gap-1.5 text-[11px] font-semibold text-[#9CA3AF]">
                        <span>Required Activeness</span>
                        {unlocked ? (
                          <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-300">
                            <Check className="h-2.5 w-2.5" />
                            {isEquipped ? 'Active' : 'Unlocked'}
                          </span>
                        ) : (
                          <Lock className="h-3 w-3 text-[#9CA3AF]" />
                        )}
                      </div>
                      <div
                        className="mt-0.5 font-mono text-sm font-extrabold"
                        style={{ color: unlocked ? '#F5C451' : '#8B5CF6' }}
                      >
                        {req.toLocaleString()}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Instructions */}
        <div className="space-y-2.5 px-1 text-xs leading-relaxed text-[#9CA3AF]">
          <h2 className="font-display text-sm font-bold text-[#8B5CF6]">Family Sign Instructions</h2>
          <p>
            1. The Family Sign is a unique honor in the OG VELOCITY family system and a badge shared by all family members. The Leader can customize the sign text using 4–7 letters or numbers.
          </p>
          <p>
            2. Your cumulative weekly family activeness determines the tier and appearance of the sign earned for the following week (Silver 50K, Blue 100K, Red 200K, Royal Gold 500K, Purple 1M).
          </p>
          <p>
            3. Weekly activeness settles automatically every Sunday at 12:00 AM IST (GMT+5:30). The corresponding Family Sign is assigned to all eligible members for the next week. Lifetime family activeness is never reset.
          </p>
        </div>
      </div>
    </div>
  );
};
