import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Crown,
  Eye,
  History,
  Play,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  TreasureChestArt,
  type ChestPaletteVariant,
} from '../graphics/TreasureChestArt';
import { ChestOpeningOverlay } from './ChestOpeningOverlay';
import { uploadImageAsset } from '../utils/mediaUpload';
import type {
  ChestRewardItemType,
  ConfigurableChestReward,
  RelationshipChestTierConfig,
  RelationshipChestTierKey,
  RoomChestClaimHistoryRecord,
  RoomChestOpeningAnimationStyle,
  RoomChestSlotConfig,
  RoomChestSystemConfig,
} from '../types';

const REWARD_TYPE_OPTIONS: Array<{ value: ChestRewardItemType; label: string }> = [
  { value: 'coins', label: 'OG Coins' },
  { value: 'animated_gift', label: 'Animated Gift' },
  { value: 'profile_frame', label: 'Profile Frame' },
  { value: 'ring', label: 'Ring' },
  { value: 'tag', label: 'Tag' },
  { value: 'vip_reward', label: 'VIP Reward' },
  { value: 'seat_effect', label: 'Seat Effect' },
  { value: 'title', label: 'Title' },
  { value: 'chat_bubble', label: 'Chat Bubble' },
  { value: 'inventory_item', label: 'Inventory Item' },
  { value: 'gift', label: 'Gift (Legacy)' },
];

const REWARD_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  REWARD_TYPE_OPTIONS.map((o) => [o.value, o.label])
);

const OPENING_ANIMATION_OPTIONS: Array<{
  value: RoomChestOpeningAnimationStyle;
  label: string;
}> = [
  { value: 'gold_burst', label: 'Golden Sunburst' },
  { value: 'neon_vortex', label: 'Neon Vortex' },
  { value: 'royal_beam', label: 'Royal Crown Beam' },
  { value: 'crystal_shatter', label: 'Crystal Aurora' },
];

const REL_TIER_PALETTES: Record<RelationshipChestTierKey, ChestPaletteVariant> = {
  normal: 'silver_blue',
  advance: 'royal_blue',
  rare: 'amethyst',
  epic: 'crimson_gold',
  legendary: 'legendary_gold',
};

const ROOM_SLOT_PALETTES: Record<number, ChestPaletteVariant> = {
  1: 'violet_spark',
  2: 'room_blue',
  3: 'room_crimson',
  4: 'vip_ivory',
  5: 'room_amethyst',
  6: 'emerald_gold',
  7: 'rose_pink',
  8: 'vip_imperial',
};

const ELIGIBLE_ROOM_TYPE_OPTIONS = [
  'Normal',
  'Relationship',
  'Music',
  'Party',
  'Video',
  'PK',
  'Official',
] as const;

function makeNewReward(): ConfigurableChestReward {
  return {
    id: `rew-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    rewardType: 'coins',
    itemId: null,
    label: '10,000 OG Coins',
    quantity: 10_000,
    durationDays: null,
    probabilityPercent: 100,
    enabled: true,
  };
}

interface AdminChestManagerProps {
  authToken: string | null;
}

export const AdminRelationshipChestManager: React.FC<AdminChestManagerProps> = ({ authToken }) => {
  const [tiers, setTiers] = useState<RelationshipChestTierConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [previewTier, setPreviewTier] = useState<RelationshipChestTierConfig | null>(null);

  const loadConfig = async () => {
    if (!authToken) return;
    setLoading(true);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/relationship-chests', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json()) as {
        ok?: boolean;
        tiers?: RelationshipChestTierConfig[];
        error?: string;
      };
      if (res.ok && data.ok && Array.isArray(data.tiers)) {
        setTiers(data.tiers);
      } else {
        setNotice(data.error || 'Could not load Relationship Chest configuration.');
      }
    } catch {
      setNotice('Network error loading Relationship Chests.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadConfig();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken]);

  const updateTier = (
    tierKey: RelationshipChestTierKey,
    patch: Partial<RelationshipChestTierConfig>
  ) => {
    setTiers((prev) =>
      prev.map((t) => (t.tierKey === tierKey ? { ...t, ...patch } : t))
    );
  };

  const updateReward = (
    tierKey: RelationshipChestTierKey,
    rewardId: string,
    patch: Partial<ConfigurableChestReward>
  ) => {
    setTiers((prev) =>
      prev.map((t) =>
        t.tierKey !== tierKey
          ? t
          : {
              ...t,
              rewards: t.rewards.map((r) => (r.id === rewardId ? { ...r, ...patch } : r)),
            }
      )
    );
  };

  const addReward = (tierKey: RelationshipChestTierKey) => {
    setTiers((prev) =>
      prev.map((t) =>
        t.tierKey === tierKey ? { ...t, rewards: [...t.rewards, makeNewReward()] } : t
      )
    );
  };

  const removeReward = (tierKey: RelationshipChestTierKey, rewardId: string) => {
    setTiers((prev) =>
      prev.map((t) =>
        t.tierKey === tierKey
          ? { ...t, rewards: t.rewards.filter((r) => r.id !== rewardId) }
          : t
      )
    );
  };

  const handleUploadImage = async (
    tierKey: RelationshipChestTierKey,
    field: 'closedImageUrl' | 'openedImageUrl',
    file: File
  ) => {
    const key = `${tierKey}-${field}`;
    setUploadingKey(key);
    try {
      const url = await uploadImageAsset(file, {
        authToken,
        maxDim: 512,
        quality: 0.9,
      });
      updateTier(tierKey, { [field]: url });
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSave = async () => {
    if (!authToken || saving) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/relationship-chests', {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ tiers }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        tiers?: RelationshipChestTierConfig[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setNotice(data.error || 'Failed to save Relationship Chest settings.');
      } else {
        if (Array.isArray(data.tiers)) setTiers(data.tiers);
        setNotice('Relationship Chest configuration saved and synced live.');
      }
    } catch {
      setNotice('Network error saving Relationship Chest configuration.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/25 bg-[#120B22] p-4">
        <div>
          <h3 className="flex items-center gap-2 text-base font-black text-white">
            <Sparkles className="h-4.5 w-4.5 text-amber-300" />
            Relationship Chest Management (5 Tiers)
          </h3>
          <p className="mt-0.5 text-xs text-slate-300">
            Configure all 5 Relationship Advancement chests (100K, 500K, 1M, 10M, 30M Charm), reward types, quantities, permanent/temporary duration, fixed/random probability, and chest artwork.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadConfig()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-white/10"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-2 text-xs font-black text-slate-950 shadow-lg hover:brightness-105 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save All 5 Tiers'}
          </button>
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-amber-400/35 bg-amber-500/15 px-3.5 py-2.5 text-xs font-semibold text-amber-100">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-white/10 bg-[#120B22] p-8 text-center text-xs text-slate-400">
          Loading Relationship Chests...
        </div>
      ) : (
        <div className="space-y-4">
          {tiers.map((tier) => (
            <div
              key={tier.tierKey}
              className="rounded-2xl border border-white/12 bg-[#140D26] p-4 shadow-lg"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div className="flex items-center gap-3">
                  <TreasureChestArt
                    variant={REL_TIER_PALETTES[tier.tierKey]}
                    state={tier.enabled ? 'claimable' : 'locked'}
                    size={54}
                    customImageUrl={tier.closedImageUrl}
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black text-white">{tier.name}</span>
                      <span className="rounded-full bg-amber-500/20 px-2 py-0.5 font-mono-tabular text-[10px] font-black text-amber-200">
                        {tier.labelShort} Charm
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Tier Key: <span className="font-mono text-slate-300">{tier.tierKey}</span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewTier(tier)}
                    className="inline-flex items-center gap-1 rounded-lg border border-fuchsia-400/35 bg-fuchsia-500/15 px-2.5 py-1.5 text-[11px] font-bold text-fuchsia-100 hover:bg-fuchsia-500/25"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => updateTier(tier.tierKey, { enabled: !tier.enabled })}
                    className={`rounded-lg px-3 py-1.5 text-[11px] font-black ${
                      tier.enabled
                        ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                        : 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-400/40'
                    }`}
                  >
                    {tier.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              </div>

              {/* Tier Controls Grid */}
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[10.5px] font-bold text-slate-300">
                    Chest Display Name
                  </label>
                  <input
                    type="text"
                    value={tier.name}
                    onChange={(e) => updateTier(tier.tierKey, { name: e.target.value })}
                    className="ogv-dark-input w-full rounded-xl border border-white/15 bg-[#0A0614] px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10.5px] font-bold text-slate-300">
                    Charm Milestone Required
                  </label>
                  <input
                    type="number"
                    min={1000}
                    value={tier.requiredCharm}
                    onChange={(e) => {
                      const val = Math.max(1000, Math.floor(Number(e.target.value) || 0));
                      const label =
                        val >= 1_000_000
                          ? `${Number((val / 1_000_000).toFixed(1))}M`
                          : val >= 1_000
                            ? `${Math.round(val / 1_000)}K`
                            : String(val);
                      updateTier(tier.tierKey, { requiredCharm: val, labelShort: label });
                    }}
                    className="ogv-dark-input w-full rounded-xl border border-white/15 bg-[#0A0614] px-3 py-2 font-mono-tabular text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10.5px] font-bold text-slate-300">
                    Reward Delivery Mode
                  </label>
                  <select
                    value={tier.rewardMode}
                    onChange={(e) =>
                      updateTier(tier.tierKey, {
                        rewardMode: e.target.value === 'random' ? 'random' : 'fixed',
                      })
                    }
                    className="ogv-dark-input w-full rounded-xl border border-white/15 bg-[#0A0614] px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                  >
                    <option value="fixed">Fixed (Grant All Rewards)</option>
                    <option value="random">Random (Weighted Probability %)</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <label className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-white/15 bg-[#0A0614] px-3 py-2 text-xs font-bold text-slate-200">
                    <span>Grant to Both Partners</span>
                    <input
                      type="checkbox"
                      checked={tier.distributeToBothPartners}
                      onChange={(e) =>
                        updateTier(tier.tierKey, { distributeToBothPartners: e.target.checked })
                      }
                      className="h-4 w-4 accent-amber-400"
                    />
                  </label>
                </div>
              </div>

              {/* Optional Custom Closed & Opened Graphic Upload */}
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(['closedImageUrl', 'openedImageUrl'] as const).map((field) => (
                  <div
                    key={field}
                    className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#0D071B] p-2"
                  >
                    <input
                      type="text"
                      value={tier[field] || ''}
                      onChange={(e) =>
                        updateTier(tier.tierKey, { [field]: e.target.value.trim() || null })
                      }
                      placeholder={
                        field === 'closedImageUrl'
                          ? 'Optional custom Closed Chest image URL'
                          : 'Optional custom Opened Chest image URL'
                      }
                      className="ogv-dark-input min-w-0 flex-1 bg-transparent px-2 text-[11px] text-white placeholder-slate-500 focus:outline-none"
                    />
                    <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-[10.5px] font-bold text-white hover:bg-white/15">
                      <Upload className="h-3 w-3" />
                      <span>{uploadingKey === `${tier.tierKey}-${field}` ? '...' : 'Upload'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (f) void handleUploadImage(tier.tierKey, field, f);
                        }}
                      />
                    </label>
                  </div>
                ))}
              </div>

              {/* Unlimited Rewards Table */}
              <div className="mt-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-amber-200">
                      Configured Rewards ({tier.rewards.length})
                    </span>
                    <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                      Unlimited Rewards Enabled
                    </span>
                    {tier.rewardMode === 'random' && (
                      <span className="rounded-full border border-fuchsia-400/35 bg-fuchsia-500/15 px-2 py-0.5 font-mono-tabular text-[10px] font-bold text-fuchsia-200">
                        Total Prob: {tier.rewards.reduce((acc, r) => acc + (Number(r.probabilityPercent) || 0), 0)}%
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => addReward(tier.tierKey)}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
                    >
                      <Plus className="h-3 w-3" />
                      Add Reward
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave()}
                      className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 px-2.5 py-1 text-[11px] font-black text-slate-950 hover:brightness-105 disabled:opacity-50"
                    >
                      <Save className="h-3 w-3" />
                      Save & Update Chest
                    </button>
                  </div>
                </div>

                <div className="mb-1 hidden grid-cols-12 gap-2 px-2.5 text-[10px] font-bold tracking-wide text-slate-400 uppercase md:grid">
                  <span className="col-span-2">Reward Type</span>
                  <span className="col-span-3">Reward Name / Label</span>
                  <span className="col-span-2">Item ID / VIP Lv</span>
                  <span className="col-span-2">Quantity</span>
                  <span className="col-span-1">Days (0=Perm)</span>
                  <span className="col-span-2">Prob % / Action</span>
                </div>

                <div className="space-y-2">
                  {tier.rewards.map((rew) => (
                    <div
                      key={rew.id}
                      className="grid grid-cols-1 gap-2 rounded-xl border border-white/10 bg-[#0B0617] p-2.5 md:grid-cols-12"
                    >
                      <select
                        value={rew.rewardType}
                        onChange={(e) =>
                          updateReward(tier.tierKey, rew.id, {
                            rewardType: e.target.value as ChestRewardItemType,
                          })
                        }
                        className="ogv-dark-input rounded-lg border border-white/15 bg-[#150D29] px-2 py-1.5 text-xs text-white md:col-span-2"
                      >
                        {REWARD_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>

                      <input
                        type="text"
                        value={rew.label}
                        onChange={(e) =>
                          updateReward(tier.tierKey, rew.id, { label: e.target.value })
                        }
                        placeholder="Reward Label"
                        className="ogv-dark-input rounded-lg border border-white/15 bg-[#150D29] px-2.5 py-1.5 text-xs text-white md:col-span-3"
                      />

                      <input
                        type="text"
                        value={rew.itemId || ''}
                        onChange={(e) =>
                          updateReward(tier.tierKey, rew.id, {
                            itemId: e.target.value.trim() || null,
                          })
                        }
                        placeholder={rew.rewardType === 'coins' ? 'N/A for coins' : 'Item ID (e.g. frame-7)'}
                        disabled={rew.rewardType === 'coins'}
                        className="ogv-dark-input rounded-lg border border-white/15 bg-[#150D29] px-2.5 py-1.5 font-mono text-xs text-white disabled:opacity-40 md:col-span-2"
                      />

                      <input
                        type="number"
                        min={1}
                        value={rew.quantity}
                        onChange={(e) =>
                          updateReward(tier.tierKey, rew.id, {
                            quantity: Math.max(1, Math.floor(Number(e.target.value) || 1)),
                          })
                        }
                        title="Quantity"
                        placeholder="Qty"
                        className="ogv-dark-input rounded-lg border border-white/15 bg-[#150D29] px-2 py-1.5 font-mono-tabular text-xs text-white md:col-span-2"
                      />

                      <input
                        type="number"
                        min={0}
                        value={rew.durationDays ?? 0}
                        onChange={(e) => {
                          const v = Math.floor(Number(e.target.value) || 0);
                          updateReward(tier.tierKey, rew.id, { durationDays: v > 0 ? v : null });
                        }}
                        title="Duration Days (0 = Permanent)"
                        placeholder="Days (0=Perm)"
                        className="ogv-dark-input rounded-lg border border-white/15 bg-[#150D29] px-2 py-1.5 font-mono-tabular text-xs text-white md:col-span-1"
                      />

                      <div className="flex items-center gap-1.5 md:col-span-2">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={rew.probabilityPercent}
                          onChange={(e) =>
                            updateReward(tier.tierKey, rew.id, {
                              probabilityPercent: Math.max(
                                0,
                                Math.min(100, Number(e.target.value) || 0)
                              ),
                            })
                          }
                          title="Probability %"
                          className="ogv-dark-input w-full rounded-lg border border-white/15 bg-[#150D29] px-2 py-1.5 font-mono-tabular text-xs text-white"
                        />
                        <span className="text-[10px] font-bold text-slate-400">%</span>
                        <button
                          type="button"
                          onClick={() => removeReward(tier.tierKey, rew.id)}
                          aria-label="Delete reward"
                          className="rounded-lg border border-rose-400/30 bg-rose-500/15 p-1.5 text-rose-300 hover:bg-rose-500/30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Preview Modal */}
      {previewTier && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setPreviewTier(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-amber-300/50 bg-gradient-to-b from-[#2A104B] to-[#130624] p-5 text-center text-white shadow-2xl"
          >
            <div className="mx-auto flex justify-center">
              <TreasureChestArt
                variant={REL_TIER_PALETTES[previewTier.tierKey]}
                state="claimable"
                size={88}
                customImageUrl={previewTier.closedImageUrl}
              />
            </div>
            <h4 className="mt-2 text-lg font-black text-amber-200">{previewTier.name}</h4>
            <p className="text-xs text-purple-200">
              Unlocks at {previewTier.requiredCharm.toLocaleString()} Charm ({previewTier.labelShort}) ·{' '}
              {previewTier.rewardMode === 'fixed' ? 'Fixed Rewards' : 'Weighted Random Drop'}
            </p>
            <div className="zayro-scroll mt-3 max-h-60 space-y-1.5 overflow-y-auto pr-0.5 text-left">
              {previewTier.rewards.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-bold text-white">{r.label}</div>
                    <div className="text-[10px] text-purple-200/80">
                      {REWARD_TYPE_LABELS[r.rewardType] || r.rewardType} ·{' '}
                      {previewTier.rewardMode === 'random' ? `${r.probabilityPercent}% chance` : 'Guaranteed'}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono-tabular text-[11px] font-bold text-amber-300">
                    x{r.quantity.toLocaleString()} {r.durationDays ? `(${r.durationDays}d)` : '(Perm)'}
                  </span>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPreviewTier(null)}
              className="mt-4 w-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 py-2 text-xs font-black text-slate-950"
            >
              Close Preview
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const AdminRoomChestManager: React.FC<AdminChestManagerProps> = ({ authToken }) => {
  const [subTab, setSubTab] = useState<'manage' | 'claims'>('manage');
  const [config, setConfig] = useState<RoomChestSystemConfig | null>(null);
  const [unitBySlot, setUnitBySlot] = useState<Record<number, 'minutes' | 'hours'>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [previewSlot, setPreviewSlot] = useState<RoomChestSlotConfig | null>(null);
  const [previewArtMode, setPreviewArtMode] = useState<'closed' | 'opened'>('closed');
  const [testAnimSlot, setTestAnimSlot] = useState<RoomChestSlotConfig | null>(null);
  const [claimHistory, setClaimHistory] = useState<RoomChestClaimHistoryRecord[]>([]);
  const [claimsLoading, setClaimsLoading] = useState(false);
  const [claimsFilterSlot, setClaimsFilterSlot] = useState<string>('all');

  const loadConfig = async () => {
    if (!authToken) return;
    setLoading(true);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/room-chests', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json()) as {
        ok?: boolean;
        config?: RoomChestSystemConfig;
        error?: string;
      };
      if (res.ok && data.ok && data.config) {
        setConfig(data.config);
        const initialUnits: Record<number, 'minutes' | 'hours'> = {};
        for (const ch of data.config.chests) {
          initialUnits[ch.slotIndex] =
            ch.requiredSeconds >= 3600 && ch.requiredSeconds % 3600 === 0 ? 'hours' : 'minutes';
        }
        setUnitBySlot(initialUnits);
      } else {
        setNotice(data.error || 'Could not load Room Chest configuration.');
      }
    } catch {
      setNotice('Network error loading Room Chests.');
    } finally {
      setLoading(false);
    }
  };

  const loadClaimHistory = async () => {
    if (!authToken) return;
    setClaimsLoading(true);
    try {
      const res = await fetch('/api/admin/room-chests/claims?limit=150', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json()) as {
        ok?: boolean;
        claims?: RoomChestClaimHistoryRecord[];
        error?: string;
      };
      if (res.ok && data.ok && Array.isArray(data.claims)) {
        setClaimHistory(data.claims);
      } else {
        setNotice(data.error || 'Could not load Room Chest claim history.');
      }
    } catch {
      setNotice('Network error loading Room Chest claim history.');
    } finally {
      setClaimsLoading(false);
    }
  };

  useEffect(() => {
    void loadConfig();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken]);

  useEffect(() => {
    if (subTab === 'claims' && authToken) {
      void loadClaimHistory();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subTab, authToken]);

  const updateSlot = (slotIndex: number, patch: Partial<RoomChestSlotConfig>) => {
    setConfig((prev) =>
      prev
        ? {
            ...prev,
            chests: prev.chests.map((s) =>
              s.slotIndex === slotIndex ? { ...s, ...patch } : s
            ),
          }
        : prev
    );
  };

  const updateSlotReward = (
    slotIndex: number,
    rewardId: string,
    patch: Partial<ConfigurableChestReward>
  ) => {
    setConfig((prev) =>
      prev
        ? {
            ...prev,
            chests: prev.chests.map((s) =>
              s.slotIndex !== slotIndex
                ? s
                : {
                    ...s,
                    rewards: s.rewards.map((r) =>
                      r.id === rewardId ? { ...r, ...patch } : r
                    ),
                  }
            ),
          }
        : prev
    );
  };

  const addSlotReward = (slotIndex: number) => {
    setConfig((prev) =>
      prev
        ? {
            ...prev,
            chests: prev.chests.map((s) =>
              s.slotIndex === slotIndex
                ? { ...s, rewards: [...s.rewards, makeNewReward()] }
                : s
            ),
          }
        : prev
    );
  };

  const removeSlotReward = (slotIndex: number, rewardId: string) => {
    setConfig((prev) =>
      prev
        ? {
            ...prev,
            chests: prev.chests.map((s) =>
              s.slotIndex === slotIndex
                ? { ...s, rewards: s.rewards.filter((r) => r.id !== rewardId) }
                : s
            ),
          }
        : prev
    );
  };

  const toggleEligibleRoomType = (roomType: string) => {
    setConfig((prev) => {
      if (!prev) return prev;
      const has = prev.eligibleRoomTypes.includes(roomType);
      const next = has
        ? prev.eligibleRoomTypes.filter((t) => t !== roomType)
        : [...prev.eligibleRoomTypes, roomType];
      return { ...prev, eligibleRoomTypes: next.length > 0 ? next : ['Normal'] };
    });
  };

  const handleUploadSlotAsset = async (
    slotIndex: number,
    field: 'closedImageUrl' | 'openedImageUrl' | 'openingAnimationUrl',
    file: File
  ) => {
    const key = `${slotIndex}-${field}`;
    setUploadingKey(key);
    try {
      const url = await uploadImageAsset(file, { authToken, maxDim: 512, quality: 0.9 });
      updateSlot(slotIndex, { [field]: url });
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Asset upload failed');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSave = async () => {
    if (!authToken || !config || saving) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/room-chests', {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ config }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        config?: RoomChestSystemConfig;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setNotice(data.error || 'Failed to save Room Chest configuration.');
      } else {
        if (data.config) setConfig(data.config);
        setNotice('Room Chest configuration saved and synced live to all rooms.');
      }
    } catch {
      setNotice('Network error saving Room Chest configuration.');
    } finally {
      setSaving(false);
    }
  };

  const filteredClaims =
    claimsFilterSlot === 'all'
      ? claimHistory
      : claimHistory.filter((c) => String(c.slotIndex) === claimsFilterSlot);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-fuchsia-400/25 bg-[#120B22] p-4">
        <div>
          <h3 className="flex items-center gap-2 text-base font-black text-white">
            <Crown className="h-4.5 w-4.5 text-amber-300" />
            Room Chest Management (8 Slots: 6 Normal + 2 Exclusive VIP)
          </h3>
          <p className="mt-0.5 text-xs text-slate-300">
            Configure chest names, closed & opened artwork, opening animations, stay timers, VIP levels, rewards, reset schedule, and inspect user claim logs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-white/12 bg-[#090412] p-1">
            <button
              type="button"
              onClick={() => setSubTab('manage')}
              className={`rounded-lg px-3 py-1.5 text-xs font-black transition ${
                subTab === 'manage'
                  ? 'bg-fuchsia-500/25 text-white ring-1 ring-fuchsia-400/50'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Manage 8 Chests
            </button>
            <button
              type="button"
              onClick={() => setSubTab('claims')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-black transition ${
                subTab === 'claims'
                  ? 'bg-amber-500/25 text-amber-100 ring-1 ring-amber-400/50'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              Claim History
            </button>
          </div>

          {subTab === 'manage' ? (
            <>
              <button
                type="button"
                onClick={() => void loadConfig()}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-white/10"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving || loading || !config}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-fuchsia-500 to-amber-400 px-4 py-2 text-xs font-black text-slate-950 shadow-lg hover:brightness-105 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Saving...' : 'Save All 8 Chests'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => void loadClaimHistory()}
              disabled={claimsLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-white/10"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${claimsLoading ? 'animate-spin' : ''}`} />
              Refresh Logs
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-fuchsia-400/35 bg-fuchsia-500/15 px-3.5 py-2.5 text-xs font-semibold text-fuchsia-100">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {subTab === 'claims' ? (
        <div className="space-y-3 rounded-2xl border border-white/12 bg-[#140D26] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-amber-200">
              Recent Room Chest Claims ({filteredClaims.length})
            </div>
            <select
              value={claimsFilterSlot}
              onChange={(e) => setClaimsFilterSlot(e.target.value)}
              className="ogv-dark-input rounded-xl border border-white/15 bg-[#0A0614] px-3 py-1.5 text-xs text-white"
            >
              <option value="all">All 8 Chest Slots</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={String(n)}>
                  Slot {n}
                </option>
              ))}
            </select>
          </div>

          {claimsLoading ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Loading claim history...
            </div>
          ) : filteredClaims.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-[#0B0617] py-8 text-center text-xs text-slate-400">
              No Room Chest claims recorded yet.
            </div>
          ) : (
            <div className="zayro-scroll max-h-[540px] space-y-2 overflow-y-auto pr-1">
              {filteredClaims.map((claim) => (
                <div
                  key={claim.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0B0617] px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-fuchsia-500/20 text-xs font-black text-fuchsia-200 ring-1 ring-amber-400/35">
                      {claim.userName.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-xs font-black text-white">
                          {claim.userName}
                        </span>
                        <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                          ID: {claim.publicId}
                        </span>
                        {claim.isVip && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-black text-amber-200">
                            <Crown className="h-2.5 w-2.5" />
                            VIP Slot
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        <span className="font-bold text-fuchsia-200">
                          Slot {claim.slotIndex} ({claim.chestName})
                        </span>
                        {' · '}
                        Cycle <span className="font-mono">{claim.cycleKey}</span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="flex flex-wrap justify-end gap-1">
                      {claim.rewards.map((rw, idx) => (
                        <span
                          key={idx}
                          className="rounded-full border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-bold text-amber-200"
                        >
                          {rw.rewardType === 'coins'
                            ? `+${rw.quantity.toLocaleString()} Coins`
                            : `${rw.label} ×${rw.quantity}`}
                        </span>
                      ))}
                    </div>
                    <div className="mt-1 text-[10px] text-slate-400">
                      {new Date(claim.createdAt).toLocaleString()}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : loading || !config ? (
        <div className="rounded-2xl border border-white/10 bg-[#120B22] p-8 text-center text-xs text-slate-400">
          Loading Room Chest configuration...
        </div>
      ) : (
        <>
          {/* Global Reset Schedule & Eligible Room Types */}
          <div className="grid grid-cols-1 gap-4 rounded-2xl border border-white/12 bg-[#140D26] p-4 lg:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-extrabold text-amber-200">
                Room Chest Reset Schedule
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['daily', 'weekly', 'never'] as const).map((sched) => (
                  <button
                    key={sched}
                    type="button"
                    onClick={() => setConfig({ ...config, resetSchedule: sched })}
                    className={`rounded-xl border py-2 text-xs font-black capitalize transition ${
                      config.resetSchedule === sched
                        ? 'border-amber-300 bg-amber-500/20 text-amber-100'
                        : 'border-white/12 bg-[#0B0617] text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {sched}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-extrabold text-amber-200">
                Eligible Room Types
              </label>
              <div className="flex flex-wrap gap-1.5">
                {ELIGIBLE_ROOM_TYPE_OPTIONS.map((rt) => {
                  const active = config.eligibleRoomTypes.includes(rt);
                  return (
                    <button
                      key={rt}
                      type="button"
                      onClick={() => toggleEligibleRoomType(rt)}
                      className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                        active
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                          : 'border-white/12 bg-[#0B0617] text-slate-400 hover:text-white'
                      }`}
                    >
                      {active && <Check className="h-3 w-3" />}
                      <span>{rt}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 8 Slots Editor */}
          <div className="space-y-4">
            {config.chests.map((slot) => {
              const unit = unitBySlot[slot.slotIndex] ?? 'minutes';
              const isHours = unit === 'hours';
              const displayDuration = isHours
                ? Math.max(1, Math.round(slot.requiredSeconds / 3600))
                : Math.max(1, Math.round(slot.requiredSeconds / 60));

              return (
                <div
                  key={slot.slotIndex}
                  className={`rounded-2xl border p-4 shadow-lg ${
                    slot.chestType === 'vip'
                      ? 'border-amber-400/40 bg-gradient-to-br from-[#1C1030] to-[#130A24]'
                      : 'border-white/12 bg-[#140D26]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                    <div className="flex items-center gap-3">
                      <TreasureChestArt
                        variant={ROOM_SLOT_PALETTES[slot.slotIndex] ?? 'royal_blue'}
                        state={slot.enabled ? 'claimable' : 'locked'}
                        size={52}
                        customImageUrl={slot.closedImageUrl}
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono-tabular text-[10px] font-black text-white">
                            Slot {slot.slotIndex}
                          </span>
                          <span className="text-sm font-black text-white">{slot.name}</span>
                          {slot.chestType === 'vip' && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-2 py-0.5 text-[10px] font-black text-slate-950">
                              <Crown className="h-2.5 w-2.5" />
                              VIP {slot.minVipLevel}+
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400">
                          <Clock className="h-3 w-3" />
                          <span>
                            Unlocks after {displayDuration} {isHours ? 'hour(s)' : 'minute(s)'} (
                            {slot.requiredSeconds.toLocaleString()}s)
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setTestAnimSlot(slot)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-100 hover:bg-amber-500/25"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Test Open Anim
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewArtMode('closed');
                          setPreviewSlot(slot);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-fuchsia-400/35 bg-fuchsia-500/15 px-2.5 py-1.5 text-[11px] font-bold text-fuchsia-100 hover:bg-fuchsia-500/25"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSlot(slot.slotIndex, { enabled: !slot.enabled })}
                        className={`rounded-lg px-3 py-1.5 text-[11px] font-black ${
                          slot.enabled
                            ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                            : 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-400/40'
                        }`}
                      >
                        {slot.enabled ? 'Enabled' : 'Disabled'}
                      </button>
                    </div>
                  </div>

                  {/* Slot Configuration Fields */}
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
                    <div>
                      <label className="mb-1 block text-[10.5px] font-bold text-slate-300">
                        Chest Name
                      </label>
                      <input
                        type="text"
                        value={slot.name}
                        onChange={(e) => updateSlot(slot.slotIndex, { name: e.target.value })}
                        className="ogv-dark-input w-full rounded-xl border border-white/15 bg-[#0A0614] px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[10.5px] font-bold text-slate-300">
                        Chest Type
                      </label>
                      <select
                        value={slot.chestType}
                        onChange={(e) => {
                          const nextType = e.target.value === 'vip' ? 'vip' : 'normal';
                          updateSlot(slot.slotIndex, {
                            chestType: nextType,
                            minVipLevel: nextType === 'vip' ? Math.max(1, slot.minVipLevel) : 0,
                          });
                        }}
                        className="ogv-dark-input w-full rounded-xl border border-white/15 bg-[#0A0614] px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                      >
                        <option value="normal">Normal Chest</option>
                        <option value="vip">Exclusive VIP Chest</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[10.5px] font-bold text-slate-300">
                        Min VIP Level
                      </label>
                      <input
                        type="number"
                        min={slot.chestType === 'vip' ? 1 : 0}
                        max={20}
                        disabled={slot.chestType !== 'vip'}
                        value={slot.chestType === 'vip' ? Math.max(1, slot.minVipLevel) : 0}
                        onChange={(e) =>
                          updateSlot(slot.slotIndex, {
                            minVipLevel: Math.max(1, Math.min(20, Math.floor(Number(e.target.value) || 1))),
                          })
                        }
                        className="ogv-dark-input w-full rounded-xl border border-white/15 bg-[#0A0614] px-3 py-2 font-mono-tabular text-xs text-white disabled:opacity-40"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[10.5px] font-bold text-slate-300">
                        Required Stay Time
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="number"
                          min={1}
                          value={displayDuration}
                          onChange={(e) => {
                            const val = Math.max(1, Math.floor(Number(e.target.value) || 1));
                            updateSlot(slot.slotIndex, {
                              requiredSeconds: isHours ? val * 3600 : val * 60,
                            });
                          }}
                          className="ogv-dark-input w-20 rounded-xl border border-white/15 bg-[#0A0614] px-2.5 py-2 font-mono-tabular text-xs text-white"
                        />
                        <select
                          value={unit}
                          onChange={(e) => {
                            const nextUnit = e.target.value === 'hours' ? 'hours' : 'minutes';
                            setUnitBySlot((prev) => ({ ...prev, [slot.slotIndex]: nextUnit }));
                            updateSlot(slot.slotIndex, {
                              requiredSeconds:
                                nextUnit === 'hours'
                                  ? displayDuration * 3600
                                  : displayDuration * 60,
                            });
                          }}
                          className="ogv-dark-input flex-1 rounded-xl border border-white/15 bg-[#0A0614] px-2 py-2 text-xs text-white"
                        >
                          <option value="minutes">Minutes</option>
                          <option value="hours">Hours</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[10.5px] font-bold text-slate-300">
                        Reward Mode
                      </label>
                      <select
                        value={slot.rewardMode}
                        onChange={(e) =>
                          updateSlot(slot.slotIndex, {
                            rewardMode: e.target.value === 'random' ? 'random' : 'fixed',
                          })
                        }
                        className="ogv-dark-input w-full rounded-xl border border-white/15 bg-[#0A0614] px-3 py-2 text-xs text-white"
                      >
                        <option value="fixed">Fixed</option>
                        <option value="random">Random %</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[10.5px] font-bold text-slate-300">
                        Opening Animation
                      </label>
                      <select
                        value={slot.openingAnimationStyle || 'gold_burst'}
                        onChange={(e) =>
                          updateSlot(slot.slotIndex, {
                            openingAnimationStyle: e.target.value as RoomChestOpeningAnimationStyle,
                          })
                        }
                        className="ogv-dark-input w-full rounded-xl border border-white/15 bg-[#0A0614] px-3 py-2 text-xs text-white"
                      >
                        {OPENING_ANIMATION_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Optional Custom Closed, Opened & Opening Animation Assets */}
                  <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3">
                    {(
                      [
                        { field: 'closedImageUrl', placeholder: 'Custom Closed Chest image URL' },
                        { field: 'openedImageUrl', placeholder: 'Custom Opened Chest image URL' },
                        { field: 'openingAnimationUrl', placeholder: 'Optional Opening Animation GIF/WebP URL' },
                      ] as const
                    ).map(({ field, placeholder }) => (
                      <div
                        key={field}
                        className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#0D071B] p-2"
                      >
                        <input
                          type="text"
                          value={slot[field] || ''}
                          onChange={(e) =>
                            updateSlot(slot.slotIndex, {
                              [field]: e.target.value.trim() || null,
                            })
                          }
                          placeholder={placeholder}
                          className="ogv-dark-input min-w-0 flex-1 bg-transparent px-2 text-[11px] text-white placeholder-slate-500 focus:outline-none"
                        />
                        {slot[field] && (
                          <button
                            type="button"
                            onClick={() => updateSlot(slot.slotIndex, { [field]: null })}
                            title="Reset to default artwork"
                            className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-rose-500/20 hover:text-rose-200"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                        <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-[10.5px] font-bold text-white hover:bg-white/15">
                          <Upload className="h-3 w-3" />
                          <span>{uploadingKey === `${slot.slotIndex}-${field}` ? '...' : 'Upload'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              if (f) void handleUploadSlotAsset(slot.slotIndex, field, f);
                            }}
                          />
                        </label>
                      </div>
                    ))}
                  </div>

                  {/* Unlimited Slot Rewards */}
                  <div className="mt-3">
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-extrabold text-amber-200">
                          Slot {slot.slotIndex} Rewards ({slot.rewards.length})
                        </span>
                        <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[9.5px] font-bold text-emerald-200">
                          Unlimited
                        </span>
                        {slot.rewardMode === 'random' && (
                          <span className="rounded-full border border-fuchsia-400/35 bg-fuchsia-500/15 px-2 py-0.5 font-mono-tabular text-[9.5px] font-bold text-fuchsia-200">
                            Total Prob: {slot.rewards.reduce((acc, r) => acc + (Number(r.probabilityPercent) || 0), 0)}%
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => addSlotReward(slot.slotIndex)}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2 py-1 text-[10.5px] font-bold text-amber-200 hover:bg-amber-500/25"
                        >
                          <Plus className="h-3 w-3" />
                          Add Reward
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleSave()}
                          className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-fuchsia-500 to-amber-400 px-2.5 py-1 text-[10.5px] font-black text-slate-950 hover:brightness-105 disabled:opacity-50"
                        >
                          <Save className="h-3 w-3" />
                          Save & Update Chest
                        </button>
                      </div>
                    </div>
                    <div className="mb-1 hidden grid-cols-12 gap-2 px-2 text-[9.5px] font-bold tracking-wide text-slate-400 uppercase md:grid">
                      <span className="col-span-2">Reward Type</span>
                      <span className="col-span-3">Reward Name</span>
                      <span className="col-span-2">Item ID / VIP</span>
                      <span className="col-span-2">Quantity</span>
                      <span className="col-span-1">Days</span>
                      <span className="col-span-2">Prob % / Action</span>
                    </div>
                    <div className="space-y-2">
                      {slot.rewards.map((rew) => (
                        <div
                          key={rew.id}
                          className="grid grid-cols-1 gap-2 rounded-xl border border-white/10 bg-[#0B0617] p-2 md:grid-cols-12"
                        >
                          <select
                            value={rew.rewardType}
                            onChange={(e) =>
                              updateSlotReward(slot.slotIndex, rew.id, {
                                rewardType: e.target.value as ChestRewardItemType,
                              })
                            }
                            className="ogv-dark-input rounded-lg border border-white/15 bg-[#150D29] px-2 py-1.5 text-xs text-white md:col-span-2"
                          >
                            {REWARD_TYPE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={rew.label}
                            onChange={(e) =>
                              updateSlotReward(slot.slotIndex, rew.id, { label: e.target.value })
                            }
                            placeholder="Label"
                            className="ogv-dark-input rounded-lg border border-white/15 bg-[#150D29] px-2.5 py-1.5 text-xs text-white md:col-span-3"
                          />
                          <input
                            type="text"
                            value={rew.itemId || ''}
                            disabled={rew.rewardType === 'coins'}
                            onChange={(e) =>
                              updateSlotReward(slot.slotIndex, rew.id, {
                                itemId: e.target.value.trim() || null,
                              })
                            }
                            placeholder={rew.rewardType === 'coins' ? 'N/A' : 'Item ID'}
                            className="ogv-dark-input rounded-lg border border-white/15 bg-[#150D29] px-2.5 py-1.5 font-mono text-xs text-white disabled:opacity-40 md:col-span-2"
                          />
                          <input
                            type="number"
                            min={1}
                            value={rew.quantity}
                            onChange={(e) =>
                              updateSlotReward(slot.slotIndex, rew.id, {
                                quantity: Math.max(1, Math.floor(Number(e.target.value) || 1)),
                              })
                            }
                            placeholder="Qty"
                            className="ogv-dark-input rounded-lg border border-white/15 bg-[#150D29] px-2 py-1.5 font-mono-tabular text-xs text-white md:col-span-2"
                          />
                          <input
                            type="number"
                            min={0}
                            value={rew.durationDays ?? 0}
                            onChange={(e) => {
                              const v = Math.floor(Number(e.target.value) || 0);
                              updateSlotReward(slot.slotIndex, rew.id, {
                                durationDays: v > 0 ? v : null,
                              });
                            }}
                            title="Duration Days (0 = Permanent)"
                            placeholder="Days"
                            className="ogv-dark-input rounded-lg border border-white/15 bg-[#150D29] px-2 py-1.5 font-mono-tabular text-xs text-white md:col-span-1"
                          />
                          <div className="flex items-center gap-1 md:col-span-2">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={rew.probabilityPercent}
                              onChange={(e) =>
                                updateSlotReward(slot.slotIndex, rew.id, {
                                  probabilityPercent: Math.max(
                                    0,
                                    Math.min(100, Number(e.target.value) || 0)
                                  ),
                                })
                              }
                              className="ogv-dark-input w-full rounded-lg border border-white/15 bg-[#150D29] px-2 py-1.5 font-mono-tabular text-xs text-white"
                            />
                            <span className="text-[10px] font-bold text-slate-400">%</span>
                            <button
                              type="button"
                              onClick={() => removeSlotReward(slot.slotIndex, rew.id)}
                              aria-label="Remove reward"
                              className="rounded-lg border border-rose-400/30 bg-rose-500/15 p-1.5 text-rose-300 hover:bg-rose-500/30"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Closed / Opened & Animation Preview Modal */}
      {previewSlot && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setPreviewSlot(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-amber-300/50 bg-gradient-to-b from-[#2A104B] to-[#130624] p-5 text-center text-white shadow-2xl"
          >
            <div className="mb-3 inline-flex rounded-full border border-white/15 bg-[#120721] p-1 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setPreviewArtMode('closed')}
                className={`rounded-full px-3 py-1 transition ${
                  previewArtMode === 'closed' ? 'bg-amber-400 text-slate-950' : 'text-purple-200'
                }`}
              >
                Closed Design
              </button>
              <button
                type="button"
                onClick={() => setPreviewArtMode('opened')}
                className={`rounded-full px-3 py-1 transition ${
                  previewArtMode === 'opened' ? 'bg-amber-400 text-slate-950' : 'text-purple-200'
                }`}
              >
                Opened Design
              </button>
            </div>

            <div className="mx-auto flex justify-center">
              <TreasureChestArt
                variant={ROOM_SLOT_PALETTES[previewSlot.slotIndex] ?? 'royal_blue'}
                state={previewArtMode === 'opened' ? 'opened' : 'claimable'}
                size={88}
                customImageUrl={
                  previewArtMode === 'opened'
                    ? previewSlot.openedImageUrl
                    : previewSlot.closedImageUrl
                }
              />
            </div>

            <h4 className="mt-2 text-lg font-black text-amber-200">
              Slot {previewSlot.slotIndex} · {previewSlot.name}
            </h4>
            <p className="text-xs text-purple-200">
              {previewSlot.chestType === 'vip'
                ? `Exclusive VIP ${previewSlot.minVipLevel}+ Chest`
                : 'Normal Room Chest'}{' '}
              · Required Stay: {Math.round(previewSlot.requiredSeconds / 60)} min
            </p>
            <div className="zayro-scroll mt-3 max-h-52 space-y-1.5 overflow-y-auto pr-0.5 text-left">
              {previewSlot.rewards.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-bold text-white">{r.label}</div>
                    <div className="text-[10px] text-purple-200/80">
                      {REWARD_TYPE_LABELS[r.rewardType] || r.rewardType} ·{' '}
                      {previewSlot.rewardMode === 'random' ? `${r.probabilityPercent}% chance` : 'Guaranteed'}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono-tabular text-[11px] font-bold text-amber-300">
                    x{r.quantity.toLocaleString()} {r.durationDays ? `(${r.durationDays}d)` : '(Perm)'}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  const s = previewSlot;
                  setPreviewSlot(null);
                  setTestAnimSlot(s);
                }}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-full border border-fuchsia-300/45 bg-fuchsia-500/20 py-2 text-xs font-black text-fuchsia-100"
              >
                <Play className="h-3.5 w-3.5" />
                Play Animation
              </button>
              <button
                type="button"
                onClick={() => setPreviewSlot(null)}
                className="flex-1 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 py-2 text-xs font-black text-slate-950"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Opening Animation Test Overlay */}
      <ChestOpeningOverlay
        open={Boolean(testAnimSlot)}
        title={testAnimSlot ? `${testAnimSlot.name} Preview` : ''}
        subtitle="Admin Opening Animation Test"
        variant={
          testAnimSlot ? ROOM_SLOT_PALETTES[testAnimSlot.slotIndex] ?? 'violet_spark' : 'violet_spark'
        }
        customClosedUrl={testAnimSlot?.closedImageUrl}
        customOpenedUrl={testAnimSlot?.openedImageUrl}
        animationStyle={testAnimSlot?.openingAnimationStyle || 'gold_burst'}
        customAnimationUrl={testAnimSlot?.openingAnimationUrl}
        rewards={
          testAnimSlot?.rewards.map((r) => ({
            rewardType: r.rewardType,
            label: r.label,
            quantity: r.quantity,
            durationDays: r.durationDays ?? null,
          })) ?? []
        }
        onClose={() => setTestAnimSlot(null)}
      />
    </div>
  );
};
