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

  let selectedColor = Config.PALETTE[6]; // Orange-rouge vif par défaut
  let hsvState = { h: 16, s: 1, v: 1 };
  let recentColors = [];
  let isDraggingWheel = false;
  let lastHover = { x: null, y: null };
  const recentLocalActions = new Map();
  let lastActionAt = 0;
  let toastTimer = null;
  let maskProgressTimer = null;
  let pendingConfirmKey = null;
  let pendingConfirmTimer = null;
  let realtimeStatus = 'connecting';
  let onlineCount = 0;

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

    // Tiroir Masque
    dom.maskPanel = document.getElementById('mask-panel');
    dom.btnCloseMask = document.getElementById('btn-close-mask');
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
  }

  function applyColorSelection(color, updateHsvFromHex = true) {
    selectedColor = color.toUpperCase();
    Canvas.setSelectedColor(selectedColor);

    if (
      Canvas.getTool() === 'pipette' ||
      Canvas.getTool() === 'move-mask' ||
      Canvas.getTool() === 'eraser' ||
      Canvas.getTool() === 'pan'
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

  function updateHoverTooltip(x, y) {
    lastHover = { x, y };
    if (x === null || y === null) {
      dom.hoverCoords.textContent = '(—, —)';
      dom.hoverAuthor.textContent = 'Survolez la toile';
      dom.hoverSwatch.style.backgroundColor = 'var(--well)';
      dom.hoverMaskChip.classList.add('hidden');
      return;
    }

    const pixel = Storage.getPixel(x, y);
    const color = pixel ? pixel.color : Config.DEFAULT_COLOR;
    dom.hoverSwatch.style.backgroundColor = color;
    dom.hoverCoords.textContent = `(${x}, ${y})`;
    dom.hoverAuthor.textContent = pixel && pixel.author ? `Par ${pixel.author}` : 'Pixel vierge';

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
  }

  function scheduleMaskProgressUpdate() {
    if (maskProgressTimer !== null) return;
    maskProgressTimer = global.setTimeout(() => {
      maskProgressTimer = null;
      updateMaskProgress();
    }, 250);
  }

  function syncMaskUI(maskState) {
    dom.maskControls.classList.toggle('hidden', !maskState.active);

    if (!maskState.active) {
      if (Canvas.getTool() === 'move-mask') {
        Canvas.setTool('draw');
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
    dom.accountModal.classList.add('hidden');
    dom.adminModal.classList.add('hidden');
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

  function recordLocalAction(key, colorOrNull) {
    const now = Date.now();
    recentLocalActions.set(key, { color: colorOrNull, time: now });
    if (recentLocalActions.size > 64) {
      for (const [k, entry] of recentLocalActions.entries()) {
        if (now - entry.time > 4000) recentLocalActions.delete(k);
      }
    }
  }

  function handlePlacePixel(x, y) {
    const user = Storage.getCurrentUser();
    const existingPixel = Storage.getPixel(x, y);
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

    recordLocalAction(`${x},${y}`, selectedColor);

    Storage.savePixel(x, y, selectedColor, user.username);
    Canvas.setPixel(x, y, selectedColor, true, 'place');
    updateMaskProgress();

    if (lastHover.x === x && lastHover.y === y) {
      updateHoverTooltip(x, y);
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

    Storage.erasePixel(x, y);
    Canvas.setPixel(x, y, Config.DEFAULT_COLOR, true, 'erase');
    updateMaskProgress();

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
      dom.leaderboardList.appendChild(row);
    });
  }

  function toggleLeaderboard(forceOpen) {
    const willOpen =
      typeof forceOpen === 'boolean'
        ? forceOpen
        : dom.leaderboardPanel.classList.contains('hidden');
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
      renderAdminPanel();
      openModal(dom.adminModal);
    });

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
        toggleMaskPanel(false);
        if (Canvas.getTool() !== 'draw') {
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
      if (key === 'p') { e.preventDefault(); quickPickUnderCursor(); return; }
      if (key === 'e') { e.preventDefault(); toggleEraser(); return; }
      if (key === 'g') { e.preventDefault(); toggleGridUI(); return; }
      if (key === 'r') { e.preventDefault(); Canvas.centerView(true); return; }
      if (key === 'c') { e.preventDefault(); toggleColorPicker(); return; }
      if (key === 'l') { e.preventDefault(); toggleLeaderboard(); return; }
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
    loadRecentColors();
    cacheDom();
    renderPalette();
    selectColor(selectedColor);

    Canvas.init(dom.canvas, {
      onPlacePixel: handlePlacePixel,
      onErasePixel: handleErasePixel,
      onPickColor: handlePickColor,
      onHoverCell: updateHoverTooltip,
      onMoveMask: (nx, ny) => Mask.setOptions({ x: nx, y: ny }),
      onZoomChange: updateZoomReadout
    });
    Canvas.setSelectedColor(selectedColor);

    dom.btnGrid.classList.toggle('keycap--active', Canvas.isGridVisible());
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

        Canvas.setPixel(
          x,
          y,
          pixel ? pixel.color : Config.DEFAULT_COLOR,
          !isRecentEcho,
          pixel ? 'place' : 'erase'
        );
        if (lastHover.x === x && lastHover.y === y) {
          updateHoverTooltip(x, y);
        }
        scheduleMaskProgressUpdate();
      },
      onCanvasReset: () => {
        Canvas.loadFromStorage({});
        updateHoverTooltip(lastHover.x, lastHover.y);
        updateMaskProgress();
        showToast('La toile a été réinitialisée.', 'info');
      },
      onGridResize: (width, height) => {
        Canvas.setGridSize(width, height, Storage.getCanvas());
        syncMaskBounds(width, height);
        updateMaskProgress();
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
      onRealtimeStatus: updateRealtimeStatus,
      onPresenceChange: updatePresenceCount,
      onPixelsReload: () => {
        Canvas.loadFromStorage(Storage.getCanvas());
        updateMaskProgress();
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
