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

  function getEffectDuration(effectId) {
    if (!effectId || effectId === 'effect_classic') return 280;
    if (effectId === 'effect_pixel_burst') return 580;
    if (effectId === 'effect_chroma_nova') return 620;
    return 520;
  }

  function drawNotchedPixelBubble(targetCtx, bx, by, radius, alpha, color, showPinkGlint = false) {
    const r = Math.max(2, Math.round(radius));
    const px = Math.round(bx);
    const py = Math.round(by);
    targetCtx.globalAlpha = alpha;
    // Contour fin pixel art sans coins pour former un vrai anneau creux
    targetCtx.fillStyle = color;
    targetCtx.fillRect(px - r + 1, py - r, Math.max(1, r * 2 - 2), 1);
    targetCtx.fillRect(px - r + 1, py + r - 1, Math.max(1, r * 2 - 2), 1);
    targetCtx.fillRect(px - r, py - r + 1, 1, Math.max(1, r * 2 - 2));
    targetCtx.fillRect(px + r - 1, py - r + 1, 1, Math.max(1, r * 2 - 2));
    // Reflet spéculaire blanc haut-gauche
    targetCtx.fillStyle = '#ffffff';
    targetCtx.fillRect(px - r + 1, py - r + 1, 1, 1);
    if (r >= 4) {
      targetCtx.fillRect(px - r + 2, py - r + 1, 1, 1);
    }
    if (showPinkGlint && r >= 3) {
      targetCtx.fillStyle = '#ff99cc';
      targetCtx.fillRect(px + r - 2, py + r - 2, 1, 1);
    }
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

  function drawPixelDiamondOutline(targetCtx, cx, cy, radius, color, alpha) {
    const r = Math.max(2, Math.round(radius));
    const px = Math.round(cx);
    const py = Math.round(cy);
    targetCtx.globalAlpha = alpha;
    targetCtx.fillStyle = color;
    for (let dy = -r; dy <= r; dy++) {
      const dx = r - Math.abs(dy);
      targetCtx.fillRect(px - dx, py + dy, 2, 2);
      if (dx > 0) {
        targetCtx.fillRect(px + dx - 1, py + dy, 2, 2);
      }
    }
  }

  function drawPixelBlockOutlined(targetCtx, cx, cy, size, fill, alpha) {
    const sz = Math.max(2, Math.round(size));
    const x = Math.round(cx - sz / 2);
    const y = Math.round(cy - sz / 2);
    targetCtx.globalAlpha = alpha;
    targetCtx.fillStyle = '#0a090d';
    targetCtx.fillRect(x - 1, y - 1, sz + 2, sz + 2);
    targetCtx.fillStyle = fill;
    targetCtx.fillRect(x, y, sz, sz);
  }

  function drawCosmeticEffect(targetCtx, cx, cy, scale, color, effectId, t, seed = 1) {
    const eff = effectId || 'effect_classic';
    const u = Math.min(7, Math.max(2, Math.round(scale * 0.2)));
    const alpha = Math.max(0, 1 - t);

    targetCtx.save();

    if (eff === 'effect_classic') {
      const easeOut = 1 - Math.pow(1 - t, 2);
      const ringSize = Math.max(4, Math.round(scale * (1 + 0.9 * easeOut)));
      const left = Math.round(cx - ringSize / 2);
      const top = Math.round(cy - ringSize / 2);
      targetCtx.strokeStyle = `rgba(255, 190, 46, ${(alpha * 0.88).toFixed(2)})`;
      targetCtx.lineWidth = 2;
      targetCtx.strokeRect(left, top, ringSize, ringSize);

      // Coins lumineux nets en 1er quart d'animation
      if (t < 0.7) {
        const tick = Math.max(2, Math.round(scale * 0.22));
        targetCtx.globalAlpha = (1 - t / 0.7) * 0.95;
        targetCtx.fillStyle = '#fff3b8';
        targetCtx.fillRect(left - 1, top - 1, tick, 2);
        targetCtx.fillRect(left - 1, top - 1, 2, tick);
        targetCtx.fillRect(left + ringSize - tick + 1, top + ringSize - 1, tick, 2);
        targetCtx.fillRect(left + ringSize - 1, top + ringSize - tick + 1, 2, tick);
      }
      targetCtx.restore();
      return;
    }

    if (eff === 'effect_sparks') {
      // 1) Éclair d'arc électrique blanc-bleuté à l'impact
      if (t < 0.16) {
        const p = 1 - t / 0.16;
        const fArm = Math.round(scale * (0.65 + (1 - p) * 0.8));
        drawPixelSparkleCross(targetCtx, cx, cy, fArm, '#e0fbff', p * 0.95);
        drawPixelSparkleCross(targetCtx, cx, cy, Math.max(2, Math.round(fArm * 0.6)), '#ffffff', p);
      }
      // 2) Légère fumerolle grise montante
      if (t > 0.12 && t < 0.85) {
        const st = (t - 0.12) / 0.73;
        targetCtx.globalAlpha = (1 - st) * 0.45;
        targetCtx.fillStyle = '#9b95a8';
        targetCtx.fillRect(Math.round(cx + scale * 0.2 + st * scale * 0.35), Math.round(cy - scale * (0.45 + st * 1.15)), u, u);
        targetCtx.fillRect(Math.round(cx - scale * 0.18 - st * scale * 0.2), Math.round(cy - scale * (0.35 + st * 0.9)), Math.max(1, u - 1), Math.max(1, u - 1));
      }
      // 3) 14 escarbilles chaudes avec traînée 2 segments, ombre de contraste et refroidissement
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2 + (seededRand(seed, i) - 0.5) * 0.42;
        const speed = scale * (1.25 + seededRand(seed, 20 + i) * 2.15);
        const life = Math.min(1, t / (0.6 + seededRand(seed, 40 + i) * 0.38));
        if (life >= 1) continue;

        const gx = Math.round(cx + Math.cos(ang) * speed * life);
        const gy = Math.round(cy + Math.sin(ang) * speed * life + scale * 2.35 * life * life);
        const t1 = Math.max(0, life - 0.06);
        const p1x = Math.round(cx + Math.cos(ang) * speed * t1);
        const p1y = Math.round(cy + Math.sin(ang) * speed * t1 + scale * 2.35 * t1 * t1);
        const t2 = Math.max(0, life - 0.12);
        const p2x = Math.round(cx + Math.cos(ang) * speed * t2);
        const p2y = Math.round(cy + Math.sin(ang) * speed * t2 + scale * 2.35 * t2 * t2);

        const headCol = life < 0.2 ? '#ffffff' : life < 0.46 ? '#fff3a1' : life < 0.74 ? '#ffbe2e' : '#ff5a36';
        const tailCol = life < 0.35 ? '#ffd635' : life < 0.7 ? '#ff5a36' : '#8f2514';

        targetCtx.globalAlpha = Math.max(0, (1 - life * 0.8) * 0.55);
        targetCtx.fillStyle = tailCol;
        targetCtx.fillRect(p2x, p2y, Math.max(1, u - 1), Math.max(1, u - 1));
        targetCtx.globalAlpha = Math.max(0, (1 - life * 0.8) * 0.8);
        targetCtx.fillRect(p1x, p1y, u, u);

        targetCtx.globalAlpha = Math.max(0, 1 - life * 0.75);
        targetCtx.fillStyle = '#0a090d';
        targetCtx.fillRect(gx + 1, gy + 1, u, u);
        targetCtx.fillStyle = headCol;
        targetCtx.fillRect(gx, gy, u, u);
      }
      targetCtx.restore();
      return;
    }

    if (eff === 'effect_bubbles') {
      // Onde d'impact aquatique discrète au départ
      if (t < 0.34) {
        const wt = t / 0.34;
        const wr = Math.round(scale * (0.65 + wt * 0.9));
        targetCtx.strokeStyle = `rgba(81, 233, 244, ${((1 - wt) * 0.65).toFixed(2)})`;
        targetCtx.lineWidth = 1.5;
        targetCtx.strokeRect(Math.round(cx - wr), Math.round(cy - wr * 0.45), wr * 2, Math.max(3, Math.round(wr * 0.9)));
      }
      // 7 bulles creuses pixel art qui montent, oscillent, grossissent légèrement et claquent
      for (let i = 0; i < 7; i++) {
        const delay = i * 0.055;
        const localT = (t - delay) / (0.85 - delay * 0.35);
        if (localT <= 0 || localT >= 1.2) continue;

        const baseOff = (seededRand(seed, i) - 0.5) * scale * 1.9;
        const wobble = Math.sin(localT * Math.PI * 2.4 + i * 1.3) * Math.max(1.5, scale * 0.22);
        const rise = scale * (0.35 + Math.min(1, localT) * (1.95 + seededRand(seed, 10 + i) * 1.35));
        const bx = cx + baseOff + wobble;
        const by = cy - rise;
        const radius = Math.max(2, Math.round(scale * (0.18 + (i % 3) * 0.08 + Math.min(1, localT) * 0.06)));

        if (localT < 0.86) {
          drawNotchedPixelBubble(
            targetCtx,
            bx,
            by,
            radius,
            0.94,
            i % 2 === 0 ? '#51e9f4' : '#8beeff',
            i % 2 === 0
          );
        } else {
          // Éclatement croix + gouttelettes
          const popP = (localT - 0.86) / 0.34;
          const pAlpha = Math.max(0, 1 - popP);
          const popD = radius + popP * scale * 0.95;
          targetCtx.globalAlpha = pAlpha;
          targetCtx.fillStyle = i % 3 === 0 ? '#ff99cc' : '#d4fbff';
          const pSize = Math.max(1, Math.round(u * 0.75));
          targetCtx.fillRect(Math.round(bx - popD), Math.round(by - 1), pSize, pSize);
          targetCtx.fillRect(Math.round(bx + popD), Math.round(by - 1), pSize, pSize);
          targetCtx.fillRect(Math.round(bx - 1), Math.round(by - popD), pSize, pSize);
          targetCtx.fillRect(Math.round(bx - 1), Math.round(by + popD), pSize, pSize);
        }
      }
      targetCtx.restore();
      return;
    }

    if (eff === 'effect_neon_wave') {
      // Cœur flash cyan
      if (t < 0.14) {
        const fAlpha = 1 - t / 0.14;
        const fSz = Math.round(scale * 1.25);
        targetCtx.fillStyle = `rgba(180, 252, 255, ${(fAlpha * 0.75).toFixed(2)})`;
        targetCtx.fillRect(Math.round(cx - fSz / 2), Math.round(cy - fSz / 2), fSz, fSz);
      }

      // Onde losange cyan en expansion
      const diaRadius = Math.round(scale * (0.6 + t * 1.45));
      drawPixelDiamondOutline(targetCtx, cx, cy, diaRadius, '#51e9f4', Math.max(0, 1 - t * 0.9));

      // Onde carrée magenta décalée
      if (t > 0.12) {
        const mt = (t - 0.12) / 0.88;
        const rMag = Math.round(scale * (0.8 + mt * 1.95));
        targetCtx.strokeStyle = `rgba(224, 64, 251, ${Math.max(0, 1 - mt).toFixed(2)})`;
        targetCtx.lineWidth = 2;
        targetCtx.strokeRect(Math.round(cx - rMag / 2), Math.round(cy - rMag / 2), rMag, rMag);
      }

      // 4 équerres de visée aux coins + mini traits horizontaux rétro
      const cDist = Math.round(scale * (0.62 + t * 1.25));
      const arm = Math.max(3, Math.round(scale * 0.34));
      const thick = Math.max(2, Math.round(u * 0.75));
      targetCtx.globalAlpha = alpha;
      const signs = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
      for (const [sx, sy] of signs) {
        const ex = Math.round(cx + sx * cDist);
        const ey = Math.round(cy + sy * cDist);
        targetCtx.fillStyle = '#ffffff';
        targetCtx.fillRect(sx < 0 ? ex : ex - arm, sy < 0 ? ey : ey - thick, arm, thick);
        targetCtx.fillRect(sx < 0 ? ex : ex - thick, sy < 0 ? ey : ey - arm, thick, arm);
      }
      targetCtx.restore();
      return;
    }

    if (eff === 'effect_confetti') {
      if (t < 0.14) {
        drawPixelSparkleCross(targetCtx, cx, cy, Math.round(scale * 0.8), '#fff8b8', 1 - t / 0.14);
      }
      const palette = ['#ff5a36', '#ffd635', '#3ee082', '#51e9f4', '#e066ff', '#ffffff'];
      for (let i = 0; i < 16; i++) {
        const spread = (seededRand(seed, i) - 0.5) * scale * 3.5;
        const launchUp = -scale * (1.35 + seededRand(seed, 30 + i) * 2.05);
        const drag = 1 - t * 0.32;
        const flutter = Math.sin(t * 14 + i * 1.7) * Math.max(1, scale * 0.12);
        const px = Math.round(cx + spread * t * drag + flutter);
        const py = Math.round(cy + launchUp * t + scale * 3.05 * t * t);
        const phase = Math.floor(t * 10 + i * 1.3) % 3;
        const cw = phase === 0 ? Math.max(2, Math.round(u * 1.5)) : phase === 1 ? Math.max(2, Math.round(u * 0.8)) : u;
        const ch = phase === 0 ? Math.max(2, Math.round(u * 0.8)) : phase === 1 ? Math.max(2, Math.round(u * 1.5)) : u;

        targetCtx.globalAlpha = Math.min(1, alpha * 1.25);
        targetCtx.fillStyle = '#0a090d';
        targetCtx.fillRect(px - Math.floor(cw / 2) + 1, py - Math.floor(ch / 2) + 1, cw, ch);
        targetCtx.fillStyle = palette[i % palette.length];
        targetCtx.fillRect(px - Math.floor(cw / 2), py - Math.floor(ch / 2), cw, ch);
      }
      targetCtx.restore();
      return;
    }

    if (eff === 'effect_gold_star') {
      // Halo losange ambré discret
      const hEase = 1 - Math.pow(1 - t, 2);
      drawPixelDiamondOutline(targetCtx, cx, cy, scale * (0.75 + hEase * 1.15), '#ffbe2e', alpha * 0.65);

      // Étoile RPG 16-bit effilée : pic rapide vers 0.26 puis rétraction nette
      const flare = t < 0.26 ? (t / 0.26) : Math.max(0, 1 - (t - 0.26) / 0.74);
      const longArm = Math.round(scale * (0.4 + flare * 1.75));
      const baseThick = Math.max(2, Math.round(u * (0.65 + flare * 0.65)));

      if (longArm >= 2) {
        targetCtx.globalAlpha = Math.min(1, flare * 1.25);
        // Base dorée large près du cœur + pointes effilées 1px blanc-doré
        targetCtx.fillStyle = '#ffa800';
        const midArm = Math.max(2, Math.round(longArm * 0.62));
        targetCtx.fillRect(Math.round(cx - midArm), Math.round(cy - baseThick / 2), midArm * 2, baseThick);
        targetCtx.fillRect(Math.round(cx - baseThick / 2), Math.round(cy - midArm), baseThick, midArm * 2);

        targetCtx.fillStyle = '#ffd635';
        targetCtx.fillRect(Math.round(cx - longArm), Math.round(cy - 1), longArm * 2, 2);
        targetCtx.fillRect(Math.round(cx - 1), Math.round(cy - longArm), 2, longArm * 2);

        // Pointes diagonales plus courtes
        const diagArm = Math.max(2, Math.round(longArm * 0.48));
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          for (let k = 2; k <= diagArm; k += 2) {
            targetCtx.fillRect(Math.round(cx + sx * k - 1), Math.round(cy + sy * k - 1), 2, 2);
          }
        }

        // Cœur blanc brillant
        const cArm = Math.max(2, Math.round(longArm * 0.36));
        targetCtx.fillStyle = '#ffffff';
        targetCtx.fillRect(Math.round(cx - cArm), Math.round(cy - 1), cArm * 2, 2);
        targetCtx.fillRect(Math.round(cx - 1), Math.round(cy - cArm), 2, cArm * 2);
      }

      // 6 petites croix scintillantes décalées
      const satOffsets = [
        [-0.9, -0.75], [0.95, -0.8], [-1.0, 0.7],
        [0.85, 0.9], [0.05, -1.25], [-0.15, 1.25]
      ];
      satOffsets.forEach(([ox, oy], idx) => {
        const lt = (t - idx * 0.07) / 0.58;
        if (lt <= 0 || lt >= 1) return;
        const sFlare = lt < 0.35 ? lt / 0.35 : 1 - (lt - 0.35) / 0.65;
        drawPixelSparkleCross(
          targetCtx,
          cx + ox * scale,
          cy + oy * scale,
          Math.max(1, Math.round(u * 0.85 * sFlare)),
          idx % 2 === 0 ? '#ffffff' : '#fff3a1',
          sFlare
        );
      });
      targetCtx.restore();
      return;
    }

    if (eff === 'effect_pixel_burst') {
      // Stade 1 : flash blanc d'impact + onde de choc dorée rapide
      if (t < 0.24) {
        const sp = 1 - t / 0.24;
        drawPixelDiamondOutline(targetCtx, cx, cy, scale * (0.75 + (1 - sp) * 1.45), '#ffbe2e', sp * 0.9);
        if (t < 0.16) {
          const fp = 1 - t / 0.16;
          drawPixelSparkleCross(targetCtx, cx, cy, Math.round(scale * (0.9 + (1 - fp) * 0.85)), '#ffffff', fp);
        }
      }

      // Stade 2 : boule de feu arcade en lobes pixelisés + 2 détonations secondaires
      const lobes = [
        { ox: 0, oy: 0, delay: 0.0, dur: 0.78, maxR: 1.05, drift: 0.0 },
        { ox: -0.58, oy: -0.45, delay: 0.04, dur: 0.78, maxR: 0.8, drift: 0.35 },
        { ox: 0.62, oy: -0.38, delay: 0.06, dur: 0.76, maxR: 0.76, drift: 0.35 },
        { ox: -0.52, oy: 0.48, delay: 0.08, dur: 0.76, maxR: 0.72, drift: 0.28 },
        { ox: 0.54, oy: 0.46, delay: 0.1, dur: 0.76, maxR: 0.74, drift: 0.28 },
        { ox: -0.08, oy: -0.78, delay: 0.16, dur: 0.72, maxR: 0.68, drift: 0.5 },
        { ox: 0.74, oy: 0.08, delay: 0.26, dur: 0.68, maxR: 0.64, drift: 0.42 },
        { ox: -0.76, oy: 0.04, delay: 0.2, dur: 0.7, maxR: 0.62, drift: 0.42 }
      ];

      for (let i = 0; i < lobes.length; i++) {
        const lobe = lobes[i];
        const lt = (t - lobe.delay) / lobe.dur;
        if (lt <= 0 || lt >= 1) continue;

        const expand = lt < 0.32 ? (lt / 0.32) : 1;
        const shrink = lt > 0.55 ? 1 - (lt - 0.55) / 0.45 : 1;
        const size = Math.max(2, Math.round(scale * lobe.maxR * (0.45 + 0.55 * Math.sin(expand * Math.PI * 0.5)) * shrink));

        // Rampe arcade blanc -> jaune vif -> corail -> rouge sombre -> fumée rétro
        const fireCol =
          lt < 0.2
            ? '#ffffff'
            : lt < 0.42
              ? '#ffd635'
              : lt < 0.66
                ? '#ff5a36'
                : lt < 0.84
                  ? '#9e1c2b'
                  : '#474159';

        const lx = cx + lobe.ox * scale * (0.65 + lt * 0.55);
        const ly = cy + lobe.oy * scale * (0.65 + lt * 0.55) - lobe.drift * scale * lt;
        drawPixelBlockOutlined(targetCtx, lx, ly, size, fireCol, lt > 0.86 ? (1 - lt) / 0.14 : 0.96);

        // Reflet blanc incandescent au centre pendant le début du lobe
        if (lt >= 0.14 && lt < 0.46 && size >= 6) {
          const inner = Math.max(2, Math.round(size * 0.42));
          targetCtx.fillStyle = '#fff8b8';
          targetCtx.fillRect(Math.round(lx - inner / 2), Math.round(ly - inner / 2), inner, inner);
        }
      }

      // Stade 3 : 10 débris du pixel posé + braises incandescentes
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + seededRand(seed, i) * 0.38;
        const spd = scale * (1.35 + seededRand(seed, 50 + i) * 1.9);
        const drag = 1 - Math.pow(t, 1.35) * 0.34;
        const px = Math.round(cx + Math.cos(a) * spd * t * drag);
        const py = Math.round(cy + Math.sin(a) * spd * t * drag + scale * 1.35 * t * t);
        const sz = i % 3 === 0 ? Math.max(2, Math.round(u * 1.25)) : u;

        targetCtx.globalAlpha = Math.max(0, 1 - Math.pow(t, 1.6));
        targetCtx.fillStyle = '#0a090d';
        targetCtx.fillRect(px - Math.floor(sz / 2) + 1, py - Math.floor(sz / 2) + 1, sz, sz);
        targetCtx.fillStyle = i % 4 === 0 ? '#ffd635' : i % 4 === 1 ? '#ff5a36' : (color || '#ff5a36');
        targetCtx.fillRect(px - Math.floor(sz / 2), py - Math.floor(sz / 2), sz, sz);
      }
      targetCtx.restore();
      return;
    }

    if (eff === 'effect_glitch') {
      const step = Math.floor(t * 10);
      if (step >= 9) {
        targetCtx.restore();
        return;
      }

      const sliceH = Math.max(2, Math.round(scale / 4));
      const bw = Math.max(4, Math.round(scale * 1.1));
      for (let row = 0; row < 4; row++) {
        const jitterRand = seededRand(seed, step * 13 + row);
        const dir = jitterRand > 0.5 ? 1 : -1;
        const shift = Math.round(dir * Math.max(2, scale * (0.22 + jitterRand * 0.45)));
        const ry = Math.round(cy - scale / 2 + row * sliceH);

        targetCtx.globalAlpha = 0.88 * alpha;
        targetCtx.fillStyle = '#00f0ff';
        targetCtx.fillRect(Math.round(cx - bw / 2 - shift), ry, bw, sliceH);
        targetCtx.fillStyle = '#ff2e54';
        targetCtx.fillRect(Math.round(cx - bw / 2 + shift), ry, bw, sliceH);

        if (row === step % 4) {
          targetCtx.fillStyle = '#ffffff';
          targetCtx.fillRect(Math.round(cx - bw * 0.8 + dir * scale * 0.4), ry, Math.round(bw * 1.2), 1);
        }
      }
      // 5 blocs de corruption qui clignotent
      for (let k = 0; k < 5; k++) {
        const ax = Math.round(cx + (seededRand(seed, step * 7 + k) - 0.5) * scale * 2.6);
        const ay = Math.round(cy + (seededRand(seed, step * 11 + k) - 0.5) * scale * 2.2);
        targetCtx.globalAlpha = 0.92 * alpha;
        targetCtx.fillStyle = k === 0 ? '#ffffff' : k % 2 === 0 ? '#00f0ff' : '#ff2e54';
        targetCtx.fillRect(ax, ay, Math.max(2, Math.round(u * 1.5)), Math.max(1, Math.round(u * 0.6)));
      }
      targetCtx.restore();
      return;
    }

    if (eff === 'effect_chroma_nova') {
      const spectrum = ['#ff5a36', '#ffbe2e', '#ffd635', '#3ee082', '#51e9f4', '#c87cff'];

      // Stade 1 : éclat prismatique + anneau losange blanc/cyan
      if (t < 0.28) {
        const p1 = 1 - t / 0.28;
        drawPixelDiamondOutline(targetCtx, cx, cy, scale * (0.65 + (1 - p1) * 1.35), '#ffffff', p1 * 0.9);
        drawPixelSparkleCross(targetCtx, cx, cy, Math.round(scale * (0.8 + (1 - p1) * 1.1)), '#51e9f4', p1);
      }

      // Stade 2 : 12 éclats spectraux ordonnés avec double traînée en spirale légère
      const rNow = scale * (0.45 + Math.pow(t, 0.82) * 2.15);
      const rTrail1 = scale * (0.45 + Math.pow(Math.max(0, t - 0.08), 0.82) * 2.15);
      const rTrail2 = scale * (0.45 + Math.pow(Math.max(0, t - 0.16), 0.82) * 2.15);
      const rot = t * (Math.PI * 0.72);

      for (let i = 0; i < 12; i++) {
        const a = rot + (i * Math.PI) / 6;
        const col = spectrum[i % spectrum.length];
        const headSz = i % 2 === 0 ? Math.max(2, Math.round(u * 1.15)) : u;

        targetCtx.globalAlpha = alpha * 0.3;
        targetCtx.fillStyle = col;
        targetCtx.fillRect(
          Math.round(cx + Math.cos(a - 0.08) * rTrail2 - u / 2),
          Math.round(cy + Math.sin(a - 0.08) * rTrail2 - u / 2),
          Math.max(1, u - 1),
          Math.max(1, u - 1)
        );

        targetCtx.globalAlpha = alpha * 0.6;
        targetCtx.fillRect(
          Math.round(cx + Math.cos(a - 0.04) * rTrail1 - u / 2),
          Math.round(cy + Math.sin(a - 0.04) * rTrail1 - u / 2),
          u,
          u
        );

        targetCtx.globalAlpha = Math.min(1, alpha * 1.15);
        targetCtx.fillStyle = '#0a090d';
        targetCtx.fillRect(
          Math.round(cx + Math.cos(a) * rNow - headSz / 2) + 1,
          Math.round(cy + Math.sin(a) * rNow - headSz / 2) + 1,
          headSz,
          headSz
        );
        targetCtx.fillStyle = col;
        targetCtx.fillRect(
          Math.round(cx + Math.cos(a) * rNow - headSz / 2),
          Math.round(cy + Math.sin(a) * rNow - headSz / 2),
          headSz,
          headSz
        );
      }

      // Étoile blanche interne à rotation inversée
      if (t < 0.72) {
        const it = t / 0.72;
        const iFlare = it < 0.35 ? it / 0.35 : 1 - (it - 0.35) / 0.65;
        drawPixelSparkleCross(targetCtx, cx, cy, Math.max(2, Math.round(scale * (0.45 + iFlare * 0.75))), '#ffffff', iFlare * 0.9);
      }

      // Stade 3 : poussière d'étoiles prismatique qui scintille au bord
      if (t > 0.38) {
        const dt = (t - 0.38) / 0.62;
        const dustFade = Math.max(0, 1 - dt);
        for (let k = 0; k < 6; k++) {
          const ka = -rot * 0.6 + (k * Math.PI) / 3;
          const kd = scale * (0.85 + dt * 1.45);
          drawPixelSparkleCross(
            targetCtx,
            cx + Math.cos(ka) * kd,
            cy + Math.sin(ka) * kd,
            Math.max(1, Math.round(u * 0.7 * dustFade)),
            k % 2 === 0 ? '#ffffff' : spectrum[k],
            dustFade * 0.92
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
        duration: kind === 'erase' ? 220 : getEffectDuration(effectId)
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
      duration: getEffectDuration(effectId)
    });
    scheduleRender();
  }

  function getCenterGridCell() {
    const gx = Math.floor((state.viewportWidth / 2 - state.offsetX) / state.scale);
    const gy = Math.floor((state.viewportHeight / 2 - state.offsetY) / state.scale);
    return {
      x: Math.max(0, Math.min(state.gridWidth - 1, gx)),
      y: Math.max(0, Math.min(state.gridHeight - 1, gy))
    };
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
    getEffectDuration,
    getCenterGridCell,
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
