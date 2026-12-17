/**
 * Moteur de rendu et d'interaction du canvas Pixel War.
 * Gère un buffer hors-écran 1:1 pour la netteté et l'export PNG,
 * le rendu du masque modèle, les animations de pose 1 par 1,
 * le zoom (molette et boutons +/-), le déplacement et la grille.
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
  let emptyCheckerPattern = null;
  let viewReady = false;
  let saveViewTimer = null;

  const state = {
    gridWidth: Config.GRID_WIDTH,
    gridHeight: Config.GRID_HEIGHT,
    scale: 8,
    offsetX: 0,
    offsetY: 0,
    viewportWidth: 0,
    viewportHeight: 0,
    showGrid: true,
    tool: 'draw', // 'draw' | 'eraser' | 'pipette' | 'move-mask' | 'pan' | 'magnet' | 'continuous' | 'bucket'
    selectedColor: Config.PALETTE[0],
    hoverX: null,
    hoverY: null,
    isPanning: false,
    panPointerId: null,
    isMovingMask: false,
    maskDragPointerId: null,
    maskDragStartGridX: 0,
    maskDragStartGridY: 0,
    maskOriginX: 0,
    maskOriginY: 0,
    isContinuousPainting: false,
    continuousPointerId: null,
    lastContinuousCellKey: null,
    spacePressed: false,
    panStartX: 0,
    panStartY: 0,
    panOriginX: 0,
    panOriginY: 0,
    activePointers: new Set(),
    animations: [],
    showRecentHalo: false,
    recentHaloPixels: [],
    highlightCells: [],
    cameraAnim: null,
    rafId: null
  };

  let callbacks = {
    onPlacePixel: () => false,
    onContinuousPaint: () => false,
    onBucketFill: () => false,
    onErasePixel: () => false,
    onPickColor: () => {},
    onHoverCell: () => {},
    onMoveMask: () => {},
    onZoomChange: () => {}
  };

  function isTextInput(target) {
    if (!target) return false;
    if (target.isContentEditable) return true;
    const tag = target.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') {
      const type = (target.type || 'text').toLowerCase();
      return !['range', 'checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'color'].includes(type);
    }
    return false;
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

  function buildEmptyCheckerPattern() {
    if (emptyCheckerPattern || !global.document) return emptyCheckerPattern;
    const tile = global.document.createElement('canvas');
    tile.width = 16;
    tile.height = 16;
    const tctx = tile.getContext('2d');
    tctx.fillStyle = Config.DEFAULT_COLOR;
    tctx.fillRect(0, 0, 16, 16);
    tctx.fillStyle = Config.CANVAS.EMPTY_CELL_ALT;
    tctx.fillRect(8, 0, 8, 8);
    tctx.fillRect(0, 8, 8, 8);
    emptyCheckerPattern = ctx.createPattern(tile, 'repeat');
    return emptyCheckerPattern;
  }

  function saveViewNow() {
    if (!viewReady || !state.viewportWidth || !state.viewportHeight || !state.scale) return;
    const centerX = (state.viewportWidth / 2 - state.offsetX) / state.scale;
    const centerY = (state.viewportHeight / 2 - state.offsetY) / state.scale;
    const payload = {
      centerX: Math.round(centerX * 100) / 100,
      centerY: Math.round(centerY * 100) / 100,
      scale: Math.round(state.scale * 1000) / 1000
    };
    try {
      global.localStorage.setItem(Config.STORAGE_KEYS.VIEW, JSON.stringify(payload));
    } catch (_) {
      // Ignore les restrictions éventuelles de stockage local
    }
  }

  function scheduleSaveView() {
    if (!viewReady) return;
    global.clearTimeout(saveViewTimer);
    saveViewTimer = global.setTimeout(() => {
      saveViewTimer = null;
      saveViewNow();
    }, 200);
  }

  function flushSaveView() {
    if (!viewReady) return;
    global.clearTimeout(saveViewTimer);
    saveViewTimer = null;
    saveViewNow();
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
    if (cell.x < 0 || cell.x >= state.gridWidth || cell.y < 0 || cell.y >= state.gridHeight) {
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
    } else if (state.spacePressed || state.tool === 'pan') {
      canvasEl.style.cursor = 'grab';
    } else if (state.tool === 'move-mask') {
      canvasEl.style.cursor = 'move';
    } else if (state.tool === 'pipette') {
      canvasEl.style.cursor = 'copy';
    } else if (state.tool === 'eraser') {
      canvasEl.style.cursor = 'cell';
    } else {
      canvasEl.style.cursor = 'crosshair';
    }
  }

  function rgbToHex(r, g, b) {
    const toHex = (v) => v.toString(16).padStart(2, '0').toUpperCase();
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  function getPixelColor(x, y) {
    if (x < 0 || x >= state.gridWidth || y < 0 || y >= state.gridHeight) {
      return Config.DEFAULT_COLOR;
    }
    const data = bufferCtx.getImageData(x, y, 1, 1).data;
    if (data[3] === 0) {
      return Config.DEFAULT_COLOR;
    }
    return rgbToHex(data[0], data[1], data[2]);
  }

  function applyZoomAt(factor, anchorX, anchorY) {
    state.cameraAnim = null;
    const nextScale = Math.min(
      Config.CANVAS.MAX_ZOOM,
      Math.max(Config.CANVAS.MIN_ZOOM, state.scale * factor)
    );
    if (nextScale === state.scale) return state.scale;

    const worldX = (anchorX - state.offsetX) / state.scale;
    const worldY = (anchorY - state.offsetY) / state.scale;

    state.scale = nextScale;
    state.offsetX = anchorX - worldX * state.scale;
    state.offsetY = anchorY - worldY * state.scale;

    callbacks.onZoomChange(state.scale);
    scheduleSaveView();
    scheduleRender();
    return state.scale;
  }

  function renderMask(mask) {
    if (!mask) return;

    const clipX = state.offsetX;
    const clipY = state.offsetY;
    const clipW = state.gridWidth * state.scale;
    const clipH = state.gridHeight * state.scale;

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
        if (gy < 0 || gy >= state.gridHeight) continue;
        for (let lx = 0; lx < mask.width; lx++) {
          const gx = mask.x + lx;
          if (gx < 0 || gx >= state.gridWidth) continue;
          const color = mask.pixelGrid[ly * mask.width + lx];
          if (!color) continue;

          const px = state.offsetX + gx * state.scale + pad;
          const py = state.offsetY + gy * state.scale + pad;
          ctx.fillStyle = color;
          ctx.fillRect(px, py, dotSize, dotSize);
          ctx.strokeStyle = 'rgba(10, 9, 13, 0.85)';
          ctx.lineWidth = 1;
          ctx.strokeRect(
            Math.round(px) + 0.5,
            Math.round(py) + 0.5,
            Math.max(1, dotSize - 1),
            Math.max(1, dotSize - 1)
          );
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

  function renderPlacementAnimations(now) {
    if (state.animations.length === 0) return;

    const remaining = [];
    for (const anim of state.animations) {
      const t = (now - anim.startTime) / anim.duration;
      if (t >= 1) continue;
      remaining.push(anim);

      const cx = state.offsetX + (anim.x + 0.5) * state.scale;
      const cy = state.offsetY + (anim.y + 0.5) * state.scale;

      if (anim.kind === 'erase') {
        // Animation de gomme : carré corail qui se contracte sur la case effacée
        const shrinkScale = 1.15 - 0.6 * (1 - Math.pow(1 - t, 2));
        const ringSize = Math.max(2, state.scale * shrinkScale);
        const alpha = 1 - t;

        ctx.save();
        ctx.fillStyle = `rgba(255, 90, 54, ${alpha * 0.25})`;
        ctx.fillRect(state.offsetX + anim.x * state.scale, state.offsetY + anim.y * state.scale, state.scale, state.scale);
        ctx.strokeStyle = `rgba(255, 90, 54, ${alpha * 0.9})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(cx - ringSize / 2, cy - ringSize / 2, ringSize, ringSize);
        ctx.restore();
        continue;
      }

      // Rebond du bloc posé : 0.35 -> 1.28 -> 1.0
      let popScale;
      if (t < 0.35) {
        const p = t / 0.35;
        const ease = 1 - Math.pow(1 - p, 2);
        popScale = 0.35 + 0.93 * ease;
      } else {
        const p = (t - 0.35) / 0.65;
        const ease = 1 - Math.pow(1 - p, 3);
        popScale = 1.28 - 0.28 * ease;
      }

      const size = Math.max(2, state.scale * popScale);
      const x = cx - size / 2;
      const y = cy - size / 2;

      ctx.save();
      ctx.fillStyle = anim.color;
      ctx.fillRect(x, y, size, size);

      if (t < 0.35) {
        ctx.fillStyle = `rgba(255, 255, 255, ${(1 - t / 0.35) * 0.45})`;
        ctx.fillRect(x, y, size, size);
      }

      ctx.strokeStyle = '#0a090d';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, size, size);

      // Onde d'impact carrée ambrée
      const ringSize = Math.max(3, state.scale * (1 + 0.85 * (1 - Math.pow(1 - t, 2))));
      ctx.strokeStyle = `rgba(255, 190, 46, ${(1 - t) * 0.85})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - ringSize / 2, cy - ringSize / 2, ringSize, ringSize);

      // Effets visuels cosmétiques équipés (sans impact sur la toile)
      const eff = anim.effectId || 'effect_classic';
      const alpha = Math.max(0, 1 - t);
      const pxUnit = Math.max(2, Math.round(state.scale * 0.28));

      if (eff === 'effect_sparks') {
        const dist = state.scale * (0.65 + t * 1.45);
        const dirs = [
          [1, 1], [1, -1], [-1, 1], [-1, -1]
        ];
        ctx.fillStyle = `rgba(255, 224, 92, ${alpha})`;
        for (const [dx, dy] of dirs) {
          ctx.fillRect(cx + dx * dist - pxUnit / 2, cy + dy * dist - pxUnit / 2, pxUnit, pxUnit);
        }
      } else if (eff === 'effect_bubbles') {
        const rise = state.scale * (0.4 + t * 2.1);
        const offsets = [-0.55, -0.15, 0.3, 0.6];
        ctx.strokeStyle = `rgba(81, 233, 244, ${alpha})`;
        ctx.lineWidth = 1.5;
        offsets.forEach((ox, idx) => {
          const rSize = Math.max(3, pxUnit + (idx % 2));
          ctx.strokeRect(
            cx + ox * state.scale - rSize / 2,
            cy - rise * (0.7 + idx * 0.18) - rSize / 2,
            rSize,
            rSize
          );
        });
      } else if (eff === 'effect_neon_wave') {
        const r1 = state.scale * (1 + t * 1.8);
        const r2 = state.scale * (1 + Math.max(0, t - 0.18) * 1.6);
        ctx.strokeStyle = `rgba(81, 233, 244, ${alpha})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(cx - r1 / 2, cy - r1 / 2, r1, r1);
        ctx.strokeStyle = `rgba(180, 74, 192, ${alpha})`;
        ctx.strokeRect(cx - r2 / 2, cy - r2 / 2, r2, r2);
      } else if (eff === 'effect_confetti') {
        const colors = ['#ff5a36', '#ffd635', '#3ee082', '#51e9f4', '#b44ac0', '#ffffff'];
        const angles = [0.3, 1.2, 2.1, 3.0, 4.1, 5.2];
        angles.forEach((ang, idx) => {
          const d = state.scale * (0.5 + t * 1.7);
          const gx = cx + Math.cos(ang) * d;
          const gy = cy + Math.sin(ang) * d + t * t * state.scale * 0.9;
          ctx.globalAlpha = alpha;
          ctx.fillStyle = colors[idx];
          ctx.fillRect(gx - pxUnit / 2, gy - pxUnit / 2, pxUnit, pxUnit);
        });
        ctx.globalAlpha = 1;
      } else if (eff === 'effect_gold_star') {
        const arm = state.scale * (0.9 + t * 1.4);
        ctx.fillStyle = `rgba(255, 214, 53, ${alpha})`;
        ctx.fillRect(cx - arm, cy - pxUnit / 2, arm * 2, pxUnit);
        ctx.fillRect(cx - pxUnit / 2, cy - arm, pxUnit, arm * 2);
      } else if (eff === 'effect_pixel_burst') {
        const d = state.scale * (0.55 + t * 1.9);
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          ctx.globalAlpha = alpha;
          ctx.fillStyle = i % 2 === 0 ? anim.color : '#ffbe2e';
          ctx.fillRect(cx + Math.cos(a) * d - pxUnit / 2, cy + Math.sin(a) * d - pxUnit / 2, pxUnit, pxUnit);
        }
        ctx.globalAlpha = 1;
      } else if (eff === 'effect_glitch') {
        const jitter = ((Math.floor(now / 35) % 3) - 1) * Math.max(2, state.scale * 0.35);
        const bw = Math.max(4, state.scale * 1.1);
        const bh = Math.max(2, state.scale * 0.28);
        ctx.fillStyle = `rgba(81, 233, 244, ${alpha * 0.9})`;
        ctx.fillRect(cx - bw / 2 - jitter, cy - state.scale * 0.45, bw, bh);
        ctx.fillStyle = `rgba(255, 71, 87, ${alpha * 0.9})`;
        ctx.fillRect(cx - bw / 2 + jitter, cy + state.scale * 0.2, bw, bh);
      } else if (eff === 'effect_chroma_nova') {
        const chroma = ['#ff5a36', '#ffd635', '#3ee082', '#51e9f4', '#b44ac0', '#ffffff'];
        const ringR = state.scale * (0.85 + t * 1.85);
        const rot = t * Math.PI;
        for (let i = 0; i < 6; i++) {
          const a = rot + (i * Math.PI) / 3;
          ctx.globalAlpha = alpha;
          ctx.fillStyle = chroma[i];
          ctx.fillRect(cx + Math.cos(a) * ringR - pxUnit / 2, cy + Math.sin(a) * ringR - pxUnit / 2, pxUnit, pxUnit);
        }
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }

    state.animations = remaining;
    if (state.animations.length > 0) {
      scheduleRender();
    }
  }

  function renderRecentHalo(now) {
    if (!state.showRecentHalo || state.recentHaloPixels.length === 0) return false;
    const pulse = 0.55 + 0.35 * Math.sin(now / 260);
    const w = state.viewportWidth;
    const h = state.viewportHeight;
    const markerSize = Math.max(5, state.scale);
    const pad = (markerSize - state.scale) / 2;

    ctx.save();
    ctx.strokeStyle = `rgba(255, 190, 46, ${pulse.toFixed(2)})`;
    ctx.fillStyle = `rgba(255, 190, 46, ${(pulse * 0.22).toFixed(2)})`;
    ctx.lineWidth = state.scale >= 6 ? 2 : 1.5;

    for (const pt of state.recentHaloPixels) {
      const px = state.offsetX + pt.x * state.scale - pad;
      const py = state.offsetY + pt.y * state.scale - pad;
      if (px + markerSize < 0 || py + markerSize < 0 || px > w || py > h) continue;
      if (state.scale < 4) {
        ctx.fillRect(px, py, markerSize, markerSize);
      }
      ctx.strokeRect(px, py, markerSize, markerSize);
    }
    ctx.restore();
    return true;
  }

  function renderHighlightCells(now) {
    if (state.highlightCells.length === 0) return false;
    const pulse = 0.5 + 0.45 * Math.sin(now / 200);
    const w = state.viewportWidth;
    const h = state.viewportHeight;
    const size = Math.max(3, state.scale);
    const pad = (size - state.scale) / 2;

    ctx.save();
    ctx.fillStyle = `rgba(62, 224, 130, ${(pulse * 0.24).toFixed(2)})`;
    ctx.strokeStyle = `rgba(62, 224, 130, ${pulse.toFixed(2)})`;
    ctx.lineWidth = state.scale >= 8 ? 2 : 1;

    for (const cell of state.highlightCells) {
      const px = state.offsetX + cell.x * state.scale - pad;
      const py = state.offsetY + cell.y * state.scale - pad;
      if (px + size < 0 || py + size < 0 || px > w || py > h) continue;
      ctx.fillRect(px, py, size, size);
      ctx.strokeRect(px, py, size, size);
    }
    ctx.restore();
    return true;
  }

  function stepCameraAnimation(now) {
    const anim = state.cameraAnim;
    if (!anim) return false;

    const rawT = (now - anim.startTime) / anim.duration;
    const t = Math.min(1, Math.max(0, rawT));
    const ease = 1 - Math.pow(1 - t, 3);

    const curScale = anim.startScale + (anim.targetScale - anim.startScale) * ease;
    const curCenterX = anim.startCenterX + (anim.targetCenterX - anim.startCenterX) * ease;
    const curCenterY = anim.startCenterY + (anim.targetCenterY - anim.startCenterY) * ease;

    state.scale = curScale;
    state.offsetX = state.viewportWidth / 2 - curCenterX * state.scale;
    state.offsetY = state.viewportHeight / 2 - curCenterY * state.scale;
    callbacks.onZoomChange(state.scale);

    if (t >= 1) {
      state.cameraAnim = null;
      scheduleSaveView();
      return false;
    }
    return true;
  }

  function render() {
    if (!ctx) return;
    const now = global.performance.now();
    const animatingCamera = stepCameraAnimation(now);
    const dpr = global.devicePixelRatio || 1;
    const w = state.viewportWidth;
    const h = state.viewportHeight;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    const pattern = buildBackdropPattern();
    ctx.fillStyle = pattern || '#16151c';
    ctx.fillRect(0, 0, w, h);

    const drawW = state.gridWidth * state.scale;
    const drawH = state.gridHeight * state.scale;

    // Ombre dure pixel-offset sous la feuille
    ctx.fillStyle = '#0a090d';
    ctx.fillRect(Math.round(state.offsetX) + 6, Math.round(state.offsetY) + 6, Math.round(drawW), Math.round(drawH));

    // Fond de feuille nocturne + damier discret sur les cases vierges pour détacher les pixels noirs
    const visX = Math.max(0, state.offsetX);
    const visY = Math.max(0, state.offsetY);
    const visRight = Math.min(w, state.offsetX + drawW);
    const visBottom = Math.min(h, state.offsetY + drawH);
    const visW = visRight - visX;
    const visH = visBottom - visY;

    if (visW > 0 && visH > 0) {
      ctx.fillStyle = Config.DEFAULT_COLOR;
      ctx.fillRect(visX, visY, visW, visH);

      if (state.scale >= Config.CANVAS.CHECKER_CELL_MIN_ZOOM) {
        const startX = Math.max(0, Math.floor(-state.offsetX / state.scale));
        const endX = Math.min(state.gridWidth, Math.ceil((w - state.offsetX) / state.scale));
        const startY = Math.max(0, Math.floor(-state.offsetY / state.scale));
        const endY = Math.min(state.gridHeight, Math.ceil((h - state.offsetY) / state.scale));

        ctx.fillStyle = Config.CANVAS.EMPTY_CELL_ALT;
        ctx.beginPath();
        for (let gy = startY; gy < endY; gy++) {
          const cy = state.offsetY + gy * state.scale;
          for (let gx = startX; gx < endX; gx++) {
            if (((gx + gy) & 1) === 1) {
              ctx.rect(state.offsetX + gx * state.scale, cy, state.scale, state.scale);
            }
          }
        }
        ctx.fill();
      } else if (state.scale >= Config.CANVAS.GRID_MIN_ZOOM) {
        const checker = buildEmptyCheckerPattern();
        if (checker) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(visX, visY, visW, visH);
          ctx.clip();
          ctx.translate(state.offsetX, state.offsetY);
          ctx.fillStyle = checker;
          ctx.fillRect(visX - state.offsetX, visY - state.offsetY, visW, visH);
          ctx.restore();
        }
      }
    }

    // Rendu pixel-perfect des pixels posés par-dessus le fond
    ctx.drawImage(
      bufferCanvas,
      0,
      0,
      state.gridWidth,
      state.gridHeight,
      state.offsetX,
      state.offsetY,
      drawW,
      drawH
    );

    const maskData = PixelWar.Mask ? PixelWar.Mask.getRenderData() : null;
    renderMask(maskData);

    // Grille activable
    if (state.showGrid && state.scale >= Config.CANVAS.GRID_MIN_ZOOM) {
      const startX = Math.max(0, Math.floor(-state.offsetX / state.scale));
      const endX = Math.min(state.gridWidth, Math.ceil((w - state.offsetX) / state.scale));
      const startY = Math.max(0, Math.floor(-state.offsetY / state.scale));
      const endY = Math.min(state.gridHeight, Math.ceil((h - state.offsetY) / state.scale));

      ctx.strokeStyle = state.scale >= 12 ? 'rgba(243, 238, 228, 0.15)' : 'rgba(243, 238, 228, 0.08)';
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

    // Cadre encre net + liseré subtil autour de la toile sombre
    ctx.strokeStyle = '#3e3a4d';
    ctx.lineWidth = 1;
    ctx.strokeRect(
      Math.round(state.offsetX) - 0.5,
      Math.round(state.offsetY) - 0.5,
      Math.round(drawW) + 1,
      Math.round(drawH) + 1
    );

    ctx.strokeStyle = '#0a090d';
    ctx.lineWidth = 2;
    ctx.strokeRect(
      Math.round(state.offsetX) - 2,
      Math.round(state.offsetY) - 2,
      Math.round(drawW) + 4,
      Math.round(drawH) + 4
    );

    // Surbrillance double-contraste de la case survolée
    if (
      state.hoverX !== null &&
      state.hoverY !== null &&
      state.tool !== 'move-mask' &&
      state.tool !== 'pan' &&
      !state.isPanning
    ) {
      const hx = state.offsetX + state.hoverX * state.scale;
      const hy = state.offsetY + state.hoverY * state.scale;
      const hs = state.scale;

      ctx.strokeStyle = '#0a090d';
      ctx.lineWidth = 2;
      ctx.strokeRect(hx, hy, hs, hs);

      ctx.strokeStyle = state.tool === 'eraser' ? '#ff5a36' : '#ffbe2e';
      ctx.lineWidth = 1;
      ctx.strokeRect(hx + 1, hy + 1, Math.max(1, hs - 2), Math.max(1, hs - 2));
    }

    // Animations de pose 1 par 1 & surcouches actives (Radar / Surligneur / Caméra)
    renderPlacementAnimations(now);
    const animatingHalo = renderRecentHalo(now);
    const animatingHighlight = renderHighlightCells(now);
    if (animatingCamera || animatingHalo || animatingHighlight) {
      scheduleRender();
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

        applyZoomAt(zoomFactor, mouseX, mouseY);
        updateHoverFromEvent(e);
      },
      { passive: false }
    );

    canvasEl.addEventListener('pointerdown', (e) => {
      if (global.document.activeElement && global.document.activeElement !== canvasEl) {
        if (typeof global.document.activeElement.blur === 'function') {
          global.document.activeElement.blur();
        }
      }
      if (typeof canvasEl.focus === 'function') {
        canvasEl.focus({ preventScroll: true });
      }

      state.activePointers.add(e.pointerId);

      const isRightOrMiddle = e.button === 2 || e.button === 1;
      const isSpaceOrHandPan = e.button === 0 && (state.spacePressed || state.tool === 'pan');

      if (isRightOrMiddle || isSpaceOrHandPan) {
        e.preventDefault();
        state.cameraAnim = null;
        state.isPanning = true;
        state.panPointerId = e.pointerId;
        state.panStartX = e.clientX;
        state.panStartY = e.clientY;
        state.panOriginX = state.offsetX;
        state.panOriginY = state.offsetY;
        updateCursor();
        return;
      }

      if (e.button !== 0 || !e.isPrimary) return;
      state.cameraAnim = null;

      if (state.tool === 'move-mask' && PixelWar.Mask) {
        const maskState = PixelWar.Mask.getState();
        if (!maskState.active) return;
        const g = clientToGridFloat(e.clientX, e.clientY);
        state.isMovingMask = true;
        state.maskDragPointerId = e.pointerId;
        state.maskDragStartGridX = g.x;
        state.maskDragStartGridY = g.y;
        state.maskOriginX = maskState.x;
        state.maskOriginY = maskState.y;
        return;
      }

      if (state.activePointers.size > 1) return;

      const cell = updateHoverFromEvent(e);
      if (!cell) return;

      if (state.tool === 'continuous') {
        state.isContinuousPainting = true;
        state.continuousPointerId = e.pointerId;
        state.lastContinuousCellKey = `${cell.x},${cell.y}`;
        callbacks.onContinuousPaint(cell.x, cell.y);
        return;
      }

      // Pose immédiate 1 pixel par clic gauche (aucun déplacement d'écran au clic gauche)
      if (state.tool === 'pipette') {
        const maskColor = PixelWar.Mask ? PixelWar.Mask.getPixelAt(cell.x, cell.y) : null;
        callbacks.onPickColor(
          cell.x,
          cell.y,
          maskColor || getPixelColor(cell.x, cell.y),
          Boolean(maskColor)
        );
      } else if (state.tool === 'eraser') {
        callbacks.onErasePixel(cell.x, cell.y);
      } else if (state.tool === 'bucket') {
        callbacks.onBucketFill(cell.x, cell.y);
      } else if (state.tool === 'draw' || state.tool === 'magnet') {
        callbacks.onPlacePixel(cell.x, cell.y);
      }
    });

    global.addEventListener('pointermove', (e) => {
      if (state.isPanning && e.pointerId === state.panPointerId) {
        state.offsetX = state.panOriginX + (e.clientX - state.panStartX);
        state.offsetY = state.panOriginY + (e.clientY - state.panStartY);
        scheduleRender();
        return;
      }

      if (state.isMovingMask && e.pointerId === state.maskDragPointerId) {
        const g = clientToGridFloat(e.clientX, e.clientY);
        const dx = g.x - state.maskDragStartGridX;
        const dy = g.y - state.maskDragStartGridY;
        callbacks.onMoveMask(state.maskOriginX + dx, state.maskOriginY + dy);
        return;
      }

      if (state.isContinuousPainting && e.pointerId === state.continuousPointerId) {
        const cell = updateHoverFromEvent(e);
        if (cell) {
          const key = `${cell.x},${cell.y}`;
          if (key !== state.lastContinuousCellKey) {
            state.lastContinuousCellKey = key;
            callbacks.onContinuousPaint(cell.x, cell.y);
          }
        }
        return;
      }

      updateHoverFromEvent(e);
    });

    global.addEventListener('pointerup', (e) => {
      state.activePointers.delete(e.pointerId);

      if (state.isPanning && e.pointerId === state.panPointerId) {
        state.isPanning = false;
        state.panPointerId = null;
        updateCursor();
        scheduleSaveView();
      }
      if (state.isMovingMask && e.pointerId === state.maskDragPointerId) {
        state.isMovingMask = false;
        state.maskDragPointerId = null;
      }
      if (state.isContinuousPainting && e.pointerId === state.continuousPointerId) {
        state.isContinuousPainting = false;
        state.continuousPointerId = null;
        state.lastContinuousCellKey = null;
      }
    });

    global.addEventListener('pointercancel', (e) => {
      state.activePointers.delete(e.pointerId);
      if (state.isPanning && e.pointerId === state.panPointerId) {
        state.isPanning = false;
        state.panPointerId = null;
        updateCursor();
        scheduleSaveView();
      }
      if (state.isMovingMask && e.pointerId === state.maskDragPointerId) {
        state.isMovingMask = false;
        state.maskDragPointerId = null;
      }
      if (state.isContinuousPainting && e.pointerId === state.continuousPointerId) {
        state.isContinuousPainting = false;
        state.continuousPointerId = null;
        state.lastContinuousCellKey = null;
      }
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
      if (e.code === 'Space' && !isTextInput(e.target) && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        if (!state.spacePressed) {
          state.spacePressed = true;
          updateCursor();
        }
      }
    });

    global.addEventListener('keyup', (e) => {
      if (e.code === 'Space') {
        if (!isTextInput(e.target)) {
          e.preventDefault();
        }
        state.spacePressed = false;
        updateCursor();
      }
    });

    global.addEventListener('blur', () => {
      state.spacePressed = false;
      state.isPanning = false;
      state.panPointerId = null;
      state.isMovingMask = false;
      state.maskDragPointerId = null;
      state.isContinuousPainting = false;
      state.continuousPointerId = null;
      state.lastContinuousCellKey = null;
      state.activePointers.clear();
      updateCursor();
    });

    global.addEventListener('resize', resizeViewport);
    global.addEventListener('pagehide', flushSaveView);
    global.addEventListener('beforeunload', flushSaveView);
  }

  /**
   * Initialise le moteur canvas sur l'élément DOM cible.
   */
  function init(element, userCallbacks = {}) {
    canvasEl = element;
    ctx = canvasEl.getContext('2d');
    callbacks = { ...callbacks, ...userCallbacks };

    bufferCanvas = global.document.createElement('canvas');
    bufferCanvas.width = state.gridWidth;
    bufferCanvas.height = state.gridHeight;
    bufferCtx = bufferCanvas.getContext('2d', { willReadFrequently: true });

    resizeViewport();
    centerView();
    bindEvents();
    updateCursor();
  }

  /**
   * Met à jour les dimensions de la toile et recharge les pixels existants.
   */
  function setGridSize(width, height, pixelMap) {
    state.gridWidth = width;
    state.gridHeight = height;
    bufferCanvas.width = width;
    bufferCanvas.height = height;
    if (canvasEl) {
      canvasEl.setAttribute('aria-label', `Toile Pixel War ${width} par ${height}`);
    }
    loadFromStorage(pixelMap);
  }

  /**
   * Charge intégralement les pixels depuis la couche de stockage.
   */
  function loadFromStorage(pixelMap) {
    bufferCtx.clearRect(0, 0, state.gridWidth, state.gridHeight);

    if (pixelMap && typeof pixelMap === 'object') {
      for (const [key, pixel] of Object.entries(pixelMap)) {
        const [xStr, yStr] = key.split(',');
        const x = Number(xStr);
        const y = Number(yStr);
        if (
          Number.isInteger(x) &&
          Number.isInteger(y) &&
          x >= 0 &&
          x < state.gridWidth &&
          y >= 0 &&
          y < state.gridHeight &&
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
   * Met à jour un pixel sur le buffer hors-écran avec animation de pose ou de gomme.
   */
  function setPixel(x, y, color, animate = false, kind = 'place', effectId = 'effect_classic') {
    if (x < 0 || x >= state.gridWidth || y < 0 || y >= state.gridHeight) return;
    if (kind === 'erase' || !color) {
      bufferCtx.clearRect(x, y, 1, 1);
    } else {
      bufferCtx.fillStyle = color;
      bufferCtx.fillRect(x, y, 1, 1);
    }

    if (animate) {
      state.animations = state.animations.filter((a) => a.x !== x || a.y !== y);
      state.animations.push({
        x,
        y,
        color,
        kind: kind === 'erase' ? 'erase' : 'place',
        effectId: effectId || 'effect_classic',
        startTime: global.performance.now(),
        duration: kind === 'erase' ? 220 : (effectId && effectId !== 'effect_classic' ? 420 : 280)
      });
    }
    scheduleRender();
  }

  /**
   * Joue uniquement un effet visuel à la coordonnée (x, y) sans modifier le pixel.
   */
  function playEffect(x, y, color, effectId = 'effect_classic') {
    if (x < 0 || x >= state.gridWidth || y < 0 || y >= state.gridHeight) return;
    state.animations = state.animations.filter((a) => a.x !== x || a.y !== y);
    state.animations.push({
      x,
      y,
      color: color || '#ffffff',
      kind: 'place',
      effectId: effectId || 'effect_classic',
      startTime: global.performance.now(),
      duration: 420
    });
    scheduleRender();
  }

  /**
   * Zoom ou dézoom centré sur le viewport (boutons accessibilité +/-).
   */
  function zoomBy(factor) {
    return applyZoomAt(factor, state.viewportWidth / 2, state.viewportHeight / 2);
  }

  /**
   * Déplace la caméra de (dx, dy) pixels écran (flèches du clavier).
   */
  function panBy(dx, dy) {
    state.cameraAnim = null;
    state.offsetX += dx;
    state.offsetY += dy;
    scheduleSaveView();
    scheduleRender();
  }

  /**
   * Téléporte la caméra en douceur vers une coordonnée (gx, gy) de la toile.
   */
  function panToGrid(gx, gy, targetScale) {
    const startCenterX = (state.viewportWidth / 2 - state.offsetX) / state.scale;
    const startCenterY = (state.viewportHeight / 2 - state.offsetY) / state.scale;
    const clampedTargetScale = Math.min(
      Config.CANVAS.MAX_ZOOM,
      Math.max(
        Config.CANVAS.MIN_ZOOM,
        Number.isFinite(targetScale) ? targetScale : Math.max(state.scale, 12)
      )
    );

    state.cameraAnim = {
      startCenterX,
      startCenterY,
      targetCenterX: gx + 0.5,
      targetCenterY: gy + 0.5,
      startScale: state.scale,
      targetScale: clampedTargetScale,
      startTime: global.performance.now(),
      duration: 360
    };
    scheduleRender();
  }

  function setRecentHalo(enabled, pixels) {
    state.showRecentHalo = Boolean(enabled);
    state.recentHaloPixels = Array.isArray(pixels) ? pixels : [];
    scheduleRender();
  }

  function setHighlightCells(cells) {
    state.highlightCells = Array.isArray(cells) ? cells : [];
    scheduleRender();
  }

  /**
   * Centre la toile dans le viewport en adaptant le niveau de zoom initial.
   */
  function centerView(persist = false) {
    state.cameraAnim = null;
    const padding = 120;
    const availW = Math.max(200, state.viewportWidth - padding);
    const availH = Math.max(200, state.viewportHeight - padding - 80);
    const rawFit = Math.min(availW / state.gridWidth, availH / state.gridHeight);
    const fitScale = rawFit >= 2 ? Math.floor(rawFit) : Math.round(rawFit * 100) / 100;

    state.scale = Math.min(Config.CANVAS.MAX_ZOOM, Math.max(Config.CANVAS.MIN_ZOOM, fitScale));
    state.offsetX = Math.round((state.viewportWidth - state.gridWidth * state.scale) / 2);
    state.offsetY = Math.round((state.viewportHeight - state.gridHeight * state.scale) / 2) - 24;
    callbacks.onZoomChange(state.scale);
    if (persist) {
      scheduleSaveView();
    }
    scheduleRender();
  }

  /**
   * Restaure la dernière position et le zoom sauvegardés dans le navigateur.
   */
  function restoreView() {
    viewReady = true;
    try {
      const raw = global.localStorage.getItem(Config.STORAGE_KEYS.VIEW);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (
        !parsed ||
        !Number.isFinite(parsed.centerX) ||
        !Number.isFinite(parsed.centerY) ||
        !Number.isFinite(parsed.scale)
      ) {
        return false;
      }
      if (
        parsed.centerX < -state.gridWidth ||
        parsed.centerX > state.gridWidth * 2 ||
        parsed.centerY < -state.gridHeight ||
        parsed.centerY > state.gridHeight * 2
      ) {
        return false;
      }

      const clampedScale = Math.min(
        Config.CANVAS.MAX_ZOOM,
        Math.max(Config.CANVAS.MIN_ZOOM, parsed.scale)
      );
      state.scale = clampedScale;
      state.offsetX = state.viewportWidth / 2 - parsed.centerX * state.scale;
      state.offsetY = state.viewportHeight / 2 - parsed.centerY * state.scale;
      callbacks.onZoomChange(state.scale);
      scheduleRender();
      return true;
    } catch (_) {
      return false;
    }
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
    const allowed = ['pipette', 'move-mask', 'eraser', 'pan', 'magnet', 'continuous', 'bucket'];
    state.tool = allowed.includes(tool) ? tool : 'draw';
    state.isContinuousPainting = false;
    state.continuousPointerId = null;
    state.lastContinuousCellKey = null;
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
   * Exporte la toile en PNG 1:1 sans perte sur le fond nocturne.
   */
  function exportPNG() {
    const tmp = global.document.createElement('canvas');
    tmp.width = state.gridWidth;
    tmp.height = state.gridHeight;
    const tctx = tmp.getContext('2d');
    tctx.fillStyle = Config.DEFAULT_COLOR;
    tctx.fillRect(0, 0, state.gridWidth, state.gridHeight);
    tctx.drawImage(bufferCanvas, 0, 0);
    return tmp.toDataURL('image/png');
  }

  PixelWar.Canvas = {
    init,
    setGridSize,
    loadFromStorage,
    setPixel,
    playEffect,
    getPixelColor,
    zoomBy,
    panBy,
    panToGrid,
    setRecentHalo,
    setHighlightCells,
    centerView,
    restoreView,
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
