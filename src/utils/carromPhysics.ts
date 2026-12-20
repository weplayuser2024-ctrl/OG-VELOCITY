// Shared deterministic Carrom Disc Pool physics & rules engine
// Used identically on both server (authoritative resolution & anti-cheat)
// and client (smooth 60fps synchronized animation & aiming preview).

export const CARROM_BOARD_SIZE = 440;
export const CARROM_FRAME = 30;
export const CARROM_PIECE_R = 10.2;
export const CARROM_STRIKER_R = 13.8;
export const CARROM_POCKET_OFFSET = 14;
export const CARROM_POCKET_RADIUS = 18.5;
export const CARROM_BASELINE_MIN_X = 98;
export const CARROM_BASELINE_MAX_X = CARROM_BOARD_SIZE - 98;
export const CARROM_BOTTOM_BASELINE_Y = CARROM_BOARD_SIZE - 76;
export const CARROM_TOP_BASELINE_Y = 76;
export const CARROM_MAX_SHOT_SPEED = 19.5;
export const CARROM_MIN_SHOT_SPEED = 1.4;
export const CARROM_COUNTDOWN_MS = 3600;

export type CarromDiscColor = 'white' | 'black' | 'queen' | 'striker';

export interface CarromDiscState {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: CarromDiscColor;
  pocketed: boolean;
}

export interface CarromDiscSnapshotData {
  id?: string;
  x: number;
  y: number;
  color: CarromDiscColor;
  pocketed: boolean;
}

export interface CarromShotResult {
  finalDiscs: CarromDiscSnapshotData[];
  pocketedWhite: number;
  pocketedBlack: number;
  pocketedQueen: number;
  strikerFoul: boolean;
  simTicks: number;
}

export function getCarromPockets(): ReadonlyArray<{ x: number; y: number }> {
  const o = CARROM_FRAME + CARROM_POCKET_OFFSET;
  return [
    { x: o, y: o },
    { x: CARROM_BOARD_SIZE - o, y: o },
    { x: o, y: CARROM_BOARD_SIZE - o },
    { x: CARROM_BOARD_SIZE - o, y: CARROM_BOARD_SIZE - o },
  ];
}

export function getBaselineYForSide(side: 'white' | 'black'): number {
  return side === 'white' ? CARROM_BOTTOM_BASELINE_Y : CARROM_TOP_BASELINE_Y;
}

/**
 * Exact 19-piece official hexagonal Carrom rack:
 * - 1 Red Queen at center
 * - 6 inner ring pieces (3 white, 3 black alternating)
 * - 12 outer ring pieces (6 white at Y-corners, 6 black at midpoints)
 * Total: 9 white + 9 black + 1 red queen = 19 pieces + 1 striker.
 */
export function buildInitialCarromRack(): CarromDiscSnapshotData[] {
  const cx = CARROM_BOARD_SIZE / 2;
  const cy = CARROM_BOARD_SIZE / 2;
  const spacing = CARROM_PIECE_R * 2 + 0.8; // 21.2px tight non-overlapping pack
  const pieces: CarromDiscSnapshotData[] = [
    { id: 'queen', x: cx, y: cy, color: 'queen', pocketed: false },
  ];

  // Inner ring: 6 pieces alternating white / black
  let whiteIdx = 1;
  let blackIdx = 1;
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3 - Math.PI / 2;
    const isWhite = i % 2 === 0;
    pieces.push({
      id: isWhite ? `w${whiteIdx++}` : `b${blackIdx++}`,
      x: Number((cx + Math.cos(angle) * spacing).toFixed(2)),
      y: Number((cy + Math.sin(angle) * spacing).toFixed(2)),
      color: isWhite ? 'white' : 'black',
      pocketed: false,
    });
  }

  // Outer ring: 6 corner pieces (white) at 2 * spacing, 6 midpoint pieces (black) at sqrt(3) * spacing
  const outerCornerR = spacing * 2;
  const outerMidR = spacing * Math.sqrt(3);
  for (let i = 0; i < 6; i++) {
    const cornerAngle = (i * Math.PI) / 3 - Math.PI / 2;
    pieces.push({
      id: `w${whiteIdx++}`,
      x: Number((cx + Math.cos(cornerAngle) * outerCornerR).toFixed(2)),
      y: Number((cy + Math.sin(cornerAngle) * outerCornerR).toFixed(2)),
      color: 'white',
      pocketed: false,
    });
    const midAngle = cornerAngle + Math.PI / 6;
    pieces.push({
      id: `b${blackIdx++}`,
      x: Number((cx + Math.cos(midAngle) * outerMidR).toFixed(2)),
      y: Number((cy + Math.sin(midAngle) * outerMidR).toFixed(2)),
      color: 'black',
      pocketed: false,
    });
  }

  // Striker initially on White (Player 0) baseline
  pieces.push({
    id: 'striker',
    x: cx,
    y: CARROM_BOTTOM_BASELINE_Y,
    color: 'striker',
    pocketed: false,
  });

  return pieces;
}

export function hydrateCarromDiscs(snapshots: CarromDiscSnapshotData[]): CarromDiscState[] {
  return snapshots.map((d, idx) => ({
    id: d.id || `${d.color}-${idx}`,
    x: Number(d.x),
    y: Number(d.y),
    vx: 0,
    vy: 0,
    r: d.color === 'striker' ? CARROM_STRIKER_R : CARROM_PIECE_R,
    color: d.color,
    pocketed: Boolean(d.pocketed),
  }));
}

export function isStrikerPositionClear(
  discs: ReadonlyArray<{ x: number; y: number; r?: number; color: CarromDiscColor; pocketed: boolean }>,
  strikerX: number,
  strikerY: number
): boolean {
  for (const d of discs) {
    if (d.pocketed || d.color === 'striker') continue;
    const minDist = CARROM_STRIKER_R + (d.r ?? CARROM_PIECE_R) + 0.5;
    if (Math.hypot(d.x - strikerX, d.y - strikerY) < minDist) {
      return false;
    }
  }
  return true;
}

export function findNearestValidStrikerX(
  discs: ReadonlyArray<{ x: number; y: number; r?: number; color: CarromDiscColor; pocketed: boolean }>,
  preferredX: number,
  strikerY: number
): number {
  const clamped = Math.max(CARROM_BASELINE_MIN_X, Math.min(CARROM_BASELINE_MAX_X, preferredX));
  if (isStrikerPositionClear(discs, clamped, strikerY)) return clamped;
  for (let offset = 4; offset <= 240; offset += 4) {
    const right = clamped + offset;
    if (right <= CARROM_BASELINE_MAX_X && isStrikerPositionClear(discs, right, strikerY)) return right;
    const left = clamped - offset;
    if (left >= CARROM_BASELINE_MIN_X && isStrikerPositionClear(discs, left, strikerY)) return left;
  }
  return clamped;
}

/**
 * Returns a spot near the center circle that does not overlap any existing unpocketed piece.
 * Used when returning the Queen (uncovered) or a penalty piece after a striker foul.
 */
export function findCenterReturnSpot(
  discs: ReadonlyArray<{ x: number; y: number; color: CarromDiscColor; pocketed: boolean }>
): { x: number; y: number } {
  const cx = CARROM_BOARD_SIZE / 2;
  const cy = CARROM_BOARD_SIZE / 2;
  const isClear = (tx: number, ty: number) => {
    for (const d of discs) {
      if (d.pocketed || d.color === 'striker') continue;
      if (Math.hypot(d.x - tx, d.y - ty) < CARROM_PIECE_R * 2 + 1) return false;
    }
    return true;
  };
  if (isClear(cx, cy)) return { x: cx, y: cy };
  for (let radius = 12; radius <= 96; radius += 8) {
    for (let step = 0; step < 16; step++) {
      const a = (step * Math.PI * 2) / 16;
      const tx = Number((cx + Math.cos(a) * radius).toFixed(2));
      const ty = Number((cy + Math.sin(a) * radius).toFixed(2));
      if (isClear(tx, ty)) return { x: tx, y: ty };
    }
  }
  return { x: cx, y: cy };
}

/**
 * Advances Carrom physics by 1 deterministic frame (60Hz fixed tick, 4 internal sub-steps).
 * Returns whether any disc is still moving plus newly pocketed counts on this frame.
 */
export function stepCarromPhysics(
  discs: CarromDiscState[],
  pockets = getCarromPockets()
): {
  anyMoving: boolean;
  pocketedWhite: number;
  pocketedBlack: number;
  pocketedQueen: number;
  strikerFoul: boolean;
  hadCollision: boolean;
} {
  const SUB_STEPS = 4;
  const FRICTION_PER_FRAME = 0.982;
  const WALL_RESTITUTION = 0.84;
  const DISC_RESTITUTION = 0.91;
  const MIN_SPEED = 0.08;
  const minBound = CARROM_FRAME;
  const maxBound = CARROM_BOARD_SIZE - CARROM_FRAME;

  let pocketedWhite = 0;
  let pocketedBlack = 0;
  let pocketedQueen = 0;
  let strikerFoul = false;
  let hadCollision = false;

  for (let s = 0; s < SUB_STEPS; s++) {
    // 1. Integrate positions & wall bounces
    for (const d of discs) {
      if (d.pocketed) continue;
      d.x += d.vx / SUB_STEPS;
      d.y += d.vy / SUB_STEPS;

      if (d.x < minBound + d.r) {
        d.x = minBound + d.r;
        d.vx = Math.abs(d.vx) * WALL_RESTITUTION;
        hadCollision = true;
      } else if (d.x > maxBound - d.r) {
        d.x = maxBound - d.r;
        d.vx = -Math.abs(d.vx) * WALL_RESTITUTION;
        hadCollision = true;
      }
      if (d.y < minBound + d.r) {
        d.y = minBound + d.r;
        d.vy = Math.abs(d.vy) * WALL_RESTITUTION;
        hadCollision = true;
      } else if (d.y > maxBound - d.r) {
        d.y = maxBound - d.r;
        d.vy = -Math.abs(d.vy) * WALL_RESTITUTION;
        hadCollision = true;
      }
    }

    // 2. Mass-weighted elastic disc-disc collisions (striker mass 2.2, piece mass 1.0)
    for (let i = 0; i < discs.length; i++) {
      const a = discs[i];
      if (a.pocketed) continue;
      for (let j = i + 1; j < discs.length; j++) {
        const b = discs[j];
        if (b.pocketed) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minD = a.r + b.r;
        if (dist > 0.0001 && dist < minD) {
          const nx = dx / dist;
          const ny = dy / dist;
          const invMassA = a.color === 'striker' ? 1 / 2.2 : 1;
          const invMassB = b.color === 'striker' ? 1 / 2.2 : 1;
          const totalInvMass = invMassA + invMassB;

          const overlap = minD - dist;
          const corr = (overlap / totalInvMass) * 1.01;
          a.x -= nx * corr * invMassA;
          a.y -= ny * corr * invMassA;
          b.x += nx * corr * invMassB;
          b.y += ny * corr * invMassB;

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlongNormal = rvx * nx + rvy * ny;
          if (velAlongNormal < 0) {
            const jImp = (-(1 + DISC_RESTITUTION) * velAlongNormal) / totalInvMass;
            a.vx -= jImp * invMassA * nx;
            a.vy -= jImp * invMassA * ny;
            b.vx += jImp * invMassB * nx;
            b.vy += jImp * invMassB * ny;
            hadCollision = true;
          }
        }
      }
    }

    // 3. Pocket capture detection
    for (const d of discs) {
      if (d.pocketed) continue;
      for (const pk of pockets) {
        if (Math.hypot(d.x - pk.x, d.y - pk.y) < CARROM_POCKET_RADIUS) {
          d.vx = 0;
          d.vy = 0;
          d.pocketed = true;
          if (d.color === 'striker') {
            strikerFoul = true;
          } else if (d.color === 'white') {
            pocketedWhite += 1;
          } else if (d.color === 'black') {
            pocketedBlack += 1;
          } else if (d.color === 'queen') {
            pocketedQueen += 1;
          }
          break;
        }
      }
    }
  }

  // 4. Apply frame friction & resting threshold
  let anyMoving = false;
  for (const d of discs) {
    if (d.pocketed) continue;
    d.vx *= FRICTION_PER_FRAME;
    d.vy *= FRICTION_PER_FRAME;
    if (Math.hypot(d.vx, d.vy) < MIN_SPEED) {
      d.vx = 0;
      d.vy = 0;
    } else {
      anyMoving = true;
    }
  }

  return {
    anyMoving,
    pocketedWhite,
    pocketedBlack,
    pocketedQueen,
    strikerFoul,
    hadCollision,
  };
}

/**
 * Runs a complete deterministic Carrom shot from launch to full rest (used server-side).
 */
export function simulateCarromShot(
  currentDiscs: CarromDiscSnapshotData[],
  strikerX: number,
  strikerY: number,
  vx: number,
  vy: number
): CarromShotResult {
  const discs = hydrateCarromDiscs(currentDiscs);
  const striker = discs.find((d) => d.color === 'striker');
  if (striker) {
    striker.x = strikerX;
    striker.y = strikerY;
    striker.vx = vx;
    striker.vy = vy;
    striker.pocketed = false;
  }

  const pockets = getCarromPockets();
  let pocketedWhite = 0;
  let pocketedBlack = 0;
  let pocketedQueen = 0;
  let strikerFoul = false;
  let ticks = 0;
  const MAX_TICKS = 360;

  while (ticks < MAX_TICKS) {
    ticks += 1;
    const step = stepCarromPhysics(discs, pockets);
    pocketedWhite += step.pocketedWhite;
    pocketedBlack += step.pocketedBlack;
    pocketedQueen += step.pocketedQueen;
    if (step.strikerFoul) strikerFoul = true;
    if (!step.anyMoving) break;
  }

  return {
    finalDiscs: discs.map((d) => ({
      id: d.id,
      x: Number(d.x.toFixed(2)),
      y: Number(d.y.toFixed(2)),
      color: d.color,
      pocketed: d.color === 'striker' ? false : d.pocketed,
    })),
    pocketedWhite,
    pocketedBlack,
    pocketedQueen,
    strikerFoul,
    simTicks: ticks,
  };
}
