import React, { useEffect, useRef, useState } from 'react';
import type { Combatant, FogShape, GridCalibration, MapCollisionShape, MapWallSegment } from '../../types/ose';

interface GridAlignModalProps {
  open: boolean;
  initialMode: 'calibrate' | 'brush' | 'walls';
  calibration: GridCalibration;
  combatants: Combatant[];
  activeMapView?: 'marked' | 'clean';
  onChangeMapView?: (view: 'marked' | 'clean') => void;
  onClose: () => void;
  onSaveCalibration: (nextCal: GridCalibration) => void;
  partyHasLightSource?: boolean;
  onSendSnippetToPlayers: (
    nextCal: GridCalibration,
    croppedSnippet: {
      dataUrl: string;
      cropOffsetX: number;
      cropOffsetY: number;
      cropWidth: number;
      cropHeight: number;
      naturalWidth: number;
      naturalHeight: number;
    } | null
  ) => void;
}

type BoxSampleSize = 1 | 3 | 5;
type BrushTool = 'brush' | 'eraser' | 'rect-brush' | 'rect-eraser' | 'pan';
type WallTool = 'wall-line' | 'col-brush' | 'col-eraser' | 'col-rect' | 'col-circle' | 'pan';
type CalibDragKind = 'handle-tl' | 'handle-br' | 'frame-move' | 'pan';

const GRID_COLORS = ['#00ff88', '#ffffff', '#ffcc00', '#000000'];

const BRUSH_SIZE_OPTIONS = [
  { size: 12, label: 'Fino', barPx: 2 },
  { size: 25, label: 'Medio', barPx: 5 },
  { size: 45, label: 'Grueso', barPx: 9 },
  { size: 70, label: 'Extra', barPx: 14 },
] as const;

const pruneEmptyCollisionShapes = (list: MapCollisionShape[]): MapCollisionShape[] =>
  list.filter((s) => s.type !== 'brush' || (Array.isArray(s.points) && s.points.length > 0));

export const GridAlignModal: React.FC<GridAlignModalProps> = ({
  open,
  initialMode,
  calibration,
  combatants,
  activeMapView = 'marked',
  onChangeMapView,
  onClose,
  onSaveCalibration,
  partyHasLightSource = true,
  onSendSnippetToPlayers,
}) => {
  const [mode, setMode] = useState<'calibrate' | 'brush' | 'walls'>(initialMode);
  const [cal, setCal] = useState<GridCalibration>(calibration);
  const [mapView, setMapView] = useState<'marked' | 'clean'>(activeMapView);

  // Live draggable alignment frame (anchored in image pixels at top-left corner)
  const [boxSample, setBoxSample] = useState<BoxSampleSize>(3);
  const [framePos, setFramePos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);

  // Brush / Fog crop state
  const [brushTool, setBrushTool] = useState<BrushTool>('brush');
  const [brushSize, setBrushSize] = useState<number>(25);
  const [showBrushSizeMenu, setShowBrushSizeMenu] = useState<boolean>(false);
  const [showTokens, setShowTokens] = useState<boolean>(true);
  const [fogShapes, setFogShapes] = useState<FogShape[]>(calibration.fogShapes || []);
  const [activeRect, setActiveRect] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const activeStrokeRef = useRef<{ x: number; y: number; r: number }[] | null>(null);
  const lastStrokeIdRef = useRef<string | null>(null);
  const lastStrokeStartMsRef = useRef<number>(0);

  // Walls & Collision editor state
  const [wallTool, setWallTool] = useState<WallTool>('wall-line');
  const [shapeBlocked, setShapeBlocked] = useState<boolean>(true);
  const [walls, setWalls] = useState<MapWallSegment[]>(calibration.walls || []);
  const [collisionShapes, setCollisionShapes] = useState<MapCollisionShape[]>(calibration.collisionShapes || []);
  const [collisionDefaultBlocked, setCollisionDefaultBlocked] = useState<boolean>(Boolean(calibration.collisionDefaultBlocked));
  const [activeWallLine, setActiveWallLine] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [activeColShape, setActiveColShape] = useState<{ kind: 'rect' | 'circle'; x1: number; y1: number; x2: number; y2: number } | null>(null);
  const activeColStrokeRef = useRef<{ x: number; y: number; r: number }[] | null>(null);
  const lastColStrokeIdRef = useRef<string | null>(null);
  const prevColDefaultBlockedRef = useRef<boolean | null>(null);
  const lastWallHistoryRef = useRef<('wall' | 'shape')[]>([]);

  // Viewport Zoom & Pan (relative to fit-to-container base size)
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [fitSize, setFitSize] = useState<{ w: number; h: number }>({ w: 800, h: 600 });
  const [viewZoom, setViewZoom] = useState<number>(1);
  const [viewPan, setViewPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const viewZoomRef = useRef<number>(1);
  const viewPanRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const fitSizeRef = useRef<{ w: number; h: number }>({ w: 800, h: 600 });
  const calRef = useRef<GridCalibration>(calibration);
  const framePosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Multi-touch pointer tracking for pinch-to-zoom & pan
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{
    startDist: number;
    startZoom: number;
    contentX: number;
    contentY: number;
  } | null>(null);
  const dragRef = useRef<{
    kind: CalibDragKind;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startImgX: number;
    startImgY: number;
    origPanX: number;
    origPanY: number;
    origFrameX: number;
    origFrameY: number;
  } | null>(null);
  const singlePanRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);
  const lastTapRef = useRef<number>(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const playerImgRef = useRef<HTMLImageElement | null>(null);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [playerImgLoaded, setPlayerImgLoaded] = useState(false);

  // Sync refs for smooth pointer math without stale closures
  useEffect(() => {
    viewZoomRef.current = viewZoom;
  }, [viewZoom]);
  useEffect(() => {
    viewPanRef.current = viewPan;
  }, [viewPan]);
  useEffect(() => {
    fitSizeRef.current = fitSize;
  }, [fitSize]);
  useEffect(() => {
    calRef.current = cal;
  }, [cal]);
  useEffect(() => {
    framePosRef.current = framePos;
  }, [framePos]);

  const MIN_ZOOM = 0.5;
  const MAX_ZOOM = 10;

  const clampZoom = (z: number) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));

  const clampPan = (px: number, py: number, z: number) => {
    const container = containerRef.current;
    if (!container) return { x: px, y: py };
    const cw = container.clientWidth || 320;
    const ch = container.clientHeight || 240;
    const sw = fitSizeRef.current.w * z;
    const sh = fitSizeRef.current.h * z;
    const padX = Math.max(48, Math.min(cw * 0.25, 100));
    const padY = Math.max(48, Math.min(ch * 0.25, 100));
    const maxX = Math.max(0, (sw - cw) / 2) + padX;
    const maxY = Math.max(0, (sh - ch) / 2) + padY;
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
    const container = containerRef.current;
    const nextZ = clampZoom(nextZoomRaw);
    const prevZ = viewZoomRef.current;
    const prevP = viewPanRef.current;
    if (!container || Math.abs(nextZ - prevZ) < 0.001) {
      viewZoomRef.current = nextZ;
      setViewZoom(nextZ);
      return;
    }
    const rect = container.getBoundingClientRect();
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

  const recomputeFitSize = (nw: number, nh: number) => {
    const container = containerRef.current;
    const maxW = Math.max(200, (container?.clientWidth || window.innerWidth) - 12);
    const maxH = Math.max(160, (container?.clientHeight || window.innerHeight * 0.72) - 12);
    const scale = Math.min(maxW / Math.max(1, nw), maxH / Math.max(1, nh));
    const next = { w: Math.max(80, Math.round(nw * scale)), h: Math.max(80, Math.round(nh * scale)) };
    fitSizeRef.current = next;
    setFitSize(next);
  };

  const centerFrameInView = (sample: BoxSampleSize = boxSample, targetCal: GridCalibration = calRef.current) => {
    const img = imgRef.current;
    const container = containerRef.current;
    const nw = img?.naturalWidth || targetCal.naturalWidth || 800;
    const nh = img?.naturalHeight || targetCal.naturalHeight || 600;
    const cw = Math.max(8, targetCal.cellWidthPx || 40);
    const ch = Math.max(8, targetCal.lockAspect ? cw : targetCal.cellHeightPx || cw);
    const ox = ((targetCal.originOffsetX % cw) + cw) % cw;
    const oy = ((targetCal.originOffsetY % ch) + ch) % ch;

    // Default to image center, or current viewport center when zoomed in
    let centerX = nw / 2;
    let centerY = nh / 2;
    if (container && canvasRef.current) {
      const crect = container.getBoundingClientRect();
      const brect = canvasRef.current.getBoundingClientRect();
      if (brect.width > 1 && brect.height > 1) {
        const vx = crect.left + crect.width / 2;
        const vy = crect.top + crect.height / 2;
        centerX = Math.max(0, Math.min(nw, ((vx - brect.left) / brect.width) * nw));
        centerY = Math.max(0, Math.min(nh, ((vy - brect.top) / brect.height) * nh));
      }
    }

    const rawLeft = centerX - (sample * cw) / 2;
    const rawTop = centerY - (sample * ch) / 2;
    const col = Math.round((rawLeft - ox) / cw);
    const row = Math.round((rawTop - oy) / ch);
    const snappedX = Math.max(0, Math.min(Math.max(0, nw - cw * sample), ox + col * cw));
    const snappedY = Math.max(0, Math.min(Math.max(0, nh - ch * sample), oy + row * ch));
    const nextPos = { x: snappedX, y: snappedY };
    framePosRef.current = nextPos;
    setFramePos(nextPos);
  };

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setCal({ ...calibration });
      calRef.current = { ...calibration };
      setFogShapes(calibration.fogShapes || []);
      setWalls(calibration.walls || []);
      setCollisionShapes(pruneEmptyCollisionShapes(calibration.collisionShapes || []));
      setCollisionDefaultBlocked(Boolean(calibration.collisionDefaultBlocked));
      lastWallHistoryRef.current = [];
      setActiveRect(null);
      setActiveWallLine(null);
      setActiveColShape(null);
      activeColStrokeRef.current = null;
      lastColStrokeIdRef.current = null;
      prevColDefaultBlockedRef.current = null;
      setShowAdvanced(false);
      pointersRef.current.clear();
      pinchRef.current = null;
      dragRef.current = null;
      singlePanRef.current = null;
      resetView();
    }
  }, [open, initialMode, calibration]);

  useEffect(() => {
    if (!open || !cal.url) return;
    setImgLoaded(false);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgRef.current = img;
      const nw = img.naturalWidth || 800;
      const nh = img.naturalHeight || 600;
      recomputeFitSize(nw, nh);

      setCal((prev) => {
        const nextCw =
          prev.naturalWidth === nw && prev.naturalHeight === nh && prev.cellWidthPx > 0
            ? prev.cellWidthPx
            : Math.max(8, Number(((nw - prev.originOffsetX) / Math.max(2, prev.gridColumns)).toFixed(2)));
        const nextCh = prev.lockAspect
          ? nextCw
          : prev.naturalWidth === nw && prev.naturalHeight === nh && prev.cellHeightPx > 0
          ? prev.cellHeightPx
          : Math.max(8, Number(((nh - prev.originOffsetY) / Math.max(2, prev.gridRows)).toFixed(2)));
        const nextCal: GridCalibration = {
          ...prev,
          naturalWidth: nw,
          naturalHeight: nh,
          cellWidthPx: nextCw,
          cellHeightPx: nextCh,
        };
        calRef.current = nextCal;
        window.requestAnimationFrame(() => centerFrameInView(boxSample, nextCal));
        return nextCal;
      });
      setImgLoaded(true);
    };
    img.src = cal.url;

    // Preload clean player map image if provided so cropped player snippets never expose DM spoilers
    if (cal.playerUrl) {
      setPlayerImgLoaded(false);
      const pImg = new Image();
      pImg.crossOrigin = 'anonymous';
      pImg.onload = () => {
        playerImgRef.current = pImg;
        setPlayerImgLoaded(true);
      };
      pImg.src = cal.playerUrl;
    } else {
      playerImgRef.current = null;
      setPlayerImgLoaded(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, cal.url, cal.playerUrl]);

  useEffect(() => {
    if (open) {
      setMapView(activeMapView);
    }
  }, [open, activeMapView]);

  // Refit base canvas size if screen rotates or resizes
  useEffect(() => {
    if (!open || !imgLoaded || !imgRef.current) return;
    const onResize = () => {
      if (!imgRef.current) return;
      recomputeFitSize(imgRef.current.naturalWidth || 800, imgRef.current.naturalHeight || 600);
    };
    const timer = window.setTimeout(onResize, 60);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, [open, imgLoaded]);

  // Non-passive wheel listener for smooth desktop zoom
  useEffect(() => {
    if (!open) return;
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      zoomAtPoint(viewZoomRef.current * factor, e.clientX, e.clientY);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, imgLoaded]);

  // Redraw canvas whenever state updates
  useEffect(() => {
    if (!open || !imgLoaded || !canvasRef.current || !imgRef.current) return;
    const canvas = canvasRef.current;
    const img = imgRef.current;
    const w = img.naturalWidth || cal.naturalWidth || 800;
    const h = img.naturalHeight || cal.naturalHeight || 600;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Keep line widths and handles crisp and thumb-friendly at any zoom level
    const px = w / Math.max(1, fitSize.w * viewZoom);

    ctx.clearRect(0, 0, w, h);
    const displayImg = mapView === 'clean' && playerImgRef.current ? playerImgRef.current : img;
    ctx.drawImage(displayImg, 0, 0, w, h);

    const cw = Math.max(4, cal.cellWidthPx || 40);
    const ch = Math.max(4, cal.lockAspect ? cw : cal.cellHeightPx || cw);
    const ox = ((cal.originOffsetX % cw) + cw) % cw;
    const oy = ((cal.originOffsetY % ch) + ch) % ch;

    // Draw full grid overlay
    if (cal.showGrid || mode === 'calibrate') {
      ctx.save();
      ctx.strokeStyle = cal.gridColor || '#00ff88';
      ctx.globalAlpha = mode === 'calibrate' ? 0.55 : (cal.gridOpacity ?? 0.35);
      ctx.lineWidth = Math.max(0.5, px * 1.15);
      for (let x = ox; x <= w; x += cw) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = oy; y <= h; y += ch) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Draw live draggable calibration frame + 2 big handles
    if (mode === 'calibrate') {
      const fx = framePos.x;
      const fy = framePos.y;
      const fw = cw * boxSample;
      const fh = ch * boxSample;

      ctx.save();
      // Subtle translucent tint inside the active alignment box
      ctx.fillStyle = 'rgba(0, 255, 136, 0.14)';
      ctx.fillRect(fx, fy, fw, fh);

      // Internal subdivisions
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = Math.max(0.5, px * 1.25);
      ctx.setLineDash([px * 4, px * 3]);
      for (let i = 1; i < boxSample; i++) {
        const sx = fx + (fw * i) / boxSample;
        const sy = fy + (fh * i) / boxSample;
        ctx.beginPath();
        ctx.moveTo(sx, fy);
        ctx.lineTo(sx, fy + fh);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(fx, sy);
        ctx.lineTo(fx + fw, sy);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Bold frame border
      ctx.strokeStyle = '#00ff88';
      ctx.lineWidth = Math.max(1, px * 2.6);
      ctx.strokeRect(fx, fy, fw, fh);

      // Top-left yellow handle (move origin corner)
      const handleR = Math.max(4, px * 13);
      ctx.fillStyle = '#ffeb3b';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = Math.max(1, px * 2.2);
      ctx.beginPath();
      ctx.arc(fx, fy, handleR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Crosshair dot inside yellow handle
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(fx, fy, handleR * 0.25, 0, Math.PI * 2);
      ctx.fill();

      // Bottom-right green handle (resize sample box / cell size)
      ctx.fillStyle = '#00ff88';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = Math.max(1, px * 2.2);
      ctx.beginPath();
      ctx.arc(fx + fw, fy + fh, handleR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Small diagonal arrow glyphs inside green handle
      const a = handleR * 0.36;
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = Math.max(0.9, px * 2);
      ctx.beginPath();
      ctx.moveTo(fx + fw - a, fy + fh - a);
      ctx.lineTo(fx + fw + a, fy + fh + a);
      ctx.stroke();

      ctx.restore();
    }

    // Draw fog mask preview in brush mode
    if (mode === 'brush') {
      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = w;
      maskCanvas.height = h;
      const mctx = maskCanvas.getContext('2d');
      if (mctx) {
        mctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
        mctx.fillRect(0, 0, w, h);

        for (const s of fogShapes) {
          mctx.globalCompositeOperation = s.mode === 'reveal' ? 'destination-out' : 'source-over';
          if (s.mode === 'cover') mctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
          if (s.kind === 'rect') {
            mctx.fillRect(s.x, s.y, s.w || 0, s.h || 0);
          } else if (s.kind === 'brush' && s.points && s.points.length > 0) {
            mctx.lineCap = 'round';
            mctx.lineJoin = 'round';
            mctx.lineWidth = (s.points[0].r || 25) * 2;
            mctx.strokeStyle = 'rgba(0,0,0,1)';
            mctx.beginPath();
            mctx.moveTo(s.points[0].x, s.points[0].y);
            for (let i = 1; i < s.points.length; i++) {
              mctx.lineTo(s.points[i].x, s.points[i].y);
            }
            if (s.points.length === 1) {
              mctx.arc(s.points[0].x, s.points[0].y, s.points[0].r || 25, 0, Math.PI * 2);
              mctx.fill();
            } else {
              mctx.stroke();
            }
          }
        }
        ctx.drawImage(maskCanvas, 0, 0);
      }

      if (activeRect) {
        const rx = Math.min(activeRect.x1, activeRect.x2);
        const ry = Math.min(activeRect.y1, activeRect.y2);
        const rw = Math.abs(activeRect.x2 - activeRect.x1);
        const rh = Math.abs(activeRect.y2 - activeRect.y1);
        ctx.save();
        ctx.strokeStyle = brushTool === 'rect-brush' ? '#00ff88' : '#ff5252';
        ctx.lineWidth = Math.max(1, px * 2);
        ctx.setLineDash([px * 7, px * 4]);
        ctx.strokeRect(rx, ry, rw, rh);
        ctx.restore();
      }
    }

    // Draw walls & collision shapes overlay in walls editing mode
    if (mode === 'walls') {
      // Draw collision shapes layer onto offscreen canvas with opaque color, then composite once at flat alpha
      // so overlapping blocked brush/rect/circle shapes blend seamlessly with zero dark patches or seams.
      const colCanvas = document.createElement('canvas');
      colCanvas.width = w;
      colCanvas.height = h;
      const cctx = colCanvas.getContext('2d');
      if (cctx) {
        const BLOCKED_SOLID = '#dc2626';
        if (collisionDefaultBlocked) {
          cctx.fillStyle = BLOCKED_SOLID;
          cctx.fillRect(0, 0, w, h);
        }
        const drawMaskShape = (
          isBlocked: boolean,
          drawFn: (g: CanvasRenderingContext2D) => void
        ) => {
          cctx.save();
          if (isBlocked) {
            cctx.globalCompositeOperation = 'source-over';
            cctx.fillStyle = BLOCKED_SOLID;
            cctx.strokeStyle = BLOCKED_SOLID;
          } else {
            cctx.globalCompositeOperation = 'destination-out';
            cctx.fillStyle = '#000000';
            cctx.strokeStyle = '#000000';
          }
          drawFn(cctx);
          cctx.restore();
        };
        for (const s of collisionShapes) {
          if (s.type === 'rect') {
            const rx = Math.min(s.x1, s.x2 ?? s.x1);
            const ry = Math.min(s.y1, s.y2 ?? s.y1);
            const rw = Math.abs((s.x2 ?? s.x1) - s.x1);
            const rh = Math.abs((s.y2 ?? s.y1) - s.y1);
            drawMaskShape(s.blocked, (g) => {
              g.fillRect(rx, ry, rw, rh);
            });
          } else if (s.type === 'circle') {
            const r = Math.max(2, s.radius ?? 0);
            drawMaskShape(s.blocked, (g) => {
              g.beginPath();
              g.arc(s.x1, s.y1, r, 0, Math.PI * 2);
              g.fill();
            });
          } else if (s.type === 'brush' && s.points && s.points.length > 0) {
            drawMaskShape(s.blocked, (g) => {
              g.lineCap = 'round';
              g.lineJoin = 'round';
              g.lineWidth = (s.points![0].r || 20) * 2;
              g.beginPath();
              g.moveTo(s.points![0].x, s.points![0].y);
              for (let i = 1; i < s.points!.length; i++) {
                g.lineTo(s.points![i].x, s.points![i].y);
              }
              if (s.points!.length === 1) {
                g.arc(s.points![0].x, s.points![0].y, s.points![0].r || 20, 0, Math.PI * 2);
                g.fill();
              } else {
                g.stroke();
              }
            });
          }
        }
        // Preview in-progress rect/circle directly inside the mask so it blends seamlessly with zero double-alpha
        if (activeColShape) {
          drawMaskShape(shapeBlocked, (g) => {
            if (activeColShape.kind === 'rect') {
              const rx = Math.min(activeColShape.x1, activeColShape.x2);
              const ry = Math.min(activeColShape.y1, activeColShape.y2);
              const rw = Math.abs(activeColShape.x2 - activeColShape.x1);
              const rh = Math.abs(activeColShape.y2 - activeColShape.y1);
              g.fillRect(rx, ry, rw, rh);
            } else {
              const r = Math.hypot(activeColShape.x2 - activeColShape.x1, activeColShape.y2 - activeColShape.y1);
              g.beginPath();
              g.arc(activeColShape.x1, activeColShape.y1, Math.max(2, r), 0, Math.PI * 2);
              g.fill();
            }
          });
        }
        ctx.save();
        ctx.globalAlpha = 0.42;
        ctx.drawImage(colCanvas, 0, 0);
        ctx.restore();
      }

      // Draw wall line segments
      ctx.save();
      ctx.lineCap = 'round';
      for (const wl of walls) {
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = Math.max(2, px * 5.2);
        ctx.beginPath();
        ctx.moveTo(wl.x1, wl.y1);
        ctx.lineTo(wl.x2, wl.y2);
        ctx.stroke();

        ctx.strokeStyle = '#ff9800';
        ctx.lineWidth = Math.max(1.2, px * 3);
        ctx.beginPath();
        ctx.moveTo(wl.x1, wl.y1);
        ctx.lineTo(wl.x2, wl.y2);
        ctx.stroke();

        ctx.fillStyle = '#fff59d';
        const er = Math.max(2, px * 3.2);
        ctx.beginPath();
        ctx.arc(wl.x1, wl.y1, er, 0, Math.PI * 2);
        ctx.arc(wl.x2, wl.y2, er, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Active previews while dragging
      if (activeWallLine) {
        ctx.save();
        ctx.strokeStyle = '#ffeb3b';
        ctx.lineWidth = Math.max(2, px * 3.5);
        ctx.setLineDash([px * 6, px * 3]);
        ctx.beginPath();
        ctx.moveTo(activeWallLine.x1, activeWallLine.y1);
        ctx.lineTo(activeWallLine.x2, activeWallLine.y2);
        ctx.stroke();
        ctx.restore();
      }
      if (activeColShape) {
        ctx.save();
        ctx.strokeStyle = shapeBlocked ? 'rgba(255, 255, 255, 0.75)' : 'rgba(34, 197, 94, 0.9)';
        ctx.lineWidth = Math.max(1.2, px * 1.8);
        ctx.setLineDash([px * 6, px * 4]);
        if (activeColShape.kind === 'rect') {
          const rx = Math.min(activeColShape.x1, activeColShape.x2);
          const ry = Math.min(activeColShape.y1, activeColShape.y2);
          const rw = Math.abs(activeColShape.x2 - activeColShape.x1);
          const rh = Math.abs(activeColShape.y2 - activeColShape.y1);
          ctx.strokeRect(rx, ry, rw, rh);
        } else {
          const r = Math.hypot(activeColShape.x2 - activeColShape.x1, activeColShape.y2 - activeColShape.y1);
          ctx.beginPath();
          ctx.arc(activeColShape.x1, activeColShape.y1, Math.max(2, r), 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Optional tokens overlay in brush or walls mode
    if ((mode === 'brush' || mode === 'walls') && showTokens) {
      for (const c of combatants) {
        if (c.isDead && c.isRevealed === false) continue;
        ctx.save();
        const r = Math.max(12, Math.min(cw, ch) * 0.38);
        ctx.beginPath();
        ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
        ctx.fillStyle = c.isDead ? '#333' : c.isPc ? '#0056b3' : '#b71c1c';
        ctx.fill();
        ctx.lineWidth = Math.max(1, px * 1.5);
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold ${Math.max(10, Math.round(r * 0.75))}px Oswald, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(c.name.slice(0, 3).toUpperCase(), c.x, c.y);
        ctx.restore();
      }
    }
  }, [
    open,
    imgLoaded,
    cal,
    mode,
    framePos,
    boxSample,
    fogShapes,
    activeRect,
    brushTool,
    walls,
    collisionShapes,
    collisionDefaultBlocked,
    activeWallLine,
    activeColShape,
    shapeBlocked,
    showTokens,
    combatants,
    fitSize,
    viewZoom,
    mapView,
    playerImgLoaded,
  ]);

  if (!open) return null;

  const getCanvasCoords = (clientX: number, clientY: number): { x: number; y: number } => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  };

  const getScreenPointFromImg = (imgX: number, imgY: number): { x: number; y: number } => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: rect.left + (imgX / Math.max(1, canvas.width)) * rect.width,
      y: rect.top + (imgY / Math.max(1, canvas.height)) * rect.height,
    };
  };

  const hitTestCalibHandle = (clientX: number, clientY: number): CalibDragKind => {
    const cw = Math.max(4, calRef.current.cellWidthPx || 40);
    const ch = Math.max(4, calRef.current.lockAspect ? cw : calRef.current.cellHeightPx || cw);
    const fp = framePosRef.current;
    const tl = getScreenPointFromImg(fp.x, fp.y);
    const br = getScreenPointFromImg(fp.x + cw * boxSample, fp.y + ch * boxSample);

    const HIT_R = 28; // Generous thumb hit target in screen px
    if (Math.hypot(clientX - tl.x, clientY - tl.y) <= HIT_R) return 'handle-tl';
    if (Math.hypot(clientX - br.x, clientY - br.y) <= HIT_R) return 'handle-br';
    if (clientX >= Math.min(tl.x, br.x) && clientX <= Math.max(tl.x, br.x) && clientY >= Math.min(tl.y, br.y) && clientY <= Math.max(tl.y, br.y)) {
      return 'frame-move';
    }
    return 'pan';
  };

  const cancelActiveToolInteraction = () => {
    dragRef.current = null;
    setActiveRect(null);
    setActiveWallLine(null);
    setActiveColShape(null);
    if (lastColStrokeIdRef.current) {
      const removeColId = lastColStrokeIdRef.current;
      setCollisionShapes((prev) => pruneEmptyCollisionShapes(prev.filter((s) => s.id !== removeColId)));
      if (lastWallHistoryRef.current[lastWallHistoryRef.current.length - 1] === 'shape') {
        lastWallHistoryRef.current.pop();
      }
      if (prevColDefaultBlockedRef.current !== null) {
        setCollisionDefaultBlocked(prevColDefaultBlockedRef.current);
      }
    }
    activeColStrokeRef.current = null;
    lastColStrokeIdRef.current = null;
    prevColDefaultBlockedRef.current = null;
    if (activeStrokeRef.current && lastStrokeIdRef.current) {
      const removeId = lastStrokeIdRef.current;
      setFogShapes((prev) => prev.filter((s) => s.id !== removeId));
    }
    activeStrokeRef.current = null;
    lastStrokeIdRef.current = null;
  };

  const beginPinchIfTwoPointers = () => {
    const pts = Array.from(pointersRef.current.values());
    if (pts.length !== 2 || !containerRef.current) return;
    cancelActiveToolInteraction();
    singlePanRef.current = null;
    const [a, b] = pts;
    const dist = Math.max(12, Math.hypot(b.x - a.x, b.y - a.y));
    const midClientX = (a.x + b.x) / 2;
    const midClientY = (a.y + b.y) / 2;
    const rect = containerRef.current.getBoundingClientRect();
    const startMidX = midClientX - rect.left - rect.width / 2;
    const startMidY = midClientY - rect.top - rect.height / 2;
    const startZoom = viewZoomRef.current;
    const startPan = viewPanRef.current;
    pinchRef.current = {
      startDist: dist,
      startZoom,
      contentX: (startMidX - startPan.x) / startZoom,
      contentY: (startMidY - startPan.y) / startZoom,
    };
  };

  const handleContainerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, input, select, .calib-popover')) return;
    setShowAdvanced(false);
    setShowBrushSizeMenu(false);

    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (pointersRef.current.size === 2) {
      beginPinchIfTwoPointers();
      return;
    }
    if (pointersRef.current.size > 2) return;

    // Middle mouse button always pans
    if (e.button === 1) {
      singlePanRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origPanX: viewPanRef.current.x,
        origPanY: viewPanRef.current.y,
      };
      return;
    }

    if (mode === 'calibrate') {
      const kind = hitTestCalibHandle(e.clientX, e.clientY);
      if (kind === 'pan') {
        // Double-tap empty background resets view
        const now = Date.now();
        if (now - lastTapRef.current < 280) {
          resetView();
          lastTapRef.current = 0;
          return;
        }
        lastTapRef.current = now;
      }
      const pt = getCanvasCoords(e.clientX, e.clientY);
      dragRef.current = {
        kind,
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startImgX: pt.x,
        startImgY: pt.y,
        origPanX: viewPanRef.current.x,
        origPanY: viewPanRef.current.y,
        origFrameX: framePosRef.current.x,
        origFrameY: framePosRef.current.y,
      };
      return;
    }

    // Walls & Collision mode
    if (mode === 'walls') {
      if (wallTool === 'pan' || e.target !== canvasRef.current) {
        singlePanRef.current = {
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          origPanX: viewPanRef.current.x,
          origPanY: viewPanRef.current.y,
        };
        return;
      }
      const pt = getCanvasCoords(e.clientX, e.clientY);
      if (wallTool === 'wall-line') {
        setActiveWallLine({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
      } else if (wallTool === 'col-rect') {
        setActiveColShape({ kind: 'rect', x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
      } else if (wallTool === 'col-circle') {
        setActiveColShape({ kind: 'circle', x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
      } else {
        const isCarve = wallTool === 'col-eraser' ? true : !shapeBlocked;
        prevColDefaultBlockedRef.current = null;
        if (wallTool === 'col-brush' && isCarve && collisionShapes.length === 0 && !collisionDefaultBlocked) {
          prevColDefaultBlockedRef.current = collisionDefaultBlocked;
          setCollisionDefaultBlocked(true);
        }
        const scaledR = Math.max(8, (brushSize / 40) * Math.max(20, cal.cellWidthPx || 40));
        activeColStrokeRef.current = [{ x: pt.x, y: pt.y, r: scaledR }];
        const shapeId = `col_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        lastColStrokeIdRef.current = shapeId;
        lastWallHistoryRef.current.push('shape');
        setCollisionShapes((prev) => [
          ...prev,
          {
            id: shapeId,
            type: 'brush',
            blocked: !isCarve,
            x1: pt.x,
            y1: pt.y,
            points: activeColStrokeRef.current || [],
          },
        ]);
      }
      return;
    }

    // Brush mode
    if (brushTool === 'pan' || e.target !== canvasRef.current) {
      singlePanRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origPanX: viewPanRef.current.x,
        origPanY: viewPanRef.current.y,
      };
      return;
    }

    const pt = getCanvasCoords(e.clientX, e.clientY);
    if (brushTool === 'rect-brush' || brushTool === 'rect-eraser') {
      setActiveRect({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
    } else {
      const scaledR = Math.max(8, (brushSize / 40) * Math.max(20, cal.cellWidthPx || 40));
      activeStrokeRef.current = [{ x: pt.x, y: pt.y, r: scaledR }];
      const strokeId = `fog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      lastStrokeIdRef.current = strokeId;
      lastStrokeStartMsRef.current = Date.now();
      setFogShapes((prev) => [
        ...prev,
        {
          id: strokeId,
          kind: 'brush',
          mode: brushTool === 'brush' ? 'reveal' : 'cover',
          x: pt.x,
          y: pt.y,
          points: activeStrokeRef.current || [],
        },
      ]);
    }
  };

  const handleContainerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Two-finger pinch-to-zoom & pan
    if (pointersRef.current.size >= 2 && pinchRef.current && containerRef.current) {
      const [a, b] = Array.from(pointersRef.current.values());
      const dist = Math.max(12, Math.hypot(b.x - a.x, b.y - a.y));
      const rect = containerRef.current.getBoundingClientRect();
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

    // Single-finger pan (brush pan mode or middle mouse)
    if (singlePanRef.current && singlePanRef.current.pointerId === e.pointerId) {
      const dx = e.clientX - singlePanRef.current.startX;
      const dy = e.clientY - singlePanRef.current.startY;
      const nextPan = clampPan(singlePanRef.current.origPanX + dx, singlePanRef.current.origPanY + dy, viewZoomRef.current);
      viewPanRef.current = nextPan;
      setViewPan(nextPan);
      return;
    }

    // Calibration interactive drag
    if (mode === 'calibrate' && dragRef.current && dragRef.current.pointerId === e.pointerId) {
      const dr = dragRef.current;
      if (dr.kind === 'pan') {
        const dx = e.clientX - dr.startClientX;
        const dy = e.clientY - dr.startClientY;
        const nextPan = clampPan(dr.origPanX + dx, dr.origPanY + dy, viewZoomRef.current);
        viewPanRef.current = nextPan;
        setViewPan(nextPan);
        return;
      }

      const pt = getCanvasCoords(e.clientX, e.clientY);
      const nw = imgRef.current?.naturalWidth || calRef.current.naturalWidth || 800;
      const nh = imgRef.current?.naturalHeight || calRef.current.naturalHeight || 600;

      if (dr.kind === 'handle-tl' || dr.kind === 'frame-move') {
        const dx = pt.x - dr.startImgX;
        const dy = pt.y - dr.startImgY;
        const nextX = Math.max(0, Math.min(nw - 20, dr.origFrameX + dx));
        const nextY = Math.max(0, Math.min(nh - 20, dr.origFrameY + dy));
        const cw = Math.max(8, calRef.current.cellWidthPx || 40);
        const ch = Math.max(8, calRef.current.lockAspect ? cw : calRef.current.cellHeightPx || cw);
        framePosRef.current = { x: nextX, y: nextY };
        setFramePos({ x: nextX, y: nextY });
        setCal((prev) => ({
          ...prev,
          originOffsetX: Number((((nextX % cw) + cw) % cw).toFixed(1)),
          originOffsetY: Number((((nextY % ch) + ch) % ch).toFixed(1)),
          showGrid: true,
        }));
      } else if (dr.kind === 'handle-br') {
        const fp = framePosRef.current;
        const minSize = boxSample * 10;
        const rawW = Math.max(minSize, pt.x - fp.x);
        const rawH = Math.max(minSize, pt.y - fp.y);
        const nextCw = Number(Math.max(8, Math.min(400, rawW / boxSample)).toFixed(2));
        const nextCh = calRef.current.lockAspect
          ? nextCw
          : Number(Math.max(8, Math.min(400, rawH / boxSample)).toFixed(2));
        setCal((prev) => ({
          ...prev,
          cellWidthPx: nextCw,
          cellHeightPx: nextCh,
          originOffsetX: Number((((fp.x % nextCw) + nextCw) % nextCw).toFixed(1)),
          originOffsetY: Number((((fp.y % nextCh) + nextCh) % nextCh).toFixed(1)),
          gridColumns: Math.max(2, Math.round(nw / nextCw)),
          gridRows: Math.max(2, Math.round(nh / nextCh)),
          showGrid: true,
        }));
      }
      return;
    }

    // Walls / Collision or Brush drawing
    const pt = getCanvasCoords(e.clientX, e.clientY);
    if (mode === 'walls') {
      if (activeWallLine) {
        setActiveWallLine((prev) => (prev ? { ...prev, x2: pt.x, y2: pt.y } : null));
      } else if (activeColShape) {
        setActiveColShape((prev) => (prev ? { ...prev, x2: pt.x, y2: pt.y } : null));
      } else if (activeColStrokeRef.current && lastColStrokeIdRef.current) {
        const targetId = lastColStrokeIdRef.current;
        const scaledR = Math.max(8, (brushSize / 40) * Math.max(20, cal.cellWidthPx || 40));
        activeColStrokeRef.current = [...activeColStrokeRef.current, { x: pt.x, y: pt.y, r: scaledR }];
        const nextPts = activeColStrokeRef.current;
        setCollisionShapes((prev) => {
          const idx = prev.findIndex((s) => s.id === targetId);
          if (idx === -1) return prev;
          const copy = [...prev];
          copy[idx] = { ...copy[idx], points: nextPts };
          return copy;
        });
      }
      return;
    }

    if (activeRect) {
      setActiveRect((prev) => (prev ? { ...prev, x2: pt.x, y2: pt.y } : null));
    } else if (activeStrokeRef.current && lastStrokeIdRef.current) {
      const targetId = lastStrokeIdRef.current;
      const scaledR = Math.max(8, (brushSize / 40) * Math.max(20, cal.cellWidthPx || 40));
      activeStrokeRef.current = [...activeStrokeRef.current, { x: pt.x, y: pt.y, r: scaledR }];
      const nextPts = activeStrokeRef.current;
      setFogShapes((prev) => {
        const idx = prev.findIndex((s) => s.id === targetId);
        if (idx === -1) return prev;
        const copy = [...prev];
        copy[idx] = { ...copy[idx], points: nextPts };
        return copy;
      });
    }
  };

  const handleContainerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const wasPinching = pinchRef.current !== null;
    pointersRef.current.delete(e.pointerId);

    if (singlePanRef.current && singlePanRef.current.pointerId === e.pointerId) {
      singlePanRef.current = null;
      return;
    }
    if (dragRef.current && dragRef.current.pointerId === e.pointerId) {
      dragRef.current = null;
      return;
    }
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    if (wasPinching) return;

    if (activeWallLine) {
      const len = Math.hypot(activeWallLine.x2 - activeWallLine.x1, activeWallLine.y2 - activeWallLine.y1);
      const wl = { ...activeWallLine };
      setActiveWallLine(null);
      if (len >= 6) {
        lastWallHistoryRef.current.push('wall');
        setWalls((prev) => [
          ...prev,
          { id: `wall_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, x1: wl.x1, y1: wl.y1, x2: wl.x2, y2: wl.y2 },
        ]);
      }
      return;
    }

    if (activeColShape) {
      const cs = { ...activeColShape };
      setActiveColShape(null);
      if (cs.kind === 'rect') {
        if (Math.abs(cs.x2 - cs.x1) > 4 && Math.abs(cs.y2 - cs.y1) > 4) {
          lastWallHistoryRef.current.push('shape');
          setCollisionShapes((prev) => [
            ...prev,
            {
              id: `col_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              type: 'rect',
              blocked: shapeBlocked,
              x1: cs.x1,
              y1: cs.y1,
              x2: cs.x2,
              y2: cs.y2,
            },
          ]);
        }
      } else {
        const radius = Math.hypot(cs.x2 - cs.x1, cs.y2 - cs.y1);
        if (radius > 4) {
          lastWallHistoryRef.current.push('shape');
          setCollisionShapes((prev) => [
            ...prev,
            {
              id: `col_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              type: 'circle',
              blocked: shapeBlocked,
              x1: cs.x1,
              y1: cs.y1,
              radius,
            },
          ]);
        }
      }
      return;
    }

    if (activeColStrokeRef.current) {
      activeColStrokeRef.current = null;
      lastColStrokeIdRef.current = null;
      prevColDefaultBlockedRef.current = null;
      setCollisionShapes((prev) => pruneEmptyCollisionShapes(prev));
      return;
    }

    if (activeRect) {
      const rx = Math.min(activeRect.x1, activeRect.x2);
      const ry = Math.min(activeRect.y1, activeRect.y2);
      const rw = Math.abs(activeRect.x2 - activeRect.x1);
      const rh = Math.abs(activeRect.y2 - activeRect.y1);
      setActiveRect(null);
      if (rw > 4 && rh > 4) {
        setFogShapes((prev) => [
          ...prev,
          {
            id: `fog_${Date.now()}`,
            kind: 'rect',
            mode: brushTool === 'rect-brush' ? 'reveal' : 'cover',
            x: rx,
            y: ry,
            w: rw,
            h: rh,
          },
        ]);
      }
    }
    activeStrokeRef.current = null;
    lastStrokeIdRef.current = null;
  };

  const handleColsChange = (nextCols: number) => {
    const cols = Math.max(2, Math.min(200, nextCols || 2));
    const w = cal.naturalWidth || 800;
    const h = cal.naturalHeight || 600;
    const cw = w / cols;
    const ch = cal.lockAspect ? cw : cal.cellHeightPx || cw;
    const rows = Math.max(2, Math.round(h / ch));
    const nextCal = {
      ...cal,
      gridColumns: cols,
      gridRows: rows,
      cellWidthPx: Number(cw.toFixed(2)),
      cellHeightPx: Number(ch.toFixed(2)),
    };
    setCal(nextCal);
  };

  const handleRowsChange = (nextRows: number) => {
    const rows = Math.max(2, Math.min(200, nextRows || 2));
    const w = cal.naturalWidth || 800;
    const h = cal.naturalHeight || 600;
    const ch = h / rows;
    const cw = cal.lockAspect ? ch : cal.cellWidthPx || ch;
    const cols = Math.max(2, Math.round(w / cw));
    const nextCal = {
      ...cal,
      gridColumns: cols,
      gridRows: rows,
      cellWidthPx: Number(cw.toFixed(2)),
      cellHeightPx: Number(ch.toFixed(2)),
    };
    setCal(nextCal);
  };

  const buildCroppedSnippet = () => {
    const dmImg = imgRef.current;
    const srcImg = playerImgRef.current || dmImg;
    if (!srcImg || !dmImg || fogShapes.length === 0) return null;
    const w = dmImg.naturalWidth || cal.naturalWidth || 800;
    const h = dmImg.naturalHeight || cal.naturalHeight || 600;
    const srcScaleX = (srcImg.naturalWidth || w) / Math.max(1, w);
    const srcScaleY = (srcImg.naturalHeight || h) / Math.max(1, h);

    let minX = w;
    let minY = h;
    let maxX = 0;
    let maxY = 0;
    let hasReveal = false;

    for (const s of fogShapes) {
      if (s.mode !== 'reveal') continue;
      hasReveal = true;
      if (s.kind === 'rect') {
        minX = Math.min(minX, s.x);
        minY = Math.min(minY, s.y);
        maxX = Math.max(maxX, s.x + (s.w || 0));
        maxY = Math.max(maxY, s.y + (s.h || 0));
      } else if (s.kind === 'brush' && s.points) {
        for (const pt of s.points) {
          const r = pt.r || 25;
          minX = Math.min(minX, pt.x - r);
          minY = Math.min(minY, pt.y - r);
          maxX = Math.max(maxX, pt.x + r);
          maxY = Math.max(maxY, pt.y + r);
        }
      }
    }

    if (!hasReveal || maxX <= minX || maxY <= minY) return null;

    const pad = Math.max(16, Math.round((cal.cellWidthPx || 40) * 0.5));
    const sx = Math.max(0, Math.floor(minX - pad));
    const sy = Math.max(0, Math.floor(minY - pad));
    const ex = Math.min(w, Math.ceil(maxX + pad));
    const ey = Math.min(h, Math.ceil(maxY + pad));
    const sw = Math.max(32, ex - sx);
    const sh = Math.max(32, ey - sy);

    const maxExportEdge = 1280;
    const exportScale = Math.min(1, maxExportEdge / Math.max(sw, sh));
    const outW = Math.max(32, Math.round(sw * exportScale));
    const outH = Math.max(32, Math.round(sh * exportScale));

    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const octx = outCanvas.getContext('2d');
    if (!octx) return null;

    octx.fillStyle = '#141414';
    octx.fillRect(0, 0, outW, outH);

    const mask = document.createElement('canvas');
    mask.width = sw;
    mask.height = sh;
    const mctx = mask.getContext('2d');
    if (!mctx) return null;

    for (const s of fogShapes) {
      mctx.globalCompositeOperation = s.mode === 'reveal' ? 'source-over' : 'destination-out';
      mctx.fillStyle = '#000';
      mctx.strokeStyle = '#000';
      if (s.kind === 'rect') {
        mctx.fillRect(s.x - sx, s.y - sy, s.w || 0, s.h || 0);
      } else if (s.kind === 'brush' && s.points && s.points.length > 0) {
        mctx.lineCap = 'round';
        mctx.lineJoin = 'round';
        mctx.lineWidth = (s.points[0].r || 25) * 2;
        mctx.beginPath();
        mctx.moveTo(s.points[0].x - sx, s.points[0].y - sy);
        for (let i = 1; i < s.points.length; i++) {
          mctx.lineTo(s.points[i].x - sx, s.points[i].y - sy);
        }
        if (s.points.length === 1) {
          mctx.arc(s.points[0].x - sx, s.points[0].y - sy, s.points[0].r || 25, 0, Math.PI * 2);
          mctx.fill();
        } else {
          mctx.stroke();
        }
      }
    }

    const mapLayer = document.createElement('canvas');
    mapLayer.width = sw;
    mapLayer.height = sh;
    const lctx = mapLayer.getContext('2d');
    if (lctx) {
      lctx.drawImage(
        srcImg,
        sx * srcScaleX,
        sy * srcScaleY,
        sw * srcScaleX,
        sh * srcScaleY,
        0,
        0,
        sw,
        sh
      );
      lctx.globalCompositeOperation = 'destination-in';
      lctx.drawImage(mask, 0, 0);
      octx.drawImage(mapLayer, 0, 0, outW, outH);
    }

    return {
      dataUrl: outCanvas.toDataURL('image/webp', 0.8),
      cropOffsetX: sx,
      cropOffsetY: sy,
      cropWidth: sw,
      cropHeight: sh,
      naturalWidth: w,
      naturalHeight: h,
    };
  };

  const toggleCollisionBase = () => {
    const nextDefault = !collisionDefaultBlocked;
    const BASE_RECT_ID = '__col_base_rect__';
    setCollisionShapes((prev) => {
      if (prev.length === 0) return prev;
      const first = prev[0];
      if (first.id === BASE_RECT_ID) {
        if (first.blocked === nextDefault) {
          return prev.slice(1);
        }
        return prev;
      }
      const bw = Math.max(cal.naturalWidth || 0, imgRef.current?.naturalWidth || 0, 4000);
      const bh = Math.max(cal.naturalHeight || 0, imgRef.current?.naturalHeight || 0, 4000);
      return [
        {
          id: BASE_RECT_ID,
          type: 'rect',
          blocked: collisionDefaultBlocked,
          x1: 0,
          y1: 0,
          x2: bw,
          y2: bh,
        },
        ...prev,
      ];
    });
    setCollisionDefaultBlocked(nextDefault);
  };

  const undoLastWallEdit = () => {
    const last = lastWallHistoryRef.current.pop();
    const popShape = (prev: MapCollisionShape[]) => {
      if (prev.length === 0) return prev;
      if (prev[prev.length - 1].id === '__col_base_rect__') return prev;
      return prev.slice(0, -1);
    };
    if (last === 'wall') {
      setWalls((prev) => prev.slice(0, -1));
    } else if (last === 'shape') {
      setCollisionShapes(popShape);
    } else if (walls.length > 0) {
      setWalls((prev) => prev.slice(0, -1));
    } else if (collisionShapes.length > 0) {
      setCollisionShapes(popShape);
    }
  };

  const applyCalibrationAndClose = () => {
    onSaveCalibration({
      ...cal,
      fogShapes,
      walls,
      collisionShapes: pruneEmptyCollisionShapes(collisionShapes),
      collisionDefaultBlocked,
      showGrid: true,
    });
    onClose();
  };

  const applyFogAndSend = () => {
    const nextCal: GridCalibration = {
      ...cal,
      fogShapes,
      walls,
      collisionShapes: pruneEmptyCollisionShapes(collisionShapes),
      collisionDefaultBlocked,
      fogEnabled: fogShapes.length > 0,
    };
    const snippet = buildCroppedSnippet();
    onSendSnippetToPlayers(nextCal, snippet);
    onClose();
  };

  const cycleGridColor = () => {
    const idx = GRID_COLORS.indexOf(cal.gridColor);
    const next = GRID_COLORS[(idx + 1) % GRID_COLORS.length];
    setCal((p) => ({ ...p, gridColor: next }));
  };

  const selectBoxSample = (n: BoxSampleSize) => {
    setBoxSample(n);
    centerFrameInView(n, calRef.current);
  };

  const nudgeOrigin = (dx: number, dy: number) => {
    setFramePos((fp) => ({ x: Math.max(0, fp.x + dx), y: Math.max(0, fp.y + dy) }));
    setCal((p) => ({
      ...p,
      originOffsetX: Number((p.originOffsetX + dx).toFixed(1)),
      originOffsetY: Number((p.originOffsetY + dy).toFixed(1)),
    }));
  };

  return (
    <div id="dm-canvas-modal">
      {/* Ultra-slim top bar */}
      <div className="canvas-top-bar">
        <div className="canvas-btn-group">
          <button
            type="button"
            className={`canvas-btn ${mode === 'calibrate' ? 'active' : ''}`}
            onClick={() => {
              setShowBrushSizeMenu(false);
              setMode('calibrate');
            }}
          >
            Rejilla
          </button>
          <button
            type="button"
            className={`canvas-btn ${mode === 'brush' ? 'active' : ''}`}
            onClick={() => {
              setShowBrushSizeMenu(false);
              setMode('brush');
            }}
          >
            Niebla
          </button>
          <button
            type="button"
            className={`canvas-btn ${mode === 'walls' ? 'active' : ''}`}
            onClick={() => {
              setShowBrushSizeMenu(false);
              setMode('walls');
            }}
          >
            Paredes y Zonas
          </button>
        </div>

        <span className="canvas-dims-badge">
          {mode === 'walls'
            ? `${walls.length} muros · ${collisionShapes.filter((s) => s.id !== '__col_base_rect__').length} zonas`
            : `${cal.gridColumns}×${cal.gridRows}`}
        </span>
        {mode === 'brush' && (cal.lighting || 'lit') === 'dark' && (
          <span
            className="canvas-dims-badge"
            style={{
              background: partyHasLightSource ? '#052e16' : '#7f1d1d',
              color: partyHasLightSource ? '#bbf7d0' : '#fecaca',
              borderColor: partyHasLightSource ? '#22c55e' : '#ef4444',
              fontSize: '0.72rem',
            }}
          >
            {partyHasLightSource ? 'A oscuras · PJ con luz' : 'A oscuras · Sin luz PJ'}
          </span>
        )}

        {cal.playerUrl && (
          <button
            type="button"
            role="switch"
            aria-checked={mapView === 'marked'}
            className="canvas-btn"
            style={{
              background: mapView === 'marked' ? '#991b1b' : '#164e29',
              color: '#fff',
              borderColor: mapView === 'marked' ? '#fca5a5' : '#86efac',
              fontSize: '0.72rem',
              padding: '4px 8px',
            }}
            onClick={() => {
              const next: 'marked' | 'clean' = mapView === 'marked' ? 'clean' : 'marked';
              setMapView(next);
              onChangeMapView?.(next);
            }}
            title="Alternar la imagen de fondo del editor entre la versión con marcas y la versión sin marcas"
          >
            {mapView === 'marked' ? 'Marcas DM' : 'Sin marcas'}
          </button>
        )}

        <button type="button" className="btn-delete" onClick={onClose} aria-label="Cerrar">
          ✕
        </button>
      </div>

      {/* Main interactive viewport */}
      <div
        id="dm-canvas-container"
        ref={containerRef}
        onPointerDown={handleContainerPointerDown}
        onPointerMove={handleContainerPointerMove}
        onPointerUp={handleContainerPointerUp}
        onPointerCancel={handleContainerPointerUp}
        onLostPointerCapture={handleContainerPointerUp}
      >
        {!cal.url ? (
          <div style={{ color: '#fff', fontFamily: 'var(--font-heading)', textAlign: 'center', padding: '16px' }}>
            Carga primero una imagen de mapa en el tablero.
          </div>
        ) : (
          <>
            <canvas
              ref={canvasRef}
              id="dm-canvas-surface"
              style={{
                width: `${fitSize.w}px`,
                height: `${fitSize.h}px`,
                maxWidth: 'none',
                maxHeight: 'none',
                transform: `translate(${viewPan.x}px, ${viewPan.y}px) scale(${viewZoom})`,
                transformOrigin: 'center center',
                cursor:
                  (mode === 'brush' && brushTool !== 'pan') || (mode === 'walls' && wallTool !== 'pan')
                    ? 'crosshair'
                    : 'grab',
              }}
            />

            {/* Compact floating zoom pill */}
            <div className="canvas-zoom-hud">
              <button type="button" className="canvas-btn" onClick={() => zoomAtPoint(viewZoomRef.current / 1.35)} aria-label="Alejar">
                −
              </button>
              <span className="canvas-zoom-label">{Math.round(viewZoom * 100)}%</span>
              <button type="button" className="canvas-btn" onClick={() => zoomAtPoint(viewZoomRef.current * 1.35)} aria-label="Acercar">
                +
              </button>
              <button type="button" className="canvas-btn" onClick={resetView} title="Ajustar mapa completo">
                Ajustar
              </button>
            </div>

            {mode === 'calibrate' && (
              <div className="canvas-touch-hint">
                ● esquina · ● tamaño · arrastra el fondo para mover
              </div>
            )}
            {mode === 'walls' && (
              <div className="canvas-touch-hint">
                Naranja: paredes · Rojo: zona intransitable · Verde: zona transitable (abre huecos)
              </div>
            )}
          </>
        )}
      </div>

      {/* Minimal single-row floating dock */}
      <div className="calib-dock-wrap">
        {/* Optional collapsible advanced popover */}
        {mode === 'calibrate' && showAdvanced && (
          <div className="calib-popover">
            <div className="calib-popover-row">
              <span className="calib-pop-label">Columnas × Filas</span>
              <div className="canvas-btn-group">
                <button type="button" className="canvas-btn" onClick={() => handleColsChange(cal.gridColumns - 1)}>−</button>
                <input
                  type="number"
                  className="canvas-num-input"
                  value={cal.gridColumns}
                  onChange={(e) => handleColsChange(parseInt(e.target.value, 10))}
                />
                <button type="button" className="canvas-btn" onClick={() => handleColsChange(cal.gridColumns + 1)}>+</button>
                <span>×</span>
                <button type="button" className="canvas-btn" onClick={() => handleRowsChange(cal.gridRows - 1)}>−</button>
                <input
                  type="number"
                  className="canvas-num-input"
                  value={cal.gridRows}
                  onChange={(e) => handleRowsChange(parseInt(e.target.value, 10))}
                />
                <button type="button" className="canvas-btn" onClick={() => handleRowsChange(cal.gridRows + 1)}>+</button>
              </div>
            </div>

            <div className="calib-popover-row">
              <span className="calib-pop-label">Ajuste fino (1px)</span>
              <div className="canvas-btn-group">
                <button type="button" className="canvas-btn" onClick={() => nudgeOrigin(-1, 0)}>◀</button>
                <button type="button" className="canvas-btn" onClick={() => nudgeOrigin(1, 0)}>▶</button>
                <button type="button" className="canvas-btn" onClick={() => nudgeOrigin(0, -1)}>▲</button>
                <button type="button" className="canvas-btn" onClick={() => nudgeOrigin(0, 1)}>▼</button>
              </div>
            </div>

            <div className="calib-popover-row">
              <button
                type="button"
                className={`canvas-btn ${cal.lockAspect ? 'active' : ''}`}
                onClick={() =>
                  setCal((p) => ({
                    ...p,
                    lockAspect: !p.lockAspect,
                    cellHeightPx: !p.lockAspect ? p.cellWidthPx : p.cellHeightPx,
                  }))
                }
              >
                1:1 {cal.lockAspect ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                className={`canvas-btn ${cal.snapToGrid ? 'active' : ''}`}
                onClick={() => setCal((p) => ({ ...p, snapToGrid: !p.snapToGrid }))}
              >
                Snap {cal.snapToGrid ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                className="canvas-btn"
                onClick={() => centerFrameInView(boxSample, calRef.current)}
              >
                Traer marco aquí
              </button>
              <button
                type="button"
                className="canvas-btn"
                onClick={() => {
                  const nw = cal.naturalWidth || 800;
                  const nh = cal.naturalHeight || 600;
                  const cw = Number((nw / Math.max(2, cal.gridColumns)).toFixed(2));
                  const ch = cal.lockAspect ? cw : Number((nh / Math.max(2, cal.gridRows)).toFixed(2));
                  const resetCal = { ...cal, originOffsetX: 0, originOffsetY: 0, cellWidthPx: cw, cellHeightPx: ch };
                  setCal(resetCal);
                  centerFrameInView(boxSample, resetCal);
                }}
              >
                Reset
              </button>
            </div>
          </div>
        )}

        <div className="canvas-floating-toolbar">
          {mode === 'calibrate' ? (
            <>
              <div className="canvas-btn-group">
                {([1, 3, 5] as BoxSampleSize[]).map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`canvas-btn ${boxSample === n ? 'active' : ''}`}
                    onClick={() => selectBoxSample(n)}
                  >
                    {n}×{n}
                  </button>
                ))}
                <button
                  type="button"
                  className="canvas-btn"
                  onClick={cycleGridColor}
                  title="Cambiar color de la rejilla"
                  aria-label="Color de rejilla"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  <span
                    style={{
                      width: 11,
                      height: 11,
                      borderRadius: '50%',
                      background: cal.gridColor || '#00ff88',
                      border: '1px solid #999',
                      display: 'inline-block',
                    }}
                  />
                  Color
                </button>
                <button
                  type="button"
                  className={`canvas-btn ${showAdvanced ? 'active' : ''}`}
                  onClick={() => setShowAdvanced((v) => !v)}
                  title="Ajustes avanzados"
                >
                  Ajustes
                </button>
              </div>

              <button type="button" className="canvas-btn canvas-btn-send" onClick={applyCalibrationAndClose}>
                Guardar
              </button>
            </>
          ) : mode === 'walls' ? (
            <>
              <div className="canvas-btn-group">
                <button
                  type="button"
                  className={`canvas-btn ${wallTool === 'wall-line' ? 'active' : ''}`}
                  onClick={() => {
                    setShowBrushSizeMenu(false);
                    setWallTool('wall-line');
                  }}
                  title="Trazar paredes lineales"
                >
                  ╱ Pared
                </button>
                <button
                  type="button"
                  className={`canvas-btn ${wallTool === 'col-brush' ? 'active' : ''}`}
                  onClick={() => {
                    setShowBrushSizeMenu(false);
                    setWallTool('col-brush');
                  }}
                  title="Pincel (zona intransitable o transitable)"
                  aria-label="Pincel"
                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '5px 10px' }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M18.37 2.63 14 7l-1.59-1.59a2 2 0 0 0-2.82 0L8 7l9 9 1.59-1.59a2 2 0 0 0 0-2.82L17 10l4.37-4.37a2.12 2.12 0 1 0-3-3Z" />
                    <path d="M9 8c-2 3-4 3.5-7 4l8 10c2-1 6-5 6-7" />
                    <path d="M14.5 17.5 4.5 15" />
                  </svg>
                </button>
                <button
                  type="button"
                  className={`canvas-btn ${wallTool === 'col-rect' ? 'active' : ''}`}
                  onClick={() => {
                    setShowBrushSizeMenu(false);
                    setWallTool('col-rect');
                  }}
                  title="Rectángulo (zona transitable o intransitable)"
                  aria-label="Rectángulo"
                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '5px 10px' }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="5" width="18" height="14" rx="1.5" />
                  </svg>
                </button>
                <button
                  type="button"
                  className={`canvas-btn ${wallTool === 'col-circle' ? 'active' : ''}`}
                  onClick={() => {
                    setShowBrushSizeMenu(false);
                    setWallTool('col-circle');
                  }}
                  title="Círculo (zona transitable o intransitable)"
                  aria-label="Círculo"
                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '5px 10px' }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <circle cx="12" cy="12" r="8" />
                  </svg>
                </button>
                {(wallTool === 'col-brush' || wallTool === 'col-rect' || wallTool === 'col-circle') && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={!shapeBlocked}
                    className="canvas-btn"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '7px',
                      padding: '4px 10px 4px 7px',
                      background: shapeBlocked ? '#450a0a' : '#052e16',
                      borderColor: shapeBlocked ? '#ef4444' : '#22c55e',
                      color: '#fff',
                      fontWeight: 'bold',
                      borderRadius: '6px',
                    }}
                    onClick={() => {
                      const nextBlocked = !shapeBlocked;
                      setShapeBlocked(nextBlocked);
                      if (wallTool === 'col-brush' && !nextBlocked && collisionShapes.length === 0 && !collisionDefaultBlocked) {
                        setCollisionDefaultBlocked(true);
                      }
                    }}
                    title="Pulsa para cambiar entre pintar zona Intransitable o Transitable"
                  >
                    <span
                      aria-hidden="true"
                      className={`dm-switch-track ${shapeBlocked ? 'is-marked' : 'is-clean'}`}
                      style={{ borderColor: 'rgba(255,255,255,0.45)' }}
                    >
                      <span className="dm-switch-thumb" />
                    </span>
                    <span className="dm-switch-label">{shapeBlocked ? 'Intransitable' : 'Transitable'}</span>
                  </button>
                )}
                <button
                  type="button"
                  role="switch"
                  aria-checked={!collisionDefaultBlocked}
                  className="canvas-btn"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    padding: '4px 10px 4px 7px',
                    background: collisionDefaultBlocked ? '#450a0a' : '#0f291e',
                    borderColor: collisionDefaultBlocked ? '#b91c1c' : '#15803d',
                    color: '#fff',
                    fontWeight: 'bold',
                    borderRadius: '6px',
                  }}
                  onClick={toggleCollisionBase}
                  title="Pulsa para alternar la base del mapa (todo Bloqueado o todo Libre) conservando exactamente las zonas ya pintadas"
                >
                  <span
                    aria-hidden="true"
                    className={`dm-switch-track ${collisionDefaultBlocked ? 'is-marked' : 'is-clean'}`}
                    style={{ borderColor: 'rgba(255,255,255,0.45)' }}
                  >
                    <span className="dm-switch-thumb" />
                  </span>
                  <span className="dm-switch-label">
                    {collisionDefaultBlocked ? 'Base: Bloqueado' : 'Base: Libre'}
                  </span>
                </button>
                <button
                  type="button"
                  className={`canvas-btn ${wallTool === 'pan' ? 'active' : ''}`}
                  onClick={() => {
                    setShowBrushSizeMenu(false);
                    setWallTool('pan');
                  }}
                >
                  Mover
                </button>
              </div>

              <div className="canvas-btn-group">
                {(wallTool === 'col-brush' || wallTool === 'col-eraser') && (() => {
                  const curOpt = BRUSH_SIZE_OPTIONS.find((o) => o.size === brushSize) || BRUSH_SIZE_OPTIONS[1];
                  return (
                    <div style={{ position: 'relative', display: 'inline-flex' }}>
                      <button
                        type="button"
                        className={`canvas-btn ${showBrushSizeMenu ? 'active' : ''}`}
                        onClick={() => setShowBrushSizeMenu((v) => !v)}
                        title={`Grosor del trazo: ${curOpt.label}`}
                        aria-label="Grosor del trazo"
                        aria-expanded={showBrushSizeMenu}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '5px 9px', minWidth: '58px', justifyContent: 'space-between' }}
                      >
                        <span
                          style={{
                            display: 'inline-block',
                            width: '28px',
                            height: `${curOpt.barPx}px`,
                            borderRadius: '999px',
                            background: 'currentColor',
                          }}
                        />
                        <span style={{ fontSize: '0.68rem', lineHeight: 1 }}>▾</span>
                      </button>
                      {showBrushSizeMenu && (
                        <div
                          className="calib-popover"
                          style={{
                            position: 'absolute',
                            bottom: 'calc(100% + 6px)',
                            left: 0,
                            width: '130px',
                            padding: '5px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '4px',
                            zIndex: 30,
                          }}
                        >
                          {BRUSH_SIZE_OPTIONS.map((opt) => {
                            const isSel = brushSize === opt.size;
                            return (
                              <button
                                key={opt.size}
                                type="button"
                                className={`canvas-btn ${isSel ? 'active' : ''}`}
                                onClick={() => {
                                  setBrushSize(opt.size);
                                  setShowBrushSizeMenu(false);
                                }}
                                title={opt.label}
                                aria-label={opt.label}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  width: '100%',
                                  minHeight: '26px',
                                  padding: '4px 8px',
                                }}
                              >
                                <span
                                  style={{
                                    display: 'block',
                                    width: '100%',
                                    height: `${opt.barPx}px`,
                                    borderRadius: '999px',
                                    background: 'currentColor',
                                  }}
                                />
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}
                <button type="button" className={`canvas-btn ${showTokens ? 'active' : ''}`} onClick={() => setShowTokens((v) => !v)}>
                  PJ
                </button>
                <button type="button" className="canvas-btn" onClick={undoLastWallEdit} title="Deshacer último trazo">
                  Deshacer
                </button>
                <button
                  type="button"
                  className="canvas-btn"
                  onClick={() => {
                    setWalls([]);
                    setCollisionShapes([]);
                    setCollisionDefaultBlocked(false);
                    lastWallHistoryRef.current = [];
                  }}
                >
                  Limpiar
                </button>
                <button type="button" className="canvas-btn canvas-btn-send" onClick={applyCalibrationAndClose}>
                  Guardar
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="canvas-btn-group">
                <button
                  type="button"
                  className={`canvas-btn ${brushTool === 'brush' ? 'active' : ''}`}
                  onClick={() => {
                    setShowBrushSizeMenu(false);
                    setBrushTool('brush');
                  }}
                >
                  Revelar
                </button>
                <button
                  type="button"
                  className={`canvas-btn ${brushTool === 'eraser' ? 'active' : ''}`}
                  onClick={() => {
                    setShowBrushSizeMenu(false);
                    setBrushTool('eraser');
                  }}
                >
                  Ocultar
                </button>
                <button
                  type="button"
                  className={`canvas-btn ${brushTool === 'rect-brush' ? 'active' : ''}`}
                  onClick={() => {
                    setShowBrushSizeMenu(false);
                    setBrushTool('rect-brush');
                  }}
                  title="Rectángulo de niebla"
                  aria-label="Rectángulo"
                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '5px 10px' }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="5" width="18" height="14" rx="1.5" />
                  </svg>
                </button>
                <button
                  type="button"
                  className={`canvas-btn ${brushTool === 'pan' ? 'active' : ''}`}
                  onClick={() => {
                    setShowBrushSizeMenu(false);
                    setBrushTool('pan');
                  }}
                >
                  Mover
                </button>
              </div>

              <div className="canvas-btn-group">
                {(() => {
                  const curOpt = BRUSH_SIZE_OPTIONS.find((o) => o.size === brushSize) || BRUSH_SIZE_OPTIONS[1];
                  return (
                    <div style={{ position: 'relative', display: 'inline-flex' }}>
                      <button
                        type="button"
                        className={`canvas-btn ${showBrushSizeMenu ? 'active' : ''}`}
                        onClick={() => setShowBrushSizeMenu((v) => !v)}
                        title={`Grosor del trazo: ${curOpt.label}`}
                        aria-label="Grosor del trazo"
                        aria-expanded={showBrushSizeMenu}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '5px 9px', minWidth: '58px', justifyContent: 'space-between' }}
                      >
                        <span
                          style={{
                            display: 'inline-block',
                            width: '28px',
                            height: `${curOpt.barPx}px`,
                            borderRadius: '999px',
                            background: 'currentColor',
                          }}
                        />
                        <span style={{ fontSize: '0.68rem', lineHeight: 1 }}>▾</span>
                      </button>
                      {showBrushSizeMenu && (
                        <div
                          className="calib-popover"
                          style={{
                            position: 'absolute',
                            bottom: 'calc(100% + 6px)',
                            left: 0,
                            width: '130px',
                            padding: '5px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '4px',
                            zIndex: 30,
                          }}
                        >
                          {BRUSH_SIZE_OPTIONS.map((opt) => {
                            const isSel = brushSize === opt.size;
                            return (
                              <button
                                key={opt.size}
                                type="button"
                                className={`canvas-btn ${isSel ? 'active' : ''}`}
                                onClick={() => {
                                  setBrushSize(opt.size);
                                  setShowBrushSizeMenu(false);
                                }}
                                title={opt.label}
                                aria-label={opt.label}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  width: '100%',
                                  minHeight: '26px',
                                  padding: '4px 8px',
                                }}
                              >
                                <span
                                  style={{
                                    display: 'block',
                                    width: '100%',
                                    height: `${opt.barPx}px`,
                                    borderRadius: '999px',
                                    background: 'currentColor',
                                  }}
                                />
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}
                <button type="button" className={`canvas-btn ${showTokens ? 'active' : ''}`} onClick={() => setShowTokens((v) => !v)}>
                  PJ
                </button>
                <button type="button" className="canvas-btn" onClick={() => setFogShapes([])}>
                  Limpiar
                </button>
                <button type="button" className="canvas-btn canvas-btn-send" onClick={applyFogAndSend}>
                  Enviar
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
