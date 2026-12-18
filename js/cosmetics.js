/**
 * Interface des cosmétiques collectionnables : Distributeur à capsules,
 * Établi de fusion (Forge & Recettes secrètes), Collection, Éditeur & Carte d'Atelier.
 */
(function (global) {
  'use strict';

  const PixelWar = (global.PixelWar = global.PixelWar || {});
  const Config = PixelWar.Config;
  const Storage = PixelWar.Storage;
  const Catalog = PixelWar.CosmeticsCatalog;

  const dom = {};
  let notifyToast = () => {};
  let onModalCloseCallback = () => {};
  let onEquipEffectCallback = () => {};

  let activeTab = 'capsules';
  let forgeMode = 'forge'; // 'forge' | 'recipe'
  let forgeSlots = [];
  let collectionFilter = 'all';
  let selectedCollectionId = null;
  let isOpeningCapsule = false;
  let rouletteTimer = null;
  let pendingCapsuleResult = null;

  // Boucle d'aperçu animé de l'effet équipé (active uniquement sur l'onglet Ma Carte)
  let previewRafId = null;
  let previewStartMs = 0;

  // État brouillon de l'éditeur "Ma Carte"
  let draftEffect = 'effect_classic';
  let draftBadges = [];
  let draftFrame = 'frame_default';
  let draftShelf = [null, null, null, null, null, null];
  let selectedShelfSlot = 0;
  let draftDirty = false;

  function cacheDom() {
    dom.btnCosmetics = document.getElementById('btn-cosmetics');
    dom.tokenBadge = document.getElementById('cosmetics-token-badge');
    dom.cosmeticsModal = document.getElementById('cosmetics-modal');
    dom.modalTokens = document.getElementById('cosmetics-modal-tokens');

    dom.tabs = {
      capsules: document.getElementById('tab-cos-capsules'),
      forge: document.getElementById('tab-cos-forge'),
      collection: document.getElementById('tab-cos-collection'),
      card: document.getElementById('tab-cos-card')
    };
    dom.views = {
      capsules: document.getElementById('view-cos-capsules'),
      forge: document.getElementById('view-cos-forge'),
      collection: document.getElementById('view-cos-collection'),
      card: document.getElementById('view-cos-card')
    };

    // Capsules
    dom.capsuleVisual = document.getElementById('capsule-visual');
    dom.capsuleMilestoneFill = document.getElementById('capsule-milestone-fill');
    dom.capsuleMilestoneText = document.getElementById('capsule-milestone-text');
    dom.btnOpenCapsule = document.getElementById('btn-open-capsule');
    dom.capsuleRoulette = document.getElementById('capsule-roulette');
    dom.capsuleRouletteTrack = document.getElementById('capsule-roulette-track');
    dom.btnSkipRoulette = document.getElementById('btn-skip-roulette');
    dom.capsuleReveal = document.getElementById('capsule-reveal');

    // Établi de fusion
    dom.tabForgeRarity = document.getElementById('tab-forge-rarity');
    dom.tabForgeRecipes = document.getElementById('tab-forge-recipes');
    dom.forgeSlots = document.getElementById('forge-slots');
    dom.forgeHint = document.getElementById('forge-hint');
    dom.btnRunFusion = document.getElementById('btn-run-fusion');
    dom.btnClearForge = document.getElementById('btn-clear-forge');
    dom.forgeResult = document.getElementById('forge-result');
    dom.forgeInventory = document.getElementById('forge-inventory');
    dom.forgeRecipeBookWrap = document.getElementById('forge-recipe-book-wrap');
    dom.forgeRecipeBook = document.getElementById('forge-recipe-book');

    // Collection
    dom.collectionProgressText = document.getElementById('collection-progress-text');
    dom.collectionProgressFill = document.getElementById('collection-progress-fill');
    dom.collectionFilters = Array.from(document.querySelectorAll('[data-cos-cat]'));
    dom.collectionGrid = document.getElementById('collection-grid');
    dom.collectionDetail = document.getElementById('collection-detail');

    // Éditeur Ma Carte
    dom.ownCardPreview = document.getElementById('own-card-preview');
    dom.cardShelfSlots = document.getElementById('card-shelf-slots');
    dom.cardShelfPicker = document.getElementById('card-shelf-picker');
    dom.cardBadgesPicker = document.getElementById('card-badges-picker');
    dom.cardFramePicker = document.getElementById('card-frame-picker');
    dom.cardEffectPicker = document.getElementById('card-effect-picker');
    dom.btnReplayEffect = document.getElementById('btn-replay-effect');
    dom.effectPreviewCanvas = document.getElementById('effect-preview-canvas');
    dom.toggleOtherEffects = document.getElementById('toggle-other-effects');
    dom.btnSaveCard = document.getElementById('btn-save-card');

    // Modale Carte publique d'un joueur
    dom.profileCardModal = document.getElementById('profile-card-modal');
    dom.profileCardContent = document.getElementById('profile-card-content');
  }

  function showOtherEffectsEnabled() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(Config.STORAGE_KEYS.SHOW_OTHER_EFFECTS);
      return raw === null ? true : raw === '1';
    } catch (_) {
      return true;
    }
  }

  function setShowOtherEffects(enabled) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(Config.STORAGE_KEYS.SHOW_OTHER_EFFECTS, enabled ? '1' : '0');
      }
    } catch (_) {
      // Ignore les restrictions éventuelles de stockage local
    }
  }

  function countInventoryUniqueOwned(inv) {
    if (!inv || typeof inv !== 'object') return 0;
    const collectibles = Catalog.getCollectibleItems();
    let owned = 0;
    for (const item of collectibles) {
      if ((inv[item.id] || 0) > 0) owned++;
    }
    return owned;
  }

  function syncDraftFromOwn() {
    const own = Storage.getOwnCosmetics();
    if (!own) {
      draftEffect = 'effect_classic';
      draftBadges = [];
      draftFrame = 'frame_default';
      draftShelf = [null, null, null, null, null, null];
      return;
    }
    draftEffect = own.equipped_effect || 'effect_classic';
    draftBadges = Array.isArray(own.equipped_badges) ? own.equipped_badges.slice(0, 3) : [];
    draftFrame = own.profile_frame || 'frame_default';
    draftShelf = Array.isArray(own.shelf_layout) ? own.shelf_layout.slice(0, 6) : [null, null, null, null, null, null];
    while (draftShelf.length < 6) draftShelf.push(null);
    draftDirty = false;
  }

  function updateHeaderBadge() {
    if (!dom.tokenBadge || !dom.modalTokens) return;
    const user = Storage.getCurrentUser();
    const own = Storage.getOwnCosmetics();
    const tokens = user && user.approved && own ? Number(own.tokens || 0) : 0;

    dom.tokenBadge.textContent = String(tokens);
    dom.tokenBadge.classList.toggle('hidden', tokens === 0);
    dom.modalTokens.textContent = `${tokens} jeton${tokens > 1 ? 's' : ''}`;
  }

  function stopEffectPreview() {
    if (previewRafId !== null) {
      global.cancelAnimationFrame(previewRafId);
      previewRafId = null;
    }
  }

  function triggerEffectPreview() {
    previewStartMs = global.performance.now();
    if (previewRafId !== null) return;

    const tick = (now) => {
      if (
        !dom.cosmeticsModal ||
        dom.cosmeticsModal.classList.contains('hidden') ||
        activeTab !== 'card' ||
        !dom.effectPreviewCanvas
      ) {
        previewRafId = null;
        return;
      }

      const canvas = dom.effectPreviewCanvas;
      const pctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const cell = 14;
      const elapsed = (now - previewStartMs) % 1350;
      const duration = (PixelWar.Canvas && PixelWar.Canvas.getEffectDuration)
        ? PixelWar.Canvas.getEffectDuration(draftEffect)
        : 520;

      // Fond damier sombre type toile
      pctx.clearRect(0, 0, w, h);
      pctx.fillStyle = '#181620';
      pctx.fillRect(0, 0, w, h);
      pctx.fillStyle = '#1e1b28';
      for (let gy = 0; gy < h; gy += 12) {
        for (let gx = (gy / 12) % 2 === 0 ? 0 : 12; gx < w; gx += 24) {
          pctx.fillRect(gx, gy, 12, 12);
        }
      }

      const drawFn = PixelWar.Canvas && PixelWar.Canvas.drawEffectPreview;
      if (elapsed < duration && typeof drawFn === 'function') {
        drawFn(pctx, cx, cy, cell, '#ff5a36', draftEffect, elapsed / duration, 77);
      } else {
        pctx.fillStyle = '#ff5a36';
        pctx.fillRect(Math.round(cx - cell / 2), Math.round(cy - cell / 2), cell, cell);
        pctx.strokeStyle = '#0a090d';
        pctx.lineWidth = 2;
        pctx.strokeRect(Math.round(cx - cell / 2), Math.round(cy - cell / 2), cell, cell);
      }

      previewRafId = global.requestAnimationFrame(tick);
    };

    previewRafId = global.requestAnimationFrame(tick);
  }

  function setTab(tab) {
    activeTab = tab;
    for (const [key, btn] of Object.entries(dom.tabs)) {
      if (!btn) continue;
      const active = key === tab;
      btn.classList.toggle('tab-btn--active', active);
      btn.setAttribute('aria-selected', String(active));
    }
    for (const [key, view] of Object.entries(dom.views)) {
      if (!view) continue;
      view.classList.toggle('hidden', key !== tab);
    }

    if (tab !== 'card') {
      stopEffectPreview();
    }
    if (tab !== 'capsules' && pendingCapsuleResult) {
      finishRoulette(true);
    }

    if (tab === 'capsules') renderCapsulesView();
    else if (tab === 'forge') renderForgeView();
    else if (tab === 'collection') renderCollectionView();
    else if (tab === 'card') {
      if (!draftDirty) syncDraftFromOwn();
      renderCardEditorView();
      triggerEffectPreview();
    }
  }

  function open(initialTab = 'capsules') {
    const user = Storage.getCurrentUser();
    if (user && user.approved) {
      Storage.syncLootTokens(false);
    }
    syncDraftFromOwn();
    dom.profileCardModal.classList.add('hidden');
    dom.cosmeticsModal.classList.remove('hidden');
    setTab(initialTab);
    updateHeaderBadge();
  }

  function closeAll() {
    if (pendingCapsuleResult) {
      finishRoulette(true);
    }
    stopEffectPreview();
    if (dom.cosmeticsModal) dom.cosmeticsModal.classList.add('hidden');
    if (dom.profileCardModal) dom.profileCardModal.classList.add('hidden');
  }

  // --- ONGLET CAPSULES ---
  function renderCapsulesView() {
    if (!dom.btnOpenCapsule) return;
    const user = Storage.getCurrentUser();
    const stats = Storage.getCurrentUserStats();
    const own = Storage.getOwnCosmetics();
    const step = Config.COSMETICS.TOKEN_MILESTONE_PIXELS;

    if (!user || !user.approved || !own) {
      dom.capsuleMilestoneFill.style.width = '0%';
      dom.capsuleMilestoneText.textContent = 'Connecte-toi avec un compte validé pour gagner des jetons.';
      dom.btnOpenCapsule.disabled = true;
      dom.btnOpenCapsule.textContent = 'Compte validé requis';
      return;
    }

    const tokens = Number(own.tokens || 0);
    const inMilestone = Number(stats.pixelsPlaced || 0) % step;
    const pct = Math.min(100, Math.floor((inMilestone / step) * 100));
    dom.capsuleMilestoneFill.style.width = `${pct}%`;
    dom.capsuleMilestoneText.textContent =
      `Prochain jeton : ${inMilestone.toLocaleString('fr-FR')} / ${step.toLocaleString('fr-FR')} px (+ drops bonus en posant)`;

    dom.btnOpenCapsule.disabled = isOpeningCapsule || tokens < 1;
    dom.btnOpenCapsule.textContent =
      isOpeningCapsule
        ? 'Tirage…'
        : tokens > 0
          ? `Tirer une capsule (${tokens})`
          : 'Aucun jeton';
  }

  function renderItemResultCard(container, { itemId, isNew, count, mutated, recipeName }) {
    const item = Catalog.getItem(itemId);
    if (!item) return;
    const rarity = Catalog.getRarityMeta(item.rarity);
    const catLabel = Catalog.CATEGORIES[item.category] ? Catalog.CATEGORIES[item.category].label : '';

    container.className = `reveal-card reveal-card--${item.rarity}`;
    container.innerHTML = '';

    const spriteWrap = document.createElement('div');
    spriteWrap.className = 'reveal-card__sprite';
    spriteWrap.appendChild(Catalog.createItemSVG(item.id, 48, false));

    const body = document.createElement('div');
    body.className = 'reveal-card__body';

    const badgesRow = document.createElement('div');
    badgesRow.className = 'reveal-card__tags';

    const rarTag = document.createElement('span');
    rarTag.className = `rarity-tag rarity-tag--${item.rarity}`;
    rarTag.textContent = rarity.label;
    badgesRow.appendChild(rarTag);

    if (catLabel) {
      const catTag = document.createElement('span');
      catTag.className = 'muted-text';
      catTag.textContent = catLabel;
      badgesRow.appendChild(catTag);
    }

    if (mutated) {
      const mutTag = document.createElement('span');
      mutTag.className = 'new-tag';
      mutTag.textContent = 'MUTATION';
      badgesRow.appendChild(mutTag);
    } else if (isNew) {
      const newTag = document.createElement('span');
      newTag.className = 'new-tag';
      newTag.textContent = 'NOUVEAU';
      badgesRow.appendChild(newTag);
    } else if (count) {
      const cntTag = document.createElement('span');
      cntTag.className = 'mono-val';
      cntTag.textContent = `×${count}`;
      badgesRow.appendChild(cntTag);
    }

    const title = document.createElement('strong');
    title.className = 'reveal-card__title';
    title.textContent = recipeName ? `${item.name} · ${recipeName}` : item.name;

    const desc = document.createElement('p');
    desc.className = 'reveal-card__desc';
    desc.textContent = item.desc;

    body.append(badgesRow, title, desc);

    if (item.category === 'effect' || item.category === 'frame') {
      const quickBtn = document.createElement('button');
      quickBtn.type = 'button';
      quickBtn.className = 'hw-btn hw-btn--sm';
      quickBtn.textContent = 'Équiper';
      quickBtn.addEventListener('click', async () => {
        quickBtn.disabled = true;
        if (!draftDirty) syncDraftFromOwn();
        if (item.category === 'effect') draftEffect = item.id;
        if (item.category === 'frame') draftFrame = item.id;
        const res = await Storage.saveAtelierProfile({
          equippedEffect: draftEffect,
          equippedBadges: draftBadges,
          profileFrame: draftFrame,
          shelfLayout: draftShelf
        });
        if (!res.ok) {
          notifyToast(res.error, 'warning');
          quickBtn.disabled = false;
          return;
        }
        onEquipEffectCallback(draftEffect);
        quickBtn.textContent = 'Équipé';
        notifyToast(`${item.name} équipé.`, 'success');
      });
      body.appendChild(quickBtn);
    }

    container.append(spriteWrap, body);
    container.classList.remove('hidden');
  }

  function pickWeightedGachaDecoy(pool, forcedRarity = null) {
    let rarity = forcedRarity;
    if (!rarity) {
      const r = Math.random();
      rarity = r < 0.03 ? 'legendary' : r < 0.14 ? 'epic' : r < 0.42 ? 'rare' : 'common';
    }
    const tier = pool.filter((it) => it.rarity === rarity);
    const source = tier.length > 0 ? tier : pool;
    return source[Math.floor(Math.random() * source.length)];
  }

  function finishRoulette(skipped = false) {
    if (rouletteTimer !== null) {
      global.clearTimeout(rouletteTimer);
      rouletteTimer = null;
    }

    const pending = pendingCapsuleResult;
    pendingCapsuleResult = null;
    isOpeningCapsule = false;

    if (dom.capsuleVisual) {
      dom.capsuleVisual.classList.remove('capsule-visual--shaking');
    }
    if (dom.btnSkipRoulette) {
      dom.btnSkipRoulette.classList.add('hidden');
    }

    if (!pending) {
      renderCapsulesView();
      return;
    }

    if (dom.capsuleRouletteTrack) {
      if (skipped) {
        dom.capsuleRouletteTrack.style.transition = 'none';
        dom.capsuleRouletteTrack.style.transform = `translate3d(${pending.targetX}px, 0, 0)`;
      }
      const winTile = dom.capsuleRouletteTrack.children[pending.winIndex];
      if (winTile) {
        winTile.classList.add('roulette-tile--winner');
      }
    }

    renderCapsulesView();
    updateHeaderBadge();
    renderItemResultCard(dom.capsuleReveal, {
      itemId: pending.res.item_id,
      isNew: pending.res.is_new,
      count: pending.res.count
    });
  }

  async function handleOpenCapsule() {
    if (isOpeningCapsule) return;
    isOpeningCapsule = true;
    if (rouletteTimer !== null) {
      global.clearTimeout(rouletteTimer);
      rouletteTimer = null;
    }
    pendingCapsuleResult = null;

    dom.capsuleReveal.classList.add('hidden');
    if (dom.capsuleRoulette) dom.capsuleRoulette.classList.add('hidden');
    dom.capsuleVisual.classList.add('capsule-visual--shaking');
    renderCapsulesView();

    const res = await Storage.openCapsule();
    if (!res.ok) {
      dom.capsuleVisual.classList.remove('capsule-visual--shaking');
      isOpeningCapsule = false;
      renderCapsulesView();
      notifyToast(res.error, 'warning');
      return;
    }

    if (!dom.capsuleRoulette || !dom.capsuleRouletteTrack) {
      dom.capsuleVisual.classList.remove('capsule-visual--shaking');
      isOpeningCapsule = false;
      renderCapsulesView();
      updateHeaderBadge();
      renderItemResultCard(dom.capsuleReveal, {
        itemId: res.item_id,
        isNew: res.is_new,
        count: res.count
      });
      return;
    }

    // Construit la bande de 36 cases avec le vrai lot serveur en position 29
    const TOTAL_SLOTS = 36;
    const WIN_INDEX = 29;
    const TILE_W = 70;
    const TILE_GAP = 6;
    const STEP = TILE_W + TILE_GAP;
    const pool = Catalog.getCollectibleItems().filter((it) => it.gachaEligible);

    dom.capsuleRouletteTrack.innerHTML = '';
    for (let i = 0; i < TOTAL_SLOTS; i++) {
      let item;
      if (i === WIN_INDEX) {
        item = Catalog.getItem(res.item_id);
      } else if (i === WIN_INDEX - 1 || i === WIN_INDEX + 1) {
        // Ajoute un peu de suspense juste à côté de la case gagnante
        const teaserRarity = Math.random() < 0.35 ? 'legendary' : 'epic';
        item = pickWeightedGachaDecoy(pool, teaserRarity);
      } else {
        item = pickWeightedGachaDecoy(pool);
      }
      if (!item) continue;

      const tile = document.createElement('div');
      tile.className = `roulette-tile roulette-tile--${item.rarity}`;
      tile.appendChild(Catalog.createItemSVG(item.id, 48, false));
      const lbl = document.createElement('span');
      lbl.className = 'roulette-tile__name';
      lbl.textContent = item.name;
      tile.appendChild(lbl);
      dom.capsuleRouletteTrack.appendChild(tile);
    }

    dom.capsuleRoulette.classList.remove('hidden');
    if (dom.btnSkipRoulette) {
      dom.btnSkipRoulette.classList.remove('hidden');
    }

    const viewportWidth =
      (dom.capsuleRouletteTrack.parentElement && dom.capsuleRouletteTrack.parentElement.clientWidth) || 520;
    const winCenter = WIN_INDEX * STEP + TILE_W / 2;
    const jitter = Math.round((Math.random() - 0.5) * 24);
    const targetX = Math.round(viewportWidth / 2 - winCenter + jitter);

    pendingCapsuleResult = {
      res,
      winIndex: WIN_INDEX,
      targetX
    };

    dom.capsuleRouletteTrack.style.transition = 'none';
    dom.capsuleRouletteTrack.style.transform = 'translate3d(0, 0, 0)';
    void dom.capsuleRouletteTrack.offsetWidth;

    dom.capsuleRouletteTrack.style.transition = 'transform 3200ms cubic-bezier(0.08, 0.85, 0.12, 1)';
    dom.capsuleRouletteTrack.style.transform = `translate3d(${targetX}px, 0, 0)`;

    rouletteTimer = global.setTimeout(() => finishRoulette(false), 3280);
  }

  // --- ONGLET ÉTABLI DE FUSION ---
  function getAvailableForgeCounts(inv) {
    const counts = { ...inv };
    for (const id of forgeSlots) {
      if (counts[id]) counts[id] -= 1;
    }
    return counts;
  }

  function renderForgeView() {
    if (!dom.forgeSlots || !dom.forgeInventory) return;
    const isForge = forgeMode === 'forge';
    const maxSlots = isForge ? 3 : 2;
    if (forgeSlots.length > maxSlots) {
      forgeSlots = forgeSlots.slice(0, maxSlots);
    }

    dom.tabForgeRarity.classList.toggle('seg-btn--active', isForge);
    dom.tabForgeRecipes.classList.toggle('seg-btn--active', !isForge);
    dom.forgeRecipeBookWrap.classList.toggle('hidden', isForge);

    // Hint
    if (isForge) {
      if (forgeSlots.length > 0) {
        const first = Catalog.getItem(forgeSlots[0]);
        const nextLabel = first && first.rarity === 'common'
          ? '1 Rare garanti (10% Légendaire)'
          : first && first.rarity === 'rare'
            ? '1 Épique garanti (10% Légendaire)'
            : '1 Légendaire garanti';
        dom.forgeHint.textContent = `Forge : 3 ${Catalog.getRarityMeta(first.rarity).label}s → ${nextLabel}`;
      } else {
        dom.forgeHint.textContent = 'Combine 3 objets de même rareté pour obtenir le palier au-dessus (10% mutation Légendaire).';
      }
    } else {
      dom.forgeHint.textContent = 'Teste 2 objets précis pour découvrir une création secrète. En cas d\'échec, rien n\'est perdu.';
    }

    // Slots avec séparateurs '+'
    dom.forgeSlots.innerHTML = '';
    for (let i = 0; i < maxSlots; i++) {
      if (i > 0) {
        const sep = document.createElement('span');
        sep.className = 'forge-op';
        sep.textContent = '+';
        sep.setAttribute('aria-hidden', 'true');
        dom.forgeSlots.appendChild(sep);
      }
      const slotBtn = document.createElement('button');
      slotBtn.type = 'button';
      slotBtn.className = 'forge-slot';
      const itemId = forgeSlots[i];
      if (itemId) {
        const item = Catalog.getItem(itemId);
        slotBtn.classList.add('forge-slot--filled', `rarity-bar--${item.rarity}`);
        slotBtn.title = `${item.name} — cliquer pour retirer`;
        slotBtn.appendChild(Catalog.createItemSVG(itemId, 32, false));
        slotBtn.addEventListener('click', () => {
          forgeSlots.splice(i, 1);
          renderForgeView();
        });
      } else {
        const plus = document.createElement('span');
        plus.className = 'muted-text';
        plus.textContent = '+';
        slotBtn.appendChild(plus);
      }
      dom.forgeSlots.appendChild(slotBtn);
    }

    dom.btnRunFusion.disabled = forgeSlots.length !== maxSlots;
    dom.btnRunFusion.textContent = isForge ? 'Forger (3 → 1)' : 'Tester la recette';
    dom.btnClearForge.disabled = forgeSlots.length === 0;

    // Inventaire trié par rareté
    const own = Storage.getOwnCosmetics();
    const inv = own ? own.inventory : {};
    const available = getAvailableForgeCounts(inv);
    const lockedRarity = isForge && forgeSlots.length > 0 ? Catalog.getItem(forgeSlots[0]).rarity : null;

    dom.forgeInventory.innerHTML = '';
    const ownedItems = Catalog.getCollectibleItems()
      .filter((it) => (inv[it.id] || 0) > 0)
      .sort((a, b) => Catalog.getRarityMeta(a.rarity).order - Catalog.getRarityMeta(b.rarity).order);

    if (ownedItems.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'muted-text';
      empty.style.gridColumn = '1 / -1';
      empty.textContent = 'Ouvre des capsules pour remplir ton inventaire.';
      dom.forgeInventory.appendChild(empty);
    } else {
      for (const item of ownedItems) {
        const leftCount = available[item.id] || 0;
        const invalidRarity =
          isForge && (item.rarity === 'legendary' || (lockedRarity && item.rarity !== lockedRarity));

        const card = document.createElement('button');
        card.type = 'button';
        card.className = `cos-item-btn rarity-bar--${item.rarity}`;
        card.title = `${item.name} (${Catalog.getRarityMeta(item.rarity).label})`;
        card.disabled = leftCount <= 0 || invalidRarity || forgeSlots.length >= maxSlots;
        card.appendChild(Catalog.createItemSVG(item.id, 32, false));

        const countEl = document.createElement('span');
        countEl.className = 'cos-item-btn__count';
        countEl.textContent = `×${leftCount}`;
        card.appendChild(countEl);

        card.addEventListener('click', () => {
          if (forgeSlots.length < maxSlots && leftCount > 0 && !invalidRarity) {
            forgeSlots.push(item.id);
            dom.forgeResult.classList.add('hidden');
            renderForgeView();
          }
        });
        dom.forgeInventory.appendChild(card);
      }
    }

    // Carnet des recettes secrètes
    if (!isForge) {
      const discovered = new Set(own && Array.isArray(own.discovered_recipes) ? own.discovered_recipes : []);
      const recipes = Catalog.getAllRecipes();
      dom.forgeRecipeBook.innerHTML = '';
      for (const r of recipes) {
        const known = discovered.has(r.id);
        const row = document.createElement('div');
        row.className = known ? 'recipe-row recipe-row--known' : 'recipe-row';

        if (known) {
          const ingA = Catalog.createItemSVG(r.ingredients[0], 16, false);
          const plus = document.createElement('span');
          plus.className = 'muted-text';
          plus.textContent = '+';
          const ingB = Catalog.createItemSVG(r.ingredients[1], 16, false);
          const arrow = document.createElement('span');
          arrow.className = 'muted-text';
          arrow.textContent = '→';
          const resSvg = Catalog.createItemSVG(r.resultId, 24, false);
          const resItem = Catalog.getItem(r.resultId);
          const label = document.createElement('span');
          label.className = 'recipe-row__label';
          label.textContent = `${r.name} · ${resItem ? resItem.name : ''}`;
          row.append(ingA, plus, ingB, arrow, resSvg, label);
        } else {
          const unkSvg = Catalog.createItemSVG(r.resultId, 16, true);
          const label = document.createElement('span');
          label.className = 'recipe-row__label muted-text';
          label.textContent = `??? · ${r.hint}`;
          row.append(unkSvg, label);
        }
        dom.forgeRecipeBook.appendChild(row);
      }
    }
  }

  async function handleRunFusion() {
    const expected = forgeMode === 'forge' ? 3 : 2;
    if (forgeSlots.length !== expected) return;

    dom.btnRunFusion.disabled = true;
    const res = await Storage.fuseItems(forgeMode, forgeSlots.slice());
    if (!res.ok) {
      renderForgeView();
      notifyToast(res.error, 'warning');
      return;
    }

    if (!res.matched) {
      dom.forgeResult.className = 'reveal-card reveal-card--miss';
      dom.forgeResult.textContent = 'Aucune réaction — tes objets sont restés intacts.';
      dom.forgeResult.classList.remove('hidden');
      renderForgeView();
      return;
    }

    forgeSlots = [];
    const recipe = res.recipe_id ? Catalog.getRecipe(res.recipe_id) : null;
    renderItemResultCard(dom.forgeResult, {
      itemId: res.result_id,
      isNew: res.is_new,
      count: res.count,
      mutated: res.mutated,
      recipeName: recipe ? recipe.name : null
    });
    renderForgeView();
  }

  // --- ONGLET COLLECTION ---
  function renderCollectionDetail(inv) {
    if (!dom.collectionDetail) return;
    if (!selectedCollectionId || !(inv[selectedCollectionId] > 0)) {
      dom.collectionDetail.classList.add('hidden');
      dom.collectionDetail.innerHTML = '';
      return;
    }
    renderItemResultCard(dom.collectionDetail, {
      itemId: selectedCollectionId,
      isNew: false,
      count: inv[selectedCollectionId]
    });
  }

  function renderCollectionView() {
    if (!dom.collectionGrid) return;
    const own = Storage.getOwnCosmetics();
    const inv = own ? own.inventory : {};
    const allCollectibles = Catalog.getCollectibleItems();
    const ownedCount = countInventoryUniqueOwned(inv);
    const total = allCollectibles.length;
    const pct = total > 0 ? Math.floor((ownedCount / total) * 100) : 0;

    dom.collectionProgressText.textContent = `${ownedCount} / ${total} objets découverts (${pct}%)`;
    dom.collectionProgressFill.style.width = `${pct}%`;

    for (const btn of dom.collectionFilters) {
      btn.classList.toggle('seg-btn--active', btn.dataset.cosCat === collectionFilter);
    }

    const filtered = allCollectibles.filter(
      (it) => collectionFilter === 'all' || it.category === collectionFilter
    );

    dom.collectionGrid.innerHTML = '';
    for (const item of filtered) {
      const count = Number(inv[item.id] || 0);
      const unlocked = count > 0;
      const rarityMeta = Catalog.getRarityMeta(item.rarity);

      const card = document.createElement(unlocked ? 'button' : 'div');
      if (unlocked) card.type = 'button';
      card.className = unlocked
        ? `collection-card collection-card--unlocked rarity-top--${item.rarity}${selectedCollectionId === item.id ? ' collection-card--selected' : ''}`
        : 'collection-card collection-card--locked';

      const spriteBox = document.createElement('div');
      spriteBox.className = 'collection-card__sprite';
      spriteBox.appendChild(Catalog.createItemSVG(item.id, 48, !unlocked));

      const name = document.createElement('div');
      name.className = 'collection-card__name';
      name.textContent = unlocked ? item.name : '???';

      const meta = document.createElement('div');
      meta.className = 'collection-card__meta';
      const rar = document.createElement('span');
      rar.style.color = rarityMeta.color;
      rar.textContent = rarityMeta.label;
      meta.appendChild(rar);

      if (unlocked) {
        const cnt = document.createElement('span');
        cnt.className = 'mono-val';
        cnt.textContent = `×${count}`;
        meta.appendChild(cnt);
        card.addEventListener('click', () => {
          selectedCollectionId = selectedCollectionId === item.id ? null : item.id;
          renderCollectionView();
        });
      } else if (!item.gachaEligible) {
        const tag = document.createElement('span');
        tag.textContent = 'Fusion';
        meta.appendChild(tag);
      }

      card.title = unlocked ? `${item.name} — ${item.desc}` : `Non découvert (${rarityMeta.label})`;
      card.append(spriteBox, name, meta);
      dom.collectionGrid.appendChild(card);
    }

    renderCollectionDetail(inv);
  }

  function createFrameChrome(frameId) {
    const chrome = document.createElement('div');
    chrome.className = 'atelier-card__chrome';

    if (frameId === 'frame_blueprint') {
      const code = document.createElement('span');
      code.className = 'atelier-chrome__stamp';
      code.textContent = 'PLAN // REV.07';
      const dims = document.createElement('span');
      dims.className = 'atelier-chrome__stamp';
      dims.textContent = 'ECH. 1:16';
      chrome.append(code, dims);
      return chrome;
    }

    if (frameId === 'frame_crt') {
      const lbl = document.createElement('span');
      lbl.className = 'atelier-chrome__stamp';
      lbl.textContent = 'TTY-01 // 60Hz';
      const led = document.createElement('span');
      led.className = 'atelier-chrome__crt-led';
      led.setAttribute('aria-hidden', 'true');
      chrome.append(lbl, led);
      return chrome;
    }

    if (frameId === 'frame_amber') {
      const lbl = document.createElement('span');
      lbl.className = 'atelier-chrome__stamp';
      lbl.textContent = 'MOD. A-80';
      const vu = document.createElement('span');
      vu.className = 'atelier-chrome__vu';
      vu.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < 5; i++) {
        const dot = document.createElement('i');
        vu.appendChild(dot);
      }
      chrome.append(lbl, vu);
      return chrome;
    }

    if (frameId === 'frame_neon') {
      const lbl = document.createElement('span');
      lbl.className = 'atelier-chrome__stamp';
      lbl.textContent = 'DECK // CYBER';
      const bar = document.createElement('span');
      bar.className = 'atelier-chrome__neon-bars';
      bar.setAttribute('aria-hidden', 'true');
      chrome.append(lbl, bar);
      return chrome;
    }

    if (frameId === 'frame_gold') {
      const lbl = document.createElement('span');
      lbl.className = 'atelier-chrome__stamp';
      lbl.textContent = 'ÉDITION DORÉE';
      const stars = document.createElement('span');
      stars.className = 'atelier-chrome__stamp';
      stars.textContent = '★ ★ ★';
      chrome.append(lbl, stars);
      return chrome;
    }

    if (frameId === 'frame_chroma') {
      const lbl = document.createElement('span');
      lbl.className = 'atelier-chrome__stamp';
      lbl.textContent = 'SÉRIE PRISME';
      const chip = document.createElement('span');
      chip.className = 'atelier-chrome__holo-tag';
      chip.textContent = 'HOLO';
      chrome.append(lbl, chip);
      return chrome;
    }

    return null;
  }

  // --- CARTE D'ATELIER PARTAGÉE (PREVIEW + PROFIL PUBLIC) ---
  function buildAtelierCardElement({ username, pixelsPlaced, rank, cosmetics }) {
    const cos = cosmetics || {};
    const frameId = cos.profile_frame || 'frame_default';
    const badges = Array.isArray(cos.equipped_badges) ? cos.equipped_badges.slice(0, 3) : [];
    const shelf = Array.isArray(cos.shelf_layout) ? cos.shelf_layout : [null, null, null, null, null, null];
    const effectItem = Catalog.getItem(cos.equipped_effect || 'effect_classic');
    const totalCollectibles = Catalog.getCollectibleItems().length;
    const ownedCount = countInventoryUniqueOwned(cos.inventory);
    const pct = totalCollectibles > 0 ? Math.floor((ownedCount / totalCollectibles) * 100) : 0;

    const card = document.createElement('div');
    card.className = `atelier-card atelier-card--${frameId}`;

    const chrome = createFrameChrome(frameId);
    if (chrome) card.appendChild(chrome);

    const head = document.createElement('div');
    head.className = 'atelier-card__head';

    const idBlock = document.createElement('div');
    idBlock.className = 'atelier-card__identity';

    const nameRow = document.createElement('div');
    nameRow.className = 'atelier-card__name-row';
    if (rank) {
      const rankSpan = document.createElement('span');
      rankSpan.className = rank <= 3 ? `rank-badge rank-badge--${rank}` : 'rank-badge';
      rankSpan.textContent = `#${rank}`;
      nameRow.appendChild(rankSpan);
    }
    const nameEl = document.createElement('strong');
    nameEl.className = 'atelier-card__username';
    nameEl.textContent = username || 'Joueur';
    nameRow.appendChild(nameEl);

    const statsLine = document.createElement('span');
    statsLine.className = 'muted-text';
    statsLine.textContent = `${Number(pixelsPlaced || 0).toLocaleString('fr-FR')} px posés · Collection ${pct}%`;
    idBlock.append(nameRow, statsLine);

    const badgesWrap = document.createElement('div');
    badgesWrap.className = 'atelier-card__badges';
    if (badges.length === 0) {
      const none = document.createElement('span');
      none.className = 'muted-text';
      none.textContent = 'Aucun badge';
      badgesWrap.appendChild(none);
    } else {
      badges.forEach((bid, idx) => {
        const chip = Catalog.createBadgeChip(bid, idx === 0 ? 24 : 16);
        if (chip) {
          if (idx === 0) chip.classList.add('badge-chip--primary');
          badgesWrap.appendChild(chip);
        }
      });
    }

    head.append(idBlock, badgesWrap);

    // Étagère 6 emplacements
    const shelfWrap = document.createElement('div');
    shelfWrap.className = 'atelier-shelf';
    for (let i = 0; i < 6; i++) {
      const slot = document.createElement('div');
      slot.className = 'atelier-shelf__slot';
      const itemId = shelf[i];
      if (itemId) {
        const item = Catalog.getItem(itemId);
        if (item) {
          slot.title = `${item.name} (${Catalog.getRarityMeta(item.rarity).label})`;
          slot.appendChild(Catalog.createItemSVG(item.id, 32, false));
        }
      }
      shelfWrap.appendChild(slot);
    }

    const footer = document.createElement('div');
    footer.className = 'atelier-card__footer';
    const effSpan = document.createElement('span');
    effSpan.className = 'muted-text';
    effSpan.textContent = `Effet : ${effectItem ? effectItem.name : 'Classique'}`;
    const frameItem = Catalog.getItem(frameId);
    const frameSpan = document.createElement('span');
    frameSpan.className = 'mono-val';
    frameSpan.textContent = frameItem ? frameItem.name : 'Châssis Standard';
    footer.append(effSpan, frameSpan);

    card.append(head, shelfWrap, footer);
    return card;
  }

  // --- ONGLET ÉDITEUR "MA CARTE" ---
  function getShelfRemainingCounts(inv) {
    const counts = { ...inv };
    for (const id of draftShelf) {
      if (id && counts[id]) counts[id] -= 1;
    }
    return counts;
  }

  function renderCardEditorView() {
    if (!dom.ownCardPreview) return;
    const user = Storage.getCurrentUser();
    const own = Storage.getOwnCosmetics();
    const stats = Storage.getCurrentUserStats();
    const inv = own ? own.inventory : {};

    dom.ownCardPreview.innerHTML = '';
    dom.ownCardPreview.appendChild(
      buildAtelierCardElement({
        username: user ? user.username : 'Invité',
        pixelsPlaced: stats.pixelsPlaced,
        cosmetics: {
          ...(own || {}),
          equipped_effect: draftEffect,
          equipped_badges: draftBadges,
          profile_frame: draftFrame,
          shelf_layout: draftShelf
        }
      })
    );

    // 6 slots étagère cliquables
    dom.cardShelfSlots.innerHTML = '';
    for (let i = 0; i < 6; i++) {
      const slotBtn = document.createElement('button');
      slotBtn.type = 'button';
      slotBtn.className = 'editor-slot';
      if (i === selectedShelfSlot) slotBtn.classList.add('editor-slot--selected');
      const itemId = draftShelf[i];
      if (itemId) {
        slotBtn.appendChild(Catalog.createItemSVG(itemId, 32, false));
        slotBtn.title = `Emplacement ${i + 1} — cliquer pour sélectionner, re-cliquer pour vider`;
      } else {
        const num = document.createElement('span');
        num.className = 'muted-text';
        num.textContent = String(i + 1);
        slotBtn.appendChild(num);
      }
      slotBtn.addEventListener('click', () => {
        if (selectedShelfSlot === i && draftShelf[i]) {
          draftShelf[i] = null;
          draftDirty = true;
        } else {
          selectedShelfSlot = i;
        }
        renderCardEditorView();
      });
      dom.cardShelfSlots.appendChild(slotBtn);
    }

    // Figurines possédées
    const shelfAvail = getShelfRemainingCounts(inv);
    const shelfItems = Catalog.getCollectibleItems().filter(
      (it) => it.category === 'shelf' && (inv[it.id] || 0) > 0
    );
    dom.cardShelfPicker.innerHTML = '';
    if (shelfItems.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'muted-text';
      empty.textContent = 'Aucune figurine débloquée.';
      dom.cardShelfPicker.appendChild(empty);
    } else {
      for (const item of shelfItems) {
        const left = shelfAvail[item.id] || 0;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `cos-item-btn rarity-bar--${item.rarity}`;
        btn.disabled = left <= 0;
        btn.title = `${item.name} (cliquer pour placer dans l'emplacement ${selectedShelfSlot + 1})`;
        btn.appendChild(Catalog.createItemSVG(item.id, 32, false));
        const cnt = document.createElement('span');
        cnt.className = 'cos-item-btn__count';
        cnt.textContent = `×${left}`;
        btn.appendChild(cnt);
        btn.addEventListener('click', () => {
          if (left > 0) {
            draftShelf[selectedShelfSlot] = item.id;
            draftDirty = true;
            selectedShelfSlot = (selectedShelfSlot + 1) % 6;
            renderCardEditorView();
          }
        });
        dom.cardShelfPicker.appendChild(btn);
      }
    }

    // Badges (max 3)
    const badgeItems = Catalog.getCollectibleItems().filter(
      (it) => it.category === 'badge' && (inv[it.id] || 0) > 0
    );
    dom.cardBadgesPicker.innerHTML = '';
    if (badgeItems.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'muted-text';
      empty.textContent = 'Aucun badge débloqué.';
      dom.cardBadgesPicker.appendChild(empty);
    } else {
      for (const item of badgeItems) {
        const idx = draftBadges.indexOf(item.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = idx >= 0
          ? `cos-item-btn cos-item-btn--equipped rarity-bar--${item.rarity}`
          : `cos-item-btn rarity-bar--${item.rarity}`;
        btn.title = idx === 0
          ? `${item.name} (Badge principal)`
          : idx > 0
            ? `${item.name} (Badge #${idx + 1})`
            : item.name;
        btn.appendChild(Catalog.createItemSVG(item.id, 32, false));
        if (idx >= 0) {
          const ord = document.createElement('span');
          ord.className = 'cos-item-btn__count';
          ord.textContent = idx === 0 ? '★' : String(idx + 1);
          btn.appendChild(ord);
        }
        btn.addEventListener('click', () => {
          if (idx >= 0) {
            draftBadges.splice(idx, 1);
          } else if (draftBadges.length < 3) {
            draftBadges.push(item.id);
          } else {
            notifyToast('Maximum 3 badges équipés (retire-en un d\'abord).', 'info');
            return;
          }
          draftDirty = true;
          renderCardEditorView();
        });
        dom.cardBadgesPicker.appendChild(btn);
      }
    }

    // Cadres (chips visuelles avec aperçu 16x16)
    const frames = Catalog.getAllItems().filter(
      (it) => it.category === 'frame' && (it.isDefault || (inv[it.id] || 0) > 0)
    );
    dom.cardFramePicker.innerHTML = '';
    for (const item of frames) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = draftFrame === item.id ? 'cos-visual-chip cos-visual-chip--active' : 'cos-visual-chip';
      btn.appendChild(Catalog.createItemSVG(item.id, 16, false));
      const lbl = document.createElement('span');
      lbl.textContent = item.name;
      btn.appendChild(lbl);
      btn.addEventListener('click', () => {
        draftFrame = item.id;
        draftDirty = true;
        renderCardEditorView();
      });
      dom.cardFramePicker.appendChild(btn);
    }

    // Effets de pose (chips visuelles + déclenche aperçu temps réel)
    const effects = Catalog.getAllItems().filter(
      (it) => it.category === 'effect' && (it.isDefault || (inv[it.id] || 0) > 0)
    );
    dom.cardEffectPicker.innerHTML = '';
    for (const item of effects) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = draftEffect === item.id ? 'cos-visual-chip cos-visual-chip--active' : 'cos-visual-chip';
      btn.appendChild(Catalog.createItemSVG(item.id, 16, false));
      const lbl = document.createElement('span');
      lbl.textContent = item.name;
      btn.appendChild(lbl);
      btn.addEventListener('click', () => {
        draftEffect = item.id;
        draftDirty = true;
        renderCardEditorView();
        triggerEffectPreview();
      });
      dom.cardEffectPicker.appendChild(btn);
    }

    // Toggle effets des autres
    const otherOn = showOtherEffectsEnabled();
    dom.toggleOtherEffects.textContent = otherOn ? 'Effets des autres : ON' : 'Effets des autres : OFF';
    dom.toggleOtherEffects.classList.toggle('hw-btn--active', otherOn);
    dom.toggleOtherEffects.setAttribute('aria-pressed', String(otherOn));

    dom.btnSaveCard.disabled = !user || !user.approved;
  }

  async function handleSaveCard() {
    dom.btnSaveCard.disabled = true;
    const res = await Storage.saveAtelierProfile({
      equippedEffect: draftEffect,
      equippedBadges: draftBadges,
      profileFrame: draftFrame,
      shelfLayout: draftShelf
    });
    dom.btnSaveCard.disabled = false;

    if (!res.ok) {
      notifyToast(res.error, 'warning');
      return;
    }
    draftDirty = false;
    onEquipEffectCallback(draftEffect);
    notifyToast('Carte d\'Atelier enregistrée !', 'success');
    renderCardEditorView();
  }

  function openPlayerCard({ userId, username, pixelsPlaced, rank }) {
    if (!dom.profileCardModal || !dom.profileCardContent) return;
    const cos =
      Storage.getPlayerCosmeticsById(userId) ||
      Storage.getPlayerCosmeticsByUsername(username);
    dom.profileCardContent.innerHTML = '';
    dom.profileCardContent.appendChild(
      buildAtelierCardElement({
        username,
        pixelsPlaced,
        rank,
        cosmetics: cos
      })
    );
    dom.profileCardModal.classList.remove('hidden');
  }

  function bindEvents() {
    if (dom.btnCosmetics) {
      dom.btnCosmetics.addEventListener('click', () => open('capsules'));
    }

    for (const [key, btn] of Object.entries(dom.tabs)) {
      if (btn) btn.addEventListener('click', () => setTab(key));
    }

    if (dom.btnOpenCapsule) {
      dom.btnOpenCapsule.addEventListener('click', handleOpenCapsule);
    }
    if (dom.btnSkipRoulette) {
      dom.btnSkipRoulette.addEventListener('click', () => finishRoulette(true));
    }

    if (dom.tabForgeRarity) {
      dom.tabForgeRarity.addEventListener('click', () => {
        forgeMode = 'forge';
        forgeSlots = [];
        dom.forgeResult.classList.add('hidden');
        renderForgeView();
      });
    }
    if (dom.tabForgeRecipes) {
      dom.tabForgeRecipes.addEventListener('click', () => {
        forgeMode = 'recipe';
        forgeSlots = [];
        dom.forgeResult.classList.add('hidden');
        renderForgeView();
      });
    }
    if (dom.btnRunFusion) {
      dom.btnRunFusion.addEventListener('click', handleRunFusion);
    }
    if (dom.btnClearForge) {
      dom.btnClearForge.addEventListener('click', () => {
        forgeSlots = [];
        dom.forgeResult.classList.add('hidden');
        renderForgeView();
      });
    }

    for (const btn of dom.collectionFilters) {
      btn.addEventListener('click', () => {
        collectionFilter = btn.dataset.cosCat || 'all';
        renderCollectionView();
      });
    }

    if (dom.btnReplayEffect) {
      dom.btnReplayEffect.addEventListener('click', triggerEffectPreview);
    }

    if (dom.toggleOtherEffects) {
      dom.toggleOtherEffects.addEventListener('click', () => {
        setShowOtherEffects(!showOtherEffectsEnabled());
        renderCardEditorView();
      });
    }

    if (dom.btnSaveCard) {
      dom.btnSaveCard.addEventListener('click', handleSaveCard);
    }

    [dom.cosmeticsModal, dom.profileCardModal].forEach((modal) => {
      if (!modal) return;
      modal.addEventListener('click', (e) => {
        if (e.target === modal) {
          closeAll();
          onModalCloseCallback();
        }
      });
    });
  }

  function refresh() {
    updateHeaderBadge();
    if (!dom.cosmeticsModal || dom.cosmeticsModal.classList.contains('hidden')) return;
    if (activeTab === 'capsules') renderCapsulesView();
    else if (activeTab === 'forge') renderForgeView();
    else if (activeTab === 'collection') renderCollectionView();
    else if (activeTab === 'card') {
      if (!draftDirty) syncDraftFromOwn();
      renderCardEditorView();
    }
  }

  function init(options = {}) {
    if (typeof options.onToast === 'function') notifyToast = options.onToast;
    if (typeof options.onModalClose === 'function') onModalCloseCallback = options.onModalClose;
    if (typeof options.onEquipEffect === 'function') onEquipEffectCallback = options.onEquipEffect;
    cacheDom();
    bindEvents();
    refresh();
  }

  PixelWar.Cosmetics = {
    init,
    open,
    closeAll,
    refresh,
    openPlayerCard,
    buildCardElement: buildAtelierCardElement,
    renderResultCard: renderItemResultCard,
    showOtherEffectsEnabled
  };
})(window);
