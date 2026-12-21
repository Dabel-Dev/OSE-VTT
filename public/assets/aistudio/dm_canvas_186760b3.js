/* ============================================================
   LIENZO INTERACTIVO: PINCEL Y CALIBRADOR - OSE (v4)
   - Recorte sustituye fondo (Opción A)
   - No reenvío si hay recorte activo
   - Tokens/snap referenciados al recorte
   ============================================================ */

var DMCanvas = (function() {
  let activeMode = null;
  let currentImageSrc = null;
  let imgElement = null;

  let canvas = null;
  let ctx = null;
  let maskCanvas = null;
  let maskCtx = null;

  let isDrawing = false;
  let isPanningMouse = false;
  let isSpacePressed = false;
  let currentTool = 'brush';
  let screenBrushSize = 25;
  let showTokens = true;

  let scale = 1, panX = 0, panY = 0;
  let panStartX = 0, panStartY = 0;

  let isPinching = false;
  let initialPinchDist = 0;
  let initialScale = 1, initialPanX = 0, initialPanY = 0;
  let initialMidX = 0, initialMidY = 0;

  let startX = 0, startY = 0, endX = 0, endY = 0;

  function initDOM() {
    canvas = document.getElementById('dm-canvas-surface');
    if (canvas) {
      ctx = canvas.getContext('2d');
      setupCanvasListeners();
    }
  }

  function getActiveMapImageSrc() {
    const board = document.getElementById('grid-board');
    if (board && board.style.backgroundImage && board.style.backgroundImage !== 'none') {
      const m = board.style.backgroundImage.match(/url\(["']?([^"')]+)["']?\)/);
      if (m && m[1] && !m[1].includes('graphy.png')) return m[1];
    }
    try {
      if (typeof DMCombat !== 'undefined' && DMCombat._getState) {
        const st = DMCombat._getState();
        if (st && st.currentMapCalibration && st.currentMapCalibration.url) return st.currentMapCalibration.url;
      }
    } catch (e) {}
    const mapSelect = document.getElementById('grid-module-maps-select');
    if (mapSelect && mapSelect.value && mapSelect.value.trim() !== '') return mapSelect.value.trim();
    try {
      if (typeof DMModules !== 'undefined' && DMModules._getModuleState) {
        const mod = DMModules._getModuleState();
        if (mod && mod.maps && mod.maps.length > 0 && mod.maps[0].url) return mod.maps[0].url;
      }
    } catch (e) {}
    return null;
  }

  // Comprueba si ya hay un recorte activo en el grid
  function hasActiveCrop() {
    try {
      if (typeof DMCombat !== 'undefined' && DMCombat._getState) {
        const st = DMCombat._getState();
        return !!(st && st.currentGridSnippetMeta && st.currentGridSnippetUrl);
      }
    } catch (e) {}
    return false;
  }

  function openBrushCropper(imageSrc) {
    if (!imageSrc) imageSrc = getActiveMapImageSrc();
    if (!imageSrc) { alert('Primero carga un mapa con "Cargar JPG" o desde el módulo.'); return; }

    // Regla: si hay un recorte activo, no se reenvía. Hay que reencuadrar.
    // Se avisa al DM y se abre el cropper sobre la imagen original para
    // que pueda hacer un recorte NUEVO (más grande o distinto).
    if (hasActiveCrop()) {
      const ok = confirm('Ya hay un recorte activo en el grid.\n\n¿Reencuadrar y reemplazarlo por uno nuevo?');
      if (!ok) return;
    }

    activeMode = 'brush';
    currentImageSrc = imageSrc;
    const t = document.getElementById('dm-canvas-title');
    if (t) t.innerText = 'PINCEL — Rueda: zoom | Botón der: mover | Botón izq: pintar';
    const bt = document.getElementById('dm-canvas-brush-tools');
    const ct = document.getElementById('dm-canvas-calib-tools');
    if (bt) bt.style.display = 'flex';
    if (ct) ct.style.display = 'none';
    loadImageToCanvas(imageSrc);
  }

  function openGridCalibrator(imageSrc) {
    if (!imageSrc) imageSrc = getActiveMapImageSrc();
    activeMode = 'calibrate';
    currentImageSrc = imageSrc || null;
    const t = document.getElementById('dm-canvas-title');
    if (t) t.innerText = imageSrc
      ? 'CALIBRAR — Arrastra un recuadro que cubra 3×3 casillas del mapa'
      : 'CALIBRAR — Carga un mapa antes o ajusta la cuadrícula manualmente';
    const bt = document.getElementById('dm-canvas-brush-tools');
    const ct = document.getElementById('dm-canvas-calib-tools');
    if (bt) bt.style.display = 'none';
    if (ct) ct.style.display = 'flex';
    loadImageToCanvas(imageSrc);
  }

  function loadImageToCanvas(src) {
    if (!src) {
      imgElement = { naturalWidth: 1200, naturalHeight: 800, width: 1200, height: 800, _blank: true };
      document.getElementById('dm-canvas-modal').style.display = 'flex';
      setupCanvasDimensions();
      resetViewTransform();
      resetCanvasState();
      renderView();
      return;
    }
    imgElement = new Image();
    imgElement.crossOrigin = 'anonymous';
    imgElement.onload = function() {
      document.getElementById('dm-canvas-modal').style.display = 'flex';
      setupCanvasDimensions();
      resetViewTransform();
      resetCanvasState();
      renderView();
    };
    imgElement.onerror = function() { alert('No se pudo cargar la imagen del mapa.'); };
    imgElement.src = src;
  }

  function setupCanvasDimensions() {
    if (!canvas || !imgElement) return;
    const container = document.getElementById('dm-canvas-container');
    const displayW = container ? container.clientWidth : window.innerWidth * 0.95;
    const displayH = container ? container.clientHeight : window.innerHeight * 0.78;

    canvas.style.width = displayW + 'px';
    canvas.style.height = displayH + 'px';
    canvas.width = displayW;
    canvas.height = displayH;

    if (!maskCanvas) maskCanvas = document.createElement('canvas');
    maskCanvas.width = imgElement.naturalWidth || imgElement.width;
    maskCanvas.height = imgElement.naturalHeight || imgElement.height;
    maskCtx = maskCanvas.getContext('2d');
  }

  function resetViewTransform() {
    if (!canvas || !imgElement) return;
    const imgW = imgElement.naturalWidth || imgElement.width;
    const imgH = imgElement.naturalHeight || imgElement.height;
    scale = Math.min(canvas.width / imgW, canvas.height / imgH, 1);
    panX = (canvas.width - imgW * scale) / 2;
    panY = (canvas.height - imgH * scale) / 2;
  }

  function resetCanvasState() {
    isDrawing = false; isPinching = false; isPanningMouse = false; isSpacePressed = false;
    currentTool = 'brush'; screenBrushSize = 25;
    startX = 0; startY = 0; endX = 0; endY = 0;
    if (maskCtx) maskCtx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
    updateToolButtonsUI();
    updateTokensButtonUI();
  }

  function closeCanvasModal() {
    const m = document.getElementById('dm-canvas-modal');
    if (m) m.style.display = 'none';
    activeMode = null; isDrawing = false; isPinching = false; isPanningMouse = false;
  }

  function setTool(toolName) { currentTool = toolName; updateToolButtonsUI(); }
  function setBrushSize(sizePx) { screenBrushSize = sizePx; updateToolButtonsUI(); }
  function toggleShowTokens() { showTokens = !showTokens; updateTokensButtonUI(); renderView(); }

  function updateTokensButtonUI() {
    const btn = document.getElementById('btn-toggle-tokens');
    if (!btn) return;
    btn.classList.toggle('active', showTokens);
    btn.innerText = showTokens ? 'Tokens: ON' : 'Tokens: OFF';
  }

  function clearDrawing() {
    if (maskCtx) maskCtx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
    startX = 0; startY = 0; endX = 0; endY = 0;
    renderView();
  }

  function resetView() { resetViewTransform(); renderView(); }
  function zoomButton(factor) { zoomAtPoint(canvas.width / 2, canvas.height / 2, factor); }

  function updateToolButtonsUI() {
    ['brush', 'eraser', 'rect-brush', 'rect-eraser'].forEach(t => {
      const el = document.getElementById('btn-tool-' + t);
      if (el) el.classList.toggle('active', currentTool === t);
    });
    [12, 25, 45].forEach(s => {
      const el = document.getElementById('btn-size-' + s);
      if (el) el.classList.toggle('active', screenBrushSize === s);
    });
  }

  function setupCanvasListeners() {
    if (!canvas) return;
    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    canvas.addEventListener('wheel', onMouseWheel, { passive: false });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd);
    canvas.addEventListener('touchcancel', onTouchEnd);
  }

  function onKeyDown(e) {
    const m = document.getElementById('dm-canvas-modal');
    if (!m || m.style.display !== 'flex') return;
    if (e.code === 'Space') { isSpacePressed = true; canvas.style.cursor = 'grab'; }
  }
  function onKeyUp(e) {
    if (e.code === 'Space') { isSpacePressed = false; canvas.style.cursor = 'crosshair'; }
  }

  function screenToImageCoords(screenX, screenY) {
    const rect = canvas.getBoundingClientRect();
    const canvasX = (screenX - rect.left) * (canvas.width / rect.width);
    const canvasY = (screenY - rect.top)  * (canvas.height / rect.height);
    return {
      x: (canvasX - panX) / scale,
      y: (canvasY - panY) / scale
    };
  }

  function onMouseDown(e) {
    const m = document.getElementById('dm-canvas-modal');
    if (!m || m.style.display !== 'flex') return;
    if (e.button === 2 || e.button === 1 || isSpacePressed) {
      isPanningMouse = true;
      panStartX = e.clientX - panX;
      panStartY = e.clientY - panY;
      canvas.style.cursor = 'grabbing';
      return;
    }
    if (e.button === 0) {
      const coords = screenToImageCoords(e.clientX, e.clientY);
      handlePointerStart(coords.x, coords.y);
    }
  }

  function onMouseMove(e) {
    const m = document.getElementById('dm-canvas-modal');
    if (!m || m.style.display !== 'flex') return;
    if (isPanningMouse) {
      panX = (e.clientX - panStartX) * 1;
      panY = (e.clientY - panStartY) * 1;
      renderView();
      return;
    }
    if (isDrawing) {
      const c = screenToImageCoords(e.clientX, e.clientY);
      handlePointerMove(c.x, c.y);
    }
  }

  function onMouseUp() {
    if (isPanningMouse) { isPanningMouse = false; canvas.style.cursor = 'crosshair'; }
    if (isDrawing) handlePointerEnd();
  }

  function onMouseWheel(e) {
    const m = document.getElementById('dm-canvas-modal');
    if (!m || m.style.display !== 'flex') return;
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const canvasX = (e.clientX - rect.left) * (canvas.width / rect.width);
    const canvasY = (e.clientY - rect.top)  * (canvas.height / rect.height);
    const factor = e.deltaY < 0 ? 1.15 : 0.85;
    zoomAtPoint(canvasX, canvasY, factor);
  }

  function zoomAtPoint(centerX, centerY, factor) {
    const newScale = Math.max(0.15, Math.min(10, scale * factor));
    panX = centerX - (centerX - panX) * (newScale / scale);
    panY = centerY - (centerY - panY) * (newScale / scale);
    scale = newScale;
    renderView();
  }

  function onTouchStart(e) {
    const m = document.getElementById('dm-canvas-modal');
    if (!m || m.style.display !== 'flex') return;
    e.preventDefault();
    if (e.touches.length === 2) {
      isDrawing = false; isPinching = true;
      const t1 = e.touches[0], t2 = e.touches[1];
      initialPinchDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      initialScale = scale; initialPanX = panX; initialPanY = panY;
      const rect = canvas.getBoundingClientRect();
      const midX = ((t1.clientX + t2.clientX) / 2 - rect.left) * (canvas.width / rect.width);
      const midY = ((t1.clientY + t2.clientY) / 2 - rect.top)  * (canvas.height / rect.height);
      initialMidX = midX; initialMidY = midY;
    } else if (e.touches.length === 1) {
      const t = e.touches[0];
      const c = screenToImageCoords(t.clientX, t.clientY);
      handlePointerStart(c.x, c.y);
    }
  }

  function onTouchMove(e) {
    const m = document.getElementById('dm-canvas-modal');
    if (!m || m.style.display !== 'flex') return;
    e.preventDefault();
    if (e.touches.length === 2 && isPinching) {
      const t1 = e.touches[0], t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      if (initialPinchDist > 0) {
        const factor = dist / initialPinchDist;
        const newScale = Math.max(0.15, Math.min(10, initialScale * factor));
        const rect = canvas.getBoundingClientRect();
        const curMidX = ((t1.clientX + t2.clientX) / 2 - rect.left) * (canvas.width / rect.width);
        const curMidY = ((t1.clientY + t2.clientY) / 2 - rect.top)  * (canvas.height / rect.height);
        panX = curMidX - (initialMidX - initialPanX) * (newScale / initialScale);
        panY = curMidY - (initialMidY - initialPanY) * (newScale / initialScale);
        scale = newScale;
        renderView();
      }
    } else if (e.touches.length === 1 && isDrawing) {
      const t = e.touches[0];
      const c = screenToImageCoords(t.clientX, t.clientY);
      handlePointerMove(c.x, c.y);
    }
  }

  function onTouchEnd(e) {
    if (e.touches.length === 0) {
      if (isDrawing) handlePointerEnd();
      isPinching = false; initialPinchDist = 0;
    }
  }

  function handlePointerStart(imgX, imgY) {
    isDrawing = true;
    if (activeMode === 'brush') {
      if (currentTool === 'brush' || currentTool === 'eraser') {
        drawBrushPoint(imgX, imgY);
      } else if (currentTool === 'rect-brush' || currentTool === 'rect-eraser') {
        startX = imgX; startY = imgY; endX = imgX; endY = imgY;
      }
    } else if (activeMode === 'calibrate') {
      startX = imgX; startY = imgY; endX = imgX; endY = imgY;
    }
    renderView();
  }

  function handlePointerMove(imgX, imgY) {
    if (activeMode === 'brush') {
      if (currentTool === 'brush' || currentTool === 'eraser') {
        drawBrushPoint(imgX, imgY);
      } else if (currentTool === 'rect-brush' || currentTool === 'rect-eraser') {
        endX = imgX; endY = imgY;
      }
    } else if (activeMode === 'calibrate') {
      endX = imgX; endY = imgY;
    }
    renderView();
  }

  function handlePointerEnd() {
    if (activeMode === 'brush' && (currentTool === 'rect-brush' || currentTool === 'rect-eraser')) {
      const x1 = Math.min(startX, endX);
      const y1 = Math.min(startY, endY);
      const w = Math.abs(endX - startX);
      const h = Math.abs(endY - startY);
      if (w > 2 && h > 2) {
        maskCtx.globalCompositeOperation = (currentTool === 'rect-brush') ? 'source-over' : 'destination-out';
        maskCtx.fillStyle = '#ffffff';
        maskCtx.fillRect(x1, y1, w, h);
      }
      startX = startY = endX = endY = 0;
    }
    isDrawing = false;
    renderView();
  }

  function drawBrushPoint(imgX, imgY) {
    if (!maskCtx) return;
    const r = (screenBrushSize / 2) / scale;
    maskCtx.lineCap = 'round'; maskCtx.lineJoin = 'round';
    if (currentTool === 'brush') {
      maskCtx.globalCompositeOperation = 'source-over';
      maskCtx.fillStyle = '#ffffff';
      maskCtx.beginPath(); maskCtx.arc(imgX, imgY, r, 0, Math.PI * 2); maskCtx.fill();
    } else if (currentTool === 'eraser') {
      maskCtx.globalCompositeOperation = 'destination-out';
      maskCtx.beginPath(); maskCtx.arc(imgX, imgY, r, 0, Math.PI * 2); maskCtx.fill();
    }
  }

  function renderView() {
    if (!ctx || !imgElement) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#141414';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(panX, panY);
    ctx.scale(scale, scale);

    const imgW = imgElement.naturalWidth || imgElement.width;
    const imgH = imgElement.naturalHeight || imgElement.height;

    if (!imgElement._blank) {
      ctx.drawImage(imgElement, 0, 0, imgW, imgH);
    } else {
      ctx.fillStyle = '#333';
      ctx.fillRect(0, 0, imgW, imgH);
      ctx.fillStyle = '#999';
      ctx.font = '40px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('(Sin mapa cargado)', imgW / 2, imgH / 2);
    }

    if (activeMode === 'brush') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.68)';
      ctx.fillRect(0, 0, imgW, imgH);

      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = imgW; tempCanvas.height = imgH;
      const tCtx = tempCanvas.getContext('2d');
      tCtx.drawImage(imgElement, 0, 0, imgW, imgH);
      tCtx.globalCompositeOperation = 'destination-in';
      tCtx.drawImage(maskCanvas, 0, 0);
      ctx.drawImage(tempCanvas, 0, 0);

      ctx.globalAlpha = 0.25;
      ctx.drawImage(maskCanvas, 0, 0);
      ctx.globalAlpha = 1;

      if (isDrawing && (currentTool === 'rect-brush' || currentTool === 'rect-eraser')) {
        const x1 = Math.min(startX, endX);
        const y1 = Math.min(startY, endY);
        const w = Math.abs(endX - startX);
        const h = Math.abs(endY - startY);
        ctx.strokeStyle = (currentTool === 'rect-brush') ? '#00ff00' : '#ff4444';
        ctx.lineWidth = Math.max(1, 2 / scale);
        ctx.setLineDash([6 / scale, 4 / scale]);
        ctx.strokeRect(x1, y1, w, h);
        ctx.setLineDash([]);
      }

      if (showTokens) drawTokensOverlay(imgW, imgH);
    } else if (activeMode === 'calibrate') {
      const x1 = Math.min(startX, endX);
      const y1 = Math.min(startY, endY);
      const w = Math.abs(endX - startX);
      const h = Math.abs(endY - startY);
      ctx.strokeStyle = '#ffff00';
      ctx.lineWidth = Math.max(1.5, 3 / scale);
      ctx.strokeRect(x1, y1, w, h);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = Math.max(1, 1.5 / scale);
      for (let i = 1; i < 3; i++) {
        ctx.beginPath(); ctx.moveTo(x1 + (w / 3) * i, y1); ctx.lineTo(x1 + (w / 3) * i, y1 + h); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x1, y1 + (h / 3) * i); ctx.lineTo(x1 + w, y1 + (h / 3) * i); ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawTokensOverlay(imgW, imgH) {
    try {
      if (typeof DMCombat === 'undefined' || !DMCombat.getTokensForCanvasOverlay) return;
      const data = DMCombat.getTokensForCanvasOverlay();
      if (!data || !data.mapWidthPx) return;
      const sX = imgW / data.mapWidthPx, sY = imgH / data.mapHeightPx;
      const r = Math.max(imgW, imgH) * 0.014;
      data.tokens.forEach(t => {
        const x = t.x * sX, y = t.y * sY;
        ctx.beginPath();
        ctx.fillStyle = t.isPc ? 'rgba(0,86,179,0.9)' : 'rgba(183,28,28,0.9)';
        ctx.strokeStyle = '#000';
        ctx.lineWidth = Math.max(1, 2 / scale);
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.font = `bold ${Math.max(9, Math.round(r * 1.05))}px sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText((t.name || '').substring(0, 3).toUpperCase(), x, y);
      });
    } catch (e) {}
  }

  // Envía el recorte al grid y al jugador. Usa las coordenadas REALES del
  // recorte dentro de la imagen original para que el snap y los tokens se
  // calculen sobre ese recorte, no sobre el fondo entero.
  function sendCroppedSnippetToPlayers() {
    if (!maskCanvas || !imgElement) return;
    const imgW = maskCanvas.width, imgH = maskCanvas.height;
    const mData = maskCtx.getImageData(0, 0, imgW, imgH).data;
    let minX = imgW, minY = imgH, maxX = 0, maxY = 0, hasPainted = false;
    for (let y = 0; y < imgH; y++) {
      for (let x = 0; x < imgW; x++) {
        if (mData[(y * imgW + x) * 4 + 3] > 10) {
          hasPainted = true;
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
    }
    if (!hasPainted) { alert('No has pintado ninguna zona.'); return; }

    const pad = 15;
    minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
    maxX = Math.min(imgW, maxX + pad); maxY = Math.min(imgH, maxY + pad);
    const cropW = maxX - minX, cropH = maxY - minY;

    const outCanvas = document.createElement('canvas');
    outCanvas.width = cropW; outCanvas.height = cropH;
    const oCtx = outCanvas.getContext('2d');
    oCtx.fillStyle = '#000'; oCtx.fillRect(0, 0, cropW, cropH);
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = imgW; tempCanvas.height = imgH;
    const tCtx = tempCanvas.getContext('2d');
    tCtx.drawImage(imgElement, 0, 0, imgW, imgH);
    tCtx.globalCompositeOperation = 'destination-in';
    tCtx.drawImage(maskCanvas, 0, 0);
    oCtx.drawImage(tempCanvas, minX, minY, cropW, cropH, 0, 0, cropW, cropH);

    const b64 = outCanvas.toDataURL('image/jpeg', 0.85);

    // Meta con las coordenadas del recorte dentro de la imagen original.
    // El grid usará esto para saber cuál es la región visible y ajustar
    // el snap y el tamaño de los tokens a ESA región.
    const meta = {
      cropMinX: minX,
      cropMinY: minY,
      cropWidth: cropW,
      cropHeight: cropH,
      originalImageWidth: imgW,
      originalImageHeight: imgH
    };

    try {
      if (typeof DMNetwork !== 'undefined' && DMNetwork.sendPresetHandout) DMNetwork.sendPresetHandout('Plano de la zona', b64);
      if (typeof DMCombat !== 'undefined' && DMCombat.setGridSnippetUrl) DMCombat.setGridSnippetUrl(b64, meta);
      if (typeof DMApp !== 'undefined') DMApp.updateLiveHUD('Plano enviado.', 'success');
    } catch (e) {}

    closeCanvasModal();
  }

  function applyGridCalibration() {
    const x1 = Math.min(startX, endX);
    const y1 = Math.min(startY, endY);
    const w = Math.abs(endX - startX);
    const h = Math.abs(endY - startY);

    if (w < 12 || h < 12) {
      alert('Arrastra con el ratón o el dedo un recuadro que cubra EXACTAMENTE 3×3 casillas del mapa.');
      return;
    }

    const imgCellPx = (w / 3 + h / 3) / 2;
    const imgW = imgElement.naturalWidth || imgElement.width;
    const imgH = imgElement.naturalHeight || imgElement.height;

    const gridColumns = Math.max(2, Math.round(imgW / imgCellPx));
    const gridRows = Math.max(2, Math.round(imgH / imgCellPx));

    try {
      if (typeof DMCombat !== 'undefined' && DMCombat.applyMapCalibration && currentImageSrc) {
        DMCombat.applyMapCalibration(currentImageSrc, gridColumns, gridRows);
      }
      if (typeof DMApp !== 'undefined') {
        DMApp.logEvent('[CALIBRACIÓN] Cuadrícula: ' + gridColumns + ' × ' + gridRows + ' casillas.', 'sys-msg');
        DMApp.updateLiveHUD('Cuadrícula calibrada: ' + gridColumns + '×' + gridRows, 'success');
      }
      alert('Cuadrícula calibrada: ' + gridColumns + ' × ' + gridRows + ' casillas.');
    } catch (e) {
      alert('Error al aplicar la calibración: ' + e.message);
    }

    closeCanvasModal();
  }

  window.addEventListener('DOMContentLoaded', function() { initDOM(); });

  return {
    openBrushCropper, openGridCalibrator, closeCanvasModal, setTool, setBrushSize,
    toggleShowTokens, clearDrawing, resetView, zoomButton, sendCroppedSnippetToPlayers, applyGridCalibration,
    hasActiveCrop
  };
})();

window.DMCanvas = DMCanvas;