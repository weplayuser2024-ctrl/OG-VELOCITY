import React, { useEffect, useState } from 'react';
import { Check, Search, Send, Share2, Users, X } from 'lucide-react';
import type { FriendRecord, GroupChatSummary } from '../types';
import { AvatarCircle } from './AvatarCircle';

export interface ShareableMomentPayload {
  momentId: string;
  authorUid: string;
  authorName: string;
  authorPhotoUrl?: string | null;
  caption: string;
  mediaUrl?: string | null;
  mediaType?: 'photo' | 'video';
}

interface ShareMomentModalProps {
  moment: ShareableMomentPayload;
  friends: FriendRecord[];
  authToken?: string | null;
  onClose: () => void;
  onShared?: (targetLabel: string) => void;
}

export const ShareMomentModal: React.FC<ShareMomentModalProps> = ({
  moment,
  friends,
  authToken = null,
  onClose,
  onShared,
}) => {
  const [tab, setTab] = useState<'friends' | 'groups'>('friends');
  const [query, setQuery] = useState('');
  const [groups, setGroups] = useState<GroupChatSummary[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [sendingTarget, setSendingTarget] = useState<string | null>(null);
  const [sentTargets, setSentTargets] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  const apiBase = String(import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '');

  useEffect(() => {
    let cancelled = false;
    setLoadingGroups(true);
    fetch(`${apiBase}/api/groups`, {
      credentials: 'include',
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { ok?: boolean; groups?: GroupChatSummary[] } | null) => {
        if (cancelled) return;
        if (d?.ok && Array.isArray(d.groups)) {
          setGroups(d.groups);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingGroups(false);
      });
    return () => {
      cancelled = true;
    };
  }, [apiBase, authToken]);

  const recordShareCount = () => {
    fetch(`${apiBase}/api/moments/${encodeURIComponent(moment.momentId)}/share`, {
      method: 'POST',
      credentials: 'include',
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
    }).catch(() => {});
  };

  const sharePayload = {
    momentId: moment.momentId,
    authorUid: moment.authorUid,
    authorName: moment.authorName,
    caption: moment.caption.slice(0, 220),
    mediaUrl: moment.mediaUrl || null,
    mediaType: moment.mediaType || 'photo',
  };

  const handleShareToFriend = async (friend: FriendRecord) => {
    const peerId = friend.publicId || friend.uid;
    const key = `dm:${peerId}`;
    if (sendingTarget || sentTargets[key]) return;
    setSendingTarget(key);
    setError(null);
    try {
      const resp = await fetch(`${apiBase}/api/messages/dm/${encodeURIComponent(peerId)}`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          kind: 'moment_share',
          body: JSON.stringify(sharePayload),
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        setError(data.error || 'Could not share Moment to this chat.');
        return;
      }
      setSentTargets((prev) => ({ ...prev, [key]: true }));
      recordShareCount();
      onShared?.(friend.name);
    } catch {
      setError('Network error while sharing Moment.');
    } finally {
      setSendingTarget(null);
    }
  };

  const handleShareToGroup = async (group: GroupChatSummary) => {
    const key = `group:${group.id}`;
    if (sendingTarget || sentTargets[key]) return;
    setSendingTarget(key);
    setError(null);
    try {
      const resp = await fetch(`${apiBase}/api/groups/${encodeURIComponent(group.id)}/messages`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          kind: 'moment_share',
          body: sharePayload.caption || 'Shared a Moment',
          mediaUrl: sharePayload.mediaUrl,
          metadata: sharePayload,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        setError(data.error || 'Could not share Moment to this group.');
        return;
      }
      setSentTargets((prev) => ({ ...prev, [key]: true }));
      recordShareCount();
      onShared?.(group.name);
    } catch {
      setError('Network error while sharing Moment.');
    } finally {
      setSendingTarget(null);
    }
  };

  const q = query.trim().toLowerCase();
  const filteredFriends = friends.filter(
    (f) => !q || f.name.toLowerCase().includes(q) || (f.publicId || f.uid).toLowerCase().includes(q)
  );
  const filteredGroups = groups.filter((g) => !q || g.name.toLowerCase().includes(q));

  return (
    <div
      role="presentation"
      onClick={onClose}
      className="fixed inset-0 z-[130] flex items-end justify-center bg-black/60 p-3 backdrop-blur-xs sm:items-center"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[84dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-violet-200 bg-white text-slate-900 shadow-2xl dark:border-white/15 dark:bg-[#11162B] dark:text-white"
      >
        <div className="flex items-center justify-between border-b border-violet-100 px-4 py-3 dark:border-white/10">
          <div className="flex items-center gap-2">
            <Share2 className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            <h3 className="font-display text-sm font-extrabold">Share Moment</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Compact Moment Preview */}
        <div className="mx-4 mt-3 flex items-center gap-3 rounded-2xl border border-violet-100 bg-violet-50/60 p-2.5 dark:border-white/10 dark:bg-white/5">
          {moment.mediaUrl ? (
            <img
              src={moment.mediaUrl}
              alt={moment.caption || 'Moment'}
              className="h-12 w-12 shrink-0 rounded-xl object-cover"
            />
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white">
              <Share2 className="h-5 w-5" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate text-[11px] font-extrabold text-violet-700 dark:text-violet-300">
              {moment.authorName}
            </div>
            <p className="line-clamp-2 text-xs text-slate-700 dark:text-slate-200">
              {moment.caption || 'Shared Moment'}
            </p>
          </div>
        </div>

        {/* Target Switcher */}
        <div className="mx-4 mt-3 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-white/5">
          <button
            type="button"
            onClick={() => setTab('friends')}
            className={`rounded-lg py-1.5 text-xs font-bold transition ${
              tab === 'friends'
                ? 'bg-violet-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            Personal Chats ({friends.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('groups')}
            className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-bold transition ${
              tab === 'groups'
                ? 'bg-violet-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Groups ({groups.length})</span>
          </button>
        </div>

        {/* Search */}
        <div className="mx-4 mt-2.5 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-white/5">
          <Search className="h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tab === 'friends' ? 'Search friends...' : 'Search groups...'}
            className="w-full bg-transparent text-xs text-slate-900 placeholder-slate-400 focus:outline-none dark:text-white"
          />
        </div>

        {error && (
          <div className="mx-4 mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-700 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-200">
            {error}
          </div>
        )}

        {/* List */}
        <div className="mt-2.5 flex-1 space-y-1.5 overflow-y-auto px-4 pb-4">
          {tab === 'friends' ? (
            filteredFriends.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No matching friends to share with.
              </p>
            ) : (
              filteredFriends.map((fr) => {
                const peerId = fr.publicId || fr.uid;
                const key = `dm:${peerId}`;
                const isSent = Boolean(sentTargets[key]);
                const isSending = sendingTarget === key;
                return (
                  <div
                    key={peerId}
                    className="flex items-center justify-between gap-2.5 rounded-2xl border border-slate-100 bg-slate-50/70 px-3 py-2 dark:border-white/10 dark:bg-white/5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <AvatarCircle src={fr.photoUrl} alt={fr.name} fallbackText={fr.name} sizeClass="h-9 w-9" online={fr.online} />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-slate-900 dark:text-white">
                          {fr.name}
                        </div>
                        <div className="font-mono-tabular text-[10px] text-slate-500 dark:text-slate-400">
                          ID: {peerId}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isSent || isSending}
                      onClick={() => void handleShareToFriend(fr)}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                        isSent
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                          : 'bg-violet-600 text-white hover:bg-violet-500 disabled:opacity-50'
                      }`}
                    >
                      {isSent ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Sent</span>
                        </>
                      ) : (
                        <>
                          <Send className="h-3 w-3" />
                          <span>{isSending ? '...' : 'Send'}</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })
            )
          ) : loadingGroups ? (
            <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Loading your groups...
            </p>
          ) : filteredGroups.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No joined groups yet. Create or join a group in Chat first.
            </p>
          ) : (
            filteredGroups.map((gr) => {
              const key = `group:${gr.id}`;
              const isSent = Boolean(sentTargets[key]);
              const isSending = sendingTarget === key;
              return (
                <div
                  key={gr.id}
                  className="flex items-center justify-between gap-2.5 rounded-2xl border border-slate-100 bg-slate-50/70 px-3 py-2 dark:border-white/10 dark:bg-white/5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <AvatarCircle src={gr.avatarUrl} alt={gr.name} fallbackText={gr.name} sizeClass="h-9 w-9" />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-slate-900 dark:text-white">
                        {gr.name}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        {gr.memberCount} members
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isSent || isSending}
                    onClick={() => void handleShareToGroup(gr)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      isSent
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                        : 'bg-violet-600 text-white hover:bg-violet-500 disabled:opacity-50'
                    }`}
                  >
                    {isSent ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>Sent</span>
                      </>
                    ) : (
                      <>
                        <Send className="h-3 w-3" />
                        <span>{isSending ? '...' : 'Send'}</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
