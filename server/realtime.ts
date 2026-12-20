import crypto from 'crypto';
import type http from 'http';
import { and, eq, or } from 'drizzle-orm';
import { WebSocket, WebSocketServer } from 'ws';
import { db } from '../src/db/index.ts';
import { getVoiceCapacityLimits } from './voiceInfrastructure.ts';
import {
  DEFAULT_ROOM_CLOSED_REASON,
  appendRoomOperationRecord,
  assertUserNotBanned,
  awardUserXpAtomic,
  awardVoiceRoomPtsAtomic,
  deleteDmMessageAtomic,
  encodeDmBodyWithReply,
  ensureVoiceRoomsHaveOwners,
  findActiveRoomKickForUser,
  getActiveUserBans,
  getEffectiveRoomSeatCapacity,
  getFullUserView,
  getRoomCoOwnerUids,
  getRoomGiftPurchaseCounts,
  getRoomOperationRecords,
  getRoomPermanentMemberUids,
  isAppAdminRole,
  isSuperAdminRole,
  isUserActiveVipLevel,
  isBlockedBetween,
  isSafeMediaReference,
  makeDmThreadId,
  parseDmBodyWithReply,
  recordRoomKick,
  recordTaskActionProgress,
  recordUserJoinedRoom,
  recordUserRecentRoomExit,
  resolveUserByUidOrPublicId,
  resolveUserChatBubble,
  resolveUserRoomEntryEffect,
  touchUserLastSeen,
  type ActiveBanView,
  type UserCustomTitle,
} from '../src/db/repository.ts';
import { messages, profiles, roomParticipants, voiceRooms } from '../src/db/schema.ts';
import { AuthoritativeGameEngine, type MultiplayerGameType } from './games.ts';
import { redisBus } from './redisBus.ts';
import {
  applyPkGiftCharmScoring,
  pkPersistence,
  transferPkParticipantTeam,
  type PersistedPkStateRecord,
} from './pkPersistence.ts';
import {
  clearUserFromRelationshipSeats,
  heartbeatUserRoomChest,
} from './chestsAndRelationships.ts';

const REDIS_REALTIME_CHANNEL = 'zayro:rt:events';

type RoomHierarchyRole = 'owner' | 'co_owner' | 'admin' | 'member' | 'visitor';

interface ServerRoomPkState {
  active: boolean;
  roundId: string;
  mode: 'gifting' | 'voting';
  format: '1v1' | 'multiplayer';
  isOfficialRoom: boolean;
  durationMinutes: 3 | 5 | 10 | 15 | 30 | 45 | 60;
  running: boolean;
  startedAtMs: number | null;
  endsAtMs: number | null;
  pinkScore: number;
  blueScore: number;
  pinkVotes: number;
  blueVotes: number;
  pinkTeamUids: string[];
  blueTeamUids: string[];
  votersByUid: Record<string, 'pink' | 'blue'>;
  participantScores: Record<string, number>;
  scoreVersion: number;
  processedGiftTxIds: string[];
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

function validateSafeChatImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const val = raw.trim();
  if (!val) return null;
  if (!isSafeMediaReference(val, false)) {
    throw new Error('Only PNG, JPEG, WEBP, GIF, HTTPS, or uploaded media links are supported.');
  }
  if (val.length > 2_500_000) {
    throw new Error('Chat photo exceeds maximum allowed payload size.');
  }
  return val;
}

interface ConnectedClient {
  socketId: string;
  ws: WebSocket;
  userUid: string;
  publicId: string;
  name: string;
  photoUrl: string | null;
  vipLevel: number;
  role: string;
  hideLastSeen: boolean;
  roomId: string | null;
  isAlive: boolean;
  messageQueue: Promise<void>;
  bansCache?: { bans: ActiveBanView[]; expiresAt: number };
}

interface RoomLiveParticipant {
  userUid: string;
  publicId: string;
  name: string;
  photoUrl: string | null;
  equippedFrameId?: string | null;
  vipLevel: number;
  charmPoints?: number;
  charmLevel?: number;
  accountRole?: string;
  isOfficialAdmin?: boolean;
  seatIndex: number | null; // 0 locked exclusively to owner; 1..(effectiveSeatCapacity-1) speakers/partner
  role: 'owner' | 'co_owner' | 'admin' | 'moderator' | 'speaker' | 'listener';
  roomRole?: RoomHierarchyRole;
  isMuted: boolean;
  isSpeaking: boolean;
  isLifted?: boolean;
  liftedAt?: string | null;
  customTitle?: UserCustomTitle | null;
  customTitles?: UserCustomTitle[];
  relationshipTags?: Array<{
    id?: string;
    partnerUid: string;
    partnerName?: string;
    partnerPhotoUrl?: string | null;
    tagType: string;
    level: number;
    charmScore?: number;
    status?: string;
    startedAt?: string | null;
    ringNumber?: number | null;
    ringName?: string | null;
  }>;
}

export class RealtimeHub {
  private wss: WebSocketServer;
  private clients = new Map<string, ConnectedClient>(); // socketId -> client
  private userSockets = new Map<string, Set<string>>(); // userUid -> Set<socketId>
  private publicIdToUid = new Map<string, string>(); // publicId -> userUid
  private roomSockets = new Map<string, Set<string>>(); // roomId -> Set<socketId>
  private roomRosters = new Map<string, Map<string, RoomLiveParticipant>>(); // roomId -> Map<userUid, participant>
  private activeRoomByUserUid = new Map<string, { roomId: string; roomTitle: string }>(); // userUid -> active voice room
  private hiddenPresenceUids = new Set<string>();
  private roomGraceTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private roomGraceDeadlines = new Map<string, number>();
  private closingRooms = new Set<string>();
  private roomLocks = new Map<string, Promise<void>>();
  // Authoritative per-user room entry sessions (key: `${roomId}:${userUid}`) for strict entry/VIP deduplication
  private roomEntrySessions = new Map<
    string,
    {
      sessionId: string;
      entryEventId: string;
      announcedAt: number;
    }
  >();
  private pendingSeatGrace = new Map<
    string,
    {
      roomId: string;
      seatIndex: number;
      isMuted: boolean;
      expiresAt: number;
      timer: ReturnType<typeof setTimeout>;
    }
  >();
  private voiceRoomCache = new Map<string, { value: typeof voiceRooms.$inferSelect; expiresAt: number }>();
  private voiceRoomInFlight = new Map<string, Promise<typeof voiceRooms.$inferSelect | null>>();
  private gameVoicePeers = new Map<string, Map<string, { publicId: string; name: string; muted: boolean }>>(); // matchId -> Map<uid, state>
  private pendingSeatInvites = new Map<
    string,
    {
      inviteId: string;
      roomId: string;
      roomTitle: string;
      inviterUid: string;
      inviterPublicId: string;
      inviterName: string;
      targetUid: string;
      targetPublicId: string;
      seatIndex: number;
      expiresAt: number;
      timer: ReturnType<typeof setTimeout>;
    }
  >();
  private micRequestsByRoom = new Map<
    string,
    Array<{
      requestId: string;
      userUid: string;
      publicId: string;
      name: string;
      photoUrl: string | null;
      vipLevel: number;
      preferredSeatIndex: number | null;
      requestedAt: string;
    }>
  >();
  private heartbeatInterval: ReturnType<typeof setInterval>;
  private readonly reconnectGraceMs: number;
  private onRoomsMutated?: () => void;
  private onSyncVoicePermission?: (roomId: string, userUid: string, canPublish: boolean) => void;
  private onRemoveVoiceParticipant?: (roomId: string, userUid: string) => void;
  public gameEngine = new AuthoritativeGameEngine();
  private roomPkStates = new Map<string, ServerRoomPkState>();
  private roomPkTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private unsubscribeRedisBus: (() => void) | null = null;

  private resolveRoomRole(
    room: Pick<typeof voiceRooms.$inferSelect, 'ownerUid' | 'adminUids' | 'isOfficial' | 'roomSettings'>,
    userUid: string,
    accountRole?: string | null
  ): RoomHierarchyRole {
    if (room.ownerUid === userUid) return 'owner';
    if (room.isOfficial && isAppAdminRole(accountRole)) return 'admin';
    const coOwners = getRoomCoOwnerUids(room);
    if (coOwners.includes(userUid)) return 'co_owner';
    if (Array.isArray(room.adminUids) && room.adminUids.includes(userUid)) return 'admin';
    const members = getRoomPermanentMemberUids(room);
    if (members.includes(userUid)) return 'member';
    return 'visitor';
  }

  private hasRoomModAuthority(
    room: Pick<typeof voiceRooms.$inferSelect, 'ownerUid' | 'adminUids' | 'isOfficial' | 'roomSettings'>,
    userUid: string,
    accountRole?: string | null
  ): boolean {
    if (room.isOfficial) return isAppAdminRole(accountRole);
    if (isAppAdminRole(accountRole)) return true;
    if (room.ownerUid === userUid) return true;
    if (getRoomCoOwnerUids(room).includes(userUid)) return true;
    if (Array.isArray(room.adminUids) && room.adminUids.includes(userUid)) return true;
    return false;
  }

  private getRoomRoleRank(
    room: Pick<typeof voiceRooms.$inferSelect, 'ownerUid' | 'adminUids' | 'isOfficial' | 'roomSettings'>,
    userUid: string,
    accountRole?: string | null
  ): number {
    if (isAppAdminRole(accountRole)) return 5;
    if (room.ownerUid === userUid) return 4;
    if (!room.isOfficial && getRoomCoOwnerUids(room).includes(userUid)) return 3;
    if (!room.isOfficial && Array.isArray(room.adminUids) && room.adminUids.includes(userUid)) return 2;
    return 1;
  }

  private assertCanModerateRoomTarget(
    room: Pick<typeof voiceRooms.$inferSelect, 'ownerUid' | 'adminUids' | 'isOfficial' | 'roomSettings'>,
    actorUid: string,
    actorAccountRole: string | null | undefined,
    targetUid: string,
    targetAccountRole: string | null | undefined
  ) {
    if (targetUid === actorUid) {
      throw new Error('Cannot apply room moderation to yourself.');
    }
    if (targetUid === room.ownerUid) {
      throw new Error('Cannot moderate the Room Owner.');
    }
    if (isAppAdminRole(targetAccountRole) && !isAppAdminRole(actorAccountRole)) {
      throw new Error('Cannot moderate an App Admin or Super Admin.');
    }
    const actorRank = this.getRoomRoleRank(room, actorUid, actorAccountRole);
    const targetRank = this.getRoomRoleRank(room, targetUid, targetAccountRole);
    if (actorRank <= 1) {
      throw new Error('Room Owner, Co-Owner, or Admin permission required.');
    }
    if (actorRank <= targetRank) {
      if (targetRank === 3) {
        throw new Error('Only the Room Owner can moderate a Co-Owner.');
      }
      if (targetRank === 2) {
        throw new Error('Room Admins cannot moderate other Admins, Co-Owners, or the Owner.');
      }
      throw new Error('You do not have permission to moderate this user.');
    }
  }

  private getRoomMutedSeats(
    room: Pick<typeof voiceRooms.$inferSelect, 'roomSettings'> | null | undefined
  ): number[] {
    const cfg =
      room?.roomSettings && typeof room.roomSettings === 'object'
        ? (room.roomSettings as Record<string, unknown>)
        : {};
    if (!Array.isArray(cfg.mutedSeats)) return [];
    return Array.from(
      new Set(cfg.mutedSeats.map(Number).filter((n) => Number.isInteger(n) && n > 0))
    ).sort((a, b) => a - b);
  }

  public getPublicPkState(roomId: string) {
    const st = this.roomPkStates.get(roomId);
    if (!st) return null;
    const now = Date.now();
    const secondsLeft =
      st.running && st.endsAtMs
        ? Math.max(0, Math.ceil((st.endsAtMs - now) / 1000))
        : st.running
          ? 0
          : st.durationMinutes * 60;
    return {
      active: st.active,
      roundId: st.roundId,
      mode: st.mode,
      format: st.format,
      durationMinutes: st.durationMinutes,
      running: st.running,
      startedAtMs: st.startedAtMs,
      endsAtMs: st.endsAtMs,
      secondsLeft,
      pinkScore: st.mode === 'voting' ? st.pinkVotes : st.pinkScore,
      blueScore: st.mode === 'voting' ? st.blueVotes : st.blueScore,
      pinkVotes: st.pinkVotes,
      blueVotes: st.blueVotes,
      pinkTeamUids: [...st.pinkTeamUids],
      blueTeamUids: [...st.blueTeamUids],
      votedUids: Object.keys(st.votersByUid),
      votersByUid: { ...st.votersByUid },
      participantScores: { ...(st.participantScores || {}) },
      scoreVersion: st.scoreVersion,
      lastResult: st.lastResult,
    };
  }

  private clearPkTimer(roomId: string) {
    const t = this.roomPkTimers.get(roomId);
    if (t) {
      clearTimeout(t);
      this.roomPkTimers.delete(roomId);
    }
  }

  private persistPkState(roomId: string, st: ServerRoomPkState | null) {
    if (!st) {
      void pkPersistence.clear(roomId).catch(() => {});
      return;
    }
    const record: PersistedPkStateRecord = {
      roomId,
      roundId: st.roundId,
      active: st.active,
      running: st.running,
      mode: st.mode,
      format: st.format,
      isOfficialRoom: st.isOfficialRoom,
      durationMinutes: st.durationMinutes,
      startedAtMs: st.startedAtMs,
      endsAtMs: st.endsAtMs,
      pinkScore: st.pinkScore,
      blueScore: st.blueScore,
      pinkVotes: st.pinkVotes,
      blueVotes: st.blueVotes,
      pinkTeamUids: [...st.pinkTeamUids],
      blueTeamUids: [...st.blueTeamUids],
      votersByUid: { ...st.votersByUid },
      participantScores: { ...(st.participantScores || {}) },
      scoreVersion: st.scoreVersion,
      processedGiftTxIds: [...st.processedGiftTxIds],
      lastResult: st.lastResult,
    };
    void pkPersistence.save(record).catch(() => {});
  }

  private schedulePkTimer(roomId: string, endsAtMs: number) {
    this.clearPkTimer(roomId);
    const delayMs = Math.max(250, endsAtMs - Date.now());
    const timer = setTimeout(() => {
      this.finishPkRound(roomId);
    }, delayMs);
    if (typeof timer.unref === 'function') timer.unref();
    this.roomPkTimers.set(roomId, timer);
  }

  private async restorePersistedPkStates(): Promise<void> {
    try {
      const saved = await pkPersistence.loadActiveStates();
      if (saved.length === 0) return;
      const now = Date.now();
      let restoredRunning = 0;
      let settledExpired = 0;
      for (const state of saved) {
        const roomId = state.roomId;
        if (!roomId || this.roomPkStates.has(roomId)) continue;
        const normalized: ServerRoomPkState = {
          active: Boolean(state.active),
          roundId: String(state.roundId || `PK-${crypto.randomBytes(4).toString('hex').toUpperCase()}`),
          mode: state.mode === 'voting' ? 'voting' : 'gifting',
          format: state.format === '1v1' ? '1v1' : 'multiplayer',
          isOfficialRoom: Boolean(state.isOfficialRoom),
          durationMinutes: ([3, 5, 10, 15, 30, 45, 60].includes(Number(state.durationMinutes))
            ? Number(state.durationMinutes)
            : 5) as ServerRoomPkState['durationMinutes'],
          running: Boolean(state.running),
          startedAtMs: state.startedAtMs ?? null,
          endsAtMs: state.endsAtMs ?? null,
          pinkScore: Math.max(0, Number(state.pinkScore || 0)),
          blueScore: Math.max(0, Number(state.blueScore || 0)),
          pinkVotes: Math.max(0, Number(state.pinkVotes || 0)),
          blueVotes: Math.max(0, Number(state.blueVotes || 0)),
          pinkTeamUids: Array.isArray(state.pinkTeamUids) ? [...state.pinkTeamUids] : [],
          blueTeamUids: Array.isArray(state.blueTeamUids) ? [...state.blueTeamUids] : [],
          votersByUid: state.votersByUid && typeof state.votersByUid === 'object' ? { ...state.votersByUid } : {},
          participantScores:
            state.participantScores && typeof state.participantScores === 'object'
              ? { ...state.participantScores }
              : {},
          scoreVersion: Math.max(0, Number(state.scoreVersion || 0)),
          processedGiftTxIds: Array.isArray(state.processedGiftTxIds)
            ? state.processedGiftTxIds.map((id) => String(id)).slice(-5000)
            : [],
          lastResult: state.lastResult ?? null,
        };
        this.roomPkStates.set(roomId, normalized);
        if (normalized.running && normalized.endsAtMs) {
          if (normalized.endsAtMs <= now) {
            settledExpired += 1;
            this.finishPkRound(roomId, 'Server Recovery');
          } else {
            restoredRunning += 1;
            this.schedulePkTimer(roomId, normalized.endsAtMs);
          }
        }
      }
      if (restoredRunning > 0 || settledExpired > 0) {
        console.log(
          `[PK Persistence] Restored ${restoredRunning} active PK battle(s) and settled ${settledExpired} expired round(s).`
        );
      }
    } catch (err) {
      console.error('[PK Persistence] Restore skipped:', err instanceof Error ? err.message : err);
    }
  }

  private finishPkRound(roomId: string, endedManuallyBy?: string) {
    this.clearPkTimer(roomId);
    const st = this.roomPkStates.get(roomId);
    if (!st || !st.running) return;
    st.running = false;
    st.endsAtMs = null;
    const leftVal = st.mode === 'voting' ? st.pinkVotes : st.pinkScore;
    const rightVal = st.mode === 'voting' ? st.blueVotes : st.blueScore;
    const winner: 'pink' | 'blue' | 'draw' =
      leftVal > rightVal ? 'pink' : rightVal > leftVal ? 'blue' : 'draw';
    const result = {
      roundId: st.roundId,
      mode: st.mode,
      format: st.format,
      winner,
      pinkScore: leftVal,
      blueScore: rightVal,
      endedAt: new Date().toISOString(),
    };
    st.lastResult = result;
    this.persistPkState(roomId, st);

    const modeLabel = st.mode === 'gifting' ? 'Gifting PK' : 'Voting PK (1 VS 1)';
    const unitLabel = st.mode === 'gifting' ? 'Charm Pts' : 'Votes';
    const winnerText =
      winner === 'draw'
        ? `${modeLabel} ended in a DRAW (${leftVal.toLocaleString()} vs ${rightVal.toLocaleString()} ${unitLabel})!`
        : `${modeLabel} Winner: ${winner === 'pink' ? 'Pink Side' : 'Blue Side'} (${leftVal.toLocaleString()} vs ${rightVal.toLocaleString()} ${unitLabel})!`;

    this.broadcastToRoom(roomId, {
      type: 'room:pk-updated',
      roomId,
      serverNow: new Date().toISOString(),
      pkState: this.getPublicPkState(roomId),
    });
    this.broadcastToRoom(roomId, {
      type: 'room:pk-result',
      roomId,
      result,
      endedManuallyBy: endedManuallyBy || null,
      announcement: winnerText,
    });
    this.broadcastToRoom(roomId, {
      type: 'room:chat',
      roomId,
      message: {
        id: `pk-result-${Date.now()}`,
        senderUid: 'system',
        senderName: 'PK Referee',
        body: winnerText,
        kind: 'system',
        createdAt: new Date().toISOString(),
      },
    });
  }

  /**
   * Authoritative Gifting PK scoring hook called by /api/gifts/send after a verified gift transaction.
   * Rules enforced atomically:
   * - Credits points strictly to the GIFT RECEIVER'S team (never the sender's team).
   * - Uses configured gift Charm Value (charmAwarded = gift.charmValue * quantity), NEVER coin cost.
   * - Deduplicates by unique giftTxId so retries or simultaneous requests never double-count.
   * - Ignores gifts sent to non-PK participants or outside an active running non-expired Gifting PK.
   */
  public recordPkGiftCharm(
    roomId: string,
    recipientInternalUid: string,
    recipientPublicId: string,
    charmAwarded: number,
    giftTxId?: string
  ): {
    creditedSide: 'pink' | 'blue' | null;
    pinkScore: number;
    blueScore: number;
    scoreVersion?: number;
    deduplicated?: boolean;
  } | null {
    const st = this.roomPkStates.get(roomId);
    if (!st || !st.active || !st.running || st.mode !== 'gifting') return null;

    const roster = this.roomRosters.get(roomId);
    const recipient =
      roster?.get(recipientInternalUid) ||
      Array.from(roster?.values() || []).find(
        (p) => p.publicId === recipientPublicId || p.userUid === recipientInternalUid
      );

    const outcome = applyPkGiftCharmScoring(st, {
      recipientInRoom: Boolean(recipient),
      recipientSeatIndex: recipient ? recipient.seatIndex : null,
      recipientInternalUid,
      recipientPublicId,
      charmAwarded,
      giftTxId,
    });

    if (!outcome.creditedSide) {
      return outcome.deduplicated
        ? {
            creditedSide: null,
            pinkScore: outcome.pinkScore,
            blueScore: outcome.blueScore,
            scoreVersion: outcome.scoreVersion,
            deduplicated: true,
          }
        : null;
    }

    const pts = Math.max(0, Math.floor(Number(charmAwarded || 0)));
    this.persistPkState(roomId, st);
    this.broadcastToRoom(roomId, {
      type: 'room:pk-updated',
      roomId,
      serverNow: new Date().toISOString(),
      pkState: this.getPublicPkState(roomId),
      lastCharmDelta: {
        side: outcome.creditedSide,
        points: pts,
        recipientUid: recipientPublicId,
        giftTxId: giftTxId || null,
      },
    });

    return {
      creditedSide: outcome.creditedSide,
      pinkScore: outcome.pinkScore,
      blueScore: outcome.blueScore,
      scoreVersion: outcome.scoreVersion,
    };
  }

  private getPublicMicRequests(roomId: string) {
    const list = this.micRequestsByRoom.get(roomId) || [];
    return list.map((r) => ({
      requestId: r.requestId,
      userUid: r.publicId,
      publicId: r.publicId,
      name: r.name,
      photoUrl: r.photoUrl,
      vipLevel: r.vipLevel,
      preferredSeatIndex: r.preferredSeatIndex,
      requestedAt: r.requestedAt,
    }));
  }

  private removeUserMicRequest(roomId: string, userUid: string): boolean {
    const list = this.micRequestsByRoom.get(roomId);
    if (!list || list.length === 0) return false;
    const filtered = list.filter((r) => r.userUid !== userUid);
    if (filtered.length === list.length) return false;
    if (filtered.length === 0) {
      this.micRequestsByRoom.delete(roomId);
    } else {
      this.micRequestsByRoom.set(roomId, filtered);
    }
    return true;
  }

  private async withRoomLock<T>(roomId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.roomLocks.get(roomId) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((res) => {
      release = res;
    });
    const chained = prev.catch(() => {}).then(() => gate);
    this.roomLocks.set(roomId, chained);
    try {
      await prev.catch(() => {});
      return await fn();
    } finally {
      release();
      if (this.roomLocks.get(roomId) === chained) {
        this.roomLocks.delete(roomId);
      }
    }
  }

  private clearPendingSeatGrace(roomId: string, userUid: string) {
    const key = `${roomId}:${userUid}`;
    const entry = this.pendingSeatGrace.get(key);
    if (entry) {
      clearTimeout(entry.timer);
      this.pendingSeatGrace.delete(key);
    }
  }

  private savePendingSeatGrace(
    roomId: string,
    userUid: string,
    seatIndex: number,
    isMuted: boolean,
    onExpire?: () => void
  ) {
    if (!Number.isInteger(seatIndex) || seatIndex < 0) return;
    this.clearPendingSeatGrace(roomId, userUid);
    const key = `${roomId}:${userUid}`;
    const ttlMs = 30_000;
    const timer = setTimeout(() => {
      this.pendingSeatGrace.delete(key);
      if (onExpire) onExpire();
    }, ttlMs);
    if (typeof timer.unref === 'function') timer.unref();
    this.pendingSeatGrace.set(key, {
      roomId,
      seatIndex,
      isMuted,
      expiresAt: Date.now() + ttlMs,
      timer,
    });
  }

  private async getVoiceRoomCached(idOrCode: string): Promise<typeof voiceRooms.$inferSelect | null> {
    const now = Date.now();
    const cached = this.voiceRoomCache.get(idOrCode);
    if (cached && cached.expiresAt > now) {
      return cached.value;
    }
    const existingFlight = this.voiceRoomInFlight.get(idOrCode);
    if (existingFlight) return existingFlight;

    const promise = db
      .select()
      .from(voiceRooms)
      .where(or(eq(voiceRooms.id, idOrCode), eq(voiceRooms.roomCode, idOrCode)))
      .then(([row]) => {
        if (row) {
          const entry = { value: row, expiresAt: Date.now() + 2500 };
          this.voiceRoomCache.set(row.id, entry);
          if (row.roomCode) this.voiceRoomCache.set(row.roomCode, entry);
          return row;
        }
        return null;
      })
      .finally(() => {
        this.voiceRoomInFlight.delete(idOrCode);
      });

    this.voiceRoomInFlight.set(idOrCode, promise);
    return promise;
  }

  private setVoiceRoomCache(row: typeof voiceRooms.$inferSelect | undefined) {
    if (!row) return;
    const entry = { value: row, expiresAt: Date.now() + 2500 };
    this.voiceRoomCache.set(row.id, entry);
    if (row.roomCode) this.voiceRoomCache.set(row.roomCode, entry);
  }

  public invalidateVoiceRoomCache(roomId: string, roomCode?: string | null) {
    this.voiceRoomCache.delete(roomId);
    if (roomCode) this.voiceRoomCache.delete(roomCode);
  }

  constructor(
    server: http.Server,
    authenticateWs: (req: http.IncomingMessage) => Promise<{ userUid: string } | null>,
    options?: {
      reconnectGraceMs?: number;
      onRoomsMutated?: () => void;
      onSyncVoicePermission?: (roomId: string, userUid: string, canPublish: boolean) => void;
      onRemoveVoiceParticipant?: (roomId: string, userUid: string) => void;
    }
  ) {
    this.reconnectGraceMs = Math.max(5_000, Number(options?.reconnectGraceMs ?? 25_000));
    this.onRoomsMutated = options?.onRoomsMutated;
    this.onSyncVoicePermission = options?.onSyncVoicePermission;
    this.onRemoveVoiceParticipant = options?.onRemoveVoiceParticipant;
    this.wss = new WebSocketServer({
      server,
      path: '/ws',
      maxPayload: 3 * 1024 * 1024,
      verifyClient: (info, done) => {
        authenticateWs(info.req)
          .then(async (auth) => {
            if (!auth) {
              done(false, 401, 'Authenticated OG VELOCITY session required.');
              return;
            }
            const user = await getFullUserView(auth.userUid);
            if (!user || user.accountStatus !== 'active') {
              done(false, 403, user?.banReason ? `Account banned: ${user.banReason}` : 'Account not active.');
              return;
            }
            (info.req as unknown as { __ogvUser?: Awaited<ReturnType<typeof getFullUserView>> }).__ogvUser = user;
            done(true);
          })
          .catch(() => done(false, 500, 'Realtime authentication error.'));
      },
    });

    this.heartbeatInterval = setInterval(() => {
      for (const client of this.clients.values()) {
        if (!client.isAlive) {
          try {
            client.ws.terminate();
          } catch {
            // ignore terminate errors
          }
          continue;
        }
        client.isAlive = false;
        if (client.ws.readyState === WebSocket.OPEN) {
          try {
            client.ws.ping();
          } catch {
            // ignore ping errors
          }
        }
      }
    }, 25_000);
    this.heartbeatInterval.unref?.();

    // Start Redis Pub/Sub bus (graceful local fallback if REDIS_URL is not configured)
    redisBus.start();
    this.unsubscribeRedisBus = redisBus.subscribe(REDIS_REALTIME_CHANNEL, (envelope) => {
      if (!envelope || typeof envelope !== 'object') return;
      const msg = envelope as {
        scope?: string;
        roomId?: string;
        userUid?: string;
        exceptUserUid?: string;
        payload?: unknown;
      };
      if (msg.scope === 'room' && typeof msg.roomId === 'string') {
        this.localBroadcastToRoom(msg.roomId, msg.payload, msg.exceptUserUid);
      } else if (msg.scope === 'user' && typeof msg.userUid === 'string') {
        this.localSendToUser(msg.userUid, msg.payload);
      } else if (msg.scope === 'all') {
        this.localBroadcastAll(msg.payload);
      }
    });

    // Recover any active PK battles persisted before a server restart
    void this.restorePersistedPkStates();

    this.wss.on('connection', async (ws, req) => {
      try {
        const preAuthUser = (
          req as unknown as { __ogvUser?: NonNullable<Awaited<ReturnType<typeof getFullUserView>>> }
        ).__ogvUser;
        const user = preAuthUser ?? null;
        if (!user || user.accountStatus !== 'active') {
          ws.close(4403, 'Account not active.');
          return;
        }

        const hidePresence = Boolean(user.hideLastSeen);
        if (hidePresence) this.hiddenPresenceUids.add(user.uid);
        else this.hiddenPresenceUids.delete(user.uid);

        const socketId = `ws-${crypto.randomBytes(6).toString('hex')}`;
        const client: ConnectedClient = {
          socketId,
          ws,
          userUid: user.uid,
          publicId: user.publicId,
          name: user.name,
          photoUrl: user.photoUrl,
          vipLevel: user.vipLevel,
          role: user.role,
          hideLastSeen: hidePresence,
          roomId: null,
          isAlive: true,
          messageQueue: Promise.resolve(),
        };

        this.clients.set(socketId, client);
        this.publicIdToUid.set(user.publicId, user.uid);
        if (!this.userSockets.has(user.uid)) this.userSockets.set(user.uid, new Set());
        this.userSockets.get(user.uid)!.add(socketId);
        void touchUserLastSeen(user.uid);

        ws.on('pong', () => {
          client.isAlive = true;
        });

        const onlinePublicIds = Array.from(this.publicIdToUid.entries())
          .filter(([, uid]) => uid === user.uid || !this.hiddenPresenceUids.has(uid))
          .map(([pubId]) => pubId)
          .slice(0, 500);
        const selfRoom = this.activeRoomByUserUid.get(user.uid) || null;
        this.sendToSocket(ws, {
          type: 'welcome',
          socketId,
          userUid: user.publicId,
          publicId: user.publicId,
          onlineUsers: onlinePublicIds,
          voiceRoomUid: selfRoom?.roomId || null,
          voiceRoomTitle: selfRoom?.roomTitle || null,
        });

        if (!hidePresence) {
          this.broadcastAll({
            type: 'presence:update',
            userUid: user.publicId,
            publicId: user.publicId,
            online: true,
            voiceRoomUid: selfRoom?.roomId || null,
            voiceRoomTitle: selfRoom?.roomTitle || null,
            lastSeenAt: new Date().toISOString(),
          });
        }

        const activeMatch = this.gameEngine.markReconnected(user.uid);
        if (activeMatch && activeMatch.status !== 'finished') {
          this.sendToSocket(ws, {
            type: 'game:sync',
            match: this.gameEngine.sanitizeMatchForPlayer(activeMatch, user.uid),
            reconnected: true,
          });
          this.broadcastMatchSync(activeMatch.id);
        }

        // Deliver any pending game invitations addressed to this user on connect/reconnect
        const pendingInvites = this.gameEngine.getPendingInvitesForUser(user.uid);
        for (const inv of pendingInvites) {
          if (inv.toUid === user.uid) {
            this.sendToSocket(ws, {
              type: 'game:invited',
              inviteId: inv.inviteId,
              matchId: inv.matchId,
              matchCode: inv.matchCode,
              gameType: inv.gameType,
              fromUid: inv.fromPublicId,
              fromName: inv.fromName,
              fromPhotoUrl: inv.fromPhotoUrl,
              createdAt: inv.createdAt,
            });
          }
        }

        ws.on('message', (raw) => {
          client.isAlive = true;
          const rawStr = String(raw);
          client.messageQueue = client.messageQueue
            .catch(() => {})
            .then(async () => {
              if (ws.readyState !== WebSocket.OPEN) return;
              try {
                await this.handleMessage(client, rawStr);
              } catch (err) {
                const errMsg = err instanceof Error ? err.message : 'Realtime operation failed.';
                this.sendToSocket(ws, {
                  type: 'error',
                  message: errMsg,
                });
                try {
                  const parsed = JSON.parse(rawStr) as { type?: unknown; roomId?: unknown };
                  if (parsed?.type === 'room:seat-take') {
                    const targetRoomId = client.roomId || String(parsed.roomId || '').trim();
                    if (targetRoomId) {
                      const rosterSelf = this.roomRosters.get(targetRoomId)?.get(client.userUid);
                      this.sendToSocket(ws, {
                        type: 'room:seat-rejected',
                        roomId: targetRoomId,
                        reason: errMsg,
                        currentSeatIndex: rosterSelf?.seatIndex ?? null,
                        isMuted: rosterSelf?.isMuted,
                      });
                      this.sendToSocket(ws, {
                        type: 'room:roster-updated',
                        roomId: targetRoomId,
                        participants: this.getPublicRoomParticipants(targetRoomId),
                      });
                    }
                  }
                } catch {
                  // ignore non-json payload
                }
              }
            });
        });

        ws.on('close', () => {
          this.handleDisconnect(client);
        });
      } catch {
        ws.close(1011, 'Realtime auth failed');
      }
    });
  }

  private attachSocketToRoom(client: ConnectedClient, roomId: string) {
    if (client.roomId && client.roomId !== roomId) {
      this.detachSocketFromRoom(client, client.roomId);
    }
    client.roomId = roomId;
    let set = this.roomSockets.get(roomId);
    if (!set) {
      set = new Set();
      this.roomSockets.set(roomId, set);
    }
    set.add(client.socketId);
  }

  private detachSocketFromRoom(client: ConnectedClient, roomId: string) {
    const set = this.roomSockets.get(roomId);
    if (set) {
      set.delete(client.socketId);
      if (set.size === 0) this.roomSockets.delete(roomId);
    }
    if (client.roomId === roomId) {
      client.roomId = null;
    }
  }

  private sendToSocket(ws: WebSocket, payload: unknown) {
    if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 4 * 1024 * 1024) {
      ws.send(JSON.stringify(payload));
    }
  }

  private localSendToUser(userUid: string, payload: unknown) {
    const ids = this.userSockets.get(userUid);
    if (!ids) return;
    for (const sid of ids) {
      const c = this.clients.get(sid);
      if (c) this.sendToSocket(c.ws, payload);
    }
  }

  public sendToUser(userUid: string, payload: unknown) {
    this.localSendToUser(userUid, payload);
    if (redisBus.isConnected()) {
      void redisBus.publish(REDIS_REALTIME_CHANNEL, { scope: 'user', userUid, payload });
    }
  }

  public disconnectBannedUser(
    userUid: string,
    reason: string,
    meta?: { durationDays?: number | null; expiresAt?: string | null; isPermanent?: boolean }
  ) {
    const ids = this.userSockets.get(userUid);
    if (!ids) return;
    for (const sid of Array.from(ids)) {
      const c = this.clients.get(sid);
      if (!c) continue;
      this.sendToSocket(c.ws, {
        type: 'auth:banned',
        reason,
        ban: {
          status: 'banned',
          reason,
          durationDays: meta?.durationDays ?? null,
          expiresAt: meta?.expiresAt ?? null,
          isPermanent: meta?.isPermanent ?? !meta?.expiresAt,
        },
      });
      try {
        c.ws.close(4403, reason.slice(0, 100));
      } catch {
        // ignore close error
      }
    }
  }

  public async enforceRealtimeBan(
    userUid: string,
    banType: 'complete' | 'mic' | 'seat' | 'chat',
    reason: string,
    meta?: { durationDays?: number | null; expiresAt?: string | null; isPermanent?: boolean }
  ) {
    const userSocketIds = this.userSockets.get(userUid);
    if (userSocketIds) {
      for (const sid of userSocketIds) {
        const c = this.clients.get(sid);
        if (c) c.bansCache = undefined;
      }
    }
    if (banType === 'complete') {
      for (const [roomId, roster] of this.roomRosters.entries()) {
        if (roster.has(userUid)) {
          this.onSyncVoicePermission?.(roomId, userUid, false);
          this.onRemoveVoiceParticipant?.(roomId, userUid);
        }
      }
      this.disconnectBannedUser(userUid, reason, meta);
      return;
    }
    for (const [roomId, roster] of this.roomRosters.entries()) {
      const p = roster.get(userUid);
      if (!p) continue;
      if (banType === 'mic') {
        p.isMuted = true;
        p.isSpeaking = false;
        this.onSyncVoicePermission?.(roomId, userUid, false);
        await db
          .update(roomParticipants)
          .set({ isMuted: true, isSpeaking: false })
          .where(and(eq(roomParticipants.roomId, roomId), eq(roomParticipants.userUid, userUid)))
          .catch(() => {});
        this.broadcastToRoom(roomId, {
          type: 'room:roster-updated',
          roomId,
          participants: this.getPublicRoomParticipants(roomId),
        });
      } else if (banType === 'seat') {
        p.seatIndex = null;
        p.isMuted = true;
        p.isSpeaking = false;
        this.onSyncVoicePermission?.(roomId, userUid, false);
        await db
          .update(roomParticipants)
          .set({ seatIndex: null, isMuted: true, isSpeaking: false })
          .where(and(eq(roomParticipants.roomId, roomId), eq(roomParticipants.userUid, userUid)))
          .catch(() => {});
        this.broadcastToRoom(roomId, {
          type: 'room:roster-updated',
          roomId,
          participants: this.getPublicRoomParticipants(roomId),
        });
      }
    }
    this.sendToUser(userUid, {
      type: 'error',
      message: `${banType.toUpperCase()} restriction applied: ${reason}`,
    });
  }

  private localBroadcastAll(payload: unknown) {
    const serialized = JSON.stringify(payload);
    for (const c of this.clients.values()) {
      if (c.ws.readyState === WebSocket.OPEN && c.ws.bufferedAmount < 4 * 1024 * 1024) {
        c.ws.send(serialized);
      }
    }
  }

  public broadcastAll(payload: unknown) {
    this.localBroadcastAll(payload);
    if (redisBus.isConnected()) {
      void redisBus.publish(REDIS_REALTIME_CHANNEL, { scope: 'all', payload });
    }
  }

  private localBroadcastToRoom(roomId: string, payload: unknown, exceptUserUid?: string) {
    const sids = this.roomSockets.get(roomId);
    if (!sids || sids.size === 0) return;
    const serialized = JSON.stringify(payload);
    for (const sid of sids) {
      const c = this.clients.get(sid);
      if (!c) continue;
      if (exceptUserUid && c.userUid === exceptUserUid) continue;
      if (c.ws.readyState === WebSocket.OPEN && c.ws.bufferedAmount < 4 * 1024 * 1024) {
        c.ws.send(serialized);
      }
    }
  }

  public broadcastToRoom(roomId: string, payload: unknown, exceptUserUid?: string) {
    this.localBroadcastToRoom(roomId, payload, exceptUserUid);
    if (redisBus.isConnected()) {
      void redisBus.publish(REDIS_REALTIME_CHANNEL, {
        scope: 'room',
        roomId,
        exceptUserUid,
        payload,
      });
    }
  }

  public isUserOnline(userUid: string): boolean {
    const s = this.userSockets.get(userUid);
    return Boolean(s && s.size > 0);
  }

  public isPresenceHidden(userUid: string): boolean {
    return this.hiddenPresenceUids.has(userUid);
  }

  public getOnlinePublicUsersSnapshot(): Array<{
    uid: string;
    publicId: string;
    voiceRoomId: string | null;
    voiceRoomTitle: string | null;
  }> {
    const out: Array<{
      uid: string;
      publicId: string;
      voiceRoomId: string | null;
      voiceRoomTitle: string | null;
    }> = [];
    for (const [pubId, uid] of this.publicIdToUid.entries()) {
      if (!this.isUserOnline(uid) || this.hiddenPresenceUids.has(uid)) continue;
      const activeRoom = this.activeRoomByUserUid.get(uid) || null;
      out.push({
        uid,
        publicId: pubId,
        voiceRoomId: activeRoom?.roomId || null,
        voiceRoomTitle: activeRoom?.roomTitle || null,
      });
    }
    return out;
  }

  public updateUserPresencePrivacy(userUid: string, hideLastSeen: boolean) {
    if (hideLastSeen) this.hiddenPresenceUids.add(userUid);
    else this.hiddenPresenceUids.delete(userUid);

    let publicId = '';
    const sids = this.userSockets.get(userUid);
    if (sids) {
      for (const sid of sids) {
        const c = this.clients.get(sid);
        if (c) {
          c.hideLastSeen = hideLastSeen;
          if (!publicId) publicId = c.publicId;
        }
      }
    }
    if (!publicId) {
      for (const [pub, uid] of this.publicIdToUid.entries()) {
        if (uid === userUid) {
          publicId = pub;
          break;
        }
      }
    }
    if (!publicId) return;
    const activeRoom = this.activeRoomByUserUid.get(userUid) || null;
    if (hideLastSeen) {
      this.broadcastAll({
        type: 'presence:update',
        userUid: publicId,
        publicId,
        online: false,
        voiceRoomUid: null,
        voiceRoomTitle: null,
        lastSeenAt: null,
      });
    } else {
      this.broadcastAll({
        type: 'presence:update',
        userUid: publicId,
        publicId,
        online: this.isUserOnline(userUid),
        voiceRoomUid: activeRoom?.roomId || null,
        voiceRoomTitle: activeRoom?.roomTitle || null,
        lastSeenAt: new Date().toISOString(),
      });
    }
  }

  public getUserActiveRoom(userUid: string): { roomId: string; roomTitle: string } | null {
    return this.activeRoomByUserUid.get(userUid) ?? null;
  }

  public getRoomParticipants(roomId: string): RoomLiveParticipant[] {
    const map = this.roomRosters.get(roomId);
    return map ? Array.from(map.values()) : [];
  }

  private toPublicParticipant(p: RoomLiveParticipant): RoomLiveParticipant {
    return {
      ...p,
      userUid: p.publicId,
      publicId: p.publicId,
    };
  }

  private getPublicRoomParticipants(roomId: string): RoomLiveParticipant[] {
    return this.getRoomParticipants(roomId).map((p) => this.toPublicParticipant(p));
  }

  public async refreshParticipantSocialState(userUids: string[]) {
    const cleanUids = Array.from(new Set(userUids.map((u) => String(u || '').trim()).filter(Boolean)));
    if (cleanUids.length === 0) return;

    const socialByUid = new Map<
      string,
      {
        relationshipTags: NonNullable<RoomLiveParticipant['relationshipTags']>;
        customTitle: UserCustomTitle | null;
        customTitles: UserCustomTitle[];
        equippedFrameId: string | null;
        accountRole?: string;
        isOfficialAdmin?: boolean;
      }
    >();
    await Promise.all(
      cleanUids.map(async (uid) => {
        const liveView = await getFullUserView(uid, { bypassCache: true }).catch(() => null);
        const activeTags = (liveView?.relationshipTags || []).filter((t) => t.status === 'active');
        socialByUid.set(uid, {
          relationshipTags: activeTags.map((t) => ({
            id: t.id,
            partnerUid: t.partnerUid,
            partnerName: t.partnerName,
            partnerPhotoUrl: t.partnerPhotoUrl ?? null,
            tagType: t.tagType,
            level: t.level,
            charmScore: t.charmScore,
            status: t.status,
            startedAt: t.startedAt ?? null,
            ringNumber: t.tagType === 'lover' ? (liveView?.cpPartner?.ringNumber ?? null) : null,
            ringName: t.tagType === 'lover' ? (liveView?.cpPartner?.ringName ?? null) : null,
          })),
          customTitle: liveView?.customTitle ?? null,
          customTitles: liveView?.customTitles ?? (liveView?.customTitle ? [liveView.customTitle] : []),
          equippedFrameId: liveView?.equippedFrameId ?? null,
          accountRole: liveView?.role,
          isOfficialAdmin: isSuperAdminRole(liveView?.role),
        });
      })
    );

    for (const [roomId, roster] of this.roomRosters.entries()) {
      let changed = false;
      for (const uid of cleanUids) {
        const p = roster.get(uid);
        const social = socialByUid.get(uid);
        if (p && social) {
          p.relationshipTags = social.relationshipTags;
          p.customTitle = social.customTitle;
          p.customTitles = social.customTitles;
          p.equippedFrameId = social.equippedFrameId;
          if (social.accountRole) {
            p.accountRole = social.accountRole;
          }
          p.isOfficialAdmin = Boolean(social.isOfficialAdmin);
          changed = true;
        }
      }
      if (changed) {
        this.broadcastToRoom(roomId, {
          type: 'room:roster-updated',
          roomId,
          participants: this.getPublicRoomParticipants(roomId),
        });
      }
    }
  }

  private async resolveTargetInternalUid(identifier: string): Promise<{ uid: string; publicId: string } | null> {
    const trimmed = String(identifier || '').trim();
    if (!trimmed) return null;
    const mappedUid = this.publicIdToUid.get(trimmed);
    if (mappedUid) {
      return { uid: mappedUid, publicId: trimmed };
    }
    if (this.userSockets.has(trimmed)) {
      const sids = this.userSockets.get(trimmed);
      const firstSid = sids?.values().next().value;
      const client = firstSid ? this.clients.get(firstSid) : undefined;
      if (client) return { uid: client.userUid, publicId: client.publicId };
    }
    const found = await resolveUserByUidOrPublicId(trimmed);
    return found ? { uid: found.uid, publicId: found.publicId } : null;
  }

  public getOfficialRoomsWithLiveAppAdmin(): Set<string> {
    const activeSet = new Set<string>();
    for (const [roomId, roster] of this.roomRosters.entries()) {
      for (const p of roster.values()) {
        if (isAppAdminRole(p.accountRole)) {
          activeSet.add(roomId);
          break;
        }
      }
    }
    return activeSet;
  }

  private clearRoomGraceTimer(roomId: string) {
    const existing = this.roomGraceTimers.get(roomId);
    if (existing) {
      clearTimeout(existing);
      this.roomGraceTimers.delete(roomId);
    }
    this.roomGraceDeadlines.delete(roomId);
  }

  private isRoomHostOrAdminInRoster(
    room: typeof voiceRooms.$inferSelect,
    roster?: Map<string, RoomLiveParticipant>
  ): boolean {
    if (!roster || roster.size === 0) return false;
    if (room.isOfficial) {
      return Array.from(roster.values()).some((p) => isAppAdminRole(p.accountRole));
    }
    if (room.ownerUid && room.ownerUid !== 'system-official' && roster.has(room.ownerUid)) {
      return true;
    }
    const coOwnerUids = getRoomCoOwnerUids(room);
    if (coOwnerUids.some((uid) => Boolean(uid && roster.has(uid)))) return true;
    const adminUids = Array.isArray(room.adminUids) ? room.adminUids : [];
    return adminUids.some((uid) => Boolean(uid && roster.has(uid)));
  }

  private scheduleRoomGraceTimer(roomId: string, broadcastWarning = true) {
    if (this.roomGraceTimers.has(roomId)) return;
    const graceMs = this.reconnectGraceMs;
    const deadline = Date.now() + graceMs;
    this.roomGraceDeadlines.set(roomId, deadline);
    if (broadcastWarning) {
      this.broadcastToRoom(roomId, {
        type: 'room:host-grace',
        roomId,
        graceMs,
        deadline,
      });
    }
    const timer = setTimeout(() => {
      this.roomGraceTimers.delete(roomId);
      this.roomGraceDeadlines.delete(roomId);
      void this.evaluateRoomPresence(roomId, {
        intentionalLeave: false,
        disconnectedWasHost: true,
        graceExpired: true,
      });
    }, graceMs);
    if (typeof timer.unref === 'function') timer.unref();
    this.roomGraceTimers.set(roomId, timer);
  }

  public scheduleInitialRoomGrace(roomId: string) {
    this.clearRoomGraceTimer(roomId);
    const deadline = Date.now() + 15_000;
    this.roomGraceDeadlines.set(roomId, deadline);
    const timer = setTimeout(() => {
      this.roomGraceTimers.delete(roomId);
      this.roomGraceDeadlines.delete(roomId);
      void this.evaluateRoomPresence(roomId, {
        intentionalLeave: false,
        disconnectedWasHost: true,
      });
    }, 15_000);
    if (typeof timer.unref === 'function') timer.unref();
    this.roomGraceTimers.set(roomId, timer);
  }

  public getRoomGraceDeadline(roomId: string): number | null {
    return this.roomGraceDeadlines.get(roomId) ?? null;
  }

  public getRoomsInGracePeriod(): Set<string> {
    const now = Date.now();
    const out = new Set<string>();
    for (const [roomId, deadline] of this.roomGraceDeadlines.entries()) {
      if (deadline > now) out.add(roomId);
    }
    return out;
  }

  public async closeRoom(
    roomId: string,
    reason = DEFAULT_ROOM_CLOSED_REASON
  ): Promise<boolean> {
    if (this.closingRooms.has(roomId)) return false;
    this.closingRooms.add(roomId);
    try {
      this.clearRoomGraceTimer(roomId);

      const [closedRoom] = await db
        .update(voiceRooms)
        .set({
          status: 'closed',
          closedAt: new Date(),
          closedReason: reason,
          updatedAt: new Date(),
        })
        .where(and(eq(voiceRooms.id, roomId), eq(voiceRooms.status, 'active')))
        .returning();

      const fallbackRoom =
        closedRoom ?? (await this.getVoiceRoomCached(roomId)) ?? undefined;
      if (closedRoom) {
        this.setVoiceRoomCache(closedRoom);
      }

      const roster = this.roomRosters.get(roomId);
      if (roster) {
        for (const p of roster.values()) {
          p.seatIndex = null;
          p.isMuted = true;
          p.isSpeaking = false;
          if (p.role === 'speaker') p.role = 'listener';
          this.onSyncVoicePermission?.(roomId, p.userUid, false);
        }
      }
      await db
        .update(roomParticipants)
        .set({ seatIndex: null, isMuted: true, isSpeaking: false, role: 'listener' })
        .where(eq(roomParticipants.roomId, roomId))
        .catch(() => {});

      const statusPayload = {
        type: 'room:status-changed',
        roomId,
        status: 'closed',
        roomTitle: fallbackRoom?.title || 'Voice Room',
        reason: fallbackRoom?.closedReason || reason,
      };
      this.broadcastToRoom(roomId, statusPayload);
      this.broadcastToRoom(roomId, {
        type: 'room:roster-updated',
        roomId,
        participants: this.getPublicRoomParticipants(roomId),
      });

      if (closedRoom) {
        this.broadcastAll({
          type: 'room:list-updated',
          updatedRoomId: roomId,
        });
      }

      return Boolean(closedRoom);
    } finally {
      this.closingRooms.delete(roomId);
    }
  }

  public async evaluateRoomPresence(
    roomId: string,
    opts: { intentionalLeave: boolean; disconnectedWasHost: boolean; graceExpired?: boolean },
    preloadedRoom?: typeof voiceRooms.$inferSelect | null
  ): Promise<void> {
    const graceDeadline = this.roomGraceDeadlines.get(roomId);
    if (graceDeadline && graceDeadline > Date.now() && !opts.graceExpired && !opts.intentionalLeave) {
      return;
    }
    const room = preloadedRoom ?? (await this.getVoiceRoomCached(roomId));
    if (!room || room.status === 'closed') {
      this.clearRoomGraceTimer(roomId);
      return;
    }
    const roster = this.roomRosters.get(roomId);
    if (this.isRoomHostOrAdminInRoster(room, roster)) {
      this.clearRoomGraceTimer(roomId);
      return;
    }
    // Brief WS disconnect of owner/admin should preserve room + speaker seats for 25s grace period
    if (!opts.intentionalLeave && opts.disconnectedWasHost && !opts.graceExpired) {
      this.scheduleRoomGraceTimer(roomId, true);
      return;
    }
    await this.closeRoom(
      roomId,
      room.isOfficial
        ? 'This Official Voice Room is closed until an Official Admin opens it.'
        : DEFAULT_ROOM_CLOSED_REASON
    );
  }

  public async syncRoomAdmins(
    roomId: string,
    nextAdminUids: string[],
    publicAdminUids: string[]
  ): Promise<void> {
    this.invalidateVoiceRoomCache(roomId);
    const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
    if (room) this.setVoiceRoomCache(room);
    if (!room || room.status === 'closed') return;

    const coOwnerUids = getRoomCoOwnerUids(room);
    const memberUids = getRoomPermanentMemberUids(room);
    const roster = this.roomRosters.get(roomId);
    if (roster) {
      for (const participant of roster.values()) {
        if (participant.userUid === room.ownerUid) {
          participant.role = 'owner';
          participant.roomRole = 'owner';
          continue;
        }
        const isCoOwner = coOwnerUids.includes(participant.userUid);
        const isNowAdmin = nextAdminUids.includes(participant.userUid);
        const isMember = memberUids.includes(participant.userUid);
        participant.roomRole = isCoOwner ? 'co_owner' : isNowAdmin ? 'admin' : isMember ? 'member' : 'visitor';
        const nextRole: RoomLiveParticipant['role'] = isCoOwner
          ? 'co_owner'
          : isNowAdmin
            ? 'admin'
            : participant.seatIndex !== null
              ? 'speaker'
              : 'listener';
        if (participant.role !== nextRole) {
          participant.role = nextRole;
          await db
            .update(roomParticipants)
            .set({ role: nextRole, lastActiveAt: new Date() })
            .where(and(eq(roomParticipants.roomId, roomId), eq(roomParticipants.userUid, participant.userUid)))
            .catch(() => {});
        }
      }

      this.broadcastToRoom(roomId, {
        type: 'room:roster-updated',
        roomId,
        participants: this.getPublicRoomParticipants(roomId),
      });
    }

    this.broadcastToRoom(roomId, {
      type: 'room:admins-updated',
      roomId,
      adminUids: publicAdminUids,
    });

    await this.evaluateRoomPresence(roomId, {
      intentionalLeave: true,
      disconnectedWasHost: true,
    });
  }

  public async syncRoomCoOwners(
    roomId: string,
    nextCoOwnerUids: string[],
    publicCoOwnerUids: string[],
    publicAdminUids?: string[]
  ): Promise<void> {
    this.invalidateVoiceRoomCache(roomId);
    const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
    if (room) this.setVoiceRoomCache(room);
    if (!room) return;

    const adminUids = Array.isArray(room.adminUids) ? room.adminUids.map(String) : [];
    const memberUids = getRoomPermanentMemberUids(room);
    const roster = this.roomRosters.get(roomId);
    if (roster) {
      for (const participant of roster.values()) {
        if (participant.userUid === room.ownerUid) {
          participant.role = 'owner';
          participant.roomRole = 'owner';
          continue;
        }
        const isCoOwner = nextCoOwnerUids.includes(participant.userUid);
        const isAdmin = adminUids.includes(participant.userUid);
        const isMember = memberUids.includes(participant.userUid);
        participant.roomRole = isCoOwner ? 'co_owner' : isAdmin ? 'admin' : isMember ? 'member' : 'visitor';
        const nextRole: RoomLiveParticipant['role'] = isCoOwner
          ? 'co_owner'
          : isAdmin
            ? 'admin'
            : participant.seatIndex !== null
              ? 'speaker'
              : 'listener';
        if (participant.role !== nextRole) {
          participant.role = nextRole;
          await db
            .update(roomParticipants)
            .set({ role: nextRole, lastActiveAt: new Date() })
            .where(and(eq(roomParticipants.roomId, roomId), eq(roomParticipants.userUid, participant.userUid)))
            .catch(() => {});
        }
      }

      this.broadcastToRoom(roomId, {
        type: 'room:roster-updated',
        roomId,
        participants: this.getPublicRoomParticipants(roomId),
      });
    }

    this.broadcastToRoom(roomId, {
      type: 'room:roles-updated',
      roomId,
      coOwnerUids: publicCoOwnerUids,
      ...(publicAdminUids ? { adminUids: publicAdminUids } : {}),
    });

    if (room.status !== 'closed') {
      await this.evaluateRoomPresence(roomId, {
        intentionalLeave: true,
        disconnectedWasHost: true,
      });
    }
  }

  public syncRoomMembers(roomId: string, publicMemberUids: string[]): void {
    this.invalidateVoiceRoomCache(roomId);
    this.broadcastToRoom(roomId, {
      type: 'room:members-updated',
      roomId,
      memberUids: publicMemberUids,
    });
  }

  public async forceUserLeaveRoom(
    roomId: string,
    userUid: string,
    opts: { intentional?: boolean } = {}
  ): Promise<void> {
    const intentional = opts.intentional ?? true;
    let publicId = userUid;
    const sids = this.userSockets.get(userUid);
    if (sids) {
      for (const sid of sids) {
        const c = this.clients.get(sid);
        if (c && c.roomId === roomId) {
          this.detachSocketFromRoom(c, roomId);
          publicId = c.publicId;
        }
      }
    }

    this.clearPendingSeatGrace(roomId, userUid);
    const roster = this.roomRosters.get(roomId);
    const wasInRoster = Boolean(roster?.has(userUid));
    if (roster) {
      roster.delete(userUid);
      if (roster.size === 0) this.roomRosters.delete(roomId);
    }
    this.clearSeatInvitesForUserInRoom(roomId, userUid);
    if (this.activeRoomByUserUid.get(userUid)?.roomId === roomId) {
      this.activeRoomByUserUid.delete(userUid);
      if (!this.hiddenPresenceUids.has(userUid)) {
        this.broadcastAll({
          type: 'presence:update',
          userUid: publicId,
          publicId,
          online: this.isUserOnline(userUid),
          voiceRoomUid: null,
          voiceRoomTitle: null,
          lastSeenAt: new Date().toISOString(),
        });
      }
    }

    await db
      .delete(roomParticipants)
      .where(and(eq(roomParticipants.roomId, roomId), eq(roomParticipants.userUid, userUid)))
      .catch(() => {});

    const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
    if (this.removeUserMicRequest(roomId, userUid)) {
      const cfg =
        room?.roomSettings && typeof room.roomSettings === 'object'
          ? (room.roomSettings as Record<string, unknown>)
          : {};
      this.broadcastToRoom(roomId, {
        type: 'room:mic-requests-updated',
        roomId,
        micRequestMode: Boolean(cfg.micRequestMode),
        micRequests: this.getPublicMicRequests(roomId),
      });
    }

    if (wasInRoster) {
      this.broadcastToRoom(roomId, {
        type: 'room:participant-left',
        roomId,
        userUid: publicId,
        participants: this.getPublicRoomParticipants(roomId),
      });
    }
    const leftUserView = room?.isOfficial ? await getFullUserView(userUid).catch(() => null) : null;
    const disconnectedWasHost = Boolean(
      room &&
        (room.isOfficial
          ? isAppAdminRole(leftUserView?.role)
          : room.ownerUid === userUid ||
            (Array.isArray(room.adminUids) && room.adminUids.includes(userUid)))
    );

    await this.evaluateRoomPresence(roomId, {
      intentionalLeave: intentional,
      disconnectedWasHost,
    });
    void recordUserRecentRoomExit(userUid, roomId).catch(() => {});
    this.broadcastAll({ type: 'room:list-updated', updatedRoomId: roomId });
  }

  public async kickUserFromRoom(params: {
    roomId: string;
    targetUid: string;
    kind: '15m' | 'permanent';
    expiresAt: string | null;
    reason?: string | null;
  }): Promise<void> {
    const { roomId, targetUid, kind, expiresAt, reason } = params;
    await this.withRoomLock(roomId, async () => {
      const roster = this.roomRosters.get(roomId);
      const target = roster?.get(targetUid);
      const targetPublicId = target?.publicId || targetUid;
      if (target) {
        target.seatIndex = null;
        target.isSpeaking = false;
        roster?.delete(targetUid);
        if (roster && roster.size === 0) {
          this.roomRosters.delete(roomId);
        }
      }
      this.clearPendingSeatGrace(roomId, targetUid);
      this.clearSeatInvitesForUserInRoom(roomId, targetUid);
      const targetSocketIds = this.userSockets.get(targetUid);
      if (targetSocketIds) {
        for (const sid of targetSocketIds) {
          const c = this.clients.get(sid);
          if (c && c.roomId === roomId) {
            this.detachSocketFromRoom(c, roomId);
          }
        }
      }
      if (this.activeRoomByUserUid.get(targetUid)?.roomId === roomId) {
        this.activeRoomByUserUid.delete(targetUid);
        if (!this.hiddenPresenceUids.has(targetUid)) {
          this.broadcastAll({
            type: 'presence:update',
            userUid: targetPublicId,
            publicId: targetPublicId,
            online: this.isUserOnline(targetUid),
            voiceRoomUid: null,
            voiceRoomTitle: null,
            lastSeenAt: new Date().toISOString(),
          });
        }
      }
      await db
        .delete(roomParticipants)
        .where(and(eq(roomParticipants.roomId, roomId), eq(roomParticipants.userUid, targetUid)))
        .catch(() => {});
      this.removeUserMicRequest(roomId, targetUid);
      this.onSyncVoicePermission?.(roomId, targetUid, false);
      this.onRemoveVoiceParticipant?.(roomId, targetUid);
      this.invalidateVoiceRoomCache(roomId);
      this.sendToUser(targetUid, {
        type: 'room:kicked',
        roomId,
        kind,
        expiresAt,
        reason: reason || null,
      });
      if (target) {
        this.broadcastToRoom(roomId, {
          type: 'room:participant-left',
          roomId,
          userUid: targetPublicId,
          participants: this.getPublicRoomParticipants(roomId),
        });
      }
      this.broadcastAll({ type: 'room:list-updated', updatedRoomId: roomId });
    });
  }

  public async forceCloseNonOfficialRooms(roomIds: string[]): Promise<void> {
    const cleanIds = Array.from(new Set(roomIds.map((id) => String(id || '').trim()).filter(Boolean)));
    for (const roomId of cleanIds) {
      this.clearRoomGraceTimer(roomId);
      this.invalidateVoiceRoomCache(roomId);
      const roster = this.roomRosters.get(roomId);
      if (roster) {
        for (const p of roster.values()) {
          if (this.activeRoomByUserUid.get(p.userUid)?.roomId === roomId) {
            this.activeRoomByUserUid.delete(p.userUid);
            if (!this.hiddenPresenceUids.has(p.userUid)) {
              this.broadcastAll({
                type: 'presence:update',
                userUid: p.publicId,
                publicId: p.publicId,
                online: this.isUserOnline(p.userUid),
                voiceRoomUid: null,
                voiceRoomTitle: null,
                lastSeenAt: new Date().toISOString(),
              });
            }
          }
          this.clearPendingSeatGrace(roomId, p.userUid);
          this.clearSeatInvitesForUserInRoom(roomId, p.userUid);
        }
        this.roomRosters.delete(roomId);
      }
      const sids = this.roomSockets.get(roomId);
      if (sids) {
        for (const sid of Array.from(sids)) {
          const c = this.clients.get(sid);
          if (c && c.roomId === roomId) {
            this.sendToSocket(c.ws, {
              type: 'room:deleted',
              roomId,
              reason: 'This non-official room was removed by administration.',
            });
            this.detachSocketFromRoom(c, roomId);
          }
        }
        this.roomSockets.delete(roomId);
      }
      this.micRequestsByRoom.delete(roomId);
    }
    this.broadcastAll({ type: 'room:list-updated', removedRoomIds: cleanIds });
  }

  private clearSeatInvitesForUserInRoom(roomId: string, userUid: string) {
    for (const [inviteId, inv] of this.pendingSeatInvites.entries()) {
      if (inv.roomId === roomId && (inv.targetUid === userUid || inv.inviterUid === userUid)) {
        clearTimeout(inv.timer);
        this.pendingSeatInvites.delete(inviteId);
      }
    }
  }

  public getMetricsSnapshot() {
    let liveRoomParticipants = 0;
    for (const roster of this.roomRosters.values()) {
      liveRoomParticipants += roster.size;
    }
    return {
      concurrentConnections: this.clients.size,
      authenticatedUsers: this.userSockets.size,
      activeVoiceRooms: this.roomRosters.size,
      liveRoomParticipants,
      activeGameMatches: this.gameEngine.getActiveMatchCount(),
    };
  }

  public getRoomOccupancySummary(): Array<{ roomId: string; participants: number }> {
    const out: Array<{ roomId: string; participants: number }> = [];
    for (const [roomId, roster] of this.roomRosters.entries()) {
      if (roster.size > 0) {
        out.push({ roomId, participants: roster.size });
      }
    }
    return out;
  }

  public hasActiveGameInRoom(
    roomId: string,
    room?: Pick<typeof voiceRooms.$inferSelect, 'status' | 'roomSettings'> | null
  ): boolean {
    if (room && room.status === 'closed') return false;
    const pk = this.roomPkStates.get(roomId);
    if (pk?.active && pk.running) return true;
    const roster = this.roomRosters.get(roomId);
    if (!roster || roster.size === 0) return false;
    const cfg =
      room?.roomSettings && typeof room.roomSettings === 'object'
        ? (room.roomSettings as Record<string, unknown>)
        : {};
    if (cfg.roomMode === 'PK' || cfg.roomMode === 'Game' || cfg.roomTag === 'Game') {
      return true;
    }
    for (const participant of roster.values()) {
      const m = this.gameEngine.getMatchByUser(participant.userUid);
      if (m && (m.status === 'playing' || m.status === 'waiting')) return true;
    }
    return false;
  }

  public shutdown() {
    clearInterval(this.heartbeatInterval);
    this.unsubscribeRedisBus?.();
    this.unsubscribeRedisBus = null;
    for (const timer of this.roomPkTimers.values()) {
      clearTimeout(timer);
    }
    this.roomPkTimers.clear();
    for (const timer of this.roomGraceTimers.values()) {
      clearTimeout(timer);
    }
    this.roomGraceTimers.clear();
    this.roomGraceDeadlines.clear();
    for (const entry of this.pendingSeatGrace.values()) {
      clearTimeout(entry.timer);
    }
    this.pendingSeatGrace.clear();
    for (const inv of this.pendingSeatInvites.values()) {
      clearTimeout(inv.timer);
    }
    this.pendingSeatInvites.clear();
    this.wss.close();
  }

  private async handleDisconnect(client: ConnectedClient) {
    this.clients.delete(client.socketId);
    if (client.roomId) {
      const departingRoomId = client.roomId;
      this.detachSocketFromRoom(client, departingRoomId);
      client.roomId = departingRoomId;
    }
    const set = this.userSockets.get(client.userUid);
    if (set) {
      set.delete(client.socketId);
      if (set.size === 0) {
        this.userSockets.delete(client.userUid);
        this.publicIdToUid.delete(client.publicId);
        const lastSeenAt = new Date().toISOString();
        void touchUserLastSeen(client.userUid);
        if (!this.hiddenPresenceUids.has(client.userUid)) {
          this.broadcastAll({
            type: 'presence:update',
            userUid: client.publicId,
            publicId: client.publicId,
            online: false,
            lastSeenAt,
          });
        }
      }
    }

    if (client.roomId) {
      await this.leaveRoom(client, { intentional: false });
    }

    const activeMatch = this.gameEngine.markDisconnected(client.userUid);
    if (activeMatch) {
      if (!this.isUserOnline(client.userUid)) {
        const peerMap = this.gameVoicePeers.get(activeMatch.id);
        if (peerMap?.has(client.userUid)) {
          peerMap.delete(client.userUid);
          const peers = Array.from(peerMap.values());
          for (const p of activeMatch.players) {
            this.sendToUser(p.uid, { type: 'game:voice-peers', matchId: activeMatch.id, peers });
          }
          if (peerMap.size === 0) this.gameVoicePeers.delete(activeMatch.id);
        }
      }
      this.broadcastMatchSync(activeMatch.id);
    }
  }

  private async leaveRoom(
    client: ConnectedClient,
    opts: { intentional: boolean } = { intentional: true }
  ) {
    const roomId = client.roomId;
    if (!roomId) return;
    this.detachSocketFromRoom(client, roomId);

    // Only remove from room roster if user has no other open socket in the same room
    const userSids = this.userSockets.get(client.userUid);
    let hasOtherSocketInRoom = false;
    if (userSids) {
      for (const sid of userSids) {
        const c = this.clients.get(sid);
        if (c && c.roomId === roomId) {
          hasOtherSocketInRoom = true;
          break;
        }
      }
    }
    if (hasOtherSocketInRoom) return;

    const finalizeRoomDeparture = async (
      targetRoomId: string,
      targetUserUid: string,
      targetPublicId: string,
      targetRole: ConnectedClient['role'],
      intentionalLeave: boolean
    ) => {
      await this.withRoomLock(targetRoomId, async () => {
        // Re-verify user did not reconnect into this room while waiting
        if (!intentionalLeave) {
          const liveSids = this.userSockets.get(targetUserUid);
          if (liveSids) {
            for (const sid of liveSids) {
              const c = this.clients.get(sid);
              if (c && c.roomId === targetRoomId) {
                return;
              }
            }
          }
        }

        const roster = this.roomRosters.get(targetRoomId);
        const removedParticipant = roster?.get(targetUserUid);
        this.clearPendingSeatGrace(targetRoomId, targetUserUid);
        this.roomEntrySessions.delete(`${targetRoomId}:${targetUserUid}`);

        if (roster) {
          roster.delete(targetUserUid);
          if (roster.size === 0) this.roomRosters.delete(targetRoomId);
        }
        this.clearSeatInvitesForUserInRoom(targetRoomId, targetUserUid);
        if (this.activeRoomByUserUid.get(targetUserUid)?.roomId === targetRoomId) {
          this.activeRoomByUserUid.delete(targetUserUid);
          if (!this.hiddenPresenceUids.has(targetUserUid)) {
            this.broadcastAll({
              type: 'presence:update',
              userUid: targetPublicId,
              publicId: targetPublicId,
              online: this.isUserOnline(targetUserUid),
              voiceRoomUid: null,
              voiceRoomTitle: null,
              lastSeenAt: new Date().toISOString(),
            });
          }
        }

        const roomForLeave = await this.getVoiceRoomCached(targetRoomId).catch(() => null);
        const ownerGraceDeadline = this.roomGraceDeadlines.get(targetRoomId);
        const ownerPresentAfterLeave = Boolean(
          roomForLeave &&
            (roster?.has(roomForLeave.ownerUid) ||
              (!intentionalLeave &&
                targetUserUid === roomForLeave.ownerUid &&
                ownerGraceDeadline &&
                ownerGraceDeadline > Date.now()))
        );
        this.broadcastToRoom(targetRoomId, {
          type: 'room:participant-left',
          roomId: targetRoomId,
          userUid: targetPublicId,
          ownerPresent: ownerPresentAfterLeave,
          participants: this.getPublicRoomParticipants(targetRoomId),
        });

        // Stop Room Chest participation timer immediately on leave/disconnect & clear relationship seat
        void heartbeatUserRoomChest({
          userUid: targetUserUid,
          roomId: targetRoomId,
          isLeaving: true,
        }).catch(() => {});
        if (clearUserFromRelationshipSeats(targetRoomId, targetUserUid)) {
          this.broadcastToRoom(targetRoomId, {
            type: 'room:rel-adv-updated',
            roomId: targetRoomId,
          });
        }

        await db
          .delete(roomParticipants)
          .where(and(eq(roomParticipants.roomId, targetRoomId), eq(roomParticipants.userUid, targetUserUid)))
          .catch(() => {});
        this.onSyncVoicePermission?.(targetRoomId, targetUserUid, false);

        const room = await this.getVoiceRoomCached(targetRoomId);
        if (this.removeUserMicRequest(targetRoomId, targetUserUid)) {
          const cfg =
            room?.roomSettings && typeof room.roomSettings === 'object'
              ? (room.roomSettings as Record<string, unknown>)
              : {};
          this.broadcastToRoom(targetRoomId, {
            type: 'room:mic-requests-updated',
            roomId: targetRoomId,
            micRequestMode: Boolean(cfg.micRequestMode),
            micRequests: this.getPublicMicRequests(targetRoomId),
          });
        }
        const disconnectedWasHost = Boolean(
          removedParticipant &&
            (removedParticipant.role === 'owner' ||
              removedParticipant.role === 'admin' ||
              (room &&
                (room.isOfficial
                  ? isAppAdminRole(targetRole)
                  : room.ownerUid === targetUserUid ||
                    (Array.isArray(room.adminUids) && room.adminUids.includes(targetUserUid)))))
        );

        await this.evaluateRoomPresence(
          targetRoomId,
          {
            intentionalLeave,
            disconnectedWasHost,
          },
          room
        );
        // When the Owner leaves a non-official room and an authorized Admin/Co-Owner remains online,
        // keep the room active and inform listeners that mic usage remains open under Admin presence.
        if (room && !room.isOfficial && room.ownerUid === targetUserUid) {
          const remainingRoster = this.roomRosters.get(targetRoomId);
          if (remainingRoster && remainingRoster.size > 0 && this.isRoomHostOrAdminInRoster(room, remainingRoster)) {
            this.broadcastToRoom(targetRoomId, {
              type: 'room:chat',
              roomId: targetRoomId,
              message: {
                id: `owner-exit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                senderUid: 'system',
                senderName: 'System',
                body: 'The owner has exited the room, admin is online and you can use mic.',
                kind: 'system',
                createdAt: new Date().toISOString(),
              },
            });
          }
        }
        void recordUserRecentRoomExit(targetUserUid, targetRoomId).catch(() => {});
        this.broadcastAll({ type: 'room:list-updated', updatedRoomId: targetRoomId });
      });
    };

    // On unintentional disconnect while seated, hold seat in-place during the 20s reconnect grace window
    if (!opts.intentional) {
      let heldInGrace = false;
      await this.withRoomLock(roomId, async () => {
        const roster = this.roomRosters.get(roomId);
        const seatedParticipant = roster?.get(client.userUid);
        if (
          seatedParticipant &&
          seatedParticipant.seatIndex !== null &&
          seatedParticipant.seatIndex >= 0
        ) {
          const savedSeat = seatedParticipant.seatIndex;
          const savedMuted = seatedParticipant.isMuted;
          seatedParticipant.isSpeaking = false;
          seatedParticipant.isMuted = true;
          this.savePendingSeatGrace(roomId, client.userUid, savedSeat, savedMuted, () => {
            void finalizeRoomDeparture(roomId, client.userUid, client.publicId, client.role, false);
          });
          this.broadcastToRoom(roomId, {
            type: 'room:roster-updated',
            roomId,
            participants: this.getPublicRoomParticipants(roomId),
          });
          heldInGrace = true;
        }
      });
      if (heldInGrace) return;
    }

    await finalizeRoomDeparture(roomId, client.userUid, client.publicId, client.role, opts.intentional);
  }

  private broadcastMatchSync(matchId: string) {
    const match = this.gameEngine.getMatch(matchId);
    if (!match) return;
    for (const p of match.players) {
      this.sendToUser(p.uid, {
        type: 'game:sync',
        match: this.gameEngine.sanitizeMatchForPlayer(match, p.uid),
      });
    }
  }

  private async handleMessage(client: ConnectedClient, raw: string) {
    const msg = JSON.parse(raw) as Record<string, unknown>;
    const type = String(msg.type || '');

    // ------------------------------------------------------------------
    // 1. VOICE ROOMS + WEBRTC SIGNALING
    // ------------------------------------------------------------------
    if (type === 'room:join') {
      const requestedRoomId = String(msg.roomId || '').trim();
      if (!requestedRoomId) throw new Error('Missing roomId.');
      await ensureVoiceRoomsHaveOwners().catch(() => {});

      const room = await this.getVoiceRoomCached(requestedRoomId);
      if (!room) throw new Error('Voice room not found.');

      const roomId = room.id;
      const isAppAdmin = isAppAdminRole(client.role);
      const isOwner = room.ownerUid === client.userUid;
      const isCoOwner = !room.isOfficial && getRoomCoOwnerUids(room).includes(client.userUid);
      const isRoomAdmin = room.isOfficial
        ? isAppAdmin
        : Array.isArray(room.adminUids) && room.adminUids.includes(client.userUid);

      const canEnterWhenClosed = room.isOfficial
        ? isAppAdmin
        : isOwner || isCoOwner || isRoomAdmin || isAppAdmin;

      if (room.status === 'closed' && !canEnterWhenClosed) {
        throw new Error(
          room.closedReason ||
            'This Voice Room is closed. Only the Room Owner, Co-Owner, or an authorized Admin can open it.'
        );
      }

      let activeRoomRow = room;
      if (room.status === 'closed' && canEnterWhenClosed) {
        const [reopenedRow] = await db
          .update(voiceRooms)
          .set({
            status: 'active',
            closedAt: null,
            closedReason: null,
            updatedAt: new Date(),
          })
          .where(eq(voiceRooms.id, roomId))
          .returning();
        if (reopenedRow) {
          activeRoomRow = reopenedRow;
          this.setVoiceRoomCache(reopenedRow);
          this.onRoomsMutated?.();
          this.broadcastToRoom(roomId, {
            type: 'room:status-changed',
            roomId,
            status: 'active',
            reason: null,
          });
          this.broadcastAll({ type: 'room:list-updated', updatedRoomId: roomId });
        }
      }

      if (canEnterWhenClosed) {
        this.clearRoomGraceTimer(roomId);
      }

      const effectiveRoomStatus = activeRoomRow.status === 'closed' ? 'closed' : 'active';
      const effectiveClosedReason = activeRoomRow.status === 'closed' ? activeRoomRow.closedReason : null;

      const activeKick = findActiveRoomKickForUser(
        room,
        client.userUid,
        client.publicId,
        client.role
      );
      if (activeKick) {
        if (activeKick.kind === '15m' && activeKick.expiresAt) {
          const remainingMins = Math.max(
            1,
            Math.ceil((Date.parse(activeKick.expiresAt) - Date.now()) / 60_000)
          );
          throw new Error(
            `You were kicked from this room for 15 minutes. Please try again in ${remainingMins} minute${remainingMins === 1 ? '' : 's'}.`
          );
        }
        throw new Error('You have been permanently kicked from this room and cannot enter.');
      }

      const roomCfg =
        room.roomSettings && typeof room.roomSettings === 'object'
          ? (room.roomSettings as Record<string, unknown>)
          : {};
      const blockedList = Array.isArray(roomCfg.blockedUids)
        ? roomCfg.blockedUids.map((u) => String(u).trim())
        : [];
      const isRoomOwnerOrAppAdmin =
        room.ownerUid === client.userUid || isAppAdminRole(client.role);
      if (
        !isRoomOwnerOrAppAdmin &&
        (blockedList.includes(client.publicId) || blockedList.includes(client.userUid))
      ) {
        throw new Error('You are on this room\'s blocklist and cannot enter.');
      }

      if (client.roomId && client.roomId !== roomId) {
        await this.leaveRoom(client, { intentional: true });
      }

      const lockedSeatsList = Array.isArray(room.lockedSeats)
        ? room.lockedSeats.map(Number).filter((n) => Number.isInteger(n) && n > 0)
        : [];

      const joinOutcome = await this.withRoomLock(roomId, async () => {
        const limits = getVoiceCapacityLimits();
        const existingRoster = this.roomRosters.get(roomId);
        const alreadyInRoom = Boolean(existingRoster?.has(client.userUid));
        if (!alreadyInRoom) {
          let activeRoomCount = 0;
          let totalVoiceParticipants = 0;
          for (const r of this.roomRosters.values()) {
            if (r.size > 0) {
              activeRoomCount += 1;
              totalVoiceParticipants += r.size;
            }
          }
          const isOpeningNewActiveRoom = !existingRoster || existingRoster.size === 0;
          if (isOpeningNewActiveRoom && activeRoomCount >= limits.maxActiveRooms) {
            throw new Error(
              `VOICE_CAPACITY_REACHED: Maximum ${limits.maxActiveRooms} simultaneous active voice rooms reached. Please try again shortly.`
            );
          }
          if (existingRoster && existingRoster.size >= limits.maxParticipantsPerRoom) {
            throw new Error(
              `ROOM_FULL: This voice room has reached its maximum capacity of ${limits.maxParticipantsPerRoom} participants.`
            );
          }
          if (totalVoiceParticipants >= limits.maxTotalParticipants) {
            throw new Error(
              `VOICE_CAPACITY_REACHED: Voice platform capacity of ${limits.maxTotalParticipants} simultaneous participants reached.`
            );
          }
        }

        this.attachSocketToRoom(client, roomId);
        this.activeRoomByUserUid.set(client.userUid, { roomId, roomTitle: room.title });

        if (!this.roomRosters.has(roomId)) this.roomRosters.set(roomId, new Map());
        const roster = this.roomRosters.get(roomId)!;
        const existingSameUser = roster.get(client.userUid);

        const liveUser = await getFullUserView(client.userUid);
        const activeBans = liveUser?.activeBans ?? [];
        const userTags = (liveUser?.relationshipTags ?? []).filter((t) => t.status === 'active');
        client.bansCache = { bans: activeBans, expiresAt: Date.now() + 15_000 };
        const effectiveAccountRole = liveUser?.role || client.role;
        client.role = effectiveAccountRole;
        const isAppAdminLive = isAppAdminRole(effectiveAccountRole);
        const effectiveSeatCapacity = getEffectiveRoomSeatCapacity(room);
        const isCoOwnerLive = !room.isOfficial && getRoomCoOwnerUids(room).includes(client.userUid);
        const isAdminLive = room.isOfficial
          ? isAppAdminLive
          : Array.isArray(room.adminUids) && room.adminUids.includes(client.userUid);
        const roomRole = this.resolveRoomRole(room, client.userUid, effectiveAccountRole);
        const isMicBanned = activeBans.some((b) => b.banType === 'mic' || b.banType === 'complete');
        const isSeatBanned = activeBans.some((b) => b.banType === 'seat' || b.banType === 'complete');
        let role: RoomLiveParticipant['role'] = isOwner
          ? 'owner'
          : isCoOwnerLive
            ? 'co_owner'
            : isAdminLive
              ? 'admin'
              : 'listener';
        let initialSeat: number | null =
          isOwner && !isSeatBanned && effectiveRoomStatus === 'active' ? 0 : null;
        let restoredMute: boolean | null = null;

        // Restore seat seamlessly if this user already holds a seat or had a transient reconnect within 20s
        const graceKey = `${roomId}:${client.userUid}`;
        const graceSeat = this.pendingSeatGrace.get(graceKey);
        this.clearPendingSeatGrace(roomId, client.userUid);

        if (
          !isOwner &&
          !isSeatBanned &&
          effectiveRoomStatus === 'active'
        ) {
          const candidateSeat =
            existingSameUser?.seatIndex !== null && existingSameUser?.seatIndex !== undefined
              ? existingSameUser.seatIndex
              : graceSeat && graceSeat.expiresAt > Date.now()
                ? graceSeat.seatIndex
                : null;
          if (
            candidateSeat !== null &&
            candidateSeat > 0 &&
            candidateSeat < effectiveSeatCapacity &&
            !lockedSeatsList.includes(candidateSeat)
          ) {
            const clash = Array.from(roster.values()).find(
              (p) => p.seatIndex === candidateSeat && p.userUid !== client.userUid
            );
            if (!clash) {
              initialSeat = candidateSeat;
              if (role === 'listener') role = 'speaker';
              if (typeof msg.isMuted === 'boolean') restoredMute = Boolean(msg.isMuted);
              else if (graceSeat && graceSeat.expiresAt > Date.now()) restoredMute = graceSeat.isMuted;
              else if (existingSameUser) restoredMute = existingSameUser.isMuted;
            }
          }
        } else if (isOwner) {
          if (typeof msg.isMuted === 'boolean') restoredMute = Boolean(msg.isMuted);
          else if (graceSeat && graceSeat.expiresAt > Date.now()) restoredMute = graceSeat.isMuted;
          else if (existingSameUser) restoredMute = existingSameUser.isMuted;
          else restoredMute = false;
        }

        const participant: RoomLiveParticipant = {
          userUid: client.userUid,
          publicId: client.publicId,
          name: liveUser?.name || client.name,
          photoUrl: liveUser?.photoUrl ?? client.photoUrl,
          equippedFrameId: liveUser?.equippedFrameId ?? null,
          vipLevel: liveUser?.vipLevel ?? client.vipLevel,
          charmPoints: Number(liveUser?.charmPoints ?? 0),
          charmLevel: Number(liveUser?.charmLevel ?? 0),
          accountRole: effectiveAccountRole,
          isOfficialAdmin: isAppAdminLive,
          seatIndex: initialSeat,
          role,
          roomRole,
          isMuted:
            isMicBanned ||
            effectiveRoomStatus === 'closed' ||
            (restoredMute ?? (typeof msg.isMuted === 'boolean' ? Boolean(msg.isMuted) : true)),
          isSpeaking: false,
          isLifted: existingSameUser?.isLifted ?? false,
          liftedAt: existingSameUser?.liftedAt ?? null,
          customTitle: liveUser?.customTitle ?? null,
          customTitles: liveUser?.customTitles ?? (liveUser?.customTitle ? [liveUser.customTitle] : []),
          relationshipTags: userTags.map((t) => ({
            id: t.id,
            partnerUid: t.partnerUid,
            partnerName: t.partnerName,
            partnerPhotoUrl: t.partnerPhotoUrl ?? null,
            tagType: t.tagType,
            level: t.level,
            charmScore: t.charmScore,
            status: t.status,
            startedAt: t.startedAt ?? null,
            ringNumber: t.tagType === 'lover' ? (liveUser?.cpPartner?.ringNumber ?? null) : null,
            ringName: t.tagType === 'lover' ? (liveUser?.cpPartner?.ringName ?? null) : null,
          })),
        };
        roster.set(client.userUid, participant);

        const [_, giftCountsByGiftId] = await Promise.all([
          db
            .insert(roomParticipants)
            .values({
              roomId,
              userUid: client.userUid,
              displayName: client.name,
              seatIndex: initialSeat,
              role,
              isMuted: participant.isMuted,
              isSpeaking: false,
            })
            .onConflictDoUpdate({
              target: [roomParticipants.roomId, roomParticipants.userUid],
              set: { seatIndex: initialSeat, role, isMuted: participant.isMuted, lastActiveAt: new Date() },
            }),
          getRoomGiftPurchaseCounts(roomId).catch(() => ({} as Record<string, number>)),
        ]);

        const sessionKey = `${roomId}:${client.userUid}`;
        const rawClientSessionId =
          typeof msg.roomSessionId === 'string' && msg.roomSessionId.trim()
            ? msg.roomSessionId.trim().slice(0, 80)
            : '';
        const prevSession = this.roomEntrySessions.get(sessionKey);
        const isSameSession = Boolean(rawClientSessionId && prevSession && prevSession.sessionId === rawClientSessionId);
        const isRecentReconnect =
          alreadyInRoom ||
          isSameSession ||
          Boolean(graceSeat && graceSeat.expiresAt > Date.now());
        let entryEventId = prevSession?.entryEventId || '';
        if (!isRecentReconnect || !prevSession) {
          const nextSessionId =
            rawClientSessionId || `rs-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
          entryEventId = `ent-${roomId}-${client.publicId}-${crypto.randomBytes(4).toString('hex')}`;
          this.roomEntrySessions.set(sessionKey, {
            sessionId: nextSessionId,
            entryEventId,
            announcedAt: Date.now(),
          });
        }
        const ownerPresentNow = Boolean(roster.has(room.ownerUid));
        return {
          participant,
          giftCountsByGiftId,
          publicRoster: this.getPublicRoomParticipants(roomId),
          isReconnect: isRecentReconnect,
          entryEventId,
          ownerPresentNow,
        };
      });

      const {
        participant,
        giftCountsByGiftId,
        publicRoster,
        isReconnect,
        entryEventId,
        ownerPresentNow,
      } = joinOutcome;
      const isJoinMicBanned = (client.bansCache?.bans || []).some(
        (b) => b.banType === 'mic' || b.banType === 'complete'
      );
      // Strict seated-only LiveKit publish permission: only seated, non-banned participants can publish audio
      this.onSyncVoicePermission?.(
        roomId,
        client.userUid,
        !isJoinMicBanned && participant.seatIndex !== null
      );

      if (!isReconnect) {
        void recordUserJoinedRoom(client.userUid, roomId).catch(() => {});
        void awardUserXpAtomic(client.userUid, 5).catch(() => {});
        void recordTaskActionProgress(client.userUid, 'voice_time', 1).catch(() => {});
        void awardVoiceRoomPtsAtomic({
          roomId,
          userUid: client.userUid,
          eventType: 'join',
          vipLevel: participant.vipLevel,
        })
          .then((ptsRes) => {
            if (ptsRes.awardedPts > 0) {
              this.broadcastToRoom(roomId, {
                type: 'room:pts-updated',
                roomId,
                userUid: client.publicId,
                awardedPts: ptsRes.awardedPts,
                totalUserPts: ptsRes.totalUserPts,
                roomTotalPts: ptsRes.roomTotalPts,
                eventType: 'join',
              });
            }
          })
          .catch(() => {});
      }

      this.sendToSocket(client.ws, {
        type: 'room:joined',
        roomId,
        serverNow: new Date().toISOString(),
        roomStatus: effectiveRoomStatus,
        closedReason: effectiveClosedReason || null,
        lockedSeats: lockedSeatsList,
        mutedSeats: this.getRoomMutedSeats(activeRoomRow),
        participants: publicRoster,
        ownerPresent: ownerPresentNow,
        isReconnect,
        entryEventId,
        messages: [],
        giftCountsByGiftId,
        roomMusic: roomCfg.roomMusic || null,
        videoState: roomCfg.videoState || null,
        micRequestMode: Boolean(roomCfg.micRequestMode),
        micRequests: this.getPublicMicRequests(roomId),
        pkState: this.getPublicPkState(roomId),
      });

      this.broadcastToRoom(
        roomId,
        {
          type: 'room:participant-joined',
          roomId,
          participant: this.toPublicParticipant(participant),
          participants: publicRoster,
          ownerPresent: ownerPresentNow,
          isReconnect,
          entryEventId,
        },
        client.userUid
      );

      if (!this.hiddenPresenceUids.has(client.userUid)) {
        this.broadcastAll({
          type: 'presence:update',
          userUid: client.publicId,
          publicId: client.publicId,
          online: true,
          voiceRoomUid: roomId,
          voiceRoomTitle: activeRoomRow.title,
          lastSeenAt: new Date().toISOString(),
        });
      }

      // Only trigger Room Entry Effect and VIP entrance on genuine room entry (never on WS reconnect/refresh)
      if (!isReconnect) {
        if (client.vipLevel >= 1) {
          this.broadcastToRoom(roomId, {
            type: 'room:vip-entrance',
            roomId,
            entryEventId,
            userUid: client.publicId,
            name: client.name,
            vipLevel: client.vipLevel,
            fullScreenCinematic: client.vipLevel >= 15 && client.vipLevel !== 18,
          });
        }
        void resolveUserRoomEntryEffect(client.userUid)
          .then((entryFx) => {
            if (!entryFx) return;
            this.broadcastToRoom(roomId, {
              type: 'room:entry-effect',
              roomId,
              entryEventId,
              id: entryEventId || `entry-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              userUid: client.publicId,
              userName: client.name,
              name: client.name,
              photoUrl: participant.photoUrl || null,
              vipLevel: participant.vipLevel,
              effectId: entryFx.effectId,
              effectName: entryFx.name,
              assetUrl: entryFx.assetUrl,
              previewColor: entryFx.previewColor,
              styleVariant: entryFx.styleVariant,
              durationMs: entryFx.durationMs,
            });
          })
          .catch(() => {});
      }
      this.broadcastAll({ type: 'room:list-updated', updatedRoomId: roomId });
      return;
    }

    if (type === 'room:leave') {
      await this.leaveRoom(client, { intentional: true });
      return;
    }

    if (type === 'room:seat-take') {
      const nowMs = Date.now();
      let cachedBans: ActiveBanView[];
      if (client.bansCache && client.bansCache.expiresAt > nowMs) {
        cachedBans = client.bansCache.bans;
      } else {
        cachedBans = await getActiveUserBans(client.userUid).catch(() => []);
        client.bansCache = { bans: cachedBans, expiresAt: nowMs + 15_000 };
      }
      const seatOrCompleteBan = cachedBans.find((b) => b.banType === 'seat' || b.banType === 'complete');
      if (seatOrCompleteBan) {
        await assertUserNotBanned(client.userUid, ['seat', 'complete']);
      }

      let roomId = client.roomId;
      const requestedRoomId = String(msg.roomId || '').trim();
      if (!roomId && requestedRoomId) {
        const candidateRoom = await this.getVoiceRoomCached(requestedRoomId);
        if (candidateRoom && this.roomRosters.get(candidateRoom.id)?.has(client.userUid)) {
          this.attachSocketToRoom(client, candidateRoom.id);
          roomId = candidateRoom.id;
        }
      }
      if (!roomId) throw new Error('Join a room first.');
      const seatIndex = Number(msg.seatIndex);

      await this.withRoomLock(roomId, async () => {
        const room = await this.getVoiceRoomCached(roomId);
        if (!room) throw new Error('Voice room not found.');
        if (room.status === 'closed') {
          throw new Error(
            'This VR is currently closed. Seats open when the owner, co-owner, or an admin is here.'
          );
        }

        const roster = this.roomRosters.get(roomId);
        const self = roster?.get(client.userUid);
        if (!roster || !self) throw new Error('Not inside room.');
        if (!self.photoUrl && client.photoUrl) {
          self.photoUrl = client.photoUrl;
        }

        // STRICT RULE: Seat 0 is reserved exclusively for Owner; owner cannot change seat; non-owner cannot occupy seat 0
        if (seatIndex === 0 && room.ownerUid !== client.userUid) {
          throw new Error('The Owner seat is reserved exclusively for the room owner.');
        }
        if (room.ownerUid === client.userUid && seatIndex !== 0) {
          throw new Error('The room Owner stays on Seat 0 and cannot move positions.');
        }
        const effectiveSeatCapacity = getEffectiveRoomSeatCapacity(room);
        const effectiveActiveSpeakerSlots = Math.max(15, Number(room.activeSpeakerSlots || 15), effectiveSeatCapacity);
        if (!Number.isInteger(seatIndex) || seatIndex < 0 || seatIndex >= effectiveSeatCapacity) {
          throw new Error('Invalid seat index for this room.');
        }
        const lockedSeats = Array.isArray(room.lockedSeats)
          ? room.lockedSeats.map(Number).filter((n) => Number.isInteger(n) && n > 0)
          : [];
        if (lockedSeats.includes(seatIndex)) {
          throw new Error('This seat is currently locked by the host.');
        }

        const seatCfg =
          room.roomSettings && typeof room.roomSettings === 'object'
            ? (room.roomSettings as Record<string, unknown>)
            : {};
        const partnerSeatMode = String(seatCfg.partnerSeatMode || 'Enable All');
        const isSeatHostOrAdmin = this.hasRoomModAuthority(room, client.userUid, client.role);
        if (!isSeatHostOrAdmin && (partnerSeatMode === 'Locked' || partnerSeatMode === 'Owner & Admins')) {
          throw new Error(
            partnerSeatMode === 'Locked'
              ? 'Partner seats are currently locked by the room host.'
              : 'Only the room Owner, Co-Owners, and Admins can take a seat right now.'
          );
        }
        if (!isSeatHostOrAdmin && Boolean(seatCfg.micRequestMode)) {
          const isVip20DirectMic =
            seatIndex > 0 && (await isUserActiveVipLevel(client.userUid, 20).catch(() => false));
          if (!isVip20DirectMic) {
            throw new Error('Mic Request mode is ON. Tap an empty seat to send a Mic Request to the host.');
          }
        }

        const activeSpeakers = Array.from(roster.values()).filter((p) => p.seatIndex !== null);
        if (self.seatIndex === null && activeSpeakers.length >= effectiveActiveSpeakerSlots) {
          throw new Error(`Maximum ${effectiveActiveSpeakerSlots} active speaker seats are currently full.`);
        }

        const occupied = Array.from(roster.values()).find(
          (p) => p.seatIndex === seatIndex && p.userUid !== client.userUid
        );
        if (occupied) throw new Error('Seat is already occupied.');

        const isMicBanned = cachedBans.some((b) => b.banType === 'mic' || b.banType === 'complete');
        const seatIsMutedByMod = seatIndex > 0 && this.getRoomMutedSeats(room).includes(seatIndex);

        self.seatIndex = seatIndex;
        if (self.role === 'listener') self.role = 'speaker';
        self.isMuted =
          isMicBanned || seatIsMutedByMod
            ? true
            : typeof msg.isMuted === 'boolean'
              ? Boolean(msg.isMuted)
              : self.isMuted;
        if (self.isMuted) self.isSpeaking = false;
        this.clearPendingSeatGrace(roomId, client.userUid);
        const removedPendingReq = this.removeUserMicRequest(roomId, client.userUid);

        if (removedPendingReq) {
          this.broadcastToRoom(roomId, {
            type: 'room:mic-requests-updated',
            roomId,
            micRequestMode: Boolean(seatCfg.micRequestMode),
            micRequests: this.getPublicMicRequests(roomId),
          });
        }

        this.broadcastToRoom(roomId, {
          type: 'room:roster-updated',
          roomId,
          participants: this.getPublicRoomParticipants(roomId),
        });
        this.onSyncVoicePermission?.(roomId, client.userUid, !isMicBanned && !seatIsMutedByMod);

        await db
          .update(roomParticipants)
          .set({
            seatIndex,
            role: self.role,
            isMuted: self.isMuted,
            isSpeaking: self.isSpeaking,
            lastActiveAt: new Date(),
          })
          .where(and(eq(roomParticipants.roomId, roomId), eq(roomParticipants.userUid, client.userUid)))
          .catch(() => {});
      });
      return;
    }

    if (type === 'room:seat-lock') {
      const roomId = client.roomId;
      if (!roomId) throw new Error('Join a room first.');
      const seatIndex = Number(msg.seatIndex);
      await this.withRoomLock(roomId, async () => {
        const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
        if (!room || room.status === 'closed') return;
        const canModerate = this.hasRoomModAuthority(room, client.userUid, client.role);
        if (!canModerate) {
          throw new Error(
            room.isOfficial
              ? 'Only authorized App Admins can lock seats in Official Rooms.'
              : 'Only the room Owner, Co-Owner, or Room Admin can lock seats.'
          );
        }
        const effectiveSeatCapacity = getEffectiveRoomSeatCapacity(room);
        if (!Number.isInteger(seatIndex) || seatIndex <= 0 || seatIndex >= effectiveSeatCapacity) {
          throw new Error('Seat 0 is permanently reserved for the Owner and cannot be locked.');
        }

        const currentLocked = Array.isArray(room.lockedSeats)
          ? room.lockedSeats.map(Number).filter((n) => Number.isInteger(n) && n > 0)
          : [];
        const shouldLock =
          typeof msg.locked === 'boolean' ? msg.locked : !currentLocked.includes(seatIndex);
        const nextLocked = shouldLock
          ? Array.from(new Set([...currentLocked, seatIndex])).sort((a, b) => a - b)
          : currentLocked.filter((n) => n !== seatIndex);

        await db
          .update(voiceRooms)
          .set({ lockedSeats: nextLocked, updatedAt: new Date() })
          .where(eq(voiceRooms.id, roomId));
        this.invalidateVoiceRoomCache(roomId, room.roomCode);
        this.onRoomsMutated?.();

        this.broadcastToRoom(roomId, {
          type: 'room:seat-locks-updated',
          roomId,
          lockedSeats: nextLocked,
        });
        this.broadcastToRoom(roomId, {
          type: 'room:roster-updated',
          roomId,
          participants: this.getPublicRoomParticipants(roomId),
        });
      });
      return;
    }

    if (type === 'room:seat-mute') {
      const roomId = client.roomId;
      if (!roomId) throw new Error('Join a room first.');
      const seatIndex = Number(msg.seatIndex);
      await this.withRoomLock(roomId, async () => {
        const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
        if (!room || room.status === 'closed') return;
        const canModerate = this.hasRoomModAuthority(room, client.userUid, client.role);
        if (!canModerate) {
          throw new Error(
            room.isOfficial
              ? 'Only authorized App Admins can mute seats in Official Rooms.'
              : 'Only the room Owner, Co-Owner, or Room Admin can mute seats.'
          );
        }
        const effectiveSeatCapacity = getEffectiveRoomSeatCapacity(room);
        if (!Number.isInteger(seatIndex) || seatIndex <= 0 || seatIndex >= effectiveSeatCapacity) {
          throw new Error('Seat 0 is reserved for the Owner and cannot be seat-muted.');
        }

        const roster = this.roomRosters.get(roomId);
        const occupant = roster
          ? Array.from(roster.values()).find((p) => p.seatIndex === seatIndex)
          : undefined;
        if (occupant && occupant.userUid !== client.userUid) {
          this.assertCanModerateRoomTarget(
            room,
            client.userUid,
            client.role,
            occupant.userUid,
            occupant.accountRole
          );
          if (!isAppAdminRole(client.role)) {
            const targetIsVip20 = await isUserActiveVipLevel(occupant.userUid, 20).catch(() => false);
            if (targetIsVip20) {
              throw new Error(
                'VIP 20 users are protected from room mute actions. Only App Admins have emergency moderation authority.'
              );
            }
          }
        }

        const existingSettings =
          room.roomSettings && typeof room.roomSettings === 'object'
            ? { ...(room.roomSettings as Record<string, unknown>) }
            : {};
        const currentMuted = this.getRoomMutedSeats(room);
        const shouldMute =
          typeof msg.muted === 'boolean' ? msg.muted : !currentMuted.includes(seatIndex);
        const nextMuted = shouldMute
          ? Array.from(new Set([...currentMuted, seatIndex])).sort((a, b) => a - b)
          : currentMuted.filter((n) => n !== seatIndex);

        existingSettings.mutedSeats = nextMuted;
        await db
          .update(voiceRooms)
          .set({ roomSettings: existingSettings, updatedAt: new Date() })
          .where(eq(voiceRooms.id, roomId));
        this.invalidateVoiceRoomCache(roomId, room.roomCode);
        this.onRoomsMutated?.();

        if (occupant) {
          if (shouldMute) {
            occupant.isMuted = true;
            occupant.isSpeaking = false;
            this.onSyncVoicePermission?.(roomId, occupant.userUid, false);
          } else {
            const occBans = await getActiveUserBans(occupant.userUid).catch(() => []);
            const occMicBanned = occBans.some((b) => b.banType === 'mic' || b.banType === 'complete');
            if (!occMicBanned) {
              this.onSyncVoicePermission?.(roomId, occupant.userUid, true);
            }
          }
          await db
            .update(roomParticipants)
            .set({
              isMuted: occupant.isMuted,
              isSpeaking: occupant.isSpeaking,
              lastActiveAt: new Date(),
            })
            .where(and(eq(roomParticipants.roomId, roomId), eq(roomParticipants.userUid, occupant.userUid)))
            .catch(() => {});
        }

        this.broadcastToRoom(roomId, {
          type: 'room:seat-mutes-updated',
          roomId,
          mutedSeats: nextMuted,
        });
        this.broadcastToRoom(roomId, {
          type: 'room:roster-updated',
          roomId,
          participants: this.getPublicRoomParticipants(roomId),
        });
      });
      return;
    }

    if (type === 'room:seat-leave') {
      const roomId = client.roomId;
      if (!roomId) return;
      await this.withRoomLock(roomId, async () => {
        const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
        if (!room || room.status === 'closed') return;
        if (room.ownerUid === client.userUid) {
          throw new Error('Room owner cannot vacate Seat 0.');
        }
        this.clearPendingSeatGrace(roomId, client.userUid);
        const roster = this.roomRosters.get(roomId);
        const self = roster?.get(client.userUid);
        if (!self) return;
        self.seatIndex = null;
        self.isSpeaking = false;
        if (self.role === 'speaker') self.role = 'listener';

        await db
          .update(roomParticipants)
          .set({ seatIndex: null, role: self.role, isSpeaking: false, lastActiveAt: new Date() })
          .where(and(eq(roomParticipants.roomId, roomId), eq(roomParticipants.userUid, client.userUid)))
          .catch(() => {});

        this.broadcastToRoom(roomId, {
          type: 'room:roster-updated',
          roomId,
          participants: this.getPublicRoomParticipants(roomId),
        });
        // Strict seated-only publish: leaving a seat immediately revokes SFU publish permission
        this.onSyncVoicePermission?.(roomId, client.userUid, false);
      });
      return;
    }

    if (type === 'room:seat-lift-up' || type === 'room:seat-lift-down') {
      const roomId = client.roomId;
      if (!roomId) throw new Error('Join a room first.');
      const isLiftUp = type === 'room:seat-lift-up';
      const rawTargetUid = String(msg.targetUid || '');

      await this.withRoomLock(roomId, async () => {
        const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
        if (!room || room.status === 'closed') throw new Error('Voice room is unavailable.');

        const canModerate = this.hasRoomModAuthority(room, client.userUid, client.role);
        if (!canModerate) {
          throw new Error('Only the Room Owner, Co-Owner, or Room Admin can Lift Up users from seats.');
        }

        const resolvedTarget = await this.resolveTargetInternalUid(rawTargetUid);
        const targetUid = resolvedTarget?.uid || '';
        const roster = this.roomRosters.get(roomId);
        const target = targetUid && roster ? roster.get(targetUid) : undefined;
        if (!target) throw new Error('User must be inside the room.');

        this.assertCanModerateRoomTarget(
          room,
          client.userUid,
          client.role,
          target.userUid,
          target.accountRole
        );
        if (!isAppAdminRole(client.role)) {
          const targetIsVip20 = await isUserActiveVipLevel(target.userUid, 20).catch(() => false);
          if (targetIsVip20) {
            throw new Error(
              'VIP 20 users are protected from forced mic seat removal. Only App Admins have emergency moderation authority.'
            );
          }
        }

        // Lift Up: remove seated user from their seat, stop mic & revoke LiveKit publish,
        // release the seat, and keep the user inside the room as a listener.
        if (isLiftUp) {
          if (target.seatIndex === null) {
            throw new Error('User is not currently seated on a mic.');
          }
          if (target.seatIndex === 0 || target.userUid === room.ownerUid) {
            throw new Error('Cannot lift the Room Owner off Seat 0.');
          }
          const vacatedSeatIndex = target.seatIndex;
          target.seatIndex = null;
          target.isSpeaking = false;
          target.isMuted = true;
          target.isLifted = false;
          target.liftedAt = null;
          if (target.role === 'speaker') {
            target.role = 'listener';
          }
          this.clearPendingSeatGrace(roomId, target.userUid);
          this.onSyncVoicePermission?.(roomId, target.userUid, false);

          await db
            .update(roomParticipants)
            .set({
              seatIndex: null,
              role: target.role,
              isMuted: true,
              isSpeaking: false,
              lastActiveAt: new Date(),
            })
            .where(and(eq(roomParticipants.roomId, roomId), eq(roomParticipants.userUid, target.userUid)))
            .catch(() => {});

          const nextOperationRecords = await appendRoomOperationRecord({
            roomId,
            actionType: 'lift_up',
            action: `Lifted ${target.name} (ID ${target.publicId}) off Seat ${vacatedSeatIndex}`,
            actorUid: client.userUid,
            actorPublicId: client.publicId,
            actorName: client.name || client.publicId,
            actorAccountRole: client.role,
            targetUid: target.publicId,
            targetName: target.name,
          }).catch(() => []);
          this.invalidateVoiceRoomCache(roomId, room.roomCode);

          this.broadcastToRoom(roomId, {
            type: 'room:seat-lift-updated',
            roomId,
            targetUid: target.publicId,
            targetName: target.name,
            vacatedSeatIndex,
            removedFromSeat: true,
            isLifted: false,
            lifted: false,
            liftedAt: null,
            byUid: client.publicId,
          });
          if (nextOperationRecords.length > 0) {
            this.broadcastToRoom(roomId, {
              type: 'room:operation-records-updated',
              roomId,
              operationRecords: nextOperationRecords,
            });
          }
          this.broadcastToRoom(roomId, {
            type: 'room:roster-updated',
            roomId,
            participants: this.getPublicRoomParticipants(roomId),
          });
        } else {
          target.isLifted = false;
          target.liftedAt = null;
          this.broadcastToRoom(roomId, {
            type: 'room:seat-lift-updated',
            roomId,
            targetUid: target.publicId,
            targetName: target.name,
            isLifted: false,
            lifted: false,
            liftedAt: null,
            byUid: client.publicId,
          });
          this.broadcastToRoom(roomId, {
            type: 'room:roster-updated',
            roomId,
            participants: this.getPublicRoomParticipants(roomId),
          });
        }
      });
      return;
    }

    if (type === 'room:seat-invite') {
      const roomId = client.roomId;
      if (!roomId) throw new Error('Join a room first.');
      const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
      if (!room || room.status === 'closed') throw new Error('Voice room is unavailable.');

      const seatIndex = Number(msg.seatIndex);
      const effectiveSeatCapacity = getEffectiveRoomSeatCapacity(room);
      if (!Number.isInteger(seatIndex) || seatIndex <= 0 || seatIndex >= effectiveSeatCapacity) {
        throw new Error('Select a valid unlocked guest seat (1–' + (effectiveSeatCapacity - 1) + ') to invite.');
      }
      const lockedSeats = Array.isArray(room.lockedSeats)
        ? room.lockedSeats.map(Number).filter((n) => Number.isInteger(n) && n > 0)
        : [];
      if (lockedSeats.includes(seatIndex)) {
        throw new Error('Cannot invite to a locked seat.');
      }

      const roster = this.roomRosters.get(roomId);
      const inviter = roster?.get(client.userUid);
      if (!roster || !inviter) throw new Error('Not inside room.');

      const resolvedTarget = await this.resolveTargetInternalUid(String(msg.targetUid || ''));
      const targetUid = resolvedTarget?.uid || '';
      const target = targetUid ? roster.get(targetUid) : undefined;
      if (!target) throw new Error('Target user is no longer inside the room.');
      if (target.userUid === client.userUid) throw new Error('Cannot invite yourself to a seat.');
      if (target.userUid === room.ownerUid) throw new Error('Room Owner stays on Seat 0.');
      if (target.seatIndex === seatIndex) throw new Error('User is already on that seat.');

      await assertUserNotBanned(target.userUid, ['seat', 'complete']);

      const occupied = Array.from(roster.values()).find((p) => p.seatIndex === seatIndex);
      if (occupied) throw new Error(`Seat #${seatIndex + 1} is already occupied.`);

      const duplicate = Array.from(this.pendingSeatInvites.values()).find(
        (inv) => inv.roomId === roomId && inv.targetUid === target.userUid && inv.seatIndex === seatIndex
      );
      if (duplicate) {
        throw new Error('An invitation for this seat has already been sent to this user.');
      }

      const inviteId = `SINV-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
      const expiresAt = Date.now() + 60_000;
      const timer = setTimeout(() => {
        this.pendingSeatInvites.delete(inviteId);
      }, 60_000);
      timer.unref?.();

      const record = {
        inviteId,
        roomId,
        roomTitle: room.title,
        inviterUid: client.userUid,
        inviterPublicId: client.publicId,
        inviterName: client.name,
        targetUid: target.userUid,
        targetPublicId: target.publicId,
        seatIndex,
        expiresAt,
        timer,
      };
      this.pendingSeatInvites.set(inviteId, record);

      this.sendToUser(target.userUid, {
        type: 'room:seat-invite-received',
        inviteId,
        roomId,
        roomTitle: room.title,
        seatIndex,
        inviterUid: client.publicId,
        inviterName: client.name,
        inviterPhotoUrl: inviter.photoUrl || null,
        expiresAt,
      });
      this.sendToSocket(client.ws, {
        type: 'room:seat-invite-sent',
        inviteId,
        roomId,
        seatIndex,
        targetUid: target.publicId,
        targetName: target.name,
      });
      return;
    }

    if (type === 'room:seat-invite-respond') {
      const inviteId = String(msg.inviteId || '').trim();
      const accept = Boolean(msg.accept);
      const invite = inviteId ? this.pendingSeatInvites.get(inviteId) : undefined;
      if (!invite || invite.targetUid !== client.userUid) {
        throw new Error('Seat invitation expired or no longer valid.');
      }
      clearTimeout(invite.timer);
      this.pendingSeatInvites.delete(inviteId);

      if (invite.expiresAt <= Date.now()) {
        throw new Error('This seat invitation has expired.');
      }
      if (!accept) {
        this.sendToUser(invite.inviterUid, {
          type: 'room:seat-invite-declined',
          inviteId,
          roomId: invite.roomId,
          seatIndex: invite.seatIndex,
          targetUid: client.publicId,
          targetName: client.name,
        });
        return;
      }

      if (client.roomId !== invite.roomId) {
        throw new Error('Join the room first to accept this seat invitation.');
      }
      await assertUserNotBanned(client.userUid, ['seat', 'complete']);

      await this.withRoomLock(invite.roomId, async () => {
        const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, invite.roomId));
        if (!room || room.status === 'closed') throw new Error('Voice room is unavailable.');
        if (room.ownerUid === client.userUid) throw new Error('Room Owner stays on Seat 0.');
        const effectiveSeatCapacity = getEffectiveRoomSeatCapacity(room);
        const effectiveActiveSpeakerSlots = Math.max(15, Number(room.activeSpeakerSlots || 15), effectiveSeatCapacity);
        if (invite.seatIndex <= 0 || invite.seatIndex >= effectiveSeatCapacity) {
          throw new Error('Seat is unavailable.');
        }

        const lockedSeats = Array.isArray(room.lockedSeats)
          ? room.lockedSeats.map(Number).filter((n) => Number.isInteger(n) && n > 0)
          : [];
        if (lockedSeats.includes(invite.seatIndex)) {
          throw new Error('That seat was locked before you accepted.');
        }

        const seatCfg =
          room.roomSettings && typeof room.roomSettings === 'object'
            ? (room.roomSettings as Record<string, unknown>)
            : {};
        const partnerSeatMode = String(seatCfg.partnerSeatMode || 'Enable All');
        const isSeatHostOrAdmin = this.hasRoomModAuthority(room, client.userUid, client.role);
        if (!isSeatHostOrAdmin && (partnerSeatMode === 'Locked' || partnerSeatMode === 'Owner & Admins')) {
          throw new Error('Partner seats are currently restricted by the room host.');
        }

        const roster = this.roomRosters.get(invite.roomId);
        const self = roster?.get(client.userUid);
        if (!roster || !self) throw new Error('Not inside room.');

        const activeSpeakers = Array.from(roster.values()).filter((p) => p.seatIndex !== null);
        if (self.seatIndex === null && activeSpeakers.length >= effectiveActiveSpeakerSlots) {
          throw new Error(`Maximum ${effectiveActiveSpeakerSlots} active speaker seats are currently full.`);
        }

        const occupied = Array.from(roster.values()).find(
          (p) => p.seatIndex === invite.seatIndex && p.userUid !== client.userUid
        );
        if (occupied) {
          throw new Error(`Seat #${invite.seatIndex + 1} was taken by another player.`);
        }

        const activeBans = await getActiveUserBans(client.userUid).catch(() => []);
        client.bansCache = { bans: activeBans, expiresAt: Date.now() + 15_000 };
        const isMicBanned = activeBans.some((b) => b.banType === 'mic' || b.banType === 'complete');
        const seatIsMutedByMod =
          invite.seatIndex > 0 && this.getRoomMutedSeats(room).includes(invite.seatIndex);

        self.seatIndex = invite.seatIndex;
        if (self.role === 'listener') self.role = 'speaker';
        self.isMuted =
          isMicBanned || seatIsMutedByMod
            ? true
            : typeof msg.isMuted === 'boolean'
              ? Boolean(msg.isMuted)
              : self.isMuted;
        if (self.isMuted) self.isSpeaking = false;
        this.clearPendingSeatGrace(invite.roomId, client.userUid);

        await db
          .update(roomParticipants)
          .set({
            seatIndex: invite.seatIndex,
            role: self.role,
            isMuted: self.isMuted,
            isSpeaking: self.isSpeaking,
            lastActiveAt: new Date(),
          })
          .where(and(eq(roomParticipants.roomId, invite.roomId), eq(roomParticipants.userUid, client.userUid)))
          .catch(() => {});

        if (this.removeUserMicRequest(invite.roomId, client.userUid)) {
          this.broadcastToRoom(invite.roomId, {
            type: 'room:mic-requests-updated',
            roomId: invite.roomId,
            micRequestMode: Boolean(seatCfg.micRequestMode),
            micRequests: this.getPublicMicRequests(invite.roomId),
          });
        }

        this.broadcastToRoom(invite.roomId, {
          type: 'room:roster-updated',
          roomId: invite.roomId,
          participants: this.getPublicRoomParticipants(invite.roomId),
        });
        this.onSyncVoicePermission?.(invite.roomId, client.userUid, !isMicBanned && !seatIsMutedByMod);
      });
      return;
    }

    if (type === 'room:mute' || type === 'room:speaking') {
      const roomId = client.roomId;
      if (!roomId) return;
      const roster = this.roomRosters.get(roomId);
      const self = roster?.get(client.userUid);
      if (!self) return;

      const now = Date.now();
      let activeBans: ActiveBanView[];
      if (client.bansCache && client.bansCache.expiresAt > now) {
        activeBans = client.bansCache.bans;
      } else {
        activeBans = await getActiveUserBans(client.userUid).catch(() => []);
        client.bansCache = { bans: activeBans, expiresAt: now + 15_000 };
      }

      const prevMuted = self.isMuted;
      const prevSpeaking = self.isSpeaking;
      const micBan = activeBans.find((b) => b.banType === 'mic' || b.banType === 'complete');
      const roomForMute = await this.getVoiceRoomCached(roomId);
      const seatIsMutedByMod =
        self.seatIndex !== null &&
        self.seatIndex > 0 &&
        this.getRoomMutedSeats(roomForMute).includes(self.seatIndex);

      if (micBan) {
        self.isMuted = true;
        self.isSpeaking = false;
        this.onSyncVoicePermission?.(roomId, client.userUid, false);
        if ((type === 'room:mute' && msg.isMuted === false) || (type === 'room:speaking' && msg.isSpeaking)) {
          this.sendToSocket(client.ws, {
            type: 'error',
            message: `Microphone banned${micBan.expiresAt ? ` until ${new Date(micBan.expiresAt).toLocaleDateString()}` : ' permanently'}: ${micBan.reason}`,
          });
        }
      } else if (seatIsMutedByMod) {
        self.isMuted = true;
        self.isSpeaking = false;
        this.onSyncVoicePermission?.(roomId, client.userUid, false);
        if ((type === 'room:mute' && msg.isMuted === false) || (type === 'room:speaking' && msg.isSpeaking)) {
          this.sendToSocket(client.ws, {
            type: 'error',
            message: 'This seat is muted by room moderation.',
          });
        }
      } else {
        if (type === 'room:mute') {
          self.isMuted = Boolean(msg.isMuted);
          if (self.isMuted) self.isSpeaking = false;
        }
        if (type === 'room:speaking') {
          self.isSpeaking = !self.isMuted && self.seatIndex !== null && Boolean(msg.isSpeaking);
        }
      }

      if (self.isMuted !== prevMuted) {
        await db
          .update(roomParticipants)
          .set({ isMuted: self.isMuted, isSpeaking: self.isSpeaking, lastActiveAt: new Date() })
          .where(and(eq(roomParticipants.roomId, roomId), eq(roomParticipants.userUid, client.userUid)))
          .catch(() => {});
        this.broadcastToRoom(roomId, {
          type: 'room:roster-updated',
          roomId,
          participants: this.getPublicRoomParticipants(roomId),
        });
      } else if (self.isSpeaking !== prevSpeaking) {
        this.broadcastToRoom(roomId, {
          type: 'room:speaking-updated',
          roomId,
          userUid: client.publicId,
          isSpeaking: self.isSpeaking,
          isMuted: self.isMuted,
        });
      }
      return;
    }

    if (type === 'room:kick' || type === 'room:force-mute') {
      const roomId = client.roomId;
      if (!roomId) return;
      await this.withRoomLock(roomId, async () => {
        const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
        if (!room || room.status === 'closed') return;
        const roster = this.roomRosters.get(roomId);
        const actor = roster?.get(client.userUid);
        const canModerate =
          this.hasRoomModAuthority(room, client.userUid, client.role) ||
          actor?.role === 'co_owner' ||
          actor?.role === 'admin' ||
          actor?.role === 'moderator';
        if (!canModerate) {
          throw new Error(
            room.isOfficial
              ? 'Only authorized App Admins can moderate Official Rooms.'
              : 'Owner, Co-Owner, or room admin permission required.'
          );
        }

        const resolvedTarget = await this.resolveTargetInternalUid(String(msg.targetUid || ''));
        const targetUid = resolvedTarget?.uid || '';
        if (!targetUid) return;
        const target = roster?.get(targetUid);
        const targetDb = !target ? await resolveUserByUidOrPublicId(targetUid).catch(() => null) : null;
        this.assertCanModerateRoomTarget(
          room,
          client.userUid,
          client.role,
          targetUid,
          targetDb?.role || target?.accountRole
        );
        if (!isAppAdminRole(client.role)) {
          const targetIsVip20 = await isUserActiveVipLevel(targetUid, 20).catch(() => false);
          if (targetIsVip20) {
            throw new Error(
              type === 'room:force-mute'
                ? 'VIP 20 users are protected from forced room mute. Only App Admins have emergency moderation authority.'
                : 'VIP 20 users are protected from room kicks. Only App Admins have emergency moderation authority.'
            );
          }
        }

        if (type === 'room:force-mute') {
          if (!target) return;
          target.isMuted = Boolean(msg.isMuted ?? true);
          if (target.isMuted) target.isSpeaking = false;
          this.onSyncVoicePermission?.(roomId, targetUid, !target.isMuted && target.seatIndex !== null);
          await db
            .update(roomParticipants)
            .set({ isMuted: target.isMuted, isSpeaking: target.isSpeaking, lastActiveAt: new Date() })
            .where(and(eq(roomParticipants.roomId, roomId), eq(roomParticipants.userUid, targetUid)))
            .catch(() => {});
          const nextOperationRecords = await appendRoomOperationRecord({
            roomId,
            actionType: target.isMuted ? 'mute' : 'unmute',
            action: target.isMuted
              ? `Muted ${target.name} (ID ${target.publicId})`
              : `Unmuted ${target.name} (ID ${target.publicId})`,
            actorUid: client.userUid,
            actorPublicId: client.publicId,
            actorName: client.name || client.publicId,
            actorAccountRole: client.role,
            targetUid: target.publicId,
            targetName: target.name,
          }).catch(() => []);
          this.invalidateVoiceRoomCache(roomId, room.roomCode);
          if (nextOperationRecords.length > 0) {
            this.broadcastToRoom(roomId, {
              type: 'room:operation-records-updated',
              roomId,
              operationRecords: nextOperationRecords,
            });
          }
          this.broadcastToRoom(roomId, {
            type: 'room:roster-updated',
            roomId,
            participants: this.getPublicRoomParticipants(roomId),
          });
        } else {
          const kickKind: '15m' | 'permanent' =
            msg.durationType === 'permanent' || msg.kind === 'permanent' ? 'permanent' : '15m';
          const kickReason =
            typeof msg.reason === 'string' && msg.reason.trim()
              ? msg.reason.trim().slice(0, 160)
              : null;
          const targetPublicId = target?.publicId || resolvedTarget!.publicId;
          let targetDisplayName = target?.name || '';
          let targetPhotoUrl = target?.photoUrl ?? null;
          if (!targetDisplayName) {
            const [tProf] = await db
              .select({ displayName: profiles.displayName, photoUrl: profiles.photoUrl })
              .from(profiles)
              .where(eq(profiles.userUid, targetUid))
              .limit(1);
            targetDisplayName = tProf?.displayName || `Player ${targetPublicId}`;
            targetPhotoUrl = tProf?.photoUrl ?? null;
          }
          const nextKicks = await recordRoomKick({
            roomId,
            targetUid,
            targetPublicId,
            targetName: targetDisplayName,
            targetPhotoUrl,
            kind: kickKind,
            reason: kickReason,
            actorUid: client.userUid,
            actorPublicId: client.publicId,
            actorName: client.name || client.publicId,
            actorAccountRole: client.role,
          });
          this.invalidateVoiceRoomCache(roomId, room.roomCode);
          this.onRoomsMutated?.();
          const latestOpRecords = await getRoomOperationRecords(roomId).catch(() => []);
          if (latestOpRecords.length > 0) {
            this.broadcastToRoom(roomId, {
              type: 'room:operation-records-updated',
              roomId,
              operationRecords: latestOpRecords,
            });
          }
          const savedEntry = nextKicks.find((k) => k.targetUid === targetUid) || null;
          if (target) {
            target.seatIndex = null;
            target.isSpeaking = false;
            this.clearPendingSeatGrace(roomId, targetUid);
            this.clearSeatInvitesForUserInRoom(roomId, targetUid);
            roster?.delete(targetUid);
            const targetSocketIds = this.userSockets.get(targetUid);
            if (targetSocketIds) {
              for (const sid of targetSocketIds) {
                const c = this.clients.get(sid);
                if (c && c.roomId === roomId) {
                  this.detachSocketFromRoom(c, roomId);
                }
              }
            }
            if (this.activeRoomByUserUid.get(targetUid)?.roomId === roomId) {
              this.activeRoomByUserUid.delete(targetUid);
              if (!this.hiddenPresenceUids.has(targetUid)) {
                this.broadcastAll({
                  type: 'presence:update',
                  userUid: targetPublicId,
                  publicId: targetPublicId,
                  online: this.isUserOnline(targetUid),
                  voiceRoomUid: null,
                  voiceRoomTitle: null,
                  lastSeenAt: new Date().toISOString(),
                });
              }
            }
            await db
              .delete(roomParticipants)
              .where(and(eq(roomParticipants.roomId, roomId), eq(roomParticipants.userUid, targetUid)))
              .catch(() => {});
            if (this.removeUserMicRequest(roomId, targetUid)) {
              const cfg =
                room.roomSettings && typeof room.roomSettings === 'object'
                  ? (room.roomSettings as Record<string, unknown>)
                  : {};
              this.broadcastToRoom(roomId, {
                type: 'room:mic-requests-updated',
                roomId,
                micRequestMode: Boolean(cfg.micRequestMode),
                micRequests: this.getPublicMicRequests(roomId),
              });
            }
            this.onSyncVoicePermission?.(roomId, targetUid, false);
            this.onRemoveVoiceParticipant?.(roomId, targetUid);
            this.broadcastToRoom(roomId, {
              type: 'room:participant-left',
              roomId,
              userUid: targetPublicId,
              participants: this.getPublicRoomParticipants(roomId),
            });
          }
          this.sendToUser(targetUid, {
            type: 'room:kicked',
            roomId,
            kind: kickKind,
            expiresAt: savedEntry?.expiresAt || null,
            reason: kickReason,
          });
          this.broadcastAll({ type: 'room:list-updated', updatedRoomId: roomId });
        }
      });
      return;
    }

    if (type === 'room:chat') {
      await assertUserNotBanned(client.userUid, ['chat', 'complete']);
      const roomId = client.roomId;
      if (!roomId) return;
      const [room] = await db
        .select({
          status: voiceRooms.status,
          ownerUid: voiceRooms.ownerUid,
          adminUids: voiceRooms.adminUids,
          isOfficial: voiceRooms.isOfficial,
          roomSettings: voiceRooms.roomSettings,
        })
        .from(voiceRooms)
        .where(eq(voiceRooms.id, roomId));
      if (!room || room.status === 'closed') return;
      const imageUrl = validateSafeChatImageUrl(msg.imageUrl);
      const rawText = String(msg.text || '').trim().slice(0, 500);
      const body = rawText || (imageUrl ? '📷 Photo' : '');
      if (!body && !imageUrl) return;

      const chatCfg =
        room.roomSettings && typeof room.roomSettings === 'object'
          ? (room.roomSettings as Record<string, unknown>)
          : {};
      const isMod = this.hasRoomModAuthority(room, client.userUid, client.role);
      const senderRoomRole = this.resolveRoomRole(room, client.userUid, client.role);
      if (!isMod) {
        if (imageUrl && chatCfg.banPhotoChat) {
          throw new Error('Photo chatting is banned in this room.');
        }
        if (!imageUrl && chatCfg.banTextChat) {
          throw new Error('Text chatting is banned in this room.');
        }
      }
      const roster = this.roomRosters.get(roomId);
      const self = roster?.get(client.userUid);
      const [saved, roomBubble] = await Promise.all([
        db
          .insert(messages)
          .values({
            scope: 'room',
            threadId: roomId,
            senderUid: client.userUid,
            body,
            imageUrl,
            kind: imageUrl ? 'photo' : 'chat',
          })
          .returning()
          .then((r) => r[0]),
        resolveUserChatBubble(client.userUid, 'room').catch(() => ({
          bubbleId: null,
          bubbleUrl: null,
          bubbleStyle: null,
          bubbleColor: null,
        })),
      ]);

      this.broadcastToRoom(roomId, {
        type: 'room:chat',
        roomId,
        message: {
          ...saved,
          senderUid: client.publicId,
          senderName: client.name,
          senderPublicId: client.publicId,
          senderRoomRole,
          senderRole: client.role,
          senderIsOfficial: isAppAdminRole(client.role),
          vipLevel: self?.vipLevel ?? client.vipLevel,
          charmLevel: self?.charmLevel ?? 0,
          senderRoomBubbleId: roomBubble.bubbleId,
          senderRoomBubbleUrl: roomBubble.bubbleUrl,
          senderRoomBubbleStyle: roomBubble.bubbleStyle,
          senderRoomBubbleColor: roomBubble.bubbleColor,
        },
      });

      void awardVoiceRoomPtsAtomic({
        roomId,
        userUid: client.userUid,
        eventType: 'chat',
        vipLevel: self?.vipLevel ?? client.vipLevel,
      })
        .then((ptsRes) => {
          if (ptsRes.awardedPts > 0) {
            this.broadcastToRoom(roomId, {
              type: 'room:pts-updated',
              roomId,
              userUid: client.publicId,
              awardedPts: ptsRes.awardedPts,
              totalUserPts: ptsRes.totalUserPts,
              roomTotalPts: ptsRes.roomTotalPts,
              eventType: 'chat',
            });
          }
        })
        .catch(() => {});
      return;
    }

    // WebRTC Peer Signaling (offer, answer, ice-candidate) scoped strictly to same room
    if (type === 'rtc:offer' || type === 'rtc:answer' || type === 'rtc:ice-candidate') {
      const roomId = client.roomId;
      const resolvedTarget = await this.resolveTargetInternalUid(String(msg.targetUid || ''));
      const targetUid = resolvedTarget?.uid || '';
      if (!roomId || !targetUid) return;
      const roster = this.roomRosters.get(roomId);
      if (!roster?.has(client.userUid) || !roster.has(targetUid)) return;

      this.sendToUser(targetUid, {
        type,
        roomId,
        fromUid: client.publicId,
        fromName: client.name,
        sdp: msg.sdp,
        candidate: msg.candidate,
      });
      return;
    }

    // Toggle Mic Request Mode (Host / Room Admin / Official App Admin only)
    if (type === 'room:mic-request-mode') {
      const roomId = client.roomId;
      if (!roomId) throw new Error('Join a room first.');
      const enabled = Boolean(msg.enabled);

      await this.withRoomLock(roomId, async () => {
        const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
        if (!room || room.status === 'closed') throw new Error('Voice room is unavailable.');
        const isAuthorized = this.hasRoomModAuthority(room, client.userUid, client.role);
        if (!isAuthorized) {
          throw new Error(
            room.isOfficial
              ? 'Only Official App Admins can change Mic Request mode here.'
              : 'Only the Room Owner, Co-Owner, or Room Admins can toggle Mic Request mode.'
          );
        }

        const cfg =
          room.roomSettings && typeof room.roomSettings === 'object'
            ? { ...(room.roomSettings as Record<string, unknown>) }
            : {};
        cfg.micRequestMode = enabled;
        const [updated] = await db
          .update(voiceRooms)
          .set({ roomSettings: cfg, updatedAt: new Date() })
          .where(eq(voiceRooms.id, roomId))
          .returning();
        if (updated) this.setVoiceRoomCache(updated);
        this.onRoomsMutated?.();
        if (!enabled) {
          this.micRequestsByRoom.delete(roomId);
        }

        this.broadcastToRoom(roomId, {
          type: 'room:settings-updated',
          roomId,
          roomSettings: cfg,
          micRequestMode: enabled,
          updatedBy: client.name,
        });
        this.broadcastToRoom(roomId, {
          type: 'room:mic-requests-updated',
          roomId,
          micRequestMode: enabled,
          micRequests: this.getPublicMicRequests(roomId),
        });
      });
      return;
    }

    // Send Mic Request (non-Host/Admin users when Mic Request mode is ON)
    if (type === 'room:mic-request-send') {
      await assertUserNotBanned(client.userUid, ['seat', 'mic', 'complete']);
      const roomId = client.roomId;
      if (!roomId) throw new Error('Join a room first.');
      const rawSeatPref = Number(msg.seatIndex);

      await this.withRoomLock(roomId, async () => {
        const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
        if (!room || room.status === 'closed') throw new Error('Voice room is unavailable.');
        const roster = this.roomRosters.get(roomId);
        const self = roster?.get(client.userUid);
        if (!roster || !self) throw new Error('Join the room first.');
        if (room.ownerUid === client.userUid) {
          throw new Error('Room Owner already occupies Seat 0.');
        }
        if (self.seatIndex !== null) {
          throw new Error('You are already seated on a microphone.');
        }
        const cfg =
          room.roomSettings && typeof room.roomSettings === 'object'
            ? (room.roomSettings as Record<string, unknown>)
            : {};
        if (!cfg.micRequestMode) {
          throw new Error('Mic Request mode is off. Tap any empty seat to sit directly.');
        }
        const partnerSeatMode = String(cfg.partnerSeatMode || 'Enable All');
        if (partnerSeatMode === 'Locked') {
          throw new Error('Partner seats are currently locked by the room host.');
        }

        const effectiveSeatCapacity = getEffectiveRoomSeatCapacity(room);
        const preferredSeatIndex =
          Number.isInteger(rawSeatPref) && rawSeatPref >= 1 && rawSeatPref < effectiveSeatCapacity
            ? rawSeatPref
            : null;
        const current = (this.micRequestsByRoom.get(roomId) || []).filter(
          (r) => r.userUid !== client.userUid
        );
        const newEntry = {
          requestId: `MR-${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
          userUid: client.userUid,
          publicId: client.publicId,
          name: client.name,
          photoUrl: client.photoUrl,
          vipLevel: client.vipLevel,
          preferredSeatIndex,
          requestedAt: new Date().toISOString(),
        };
        this.micRequestsByRoom.set(roomId, [...current, newEntry].slice(-50));

        this.broadcastToRoom(roomId, {
          type: 'room:mic-requests-updated',
          roomId,
          micRequestMode: true,
          micRequests: this.getPublicMicRequests(roomId),
        });
      });
      return;
    }

    // Cancel Own Pending Mic Request
    if (type === 'room:mic-request-cancel') {
      const roomId = client.roomId;
      if (!roomId) return;
      await this.withRoomLock(roomId, async () => {
        if (this.removeUserMicRequest(roomId, client.userUid)) {
          const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
          const cfg =
            room?.roomSettings && typeof room.roomSettings === 'object'
              ? (room.roomSettings as Record<string, unknown>)
              : {};
          this.broadcastToRoom(roomId, {
            type: 'room:mic-requests-updated',
            roomId,
            micRequestMode: Boolean(cfg.micRequestMode),
            micRequests: this.getPublicMicRequests(roomId),
          });
        }
      });
      return;
    }

    // Accept or Reject a Pending Mic Request (Host / Room Admin / Official App Admin only)
    if (type === 'room:mic-request-respond') {
      const roomId = client.roomId;
      if (!roomId) throw new Error('Join a room first.');
      const requestId = typeof msg.requestId === 'string' ? msg.requestId.trim() : '';
      const rawTargetUid = typeof msg.targetUid === 'string' ? msg.targetUid.trim() : '';
      const accept = Boolean(msg.accept);
      const requestedSeatOverride = Number(msg.seatIndex);

      await this.withRoomLock(roomId, async () => {
        const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
        if (!room || room.status === 'closed') throw new Error('Voice room is unavailable.');
        const isAuthorized = this.hasRoomModAuthority(room, client.userUid, client.role);
        if (!isAuthorized) {
          throw new Error('Only the Room Owner, Co-Owner, or Room Admins can accept or reject Mic Requests.');
        }

        const cfg =
          room.roomSettings && typeof room.roomSettings === 'object'
            ? (room.roomSettings as Record<string, unknown>)
            : {};
        const queue = this.micRequestsByRoom.get(roomId) || [];
        const reqEntry = queue.find(
          (r) =>
            (requestId && r.requestId === requestId) ||
            (rawTargetUid && (r.publicId === rawTargetUid || r.userUid === rawTargetUid))
        );
        if (!reqEntry) {
          throw new Error('Mic request has expired or was already handled.');
        }

        const nextQueue = queue.filter((r) => r.requestId !== reqEntry.requestId);
        if (nextQueue.length === 0) {
          this.micRequestsByRoom.delete(roomId);
        } else {
          this.micRequestsByRoom.set(roomId, nextQueue);
        }

        if (!accept) {
          this.broadcastToRoom(roomId, {
            type: 'room:mic-requests-updated',
            roomId,
            micRequestMode: Boolean(cfg.micRequestMode),
            micRequests: this.getPublicMicRequests(roomId),
          });
          this.sendToUser(reqEntry.userUid, {
            type: 'room:mic-request-rejected',
            roomId,
            byName: client.name,
          });
          return;
        }

        const roster = this.roomRosters.get(roomId);
        const targetParticipant = roster?.get(reqEntry.userUid);
        if (!roster || !targetParticipant) {
          this.broadcastToRoom(roomId, {
            type: 'room:mic-requests-updated',
            roomId,
            micRequestMode: Boolean(cfg.micRequestMode),
            micRequests: this.getPublicMicRequests(roomId),
          });
          throw new Error('Requester left the room.');
        }

        await assertUserNotBanned(reqEntry.userUid, ['seat', 'mic', 'complete']);

        if (targetParticipant.seatIndex !== null) {
          this.broadcastToRoom(roomId, {
            type: 'room:mic-requests-updated',
            roomId,
            micRequestMode: Boolean(cfg.micRequestMode),
            micRequests: this.getPublicMicRequests(roomId),
          });
          return;
        }

        const effectiveSeatCapacity = getEffectiveRoomSeatCapacity(room);
        const effectiveActiveSpeakerSlots = Math.max(15, Number(room.activeSpeakerSlots || 15), effectiveSeatCapacity);
        const activeSpeakers = Array.from(roster.values()).filter((p) => p.seatIndex !== null);
        if (activeSpeakers.length >= effectiveActiveSpeakerSlots) {
          this.broadcastToRoom(roomId, {
            type: 'room:mic-requests-updated',
            roomId,
            micRequestMode: Boolean(cfg.micRequestMode),
            micRequests: this.getPublicMicRequests(roomId),
          });
          throw new Error(`Maximum ${effectiveActiveSpeakerSlots} active speaker seats are currently full.`);
        }

        const lockedSeats = new Set(
          Array.isArray(room.lockedSeats)
            ? room.lockedSeats.map(Number).filter((n) => Number.isInteger(n) && n > 0)
            : []
        );
        const occupiedSeats = new Set(
          Array.from(roster.values())
            .map((p) => p.seatIndex)
            .filter((idx): idx is number => typeof idx === 'number' && Number.isInteger(idx))
        );

        const candidateSeats: number[] = [];
        if (
          Number.isInteger(requestedSeatOverride) &&
          requestedSeatOverride >= 1 &&
          requestedSeatOverride < effectiveSeatCapacity
        ) {
          candidateSeats.push(requestedSeatOverride);
        }
        if (
          reqEntry.preferredSeatIndex !== null &&
          Number.isInteger(reqEntry.preferredSeatIndex) &&
          reqEntry.preferredSeatIndex >= 1 &&
          reqEntry.preferredSeatIndex < effectiveSeatCapacity
        ) {
          candidateSeats.push(reqEntry.preferredSeatIndex);
        }
        for (let s = 1; s < effectiveSeatCapacity; s += 1) {
          candidateSeats.push(s);
        }

        const chosenSeat = candidateSeats.find(
          (s) => !lockedSeats.has(s) && !occupiedSeats.has(s)
        );
        if (chosenSeat === undefined) {
          this.broadcastToRoom(roomId, {
            type: 'room:mic-requests-updated',
            roomId,
            micRequestMode: Boolean(cfg.micRequestMode),
            micRequests: this.getPublicMicRequests(roomId),
          });
          throw new Error('All guest microphone seats are currently occupied or locked.');
        }

        targetParticipant.seatIndex = chosenSeat;
        if (targetParticipant.role === 'listener') targetParticipant.role = 'speaker';
        targetParticipant.isMuted = false;
        targetParticipant.isSpeaking = false;
        this.clearPendingSeatGrace(roomId, reqEntry.userUid);

        await db
          .update(roomParticipants)
          .set({
            seatIndex: chosenSeat,
            role: targetParticipant.role,
            isMuted: false,
            isSpeaking: false,
            lastActiveAt: new Date(),
          })
          .where(and(eq(roomParticipants.roomId, roomId), eq(roomParticipants.userUid, reqEntry.userUid)));

        this.broadcastToRoom(roomId, {
          type: 'room:mic-requests-updated',
          roomId,
          micRequestMode: Boolean(cfg.micRequestMode),
          micRequests: this.getPublicMicRequests(roomId),
        });
        this.broadcastToRoom(roomId, {
          type: 'room:roster-updated',
          roomId,
          participants: this.getPublicRoomParticipants(roomId),
        });
        this.onSyncVoicePermission?.(roomId, reqEntry.userUid, true);
        this.sendToUser(reqEntry.userUid, {
          type: 'room:mic-request-accepted',
          roomId,
          seatIndex: chosenSeat,
          byName: client.name,
        });
      });
      return;
    }

    // ------------------------------------------------------------------
    // SERVER-AUTHORITATIVE PK ENGINE (GIFTING PK & 1 VS 1 VOTING PK)
    // ------------------------------------------------------------------
    if (
      type === 'room:pk-configure' ||
      type === 'room:pk-start' ||
      type === 'room:pk-end' ||
      type === 'room:pk-close'
    ) {
      const roomId = client.roomId;
      if (!roomId) throw new Error('Join a room first.');
      const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
      if (!room || room.status === 'closed') throw new Error('Voice room is unavailable.');
      if (!this.hasRoomModAuthority(room, client.userUid, client.role)) {
        throw new Error('Only the Room Owner, Co-Owner, or Room Admin can manage PK battles.');
      }

      const allowedDurs = [3, 5, 10, 15, 30, 45, 60] as const;
      const parseDuration = (v: unknown, fallback: ServerRoomPkState['durationMinutes']) => {
        const n = Number(v);
        return (allowedDurs as readonly number[]).includes(n)
          ? (n as ServerRoomPkState['durationMinutes'])
          : fallback;
      };

      let st = this.roomPkStates.get(roomId);
      if (!st) {
        st = {
          active: true,
          roundId: `PK-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          mode: 'gifting',
          format: 'multiplayer',
          isOfficialRoom: Boolean(room.isOfficial),
          durationMinutes: 5,
          running: false,
          startedAtMs: null,
          endsAtMs: null,
          pinkScore: 0,
          blueScore: 0,
          pinkVotes: 0,
          blueVotes: 0,
          pinkTeamUids: [],
          blueTeamUids: [],
          votersByUid: {},
          participantScores: {},
          scoreVersion: 0,
          processedGiftTxIds: [],
          lastResult: null,
        };
        this.roomPkStates.set(roomId, st);
      } else {
        st.isOfficialRoom = Boolean(room.isOfficial);
      }

      if (type === 'room:pk-close') {
        this.clearPkTimer(roomId);
        st.active = false;
        st.running = false;
        st.endsAtMs = null;
        this.persistPkState(roomId, null);
        this.broadcastToRoom(roomId, {
          type: 'room:pk-updated',
          roomId,
          serverNow: new Date().toISOString(),
          pkState: this.getPublicPkState(roomId),
        });
        return;
      }

      if (type === 'room:pk-configure') {
        st.active = true;
        if (msg.mode === 'gifting' || msg.mode === 'voting') {
          st.mode = msg.mode;
          if (msg.mode === 'voting') {
            st.format = '1v1';
          }
        }
        if (msg.format === '1v1' || msg.format === 'multiplayer') {
          st.format = st.mode === 'voting' ? '1v1' : msg.format;
        }
        if (msg.durationMinutes !== undefined) {
          st.durationMinutes = parseDuration(msg.durationMinutes, st.durationMinutes);
        }
        this.persistPkState(roomId, st);
        this.broadcastToRoom(roomId, {
          type: 'room:pk-updated',
          roomId,
          serverNow: new Date().toISOString(),
          pkState: this.getPublicPkState(roomId),
        });
        return;
      }

      if (type === 'room:pk-start') {
        this.clearPkTimer(roomId);
        if (msg.mode === 'gifting' || msg.mode === 'voting') {
          st.mode = msg.mode;
        }
        if (msg.format === '1v1' || msg.format === 'multiplayer') {
          st.format = st.mode === 'voting' ? '1v1' : msg.format;
        }
        if (st.mode === 'voting') st.format = '1v1';
        if (msg.durationMinutes !== undefined) {
          st.durationMinutes = parseDuration(msg.durationMinutes, st.durationMinutes);
        }
        const now = Date.now();
        const durMs = st.durationMinutes * 60_000;
        st.active = true;
        st.running = true;
        st.roundId = `PK-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
        st.startedAtMs = now;
        st.endsAtMs = now + durMs;
        st.pinkScore = 0;
        st.blueScore = 0;
        st.pinkVotes = 0;
        st.blueVotes = 0;
        st.votersByUid = {};
        st.participantScores = {};
        st.scoreVersion = 0;
        st.processedGiftTxIds = [];
        st.lastResult = null;

        this.schedulePkTimer(roomId, st.endsAtMs);
        this.persistPkState(roomId, st);

        const modeText =
          st.mode === 'gifting'
            ? `Gifting PK (${st.format === '1v1' ? '1v1' : 'Team'}) — results are based on Charm received from gifts.`
            : 'Voting PK (1 VS 1) — tap Vote under Pink or Blue to support your favorite side!';

        this.broadcastToRoom(roomId, {
          type: 'room:pk-updated',
          roomId,
          serverNow: new Date().toISOString(),
          pkState: this.getPublicPkState(roomId),
        });
        this.broadcastToRoom(roomId, {
          type: 'room:chat',
          roomId,
          message: {
            id: `pk-start-${Date.now()}`,
            senderUid: 'system',
            senderName: 'PK Referee',
            body: `${client.name} started ${modeText} (${String(st.durationMinutes).padStart(2, '0')}:00)`,
            kind: 'system',
            createdAt: new Date().toISOString(),
          },
        });
        return;
      }

      if (type === 'room:pk-end') {
        if (st.running) {
          this.finishPkRound(roomId, client.name);
        } else {
          st.active = false;
          this.persistPkState(roomId, null);
          this.broadcastToRoom(roomId, {
            type: 'room:pk-updated',
            roomId,
            serverNow: new Date().toISOString(),
            pkState: this.getPublicPkState(roomId),
          });
        }
        return;
      }
    }

    if (type === 'room:pk-join-side') {
      const roomId = client.roomId;
      const side = msg.side === 'pink' || msg.side === 'blue' ? msg.side : null;
      if (!roomId || !side) return;
      const st = this.roomPkStates.get(roomId);
      if (!st || !st.active) return;
      const userKeys = [client.publicId, client.userUid].filter(Boolean);
      const wasPink = st.pinkTeamUids.some((u) => userKeys.includes(u));
      const wasBlue = st.blueTeamUids.some((u) => userKeys.includes(u));
      const fromSide = wasPink ? 'pink' : wasBlue ? 'blue' : null;
      if (st.running && fromSide && fromSide !== side) {
        transferPkParticipantTeam(st, { userKeys, fromSide, toSide: side });
      } else {
        st.pinkTeamUids = st.pinkTeamUids.filter((u) => !userKeys.includes(u));
        st.blueTeamUids = st.blueTeamUids.filter((u) => !userKeys.includes(u));
        if (side === 'pink') st.pinkTeamUids.push(client.publicId);
        else st.blueTeamUids.push(client.publicId);
      }
      this.persistPkState(roomId, st);
      this.broadcastToRoom(roomId, {
        type: 'room:pk-updated',
        roomId,
        serverNow: new Date().toISOString(),
        pkState: this.getPublicPkState(roomId),
      });
      return;
    }

    if (type === 'room:pk-vote') {
      const roomId = client.roomId;
      const side = msg.side === 'pink' || msg.side === 'blue' ? msg.side : null;
      if (!roomId || !side) throw new Error('Invalid PK vote payload.');
      const st = this.roomPkStates.get(roomId);
      if (!st || !st.active || st.mode !== 'voting') {
        throw new Error('No active Voting PK in this room.');
      }
      if (!st.running || (st.endsAtMs !== null && Date.now() > st.endsAtMs)) {
        throw new Error('Voting opens once the host starts the Voting PK round.');
      }
      if (st.votersByUid[client.publicId] || st.votersByUid[client.userUid]) {
        throw new Error('You have already voted in this Voting PK round.');
      }
      st.votersByUid[client.publicId] = side;
      if (side === 'pink') st.pinkVotes += 1;
      else st.blueVotes += 1;
      st.pinkScore = st.pinkVotes;
      st.blueScore = st.blueVotes;
      st.scoreVersion = (st.scoreVersion || 0) + 1;
      this.persistPkState(roomId, st);

      this.broadcastToRoom(roomId, {
        type: 'room:pk-updated',
        roomId,
        serverNow: new Date().toISOString(),
        pkState: this.getPublicPkState(roomId),
        lastVote: { side, voterUid: client.publicId, voterName: client.name },
      });
      return;
    }



    // Live Voice Room Seat Emote broadcast to all room participants
    if (type === 'room:emote') {
      const roomId = client.roomId;
      if (!roomId) return;
      const emoteNumber = Math.max(1, Math.min(48, Math.floor(Number(msg.emoteNumber || 1))));
      const emoteId = typeof msg.emoteId === 'string' ? msg.emoteId.trim().slice(0, 64) : undefined;
      const stickerId = typeof msg.stickerId === 'string' ? msg.stickerId.trim().slice(0, 64) : undefined;
      const rawImageUrl = typeof msg.imageUrl === 'string' ? msg.imageUrl.trim() : '';
      const imageUrl = rawImageUrl && isSafeMediaReference(rawImageUrl, false) ? rawImageUrl : undefined;
      const label = String(msg.label || 'Emote').trim().slice(0, 40) || 'Emote';
      const symbol = String(msg.symbol || '✨').trim().slice(0, 8) || '✨';
      const rawMotion = String(msg.motion || 'bounce');
      const motion = ['bounce', 'sway', 'shake', 'pulse'].includes(rawMotion) ? rawMotion : 'bounce';
      this.broadcastToRoom(roomId, {
        type: 'room:emote',
        roomId,
        userUid: client.publicId,
        emoteNumber,
        emoteId,
        stickerId,
        imageUrl,
        label,
        symbol,
        motion,
        triggeredAt: Date.now(),
      });
      void recordTaskActionProgress(client.userUid, 'send_emote', 1).catch(() => {});
      const self = this.roomRosters.get(roomId)?.get(client.userUid);
      void awardVoiceRoomPtsAtomic({
        roomId,
        userUid: client.userUid,
        eventType: 'emote',
        vipLevel: self?.vipLevel ?? client.vipLevel,
      })
        .then((ptsRes) => {
          if (ptsRes.awardedPts > 0) {
            this.broadcastToRoom(roomId, {
              type: 'room:pts-updated',
              roomId,
              userUid: client.publicId,
              awardedPts: ptsRes.awardedPts,
              totalUserPts: ptsRes.totalUserPts,
              roomTotalPts: ptsRes.roomTotalPts,
              eventType: 'emote',
            });
          }
        })
        .catch(() => {});
      return;
    }

    // Dedicated Synced Room Video Player (YouTube Theater; Level 15+: Uploaded/Mobile Video)
    if (type === 'room:video-sync') {
      const roomId = client.roomId;
      if (!roomId) return;
      const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
      if (!room || room.status === 'closed') return;
      const isAppAdmin = isAppAdminRole(client.role);
      const canControl = isAppAdmin
        ? true
        : room.isOfficial
          ? false
          : room.ownerUid === client.userUid ||
            (Array.isArray(room.adminUids) && room.adminUids.includes(client.userUid));
      if (!canControl) {
        throw new Error('Only Room Owner or Room Admin can manage Video Room playback and playlist.');
      }

      const active = msg.active !== false;
      const rawSource = String(msg.sourceType || 'youtube');
      const sourceType = rawSource === 'uploaded' || rawSource === 'local' ? 'uploaded' : 'youtube';

      if (active && sourceType === 'uploaded' && !isAppAdmin && Number(room.roomLevel ?? 1) < 15) {
        throw new Error('Synced Uploaded Video Player unlocks at Room Level 15.');
      }

      const rawVideoUrl = typeof msg.videoUrl === 'string' ? msg.videoUrl.trim().slice(0, 600) : '';
      const rawYoutubeUrl = typeof msg.youtubeUrl === 'string' ? msg.youtubeUrl.trim().slice(0, 400) : '';
      const safeVideoUrl =
        rawVideoUrl && (isSafeMediaReference(rawVideoUrl) || rawVideoUrl.startsWith('/api/media/'))
          ? rawVideoUrl
          : null;

      const currentSettings =
        room.roomSettings && typeof room.roomSettings === 'object'
          ? { ...(room.roomSettings as Record<string, unknown>) }
          : {};
      const prevVideoState =
        currentSettings.videoState && typeof currentSettings.videoState === 'object'
          ? (currentSettings.videoState as Record<string, unknown>)
          : {};
      const safePlaylist = Array.isArray(msg.playlist)
        ? msg.playlist
            .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
            .map((item) => ({
              videoId: String(item.videoId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 20),
              title: String(item.title || 'YouTube Video').trim().slice(0, 100),
              thumbnailUrl:
                typeof item.thumbnailUrl === 'string' && isSafeMediaReference(item.thumbnailUrl)
                  ? item.thumbnailUrl
                  : '',
              addedBy: String(item.addedBy || client.name).slice(0, 60),
            }))
            .filter((item) => item.videoId.length >= 6)
            .slice(0, 50)
        : Array.isArray(prevVideoState.playlist)
          ? prevVideoState.playlist
          : [];

      const nextVideoState = active
        ? {
            active: true,
            sourceType,
            videoUrl: safeVideoUrl,
            youtubeUrl: rawYoutubeUrl || null,
            title: typeof msg.title === 'string' ? msg.title.trim().slice(0, 120) : 'Room Video Theater',
            playing: Boolean(msg.playing),
            currentTimeSec: Math.max(0, Number(msg.currentTimeSec ?? 0) || 0),
            playlist: safePlaylist,
            updatedBy: client.name,
            updatedAt: new Date().toISOString(),
          }
        : null;

      currentSettings.videoState = nextVideoState;
      await db
        .update(voiceRooms)
        .set({ roomSettings: currentSettings, updatedAt: new Date() })
        .where(eq(voiceRooms.id, roomId));

      this.broadcastToRoom(roomId, {
        type: 'room:video-sync',
        roomId,
        videoState: nextVideoState,
        active,
        sourceType,
        videoUrl: safeVideoUrl,
        youtubeUrl: rawYoutubeUrl,
        playing: Boolean(nextVideoState?.playing),
        currentTimeSec: Number(nextVideoState?.currentTimeSec ?? 0),
        title: nextVideoState?.title || '',
        playlist: safePlaylist,
        updatedBy: client.name,
        updatedAt: nextVideoState?.updatedAt || new Date().toISOString(),
      });
      return;
    }

    // Voice Room Synchronized Music Player (Owner / Room Admin / App Admin control, personal local volume)
    if (type === 'room:music-sync') {
      const roomId = client.roomId;
      if (!roomId) throw new Error('Join a room first.');

      await this.withRoomLock(roomId, async () => {
        const [room] = await db.select().from(voiceRooms).where(eq(voiceRooms.id, roomId));
        if (!room || room.status === 'closed') throw new Error('Voice room is unavailable.');
        const roster = this.roomRosters.get(roomId);
        const participant = roster?.get(client.userUid);
        const isSeatedSpeaker = participant?.seatIndex !== null && participant?.seatIndex !== undefined;
        const canControl = room.isOfficial
          ? isAppAdminRole(client.role) || isSeatedSpeaker
          : isAppAdminRole(client.role) ||
            room.ownerUid === client.userUid ||
            (Array.isArray(room.adminUids) && room.adminUids.includes(client.userUid)) ||
            isSeatedSpeaker;
        if (!canControl) {
          throw new Error('Take a seat or be a Room Host/Admin to control Room Music.');
        }

        const cfg =
          room.roomSettings && typeof room.roomSettings === 'object'
            ? { ...(room.roomSettings as Record<string, unknown>) }
            : {};
        interface RoomTrackItem {
          id: string;
          title: string;
          artist?: string | null;
          url: string;
          durationSec?: number;
          addedByName?: string;
        }
        const prevMusic =
          cfg.roomMusic && typeof cfg.roomMusic === 'object'
            ? (cfg.roomMusic as Record<string, unknown>)
            : {};
        let queue: RoomTrackItem[] = Array.isArray(prevMusic.queue)
          ? (prevMusic.queue as RoomTrackItem[]).filter((t) => t && typeof t.url === 'string' && t.id)
          : [];
        let currentTrackId: string | null =
          typeof prevMusic.currentTrackId === 'string' ? prevMusic.currentTrackId : null;
        let isPlaying = Boolean(prevMusic.isPlaying);
        let repeatMode: 'off' | 'one' | 'all' =
          prevMusic.repeatMode === 'one' || prevMusic.repeatMode === 'all' ? prevMusic.repeatMode : 'all';
        let currentTimeSec = Number.isFinite(Number(prevMusic.currentTimeSec))
          ? Math.max(0, Number(prevMusic.currentTimeSec))
          : 0;
        let startedAtMs: number | null =
          typeof prevMusic.startedAtMs === 'number' ? prevMusic.startedAtMs : null;

        const action = String(msg.action || '').trim();
        const nowMs = Date.now();
        if (action === 'add' || action === 'order') {
          const rawUrl = String(msg.url || '').trim();
          if (!rawUrl || !isSafeMediaReference(rawUrl, true)) {
            throw new Error('Upload a valid MP3/M4A/WAV/OGG/AAC audio file or HTTPS audio link.');
          }
          const title = String(msg.title || 'Room Track').trim().slice(0, 80) || 'Room Track';
          const artist =
            typeof msg.artist === 'string' && msg.artist.trim() ? msg.artist.trim().slice(0, 60) : null;
          const durationSec = Number.isFinite(Number(msg.durationSec))
            ? Math.max(0, Math.round(Number(msg.durationSec)))
            : undefined;
          const existingMatch = queue.find((t) => t.url === rawUrl && t.title === title);
          const targetTrack: RoomTrackItem = existingMatch
            ? {
                ...existingMatch,
                artist: artist ?? existingMatch.artist ?? null,
                durationSec: durationSec ?? existingMatch.durationSec,
              }
            : {
                id: `TRK-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
                title,
                artist,
                url: rawUrl,
                durationSec,
                addedByName: client.name,
              };
          if (existingMatch) {
            queue = queue.map((t) => (t.id === existingMatch.id ? targetTrack : t));
          } else {
            queue = [...queue, targetTrack].slice(-30);
          }
          if (!currentTrackId || msg.autoPlay === true) {
            currentTrackId = targetTrack.id;
            currentTimeSec = 0;
            isPlaying = msg.autoPlay !== false;
            startedAtMs = isPlaying ? nowMs : null;
          }
        } else if (action === 'play') {
          const reqTrackId = typeof msg.trackId === 'string' ? msg.trackId.trim() : '';
          if (reqTrackId && queue.some((t) => t.id === reqTrackId)) {
            if (reqTrackId !== currentTrackId) currentTimeSec = 0;
            currentTrackId = reqTrackId;
          } else if (!currentTrackId && queue.length > 0) {
            currentTrackId = queue[0].id;
          }
          if (msg.currentTimeSec !== undefined && Number.isFinite(Number(msg.currentTimeSec))) {
            currentTimeSec = Math.max(0, Number(msg.currentTimeSec));
          }
          if (currentTrackId) {
            isPlaying = true;
            startedAtMs = nowMs - Math.round(currentTimeSec * 1000);
          }
        } else if (action === 'pause') {
          if (msg.currentTimeSec !== undefined && Number.isFinite(Number(msg.currentTimeSec))) {
            currentTimeSec = Math.max(0, Number(msg.currentTimeSec));
          } else if (isPlaying && startedAtMs) {
            currentTimeSec = Math.max(0, (nowMs - startedAtMs) / 1000);
          }
          isPlaying = false;
          startedAtMs = null;
        } else if (action === 'seek') {
          const parsedSeek = Number(msg.currentTimeSec);
          currentTimeSec = Number.isFinite(parsedSeek) ? Math.max(0, parsedSeek) : 0;
          startedAtMs = isPlaying ? nowMs - Math.round(currentTimeSec * 1000) : null;
        } else if (action === 'set_repeat') {
          const nextMode = String(msg.repeatMode || '').trim();
          repeatMode =
            nextMode === 'off' || nextMode === 'one' || nextMode === 'all'
              ? nextMode
              : repeatMode === 'all'
                ? 'one'
                : repeatMode === 'one'
                  ? 'off'
                  : 'all';
        } else if (action === 'next' || action === 'prev') {
          if (queue.length > 0) {
            const curIdx = queue.findIndex((t) => t.id === currentTrackId);
            if (action === 'next' && repeatMode === 'one' && curIdx >= 0 && msg.autoAdvance) {
              currentTimeSec = 0;
              isPlaying = true;
              startedAtMs = nowMs;
            } else {
              const nextIdx =
                action === 'next'
                  ? curIdx >= 0
                    ? (curIdx + 1) % queue.length
                    : 0
                  : curIdx > 0
                    ? curIdx - 1
                    : queue.length - 1;
              currentTrackId = queue[nextIdx].id;
              currentTimeSec = 0;
              isPlaying = true;
              startedAtMs = nowMs;
            }
          }
        } else if (action === 'stop') {
          isPlaying = false;
          currentTimeSec = 0;
          startedAtMs = null;
        } else if (action === 'remove') {
          const reqTrackId = typeof msg.trackId === 'string' ? msg.trackId.trim() : '';
          queue = queue.filter((t) => t.id !== reqTrackId);
          if (currentTrackId === reqTrackId) {
            currentTrackId = queue[0]?.id ?? null;
            currentTimeSec = 0;
            isPlaying = false;
            startedAtMs = null;
          }
        }

        const roomMusic = {
          queue,
          currentTrackId,
          isPlaying,
          repeatMode,
          currentTimeSec,
          startedAtMs,
          updatedAt: new Date().toISOString(),
          updatedBy: client.name,
        };
        cfg.roomMusic = roomMusic;
        const [updated] = await db
          .update(voiceRooms)
          .set({ roomSettings: cfg, updatedAt: new Date() })
          .where(eq(voiceRooms.id, roomId))
          .returning();
        if (updated) this.setVoiceRoomCache(updated);
        this.broadcastToRoom(roomId, {
          type: 'room:music-updated',
          roomId,
          roomMusic,
        });
      });
      return;
    }

    // ------------------------------------------------------------------
    // 2. PRIVATE REAL-TIME DM CHAT
    // ------------------------------------------------------------------
    if (type === 'dm:typing') {
      const rawRecipient = String(msg.recipientUid || '').trim();
      if (!rawRecipient) return;
      const resolvedRecipient = await this.resolveTargetInternalUid(rawRecipient);
      const recipientUid = resolvedRecipient?.uid || rawRecipient;
      if (!recipientUid || recipientUid === client.userUid) return;
      if (await isBlockedBetween(client.userUid, recipientUid).catch(() => false)) return;
      this.sendToUser(recipientUid, {
        type: 'dm:typing',
        fromPublicId: client.publicId,
        isTyping: Boolean(msg.isTyping),
      });
      return;
    }

    if (type === 'dm:delete') {
      const messageId = Math.floor(Number(msg.messageId));
      const deleted = await deleteDmMessageAtomic({
        messageId,
        actorUid: client.userUid,
      });
      const payload = {
        type: 'dm:deleted',
        messageId: String(deleted.id),
        threadId: deleted.threadId,
      };
      this.sendToUser(deleted.senderUid, payload);
      if (deleted.recipientUid) {
        this.sendToUser(deleted.recipientUid, payload);
      }
      return;
    }

    if (type === 'dm:send') {
      await assertUserNotBanned(client.userUid, ['chat', 'complete']);
      const rawRecipient = String(msg.recipientUid || '').trim();
      const imageUrl = validateSafeChatImageUrl(msg.audioUrl || msg.imageUrl);
      const rawBody = String(msg.body || '').trim().slice(0, 1500);
      const rawKind = String(msg.kind || '');
      const allowedKinds = ['chat', 'photo', 'voice', 'emote', 'sticker', 'gif', 'gift', 'room_invite', 'game_invite'];
      const kind = allowedKinds.includes(rawKind)
        ? rawKind
        : msg.audioUrl && imageUrl
          ? 'voice'
          : imageUrl
            ? 'photo'
            : rawBody.startsWith('[[STICKER:')
              ? 'sticker'
              : rawBody.startsWith('[[ROOM_INVITE:')
                ? 'room_invite'
                : rawBody.startsWith('[[GAME_INVITE:')
                  ? 'game_invite'
                  : 'chat';
      const audioDurationSec =
        kind === 'voice'
          ? Math.max(1, Math.min(300, Math.round(Number(msg.audioDurationSec || 1))))
          : undefined;
      const replyInput =
        msg.replyTo && typeof msg.replyTo === 'object'
          ? {
              id: String((msg.replyTo as Record<string, unknown>).id || '').slice(0, 64),
              senderName: String((msg.replyTo as Record<string, unknown>).senderName || 'Player').slice(0, 48),
              text: String((msg.replyTo as Record<string, unknown>).text || '').slice(0, 140),
            }
          : null;
      const replyTo = replyInput && replyInput.id && replyInput.text ? replyInput : null;
      const plainBody =
        kind === 'voice'
          ? JSON.stringify({ durationSec: audioDurationSec || 1 })
          : rawBody || (imageUrl ? '📷 Photo' : '');
      if (!rawRecipient || (!plainBody && !imageUrl)) return;
      const resolvedRecipient = await this.resolveTargetInternalUid(rawRecipient);
      const recipientUid = resolvedRecipient?.uid || rawRecipient;
      const recipientPublicId = resolvedRecipient?.publicId || rawRecipient;

      if (recipientUid === client.userUid) {
        throw new Error('You cannot send a direct message to yourself.');
      }
      if (await isBlockedBetween(client.userUid, recipientUid)) {
        throw new Error('Cannot message this user because a block is active.');
      }
      const encodedBody = encodeDmBodyWithReply(plainBody, replyTo);
      const threadId = makeDmThreadId(client.userUid, recipientUid);
      const [saved] = await db
        .insert(messages)
        .values({
          scope: 'dm',
          threadId,
          senderUid: client.userUid,
          recipientUid,
          body: encodedBody,
          imageUrl,
          kind,
        })
        .returning();

      const parsedOut = parseDmBodyWithReply(saved.body);
      const payload = {
        type: 'dm:message',
        message: {
          ...saved,
          body: kind === 'voice' ? `🎤 Voice note (${audioDurationSec || 1}s)` : parsedOut.text,
          replyTo: parsedOut.replyTo,
          deleted: false,
          audioUrl: kind === 'voice' ? saved.imageUrl : null,
          ...(audioDurationSec !== undefined ? { audioDurationSec } : {}),
          senderUid: client.publicId,
          recipientUid: recipientPublicId,
          senderName: client.name,
          senderPublicId: client.publicId,
          recipientPublicId,
          status: 'delivered',
          readAt: saved.readAt ? new Date(saved.readAt).toISOString() : null,
        },
      };
      this.sendToUser(client.userUid, payload);
      this.sendToUser(recipientUid, payload);
      void recordTaskActionProgress(client.userUid, 'send_dm', 1).catch(() => {});
      return;
    }

    // ------------------------------------------------------------------
    // 3. SERVER-AUTHORITATIVE MULTIPLAYER GAMES
    // ------------------------------------------------------------------
    if (type === 'game:matchmake') {
      const gameType = String(msg.gameType || 'carrom') as MultiplayerGameType;
      const match = this.gameEngine.findOrCreateMatchmaking(
        {
          uid: client.userUid,
          publicId: client.publicId,
          name: client.name,
          photoUrl: client.photoUrl,
          vipLevel: client.vipLevel,
        },
        gameType
      );
      this.broadcastMatchSync(match.id);
      return;
    }

    if (type === 'game:create') {
      const gameType = String(msg.gameType || 'carrom') as MultiplayerGameType;
      const maxPlayers = typeof msg.maxPlayers === 'number' ? msg.maxPlayers : undefined;
      const match = this.gameEngine.createMatch(
        {
          uid: client.userUid,
          publicId: client.publicId,
          name: client.name,
          photoUrl: client.photoUrl,
          vipLevel: client.vipLevel,
        },
        gameType,
        { maxPlayers }
      );
      this.broadcastMatchSync(match.id);
      return;
    }

    if (type === 'game:join') {
      const matchId = String(msg.matchId || '');
      const match = this.gameEngine.joinMatch(matchId, {
        uid: client.userUid,
        publicId: client.publicId,
        name: client.name,
        photoUrl: client.photoUrl,
        vipLevel: client.vipLevel,
      });
      this.broadcastMatchSync(match.id);
      return;
    }

    if (type === 'game:leave') {
      const requestedMatchId = typeof msg.matchId === 'string' ? msg.matchId : undefined;
      const res = await this.gameEngine.leaveMatch(client.userUid, requestedMatchId);
      const leftId = res.leftMatchId || requestedMatchId || null;
      if (leftId) {
        const peerMap = this.gameVoicePeers.get(leftId);
        if (peerMap) {
          peerMap.delete(client.userUid);
          const peers = Array.from(peerMap.values());
          for (const p of res.match?.players || []) {
            this.sendToUser(p.uid, { type: 'game:voice-peers', matchId: leftId, peers });
          }
          if (peerMap.size === 0) this.gameVoicePeers.delete(leftId);
        }
      }
      this.sendToSocket(client.ws, {
        type: 'game:left',
        matchId: leftId,
      });
      if (res.match) {
        this.broadcastMatchSync(res.match.id);
      }
      if (res.reward && res.reward.pointsAwarded > 0) {
        this.sendToUser(res.reward.winnerUid, {
          type: 'game:reward-awarded',
          ...res.reward,
        });
        this.broadcastAll({ type: 'rankings:updated', reason: 'game_win', pointsAwarded: res.reward.pointsAwarded });
      }
      return;
    }

    if (type === 'game:chat') {
      await assertUserNotBanned(client.userUid, ['chat', 'complete']);
      const matchId = String(msg.matchId || '');
      const match = this.gameEngine.addChatMessage(matchId, client.userUid, String(msg.text || ''));
      this.broadcastMatchSync(match.id);
      return;
    }

    // In-Game Live WebRTC Voice Chat
    if (type === 'game:voice-join' || type === 'game:voice-leave' || type === 'game:voice-mute') {
      const matchId = String(msg.matchId || '').trim();
      const match = this.gameEngine.getMatch(matchId);
      if (!match) return;
      if (!match.players.some((p) => p.uid === client.userUid)) return;

      if (!this.gameVoicePeers.has(matchId)) {
        this.gameVoicePeers.set(matchId, new Map());
      }
      const peerMap = this.gameVoicePeers.get(matchId)!;

      if (type === 'game:voice-leave') {
        peerMap.delete(client.userUid);
      } else {
        if (type === 'game:voice-join' || msg.muted === false) {
          await assertUserNotBanned(client.userUid, ['mic', 'complete']);
        }
        peerMap.set(client.userUid, {
          publicId: client.publicId,
          name: client.name,
          muted: Boolean(msg.muted ?? false),
        });
      }

      const peers = Array.from(peerMap.values());
      for (const p of match.players) {
        this.sendToUser(p.uid, { type: 'game:voice-peers', matchId, peers });
      }
      return;
    }

    if (type === 'game:rtc-offer' || type === 'game:rtc-answer' || type === 'game:rtc-ice-candidate') {
      const matchId = String(msg.matchId || '').trim();
      const match = this.gameEngine.getMatch(matchId);
      if (!match) return;
      const resolvedTarget = await this.resolveTargetInternalUid(String(msg.targetUid || ''));
      const targetUid = resolvedTarget?.uid || '';
      if (!targetUid) return;
      if (!match.players.some((p) => p.uid === client.userUid) || !match.players.some((p) => p.uid === targetUid)) {
        return;
      }
      this.sendToUser(targetUid, {
        type,
        matchId,
        fromUid: client.publicId,
        fromName: client.name,
        sdp: msg.sdp,
        candidate: msg.candidate,
      });
      return;
    }

    if (type === 'game:invite') {
      const resolvedTarget = await this.resolveTargetInternalUid(String(msg.targetUid || ''));
      const targetUid = resolvedTarget?.uid || '';
      if (!targetUid) throw new Error('Target user not found.');
      const targetView = await getFullUserView(targetUid).catch(() => null);
      const gameType = String(msg.gameType || 'chess') as MultiplayerGameType;
      const matchId = typeof msg.matchId === 'string' && msg.matchId.trim() ? msg.matchId.trim() : undefined;
      const maxPlayers = typeof msg.maxPlayers === 'number' ? msg.maxPlayers : undefined;

      const { invite, match, deduplicated } = this.gameEngine.createInvite({
        from: {
          uid: client.userUid,
          publicId: client.publicId,
          name: client.name,
          photoUrl: client.photoUrl,
          vipLevel: client.vipLevel,
        },
        to: {
          uid: targetUid,
          publicId: targetView?.publicId || resolvedTarget?.publicId || String(msg.targetUid || targetUid),
          name: targetView?.name || String(msg.targetName || 'Opponent'),
          photoUrl: targetView?.photoUrl ?? null,
        },
        gameType,
        matchId,
        maxPlayers,
      });

      this.sendToUser(client.userUid, {
        type: 'game:invite-sent',
        inviteId: invite.inviteId,
        matchId: match.id,
        matchCode: match.code,
        gameType: match.gameType,
        toUid: invite.toPublicId,
        toName: invite.toName,
        toPhotoUrl: invite.toPhotoUrl,
        deduplicated,
      });
      this.broadcastMatchSync(match.id);

      this.sendToUser(targetUid, {
        type: 'game:invited',
        inviteId: invite.inviteId,
        matchId: match.id,
        matchCode: match.code,
        gameType: match.gameType,
        fromUid: invite.fromPublicId,
        fromName: invite.fromName,
        fromPhotoUrl: invite.fromPhotoUrl,
        createdAt: invite.createdAt,
      });
      return;
    }

    if (type === 'game:invite-accept') {
      const inviteId = String(msg.inviteId || '').trim();
      if (!inviteId) throw new Error('Missing inviteId.');
      const { invite, match } = this.gameEngine.acceptInvite(inviteId, {
        uid: client.userUid,
        publicId: client.publicId,
        name: client.name,
        photoUrl: client.photoUrl,
        vipLevel: client.vipLevel,
      });
      const acceptedPayload = {
        type: 'game:invite-accepted',
        inviteId: invite.inviteId,
        matchId: match.id,
        gameType: match.gameType,
        acceptedByUid: client.publicId,
        acceptedByName: client.name,
      };
      this.sendToUser(invite.fromUid, acceptedPayload);
      this.sendToUser(invite.toUid, acceptedPayload);
      this.broadcastMatchSync(match.id);
      return;
    }

    if (type === 'game:invite-decline') {
      const inviteId = String(msg.inviteId || '').trim();
      if (!inviteId) throw new Error('Missing inviteId.');
      const { invite, match } = this.gameEngine.declineInvite(inviteId, client.userUid);
      const declinedPayload = {
        type: 'game:invite-declined',
        inviteId: invite.inviteId,
        matchId: invite.matchId,
        gameType: invite.gameType,
        declinedByUid: client.publicId,
        declinedByName: client.name,
      };
      this.sendToUser(invite.fromUid, declinedPayload);
      this.sendToUser(invite.toUid, declinedPayload);
      if (match) {
        this.broadcastMatchSync(match.id);
      }
      return;
    }

    if (type === 'game:invite-cancel') {
      const inviteIdOrMatchId = String(msg.inviteId || msg.matchId || '').trim();
      if (!inviteIdOrMatchId) throw new Error('Missing inviteId or matchId.');
      const { invite, match } = this.gameEngine.cancelInvite(inviteIdOrMatchId, client.userUid);
      if (invite) {
        const cancelPayload = {
          type: 'game:invite-cancelled',
          inviteId: invite.inviteId,
          matchId: invite.matchId,
          gameType: invite.gameType,
          cancelledByName: client.name,
        };
        this.sendToUser(invite.fromUid, cancelPayload);
        this.sendToUser(invite.toUid, cancelPayload);
      }
      if (match) {
        this.broadcastMatchSync(match.id);
      } else {
        this.sendToUser(client.userUid, { type: 'game:left', matchId: invite?.matchId || inviteIdOrMatchId });
      }
      return;
    }

    if (type === 'game:start') {
      const matchId = String(msg.matchId || '');
      const match = this.gameEngine.startMatch(matchId, client.userUid);
      this.broadcastMatchSync(match.id);
      return;
    }

    if (type === 'game:rematch') {
      const matchId = String(msg.matchId || '');
      const res = this.gameEngine.requestRematch(matchId, client.userUid);
      this.broadcastMatchSync(res.match.id);
      return;
    }

    if (type === 'game:action') {
      const matchId = String(msg.matchId || '');
      const result = await this.gameEngine.handleAction(
        matchId,
        client.userUid,
        (msg.action as Record<string, unknown>) || {}
      );
      this.broadcastMatchSync(result.match.id);
      if (result.reward && result.reward.pointsAwarded > 0) {
        for (const p of result.match.players) {
          this.sendToUser(p.uid, {
            type: 'game:reward-awarded',
            ...result.reward,
          });
        }
        this.broadcastAll({
          type: 'rankings:updated',
          reason: 'game_win',
          winnerUid: result.reward.winnerPublicId,
          pointsAwarded: result.reward.pointsAwarded,
        });
      }
      return;
    }
  }
}
