import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Eye,
  Film,
  Gift,
  History,
  Image as ImageIcon,
  Layers,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { uploadImageAsset, uploadVideoAsset } from '../utils/mediaUpload';
import { syncManagedChestToFirestore } from '../utils/firestoreSync';

interface AdminChestManagerProps {
  authToken: string | null;
  apiFetch: <T = Record<string, unknown>>(path: string, init?: RequestInit) => Promise<T>;
  flash: (ok: boolean, text: string) => void;
}

export interface ChestRewardDraft {
  id: string;
  rewardType:
    | 'profile_frame'
    | 'animated_frame'
    | 'ring'
    | 'animated_ring'
    | 'gift'
    | 'animated_gift'
    | 'coins'
    | 'other_chest'
    | 'vip_reward'
    | 'exclusive_item'
    | 'custom_reward';
  label: string;
  itemId?: string | null;
  imageUrl?: string | null;
  rarity: 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';
  quantity: number;
  probabilityPercent: number;
  effectiveProbabilityPercent?: number;
  validityDays?: number | null;
  nestedChestId?: string | null;
  vipDays?: number | null;
  vipLevel?: number | null;
  coinsAmount?: number | null;
  customMeta?: string | null;
}

export interface ManagedChestRecord {
  id: string;
  name: string;
  description: string;
  category: 'global' | 'event' | 'vip';
  coverImageUrl: string | null;
  closedImageUrl: string;
  openedImageUrl: string;
  openingAnimationUrl: string | null;
  openingAnimationStyle: 'gold_burst' | 'neon_vortex' | 'royal_beam' | 'crystal_shatter';
  rewards: ChestRewardDraft[];
  claimRequirements: {
    minLevel?: number;
    minVipLevel?: number;
    maxClaimsPerUser?: number;
    cooldownHours?: number;
    startsAt?: string | null;
    endsAt?: string | null;
  };
  enabled: boolean;
  sortOrder: number;
  createdAt?: string;
}

interface ChestClaimRow {
  id: number;
  chestId: string;
  chestName: string;
  userUid: string;
  userPublicId: string;
  userName: string;
  rewardType: string;
  rewardLabel: string;
  rewardRarity: string;
  rewardQuantity: number;
  createdAt: string;
}

interface CatalogPickers {
  shopItems: Array<{ id: string; name: string; category: string; imageUrl: string | null }>;
  gifts: Array<{ id: string; name: string; imageUrl: string | null; coinCost: number }>;
}

const REWARD_TYPE_OPTIONS: Array<{ value: ChestRewardDraft['rewardType']; label: string }> = [
  { value: 'coins', label: 'Gold Coins' },
  { value: 'profile_frame', label: 'Profile Frame' },
  { value: 'animated_frame', label: 'Animated Frame' },
  { value: 'ring', label: 'Ring' },
  { value: 'animated_ring', label: 'Animated Ring' },
  { value: 'gift', label: 'Gift' },
  { value: 'animated_gift', label: 'Animated Gift' },
  { value: 'other_chest', label: 'Other Chest (Nested, Max Depth 1)' },
  { value: 'vip_reward', label: 'VIP Reward' },
  { value: 'exclusive_item', label: 'Exclusive Item' },
  { value: 'custom_reward', label: 'Custom Reward' },
];

const CHEST_PRESET_GRAPHICS = [
  { label: 'Sapphire Chest', closed: '/assets/chests/chest_1_locked.webp', opened: '/assets/chests/chest_1_opened.webp' },
  { label: 'Royal Gold Chest', closed: '/assets/chests/chest_2_locked.webp', opened: '/assets/chests/chest_2_opened.webp' },
  { label: 'Imperial Mythic', closed: '/assets/chests/chest_3_locked.webp', opened: '/assets/chests/chest_3_opened.webp' },
];

const RARITY_STYLES: Record<string, string> = {
  common: 'border-slate-400/30 bg-slate-500/15 text-slate-200',
  rare: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
  epic: 'border-purple-400/45 bg-purple-500/20 text-purple-200',
  legendary: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
  mythic: 'border-rose-400/55 bg-rose-500/20 text-rose-200',
};

function makeEmptyChestDraft(): Omit<ManagedChestRecord, 'id'> & { id?: string } {
  return {
    name: '',
    description: '',
    category: 'global',
    coverImageUrl: '/assets/chests/chest_1_locked.webp',
    closedImageUrl: '/assets/chests/chest_1_locked.webp',
    openedImageUrl: '/assets/chests/chest_1_opened.webp',
    openingAnimationUrl: null,
    openingAnimationStyle: 'gold_burst',
    enabled: true,
    sortOrder: 10,
    claimRequirements: {
      minLevel: 0,
      minVipLevel: 0,
      maxClaimsPerUser: 0,
      cooldownHours: 24,
      startsAt: null,
      endsAt: null,
    },
    rewards: [
      {
        id: `cr_${Date.now().toString(36)}`,
        rewardType: 'coins',
        label: '5,000 Gold Coins',
        rarity: 'rare',
        quantity: 5000,
        coinsAmount: 5000,
        probabilityPercent: 60,
        validityDays: null,
        imageUrl: '/assets/chests/donation_chest.webp',
      },
      {
        id: `cr_${(Date.now() + 1).toString(36)}`,
        rewardType: 'animated_frame',
        label: 'Royal Sovereign Frame (7D)',
        itemId: 'frame_royal_sovereign',
        rarity: 'epic',
        quantity: 1,
        probabilityPercent: 40,
        validityDays: 7,
        imageUrl: '/assets/chests/open_chest.webp',
      },
    ],
  };
}

export const AdminChestManager: React.FC<AdminChestManagerProps> = ({ authToken, apiFetch, flash }) => {
  const [subTab, setSubTab] = useState<'chests' | 'history'>('chests');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [chests, setChests] = useState<ManagedChestRecord[]>([]);
  const [claims, setClaims] = useState<ChestClaimRow[]>([]);
  const [pickers, setPickers] = useState<CatalogPickers>({ shopItems: [], gifts: [] });

  const [editing, setEditing] = useState<(Omit<ManagedChestRecord, 'id'> & { id?: string }) | null>(null);
  const [previewChest, setPreviewChest] = useState<ManagedChestRecord | null>(null);
  const [previewStage, setPreviewStage] = useState<'closed' | 'opening' | 'opened'>('closed');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        chests?: ManagedChestRecord[];
        chestClaims?: ChestClaimRow[];
        catalogPickers?: CatalogPickers;
      }>('/api/rewards/admin/overview');
      setChests(res.chests || []);
      setClaims(res.chestClaims || []);
      if (res.catalogPickers) setPickers(res.catalogPickers);
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to load Chest Management.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, flash]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const totalProbability = useMemo(() => {
    if (!editing) return 0;
    return Math.round(editing.rewards.reduce((sum, r) => sum + Number(r.probabilityPercent || 0), 0) * 100) / 100;
  }, [editing]);

  const handleUploadAsset = async (
    file: File,
    fieldKey: string,
    onDone: (url: string) => void,
    isVideo = false
  ) => {
    setUploadingField(fieldKey);
    try {
      const url = isVideo
        ? await uploadVideoAsset(file, { authToken })
        : await uploadImageAsset(file, { authToken, maxDim: 960, quality: 0.86 });
      onDone(url);
      flash(true, 'Asset uploaded successfully.');
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Asset upload failed.');
    } finally {
      setUploadingField(null);
    }
  };

  const handleSaveChest = async () => {
    if (!editing) return;
    if (editing.name.trim().length < 2) {
      flash(false, 'Enter a chest name (at least 2 characters).');
      return;
    }
    if (editing.rewards.length === 0) {
      flash(false, 'Add at least one reward to this chest.');
      return;
    }
    setSaving(true);
    try {
      const isUpdate = Boolean(editing.id);
      const res = await apiFetch<{ ok: boolean; chest?: ManagedChestRecord }>(
        isUpdate ? `/api/rewards/admin/chests/${editing.id}` : '/api/rewards/admin/chests',
        {
          method: isUpdate ? 'PUT' : 'POST',
          body: JSON.stringify(editing),
        }
      );
      if (res.chest) {
        void syncManagedChestToFirestore({
          id: res.chest.id,
          name: res.chest.name,
          description: res.chest.description,
          category: res.chest.category,
          coverImageUrl: res.chest.coverImageUrl,
          closedImageUrl: res.chest.closedImageUrl,
          openedImageUrl: res.chest.openedImageUrl,
          openingAnimationStyle: res.chest.openingAnimationStyle,
          enabled: res.chest.enabled,
          rewardCount: Array.isArray(res.chest.rewards) ? res.chest.rewards.length : 0,
        });
      }
      flash(true, isUpdate ? 'Chest updated and synced live!' : 'New Chest created and synced live!');
      setEditing(null);
      await loadData();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to save chest.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleChest = async (chest: ManagedChestRecord) => {
    try {
      const res = await apiFetch<{ ok: boolean; chest?: ManagedChestRecord }>(
        `/api/rewards/admin/chests/${chest.id}/toggle`,
        { method: 'PATCH', body: JSON.stringify({ enabled: !chest.enabled }) }
      );
      if (res.chest) {
        void syncManagedChestToFirestore({
          id: res.chest.id,
          name: res.chest.name,
          description: res.chest.description,
          category: res.chest.category,
          coverImageUrl: res.chest.coverImageUrl,
          closedImageUrl: res.chest.closedImageUrl,
          openedImageUrl: res.chest.openedImageUrl,
          openingAnimationStyle: res.chest.openingAnimationStyle,
          enabled: res.chest.enabled,
          rewardCount: Array.isArray(res.chest.rewards) ? res.chest.rewards.length : 0,
        });
      }
      flash(true, `${chest.name} ${!chest.enabled ? 'enabled' : 'disabled'}.`);
      await loadData();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to toggle chest.');
    }
  };

  const handleDeleteChest = async (chest: ManagedChestRecord) => {
    try {
      await apiFetch(`/api/rewards/admin/chests/${chest.id}`, { method: 'DELETE' });
      flash(true, `Deleted chest "${chest.name}".`);
      await loadData();
    } catch (err) {
      flash(false, err instanceof Error ? err.message : 'Failed to delete chest.');
    }
  };

  const openPreview = (chest: ManagedChestRecord) => {
    setPreviewChest(chest);
    setPreviewStage('closed');
  };

  const triggerPreviewOpen = () => {
    setPreviewStage('opening');
    window.setTimeout(() => {
      setPreviewStage('opened');
    }, 1100);
  };

  const updateReward = (index: number, patch: Partial<ChestRewardDraft>) => {
    if (!editing) return;
    const next = [...editing.rewards];
    next[index] = { ...next[index], ...patch };
    setEditing({ ...editing, rewards: next });
  };

  const addRewardRow = () => {
    if (!editing) return;
    setEditing({
      ...editing,
      rewards: [
        ...editing.rewards,
        {
          id: `cr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
          rewardType: 'coins',
          label: '1,000 Gold Coins',
          rarity: 'common',
          quantity: 1000,
          coinsAmount: 1000,
          probabilityPercent: 20,
          validityDays: null,
          imageUrl: '/assets/chests/donation_chest.webp',
        },
      ],
    });
  };

  const removeRewardRow = (index: number) => {
    if (!editing) return;
    setEditing({
      ...editing,
      rewards: editing.rewards.filter((_, i) => i !== index),
    });
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-violet-200 bg-white p-5 shadow-xs dark:border-amber-400/25 dark:bg-gradient-to-r dark:from-[#120D28] dark:via-[#1B123A] dark:to-[#0E1730]">
        <div>
          <div className="flex items-center gap-2">
            <Gift className="h-5 w-5 text-amber-500 dark:text-amber-300" />
            <h2 className="text-lg font-black text-slate-900 dark:text-white">Super Admin — Chest Management</h2>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Create, edit, preview, enable/disable treasure chests with custom closed/opened graphics, opening animations, multi-reward drop tables & claim rules.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('chests')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              subTab === 'chests'
                ? 'bg-amber-400 text-slate-950'
                : 'border border-violet-200 bg-violet-50 text-slate-700 hover:bg-violet-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Chests ({chests.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('history')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              subTab === 'history'
                ? 'bg-amber-400 text-slate-950'
                : 'border border-violet-200 bg-violet-50 text-slate-700 hover:bg-violet-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Claim History ({claims.length})</span>
          </button>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-violet-100 dark:border-white/15 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setEditing(makeEmptyChestDraft())}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-2 text-xs font-black text-slate-950 shadow-lg hover:brightness-110"
          >
            <Plus className="h-4 w-4" />
            <span>Create New Chest</span>
          </button>
        </div>
      </div>

      {/* CHEST LIST */}
      {subTab === 'chests' && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {chests.map((chest) => (
            <div
              key={chest.id}
              className={`flex flex-col justify-between rounded-3xl border p-4 transition ${
                chest.enabled
                  ? 'border-violet-200 bg-white shadow-xs dark:border-purple-400/30 dark:bg-[#100B22]/90 dark:shadow-[0_0_24px_rgba(168,85,247,0.12)]'
                  : 'border-slate-200 bg-slate-50 opacity-80 dark:border-white/10 dark:bg-[#0B0D18]/80 dark:opacity-75'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-block rounded-lg border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-700 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200">
                      {chest.category}
                    </span>
                    <h3 className="mt-1 text-base font-black text-slate-900 dark:text-white">{chest.name}</h3>
                  </div>
                  <span
                    className={`rounded-lg px-2 py-1 text-[10px] font-black uppercase ${
                      chest.enabled
                        ? 'border border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-500/20 dark:text-emerald-300'
                        : 'border border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-400/35 dark:bg-rose-500/20 dark:text-rose-300'
                    }`}
                  >
                    {chest.enabled ? 'Active' : 'Disabled'}
                  </span>
                </div>

                {/* Closed -> Opened Dual Visual Preview */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-2xl border border-violet-100 bg-violet-50/60 p-2 text-center dark:border-white/10 dark:bg-black/50">
                    <img
                      src={chest.closedImageUrl}
                      alt={`${chest.name} closed`}
                      className="mx-auto h-20 w-20 rounded-xl object-contain"
                    />
                    <div className="mt-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">Closed Graphic</div>
                  </div>
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-2 text-center dark:border-amber-400/25 dark:bg-black/50">
                    <img
                      src={chest.openedImageUrl}
                      alt={`${chest.name} opened`}
                      className="mx-auto h-20 w-20 rounded-xl object-contain"
                    />
                    <div className="mt-1 text-[10px] font-bold text-amber-700 dark:text-amber-300">Opened Graphic</div>
                  </div>
                </div>

                <p className="line-clamp-2 text-xs text-slate-600 dark:text-slate-300">{chest.description || 'No description.'}</p>

                <div className="flex flex-wrap gap-1.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                  <span className="rounded-lg border border-violet-100 bg-violet-50 px-2 py-1 dark:border-white/10 dark:bg-white/5">
                    {chest.rewards.length} Rewards
                  </span>
                  <span className="rounded-lg border border-violet-100 bg-violet-50 px-2 py-1 dark:border-white/10 dark:bg-white/5">
                    Anim: {chest.openingAnimationStyle}
                  </span>
                  {Number(chest.claimRequirements?.cooldownHours || 0) > 0 && (
                    <span className="rounded-lg border border-cyan-200 bg-cyan-50 px-2 py-1 text-cyan-700 dark:border-cyan-400/25 dark:bg-cyan-500/10 dark:text-cyan-200">
                      CD: {chest.claimRequirements.cooldownHours}h
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-violet-100 pt-3 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => openPreview(chest)}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-cyan-200 bg-cyan-50 px-2.5 py-2 text-[11px] font-bold text-cyan-700 hover:bg-cyan-100 dark:border-cyan-400/30 dark:bg-cyan-500/15 dark:text-cyan-200 dark:hover:bg-cyan-500/25"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Preview</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(JSON.parse(JSON.stringify(chest)))}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-2 text-[11px] font-bold text-amber-700 hover:bg-amber-100 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500/25"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleChest(chest)}
                  className="inline-flex items-center justify-center rounded-xl border border-violet-200 bg-violet-50 p-2 text-slate-700 hover:bg-violet-100 dark:border-white/15 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/15"
                  title={chest.enabled ? 'Disable chest' : 'Enable chest'}
                >
                  {chest.enabled ? <XCircle className="h-4 w-4 text-rose-500 dark:text-rose-300" /> : <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteChest(chest)}
                  className="inline-flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 p-2 text-rose-600 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/25"
                  title="Delete chest"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* CLAIM HISTORY */}
      {subTab === 'history' && (
        <div className="overflow-x-auto rounded-3xl border border-violet-200 bg-white p-4 shadow-xs dark:border-white/10 dark:bg-[#0D1122]">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr className="border-b border-violet-100 text-[11px] uppercase text-slate-500 dark:border-white/10 dark:text-slate-400">
                <th className="py-2 pr-3">Time</th>
                <th className="py-2 pr-3">User</th>
                <th className="py-2 pr-3">Chest</th>
                <th className="py-2 pr-3">Reward Delivered</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">Rarity</th>
                <th className="py-2">Qty</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-violet-100 dark:divide-white/5">
              {claims.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-slate-400">
                    No chest claims recorded yet.
                  </td>
                </tr>
              )}
              {claims.map((row) => (
                <tr key={row.id} className="text-slate-700 dark:text-slate-200">
                  <td className="py-2.5 pr-3 text-[11px] text-slate-500 dark:text-slate-400">
                    {new Date(row.createdAt).toLocaleString()}
                  </td>
                  <td className="py-2.5 pr-3 font-bold text-slate-900 dark:text-white">
                    {row.userName} <span className="text-[10px] text-violet-600 dark:text-cyan-300">({row.userPublicId})</span>
                  </td>
                  <td className="py-2.5 pr-3 font-semibold text-amber-700 dark:text-amber-200">{row.chestName}</td>
                  <td className="py-2.5 pr-3 font-bold text-slate-900 dark:text-white">{row.rewardLabel}</td>
                  <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">{row.rewardType}</td>
                  <td className="py-2.5 pr-3">
                    <span className={`rounded-md border px-2 py-0.5 text-[10px] font-black uppercase ${RARITY_STYLES[row.rewardRarity] || RARITY_STYLES.rare}`}>
                      {row.rewardRarity}
                    </span>
                  </td>
                  <td className="py-2.5 font-mono font-bold text-slate-900 dark:text-white">{row.rewardQuantity.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* CREATE / EDIT CHEST MODAL */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-amber-400/35 bg-[#0C0A1E] p-5 text-white shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="text-lg font-black text-amber-300">
                  {editing.id ? `Edit Chest: ${editing.name}` : 'Create New Treasure Chest'}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Changes sync immediately to Discover Vault & Firestore.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-xl border border-white/15 bg-white/5 p-2 text-slate-300 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-5">
              {/* Basic Metadata */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-bold text-slate-300">Chest Name</label>
                  <input
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    placeholder="e.g., Imperial Diamond Chest"
                    className="mt-1 w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-300">Category</label>
                  <select
                    value={editing.category}
                    onChange={(e) =>
                      setEditing({ ...editing, category: e.target.value as ManagedChestRecord['category'] })
                    }
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#120E29] px-3 py-2 text-xs text-white"
                  >
                    <option value="global">Global Vault</option>
                    <option value="event">Event Special</option>
                    <option value="vip">VIP Exclusive</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-bold text-slate-300">Description</label>
                  <input
                    value={editing.description}
                    onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                    placeholder="Shown to users before opening..."
                    className="mt-1 w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div className="flex items-end gap-3">
                  <div className="flex-1">
                    <label className="text-[11px] font-bold text-slate-300">Sort Order</label>
                    <input
                      type="number"
                      value={editing.sortOrder}
                      onChange={(e) => setEditing({ ...editing, sortOrder: Number(e.target.value || 0) })}
                      className="mt-1 w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold">
                    <input
                      type="checkbox"
                      checked={editing.enabled}
                      onChange={(e) => setEditing({ ...editing, enabled: e.target.checked })}
                    />
                    <span>Enabled</span>
                  </label>
                </div>
              </div>

              {/* Graphics & Opening Animation */}
              <div className="rounded-2xl border border-purple-400/25 bg-purple-950/20 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-black text-purple-200">
                    <ImageIcon className="h-4 w-4" />
                    <span>Chest Graphics & Opening Animation</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {CHEST_PRESET_GRAPHICS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          setEditing({
                            ...editing,
                            coverImageUrl: preset.closed,
                            closedImageUrl: preset.closed,
                            openedImageUrl: preset.opened,
                          })
                        }
                        className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-2 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-500/20"
                      >
                        Preset: {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  {[
                    { key: 'coverImageUrl', label: 'Chest Cover Graphic' },
                    { key: 'closedImageUrl', label: 'Closed Chest Graphic' },
                    { key: 'openedImageUrl', label: 'Opened Chest Graphic' },
                  ].map((item) => {
                    const val = (editing as unknown as Record<string, string | null>)[item.key] || '';
                    return (
                      <div key={item.key} className="rounded-xl border border-white/10 bg-black/40 p-2.5 space-y-2">
                        <div className="text-[11px] font-bold text-slate-300">{item.label}</div>
                        {val && (
                          <img src={val} alt={item.label} className="mx-auto h-16 w-16 rounded-lg object-contain" />
                        )}
                        <input
                          value={val}
                          onChange={(e) => setEditing({ ...editing, [item.key]: e.target.value })}
                          placeholder="/assets/chests/..."
                          className="w-full rounded-lg border border-white/10 bg-black/60 px-2 py-1 text-[11px] text-white"
                        />
                        <label className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-500/15 py-1.5 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/25">
                          <Upload className="h-3.5 w-3.5" />
                          <span>{uploadingField === item.key ? 'Uploading...' : 'Upload Image'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleUploadAsset(f, item.key, (url) => setEditing((prev) => (prev ? { ...prev, [item.key]: url } : prev)));
                            }}
                          />
                        </label>
                      </div>
                    );
                  })}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-[11px] font-bold text-slate-300">Opening Animation Style</label>
                    <select
                      value={editing.openingAnimationStyle}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          openingAnimationStyle: e.target.value as ManagedChestRecord['openingAnimationStyle'],
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-white/15 bg-[#120E29] px-3 py-2 text-xs text-white"
                    >
                      <option value="gold_burst">Gold Sovereign Burst</option>
                      <option value="neon_vortex">Electric Neon Vortex</option>
                      <option value="royal_beam">Royal Purple Light Beam</option>
                      <option value="crystal_shatter">Crystal Shatter Spark</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-300">
                      Custom Opening Animation (Optional Video/GIF URL or Upload)
                    </label>
                    <div className="mt-1 flex gap-2">
                      <input
                        value={editing.openingAnimationUrl || ''}
                        onChange={(e) => setEditing({ ...editing, openingAnimationUrl: e.target.value || null })}
                        placeholder="Optional .mp4/.webm/.webp URL"
                        className="flex-1 rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-xs text-white"
                      />
                      <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-purple-400/35 bg-purple-500/20 px-3 py-2 text-xs font-bold text-purple-100">
                        <Film className="h-3.5 w-3.5" />
                        <span>{uploadingField === 'anim' ? '...' : 'Upload'}</span>
                        <input
                          type="file"
                          accept="video/*,image/gif,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              const isVid = f.type.startsWith('video/');
                              void handleUploadAsset(
                                f,
                                'anim',
                                (url) => setEditing((prev) => (prev ? { ...prev, openingAnimationUrl: url } : prev)),
                                isVid
                              );
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              {/* Claim Requirements */}
              <div className="rounded-2xl border border-cyan-400/25 bg-cyan-950/15 p-4 space-y-3">
                <div className="text-xs font-black text-cyan-200">Claim Requirements & Schedule</div>
                <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
                  <div>
                    <label className="text-[10px] font-bold text-slate-300">Min User Lv</label>
                    <input
                      type="number"
                      min={0}
                      value={editing.claimRequirements.minLevel || 0}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          claimRequirements: { ...editing.claimRequirements, minLevel: Number(e.target.value || 0) },
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-white/15 bg-black/50 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-300">Min VIP Lv</label>
                    <input
                      type="number"
                      min={0}
                      max={18}
                      value={editing.claimRequirements.minVipLevel || 0}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          claimRequirements: { ...editing.claimRequirements, minVipLevel: Number(e.target.value || 0) },
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-white/15 bg-black/50 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-300">Max Claims / User</label>
                    <input
                      type="number"
                      min={0}
                      value={editing.claimRequirements.maxClaimsPerUser || 0}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          claimRequirements: { ...editing.claimRequirements, maxClaimsPerUser: Number(e.target.value || 0) },
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-white/15 bg-black/50 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-300">Cooldown (Hours)</label>
                    <input
                      type="number"
                      min={0}
                      value={editing.claimRequirements.cooldownHours || 0}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          claimRequirements: { ...editing.claimRequirements, cooldownHours: Number(e.target.value || 0) },
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-white/15 bg-black/50 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Multi-Reward Builder */}
              <div className="rounded-2xl border border-amber-400/25 bg-amber-950/10 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-black text-amber-200">
                      Chest Rewards Drop Table ({editing.rewards.length})
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Configured weight sum: <span className="font-bold text-white">{totalProbability}%</span> (automatically normalized accurately on server).
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={addRewardRow}
                    className="inline-flex items-center gap-1 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-black text-slate-950 hover:brightness-110"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Reward</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {editing.rewards.map((rw, idx) => (
                    <div
                      key={rw.id}
                      className="rounded-2xl border border-white/10 bg-black/45 p-3 space-y-2.5"
                    >
                      <div className="grid gap-2 sm:grid-cols-4">
                        <div>
                          <label className="text-[10px] text-slate-400">Reward Type</label>
                          <select
                            value={rw.rewardType}
                            onChange={(e) =>
                              updateReward(idx, {
                                rewardType: e.target.value as ChestRewardDraft['rewardType'],
                              })
                            }
                            className="mt-0.5 w-full rounded-lg border border-white/15 bg-[#120E29] px-2 py-1.5 text-xs text-white"
                          >
                            {REWARD_TYPE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="text-[10px] text-slate-400">Display Label</label>
                          <input
                            value={rw.label}
                            onChange={(e) => updateReward(idx, { label: e.target.value })}
                            className="mt-0.5 w-full rounded-lg border border-white/15 bg-black/60 px-2.5 py-1.5 text-xs text-white"
                          />
                        </div>
                        <div className="flex items-end gap-1.5">
                          <div className="flex-1">
                            <label className="text-[10px] text-slate-400">Rarity</label>
                            <select
                              value={rw.rarity}
                              onChange={(e) =>
                                updateReward(idx, { rarity: e.target.value as ChestRewardDraft['rarity'] })
                              }
                              className="mt-0.5 w-full rounded-lg border border-white/15 bg-[#120E29] px-2 py-1.5 text-xs text-white"
                            >
                              <option value="common">Common</option>
                              <option value="rare">Rare</option>
                              <option value="epic">Epic</option>
                              <option value="legendary">Legendary</option>
                              <option value="mythic">Mythic</option>
                            </select>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeRewardRow(idx)}
                            className="rounded-lg border border-rose-500/30 bg-rose-500/15 p-2 text-rose-300 hover:bg-rose-500/25"
                            title="Remove reward"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-5">
                        <div>
                          <label className="text-[10px] text-slate-400">
                            {rw.rewardType === 'coins' ? 'Coins Amount' : 'Quantity'}
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={rw.rewardType === 'coins' ? rw.coinsAmount ?? rw.quantity : rw.quantity}
                            onChange={(e) => {
                              const n = Math.max(1, Number(e.target.value || 1));
                              updateReward(
                                idx,
                                rw.rewardType === 'coins' ? { quantity: n, coinsAmount: n } : { quantity: n }
                              );
                            }}
                            className="mt-0.5 w-full rounded-lg border border-white/15 bg-black/60 px-2 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400">Probability %</label>
                          <input
                            type="number"
                            step="0.1"
                            min={0.01}
                            max={100}
                            value={rw.probabilityPercent}
                            onChange={(e) =>
                              updateReward(idx, { probabilityPercent: Number(e.target.value || 0.1) })
                            }
                            className="mt-0.5 w-full rounded-lg border border-white/15 bg-black/60 px-2 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400">Validity Days (blank = Perm)</label>
                          <input
                            type="number"
                            min={1}
                            placeholder="Permanent"
                            value={rw.validityDays ?? ''}
                            onChange={(e) =>
                              updateReward(idx, {
                                validityDays: e.target.value ? Number(e.target.value) : null,
                              })
                            }
                            className="mt-0.5 w-full rounded-lg border border-white/15 bg-black/60 px-2 py-1.5 text-xs"
                          />
                        </div>

                        {rw.rewardType === 'other_chest' ? (
                          <div className="sm:col-span-2">
                            <label className="text-[10px] text-amber-300">Nested Target Chest (No Self-Loop)</label>
                            <select
                              value={rw.nestedChestId || ''}
                              onChange={(e) => updateReward(idx, { nestedChestId: e.target.value || null })}
                              className="mt-0.5 w-full rounded-lg border border-amber-400/35 bg-[#120E29] px-2 py-1.5 text-xs text-white"
                            >
                              <option value="">-- Select Chest --</option>
                              {chests
                                .filter((c) => c.id !== editing.id)
                                .map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                            </select>
                          </div>
                        ) : rw.rewardType === 'vip_reward' ? (
                          <>
                            <div>
                              <label className="text-[10px] text-amber-300">VIP Level</label>
                              <input
                                type="number"
                                min={1}
                                max={18}
                                value={rw.vipLevel || 1}
                                onChange={(e) => updateReward(idx, { vipLevel: Number(e.target.value || 1) })}
                                className="mt-0.5 w-full rounded-lg border border-white/15 bg-black/60 px-2 py-1.5 text-xs"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-amber-300">VIP Days</label>
                              <input
                                type="number"
                                min={1}
                                value={rw.vipDays || 3}
                                onChange={(e) => updateReward(idx, { vipDays: Number(e.target.value || 3) })}
                                className="mt-0.5 w-full rounded-lg border border-white/15 bg-black/60 px-2 py-1.5 text-xs"
                              />
                            </div>
                          </>
                        ) : (
                          <div className="sm:col-span-2">
                            <label className="text-[10px] text-slate-400">Link Catalog Item / Upload Graphic</label>
                            <div className="mt-0.5 flex gap-1.5">
                              <select
                                value={rw.itemId || ''}
                                onChange={(e) => {
                                  const selectedId = e.target.value;
                                  const shopMatch = pickers.shopItems.find((s) => s.id === selectedId);
                                  const giftMatch = pickers.gifts.find((g) => g.id === selectedId);
                                  updateReward(idx, {
                                    itemId: selectedId || null,
                                    label: shopMatch?.name || giftMatch?.name || rw.label,
                                    imageUrl: shopMatch?.imageUrl || giftMatch?.imageUrl || rw.imageUrl,
                                  });
                                }}
                                className="flex-1 rounded-lg border border-white/15 bg-[#120E29] px-2 py-1.5 text-[11px] text-white"
                              >
                                <option value="">Custom Item ID</option>
                                {pickers.shopItems.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    [{s.category}] {s.name}
                                  </option>
                                ))}
                                {pickers.gifts.map((g) => (
                                  <option key={g.id} value={g.id}>
                                    [gift] {g.name}
                                  </option>
                                ))}
                              </select>
                              <label className="inline-flex cursor-pointer items-center rounded-lg border border-cyan-400/30 bg-cyan-500/15 px-2.5 text-[10px] font-bold text-cyan-200">
                                <Upload className="h-3 w-3" />
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) void handleUploadAsset(f, `rw_${idx}`, (url) => updateReward(idx, { imageUrl: url }));
                                  }}
                                />
                              </label>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveChest()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-5 py-2 text-xs font-black text-slate-950 shadow-lg hover:brightness-110 disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>{saving ? 'Saving...' : 'Save & Publish Chest'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LIVE CHEST PREVIEW MODAL */}
      {previewChest && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setPreviewChest(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-amber-400/40 bg-gradient-to-b from-[#170C30] via-[#0E091E] to-[#080612] p-5 text-center text-white shadow-[0_0_50px_rgba(168,85,247,0.35)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-black uppercase text-amber-200">
                Super Admin Preview
              </span>
              <button
                type="button"
                onClick={() => setPreviewChest(null)}
                className="rounded-full border border-white/15 bg-white/5 p-1.5 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <h3 className="mt-2 text-lg font-black text-white">{previewChest.name}</h3>
            <p className="text-xs text-slate-300">{previewChest.description}</p>

            <div className="relative my-5 flex h-44 items-center justify-center overflow-hidden rounded-2xl border border-purple-400/25 bg-black/50">
              {previewStage === 'opening' && (
                <div className="absolute inset-0 animate-pulse bg-gradient-to-tr from-amber-500/30 via-fuchsia-500/25 to-cyan-500/30" />
              )}
              <img
                src={previewStage === 'opened' ? previewChest.openedImageUrl : previewChest.closedImageUrl}
                alt={previewChest.name}
                className={`h-36 w-36 object-contain transition-all duration-500 ${
                  previewStage === 'opening' ? 'scale-125 animate-bounce' : 'scale-100'
                }`}
              />
            </div>

            <div className="flex justify-center gap-2">
              {previewStage === 'closed' && (
                <button
                  type="button"
                  onClick={triggerPreviewOpen}
                  className="rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-500 px-6 py-2.5 text-xs font-black text-slate-950 shadow-lg"
                >
                  Test Open Animation
                </button>
              )}
              {previewStage === 'opening' && (
                <span className="text-xs font-black text-amber-300 animate-pulse">Opening Chest...</span>
              )}
              {previewStage === 'opened' && (
                <button
                  type="button"
                  onClick={() => setPreviewStage('closed')}
                  className="rounded-2xl border border-purple-400/40 bg-purple-500/20 px-5 py-2 text-xs font-bold text-purple-100"
                >
                  Reset to Closed Graphic
                </button>
              )}
            </div>

            <div className="mt-4 max-h-40 space-y-1.5 overflow-y-auto rounded-2xl border border-white/10 bg-black/40 p-3 text-left">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                Drop Probabilities
              </div>
              {previewChest.rewards.map((rw) => (
                <div key={rw.id} className="flex items-center justify-between text-xs">
                  <span className="truncate font-bold text-slate-200">{rw.label}</span>
                  <span className="ml-2 shrink-0 font-mono text-amber-300">
                    {rw.effectiveProbabilityPercent ?? rw.probabilityPercent}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
