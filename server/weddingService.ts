import crypto from 'crypto';
import { and, eq, or } from 'drizzle-orm';
import { db, ensureTableWithAdminFallback, pool, withPgRetry } from '../src/db/index.ts';
import { cpRelationships, notifications, profiles, users } from '../src/db/schema.ts';
import {
  isSuperAdminRole,
  resolveUserByUidOrPublicId,
  sendGiftAtomic,
  type AccountRole,
} from '../src/db/repository.ts';

export const WEDDING_MAX_DURATION_MS = 3 * 60 * 60 * 1000; // Exact 3 hours (server-enforced)
export const WEDDING_REMINDER_LEAD_MS = 10 * 60 * 1000; // 10 minutes before start
export const WEDDING_MAX_ADVANCE_MS = 30 * 24 * 60 * 60 * 1000; // Up to 30 days ahead
export const WEDDING_MAX_GUESTS = 30;
export const WEDDING_TOTAL_SEATS = 10; // Seats 0-1 reserved for the couple; seats 2-9 for guests

export interface WeddingVenueDef {
  id: 'royal-palace' | 'starlight-chapel' | 'rose-garden';
  name: string;
  subtitle: string;
  accentFrom: string;
  accentTo: string;
  badgeText: string;
}

export const WEDDING_VENUES: WeddingVenueDef[] = [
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
];

const VALID_VENUE_IDS = new Set<string>(WEDDING_VENUES.map((v) => v.id));

export interface WeddingGuestMeta {
  uid: string;
  publicId: string;
  name: string;
  photoUrl: string | null;
}

export interface WeddingSeatState {
  seatIndex: number; // 0 = Partner A reserved, 1 = Partner B reserved, 2..9 = Guest seats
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

export type WeddingStatus = 'scheduled' | 'live' | 'ended' | 'cancelled';

export interface WeddingBookingRecord {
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
  status: WeddingStatus;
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

export interface WeddingRealtimeDispatcher {
  sendToUser: (uid: string, payload: Record<string, unknown>) => void;
  broadcastAll?: (payload: Record<string, unknown>) => void;
}

let weddingTableReadyPromise: Promise<void> | null = null;

export async function ensureWeddingTableReady(): Promise<void> {
  if (!weddingTableReadyPromise) {
    weddingTableReadyPromise = (async () => {
      await ensureTableWithAdminFallback(
        'wedding_bookings',
        `
        CREATE TABLE IF NOT EXISTS public.wedding_bookings (
          id TEXT PRIMARY KEY,
          venue_id TEXT NOT NULL DEFAULT 'royal-palace',
          room_id TEXT NOT NULL UNIQUE,
          title TEXT NOT NULL,
          partner_a_uid TEXT NOT NULL,
          partner_a_public_id TEXT NOT NULL,
          partner_a_name TEXT NOT NULL,
          partner_a_photo_url TEXT,
          partner_a_frame_id TEXT,
          partner_b_uid TEXT NOT NULL,
          partner_b_public_id TEXT NOT NULL,
          partner_b_name TEXT NOT NULL,
          partner_b_photo_url TEXT,
          partner_b_frame_id TEXT,
          ring_number INTEGER NOT NULL DEFAULT 1,
          ring_name TEXT NOT NULL DEFAULT 'Couple Bond Ring',
          starts_at TIMESTAMPTZ NOT NULL,
          ends_at TIMESTAMPTZ NOT NULL,
          status TEXT NOT NULL DEFAULT 'scheduled',
          invited_guest_uids JSONB NOT NULL DEFAULT '[]'::jsonb,
          invited_guests_meta JSONB NOT NULL DEFAULT '[]'::jsonb,
          ring_exchange_a BOOLEAN NOT NULL DEFAULT FALSE,
          ring_exchange_b BOOLEAN NOT NULL DEFAULT FALSE,
          ring_exchanged_at TIMESTAMPTZ,
          reminder_sent BOOLEAN NOT NULL DEFAULT FALSE,
          gift_total_coins BIGINT NOT NULL DEFAULT 0,
          chat_messages JSONB NOT NULL DEFAULT '[]'::jsonb,
          seats JSONB NOT NULL DEFAULT '[]'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS wedding_bookings_venue_window_idx
          ON public.wedding_bookings (venue_id, status, starts_at, ends_at);
        CREATE INDEX IF NOT EXISTS wedding_bookings_status_ends_idx
          ON public.wedding_bookings (status, ends_at);
        CREATE INDEX IF NOT EXISTS wedding_bookings_partners_idx
          ON public.wedding_bookings (partner_a_uid, partner_b_uid, status);
      `
      );
    })().catch((err) => {
      weddingTableReadyPromise = null;
      throw err;
    });
  }
  await weddingTableReadyPromise;
}

export function buildDefaultWeddingSeats(): WeddingSeatState[] {
  return Array.from({ length: WEDDING_TOTAL_SEATS }, (_, idx) => ({
    seatIndex: idx,
    role: idx === 0 ? 'partner_a' : idx === 1 ? 'partner_b' : 'guest',
    occupantUid: null,
    occupantPublicId: null,
    occupantName: null,
    occupantPhotoUrl: null,
    occupantFrameId: null,
    isMuted: false,
  }));
}

export function computeAuthoritativeWeddingWindow(
  startsAtInput?: string | number | Date | null,
  nowMs = Date.now()
): { startsAt: Date; endsAt: Date; initialStatus: WeddingStatus } {
  let startMs: number;
  if (
    startsAtInput === undefined ||
    startsAtInput === null ||
    startsAtInput === '' ||
    startsAtInput === 'now'
  ) {
    startMs = nowMs;
  } else {
    const parsed =
      startsAtInput instanceof Date
        ? startsAtInput.getTime()
        : typeof startsAtInput === 'number'
          ? startsAtInput
          : Date.parse(String(startsAtInput));
    if (!Number.isFinite(parsed)) {
      throw new Error('Invalid wedding date or starting time.');
    }
    // Allow slight clock skew up to 2 minutes in the past (treats as starting immediately)
    if (parsed < nowMs - 2 * 60 * 1000) {
      throw new Error('Wedding start time cannot be in the past.');
    }
    if (parsed > nowMs + WEDDING_MAX_ADVANCE_MS) {
      throw new Error('Weddings can be booked up to 30 days in advance.');
    }
    startMs = Math.max(nowMs, parsed);
  }

  // Strictly enforce exact 3-hour server-side duration regardless of any client parameter
  const endsMs = startMs + WEDDING_MAX_DURATION_MS;
  const initialStatus: WeddingStatus = startMs <= nowMs + 15_000 ? 'live' : 'scheduled';
  return {
    startsAt: new Date(startMs),
    endsAt: new Date(endsMs),
    initialStatus,
  };
}

function rowToWeddingRecord(row: Record<string, unknown>): WeddingBookingRecord {
  const invitedGuestUids = Array.isArray(row.invited_guest_uids)
    ? (row.invited_guest_uids as unknown[]).map(String)
    : [];
  const invitedGuestsMeta = Array.isArray(row.invited_guests_meta)
    ? (row.invited_guests_meta as WeddingGuestMeta[])
    : [];
  const chatMessages = Array.isArray(row.chat_messages)
    ? (row.chat_messages as WeddingChatMessage[])
    : [];
  const rawSeats = Array.isArray(row.seats) ? (row.seats as WeddingSeatState[]) : [];
  const seats = rawSeats.length === WEDDING_TOTAL_SEATS ? rawSeats : buildDefaultWeddingSeats();

  return {
    id: String(row.id),
    venueId: String(row.venue_id || 'royal-palace'),
    roomId: String(row.room_id),
    title: String(row.title || 'Royal Wedding Ceremony'),
    partnerAUid: String(row.partner_a_uid),
    partnerAPublicId: String(row.partner_a_public_id || row.partner_a_uid),
    partnerAName: String(row.partner_a_name || 'Partner A'),
    partnerAPhotoUrl: row.partner_a_photo_url ? String(row.partner_a_photo_url) : null,
    partnerAFrameId: row.partner_a_frame_id ? String(row.partner_a_frame_id) : null,
    partnerBUid: String(row.partner_b_uid),
    partnerBPublicId: String(row.partner_b_public_id || row.partner_b_uid),
    partnerBName: String(row.partner_b_name || 'Partner B'),
    partnerBPhotoUrl: row.partner_b_photo_url ? String(row.partner_b_photo_url) : null,
    partnerBFrameId: row.partner_b_frame_id ? String(row.partner_b_frame_id) : null,
    ringNumber: Number(row.ring_number ?? 1),
    ringName: String(row.ring_name || 'Couple Bond Ring'),
    startsAt: new Date(row.starts_at as string | Date).toISOString(),
    endsAt: new Date(row.ends_at as string | Date).toISOString(),
    status: (String(row.status || 'scheduled') as WeddingStatus),
    invitedGuestUids,
    invitedGuestsMeta,
    ringExchangeA: Boolean(row.ring_exchange_a),
    ringExchangeB: Boolean(row.ring_exchange_b),
    ringExchangedAt: row.ring_exchanged_at
      ? new Date(row.ring_exchanged_at as string | Date).toISOString()
      : null,
    reminderSent: Boolean(row.reminder_sent),
    giftTotalCoins: Number(row.gift_total_coins ?? 0),
    chatMessages,
    seats,
    createdAt: new Date(row.created_at as string | Date).toISOString(),
    updatedAt: new Date(row.updated_at as string | Date).toISOString(),
  };
}

export function isWeddingPartner(booking: WeddingBookingRecord, uid: string): boolean {
  return booking.partnerAUid === uid || booking.partnerBUid === uid;
}

export function canUserAccessWedding(
  booking: WeddingBookingRecord,
  uid: string,
  publicId?: string | null,
  role?: AccountRole | string | null
): boolean {
  if (isSuperAdminRole(role as AccountRole)) return true;
  if (booking.partnerAUid === uid || booking.partnerBUid === uid) return true;
  if (publicId && (booking.partnerAPublicId === publicId || booking.partnerBPublicId === publicId)) {
    return true;
  }
  if (booking.invitedGuestUids.includes(uid)) return true;
  if (publicId && booking.invitedGuestUids.includes(publicId)) return true;
  return false;
}

export function serializeWeddingForClient(booking: WeddingBookingRecord): WeddingBookingRecord {
  // Strip raw internal Firebase UIDs when exposing to clients: expose publicIds as primary identifiers
  // while keeping partner role matching consistent.
  return {
    ...booking,
    partnerAUid: booking.partnerAPublicId,
    partnerBUid: booking.partnerBPublicId,
    invitedGuestUids: booking.invitedGuestsMeta.map((g) => g.publicId),
    invitedGuestsMeta: booking.invitedGuestsMeta.map((g) => ({
      uid: g.publicId,
      publicId: g.publicId,
      name: g.name,
      photoUrl: g.photoUrl,
    })),
    seats: booking.seats.map((s) => ({
      ...s,
      occupantUid: s.occupantPublicId ?? s.occupantUid,
    })),
    chatMessages: booking.chatMessages.map((m) => ({
      ...m,
      senderUid: m.senderPublicId || m.senderUid,
    })),
  };
}

function getAllWeddingRecipientUids(booking: WeddingBookingRecord): string[] {
  const set = new Set<string>([booking.partnerAUid, booking.partnerBUid]);
  for (const uid of booking.invitedGuestUids) {
    if (uid) set.add(uid);
  }
  return Array.from(set);
}

function broadcastWeddingEvent(
  hub: WeddingRealtimeDispatcher | null | undefined,
  booking: WeddingBookingRecord,
  payload: Record<string, unknown>
): void {
  if (!hub) return;
  for (const uid of getAllWeddingRecipientUids(booking)) {
    hub.sendToUser(uid, payload);
  }
}

async function notifyUser(
  userUid: string,
  title: string,
  body: string,
  metadata: Record<string, unknown>,
  hub?: WeddingRealtimeDispatcher | null
): Promise<void> {
  const [created] = await db
    .insert(notifications)
    .values({
      userUid,
      type: 'wedding',
      title,
      body,
      metadata,
    })
    .returning();
  if (hub && created) {
    hub.sendToUser(userUid, {
      type: 'notification:new',
      notification: created,
    });
  }
}

export async function getWeddingBookingRawById(bookingId: string): Promise<WeddingBookingRecord | null> {
  await ensureWeddingTableReady();
  const res = await pool.query(`SELECT * FROM public.wedding_bookings WHERE id = $1 LIMIT 1`, [
    bookingId,
  ]);
  if (!res.rows[0]) return null;
  return rowToWeddingRecord(res.rows[0]);
}

export async function getWeddingBookingRawByRoomId(roomId: string): Promise<WeddingBookingRecord | null> {
  await ensureWeddingTableReady();
  const res = await pool.query(`SELECT * FROM public.wedding_bookings WHERE room_id = $1 LIMIT 1`, [
    roomId,
  ]);
  if (!res.rows[0]) return null;
  return rowToWeddingRecord(res.rows[0]);
}

let activeWeddingTickPromise: Promise<{
  remindersSent: number;
  activated: number;
  ended: number;
}> | null = null;

async function runWeddingLifecycleTickOnce(hub?: WeddingRealtimeDispatcher | null): Promise<{
  remindersSent: number;
  activated: number;
  ended: number;
}> {
  await withPgRetry(() => ensureWeddingTableReady(), 2);
  const now = new Date();
  const nowMs = now.getTime();
  let remindersSent = 0;
  let activated = 0;
  let ended = 0;

  // 1. Auto-end any live or overdue scheduled wedding whose 3-hour server ends_at has elapsed
  // CRITICAL: Ending a wedding session NEVER modifies or removes cp_relationships!
  const expiredRes = await withPgRetry(
    () =>
      pool.query(
        `UPDATE public.wedding_bookings
           SET status = 'ended', updated_at = $1
         WHERE status IN ('scheduled', 'live')
           AND ends_at <= $1
         RETURNING *`,
        [now]
      ),
    2
  );
  for (const row of expiredRes.rows) {
    ended += 1;
    const booking = rowToWeddingRecord(row);
    const clientBooking = serializeWeddingForClient(booking);
    broadcastWeddingEvent(hub, booking, {
      type: 'wedding:ended',
      bookingId: booking.id,
      booking: clientBooking,
      serverNowMs: nowMs,
      reason: 'The 3-hour wedding room ceremony has concluded. Your CP relationship remains active!',
    });
  }

  // 2. Auto-activate scheduled weddings whose starts_at <= now < ends_at
  const dueRes = await withPgRetry(
    () =>
      pool.query(
        `UPDATE public.wedding_bookings
           SET status = 'live', updated_at = $1
         WHERE status = 'scheduled'
           AND starts_at <= $1
           AND ends_at > $1
         RETURNING *`,
        [now]
      ),
    2
  );
  for (const row of dueRes.rows) {
    activated += 1;
    const booking = rowToWeddingRecord(row);
    const clientBooking = serializeWeddingForClient(booking);
    broadcastWeddingEvent(hub, booking, {
      type: 'wedding:updated',
      bookingId: booking.id,
      booking: clientBooking,
      serverNowMs: nowMs,
    });
    for (const uid of getAllWeddingRecipientUids(booking)) {
      await notifyUser(
        uid,
        'Wedding Room is LIVE!',
        `${booking.partnerAName} & ${booking.partnerBName}'s Wedding Ceremony has started in CP Mall!`,
        { weddingId: booking.id, roomId: booking.roomId, action: 'wedding_live' },
        hub
      );
    }
  }

  // 3. Send pre-start reminder to both partners within 10 minutes of scheduled start
  const reminderCutoff = new Date(nowMs + WEDDING_REMINDER_LEAD_MS);
  const reminderRes = await withPgRetry(
    () =>
      pool.query(
        `UPDATE public.wedding_bookings
           SET reminder_sent = TRUE, updated_at = $1
         WHERE status = 'scheduled'
           AND reminder_sent = FALSE
           AND starts_at > $1
           AND starts_at <= $2
         RETURNING *`,
        [now, reminderCutoff]
      ),
    2
  );
  for (const row of reminderRes.rows) {
    remindersSent += 1;
    const booking = rowToWeddingRecord(row);
    const minsLeft = Math.max(1, Math.round((Date.parse(booking.startsAt) - nowMs) / 60_000));
    for (const partnerUid of [booking.partnerAUid, booking.partnerBUid]) {
      await notifyUser(
        partnerUid,
        'Wedding Ceremony Starting Soon',
        `Your Wedding Room (${booking.title}) starts in ~${minsLeft} minute${minsLeft === 1 ? '' : 's'} in CP Mall!`,
        { weddingId: booking.id, roomId: booking.roomId, action: 'wedding_reminder' },
        hub
      );
    }
  }

  return { remindersSent, activated, ended };
}

export async function tickWeddingLifecycle(hub?: WeddingRealtimeDispatcher | null): Promise<{
  remindersSent: number;
  activated: number;
  ended: number;
}> {
  if (activeWeddingTickPromise) {
    return activeWeddingTickPromise;
  }
  activeWeddingTickPromise = runWeddingLifecycleTickOnce(hub).finally(() => {
    activeWeddingTickPromise = null;
  });
  return activeWeddingTickPromise;
}

export async function listWeddingsForUser(params: {
  viewerUid: string;
  viewerPublicId: string;
  viewerRole: AccountRole;
  hub?: WeddingRealtimeDispatcher | null;
}) {
  await tickWeddingLifecycle(params.hub);
  const nowMs = Date.now();

  const res = await pool.query(
    `SELECT * FROM public.wedding_bookings
      WHERE status IN ('scheduled', 'live', 'ended')
      ORDER BY
        CASE status WHEN 'live' THEN 0 WHEN 'scheduled' THEN 1 ELSE 2 END ASC,
        starts_at ASC
      LIMIT 80`
  );

  const visible: WeddingBookingRecord[] = [];
  const venueBusySlots: Array<{ venueId: string; startsAt: string; endsAt: string; status: string }> = [];

  for (const row of res.rows) {
    const rec = rowToWeddingRecord(row);
    if (rec.status === 'live' || rec.status === 'scheduled') {
      venueBusySlots.push({
        venueId: rec.venueId,
        startsAt: rec.startsAt,
        endsAt: rec.endsAt,
        status: rec.status,
      });
    }
    if (canUserAccessWedding(rec, params.viewerUid, params.viewerPublicId, params.viewerRole)) {
      visible.push(serializeWeddingForClient(rec));
    }
  }

  return {
    weddings: visible,
    venues: WEDDING_VENUES,
    venueBusySlots,
    maxDurationMs: WEDDING_MAX_DURATION_MS,
    serverNowMs: nowMs,
  };
}

export async function getWeddingBookingForUser(params: {
  bookingId: string;
  viewerUid: string;
  viewerPublicId: string;
  viewerRole: AccountRole;
  hub?: WeddingRealtimeDispatcher | null;
}): Promise<{ booking: WeddingBookingRecord; serverNowMs: number }> {
  await tickWeddingLifecycle(params.hub);
  const rec = await getWeddingBookingRawById(params.bookingId);
  if (!rec) {
    throw Object.assign(new Error('Wedding room booking not found.'), { statusCode: 404 });
  }
  if (!canUserAccessWedding(rec, params.viewerUid, params.viewerPublicId, params.viewerRole)) {
    throw Object.assign(
      new Error('This Wedding Room is private. Only the wedding couple and invited guests may enter.'),
      { statusCode: 403 }
    );
  }
  return {
    booking: serializeWeddingForClient(rec),
    serverNowMs: Date.now(),
  };
}

export async function createWeddingBooking(params: {
  actorUid: string;
  venueId?: string;
  title?: string;
  startsAt?: string | number | Date | null;
  guestIdentifiers?: string[];
  hub?: WeddingRealtimeDispatcher | null;
}): Promise<{ booking: WeddingBookingRecord; serverNowMs: number }> {
  await tickWeddingLifecycle(params.hub);
  const nowMs = Date.now();

  // 1. Verify caller has an ACTIVE CP partnership
  const [cpRow] = await db
    .select()
    .from(cpRelationships)
    .where(
      and(
        eq(cpRelationships.status, 'active'),
        or(eq(cpRelationships.userAUid, params.actorUid), eq(cpRelationships.userBUid, params.actorUid))
      )
    )
    .limit(1);

  if (!cpRow) {
    throw Object.assign(
      new Error('You must have an active CP partner in CP Mall before booking a Wedding Room.'),
      { statusCode: 400 }
    );
  }

  const venueId = VALID_VENUE_IDS.has(String(params.venueId || ''))
    ? String(params.venueId)
    : 'royal-palace';
  const { startsAt, endsAt, initialStatus } = computeAuthoritativeWeddingWindow(
    params.startsAt,
    nowMs
  );

  // 2. Hydrate both partners' real profiles and invited guests before acquiring booking transaction locks
  const partnerRows = await db
    .select({
      uid: users.uid,
      publicId: users.publicId,
      name: profiles.displayName,
      photoUrl: profiles.photoUrl,
      equippedFrameId: profiles.equippedFrameId,
    })
    .from(users)
    .innerJoin(profiles, eq(users.uid, profiles.userUid))
    .where(or(eq(users.uid, cpRow.userAUid), eq(users.uid, cpRow.userBUid)));

  const partnerA = partnerRows.find((r) => r.uid === cpRow.userAUid);
  const partnerB = partnerRows.find((r) => r.uid === cpRow.userBUid);
  if (!partnerA || !partnerB) {
    throw Object.assign(new Error('Partner profiles could not be resolved.'), { statusCode: 404 });
  }

  const rawIdentifiers = Array.isArray(params.guestIdentifiers)
    ? params.guestIdentifiers.map((s) => String(s || '').trim()).filter(Boolean).slice(0, WEDDING_MAX_GUESTS)
    : [];
  const invitedGuestUids: string[] = [];
  const invitedGuestsMeta: WeddingGuestMeta[] = [];
  const seenGuestUids = new Set<string>([partnerA.uid, partnerB.uid]);

  for (const identifier of rawIdentifiers) {
    const resolved = await resolveUserByUidOrPublicId(identifier);
    if (!resolved || seenGuestUids.has(resolved.uid)) continue;
    seenGuestUids.add(resolved.uid);
    const [prof] = await db
      .select({ displayName: profiles.displayName, photoUrl: profiles.photoUrl })
      .from(profiles)
      .where(eq(profiles.userUid, resolved.uid))
      .limit(1);
    invitedGuestUids.push(resolved.uid);
    invitedGuestsMeta.push({
      uid: resolved.uid,
      publicId: resolved.publicId,
      name: prof?.displayName || `Player ${resolved.publicId}`,
      photoUrl: prof?.photoUrl || null,
    });
  }

  const bookingId = `wed-${crypto.randomBytes(6).toString('hex')}`;
  const roomId = `wed-room-${bookingId.slice(4)}`;
  const cleanTitle =
    String(params.title || '').trim().slice(0, 64) ||
    `${partnerA.name} & ${partnerB.name}'s Royal Wedding`;

  const seats = buildDefaultWeddingSeats();
  const initialMessages: WeddingChatMessage[] = [
    {
      id: `sys-${Date.now()}`,
      senderUid: 'SYSTEM',
      senderPublicId: 'SYSTEM',
      senderName: 'OG VELOCITY CP Mall',
      senderPhotoUrl: null,
      body: `Welcome to ${cleanTitle}! Reserved couple seats are ready for ${partnerA.name} & ${partnerB.name}.`,
      kind: 'system',
      createdAt: new Date(nowMs).toISOString(),
    },
  ];

  // 3. Atomically verify couple uniqueness + venue slot availability and insert under advisory locks
  const sortedPair = [cpRow.userAUid, cpRow.userBUid].sort();
  const coupleLockKey = `wedding:couple:${sortedPair[0]}:${sortedPair[1]}`;
  const venueLockKey = `wedding:venue:${venueId}`;
  const txClient = await pool.connect();
  let created: WeddingBookingRecord;
  try {
    await txClient.query('BEGIN');
    await txClient.query('SELECT pg_advisory_xact_lock(hashtext($1))', [coupleLockKey]);
    await txClient.query('SELECT pg_advisory_xact_lock(hashtext($1))', [venueLockKey]);

    const coupleDup = await txClient.query(
      `SELECT id FROM public.wedding_bookings
        WHERE status IN ('scheduled', 'live')
          AND (
            (partner_a_uid = $1 AND partner_b_uid = $2)
            OR (partner_a_uid = $2 AND partner_b_uid = $1)
          )
        LIMIT 1`,
      [cpRow.userAUid, cpRow.userBUid]
    );
    if (coupleDup.rows.length > 0) {
      throw Object.assign(
        new Error('Your couple already has an active or scheduled Wedding Room booking.'),
        { statusCode: 409 }
      );
    }

    const slotConflict = await txClient.query(
      `SELECT id, starts_at, ends_at FROM public.wedding_bookings
        WHERE venue_id = $1
          AND status IN ('scheduled', 'live')
          AND starts_at < $3
          AND ends_at > $2
        LIMIT 1`,
      [venueId, startsAt, endsAt]
    );
    if (slotConflict.rows.length > 0) {
      throw Object.assign(
        new Error(
          'This Wedding Venue is already booked during the selected 3-hour time slot. Please choose another time or venue.'
        ),
        { statusCode: 409 }
      );
    }

    const insertRes = await txClient.query(
      `INSERT INTO public.wedding_bookings (
         id, venue_id, room_id, title,
         partner_a_uid, partner_a_public_id, partner_a_name, partner_a_photo_url, partner_a_frame_id,
         partner_b_uid, partner_b_public_id, partner_b_name, partner_b_photo_url, partner_b_frame_id,
         ring_number, ring_name, starts_at, ends_at, status,
         invited_guest_uids, invited_guests_meta,
         ring_exchange_a, ring_exchange_b, reminder_sent,
         gift_total_coins, chat_messages, seats
       ) VALUES (
         $1,$2,$3,$4,
         $5,$6,$7,$8,$9,
         $10,$11,$12,$13,$14,
         $15,$16,$17,$18,$19,
         $20::jsonb,$21::jsonb,
         FALSE,FALSE,$22,
         0,$23::jsonb,$24::jsonb
       ) RETURNING *`,
      [
        bookingId,
        venueId,
        roomId,
        cleanTitle,
        partnerA.uid,
        partnerA.publicId,
        partnerA.name,
        partnerA.photoUrl || null,
        partnerA.equippedFrameId || null,
        partnerB.uid,
        partnerB.publicId,
        partnerB.name,
        partnerB.photoUrl || null,
        partnerB.equippedFrameId || null,
        cpRow.ringNumber,
        cpRow.ringName,
        startsAt,
        endsAt,
        initialStatus,
        JSON.stringify(invitedGuestUids),
        JSON.stringify(invitedGuestsMeta),
        initialStatus === 'live',
        JSON.stringify(initialMessages),
        JSON.stringify(seats),
      ]
    );
    await txClient.query('COMMIT');
    created = rowToWeddingRecord(insertRes.rows[0]);
  } catch (err) {
    await txClient.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    txClient.release();
  }

  const clientCreated = serializeWeddingForClient(created);

  // Notify the other partner + all invited guests
  const otherPartnerUid = params.actorUid === partnerA.uid ? partnerB.uid : partnerA.uid;
  const actorName = params.actorUid === partnerA.uid ? partnerA.name : partnerB.name;
  const startLabel = startsAt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

  await notifyUser(
    otherPartnerUid,
    initialStatus === 'live' ? 'Your Wedding Room is LIVE!' : 'Wedding Room Scheduled!',
    `${actorName} booked your Wedding Room (${cleanTitle}) for ${startLabel} (3-hour ceremony).`,
    { weddingId: created.id, roomId: created.roomId, action: 'wedding_booked' },
    params.hub
  );

  for (const guest of invitedGuestsMeta) {
    await notifyUser(
      guest.uid,
      'Wedding Invitation',
      `You are invited to ${partnerA.name} & ${partnerB.name}'s Wedding Room (${startLabel}) in CP Mall!`,
      { weddingId: created.id, roomId: created.roomId, action: 'wedding_invite' },
      params.hub
    );
  }

  broadcastWeddingEvent(params.hub, created, {
    type: 'wedding:updated',
    bookingId: created.id,
    booking: clientCreated,
    serverNowMs: nowMs,
  });

  return { booking: clientCreated, serverNowMs: nowMs };
}

export async function inviteWeddingGuest(params: {
  actorUid: string;
  bookingId: string;
  targetIdentifier: string;
  hub?: WeddingRealtimeDispatcher | null;
}): Promise<{ booking: WeddingBookingRecord; serverNowMs: number }> {
  await tickWeddingLifecycle(params.hub);
  const rec = await getWeddingBookingRawById(params.bookingId);
  if (!rec) {
    throw Object.assign(new Error('Wedding room booking not found.'), { statusCode: 404 });
  }
  if (!isWeddingPartner(rec, params.actorUid)) {
    throw Object.assign(new Error('Only the wedding couple can invite guests.'), { statusCode: 403 });
  }
  if (rec.status === 'ended' || rec.status === 'cancelled') {
    throw Object.assign(new Error('This wedding ceremony has already ended.'), { statusCode: 400 });
  }
  if (rec.invitedGuestUids.length >= WEDDING_MAX_GUESTS) {
    throw Object.assign(
      new Error(`Maximum ${WEDDING_MAX_GUESTS} guests can be invited to a wedding room.`),
      { statusCode: 400 }
    );
  }

  const resolved = await resolveUserByUidOrPublicId(String(params.targetIdentifier || '').trim());
  if (!resolved) {
    throw Object.assign(new Error('Invited user not found. Check their User ID.'), { statusCode: 404 });
  }
  if (resolved.uid === rec.partnerAUid || resolved.uid === rec.partnerBUid) {
    throw Object.assign(new Error('Your CP partner is already part of the wedding couple.'), {
      statusCode: 400,
    });
  }
  if (rec.invitedGuestUids.includes(resolved.uid)) {
    return { booking: serializeWeddingForClient(rec), serverNowMs: Date.now() };
  }

  const [prof] = await db
    .select({ displayName: profiles.displayName, photoUrl: profiles.photoUrl })
    .from(profiles)
    .where(eq(profiles.userUid, resolved.uid))
    .limit(1);

  const nextUids = [...rec.invitedGuestUids, resolved.uid];
  const nextMeta: WeddingGuestMeta[] = [
    ...rec.invitedGuestsMeta,
    {
      uid: resolved.uid,
      publicId: resolved.publicId,
      name: prof?.displayName || `Player ${resolved.publicId}`,
      photoUrl: prof?.photoUrl || null,
    },
  ];

  const upd = await pool.query(
    `UPDATE public.wedding_bookings
       SET invited_guest_uids = $2::jsonb,
           invited_guests_meta = $3::jsonb,
           updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [rec.id, JSON.stringify(nextUids), JSON.stringify(nextMeta)]
  );
  const updated = rowToWeddingRecord(upd.rows[0]);
  const clientUpdated = serializeWeddingForClient(updated);
  const nowMs = Date.now();

  await notifyUser(
    resolved.uid,
    'Wedding Invitation',
    `You are invited to ${updated.partnerAName} & ${updated.partnerBName}'s Wedding Room in CP Mall!`,
    { weddingId: updated.id, roomId: updated.roomId, action: 'wedding_invite' },
    params.hub
  );

  broadcastWeddingEvent(params.hub, updated, {
    type: 'wedding:updated',
    bookingId: updated.id,
    booking: clientUpdated,
    serverNowMs: nowMs,
  });

  return { booking: clientUpdated, serverNowMs: nowMs };
}

export async function confirmWeddingRingExchange(params: {
  actorUid: string;
  bookingId: string;
  hub?: WeddingRealtimeDispatcher | null;
}): Promise<{ booking: WeddingBookingRecord; celebrated: boolean; serverNowMs: number }> {
  await tickWeddingLifecycle(params.hub);
  const txClient = await pool.connect();
  let updated: WeddingBookingRecord;
  let justCompleted = false;
  try {
    await txClient.query('BEGIN');
    const rowRes = await txClient.query(
      `SELECT * FROM public.wedding_bookings WHERE id = $1 FOR UPDATE`,
      [params.bookingId]
    );
    if (!rowRes.rows[0]) {
      throw Object.assign(new Error('Wedding room booking not found.'), { statusCode: 404 });
    }
    const rec = rowToWeddingRecord(rowRes.rows[0]);
    if (!isWeddingPartner(rec, params.actorUid)) {
      throw Object.assign(
        new Error('Only the wedding couple partners can confirm the ring exchange.'),
        { statusCode: 403 }
      );
    }
    if (rec.status !== 'live' || Date.now() >= Date.parse(rec.endsAt)) {
      throw Object.assign(new Error('Ring exchange is only available while the Wedding Room is live.'), {
        statusCode: 400,
      });
    }

    const nextA = rec.ringExchangeA || params.actorUid === rec.partnerAUid;
    const nextB = rec.ringExchangeB || params.actorUid === rec.partnerBUid;
    justCompleted = !rec.ringExchangedAt && nextA && nextB;
    const now = new Date();
    const nextMessages = [...rec.chatMessages];
    const actorName = params.actorUid === rec.partnerAUid ? rec.partnerAName : rec.partnerBName;

    if (justCompleted) {
      nextMessages.push({
        id: `ring-${Date.now()}`,
        senderUid: 'SYSTEM',
        senderPublicId: 'SYSTEM',
        senderName: 'Wedding Ceremony',
        senderPhotoUrl: null,
        body: `💍 ${rec.partnerAName} & ${rec.partnerBName} exchanged their ${rec.ringName} and confirmed their vows! Congratulations!`,
        kind: 'system',
        createdAt: now.toISOString(),
      });
    } else {
      nextMessages.push({
        id: `vow-${Date.now()}`,
        senderUid: 'SYSTEM',
        senderPublicId: 'SYSTEM',
        senderName: 'Wedding Ceremony',
        senderPhotoUrl: null,
        body: `💖 ${actorName} confirmed the Wedding Ring Exchange! Waiting for partner confirmation.`,
        kind: 'system',
        createdAt: now.toISOString(),
      });
    }
    const trimmedMessages = nextMessages.slice(-80);

    const upd = await txClient.query(
      `UPDATE public.wedding_bookings
         SET ring_exchange_a = $2,
             ring_exchange_b = $3,
             ring_exchanged_at = COALESCE(ring_exchanged_at, $4),
             chat_messages = $5::jsonb,
             updated_at = $6
       WHERE id = $1
       RETURNING *`,
      [
        rec.id,
        nextA,
        nextB,
        justCompleted ? now : null,
        JSON.stringify(trimmedMessages),
        now,
      ]
    );
    await txClient.query('COMMIT');
    updated = rowToWeddingRecord(upd.rows[0]);
  } catch (err) {
    await txClient.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    txClient.release();
  }

  const clientUpdated = serializeWeddingForClient(updated);
  const nowMs = Date.now();

  broadcastWeddingEvent(params.hub, updated, {
    type: justCompleted ? 'wedding:celebration' : 'wedding:updated',
    bookingId: updated.id,
    booking: clientUpdated,
    celebrated: justCompleted,
    serverNowMs: nowMs,
  });

  return { booking: clientUpdated, celebrated: justCompleted, serverNowMs: nowMs };
}

export async function updateWeddingSeat(params: {
  actorUid: string;
  actorPublicId: string;
  actorRole: AccountRole;
  bookingId: string;
  action: 'take' | 'leave' | 'mute' | 'unmute';
  seatIndex?: number;
  hub?: WeddingRealtimeDispatcher | null;
}): Promise<{ booking: WeddingBookingRecord; serverNowMs: number }> {
  await tickWeddingLifecycle(params.hub);
  const actorProf =
    params.action === 'take'
      ? (
          await db
            .select({
              displayName: profiles.displayName,
              photoUrl: profiles.photoUrl,
              equippedFrameId: profiles.equippedFrameId,
            })
            .from(profiles)
            .where(eq(profiles.userUid, params.actorUid))
            .limit(1)
        )[0]
      : undefined;

  const txClient = await pool.connect();
  let updated: WeddingBookingRecord;
  try {
    await txClient.query('BEGIN');
    const rowRes = await txClient.query(
      `SELECT * FROM public.wedding_bookings WHERE id = $1 FOR UPDATE`,
      [params.bookingId]
    );
    if (!rowRes.rows[0]) {
      throw Object.assign(new Error('Wedding room booking not found.'), { statusCode: 404 });
    }
    const rec = rowToWeddingRecord(rowRes.rows[0]);
    if (!canUserAccessWedding(rec, params.actorUid, params.actorPublicId, params.actorRole)) {
      throw Object.assign(new Error('You do not have access to this private Wedding Room.'), {
        statusCode: 403,
      });
    }
    if (rec.status !== 'live' || Date.now() >= Date.parse(rec.endsAt)) {
      throw Object.assign(new Error('This Wedding Room is not currently live.'), { statusCode: 400 });
    }

    const seats = rec.seats.map((s) => ({ ...s }));
    const isActorSeat = (s: WeddingSeatState) =>
      s.occupantUid === params.actorUid || s.occupantPublicId === params.actorPublicId;

    if (params.action === 'leave') {
      for (const s of seats) {
        if (isActorSeat(s)) {
          s.occupantUid = null;
          s.occupantPublicId = null;
          s.occupantName = null;
          s.occupantPhotoUrl = null;
          s.occupantFrameId = null;
          s.isMuted = false;
        }
      }
    } else if (params.action === 'mute' || params.action === 'unmute') {
      const mine = seats.find(isActorSeat);
      if (mine) {
        mine.isMuted = params.action === 'mute';
      }
    } else if (params.action === 'take') {
      const idx = Number(params.seatIndex);
      if (!Number.isInteger(idx) || idx < 0 || idx >= WEDDING_TOTAL_SEATS) {
        throw Object.assign(new Error('Invalid wedding seat index.'), { statusCode: 400 });
      }
      // Enforce reserved couple thrones (seat 0 = Partner A, seat 1 = Partner B)
      if (idx === 0 && params.actorUid !== rec.partnerAUid) {
        throw Object.assign(
          new Error(`Seat 1 is exclusively reserved for ${rec.partnerAName}.`),
          { statusCode: 403 }
        );
      }
      if (idx === 1 && params.actorUid !== rec.partnerBUid) {
        throw Object.assign(
          new Error(`Seat 2 is exclusively reserved for ${rec.partnerBName}.`),
          { statusCode: 403 }
        );
      }
      if (seats[idx].occupantUid && !isActorSeat(seats[idx])) {
        throw Object.assign(new Error('This seat is already occupied.'), { statusCode: 409 });
      }

      // Vacate previous seat if moving
      for (const s of seats) {
        if (isActorSeat(s)) {
          s.occupantUid = null;
          s.occupantPublicId = null;
          s.occupantName = null;
          s.occupantPhotoUrl = null;
          s.occupantFrameId = null;
          s.isMuted = false;
        }
      }
      seats[idx] = {
        ...seats[idx],
        occupantUid: params.actorUid,
        occupantPublicId: params.actorPublicId,
        occupantName: actorProf?.displayName || `Player ${params.actorPublicId}`,
        occupantPhotoUrl: actorProf?.photoUrl || null,
        occupantFrameId: actorProf?.equippedFrameId || null,
        isMuted: false,
      };
    }

    const upd = await txClient.query(
      `UPDATE public.wedding_bookings
         SET seats = $2::jsonb, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [rec.id, JSON.stringify(seats)]
    );
    await txClient.query('COMMIT');
    updated = rowToWeddingRecord(upd.rows[0]);
  } catch (err) {
    await txClient.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    txClient.release();
  }

  const clientUpdated = serializeWeddingForClient(updated);
  const nowMs = Date.now();

  broadcastWeddingEvent(params.hub, updated, {
    type: 'wedding:updated',
    bookingId: updated.id,
    booking: clientUpdated,
    serverNowMs: nowMs,
  });

  return { booking: clientUpdated, serverNowMs: nowMs };
}

export async function postWeddingChatMessage(params: {
  actorUid: string;
  actorPublicId: string;
  actorRole: AccountRole;
  bookingId: string;
  body: string;
  hub?: WeddingRealtimeDispatcher | null;
}): Promise<{ booking: WeddingBookingRecord; message: WeddingChatMessage; serverNowMs: number }> {
  await tickWeddingLifecycle(params.hub);
  const cleanBody = String(params.body || '').trim().slice(0, 240);
  if (!cleanBody) {
    throw Object.assign(new Error('Message cannot be empty.'), { statusCode: 400 });
  }

  const [prof] = await db
    .select({ displayName: profiles.displayName, photoUrl: profiles.photoUrl })
    .from(profiles)
    .where(eq(profiles.userUid, params.actorUid))
    .limit(1);

  const msg: WeddingChatMessage = {
    id: `wmsg-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    senderUid: params.actorPublicId,
    senderPublicId: params.actorPublicId,
    senderName: prof?.displayName || `Player ${params.actorPublicId}`,
    senderPhotoUrl: prof?.photoUrl || null,
    body: cleanBody,
    kind: 'chat',
    createdAt: new Date().toISOString(),
  };

  const txClient = await pool.connect();
  let updated: WeddingBookingRecord;
  try {
    await txClient.query('BEGIN');
    const rowRes = await txClient.query(
      `SELECT * FROM public.wedding_bookings WHERE id = $1 FOR UPDATE`,
      [params.bookingId]
    );
    if (!rowRes.rows[0]) {
      throw Object.assign(new Error('Wedding room booking not found.'), { statusCode: 404 });
    }
    const rec = rowToWeddingRecord(rowRes.rows[0]);
    if (!canUserAccessWedding(rec, params.actorUid, params.actorPublicId, params.actorRole)) {
      throw Object.assign(new Error('You do not have access to this private Wedding Room.'), {
        statusCode: 403,
      });
    }
    if (rec.status !== 'live' || Date.now() >= Date.parse(rec.endsAt)) {
      throw Object.assign(new Error('This Wedding Room is not currently live.'), { statusCode: 400 });
    }

    const nextMessages = [...rec.chatMessages, msg].slice(-80);
    const upd = await txClient.query(
      `UPDATE public.wedding_bookings
         SET chat_messages = $2::jsonb, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [rec.id, JSON.stringify(nextMessages)]
    );
    await txClient.query('COMMIT');
    updated = rowToWeddingRecord(upd.rows[0]);
  } catch (err) {
    await txClient.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    txClient.release();
  }

  const clientUpdated = serializeWeddingForClient(updated);
  const nowMs = Date.now();

  broadcastWeddingEvent(params.hub, updated, {
    type: 'wedding:chat',
    bookingId: updated.id,
    message: msg,
    booking: clientUpdated,
    serverNowMs: nowMs,
  });

  return { booking: clientUpdated, message: msg, serverNowMs: nowMs };
}

export async function sendWeddingGift(params: {
  actorUid: string;
  actorPublicId: string;
  actorRole: AccountRole;
  bookingId: string;
  recipientTarget: 'partner_a' | 'partner_b';
  giftId: string;
  quantity?: number;
  idempotencyKey?: string;
  hub?: WeddingRealtimeDispatcher | null;
}) {
  await tickWeddingLifecycle(params.hub);
  const rec = await getWeddingBookingRawById(params.bookingId);
  if (!rec) {
    throw Object.assign(new Error('Wedding room booking not found.'), { statusCode: 404 });
  }
  if (!canUserAccessWedding(rec, params.actorUid, params.actorPublicId, params.actorRole)) {
    throw Object.assign(new Error('You do not have access to this private Wedding Room.'), {
      statusCode: 403,
    });
  }
  if (rec.status !== 'live' || Date.now() >= Date.parse(rec.endsAt)) {
    throw Object.assign(new Error('This Wedding Room is not currently live.'), { statusCode: 400 });
  }

  const recipientUid =
    params.recipientTarget === 'partner_b' ? rec.partnerBUid : rec.partnerAUid;
  const recipientName =
    params.recipientTarget === 'partner_b' ? rec.partnerBName : rec.partnerAName;

  if (recipientUid === params.actorUid) {
    throw Object.assign(new Error('Select your partner or the other bride/groom to send a wedding gift.'), {
      statusCode: 400,
    });
  }

  const qty = Math.max(1, Math.min(99, Math.floor(Number(params.quantity || 1))));
  const giftTx = await sendGiftAtomic({
    senderUid: params.actorUid,
    recipientUid,
    giftId: params.giftId,
    quantity: qty,
    roomId: rec.roomId,
    customMessage: `Wedding Blessing in ${rec.title}`,
    idempotencyKey: params.idempotencyKey,
  });

  const totalCost = Number(giftTx.coinsSpent || 0);
  const giftName = giftTx.gift?.name || 'Wedding Gift';

  if (giftTx.deduplicated) {
    const latest = (await getWeddingBookingRawById(rec.id)) || rec;
    return {
      booking: serializeWeddingForClient(latest),
      totalCost,
      giftName,
      serverNowMs: Date.now(),
    };
  }

  const [prof] = await db
    .select({ displayName: profiles.displayName, photoUrl: profiles.photoUrl })
    .from(profiles)
    .where(eq(profiles.userUid, params.actorUid))
    .limit(1);

  const senderName = prof?.displayName || `Player ${params.actorPublicId}`;
  const msg: WeddingChatMessage = {
    id: `wgift-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    senderUid: params.actorPublicId,
    senderPublicId: params.actorPublicId,
    senderName,
    senderPhotoUrl: prof?.photoUrl || null,
    body: `🎁 Sent ${qty}× ${giftName} to ${recipientName}!`,
    kind: 'gift',
    createdAt: new Date().toISOString(),
  };

  const txClient = await pool.connect();
  let updated: WeddingBookingRecord;
  try {
    await txClient.query('BEGIN');
    const lockedRes = await txClient.query(
      `SELECT * FROM public.wedding_bookings WHERE id = $1 FOR UPDATE`,
      [rec.id]
    );
    const lockedRec = lockedRes.rows[0] ? rowToWeddingRecord(lockedRes.rows[0]) : rec;
    const nextMessages = [...lockedRec.chatMessages, msg].slice(-80);
    const upd = await txClient.query(
      `UPDATE public.wedding_bookings
         SET gift_total_coins = gift_total_coins + $2,
             chat_messages = $3::jsonb,
             updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [rec.id, totalCost, JSON.stringify(nextMessages)]
    );
    await txClient.query('COMMIT');
    updated = rowToWeddingRecord(upd.rows[0]);
  } catch (err) {
    await txClient.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    txClient.release();
  }

  const clientUpdated = serializeWeddingForClient(updated);
  const nowMs = Date.now();

  broadcastWeddingEvent(params.hub, updated, {
    type: 'wedding:gift',
    bookingId: updated.id,
    senderName,
    recipientName,
    giftName,
    quantity: qty,
    totalCost,
    message: msg,
    booking: clientUpdated,
    serverNowMs: nowMs,
  });

  return {
    booking: clientUpdated,
    totalCost,
    giftName,
    serverNowMs: nowMs,
  };
}

export async function endWeddingBooking(params: {
  actorUid: string;
  actorRole: AccountRole;
  bookingId: string;
  hub?: WeddingRealtimeDispatcher | null;
}): Promise<{ booking: WeddingBookingRecord; serverNowMs: number }> {
  await ensureWeddingTableReady();
  const rec = await getWeddingBookingRawById(params.bookingId);
  if (!rec) {
    throw Object.assign(new Error('Wedding room booking not found.'), { statusCode: 404 });
  }
  if (!isWeddingPartner(rec, params.actorUid) && !isSuperAdminRole(params.actorRole)) {
    throw Object.assign(
      new Error('Only the wedding couple or a Super Admin can end this wedding session.'),
      { statusCode: 403 }
    );
  }
  if (rec.status === 'ended' || rec.status === 'cancelled') {
    return { booking: serializeWeddingForClient(rec), serverNowMs: Date.now() };
  }

  // IMPORTANT: Ending the wedding room session NEVER alters cp_relationships!
  const upd = await pool.query(
    `UPDATE public.wedding_bookings
       SET status = 'ended', updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [rec.id]
  );
  const updated = rowToWeddingRecord(upd.rows[0]);
  const clientUpdated = serializeWeddingForClient(updated);
  const nowMs = Date.now();

  broadcastWeddingEvent(params.hub, updated, {
    type: 'wedding:ended',
    bookingId: updated.id,
    booking: clientUpdated,
    serverNowMs: nowMs,
    reason: 'The Wedding Room ceremony has ended. Your CP partnership remains active!',
  });

  return { booking: clientUpdated, serverNowMs: nowMs };
}
