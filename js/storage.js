/**
 * Couche d'accès aux données (Storage) connectée à Supabase
 * (PostgreSQL + Auth + Realtime WebSockets).
 *
 * Maintient un cache mémoire synchronisé pour garder des lectures rapides
 * et instantanées pour le moteur de rendu (getCanvas, getPixel, getCurrentUser).
 */
(function (global) {
  'use strict';

  const PixelWar = (global.PixelWar = global.PixelWar || {});
  const Config = PixelWar.Config;

  let client = null;
  let realtimeChannel = null;
  let canvasCache = {};
  let leaderboardCache = [];
  let currentUser = null;
  const cellWriteSeq = new Map();
  let onlineCount = 0;
  let realtimeState = 'connecting'; // 'online' | 'connecting' | 'offline'
  let fallbackPresenceKey = null;
  let networkListenersBound = false;
  let gridSize = {
    width: Config.GRID_WIDTH,
    height: Config.GRID_HEIGHT
  };

  let callbacks = {
    onPixelUpdate: () => {},
    onPixelsReload: () => {},
    onCanvasReset: () => {},
    onUserChange: () => {},
    onRealtimeStatus: () => {},
    onPresenceChange: () => {},
    onPixelError: () => {},
    onGridResize: () => {},
    onLeaderboardChange: () => {}
  };

  function getPresenceKey() {
    const storageKey = 'pixelwar_presence_id';
    try {
      let id = global.sessionStorage.getItem(storageKey);
      if (!id) {
        id =
          global.crypto && typeof global.crypto.randomUUID === 'function'
            ? global.crypto.randomUUID()
            : `p_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        global.sessionStorage.setItem(storageKey, id);
      }
      return id;
    } catch (_) {
      if (!fallbackPresenceKey) {
        fallbackPresenceKey = `p_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      }
      return fallbackPresenceKey;
    }
  }

  function normalizeUsername(username) {
    return typeof username === 'string' ? username.trim() : '';
  }

  function toInternalEmail(username) {
    return `${normalizeUsername(username).toLowerCase()}@${Config.SUPABASE.EMAIL_DOMAIN}`;
  }

  function getClient() {
    if (!client && global.supabase && typeof global.supabase.createClient === 'function') {
      client = global.supabase.createClient(
        Config.SUPABASE.URL,
        Config.SUPABASE.PUBLISHABLE_KEY
      );
    }
    return client;
  }

  async function fetchOwnProfile(userId) {
    const sb = getClient();
    if (!sb || !userId) return null;

    const { data, error } = await sb
      .from('profiles')
      .select('id, username, role, approved, created_at')
      .eq('id', userId)
      .maybeSingle();

    if (error || !data) return null;
    return data;
  }

  async function loadAllPixels() {
    const sb = getClient();
    if (!sb) return {};

    const nextCache = {};
    const pageSize = 1000;
    let from = 0;

    while (true) {
      const { data, error } = await sb
        .from('pixels')
        .select('x, y, color, author, updated_at')
        .range(from, from + pageSize - 1);

      if (error || !Array.isArray(data) || data.length === 0) break;

      for (const row of data) {
        nextCache[`${row.x},${row.y}`] = {
          color: row.color,
          author: row.author,
          updatedAt: row.updated_at ? Date.parse(row.updated_at) : Date.now()
        };
      }

      if (data.length < pageSize) break;
      from += pageSize;
    }

    canvasCache = nextCache;
    return canvasCache;
  }

  async function loadCanvasSettings() {
    const sb = getClient();
    if (!sb) return gridSize;

    const { data, error } = await sb
      .from('canvas_settings')
      .select('grid_width, grid_height')
      .eq('id', 1)
      .maybeSingle();

    if (!error && data) {
      gridSize = {
        width: data.grid_width,
        height: data.grid_height
      };
    }
    return gridSize;
  }

  function sortLeaderboard(list) {
    return list.sort((a, b) => {
      if (b.pixels_placed !== a.pixels_placed) {
        return b.pixels_placed - a.pixels_placed;
      }
      return a.username.localeCompare(b.username, 'fr', { sensitivity: 'base' });
    });
  }

  async function loadLeaderboard() {
    const sb = getClient();
    if (!sb) return leaderboardCache;

    const { data, error } = await sb
      .from('player_stats')
      .select('user_id, username, pixels_placed')
      .order('pixels_placed', { ascending: false })
      .order('username', { ascending: true })
      .limit(50);

    if (!error && Array.isArray(data)) {
      leaderboardCache = sortLeaderboard(data.slice());
    }
    return leaderboardCache;
  }

  function subscribeRealtime() {
    const sb = getClient();
    if (!sb) return;

    if (realtimeChannel) {
      sb.removeChannel(realtimeChannel);
    }

    realtimeChannel = sb
      .channel('pixel-war', {
        config: {
          presence: { key: getPresenceKey() }
        }
      })
      .on('presence', { event: 'sync' }, () => {
        if (!realtimeChannel) return;
        onlineCount = Object.keys(realtimeChannel.presenceState()).length;
        callbacks.onPresenceChange(onlineCount);
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pixels' },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldRow = payload.old;
            if (oldRow && typeof oldRow.x === 'number' && typeof oldRow.y === 'number') {
              delete canvasCache[`${oldRow.x},${oldRow.y}`];
              callbacks.onPixelUpdate(oldRow.x, oldRow.y, null);
            }
            return;
          }

          const row = payload.new;
          if (!row) return;
          const pixel = {
            color: row.color,
            author: row.author,
            updatedAt: row.updated_at ? Date.parse(row.updated_at) : Date.now()
          };
          canvasCache[`${row.x},${row.y}`] = pixel;
          callbacks.onPixelUpdate(row.x, row.y, pixel);
        }
      )
      .on('broadcast', { event: 'canvas_reset' }, () => {
        canvasCache = {};
        callbacks.onCanvasReset();
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        (payload) => {
          const updated = payload.new;
          if (payload.eventType === 'DELETE' && payload.old && currentUser && payload.old.id === currentUser.id) {
            currentUser = null;
            sb.auth.signOut().catch(() => {});
            callbacks.onUserChange(null);
            return;
          }
          if (updated && currentUser && updated.id === currentUser.id) {
            currentUser = updated;
            callbacks.onUserChange(currentUser);
          } else if (currentUser && currentUser.role === 'admin') {
            callbacks.onUserChange(currentUser);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'canvas_settings' },
        (payload) => {
          const row = payload.new;
          if (!row) return;
          if (row.grid_width !== gridSize.width || row.grid_height !== gridSize.height) {
            gridSize = {
              width: row.grid_width,
              height: row.grid_height
            };
            callbacks.onGridResize(gridSize.width, gridSize.height);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'player_stats' },
        (payload) => {
          if (payload.eventType === 'DELETE' && payload.old) {
            leaderboardCache = leaderboardCache.filter((r) => r.user_id !== payload.old.user_id);
            callbacks.onLeaderboardChange(getLeaderboard());
            return;
          }

          const row = payload.new;
          if (!row) return;
          const idx = leaderboardCache.findIndex((r) => r.user_id === row.user_id);
          const entry = {
            user_id: row.user_id,
            username: row.username,
            pixels_placed: row.pixels_placed
          };
          if (idx >= 0) {
            leaderboardCache[idx] = entry;
          } else {
            leaderboardCache.push(entry);
          }
          sortLeaderboard(leaderboardCache);
          callbacks.onLeaderboardChange(getLeaderboard());
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          if (global.navigator && global.navigator.onLine === false) {
            realtimeState = 'offline';
            callbacks.onRealtimeStatus('offline');
            return;
          }
          realtimeState = 'online';
          callbacks.onRealtimeStatus('online');
          if (realtimeChannel) {
            realtimeChannel.track({ online_at: new Date().toISOString() }).catch(() => {});
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          realtimeState = 'offline';
          onlineCount = 0;
          callbacks.onPresenceChange(0);
          callbacks.onRealtimeStatus('offline');
        } else {
          realtimeState = 'connecting';
          callbacks.onRealtimeStatus('connecting');
        }
      });
  }

  async function extractFunctionError(data, error, fallback) {
    if (data && data.error) return data.error;
    if (error && error.context && typeof error.context.json === 'function') {
      try {
        const body = await error.context.json();
        if (body && body.error) return body.error;
      } catch (_) {
        // Ignore les réponses non JSON
      }
    }
    return (error && error.message) || fallback;
  }

  /**
   * Initialise Supabase, restaure la session, charge la toile et démarre le Realtime.
   */
  async function init(userCallbacks = {}) {
    callbacks = { ...callbacks, ...userCallbacks };
    const sb = getClient();
    if (!sb) return;

    const { data: sessionData } = await sb.auth.getSession();
    const sessionUser = sessionData && sessionData.session ? sessionData.session.user : null;
    if (sessionUser) {
      currentUser = await fetchOwnProfile(sessionUser.id);
    }

    sb.auth.onAuthStateChange((_event, session) => {
      if (!session || !session.user) {
        if (currentUser !== null) {
          currentUser = null;
          callbacks.onUserChange(null);
        }
        return;
      }
      const uid = session.user.id;
      if (!currentUser || currentUser.id !== uid) {
        fetchOwnProfile(uid).then((profile) => {
          currentUser = profile;
          callbacks.onUserChange(currentUser);
        });
      }
    });

    if (!networkListenersBound) {
      networkListenersBound = true;
      global.addEventListener('offline', () => {
        realtimeState = 'offline';
        onlineCount = 0;
        callbacks.onPresenceChange(0);
        callbacks.onRealtimeStatus('offline');
      });
      global.addEventListener('online', async () => {
        realtimeState = 'connecting';
        callbacks.onRealtimeStatus('connecting');
        subscribeRealtime();
        await Promise.all([loadAllPixels(), loadLeaderboard()]);
        callbacks.onPixelsReload();
        callbacks.onLeaderboardChange(getLeaderboard());
      });
      global.addEventListener('pagehide', () => {
        if (realtimeChannel) {
          realtimeChannel.untrack().catch(() => {});
        }
      });
    }

    await Promise.all([loadCanvasSettings(), loadAllPixels(), loadLeaderboard()]);
    subscribeRealtime();
  }

  function getLeaderboard() {
    return leaderboardCache.slice();
  }

  function getGridSize() {
    return { width: gridSize.width, height: gridSize.height };
  }

  /**
   * Modifie librement la taille de la toile côté serveur (réservé admin via RLS).
   */
  async function setGridSize(targetSize) {
    const sb = getClient();
    if (!sb) return { ok: false, error: 'Client Supabase indisponible.' };

    const next = Math.round(Number(targetSize));
    if (!Number.isInteger(next) || next < Config.MIN_GRID_SIZE || next > 32767) {
      return {
        ok: false,
        error: `Saisissez une taille d'au moins ${Config.MIN_GRID_SIZE} pixels (max 32767).`
      };
    }

    const { data, error } = await sb
      .from('canvas_settings')
      .update({ grid_width: next, grid_height: next })
      .eq('id', 1)
      .select('grid_width, grid_height')
      .single();

    if (error || !data) {
      return { ok: false, error: (error && error.message) || 'Impossible de modifier la taille de la toile.' };
    }

    gridSize = { width: data.grid_width, height: data.grid_height };
    return { ok: true, size: getGridSize() };
  }

  function getCanvas() {
    return canvasCache;
  }

  function getPixel(x, y) {
    return canvasCache[`${x},${y}`] || null;
  }

  function nextCellSeq(key) {
    const seq = (cellWriteSeq.get(key) || 0) + 1;
    cellWriteSeq.set(key, seq);
    return seq;
  }

  /**
   * Met à jour optimistiquement le cache puis persiste sur Supabase (avec rollback si rejeté).
   */
  function savePixel(x, y, color, author) {
    const key = `${x},${y}`;
    const seq = nextCellSeq(key);
    const prevPixel = canvasCache[key] ? { ...canvasCache[key] } : null;
    const nextColor = color.toUpperCase();
    const pixel = {
      color: nextColor,
      author,
      updatedAt: Date.now()
    };
    canvasCache[key] = pixel;

    const sb = getClient();
    if (sb && currentUser) {
      sb.from('pixels')
        .upsert(
          {
            x,
            y,
            color: nextColor,
            author: currentUser.username,
            author_id: currentUser.id
          },
          { onConflict: 'x,y' }
        )
        .then(({ error }) => {
          if (error && cellWriteSeq.get(key) === seq) {
            if (prevPixel) {
              canvasCache[key] = prevPixel;
            } else {
              delete canvasCache[key];
            }
            callbacks.onPixelUpdate(x, y, prevPixel);
            callbacks.onPixelError(error.message || 'Impossible de sauvegarder le pixel.');
          }
        });
    }

    return pixel;
  }

  /**
   * Supprime optimistiquement un pixel puis appelle le RPC erase_pixel côté serveur.
   */
  function erasePixel(x, y) {
    const key = `${x},${y}`;
    const seq = nextCellSeq(key);
    const prevPixel = canvasCache[key] ? { ...canvasCache[key] } : null;
    delete canvasCache[key];

    const sb = getClient();
    if (sb && currentUser) {
      sb.rpc('erase_pixel', { p_x: x, p_y: y }).then(({ error }) => {
        if (error && cellWriteSeq.get(key) === seq) {
          if (prevPixel) {
            canvasCache[key] = prevPixel;
          }
          callbacks.onPixelUpdate(x, y, prevPixel);
          callbacks.onPixelError(error.message || 'Impossible d\'effacer le pixel.');
        }
      });
    }
  }

  /**
   * Réinitialise toute la toile en base (réservé admin via RLS) et prévient les clients.
   */
  async function resetCanvas() {
    const sb = getClient();
    if (!sb) return { ok: false, error: 'Client Supabase indisponible.' };

    const { error } = await sb.from('pixels').delete().gte('x', 0);
    if (error) {
      return { ok: false, error: error.message || 'Échec de la réinitialisation.' };
    }

    canvasCache = {};
    if (realtimeChannel) {
      await realtimeChannel.send({
        type: 'broadcast',
        event: 'canvas_reset',
        payload: {}
      });
    }
    return { ok: true };
  }

  /**
   * Retourne la liste complète des profils (réservé admin via RLS).
   */
  async function getUsers() {
    const sb = getClient();
    if (!sb) return [];
    const { data, error } = await sb
      .from('profiles')
      .select('id, username, role, approved, created_at')
      .order('created_at', { ascending: true });

    if (error || !Array.isArray(data)) return [];
    return data;
  }

  /**
   * Crée un compte via l'Edge Function `manage-accounts`.
   */
  async function createUser(username, password, options = {}) {
    const sb = getClient();
    if (!sb) return { ok: false, error: 'Client Supabase indisponible.' };

    const action = options.approved ? 'admin_create_user' : 'register';
    const { data, error } = await sb.functions.invoke('manage-accounts', {
      body: {
        action,
        username: normalizeUsername(username),
        password
      }
    });

    if (error || !data || !data.ok) {
      const msg = await extractFunctionError(data, error, 'Impossible de créer le compte.');
      return { ok: false, error: msg };
    }

    // Lors d'une inscription publique, connecte immédiatement le joueur en mode observation
    if (!options.approved) {
      const authRes = await authenticate(username, password);
      if (!authRes.ok) {
        return { ok: true, user: data.user };
      }
      return { ok: true, user: authRes.user };
    }

    return { ok: true, user: data.user };
  }

  /**
   * Authentifie un utilisateur via Supabase Auth (pseudo mappé en email interne).
   */
  async function authenticate(username, password) {
    const sb = getClient();
    if (!sb) return { ok: false, error: 'Client Supabase indisponible.' };

    const cleanName = normalizeUsername(username);
    if (!cleanName || !password) {
      return { ok: false, error: 'Veuillez renseigner pseudo et mot de passe.' };
    }

    const { data, error } = await sb.auth.signInWithPassword({
      email: toInternalEmail(cleanName),
      password
    });

    if (error || !data || !data.user) {
      return { ok: false, error: 'Pseudo ou mot de passe incorrect.' };
    }

    const profile = await fetchOwnProfile(data.user.id);
    if (!profile) {
      await sb.auth.signOut();
      return { ok: false, error: 'Profil utilisateur introuvable.' };
    }

    currentUser = profile;
    return { ok: true, user: profile };
  }

  /**
   * Approuve ou révoque un compte (RLS vérifie le rôle admin).
   */
  async function setUserApproval(userId, approved) {
    const sb = getClient();
    if (!sb) return { ok: false, error: 'Client Supabase indisponible.' };

    const { data, error } = await sb
      .from('profiles')
      .update({ approved: Boolean(approved) })
      .eq('id', userId)
      .select('id, username, role, approved, created_at')
      .single();

    if (error || !data) {
      return { ok: false, error: (error && error.message) || 'Action refusée.' };
    }

    if (currentUser && currentUser.id === data.id) {
      currentUser = data;
    }
    return { ok: true, user: data };
  }

  /**
   * Supprime un compte utilisateur via l'Edge Function `manage-accounts`.
   */
  async function deleteUser(userId) {
    const sb = getClient();
    if (!sb) return { ok: false, error: 'Client Supabase indisponible.' };

    const { data, error } = await sb.functions.invoke('manage-accounts', {
      body: {
        action: 'admin_delete_user',
        userId
      }
    });

    if (error || !data || !data.ok) {
      const msg = await extractFunctionError(data, error, 'Impossible de supprimer ce compte.');
      return { ok: false, error: msg };
    }

    return { ok: true };
  }

  function getCurrentUser() {
    return currentUser;
  }

  async function clearCurrentSession() {
    const sb = getClient();
    currentUser = null;
    if (sb) {
      await sb.auth.signOut();
    }
  }

  function getOnlineCount() {
    return onlineCount;
  }

  function getRealtimeState() {
    return realtimeState;
  }

  PixelWar.Storage = {
    init,
    getGridSize,
    setGridSize,
    expandGridSize: setGridSize,
    getOnlineCount,
    getRealtimeState,
    getLeaderboard,
    getCanvas,
    getPixel,
    savePixel,
    erasePixel,
    resetCanvas,
    getUsers,
    createUser,
    authenticate,
    setUserApproval,
    deleteUser,
    getCurrentUser,
    clearCurrentSession
  };
})(window);
