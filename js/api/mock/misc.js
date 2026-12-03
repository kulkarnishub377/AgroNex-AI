/* AgroNex AI - misc mocks: decision.evaluate (builds ctx, calls AgroNex.engine.decision), notifications, knowledge,
   health timeline. Demo data lives in db.notifications (lazily seeded from AgroNex.data.notifications). */
(function (g) {
  'use strict';
  var AN = g.AgroNex, H = AN.http, S = AN.store, U = AN.util;
  var NOTIF = 'db.notifications';

  function errEnv(e, extra) {
    var known = e && /^(VALIDATION|AUTH|NOT_FOUND|NETWORK|SERVER)$/.test(e.code || '');
    if (!known && g.console) console.error('[api.mock]', e);
    return H.fail(known ? e.code : 'SERVER', e && e.message, e && e.field, Object.assign({ source: 'mock' }, extra || {}));
  }

  // ---------------- decision ----------------
  var D = AN.api.mock.decision = {};
  /** evaluate({farmId, cropPlantingId?}) -> DecisionReport. Local engine; ctx = {farm, planting, cropDef, weather, irrigation, latestDisease, calendar, soilTest}. */
  D.evaluate = function (req) {
    req = req || {};
    var started = Date.now();
    return U.sleep(H.latency()).then(function () {
      if (!req.farmId) throw H.err('VALIDATION', 'farmId is required', 'farmId');
      if (!AN.engine || !AN.engine.decision || typeof AN.engine.decision.evaluate !== 'function') throw H.err('NOT_FOUND', 'Decision engine is not available in this build');
      return AN.api.mock.farms.resolve(req.farmId);
    }).then(function (env) {
      if (!env.ok) throw H.err(env.error.code, env.error.message, env.error.field);
      var farm = env.data, planting = null;
      (farm.crops || []).forEach(function (c) {
        if (req.cropPlantingId ? c.id === req.cropPlantingId : (!planting && c.status === 'growing')) planting = c;
      });
      if (!planting) throw H.err('NOT_FOUND', 'Crop planting not found', 'cropPlantingId');
      var cropDef = (AN.data.cropsCatalog || {})[planting.cropKey] || null;
      return AN.api.mock.weather.fetch(farm.lat, farm.lon).then(function (weather) {
        var irrigation = null, calendar = null;
        try {
          irrigation = AN.engine.irrigation.recommend({
            cropKey: planting.cropKey, sowingDate: planting.sowingDate, soilType: farm.soilType, areaAcres: planting.areaAcres,
            method: farm.irrigationMethod, lat: farm.lat, lon: farm.lon, soilMoisturePct: planting.soilMoisturePct,
            lastIrrigationDate: planting.lastIrrigationDate, weather: weather
          });
        } catch (e) { irrigation = null; }
        try {
          calendar = AN.api.mock.calendar.build({ cropKey: planting.cropKey, sowingDate: planting.sowingDate, cropPlantingId: planting.id, farmId: farm.id });
        } catch (e) { calendar = null; }
        var histP = AN.api.disease ? AN.api.disease.history({ farmId: farm.id, limit: 1 }) : Promise.resolve({ ok: false });
        return histP.then(function (h) {
          var latest = h && h.ok && h.data && h.data[0] || null;
          var ctx = { farm: farm, planting: planting, cropDef: cropDef, weather: weather, irrigation: irrigation,
            latestDisease: latest, calendar: calendar, soilTest: farm.soilTest || null };
          var report = AN.engine.decision.evaluate(ctx);
          return H.ok(report, { source: 'mock', isSample: true, weatherSource: weather.source, latencyMs: Date.now() - started });
        });
      });
    }).catch(function (e) { return errEnv(e, { isSample: true }); });
  };

  // ---------------- notifications ----------------
  var N = AN.api.mock.notifications = {};
  function myNotifs(u) { return H.dbGet(NOTIF, 'notifications').filter(function (n) { return !n.userId || n.userId === u.id; }); }
  N.list = function () {
    return H.mock(function () {
      var l = myNotifs(H.requireUser()).slice().sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; });
      return U.deepClone(l);
    }, { isSample: true });
  };
  /** markRead(idOrIds | 'all') -> {updated:n} */
  N.markRead = function (which) {
    return H.mock(function () {
      var u = H.requireUser(), all = H.dbGet(NOTIF, 'notifications'), n = 0;
      var ids = which === 'all' ? null : [].concat(which);
      all.forEach(function (x) {
        if ((x.userId && x.userId !== u.id) || x.read) return;
        if (ids && ids.indexOf(x.id) < 0) return;
        x.read = true; n++;
      });
      if (!S.set(NOTIF, all)) throw H.err('SERVER', 'Could not save to browser storage');
      return { updated: n };
    }, { isSample: true });
  };

  // ---------------- knowledge ----------------
  var K = AN.api.mock.knowledge = {};
  /** list({category?, q?}) -> knowledge entries ({id,category,tags,title{},summary{}}) */
  K.list = function (q) {
    q = q || {};
    return H.mock(function () {
      var list = U.deepClone(AN.data.knowledge || []);
      if (q.category) list = list.filter(function (k) { return k.category === q.category; });
      if (q.q) {
        var s = String(q.q).toLowerCase();
        list = list.filter(function (k) {
          return JSON.stringify([k.title, k.summary, k.tags]).toLowerCase().indexOf(s) >= 0;
        });
      }
      return list;
    }, { isSample: true });
  };

  // ---------------- health timeline ----------------
  var T = AN.api.mock.health = {};
  /** timeline({farmId?}) -> [{id, date, type:'sowing'|'irrigation'|'scan', titleKey, params, farmId, ref?}] newest first (best effort). */
  T.timeline = function (q) {
    q = q || {};
    var started = Date.now();
    var farmsP = AN.api.farms.list();
    var histP = AN.api.disease.history({ farmId: q.farmId });
    return Promise.all([farmsP, histP]).then(function (r) {
      if (!r[0].ok) return r[0];
      var ev = [];
      r[0].data.filter(function (f) { return !q.farmId || f.id === q.farmId; }).forEach(function (f) {
        (f.crops || []).forEach(function (c) {
          ev.push({ id: 'sow_' + c.id, date: c.sowingDate, type: 'sowing', titleKey: 'api.health.sowing', params: { crop: c.cropKey, farm: f.name }, farmId: f.id });
          if (c.lastIrrigationDate) ev.push({ id: 'irr_' + c.id, date: c.lastIrrigationDate, type: 'irrigation', titleKey: 'api.health.irrigated', params: { crop: c.cropKey, farm: f.name }, farmId: f.id });
        });
      });
      if (r[1].ok) r[1].data.forEach(function (h) {
        var top = h.topK && h.topK[0];
        ev.push({ id: 'scan_' + h.id, date: String(h.createdAt).slice(0, 10), type: 'scan', titleKey: 'api.health.scan',
          params: { crop: h.cropHint || (top && top.cropKey) || '', result: top ? top.classLabel : '' }, farmId: h.farmId, ref: h.id });
      });
      ev.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
      return H.ok(ev, { source: r[0].meta.source, isSample: !!(r[0].meta.isSample || r[1].meta && r[1].meta.isSample), latencyMs: Date.now() - started });
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
