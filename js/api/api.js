/* AgroNex AI - API facade. Every function returns Promise<Envelope>, never throws.
   Data mode is per session: 'remote' (FastAPI backend) vs 'demo' (localStorage, JalTantra-like).
   DATA calls (auth, farms, crops, records) in a remote session go to the backend and RETURN failures (no silent local writes).
   COMPUTE calls (weather, crop, irrigation, disease.predict, assistant, decision) try the backend and, on NETWORK/5xx/timeout
   (or a not-yet-implemented route), fall back to the in-browser mock/engine with meta.source = 'local-fallback'. 4xx are returned. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, H = AN.http, S = AN.store, U = AN.util;
  var MK = AN.api.mock;
  var API = AN.api;

  function cfg() { return AN.config.API || {}; }
  function enc(x) { return encodeURIComponent(x); }

  /** Should this module use the backend right now? */
  function remote(mod) {
    var m = (cfg().modes || {})[mod];
    if (m === 'mock' || m === 'local') return false;
    if (m === 'remote') return true;
    return H.dataMode() === 'remote';
  }
  function guard(fn) {
    try { return Promise.resolve(fn()).catch(function (e) { return H.fail('SERVER', e && e.message, null, { source: 'mock' }); }); }
    catch (e) { return Promise.resolve(H.fail('SERVER', e && e.message, null, { source: 'mock' })); }
  }
  /** DATA call: remote -> backend envelope as-is; demo -> mock. */
  function data(mod, remoteFn, mockFn) { return guard(function () { return remote(mod) ? remoteFn() : mockFn(); }); }
  /** COMPUTE call: remote -> backend, fall back to local on unavailability. */
  function compute(mod, remoteFn, localFn) {
    return guard(function () {
      if (!remote(mod)) return localFn();
      return remoteFn().then(function (env) {
        if (!H.isUnavailable(env)) return env;
        return Promise.resolve(localFn()).then(function (l) {
          if (l && l.meta) {
            l.meta.fallbackFrom = env.error && env.error.code;
            l.meta.isSample = l.meta.isSample !== false || l.meta.weatherSource === 'fallback';
            l.meta.source = 'local-fallback';
          }
          return l;
        });
      });
    });
  }

  // ---------------- mode detection ----------------
  var reachable = false, timer = null, inflight = null;
  function effectiveMode() {
    var s = S.getSession();
    if (s && s.token) return H.dataMode();
    return reachable ? 'remote' : 'demo';
  }
  function syncMode() {
    var m = effectiveMode(), cur = AN.config.runtime.backendMode;
    AN.config.runtime.backendMode = m;
    if (AN.shell && typeof AN.shell.setMode === 'function') { try { AN.shell.setMode(m); } catch (e) { /* shell not mounted yet */ } }
    if (m !== cur && AN.events) AN.events.emit('backend:mode', m);
    return m;
  }
  function ping() {
    if (inflight) return inflight;
    inflight = H.request('GET', cfg().healthPath || '/api/health', { auth: false, timeoutMs: 1500 }).then(function (env) {
      reachable = !!env.ok;
      AN.config.runtime.backendChecked = true;
      inflight = null;
      return syncMode();
    });
    return inflight;
  }
  /** Ping the backend (1.5 s timeout) -> 'remote' | 'demo'; re-checks every 60 s. */
  API.init = function () {
    if (!timer && typeof setInterval === 'function') {
      timer = setInterval(function () { ping(); }, 60000);
      if (timer && timer.unref) timer.unref();
    }
    return ping();
  };
  API.recheck = ping;
  API.mode = function () { return H.dataMode(); };

  // ---------------- auth ----------------
  function startSession(env, mode) {
    if (env.ok && env.data && env.data.token) {
      S.setSession({ token: env.data.token, user: env.data.user, mode: mode });
      syncMode();
    }
    return env;
  }
  function authCall(mode, p) {
    return p.then(function (env) {
      if (!env.ok && env.error.code === 'NETWORK') ping(); // backend vanished: refresh the mode indicator
      return env;
    });
  }
  API.auth = {
    login: function (b) {
      return guard(function () {
        var mode = remote('auth') ? 'remote' : 'demo';
        var p = mode === 'remote' ? H.request('POST', '/api/auth/login', { json: { phone: String((b || {}).phone || ''), password: String((b || {}).password || '') }, auth: false }) : MK.auth.login(b);
        return authCall(mode, p).then(function (env) { return startSession(env, mode); });
      });
    },
    register: function (b) {
      return guard(function () {
        var mode = remote('auth') ? 'remote' : 'demo';
        var p = mode === 'remote' ? H.request('POST', '/api/auth/register', { json: b, auth: false }) : MK.auth.register(b);
        return authCall(mode, p).then(function (env) { return startSession(env, mode); });
      });
    },
    me: function () {
      return data('auth', function () {
        return H.request('GET', '/api/auth/me').then(function (env) {
          var s = S.getSession();
          if (env.ok && s) S.setSession(Object.assign({}, s, { user: env.data }));
          return env;
        });
      }, function () { return MK.auth.me(); });
    },
    logout: function () {
      return guard(function () {
        var wasRemote = H.dataMode() === 'remote' && !!H.token();
        var p = wasRemote ? H.request('POST', '/api/auth/logout', { noExpire: true }) : Promise.resolve(H.ok({}));
        return p.then(function () {
          S.setSession(null);
          syncMode();
          return H.ok({}, { source: wasRemote ? 'remote' : 'mock' }); // always signed out locally, even if the call failed
        });
      });
    }
  };

  // ---------------- farms ----------------
  var FM = MK.farms;
  API.farms = {
    list: function () { return data('farms', function () { return H.request('GET', '/api/farms'); }, function () { return FM.list(); }); },
    get: function (id) { return data('farms', function () { return H.request('GET', '/api/farms/' + enc(id)); }, function () { return FM.get(id); }); },
    create: function (b) { return data('farms', function () { return H.request('POST', '/api/farms', { json: b }); }, function () { return FM.create(b); }); },
    update: function (id, p) { return data('farms', function () { return H.request('PATCH', '/api/farms/' + enc(id), { json: p }); }, function () { return FM.update(id, p); }); },
    remove: function (id) { return data('farms', function () { return H.request('DELETE', '/api/farms/' + enc(id)); }, function () { return FM.remove(id); }); },
    addCrop: function (fid, b) { return data('farms', function () { return H.request('POST', '/api/farms/' + enc(fid) + '/crops', { json: b }); }, function () { return FM.addCrop(fid, b); }); },
    updateCrop: function (fid, cid, p) { return data('farms', function () { return H.request('PATCH', '/api/farms/' + enc(fid) + '/crops/' + enc(cid), { json: p }); }, function () { return FM.updateCrop(fid, cid, p); }); },
    removeCrop: function (fid, cid) { return data('farms', function () { return H.request('DELETE', '/api/farms/' + enc(fid) + '/crops/' + enc(cid)); }, function () { return FM.removeCrop(fid, cid); }); }
  };

  // ---------------- disease ----------------
  API.disease = {
    /** predict({image: File, cropHint?, farmId?}) */
    predict: function (req) {
      req = req || {};
      return compute('disease', function () {
        if (!req.image) return Promise.resolve(H.fail('VALIDATION', 'An image is required', 'image'));
        var fd = new g.FormData();
        fd.append('image', req.image, req.image.name || 'leaf.jpg');
        if (req.cropHint) fd.append('cropHint', req.cropHint);
        if (req.farmId) fd.append('farmId', req.farmId);
        return H.request('POST', '/api/disease/predict', { form: fd, timeoutMs: 20000 }).then(function (env) {
          // backend does not receive the image thumbnail; build it client-side for display only
          if (env.ok && env.data && !env.data.imageThumb && g.document) {
            return Promise.resolve(U.imageToThumb(req.image)).then(function (th) { env.data.imageThumb = th; return env; }, function () { return env; });
          }
          return env;
        });
      }, function () { return MK.disease.predict(req, { noSave: remote('disease') }); });
    },
    history: function (q) {
      q = q || {};
      return data('disease', function () { return H.request('GET', '/api/disease/history', { query: { farmId: q.farmId, limit: q.limit } }); }, function () { return MK.disease.history(q); });
    }
  };

  // ---------------- crop / irrigation / weather ----------------
  API.crop = {
    recommend: function (input) { return compute('crop', function () { return H.request('POST', '/api/crop/recommend', { json: input }); }, function () { return MK.crop.recommend(input); }); }
  };
  API.irrigation = {
    recommend: function (req) { return compute('irrigation', function () { return H.request('POST', '/api/irrigation/recommend', { json: req }); }, function () { return MK.irrigation.recommend(req); }); }
  };
  API.weather = {
    /** get({lat,lon}) or get(lat, lon) */
    get: function (lat, lon) {
      var la = lat, lo = lon;
      if (lat && typeof lat === 'object') { la = lat.lat; lo = lat.lon; }
      return compute('weather', function () { return H.request('GET', '/api/weather/forecast', { query: { lat: la, lon: lo } }); }, function () { return MK.weather.get(la, lo); });
    }
  };

  // ---------------- calendar (local engine; planting data comes from the farms API) ----------------
  API.calendar = {
    get: function (o) { return guard(function () { return MK.calendar.get(o); }); },
    setTaskStatus: function (o) { return guard(function () { return MK.calendar.setTaskStatus(o); }); }
  };

  // ---------------- assistant / decision ----------------
  API.assistant = {
    chat: function (req) { return compute('assistant', function () { return H.request('POST', '/api/assistant/chat', { json: req }); }, function () { return MK.assistant.chat(req); }); }
  };
  API.decision = {
    evaluate: function (req) { return compute('decision', function () { return H.request('POST', '/api/decision', { json: req }); }, function () { return MK.decision.evaluate(req); }); }
  };

  // ---------------- admin / notifications / knowledge / health ----------------
  API.admin = {
    stats: function () { return data('admin', function () { return H.request('GET', '/api/admin/stats'); }, function () { return MK.admin.stats(); }); }
  };
  API.notifications = {
    list: function () { return data('notifications', function () { return H.request('GET', '/api/notifications'); }, function () { return MK.notifications.list(); }); },
    /** markRead(id | [ids] | 'all') */
    markRead: function (which) {
      return data('notifications', function () {
        var ids = which === 'all' ? null : [].concat(which);
        if (!ids) return H.request('PATCH', '/api/notifications', { json: { all: true, read: true } });
        return Promise.all(ids.map(function (id) { return H.request('PATCH', '/api/notifications/' + enc(id), { json: { read: true } }); })).then(function (rs) {
          var bad = rs.filter(function (r) { return !r.ok; })[0];
          return bad || H.ok({ updated: rs.length }, { source: 'remote' });
        });
      }, function () { return MK.notifications.markRead(which); });
    }
  };
  // static sample content: always local
  API.knowledge = { list: function (q) { return guard(function () { return MK.knowledge.list(q); }); } };
  API.health = { timeline: function (q) { return guard(function () { return MK.health.timeline(q); }); } };
})(typeof window !== 'undefined' ? window : globalThis);
