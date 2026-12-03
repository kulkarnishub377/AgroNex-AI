/* AgroNex AI - irrigation mock -> AgroNex.engine.irrigation.recommend (real FAO-56 style arithmetic on sample assumptions).
   Weather comes from the weather mock (live Open-Meteo, then sample fallback). Output is a SIMULATED estimate. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, H = AN.http, U = AN.util;
  var M = AN.api.mock.irrigation = {};

  /** Fill gaps in req from the farm/planting when farmId (+cropPlantingId) is given. */
  function fillFromFarm(req) {
    var need = !req.cropKey || !req.sowingDate || !req.soilType || req.lat == null || req.lon == null || req.areaAcres == null || !req.method;
    if (!req.farmId || !need) return Promise.resolve(req);
    return AN.api.mock.farms.resolve(req.farmId).then(function (env) {
      if (!env.ok) throw H.err(env.error.code, env.error.message, env.error.field);
      var f = env.data, p = null;
      (f.crops || []).forEach(function (c) { if (c.id === req.cropPlantingId || (!req.cropPlantingId && !p && c.status === 'growing')) p = c; });
      var o = U.deepClone(req);
      if (o.lat == null) o.lat = f.lat;
      if (o.lon == null) o.lon = f.lon;
      if (!o.soilType) o.soilType = f.soilType;
      if (!o.method) o.method = f.irrigationMethod;
      if (p) {
        if (!o.cropKey) o.cropKey = p.cropKey;
        if (!o.sowingDate) o.sowingDate = p.sowingDate;
        if (o.areaAcres == null) o.areaAcres = p.areaAcres;
        if (o.soilMoisturePct == null && p.soilMoisturePct != null) o.soilMoisturePct = p.soilMoisturePct;
        if (!o.lastIrrigationDate && p.lastIrrigationDate) o.lastIrrigationDate = p.lastIrrigationDate;
      }
      if (o.areaAcres == null) o.areaAcres = f.areaAcres;
      return o;
    });
  }

  M.recommend = function (req) {
    var started = Date.now();
    return U.sleep(H.latency()).then(function () {
      req = Object.assign({}, req || {});
      return fillFromFarm(req);
    }).then(function (r) {
      if (!r.cropKey) throw H.err('VALIDATION', 'cropKey is required', 'cropKey');
      if (!r.sowingDate) throw H.err('VALIDATION', 'sowingDate is required', 'sowingDate');
      if (!r.soilType) throw H.err('VALIDATION', 'soilType is required', 'soilType');
      var area = r.areaAcres == null ? 1 : H.num(r.areaAcres);
      if (isNaN(area) || !(area > 0)) throw H.err('VALIDATION', 'areaAcres must be greater than 0', 'areaAcres');
      r.areaAcres = area;
      if (r.soilMoisturePct != null && r.soilMoisturePct !== '') {
        var mp = H.num(r.soilMoisturePct);
        if (isNaN(mp) || mp < 0 || mp > 100) throw H.err('VALIDATION', 'soilMoisturePct must be between 0 and 100', 'soilMoisturePct');
        r.soilMoisturePct = mp;
      } else delete r.soilMoisturePct;
      return AN.api.mock.weather.fetch(r.lat, r.lon).then(function (w) {
        if (!AN.engine || !AN.engine.irrigation) throw H.err('SERVER', 'Irrigation engine not loaded');
        var res;
        try { res = AN.engine.irrigation.recommend(Object.assign({}, r, { weather: w })); }
        catch (e) { if (e && e.code) throw H.err(e.code, e.message, e.field); throw e; }
        return H.ok(res, { source: 'mock', isSample: w.source !== 'live', weatherSource: w.source, latencyMs: Date.now() - started });
      });
    }).catch(function (e) {
      var known = e && /^(VALIDATION|AUTH|NOT_FOUND|NETWORK|SERVER)$/.test(e.code || '');
      if (!known && g.console) console.error('[api.mock.irrigation]', e);
      return H.fail(known ? e.code : 'SERVER', e && e.message, e && e.field, { source: 'mock' });
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
