/**
 * Moteur de rendu et d'interaction du canvas Pixel War.
 * Gère un buffer hors-écran 1:1 pour la netteté et l'export PNG,
 * le rendu du masque modèle (calque ou points guides), le zoom centré sur
 * le curseur, le déplacement, la grille et la surbrillance de la case.
 */
(function (global) {
  'use strict';

  const PixelWar = (global.PixelWar = global.PixelWar || {});
  const Config = PixelWar.Config;

  let canvasEl = null;
  let ctx = null;
  let bufferCanvas = null;
  let bufferCtx = null;
  let backdropPattern = null;

  const state = {
    scale: 8,
    offsetX: 0,
    offsetY: 0,
    viewportWidth: 0,
    viewportHeight: 0,
    showGrid: true,
    tool: 'draw', // 'draw' | 'pipette' | 'move-mask'
    selectedColor: Config.PALETTE[0],
    hoverX: null,
    hoverY: null,
    isPanning: false,
    isPainting: false,
    isMovingMask: false,
    maskDragStartGridX: 0,
    maskDragStartGridY: 0,
    maskOriginX: 0,
    maskOriginY: 0,
    spacePressed: false,
    panStartX: 0,
    panStartY: 0,
    panOriginX: 0,
    panOriginY: 0,
    lastPaintedKey: null,
    rafId: null
  };

  let callbacks = {
    onPlacePixel: () => false,
    onPickColor: () => {},
    onHoverCell: () => {},
    onMoveMask: () => {},
    onZoomChange: () => {}
  };

  function isEditableTarget(target) {
    if (!target) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  function scheduleRender() {
    if (state.rafId !== null) return;
    state.rafId = global.requestAnimationFrame(() => {
      state.rafId = null;
      render();
    });
  }

  function buildBackdropPattern() {
    if (backdropPattern || !global.document) return backdropPattern;
    const tile = global.document.createElement('canvas');
    tile.width = 24;
    tile.height = 24;
    const tctx = tile.getContext('2d');
    tctx.fillStyle = '#16151c';
    tctx.fillRect(0, 0, 24, 24);
    tctx.fillStyle = 'rgba(243, 238, 228, 0.08)';
    tctx.fillRect(11, 11, 2, 2);
    backdropPattern = ctx.createPattern(tile, 'repeat');
    return backdropPattern;
  }

  function resizeViewport() {
    if (!canvasEl) return;
    const dpr = global.devicePixelRatio || 1;
    state.viewportWidth = global.innerWidth;
    state.viewportHeight = global.innerHeight;
    canvasEl.width = Math.max(1, Math.floor(state.viewportWidth * dpr));
    canvasEl.height = Math.max(1, Math.floor(state.viewportHeight * dpr));
    canvasEl.style.width = `${state.viewportWidth}px`;
    canvasEl.style.height = `${state.viewportHeight}px`;
    scheduleRender();
  }

  function clientToGridFloat(clientX, clientY) {
    const rect = canvasEl.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: Math.floor((sx - state.offsetX) / state.scale),
      y: Math.floor((sy - state.offsetY) / state.scale)
    };
  }

  function screenToGrid(clientX, clientY) {
    const cell = clientToGridFloat(clientX, clientY);
    if (cell.x < 0 || cell.x >= Config.GRID_WIDTH || cell.y < 0 || cell.y >= Config.GRID_HEIGHT) {
      return null;
    }
    return cell;
  }

  function updateHoverFromEvent(e) {
    const cell = screenToGrid(e.clientX, e.clientY);
    const nextX = cell ? cell.x : null;
    const nextY = cell ? cell.y : null;

    if (nextX !== state.hoverX || nextY !== state.hoverY) {
      state.hoverX = nextX;
      state.hoverY = nextY;
      callbacks.onHoverCell(nextX, nextY);
      scheduleRender();
    }
    return cell;
  }

  function updateCursor() {
    if (!canvasEl) return;
    if (state.isPanning) {
      canvasEl.style.cursor = 'grabbing';
    } else if (state.spacePressed) {
      canvasEl.style.cursor = 'grab';
    } else if (state.tool === 'move-mask') {
      canvasEl.style.cursor = 'move';
    } else if (state.tool === 'pipette') {
      canvasEl.style.cursor = 'copy';
    } else {
      canvasEl.style.cursor = 'crosshair';
    }
  }

  function paintCell(cell) {
    if (!cell) return false;
    const key = `${cell.x},${cell.y}`;
    if (state.lastPaintedKey === key) return true;
    state.lastPaintedKey = key;
    return Boolean(callbacks.onPlacePixel(cell.x, cell.y));
  }

  function rgbToHex(r, g, b) {
    const toHex = (v) => v.toString(16).padStart(2, '0').toUpperCase();
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  function getPixelColor(x, y) {
    if (x < 0 || x >= Config.GRID_WIDTH || y < 0 || y >= Config.GRID_HEIGHT) {
      return Config.DEFAULT_COLOR;
    }
    const data = bufferCtx.getImageData(x, y, 1, 1).data;
    return rgbToHex(data[0], data[1], data[2]);
  }

  function renderMask(mask) {
    if (!mask) return;

    const clipX = state.offsetX;
    const clipY = state.offsetY;
    const clipW = Config.GRID_WIDTH * state.scale;
    const clipH = Config.GRID_HEIGHT * state.scale;

    ctx.save();
    ctx.beginPath();
    ctx.rect(clipX, clipY, clipW, clipH);
    ctx.clip();

    if (mask.mode === 'dots' && state.scale >= 6) {
      const dotSize = Math.max(2, Math.round(state.scale * 0.42));
      const pad = (state.scale - dotSize) / 2;

      ctx.globalAlpha = mask.opacity;
      for (let ly = 0; ly < mask.height; ly++) {
        const gy = mask.y + ly;
        if (gy < 0 || gy >= Config.GRID_HEIGHT) continue;
        for (let lx = 0; lx < mask.width; lx++) {
          const gx = mask.x + lx;
          if (gx < 0 || gx >= Config.GRID_WIDTH) continue;
          const color = mask.pixelGrid[ly * mask.width + lx];
          if (!color) continue;

          const px = state.offsetX + gx * state.scale + pad;
          const py = state.offsetY + gy * state.scale + pad;
          ctx.fillStyle = color;
          ctx.fillRect(px, py, dotSize, dotSize);
          ctx.strokeStyle = 'rgba(10, 9, 13, 0.85)';
          ctx.lineWidth = 1;
          ctx.strokeRect(Math.round(px) + 0.5, Math.round(py) + 0.5, Math.max(1, dotSize - 1), Math.max(1, dotSize - 1));
        }
      }
    } else {
      ctx.globalAlpha = mask.opacity;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        mask.bufferCanvas,
        0,
        0,
        mask.width,
        mask.height,
        state.offsetX + mask.x * state.scale,
        state.offsetY + mask.y * state.scale,
        mask.width * state.scale,
        mask.height * state.scale
      );
    }

    ctx.restore();

    // Cadre jaune ambré en mode déplacement du masque
    if (state.tool === 'move-mask') {
      const mx = Math.round(state.offsetX + mask.x * state.scale) + 0.5;
      const my = Math.round(state.offsetY + mask.y * state.scale) + 0.5;
      const mw = Math.round(mask.width * state.scale);
      const mh = Math.round(mask.height * state.scale);
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = '#ffbe2e';
      ctx.lineWidth = 2;
      ctx.strokeRect(mx, my, mw, mh);
      ctx.restore();
    }
  }

  function render() {
    if (!ctx) return;
    const dpr = global.devicePixelRatio || 1;
    const w = state.viewportWidth;
    const h = state.viewportHeight;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // Tapis de dessin technique avec grille de points discrète
    const pattern = buildBackdropPattern();
    ctx.fillStyle = pattern || '#16151c';
    ctx.fillRect(0, 0, w, h);

    const drawW = Config.GRID_WIDTH * state.scale;
    const drawH = Config.GRID_HEIGHT * state.scale;

    // Ombre dure pixel-offset sous la feuille 100x100
    ctx.fillStyle = '#0a090d';
    ctx.fillRect(Math.round(state.offsetX) + 6, Math.round(state.offsetY) + 6, Math.round(drawW), Math.round(drawH));

    // Rendu pixel-perfect de la toile depuis le buffer 100x100
    ctx.drawImage(
      bufferCanvas,
      0,
      0,
      Config.GRID_WIDTH,
      Config.GRID_HEIGHT,
      state.offsetX,
      state.offsetY,
      drawW,
      drawH
    );

    // Calque modèle (masque pixel art)
    const maskData = PixelWar.Mask ? PixelWar.Mask.getRenderData() : null;
    renderMask(maskData);

    // Grille activable (masquée automatiquement à très faible zoom pour garder la lisibilité)
    if (state.showGrid && state.scale >= Config.CANVAS.GRID_MIN_ZOOM) {
      const startX = Math.max(0, Math.floor(-state.offsetX / state.scale));
      const endX = Math.min(Config.GRID_WIDTH, Math.ceil((w - state.offsetX) / state.scale));
      const startY = Math.max(0, Math.floor(-state.offsetY / state.scale));
      const endY = Math.min(Config.GRID_HEIGHT, Math.ceil((h - state.offsetY) / state.scale));

      ctx.strokeStyle = state.scale >= 12 ? 'rgba(10, 9, 13, 0.24)' : 'rgba(10, 9, 13, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();

      for (let gx = startX; gx <= endX; gx++) {
        const px = Math.round(state.offsetX + gx * state.scale) + 0.5;
        ctx.moveTo(px, Math.max(0, state.offsetY));
        ctx.lineTo(px, Math.min(h, state.offsetY + drawH));
      }
      for (let gy = startY; gy <= endY; gy++) {
        const py = Math.round(state.offsetY + gy * state.scale) + 0.5;
        ctx.moveTo(Math.max(0, state.offsetX), py);
        ctx.lineTo(Math.min(w, state.offsetX + drawW), py);
      }
      ctx.stroke();
    }

    // Cadre encre net autour de la toile
    ctx.strokeStyle = '#0a090d';
    ctx.lineWidth = 2;
    ctx.strokeRect(
      Math.round(state.offsetX) - 1,
      Math.round(state.offsetY) - 1,
      Math.round(drawW) + 2,
      Math.round(drawH) + 2
    );

    // Surbrillance double-contraste de la case survolée
    if (state.hoverX !== null && state.hoverY !== null && state.tool !== 'move-mask') {
      const hx = state.offsetX + state.hoverX * state.scale;
      const hy = state.offsetY + state.hoverY * state.scale;
      const hs = state.scale;

      ctx.strokeStyle = '#0a090d';
      ctx.lineWidth = 2;
      ctx.strokeRect(hx, hy, hs, hs);

      ctx.strokeStyle = '#ffbe2e';
      ctx.lineWidth = 1;
      ctx.strokeRect(hx + 1, hy + 1, Math.max(1, hs - 2), Math.max(1, hs - 2));
    }
  }

  function bindEvents() {
    canvasEl.addEventListener('contextmenu', (e) => e.preventDefault());

    canvasEl.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const rect = canvasEl.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        const zoomFactor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
        const nextScale = Math.min(
          Config.CANVAS.MAX_ZOOM,
          Math.max(Config.CANVAS.MIN_ZOOM, state.scale * zoomFactor)
        );

        if (nextScale === state.scale) return;

        // Garde le point sous le curseur fixe pendant le zoom
        const worldX = (mouseX - state.offsetX) / state.scale;
        const worldY = (mouseY - state.offsetY) / state.scale;

        state.scale = nextScale;
        state.offsetX = mouseX - worldX * state.scale;
        state.offsetY = mouseY - worldY * state.scale;

        callbacks.onZoomChange(state.scale);
        updateHoverFromEvent(e);
        scheduleRender();
      },
      { passive: false }
    );

    canvasEl.addEventListener('mousedown', (e) => {
      const isRightOrMiddle = e.button === 2 || e.button === 1;
      const isSpacePan = e.button === 0 && state.spacePressed;

      if (isRightOrMiddle || isSpacePan) {
        e.preventDefault();
        state.isPanning = true;
        state.panStartX = e.clientX;
        state.panStartY = e.clientY;
        state.panOriginX = state.offsetX;
        state.panOriginY = state.offsetY;
        updateCursor();
        return;
      }

      if (e.button !== 0) return;

      if (state.tool === 'move-mask' && PixelWar.Mask) {
        const maskState = PixelWar.Mask.getState();
        if (!maskState.active) return;
        const g = clientToGridFloat(e.clientX, e.clientY);
        state.isMovingMask = true;
        state.maskDragStartGridX = g.x;
        state.maskDragStartGridY = g.y;
        state.maskOriginX = maskState.x;
        state.maskOriginY = maskState.y;
        return;
      }

      const cell = updateHoverFromEvent(e);
      if (!cell) return;

      if (state.tool === 'pipette') {
        callbacks.onPickColor(cell.x, cell.y, getPixelColor(cell.x, cell.y));
        return;
      }

      state.lastPaintedKey = null;
      const placed = paintCell(cell);
      state.isPainting = placed;
    });

    global.addEventListener('mousemove', (e) => {
      if (state.isPanning) {
        state.offsetX = state.panOriginX + (e.clientX - state.panStartX);
        state.offsetY = state.panOriginY + (e.clientY - state.panStartY);
        scheduleRender();
        return;
      }

      if (state.isMovingMask) {
        const g = clientToGridFloat(e.clientX, e.clientY);
        const dx = g.x - state.maskDragStartGridX;
        const dy = g.y - state.maskDragStartGridY;
        callbacks.onMoveMask(state.maskOriginX + dx, state.maskOriginY + dy);
        return;
      }

      const cell = updateHoverFromEvent(e);
      if (state.isPainting && cell && state.tool === 'draw') {
        paintCell(cell);
      }
    });

    global.addEventListener('mouseup', () => {
      if (state.isPanning) {
        state.isPanning = false;
        updateCursor();
      }
      state.isMovingMask = false;
      state.isPainting = false;
      state.lastPaintedKey = null;
    });

    canvasEl.addEventListener('mouseleave', () => {
      if (state.hoverX !== null || state.hoverY !== null) {
        state.hoverX = null;
        state.hoverY = null;
        callbacks.onHoverCell(null, null);
        scheduleRender();
      }
    });

    global.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && !isEditableTarget(e.target)) {
        e.preventDefault();
        if (!state.spacePressed) {
          state.spacePressed = true;
          updateCursor();
        }
      }
    });

    global.addEventListener('keyup', (e) => {
      if (e.code === 'Space') {
        state.spacePressed = false;
        updateCursor();
      }
    });

    global.addEventListener('blur', () => {
      state.spacePressed = false;
      state.isPanning = false;
      state.isMovingMask = false;
      state.isPainting = false;
      updateCursor();
    });

    global.addEventListener('resize', resizeViewport);
  }

  /**
   * Initialise le moteur canvas sur l'élément DOM cible.
   */
  function init(element, userCallbacks = {}) {
    canvasEl = element;
    ctx = canvasEl.getContext('2d');
    callbacks = { ...callbacks, ...userCallbacks };

    bufferCanvas = global.document.createElement('canvas');
    bufferCanvas.width = Config.GRID_WIDTH;
    bufferCanvas.height = Config.GRID_HEIGHT;
    bufferCtx = bufferCanvas.getContext('2d', { willReadFrequently: true });

    resizeViewport();
    centerView();
    bindEvents();
    updateCursor();
  }

  /**
   * Charge intégralement les pixels depuis la couche de stockage.
   */
  function loadFromStorage(pixelMap) {
    bufferCtx.fillStyle = Config.DEFAULT_COLOR;
    bufferCtx.fillRect(0, 0, Config.GRID_WIDTH, Config.GRID_HEIGHT);

    if (pixelMap && typeof pixelMap === 'object') {
      for (const [key, pixel] of Object.entries(pixelMap)) {
        const [xStr, yStr] = key.split(',');
        const x = Number(xStr);
        const y = Number(yStr);
        if (
          Number.isInteger(x) &&
          Number.isInteger(y) &&
          x >= 0 &&
          x < Config.GRID_WIDTH &&
          y >= 0 &&
          y < Config.GRID_HEIGHT &&
          pixel &&
          pixel.color
        ) {
          bufferCtx.fillStyle = pixel.color;
          bufferCtx.fillRect(x, y, 1, 1);
        }
      }
    }
    scheduleRender();
  }

  /**
   * Met à jour un pixel sur le buffer hors-écran et rafraîchit l'affichage.
   */
  function setPixel(x, y, color) {
    bufferCtx.fillStyle = color;
    bufferCtx.fillRect(x, y, 1, 1);
    scheduleRender();
  }

  /**
   * Centre la toile dans le viewport en adaptant le niveau de zoom initial.
   */
  function centerView() {
    const padding = 120;
    const availW = Math.max(200, state.viewportWidth - padding);
    const availH = Math.max(200, state.viewportHeight - padding - 80);
    const fitScale = Math.floor(Math.min(availW / Config.GRID_WIDTH, availH / Config.GRID_HEIGHT));

    state.scale = Math.min(Config.CANVAS.MAX_ZOOM, Math.max(Config.CANVAS.MIN_ZOOM, fitScale));
    state.offsetX = Math.round((state.viewportWidth - Config.GRID_WIDTH * state.scale) / 2);
    state.offsetY = Math.round((state.viewportHeight - Config.GRID_HEIGHT * state.scale) / 2) - 24;
    callbacks.onZoomChange(state.scale);
    scheduleRender();
  }

  function setGridVisible(visible) {
    state.showGrid = Boolean(visible);
    scheduleRender();
  }

  function toggleGrid() {
    setGridVisible(!state.showGrid);
    return state.showGrid;
  }

  function isGridVisible() {
    return state.showGrid;
  }

  function setTool(tool) {
    if (tool === 'pipette' || tool === 'move-mask') {
      state.tool = tool;
    } else {
      state.tool = 'draw';
    }
    updateCursor();
    scheduleRender();
  }

  function getTool() {
    return state.tool;
  }

  function setSelectedColor(color) {
    state.selectedColor = color;
  }

  /**
   * Exporte la toile en PNG 100x100 sans perte (1 pixel image = 1 pixel toile).
   */
  function exportPNG() {
    return bufferCanvas.toDataURL('image/png');
  }

  PixelWar.Canvas = {
    init,
    loadFromStorage,
    setPixel,
    getPixelColor,
    centerView,
    setGridVisible,
    toggleGrid,
    isGridVisible,
    setTool,
    getTool,
    setSelectedColor,
    requestRender: scheduleRender,
    exportPNG
  };
})(window);
