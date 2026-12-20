import React, { useState } from 'react';
import { Check, RotateCcw, Sparkles } from 'lucide-react';
import { apiFetch } from '../utils/apiClient';

interface VipEntryBulkPanelProps {
  currentLevel: number;
  currentEntryUrl: string;
  onRestoreDefault: () => void;
  onSaved: (message: string) => void;
}

export const VipEntryBulkPanel: React.FC<VipEntryBulkPanelProps> = ({
  currentLevel,
  currentEntryUrl,
  onRestoreDefault,
  onSaved,
}) => {
  const [selectedLevels, setSelectedLevels] = useState<number[]>([currentLevel]);
  const [applying, setApplying] = useState(false);

  const toggleLevel = (lvl: number) => {
    setSelectedLevels((prev) =>
      prev.includes(lvl) ? prev.filter((x) => x !== lvl) : [...prev, lvl].sort((a, b) => a - b)
    );
  };

  const applyToSelected = async (urlOverride?: string | null) => {
    if (selectedLevels.length === 0) return;
    setApplying(true);
    try {
      const targetUrl = urlOverride !== undefined ? urlOverride : currentEntryUrl.trim() || null;
      await Promise.all(
        selectedLevels.map((lvl) =>
          apiFetch(`/api/admin/vip-levels/${lvl}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ entryAnimationUrl: targetUrl }),
          })
        )
      );
      onSaved(
        targetUrl
          ? `Applied entry animation to VIP ${selectedLevels.join(', ')}.`
          : `Restored default entry animation for VIP ${selectedLevels.join(', ')}.`
      );
    } catch {
      onSaved('Failed to update selected VIP entry animations.');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="mt-3 rounded-2xl border border-amber-400/30 bg-white p-3.5 shadow-sm dark:bg-[#0D1526]">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-amber-400" />
          <div>
            <h4 className="text-xs font-extrabold text-slate-900 dark:text-white">
              VIP 1–20 Entry Animation Management
            </h4>
            <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
              All VIP 1–20 share the same smooth room entry trigger (once per genuine room entry). Select levels to bulk apply or restore default.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedLevels(Array.from({ length: 20 }, (_, i) => i + 1))}
            className="rounded-lg border border-slate-200 bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-200 dark:border-white/15 dark:bg-white/5 dark:text-slate-200"
          >
            Select All (1–20)
          </button>
          <button
            type="button"
            onClick={() => setSelectedLevels([])}
            className="rounded-lg border border-slate-200 bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-200 dark:border-white/15 dark:bg-white/5 dark:text-slate-200"
          >
            Clear
          </button>
        </div>
      </div>

      <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
        {Array.from({ length: 20 }, (_, i) => i + 1).map((lvl) => {
          const active = selectedLevels.includes(lvl);
          return (
            <button
              key={lvl}
              type="button"
              onClick={() => toggleLevel(lvl)}
              className={`flex items-center justify-center gap-0.5 rounded-lg border px-1.5 py-1 text-[10.5px] font-black transition ${
                active
                  ? 'border-amber-400 bg-amber-500/20 text-amber-800 dark:text-amber-200'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-300'
              }`}
            >
              {active && <Check className="h-2.5 w-2.5" />}
              <span>V{lvl}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            onRestoreDefault();
            if (selectedLevels.length > 0) void applyToSelected(null);
          }}
          disabled={applying}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-200 dark:border-white/15 dark:bg-white/10 dark:text-slate-200 disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Restore Default</span>
        </button>
        <button
          type="button"
          onClick={() => void applyToSelected()}
          disabled={applying || selectedLevels.length === 0 || !currentEntryUrl.trim()}
          className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-3.5 py-1.5 text-[11px] font-black text-slate-950 hover:bg-amber-400 disabled:opacity-50"
        >
          <span>{applying ? 'Applying...' : `Apply to ${selectedLevels.length} Level(s)`}</span>
        </button>
      </div>
    </div>
  );
};
