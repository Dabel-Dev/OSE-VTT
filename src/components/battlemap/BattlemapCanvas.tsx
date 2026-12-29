import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AoeShapeKind, Combatant, GridCalibration, GroundItem } from '../../types/ose';
import {
  doFootprintsOverlap,
  findOccupiedBlocker,
  getMapGridBounds,
  getReachableGridCells,
  getTokenFootprint,
  getTokenGridSize,
  getTokenVisualSizePx,
  isFootprintMoveBlockedByMap,
  isGridMoveReachable,
  snapTokenToGrid,
} from '../../utils/gridFootprint';
import { getEncounterBandPalette, useThemePrefs } from '../../utils/themePrefs';
import { resolveMonsterPortraitUrl } from '../../utils/tokenPortraits';

export interface AoePreviewOverlay {
  shape: AoeShapeKind;
  originX: number;
  originY: number;
  aimX: number;
  aimY: number;
  rangeFt: number;
  widthFt?: number;
  radiusFt?: number;
  originGridSize?: number;
  label?: string;
  tone?: 'enemy' | 'ally';
}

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
  playerName?: string | null;
  playerHpVisibility?: 'self' | 'party';
  lockPlayerTokens?: boolean;
  canActNow?: boolean;
  canMove?: boolean;
  moveModeActive?: boolean;
  spawnBandActive?: boolean;
  encounterBand?: {
    enabled: boolean;
    environment: 'dungeon' | 'wilderness';
    targetDistFt?: number | null;
    hasSurprise?: boolean;
  } | null;
  snippet?: CroppedSnippetView | null;
  combatActive?: boolean;
  dmMapView?: 'marked' | 'clean';
  hidePlayerTargets?: boolean;
  aoePreview?: AoePreviewOverlay | null;
  onSelectToken?: (combatantId: string) => void;
  onMoveToken?: (combatantId: string, newX: number, newY: number) => void;
  onMoveTokensBatch?: (moves: { id: string; x: number; y: number }[]) => void;
  onPickupGroundItem?: (itemId: string) => void;
  onTokenContextMenu?: (combatantId: string) => void;
  clearSelectionSignal?: number;
  onSelectionChange?: (selectedIds: string[]) => void;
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
  playerName = null,
  playerHpVisibility = 'party',
  lockPlayerTokens = false,
  canActNow = false,
  canMove = false,
  moveModeActive = false,
  spawnBandActive = false,
  encounterBand = null,
  snippet = null,
  combatActive = true,
  dmMapView = 'marked',
  hidePlayerTargets = false,
  aoePreview = null,
  onSelectToken,
  onMoveToken,
  onMoveTokensBatch,
  onPickupGroundItem,
  onTokenContextMenu,
  clearSelectionSignal = 0,
  onSelectionChange,
}) => {
  const effectiveMapSrc =
    snippet?.dataUrl ||
    (role === 'player'
      ? ''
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

  const { targetIndicator, encounterBandColor } = useThemePrefs();
  const bandPalette = getEncounterBandPalette(encounterBandColor);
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
  const longPressTimerRef = useRef<number | null>(null);
  const longPressStateRef = useRef<{ tokenId: string; pointerId: number; startX: number; startY: number } | null>(null);
  const longPressFiredRef = useRef<string | null>(null);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressStateRef.current = null;
  };

  useEffect(() => () => clearLongPress(), []);

  useEffect(() => {
    viewZoomRef.current = viewZoom;
  }, [viewZoom]);
  useEffect(() => {
    viewPanRef.current = viewPan;
  }, [viewPan]);
  useEffect(() => {
    fitSizeRef.current = fitSize;
  }, [fitSize]);

  const onSelectionChangeRef = useRef(onSelectionChange);
  onSelectionChangeRef.current = onSelectionChange;

  useEffect(() => {
    if (clearSelectionSignal > 0) {
      setSelectedTokenIds(new Set());
    }
  }, [clearSelectionSignal]);

  useEffect(() => {
    if (role !== 'dm') return;
    onSelectionChangeRef.current?.(Array.from(selectedTokenIds));
  }, [role, selectedTokenIds]);

  useEffect(() => {
    if (role !== 'dm' || !lockPlayerTokens) return;
    setSelectedTokenIds((prev) => {
      if (prev.size === 0) return prev;
      const next = new Set<string>();
      prev.forEach((id) => {
        const tok = combatants.find((c) => c.id === id);
        if (tok && !tok.isPc) next.add(id);
      });
      return next.size === prev.size ? prev : next;
    });
    if (pendingCellMoveRef.current) {
      const mvTok = combatants.find((c) => c.id === pendingCellMoveRef.current?.moverId);
      if (mvTok?.isPc) pendingCellMoveRef.current = null;
    }
    setDraggingId((prevId) => {
      if (!prevId) return prevId;
      const tok = combatants.find((c) => c.id === prevId);
      if (tok?.isPc) {
        dragPosRef.current = null;
        dragStartRef.current = null;
        setDragPreview(null);
        return null;
      }
      return prevId;
    });
  }, [role, lockPlayerTokens, combatants]);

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
    if (role === 'player' && (ownPeerId || playerName)) {
      if (!canMove) return null;
      return (
        combatants.find(
          (c) =>
            ((ownPeerId && c.peerId === ownPeerId) ||
              (playerName && c.isPc && c.name === playerName)) &&
            !c.isDead &&
            c.hp > 0
        ) || null
      );
    }
    if (role === 'dm' && activeCombatantId) {
      const found = combatants.find((c) => c.id === activeCombatantId && !c.isDead && c.hp > 0) || null;
      if (found && found.isPc && lockPlayerTokens) return null;
      return found;
    }
    return null;
  }, [canMove, role, ownPeerId, playerName, combatants, activeCombatantId, lockPlayerTokens]);

  const reachableCells = useMemo(() => {
    if (!mover || combatActive === false) return [];
    if (mover.plannedAction?.type === 'spell' || mover.plannedAction?.type === 'turn_undead') return [];
    const allowedMov = Math.max(0, (mover.movementRemaining || 0) + (mover.movementSpentThisRound || 0));
    if (allowedMov <= 0) return [];
    const scaleFt = Math.max(1, calibration.scaleFeet || 10);
    let maxCells = Math.floor(allowedMov / scaleFt);
    if (mover.plannedAction?.type === 'retreat' && allowedMov > 0 && maxCells === 0 && mover.movementTotal >= scaleFt) {
      maxCells = 1;
    }
    if (maxCells <= 0) return [];

    const moverSize = getTokenGridSize(mover.gridSize);
    const anchorX = typeof mover.roundStartX === 'number' ? mover.roundStartX : mover.x;
    const anchorY = typeof mover.roundStartY === 'number' ? mover.roundStartY : mover.y;
    const startFp = getTokenFootprint(anchorX, anchorY, moverSize, calibration);
    const curFp = getTokenFootprint(mover.x, mover.y, moverSize, calibration);

    const bfsCells = getReachableGridCells({
      startX: anchorX,
      startY: anchorY,
      gridSize: moverSize,
      maxCells,
      combatants,
      moverId: mover.id,
      cal: calibration,
      moverIsAlly: Boolean(mover.isPc || mover.isNpcAlly),
    });

    const cells: {
      col: number;
      row: number;
      localX: number;
      localY: number;
      worldCenterX: number;
      worldCenterY: number;
      isStartCell: boolean;
    }[] = [];

    for (const c of bfsCells) {
      if (c.col === curFp.startCol && c.row === curFp.startRow) continue;
      const localX = c.worldCenterX - (moverSize * cw) * 0.5 - offsetX;
      const localY = c.worldCenterY - (moverSize * ch) * 0.5 - offsetY;
      if (localX + cw * moverSize < 0 || localY + ch * moverSize < 0 || localX > boardW || localY > boardH) continue;
      cells.push({
        col: c.col,
        row: c.row,
        localX,
        localY,
        worldCenterX: c.worldCenterX,
        worldCenterY: c.worldCenterY,
        isStartCell: false,
      });
    }

    if (
      (startFp.startCol !== curFp.startCol || startFp.startRow !== curFp.startRow) &&
      !findOccupiedBlocker(combatants, mover.id, anchorX, anchorY, moverSize, calibration)
    ) {
      const startWorldX = Math.round(originX + (startFp.startCol + moverSize * 0.5) * cw);
      const startWorldY = Math.round(originY + (startFp.startRow + moverSize * 0.5) * ch);
      const localX = startWorldX - (moverSize * cw) * 0.5 - offsetX;
      const localY = startWorldY - (moverSize * ch) * 0.5 - offsetY;
      if (localX + cw * moverSize >= 0 && localY + ch * moverSize >= 0 && localX <= boardW && localY <= boardH) {
        cells.push({
          col: startFp.startCol,
          row: startFp.startRow,
          localX,
          localY,
          worldCenterX: startWorldX,
          worldCenterY: startWorldY,
          isStartCell: true,
        });
      }
    }
    return cells;
  }, [mover, combatActive, combatants, calibration, originX, originY, cw, ch, offsetX, offsetY, boardW, boardH]);

  const reachableKeySet = useMemo(
    () => new Set(reachableCells.map((c) => `${c.col},${c.row}`)),
    [reachableCells]
  );

  const canCommitCanvasMove = (tok: Combatant, destX: number, destY: number): boolean => {
    const scaleFt = Math.max(1, calibration.scaleFeet || 10);
    const isSpellLocked = Boolean(
      combatActive && (tok.plannedAction?.type === 'spell' || tok.plannedAction?.type === 'turn_undead')
    );

    if (role === 'dm' && lockPlayerTokens && tok.isPc) return false;
    if (combatActive && isSpellLocked) return false;

    if (combatActive) {
      const enforceRange = role === 'player' || lockPlayerTokens;
      if (enforceRange) {
        const allowedMov = Math.max(0, (tok.movementRemaining || 0) + (tok.movementSpentThisRound || 0));
        let maxCells = Math.floor(allowedMov / scaleFt);
        if (tok.plannedAction?.type === 'retreat' && allowedMov > 0 && maxCells === 0 && tok.movementTotal >= scaleFt) {
          maxCells = 1;
        }
        if (maxCells <= 0) return false;
        const anchorX = typeof tok.roundStartX === 'number' ? tok.roundStartX : tok.x;
        const anchorY = typeof tok.roundStartY === 'number' ? tok.roundStartY : tok.y;
        return isGridMoveReachable({
          fromX: anchorX,
          fromY: anchorY,
          toX: destX,
          toY: destY,
          gridSize: tok.gridSize,
          maxCells,
          combatants,
          moverId: tok.id,
          cal: calibration,
          moverIsAlly: Boolean(tok.isPc || tok.isNpcAlly),
        }).ok;
      }

      // Even with unlocked DM tokens during combat, living tokens cannot pass walls/bounds or overlap living tokens
      if (!tok.isDead && tok.hp > 0) {
        if (findOccupiedBlocker(combatants, tok.id, destX, destY, tok.gridSize, calibration)) return false;
        return isGridMoveReachable({
          fromX: tok.x,
          fromY: tok.y,
          toX: destX,
          toY: destY,
          gridSize: tok.gridSize,
          maxCells: 200,
          combatants,
          moverId: tok.id,
          cal: calibration,
          moverIsAlly: Boolean(tok.isPc || tok.isNpcAlly),
        }).ok;
      }
      return true;
    }

    // Out of combat: players move freely within connected unblocked map corridor; DM places within bounds
    if (role === 'player') {
      return isGridMoveReachable({
        fromX: tok.x,
        fromY: tok.y,
        toX: destX,
        toY: destY,
        gridSize: tok.gridSize,
        maxCells: 200,
        combatants,
        moverId: tok.id,
        cal: calibration,
        moverIsAlly: Boolean(tok.isPc || tok.isNpcAlly),
      }).ok;
    }

    return true;
  };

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

  const snapWorld = (wx: number, wy: number, gridSize?: number) => {
    return snapTokenToGrid(wx, wy, gridSize, calibration);
  };

  const beginPinchIfTwo = () => {
    const pts = Array.from(pointersRef.current.values());
    if (pts.length !== 2 || !viewportRef.current) return;
    clearLongPress();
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
    const hasSelectedMover = Boolean(
      role === 'dm' &&
      (selectedTokenIds.size > 0 || activeCombatantId || selectedTargetId)
    );
    if (!pendingCellMoveRef.current && !hasSelectedMover) {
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
      if (
        longPressStateRef.current &&
        longPressStateRef.current.pointerId === e.pointerId &&
        Math.hypot(e.clientX - longPressStateRef.current.startX, e.clientY - longPressStateRef.current.startY) > 6
      ) {
        clearLongPress();
      }
      const { wx, wy } = toWorldCoords(e.clientX, e.clientY);
      const draggedTok = combatants.find((c) => c.id === draggingId);
      const size = getTokenGridSize(draggedTok?.gridSize);
      const bounds = getMapGridBounds(calibration);
      const minBoundX = Math.max(offsetX + cw * size * 0.4, bounds.minX + cw * size * 0.5);
      const maxBoundX = Math.min(offsetX + boardW - cw * size * 0.4, bounds.maxX - cw * size * 0.5);
      const minBoundY = Math.max(offsetY + ch * size * 0.4, bounds.minY + ch * size * 0.5);
      const maxBoundY = Math.min(offsetY + boardH - ch * size * 0.4, bounds.maxY - ch * size * 0.5);
      const clampedX = Math.max(minBoundX, Math.min(Math.max(minBoundX, maxBoundX), wx));
      const clampedY = Math.max(minBoundY, Math.min(Math.max(minBoundY, maxBoundY), wy));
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
        combatants.forEach((c) => {
          if (role === 'dm' && lockPlayerTokens && c.isPc) return;
          const tokenPad = getTokenVisualSizePx(c.gridSize, cw, ch) * 0.4;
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
      const origTok = combatants.find((c) => c.id === draggingId);
      const hasActuallyMoved =
        dragStartRef.current &&
        Math.hypot(dragPosRef.current.x - dragStartRef.current.x, dragPosRef.current.y - dragStartRef.current.y) > 6;

      if (hasActuallyMoved) {
        const snapped = snapWorld(dragPosRef.current.x, dragPosRef.current.y, origTok?.gridSize);
        if (origTok && selectedTokenIds.has(draggingId) && selectedTokenIds.size > 1) {
          const dx = snapped.x - origTok.x;
          const dy = snapped.y - origTok.y;
          const moves: { id: string; x: number; y: number }[] = [];
          selectedTokenIds.forEach((id) => {
            const t = combatants.find((c) => c.id === id);
            if (t && !(role === 'dm' && lockPlayerTokens && t.isPc)) {
              const padFactor = getTokenGridSize(t.gridSize) * 0.4;
              const clampedX = Math.max(offsetX + cw * padFactor, Math.min(offsetX + boardW - cw * padFactor, t.x + dx));
              const clampedY = Math.max(offsetY + ch * padFactor, Math.min(offsetY + boardH - ch * padFactor, t.y + dy));
              const nextPos = snapWorld(clampedX, clampedY, t.gridSize);
              if (canCommitCanvasMove(t, nextPos.x, nextPos.y)) {
                moves.push({ id, x: nextPos.x, y: nextPos.y });
              }
            }
          });
          if (moves.length > 0) {
            if (onMoveTokensBatch) {
              onMoveTokensBatch(moves);
            } else if (onMoveToken) {
              moves.forEach((m) => onMoveToken(m.id, m.x, m.y));
            }
          }
        } else if (onMoveToken && origTok && canCommitCanvasMove(origTok, snapped.x, snapped.y)) {
          if (
            !(
              combatActive &&
              calibration.snapToGrid &&
              mover &&
              origTok.id === mover.id &&
              (() => {
                const fp = getTokenFootprint(snapped.x, snapped.y, origTok.gridSize, calibration);
                return !reachableKeySet.has(`${fp.startCol},${fp.startRow}`);
              })()
            )
          ) {
            onMoveToken(draggingId, snapped.x, snapped.y);
          }
        }
      }
      setDraggingId(null);
      dragPosRef.current = null;
      dragStartRef.current = null;
      setDragPreview(null);
      return;
    }

    if (panRef.current && panRef.current.pointerId === e.pointerId) {
      const wasTap = !panRef.current.moved && !wasPinching && !rulerMode && !boxSelectMode;
      panRef.current = null;
      if (wasTap && pendingCellMoveRef.current && onMoveToken) {
        const mv = pendingCellMoveRef.current;
        pendingCellMoveRef.current = null;
        const mvTok = combatants.find((c) => c.id === mv.moverId);
        if (mvTok && canCommitCanvasMove(mvTok, mv.x, mv.y)) {
          onMoveToken(mv.moverId, mv.x, mv.y);
        }
        return;
      }
      pendingCellMoveRef.current = null;

      // Tap-to-place directo ("tocar donde quieras colocar") para DM:
      if (wasTap && (onMoveToken || onMoveTokensBatch) && role === 'dm') {
        const { wx, wy } = toWorldCoords(e.clientX, e.clientY);

        // Caso 1: Grupo múltiple de fichas seleccionado
        if (selectedTokenIds.size > 1) {
          const groupTokens = combatants.filter(
            (c) => selectedTokenIds.has(c.id) && !(lockPlayerTokens && c.isPc)
          );
          if (groupTokens.length > 0) {
            const avgX = groupTokens.reduce((sum, t) => sum + t.x, 0) / groupTokens.length;
            const avgY = groupTokens.reduce((sum, t) => sum + t.y, 0) / groupTokens.length;
            const dx = wx - avgX;
            const dy = wy - avgY;
            const moves: { id: string; x: number; y: number }[] = [];
            groupTokens.forEach((t) => {
              const padFactor = getTokenGridSize(t.gridSize) * 0.4;
              const clampedX = Math.max(offsetX + cw * padFactor, Math.min(offsetX + boardW - cw * padFactor, t.x + dx));
              const clampedY = Math.max(offsetY + ch * padFactor, Math.min(offsetY + boardH - ch * padFactor, t.y + dy));
              const nextPos = snapWorld(clampedX, clampedY, t.gridSize);
              if (canCommitCanvasMove(t, nextPos.x, nextPos.y)) {
                moves.push({ id: t.id, x: nextPos.x, y: nextPos.y });
              }
            });
            if (moves.length > 0) {
              if (onMoveTokensBatch) {
                onMoveTokensBatch(moves);
              } else if (onMoveToken) {
                moves.forEach((m) => onMoveToken(m.id, m.x, m.y));
              }
              return;
            }
          }
        }

        // Caso 2: Ficha individual activa o seleccionada
        const targetId =
          (selectedTokenIds.size === 1 ? Array.from(selectedTokenIds)[0] : null) ||
          activeCombatantId ||
          selectedTargetId;
        if (targetId && onMoveToken) {
          const targetTok = combatants.find((c) => c.id === targetId);
          if (targetTok && !(lockPlayerTokens && targetTok.isPc)) {
            const padFactor = getTokenGridSize(targetTok.gridSize) * 0.4;
            const clampedX = Math.max(offsetX + cw * padFactor, Math.min(offsetX + boardW - cw * padFactor, wx));
            const clampedY = Math.max(offsetY + ch * padFactor, Math.min(offsetY + boardH - ch * padFactor, wy));
            const snapped = snapWorld(clampedX, clampedY, targetTok.gridSize);
            if ((snapped.x !== targetTok.x || snapped.y !== targetTok.y) && canCommitCanvasMove(targetTok, snapped.x, snapped.y)) {
              if (
                !(
                  combatActive &&
                  lockPlayerTokens &&
                  calibration.snapToGrid &&
                  mover &&
                  targetTok.id === mover.id &&
                  (() => {
                    const fp = getTokenFootprint(snapped.x, snapped.y, targetTok.gridSize, calibration);
                    return !reachableKeySet.has(`${fp.startCol},${fp.startRow}`);
                  })()
                )
              ) {
                onMoveToken(targetTok.id, snapped.x, snapped.y);
              }
            }
            return;
          }
        }
      }

      // Tap libre fuera de combate para mover el token del jugador por la escena
      if (wasTap && role === 'player' && combatActive === false && canMove && mover && onMoveToken) {
        const { wx, wy } = toWorldCoords(e.clientX, e.clientY);
        const padFactor = getTokenGridSize(mover.gridSize) * 0.4;
        const clampedX = Math.max(offsetX + cw * padFactor, Math.min(offsetX + boardW - cw * padFactor, wx));
        const clampedY = Math.max(offsetY + ch * padFactor, Math.min(offsetY + boardH - ch * padFactor, wy));
        const snapped = snapWorld(clampedX, clampedY, mover.gridSize);
        if ((snapped.x !== mover.x || snapped.y !== mover.y) && canCommitCanvasMove(mover, snapped.x, snapped.y)) {
          onMoveToken(mover.id, snapped.x, snapped.y);
        }
        return;
      }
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
                padding: '3px 9px',
                fontSize: '0.73rem',
                fontWeight: 800,
                background: boxSelectMode ? '#0284c7' : selectedTokenIds.size > 0 ? '#0369a1' : '#f59e0b',
                color: boxSelectMode || selectedTokenIds.size > 0 ? '#ffffff' : '#111827',
                borderColor: boxSelectMode ? '#bae6fd' : selectedTokenIds.size > 0 ? '#38bdf8' : '#fef3c7',
                boxShadow: boxSelectMode ? '0 0 0 2px rgba(56, 189, 248, 0.45)' : '0 1px 3px rgba(0,0,0,0.4)',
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
              title="Pincha y arrastra un recuadro para seleccionar varios tokens (PJ y enemigos) y moverlos juntos o lanzar enemigos seleccionados"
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

            {/* DM-only Illuminated OSE Encounter Distance Band (strictly pointer-events: none) */}
            {role === 'dm' && encounterBand?.enabled && (() => {
              const livingPcs = combatants.filter((c) => c.isPc && !c.isDead && c.hp > 0);
              const pcPool = livingPcs.length > 0 ? livingPcs : combatants.filter((c) => c.isPc);
              const anchorX =
                pcPool.length > 0
                  ? pcPool.reduce((sum, c) => sum + c.x, 0) / pcPool.length - offsetX
                  : boardW * 0.25;
              const anchorY =
                pcPool.length > 0
                  ? pcPool.reduce((sum, c) => sum + c.y, 0) / pcPool.length - offsetY
                  : boardH * 0.5;

              const scaleFt = Math.max(1, calibration.scaleFeet || 10);
              const pxPerFtX = cw / scaleFt;
              const pxPerFtY = ch / scaleFt;

              const minFt = encounterBand.environment === 'wilderness' ? 40 : 20;
              const maxFt = encounterBand.environment === 'wilderness' ? 240 : 120;
              const envFormula = encounterBand.environment === 'wilderness' ? '4d6×10’' : '2d6×10’';
              const targetFt = encounterBand.targetDistFt && encounterBand.targetDistFt > 0 ? encounterBand.targetDistFt : null;

              const ellipsePath = (rx: number, ry: number) =>
                `M ${anchorX - rx},${anchorY} A ${rx},${ry} 0 1,0 ${anchorX + rx},${anchorY} A ${rx},${ry} 0 1,0 ${anchorX - rx},${anchorY} Z`;

              const outerRx = maxFt * pxPerFtX;
              const outerRy = maxFt * pxPerFtY;
              const innerRx = minFt * pxPerFtX;
              const innerRy = minFt * pxPerFtY;
              const bandPath = `${ellipsePath(outerRx, outerRy)} ${ellipsePath(innerRx, innerRy)}`;

              const surpInnerRx = 10 * pxPerFtX;
              const surpInnerRy = 10 * pxPerFtY;
              const surpOuterRx = 40 * pxPerFtX;
              const surpOuterRy = 40 * pxPerFtY;

              const tgtHalf = scaleFt * 0.5;
              const tgtOuterRx = targetFt ? (targetFt + tgtHalf) * pxPerFtX : 0;
              const tgtOuterRy = targetFt ? (targetFt + tgtHalf) * pxPerFtY : 0;
              const tgtInnerRx = targetFt ? Math.max(4, (targetFt - tgtHalf) * pxPerFtX) : 0;
              const tgtInnerRy = targetFt ? Math.max(4, (targetFt - tgtHalf) * pxPerFtY) : 0;
              const tgtPath = targetFt ? `${ellipsePath(tgtOuterRx, tgtOuterRy)} ${ellipsePath(tgtInnerRx, tgtInnerRy)}` : '';

              const labelText = targetFt
                ? encounterBand.hasSurprise
                  ? `APARICIÓN POR SORPRESA: ${targetFt}’ (1d4×10’)`
                  : `DISTANCIA DE APARICIÓN: ${targetFt}’ (${envFormula})`
                : `FRANJA DE APARICIÓN: ${minFt}’–${maxFt}’ (${envFormula})`;

              const rawLabelX = anchorX;
              const labelX = Math.max(115, Math.min(boardW - 115, rawLabelX));
              const preferTopY = targetFt ? anchorY - tgtOuterRy - 10 : anchorY - outerRy - 10;
              const fallbackBottomY = targetFt ? anchorY + tgtOuterRy + 16 : anchorY + outerRy + 16;
              const labelY = preferTopY >= 20 ? preferTopY : Math.min(boardH - 12, fallbackBottomY);

              const badgeFont = Math.max(10, Math.min(13, Math.round(cw * 0.28)));
              const badgePadX = Math.round(badgeFont * 0.65);
              const approxTextW = Math.round(labelText.length * badgeFont * 0.58) + badgePadX * 2;
              const badgeH = Math.round(badgeFont * 1.55);

              return (
                <svg
                  width={boardW}
                  height={boardH}
                  viewBox={`0 0 ${boardW} ${boardH}`}
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    pointerEvents: 'none',
                    zIndex: 6,
                    overflow: 'hidden',
                  }}
                >
                  {/* Full official OSE encounter range annulus */}
                  <path
                    d={bandPath}
                    fillRule="evenodd"
                    fill={bandPalette.bandFill}
                    stroke="none"
                  />
                  <ellipse
                    cx={anchorX}
                    cy={anchorY}
                    rx={outerRx}
                    ry={outerRy}
                    fill="none"
                    stroke={bandPalette.outerStroke}
                    strokeWidth={Math.max(2, cw * 0.06)}
                    strokeDasharray={`${Math.max(7, cw * 0.24)} ${Math.max(4, cw * 0.14)}`}
                  />
                  <ellipse
                    cx={anchorX}
                    cy={anchorY}
                    rx={innerRx}
                    ry={innerRy}
                    fill="none"
                    stroke={bandPalette.innerStroke}
                    strokeWidth={Math.max(1.6, cw * 0.045)}
                    strokeDasharray={`${Math.max(5, cw * 0.16)} ${Math.max(4, cw * 0.12)}`}
                  />

                  {/* Surprise inner zone marker (1d4×10') */}
                  {!targetFt && (
                    <>
                      <ellipse
                        cx={anchorX}
                        cy={anchorY}
                        rx={surpOuterRx}
                        ry={surpOuterRy}
                        fill="none"
                        stroke={bandPalette.outerStroke}
                        strokeOpacity={0.65}
                        strokeWidth={Math.max(1.3, cw * 0.036)}
                        strokeDasharray="4 4"
                      />
                      <ellipse
                        cx={anchorX}
                        cy={anchorY}
                        rx={surpInnerRx}
                        ry={surpInnerRy}
                        fill="none"
                        stroke={bandPalette.innerStroke}
                        strokeOpacity={0.5}
                        strokeWidth={Math.max(1, cw * 0.025)}
                        strokeDasharray="3 4"
                      />
                    </>
                  )}

                  {/* Exact rolled target distance ring highlight */}
                  {targetFt && (
                    <>
                      <path
                        d={tgtPath}
                        fillRule="evenodd"
                        fill={bandPalette.targetFill}
                        stroke="none"
                      />
                      <ellipse
                        cx={anchorX}
                        cy={anchorY}
                        rx={targetFt * pxPerFtX}
                        ry={targetFt * pxPerFtY}
                        fill="none"
                        stroke={bandPalette.targetStroke}
                        strokeWidth={Math.max(2.6, cw * 0.075)}
                        strokeDasharray={`${Math.max(8, cw * 0.26)} ${Math.max(4, cw * 0.12)}`}
                      />
                    </>
                  )}

                  {/* Compact label pill inside map bounds */}
                  <g transform={`translate(${labelX}, ${labelY})`}>
                    <rect
                      x={-approxTextW / 2}
                      y={-badgeH / 2}
                      width={approxTextW}
                      height={badgeH}
                      rx={4}
                      fill="rgba(20, 20, 20, 0.86)"
                      stroke={bandPalette.badgeBorder}
                      strokeWidth={1.4}
                    />
                    <text
                      x={0}
                      y={badgeFont * 0.35}
                      textAnchor="middle"
                      fill={bandPalette.badgeText}
                      fontSize={badgeFont}
                      fontWeight={700}
                      fontFamily="var(--font-heading)"
                    >
                      {labelText}
                    </text>
                  </g>
                </svg>
              );
            })()}

            {/* AoE Shape Template Preview (Cone, Line, Sphere, Aura) */}
            {aoePreview && (() => {
              const scaleFt = Math.max(1, calibration.scaleFeet || 10);
              const pxPerFt = ((cw + ch) * 0.5) / scaleFt;
              const oxLocal = aoePreview.originX - offsetX;
              const oyLocal = aoePreview.originY - offsetY;
              const axLocal = aoePreview.aimX - offsetX;
              const ayLocal = aoePreview.aimY - offsetY;
              const casterRadius = getTokenVisualSizePx(aoePreview.originGridSize, cw, ch) * 0.35;

              const dx = axLocal - oxLocal;
              const dy = ayLocal - oyLocal;
              const dist = Math.hypot(dx, dy);
              const dirX = dist > 1e-4 ? dx / dist : 1;
              const dirY = dist > 1e-4 ? dy / dist : 0;
              const perpX = -dirY;
              const perpY = dirX;

              const isAlly = aoePreview.tone === 'ally';
              const fillColor = isAlly ? 'rgba(14, 165, 233, 0.22)' : 'rgba(239, 68, 68, 0.22)';
              const strokeColor = isAlly ? 'rgba(2, 132, 199, 0.92)' : 'rgba(220, 38, 38, 0.88)';
              const guideColor = isAlly ? 'rgba(2, 132, 199, 0.55)' : 'rgba(220, 38, 38, 0.55)';
              const strokeW = Math.max(1.6, cw * 0.055);
              let labelX = axLocal;
              let labelY = ayLocal - Math.max(14, cw * 0.45);

              let shapeEl: React.ReactNode = null;
              if (aoePreview.shape === 'aura') {
                const rPx = Math.max(cw * 0.5, (aoePreview.radiusFt || aoePreview.rangeFt || 20) * pxPerFt) + casterRadius;
                labelX = oxLocal;
                labelY = oyLocal - rPx - 8;
                shapeEl = (
                  <>
                    <circle
                      cx={oxLocal}
                      cy={oyLocal}
                      r={rPx}
                      fill={fillColor}
                      stroke={strokeColor}
                      strokeWidth={strokeW}
                      strokeDasharray="6 4"
                    />
                    <line x1={oxLocal} y1={oyLocal} x2={oxLocal + rPx} y2={oyLocal} stroke={guideColor} strokeWidth={1.2} strokeDasharray="3 3" />
                  </>
                );
              } else if (aoePreview.shape === 'sphere') {
                const rPx = Math.max(cw * 0.5, (aoePreview.radiusFt || 20) * pxPerFt);
                labelX = axLocal;
                labelY = ayLocal - rPx - 8;
                shapeEl = (
                  <>
                    <circle
                      cx={axLocal}
                      cy={ayLocal}
                      r={rPx}
                      fill={fillColor}
                      stroke={strokeColor}
                      strokeWidth={strokeW}
                      strokeDasharray="6 4"
                    />
                    <line x1={axLocal} y1={ayLocal} x2={axLocal + rPx} y2={ayLocal} stroke={guideColor} strokeWidth={1.2} strokeDasharray="3 3" />
                  </>
                );
              } else if (aoePreview.shape === 'line') {
                const lenPx = (aoePreview.rangeFt || 60) * pxPerFt + casterRadius;
                const halfW = Math.max(cw * 0.35, ((aoePreview.widthFt || 5) * 0.5) * pxPerFt);
                const endX = oxLocal + dirX * lenPx;
                const endY = oyLocal + dirY * lenPx;
                const p1 = `${oxLocal + perpX * halfW},${oyLocal + perpY * halfW}`;
                const p2 = `${endX + perpX * halfW},${endY + perpY * halfW}`;
                const p3 = `${endX - perpX * halfW},${endY - perpY * halfW}`;
                const p4 = `${oxLocal - perpX * halfW},${oyLocal - perpY * halfW}`;
                labelX = oxLocal + dirX * Math.min(lenPx * 0.5, Math.max(cw * 2, dist));
                labelY = oyLocal + dirY * Math.min(lenPx * 0.5, Math.max(cw * 2, dist)) - halfW - 10;
                shapeEl = (
                  <>
                    <polygon
                      points={`${p1} ${p2} ${p3} ${p4}`}
                      fill={fillColor}
                      stroke={strokeColor}
                      strokeWidth={strokeW}
                      strokeDasharray="6 3"
                    />
                    <line x1={oxLocal} y1={oyLocal} x2={endX} y2={endY} stroke={guideColor} strokeWidth={1.2} strokeDasharray="3 3" />
                  </>
                );
              } else if (aoePreview.shape === 'cone') {
                const lenPx = (aoePreview.rangeFt || 60) * pxPerFt + casterRadius;
                const endHalfW = Math.max(cw * 0.5, ((aoePreview.widthFt || 20) * 0.5) * pxPerFt);
                const endX = oxLocal + dirX * lenPx;
                const endY = oyLocal + dirY * lenPx;
                const tip = `${oxLocal},${oyLocal}`;
                const c1 = `${endX + perpX * endHalfW},${endY + perpY * endHalfW}`;
                const c2 = `${endX - perpX * endHalfW},${endY - perpY * endHalfW}`;
                labelX = oxLocal + dirX * Math.min(lenPx * 0.55, Math.max(cw * 2, dist));
                labelY = oyLocal + dirY * Math.min(lenPx * 0.55, Math.max(cw * 2, dist)) - 12;
                shapeEl = (
                  <>
                    <polygon
                      points={`${tip} ${c1} ${c2}`}
                      fill={fillColor}
                      stroke={strokeColor}
                      strokeWidth={strokeW}
                      strokeDasharray="6 3"
                    />
                    <line x1={oxLocal} y1={oyLocal} x2={endX} y2={endY} stroke={guideColor} strokeWidth={1.2} strokeDasharray="3 3" />
                  </>
                );
              } else {
                const rPx = Math.max(16, cw * 0.65);
                shapeEl = (
                  <circle
                    cx={axLocal}
                    cy={ayLocal}
                    r={rPx}
                    fill="rgba(239, 68, 68, 0.14)"
                    stroke={strokeColor}
                    strokeWidth={strokeW}
                    strokeDasharray="4 3"
                  />
                );
              }

              const safeLblX = Math.max(85, Math.min(boardW - 85, labelX));
              const safeLblY = Math.max(16, Math.min(boardH - 12, labelY));
              const lblText = aoePreview.label || '';
              const lblFont = Math.max(10, Math.min(12, Math.round(cw * 0.25)));
              const lblW = Math.round(lblText.length * lblFont * 0.58) + 14;

              return (
                <svg
                  width={boardW}
                  height={boardH}
                  viewBox={`0 0 ${boardW} ${boardH}`}
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    pointerEvents: 'none',
                    zIndex: 7,
                    overflow: 'hidden',
                  }}
                >
                  {shapeEl}
                  {lblText && (
                    <g transform={`translate(${safeLblX}, ${safeLblY})`}>
                      <rect
                        x={-lblW / 2}
                        y={-lblFont * 0.85}
                        width={lblW}
                        height={lblFont * 1.55}
                        rx={4}
                        fill="rgba(20, 20, 20, 0.86)"
                        stroke={strokeColor}
                        strokeWidth={1.2}
                      />
                      <text
                        x={0}
                        y={lblFont * 0.25}
                        textAnchor="middle"
                        fill="#fecaca"
                        fontSize={lblFont}
                        fontWeight={700}
                        fontFamily="var(--font-heading)"
                      >
                        {lblText}
                      </text>
                    </g>
                  )}
                </svg>
              );
            })()}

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
                  if (mover && !rulerMode && !(role === 'dm' && lockPlayerTokens && mover.isPc)) {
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

            {/* Precomputed distinct per-combatant colors & target indicators (arrows or concentric rings) */}
            {(() => {
              const combatantColorMap = new Map<string, string>();
              const livePosMap = new Map<string, { x: number; y: number }>();
              const combatantById = new Map<string, Combatant>();

              combatants.forEach((c, idx) => {
                combatantColorMap.set(c.id, COMBATANT_PALETTE[idx % COMBATANT_PALETTE.length]);
                combatantById.set(c.id, c);
                const isGroupSelected = role === 'dm' && selectedTokenIds.has(c.id) && !(lockPlayerTokens && c.isPc);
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
                livePosMap.set(c.id, { x: wx, y: wy });
              });

              const targetRingsById = new Map<string, { attackerId: string; attackerName: string; color: string; orderTs: number }[]>();
              const rawLinks: { attacker: Combatant; target: Combatant; color: string }[] = [];
              const linkKeySet = new Set<string>();

              combatants.forEach((attacker, idx) => {
                if (attacker.isDead || attacker.hp <= 0) return;
                if (role === 'player') {
                  const isOwnAttacker =
                    (ownPeerId && attacker.peerId === ownPeerId) ||
                    (playerName && attacker.isPc && attacker.name === playerName);
                  if (!isOwnAttacker) return;
                } else if (role === 'dm' && hidePlayerTargets) {
                  if (attacker.isPc || attacker.isNpcAlly) return;
                }
                if (role === 'player' && !attacker.isRevealed && !attacker.isPc) return;
                let tId = attacker.plannedAction?.targetId || null;
                let orderTs = attacker.plannedAction?.targetLockedAt ?? 1000000 + idx;
                const isOwnLiveTarget =
                  role === 'player' &&
                  Boolean(
                    (ownPeerId && attacker.peerId === ownPeerId) ||
                    (playerName && attacker.isPc && attacker.name === playerName)
                  );
                if (!tId && isOwnLiveTarget && livePlayerTargetId) {
                  tId = livePlayerTargetId;
                  orderTs = Number.MAX_SAFE_INTEGER;
                }
                if (!tId || tId === attacker.id) return;
                const targetObj = combatantById.get(tId);
                if (!targetObj) return;
                if (role === 'player' && !targetObj.isRevealed && !targetObj.isPc) return;
                const color = combatantColorMap.get(attacker.id) || COMBATANT_PALETTE[0];
                const arr = targetRingsById.get(tId) || [];
                arr.push({ attackerId: attacker.id, attackerName: attacker.name, color, orderTs });
                targetRingsById.set(tId, arr);
                rawLinks.push({ attacker, target: targetObj, color });
                linkKeySet.add(`${attacker.id}->${targetObj.id}`);
              });
              targetRingsById.forEach((arr) => arr.sort((a, b) => a.orderTs - b.orderTs));

              const strokeW = Math.max(2.6, tokenSize * 0.09);
              const outlineW = strokeW + Math.max(2.4, tokenSize * 0.085);
              const headLen = Math.max(10, tokenSize * 0.36);
              const headHalfW = Math.max(5.2, tokenSize * 0.19);
              const meleeGapThreshold = tokenSize * 0.95;

              const targetArrows = targetIndicator === 'arrows'
                ? rawLinks
                    .map(({ attacker, target, color }) => {
                      const pA = livePosMap.get(attacker.id);
                      const pB = livePosMap.get(target.id);
                      if (!pA || !pB) return null;
                      const ax = pA.x - offsetX;
                      const ay = pA.y - offsetY;
                      const bx = pB.x - offsetX;
                      const by = pB.y - offsetY;
                      const dx = bx - ax;
                      const dy = by - ay;
                      const dist = Math.hypot(dx, dy);
                      if (dist < 4) return null;
                      const ux = dx / dist;
                      const uy = dy / dist;
                      const nx = -uy;
                      const ny = ux;
                      const isMutual = linkKeySet.has(`${target.id}->${attacker.id}`);

                      const rA = getTokenVisualSizePx(attacker.gridSize, cw, ch) * 0.5;
                      const rB = getTokenVisualSizePx(target.gridSize, cw, ch) * 0.5;
                      const surfaceGap = dist - rA - rB;
                      const isCloseMelee = surfaceGap <= meleeGapThreshold;

                      const startPull = isCloseMelee
                        ? Math.min(rA * 0.72, dist * 0.28)
                        : Math.min(rA + 3, dist * 0.35);
                      const endPull = isCloseMelee
                        ? Math.min(rB * 0.9, Math.max(6, dist - startPull - 8))
                        : Math.min(rB + 3, Math.max(6, dist - startPull - 8));

                      // Offset start/end slightly to the side in close melee or mutual duels so the curve hugs the outside rim cleanly
                      const endSideShift = isCloseMelee
                        ? Math.max(4, tokenSize * 0.14)
                        : isMutual
                          ? Math.max(3.5, tokenSize * 0.11)
                          : 0;
                      const arcBulge = isCloseMelee
                        ? Math.max(12, tokenSize * 0.42)
                        : isMutual
                          ? Math.min(28, Math.max(12, dist * 0.14))
                          : 0;

                      const x1 = ax + ux * startPull + nx * endSideShift;
                      const y1 = ay + uy * startPull + ny * endSideShift;
                      const tipX = bx - ux * endPull + nx * endSideShift;
                      const tipY = by - uy * endPull + ny * endSideShift;

                      const mx = (x1 + tipX) * 0.5;
                      const my = (y1 + tipY) * 0.5;
                      const cx = mx + nx * arcBulge;
                      const cy = my + ny * arcBulge;

                      const tdx = arcBulge > 0 ? tipX - cx : tipX - x1;
                      const tdy = arcBulge > 0 ? tipY - cy : tipY - y1;
                      const tLen = Math.max(1, Math.hypot(tdx, tdy));
                      const tux = tdx / tLen;
                      const tuy = tdy / tLen;
                      const tnx = -tuy;
                      const tny = tux;

                      const chordLen = Math.max(1, Math.hypot(tipX - x1, tipY - y1));
                      const actualHeadLen = Math.min(headLen, Math.max(7.5, chordLen * 0.55));
                      const actualHalfW = headHalfW * (actualHeadLen / headLen);
                      const baseX = tipX - tux * actualHeadLen;
                      const baseY = tipY - tuy * actualHeadLen;
                      const p1x = baseX + tnx * actualHalfW;
                      const p1y = baseY + tny * actualHalfW;
                      const p2x = baseX - tnx * actualHalfW;
                      const p2y = baseY - tny * actualHalfW;
                      const shaftEndX = tipX - tux * (actualHeadLen * 0.65);
                      const shaftEndY = tipY - tuy * (actualHeadLen * 0.65);

                      const pathD =
                        arcBulge > 0
                          ? `M ${x1} ${y1} Q ${cx} ${cy} ${shaftEndX} ${shaftEndY}`
                          : `M ${x1} ${y1} L ${shaftEndX} ${shaftEndY}`;

                      return {
                        key: `${attacker.id}->${target.id}`,
                        title: `${attacker.name} → ${target.name}`,
                        color,
                        pathD,
                        headPoints: `${tipX},${tipY} ${p1x},${p1y} ${p2x},${p2y}`,
                      };
                    })
                    .filter((item): item is NonNullable<typeof item> => item !== null)
                : [];

              const tokens = combatants.map((c) => {
                if (c.hasFled) return null;
                if (!c.isPc && !c.isNpcAlly && c.isFleeing && (c.isDead || combatActive === false)) return null;
                if (role === 'player' && !c.isRevealed && !c.isPc && !c.isNpcAlly) return null;
                const isGroupSelected = role === 'dm' && selectedTokenIds.has(c.id) && !(lockPlayerTokens && c.isPc);
                const isGroupDragging = Boolean(
                  dragPreview &&
                    (dragPreview.id === c.id || (isGroupSelected && selectedTokenIds.has(dragPreview.id) && selectedTokenIds.size > 1))
                );
                const pos = livePosMap.get(c.id) || { x: c.x, y: c.y };
                const tokGridSize = getTokenGridSize(c.gridSize);
                const tokPx = getTokenVisualSizePx(tokGridSize, cw, ch);
                const tokFontPx = Math.max(9, Math.min(26, Math.round(tokPx * (tokGridSize > 1 ? 0.24 : 0.34))));
                const lx = pos.x - offsetX - tokPx / 2;
                const ly = pos.y - offsetY - tokPx / 2;

                const isSelf =
                  role === 'player' &&
                  Boolean(
                    (ownPeerId && c.peerId === ownPeerId) ||
                    (playerName && c.isPc && c.name === playerName)
                  );
                const isActive = c.id === activeCombatantId;
                const isTarget = c.id === selectedTargetId;
                const isFallen = c.isDead || c.hp <= 0 || Boolean(c.isAtDeathsDoor);
                const isSpellLocked = Boolean(
                  combatActive && (c.plannedAction?.type === 'spell' || c.plannedAction?.type === 'turn_undead')
                );
                const showSpellHalo = Boolean(
                  combatActive &&
                    !isFallen &&
                    c.plannedAction?.type === 'spell' &&
                    (role === 'dm' || !hidePlayerTargets || isSelf || c.isPc || c.isNpcAlly)
                );
                const dmMovAvail = (c.movementRemaining || 0) + (c.movementSpentThisRound || 0);
                const canDragThis =
                  !rulerMode &&
                  !boxSelectMode &&
                  ((role === 'dm' &&
                    (!lockPlayerTokens
                      ? !combatActive || !isSpellLocked
                      : !c.isPc && !isFallen && !isSpellLocked && (!combatActive || dmMovAvail > 0))) ||
                    (role === 'player' && isSelf && canMove && (combatActive === false || (canActNow && !isSpellLocked)) && !isFallen));

                const myColor = combatantColorMap.get(c.id) || COMBATANT_PALETTE[0];
                const incomingRings = targetRingsById.get(c.id) || [];
                const showHpBadge =
                  role === 'dm'
                    ? true
                    : playerHpVisibility === 'self'
                      ? isSelf
                      : Boolean(c.isPc || c.isNpcAlly);
                const safeMaxHp = Math.max(1, c.maxHp || 1);
                const hpPct = isFallen ? 0 : Math.max(0, c.hp) / safeMaxHp;
                const hpBg = isFallen ? '#7f1d1d' : hpPct >= 0.67 ? '#1b5e20' : hpPct >= 0.34 ? '#eab308' : '#b71c1c';
                const hpFg = !isFallen && hpPct >= 0.34 && hpPct < 0.67 ? '#111111' : '#ffffff';
                const hpBadgeText = (c.isPc || c.isNpcAlly) && isFallen ? 'MUERTO' : `${c.hp}/${c.maxHp}`;

                const resolvedPortraitUrl =
                  c.portraitUrl !== undefined
                    ? c.portraitUrl || undefined
                    : !c.isPc
                      ? resolveMonsterPortraitUrl(c.name, undefined, {})
                      : undefined;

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
                      width: `${tokPx}px`,
                      height: `${tokPx}px`,
                      overflow: 'visible',
                      zIndex: isGroupDragging ? 45 : isActive ? 35 : isSelf ? 32 : isFallen ? 10 : isGroupSelected ? 30 : incomingRings.length > 0 ? 28 : 22,
                    }}
                  >
                    {/* Spellcaster aura halo */}
                    {showSpellHalo && (
                      <div
                        title={`Lanzando conjuro: ${c.plannedAction?.spellName || 'Conjuro'}`}
                        style={{
                          position: 'absolute',
                          left: '-7px',
                          top: '-7px',
                          right: '-7px',
                          bottom: '-7px',
                          borderRadius: '50%',
                          border: isActive ? '3px solid #a855f7' : '2.5px dashed #9333ea',
                          boxShadow: isActive
                            ? '0 0 0 2px rgba(255,255,255,0.9), 0 0 16px rgba(168,85,247,0.95)'
                            : '0 0 10px rgba(147,51,234,0.75)',
                          pointerEvents: 'none',
                          zIndex: 9,
                        }}
                      />
                    )}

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

                    {/* Concentric target rings (shown when user selects "Círculos" mode in Settings) */}
                    {targetIndicator === 'rings' &&
                      incomingRings.map((ring, rIdx) => {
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
                      }${role === 'dm' && !c.isPc && onTokenContextMenu ? ' · Clic derecho o mantener pulsado para elegir imagen' : ''}`}
                      style={{
                        position: 'relative',
                        left: 0,
                        top: 0,
                        width: '100%',
                        height: '100%',
                        fontSize: `${tokFontPx}px`,
                        cursor: canDragThis ? 'grab' : boxSelectMode ? 'crosshair' : 'pointer',
                        overflow: 'hidden',
                        borderRadius: '50%',
                        border: isFallen ? '2px dashed #777' : `2.5px solid ${myColor}`,
                        opacity: isFallen ? 0.38 : 1,
                        filter: isFallen ? 'grayscale(100%)' : 'none',
                        WebkitTouchCallout: 'none',
                        WebkitUserSelect: 'none',
                        ...(resolvedPortraitUrl ? { background: '#fff' } : {}),
                      }}
                      onContextMenu={(e) => {
                        if (role === 'dm' && !c.isPc && onTokenContextMenu) {
                          e.preventDefault();
                          e.stopPropagation();
                          clearLongPress();
                          setDraggingId(null);
                          dragPosRef.current = null;
                          dragStartRef.current = null;
                          setDragPreview(null);
                          onTokenContextMenu(c.id);
                        }
                      }}
                      onPointerDown={(e) => {
                        if (boxSelectMode || rulerMode || pointersRef.current.size >= 2) return;
                        e.stopPropagation();
                        if (e.button === 2) return;
                        clearLongPress();
                        longPressFiredRef.current = null;
                        if (role === 'dm' && !c.isPc && onTokenContextMenu) {
                          const pid = e.pointerId;
                          const tid = c.id;
                          longPressStateRef.current = {
                            tokenId: tid,
                            pointerId: pid,
                            startX: e.clientX,
                            startY: e.clientY,
                          };
                          longPressTimerRef.current = window.setTimeout(() => {
                            longPressTimerRef.current = null;
                            longPressStateRef.current = null;
                            longPressFiredRef.current = tid;
                            setDraggingId(null);
                            dragPosRef.current = null;
                            dragStartRef.current = null;
                            setDragPreview(null);
                            onTokenContextMenu(tid);
                          }, 480);
                        }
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
                        if (
                          longPressStateRef.current &&
                          longPressStateRef.current.pointerId === e.pointerId &&
                          Math.hypot(e.clientX - longPressStateRef.current.startX, e.clientY - longPressStateRef.current.startY) > 6
                        ) {
                          clearLongPress();
                        }
                        if (!draggingId && !pinchRef.current) return;
                        e.stopPropagation();
                        handleViewportPointerMove(e as unknown as React.PointerEvent<HTMLDivElement>);
                      }}
                      onPointerUp={(e) => {
                        clearLongPress();
                        if (longPressFiredRef.current === c.id) {
                          longPressFiredRef.current = null;
                          e.stopPropagation();
                          pointersRef.current.delete(e.pointerId);
                          return;
                        }
                        if (!draggingId && !pointersRef.current.has(e.pointerId)) return;
                        e.stopPropagation();
                        handleViewportPointerUp(e as unknown as React.PointerEvent<HTMLDivElement>);
                      }}
                      onPointerCancel={(e) => {
                        clearLongPress();
                        longPressFiredRef.current = null;
                        if (!draggingId && !pointersRef.current.has(e.pointerId)) return;
                        e.stopPropagation();
                        handleViewportPointerUp(e as unknown as React.PointerEvent<HTMLDivElement>);
                      }}
                    >
                      {resolvedPortraitUrl ? (
                        <>
                          <img
                            src={resolvedPortraitUrl}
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
                              filter: isFallen && !c.isPc ? 'grayscale(100%) contrast(1.08) brightness(0.45)' : 'grayscale(100%) contrast(1.06)',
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
                                pointerEvents: 'none',
                              }}
                            >
                              <svg
                                viewBox="0 0 24 24"
                                width={Math.max(14, Math.round(tokPx * 0.56))}
                                height={Math.max(14, Math.round(tokPx * 0.56))}
                                style={{ filter: 'drop-shadow(0 0 1.8px rgba(255,255,255,0.96))' }}
                                aria-label="Abatido"
                              >
                                <path
                                  fill="#09090b"
                                  stroke="#ffffff"
                                  strokeWidth="0.8"
                                  d="M12 2C7.58 2 4 5.42 4 9.65c0 2.72 1.46 5.1 3.68 6.46V19a1 1 0 0 0 1 1h1.1v-2.1h1.22V20h2v-2.1h1.22V20h1.1a1 1 0 0 0 1-1v-2.89C18.54 14.75 20 12.37 20 9.65 20 5.42 16.42 2 12 2Zm-3.15 9.6a1.75 1.75 0 1 1 0-3.5 1.75 1.75 0 0 1 0 3.5Zm3.15 3.1-.95-1.9h1.9l-.95 1.9Zm3.15-3.1a1.75 1.75 0 1 1 0-3.5 1.75 1.75 0 0 1 0 3.5Z"
                                />
                              </svg>
                            </span>
                          )}
                        </>
                      ) : isFallen && !c.isPc ? (
                        <svg
                          viewBox="0 0 24 24"
                          width={Math.max(14, Math.round(tokPx * 0.58))}
                          height={Math.max(14, Math.round(tokPx * 0.58))}
                          style={{ filter: 'drop-shadow(0 0 1.8px rgba(255,255,255,0.96))' }}
                          aria-label="Abatido"
                        >
                          <path
                            fill="#09090b"
                            stroke="#ffffff"
                            strokeWidth="0.8"
                            d="M12 2C7.58 2 4 5.42 4 9.65c0 2.72 1.46 5.1 3.68 6.46V19a1 1 0 0 0 1 1h1.1v-2.1h1.22V20h2v-2.1h1.22V20h1.1a1 1 0 0 0 1-1v-2.89C18.54 14.75 20 12.37 20 9.65 20 5.42 16.42 2 12 2Zm-3.15 9.6a1.75 1.75 0 1 1 0-3.5 1.75 1.75 0 0 1 0 3.5Zm3.15 3.1-.95-1.9h1.9l-.95 1.9Zm3.15-3.1a1.75 1.75 0 1 1 0-3.5 1.75 1.75 0 0 1 0 3.5Z"
                          />
                        </svg>
                      ) : (
                        c.name.slice(0, 3).toUpperCase()
                      )}
                    </div>
                  </div>
                );
              });

              return (
                <>
                  {tokens}
                  {targetIndicator === 'arrows' && targetArrows.length > 0 && (
                    <svg
                      width={boardW}
                      height={boardH}
                      viewBox={`0 0 ${boardW} ${boardH}`}
                      style={{
                        position: 'absolute',
                        left: 0,
                        top: 0,
                        pointerEvents: 'none',
                        zIndex: 42,
                        overflow: 'visible',
                      }}
                    >
                      {targetArrows.map((arrow) => (
                        <g key={arrow.key}>
                          <title>{arrow.title}</title>
                          {/* Dark outer casing for crisp readability over light & dark tiles and token rims */}
                          <path
                            d={arrow.pathD}
                            fill="none"
                            stroke="rgba(0,0,0,0.82)"
                            strokeWidth={outlineW}
                            strokeLinecap="round"
                          />
                          <polygon
                            points={arrow.headPoints}
                            fill={arrow.color}
                            stroke="rgba(0,0,0,0.88)"
                            strokeWidth={Math.max(1.3, strokeW * 0.48)}
                            strokeLinejoin="round"
                          />
                          {/* Colored arrow shaft matching attacking/targeting character */}
                          <path
                            d={arrow.pathD}
                            fill="none"
                            stroke={arrow.color}
                            strokeWidth={strokeW}
                            strokeLinecap="round"
                          />
                        </g>
                      ))}
                    </svg>
                  )}
                </>
              );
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
