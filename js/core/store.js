/* AgroNex AI - localStorage-backed store (prefix agronex_), with in-memory fallback.
   Keys: session, lang, theme, activeFarmId, db.users, db.farms, db.diseaseHistory, db.chat,
         cache.weather.<lat>,<lon> */
(function (g) {
  'use strict';
  var AN = g.AgroNex;
  var PREFIX = (AN.config && AN.config.STORAGE_PREFIX) || 'agronex_';

  var backend = null, mem = {};
  try {
    var ls = g.localStorage;
    if (ls) { ls.setItem(PREFIX + '__t', '1'); ls.removeItem(PREFIX + '__t'); backend = ls; }
  } catch (e) { backend = null; }
  var persistent = !!backend;

  var subs = {}; // key -> [fn]; '*' = all
  function notify(key, value) {
    (subs[key] || []).concat(subs['*'] || []).forEach(function (fn) {
      try { fn(value, key); } catch (e) { if (g.console) console.error('[store] subscriber error', e); }
    });
  }
  function rawGet(k) { return backend ? backend.getItem(PREFIX + k) : (Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null); }
  function rawSet(k, s) { if (backend) backend.setItem(PREFIX + k, s); else mem[k] = s; }
  function rawDel(k) { if (backend) backend.removeItem(PREFIX + k); else delete mem[k]; }

  var S = AN.store = {
    isPersistent: function () { return persistent; },

    get: function (key, fallback) {
      var s;
      try { s = rawGet(key); } catch (e) { return fallback; }
      if (s === null || s === undefined) return fallback;
      try { return JSON.parse(s); } catch (e) { return fallback; }
    },
    /** Returns true on success; false (and emits 'store:error') if storage is full/unavailable. */
    set: function (key, value) {
      try {
        if (value === undefined) rawDel(key); else rawSet(key, JSON.stringify(value));
      } catch (e) {
        if (AN.events) AN.events.emit('store:error', { key: key, error: e });
        if (g.console) console.warn('[store] could not persist ' + key, e);
        return false;
      }
      notify(key, value);
      return true;
    },
    update: function (key, fn, fallback) {
      var next = fn(S.get(key, fallback));
      S.set(key, next);
      return next;
    },
    remove: function (key) { try { rawDel(key); } catch (e) { /* ignore */ } notify(key, undefined); },
    has: function (key) { try { return rawGet(key) !== null; } catch (e) { return false; } },
    /** Subscribe to a key ('*' for all). Returns unsubscribe. */
    subscribe: function (key, fn) {
      (subs[key] = subs[key] || []).push(fn);
      return function () { subs[key] = (subs[key] || []).filter(function (f) { return f !== fn; }); };
    },
    keys: function (startsWith) {
      var out = [], k;
      if (backend) {
        for (var i = 0; i < backend.length; i++) {
          k = backend.key(i);
          if (k && k.indexOf(PREFIX) === 0) out.push(k.slice(PREFIX.length));
        }
      } else out = Object.keys(mem);
      return startsWith ? out.filter(function (x) { return x.indexOf(startsWith) === 0; }) : out;
    },

    // ---- session helpers: session = { token, user } ----
    getSession: function () { return S.get('session', null); },
    setSession: function (s) { return S.set('session', s || undefined); },
    getUser: function () { var s = S.getSession(); return s && s.user ? s.user : null; },
    isLoggedIn: function () { return !!S.getUser(); },
    getActiveFarmId: function () { return S.get('activeFarmId', null); },
    setActiveFarmId: function (id) { return S.set('activeFarmId', id || undefined); },

    // ---- seeding ----
    /** Map of store key -> AgroNex.data property holding seed records. */
    seedMap: { 'db.users': 'users', 'db.farms': 'farms', 'db.diseaseHistory': 'diseaseHistory', 'db.chat': 'chat' },
    /** Copy seed data (js/data/*) into db.* keys that are still empty. Returns list of keys seeded. */
    seedIfEmpty: function () {
      var seeded = [];
      Object.keys(S.seedMap).forEach(function (key) {
        if (S.has(key)) return;
        var src = AN.data && AN.data[S.seedMap[key]];
        if (typeof src === 'function') src = src();
        S.set(key, src !== undefined ? JSON.parse(JSON.stringify(src)) : []);
        seeded.push(key);
      });
      return seeded;
    },
    /** Bring demo data saved by an older seed up to date (location of the sample farm and farmer).
        Only touches records still holding the old seed values, so user edits are kept. */
    migrateSeed: function () {
      var ver = (AN.config && AN.config.SEED_VERSION) || 1;
      if (S.get('seedVersion', 1) >= ver) return false;
      var L = AN.config.DEFAULT_LOCATION, OLD = 'Pimpalgaon Baswant';
      var farms = S.get('db.farms', null);
      if (farms && farms.length) {
        farms.forEach(function (f) {
          if (f.id === 'farm_nashik' && f.village === OLD) { f.village = L.village; f.district = L.district; f.lat = L.lat; f.lon = L.lon; }
        });
        S.set('db.farms', farms);
      }
      var users = S.get('db.users', null);
      var fix = function (u) { if (u && u.id === 'user_farmer1' && u.village === OLD) { u.village = L.village; u.district = L.district; } return u; };
      if (users && users.length) { users.forEach(fix); S.set('db.users', users); }
      var sess = S.get('session', null);
      if (sess && sess.user) { fix(sess.user); S.set('session', sess); }
      S.keys('cache.weather.').forEach(function (k) { S.remove(k); });
      S.set('seedVersion', ver);
      return true;
    },
    /** Wipe demo databases, caches and session (keeps lang/theme), then re-seed. */
    resetDemo: function () {
      S.keys().forEach(function (k) {
        if (k.indexOf('db.') === 0 || k.indexOf('cache.') === 0 || k === 'session' || k === 'activeFarmId') S.remove(k);
      });
      S.seedIfEmpty();
      S.set('seedVersion', (AN.config && AN.config.SEED_VERSION) || 1);
      if (AN.events) AN.events.emit('store:reset');
    }
  };

  // cross-tab changes
  if (g.addEventListener && backend) {
    g.addEventListener('storage', function (e) {
      if (e.key && e.key.indexOf(PREFIX) === 0) notify(e.key.slice(PREFIX.length), S.get(e.key.slice(PREFIX.length)));
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
