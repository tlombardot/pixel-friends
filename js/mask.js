/**
 * Moteur de calque modèle (Masque Pixel Art) pour aider au tracé sur la toile.
 * Supporte l'import d'images locales, des modèles intégrés, la quantification
 * sur la palette de 20 couleurs, le mode Calque ou Points et la persistance locale.
 */
(function (global) {
  'use strict';

  const PixelWar = (global.PixelWar = global.PixelWar || {});
  const Config = PixelWar.Config;

  const PRESETS = {
    heart: {
      name: 'Cœur',
      grid: [
        '..RRR...RRR..',
        '.RRRRR.RRRRR.',
        'RRWWWRRRRRRRR',
        'RRWWRRRRRRRRR',
        'RRRRRRRRRRRRR',
        'RRRRRRRRRRRRR',
        '.RRRRRRRRRRR.',
        '..RRRRRRRRR..',
        '...RRRRRRR...',
        '....RRRRR....',
        '.....RRR.....',
        '......R......'
      ],
      colors: { R: '#BE0039', W: '#FFFFFF' }
    },
    sword: {
      name: 'Épée',
      grid: [
        '..........CC',
        '.........CCC',
        '........CCC.',
        '.......CCC..',
        '..B...CCC...',
        '...B.CCC....',
        '....BBB.....',
        '...GYB......',
        '..GY..B.....',
        '.GY.........',
        'YY..........'
      ],
      colors: { C: '#51E9F4', B: '#3690EA', G: '#9C6926', Y: '#FFD635' }
    },
    ghost: {
      name: 'Fantôme',
      grid: [
        '....PPPPPP....',
        '..PPPPPPPPPP..',
        '.PPPPPPPPPPPP.',
        '.PPPPPPPPPPPP.',
        'PPWWBPPPPWWBPP',
        'PPWBBPPPPWBBPP',
        'PPWBBPPPPWBBPP',
        'PPPPPPPPPPPPPP',
        'PPPPPPPPPPPPPP',
        'PPPPPPPPPPPPPP',
        'PPPPPPPPPPPPPP',
        'PPP.PPPPPP.PPP',
        'PP...PPPP...PP'
      ],
      colors: { P: '#51E9F4', W: '#FFFFFF', B: '#222222' }
    }
  };

  const COLOR_MATCH_TOLERANCE = 110;

  function rgbToHex(r, g, b) {
    const h = (n) => n.toString(16).padStart(2, '0').toUpperCase();
    return `#${h(r)}${h(g)}${h(b)}`;
  }

  function parseHexRgb(hex) {
    if (typeof hex !== 'string' || hex.length !== 7 || hex[0] !== '#') return null;
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return [r, g, b];
  }

  /**
   * Distance perceptuelle Redmean entre deux couleurs RGB (0 = identique).
   */
  function colorDistance(r1, g1, b1, r2, g2, b2) {
    const rMean = (r1 + r2) * 0.5;
    const dr = r1 - r2;
    const dg = g1 - g2;
    const db = b1 - b2;
    return Math.sqrt(
      ((512 + rMean) / 256) * dr * dr +
      4 * dg * dg +
      ((767 - rMean) / 256) * db * db
    );
  }

  let sourceCanvas = null;
  let bufferCanvas = null;
  let bufferCtx = null;
  let onChangeCallback = () => {};
  const sharedDecodeCache = new Map();

  const state = {
    active: false,
    visible: true,
    mode: 'overlay', // 'overlay' | 'dots'
    opacity: 0.5,
    x: 0,
    y: 0,
    width: 32,
    height: 32,
    sourceWidth: 32,
    sourceHeight: 32,
    sharedMaskId: null,
    title: '',
    pixelGrid: [], // Tableau plat (width * height) de hex #RRGGBB ou null
    pixelRgb: null // Uint8Array (width * height * 3) pour comparaison perceptuelle rapide
  };

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function getGridBounds() {
    if (PixelWar.Storage && typeof PixelWar.Storage.getGridSize === 'function') {
      return PixelWar.Storage.getGridSize();
    }
    return { width: Config.GRID_WIDTH, height: Config.GRID_HEIGHT };
  }

  /**
   * Calcule (width, height) en conservant exactement le ratio d'aspect dans les bornes de la toile.
   */
  function fitDimensions(rawWidth, ratio, bounds) {
    let w = clamp(Math.round(rawWidth), 1, bounds.width);
    let h = Math.max(1, Math.round(w * ratio));
    if (h > bounds.height) {
      h = bounds.height;
      w = Math.max(1, Math.min(bounds.width, Math.round(h / ratio)));
    }
    return { width: w, height: h };
  }

  function ensureBufferCanvas() {
    if (!bufferCanvas && global.document) {
      bufferCanvas = global.document.createElement('canvas');
      bufferCtx = bufferCanvas.getContext('2d');
    }
  }

  function rebuildBuffer() {
    if (!state.active || !sourceCanvas) return;
    ensureBufferCanvas();
    if (!bufferCanvas) return;

    const w = state.width;
    const h = state.height;
    bufferCanvas.width = w;
    bufferCanvas.height = h;
    bufferCtx.imageSmoothingEnabled = false;
    bufferCtx.clearRect(0, 0, w, h);
    bufferCtx.drawImage(sourceCanvas, 0, 0, w, h);

    const imgData = bufferCtx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const grid = new Array(w * h);
    const rgbGrid = new Uint8Array(w * h * 3);

    for (let i = 0; i < w * h; i++) {
      const idx = i * 4;
      const a = data[idx + 3];
      if (a < 96) {
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
        grid[i] = null;
        continue;
      }

      data[idx + 3] = 255;
      grid[i] = rgbToHex(data[idx], data[idx + 1], data[idx + 2]);
      const rgbOffset = i * 3;
      rgbGrid[rgbOffset] = data[idx];
      rgbGrid[rgbOffset + 1] = data[idx + 1];
      rgbGrid[rgbOffset + 2] = data[idx + 2];
    }

    bufferCtx.putImageData(imgData, 0, 0);
    state.pixelGrid = grid;
    state.pixelRgb = rgbGrid;
  }

  function persist() {
    if (!global.localStorage) return;
    try {
      if (!state.active || !sourceCanvas) {
        global.localStorage.removeItem(Config.STORAGE_KEYS.MASK);
        return;
      }
      const payload = {
        dataUrl: sourceCanvas.toDataURL('image/png'),
        visible: state.visible,
        mode: state.mode,
        opacity: state.opacity,
        x: state.x,
        y: state.y,
        width: state.width,
        height: state.height,
        sourceWidth: state.sourceWidth,
        sourceHeight: state.sourceHeight
      };
      global.localStorage.setItem(Config.STORAGE_KEYS.MASK, JSON.stringify(payload));
    } catch (_) {
      // Ignore les dépassements éventuels de quota localStorage sur de très grandes images
    }
  }

  function notify(skipPersist = false) {
    if (!skipPersist) {
      persist();
    }
    onChangeCallback(getState());
  }

  function applySourceElement(imgEl, rawW, rawH, customOptions = {}) {
    const src = global.document.createElement('canvas');
    // Borne la copie source à 256px max pour rester léger tout en gardant le détail
    const maxSource = 256;
    const scaleDown = Math.min(1, maxSource / Math.max(rawW, rawH));
    const sw = Math.max(1, Math.round(rawW * scaleDown));
    const sh = Math.max(1, Math.round(rawH * scaleDown));

    src.width = sw;
    src.height = sh;
    const sctx = src.getContext('2d');
    sctx.imageSmoothingEnabled = rawW > maxSource || rawH > maxSource;
    sctx.drawImage(imgEl, 0, 0, sw, sh);

    sourceCanvas = src;
    state.active = true;
    state.sourceWidth = rawW;
    state.sourceHeight = rawH;
    state.sharedMaskId = customOptions.sharedMaskId || null;
    state.title = typeof customOptions.title === 'string' ? customOptions.title : '';

    const bounds = getGridBounds();
    const defaultW = clamp(rawW, 8, Math.min(96, bounds.width));
    const requestedW = customOptions.width ? Number(customOptions.width) : defaultW;
    const fitted = fitDimensions(requestedW, rawH / rawW, bounds);

    state.width = fitted.width;
    state.height = fitted.height;
    state.visible = customOptions.visible !== undefined ? Boolean(customOptions.visible) : true;
    state.mode = customOptions.mode === 'dots' ? 'dots' : 'overlay';
    state.opacity = customOptions.opacity !== undefined ? clamp(Number(customOptions.opacity), 0.1, 1) : 0.55;
    state.x =
      customOptions.x !== undefined
        ? clamp(Math.round(customOptions.x), -state.width + 1, bounds.width - 1)
        : Math.floor((bounds.width - state.width) / 2);
    state.y =
      customOptions.y !== undefined
        ? clamp(Math.round(customOptions.y), -state.height + 1, bounds.height - 1)
        : Math.floor((bounds.height - state.height) / 2);

    rebuildBuffer();
    notify(Boolean(customOptions.skipPersist));
  }

  /**
   * Initialise le module masque et restaure un éventuel masque enregistré.
   */
  function init(onChange) {
    if (typeof onChange === 'function') {
      onChangeCallback = onChange;
    }
    restoreFromStorage();
  }

  function restoreFromStorage() {
    if (!global.localStorage || !global.document) return;
    try {
      const raw = global.localStorage.getItem(Config.STORAGE_KEYS.MASK);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved || !saved.dataUrl) return;

      const img = new global.Image();
      img.onload = () => {
        applySourceElement(img, saved.sourceWidth || img.width, saved.sourceHeight || img.height, {
          visible: saved.visible,
          mode: saved.mode,
          opacity: saved.opacity,
          x: saved.x,
          y: saved.y,
          width: saved.width,
          skipPersist: true
        });
      };
      img.src = saved.dataUrl;
    } catch (_) {
      global.localStorage.removeItem(Config.STORAGE_KEYS.MASK);
    }
  }

  /**
   * Charge un fichier image local (PNG, JPG, WebP, GIF) en masque de référence.
   */
  function loadImageFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type || !file.type.startsWith('image/')) {
        reject(new Error('Veuillez sélectionner un fichier image valide.'));
        return;
      }

      const reader = new global.FileReader();
      reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'));
      reader.onload = () => {
        const img = new global.Image();
        img.onerror = () => reject(new Error('Image corrompue ou non prise en charge.'));
        img.onload = () => {
          applySourceElement(img, img.width, img.height);
          resolve(getState());
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /**
   * Charge l'un des modèles pixel art intégrés ('heart', 'sword', 'ghost').
   */
  function loadPreset(presetId) {
    const preset = PRESETS[presetId];
    if (!preset) return null;

    const h = preset.grid.length;
    const w = preset.grid[0].length;
    const temp = global.document.createElement('canvas');
    temp.width = w;
    temp.height = h;
    const tctx = temp.getContext('2d');

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const ch = preset.grid[y][x];
        const color = preset.colors[ch];
        if (color) {
          tctx.fillStyle = color;
          tctx.fillRect(x, y, 1, 1);
        }
      }
    }

    // Propose une taille confortable à l'échelle de la toile 100x100
    const targetW = clamp(w * 2, 16, 40);
    applySourceElement(temp, w, h, { width: targetW });
    return getState();
  }

  /**
   * Met à jour les options du masque (visibilité, mode, quantification, opacité, position, taille).
   */
  function setOptions(opts = {}) {
    if (!state.active) return;

    let needsRebuild = false;

    if (opts.visible !== undefined) state.visible = Boolean(opts.visible);
    if (opts.mode === 'overlay' || opts.mode === 'dots') state.mode = opts.mode;
    if (opts.opacity !== undefined && !Number.isNaN(Number(opts.opacity))) {
      state.opacity = clamp(Number(opts.opacity), 0.1, 1);
    }

    const bounds = getGridBounds();

    if (opts.width !== undefined && !Number.isNaN(Number(opts.width))) {
      const fitted = fitDimensions(Number(opts.width), state.sourceHeight / state.sourceWidth, bounds);
      if (fitted.width !== state.width || fitted.height !== state.height) {
        state.width = fitted.width;
        state.height = fitted.height;
        needsRebuild = true;
      }
    }

    if (opts.x !== undefined && !Number.isNaN(Number(opts.x))) {
      state.x = clamp(Math.round(Number(opts.x)), -state.width + 1, bounds.width - 1);
    }
    if (opts.y !== undefined && !Number.isNaN(Number(opts.y))) {
      state.y = clamp(Math.round(Number(opts.y)), -state.height + 1, bounds.height - 1);
    }

    if (needsRebuild) {
      rebuildBuffer();
    }
    notify();
  }

  function center() {
    if (!state.active) return;
    const bounds = getGridBounds();
    state.x = Math.floor((bounds.width - state.width) / 2);
    state.y = Math.floor((bounds.height - state.height) / 2);
    notify();
  }

  function clear() {
    sourceCanvas = null;
    state.active = false;
    state.sharedMaskId = null;
    state.title = '';
    state.pixelGrid = [];
    state.pixelRgb = null;
    notify();
  }

  function isColorClose(hexA, hexB) {
    const a = parseHexRgb(hexA);
    const b = parseHexRgb(hexB);
    if (!a || !b) return false;
    return colorDistance(a[0], a[1], a[2], b[0], b[1], b[2]) <= COLOR_MATCH_TOLERANCE;
  }

  function isCellConformant(gx, gy, cellColor, maskIdx) {
    if (!cellColor || !state.pixelRgb) return false;
    const rgb = parseHexRgb(cellColor);
    if (!rgb) return false;
    const off = maskIdx * 3;
    return (
      colorDistance(
        state.pixelRgb[off],
        state.pixelRgb[off + 1],
        state.pixelRgb[off + 2],
        rgb[0],
        rgb[1],
        rgb[2]
      ) <= COLOR_MATCH_TOLERANCE
    );
  }

  function getCellInfo(gx, gy, canvasMap) {
    if (!state.active || !state.pixelRgb) return null;
    const lx = gx - state.x;
    const ly = gy - state.y;
    if (lx < 0 || lx >= state.width || ly < 0 || ly >= state.height) return null;
    const idx = ly * state.width + lx;
    const maskColor = state.pixelGrid[idx];
    if (!maskColor) return null;

    const existing = canvasMap ? canvasMap[`${gx},${gy}`] : null;
    const conformant = Boolean(existing && existing.color && isCellConformant(gx, gy, existing.color, idx));
    return { color: maskColor, conformant };
  }

  function getMaskSignature() {
    if (!state.active || state.pixelGrid.length === 0) return '';
    if (state.sharedMaskId) return `shared:${state.sharedMaskId}`;

    let hash = 2166136261;
    let total = 0;
    const step = Math.max(1, Math.floor(state.pixelGrid.length / 96));
    for (let i = 0; i < state.pixelGrid.length; i++) {
      const hex = state.pixelGrid[i];
      if (!hex) continue;
      total++;
      if (i % step === 0) {
        for (let c = 1; c < hex.length; c++) {
          hash ^= hex.charCodeAt(c);
          hash = Math.imul(hash, 16777619);
        }
        hash ^= i & 0xff;
      }
    }
    return `local:${state.x},${state.y},${state.width}x${state.height}:${total}:${(hash >>> 0).toString(36)}`;
  }

  function estimateDataUrlBytes(dataUrl) {
    const comma = dataUrl.indexOf(',');
    if (comma === -1) return dataUrl.length;
    return dataUrl.length;
  }

  /**
   * Prépare une image compacte (< 50 Ko) pour partager le masque actif sur la toile.
   */
  function exportForShare() {
    if (!state.active || !bufferCanvas || state.pixelGrid.length === 0) {
      return { ok: false, error: 'Chargez d\'abord un masque avant de le partager.' };
    }

    let totalPixels = 0;
    for (let i = 0; i < state.pixelGrid.length; i++) {
      if (state.pixelGrid[i]) totalPixels++;
    }
    if (totalPixels === 0) {
      return { ok: false, error: 'Le masque ne contient aucun pixel opaque.' };
    }

    const maxBytes = (Config.RULES && Config.RULES.sharedMaskMaxBytes) || 51200;
    let imageData = bufferCanvas.toDataURL('image/png');
    if (estimateDataUrlBytes(imageData) > maxBytes) {
      const webpData = bufferCanvas.toDataURL('image/webp', 0.92);
      if (webpData.startsWith('data:image/webp;base64,') && estimateDataUrlBytes(webpData) <= maxBytes) {
        imageData = webpData;
      }
    }

    if (estimateDataUrlBytes(imageData) > maxBytes) {
      return {
        ok: false,
        error: 'Masque trop lourd (> 50 Ko). Réduisez sa largeur avant de le partager.'
      };
    }

    return {
      ok: true,
      x: state.x,
      y: state.y,
      width: state.width,
      height: state.height,
      imageData,
      totalPixels
    };
  }

  /**
   * Charge un chantier partagé dans le moteur de masque local.
   */
  function loadSharedMask(sharedMask) {
    return new Promise((resolve, reject) => {
      if (!sharedMask || !sharedMask.image_data) {
        reject(new Error('Chantier partagé invalide.'));
        return;
      }
      const img = new global.Image();
      img.onerror = () => reject(new Error('Impossible de décoder le masque partagé.'));
      img.onload = () => {
        applySourceElement(img, sharedMask.width, sharedMask.height, {
          x: sharedMask.x,
          y: sharedMask.y,
          width: sharedMask.width,
          visible: true,
          mode: state.mode,
          opacity: state.opacity,
          sharedMaskId: sharedMask.id,
          title: sharedMask.title || ''
        });
        resolve(getState());
      };
      img.src = sharedMask.image_data;
    });
  }

  /**
   * Calcule la progression locale d'un masque partagé (image décodée mise en cache).
   */
  function evaluateSharedMaskProgress(sharedMask, canvasMap, onReady) {
    if (!sharedMask || !sharedMask.image_data) {
      return { placed: 0, total: (sharedMask && sharedMask.total_pixels) || 0, percent: 0, ready: true };
    }
    const cacheKey = `${sharedMask.id}:${sharedMask.created_at || ''}`;
    const cached = sharedDecodeCache.get(cacheKey);
    if (!cached) {
      const img = new global.Image();
      img.onload = () => {
        if (!global.document) return;
        const c = global.document.createElement('canvas');
        c.width = sharedMask.width;
        c.height = sharedMask.height;
        const cx = c.getContext('2d');
        cx.imageSmoothingEnabled = false;
        cx.drawImage(img, 0, 0, sharedMask.width, sharedMask.height);
        const raw = cx.getImageData(0, 0, sharedMask.width, sharedMask.height).data;
        const indices = [];
        const rgbs = [];
        for (let i = 0; i < sharedMask.width * sharedMask.height; i++) {
          const idx = i * 4;
          if (raw[idx + 3] >= 96) {
            indices.push(i);
            rgbs.push(raw[idx], raw[idx + 1], raw[idx + 2]);
          }
        }
        sharedDecodeCache.set(cacheKey, {
          width: sharedMask.width,
          height: sharedMask.height,
          indices,
          rgbs
        });
        if (typeof onReady === 'function') onReady();
      };
      img.src = sharedMask.image_data;
      return { placed: 0, total: sharedMask.total_pixels || 0, percent: 0, ready: false };
    }

    const bounds = getGridBounds();
    const map = canvasMap && typeof canvasMap === 'object' ? canvasMap : {};
    const rgbCache = new Map();
    let total = 0;
    let placed = 0;

    for (let k = 0; k < cached.indices.length; k++) {
      const cellIdx = cached.indices[k];
      const lx = cellIdx % cached.width;
      const ly = Math.floor(cellIdx / cached.width);
      const gx = sharedMask.x + lx;
      const gy = sharedMask.y + ly;
      if (gx < 0 || gx >= bounds.width || gy < 0 || gy >= bounds.height) continue;

      total++;
      const cell = map[`${gx},${gy}`];
      if (!cell || !cell.color) continue;

      const keyHex = cell.color.toUpperCase();
      let placedRgb = rgbCache.get(keyHex);
      if (placedRgb === undefined) {
        placedRgb = parseHexRgb(keyHex);
        rgbCache.set(keyHex, placedRgb);
      }
      if (!placedRgb) continue;

      const rOff = k * 3;
      const dist = colorDistance(
        cached.rgbs[rOff],
        cached.rgbs[rOff + 1],
        cached.rgbs[rOff + 2],
        placedRgb[0],
        placedRgb[1],
        placedRgb[2]
      );
      if (dist <= COLOR_MATCH_TOLERANCE) {
        placed++;
      }
    }

    const percent = total > 0 ? Math.floor((placed / total) * 100) : 0;
    return { placed, total, percent, ready: true };
  }

  /**
   * Retourne les cases restantes du masque correspondant exactement à la couleur sélectionnée (Surligneur).
   */
  function getMatchingRemainingCells(targetHex, canvasMap) {
    if (!state.active || !state.visible || state.pixelGrid.length === 0) return [];
    const targetUpper = typeof targetHex === 'string' ? targetHex.trim().toUpperCase() : '';
    if (!/^#[0-9A-F]{6}$/.test(targetUpper)) return [];

    const bounds = getGridBounds();
    const map = canvasMap && typeof canvasMap === 'object' ? canvasMap : {};
    const result = [];

    for (let ly = 0; ly < state.height; ly++) {
      const gy = state.y + ly;
      if (gy < 0 || gy >= bounds.height) continue;
      for (let lx = 0; lx < state.width; lx++) {
        const gx = state.x + lx;
        if (gx < 0 || gx >= bounds.width) continue;
        const idx = ly * state.width + lx;
        const maskHex = state.pixelGrid[idx];
        if (!maskHex || maskHex.toUpperCase() !== targetUpper) continue;

        const existing = map[`${gx},${gy}`];
        if (existing && existing.color && existing.color.toUpperCase() === targetUpper) {
          continue;
        }

        result.push({ x: gx, y: gy });
      }
    }
    return result;
  }

  /**
   * Retourne les cases déjà posées sur le masque dont la couleur diverge du modèle (Vérif. erreurs).
   */
  function getWrongCells(canvasMap) {
    if (!state.active || !state.visible || state.pixelGrid.length === 0 || !state.pixelRgb) return [];

    const bounds = getGridBounds();
    const map = canvasMap && typeof canvasMap === 'object' ? canvasMap : {};
    const rgbCache = new Map();
    const result = [];

    for (let ly = 0; ly < state.height; ly++) {
      const gy = state.y + ly;
      if (gy < 0 || gy >= bounds.height) continue;
      for (let lx = 0; lx < state.width; lx++) {
        const gx = state.x + lx;
        if (gx < 0 || gx >= bounds.width) continue;
        const cellIdx = ly * state.width + lx;
        if (!state.pixelGrid[cellIdx]) continue;

        const existing = map[`${gx},${gy}`];
        if (!existing || !existing.color) continue;

        const keyHex = existing.color.toUpperCase();
        let placedRgb = rgbCache.get(keyHex);
        if (placedRgb === undefined) {
          placedRgb = parseHexRgb(keyHex);
          rgbCache.set(keyHex, placedRgb);
        }
        if (!placedRgb) continue;

        const rgbOffset = cellIdx * 3;
        const dist = colorDistance(
          state.pixelRgb[rgbOffset],
          state.pixelRgb[rgbOffset + 1],
          state.pixelRgb[rgbOffset + 2],
          placedRgb[0],
          placedRgb[1],
          placedRgb[2]
        );
        if (dist > COLOR_MATCH_TOLERANCE) {
          result.push({ x: gx, y: gy });
        }
      }
    }
    return result;
  }

  /**
   * Remplissage contigu sécurisé dans le masque (plafonné à 16 pixels, ignore les pixels d'autrui).
   */
  function getContiguousFillCells(startX, startY, canvasMap, currentUsername, maxCount = 16) {
    if (!state.active || !state.visible || !state.pixelRgb) {
      return { ok: false, reason: 'Activez et affichez un masque pour utiliser le Mini-Seau.' };
    }
    const lx0 = startX - state.x;
    const ly0 = startY - state.y;
    if (lx0 < 0 || lx0 >= state.width || ly0 < 0 || ly0 >= state.height) {
      return { ok: false, reason: 'Cliquez sur une case du masque.' };
    }
    const startIdx = ly0 * state.width + lx0;
    const startHex = state.pixelGrid[startIdx];
    if (!startHex) {
      return { ok: false, reason: 'Cette case du masque est transparente.' };
    }

    const bounds = getGridBounds();
    const map = canvasMap && typeof canvasMap === 'object' ? canvasMap : {};
    const startOff = startIdx * 3;
    const targetR = state.pixelRgb[startOff];
    const targetG = state.pixelRgb[startOff + 1];
    const targetB = state.pixelRgb[startOff + 2];

    const startPixel = map[`${startX},${startY}`];
    if (startPixel && startPixel.author && startPixel.author !== currentUsername) {
      return { ok: false, reason: 'Case protégée : appartient à un autre joueur.' };
    }
    if (startPixel && startPixel.color && isCellConformant(startX, startY, startPixel.color, startIdx)) {
      return { ok: false, reason: 'Cette zone est déjà conforme au masque.' };
    }

    const queue = [[lx0, ly0]];
    const visited = new Uint8Array(state.width * state.height);
    visited[startIdx] = 1;
    const selected = [];
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ];

    let head = 0;
    while (head < queue.length && selected.length < maxCount) {
      const [lx, ly] = queue[head++];
      const gx = state.x + lx;
      const gy = state.y + ly;
      if (gx < 0 || gx >= bounds.width || gy < 0 || gy >= bounds.height) continue;

      const idx = ly * state.width + lx;
      const hex = state.pixelGrid[idx];
      if (!hex) continue;

      const off = idx * 3;
      const mr = state.pixelRgb[off];
      const mg = state.pixelRgb[off + 1];
      const mb = state.pixelRgb[off + 2];
      if (colorDistance(mr, mg, mb, targetR, targetG, targetB) > COLOR_MATCH_TOLERANCE) {
        continue;
      }

      const existing = map[`${gx},${gy}`];
      if (existing && existing.author && existing.author !== currentUsername) {
        continue;
      }
      if (existing && existing.color && isCellConformant(gx, gy, existing.color, idx)) {
        continue;
      }

      selected.push({ x: gx, y: gy, color: hex });

      for (const [dx, dy] of dirs) {
        const nx = lx + dx;
        const ny = ly + dy;
        if (nx < 0 || nx >= state.width || ny < 0 || ny >= state.height) continue;
        const nIdx = ny * state.width + nx;
        if (visited[nIdx]) continue;
        visited[nIdx] = 1;
        queue.push([nx, ny]);
      }
    }

    if (selected.length === 0) {
      return { ok: false, reason: 'Aucun pixel remplissable ici.' };
    }
    return { ok: true, cells: selected };
  }

  function getPixelAt(gx, gy) {
    if (!state.active || !state.visible) return null;
    const lx = gx - state.x;
    const ly = gy - state.y;
    if (lx < 0 || lx >= state.width || ly < 0 || ly >= state.height) return null;
    return state.pixelGrid[ly * state.width + lx] || null;
  }

  /**
   * Calcule la progression locale du masque en tolérant les faibles écarts de teinte
   * (aucune requête serveur : lecture directe du cache mémoire).
   */
  function getProgress(canvasMap) {
    if (!state.active || state.pixelGrid.length === 0 || !state.pixelRgb) {
      return { placed: 0, wrong: 0, total: 0, percent: 0 };
    }

    const bounds = getGridBounds();
    const map = canvasMap && typeof canvasMap === 'object' ? canvasMap : {};
    const rgbCache = new Map();
    let total = 0;
    let placed = 0;
    let wrong = 0;

    for (let ly = 0; ly < state.height; ly++) {
      const gy = state.y + ly;
      if (gy < 0 || gy >= bounds.height) continue;
      for (let lx = 0; lx < state.width; lx++) {
        const gx = state.x + lx;
        if (gx < 0 || gx >= bounds.width) continue;
        const cellIdx = ly * state.width + lx;
        if (!state.pixelGrid[cellIdx]) continue;

        total++;
        const cell = map[`${gx},${gy}`];
        if (!cell || !cell.color) continue;

        const keyHex = cell.color.toUpperCase();
        let placedRgb = rgbCache.get(keyHex);
        if (placedRgb === undefined) {
          placedRgb = parseHexRgb(keyHex);
          rgbCache.set(keyHex, placedRgb);
        }
        if (!placedRgb) continue;

        const rgbOffset = cellIdx * 3;
        const dist = colorDistance(
          state.pixelRgb[rgbOffset],
          state.pixelRgb[rgbOffset + 1],
          state.pixelRgb[rgbOffset + 2],
          placedRgb[0],
          placedRgb[1],
          placedRgb[2]
        );
        if (dist <= COLOR_MATCH_TOLERANCE) {
          placed++;
        } else {
          wrong++;
        }
      }
    }

    const percent = total > 0 ? Math.floor((placed / total) * 100) : 0;
    return { placed, wrong, total, percent };
  }

  function getState() {
    return {
      active: state.active,
      visible: state.visible,
      mode: state.mode,
      opacity: state.opacity,
      x: state.x,
      y: state.y,
      width: state.width,
      height: state.height,
      sharedMaskId: state.sharedMaskId,
      title: state.title
    };
  }

  function getRenderData() {
    if (!state.active || !state.visible || !bufferCanvas) return null;
    return {
      mode: state.mode,
      opacity: state.opacity,
      x: state.x,
      y: state.y,
      width: state.width,
      height: state.height,
      bufferCanvas,
      pixelGrid: state.pixelGrid
    };
  }

  PixelWar.Mask = {
    init,
    loadImageFile,
    loadPreset,
    loadSharedMask,
    exportForShare,
    evaluateSharedMaskProgress,
    setOptions,
    center,
    clear,
    getPixelAt,
    getCellInfo,
    isColorClose,
    getMaskSignature,
    getMatchingRemainingCells,
    getWrongCells,
    getContiguousFillCells,
    getProgress,
    getState,
    getRenderData
  };
})(window);
