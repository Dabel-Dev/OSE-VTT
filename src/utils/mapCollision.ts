import type { GridCalibration, MapCollisionShape } from '../types/ose';

function orientation(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  const val = (by - ay) * (cx - bx) - (bx - ax) * (cy - by);
  if (Math.abs(val) < 1e-6) return 0;
  return val > 0 ? 1 : 2;
}

function onSegment(ax: number, ay: number, bx: number, by: number, px: number, py: number): boolean {
  return (
    px <= Math.max(ax, bx) + 1e-6 &&
    px >= Math.min(ax, bx) - 1e-6 &&
    py <= Math.max(ay, by) + 1e-6 &&
    py >= Math.min(ay, by) - 1e-6
  );
}

export function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number
): boolean {
  const o1 = orientation(ax, ay, bx, by, cx, cy);
  const o2 = orientation(ax, ay, bx, by, dx, dy);
  const o3 = orientation(cx, cy, dx, dy, ax, ay);
  const o4 = orientation(cx, cy, dx, dy, bx, by);

  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSegment(ax, ay, bx, by, cx, cy)) return true;
  if (o2 === 0 && onSegment(ax, ay, bx, by, dx, dy)) return true;
  if (o3 === 0 && onSegment(cx, cy, dx, dy, ax, ay)) return true;
  if (o4 === 0 && onSegment(cx, cy, dx, dy, bx, by)) return true;
  return false;
}

function distPointToSegmentSq(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) {
    const ddx = px - x1;
    const ddy = py - y1;
    return ddx * ddx + ddy * ddy;
  }
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  const ddx = px - projX;
  const ddy = py - projY;
  return ddx * ddx + ddy * ddy;
}

export function isPointInCollisionShape(x: number, y: number, shape: MapCollisionShape): boolean {
  if (shape.type === 'rect') {
    const minX = Math.min(shape.x1, shape.x2 ?? shape.x1);
    const maxX = Math.max(shape.x1, shape.x2 ?? shape.x1);
    const minY = Math.min(shape.y1, shape.y2 ?? shape.y1);
    const maxY = Math.max(shape.y1, shape.y2 ?? shape.y1);
    return x >= minX && x <= maxX && y >= minY && y <= maxY;
  }
  if (shape.type === 'circle') {
    const r = Math.max(1, shape.radius ?? 0);
    const dx = x - shape.x1;
    const dy = y - shape.y1;
    return dx * dx + dy * dy <= r * r;
  }
  if (shape.type === 'brush' && shape.points && shape.points.length > 0) {
    const pts = shape.points;
    if (pts.length === 1) {
      const r = pts[0].r || 18;
      const dx = x - pts[0].x;
      const dy = y - pts[0].y;
      return dx * dx + dy * dy <= r * r;
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const r = Math.max(a.r || 18, b.r || 18);
      if (distPointToSegmentSq(x, y, a.x, a.y, b.x, b.y) <= r * r) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Evaluates collisionShapes in paint order starting from collisionDefaultBlocked
 * so later passable/blocked shapes override earlier ones identically in both modes.
 */
export function isPointBlocked(x: number, y: number, cal: GridCalibration): boolean {
  let blocked = Boolean(cal.collisionDefaultBlocked);
  const shapes = cal.collisionShapes;
  if (!shapes || shapes.length === 0) return blocked;
  for (const s of shapes) {
    if (isPointInCollisionShape(x, y, s)) {
      blocked = s.blocked;
    }
  }
  return blocked;
}

/**
 * Returns true if the move from (x1, y1) to (x2, y2) lands on an impassable zone
 * or crosses any wall segment.
 */
export function isMoveBlockedByMap(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cal: GridCalibration
): boolean {
  if (isPointBlocked(x2, y2, cal)) return true;

  const walls = cal.walls;
  if (walls && walls.length > 0) {
    for (const w of walls) {
      if (segmentsIntersect(x1, y1, x2, y2, w.x1, w.y1, w.x2, w.y2)) {
        return true;
      }
    }
  }

  return false;
}

export function isWallCrossed(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cal: GridCalibration
): boolean {
  const walls = cal.walls;
  if (!walls || walls.length === 0) return false;
  for (const w of walls) {
    if (segmentsIntersect(x1, y1, x2, y2, w.x1, w.y1, w.x2, w.y2)) {
      return true;
    }
  }
  return false;
}
