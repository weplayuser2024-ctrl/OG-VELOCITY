import crypto from 'crypto';
import { eq, sql } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import { gameMatches, profiles, rankings, walletTransactions, wallets } from '../src/db/schema.ts';
import { invalidateUserViewCache, recordTaskActionProgress } from '../src/db/repository.ts';
import {
  applyChessMove,
  createInitialChessState,
  type ChessColor,
  type ChessState,
} from '../src/utils/chessEngine.ts';
import {
  CARROM_BASELINE_MAX_X,
  CARROM_BASELINE_MIN_X,
  CARROM_BOARD_SIZE,
  CARROM_COUNTDOWN_MS,
  CARROM_MAX_SHOT_SPEED,
  CARROM_MIN_SHOT_SPEED,
  buildInitialCarromRack,
  findCenterReturnSpot,
  findNearestValidStrikerX,
  getBaselineYForSide,
  simulateCarromShot,
  type CarromDiscSnapshotData,
} from '../src/utils/carromPhysics.ts';

export type MultiplayerGameType = 'chess' | 'carrom' | 'pool' | 'ludo';

export const GAME_WIN_REWARD_PTS = 170;

export interface GamePlayer {
  uid: string;
  publicId: string;
  name: string;
  photoUrl?: string | null;
  vipLevel: number;
  score: number;
  connected: boolean;
  ready: boolean;
  rematchRequested?: boolean;
  chessColor?: ChessColor;
  carromSide?: 'white' | 'black';
  poolGroup?: 'solids' | 'stripes' | null;
  ludoColor?: 'red' | 'green' | 'yellow' | 'blue';
  ludoTokens?: number[]; // 4 tokens: -1 = yard, 0..50 = loop progress, 51..55 = home stretch, 56 = home
}

export interface PendingGameInvite {
  inviteId: string;
  matchId: string;
  matchCode: string;
  gameType: MultiplayerGameType;
  fromUid: string;
  fromPublicId: string;
  fromName: string;
  fromPhotoUrl: string | null;
  toUid: string;
  toPublicId: string;
  toName: string;
  toPhotoUrl: string | null;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired';
  createdAt: number;
}

export interface GameChatMessage {
  id: string;
  senderUid: string;
  senderName: string;
  vipLevel: number;
  text: string;
  createdAt: number;
}

export interface CarromDiscSnapshot {
  id?: string;
  x: number;
  y: number;
  color: 'white' | 'black' | 'queen' | 'striker';
  pocketed: boolean;
}

export interface CarromShotRelay {
  seq: number;
  shooterUid: string;
  shooterPublicId: string;
  shooterSide: 'white' | 'black';
  strikerX: number;
  strikerY: number;
  vx: number;
  vy: number;
  simTicks: number;
  ts: number;
}

export interface PoolBallSnapshot {
  num: number;
  x: number;
  y: number;
  pocketed: boolean;
}

export interface PoolShotRelay {
  seq: number;
  shooterUid: string;
  shooterPublicId: string;
  angle: number;
  power: number;
  spinX: number;
  spinY: number;
  cueX: number;
  cueY: number;
  ts: number;
}

export interface GameRewardResult {
  matchId: string;
  gameType: MultiplayerGameType;
  winnerUid: string;
  winnerPublicId: string;
  winnerName: string;
  pointsAwarded: number;
  alreadyGranted: boolean;
}

export interface LiveMatchRoom {
  id: string;
  code: string;
  gameType: MultiplayerGameType;
  hostUid: string;
  status: 'lobby' | 'waiting' | 'playing' | 'finished';
  players: GamePlayer[];
  maxPlayers: number;
  turnIndex: number;
  winnerUid: string | null;
  isDraw: boolean;
  finishReason: string | null;
  rewardGranted: boolean;
  rewardPoints: number;
  roundNumber: number;
  createdAt: number;
  startedAt: number | null;
  chatMessages: GameChatMessage[];
  pendingInviteId: string | null;
  invitedOpponent: {
    uid: string;
    publicId: string;
    name: string;
    photoUrl: string | null;
  } | null;
  // Chess state (100% server-authoritative)
  chessState?: ChessState;
  // Carrom state (100% server-authoritative deterministic physics)
  carromDiscs?: CarromDiscSnapshot[];
  carromPreShotDiscs?: CarromDiscSnapshot[];
  carromLastShot?: CarromShotRelay | null;
  carromLastEvent?: string | null;
  carromFouls?: Record<string, number>;
  carromCountdownEndsAt?: number | null;
  carromShotLockedUntil?: number | null;
  carromQueenState?: 'on_board' | 'pending_cover' | 'covered';
  carromQueenOwnerUid?: string | null;
  carromStrikerX?: number;
  // 8-Ball Pool state
  poolBalls?: PoolBallSnapshot[];
  poolLastShot?: PoolShotRelay | null;
  poolShotPending?: boolean;
  poolLastEvent?: string | null;
  poolPocketedSolids?: number[];
  poolPocketedStripes?: number[];
  // Ludo state (100% server-authoritative)
  ludoDice?: number | null;
  ludoMustRoll?: boolean;
  ludoLastEvent?: string | null;
}

function normalizeGameType(raw: unknown): MultiplayerGameType {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'chess') return 'chess';
  if (s === 'pool' || s === '8ball' || s === '8-ball') return 'pool';
  if (s === 'ludo') return 'ludo';
  return 'carrom';
}

function buildInitialCarromDiscs(): CarromDiscSnapshot[] {
  return buildInitialCarromRack();
}

function buildInitialPoolBalls(): PoolBallSnapshot[] {
  const H = 310;
  const list: PoolBallSnapshot[] = [
    { num: 0, x: 146, y: H / 2, pocketed: false },
  ];
  // Standard 8-Ball rack order (1 at apex, 8 in center, solid & stripe in rear corners)
  const rackNums = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15];
  let idx = 0;
  const startX = 392;
  const startY = H / 2;
  const r = 8.6;
  for (let col = 0; col < 5; col++) {
    for (let row = 0; row <= col; row++) {
      const num = rackNums[idx++];
      if (num === undefined) continue;
      list.push({
        num,
        x: Number((startX + col * (r * 1.82)).toFixed(2)),
        y: Number((startY + (row - col / 2) * (r * 2.06)).toFixed(2)),
        pocketed: false,
      });
    }
  }
  return list;
}

function getIsoWeekKey(now: Date): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `weekly-${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function getMonthKey(now: Date): string {
  return `monthly-${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

export class AuthoritativeGameEngine {
  private matches = new Map<string, LiveMatchRoom>();
  private userToMatch = new Map<string, string>();
  private invites = new Map<string, PendingGameInvite>();
  private lastActionByUser = new Map<string, number>();

  constructor() {
    const gcTimer = setInterval(() => this.pruneStaleState(), 5 * 60_000);
    gcTimer.unref?.();
  }

  private pruneStaleState() {
    const now = Date.now();
    for (const [invId, inv] of this.invites.entries()) {
      if (inv.status === 'pending' && now - inv.createdAt > 10 * 60_000) {
        inv.status = 'expired';
      }
      if (inv.status !== 'pending' && now - inv.createdAt > 15 * 60_000) {
        this.invites.delete(invId);
      }
    }
    for (const [matchId, m] of this.matches.entries()) {
      const refTime = m.startedAt || m.createdAt;
      const allDisconnected = m.players.every((p) => !p.connected);
      const isStaleFinished = m.status === 'finished' && now - refTime > 30 * 60_000;
      const isStaleIdle = m.status !== 'playing' && now - refTime > 30 * 60_000;
      const isAbandonedPlaying = m.status === 'playing' && allDisconnected && now - refTime > 20 * 60_000;
      if (isStaleFinished || isStaleIdle || isAbandonedPlaying) {
        for (const p of m.players) {
          if (this.userToMatch.get(p.uid) === matchId) {
            this.userToMatch.delete(p.uid);
          }
        }
        this.matches.delete(matchId);
      }
    }
    for (const [uid, ts] of this.lastActionByUser.entries()) {
      if (now - ts > 10 * 60_000) {
        this.lastActionByUser.delete(uid);
      }
    }
  }

  private checkRateLimit(uid: string, minMs = 90): boolean {
    const now = Date.now();
    const prev = this.lastActionByUser.get(uid) ?? 0;
    if (now - prev < minMs) return false;
    this.lastActionByUser.set(uid, now);
    return true;
  }

  public listMatches(gameType?: MultiplayerGameType) {
    const list: Array<{
      id: string;
      code: string;
      gameType: MultiplayerGameType;
      hostUid: string;
      status: string;
      playerCount: number;
      maxPlayers: number;
      players: Array<{ uid: string; publicId: string; name: string; vipLevel: number; score: number }>;
    }> = [];
    for (const m of this.matches.values()) {
      if (gameType && m.gameType !== gameType) continue;
      if (m.status === 'finished') continue;
      const uidToPublic = new Map(m.players.map((p) => [p.uid, p.publicId]));
      list.push({
        id: m.id,
        code: m.code,
        gameType: m.gameType,
        hostUid: uidToPublic.get(m.hostUid) || m.hostUid,
        status: m.status,
        playerCount: m.players.length,
        maxPlayers: m.maxPlayers,
        players: m.players.map((p) => ({
          uid: p.publicId,
          publicId: p.publicId,
          name: p.name,
          vipLevel: p.vipLevel ?? 0,
          score: p.score,
        })),
      });
    }
    return list;
  }

  public getUserActiveGameActivity(uid: string): {
    gameType: MultiplayerGameType;
    gameLabel: string;
    matchId: string;
    matchCode: string;
    status: string;
    joinable: boolean;
  } | null {
    const labelMap: Record<string, string> = {
      ludo: 'Ludo',
      chess: 'Chess',
      carrom: 'Carrom',
      pool: '8 Ball Pool',
      '8ball': '8 Ball Pool',
      '8-ball-pool': '8 Ball Pool',
      snakes: 'Snakes & Ladders',
      tic_tac_toe: 'Tic Tac Toe',
      uno: 'UNO',
      draw: 'Draw & Guess',
    };
    for (const m of this.matches.values()) {
      if (m.status === 'finished') continue;
      if (m.players.some((p) => p.uid === uid)) {
        const rawType = String(m.gameType || '');
        const niceLabel =
          labelMap[rawType.toLowerCase()] ||
          rawType
            .replace(/[_-]+/g, ' ')
            .replace(/\b\w/g, (c) => c.toUpperCase());
        return {
          gameType: m.gameType,
          gameLabel: niceLabel,
          matchId: m.id,
          matchCode: m.code,
          status: m.status,
          joinable: m.status === 'waiting' && m.players.length < m.maxPlayers,
        };
      }
    }
    return null;
  }

  public getPendingInvitesForUser(uid: string): PendingGameInvite[] {
    const now = Date.now();
    const result: PendingGameInvite[] = [];
    for (const inv of this.invites.values()) {
      if (inv.status === 'pending' && now - inv.createdAt > 10 * 60_000) {
        inv.status = 'expired';
        continue;
      }
      if (inv.status === 'pending' && (inv.toUid === uid || inv.fromUid === uid)) {
        result.push(inv);
      }
    }
    return result;
  }

  public createMatch(
    player: { uid: string; publicId: string; name: string; photoUrl?: string | null; vipLevel?: number },
    rawGameType: MultiplayerGameType,
    opts?: { maxPlayers?: number }
  ): LiveMatchRoom {
    const gameType = normalizeGameType(rawGameType);
    // Clean up any stale unstarted solo lobby hosted by this player to prevent duplicate sessions
    const existingId = this.userToMatch.get(player.uid);
    if (existingId) {
      const existing = this.matches.get(existingId);
      if (existing && (existing.status === 'lobby' || existing.status === 'waiting' || existing.status === 'finished')) {
        if (existing.pendingInviteId) {
          const oldInv = this.invites.get(existing.pendingInviteId);
          if (oldInv && oldInv.status === 'pending') oldInv.status = 'cancelled';
        }
        if (existing.players.length <= 1 || existing.status === 'finished') {
          this.matches.delete(existing.id);
          this.userToMatch.delete(player.uid);
        }
      }
    }

    const maxPlayers =
      gameType === 'chess' || gameType === 'pool'
        ? 2
        : Math.max(2, Math.min(4, Number(opts?.maxPlayers || 2)));

    const id = `GM-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const code = String(1000 + crypto.randomInt(0, 8999));
    const match: LiveMatchRoom = {
      id,
      code,
      gameType,
      hostUid: player.uid,
      status: 'lobby',
      players: [
        {
          uid: player.uid,
          publicId: player.publicId,
          name: player.name,
          photoUrl: player.photoUrl ?? null,
          vipLevel: Number(player.vipLevel ?? 0),
          score: 0,
          connected: true,
          ready: true,
          rematchRequested: false,
        },
      ],
      maxPlayers,
      turnIndex: 0,
      winnerUid: null,
      isDraw: false,
      finishReason: null,
      rewardGranted: false,
      rewardPoints: GAME_WIN_REWARD_PTS,
      roundNumber: 1,
      createdAt: Date.now(),
      startedAt: null,
      chatMessages: [],
      pendingInviteId: null,
      invitedOpponent: null,
    };
    this.matches.set(id, match);
    this.userToMatch.set(player.uid, id);
    return match;
  }

  public createInvite(params: {
    from: { uid: string; publicId: string; name: string; photoUrl?: string | null; vipLevel?: number };
    to: { uid: string; publicId: string; name: string; photoUrl?: string | null };
    gameType: MultiplayerGameType;
    matchId?: string;
    maxPlayers?: number;
  }): { invite: PendingGameInvite; match: LiveMatchRoom; deduplicated: boolean } {
    const gameType = normalizeGameType(params.gameType);
    if (params.from.uid === params.to.uid) {
      throw new Error('You cannot invite yourself to a multiplayer match.');
    }

    // Prevent duplicate pending invites between the same pair for the same game
    const now = Date.now();
    for (const inv of this.invites.values()) {
      if (
        inv.status === 'pending' &&
        now - inv.createdAt < 10 * 60_000 &&
        inv.fromUid === params.from.uid &&
        inv.toUid === params.to.uid &&
        inv.gameType === gameType
      ) {
        const existingMatch = this.matches.get(inv.matchId);
        if (existingMatch && (existingMatch.status === 'waiting' || existingMatch.status === 'lobby')) {
          return { invite: inv, match: existingMatch, deduplicated: true };
        }
      }
    }

    // Reuse existing waiting/lobby match if requested and valid, else create a fresh waiting room
    let match: LiveMatchRoom | null = params.matchId ? this.matches.get(params.matchId) || null : null;
    if (
      !match ||
      match.hostUid !== params.from.uid ||
      match.gameType !== gameType ||
      (match.status !== 'lobby' && match.status !== 'waiting')
    ) {
      match = this.createMatch(params.from, gameType, { maxPlayers: params.maxPlayers });
    }

    if (match.players.some((p) => p.uid === params.to.uid)) {
      throw new Error(`${params.to.name} is already inside this match.`);
    }

    // Cancel any previous pending invite on this match before issuing a new one
    if (match.pendingInviteId) {
      const prevInv = this.invites.get(match.pendingInviteId);
      if (prevInv && prevInv.status === 'pending') {
        prevInv.status = 'cancelled';
      }
    }

    const inviteId = `GINV-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    const invite: PendingGameInvite = {
      inviteId,
      matchId: match.id,
      matchCode: match.code,
      gameType,
      fromUid: params.from.uid,
      fromPublicId: params.from.publicId,
      fromName: params.from.name,
      fromPhotoUrl: params.from.photoUrl ?? null,
      toUid: params.to.uid,
      toPublicId: params.to.publicId,
      toName: params.to.name,
      toPhotoUrl: params.to.photoUrl ?? null,
      status: 'pending',
      createdAt: now,
    };

    this.invites.set(inviteId, invite);
    match.status = 'waiting';
    match.pendingInviteId = inviteId;
    match.invitedOpponent = {
      uid: params.to.uid,
      publicId: params.to.publicId,
      name: params.to.name,
      photoUrl: params.to.photoUrl ?? null,
    };
    return { invite, match, deduplicated: false };
  }

  public acceptInvite(
    inviteId: string,
    acceptor: { uid: string; publicId: string; name: string; photoUrl?: string | null; vipLevel?: number }
  ): { invite: PendingGameInvite; match: LiveMatchRoom; autoStarted: boolean } {
    const invite = this.invites.get(inviteId);
    if (!invite) throw new Error('Game invitation not found or expired.');
    if (invite.toUid !== acceptor.uid) {
      throw new Error('This invitation was sent to another player.');
    }
    if (invite.status !== 'pending') {
      throw new Error(`Invitation is no longer active (${invite.status}).`);
    }

    const match = this.matches.get(invite.matchId);
    if (!match || match.status === 'finished') {
      invite.status = 'expired';
      throw new Error('The invited game lobby is no longer available.');
    }

    // Prevent duplicate concurrent match membership for acceptor
    const prevMatchId = this.userToMatch.get(acceptor.uid);
    if (prevMatchId && prevMatchId !== match.id) {
      const prevMatch = this.matches.get(prevMatchId);
      if (prevMatch && (prevMatch.status === 'lobby' || prevMatch.status === 'waiting' || prevMatch.status === 'finished')) {
        if (prevMatch.players.length <= 1 || prevMatch.status === 'finished') {
          this.matches.delete(prevMatch.id);
        }
      }
      this.userToMatch.delete(acceptor.uid);
    }

    invite.status = 'accepted';
    match.pendingInviteId = null;
    match.invitedOpponent = null;

    if (!match.players.some((p) => p.uid === acceptor.uid)) {
      if (match.players.length >= match.maxPlayers) {
        throw new Error('Match lobby is already full.');
      }
      match.players.push({
        uid: acceptor.uid,
        publicId: acceptor.publicId,
        name: acceptor.name,
        photoUrl: acceptor.photoUrl ?? null,
        vipLevel: Number(acceptor.vipLevel ?? 0),
        score: 0,
        connected: true,
        ready: true,
        rematchRequested: false,
      });
    } else {
      const existing = match.players.find((p) => p.uid === acceptor.uid)!;
      existing.connected = true;
      existing.ready = true;
    }
    this.userToMatch.set(acceptor.uid, match.id);

    // Start ONLY when both players are genuinely connected and ready
    let autoStarted = false;
    const connectedReady = match.players.filter((p) => p.connected && p.ready);
    if (connectedReady.length >= 2 && match.status !== 'playing') {
      this.initializeAndStartMatch(match);
      autoStarted = true;
    }

    return { invite, match, autoStarted };
  }

  public declineInvite(
    inviteId: string,
    actorUid: string
  ): { invite: PendingGameInvite; match: LiveMatchRoom | null } {
    const invite = this.invites.get(inviteId);
    if (!invite) throw new Error('Invitation not found.');
    if (invite.toUid !== actorUid) throw new Error('Only the invited player can decline.');
    if (invite.status !== 'pending') {
      return { invite, match: this.matches.get(invite.matchId) || null };
    }
    invite.status = 'declined';
    const match = this.matches.get(invite.matchId) || null;
    if (match) {
      match.pendingInviteId = null;
      match.invitedOpponent = null;
      if (match.status === 'waiting' && match.players.length <= 1) {
        match.status = 'lobby';
      }
    }
    return { invite, match };
  }

  public cancelInvite(
    inviteIdOrMatchId: string,
    actorUid: string
  ): { invite: PendingGameInvite | null; match: LiveMatchRoom | null } {
    let invite = this.invites.get(inviteIdOrMatchId) || null;
    if (!invite) {
      for (const cand of this.invites.values()) {
        if (cand.matchId === inviteIdOrMatchId && cand.status === 'pending' && cand.fromUid === actorUid) {
          invite = cand;
          break;
        }
      }
    }
    if (!invite) {
      return { invite: null, match: this.matches.get(inviteIdOrMatchId) || null };
    }
    if (invite.fromUid !== actorUid) {
      throw new Error('Only the host who sent the invitation can cancel it.');
    }
    invite.status = 'cancelled';
    const match = this.matches.get(invite.matchId) || null;
    if (match) {
      match.pendingInviteId = null;
      match.invitedOpponent = null;
      if (match.status === 'waiting' && match.players.length <= 1) {
        this.matches.delete(match.id);
        if (this.userToMatch.get(actorUid) === match.id) {
          this.userToMatch.delete(actorUid);
        }
        return { invite, match: null };
      }
    }
    return { invite, match };
  }

  public findOrCreateMatchmaking(
    player: { uid: string; publicId: string; name: string; photoUrl?: string | null; vipLevel?: number },
    rawGameType: MultiplayerGameType
  ): LiveMatchRoom {
    const gameType = normalizeGameType(rawGameType);
    for (const m of this.matches.values()) {
      if (m.gameType === gameType && m.status === 'lobby' && !m.pendingInviteId && m.players.length < m.maxPlayers) {
        if (!m.players.some((p) => p.uid === player.uid)) {
          return this.joinMatch(m.id, player);
        }
        return m;
      }
    }
    return this.createMatch(player, gameType);
  }

  public joinMatch(
    matchId: string,
    player: { uid: string; publicId: string; name: string; photoUrl?: string | null; vipLevel?: number }
  ): LiveMatchRoom {
    const key = matchId.trim().toUpperCase();
    let m = this.matches.get(key) || this.matches.get(matchId);
    if (!m) {
      for (const candidate of this.matches.values()) {
        if (candidate.status !== 'finished' && candidate.code.toUpperCase() === key) {
          m = candidate;
          break;
        }
      }
    }
    if (!m) throw new Error('Match not found.');
    const existing = m.players.find((p) => p.uid === player.uid);
    if (existing) {
      existing.connected = true;
      existing.ready = true;
      existing.vipLevel = Number(player.vipLevel ?? existing.vipLevel ?? 0);
      this.userToMatch.set(player.uid, m.id);
      return m;
    }
    if (m.status !== 'lobby' && m.status !== 'waiting') throw new Error('Match already in progress.');
    if (m.players.length >= m.maxPlayers) throw new Error(`Match lobby is full (max ${m.maxPlayers} players).`);

    // Clean up any stale solo/finished lobby held by the joining player so no ghost room leaks
    const prevMatchId = this.userToMatch.get(player.uid);
    if (prevMatchId && prevMatchId !== m.id) {
      const prevMatch = this.matches.get(prevMatchId);
      if (prevMatch && (prevMatch.status === 'lobby' || prevMatch.status === 'waiting' || prevMatch.status === 'finished')) {
        if (prevMatch.pendingInviteId) {
          const oldInv = this.invites.get(prevMatch.pendingInviteId);
          if (oldInv && oldInv.status === 'pending') oldInv.status = 'cancelled';
        }
        if (prevMatch.players.length <= 1 || prevMatch.status === 'finished') {
          this.matches.delete(prevMatch.id);
        }
      }
      this.userToMatch.delete(player.uid);
    }

    m.players.push({
      uid: player.uid,
      publicId: player.publicId,
      name: player.name,
      photoUrl: player.photoUrl ?? null,
      vipLevel: Number(player.vipLevel ?? 0),
      score: 0,
      connected: true,
      ready: true,
      rematchRequested: false,
    });
    m.pendingInviteId = null;
    m.invitedOpponent = null;
    this.userToMatch.set(player.uid, m.id);

    if (m.players.length >= 2 && m.players.every((p) => p.connected && p.ready)) {
      this.initializeAndStartMatch(m);
    }
    return m;
  }

  public getMatch(matchId: string) {
    return this.matches.get(matchId) || null;
  }

  public getMatchByUser(uid: string) {
    const id = this.userToMatch.get(uid);
    return id ? this.matches.get(id) || null : null;
  }

  public markDisconnected(uid: string): LiveMatchRoom | null {
    const m = this.getMatchByUser(uid);
    if (!m) return null;
    const p = m.players.find((pl) => pl.uid === uid);
    if (p) p.connected = false;
    return m;
  }

  public markReconnected(uid: string): LiveMatchRoom | null {
    const m = this.getMatchByUser(uid);
    if (!m) return null;
    const p = m.players.find((pl) => pl.uid === uid);
    if (p) p.connected = true;
    return m;
  }

  public getActiveMatchCount(): number {
    let count = 0;
    for (const m of this.matches.values()) {
      if (m.status !== 'finished') count += 1;
    }
    return count;
  }

  public async leaveMatch(
    uid: string,
    matchId?: string
  ): Promise<{ match: LiveMatchRoom | null; leftMatchId: string | null; reward?: GameRewardResult | null }> {
    const targetId = matchId || this.userToMatch.get(uid) || null;
    if (!targetId) return { match: null, leftMatchId: null };
    const m = this.matches.get(targetId);
    if (this.userToMatch.get(uid) === targetId) {
      this.userToMatch.delete(uid);
    }
    if (!m) return { match: null, leftMatchId: targetId };

    // Cancel pending invite if host leaves waiting screen
    if (m.pendingInviteId) {
      const inv = this.invites.get(m.pendingInviteId);
      if (inv && inv.status === 'pending' && inv.fromUid === uid) {
        inv.status = 'cancelled';
      }
      m.pendingInviteId = null;
      m.invitedOpponent = null;
    }

    const idx = m.players.findIndex((p) => p.uid === uid);
    if (idx < 0) return { match: null, leftMatchId: targetId };

    const leaver = m.players[idx];
    let reward: GameRewardResult | null = null;

    if (m.status === 'playing' && m.players.length === 2) {
      // Opponent forfeits -> remaining player wins & gets verified 170 PTS
      const winner = m.players.find((p) => p.uid !== uid) || null;
      m.players.splice(idx, 1);
      if (winner) {
        m.winnerUid = winner.uid;
        m.status = 'finished';
        m.finishReason = `${leaver.name} left the match`;
        reward = await this.persistFinishedMatch(m);
      }
      return { match: m, leftMatchId: m.id, reward };
    }

    m.players.splice(idx, 1);
    if (m.players.length === 0) {
      this.matches.delete(m.id);
      return { match: null, leftMatchId: m.id };
    }

    if (m.hostUid === uid) {
      m.hostUid = m.players[0].uid;
    }

    if (m.status === 'playing') {
      m.turnIndex = m.turnIndex % m.players.length;
      if (m.players.length === 1) {
        m.winnerUid = m.players[0].uid;
        m.status = 'finished';
        m.finishReason = `${leaver.name} forfeited`;
        reward = await this.persistFinishedMatch(m);
      }
    }

    return { match: m, leftMatchId: m.id, reward };
  }

  public addChatMessage(matchId: string, actorUid: string, rawText: string): LiveMatchRoom {
    const m = this.matches.get(matchId);
    if (!m) throw new Error('Match not found.');
    const player = m.players.find((p) => p.uid === actorUid);
    if (!player) throw new Error('You are not a participant in this match.');
    const text = rawText.trim().slice(0, 300);
    if (!text) throw new Error('Empty chat message.');
    m.chatMessages = [
      ...(m.chatMessages || []).slice(-49),
      {
        id: `gm-chat-${crypto.randomBytes(4).toString('hex')}`,
        senderUid: player.publicId,
        senderName: player.name,
        vipLevel: player.vipLevel ?? 0,
        text,
        createdAt: Date.now(),
      },
    ];
    return m;
  }

  private initializeAndStartMatch(m: LiveMatchRoom, swapSides = false) {
    m.status = 'playing';
    m.turnIndex = 0;
    m.winnerUid = null;
    m.isDraw = false;
    m.finishReason = null;
    m.rewardGranted = false;
    m.startedAt = Date.now();
    for (const p of m.players) {
      p.score = 0;
      p.rematchRequested = false;
      p.poolGroup = null;
    }

    if (swapSides && m.players.length === 2) {
      [m.players[0], m.players[1]] = [m.players[1], m.players[0]];
    }

    if (m.gameType === 'chess') {
      m.players[0].chessColor = 'w';
      if (m.players[1]) m.players[1].chessColor = 'b';
      m.chessState = createInitialChessState();
    } else if (m.gameType === 'carrom') {
      m.players[0].carromSide = 'white';
      m.players[0].score = 0;
      if (m.players[1]) {
        m.players[1].carromSide = 'black';
        m.players[1].score = 0;
      }
      const rack = buildInitialCarromDiscs();
      m.carromDiscs = rack;
      m.carromPreShotDiscs = rack.map((d) => ({ ...d }));
      m.carromLastShot = null;
      m.carromFouls = {};
      m.carromCountdownEndsAt = Date.now() + CARROM_COUNTDOWN_MS;
      m.carromShotLockedUntil = m.carromCountdownEndsAt;
      m.carromQueenState = 'on_board';
      m.carromQueenOwnerUid = null;
      m.carromStrikerX = CARROM_BOARD_SIZE / 2;
      m.carromLastEvent = `Match starting! ${m.players[0].name} (White) breaks first.`;
    } else if (m.gameType === 'pool') {
      m.poolBalls = buildInitialPoolBalls();
      m.poolLastShot = null;
      m.poolShotPending = false;
      m.poolPocketedSolids = [];
      m.poolPocketedStripes = [];
      m.poolLastEvent = `${m.players[0].name} to break! Aim cue & shoot.`;
    } else if (m.gameType === 'ludo') {
      const ludoColors: Array<'red' | 'green' | 'yellow' | 'blue'> = ['red', 'green', 'yellow', 'blue'];
      m.players.forEach((p, idx) => {
        p.ludoColor = ludoColors[idx % 4];
        p.ludoTokens = [-1, -1, -1, -1];
        p.score = 0;
      });
      m.ludoDice = null;
      m.ludoMustRoll = true;
      m.ludoLastEvent = `${m.players[0].name}'s turn — Roll the dice!`;
    }
  }

  public startMatch(matchId: string, actorUid: string): LiveMatchRoom {
    const m = this.matches.get(matchId);
    if (!m) throw new Error('Match not found.');
    if (m.hostUid !== actorUid) throw new Error('Only host can start the match.');
    if (m.players.length < 2) throw new Error('Waiting for opponent to join before starting.');
    if (!m.players.every((p) => p.connected && p.ready)) {
      throw new Error('Both players must be connected and ready to start.');
    }
    if (m.status !== 'lobby' && m.status !== 'waiting') throw new Error('Match already started.');
    this.initializeAndStartMatch(m);
    return m;
  }

  public requestRematch(matchId: string, actorUid: string): { match: LiveMatchRoom; startedRematch: boolean } {
    const m = this.matches.get(matchId);
    if (!m) throw new Error('Match not found.');
    if (m.status !== 'finished') throw new Error('Rematch is only available after a match ends.');
    const player = m.players.find((p) => p.uid === actorUid);
    if (!player) throw new Error('You are not in this match.');
    if (m.players.length < 2) throw new Error('Opponent has left the match.');

    player.rematchRequested = true;
    const allReady = m.players.length >= 2 && m.players.every((p) => p.connected && p.rematchRequested);
    if (allReady) {
      // Fresh round ID ensures the next verified win can earn 170 PTS cleanly without idempotency clash
      m.roundNumber += 1;
      this.initializeAndStartMatch(m, true);
      return { match: m, startedRematch: true };
    }
    return { match: m, startedRematch: false };
  }

  public async handleAction(
    matchId: string,
    actorUid: string,
    action: Record<string, unknown>
  ): Promise<{ match: LiveMatchRoom; finishedJustNow: boolean; reward?: GameRewardResult | null }> {
    const m = this.matches.get(matchId);
    if (!m) throw new Error('Match not found.');
    if (!this.checkRateLimit(actorUid, 90)) {
      throw new Error('Action rate limit exceeded.');
    }

    const playerIdx = m.players.findIndex((p) => p.uid === actorUid);
    if (playerIdx < 0) throw new Error('You are not a participant in this match.');
    if (m.status !== 'playing') throw new Error('Match is not currently playing.');

    let finishedJustNow = false;
    const actType = String(action.type || '');
    const player = m.players[playerIdx];

    // ---------------------------------------------------------
    // 1. SERVER-AUTHORITATIVE CHESS (Full FIDE Rules)
    // ---------------------------------------------------------
    if (m.gameType === 'chess') {
      if (!m.chessState) m.chessState = createInitialChessState();
      const cs = m.chessState;
      const myColor: ChessColor = player.chessColor || (playerIdx === 0 ? 'w' : 'b');

      if (actType === 'chess_resign') {
        const opp = m.players.find((p) => p.uid !== actorUid) || null;
        cs.status = 'resigned';
        cs.winner = myColor === 'w' ? 'b' : 'w';
        m.winnerUid = opp ? opp.uid : null;
        m.status = 'finished';
        m.finishReason = `${player.name} resigned`;
        finishedJustNow = true;
      } else if (actType === 'chess_offer_draw') {
        cs.drawOfferedBy = myColor;
      } else if (actType === 'chess_decline_draw') {
        if (cs.drawOfferedBy && cs.drawOfferedBy !== myColor) {
          cs.drawOfferedBy = null;
        }
      } else if (actType === 'chess_accept_draw') {
        if (!cs.drawOfferedBy || cs.drawOfferedBy === myColor) {
          throw new Error('No pending draw offer from opponent.');
        }
        cs.status = 'draw_agreed';
        cs.winner = 'draw';
        cs.drawOfferedBy = null;
        m.isDraw = true;
        m.winnerUid = null;
        m.status = 'finished';
        m.finishReason = 'Draw agreed by both players';
        finishedJustNow = true;
      } else if (actType === 'chess_move') {
        if (cs.turn !== myColor) throw new Error('It is not your turn.');
        const from = Number(action.from);
        const to = Number(action.to);
        const rawPromo = typeof action.promotion === 'string' ? action.promotion.toLowerCase() : undefined;
        const promo =
          rawPromo === 'q' || rawPromo === 'r' || rawPromo === 'b' || rawPromo === 'n'
            ? rawPromo
            : undefined;
        if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || from > 63 || to < 0 || to > 63) {
          throw new Error('Invalid board square.');
        }
        const nextCs = applyChessMove(cs, from, to, promo);
        if (!nextCs) {
          throw new Error('Illegal chess move.');
        }
        m.chessState = nextCs;
        m.turnIndex = m.players.findIndex((p) => p.chessColor === nextCs.turn);
        if (m.turnIndex < 0) m.turnIndex = (playerIdx + 1) % m.players.length;

        if (nextCs.status !== 'playing') {
          m.status = 'finished';
          if (nextCs.winner === 'draw' || !nextCs.winner) {
            m.isDraw = true;
            m.winnerUid = null;
            m.finishReason =
              nextCs.status === 'stalemate'
                ? 'Draw by Stalemate'
                : nextCs.status === 'draw_insufficient'
                  ? 'Draw by Insufficient Material'
                  : nextCs.status === 'draw_repetition'
                    ? 'Draw by Threefold Repetition'
                    : 'Draw by 50-Move Rule';
          } else {
            const winPlayer = m.players.find((p) => p.chessColor === nextCs.winner) || player;
            m.winnerUid = winPlayer.uid;
            winPlayer.score = GAME_WIN_REWARD_PTS;
            m.finishReason = `Checkmate! ${winPlayer.name} wins!`;
          }
          finishedJustNow = true;
        }
      }
    }

    // ---------------------------------------------------------
    // 2. SERVER-AUTHORITATIVE REAL-TIME MULTIPLAYER CARROM
    // ---------------------------------------------------------
    else if (m.gameType === 'carrom') {
      if (actType === 'resign') {
        const opp = m.players.find((p) => p.uid !== actorUid) || null;
        m.winnerUid = opp ? opp.uid : null;
        m.status = 'finished';
        m.finishReason = `${player.name} resigned`;
        finishedJustNow = true;
      } else if (actType === 'carrom_slide') {
        if (m.turnIndex !== playerIdx) {
          return { match: m, finishedJustNow: false };
        }
        const side = player.carromSide || (playerIdx === 0 ? 'white' : 'black');
        const baselineY = getBaselineYForSide(side);
        const requestedX = Number(action.strikerX ?? CARROM_BOARD_SIZE / 2);
        const safeX = Number(
          Math.max(CARROM_BASELINE_MIN_X, Math.min(CARROM_BASELINE_MAX_X, requestedX)).toFixed(1)
        );
        m.carromStrikerX = safeX;
        const strikerDisc = (m.carromDiscs || []).find((d) => d.color === 'striker');
        if (strikerDisc) {
          strikerDisc.x = safeX;
          strikerDisc.y = baselineY;
        }
      } else if (actType === 'carrom_shot') {
        if (m.turnIndex !== playerIdx) throw new Error('Wait for your turn to strike.');
        const nowTs = Date.now();
        if (m.carromCountdownEndsAt && nowTs < m.carromCountdownEndsAt - 250) {
          throw new Error('Wait for the 3-2-1-GO countdown to finish.');
        }
        if (m.carromShotLockedUntil && nowTs < m.carromShotLockedUntil) {
          throw new Error('Previous shot is still settling.');
        }

        const side: 'white' | 'black' = player.carromSide || (playerIdx === 0 ? 'white' : 'black');
        const baselineY = getBaselineYForSide(side);
        const currentDiscs: CarromDiscSnapshotData[] = (
          m.carromDiscs && m.carromDiscs.length > 0 ? m.carromDiscs : buildInitialCarromDiscs()
        ).map((d) => ({ ...d }));

        const rawStrikerX = Number(action.strikerX ?? m.carromStrikerX ?? CARROM_BOARD_SIZE / 2);
        const validStrikerX = Number(
          findNearestValidStrikerX(currentDiscs, rawStrikerX, baselineY).toFixed(2)
        );

        let vx = Number(action.vx ?? 0);
        let vy = Number(action.vy ?? 0);
        if (!Number.isFinite(vx) || !Number.isFinite(vy)) {
          throw new Error('Invalid shot vector.');
        }
        const speed = Math.hypot(vx, vy);
        if (speed < CARROM_MIN_SHOT_SPEED) {
          throw new Error('Shot power too weak.');
        }
        if (speed > CARROM_MAX_SHOT_SPEED) {
          const clampScale = CARROM_MAX_SHOT_SPEED / speed;
          vx *= clampScale;
          vy *= clampScale;
        }
        vx = Number(vx.toFixed(3));
        vy = Number(vy.toFixed(3));

        // Capture exact pre-shot snapshot with striker placed at launch coordinates
        const preShotDiscs = currentDiscs.map((d) =>
          d.color === 'striker'
            ? { ...d, x: validStrikerX, y: baselineY, pocketed: false }
            : { ...d }
        );

        // Run deterministic server-authoritative Carrom physics
        const sim = simulateCarromShot(preShotDiscs, validStrikerX, baselineY, vx, vy);
        const nextDiscs = sim.finalDiscs.map((d) => ({ ...d }));

        const ownColor: 'white' | 'black' = side;
        const ownPocketed = ownColor === 'white' ? sim.pocketedWhite : sim.pocketedBlack;
        const oppPocketed = ownColor === 'white' ? sim.pocketedBlack : sim.pocketedWhite;
        const queenPocketed = sim.pocketedQueen > 0;
        const foul = sim.strikerFoul;

        let queenState = m.carromQueenState || 'on_board';
        let queenOwnerUid = m.carromQueenOwnerUid || null;
        let keepTurn = false;
        let eventText = '';

        const returnQueenToCenter = () => {
          const queenDisc = nextDiscs.find((d) => d.color === 'queen');
          if (queenDisc) {
            const spot = findCenterReturnSpot(nextDiscs);
            queenDisc.x = spot.x;
            queenDisc.y = spot.y;
            queenDisc.pocketed = false;
          }
          queenState = 'on_board';
          queenOwnerUid = null;
        };

        const returnOneOwnPieceOnFoul = () => {
          const pocketedOwn = nextDiscs.find((d) => d.color === ownColor && d.pocketed);
          if (pocketedOwn) {
            const spot = findCenterReturnSpot(nextDiscs);
            pocketedOwn.x = spot.x;
            pocketedOwn.y = spot.y;
            pocketedOwn.pocketed = false;
            return true;
          }
          return false;
        };

        if (foul) {
          m.carromFouls = m.carromFouls || {};
          m.carromFouls[player.uid] = (m.carromFouls[player.uid] || 0) + 1;
          // If queen was pocketed on this foul or pending cover by this player, return queen to center
          if (queenPocketed || (queenState === 'pending_cover' && queenOwnerUid === player.uid)) {
            returnQueenToCenter();
          }
          const returnedPenalty = returnOneOwnPieceOnFoul();
          keepTurn = false;
          eventText = returnedPenalty
            ? `Striker foul by ${player.name}! 1 ${ownColor} piece returned to center.`
            : `Striker foul by ${player.name}! Turn passes.`;
        } else {
          // Handle pending Queen cover from previous shot
          if (queenState === 'pending_cover' && queenOwnerUid === player.uid) {
            if (ownPocketed > 0) {
              queenState = 'covered';
              keepTurn = true;
              eventText = `${player.name} covered the Red Queen (+3 pts)! Bonus turn!`;
            } else {
              returnQueenToCenter();
              keepTurn = false;
              eventText = `Queen not covered — returned to center!`;
            }
          } else if (queenPocketed) {
            if (ownPocketed > 0) {
              // Queen pocketed AND covered in the same shot
              queenState = 'covered';
              queenOwnerUid = player.uid;
              keepTurn = true;
              eventText = `${player.name} pocketed & covered the Red Queen (+3 pts)!`;
            } else {
              // Queen pocketed — player gets 1 cover shot
              queenState = 'pending_cover';
              queenOwnerUid = player.uid;
              keepTurn = true;
              eventText = `${player.name} pocketed the Red Queen! Pocket a ${ownColor} piece to cover it!`;
            }
          } else if (ownPocketed > 0) {
            keepTurn = true;
            eventText = `${player.name} pocketed ${ownPocketed} ${ownColor} piece${ownPocketed > 1 ? 's' : ''}! Bonus strike!`;
          } else if (oppPocketed > 0) {
            keepTurn = false;
            eventText = `${player.name} pocketed opponent's piece. Turn passes.`;
          } else {
            keepTurn = false;
          }
        }

        // Recompute authoritative scores directly from board state (100% tamper-proof)
        const pocketedWhiteTotal = nextDiscs.filter((d) => d.color === 'white' && d.pocketed).length;
        const pocketedBlackTotal = nextDiscs.filter((d) => d.color === 'black' && d.pocketed).length;
        for (const p of m.players) {
          const pSide = p.carromSide || (p.uid === m.players[0]?.uid ? 'white' : 'black');
          const basePts = pSide === 'white' ? pocketedWhiteTotal : pocketedBlackTotal;
          const queenBonus = queenState === 'covered' && queenOwnerUid === p.uid ? 3 : 0;
          p.score = basePts + queenBonus;
        }

        // Check win condition: all 9 pieces of either color cleared (and Queen not pending cover)
        const whiteRemaining = nextDiscs.filter((d) => d.color === 'white' && !d.pocketed).length;
        const blackRemaining = nextDiscs.filter((d) => d.color === 'black' && !d.pocketed).length;

        if (queenState !== 'pending_cover' && (whiteRemaining === 0 || blackRemaining === 0)) {
          const whitePlayer = m.players.find((p) => p.carromSide === 'white') || m.players[0];
          const blackPlayer = m.players.find((p) => p.carromSide === 'black') || m.players[1] || whitePlayer;
          const winnerPlayer =
            whiteRemaining === 0 && blackRemaining === 0
              ? (whitePlayer.score >= blackPlayer.score ? whitePlayer : blackPlayer)
              : whiteRemaining === 0
                ? whitePlayer
                : blackPlayer;
          m.winnerUid = winnerPlayer.uid;
          m.status = 'finished';
          m.finishReason = `${winnerPlayer.name} cleared all ${winnerPlayer.carromSide} pieces (${winnerPlayer.score} pts)!`;
          eventText = m.finishReason;
          finishedJustNow = true;
        } else {
          if (!keepTurn) {
            m.turnIndex = (m.turnIndex + 1) % m.players.length;
          }
          const nextPlayer = m.players[m.turnIndex];
          const nextSide: 'white' | 'black' =
            nextPlayer?.carromSide || (m.turnIndex === 0 ? 'white' : 'black');
          const nextBaselineY = getBaselineYForSide(nextSide);
          const nextStrikerX = Number(
            findNearestValidStrikerX(nextDiscs, CARROM_BOARD_SIZE / 2, nextBaselineY).toFixed(2)
          );
          const strikerDisc = nextDiscs.find((d) => d.color === 'striker');
          if (strikerDisc) {
            strikerDisc.x = nextStrikerX;
            strikerDisc.y = nextBaselineY;
            strikerDisc.pocketed = false;
          }
          m.carromStrikerX = nextStrikerX;
          if (!eventText && nextPlayer) {
            eventText = `${nextPlayer.name}'s turn (${nextSide === 'white' ? 'White' : 'Black'}).`;
          }
        }

        m.carromQueenState = queenState;
        m.carromQueenOwnerUid = queenOwnerUid;
        m.carromPreShotDiscs = preShotDiscs;
        m.carromDiscs = nextDiscs;
        m.carromLastShot = {
          seq: (m.carromLastShot?.seq || 0) + 1,
          shooterUid: player.uid,
          shooterPublicId: player.publicId,
          shooterSide: side,
          strikerX: validStrikerX,
          strikerY: baselineY,
          vx,
          vy,
          simTicks: sim.simTicks,
          ts: nowTs,
        };
        // Lock next shot for minimal physics animation window (capped cleanly for snappy play)
        m.carromShotLockedUntil = nowTs + Math.min(3600, Math.max(700, Math.round(sim.simTicks * 15)));
        m.carromLastEvent = eventText;
      } else if (actType === 'carrom_turn_result') {
        // Legacy no-op: Carrom physics & scores are 100% server-authoritative on carrom_shot
        return { match: m, finishedJustNow: false };
      }
    }

    // ---------------------------------------------------------
    // 3. REAL-TIME MULTIPLAYER 8-BALL POOL
    // ---------------------------------------------------------
    else if (m.gameType === 'pool') {
      if (actType === 'resign') {
        const opp = m.players.find((p) => p.uid !== actorUid) || null;
        m.winnerUid = opp ? opp.uid : null;
        m.status = 'finished';
        m.finishReason = `${player.name} resigned`;
        finishedJustNow = true;
      } else if (actType === 'pool_shot') {
        if (m.turnIndex !== playerIdx) throw new Error('Wait for your turn to shoot.');
        const nowTs = Date.now();
        if (m.poolShotPending && m.poolLastShot && nowTs - m.poolLastShot.ts < 12_000) {
          throw new Error('Wait for the current shot to finish before shooting again.');
        }
        const angle = Number(action.angle || 0);
        const power = Math.max(0.5, Math.min(24, Number(action.power || 8)));
        const spinX = Math.max(-1, Math.min(1, Number(action.spinX || 0)));
        const spinY = Math.max(-1, Math.min(1, Number(action.spinY || 0)));
        const cueX = Math.max(25, Math.min(535, Number(action.cueX || 146)));
        const cueY = Math.max(25, Math.min(285, Number(action.cueY || 155)));
        m.poolShotPending = true;
        m.poolLastShot = {
          seq: (m.poolLastShot?.seq || 0) + 1,
          shooterUid: player.uid,
          shooterPublicId: player.publicId,
          angle,
          power,
          spinX,
          spinY,
          cueX,
          cueY,
          ts: nowTs,
        };
        m.poolLastEvent = `${player.name} struck the cue ball!`;
      } else if (actType === 'pool_turn_result') {
        if (m.turnIndex !== playerIdx) throw new Error('Only active shooter can submit shot outcome.');
        if (!m.poolShotPending || m.poolLastShot?.shooterUid !== player.uid) {
          throw new Error('No pending shot to resolve for this turn.');
        }
        m.poolShotPending = false;

        const reportedPocketedSet = new Set<number>(
          Array.isArray(action.pocketedNumbers)
            ? (action.pocketedNumbers as unknown[])
                .map((n) => Math.floor(Number(n)))
                .filter((n) => n >= 1 && n <= 15)
                .slice(0, 15)
            : []
        );
        const foul = Boolean(action.foul);
        const ballsSnap = Array.isArray(action.ballsSnapshot)
          ? (action.ballsSnapshot as PoolBallSnapshot[]).slice(0, 16)
          : null;

        const prevBalls = m.poolBalls && m.poolBalls.length > 0 ? m.poolBalls : buildInitialPoolBalls();
        const prevByNum = new Map<number, PoolBallSnapshot>();
        for (const b of prevBalls) {
          prevByNum.set(b.num, b);
        }

        const snapByNum = new Map<number, PoolBallSnapshot>();
        if (ballsSnap && ballsSnap.length > 0) {
          for (const raw of ballsSnap) {
            const num = Math.floor(Number(raw.num));
            if (Number.isInteger(num) && num >= 0 && num <= 15 && !snapByNum.has(num)) {
              snapByNum.set(num, {
                num,
                x: Math.max(0, Math.min(560, Number.isFinite(Number(raw.x)) ? Number(raw.x) : 146)),
                y: Math.max(0, Math.min(310, Number.isFinite(Number(raw.y)) ? Number(raw.y) : 155)),
                pocketed: Boolean(raw.pocketed),
              });
            }
          }
        }

        const reconciledBalls: PoolBallSnapshot[] = [];
        const newlyPocketed: number[] = [];
        for (let num = 0; num <= 15; num += 1) {
          const prev = prevByNum.get(num) || { num, x: 146, y: 155, pocketed: false };
          const snap = snapByNum.get(num);
          if (num === 0) {
            // Cue ball can be re-spotted after a scratch
            reconciledBalls.push({
              num: 0,
              x: snap ? snap.x : prev.x,
              y: snap ? snap.y : prev.y,
              pocketed: false,
            });
            continue;
          }
          // Object balls (1..15) can never be resurrected once pocketed
          const wasPocketed = Boolean(prev.pocketed);
          const nowPocketed = wasPocketed || Boolean(snap?.pocketed) || reportedPocketedSet.has(num);
          if (!wasPocketed && nowPocketed) {
            newlyPocketed.push(num);
          }
          reconciledBalls.push({
            num,
            x: snap ? snap.x : prev.x,
            y: snap ? snap.y : prev.y,
            pocketed: nowPocketed,
          });
        }
        m.poolBalls = reconciledBalls;

        const oppIdx = (playerIdx + 1) % m.players.length;
        const opp = m.players[oppIdx];

        const solidsPocketed = newlyPocketed.filter((n) => n >= 1 && n <= 7);
        const stripesPocketed = newlyPocketed.filter((n) => n >= 9 && n <= 15);
        const eightPocketed = newlyPocketed.includes(8);

        // Assign solids/stripes on first legal non-8 ball pocket
        if (!player.poolGroup && !opp?.poolGroup && (solidsPocketed.length > 0 || stripesPocketed.length > 0)) {
          if (solidsPocketed.length >= stripesPocketed.length) {
            player.poolGroup = 'solids';
            if (opp) opp.poolGroup = 'stripes';
          } else {
            player.poolGroup = 'stripes';
            if (opp) opp.poolGroup = 'solids';
          }
        }

        // Rebuild pocketed lists from authoritative board
        const allBalls = m.poolBalls || [];
        m.poolPocketedSolids = allBalls.filter((b) => b.num >= 1 && b.num <= 7 && b.pocketed).map((b) => b.num);
        m.poolPocketedStripes = allBalls.filter((b) => b.num >= 9 && b.num <= 15 && b.pocketed).map((b) => b.num);

        // Update player scores = pocketed balls of their assigned group
        for (const pl of m.players) {
          if (pl.poolGroup === 'solids') pl.score = m.poolPocketedSolids.length;
          else if (pl.poolGroup === 'stripes') pl.score = m.poolPocketedStripes.length;
        }

        if (eightPocketed) {
          const ownRemaining =
            player.poolGroup === 'solids'
              ? 7 - m.poolPocketedSolids.length
              : player.poolGroup === 'stripes'
                ? 7 - m.poolPocketedStripes.length
                : 7;
          if (!foul && ownRemaining === 0 && player.poolGroup) {
            m.winnerUid = player.uid;
            m.status = 'finished';
            m.finishReason = `${player.name} sank the 8-Ball for victory!`;
          } else {
            m.winnerUid = opp ? opp.uid : player.uid;
            m.status = 'finished';
            m.finishReason = `${player.name} pocketed the 8-Ball early — ${opp?.name || 'Opponent'} wins!`;
          }
          finishedJustNow = true;
        } else if (foul) {
          m.turnIndex = oppIdx;
          m.poolLastEvent = `Cue ball scratch by ${player.name}! ${opp?.name || 'Opponent'}'s turn.`;
        } else {
          const scoredOwn =
            (player.poolGroup === 'solids' && solidsPocketed.length > 0) ||
            (player.poolGroup === 'stripes' && stripesPocketed.length > 0) ||
            (!player.poolGroup && (solidsPocketed.length > 0 || stripesPocketed.length > 0));
          if (scoredOwn) {
            m.poolLastEvent = `${player.name} pocketed ball(s)! Shoot again.`;
          } else {
            m.turnIndex = oppIdx;
            m.poolLastEvent = `${opp?.name || 'Opponent'}'s turn.`;
          }
        }
      }
    }

    // ---------------------------------------------------------
    // 4. SERVER-AUTHORITATIVE LUDO KING
    // ---------------------------------------------------------
    else if (m.gameType === 'ludo') {
      if (actType === 'resign') {
        const opp = m.players.find((p) => p.uid !== actorUid) || null;
        m.winnerUid = opp ? opp.uid : null;
        m.status = 'finished';
        m.finishReason = `${player.name} resigned`;
        finishedJustNow = true;
      } else {
        if (m.turnIndex !== playerIdx) throw new Error('Not your turn.');
        const tokens = player.ludoTokens || [-1, -1, -1, -1];
        player.ludoTokens = tokens;

        if (actType === 'roll_dice') {
          if (!m.ludoMustRoll) throw new Error('Move a token before rolling again.');
          const dice = crypto.randomInt(1, 7);
          m.ludoDice = dice;
          const movableIndices = tokens
            .map((pos, idx) => ({ pos, idx }))
            .filter(({ pos }) => (pos === -1 ? dice === 6 : pos + dice <= 56))
            .map(({ idx }) => idx);

          if (movableIndices.length === 0) {
            m.ludoMustRoll = true;
            m.turnIndex = (m.turnIndex + 1) % m.players.length;
            m.ludoLastEvent = `${player.name} rolled ${dice} (no moves). ${m.players[m.turnIndex].name}'s turn.`;
          } else {
            m.ludoMustRoll = false;
            m.ludoLastEvent = `${player.name} rolled ${dice}! Choose a token to move.`;
          }
        } else if (actType === 'move_token') {
          if (m.ludoMustRoll || !m.ludoDice) throw new Error('Roll the dice first.');
          const tokenIndex = Number(action.tokenIndex ?? 0);
          if (tokenIndex < 0 || tokenIndex > 3) throw new Error('Invalid token index.');
          const dice = m.ludoDice;
          const curPos = tokens[tokenIndex];
          const nextPos = curPos === -1 ? (dice === 6 ? 0 : -2) : curPos + dice;
          if (nextPos < 0 || nextPos > 56) throw new Error('Selected token cannot move that far.');

          tokens[tokenIndex] = nextPos;
          const colorOffsets: Record<string, number> = { red: 0, green: 13, yellow: 26, blue: 39 };
          const safeGlobal = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
          let capturedName: string | null = null;

          if (nextPos >= 0 && nextPos <= 50) {
            const myOffset = colorOffsets[player.ludoColor || 'red'] ?? 0;
            const globalSq = (myOffset + nextPos) % 52;
            if (!safeGlobal.has(globalSq)) {
              for (const opp of m.players) {
                if (opp.uid === player.uid || !opp.ludoTokens) continue;
                const oppOffset = colorOffsets[opp.ludoColor || 'green'] ?? 13;
                opp.ludoTokens.forEach((opPos, opIdx) => {
                  if (opPos >= 0 && opPos <= 50 && (oppOffset + opPos) % 52 === globalSq) {
                    opp.ludoTokens![opIdx] = -1;
                    player.score += 15;
                    capturedName = opp.name;
                  }
                });
              }
            }
          }

          const finishedCount = tokens.filter((p) => p === 56).length;
          if (nextPos === 56) player.score += 25;

          m.ludoDice = null;
          m.ludoMustRoll = true;

          if (finishedCount === 4) {
            m.winnerUid = player.uid;
            m.status = 'finished';
            m.finishReason = `${player.name} brought all 4 tokens Home!`;
            finishedJustNow = true;
            m.ludoLastEvent = `${player.name} brought all 4 tokens Home and won!`;
          } else if (dice === 6 || capturedName || nextPos === 56) {
            m.ludoLastEvent = capturedName
              ? `${player.name} captured ${capturedName}'s token! Bonus roll!`
              : nextPos === 56
                ? `${player.name} reached Home! Bonus roll!`
                : `${player.name} rolled 6! Bonus roll!`;
          } else {
            m.turnIndex = (m.turnIndex + 1) % m.players.length;
            m.ludoLastEvent = `${player.name} moved ${dice}. ${m.players[m.turnIndex].name}'s turn.`;
          }
        }
      }
    }

    let reward: GameRewardResult | null = null;
    if (finishedJustNow) {
      reward = await this.persistFinishedMatch(m);
    }

    return { match: m, finishedJustNow, reward };
  }

  private async persistFinishedMatch(m: LiveMatchRoom): Promise<GameRewardResult | null> {
    if (m.rewardGranted) return null;
    m.rewardGranted = true;
    const matchRoundKey = m.roundNumber > 1 ? `${m.id}-R${m.roundNumber}` : m.id;

    try {
      await db
        .insert(gameMatches)
        .values({
          id: matchRoundKey,
          gameType: m.gameType,
          hostUid: m.hostUid,
          status: 'finished',
          winnerUid: m.winnerUid,
          players: m.players.map((p) => ({ uid: p.uid, name: p.name, score: p.score })),
          stateJson: {
            code: m.code,
            roundNumber: m.roundNumber,
            finishReason: m.finishReason,
            rewardPoints: m.winnerUid ? GAME_WIN_REWARD_PTS : 0,
            isDraw: m.isDraw,
          },
          finishedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: gameMatches.id,
          set: {
            status: 'finished',
            winnerUid: m.winnerUid,
            players: m.players.map((p) => ({ uid: p.uid, name: p.name, score: p.score })),
            finishedAt: new Date(),
          },
        });

      for (const p of m.players) {
        await recordTaskActionProgress(p.uid, 'play_game', 1).catch(() => {});
      }

      if (!m.winnerUid || m.isDraw) {
        return null;
      }

      const winner = m.players.find((p) => p.uid === m.winnerUid);
      if (!winner) return null;

      const idempotencyKey = `match-win-170pts-${matchRoundKey}-${winner.uid}`;
      let alreadyGranted = false;

      await db.transaction(async (tx) => {
        const [existingTx] = await tx
          .select({ id: walletTransactions.id })
          .from(walletTransactions)
          .where(eq(walletTransactions.idempotencyKey, idempotencyKey))
          .limit(1);
        if (existingTx) {
          alreadyGranted = true;
          return;
        }

        // Credit exactly 170 PTS to winner's wallet & profile XP + update real-time rankings
        await tx
          .insert(wallets)
          .values({
            userUid: winner.uid,
            coins: 0,
            totalPurchasedCoins: 0,
            totalSpentCoins: 0,
            totalReceivedCoins: 0,
            isFrozen: false,
          })
          .onConflictDoNothing();

        const [w] = await tx
          .select()
          .from(wallets)
          .where(eq(wallets.userUid, winner.uid))
          .for('update');
        if (w) {
          const nextCoins = Number(w.coins) + GAME_WIN_REWARD_PTS;
          await tx
            .update(wallets)
            .set({ coins: nextCoins, updatedAt: new Date() })
            .where(eq(wallets.userUid, winner.uid));

          await tx.insert(walletTransactions).values({
            txId: `TX-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
            userUid: winner.uid,
            type: 'game_reward',
            amount: GAME_WIN_REWARD_PTS,
            balanceAfter: nextCoins,
            referenceType: 'game_match',
            referenceId: matchRoundKey,
            idempotencyKey,
            description: `Won ${m.gameType.toUpperCase()} multiplayer match (+${GAME_WIN_REWARD_PTS} PTS)`,
          });
        }

        await tx
          .update(profiles)
          .set({
            userXp: sql`${profiles.userXp} + ${GAME_WIN_REWARD_PTS}`,
            updatedAt: new Date(),
          })
          .where(eq(profiles.userUid, winner.uid));

        // Update real-time ranking periods (overall, weekly, monthly) with verified 170 PTS
        const now = new Date();
        const periodKeys = ['overall', getIsoWeekKey(now), getMonthKey(now)];
        for (const periodKey of periodKeys) {
          await tx
            .insert(rankings)
            .values({
              userUid: winner.uid,
              periodKey,
              charmScore: 0,
              giftsSentScore: GAME_WIN_REWARD_PTS,
              updatedAt: now,
            })
            .onConflictDoUpdate({
              target: [rankings.userUid, rankings.periodKey],
              set: {
                giftsSentScore: sql`${rankings.giftsSentScore} + ${GAME_WIN_REWARD_PTS}`,
                updatedAt: now,
              },
            });
        }
      });

      for (const p of m.players) {
        invalidateUserViewCache(p.uid);
      }

      return {
        matchId: matchRoundKey,
        gameType: m.gameType,
        winnerUid: winner.uid,
        winnerPublicId: winner.publicId,
        winnerName: winner.name,
        pointsAwarded: alreadyGranted ? 0 : GAME_WIN_REWARD_PTS,
        alreadyGranted,
      };
    } catch (err) {
      console.error('[Games] Failed to persist match reward:', err);
      return null;
    }
  }

  public sanitizeMatchForPlayer(m: LiveMatchRoom, _viewerUid: string) {
    const uidToPublic = new Map(m.players.map((p) => [p.uid, p.publicId]));
    const turnPlayer = m.players[m.turnIndex];
    return {
      id: m.id,
      code: m.code,
      gameType: m.gameType,
      hostUid: uidToPublic.get(m.hostUid) || m.hostUid,
      status: m.status,
      maxPlayers: m.maxPlayers,
      roundNumber: m.roundNumber,
      turnIndex: m.turnIndex,
      turnPlayerUid: turnPlayer ? turnPlayer.publicId : null,
      winnerUid: m.winnerUid ? (uidToPublic.get(m.winnerUid) || m.winnerUid) : null,
      isDraw: m.isDraw,
      finishReason: m.finishReason,
      rewardPoints: GAME_WIN_REWARD_PTS,
      pendingInviteId: m.pendingInviteId,
      invitedOpponent: m.invitedOpponent
        ? {
            publicId: m.invitedOpponent.publicId,
            name: m.invitedOpponent.name,
            photoUrl: m.invitedOpponent.photoUrl,
          }
        : null,
      serverNow: Date.now(),
      chessState: m.chessState || null,
      carromDiscs: m.carromDiscs || [],
      carromPreShotDiscs: m.carromPreShotDiscs || [],
      carromLastShot: m.carromLastShot || null,
      carromLastEvent: m.carromLastEvent || null,
      carromCountdownEndsAt: m.carromCountdownEndsAt ?? null,
      carromQueenState: m.carromQueenState ?? 'on_board',
      carromQueenOwnerUid: m.carromQueenOwnerUid
        ? (uidToPublic.get(m.carromQueenOwnerUid) || m.carromQueenOwnerUid)
        : null,
      carromStrikerX: m.carromStrikerX ?? CARROM_BOARD_SIZE / 2,
      poolBalls: m.poolBalls || [],
      poolLastShot: m.poolLastShot || null,
      poolLastEvent: m.poolLastEvent || null,
      poolPocketedSolids: m.poolPocketedSolids || [],
      poolPocketedStripes: m.poolPocketedStripes || [],
      ludoDice: m.ludoDice ?? null,
      ludoMustRoll: m.ludoMustRoll ?? true,
      ludoLastEvent: m.ludoLastEvent ?? null,
      chatMessages: (m.chatMessages || []).slice(-40),
      players: m.players.map((p) => ({
        uid: p.publicId,
        publicId: p.publicId,
        name: p.name,
        photoUrl: p.photoUrl ?? null,
        vipLevel: p.vipLevel ?? 0,
        score: p.score,
        connected: p.connected,
        ready: p.ready,
        rematchRequested: Boolean(p.rematchRequested),
        chessColor: p.chessColor,
        carromSide: p.carromSide,
        poolGroup: p.poolGroup ?? null,
        ludoColor: p.ludoColor,
        ludoTokens: p.ludoTokens,
      })),
    };
  }
}
