/* AgroNex AI - demo farms/crops (mock, localStorage db.farms scoped by owner). Validation mirrors backend/app/routers/farms.py. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, H = AN.http, S = AN.store, U = AN.util;
  var M = AN.api.mock.farms = {};

  var SOILS = ['black', 'red', 'alluvial', 'sandy', 'loam', 'clay_loam'];
  var METHODS = ['drip', 'sprinkler', 'flood'];
  var STATUSES = ['growing', 'harvested', 'planned'];
  var V = function (msg, field) { return H.err('VALIDATION', msg, field); };

  function isoOk(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
    if (!m) return false;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCMonth() === +m[2] - 1;
  }
  function numIn(v, field, o) {
    var n = H.num(v);
    if (isNaN(n)) throw V(field + ' must be a number', field);
    if (o.gt !== undefined && !(n > o.gt)) throw V(field + ' must be greater than ' + o.gt, field);
    if (o.ge !== undefined && n < o.ge) throw V(field + ' must be at least ' + o.ge, field);
    if (o.le !== undefined && n > o.le) throw V(field + ' must be at most ' + o.le, field);
    return n;
  }
  function strIn(v, field, min, max) {
    var s = String(v == null ? '' : v).trim();
    if (s.length < min) throw V(field + ' is required', field);
    if (s.length > max) throw V(field + ' is too long', field);
    return s;
  }
  function soilTestIn(st) {
    var o = { N: numIn(st.N, 'soilTest.N', { ge: 0, le: 500 }), P: numIn(st.P, 'soilTest.P', { ge: 0, le: 500 }),
      K: numIn(st.K, 'soilTest.K', { ge: 0, le: 500 }), ph: numIn(st.ph, 'soilTest.ph', { ge: 0, le: 14 }) };
    o.testedOn = st.testedOn || null;
    return o;
  }
  /** full=true for create (required fields + defaults), false for patch (only provided keys). */
  function farmFields(b, full) {
    b = b || {};
    var out = {}, has = function (k) { return b[k] !== undefined; };
    if (full || has('name')) out.name = strIn(b.name, 'name', 1, 120);
    ['village', 'district'].forEach(function (k) {
      if (has(k) && b[k] !== null) out[k] = strIn(b[k], k, 0, 120); else if (full) out[k] = '';
    });
    if (full || has('lat')) out.lat = numIn(b.lat, 'lat', { ge: -90, le: 90 });
    if (full || has('lon')) out.lon = numIn(b.lon, 'lon', { ge: -180, le: 180 });
    if (full || has('areaAcres')) out.areaAcres = numIn(b.areaAcres, 'areaAcres', { gt: 0, le: 100000 });
    if (has('soilType') || full) {
      out.soilType = b.soilType === undefined ? 'loam' : b.soilType;
      if (SOILS.indexOf(out.soilType) < 0) throw V('soilType must be one of ' + SOILS.join(', '), 'soilType');
    }
    if (has('irrigationMethod') || full) {
      out.irrigationMethod = b.irrigationMethod === undefined ? 'flood' : b.irrigationMethod;
      if (METHODS.indexOf(out.irrigationMethod) < 0) throw V('irrigationMethod must be one of ' + METHODS.join(', '), 'irrigationMethod');
    }
    if (has('waterSource') && b.waterSource !== null) out.waterSource = strIn(b.waterSource, 'waterSource', 0, 60);
    else if (full) out.waterSource = '';
    if (has('soilTest')) out.soilTest = b.soilTest === null ? null : soilTestIn(b.soilTest);
    else if (full) out.soilTest = null;
    return out;
  }
  function cropFields(b, full) {
    b = b || {};
    var out = {}, has = function (k) { return b[k] !== undefined; };
    if (full || has('cropKey')) out.cropKey = strIn(b.cropKey, 'cropKey', 1, 40);
    if (has('variety')) out.variety = b.variety === null ? null : strIn(b.variety, 'variety', 0, 80);
    else if (full) out.variety = null;
    if (full || has('areaAcres')) out.areaAcres = numIn(b.areaAcres, 'areaAcres', { gt: 0, le: 100000 });
    if (full || has('sowingDate')) {
      if (!isoOk(b.sowingDate)) throw V('sowingDate must be an ISO date (YYYY-MM-DD)', 'sowingDate');
      out.sowingDate = String(b.sowingDate);
    }
    if (has('status') || full) {
      out.status = b.status === undefined ? 'growing' : b.status;
      if (STATUSES.indexOf(out.status) < 0) throw V('status must be one of ' + STATUSES.join(', '), 'status');
    }
    if (has('lastIrrigationDate')) {
      if (b.lastIrrigationDate !== null && b.lastIrrigationDate !== '' && !isoOk(b.lastIrrigationDate)) throw V('lastIrrigationDate must be an ISO date', 'lastIrrigationDate');
      out.lastIrrigationDate = b.lastIrrigationDate || null;
    } else if (full) out.lastIrrigationDate = null;
    if (has('soilMoisturePct')) out.soilMoisturePct = b.soilMoisturePct === null || b.soilMoisturePct === '' ? null : numIn(b.soilMoisturePct, 'soilMoisturePct', { ge: 0, le: 100 });
    else if (full) out.soilMoisturePct = null;
    return out;
  }

  function all() { H.ensureSeed(); return S.get('db.farms', []); }
  function mine(user) { return all().filter(function (f) { return f.ownerId === user.id; }); }
  function own(user, id) {
    var f = all().filter(function (x) { return x.id === id && x.ownerId === user.id; })[0];
    if (!f) throw H.err('NOT_FOUND', 'Farm not found');
    return f;
  }
  function save(farms) { if (!S.set('db.farms', farms)) throw H.err('SERVER', 'Could not save to browser storage'); }

  /** Synchronous farm lookup (no latency) for other mocks: returns a farm clone or throws. */
  M.getSync = function (id) { return U.deepClone(own(H.requireUser(), id)); };
  /** Promise<Envelope> for a farm; hits the backend in remote sessions (used by calendar/irrigation/decision). */
  M.resolve = function (id) {
    if (H.dataMode() === 'remote') return H.request('GET', '/api/farms/' + encodeURIComponent(id));
    try { return Promise.resolve(H.ok(M.getSync(id))); } catch (e) { return Promise.resolve(H.fail(e.code || 'SERVER', e.message, e.field)); }
  };

  M.list = function () { return H.mock(function () { return U.deepClone(mine(H.requireUser())); }); };
  M.get = function (id) { return H.mock(function () { return U.deepClone(own(H.requireUser(), id)); }); };
  M.create = function (b) {
    return H.mock(function () {
      var u = H.requireUser(), v = farmFields(b, true);
      var f = Object.assign({ id: U.uid('farm'), ownerId: u.id }, v, { crops: [] });
      var farms = all(); farms.push(f); save(farms);
      return U.deepClone(f);
    });
  };
  M.update = function (id, patch) {
    return H.mock(function () {
      var u = H.requireUser(), farms = all(), f = farms.filter(function (x) { return x.id === id && x.ownerId === u.id; })[0];
      if (!f) throw H.err('NOT_FOUND', 'Farm not found');
      Object.assign(f, farmFields(patch, false));
      save(farms);
      return U.deepClone(f);
    });
  };
  M.remove = function (id) {
    return H.mock(function () {
      var u = H.requireUser(); own(u, id);
      save(all().filter(function (x) { return x.id !== id; }));
      if (S.getActiveFarmId() === id) S.setActiveFarmId(null);
      return {};
    });
  };
  function farmForWrite(farmId, farms) {
    var u = H.requireUser(), f = farms.filter(function (x) { return x.id === farmId && x.ownerId === u.id; })[0];
    if (!f) throw H.err('NOT_FOUND', 'Farm not found');
    return f;
  }
  M.addCrop = function (farmId, b) {
    return H.mock(function () {
      var farms = all(), f = farmForWrite(farmId, farms);
      var c = Object.assign({ id: U.uid('crop'), farmId: f.id }, cropFields(b, true));
      f.crops = f.crops || []; f.crops.push(c); save(farms);
      return U.deepClone(c);
    });
  };
  function withCrop(farmId, cropId, fn) {
    var farms = all(), f = farmForWrite(farmId, farms);
    var i = (f.crops || []).map(function (c) { return c.id; }).indexOf(cropId);
    if (i < 0) throw H.err('NOT_FOUND', 'Crop not found');
    var r = fn(f, i); save(farms); return r;
  }
  M.updateCrop = function (farmId, cropId, patch) {
    return H.mock(function () {
      return withCrop(farmId, cropId, function (f, i) { Object.assign(f.crops[i], cropFields(patch, false)); return U.deepClone(f.crops[i]); });
    });
  };
  M.removeCrop = function (farmId, cropId) {
    return H.mock(function () { return withCrop(farmId, cropId, function (f, i) { f.crops.splice(i, 1); return {}; }); });
  };
})(typeof window !== 'undefined' ? window : globalThis);
