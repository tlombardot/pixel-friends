/**
 * Moteur de règles métier de Pixel War.
 * Centralise la validation avant écriture sur la toile afin de garder
 * le canvas et l'interface indépendants de la logique de jeu.
 */
(function (global) {
  'use strict';

  const PixelWar = (global.PixelWar = global.PixelWar || {});
  const Config = PixelWar.Config;

  /**
   * Détermine si un joueur a le droit de poser ou remplacer un pixel en (x, y).
   *
   * @param {Object|null} user - Utilisateur courant issu de Storage.getCurrentUser()
   * @param {number} x - Coordonnée X sur la grille
   * @param {number} y - Coordonnée Y sur la grille
   * @param {Object|null} currentPixel - Pixel existant à cette position ou null
   * @returns {{ allowed: boolean, reason?: string }}
   */
  function canPlacePixel(user, x, y, currentPixel) {
    const grid =
      PixelWar.Storage && typeof PixelWar.Storage.getGridSize === 'function'
        ? PixelWar.Storage.getGridSize()
        : { width: Config.GRID_WIDTH, height: Config.GRID_HEIGHT };

    // 1. Vérification des limites de la grille
    if (
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      x < 0 ||
      x >= grid.width ||
      y < 0 ||
      y >= grid.height
    ) {
      return { allowed: false, reason: 'Position hors de la toile.' };
    }

    // 2. Vérification d'authentification
    if (!user) {
      return { allowed: false, reason: 'Connectez-vous pour placer un pixel.' };
    }

    // 3. Vérification de validation par un administrateur
    if (!user.approved) {
      return { allowed: false, reason: 'Votre compte est en attente de validation.' };
    }

    // 4. Vérification du remplacement d'un pixel existant
    if (
      !Config.RULES.allowOverwrite &&
      currentPixel &&
      currentPixel.author &&
      currentPixel.author !== user.username
    ) {
      return { allowed: false, reason: 'Le remplacement de pixels est désactivé.' };
    }

    /*
     * --- POINTS D'EXTENSION FUTURS ---
     *
     * 1) Cooldown entre deux pixels :
     *    if (Config.RULES.cooldownMs > 0 && user.lastPixelAt) {
     *      const remaining = Config.RULES.cooldownMs - (Date.now() - user.lastPixelAt);
     *      if (remaining > 0) {
     *        return { allowed: false, reason: `Patientez ${Math.ceil(remaining / 1000)}s.` };
     *      }
     *    }
     *
     * 2) Limites / quotas de pixels (ex: réserve rechargeable ou limite horaire) :
     *    if (typeof user.pixelQuota === 'number' && user.pixelQuota <= 0) {
     *      return { allowed: false, reason: 'Plus de pixels disponibles pour le moment.' };
     *    }
     *
     * 3) Bonus / zones protégées / événements :
     *    if (isProtectedZone(x, y) && user.role !== 'admin') {
     *      return { allowed: false, reason: 'Cette zone est protégée.' };
     *    }
     */

    return { allowed: true };
  }

  /**
   * Détermine si un joueur a le droit d'effacer (gommer) un pixel en (x, y).
   */
  function canErasePixel(user, x, y, currentPixel) {
    const grid =
      PixelWar.Storage && typeof PixelWar.Storage.getGridSize === 'function'
        ? PixelWar.Storage.getGridSize()
        : { width: Config.GRID_WIDTH, height: Config.GRID_HEIGHT };

    if (
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      x < 0 ||
      x >= grid.width ||
      y < 0 ||
      y >= grid.height
    ) {
      return { allowed: false, reason: 'Position hors de la toile.' };
    }

    if (!user) {
      return { allowed: false, reason: 'Connectez-vous pour effacer un pixel.' };
    }

    if (!user.approved) {
      return { allowed: false, reason: 'Votre compte est en attente de validation.' };
    }

    if (
      !Config.RULES.allowOverwrite &&
      currentPixel &&
      currentPixel.author &&
      currentPixel.author !== user.username
    ) {
      return { allowed: false, reason: 'La suppression des pixels d\'autres joueurs est désactivée.' };
    }

    return { allowed: true };
  }

  /**
   * Indique si le pixel en (x, y) appartient déjà à un autre joueur.
   */
  function isOwnedByOther(currentPixel, user) {
    return Boolean(
      currentPixel &&
        currentPixel.author &&
        (!user || currentPixel.author !== user.username)
    );
  }

  /**
   * Validation stricte des outils d'atelier : zéro destruction des pixels d'autrui.
   */
  function canToolPlacePixel(user, x, y, currentPixel) {
    const base = canPlacePixel(user, x, y, currentPixel);
    if (!base.allowed) return base;

    if (isOwnedByOther(currentPixel, user)) {
      return {
        allowed: false,
        reason: 'Ce pixel appartient à quelqu\'un d\'autre — pose-le à la main.'
      };
    }
    return { allowed: true };
  }

  /**
   * Calcule l'état de déblocage des 4 outils d'atelier selon la progression du joueur.
   */
  function getWorkshopUnlocks(stats) {
    const s = stats || {};
    const pixelsPlaced = Number(s.pixelsPlaced) || 0;
    const masksCompleted = Number(s.masksCompleted) || 0;
    const masks500 = Number(s.masks500) || 0;
    const masks800 = Number(s.masks800) || 0;
    const unlocks = Config.WORKSHOP.UNLOCKS;

    return {
      highlighter: pixelsPlaced >= unlocks.highlighter.pixels,
      magnet:
        pixelsPlaced >= unlocks.magnet.pixels &&
        masksCompleted >= unlocks.magnet.masks,
      continuous:
        pixelsPlaced >= unlocks.continuous.pixels &&
        masks500 >= unlocks.continuous.masks,
      bucket:
        pixelsPlaced >= unlocks.bucket.pixels &&
        masksCompleted >= unlocks.bucket.masks &&
        masks800 >= unlocks.bucket.masks
    };
  }

  // --- Batterie « Condensateur d'Atelier » (anti-farm) ---
  const MAX_BLOCKED_CELLS = 1500;
  let workshopCache = null;

  function readWorkshopMap() {
    if (workshopCache) return workshopCache;
    try {
      const raw = global.localStorage && global.localStorage.getItem(Config.STORAGE_KEYS.WORKSHOP);
      const parsed = raw ? JSON.parse(raw) : {};
      workshopCache = parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
      workshopCache = {};
    }
    return workshopCache;
  }

  function persistWorkshopMap() {
    try {
      if (global.localStorage && workshopCache) {
        global.localStorage.setItem(Config.STORAGE_KEYS.WORKSHOP, JSON.stringify(workshopCache));
      }
    } catch (_) {
      // Ignore les restrictions éventuelles de stockage local
    }
  }

  function normalizeWorkshopEntry(raw) {
    const maxCharges = Config.WORKSHOP.MAX_CHARGES;
    const charges = Number.isFinite(raw && raw.charges)
      ? Math.max(0, Math.min(maxCharges, Math.floor(raw.charges)))
      : 0;
    const usefulPixels = Number.isFinite(raw && raw.usefulPixels)
      ? Math.max(0, Math.min(Config.WORKSHOP.CHARGE_USEFUL_PIXELS, Math.floor(raw.usefulPixels)))
      : 0;
    const lastChargeAt = Number.isFinite(raw && raw.lastChargeAt) ? raw.lastChargeAt : 0;
    const blockedCells = Array.isArray(raw && raw.blockedCells)
      ? raw.blockedCells.filter((k) => typeof k === 'string').slice(-MAX_BLOCKED_CELLS)
      : [];
    return { charges, usefulPixels, lastChargeAt, blockedCells };
  }

  function loadWorkshopState(userId) {
    if (!userId) {
      return { charges: 0, usefulPixels: 0, lastChargeAt: 0, blockedCells: [] };
    }
    const all = readWorkshopMap();
    const normalized = normalizeWorkshopEntry(all[userId]);
    all[userId] = normalized;
    return normalized;
  }

  function getWorkshopState(userId) {
    const entry = loadWorkshopState(userId);
    const now = Date.now();
    const cooldownMs = Config.WORKSHOP.CHARGE_COOLDOWN_MS;
    const cooldownRemainingMs =
      entry.lastChargeAt > 0 ? Math.max(0, cooldownMs - (now - entry.lastChargeAt)) : 0;

    return {
      charges: entry.charges,
      maxCharges: Config.WORKSHOP.MAX_CHARGES,
      usefulPixels: entry.usefulPixels,
      usefulTarget: Config.WORKSHOP.CHARGE_USEFUL_PIXELS,
      lastChargeAt: entry.lastChargeAt,
      cooldownRemainingMs
    };
  }

  function addBlockedCell(entry, key) {
    if (!entry.blockedCells.includes(key)) {
      entry.blockedCells.push(key);
      if (entry.blockedCells.length > MAX_BLOCKED_CELLS) {
        entry.blockedCells.splice(0, entry.blockedCells.length - MAX_BLOCKED_CELLS);
      }
    }
  }

  /**
   * Empêche le farm en bloquant la case effacée dans le cycle en cours.
   */
  function recordErasedCell(userId, x, y) {
    if (!userId) return;
    const entry = loadWorkshopState(userId);
    addBlockedCell(entry, `${x},${y}`);
    persistWorkshopMap();
  }

  /**
   * Accorde +1 charge uniquement si 500 pixels utiles ET 10 min de refroidissement sont atteints.
   */
  function tryRechargeCapacitor(userId, now = Date.now()) {
    if (!userId) return false;
    const entry = loadWorkshopState(userId);
    if (entry.charges >= Config.WORKSHOP.MAX_CHARGES) return false;
    if (entry.usefulPixels < Config.WORKSHOP.CHARGE_USEFUL_PIXELS) return false;
    if (entry.lastChargeAt > 0 && now - entry.lastChargeAt < Config.WORKSHOP.CHARGE_COOLDOWN_MS) {
      return false;
    }

    entry.charges += 1;
    entry.usefulPixels = 0;
    entry.lastChargeAt = now;
    entry.blockedCells = [];
    persistWorkshopMap();
    return true;
  }

  /**
   * Enregistre 1 pixel utile conforme au masque (hors cases déjà créditées/gommées).
   */
  function recordUsefulPixel(userId, x, y, now = Date.now()) {
    if (!userId) return { credited: false, charged: false };
    const entry = loadWorkshopState(userId);
    if (entry.charges >= Config.WORKSHOP.MAX_CHARGES) {
      return { credited: false, charged: false };
    }

    const key = `${x},${y}`;
    if (entry.blockedCells.includes(key)) {
      const charged = tryRechargeCapacitor(userId, now);
      return { credited: false, charged };
    }

    addBlockedCell(entry, key);
    if (entry.usefulPixels < Config.WORKSHOP.CHARGE_USEFUL_PIXELS) {
      entry.usefulPixels += 1;
    }
    const charged = tryRechargeCapacitor(userId, now);
    persistWorkshopMap();
    return { credited: true, charged };
  }

  /**
   * Consomme 1 charge du Condensateur d'Atelier.
   */
  function consumeWorkshopCharge(userId) {
    if (!userId) return false;
    const entry = loadWorkshopState(userId);
    if (entry.charges < 1) return false;
    entry.charges -= 1;
    persistWorkshopMap();
    return true;
  }

  PixelWar.Rules = {
    canPlacePixel,
    canErasePixel,
    isOwnedByOther,
    canToolPlacePixel,
    getWorkshopUnlocks,
    loadWorkshopState,
    getWorkshopState,
    recordErasedCell,
    recordUsefulPixel,
    tryRechargeCapacitor,
    consumeWorkshopCharge
  };
})(window);
