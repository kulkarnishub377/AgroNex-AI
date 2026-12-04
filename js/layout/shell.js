/* AgroNex AI - application shell: sidebar/drawer, topbar (farm selector, language, theme, user menu),
   banner slot, main view host (#app-view) and footer disclaimer. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui;
  function t(k, p) { return AN.i18n.t(k, p); }

  var NAV = [
    { group: 'nav.group.farm', items: [
      { path: '/dashboard', icon: 'home', key: 'nav.dashboard' },
      { path: '/farms', icon: 'farm', key: 'nav.farms' }] },
    { group: 'nav.group.ai', items: [
      { path: '/disease', icon: 'scan', key: 'nav.disease' },
      { path: '/croprec', icon: 'sprout', key: 'nav.crop' },
      { path: '/irrigation', icon: 'drop', key: 'nav.irrigation' },
      { path: '/advisor', icon: 'bulb', key: 'nav.advisor' }] },
    { group: 'nav.group.planning', items: [
      { path: '/weather', icon: 'cloud', key: 'nav.weather' },
      { path: '/calendar', icon: 'calendar', key: 'nav.calendar' }] },
    { group: 'nav.group.more', items: [
      { path: '/chat', icon: 'chat', key: 'nav.chat', preview: true },
      { path: '/health', icon: 'heart', key: 'nav.health', preview: true },
      { path: '/notifications', icon: 'bell', key: 'nav.notifications', preview: true },
      { path: '/knowledge', icon: 'book', key: 'nav.knowledge', preview: true }] },
    { group: 'nav.group.admin', roles: ['admin'], items: [
      { path: '/admin', icon: 'shield', key: 'nav.admin' }] }
  ];

  var root = null, unbind = null, mode = 'demo', bannerHtml = '';

  function user() { return AN.store.getUser(); }
  function theme() { return document.documentElement.classList.contains('dark') ? 'dark' : 'light'; }

  var Shell = AN.shell = {
    nav: NAV,

    /** Farms visible to the signed-in user (admins see all). */
    myFarms: function () {
      var u = user(), farms = AN.store.get('db.farms', []) || [];
      if (!u) return [];
      return u.role === 'admin' ? farms : farms.filter(function (f) { return f.ownerId === u.id; });
    },
    /** Active farm object (falls back to the first farm and persists that choice). */
    activeFarm: function () {
      var farms = Shell.myFarms(), id = AN.store.getActiveFarmId();
      var f = farms.filter(function (x) { return x.id === id; })[0] || farms[0] || null;
      if (f && f.id !== id) AN.store.setActiveFarmId(f.id);
      return f;
    },

    applyTheme: function (name) {
      var dark = name !== 'light';
      document.documentElement.classList.toggle('dark', dark);
      var m = document.querySelector('meta[name="theme-color"]');
      if (m) m.setAttribute('content', dark ? '#0f172a' : '#f4f7fb');
    },
    toggleTheme: function () {
      var next = theme() === 'dark' ? 'light' : 'dark';
      AN.store.set('theme', next);
      Shell.applyTheme(next);
      Shell.renderTopbar();
      AN.router.reload(); // charts pick up theme colors
    },

    /** mode: 'demo' (backend offline / mock) or 'remote'. */
    setMode: function (m) {
      mode = m === 'remote' ? 'remote' : 'demo';
      if (AN.config && AN.config.runtime) AN.config.runtime.backendMode = mode;
      Shell.renderTopbar();
      Shell.setBanner(bannerHtml);
    },
    /** Put raw HTML (already escaped), or a function returning it (re-evaluated on re-render), into the banner slot. */
    setBanner: function (htmlOrFn) {
      bannerHtml = htmlOrFn || '';
      var slot = document.getElementById('an-banner-slot');
      if (slot) slot.innerHTML = typeof bannerHtml === 'function' ? bannerHtml() : bannerHtml;
    },

    mount: function (el) {
      root = el || document.getElementById('app');
      root.innerHTML =
        '<a href="#an-main" class="an-skip" data-i18n="nav.skip">' + esc(t('nav.skip')) + '</a>' +
        '<div class="an-shell" id="an-shell" data-layout="app">' +
          '<aside class="an-sidebar" id="an-sidebar" aria-label="' + esc(t('nav.main')) + '"></aside>' +
          '<div class="an-scrim" id="an-scrim" data-action="closeMenu"></div>' +
          '<div class="an-main-col">' +
            '<header class="an-topbar" id="an-topbar"></header>' +
            '<div id="an-banner-slot" class="px-4 pt-3 mx-auto w-full" style="max-width:80rem"></div>' +
            '<main class="an-main" id="an-main" tabindex="-1"><div id="app-view"></div></main>' +
            '<footer class="an-footer" id="an-footer" role="contentinfo"></footer>' +
          '</div>' +
        '</div>';
      if (unbind) unbind();
      unbind = U.bindActions(root, {
        openMenu: function () { Shell.toggleMenu(true); },
        closeMenu: function () { Shell.toggleMenu(false); },
        toggleTheme: function () { Shell.toggleTheme(); },
        setLang: function (el) {
          var code = el.getAttribute('data-lang');
          AN.i18n.setLang(code);
          var b = document.querySelector('[data-action="setLang"][data-lang="' + code + '"]');
          if (b) b.focus();
        },
        logout: function () { Shell.logout(); },
        resetDemo: function () {
          ui.confirm(t('common.resetDemoConfirm'), { danger: true }).then(function (ok) {
            if (!ok) return;
            AN.store.resetDemo();
            ui.toast(t('common.resetDone'), 'success');
            AN.router.navigate(AN.config.LOGIN_ROUTE, { replace: true });
          });
        },
        navClick: function () { Shell.toggleMenu(false); }
      });
      root.addEventListener('change', function (e) {
        if (e.target && e.target.id === 'an-farm-select') {
          AN.store.setActiveFarmId(e.target.value);
          AN.router.reload();
        }
      });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') Shell.toggleMenu(false); });
      Shell.render();
    },

    toggleMenu: function (open) {
      var sb = document.getElementById('an-sidebar'), sc = document.getElementById('an-scrim');
      if (!sb) return;
      sb.classList.toggle('open', !!open);
      sc.classList.toggle('open', !!open);
      var btn = document.getElementById('an-menu-btn');
      if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    },

    logout: function () {
      var done = function () {
        AN.store.setSession(null);
        ui.toast(t('auth.loggedOut'), 'info');
        AN.router.navigate('/', { replace: true });
      };
      if (AN.api && AN.api.auth && AN.api.auth.logout) {
        Promise.resolve(AN.api.auth.logout()).then(done, done);
      } else done();
    },

    render: function () {
      Shell.renderSidebar();
      Shell.renderTopbar();
      Shell.renderFooter();
      Shell.setBanner(bannerHtml);
    },

    /** Initials avatar for a user. */
    avatar: function (u) {
      var parts = String((u && u.name) || '?').trim().split(/\s+/);
      var ini = (parts[0] || '?').charAt(0) + (parts.length > 1 ? parts[parts.length - 1].charAt(0) : '');
      return '<span class="an-avatar" aria-hidden="true">' + esc(ini.toUpperCase()) + '</span>';
    },

    renderSidebar: function () {
      var sb = document.getElementById('an-sidebar');
      if (!sb) return;
      var u = user(), cur = AN.router.current();
      var h = '<div class="an-side-top"><a class="an-brand" href="#/dashboard"><span class="an-brand-mark">' + ui.icon('leaf') + '</span><span>' + esc(t('common.appName')) + '</span></a>' +
        '<button type="button" class="an-side-close" data-action="closeMenu" aria-label="' + esc(t('common.close')) + '">' + ui.icon('close') + '</button></div>' +
        '<nav aria-label="' + esc(t('nav.main')) + '">';
      NAV.forEach(function (grp) {
        if (grp.roles && (!u || grp.roles.indexOf(u.role) < 0)) return;
        h += '<div class="an-nav-group">' + esc(t(grp.group)) + '</div>';
        grp.items.forEach(function (it) {
          var active = cur && (cur.path === it.path || cur.path.indexOf(it.path + '/') === 0);
          h += '<a class="an-nav-link" href="#' + esc(it.path) + '" data-action="navClick"' + (active ? ' aria-current="page"' : '') + '>' + ui.icon(it.icon) +
            '<span>' + esc(t(it.key)) + '</span>' + (it.preview ? '<span class="an-badge an-badge-info">' + esc(t('common.preview')) + '</span>' : '') + '</a>';
        });
      });
      if (u) {
        h += '</nav><div class="an-side-foot"><div class="an-account">' + Shell.avatar(u) + '<span class="an-account-text"><strong>' + esc(u.name) + '</strong><small>' + esc(t('auth.role.' + u.role)) + '</small></span></div>' +
          '<div class="an-side-actions"><button type="button" class="an-side-btn" data-action="resetDemo">' + ui.icon('refresh') + '<span>' + esc(t('common.resetDemo')) + '</span></button>' +
          '<button type="button" class="an-side-btn" data-action="logout">' + ui.icon('logout') + '<span>' + esc(t('common.logout')) + '</span></button></div></div>';
        sb.innerHTML = h;
        return;
      }
      sb.innerHTML = h + '</nav>';
    },

    renderTopbar: function () {
      var tb = document.getElementById('an-topbar');
      if (!tb) return;
      var u = user(), lang = AN.i18n.getLang();
      var h = '<button type="button" id="an-menu-btn" class="an-icon-btn an-menu-btn" data-action="openMenu" aria-controls="an-sidebar" aria-expanded="false" aria-label="' + esc(t('nav.menu')) + '">' + ui.icon('menu') + '</button>';
      if (!u) h += '<a class="an-brand" href="#/login" style="padding:0"><span class="an-brand-mark">' + ui.icon('leaf') + '</span><span>' + esc(t('common.appName')) + '</span></a>';

      // farm selector (app layout only)
      h += '<div class="an-topbar-app flex items-center gap-2">';
      if (u) {
        var farms = Shell.myFarms(), af = Shell.activeFarm();
        if (farms.length) {
          h += '<label class="an-farm-pick">' + ui.icon('farm') + '<span class="sr-only">' + esc(t('common.selectFarm')) + '</span><select id="an-farm-select">' +
            farms.map(function (f) { return '<option value="' + esc(f.id) + '"' + (af && af.id === f.id ? ' selected' : '') + '>' + esc(f.name) + '</option>'; }).join('') + '</select></label>';
        } else h += '<span class="an-muted text-sm">' + esc(t('common.noFarm')) + '</span>';
      }
      h += '</div><div class="an-topbar-spacer"></div>';

      // backend mode indicator
      h += mode === 'remote'
        ? '<span class="an-mode an-mode-live" title="' + esc(t('common.backendOnline')) + '"><i aria-hidden="true"></i><span>' + esc(t('common.backendOnline')) + '</span></span>'
        : '<span class="an-mode an-mode-demo" title="' + esc(t('common.demoModeHint')) + '"><i aria-hidden="true"></i><span>' + esc(t('common.demoMode')) + '</span></span>';

      // language
      h += '<div class="an-seg" role="group" aria-label="' + esc(t('common.language')) + '">' + AN.config.LANGS.map(function (l) {
        return '<button type="button" data-action="setLang" data-lang="' + esc(l.code) + '" aria-pressed="' + (l.code === lang ? 'true' : 'false') + '" lang="' + esc(l.code) + '" title="' + esc(l.name) + '">' + esc(l.short) + '</button>';
      }).join('') + '</div>';

      // theme
      var dark = theme() === 'dark';
      h += '<button type="button" class="an-icon-btn" data-action="toggleTheme" aria-label="' + esc(t('common.toggleTheme')) + '" title="' + esc(dark ? t('common.themeLight') : t('common.themeDark')) + '">' + ui.icon(dark ? 'sun' : 'moon') + '</button>';

      // user
      if (u) {
        h += '<span class="an-topbar-app an-topbar-user"><span class="an-account an-account-top" title="' + esc(t('auth.role.' + u.role)) + '">' + Shell.avatar(u) +
          '<span class="an-account-text"><strong>' + esc(u.name) + '</strong><small>' + esc(t('auth.role.' + u.role)) + '</small></span></span>' +
          '<button type="button" class="an-icon-btn" data-action="logout" title="' + esc(t('common.logout')) + '">' + ui.icon('logout') + '<span class="sr-only">' + esc(t('common.logout')) + '</span></button></span>';
      }
      tb.innerHTML = h;
    },

    renderFooter: function () {
      var f = document.getElementById('an-footer');
      if (f) { f.textContent = ''; f.hidden = true; }
    },

    /** Toggle chrome: 'auth' hides sidebar/farm selector/user menu (login, register). */
    setLayout: function (layout) {
      var s = document.getElementById('an-shell');
      if (s) s.setAttribute('data-layout', layout === 'auth' || layout === 'landing' ? layout : 'app');
    }
  };

  AN.events.on('route', function (r) {
    var u = user();
    Shell.setLayout(r.def && r.def.layout === 'landing' ? 'landing' : (!u || (r.def && r.def.layout === 'auth') ? 'auth' : 'app'));
    Shell.renderSidebar();
    Shell.renderTopbar();
    Shell.toggleMenu(false);
  });
  AN.events.on('langchange', function () { if (root) Shell.render(); });
  AN.store.subscribe('session', function () { if (root) Shell.render(); });
  AN.store.subscribe('db.farms', function () { if (root) Shell.renderTopbar(); });
})(typeof window !== 'undefined' ? window : globalThis);
