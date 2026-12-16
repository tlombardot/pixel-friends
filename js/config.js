/**
 * Configuration centralisée de Pixel War.
 * Toutes les constantes de grille, palette et règles sont regroupées ici
 * pour faciliter les évolutions futures (ex: synchronisation serveur).
 */
(function (global) {
  'use strict';

  const PixelWar = (global.PixelWar = global.PixelWar || {});

  PixelWar.Config = Object.freeze({
    GRID_WIDTH: 100,
    GRID_HEIGHT: 100,
    DEFAULT_COLOR: '#FFFFFF',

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
      allowOverwrite: true
    }),

    // Paramètres d'affichage du canvas
    CANVAS: Object.freeze({
      MIN_ZOOM: 2,
      MAX_ZOOM: 64,
      GRID_MIN_ZOOM: 4
    }),

    // Clés de persistance localStorage
    STORAGE_KEYS: Object.freeze({
      CANVAS: 'pixelwar_canvas_v1',
      USERS: 'pixelwar_users_v1',
      SESSION: 'pixelwar_session_v1',
      MASK: 'pixelwar_mask_v1'
    }),

    // Compte administrateur par défaut créé au premier lancement
    DEFAULT_ADMIN: Object.freeze({
      username: 'admin',
      password: 'admin',
      role: 'admin'
    })
  });
})(window);
