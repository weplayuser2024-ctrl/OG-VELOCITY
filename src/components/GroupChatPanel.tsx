import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BellOff,
  Bell,
  Camera,
  Check,
  ChevronLeft,
  Crown,
  Flag,
  Gift,
  Image as ImageIcon,
  LogOut,
  Plus,
  Send,
  Settings,
  Shield,
  Smile,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  AvatarConfig,
  FriendRecord,
  GroupChatSummary,
  GroupMemberRecord,
  GroupMessageRecord,
  OgPacketChatCardMeta,
  VirtualGift,
} from '../types';
import { uploadImageAsset } from '../utils/mediaUpload';
import { AvatarCircle } from './AvatarCircle';
import { ImageCropperModal } from './ImageCropperModal';
import { GiftArtwork } from '../graphics/GiftArtwork';
import {
  OgPacketChatCard,
  OgPacketDetailModal,
  OgPacketSendModal,
} from './OgPacketSystem';

export interface GroupChatPanelProps {
  open: boolean;
  authToken?: string | null;
  userProfile: AvatarConfig;
  friends: FriendRecord[];
  gifts: VirtualGift[];
  coins: number;
  initialGroupId?: string | null;
  onClose: () => void;
  onInspectUserById?: (uid: string) => void;
  onOpenMoment?: (momentId: string) => void;
  onOpenShop?: () => void;
  onCoinsUpdated?: () => void;
  onNotify?: (message: string) => void;
}

const QUICK_EMOJIS = ['😀', '😂', '❤️', '🔥', '🎉', '👏', '😍', '🙏', '✨', '👑', '😎', '💯'];

export const GroupChatPanel: React.FC<GroupChatPanelProps> = ({
  open,
  authToken,
  userProfile,
  friends,
  gifts,
  coins,
  initialGroupId = null,
  onClose,
  onInspectUserById,
  onOpenMoment,
  onOpenShop,
  onCoinsUpdated,
  onNotify,
}) => {
  const [groups, setGroups] = useState<GroupChatSummary[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(initialGroupId);
  const [activeGroup, setActiveGroup] = useState<GroupChatSummary | null>(null);
  const [members, setMembers] = useState<GroupMemberRecord[]>([]);
  const [messages, setMessages] = useState<GroupMessageRecord[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [showEmojis, setShowEmojis] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [showOgPacketModal, setShowOgPacketModal] = useState(false);
  const [activeOgPacketId, setActiveOgPacketId] = useState<string | null>(null);
  const [ogPacketOverrides, setOgPacketOverrides] = useState<Record<string, OgPacketChatCardMeta>>({});

  // Create group modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newAvatarUrl, setNewAvatarUrl] = useState<string | null>(null);
  const [selectedInviteUids, setSelectedInviteUids] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  // Group Info / Management drawer
  const [showInfoDrawer, setShowInfoDrawer] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editAvatarUrl, setEditAvatarUrl] = useState<string | null>(null);
  const [savingInfo, setSavingInfo] = useState(false);
  const [showInviteFriendsModal, setShowInviteFriendsModal] = useState(false);
  const [invitePickerUids, setInvitePickerUids] = useState<string[]>([]);

  // Gift modal
  const [showGiftModal, setShowGiftModal] = useState(false);
  const [giftRecipientUid, setGiftRecipientUid] = useState('');
  const [giftSendingId, setGiftSendingId] = useState<string | null>(null);

  // Report modal
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('Inappropriate content');
  const [reportDetails, setReportDetails] = useState('');

  // Image cropper for group avatar
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [cropTarget, setCropTarget] = useState<'create' | 'edit'>('create');

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const apiHeaders = useCallback(
    (json = false): Record<string, string> => ({
      ...(json ? { 'Content-Type': 'application/json' } : {}),
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    }),
    [authToken]
  );

  const fetchGroups = useCallback(async () => {
    setLoadingGroups(true);
    try {
      const resp = await fetch('/api/groups', {
        credentials: 'include',
        headers: apiHeaders(),
      });
      const data = (await resp.json().catch(() => null)) as { ok?: boolean; groups?: GroupChatSummary[] } | null;
      if (resp.ok && data?.ok && Array.isArray(data.groups)) {
        setGroups(data.groups);
      }
    } finally {
      setLoadingGroups(false);
    }
  }, [apiHeaders]);

  const fetchGroupDetail = useCallback(
    async (groupId: string) => {
      setLoadingMessages(true);
      try {
        const [detailResp, msgResp] = await Promise.all([
          fetch(`/api/groups/${encodeURIComponent(groupId)}`, {
            credentials: 'include',
            headers: apiHeaders(),
          }),
          fetch(`/api/groups/${encodeURIComponent(groupId)}/messages`, {
            credentials: 'include',
            headers: apiHeaders(),
          }),
        ]);
        const detail = (await detailResp.json().catch(() => null)) as {
          ok?: boolean;
          group?: GroupChatSummary;
          members?: GroupMemberRecord[];
        } | null;
        const msgData = (await msgResp.json().catch(() => null)) as {
          ok?: boolean;
          messages?: GroupMessageRecord[];
        } | null;

        if (detailResp.ok && detail?.ok && detail.group) {
          setActiveGroup(detail.group);
          setEditName(detail.group.name);
          setEditDesc(detail.group.description || '');
          setEditAvatarUrl(detail.group.avatarUrl || null);
          if (Array.isArray(detail.members)) {
            setMembers(detail.members);
          }
        }
        if (msgResp.ok && msgData?.ok && Array.isArray(msgData.messages)) {
          setMessages(msgData.messages);
        }
      } finally {
        setLoadingMessages(false);
      }
    },
    [apiHeaders]
  );

  useEffect(() => {
    if (!open) return;
    void fetchGroups();
  }, [open, fetchGroups]);

  useEffect(() => {
    if (!open || !activeGroupId) return;
    void fetchGroupDetail(activeGroupId);
  }, [open, activeGroupId, fetchGroupDetail]);

  useEffect(() => {
    if (initialGroupId) setActiveGroupId(initialGroupId);
  }, [initialGroupId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeGroupId]);

  // Listen to realtime WS group events dispatched by App.tsx
  useEffect(() => {
    if (!open) return;
    const onGroupEvent = (e: Event) => {
      const detail = (e as CustomEvent<Record<string, unknown>>).detail;
      if (!detail) return;
      const evType = String(detail.type || '');
      if (evType === 'group:message') {
        const gid = String(detail.groupId || '');
        const gm = detail.message as GroupMessageRecord | undefined;
        if (gm && gid === activeGroupId) {
          setMessages((prev) => (prev.some((m) => m.id === gm.id) ? prev : [...prev, gm]));
        }
        void fetchGroups();
      } else if (evType === 'group:updated') {
        void fetchGroups();
        if (activeGroupId && String(detail.groupId || '') === activeGroupId) {
          void fetchGroupDetail(activeGroupId);
        }
      }
    };
    const onPacketEvent = (e: Event) => {
      const detail = (e as CustomEvent<Record<string, unknown>>).detail;
      if (!detail) return;
      const pkt = detail.packet as OgPacketChatCardMeta | undefined;
      if (pkt?.packetId) {
        setOgPacketOverrides((prev) => ({ ...prev, [pkt.packetId]: pkt }));
      }
    };
    window.addEventListener('og-group-event', onGroupEvent);
    window.addEventListener('og-packet-event', onPacketEvent);
    return () => {
      window.removeEventListener('og-group-event', onGroupEvent);
      window.removeEventListener('og-packet-event', onPacketEvent);
    };
  }, [open, activeGroupId, fetchGroups, fetchGroupDetail]);

  if (!open) return null;

  const selfUids = new Set([userProfile.uid, userProfile.publicId || ''].filter(Boolean));
  const pendingInvites = groups.filter((g) => g.myStatus === 'invited');
  const activeGroups = groups.filter((g) => g.myStatus === 'active');

  const handleAvatarCropConfirm = async (croppedFile: File) => {
    setCropFile(null);
    try {
      const url = await uploadImageAsset(croppedFile, {
        authToken,
        maxDim: 512,
        quality: 0.88,
      });
      if (cropTarget === 'create') {
        setNewAvatarUrl(url);
      } else {
        setEditAvatarUrl(url);
      }
    } catch {
      onNotify?.('Failed to upload group photo.');
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newName.trim().length < 2) {
      onNotify?.('Group name must be at least 2 characters.');
      return;
    }
    setCreating(true);
    try {
      const resp = await fetch('/api/groups', {
        method: 'POST',
        credentials: 'include',
        headers: apiHeaders(true),
        body: JSON.stringify({
          name: newName.trim(),
          description: newDesc.trim() || undefined,
          avatarUrl: newAvatarUrl || undefined,
          memberUids: selectedInviteUids,
        }),
      });
      const data = (await resp.json().catch(() => null)) as { ok?: boolean; group?: GroupChatSummary; error?: string } | null;
      if (!resp.ok || !data?.ok || !data.group) {
        onNotify?.(data?.error || 'Could not create group.');
        return;
      }
      setShowCreateModal(false);
      setNewName('');
      setNewDesc('');
      setNewAvatarUrl(null);
      setSelectedInviteUids([]);
      await fetchGroups();
      setActiveGroupId(data.group.id);
      onNotify?.(`Group "${data.group.name}" created!`);
    } finally {
      setCreating(false);
    }
  };

  const handleRespondInvite = async (groupId: string, accept: boolean) => {
    const resp = await fetch(`/api/groups/${encodeURIComponent(groupId)}/respond`, {
      method: 'POST',
      credentials: 'include',
      headers: apiHeaders(true),
      body: JSON.stringify({ accept }),
    });
    if (resp.ok) {
      onNotify?.(accept ? 'Joined group chat!' : 'Group invitation declined.');
      await fetchGroups();
      if (accept) setActiveGroupId(groupId);
    }
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroupId || !draft.trim() || sending) return;
    setSending(true);
    try {
      const resp = await fetch(`/api/groups/${encodeURIComponent(activeGroupId)}/messages`, {
        method: 'POST',
        credentials: 'include',
        headers: apiHeaders(true),
        body: JSON.stringify({ kind: 'chat', text: draft.trim() }),
      });
      const data = (await resp.json().catch(() => null)) as { ok?: boolean; message?: GroupMessageRecord; error?: string } | null;
      if (resp.ok && data?.ok && data.message) {
        setDraft('');
        setShowEmojis(false);
        setMessages((prev) => (prev.some((m) => m.id === data.message!.id) ? prev : [...prev, data.message!]));
        void fetchGroups();
      } else {
        onNotify?.(data?.error || 'Could not send message.');
      }
    } finally {
      setSending(false);
    }
  };

  const handleUploadGroupPhoto = async (file: File) => {
    if (!activeGroupId) return;
    setUploadingPhoto(true);
    try {
      const url = await uploadImageAsset(file, { authToken, maxDim: 1280, quality: 0.85 });
      const resp = await fetch(`/api/groups/${encodeURIComponent(activeGroupId)}/messages`, {
        method: 'POST',
        credentials: 'include',
        headers: apiHeaders(true),
        body: JSON.stringify({ kind: 'photo', text: '📷 Photo', mediaUrl: url }),
      });
      const data = (await resp.json().catch(() => null)) as { ok?: boolean; message?: GroupMessageRecord } | null;
      if (resp.ok && data?.ok && data.message) {
        setMessages((prev) => (prev.some((m) => m.id === data.message!.id) ? prev : [...prev, data.message!]));
        void fetchGroups();
      }
    } catch {
      onNotify?.('Failed to upload photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSendGroupGift = async (gift: VirtualGift) => {
    if (!activeGroupId || !giftRecipientUid) {
      onNotify?.('Select a group member first.');
      return;
    }
    setGiftSendingId(gift.id);
    try {
      const resp = await fetch(`/api/groups/${encodeURIComponent(activeGroupId)}/gift`, {
        method: 'POST',
        credentials: 'include',
        headers: apiHeaders(true),
        body: JSON.stringify({ recipientUid: giftRecipientUid, giftId: gift.id, quantity: 1 }),
      });
      const data = (await resp.json().catch(() => null)) as { ok?: boolean; message?: GroupMessageRecord; error?: string } | null;
      if (!resp.ok || !data?.ok) {
        onNotify?.(data?.error || 'Could not send gift.');
        return;
      }
      if (data.message) {
        setMessages((prev) => (prev.some((m) => m.id === data.message!.id) ? prev : [...prev, data.message!]));
      }
      setShowGiftModal(false);
      onCoinsUpdated?.();
      onNotify?.(`Sent ${gift.name} in group!`);
    } finally {
      setGiftSendingId(null);
    }
  };

  const handleSaveGroupInfo = async () => {
    if (!activeGroupId || editName.trim().length < 2) return;
    setSavingInfo(true);
    try {
      const resp = await fetch(`/api/groups/${encodeURIComponent(activeGroupId)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: apiHeaders(true),
        body: JSON.stringify({
          name: editName.trim(),
          description: editDesc.trim(),
          avatarUrl: editAvatarUrl,
        }),
      });
      if (resp.ok) {
        onNotify?.('Group info updated.');
        await fetchGroupDetail(activeGroupId);
        await fetchGroups();
      }
    } finally {
      setSavingInfo(false);
    }
  };

  const handleToggleMute = async () => {
    if (!activeGroup) return;
    const next = !activeGroup.muted;
    const resp = await fetch(`/api/groups/${encodeURIComponent(activeGroup.id)}/mute`, {
      method: 'POST',
      credentials: 'include',
      headers: apiHeaders(true),
      body: JSON.stringify({ muted: next }),
    });
    if (resp.ok) {
      setActiveGroup({ ...activeGroup, muted: next });
      setGroups((prev) => prev.map((g) => (g.id === activeGroup.id ? { ...g, muted: next } : g)));
      onNotify?.(next ? 'Group notifications muted.' : 'Group notifications unmuted.');
    }
  };

  const handleLeaveGroup = async () => {
    if (!activeGroup) return;
    const resp = await fetch(`/api/groups/${encodeURIComponent(activeGroup.id)}/leave`, {
      method: 'POST',
      credentials: 'include',
      headers: apiHeaders(true),
    });
    if (resp.ok) {
      onNotify?.(`Left "${activeGroup.name}".`);
      setShowInfoDrawer(false);
      setActiveGroupId(null);
      setActiveGroup(null);
      await fetchGroups();
    }
  };

  const handleInviteMoreFriends = async () => {
    if (!activeGroupId || invitePickerUids.length === 0) return;
    const resp = await fetch(`/api/groups/${encodeURIComponent(activeGroupId)}/invite`, {
      method: 'POST',
      credentials: 'include',
      headers: apiHeaders(true),
      body: JSON.stringify({ memberUids: invitePickerUids }),
    });
    if (resp.ok) {
      onNotify?.('Invitations sent!');
      setShowInviteFriendsModal(false);
      setInvitePickerUids([]);
      await fetchGroupDetail(activeGroupId);
    }
  };

  const handleSetRole = async (targetUid: string, role: 'admin' | 'member') => {
    if (!activeGroupId) return;
    const resp = await fetch(`/api/groups/${encodeURIComponent(activeGroupId)}/members/role`, {
      method: 'POST',
      credentials: 'include',
      headers: apiHeaders(true),
      body: JSON.stringify({ targetUid, role }),
    });
    if (resp.ok) {
      onNotify?.(role === 'admin' ? 'Promoted to Group Admin.' : 'Removed Group Admin role.');
      await fetchGroupDetail(activeGroupId);
    }
  };

  const handleRemoveMember = async (targetUid: string) => {
    if (!activeGroupId) return;
    const resp = await fetch(
      `/api/groups/${encodeURIComponent(activeGroupId)}/members/${encodeURIComponent(targetUid)}`,
      {
        method: 'DELETE',
        credentials: 'include',
        headers: apiHeaders(),
      }
    );
    if (resp.ok) {
      onNotify?.('Member removed from group.');
      await fetchGroupDetail(activeGroupId);
    }
  };

  const handleSubmitReport = async () => {
    if (!activeGroupId) return;
    const resp = await fetch(`/api/groups/${encodeURIComponent(activeGroupId)}/report`, {
      method: 'POST',
      credentials: 'include',
      headers: apiHeaders(true),
      body: JSON.stringify({ reason: reportReason, details: reportDetails }),
    });
    if (resp.ok) {
      onNotify?.('Report submitted confidentially to moderation.');
      setShowReportModal(false);
      setReportDetails('');
    }
  };

  const activeMembersOnly = members.filter((m) => m.status === 'active');
  const otherMembersForGift = activeMembersOnly.filter((m) => !selfUids.has(m.uid) && !selfUids.has(m.publicId));
  const isOwner = activeGroup?.myRole === 'owner';
  const canManage = activeGroup?.myRole === 'owner' || activeGroup?.myRole === 'admin';

  return (
    <div className="fixed inset-0 z-[140] flex flex-col bg-[#F8F6FF] text-slate-900 dark:bg-[#0D1021] dark:text-white">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-violet-100 bg-white/95 px-4 py-3 backdrop-blur-md dark:border-white/10 dark:bg-[#131830]/95">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (activeGroupId) {
                setActiveGroupId(null);
                setActiveGroup(null);
                setShowInfoDrawer(false);
              } else {
                onClose();
              }
            }}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-white/10 dark:text-white"
            aria-label="Back"
          >
            <ChevronLeft className="h-4.5 w-4.5" />
          </button>

          {activeGroup ? (
            <button
              type="button"
              onClick={() => setShowInfoDrawer(true)}
              className="flex min-w-0 items-center gap-2.5 text-left"
            >
              <AvatarCircle
                src={activeGroup.avatarUrl}
                alt={activeGroup.name}
                sizeClass="w-9 h-9"
                fallbackText={activeGroup.name}
              />
              <div className="min-w-0">
                <div className="truncate text-sm font-extrabold">{activeGroup.name}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {activeGroup.memberCount} members · Tap for info
                </div>
              </div>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <Users className="h-4.5 w-4.5 text-violet-600 dark:text-violet-300" />
              <h2 className="font-display text-base font-black">Group Chats</h2>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {activeGroup ? (
            <>
              <button
                type="button"
                onClick={handleToggleMute}
                title={activeGroup.muted ? 'Unmute group' : 'Mute group'}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200"
              >
                {activeGroup.muted ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => setShowInfoDrawer(true)}
                title="Group Info & Members"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200"
              >
                <Settings className="h-4 w-4" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-110"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Group</span>
            </button>
          )}
        </div>
      </header>

      {/* Body: Group List OR Active Group Conversation */}
      {!activeGroupId ? (
        <div className="mx-auto w-full max-w-2xl flex-1 space-y-4 overflow-y-auto p-4">
          {/* Pending Invitations */}
          {pendingInvites.length > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 dark:border-amber-400/25 dark:bg-amber-500/10">
              <div className="mb-2 text-xs font-extrabold text-amber-800 dark:text-amber-200">
                Group Invitations ({pendingInvites.length})
              </div>
              <div className="space-y-2">
                {pendingInvites.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-white p-2.5 shadow-xs dark:bg-[#171B36]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <AvatarCircle src={inv.avatarUrl} alt={inv.name} sizeClass="w-10 h-10" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold">{inv.name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {inv.memberCount} members
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleRespondInvite(inv.id, true)}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRespondInvite(inv.id, false)}
                        className="rounded-lg bg-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 dark:bg-white/10 dark:text-slate-300"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Active Groups */}
          {loadingGroups && activeGroups.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">Loading group chats...</div>
          ) : activeGroups.length === 0 ? (
            <div className="rounded-3xl border border-violet-100 bg-white p-8 text-center shadow-xs dark:border-white/10 dark:bg-[#151932]">
              <Users className="mx-auto h-10 w-10 text-violet-500" />
              <h3 className="mt-3 text-base font-extrabold">No Group Chats Yet</h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Create a group with your friends to chat, share moments, photos &amp; send virtual gifts together.
              </p>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-md"
              >
                <Plus className="h-4 w-4" />
                <span>Create Your First Group</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {activeGroups.map((grp) => (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => setActiveGroupId(grp.id)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-violet-100 bg-white p-3 text-left shadow-xs transition hover:border-violet-300 dark:border-white/10 dark:bg-[#151932] dark:hover:border-violet-400/40"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <AvatarCircle src={grp.avatarUrl} alt={grp.name} sizeClass="w-12 h-12" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-extrabold">{grp.name}</span>
                        {grp.muted && <BellOff className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
                      </div>
                      <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {grp.lastMessagePreview || `${grp.memberCount} members`}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-[10px] font-semibold text-slate-400">
                      {grp.lastMessageAt
                        ? new Date(grp.lastMessageAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : ''}
                    </div>
                    <div className="mt-1 rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-200">
                      {grp.memberCount}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Active Group Conversation */
        <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-2.5 overflow-y-auto px-4 py-3">
            {loadingMessages && messages.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">Loading messages...</div>
            ) : messages.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Say hi to start the group conversation!
              </div>
            ) : (
              messages.map((m) => {
                const isSelf = Boolean(m.isSelf || selfUids.has(m.senderUid) || selfUids.has(m.senderPublicId));
                if (m.kind === 'system') {
                  return (
                    <div key={m.id} className="py-1 text-center">
                      <span className="inline-block rounded-full bg-slate-200/80 px-3 py-1 text-[10.5px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                        {m.text}
                      </span>
                    </div>
                  );
                }

                const meta = (m.metadata && typeof m.metadata === 'object' ? m.metadata : null) as Record<
                  string,
                  unknown
                > | null;
                const rawPacket =
                  m.kind === 'og_packet' && meta?.ogPacket && typeof meta.ogPacket === 'object'
                    ? (meta.ogPacket as OgPacketChatCardMeta)
                    : null;

                if (rawPacket) {
                  const pkt = ogPacketOverrides[rawPacket.packetId] ?? rawPacket;
                  return (
                    <div key={m.id} className={`flex items-end gap-2 ${isSelf ? 'justify-end' : 'justify-start'}`}>
                      {!isSelf && (
                        <AvatarCircle
                          src={m.senderPhotoUrl}
                          alt={m.senderName}
                          sizeClass="w-8 h-8"
                          onClick={() => onInspectUserById?.(m.senderPublicId || m.senderUid)}
                          className="cursor-pointer"
                        />
                      )}
                      <div className="flex flex-col gap-1">
                        {!isSelf && (
                          <div className="pl-1 text-[10.5px] font-extrabold text-violet-600 dark:text-violet-300">
                            {m.senderName}
                          </div>
                        )}
                        <OgPacketChatCard
                          packet={pkt}
                          onOpen={(selected) => setActiveOgPacketId(selected.packetId)}
                        />
                        <div className="pr-1 text-right text-[9.5px] text-slate-400">
                          {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={m.id} className={`flex items-end gap-2 ${isSelf ? 'justify-end' : 'justify-start'}`}>
                    {!isSelf && (
                      <AvatarCircle
                        src={m.senderPhotoUrl}
                        alt={m.senderName}
                        sizeClass="w-8 h-8"
                        onClick={() => onInspectUserById?.(m.senderPublicId || m.senderUid)}
                        className="cursor-pointer"
                      />
                    )}
                    <div
                      className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 shadow-xs ${
                        isSelf
                          ? 'rounded-br-sm bg-gradient-to-r from-violet-600 to-purple-600 text-white'
                          : 'rounded-bl-sm border border-violet-100 bg-white text-slate-900 dark:border-white/10 dark:bg-[#191F3D] dark:text-white'
                      }`}
                    >
                      {!isSelf && (
                        <div className="mb-0.5 text-[10.5px] font-extrabold text-violet-600 dark:text-violet-300">
                          {m.senderName}
                        </div>
                      )}

                      {m.kind === 'photo' && m.mediaUrl ? (
                        <img
                          src={m.mediaUrl}
                          alt="Group photo"
                          className="max-h-60 rounded-xl object-cover"
                        />
                      ) : m.kind === 'gift' ? (
                        <div className="flex items-center gap-2.5 rounded-xl bg-amber-400/15 p-2">
                          <Gift className="h-5 w-5 shrink-0 text-amber-400" />
                          <div className="text-xs font-bold">{m.text}</div>
                        </div>
                      ) : m.kind === 'moment_share' && meta ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (typeof meta.momentId === 'string') onOpenMoment?.(meta.momentId);
                          }}
                          className="w-full overflow-hidden rounded-xl border border-white/20 bg-black/15 text-left"
                        >
                          {typeof meta.mediaUrl === 'string' && meta.mediaUrl && (
                            <img
                              src={meta.mediaUrl}
                              alt="Shared moment"
                              className="h-32 w-full object-cover"
                            />
                          )}
                          <div className="p-2">
                            <div className="text-[10px] font-bold opacity-80">
                              Shared Moment · {String(meta.authorName || 'User')}
                            </div>
                            <div className="line-clamp-2 text-xs font-semibold">
                              {String(meta.caption || m.text || 'Tap to view Moment')}
                            </div>
                          </div>
                        </button>
                      ) : (
                        <p className="whitespace-pre-wrap break-words text-xs leading-relaxed">{m.text}</p>
                      )}

                      <div className={`mt-1 text-right text-[9.5px] ${isSelf ? 'text-white/75' : 'text-slate-400'}`}>
                        {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {showEmojis && (
            <div className="flex flex-wrap gap-1.5 border-t border-violet-100 bg-white px-3 py-2 dark:border-white/10 dark:bg-[#151932]">
              {QUICK_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setDraft((prev) => prev + em)}
                  className="rounded-lg p-1.5 text-lg hover:bg-violet-50 dark:hover:bg-white/10"
                >
                  {em}
                </button>
              ))}
            </div>
          )}

          {/* Composer */}
          <form
            onSubmit={handleSendText}
            className="flex items-center gap-2 border-t border-violet-100 bg-white px-3 py-2.5 dark:border-white/10 dark:bg-[#131830]"
          >
            <button
              type="button"
              onClick={() => setShowEmojis((v) => !v)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"
              aria-label="Emoji"
            >
              <Smile className="h-4.5 w-4.5" />
            </button>

            <label className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300">
              <ImageIcon className="h-4.5 w-4.5" />
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={uploadingPhoto}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void handleUploadGroupPhoto(f);
                }}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={() => {
                if (otherMembersForGift.length === 0) {
                  onNotify?.('Invite a friend to this group to send gifts.');
                  return;
                }
                setGiftRecipientUid(otherMembersForGift[0].publicId || otherMembersForGift[0].uid);
                setShowGiftModal(true);
              }}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"
              title="Send Virtual Gift to Group Member"
            >
              <Gift className="h-4.5 w-4.5" />
            </button>

            <button
              type="button"
              onClick={() => setShowOgPacketModal(true)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-amber-300/40 bg-red-500/15"
              title="Send OG Packet to Group"
            >
              <img
                src="/assets/packets/og_packet_default.png"
                alt="OG Packet"
                className="h-5 w-5 object-contain"
              />
            </button>

            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={uploadingPhoto ? 'Uploading photo...' : 'Message group...'}
              className="min-w-0 flex-1 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/15 dark:bg-[#0D1021] dark:text-white"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-600 text-white shadow-sm hover:bg-violet-700 disabled:opacity-40"
              aria-label="Send"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      {/* CREATE GROUP MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleCreateGroup}
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-violet-200 bg-white p-5 shadow-2xl dark:border-white/15 dark:bg-[#151932]"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-white/10">
              <h3 className="font-display text-base font-black">Create Group Chat</h3>
              <button type="button" onClick={() => setShowCreateModal(false)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>

            <div className="mt-4 flex flex-col items-center gap-2">
              <label className="relative cursor-pointer">
                <AvatarCircle
                  src={newAvatarUrl}
                  alt={newName || 'Group'}
                  sizeClass="w-20 h-20"
                  borderClass="ring-2 ring-violet-400"
                />
                <span className="absolute right-0 bottom-0 flex h-7 w-7 items-center justify-center rounded-full bg-violet-600 text-white shadow">
                  <Camera className="h-3.5 w-3.5" />
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) {
                      setCropTarget('create');
                      setCropFile(f);
                    }
                  }}
                  className="hidden"
                />
              </label>
              <span className="text-[11px] text-slate-500">Tap to add Group Photo</span>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold">Group Name *</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Velocity Squad"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-white/15 dark:bg-[#0D1021]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">Description (Optional)</label>
                <input
                  type="text"
                  maxLength={200}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="What is this group about?"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-white/15 dark:bg-[#0D1021]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold">
                  Invite Friends ({selectedInviteUids.length} selected)
                </label>
                <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2 dark:border-white/10">
                  {friends.length === 0 ? (
                    <div className="py-3 text-center text-[11px] text-slate-400">No friends added yet.</div>
                  ) : (
                    friends.map((fr) => {
                      const idKey = fr.publicId || fr.uid;
                      const picked = selectedInviteUids.includes(idKey);
                      return (
                        <button
                          key={idKey}
                          type="button"
                          onClick={() =>
                            setSelectedInviteUids((prev) =>
                              picked ? prev.filter((x) => x !== idKey) : [...prev, idKey]
                            )
                          }
                          className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs ${
                            picked ? 'bg-violet-100 dark:bg-violet-500/25' : 'hover:bg-slate-50 dark:hover:bg-white/5'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <AvatarCircle src={fr.photoUrl} alt={fr.name} sizeClass="w-7 h-7" />
                            <span className="font-semibold">{fr.name}</span>
                          </div>
                          {picked && <Check className="h-4 w-4 text-violet-600 dark:text-violet-300" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="flex-1 rounded-xl border border-slate-200 py-2.5 text-xs font-bold dark:border-white/15"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating || newName.trim().length < 2}
                className="flex-1 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 py-2.5 text-xs font-extrabold text-white disabled:opacity-50"
              >
                {creating ? 'Creating...' : 'Create Group'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* GROUP INFO & MEMBER MANAGEMENT DRAWER */}
      {showInfoDrawer && activeGroup && (
        <div className="fixed inset-0 z-[165] flex justify-end bg-black/60 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-sm flex-col overflow-y-auto bg-white p-4 shadow-2xl dark:bg-[#151932]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-white/10">
              <h3 className="font-display text-sm font-black">Group Info &amp; Members</h3>
              <button type="button" onClick={() => setShowInfoDrawer(false)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>

            {canManage ? (
              <div className="mt-4 space-y-2.5 border-b border-slate-200 pb-4 dark:border-white/10">
                <div className="flex items-center gap-3">
                  <label className="relative cursor-pointer">
                    <AvatarCircle src={editAvatarUrl} alt={editName} sizeClass="w-14 h-14" />
                    <span className="absolute right-0 bottom-0 flex h-5 w-5 items-center justify-center rounded-full bg-violet-600 text-white">
                      <Camera className="h-3 w-3" />
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) {
                          setCropTarget('edit');
                          setCropFile(f);
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-white/15 dark:bg-[#0D1021]"
                  />
                </div>
                <input
                  type="text"
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  placeholder="Group description"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-white/15 dark:bg-[#0D1021]"
                />
                <button
                  type="button"
                  disabled={savingInfo}
                  onClick={() => void handleSaveGroupInfo()}
                  className="w-full rounded-xl bg-violet-600 py-2 text-xs font-bold text-white hover:bg-violet-700 disabled:opacity-50"
                >
                  {savingInfo ? 'Saving...' : 'Save Group Info'}
                </button>
              </div>
            ) : (
              <div className="mt-4 flex items-center gap-3 border-b border-slate-200 pb-4 dark:border-white/10">
                <AvatarCircle src={activeGroup.avatarUrl} alt={activeGroup.name} sizeClass="w-14 h-14" />
                <div>
                  <div className="text-sm font-extrabold">{activeGroup.name}</div>
                  {activeGroup.description && (
                    <div className="text-xs text-slate-500 dark:text-slate-400">{activeGroup.description}</div>
                  )}
                </div>
              </div>
            )}

            <div className="mt-4 flex items-center justify-between">
              <span className="text-xs font-extrabold">Members ({activeMembersOnly.length})</span>
              {canManage && (
                <button
                  type="button"
                  onClick={() => setShowInviteFriendsModal(true)}
                  className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-1 text-[11px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-200"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Invite</span>
                </button>
              )}
            </div>

            <div className="mt-2.5 flex-1 space-y-2">
              {members.map((mem) => {
                const isMemSelf = selfUids.has(mem.uid) || selfUids.has(mem.publicId);
                return (
                  <div
                    key={mem.uid}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-2 dark:border-white/10 dark:bg-white/5"
                  >
                    <button
                      type="button"
                      onClick={() => onInspectUserById?.(mem.publicId || mem.uid)}
                      className="flex min-w-0 items-center gap-2 text-left"
                    >
                      <AvatarCircle src={mem.photoUrl} alt={mem.name} sizeClass="w-9 h-9" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 truncate text-xs font-bold">
                          <span className="truncate">{mem.name}</span>
                          {mem.role === 'owner' && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-500" />}
                          {mem.role === 'admin' && <Shield className="h-3.5 w-3.5 shrink-0 text-violet-500" />}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {mem.status === 'invited' ? 'Invited' : mem.role}
                        </div>
                      </div>
                    </button>

                    {!isMemSelf && mem.role !== 'owner' && (isOwner || (canManage && mem.role === 'member')) && (
                      <div className="flex shrink-0 items-center gap-1">
                        {isOwner && mem.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => void handleSetRole(mem.uid, mem.role === 'admin' ? 'member' : 'admin')}
                            className="rounded-lg bg-violet-100 px-2 py-1 text-[10px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-200"
                          >
                            {mem.role === 'admin' ? 'Demote' : 'Admin'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleRemoveMember(mem.uid)}
                          className="rounded-lg bg-rose-100 p-1.5 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300"
                          title="Remove member"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-4 space-y-2 border-t border-slate-200 pt-3 dark:border-white/10">
              <button
                type="button"
                onClick={() => setShowReportModal(true)}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 py-2 text-xs font-bold text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200"
              >
                <Flag className="h-3.5 w-3.5" />
                <span>Report Group</span>
              </button>
              <button
                type="button"
                onClick={() => void handleLeaveGroup()}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-rose-600 py-2 text-xs font-bold text-white hover:bg-rose-700"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Leave Group</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INVITE MORE FRIENDS MODAL */}
      {showInviteFriendsModal && (
        <div className="fixed inset-0 z-[175] flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white p-4 shadow-2xl dark:bg-[#151932]">
            <div className="flex items-center justify-between pb-3">
              <h4 className="text-sm font-black">Invite Friends</h4>
              <button type="button" onClick={() => setShowInviteFriendsModal(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-56 space-y-1.5 overflow-y-auto">
              {friends
                .filter((f) => !members.some((m) => m.publicId === f.publicId || m.uid === f.uid))
                .map((fr) => {
                  const k = fr.publicId || fr.uid;
                  const picked = invitePickerUids.includes(k);
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() =>
                        setInvitePickerUids((prev) => (picked ? prev.filter((x) => x !== k) : [...prev, k]))
                      }
                      className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs ${
                        picked ? 'bg-violet-100 dark:bg-violet-500/25' : 'hover:bg-slate-50 dark:hover:bg-white/5'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <AvatarCircle src={fr.photoUrl} alt={fr.name} sizeClass="w-8 h-8" />
                        <span className="font-bold">{fr.name}</span>
                      </div>
                      {picked && <Check className="h-4 w-4 text-violet-600" />}
                    </button>
                  );
                })}
            </div>
            <button
              type="button"
              disabled={invitePickerUids.length === 0}
              onClick={() => void handleInviteMoreFriends()}
              className="mt-4 w-full rounded-xl bg-violet-600 py-2.5 text-xs font-extrabold text-white disabled:opacity-45"
            >
              Send Invites ({invitePickerUids.length})
            </button>
          </div>
        </div>
      )}

      {/* GROUP GIFT MODAL */}
      {showGiftModal && (
        <div className="fixed inset-0 z-[175] flex items-end justify-center bg-black/70 sm:items-center p-3">
          <div className="w-full max-w-md rounded-3xl bg-white p-4 shadow-2xl dark:bg-[#151932]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-white/10">
              <div>
                <h4 className="text-sm font-black">Send Virtual Gift</h4>
                <p className="text-[11px] text-slate-500">Balance: {coins.toLocaleString()} coins</p>
              </div>
              <button type="button" onClick={() => setShowGiftModal(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3">
              <label className="mb-1 block text-[11px] font-bold">Recipient Member</label>
              <select
                value={giftRecipientUid}
                onChange={(e) => setGiftRecipientUid(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-white/15 dark:bg-[#0D1021]"
              >
                {otherMembersForGift.map((m) => (
                  <option key={m.uid} value={m.publicId || m.uid}>
                    {m.name} (ID: {m.publicId})
                  </option>
                ))}
              </select>
            </div>
            <div className="mt-3 grid max-h-60 grid-cols-3 gap-2 overflow-y-auto">
              {gifts.slice(0, 18).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  disabled={giftSendingId === g.id || coins < g.cost}
                  onClick={() => void handleSendGroupGift(g)}
                  className="flex flex-col items-center rounded-2xl border border-violet-100 bg-violet-50/50 p-2 text-center hover:border-violet-400 disabled:opacity-45 dark:border-white/10 dark:bg-white/5"
                >
                  <GiftArtwork giftId={g.id} gift={g} size={40} />
                  <div className="mt-1 line-clamp-1 text-[10.5px] font-bold">{g.name}</div>
                  <div className="text-[10px] font-extrabold text-amber-600 dark:text-amber-300">
                    {g.cost.toLocaleString()}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* REPORT GROUP MODAL */}
      {showReportModal && (
        <div className="fixed inset-0 z-[175] flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white p-4 shadow-2xl dark:bg-[#151932]">
            <div className="flex items-center justify-between pb-3">
              <h4 className="text-sm font-black">Report Group</h4>
              <button type="button" onClick={() => setShowReportModal(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-white/15 dark:bg-[#0D1021]"
            >
              <option>Abusive language</option>
              <option>Harassment</option>
              <option>Inappropriate content</option>
              <option>Fraud or scam</option>
              <option>Spam</option>
              <option>Other</option>
            </select>
            <textarea
              rows={3}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Optional details for moderation team..."
              className="mt-2.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-white/15 dark:bg-[#0D1021]"
            />
            <button
              type="button"
              onClick={() => void handleSubmitReport()}
              className="mt-3 w-full rounded-xl bg-rose-600 py-2.5 text-xs font-extrabold text-white"
            >
              Submit Report
            </button>
          </div>
        </div>
      )}

      {/* GROUP AVATAR CROPPER */}
      <ImageCropperModal
        open={Boolean(cropFile)}
        file={cropFile}
        mode="avatar"
        title="Crop Group Photo"
        onCancel={() => setCropFile(null)}
        onConfirm={(f) => void handleAvatarCropConfirm(f)}
      />

      {/* OG PACKET SEND & DETAIL MODALS */}
      {activeGroupId && (
        <OgPacketSendModal
          open={showOgPacketModal}
          defaultContext="group_chat"
          groupId={activeGroupId}
          groupName={activeGroup?.name || 'Group Chat'}
          onClose={() => setShowOgPacketModal(false)}
          onOpenShop={() => {
            setShowOgPacketModal(false);
            onOpenShop?.();
          }}
          onSent={(packet) => {
            setOgPacketOverrides((prev) => ({ ...prev, [packet.packetId]: packet }));
            onNotify?.('OG Packet sent to group!');
            if (activeGroupId) void fetchGroupDetail(activeGroupId);
          }}
        />
      )}

      <OgPacketDetailModal
        packetId={activeOgPacketId}
        onClose={() => setActiveOgPacketId(null)}
        onClaimed={(detail) => {
          setOgPacketOverrides((prev) => ({
            ...prev,
            [detail.packet.packetId]: detail.packet,
          }));
          onCoinsUpdated?.();
          if (activeGroupId) void fetchGroupDetail(activeGroupId);
        }}
      />
    </div>
  );
};

export default GroupChatPanel;
