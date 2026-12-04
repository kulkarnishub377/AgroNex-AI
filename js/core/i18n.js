/* AgroNex AI - i18n core. Dictionaries are flat dotted keys registered via i18n.register('xx', {...}).
   t() returns PLAIN TEXT: escape it (or use th()) before putting it into HTML. */
(function (g) {
  'use strict';
  var AN = g.AgroNex;
  var cfg = AN.config || { LANGS: [{ code: 'en', locale: 'en-IN' }], DEFAULT_LANG: 'en' };

  var dicts = {}, lang = cfg.DEFAULT_LANG || 'en', warned = {};

  function esc(s) { return AN.util ? AN.util.escapeHtml(s) : String(s); }
  function interpolate(str, params) {
    if (!params) return str;
    return str.replace(/\{(\w+)\}/g, function (m, k) { return params[k] !== undefined && params[k] !== null ? String(params[k]) : m; });
  }
  function supported(code) { return cfg.LANGS.some(function (l) { return l.code === code; }); }

  var I = AN.i18n = {
    register: function (code, dict) {
      dicts[code] = dicts[code] || {};
      Object.keys(dict).forEach(function (k) { dicts[code][k] = dict[k]; });
    },
    languages: function () { return cfg.LANGS.slice(); },
    getLang: function () { return lang; },
    /** Intl locale for the current language (en-IN / hi-IN / mr-IN). */
    locale: function () {
      for (var i = 0; i < cfg.LANGS.length; i++) if (cfg.LANGS[i].code === lang) return cfg.LANGS[i].locale;
      return 'en-IN';
    },
    /** Translate into a specific language regardless of the active one (falls back to en). */
    tIn: function (code, key) { var d = dicts[code]; return (d && d[key] !== undefined) ? d[key] : (dicts.en && dicts.en[key] !== undefined ? dicts.en[key] : key); },
    keys: function (code) { return Object.keys(dicts[code] || {}); },
    has: function (key) { return !!((dicts[lang] && dicts[lang][key] !== undefined) || (dicts.en && dicts.en[key] !== undefined)); },

    /** Translate: current lang -> en -> key itself (warns once). */
    t: function (key, params) {
      var v = dicts[lang] && dicts[lang][key];
      if (v === undefined && dicts.en) v = dicts.en[key];
      if (v === undefined) {
        if (!warned[key]) { warned[key] = 1; if (g.console) console.warn('[i18n] missing key: ' + key); }
        return key;
      }
      return interpolate(v, params);
    },
    /** Translate and HTML-escape. */
    th: function (key, params) { return esc(I.t(key, params)); },
    /** Pick the current language from a {en,hi,mr} record (falls back to en, then any value). */
    tName: function (obj) {
      if (obj === null || obj === undefined) return '';
      if (typeof obj !== 'object') return String(obj);
      if (obj[lang]) return obj[lang];
      if (obj.en) return obj.en;
      var k = Object.keys(obj)[0];
      return k ? obj[k] : '';
    },

    /** Set language without side effects beyond DOM attrs + persistence + event. */
    setLang: function (code, opts) {
      if (!supported(code)) code = cfg.DEFAULT_LANG || 'en';
      var changed = code !== lang;
      lang = code;
      if (!(opts && opts.silent) && AN.store) AN.store.set('lang', code);
      I.applyHtmlAttrs();
      if (changed && AN.events) AN.events.emit('langchange', code);
      return lang;
    },
    /** Load saved language (or browser language) without emitting events. */
    init: function () {
      var saved = AN.store ? AN.store.get('lang', null) : null;
      if (!saved && g.navigator && g.navigator.language) {
        var b = g.navigator.language.slice(0, 2).toLowerCase();
        if (supported(b)) saved = b;
      }
      lang = supported(saved) ? saved : (cfg.DEFAULT_LANG || 'en');
      I.applyHtmlAttrs();
      return lang;
    },
    applyHtmlAttrs: function () {
      if (typeof document !== 'undefined' && document.documentElement) document.documentElement.setAttribute('lang', lang);
    },

    /** Translate data-i18n / data-i18n-placeholder / -alt / -title / -aria-label inside root. */
    applyDom: function (root) {
      if (typeof document === 'undefined') return;
      root = root || document;
      var map = [
        ['data-i18n', function (el, v) { el.textContent = v; }],
        ['data-i18n-placeholder', function (el, v) { el.setAttribute('placeholder', v); }],
        ['data-i18n-alt', function (el, v) { el.setAttribute('alt', v); }],
        ['data-i18n-title', function (el, v) { el.setAttribute('title', v); }],
        ['data-i18n-aria-label', function (el, v) { el.setAttribute('aria-label', v); }]
      ];
      map.forEach(function (m) {
        Array.prototype.forEach.call(root.querySelectorAll('[' + m[0] + ']'), function (el) { m[1](el, I.t(el.getAttribute(m[0]))); });
      });
    }
  };

  AN.t = I.t;
  AN.th = I.th;
  AN.tName = I.tName;
})(typeof window !== 'undefined' ? window : globalThis);
