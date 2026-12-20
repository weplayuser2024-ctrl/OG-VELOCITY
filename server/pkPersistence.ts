import { ensureTableWithAdminFallback, pool } from '../src/db/index.ts';
import { redisBus } from './redisBus.ts';

export interface PersistedPkStateRecord {
  roomId: string;
  roundId: string;
  active: boolean;
  running: boolean;
  mode: 'gifting' | 'voting';
  format: '1v1' | 'multiplayer';
  isOfficialRoom?: boolean;
  durationMinutes: number;
  startedAtMs: number | null;
  endsAtMs: number | null;
  pinkScore: number;
  blueScore: number;
  pinkVotes: number;
  blueVotes: number;
  pinkTeamUids: string[];
  blueTeamUids: string[];
  votersByUid: Record<string, 'pink' | 'blue'>;
  participantScores?: Record<string, number>;
  scoreVersion?: number;
  processedGiftTxIds?: string[];
  lastResult: {
    roundId: string;
    mode: 'gifting' | 'voting';
    format: '1v1' | 'multiplayer';
    winner: 'pink' | 'blue' | 'draw';
    pinkScore: number;
    blueScore: number;
    endedAt: string;
  } | null;
}

export type PkTeamSide = 'pink' | 'blue';

export interface PkScoringStateLike {
  active: boolean;
  running: boolean;
  mode: 'gifting' | 'voting';
  format: '1v1' | 'multiplayer';
  isOfficialRoom?: boolean;
  endsAtMs: number | null;
  pinkScore: number;
  blueScore: number;
  pinkTeamUids: string[];
  blueTeamUids: string[];
  participantScores?: Record<string, number>;
  scoreVersion: number;
  processedGiftTxIds: string[];
}

/**
 * Strictly determines the PK team of the GIFT RECEIVER at the exact moment a gift
 * transaction is accepted. Never inspects or uses the gift sender's team.
 *
 * Seat layout (must match VoiceRoomStage.tsx):
 *   topOffset = isOfficialRoom ? 3 : 2
 *   - Multiplayer (4v4 Team Gifting PK):
 *       Pink/Red Left Team = seats [topOffset + 0 .. topOffset + 3] (2,3,4,5 in standard; 3,4,5,6 in official)
 *       Blue Right Team    = seats [topOffset + 4 .. topOffset + 7] (6,7,8,9 in standard; 7,8,9,10 in official)
 *       Top seats (0,1[,2]), extra seats (>=10), and unseated audience are NOT PK participants -> null (0 pts).
 *   - 1v1 Gifting PK:
 *       Pink/Red Duel Seats = seat 0 (top-left) or seat (topOffset + 4) (bottom-left: 6 standard / 7 official)
 *       Blue Duel Seats     = seat 1 (top-right) or seat (topOffset + 7) (bottom-right: 9 standard / 10 official)
 *       Otherwise, explicit team membership (pinkTeamUids / blueTeamUids) counts ONLY if receiver is in room.
 *       Neutral seats / unseated audience without explicit team membership -> null (0 pts).
 */
export function resolvePkReceiverTeam(params: {
  format: '1v1' | 'multiplayer';
  isOfficialRoom?: boolean;
  recipientInRoom: boolean;
  recipientSeatIndex: number | null;
  recipientInternalUid: string;
  recipientPublicId: string;
  pinkTeamUids: string[];
  blueTeamUids: string[];
}): PkTeamSide | null {
  if (!params.recipientInRoom) return null;
  const topOffset = params.isOfficialRoom ? 3 : 2;
  const seatIdx = params.recipientSeatIndex;

  if (params.format === 'multiplayer') {
    if (seatIdx === null || !Number.isInteger(seatIdx)) return null;
    if (seatIdx >= topOffset && seatIdx <= topOffset + 3) return 'pink';
    if (seatIdx >= topOffset + 4 && seatIdx <= topOffset + 7) return 'blue';
    return null;
  }

  // 1v1 Gifting PK: live duel seat takes immediate priority (handles mid-PK seat switches)
  if (seatIdx !== null && Number.isInteger(seatIdx)) {
    if (seatIdx === 0 || seatIdx === topOffset + 4) return 'pink';
    if (seatIdx === 1 || seatIdx === topOffset + 7) return 'blue';
  }

  // Secondary in 1v1 PK: explicit team side joined inside the room
  const inPink =
    params.pinkTeamUids.includes(params.recipientPublicId) ||
    params.pinkTeamUids.includes(params.recipientInternalUid);
  const inBlue =
    params.blueTeamUids.includes(params.recipientPublicId) ||
    params.blueTeamUids.includes(params.recipientInternalUid);
  if (inPink && !inBlue) return 'pink';
  if (inBlue && !inPink) return 'blue';

  return null;
}

/**
 * Atomic, idempotent PK gifting score mutator.
 * Credits charmAwarded (= gift.charmValue * quantity) strictly to the receiver's team.
 */
export function applyPkGiftCharmScoring(
  st: PkScoringStateLike,
  params: {
    recipientInRoom: boolean;
    recipientSeatIndex: number | null;
    recipientInternalUid: string;
    recipientPublicId: string;
    charmAwarded: number;
    giftTxId?: string;
    nowMs?: number;
  }
): {
  creditedSide: PkTeamSide | null;
  pinkScore: number;
  blueScore: number;
  scoreVersion: number;
  deduplicated?: boolean;
  ignoredReason?: string;
} {
  const nowMs = params.nowMs ?? Date.now();
  if (!st.active || !st.running || st.mode !== 'gifting') {
    return {
      creditedSide: null,
      pinkScore: st.pinkScore,
      blueScore: st.blueScore,
      scoreVersion: st.scoreVersion,
      ignoredReason: 'pk_not_running',
    };
  }
  if (st.endsAtMs !== null && nowMs > st.endsAtMs) {
    return {
      creditedSide: null,
      pinkScore: st.pinkScore,
      blueScore: st.blueScore,
      scoreVersion: st.scoreVersion,
      ignoredReason: 'pk_expired',
    };
  }

  const pts = Math.max(0, Math.floor(Number(params.charmAwarded || 0)));
  if (!Number.isFinite(pts) || pts <= 0) {
    return {
      creditedSide: null,
      pinkScore: st.pinkScore,
      blueScore: st.blueScore,
      scoreVersion: st.scoreVersion,
      ignoredReason: 'non_positive_charm',
    };
  }

  const cleanTxId = params.giftTxId ? String(params.giftTxId).trim() : '';
  if (cleanTxId && st.processedGiftTxIds.includes(cleanTxId)) {
    return {
      creditedSide: null,
      pinkScore: st.pinkScore,
      blueScore: st.blueScore,
      scoreVersion: st.scoreVersion,
      deduplicated: true,
      ignoredReason: 'duplicate_gift_tx',
    };
  }

  const side = resolvePkReceiverTeam({
    format: st.format,
    isOfficialRoom: st.isOfficialRoom,
    recipientInRoom: params.recipientInRoom,
    recipientSeatIndex: params.recipientSeatIndex,
    recipientInternalUid: params.recipientInternalUid,
    recipientPublicId: params.recipientPublicId,
    pinkTeamUids: st.pinkTeamUids,
    blueTeamUids: st.blueTeamUids,
  });

  if (!side) {
    return {
      creditedSide: null,
      pinkScore: st.pinkScore,
      blueScore: st.blueScore,
      scoreVersion: st.scoreVersion,
      ignoredReason: 'recipient_not_in_pk',
    };
  }

  if (side === 'pink') {
    st.pinkScore += pts;
  } else {
    st.blueScore += pts;
  }
  if (!st.participantScores) {
    st.participantScores = {};
  }
  const recipientKey = params.recipientPublicId || params.recipientInternalUid;
  if (recipientKey) {
    st.participantScores[recipientKey] = (st.participantScores[recipientKey] || 0) + pts;
  }
  st.scoreVersion = (st.scoreVersion || 0) + 1;
  if (cleanTxId) {
    st.processedGiftTxIds.push(cleanTxId);
    if (st.processedGiftTxIds.length > 5000) {
      st.processedGiftTxIds.splice(0, st.processedGiftTxIds.length - 5000);
    }
  }

  return {
    creditedSide: side,
    pinkScore: st.pinkScore,
    blueScore: st.blueScore,
    scoreVersion: st.scoreVersion,
  };
}

/**
 * Dynamic Team Point Transfer for mid-PK team switches.
 * Moves ONLY the switching user's personal contributed score from oldSide -> newSide.
 * Guarantees no duplicate points, no lost points, and no negative team scores.
 */
export function transferPkParticipantTeam(
  st: PkScoringStateLike,
  params: {
    userKeys: string[];
    fromSide: PkTeamSide | null;
    toSide: PkTeamSide | null;
  }
): {
  transferredPoints: number;
  pinkScore: number;
  blueScore: number;
  scoreVersion: number;
} {
  if (!st.active || !st.running || params.fromSide === params.toSide) {
    return {
      transferredPoints: 0,
      pinkScore: st.pinkScore,
      blueScore: st.blueScore,
      scoreVersion: st.scoreVersion,
    };
  }
  const cleanKeys = Array.from(new Set(params.userKeys.filter(Boolean)));
  if (cleanKeys.length === 0) {
    return {
      transferredPoints: 0,
      pinkScore: st.pinkScore,
      blueScore: st.blueScore,
      scoreVersion: st.scoreVersion,
    };
  }

  // Update explicit team membership lists cleanly (no duplicates)
  st.pinkTeamUids = st.pinkTeamUids.filter((u) => !cleanKeys.includes(u));
  st.blueTeamUids = st.blueTeamUids.filter((u) => !cleanKeys.includes(u));
  const primaryKey = cleanKeys[0];
  if (params.toSide === 'pink') st.pinkTeamUids.push(primaryKey);
  if (params.toSide === 'blue') st.blueTeamUids.push(primaryKey);

  // Sum this user's personal contribution (deduplicated across keys)
  let personalPts = 0;
  if (st.participantScores) {
    for (const k of cleanKeys) {
      const val = Number(st.participantScores[k] || 0);
      if (val > 0) personalPts = Math.max(personalPts, val);
    }
  }

  let moved = 0;
  if (personalPts > 0 && params.fromSide && params.toSide) {
    if (params.fromSide === 'pink' && params.toSide === 'blue') {
      moved = Math.min(st.pinkScore, personalPts);
      st.pinkScore = Math.max(0, st.pinkScore - moved);
      st.blueScore = Math.max(0, st.blueScore + moved);
    } else if (params.fromSide === 'blue' && params.toSide === 'pink') {
      moved = Math.min(st.blueScore, personalPts);
      st.blueScore = Math.max(0, st.blueScore - moved);
      st.pinkScore = Math.max(0, st.pinkScore + moved);
    }
    st.scoreVersion = (st.scoreVersion || 0) + 1;
  }

  return {
    transferredPoints: moved,
    pinkScore: st.pinkScore,
    blueScore: st.blueScore,
    scoreVersion: st.scoreVersion,
  };
}

class PkStatePersistenceStore {
  private tableEnsured = false;

  public async ensureTable(): Promise<void> {
    if (this.tableEnsured) return;
    try {
      await ensureTableWithAdminFallback(
        'room_pk_states',
        `
        CREATE TABLE IF NOT EXISTS public.room_pk_states (
          room_id text PRIMARY KEY,
          round_id text NOT NULL,
          active boolean NOT NULL DEFAULT false,
          running boolean NOT NULL DEFAULT false,
          state_json jsonb NOT NULL,
          ends_at_ms bigint,
          updated_at timestamptz NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS room_pk_states_running_idx
          ON public.room_pk_states (running, ends_at_ms);
      `
      );
      this.tableEnsured = true;
    } catch {
      // Non-fatal if migration runs externally with DBA credentials
    }
  }

  public async save(state: PersistedPkStateRecord): Promise<void> {
    const key = `zayro:pk:${state.roomId}`;
    const serialized = JSON.stringify(state);
    void redisBus.set(key, serialized, state.active ? 7200 : 600);

    try {
      await this.ensureTable();
      await pool.query(
        `
        INSERT INTO public.room_pk_states (room_id, round_id, active, running, state_json, ends_at_ms, updated_at)
        VALUES ($1, $2, $3, $4, $5::jsonb, $6, now())
        ON CONFLICT (room_id) DO UPDATE
          SET round_id = EXCLUDED.round_id,
              active = EXCLUDED.active,
              running = EXCLUDED.running,
              state_json = EXCLUDED.state_json,
              ends_at_ms = EXCLUDED.ends_at_ms,
              updated_at = now()
        `,
        [
          state.roomId,
          state.roundId,
          state.active,
          state.running,
          serialized,
          state.endsAtMs ?? null,
        ]
      );
    } catch {
      // Non-blocking persistence error; memory + Redis preserve active round
    }
  }

  public async clear(roomId: string): Promise<void> {
    void redisBus.del(`zayro:pk:${roomId}`);
    try {
      await this.ensureTable();
      await pool.query(`DELETE FROM public.room_pk_states WHERE room_id = $1`, [roomId]);
    } catch {
      // ignore
    }
  }

  public async loadActiveStates(): Promise<PersistedPkStateRecord[]> {
    try {
      await this.ensureTable();
      const res = await pool.query<{ state_json: PersistedPkStateRecord }>(
        `SELECT state_json FROM public.room_pk_states WHERE active = true ORDER BY updated_at DESC LIMIT 200`
      );
      return res.rows
        .map((r) => r.state_json)
        .filter((st): st is PersistedPkStateRecord => Boolean(st && typeof st.roomId === 'string'));
    } catch {
      return [];
    }
  }
}

export const pkPersistence = new PkStatePersistenceStore();
