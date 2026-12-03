/* AgroNex AI - utilities. No DOM access at load time (safe to load in node tests). */
(function (g) {
  'use strict';
  var AN = g.AgroNex;
  var U = AN.util = {};

  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };
  /** Escape any value for safe insertion into HTML text or quoted attribute values. */
  U.escapeHtml = function (v) {
    if (v === null || v === undefined) return '';
    return String(v).replace(/[&<>"'`]/g, function (c) { return ESC[c]; });
  };
  U.esc = U.escapeHtml;

  U.uid = function (prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  };
  U.clamp = function (n, lo, hi) { return Math.min(hi, Math.max(lo, n)); };
  U.round = function (n, d) { var f = Math.pow(10, d || 0); return Math.round(n * f) / f; };
  U.deepClone = function (o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); };
  U.sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  U.randBetween = function (lo, hi) { return lo + Math.random() * (hi - lo); };
  U.debounce = function (fn, ms) {
    var t;
    return function () {
      var a = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, a); }, ms);
    };
  };
  /** FNV-1a 32-bit hash of a string (deterministic mocks). */
  U.hashString = function (s) {
    var h = 0x811c9dc5;
    s = String(s);
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return h >>> 0;
  };

  // ---- query strings ----
  U.parseQuery = function (qs) {
    var out = {};
    String(qs || '').replace(/^\?/, '').split('&').forEach(function (p) {
      if (!p) return;
      var i = p.indexOf('=');
      var k = i < 0 ? p : p.slice(0, i), v = i < 0 ? '' : p.slice(i + 1);
      try { out[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) { out[k] = v; }
    });
    return out;
  };
  U.buildQuery = function (obj) {
    var parts = [];
    Object.keys(obj || {}).forEach(function (k) {
      if (obj[k] === undefined || obj[k] === null || obj[k] === '') return;
      parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(obj[k]));
    });
    return parts.length ? '?' + parts.join('&') : '';
  };

  // ---- dates (local calendar days, ISO yyyy-mm-dd strings) ----
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  U.isoDate = function (d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  };
  U.parseISO = function (s) {
    if (s instanceof Date) return new Date(s.getFullYear(), s.getMonth(), s.getDate());
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  };
  U.addDays = function (s, n) {
    var d = U.parseISO(s);
    if (!d) return null;
    d.setDate(d.getDate() + n);
    return U.isoDate(d);
  };
  U.daysBetween = function (a, b) {
    var da = U.parseISO(a), db = U.parseISO(b);
    if (!da || !db) return NaN;
    return Math.round((Date.UTC(db.getFullYear(), db.getMonth(), db.getDate()) - Date.UTC(da.getFullYear(), da.getMonth(), da.getDate())) / 86400000);
  };

  // ---- locale-aware formatting (uses i18n locale when available) ----
  function loc() { return (AN.i18n && AN.i18n.locale && AN.i18n.locale()) || 'en-IN'; }
  U.formatNumber = function (n, opts) {
    if (n === null || n === undefined || n === '' || isNaN(n)) return '–';
    try { return new Intl.NumberFormat(loc(), opts || { maximumFractionDigits: 1 }).format(n); } catch (e) { return String(n); }
  };
  U.formatDate = function (d, opts) {
    var dt = typeof d === 'string' ? (U.parseISO(d) || new Date(d)) : d;
    if (!dt || isNaN(dt.getTime())) return '–';
    try { return new Intl.DateTimeFormat(loc(), opts || { day: 'numeric', month: 'short', year: 'numeric' }).format(dt); } catch (e) { return U.isoDate(dt); }
  };
  U.formatDateTime = function (d) {
    var dt = typeof d === 'string' ? new Date(d) : d;
    if (!dt || isNaN(dt.getTime())) return '–';
    try { return new Intl.DateTimeFormat(loc(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(dt); } catch (e) { return String(dt); }
  };
  U.formatWeekday = function (d) { return U.formatDate(d, { weekday: 'short', day: 'numeric', month: 'short' }); };

  // ---- DOM helpers (call only in browser) ----
  U.$ = function (sel, root) { return (root || document).querySelector(sel); };
  U.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /**
   * Delegated data-action handling. handlers: { actionName: function(el, event) }.
   * Handles click, plus submit/change/input when the element carrying data-action is a form/field.
   * Returns an unbind function (call it from view.destroy()).
   */
  U.bindActions = function (root, handlers, types) {
    types = types || ['click', 'submit', 'change', 'input'];
    var fns = types.map(function (type) {
      var fn = function (e) {
        var el = e.target.closest && e.target.closest('[data-action]');
        if (!el || !root.contains(el)) return;
        var tag = el.tagName;
        var isField = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
        var textual = isField && !/^(checkbox|radio|button|submit)$/.test(el.type || '');
        var on = el.getAttribute('data-on') || (tag === 'FORM' ? 'submit' : (textual || tag === 'SELECT' ? 'change' : 'click'));
        if (on !== type) return;
        var h = handlers[el.getAttribute('data-action')];
        if (!h) return;
        if (type === 'submit') e.preventDefault();
        h(el, e);
      };
      root.addEventListener(type, fn);
      return [type, fn];
    });
    return function () { fns.forEach(function (p) { root.removeEventListener(p[0], p[1]); }); };
  };

  /** Serialize a form's named fields to a plain object (strings; checkboxes -> boolean). */
  U.formData = function (form) {
    var out = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.disabled) return;
      if (el.type === 'checkbox') out[el.name] = el.checked;
      else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
      else if (el.type === 'file') return;
      else out[el.name] = el.value;
    });
    return out;
  };

  /** Downscale an image File to a small JPEG data URL (default <=160px, q0.6). */
  U.imageToThumb = function (file, maxPx, quality) {
    var cfg = AN.config || {};
    maxPx = maxPx || cfg.THUMB_MAX_PX || 160;
    quality = quality || cfg.THUMB_QUALITY || 0.6;
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var s = Math.min(1, maxPx / Math.max(img.width, img.height));
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * s));
        c.height = Math.max(1, Math.round(img.height * s));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', quality));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('image-load-failed')); };
      img.src = url;
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
