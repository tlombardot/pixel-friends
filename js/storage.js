/**
 * Couche d'accès aux données (Storage) isolée du reste de l'application.
 *
 * V1 : Utilise localStorage pour la toile, les comptes et la session locale.
 * Évolution future : Remplacer le corps de ces fonctions par des appels
 * WebSocket / API REST sans modifier rules.js, canvas.js ni ui.js.
 */
(function (global) {
  'use strict';

  const PixelWar = (global.PixelWar = global.PixelWar || {});
  const Config = PixelWar.Config;

  function readJSON(key, fallback) {
    try {
      const raw = global.localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    global.localStorage.setItem(key, JSON.stringify(value));
  }

  function normalizeUsername(username) {
    return typeof username === 'string' ? username.trim() : '';
  }

  function isDefaultAdmin(username) {
    return normalizeUsername(username).toLowerCase() === Config.DEFAULT_ADMIN.username.toLowerCase();
  }

  function saveUsers(users) {
    writeJSON(Config.STORAGE_KEYS.USERS, users);
  }

  /**
   * Initialise le stockage et crée le compte admin par défaut s'il n'existe aucun compte.
   */
  function init() {
    const users = readJSON(Config.STORAGE_KEYS.USERS, null);
    if (!Array.isArray(users) || users.length === 0) {
      saveUsers([
        {
          username: Config.DEFAULT_ADMIN.username,
          password: Config.DEFAULT_ADMIN.password,
          role: Config.DEFAULT_ADMIN.role,
          approved: true,
          createdAt: Date.now()
        }
      ]);
    }

    const canvas = readJSON(Config.STORAGE_KEYS.CANVAS, null);
    if (!canvas || typeof canvas !== 'object' || Array.isArray(canvas)) {
      writeJSON(Config.STORAGE_KEYS.CANVAS, {});
    }
  }

  /**
   * Retourne la carte complète des pixels posés : { "x,y": { color, author, updatedAt } }.
   */
  function getCanvas() {
    const data = readJSON(Config.STORAGE_KEYS.CANVAS, {});
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  }

  /**
   * Retourne les données d'un pixel précis ou null s'il n'a jamais été peint.
   */
  function getPixel(x, y) {
    const canvas = getCanvas();
    return canvas[`${x},${y}`] || null;
  }

  /**
   * Enregistre un pixel sur la toile.
   */
  function savePixel(x, y, color, author) {
    const canvas = getCanvas();
    const pixel = {
      color,
      author,
      updatedAt: Date.now()
    };
    canvas[`${x},${y}`] = pixel;
    writeJSON(Config.STORAGE_KEYS.CANVAS, canvas);
    return pixel;
  }

  /**
   * Réinitialise intégralement la toile.
   */
  function resetCanvas() {
    writeJSON(Config.STORAGE_KEYS.CANVAS, {});
  }

  /**
   * Retourne la liste de tous les comptes enregistrés.
   */
  function getUsers() {
    const users = readJSON(Config.STORAGE_KEYS.USERS, []);
    return Array.isArray(users) ? users : [];
  }

  /**
   * Recherche un compte par pseudo (insensible à la casse).
   */
  function getUser(username) {
    const target = normalizeUsername(username).toLowerCase();
    if (!target) return null;
    return getUsers().find((u) => u.username.toLowerCase() === target) || null;
  }

  /**
   * Crée un nouveau compte utilisateur.
   * Par défaut approved vaut false (inscription standard en attente de validation).
   */
  function createUser(username, password, options = {}) {
    const cleanName = normalizeUsername(username);
    const rawPassword = typeof password === 'string' ? password : '';

    if (cleanName.length < 2 || cleanName.length > 24) {
      return { ok: false, error: 'Le pseudo doit contenir entre 2 et 24 caractères.' };
    }
    if (!/^[a-zA-Z0-9_-]+$/.test(cleanName)) {
      return { ok: false, error: 'Le pseudo accepte uniquement lettres, chiffres, - et _.' };
    }
    if (rawPassword.length < 1) {
      return { ok: false, error: 'Veuillez saisir un mot de passe.' };
    }
    if (getUser(cleanName)) {
      return { ok: false, error: 'Ce pseudo est déjà utilisé.' };
    }

    const user = {
      username: cleanName,
      password: rawPassword,
      role: options.role === 'admin' ? 'admin' : 'player',
      approved: Boolean(options.approved),
      createdAt: Date.now()
    };

    const users = getUsers();
    users.push(user);
    saveUsers(users);
    return { ok: true, user };
  }

  /**
   * Vérifie les identifiants de connexion.
   */
  function authenticate(username, password) {
    const user = getUser(username);
    if (!user || user.password !== password) {
      return { ok: false, error: 'Pseudo ou mot de passe incorrect.' };
    }
    return { ok: true, user };
  }

  /**
   * Approuve ou révoque un compte utilisateur.
   */
  function setUserApproval(username, approved) {
    const users = getUsers();
    const target = normalizeUsername(username).toLowerCase();
    const index = users.findIndex((u) => u.username.toLowerCase() === target);

    if (index === -1) {
      return { ok: false, error: 'Compte introuvable.' };
    }
    if (isDefaultAdmin(users[index].username) && !approved) {
      return { ok: false, error: 'Impossible de retirer la validation du compte admin principal.' };
    }

    users[index] = {
      ...users[index],
      approved: Boolean(approved)
    };
    saveUsers(users);
    return { ok: true, user: users[index] };
  }

  /**
   * Supprime un compte utilisateur (sauf le compte admin principal).
   */
  function deleteUser(username) {
    const cleanName = normalizeUsername(username);
    if (isDefaultAdmin(cleanName)) {
      return { ok: false, error: 'Le compte admin principal ne peut pas être supprimé.' };
    }

    const users = getUsers();
    const target = cleanName.toLowerCase();
    const nextUsers = users.filter((u) => u.username.toLowerCase() !== target);

    if (nextUsers.length === users.length) {
      return { ok: false, error: 'Compte introuvable.' };
    }

    saveUsers(nextUsers);

    const active = getCurrentUser();
    if (active && active.username.toLowerCase() === target) {
      clearCurrentSession();
    }
    return { ok: true };
  }

  /**
   * Retourne l'utilisateur actuellement connecté, ou null si hors-ligne / supprimé.
   */
  function getCurrentUser() {
    const sessionUsername = global.localStorage.getItem(Config.STORAGE_KEYS.SESSION);
    if (!sessionUsername) return null;
    return getUser(sessionUsername);
  }

  function setCurrentSession(username) {
    global.localStorage.setItem(Config.STORAGE_KEYS.SESSION, normalizeUsername(username));
  }

  function clearCurrentSession() {
    global.localStorage.removeItem(Config.STORAGE_KEYS.SESSION);
  }

  PixelWar.Storage = {
    init,
    getCanvas,
    getPixel,
    savePixel,
    resetCanvas,
    getUsers,
    getUser,
    createUser,
    authenticate,
    setUserApproval,
    deleteUser,
    getCurrentUser,
    setCurrentSession,
    clearCurrentSession
  };
})(window);
