import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  Check,
  Crown,
  Flag,
  Handshake,
  RotateCcw,
  ShieldAlert,
  Trophy,
  WifiOff,
  X,
} from 'lucide-react';
import { AvatarArt } from '../graphics/AvatarArt';
import type { AvatarConfig } from '../types';
import {
  findKingSquare,
  getLegalMovesForSquare,
  type ChessColor,
  type ChessPiece,
  type ChessPieceType,
  type ChessState,
} from '../utils/chessEngine';
import { soundFx } from '../utils/soundFx';

export interface LiveChessPlayer {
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
}

interface ChessGameBoardProps {
  matchId: string;
  myPublicId: string;
  players: LiveChessPlayer[];
  chessState: ChessState;
  status: 'lobby' | 'waiting' | 'playing' | 'finished';
  winnerUid: string | null;
  isDraw: boolean;
  finishReason: string | null;
  rewardPoints: number;
  onMove: (from: number, to: number, promotion?: 'q' | 'r' | 'b' | 'n') => void;
  onOfferDraw: () => void;
  onAcceptDraw: () => void;
  onDeclineDraw: () => void;
  onResign: () => void;
  onRematch: () => void;
}

const PIECE_VALUES: Record<ChessPieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

// High-detail sculpted Staunton vector pieces (ivory + gold rim for White, obsidian + silver-gold rim for Black)
export const ChessPieceSvg: React.FC<{ piece: ChessPiece; size?: number }> = ({ piece, size = 40 }) => {
  const uid = useId();
  const ivoryId = `ogChessIvory-${uid}`;
  const obsidianId = `ogChessObsidian-${uid}`;
  const isWhite = piece.color === 'w';
  const fill = isWhite ? `url(#${ivoryId})` : `url(#${obsidianId})`;
  const stroke = isWhite ? '#78562C' : '#E2C07D';
  const detailStroke = isWhite ? '#B08749' : '#A78B56';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 45 45"
      className="pointer-events-none select-none drop-shadow-[0_3px_4px_rgba(0,0,0,0.55)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={ivoryId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFDF7" />
          <stop offset="52%" stopColor="#F4E6C9" />
          <stop offset="100%" stopColor="#D7B882" />
        </linearGradient>
        <linearGradient id={obsidianId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#475569" />
          <stop offset="45%" stopColor="#1E2433" />
          <stop offset="100%" stopColor="#090D16" />
        </linearGradient>
      </defs>

      {piece.type === 'p' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="22.5" cy="13" r="5" />
          <path d="M16.5 21.5c1.5-2.5 3.5-3.5 6-3.5s4.5 1 6 3.5c-2 1-3 2.5-2.2 5.5 1.8 2 4.2 3.5 5.2 6.5H13.5c1-3 3.4-4.5 5.2-6.5.8-3-.2-4.5-2.2-5.5z" />
          <rect x="11.5" y="33.5" width="22" height="4.5" rx="2" />
        </g>
      )}

      {piece.type === 'r' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 9h4v3h4V9h7v3h4V9h4v7l-3 3v12l3 3v4H11v-4l3-3V19l-3-3V9z" />
          <path d="M14 19h17M14 31h17" stroke={detailStroke} strokeWidth="1.2" fill="none" />
          <rect x="10" y="34" width="25" height="4.2" rx="1.8" />
        </g>
      )}

      {piece.type === 'n' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 34c1-6 4.5-9.5 6-12.5-2.2.8-5.2 2-7.5 1.5-2-.4-2.5-2.2-1.5-4.2 1.8-3.6 5.8-6.3 9-8.8l.8-3.2 3.8 2.4c4.5 1 8.4 4.8 9.2 11.3.7 5.5-1.2 10.5-3.8 13.5H14z" />
          <circle cx="19" cy="15.5" r="1.2" fill={stroke} />
          <path d="M25 13c3.5 2.5 5.5 7 5 14" stroke={detailStroke} strokeWidth="1.2" fill="none" />
          <rect x="11" y="34" width="23" height="4.2" rx="1.8" />
        </g>
      )}

      {piece.type === 'b' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="22.5" cy="7.5" r="2.4" />
          <path d="M22.5 10.5c-5.2 3.5-8 8.5-7 14 1 4.2 3.5 6.5 3.5 9.5h7c0-3 2.5-5.3 3.5-9.5 1-5.5-1.8-10.5-7-14z" />
          <path d="M19.5 17.5l6 6M22.5 15v5M20 17.5h5" stroke={detailStroke} strokeWidth="1.3" fill="none" />
          <path d="M13 34c3-2 6-2.5 9.5-2.5S29 32 32 34v4H13v-4z" />
        </g>
      )}

      {piece.type === 'q' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="9" cy="12" r="2" />
          <circle cx="15.5" cy="9" r="2" />
          <circle cx="22.5" cy="7.5" r="2.2" />
          <circle cx="29.5" cy="9" r="2" />
          <circle cx="36" cy="12" r="2" />
          <path d="M10 14l4.5 13h16L35 14l-6 8-6.5-12L16 22l-6-8z" />
          <path d="M13.5 27h18l1.5 7h-21l1.5-7z" />
          <path d="M14 31h17" stroke={detailStroke} strokeWidth="1.2" fill="none" />
          <rect x="10.5" y="34" width="24" height="4.2" rx="1.8" />
        </g>
      )}

      {piece.type === 'k' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22.5 5v6.5M19.5 8h6" stroke={stroke} strokeWidth="2.2" />
          <path d="M14.5 27c-3.5-3.5-4.5-9.5-1.5-12.5 2.8-2.8 7-1 9.5 2.5 2.5-3.5 6.7-5.3 9.5-2.5 3 3 2 9-1.5 12.5H14.5z" />
          <path d="M13.5 27h18l1 7h-20l1-7z" />
          <path d="M14 31h17" stroke={detailStroke} strokeWidth="1.2" fill="none" />
          <rect x="10.5" y="34" width="24" height="4.2" rx="1.8" />
        </g>
      )}
    </svg>
  );
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function buildAvatar(p?: LiveChessPlayer): AvatarConfig {
  return {
    id: p?.uid || 'av-chess',
    uid: p?.uid || 'player',
    publicId: p?.publicId || 'player',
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

export const ChessGameBoard: React.FC<ChessGameBoardProps> = ({
  matchId,
  myPublicId,
  players,
  chessState,
  status,
  winnerUid,
  isDraw,
  finishReason,
  rewardPoints,
  onMove,
  onOfferDraw,
  onAcceptDraw,
  onDeclineDraw,
  onResign,
  onRematch,
}) => {
  const [selectedSq, setSelectedSq] = useState<number | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: number; to: number } | null>(null);
  const [confirmResign, setConfirmResign] = useState(false);

  useEffect(() => {
    setSelectedSq(null);
    setPendingPromotion(null);
    setConfirmResign(false);
  }, [matchId, status]);

  const me = useMemo(
    () => players.find((p) => p.publicId === myPublicId || p.uid === myPublicId) || players[0],
    [players, myPublicId]
  );
  const opponent = useMemo(
    () => players.find((p) => p.publicId !== me?.publicId) || players[1],
    [players, me]
  );

  const myColor: ChessColor = me?.chessColor || 'w';
  const oppColor: ChessColor = myColor === 'w' ? 'b' : 'w';
  const flipped = myColor === 'b';
  const isMyTurn = status === 'playing' && chessState.status === 'playing' && chessState.turn === myColor;

  const legalMoves = useMemo(() => {
    if (selectedSq === null || !isMyTurn) return [];
    return getLegalMovesForSquare(chessState, selectedSq);
  }, [chessState, selectedSq, isMyTurn]);

  const legalTargets = useMemo(() => {
    const map = new Map<number, { isCapture: boolean; hasPromotion: boolean }>();
    for (const mv of legalMoves) {
      map.set(mv.to, {
        isCapture: Boolean(mv.isCapture),
        hasPromotion: Boolean(mv.promotion),
      });
    }
    return map;
  }, [legalMoves]);

  const checkKingSq = useMemo(() => {
    if (!chessState.inCheck) return -1;
    return findKingSquare(chessState.board, chessState.inCheck);
  }, [chessState.board, chessState.inCheck]);

  const whiteMat = useMemo(
    () =>
      chessState.board.reduce(
        (sum, p) => (p && p.color === 'w' ? sum + PIECE_VALUES[p.type] : sum),
        0
      ),
    [chessState.board]
  );
  const blackMat = useMemo(
    () =>
      chessState.board.reduce(
        (sum, p) => (p && p.color === 'b' ? sum + PIECE_VALUES[p.type] : sum),
        0
      ),
    [chessState.board]
  );

  const myMatAdv = myColor === 'w' ? whiteMat - blackMat : blackMat - whiteMat;
  const oppMatAdv = -myMatAdv;
  const myCaptured = myColor === 'w' ? chessState.capturedBlack : chessState.capturedWhite;
  const oppCaptured = myColor === 'w' ? chessState.capturedWhite : chessState.capturedBlack;

  const handleSquareClick = (sq: number) => {
    if (!isMyTurn) return;
    const piece = chessState.board[sq];

    if (selectedSq !== null) {
      const targetInfo = legalTargets.get(sq);
      if (targetInfo) {
        if (targetInfo.hasPromotion) {
          setPendingPromotion({ from: selectedSq, to: sq });
          return;
        }
        soundFx.playClick();
        onMove(selectedSq, sq);
        setSelectedSq(null);
        return;
      }
      if (selectedSq === sq) {
        setSelectedSq(null);
        return;
      }
    }

    if (piece && piece.color === myColor) {
      soundFx.playClick();
      setSelectedSq(sq);
    } else {
      setSelectedSq(null);
    }
  };

  const handleSelectPromotion = (promo: 'q' | 'r' | 'b' | 'n') => {
    if (!pendingPromotion) return;
    soundFx.playVictory();
    onMove(pendingPromotion.from, pendingPromotion.to, promo);
    setPendingPromotion(null);
    setSelectedSq(null);
  };

  const renderOrder = useMemo(() => {
    const indices: number[] = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const boardR = flipped ? 7 - r : r;
        const boardC = flipped ? 7 - c : c;
        indices.push(boardR * 8 + boardC);
      }
    }
    return indices;
  }, [flipped]);

  const drawOfferIncoming =
    status === 'playing' && chessState.drawOfferedBy !== null && chessState.drawOfferedBy !== myColor;
  const drawOfferOutgoing =
    status === 'playing' && chessState.drawOfferedBy !== null && chessState.drawOfferedBy === myColor;

  const didIWin = Boolean(winnerUid && me && (winnerUid === me.publicId || winnerUid === me.uid));

  return (
    <div className="space-y-2.5">
      {/* Opponent HUD */}
      <div
        className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 transition-colors ${
          status === 'playing' && chessState.turn === oppColor
            ? 'border-emerald-400/70 bg-emerald-500/10 shadow-[0_0_18px_rgba(16,185,129,0.2)]'
            : 'border-white/10 bg-[#10172B]/90'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="relative shrink-0">
            <AvatarArt avatar={buildAvatar(opponent)} size={36} />
            <span
              className={`absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-slate-900 text-[9px] font-black ${
                oppColor === 'w' ? 'bg-amber-100 text-slate-900' : 'bg-slate-900 text-amber-200'
              }`}
            >
              {oppColor === 'w' ? '♔' : '♚'}
            </span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-xs font-extrabold text-white">
                {opponent?.name || 'Opponent'}
              </span>
              {opponent && !opponent.connected && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-300">
                  <WifiOff className="h-3 w-3" /> Reconnecting...
                </span>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-0.5 text-[11px] text-slate-300">
              {oppCaptured.slice(-10).map((pt, i) => (
                <span key={`${pt}-${i}`} className="leading-none opacity-85">
                  {pt === 'q' ? '♛' : pt === 'r' ? '♜' : pt === 'b' ? '♝' : pt === 'n' ? '♞' : '♟'}
                </span>
              ))}
              {oppMatAdv > 0 && (
                <span className="ml-1 font-mono-tabular text-[10px] font-bold text-amber-300">
                  +{oppMatAdv}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="shrink-0 text-right">
          <div className="font-mono-tabular text-[10px] font-bold text-amber-300">
            WIN +{rewardPoints} PTS
          </div>
          <div className="text-[10px] font-semibold text-slate-400">
            {status === 'playing' && chessState.turn === oppColor ? 'Thinking...' : oppColor === 'w' ? 'White' : 'Black'}
          </div>
        </div>
      </div>

      {/* Draw Offer Banner */}
      {drawOfferIncoming && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-cyan-400/45 bg-cyan-500/15 px-3.5 py-2 text-xs text-cyan-100">
          <span className="font-semibold">{opponent?.name || 'Opponent'} offered a Draw</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onAcceptDraw}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-400 px-2.5 py-1 text-[11px] font-black text-slate-950 hover:bg-emerald-300"
            >
              <Check className="h-3 w-3" /> Accept
            </button>
            <button
              type="button"
              onClick={onDeclineDraw}
              className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/20"
            >
              <X className="h-3 w-3" /> Decline
            </button>
          </div>
        </div>
      )}

      {/* Championship Walnut & Ivory Board */}
      <div className="relative mx-auto w-full max-w-[440px]">
        <div className="rounded-2xl border-2 border-amber-500/50 bg-gradient-to-br from-[#3C2415] via-[#27160C] to-[#1A0E07] p-2 shadow-[0_18px_50px_rgba(0,0,0,0.75)]">
          <div className="relative grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-xl border border-amber-300/30">
            {renderOrder.map((sq, gridIdx) => {
              const boardR = Math.floor(sq / 8);
              const boardC = sq % 8;
              const isLight = (boardR + boardC) % 2 === 0;
              const piece = chessState.board[sq];
              const isSelected = selectedSq === sq;
              const target = legalTargets.get(sq);
              const isLastFrom = chessState.lastMove?.from === sq;
              const isLastTo = chessState.lastMove?.to === sq;
              const isKingCheck = checkKingSq === sq;
              const visualRow = Math.floor(gridIdx / 8);
              const visualCol = gridIdx % 8;

              return (
                <button
                  key={sq}
                  type="button"
                  onClick={() => handleSquareClick(sq)}
                  aria-label={`Square ${FILES[boardC]}${8 - boardR}`}
                  className="relative flex items-center justify-center p-0.5 transition-transform duration-100 active:scale-95"
                  style={{
                    backgroundColor: isSelected
                      ? '#EAB308'
                      : isLastFrom || isLastTo
                        ? isLight
                          ? '#F6E58D'
                          : '#C9A84C'
                        : isLight
                          ? '#F0D9B5'
                          : '#A6754B',
                  }}
                >
                  {/* Check warning crimson aura */}
                  {isKingCheck && (
                    <span
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(239,68,68,0.88) 0%, rgba(185,28,28,0.45) 60%, transparent 100%)',
                      }}
                    />
                  )}

                  {/* Algebraic Rank/File labels */}
                  {visualCol === 0 && (
                    <span
                      className={`pointer-events-none absolute top-0.5 left-1 text-[8px] font-black leading-none ${
                        isLight ? 'text-[#8C5B32]' : 'text-[#F6E4C5]'
                      }`}
                    >
                      {8 - boardR}
                    </span>
                  )}
                  {visualRow === 7 && (
                    <span
                      className={`pointer-events-none absolute right-1 bottom-0.5 text-[8px] font-black leading-none ${
                        isLight ? 'text-[#8C5B32]' : 'text-[#F6E4C5]'
                      }`}
                    >
                      {FILES[boardC]}
                    </span>
                  )}

                  {/* Legal move indicator */}
                  {target && !target.isCapture && (
                    <span className="pointer-events-none h-3 w-3 rounded-full bg-emerald-500/70 shadow-sm ring-2 ring-emerald-200/60" />
                  )}
                  {target && target.isCapture && (
                    <span className="pointer-events-none absolute inset-1 rounded-full border-[3px] border-rose-500/85 shadow-[0_0_8px_rgba(244,63,94,0.7)]" />
                  )}

                  {/* Sculpted Piece */}
                  {piece && (
                    <div className="relative z-10 flex h-full w-full items-center justify-center">
                      <ChessPieceSvg piece={piece} size={42} />
                    </div>
                  )}
                </button>
              );
            })}

            {/* Pawn Promotion Overlay */}
            {pendingPromotion && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
                <div className="w-full max-w-xs rounded-2xl border border-amber-400/50 bg-[#12182B] p-4 text-center shadow-2xl">
                  <div className="font-display text-sm font-black text-amber-300">
                    Promote Pawn
                  </div>
                  <div className="mt-3 grid grid-cols-4 gap-2">
                    {(['q', 'r', 'b', 'n'] as const).map((promo) => (
                      <button
                        key={promo}
                        type="button"
                        onClick={() => handleSelectPromotion(promo)}
                        className="flex flex-col items-center justify-center rounded-xl border border-amber-300/35 bg-white/10 p-2 hover:bg-amber-400/20"
                      >
                        <ChessPieceSvg piece={{ color: myColor, type: promo }} size={36} />
                        <span className="mt-1 text-[10px] font-bold text-white uppercase">
                          {promo === 'q' ? 'Queen' : promo === 'r' ? 'Rook' : promo === 'b' ? 'Bishop' : 'Knight'}
                        </span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingPromotion(null)}
                    className="mt-3 text-xs font-semibold text-slate-400 hover:text-white"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Match Finished / Victory / Draw Overlay */}
            {status === 'finished' && (
              <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#060913]/88 p-5 text-center backdrop-blur-sm">
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl border ${
                    isDraw
                      ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-300'
                      : didIWin
                        ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
                        : 'border-rose-400/50 bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {isDraw ? (
                    <Handshake className="h-6 w-6" />
                  ) : didIWin ? (
                    <Trophy className="h-6 w-6" />
                  ) : (
                    <ShieldAlert className="h-6 w-6" />
                  )}
                </div>
                <div
                  className={`font-display mt-2.5 text-2xl font-black ${
                    isDraw ? 'text-cyan-300' : didIWin ? 'text-emerald-300' : 'text-rose-400'
                  }`}
                >
                  {isDraw ? 'Match Drawn' : didIWin ? 'Victory! +170 PTS' : 'Defeat'}
                </div>
                <p className="mt-1 max-w-xs text-xs text-slate-200">
                  {finishReason || (isDraw ? 'Game ended in a draw.' : 'Match complete.')}
                </p>

                <button
                  type="button"
                  onClick={onRematch}
                  disabled={Boolean(me?.rematchRequested)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 px-6 py-2.5 text-xs font-black text-slate-950 shadow-lg hover:brightness-110 disabled:opacity-70"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>
                    {me?.rematchRequested
                      ? 'Waiting for opponent rematch...'
                      : opponent?.rematchRequested
                        ? 'Accept Rematch'
                        : 'Rematch'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Self HUD */}
      <div
        className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 transition-colors ${
          isMyTurn
            ? 'border-amber-400/80 bg-amber-500/12 shadow-[0_0_20px_rgba(245,158,11,0.25)]'
            : 'border-white/10 bg-[#10172B]/90'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="relative shrink-0">
            <AvatarArt avatar={buildAvatar(me)} size={36} />
            <span
              className={`absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-slate-900 text-[9px] font-black ${
                myColor === 'w' ? 'bg-amber-100 text-slate-900' : 'bg-slate-900 text-amber-200'
              }`}
            >
              {myColor === 'w' ? '♔' : '♚'}
            </span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-xs font-extrabold text-white">
                {me?.name || 'You'} (You)
              </span>
              {chessState.inCheck === myColor && status === 'playing' && (
                <span className="text-[10px] font-black text-rose-400">CHECK!</span>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-0.5 text-[11px] text-slate-300">
              {myCaptured.slice(-10).map((pt, i) => (
                <span key={`${pt}-${i}`} className="leading-none opacity-85">
                  {pt === 'q' ? '♕' : pt === 'r' ? '♖' : pt === 'b' ? '♗' : pt === 'n' ? '♘' : '♙'}
                </span>
              ))}
              {myMatAdv > 0 && (
                <span className="ml-1 font-mono-tabular text-[10px] font-bold text-emerald-300">
                  +{myMatAdv}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {status === 'playing' && (
            <>
              <button
                type="button"
                onClick={onOfferDraw}
                disabled={drawOfferOutgoing}
                className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-white/15 disabled:opacity-50"
              >
                <Handshake className="h-3.5 w-3.5" />
                <span>{drawOfferOutgoing ? 'Draw Sent' : 'Draw'}</span>
              </button>
              {!confirmResign ? (
                <button
                  type="button"
                  onClick={() => setConfirmResign(true)}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-400/35 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-500/25"
                >
                  <Flag className="h-3.5 w-3.5" />
                  <span>Resign</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmResign(false);
                    onResign();
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-rose-500 px-2.5 py-1.5 text-[11px] font-black text-white hover:bg-rose-400"
                >
                  Confirm Resign
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Turn Status & Recent Moves Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0B1222]/90 px-3 py-2 text-[11px]">
        <div className="flex items-center gap-1.5 font-bold text-amber-200">
          <Crown className="h-3.5 w-3.5 text-amber-400" />
          <span>
            {status === 'finished'
              ? finishReason || 'Match complete'
              : isMyTurn
                ? chessState.inCheck === myColor
                  ? 'Your turn — Defend your King from Check!'
                  : 'Your turn — Select a piece to move'
                : `Waiting for ${opponent?.name || 'opponent'}'s move...`}
          </span>
        </div>
        {chessState.moveHistory.length > 0 && (
          <div className="font-mono-tabular text-[10px] text-slate-400">
            Last: {chessState.moveHistory.slice(-4).join(' · ')}
          </div>
        )}
      </div>
    </div>
  );
};
