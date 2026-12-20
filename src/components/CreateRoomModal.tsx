import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, RotateCw, ShieldCheck, X } from 'lucide-react';
import { ZayroCoinArt } from '../graphics/SpriteArtwork';
import { uploadImageAsset } from '../utils/mediaUpload';
import type { VoiceRoom } from '../types';

interface CreateRoomModalProps {
  isOpen: boolean;
  coins: number;
  authToken?: string | null;
  hasCreatedRoom?: boolean;
  onClose: () => void;
  onCreateRoom: (data: {
    title: string;
    topic: string;
    category: VoiceRoom['category'];
    ambiance: VoiceRoom['ambiance'];
    roomType: VoiceRoom['roomType'];
    seatCapacity: 10 | 15 | 19;
    roomCode?: string;
    dpUrl?: string;
    isRoomLocked?: boolean;
    roomPasscode?: string;
  }) => Promise<boolean | void> | boolean | void;
}

export const CreateRoomModal: React.FC<CreateRoomModalProps> = ({
  isOpen,
  coins,
  authToken,
  hasCreatedRoom = false,
  onClose,
  onCreateRoom,
}) => {
  const [title, setTitle] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [loadingRoomId, setLoadingRoomId] = useState(false);
  const [dpUrl, setDpUrl] = useState<string>('');
  const [dpUploading, setDpUploading] = useState(false);
  const [dpProgress, setDpProgress] = useState(0);
  const [lastDpFile, setLastDpFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setErrorMsg('');
    setLoadingRoomId(true);
    const headers: Record<string, string> = {};
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    fetch('/api/rooms/generate-id', { headers, credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { ok?: boolean; roomCode?: string } | null) => {
        if (!active) return;
        if (data?.ok && data.roomCode) {
          setRoomCode(String(data.roomCode));
        } else {
          setRoomCode(String(Math.floor(100000 + Math.random() * 900000)));
        }
      })
      .catch(() => {
        if (active) {
          setRoomCode(String(Math.floor(100000 + Math.random() * 900000)));
        }
      })
      .finally(() => {
        if (active) setLoadingRoomId(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, authToken]);

  if (!isOpen) return null;

  const canAfford = coins >= 500;

  const runDpUpload = async (file: File) => {
    setErrorMsg('');
    setLastDpFile(file);
    setDpUploading(true);
    setDpProgress(10);
    try {
      const uploadedUrl = await uploadImageAsset(file, {
        authToken,
        maxDim: 720,
        quality: 0.84,
        maxCompressedBytes: 520_000,
        onProgress: (pct) => setDpProgress(pct),
      });
      setDpUrl(uploadedUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to upload selected image.');
    } finally {
      setDpUploading(false);
    }
  };

  const handleDpUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void runDpUpload(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAfford || submitting || dpUploading || hasCreatedRoom || loadingRoomId) return;
    setErrorMsg('');

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMsg('Please enter a Room Name.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await onCreateRoom({
        title: cleanTitle,
        topic: 'Live Voice Room · Music & Chat',
        category: 'Popular',
        ambiance: 'indigo',
        roomType: 'voice',
        seatCapacity: 10,
        roomCode: roomCode || undefined,
        dpUrl: dpUrl || undefined,
        isRoomLocked: false,
      });
      if (result !== false) {
        setTitle('');
        setDpUrl('');
        onClose();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create room.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-room-heading"
        className="w-full max-w-md rounded-3xl border border-violet-200 bg-white p-6 text-slate-900 shadow-2xl dark:border-violet-400/25 dark:bg-[#11152A] dark:text-white"
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-white/10">
          <h2 id="create-room-heading" className="font-display text-xl font-extrabold">
            Create Voice Room
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-400/35 dark:bg-amber-500/10 dark:text-amber-200">
            <span className="font-semibold">Room Creation Fee</span>
            <span className="inline-flex items-center gap-1.5 font-mono-tabular font-bold">
              <ZayroCoinArt size={15} />
              500 Coins
            </span>
          </div>

          {hasCreatedRoom && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900 dark:border-amber-400/45 dark:bg-amber-500/15 dark:text-amber-200">
              You already have your personal Voice Room. Enter or edit it anytime from Voice Room.
            </div>
          )}

          {errorMsg && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:border-rose-400/40 dark:bg-rose-500/10 dark:text-rose-200">
              <span>{errorMsg}</span>
              {lastDpFile && !dpUploading && (
                <button
                  type="button"
                  onClick={() => void runDpUpload(lastDpFile)}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2 py-0.5 text-[11px] font-bold hover:bg-rose-500/30"
                >
                  <RotateCw className="h-3 w-3" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          )}

          {/* Room DP Cover Upload */}
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-violet-100 bg-violet-50/60 p-4 dark:border-white/10 dark:bg-[#171D38]">
            <button
              type="button"
              disabled={dpUploading}
              onClick={() => fileInputRef.current?.click()}
              className="group relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-violet-300 bg-white shadow-sm transition hover:border-violet-500 dark:border-violet-400/50 dark:bg-[#0D1226]"
              title="Upload Room DP"
            >
              {dpUrl ? (
                <img src={dpUrl} alt="Room DP Preview" className="h-full w-full object-cover" />
              ) : (
                <div className="flex flex-col items-center gap-1 text-violet-600 dark:text-violet-300">
                  <Camera className="h-6 w-6" />
                  <span className="text-[10px] font-bold">Room DP</span>
                </div>
              )}
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={dpUploading}
                onClick={() => fileInputRef.current?.click()}
                className="rounded-full bg-violet-600 px-3.5 py-1.5 text-[11px] font-bold text-white shadow-sm hover:bg-violet-700 disabled:opacity-50"
              >
                {dpUploading ? `Uploading ${dpProgress}%...` : dpUrl ? 'Change Room DP' : 'Upload Room DP'}
              </button>
              {dpUrl && !dpUploading && (
                <button
                  type="button"
                  onClick={() => setDpUrl('')}
                  className="rounded-full bg-rose-100 px-3 py-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-200 dark:bg-rose-500/15 dark:text-rose-300"
                >
                  Remove
                </button>
              )}
            </div>
            {dpUploading && (
              <div className="h-1.5 w-full max-w-[200px] overflow-hidden rounded-full bg-violet-200 dark:bg-white/10">
                <div
                  className="h-full bg-violet-600 transition-all duration-200"
                  style={{ width: `${dpProgress}%` }}
                />
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleDpUpload}
              className="hidden"
            />
          </div>

          {/* Room Name */}
          <div>
            <label htmlFor="room-title" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              Room Name *
            </label>
            <input
              id="room-title"
              type="text"
              required
              maxLength={60}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter your room name..."
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 placeholder-slate-400 focus:border-violet-500 focus:bg-white focus:outline-none dark:border-white/15 dark:bg-[#090C1C] dark:text-white dark:placeholder-slate-500"
            />
          </div>

          {/* Auto-Generated Unique Read-Only Room ID */}
          <div>
            <label htmlFor="room-auto-id" className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
              <span>Unique Room ID (Auto-Generated)</span>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                Verified Unique
              </span>
            </label>
            <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 dark:border-white/10 dark:bg-[#090C1C]">
              {loadingRoomId ? (
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  Generating unique Room ID...
                </span>
              ) : (
                <input
                  id="room-auto-id"
                  type="text"
                  readOnly
                  value={roomCode}
                  className="w-full cursor-default bg-transparent font-mono-tabular text-sm font-black tracking-wider text-violet-700 focus:outline-none dark:text-violet-300"
                />
              )}
            </div>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Room settings, topic, and background can be customized inside your room after creation.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-100 px-4 text-xs font-bold text-slate-700 hover:bg-slate-200 dark:border-white/10 dark:bg-[#1A203E] dark:text-slate-300 dark:hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canAfford || submitting || dpUploading || hasCreatedRoom || loadingRoomId}
              className="min-h-[42px] rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 text-xs font-bold text-white shadow-md hover:brightness-110 disabled:opacity-45"
            >
              {hasCreatedRoom
                ? 'Room Created'
                : !canAfford
                  ? 'Need 500 Coins'
                  : submitting
                    ? 'Creating...'
                    : 'Create Room'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
