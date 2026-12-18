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
    errorCells: [],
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

  function seededRand(seed, index) {
    let h = (seed ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function drawPoppedPixel(targetCtx, cx, cy, scale, color, t) {
    let popScale;
    if (t < 0.32) {
      const p = t / 0.32;
      const ease = 1 - Math.pow(1 - p, 2);
      popScale = 0.4 + 0.86 * ease;
    } else {
      const p = (t - 0.32) / 0.68;
      const ease = 1 - Math.pow(1 - p, 3);
      popScale = 1.26 - 0.26 * ease;
    }

    const size = Math.max(2, Math.round(scale * popScale));
    const x = Math.round(cx - size / 2);
    const y = Math.round(cy - size / 2);

    targetCtx.fillStyle = color;
    targetCtx.fillRect(x, y, size, size);

    if (t < 0.28) {
      targetCtx.fillStyle = `rgba(255, 255, 255, ${(1 - t / 0.28) * 0.4})`;
      targetCtx.fillRect(x, y, size, size);
    }

    targetCtx.strokeStyle = '#0a090d';
    targetCtx.lineWidth = 2;
    targetCtx.strokeRect(x, y, size, size);
  }

  function drawNotchedPixelBubble(targetCtx, bx, by, radius, alpha, color) {
    const r = Math.max(2, Math.round(radius));
    const px = Math.round(bx);
    const py = Math.round(by);
    targetCtx.fillStyle = color;
    targetCtx.globalAlpha = alpha;
    // Bords haut/bas/gauche/droite sans les coins (style anneau pixel art)
    targetCtx.fillRect(px - r + 1, py - r, Math.max(1, r * 2 - 2), 1);
    targetCtx.fillRect(px - r + 1, py + r - 1, Math.max(1, r * 2 - 2), 1);
    targetCtx.fillRect(px - r, py - r + 1, 1, Math.max(1, r * 2 - 2));
    targetCtx.fillRect(px + r - 1, py - r + 1, 1, Math.max(1, r * 2 - 2));
    // Reflet blanc en haut à gauche
    targetCtx.fillStyle = '#ffffff';
    targetCtx.fillRect(px - r + 1, py - r + 1, 1, 1);
  }

  function drawPixelSparkleCross(targetCtx, sx, sy, arm, color, alpha) {
    const px = Math.round(sx);
    const py = Math.round(sy);
    const a = Math.max(1, Math.round(arm));
    targetCtx.globalAlpha = alpha;
    targetCtx.fillStyle = color;
    targetCtx.fillRect(px - a, py, a * 2 + 1, 1);
    targetCtx.fillRect(px, py - a, 1, a * 2 + 1);
  }

  function drawCosmeticEffect(targetCtx, cx, cy, scale, color, effectId, t, seed = 1) {
    const eff = effectId || 'effect_classic';
    const u = Math.min(8, Math.max(2, Math.round(scale * 0.22)));
    const alpha = Math.max(0, 1 - t);

    targetCtx.save();

    if (eff === 'effect_classic') {
      const ringSize = Math.max(3, Math.round(scale * (1 + 0.85 * (1 - Math.pow(1 - t, 2)))));
      targetCtx.strokeStyle = `rgba(255, 190, 46, ${(alpha * 0.85).toFixed(2)})`;
      targetCtx.lineWidth = 2;
      targetCtx.strokeRect(
        Math.round(cx - ringSize / 2),
        Math.round(cy - ringSize / 2),
        ringSize,
        ringSize
      );
      targetCtx.restore();
      return;
    }

    if (eff === 'effect_sparks') {
      // Flash chaud initial sur l'impact
      if (t < 0.16) {
        const fArm = Math.round(scale * (0.75 + t * 2));
        targetCtx.fillStyle = '#ffffff';
        targetCtx.fillRect(Math.round(cx - fArm), Math.round(cy - 1), fArm * 2, 2);
        targetCtx.fillRect(Math.round(cx - 1), Math.round(cy - fArm), 2, fArm * 2);
      }
      // 10 escarbilles avec gravité réelle et refroidissement blanc -> jaune -> corail -> braise
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2 + (seededRand(seed, i) - 0.5) * 0.45;
        const speed = scale * (1.2 + seededRand(seed, 20 + i) * 1.9);
        const life = Math.min(1, t / (0.65 + seededRand(seed, 40 + i) * 0.35));
        if (life >= 1) continue;
        const gx = Math.round(cx + Math.cos(ang) * speed * life);
        const gy = Math.round(cy + Math.sin(ang) * speed * life + scale * 2.1 * life * life);
        const prevX = Math.round(cx + Math.cos(ang) * speed * Math.max(0, life - 0.08));
        const prevY = Math.round(cy + Math.sin(ang) * speed * Math.max(0, life - 0.08) + scale * 2.1 * Math.max(0, life - 0.08) * Math.max(0, life - 0.08));

        const cool = life < 0.2 ? '#ffffff' : life < 0.48 ? '#ffd635' : life < 0.78 ? '#ff5a36' : '#8f2514';
        targetCtx.globalAlpha = Math.max(0, 1 - life * 0.85);
        targetCtx.fillStyle = cool;
        targetCtx.fillRect(prevX, prevY, u, u);
        targetCtx.fillRect(gx, gy, u, u);
      }
      targetCtx.restore();
      return;
    }

    if (eff === 'effect_bubbles') {
      for (let i = 0; i < 6; i++) {
        const delay = i * 0.06;
        const localT = (t - delay) / (0.86 - delay * 0.4);
        if (localT <= 0 || localT >= 1.15) continue;

        const baseOff = (seededRand(seed, i) - 0.5) * scale * 1.7;
        const wobble = Math.sin(localT * Math.PI * 2 + i) * Math.max(1, scale * 0.16);
        const rise = scale * (0.45 + Math.min(1, localT) * (1.8 + seededRand(seed, 10 + i) * 1.2));
        const bx = cx + baseOff + wobble;
        const by = cy - rise;
        const radius = Math.max(2, Math.round(scale * (0.18 + (i % 3) * 0.07)));

        if (localT < 0.88) {
          drawNotchedPixelBubble(targetCtx, bx, by, radius, 0.92, i % 2 === 0 ? '#51e9f4' : '#8beeff');
        } else {
          // Éclatement net en 4 gouttelettes cardinales
          const popD = radius + (localT - 0.88) * scale * 1.5;
          const pAlpha = Math.max(0, 1 - (localT - 0.88) / 0.27);
          targetCtx.globalAlpha = pAlpha;
          targetCtx.fillStyle = '#d4fbff';
          const pSize = Math.max(1, Math.round(u * 0.7));
          targetCtx.fillRect(Math.round(bx - popD), Math.round(by), pSize, pSize);
          targetCtx.fillRect(Math.round(bx + popD), Math.round(by), pSize, pSize);
          targetCtx.fillRect(Math.round(bx), Math.round(by - popD), pSize, pSize);
          targetCtx.fillRect(Math.round(bx), Math.round(by + popD), pSize, pSize);
        }
      }
      targetCtx.restore();
      return;
    }

    if (eff === 'effect_neon_wave') {
      const stepT = Math.floor(t * 10) / 10;
      const rCyan = Math.round(scale * (0.95 + t * 1.85));
      const cAlpha = Math.max(0, 1 - stepT);
      targetCtx.strokeStyle = `rgba(81, 233, 244, ${cAlpha.toFixed(2)})`;
      targetCtx.lineWidth = 2;
      targetCtx.strokeRect(Math.round(cx - rCyan / 2), Math.round(cy - rCyan / 2), rCyan, rCyan);

      if (t > 0.14) {
        const rMag = Math.round(scale * (0.85 + (t - 0.14) * 1.75));
        const mAlpha = Math.max(0, 1 - (t - 0.14) / 0.86);
        targetCtx.strokeStyle = `rgba(217, 70, 239, ${mAlpha.toFixed(2)})`;
        targetCtx.strokeRect(Math.round(cx - rMag / 2), Math.round(cy - rMag / 2), rMag, rMag);
      }

      // 4 équerres de visée aux coins qui s'écartent
      const cDist = Math.round(scale * (0.65 + t * 1.15));
      const arm = Math.max(3, Math.round(scale * 0.32));
      const thick = Math.max(2, Math.round(u * 0.75));
      targetCtx.globalAlpha = alpha;
      targetCtx.fillStyle = '#ffffff';
      const signs = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
      for (const [sx, sy] of signs) {
        const ex = Math.round(cx + sx * cDist);
        const ey = Math.round(cy + sy * cDist);
        targetCtx.fillRect(sx < 0 ? ex : ex - arm, sy < 0 ? ey : ey - thick, arm, thick);
        targetCtx.fillRect(sx < 0 ? ex : ex - thick, sy < 0 ? ey : ey - arm, thick, arm);
      }
      targetCtx.restore();
      return;
    }

    if (eff === 'effect_confetti') {
      const palette = ['#ff5a36', '#ffd635', '#3ee082', '#51e9f4', '#e066ff', '#f3eee4'];
      for (let i = 0; i < 12; i++) {
        const vx = (seededRand(seed, i) - 0.5) * scale * 3.1;
        const vy = -scale * (1.2 + seededRand(seed, 30 + i) * 1.9);
        const drag = 1 - t * 0.35;
        const px = Math.round(cx + vx * t * drag);
        const py = Math.round(cy + vy * t + scale * 2.8 * t * t);
        const flip = Math.floor(t * 9 + i) % 2 === 0;
        const cw = flip ? Math.max(2, Math.round(u * 1.35)) : Math.max(2, Math.round(u * 0.8));
        const ch = flip ? Math.max(2, Math.round(u * 0.8)) : Math.max(2, Math.round(u * 1.35));

        targetCtx.globalAlpha = Math.min(1, alpha * 1.25);
        targetCtx.fillStyle = palette[i % palette.length];
        targetCtx.fillRect(px - Math.floor(cw / 2), py - Math.floor(ch / 2), cw, ch);
      }
      targetCtx.restore();
      return;
    }

    if (eff === 'effect_gold_star') {
      // Étoile RPG 16-bit : pic rapide vers 0.32 puis rétraction nette
      const flare = t < 0.32 ? (t / 0.32) : Math.max(0, 1 - (t - 0.32) / 0.68);
      const longArm = Math.round(scale * (0.45 + flare * 1.45));
      const thick = Math.max(2, Math.round(u * 0.85));

      targetCtx.globalAlpha = Math.min(1, flare * 1.2);
      targetCtx.fillStyle = '#ffd635';
      targetCtx.fillRect(Math.round(cx - longArm), Math.round(cy - thick / 2), longArm * 2, thick);
      targetCtx.fillRect(Math.round(cx - thick / 2), Math.round(cy - longArm), thick, longArm * 2);

      // Cœur blanc incandescent
      const coreArm = Math.max(2, Math.round(longArm * 0.45));
      targetCtx.fillStyle = '#fff8b8';
      targetCtx.fillRect(Math.round(cx - coreArm), Math.round(cy - 1), coreArm * 2, 2);
      targetCtx.fillRect(Math.round(cx - 1), Math.round(cy - coreArm), 2, coreArm * 2);

      // 4 petites croix satellites décalées
      const satCoords = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
      satCoords.forEach(([sx, sy], idx) => {
        const lt = (t - idx * 0.08) / 0.65;
        if (lt <= 0 || lt >= 1) return;
        const sFlare = lt < 0.4 ? lt / 0.4 : 1 - (lt - 0.4) / 0.6;
        const d = scale * (0.72 + idx * 0.08);
        drawPixelSparkleCross(
          targetCtx,
          cx + sx * d,
          cy + sy * d,
          Math.max(1, Math.round(u * 0.7 * sFlare)),
          '#fff8b8',
          sFlare
        );
      });
      targetCtx.restore();
      return;
    }

    if (eff === 'effect_pixel_burst') {
      if (t < 0.14) {
        const fSize = Math.round(scale * 1.35);
        targetCtx.fillStyle = 'rgba(255, 248, 184, 0.75)';
        targetCtx.fillRect(Math.round(cx - fSize / 2), Math.round(cy - fSize / 2), fSize, fSize);
      }
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + seededRand(seed, i) * 0.35;
        const spd = scale * (0.95 + seededRand(seed, 50 + i) * 1.45);
        const drag = 1 - t * 0.32;
        const px = Math.round(cx + Math.cos(a) * spd * t * drag);
        const py = Math.round(cy + Math.sin(a) * spd * t * drag + scale * 0.85 * t * t);
        const sz = i % 3 === 0 ? Math.max(2, Math.round(u * 1.25)) : u;

        targetCtx.globalAlpha = Math.max(0, 1 - t * 0.9);
        targetCtx.fillStyle = '#0a090d';
        targetCtx.fillRect(px - Math.floor(sz / 2) + 1, py - Math.floor(sz / 2) + 1, sz, sz);
        targetCtx.fillStyle = i % 4 === 0 ? '#ffbe2e' : (color || '#ff5a36');
        targetCtx.fillRect(px - Math.floor(sz / 2), py - Math.floor(sz / 2), sz, sz);
      }
      targetCtx.restore();
      return;
    }

    if (eff === 'effect_glitch') {
      const step = Math.floor(t * 9);
      const active = step < 7;
      if (!active) {
        targetCtx.restore();
        return;
      }

      const sliceH = Math.max(2, Math.round(scale / 3));
      const bw = Math.max(4, Math.round(scale * 1.05));
      for (let row = 0; row < 3; row++) {
        const dir = ((step + row) % 2 === 0 ? 1 : -1) * (1 + (step % 2));
        const shift = Math.round(dir * Math.max(2, scale * 0.32));
        const ry = Math.round(cy - scale / 2 + row * sliceH);
        targetCtx.globalAlpha = 0.82 * alpha;
        targetCtx.fillStyle = '#00f0ff';
        targetCtx.fillRect(Math.round(cx - bw / 2 - shift), ry, bw, sliceH);
        targetCtx.fillStyle = '#ff2e54';
        targetCtx.fillRect(Math.round(cx - bw / 2 + shift), ry, bw, sliceH);
      }
      // 3 artefacts pixel isolés qui clignotent autour
      for (let k = 0; k < 3; k++) {
        const ax = Math.round(cx + (seededRand(seed, step * 7 + k) - 0.5) * scale * 2.4);
        const ay = Math.round(cy + (seededRand(seed, step * 11 + k) - 0.5) * scale * 2.2);
        targetCtx.globalAlpha = 0.9 * alpha;
        targetCtx.fillStyle = k === 0 ? '#ffffff' : k === 1 ? '#00f0ff' : '#ff2e54';
        targetCtx.fillRect(ax, ay, Math.max(2, Math.round(u * 1.4)), Math.max(1, Math.round(u * 0.65)));
      }
      targetCtx.restore();
      return;
    }

    if (eff === 'effect_chroma_nova') {
      const spectrum = ['#ff5a36', '#ffbe2e', '#3ee082', '#51e9f4', '#a855f7', '#ff5a36', '#ffbe2e', '#51e9f4'];
      // Éclat losange central initial
      if (t < 0.22) {
        const dSize = Math.round(scale * (0.8 + t * 2.2));
        targetCtx.globalAlpha = 1 - t / 0.22;
        targetCtx.fillStyle = '#ffffff';
        targetCtx.fillRect(Math.round(cx - dSize), Math.round(cy - 1), dSize * 2, 2);
        targetCtx.fillRect(Math.round(cx - 1), Math.round(cy - dSize), 2, dSize * 2);
      }
      // 8 rayons spectraux ordonnés + traînée arrière
      const rNow = scale * (0.45 + t * 1.9);
      const rTrail = scale * (0.45 + Math.max(0, t - 0.14) * 1.9);
      const rot = t * (Math.PI * 0.65);
      for (let i = 0; i < 8; i++) {
        const a = rot + (i * Math.PI) / 4;
        const col = spectrum[i];
        targetCtx.globalAlpha = alpha * 0.45;
        targetCtx.fillStyle = col;
        targetCtx.fillRect(
          Math.round(cx + Math.cos(a) * rTrail - u / 2),
          Math.round(cy + Math.sin(a) * rTrail - u / 2),
          u,
          u
        );
        targetCtx.globalAlpha = alpha;
        targetCtx.fillRect(
          Math.round(cx + Math.cos(a) * rNow - u / 2),
          Math.round(cy + Math.sin(a) * rNow - u / 2),
          u,
          u
        );
      }
      // Poussière scintillante en fin de vie
      if (t > 0.35) {
        for (let k = 0; k < 4; k++) {
          const ka = (k * Math.PI) / 2 + Math.PI / 4;
          const kd = scale * (0.7 + t * 1.2);
          drawPixelSparkleCross(
            targetCtx,
            cx + Math.cos(ka) * kd,
            cy + Math.sin(ka) * kd,
            Math.max(1, Math.round(u * 0.6 * alpha)),
            '#ffffff',
            alpha * 0.85
          );
        }
      }
      targetCtx.restore();
    }
  }

  function drawEffectPreview(targetCtx, cx, cy, scale, color, effectId, t, seed = 42) {
    const safeT = Math.min(0.999, Math.max(0, t));
    drawPoppedPixel(targetCtx, cx, cy, scale, color, safeT);
    drawCosmeticEffect(targetCtx, cx, cy, scale, color, effectId, safeT, seed);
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

      ctx.save();
      drawPoppedPixel(ctx, cx, cy, state.scale, anim.color, t);
      ctx.restore();
      drawCosmeticEffect(ctx, cx, cy, state.scale, anim.color, anim.effectId, t, anim.seed);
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

  function renderErrorHighlightCells(now) {
    if (state.errorCells.length === 0) return false;
    const pulse = 0.55 + 0.4 * Math.sin(now / 180);
    const w = state.viewportWidth;
    const h = state.viewportHeight;
    const size = Math.max(4, state.scale);
    const pad = (size - state.scale) / 2;

    ctx.save();
    ctx.fillStyle = `rgba(255, 71, 87, ${(pulse * 0.28).toFixed(2)})`;
    ctx.strokeStyle = `rgba(255, 71, 87, ${pulse.toFixed(2)})`;
    ctx.lineWidth = state.scale >= 8 ? 2 : 1.5;

    for (const cell of state.errorCells) {
      const px = state.offsetX + cell.x * state.scale - pad;
      const py = state.offsetY + cell.y * state.scale - pad;
      if (px + size < 0 || py + size < 0 || px > w || py > h) continue;
      ctx.fillRect(px, py, size, size);
      ctx.strokeRect(px, py, size, size);
      if (state.scale >= 10) {
        const inset = Math.max(2, Math.round(size * 0.22));
        ctx.beginPath();
        ctx.moveTo(px + inset, py + inset);
        ctx.lineTo(px + size - inset, py + size - inset);
        ctx.moveTo(px + size - inset, py + inset);
        ctx.lineTo(px + inset, py + size - inset);
        ctx.stroke();
      }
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
    const animatingErrors = renderErrorHighlightCells(now);
    if (animatingCamera || animatingHalo || animatingHighlight || animatingErrors) {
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
      const now = global.performance.now();
      state.animations = state.animations.filter((a) => a.x !== x || a.y !== y);
      state.animations.push({
        x,
        y,
        color,
        kind: kind === 'erase' ? 'erase' : 'place',
        effectId: effectId || 'effect_classic',
        seed: ((x * 73856093) ^ (y * 19349663) ^ Math.floor(now)) >>> 0,
        startTime: now,
        duration: kind === 'erase' ? 220 : (effectId && effectId !== 'effect_classic' ? 460 : 260)
      });
    }
    scheduleRender();
  }

  /**
   * Joue uniquement un effet visuel à la coordonnée (x, y) sans modifier le pixel.
   */
  function playEffect(x, y, color, effectId = 'effect_classic') {
    if (x < 0 || x >= state.gridWidth || y < 0 || y >= state.gridHeight) return;
    const now = global.performance.now();
    state.animations = state.animations.filter((a) => a.x !== x || a.y !== y);
    state.animations.push({
      x,
      y,
      color: color || '#ffffff',
      kind: 'place',
      effectId: effectId || 'effect_classic',
      seed: ((x * 73856093) ^ (y * 19349663) ^ Math.floor(now)) >>> 0,
      startTime: now,
      duration: effectId && effectId !== 'effect_classic' ? 460 : 260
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

  function setErrorHighlightCells(cells) {
    state.errorCells = Array.isArray(cells) ? cells : [];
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
    drawEffectPreview,
    getPixelColor,
    zoomBy,
    panBy,
    panToGrid,
    setRecentHalo,
    setHighlightCells,
    setErrorHighlightCells,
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
