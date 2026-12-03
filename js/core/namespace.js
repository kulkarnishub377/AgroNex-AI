/* AgroNex AI - namespace + tiny event bus. Classic script; everything hangs off window.AgroNex. */
(function (g) {
  'use strict';
  var AN = g.AgroNex = g.AgroNex || {};
  AN.version = '0.1.0-prototype';

  // Containers other files attach to (api/mock are created by their own files).
  AN.views = AN.views || {};
  AN.data = AN.data || {};
  AN.engine = AN.engine || {};

  /** AN.ns('a.b.c') -> creates/returns nested object on AgroNex. */
  AN.ns = function (path) {
    var cur = AN, parts = String(path).split('.');
    for (var i = 0; i < parts.length; i++) {
      cur[parts[i]] = cur[parts[i]] || {};
      cur = cur[parts[i]];
    }
    return cur;
  };

  // Minimal pub/sub: AN.events.on('route', fn) -> unsubscribe fn
  var handlers = {};
  AN.events = {
    on: function (name, fn) {
      (handlers[name] = handlers[name] || []).push(fn);
      return function () { AN.events.off(name, fn); };
    },
    off: function (name, fn) {
      handlers[name] = (handlers[name] || []).filter(function (f) { return f !== fn; });
    },
    emit: function (name, payload) {
      (handlers[name] || []).slice().forEach(function (f) {
        try { f(payload); } catch (e) { if (g.console) console.error('[AgroNex] event handler error for ' + name, e); }
      });
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
