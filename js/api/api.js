/* AgroNex AI v4 - API facade. Every function returns Promise<Envelope>, never throws.
   Fixes all FastAPI backend contract mismatches:
   - notifications.markRead('all') -> POST /api/notifications/read-all
   - weather scenario override always runs cleanly offline for interactive testing
   - irrigation fills DEFAULT_LOCATION lat/lon when sent remotely without a farm
   - decision passes latestDisease & calendarTasks to backend and normalizes response format
   - disease.samplePredict() exposed for instant offline leaf testing */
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
      return guard(function () { return MK.disease.samplePredict(classLabel, farmId); });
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
      var defLoc = AN.config.DEFAULT_LOCATION || { lat: 19.62, lon: 74.65 };
      if (r.lat == null) r.lat = defLoc.lat;
      if (r.lon == null) r.lon = defLoc.lon;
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
    get: function (o) { return guard(function () { return MK.calendar.get(o); }); },
    setTaskStatus: function (o) { return guard(function () { return MK.calendar.setTaskStatus(o); }); }
  };

  // ---------------- assistant ----------------
  API.assistant = {
    chat: function (req) {
      return compute('assistant', function () { return H.request('POST', '/api/assistant/chat', { json: req }); },
        function () { return MK.assistant.chat(req); });
    }
  };

  // ---------------- decision (normalizes remote backend shape) ----------------
  function normalizeDecision(env) {
    if (!env || !env.ok || !env.data) return env;
    var r = env.data;
    if (Array.isArray(r.recommendations)) {
      r.recommendations = r.recommendations.map(function (rec) {
        var o = Object.assign({}, rec);
        if (Array.isArray(o.reasoning)) {
          o.reasoning = o.reasoning.map(function (x) { return typeof x === 'string' ? { text: x } : x; });
        }
        if (Array.isArray(o.actions)) {
          o.actions = o.actions.map(function (x) { return typeof x === 'string' ? { text: x } : x; });
        }
        if (Array.isArray(o.caveats)) {
          o.caveats = o.caveats.map(function (x) { return typeof x === 'string' ? { text: x } : x; });
        }
        if (Array.isArray(o.alternativesConsidered)) {
          o.alternativesConsidered = o.alternativesConsidered.map(function (a) {
            if (a && typeof a.whyNotChosen === 'string') {
              return Object.assign({}, a, { whyNotChosen: { text: a.whyNotChosen } });
            }
            return a;
          });
        }
        return o;
      });
    }
    if (typeof r.completeness !== 'number') {
      var miss = Array.isArray(r.missingInfo) ? r.missingInfo.length : 0;
      r.completeness = Math.max(0.2, (5 - Math.min(4, miss)) / 5);
    }
    return env;
  }

  API.decision = {
    evaluate: function (req) {
      req = req || {};
      var sc = MK.weather && MK.weather.getScenario ? MK.weather.getScenario() : 'auto';
      if (sc && sc !== 'auto') {
        return guard(function () { return MK.decision.evaluate(req); });
      }
      return compute('decision', function () {
        var histP = API.disease.history({ farmId: req.farmId, limit: 1 });
        var calP = API.calendar.get({ farmId: req.farmId, cropPlantingId: req.cropPlantingId });
        return Promise.all([histP, calP]).then(function (arr) {
          var body = Object.assign({}, req);
          if (arr[0] && arr[0].ok && arr[0].data && arr[0].data[0]) body.latestDisease = arr[0].data[0];
          if (arr[1] && arr[1].ok && arr[1].data && arr[1].data.tasks) body.calendarTasks = arr[1].data.tasks;
          return H.request('POST', '/api/decision/evaluate', { json: body }).then(normalizeDecision);
        });
      }, function () { return MK.decision.evaluate(req); });
    }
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
