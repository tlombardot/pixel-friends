/**
 * Configuration centralisée de Pixel War.
 * Contient les constantes de grille, la palette, les règles et
 * les identifiants publics Supabase (URL + clé publique publishable).
 */
(function (global) {
  'use strict';

  const PixelWar = (global.PixelWar = global.PixelWar || {});

  PixelWar.Config = Object.freeze({
    GRID_WIDTH: 100,
    GRID_HEIGHT: 100,
    MIN_GRID_SIZE: 10,
    DEFAULT_COLOR: '#353342',

    // Palette de 20 couleurs inspirée des éditeurs pixel art
    PALETTE: Object.freeze([
      '#FFFFFF', '#D4D7D9', '#898D90', '#222222',
      '#6D001A', '#BE0039', '#FF4500', '#FFA800',
      '#FFD635', '#FFF8B8', '#00A368', '#7EED56',
      '#009EAA', '#51E9F4', '#2450A4', '#3690EA',
      '#811E9F', '#B44AC0', '#FF99AA', '#9C6926'
    ]),

    // Règles du jeu et limites client/serveur
    RULES: Object.freeze({
      cooldownMs: 0,
      antiSpamMs: 120,
      quickPickCooldownMs: 60,
      allowOverwrite: true,
      radarClusterSize: 64,
      radarLiveWindowMs: 15 * 60 * 1000,
      sharedMaskMaxBytes: 51200,
      sharedMaskMaxActive: 12
    }),

    // Paramètres d'affichage du canvas
    CANVAS: Object.freeze({
      MIN_ZOOM: 0.25,
      MAX_ZOOM: 64,
      GRID_MIN_ZOOM: 4,
      EMPTY_CELL_ALT: '#3F3C4F',
      CHECKER_CELL_MIN_ZOOM: 12
    }),

    // Outils d'atelier & Condensateur anti-farm
    WORKSHOP: Object.freeze({
      MAX_CHARGES: 3,
      CHARGE_USEFUL_PIXELS: 500,
      CHARGE_COOLDOWN_MS: 10 * 60 * 1000,
      MAGNET_DURATION_MS: 25 * 1000,
      CONTINUOUS_DURATION_MS: 20 * 1000,
      BUCKET_MAX_PIXELS: 16,
      BUCKET_COOLDOWN_MS: 10 * 1000,
      ERROR_SCAN_DURATION_MS: 15 * 1000,
      ERROR_SCAN_COOLDOWN_MS: 45 * 1000,
      UNLOCKS: Object.freeze({
        highlighter: Object.freeze({ pixels: 3000 }),
        magnet: Object.freeze({ pixels: 15000 }),
        continuous: Object.freeze({ pixels: 45000 }),
        bucket: Object.freeze({ pixels: 100000 })
      })
    }),

    // Cosmétiques & Distributeur à Capsules
    COSMETICS: Object.freeze({
      TOKEN_MILESTONE_PIXELS: 1500,
      BONUS_DROP_CHECK_EVERY: 12,
      SHELF_SLOTS: 6
    }),

    // Clés de persistance locale (masque, couleurs, caméra, dernière visite, atelier, cosmétiques)
    STORAGE_KEYS: Object.freeze({
      MASK: 'pixelwar_mask_v1',
      RECENT_COLORS: 'pixelwar_recent_colors_v1',
      VIEW: 'pixelwar_view_v1',
      LAST_VISIT: 'pixelwar_last_visit_v1',
      WORKSHOP: 'pixelwar_workshop_v1',
      SHOW_OTHER_EFFECTS: 'pixelwar_other_effects_v1',
      ERROR_SCAN_COOLDOWN: 'pixelwar_error_scan_cd_v1'
    }),

    // Configuration publique Supabase (sécurisée par RLS côté Postgres)
    SUPABASE: Object.freeze({
      URL: 'https://cudqruqulrpaangzegal.supabase.co',
      PUBLISHABLE_KEY: 'sb_publishable_4WVGIQ90nLCqBXH4YvKqag_lZKLOfIx',
      EMAIL_DOMAIN: 'pixelfriends.app'
    }),

    PROTECTED_ADMIN_USERNAME: 'admin'
  });
})(window);
