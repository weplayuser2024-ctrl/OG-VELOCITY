export type ChessColor = 'w' | 'b';
export type ChessPieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export interface ChessPiece {
  color: ChessColor;
  type: ChessPieceType;
}

export interface ChessMove {
  from: number;
  to: number;
  promotion?: 'q' | 'r' | 'b' | 'n';
  isCapture?: boolean;
  isEnPassant?: boolean;
  isCastle?: 'K' | 'Q';
}

export interface ChessLastMove {
  from: number;
  to: number;
  piece: ChessPiece;
  captured?: ChessPiece | null;
  promotion?: 'q' | 'r' | 'b' | 'n';
  san: string;
}

export interface ChessState {
  board: Array<ChessPiece | null>; // 64 squares: index 0 = a8, 63 = h1
  turn: ChessColor;
  castling: {
    wK: boolean;
    wQ: boolean;
    bK: boolean;
    bQ: boolean;
  };
  enPassant: number | null;
  halfMoveClock: number;
  fullMoveNumber: number;
  lastMove: ChessLastMove | null;
  moveHistory: string[];
  capturedWhite: ChessPieceType[];
  capturedBlack: ChessPieceType[];
  inCheck: ChessColor | null;
  status:
    | 'playing'
    | 'checkmate'
    | 'stalemate'
    | 'draw_insufficient'
    | 'draw_fifty'
    | 'draw_repetition'
    | 'draw_agreed'
    | 'resigned';
  winner: ChessColor | 'draw' | null;
  drawOfferedBy: ChessColor | null;
  positionCounts: Record<string, number>;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

export function squareToAlgebraic(sq: number): string {
  const row = Math.floor(sq / 8);
  const col = sq % 8;
  return `${FILES[col] ?? 'a'}${8 - row}`;
}

export function positionHash(
  board: Array<ChessPiece | null>,
  turn: ChessColor,
  castling: ChessState['castling'],
  enPassant: number | null
): string {
  let bStr = '';
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    bStr += p ? (p.color === 'w' ? p.type.toUpperCase() : p.type) : '.';
  }
  const cStr = `${castling.wK ? 'K' : ''}${castling.wQ ? 'Q' : ''}${castling.bK ? 'k' : ''}${castling.bQ ? 'q' : ''}`;
  return `${bStr}|${turn}|${cStr}|${enPassant ?? '-'}`;
}

export function createInitialChessState(): ChessState {
  const board: Array<ChessPiece | null> = Array(64).fill(null);
  const backRank: ChessPieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  for (let col = 0; col < 8; col++) {
    board[col] = { color: 'b', type: backRank[col] };
    board[8 + col] = { color: 'b', type: 'p' };
    board[48 + col] = { color: 'w', type: 'p' };
    board[56 + col] = { color: 'w', type: backRank[col] };
  }
  const castling = { wK: true, wQ: true, bK: true, bQ: true };
  const initialHash = positionHash(board, 'w', castling, null);
  return {
    board,
    turn: 'w',
    castling,
    enPassant: null,
    halfMoveClock: 0,
    fullMoveNumber: 1,
    lastMove: null,
    moveHistory: [],
    capturedWhite: [],
    capturedBlack: [],
    inCheck: null,
    status: 'playing',
    winner: null,
    drawOfferedBy: null,
    positionCounts: { [initialHash]: 1 },
  };
}

function inside(row: number, col: number): boolean {
  return row >= 0 && row < 8 && col >= 0 && col < 8;
}

export function isSquareAttacked(
  board: Array<ChessPiece | null>,
  targetSq: number,
  byColor: ChessColor
): boolean {
  const tr = Math.floor(targetSq / 8);
  const tc = targetSq % 8;

  // Pawn attacks
  const pawnFromRow = byColor === 'w' ? tr + 1 : tr - 1;
  if (pawnFromRow >= 0 && pawnFromRow < 8) {
    for (const dc of [-1, 1]) {
      const pc = tc + dc;
      if (pc >= 0 && pc < 8) {
        const p = board[pawnFromRow * 8 + pc];
        if (p && p.color === byColor && p.type === 'p') return true;
      }
    }
  }

  // Knight attacks
  const knightOffsets = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [dr, dc] of knightOffsets) {
    const nr = tr + dr;
    const nc = tc + dc;
    if (inside(nr, nc)) {
      const p = board[nr * 8 + nc];
      if (p && p.color === byColor && p.type === 'n') return true;
    }
  }

  // King attacks
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = tr + dr;
      const nc = tc + dc;
      if (inside(nr, nc)) {
        const p = board[nr * 8 + nc];
        if (p && p.color === byColor && p.type === 'k') return true;
      }
    }
  }

  // Orthogonal rays (Rook / Queen)
  const orthoDirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of orthoDirs) {
    let nr = tr + dr;
    let nc = tc + dc;
    while (inside(nr, nc)) {
      const p = board[nr * 8 + nc];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  // Diagonal rays (Bishop / Queen)
  const diagDirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  for (const [dr, dc] of diagDirs) {
    let nr = tr + dr;
    let nc = tc + dc;
    while (inside(nr, nc)) {
      const p = board[nr * 8 + nc];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  return false;
}

export function findKingSquare(board: Array<ChessPiece | null>, color: ChessColor): number {
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (p && p.color === color && p.type === 'k') return i;
  }
  return -1;
}

export function isKingInCheck(board: Array<ChessPiece | null>, color: ChessColor): boolean {
  const kingSq = findKingSquare(board, color);
  if (kingSq < 0) return false;
  return isSquareAttacked(board, kingSq, color === 'w' ? 'b' : 'w');
}

function generatePseudoMovesForSquare(state: ChessState, from: number): ChessMove[] {
  const piece = state.board[from];
  if (!piece || piece.color !== state.turn) return [];

  const moves: ChessMove[] = [];
  const row = Math.floor(from / 8);
  const col = from % 8;
  const enemy: ChessColor = piece.color === 'w' ? 'b' : 'w';

  if (piece.type === 'p') {
    const dir = piece.color === 'w' ? -1 : 1;
    const startRow = piece.color === 'w' ? 6 : 1;
    const promoRow = piece.color === 'w' ? 0 : 7;

    const pushRow = row + dir;
    if (inside(pushRow, col)) {
      const pushSq = pushRow * 8 + col;
      if (!state.board[pushSq]) {
        if (pushRow === promoRow) {
          for (const promo of ['q', 'r', 'b', 'n'] as const) {
            moves.push({ from, to: pushSq, promotion: promo });
          }
        } else {
          moves.push({ from, to: pushSq });
          // Double push from starting rank
          if (row === startRow) {
            const dblSq = (row + dir * 2) * 8 + col;
            if (!state.board[dblSq]) {
              moves.push({ from, to: dblSq });
            }
          }
        }
      }
    }

    // Captures + En Passant
    for (const dc of [-1, 1]) {
      const capCol = col + dc;
      if (!inside(pushRow, capCol)) continue;
      const capSq = pushRow * 8 + capCol;
      const target = state.board[capSq];
      if (target && target.color === enemy) {
        if (pushRow === promoRow) {
          for (const promo of ['q', 'r', 'b', 'n'] as const) {
            moves.push({ from, to: capSq, promotion: promo, isCapture: true });
          }
        } else {
          moves.push({ from, to: capSq, isCapture: true });
        }
      } else if (state.enPassant !== null && capSq === state.enPassant) {
        moves.push({ from, to: capSq, isCapture: true, isEnPassant: true });
      }
    }
    return moves;
  }

  if (piece.type === 'n') {
    const jumps = [
      [-2, -1], [-2, 1], [-1, -2], [-1, 2],
      [1, -2], [1, 2], [2, -1], [2, 1],
    ];
    for (const [dr, dc] of jumps) {
      const nr = row + dr;
      const nc = col + dc;
      if (!inside(nr, nc)) continue;
      const to = nr * 8 + nc;
      const target = state.board[to];
      if (!target) moves.push({ from, to });
      else if (target.color === enemy) moves.push({ from, to, isCapture: true });
    }
    return moves;
  }

  if (piece.type === 'b' || piece.type === 'r' || piece.type === 'q') {
    const dirs: Array<[number, number]> = [];
    if (piece.type === 'b' || piece.type === 'q') {
      dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    }
    if (piece.type === 'r' || piece.type === 'q') {
      dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
    }
    for (const [dr, dc] of dirs) {
      let nr = row + dr;
      let nc = col + dc;
      while (inside(nr, nc)) {
        const to = nr * 8 + nc;
        const target = state.board[to];
        if (!target) {
          moves.push({ from, to });
        } else {
          if (target.color === enemy) moves.push({ from, to, isCapture: true });
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
    return moves;
  }

  if (piece.type === 'k') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = row + dr;
        const nc = col + dc;
        if (!inside(nr, nc)) continue;
        const to = nr * 8 + nc;
        const target = state.board[to];
        if (!target) moves.push({ from, to });
        else if (target.color === enemy) moves.push({ from, to, isCapture: true });
      }
    }

    // Castling
    if (!isKingInCheck(state.board, piece.color)) {
      if (piece.color === 'w' && from === 60) {
        if (
          state.castling.wK &&
          !state.board[61] &&
          !state.board[62] &&
          state.board[63]?.type === 'r' &&
          state.board[63]?.color === 'w' &&
          !isSquareAttacked(state.board, 61, 'b') &&
          !isSquareAttacked(state.board, 62, 'b')
        ) {
          moves.push({ from: 60, to: 62, isCastle: 'K' });
        }
        if (
          state.castling.wQ &&
          !state.board[59] &&
          !state.board[58] &&
          !state.board[57] &&
          state.board[56]?.type === 'r' &&
          state.board[56]?.color === 'w' &&
          !isSquareAttacked(state.board, 59, 'b') &&
          !isSquareAttacked(state.board, 58, 'b')
        ) {
          moves.push({ from: 60, to: 58, isCastle: 'Q' });
        }
      } else if (piece.color === 'b' && from === 4) {
        if (
          state.castling.bK &&
          !state.board[5] &&
          !state.board[6] &&
          state.board[7]?.type === 'r' &&
          state.board[7]?.color === 'b' &&
          !isSquareAttacked(state.board, 5, 'w') &&
          !isSquareAttacked(state.board, 6, 'w')
        ) {
          moves.push({ from: 4, to: 6, isCastle: 'K' });
        }
        if (
          state.castling.bQ &&
          !state.board[3] &&
          !state.board[2] &&
          !state.board[1] &&
          state.board[0]?.type === 'r' &&
          state.board[0]?.color === 'b' &&
          !isSquareAttacked(state.board, 3, 'w') &&
          !isSquareAttacked(state.board, 2, 'w')
        ) {
          moves.push({ from: 4, to: 2, isCastle: 'Q' });
        }
      }
    }
  }

  return moves;
}

function applyMoveOnBoard(board: Array<ChessPiece | null>, move: ChessMove): Array<ChessPiece | null> {
  const next = board.slice();
  const piece = next[move.from];
  if (!piece) return next;

  next[move.from] = null;
  if (move.isEnPassant) {
    const capturedPawnSq = piece.color === 'w' ? move.to + 8 : move.to - 8;
    next[capturedPawnSq] = null;
  }
  if (move.isCastle === 'K') {
    if (piece.color === 'w') {
      next[61] = next[63];
      next[63] = null;
    } else {
      next[5] = next[7];
      next[7] = null;
    }
  } else if (move.isCastle === 'Q') {
    if (piece.color === 'w') {
      next[59] = next[56];
      next[56] = null;
    } else {
      next[3] = next[0];
      next[0] = null;
    }
  }

  next[move.to] = move.promotion
    ? { color: piece.color, type: move.promotion }
    : { ...piece };
  return next;
}

export function getLegalMovesForSquare(state: ChessState, from: number): ChessMove[] {
  if (state.status !== 'playing') return [];
  const piece = state.board[from];
  if (!piece || piece.color !== state.turn) return [];
  const pseudo = generatePseudoMovesForSquare(state, from);
  return pseudo.filter((mv) => {
    const nextBoard = applyMoveOnBoard(state.board, mv);
    return !isKingInCheck(nextBoard, piece.color);
  });
}

export function getAllLegalMoves(state: ChessState): ChessMove[] {
  if (state.status !== 'playing') return [];
  const all: ChessMove[] = [];
  for (let sq = 0; sq < 64; sq++) {
    const p = state.board[sq];
    if (p && p.color === state.turn) {
      all.push(...getLegalMovesForSquare(state, sq));
    }
  }
  return all;
}

function isInsufficientMaterial(board: Array<ChessPiece | null>): boolean {
  const pieces: Array<{ color: ChessColor; type: ChessPieceType; sq: number }> = [];
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (p && p.type !== 'k') pieces.push({ color: p.color, type: p.type, sq: i });
  }
  if (pieces.length === 0) return true; // K vs K
  if (pieces.length === 1 && (pieces[0].type === 'n' || pieces[0].type === 'b')) return true; // K+N/B vs K
  if (
    pieces.length === 2 &&
    pieces[0].type === 'b' &&
    pieces[1].type === 'b' &&
    pieces[0].color !== pieces[1].color
  ) {
    const c0 = (Math.floor(pieces[0].sq / 8) + (pieces[0].sq % 8)) % 2;
    const c1 = (Math.floor(pieces[1].sq / 8) + (pieces[1].sq % 8)) % 2;
    if (c0 === c1) return true; // Opposite bishops on same color square
  }
  return false;
}

export function applyChessMove(
  state: ChessState,
  from: number,
  to: number,
  promotion?: 'q' | 'r' | 'b' | 'n'
): ChessState | null {
  if (state.status !== 'playing') return null;
  const legal = getLegalMovesForSquare(state, from);
  const chosen = legal.find(
    (m) => m.to === to && (!m.promotion || m.promotion === (promotion || 'q'))
  );
  if (!chosen) return null;

  const movingPiece = state.board[from]!;
  let capturedPiece: ChessPiece | null = state.board[to];
  if (chosen.isEnPassant) {
    const capSq = movingPiece.color === 'w' ? to + 8 : to - 8;
    capturedPiece = state.board[capSq];
  }

  const nextBoard = applyMoveOnBoard(state.board, chosen);
  const nextTurn: ChessColor = state.turn === 'w' ? 'b' : 'w';

  // Update castling rights
  const castling = { ...state.castling };
  if (movingPiece.type === 'k') {
    if (movingPiece.color === 'w') {
      castling.wK = false;
      castling.wQ = false;
    } else {
      castling.bK = false;
      castling.bQ = false;
    }
  }
  if (from === 56 || to === 56) castling.wQ = false;
  if (from === 63 || to === 63) castling.wK = false;
  if (from === 0 || to === 0) castling.bQ = false;
  if (from === 7 || to === 7) castling.bK = false;

  // Update en passant square
  let enPassant: number | null = null;
  if (movingPiece.type === 'p' && Math.abs(Math.floor(to / 8) - Math.floor(from / 8)) === 2) {
    enPassant = (from + to) / 2;
  }

  const capturedWhite = state.capturedWhite.slice();
  const capturedBlack = state.capturedBlack.slice();
  if (capturedPiece) {
    if (capturedPiece.color === 'w') capturedWhite.push(capturedPiece.type);
    else capturedBlack.push(capturedPiece.type);
  }

  const halfMoveClock =
    movingPiece.type === 'p' || Boolean(capturedPiece) ? 0 : state.halfMoveClock + 1;
  const fullMoveNumber =
    state.turn === 'b' ? state.fullMoveNumber + 1 : state.fullMoveNumber;

  const nextHash = positionHash(nextBoard, nextTurn, castling, enPassant);
  const positionCounts = { ...state.positionCounts };
  positionCounts[nextHash] = (positionCounts[nextHash] || 0) + 1;

  const opponentInCheck = isKingInCheck(nextBoard, nextTurn);

  // Build provisional next state to check legal replies
  const nextState: ChessState = {
    board: nextBoard,
    turn: nextTurn,
    castling,
    enPassant,
    halfMoveClock,
    fullMoveNumber,
    lastMove: null,
    moveHistory: state.moveHistory.slice(-79),
    capturedWhite,
    capturedBlack,
    inCheck: opponentInCheck ? nextTurn : null,
    status: 'playing',
    winner: null,
    drawOfferedBy: null,
    positionCounts,
  };

  const replies = getAllLegalMoves(nextState);
  let suffix = '';
  if (replies.length === 0) {
    if (opponentInCheck) {
      nextState.status = 'checkmate';
      nextState.winner = state.turn;
      suffix = '#';
    } else {
      nextState.status = 'stalemate';
      nextState.winner = 'draw';
    }
  } else {
    if (opponentInCheck) suffix = '+';
    if (isInsufficientMaterial(nextBoard)) {
      nextState.status = 'draw_insufficient';
      nextState.winner = 'draw';
    } else if (halfMoveClock >= 100) {
      nextState.status = 'draw_fifty';
      nextState.winner = 'draw';
    } else if ((positionCounts[nextHash] || 0) >= 3) {
      nextState.status = 'draw_repetition';
      nextState.winner = 'draw';
    }
  }

  // Build concise SAN notation
  let san = '';
  if (chosen.isCastle === 'K') {
    san = `O-O${suffix}`;
  } else if (chosen.isCastle === 'Q') {
    san = `O-O-O${suffix}`;
  } else {
    const piecePrefix = movingPiece.type === 'p' ? '' : movingPiece.type.toUpperCase();
    const fromFile = movingPiece.type === 'p' && capturedPiece ? FILES[from % 8] : '';
    const capMark = capturedPiece ? 'x' : '';
    const promoMark = chosen.promotion ? `=${chosen.promotion.toUpperCase()}` : '';
    san = `${piecePrefix}${fromFile}${capMark}${squareToAlgebraic(to)}${promoMark}${suffix}`;
  }

  nextState.lastMove = {
    from,
    to,
    piece: movingPiece,
    captured: capturedPiece,
    promotion: chosen.promotion,
    san,
  };
  nextState.moveHistory = [...nextState.moveHistory, san];
  return nextState;
}
