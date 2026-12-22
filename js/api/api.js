/* AgroNex AI v4 - API facade. Every function returns Promise<Envelope>, never throws.
   A server session talks to the FastAPI backend, a demo session to the browser mocks (js/api/mock/*).
   compute() modules fall back to the local engine when the server is unreachable; data() modules never do,
   so a farmer's own records are never replaced by sample records. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, H = AN.http, S = AN.store, U = AN.util;
  var MK = AN.api.mock;
  var API = AN.api;

  function cfg() { return AN.config.API || {}; }
  function enc(x) { return encodeURIComponent(x); }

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
  function data(mod, remoteFn, mockFn) { return guard(function () { return remote(mod) ? remoteFn() : mockFn(); }); }
  function compute(mod, remoteFn, localFn) {
    return guard(function () {
      if (!remote(mod)) return localFn();
      return remoteFn().then(function (env) {
        if (!H.isUnavailable(env)) return env;
        return Promise.resolve(localFn()).then(function (l) {
          if (l && l.meta) {
            l.meta.fallbackFrom = env.error && env.error.code;
            l.meta.isSample = true;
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
    if (AN.shell && typeof AN.shell.setMode === 'function') { try { AN.shell.setMode(m); } catch (e) { /* ignore */ } }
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
  function authCall(p) {
    return p.then(function (env) {
      if (!env.ok && env.error.code === 'NETWORK') ping();
      return env;
    });
  }
  API.auth = {
    login: function (b) {
      return guard(function () {
        var mode = remote('auth') ? 'remote' : 'demo';
        var p = mode === 'remote'
          ? H.request('POST', '/api/auth/login', { json: { phone: String((b || {}).phone || ''), password: String((b || {}).password || '') }, auth: false })
          : MK.auth.login(b);
        return authCall(p).then(function (env) { return startSession(env, mode); });
      });
    },
    register: function (b) {
      return guard(function () {
        var mode = remote('auth') ? 'remote' : 'demo';
        var p = mode === 'remote' ? H.request('POST', '/api/auth/register', { json: b, auth: false }) : MK.auth.register(b);
        return authCall(p).then(function (env) { return startSession(env, mode); });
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
          return H.ok({}, { source: wasRemote ? 'remote' : 'mock' });
        });
      });
    }
  };

  // ---------------- farms ----------------
  // Pages read the farm list synchronously (AN.shell.myFarms). In server sessions it comes from this cache, which the
  // router fills before a page renders (ensure) and every farm or crop change refreshes.
  var FM = MK.farms, farmCache = null; // {token, farms}
  function loadFarms() {
    var tok = H.token();
    return H.request('GET', '/api/farms').then(function (env) {
      if (env.ok && tok === H.token()) {
        farmCache = { token: tok, farms: env.data };
        if (AN.events) AN.events.emit('farms:changed');
      }
      return env;
    });
  }
  function farmWrite(method, path, json) {
    return H.request(method, '/api/farms' + path, json === undefined ? {} : { json: json }).then(function (env) {
      if (!env.ok) return env;
      farmCache = null; // if the reload fails, the next page load tries again
      return loadFarms().then(function () { return env; });
    });
  }
  function cachedFarms() { return farmCache && farmCache.token === H.token() ? farmCache.farms : null; }
  API.farms = {
    /** Farm list of a server session as last loaded, or null (demo session, or not loaded yet). */
    cached: function () { return remote('farms') ? cachedFarms() : null; },
    /** Loads the list if a server session does not have it yet. Resolves to null when nothing was needed, else the envelope. */
    ensure: function () { return remote('farms') && H.token() && !cachedFarms() ? guard(loadFarms) : Promise.resolve(null); },
    list: function () { return data('farms', loadFarms, function () { return FM.list(); }); },
    get: function (id) { return data('farms', function () { return H.request('GET', '/api/farms/' + enc(id)); }, function () { return FM.get(id); }); },
    create: function (b) { return data('farms', function () { return farmWrite('POST', '', b); }, function () { return FM.create(b); }); },
    update: function (id, p) { return data('farms', function () { return farmWrite('PATCH', '/' + enc(id), p); }, function () { return FM.update(id, p); }); },
    remove: function (id) { return data('farms', function () { return farmWrite('DELETE', '/' + enc(id)); }, function () { return FM.remove(id); }); },
    addCrop: function (fid, b) { return data('farms', function () { return farmWrite('POST', '/' + enc(fid) + '/crops', b); }, function () { return FM.addCrop(fid, b); }); },
    updateCrop: function (fid, cid, p) { return data('farms', function () { return farmWrite('PATCH', '/' + enc(fid) + '/crops/' + enc(cid), p); }, function () { return FM.updateCrop(fid, cid, p); }); },
    removeCrop: function (fid, cid) { return data('farms', function () { return farmWrite('DELETE', '/' + enc(fid) + '/crops/' + enc(cid)); }, function () { return FM.removeCrop(fid, cid); }); }
  };

  // ---------------- disease ----------------
  API.disease = {
    predict: function (req) {
      req = req || {};
      return compute('disease', function () {
        if (!req.image) return Promise.resolve(H.fail('VALIDATION', 'An image is required', 'image'));
        var fd = new g.FormData();
        fd.append('image', req.image, req.image.name || 'leaf.jpg');
        if (req.cropHint) fd.append('cropHint', req.cropHint);
        if (req.farmId) fd.append('farmId', req.farmId);
        return H.request('POST', '/api/disease/predict', { form: fd, timeoutMs: 20000 }).then(function (env) {
          if (env.ok && env.data && !env.data.imageThumb && g.document) {
            return Promise.resolve(U.imageToThumb(req.image)).then(function (th) { env.data.imageThumb = th; return env; }, function () { return env; });
          }
          return env;
        });
      }, function () { return MK.disease.predict(req, { noSave: remote('disease') }); });
    },
    samplePredict: function (classLabel, farmId) {
      return guard(function () { return MK.disease.samplePredict(classLabel, farmId, { noSave: remote('disease') }); });
    },
    history: function (q) {
      q = q || {};
      return data('disease', function () {
        return H.request('GET', '/api/disease/history', { query: { farmId: q.farmId, limit: q.limit } });
      }, function () { return MK.disease.history(q); });
    }
  };

  // ---------------- crop ----------------
  API.crop = {
    recommend: function (input) {
      return compute('crop', function () { return H.request('POST', '/api/crop/recommend', { json: input }); },
        function () { return MK.crop.recommend(input); });
    },
    recommendLocal: function (input) {
      return guard(function () { return MK.crop.recommend(input); });
    }
  };

  // ---------------- irrigation ----------------
  API.irrigation = {
    recommend: function (req) {
      var r = Object.assign({}, req || {});
      var sc = MK.weather && MK.weather.getScenario ? MK.weather.getScenario() : 'auto';
      // If user explicitly picked an offline weather scenario, compute locally with that scenario
      if (sc && sc !== 'auto') {
        return guard(function () { return MK.irrigation.recommend(r); });
      }
      if (!r.farmId) { // with a farm id the location comes from the farm record
        var defLoc = AN.config.DEFAULT_LOCATION;
        if (r.lat == null) r.lat = defLoc.lat;
        if (r.lon == null) r.lon = defLoc.lon;
      }
      return compute('irrigation', function () {
        return H.request('POST', '/api/irrigation/recommend', { json: r });
      }, function () { return MK.irrigation.recommend(r); });
    }
  };

  // ---------------- weather ----------------
  API.weather = {
    get: function (lat, lon, opts) {
      var la = lat, lo = lon, o = opts || {};
      if (lat && typeof lat === 'object') { la = lat.lat; lo = lat.lon; o = Object.assign({}, lat, opts || {}); }
      var sc = o.scenario || (MK.weather && MK.weather.getScenario ? MK.weather.getScenario() : 'auto');
      if (sc && sc !== 'auto') {
        return guard(function () { return MK.weather.get(la, lo, { scenario: sc }); });
      }
      return compute('weather', function () {
        return H.request('GET', '/api/weather/forecast', { query: { lat: la, lon: lo } });
      }, function () { return MK.weather.get(la, lo, o); });
    },
    getScenario: function () { return MK.weather && MK.weather.getScenario ? MK.weather.getScenario() : 'auto'; },
    setScenario: function (sc) { return MK.weather && MK.weather.setScenario ? MK.weather.setScenario(sc) : 'auto'; }
  };

  // ---------------- calendar ----------------
  API.calendar = {
    get: function (o) {
      return data('calendar', function () { return H.request('GET', '/api/calendar', { query: { farmId: o.farmId, cropPlantingId: o.cropPlantingId } }); },
        function () { return MK.calendar.get(o); });
    },
    setTaskStatus: function (o) {
      return data('calendar', function () {
        return H.request('POST', '/api/calendar/status', { json: { farmId: o.farmId, cropPlantingId: o.cropPlantingId, taskId: o.taskId, status: o.status } });
      }, function () { return MK.calendar.setTaskStatus(o); });
    }
  };

  // ---------------- assistant ----------------
  API.assistant = {
    chat: function (req) {
      return compute('assistant', function () { return H.request('POST', '/api/assistant/chat', { json: req }); },
        function () { return MK.assistant.chat(req); });
    }
  };

  // ---------------- decision ----------------
  API.decision = {
    evaluate: function (req) {
      req = req || {};
      var sc = MK.weather && MK.weather.getScenario ? MK.weather.getScenario() : 'auto';
      if (sc && sc !== 'auto') return guard(function () { return MK.decision.evaluate(req); });
      return compute('decision', function () { return H.request('POST', '/api/decision/evaluate', { json: req }); },
        function () { return MK.decision.evaluate(req); });
    }
  };

  // ---------------- mandi (market prices, alerts, produce listings) ----------------
  // Like other farmer records, alerts and listings never fall back to browser data in a server session.
  function mandi(remoteFn, mockFn) { return data('mandi', remoteFn, mockFn); }
  API.mandi = {
    prices: function (q) { return mandi(function () { return H.request('GET', '/api/mandi/prices', { query: q, timeoutMs: 30000 }); }, function () { return MK.mandi.prices(q); }); },
    trend: function (q) { return mandi(function () { return H.request('GET', '/api/mandi/trend', { query: q }); }, function () { return MK.mandi.trend(q); }); },
    alerts: function () { return mandi(function () { return H.request('GET', '/api/mandi/alerts'); }, function () { return MK.mandi.alerts(); }); },
    addAlert: function (b) { return mandi(function () { return H.request('POST', '/api/mandi/alerts', { json: b }); }, function () { return MK.mandi.addAlert(b); }); },
    removeAlert: function (id) { return mandi(function () { return H.request('DELETE', '/api/mandi/alerts/' + enc(id)); }, function () { return MK.mandi.removeAlert(id); }); },
    listings: function (q) { return mandi(function () { return H.request('GET', '/api/mandi/listings', { query: q }); }, function () { return MK.mandi.listings(q); }); },
    addListing: function (b) { return mandi(function () { return H.request('POST', '/api/mandi/listings', { json: b }); }, function () { return MK.mandi.addListing(b); }); },
    closeListing: function (id) { return mandi(function () { return H.request('POST', '/api/mandi/listings/' + enc(id) + '/close'); }, function () { return MK.mandi.closeListing(id); }); },
    interest: function (id) { return mandi(function () { return H.request('POST', '/api/mandi/listings/' + enc(id) + '/interest'); }, function () { return MK.mandi.interest(id); }); }
  };

  // ---------------- admin / notifications / knowledge / health ----------------
  API.admin = {
    stats: function () { return data('admin', function () { return H.request('GET', '/api/admin/stats'); }, function () { return MK.admin.stats(); }); }
  };
  API.notifications = {
    list: function () { return data('notifications', function () { return H.request('GET', '/api/notifications'); }, function () { return MK.notifications.list(); }); },
    markRead: function (which) {
      return data('notifications', function () {
        if (which === 'all') {
          return H.request('POST', '/api/notifications/read-all').then(function (env) {
            if (env.ok && AN.events) AN.events.emit('notifications:changed');
            return env;
          });
        }
        var ids = [].concat(which);
        return Promise.all(ids.map(function (id) { return H.request('PATCH', '/api/notifications/' + enc(id), { json: { read: true } }); })).then(function (rs) {
          var bad = rs.filter(function (r) { return !r.ok; })[0];
          if (!bad && AN.events) AN.events.emit('notifications:changed');
          return bad || H.ok({ updated: rs.length }, { source: 'remote' });
        });
      }, function () {
        return MK.notifications.markRead(which).then(function (env) {
          if (env.ok && AN.events) AN.events.emit('notifications:changed');
          return env;
        });
      });
    }
  };
  API.knowledge = { list: function (q) { return guard(function () { return MK.knowledge.list(q); }); } };
  API.health = { timeline: function (q) { return guard(function () { return MK.health.timeline(q); }); } };
})(typeof window !== 'undefined' ? window : globalThis);
