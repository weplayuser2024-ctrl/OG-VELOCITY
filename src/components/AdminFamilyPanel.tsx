import React, { useCallback, useEffect, useState } from 'react';
import { History, Megaphone, RefreshCw, Save, Shield, Users } from 'lucide-react';
import { apiFetch } from '../utils/apiClient';
import { formatCompactNumber } from '../utils/numberFormat';

interface AdminFamilyRow {
  id: string;
  familyCode: string;
  name: string;
  sign: string;
  level: number;
  totalActivity: number;
  weeklyActivity: number;
  treasuryFunds: number;
  barrierCount: number;
  status: string;
  allowStealAccess: boolean;
}

interface AdminFamilyConfig {
  creationCost: number;
  maxMembers: number;
  coinsPerActivity: number;
  gachaCardCostCoins: number;
  dailyFreeSpins: number;
  gachaSpinCardCost: number;
  donationPresets: number[];
  stealFirstFundPct: number;
  stealSubsequentFundPct: number;
  stealMaxAttemptsPerTap: number;
  signMilestones: number[];
  gachaPool: Array<{
    id: string;
    name: string;
    rarity: string;
    type: string;
    amount: number;
    probabilityPercent: number;
    color: string;
  }>;
  chests: Array<{
    tier: string;
    label: string;
    colorName: string;
    activityRequired: number;
    gachaCards: number;
    barriers: number;
    stealAttempts: number;
  }>;
  tasks: Array<{
    id: string;
    title: string;
    requirement: string;
    target: number;
    gachaCards: number;
    expReward: number;
  }>;
  auditLogs: Array<{
    id: string;
    actorName: string;
    action: string;
    summary: string;
    createdAt: string;
  }>;
}

export const AdminFamilyPanel: React.FC = () => {
  const [config, setConfig] = useState<AdminFamilyConfig | null>(null);
  const [families, setFamilies] = useState<AdminFamilyRow[]>([]);
  const [subTab, setSubTab] = useState<'settings' | 'gacha' | 'families' | 'events' | 'audit'>('settings');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [eventTitle, setEventTitle] = useState('');
  const [eventBody, setEventBody] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgResp, famResp] = await Promise.all([
        apiFetch('/api/admin/family/config'),
        apiFetch('/api/admin/families'),
      ]);
      const cfgJson = (await cfgResp.json().catch(() => ({}))) as { ok?: boolean; config?: AdminFamilyConfig };
      const famJson = (await famResp.json().catch(() => ({}))) as { ok?: boolean; families?: AdminFamilyRow[] };
      if (cfgJson.ok && cfgJson.config) setConfig(cfgJson.config);
      if (famJson.ok && Array.isArray(famJson.families)) setFamilies(famJson.families);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const saveConfig = async (patch: Partial<AdminFamilyConfig>) => {
    setSaving(true);
    setNotice(null);
    try {
      const resp = await apiFetch('/api/admin/family/config', {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      const json = (await resp.json().catch(() => ({}))) as { ok?: boolean; config?: AdminFamilyConfig; error?: string };
      if (!resp.ok || !json.ok) {
        setNotice(json.error || 'Failed to save configuration.');
        return;
      }
      if (json.config) setConfig(json.config);
      setNotice('Family settings saved and logged.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (fam: AdminFamilyRow) => {
    const nextStatus = fam.status === 'suspended' ? 'active' : 'suspended';
    const resp = await apiFetch(`/api/admin/families/${encodeURIComponent(fam.id)}/status`, {
      method: 'POST',
      body: JSON.stringify({ status: nextStatus }),
    });
    if (resp.ok) {
      setNotice(`${fam.name} set to ${nextStatus}.`);
      await loadAll();
    }
  };

  const handlePublishEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventTitle.trim() || !eventBody.trim()) return;
    setSaving(true);
    try {
      const resp = await apiFetch('/api/admin/family/events', {
        method: 'POST',
        body: JSON.stringify({ title: eventTitle.trim(), body: eventBody.trim() }),
      });
      const json = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !json.ok) {
        setNotice(json.error || 'Could not publish event.');
        return;
      }
      setEventTitle('');
      setEventBody('');
      setNotice('Official Family event published to World News.');
      await loadAll();
    } finally {
      setSaving(false);
    }
  };

  if (loading || !config) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#171B29] p-6 text-center text-xs text-slate-300">
        Loading Family System management...
      </div>
    );
  }

  return (
    <div className="space-y-4 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#171B29] p-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-600/25 text-amber-300">
            <Shield className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold">Family System Management</h2>
            <p className="text-xs text-slate-400">Configure rules, Gacha odds, steal ratios, chests, events &amp; audit logs.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#0D111D] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/5"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {notice && (
        <div className="rounded-xl border border-amber-400/35 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-200">
          {notice}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-white/10 bg-[#0D111D] p-1">
        {(
          [
            { id: 'settings', label: 'Rules & Steal', icon: Shield },
            { id: 'gacha', label: 'Gacha & Rewards', icon: Save },
            { id: 'families', label: `Families (${families.length})`, icon: Users },
            { id: 'events', label: 'Official Events', icon: Megaphone },
            { id: 'audit', label: 'Audit Log', icon: History },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                active ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {subTab === 'settings' && (
        <div className="grid grid-cols-1 gap-4 rounded-2xl border border-white/10 bg-[#171B29] p-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1 text-xs">
            <span className="text-slate-400">Creation Cost (OG Coins)</span>
            <input
              type="number"
              value={config.creationCost}
              onChange={(e) => setConfig({ ...config, creationCost: Number(e.target.value) })}
              className="w-full rounded-xl border border-white/10 bg-[#0D111D] px-3 py-2 font-mono text-white"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-slate-400">Max Members per Family</span>
            <input
              type="number"
              value={config.maxMembers}
              onChange={(e) => setConfig({ ...config, maxMembers: Number(e.target.value) })}
              className="w-full rounded-xl border border-white/10 bg-[#0D111D] px-3 py-2 font-mono text-white"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-slate-400">Coins per 1 Activity Point</span>
            <input
              type="number"
              value={config.coinsPerActivity}
              onChange={(e) => setConfig({ ...config, coinsPerActivity: Number(e.target.value) })}
              className="w-full rounded-xl border border-white/10 bg-[#0D111D] px-3 py-2 font-mono text-white"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-slate-400">Gacha Spin Cost (Coins)</span>
            <input
              type="number"
              value={config.gachaCardCostCoins}
              onChange={(e) => setConfig({ ...config, gachaCardCostCoins: Number(e.target.value) })}
              className="w-full rounded-xl border border-white/10 bg-[#0D111D] px-3 py-2 font-mono text-white"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-slate-400">Daily Free Spins</span>
            <input
              type="number"
              value={config.dailyFreeSpins}
              onChange={(e) => setConfig({ ...config, dailyFreeSpins: Number(e.target.value) })}
              className="w-full rounded-xl border border-white/10 bg-[#0D111D] px-3 py-2 font-mono text-white"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-slate-400">First Fund Steal % (Post-Barrier)</span>
            <input
              type="number"
              value={config.stealFirstFundPct}
              onChange={(e) => setConfig({ ...config, stealFirstFundPct: Number(e.target.value) })}
              className="w-full rounded-xl border border-white/10 bg-[#0D111D] px-3 py-2 font-mono text-white"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-slate-400">Subsequent Fund Steal %</span>
            <input
              type="number"
              value={config.stealSubsequentFundPct}
              onChange={(e) => setConfig({ ...config, stealSubsequentFundPct: Number(e.target.value) })}
              className="w-full rounded-xl border border-white/10 bg-[#0D111D] px-3 py-2 font-mono text-white"
            />
          </label>
          <label className="space-y-1 text-xs sm:col-span-2">
            <span className="text-slate-400">Donation Presets (comma-separated)</span>
            <input
              type="text"
              value={config.donationPresets.join(', ')}
              onChange={(e) =>
                setConfig({
                  ...config,
                  donationPresets: e.target.value
                    .split(',')
                    .map((s) => Number(s.trim()))
                    .filter((n) => Number.isFinite(n) && n > 0),
                })
              }
              className="w-full rounded-xl border border-white/10 bg-[#0D111D] px-3 py-2 font-mono text-white"
            />
          </label>
          <div className="sm:col-span-2 lg:col-span-3">
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveConfig({
                creationCost: config.creationCost,
                maxMembers: config.maxMembers,
                coinsPerActivity: config.coinsPerActivity,
                gachaCardCostCoins: config.gachaCardCostCoins,
                dailyFreeSpins: config.dailyFreeSpins,
                stealFirstFundPct: config.stealFirstFundPct,
                stealSubsequentFundPct: config.stealSubsequentFundPct,
                donationPresets: config.donationPresets,
              })}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-400 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving...' : 'Save Family Rules'}</span>
            </button>
          </div>
        </div>
      )}

      {subTab === 'gacha' && (
        <div className="space-y-3 rounded-2xl border border-white/10 bg-[#171B29] p-4">
          <p className="text-xs text-slate-400">
            Total Weight: {config.gachaPool.reduce((s, r) => s + Number(r.probabilityPercent || 0), 0)}%
          </p>
          <div className="space-y-2">
            {config.gachaPool.map((item, idx) => (
              <div key={item.id} className="grid grid-cols-12 items-center gap-2 rounded-xl bg-[#0D111D] p-2.5 text-xs">
                <input
                  type="text"
                  value={item.name}
                  onChange={(e) => {
                    const next = [...config.gachaPool];
                    next[idx] = { ...item, name: e.target.value };
                    setConfig({ ...config, gachaPool: next });
                  }}
                  className="col-span-5 rounded-lg border border-white/10 bg-[#171B29] px-2.5 py-1.5 text-white"
                />
                <span className="col-span-2 text-center text-[11px] text-slate-400">{item.type}</span>
                <input
                  type="number"
                  value={item.amount}
                  onChange={(e) => {
                    const next = [...config.gachaPool];
                    next[idx] = { ...item, amount: Number(e.target.value) };
                    setConfig({ ...config, gachaPool: next });
                  }}
                  className="col-span-2 rounded-lg border border-white/10 bg-[#171B29] px-2 py-1.5 font-mono text-white"
                />
                <input
                  type="number"
                  value={item.probabilityPercent}
                  onChange={(e) => {
                    const next = [...config.gachaPool];
                    next[idx] = { ...item, probabilityPercent: Number(e.target.value) };
                    setConfig({ ...config, gachaPool: next });
                  }}
                  className="col-span-2 rounded-lg border border-white/10 bg-[#171B29] px-2 py-1.5 font-mono text-amber-300"
                />
                <span className="col-span-1 text-center text-slate-500">%</span>
              </div>
            ))}
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => void saveConfig({ gachaPool: config.gachaPool })}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-400"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save Gacha Pool</span>
          </button>
        </div>
      )}

      {subTab === 'families' && (
        <div className="space-y-2 rounded-2xl border border-white/10 bg-[#171B29] p-4">
          {families.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">No families created yet.</p>
          ) : (
            families.map((f) => (
              <div key={f.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#0D111D] p-3 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-white">
                    {f.name} <span className="text-slate-400">· ID {f.familyCode} · Lv.{f.level}</span>
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                    Activity {formatCompactNumber(f.totalActivity)} · Fund {formatCompactNumber(f.treasuryFunds)} · Barriers {f.barrierCount}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleStatus(f)}
                  className={`rounded-xl px-3 py-1.5 text-[11px] font-bold ${
                    f.status === 'suspended'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {f.status === 'suspended' ? 'Restore' : 'Suspend'}
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'events' && (
        <form onSubmit={(e) => void handlePublishEvent(e)} className="space-y-3 rounded-2xl border border-white/10 bg-[#171B29] p-4">
          <input
            type="text"
            value={eventTitle}
            onChange={(e) => setEventTitle(e.target.value)}
            placeholder="Official Family Event Title..."
            className="w-full rounded-xl border border-white/10 bg-[#0D111D] px-3.5 py-2.5 text-xs text-white"
          />
          <textarea
            rows={3}
            value={eventBody}
            onChange={(e) => setEventBody(e.target.value)}
            placeholder="Event details published to World Family News..."
            className="w-full rounded-xl border border-white/10 bg-[#0D111D] px-3.5 py-2.5 text-xs text-white"
          />
          <button
            type="submit"
            disabled={saving || !eventTitle.trim() || !eventBody.trim()}
            className="rounded-xl bg-violet-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-50"
          >
            Publish Official Event
          </button>
        </form>
      )}

      {subTab === 'audit' && (
        <div className="space-y-2 rounded-2xl border border-white/10 bg-[#171B29] p-4">
          {config.auditLogs.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">No audit entries yet.</p>
          ) : (
            config.auditLogs.map((log) => (
              <div key={log.id} className="rounded-xl bg-[#0D111D] px-3 py-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-amber-300">{log.actorName}</span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="mt-0.5 text-slate-300">{log.summary}</p>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
