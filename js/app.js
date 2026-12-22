/* AgroNex AI v4 - app bootstrap. */
(function (g) {
  'use strict';
  var AN = g.AgroNex;

  function registerRoutes() {
    var r = AN.router;
    r.register('/', { view: 'landing', layout: 'landing', titleKey: 'lp.title' });
    r.register('/login', { view: 'login', guestOnly: true, layout: 'auth', titleKey: 'nav.login' });
    r.register('/register', { view: 'register', guestOnly: true, layout: 'auth', titleKey: 'nav.register' });
    r.register('/dashboard', { view: 'dashboard', auth: true, titleKey: 'nav.dashboard' });
    r.register('/farms', { view: 'farms', auth: true, titleKey: 'nav.farms' });
    r.register('/farms/:id', { view: 'farm-detail', auth: true, titleKey: 'nav.farms' });
    r.register('/disease', { view: 'disease', auth: true, titleKey: 'nav.disease' });
    r.register('/croprec', { view: 'croprec', auth: true, titleKey: 'nav.crop' });
    r.register('/irrigation', { view: 'irrigation', auth: true, titleKey: 'nav.irrigation' });
    r.register('/advisor', { view: 'advisor', auth: true, titleKey: 'nav.advisor' });
    r.register('/devices', { view: 'devices', auth: true, titleKey: 'nav.devices' });
    r.register('/weather', { view: 'weather', auth: true, titleKey: 'nav.weather' });
    r.register('/calendar', { view: 'calendar', auth: true, titleKey: 'nav.calendar' });
    r.register('/mandi', { view: 'mandi', auth: true, titleKey: 'nav.mandi' });
    r.register('/report', { view: 'report', auth: true, titleKey: 'nav.report' });
    r.register('/chat', { view: 'chat', auth: true, titleKey: 'nav.chat' });
    r.register('/health', { view: 'health', auth: true, titleKey: 'nav.health' });
    r.register('/notifications', { view: 'notifications', auth: true, titleKey: 'nav.notifications' });
    r.register('/knowledge', { view: 'knowledge', auth: true, titleKey: 'nav.knowledge' });
    r.register('/admin', { view: 'admin', auth: true, roles: ['admin'], titleKey: 'nav.admin' });
  }

  function detectBackend() {
    var cfg = AN.config.API;
    if (!cfg.autoDetect || !AN.api || typeof AN.api.init !== 'function') return Promise.resolve('demo');
    var timeout = new Promise(function (res) { setTimeout(function () { res('demo'); }, (cfg.healthTimeoutMs || 1800) + 800); });
    return Promise.race([Promise.resolve().then(function () { return AN.api.init(); }), timeout])
      .then(function (m) { return m === 'remote' ? 'remote' : 'demo'; }, function () { return 'demo'; });
  }

  function boot() {
    var store = AN.store, shell = AN.shell;
    var hadData = store.has('db.farms');
    store.seedIfEmpty();
    if (hadData) store.migrateSeed(); else store.set('seedVersion', AN.config.SEED_VERSION || 2);
    AN.i18n.init();
    shell.applyTheme(store.get('theme', AN.config.DEFAULT_THEME));
    shell.mount(document.getElementById('app'));
    AN.i18n.applyDom(document);
    registerRoutes();

    AN.events.on('langchange', function () { AN.router.reload(); });
    AN.events.on('backend:mode', function (m) { shell.setMode(m); });
    AN.events.on('auth:expired', function () {
      store.setSession(null);
      AN.ui.toast(AN.t('common.errorAuth'), 'error');
      AN.router.navigate(AN.config.LOGIN_ROUTE, { replace: true });
    });
    AN.events.on('store:error', function () { AN.ui.toast(AN.t('common.errorGeneric'), 'error'); });

    var host = document.getElementById('app-view');
    if (host) host.innerHTML = AN.ui.loading();

    detectBackend().then(function (mode) {
      AN.config.runtime.backendChecked = true;
      shell.setMode(mode);
      AN.router.start();
    });
  }

  AN.boot = boot;
  // Offline use: browsers allow a service worker only on https and localhost, not on a double-clicked file.
  if (g.navigator && 'serviceWorker' in g.navigator && /^https?:$/.test(g.location.protocol)) {
    g.addEventListener('load', function () { g.navigator.serviceWorker.register('sw.js').catch(function () { /* not allowed here */ }); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
