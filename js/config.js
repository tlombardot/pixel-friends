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

    // Règles du jeu (V1 : illimité et écrasement autorisé)
    RULES: Object.freeze({
      cooldownMs: 0,
      antiSpamMs: 120,
      allowOverwrite: true
    }),

    // Paramètres d'affichage du canvas
    CANVAS: Object.freeze({
      MIN_ZOOM: 0.25,
      MAX_ZOOM: 64,
      GRID_MIN_ZOOM: 4,
      EMPTY_CELL_ALT: '#3F3C4F',
      CHECKER_CELL_MIN_ZOOM: 12
    }),

    // Clés de persistance locale (masque modèle, couleurs récentes et caméra)
    STORAGE_KEYS: Object.freeze({
      MASK: 'pixelwar_mask_v1',
      RECENT_COLORS: 'pixelwar_recent_colors_v1',
      VIEW: 'pixelwar_view_v1'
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
