/* AgroNex AI - HTTP + envelope helpers shared by api.js and the mocks.
   AgroNex.http.request() NEVER throws: it always resolves an Envelope {ok,data,meta} / {ok:false,error,meta}.
   Also hosts the mock helpers (latency, error -> envelope) and the per-session data-mode resolver. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util;
  AN.api = AN.api || {};
  AN.api.mock = AN.api.mock || {};

  var KNOWN = { VALIDATION: 1, AUTH: 1, NOT_FOUND: 1, NETWORK: 1, SERVER: 1 };
  function cfg() { return (AN.config && AN.config.API) || {}; }
  function nowIso() { return new Date().toISOString(); }

  var H = AN.http = {
    // ---------- envelopes ----------
    meta: function (extra) {
      var m = { source: 'mock', isSample: false, generatedAt: nowIso() };
      if (extra) Object.keys(extra).forEach(function (k) { m[k] = extra[k]; });
      return m;
    },
    ok: function (data, meta) { return { ok: true, data: data, meta: H.meta(meta) }; },
    fail: function (code, message, field, meta, status) {
      var e = { code: code, message: message || code };
      if (field) e.field = field;
      if (status) e.status = status;
      return { ok: false, error: e, meta: H.meta(meta || { source: 'mock' }) };
    },
    /** Error that mocks throw; H.mock() turns it into an error envelope. */
    err: function (code, message, field) { var e = new Error(message || code); e.code = code; if (field) e.field = field; return e; },
    /** Wrap data with explicit meta inside a mock fn: return H.withMeta(data, {source:'live'}). */
    withMeta: function (data, meta) { return { __withMeta: true, data: data, meta: meta }; },
    /** NETWORK / SERVER failures (retry-able, or "endpoint not there yet"). */
    isUnavailable: function (env) {
      if (!env || env.ok) return false;
      var c = env.error && env.error.code, s = env.error && env.error.status;
      return c === 'NETWORK' || c === 'SERVER' || s === 404 || s === 405 || s === 501;
    },

    // ---------- session / mode ----------
    token: function () { var s = AN.store.getSession(); return s && s.token ? s.token : null; },
    /** 'remote' | 'demo' for DATA calls: the signed-in session's mode wins; otherwise the detected backend mode. */
    dataMode: function () {
      var s = AN.store.getSession();
      if (s && s.token) {
        if (s.mode === 'remote' || s.mode === 'demo') return s.mode;
        return String(s.token).indexOf('demo.') === 0 ? 'demo' : 'remote';
      }
      return (AN.config.runtime && AN.config.runtime.backendMode) === 'remote' ? 'remote' : 'demo';
    },
    expired: function () { if (AN.events) AN.events.emit('auth:expired'); },

    // ---------- real requests ----------
    /** H.request(method, path, {query, json, form, auth:true, timeoutMs, noExpire}) -> Promise<Envelope> */
    request: function (method, path, o) {
      o = o || {};
      var started = Date.now();
      var url = (cfg().baseUrl || '') + path + (o.query ? U.buildQuery(o.query) : '');
      var headers = { Accept: 'application/json' };
      var tok = o.auth === false ? null : H.token();
      if (tok) headers.Authorization = 'Bearer ' + tok;
      var init = { method: method, headers: headers };
      if (o.form) init.body = o.form;
      else if (o.json !== undefined) { headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(o.json); }

      var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      if (ctl) init.signal = ctl.signal;
      var timer = null;
      var timeoutMs = o.timeoutMs || cfg().requestTimeoutMs || 8000;
      var timedOut = new Promise(function (res) {
        timer = setTimeout(function () { if (ctl) ctl.abort(); res('timeout'); }, timeoutMs);
        if (timer && timer.unref) timer.unref();
      });
      var run;
      try { run = Promise.resolve(g.fetch(url, init)); } catch (e) { run = Promise.reject(e); }

      var work = run.then(function (res) {
        return res.text().then(function (txt) { return { res: res, txt: txt }; });
      }).then(function (x) {
        var body = null;
        try { body = x.txt ? JSON.parse(x.txt) : null; } catch (e) { body = null; }
        var status = x.res.status, env;
        if (body && typeof body.ok === 'boolean') {
          env = body;
          if (!env.meta) env.meta = H.meta({ source: 'remote' });
          if (!env.ok) {
            env.error = env.error || { code: 'SERVER', message: 'Request failed' };
            env.error.status = status;
          }
        } else if (x.res.ok) {
          env = { ok: true, data: body, meta: H.meta({ source: 'remote' }) };
        } else {
          var code = status === 401 || status === 403 ? 'AUTH' : status === 404 ? 'NOT_FOUND' : status >= 500 ? 'SERVER' : 'VALIDATION';
          env = H.fail(code, (body && (body.detail || body.message)) || ('HTTP ' + status), null, { source: 'remote' }, status);
        }
        if (!env.ok && env.error.code === 'AUTH' && status === 401 && o.auth !== false && !o.noExpire) H.expired();
        env.meta.latencyMs = Date.now() - started;
        return env;
      }, function (e) {
        var isAbort = e && e.name === 'AbortError';
        return H.fail('NETWORK', isAbort ? 'Request timed out' : 'Network error', null, { source: 'remote', latencyMs: Date.now() - started });
      });
      return Promise.race([work, timedOut.then(function () {
        return H.fail('NETWORK', 'Request timed out', null, { source: 'remote', latencyMs: Date.now() - started });
      })]).then(function (env) { clearTimeout(timer); return env; }, function (e) {
        clearTimeout(timer);
        return H.fail('NETWORK', 'Network error', null, { source: 'remote' });
      });
    },

    // ---------- mock helpers ----------
    latency: function () {
      var r = cfg().mockLatencyMs || [150, 400];
      return Math.round(U.randBetween(r[0], r[1]));
    },
    /** H.mock(fn, metaExtra) - sleeps simulated latency, runs fn (data | Promise<data>), returns an Envelope. Never rejects. */
    mock: function (fn, metaExtra) {
      var started = Date.now();
      return U.sleep(H.latency()).then(function () { return fn(); }).then(function (r) {
        var meta = Object.assign({ source: 'mock', latencyMs: Date.now() - started }, metaExtra || {});
        if (r && r.__withMeta) { Object.assign(meta, r.meta || {}); r = r.data; }
        return H.ok(r, meta);
      }).catch(function (e) {
        var code = e && KNOWN[e.code] ? e.code : 'SERVER';
        if (code === 'SERVER' && g.console) console.error('[api.mock]', e);
        return H.fail(code, (e && e.message) || 'Error', e && e.field, Object.assign({ source: 'mock' }, metaExtra || {}));
      });
    },
    /** Ensure demo DBs exist (seeded from AgroNex.data.* via store.seedMap). */
    ensureSeed: function () {
      var S = AN.store;
      if (!S.has('db.users') || !S.has('db.farms') || !S.has('db.diseaseHistory')) S.seedIfEmpty();
    },
    /** Lazily seed a non-seedMap db key from AgroNex.data[prop]. */
    dbGet: function (key, prop) {
      if (!AN.store.has(key)) {
        var src = AN.data && AN.data[prop];
        AN.store.set(key, src ? U.deepClone(src) : []);
      }
      return AN.store.get(key, []);
    },
    /** Current demo user or throws AUTH (and emits auth:expired). */
    requireUser: function () {
      var u = AN.store.getUser();
      if (!u) { H.expired(); throw H.err('AUTH', 'Not signed in'); }
      return u;
    },
    // numeric helpers for validation
    num: function (v) {
      if (v === null || v === undefined || v === '') return NaN;
      return typeof v === 'number' ? v : Number(v);
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
