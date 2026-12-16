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

  PixelWar.Rules = {
    canPlacePixel,
    canErasePixel
  };
})(window);
