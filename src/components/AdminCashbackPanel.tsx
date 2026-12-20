import React, { useEffect, useState } from 'react';
import { RefreshCw, Save, Sparkles } from 'lucide-react';
import { apiFetch } from '../utils/apiClient';

interface CashbackConfigState {
  enabled: boolean;
  minReturnPct: number;
  maxReturnPct: number;
  highReturnMinPct: number;
  highReturnMaxPct: number;
  highReturnChancePct: number;
  highReturnEveryNGifts: number;
  dailyUserCapCoins: number;
  dailyGlobalBudgetCoins: number;
}

const DEFAULT_CFG: CashbackConfigState = {
  enabled: true,
  minReturnPct: 15,
  maxReturnPct: 70,
  highReturnMinPct: 75,
  highReturnMaxPct: 90,
  highReturnChancePct: 28,
  highReturnEveryNGifts: 3,
  dailyUserCapCoins: 5_000_000,
  dailyGlobalBudgetCoins: 100_000_000,
};

export const AdminCashbackPanel: React.FC = () => {
  const [cfg, setCfg] = useState<CashbackConfigState>(DEFAULT_CFG);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadConfig = async () => {
    setLoading(true);
    try {
      const resp = await apiFetch('/api/admin/cashback-config');
      const data = (await resp.json()) as { ok?: boolean; config?: CashbackConfigState };
      if (resp.ok && data.ok && data.config) {
        setCfg(data.config);
      }
    } catch {
      // leave defaults visible
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadConfig();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const resp = await apiFetch('/api/admin/cashback-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cfg),
      });
      const data = (await resp.json()) as { ok?: boolean; config?: CashbackConfigState; error?: string };
      if (resp.ok && data.ok && data.config) {
        setCfg(data.config);
        setNotice('Random Coin Return settings saved.');
      } else {
        setNotice(data.error || 'Failed to save cashback settings.');
      }
    } catch {
      setNotice('Network error saving cashback settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-amber-400/30 bg-white p-3.5 shadow-sm dark:bg-[#0D1526]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-amber-400" />
          <div>
            <h4 className="text-xs font-extrabold text-slate-900 dark:text-white">
              Random Coin Return (Cashback) Configuration
            </h4>
            <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
              Server-authoritative proportional return on eligible gifts. Never exceeds gift cost.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-800 dark:border-white/15 dark:bg-white/5 dark:text-white">
            <input
              type="checkbox"
              checked={cfg.enabled}
              onChange={(e) => setCfg((prev) => ({ ...prev, enabled: e.target.checked }))}
              className="accent-amber-500"
            />
            <span>{cfg.enabled ? 'Enabled' : 'Disabled'}</span>
          </label>
          <button
            type="button"
            onClick={() => void loadConfig()}
            disabled={loading}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-200 dark:border-white/15 dark:bg-white/5 dark:text-slate-200"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            <span>Reload</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <label className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">
          Min Return (%)
          <input
            type="number"
            min={0}
            max={80}
            value={cfg.minReturnPct}
            onChange={(e) => setCfg((p) => ({ ...p, minReturnPct: Number(e.target.value) }))}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-mono text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
          />
        </label>
        <label className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">
          Max Normal Return (%)
          <input
            type="number"
            min={0}
            max={95}
            value={cfg.maxReturnPct}
            onChange={(e) => setCfg((p) => ({ ...p, maxReturnPct: Number(e.target.value) }))}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-mono text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
          />
        </label>
        <label className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">
          High Return Min (%)
          <input
            type="number"
            min={0}
            max={95}
            value={cfg.highReturnMinPct}
            onChange={(e) => setCfg((p) => ({ ...p, highReturnMinPct: Number(e.target.value) }))}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-mono text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
          />
        </label>
        <label className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">
          High Return Max (%)
          <input
            type="number"
            min={0}
            max={98}
            value={cfg.highReturnMaxPct}
            onChange={(e) => setCfg((p) => ({ ...p, highReturnMaxPct: Number(e.target.value) }))}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-mono text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
          />
        </label>
        <label className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">
          High Chance (%)
          <input
            type="number"
            min={0}
            max={100}
            value={cfg.highReturnChancePct}
            onChange={(e) => setCfg((p) => ({ ...p, highReturnChancePct: Number(e.target.value) }))}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-mono text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
          />
        </label>
        <label className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">
          Boost Every N Gifts
          <input
            type="number"
            min={1}
            max={20}
            value={cfg.highReturnEveryNGifts}
            onChange={(e) => setCfg((p) => ({ ...p, highReturnEveryNGifts: Number(e.target.value) }))}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-mono text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
          />
        </label>
        <label className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">
          Daily User Cap (Coins)
          <input
            type="number"
            min={0}
            value={cfg.dailyUserCapCoins}
            onChange={(e) => setCfg((p) => ({ ...p, dailyUserCapCoins: Number(e.target.value) }))}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-mono text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
          />
        </label>
        <label className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">
          Daily Global Budget
          <input
            type="number"
            min={0}
            value={cfg.dailyGlobalBudgetCoins}
            onChange={(e) => setCfg((p) => ({ ...p, dailyGlobalBudgetCoins: Number(e.target.value) }))}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-mono text-slate-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
          />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10.5px] text-emerald-600 dark:text-emerald-300">
          {notice || `Example on 20K gift: normal ${Math.round((20000 * cfg.minReturnPct) / 100).toLocaleString()}–${Math.round((20000 * cfg.maxReturnPct) / 100).toLocaleString()}, high ${Math.round((20000 * cfg.highReturnMinPct) / 100).toLocaleString()}–${Math.round((20000 * cfg.highReturnMaxPct) / 100).toLocaleString()}`}
        </span>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-1.5 text-[11px] font-black text-slate-950 hover:bg-amber-400 disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          <span>{saving ? 'Saving...' : 'Save Cashback Config'}</span>
        </button>
      </div>
    </div>
  );
};
