import React, { useEffect, useRef, useState } from 'react';
import { Clock, Flag, Lock, ShieldAlert, X } from 'lucide-react';

export interface PrivatePhotoViewerProps {
  open: boolean;
  photoId: string;
  senderName: string;
  mediaUrl: string;
  durationSeconds: number;
  expiresAtIso: string;
  authToken?: string | null;
  onExpired: (photoId: string) => void;
  onReport?: (photoId: string, senderName: string) => void;
}

/**
 * Single-view disappearing Private Photo modal.
 * - Starts countdown from server-issued expiry timestamp
 * - Disables context menu, dragging, selection, download, forward & share
 * - Auto-expires on server when timer ends OR when user closes the viewer
 */
export const PrivatePhotoViewer: React.FC<PrivatePhotoViewerProps> = ({
  open,
  photoId,
  senderName,
  mediaUrl,
  durationSeconds,
  expiresAtIso,
  authToken,
  onExpired,
  onReport,
}) => {
  const [remainingSec, setRemainingSec] = useState<number>(durationSeconds);
  const expiredSentRef = useRef(false);

  const triggerExpire = () => {
    if (expiredSentRef.current) return;
    expiredSentRef.current = true;
    fetch(`/api/messages/private-photo/${encodeURIComponent(photoId)}/expire`, {
      method: 'POST',
      credentials: 'include',
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
    }).catch(() => {});
    onExpired(photoId);
  };

  useEffect(() => {
    if (!open) return;
    expiredSentRef.current = false;
    const expiryMs = new Date(expiresAtIso).getTime();
    const update = () => {
      const left = Math.max(0, Math.ceil((expiryMs - Date.now()) / 1000));
      setRemainingSec(left);
      if (left <= 0) {
        triggerExpire();
      }
    };
    update();
    const id = window.setInterval(update, 250);
    return () => {
      window.clearInterval(id);
      if (!expiredSentRef.current) {
        triggerExpire();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, photoId, expiresAtIso]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[200] flex flex-col bg-black/95 text-white select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-violet-600/30 text-violet-300">
            <Lock className="h-4 w-4" />
          </span>
          <div>
            <div className="text-xs font-bold text-white">Private Photo · {senderName}</div>
            <div className="text-[10px] text-slate-400">View-once · Auto-deletes after closing</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-1 font-mono text-xs font-extrabold text-rose-300 ring-1 ring-rose-400/40">
            <Clock className="h-3.5 w-3.5" />
            <span>{remainingSec}s</span>
          </span>
          {onReport && (
            <button
              type="button"
              onClick={() => onReport(photoId, senderName)}
              title="Report Private Photo"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-amber-300 hover:bg-white/20"
            >
              <Flag className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={triggerExpire}
            aria-label="Close private photo"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Image Canvas (protected against right-click/drag/download) */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden p-4">
        <img
          src={mediaUrl}
          alt="Private disappearing photo"
          draggable={false}
          onContextMenu={(e) => e.preventDefault()}
          className="max-h-[75dvh] max-w-full rounded-2xl object-contain pointer-events-none select-none shadow-2xl"
        />
      </div>

      {/* Privacy Notice Footer */}
      <div className="border-t border-white/10 bg-black/80 px-4 py-3 text-center">
        <div className="mx-auto flex max-w-md items-center justify-center gap-2 text-[11px] text-slate-300">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
          <span>
            Download, share &amp; forward are disabled. Note: Screenshots or external camera recording cannot be completely prevented on every device.
          </span>
        </div>
      </div>
    </div>
  );
};

export default PrivatePhotoViewer;
