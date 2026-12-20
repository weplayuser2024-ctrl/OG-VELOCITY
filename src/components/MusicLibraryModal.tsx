import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Music2, Pause, Play, Radio, Search, X } from 'lucide-react';
import type { UserMusicTrack } from '../types';

interface MusicLibraryModalProps {
  isOpen: boolean;
  authToken?: string | null;
  tracks: UserMusicTrack[];
  roomTitle?: string;
  isInVoiceRoom?: boolean;
  canManageRoomMusic?: boolean;
  onClose: () => void;
  onTrackAdded?: (track: UserMusicTrack) => void;
  onTrackDeleted?: (trackId: string) => void;
  onAddAndPlayInRoom?: (track: UserMusicTrack) => void;
}

function formatDuration(sec?: number | null): string {
  const s = Math.max(0, Math.round(Number(sec || 0)));
  if (!s) return '--:--';
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

function formatFileSize(bytes?: number | null): string {
  const b = Number(bytes || 0);
  if (!b) return '';
  if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(b / 1024))} KB`;
}

export const MusicLibraryModal: React.FC<MusicLibraryModalProps> = ({
  isOpen,
  tracks,
  roomTitle,
  isInVoiceRoom = false,
  canManageRoomMusic = false,
  onClose,
  onAddAndPlayInRoom,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [previewTrackId, setPreviewTrackId] = useState<string | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!isOpen && previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.src = '';
      setPreviewPlaying(false);
      setPreviewTrackId(null);
    }
  }, [isOpen]);

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return tracks;
    return tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        String(t.artist || '').toLowerCase().includes(q)
    );
  }, [tracks, searchQuery]);

  if (!isOpen) return null;

  const togglePreviewTrack = (track: UserMusicTrack) => {
    const el = previewAudioRef.current;
    if (!el) return;
    if (previewTrackId === track.id && previewPlaying) {
      el.pause();
      setPreviewPlaying(false);
      return;
    }
    if (previewTrackId !== track.id) {
      el.src = track.audioUrl;
      el.currentTime = 0;
      setPreviewTrackId(track.id);
    }
    el.play()
      .then(() => {
        setPreviewPlaying(true);
        setErrorMsg(null);
      })
      .catch(() => {
        setErrorMsg('Unable to preview this audio track in your browser.');
      });
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="music-library-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-violet-200/80 bg-white text-slate-900 shadow-2xl sm:rounded-3xl dark:border-white/15 dark:bg-[#0E1326] dark:text-white"
      >
        <audio
          ref={previewAudioRef}
          onEnded={() => setPreviewPlaying(false)}
          onPause={() => setPreviewPlaying(false)}
          className="hidden"
        />

        <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-white/10">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow">
              <Music2 className="h-5 w-5" />
            </div>
            <div>
              <h2 id="music-library-title" className="font-display text-lg font-bold leading-tight">
                Official Music Library
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'} available
                {isInVoiceRoom && roomTitle ? ` · Room: ${roomTitle}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Music Library"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/15 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {errorMsg && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-400/40 dark:bg-rose-500/15 dark:text-rose-200">
              {errorMsg}
            </div>
          )}

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tracks or artists..."
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pr-4 pl-10 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-violet-400 focus:outline-none dark:border-white/10 dark:bg-[#141A33] dark:text-white"
            />
          </div>

          {filteredTracks.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-10 text-center dark:border-white/10 dark:bg-[#12172E]">
              <Music2 className="mx-auto h-8 w-8 text-slate-400 dark:text-slate-500" />
              <div className="mt-2 text-sm font-bold text-slate-700 dark:text-slate-200">
                {tracks.length === 0 ? 'No official music tracks published yet' : 'No matching tracks'}
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {tracks.length === 0
                  ? 'Official tracks are managed and published by OG VELOCITY Administrators.'
                  : 'Try another search keyword.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredTracks.map((track) => {
                const isActivePreview = previewTrackId === track.id && previewPlaying;
                return (
                  <div
                    key={track.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-white/10 dark:bg-[#141A33]"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <button
                        type="button"
                        onClick={() => togglePreviewTrack(track)}
                        aria-label={isActivePreview ? `Pause ${track.title}` : `Play ${track.title}`}
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${
                          isActivePreview
                            ? 'bg-violet-600 text-white shadow-md dark:bg-cyan-500 dark:text-slate-950'
                            : 'bg-slate-200 text-slate-700 hover:bg-slate-300 dark:bg-white/10 dark:text-white dark:hover:bg-white/20'
                        }`}
                      >
                        {isActivePreview ? (
                          <Pause className="h-4 w-4" />
                        ) : (
                          <Play className="h-4 w-4 translate-x-0.5" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold text-slate-900 dark:text-white">
                          {track.title}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="truncate">{track.artist || 'OG VELOCITY'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular shrink-0">
                            {formatDuration(track.durationSec)}
                          </span>
                          {track.fileSizeBytes ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular shrink-0">
                                {formatFileSize(track.fileSizeBytes)}
                              </span>
                            </>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {isInVoiceRoom && canManageRoomMusic && onAddAndPlayInRoom && (
                      <button
                        type="button"
                        onClick={() => onAddAndPlayInRoom(track)}
                        className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 px-3 text-[11px] font-extrabold whitespace-nowrap text-white shadow-sm hover:brightness-110 dark:from-cyan-500 dark:to-teal-400 dark:text-slate-950"
                      >
                        <Radio className="h-3.5 w-3.5" />
                        <span>Add &amp; Play</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
