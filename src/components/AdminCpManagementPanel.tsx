import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Crown,
  Gem,
  Heart,
  Loader2,
  Radar,
  RefreshCw,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { formatCompactNumber } from '../utils/numberFormat';

interface CpFindConfig {
  enabled: boolean;
  minGuardCharm: number;
  proposalExpiryHours: number;
}

interface SoulRealmLevelCfg {
  level: number;
  title: string;
  islandStageName: string;
  islandAssetUrl?: string | null;
  requiredExp: number;
  unlockSummary: string;
  rewardKey: string;
  rewardTitle: string;
  rewardCoins: number;
  rewardCharm: number;
}

interface PlayTogetherActivityCfg {
  id: string;
  title: string;
  description: string;
  rewardExp: number;
  dailyLimit: number;
  minLevel: number;
  enabled: boolean;
}

interface SoulRealmUnlockableCfg {
  id: string;
  kind: 'theme' | 'pet' | 'decor';
  name: string;
  description: string;
  requiredLevel: number;
  accentHex: string;
}

interface CpSoulRealmConfig {
  dailyCheckinExp: number;
  giftCoinsPerExp: number;
  giftExpEnabled: boolean;
  momentPostExp: number;
  waterTreeEnabled: boolean;
  waterTreeMinLevel: number;
  waterTreeExp: number;
  waterTreeCooldownHours: number;
  petFeedEnabled: boolean;
  petFeedMinLevel: number;
  petFeedExp: number;
  petFeedCostCoins: number;
  petFeedDailyLimit: number;
  playTogetherActivities: PlayTogetherActivityCfg[];
  levels: SoulRealmLevelCfg[];
  unlockables: SoulRealmUnlockableCfg[];
}

interface AdminSoulRealmAuditData {
  claims: Array<{
    id: number;
    relationshipId: string;
    rewardKey: string;
    levelRequired: number;
    claimedByPublicId: string;
    claimedByName: string;
    claimedAt: string;
  }>;
  activities: Array<{
    id: number;
    relationshipId: string;
    actorPublicId: string;
    actorName: string;
    activityType: string;
    activityKey: string;
    expAwarded: number;
    coinCost: number;
    createdAt: string;
  }>;
}

interface AdminRingItem {
  id: string;
  name: string;
  description: string;
  priceCoins: number;
  ringNumber: number;
  imageUrl: string | null;
  rarity: string;
  active: boolean;
}

interface AdminCpOverview {
  cpFindConfig: CpFindConfig;
  soulRealmConfig: CpSoulRealmConfig;
  stats: {
    activeCouples: number;
    endedCouples: number;
    pendingProposals: number;
    acceptedProposals: number;
    rejectedProposals: number;
    expiredProposals: number;
    cancelledProposals: number;
    totalRewardsClaimed: number;
    totalRingPackages: number;
    activeRingPackages: number;
  };
  rings: AdminRingItem[];
}

interface AdminProposalRow {
  id: string;
  status: string;
  fromPublicId: string;
  fromName: string;
  toPublicId: string;
  toName: string;
  ringName: string;
  ringNumber: number;
  note: string;
  giftName: string | null;
  giftReserved: boolean;
  pairGuardCharm: number;
  createdAt: string;
  respondedAt: string | null;
}

interface AdminRelationshipRow {
  id: string;
  status: string;
  userAPublicId: string;
  userAName: string;
  userBPublicId: string;
  userBName: string;
  ringName: string;
  ringNumber: number;
  cpCharm: number;
  soulRealmExp: number;
  soulRealmLevel: number;
  islandTheme: string;
  checkinStreak: number;
  startedAt: string;
  endedAt: string | null;
}

interface AdminAuditLogRow {
  id: number;
  actorUid: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

type CpAdminSection = 'cp_find' | 'rings' | 'proposals' | 'relationships' | 'soul_realm' | 'audit';

interface AdminCpManagementPanelProps {
  authToken?: string | null;
  onChanged?: () => void;
}

export const AdminCpManagementPanel: React.FC<AdminCpManagementPanelProps> = ({
  authToken,
  onChanged,
}) => {
  const [section, setSection] = useState<CpAdminSection>('cp_find');
  const [overview, setOverview] = useState<AdminCpOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Editable CP Find Config
  const [findEnabled, setFindEnabled] = useState(true);
  const [minGuardCharm, setMinGuardCharm] = useState(1000);
  const [proposalExpiryHours, setProposalExpiryHours] = useState(168);
  const [savingFind, setSavingFind] = useState(false);

  // Ring edit state
  const [ringEdits, setRingEdits] = useState<Record<string, { name: string; priceCoins: number; active: boolean }>>({});
  const [savingRingId, setSavingRingId] = useState<string | null>(null);

  // Proposals state
  const [proposalFilter, setProposalFilter] = useState<string>('all');
  const [proposals, setProposals] = useState<AdminProposalRow[]>([]);
  const [proposalsLoading, setProposalsLoading] = useState(false);

  // Relationships state
  const [relFilter, setRelFilter] = useState<string>('active');
  const [relationships, setRelationships] = useState<AdminRelationshipRow[]>([]);
  const [relLoading, setRelLoading] = useState(false);
  const [interveneBusyId, setInterveneBusyId] = useState<string | null>(null);
  const [expDeltaByRel, setExpDeltaByRel] = useState<Record<string, string>>({});

  // Soul-Realm Config state
  const [srConfig, setSrConfig] = useState<CpSoulRealmConfig | null>(null);
  const [savingSr, setSavingSr] = useState(false);

  // Audit logs & Soul-Realm claims/activity audit state
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRow[]>([]);
  const [srAudit, setSrAudit] = useState<AdminSoulRealmAuditData | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);

  const headers = useMemo<Record<string, string>>(() => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (authToken) h.Authorization = `Bearer ${authToken}`;
    return h;
  }, [authToken]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/admin/cp/overview', { headers, credentials: 'include' });
      const data = (await resp.json()) as AdminCpOverview & { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) throw new Error(data.error || 'Failed to load CP Management overview.');
      setOverview(data);
      setFindEnabled(data.cpFindConfig.enabled);
      setMinGuardCharm(data.cpFindConfig.minGuardCharm);
      setProposalExpiryHours(data.cpFindConfig.proposalExpiryHours);
      setSrConfig(data.soulRealmConfig);
      const nextRingEdits: Record<string, { name: string; priceCoins: number; active: boolean }> = {};
      for (const r of data.rings) {
        nextRingEdits[r.id] = { name: r.name, priceCoins: r.priceCoins, active: r.active };
      }
      setRingEdits(nextRingEdits);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load CP Management.');
    } finally {
      setLoading(false);
    }
  }, [headers]);

  const loadProposals = useCallback(async () => {
    setProposalsLoading(true);
    try {
      const resp = await fetch(`/api/admin/cp/proposals?status=${encodeURIComponent(proposalFilter)}`, {
        headers,
        credentials: 'include',
      });
      const data = (await resp.json()) as { ok?: boolean; proposals?: AdminProposalRow[] };
      if (resp.ok && data.ok) setProposals(data.proposals ?? []);
    } finally {
      setProposalsLoading(false);
    }
  }, [headers, proposalFilter]);

  const loadRelationships = useCallback(async () => {
    setRelLoading(true);
    try {
      const resp = await fetch(`/api/admin/cp/relationships?status=${encodeURIComponent(relFilter)}`, {
        headers,
        credentials: 'include',
      });
      const data = (await resp.json()) as { ok?: boolean; relationships?: AdminRelationshipRow[] };
      if (resp.ok && data.ok) setRelationships(data.relationships ?? []);
    } finally {
      setRelLoading(false);
    }
  }, [headers, relFilter]);

  const loadAuditLogs = useCallback(async () => {
    setAuditLoading(true);
    try {
      const [logsResp, srResp] = await Promise.all([
        fetch('/api/admin/cp/audit-logs', { headers, credentials: 'include' }),
        fetch('/api/admin/cp/soul-realm-audit', { headers, credentials: 'include' }),
      ]);
      const logsData = (await logsResp.json()) as { ok?: boolean; logs?: AdminAuditLogRow[] };
      const srData = (await srResp.json()) as AdminSoulRealmAuditData & { ok?: boolean };
      if (logsResp.ok && logsData.ok) setAuditLogs(logsData.logs ?? []);
      if (srResp.ok && srData.ok) {
        setSrAudit({ claims: srData.claims ?? [], activities: srData.activities ?? [] });
      }
    } finally {
      setAuditLoading(false);
    }
  }, [headers]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (section === 'proposals') void loadProposals();
    else if (section === 'relationships') void loadRelationships();
    else if (section === 'audit') void loadAuditLogs();
  }, [section, loadProposals, loadRelationships, loadAuditLogs]);

  const handleSaveFindConfig = async () => {
    setSavingFind(true);
    setNotice(null);
    setError(null);
    try {
      const resp = await fetch('/api/admin/cp/find-config', {
        method: 'PUT',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          enabled: findEnabled,
          minGuardCharm: Number(minGuardCharm),
          proposalExpiryHours: Number(proposalExpiryHours),
        }),
      });
      const data = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) throw new Error(data.error || 'Failed to save CP Find config.');
      setNotice('CP Find configuration saved and logged.');
      void loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSavingFind(false);
    }
  };

  const handleSaveRing = async (ringId: string) => {
    const edit = ringEdits[ringId];
    if (!edit) return;
    setSavingRingId(ringId);
    setNotice(null);
    setError(null);
    try {
      const resp = await fetch(`/api/admin/cp/rings/${encodeURIComponent(ringId)}`, {
        method: 'PATCH',
        headers,
        credentials: 'include',
        body: JSON.stringify(edit),
      });
      const data = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) throw new Error(data.error || 'Failed to update ring package.');
      setNotice(`Updated ring package "${edit.name}".`);
      onChanged?.();
      void loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update ring.');
    } finally {
      setSavingRingId(null);
    }
  };

  const handleIntervene = async (
    relationshipId: string,
    action: 'adjust_exp' | 'end_relationship'
  ) => {
    setInterveneBusyId(relationshipId);
    setNotice(null);
    setError(null);
    try {
      const body: Record<string, unknown> = {
        action,
        reason:
          action === 'end_relationship'
            ? 'Manual admin intervention from CP Management'
            : 'Admin Soul-Realm EXP adjustment',
      };
      if (action === 'adjust_exp') {
        const delta = Number(expDeltaByRel[relationshipId] || 0);
        if (!Number.isFinite(delta) || delta === 0) {
          throw new Error('Enter a non-zero EXP amount (e.g. 500 or -200).');
        }
        body.expDelta = delta;
      }
      const resp = await fetch(`/api/admin/cp/relationships/${encodeURIComponent(relationshipId)}/intervene`, {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify(body),
      });
      const data = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) throw new Error(data.error || 'Intervention failed.');
      setNotice(
        action === 'end_relationship'
          ? 'CP Relationship ended & audited.'
          : 'Soul-Realm EXP adjusted & synced live to both partners.'
      );
      setExpDeltaByRel((prev) => ({ ...prev, [relationshipId]: '' }));
      void loadRelationships();
      void loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Intervention failed.');
    } finally {
      setInterveneBusyId(null);
    }
  };

  const handleSaveSoulRealmConfig = async () => {
    if (!srConfig) return;
    setSavingSr(true);
    setNotice(null);
    setError(null);
    try {
      const resp = await fetch('/api/admin/cp/soul-realm-config', {
        method: 'PUT',
        headers,
        credentials: 'include',
        body: JSON.stringify(srConfig),
      });
      const data = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) throw new Error(data.error || 'Failed to save Soul-Realm config.');
      setNotice('CP Soul-Realm Level 1–10 configuration saved.');
      void loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSavingSr(false);
    }
  };

  if (loading && !overview) {
    return (
      <div className="flex items-center justify-center py-16 text-slate-300">
        <Loader2 className="h-6 w-6 animate-spin text-pink-400" />
        <span className="ml-2 text-xs">Loading CP Management…</span>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-white">
      {/* Header & KPI Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-pink-400/25 bg-slate-900/80 p-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-black">
            <Heart className="h-5 w-5 text-pink-400" />
            CP Management · Find &amp; Soul-Realm
          </h2>
          <p className="text-xs text-slate-400">
            Control Soul-Resonance Radar rules, Ring Shop packages, proposals, active couples, Level 1–10 Soul-Realm rewards, and audit logs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold hover:bg-white/10"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {overview && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-2xl border border-pink-400/25 bg-slate-900/70 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-400">Active Couples</p>
            <p className="mt-1 text-xl font-black text-pink-300">{overview.stats.activeCouples}</p>
          </div>
          <div className="rounded-2xl border border-amber-400/25 bg-slate-900/70 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-400">Pending Proposals</p>
            <p className="mt-1 text-xl font-black text-amber-300">{overview.stats.pendingProposals}</p>
          </div>
          <div className="rounded-2xl border border-emerald-400/25 bg-slate-900/70 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-400">Rewards Claimed</p>
            <p className="mt-1 text-xl font-black text-emerald-300">{overview.stats.totalRewardsClaimed}</p>
          </div>
          <div className="rounded-2xl border border-cyan-400/25 bg-slate-900/70 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-400">Active Rings</p>
            <p className="mt-1 text-xl font-black text-cyan-300">
              {overview.stats.activeRingPackages}/{overview.stats.totalRingPackages}
            </p>
          </div>
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-950/50 px-3.5 py-2.5 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-400/35 bg-rose-950/50 px-3.5 py-2.5 text-xs text-rose-200">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Sub-Section Switcher */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'cp_find', label: 'A. CP Find', icon: Radar },
            { id: 'rings', label: 'B. Ring Shop', icon: Gem },
            { id: 'proposals', label: 'C. Proposals', icon: ClipboardList },
            { id: 'relationships', label: 'D. Couples', icon: Heart },
            { id: 'soul_realm', label: 'E. Soul-Realm', icon: Sparkles },
            { id: 'audit', label: 'F. Audit Logs', icon: Crown },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                active
                  ? 'bg-gradient-to-r from-pink-500 to-fuchsia-600 text-white shadow'
                  : 'border border-white/10 bg-slate-900/70 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* SECTION A: CP FIND CONFIG */}
      {section === 'cp_find' && (
        <div className="space-y-4 rounded-2xl border border-white/10 bg-slate-900/75 p-4">
          <h3 className="text-sm font-black text-pink-200">A. CP Find &amp; Soul-Resonance Radar Settings</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/60 p-3">
              <div>
                <p className="text-xs font-bold">Enable CP Find</p>
                <p className="text-[10px] text-slate-400">Allow users to scan radar &amp; send proposals</p>
              </div>
              <input
                type="checkbox"
                checked={findEnabled}
                onChange={(e) => setFindEnabled(e.target.checked)}
                className="h-5 w-5 accent-pink-500"
              />
            </label>
            <label className="block rounded-xl border border-white/10 bg-slate-950/60 p-3">
              <span className="text-xs font-bold">Min Mutual Guard Charm</span>
              <input
                type="number"
                min={0}
                value={minGuardCharm}
                onChange={(e) => setMinGuardCharm(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-1.5 text-sm font-mono text-white"
              />
            </label>
            <label className="block rounded-xl border border-white/10 bg-slate-950/60 p-3">
              <span className="text-xs font-bold">Proposal Expiry (Hours)</span>
              <input
                type="number"
                min={1}
                max={720}
                value={proposalExpiryHours}
                onChange={(e) => setProposalExpiryHours(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-1.5 text-sm font-mono text-white"
              />
            </label>
          </div>
          <button
            type="button"
            disabled={savingFind}
            onClick={() => void handleSaveFindConfig()}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-pink-500 to-fuchsia-600 px-4 py-2.5 text-xs font-black text-white shadow hover:brightness-110 disabled:opacity-50"
          >
            {savingFind ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>Save CP Find Settings</span>
          </button>
        </div>
      )}

      {/* SECTION B: RING MANAGEMENT */}
      {section === 'rings' && overview && (
        <div className="space-y-3 rounded-2xl border border-white/10 bg-slate-900/75 p-4">
          <h3 className="text-sm font-black text-amber-200">B. Ring Shop Packages ({overview.rings.length})</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {overview.rings.map((ring) => {
              const edit = ringEdits[ring.id] ?? { name: ring.name, priceCoins: ring.priceCoins, active: ring.active };
              return (
                <div
                  key={ring.id}
                  className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-slate-950/70 p-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-900">
                      {ring.imageUrl ? (
                        <img src={ring.imageUrl} alt={ring.name} className="h-10 w-10 object-contain" />
                      ) : (
                        <Gem className="h-6 w-6 text-pink-300" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <input
                        type="text"
                        value={edit.name}
                        onChange={(e) =>
                          setRingEdits((prev) => ({
                            ...prev,
                            [ring.id]: { ...edit, name: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1 text-xs font-bold text-white"
                      />
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          value={edit.priceCoins}
                          onChange={(e) =>
                            setRingEdits((prev) => ({
                              ...prev,
                              [ring.id]: { ...edit, priceCoins: Number(e.target.value) },
                            }))
                          }
                          className="w-32 rounded-lg border border-white/15 bg-slate-900 px-2 py-1 text-xs font-mono text-amber-300"
                        />
                        <label className="flex items-center gap-1 text-[11px] text-slate-300">
                          <input
                            type="checkbox"
                            checked={edit.active}
                            onChange={(e) =>
                              setRingEdits((prev) => ({
                                ...prev,
                                [ring.id]: { ...edit, active: e.target.checked },
                              }))
                            }
                            className="accent-emerald-500"
                          />
                          Active
                        </label>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={savingRingId === ring.id}
                      onClick={() => void handleSaveRing(ring.id)}
                      className="rounded-xl bg-cyan-500 px-3 py-2 text-xs font-black text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                    >
                      {savingRingId === ring.id ? '…' : 'Save'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION C: PROPOSAL MANAGEMENT */}
      {section === 'proposals' && (
        <div className="space-y-3 rounded-2xl border border-white/10 bg-slate-900/75 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black text-cyan-200">C. CP Proposals History</h3>
            <div className="flex flex-wrap gap-1.5">
              {['all', 'pending', 'accepted', 'rejected', 'expired', 'cancelled'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setProposalFilter(st)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize ${
                    proposalFilter === st
                      ? 'bg-pink-500 text-white'
                      : 'border border-white/10 bg-slate-950 text-slate-300'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {proposalsLoading ? (
            <div className="py-8 text-center text-xs text-slate-400">Loading proposals…</div>
          ) : proposals.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">No proposals found for this filter.</div>
          ) : (
            <div className="space-y-2">
              {proposals.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-white/10 bg-slate-950/70 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-white">
                      {p.fromName} <span className="text-slate-400">({p.fromPublicId})</span> →{' '}
                      {p.toName} <span className="text-slate-400">({p.toPublicId})</span>
                    </p>
                    <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[10px] font-black uppercase">
                      {p.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-amber-300">
                    Ring: {p.ringName} · Guard Charm: {p.pairGuardCharm.toLocaleString()}
                    {p.giftName ? ` · Gift: ${p.giftName}${p.giftReserved ? ' (Reserved)' : ''}` : ''}
                  </p>
                  {p.note && <p className="mt-1 italic text-pink-100/90">“{p.note}”</p>}
                  <p className="mt-1 text-[10px] text-slate-500">
                    ID: {p.id} · Sent {new Date(p.createdAt).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SECTION D: CP RELATIONSHIP MANAGEMENT */}
      {section === 'relationships' && (
        <div className="space-y-3 rounded-2xl border border-white/10 bg-slate-900/75 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black text-pink-200">D. CP Relationships &amp; Manual Intervention</h3>
            <div className="flex gap-1.5">
              {['active', 'ended', 'all'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setRelFilter(st)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize ${
                    relFilter === st
                      ? 'bg-pink-500 text-white'
                      : 'border border-white/10 bg-slate-950 text-slate-300'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {relLoading ? (
            <div className="py-8 text-center text-xs text-slate-400">Loading couples…</div>
          ) : relationships.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">No CP relationships found.</div>
          ) : (
            <div className="space-y-2.5">
              {relationships.map((rel) => (
                <div
                  key={rel.id}
                  className="rounded-2xl border border-white/10 bg-slate-950/70 p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-black text-white">
                      {rel.userAName} ({rel.userAPublicId}) ❤️ {rel.userBName} ({rel.userBPublicId})
                    </p>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                        rel.status === 'active'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-600/30 text-slate-300'
                      }`}
                    >
                      {rel.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-300">
                    Ring: <strong className="text-amber-300">{rel.ringName}</strong> · Soul-Realm{' '}
                    <strong className="text-pink-300">Lv.{rel.soulRealmLevel}</strong> ({formatCompactNumber(rel.soulRealmExp)} EXP) · Charm: {formatCompactNumber(rel.cpCharm)}
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-500">
                    Started {new Date(rel.startedAt).toLocaleString()}
                    {rel.endedAt ? ` · Ended ${new Date(rel.endedAt).toLocaleString()}` : ''}
                  </p>

                  {rel.status === 'active' && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-2.5">
                      <input
                        type="number"
                        placeholder="± EXP (e.g. 500)"
                        value={expDeltaByRel[rel.id] ?? ''}
                        onChange={(e) =>
                          setExpDeltaByRel((prev) => ({ ...prev, [rel.id]: e.target.value }))
                        }
                        className="w-36 rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                      />
                      <button
                        type="button"
                        disabled={interveneBusyId === rel.id}
                        onClick={() => void handleIntervene(rel.id, 'adjust_exp')}
                        className="rounded-lg bg-cyan-500 px-3 py-1.5 text-[11px] font-black text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                      >
                        Apply EXP
                      </button>
                      <button
                        type="button"
                        disabled={interveneBusyId === rel.id}
                        onClick={() => void handleIntervene(rel.id, 'end_relationship')}
                        className="ml-auto inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/15 px-3 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Force End CP
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SECTION E: SOUL-REALM LEVEL 1-10 MANAGEMENT */}
      {section === 'soul_realm' && srConfig && (
        <div className="space-y-5 rounded-2xl border border-white/10 bg-slate-900/75 p-4">
          <h3 className="text-sm font-black text-purple-200">
            E. Soul-Realm Progression, Island Rules &amp; Level 1–10 Config
          </h3>

          {/* Core EXP Rules */}
          <div className="grid gap-3 sm:grid-cols-4">
            <label className="block rounded-xl border border-white/10 bg-slate-950/60 p-3">
              <span className="text-[11px] font-bold text-slate-300">Daily Check-In EXP</span>
              <input
                type="number"
                value={srConfig.dailyCheckinExp}
                onChange={(e) =>
                  setSrConfig({ ...srConfig, dailyCheckinExp: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1.5 text-sm font-mono text-white"
              />
            </label>
            <label className="block rounded-xl border border-white/10 bg-slate-950/60 p-3">
              <span className="text-[11px] font-bold text-slate-300">Gift Coins per 1 EXP</span>
              <input
                type="number"
                value={srConfig.giftCoinsPerExp}
                onChange={(e) =>
                  setSrConfig({ ...srConfig, giftCoinsPerExp: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1.5 text-sm font-mono text-white"
              />
            </label>
            <label className="block rounded-xl border border-white/10 bg-slate-950/60 p-3">
              <span className="text-[11px] font-bold text-slate-300">Moment Post EXP</span>
              <input
                type="number"
                value={srConfig.momentPostExp}
                onChange={(e) =>
                  setSrConfig({ ...srConfig, momentPostExp: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1.5 text-sm font-mono text-white"
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/60 p-3">
              <div>
                <p className="text-xs font-bold">Gift Soul EXP</p>
                <p className="text-[10px] text-slate-400">Award EXP on partner gifts</p>
              </div>
              <input
                type="checkbox"
                checked={srConfig.giftExpEnabled}
                onChange={(e) => setSrConfig({ ...srConfig, giftExpEnabled: e.target.checked })}
                className="h-5 w-5 accent-pink-500"
              />
            </label>
          </div>

          {/* Love Tree & Pet Rules */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 rounded-2xl border border-cyan-400/20 bg-slate-950/60 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-cyan-200">Love Tree Watering</span>
                <label className="flex items-center gap-1.5 text-[11px]">
                  <input
                    type="checkbox"
                    checked={srConfig.waterTreeEnabled}
                    onChange={(e) => setSrConfig({ ...srConfig, waterTreeEnabled: e.target.checked })}
                    className="accent-cyan-400"
                  />
                  Enabled
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label className="text-[10px] text-slate-300">
                  Min Lv
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={srConfig.waterTreeMinLevel}
                    onChange={(e) =>
                      setSrConfig({ ...srConfig, waterTreeMinLevel: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-lg border border-white/15 bg-slate-900 px-2 py-1 font-mono text-xs text-white"
                  />
                </label>
                <label className="text-[10px] text-slate-300">
                  EXP Gain
                  <input
                    type="number"
                    value={srConfig.waterTreeExp}
                    onChange={(e) =>
                      setSrConfig({ ...srConfig, waterTreeExp: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-lg border border-white/15 bg-slate-900 px-2 py-1 font-mono text-xs text-white"
                  />
                </label>
                <label className="text-[10px] text-slate-300">
                  Cooldown (h)
                  <input
                    type="number"
                    min={1}
                    max={72}
                    value={srConfig.waterTreeCooldownHours}
                    onChange={(e) =>
                      setSrConfig({ ...srConfig, waterTreeCooldownHours: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-lg border border-white/15 bg-slate-900 px-2 py-1 font-mono text-xs text-white"
                  />
                </label>
              </div>
            </div>

            <div className="space-y-2 rounded-2xl border border-amber-400/20 bg-slate-950/60 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-amber-200">Companion Pet Feeding</span>
                <label className="flex items-center gap-1.5 text-[11px]">
                  <input
                    type="checkbox"
                    checked={srConfig.petFeedEnabled}
                    onChange={(e) => setSrConfig({ ...srConfig, petFeedEnabled: e.target.checked })}
                    className="accent-amber-400"
                  />
                  Enabled
                </label>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <label className="text-[10px] text-slate-300">
                  Min Lv
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={srConfig.petFeedMinLevel}
                    onChange={(e) =>
                      setSrConfig({ ...srConfig, petFeedMinLevel: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-lg border border-white/15 bg-slate-900 px-2 py-1 font-mono text-xs text-white"
                  />
                </label>
                <label className="text-[10px] text-slate-300">
                  EXP Gain
                  <input
                    type="number"
                    value={srConfig.petFeedExp}
                    onChange={(e) =>
                      setSrConfig({ ...srConfig, petFeedExp: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-lg border border-white/15 bg-slate-900 px-2 py-1 font-mono text-xs text-white"
                  />
                </label>
                <label className="text-[10px] text-slate-300">
                  Coins Cost
                  <input
                    type="number"
                    min={0}
                    value={srConfig.petFeedCostCoins}
                    onChange={(e) =>
                      setSrConfig({ ...srConfig, petFeedCostCoins: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-lg border border-white/15 bg-slate-900 px-2 py-1 font-mono text-xs text-white"
                  />
                </label>
                <label className="text-[10px] text-slate-300">
                  Daily Max
                  <input
                    type="number"
                    min={1}
                    value={srConfig.petFeedDailyLimit}
                    onChange={(e) =>
                      setSrConfig({ ...srConfig, petFeedDailyLimit: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-lg border border-white/15 bg-slate-900 px-2 py-1 font-mono text-xs text-white"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Play Together Activities */}
          {Array.isArray(srConfig.playTogetherActivities) && srConfig.playTogetherActivities.length > 0 && (
            <div className="space-y-2 rounded-2xl border border-violet-400/20 bg-slate-950/60 p-3.5">
              <h4 className="text-xs font-black text-violet-200">Play Together Co-op Activities</h4>
              {srConfig.playTogetherActivities.map((act, idx) => (
                <div
                  key={act.id}
                  className="grid grid-cols-1 gap-2 rounded-xl border border-white/10 bg-slate-900/70 p-2.5 sm:grid-cols-5 sm:items-center"
                >
                  <input
                    type="text"
                    value={act.title}
                    onChange={(e) => {
                      const next = [...srConfig.playTogetherActivities];
                      next[idx] = { ...act, title: e.target.value };
                      setSrConfig({ ...srConfig, playTogetherActivities: next });
                    }}
                    className="rounded-lg border border-white/15 bg-slate-950 px-2 py-1 text-xs text-white sm:col-span-2"
                  />
                  <input
                    type="number"
                    value={act.rewardExp}
                    onChange={(e) => {
                      const next = [...srConfig.playTogetherActivities];
                      next[idx] = { ...act, rewardExp: Number(e.target.value) };
                      setSrConfig({ ...srConfig, playTogetherActivities: next });
                    }}
                    className="rounded-lg border border-white/15 bg-slate-950 px-2 py-1 font-mono text-xs text-emerald-300"
                    placeholder="EXP"
                  />
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={act.minLevel}
                    onChange={(e) => {
                      const next = [...srConfig.playTogetherActivities];
                      next[idx] = { ...act, minLevel: Number(e.target.value) };
                      setSrConfig({ ...srConfig, playTogetherActivities: next });
                    }}
                    className="rounded-lg border border-white/15 bg-slate-950 px-2 py-1 font-mono text-xs text-cyan-300"
                    placeholder="Min Lv"
                  />
                  <label className="flex items-center justify-between text-xs text-slate-300">
                    <span>Limit: {act.dailyLimit}/d</span>
                    <input
                      type="checkbox"
                      checked={act.enabled}
                      onChange={(e) => {
                        const next = [...srConfig.playTogetherActivities];
                        next[idx] = { ...act, enabled: e.target.checked };
                        setSrConfig({ ...srConfig, playTogetherActivities: next });
                      }}
                      className="accent-pink-500"
                    />
                  </label>
                </div>
              ))}
            </div>
          )}

          {/* Level 1-10 Table */}
          <div className="space-y-2">
            <h4 className="text-xs font-black text-pink-200">Island Evolution Levels 1–10</h4>
            {srConfig.levels.map((lvl, idx) => (
              <div
                key={lvl.level}
                className="space-y-2 rounded-xl border border-white/10 bg-slate-950/70 p-3"
              >
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-5 sm:items-center">
                  <div className="text-xs font-black text-pink-300">Lv.{lvl.level}</div>
                  <input
                    type="text"
                    value={lvl.islandStageName}
                    onChange={(e) => {
                      const next = [...srConfig.levels];
                      next[idx] = { ...lvl, islandStageName: e.target.value };
                      setSrConfig({ ...srConfig, levels: next });
                    }}
                    className="rounded-lg border border-white/15 bg-slate-900 px-2 py-1 text-xs text-white"
                    placeholder="Stage Name"
                  />
                  <input
                    type="number"
                    disabled={idx === 0}
                    value={lvl.requiredExp}
                    onChange={(e) => {
                      const next = [...srConfig.levels];
                      next[idx] = { ...lvl, requiredExp: Number(e.target.value) };
                      setSrConfig({ ...srConfig, levels: next });
                    }}
                    className="rounded-lg border border-white/15 bg-slate-900 px-2 py-1 font-mono text-xs text-cyan-300 disabled:opacity-50"
                    placeholder="Required EXP"
                  />
                  <input
                    type="number"
                    value={lvl.rewardCharm}
                    onChange={(e) => {
                      const next = [...srConfig.levels];
                      next[idx] = { ...lvl, rewardCharm: Number(e.target.value) };
                      setSrConfig({ ...srConfig, levels: next });
                    }}
                    className="rounded-lg border border-white/15 bg-slate-900 px-2 py-1 font-mono text-xs text-pink-200"
                    placeholder="Charm Reward"
                  />
                  <input
                    type="number"
                    value={lvl.rewardCoins}
                    onChange={(e) => {
                      const next = [...srConfig.levels];
                      next[idx] = { ...lvl, rewardCoins: Number(e.target.value) };
                      setSrConfig({ ...srConfig, levels: next });
                    }}
                    className="rounded-lg border border-white/15 bg-slate-900 px-2 py-1 font-mono text-xs text-amber-300"
                    placeholder="Coin Reward"
                  />
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={lvl.unlockSummary}
                    onChange={(e) => {
                      const next = [...srConfig.levels];
                      next[idx] = { ...lvl, unlockSummary: e.target.value };
                      setSrConfig({ ...srConfig, levels: next });
                    }}
                    className="rounded-lg border border-white/10 bg-slate-900/70 px-2 py-1 text-[11px] text-slate-300"
                    placeholder="Unlock Summary"
                  />
                  <input
                    type="text"
                    value={lvl.islandAssetUrl ?? ''}
                    onChange={(e) => {
                      const next = [...srConfig.levels];
                      next[idx] = { ...lvl, islandAssetUrl: e.target.value || null };
                      setSrConfig({ ...srConfig, levels: next });
                    }}
                    className="rounded-lg border border-white/10 bg-slate-900/70 px-2 py-1 text-[11px] text-slate-300"
                    placeholder="Optional 3D / Artwork Asset URL"
                  />
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            disabled={savingSr}
            onClick={() => void handleSaveSoulRealmConfig()}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-500 to-pink-600 px-4 py-2.5 text-xs font-black text-white shadow hover:brightness-110 disabled:opacity-50"
          >
            {savingSr ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>Save Soul-Realm Config</span>
          </button>
        </div>
      )}

      {/* SECTION F: AUDIT LOGS & SOUL-REALM CLAIMS/ACTIVITY AUDIT */}
      {section === 'audit' && (
        <div className="space-y-4 rounded-2xl border border-white/10 bg-slate-900/75 p-4">
          <h3 className="text-sm font-black text-amber-200">
            F. CP Audit Logs, Soul-Realm Reward Claims &amp; Activities
          </h3>
          {auditLoading ? (
            <div className="py-8 text-center text-xs text-slate-400">Loading audit logs…</div>
          ) : (
            <>
              {srAudit && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2 rounded-xl border border-white/10 bg-slate-950/60 p-3">
                    <h4 className="text-xs font-black text-emerald-300">
                      Recent Reward Claims ({srAudit.claims.length})
                    </h4>
                    {srAudit.claims.length === 0 ? (
                      <p className="text-[11px] text-slate-500">No rewards claimed yet.</p>
                    ) : (
                      <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                        {srAudit.claims.map((c) => (
                          <div key={c.id} className="rounded-lg border border-white/5 bg-slate-900/70 p-2 text-[11px]">
                            <p className="font-bold text-white">
                              {c.claimedByName} ({c.claimedByPublicId}) claimed Lv.{c.levelRequired}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {c.rewardKey} · {new Date(c.claimedAt).toLocaleString()}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 rounded-xl border border-white/10 bg-slate-950/60 p-3">
                    <h4 className="text-xs font-black text-cyan-300">
                      Recent Island Activities ({srAudit.activities.length})
                    </h4>
                    {srAudit.activities.length === 0 ? (
                      <p className="text-[11px] text-slate-500">No Love Tree / Pet / Play activities yet.</p>
                    ) : (
                      <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                        {srAudit.activities.map((a) => (
                          <div key={a.id} className="rounded-lg border border-white/5 bg-slate-900/70 p-2 text-[11px]">
                            <p className="font-bold text-white">
                              {a.actorName} · {a.activityType.replace(/_/g, ' ')} (+{a.expAwarded} EXP)
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {a.activityKey} · {new Date(a.createdAt).toLocaleString()}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <h4 className="text-xs font-black text-amber-200">Admin Intervention Logs</h4>
                {auditLogs.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    No CP admin audit actions recorded yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {auditLogs.map((log) => (
                      <div key={log.id} className="rounded-xl border border-white/10 bg-slate-950/70 p-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-cyan-300">{log.action}</span>
                          <span className="text-[10px] text-slate-500">
                            {new Date(log.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-300">
                          Actor: {log.actorUid} ({log.actorRole}) · Target: {log.targetType}/{log.targetId}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
