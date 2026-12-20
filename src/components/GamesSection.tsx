import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Copy,
  Crown,
  Dices,
  Flag,
  Hash,
  Info,
  Loader2,
  Maximize2,
  Menu,
  MessageCircle,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Target,
  Trophy,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import carromCoverImg from '../assets/images/game_cover_carrom_hd.webp';
import chessCoverImg from '../assets/images/game_cover_chess_hd.webp';
import ludoCoverImg from '../assets/images/game_cover_ludo_hd.webp';
import poolCoverImg from '../assets/images/game_cover_pool_hd.webp';
import { USER_PROFILE } from '../data/zayroData';
import { AvatarArt } from '../graphics/AvatarArt';
import { ZayroCoinArt } from '../graphics/SpriteArtwork';
import type { AvatarConfig, FriendRecord, GameVoicePeer } from '../types';
import {
  CARROM_BASELINE_MAX_X,
  CARROM_BASELINE_MIN_X,
  CARROM_BOARD_SIZE,
  CARROM_FRAME,
  CARROM_MAX_SHOT_SPEED,
  CARROM_MIN_SHOT_SPEED,
  CARROM_POCKET_RADIUS,
  type CarromDiscSnapshotData,
  type CarromDiscState,
  getBaselineYForSide,
  getCarromPockets,
  hydrateCarromDiscs,
  isStrikerPositionClear,
  stepCarromPhysics,
} from '../utils/carromPhysics';
import { createInitialChessState, type ChessColor, type ChessState } from '../utils/chessEngine';
import { ogRealtime } from '../utils/realtimeClient';
import { soundFx } from '../utils/soundFx';
import type { LiveChessPlayer } from './ChessGameBoard';
import { GameLogoSplash } from './GameLogoSplash';

const ChessGameBoard = lazy(() =>
  import('./ChessGameBoard').then((m) => ({ default: m.ChessGameBoard }))
);

export type GameId = 'chess' | 'carrom' | 'pool' | 'ludo';

export interface LiveGamePlayer {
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
  ludoTokens?: number[];
}

export interface LiveGameMatchState {
  id: string;
  code: string;
  gameType: GameId;
  hostUid: string;
  status: 'lobby' | 'waiting' | 'playing' | 'finished';
  maxPlayers: number;
  roundNumber: number;
  turnIndex: number;
  turnPlayerUid: string | null;
  winnerUid: string | null;
  isDraw: boolean;
  finishReason: string | null;
  rewardPoints: number;
  pendingInviteId: string | null;
  invitedOpponent: {
    publicId: string;
    name: string;
    photoUrl: string | null;
  } | null;
  serverNow?: number;
  chessState: ChessState | null;
  carromDiscs: CarromDiscSnapshotData[];
  carromPreShotDiscs?: CarromDiscSnapshotData[];
  carromLastShot: {
    seq: number;
    shooterUid: string;
    shooterPublicId: string;
    shooterSide?: 'white' | 'black';
    strikerX: number;
    strikerY?: number;
    vx: number;
    vy: number;
    simTicks?: number;
    ts: number;
  } | null;
  carromLastEvent: string | null;
  carromCountdownEndsAt?: number | null;
  carromQueenState?: 'on_board' | 'pending_cover' | 'covered';
  carromQueenOwnerUid?: string | null;
  carromStrikerX?: number;
  poolBalls: Array<{ num: number; x: number; y: number; pocketed: boolean }>;
  poolLastShot: {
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
  } | null;
  poolLastEvent: string | null;
  poolPocketedSolids: number[];
  poolPocketedStripes: number[];
  ludoDice: number | null;
  ludoMustRoll: boolean;
  ludoLastEvent: string | null;
  chatMessages?: Array<{
    id: string;
    senderUid: string;
    senderName: string;
    vipLevel?: number;
    text: string;
    createdAt: number;
  }>;
  players: LiveGamePlayer[];
}

interface GamesSectionProps {
  friends?: FriendRecord[];
  currentUserUid?: string;
  currentUserName?: string;
  authToken?: string | null;
  pendingGameInvite?: { gameId: string; matchCode?: string; inviteId?: string; nonce: number } | null;
  onConsumePendingGameInvite?: () => void;
  onInviteFriend?: (friend: FriendRecord, gameTitle: string, gameId?: string) => void;
  onEarnCoins: (amount: number, reason: string) => void;
  embeddedMode?: boolean;
  onCloseEmbedded?: () => void;
}

const ARENA_BACKGROUNDS: Record<GameId, string> = {
  chess:
    'radial-gradient(circle at 20% 15%, rgba(245,158,11,0.22) 0%, transparent 45%), radial-gradient(circle at 80% 80%, rgba(139,92,246,0.26) 0%, transparent 48%), linear-gradient(160deg, #0D0B1D 0%, #1B1233 52%, #070912 100%)',
  carrom:
    'radial-gradient(circle at 50% 14%, rgba(160,34,158,0.34) 0%, transparent 46%), radial-gradient(circle at 50% 88%, rgba(114,20,104,0.28) 0%, transparent 50%), linear-gradient(180deg, #240630 0%, #170322 52%, #100219 100%)',
  pool:
    'radial-gradient(circle at 22% 18%, rgba(14,165,233,0.26) 0%, transparent 46%), radial-gradient(circle at 82% 80%, rgba(30,64,175,0.28) 0%, transparent 48%), linear-gradient(160deg, #071324 0%, #0C213D 52%, #050C16 100%)',
  ludo:
    'radial-gradient(circle at 20% 25%, rgba(245,158,11,0.24) 0%, transparent 45%), radial-gradient(circle at 82% 75%, rgba(16,185,129,0.22) 0%, transparent 48%), linear-gradient(160deg, #0E172A 0%, #1A1236 52%, #070B14 100%)',
};

const GAME_META: Record<
  GameId,
  {
    title: string;
    subtitle: string;
    tag: string;
    cover: string;
    gradient: string;
    maxPlayers: 2 | 4;
  }
> = {
  chess: {
    title: 'Chess',
    subtitle: 'Grandmaster 1v1 · +170 PTS',
    tag: 'NEW',
    cover: chessCoverImg,
    gradient: 'linear-gradient(145deg, #1E132B 0%, #78350F 55%, #090D1F 100%)',
    maxPlayers: 2,
  },
  carrom: {
    title: 'Carrom Disc Pool',
    subtitle: 'Strike & Pocket · +170 PTS',
    tag: 'HOT',
    cover: carromCoverImg,
    gradient: 'linear-gradient(145deg, #3B0D18 0%, #9A3412 55%, #12060B 100%)',
    maxPlayers: 4,
  },
  pool: {
    title: '8-Ball Pool',
    subtitle: 'Sapphire Table · +170 PTS',
    tag: 'PRO',
    cover: poolCoverImg,
    gradient: 'linear-gradient(145deg, #062E4E 0%, #0EA5E9 55%, #05131E 100%)',
    maxPlayers: 2,
  },
  ludo: {
    title: 'Ludo King',
    subtitle: '4-Color Race · +170 PTS',
    tag: 'CLASSIC',
    cover: ludoCoverImg,
    gradient: 'linear-gradient(145deg, #1E1B4B 0%, #0F766E 55%, #090D1F 100%)',
    maxPlayers: 4,
  },
};

function makeAvatarConfig(p?: { uid?: string; publicId?: string; name?: string; photoUrl?: string | null }): AvatarConfig {
  return {
    id: p?.uid || 'av-game',
    uid: p?.uid || 'player',
    publicId: p?.publicId || p?.uid || 'player',
    name: p?.name || 'Player',
    handle: `@${(p?.name || 'player').toLowerCase().replace(/\s+/g, '')}`,
    photoUrl: p?.photoUrl ?? undefined,
    skinTone: '#D69E76',
    hairColor: '#1E293B',
    robeColor: '#06B6D4',
    accentColor: '#F59E0B',
    ornament: 'crown',
  };
}

// ============================================================
// SHARED WAITING FOR OPPONENT OVERLAY (NEVER AUTO-STARTS!)
// ============================================================
const WaitingOpponentScreen: React.FC<{
  gameId: GameId;
  match: LiveGameMatchState | null;
  onInviteFriends: () => void;
  onCancelInvite: () => void;
  onQuickMatch: () => void;
  onJoinCode: (code: string) => void;
}> = ({ gameId, match, onInviteFriends, onCancelInvite, onQuickMatch, onJoinCode }) => {
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const meta = GAME_META[gameId];
  const isWaitingForInvited = Boolean(match && (match.status === 'waiting' || match.pendingInviteId));
  const isInLobbyWaiting = Boolean(match && match.status === 'lobby' && match.players.length < 2);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopyCode = () => {
    if (!match?.code || !navigator.clipboard) return;
    navigator.clipboard.writeText(match.code).then(() => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      setCopied(true);
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopied(false);
      }, 1800);
    }).catch(() => {});
  };

  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/15 bg-[#0C1224]/95 p-5 text-center shadow-2xl">
      <div className="relative mx-auto h-32 w-full overflow-hidden rounded-2xl border border-white/15">
        <img
          src={meta.cover}
          alt={meta.title}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0C1224] via-[#0C1224]/55 to-transparent" />
        <div className="absolute inset-x-3 bottom-2.5 flex items-end justify-between">
          <div className="text-left">
            <div className="font-display text-lg font-black text-white">{meta.title}</div>
            <div className="text-[11px] font-semibold text-amber-300">
              Verified Winner Reward: +170 PTS
            </div>
          </div>
          {match?.code && (
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1 rounded-xl border border-cyan-400/40 bg-black/60 px-2.5 py-1 font-mono-tabular text-xs font-bold text-cyan-200 hover:bg-black/80"
            >
              <Hash className="h-3 w-3" />
              <span>{match.code}</span>
              {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
            </button>
          )}
        </div>
      </div>

      {isWaitingForInvited || isInLobbyWaiting ? (
        <div className="mt-5 space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border-2 border-cyan-400/60 bg-cyan-500/15 shadow-[0_0_28px_rgba(34,211,238,0.3)]">
            <Loader2 className="h-8 w-8 animate-spin text-cyan-300" />
          </div>

          <div>
            <h3 className="font-display text-lg font-extrabold text-white">
              Waiting for opponent to join...
            </h3>
            <p className="mt-1 text-xs text-slate-300">
              {match?.invitedOpponent
                ? `Invitation sent to ${match.invitedOpponent.name}. The game will start automatically once they accept and enter.`
                : `Share match code #${match?.code || '----'} or invite a friend. The match begins only when both players are connected and ready.`}
            </p>
          </div>

          {match?.invitedOpponent && (
            <div className="mx-auto inline-flex items-center gap-2.5 rounded-2xl border border-amber-400/35 bg-amber-500/10 px-4 py-2">
              <AvatarArt avatar={makeAvatarConfig(match.invitedOpponent)} size={32} />
              <div className="text-left">
                <div className="text-xs font-bold text-white">{match.invitedOpponent.name}</div>
                <div className="text-[10px] font-semibold text-amber-300">Pending acceptance...</div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onCancelInvite}
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/50 bg-rose-500/20 px-5 py-2.5 text-xs font-extrabold text-rose-100 hover:bg-rose-500/30"
            >
              <X className="h-4 w-4" />
              <span>Cancel Invitation</span>
            </button>
            {!match?.invitedOpponent && (
              <button
                type="button"
                onClick={onInviteFriends}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-cyan-400 to-teal-400 px-5 py-2.5 text-xs font-black text-slate-950 shadow-lg hover:brightness-110"
              >
                <UserPlus className="h-4 w-4" />
                <span>Invite Friend</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          <div>
            <h3 className="font-display text-base font-extrabold text-white">
              Start a Real-Time Multiplayer Match
            </h3>
            <p className="mt-1 text-xs text-slate-300">
              Invite an online friend or join a live lobby. Both players must connect and accept before gameplay begins.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onInviteFriends}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 px-6 py-2.5 text-xs font-black text-slate-950 shadow-lg hover:brightness-110"
            >
              <UserPlus className="h-4 w-4" />
              <span>Invite Friend to Play</span>
            </button>

            <button
              type="button"
              onClick={onQuickMatch}
              className="inline-flex items-center gap-2 rounded-full border border-cyan-400/45 bg-cyan-500/15 px-5 py-2.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
            >
              <Sparkles className="h-4 w-4" />
              <span>Find Online Opponent</span>
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (joinCodeInput.trim()) {
                onJoinCode(joinCodeInput.trim());
                setJoinCodeInput('');
              }
            }}
            className="mx-auto flex max-w-xs items-center gap-2 pt-1"
          >
            <input
              type="text"
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value)}
              placeholder="Enter 4-digit match code"
              maxLength={12}
              className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono-tabular text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              className="shrink-0 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/25"
            >
              Join
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

// ============================================================
// 1. OG VELOCITY CARROM DISC POOL (Server-Authoritative & Opposite-Sided)
// ============================================================
const CARROM_QUICK_CHATS = ['Good luck!', 'Nice shot!', 'Watch this!', 'Close one!', 'GG!'];

const CarromPieceBadge: React.FC<{ side: 'white' | 'black'; size?: number }> = ({ side, size = 24 }) => (
  <span
    className="relative inline-flex shrink-0 items-center justify-center rounded-full shadow-md"
    style={{
      width: size,
      height: size,
      background:
        side === 'white'
          ? 'radial-gradient(circle at 35% 32%, #FFFDF5 0%, #F4DFBC 62%, #C99F68 100%)'
          : 'radial-gradient(circle at 35% 32%, #52525E 0%, #1B1B22 62%, #07070A 100%)',
      border: side === 'white' ? '1.5px solid #B9874A' : '1.5px solid #646473',
    }}
  >
    <span
      className="rounded-full"
      style={{
        width: Math.round(size * 0.62),
        height: Math.round(size * 0.62),
        border: side === 'white' ? '1px solid rgba(154, 102, 46, 0.45)' : '1px solid rgba(255,255,255,0.24)',
      }}
    />
  </span>
);

const CarromStarLevelBadge: React.FC<{ level: number; position: 'left' | 'right' }> = ({ level, position }) => (
  <div
    className={`pointer-events-none absolute -top-2 z-20 flex h-6 w-6 items-center justify-center ${
      position === 'left' ? '-left-2' : '-right-2'
    }`}
  >
    <svg viewBox="0 0 36 36" className="h-6 w-6">
      <polygon
        points="18,2 22.8,11.6 33.4,13.1 25.7,20.6 27.5,31.2 18,26.2 8.5,31.2 10.3,20.6 2.6,13.1 13.2,11.6"
        fill="#FACC15"
        stroke="#92400E"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
    <span className="absolute mt-0.5 font-mono-tabular text-[9px] font-black text-[#451A03]">
      {level}
    </span>
  </div>
);

const CarromBoardGame: React.FC<{
  match: LiveGameMatchState;
  myPublicId: string;
  onSendAction: (action: Record<string, unknown>) => void;
  onSendChat: (text: string) => void;
  onRematch: () => void;
}> = ({ match, myPublicId, onSendAction, onSendChat, onRematch }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const discsRef = useRef<CarromDiscState[]>([]);
  const latestServerDiscsRef = useRef<CarromDiscSnapshotData[]>(match.carromDiscs || []);
  const draggingRef = useRef(false);
  const dragWorldRef = useRef<{ x: number; y: number } | null>(null);
  const strikerWorldXRef = useRef(CARROM_BOARD_SIZE / 2);
  const animatingShotRef = useRef(false);
  const shotTickRef = useRef(0);
  const shotMaxTicksRef = useRef(360);
  const lastShotSeqRef = useRef(0);
  const lastSlideEmitRef = useRef(0);
  const lastCollisionSfxRef = useRef(0);
  const soundEnabledRef = useRef(true);
  const clockOffsetRef = useRef(0);
  const onSendActionRef = useRef(onSendAction);

  useEffect(() => {
    onSendActionRef.current = onSendAction;
  }, [onSendAction]);

  const me = match.players.find((p) => p.publicId === myPublicId || p.uid === myPublicId) || match.players[0];
  const opp = match.players.find((p) => p.publicId !== me?.publicId) || match.players[1];

  const mySide: 'white' | 'black' = me?.carromSide === 'black' ? 'black' : 'white';
  const oppSide: 'white' | 'black' = mySide === 'white' ? 'black' : 'white';
  const activePlayer = match.players.find((p) => p.publicId === match.turnPlayerUid) || match.players[match.turnIndex] || me;
  const activeSide: 'white' | 'black' = activePlayer?.carromSide === 'black' ? 'black' : 'white';
  // Flip board 180 degrees for Black side so BOTH players always play from the bottom of their own screen
  const isFlipped = mySide === 'black';
  const isFlippedRef = useRef(isFlipped);
  isFlippedRef.current = isFlipped;
  const activeSideRef = useRef(activeSide);
  activeSideRef.current = activeSide;

  const isMyTurn = match.status === 'playing' && match.turnPlayerUid === me?.publicId;
  const isMyTurnRef = useRef(isMyTurn);
  isMyTurnRef.current = isMyTurn;

  const [viewStrikerX, setViewStrikerX] = useState(CARROM_BOARD_SIZE / 2);
  const [isAnimating, setIsAnimating] = useState(false);
  const [countdownLabel, setCountdownLabel] = useState<string | null>(null);
  const [showChatDrawer, setShowChatDrawer] = useState(false);
  const [showMenuModal, setShowMenuModal] = useState(false);
  const [showRulesPanel, setShowRulesPanel] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [chatInput, setChatInput] = useState('');
  const [seenChatCount, setSeenChatCount] = useState(0);

  soundEnabledRef.current = soundEnabled;
  const countdownLockedRef = useRef(false);

  // Align client clock to server clock for synchronized 3-2-1-GO countdown
  useEffect(() => {
    if (typeof match.serverNow === 'number' && Number.isFinite(match.serverNow)) {
      clockOffsetRef.current = match.serverNow - Date.now();
    }
  }, [match.serverNow]);

  useEffect(() => {
    const endsAt = match.carromCountdownEndsAt;
    if (!endsAt || match.status !== 'playing') {
      countdownLockedRef.current = false;
      setCountdownLabel(null);
      return;
    }
    const updateCountdown = () => {
      const serverNow = Date.now() + clockOffsetRef.current;
      const remaining = endsAt - serverNow;
      if (remaining > 2500) {
        countdownLockedRef.current = true;
        setCountdownLabel('3');
      } else if (remaining > 1500) {
        countdownLockedRef.current = true;
        setCountdownLabel('2');
      } else if (remaining > 550) {
        countdownLockedRef.current = true;
        setCountdownLabel('1');
      } else if (remaining > -450) {
        countdownLockedRef.current = remaining > 0;
        setCountdownLabel('GO!');
      } else {
        countdownLockedRef.current = false;
        setCountdownLabel(null);
      }
    };
    updateCountdown();
    const timer = window.setInterval(updateCountdown, 80);
    return () => window.clearInterval(timer);
  }, [match.carromCountdownEndsAt, match.status, match.roundNumber]);

  const chatMessages = match.chatMessages || [];
  useEffect(() => {
    if (showChatDrawer) {
      setSeenChatCount(chatMessages.length);
    }
  }, [showChatDrawer, chatMessages.length]);
  const unreadChatCount = showChatDrawer ? 0 : Math.max(0, chatMessages.length - seenChatCount);

  // Reset shot sequence cleanly on new match / rematch
  useEffect(() => {
    lastShotSeqRef.current = 0;
    animatingShotRef.current = false;
    draggingRef.current = false;
    dragWorldRef.current = null;
    setIsAnimating(false);
    setConfirmResign(false);
    setShowMenuModal(false);
    setShowRulesPanel(false);
    const center = CARROM_BOARD_SIZE / 2;
    strikerWorldXRef.current = center;
    setViewStrikerX(center);
  }, [match.id, match.roundNumber]);

  // Keep latest authoritative discs snapshot synced
  useEffect(() => {
    latestServerDiscsRef.current = match.carromDiscs || [];
    if (animatingShotRef.current) return;
    if (!match.carromDiscs || match.carromDiscs.length === 0) return;
    const hydrated = hydrateCarromDiscs(match.carromDiscs);
    const striker = hydrated.find((d) => d.color === 'striker');
    if (striker) {
      const targetBaselineY = getBaselineYForSide(activeSide);
      striker.y = targetBaselineY;
      if (!isMyTurn) {
        const syncedX = typeof match.carromStrikerX === 'number' ? match.carromStrikerX : striker.x;
        striker.x = syncedX;
        strikerWorldXRef.current = syncedX;
        setViewStrikerX(isFlipped ? CARROM_BOARD_SIZE - syncedX : syncedX);
      } else {
        strikerWorldXRef.current = striker.x;
        setViewStrikerX(isFlipped ? CARROM_BOARD_SIZE - striker.x : striker.x);
      }
    }
    discsRef.current = hydrated;
  }, [match.carromDiscs, match.carromStrikerX, match.turnPlayerUid, match.roundNumber, activeSide, isMyTurn, isFlipped]);

  // Trigger synchronized server-authoritative shot animation on both devices
  useEffect(() => {
    const shot = match.carromLastShot;
    if (!shot || shot.seq <= lastShotSeqRef.current) return;
    lastShotSeqRef.current = shot.seq;

    const baseSnapshot =
      match.carromPreShotDiscs && match.carromPreShotDiscs.length > 0
        ? match.carromPreShotDiscs
        : match.carromDiscs || [];
    const animatedDiscs = hydrateCarromDiscs(baseSnapshot);
    const striker = animatedDiscs.find((d) => d.color === 'striker');
    if (striker) {
      const shooterSide = shot.shooterSide || 'white';
      striker.x = shot.strikerX;
      striker.y = typeof shot.strikerY === 'number' ? shot.strikerY : getBaselineYForSide(shooterSide);
      striker.vx = shot.vx;
      striker.vy = shot.vy;
      striker.pocketed = false;
      strikerWorldXRef.current = shot.strikerX;
      setViewStrikerX(isFlipped ? CARROM_BOARD_SIZE - shot.strikerX : shot.strikerX);
      discsRef.current = animatedDiscs;
      shotTickRef.current = 0;
      shotMaxTicksRef.current = Math.max(40, Math.min(380, shot.simTicks || 360));
      animatingShotRef.current = true;
      setIsAnimating(true);
      if (soundEnabledRef.current) {
        soundFx.playClick();
      }
    }
  }, [match.carromLastShot, match.carromPreShotDiscs, match.carromDiscs, isFlipped]);

  // Main lightweight 60fps canvas renderer & deterministic animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = CARROM_BOARD_SIZE * dpr;
    canvas.height = CARROM_BOARD_SIZE * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const SIZE = CARROM_BOARD_SIZE;
    const FRAME = CARROM_FRAME;
    const CX = SIZE / 2;
    const CY = SIZE / 2;
    const pockets = getCarromPockets();

    const toView = (wx: number, wy: number) =>
      isFlippedRef.current ? { x: SIZE - wx, y: SIZE - wy } : { x: wx, y: wy };

    const drawSmallCrown = (x: number, y: number, scale: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      const cg = ctx.createLinearGradient(0, -14, 0, 8);
      cg.addColorStop(0, '#FEF08A');
      cg.addColorStop(0.55, '#F59E0B');
      cg.addColorStop(1, '#B45309');
      ctx.fillStyle = cg;
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-16, 6);
      ctx.lineTo(-19, -9);
      ctx.lineTo(-8, -2);
      ctx.lineTo(0, -14);
      ctx.lineTo(8, -2);
      ctx.lineTo(19, -9);
      ctx.lineTo(16, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Crown base band + center gem
      ctx.fillStyle = '#FDE047';
      ctx.fillRect(-15, 4, 30, 4);
      ctx.fillStyle = '#BE123C';
      ctx.beginPath();
      ctx.arc(0, 1, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const drawGoldText = (text: string, x: number, y: number, fontSize: number) => {
      ctx.save();
      ctx.font = `900 ${fontSize}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(2, fontSize * 0.12);
      ctx.strokeStyle = '#4A1803';
      ctx.strokeText(text, x, y);
      const tg = ctx.createLinearGradient(x, y - fontSize * 0.55, x, y + fontSize * 0.55);
      tg.addColorStop(0, '#FFF7CC');
      tg.addColorStop(0.45, '#FACC15');
      tg.addColorStop(1, '#B45309');
      ctx.fillStyle = tg;
      ctx.fillText(text, x, y);
      ctx.restore();
    };

    let raf = 0;
    const render = () => {
      if (typeof document !== 'undefined' && document.hidden && !animatingShotRef.current) {
        raf = requestAnimationFrame(render);
        return;
      }

      // Advance deterministic shot playback synced with server physics
      if (animatingShotRef.current) {
        shotTickRef.current += 1;
        const step = stepCarromPhysics(discsRef.current, pockets);
        const now = performance.now();
        if (step.hadCollision && soundEnabledRef.current && now - lastCollisionSfxRef.current > 65) {
          lastCollisionSfxRef.current = now;
          soundFx.playClick();
        }
        if ((step.pocketedWhite + step.pocketedBlack + step.pocketedQueen) > 0 && soundEnabledRef.current) {
          soundFx.playGift();
        }
        if (!step.anyMoving || shotTickRef.current >= shotMaxTicksRef.current + 20) {
          animatingShotRef.current = false;
          setIsAnimating(false);
          // Snap cleanly to authoritative server disc state after playback completes
          if (latestServerDiscsRef.current.length > 0) {
            const settled = hydrateCarromDiscs(latestServerDiscsRef.current);
            const st = settled.find((d) => d.color === 'striker');
            if (st) {
              st.y = getBaselineYForSide(activeSideRef.current);
              strikerWorldXRef.current = st.x;
              setViewStrikerX(isFlippedRef.current ? SIZE - st.x : st.x);
            }
            discsRef.current = settled;
          }
        }
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, SIZE, SIZE);

      // 1. OUTER ROYAL PURPLE-GOLD METALLIC FRAME
      const outerGrad = ctx.createLinearGradient(0, 0, SIZE, SIZE);
      outerGrad.addColorStop(0, '#4E125F');
      outerGrad.addColorStop(0.5, '#2A0739');
      outerGrad.addColorStop(1, '#441054');
      ctx.fillStyle = outerGrad;
      ctx.beginPath();
      ctx.roundRect(4, 4, SIZE - 8, SIZE - 8, 28);
      ctx.fill();

      // Subtle magenta-purple edge trim
      ctx.strokeStyle = '#C026D3';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(5, 5, SIZE - 10, SIZE - 10, 27);
      ctx.stroke();

      // Gold metallic corner bumpers & side bars (matching reference)
      const goldGrad = ctx.createLinearGradient(0, 0, SIZE, SIZE);
      goldGrad.addColorStop(0, '#FEF08A');
      goldGrad.addColorStop(0.4, '#F59E0B');
      goldGrad.addColorStop(0.75, '#D97706');
      goldGrad.addColorStop(1, '#FDE047');

      ctx.strokeStyle = goldGrad;
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      // 4 corner arcs
      const cR = 25;
      const cLen = 54;
      const corners: Array<[number, number, number, number, number, number]> = [
        [cLen, 6, 6, 6, 6, cLen],
        [SIZE - cLen, 6, SIZE - 6, 6, SIZE - 6, cLen],
        [cLen, SIZE - 6, 6, SIZE - 6, 6, SIZE - cLen],
        [SIZE - cLen, SIZE - 6, SIZE - 6, SIZE - 6, SIZE - 6, SIZE - cLen],
      ];
      for (const [x1, y1, cxp, cyp, x2, y2] of corners) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.arcTo(cxp, cyp, x2, y2, cR);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      // Left & right golden center rail accents
      ctx.fillStyle = goldGrad;
      ctx.beginPath();
      ctx.moveTo(4, CY - 44);
      ctx.lineTo(13, CY - 32);
      ctx.lineTo(13, CY + 32);
      ctx.lineTo(4, CY + 44);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(SIZE - 4, CY - 44);
      ctx.lineTo(SIZE - 13, CY - 32);
      ctx.lineTo(SIZE - 13, CY + 32);
      ctx.lineTo(SIZE - 4, CY + 44);
      ctx.closePath();
      ctx.fill();

      // 2. HONEY-AMBER WOOD PLAYING SURFACE
      const woodGrad = ctx.createRadialGradient(CX, CY, 24, CX, CY, SIZE * 0.68);
      woodGrad.addColorStop(0, '#F5BE7C');
      woodGrad.addColorStop(0.55, '#E49D52');
      woodGrad.addColorStop(1, '#C57B35');
      ctx.fillStyle = woodGrad;
      ctx.beginPath();
      ctx.roundRect(FRAME, FRAME, SIZE - FRAME * 2, SIZE - FRAME * 2, 12);
      ctx.fill();

      // Lightweight warm wood grain streaks
      ctx.strokeStyle = 'rgba(130, 62, 16, 0.08)';
      ctx.lineWidth = 1;
      for (let y = FRAME + 6; y < SIZE - FRAME; y += 8) {
        ctx.beginPath();
        ctx.moveTo(FRAME + 2, y);
        ctx.lineTo(SIZE - FRAME - 2, y);
        ctx.stroke();
      }

      // Inner dark frame recess bevel
      ctx.strokeStyle = 'rgba(66, 22, 8, 0.62)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(FRAME, FRAME, SIZE - FRAME * 2, SIZE - FRAME * 2, 12);
      ctx.stroke();

      // 3. DIAGONAL CORNER ARROWS WITH DIAMOND FLETCHING
      ctx.strokeStyle = '#7E261A';
      ctx.lineWidth = 1.4;
      ctx.fillStyle = '#8F2D1E';
      const arrowPairs: Array<[number, number, number, number]> = [
        [70, 70, 152, 152],
        [SIZE - 70, 70, SIZE - 152, 152],
        [70, SIZE - 70, 152, SIZE - 152],
        [SIZE - 70, SIZE - 70, SIZE - 152, SIZE - 152],
      ];
      for (const [sx, sy, ex, ey] of arrowPairs) {
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        // Small diamond accent near outer corner & inner tip
        const ang = Math.atan2(ey - sy, ex - sx);
        for (const t of [0.16, 0.88]) {
          const px = sx + (ex - sx) * t;
          const py = sy + (ey - sy) * t;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(ang);
          ctx.beginPath();
          ctx.moveTo(7, 0);
          ctx.lineTo(0, 3.2);
          ctx.lineTo(-7, 0);
          ctx.lineTo(0, -3.2);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      // 4. FOUR BASELINES WITH CRIMSON END CIRCLES
      const drawBaseline = (x1: number, y1: number, x2: number, y2: number, vertical: boolean) => {
        ctx.strokeStyle = '#7A2318';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        if (vertical) {
          ctx.moveTo(x1 - 9, y1);
          ctx.lineTo(x2 - 9, y2);
          ctx.moveTo(x1 + 9, y1);
          ctx.lineTo(x2 + 9, y2);
        } else {
          ctx.moveTo(x1, y1 - 9);
          ctx.lineTo(x2, y2 - 9);
          ctx.moveTo(x1, y1 + 9);
          ctx.lineTo(x2, y2 + 9);
        }
        ctx.stroke();

        for (const [ex, ey] of [[x1, y1], [x2, y2]]) {
          ctx.fillStyle = '#C23B26';
          ctx.beginPath();
          ctx.arc(ex, ey, 9.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#7A2318';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255, 226, 184, 0.65)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(ex, ey, 6.8, 0, Math.PI * 2);
          ctx.stroke();
        }
      };
      drawBaseline(CARROM_BASELINE_MIN_X, 76, CARROM_BASELINE_MAX_X, 76, false);
      drawBaseline(CARROM_BASELINE_MIN_X, SIZE - 76, CARROM_BASELINE_MAX_X, SIZE - 76, false);
      drawBaseline(76, CARROM_BASELINE_MIN_X, 76, CARROM_BASELINE_MAX_X, true);
      drawBaseline(SIZE - 76, CARROM_BASELINE_MIN_X, SIZE - 76, CARROM_BASELINE_MAX_X, true);

      // 5. UPRIGHT OG VELOCITY CENTER MEDALLION (ALWAYS UPRIGHT FOR BOTH PLAYERS)
      ctx.save();
      ctx.translate(CX, CY);
      const medGrad = ctx.createRadialGradient(0, -10, 6, 0, 0, 56);
      medGrad.addColorStop(0, '#6B133D');
      medGrad.addColorStop(0.65, '#470A27');
      medGrad.addColorStop(1, '#2D0519');
      ctx.fillStyle = medGrad;
      ctx.beginPath();
      ctx.arc(0, 0, 55, 0, Math.PI * 2);
      ctx.fill();

      // Double gold medallion border
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, 50.5, 0, Math.PI * 2);
      ctx.stroke();

      // Golden laurel arcs left & right inside medallion
      ctx.fillStyle = '#F59E0B';
      for (const sideSign of [-1, 1]) {
        for (let i = 0; i < 8; i++) {
          const theta = (0.36 + i * 0.24) * Math.PI * 0.55;
          const lx = sideSign * Math.sin(theta) * 41;
          const ly = Math.cos(theta) * 41 + 3;
          ctx.save();
          ctx.translate(lx, ly);
          ctx.rotate(sideSign * (-theta + 0.5));
          ctx.beginPath();
          ctx.ellipse(0, 0, 5.2, 2.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Crown & OG emblem in center medallion
      drawSmallCrown(0, -25, 0.72);
      drawGoldText('OG', 0, 6, 30);

      // Center Queen spot marker
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 6. FOUR CORNER POCKETS
      for (const pk of pockets) {
        const vp = toView(pk.x, pk.y);
        const pGrad = ctx.createRadialGradient(vp.x, vp.y, 2, vp.x, vp.y, CARROM_POCKET_RADIUS);
        pGrad.addColorStop(0, '#010103');
        pGrad.addColorStop(0.75, '#09070B');
        pGrad.addColorStop(1, '#2E111B');
        ctx.fillStyle = pGrad;
        ctx.beginPath();
        ctx.arc(vp.x, vp.y, CARROM_POCKET_RADIUS, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // 7. UPRIGHT TOP & BOTTOM OG CREST PLATES ON THE FRAME
      // Top OG Crown Winged Plate
      ctx.save();
      ctx.fillStyle = '#330847';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(CX - 56, 5);
      ctx.lineTo(CX + 56, 5);
      ctx.lineTo(CX + 38, 28);
      ctx.lineTo(CX - 38, 28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      drawSmallCrown(CX, 8, 0.52);
      drawGoldText('OG', CX, 20, 14);
      ctx.restore();

      // Bottom OG Plate
      ctx.save();
      ctx.fillStyle = '#330847';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(CX - 36, SIZE - 27);
      ctx.lineTo(CX + 36, SIZE - 27);
      ctx.lineTo(CX + 50, SIZE - 5);
      ctx.lineTo(CX - 50, SIZE - 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      drawGoldText('OG', CX, SIZE - 15.5, 14);
      ctx.restore();

      // 8. DRAW 19 OG-BRANDED CARROM PIECES + STRIKER
      const discs = discsRef.current;
      const strikerOverlap =
        isMyTurnRef.current &&
        !animatingShotRef.current &&
        (() => {
          const st = discs.find((d) => d.color === 'striker');
          return st ? !isStrikerPositionClear(discs, st.x, st.y) : false;
        })();

      for (const d of discs) {
        if (d.pocketed) continue;
        const vp = toView(d.x, d.y);

        // Contact drop shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
        ctx.beginPath();
        ctx.arc(vp.x + 1.8, vp.y + 2.6, d.r, 0, Math.PI * 2);
        ctx.fill();

        if (d.color === 'striker') {
          // Reference-matched White-Rimmed Purple-Gold OG Striker
          const sg = ctx.createRadialGradient(vp.x - d.r * 0.3, vp.y - d.r * 0.3, 1, vp.x, vp.y, d.r);
          sg.addColorStop(0, '#FFFFFF');
          sg.addColorStop(0.76, '#E2E8F0');
          sg.addColorStop(1, '#94A3B8');
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(vp.x, vp.y, d.r, 0, Math.PI * 2);
          ctx.fill();

          // Royal purple core with gold ring
          ctx.fillStyle = '#3B0754';
          ctx.beginPath();
          ctx.arc(vp.x, vp.y, d.r * 0.68, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = strikerOverlap ? '#EF4444' : '#FACC15';
          ctx.lineWidth = 1.8;
          ctx.stroke();

          // Bold OG letters inside striker
          drawGoldText('OG', vp.x, vp.y + 0.5, 8.6);

          if (strikerOverlap) {
            ctx.strokeStyle = '#EF4444';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(vp.x, vp.y, d.r + 3, 0, Math.PI * 2);
            ctx.stroke();
          }
          continue;
        }

        // White / Black / Red Queen pieces — unmistakable contrast + crisp OG embossing
        const pg = ctx.createRadialGradient(vp.x - d.r * 0.32, vp.y - d.r * 0.32, 1, vp.x, vp.y, d.r);
        if (d.color === 'white') {
          pg.addColorStop(0, '#FFFDF7');
          pg.addColorStop(0.68, '#F2DFC0');
          pg.addColorStop(1, '#C59F6D');
        } else if (d.color === 'black') {
          pg.addColorStop(0, '#4B4B57');
          pg.addColorStop(0.55, '#18181E');
          pg.addColorStop(1, '#070709');
        } else {
          pg.addColorStop(0, '#FF6074');
          pg.addColorStop(0.58, '#DC1B30');
          pg.addColorStop(1, '#7F0D1B');
        }
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(vp.x, vp.y, d.r, 0, Math.PI * 2);
        ctx.fill();

        // Concentric turned-wood groove
        ctx.strokeStyle =
          d.color === 'black'
            ? 'rgba(255, 255, 255, 0.24)'
            : d.color === 'queen'
              ? 'rgba(254, 240, 138, 0.72)'
              : 'rgba(139, 86, 36, 0.36)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(vp.x, vp.y, d.r * 0.7, 0, Math.PI * 2);
        ctx.stroke();

        // Subtle OG mark keeping color identity crystal clear
        ctx.save();
        ctx.font = '800 5.6px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle =
          d.color === 'black'
            ? 'rgba(226, 232, 240, 0.48)'
            : d.color === 'queen'
              ? 'rgba(254, 240, 138, 0.9)'
              : 'rgba(133, 77, 14, 0.52)';
        ctx.fillText('OG', vp.x, vp.y + 0.4);
        ctx.restore();
      }

      // 9. REFERENCE-MATCHED DOTTED AIM CIRCLE + PULLBACK DOTS + CRIMSON-GOLD ARROW
      const striker = discs.find((d) => d.color === 'striker');
      if (
        striker &&
        draggingRef.current &&
        dragWorldRef.current &&
        isMyTurnRef.current &&
        !animatingShotRef.current &&
        !countdownLockedRef.current &&
        !strikerOverlap
      ) {
        const sv = toView(striker.x, striker.y);
        const dv = toView(dragWorldRef.current.x, dragWorldRef.current.y);
        const dx = sv.x - dv.x;
        const dy = sv.y - dv.y;
        const pullDist = Math.min(96, Math.hypot(dx, dy));

        if (pullDist > 6) {
          const angle = Math.atan2(dy, dx);
          const ringR = Math.max(38, Math.min(92, pullDist * 0.96));

          // Dotted black aiming circle around striker (exact match to reference)
          ctx.save();
          ctx.setLineDash([2.4, 4.4]);
          ctx.strokeStyle = 'rgba(18, 8, 12, 0.85)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sv.x, sv.y, ringR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          // Pullback power dots behind striker
          const dotSteps = 6;
          for (let i = 1; i <= dotSteps; i++) {
            const frac = i / dotSteps;
            const px = sv.x - Math.cos(angle) * (16 + pullDist * 0.72 * frac);
            const py = sv.y - Math.sin(angle) * (16 + pullDist * 0.72 * frac);
            ctx.fillStyle = `rgba(60, 22, 16, ${0.85 - frac * 0.45})`;
            ctx.beginPath();
            ctx.arc(px, py, Math.max(1.8, 3.8 - frac * 1.6), 0, Math.PI * 2);
            ctx.fill();
          }

          // Forward crimson-to-gold launch arrow with crisp triangular arrowhead
          const arrowLen = 28 + pullDist * 0.76;
          const startX = sv.x + Math.cos(angle) * 16;
          const startY = sv.y + Math.sin(angle) * 16;
          const tipX = sv.x + Math.cos(angle) * arrowLen;
          const tipY = sv.y + Math.sin(angle) * arrowLen;
          const shaftEndX = sv.x + Math.cos(angle) * (arrowLen - 11);
          const shaftEndY = sv.y + Math.sin(angle) * (arrowLen - 11);

          const arrowGrad = ctx.createLinearGradient(startX, startY, tipX, tipY);
          arrowGrad.addColorStop(0, '#DC2626');
          arrowGrad.addColorStop(0.55, '#F97316');
          arrowGrad.addColorStop(1, '#FDE047');

          ctx.strokeStyle = arrowGrad;
          ctx.lineWidth = 6.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(startX, startY);
          ctx.lineTo(shaftEndX, shaftEndY);
          ctx.stroke();

          ctx.fillStyle = '#FACC15';
          ctx.strokeStyle = '#991B1B';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(tipX, tipY);
          ctx.lineTo(
            shaftEndX + Math.cos(angle + Math.PI * 0.62) * 9.5,
            shaftEndY + Math.sin(angle + Math.PI * 0.62) * 9.5
          );
          ctx.lineTo(
            shaftEndX + Math.cos(angle - Math.PI * 0.62) * 9.5,
            shaftEndY + Math.sin(angle - Math.PI * 0.62) * 9.5
          );
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }

      ctx.restore();
      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, []);

  const getWorldCoordsFromEvent = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const vx = ((e.clientX - rect.left) / rect.width) * CARROM_BOARD_SIZE;
    const vy = ((e.clientY - rect.top) / rect.height) * CARROM_BOARD_SIZE;
    return isFlipped
      ? { x: CARROM_BOARD_SIZE - vx, y: CARROM_BOARD_SIZE - vy }
      : { x: vx, y: vy };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isMyTurn || animatingShotRef.current || countdownLockedRef.current) return;
    const pt = getWorldCoordsFromEvent(e);
    const striker = discsRef.current.find((d) => d.color === 'striker');
    if (!striker) return;
    if (Math.hypot(pt.x - striker.x, pt.y - striker.y) <= 46) {
      e.currentTarget.setPointerCapture(e.pointerId);
      draggingRef.current = true;
      dragWorldRef.current = pt;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current) return;
    dragWorldRef.current = getWorldCoordsFromEvent(e);
  };

  const handlePointerUp = () => {
    if (!draggingRef.current || !dragWorldRef.current) return;
    draggingRef.current = false;
    const striker = discsRef.current.find((d) => d.color === 'striker');
    if (
      striker &&
      isMyTurn &&
      !animatingShotRef.current &&
      !countdownLockedRef.current &&
      isStrikerPositionClear(discsRef.current, striker.x, striker.y)
    ) {
      const dx = striker.x - dragWorldRef.current.x;
      const dy = striker.y - dragWorldRef.current.y;
      const dist = Math.min(96, Math.hypot(dx, dy));
      if (dist >= 10) {
        const speed = Math.max(CARROM_MIN_SHOT_SPEED, Math.min(CARROM_MAX_SHOT_SPEED, dist * 0.215));
        const scale = speed / dist;
        onSendAction({
          type: 'carrom_shot',
          strikerX: Number(striker.x.toFixed(1)),
          vx: Number((dx * scale).toFixed(2)),
          vy: Number((dy * scale).toFixed(2)),
        });
      }
    }
    dragWorldRef.current = null;
  };

  const handleSlideStriker = (nextViewX: number) => {
    const clampedViewX = Math.max(CARROM_BASELINE_MIN_X, Math.min(CARROM_BASELINE_MAX_X, nextViewX));
    const worldX = isFlipped ? CARROM_BOARD_SIZE - clampedViewX : clampedViewX;
    setViewStrikerX(clampedViewX);
    strikerWorldXRef.current = worldX;
    const striker = discsRef.current.find((d) => d.color === 'striker');
    if (striker && !animatingShotRef.current) {
      striker.x = worldX;
      striker.y = getBaselineYForSide(mySide);
    }
    const now = Date.now();
    if (isMyTurn && !animatingShotRef.current && now - lastSlideEmitRef.current > 90) {
      lastSlideEmitRef.current = now;
      onSendAction({ type: 'carrom_slide', strikerX: Number(worldX.toFixed(1)) });
    }
  };

  const handleSendQuickOrText = (rawText: string) => {
    const text = rawText.trim();
    if (!text) return;
    onSendChat(text);
    setChatInput('');
  };

  const didIWin = Boolean(match.winnerUid && me && (match.winnerUid === me.publicId || match.winnerUid === me.uid));
  const sliderPct =
    ((viewStrikerX - CARROM_BASELINE_MIN_X) / (CARROM_BASELINE_MAX_X - CARROM_BASELINE_MIN_X)) * 100;
  const myDisplayLevel = Math.max(1, (me?.vipLevel || 0) * 3 + 1);
  const oppDisplayLevel = Math.max(1, (opp?.vipLevel || 0) * 3 + 1);

  return (
    <div className="relative mx-auto flex w-full max-w-[440px] flex-col gap-2.5 select-none">
      {/* TOP DUAL-PLAYER HUD + OG GOLDEN COIN REWARD POT */}
      <div className="flex items-start justify-between gap-2 px-1 pt-0.5">
        {/* Left Player (You) */}
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
          <div className="flex items-center gap-2">
            <div className="relative shrink-0">
              <CarromStarLevelBadge level={myDisplayLevel} position="left" />
              <div
                className={`relative overflow-hidden rounded-xl border-2 p-0.5 transition-all ${
                  match.turnPlayerUid === me?.publicId && match.status === 'playing'
                    ? 'border-amber-300 bg-gradient-to-b from-amber-300 to-amber-600 shadow-[0_0_12px_rgba(251,191,36,0.55)]'
                    : 'border-amber-500/75 bg-amber-900/40'
                }`}
              >
                <div className="overflow-hidden rounded-[9px] bg-[#1E082B]">
                  <AvatarArt avatar={makeAvatarConfig(me)} size={46} />
                </div>
                <span className="pointer-events-none absolute inset-x-1 bottom-0.5 rounded-sm bg-[#3B0754]/95 px-1 text-center text-[8px] font-black tracking-wider text-amber-300 ring-1 ring-amber-400/70">
                  OG
                </span>
              </div>
            </div>
            <div className="min-w-0">
              <div className="truncate text-[13px] font-extrabold text-white drop-shadow-sm">
                {me?.name || 'You'}
              </div>
              <div className="text-[10px] font-bold text-amber-300/90">
                {mySide === 'white' ? 'White Side' : 'Black Side'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 pl-1">
            <span className="font-mono-tabular text-2xl leading-none font-black text-white">
              {me?.score ?? 0}
            </span>
            <CarromPieceBadge side={mySide} size={24} />
          </div>
        </div>

        {/* Center Stacked New OG Golden Coins + Reward Display */}
        <div className="flex shrink-0 flex-col items-center pt-0.5">
          <div className="relative flex h-12 w-16 items-center justify-center">
            <div className="absolute -left-0.5 bottom-0.5 opacity-85">
              <ZayroCoinArt size={30} />
            </div>
            <div className="relative z-10 translate-x-2">
              <ZayroCoinArt size={42} />
            </div>
          </div>
          <div className="mt-0.5 font-mono-tabular text-lg leading-none font-black tracking-tight text-white">
            +{match.rewardPoints.toLocaleString()}
          </div>
          <div className="mt-0.5 text-[9.5px] font-bold tracking-wider text-amber-300/85 uppercase">
            Target 60 PTS
          </div>
        </div>

        {/* Right Player (Opponent) */}
        <div className="flex min-w-0 flex-1 flex-col items-end gap-1.5">
          <div className="flex items-center justify-end gap-2">
            <div className="min-w-0 text-right">
              <div className="truncate text-[13px] font-extrabold text-white drop-shadow-sm">
                {opp?.name || 'Opponent'}
              </div>
              <div className="text-[10px] font-bold text-fuchsia-200/80">
                {oppSide === 'white' ? 'White Side' : 'Black Side'}
              </div>
            </div>
            <div className="relative shrink-0">
              <CarromStarLevelBadge level={oppDisplayLevel} position="right" />
              <div
                className={`relative overflow-hidden rounded-xl border-2 p-0.5 transition-all ${
                  match.turnPlayerUid === opp?.publicId && match.status === 'playing'
                    ? 'border-amber-300 bg-gradient-to-b from-amber-300 to-amber-600 shadow-[0_0_12px_rgba(251,191,36,0.55)]'
                    : 'border-amber-500/75 bg-amber-900/40'
                }`}
              >
                <div className="overflow-hidden rounded-[9px] bg-[#1E082B]">
                  <AvatarArt avatar={makeAvatarConfig(opp)} size={46} />
                </div>
                <span className="pointer-events-none absolute inset-x-1 bottom-0.5 rounded-sm bg-[#3B0754]/95 px-1 text-center text-[8px] font-black tracking-wider text-amber-300 ring-1 ring-amber-400/70">
                  OG
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 pr-1">
            <CarromPieceBadge side={oppSide} size={24} />
            <span className="font-mono-tabular text-2xl leading-none font-black text-white">
              {opp?.score ?? 0}
            </span>
          </div>
        </div>
      </div>

      {/* CARROM BOARD CANVAS STAGE */}
      <div className="relative mx-auto w-full max-w-[420px]">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="aspect-square w-full touch-none rounded-[26px] shadow-[0_18px_45px_rgba(0,0,0,0.75)]"
        />

        {/* Synchronized 3-2-1-GO Countdown Overlay */}
        {countdownLabel && match.status === 'playing' && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-[26px] bg-black/45">
            <div className="flex flex-col items-center">
              <span className="font-display text-6xl font-black tracking-wider text-amber-300 drop-shadow-[0_4px_14px_rgba(0,0,0,0.85)]">
                {countdownLabel}
              </span>
              <span className="mt-1 text-xs font-extrabold tracking-widest text-white uppercase">
                {countdownLabel === 'GO!' ? 'Break Shot!' : 'Get Ready'}
              </span>
            </div>
          </div>
        )}

        {/* Match Finished Overlay */}
        {match.status === 'finished' && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center rounded-[26px] bg-[#12031B]/90 p-5 text-center backdrop-blur-sm">
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-2xl border ${
                didIWin
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
                  : 'border-rose-400/50 bg-rose-500/20 text-rose-300'
              }`}
            >
              {didIWin ? <Trophy className="h-6 w-6" /> : <ShieldAlert className="h-6 w-6" />}
            </div>
            <div
              className={`font-display mt-2.5 text-2xl font-black ${
                didIWin ? 'text-amber-300' : 'text-rose-400'
              }`}
            >
              {didIWin ? `Victory! +${match.rewardPoints} PTS` : 'Defeat'}
            </div>
            <p className="mt-1 max-w-xs text-xs text-slate-200">
              {match.finishReason || 'Carrom match complete.'}
            </p>
            <button
              type="button"
              onClick={onRematch}
              disabled={Boolean(me?.rematchRequested)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 px-6 py-2.5 text-xs font-black text-slate-950 shadow-lg hover:brightness-110 disabled:opacity-70"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{me?.rematchRequested ? 'Waiting for rematch...' : 'Rematch'}</span>
            </button>
          </div>
        )}
      </div>

      {/* REFERENCE-MATCHED WOODEN STRIKER SLIDER WITH OG STRIKER THUMB */}
      <div className="mx-auto w-full max-w-[360px] pt-1">
        <div className="relative flex h-10 items-center rounded-full border-2 border-[#C026D3]/65 bg-gradient-to-b from-[#6B2F0E] via-[#C8742E] to-[#6A2E0D] px-4 shadow-[inset_0_2px_6px_rgba(0,0,0,0.55),0_0_0_1px_rgba(250,204,21,0.4)]">
          <div className="pointer-events-none h-2 w-full rounded-full bg-gradient-to-r from-[#522108]/75 via-[#F4A653]/65 to-[#522108]/75" />
          {/* Custom OG Striker Thumb */}
          <div
            className="pointer-events-none absolute top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-slate-200 bg-gradient-to-b from-white to-slate-300 shadow-lg"
            style={{ left: `calc(20px + ${sliderPct / 100} * (100% - 40px))` }}
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full border border-amber-400 bg-[#3B0754] text-[9px] font-black text-amber-300">
              OG
            </span>
          </div>
          <input
            type="range"
            min={CARROM_BASELINE_MIN_X}
            max={CARROM_BASELINE_MAX_X}
            step={1}
            value={Math.round(viewStrikerX)}
            disabled={!isMyTurn || isAnimating || Boolean(countdownLabel)}
            onChange={(e) => handleSlideStriker(Number(e.target.value))}
            aria-label="Position Carrom Striker"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          />
        </div>
      </div>

      {/* BOTTOM ACTION ROW: CHAT BUTTON (LEFT) · COMPACT TURN STATUS (CENTER) · MENU BUTTON (RIGHT) */}
      <div className="flex items-center justify-between gap-2 px-1 pt-0.5">
        <button
          type="button"
          onClick={() => setShowChatDrawer(true)}
          aria-label="Open match chat"
          className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-amber-400 bg-[#2C073D] text-amber-300 shadow-[0_4px_14px_rgba(0,0,0,0.65)] transition-transform active:scale-95"
        >
          <MessageCircle className="h-5 w-5 fill-amber-400 text-amber-400" />
          {unreadChatCount > 0 && (
            <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 font-mono-tabular text-[10px] font-black text-white">
              {unreadChatCount > 9 ? '9+' : unreadChatCount}
            </span>
          )}
        </button>

        <div className="min-w-0 flex-1 text-center">
          <div className="truncate text-[11px] font-bold text-amber-200">
            {match.carromQueenState === 'pending_cover'
              ? 'Queen pocketed — pocket your piece next to cover (+30 PTS)!'
              : isMyTurn
                ? 'Your turn — slide striker & pull back to shoot'
                : match.carromLastEvent || `Waiting for ${opp?.name || 'opponent'}...`}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setConfirmResign(false);
            setShowRulesPanel(false);
            setShowMenuModal(true);
          }}
          aria-label="Open game menu"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-amber-400 bg-[#2C073D] text-amber-300 shadow-[0_4px_14px_rgba(0,0,0,0.65)] transition-transform active:scale-95"
        >
          <Menu className="h-5 w-5 text-amber-300" />
        </button>
      </div>

      {/* LIVE MATCH CHAT DRAWER */}
      {showChatDrawer && (
        <div
          onClick={() => setShowChatDrawer(false)}
          role="presentation"
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/65 p-3 sm:items-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-amber-400/40 bg-[#1B0529] p-4 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <span className="font-display text-sm font-extrabold text-amber-200">Match Chat</span>
              <button
                type="button"
                onClick={() => setShowChatDrawer(false)}
                aria-label="Close match chat"
                className="rounded-lg p-1 text-slate-300 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {CARROM_QUICK_CHATS.map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => handleSendQuickOrText(phrase)}
                  className="rounded-full border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 text-[10.5px] font-bold text-amber-200 hover:bg-amber-500/25"
                >
                  {phrase}
                </button>
              ))}
            </div>

            <div className="zayro-scroll mt-3 max-h-48 space-y-1.5 overflow-y-auto rounded-2xl bg-black/35 p-2.5">
              {chatMessages.length === 0 ? (
                <p className="py-6 text-center text-[11px] text-slate-400">
                  No messages yet. Say hello to your opponent!
                </p>
              ) : (
                chatMessages.map((cm) => {
                  const mine = cm.senderUid === me?.publicId;
                  return (
                    <div key={cm.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                      <span className="text-[9.5px] font-bold text-slate-400">{cm.senderName}</span>
                      <span
                        className={`mt-0.5 max-w-[85%] rounded-2xl px-3 py-1.5 text-xs font-medium ${
                          mine ? 'bg-amber-500/25 text-amber-100' : 'bg-white/10 text-white'
                        }`}
                      >
                        {cm.text}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendQuickOrText(chatInput);
              }}
              className="mt-3 flex items-center gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                maxLength={200}
                placeholder="Type a message..."
                className="flex-1 rounded-xl border border-white/15 bg-black/45 px-3 py-2 text-xs text-white placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400 text-slate-950 hover:bg-amber-300"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* CARROM GAME MENU MODAL */}
      {showMenuModal && (
        <div
          onClick={() => setShowMenuModal(false)}
          role="presentation"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-3xl border border-amber-400/40 bg-[#1B0529] p-4 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <span className="font-display text-sm font-extrabold text-amber-200">Carrom Menu</span>
              <button
                type="button"
                onClick={() => setShowMenuModal(false)}
                aria-label="Close game menu"
                className="rounded-lg p-1 text-slate-300 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-2">
              <button
                type="button"
                onClick={() => setSoundEnabled((v) => !v)}
                className="flex w-full items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-white/10"
              >
                <span className="flex items-center gap-2">
                  {soundEnabled ? <Volume2 className="h-4 w-4 text-amber-300" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
                  Board Sound Effects
                </span>
                <span className={soundEnabled ? 'text-emerald-300' : 'text-slate-400'}>
                  {soundEnabled ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowRulesPanel((v) => !v)}
                className="flex w-full items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-white/10"
              >
                <span className="flex items-center gap-2">
                  <Info className="h-4 w-4 text-amber-300" />
                  Official Carrom Rules
                </span>
                <ChevronRight className={`h-4 w-4 text-slate-400 transition-transform ${showRulesPanel ? 'rotate-90' : ''}`} />
              </button>

              {showRulesPanel && (
                <div className="rounded-2xl border border-amber-400/20 bg-black/35 p-3 text-[11px] leading-relaxed text-slate-200">
                  <p>• 19 pieces: 9 White, 9 Black (10 PTS each), and 1 Red Queen (30 PTS).</p>
                  <p className="mt-1">• Pocket the Queen and cover it with your own piece on the same or immediate next shot, or the Queen returns to center.</p>
                  <p className="mt-1">• Pocketing the striker is a foul: lose turn and 1 pocketed piece returns to the board.</p>
                  <p className="mt-1">• First player to 60 PTS or to clear all 9 of their pieces wins +{match.rewardPoints} PTS.</p>
                </div>
              )}

              {match.status === 'playing' && (
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmResign) {
                      setConfirmResign(true);
                    } else {
                      setConfirmResign(false);
                      setShowMenuModal(false);
                      onSendAction({ type: 'resign' });
                    }
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-rose-400/40 bg-rose-500/20 px-3.5 py-2.5 text-xs font-extrabold text-rose-200 hover:bg-rose-500/30"
                >
                  <Flag className="h-3.5 w-3.5" />
                  <span>{confirmResign ? 'Tap again to Confirm Resign' : 'Resign Match'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================
// 2. HD 8-BALL POOL (Reference-Matched Sapphire Felt & Mahogany Rails)
// ============================================================
interface PoolPhysicsBall {
  num: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  pocketed: boolean;
}

const POOL_COLORS: Record<number, string> = {
  0: '#FFFFFF',
  1: '#FACC15',
  2: '#2563EB',
  3: '#DC2626',
  4: '#7C3AED',
  5: '#F97316',
  6: '#16A34A',
  7: '#991B1B',
  8: '#111827',
  9: '#FACC15',
  10: '#2563EB',
  11: '#DC2626',
  12: '#7C3AED',
  13: '#F97316',
  14: '#16A34A',
  15: '#991B1B',
};

const EightBallPoolGame: React.FC<{
  match: LiveGameMatchState;
  myPublicId: string;
  onSendAction: (action: Record<string, unknown>) => void;
  onRematch: () => void;
}> = ({ match, myPublicId, onSendAction, onRematch }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ballsRef = useRef<PoolPhysicsBall[]>([]);
  const aimAngleRef = useRef(0);
  const powerRef = useRef(12);
  const draggingRef = useRef(false);
  const animatingRef = useRef(false);
  const isMyShotRef = useRef(false);
  const lastSeqRef = useRef(0);
  const pocketedThisTurnRef = useRef<{ nums: number[]; foul: boolean }>({ nums: [], foul: false });
  const onSendActionRef = useRef(onSendAction);

  useEffect(() => {
    onSendActionRef.current = onSendAction;
  }, [onSendAction]);

  const [shotPower, setShotPower] = useState(55);
  const [spin, setSpin] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isAnimating, setIsAnimating] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);

  const W = 560;
  const H = 310;
  const RAIL = 26;
  const BALL_R = 8.8;

  const me = match.players.find((p) => p.publicId === myPublicId || p.uid === myPublicId) || match.players[0];
  const opp = match.players.find((p) => p.publicId !== me?.publicId) || match.players[1];
  const isMyTurn = match.status === 'playing' && match.turnPlayerUid === me?.publicId;
  const isMyTurnRef = useRef(isMyTurn);
  isMyTurnRef.current = isMyTurn;

  // Reset shot sequence tracking cleanly on rematch or match switch
  useEffect(() => {
    lastSeqRef.current = 0;
    animatingRef.current = false;
    isMyShotRef.current = false;
    setIsAnimating(false);
    setConfirmResign(false);
  }, [match.id, match.roundNumber]);

  useEffect(() => {
    if (animatingRef.current) return;
    const src = match.poolBalls || [];
    if (src.length === 0) return;
    ballsRef.current = src.map((b) => ({
      num: b.num,
      x: b.x,
      y: b.y,
      vx: 0,
      vy: 0,
      pocketed: b.pocketed,
    }));
  }, [match.poolBalls, match.roundNumber]);

  useEffect(() => {
    const shot = match.poolLastShot;
    if (!shot || shot.seq <= lastSeqRef.current) return;
    lastSeqRef.current = shot.seq;
    const cue = ballsRef.current.find((b) => b.num === 0);
    if (cue) {
      cue.x = shot.cueX;
      cue.y = shot.cueY;
      cue.pocketed = false;
      cue.vx = Math.cos(shot.angle) * shot.power;
      cue.vy = Math.sin(shot.angle) * shot.power;
      pocketedThisTurnRef.current = { nums: [], foul: false };
      animatingRef.current = true;
      setIsAnimating(true);
      isMyShotRef.current = shot.shooterPublicId === me?.publicId;
      soundFx.playClick();
    }
  }, [match.poolLastShot, me?.publicId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pockets = [
      { x: RAIL + 2, y: RAIL + 2 },
      { x: W / 2, y: RAIL - 2 },
      { x: W - RAIL - 2, y: RAIL + 2 },
      { x: RAIL + 2, y: H - RAIL - 2 },
      { x: W / 2, y: H - RAIL + 2 },
      { x: W - RAIL - 2, y: H - RAIL - 2 },
    ];

    let raf = 0;
    const render = () => {
      if (typeof document !== 'undefined' && document.hidden && !animatingRef.current) {
        raf = requestAnimationFrame(render);
        return;
      }
      ctx.save();
      ctx.scale(dpr, dpr);

      // Physics update
      const balls = ballsRef.current;
      if (animatingRef.current) {
        let moving = false;
        for (const b of balls) {
          if (b.pocketed) continue;
          b.x += b.vx;
          b.y += b.vy;
          b.vx *= 0.985;
          b.vy *= 0.985;
          if (Math.hypot(b.vx, b.vy) < 0.08) {
            b.vx = 0;
            b.vy = 0;
          } else {
            moving = true;
          }

          if (b.x < RAIL + BALL_R) {
            b.x = RAIL + BALL_R;
            b.vx = Math.abs(b.vx) * 0.86;
          }
          if (b.x > W - RAIL - BALL_R) {
            b.x = W - RAIL - BALL_R;
            b.vx = -Math.abs(b.vx) * 0.86;
          }
          if (b.y < RAIL + BALL_R) {
            b.y = RAIL + BALL_R;
            b.vy = Math.abs(b.vy) * 0.86;
          }
          if (b.y > H - RAIL - BALL_R) {
            b.y = H - RAIL - BALL_R;
            b.vy = -Math.abs(b.vy) * 0.86;
          }
        }

        // Ball-to-ball collisions
        for (let i = 0; i < balls.length; i++) {
          for (let j = i + 1; j < balls.length; j++) {
            const a = balls[i];
            const b = balls[j];
            if (a.pocketed || b.pocketed) continue;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy);
            const minD = BALL_R * 2;
            if (dist > 0.001 && dist < minD) {
              const nx = dx / dist;
              const ny = dy / dist;
              const overlap = (minD - dist) * 0.51;
              a.x -= nx * overlap;
              a.y -= ny * overlap;
              b.x += nx * overlap;
              b.y += ny * overlap;
              const dvx = b.vx - a.vx;
              const dvy = b.vy - a.vy;
              const imp = dvx * nx + dvy * ny;
              if (imp < 0) {
                const jImp = -imp * 0.94;
                a.vx -= jImp * nx;
                a.vy -= jImp * ny;
                b.vx += jImp * nx;
                b.vy += jImp * ny;
              }
            }
          }
        }

        // Pocket detection
        for (const b of balls) {
          if (b.pocketed) continue;
          for (const pk of pockets) {
            if (Math.hypot(b.x - pk.x, b.y - pk.y) < 16) {
              b.vx = 0;
              b.vy = 0;
              if (b.num === 0) {
                pocketedThisTurnRef.current.foul = true;
                b.x = 146;
                b.y = H / 2;
              } else {
                b.pocketed = true;
                pocketedThisTurnRef.current.nums.push(b.num);
                soundFx.playGift();
              }
            }
          }
        }

        if (!moving) {
          animatingRef.current = false;
          setIsAnimating(false);
          if (isMyShotRef.current) {
            isMyShotRef.current = false;
            onSendActionRef.current({
              type: 'pool_turn_result',
              pocketedNumbers: pocketedThisTurnRef.current.nums,
              foul: pocketedThisTurnRef.current.foul,
              ballsSnapshot: balls.map((b) => ({
                num: b.num,
                x: Number(b.x.toFixed(1)),
                y: Number(b.y.toFixed(1)),
                pocketed: b.pocketed,
              })),
            });
          }
        }
      }

      // ---- DRAW REFERENCE-MATCHED SAPPHIRE 8-BALL TABLE ----
      // Mahogany Wood Outer Rails
      const railGrad = ctx.createLinearGradient(0, 0, 0, H);
      railGrad.addColorStop(0, '#8E291D');
      railGrad.addColorStop(0.5, '#641810');
      railGrad.addColorStop(1, '#440F0A');
      ctx.fillStyle = railGrad;
      ctx.beginPath();
      ctx.roundRect(0, 0, W, H, 18);
      ctx.fill();

      // Chrome corner castings
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(2, 2, W - 4, H - 4, 16);
      ctx.stroke();

      // Inner blue cushion lip
      ctx.fillStyle = '#0F4C81';
      ctx.beginPath();
      ctx.roundRect(RAIL - 6, RAIL - 6, W - (RAIL - 6) * 2, H - (RAIL - 6) * 2, 8);
      ctx.fill();

      // Tournament Sapphire-Blue Felt Surface
      const feltGrad = ctx.createRadialGradient(W * 0.48, H * 0.5, 25, W * 0.5, H * 0.5, W * 0.62);
      feltGrad.addColorStop(0, '#5FA8CC');
      feltGrad.addColorStop(0.55, '#3E84AC');
      feltGrad.addColorStop(1, '#23597D');
      ctx.fillStyle = feltGrad;
      ctx.fillRect(RAIL, RAIL, W - RAIL * 2, H - RAIL * 2);

      // Subtle inner felt shadow
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 3;
      ctx.strokeRect(RAIL, RAIL, W - RAIL * 2, H - RAIL * 2);

      // Crisp White Baulk Break Line & Foot Spot
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(146, RAIL);
      ctx.lineTo(146, H - RAIL);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(392, H / 2, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Rail diamond sights
      ctx.fillStyle = '#E2E8F0';
      for (const frac of [0.22, 0.36, 0.64, 0.78]) {
        ctx.beginPath();
        ctx.arc(W * frac, 11, 2.2, 0, Math.PI * 2);
        ctx.arc(W * frac, H - 11, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 6 Leather Pockets
      for (const pk of pockets) {
        ctx.fillStyle = '#030508';
        ctx.beginPath();
        ctx.arc(pk.x, pk.y, 14.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#64748B';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Draw Glossy 3D Numbered Billiard Balls
      for (const b of balls) {
        if (b.pocketed) continue;
        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.beginPath();
        ctx.arc(b.x + 2, b.y + 2.5, BALL_R, 0, Math.PI * 2);
        ctx.fill();

        const baseColor = POOL_COLORS[b.num] || '#FFFFFF';
        if (b.num >= 9) {
          // Striped ball: ivory shell + colored center stripe
          ctx.fillStyle = '#F8FAFC';
          ctx.beginPath();
          ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
          ctx.fill();
          ctx.save();
          ctx.beginPath();
          ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
          ctx.clip();
          ctx.fillStyle = baseColor;
          ctx.fillRect(b.x - BALL_R, b.y - 4.8, BALL_R * 2, 9.6);
          ctx.restore();
        } else {
          ctx.fillStyle = baseColor;
          ctx.beginPath();
          ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
          ctx.fill();
        }

        // Specular gloss highlight
        const spec = ctx.createRadialGradient(
          b.x - BALL_R * 0.35,
          b.y - BALL_R * 0.35,
          1,
          b.x,
          b.y,
          BALL_R
        );
        spec.addColorStop(0, 'rgba(255,255,255,0.65)');
        spec.addColorStop(0.55, 'rgba(255,255,255,0.05)');
        spec.addColorStop(1, 'rgba(0,0,0,0.32)');
        ctx.fillStyle = spec;
        ctx.beginPath();
        ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
        ctx.fill();

        // Crisp number circle for balls 1-15
        if (b.num > 0) {
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(b.x, b.y, 4.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0F172A';
          ctx.font = 'bold 6.2px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(b.num), b.x, b.y + 0.4);
        }
      }

      // Aiming Guideline & Realistic Tapered Maple Cue Stick
      const cue = balls.find((b) => b.num === 0 && !b.pocketed);
      if (cue && isMyTurnRef.current && !animatingRef.current) {
        const ang = aimAngleRef.current;
        // Dotted aiming trajectory
        ctx.save();
        ctx.setLineDash([4, 5]);
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cue.x, cue.y);
        ctx.lineTo(cue.x + Math.cos(ang) * 210, cue.y + Math.sin(ang) * 210);
        ctx.stroke();
        ctx.restore();

        // Tapered cue stick drawn behind cue ball
        const pullOffset = 14 + (powerRef.current / 20) * 18;
        const tipX = cue.x - Math.cos(ang) * pullOffset;
        const tipY = cue.y - Math.sin(ang) * pullOffset;
        const buttX = cue.x - Math.cos(ang) * (pullOffset + 150);
        const buttY = cue.y - Math.sin(ang) * (pullOffset + 150);

        const cueGrad = ctx.createLinearGradient(tipX, tipY, buttX, buttY);
        cueGrad.addColorStop(0, '#38BDF8'); // chalked blue tip
        cueGrad.addColorStop(0.05, '#FDE68A'); // maple shaft
        cueGrad.addColorStop(0.62, '#D97706');
        cueGrad.addColorStop(1, '#1E1B4B'); // wrapped grip
        ctx.strokeStyle = cueGrad;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(buttX, buttY);
        ctx.stroke();
      }

      ctx.restore();
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, []);

  const updateAim = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    const cue = ballsRef.current.find((b) => b.num === 0);
    if (!cue) return;
    aimAngleRef.current = Math.atan2(y - cue.y, x - cue.x);
  };

  const handleShoot = () => {
    if (!isMyTurn || animatingRef.current) return;
    const cue = ballsRef.current.find((b) => b.num === 0);
    if (!cue) return;
    const pwr = Math.max(3, Math.min(20, (shotPower / 100) * 20));
    powerRef.current = pwr;
    onSendAction({
      type: 'pool_shot',
      angle: Number(aimAngleRef.current.toFixed(4)),
      power: Number(pwr.toFixed(2)),
      spinX: spin.x,
      spinY: spin.y,
      cueX: Number(cue.x.toFixed(1)),
      cueY: Number(cue.y.toFixed(1)),
    });
  };

  const didIWin = Boolean(match.winnerUid && me && (match.winnerUid === me.publicId || match.winnerUid === me.uid));
  const myBalls = me?.poolGroup === 'stripes' ? match.poolPocketedStripes : match.poolPocketedSolids;
  const oppBalls = opp?.poolGroup === 'stripes' ? match.poolPocketedStripes : match.poolPocketedSolids;

  return (
    <div className="space-y-2.5">
      {/* Reference-Matched Top Pool HUD with 7 Pocketed Ball Slots Per Side */}
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-cyan-400/25 bg-[#12192A]/95 px-3 py-2 shadow-lg">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <div
            className={`shrink-0 rounded-xl p-0.5 ${
              match.turnPlayerUid === me?.publicId
                ? 'ring-2 ring-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.65)]'
                : 'ring-1 ring-white/15'
            }`}
          >
            <AvatarArt avatar={makeAvatarConfig(me)} size={32} />
          </div>
          <div className="min-w-0">
            <div className="truncate text-[11px] font-extrabold text-white">
              {me?.name || 'You'}{' '}
              <span className="text-[9.5px] font-bold text-cyan-300">
                {me?.poolGroup ? `(${me.poolGroup})` : ''}
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-1">
              {Array.from({ length: 7 }).map((_, i) => {
                const ballNum = myBalls[i];
                return (
                  <span
                    key={`my-slot-${i}`}
                    className="flex h-4 w-4 items-center justify-center rounded-full border border-white/15 text-[8px] font-black"
                    style={{
                      backgroundColor: ballNum ? POOL_COLORS[ballNum] : '#090E1A',
                      color: ballNum ? '#0F172A' : '#475569',
                    }}
                  >
                    {ballNum || ''}
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        <div className="shrink-0 rounded-xl border border-amber-400/35 bg-amber-500/15 px-2 py-1 text-center">
          <div className="font-mono-tabular text-[10px] font-black text-amber-300">
            +{match.rewardPoints} PTS
          </div>
        </div>

        <div className="flex min-w-0 flex-1 items-center justify-end gap-2 text-right">
          <div className="min-w-0">
            <div className="truncate text-[11px] font-extrabold text-white">
              <span className="text-[9.5px] font-bold text-amber-300">
                {opp?.poolGroup ? `(${opp.poolGroup}) ` : ''}
              </span>
              {opp?.name || 'Opponent'}
            </div>
            <div className="mt-0.5 flex items-center justify-end gap-1">
              {Array.from({ length: 7 }).map((_, i) => {
                const ballNum = oppBalls[i];
                return (
                  <span
                    key={`opp-slot-${i}`}
                    className="flex h-4 w-4 items-center justify-center rounded-full border border-white/15 text-[8px] font-black"
                    style={{
                      backgroundColor: ballNum ? POOL_COLORS[ballNum] : '#090E1A',
                      color: ballNum ? '#0F172A' : '#475569',
                    }}
                  >
                    {ballNum || ''}
                  </span>
                );
              })}
            </div>
          </div>
          <div
            className={`shrink-0 rounded-xl p-0.5 ${
              match.turnPlayerUid === opp?.publicId
                ? 'ring-2 ring-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.65)]'
                : 'ring-1 ring-white/15'
            }`}
          >
            <AvatarArt avatar={makeAvatarConfig(opp)} size={32} />
          </div>
        </div>
      </div>

      {/* Sapphire Felt Pool Table Canvas */}
      <div className="relative mx-auto w-full max-w-[560px]">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            if (!isMyTurn || animatingRef.current) return;
            draggingRef.current = true;
            updateAim(e);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            updateAim(e);
          }}
          onPointerUp={() => {
            draggingRef.current = false;
          }}
          onPointerCancel={() => {
            draggingRef.current = false;
          }}
          className="aspect-[560/310] w-full touch-none rounded-2xl shadow-[0_18px_50px_rgba(0,0,0,0.8)]"
        />

        {match.status === 'finished' && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center rounded-2xl bg-[#060913]/88 p-5 text-center backdrop-blur-sm">
            <div className={`flex h-12 w-12 items-center justify-center rounded-2xl border ${didIWin ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300' : 'border-rose-400/50 bg-rose-500/20 text-rose-300'}`}>
              {didIWin ? <Trophy className="h-6 w-6" /> : <ShieldAlert className="h-6 w-6" />}
            </div>
            <div className={`font-display mt-2.5 text-2xl font-black ${didIWin ? 'text-emerald-300' : 'text-rose-400'}`}>
              {didIWin ? 'Victory! +170 PTS' : 'Defeat'}
            </div>
            <p className="mt-1 max-w-xs text-xs text-slate-200">{match.finishReason || '8-Ball Pool match complete.'}</p>
            <button
              type="button"
              onClick={onRematch}
              disabled={Boolean(me?.rematchRequested)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-cyan-400 to-teal-400 px-6 py-2.5 text-xs font-black text-slate-950 shadow-lg hover:brightness-110 disabled:opacity-70"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{me?.rematchRequested ? 'Waiting for rematch...' : 'Rematch'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Cue Power Slider + Spin + Strike Button */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0B1528]/90 px-3.5 py-2.5">
        <div className="flex min-w-[170px] flex-1 items-center gap-2.5">
          <span className="text-[10.5px] font-bold text-cyan-300">Power {shotPower}%</span>
          <input
            type="range"
            min={15}
            max={100}
            value={shotPower}
            disabled={!isMyTurn || isAnimating}
            onChange={(e) => {
              const v = Number(e.target.value);
              setShotPower(v);
              powerRef.current = (v / 100) * 20;
            }}
            aria-label="Pool Cue Shot Power"
            className="h-2 flex-1 cursor-pointer accent-cyan-400 disabled:opacity-50"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSpin((s) => (s.y === 0 ? { x: 0, y: -0.5 } : { x: 0, y: 0 }))}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-white text-[9px] font-black text-rose-600 shadow-inner"
            title="Toggle cue spin"
          >
            <span
              className="h-2 w-2 rounded-full bg-rose-600"
              style={{ transform: `translate(${spin.x * 5}px, ${spin.y * 5}px)` }}
            />
          </button>

          <button
            type="button"
            disabled={!isMyTurn || isAnimating}
            onClick={handleShoot}
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-cyan-400 to-sky-400 px-5 py-2 text-xs font-black text-slate-950 shadow-lg hover:brightness-110 disabled:opacity-45"
          >
            <Play className="h-3.5 w-3.5 fill-slate-950" />
            <span>Shoot</span>
          </button>

          {match.status === 'playing' && (
            <button
              type="button"
              onClick={() => {
                if (!confirmResign) setConfirmResign(true);
                else {
                  setConfirmResign(false);
                  onSendAction({ type: 'resign' });
                }
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-rose-400/35 bg-rose-500/15 px-2.5 py-1.5 text-[10px] font-bold text-rose-200"
            >
              <Flag className="h-3 w-3" />
              <span>{confirmResign ? 'Confirm' : 'Resign'}</span>
            </button>
          )}
        </div>
      </div>

      <div className="text-center text-[11px] font-semibold text-sky-300">
        {isMyTurn
          ? 'Drag on the table to aim your cue stick, adjust power, and tap Shoot!'
          : match.poolLastEvent || `Waiting for ${opp?.name || 'opponent'} to shoot...`}
      </div>
    </div>
  );
};

// ============================================================
// 3. HD SERVER-AUTHORITATIVE LUDO KING
// ============================================================
type LudoColor = 'red' | 'green' | 'yellow' | 'blue';
const LUDO_RING: Array<[number, number]> = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7], [0, 8],
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14], [8, 14],
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7], [14, 6],
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0], [6, 0],
];
const LUDO_OFFSETS: Record<LudoColor, number> = { red: 0, green: 13, yellow: 26, blue: 39 };
const LUDO_YARDS: Record<LudoColor, Array<[number, number]>> = {
  red: [[1.6, 1.6], [1.6, 3.6], [3.6, 1.6], [3.6, 3.6]],
  green: [[1.6, 10.6], [1.6, 12.6], [3.6, 10.6], [3.6, 12.6]],
  yellow: [[10.6, 10.6], [10.6, 12.6], [12.6, 10.6], [12.6, 12.6]],
  blue: [[10.6, 1.6], [10.6, 3.6], [12.6, 1.6], [12.6, 3.6]],
};
const LUDO_STRETCH: Record<LudoColor, Array<[number, number]>> = {
  red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6]],
  green: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7]],
  yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9], [7, 8]],
  blue: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7], [8, 7]],
};
const LUDO_HEX: Record<LudoColor, string> = {
  red: '#EF4444',
  green: '#10B981',
  yellow: '#F59E0B',
  blue: '#3B82F6',
};

function ludoPosToCoords(color: LudoColor, pos: number, tIdx: number): [number, number] {
  if (pos === -1) return LUDO_YARDS[color][tIdx] || [2, 2];
  if (pos >= 0 && pos <= 50) {
    const sq = (LUDO_OFFSETS[color] + pos) % 52;
    return LUDO_RING[sq] || [7, 7];
  }
  const stIdx = Math.min(5, Math.max(0, pos - 51));
  return LUDO_STRETCH[color][stIdx] || [7, 7];
}

const LudoGame: React.FC<{
  match: LiveGameMatchState;
  myPublicId: string;
  onSendAction: (action: Record<string, unknown>) => void;
  onRematch: () => void;
}> = ({ match, myPublicId, onSendAction, onRematch }) => {
  const me = match.players.find((p) => p.publicId === myPublicId || p.uid === myPublicId) || match.players[0];
  const isMyTurn = match.status === 'playing' && match.turnPlayerUid === me?.publicId;
  const dice = match.ludoDice;
  const mustRoll = match.ludoMustRoll;
  const didIWin = Boolean(match.winnerUid && me && (match.winnerUid === me.publicId || match.winnerUid === me.uid));

  const movableTokenIndices = useMemo(() => {
    if (!isMyTurn || mustRoll || !dice || !me?.ludoTokens) return new Set<number>();
    const set = new Set<number>();
    me.ludoTokens.forEach((pos, idx) => {
      if (pos === -1 ? dice === 6 : pos + dice <= 56) set.add(idx);
    });
    return set;
  }, [isMyTurn, mustRoll, dice, me?.ludoTokens]);

  return (
    <div className="space-y-3">
      {/* Player Roster Bar */}
      <div className="grid grid-cols-2 gap-2">
        {match.players.map((pl) => {
          const clr = (pl.ludoColor || 'red') as LudoColor;
          const active = match.turnPlayerUid === pl.publicId && match.status === 'playing';
          const homeCount = (pl.ludoTokens || []).filter((t) => t === 56).length;
          return (
            <div
              key={pl.publicId}
              className={`flex items-center justify-between rounded-2xl border px-3 py-2 ${
                active
                  ? 'border-amber-400 bg-amber-500/15 shadow-[0_0_16px_rgba(245,158,11,0.3)]'
                  : 'border-white/10 bg-[#10172B]/85'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: LUDO_HEX[clr] }} />
                <span className="truncate text-xs font-extrabold text-white">{pl.name}</span>
              </div>
              <span className="font-mono-tabular text-[11px] font-bold text-amber-200">
                {homeCount}/4 Home
              </span>
            </div>
          );
        })}
      </div>

      {/* Royal 3D Ludo SVG Board */}
      <div className="relative mx-auto w-full max-w-[380px]">
        <svg
          viewBox="0 0 360 360"
          className="aspect-square w-full rounded-2xl border-2 border-amber-400/50 bg-[#FFFDF7] shadow-[0_20px_55px_rgba(0,0,0,0.8)]"
        >
          {/* 4 Colored Home Yards */}
          <rect x={0} y={0} width={144} height={144} fill="#DC2626" />
          <rect x={216} y={0} width={144} height={144} fill="#059669" />
          <rect x={216} y={216} width={144} height={144} fill="#D97706" />
          <rect x={0} y={216} width={144} height={144} fill="#2563EB" />
          {[
            [18, 18], [234, 18], [234, 234], [18, 234],
          ].map(([x, y], i) => (
            <rect key={i} x={x} y={y} width={108} height={108} rx={16} fill="#FFFDF7" stroke="#CBD5E1" strokeWidth={2} />
          ))}

          {/* 52 Track Cells */}
          {LUDO_RING.map(([r, c], idx) => {
            const fill =
              idx === 0 ? '#FCA5A5' : idx === 13 ? '#6EE7B7' : idx === 26 ? '#FDE68A' : idx === 39 ? '#93C5FD' : '#FFFFFF';
            return (
              <rect
                key={`ring-${idx}`}
                x={c * 24}
                y={r * 24}
                width={24}
                height={24}
                fill={fill}
                stroke="#CBD5E1"
                strokeWidth={0.8}
              />
            );
          })}

          {/* Home Stretches */}
          {(['red', 'green', 'yellow', 'blue'] as LudoColor[]).map((clr) =>
            LUDO_STRETCH[clr].slice(0, 5).map(([r, c], i) => (
              <rect
                key={`${clr}-st-${i}`}
                x={c * 24}
                y={r * 24}
                width={24}
                height={24}
                fill={LUDO_HEX[clr]}
                opacity={0.85}
                stroke="#FFFFFF"
                strokeWidth={0.8}
              />
            ))
          )}

          {/* Center Crown Triangles */}
          <polygon points="144,144 180,180 144,216" fill="#DC2626" stroke="#FFF" strokeWidth={1.2} />
          <polygon points="144,144 216,144 180,180" fill="#059669" stroke="#FFF" strokeWidth={1.2} />
          <polygon points="216,144 216,216 180,180" fill="#D97706" stroke="#FFF" strokeWidth={1.2} />
          <polygon points="144,216 216,216 180,180" fill="#2563EB" stroke="#FFF" strokeWidth={1.2} />
          <circle cx={180} cy={180} r={12} fill="#FEF3C7" stroke="#D97706" strokeWidth={2} />

          {/* Live Player Pawn Tokens (render self/movable tokens last so taps are never blocked on shared squares) */}
          {[...match.players]
            .sort((a, b) => Number(a.publicId === me?.publicId) - Number(b.publicId === me?.publicId))
            .map((pl) => {
              const clr = (pl.ludoColor || 'red') as LudoColor;
              const isSelf = pl.publicId === me?.publicId;
              const tokens = (pl.ludoTokens || [-1, -1, -1, -1]).map((pos, tIdx) => ({
                pos,
                tIdx,
                canMove: isSelf && movableTokenIndices.has(tIdx),
              }));
              tokens.sort((a, b) => Number(a.canMove) - Number(b.canMove));
              return tokens.map(({ pos, tIdx, canMove }) => {
                const [r, c] = ludoPosToCoords(clr, pos, tIdx);
                const cx = c * 24 + 12;
                const cy = r * 24 + 12;
                return (
                  <g
                    key={`${pl.publicId}-tok-${tIdx}`}
                    onClick={() => {
                      if (canMove) {
                        soundFx.playClick();
                        onSendAction({ type: 'move_token', tokenIndex: tIdx });
                      }
                    }}
                    style={{
                      cursor: canMove ? 'pointer' : 'default',
                      pointerEvents: canMove ? 'auto' : 'none',
                    }}
                  >
                    {canMove && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={13}
                        fill="none"
                        stroke="#FACC15"
                        strokeWidth={2.5}
                        strokeDasharray="3 2"
                      />
                    )}
                    <circle cx={cx} cy={cy + 2} r={8.5} fill="rgba(0,0,0,0.32)" />
                    <circle cx={cx} cy={cy} r={8.5} fill={LUDO_HEX[clr]} stroke="#FFFFFF" strokeWidth={2} />
                    <circle cx={cx - 2} cy={cy - 2} r={2.5} fill="rgba(255,255,255,0.55)" />
                  </g>
                );
              });
            })}
        </svg>

        {match.status === 'finished' && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center rounded-2xl bg-[#060913]/88 p-5 text-center backdrop-blur-sm">
            <div className={`flex h-12 w-12 items-center justify-center rounded-2xl border ${didIWin ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300' : 'border-rose-400/50 bg-rose-500/20 text-rose-300'}`}>
              {didIWin ? <Trophy className="h-6 w-6" /> : <ShieldAlert className="h-6 w-6" />}
            </div>
            <div className={`font-display mt-2.5 text-2xl font-black ${didIWin ? 'text-emerald-300' : 'text-rose-400'}`}>
              {didIWin ? 'Victory! +170 PTS' : 'Defeat'}
            </div>
            <p className="mt-1 max-w-xs text-xs text-slate-200">{match.finishReason || match.ludoLastEvent}</p>
            <button
              type="button"
              onClick={onRematch}
              disabled={Boolean(me?.rematchRequested)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 px-6 py-2.5 text-xs font-black text-slate-950 shadow-lg hover:brightness-110 disabled:opacity-70"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{me?.rematchRequested ? 'Waiting for rematch...' : 'Rematch'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Dice & Event Dock */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#0D1528]/90 px-3.5 py-2.5">
        <div className="text-xs font-semibold text-amber-200">
          {match.ludoLastEvent || (isMyTurn ? 'Your turn — Roll the Dice!' : 'Waiting for opponent...')}
        </div>

        <button
          type="button"
          disabled={!isMyTurn || !mustRoll}
          onClick={() => {
            soundFx.playClick();
            onSendAction({ type: 'roll_dice' });
          }}
          className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 px-5 py-2 text-xs font-black text-slate-950 shadow-lg transition-transform hover:scale-105 disabled:opacity-45"
        >
          <Dices className="h-4 w-4" />
          <span>{mustRoll ? 'Roll Dice' : dice ? `Rolled ${dice}` : 'Roll Dice'}</span>
        </button>
      </div>
    </div>
  );
};

// ============================================================
// MAIN GAMES ARCADE & LIVE MULTIPLAYER ARENA
// ============================================================
export const GamesSection: React.FC<GamesSectionProps> = ({
  friends = [],
  currentUserUid,
  currentUserName = USER_PROFILE.name,
  pendingGameInvite = null,
  onConsumePendingGameInvite,
  onInviteFriend,
  onEarnCoins,
  embeddedMode = false,
  onCloseEmbedded,
}) => {
  const [activeGame, setActiveGame] = useState<GameId | null>(null);
  const [featuredGameId, setFeaturedGameId] = useState<GameId>('chess');
  const [playerCount, setPlayerCount] = useState<2 | 3 | 4>(2);
  const [showAllGamesModal, setShowAllGamesModal] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [liveMatch, setLiveMatch] = useState<LiveGameMatchState | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [gameVoiceJoined, setGameVoiceJoined] = useState(false);
  const [gameVoiceMuted, setGameVoiceMuted] = useState(false);
  const [gameSpeakerMuted, setGameSpeakerMuted] = useState(false);
  const [gameVoicePeers, setGameVoicePeers] = useState<GameVoicePeer[]>([]);
  const [splashGameId, setSplashGameId] = useState<GameId | null>(null);
  const shownSplashSetRef = useRef<Set<string>>(new Set());
  const prevActiveGameRef = useRef<GameId | null>(null);

  const handleSplashComplete = useCallback(() => {
    setSplashGameId(null);
  }, []);

  useEffect(() => {
    const prev = prevActiveGameRef.current;
    prevActiveGameRef.current = activeGame;
    if (!activeGame) {
      shownSplashSetRef.current.clear();
      setSplashGameId(null);
      return;
    }
    if (prev !== activeGame && !shownSplashSetRef.current.has(activeGame)) {
      shownSplashSetRef.current.add(activeGame);
      setSplashGameId(activeGame);
    }
  }, [activeGame]);

  const myPublicId = currentUserUid || USER_PROFILE.uid;
  const liveMatchIdRef = useRef<string>('');
  const onEarnCoinsRef = useRef(onEarnCoins);
  const gameVoiceJoinedRef = useRef(gameVoiceJoined);

  useEffect(() => {
    liveMatchIdRef.current = liveMatch?.id || '';
  }, [liveMatch?.id]);

  useEffect(() => {
    onEarnCoinsRef.current = onEarnCoins;
  }, [onEarnCoins]);

  useEffect(() => {
    gameVoiceJoinedRef.current = gameVoiceJoined;
  }, [gameVoiceJoined]);

  // Ensure game voice session is torn down if GamesSection unmounts mid-match
  useEffect(() => {
    return () => {
      if (gameVoiceJoinedRef.current) {
        ogRealtime.leaveGameVoice();
      }
    };
  }, []);

  // Listen to ALL authoritative server game WS events without re-subscribing on every move
  useEffect(() => {
    const unsub = ogRealtime.subscribe((msg) => {
      const type = String(msg.type || '');

      if (type === 'game:sync' && msg.match && typeof msg.match === 'object') {
        const synced = msg.match as LiveGameMatchState;
        liveMatchIdRef.current = synced.id;
        setLiveMatch(synced);
        setActiveGame(synced.gameType);
        setFeaturedGameId(synced.gameType);
        if (msg.reconnected) {
          setStatusBanner('Reconnected to your live multiplayer match!');
        }
        return;
      }

      if (type === 'game:invite-sent') {
        const toName = String(msg.toName || 'friend');
        const gType = String(msg.gameType || 'chess') as GameId;
        setActiveGame(gType);
        setFeaturedGameId(gType);
        setShowInviteModal(false);
        setStatusBanner(`Invitation sent to ${toName}. Waiting for opponent to join...`);
        return;
      }

      if (type === 'game:invite-accepted') {
        const byName = String(msg.acceptedByName || 'Opponent');
        setStatusBanner(`${byName} joined! Match starting now...`);
        soundFx.playVictory();
        return;
      }

      if (type === 'game:invite-declined') {
        const byName = String(msg.declinedByName || 'Opponent');
        setStatusBanner(`${byName} declined your game invitation.`);
        return;
      }

      if (type === 'game:invite-cancelled') {
        setStatusBanner('Game invitation was cancelled.');
        setLiveMatch((prev) =>
          prev && prev.id === String(msg.matchId || '') && prev.status !== 'playing' ? null : prev
        );
        return;
      }

      if (type === 'game:left') {
        const leftId = String(msg.matchId || '');
        setLiveMatch((prev) => (!prev || !leftId || prev.id === leftId ? null : prev));
        return;
      }

      if (type === 'game:reward-awarded') {
        const pts = Number(msg.pointsAwarded || 170);
        const winnerUid = String(msg.winnerPublicId || msg.winnerUid || '');
        const winnerName = String(msg.winnerName || 'Winner');
        const gType = String(msg.gameType || 'game').toUpperCase();
        if (winnerUid === myPublicId && pts > 0) {
          soundFx.playVictory();
          onEarnCoinsRef.current(pts, `Won ${gType} multiplayer match (+${pts} PTS)!`);
          setStatusBanner(`Verified Victory! +${pts} PTS credited to your account and rankings.`);
        } else {
          setStatusBanner(`${winnerName} won the ${gType} match (+${pts} PTS).`);
        }
        return;
      }

      if (type === 'game:voice-peers') {
        const mId = String(msg.matchId || '');
        if (liveMatchIdRef.current && mId === liveMatchIdRef.current) {
          setGameVoicePeers(Array.isArray(msg.peers) ? (msg.peers as GameVoicePeer[]) : []);
        }
      }
    });
    return unsub;
  }, [myPublicId]);

  // Handle pending invite deep-link from global incoming invite accept or chat
  useEffect(() => {
    if (!pendingGameInvite) return;
    const raw = String(pendingGameInvite.gameId || '').toLowerCase() as GameId;
    const target: GameId = ['chess', 'carrom', 'pool', 'ludo'].includes(raw) ? raw : 'chess';
    setFeaturedGameId(target);
    setActiveGame(target);
    if (pendingGameInvite.inviteId) {
      ogRealtime.send({ type: 'game:invite-accept', inviteId: pendingGameInvite.inviteId });
    } else if (pendingGameInvite.matchCode) {
      ogRealtime.send({ type: 'game:join', matchId: pendingGameInvite.matchCode });
    }
    onConsumePendingGameInvite?.();
  }, [pendingGameInvite, onConsumePendingGameInvite]);

  const matchVoiceId = liveMatch?.id || '';

  useEffect(() => {
    if (!activeGame && gameVoiceJoined) {
      ogRealtime.leaveGameVoice();
      setGameVoiceJoined(false);
      setGameVoiceMuted(false);
      setGameVoicePeers([]);
    }
  }, [activeGame, gameVoiceJoined]);

  const handleToggleGameVoice = async () => {
    if (!matchVoiceId) return;
    if (gameVoiceJoined) {
      ogRealtime.leaveGameVoice(matchVoiceId);
      setGameVoiceJoined(false);
      setGameVoicePeers([]);
    } else {
      const ok = await ogRealtime.joinGameVoice(matchVoiceId);
      if (ok) {
        setGameVoiceJoined(true);
        setGameVoiceMuted(false);
      } else {
        setStatusBanner('Microphone permission required for live in-game voice chat.');
      }
    }
  };

  const handleToggleGameMic = () => {
    if (!matchVoiceId || !gameVoiceJoined) return;
    const next = !gameVoiceMuted;
    setGameVoiceMuted(next);
    ogRealtime.setGameMicMuted(matchVoiceId, next);
  };

  const handleToggleGameSpeaker = () => {
    const next = !gameSpeakerMuted;
    setGameSpeakerMuted(next);
    ogRealtime.setSpeakerMuted(next);
  };

  const handleSendInviteToFriend = (friend: FriendRecord) => {
    const targetGame = activeGame ?? featuredGameId;
    const maxP = targetGame === 'chess' || targetGame === 'pool' ? 2 : playerCount;
    ogRealtime.send({
      type: 'game:invite',
      targetUid: friend.uid,
      targetName: friend.name,
      gameType: targetGame,
      matchId: liveMatch && liveMatch.gameType === targetGame && liveMatch.status !== 'playing' ? liveMatch.id : undefined,
      maxPlayers: maxP,
    });
    onInviteFriend?.(friend, GAME_META[targetGame].title, targetGame);
    setActiveGame(targetGame);
    setShowInviteModal(false);
    soundFx.playClick();
  };

  const handleCancelInvite = () => {
    if (!liveMatch) return;
    if (liveMatch.pendingInviteId) {
      ogRealtime.send({
        type: 'game:invite-cancel',
        inviteId: liveMatch.pendingInviteId,
        matchId: liveMatch.id,
      });
    } else {
      ogRealtime.send({ type: 'game:leave', matchId: liveMatch.id });
    }
    setLiveMatch(null);
  };

  const handleExitArena = () => {
    if (gameVoiceJoined && matchVoiceId) {
      ogRealtime.leaveGameVoice(matchVoiceId);
      setGameVoiceJoined(false);
      setGameVoiceMuted(false);
      setGameVoicePeers([]);
    }
    if (liveMatch) {
      if (liveMatch.pendingInviteId && liveMatch.status === 'waiting') {
        ogRealtime.send({
          type: 'game:invite-cancel',
          inviteId: liveMatch.pendingInviteId,
          matchId: liveMatch.id,
        });
      } else {
        ogRealtime.send({ type: 'game:leave', matchId: liveMatch.id });
      }
      setLiveMatch(null);
    }
    setActiveGame(null);
  };

  const sendGameAction = (action: Record<string, unknown>) => {
    if (!liveMatch) return;
    ogRealtime.send({ type: 'game:action', matchId: liveMatch.id, action });
  };

  const sendRematch = () => {
    if (!liveMatch) return;
    ogRealtime.send({ type: 'game:rematch', matchId: liveMatch.id });
  };

  const GAME_CARDS: Array<{
    id: GameId;
    title: string;
    subtitle: string;
    tag: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'chess',
      title: GAME_META.chess.title,
      subtitle: GAME_META.chess.subtitle,
      tag: GAME_META.chess.tag,
      icon: <Crown className="h-5 w-5 text-amber-200" />,
    },
    {
      id: 'carrom',
      title: GAME_META.carrom.title,
      subtitle: GAME_META.carrom.subtitle,
      tag: GAME_META.carrom.tag,
      icon: <Target className="h-5 w-5 text-amber-200" />,
    },
    {
      id: 'pool',
      title: GAME_META.pool.title,
      subtitle: GAME_META.pool.subtitle,
      tag: GAME_META.pool.tag,
      icon: <CircleDot className="h-5 w-5 text-sky-200" />,
    },
    {
      id: 'ludo',
      title: GAME_META.ludo.title,
      subtitle: GAME_META.ludo.subtitle,
      tag: GAME_META.ludo.tag,
      icon: <Dices className="h-5 w-5 text-emerald-200" />,
    },
  ];

  const isMatchActiveForGame = Boolean(
    liveMatch &&
      liveMatch.gameType === activeGame &&
      (liveMatch.status === 'playing' || liveMatch.status === 'finished') &&
      liveMatch.players.length >= 2
  );

  const disconnectedOpponent = liveMatch?.players.find(
    (p) => p.publicId !== myPublicId && !p.connected && liveMatch.status === 'playing'
  );

  const popularGameCovers: Array<{ id: GameId; label: string; cover: string }> = [
    { id: 'chess', label: 'Chess', cover: GAME_META.chess.cover },
    { id: 'carrom', label: 'Carrom', cover: GAME_META.carrom.cover },
    { id: 'pool', label: '8 Ball Pool', cover: GAME_META.pool.cover },
    { id: 'ludo', label: 'Ludo', cover: GAME_META.ludo.cover },
  ];

  return (
    <section id="games-section" className="space-y-2.5">
      {statusBanner && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <ZayroCoinArt size={15} />
            <span>{statusBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            aria-label="Dismiss notice"
            className="text-amber-700 hover:text-amber-950 dark:text-amber-300 dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {embeddedMode ? (
        !activeGame && (
          <div className="relative mx-auto w-full max-w-[360px] rounded-2xl border-2 border-amber-500/55 bg-[#1E132B]/94 p-3.5 text-white shadow-[0_14px_38px_rgba(0,0,0,0.7)] backdrop-blur-md">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-black tracking-wide text-amber-200">
                  Choose a Game
                </h3>
                <p className="text-[10px] text-purple-200/75">
                  Voice room stays connected while you play
                </p>
              </div>
              {onCloseEmbedded && (
                <button
                  type="button"
                  onClick={onCloseEmbedded}
                  aria-label="Close game mode"
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white hover:bg-white/20"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {popularGameCovers.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setFeaturedGameId(g.id);
                    setActiveGame(g.id);
                  }}
                  aria-label={`Play ${g.label}`}
                  className="group relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-amber-400/35 bg-[#130C22] transition-transform active:scale-[0.97] hover:border-amber-300/80"
                >
                  <img
                    src={g.cover}
                    alt={g.label}
                    className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.04]"
                    draggable={false}
                  />
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-2 py-1 text-left text-[10.5px] font-black text-amber-100">
                    {g.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )
      ) : (
        <>
          {/* Popular Games Header matching Reference */}
          <div className="flex items-center justify-between pt-0.5">
            <div className="flex items-center gap-2">
              <span className="h-4 w-1.5 rounded-full bg-gradient-to-b from-violet-500 to-purple-700" aria-hidden="true" />
              <h2 className="font-display text-[17px] font-black tracking-tight text-[#1E1B4B] dark:text-white">
                Popular Games
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowAllGamesModal(true)}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#1E1B4B] transition-opacity hover:opacity-75 dark:text-slate-200"
            >
              <span>View All</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>

          {/* 2x2 Clean High-Definition Game Covers matching Reference */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {popularGameCovers.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  setFeaturedGameId(g.id);
                  setActiveGame(g.id);
                }}
                aria-label={`Play ${g.label}`}
                className="group relative aspect-[16/9] w-full overflow-hidden rounded-2xl border border-violet-200/70 bg-white shadow-[0_6px_16px_rgba(30,27,75,0.08)] transition-transform active:scale-[0.98] dark:border-white/10 dark:bg-[#131830] dark:shadow-[0_8px_20px_rgba(0,0,0,0.45)]"
              >
                <img
                  src={g.cover}
                  alt={g.label}
                  loading="eager"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                  draggable={false}
                />
              </button>
            ))}
          </div>
        </>
      )}

      {/* View All Games Modal */}
      {showAllGamesModal && (
        <div
          onClick={() => setShowAllGamesModal(false)}
          role="presentation"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-sm sm:items-center sm:p-4 dark:bg-black/75"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl border border-violet-200 bg-white p-5 text-slate-900 shadow-2xl sm:rounded-3xl dark:border-white/15 dark:bg-[#131830] dark:text-white"
          >
            <div className="flex items-center justify-between border-b border-slate-200/80 pb-3 dark:border-white/10">
              <div className="flex items-center gap-2">
                <span className="h-4 w-1.5 rounded-full bg-gradient-to-b from-violet-500 to-purple-700" />
                <h3 className="font-display text-base font-black">All Multiplayer Games</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAllGamesModal(false)}
                aria-label="Close All Games"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3.5 space-y-2.5">
              {GAME_CARDS.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => {
                    setShowAllGamesModal(false);
                    setFeaturedGameId(card.id);
                    setActiveGame(card.id);
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl border border-violet-100 bg-[#F8F6FF] p-2.5 text-left transition hover:border-violet-300 dark:border-white/10 dark:bg-[#1A203E] dark:hover:border-violet-400/50"
                >
                  <img
                    src={GAME_META[card.id].cover}
                    alt={card.title}
                    className="h-14 w-24 shrink-0 rounded-xl object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-sm font-black text-slate-900 dark:text-white">
                      {card.title}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-300">
                      {card.subtitle}
                    </div>
                    <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-200">
                      {card.tag}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-gradient-to-r from-violet-600 to-purple-600 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm">
                    Play
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* LIVE MULTIPLAYER ARENA (Full-screen standalone OR compact inline inside Voice Room stage) */}
      {activeGame && (
        <div
          className={
            embeddedMode
              ? 'relative mx-auto flex max-h-[58dvh] w-full flex-col overflow-x-clip overflow-y-auto rounded-2xl border border-amber-400/30 bg-[#120A22]/55 text-white backdrop-blur-[2px]'
              : 'fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-x-clip overflow-y-auto text-white'
          }
          style={embeddedMode ? undefined : { background: ARENA_BACKGROUNDS[activeGame] }}
        >
          {/* Sticky Top Arena Bar */}
          <header
            className={
              embeddedMode
                ? 'sticky top-0 z-20 flex flex-wrap items-center justify-between gap-1.5 border-b border-amber-400/20 bg-[#120A22]/75 px-2.5 py-1.5 backdrop-blur-sm'
                : 'sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/20 bg-[#0A101D]/92 px-3 pt-[max(0.65rem,env(safe-area-inset-top))] pb-2.5 backdrop-blur-md sm:px-4 sm:py-3'
            }
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExitArena}
                className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/20"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>{embeddedMode ? 'Games' : 'Exit'}</span>
              </button>
              <div>
                <div className="flex items-center gap-1.5">
                  <h2 className={embeddedMode ? 'font-display text-sm font-extrabold text-amber-200' : 'font-display text-base font-extrabold text-white'}>
                    {GAME_META[activeGame].title}
                  </h2>
                  {!embeddedMode && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300">
                      <Maximize2 className="h-2.5 w-2.5" />
                      +170 PTS
                    </span>
                  )}
                </div>
                {!embeddedMode && (
                  <div className="text-[10.5px] text-slate-300">
                    {liveMatch
                      ? `Match #${liveMatch.code} · ${liveMatch.players.map((p) => p.name).join(' vs ')}`
                      : `${currentUserName} · Ready to invite`}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowInviteModal(true)}
                className="inline-flex items-center gap-1 rounded-full border border-cyan-400/45 bg-cyan-500/20 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/35"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Invite</span>
              </button>
              {embeddedMode && onCloseEmbedded && (
                <button
                  type="button"
                  onClick={() => {
                    handleExitArena();
                    onCloseEmbedded();
                  }}
                  aria-label="Close game room"
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white hover:bg-white/20"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </header>

          {/* Live Game Voice Chat Bar (hidden when embedded in Voice Room so LiveKit Room Voice stays single seamless channel) */}
          {matchVoiceId && !embeddedMode && (
            <div className="mx-auto mt-3 flex w-full max-w-2xl flex-wrap items-center justify-between gap-2 px-4">
              <div className="flex flex-1 flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-400/30 bg-[#0A1324]/90 px-3.5 py-2 backdrop-blur-md">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <span>
                    Game Voice{' '}
                    <span className="font-normal text-slate-400">
                      ({gameVoiceJoined ? `${Math.max(1, gameVoicePeers.length)} live` : 'Off'})
                    </span>
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleToggleGameVoice}
                    className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-extrabold ${
                      gameVoiceJoined
                        ? 'border border-rose-400/45 bg-rose-500/20 text-rose-200'
                        : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                    }`}
                  >
                    <Mic className="h-3.5 w-3.5" />
                    <span>{gameVoiceJoined ? 'Leave Voice' : 'Join Voice'}</span>
                  </button>
                  {gameVoiceJoined && (
                    <button
                      type="button"
                      onClick={handleToggleGameMic}
                      aria-label={gameVoiceMuted ? 'Unmute mic' : 'Mute mic'}
                      className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white"
                    >
                      {gameVoiceMuted ? <MicOff className="h-3.5 w-3.5 text-rose-300" /> : <Mic className="h-3.5 w-3.5 text-emerald-300" />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleToggleGameSpeaker}
                    aria-label={gameSpeakerMuted ? 'Unmute audio' : 'Mute audio'}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white"
                  >
                    {gameSpeakerMuted ? <VolumeX className="h-3.5 w-3.5 text-amber-300" /> : <Volume2 className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Main Stage */}
          <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-2.5 py-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-4">
            {disconnectedOpponent && (
              <div className="mb-3 flex items-center justify-center gap-2 rounded-2xl border border-amber-400/45 bg-amber-500/20 px-4 py-2 text-xs font-bold text-amber-200">
                <WifiOff className="h-4 w-4" />
                <span>{disconnectedOpponent.name} disconnected — waiting for reconnection...</span>
              </div>
            )}

            {!isMatchActiveForGame ? (
              <WaitingOpponentScreen
                gameId={activeGame}
                match={liveMatch && liveMatch.gameType === activeGame ? liveMatch : null}
                onInviteFriends={() => setShowInviteModal(true)}
                onCancelInvite={handleCancelInvite}
                onQuickMatch={() =>
                  ogRealtime.send({ type: 'game:matchmake', gameType: activeGame })
                }
                onJoinCode={(code) =>
                  ogRealtime.send({ type: 'game:join', matchId: code })
                }
              />
            ) : (
              <div
                className={
                  activeGame === 'carrom'
                    ? 'mx-auto w-full max-w-[460px] rounded-3xl border border-fuchsia-500/20 bg-[#1B0426]/85 p-2.5 shadow-[0_24px_70px_rgba(0,0,0,0.82)] sm:p-4'
                    : 'rounded-3xl border border-white/15 bg-[#0A101E]/92 p-3.5 shadow-[0_24px_70px_rgba(0,0,0,0.85)] backdrop-blur-md sm:p-5'
                }
              >
                {activeGame === 'chess' && liveMatch && (
                  <Suspense fallback={null}>
                    <ChessGameBoard
                      matchId={liveMatch.id}
                      myPublicId={myPublicId}
                      players={liveMatch.players as LiveChessPlayer[]}
                      chessState={liveMatch.chessState || createInitialChessState()}
                      status={liveMatch.status}
                      winnerUid={liveMatch.winnerUid}
                      isDraw={liveMatch.isDraw}
                      finishReason={liveMatch.finishReason}
                      rewardPoints={liveMatch.rewardPoints}
                      onMove={(from, to, promotion) =>
                        sendGameAction({ type: 'chess_move', from, to, promotion })
                      }
                      onOfferDraw={() => sendGameAction({ type: 'chess_offer_draw' })}
                      onAcceptDraw={() => sendGameAction({ type: 'chess_accept_draw' })}
                      onDeclineDraw={() => sendGameAction({ type: 'chess_decline_draw' })}
                      onResign={() => sendGameAction({ type: 'chess_resign' })}
                      onRematch={sendRematch}
                    />
                  </Suspense>
                )}
                {activeGame === 'carrom' && liveMatch && (
                  <CarromBoardGame
                    match={liveMatch}
                    myPublicId={myPublicId}
                    onSendAction={sendGameAction}
                    onSendChat={(text) =>
                      ogRealtime.send({ type: 'game:chat', matchId: liveMatch.id, text })
                    }
                    onRematch={sendRematch}
                  />
                )}
                {activeGame === 'pool' && liveMatch && (
                  <EightBallPoolGame
                    match={liveMatch}
                    myPublicId={myPublicId}
                    onSendAction={sendGameAction}
                    onRematch={sendRematch}
                  />
                )}
                {activeGame === 'ludo' && liveMatch && (
                  <LudoGame
                    match={liveMatch}
                    myPublicId={myPublicId}
                    onSendAction={sendGameAction}
                    onRematch={sendRematch}
                  />
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Invite Friends Modal */}
      {showInviteModal && (
        <div
          onClick={() => setShowInviteModal(false)}
          role="presentation"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-cyan-400/30 bg-[#0D1526] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Invite Friend to {GAME_META[activeGame ?? featuredGameId].title}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Match starts only after your opponent accepts (+170 PTS for winner)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                aria-label="Close Invite Friends"
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="zayro-scroll mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
              {friends.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">
                  Add friends from Home or Voice Rooms to invite them to a live match!
                </p>
              ) : (
                friends.map((fr) => {
                  const alreadyInvited =
                    liveMatch?.invitedOpponent?.publicId === (fr.publicId || fr.uid) ||
                    liveMatch?.invitedOpponent?.publicId === fr.uid;
                  return (
                    <div
                      key={fr.uid}
                      className="flex items-center justify-between rounded-2xl bg-[#132038] px-3 py-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <AvatarArt
                          avatar={makeAvatarConfig(fr)}
                          size={34}
                          frameId={fr.equippedFrameId ?? undefined}
                        />
                        <div>
                          <div className="text-xs font-bold text-white">{fr.name}</div>
                          <div className="font-mono-tabular text-[10px] text-slate-400">
                            {fr.uid} · {fr.status}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={alreadyInvited}
                        onClick={() => handleSendInviteToFriend(fr)}
                        className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold ${
                          alreadyInvited
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                        }`}
                      >
                        {alreadyInvited ? 'Waiting...' : 'Invite'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Official 3-second OG VELOCITY Game Logo Splash */}
      {splashGameId && (
        <GameLogoSplash
          gameId={splashGameId}
          durationMs={3000}
          onComplete={handleSplashComplete}
        />
      )}
    </section>
  );
};
