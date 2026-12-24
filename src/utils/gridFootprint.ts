import type { Combatant, GridCalibration } from '../types/ose';
import { isPointBlocked, isWallCrossed } from './mapCollision';

export interface GridMetrics {
  cw: number;
  ch: number;
  ox: number;
  oy: number;
  scaleFeet: number;
}

export interface TokenFootprint {
  startCol: number;
  endCol: number;
  startRow: number;
  endRow: number;
  size: number;
}

export function getGridMetrics(cal: GridCalibration): GridMetrics {
  const cw = Math.max(12, cal.cellWidthPx || 40);
  const ch = Math.max(12, cal.lockAspect ? cw : cal.cellHeightPx || cw);
  const ox = cal.originOffsetX || 0;
  const oy = cal.originOffsetY || 0;
  const scaleFeet = Math.max(1, cal.scaleFeet || 10);
  return { cw, ch, ox, oy, scaleFeet };
}

export function getTokenGridSize(token?: { gridSize?: number } | number | null): number {
  const raw = typeof token === 'number' ? token : token?.gridSize;
  const n = Math.round(Number(raw) || 1);
  return Math.max(1, Math.min(6, n));
}

/**
 * Snaps token center `(wx, wy)` to the battlemap grid respecting multi-cell parity:
 * - Odd sizes (`1×1`, `3×3`, ...) snap to cell centers.
 * - Even sizes (`2×2`, `4×4`, ...) snap to grid intersections so all `S×S` tiles align cleanly.
 */
export function snapTokenToGrid(
  wx: number,
  wy: number,
  gridSize: number | undefined,
  cal: GridCalibration
): { x: number; y: number } {
  if (!cal.snapToGrid) {
    return { x: Math.round(wx), y: Math.round(wy) };
  }
  const { cw, ch, ox, oy } = getGridMetrics(cal);
  const s = getTokenGridSize(gridSize);
  const half = s * 0.5;

  let startCol: number;
  let startRow: number;
  if (s % 2 === 1) {
    const centerCol = Math.floor((wx - ox) / cw);
    const centerRow = Math.floor((wy - oy) / ch);
    startCol = centerCol - (s - 1) / 2;
    startRow = centerRow - (s - 1) / 2;
  } else {
    startCol = Math.round((wx - ox) / cw - half);
    startRow = Math.round((wy - oy) / ch - half);
  }

  return {
    x: Math.round(ox + (startCol + half) * cw),
    y: Math.round(oy + (startRow + half) * ch),
  };
}

/**
 * Returns the inclusive `[startCol..endCol] × [startRow..endRow]` grid footprint
 * covered by a token centered at `(x, y)` with size `gridSize × gridSize`.
 */
export function getTokenFootprint(
  x: number,
  y: number,
  gridSize: number | undefined,
  cal: GridCalibration
): TokenFootprint {
  const { cw, ch, ox, oy } = getGridMetrics(cal);
  const size = getTokenGridSize(gridSize);
  const half = size * 0.5;
  const startCol = Math.round((x - ox) / cw - half);
  const startRow = Math.round((y - oy) / ch - half);
  return {
    startCol,
    endCol: startCol + size - 1,
    startRow,
    endRow: startRow + size - 1,
    size,
  };
}

export function getTokenFootprintKey(
  x: number,
  y: number,
  gridSize: number | undefined,
  cal: GridCalibration
): string {
  const fp = getTokenFootprint(x, y, gridSize, cal);
  return `${fp.startCol},${fp.startRow}:${fp.size}`;
}

export function doFootprintsOverlap(a: TokenFootprint, b: TokenFootprint): boolean {
  return (
    a.endCol >= b.startCol &&
    a.startCol <= b.endCol &&
    a.endRow >= b.startRow &&
    a.startRow <= b.endRow
  );
}

/**
 * Center-to-center movement distance in feet for a single moving token.
 */
export function getMoveChebyshevFeet(
  from: { x: number; y: number },
  to: { x: number; y: number },
  cal: GridCalibration
): number {
  const { cw, ch, scaleFeet } = getGridMetrics(cal);
  const cells = Math.max(Math.abs(to.x - from.x) / cw, Math.abs(to.y - from.y) / ch);
  return Math.round(cells * scaleFeet);
}

/**
 * Edge-to-edge Chebyshev distance (in feet) between two potentially multi-cell tokens.
 * E.g. a 1×1 Fighter standing next to the rim of a 3×3 Blue Dragon is 10' away (melee), not 20'.
 */
export function getFootprintChebyshevFeet(
  a: { x: number; y: number; gridSize?: number },
  b: { x: number; y: number; gridSize?: number },
  cal: GridCalibration
): number {
  const { scaleFeet } = getGridMetrics(cal);
  const fpA = getTokenFootprint(a.x, a.y, a.gridSize, cal);
  const fpB = getTokenFootprint(b.x, b.y, b.gridSize, cal);
  const gapCols = Math.max(0, fpB.startCol - fpA.endCol, fpA.startCol - fpB.endCol);
  const gapRows = Math.max(0, fpB.startRow - fpA.endRow, fpA.startRow - fpB.endRow);
  const cells = Math.max(gapCols, gapRows);
  return Math.round(cells * scaleFeet);
}

export function findOccupiedBlocker(
  list: Combatant[],
  moverId: string,
  x: number,
  y: number,
  gridSize: number | undefined,
  cal: GridCalibration
): Combatant | null {
  const fpA = getTokenFootprint(x, y, gridSize, cal);
  return (
    list.find((o) => {
      if (o.id === moverId || o.isDead || o.hasFled || o.hp <= 0) return false;
      const fpB = getTokenFootprint(o.x, o.y, o.gridSize, cal);
      return doFootprintsOverlap(fpA, fpB);
    }) || null
  );
}

export function isFootprintBlockedByMap(
  x: number,
  y: number,
  gridSize: number | undefined,
  cal: GridCalibration
): boolean {
  const { cw, ch, ox, oy } = getGridMetrics(cal);
  const fp = getTokenFootprint(x, y, gridSize, cal);
  for (let row = fp.startRow; row <= fp.endRow; row++) {
    for (let col = fp.startCol; col <= fp.endCol; col++) {
      const cx = ox + (col + 0.5) * cw;
      const cy = oy + (row + 0.5) * ch;
      if (isPointBlocked(cx, cy, cal)) return true;
    }
  }
  return false;
}

export function isFootprintMoveBlockedByMap(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  gridSize: number | undefined,
  cal: GridCalibration
): boolean {
  if (isFootprintBlockedByMap(toX, toY, gridSize, cal)) return true;
  if (isWallCrossed(fromX, fromY, toX, toY, cal)) return true;

  const fp = getTokenFootprint(toX, toY, gridSize, cal);
  if (fp.size > 1) {
    const { cw, ch, ox, oy } = getGridMetrics(cal);
    // Prevent a large token from straddling directly across an interior wall
    const minX = ox + (fp.startCol + 0.5) * cw;
    const maxX = ox + (fp.endCol + 0.5) * cw;
    const minY = oy + (fp.startRow + 0.5) * ch;
    const maxY = oy + (fp.endRow + 0.5) * ch;
    if (isWallCrossed(minX, minY, maxX, maxY, cal) || isWallCrossed(minX, maxY, maxX, minY, cal)) {
      return true;
    }
  }
  return false;
}

export function getTokenVisualSizePx(gridSize: number | undefined, cw: number, ch: number): number {
  const s = getTokenGridSize(gridSize);
  const base = Math.min(cw, ch);
  return Math.max(18, Math.round(base * (s === 1 ? 0.8 : s - 0.12)));
}
