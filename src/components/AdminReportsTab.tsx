import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { resolveAssetUrl } from '../utils/assetUrl';

interface AdminReportRow {
  id: number;
  targetType: string;
  targetId: string;
  targetUid: string | null;
  targetName: string;
  targetPhotoUrl: string | null;
  targetAccountStatus: string | null;
  reporterPublicId: string;
  reporterName: string;
  reason: string;
  description: string;
  evidenceUrls: string[];
  history: Array<{ status?: string; note?: string; actor?: string; at?: string }>;
  status: 'pending' | 'under_review' | 'resolved' | 'rejected' | string;
  resolutionNote: string;
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

interface AdminReportsTabProps {
  authToken?: string | null;
  onNotify?: (msg: string) => void;
}

const STATUS_BADGE: Record<string, string> = {
  pending: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  under_review: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200',
  resolved: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
  rejected: 'border-rose-400/40 bg-rose-500/15 text-rose-200',
};

const BAN_DURATION_PRESETS: Array<{ id: string; label: string; hours?: number; permanent?: boolean }> = [
  { id: '2h', label: '2 Hours', hours: 2 },
  { id: '7h', label: '7 Hours', hours: 7 },
  { id: '12h', label: '12 Hours', hours: 12 },
  { id: '24h', label: '24 Hours', hours: 24 },
  { id: '3d', label: '3 Days', hours: 72 },
  { id: '7d', label: '7 Days', hours: 168 },
  { id: 'custom', label: 'Custom Date/Time' },
  { id: 'permanent', label: 'Permanent', permanent: true },
];

export const AdminReportsTab: React.FC<AdminReportsTabProps> = ({ authToken, onNotify }) => {
  const [reports, setReports] = useState<AdminReportRow[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [loading, setLoading] = useState<boolean>(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [noteById, setNoteById] = useState<Record<number, string>>({});
  const [banDialogReport, setBanDialogReport] = useState<AdminReportRow | null>(null);
  const [banPreset, setBanPreset] = useState<string>('24h');
  const [customBanExpiry, setCustomBanExpiry] = useState<string>('');
  const [banReason, setBanReason] = useState<string>('');
  const [banSubmitting, setBanSubmitting] = useState<boolean>(false);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    }),
    [authToken]
  );

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter !== 'all' ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const resp = await fetch(`/api/admin/reports${qs}`, {
        credentials: 'include',
        headers: authHeaders,
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        reports?: AdminReportRow[];
      };
      if (resp.ok && Array.isArray(data.reports)) {
        setReports(data.reports);
      }
    } finally {
      setLoading(false);
    }
  }, [authHeaders, statusFilter]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const updateReport = async (
    reportId: number,
    payload: { status: string; issueWarning?: boolean; resolutionNote?: string }
  ) => {
    setBusyId(reportId);
    try {
      const resp = await fetch(`/api/admin/reports/${reportId}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: authHeaders,
        body: JSON.stringify(payload),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        onNotify?.(data.error || 'Failed to update report.');
        return;
      }
      onNotify?.(
        payload.issueWarning
          ? 'Warning issued to user and logged.'
          : `Report #${reportId} updated to ${payload.status.replace('_', ' ')}.`
      );
      await loadReports();
    } finally {
      setBusyId(null);
    }
  };

  const handleApplyBan = async () => {
    if (!banDialogReport || banDialogReport.targetType !== 'user') return;
    const presetObj = BAN_DURATION_PRESETS.find((p) => p.id === banPreset);
    const reasonText = (banReason.trim() || banDialogReport.reason || 'Policy violation').slice(0, 220);
    setBanSubmitting(true);
    try {
      const body: Record<string, unknown> = {
        banType: 'complete',
        reason: reasonText,
      };
      if (banPreset === 'custom') {
        if (!customBanExpiry) {
          onNotify?.('Please pick a custom expiry date & time.');
          setBanSubmitting(false);
          return;
        }
        body.customExpiresAt = new Date(customBanExpiry).toISOString();
      } else if (presetObj?.hours) {
        body.durationHours = presetObj.hours;
      } else {
        body.durationDays = null;
      }
      const resp = await fetch(`/api/admin/users/${encodeURIComponent(banDialogReport.targetId)}/bans`, {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders,
        body: JSON.stringify(body),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        onNotify?.(data.error || 'Failed to apply ban.');
        return;
      }
      await updateReport(banDialogReport.id, {
        status: 'resolved',
        resolutionNote: `Applied ${banPreset === 'permanent' ? 'Permanent' : banPreset === 'custom' ? 'Custom' : presetObj?.label} ban: ${reasonText}`,
      });
      onNotify?.(`Ban applied to ${banDialogReport.targetName}.`);
      setBanDialogReport(null);
      setBanReason('');
    } finally {
      setBanSubmitting(false);
    }
  };

  const handleRemoveBan = async (report: AdminReportRow) => {
    if (report.targetType !== 'user') return;
    setBusyId(report.id);
    try {
      const listResp = await fetch(
        `/api/admin/users/${encodeURIComponent(report.targetId)}/bans`,
        { credentials: 'include', headers: authHeaders }
      );
      const listData = (await listResp.json().catch(() => ({}))) as {
        bans?: Array<{ id: number; active: boolean; banType: string }>;
      };
      const activeBans = (listData.bans || []).filter((b) => b.active);
      if (activeBans.length === 0) {
        onNotify?.('No active bans found for this user.');
        return;
      }
      for (const b of activeBans) {
        await fetch(`/api/admin/bans/${b.id}/revoke`, {
          method: 'POST',
          credentials: 'include',
          headers: authHeaders,
        });
      }
      onNotify?.(`Ban removed for ${report.targetName}.`);
      await loadReports();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/25 bg-[#160F2A] p-3.5">
        <div className="flex items-center gap-2.5">
          <ShieldAlert className="h-5 w-5 text-rose-400" />
          <div>
            <h3 className="font-display text-base font-black text-white">Reports Moderation</h3>
            <p className="text-[11px] text-purple-200/75">
              Review proof photos (up to 10), warn, temp/perm ban, unban, reject, or resolve.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'pending', 'under_review', 'resolved', 'rejected'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-xl border px-2.5 py-1 text-[10px] font-black uppercase tracking-wide ${
                statusFilter === st
                  ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                  : 'border-white/10 bg-white/5 text-purple-200/75 hover:bg-white/10'
              }`}
            >
              {st.replace('_', ' ')}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void loadReports()}
            className="rounded-xl border border-white/15 bg-white/5 p-1.5 text-purple-200 hover:bg-white/10"
            aria-label="Refresh reports"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#140E26] p-8 text-xs font-bold text-purple-200">
          <Loader2 className="h-4 w-4 animate-spin text-amber-300" />
          <span>Loading reports...</span>
        </div>
      ) : reports.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#140E26] p-8 text-center text-xs font-semibold text-purple-200/70">
          No reports found for this filter.
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((r) => (
            <div
              key={r.id}
              className="space-y-3 rounded-2xl border border-white/10 bg-[#140E26] p-4 text-white"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-black text-amber-300">#{r.id}</span>
                    <span className="rounded-md border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] font-bold uppercase text-purple-100">
                      {r.targetType}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-black uppercase ${
                        STATUS_BADGE[r.status] || STATUS_BADGE.pending
                      }`}
                    >
                      {r.status.replace('_', ' ')}
                    </span>
                    {r.targetAccountStatus === 'banned' && (
                      <span className="rounded-md border border-yellow-400/50 bg-yellow-400/20 px-2 py-0.5 text-[10px] font-black text-yellow-200">
                        BANNED
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-bold text-white">
                    Target: <span className="text-amber-200">{r.targetName}</span> ({r.targetId}) ·
                    Reporter: <span className="text-cyan-200">{r.reporterName}</span> ({r.reporterPublicId})
                  </p>
                  <p className="text-[11px] font-semibold text-rose-300">Category: {r.reason}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-[10px] text-purple-200/70">
                  <Clock className="h-3 w-3" />
                  {new Date(r.createdAt).toLocaleString()}
                </span>
              </div>

              {r.description && (
                <p className="whitespace-pre-wrap rounded-xl border border-white/10 bg-black/25 p-2.5 text-xs text-purple-100/90">
                  {r.description}
                </p>
              )}

              {/* Proof Photos (up to 10) */}
              {r.evidenceUrls && r.evidenceUrls.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-purple-200/75">
                    Proof Photos ({r.evidenceUrls.length})
                  </p>
                  <div className="grid grid-cols-5 gap-2 sm:grid-cols-6">
                    {r.evidenceUrls.map((url, idx) => (
                      <button
                        key={`${r.id}-ev-${idx}`}
                        type="button"
                        onClick={() => setLightboxUrl(resolveAssetUrl(url))}
                        className="aspect-square overflow-hidden rounded-xl border border-white/15 bg-black/40 hover:border-amber-400"
                      >
                        <img
                          src={resolveAssetUrl(url)}
                          alt={`Evidence ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Moderation Note + Action Buttons */}
              <div className="space-y-2 border-t border-white/10 pt-2.5">
                <input
                  type="text"
                  value={noteById[r.id] ?? ''}
                  onChange={(e) => setNoteById((prev) => ({ ...prev, [r.id]: e.target.value }))}
                  placeholder="Moderation note (optional)..."
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-1.5 text-[11px] text-white outline-none focus:border-amber-400"
                />
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() =>
                      void updateReport(r.id, { status: 'under_review', resolutionNote: noteById[r.id] })
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-2.5 py-1.5 text-[10px] font-bold text-cyan-200"
                  >
                    <Eye className="h-3 w-3" /> Review
                  </button>
                  {r.targetType === 'user' && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() =>
                          void updateReport(r.id, {
                            status: 'under_review',
                            issueWarning: true,
                            resolutionNote: noteById[r.id],
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-amber-400/35 bg-amber-500/15 px-2.5 py-1.5 text-[10px] font-bold text-amber-200"
                      >
                        <AlertTriangle className="h-3 w-3" /> Issue Warning
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBanDialogReport(r);
                          setBanPreset('24h');
                          setBanReason(r.reason);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-400/40 bg-rose-500/20 px-2.5 py-1.5 text-[10px] font-bold text-rose-200"
                      >
                        <Ban className="h-3 w-3" /> Temp / Perm Ban
                      </button>
                      {r.targetAccountStatus === 'banned' && (
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => void handleRemoveBan(r)}
                          className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1.5 text-[10px] font-bold text-emerald-200"
                        >
                          <ShieldCheck className="h-3 w-3" /> Remove Ban
                        </button>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() =>
                      void updateReport(r.id, { status: 'rejected', resolutionNote: noteById[r.id] })
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-2.5 py-1.5 text-[10px] font-bold text-purple-200"
                  >
                    <XCircle className="h-3 w-3" /> Reject
                  </button>
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() =>
                      void updateReport(r.id, { status: 'resolved', resolutionNote: noteById[r.id] })
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-1.5 text-[10px] font-bold text-emerald-200"
                  >
                    <CheckCircle2 className="h-3 w-3" /> Resolve
                  </button>
                </div>
              </div>

              {r.history && r.history.length > 0 && (
                <div className="space-y-1 rounded-xl border border-white/5 bg-black/20 p-2 text-[10px] text-purple-200/75">
                  <p className="font-black uppercase tracking-wider text-purple-200/60">History</p>
                  {r.history.slice(-4).map((h, i) => (
                    <div key={i}>
                      <span className="font-bold text-amber-200">{h.status}</span> — {h.note} ({h.actor})
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Lightbox for Proof Photos */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[220] flex items-center justify-center bg-black/90 p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white"
            onClick={() => setLightboxUrl(null)}
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Report proof"
            className="max-h-[90vh] max-w-full rounded-2xl object-contain"
          />
        </div>
      )}

      {/* Ban Duration Modal */}
      {banDialogReport && (
        <div className="fixed inset-0 z-[210] flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-sm space-y-3 rounded-3xl border border-rose-400/40 bg-[#1B102E] p-4 text-white">
            <h4 className="font-display text-base font-black text-rose-200">
              Ban {banDialogReport.targetName}
            </h4>
            <p className="text-[11px] text-purple-200/75">ID: {banDialogReport.targetId}</p>
            <div className="grid grid-cols-2 gap-1.5">
              {BAN_DURATION_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setBanPreset(p.id)}
                  className={`rounded-xl border px-2.5 py-2 text-[11px] font-bold ${
                    banPreset === p.id
                      ? 'border-rose-400 bg-rose-500/25 text-white'
                      : 'border-white/10 bg-white/5 text-purple-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {banPreset === 'custom' && (
              <input
                type="datetime-local"
                value={customBanExpiry}
                onChange={(e) => setCustomBanExpiry(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
              />
            )}
            <textarea
              rows={2}
              value={banReason}
              onChange={(e) => setBanReason(e.target.value)}
              placeholder="Ban reason..."
              className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setBanDialogReport(null)}
                className="flex-1 rounded-xl border border-white/15 bg-white/5 py-2 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={banSubmitting}
                onClick={() => void handleApplyBan()}
                className="flex-1 rounded-xl bg-rose-600 py-2 text-xs font-black text-white disabled:opacity-50"
              >
                {banSubmitting ? 'Applying...' : 'Confirm Ban'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
