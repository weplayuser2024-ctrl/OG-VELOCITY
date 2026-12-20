import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Crown,
  Flame,
  Gift,
  Image as ImageIcon,
  KeyRound,
  Layers,
  ListChecks,
  Plus,
  RefreshCw,
  Save,
  Shield,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiFetch } from '../utils/apiClient';
import { uploadImageAsset } from '../utils/mediaUpload';
import { formatCompactNumber } from '../utils/numberFormat';
import { resolveAssetUrl } from '../utils/assetUrl';
import type {
  CustomTitleCatalogItem,
  GiftServerConfig,
  OgPacketAdminConfig,
  OgPacketPackage,
  RoomLevelConfig,
  VipFeatureUnlockRule,
} from '../types';

interface SuperPanelProps {
  authToken: string | null;
  flash: (ok: boolean, text: string) => void;
}

/* ============================================================================
 * 1. SUPER ADMIN TITLE MANAGEMENT PANEL (28 Custom Titles + Bulk Assign)
 * ========================================================================== */
export const AdminTitleManagementPanel: React.FC<SuperPanelProps> = ({ authToken, flash }) => {
  const [titles, setTitles] = useState<CustomTitleCatalogItem[]>([]);
  const [history, setHistory] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(false);

  const [newName, setNewName] = useState('');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [assignTargets, setAssignTargets] = useState('');
  const [selectedTitleIds, setSelectedTitleIds] = useState<string[]>([]);
  const [assignDuration, setAssignDuration] = useState('permanent');
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [removeUserId, setRemoveUserId] = useState('');
  const [removeTitleId, setRemoveTitleId] = useState('');

  const loadTitles = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, hRes] = await Promise.all([
        apiFetch('/api/admin/titles'),
        apiFetch('/api/admin/titles/history'),
      ]);
      const [tData, hData] = (await Promise.all([
        tRes.json().catch(() => ({})),
        hRes.json().catch(() => ({})),
      ])) as [
        { ok?: boolean; titles?: CustomTitleCatalogItem[] },
        { ok?: boolean; history?: Array<Record<string, unknown>> },
      ];
      if (tData.ok && Array.isArray(tData.titles)) setTitles(tData.titles);
      if (hData.ok && Array.isArray(hData.history)) setHistory(hData.history);
    } catch {
      flash(false, 'Failed to load title management data.');
    } finally {
      setLoading(false);
    }
  }, [flash]);

  useEffect(() => {
    void loadTitles();
  }, [loadTitles]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-2xl border border-amber-400/25 bg-[#121629] p-3.5">
        <div>
          <h3 className="flex items-center gap-2 font-display text-base font-extrabold text-amber-300">
            <Sparkles className="h-4 w-4" />
            <span>Title Management ({titles.length} Titles)</span>
          </h3>
          <p className="text-[11px] text-slate-400">
            Manage all 28 OG VELOCITY titles, upload new HD title badges, and assign/revoke user titles.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadTitles()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-slate-200"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Create New Title */}
      <div className="space-y-2.5 rounded-2xl border border-white/10 bg-[#101424] p-4">
        <div className="text-xs font-extrabold text-cyan-300 uppercase">Create Custom Title</div>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Title Name (e.g. PK KING)"
            className="h-9 min-w-[160px] flex-1 rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
          />
          <input
            type="text"
            value={newImageUrl}
            onChange={(e) => setNewImageUrl(e.target.value)}
            placeholder="Image URL or Upload PNG"
            className="h-9 min-w-[200px] flex-1 rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
          />
          <label className="flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-3 text-xs font-bold text-cyan-200">
            <Upload className="h-3.5 w-3.5" />
            <span>Upload</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                  const url = await uploadImageAsset(file, { authToken, maxDim: 640 });
                  setNewImageUrl(url);
                  flash(true, 'Title badge uploaded.');
                } catch (err) {
                  flash(false, err instanceof Error ? err.message : 'Upload failed.');
                }
              }}
            />
          </label>
          <button
            type="button"
            onClick={async () => {
              if (!newName.trim()) return;
              const res = await apiFetch('/api/admin/titles', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: newName.trim(), imageUrl: newImageUrl.trim(), enabled: true }),
              });
              const d = (await res.json().catch(() => ({}))) as { ok?: boolean; titles?: CustomTitleCatalogItem[]; error?: string };
              if (res.ok && d.ok) {
                if (d.titles) setTitles(d.titles);
                setNewName('');
                setNewImageUrl('');
                flash(true, 'Custom title created.');
              } else {
                flash(false, d.error || 'Failed to create title.');
              }
            }}
            className="h-9 rounded-lg bg-amber-400 px-3.5 text-xs font-extrabold text-slate-950"
          >
            Create
          </button>
        </div>
      </div>

      {/* Assign Titles to User(s) */}
      <div className="space-y-3 rounded-2xl border border-white/10 bg-[#101424] p-4">
        <div className="text-xs font-extrabold text-amber-300 uppercase">Assign / Remove User Titles</div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            type="text"
            value={assignTargets}
            onChange={(e) => setAssignTargets(e.target.value)}
            placeholder="User ID(s) comma-separated"
            className="h-9 rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
          />
          <select
            value={assignDuration}
            onChange={(e) => setAssignDuration(e.target.value)}
            className="h-9 rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
          >
            <option value="permanent">Permanent</option>
            <option value="7d">7 Days</option>
            <option value="15d">15 Days</option>
            <option value="30d">30 Days</option>
          </select>
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={replaceExisting}
              onChange={(e) => setReplaceExisting(e.target.checked)}
            />
            <span>Replace Existing Titles</span>
          </label>
        </div>

        <div className="grid max-h-56 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-4">
          {titles.map((t) => {
            const picked = selectedTitleIds.includes(t.id);
            return (
              <div
                key={t.id}
                onClick={() =>
                  setSelectedTitleIds((prev) =>
                    prev.includes(t.id) ? prev.filter((x) => x !== t.id) : [...prev, t.id]
                  )
                }
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    setSelectedTitleIds((prev) =>
                      prev.includes(t.id) ? prev.filter((x) => x !== t.id) : [...prev, t.id]
                    );
                  }
                }}
                className={`flex cursor-pointer items-center justify-between gap-1.5 rounded-xl border p-2 transition ${
                  picked ? 'border-amber-400 bg-amber-500/20' : 'border-white/10 bg-black/30 hover:border-white/25'
                }`}
              >
                <div className="min-w-0">
                  {t.imageUrl && (
                    <img
                      src={resolveAssetUrl(t.imageUrl)}
                      alt={t.name}
                      className="mb-1 h-5 max-w-[110px] object-contain"
                    />
                  )}
                  <div className="truncate text-[10.5px] font-bold text-white">{t.name}</div>
                </div>
                {picked && <Check className="h-3.5 w-3.5 shrink-0 text-amber-300" />}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              const targets = assignTargets.split(',').map((s) => s.trim()).filter(Boolean);
              if (!targets.length || !selectedTitleIds.length) {
                flash(false, 'Enter at least one User ID and select at least one title.');
                return;
              }
              const res = await apiFetch('/api/admin/titles/assign', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  targetIdentifiers: targets,
                  titleIds: selectedTitleIds,
                  duration: assignDuration,
                  replaceExisting,
                }),
              });
              const d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; history?: Array<Record<string, unknown>> };
              if (res.ok && d.ok) {
                flash(true, 'Titles assigned successfully.');
                if (d.history) setHistory(d.history);
              } else {
                flash(false, d.error || 'Failed to assign titles.');
              }
            }}
            className="rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950"
          >
            Assign Selected ({selectedTitleIds.length})
          </button>
          <input
            type="text"
            value={removeUserId}
            onChange={(e) => setRemoveUserId(e.target.value)}
            placeholder="Revoke User ID"
            className="h-9 w-36 rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
          />
          <input
            type="text"
            value={removeTitleId}
            onChange={(e) => setRemoveTitleId(e.target.value)}
            placeholder="Title ID (blank = all)"
            className="h-9 w-36 rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
          />
          <button
            type="button"
            onClick={async () => {
              if (!removeUserId.trim()) return;
              const url = removeTitleId.trim()
                ? `/api/admin/users/${encodeURIComponent(removeUserId.trim())}/titles/${encodeURIComponent(removeTitleId.trim())}`
                : `/api/admin/users/${encodeURIComponent(removeUserId.trim())}/titles`;
              const res = await apiFetch(url, { method: 'DELETE' });
              if (res.ok) {
                flash(true, 'User title removed.');
                void loadTitles();
              } else {
                flash(false, 'Failed to remove user title.');
              }
            }}
            className="rounded-xl border border-rose-400/35 bg-rose-500/20 px-3 py-2 text-xs font-bold text-rose-200"
          >
            Remove Title
          </button>
        </div>
      </div>

      {history.length > 0 && (
        <div className="space-y-1.5 rounded-2xl border border-white/10 bg-[#101424] p-3.5">
          <div className="text-xs font-extrabold text-slate-300 uppercase">Recent Title Assignment History</div>
          <div className="max-h-44 space-y-1 overflow-y-auto text-[11px] text-slate-300">
            {history.slice(0, 30).map((row, idx) => (
              <div key={idx} className="rounded-lg border border-white/5 bg-black/30 px-2.5 py-1">
                <span className="font-bold text-amber-200">{String(row.action || 'assign')}</span> ·{' '}
                <span>{String(row.targetPublicId || row.targetUid || '')}</span> ·{' '}
                <span className="text-cyan-300">{String(row.titleName || row.titleId || '')}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 2. SUPER ADMIN GIFT SERVER PANEL
 * ========================================================================== */
export const AdminGiftServerPanel: React.FC<SuperPanelProps> = ({ flash }) => {
  const [config, setConfig] = useState<Partial<GiftServerConfig>>({
    globalEnabled: true,
    minCoinValue: 10000,
    bannerDurationMs: 6000,
    scrollSpeed: 'normal',
  });
  const [history, setHistory] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(false);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/admin/gift-server/config');
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        config?: GiftServerConfig;
        history?: Array<Record<string, unknown>>;
      };
      if (data.ok && data.config) setConfig(data.config);
      if (data.ok && Array.isArray(data.history)) setHistory(data.history);
    } catch {
      flash(false, 'Failed to load Gift Server config.');
    } finally {
      setLoading(false);
    }
  }, [flash]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-2xl border border-amber-400/25 bg-[#121629] p-3.5">
        <div>
          <h3 className="flex items-center gap-2 font-display text-base font-extrabold text-amber-300">
            <Gift className="h-4 w-4" />
            <span>Gift Server Broadcast Control</span>
          </h3>
          <p className="text-[11px] text-slate-400">
            Configure global server-wide big gift banner thresholds, duration, and audit logs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadConfig()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-slate-200"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="space-y-3 rounded-2xl border border-white/10 bg-[#101424] p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="flex items-center gap-2 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={config.globalEnabled !== false}
              onChange={(e) => setConfig((p) => ({ ...p, globalEnabled: e.target.checked }))}
            />
            <span>Server Gift Broadcast Enabled</span>
          </label>
          <label className="text-xs text-slate-300">
            <span className="block text-[10px] text-slate-400">Min Coins Threshold</span>
            <input
              type="number"
              min={100}
              value={config.minCoinValue ?? 10000}
              onChange={(e) => setConfig((p) => ({ ...p, minCoinValue: Number(e.target.value) || 10000 }))}
              className="h-9 w-full rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
            />
          </label>
          <label className="text-xs text-slate-300">
            <span className="block text-[10px] text-slate-400">Banner Duration (sec)</span>
            <input
              type="number"
              min={3}
              max={15}
              value={Math.round((config.bannerDurationMs ?? 6000) / 1000)}
              onChange={(e) => setConfig((p) => ({ ...p, bannerDurationMs: (Number(e.target.value) || 6) * 1000 }))}
              className="h-9 w-full rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
            />
          </label>
        </div>
        <button
          type="button"
          onClick={async () => {
            const res = await apiFetch('/api/admin/gift-server/config', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(config),
            });
            if (res.ok) {
              flash(true, 'Gift Server config saved.');
            } else {
              flash(false, 'Failed to save Gift Server config.');
            }
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950"
        >
          <Save className="h-3.5 w-3.5" />
          <span>Save Gift Server Settings</span>
        </button>
      </div>

      {history.length > 0 && (
        <div className="space-y-1.5 rounded-2xl border border-white/10 bg-[#101424] p-3.5">
          <div className="text-xs font-extrabold text-slate-300 uppercase">Recent Broadcasts ({history.length})</div>
          <div className="max-h-56 space-y-1 overflow-y-auto text-[11px] text-slate-300">
            {history.map((row, idx) => (
              <div key={idx} className="rounded-lg border border-white/5 bg-black/30 px-2.5 py-1.5">
                <span className="font-bold text-amber-200">{String(row.senderName || '')}</span> →{' '}
                <span className="font-bold text-cyan-200">{String(row.recipientName || '')}</span> ·{' '}
                <span>{String(row.giftName || '')}</span> ({formatCompactNumber(Number(row.totalCoins || 0))} coins)
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 3. SUPER ADMIN OG PACKET & COIN RAIN PANEL
 * ========================================================================== */
export const AdminOgPacketPanel: React.FC<SuperPanelProps> = ({ flash }) => {
  const [config, setConfig] = useState<Partial<OgPacketAdminConfig>>({
    enabled: true,
    rainDurationSec: 12,
    rainPacketCount: 24,
    rainMinCoinsPerDrop: 10,
    rainMaxCoinsPerDrop: 2500,
    rainSpeed: 'normal',
    rainAnimationAssetUrl: '',
  });
  const [packages, setPackages] = useState<OgPacketPackage[]>([]);
  const [logs, setLogs] = useState<Array<Record<string, unknown>>>([]);
  const [grantUid, setGrantUid] = useState('');
  const [grantPkgId, setGrantPkgId] = useState('');
  const [grantQty, setGrantQty] = useState(1);

  const loadAll = useCallback(async () => {
    try {
      const res = await apiFetch('/api/admin/og-packet/config');
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        config?: OgPacketAdminConfig;
        packages?: OgPacketPackage[];
        logs?: Array<Record<string, unknown>>;
      };
      if (data.ok) {
        if (data.config) setConfig(data.config);
        if (Array.isArray(data.packages)) {
          setPackages(data.packages);
          if (!grantPkgId && data.packages[0]?.id) setGrantPkgId(data.packages[0].id);
        }
        if (Array.isArray(data.logs)) setLogs(data.logs);
      }
    } catch {
      flash(false, 'Failed to load OG Packet management.');
    }
  }, [flash, grantPkgId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-2xl border border-amber-400/25 bg-[#101424] p-4">
        <div className="text-xs font-extrabold text-amber-300 uppercase">
          OG Packet &amp; Multi-Grab Coin Rain Settings
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <label className="text-xs text-slate-300">
            <span className="block text-[10px] text-slate-400">Rain Duration (5–30s)</span>
            <input
              type="number"
              min={5}
              max={30}
              value={config.rainDurationSec ?? 12}
              onChange={(e) => setConfig((p) => ({ ...p, rainDurationSec: Number(e.target.value) || 12 }))}
              className="h-9 w-full rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
            />
          </label>
          <label className="text-xs text-slate-300">
            <span className="block text-[10px] text-slate-400">Rain Packet Count (5–100)</span>
            <input
              type="number"
              min={5}
              max={100}
              value={config.rainPacketCount ?? 24}
              onChange={(e) => setConfig((p) => ({ ...p, rainPacketCount: Number(e.target.value) || 24 }))}
              className="h-9 w-full rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
            />
          </label>
          <label className="text-xs text-slate-300">
            <span className="block text-[10px] text-slate-400">Rain Speed</span>
            <select
              value={config.rainSpeed || 'normal'}
              onChange={(e) => setConfig((p) => ({ ...p, rainSpeed: e.target.value as 'slow' | 'normal' | 'fast' }))}
              className="h-9 w-full rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
            >
              <option value="slow">Slow</option>
              <option value="normal">Normal</option>
              <option value="fast">Fast</option>
            </select>
          </label>
          <label className="text-xs text-slate-300">
            <span className="block text-[10px] text-slate-400">Min Coins / Drop</span>
            <input
              type="number"
              min={1}
              value={config.rainMinCoinsPerDrop ?? 10}
              onChange={(e) => setConfig((p) => ({ ...p, rainMinCoinsPerDrop: Number(e.target.value) || 10 }))}
              className="h-9 w-full rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
            />
          </label>
          <label className="text-xs text-slate-300">
            <span className="block text-[10px] text-slate-400">Max Coins / Drop</span>
            <input
              type="number"
              min={1}
              value={config.rainMaxCoinsPerDrop ?? 2500}
              onChange={(e) => setConfig((p) => ({ ...p, rainMaxCoinsPerDrop: Number(e.target.value) || 2500 }))}
              className="h-9 w-full rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
            />
          </label>
          <label className="text-xs text-slate-300">
            <span className="block text-[10px] text-slate-400">Custom Rain Asset URL</span>
            <input
              type="text"
              value={config.rainAnimationAssetUrl || ''}
              onChange={(e) => setConfig((p) => ({ ...p, rainAnimationAssetUrl: e.target.value }))}
              placeholder="Optional GIF/PNG URL"
              className="h-9 w-full rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
            />
          </label>
        </div>
        <button
          type="button"
          onClick={async () => {
            const res = await apiFetch('/api/admin/og-packet/config', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(config),
            });
            if (res.ok) {
              flash(true, 'OG Packet Coin Rain configuration saved.');
            } else {
              flash(false, 'Failed to save OG Packet config.');
            }
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950"
        >
          <Save className="h-3.5 w-3.5" />
          <span>Save OG Packet Config</span>
        </button>
      </div>

      {/* Grant OG Packet to User */}
      <div className="space-y-2.5 rounded-2xl border border-white/10 bg-[#101424] p-4">
        <div className="text-xs font-extrabold text-cyan-300 uppercase">Grant OG Packet to User</div>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={grantUid}
            onChange={(e) => setGrantUid(e.target.value)}
            placeholder="User ID / Email"
            className="h-9 min-w-[160px] flex-1 rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
          />
          <select
            value={grantPkgId}
            onChange={(e) => setGrantPkgId(e.target.value)}
            className="h-9 rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
          >
            {packages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} ({formatCompactNumber(p.coinsAmount)} Coins)
              </option>
            ))}
          </select>
          <input
            type="number"
            min={1}
            max={50}
            value={grantQty}
            onChange={(e) => setGrantQty(Number(e.target.value) || 1)}
            className="h-9 w-20 rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
          />
          <button
            type="button"
            onClick={async () => {
              if (!grantUid.trim() || !grantPkgId) return;
              const res = await apiFetch('/api/admin/og-packet/grant', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ targetIdentifier: grantUid.trim(), packageId: grantPkgId, quantity: grantQty }),
              });
              if (res.ok) {
                flash(true, 'OG Packet granted.');
                setGrantUid('');
              } else {
                flash(false, 'Failed to grant OG Packet.');
              }
            }}
            className="h-9 rounded-lg bg-cyan-400 px-3.5 text-xs font-extrabold text-slate-950"
          >
            Grant
          </button>
        </div>
      </div>

      {logs.length > 0 && (
        <div className="space-y-1.5 rounded-2xl border border-white/10 bg-[#101424] p-3.5">
          <div className="text-xs font-extrabold text-slate-300 uppercase">OG Packet Audit Logs ({logs.length})</div>
          <div className="max-h-56 space-y-1 overflow-y-auto text-[11px] text-slate-300">
            {logs.slice(0, 40).map((row, idx) => (
              <div key={idx} className="rounded-lg border border-white/5 bg-black/30 px-2.5 py-1.5">
                <span className="font-bold text-amber-200">{String(row.packetId || '')}</span> ·{' '}
                <span>{String(row.senderName || '')}</span> ·{' '}
                <span className="text-emerald-300">{formatCompactNumber(Number(row.totalCoins || 0))} coins</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 4. SUPER ADMIN MASTER UPGRADE PANEL (ROOM LEVELS 1-30, BACKGROUNDS,
 *    ANIMATED SEATS, CUSTOM ROOM IDS, VIP UNLOCKS & 7-18 NOTIFY, LOGS)
 * ========================================================================== */
interface AdminMasterUpgradePanelProps {
  authToken?: string | null;
  onCatalogChanged?: () => void;
}

type MasterSubTab =
  | 'room-levels'
  | 'backgrounds'
  | 'animated-seats'
  | 'custom-room-ids'
  | 'vip-controls'
  | 'coin-rain'
  | 'logs';

interface RawAdminBackgroundRow {
  id: string;
  name: string;
  minRoomLevel: number;
  imageUrl?: string | null;
  isAnimated?: boolean;
  isBranded?: boolean;
  priceCoins?: number;
  validityDays?: number | null;
  isFreeRoomReward?: boolean;
  isPublished?: boolean;
}

interface RawAnimatedSeatRow {
  id: string;
  name: string;
  minRoomLevel: number;
  assetUrl?: string | null;
  ringColor?: string;
  glowStyle?: string;
  enabled: boolean;
}

interface ReservedRoomIdRow {
  roomCode: string;
  reason?: string | null;
}

interface VipLevelRow {
  level: number;
  roomEntryEffectId?: string | null;
  roomChatBubbleId?: string | null;
  privateChatBubbleId?: string | null;
}

export const AdminMasterUpgradePanel: React.FC<AdminMasterUpgradePanelProps> = ({
  authToken,
  onCatalogChanged,
}) => {
  const [subTab, setSubTab] = useState<MasterSubTab>('room-levels');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [roomLevels, setRoomLevels] = useState<RoomLevelConfig[]>([]);
  const [levelUpAnim, setLevelUpAnim] = useState({ enabled: true, durationMs: 5000, animationUrl: '' });
  const [backgrounds, setBackgrounds] = useState<RawAdminBackgroundRow[]>([]);
  const [bgForm, setBgForm] = useState({
    name: '',
    minRoomLevel: 1,
    priceCoins: 5000,
    validityDays: '',
    isFreeRoomReward: false,
    isAnimated: false,
    isBranded: false,
    isPublished: true,
    imageUrl: '',
  });
  const [animatedSeats, setAnimatedSeats] = useState<RawAnimatedSeatRow[]>([]);
  const [seatForm, setSeatForm] = useState({
    name: '',
    minRoomLevel: 20,
    ringColor: '#F59E0B',
    glowStyle: 'gold-aura',
    assetUrl: '',
  });
  const [reservedRoomIds, setReservedRoomIds] = useState<ReservedRoomIdRow[]>([]);
  const [newReservedCode, setNewReservedCode] = useState('');
  const [newReservedReason, setNewReservedReason] = useState('');
  const [resetRoomIdTarget, setResetRoomIdTarget] = useState('');
  const [resetRoomNewCode, setResetRoomNewCode] = useState('');
  const [vipUnlocks, setVipUnlocks] = useState<VipFeatureUnlockRule[]>([]);
  const [vipNotifyCfg, setVipNotifyCfg] = useState({
    enabled: true,
    minVipLevel: 7,
    maxVipLevel: 18,
    durationMs: 6500,
    animationAssetUrl: '',
  });
  const [vipLevels, setVipLevels] = useState<VipLevelRow[]>([]);
  const [ogConfig, setOgConfig] = useState<Partial<OgPacketAdminConfig>>({
    rainDurationSec: 12,
    rainPacketCount: 24,
    rainMinCoinsPerDrop: 10,
    rainMaxCoinsPerDrop: 2500,
    rainSpeed: 'normal',
    rainAnimationAssetUrl: '',
  });
  const [masterLogs, setMasterLogs] = useState<{
    vipBroadcasts: Array<Record<string, unknown>>;
    shopPurchases: Array<Record<string, unknown>>;
    adminLogs: Array<Record<string, unknown>>;
  }>({ vipBroadcasts: [], shopPurchases: [], adminLogs: [] });

  const flash = (kind: 'ok' | 'err', text: string) => {
    setStatusMsg({ kind, text });
    window.setTimeout(() => setStatusMsg((prev) => (prev?.text === text ? null : prev)), 4000);
  };

  const loadActiveTab = useCallback(async (tab: MasterSubTab) => {
    setLoading(true);
    try {
      if (tab === 'room-levels') {
        const res = await apiFetch('/api/admin/room-levels');
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          levels?: RoomLevelConfig[];
          levelUpAnim?: { enabled?: boolean; durationMs?: number; animationUrl?: string | null };
        };
        if (data.ok && Array.isArray(data.levels)) setRoomLevels(data.levels);
        if (data.levelUpAnim) {
          setLevelUpAnim({
            enabled: data.levelUpAnim.enabled !== false,
            durationMs: Number(data.levelUpAnim.durationMs || 5000),
            animationUrl: String(data.levelUpAnim.animationUrl || ''),
          });
        }
      } else if (tab === 'backgrounds') {
        const res = await apiFetch('/api/admin/backgrounds');
        const data = (await res.json().catch(() => ({}))) as { ok?: boolean; backgrounds?: RawAdminBackgroundRow[] };
        if (data.ok && Array.isArray(data.backgrounds)) setBackgrounds(data.backgrounds);
      } else if (tab === 'animated-seats') {
        const res = await apiFetch('/api/admin/animated-seats');
        const data = (await res.json().catch(() => ({}))) as { ok?: boolean; styles?: RawAnimatedSeatRow[] };
        if (data.ok && Array.isArray(data.styles)) setAnimatedSeats(data.styles);
      } else if (tab === 'custom-room-ids') {
        const res = await apiFetch('/api/admin/custom-room-ids/reserved');
        const data = (await res.json().catch(() => ({}))) as { ok?: boolean; items?: ReservedRoomIdRow[] };
        if (data.ok && Array.isArray(data.items)) setReservedRoomIds(data.items);
      } else if (tab === 'vip-controls') {
        const [uRes, nRes, lRes] = await Promise.all([
          apiFetch('/api/admin/vip/feature-unlocks'),
          apiFetch('/api/admin/vip/server-notification-config'),
          apiFetch('/api/admin/vip/levels'),
        ]);
        const [uData, nData, lData] = (await Promise.all([
          uRes.json().catch(() => ({})),
          nRes.json().catch(() => ({})),
          lRes.json().catch(() => ({})),
        ])) as [
          { ok?: boolean; rules?: VipFeatureUnlockRule[] },
          { ok?: boolean; config?: typeof vipNotifyCfg },
          { ok?: boolean; levels?: VipLevelRow[] },
        ];
        if (uData.ok && Array.isArray(uData.rules)) setVipUnlocks(uData.rules);
        if (nData.ok && nData.config) {
          setVipNotifyCfg({
            enabled: nData.config.enabled !== false,
            minVipLevel: Number(nData.config.minVipLevel ?? 7),
            maxVipLevel: Number(nData.config.maxVipLevel ?? 18),
            durationMs: Number(nData.config.durationMs ?? 6500),
            animationAssetUrl: String(nData.config.animationAssetUrl || ''),
          });
        }
        if (lData.ok && Array.isArray(lData.levels)) setVipLevels(lData.levels);
      } else if (tab === 'coin-rain') {
        const res = await apiFetch('/api/admin/og-packet/config');
        const data = (await res.json().catch(() => ({}))) as { ok?: boolean; config?: OgPacketAdminConfig };
        if (data.ok && data.config) setOgConfig(data.config);
      } else if (tab === 'logs') {
        const res = await apiFetch('/api/admin/master-logs?limit=60');
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          vipBroadcasts?: Array<Record<string, unknown>>;
          shopPurchases?: Array<Record<string, unknown>>;
          adminLogs?: Array<Record<string, unknown>>;
        };
        if (data.ok) {
          setMasterLogs({
            vipBroadcasts: data.vipBroadcasts ?? [],
            shopPurchases: data.shopPurchases ?? [],
            adminLogs: data.adminLogs ?? [],
          });
        }
      }
    } catch {
      flash('err', 'Failed to load Master Upgrade panel data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadActiveTab(subTab);
  }, [subTab, loadActiveTab]);

  const handleUploadAsset = async (file: File, onDone: (url: string) => void) => {
    try {
      const url = await uploadImageAsset(file, {
        authToken,
        maxDim: 1440,
        quality: 0.85,
        maxCompressedBytes: file.type === 'image/gif' ? 3_500_000 : 900_000,
      });
      onDone(url);
      flash('ok', 'Asset uploaded.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Asset upload failed.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/30 bg-[#121629] p-3.5">
        <div>
          <h3 className="flex items-center gap-2 font-display text-base font-extrabold text-amber-300">
            <Crown className="h-4 w-4" />
            <span>Master Upgrade Super Admin Controls</span>
          </h3>
          <p className="text-[11px] text-slate-400">
            Room Levels 1–30, Curated &amp; Shop Backgrounds, Animated Seats, Custom Room IDs, VIP Unlocks, Coin Rain &amp; Logs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadActiveTab(subTab)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-white/10"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {statusMsg && (
        <div
          className={`rounded-xl border px-3.5 py-2 text-xs font-bold ${
            statusMsg.kind === 'ok'
              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
              : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: 'room-levels', label: 'Room Levels 1–30', icon: Layers },
            { id: 'backgrounds', label: 'Room Backgrounds', icon: ImageIcon },
            { id: 'animated-seats', label: 'Animated Seats', icon: Sparkles },
            { id: 'custom-room-ids', label: 'Custom Room IDs', icon: KeyRound },
            { id: 'vip-controls', label: 'VIP Unlocks & 7–18', icon: Shield },
            { id: 'coin-rain', label: 'Coin Rain Config', icon: Flame },
            { id: 'logs', label: 'Master Logs', icon: ListChecks },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
              subTab === id
                ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                : 'border-white/10 bg-[#101424] text-slate-300 hover:border-white/25'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {subTab === 'room-levels' && (
        <div className="space-y-4">
          <div className="space-y-3 rounded-2xl border border-white/10 bg-[#101424] p-4">
            <div className="text-xs font-extrabold text-amber-300 uppercase">Room Level-Up Celebration Overlay (4–6s)</div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="flex items-center gap-2 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={levelUpAnim.enabled}
                  onChange={(e) => setLevelUpAnim((p) => ({ ...p, enabled: e.target.checked }))}
                />
                <span>Enable Level-Up Overlay</span>
              </label>
              <label className="text-xs text-slate-300">
                <span className="mb-1 block text-[10px] text-slate-400">Duration (ms, 4000–6000)</span>
                <input
                  type="number"
                  min={4000}
                  max={6000}
                  value={levelUpAnim.durationMs}
                  onChange={(e) => setLevelUpAnim((p) => ({ ...p, durationMs: Number(e.target.value) || 5000 }))}
                  className="h-9 w-full rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
                />
              </label>
              <div className="text-xs text-slate-300">
                <span className="mb-1 block text-[10px] text-slate-400">Animation Asset URL / Upload</span>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={levelUpAnim.animationUrl}
                    onChange={(e) => setLevelUpAnim((p) => ({ ...p, animationUrl: e.target.value }))}
                    placeholder="https://... or upload"
                    className="h-9 min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-2 text-xs text-white"
                  />
                  <label className="flex h-9 cursor-pointer items-center rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-2.5 text-[11px] font-bold text-cyan-200">
                    <Upload className="h-3.5 w-3.5" />
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) void handleUploadAsset(f, (url) => setLevelUpAnim((p) => ({ ...p, animationUrl: url })));
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                const res = await apiFetch('/api/admin/room-level-up-animation', {
                  method: 'PUT',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(levelUpAnim),
                });
                const d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
                if (res.ok && d.ok) {
                  flash('ok', 'Room Level-Up animation saved.');
                  onCatalogChanged?.();
                } else {
                  flash('err', d.error || 'Failed to save animation.');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Save Level-Up Animation</span>
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#101424]">
            <table className="w-full text-left font-mono-tabular text-[11px]">
              <thead className="bg-black/40 text-slate-400">
                <tr>
                  <th className="px-2.5 py-2">Lv</th>
                  <th className="px-2.5 py-2">Required EXP</th>
                  <th className="px-2.5 py-2">Seats</th>
                  <th className="px-2.5 py-2">Admin</th>
                  <th className="px-2.5 py-2">BG</th>
                  <th className="px-2.5 py-2">Co-Own</th>
                  <th className="px-2.5 py-2">Tier</th>
                  <th className="px-2.5 py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-slate-200">
                {roomLevels.map((row) => (
                  <tr key={row.level}>
                    <td className="px-2.5 py-1.5 font-bold text-amber-300">Lv.{row.level}</td>
                    <td className="px-2.5 py-1.5">
                      <input
                        type="number"
                        value={row.requiredExp}
                        onChange={(e) =>
                          setRoomLevels((prev) =>
                            prev.map((r) => (r.level === row.level ? { ...r, requiredExp: Number(e.target.value) || 0 } : r))
                          )
                        }
                        className="h-7 w-28 rounded border border-white/15 bg-black/40 px-1.5 text-[11px]"
                      />
                      <span className="ml-1 text-[10px] text-slate-400">({formatCompactNumber(row.requiredExp)})</span>
                    </td>
                    <td className="px-2.5 py-1.5">
                      <input
                        type="number"
                        value={row.seats}
                        onChange={(e) =>
                          setRoomLevels((prev) =>
                            prev.map((r) => (r.level === row.level ? { ...r, seats: Number(e.target.value) || 10 } : r))
                          )
                        }
                        className="h-7 w-14 rounded border border-white/15 bg-black/40 px-1.5 text-[11px]"
                      />
                    </td>
                    <td className="px-2.5 py-1.5">
                      <input
                        type="number"
                        value={row.adminSlots}
                        onChange={(e) =>
                          setRoomLevels((prev) =>
                            prev.map((r) => (r.level === row.level ? { ...r, adminSlots: Number(e.target.value) || 2 } : r))
                          )
                        }
                        className="h-7 w-14 rounded border border-white/15 bg-black/40 px-1.5 text-[11px]"
                      />
                    </td>
                    <td className="px-2.5 py-1.5">
                      <input
                        type="number"
                        value={row.bgSlots ?? (row as unknown as { bgCount?: number }).bgCount ?? 2}
                        onChange={(e) =>
                          setRoomLevels((prev) =>
                            prev.map((r) => (r.level === row.level ? { ...r, bgSlots: Number(e.target.value) || 2 } : r))
                          )
                        }
                        className="h-7 w-14 rounded border border-white/15 bg-black/40 px-1.5 text-[11px]"
                      />
                    </td>
                    <td className="px-2.5 py-1.5">
                      <input
                        type="number"
                        value={row.coOwnerSlots}
                        onChange={(e) =>
                          setRoomLevels((prev) =>
                            prev.map((r) => (r.level === row.level ? { ...r, coOwnerSlots: Number(e.target.value) || 0 } : r))
                          )
                        }
                        className="h-7 w-14 rounded border border-white/15 bg-black/40 px-1.5 text-[11px]"
                      />
                    </td>
                    <td className="px-2.5 py-1.5">T{row.tier}</td>
                    <td className="px-2.5 py-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await apiFetch(`/api/admin/room-levels/${row.level}`, {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              requiredExp: row.requiredExp,
                              seats: row.seats,
                              adminSlots: row.adminSlots,
                              bgCount: row.bgSlots ?? (row as unknown as { bgCount?: number }).bgCount ?? 2,
                              coOwnerSlots: row.coOwnerSlots,
                              tier: row.tier,
                            }),
                          });
                          const d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
                          if (res.ok && d.ok) {
                            flash('ok', `Saved Room Level ${row.level}.`);
                            onCatalogChanged?.();
                          } else {
                            flash('err', d.error || 'Update failed.');
                          }
                        }}
                        className="rounded-lg bg-cyan-500/20 px-2.5 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/35"
                      >
                        Save
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'backgrounds' && (
        <div className="space-y-4">
          <div className="space-y-3 rounded-2xl border border-white/10 bg-[#101424] p-4">
            <div className="text-xs font-extrabold text-amber-300 uppercase">Add / Publish Room Background (Shop or Level Reward)</div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                type="text"
                value={bgForm.name}
                onChange={(e) => setBgForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Background Name"
                className="h-9 rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
              />
              <input
                type="number"
                min={1}
                max={30}
                value={bgForm.minRoomLevel}
                onChange={(e) => setBgForm((p) => ({ ...p, minRoomLevel: Number(e.target.value) || 1 }))}
                placeholder="Min Room Level"
                className="h-9 rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
              />
              <input
                type="number"
                min={0}
                value={bgForm.priceCoins}
                onChange={(e) => setBgForm((p) => ({ ...p, priceCoins: Number(e.target.value) || 0 }))}
                placeholder="Price (Coins)"
                className="h-9 rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
              />
              <input
                type="number"
                min={1}
                value={bgForm.validityDays}
                onChange={(e) => setBgForm((p) => ({ ...p, validityDays: e.target.value }))}
                placeholder="Validity Days (blank = Permanent)"
                className="h-9 rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
              />
              <div className="flex gap-1.5 sm:col-span-2">
                <input
                  type="text"
                  value={bgForm.imageUrl}
                  onChange={(e) => setBgForm((p) => ({ ...p, imageUrl: e.target.value }))}
                  placeholder="Image / GIF URL or Upload"
                  className="h-9 min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
                />
                <label className="flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-3 text-xs font-bold text-cyan-200">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) {
                        void handleUploadAsset(f, (url) =>
                          setBgForm((p) => ({ ...p, imageUrl: url, isAnimated: f.type === 'image/gif' || p.isAnimated }))
                        );
                      }
                    }}
                  />
                </label>
              </div>
            </div>
            <div className="flex flex-wrap gap-4 text-xs text-slate-300">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={bgForm.isFreeRoomReward}
                  onChange={(e) => setBgForm((p) => ({ ...p, isFreeRoomReward: e.target.checked }))}
                />
                <span>Free Level Reward</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={bgForm.isAnimated}
                  onChange={(e) => setBgForm((p) => ({ ...p, isAnimated: e.target.checked }))}
                />
                <span>Animated</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={bgForm.isBranded}
                  onChange={(e) => setBgForm((p) => ({ ...p, isBranded: e.target.checked }))}
                />
                <span>OG VELOCITY Watermark</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={bgForm.isPublished}
                  onChange={(e) => setBgForm((p) => ({ ...p, isPublished: e.target.checked }))}
                />
                <span>Published</span>
              </label>
            </div>
            <button
              type="button"
              onClick={async () => {
                if (!bgForm.name.trim()) {
                  flash('err', 'Enter a background name.');
                  return;
                }
                const res = await apiFetch('/api/admin/backgrounds', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    name: bgForm.name.trim(),
                    minRoomLevel: bgForm.minRoomLevel,
                    priceCoins: bgForm.isFreeRoomReward ? 0 : bgForm.priceCoins,
                    validityDays: bgForm.validityDays ? Number(bgForm.validityDays) : null,
                    isFreeRoomReward: bgForm.isFreeRoomReward,
                    isAnimated: bgForm.isAnimated,
                    isBranded: bgForm.isBranded,
                    isPublished: bgForm.isPublished,
                    imageUrl: bgForm.imageUrl.trim() || null,
                  }),
                });
                const d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
                if (res.ok && d.ok) {
                  flash('ok', 'Room background saved.');
                  setBgForm((p) => ({ ...p, name: '', imageUrl: '' }));
                  void loadActiveTab('backgrounds');
                  onCatalogChanged?.();
                } else {
                  flash('err', d.error || 'Failed to save background.');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Save Background</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {backgrounds.map((bg) => (
              <div
                key={bg.id}
                className="flex items-center justify-between gap-2.5 rounded-xl border border-white/10 bg-[#101424] p-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-white/15 bg-black/50">
                    {bg.imageUrl ? (
                      <img src={resolveAssetUrl(bg.imageUrl)} alt={bg.name} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[10px] text-slate-500">BG</div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-white">{bg.name}</div>
                    <div className="text-[10px] text-slate-400">
                      Lv.{bg.minRoomLevel} · {bg.isFreeRoomReward ? 'Free Reward' : `${formatCompactNumber(bg.priceCoins || 0)} Coins`}
                      {bg.isBranded ? ' · Branded' : ''}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await apiFetch(`/api/admin/backgrounds/${encodeURIComponent(bg.id)}`, { method: 'DELETE' });
                    if (res.ok) {
                      flash('ok', `Deleted ${bg.name}.`);
                      void loadActiveTab('backgrounds');
                      onCatalogChanged?.();
                    }
                  }}
                  className="rounded-lg border border-rose-400/30 bg-rose-500/15 p-1.5 text-rose-200 hover:bg-rose-500/30"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'animated-seats' && (
        <div className="space-y-4">
          <div className="space-y-3 rounded-2xl border border-white/10 bg-[#101424] p-4">
            <div className="text-xs font-extrabold text-amber-300 uppercase">Add Animated Seat Style (Lv.20+)</div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
              <input
                type="text"
                value={seatForm.name}
                onChange={(e) => setSeatForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Style Name"
                className="h-9 rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
              />
              <input
                type="number"
                min={20}
                max={30}
                value={seatForm.minRoomLevel}
                onChange={(e) => setSeatForm((p) => ({ ...p, minRoomLevel: Number(e.target.value) || 20 }))}
                className="h-9 rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
              />
              <input
                type="color"
                value={seatForm.ringColor}
                onChange={(e) => setSeatForm((p) => ({ ...p, ringColor: e.target.value }))}
                className="h-9 w-full rounded-lg border border-white/15 bg-black/40 p-1"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!seatForm.name.trim()) return;
                  const res = await apiFetch('/api/admin/animated-seats', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(seatForm),
                  });
                  if (res.ok) {
                    flash('ok', 'Animated seat style saved.');
                    setSeatForm((p) => ({ ...p, name: '' }));
                    void loadActiveTab('animated-seats');
                    onCatalogChanged?.();
                  }
                }}
                className="h-9 rounded-lg bg-amber-400 px-3 text-xs font-extrabold text-slate-950"
              >
                Add Seat Style
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {animatedSeats.map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded-xl border border-white/10 bg-[#101424] p-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-7 w-7 rounded-full animate-pulse"
                    style={{
                      border: `2px solid ${s.ringColor || '#F59E0B'}`,
                      boxShadow: `0 0 10px ${s.ringColor || '#F59E0B'}88`,
                    }}
                  />
                  <div>
                    <div className="text-xs font-bold text-white">{s.name}</div>
                    <div className="text-[10px] text-slate-400">
                      Lv.{s.minRoomLevel}+ · {s.glowStyle || 'gold-aura'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await apiFetch(`/api/admin/animated-seats/${encodeURIComponent(s.id)}`, { method: 'DELETE' });
                    if (res.ok) {
                      flash('ok', `Deleted ${s.name}.`);
                      void loadActiveTab('animated-seats');
                      onCatalogChanged?.();
                    }
                  }}
                  className="rounded-lg border border-rose-400/30 bg-rose-500/15 p-1.5 text-rose-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'custom-room-ids' && (
        <div className="space-y-4">
          <div className="space-y-2.5 rounded-2xl border border-white/10 bg-[#101424] p-4">
            <div className="text-xs font-extrabold text-amber-300 uppercase">Reserve / Block Custom Room IDs</div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newReservedCode}
                onChange={(e) => setNewReservedCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder="Room Code (e.g. OFFICIAL)"
                className="h-9 flex-1 rounded-lg border border-white/15 bg-black/40 px-2.5 font-mono-tabular text-xs text-white"
              />
              <input
                type="text"
                value={newReservedReason}
                onChange={(e) => setNewReservedReason(e.target.value)}
                placeholder="Reason (optional)"
                className="h-9 flex-1 rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!newReservedCode.trim()) return;
                  const res = await apiFetch('/api/admin/custom-room-ids/reserved', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ roomCode: newReservedCode.trim(), reason: newReservedReason.trim() }),
                  });
                  const d = (await res.json().catch(() => ({}))) as { ok?: boolean; items?: ReservedRoomIdRow[]; error?: string };
                  if (res.ok && d.ok) {
                    setReservedRoomIds(d.items ?? []);
                    setNewReservedCode('');
                    setNewReservedReason('');
                    flash('ok', 'Reserved room ID added.');
                  } else {
                    flash('err', d.error || 'Failed to reserve.');
                  }
                }}
                className="h-9 rounded-lg bg-amber-400 px-3 text-xs font-extrabold text-slate-950"
              >
                Reserve
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {reservedRoomIds.map((item) => (
                <span
                  key={item.roomCode}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/35 px-2.5 py-1 font-mono-tabular text-xs text-amber-200"
                >
                  <span>{item.roomCode}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiFetch(
                        `/api/admin/custom-room-ids/reserved/${encodeURIComponent(item.roomCode)}`,
                        { method: 'DELETE' }
                      );
                      const d = (await res.json().catch(() => ({}))) as { ok?: boolean; items?: ReservedRoomIdRow[] };
                      if (res.ok && d.ok) setReservedRoomIds(d.items ?? []);
                    }}
                    className="text-rose-300 hover:text-rose-200"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 rounded-2xl border border-white/10 bg-[#101424] p-4">
            <div className="text-xs font-extrabold text-cyan-300 uppercase">Override / Reset Any Room's Code</div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={resetRoomIdTarget}
                onChange={(e) => setResetRoomIdTarget(e.target.value)}
                placeholder="Internal Room ID (UUID)"
                className="h-9 flex-1 rounded-lg border border-white/15 bg-black/40 px-2.5 font-mono-tabular text-xs text-white"
              />
              <input
                type="text"
                value={resetRoomNewCode}
                onChange={(e) => setResetRoomNewCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder="New Code (blank = random)"
                className="h-9 w-44 rounded-lg border border-white/15 bg-black/40 px-2.5 font-mono-tabular text-xs text-white"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!resetRoomIdTarget.trim()) return;
                  const res = await apiFetch(
                    `/api/admin/custom-room-ids/${encodeURIComponent(resetRoomIdTarget.trim())}/reset`,
                    {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ roomCode: resetRoomNewCode.trim() || undefined }),
                    }
                  );
                  const d = (await res.json().catch(() => ({}))) as { ok?: boolean; roomCode?: string; error?: string };
                  if (res.ok && d.ok) {
                    flash('ok', `Room code updated to ${d.roomCode}.`);
                  } else {
                    flash('err', d.error || 'Failed to update room code.');
                  }
                }}
                className="h-9 rounded-lg bg-cyan-400 px-3 text-xs font-extrabold text-slate-950"
              >
                Reset Code
              </button>
            </div>
          </div>
        </div>
      )}

      {subTab === 'vip-controls' && (
        <div className="space-y-4">
          <div className="space-y-3 rounded-2xl border border-white/10 bg-[#101424] p-4">
            <div className="text-xs font-extrabold text-amber-300 uppercase">VIP 7–18 Global Server Notification Broadcast</div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
              <label className="flex items-center gap-2 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={vipNotifyCfg.enabled}
                  onChange={(e) => setVipNotifyCfg((p) => ({ ...p, enabled: e.target.checked }))}
                />
                <span>Enabled</span>
              </label>
              <label className="text-xs text-slate-300">
                <span className="block text-[10px] text-slate-400">Min VIP</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={vipNotifyCfg.minVipLevel}
                  onChange={(e) => setVipNotifyCfg((p) => ({ ...p, minVipLevel: Number(e.target.value) || 7 }))}
                  className="h-9 w-full rounded-lg border border-white/15 bg-black/40 px-2 text-xs text-white"
                />
              </label>
              <label className="text-xs text-slate-300">
                <span className="block text-[10px] text-slate-400">Max VIP</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={vipNotifyCfg.maxVipLevel}
                  onChange={(e) => setVipNotifyCfg((p) => ({ ...p, maxVipLevel: Number(e.target.value) || 18 }))}
                  className="h-9 w-full rounded-lg border border-white/15 bg-black/40 px-2 text-xs text-white"
                />
              </label>
              <label className="text-xs text-slate-300">
                <span className="block text-[10px] text-slate-400">Duration (ms)</span>
                <input
                  type="number"
                  min={3000}
                  max={12000}
                  value={vipNotifyCfg.durationMs}
                  onChange={(e) => setVipNotifyCfg((p) => ({ ...p, durationMs: Number(e.target.value) || 6500 }))}
                  className="h-9 w-full rounded-lg border border-white/15 bg-black/40 px-2 text-xs text-white"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={async () => {
                const res = await apiFetch('/api/admin/vip/server-notification-config', {
                  method: 'PUT',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(vipNotifyCfg),
                });
                if (res.ok) {
                  flash('ok', 'VIP Server Notification config saved.');
                  onCatalogChanged?.();
                } else {
                  flash('err', 'Failed to save VIP notification config.');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Save Broadcast Config</span>
            </button>
          </div>

          <div className="space-y-2.5 rounded-2xl border border-white/10 bg-[#101424] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-cyan-300 uppercase">8 VIP Exclusive Feature Unlocks</span>
              <button
                type="button"
                onClick={async () => {
                  const res = await apiFetch('/api/admin/vip/feature-unlocks', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ rules: vipUnlocks }),
                  });
                  if (res.ok) {
                    flash('ok', 'VIP Feature Unlocks saved.');
                    onCatalogChanged?.();
                  } else {
                    flash('err', 'Failed to save VIP Feature Unlocks.');
                  }
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-extrabold text-slate-950"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Save All Unlocks</span>
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {vipUnlocks.map((rule) => (
                <div
                  key={rule.key}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-bold text-white">{rule.label}</div>
                    <div className="text-[10px] text-slate-400">{rule.key}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={rule.minVipLevel}
                      onChange={(e) =>
                        setVipUnlocks((prev) =>
                          prev.map((r) => (r.key === rule.key ? { ...r, minVipLevel: Number(e.target.value) || 1 } : r))
                        )
                      }
                      className="h-8 w-14 rounded-lg border border-white/15 bg-black/50 px-2 font-mono-tabular text-xs text-amber-200"
                    />
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      onChange={(e) =>
                        setVipUnlocks((prev) =>
                          prev.map((r) => (r.key === rule.key ? { ...r, enabled: e.target.checked } : r))
                        )
                      }
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {vipLevels.length > 0 && (
            <div className="space-y-2 rounded-2xl border border-white/10 bg-[#101424] p-4">
              <div className="text-xs font-extrabold text-purple-300 uppercase">
                Per-VIP Entry Effect &amp; Room / Private Chat Bubbles
              </div>
              <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                {vipLevels.map((vl) => (
                  <div
                    key={vl.level}
                    className="grid grid-cols-1 items-center gap-1.5 rounded-lg border border-white/10 bg-black/30 p-2 sm:grid-cols-[70px_1fr_1fr_1fr_64px]"
                  >
                    <span className="font-mono-tabular text-xs font-extrabold text-amber-300">VIP {vl.level}</span>
                    <input
                      type="text"
                      value={vl.roomEntryEffectId || ''}
                      onChange={(e) =>
                        setVipLevels((prev) =>
                          prev.map((x) => (x.level === vl.level ? { ...x, roomEntryEffectId: e.target.value } : x))
                        )
                      }
                      placeholder="Entry Effect Item ID"
                      className="h-8 rounded border border-white/15 bg-black/40 px-2 text-[11px] text-white"
                    />
                    <input
                      type="text"
                      value={vl.roomChatBubbleId || ''}
                      onChange={(e) =>
                        setVipLevels((prev) =>
                          prev.map((x) => (x.level === vl.level ? { ...x, roomChatBubbleId: e.target.value } : x))
                        )
                      }
                      placeholder="Room Bubble Item ID"
                      className="h-8 rounded border border-white/15 bg-black/40 px-2 text-[11px] text-white"
                    />
                    <input
                      type="text"
                      value={vl.privateChatBubbleId || ''}
                      onChange={(e) =>
                        setVipLevels((prev) =>
                          prev.map((x) => (x.level === vl.level ? { ...x, privateChatBubbleId: e.target.value } : x))
                        )
                      }
                      placeholder="Private Bubble Item ID"
                      className="h-8 rounded border border-white/15 bg-black/40 px-2 text-[11px] text-white"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiFetch(`/api/admin/vip/levels/${vl.level}`, {
                          method: 'PUT',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            roomEntryEffectId: vl.roomEntryEffectId || null,
                            roomChatBubbleId: vl.roomChatBubbleId || null,
                            privateChatBubbleId: vl.privateChatBubbleId || null,
                          }),
                        });
                        if (res.ok) {
                          flash('ok', `Saved VIP ${vl.level} cosmetics.`);
                          onCatalogChanged?.();
                        } else {
                          flash('err', `Failed to save VIP ${vl.level}.`);
                        }
                      }}
                      className="h-8 rounded bg-purple-500/30 text-[11px] font-bold text-purple-100 hover:bg-purple-500/45"
                    >
                      Save
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'coin-rain' && (
        <div className="space-y-3 rounded-2xl border border-white/10 bg-[#101424] p-4">
          <div className="text-xs font-extrabold text-amber-300 uppercase">OG Packet Multi-Grab Coin Rain Settings</div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="text-xs text-slate-300">
              <span className="block text-[10px] text-slate-400">Rain Duration (5–30 sec)</span>
              <input
                type="number"
                min={5}
                max={30}
                value={ogConfig.rainDurationSec ?? 12}
                onChange={(e) => setOgConfig((p) => ({ ...p, rainDurationSec: Number(e.target.value) || 12 }))}
                className="h-9 w-full rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
              />
            </label>
            <label className="text-xs text-slate-300">
              <span className="block text-[10px] text-slate-400">Rain Packet Count (5–100)</span>
              <input
                type="number"
                min={5}
                max={100}
                value={ogConfig.rainPacketCount ?? 24}
                onChange={(e) => setOgConfig((p) => ({ ...p, rainPacketCount: Number(e.target.value) || 24 }))}
                className="h-9 w-full rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
              />
            </label>
            <label className="text-xs text-slate-300">
              <span className="block text-[10px] text-slate-400">Fall Speed</span>
              <select
                value={ogConfig.rainSpeed || 'normal'}
                onChange={(e) => setOgConfig((p) => ({ ...p, rainSpeed: e.target.value as 'slow' | 'normal' | 'fast' }))}
                className="h-9 w-full rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
              >
                <option value="slow">Slow</option>
                <option value="normal">Normal</option>
                <option value="fast">Fast</option>
              </select>
            </label>
            <label className="text-xs text-slate-300">
              <span className="block text-[10px] text-slate-400">Min Coins / Drop</span>
              <input
                type="number"
                min={1}
                value={ogConfig.rainMinCoinsPerDrop ?? 10}
                onChange={(e) => setOgConfig((p) => ({ ...p, rainMinCoinsPerDrop: Number(e.target.value) || 10 }))}
                className="h-9 w-full rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
              />
            </label>
            <label className="text-xs text-slate-300">
              <span className="block text-[10px] text-slate-400">Max Coins / Drop</span>
              <input
                type="number"
                min={1}
                value={ogConfig.rainMaxCoinsPerDrop ?? 2500}
                onChange={(e) => setOgConfig((p) => ({ ...p, rainMaxCoinsPerDrop: Number(e.target.value) || 2500 }))}
                className="h-9 w-full rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
              />
            </label>
            <label className="text-xs text-slate-300">
              <span className="block text-[10px] text-slate-400">Custom Rain Animation Asset URL</span>
              <input
                type="text"
                value={ogConfig.rainAnimationAssetUrl || ''}
                onChange={(e) => setOgConfig((p) => ({ ...p, rainAnimationAssetUrl: e.target.value }))}
                placeholder="Optional GIF/WebP URL"
                className="h-9 w-full rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={async () => {
              const res = await apiFetch('/api/admin/og-packet/config', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(ogConfig),
              });
              const d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
              if (res.ok && d.ok) {
                flash('ok', 'OG Packet Coin Rain configuration saved.');
              } else {
                flash('err', d.error || 'Failed to save Coin Rain config.');
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save Coin Rain Config</span>
          </button>
        </div>
      )}

      {subTab === 'logs' && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div className="space-y-2 rounded-2xl border border-white/10 bg-[#101424] p-3.5">
            <div className="text-xs font-extrabold text-amber-300 uppercase">
              VIP 7–18 Broadcast Logs ({masterLogs.vipBroadcasts.length})
            </div>
            <div className="max-h-64 space-y-1.5 overflow-y-auto text-[11px]">
              {masterLogs.vipBroadcasts.length === 0 ? (
                <div className="text-slate-400">No VIP 7–18 upgrade broadcasts yet.</div>
              ) : (
                masterLogs.vipBroadcasts.map((row, idx) => (
                  <div key={idx} className="rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-slate-200">
                    <span className="font-bold text-amber-200">{String(row.userName || row.userUid)}</span> reached{' '}
                    <span className="font-extrabold text-yellow-300">VIP {String(row.newVipLevel)}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="space-y-2 rounded-2xl border border-white/10 bg-[#101424] p-3.5">
            <div className="text-xs font-extrabold text-cyan-300 uppercase">
              Recent Shop &amp; Admin Audit Logs ({masterLogs.shopPurchases.length + masterLogs.adminLogs.length})
            </div>
            <div className="max-h-64 space-y-1.5 overflow-y-auto text-[11px]">
              {masterLogs.shopPurchases.map((tx, idx) => (
                <div key={`tx-${idx}`} className="rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-slate-200">
                  <span className="font-semibold text-cyan-200">{String(tx.title || tx.kind || 'Purchase')}</span> ·{' '}
                  <span className="font-mono-tabular text-amber-300">{String(tx.amount ?? 0)} coins</span>
                </div>
              ))}
              {masterLogs.adminLogs.slice(0, 20).map((al, idx) => (
                <div key={`al-${idx}`} className="rounded-lg border border-white/10 bg-black/25 px-2.5 py-1.5 text-slate-300">
                  <span className="font-bold text-purple-300">{String(al.action || 'admin_action')}</span> ·{' '}
                  <span>{String(al.targetId || '')}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
