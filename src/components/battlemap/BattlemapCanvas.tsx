import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Combatant, GridCalibration, GroundItem } from '../../types/ose';
import { isMoveBlockedByMap } from '../../utils/mapCollision';

export interface CroppedSnippetView {
  dataUrl: string;
  cropOffsetX: number;
  cropOffsetY: number;
  cropWidth: number;
  cropHeight: number;
  naturalWidth: number;
  naturalHeight: number;
}

interface BattlemapCanvasProps {
  role: 'dm' | 'player';
  calibration: GridCalibration;
  combatants: Combatant[];
  groundItems?: GroundItem[];
  activeCombatantId?: string | null;
  selectedTargetId?: string | null;
  livePlayerTargetId?: string | null;
  ownPeerId?: string | null;
  lockPlayerTokens?: boolean;
  canActNow?: boolean;
  canMove?: boolean;
  moveModeActive?: boolean;
  spawnBandActive?: boolean;
  snippet?: CroppedSnippetView | null;
  dmMapView?: 'marked' | 'clean';
  onSelectToken?: (combatantId: string) => void;
  onMoveToken?: (combatantId: string, newX: number, newY: number) => void;
  onMoveTokensBatch?: (moves: { id: string; x: number; y: number }[]) => void;
  onPickupGroundItem?: (itemId: string) => void;
}

const COMBATANT_PALETTE = [
  '#2563eb', // azul real
  '#ea580c', // naranja vivo
  '#9333ea', // púrpura
  '#0891b2', // cian
  '#db2777', // magenta
  '#65a30d', // lima
  '#d97706', // ámbar
  '#4f46e5', // índigo
  '#dc2626', // rojo carmesí
  '#0d9488', // verde azulado
  '#c026d3', // fucsia
  '#0284c7', // azul cielo
  '#b45309', // bronce
  '#7c3aed', // violeta
  '#be123c', // frambuesa
  '#15803d', // esmeralda
];

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 12;

export const BattlemapCanvas: React.FC<BattlemapCanvasProps> = ({
  role,
  calibration,
  combatants,
  groundItems = [],
  activeCombatantId,
  selectedTargetId,
  livePlayerTargetId,
  ownPeerId,
  lockPlayerTokens = false,
  canActNow = false,
  canMove = false,
  moveModeActive = false,
  spawnBandActive = false,
  snippet = null,
  dmMapView = 'marked',
  onSelectToken,
  onMoveToken,
  onMoveTokensBatch,
  onPickupGroundItem,
}) => {
  const effectiveMapSrc =
    snippet?.dataUrl ||
    (role === 'player'
      ? calibration.playerUrl || calibration.url
      : dmMapView === 'clean' && calibration.playerUrl
        ? calibration.playerUrl
        : calibration.url);
  const hasMap = Boolean(effectiveMapSrc);
  const boardW = snippet ? snippet.cropWidth : (calibration.naturalWidth || 800);
  const boardH = snippet ? snippet.cropHeight : (calibration.naturalHeight || 520);
  const offsetX = snippet ? snippet.cropOffsetX : 0;
  const offsetY = snippet ? snippet.cropOffsetY : 0;

  const cw = Math.max(12, calibration.cellWidthPx || 40);
  const ch = Math.max(12, calibration.lockAspect ? cw : (calibration.cellHeightPx || cw));
  const originX = calibration.originOffsetX || 0;
  const originY = calibration.originOffsetY || 0;

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);

  const [fitSize, setFitSize] = useState<{ w: number; h: number }>({ w: boardW, h: boardH });
  const [viewZoom, setViewZoom] = useState<number>(1);
  const [viewPan, setViewPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const viewZoomRef = useRef<number>(1);
  const viewPanRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const fitSizeRef = useRef<{ w: number; h: number }>({ w: boardW, h: boardH });

  const [expanded, setExpanded] = useState(false);
  const [rulerMode, setRulerMode] = useState(false);
  const [rulerLine, setRulerLine] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [boxSelectMode, setBoxSelectMode] = useState(false);
  const [boxSelectionRect, setBoxSelectionRect] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const boxDragStartRef = useRef<{ wx: number; wy: number } | null>(null);
  const boxSelectionRectRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [selectedTokenIds, setSelectedTokenIds] = useState<Set<string>>(new Set());

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const dragPosRef = useRef<{ x: number; y: number } | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const [dragPreview, setDragPreview] = useState<{ id: string; x: number; y: number; dx: number; dy: number } | null>(null);

  // Unified multi-touch & single-pointer pan/pinch tracking
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{
    startDist: number;
    startZoom: number;
    contentX: number;
    contentY: number;
  } | null>(null);
  const panRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    moved: boolean;
  } | null>(null);
  const pendingCellMoveRef = useRef<{ moverId: string; x: number; y: number } | null>(null);
  const lastTapRef = useRef<number>(0);

  useEffect(() => {
    viewZoomRef.current = viewZoom;
  }, [viewZoom]);
  useEffect(() => {
    viewPanRef.current = viewPan;
  }, [viewPan]);
  useEffect(() => {
    fitSizeRef.current = fitSize;
  }, [fitSize]);

  const clampZoom = (z: number) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));

  const clampPan = (px: number, py: number, z: number) => {
    const vp = viewportRef.current;
    if (!vp) return { x: px, y: py };
    const vw = vp.clientWidth || 320;
    const vh = vp.clientHeight || 260;
    const sw = fitSizeRef.current.w * z;
    const sh = fitSizeRef.current.h * z;
    const padX = Math.max(32, Math.min(vw * 0.15, 72));
    const padY = Math.max(32, Math.min(vh * 0.15, 72));
    const maxX = Math.max(0, (sw - vw) / 2) + padX;
    const maxY = Math.max(0, (sh - vh) / 2) + padY;
    return {
      x: Math.max(-maxX, Math.min(maxX, px)),
      y: Math.max(-maxY, Math.min(maxY, py)),
    };
  };

  const resetView = () => {
    viewZoomRef.current = 1;
    viewPanRef.current = { x: 0, y: 0 };
    setViewZoom(1);
    setViewPan({ x: 0, y: 0 });
  };

  const zoomAtPoint = (nextZoomRaw: number, clientX?: number, clientY?: number) => {
    const vp = viewportRef.current;
    const nextZ = clampZoom(nextZoomRaw);
    const prevZ = viewZoomRef.current;
    const prevP = viewPanRef.current;
    if (!vp || Math.abs(nextZ - prevZ) < 0.001) {
      viewZoomRef.current = nextZ;
      setViewZoom(nextZ);
      return;
    }
    const rect = vp.getBoundingClientRect();
    const cx = clientX !== undefined ? clientX - rect.left - rect.width / 2 : 0;
    const cy = clientY !== undefined ? clientY - rect.top - rect.height / 2 : 0;
    const contentX = (cx - prevP.x) / prevZ;
    const contentY = (cy - prevP.y) / prevZ;
    const nextPan = clampPan(cx - contentX * nextZ, cy - contentY * nextZ, nextZ);
    viewZoomRef.current = nextZ;
    viewPanRef.current = nextPan;
    setViewZoom(nextZ);
    setViewPan(nextPan);
  };

  // Compute crisp fit-to-viewport base dimensions whenever map size or viewport changes
  useEffect(() => {
    const computeFit = () => {
      const vp = viewportRef.current;
      const vw = vp?.clientWidth || 360;
      const vh = vp?.clientHeight || (role === 'dm' ? 380 : 270);
      const scale = Math.min(vw / Math.max(1, boardW), vh / Math.max(1, boardH));
      const next = { w: Math.max(100, Math.round(boardW * scale)), h: Math.max(80, Math.round(boardH * scale)) };
      fitSizeRef.current = next;
      setFitSize(next);
      setViewPan((prev) => clampPan(prev.x, prev.y, viewZoomRef.current));
    };
    computeFit();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && viewportRef.current) {
      ro = new ResizeObserver(() => computeFit());
      ro.observe(viewportRef.current);
    }
    window.addEventListener('resize', computeFit);
    window.addEventListener('orientationchange', computeFit);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', computeFit);
      window.removeEventListener('orientationchange', computeFit);
    };
  }, [boardW, boardH, role, expanded]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  // Reset zoom cleanly whenever a new map or cropped snippet arrives
  useEffect(() => {
    resetView();
  }, [snippet?.dataUrl, calibration.url]);

  // Desktop mouse wheel zoom (non-passive so page doesn't scroll while zooming map)
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      zoomAtPoint(viewZoomRef.current * factor, e.clientX, e.clientY);
    };
    vp.addEventListener('wheel', onWheel, { passive: false });
    return () => vp.removeEventListener('wheel', onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Grid line positions inside current viewport (world coordinates -> local board coordinates)
  const verticalLines = useMemo(() => {
    const lines: number[] = [];
    const startCol = Math.floor((offsetX - originX) / cw);
    const endCol = Math.ceil((offsetX + boardW - originX) / cw);
    for (let col = startCol; col <= endCol; col++) {
      const localX = originX + col * cw - offsetX;
      if (localX >= 0 && localX <= boardW) lines.push(localX);
    }
    return lines;
  }, [offsetX, originX, cw, boardW]);

  const horizontalLines = useMemo(() => {
    const lines: number[] = [];
    const startRow = Math.floor((offsetY - originY) / ch);
    const endRow = Math.ceil((offsetY + boardH - originY) / ch);
    for (let row = startRow; row <= endRow; row++) {
      const localY = originY + row * ch - offsetY;
      if (localY >= 0 && localY <= boardH) lines.push(localY);
    }
    return lines;
  }, [offsetY, originY, ch, boardH]);

  const mover = useMemo(() => {
    if (role === 'player' && ownPeerId) {
      if (!canMove) return null;
      return combatants.find((c) => c.peerId === ownPeerId && !c.isDead && c.hp > 0) || null;
    }
    if (role === 'dm' && activeCombatantId) {
      return combatants.find((c) => c.id === activeCombatantId && !c.isDead && c.hp > 0) || null;
    }
    return null;
  }, [canMove, role, ownPeerId, combatants, activeCombatantId]);

  const reachableCells = useMemo(() => {
    if (!mover) return [];
    const allowedMov = Math.max(0, (mover.movementRemaining || 0) + (mover.movementSpentThisRound || 0));
    if (allowedMov <= 0) return [];
    const maxCells = Math.floor(allowedMov / (calibration.scaleFeet || 10));
    if (maxCells <= 0) return [];

    const anchorX = typeof mover.roundStartX === 'number' ? mover.roundStartX : mover.x;
    const anchorY = typeof mover.roundStartY === 'number' ? mover.roundStartY : mover.y;
    const startCol = Math.floor((anchorX - originX) / cw);
    const startRow = Math.floor((anchorY - originY) / ch);
    const curCol = Math.floor((mover.x - originX) / cw);
    const curRow = Math.floor((mover.y - originY) / ch);
    const occupied = new Set(
      combatants
        .filter((o) => o.id !== mover.id && !o.isDead && o.hp > 0)
        .map((o) => `${Math.floor((o.x - originX) / cw)},${Math.floor((o.y - originY) / ch)}`)
    );
    const cells: {
      col: number;
      row: number;
      localX: number;
      localY: number;
      worldCenterX: number;
      worldCenterY: number;
      isStartCell: boolean;
    }[] = [];

    for (let dc = -maxCells; dc <= maxCells; dc++) {
      for (let dr = -maxCells; dr <= maxCells; dr++) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) > maxCells) continue;
        const col = startCol + dc;
        const row = startRow + dr;
        if (col === curCol && row === curRow) continue;
        if (occupied.has(`${col},${row}`)) continue;
        const worldCenterX = originX + (col + 0.5) * cw;
        const worldCenterY = originY + (row + 0.5) * ch;
        if (isMoveBlockedByMap(mover.x, mover.y, worldCenterX, worldCenterY, calibration)) continue;
        const localX = worldCenterX - cw * 0.5 - offsetX;
        const localY = worldCenterY - ch * 0.5 - offsetY;
        if (localX + cw < 0 || localY + ch < 0 || localX > boardW || localY > boardH) continue;
        cells.push({
          col,
          row,
          localX,
          localY,
          worldCenterX,
          worldCenterY,
          isStartCell: dc === 0 && dr === 0,
        });
      }
    }
    return cells;
  }, [mover, combatants, calibration, originX, originY, cw, ch, offsetX, offsetY, boardW, boardH]);

  const toWorldCoords = (clientX: number, clientY: number) => {
    const el = boardRef.current;
    if (!el) return { wx: 0, wy: 0 };
    const rect = el.getBoundingClientRect();
    const localX = ((clientX - rect.left) / Math.max(1, rect.width)) * boardW;
    const localY = ((clientY - rect.top) / Math.max(1, rect.height)) * boardH;
    return {
      wx: localX + offsetX,
      wy: localY + offsetY,
    };
  };

  const snapWorld = (wx: number, wy: number) => {
    if (!calibration.snapToGrid) {
      return { x: Math.round(wx), y: Math.round(wy) };
    }
    const col = Math.floor((wx - originX) / cw);
    const row = Math.floor((wy - originY) / ch);
    return {
      x: Math.round(originX + (col + 0.5) * cw),
      y: Math.round(originY + (row + 0.5) * ch),
    };
  };

  const beginPinchIfTwo = () => {
    const pts = Array.from(pointersRef.current.values());
    if (pts.length !== 2 || !viewportRef.current) return;
    panRef.current = null;
    pendingCellMoveRef.current = null;
    setDraggingId(null);
    setDragPreview(null);
    dragPosRef.current = null;
    if (rulerMode) setRulerLine(null);

    const [a, b] = pts;
    const dist = Math.max(12, Math.hypot(b.x - a.x, b.y - a.y));
    const rect = viewportRef.current.getBoundingClientRect();
    const midX = (a.x + b.x) / 2 - rect.left - rect.width / 2;
    const midY = (a.y + b.y) / 2 - rect.top - rect.height / 2;
    const startZoom = viewZoomRef.current;
    const startPan = viewPanRef.current;
    pinchRef.current = {
      startDist: dist,
      startZoom,
      contentX: (midX - startPan.x) / startZoom,
      contentY: (midY - startPan.y) / startZoom,
    };
  };

  const handleViewportPointerDownCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      beginPinchIfTwo();
    }
  };

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;

    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (pointersRef.current.size === 2) {
      beginPinchIfTwo();
      return;
    }
    if (pointersRef.current.size > 2) return;

    if (boxSelectMode && role === 'dm') {
      const { wx, wy } = toWorldCoords(e.clientX, e.clientY);
      boxDragStartRef.current = { wx, wy };
      const initRect = { x1: wx, y1: wy, x2: wx, y2: wy };
      boxSelectionRectRef.current = initRect;
      setBoxSelectionRect(initRect);
      return;
    }

    if (rulerMode) {
      const { wx, wy } = toWorldCoords(e.clientX, e.clientY);
      setRulerLine({ x1: wx, y1: wy, x2: wx, y2: wy });
      return;
    }

    // Default single-finger drag on map background = pan!
    if (!pendingCellMoveRef.current) {
      const now = Date.now();
      if (now - lastTapRef.current < 280) {
        resetView();
        lastTapRef.current = 0;
        return;
      }
      lastTapRef.current = now;
    }

    panRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: viewPanRef.current.x,
      origPanY: viewPanRef.current.y,
      moved: false,
    };
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Two-finger pinch-to-zoom & simultaneous pan
    if (pointersRef.current.size >= 2 && pinchRef.current && viewportRef.current) {
      const [a, b] = Array.from(pointersRef.current.values());
      const dist = Math.max(12, Math.hypot(b.x - a.x, b.y - a.y));
      const rect = viewportRef.current.getBoundingClientRect();
      const midX = (a.x + b.x) / 2 - rect.left - rect.width / 2;
      const midY = (a.y + b.y) / 2 - rect.top - rect.height / 2;
      const nextZ = clampZoom(pinchRef.current.startZoom * (dist / pinchRef.current.startDist));
      const nextPan = clampPan(
        midX - pinchRef.current.contentX * nextZ,
        midY - pinchRef.current.contentY * nextZ,
        nextZ
      );
      viewZoomRef.current = nextZ;
      viewPanRef.current = nextPan;
      setViewZoom(nextZ);
      setViewPan(nextPan);
      return;
    }

    if (boxSelectMode && boxDragStartRef.current) {
      const { wx, wy } = toWorldCoords(e.clientX, e.clientY);
      const start = boxDragStartRef.current;
      const nextRect = {
        x1: Math.min(start.wx, wx),
        y1: Math.min(start.wy, wy),
        x2: Math.max(start.wx, wx),
        y2: Math.max(start.wy, wy),
      };
      boxSelectionRectRef.current = nextRect;
      setBoxSelectionRect(nextRect);
      return;
    }

    if (rulerMode && rulerLine) {
      const { wx, wy } = toWorldCoords(e.clientX, e.clientY);
      setRulerLine((prev) => (prev ? { ...prev, x2: wx, y2: wy } : null));
      return;
    }

    if (draggingId) {
      const { wx, wy } = toWorldCoords(e.clientX, e.clientY);
      const clampedX = Math.max(offsetX + cw * 0.25, Math.min(offsetX + boardW - cw * 0.25, wx));
      const clampedY = Math.max(offsetY + ch * 0.25, Math.min(offsetY + boardH - ch * 0.25, wy));
      dragPosRef.current = { x: clampedX, y: clampedY };
      const orig = dragStartRef.current || { x: clampedX, y: clampedY };
      setDragPreview({ id: draggingId, x: clampedX, y: clampedY, dx: clampedX - orig.x, dy: clampedY - orig.y });
      return;
    }

    if (panRef.current && panRef.current.pointerId === e.pointerId) {
      const dx = e.clientX - panRef.current.startX;
      const dy = e.clientY - panRef.current.startY;
      if (Math.hypot(dx, dy) > 6) {
        panRef.current.moved = true;
        pendingCellMoveRef.current = null;
      }
      const nextPan = clampPan(panRef.current.origPanX + dx, panRef.current.origPanY + dy, viewZoomRef.current);
      viewPanRef.current = nextPan;
      setViewPan(nextPan);
    }
  };

  const handleViewportPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const wasPinching = pinchRef.current !== null;
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }

    if (boxSelectMode && boxDragStartRef.current) {
      const rect = boxSelectionRectRef.current;
      boxDragStartRef.current = null;
      boxSelectionRectRef.current = null;
      setBoxSelectionRect(null);
      if (rect && (Math.abs(rect.x2 - rect.x1) > 6 || Math.abs(rect.y2 - rect.y1) > 6)) {
        const matched = new Set<string>();
        const tokenPad = tokenSize * 0.4;
        combatants.forEach((c) => {
          if (
            c.x + tokenPad >= rect.x1 &&
            c.x - tokenPad <= rect.x2 &&
            c.y + tokenPad >= rect.y1 &&
            c.y - tokenPad <= rect.y2
          ) {
            matched.add(c.id);
          }
        });
        setSelectedTokenIds(matched);
      }
      setBoxSelectMode(false);
      return;
    }

    if (draggingId && dragPosRef.current && (onMoveToken || onMoveTokensBatch)) {
      const snapped = snapWorld(dragPosRef.current.x, dragPosRef.current.y);
      const origTok = combatants.find((c) => c.id === draggingId);
      if (origTok && selectedTokenIds.has(draggingId) && selectedTokenIds.size > 1) {
        const dx = snapped.x - origTok.x;
        const dy = snapped.y - origTok.y;
        const moves: { id: string; x: number; y: number }[] = [];
        selectedTokenIds.forEach((id) => {
          const t = combatants.find((c) => c.id === id);
          if (t) {
            const clampedX = Math.max(offsetX + cw * 0.25, Math.min(offsetX + boardW - cw * 0.25, t.x + dx));
            const clampedY = Math.max(offsetY + ch * 0.25, Math.min(offsetY + boardH - ch * 0.25, t.y + dy));
            const nextPos = snapWorld(clampedX, clampedY);
            moves.push({ id, x: nextPos.x, y: nextPos.y });
          }
        });
        if (moves.length > 0) {
          if (onMoveTokensBatch) {
            onMoveTokensBatch(moves);
          } else if (onMoveToken) {
            moves.forEach((m) => onMoveToken(m.id, m.x, m.y));
          }
        }
      } else if (onMoveToken) {
        onMoveToken(draggingId, snapped.x, snapped.y);
      }
      setDraggingId(null);
      dragPosRef.current = null;
      dragStartRef.current = null;
      setDragPreview(null);
      return;
    }

    if (panRef.current && panRef.current.pointerId === e.pointerId) {
      const wasTap = !panRef.current.moved && !wasPinching;
      panRef.current = null;
      if (wasTap && pendingCellMoveRef.current && onMoveToken) {
        const mv = pendingCellMoveRef.current;
        pendingCellMoveRef.current = null;
        onMoveToken(mv.moverId, mv.x, mv.y);
        return;
      }
      pendingCellMoveRef.current = null;
    }
  };

  const rulerStats = useMemo(() => {
    if (!rulerLine) return null;
    const dxCells = Math.abs(rulerLine.x2 - rulerLine.x1) / cw;
    const dyCells = Math.abs(rulerLine.y2 - rulerLine.y1) / ch;
    const cells = Math.max(dxCells, dyCells);
    const feet = Math.round(cells * (calibration.scaleFeet || 10));
    return {
      cells: cells.toFixed(1),
      feet,
      midLocalX: (rulerLine.x1 + rulerLine.x2) / 2 - offsetX,
      midLocalY: (rulerLine.y1 + rulerLine.y2) / 2 - offsetY,
    };
  }, [rulerLine, cw, ch, calibration.scaleFeet, offsetX, offsetY]);

  const tokenSize = Math.max(18, Math.round(Math.min(cw, ch) * 0.8));
  const tokenFontPx = Math.max(9, Math.round(tokenSize * 0.34));
  const badgeFontPx = Math.max(9, Math.round(tokenSize * 0.27));
  const badgeTopPx = -Math.max(12, Math.round(tokenSize * 0.36));
  const baseScale = fitSize.w / Math.max(1, boardW);
  const effectiveScale = baseScale * viewZoom;
  const gridStrokeW = Math.max(0.5, 1.0 / Math.max(0.15, effectiveScale));

  return (
    <div
      style={
        expanded
          ? {
              position: 'fixed',
              inset: 0,
              zIndex: 9500,
              background: '#111',
              display: 'flex',
              flexDirection: 'column',
              width: '100vw',
              height: '100dvh',
            }
          : { position: 'relative', width: '100%' }
      }
    >
      {/* Slim minimal top control strip */}
      <div className="battlemap-topbar">
        <span className="battlemap-info">
          {hasMap ? `${calibration.gridColumns}×${calibration.gridRows}` : 'SIN MAPA'} · {calibration.scaleFeet}'
        </span>
        <div className="flex align-center gap-4">
          {role === 'dm' && (
            <button
              type="button"
              className={`canvas-btn ${boxSelectMode ? 'active' : ''}`}
              style={{
                padding: '2px 8px',
                fontSize: '0.72rem',
                background: boxSelectMode ? '#0284c7' : selectedTokenIds.size > 0 ? '#0369a1' : undefined,
                color: boxSelectMode || selectedTokenIds.size > 0 ? '#fff' : undefined,
                borderColor: boxSelectMode || selectedTokenIds.size > 0 ? '#38bdf8' : undefined,
              }}
              onClick={() => {
                setRulerMode(false);
                setRulerLine(null);
                setBoxSelectMode((v) => !v);
                if (boxSelectMode) {
                  boxDragStartRef.current = null;
                  boxSelectionRectRef.current = null;
                  setBoxSelectionRect(null);
                }
              }}
              title="Pincha y arrastra un recuadro para seleccionar varios tokens (PJ y enemigos) y moverlos juntos"
            >
              {boxSelectMode
                ? 'Arrastra recuadro...'
                : selectedTokenIds.size > 0
                  ? `Grupo (${selectedTokenIds.size})`
                  : 'Seleccionar Grupo'}
            </button>
          )}
          <button
            type="button"
            className={`canvas-btn ${rulerMode ? 'active' : ''}`}
            style={{ padding: '2px 7px', fontSize: '0.72rem' }}
            onClick={() => {
              setRulerMode((v) => !v);
              setRulerLine(null);
            }}
          >
            {rulerMode ? 'Regla ON' : 'Regla'}
          </button>
          <button
            type="button"
            className="canvas-btn"
            style={{ padding: '2px 7px', fontSize: '0.72rem' }}
            onClick={() => zoomAtPoint(viewZoomRef.current / 1.3)}
            aria-label="Alejar mapa"
          >
            −
          </button>
          <span style={{ fontSize: '0.72rem', minWidth: '34px', textAlign: 'center' }}>
            {Math.round(viewZoom * 100)}%
          </span>
          <button
            type="button"
            className="canvas-btn"
            style={{ padding: '2px 7px', fontSize: '0.72rem' }}
            onClick={() => zoomAtPoint(viewZoomRef.current * 1.3)}
            aria-label="Acercar mapa"
          >
            +
          </button>
          <button
            type="button"
            className="canvas-btn"
            style={{ padding: '2px 7px', fontSize: '0.72rem' }}
            onClick={resetView}
          >
            Ajustar
          </button>
          <button
            type="button"
            className={`canvas-btn ${expanded ? 'active' : ''}`}
            style={{ padding: '2px 7px', fontSize: '0.72rem' }}
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? 'Reducir' : 'Ampliar'}
          </button>
        </div>
      </div>

      {/* Smooth pan & pinch-zoom viewport (works with 1 finger pan + 2 finger pinch!) */}
      <div
        ref={viewportRef}
        className="battlemap-viewport"
        style={{
          height: expanded ? 'auto' : role === 'dm' ? '380px' : '275px',
          flex: expanded ? 1 : undefined,
          minHeight: expanded ? 0 : undefined,
          background: hasMap ? '#1d1d1d' : '#f4f4f4',
          cursor: boxSelectMode || rulerMode ? 'crosshair' : 'grab',
          touchAction: boxSelectMode || rulerMode ? 'none' : undefined,
        }}
        onPointerDownCapture={handleViewportPointerDownCapture}
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerUp}
        onPointerCancel={handleViewportPointerUp}
        onLostPointerCapture={handleViewportPointerUp}
      >
        <div
          ref={boardRef}
          id={role === 'dm' ? 'grid-board' : 'tactical-grid-board'}
          className="grid-board"
          style={{
            width: `${fitSize.w}px`,
            height: `${fitSize.h}px`,
            transform: `translate(${viewPan.x}px, ${viewPan.y}px) scale(${viewZoom})`,
            transformOrigin: 'center center',
            position: 'relative',
            flexShrink: 0,
            backgroundColor: hasMap ? '#1c1c1c' : '#f5f5f5',
            willChange: 'transform',
          }}
        >
          {/* Inner world-coordinate layer scaled to fitSize */}
          <div
            style={{
              width: `${boardW}px`,
              height: `${boardH}px`,
              transform: `scale(${baseScale})`,
              transformOrigin: '0 0',
              position: 'relative',
            }}
          >
            {/* Background Map or Cropped Snippet (Players always see clean playerUrl when provided) */}
            {hasMap && (
              <img
                src={effectiveMapSrc}
                alt="Mapa táctico"
                draggable={false}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: `${boardW}px`,
                  height: `${boardH}px`,
                  pointerEvents: 'none',
                  userSelect: 'none',
                }}
              />
            )}

            {/* SVG Aligned Grid Overlay */}
            {(calibration.showGrid || !hasMap) && (
              <svg
                width={boardW}
                height={boardH}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  pointerEvents: 'none',
                  opacity: hasMap ? (calibration.gridOpacity ?? 0.35) : 0.45,
                }}
              >
                {verticalLines.map((x, idx) => (
                  <line
                    key={`v-${idx}`}
                    x1={x}
                    y1={0}
                    x2={x}
                    y2={boardH}
                    stroke={hasMap ? (calibration.gridColor || '#00ff88') : '#999999'}
                    strokeWidth={gridStrokeW}
                  />
                ))}
                {horizontalLines.map((y, idx) => (
                  <line
                    key={`h-${idx}`}
                    x1={0}
                    y1={y}
                    x2={boardW}
                    y2={y}
                    stroke={hasMap ? (calibration.gridColor || '#00ff88') : '#999999'}
                    strokeWidth={gridStrokeW}
                  />
                ))}
              </svg>
            )}

            {/* Spawn threshold band overlay */}
            {spawnBandActive && (
              <div
                className="spawn-band-overlay"
                style={{
                  left: 0,
                  top: 0,
                  width: `${Math.min(boardW, cw * 3)}px`,
                  height: `${boardH}px`,
                }}
              >
                <span className="spawn-band-label">FRANJA DE UMBRAL</span>
              </div>
            )}

            {/* Reachable Movement Cells (only moves on clean tap, not during pan!) */}
            {reachableCells.map((cell) => (
              <div
                key={`rc-${cell.col}-${cell.row}`}
                className={role === 'player' ? 'tactical-cell-reachable' : 'move-range-cell'}
                style={{
                  left: `${cell.localX}px`,
                  top: `${cell.localY}px`,
                  width: `${cw}px`,
                  height: `${ch}px`,
                  ...(cell.isStartCell
                    ? {
                        background: 'rgba(255, 193, 7, 0.25)',
                        border: '2px dashed #d39e00',
                      }
                    : {}),
                }}
                onPointerDown={() => {
                  if (mover && !rulerMode) {
                    pendingCellMoveRef.current = {
                      moverId: mover.id,
                      x: Math.round(cell.worldCenterX),
                      y: Math.round(cell.worldCenterY),
                    };
                  }
                }}
              />
            ))}

            {/* Ground Items */}
            {groundItems.map((item) => {
              const lx = item.x - offsetX - 14;
              const ly = item.y - offsetY - 14;
              if (lx < -30 || ly < -30 || lx > boardW + 30 || ly > boardH + 30) return null;
              return (
                <button
                  key={item.id}
                  type="button"
                  className="ground-item-marker"
                  title={`${item.name} (${item.charName})`}
                  style={{ left: `${lx}px`, top: `${ly}px` }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onPickupGroundItem?.(item.id);
                  }}
                >
                  ◆
                </button>
              );
            })}

            {/* Precomputed distinct per-combatant colors & ordered concentric target rings */}
            {(() => {
              const combatantColorMap = new Map<string, string>();
              combatants.forEach((c, idx) => {
                combatantColorMap.set(c.id, COMBATANT_PALETTE[idx % COMBATANT_PALETTE.length]);
              });

              const targetRingsById = new Map<string, { attackerId: string; attackerName: string; color: string; orderTs: number }[]>();
              combatants.forEach((attacker, idx) => {
                if (attacker.isDead || attacker.hp <= 0) return;
                let tId = attacker.plannedAction?.targetId || null;
                let orderTs = attacker.plannedAction?.targetLockedAt ?? 1000000 + idx;
                if (!tId && role === 'player' && ownPeerId && attacker.peerId === ownPeerId && livePlayerTargetId) {
                  tId = livePlayerTargetId;
                  orderTs = Number.MAX_SAFE_INTEGER;
                }
                if (!tId || tId === attacker.id) return;
                const color = combatantColorMap.get(attacker.id) || COMBATANT_PALETTE[0];
                const arr = targetRingsById.get(tId) || [];
                arr.push({ attackerId: attacker.id, attackerName: attacker.name, color, orderTs });
                targetRingsById.set(tId, arr);
              });
              targetRingsById.forEach((arr) => arr.sort((a, b) => a.orderTs - b.orderTs));

              return combatants.map((c) => {
                if (role === 'player' && !c.isRevealed && !c.isPc) return null;
                const isGroupSelected = role === 'dm' && selectedTokenIds.has(c.id);
                const isGroupDragging = Boolean(
                  dragPreview &&
                    (dragPreview.id === c.id || (isGroupSelected && selectedTokenIds.has(dragPreview.id) && selectedTokenIds.size > 1))
                );
                const wx = isGroupDragging && dragPreview
                  ? (dragPreview.id === c.id ? dragPreview.x : c.x + dragPreview.dx)
                  : c.x;
                const wy = isGroupDragging && dragPreview
                  ? (dragPreview.id === c.id ? dragPreview.y : c.y + dragPreview.dy)
                  : c.y;
                const lx = wx - offsetX - tokenSize / 2;
                const ly = wy - offsetY - tokenSize / 2;

                const isSelf = role === 'player' && ownPeerId && c.peerId === ownPeerId;
                const isActive = c.id === activeCombatantId;
                const isTarget = c.id === selectedTargetId;
                const isFallen = c.isDead || c.hp <= 0 || Boolean(c.isAtDeathsDoor);
                const canDragThis =
                  !rulerMode &&
                  !boxSelectMode &&
                  ((role === 'dm' && (!c.isPc || !lockPlayerTokens || isGroupSelected)) ||
                    (role === 'player' && isSelf && canActNow && canMove && !isFallen));

                const myColor = combatantColorMap.get(c.id) || COMBATANT_PALETTE[0];
                const incomingRings = targetRingsById.get(c.id) || [];
                const showHpBadge = role === 'dm' || c.isPc || c.isNpcAlly;
                const safeMaxHp = Math.max(1, c.maxHp || 1);
                const hpPct = isFallen ? 0 : Math.max(0, c.hp) / safeMaxHp;
                const hpBg = isFallen ? '#7f1d1d' : hpPct >= 0.67 ? '#1b5e20' : hpPct >= 0.34 ? '#eab308' : '#b71c1c';
                const hpFg = !isFallen && hpPct >= 0.34 && hpPct < 0.67 ? '#111111' : '#ffffff';
                const hpBadgeText = c.isPc && isFallen ? 'MUERTO' : `${c.hp}/${c.maxHp}`;

                const cls =
                  role === 'player'
                    ? `tactical-token ${isSelf ? 'token-self' : c.isPc || c.isNpcAlly ? 'token-ally' : 'token-enemy'} ${isFallen ? 'token-dead' : ''} ${isTarget && incomingRings.length === 0 ? 'token-target' : ''}`
                    : `token ${c.isPc || c.isNpcAlly ? 'token-pc' : 'token-npc'} ${isFallen ? 'token-dead' : ''} ${isActive ? 'token-active' : ''} ${isTarget && incomingRings.length === 0 ? 'token-target' : ''}`;

                return (
                  <div
                    key={c.id}
                    style={{
                      position: 'absolute',
                      left: `${lx}px`,
                      top: `${ly}px`,
                      width: `${tokenSize}px`,
                      height: `${tokenSize}px`,
                      overflow: 'visible',
                      zIndex: isGroupDragging ? 45 : isActive ? 35 : isSelf ? 32 : isFallen ? 10 : isGroupSelected ? 30 : incomingRings.length > 0 ? 28 : 22,
                    }}
                  >
                    {/* Group selection halo ring */}
                    {isGroupSelected && (
                      <div
                        style={{
                          position: 'absolute',
                          left: '-6px',
                          top: '-6px',
                          right: '-6px',
                          bottom: '-6px',
                          borderRadius: '50%',
                          border: '3px dashed #38bdf8',
                          boxShadow: '0 0 0 1px rgba(0,0,0,0.85), 0 0 12px rgba(56,189,248,0.85)',
                          pointerEvents: 'none',
                          zIndex: 8,
                        }}
                      />
                    )}

                    {/* Concentric target rings ordered from smallest (1st locker) outward */}
                    {incomingRings.map((ring, rIdx) => {
                      const outset = 4 + rIdx * 4;
                      return (
                        <div
                          key={`${ring.attackerId}-${rIdx}`}
                          title={`Objetivo de ${ring.attackerName}`}
                          style={{
                            position: 'absolute',
                            left: `-${outset}px`,
                            top: `-${outset}px`,
                            right: `-${outset}px`,
                            bottom: `-${outset}px`,
                            borderRadius: '50%',
                            border: `2.5px solid ${ring.color}`,
                            boxShadow: '0 0 0 1px rgba(0, 0, 0, 0.55)',
                            pointerEvents: 'none',
                            zIndex: 5 - Math.min(4, rIdx),
                          }}
                        />
                      );
                    })}

                    {/* HP badge (1/4, 3/4, 7/7 or MUERTO) colored >=67% green, 34-66% yellow, <=33% red */}
                    {showHpBadge && (
                      <div
                        style={{
                          position: 'absolute',
                          top: `${badgeTopPx}px`,
                          left: '50%',
                          transform: 'translateX(-50%)',
                          background: hpBg,
                          color: hpFg,
                          border: '1px solid #000',
                          borderRadius: '3px',
                          padding: '0 4px',
                          fontSize: `${badgeFontPx}px`,
                          lineHeight: `${Math.round(badgeFontPx * 1.3)}px`,
                          fontWeight: 700,
                          fontFamily: 'var(--font-heading)',
                          whiteSpace: 'nowrap',
                          pointerEvents: 'none',
                          boxShadow: '0 1px 2px rgba(0,0,0,0.65)',
                          zIndex: 50,
                        }}
                      >
                        {hpBadgeText}
                      </div>
                    )}

                    {/* Inner circular token with distinct combatant border color */}
                    <div
                      className={cls}
                      title={`${c.name}${isFallen ? (c.isPc ? ' (Muerto)' : ' (Abatido)') : ` · ${c.hp}/${c.maxHp} PG`}${
                        incomingRings.length > 0 ? ` · Fijado por: ${incomingRings.map((r) => r.attackerName).join(', ')}` : ''
                      }`}
                      style={{
                        position: 'relative',
                        left: 0,
                        top: 0,
                        width: '100%',
                        height: '100%',
                        fontSize: `${tokenFontPx}px`,
                        cursor: canDragThis ? 'grab' : boxSelectMode ? 'crosshair' : 'pointer',
                        overflow: 'hidden',
                        borderRadius: '50%',
                        border: isFallen ? '2px dashed #777' : `2.5px solid ${myColor}`,
                        opacity: isFallen ? 0.38 : 1,
                        filter: isFallen ? 'grayscale(100%)' : 'none',
                        ...(c.portraitUrl ? { background: '#fff' } : {}),
                      }}
                      onPointerDown={(e) => {
                        if (boxSelectMode || rulerMode || pointersRef.current.size >= 2) return;
                        e.stopPropagation();
                        if (!isGroupSelected) {
                          onSelectToken?.(c.id);
                        }
                        if (canDragThis && (onMoveToken || onMoveTokensBatch)) {
                          try {
                            e.currentTarget.setPointerCapture(e.pointerId);
                          } catch {
                            // ignore
                          }
                          setDraggingId(c.id);
                          dragPosRef.current = { x: c.x, y: c.y };
                          dragStartRef.current = { x: c.x, y: c.y };
                        }
                      }}
                      onPointerMove={(e) => {
                        if (!draggingId && !pinchRef.current) return;
                        e.stopPropagation();
                        handleViewportPointerMove(e as unknown as React.PointerEvent<HTMLDivElement>);
                      }}
                      onPointerUp={(e) => {
                        if (!draggingId && !pointersRef.current.has(e.pointerId)) return;
                        e.stopPropagation();
                        handleViewportPointerUp(e as unknown as React.PointerEvent<HTMLDivElement>);
                      }}
                      onPointerCancel={(e) => {
                        if (!draggingId && !pointersRef.current.has(e.pointerId)) return;
                        e.stopPropagation();
                        handleViewportPointerUp(e as unknown as React.PointerEvent<HTMLDivElement>);
                      }}
                    >
                      {c.portraitUrl ? (
                        <>
                          <img
                            src={c.portraitUrl}
                            alt={c.name}
                            draggable={false}
                            style={{
                              width: '100%',
                              height: '100%',
                              objectFit: 'cover',
                              objectPosition: 'center center',
                              borderRadius: '50%',
                              display: 'block',
                              pointerEvents: 'none',
                              filter: isFallen && !c.isPc ? 'grayscale(1) brightness(0.45)' : 'none',
                            }}
                          />
                          {isFallen && !c.isPc && (
                            <span
                              style={{
                                position: 'absolute',
                                inset: 0,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: '#fff',
                                fontSize: '1.1em',
                                fontWeight: 'bold',
                                textShadow: '0 0 4px #000',
                                pointerEvents: 'none',
                              }}
                            >
                              †
                            </span>
                          )}
                        </>
                      ) : isFallen && !c.isPc ? (
                        '†'
                      ) : (
                        c.name.slice(0, 3).toUpperCase()
                      )}
                    </div>
                  </div>
                );
              });
            })()}

            {/* Distance Measurement Ruler Overlay */}
            {rulerLine && rulerStats && (
              <svg
                width={boardW}
                height={boardH}
                style={{ position: 'absolute', top: 0, left: 0, pointerEvents: 'none', zIndex: 50 }}
              >
                <line
                  x1={rulerLine.x1 - offsetX}
                  y1={rulerLine.y1 - offsetY}
                  x2={rulerLine.x2 - offsetX}
                  y2={rulerLine.y2 - offsetY}
                  stroke="#ffeb3b"
                  strokeWidth={Math.max(2, gridStrokeW * 3)}
                  strokeDasharray={`${gridStrokeW * 6},${gridStrokeW * 4}`}
                />
                <rect
                  x={rulerStats.midLocalX - 42 / Math.max(0.5, effectiveScale)}
                  y={rulerStats.midLocalY - 14 / Math.max(0.5, effectiveScale)}
                  width={84 / Math.max(0.5, effectiveScale)}
                  height={24 / Math.max(0.5, effectiveScale)}
                  rx={3 / Math.max(0.5, effectiveScale)}
                  fill="#000"
                  stroke="#fff"
                  strokeWidth={Math.max(1, gridStrokeW * 1.5)}
                />
                <text
                  x={rulerStats.midLocalX}
                  y={rulerStats.midLocalY + 2 / Math.max(0.5, effectiveScale)}
                  fill="#ffeb3b"
                  fontSize={12 / Math.max(0.5, effectiveScale)}
                  fontFamily="Oswald, sans-serif"
                  fontWeight="bold"
                  textAnchor="middle"
                >
                  {rulerStats.feet}' ({rulerStats.cells}c)
                </text>
              </svg>
            )}

            {/* Group Marquee Selection Box Overlay */}
            {boxSelectionRect && (
              <div
                style={{
                  position: 'absolute',
                  left: `${boxSelectionRect.x1 - offsetX}px`,
                  top: `${boxSelectionRect.y1 - offsetY}px`,
                  width: `${Math.max(1, boxSelectionRect.x2 - boxSelectionRect.x1)}px`,
                  height: `${Math.max(1, boxSelectionRect.y2 - boxSelectionRect.y1)}px`,
                  border: `${Math.max(2, gridStrokeW * 2.2)}px dashed #38bdf8`,
                  background: 'rgba(56, 189, 248, 0.22)',
                  boxShadow: '0 0 0 1px rgba(0,0,0,0.65)',
                  pointerEvents: 'none',
                  zIndex: 60,
                }}
              />
            )}
          </div>
        </div>

        {/* Floating group selection chip for DM */}
        {role === 'dm' && selectedTokenIds.size > 0 && (
          <div
            style={{
              position: 'absolute',
              bottom: '8px',
              left: '50%',
              transform: 'translateX(-50%)',
              background: 'rgba(15, 23, 42, 0.92)',
              color: '#ffffff',
              border: '1.5px solid #38bdf8',
              borderRadius: '4px',
              padding: '4px 10px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontFamily: 'var(--font-heading)',
              fontSize: '0.76rem',
              letterSpacing: '0.3px',
              boxShadow: '0 4px 12px rgba(0,0,0,0.55)',
              zIndex: 70,
              whiteSpace: 'nowrap',
            }}
          >
            <span>
              {selectedTokenIds.size} seleccionado{selectedTokenIds.size === 1 ? '' : 's'} · Arrastra uno para mover el grupo
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedTokenIds(new Set());
              }}
              style={{
                background: '#dc2626',
                color: '#fff',
                border: '1px solid #000',
                borderRadius: '3px',
                padding: '2px 7px',
                fontSize: '0.7rem',
                fontFamily: 'var(--font-heading)',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              ✕ Deseleccionar
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
