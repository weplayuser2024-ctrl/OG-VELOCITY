import crypto from 'node:crypto';
import { and, desc, eq, inArray, lt, ne, or, sql } from 'drizzle-orm';
import { db, ensureTableWithAdminFallback, pool } from '../src/db/index.ts';
import {
  friends,
  groupChats,
  groupMembers,
  groupMessages,
  legalAcknowledgements,
  legalDocuments,
  messages,
  notifications,
  privatePhotos,
  profiles,
  profileVisitors,
  reports,
  userMusicTracks,
  users,
  vipMemberships,
} from '../src/db/schema.ts';
import { getFullUserView, resolveUserByUidOrPublicId, sendGiftAtomic } from '../src/db/repository.ts';

const PRIVATE_PHOTO_SIGNING_SECRET =
  process.env.SESSION_SECRET ||
  process.env.PRIVATE_MEDIA_SECRET ||
  crypto.randomBytes(32).toString('hex');

const DEFAULT_LEGAL_DOCUMENTS: Array<{
  slug: string;
  category: 'policy' | 'community' | 'game_rule';
  title: string;
  sortOrder: number;
  requiresAcknowledgement: boolean;
  content: string;
}> = [
  {
    slug: 'app-terms-and-conditions',
    category: 'policy',
    title: 'Application Terms & Conditions',
    sortOrder: 1,
    requiresAcknowledgement: true,
    content: [
      'Welcome to OG VELOCITY. By creating an account or accessing any feature of OG VELOCITY, you agree to comply with these Terms & Conditions.',
      '1. Account Integrity: Each account is tied to a unique User ID. Selling, transferring, sharing credentials, or impersonating official staff is strictly prohibited.',
      '2. Virtual Currency & Items: OG Coins, VIP memberships, frames, rings, and virtual gifts have no real-world cash redemption value outside authorized platform mechanics and are non-refundable once delivered.',
      '3. Payment Verification: Coin top-ups and VIP purchases are credited only after verified payment reconciliation. Submitting forged UTRs, duplicate payment proofs, or fraudulent chargebacks will result in permanent suspension.',
      '4. Privacy & Visibility: Profile visits may be visible to users who hold an active VIP membership. Blocked users cannot view or interact with your profile.',
      '5. Enforcement: OG VELOCITY reserves the right to restrict, mute, suspend, or terminate accounts that violate these terms or threaten platform safety.',
    ].join('\n\n'),
  },
  {
    slug: 'community-guidelines',
    category: 'community',
    title: 'Community Guidelines',
    sortOrder: 2,
    requiresAcknowledgement: true,
    content: [
      'OG VELOCITY is built for respectful social voice hangout, friendships, and friendly competition.',
      '1. Zero Tolerance for Harassment: Abusive language, hate speech, threats, stalking, sexual harassment, or targeted bullying in voice rooms, chats, or Moments is strictly forbidden.',
      '2. Authentic Identity & Content: Do not post sexually explicit media, graphic violence, scams, phishing links, or fake profiles.',
      '3. Private Media Safety: Private disappearing photos are designed for single-view ephemeral sharing. Attempting to capture, redistribute, or extort private media violates community policy and may result in permanent ban.',
      '4. Respect Consent: Honor blocks, unfriend actions, and room moderation decisions immediately.',
    ].join('\n\n'),
  },
  {
    slug: 'voice-room-rules',
    category: 'community',
    title: 'Voice Room Rules',
    sortOrder: 3,
    requiresAcknowledgement: false,
    content: [
      '1. Microphone Etiquette: Keep audio clear and respectful. Excessive screaming, ear-rape audio, or malicious soundboards are prohibited.',
      '2. Room Ownership & Moderation: Room owners and appointed room admins may mute, lock seats, kick, or remove disruptive users to keep the room welcoming.',
      '3. Music Playback: Only play authorized tracks from the OG VELOCITY Music Library. Copyright-infringing or offensive broadcasts are not allowed.',
      '4. Passcode & Private Rooms: Respect room locks and entry permissions. Exploiting bugs to bypass kicks or passcodes leads to account sanctions.',
    ].join('\n\n'),
  },
  {
    slug: 'gifting-rules',
    category: 'policy',
    title: 'Gifting Rules',
    sortOrder: 4,
    requiresAcknowledgement: false,
    content: [
      '1. Finality of Gifts: All virtual gifts sent in Voice Rooms, Personal Chats, or Group Chats are processed atomically on the server and cannot be reversed once confirmed.',
      '2. VIP & Super Gifts: VIP Exclusive Gifts require the sender to hold an active VIP membership at or above the required tier. Super Gifts trigger full-screen HD animations and follow configured eligibility rules.',
      '3. Charm & Leaderboards: Charm points, Gift Wall counters, PK points, and ranking totals are computed strictly from verified server transactions.',
      '4. Anti-Fraud: Using unauthorized scripts, duplicate-send exploits, or fraudulent coin sources voids gift rewards and forfeits balances.',
    ].join('\n\n'),
  },
  {
    slug: 'game-rules-general',
    category: 'game_rule',
    title: 'Game Rules (General)',
    sortOrder: 5,
    requiresAcknowledgement: false,
    content: [
      '1. Authoritative Server Rules: All multiplayer match states, turn timers, coin entry stakes, and payouts are validated exclusively on the OG VELOCITY game server.',
      '2. Fair Play: Collusion, win-trading, multi-accounting, bot assistance, or intentional disconnect abuse is strictly prohibited.',
      '3. Disconnections: If a player disconnects during an active match, turn timers continue automatically. Repeated abandonment results in match forfeiture.',
      '4. Coin Stakes: Verify your coin balance and match stake before joining. Winnings are credited automatically upon verified match completion.',
    ].join('\n\n'),
  },
  {
    slug: 'ludo-rules',
    category: 'game_rule',
    title: 'Ludo Rules',
    sortOrder: 6,
    requiresAcknowledgement: false,
    content: [
      '1. Objective: Race all four tokens from your home base around the board and into the center Home triangle before your opponents.',
      '2. Entering the Board: Roll a 6 to bring a token out onto your starting square. Rolling a 6 grants an extra roll (three consecutive 6s forfeit the turn).',
      '3. Capturing & Safe Zones: Landing on an opponent token outside a star safe square sends it back to base and grants a bonus roll. Safe squares protect all tokens on them.',
      '4. Winning: Exact dice roll is required to enter Home. The first player to bring all four tokens Home wins the match.',
    ].join('\n\n'),
  },
  {
    slug: 'chess-rules',
    category: 'game_rule',
    title: 'Chess Rules',
    sortOrder: 7,
    requiresAcknowledgement: false,
    content: [
      '1. Standard FIDE Movement: White moves first. Pawns, Rooks, Knights, Bishops, Queens, and Kings follow standard international chess movement, including castling, en passant, and pawn promotion.',
      '2. Check & Checkmate: You may not make a move that leaves your King in check. Delivering checkmate immediately wins the game.',
      '3. Clocks & Draws: Running out of time loses the game unless the opponent lacks sufficient mating material. Stalemate, threefold repetition, or mutual draw ends in a draw.',
      '4. Zero Engine Assistance: Using external chess engines or move-assist tools is a bannable fair-play violation.',
    ].join('\n\n'),
  },
  {
    slug: 'carrom-rules',
    category: 'game_rule',
    title: 'Carrom Rules',
    sortOrder: 8,
    requiresAcknowledgement: false,
    content: [
      '1. Objective: Pocket all coins of your assigned color (White or Black) before your opponent.',
      '2. The Red Queen: After pocketing the Queen, you must cover it by pocketing one of your own coins on the same or immediately following shot; otherwise the Queen returns to the center.',
      '3. Fouls: Pocketing the striker results in a foul, returning one pocketed coin to the center and ending your turn.',
      '4. Turn Continuation: Successfully pocketing your own coin without a foul grants another strike.',
    ].join('\n\n'),
  },
  {
    slug: '8-ball-pool-rules',
    category: 'game_rule',
    title: '8 Ball Pool Rules',
    sortOrder: 9,
    requiresAcknowledgement: false,
    content: [
      '1. Break & Table Open: The table remains open after the break until a player legally pockets a Solid (1–7) or Stripe (9–15) ball to claim that group.',
      '2. Legal Shots: You must hit one of your group balls first, and either pocket a target ball or drive any ball to a rail.',
      '3. Fouls & Ball-in-Hand: Pocketing the cue ball (scratch), failing to hit your group first, or failing to hit a rail gives the opponent ball-in-hand.',
      '4. The 8-Ball: Once all balls in your group are cleared, legally pocket the 8-ball to win. Pocketing the 8-ball early or scratching on the 8-ball loses the match.',
    ].join('\n\n'),
  },
  {
    slug: 'reporting-and-fair-play-rules',
    category: 'community',
    title: 'Reporting and Fair Play Rules',
    sortOrder: 10,
    requiresAcknowledgement: false,
    content: [
      '1. Confidential Reporting: You can report abusive users, inappropriate Moments, private media misconduct, or problematic groups via the Report menu. Reporter identities are never disclosed to the reported user.',
      '2. Evidence & Review: Provide accurate categories and details. Authorized moderators review reports with full audit logging.',
      '3. Anti-Spam Reporting: Filing malicious false reports or spamming the report system is itself a violation and may lead to account restrictions.',
      '4. Appeals & Safety: Accounts flagged for fair-play violations or scam attempts are reviewed against server transaction and match logs.',
    ].join('\n\n'),
  },
];

let upgradeInitialized = false;
let cleanupTimer: ReturnType<typeof setInterval> | null = null;

async function ensureColumnSafe(table: string, column: string, definitionSql: string): Promise<void> {
  const safeTable = table.replace(/[^a-zA-Z0-9_]/g, '');
  const safeCol = column.replace(/[^a-zA-Z0-9_]/g, '');
  if (!safeTable || !safeCol) return;
  try {
    const check = await pool.query<{ exists: boolean }>(
      `SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2
      ) AS exists`,
      [safeTable, safeCol]
    );
    if (check.rows[0]?.exists) return;
    await pool.query(`ALTER TABLE public."${safeTable}" ADD COLUMN IF NOT EXISTS "${safeCol}" ${definitionSql};`);
  } catch (err) {
    console.warn(`[upgradeService] Could not add column ${safeTable}.${safeCol}:`, err instanceof Error ? err.message : err);
  }
}

export async function ensureUpgradeTablesAndSeed(): Promise<void> {
  if (upgradeInitialized) return;
  upgradeInitialized = true;

  await ensureColumnSafe('profiles', 'hide_server_gift_notifications', 'BOOLEAN NOT NULL DEFAULT false');
  await ensureColumnSafe('user_music_tracks', 'enabled', 'BOOLEAN NOT NULL DEFAULT true');
  await ensureColumnSafe('user_music_tracks', 'is_admin_library', 'BOOLEAN NOT NULL DEFAULT false');

  await ensureTableWithAdminFallback(
    'profile_visitors',
    `CREATE TABLE IF NOT EXISTS public.profile_visitors (
      id SERIAL PRIMARY KEY,
      target_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
      visitor_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
      visited_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS profile_visitors_target_idx ON public.profile_visitors (target_uid, visited_at DESC);
    CREATE INDEX IF NOT EXISTS profile_visitors_pair_idx ON public.profile_visitors (target_uid, visitor_uid, visited_at DESC);`
  );

  await ensureTableWithAdminFallback(
    'group_chats',
    `CREATE TABLE IF NOT EXISTS public.group_chats (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      avatar_url TEXT,
      owner_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS group_chats_owner_idx ON public.group_chats (owner_uid, updated_at DESC);`
  );

  await ensureTableWithAdminFallback(
    'group_members',
    `CREATE TABLE IF NOT EXISTS public.group_members (
      id SERIAL PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES public.group_chats(id) ON DELETE CASCADE,
      user_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
      role TEXT NOT NULL DEFAULT 'member',
      status TEXT NOT NULL DEFAULT 'active',
      muted BOOLEAN NOT NULL DEFAULT false,
      invited_by_uid TEXT,
      joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS group_members_group_user_idx ON public.group_members (group_id, user_uid);
    CREATE INDEX IF NOT EXISTS group_members_user_status_idx ON public.group_members (user_uid, status);`
  );

  await ensureTableWithAdminFallback(
    'group_messages',
    `CREATE TABLE IF NOT EXISTS public.group_messages (
      id SERIAL PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES public.group_chats(id) ON DELETE CASCADE,
      sender_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
      kind TEXT NOT NULL DEFAULT 'text',
      body TEXT NOT NULL,
      media_url TEXT,
      metadata_json JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS group_messages_group_idx ON public.group_messages (group_id, created_at DESC);`
  );

  await ensureTableWithAdminFallback(
    'private_photos',
    `CREATE TABLE IF NOT EXISTS public.private_photos (
      id TEXT PRIMARY KEY,
      message_id INTEGER,
      sender_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
      recipient_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
      media_url TEXT NOT NULL,
      duration_seconds INTEGER NOT NULL DEFAULT 5,
      status TEXT NOT NULL DEFAULT 'unopened',
      first_opened_at TIMESTAMPTZ,
      expires_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS private_photos_recipient_idx ON public.private_photos (recipient_uid, status);
    CREATE INDEX IF NOT EXISTS private_photos_expires_idx ON public.private_photos (status, expires_at);
    CREATE INDEX IF NOT EXISTS private_photos_message_idx ON public.private_photos (message_id);`
  );

  await ensureTableWithAdminFallback(
    'legal_documents',
    `CREATE TABLE IF NOT EXISTS public.legal_documents (
      slug TEXT PRIMARY KEY,
      category TEXT NOT NULL DEFAULT 'policy',
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 10,
      requires_acknowledgement BOOLEAN NOT NULL DEFAULT false,
      published BOOLEAN NOT NULL DEFAULT true,
      updated_by_uid TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS legal_documents_sort_idx ON public.legal_documents (published, sort_order);`
  );

  await ensureTableWithAdminFallback(
    'legal_acknowledgements',
    `CREATE TABLE IF NOT EXISTS public.legal_acknowledgements (
      id SERIAL PRIMARY KEY,
      user_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
      document_slug TEXT NOT NULL REFERENCES public.legal_documents(slug) ON DELETE CASCADE,
      version INTEGER NOT NULL,
      acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS legal_ack_user_doc_idx ON public.legal_acknowledgements (user_uid, document_slug);`
  );

  // Seed default legal & game rules if missing
  for (const doc of DEFAULT_LEGAL_DOCUMENTS) {
    await db
      .insert(legalDocuments)
      .values({
        slug: doc.slug,
        category: doc.category,
        title: doc.title,
        content: doc.content,
        version: 1,
        sortOrder: doc.sortOrder,
        requiresAcknowledgement: doc.requiresAcknowledgement,
        published: true,
      })
      .onConflictDoNothing({ target: legalDocuments.slug });
  }

  // Start periodic backend sweeper to purge expired private photo payloads
  if (!cleanupTimer) {
    cleanupTimer = setInterval(() => {
      void purgeExpiredPrivatePhotos().catch(() => {});
    }, 60_000);
    cleanupTimer.unref?.();
  }
}

// ============================================================================
// 1. VIP PROFILE VISITORS
// ============================================================================

export async function isBlockedBetween(uidA: string, uidB: string): Promise<boolean> {
  if (!uidA || !uidB || uidA === uidB) return false;
  const rows = await db
    .select({ id: friends.id })
    .from(friends)
    .where(
      and(
        eq(friends.status, 'blocked'),
        or(
          and(eq(friends.requesterUid, uidA), eq(friends.addresseeUid, uidB)),
          and(eq(friends.requesterUid, uidB), eq(friends.addresseeUid, uidA))
        )
      )
    )
    .limit(1);
  return rows.length > 0;
}

export async function recordProfileVisit(visitorUid: string, targetUid: string): Promise<void> {
  if (!visitorUid || !targetUid || visitorUid === targetUid) return;
  await ensureUpgradeTablesAndSeed();

  // Respect blocked relationships
  if (await isBlockedBetween(visitorUid, targetUid)) return;

  // Respect visitor privacy preference (if visitor enabled hideLastSeen, still skip? No — prompt says respect blocked-user & privacy; let's skip if visitor opted into hideLastSeen? Wait: prompt says "Respect blocked-user relationships and applicable privacy settings." Checking hideLastSeen keeps invisible users private.)
  const [visitorProf] = await db
    .select({ hideLastSeen: profiles.hideLastSeen })
    .from(profiles)
    .where(eq(profiles.userUid, visitorUid))
    .limit(1);
  if (visitorProf?.hideLastSeen) return;

  // Deduplicate rapid repeated screen refreshes within 5 minutes
  const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);
  const recent = await db
    .select({ id: profileVisitors.id, visitedAt: profileVisitors.visitedAt })
    .from(profileVisitors)
    .where(
      and(
        eq(profileVisitors.targetUid, targetUid),
        eq(profileVisitors.visitorUid, visitorUid)
      )
    )
    .orderBy(desc(profileVisitors.visitedAt))
    .limit(1);

  if (recent[0] && recent[0].visitedAt.getTime() >= fiveMinAgo.getTime()) {
    return;
  }

  await db.insert(profileVisitors).values({
    targetUid,
    visitorUid,
    visitedAt: new Date(),
  });
}

export async function hasActiveVipMembership(uid: string): Promise<{ active: boolean; level: number; expiresAt: string | null }> {
  const [vip] = await db
    .select()
    .from(vipMemberships)
    .where(eq(vipMemberships.userUid, uid))
    .limit(1);
  if (!vip) return { active: false, level: 0, expiresAt: null };
  const now = Date.now();
  const isExpired = vip.expiresAt ? vip.expiresAt.getTime() <= now : false;
  const active = vip.vipStatus === 'active' && !isExpired && Number(vip.vipLevel ?? 0) >= 1;
  return {
    active,
    level: active ? Number(vip.vipLevel ?? 0) : 0,
    expiresAt: vip.expiresAt ? vip.expiresAt.toISOString() : null,
  };
}

export async function listVipProfileVisitors(targetUid: string, limit = 60): Promise<{
  vipRequired: boolean;
  vipLevel: number;
  totalVisits: number;
  visitors: Array<{
    id: number;
    visitorUid: string;
    publicId: string;
    displayName: string;
    photoUrl: string | null;
    vipLevel: number;
    equippedFrameId: string | null;
    visitedAt: string;
  }>;
}> {
  await ensureUpgradeTablesAndSeed();
  const vipStatus = await hasActiveVipMembership(targetUid);
  if (!vipStatus.active) {
    return {
      vipRequired: true,
      vipLevel: 0,
      totalVisits: 0,
      visitors: [],
    };
  }

  // Exclude blocked users in either direction
  const blockRows = await db
    .select({ requesterUid: friends.requesterUid, addresseeUid: friends.addresseeUid })
    .from(friends)
    .where(
      and(
        eq(friends.status, 'blocked'),
        or(eq(friends.requesterUid, targetUid), eq(friends.addresseeUid, targetUid))
      )
    );
  const blockedSet = new Set<string>();
  for (const r of blockRows) {
    blockedSet.add(r.requesterUid === targetUid ? r.addresseeUid : r.requesterUid);
  }

  const rows = await db
    .select({
      id: profileVisitors.id,
      visitorUid: profileVisitors.visitorUid,
      visitedAt: profileVisitors.visitedAt,
      publicId: users.publicId,
      displayName: profiles.displayName,
      photoUrl: profiles.photoUrl,
      equippedFrameId: profiles.equippedFrameId,
      vipLevel: vipMemberships.vipLevel,
      vipStatus: vipMemberships.vipStatus,
      vipExpiresAt: vipMemberships.expiresAt,
    })
    .from(profileVisitors)
    .innerJoin(users, eq(users.uid, profileVisitors.visitorUid))
    .innerJoin(profiles, eq(profiles.userUid, profileVisitors.visitorUid))
    .leftJoin(vipMemberships, eq(vipMemberships.userUid, profileVisitors.visitorUid))
    .where(and(eq(profileVisitors.targetUid, targetUid), ne(profileVisitors.visitorUid, targetUid)))
    .orderBy(desc(profileVisitors.visitedAt))
    .limit(Math.max(1, Math.min(100, limit)));

  const now = Date.now();
  const filtered = rows
    .filter((r) => !blockedSet.has(r.visitorUid))
    .map((r) => {
      const vActive =
        r.vipStatus === 'active' &&
        (!r.vipExpiresAt || r.vipExpiresAt.getTime() > now) &&
        Number(r.vipLevel ?? 0) > 0;
      return {
        id: r.id,
        visitorUid: r.visitorUid,
        publicId: r.publicId,
        displayName: r.displayName,
        photoUrl: r.photoUrl,
        vipLevel: vActive ? Number(r.vipLevel ?? 0) : 0,
        equippedFrameId: r.equippedFrameId,
        visitedAt: r.visitedAt.toISOString(),
      };
    });

  return {
    vipRequired: false,
    vipLevel: vipStatus.level,
    totalVisits: filtered.length,
    visitors: filtered,
  };
}

// ============================================================================
// 2. PRIVATE DISAPPEARING PHOTOS (5–10 SECONDS, SINGLE VIEW, SERVER-ENFORCED)
// ============================================================================

export function signPrivatePhotoToken(photoId: string, recipientUid: string, expiresAtMs: number): string {
  const payload = `${photoId}.${recipientUid}.${expiresAtMs}`;
  const sig = crypto
    .createHmac('sha256', PRIVATE_PHOTO_SIGNING_SECRET)
    .update(payload)
    .digest('base64url');
  return `${expiresAtMs}.${sig}`;
}

export function verifyPrivatePhotoToken(photoId: string, recipientUid: string, token: string): boolean {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return false;
  const expiresAtMs = Number(parts[0]);
  if (!Number.isFinite(expiresAtMs) || Date.now() > expiresAtMs + 1500) return false;
  const expected = signPrivatePhotoToken(photoId, recipientUid, expiresAtMs);
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function purgeExpiredPrivatePhotos(): Promise<number> {
  await ensureUpgradeTablesAndSeed();
  const now = new Date();
  const expired = await db
    .update(privatePhotos)
    .set({
      status: 'expired',
      mediaUrl: '',
    })
    .where(
      and(
        eq(privatePhotos.status, 'viewing'),
        lt(privatePhotos.expiresAt, now)
      )
    )
    .returning({ id: privatePhotos.id });
  return expired.length;
}

export async function createPrivatePhoto(params: {
  senderUid: string;
  recipientUid: string;
  mediaUrl: string;
  durationSeconds: number;
  messageId?: number | null;
}) {
  await ensureUpgradeTablesAndSeed();
  const duration = Math.max(5, Math.min(10, Math.floor(Number(params.durationSeconds) || 5)));
  const id = `pphoto-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
  const [created] = await db
    .insert(privatePhotos)
    .values({
      id,
      messageId: params.messageId ?? null,
      senderUid: params.senderUid,
      recipientUid: params.recipientUid,
      mediaUrl: params.mediaUrl,
      durationSeconds: duration,
      status: 'unopened',
      firstOpenedAt: null,
      expiresAt: null,
      createdAt: new Date(),
    })
    .returning();
  return created;
}

export async function openPrivatePhoto(photoId: string, viewerUid: string): Promise<{
  ok: boolean;
  expired?: boolean;
  error?: string;
  photoId?: string;
  durationSeconds?: number;
  remainingMs?: number;
  expiresAt?: string;
  mediaAccessUrl?: string;
}> {
  await ensureUpgradeTablesAndSeed();
  await purgeExpiredPrivatePhotos();

  const [row] = await db
    .select()
    .from(privatePhotos)
    .where(eq(privatePhotos.id, photoId))
    .limit(1);

  if (!row) {
    return { ok: false, expired: true, error: 'Photo Expired' };
  }

  // Only the intended receiver can unlock and view the private photo
  if (row.recipientUid !== viewerUid) {
    return { ok: false, error: 'Only the recipient can open this private photo.' };
  }

  if (row.status === 'expired' || !row.mediaUrl) {
    return { ok: false, expired: true, error: 'Photo Expired' };
  }

  const now = new Date();
  if (row.status === 'viewing') {
    if (!row.expiresAt || row.expiresAt.getTime() <= now.getTime()) {
      await db
        .update(privatePhotos)
        .set({ status: 'expired', mediaUrl: '' })
        .where(eq(privatePhotos.id, row.id));
      return { ok: false, expired: true, error: 'Photo Expired' };
    }
    // Single viewing session policy: already opened once — reject reopen
    await db
      .update(privatePhotos)
      .set({ status: 'expired', mediaUrl: '' })
      .where(eq(privatePhotos.id, row.id));
    return { ok: false, expired: true, error: 'Photo Expired' };
  }

  // First-time open: start countdown timer now!
  const durationSec = Math.max(5, Math.min(10, Number(row.durationSeconds) || 5));
  const expiresAt = new Date(now.getTime() + durationSec * 1000);
  const updated = await db
    .update(privatePhotos)
    .set({
      status: 'viewing',
      firstOpenedAt: now,
      expiresAt,
    })
    .where(and(eq(privatePhotos.id, row.id), eq(privatePhotos.status, 'unopened')))
    .returning();

  if (!updated[0]) {
    return { ok: false, expired: true, error: 'Photo Expired' };
  }

  const token = signPrivatePhotoToken(row.id, viewerUid, expiresAt.getTime());
  return {
    ok: true,
    photoId: row.id,
    durationSeconds: durationSec,
    remainingMs: durationSec * 1000,
    expiresAt: expiresAt.toISOString(),
    mediaAccessUrl: `/api/messages/private-photo/${encodeURIComponent(row.id)}/media?t=${encodeURIComponent(token)}`,
  };
}

export async function expirePrivatePhotoNow(photoId: string, viewerUid: string): Promise<void> {
  await ensureUpgradeTablesAndSeed();
  const [row] = await db
    .select({ id: privatePhotos.id, senderUid: privatePhotos.senderUid, recipientUid: privatePhotos.recipientUid })
    .from(privatePhotos)
    .where(eq(privatePhotos.id, photoId))
    .limit(1);
  if (!row) return;
  if (row.recipientUid !== viewerUid && row.senderUid !== viewerUid) return;
  await db
    .update(privatePhotos)
    .set({ status: 'expired', mediaUrl: '' })
    .where(eq(privatePhotos.id, photoId));
}

export async function resolvePrivatePhotoMedia(
  photoId: string,
  viewerUid: string,
  token: string
): Promise<{ ok: boolean; mediaUrl?: string; error?: string }> {
  await ensureUpgradeTablesAndSeed();
  if (!verifyPrivatePhotoToken(photoId, viewerUid, token)) {
    return { ok: false, error: 'Photo Expired' };
  }
  const [row] = await db
    .select()
    .from(privatePhotos)
    .where(eq(privatePhotos.id, photoId))
    .limit(1);
  if (!row || row.recipientUid !== viewerUid) {
    return { ok: false, error: 'Unauthorized' };
  }
  const nowMs = Date.now();
  if (
    row.status !== 'viewing' ||
    !row.mediaUrl ||
    !row.expiresAt ||
    nowMs > row.expiresAt.getTime() + 1500
  ) {
    await db
      .update(privatePhotos)
      .set({ status: 'expired', mediaUrl: '' })
      .where(eq(privatePhotos.id, row.id));
    return { ok: false, error: 'Photo Expired' };
  }
  return { ok: true, mediaUrl: row.mediaUrl };
}

export async function getPrivatePhotoMetaMap(photoIds: string[]): Promise<
  Record<
    string,
    {
      id: string;
      senderUid: string;
      recipientUid: string;
      durationSeconds: number;
      status: 'unopened' | 'viewing' | 'expired';
      firstOpenedAt: string | null;
      expiresAt: string | null;
    }
  >
> {
  await ensureUpgradeTablesAndSeed();
  await purgeExpiredPrivatePhotos();
  const uniqueIds = Array.from(new Set(photoIds.filter(Boolean)));
  if (uniqueIds.length === 0) return {};

  const rows = await db
    .select({
      id: privatePhotos.id,
      senderUid: privatePhotos.senderUid,
      recipientUid: privatePhotos.recipientUid,
      durationSeconds: privatePhotos.durationSeconds,
      status: privatePhotos.status,
      firstOpenedAt: privatePhotos.firstOpenedAt,
      expiresAt: privatePhotos.expiresAt,
    })
    .from(privatePhotos)
    .where(inArray(privatePhotos.id, uniqueIds));

  const out: Record<
    string,
    {
      id: string;
      senderUid: string;
      recipientUid: string;
      durationSeconds: number;
      status: 'unopened' | 'viewing' | 'expired';
      firstOpenedAt: string | null;
      expiresAt: string | null;
    }
  > = {};

  const nowMs = Date.now();
  for (const r of rows) {
    const expired =
      r.status === 'expired' ||
      (r.status === 'viewing' && (!r.expiresAt || r.expiresAt.getTime() <= nowMs));
    out[r.id] = {
      id: r.id,
      senderUid: r.senderUid,
      recipientUid: r.recipientUid,
      durationSeconds: r.durationSeconds,
      status: expired ? 'expired' : (r.status as 'unopened' | 'viewing' | 'expired'),
      firstOpenedAt: r.firstOpenedAt ? r.firstOpenedAt.toISOString() : null,
      expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
    };
  }
  return out;
}

// ============================================================================
// 3. GROUP CHAT SYSTEM (SECURE MEMBERSHIP, INVITES, PHOTOS, GIFTS, MODERATION)
// ============================================================================

export async function createGroupChat(params: {
  ownerUid: string;
  name: string;
  description?: string;
  avatarUrl?: string | null;
  inviteUids?: string[];
}) {
  await ensureUpgradeTablesAndSeed();
  const cleanName = params.name.trim().slice(0, 60);
  if (cleanName.length < 2) {
    throw new Error('Group name must be at least 2 characters.');
  }
  const cleanDesc = String(params.description || '').trim().slice(0, 240);
  const groupId = `grp-${Date.now()}-${crypto.randomBytes(5).toString('hex')}`;
  const now = new Date();

  const [created] = await db
    .insert(groupChats)
    .values({
      id: groupId,
      name: cleanName,
      description: cleanDesc,
      avatarUrl: params.avatarUrl || null,
      ownerUid: params.ownerUid,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  await db.insert(groupMembers).values({
    groupId,
    userUid: params.ownerUid,
    role: 'owner',
    status: 'active',
    muted: false,
    invitedByUid: params.ownerUid,
    joinedAt: now,
    updatedAt: now,
  });

  await db.insert(groupMessages).values({
    groupId,
    senderUid: params.ownerUid,
    kind: 'system',
    body: `Created group "${cleanName}"`,
    createdAt: now,
  });

  const invitedUids: string[] = [];
  for (const rawId of (params.inviteUids || []).slice(0, 30)) {
    const resolved = await resolveUserByUidOrPublicId(String(rawId).trim());
    if (!resolved || resolved.uid === params.ownerUid) continue;
    if (await isBlockedBetween(params.ownerUid, resolved.uid)) continue;
    await db
      .insert(groupMembers)
      .values({
        groupId,
        userUid: resolved.uid,
        role: 'member',
        status: 'invited',
        muted: false,
        invitedByUid: params.ownerUid,
        joinedAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing();
    invitedUids.push(resolved.uid);
    await db.insert(notifications).values({
      userUid: resolved.uid,
      title: 'Group Invitation',
      body: `You were invited to join "${cleanName}".`,
      type: 'group_invite',
    });
  }

  return { group: created, invitedUids };
}

export async function listUserGroups(userUid: string) {
  await ensureUpgradeTablesAndSeed();

  const memberships = await db
    .select({
      groupId: groupMembers.groupId,
      role: groupMembers.role,
      status: groupMembers.status,
      muted: groupMembers.muted,
      invitedByUid: groupMembers.invitedByUid,
      joinedAt: groupMembers.joinedAt,
      name: groupChats.name,
      description: groupChats.description,
      avatarUrl: groupChats.avatarUrl,
      ownerUid: groupChats.ownerUid,
      updatedAt: groupChats.updatedAt,
    })
    .from(groupMembers)
    .innerJoin(groupChats, eq(groupChats.id, groupMembers.groupId))
    .where(
      and(
        eq(groupMembers.userUid, userUid),
        inArray(groupMembers.status, ['active', 'invited'])
      )
    )
    .orderBy(desc(groupChats.updatedAt));

  if (memberships.length === 0) {
    return { groups: [], invitations: [] };
  }

  const groupIds = memberships.map((m) => m.groupId);
  const memberCounts = await db
    .select({
      groupId: groupMembers.groupId,
      cnt: sql<number>`count(*)::int`,
    })
    .from(groupMembers)
    .where(and(inArray(groupMembers.groupId, groupIds), eq(groupMembers.status, 'active')))
    .groupBy(groupMembers.groupId);
  const countMap = new Map(memberCounts.map((r) => [r.groupId, r.cnt]));

  // Latest message per group
  const latestMessages = await db
    .select({
      groupId: groupMessages.groupId,
      body: groupMessages.body,
      kind: groupMessages.kind,
      createdAt: groupMessages.createdAt,
      senderName: profiles.displayName,
    })
    .from(groupMessages)
    .leftJoin(profiles, eq(profiles.userUid, groupMessages.senderUid))
    .where(inArray(groupMessages.groupId, groupIds))
    .orderBy(desc(groupMessages.createdAt))
    .limit(Math.max(20, groupIds.length * 4));

  const lastMsgMap = new Map<string, { body: string; kind: string; senderName: string; createdAt: string }>();
  for (const m of latestMessages) {
    if (!lastMsgMap.has(m.groupId)) {
      lastMsgMap.set(m.groupId, {
        body: m.body,
        kind: m.kind,
        senderName: m.senderName || 'Member',
        createdAt: m.createdAt.toISOString(),
      });
    }
  }

  const groups: Array<Record<string, unknown>> = [];
  const invitations: Array<Record<string, unknown>> = [];

  for (const m of memberships) {
    const last = lastMsgMap.get(m.groupId);
    const item = {
      id: m.groupId,
      name: m.name,
      description: m.description,
      avatarUrl: m.avatarUrl,
      ownerUid: m.ownerUid,
      myRole: m.role,
      myStatus: m.status,
      muted: m.muted,
      memberCount: countMap.get(m.groupId) ?? 1,
      lastMessage: last?.body ?? '',
      lastMessageKind: last?.kind ?? 'system',
      lastSenderName: last?.senderName ?? '',
      lastMessageAt: last?.createdAt ?? m.updatedAt.toISOString(),
      updatedAt: m.updatedAt.toISOString(),
    };
    if (m.status === 'invited') invitations.push(item);
    else groups.push(item);
  }

  return { groups, invitations };
}

export async function requireActiveGroupMember(groupId: string, userUid: string) {
  await ensureUpgradeTablesAndSeed();
  const [member] = await db
    .select()
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userUid, userUid)))
    .limit(1);
  if (!member || member.status !== 'active') {
    throw new Error('You are not an active member of this group.');
  }
  return member;
}

export async function getGroupDetail(groupId: string, viewerUid: string) {
  const myMember = await requireActiveGroupMember(groupId, viewerUid);
  const [group] = await db.select().from(groupChats).where(eq(groupChats.id, groupId)).limit(1);
  if (!group) throw new Error('Group not found.');

  const rows = await db
    .select({
      userUid: groupMembers.userUid,
      role: groupMembers.role,
      status: groupMembers.status,
      muted: groupMembers.muted,
      joinedAt: groupMembers.joinedAt,
      publicId: users.publicId,
      displayName: profiles.displayName,
      photoUrl: profiles.photoUrl,
      equippedFrameId: profiles.equippedFrameId,
      vipLevel: vipMemberships.vipLevel,
      vipStatus: vipMemberships.vipStatus,
    })
    .from(groupMembers)
    .innerJoin(users, eq(users.uid, groupMembers.userUid))
    .innerJoin(profiles, eq(profiles.userUid, groupMembers.userUid))
    .leftJoin(vipMemberships, eq(vipMemberships.userUid, groupMembers.userUid))
    .where(and(eq(groupMembers.groupId, groupId), inArray(groupMembers.status, ['active', 'invited'])));

  const members = rows
    .filter((r) => r.status === 'active')
    .map((r) => ({
      uid: r.userUid,
      publicId: r.publicId,
      displayName: r.displayName,
      photoUrl: r.photoUrl,
      equippedFrameId: r.equippedFrameId,
      vipLevel: r.vipStatus === 'active' ? Number(r.vipLevel ?? 0) : 0,
      role: r.role as 'owner' | 'admin' | 'member',
      joinedAt: r.joinedAt.toISOString(),
    }));

  const pendingInvites = rows
    .filter((r) => r.status === 'invited')
    .map((r) => ({
      uid: r.userUid,
      publicId: r.publicId,
      displayName: r.displayName,
      photoUrl: r.photoUrl,
    }));

  return {
    group: {
      id: group.id,
      name: group.name,
      description: group.description,
      avatarUrl: group.avatarUrl,
      ownerUid: group.ownerUid,
      myRole: myMember.role,
      muted: myMember.muted,
      memberCount: members.length,
      createdAt: group.createdAt.toISOString(),
      updatedAt: group.updatedAt.toISOString(),
    },
    members,
    pendingInvites,
  };
}

export async function listGroupMessages(groupId: string, viewerUid: string, limit = 80) {
  await requireActiveGroupMember(groupId, viewerUid);
  const rows = await db
    .select({
      id: groupMessages.id,
      groupId: groupMessages.groupId,
      senderUid: groupMessages.senderUid,
      kind: groupMessages.kind,
      body: groupMessages.body,
      mediaUrl: groupMessages.mediaUrl,
      metadataJson: groupMessages.metadataJson,
      createdAt: groupMessages.createdAt,
      senderPublicId: users.publicId,
      senderName: profiles.displayName,
      senderPhotoUrl: profiles.photoUrl,
      senderFrameId: profiles.equippedFrameId,
    })
    .from(groupMessages)
    .innerJoin(users, eq(users.uid, groupMessages.senderUid))
    .innerJoin(profiles, eq(profiles.userUid, groupMessages.senderUid))
    .where(eq(groupMessages.groupId, groupId))
    .orderBy(desc(groupMessages.createdAt))
    .limit(Math.max(1, Math.min(120, limit)));

  return rows.reverse().map((r) => ({
    id: r.id,
    groupId: r.groupId,
    senderUid: r.senderUid,
    senderPublicId: r.senderPublicId,
    senderName: r.senderName,
    senderPhotoUrl: r.senderPhotoUrl,
    senderFrameId: r.senderFrameId,
    kind: r.kind,
    body: r.body,
    mediaUrl: r.mediaUrl,
    metadata: r.metadataJson ?? null,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function getActiveGroupMemberUids(groupId: string): Promise<Array<{ userUid: string; muted: boolean }>> {
  const rows = await db
    .select({ userUid: groupMembers.userUid, muted: groupMembers.muted })
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.status, 'active')));
  return rows;
}

export async function sendGroupMessage(params: {
  groupId: string;
  senderUid: string;
  body: string;
  kind?: 'text' | 'photo' | 'gift' | 'moment_share' | 'system' | 'og_packet';
  mediaUrl?: string | null;
  metadata?: Record<string, unknown> | null;
}) {
  await requireActiveGroupMember(params.groupId, params.senderUid);
  const kind = params.kind || 'text';
  const cleanBody = String(params.body || '').trim().slice(0, 1200);
  if (!cleanBody && !params.mediaUrl && kind !== 'og_packet') {
    throw new Error('Message cannot be empty.');
  }

  const now = new Date();
  const [inserted] = await db
    .insert(groupMessages)
    .values({
      groupId: params.groupId,
      senderUid: params.senderUid,
      kind,
      body: cleanBody || (kind === 'photo' ? 'Shared a photo' : 'Shared a Moment'),
      mediaUrl: params.mediaUrl || null,
      metadataJson: params.metadata ?? null,
      createdAt: now,
    })
    .returning();

  await db
    .update(groupChats)
    .set({ updatedAt: now })
    .where(eq(groupChats.id, params.groupId));

  const sender = await getFullUserView(params.senderUid);
  const members = await getActiveGroupMemberUids(params.groupId);

  return {
    message: {
      id: inserted.id,
      groupId: inserted.groupId,
      senderUid: inserted.senderUid,
      senderPublicId: sender?.publicId || '',
      senderName: sender?.name || 'Member',
      senderPhotoUrl: sender?.photoUrl || null,
      senderFrameId: sender?.equippedFrameId || null,
      kind: inserted.kind,
      body: inserted.body,
      mediaUrl: inserted.mediaUrl,
      metadata: inserted.metadataJson ?? null,
      createdAt: inserted.createdAt.toISOString(),
    },
    members,
  };
}

export async function sendGroupGift(params: {
  groupId: string;
  senderUid: string;
  recipientUidOrPublicId: string;
  giftId: string;
  quantity: number;
  customMessage?: string;
}) {
  await requireActiveGroupMember(params.groupId, params.senderUid);
  const targetUser = await resolveUserByUidOrPublicId(params.recipientUidOrPublicId);
  if (!targetUser) throw new Error('Recipient not found.');
  await requireActiveGroupMember(params.groupId, targetUser.uid);

  const giftResult = await sendGiftAtomic({
    senderUid: params.senderUid,
    recipientUid: targetUser.uid,
    giftId: params.giftId,
    quantity: Math.max(1, Math.min(99, Math.floor(params.quantity || 1))),
    customMessage: params.customMessage,
  });

  const senderView = await getFullUserView(params.senderUid);
  const recipientView = await getFullUserView(targetUser.uid);

  const msgResult = await sendGroupMessage({
    groupId: params.groupId,
    senderUid: params.senderUid,
    kind: 'gift',
    body: `${senderView?.name || 'Member'} sent ${giftResult.gift.name} x${giftResult.quantity} to ${recipientView?.name || 'Member'}`,
    mediaUrl: giftResult.gift.artworkUrl || null,
    metadata: {
      giftId: giftResult.gift.id,
      giftName: giftResult.gift.name,
      quantity: giftResult.quantity,
      totalCost: giftResult.coinsSpent,
      recipientUid: targetUser.uid,
      recipientName: recipientView?.name || 'Member',
      recipientPublicId: recipientView?.publicId || '',
      artworkUrl: giftResult.gift.artworkUrl || null,
    },
  });

  return { giftResult, ...msgResult };
}

export async function inviteUserToGroup(groupId: string, inviterUid: string, targetUidOrPublicId: string) {
  const actor = await requireActiveGroupMember(groupId, inviterUid);
  if (actor.role !== 'owner' && actor.role !== 'admin') {
    // Allow any active member to invite their friends
  }
  const target = await resolveUserByUidOrPublicId(targetUidOrPublicId);
  if (!target) throw new Error('User not found.');
  if (await isBlockedBetween(inviterUid, target.uid)) {
    throw new Error('Cannot invite this user.');
  }

  const [group] = await db.select().from(groupChats).where(eq(groupChats.id, groupId)).limit(1);
  if (!group) throw new Error('Group not found.');

  const [existing] = await db
    .select()
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userUid, target.uid)))
    .limit(1);

  if (existing?.status === 'active') {
    throw new Error('User is already a member of this group.');
  }

  const now = new Date();
  if (existing) {
    await db
      .update(groupMembers)
      .set({ status: 'invited', role: 'member', invitedByUid: inviterUid, updatedAt: now })
      .where(eq(groupMembers.id, existing.id));
  } else {
    await db.insert(groupMembers).values({
      groupId,
      userUid: target.uid,
      role: 'member',
      status: 'invited',
      muted: false,
      invitedByUid: inviterUid,
      joinedAt: now,
      updatedAt: now,
    });
  }

  await db.insert(notifications).values({
    userUid: target.uid,
    title: 'Group Invitation',
    body: `You were invited to join "${group.name}".`,
    type: 'group_invite',
  });

  return { ok: true, targetUid: target.uid, groupName: group.name };
}

export async function respondToGroupInvitation(groupId: string, userUid: string, action: 'accept' | 'decline') {
  await ensureUpgradeTablesAndSeed();
  const [membership] = await db
    .select()
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userUid, userUid)))
    .limit(1);
  if (!membership || membership.status !== 'invited') {
    throw new Error('No pending group invitation found.');
  }

  const now = new Date();
  if (action === 'accept') {
    await db
      .update(groupMembers)
      .set({ status: 'active', joinedAt: now, updatedAt: now })
      .where(eq(groupMembers.id, membership.id));
    const userView = await getFullUserView(userUid);
    await db.insert(groupMessages).values({
      groupId,
      senderUid: userUid,
      kind: 'system',
      body: `${userView?.name || 'A member'} joined the group.`,
      createdAt: now,
    });
    await db.update(groupChats).set({ updatedAt: now }).where(eq(groupChats.id, groupId));
  } else {
    await db
      .update(groupMembers)
      .set({ status: 'left', updatedAt: now })
      .where(eq(groupMembers.id, membership.id));
  }
  return { ok: true, status: action === 'accept' ? 'active' : 'declined' };
}

export async function updateGroupInfo(params: {
  groupId: string;
  actorUid: string;
  name?: string;
  description?: string;
  avatarUrl?: string | null;
}) {
  const actor = await requireActiveGroupMember(params.groupId, params.actorUid);
  if (actor.role !== 'owner' && actor.role !== 'admin') {
    throw new Error('Only the group owner or group admins can edit group details.');
  }
  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (typeof params.name === 'string') {
    const clean = params.name.trim().slice(0, 60);
    if (clean.length < 2) throw new Error('Group name must be at least 2 characters.');
    updates.name = clean;
  }
  if (typeof params.description === 'string') {
    updates.description = params.description.trim().slice(0, 240);
  }
  if (params.avatarUrl !== undefined) {
    updates.avatarUrl = params.avatarUrl;
  }

  const [updated] = await db
    .update(groupChats)
    .set(updates)
    .where(eq(groupChats.id, params.groupId))
    .returning();
  return updated;
}

export async function setGroupMemberRole(
  groupId: string,
  ownerUid: string,
  targetUid: string,
  role: 'admin' | 'member'
) {
  const actor = await requireActiveGroupMember(groupId, ownerUid);
  if (actor.role !== 'owner') {
    throw new Error('Only the group owner can assign or remove group admins.');
  }
  if (targetUid === ownerUid) {
    throw new Error('Owner role cannot be changed.');
  }
  await db
    .update(groupMembers)
    .set({ role, updatedAt: new Date() })
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userUid, targetUid), eq(groupMembers.status, 'active')));
  return { ok: true };
}

export async function removeGroupMember(groupId: string, actorUid: string, targetUid: string) {
  const actor = await requireActiveGroupMember(groupId, actorUid);
  if (actor.role !== 'owner' && actor.role !== 'admin') {
    throw new Error('Only group owners or admins can remove members.');
  }
  const [target] = await db
    .select()
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userUid, targetUid)))
    .limit(1);
  if (!target || target.status !== 'active') throw new Error('Member not found.');
  if (target.role === 'owner') throw new Error('Cannot remove the group owner.');
  if (actor.role === 'admin' && target.role === 'admin') {
    throw new Error('Only the group owner can remove another group admin.');
  }
  await db
    .update(groupMembers)
    .set({ status: 'removed', role: 'member', updatedAt: new Date() })
    .where(eq(groupMembers.id, target.id));
  return { ok: true };
}

export async function leaveGroupChat(groupId: string, userUid: string) {
  const actor = await requireActiveGroupMember(groupId, userUid);
  const now = new Date();
  await db
    .update(groupMembers)
    .set({ status: 'left', role: 'member', updatedAt: now })
    .where(eq(groupMembers.id, actor.id));

  // If owner left, promote longest-standing admin or member, or leave empty
  if (actor.role === 'owner') {
    const remaining = await db
      .select()
      .from(groupMembers)
      .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.status, 'active')))
      .orderBy(groupMembers.joinedAt);
    const nextOwner = remaining.find((m) => m.role === 'admin') || remaining[0];
    if (nextOwner) {
      await db
        .update(groupMembers)
        .set({ role: 'owner', updatedAt: now })
        .where(eq(groupMembers.id, nextOwner.id));
      await db
        .update(groupChats)
        .set({ ownerUid: nextOwner.userUid, updatedAt: now })
        .where(eq(groupChats.id, groupId));
    }
  }
  return { ok: true };
}

export async function toggleGroupMute(groupId: string, userUid: string, muted: boolean) {
  const actor = await requireActiveGroupMember(groupId, userUid);
  await db
    .update(groupMembers)
    .set({ muted: Boolean(muted), updatedAt: new Date() })
    .where(eq(groupMembers.id, actor.id));
  return { ok: true, muted: Boolean(muted) };
}

export async function reportGroupActivity(params: {
  groupId: string;
  reporterUid: string;
  reason: string;
  details?: string;
}) {
  await requireActiveGroupMember(params.groupId, params.reporterUid);
  await db.insert(reports).values({
    reporterUid: params.reporterUid,
    targetType: 'group_chat',
    targetId: params.groupId,
    reason: String(params.reason || 'Inappropriate content').slice(0, 120),
    details: String(params.details || '').slice(0, 1000) || null,
    status: 'open',
  });
  return { ok: true };
}

// ============================================================================
// 4. ADMIN MUSIC MANAGEMENT
// ============================================================================

export async function listAllAdminMusicTracks() {
  await ensureUpgradeTablesAndSeed();
  const rows = await db
    .select()
    .from(userMusicTracks)
    .where(eq(userMusicTracks.isAdminLibrary, true))
    .orderBy(desc(userMusicTracks.createdAt));

  // Also include legacy tracks so existing playable library isn't lost
  const legacyRows = await db
    .select()
    .from(userMusicTracks)
    .where(eq(userMusicTracks.isAdminLibrary, false))
    .orderBy(desc(userMusicTracks.createdAt))
    .limit(100);

  return [...rows, ...legacyRows].map((r) => ({
    id: r.id,
    title: r.title,
    artist: r.artist || 'OG VELOCITY',
    audioUrl: r.audioUrl,
    durationSec: r.durationSec ?? 0,
    fileSizeBytes: r.fileSizeBytes ?? 0,
    mimeType: r.mimeType || 'audio/mpeg',
    enabled: r.enabled !== false,
    isAdminLibrary: Boolean(r.isAdminLibrary),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export async function listEnabledPublicMusicTracks() {
  await ensureUpgradeTablesAndSeed();
  const rows = await db
    .select()
    .from(userMusicTracks)
    .where(eq(userMusicTracks.enabled, true))
    .orderBy(desc(userMusicTracks.isAdminLibrary), desc(userMusicTracks.createdAt))
    .limit(200);
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    artist: r.artist || 'OG VELOCITY',
    audioUrl: r.audioUrl,
    durationSec: r.durationSec ?? 0,
    fileSizeBytes: r.fileSizeBytes ?? 0,
    mimeType: r.mimeType || 'audio/mpeg',
    enabled: true,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function upsertAdminMusicTrack(params: {
  id?: string;
  adminUid: string;
  title: string;
  artist: string;
  audioUrl: string;
  durationSec?: number;
  fileSizeBytes?: number;
  mimeType?: string;
  enabled?: boolean;
}) {
  await ensureUpgradeTablesAndSeed();
  const cleanTitle = params.title.trim().slice(0, 120);
  const cleanArtist = params.artist.trim().slice(0, 120) || 'OG VELOCITY';
  if (!cleanTitle) throw new Error('Music name is required.');
  if (!params.audioUrl || !params.audioUrl.trim()) throw new Error('Audio file is required.');

  const now = new Date();
  if (params.id) {
    const [updated] = await db
      .update(userMusicTracks)
      .set({
        title: cleanTitle,
        artist: cleanArtist,
        audioUrl: params.audioUrl.trim(),
        durationSec: params.durationSec ?? undefined,
        fileSizeBytes: params.fileSizeBytes ?? undefined,
        mimeType: params.mimeType ?? undefined,
        enabled: params.enabled !== false,
        isAdminLibrary: true,
        updatedAt: now,
      })
      .where(eq(userMusicTracks.id, params.id))
      .returning();
    if (!updated) throw new Error('Music track not found.');
    return updated;
  }

  const id = `music-adm-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const [created] = await db
    .insert(userMusicTracks)
    .values({
      id,
      ownerUid: params.adminUid,
      title: cleanTitle,
      artist: cleanArtist,
      audioUrl: params.audioUrl.trim(),
      durationSec: params.durationSec ?? 0,
      fileSizeBytes: params.fileSizeBytes ?? 0,
      mimeType: params.mimeType || 'audio/mpeg',
      permissionConfirmed: true,
      enabled: params.enabled !== false,
      isAdminLibrary: true,
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  return created;
}

export async function toggleAdminMusicTrack(id: string, enabled: boolean) {
  await ensureUpgradeTablesAndSeed();
  const [updated] = await db
    .update(userMusicTracks)
    .set({ enabled: Boolean(enabled), updatedAt: new Date() })
    .where(eq(userMusicTracks.id, id))
    .returning();
  if (!updated) throw new Error('Music track not found.');
  return updated;
}

export async function deleteAdminMusicTrack(id: string) {
  await ensureUpgradeTablesAndSeed();
  await db.delete(userMusicTracks).where(eq(userMusicTracks.id, id));
  return { ok: true };
}

// ============================================================================
// 5. TERMS & CONDITIONS AND GAME RULES MANAGEMENT
// ============================================================================

export async function listLegalDocumentsForUser(userUid: string, includeUnpublished = false) {
  await ensureUpgradeTablesAndSeed();
  const docs = await db
    .select()
    .from(legalDocuments)
    .where(includeUnpublished ? undefined : eq(legalDocuments.published, true))
    .orderBy(legalDocuments.sortOrder, legalDocuments.title);

  const acks = await db
    .select()
    .from(legalAcknowledgements)
    .where(eq(legalAcknowledgements.userUid, userUid));
  const ackMap = new Map(acks.map((a) => [a.documentSlug, a]));

  return docs.map((d) => {
    const ack = ackMap.get(d.slug);
    const acknowledged = Boolean(ack && ack.version >= d.version);
    return {
      slug: d.slug,
      category: d.category as 'policy' | 'community' | 'game_rule',
      title: d.title,
      content: d.content,
      version: d.version,
      sortOrder: d.sortOrder,
      requiresAcknowledgement: Boolean(d.requiresAcknowledgement),
      published: Boolean(d.published),
      acknowledged,
      needsAcknowledgement: Boolean(d.requiresAcknowledgement && d.published && !acknowledged),
      acknowledgedVersion: ack?.version ?? 0,
      updatedAt: d.updatedAt.toISOString(),
    };
  });
}

export async function acknowledgeLegalDocument(userUid: string, slug: string) {
  await ensureUpgradeTablesAndSeed();
  const [doc] = await db
    .select()
    .from(legalDocuments)
    .where(eq(legalDocuments.slug, slug))
    .limit(1);
  if (!doc) throw new Error('Document not found.');
  const now = new Date();
  await db
    .insert(legalAcknowledgements)
    .values({
      userUid,
      documentSlug: doc.slug,
      version: doc.version,
      acknowledgedAt: now,
    })
    .onConflictDoUpdate({
      target: [legalAcknowledgements.userUid, legalAcknowledgements.documentSlug],
      set: {
        version: doc.version,
        acknowledgedAt: now,
      },
    });
  return { ok: true, slug: doc.slug, version: doc.version };
}

export async function upsertLegalDocumentAdmin(params: {
  slug?: string;
  category: 'policy' | 'community' | 'game_rule';
  title: string;
  content: string;
  sortOrder?: number;
  requiresAcknowledgement?: boolean;
  published?: boolean;
  bumpVersion?: boolean;
  adminUid: string;
}) {
  await ensureUpgradeTablesAndSeed();
  const cleanTitle = params.title.trim().slice(0, 120);
  const cleanContent = params.content.trim().slice(0, 20_000);
  if (cleanTitle.length < 2) throw new Error('Title is required.');
  if (cleanContent.length < 10) throw new Error('Content must be at least 10 characters.');

  const slug =
    (params.slug || cleanTitle)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || `rule-${Date.now()}`;

  const [existing] = await db
    .select()
    .from(legalDocuments)
    .where(eq(legalDocuments.slug, slug))
    .limit(1);

  const now = new Date();
  const nextVersion = existing
    ? params.bumpVersion !== false
      ? existing.version + 1
      : existing.version
    : 1;

  const [saved] = await db
    .insert(legalDocuments)
    .values({
      slug,
      category: params.category || 'policy',
      title: cleanTitle,
      content: cleanContent,
      version: nextVersion,
      sortOrder: Number.isFinite(params.sortOrder) ? Number(params.sortOrder) : existing?.sortOrder ?? 20,
      requiresAcknowledgement: Boolean(params.requiresAcknowledgement),
      published: params.published !== false,
      updatedByUid: params.adminUid,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: legalDocuments.slug,
      set: {
        category: params.category || 'policy',
        title: cleanTitle,
        content: cleanContent,
        version: nextVersion,
        sortOrder: Number.isFinite(params.sortOrder) ? Number(params.sortOrder) : existing?.sortOrder ?? 20,
        requiresAcknowledgement: Boolean(params.requiresAcknowledgement),
        published: params.published !== false,
        updatedByUid: params.adminUid,
        updatedAt: now,
      },
    })
    .returning();

  return saved;
}

export async function deleteLegalDocumentAdmin(slug: string) {
  await ensureUpgradeTablesAndSeed();
  await db.delete(legalDocuments).where(eq(legalDocuments.slug, slug));
  return { ok: true };
}

// ============================================================================
// 6. AUTOMATIC FRIENDSHIP CONFIRMATION MESSAGE (IDEMPOTENT)
// ============================================================================

export async function ensureAutoFriendshipMessage(params: {
  requesterUid: string;
  accepterUid: string;
}): Promise<{ created: boolean; messageId?: number; threadId: string }> {
  const [a, b] = [params.requesterUid, params.accepterUid].sort();
  const threadId = `dm:${a}:${b}`;

  // Prevent duplicate automatic confirmation messages
  const existing = await db
    .select({ id: messages.id })
    .from(messages)
    .where(
      and(
        eq(messages.scope, 'dm'),
        eq(messages.threadId, threadId),
        eq(messages.kind, 'auto_friendship')
      )
    )
    .limit(1);

  if (existing.length > 0) {
    return { created: false, messageId: existing[0].id, threadId };
  }

  const [inserted] = await db
    .insert(messages)
    .values({
      scope: 'dm',
      threadId,
      senderUid: params.requesterUid,
      recipientUid: params.accepterUid,
      body: 'Hi, we are friends now.',
      imageUrl: null,
      kind: 'auto_friendship',
      createdAt: new Date(),
    })
    .returning({ id: messages.id });

  return { created: true, messageId: inserted?.id, threadId };
}
