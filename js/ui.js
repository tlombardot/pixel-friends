/**
 * Gestion de l'interface utilisateur, du tiroir Masque, des modales Compte & Admin
 * et des raccourcis clavier.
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
  let lastHover = { x: null, y: null };
  const recentLocalActions = new Map();
  let lastActionAt = 0;
  let toastTimer = null;
  let pendingConfirmKey = null;
  let pendingConfirmTimer = null;

  const dom = {};

  function cacheDom() {
    dom.canvas = document.getElementById('pixel-canvas');
    dom.hoverInfo = document.getElementById('hover-info');
    dom.hoverSwatch = document.getElementById('hover-swatch');
    dom.hoverCoords = document.getElementById('hover-coords');
    dom.hudZoom = document.getElementById('hud-zoom');
    dom.hudLive = document.getElementById('hud-live');
    dom.hoverAuthor = document.getElementById('hover-author');
    dom.hoverMaskChip = document.getElementById('hover-mask-chip');
    dom.hoverMaskSwatch = document.getElementById('hover-mask-swatch');
    dom.hoverMaskHex = document.getElementById('hover-mask-hex');

    dom.pendingBanner = document.getElementById('pending-banner');
    dom.btnAdmin = document.getElementById('btn-admin');
    dom.adminBadge = document.getElementById('admin-pending-badge');
    dom.btnAccount = document.getElementById('btn-account');
    dom.accountStatusDot = document.getElementById('account-status-dot');
    dom.accountBtnLabel = document.getElementById('account-btn-label');

    // Dock du bas
    dom.activeColorPreview = document.getElementById('active-color-preview');
    dom.activeColorHex = document.getElementById('active-color-hex');
    dom.palette = document.getElementById('palette');
    dom.btnPipette = document.getElementById('btn-pipette');
    dom.btnEraser = document.getElementById('btn-eraser');
    dom.btnMask = document.getElementById('btn-mask');
    dom.btnGrid = document.getElementById('btn-grid');
    dom.btnCenter = document.getElementById('btn-center');
    dom.btnZoomOut = document.getElementById('btn-zoom-out');
    dom.btnZoomIn = document.getElementById('btn-zoom-in');
    dom.btnDownload = document.getElementById('btn-download');
    dom.toast = document.getElementById('toast');

    // Tiroir Masque
    dom.maskPanel = document.getElementById('mask-panel');
    dom.btnCloseMask = document.getElementById('btn-close-mask');
    dom.maskDropzone = document.getElementById('mask-dropzone');
    dom.maskFileInput = document.getElementById('mask-file-input');
    dom.maskControls = document.getElementById('mask-controls');
    dom.btnMaskVisible = document.getElementById('btn-mask-visible');
    dom.btnMaskModeOverlay = document.getElementById('btn-mask-mode-overlay');
    dom.btnMaskModeDots = document.getElementById('btn-mask-mode-dots');
    dom.maskQuantize = document.getElementById('mask-quantize');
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
    dom.expandButtons = Array.from(document.querySelectorAll('[data-expand-delta]'));
    dom.btnResetCanvas = document.getElementById('btn-reset-canvas');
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
    dom.btnPipette.classList.toggle('keycap--active', tool === 'pipette');
    dom.btnEraser.classList.toggle('keycap--eraser-active', tool === 'eraser');
    dom.btnEraser.setAttribute('aria-pressed', String(tool === 'eraser'));
    dom.btnMaskMove.classList.toggle('hw-btn--active', tool === 'move-mask');
    dom.btnMask.classList.toggle('keycap--active', !dom.maskPanel.classList.contains('hidden'));
  }

  function selectColor(color) {
    selectedColor = color.toUpperCase();
    Canvas.setSelectedColor(selectedColor);

    if (Canvas.getTool() === 'pipette' || Canvas.getTool() === 'move-mask' || Canvas.getTool() === 'eraser') {
      Canvas.setTool('draw');
      syncToolButtons();
    }

    dom.activeColorPreview.style.backgroundColor = selectedColor;
    dom.activeColorHex.textContent = selectedColor;

    const swatches = dom.palette.querySelectorAll('.swatch');
    swatches.forEach((sw) => {
      sw.classList.toggle('swatch--active', sw.dataset.color.toUpperCase() === selectedColor);
    });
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

  function updateRealtimeStatus(isLive) {
    if (!dom.hudLive) return;
    dom.hudLive.textContent = isLive ? 'LIVE' : 'SYNC';
    dom.hudLive.classList.toggle('hud-live--on', Boolean(isLive));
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

  function syncMaskUI(maskState) {
    dom.maskControls.classList.toggle('hidden', !maskState.active);

    if (!maskState.active) {
      if (Canvas.getTool() === 'move-mask') {
        Canvas.setTool('draw');
      }
      syncToolButtons();
      updateHoverTooltip(lastHover.x, lastHover.y);
      Canvas.requestRender();
      return;
    }

    dom.btnMaskVisible.textContent = maskState.visible ? 'Visible' : 'Masqué';
    dom.btnMaskVisible.classList.toggle('hw-btn--active', maskState.visible);
    dom.btnMaskVisible.setAttribute('aria-pressed', String(maskState.visible));

    dom.btnMaskModeOverlay.classList.toggle('seg-btn--active', maskState.mode === 'overlay');
    dom.btnMaskModeDots.classList.toggle('seg-btn--active', maskState.mode === 'dots');
    dom.maskQuantize.checked = maskState.quantize;

    const pct = Math.round(maskState.opacity * 100);
    dom.maskOpacity.value = String(pct);
    dom.maskOpacityVal.textContent = `${pct}%`;

    if (document.activeElement !== dom.maskX) dom.maskX.value = String(maskState.x);
    if (document.activeElement !== dom.maskY) dom.maskY.value = String(maskState.y);
    if (document.activeElement !== dom.maskWidth) dom.maskWidth.value = String(maskState.width);

    syncToolButtons();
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
    const max = Config.MAX_GRID_SIZE;
    const atMax = size.width >= max;

    dom.adminCanvasSizeInfo.textContent = `Actuelle : ${size.width} × ${size.height} (${totalPixels} px) · Max : ${max} × ${max}`;
    dom.adminGridSize.min = String(Math.min(max, size.width + 1));
    dom.adminGridSize.max = String(max);
    dom.adminGridSize.disabled = atMax;
    const resizeSubmit = dom.resizeForm.querySelector('button[type="submit"]');
    if (resizeSubmit) resizeSubmit.disabled = atMax;

    for (const btn of dom.expandButtons) {
      const delta = Number(btn.dataset.expandDelta);
      const next = Math.min(max, size.width + delta);
      btn.textContent = `+${delta} (${next}×${next})`;
      btn.disabled = atMax || next <= size.width;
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

  async function handleExpandCanvas(targetSize) {
    const currentUser = Storage.getCurrentUser();
    if (!currentUser || currentUser.role !== 'admin') return;

    dom.resizeFeedback.textContent = '';
    const res = await Storage.expandGridSize(targetSize);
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
    dom.resizeFeedback.textContent = `Toile agrandie en ${res.size.width} × ${res.size.height}.`;
    showToast(`Toile agrandie en ${res.size.width}×${res.size.height} !`, 'success');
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

    if (lastHover.x === x && lastHover.y === y) {
      updateHoverTooltip(x, y);
    }
    return true;
  }

  function handlePickColor(_x, _y, color) {
    selectColor(color);
    showToast(`Couleur copiée : ${color}`, 'info');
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

  function toggleMaskPanel() {
    dom.maskPanel.classList.toggle('hidden');
    if (dom.maskPanel.classList.contains('hidden') && Canvas.getTool() === 'move-mask') {
      Canvas.setTool('draw');
    }
    syncToolButtons();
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
        showToast('Masque chargé sur la toile.', 'success');
      })
      .catch((err) => {
        showToast(err.message || 'Erreur lors du chargement du masque.', 'warning');
      });
  }

  function bindMaskEvents() {
    dom.btnMask.addEventListener('click', toggleMaskPanel);
    dom.btnCloseMask.addEventListener('click', () => {
      dom.maskPanel.classList.add('hidden');
      if (Canvas.getTool() === 'move-mask') Canvas.setTool('draw');
      syncToolButtons();
    });

    dom.maskFileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      handleMaskFile(file);
      dom.maskFileInput.value = '';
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

    dom.maskQuantize.addEventListener('change', () => {
      Mask.setOptions({ quantize: dom.maskQuantize.checked });
    });

    dom.maskOpacity.addEventListener('input', () => {
      Mask.setOptions({ opacity: Number(dom.maskOpacity.value) / 100 });
    });

    dom.maskX.addEventListener('change', () => Mask.setOptions({ x: Number(dom.maskX.value) }));
    dom.maskY.addEventListener('change', () => Mask.setOptions({ y: Number(dom.maskY.value) }));
    dom.maskWidth.addEventListener('change', () => Mask.setOptions({ width: Number(dom.maskWidth.value) }));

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

  function bindEvents() {
    dom.btnPipette.addEventListener('click', togglePipette);
    dom.btnEraser.addEventListener('click', toggleEraser);
    dom.btnGrid.addEventListener('click', toggleGridUI);
    dom.btnCenter.addEventListener('click', () => {
      Canvas.centerView();
      showToast('Vue recentrée.', 'info');
    });
    dom.btnZoomIn.addEventListener('click', () => Canvas.zoomBy(1.3));
    dom.btnZoomOut.addEventListener('click', () => Canvas.zoomBy(1 / 1.3));
    dom.btnDownload.addEventListener('click', downloadPNG);

    bindMaskEvents();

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

    for (const btn of dom.expandButtons) {
      btn.addEventListener('click', async () => {
        const size = Storage.getGridSize();
        const delta = Number(btn.dataset.expandDelta);
        const target = Math.min(Config.MAX_GRID_SIZE, size.width + delta);
        btn.disabled = true;
        await handleExpandCanvas(target);
        renderAdminSizeInfo();
      });
    }

    dom.resizeForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = dom.resizeForm.querySelector('button[type="submit"]');
      submitBtn.disabled = true;
      await handleExpandCanvas(Number(dom.adminGridSize.value));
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
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        closeAllModals();
        if (Canvas.getTool() !== 'draw') {
          Canvas.setTool('draw');
          syncToolButtons();
        }
        return;
      }

      if (!dom.accountModal.classList.contains('hidden') || !dom.adminModal.classList.contains('hidden')) {
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'i') togglePipette();
      if (key === 'e') toggleEraser();
      if (key === 'g') toggleGridUI();
      if (key === 'r') Canvas.centerView();
      if (e.key === '+' || e.key === '=') Canvas.zoomBy(1.3);
      if (e.key === '-') Canvas.zoomBy(1 / 1.3);
      if (key === 'm') {
        if (e.shiftKey && Mask.getState().active) {
          Mask.setOptions({ visible: !Mask.getState().visible });
        } else {
          toggleMaskPanel();
        }
      }
    });
  }

  async function bootstrap() {
    cacheDom();
    renderPalette();
    selectColor(selectedColor);

    Mask.init(syncMaskUI);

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
      },
      onCanvasReset: () => {
        Canvas.loadFromStorage({});
        updateHoverTooltip(lastHover.x, lastHover.y);
        showToast('La toile a été réinitialisée.', 'info');
      },
      onGridResize: (width, height) => {
        Canvas.setGridSize(width, height, Storage.getCanvas());
        syncMaskBounds(width, height);
        if (!dom.adminModal.classList.contains('hidden')) {
          renderAdminSizeInfo();
        }
        showToast(`Toile agrandie en ${width}×${height} !`, 'success');
      },
      onUserChange: () => {
        refreshAuthUI();
        if (!dom.adminModal.classList.contains('hidden')) {
          renderAdminPanel();
        }
      },
      onRealtimeStatus: updateRealtimeStatus,
      onPixelError: (msg) => showToast(msg, 'warning')
    });

    const initialSize = Storage.getGridSize();
    syncMaskBounds(initialSize.width, initialSize.height);
    Canvas.setGridSize(initialSize.width, initialSize.height, Storage.getCanvas());
    Canvas.centerView();
    refreshAuthUI();
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
