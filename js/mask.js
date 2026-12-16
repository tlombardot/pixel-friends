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
    state.pixelGrid = [];
    state.pixelRgb = null;
    notify();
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
      height: state.height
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
    setOptions,
    center,
    clear,
    getPixelAt,
    getProgress,
    getState,
    getRenderData
  };
})(window);
