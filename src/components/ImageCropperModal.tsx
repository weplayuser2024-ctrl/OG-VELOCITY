import React, { useEffect, useRef, useState } from 'react';
import { Check, Minus, Plus, RotateCcw, X } from 'lucide-react';

export interface ImageCropperModalProps {
  open: boolean;
  file: File | null;
  mode: 'avatar' | 'cover';
  title?: string;
  onCancel: () => void;
  onConfirm: (croppedFile: File) => void;
}

/**
 * Interactive touch/mouse photo cropper:
 * - mode="avatar": circular preview mask, outputs 512x512 optimized square JPEG
 * - mode="cover": rectangular 16:9 cover crop preview, outputs 1200x675 optimized JPEG
 * Cancelling leaves the existing user photo untouched.
 */
export const ImageCropperModal: React.FC<ImageCropperModalProps> = ({
  open,
  file,
  mode,
  title,
  onCancel,
  onConfirm,
}) => {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  // Viewport box dimensions inside the modal
  const boxW = mode === 'avatar' ? 260 : 320;
  const boxH = mode === 'avatar' ? 260 : 180;

  useEffect(() => {
    if (!open || !file) {
      setImageUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [open, file]);

  if (!open || !file || !imageUrl) return null;

  // Compute base cover scale so image always fills crop box at zoom=1
  const baseScale =
    naturalSize.w > 0 && naturalSize.h > 0
      ? Math.max(boxW / naturalSize.w, boxH / naturalSize.h)
      : 1;
  const displayW = naturalSize.w * baseScale * zoom;
  const displayH = naturalSize.h * baseScale * zoom;

  const clampOffset = (nx: number, ny: number, nextZoom = zoom) => {
    const dw = naturalSize.w * baseScale * nextZoom;
    const dh = naturalSize.h * baseScale * nextZoom;
    const maxX = Math.max(0, (dw - boxW) / 2);
    const maxY = Math.max(0, (dh - boxH) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, nx)),
      y: Math.max(-maxY, Math.min(maxY, ny)),
    };
  };

  const handleZoomChange = (next: number) => {
    const clamped = Math.max(1, Math.min(3, Number(next.toFixed(2))));
    setZoom(clamped);
    setOffset((prev) => clampOffset(prev.x, prev.y, clamped));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      ox: offset.x,
      oy: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset(clampOffset(dragStartRef.current.ox + dx, dragStartRef.current.oy + dy));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleConfirm = async () => {
    const img = imgRef.current;
    if (!img || !naturalSize.w || !naturalSize.h) return;
    setProcessing(true);
    try {
      const outW = mode === 'avatar' ? 512 : 1200;
      const outH = mode === 'avatar' ? 512 : 675;
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Map displayed crop box back to source image coordinates
      const totalScale = baseScale * zoom;
      const imgLeft = boxW / 2 - displayW / 2 + offset.x;
      const imgTop = boxH / 2 - displayH / 2 + offset.y;

      const srcX = Math.max(0, (0 - imgLeft) / totalScale);
      const srcY = Math.max(0, (0 - imgTop) / totalScale);
      const srcW = Math.min(naturalSize.w - srcX, boxW / totalScale);
      const srcH = Math.min(naturalSize.h - srcY, boxH / totalScale);

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, outW, outH);
      ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, outW, outH);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.9),
      );
      if (!blob) return;
      const safeBase = file.name.replace(/\.[^.]+$/, '') || (mode === 'avatar' ? 'avatar' : 'cover');
      const croppedFile = new File([blob], `${safeBase}_cropped.jpg`, { type: 'image/jpeg' });
      onConfirm(croppedFile);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[180] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#161326] border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200/80 dark:border-white/10">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {title || (mode === 'avatar' ? 'Crop Profile Photo' : 'Crop Cover Photo')}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"
            aria-label="Cancel crop"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col items-center gap-4">
          <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
            Drag to reposition and adjust zoom so your {mode === 'avatar' ? 'face fits cleanly inside the circle' : 'cover looks sharp'}.
          </p>

          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ width: boxW, height: boxH, touchAction: 'none' }}
            className={`relative overflow-hidden bg-slate-950 select-none cursor-grab active:cursor-grabbing ${
              mode === 'avatar' ? 'rounded-full ring-2 ring-violet-500/80' : 'rounded-2xl ring-2 ring-violet-500/80'
            }`}
          >
            <img
              ref={imgRef}
              src={imageUrl}
              alt="Crop preview"
              draggable={false}
              onLoad={(e) => {
                const target = e.currentTarget;
                setNaturalSize({ w: target.naturalWidth, h: target.naturalHeight });
                setZoom(1);
                setOffset({ x: 0, y: 0 });
              }}
              style={{
                width: displayW || '100%',
                height: displayH || '100%',
                maxWidth: 'none',
                position: 'absolute',
                left: `calc(50% + ${offset.x}px)`,
                top: `calc(50% + ${offset.y}px)`,
                transform: 'translate(-50%, -50%)',
              }}
            />
            {/* Subtle alignment guide */}
            <div
              className={`pointer-events-none absolute inset-0 border-2 border-white/60 ${
                mode === 'avatar' ? 'rounded-full' : 'rounded-2xl'
              }`}
            />
          </div>

          <div className="w-full flex items-center gap-2.5 px-1">
            <button
              type="button"
              onClick={() => handleZoomChange(zoom - 0.15)}
              className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-700 dark:text-slate-200"
              aria-label="Zoom out"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={1}
              max={3}
              step={0.02}
              value={zoom}
              onChange={(e) => handleZoomChange(Number(e.target.value))}
              className="flex-1 accent-violet-600"
              aria-label="Zoom level"
            />
            <button
              type="button"
              onClick={() => handleZoomChange(zoom + 0.15)}
              className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-700 dark:text-slate-200"
              aria-label="Zoom in"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setOffset({ x: 0, y: 0 });
              }}
              className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300"
              aria-label="Reset crop"
              title="Reset"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2.5 px-4 pb-4 pt-1">
          <button
            type="button"
            onClick={onCancel}
            disabled={processing}
            className="flex-1 h-11 rounded-xl border border-slate-200 dark:border-white/15 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={processing || !naturalSize.w}
            className="flex-1 h-11 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white text-sm font-semibold flex items-center justify-center gap-1.5 shadow-md disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
            {processing ? 'Saving...' : 'Use Photo'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ImageCropperModal;
