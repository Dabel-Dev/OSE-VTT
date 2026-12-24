import type { Combatant, GridCalibration } from '../types/ose';
import { getTokenFootprint, getTokenGridSize, snapTokenToGrid } from './gridFootprint';
import { isPointBlocked, isWallCrossed } from './mapCollision';

export type EncounterEnvironment = 'dungeon' | 'wilderness';

export interface EncounterDistanceRoll {
  environment: EncounterEnvironment;
  hasSurprise: boolean;
  dice: number[];
  sum: number;
  formulaLabel: string;
  distanceFt: number;
}

export interface EncounterSpawnResult {
  positions: { x: number; y: number; col: number; row: number; actualDistFt: number }[];
  averageDistFt: number;
  clampedToMap: boolean;
}

function rollDie(faces: number): number {
  return Math.floor(Math.random() * faces) + 1;
}

/**
 * Official Old-School Essentials encounter distance rules:
 * - Surprise (either side): 1d4 × 10'
 * - Dungeon / Underground: 2d6 × 10'
 * - Wilderness / Exterior: 4d6 × 10' (adapted to map scale feet)
 */
export function rollEncounterDistance(
  environment: EncounterEnvironment,
  hasSurprise: boolean
): EncounterDistanceRoll {
  if (hasSurprise) {
    const d = rollDie(4);
    return {
      environment,
      hasSurprise: true,
      dice: [d],
      sum: d,
      formulaLabel: '1d4 × 10’ (Sorpresa)',
      distanceFt: d * 10,
    };
  }
  if (environment === 'wilderness') {
    const dice = [rollDie(6), rollDie(6), rollDie(6), rollDie(6)];
    const sum = dice.reduce((a, b) => a + b, 0);
    return {
      environment,
      hasSurprise: false,
      dice,
      sum,
      formulaLabel: '4d6 × 10’ (Exteriores)',
      distanceFt: sum * 10,
    };
  }
  const dice = [rollDie(6), rollDie(6)];
  const sum = dice[0] + dice[1];
  return {
    environment,
    hasSurprise: false,
    dice,
    sum,
    formulaLabel: '2d6 × 10’ (Mazmorra)',
    distanceFt: sum * 10,
  };
}

function getPlacementGridBounds(cal: GridCalibration) {
  const cw = Math.max(12, cal.cellWidthPx || 40);
  const ch = Math.max(12, cal.lockAspect ? cw : cal.cellHeightPx || cw);
  const ox = cal.originOffsetX || 0;
  const oy = cal.originOffsetY || 0;
  const mapW = Math.max(cw * 6, cal.naturalWidth || cw * Math.max(1, cal.gridColumns || 20));
  const mapH = Math.max(ch * 6, cal.naturalHeight || ch * Math.max(1, cal.gridRows || 13));
  const scaleFeet = Math.max(1, cal.scaleFeet || 10);

  const minCol = Math.max(0, Math.ceil((0 - ox) / cw));
  const minRow = Math.max(0, Math.ceil((0 - oy) / ch));
  const maxCol = Math.max(minCol, Math.floor((mapW - ox - 1) / cw));
  const maxRow = Math.max(minRow, Math.floor((mapH - oy - 1) / ch));

  return { cw, ch, ox, oy, mapW, mapH, scaleFeet, minCol, maxCol, minRow, maxRow };
}

function footprintCenter(startCol: number, startRow: number, size: number, ox: number, oy: number, cw: number, ch: number) {
  return {
    x: Math.round(ox + (startCol + size * 0.5) * cw),
    y: Math.round(oy + (startRow + size * 0.5) * ch),
  };
}

function getPartyAnchor(existing: Combatant[], cal: GridCalibration): { x: number; y: number } {
  const livingPcs = existing.filter((c) => c.isPc && !c.isDead && c.hp > 0);
  const pool = livingPcs.length > 0 ? livingPcs : existing.filter((c) => c.isPc);
  if (pool.length > 0) {
    const sx = pool.reduce((sum, c) => sum + c.x, 0);
    const sy = pool.reduce((sum, c) => sum + c.y, 0);
    return { x: sx / pool.length, y: sy / pool.length };
  }
  const { mapW, mapH } = getPlacementGridBounds(cal);
  return { x: mapW * 0.25, y: mapH * 0.5 };
}

interface CandidatePlacement {
  col: number;
  row: number;
  size: number;
  x: number;
  y: number;
  distCells: number;
  distFt: number;
  hasLos: boolean;
}

/**
 * Finds free, unblocked, in-bounds footprints for an encounter group (supporting 1×1, 2×2, 3×3, 4×4 creatures)
 * at approximately `targetDistFt` edge-distance from the living party centroid.
 */
export function findEncounterSpawnPositions(params: {
  count: number;
  existing: Combatant[];
  cal: GridCalibration;
  targetDistFt: number;
  sizes?: number[];
  clusterNear?: { x: number; y: number } | null;
}): EncounterSpawnResult {
  const { count, existing, cal, targetDistFt, sizes, clusterNear = null } = params;
  if (count <= 0) {
    return { positions: [], averageDistFt: 0, clampedToMap: false };
  }

  const { cw, ch, ox, oy, scaleFeet, minCol, maxCol, minRow, maxRow } = getPlacementGridBounds(cal);
  const anchor = getPartyAnchor(existing, cal);
  const anchorCol = (anchor.x - ox) / cw;
  const anchorRow = (anchor.y - oy) / ch;
  const targetCells = Math.max(1, targetDistFt / scaleFeet);

  const occupied = new Set<string>();
  existing.forEach((c) => {
    if (c.isDead && !c.isPc) return;
    const fp = getTokenFootprint(c.x, c.y, c.gridSize, cal);
    for (let r = fp.startRow; r <= fp.endRow; r++) {
      for (let col = fp.startCol; col <= fp.endCol; col++) {
        occupied.add(`${col},${r}`);
      }
    }
  });

  const usedKeys = new Set<string>();

  const buildCandidatesForSize = (sizeRaw: number, allowPartialFallback = false): CandidatePlacement[] => {
    const size = getTokenGridSize(sizeRaw);
    const maxStartCol = Math.max(minCol, maxCol - size + 1);
    const maxStartRow = Math.max(minRow, maxRow - size + 1);
    const pool: CandidatePlacement[] = [];

    for (let row = minRow; row <= maxStartRow; row++) {
      for (let col = minCol; col <= maxStartCol; col++) {
        let blocked = false;
        for (let dr = 0; dr < size && !blocked; dr++) {
          for (let dc = 0; dc < size; dc++) {
            const k = `${col + dc},${row + dr}`;
            if (occupied.has(k) || usedKeys.has(k)) {
              blocked = true;
              break;
            }
            if (!allowPartialFallback) {
              const cx = ox + (col + dc + 0.5) * cw;
              const cy = oy + (row + dr + 0.5) * ch;
              if (isPointBlocked(cx, cy, cal)) {
                blocked = true;
                break;
              }
            }
          }
        }
        if (blocked) continue;

        const center = footprintCenter(col, row, size, ox, oy, cw, ch);
        // Nearest point inside footprint to party anchor so huge monsters spawn at rim distance
        const nearCol = Math.max(col + 0.5, Math.min(col + size - 0.5, anchorCol));
        const nearRow = Math.max(row + 0.5, Math.min(row + size - 0.5, anchorRow));
        const distCells = Math.hypot(nearCol - anchorCol, nearRow - anchorRow);
        if (!allowPartialFallback && distCells < 0.75) continue;
        const hasLos = !isWallCrossed(anchor.x, anchor.y, center.x, center.y, cal);
        pool.push({
          col,
          row,
          size,
          x: center.x,
          y: center.y,
          distCells,
          distFt: Math.round(distCells * scaleFeet),
          hasLos,
        });
      }
    }
    return pool;
  };

  const positions: { x: number; y: number; col: number; row: number; actualDistFt: number }[] = [];
  let seedCenter: { col: number; row: number } | null = null;

  for (let i = 0; i < count; i++) {
    const size = getTokenGridSize(sizes?.[i] ?? 1);
    let pool = buildCandidatesForSize(size, false);
    if (pool.length === 0) {
      pool = buildCandidatesForSize(size, true);
    }

    if (pool.length === 0) {
      const fallbackCol = Math.min(Math.max(minCol, maxCol - size + 1), minCol + 2 + (i % 4));
      const fallbackRow = Math.min(Math.max(minRow, maxRow - size + 1), minRow + 1 + Math.floor(i / 4));
      const rawCenter = footprintCenter(fallbackCol, fallbackRow, size, ox, oy, cw, ch);
      const c = snapTokenToGrid(rawCenter.x, rawCenter.y, size, cal);
      for (let dr = 0; dr < size; dr++) {
        for (let dc = 0; dc < size; dc++) {
          usedKeys.add(`${fallbackCol + dc},${fallbackRow + dr}`);
        }
      }
      positions.push({
        x: c.x,
        y: c.y,
        col: fallbackCol,
        row: fallbackRow,
        actualDistFt: Math.round(Math.hypot((c.x - anchor.x) / cw, (c.y - anchor.y) / ch) * scaleFeet),
      });
      continue;
    }

    const losPool = pool.filter((c) => c.hasLos);
    const primaryPool = losPool.length > 0 ? losPool : pool;

    let chosen: CandidatePlacement;
    if (i === 0) {
      if (clusterNear) {
        const cx = (clusterNear.x - ox) / cw;
        const cy = (clusterNear.y - oy) / ch;
        const sorted = [...primaryPool].sort((a, b) => {
          const da = Math.hypot(a.col + a.size * 0.5 - cx, a.row + a.size * 0.5 - cy);
          const db = Math.hypot(b.col + b.size * 0.5 - cx, b.row + b.size * 0.5 - cy);
          return da - db;
        });
        chosen = sorted[0];
      } else {
        const scored = primaryPool.map((cell) => ({
          cell,
          err: Math.abs(cell.distCells - targetCells),
        }));
        scored.sort((a, b) => a.err - b.err);
        const bestErr = scored[0].err;
        const band = Math.max(0.75, Math.min(1.8, targetCells * 0.12));
        const topBand = scored.filter((s) => s.err <= bestErr + band);
        chosen = topBand[Math.floor(Math.random() * topBand.length)].cell;
      }
      seedCenter = { col: chosen.col + chosen.size * 0.5, row: chosen.row + chosen.size * 0.5 };
    } else {
      const ref = seedCenter || { col: anchorCol + targetCells, row: anchorRow };
      primaryPool.sort((a, b) => {
        const aCx = a.col + a.size * 0.5;
        const aCy = a.row + a.size * 0.5;
        const bCx = b.col + b.size * 0.5;
        const bCy = b.row + b.size * 0.5;
        const distToSeedA = Math.hypot(aCx - ref.col, aCy - ref.row);
        const distToSeedB = Math.hypot(bCx - ref.col, bCy - ref.row);
        const ringErrA = Math.abs(a.distCells - targetCells);
        const ringErrB = Math.abs(b.distCells - targetCells);
        return distToSeedA * 2.2 + ringErrA * 0.55 - (distToSeedB * 2.2 + ringErrB * 0.55);
      });
      chosen = primaryPool[0];
    }

    for (let dr = 0; dr < chosen.size; dr++) {
      for (let dc = 0; dc < chosen.size; dc++) {
        usedKeys.add(`${chosen.col + dc},${chosen.row + dr}`);
      }
    }
    positions.push({
      x: chosen.x,
      y: chosen.y,
      col: chosen.col,
      row: chosen.row,
      actualDistFt: chosen.distFt,
    });
  }

  const avg = Math.round(positions.reduce((s, p) => s + p.actualDistFt, 0) / positions.length);
  const clampedToMap = Math.abs(avg - targetDistFt) > Math.max(15, scaleFeet * 1.5);

  return { positions, averageDistFt: avg, clampedToMap };
}
