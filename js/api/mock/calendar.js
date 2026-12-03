/* AgroNex AI - crop calendar mock -> AgroNex.engine.calendar.generate. Completed task ids are persisted per planting
   in the local 'db.calendarDone' key (a client-side checklist; there is no backend calendar endpoint). */
(function (g) {
  'use strict';
  var AN = g.AgroNex, H = AN.http, S = AN.store, U = AN.util;
  var M = AN.api.mock.calendar = {};
  var KEY = 'db.calendarDone';

  function plantingKey(o) { return o.cropPlantingId || ((o.cropKey || '') + '@' + (o.sowingDate || '')); }

  /** Resolve {cropKey, sowingDate, cropPlantingId, farmId} from opts (farm lookup when needed). */
  M.resolvePlanting = function (opts) {
    opts = opts || {};
    if (opts.cropKey && opts.sowingDate) return Promise.resolve({ cropKey: opts.cropKey, sowingDate: opts.sowingDate, cropPlantingId: opts.cropPlantingId || null, farmId: opts.farmId || null });
    if (!opts.farmId) return Promise.reject(H.err('VALIDATION', 'farmId (or cropKey and sowingDate) is required', 'farmId'));
    return AN.api.mock.farms.resolve(opts.farmId).then(function (env) {
      if (!env.ok) throw H.err(env.error.code, env.error.message, env.error.field);
      var f = env.data, p = null;
      (f.crops || []).forEach(function (c) {
        if (opts.cropPlantingId ? c.id === opts.cropPlantingId : (!p && c.status === 'growing')) p = c;
      });
      if (!p) throw H.err('NOT_FOUND', 'Crop planting not found', 'cropPlantingId');
      return { cropKey: p.cropKey, sowingDate: p.sowingDate, cropPlantingId: p.id, farmId: f.id };
    });
  };

  function build(p) {
    var done = (S.get(KEY, {}) || {})[plantingKey(p)] || [];
    var cal = AN.engine.calendar.generate(p.cropKey, p.sowingDate, { completedIds: done, assumePastDone: true });
    cal.farmId = p.farmId; cal.cropPlantingId = p.cropPlantingId;
    cal.assumedPastDone = true; // tasks older than ~3 days are shown as done (demo assumption), not recorded by the farmer
    return cal;
  }
  M.build = build;
  function lift(promise, metaExtra) {
    var started = Date.now();
    return promise.then(function (d) { return H.ok(d, Object.assign({ source: 'mock', isSample: false, latencyMs: Date.now() - started }, metaExtra || {})); },
      function (e) {
        var known = e && /^(VALIDATION|AUTH|NOT_FOUND|NETWORK|SERVER)$/.test(e.code || '');
        if (!known && g.console) console.error('[api.mock.calendar]', e);
        return H.fail(known ? e.code : 'SERVER', e && e.message, e && e.field, { source: 'mock' });
      });
  }

  /** get({farmId, cropPlantingId} | {cropKey, sowingDate}) -> CropCalendar (+farmId, cropPlantingId) */
  M.get = function (opts) {
    return lift(U.sleep(H.latency()).then(function () { return M.resolvePlanting(opts); }).then(build));
  };

  /** setTaskStatus({farmId?, cropPlantingId?, cropKey?, sowingDate?, taskId, status:'done'|'open'}) -> refreshed CropCalendar */
  M.setTaskStatus = function (opts) {
    opts = opts || {};
    return lift(U.sleep(H.latency()).then(function () {
      if (!opts.taskId) throw H.err('VALIDATION', 'taskId is required', 'taskId');
      if (opts.status !== 'done' && opts.status !== 'open') throw H.err('VALIDATION', "status must be 'done' or 'open'", 'status');
      return M.resolvePlanting(opts);
    }).then(function (p) {
      var map = S.get(KEY, {}) || {}, k = plantingKey(p), list = (map[k] || []).filter(function (id) { return id !== opts.taskId; });
      if (opts.status === 'done') list.push(opts.taskId);
      map[k] = list;
      if (!S.set(KEY, map)) throw H.err('SERVER', 'Could not save to browser storage');
      return build(p);
    }));
  };
})(typeof window !== 'undefined' ? window : globalThis);
