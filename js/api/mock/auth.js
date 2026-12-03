/* AgroNex AI - demo auth (mock). Plain-text demo passwords live ONLY in the local demo DB. NOT secure. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, H = AN.http, S = AN.store, U = AN.util;
  var M = AN.api.mock.auth = {};

  function publicUser(u) { var o = U.deepClone(u); delete o.password; return o; }
  function users() { H.ensureSeed(); return S.get('db.users', []); }

  /** Validation mirrors backend RegisterIn. */
  function validateRegister(b) {
    b = b || {};
    var name = String(b.name == null ? '' : b.name).trim();
    if (name.length < 2) throw H.err('VALIDATION', 'Name must be at least 2 characters', 'name');
    if (name.length > 120) throw H.err('VALIDATION', 'Name must be at most 120 characters', 'name');
    if (!/^\d{10}$/.test(String(b.phone == null ? '' : b.phone))) throw H.err('VALIDATION', 'Phone must be exactly 10 digits', 'phone');
    var pw = String(b.password == null ? '' : b.password);
    if (pw.length < 6) throw H.err('VALIDATION', 'Password must be at least 6 characters', 'password');
    if (pw.length > 72) throw H.err('VALIDATION', 'Password must be at most 72 characters', 'password');
    var lang = b.preferredLang || 'en';
    if (['en', 'hi', 'mr'].indexOf(lang) < 0) throw H.err('VALIDATION', 'Language must be en, hi or mr', 'preferredLang');
    ['village', 'district', 'state'].forEach(function (f) {
      if (b[f] != null && String(b[f]).length > 120) throw H.err('VALIDATION', f + ' is too long', f);
    });
    return { name: name, phone: String(b.phone), password: pw, village: b.village || '', district: b.district || '', state: b.state || '', preferredLang: lang };
  }
  M.validateRegister = validateRegister;

  M.register = function (b) {
    return H.mock(function () {
      var v = validateRegister(b);
      var all = users();
      if (all.some(function (u) { return u.phone === v.phone; })) throw H.err('VALIDATION', 'Phone number already registered', 'phone');
      var u = { id: U.uid('user'), name: v.name, phone: v.phone, role: 'farmer', village: v.village, district: v.district,
        state: v.state, preferredLang: v.preferredLang, createdAt: new Date().toISOString(), password: v.password };
      all.push(u);
      S.set('db.users', all);
      return { token: 'demo.' + u.id + '.' + Date.now().toString(36), user: publicUser(u) };
    });
  };

  M.login = function (b) {
    return H.mock(function () {
      b = b || {};
      var u = users().filter(function (x) { return x.phone === String(b.phone == null ? '' : b.phone); })[0];
      if (!u || u.password !== String(b.password == null ? '' : b.password)) throw H.err('AUTH', 'Invalid phone or password');
      return { token: 'demo.' + u.id + '.' + Date.now().toString(36), user: publicUser(u) };
    });
  };

  M.me = function () {
    return H.mock(function () {
      var cur = H.requireUser();
      var u = users().filter(function (x) { return x.id === cur.id; })[0];
      if (!u) { H.expired(); throw H.err('AUTH', 'Account no longer exists'); }
      return publicUser(u);
    });
  };

  M.logout = function () { return H.mock(function () { return {}; }); };
})(typeof window !== 'undefined' ? window : globalThis);
