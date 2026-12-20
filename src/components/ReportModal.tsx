import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ImagePlus,
  Loader2,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { uploadImageAsset } from '../utils/mediaUpload';

export const REPORT_CATEGORIES = [
  'Abusive Language / Harassment',
  'Scam / Fraud',
  'Fake Profile / Impersonation',
  'Inappropriate Content',
  'Spam / Advertising',
  'Bullying / Threats',
  'Hacking / Cheating',
  'Other',
] as const;

export const REPORT_SUCCESS_MESSAGE =
  'Your report has been submitted successfully. Our moderation team will review it.';

interface ReportModalProps {
  open: boolean;
  targetType: 'user' | 'room';
  targetId: string;
  targetName: string;
  authToken?: string | null;
  onClose: () => void;
  onSubmitted?: (message: string) => void;
}

interface UploadedProofPhoto {
  id: string;
  url: string;
  previewUrl: string;
  name: string;
}

export const ReportModal: React.FC<ReportModalProps> = ({
  open,
  targetType,
  targetId,
  targetName,
  authToken,
  onClose,
  onSubmitted,
}) => {
  const [category, setCategory] = useState<string>(REPORT_CATEGORIES[0]);
  const [description, setDescription] = useState<string>('');
  const [photos, setPhotos] = useState<UploadedProofPhoto[]>([]);
  const [uploading, setUploading] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const remainingSlots = Math.max(0, 10 - photos.length);

  const handleClose = () => {
    setError(null);
    setSubmittedMsg(null);
    setDescription('');
    setPhotos([]);
    setCategory(REPORT_CATEGORIES[0]);
    onClose();
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    const incoming = Array.from(fileList);
    if (incoming.length > remainingSlots) {
      setError(`You can upload a maximum of 10 proof photos (${remainingSlots} slot(s) left).`);
    }
    const allowed = incoming.slice(0, remainingSlots);
    if (allowed.length === 0) return;

    setUploading(true);
    try {
      const nextAdded: UploadedProofPhoto[] = [];
      for (const file of allowed) {
        if (!file.type.startsWith('image/')) {
          setError('Only image files (PNG, JPG, WEBP, GIF) are allowed as proof photos.');
          continue;
        }
        if (file.size > 10 * 1024 * 1024) {
          setError(`${file.name} is larger than 10 MB.`);
          continue;
        }
        const uploadedUrl = await uploadImageAsset(file, {
          authToken: authToken || localStorage.getItem('zayro_session_token') || undefined,
          maxDim: 1280,
          quality: 0.82,
          maxCompressedBytes: 650_000,
        });
        nextAdded.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          url: uploadedUrl,
          previewUrl: URL.createObjectURL(file),
          name: file.name,
        });
      }
      if (nextAdded.length > 0) {
        setPhotos((prev) => [...prev, ...nextAdded].slice(0, 10));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload proof photo.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemovePhoto = (id: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target?.previewUrl?.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(target.previewUrl);
        } catch {
          // ignore
        }
      }
      return prev.filter((p) => p.id !== id);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || uploading) return;
    setError(null);

    if (!category.trim()) {
      setError('Please select a report category.');
      return;
    }
    if (photos.length > 10) {
      setError('Maximum 10 proof photos are allowed.');
      return;
    }

    setSubmitting(true);
    try {
      const token = localStorage.getItem('zayro_session_token') || '';
      const resp = await fetch('/api/reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({
          targetType,
          targetId,
          targetName,
          reason: category,
          details: description.trim(),
          evidenceUrls: photos.map((p) => p.url),
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Failed to submit report.');
      }
      const msg = data.message || REPORT_SUCCESS_MESSAGE;
      setSubmittedMsg(msg);
      onSubmitted?.(msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[170] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Report ${targetType === 'room' ? 'Voice Room' : 'User'}`}
    >
      <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-amber-400/35 bg-[#18102D] text-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-400/40 bg-rose-500/15 text-rose-300">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-black text-white">
                Report {targetType === 'room' ? 'Voice Room' : 'User'}
              </h2>
              <p className="text-[11px] text-purple-200/75">
                {targetName} · ID: <span className="font-mono font-bold text-amber-300">{targetId}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close report form"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/5 text-purple-100 hover:bg-white/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        {submittedMsg ? (
          <div className="space-y-4 p-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-emerald-400/45 bg-emerald-500/15 text-emerald-300">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <p className="text-sm font-bold leading-relaxed text-emerald-100">{submittedMsg}</p>
            <button
              type="button"
              onClick={handleClose}
              className="min-h-[44px] w-full rounded-2xl border border-amber-300/40 bg-amber-400/20 px-4 text-sm font-black text-amber-200 hover:bg-amber-400/30"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 space-y-4 overflow-y-auto p-4">
            {/* Target Summary */}
            <div className="rounded-2xl border border-white/10 bg-black/25 px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-purple-200/70">
                Reporting {targetType === 'room' ? 'Room' : 'Account'}:
              </span>{' '}
              <span className="font-black text-white">{targetName}</span>
              <span className="ml-1.5 font-mono text-[11px] font-bold text-amber-300">
                ({targetId})
              </span>
            </div>

            {/* Category */}
            <div>
              <label className="mb-1.5 block text-[11px] font-black uppercase tracking-wider text-purple-200/80">
                Report Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-purple-300/25 bg-[#120A24] px-3 py-2.5 text-xs font-semibold text-white outline-none focus:border-amber-400"
              >
                {REPORT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat} className="bg-[#120A24] text-white">
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Detailed Description */}
            <div>
              <label className="mb-1.5 block text-[11px] font-black uppercase tracking-wider text-purple-200/80">
                Detailed Description
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value.slice(0, 1500))}
                rows={4}
                placeholder="Describe what happened clearly so our moderation team can investigate..."
                className="w-full resize-none rounded-xl border border-purple-300/25 bg-[#120A24] px-3 py-2.5 text-xs text-white placeholder:text-purple-300/40 outline-none focus:border-amber-400"
              />
              <div className="mt-1 text-right text-[10px] text-purple-300/60">
                {description.length}/1500
              </div>
            </div>

            {/* Proof Photos Upload (Optional, up to 10 photos) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-[11px] font-black uppercase tracking-wider text-purple-200/80">
                  Proof Photos (Optional)
                </label>
                <span className="font-mono text-[10px] font-bold text-amber-300">
                  {photos.length}/10 uploaded
                </span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => void handleFilesSelected(e.target.files)}
              />

              {photos.length > 0 && (
                <div className="mb-2.5 grid grid-cols-4 gap-2">
                  {photos.map((p) => (
                    <div
                      key={p.id}
                      className="group relative aspect-square overflow-hidden rounded-xl border border-white/15 bg-black/40"
                    >
                      <img src={p.previewUrl || p.url} alt={p.name} className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => handleRemovePhoto(p.id)}
                        aria-label={`Remove ${p.name}`}
                        className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-rose-300 hover:bg-rose-600 hover:text-white"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                disabled={uploading || remainingSlots <= 0}
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-purple-300/35 bg-purple-950/30 px-3 py-2 text-xs font-bold text-purple-100 transition hover:border-amber-300/60 hover:bg-purple-900/35 disabled:opacity-50"
              >
                {uploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-amber-300" />
                    <span>Uploading proof photo...</span>
                  </>
                ) : (
                  <>
                    <ImagePlus className="h-4 w-4 text-amber-300" />
                    <span>
                      {remainingSlots > 0
                        ? `Add Proof Photos (Up to ${remainingSlots} more · Max 10)`
                        : 'Maximum 10 proof photos reached'}
                    </span>
                  </>
                )}
              </button>
              <p className="mt-1 text-[10px] text-purple-300/60">
                Proof photos are securely stored and visible only to authorized moderation staff.
              </p>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-[11px] font-semibold text-rose-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleClose}
                disabled={submitting}
                className="min-h-[44px] flex-1 rounded-2xl border border-white/15 bg-white/5 px-4 text-xs font-black text-purple-100 hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || uploading}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl border border-rose-300/40 bg-gradient-to-b from-rose-500 to-rose-700 px-4 text-xs font-black text-white shadow-lg hover:brightness-105 disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <span>Submit Report</span>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
