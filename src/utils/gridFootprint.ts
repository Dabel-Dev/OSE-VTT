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

export function getMapGridBounds(cal: GridCalibration): {
  minCol: number;
  maxCol: number;
  minRow: number;
  maxRow: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  const { cw, ch, ox, oy } = getGridMetrics(cal);
  const cols = Math.max(1, cal.gridColumns || Math.round((cal.naturalWidth || 800) / cw) || 20);
  const rows = Math.max(1, cal.gridRows || Math.round((cal.naturalHeight || 600) / ch) || 20);
  const hasNatW = Boolean(cal.naturalWidth && cal.naturalWidth > 0);
  const hasNatH = Boolean(cal.naturalHeight && cal.naturalHeight > 0);
  const mapW = hasNatW ? Math.max(cw, cal.naturalWidth) : ox + cols * cw;
  const mapH = hasNatH ? Math.max(ch, cal.naturalHeight) : oy + rows * ch;

  let minCol = 0;
  let maxCol = cols - 1;
  let minRow = 0;
  let maxRow = rows - 1;

  if (hasNatW) {
    while (minCol < maxCol && ox + (minCol + 0.5) * cw < 0) minCol++;
    while (maxCol > minCol && ox + (maxCol + 0.5) * cw > mapW) maxCol--;
  }
  if (hasNatH) {
    while (minRow < maxRow && oy + (minRow + 0.5) * ch < 0) minRow++;
    while (maxRow > minRow && oy + (maxRow + 0.5) * ch > mapH) maxRow--;
  }

  const minX = Math.max(hasNatW ? 0 : ox, ox + minCol * cw);
  const minY = Math.max(hasNatH ? 0 : oy, oy + minRow * ch);
  const maxX = Math.min(hasNatW ? mapW : ox + (maxCol + 1) * cw, ox + (maxCol + 1) * cw);
  const maxY = Math.min(hasNatH ? mapH : oy + (maxRow + 1) * ch, oy + (maxRow + 1) * ch);

  return {
    minCol,
    maxCol,
    minRow,
    maxRow,
    minX,
    minY,
    maxX: Math.max(minX + cw, maxX),
    maxY: Math.max(minY + ch, maxY),
  };
}

export function isFootprintWithinMapBounds(
  x: number,
  y: number,
  gridSize: number | undefined,
  cal: GridCalibration
): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const bounds = getMapGridBounds(cal);
  const fp = getTokenFootprint(x, y, gridSize, cal);
  if (
    fp.startCol < bounds.minCol ||
    fp.endCol > bounds.maxCol ||
    fp.startRow < bounds.minRow ||
    fp.endRow > bounds.maxRow
  ) {
    return false;
  }
  if (!cal.snapToGrid) {
    if (x < bounds.minX || x > bounds.maxX || y < bounds.minY || y > bounds.maxY) {
      return false;
    }
  }
  return true;
}

export function isFootprintMoveBlockedByMap(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  gridSize: number | undefined,
  cal: GridCalibration
): boolean {
  if (!isFootprintWithinMapBounds(toX, toY, gridSize, cal)) return true;
  if (isFootprintBlockedByMap(toX, toY, gridSize, cal)) return true;
  if (isWallCrossed(fromX, fromY, toX, toY, cal)) return true;

  const { cw, ch, ox, oy } = getGridMetrics(cal);
  const fp = getTokenFootprint(toX, toY, gridSize, cal);
  const fromFp = getTokenFootprint(fromX, fromY, gridSize, cal);

  // Sample intermediate collision points along the move for each cell of the footprint
  // so brush/rect walls narrower than a grid step cannot be jumped over.
  const distPx = Math.hypot(toX - fromX, toY - fromY);
  const stepSamplePx = Math.max(6, Math.min(cw, ch) * 0.35);
  const samples = Math.min(24, Math.max(2, Math.ceil(distPx / stepSamplePx)));
  const startBlocked = isFootprintBlockedByMap(fromX, fromY, gridSize, cal);
  if (!startBlocked) {
    for (let s = 1; s < samples; s++) {
      const t = s / samples;
      const sx = fromX + (toX - fromX) * t;
      const sy = fromY + (toY - fromY) * t;
      if (isPointBlocked(sx, sy, cal)) return true;
      if (fp.size > 1) {
        const dc = fp.startCol - fromFp.startCol;
        const dr = fp.startRow - fromFp.startRow;
        for (let row = fromFp.startRow; row <= fromFp.endRow; row++) {
          for (let col = fromFp.startCol; col <= fromFp.endCol; col++) {
            const cx = ox + (col + dc * t + 0.5) * cw;
            const cy = oy + (row + dr * t + 0.5) * ch;
            if (isPointBlocked(cx, cy, cal)) return true;
          }
        }
      }
    }
  }

  if (fp.size > 1) {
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

export interface ReachableGridCell {
  col: number;
  row: number;
  distCells: number;
  worldCenterX: number;
  worldCenterY: number;
}

function getFootprintWorldCenter(
  startCol: number,
  startRow: number,
  size: number,
  cw: number,
  ch: number,
  ox: number,
  oy: number
): { x: number; y: number } {
  return {
    x: Math.round(ox + (startCol + size * 0.5) * cw),
    y: Math.round(oy + (startRow + size * 0.5) * ch),
  };
}

function doesFootprintCollideWithList(
  startCol: number,
  startRow: number,
  size: number,
  otherFootprints: TokenFootprint[]
): boolean {
  const fpA: TokenFootprint = {
    startCol,
    endCol: startCol + size - 1,
    startRow,
    endRow: startRow + size - 1,
    size,
  };
  return otherFootprints.some((fpB) => doFootprintsOverlap(fpA, fpB));
}

/**
 * Connected 8-directional grid BFS from (startX, startY) up to `maxCells`.
 * Tokens cannot cross walls/blocked zones, exit map bounds, pass through enemy tokens,
 * or finish overlapping any living token.
 */
export function getReachableGridCells(params: {
  startX: number;
  startY: number;
  gridSize?: number;
  maxCells: number;
  combatants: Combatant[];
  moverId: string;
  cal: GridCalibration;
  moverIsAlly?: boolean;
}): ReachableGridCell[] {
  const { startX, startY, gridSize, maxCells, combatants, moverId, cal, moverIsAlly } = params;
  if (maxCells <= 0) return [];

  const { cw, ch, ox, oy } = getGridMetrics(cal);
  const size = getTokenGridSize(gridSize);
  const bounds = getMapGridBounds(cal);
  const startFp = getTokenFootprint(startX, startY, size, cal);
  const moverObj = combatants.find((c) => c.id === moverId);
  const selfAlly = moverIsAlly ?? Boolean(moverObj?.isPc || moverObj?.isNpcAlly);

  const livingOthers = combatants.filter((o) => o.id !== moverId && !o.isDead && !o.hasFled && o.hp > 0);
  const allOtherFps = livingOthers.map((o) => getTokenFootprint(o.x, o.y, o.gridSize, cal));
  const opposingFps = livingOthers
    .filter((o) => Boolean(o.isPc || o.isNpcAlly) !== selfAlly)
    .map((o) => getTokenFootprint(o.x, o.y, o.gridSize, cal));

  const visited = new Map<string, number>();
  const startKey = `${startFp.startCol},${startFp.startRow}`;
  visited.set(startKey, 0);

  const queue: { col: number; row: number; dist: number }[] = [
    { col: startFp.startCol, row: startFp.startRow, dist: 0 },
  ];
  const results: ReachableGridCell[] = [];
  const dirs: [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    if (cur.dist >= maxCells) continue;

    const fromCenter = getFootprintWorldCenter(cur.col, cur.row, size, cw, ch, ox, oy);

    for (const [dc, dr] of dirs) {
      const nc = cur.col + dc;
      const nr = cur.row + dr;
      if (nc < bounds.minCol || nc + size - 1 > bounds.maxCol || nr < bounds.minRow || nr + size - 1 > bounds.maxRow) {
        continue;
      }
      const nextKey = `${nc},${nr}`;
      if (visited.has(nextKey)) continue;
      if (doesFootprintCollideWithList(nc, nr, size, opposingFps)) continue;

      const toCenter = getFootprintWorldCenter(nc, nr, size, cw, ch, ox, oy);
      if (isFootprintMoveBlockedByMap(fromCenter.x, fromCenter.y, toCenter.x, toCenter.y, size, cal)) {
        continue;
      }

      // Prevent diagonal corner-cutting when both orthogonal flank steps are blocked by walls
      if (dc !== 0 && dr !== 0) {
        const ortho1 = getFootprintWorldCenter(cur.col + dc, cur.row, size, cw, ch, ox, oy);
        const ortho2 = getFootprintWorldCenter(cur.col, cur.row + dr, size, cw, ch, ox, oy);
        const b1 = isFootprintMoveBlockedByMap(fromCenter.x, fromCenter.y, ortho1.x, ortho1.y, size, cal);
        const b2 = isFootprintMoveBlockedByMap(fromCenter.x, fromCenter.y, ortho2.x, ortho2.y, size, cal);
        if (b1 && b2) continue;
      }

      const nextDist = cur.dist + 1;
      visited.set(nextKey, nextDist);
      queue.push({ col: nc, row: nr, dist: nextDist });

      if (!doesFootprintCollideWithList(nc, nr, size, allOtherFps)) {
        results.push({
          col: nc,
          row: nr,
          distCells: nextDist,
          worldCenterX: toCenter.x,
          worldCenterY: toCenter.y,
        });
      }
    }
  }

  return results;
}

export function isGridMoveReachable(params: {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  gridSize?: number;
  maxCells: number;
  combatants: Combatant[];
  moverId: string;
  cal: GridCalibration;
  moverIsAlly?: boolean;
}): { ok: boolean; distCells: number; blockedReason?: 'bounds' | 'occupied' | 'wall' | 'range' } {
  const { fromX, fromY, toX, toY, gridSize, maxCells, combatants, moverId, cal, moverIsAlly } = params;
  const size = getTokenGridSize(gridSize);
  if (!isFootprintWithinMapBounds(toX, toY, size, cal)) {
    return { ok: false, distCells: 0, blockedReason: 'bounds' };
  }
  if (findOccupiedBlocker(combatants, moverId, toX, toY, size, cal)) {
    return { ok: false, distCells: 0, blockedReason: 'occupied' };
  }

  const fromFp = getTokenFootprint(fromX, fromY, size, cal);
  const toFp = getTokenFootprint(toX, toY, size, cal);
  if (fromFp.startCol === toFp.startCol && fromFp.startRow === toFp.startRow) {
    if (cal.snapToGrid) return { ok: true, distCells: 0 };
  }

  if (!cal.snapToGrid) {
    const { cw, ch } = getGridMetrics(cal);
    const cells = Math.ceil(Math.max(Math.abs(toX - fromX) / cw, Math.abs(toY - fromY) / ch));
    if (isFootprintMoveBlockedByMap(fromX, fromY, toX, toY, size, cal)) {
      return { ok: false, distCells: cells, blockedReason: 'wall' };
    }
    if (cells > maxCells) {
      return { ok: false, distCells: cells, blockedReason: 'range' };
    }
    return { ok: true, distCells: cells };
  }

  if (maxCells <= 0) {
    return { ok: false, distCells: 0, blockedReason: 'range' };
  }

  const reachable = getReachableGridCells({
    startX: fromX,
    startY: fromY,
    gridSize: size,
    maxCells,
    combatants,
    moverId,
    cal,
    moverIsAlly,
  });
  const hit = reachable.find((c) => c.col === toFp.startCol && c.row === toFp.startRow);
  if (hit) {
    return { ok: true, distCells: hit.distCells };
  }

  if (isFootprintMoveBlockedByMap(fromX, fromY, toX, toY, size, cal)) {
    return { ok: false, distCells: 0, blockedReason: 'wall' };
  }
  const directCells = Math.max(Math.abs(toFp.startCol - fromFp.startCol), Math.abs(toFp.startRow - fromFp.startRow));
  return {
    ok: false,
    distCells: directCells,
    blockedReason: directCells > maxCells ? 'range' : 'wall',
  };
}

export function getTokenVisualSizePx(gridSize: number | undefined, cw: number, ch: number): number {
  const s = getTokenGridSize(gridSize);
  const base = Math.min(cw, ch);
  return Math.max(18, Math.round(base * (s === 1 ? 0.8 : s - 0.12)));
}
