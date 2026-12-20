import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, ShieldCheck, Upload } from 'lucide-react';
import { uploadImageAsset } from '../utils/mediaUpload';
import { resolveAssetUrl } from '../utils/assetUrl';

interface GabbarJiiAdminCardProps {
  authToken?: string | null;
  onNotify?: (msg: string) => void;
}

export const GabbarJiiAdminCard: React.FC<GabbarJiiAdminCardProps> = ({ authToken, onNotify }) => {
  const [photoUrl, setPhotoUrl] = useState<string>('/assets/cutouts/og_coin.png');
  const [publicId, setPublicId] = useState<string>('GABBARJII');
  const [uploading, setUploading] = useState<boolean>(false);

  const load = useCallback(async () => {
    try {
      const resp = await fetch('/api/admin/gabbar-jii', {
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      const data = (await resp.json().catch(() => ({}))) as {
        profile?: { photoUrl?: string; publicId?: string };
      };
      if (resp.ok && data.profile) {
        if (data.profile.photoUrl) setPhotoUrl(data.profile.photoUrl);
        if (data.profile.publicId) setPublicId(data.profile.publicId);
      }
    } catch {
      // ignore load error
    }
  }, [authToken]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleUploadAvatar = async (file: File) => {
    setUploading(true);
    try {
      const uploadedUrl = await uploadImageAsset(file, {
        authToken: authToken || undefined,
        maxDim: 512,
        quality: 0.88,
      });
      const resp = await fetch('/api/admin/gabbar-jii/avatar', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ photoUrl: uploadedUrl }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        profile?: { photoUrl?: string };
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        onNotify?.(data.error || 'Failed to update Gabbar jii DP.');
        return;
      }
      if (data.profile?.photoUrl) setPhotoUrl(data.profile.photoUrl);
      onNotify?.('Gabbar jii profile picture updated!');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to upload DP.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-400/35 bg-gradient-to-r from-[#281A0E] via-[#1C1232] to-[#120B24] p-5 shadow-xl">
      <div className="flex items-center gap-4">
        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full border-2 border-amber-400 bg-black/50 shadow-md">
          <img
            src={resolveAssetUrl(photoUrl || '/assets/cutouts/og_coin.png')}
            alt="Gabbar jii"
            className="h-full w-full object-cover"
          />
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg font-black text-amber-200">Gabbar jii</h2>
            <span className="rounded-lg bg-amber-500/20 px-2 py-0.5 font-mono-tabular text-[11px] font-extrabold text-amber-300">
              ID: {publicId}
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2 py-0.5 text-[10.5px] font-bold text-emerald-300">
              <ShieldCheck className="h-3 w-3" /> Official Payment Notifications
            </span>
          </div>
          <p className="mt-1 text-xs text-purple-200/80">
            System-controlled read-only account. Automatically sends verified payment receipts with actual credited amounts and updated wallet balance after Super Admin approval.
          </p>
        </div>
      </div>

      <label
        className={`inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-black transition ${
          uploading
            ? 'bg-slate-700 text-slate-300'
            : 'bg-gradient-to-b from-amber-300 to-amber-500 text-[#26113E] hover:brightness-105'
        }`}
      >
        {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
        <span>{uploading ? 'Updating DP...' : 'Upload DP'}</span>
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          disabled={uploading}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void handleUploadAvatar(file);
          }}
          className="hidden"
        />
      </label>
    </div>
  );
};
