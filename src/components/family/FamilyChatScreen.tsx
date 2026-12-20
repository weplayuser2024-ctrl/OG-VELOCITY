import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  Crown,
  Gift,
  Home,
  ImagePlus,
  Mic,
  Pause,
  Play,
  Plus,
  Send,
  Settings,
  Smile,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import type { VirtualGift } from '../../types';
import { apiFetch } from '../../utils/apiClient';
import { formatCompactNumber } from '../../utils/numberFormat';
import { uploadAudioAsset, uploadImageAsset } from '../../utils/mediaUpload';
import { ogRealtime } from '../../utils/realtimeClient';
import { FamilySignBadge } from './FamilySignBadge';
import {
  DEFAULT_FAMILY_EMBLEM,
  getRoleMeta,
  type FamilyMemberRow,
  type FamilyMessageRow,
  type FamilySummary,
} from './familyTypes';

const QUICK_EMOJIS = [
  '❤️', '🔥', '😂', '😍', '👑', '🎉', '✨', '🌹',
  '👏', '🤝', '💎', '🙏', '🥳', '💯', '😎', '🫶',
];

interface FamilyChatScreenProps {
  currentUserUid?: string;
  authToken?: string | null;
  gifts: VirtualGift[];
  unreadBadgeCount?: number;
  onBack: () => void;
  onOpenFamilyHome: () => void;
  onOpenFamilySettings: () => void;
  onInspectUser?: (uid: string) => void;
  onRefreshAccount?: () => void;
}

const VoiceMessagePlayer: React.FC<{ url: string; label?: string }> = ({ url, label }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);

  const toggle = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
  };

  return (
    <div className="inline-flex items-center gap-2 rounded-xl border border-[#292D40] bg-[#171B29] px-3 py-2 text-xs text-white">
      <button
        type="button"
        onClick={toggle}
        className="flex h-7 w-7 items-center justify-center rounded-full bg-[#8B5CF6] text-white"
      >
        {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="ml-0.5 h-3.5 w-3.5" />}
      </button>
      <span className="font-semibold text-white">{label || 'Voice message'}</span>
      <audio
        ref={audioRef}
        src={url}
        preload="none"
        onEnded={() => setPlaying(false)}
        onPause={() => setPlaying(false)}
      />
    </div>
  );
};

export const FamilyChatScreen: React.FC<FamilyChatScreenProps> = ({
  currentUserUid,
  authToken = null,
  gifts,
  unreadBadgeCount = 0,
  onBack,
  onOpenFamilyHome,
  onOpenFamilySettings,
  onInspectUser,
  onRefreshAccount,
}) => {
  const [family, setFamily] = useState<FamilySummary | null>(null);
  const [members, setMembers] = useState<FamilyMemberRow[]>([]);
  const [messages, setMessages] = useState<FamilyMessageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showGift, setShowGift] = useState(false);
  const [targetUid, setTargetUid] = useState('');
  const [giftQty, setGiftQty] = useState(1);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // Voice recording
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const flash = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3000);
  }, []);

  const markReadLocally = useCallback(
    (famId: string, latestId: number) => {
      try {
        localStorage.setItem(`ogv_family_chat_read_${currentUserUid || 'me'}_${famId}`, String(latestId));
      } catch {
        // ignore storage errors
      }
    },
    [currentUserUid]
  );

  const loadChat = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const resp = await apiFetch('/api/family/messages');
        if (resp.status === 403) {
          setAccessDenied(true);
          setMessages([]);
          setFamily(null);
          return;
        }
        const d = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          messages?: FamilyMessageRow[];
          family?: FamilySummary;
          members?: FamilyMemberRow[];
        };
        if (resp.ok && d.ok) {
          setAccessDenied(false);
          const list = Array.isArray(d.messages) ? [...d.messages].reverse() : [];
          setMessages(list);
          if (d.family) {
            setFamily(d.family);
            const latest = list[list.length - 1]?.id ?? 0;
            if (latest > 0) markReadLocally(d.family.id, latest);
          }
          if (Array.isArray(d.members)) {
            setMembers(d.members);
            if (!targetUid && d.members.length > 0) {
              const other = d.members.find((m) => m.userUid !== currentUserUid) || d.members[0];
              setTargetUid(other.userUid);
            }
          }
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [currentUserUid, markReadLocally, targetUid]
  );

  useEffect(() => {
    void loadChat(false);
  }, [loadChat]);

  useEffect(() => {
    const unsub = ogRealtime.subscribe((evt) => {
      if (evt.type === 'family:updated') {
        void loadChat(true);
      }
    });
    return () => unsub();
  }, [loadChat]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    };
  }, []);

  const handleSendText = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = text.trim();
    if (!clean || sending) return;
    setSending(true);
    try {
      const resp = await apiFetch('/api/family/messages', {
        method: 'POST',
        body: JSON.stringify({ kind: 'text', body: clean }),
      });
      const d = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !d.ok) {
        flash(d.error || 'Could not send message.');
        return;
      }
      setText('');
      setShowEmoji(false);
      await loadChat(true);
    } finally {
      setSending(false);
    }
  };

  const handlePickImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingMedia(true);
    try {
      const uploadedUrl = await uploadImageAsset(file, { authToken: authToken || undefined });
      const resp = await apiFetch('/api/family/messages', {
        method: 'POST',
        body: JSON.stringify({ kind: 'image', body: 'Photo', imageUrl: uploadedUrl }),
      });
      const d = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !d.ok) {
        flash(d.error || 'Failed to share photo.');
        return;
      }
      await loadChat(true);
    } catch {
      flash('Image upload failed.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const startVoiceRecording = async () => {
    if (recording || uploadingMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const secs = Math.max(1, recordSeconds);
        setRecording(false);
        setRecordSeconds(0);
        if (blob.size < 200) return;
        setUploadingMedia(true);
        try {
          const uploadedUrl = await uploadAudioAsset(blob, { authToken: authToken || undefined });
          await apiFetch('/api/family/messages', {
            method: 'POST',
            body: JSON.stringify({
              kind: 'voice',
              body: `Voice message (${secs}s)`,
              imageUrl: uploadedUrl,
            }),
          });
          await loadChat(true);
        } catch {
          flash('Could not send voice message.');
        } finally {
          setUploadingMedia(false);
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    } catch {
      flash('Microphone permission is required for voice messages.');
    }
  };

  const stopVoiceRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const handleSendGift = async (giftId: string) => {
    if (!targetUid || sending) return;
    setSending(true);
    try {
      const resp = await apiFetch('/api/family/chat/gift', {
        method: 'POST',
        body: JSON.stringify({ receiverUid: targetUid, giftId, quantity: giftQty }),
      });
      const d = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !d.ok) {
        flash(d.error || 'Could not send gift.');
        return;
      }
      setShowGift(false);
      onRefreshAccount?.();
      await loadChat(true);
    } finally {
      setSending(false);
    }
  };

  if (accessDenied) {
    return (
      <div className="flex min-h-[100dvh] flex-col bg-[#0D111D] text-white">
        <header className="flex items-center gap-2 border-b border-[#292D40] px-3 py-3">
          <button type="button" onClick={onBack} className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-white/5">
            <ChevronLeft className="h-5 w-5" />
          </button>
          <span className="font-display text-sm font-bold">Family Chat</span>
        </header>
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <p className="text-sm font-bold text-white">Family Chat Unavailable</p>
          <p className="mt-1.5 text-xs text-[#9CA3AF]">
            Only current family members can access this private group chat.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="mt-4 rounded-xl bg-[#8B5CF6] px-5 py-2.5 text-xs font-bold text-white"
          >
            Back to Chats
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[75] flex flex-col bg-[#0D111D] text-white">
      {/* Header matching reference image #1 */}
      <header className="flex shrink-0 items-center justify-between border-b border-[#292D40] bg-[#0D111D] px-2.5 pt-[max(0.6rem,env(safe-area-inset-top))] pb-2.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white hover:bg-white/5"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          {unreadBadgeCount > 0 && (
            <span className="rounded-full bg-[#171B29] border border-[#292D40] px-2 py-0.5 font-mono text-[10.5px] font-bold text-white">
              {unreadBadgeCount > 99 ? '99+' : unreadBadgeCount}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenFamilyHome}
          className="flex min-w-0 flex-col items-center px-2"
        >
          <span className="truncate font-display text-sm font-extrabold tracking-wide text-white">
            <span className="text-[#8B5CF6]">OG</span> {family?.name || 'VELOCITY'}
          </span>
          {family && (
            <span className="text-[10px] text-[#9CA3AF]">
              {family.memberCount ?? members.length} members
            </span>
          )}
        </button>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onOpenFamilyHome}
            aria-label="Open Family Page"
            title="Family Page"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-white hover:bg-white/5"
          >
            <Home className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={onOpenFamilySettings}
            aria-label="Family Settings"
            title="Family Settings"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-white hover:bg-white/5"
          >
            <Settings className="h-5 w-5" />
          </button>
        </div>
      </header>

      {notice && (
        <div className="shrink-0 border-b border-[#8B5CF6]/30 bg-[#8B5CF6]/15 px-3 py-1.5 text-center text-xs font-semibold text-violet-200">
          {notice}
        </div>
      )}

      {/* Messages Feed — NO floating Family Business icon/button/banner */}
      <div className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
        {loading ? (
          <div className="py-12 text-center text-xs text-[#9CA3AF]">Loading family chat...</div>
        ) : messages.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#9CA3AF]">
            No messages yet. Say hello to your family!
          </div>
        ) : (
          messages.map((msg) => {
            const roleMeta = getRoleMeta(msg.senderRole);

            // System activeness / notice pill matching reference
            if (msg.kind === 'system' || msg.kind === 'activeness') {
              return (
                <div key={msg.id} className="flex justify-center px-2">
                  <div className="max-w-[92%] rounded-xl border border-[#292D40] bg-[#171B29] px-3.5 py-2 text-center text-[11.5px] leading-snug text-[#9CA3AF]">
                    {msg.body}
                  </div>
                </div>
              );
            }

            // Donation notification card matching reference image #1
            if (msg.kind === 'donation') {
              const [mainLine, plusVal] = msg.body.split('|');
              return (
                <div
                  key={msg.id}
                  className="rounded-xl border border-[#8B5CF6]/55 bg-[#171B29] px-3.5 py-3"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-white">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#8B5CF6] text-white">
                      <Crown className="h-3 w-3" />
                    </span>
                    <span>Donate to the family!</span>
                  </div>
                  <div className="mt-1.5 text-xs text-[#E5E7EB]">{mainLine}</div>
                  {plusVal && (
                    <div className="mt-0.5 font-mono text-xs font-extrabold text-[#F5C451]">{plusVal}</div>
                  )}
                </div>
              );
            }

            return (
              <div key={msg.id} className="flex items-start gap-2.5">
                <button
                  type="button"
                  onClick={() => msg.senderUid && onInspectUser?.(msg.senderUid)}
                  className="shrink-0"
                >
                  <img
                    src={msg.senderAvatar || DEFAULT_FAMILY_EMBLEM}
                    alt=""
                    className="h-9 w-9 rounded-full border border-[#292D40] object-cover"
                  />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-white">{msg.senderName}</span>
                    {msg.senderRole !== 'member' && (
                      <span className={`rounded px-1.5 py-0.5 text-[9.5px] font-extrabold ${roleMeta.badgeClass}`}>
                        {roleMeta.label}
                      </span>
                    )}
                    {family && Number(family.signTier || 0) >= 1 && (
                      <FamilySignBadge text={family.sign} tier={family.signTier} size="xs" />
                    )}
                  </div>

                  {msg.kind === 'gift' && msg.giftData ? (
                    <div className="mt-1.5 overflow-hidden rounded-xl border border-[#8B5CF6]/65 bg-[#171B29]">
                      <div className="flex items-center justify-between gap-2.5 p-3">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-white">
                            Sent {msg.giftData.receiverName} {msg.giftData.giftName} ×{msg.giftData.quantity}
                          </div>
                          <div className="mt-1 text-[11px] text-[#9CA3AF]">
                            Shared love and blessing with the family!
                          </div>
                        </div>
                        {msg.giftData.giftIcon ? (
                          <img
                            src={msg.giftData.giftIcon}
                            alt={msg.giftData.giftName}
                            className="h-12 w-12 shrink-0 rounded-lg object-contain"
                          />
                        ) : (
                          <Sparkles className="h-9 w-9 shrink-0 text-[#F5C451]" />
                        )}
                      </div>
                      <div className="border-t border-[#292D40] bg-[#0D111D]/60 px-3 py-1.5 text-[11px] font-semibold">
                        <span className="text-[#9CA3AF]">Receiver&apos;s </span>
                        <span className="text-[#F5C451]">Gold +{msg.giftData.goldReward.toLocaleString()}</span>
                        <span className="text-[#9CA3AF]">, </span>
                        <span className="text-[#A78BFA]">Charm +{msg.giftData.charmReward.toLocaleString()}</span>
                      </div>
                    </div>
                  ) : msg.kind === 'image' && msg.imageUrl ? (
                    <button
                      type="button"
                      onClick={() => setLightboxUrl(msg.imageUrl || null)}
                      className="mt-1.5 block overflow-hidden rounded-xl border border-[#292D40]"
                    >
                      <img src={msg.imageUrl} alt="Shared" className="max-h-56 w-auto object-cover" />
                    </button>
                  ) : msg.kind === 'voice' && msg.imageUrl ? (
                    <div className="mt-1.5">
                      <VoiceMessagePlayer url={msg.imageUrl} label={msg.body} />
                    </div>
                  ) : (
                    <div className="mt-1 inline-block max-w-[88%] rounded-xl border border-[#292D40] bg-[#171B29] px-3 py-2 text-xs leading-relaxed text-[#E5E7EB]">
                      {msg.body}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Emoji Drawer */}
      {showEmoji && (
        <div className="grid shrink-0 grid-cols-8 gap-1 border-t border-[#292D40] bg-[#171B29] p-2.5">
          {QUICK_EMOJIS.map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => setText((t) => `${t}${em}`)}
              className="rounded-lg py-1.5 text-lg hover:bg-white/10"
            >
              {em}
            </button>
          ))}
        </div>
      )}

      {/* Gift Drawer */}
      {showGift && (
        <div className="shrink-0 space-y-2 border-t border-[#292D40] bg-[#171B29] p-3">
          <div className="flex items-center gap-2">
            <select
              value={targetUid}
              onChange={(e) => setTargetUid(e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-[#292D40] bg-[#0D111D] px-2 py-1.5 text-xs text-white"
            >
              {members.map((m) => (
                <option key={m.userUid} value={m.userUid}>
                  To: {m.displayName || m.publicId || 'Member'}
                </option>
              ))}
            </select>
            <select
              value={giftQty}
              onChange={(e) => setGiftQty(Number(e.target.value))}
              className="rounded-lg border border-[#292D40] bg-[#0D111D] px-2 py-1.5 text-xs text-white"
            >
              {[1, 5, 10, 30].map((q) => (
                <option key={q} value={q}>×{q}</option>
              ))}
            </select>
            <button type="button" onClick={() => setShowGift(false)} className="p-1 text-[#9CA3AF]">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid max-h-40 grid-cols-4 gap-1.5 overflow-y-auto">
            {gifts.slice(0, 12).map((g) => (
              <button
                key={g.id}
                type="button"
                disabled={sending}
                onClick={() => void handleSendGift(g.id)}
                className="flex flex-col items-center rounded-xl border border-[#292D40] bg-[#0D111D] p-2 text-center hover:border-[#8B5CF6]"
              >
                {g.customArtworkUrl ? (
                  <img src={g.customArtworkUrl} alt="" className="h-8 w-8 rounded object-contain" />
                ) : (
                  <Sparkles className="h-6 w-6 text-[#F5C451]" />
                )}
                <span className="mt-1 line-clamp-1 text-[10px] font-semibold text-white">{g.name}</span>
                <span className="font-mono text-[9.5px] text-[#F5C451]">{formatCompactNumber(g.cost)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input Bar matching reference image #1 */}
      <form
        onSubmit={(e) => void handleSendText(e)}
        className="flex shrink-0 items-center gap-2 border-t border-[#292D40] bg-[#0D111D] px-2.5 pt-2 pb-[max(0.6rem,env(safe-area-inset-bottom))]"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => void handlePickImage(e)}
        />
        <button
          type="button"
          onClick={() => (recording ? stopVoiceRecording() : void startVoiceRecording())}
          aria-label={recording ? 'Stop voice recording' : 'Record voice message'}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
            recording ? 'bg-rose-600 text-white' : 'text-[#9CA3AF] hover:bg-white/5 hover:text-white'
          }`}
        >
          {recording ? <Square className="h-4 w-4" /> : <Mic className="h-5 w-5" />}
        </button>

        <div className="flex min-w-0 flex-1 items-center rounded-full border border-[#292D40] bg-[#171B29] pl-3.5 pr-1.5">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              recording ? `Recording ${recordSeconds}s... tap stop` : uploadingMedia ? 'Uploading...' : 'Say something...'
            }
            disabled={recording || uploadingMedia}
            className="min-w-0 flex-1 bg-transparent py-2 text-xs text-white placeholder:text-[#9CA3AF] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              setShowGift(false);
              setShowEmoji((v) => !v);
            }}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#9CA3AF] hover:text-white"
          >
            <Smile className="h-5 w-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowEmoji(false);
            setShowGift((v) => !v);
          }}
          aria-label="Send Family Gift"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#F5C451] hover:bg-white/5"
        >
          <Gift className="h-5 w-5" />
        </button>

        {text.trim() ? (
          <button
            type="submit"
            disabled={sending}
            aria-label="Send message"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#8B5CF6] text-white"
          >
            <Send className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            disabled={uploadingMedia}
            onClick={() => fileInputRef.current?.click()}
            aria-label="Share image"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#9CA3AF] hover:bg-white/5 hover:text-white"
          >
            {uploadingMedia ? <ImagePlus className="h-5 w-5 animate-pulse" /> : <Plus className="h-5 w-5" />}
          </button>
        )}
      </form>

      {/* Image Lightbox */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/90 p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 rounded-full bg-white/10 p-2 text-white"
          >
            <X className="h-5 w-5" />
          </button>
          <img src={lightboxUrl} alt="Preview" className="max-h-[85dvh] max-w-full rounded-xl object-contain" />
        </div>
      )}
    </div>
  );
};
