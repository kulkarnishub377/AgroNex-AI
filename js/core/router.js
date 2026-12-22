/* AgroNex AI - hash router with guards.
   router.register('/farms/:id', { view:'farm-detail', auth:true, roles:['admin'], guestOnly:false, titleKey:'nav.farms', layout:'app'|'auth' })
   View contract: AgroNex.views[name] = { render(el, params, query), destroy?() }  (render may return a Promise)
   Emits AgroNex.events 'route' with { path, params, query, def } after each render. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util;

  var routes = [], current = null, activeView = null, token = 0, started = false;

  function compile(path) {
    var names = [];
    var src = path.replace(/\/+$/, '').replace(/[.*+?^${}()|[\]\\]/g, function (c) { return c === ':' ? c : '\\' + c; })
      .replace(/:([A-Za-z_]\w*)/g, function (m, n) { names.push(n); return '([^/]+)'; });
    return { re: new RegExp('^' + (src || '') + '/?$'), names: names };
  }
  function parseHash() {
    var h = (g.location.hash || '').replace(/^#/, '') || '/';
    var i = h.indexOf('?');
    var path = i < 0 ? h : h.slice(0, i);
    if (path.charAt(0) !== '/') path = '/' + path;
    return { path: path, query: U.parseQuery(i < 0 ? '' : h.slice(i + 1)), full: h };
  }
  function match(path) {
    for (var i = 0; i < routes.length; i++) {
      var m = routes[i].re.exec(path);
      if (m) {
        var params = {};
        routes[i].names.forEach(function (n, k) { try { params[n] = decodeURIComponent(m[k + 1]); } catch (e) { params[n] = m[k + 1]; } });
        return { route: routes[i], params: params };
      }
    }
    return null;
  }
  function placeholderView(name) {
    return {
      render: function (el) {
        el.innerHTML = '<h1 class="text-2xl font-bold mb-3" tabindex="-1">' + AN.th('common.comingSoon') + '</h1>' +
          '<div class="an-card"><p class="an-muted">' + AN.th('common.viewMissing') + '</p><p class="an-muted text-xs mt-2">' + U.escapeHtml(name) + '</p></div>';
      }
    };
  }
  function toast(msg, type) { if (AN.ui && AN.ui.toast) AN.ui.toast(msg, type); }

  var R = AN.router = {
    register: function (path, def) {
      var c = compile(path);
      routes.push({ path: path, def: def || {}, re: c.re, names: c.names });
      return R;
    },
    /** Only same-app absolute paths are accepted for ?next= redirects. */
    safeNext: function (next) {
      return typeof next === 'string' && next.charAt(0) === '/' && next.charAt(1) !== '/' && next.indexOf('\\') < 0 ? next : null;
    },
    current: function () { return current; },
    navigate: function (path, opts) {
      var target = '#' + path;
      if (opts && opts.replace) {
        var base = g.location.href.split('#')[0];
        var same = g.location.hash === target;
        g.history.replaceState(null, '', base + target);
        if (same) R.reload(); else resolve();
        return;
      }
      if (g.location.hash === target) R.reload(); else g.location.hash = target;
    },
    reload: function () { return resolve(); },
    start: function () {
      if (started) return;
      started = true;
      g.addEventListener('hashchange', function () { resolve(); });
      if (!g.location.hash) g.history.replaceState(null, '', g.location.href.split('#')[0] + '#/');
      resolve();
    }
  };

  function resolve() {
    var loc = parseHash();
    var m = match(loc.path);
    var def, params = {}, route = null;
    if (m) { route = m.route; def = m.route.def; params = m.params; }
    else def = { view: 'notfound', titleKey: 'common.notFoundTitle' };

    if (def.redirect) { R.navigate(def.redirect, { replace: true }); return Promise.resolve(); }

    var user = AN.store.getUser();
    if (def.auth && !user) {
      R.navigate((AN.config.LOGIN_ROUTE || '/login') + '?next=' + encodeURIComponent(loc.full), { replace: true });
      return Promise.resolve();
    }
    if (def.guestOnly && user) { R.navigate(R.safeNext(loc.query.next) || AN.config.DEFAULT_ROUTE, { replace: true }); return Promise.resolve(); }
    if (def.roles && (!user || def.roles.indexOf(user.role) < 0)) {
      toast(AN.t('common.accessDenied'), 'error');
      R.navigate(AN.config.DEFAULT_ROUTE, { replace: true });
      return Promise.resolve();
    }

    var my = ++token;
    // lifecycle: destroy previous -> charts.destroyAll -> clear -> render -> applyDom -> focus h1
    if (activeView && typeof activeView.destroy === 'function') { try { activeView.destroy(); } catch (e) { console.error('[router] destroy error', e); } }
    activeView = null;
    if (AN.charts && AN.charts.destroyAll) AN.charts.destroyAll();

    var host = document.querySelector(AN.config.VIEW_SELECTOR);
    if (!host) { console.error('[router] view host not found'); return Promise.resolve(); }
    host.innerHTML = '';
    var el = document.createElement('div'); // fresh container so stale async renders can't touch the new view
    el.className = 'an-view';
    host.appendChild(el);

    current = { path: loc.path, params: params, query: loc.query, def: def, pattern: route ? route.path : '*' };
    AN.events.emit('route:before', current);

    var title = def.titleKey ? AN.t(def.titleKey) + ' - ' : '';
    document.title = title + AN.config.APP_NAME;

    var view = AN.views[def.view] || AN.views.notfound || placeholderView(def.view || loc.path);
    if (AN.ui) el.innerHTML = AN.ui.loading();

    // server sessions: signed-in pages need the farm list before they render (see api.js farms)
    var ready = def.auth ? AN.api.farms.ensure() : Promise.resolve(null);
    return ready.then(function (env) {
      if (my !== token) return;
      if (env && !env.ok) return farmsFailed(el, env.error);
      el.innerHTML = '';
      activeView = view;
      return view.render(el, params, loc.query);
    }).catch(function (e) {
      console.error('[router] view render failed', e);
      if (my === token) el.innerHTML = AN.ui ? AN.ui.errorBox(AN.t('common.errorGeneric')) : '<p>Error</p>';
    }).then(function () {
      if (my !== token) return;
      AN.i18n.applyDom(el);
      var h1 = el.querySelector('h1');
      if (h1) { if (!h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1'); try { h1.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
      g.scrollTo(0, 0);
      AN.events.emit('route', current);
    });
  }

  function farmsFailed(el, error) {
    if (error.code === 'AUTH') return; // the auth:expired event already sends the user to the login page
    el.innerHTML = AN.ui.errorBox(error, { retryAction: 'routeRetry' });
    el.querySelector('[data-action="routeRetry"]').addEventListener('click', function () { R.reload(); });
  }
})(typeof window !== 'undefined' ? window : globalThis);
