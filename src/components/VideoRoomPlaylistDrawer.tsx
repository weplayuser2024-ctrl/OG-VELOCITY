import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ListMusic,
  Loader2,
  Play,
  Plus,
  Search,
  SkipForward,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../utils/apiClient';

export interface VideoPlaylistEntry {
  videoId: string;
  title: string;
  thumbnailUrl?: string;
  channelTitle?: string;
  addedBy?: string;
}

interface VideoRoomPlaylistDrawerProps {
  open: boolean;
  canManage: boolean;
  currentVideoId?: string | null;
  playlist: VideoPlaylistEntry[];
  onClose: () => void;
  onPlayVideo: (entry: VideoPlaylistEntry, nextPlaylist?: VideoPlaylistEntry[]) => void;
  onUpdatePlaylist: (nextPlaylist: VideoPlaylistEntry[]) => void;
}

export const VideoRoomPlaylistDrawer: React.FC<VideoRoomPlaylistDrawerProps> = ({
  open,
  canManage,
  currentVideoId,
  playlist,
  onClose,
  onPlayVideo,
  onUpdatePlaylist,
}) => {
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<VideoPlaylistEntry[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  if (!open) return null;

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = query.trim();
    if (!clean) return;
    setSearching(true);
    setNotice(null);
    try {
      const resp = await apiFetch(`/api/youtube/search?q=${encodeURIComponent(clean)}`);
      const data = (await resp.json()) as {
        ok?: boolean;
        configured?: boolean;
        items?: VideoPlaylistEntry[];
        message?: string;
      };
      if (resp.ok && data.ok) {
        setResults(Array.isArray(data.items) ? data.items : []);
        if (data.message) setNotice(data.message);
        else if (!data.items || data.items.length === 0) setNotice('No embeddable videos found.');
      } else {
        setNotice('Search unavailable right now.');
      }
    } catch {
      setNotice('Unable to reach YouTube search.');
    } finally {
      setSearching(false);
    }
  };

  const addToQueue = (item: VideoPlaylistEntry, playNow = false) => {
    if (!canManage) return;
    const exists = playlist.some((p) => p.videoId === item.videoId);
    const nextQueue = exists ? playlist : [...playlist, item];
    if (playNow) {
      onPlayVideo(item, nextQueue);
    } else {
      onUpdatePlaylist(nextQueue);
    }
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    if (!canManage) return;
    const target = idx + dir;
    if (target < 0 || target >= playlist.length) return;
    const next = [...playlist];
    const tmp = next[idx];
    next[idx] = next[target];
    next[target] = tmp;
    onUpdatePlaylist(next);
  };

  const removeItem = (idx: number) => {
    if (!canManage) return;
    const next = playlist.filter((_, i) => i !== idx);
    onUpdatePlaylist(next);
  };

  const skipNext = () => {
    if (!canManage || playlist.length === 0) return;
    const curIdx = playlist.findIndex((p) => p.videoId === currentVideoId);
    const nextIdx = curIdx >= 0 ? (curIdx + 1) % playlist.length : 0;
    onPlayVideo(playlist[nextIdx], playlist);
  };

  return (
    <div className="absolute inset-0 z-30 flex flex-col bg-[#120A22]/96 text-white backdrop-blur-md">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
        <div className="flex items-center gap-2">
          <ListMusic className="h-4 w-4 text-amber-300" />
          <span className="text-xs font-black tracking-wide">
            Playlist Queue ({playlist.length})
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {canManage && playlist.length > 0 && (
            <button
              type="button"
              onClick={skipNext}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 px-2 py-1 text-[10.5px] font-bold text-amber-200 hover:bg-amber-500/35"
            >
              <SkipForward className="h-3 w-3" />
              <span>Next</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close playlist"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Search (Owner & Admin Only) */}
      {canManage ? (
        <form onSubmit={(e) => void handleSearch(e)} className="flex items-center gap-1.5 border-b border-white/10 px-3 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-xl border border-white/15 bg-black/40 px-2.5 py-1.5">
            <Search className="h-3.5 w-3.5 shrink-0 text-purple-300" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search YouTube videos..."
              className="min-w-0 flex-1 bg-transparent text-[11px] text-white placeholder-slate-400 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-amber-500 px-3 text-[11px] font-black text-slate-950 hover:bg-amber-400 disabled:opacity-50"
          >
            {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <span>Search</span>}
          </button>
        </form>
      ) : (
        <div className="border-b border-white/10 px-3 py-1.5 text-[10.5px] text-purple-200/75">
          View-only mode · Room Owner and Admins manage the playlist.
        </div>
      )}

      {/* Scrollable Results & Queue */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-2.5">
        {notice && (
          <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-2.5 py-1.5 text-[10.5px] text-amber-200">
            {notice}
          </div>
        )}

        {results.length > 0 && canManage && (
          <div className="space-y-1.5">
            <p className="text-[10px] font-black uppercase tracking-wider text-purple-200/70">
              Search Results
            </p>
            {results.map((item) => (
              <div
                key={item.videoId}
                className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-1.5"
              >
                {item.thumbnailUrl ? (
                  <img
                    src={item.thumbnailUrl}
                    alt=""
                    className="h-10 w-16 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-16 shrink-0 items-center justify-center rounded-lg bg-purple-900/50">
                    <Play className="h-3.5 w-3.5 text-amber-300" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="line-clamp-1 text-[11px] font-bold text-white">{item.title}</div>
                  {item.channelTitle && (
                    <div className="truncate text-[9.5px] text-slate-400">{item.channelTitle}</div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => addToQueue(item, true)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/25 text-emerald-200 hover:bg-emerald-500/40"
                  title="Play now"
                >
                  <Play className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => addToQueue(item, false)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/25 text-amber-200 hover:bg-amber-500/40"
                  title="Add to queue"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-1.5">
          <p className="text-[10px] font-black uppercase tracking-wider text-purple-200/70">
            Upcoming Queue
          </p>
          {playlist.length === 0 ? (
            <p className="py-4 text-center text-[11px] text-slate-400">
              {canManage ? 'Search YouTube above to build the room playlist.' : 'No videos queued yet.'}
            </p>
          ) : (
            playlist.map((entry, idx) => {
              const isCurrent = entry.videoId === currentVideoId;
              return (
                <div
                  key={`${entry.videoId}-${idx}`}
                  className={`flex items-center gap-2 rounded-xl border p-1.5 ${
                    isCurrent
                      ? 'border-amber-400/60 bg-amber-500/15'
                      : 'border-white/10 bg-white/[0.03]'
                  }`}
                >
                  <span className="w-4 shrink-0 text-center font-mono text-[10px] font-bold text-slate-400">
                    {idx + 1}
                  </span>
                  {entry.thumbnailUrl && (
                    <img
                      src={entry.thumbnailUrl}
                      alt=""
                      className="h-9 w-14 shrink-0 rounded-lg object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-1 text-[11px] font-bold text-white">{entry.title}</div>
                    {entry.addedBy && (
                      <div className="truncate text-[9.5px] text-slate-400">Added by {entry.addedBy}</div>
                    )}
                  </div>
                  {canManage && (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onPlayVideo(entry, playlist)}
                        className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-500/20 text-emerald-200"
                        title="Play"
                      >
                        <Play className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItem(idx, -1)}
                        disabled={idx === 0}
                        className="flex h-6 w-6 items-center justify-center rounded-md bg-white/10 text-slate-200 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItem(idx, 1)}
                        disabled={idx === playlist.length - 1}
                        className="flex h-6 w-6 items-center justify-center rounded-md bg-white/10 text-slate-200 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        className="flex h-6 w-6 items-center justify-center rounded-md bg-rose-500/20 text-rose-200"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
