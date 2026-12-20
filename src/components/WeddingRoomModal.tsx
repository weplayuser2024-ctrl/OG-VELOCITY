import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  Clock,
  Crown,
  Gift,
  Heart,
  Lock,
  Mic,
  MicOff,
  Send,
  Sparkles,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { VIRTUAL_GIFTS } from '../data/zayroData';
import { AvatarArt } from '../graphics/AvatarArt';
import { RingSpriteArt, ZayroCoinArt } from '../graphics/SpriteArtwork';
import type { AvatarConfig, FriendRecord, VirtualGift } from '../types';
import { LiveKitVoiceController } from '../utils/livekitVoice';
import { formatCompactNumber } from '../utils/numberFormat';
import { ogRealtime } from '../utils/realtimeClient';

export interface WeddingVenueDef {
  id: string;
  name: string;
  subtitle: string;
  accentFrom: string;
  accentTo: string;
  badgeText: string;
}

export interface WeddingGuestMeta {
  uid: string;
  publicId: string;
  name: string;
  photoUrl: string | null;
}

export interface WeddingSeatState {
  seatIndex: number;
  role: 'partner_a' | 'partner_b' | 'guest';
  occupantUid: string | null;
  occupantPublicId: string | null;
  occupantName: string | null;
  occupantPhotoUrl: string | null;
  occupantFrameId: string | null;
  isMuted: boolean;
}

export interface WeddingChatMessage {
  id: string;
  senderUid: string;
  senderPublicId: string;
  senderName: string;
  senderPhotoUrl: string | null;
  body: string;
  kind: 'chat' | 'gift' | 'system';
  createdAt: string;
}

export interface WeddingBookingClient {
  id: string;
  venueId: string;
  roomId: string;
  title: string;
  partnerAUid: string;
  partnerAPublicId: string;
  partnerAName: string;
  partnerAPhotoUrl: string | null;
  partnerAFrameId: string | null;
  partnerBUid: string;
  partnerBPublicId: string;
  partnerBName: string;
  partnerBPhotoUrl: string | null;
  partnerBFrameId: string | null;
  ringNumber: number;
  ringName: string;
  startsAt: string;
  endsAt: string;
  status: 'scheduled' | 'live' | 'ended' | 'cancelled';
  invitedGuestUids: string[];
  invitedGuestsMeta: WeddingGuestMeta[];
  ringExchangeA: boolean;
  ringExchangeB: boolean;
  ringExchangedAt: string | null;
  reminderSent: boolean;
  giftTotalCoins: number;
  chatMessages: WeddingChatMessage[];
  seats: WeddingSeatState[];
  createdAt: string;
  updatedAt: string;
}

interface WeddingRoomPanelProps {
  authToken?: string | null;
  userProfile?: AvatarConfig | null;
  currentUserUid?: string;
  currentUserPublicId?: string;
  friends?: FriendRecord[];
  gifts?: VirtualGift[];
  coins?: number;
  onInspectUserById?: (uid: string) => void;
  onRewardsUpdated?: () => void;
  onSwitchToRingCeremony?: () => void;
}

function formatHms(ms: number): string {
  const safe = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDateTimeShort(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildAvatarConfig(
  uid: string,
  name: string,
  photoUrl?: string | null,
  frameId?: string | null
): AvatarConfig {
  return {
    id: `wed-av-${uid}`,
    uid,
    publicId: uid,
    name: name || 'Guest',
    handle: `@${(name || 'guest').toLowerCase().replace(/\s+/g, '')}`,
    photoUrl: photoUrl || undefined,
    equippedFrameId: frameId ?? null,
    gender: 'Other',
    skinTone: '#F2C6A0',
    hairColor: '#1E1B4B',
    robeColor: '#EC4899',
    accentColor: '#FBBF24',
    ornament: 'crown',
  };
}

export const WeddingRoomPanel: React.FC<WeddingRoomPanelProps> = ({
  authToken,
  userProfile,
  currentUserUid,
  currentUserPublicId,
  friends = [],
  gifts = VIRTUAL_GIFTS,
  coins = 0,
  onInspectUserById,
  onRewardsUpdated,
  onSwitchToRingCeremony,
}) => {
  const myId = currentUserPublicId || userProfile?.publicId || currentUserUid || '';
  const hasActiveCp = Boolean(userProfile?.cpPartner);

  const [venues, setVenues] = useState<WeddingVenueDef[]>([
    {
      id: 'royal-palace',
      name: 'Royal Gold Palace',
      subtitle: 'Imperial golden chandeliers & crimson velvet aisle',
      accentFrom: '#8E1747',
      accentTo: '#D99A2B',
      badgeText: 'ROYAL HALL',
    },
    {
      id: 'starlight-chapel',
      name: 'Starlight Crystal Chapel',
      subtitle: 'Midnight sapphire dome with crystal arches',
      accentFrom: '#1D2B64',
      accentTo: '#5C3D99',
      badgeText: 'STARLIGHT',
    },
    {
      id: 'rose-garden',
      name: 'Rose Blossom Pavilion',
      subtitle: 'Floating rose petals & champagne floral canopy',
      accentFrom: '#7B1E4E',
      accentTo: '#E15A87',
      badgeText: 'ROSE PAVILION',
    },
  ]);
  const [weddings, setWeddings] = useState<WeddingBookingClient[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Server clock offset = serverNowMs - Date.now() (prevents device-clock tampering)
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [tickNowMs, setTickNowMs] = useState(() => Date.now());

  // Booking form state
  const [selectedVenueId, setSelectedVenueId] = useState<string>('royal-palace');
  const [ceremonyTitle, setCeremonyTitle] = useState<string>('');
  const [startMode, setStartMode] = useState<'now' | 'schedule'>('now');
  const [scheduledLocal, setScheduledLocal] = useState<string>(() => {
    const dt = new Date(Date.now() + 30 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  });
  const [selectedGuestIds, setSelectedGuestIds] = useState<string[]>([]);
  const [manualGuestId, setManualGuestId] = useState('');
  const [bookingBusy, setBookingBusy] = useState(false);

  // Active open Wedding Sanctuary modal
  const [activeWeddingId, setActiveWeddingId] = useState<string | null>(null);
  const activeWedding = useMemo(
    () => weddings.find((w) => w.id === activeWeddingId) || null,
    [weddings, activeWeddingId]
  );

  const authHeaders = useMemo(() => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    return headers;
  }, [authToken]);

  const loadWeddings = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    try {
      const res = await fetch('/api/weddings', { headers: authHeaders });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load wedding rooms.');
      if (Array.isArray(data.venues) && data.venues.length > 0) setVenues(data.venues);
      if (Array.isArray(data.weddings)) setWeddings(data.weddings);
      if (typeof data.serverNowMs === 'number') {
        setClockOffsetMs(data.serverNowMs - Date.now());
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load wedding bookings.');
    } finally {
      setLoading(false);
    }
  }, [authToken, authHeaders]);

  useEffect(() => {
    void loadWeddings();
  }, [loadWeddings]);

  // 1s countdown ticker synced to server clock
  useEffect(() => {
    const t = window.setInterval(() => setTickNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  // Subscribe to real-time wedding WS events
  useEffect(() => {
    const unsub = ogRealtime.subscribe((msg) => {
      const type = String(msg.type || '');
      if (!type.startsWith('wedding:')) return;
      if (typeof msg.serverNowMs === 'number') {
        setClockOffsetMs(msg.serverNowMs - Date.now());
      }
      const incoming = msg.booking as WeddingBookingClient | undefined;
      if (incoming && incoming.id) {
        setWeddings((prev) => {
          const exists = prev.some((w) => w.id === incoming.id);
          return exists ? prev.map((w) => (w.id === incoming.id ? incoming : w)) : [incoming, ...prev];
        });
      }
    });
    return () => unsub();
  }, []);

  const serverNowMs = tickNowMs + clockOffsetMs;

  const myActiveOrUpcoming = useMemo(
    () =>
      weddings.find(
        (w) =>
          (w.status === 'live' || w.status === 'scheduled') &&
          (w.partnerAPublicId === myId || w.partnerBPublicId === myId)
      ) || null,
    [weddings, myId]
  );

  const toggleFriendInvite = (publicId: string) => {
    setSelectedGuestIds((prev) =>
      prev.includes(publicId) ? prev.filter((id) => id !== publicId) : [...prev, publicId]
    );
  };

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBookingBusy(true);
    try {
      const allGuests = [...selectedGuestIds];
      const extraIds = manualGuestId
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      for (const id of extraIds) {
        if (!allGuests.includes(id)) allGuests.push(id);
      }

      const startsAtPayload =
        startMode === 'now' ? 'now' : new Date(scheduledLocal).toISOString();

      const res = await fetch('/api/weddings', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          venueId: selectedVenueId,
          title: ceremonyTitle.trim() || undefined,
          startsAt: startsAtPayload,
          guestIdentifiers: allGuests,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not book Wedding Room.');
      if (typeof data.serverNowMs === 'number') {
        setClockOffsetMs(data.serverNowMs - Date.now());
      }
      if (data.booking) {
        setWeddings((prev) => [data.booking, ...prev.filter((w) => w.id !== data.booking.id)]);
        setSuccessMsg(
          data.booking.status === 'live'
            ? 'Wedding Room is LIVE! Entering your private sanctuary...'
            : 'Wedding Room scheduled! Both partners and guests have been notified.'
        );
        if (data.booking.status === 'live') {
          setActiveWeddingId(data.booking.id);
        }
      }
      setCeremonyTitle('');
      setManualGuestId('');
      setSelectedGuestIds([]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Wedding Room booking failed.');
    } finally {
      setBookingBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-amber-300/35 bg-gradient-to-br from-[#2B123C] via-[#19152C] to-[#0D111D] p-5 shadow-2xl">
        <div className="pointer-events-none absolute -top-10 -right-10 h-36 w-36 rounded-full bg-rose-500/20 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-10 -left-10 h-36 w-36 rounded-full bg-amber-400/15 blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-black tracking-wider text-amber-200 uppercase">
              <Crown className="h-3 w-3" />
              <span>CP MALL · ROYAL WEDDING ROOM</span>
            </div>
            <h2 className="mt-1.5 font-display text-lg font-black text-white">
              Virtual Wedding Ceremony &amp; Private Hall
            </h2>
            <p className="mt-0.5 text-xs text-slate-300">
              Reserve a private 3-hour wedding room with live voice, couple thrones, guest seats, gifting &amp; mutual ring exchange.
            </p>
          </div>
          {userProfile?.cpPartner ? (
            <div className="flex items-center gap-2 rounded-2xl border border-rose-300/30 bg-black/35 px-3 py-2">
              <AvatarArt avatar={userProfile} size={34} />
              <RingSpriteArt ringNumber={userProfile.cpPartner.ringNumber} size={28} />
              <AvatarArt
                avatar={buildAvatarConfig(
                  userProfile.cpPartner.partnerUid,
                  userProfile.cpPartner.partnerName,
                  userProfile.cpPartner.partnerPhotoUrl
                )}
                size={34}
              />
            </div>
          ) : (
            <RingSpriteArt ringNumber={1} size={46} />
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-200">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="text-rose-200/80 hover:text-white">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {successMsg && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-200">
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg(null)} className="text-emerald-200/80 hover:text-white">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Active & Upcoming Weddings (For Couple & Invited Guests) */}
      <section className="space-y-2.5 rounded-3xl border border-white/10 bg-[#141126]/90 p-4">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 font-display text-sm font-black text-white">
            <Sparkles className="h-4 w-4 text-amber-300" />
            <span>Your Live &amp; Upcoming Weddings</span>
          </h3>
          <button
            type="button"
            onClick={() => void loadWeddings()}
            className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:bg-white/10"
          >
            {loading ? 'Syncing...' : 'Refresh'}
          </button>
        </div>

        {weddings.length === 0 ? (
          <div className="rounded-2xl border border-white/5 bg-[#0D111D]/80 px-4 py-4 text-center text-xs text-slate-400">
            No scheduled or invited wedding ceremonies yet. Book your 3-hour ceremony below or await an invitation!
          </div>
        ) : (
          <div className="space-y-2.5">
            {weddings.map((w) => {
              const startMs = Date.parse(w.startsAt);
              const endMs = Date.parse(w.endsAt);
              const isLive = w.status === 'live' && serverNowMs < endMs;
              const isScheduled = w.status === 'scheduled' && serverNowMs < endMs;
              const msUntilStart = Math.max(0, startMs - serverNowMs);
              const msRemaining = Math.max(0, endMs - serverNowMs);
              const venue = venues.find((v) => v.id === w.venueId) || venues[0];
              const amPartner = w.partnerAPublicId === myId || w.partnerBPublicId === myId;

              return (
                <div
                  key={w.id}
                  className="rounded-2xl border border-amber-300/25 bg-gradient-to-r from-[#1E1433] via-[#151126] to-[#0D111D] p-3.5 shadow-lg"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                          isLive
                            ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40'
                            : isScheduled
                              ? 'bg-amber-500/20 text-amber-200 border border-amber-400/35'
                              : 'bg-slate-600/30 text-slate-300 border border-white/10'
                        }`}
                      >
                        {isLive ? '● LIVE NOW' : isScheduled ? 'UPCOMING' : 'ENDED'}
                      </span>
                      <span className="text-[10px] font-bold text-amber-200/90">
                        {venue?.name || 'Wedding Hall'}
                      </span>
                      {amPartner && (
                        <span className="rounded-md bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-black text-rose-200">
                          YOUR CEREMONY
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 font-mono-tabular text-[11px] font-black text-amber-200">
                      <Clock className="h-3.5 w-3.5 text-amber-300" />
                      {isLive ? (
                        <span>Ends in {formatHms(msRemaining)}</span>
                      ) : isScheduled ? (
                        <span>Starts in {formatHms(msUntilStart)}</span>
                      ) : (
                        <span>Completed</span>
                      )}
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex items-center -space-x-2">
                        <div className="rounded-full border-2 border-rose-300/80">
                          <AvatarArt
                            avatar={buildAvatarConfig(
                              w.partnerAPublicId,
                              w.partnerAName,
                              w.partnerAPhotoUrl
                            )}
                            size={34}
                          />
                        </div>
                        <div className="rounded-full border-2 border-amber-300/80">
                          <AvatarArt
                            avatar={buildAvatarConfig(
                              w.partnerBPublicId,
                              w.partnerBName,
                              w.partnerBPhotoUrl
                            )}
                            size={34}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="text-xs font-black text-white">{w.title}</div>
                        <div className="text-[11px] text-slate-300">
                          {w.partnerAName} &amp; {w.partnerBName} · {w.invitedGuestsMeta.length} Guests
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {formatDateTimeShort(w.startsAt)} — {formatDateTimeShort(w.endsAt)} (3h max)
                        </div>
                      </div>
                    </div>

                    {isLive ? (
                      <button
                        type="button"
                        onClick={() => setActiveWeddingId(w.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 via-rose-400 to-pink-500 px-4 py-2 text-xs font-black text-slate-950 shadow-lg hover:brightness-105"
                      >
                        <Heart className="h-3.5 w-3.5 fill-slate-950" />
                        <span>Enter Wedding Room</span>
                      </button>
                    ) : isScheduled ? (
                      <div className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-slate-300">
                        <Lock className="h-3 w-3 text-amber-300" />
                        <span>Opens at start time</span>
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Book a Wedding Room Form (Active CP Couples) */}
      {!hasActiveCp ? (
        <div className="rounded-3xl border border-rose-400/30 bg-[#161024]/90 p-5 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-300">
            <Heart className="h-6 w-6" />
          </div>
          <h3 className="mt-2 font-display text-sm font-black text-white">
            Active CP Partnership Required to Book
          </h3>
          <p className="mt-1 text-xs text-slate-300">
            Form a CP partnership in the Ring Ceremony tab first to reserve your private 3-hour Wedding Room. (Invited guests can still join live ceremonies above!)
          </p>
          {onSwitchToRingCeremony && (
            <button
              type="button"
              onClick={onSwitchToRingCeremony}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 px-4 py-2 text-xs font-black text-white shadow-lg"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Go to Ring Ceremony</span>
            </button>
          )}
        </div>
      ) : myActiveOrUpcoming ? (
        <div className="rounded-2xl border border-amber-300/30 bg-amber-400/10 px-4 py-3 text-xs text-amber-100">
          Your couple already has an active or scheduled Wedding Room above. Only one active ceremony slot per couple is allowed at a time.
        </div>
      ) : (
        <form
          onSubmit={handleCreateBooking}
          className="space-y-4 rounded-3xl border border-amber-300/25 bg-[#161126]/95 p-5 shadow-xl"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-black text-white">
                Book Your Private Wedding Room
              </h3>
              <p className="text-[11px] text-slate-400">
                Strict 3-hour server-enforced ceremony window · Ending session never removes your CP
              </p>
            </div>
            <span className="rounded-full border border-amber-300/35 bg-amber-400/15 px-2.5 py-0.5 font-mono-tabular text-[10px] font-black text-amber-200">
              MAX 3 HOURS
            </span>
          </div>

          {/* Venue Selector */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-amber-200">1. Choose Wedding Hall</label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {venues.map((v) => {
                const selected = selectedVenueId === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVenueId(v.id)}
                    style={{
                      background: `linear-gradient(135deg, ${v.accentFrom}44 0%, ${v.accentTo}22 100%)`,
                    }}
                    className={`rounded-2xl border p-3 text-left transition ${
                      selected
                        ? 'border-amber-300 ring-1 ring-amber-300/80 shadow-lg shadow-amber-500/15'
                        : 'border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] font-black tracking-wider text-amber-200 uppercase">
                        {v.badgeText}
                      </span>
                      {selected && <Check className="h-3.5 w-3.5 text-amber-300" />}
                    </div>
                    <div className="mt-1 text-xs font-black text-white">{v.name}</div>
                    <div className="mt-0.5 text-[10px] text-slate-300">{v.subtitle}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Ceremony Title */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-amber-200">2. Ceremony Title</label>
            <input
              type="text"
              maxLength={64}
              value={ceremonyTitle}
              onChange={(e) => setCeremonyTitle(e.target.value)}
              placeholder={`${userProfile?.name || 'Partner'} & ${userProfile?.cpPartner?.partnerName || 'Partner'}'s Royal Wedding`}
              className="w-full rounded-xl border border-white/15 bg-[#0D111D] px-3 py-2 text-xs text-white placeholder:text-slate-500"
            />
          </div>

          {/* Date & Time Selection */}
          <div className="space-y-2">
            <label className="text-[11px] font-bold text-amber-200">
              3. Wedding Date &amp; Start Time (3-Hour Session)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setStartMode('now')}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-black transition ${
                  startMode === 'now'
                    ? 'border-amber-300 bg-amber-400/20 text-amber-100'
                    : 'border-white/10 bg-[#0D111D] text-slate-300'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Start Now (3h)</span>
              </button>
              <button
                type="button"
                onClick={() => setStartMode('schedule')}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-black transition ${
                  startMode === 'schedule'
                    ? 'border-amber-300 bg-amber-400/20 text-amber-100'
                    : 'border-white/10 bg-[#0D111D] text-slate-300'
                }`}
              >
                <Calendar className="h-3.5 w-3.5" />
                <span>Pick Date &amp; Time</span>
              </button>
            </div>
            {startMode === 'schedule' && (
              <div className="space-y-1">
                <input
                  type="datetime-local"
                  required
                  value={scheduledLocal}
                  onChange={(e) => setScheduledLocal(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0D111D] px-3 py-2 text-xs text-white"
                />
                <div className="text-[10px] text-slate-400">
                  Auto-activates at scheduled time &amp; concludes automatically 3 hours later (server-verified).
                </div>
              </div>
            )}
          </div>

          {/* Invite Friends */}
          <div className="space-y-2">
            <label className="flex items-center justify-between text-[11px] font-bold text-amber-200">
              <span>4. Invite Guests (Private Access Only)</span>
              <span className="font-mono-tabular text-[10px] text-slate-400">
                {selectedGuestIds.length} selected
              </span>
            </label>
            {friends.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {friends.slice(0, 16).map((f) => {
                  const id = f.publicId || f.uid;
                  if (id === userProfile?.cpPartner?.partnerUid) return null;
                  const picked = selectedGuestIds.includes(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => toggleFriendInvite(id)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                        picked
                          ? 'border-rose-300 bg-rose-500/25 text-white'
                          : 'border-white/10 bg-[#0D111D] text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <span>{f.name}</span>
                      {picked && <Check className="h-3 w-3 text-rose-200" />}
                    </button>
                  );
                })}
              </div>
            )}
            <input
              type="text"
              value={manualGuestId}
              onChange={(e) => setManualGuestId(e.target.value)}
              placeholder="Optional: Add User IDs separated by commas (e.g. 100002, 100005)"
              className="w-full rounded-xl border border-white/15 bg-[#0D111D] px-3 py-2 text-xs text-white placeholder:text-slate-500"
            />
          </div>

          <button
            type="submit"
            disabled={bookingBusy}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 via-rose-400 to-pink-500 py-3 text-xs font-black text-slate-950 shadow-xl transition hover:brightness-105 disabled:opacity-60"
          >
            <Crown className="h-4 w-4" />
            <span>
              {bookingBusy
                ? 'Reserving Wedding Room...'
                : startMode === 'now'
                  ? 'Launch Private Wedding Room Now (3h)'
                  : 'Schedule Wedding Room (3h)'}
            </span>
          </button>
        </form>
      )}

      {/* Full-Screen Live Private Wedding Room Sanctuary */}
      {activeWedding && (
        <WeddingRoomSanctuaryModal
          booking={activeWedding}
          venues={venues}
          authToken={authToken || ''}
          myId={myId}
          gifts={gifts}
          coins={coins}
          friends={friends}
          clockOffsetMs={clockOffsetMs}
          onSyncClockOffset={setClockOffsetMs}
          onUpdateBooking={(updated) => {
            setWeddings((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
          }}
          onInspectUserById={onInspectUserById}
          onRewardsUpdated={onRewardsUpdated}
          onClose={() => setActiveWeddingId(null)}
        />
      )}
    </div>
  );
};

interface WeddingRoomSanctuaryModalProps {
  booking: WeddingBookingClient;
  venues: WeddingVenueDef[];
  authToken: string;
  myId: string;
  gifts: VirtualGift[];
  coins: number;
  friends: FriendRecord[];
  clockOffsetMs: number;
  onSyncClockOffset: (offset: number) => void;
  onUpdateBooking: (updated: WeddingBookingClient) => void;
  onInspectUserById?: (uid: string) => void;
  onRewardsUpdated?: () => void;
  onClose: () => void;
}

const WeddingRoomSanctuaryModal: React.FC<WeddingRoomSanctuaryModalProps> = ({
  booking,
  venues,
  authToken,
  myId,
  gifts,
  coins,
  friends,
  clockOffsetMs,
  onSyncClockOffset,
  onUpdateBooking,
  onInspectUserById,
  onRewardsUpdated,
  onClose,
}) => {
  const [tickMs, setTickMs] = useState(() => Date.now());
  const [chatInput, setChatInput] = useState('');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteIdInput, setInviteIdInput] = useState('');
  const [showGiftTray, setShowGiftTray] = useState(false);
  const [giftRecipient, setGiftRecipient] = useState<'partner_a' | 'partner_b'>('partner_a');
  const [giftSending, setGiftSending] = useState(false);
  const [showCelebration, setShowCelebration] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [voiceConnected, setVoiceConnected] = useState(false);

  const livekitRef = useRef<LiveKitVoiceController | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const isPartnerA = booking.partnerAPublicId === myId;
  const isPartnerB = booking.partnerBPublicId === myId;
  const isPartner = isPartnerA || isPartnerB;
  const mySeat = booking.seats.find((s) => s.occupantPublicId === myId || s.occupantUid === myId) || null;
  const isSeated = Boolean(mySeat);
  const isMuted = mySeat?.isMuted ?? true;

  const venue = venues.find((v) => v.id === booking.venueId) || venues[0];
  const serverNowMs = tickMs + clockOffsetMs;
  const remainingMs = Math.max(0, Date.parse(booking.endsAt) - serverNowMs);
  const isEnded = booking.status === 'ended' || remainingMs <= 0;

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    }),
    [authToken]
  );

  // Server-synced 1s countdown
  useEffect(() => {
    const t = window.setInterval(() => setTickMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  // Auto-scroll chat on new messages
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [booking.chatMessages.length]);

  // Real-time WebSocket updates for this Wedding Room
  useEffect(() => {
    const unsub = ogRealtime.subscribe((msg) => {
      const type = String(msg.type || '');
      if (msg.bookingId !== booking.id) return;
      if (typeof msg.serverNowMs === 'number') {
        onSyncClockOffset(msg.serverNowMs - Date.now());
      }
      if (msg.booking) {
        onUpdateBooking(msg.booking as WeddingBookingClient);
      }
      if (type === 'wedding:celebration') {
        setShowCelebration(true);
        window.setTimeout(() => setShowCelebration(false), 7500);
      }
      if (type === 'wedding:ended') {
        setStatusNotice(
          String(msg.reason || 'The 3-hour Wedding Room ceremony has concluded. Your CP stays active!')
        );
      }
    });
    return () => unsub();
  }, [booking.id, onSyncClockOffset, onUpdateBooking]);

  // Connect live voice audio (LiveKit SFU) while inside the live Wedding Room
  useEffect(() => {
    if (isEnded || !authToken) return;
    let cancelled = false;
    const ctrl = new LiveKitVoiceController();
    livekitRef.current = ctrl;

    const connectVoice = async () => {
      try {
        const res = await fetch(`/api/rooms/${encodeURIComponent(booking.roomId)}/voice-token`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ roomId: booking.roomId }),
        });
        const data = await res.json();
        if (cancelled || !res.ok) return;
        if (data.provider === 'livekit' && data.url && data.token) {
          await ctrl.connect({
            roomId: booking.roomId,
            url: data.url,
            token: data.token,
            canPublish: Boolean(data.canPublish),
            seated: isSeated,
            muted: isMuted,
            speakerMuted,
            speakerVolume: 1,
            iceServers: Array.isArray(data.iceServers) ? data.iceServers : undefined,
          });
          if (!cancelled) setVoiceConnected(true);
        }
      } catch {
        // Voice connection unavailable in local preview without LiveKit credentials
      }
    };
    void connectVoice();

    return () => {
      cancelled = true;
      setVoiceConnected(false);
      void ctrl.disconnect();
      livekitRef.current = null;
    };
    // Reconnect only when entering/leaving the wedding room or when seat publish permission changes
  }, [booking.roomId, authToken, authHeaders, isEnded, isSeated]);

  // Sync mic/speaker mute state to LiveKit cleanly
  useEffect(() => {
    const ctrl = livekitRef.current;
    if (!ctrl) return;
    void ctrl.setMicMuted(isMuted, isSeated).catch(() => {});
  }, [isSeated, isMuted]);

  useEffect(() => {
    const ctrl = livekitRef.current;
    if (!ctrl) return;
    ctrl.setSpeakerMuted(speakerMuted);
  }, [speakerMuted]);

  // Default gift recipient to the partner that is NOT the sender
  useEffect(() => {
    if (isPartnerA) setGiftRecipient('partner_b');
    else setGiftRecipient('partner_a');
  }, [isPartnerA]);

  const handleSeatAction = async (
    action: 'take' | 'leave' | 'mute' | 'unmute',
    seatIndex?: number
  ) => {
    setStatusNotice(null);
    try {
      const res = await fetch(`/api/weddings/${encodeURIComponent(booking.id)}/seat`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ action, seatIndex }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update seat.');
      if (data.booking) onUpdateBooking(data.booking);
      if (typeof data.serverNowMs === 'number') onSyncClockOffset(data.serverNowMs - Date.now());
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : 'Seat action failed.');
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text) return;
    setChatInput('');
    try {
      const res = await fetch(`/api/weddings/${encodeURIComponent(booking.id)}/chat`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ body: text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send message.');
      if (data.booking) onUpdateBooking(data.booking);
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : 'Message failed.');
    }
  };

  const handleConfirmRingExchange = async () => {
    setStatusNotice(null);
    try {
      const res = await fetch(`/api/weddings/${encodeURIComponent(booking.id)}/confirm-ring`, {
        method: 'POST',
        headers: authHeaders,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not confirm ring exchange.');
      if (data.booking) onUpdateBooking(data.booking);
      if (data.celebrated) {
        setShowCelebration(true);
        window.setTimeout(() => setShowCelebration(false), 7500);
      } else {
        setStatusNotice('Your ring exchange is confirmed! Waiting for your partner to confirm.');
      }
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : 'Ring exchange confirmation failed.');
    }
  };

  const handleInviteGuest = async (identifier: string) => {
    const clean = identifier.trim();
    if (!clean) return;
    try {
      const res = await fetch(`/api/weddings/${encodeURIComponent(booking.id)}/invite`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ identifier: clean }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not invite guest.');
      if (data.booking) onUpdateBooking(data.booking);
      setInviteIdInput('');
      setStatusNotice(`Wedding invitation sent to ${clean}!`);
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : 'Invite failed.');
    }
  };

  const handleSendGift = async (gift: VirtualGift) => {
    if (giftSending) return;
    setGiftSending(true);
    setStatusNotice(null);
    try {
      const res = await fetch(`/api/weddings/${encodeURIComponent(booking.id)}/gift`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          giftId: gift.id,
          recipientTarget: giftRecipient,
          quantity: 1,
          idempotencyKey: `wed-gift-${booking.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not send wedding gift.');
      if (data.booking) onUpdateBooking(data.booking);
      onRewardsUpdated?.();
      setShowGiftTray(false);
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : 'Gift failed.');
    } finally {
      setGiftSending(false);
    }
  };

  const handleEndCeremony = async () => {
    try {
      const res = await fetch(`/api/weddings/${encodeURIComponent(booking.id)}/end`, {
        method: 'POST',
        headers: authHeaders,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not end wedding room.');
      if (data.booking) onUpdateBooking(data.booking);
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : 'End ceremony failed.');
    }
  };

  const coupleSeatA = booking.seats[0];
  const coupleSeatB = booking.seats[1];
  const guestSeats = booking.seats.slice(2, 10);
  const myConfirmed = (isPartnerA && booking.ringExchangeA) || (isPartnerB && booking.ringExchangeB);
  const bothConfirmed = booking.ringExchangeA && booking.ringExchangeB;

  const weddingGifts = useMemo(() => gifts.slice(0, 12), [gifts]);

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col overflow-hidden text-white"
      style={{
        background: `radial-gradient(circle at 50% 10%, ${venue?.accentFrom || '#8E1747'}55 0%, #19152C 48%, #0D111D 100%)`,
      }}
    >
      {/* Full-Screen Mutual Ring Exchange Celebration Animation Overlay */}
      {showCelebration && (
        <div className="pointer-events-none fixed inset-0 z-[90] flex flex-col items-center justify-center overflow-hidden bg-black/45 backdrop-blur-[2px]">
          <div className="relative flex flex-col items-center rounded-3xl border-2 border-amber-300/80 bg-gradient-to-b from-[#3B1248]/95 via-[#1C1232]/95 to-[#0D111D]/95 px-8 py-7 text-center shadow-[0_0_70px_rgba(251,191,36,0.5)] animate-pulse">
            <div className="flex items-center gap-3">
              <Sparkles className="h-6 w-6 text-amber-300" />
              <RingSpriteArt ringNumber={booking.ringNumber} size={64} />
              <Sparkles className="h-6 w-6 text-rose-300" />
            </div>
            <div className="mt-3 font-display text-xl font-black tracking-wide text-amber-200">
              WEDDING VOWS CONFIRMED!
            </div>
            <div className="mt-1 text-sm font-bold text-white">
              {booking.partnerAName} &amp; {booking.partnerBName}
            </div>
            <div className="mt-1 text-xs font-semibold text-rose-200">
              Exchanged {booking.ringName} · Forever Together in OG VELOCITY
            </div>
          </div>
        </div>
      )}

      {/* Top Header */}
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-amber-300/20 bg-[#120E24]/85 px-3.5 py-2.5 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white hover:bg-white/20"
            aria-label="Leave Wedding Room"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Crown className="h-3.5 w-3.5 shrink-0 text-amber-300" />
              <span className="truncate font-display text-xs font-black text-white sm:text-sm">
                {booking.title}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[10px] text-amber-200/85">
              <span>{venue?.name}</span>
              <span>·</span>
              <span className="font-mono-tabular font-bold">
                {isEnded ? 'ENDED' : `⏱ ${formatHms(remainingMs)} left`}
              </span>
              {voiceConnected && <span className="text-emerald-300">· Voice Live</span>}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isPartner && !isEnded && (
            <button
              type="button"
              onClick={() => setShowInviteModal(true)}
              className="inline-flex items-center gap-1 rounded-full border border-amber-300/40 bg-amber-400/15 px-2.5 py-1.5 text-[10px] font-black text-amber-200 hover:bg-amber-400/25"
            >
              <UserPlus className="h-3 w-3" />
              <span>Invite</span>
            </button>
          )}
          {isPartner && !isEnded && (
            <button
              type="button"
              onClick={() => void handleEndCeremony()}
              className="rounded-full border border-rose-400/40 bg-rose-500/20 px-2.5 py-1.5 text-[10px] font-black text-rose-200 hover:bg-rose-500/35"
            >
              End
            </button>
          )}
        </div>
      </header>

      {statusNotice && (
        <div className="mx-3 mt-2 flex items-center justify-between rounded-xl border border-amber-300/35 bg-amber-500/15 px-3 py-1.5 text-[11px] font-semibold text-amber-100">
          <span>{statusNotice}</span>
          <button type="button" onClick={() => setStatusNotice(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Sanctuary Stage */}
      <div className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col gap-2.5 overflow-hidden px-3 py-2.5">
        {/* Royal Couple Arch — 2 Special Reserved Couple Seats */}
        <div className="relative shrink-0 rounded-3xl border border-amber-300/40 bg-gradient-to-b from-[#2F1445]/85 via-[#1C1232]/85 to-[#120F22]/90 px-4 py-3 shadow-[0_12px_36px_rgba(0,0,0,0.5)]">
          <div className="mb-2 flex items-center justify-between text-[10px] font-black tracking-wider text-amber-200/90 uppercase">
            <span>Royal Couple Seats</span>
            <span className="inline-flex items-center gap-1 font-mono-tabular">
              <ZayroCoinArt size={13} />
              <span>{formatCompactNumber(booking.giftTotalCoins)}</span>
            </span>
          </div>

          <div className="grid grid-cols-3 items-center justify-items-center gap-2">
            {/* Couple Seat 0 (Partner A) */}
            <button
              type="button"
              disabled={isEnded}
              onClick={() => {
                if (coupleSeatA?.occupantPublicId === myId) {
                  void handleSeatAction('leave');
                } else if (isPartnerA) {
                  void handleSeatAction('take', 0);
                } else {
                  onInspectUserById?.(booking.partnerAPublicId);
                }
              }}
              className="flex flex-col items-center gap-1"
            >
              <div className="relative rounded-full border-2 border-amber-300/90 p-0.5 shadow-[0_0_20px_rgba(251,191,36,0.35)]">
                <AvatarArt
                  avatar={buildAvatarConfig(
                    booking.partnerAPublicId,
                    booking.partnerAName,
                    booking.partnerAPhotoUrl,
                    booking.partnerAFrameId
                  )}
                  size={56}
                />
                {coupleSeatA?.occupantUid && (
                  <span
                    className={`absolute -right-0.5 -bottom-0.5 flex h-5 w-5 items-center justify-center rounded-full border border-white/60 ${
                      coupleSeatA.isMuted ? 'bg-rose-600' : 'bg-emerald-500'
                    }`}
                  >
                    {coupleSeatA.isMuted ? (
                      <MicOff className="h-2.5 w-2.5 text-white" />
                    ) : (
                      <Mic className="h-2.5 w-2.5 text-white" />
                    )}
                  </span>
                )}
              </div>
              <span className="max-w-[90px] truncate text-[11px] font-black text-white">
                {booking.partnerAName}
              </span>
              <span className="rounded-full bg-rose-500/25 px-2 py-0.5 text-[9px] font-bold text-rose-200">
                {coupleSeatA?.occupantUid
                  ? coupleSeatA.occupantPublicId === myId
                    ? 'On Throne (Tap Leave)'
                    : 'On Throne'
                  : isPartnerA
                    ? 'Tap to Sit'
                    : 'Reserved'}
              </span>
            </button>

            {/* Center Ring Exchange Altar */}
            <div className="flex flex-col items-center gap-1 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-amber-300/50 bg-gradient-to-br from-rose-500/25 to-amber-400/25 shadow-[0_0_24px_rgba(244,63,94,0.35)]">
                <RingSpriteArt ringNumber={booking.ringNumber} size={42} alt={booking.ringName} />
              </div>
              <span className="text-[10px] font-black text-amber-200">{booking.ringName}</span>
              {bothConfirmed ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 px-2 py-0.5 text-[9px] font-black text-emerald-200">
                  <Check className="h-2.5 w-2.5" />
                  <span>Vows Exchanged</span>
                </span>
              ) : isPartner && !isEnded ? (
                <button
                  type="button"
                  disabled={myConfirmed}
                  onClick={() => void handleConfirmRingExchange()}
                  className={`rounded-full px-2.5 py-1 text-[9.5px] font-black shadow transition ${
                    myConfirmed
                      ? 'bg-emerald-500/25 text-emerald-200'
                      : 'bg-gradient-to-r from-amber-400 to-rose-400 text-slate-950 hover:brightness-105'
                  }`}
                >
                  {myConfirmed ? 'Waiting Partner...' : 'Confirm Ring'}
                </button>
              ) : (
                <span className="text-[9px] text-slate-300">
                  {booking.ringExchangeA || booking.ringExchangeB
                    ? '1/2 Confirmed'
                    : 'Ring Exchange Ready'}
                </span>
              )}
            </div>

            {/* Couple Seat 1 (Partner B) */}
            <button
              type="button"
              disabled={isEnded}
              onClick={() => {
                if (coupleSeatB?.occupantPublicId === myId) {
                  void handleSeatAction('leave');
                } else if (isPartnerB) {
                  void handleSeatAction('take', 1);
                } else {
                  onInspectUserById?.(booking.partnerBPublicId);
                }
              }}
              className="flex flex-col items-center gap-1"
            >
              <div className="relative rounded-full border-2 border-amber-300/90 p-0.5 shadow-[0_0_20px_rgba(251,191,36,0.35)]">
                <AvatarArt
                  avatar={buildAvatarConfig(
                    booking.partnerBPublicId,
                    booking.partnerBName,
                    booking.partnerBPhotoUrl,
                    booking.partnerBFrameId
                  )}
                  size={56}
                />
                {coupleSeatB?.occupantUid && (
                  <span
                    className={`absolute -right-0.5 -bottom-0.5 flex h-5 w-5 items-center justify-center rounded-full border border-white/60 ${
                      coupleSeatB.isMuted ? 'bg-rose-600' : 'bg-emerald-500'
                    }`}
                  >
                    {coupleSeatB.isMuted ? (
                      <MicOff className="h-2.5 w-2.5 text-white" />
                    ) : (
                      <Mic className="h-2.5 w-2.5 text-white" />
                    )}
                  </span>
                )}
              </div>
              <span className="max-w-[90px] truncate text-[11px] font-black text-white">
                {booking.partnerBName}
              </span>
              <span className="rounded-full bg-rose-500/25 px-2 py-0.5 text-[9px] font-bold text-rose-200">
                {coupleSeatB?.occupantUid
                  ? coupleSeatB.occupantPublicId === myId
                    ? 'On Throne (Tap Leave)'
                    : 'On Throne'
                  : isPartnerB
                    ? 'Tap to Sit'
                    : 'Reserved'}
              </span>
            </button>
          </div>
        </div>

        {/* 8 Guest Seats Grid */}
        <div className="shrink-0 rounded-2xl border border-white/10 bg-[#120F24]/75 px-3 py-2.5">
          <div className="mb-2 flex items-center justify-between text-[10px] font-bold text-slate-300">
            <span className="inline-flex items-center gap-1">
              <Users className="h-3 w-3 text-rose-300" />
              <span>Invited Guest Seats ({booking.invitedGuestsMeta.length} invited)</span>
            </span>
            <span>Tap open seat to join voice</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {guestSeats.map((seat) => {
              const occupied = Boolean(seat.occupantUid);
              const isMine = seat.occupantPublicId === myId || seat.occupantUid === myId;
              return (
                <button
                  key={seat.seatIndex}
                  type="button"
                  disabled={isEnded}
                  onClick={() => {
                    if (isMine) void handleSeatAction('leave');
                    else if (!occupied) void handleSeatAction('take', seat.seatIndex);
                    else if (seat.occupantPublicId) onInspectUserById?.(seat.occupantPublicId);
                  }}
                  className="flex flex-col items-center gap-1"
                >
                  {occupied ? (
                    <div className="relative rounded-full border border-rose-300/60">
                      <AvatarArt
                        avatar={buildAvatarConfig(
                          seat.occupantPublicId || seat.occupantUid!,
                          seat.occupantName || 'Guest',
                          seat.occupantPhotoUrl,
                          seat.occupantFrameId
                        )}
                        size={40}
                      />
                      <span
                        className={`absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full ${
                          seat.isMuted ? 'bg-rose-600' : 'bg-emerald-500'
                        }`}
                      >
                        {seat.isMuted ? (
                          <MicOff className="h-2.5 w-2.5 text-white" />
                        ) : (
                          <Mic className="h-2.5 w-2.5 text-white" />
                        )}
                      </span>
                    </div>
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center rounded-full border border-dashed border-amber-300/35 bg-white/5 text-amber-200/70 hover:bg-amber-400/10">
                      <Mic className="h-3.5 w-3.5" />
                    </div>
                  )}
                  <span className="max-w-[68px] truncate text-[9.5px] font-bold text-slate-200">
                    {occupied ? seat.occupantName : `Guest ${seat.seatIndex - 1}`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Wedding Chat Feed */}
        <div
          ref={chatScrollRef}
          className="zayro-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto rounded-2xl border border-white/10 bg-[#0D111D]/80 p-3"
        >
          {booking.chatMessages.map((m) => (
            <div
              key={m.id}
              className={`rounded-xl px-2.5 py-1.5 text-xs ${
                m.kind === 'system'
                  ? 'border border-amber-300/25 bg-amber-400/10 text-amber-100'
                  : m.kind === 'gift'
                    ? 'border border-rose-400/30 bg-rose-500/15 text-rose-100 font-bold'
                    : 'bg-white/5 text-slate-100'
              }`}
            >
              {m.kind !== 'system' && (
                <span className="mr-1.5 font-black text-amber-200">{m.senderName}:</span>
              )}
              <span>{m.body}</span>
            </div>
          ))}
        </div>

        {/* Wedding Gift Tray */}
        {showGiftTray && !isEnded && (
          <div className="shrink-0 space-y-2 rounded-2xl border border-amber-300/35 bg-[#16102A]/95 p-3 shadow-2xl">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-slate-300">Gift to:</span>
                {!isPartnerA && (
                  <button
                    type="button"
                    onClick={() => setGiftRecipient('partner_a')}
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                      giftRecipient === 'partner_a'
                        ? 'bg-rose-500 text-white'
                        : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {booking.partnerAName}
                  </button>
                )}
                {!isPartnerB && (
                  <button
                    type="button"
                    onClick={() => setGiftRecipient('partner_b')}
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                      giftRecipient === 'partner_b'
                        ? 'bg-rose-500 text-white'
                        : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {booking.partnerBName}
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 font-mono-tabular text-[11px] font-black text-amber-200">
                  <ZayroCoinArt size={14} />
                  <span>{formatCompactNumber(coins)}</span>
                </span>
                <button type="button" onClick={() => setShowGiftTray(false)}>
                  <X className="h-4 w-4 text-slate-400" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2 max-h-36 overflow-y-auto">
              {weddingGifts.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  disabled={giftSending}
                  onClick={() => void handleSendGift(g)}
                  className="flex flex-col items-center gap-1 rounded-xl border border-white/10 bg-[#0D111D] p-2 hover:border-amber-300/50"
                >
                  {g.customArtworkUrl ? (
                    <img
                      src={g.customArtworkUrl}
                      alt={g.name}
                      className="h-6 w-6 object-contain"
                    />
                  ) : (
                    <Gift className="h-5 w-5 text-amber-300" />
                  )}
                  <span className="max-w-full truncate text-[9.5px] font-bold text-white">
                    {g.name}
                  </span>
                  <span className="inline-flex items-center gap-0.5 font-mono-tabular text-[9px] font-black text-amber-300">
                    <ZayroCoinArt size={10} />
                    <span>{formatCompactNumber(g.cost)}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Bottom Dock: Voice Controls + Chat Input + Wedding Gift */}
        {isEnded ? (
          <div className="shrink-0 rounded-2xl border border-amber-300/35 bg-[#19152C] p-3 text-center text-xs text-amber-100">
            This 3-hour Wedding Room ceremony has concluded. The couple&apos;s CP relationship remains active!
          </div>
        ) : (
          <div className="flex shrink-0 items-center gap-2 pb-1">
            <button
              type="button"
              onClick={() => setSpeakerMuted((prev) => !prev)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white"
              title={speakerMuted ? 'Unmute Speaker' : 'Mute Speaker'}
            >
              {speakerMuted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              disabled={!isSeated}
              onClick={() => void handleSeatAction(isMuted ? 'unmute' : 'mute')}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border text-white disabled:opacity-40 ${
                isSeated && !isMuted
                  ? 'border-emerald-400/60 bg-emerald-500/25 text-emerald-200'
                  : 'border-white/15 bg-white/10'
              }`}
              title={isSeated ? (isMuted ? 'Unmute Mic' : 'Mute Mic') : 'Take a seat to speak'}
            >
              {isMuted || !isSeated ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>

            <form onSubmit={handleSendChat} className="flex min-w-0 flex-1 items-center gap-1.5">
              <input
                type="text"
                maxLength={240}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Send wedding wishes..."
                className="h-10 min-w-0 flex-1 rounded-full border border-white/15 bg-[#0D111D]/90 px-3.5 text-xs text-white placeholder:text-slate-400"
              />
              <button
                type="submit"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-amber-400 to-rose-400 text-slate-950"
                aria-label="Send message"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>

            <button
              type="button"
              onClick={() => setShowGiftTray((prev) => !prev)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow-lg"
              title="Send Wedding Gift"
            >
              <Gift className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Invite Guest Modal (Couple Only) */}
      {showInviteModal && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm space-y-3 rounded-3xl border border-amber-300/35 bg-[#19152C] p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h4 className="font-display text-sm font-black text-white">Invite Wedding Guests</h4>
              <button type="button" onClick={() => setShowInviteModal(false)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={inviteIdInput}
                onChange={(e) => setInviteIdInput(e.target.value)}
                placeholder="Enter User ID (e.g. 100002)"
                className="min-w-0 flex-1 rounded-xl border border-white/15 bg-[#0D111D] px-3 py-2 text-xs text-white"
              />
              <button
                type="button"
                onClick={() => void handleInviteGuest(inviteIdInput)}
                className="rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-black text-slate-950"
              >
                Invite
              </button>
            </div>
            {friends.length > 0 && (
              <div className="max-h-44 space-y-1.5 overflow-y-auto">
                {friends.map((f) => {
                  const id = f.publicId || f.uid;
                  if (id === booking.partnerAPublicId || id === booking.partnerBPublicId) return null;
                  const already = booking.invitedGuestsMeta.some((g) => g.publicId === id);
                  return (
                    <div
                      key={id}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0D111D] px-3 py-2 text-xs"
                    >
                      <span className="truncate font-bold text-white">
                        {f.name} <span className="text-slate-400">({id})</span>
                      </span>
                      <button
                        type="button"
                        disabled={already}
                        onClick={() => void handleInviteGuest(id)}
                        className={`rounded-lg px-2.5 py-1 text-[10px] font-black ${
                          already
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-rose-500 text-white'
                        }`}
                      >
                        {already ? 'Invited' : 'Invite'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
