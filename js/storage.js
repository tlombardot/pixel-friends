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
  let sharedMasksCache = [];
  let cosmeticsById = new Map();
  let cosmeticsByUsername = new Map();
  let ownWorkshopStats = {
    masks500: 0,
    masks800: 0,
    masksCompleted: 0,
    lastBucketAt: 0
  };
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
    onLeaderboardChange: () => {},
    onSharedMasksChange: () => {},
    onOwnStatsChange: () => {},
    onCosmeticsChange: () => {},
    onRemotePixelEffect: () => {}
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
      .select('user_id, username, pixels_placed, masks_completed, last_bucket_at')
      .order('pixels_placed', { ascending: false })
      .order('username', { ascending: true })
      .limit(50);

    if (!error && Array.isArray(data)) {
      leaderboardCache = sortLeaderboard(data.slice());
      rebuildCosmeticsUsernameIndex();
    }
    return leaderboardCache;
  }

  function normalizeCosmeticsRow(row) {
    if (!row || !row.user_id) return null;
    const shelf = Array.isArray(row.shelf_layout) ? row.shelf_layout.slice(0, 6) : [null, null, null, null, null, null];
    while (shelf.length < 6) shelf.push(null);
    return {
      user_id: row.user_id,
      tokens: Number(row.tokens || 0),
      last_token_pixel_milestone: Number(row.last_token_pixel_milestone || 0),
      inventory: row.inventory && typeof row.inventory === 'object' ? row.inventory : {},
      discovered_recipes: Array.isArray(row.discovered_recipes) ? row.discovered_recipes : [],
      equipped_effect: typeof row.equipped_effect === 'string' ? row.equipped_effect : 'effect_classic',
      equipped_badges: Array.isArray(row.equipped_badges) ? row.equipped_badges.slice(0, 3) : [],
      profile_frame: typeof row.profile_frame === 'string' ? row.profile_frame : 'frame_default',
      shelf_layout: shelf
    };
  }

  function rebuildCosmeticsUsernameIndex() {
    cosmeticsByUsername = new Map();
    for (const row of leaderboardCache) {
      const cos = cosmeticsById.get(row.user_id);
      if (cos && row.username) {
        cosmeticsByUsername.set(row.username.toLowerCase(), cos);
      }
    }
    if (currentUser && currentUser.username) {
      const own = cosmeticsById.get(currentUser.id);
      if (own) {
        cosmeticsByUsername.set(currentUser.username.toLowerCase(), own);
      }
    }
  }

  async function loadAllCosmetics() {
    const sb = getClient();
    if (!sb || !currentUser || !currentUser.approved) {
      cosmeticsById = new Map();
      cosmeticsByUsername = new Map();
      return;
    }

    const { data, error } = await sb
      .from('player_cosmetics')
      .select('user_id, tokens, last_token_pixel_milestone, inventory, discovered_recipes, equipped_effect, equipped_badges, profile_frame, shelf_layout');

    if (!error && Array.isArray(data)) {
      const next = new Map();
      for (const raw of data) {
        const norm = normalizeCosmeticsRow(raw);
        if (norm) next.set(norm.user_id, norm);
      }
      cosmeticsById = next;
      rebuildCosmeticsUsernameIndex();
    }
  }

  async function loadOwnWorkshopStats() {
    const sb = getClient();
    if (!sb || !currentUser || !currentUser.approved) {
      ownWorkshopStats = { masks500: 0, masks800: 0, masksCompleted: 0, lastBucketAt: 0 };
      return ownWorkshopStats;
    }

    const [{ data: statsRow }, { data: completedRows }] = await Promise.all([
      sb
        .from('player_stats')
        .select('pixels_placed, masks_completed, last_bucket_at')
        .eq('user_id', currentUser.id)
        .maybeSingle(),
      sb
        .from('completed_masks')
        .select('total_pixels')
        .eq('user_id', currentUser.id)
    ]);

    let m500 = 0;
    let m800 = 0;
    if (Array.isArray(completedRows)) {
      for (const r of completedRows) {
        if ((r.total_pixels || 0) >= 500) m500++;
        if ((r.total_pixels || 0) >= 800) m800++;
      }
    }

    ownWorkshopStats = {
      masks500: m500,
      masks800: m800,
      masksCompleted: statsRow ? Number(statsRow.masks_completed || 0) : 0,
      lastBucketAt: statsRow && statsRow.last_bucket_at ? Date.parse(statsRow.last_bucket_at) : 0
    };
    return ownWorkshopStats;
  }

  async function loadSharedMasks() {
    const sb = getClient();
    if (!sb || !currentUser || !currentUser.approved) {
      sharedMasksCache = [];
      return sharedMasksCache;
    }

    const { data, error } = await sb
      .from('shared_masks')
      .select('id, creator_id, creator_name, title, x, y, width, height, image_data, total_pixels, created_at')
      .order('created_at', { ascending: false });

    if (!error && Array.isArray(data)) {
      sharedMasksCache = data;
    }
    return sharedMasksCache;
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
      .on('broadcast', { event: 'pixel_effect' }, ({ payload }) => {
        if (!payload || typeof payload.x !== 'number' || typeof payload.y !== 'number') return;
        callbacks.onRemotePixelEffect(payload);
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
            pixels_placed: row.pixels_placed,
            masks_completed: row.masks_completed || 0,
            last_bucket_at: row.last_bucket_at || null
          };
          if (idx >= 0) {
            leaderboardCache[idx] = entry;
          } else {
            leaderboardCache.push(entry);
          }
          sortLeaderboard(leaderboardCache);
          if (currentUser && row.user_id === currentUser.id) {
            ownWorkshopStats.masksCompleted = entry.masks_completed;
            if (entry.last_bucket_at) {
              ownWorkshopStats.lastBucketAt = Date.parse(entry.last_bucket_at);
            }
            callbacks.onOwnStatsChange(getCurrentUserStats());
          }
          callbacks.onLeaderboardChange(getLeaderboard());
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'shared_masks' },
        () => {
          loadSharedMasks().then((list) => callbacks.onSharedMasksChange(list.slice()));
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'player_cosmetics' },
        (payload) => {
          if (payload.eventType === 'DELETE' && payload.old && payload.old.user_id) {
            cosmeticsById.delete(payload.old.user_id);
            rebuildCosmeticsUsernameIndex();
            callbacks.onCosmeticsChange(getOwnCosmetics());
            return;
          }
          const norm = normalizeCosmeticsRow(payload.new);
          if (!norm) return;
          cosmeticsById.set(norm.user_id, norm);
          rebuildCosmeticsUsernameIndex();
          callbacks.onCosmeticsChange(getOwnCosmetics());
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
          sharedMasksCache = [];
          cosmeticsById = new Map();
          cosmeticsByUsername = new Map();
          ownWorkshopStats = { masks500: 0, masks800: 0, masksCompleted: 0, lastBucketAt: 0 };
          callbacks.onUserChange(null);
          callbacks.onSharedMasksChange([]);
          callbacks.onOwnStatsChange(getCurrentUserStats());
          callbacks.onCosmeticsChange(null);
        }
        return;
      }
      const uid = session.user.id;
      if (!currentUser || currentUser.id !== uid) {
        fetchOwnProfile(uid).then(async (profile) => {
          currentUser = profile;
          await Promise.all([loadSharedMasks(), loadOwnWorkshopStats(), loadAllCosmetics()]);
          callbacks.onUserChange(currentUser);
          callbacks.onSharedMasksChange(getSharedMasks());
          callbacks.onOwnStatsChange(getCurrentUserStats());
          callbacks.onCosmeticsChange(getOwnCosmetics());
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

    await Promise.all([
      loadCanvasSettings(),
      loadAllPixels(),
      loadLeaderboard(),
      loadSharedMasks(),
      loadOwnWorkshopStats(),
      loadAllCosmetics()
    ]);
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
    await Promise.all([loadSharedMasks(), loadOwnWorkshopStats(), loadAllCosmetics()]);
    callbacks.onSharedMasksChange(getSharedMasks());
    callbacks.onOwnStatsChange(getCurrentUserStats());
    callbacks.onCosmeticsChange(getOwnCosmetics());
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
    sharedMasksCache = [];
    cosmeticsById = new Map();
    cosmeticsByUsername = new Map();
    ownWorkshopStats = { masks500: 0, masks800: 0, masksCompleted: 0, lastBucketAt: 0 };
    if (sb) {
      await sb.auth.signOut();
    }
    callbacks.onSharedMasksChange([]);
    callbacks.onOwnStatsChange(getCurrentUserStats());
    callbacks.onCosmeticsChange(null);
  }

  function getOwnCosmetics() {
    if (!currentUser) return null;
    return cosmeticsById.get(currentUser.id) || {
      user_id: currentUser.id,
      tokens: 0,
      last_token_pixel_milestone: 0,
      inventory: {},
      discovered_recipes: [],
      equipped_effect: 'effect_classic',
      equipped_badges: [],
      profile_frame: 'frame_default',
      shelf_layout: [null, null, null, null, null, null]
    };
  }

  function getPlayerCosmeticsById(userId) {
    if (!userId) return null;
    return cosmeticsById.get(userId) || null;
  }

  function getPlayerCosmeticsByUsername(username) {
    if (!username) return null;
    return cosmeticsByUsername.get(username.toLowerCase()) || null;
  }

  function mergeOwnCosmeticsPatch(patch) {
    if (!currentUser || !patch) return;
    const base = getOwnCosmetics();
    const merged = normalizeCosmeticsRow({ ...base, ...patch, user_id: currentUser.id });
    cosmeticsById.set(currentUser.id, merged);
    rebuildCosmeticsUsernameIndex();
    callbacks.onCosmeticsChange(merged);
  }

  async function syncLootTokens(tryBonus = false) {
    const sb = getClient();
    if (!sb || !currentUser || !currentUser.approved) return { ok: false };

    const { data, error } = await sb.rpc('sync_loot_tokens', {
      p_try_bonus: Boolean(tryBonus)
    });
    if (error || !data) {
      return { ok: false, error: error && error.message };
    }
    mergeOwnCosmeticsPatch(data);
    return { ok: true, ...data };
  }

  async function openCapsule() {
    const sb = getClient();
    if (!sb || !currentUser || !currentUser.approved) {
      return { ok: false, error: 'Connecte-toi avec un compte validé pour ouvrir une capsule.' };
    }
    const { data, error } = await sb.rpc('open_capsule');
    if (error || !data) {
      return { ok: false, error: (error && error.message) || 'Impossible d\'ouvrir la capsule.' };
    }
    mergeOwnCosmeticsPatch({ tokens: data.tokens, inventory: data.inventory });
    return { ok: true, ...data };
  }

  async function fuseItems(mode, itemIds) {
    const sb = getClient();
    if (!sb || !currentUser || !currentUser.approved) {
      return { ok: false, error: 'Connecte-toi avec un compte validé pour fusionner.' };
    }
    const { data, error } = await sb.rpc('fuse_items', {
      p_mode: mode,
      p_item_ids: itemIds
    });
    if (error || !data) {
      return { ok: false, error: (error && error.message) || 'Impossible de lancer la fusion.' };
    }
    mergeOwnCosmeticsPatch({
      inventory: data.inventory,
      discovered_recipes: data.discovered_recipes
    });
    return { ok: true, ...data };
  }

  async function saveAtelierProfile({ equippedEffect, equippedBadges, profileFrame, shelfLayout }) {
    const sb = getClient();
    if (!sb || !currentUser || !currentUser.approved) {
      return { ok: false, error: 'Connecte-toi avec un compte validé.' };
    }
    const { data, error } = await sb.rpc('save_atelier_profile', {
      p_equipped_effect: equippedEffect || 'effect_classic',
      p_equipped_badges: Array.isArray(equippedBadges) ? equippedBadges : [],
      p_profile_frame: profileFrame || 'frame_default',
      p_shelf_layout: Array.isArray(shelfLayout) ? shelfLayout : [null, null, null, null, null, null]
    });
    if (error || !data) {
      return { ok: false, error: (error && error.message) || 'Impossible d\'enregistrer la carte.' };
    }
    mergeOwnCosmeticsPatch(data);
    return { ok: true, ...data };
  }

  function broadcastPixelEffect(x, y, color, effectId) {
    if (!realtimeChannel || !currentUser || !effectId || effectId === 'effect_classic') return;
    realtimeChannel.send({
      type: 'broadcast',
      event: 'pixel_effect',
      payload: {
        x,
        y,
        color,
        effectId,
        userId: currentUser.id
      }
    }).catch(() => {});
  }

  function getOnlineCount() {
    return onlineCount;
  }

  function getRealtimeState() {
    return realtimeState;
  }

  function getSharedMasks() {
    return sharedMasksCache.slice();
  }

  async function publishSharedMask({ title, x, y, width, height, imageData, totalPixels }) {
    const sb = getClient();
    if (!sb || !currentUser || !currentUser.approved) {
      return { ok: false, error: 'Compte validé requis pour partager un masque.' };
    }
    const cleanTitle = typeof title === 'string' ? title.trim().slice(0, 40) : '';
    if (!cleanTitle) {
      return { ok: false, error: 'Donnez un nom à votre chantier (1 à 40 car.).' };
    }

    const { data, error } = await sb
      .from('shared_masks')
      .upsert(
        {
          creator_id: currentUser.id,
          creator_name: currentUser.username,
          title: cleanTitle,
          x: Math.round(x),
          y: Math.round(y),
          width: Math.round(width),
          height: Math.round(height),
          image_data: imageData,
          total_pixels: Math.round(totalPixels)
        },
        { onConflict: 'creator_id' }
      )
      .select('id, creator_id, creator_name, title, x, y, width, height, image_data, total_pixels, created_at')
      .single();

    if (error || !data) {
      return { ok: false, error: (error && error.message) || 'Impossible de publier le chantier.' };
    }

    await loadSharedMasks();
    callbacks.onSharedMasksChange(getSharedMasks());
    return { ok: true, sharedMask: data };
  }

  async function deleteSharedMask(maskId) {
    const sb = getClient();
    if (!sb || !currentUser) return { ok: false, error: 'Connexion requise.' };

    const { error } = await sb.from('shared_masks').delete().eq('id', maskId);
    if (error) {
      return { ok: false, error: error.message || 'Impossible de supprimer ce chantier.' };
    }

    sharedMasksCache = sharedMasksCache.filter((m) => m.id !== maskId);
    callbacks.onSharedMasksChange(getSharedMasks());
    return { ok: true };
  }

  function getCurrentUserStats() {
    if (!currentUser) {
      return { pixelsPlaced: 0, masksCompleted: 0, masks500: 0, masks800: 0, lastBucketAt: 0 };
    }
    const lbRow = leaderboardCache.find((r) => r.user_id === currentUser.id);
    return {
      pixelsPlaced: lbRow ? Number(lbRow.pixels_placed || 0) : 0,
      masksCompleted: Math.max(
        ownWorkshopStats.masksCompleted,
        lbRow ? Number(lbRow.masks_completed || 0) : 0
      ),
      masks500: ownWorkshopStats.masks500,
      masks800: ownWorkshopStats.masks800,
      lastBucketAt: ownWorkshopStats.lastBucketAt
    };
  }

  async function claimMaskCompletion(maskKey, totalPixels, x, y, width, height) {
    const sb = getClient();
    if (!sb || !currentUser || !currentUser.approved) return { ok: false };

    const { data, error } = await sb.rpc('claim_mask_completion', {
      p_mask_key: maskKey,
      p_total_pixels: totalPixels,
      p_x: x,
      p_y: y,
      p_width: width,
      p_height: height
    });

    if (error || !data) {
      return { ok: false, error: error && error.message };
    }

    ownWorkshopStats.masksCompleted = Number(data.masks_completed || ownWorkshopStats.masksCompleted);
    ownWorkshopStats.masks500 = Number(data.masks_500 || ownWorkshopStats.masks500);
    ownWorkshopStats.masks800 = Number(data.masks_800 || ownWorkshopStats.masks800);
    callbacks.onOwnStatsChange(getCurrentUserStats());
    return { ok: true, ...data };
  }

  async function placePixelBatch(cells) {
    const sb = getClient();
    if (!sb || !currentUser || !currentUser.approved) {
      return { ok: false, error: 'Compte validé requis.' };
    }

    const { data, error } = await sb.rpc('place_pixel_batch', {
      p_pixels: cells
    });

    if (error || !data) {
      return { ok: false, error: (error && error.message) || 'Échec du Mini-Seau.' };
    }

    const placed = Array.isArray(data.placed) ? data.placed : [];
    const now = Date.now();
    for (const item of placed) {
      canvasCache[`${item.x},${item.y}`] = {
        color: item.color,
        author: currentUser.username,
        updatedAt: now
      };
    }
    if (placed.length > 0) {
      ownWorkshopStats.lastBucketAt = now;
      callbacks.onOwnStatsChange(getCurrentUserStats());
    }

    return { ok: true, placed, skipped: Number(data.skipped || 0) };
  }

  /**
   * Regroupe côté client (0 requête) les joueurs actifs et leur dernier pixel posé pour le Radar.
   */
  function getRadarData(sinceTs) {
    const now = Date.now();
    const liveCutoff = now - ((Config.RULES && Config.RULES.radarLiveWindowMs) || 15 * 60 * 1000);
    const visitCutoff = Number.isFinite(sinceTs) && sinceTs > 0 ? sinceTs : liveCutoff;
    const scanCutoff = Math.min(liveCutoff, visitCutoff);

    const playerMap = new Map();
    const recentPixels = [];

    for (const [key, pixel] of Object.entries(canvasCache)) {
      if (!pixel || !pixel.updatedAt || pixel.updatedAt < scanCutoff) continue;
      const comma = key.indexOf(',');
      if (comma === -1) continue;
      const x = Number(key.slice(0, comma));
      const y = Number(key.slice(comma + 1));
      if (!Number.isInteger(x) || !Number.isInteger(y)) continue;

      if (pixel.updatedAt >= visitCutoff && recentPixels.length < 2000) {
        recentPixels.push({ x, y, updatedAt: pixel.updatedAt });
      }

      const author = pixel.author || 'Anonyme';
      let p = playerMap.get(author);
      if (!p) {
        p = {
          author,
          count: 0,
          liveCount: 0,
          latestAt: 0,
          lastX: x,
          lastY: y
        };
        playerMap.set(author, p);
      }

      p.count += 1;
      if (pixel.updatedAt >= liveCutoff) {
        p.liveCount += 1;
      }
      if (pixel.updatedAt >= p.latestAt) {
        p.latestAt = pixel.updatedAt;
        p.lastX = x;
        p.lastY = y;
      }
    }

    const players = Array.from(playerMap.values()).map((p) => ({
      ...p,
      isLive: p.liveCount > 0
    }));

    players.sort((a, b) => {
      if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
      return b.latestAt - a.latestAt;
    });

    return {
      players,
      recentPixels,
      totalNew: recentPixels.length
    };
  }

  PixelWar.Storage = {
    init,
    getGridSize,
    setGridSize,
    expandGridSize: setGridSize,
    getOnlineCount,
    getRealtimeState,
    getLeaderboard,
    getCurrentUserStats,
    claimMaskCompletion,
    placePixelBatch,
    getSharedMasks,
    publishSharedMask,
    deleteSharedMask,
    getRadarData,
    getOwnCosmetics,
    getPlayerCosmeticsById,
    getPlayerCosmeticsByUsername,
    syncLootTokens,
    openCapsule,
    fuseItems,
    saveAtelierProfile,
    broadcastPixelEffect,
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
