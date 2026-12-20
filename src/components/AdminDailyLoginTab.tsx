import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Eye,
  Gift,
  ImagePlus,
  Loader2,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { ZayroCoinArt } from '../graphics/SpriteArtwork';
import { DailyLoginRewardModal } from './DailyLoginRewardModal';
import { uploadImageAsset } from '../utils/mediaUpload';
import type {
  DailyLoginDayConfig,
  DailyLoginRewardConfig,
  DailyLoginRewardItem,
  DailyLoginRewardItemType,
  DailyLoginStatus,
} from '../types';

interface AdminDailyLoginTabProps {
  authToken?: string | null;
  onNotify?: (msg: string) => void;
}

const ITEM_TYPES: Array<{ value: DailyLoginRewardItemType; label: string }> = [
  { value: 'gift', label: 'Gift' },
  { value: 'frame', label: 'Avatar Frame' },
  { value: 'entry', label: 'Entry Effect' },
  { value: 'bubble', label: 'Chat Bubble' },
  { value: 'ring', label: 'Ring' },
  { value: 'decoration', label: 'Decoration / Item' },
];

export const AdminDailyLoginTab: React.FC<AdminDailyLoginTabProps> = ({
  authToken,
  onNotify,
}) => {
  const [config, setConfig] = useState<DailyLoginRewardConfig | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState<boolean>(false);
  const [uploadingDay, setUploadingDay] = useState<number | null>(null);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    }),
    [authToken]
  );

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/admin/daily-login-config', {
        credentials: 'include',
        headers: authHeaders,
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        config?: DailyLoginRewardConfig;
        error?: string;
      };
      if (!resp.ok || !data.config) {
        throw new Error(data.error || 'Failed to load Daily Login Reward config.');
      }
      setConfig(data.config);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load config.');
    } finally {
      setLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const totalCoins = useMemo(
    () => (config?.days || []).reduce((sum, d) => sum + Math.max(0, Number(d.coins || 0)), 0),
    [config]
  );

  const updateDay = (dayNum: number, patch: Partial<DailyLoginDayConfig>) => {
    setConfig((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        days: prev.days.map((d) => (d.day === dayNum ? { ...d, ...patch } : d)),
      };
    });
  };

  const addRewardItem = (dayNum: number) => {
    const newItem: DailyLoginRewardItem = {
      itemType: 'gift',
      itemId: 'gift-royal-chariot',
      name: 'Special Gift',
      imageUrl: null,
      quantity: 1,
      durationDays: null,
    };
    setConfig((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        days: prev.days.map((d) =>
          d.day === dayNum ? { ...d, rewards: [...(d.rewards || []), newItem] } : d
        ),
      };
    });
  };

  const updateRewardItem = (
    dayNum: number,
    idx: number,
    patch: Partial<DailyLoginRewardItem>
  ) => {
    setConfig((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        days: prev.days.map((d) =>
          d.day === dayNum
            ? {
                ...d,
                rewards: (d.rewards || []).map((r, i) => (i === idx ? { ...r, ...patch } : r)),
              }
            : d
        ),
      };
    });
  };

  const removeRewardItem = (dayNum: number, idx: number) => {
    setConfig((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        days: prev.days.map((d) =>
          d.day === dayNum ? { ...d, rewards: (d.rewards || []).filter((_, i) => i !== idx) } : d
        ),
      };
    });
  };

  const handleUploadDayImage = async (dayNum: number, file: File | null) => {
    if (!file) return;
    setUploadingDay(dayNum);
    setError(null);
    try {
      const url = await uploadImageAsset(file, {
        authToken: authToken || undefined,
        maxDim: 640,
        quality: 0.85,
      });
      updateDay(dayNum, { imageUrl: url });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload reward image.');
    } finally {
      setUploadingDay(null);
    }
  };

  const handleSave = async () => {
    if (!config || saving) return;
    setSaving(true);
    setError(null);
    try {
      const resp = await fetch('/api/admin/daily-login-config', {
        method: 'PUT',
        credentials: 'include',
        headers: authHeaders,
        body: JSON.stringify({ config }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        config?: DailyLoginRewardConfig;
        error?: string;
      };
      if (!resp.ok || !data.ok || !data.config) {
        throw new Error(data.error || 'Failed to save Daily Login Rewards.');
      }
      setConfig(data.config);
      onNotify?.('Daily Login Rewards updated live!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save config.');
    } finally {
      setSaving(false);
    }
  };

  const previewStatus: DailyLoginStatus | null = useMemo(() => {
    if (!config) return null;
    return {
      awarded: false,
      alreadyAwarded: false,
      amount: config.days[2]?.coins || 0,
      dailyResetKey: 'PREVIEW',
      serverNow: new Date().toISOString(),
      nextResetAt: new Date(Date.now() + 86_400_000).toISOString(),
      enabled: config.enabled,
      canClaimToday: false,
      alreadyClaimedToday: false,
      currentDay: 3,
      cycleNumber: 1,
      claimedDays: [1, 2],
      totalCoinsInCycle: totalCoins,
      days: config.days,
    };
  }, [config, totalCoins]);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#140E26] p-8 text-xs font-bold text-purple-200">
        <Loader2 className="h-4 w-4 animate-spin text-amber-300" />
        <span>Loading 7-Day Daily Login Reward config...</span>
      </div>
    );
  }

  if (!config) {
    return (
      <div className="rounded-2xl border border-rose-400/35 bg-rose-500/10 p-4 text-xs text-rose-200">
        {error || 'Unable to load config.'}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/30 bg-[#160F2A] p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-300/40 bg-amber-400/15 text-amber-300">
            <CalendarDays className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-base font-black text-amber-200">
              7-Day Daily Login Rewards (No EXP)
            </h3>
            <p className="text-[11px] text-purple-200/75">
              Total cycle coins:{' '}
              <span className="inline-flex items-center gap-1 font-mono font-black text-amber-300">
                <ZayroCoinArt size={12} />
                {totalCoins.toLocaleString()}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-xs font-bold text-white">
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
              className="h-4 w-4 accent-amber-400"
            />
            <span>{config.enabled ? 'Enabled' : 'Disabled'}</span>
          </label>
          <button
            type="button"
            onClick={() => setShowPreview(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-purple-300/30 bg-purple-500/15 px-3 py-2 text-xs font-bold text-purple-100 hover:bg-purple-500/25"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Preview Popup</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 px-4 py-2 text-xs font-black text-[#26113E] hover:brightness-105 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {config.days.map((day) => (
          <div
            key={day.day}
            className={`space-y-3 rounded-2xl border p-3.5 ${
              day.day === 7
                ? 'border-amber-400/50 bg-gradient-to-br from-[#2B1745] to-[#170F2B] md:col-span-2'
                : 'border-white/10 bg-[#140E26]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-black text-amber-200">
                Day {day.day} {day.day === 7 ? '· Special Reward' : ''}
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-bold text-purple-100 hover:bg-white/10">
                {uploadingDay === day.day ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <ImagePlus className="h-3 w-3 text-amber-300" />
                )}
                <span>{day.imageUrl ? 'Change Image' : 'Custom Image'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    e.target.value = '';
                    void handleUploadDayImage(day.day, f);
                  }}
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-purple-200/70">
                  OG Coins
                </label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={day.coins}
                  onChange={(e) =>
                    updateDay(day.day, { coins: Math.max(0, Math.floor(Number(e.target.value) || 0)) })
                  }
                  className="w-full rounded-xl border border-white/15 bg-black/35 px-2.5 py-1.5 font-mono text-xs font-bold text-amber-200 outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-purple-200/70">
                  Card Label (Optional)
                </label>
                <input
                  type="text"
                  maxLength={32}
                  value={day.label || ''}
                  placeholder={day.day === 7 ? '50K + Gift' : `${Math.round(day.coins / 1000)}K`}
                  onChange={(e) => updateDay(day.day, { label: e.target.value })}
                  className="w-full rounded-xl border border-white/15 bg-black/35 px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-400"
                />
              </div>
            </div>

            {/* Attached bonus gifts/frames/rings/bubbles/entry items */}
            <div className="space-y-2 border-t border-white/10 pt-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-purple-200/75">
                  <Gift className="h-3 w-3 text-amber-300" />
                  Bonus Items ({day.rewards?.length || 0})
                </span>
                <button
                  type="button"
                  onClick={() => addRewardItem(day.day)}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-400/10 px-2 py-0.5 text-[10px] font-bold text-amber-200 hover:bg-amber-400/20"
                >
                  <Plus className="h-3 w-3" />
                  Add Item
                </button>
              </div>

              {(day.rewards || []).map((r, idx) => (
                <div
                  key={`${day.day}-${idx}`}
                  className="grid grid-cols-12 items-center gap-1.5 rounded-xl border border-white/10 bg-black/25 p-2"
                >
                  <select
                    value={r.itemType}
                    onChange={(e) =>
                      updateRewardItem(day.day, idx, {
                        itemType: e.target.value as DailyLoginRewardItemType,
                      })
                    }
                    className="col-span-3 rounded-lg border border-white/10 bg-[#120A24] px-1.5 py-1 text-[10px] font-bold text-white"
                  >
                    {ITEM_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={r.itemId}
                    placeholder="Item ID"
                    onChange={(e) => updateRewardItem(day.day, idx, { itemId: e.target.value })}
                    className="col-span-3 rounded-lg border border-white/10 bg-[#120A24] px-2 py-1 text-[10px] text-white"
                  />
                  <input
                    type="text"
                    value={r.name}
                    placeholder="Display Name"
                    onChange={(e) => updateRewardItem(day.day, idx, { name: e.target.value })}
                    className="col-span-3 rounded-lg border border-white/10 bg-[#120A24] px-2 py-1 text-[10px] text-white"
                  />
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={r.quantity || 1}
                    onChange={(e) =>
                      updateRewardItem(day.day, idx, {
                        quantity: Math.max(1, Math.floor(Number(e.target.value) || 1)),
                      })
                    }
                    className="col-span-2 rounded-lg border border-white/10 bg-[#120A24] px-1.5 py-1 text-center text-[10px] font-bold text-amber-200"
                    title="Quantity"
                  />
                  <button
                    type="button"
                    onClick={() => removeRewardItem(day.day, idx)}
                    className="col-span-1 flex items-center justify-center rounded-lg p-1 text-rose-300 hover:bg-rose-500/20"
                    aria-label="Remove reward item"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <DailyLoginRewardModal
        open={showPreview}
        status={previewStatus}
        previewMode
        onClose={() => setShowPreview(false)}
        onClaim={async () => {}}
      />
    </div>
  );
};
