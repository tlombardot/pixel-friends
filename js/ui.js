/**
 * Gestion de l'interface utilisateur, de la roue des couleurs complète,
 * du tiroir Masque, des modales Compte & Admin et des raccourcis clavier.
 */
(function (global) {
  'use strict';

  const PixelWar = (global.PixelWar = global.PixelWar || {});
  const Config = PixelWar.Config;
  const Storage = PixelWar.Storage;
  const Rules = PixelWar.Rules;
  const Mask = PixelWar.Mask;
  const Canvas = PixelWar.Canvas;
  const Cosmetics = PixelWar.Cosmetics;
  const CosmeticsCatalog = PixelWar.CosmeticsCatalog;

  let selectedColor = Config.PALETTE[6]; // Orange-rouge vif par défaut
  let hsvState = { h: 16, s: 1, v: 1 };
  let recentColors = [];
  let isDraggingWheel = false;
  let lastHover = { x: null, y: null };
  const recentLocalActions = new Map();
  const remoteEffects = new Map();
  let placementsSinceTokenCheck = 0;
  let tokenSyncInFlight = false;
  let lastActionAt = 0;
  let lastQuickPickAt = 0;
  let toastTimer = null;
  let maskProgressTimer = null;
  let radarRefreshTimer = null;
  let sharedMasksRenderTimer = null;
  let pendingConfirmKey = null;
  let pendingConfirmTimer = null;
  let realtimeStatus = 'connecting';
  let onlineCount = 0;

  // Radar « Qui dessine ? »
  let sessionLastVisitTs = 0;
  let radarData = { players: [], recentPixels: [], totalNew: 0 };
  let radarHaloEnabled = false;

  // Atelier & Condensateur
  let highlighterActive = false;
  let errorScanExpiresAt = 0;
  let errorScanCooldownUntil = loadErrorScanCooldown();
  let activeTimedTool = null; // { tool: 'magnet' | 'continuous', expiresAt: number }
  let workshopTickTimer = null;
  const claimedMaskSigs = new Set();

  // Labo de test réservé à l'admin (zéro écriture DB)
  let adminTab = 'manage';
  let labEffectId = 'effect_chroma_nova';
  let labEffectBg = 'checker';
  let labEffectColor = '#FF4500';
  let labFrameId = 'frame_default';
  let labSpriteCat = 'all';
  let labEffectRafId = null;
  let labEffectStartMs = 0;
  let labRouletteTimer = null;

  function loadErrorScanCooldown() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(Config.STORAGE_KEYS.ERROR_SCAN_COOLDOWN);
      const ts = raw ? Number(raw) : 0;
      return Number.isFinite(ts) && ts > Date.now() ? ts : 0;
    } catch (_) {
      return 0;
    }
  }

  function persistErrorScanCooldown(until) {
    try {
      if (!global.localStorage) return;
      if (until > Date.now()) {
        global.localStorage.setItem(Config.STORAGE_KEYS.ERROR_SCAN_COOLDOWN, String(until));
      } else {
        global.localStorage.removeItem(Config.STORAGE_KEYS.ERROR_SCAN_COOLDOWN);
      }
    } catch (_) {
      // Ignore les restrictions de stockage local
    }
  }

  const dom = {};

  function cacheDom() {
    dom.canvas = document.getElementById('pixel-canvas');
    dom.hoverInfo = document.getElementById('hover-info');
    dom.hoverSwatch = document.getElementById('hover-swatch');
    dom.hoverCoords = document.getElementById('hover-coords');
    dom.hudZoom = document.getElementById('hud-zoom');
    dom.hudPresence = document.getElementById('hud-presence');
    dom.hudOnlineCount = document.getElementById('hud-online-count');
    dom.hoverAuthor = document.getElementById('hover-author');
    dom.hoverMaskChip = document.getElementById('hover-mask-chip');
    dom.hoverMaskSwatch = document.getElementById('hover-mask-swatch');
    dom.hoverMaskHex = document.getElementById('hover-mask-hex');

    dom.pendingBanner = document.getElementById('pending-banner');
    dom.btnRadar = document.getElementById('btn-radar');
    dom.radarBadge = document.getElementById('radar-badge');
    dom.radarPanel = document.getElementById('radar-panel');
    dom.btnCloseRadar = document.getElementById('btn-close-radar');
    dom.radarSummary = document.getElementById('radar-summary');
    dom.btnRadarHalo = document.getElementById('btn-radar-halo');
    dom.radarList = document.getElementById('radar-list');

    dom.btnWorkshop = document.getElementById('btn-workshop');
    dom.workshopBtnLed = document.getElementById('workshop-btn-led');
    dom.workshopPanel = document.getElementById('workshop-panel');
    dom.btnCloseWorkshop = document.getElementById('btn-close-workshop');
    dom.capLeds = document.getElementById('cap-leds');
    dom.capProgressFill = document.getElementById('cap-progress-fill');
    dom.capUsefulLabel = document.getElementById('cap-useful-label');
    dom.capThermal = document.getElementById('cap-thermal');
    dom.workshopActiveBar = document.getElementById('workshop-active-bar');
    dom.workshopActiveLabel = document.getElementById('workshop-active-label');
    dom.workshopActiveTimer = document.getElementById('workshop-active-timer');
    dom.workshopToolsList = document.getElementById('workshop-tools-list');
    dom.workshopActivePill = document.getElementById('workshop-active-pill');
    dom.workshopPillText = document.getElementById('workshop-pill-text');
    dom.btnStopWorkshopTool = document.getElementById('btn-stop-workshop-tool');

    dom.btnLeaderboard = document.getElementById('btn-leaderboard');
    dom.leaderboardPanel = document.getElementById('leaderboard-panel');
    dom.btnCloseLeaderboard = document.getElementById('btn-close-leaderboard');
    dom.leaderboardSummary = document.getElementById('leaderboard-summary');
    dom.leaderboardList = document.getElementById('leaderboard-list');
    dom.btnAdmin = document.getElementById('btn-admin');
    dom.adminBadge = document.getElementById('admin-pending-badge');
    dom.btnAccount = document.getElementById('btn-account');
    dom.accountStatusDot = document.getElementById('account-status-dot');
    dom.accountBtnLabel = document.getElementById('account-btn-label');

    // Dock du bas & Roue des couleurs
    dom.btnColorWheel = document.getElementById('btn-color-wheel');
    dom.activeColorPreview = document.getElementById('active-color-preview');
    dom.activeColorHex = document.getElementById('active-color-hex');
    dom.colorPickerPanel = document.getElementById('color-picker-panel');
    dom.btnCloseColorPicker = document.getElementById('btn-close-color-picker');
    dom.colorWheelCanvas = document.getElementById('color-wheel-canvas');
    dom.colorValueSlider = document.getElementById('color-value-slider');
    dom.colorValueLabel = document.getElementById('color-value-label');
    dom.colorPickerPreview = document.getElementById('color-picker-preview');
    dom.colorHexInput = document.getElementById('color-hex-input');
    dom.recentColors = document.getElementById('recent-colors');

    dom.palette = document.getElementById('palette');
    dom.btnPan = document.getElementById('btn-pan');
    dom.btnPipette = document.getElementById('btn-pipette');
    dom.btnEraser = document.getElementById('btn-eraser');
    dom.btnMask = document.getElementById('btn-mask');
    dom.btnGrid = document.getElementById('btn-grid');
    dom.btnCenter = document.getElementById('btn-center');
    dom.btnZoomOut = document.getElementById('btn-zoom-out');
    dom.btnZoomIn = document.getElementById('btn-zoom-in');
    dom.btnDownload = document.getElementById('btn-download');
    dom.updateBanner = document.getElementById('update-banner');
    dom.btnReloadApp = document.getElementById('btn-reload-app');
    dom.btnDismissUpdate = document.getElementById('btn-dismiss-update');
    dom.toast = document.getElementById('toast');

    // Tiroir Masque & Chantiers partagés
    dom.maskPanel = document.getElementById('mask-panel');
    dom.btnCloseMask = document.getElementById('btn-close-mask');
    dom.tabMaskLocal = document.getElementById('tab-mask-local');
    dom.tabMaskShared = document.getElementById('tab-mask-shared');
    dom.sharedMasksCount = document.getElementById('shared-masks-count');
    dom.maskLocalView = document.getElementById('mask-local-view');
    dom.maskSharedView = document.getElementById('mask-shared-view');
    dom.sharedMasksSummary = document.getElementById('shared-masks-summary');
    dom.sharedMasksList = document.getElementById('shared-masks-list');
    dom.maskDropzone = document.getElementById('mask-dropzone');
    dom.maskFileInput = document.getElementById('mask-file-input');
    dom.maskControls = document.getElementById('mask-controls');
    dom.maskProgress = document.getElementById('mask-progress');
    dom.maskProgressPct = document.getElementById('mask-progress-pct');
    dom.maskProgressTrack = document.getElementById('mask-progress-track');
    dom.maskProgressFill = document.getElementById('mask-progress-fill');
    dom.maskProgressDetail = document.getElementById('mask-progress-detail');
    dom.maskProgressPill = document.getElementById('mask-progress-pill');
    dom.maskPillPct = document.getElementById('mask-pill-pct');
    dom.maskPillFill = document.getElementById('mask-pill-fill');
    dom.btnMaskVisible = document.getElementById('btn-mask-visible');
    dom.btnMaskModeOverlay = document.getElementById('btn-mask-mode-overlay');
    dom.btnMaskModeDots = document.getElementById('btn-mask-mode-dots');
    dom.maskOpacity = document.getElementById('mask-opacity');
    dom.maskOpacityVal = document.getElementById('mask-opacity-val');
    dom.maskX = document.getElementById('mask-x');
    dom.maskY = document.getElementById('mask-y');
    dom.maskWidth = document.getElementById('mask-width');
    dom.btnMaskMove = document.getElementById('btn-mask-move');
    dom.btnMaskCenter = document.getElementById('btn-mask-center');
    dom.btnMaskClear = document.getElementById('btn-mask-clear');
    dom.maskShareForm = document.getElementById('mask-share-form');
    dom.maskShareTitle = document.getElementById('mask-share-title');
    dom.btnMaskShare = document.getElementById('btn-mask-share');

    // Modale Compte
    dom.accountModal = document.getElementById('account-modal');
    dom.accountAuthView = document.getElementById('account-auth-view');
    dom.accountProfileView = document.getElementById('account-profile-view');
    dom.tabLogin = document.getElementById('tab-login');
    dom.tabRegister = document.getElementById('tab-register');
    dom.loginForm = document.getElementById('login-form');
    dom.loginUsername = document.getElementById('login-username');
    dom.loginPassword = document.getElementById('login-password');
    dom.loginError = document.getElementById('login-error');
    dom.registerForm = document.getElementById('register-form');
    dom.registerUsername = document.getElementById('register-username');
    dom.registerPassword = document.getElementById('register-password');
    dom.registerError = document.getElementById('register-error');
    dom.profileUsername = document.getElementById('profile-username');
    dom.profileStatus = document.getElementById('profile-status');
    dom.btnLogout = document.getElementById('btn-logout');

    // Modale Admin
    dom.adminModal = document.getElementById('admin-modal');
    dom.pendingList = document.getElementById('admin-pending-list');
    dom.usersList = document.getElementById('admin-users-list');
    dom.friendForm = document.getElementById('admin-friend-form');
    dom.friendUsername = document.getElementById('friend-username');
    dom.friendPassword = document.getElementById('friend-password');
    dom.friendFeedback = document.getElementById('friend-feedback');
    dom.adminCanvasSizeInfo = document.getElementById('admin-canvas-size-info');
    dom.resizeForm = document.getElementById('admin-resize-form');
    dom.adminGridSize = document.getElementById('admin-grid-size');
    dom.resizeFeedback = document.getElementById('resize-feedback');
    dom.resizeButtons = Array.from(document.querySelectorAll('[data-resize-delta]'));
    dom.btnResetCanvas = document.getElementById('btn-reset-canvas');

    // Labo de test admin
    dom.tabAdminManage = document.getElementById('tab-admin-manage');
    dom.tabAdminLab = document.getElementById('tab-admin-lab');
    dom.adminManageView = document.getElementById('admin-manage-view');
    dom.adminLabView = document.getElementById('admin-lab-view');
    dom.btnLabPlayCanvas = document.getElementById('btn-lab-play-canvas');
    dom.btnLabReplayEffect = document.getElementById('btn-lab-replay-effect');
    dom.labEffectCanvas = document.getElementById('lab-effect-canvas');
    dom.labBgButtons = Array.from(document.querySelectorAll('[data-lab-bg]'));
    dom.labSwatches = document.getElementById('lab-swatches');
    dom.labEffectPicker = document.getElementById('lab-effect-picker');
    dom.labFramePicker = document.getElementById('lab-frame-picker');
    dom.labCardPreview = document.getElementById('lab-card-preview');
    dom.labHoverPreview = document.getElementById('lab-hover-preview');
    dom.labRouletteRarity = document.getElementById('lab-roulette-rarity');
    dom.btnLabSpin = document.getElementById('btn-lab-spin');
    dom.labRoulette = document.getElementById('lab-roulette');
    dom.labRouletteTrack = document.getElementById('lab-roulette-track');
    dom.labRouletteResult = document.getElementById('lab-roulette-result');
    dom.labSpriteFilters = Array.from(document.querySelectorAll('[data-lab-cat]'));
    dom.labSpritesGrid = document.getElementById('lab-sprites-grid');
    dom.btnLabUpdateBanner = document.getElementById('btn-lab-update-banner');
    dom.btnLabResetErrorCd = document.getElementById('btn-lab-reset-error-cd');
  }

  // --- Conversion couleurs HSV <-> RGB <-> Hex ---
  function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16)
    };
  }

  function rgbToHex(r, g, b) {
    const toHex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0').toUpperCase();
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  function hsvToRgb(h, s, v) {
    const c = v * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = v - c;
    let rp = 0;
    let gp = 0;
    let bp = 0;

    if (h < 60) {
      rp = c; gp = x;
    } else if (h < 120) {
      rp = x; gp = c;
    } else if (h < 180) {
      gp = c; bp = x;
    } else if (h < 240) {
      gp = x; bp = c;
    } else if (h < 300) {
      rp = x; bp = c;
    } else {
      rp = c; bp = x;
    }

    return {
      r: Math.round((rp + m) * 255),
      g: Math.round((gp + m) * 255),
      b: Math.round((bp + m) * 255)
    };
  }

  function rgbToHsv(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const d = max - min;

    let h = 0;
    if (d !== 0) {
      if (max === rn) h = 60 * (((gn - bn) / d) % 6);
      else if (max === gn) h = 60 * ((bn - rn) / d + 2);
      else h = 60 * ((rn - gn) / d + 4);
    }
    if (h < 0) h += 360;

    const s = max === 0 ? 0 : d / max;
    return { h, s, v: max };
  }

  function showToast(message, type = 'info') {
    dom.toast.textContent = message;
    dom.toast.className = `toast toast--visible toast--${type}`;
    global.clearTimeout(toastTimer);
    toastTimer = global.setTimeout(() => {
      dom.toast.classList.remove('toast--visible');
    }, 2600);
  }

  function clearInlineConfirm() {
    pendingConfirmKey = null;
    global.clearTimeout(pendingConfirmTimer);
  }

  /**
   * Confirmation en deux clics intégrée à l'interface.
   */
  function requestConfirm(key, button, confirmLabel, onConfirmed) {
    if (pendingConfirmKey === key) {
      clearInlineConfirm();
      onConfirmed();
      return;
    }
    clearInlineConfirm();
    pendingConfirmKey = key;
    if (!button.dataset.originalText) {
      button.dataset.originalText = button.textContent;
    }
    button.textContent = confirmLabel;
    button.classList.add('btn--confirming');

    pendingConfirmTimer = global.setTimeout(() => {
      if (pendingConfirmKey === key) {
        pendingConfirmKey = null;
        if (button.isConnected) {
          button.textContent = button.dataset.originalText;
          button.classList.remove('btn--confirming');
        }
      }
    }, 3500);
  }

  function loadRecentColors() {
    try {
      const raw = global.localStorage.getItem(Config.STORAGE_KEYS.RECENT_COLORS);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        recentColors = parsed.filter((c) => /^#[0-9A-Fa-f]{6}$/.test(c)).slice(0, 10);
      }
    } catch (_) {
      recentColors = [];
    }
  }

  function pushRecentColor(hex) {
    const upper = hex.toUpperCase();
    recentColors = [upper, ...recentColors.filter((c) => c !== upper)].slice(0, 10);
    try {
      global.localStorage.setItem(Config.STORAGE_KEYS.RECENT_COLORS, JSON.stringify(recentColors));
    } catch (_) {
      // Ignore les restrictions éventuelles de stockage local
    }
    renderRecentColors();
  }

  function renderRecentColors() {
    if (!dom.recentColors) return;
    dom.recentColors.innerHTML = '';
    if (recentColors.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'muted-text';
      empty.style.gridColumn = '1 / -1';
      empty.textContent = 'Aucune couleur personnalisée';
      dom.recentColors.appendChild(empty);
      return;
    }
    for (const hex of recentColors) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'recent-swatch';
      btn.style.backgroundColor = hex;
      btn.title = hex;
      btn.setAttribute('aria-label', `Couleur récente ${hex}`);
      btn.addEventListener('click', () => selectColor(hex));
      dom.recentColors.appendChild(btn);
    }
  }

  function renderColorWheel() {
    const canvas = dom.colorWheelCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(cx, cy) - 4;
    const imgData = ctx.createImageData(w, h);
    const data = imgData.data;

    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const dx = px - cx;
        const dy = py - cy;
        const dist = Math.hypot(dx, dy);
        const idx = (py * w + px) * 4;

        if (dist > radius) {
          data[idx + 3] = 0;
          continue;
        }

        let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
        if (angle < 0) angle += 360;
        const sat = Math.min(1, dist / radius);
        const rgb = hsvToRgb(angle, sat, hsvState.v);
        data[idx] = rgb.r;
        data[idx + 1] = rgb.g;
        data[idx + 2] = rgb.b;
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);

    // Bordure nette autour de la roue
    ctx.strokeStyle = '#0a090d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Réticule de sélection
    const rad = (hsvState.h * Math.PI) / 180;
    const rx = cx + Math.cos(rad) * hsvState.s * radius;
    const ry = cy + Math.sin(rad) * hsvState.s * radius;

    ctx.strokeStyle = '#0a090d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(rx, ry, 5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(rx, ry, 5, 0, Math.PI * 2);
    ctx.stroke();
  }

  function pickWheelFromPointer(clientX, clientY) {
    const rect = dom.colorWheelCanvas.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const radius = Math.min(cx, cy) - 4;
    const dx = clientX - rect.left - cx;
    const dy = clientY - rect.top - cy;

    let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (angle < 0) angle += 360;
    const sat = Math.min(1, Math.hypot(dx, dy) / radius);

    hsvState.h = angle;
    hsvState.s = sat;
    const rgb = hsvToRgb(hsvState.h, hsvState.s, hsvState.v);
    applyColorSelection(rgbToHex(rgb.r, rgb.g, rgb.b), false);
  }

  function renderPalette() {
    dom.palette.innerHTML = '';
    for (const color of Config.PALETTE) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch';
      btn.dataset.color = color;
      btn.style.backgroundColor = color;
      btn.title = color;
      btn.setAttribute('aria-label', `Couleur ${color}`);
      if (color.toUpperCase() === selectedColor.toUpperCase()) {
        btn.classList.add('swatch--active');
      }
      btn.addEventListener('click', () => selectColor(color));
      dom.palette.appendChild(btn);
    }
  }

  function syncToolButtons() {
    const tool = Canvas.getTool();
    dom.btnPan.classList.toggle('keycap--active', tool === 'pan');
    dom.btnPan.setAttribute('aria-pressed', String(tool === 'pan'));
    dom.btnPipette.classList.toggle('keycap--active', tool === 'pipette');
    dom.btnEraser.classList.toggle('keycap--eraser-active', tool === 'eraser');
    dom.btnEraser.setAttribute('aria-pressed', String(tool === 'eraser'));
    dom.btnMaskMove.classList.toggle('hw-btn--active', tool === 'move-mask');
    dom.btnMask.classList.toggle('keycap--active', !dom.maskPanel.classList.contains('hidden'));
    if (dom.btnWorkshop) {
      dom.btnWorkshop.classList.toggle(
        'hw-btn--active',
        !dom.workshopPanel.classList.contains('hidden') ||
          Boolean(activeTimedTool) ||
          tool === 'bucket'
      );
    }
    if (dom.btnRadar) {
      dom.btnRadar.classList.toggle('hw-btn--active', !dom.radarPanel.classList.contains('hidden'));
    }
  }

  function applyColorSelection(color, updateHsvFromHex = true) {
    selectedColor = color.toUpperCase();
    Canvas.setSelectedColor(selectedColor);

    const currentTool = Canvas.getTool();
    if (
      currentTool === 'pipette' ||
      currentTool === 'move-mask' ||
      currentTool === 'eraser' ||
      currentTool === 'pan' ||
      currentTool === 'bucket'
    ) {
      Canvas.setTool('draw');
      syncToolButtons();
    }

    if (updateHsvFromHex) {
      const rgb = hexToRgb(selectedColor);
      hsvState = rgbToHsv(rgb.r, rgb.g, rgb.b);
    }

    dom.activeColorPreview.style.backgroundColor = selectedColor;
    dom.activeColorHex.textContent = selectedColor;
    dom.colorPickerPreview.style.backgroundColor = selectedColor;
    if (document.activeElement !== dom.colorHexInput) {
      dom.colorHexInput.value = selectedColor;
    }

    const vPct = Math.round(hsvState.v * 100);
    dom.colorValueSlider.value = String(vPct);
    dom.colorValueLabel.textContent = `${vPct}%`;

    const swatches = dom.palette.querySelectorAll('.swatch');
    swatches.forEach((sw) => {
      sw.classList.toggle('swatch--active', sw.dataset.color.toUpperCase() === selectedColor);
    });

    if (!dom.colorPickerPanel.classList.contains('hidden')) {
      renderColorWheel();
    }
    if (highlighterActive) {
      refreshHighlighterOverlay();
    }
    if (errorScanExpiresAt > 0) {
      refreshErrorHighlightOverlay();
    }
  }

  function selectColor(color, saveRecent = false) {
    applyColorSelection(color, true);
    if (saveRecent) {
      pushRecentColor(color);
    }
  }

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

  function focusCanvas() {
    if (dom.canvas && typeof dom.canvas.focus === 'function') {
      dom.canvas.focus({ preventScroll: true });
    }
  }

  function toggleColorPicker(forceOpen) {
    const willOpen =
      typeof forceOpen === 'boolean'
        ? forceOpen
        : dom.colorPickerPanel.classList.contains('hidden');
    dom.colorPickerPanel.classList.toggle('hidden', !willOpen);
    dom.btnColorWheel.classList.toggle('active-cartridge--open', willOpen);
    dom.btnColorWheel.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) {
      renderColorWheel();
      renderRecentColors();
    } else {
      focusCanvas();
    }
  }

  const HOVER_FRAME_CLASSES = [
    'hover-info--frame_blueprint',
    'hover-info--frame_crt',
    'hover-info--frame_amber',
    'hover-info--frame_neon',
    'hover-info--frame_gold',
    'hover-info--frame_chroma'
  ];

  function applyHoverFrame(frameId) {
    if (!dom.hoverInfo) return;
    dom.hoverInfo.classList.remove(...HOVER_FRAME_CLASSES);
    if (!frameId || frameId === 'frame_default') return;
    const cls = `hover-info--${frameId}`;
    if (HOVER_FRAME_CLASSES.includes(cls)) {
      dom.hoverInfo.classList.add(cls);
    }
  }

  function updateHoverTooltip(x, y) {
    lastHover = { x, y };
    if (x === null || y === null) {
      dom.hoverCoords.textContent = '(—, —)';
      dom.hoverAuthor.textContent = 'Survolez la toile';
      dom.hoverSwatch.style.backgroundColor = 'var(--well)';
      dom.hoverMaskChip.classList.add('hidden');
      applyHoverFrame(null);
      return;
    }

    const pixel = Storage.getPixel(x, y);
    const color = pixel ? pixel.color : Config.DEFAULT_COLOR;
    dom.hoverSwatch.style.backgroundColor = color;
    dom.hoverCoords.textContent = `(${x}, ${y})`;
    dom.hoverAuthor.innerHTML = '';
    if (pixel && pixel.author) {
      const cos = Storage.getPlayerCosmeticsByUsername(pixel.author);
      applyHoverFrame(cos && cos.profile_frame);
      const primaryBadgeId = cos && Array.isArray(cos.equipped_badges) ? cos.equipped_badges[0] : null;
      if (primaryBadgeId && CosmeticsCatalog) {
        const chip = CosmeticsCatalog.createBadgeChip(primaryBadgeId, 16);
        if (chip) dom.hoverAuthor.appendChild(chip);
      }
      const txt = document.createElement('span');
      txt.textContent = `Par ${pixel.author}`;
      dom.hoverAuthor.appendChild(txt);
    } else {
      applyHoverFrame(null);
      dom.hoverAuthor.textContent = 'Pixel vierge';
    }

    const maskHex = Mask.getPixelAt(x, y);
    if (maskHex) {
      dom.hoverMaskSwatch.style.backgroundColor = maskHex;
      dom.hoverMaskHex.textContent = maskHex;
      dom.hoverMaskChip.dataset.color = maskHex;
      dom.hoverMaskChip.classList.remove('hidden');
    } else {
      dom.hoverMaskChip.classList.add('hidden');
    }
  }

  function updateZoomReadout(scale) {
    dom.hudZoom.textContent = `${Math.round(scale * 10) / 10}×`;
    if (dom.btnZoomOut) dom.btnZoomOut.disabled = scale <= Config.CANVAS.MIN_ZOOM + 0.01;
    if (dom.btnZoomIn) dom.btnZoomIn.disabled = scale >= Config.CANVAS.MAX_ZOOM - 0.01;
  }

  function renderPresenceHUD() {
    if (!dom.hudPresence || !dom.hudOnlineCount) return;
    dom.hudPresence.className = `hud-presence hud-presence--${realtimeStatus}`;

    if (realtimeStatus === 'online') {
      const displayCount = Math.max(1, onlineCount);
      dom.hudOnlineCount.textContent = String(displayCount);
      dom.hudPresence.title = `${displayCount} en ligne · Connecté`;
    } else if (realtimeStatus === 'offline') {
      dom.hudOnlineCount.textContent = '×';
      dom.hudPresence.title = 'Connexion perdue — reconnexion automatique';
    } else {
      dom.hudOnlineCount.textContent = '…';
      dom.hudPresence.title = 'Connexion en cours…';
    }
  }

  function updateRealtimeStatus(status) {
    if (status === 'online' || status === 'connecting' || status === 'offline') {
      realtimeStatus = status;
    } else {
      realtimeStatus = status ? 'online' : 'offline';
    }
    renderPresenceHUD();
  }

  function updatePresenceCount(count) {
    onlineCount = Number.isFinite(count) ? Math.max(0, count) : 0;
    renderPresenceHUD();
  }

  function syncMaskBounds(width, height) {
    if (dom.maskX) {
      dom.maskX.min = String(-(width - 1));
      dom.maskX.max = String(width - 1);
    }
    if (dom.maskY) {
      dom.maskY.min = String(-(height - 1));
      dom.maskY.max = String(height - 1);
    }
    if (dom.maskWidth) {
      dom.maskWidth.max = String(width);
    }
  }

  function updateMaskProgress() {
    if (!dom.maskProgress || !dom.maskProgressPill) return;
    const maskState = Mask.getState();
    const isPanelHidden = dom.maskPanel.classList.contains('hidden');
    dom.maskProgressPill.classList.toggle('hidden', !maskState.active || !isPanelHidden);

    if (!maskState.active) {
      dom.maskProgress.classList.remove('mask-progress--done');
      dom.maskProgressPill.classList.remove('mask-progress--done');
      return;
    }

    const { placed, wrong, total, percent } = Mask.getProgress(Storage.getCanvas());
    const isDone = total > 0 && placed === total;

    dom.maskProgressPct.textContent = `${percent}%`;
    dom.maskProgressFill.style.width = `${percent}%`;
    dom.maskProgressTrack.setAttribute('aria-valuenow', String(percent));
    if (isDone) {
      dom.maskProgressDetail.textContent = `Terminé ! ${placed.toLocaleString('fr-FR')} / ${total.toLocaleString('fr-FR')} pixels`;
    } else if (wrong > 0) {
      dom.maskProgressDetail.textContent = `${placed.toLocaleString('fr-FR')} / ${total.toLocaleString('fr-FR')} bons · ${wrong.toLocaleString('fr-FR')} à corriger`;
    } else {
      dom.maskProgressDetail.textContent = `${placed.toLocaleString('fr-FR')} / ${total.toLocaleString('fr-FR')} pixels conformes`;
    }
    dom.maskProgress.classList.toggle('mask-progress--done', isDone);

    dom.maskPillPct.textContent = `${percent}%`;
    dom.maskPillFill.style.width = `${percent}%`;
    dom.maskProgressPill.classList.toggle('mask-progress--done', isDone);

    if (highlighterActive) {
      refreshHighlighterOverlay();
    }
    if (errorScanExpiresAt > 0) {
      refreshErrorHighlightOverlay();
    }
  }

  function scheduleMaskProgressUpdate() {
    if (maskProgressTimer !== null) return;
    maskProgressTimer = global.setTimeout(() => {
      maskProgressTimer = null;
      updateMaskProgress();
      scheduleSharedMasksRender();
    }, 250);
  }

  function syncMaskUI(maskState) {
    dom.maskControls.classList.toggle('hidden', !maskState.active);

    if (!maskState.active) {
      if (Canvas.getTool() === 'move-mask') {
        Canvas.setTool('draw');
      }
      if (highlighterActive) {
        Canvas.setHighlightCells([]);
      }
      syncToolButtons();
      updateMaskProgress();
      updateHoverTooltip(lastHover.x, lastHover.y);
      Canvas.requestRender();
      return;
    }

    dom.btnMaskVisible.textContent = maskState.visible ? 'Visible' : 'Masqué';
    dom.btnMaskVisible.classList.toggle('hw-btn--active', maskState.visible);
    dom.btnMaskVisible.setAttribute('aria-pressed', String(maskState.visible));

    dom.btnMaskModeOverlay.classList.toggle('seg-btn--active', maskState.mode === 'overlay');
    dom.btnMaskModeDots.classList.toggle('seg-btn--active', maskState.mode === 'dots');

    const pct = Math.round(maskState.opacity * 100);
    dom.maskOpacity.value = String(pct);
    dom.maskOpacityVal.textContent = `${pct}%`;

    if (document.activeElement !== dom.maskX) dom.maskX.value = String(maskState.x);
    if (document.activeElement !== dom.maskY) dom.maskY.value = String(maskState.y);
    if (document.activeElement !== dom.maskWidth) dom.maskWidth.value = String(maskState.width);

    syncToolButtons();
    updateMaskProgress();
    updateHoverTooltip(lastHover.x, lastHover.y);
    Canvas.requestRender();
  }

  async function refreshAdminBadge() {
    const user = Storage.getCurrentUser();
    if (!user || user.role !== 'admin') return;
    const users = await Storage.getUsers();
    const pendingCount = users.filter((u) => !u.approved).length;
    dom.adminBadge.textContent = String(pendingCount);
    dom.adminBadge.classList.toggle('hidden', pendingCount === 0);
  }

  function renderAdminSizeInfo() {
    if (!dom.adminCanvasSizeInfo) return;
    const size = Storage.getGridSize();
    const totalPixels = (size.width * size.height).toLocaleString('fr-FR');
    const min = Config.MIN_GRID_SIZE;

    dom.adminCanvasSizeInfo.textContent = `Actuelle : ${size.width} × ${size.height} (${totalPixels} px) · Libre (min ${min})`;
    dom.adminGridSize.min = String(min);
    dom.adminGridSize.removeAttribute('max');
    dom.adminGridSize.disabled = false;
    const resizeSubmit = dom.resizeForm.querySelector('button[type="submit"]');
    if (resizeSubmit) resizeSubmit.disabled = false;

    for (const btn of dom.resizeButtons) {
      const delta = Number(btn.dataset.resizeDelta);
      const next = Math.max(min, size.width + delta);
      const prefix = delta > 0 ? `+${delta}` : `${delta}`;
      btn.textContent = `${prefix} (${next}×${next})`;
      btn.disabled = next === size.width;
    }
  }

  function refreshAuthUI() {
    const user = Storage.getCurrentUser();
    const isAdmin = Boolean(user && user.role === 'admin');
    const isPending = Boolean(user && !user.approved);

    dom.pendingBanner.classList.toggle('hidden', !isPending);

    dom.accountStatusDot.className = 'led';
    if (!user) {
      dom.accountBtnLabel.textContent = 'Compte';
      dom.accountStatusDot.classList.add('led--guest');
    } else if (isPending) {
      dom.accountBtnLabel.textContent = user.username;
      dom.accountStatusDot.classList.add('led--pending');
    } else {
      dom.accountBtnLabel.textContent = user.username;
      dom.accountStatusDot.classList.add('led--approved');
    }

    dom.btnAdmin.classList.toggle('hidden', !isAdmin);
    if (isAdmin) {
      refreshAdminBadge();
    } else {
      dom.adminBadge.classList.add('hidden');
    }
    renderLeaderboard();
    renderWorkshopPanel();
    renderSharedMasksList();

    if (!user) {
      dom.accountAuthView.classList.remove('hidden');
      dom.accountProfileView.classList.add('hidden');
    } else {
      dom.accountAuthView.classList.add('hidden');
      dom.accountProfileView.classList.remove('hidden');
      dom.profileUsername.textContent = user.username;
      if (isAdmin) {
        dom.profileStatus.textContent = 'Administrateur · Validé';
        dom.profileStatus.className = 'badge badge--admin';
      } else if (user.approved) {
        dom.profileStatus.textContent = 'Joueur · Validé';
        dom.profileStatus.className = 'badge badge--approved';
      } else {
        dom.profileStatus.textContent = 'En attente de validation';
        dom.profileStatus.className = 'badge badge--pending';
      }
    }
  }

  function setAuthTab(tab) {
    const isLogin = tab === 'login';
    dom.tabLogin.classList.toggle('tab-btn--active', isLogin);
    dom.tabRegister.classList.toggle('tab-btn--active', !isLogin);
    dom.loginForm.classList.toggle('hidden', !isLogin);
    dom.registerForm.classList.toggle('hidden', isLogin);
    dom.loginError.textContent = '';
    dom.registerError.textContent = '';
  }

  function openModal(modal) {
    closeAllModals();
    toggleColorPicker(false);
    modal.classList.remove('hidden');
  }

  function closeAllModals() {
    clearInlineConfirm();
    stopAdminLab();
    dom.accountModal.classList.add('hidden');
    dom.adminModal.classList.add('hidden');
    if (Cosmetics) Cosmetics.closeAll();
    if (dom.btnResetCanvas) {
      dom.btnResetCanvas.textContent = 'Réinitialiser la toile';
      dom.btnResetCanvas.classList.remove('btn--confirming');
    }
    focusCanvas();
  }

  async function renderAdminPanel() {
    const currentUser = Storage.getCurrentUser();
    if (!currentUser || currentUser.role !== 'admin') {
      closeAllModals();
      return;
    }

    renderAdminSizeInfo();
    dom.pendingList.innerHTML = '<p class="muted-text">Chargement…</p>';
    dom.usersList.innerHTML = '<p class="muted-text">Chargement…</p>';

    const users = await Storage.getUsers();
    const pendingUsers = users.filter((u) => !u.approved);

    dom.pendingList.innerHTML = '';
    if (pendingUsers.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'muted-text';
      empty.textContent = 'Aucun compte en attente de validation.';
      dom.pendingList.appendChild(empty);
    } else {
      for (const user of pendingUsers) {
        const row = document.createElement('div');
        row.className = 'admin-row';

        const name = document.createElement('span');
        name.className = 'admin-row__name';
        name.textContent = user.username;

        const actions = document.createElement('div');
        actions.className = 'admin-row__actions';

        const approveBtn = document.createElement('button');
        approveBtn.type = 'button';
        approveBtn.className = 'btn btn--sm btn--success';
        approveBtn.textContent = 'Approuver';
        approveBtn.addEventListener('click', async () => {
          approveBtn.disabled = true;
          const res = await Storage.setUserApproval(user.id, true);
          if (!res.ok) {
            showToast(res.error, 'warning');
            approveBtn.disabled = false;
            return;
          }
          refreshAuthUI();
          await renderAdminPanel();
          showToast(`${user.username} approuvé.`, 'success');
        });

        const rejectBtn = document.createElement('button');
        rejectBtn.type = 'button';
        rejectBtn.className = 'btn btn--sm btn--danger';
        rejectBtn.textContent = 'Refuser';
        rejectBtn.addEventListener('click', async () => {
          rejectBtn.disabled = true;
          const res = await Storage.deleteUser(user.id);
          if (!res.ok) {
            showToast(res.error, 'warning');
            rejectBtn.disabled = false;
            return;
          }
          refreshAuthUI();
          await renderAdminPanel();
          showToast(`Demande de ${user.username} refusée.`, 'info');
        });

        actions.append(approveBtn, rejectBtn);
        row.append(name, actions);
        dom.pendingList.appendChild(row);
      }
    }

    dom.usersList.innerHTML = '';
    for (const user of users) {
      const row = document.createElement('div');
      row.className = 'admin-row';

      const info = document.createElement('div');
      info.className = 'admin-row__info';

      const name = document.createElement('span');
      name.className = 'admin-row__name';
      name.textContent = user.username;

      const badge = document.createElement('span');
      if (user.role === 'admin') {
        badge.className = 'badge badge--admin';
        badge.textContent = 'Admin';
      } else if (user.approved) {
        badge.className = 'badge badge--approved';
        badge.textContent = 'Validé';
      } else {
        badge.className = 'badge badge--pending';
        badge.textContent = 'En attente';
      }

      info.append(name, badge);
      row.appendChild(info);

      const isRootAdmin =
        user.username.toLowerCase() === Config.PROTECTED_ADMIN_USERNAME.toLowerCase();

      if (!isRootAdmin) {
        const actions = document.createElement('div');
        actions.className = 'admin-row__actions';

        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'btn btn--sm btn--ghost';
        toggleBtn.textContent = user.approved ? 'Révoquer' : 'Approuver';
        toggleBtn.addEventListener('click', async () => {
          toggleBtn.disabled = true;
          const res = await Storage.setUserApproval(user.id, !user.approved);
          if (!res.ok) {
            showToast(res.error, 'warning');
            toggleBtn.disabled = false;
            return;
          }
          refreshAuthUI();
          await renderAdminPanel();
        });

        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'btn btn--sm btn--danger';
        deleteBtn.textContent = 'Supprimer';
        deleteBtn.addEventListener('click', () => {
          requestConfirm(`del:${user.username}`, deleteBtn, 'Confirmer ?', async () => {
            deleteBtn.disabled = true;
            const res = await Storage.deleteUser(user.id);
            if (!res.ok) {
              showToast(res.error, 'warning');
              deleteBtn.disabled = false;
              return;
            }
            refreshAuthUI();
            await renderAdminPanel();
            showToast(`Compte ${user.username} supprimé.`, 'info');
          });
        });

        actions.append(toggleBtn, deleteBtn);
        row.appendChild(actions);
      }

      dom.usersList.appendChild(row);
    }
  }

  async function handleResizeCanvas(targetSize) {
    const currentUser = Storage.getCurrentUser();
    if (!currentUser || currentUser.role !== 'admin') return;

    dom.resizeFeedback.textContent = '';
    const res = await Storage.setGridSize(targetSize);
    if (!res.ok) {
      dom.resizeFeedback.className = 'form-feedback form-feedback--error';
      dom.resizeFeedback.textContent = res.error;
      return;
    }

    Canvas.setGridSize(res.size.width, res.size.height, Storage.getCanvas());
    syncMaskBounds(res.size.width, res.size.height);
    renderAdminSizeInfo();
    dom.adminGridSize.value = '';
    dom.resizeFeedback.className = 'form-feedback form-feedback--success';
    dom.resizeFeedback.textContent = `Toile redimensionnée en ${res.size.width} × ${res.size.height}.`;
    showToast(`Toile redimensionnée en ${res.size.width}×${res.size.height} !`, 'success');
  }

  // --- Labo de test réservé à l'admin (100% local, zéro écriture DB) ---
  function stopAdminLab() {
    if (labEffectRafId !== null) {
      global.cancelAnimationFrame(labEffectRafId);
      labEffectRafId = null;
    }
    if (labRouletteTimer !== null) {
      global.clearTimeout(labRouletteTimer);
      labRouletteTimer = null;
    }
  }

  function triggerLabEffectPreview() {
    labEffectStartMs = global.performance.now();
    if (labEffectRafId !== null) return;

    const tick = (now) => {
      const user = Storage.getCurrentUser();
      if (
        !user ||
        user.role !== 'admin' ||
        dom.adminModal.classList.contains('hidden') ||
        adminTab !== 'lab' ||
        !dom.labEffectCanvas
      ) {
        labEffectRafId = null;
        return;
      }

      const canvas = dom.labEffectCanvas;
      const pctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const cell = 22;
      const duration = Canvas.getEffectDuration ? Canvas.getEffectDuration(labEffectId) : 520;
      const elapsed = (now - labEffectStartMs) % 1400;

      pctx.clearRect(0, 0, w, h);
      if (labEffectBg === 'light') {
        pctx.fillStyle = '#f3eee4';
        pctx.fillRect(0, 0, w, h);
      } else if (labEffectBg === 'dark') {
        pctx.fillStyle = '#0e0d12';
        pctx.fillRect(0, 0, w, h);
      } else {
        pctx.fillStyle = '#353342';
        pctx.fillRect(0, 0, w, h);
        pctx.fillStyle = '#3f3c4f';
        for (let gy = 0; gy < h; gy += cell) {
          for (let gx = (gy / cell) % 2 === 0 ? 0 : cell; gx < w; gx += cell * 2) {
            pctx.fillRect(gx, gy, cell, cell);
          }
        }
      }

      if (elapsed < duration && typeof Canvas.drawEffectPreview === 'function') {
        Canvas.drawEffectPreview(pctx, cx, cy, cell, labEffectColor, labEffectId, elapsed / duration, 99);
      } else {
        pctx.fillStyle = labEffectColor;
        pctx.fillRect(Math.round(cx - cell / 2), Math.round(cy - cell / 2), cell, cell);
        pctx.strokeStyle = '#0a090d';
        pctx.lineWidth = 2;
        pctx.strokeRect(Math.round(cx - cell / 2), Math.round(cy - cell / 2), cell, cell);
      }

      labEffectRafId = global.requestAnimationFrame(tick);
    };

    labEffectRafId = global.requestAnimationFrame(tick);
  }

  function renderLabFrameAndHover() {
    if (!CosmeticsCatalog) return;
    if (dom.labCardPreview && Cosmetics && typeof Cosmetics.buildCardElement === 'function') {
      dom.labCardPreview.innerHTML = '';
      dom.labCardPreview.appendChild(
        Cosmetics.buildCardElement({
          username: 'AdminLabo',
          pixelsPlaced: 42069,
          rank: 1,
          cosmetics: {
            profile_frame: labFrameId,
            equipped_effect: labEffectId,
            equipped_badges: ['badge_prism', 'badge_crown', 'badge_duck_king'],
            shelf_layout: [
              'shelf_cat_arcade',
              'shelf_espresso_gold',
              'shelf_crt',
              'shelf_bonsai',
              'shelf_lava',
              'shelf_duck'
            ],
            inventory: Object.fromEntries(
              CosmeticsCatalog.getCollectibleItems().map((it) => [it.id, 1])
            )
          }
        })
      );
    }

    if (dom.labHoverPreview) {
      dom.labHoverPreview.className = 'hw-panel hover-info lab-hover-preview';
      if (labFrameId && labFrameId !== 'frame_default') {
        dom.labHoverPreview.classList.add(`hover-info--${labFrameId}`);
      }
      dom.labHoverPreview.innerHTML = '';

      const swatch = document.createElement('span');
      swatch.className = 'hover-info__swatch';
      swatch.style.backgroundColor = labEffectColor;

      const meta = document.createElement('div');
      meta.className = 'hover-info__meta';

      const top = document.createElement('div');
      top.className = 'hover-info__top';
      top.textContent = '(128, 64) · 16×';

      const author = document.createElement('span');
      author.className = 'hover-info__author';
      const chip = CosmeticsCatalog.createBadgeChip('badge_prism', 16);
      if (chip) author.appendChild(chip);
      const txt = document.createElement('span');
      txt.textContent = 'Par AdminLabo';
      author.appendChild(txt);

      meta.append(top, author);
      dom.labHoverPreview.append(swatch, meta);
    }
  }

  function renderLabSpritesGrid() {
    if (!dom.labSpritesGrid || !CosmeticsCatalog) return;
    for (const btn of dom.labSpriteFilters) {
      btn.classList.toggle('seg-btn--active', btn.dataset.labCat === labSpriteCat);
    }
    const items = CosmeticsCatalog.getAllItems().filter(
      (it) => labSpriteCat === 'all' || it.category === labSpriteCat
    );
    dom.labSpritesGrid.innerHTML = '';
    for (const item of items) {
      const rar = CosmeticsCatalog.getRarityMeta(item.rarity);
      const card = document.createElement('div');
      card.className = `collection-card rarity-top--${item.rarity}`;
      card.title = `${item.id} (${rar.label}) — ${item.desc}`;

      const spriteBox = document.createElement('div');
      spriteBox.className = 'collection-card__sprite';
      spriteBox.appendChild(CosmeticsCatalog.createItemSVG(item.id, 48, false));

      const name = document.createElement('div');
      name.className = 'collection-card__name';
      name.textContent = item.name;

      const meta = document.createElement('div');
      meta.className = 'collection-card__meta';
      const rarEl = document.createElement('span');
      rarEl.style.color = rar.color;
      rarEl.textContent = rar.label;
      meta.appendChild(rarEl);

      card.append(spriteBox, name, meta);
      dom.labSpritesGrid.appendChild(card);
    }
  }

  function runLabSimulatedRoulette() {
    const user = Storage.getCurrentUser();
    if (!user || user.role !== 'admin' || !CosmeticsCatalog) return;
    if (!dom.labRoulette || !dom.labRouletteTrack || !dom.labRouletteResult) return;

    if (labRouletteTimer !== null) {
      global.clearTimeout(labRouletteTimer);
      labRouletteTimer = null;
    }

    const pool = CosmeticsCatalog.getCollectibleItems().filter((it) => it.gachaEligible);
    const pick = (forcedRarity) => {
      let rar = forcedRarity;
      if (!rar) {
        const r = Math.random();
        rar = r < 0.03 ? 'legendary' : r < 0.14 ? 'epic' : r < 0.42 ? 'rare' : 'common';
      }
      const tier = pool.filter((it) => it.rarity === rar);
      const src = tier.length > 0 ? tier : pool;
      return src[Math.floor(Math.random() * src.length)];
    };

    const forced = dom.labRouletteRarity ? dom.labRouletteRarity.value : '';
    const winItem = pick(forced || null);
    const TOTAL_SLOTS = 36;
    const WIN_INDEX = 29;
    const STEP = 76;

    dom.labRouletteResult.classList.add('hidden');
    dom.labRouletteTrack.innerHTML = '';
    for (let i = 0; i < TOTAL_SLOTS; i++) {
      const it = i === WIN_INDEX ? winItem : pick(null);
      const tile = document.createElement('div');
      tile.className = `roulette-tile roulette-tile--${it.rarity}`;
      tile.appendChild(CosmeticsCatalog.createItemSVG(it.id, 48, false));
      const lbl = document.createElement('span');
      lbl.className = 'roulette-tile__name';
      lbl.textContent = it.name;
      tile.appendChild(lbl);
      dom.labRouletteTrack.appendChild(tile);
    }

    dom.labRoulette.classList.remove('hidden');
    const vw = (dom.labRouletteTrack.parentElement && dom.labRouletteTrack.parentElement.clientWidth) || 520;
    const winCenter = WIN_INDEX * STEP + 35;
    const jitter = Math.round((Math.random() - 0.5) * 24);
    const targetX = Math.round(vw / 2 - winCenter + jitter);

    dom.labRouletteTrack.style.transition = 'none';
    dom.labRouletteTrack.style.transform = 'translate3d(0, 0, 0)';
    void dom.labRouletteTrack.offsetWidth;

    dom.labRouletteTrack.style.transition = 'transform 3200ms cubic-bezier(0.08, 0.85, 0.12, 1)';
    dom.labRouletteTrack.style.transform = `translate3d(${targetX}px, 0, 0)`;

    labRouletteTimer = global.setTimeout(() => {
      labRouletteTimer = null;
      const winTile = dom.labRouletteTrack.children[WIN_INDEX];
      if (winTile) winTile.classList.add('roulette-tile--winner');
      if (Cosmetics && typeof Cosmetics.renderResultCard === 'function') {
        Cosmetics.renderResultCard(dom.labRouletteResult, {
          itemId: winItem.id,
          isNew: true,
          recipeName: 'Simulation Labo'
        });
      }
    }, 3280);
  }

  function renderAdminLabView() {
    const user = Storage.getCurrentUser();
    if (!user || user.role !== 'admin' || !CosmeticsCatalog) return;

    for (const btn of dom.labBgButtons) {
      btn.classList.toggle('seg-btn--active', btn.dataset.labBg === labEffectBg);
    }

    if (dom.labSwatches) {
      const sampleColors = ['#FF4500', '#FFFFFF', '#222222', '#51E9F4', '#3EE082'];
      dom.labSwatches.innerHTML = '';
      for (const hex of sampleColors) {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = hex === labEffectColor ? 'lab-swatch lab-swatch--active' : 'lab-swatch';
        sw.style.backgroundColor = hex;
        sw.title = hex;
        sw.addEventListener('click', () => {
          labEffectColor = hex;
          renderAdminLabView();
          triggerLabEffectPreview();
        });
        dom.labSwatches.appendChild(sw);
      }
    }

    if (dom.labEffectPicker) {
      const effects = CosmeticsCatalog.getAllItems().filter((it) => it.category === 'effect');
      dom.labEffectPicker.innerHTML = '';
      for (const eff of effects) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = eff.id === labEffectId ? 'cos-visual-chip cos-visual-chip--active' : 'cos-visual-chip';
        btn.appendChild(CosmeticsCatalog.createItemSVG(eff.id, 16, false));
        const lbl = document.createElement('span');
        lbl.textContent = eff.name;
        btn.appendChild(lbl);
        btn.addEventListener('click', () => {
          labEffectId = eff.id;
          renderAdminLabView();
          triggerLabEffectPreview();
        });
        dom.labEffectPicker.appendChild(btn);
      }
    }

    if (dom.labFramePicker) {
      const frames = CosmeticsCatalog.getAllItems().filter((it) => it.category === 'frame');
      dom.labFramePicker.innerHTML = '';
      for (const fr of frames) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = fr.id === labFrameId ? 'cos-visual-chip cos-visual-chip--active' : 'cos-visual-chip';
        btn.appendChild(CosmeticsCatalog.createItemSVG(fr.id, 16, false));
        const lbl = document.createElement('span');
        lbl.textContent = fr.name;
        btn.appendChild(lbl);
        btn.addEventListener('click', () => {
          labFrameId = fr.id;
          renderAdminLabView();
        });
        dom.labFramePicker.appendChild(btn);
      }
    }

    renderLabFrameAndHover();
    renderLabSpritesGrid();
  }

  function setAdminTab(tab) {
    const user = Storage.getCurrentUser();
    if (!user || user.role !== 'admin') return;

    adminTab = tab === 'lab' ? 'lab' : 'manage';
    const isManage = adminTab === 'manage';

    if (dom.tabAdminManage) {
      dom.tabAdminManage.classList.toggle('tab-btn--active', isManage);
      dom.tabAdminManage.setAttribute('aria-selected', String(isManage));
    }
    if (dom.tabAdminLab) {
      dom.tabAdminLab.classList.toggle('tab-btn--active', !isManage);
      dom.tabAdminLab.setAttribute('aria-selected', String(!isManage));
    }
    if (dom.adminManageView) dom.adminManageView.classList.toggle('hidden', !isManage);
    if (dom.adminLabView) dom.adminLabView.classList.toggle('hidden', isManage);

    if (isManage) {
      stopAdminLab();
    } else {
      renderAdminLabView();
      triggerLabEffectPreview();
    }
  }

  function recordLocalAction(key, colorOrNull) {
    const now = Date.now();
    recentLocalActions.set(key, { color: colorOrNull, time: now });
    if (recentLocalActions.size > 64) {
      for (const [k, entry] of recentLocalActions.entries()) {
        if (now - entry.time > 4000) recentLocalActions.delete(k);
      }
    }
  }

  function maybeSyncLootTokens(force = false) {
    const user = Storage.getCurrentUser();
    if (!user || !user.approved || tokenSyncInFlight) return;
    const every = (Config.COSMETICS && Config.COSMETICS.BONUS_DROP_CHECK_EVERY) || 12;
    if (!force && placementsSinceTokenCheck < every) return;
    placementsSinceTokenCheck = 0;
    tokenSyncInFlight = true;

    Storage.syncLootTokens(true)
      .then((res) => {
        if (!res || !res.ok) return;
        const gained = Number(res.milestone_earned || 0) + Number(res.bonus_earned || 0);
        if (gained > 0) {
          showToast(
            res.bonus_earned > 0
              ? `Drop bonus ! +${gained} jeton Capsule gagné !`
              : `+${gained} jeton Capsule gagné !`,
            'success'
          );
        }
        if (Cosmetics) Cosmetics.refresh();
      })
      .finally(() => {
        tokenSyncInFlight = false;
      });
  }

  function commitSinglePixel(x, y, colorToPlace, user) {
    const existingPixel = Storage.getPixel(x, y);
    const isNewOrChanged =
      !existingPixel ||
      !existingPixel.color ||
      existingPixel.color.toUpperCase() !== colorToPlace.toUpperCase();

    const ownCos = Storage.getOwnCosmetics();
    const effectId = (ownCos && ownCos.equipped_effect) || 'effect_classic';

    recordLocalAction(`${x},${y}`, colorToPlace);
    Storage.savePixel(x, y, colorToPlace, user.username);
    Canvas.setPixel(x, y, colorToPlace, true, 'place', effectId);
    Storage.broadcastPixelEffect(x, y, colorToPlace, effectId);

    if (isNewOrChanged) {
      const chargeRes = Rules.recordUsefulPixel(user.id, x, y);
      if (chargeRes.charged) {
        showToast('+1 charge d\'atelier prête !', 'success');
      }
      renderWorkshopPanel();
      placementsSinceTokenCheck += 1;
      maybeSyncLootTokens(false);
    }

    updateMaskProgress();
    scheduleRadarRefresh();

    if (lastHover.x === x && lastHover.y === y) {
      updateHoverTooltip(x, y);
    }
  }

  function handlePlacePixel(x, y) {
    const user = Storage.getCurrentUser();
    const existingPixel = Storage.getPixel(x, y);
    const tool = Canvas.getTool();
    const maskMeta = Mask.getCellInfo(x, y, Storage.getCanvas());

    if (tool === 'magnet') {
      if (!activeTimedTool || activeTimedTool.tool !== 'magnet' || Date.now() >= activeTimedTool.expiresAt) {
        stopActiveWorkshopTool();
      } else {
        if (!maskMeta) {
          showToast('Hors du masque.', 'info');
          return false;
        }
        if (maskMeta.conformant) {
          return false;
        }
        const toolVerdict = Rules.canToolPlacePixel(user, x, y, existingPixel);
        if (!toolVerdict.allowed) {
          showToast(toolVerdict.reason, 'warning');
          return false;
        }

        const now = Date.now();
        if (now - lastActionAt < (Config.RULES.antiSpamMs || 0)) {
          return false;
        }
        lastActionAt = now;

        applyColorSelection(maskMeta.color, true);
        commitSinglePixel(x, y, maskMeta.color, user, maskMeta);
        return true;
      }
    }

    const verdict = Rules.canPlacePixel(user, x, y, existingPixel);
    if (!verdict.allowed) {
      showToast(verdict.reason, 'warning');
      return false;
    }

    const now = Date.now();
    if (now - lastActionAt < (Config.RULES.antiSpamMs || 0)) {
      return false;
    }
    lastActionAt = now;

    commitSinglePixel(x, y, selectedColor, user, maskMeta);
    return true;
  }

  function handleContinuousPaint(x, y) {
    if (!activeTimedTool || activeTimedTool.tool !== 'continuous' || Date.now() >= activeTimedTool.expiresAt) {
      stopActiveWorkshopTool();
      return false;
    }

    const user = Storage.getCurrentUser();
    const maskMeta = Mask.getCellInfo(x, y, Storage.getCanvas());
    if (!maskMeta || maskMeta.conformant) {
      return false;
    }

    const existingPixel = Storage.getPixel(x, y);
    const verdict = Rules.canToolPlacePixel(user, x, y, existingPixel);
    if (!verdict.allowed) {
      if (verdict.reason && verdict.reason.includes('quelqu\'un')) {
        showToast(verdict.reason, 'warning');
      }
      return false;
    }

    const now = Date.now();
    if (now - lastActionAt < (Config.RULES.antiSpamMs || 0)) {
      return false;
    }
    lastActionAt = now;

    applyColorSelection(maskMeta.color, true);
    commitSinglePixel(x, y, maskMeta.color, user, maskMeta);
    return true;
  }

  async function handleBucketFill(x, y) {
    const user = Storage.getCurrentUser();
    if (!user || !user.approved) {
      showToast('Compte validé requis pour utiliser le Mini-Seau.', 'warning');
      Canvas.setTool('draw');
      syncToolButtons();
      return false;
    }

    const stats = Storage.getCurrentUserStats();
    const unlocks = Rules.getWorkshopUnlocks(stats);
    if (!unlocks.bucket) {
      showToast('Mini-Seau encore verrouillé.', 'warning');
      Canvas.setTool('draw');
      syncToolButtons();
      return false;
    }

    const cap = Rules.getWorkshopState(user.id);
    if (cap.charges < 1) {
      showToast('Plus de charge dispo (pose 500 px pour recharger).', 'warning');
      Canvas.setTool('draw');
      syncToolButtons();
      return false;
    }

    if (stats.lastBucketAt && Date.now() - stats.lastBucketAt < Config.WORKSHOP.BUCKET_COOLDOWN_MS) {
      const waitSec = Math.ceil((Config.WORKSHOP.BUCKET_COOLDOWN_MS - (Date.now() - stats.lastBucketAt)) / 1000);
      showToast(`Mini-Seau en refroidissement (${waitSec}s).`, 'warning');
      return false;
    }

    const fill = Mask.getContiguousFillCells(
      x,
      y,
      Storage.getCanvas(),
      user.username,
      Config.WORKSHOP.BUCKET_MAX_PIXELS
    );
    if (!fill.ok) {
      showToast(fill.reason, 'warning');
      return false;
    }

    Canvas.setTool('draw');
    syncToolButtons();

    const res = await Storage.placePixelBatch(fill.cells);
    if (!res.ok) {
      showToast(res.error || 'Échec du Mini-Seau.', 'warning');
      return false;
    }

    if (res.placed.length > 0) {
      Rules.consumeWorkshopCharge(user.id);
      for (const item of res.placed) {
        recordLocalAction(`${item.x},${item.y}`, item.color);
        Canvas.setPixel(item.x, item.y, item.color, true, 'place');
      }
      updateMaskProgress();
      scheduleRadarRefresh();
      renderWorkshopPanel();
      showToast(`Mini-Seau : ${res.placed.length} pixel${res.placed.length > 1 ? 's' : ''} posé${res.placed.length > 1 ? 's' : ''} !`, 'success');
    } else {
      showToast('Aucune case disponible (zone protégée).', 'info');
    }
    return true;
  }

  function handleErasePixel(x, y) {
    const user = Storage.getCurrentUser();
    const existingPixel = Storage.getPixel(x, y);
    const verdict = Rules.canErasePixel(user, x, y, existingPixel);

    if (!verdict.allowed) {
      showToast(verdict.reason, 'warning');
      return false;
    }

    if (!existingPixel) {
      return false;
    }

    const now = Date.now();
    if (now - lastActionAt < (Config.RULES.antiSpamMs || 0)) {
      return false;
    }
    lastActionAt = now;

    recordLocalAction(`${x},${y}`, null);
    Rules.recordErasedCell(user.id, x, y);

    Storage.erasePixel(x, y);
    Canvas.setPixel(x, y, Config.DEFAULT_COLOR, true, 'erase');
    updateMaskProgress();
    scheduleRadarRefresh();

    if (lastHover.x === x && lastHover.y === y) {
      updateHoverTooltip(x, y);
    }
    return true;
  }

  function handlePickColor(_x, _y, color, fromMask) {
    selectColor(color, true);
    showToast(
      fromMask ? `Couleur du masque copiée : ${color}` : `Couleur copiée : ${color}`,
      'info'
    );
  }

  function quickPickUnderCursor() {
    const now = Date.now();
    const cooldown = Config.RULES.quickPickCooldownMs || 60;
    if (now - lastQuickPickAt < cooldown) {
      return;
    }
    lastQuickPickAt = now;

    if (lastHover.x === null || lastHover.y === null) {
      showToast('Survolez un pixel puis appuyez sur P.', 'info');
      return;
    }
    const maskColor = Mask.getPixelAt(lastHover.x, lastHover.y);
    if (maskColor) {
      handlePickColor(lastHover.x, lastHover.y, maskColor, true);
      return;
    }
    const pixel = Storage.getPixel(lastHover.x, lastHover.y);
    if (pixel && pixel.color) {
      handlePickColor(lastHover.x, lastHover.y, pixel.color, false);
      return;
    }
    showToast('Case vierge — aucun pixel à copier.', 'info');
  }

  function togglePan() {
    const nextTool = Canvas.getTool() === 'pan' ? 'draw' : 'pan';
    Canvas.setTool(nextTool);
    syncToolButtons();
    if (nextTool === 'pan') {
      showToast('Mode Main actif (glissez pour explorer, flèches pour bouger).', 'info');
    }
  }

  function togglePipette() {
    const nextTool = Canvas.getTool() === 'pipette' ? 'draw' : 'pipette';
    Canvas.setTool(nextTool);
    syncToolButtons();
  }

  function toggleEraser() {
    const nextTool = Canvas.getTool() === 'eraser' ? 'draw' : 'eraser';
    Canvas.setTool(nextTool);
    syncToolButtons();
    if (nextTool === 'eraser') {
      showToast('Gomme activée : cliquez sur un pixel pour l\'effacer.', 'info');
    }
  }

  function toggleMaskPanel(forceOpen) {
    const willOpen =
      typeof forceOpen === 'boolean'
        ? forceOpen
        : dom.maskPanel.classList.contains('hidden');
    if (willOpen && !dom.workshopPanel.classList.contains('hidden')) {
      dom.workshopPanel.classList.add('hidden');
    }
    dom.maskPanel.classList.toggle('hidden', !willOpen);
    if (!willOpen && Canvas.getTool() === 'move-mask') {
      Canvas.setTool('draw');
    }
    if (!willOpen) {
      focusCanvas();
    }
    syncToolButtons();
    updateMaskProgress();
  }

  function setMaskTab(tab) {
    const isLocal = tab === 'local';
    dom.tabMaskLocal.classList.toggle('seg-btn--active', isLocal);
    dom.tabMaskShared.classList.toggle('seg-btn--active', !isLocal);
    dom.tabMaskLocal.setAttribute('aria-selected', String(isLocal));
    dom.tabMaskShared.setAttribute('aria-selected', String(!isLocal));
    dom.maskLocalView.classList.toggle('hidden', !isLocal);
    dom.maskSharedView.classList.toggle('hidden', isLocal);
    if (!isLocal) {
      renderSharedMasksList();
    }
  }

  function scheduleSharedMasksRender() {
    if (sharedMasksRenderTimer !== null) return;
    sharedMasksRenderTimer = global.setTimeout(() => {
      sharedMasksRenderTimer = null;
      if (!dom.maskSharedView.classList.contains('hidden')) {
        renderSharedMasksList();
      }
    }, 300);
  }

  function renderSharedMasksList() {
    if (!dom.sharedMasksList || !dom.sharedMasksCount || !dom.sharedMasksSummary) return;
    const list = Storage.getSharedMasks();
    const user = Storage.getCurrentUser();
    dom.sharedMasksCount.textContent = String(list.length);

    if (!user || !user.approved) {
      dom.sharedMasksSummary.textContent = 'Connectez-vous avec un compte validé pour voir et charger les chantiers partagés.';
      dom.sharedMasksList.innerHTML = '';
      return;
    }

    const maxActive = Config.RULES.sharedMaskMaxActive || 12;
    dom.sharedMasksSummary.textContent = `${list.length} / ${maxActive} chantiers actifs sur la toile`;
    dom.sharedMasksList.innerHTML = '';

    if (list.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'muted-text';
      empty.textContent = 'Aucun chantier partagé pour le moment.';
      dom.sharedMasksList.appendChild(empty);
      return;
    }

    const canvasMap = Storage.getCanvas();
    for (const item of list) {
      const progress = Mask.evaluateSharedMaskProgress(item, canvasMap, scheduleSharedMasksRender);
      const card = document.createElement('div');
      card.className = 'shared-mask-card';

      const head = document.createElement('div');
      head.className = 'shared-mask-card__head';

      const titleEl = document.createElement('span');
      titleEl.className = 'shared-mask-card__title';
      titleEl.textContent = item.title;

      const pctEl = document.createElement('span');
      pctEl.className = 'mono-val';
      pctEl.textContent = `${progress.percent}%`;

      head.append(titleEl, pctEl);

      const meta = document.createElement('div');
      meta.className = 'shared-mask-card__meta';
      meta.textContent = `Par ${item.creator_name} · (${item.x}, ${item.y}) · ${item.width}×${item.height}`;

      const track = document.createElement('div');
      track.className = 'mask-progress__track mask-progress__track--sm';
      const fill = document.createElement('div');
      fill.className = 'mask-progress__fill';
      fill.style.width = `${progress.percent}%`;
      track.appendChild(fill);

      const actions = document.createElement('div');
      actions.className = 'shared-mask-card__actions';

      const loadBtn = document.createElement('button');
      loadBtn.type = 'button';
      loadBtn.className = 'hw-btn hw-btn--sm';
      loadBtn.textContent = 'Aller & Charger';
      loadBtn.addEventListener('click', async () => {
        try {
          await Mask.loadSharedMask(item);
          setMaskTab('local');
          Canvas.panToGrid(
            item.x + Math.floor(item.width / 2),
            item.y + Math.floor(item.height / 2),
            Math.max(8, Math.min(20, Math.round(420 / Math.max(item.width, item.height))))
          );
          showToast(`Chantier "${item.title}" chargé !`, 'success');
        } catch (err) {
          showToast(err.message || 'Impossible de charger ce chantier.', 'warning');
        }
      });
      actions.appendChild(loadBtn);

      if (user.id === item.creator_id || user.role === 'admin') {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'hw-btn hw-btn--sm hw-btn--danger';
        delBtn.textContent = 'Retirer';
        delBtn.addEventListener('click', () => {
          requestConfirm(`delmask:${item.id}`, delBtn, 'Confirmer ?', async () => {
            delBtn.disabled = true;
            const res = await Storage.deleteSharedMask(item.id);
            if (!res.ok) {
              showToast(res.error, 'warning');
              delBtn.disabled = false;
              return;
            }
            showToast('Chantier retiré.', 'info');
          });
        });
        actions.appendChild(delBtn);
      }

      card.append(head, meta, track, actions);
      dom.sharedMasksList.appendChild(card);
    }
  }

  function toggleGridUI() {
    const visible = Canvas.toggleGrid();
    dom.btnGrid.classList.toggle('keycap--active', visible);
    dom.btnGrid.setAttribute('aria-pressed', String(visible));
  }

  function downloadPNG() {
    const link = document.createElement('a');
    link.download = `pixel-war-${Date.now()}.png`;
    link.href = Canvas.exportPNG();
    link.click();
    showToast('Image PNG téléchargée.', 'success');
  }

  function handleMaskFile(file) {
    if (!file) return;
    Mask.loadImageFile(file)
      .then(() => {
        showToast('Masque chargé en couleurs d\'origine.', 'success');
      })
      .catch((err) => {
        showToast(err.message || 'Erreur lors du chargement du masque.', 'warning');
      });
  }

  function bindColorWheelEvents() {
    dom.btnColorWheel.addEventListener('click', () => toggleColorPicker());
    dom.btnCloseColorPicker.addEventListener('click', () => toggleColorPicker(false));

    dom.colorWheelCanvas.addEventListener('pointerdown', (e) => {
      isDraggingWheel = true;
      dom.colorWheelCanvas.setPointerCapture(e.pointerId);
      pickWheelFromPointer(e.clientX, e.clientY);
    });

    dom.colorWheelCanvas.addEventListener('pointermove', (e) => {
      if (!isDraggingWheel) return;
      pickWheelFromPointer(e.clientX, e.clientY);
    });

    dom.colorWheelCanvas.addEventListener('pointerup', () => {
      if (!isDraggingWheel) return;
      isDraggingWheel = false;
      pushRecentColor(selectedColor);
    });

    dom.colorWheelCanvas.addEventListener('pointercancel', () => {
      isDraggingWheel = false;
    });

    dom.colorValueSlider.addEventListener('input', () => {
      hsvState.v = Number(dom.colorValueSlider.value) / 100;
      const rgb = hsvToRgb(hsvState.h, hsvState.s, hsvState.v);
      applyColorSelection(rgbToHex(rgb.r, rgb.g, rgb.b), false);
    });

    dom.colorValueSlider.addEventListener('change', () => {
      pushRecentColor(selectedColor);
    });

    dom.colorHexInput.addEventListener('input', () => {
      const val = dom.colorHexInput.value.trim();
      const normalized = val.startsWith('#') ? val : `#${val}`;
      if (/^#[0-9A-Fa-f]{6}$/.test(normalized)) {
        applyColorSelection(normalized, true);
      }
    });

    dom.colorHexInput.addEventListener('change', () => {
      const val = dom.colorHexInput.value.trim();
      const normalized = val.startsWith('#') ? val : `#${val}`;
      if (/^#[0-9A-Fa-f]{6}$/.test(normalized)) {
        selectColor(normalized, true);
      } else {
        dom.colorHexInput.value = selectedColor;
      }
    });

    dom.colorHexInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        dom.colorHexInput.blur();
        focusCanvas();
      }
    });
  }

  function bindLiveNumberInput(inputEl, onValue) {
    const apply = (strict) => {
      const raw = inputEl.value.trim();
      if (raw === '' || raw === '-') return;
      const num = Number(raw);
      if (Number.isFinite(num) && (strict || Number.isInteger(num))) {
        onValue(num);
      }
    };
    inputEl.addEventListener('input', () => apply(false));
    inputEl.addEventListener('change', () => apply(true));
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        apply(true);
        inputEl.blur();
        focusCanvas();
      }
    });
  }

  function bindMaskEvents() {
    dom.btnMask.addEventListener('click', toggleMaskPanel);
    dom.maskProgressPill.addEventListener('click', () => toggleMaskPanel(true));
    dom.btnCloseMask.addEventListener('click', () => {
      toggleMaskPanel(false);
    });

    dom.maskFileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      handleMaskFile(file);
      dom.maskFileInput.value = '';
      dom.maskFileInput.blur();
      focusCanvas();
    });

    dom.maskDropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dom.maskDropzone.classList.add('mask-dropzone--drag');
    });
    dom.maskDropzone.addEventListener('dragleave', () => {
      dom.maskDropzone.classList.remove('mask-dropzone--drag');
    });
    dom.maskDropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dom.maskDropzone.classList.remove('mask-dropzone--drag');
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      handleMaskFile(file);
    });

    document.querySelectorAll('[data-mask-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        Mask.loadPreset(btn.dataset.maskPreset);
        showToast(`Modèle "${btn.textContent}" chargé.`, 'success');
      });
    });

    dom.btnMaskVisible.addEventListener('click', () => {
      Mask.setOptions({ visible: !Mask.getState().visible });
    });

    dom.btnMaskModeOverlay.addEventListener('click', () => {
      Mask.setOptions({ mode: 'overlay' });
    });

    dom.btnMaskModeDots.addEventListener('click', () => {
      Mask.setOptions({ mode: 'dots' });
      showToast('Mode Points actif (zoomez ≥ 6× pour voir les repères).', 'info');
    });

    dom.maskOpacity.addEventListener('input', () => {
      Mask.setOptions({ opacity: Number(dom.maskOpacity.value) / 100 });
    });

    bindLiveNumberInput(dom.maskX, (v) => Mask.setOptions({ x: v }));
    bindLiveNumberInput(dom.maskY, (v) => Mask.setOptions({ y: v }));
    bindLiveNumberInput(dom.maskWidth, (v) => {
      if (v >= 1) Mask.setOptions({ width: v });
    });

    dom.btnMaskMove.addEventListener('click', () => {
      const next = Canvas.getTool() === 'move-mask' ? 'draw' : 'move-mask';
      Canvas.setTool(next);
      syncToolButtons();
      if (next === 'move-mask') {
        showToast('Glissez sur la toile pour déplacer le masque.', 'info');
      }
    });

    dom.btnMaskCenter.addEventListener('click', () => {
      Mask.center();
      showToast('Masque centré.', 'info');
    });

    dom.btnMaskClear.addEventListener('click', () => {
      Mask.clear();
      showToast('Masque retiré.', 'info');
    });

    if (dom.tabMaskLocal && dom.tabMaskShared) {
      dom.tabMaskLocal.addEventListener('click', () => setMaskTab('local'));
      dom.tabMaskShared.addEventListener('click', () => setMaskTab('shared'));
    }

    if (dom.maskShareForm) {
      dom.maskShareForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const user = Storage.getCurrentUser();
        if (!user || !user.approved) {
          showToast('Connectez-vous avec un compte validé pour partager.', 'warning');
          return;
        }
        const exported = Mask.exportForShare();
        if (!exported.ok) {
          showToast(exported.error, 'warning');
          return;
        }

        dom.btnMaskShare.disabled = true;
        const res = await Storage.publishSharedMask({
          title: dom.maskShareTitle.value,
          x: exported.x,
          y: exported.y,
          width: exported.width,
          height: exported.height,
          imageData: exported.imageData,
          totalPixels: exported.totalPixels
        });
        dom.btnMaskShare.disabled = false;

        if (!res.ok) {
          showToast(res.error, 'warning');
          return;
        }

        dom.maskShareTitle.value = '';
        setMaskTab('shared');
        showToast('Chantier partagé sur la toile !', 'success');
      });
    }
  }

  // --- Radar « Quoi de neuf ? » (100% client) ---
  function formatRelativeTime(ts) {
    if (!ts) return '—';
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 60) return `il y a ${diffSec}s`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `il y a ${diffMin} min`;
    const diffH = Math.floor(diffMin / 60);
    if (diffH < 24) return `il y a ${diffH}h`;
    const diffD = Math.floor(diffH / 24);
    return `il y a ${diffD}j`;
  }

  function initLastVisitMemory() {
    try {
      const raw = global.localStorage.getItem(Config.STORAGE_KEYS.LAST_VISIT);
      const parsed = raw ? Number(raw) : 0;
      sessionLastVisitTs = Number.isFinite(parsed) && parsed > 0
        ? parsed
        : Date.now() - (Config.RULES.radarLiveWindowMs || 15 * 60 * 1000);
    } catch (_) {
      sessionLastVisitTs = Date.now() - (Config.RULES.radarLiveWindowMs || 15 * 60 * 1000);
    }

    const persistVisit = () => {
      try {
        global.localStorage.setItem(Config.STORAGE_KEYS.LAST_VISIT, String(Date.now()));
      } catch (_) {
        // Ignore les restrictions de stockage local
      }
    };
    global.addEventListener('pagehide', persistVisit);
    global.addEventListener('beforeunload', persistVisit);
  }

  function refreshRadarData() {
    radarData = Storage.getRadarData(sessionLastVisitTs);
    if (radarHaloEnabled) {
      Canvas.setRecentHalo(true, radarData.recentPixels);
    }
    if (dom.radarBadge) {
      const badgeCount = radarData.players.length;
      dom.radarBadge.textContent = String(badgeCount);
      dom.radarBadge.classList.toggle('hidden', badgeCount === 0);
    }
    if (!dom.radarPanel.classList.contains('hidden')) {
      renderRadarPanel();
    }
  }

  function scheduleRadarRefresh() {
    if (radarRefreshTimer !== null) return;
    radarRefreshTimer = global.setTimeout(() => {
      radarRefreshTimer = null;
      refreshRadarData();
    }, 400);
  }

  function renderRadarPanel() {
    if (!dom.radarList || !dom.radarSummary) return;

    dom.btnRadarHalo.textContent = radarHaloEnabled ? 'Halo : ON' : 'Halo : OFF';
    dom.btnRadarHalo.classList.toggle('hw-btn--active', radarHaloEnabled);
    dom.btnRadarHalo.setAttribute('aria-pressed', String(radarHaloEnabled));

    const playerCount = radarData.players.length;
    dom.radarSummary.textContent =
      playerCount === 0
        ? 'Personne n\'a dessiné récemment.'
        : `${playerCount} joueur${playerCount > 1 ? 's' : ''} actif${playerCount > 1 ? 's' : ''} — clique pour y aller`;

    if (playerCount === 0) {
      dom.radarList.innerHTML = '';
      const empty = document.createElement('p');
      empty.className = 'muted-text';
      empty.textContent = 'Rien de neuf depuis ta dernière visite.';
      dom.radarList.appendChild(empty);
      return;
    }

    const existingRows = new Map();
    dom.radarList.querySelectorAll('.radar-row').forEach((row) => {
      if (row.dataset.author) existingRows.set(row.dataset.author, row);
    });
    const emptyNote = dom.radarList.querySelector('p.muted-text');
    if (emptyNote) emptyNote.remove();

    const activeAuthors = new Set();
    radarData.players.forEach((entry, idx) => {
      activeAuthors.add(entry.author);
      let btn = existingRows.get(entry.author);

      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.author = entry.author;

        const top = document.createElement('div');
        top.className = 'radar-row__top';

        const player = document.createElement('span');
        player.className = 'radar-row__player';
        const dot = document.createElement('span');
        dot.setAttribute('aria-hidden', 'true');
        const name = document.createElement('span');
        name.textContent = entry.author;
        player.append(dot, name);

        const when = document.createElement('span');
        when.className = 'radar-row__count';
        top.append(player, when);

        const meta = document.createElement('div');
        meta.className = 'radar-row__meta';
        const pxSpan = document.createElement('span');
        const posSpan = document.createElement('span');
        meta.append(pxSpan, posSpan);

        btn.append(top, meta);
        btn._dotEl = dot;
        btn._whenEl = when;
        btn._pxEl = pxSpan;
        btn._posEl = posSpan;
        btn.addEventListener('click', () => {
          Canvas.panToGrid(btn._radarX, btn._radarY, 14);
        });
      }

      btn.className = entry.isLive ? 'radar-row radar-row--live' : 'radar-row';
      btn._dotEl.className = entry.isLive ? 'led led--approved' : 'led led--pending';
      btn._whenEl.textContent = formatRelativeTime(entry.latestAt);
      btn._pxEl.textContent = `${entry.count.toLocaleString('fr-FR')} pixel${entry.count > 1 ? 's' : ''}`;
      btn._posEl.textContent = `(${entry.lastX}, ${entry.lastY})`;
      btn._radarX = entry.lastX;
      btn._radarY = entry.lastY;

      const currentAtIdx = dom.radarList.children[idx];
      if (currentAtIdx !== btn) {
        dom.radarList.insertBefore(btn, currentAtIdx || null);
      }
    });

    existingRows.forEach((row, author) => {
      if (!activeAuthors.has(author)) row.remove();
    });
  }

  function toggleRadar(forceOpen) {
    const willOpen =
      typeof forceOpen === 'boolean'
        ? forceOpen
        : dom.radarPanel.classList.contains('hidden');
    if (willOpen && !dom.leaderboardPanel.classList.contains('hidden')) {
      toggleLeaderboard(false);
    }
    dom.radarPanel.classList.toggle('hidden', !willOpen);
    if (willOpen) {
      refreshRadarData();
      renderRadarPanel();
    } else {
      focusCanvas();
    }
    syncToolButtons();
  }

  // --- Atelier & Condensateur ---
  function formatDurationShort(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return min > 0 ? `${min}m ${String(sec).padStart(2, '0')}s` : `${sec}s`;
  }

  function refreshHighlighterOverlay() {
    if (!highlighterActive) {
      Canvas.setHighlightCells([]);
      return;
    }
    const cells = Mask.getMatchingRemainingCells(selectedColor, Storage.getCanvas());
    Canvas.setHighlightCells(cells);
  }

  function refreshErrorHighlightOverlay() {
    if (errorScanExpiresAt <= Date.now() || !Mask.getState().active) {
      Canvas.setErrorHighlightCells([]);
      return;
    }
    Canvas.setErrorHighlightCells(Mask.getWrongCells(Storage.getCanvas()));
  }

  function stopErrorScan(triggerCooldown = true) {
    errorScanExpiresAt = 0;
    Canvas.setErrorHighlightCells([]);
    if (triggerCooldown) {
      errorScanCooldownUntil = Date.now() + Config.WORKSHOP.ERROR_SCAN_COOLDOWN_MS;
      persistErrorScanCooldown(errorScanCooldownUntil);
    }
    renderWorkshopPanel();
  }

  function stopActiveWorkshopTool(silent = false) {
    const hadTimed = Boolean(activeTimedTool);
    activeTimedTool = null;
    if (Canvas.getTool() === 'magnet' || Canvas.getTool() === 'continuous' || Canvas.getTool() === 'bucket') {
      Canvas.setTool('draw');
    }
    syncToolButtons();
    renderWorkshopPanel();
    if (hadTimed && !silent) {
      showToast('Outil terminé.', 'info');
    }
  }

  function activateWorkshopTool(toolId) {
    const user = Storage.getCurrentUser();
    if (!user || !user.approved) {
      showToast('Connecte-toi avec un compte validé pour utiliser l\'Atelier.', 'warning');
      return;
    }

    const stats = Storage.getCurrentUserStats();
    const unlocks = Rules.getWorkshopUnlocks(stats);

    if (toolId === 'error_scan') {
      if (errorScanExpiresAt > Date.now()) {
        stopErrorScan(true);
        showToast('Vérification des erreurs coupée (recharge 45s).', 'info');
        return;
      }
      if (!Mask.getState().active) {
        showToast('Charge d\'abord un masque pour vérifier les erreurs.', 'warning');
        return;
      }
      const cdRem = errorScanCooldownUntil - Date.now();
      if (cdRem > 0) {
        showToast(`Vérif. erreurs en recharge (${Math.ceil(cdRem / 1000)}s).`, 'warning');
        return;
      }
      const wrongCells = Mask.getWrongCells(Storage.getCanvas());
      if (wrongCells.length === 0) {
        showToast('Aucune erreur détectée sur le masque !', 'success');
        return;
      }
      errorScanExpiresAt = Date.now() + Config.WORKSHOP.ERROR_SCAN_DURATION_MS;
      Canvas.setErrorHighlightCells(wrongCells);
      renderWorkshopPanel();
      showToast(
        `${wrongCells.length} erreur${wrongCells.length > 1 ? 's' : ''} surlignée${wrongCells.length > 1 ? 's' : ''} en rouge (15s).`,
        'info'
      );
      return;
    }

    if (toolId === 'highlighter') {
      if (!unlocks.highlighter) {
        showToast('Il faut 3 000 pixels posés pour débloquer le Surligneur.', 'warning');
        return;
      }
      highlighterActive = !highlighterActive;
      refreshHighlighterOverlay();
      renderWorkshopPanel();
      showToast(
        highlighterActive
          ? 'Surligneur activé (couleur exacte).'
          : 'Surligneur désactivé.',
        'info'
      );
      return;
    }

    if (!Mask.getState().active) {
      showToast('Charge d\'abord un masque pour utiliser cet outil.', 'warning');
      return;
    }

    if (toolId === 'bucket') {
      if (!unlocks.bucket) {
        showToast('Mini-seau encore verrouillé.', 'warning');
        return;
      }
      if (Canvas.getTool() === 'bucket') {
        Canvas.setTool('draw');
        syncToolButtons();
        renderWorkshopPanel();
        return;
      }
      const cap = Rules.getWorkshopState(user.id);
      if (cap.charges < 1) {
        showToast('Plus de charge dispo (pose 500 px pour recharger).', 'warning');
        return;
      }
      if (stats.lastBucketAt && Date.now() - stats.lastBucketAt < Config.WORKSHOP.BUCKET_COOLDOWN_MS) {
        const waitSec = Math.ceil((Config.WORKSHOP.BUCKET_COOLDOWN_MS - (Date.now() - stats.lastBucketAt)) / 1000);
        showToast(`Mini-seau en pause (${waitSec}s).`, 'warning');
        return;
      }
      activeTimedTool = null;
      Canvas.setTool('bucket');
      syncToolButtons();
      renderWorkshopPanel();
      showToast('Mini-seau prêt : clique une zone du masque (16 px max).', 'info');
      return;
    }

    const isMagnet = toolId === 'magnet';
    const isContinuous = toolId === 'continuous';
    if (!isMagnet && !isContinuous) return;

    if (isMagnet && !unlocks.magnet) {
      showToast('Pinceau auto encore verrouillé.', 'warning');
      return;
    }
    if (isContinuous && !unlocks.continuous) {
      showToast('Glisser-poser encore verrouillé.', 'warning');
      return;
    }

    if (activeTimedTool && activeTimedTool.tool === toolId) {
      stopActiveWorkshopTool(true);
      showToast('Outil arrêté.', 'info');
      return;
    }

    if (!Rules.consumeWorkshopCharge(user.id)) {
      showToast('Plus de charge dispo (pose 500 px pour recharger).', 'warning');
      return;
    }

    const duration = isMagnet
      ? Config.WORKSHOP.MAGNET_DURATION_MS
      : Config.WORKSHOP.CONTINUOUS_DURATION_MS;
    activeTimedTool = {
      tool: toolId,
      expiresAt: Date.now() + duration
    };
    Canvas.setTool(toolId);
    syncToolButtons();
    renderWorkshopPanel();
    showToast(
      isMagnet
        ? 'Pinceau auto actif (25s) : clique sur le masque.'
        : 'Glisser-poser actif (20s) : glisse sur le masque.',
      'success'
    );
  }

  function renderWorkshopPanel() {
    if (!dom.workshopToolsList || !dom.capLeds || !dom.capProgressFill || !dom.capUsefulLabel || !dom.capThermal) {
      return;
    }

    const user = Storage.getCurrentUser();
    const stats = Storage.getCurrentUserStats();
    const unlocks = Rules.getWorkshopUnlocks(stats);
    const cap = Rules.getWorkshopState(user ? user.id : null);

    const leds = dom.capLeds.querySelectorAll('.cap-led');
    leds.forEach((led, idx) => {
      led.classList.toggle('cap-led--full', idx < cap.charges);
    });

    const pct = Math.min(100, Math.floor((cap.usefulPixels / cap.usefulTarget) * 100));
    dom.capProgressFill.style.width = `${pct}%`;
    dom.capUsefulLabel.textContent =
      cap.charges >= cap.maxCharges
        ? 'Plein (3 / 3)'
        : `${cap.usefulPixels} / ${cap.usefulTarget} px`;

    if (cap.charges >= cap.maxCharges) {
      dom.capThermal.textContent = 'Max';
    } else if (cap.cooldownRemainingMs > 0) {
      dom.capThermal.textContent = `Attente ${formatDurationShort(cap.cooldownRemainingMs)}`;
    } else {
      dom.capThermal.textContent = 'Prêt';
    }

    const errorScanActive = errorScanExpiresAt > Date.now();
    const errorScanCdMs = Math.max(0, errorScanCooldownUntil - Date.now());

    if (dom.workshopBtnLed) {
      dom.workshopBtnLed.className = 'led';
      if (activeTimedTool || highlighterActive || errorScanActive || Canvas.getTool() === 'bucket') {
        dom.workshopBtnLed.classList.add('led--approved');
      } else if (cap.charges > 0) {
        dom.workshopBtnLed.classList.add('led--pending');
      } else {
        dom.workshopBtnLed.classList.add('led--guest');
      }
    }

    const tool = Canvas.getTool();
    if (activeTimedTool) {
      const remMs = Math.max(0, activeTimedTool.expiresAt - Date.now());
      const label = activeTimedTool.tool === 'magnet' ? 'Pinceau auto' : 'Glisser-poser';
      dom.workshopActiveBar.classList.remove('hidden');
      dom.workshopActiveLabel.textContent = label;
      dom.workshopActiveTimer.textContent = `${Math.ceil(remMs / 1000)}s`;
      dom.workshopActivePill.classList.remove('hidden');
      dom.workshopPillText.textContent = `${label} · ${Math.ceil(remMs / 1000)}s`;
    } else if (tool === 'bucket') {
      dom.workshopActiveBar.classList.remove('hidden');
      dom.workshopActiveLabel.textContent = 'Mini-seau prêt';
      dom.workshopActiveTimer.textContent = '1 clic';
      dom.workshopActivePill.classList.remove('hidden');
      dom.workshopPillText.textContent = 'Mini-seau prêt (16 px max)';
    } else if (errorScanActive) {
      const remSec = Math.ceil((errorScanExpiresAt - Date.now()) / 1000);
      dom.workshopActiveBar.classList.remove('hidden');
      dom.workshopActiveLabel.textContent = 'Vérif. erreurs';
      dom.workshopActiveTimer.textContent = `${remSec}s`;
      dom.workshopActivePill.classList.remove('hidden');
      dom.workshopPillText.textContent = `Erreurs · ${remSec}s`;
    } else {
      dom.workshopActiveBar.classList.add('hidden');
      dom.workshopActivePill.classList.add('hidden');
    }

    const errorBtnLabel = errorScanActive
      ? `Stop (${Math.ceil((errorScanExpiresAt - Date.now()) / 1000)}s)`
      : errorScanCdMs > 0
        ? `Pause (${Math.ceil(errorScanCdMs / 1000)}s)`
        : 'Activer';

    const tools = [
      {
        id: 'error_scan',
        name: 'Vérif. erreurs',
        cost: 'Gratuit · 15s / 45s',
        unlocked: errorScanCdMs <= 0,
        active: errorScanActive,
        req: `Recharge ${Math.ceil(errorScanCdMs / 1000)}s`,
        desc: 'Surligne en rouge pendant 15s les pixels déjà posés sur ton masque qui n\'ont pas la bonne couleur.',
        btnLabel: errorBtnLabel,
        freeAlwaysUnlocked: true
      },
      {
        id: 'highlighter',
        name: 'Surligneur',
        cost: 'Gratuit',
        unlocked: unlocks.highlighter,
        active: highlighterActive,
        req: `${stats.pixelsPlaced.toLocaleString('fr-FR')} / 3 000 px`,
        desc: 'Surligne sur ton masque les cases qui ont exactement la couleur que tu as en main.',
        btnLabel: highlighterActive ? 'Désactiver' : 'Activer'
      },
      {
        id: 'magnet',
        name: 'Pinceau auto',
        cost: '1 charge · 25s',
        unlocked: unlocks.magnet,
        active: activeTimedTool && activeTimedTool.tool === 'magnet',
        req: `${stats.pixelsPlaced.toLocaleString('fr-FR')} / 15 000 px`,
        desc: 'Clique sur le masque pour poser direct la bonne couleur. Ne touche pas hors masque ni aux pixels des autres.',
        btnLabel: activeTimedTool && activeTimedTool.tool === 'magnet' ? 'Désactiver' : 'Activer'
      },
      {
        id: 'continuous',
        name: 'Glisser-poser',
        cost: '1 charge · 20s',
        unlocked: unlocks.continuous,
        active: activeTimedTool && activeTimedTool.tool === 'continuous',
        req: `${stats.pixelsPlaced.toLocaleString('fr-FR')} / 45 000 px`,
        desc: 'Garde le clic appuyé pour remplir ton masque en glissant, avec la bonne couleur. Ignore les pixels des autres.',
        btnLabel: activeTimedTool && activeTimedTool.tool === 'continuous' ? 'Désactiver' : 'Activer'
      },
      {
        id: 'bucket',
        name: 'Mini-seau',
        cost: '1 charge · 16 px',
        unlocked: unlocks.bucket,
        active: tool === 'bucket',
        req: `${stats.pixelsPlaced.toLocaleString('fr-FR')} / 100 000 px`,
        desc: 'Remplit d\'un clic une petite zone de la même couleur dans ton masque (16 pixels max, sans écraser les autres).',
        btnLabel: tool === 'bucket' ? 'Désactiver' : 'Activer'
      }
    ];

    dom.workshopToolsList.innerHTML = '';
    for (const t of tools) {
      const card = document.createElement('div');
      card.className = 'workshop-tool-card';
      if (t.active) card.classList.add('workshop-tool-card--active');
      if (!t.unlocked && !t.freeAlwaysUnlocked) card.classList.add('workshop-tool-card--locked');

      const top = document.createElement('div');
      top.className = 'workshop-tool-card__top';
      const name = document.createElement('span');
      name.className = 'workshop-tool-card__name';
      name.textContent = t.name;
      const cost = document.createElement('span');
      cost.className = 'workshop-tool-card__cost';
      cost.textContent = t.cost;
      top.append(name, cost);

      const desc = document.createElement('p');
      desc.className = 'workshop-tool-card__desc';
      desc.textContent = t.desc;

      const footer = document.createElement('div');
      footer.className = 'workshop-tool-card__top';

      const status = document.createElement('span');
      status.className = 'workshop-tool-card__req';
      status.textContent = t.unlocked ? (t.freeAlwaysUnlocked ? 'Prêt' : 'Débloqué') : t.req;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = t.active ? 'hw-btn hw-btn--sm hw-btn--active' : 'hw-btn hw-btn--sm';
      btn.textContent = t.unlocked || t.freeAlwaysUnlocked ? t.btnLabel : 'Verrouillé';
      btn.disabled = !t.unlocked;
      btn.addEventListener('click', () => activateWorkshopTool(t.id));

      footer.append(status, btn);
      card.append(top, desc, footer);
      dom.workshopToolsList.appendChild(card);
    }
  }

  function startWorkshopTicker() {
    if (workshopTickTimer !== null) return;
    workshopTickTimer = global.setInterval(() => {
      const user = Storage.getCurrentUser();
      let changed = false;

      if (activeTimedTool && Date.now() >= activeTimedTool.expiresAt) {
        stopActiveWorkshopTool(false);
        return;
      }
      if (activeTimedTool) {
        changed = true;
      }

      if (errorScanExpiresAt > 0) {
        if (Date.now() >= errorScanExpiresAt) {
          stopErrorScan(true);
          showToast('Fin du surlignage d\'erreurs (recharge 45s).', 'info');
          changed = true;
        } else {
          changed = true;
        }
      } else if (errorScanCooldownUntil > 0) {
        if (Date.now() >= errorScanCooldownUntil) {
          errorScanCooldownUntil = 0;
          persistErrorScanCooldown(0);
        }
        changed = true;
      }

      if (user && user.approved) {
        const capBefore = Rules.getWorkshopState(user.id);
        if (Rules.tryRechargeCapacitor(user.id)) {
          showToast('+1 charge d\'atelier prête !', 'success');
          changed = true;
        } else if (capBefore.cooldownRemainingMs > 0) {
          changed = true;
        }
      }

      if (changed && (!dom.workshopPanel.classList.contains('hidden') || activeTimedTool || errorScanExpiresAt > 0)) {
        renderWorkshopPanel();
      }
    }, 1000);
  }

  function toggleWorkshop(forceOpen) {
    const willOpen =
      typeof forceOpen === 'boolean'
        ? forceOpen
        : dom.workshopPanel.classList.contains('hidden');
    if (willOpen && !dom.maskPanel.classList.contains('hidden')) {
      toggleMaskPanel(false);
    }
    dom.workshopPanel.classList.toggle('hidden', !willOpen);
    if (willOpen) {
      renderWorkshopPanel();
    } else {
      focusCanvas();
    }
    syncToolButtons();
  }

  function renderLeaderboard() {
    if (!dom.leaderboardList || !dom.leaderboardSummary) return;
    const rows = Storage.getLeaderboard();
    const currentUser = Storage.getCurrentUser();
    const totalPixels = rows.reduce((sum, r) => sum + (r.pixels_placed || 0), 0);
    const maxPixels = rows.length > 0 ? Math.max(1, rows[0].pixels_placed) : 1;

    dom.leaderboardSummary.textContent = `${totalPixels.toLocaleString('fr-FR')} pixel${totalPixels > 1 ? 's' : ''} posé${totalPixels > 1 ? 's' : ''} · ${rows.length} joueur${rows.length > 1 ? 's' : ''}`;
    dom.leaderboardList.innerHTML = '';

    if (rows.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'muted-text';
      empty.textContent = 'Aucun pixel posé pour le moment.';
      dom.leaderboardList.appendChild(empty);
      return;
    }

    rows.forEach((entry, index) => {
      const rank = index + 1;
      const isMe = currentUser && currentUser.id === entry.user_id;

      const row = document.createElement('div');
      row.className = isMe ? 'leaderboard-row leaderboard-row--me' : 'leaderboard-row';

      const top = document.createElement('div');
      top.className = 'leaderboard-row__top';

      const player = document.createElement('div');
      player.className = 'leaderboard-row__player';

      const badge = document.createElement('span');
      badge.className = rank <= 3 ? `rank-badge rank-badge--${rank}` : 'rank-badge';
      badge.textContent = `#${rank}`;

      const name = document.createElement('span');
      name.className = 'leaderboard-row__name';
      name.textContent = entry.username;

      player.append(badge, name);

      const pCos = Storage.getPlayerCosmeticsById(entry.user_id);
      if (pCos && Array.isArray(pCos.equipped_badges) && CosmeticsCatalog) {
        for (const bid of pCos.equipped_badges.slice(0, 3)) {
          const chip = CosmeticsCatalog.createBadgeChip(bid, 16);
          if (chip) player.appendChild(chip);
        }
      }

      const score = document.createElement('span');
      score.className = 'leaderboard-row__score';
      score.textContent = `${entry.pixels_placed.toLocaleString('fr-FR')} px`;

      top.append(player, score);

      const track = document.createElement('div');
      track.className = 'leaderboard-bar-track';

      const bar = document.createElement('div');
      bar.className = 'leaderboard-bar';
      bar.style.width = `${Math.max(4, Math.round((entry.pixels_placed / maxPixels) * 100))}%`;

      track.appendChild(bar);
      row.append(top, track);

      if (Cosmetics) {
        row.classList.add('leaderboard-row--clickable');
        row.title = `Voir la Carte d'Atelier de ${entry.username}`;
        row.addEventListener('click', () => {
          Cosmetics.openPlayerCard({
            userId: entry.user_id,
            username: entry.username,
            pixelsPlaced: entry.pixels_placed,
            rank
          });
        });
      }
      dom.leaderboardList.appendChild(row);
    });
  }

  function toggleLeaderboard(forceOpen) {
    const willOpen =
      typeof forceOpen === 'boolean'
        ? forceOpen
        : dom.leaderboardPanel.classList.contains('hidden');
    if (willOpen && !dom.radarPanel.classList.contains('hidden')) {
      toggleRadar(false);
    }
    dom.leaderboardPanel.classList.toggle('hidden', !willOpen);
    dom.btnLeaderboard.classList.toggle('hw-btn--active', willOpen);
    dom.btnLeaderboard.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) {
      renderLeaderboard();
    } else {
      focusCanvas();
    }
  }

  function bindEvents() {
    dom.btnRadar.addEventListener('click', () => toggleRadar());
    dom.btnCloseRadar.addEventListener('click', () => toggleRadar(false));
    dom.btnRadarHalo.addEventListener('click', () => {
      radarHaloEnabled = !radarHaloEnabled;
      Canvas.setRecentHalo(radarHaloEnabled, radarData.recentPixels);
      renderRadarPanel();
    });

    dom.btnWorkshop.addEventListener('click', () => toggleWorkshop());
    dom.btnCloseWorkshop.addEventListener('click', () => toggleWorkshop(false));
    dom.btnStopWorkshopTool.addEventListener('click', () => {
      if (activeTimedTool || Canvas.getTool() === 'bucket') {
        stopActiveWorkshopTool(true);
      } else if (errorScanExpiresAt > Date.now()) {
        stopErrorScan(true);
        showToast('Vérification des erreurs coupée.', 'info');
      }
    });

    dom.btnLeaderboard.addEventListener('click', () => toggleLeaderboard());
    dom.btnCloseLeaderboard.addEventListener('click', () => toggleLeaderboard(false));
    dom.btnPan.addEventListener('click', togglePan);
    dom.btnPipette.addEventListener('click', togglePipette);
    dom.btnEraser.addEventListener('click', toggleEraser);
    dom.btnGrid.addEventListener('click', toggleGridUI);
    dom.btnCenter.addEventListener('click', () => {
      Canvas.centerView(true);
      showToast('Vue recentrée.', 'info');
    });
    dom.btnZoomIn.addEventListener('click', () => Canvas.zoomBy(1.3));
    dom.btnZoomOut.addEventListener('click', () => Canvas.zoomBy(1 / 1.3));
    dom.btnDownload.addEventListener('click', downloadPNG);

    if (dom.btnReloadApp) {
      dom.btnReloadApp.addEventListener('click', () => {
        global.location.reload();
      });
    }
    if (dom.btnDismissUpdate) {
      dom.btnDismissUpdate.addEventListener('click', () => {
        dom.updateBanner.classList.add('hidden');
      });
    }

    bindColorWheelEvents();
    bindMaskEvents();

    // Ferme la roue des couleurs en cliquant sur la toile
    dom.canvas.addEventListener('pointerdown', () => {
      if (!dom.colorPickerPanel.classList.contains('hidden')) {
        toggleColorPicker(false);
      }
    });

    dom.btnAccount.addEventListener('click', () => {
      refreshAuthUI();
      setAuthTab('login');
      openModal(dom.accountModal);
    });

    dom.btnAdmin.addEventListener('click', () => {
      const user = Storage.getCurrentUser();
      if (!user || user.role !== 'admin') return;
      dom.friendFeedback.textContent = '';
      dom.resizeFeedback.textContent = '';
      setAdminTab('manage');
      renderAdminPanel();
      openModal(dom.adminModal);
    });

    if (dom.tabAdminManage) {
      dom.tabAdminManage.addEventListener('click', () => setAdminTab('manage'));
    }
    if (dom.tabAdminLab) {
      dom.tabAdminLab.addEventListener('click', () => setAdminTab('lab'));
    }
    if (dom.btnLabReplayEffect) {
      dom.btnLabReplayEffect.addEventListener('click', triggerLabEffectPreview);
    }
    for (const btn of dom.labBgButtons) {
      btn.addEventListener('click', () => {
        labEffectBg = btn.dataset.labBg || 'checker';
        renderAdminLabView();
      });
    }
    if (dom.btnLabPlayCanvas) {
      dom.btnLabPlayCanvas.addEventListener('click', () => {
        const user = Storage.getCurrentUser();
        if (!user || user.role !== 'admin') return;
        const center = Canvas.getCenterGridCell ? Canvas.getCenterGridCell() : { x: 50, y: 50 };
        closeAllModals();
        Canvas.playEffect(center.x, center.y, labEffectColor, labEffectId);
        showToast(`Effet "${labEffectId}" joué en (${center.x}, ${center.y}) sans écriture DB.`, 'info');
      });
    }
    if (dom.btnLabSpin) {
      dom.btnLabSpin.addEventListener('click', runLabSimulatedRoulette);
    }
    for (const btn of dom.labSpriteFilters) {
      btn.addEventListener('click', () => {
        labSpriteCat = btn.dataset.labCat || 'all';
        renderLabSpritesGrid();
      });
    }
    if (dom.btnLabUpdateBanner) {
      dom.btnLabUpdateBanner.addEventListener('click', () => {
        const user = Storage.getCurrentUser();
        if (!user || user.role !== 'admin') return;
        showUpdateBanner();
        showToast('Bannière de mise à jour affichée.', 'info');
      });
    }
    if (dom.btnLabResetErrorCd) {
      dom.btnLabResetErrorCd.addEventListener('click', () => {
        const user = Storage.getCurrentUser();
        if (!user || user.role !== 'admin') return;
        errorScanCooldownUntil = 0;
        persistErrorScanCooldown(0);
        renderWorkshopPanel();
        showToast('Cooldown Vérif. erreurs réinitialisé.', 'success');
      });
    }

    document.querySelectorAll('[data-close-modal]').forEach((el) => {
      el.addEventListener('click', closeAllModals);
    });
    [dom.accountModal, dom.adminModal].forEach((modal) => {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeAllModals();
      });
    });

    dom.tabLogin.addEventListener('click', () => setAuthTab('login'));
    dom.tabRegister.addEventListener('click', () => setAuthTab('register'));

    dom.loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = dom.loginForm.querySelector('button[type="submit"]');
      submitBtn.disabled = true;
      dom.loginError.textContent = '';

      const res = await Storage.authenticate(dom.loginUsername.value, dom.loginPassword.value);
      submitBtn.disabled = false;

      if (!res.ok) {
        dom.loginError.textContent = res.error;
        return;
      }

      dom.loginForm.reset();
      refreshAuthUI();
      closeAllModals();
      showToast(`Connecté en tant que ${res.user.username}.`, 'success');
    });

    dom.registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = dom.registerForm.querySelector('button[type="submit"]');
      submitBtn.disabled = true;
      dom.registerError.textContent = '';

      const res = await Storage.createUser(dom.registerUsername.value, dom.registerPassword.value, {
        approved: false
      });
      submitBtn.disabled = false;

      if (!res.ok) {
        dom.registerError.textContent = res.error;
        return;
      }

      dom.registerForm.reset();
      refreshAuthUI();
      closeAllModals();
      showToast('Compte créé. En attente de validation par un admin.', 'warning');
    });

    dom.btnLogout.addEventListener('click', async () => {
      dom.btnLogout.disabled = true;
      await Storage.clearCurrentSession();
      dom.btnLogout.disabled = false;
      refreshAuthUI();
      closeAllModals();
      showToast('Déconnecté.', 'info');
    });

    dom.friendForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const currentUser = Storage.getCurrentUser();
      if (!currentUser || currentUser.role !== 'admin') return;

      const submitBtn = dom.friendForm.querySelector('button[type="submit"]');
      submitBtn.disabled = true;
      dom.friendFeedback.textContent = '';

      const res = await Storage.createUser(dom.friendUsername.value, dom.friendPassword.value, {
        approved: true
      });
      submitBtn.disabled = false;

      if (!res.ok) {
        dom.friendFeedback.className = 'form-feedback form-feedback--error';
        dom.friendFeedback.textContent = res.error;
        return;
      }

      dom.friendForm.reset();
      dom.friendFeedback.className = 'form-feedback form-feedback--success';
      dom.friendFeedback.textContent = `Compte "${res.user.username}" créé et approuvé.`;
      refreshAuthUI();
      await renderAdminPanel();
    });

    for (const btn of dom.resizeButtons) {
      btn.addEventListener('click', async () => {
        const size = Storage.getGridSize();
        const delta = Number(btn.dataset.resizeDelta);
        const target = Math.max(Config.MIN_GRID_SIZE, size.width + delta);
        btn.disabled = true;
        await handleResizeCanvas(target);
        renderAdminSizeInfo();
      });
    }

    dom.resizeForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = dom.resizeForm.querySelector('button[type="submit"]');
      submitBtn.disabled = true;
      await handleResizeCanvas(Number(dom.adminGridSize.value));
      renderAdminSizeInfo();
    });

    dom.btnResetCanvas.addEventListener('click', () => {
      const currentUser = Storage.getCurrentUser();
      if (!currentUser || currentUser.role !== 'admin') return;

      requestConfirm('reset-canvas', dom.btnResetCanvas, 'Confirmer la réinitialisation ?', async () => {
        dom.btnResetCanvas.disabled = true;
        const res = await Storage.resetCanvas();
        dom.btnResetCanvas.disabled = false;

        if (!res.ok) {
          showToast(res.error, 'warning');
          return;
        }

        Canvas.loadFromStorage({});
        dom.btnResetCanvas.textContent = 'Réinitialiser la toile';
        dom.btnResetCanvas.classList.remove('btn--confirming');
        updateHoverTooltip(lastHover.x, lastHover.y);
        showToast('La toile a été réinitialisée.', 'info');
      });
    });

    global.addEventListener('keydown', (e) => {
      if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        if (document.activeElement && typeof document.activeElement.blur === 'function') {
          document.activeElement.blur();
        }
        closeAllModals();
        toggleColorPicker(false);
        toggleLeaderboard(false);
        toggleRadar(false);
        toggleMaskPanel(false);
        toggleWorkshop(false);
        if (activeTimedTool) {
          stopActiveWorkshopTool(true);
        } else if (Canvas.getTool() !== 'draw') {
          Canvas.setTool('draw');
          syncToolButtons();
        }
        focusCanvas();
        return;
      }

      if (isTextInput(e.target)) return;

      if (!dom.accountModal.classList.contains('hidden') || !dom.adminModal.classList.contains('hidden')) {
        return;
      }

      const step = e.shiftKey ? 140 : 60;
      if (e.key === 'ArrowUp') { e.preventDefault(); Canvas.panBy(0, step); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); Canvas.panBy(0, -step); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); Canvas.panBy(step, 0); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); Canvas.panBy(-step, 0); return; }

      const key = (e.key || '').toLowerCase();
      if (key === 'h') { e.preventDefault(); togglePan(); return; }
      if (key === 'i') { e.preventDefault(); togglePipette(); return; }
      if (key === 'p') {
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        e.preventDefault();
        quickPickUnderCursor();
        return;
      }
      if (key === 'e') { e.preventDefault(); toggleEraser(); return; }
      if (key === 'g') { e.preventDefault(); toggleGridUI(); return; }
      if (key === 'r') { e.preventDefault(); Canvas.centerView(true); return; }
      if (key === 'c') { e.preventDefault(); toggleColorPicker(); return; }
      if (key === 'l') { e.preventDefault(); toggleLeaderboard(); return; }
      if (key === 'n') { e.preventDefault(); toggleRadar(); return; }
      if (key === 'a') { e.preventDefault(); toggleWorkshop(); return; }
      if (key === 'k' && Cosmetics) { e.preventDefault(); Cosmetics.open('capsules'); return; }
      if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') {
        e.preventDefault();
        Canvas.zoomBy(1.3);
        return;
      }
      if (e.key === '-' || e.code === 'NumpadSubtract') {
        e.preventDefault();
        Canvas.zoomBy(1 / 1.3);
        return;
      }
      if (key === 'm') {
        e.preventDefault();
        if (e.shiftKey && Mask.getState().active) {
          Mask.setOptions({ visible: !Mask.getState().visible });
        } else {
          toggleMaskPanel();
        }
      }
    });
  }

  async function bootstrap() {
    initLastVisitMemory();
    loadRecentColors();
    cacheDom();
    renderPalette();
    selectColor(selectedColor);

    Canvas.init(dom.canvas, {
      onPlacePixel: handlePlacePixel,
      onContinuousPaint: handleContinuousPaint,
      onBucketFill: handleBucketFill,
      onErasePixel: handleErasePixel,
      onPickColor: handlePickColor,
      onHoverCell: updateHoverTooltip,
      onMoveMask: (nx, ny) => Mask.setOptions({ x: nx, y: ny }),
      onZoomChange: updateZoomReadout
    });
    Canvas.setSelectedColor(selectedColor);

    dom.btnGrid.classList.toggle('keycap--active', Canvas.isGridVisible());
    if (Cosmetics) {
      Cosmetics.init({
        onToast: showToast,
        onModalClose: focusCanvas,
        onEquipEffect: () => {}
      });
    }
    bindEvents();

    await Storage.init({
      onPixelUpdate: (x, y, pixel) => {
        const key = `${x},${y}`;
        const nextColor = pixel ? pixel.color : null;
        const recent = recentLocalActions.get(key);
        const isRecentEcho =
          recent &&
          recent.color === nextColor &&
          Date.now() - recent.time < 4000;
        const remoteEff = remoteEffects.get(key);
        const hasRecentRemoteEffect = remoteEff && Date.now() - remoteEff.time < 2500;
        if (hasRecentRemoteEffect) remoteEffects.delete(key);

        Canvas.setPixel(
          x,
          y,
          pixel ? pixel.color : Config.DEFAULT_COLOR,
          !isRecentEcho && !hasRecentRemoteEffect,
          pixel ? 'place' : 'erase',
          hasRecentRemoteEffect ? remoteEff.effectId : 'effect_classic'
        );
        if (lastHover.x === x && lastHover.y === y) {
          updateHoverTooltip(x, y);
        }
        scheduleMaskProgressUpdate();
        scheduleRadarRefresh();
      },
      onRemotePixelEffect: (payload) => {
        if (!Cosmetics || !Cosmetics.showOtherEffectsEnabled()) return;
        const currentUser = Storage.getCurrentUser();
        if (currentUser && payload.userId === currentUser.id) return;
        const key = `${payload.x},${payload.y}`;
        remoteEffects.set(key, { effectId: payload.effectId, time: Date.now() });
        if (remoteEffects.size > 64) {
          const nowTs = Date.now();
          for (const [k, v] of remoteEffects.entries()) {
            if (nowTs - v.time > 3000) remoteEffects.delete(k);
          }
        }
        Canvas.playEffect(payload.x, payload.y, payload.color, payload.effectId);
      },
      onCanvasReset: () => {
        Canvas.loadFromStorage({});
        updateHoverTooltip(lastHover.x, lastHover.y);
        updateMaskProgress();
        refreshRadarData();
        showToast('La toile a été réinitialisée.', 'info');
      },
      onGridResize: (width, height) => {
        Canvas.setGridSize(width, height, Storage.getCanvas());
        syncMaskBounds(width, height);
        updateMaskProgress();
        refreshRadarData();
        if (!dom.adminModal.classList.contains('hidden')) {
          renderAdminSizeInfo();
        }
        showToast(`Toile redimensionnée en ${width}×${height} !`, 'success');
      },
      onUserChange: () => {
        refreshAuthUI();
        if (!dom.adminModal.classList.contains('hidden')) {
          renderAdminPanel();
        }
      },
      onLeaderboardChange: renderLeaderboard,
      onSharedMasksChange: renderSharedMasksList,
      onOwnStatsChange: renderWorkshopPanel,
      onCosmeticsChange: () => {
        if (Cosmetics) Cosmetics.refresh();
        renderLeaderboard();
        if (lastHover.x !== null && lastHover.y !== null) {
          updateHoverTooltip(lastHover.x, lastHover.y);
        }
      },
      onRealtimeStatus: updateRealtimeStatus,
      onPresenceChange: updatePresenceCount,
      onPixelsReload: () => {
        Canvas.loadFromStorage(Storage.getCanvas());
        updateMaskProgress();
        refreshRadarData();
        updateHoverTooltip(lastHover.x, lastHover.y);
      },
      onPixelError: (msg) => showToast(msg, 'warning')
    });

    const initialSize = Storage.getGridSize();
    syncMaskBounds(initialSize.width, initialSize.height);
    Canvas.setGridSize(initialSize.width, initialSize.height, Storage.getCanvas());
    if (!Canvas.restoreView()) {
      Canvas.centerView(false);
    }
    Mask.init(syncMaskUI);
    updateMaskProgress();
    refreshAuthUI();
    renderLeaderboard();
    refreshRadarData();
    renderWorkshopPanel();
    renderSharedMasksList();
    if (Cosmetics) Cosmetics.refresh();
    maybeSyncLootTokens(true);
    startWorkshopTicker();
    startUpdateChecker();
  }

  function startUpdateChecker() {
    if (!global.location || (global.location.protocol !== 'http:' && global.location.protocol !== 'https:')) {
      return;
    }

    let loadedVersion = null;
    let updateDetected = false;
    let lastCheckAt = 0;
    let pollTimer = null;

    async function checkForUpdate(force = false) {
      if (updateDetected) return;
      const now = Date.now();
      if (!force && now - lastCheckAt < 10000) return;
      lastCheckAt = now;

      try {
        const res = await global.fetch(`./version.json?t=${now}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        const remoteVersion = data && typeof data.version === 'string' ? data.version.trim() : '';
        if (!remoteVersion) return;

        if (!loadedVersion) {
          loadedVersion = remoteVersion;
          return;
        }

        if (remoteVersion !== loadedVersion) {
          updateDetected = true;
          if (pollTimer !== null) {
            global.clearInterval(pollTimer);
            pollTimer = null;
          }
          if (dom.updateBanner) {
            dom.updateBanner.classList.remove('hidden');
          }
        }
      } catch (_) {
        // Ignore les coupures réseau temporaires
      }
    }

    checkForUpdate(true);
    pollTimer = global.setInterval(() => checkForUpdate(false), 60000);

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        checkForUpdate(false);
      }
    });
    global.addEventListener('focus', () => {
      checkForUpdate(false);
    });
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
