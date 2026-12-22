/* AgroNex AI v4 - Responsive Field OS shell:
   Desktop left rail (surface-matched, farm card switcher, unread badges), minimal sticky topbar,
   mobile fixed bottom navigation bar, slide-over drawer, and honest persistent footer. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui;
  function t(k, p) { return AN.i18n.t(k, p); }

  var NAV = [
    { group: 'nav.group.farm', items: [
      { path: '/dashboard', icon: 'home', key: 'nav.dashboard' },
      { path: '/farms', icon: 'farm', key: 'nav.farms' }
    ] },
    { group: 'nav.group.ai', items: [
      { path: '/disease', icon: 'scan', key: 'nav.disease' },
      { path: '/croprec', icon: 'sprout', key: 'nav.crop' },
      { path: '/irrigation', icon: 'drop', key: 'nav.irrigation' },
      { path: '/advisor', icon: 'bulb', key: 'nav.advisor' },
      { path: '/devices', icon: 'power', key: 'nav.devices' }
    ] },
    { group: 'nav.group.planning', items: [
      { path: '/weather', icon: 'cloud', key: 'nav.weather' },
      { path: '/calendar', icon: 'calendar', key: 'nav.calendar' },
      { path: '/mandi', icon: 'chart', key: 'nav.mandi' },
      { path: '/report', icon: 'book', key: 'nav.report' }
    ] },
    { group: 'nav.group.more', items: [
      { path: '/chat', icon: 'chat', key: 'nav.chat', preview: true },
      { path: '/health', icon: 'heart', key: 'nav.health', preview: true },
      { path: '/notifications', icon: 'bell', key: 'nav.notifications', badgeKey: 'unread' },
      { path: '/knowledge', icon: 'book', key: 'nav.knowledge', preview: true }
    ] },
    { group: 'nav.group.admin', roles: ['admin'], items: [
      { path: '/admin', icon: 'shield', key: 'nav.admin' }
    ] }
  ];

  var BOTTOM_NAV = [
    { path: '/dashboard', icon: 'home', key: 'v4.bn.home' },
    { path: '/irrigation', icon: 'drop', key: 'v4.bn.water' },
    { path: '/disease', icon: 'leaf', key: 'v4.bn.scan', fab: true },
    { path: '/weather', icon: 'cloud', key: 'v5.bn.weather' },
    { action: 'openMore', icon: 'menu', key: 'v4.bn.more', dotKey: 'unread' }
  ];

  var root = null, unbind = null, mode = 'demo', bannerHtml = '', unreadCount = 0;

  function user() { return AN.store.getUser(); }
  function theme() { return document.documentElement.classList.contains('dark') ? 'dark' : 'light'; }
  function isActive(path) {
    var cur = AN.router.current();
    return cur && (cur.path === path || cur.path.indexOf(path + '/') === 0);
  }
  function currentTitle() {
    var cur = AN.router.current();
    return cur && cur.def && cur.def.titleKey ? t(cur.def.titleKey) : t('common.appName');
  }

  var Shell = AN.shell = {
    nav: NAV,

    myFarms: function () {
      var u = user();
      if (!u) return [];
      if (AN.http.dataMode() === 'remote') return AN.api.farms.cached() || []; // loaded by the router before the page renders
      return (AN.store.get('db.farms', []) || []).filter(function (f) { return f.ownerId === u.id; });
    },
    activeFarm: function () {
      var farms = Shell.myFarms(), id = AN.store.getActiveFarmId();
      var f = farms.filter(function (x) { return x.id === id; })[0] || farms[0] || null;
      if (f && f.id !== id) AN.store.setActiveFarmId(f.id);
      return f;
    },

    applyTheme: function (name) {
      var dark = name === 'dark';
      document.documentElement.classList.toggle('dark', dark);
      var m = document.querySelector('meta[name="theme-color"]');
      if (m) m.setAttribute('content', dark ? '#11141B' : '#EDF3F1');
    },
    toggleTheme: function () {
      var next = theme() === 'dark' ? 'light' : 'dark';
      AN.store.set('theme', next);
      Shell.applyTheme(next);
      Shell.render();
      AN.router.reload();
    },

    setMode: function (m) {
      mode = m === 'remote' ? 'remote' : 'demo';
      if (AN.config && AN.config.runtime) AN.config.runtime.backendMode = mode;
      Shell.renderTopbar();
      Shell.renderFooter();
      Shell.setBanner(bannerHtml);
    },
    setBanner: function (htmlOrFn) {
      bannerHtml = htmlOrFn || '';
      var slot = document.getElementById('an-banner-slot');
      if (slot) slot.innerHTML = typeof bannerHtml === 'function' ? bannerHtml() : bannerHtml;
    },

    refreshUnread: function () {
      var u = user();
      if (!u || !AN.api || !AN.api.notifications || !AN.api.notifications.list) {
        unreadCount = 0;
        Shell.renderBadgesOnly();
        return Promise.resolve(0);
      }
      return AN.api.notifications.list().then(function (env) {
        if (env && env.ok && Array.isArray(env.data)) {
          unreadCount = env.data.filter(function (n) { return !n.read; }).length;
        }
        Shell.renderBadgesOnly();
        return unreadCount;
      }, function () { return unreadCount; });
    },
    renderBadgesOnly: function () {
      if (!root) return;
      var bell = root.querySelector('#an-bell-dot');
      if (bell) { bell.textContent = unreadCount > 9 ? '9+' : String(unreadCount); bell.hidden = unreadCount < 1; }
      var navPill = root.querySelector('#an-nav-unread');
      if (navPill) { navPill.textContent = unreadCount > 9 ? '9+' : String(unreadCount); navPill.hidden = unreadCount < 1; }
      var bnDot = root.querySelector('#an-bn-dot');
      if (bnDot) bnDot.hidden = unreadCount < 1;
    },

    avatar: function (u) {
      var parts = String((u && u.name) || '?').trim().split(/\s+/);
      var ini = (parts[0] || '?').charAt(0) + (parts.length > 1 ? parts[parts.length - 1].charAt(0) : '');
      return '<span class="an-avatar" aria-hidden="true">' + esc(ini.toUpperCase()) + '</span>';
    },

    mount: function (el) {
      root = el || document.getElementById('app');
      root.innerHTML =
        '<a href="#an-main" class="an-skip" data-i18n="nav.skip">' + esc(t('nav.skip')) + '</a>' +
        '<div class="an-shell" id="an-shell" data-layout="app">' +
          '<aside class="an-rail" id="an-rail" aria-label="' + esc(t('nav.main')) + '"></aside>' +
          '<div class="an-scrim" id="an-scrim" data-action="closeMenu"></div>' +
          '<div class="an-main-col">' +
            '<header class="an-topbar" id="an-topbar"></header>' +
            '<div id="an-banner-slot" class="px-4 pt-3 mx-auto w-full" style="max-width:82rem"></div>' +
            '<main class="an-main" id="an-main" tabindex="-1"><div id="app-view"></div></main>' +
            '<footer class="an-footer" id="an-footer" role="contentinfo"></footer>' +
          '</div>' +
          '<nav class="an-bottom-nav" id="an-bottom-nav" aria-label="' + esc(t('v4.quickNav')) + '"></nav>' +
        '</div>';

      if (unbind) unbind();
      unbind = U.bindActions(root, {
        openMenu: function () { Shell.toggleMenu(true); },
        openMore: function () { if (AN.sheets) AN.sheets.openMore(); },
        openSearch: function () { if (AN.sheets) AN.sheets.openSearch(); },
        closeMenu: function () { Shell.toggleMenu(false); },
        toggleTheme: function () { Shell.toggleTheme(); },
        checkServer: function () {
          if (!AN.api || !AN.api.recheck) return;
          ui.toast(t('v4.checkingServer'), 'info');
          AN.api.recheck().then(function (m) {
            Shell.setMode(m);
            ui.toast(t(m === 'remote' ? 'common.backendOnline' : 'v4.demoActiveToast'), m === 'remote' ? 'success' : 'warn');
          });
        },
        setLang: function (btn) {
          var code = btn.getAttribute('data-lang');
          AN.i18n.setLang(code);
          var focusBtn = document.querySelector('[data-action="setLang"][data-lang="' + code + '"]');
          if (focusBtn) focusBtn.focus();
        },
        logout: function () { Shell.logout(); },
        resetDemo: function () {
          ui.confirm(t('common.resetDemoConfirm'), { danger: true }).then(function (ok) {
            if (!ok) return;
            AN.store.resetDemo();
            unreadCount = 0;
            ui.toast(t('common.resetDone'), 'success');
            AN.router.navigate(AN.config.LOGIN_ROUTE, { replace: true });
          });
        },
        navClick: function () { Shell.toggleMenu(false); }
      });

      root.addEventListener('change', function (e) {
        if (e.target && (e.target.id === 'an-farm-select' || e.target.id === 'an-rail-farm-select')) {
          AN.store.setActiveFarmId(e.target.value);
          Shell.renderRail();
          AN.router.reload();
        }
      });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') Shell.toggleMenu(false); });
      Shell.render();
    },

    toggleMenu: function (open) {
      var sb = document.getElementById('an-rail'), sc = document.getElementById('an-scrim');
      if (!sb) return;
      sb.classList.toggle('open', !!open);
      if (sc) sc.classList.toggle('open', !!open);
      var btn = document.getElementById('an-menu-btn');
      if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    },

    logout: function () {
      var done = function () {
        AN.store.setSession(null);
        unreadCount = 0;
        ui.toast(t('auth.loggedOut'), 'info');
        AN.router.navigate('/', { replace: true });
      };
      if (AN.api && AN.api.auth && AN.api.auth.logout) {
        Promise.resolve(AN.api.auth.logout()).then(done, done);
      } else done();
    },

    render: function () {
      Shell.renderRail();
      Shell.renderTopbar();
      Shell.renderBottomNav();
      Shell.renderFooter();
      Shell.setBanner(bannerHtml);
      Shell.renderBadgesOnly();
    },

    renderRail: function () {
      var sb = document.getElementById('an-rail');
      if (!sb) return;
      var u = user();
      var h = '<div class="an-rail-head">' +
        '<a class="an-brand" href="#/dashboard" data-action="navClick"><span class="an-brand-mark">' + ui.icon('leaf') + '</span><span>' + esc(t('common.appName')) + '</span></a>' +
        '<button type="button" class="an-rail-close" data-action="closeMenu" aria-label="' + esc(t('common.close')) + '">' + ui.icon('close') + '</button></div>';

      if (u) {
        var farms = Shell.myFarms(), af = Shell.activeFarm();
        h += '<div class="an-rail-farm"><div class="an-rail-farm-label">' + ui.icon('pin') + '<span>' + esc(t('dashboard.activeFarm')) + '</span></div>';
        if (farms.length) {
          h += '<label class="sr-only" for="an-rail-farm-select">' + esc(t('common.selectFarm')) + '</label>' +
            '<select id="an-rail-farm-select">' + farms.map(function (f) {
              return '<option value="' + esc(f.id) + '"' + (af && af.id === f.id ? ' selected' : '') + '>' + esc(f.name) + '</option>';
            }).join('') + '</select>' +
            (af ? '<div class="an-rail-farm-meta">' + esc([af.village, af.district].filter(Boolean).join(', ')) + ' · ' + esc(U.formatNumber(af.areaAcres)) + ' ' + esc(t('common.acres')) + '</div>' : '');
        } else {
          h += '<a class="an-btn an-btn-sm an-btn-soft w-full" href="#/farms" data-action="navClick">' + ui.icon('plus') + esc(t('dashboard.addFarm')) + '</a>';
        }
        h += '</div>';
      }

      h += '<nav aria-label="' + esc(t('nav.main')) + '">';
      NAV.forEach(function (grp) {
        if (grp.roles && (!u || grp.roles.indexOf(u.role) < 0)) return;
        h += '<div class="an-nav-group">' + esc(t(grp.group)) + '</div>';
        grp.items.forEach(function (it) {
          var active = isActive(it.path);
          var badge = '';
          if (it.badgeKey === 'unread') {
            badge = '<span class="an-nav-pill an-nav-pill-dot" id="an-nav-unread"' + (unreadCount < 1 ? ' hidden' : '') + '>' + (unreadCount > 9 ? '9+' : unreadCount) + '</span>';
          } else if (it.preview) {
            badge = '<span class="an-nav-pill">' + esc(t('common.preview')) + '</span>';
          }
          h += '<a class="an-nav-link" href="#' + esc(it.path) + '" data-action="navClick"' + (active ? ' aria-current="page"' : '') + '>' +
            ui.icon(it.icon) + '<span>' + esc(t(it.key)) + '</span>' + badge + '</a>';
        });
      });
      h += '</nav>';

      if (u) {
        h += '<div class="an-rail-foot">' +
          '<div class="an-account">' + Shell.avatar(u) + '<span class="an-account-text"><strong>' + esc(u.name) + '</strong><small>' + esc(t('auth.role.' + u.role)) + '</small></span></div>' +
          '<div class="an-rail-actions">' +
            '<button type="button" class="an-rail-btn" data-action="resetDemo" title="' + esc(t('common.resetDemo')) + '">' + ui.icon('refresh') + '<span>' + esc(t('common.reset')) + '</span></button>' +
            '<button type="button" class="an-rail-btn" data-action="logout">' + ui.icon('logout') + '<span>' + esc(t('common.logout')) + '</span></button>' +
          '</div></div>';
      }
      sb.innerHTML = h;
    },

    renderTopbar: function () {
      var tb = document.getElementById('an-topbar');
      if (!tb) return;
      var u = user(), lang = AN.i18n.getLang(), dark = theme() === 'dark';
      var h = '<button type="button" id="an-menu-btn" class="an-icon-btn an-menu-btn" data-action="openMenu" aria-controls="an-rail" aria-expanded="false" aria-label="' + esc(t('nav.menu')) + '">' + ui.icon('menu') + '</button>';

      if (u) {
        h += '<span class="an-top-title">' + esc(currentTitle()) + '</span>';
      } else {
        h += '<a class="an-brand" href="#/"><span class="an-brand-mark">' + ui.icon('leaf') + '</span><span>' + esc(t('common.appName')) + '</span></a>';
      }
      h += '<div class="an-topbar-spacer"></div>';

      // Backend / Simulation mode capsule (clickable to recheck server)
      h += mode === 'remote'
        ? '<button type="button" class="an-mode an-mode-live" data-action="checkServer" title="' + esc(t('common.backendOnline')) + '"><i aria-hidden="true"></i><span class="an-mode-text">' + esc(t('v4.liveServer')) + '</span></button>'
        : '<button type="button" class="an-mode an-mode-demo" data-action="checkServer" title="' + esc(t('v4.demoModeTap')) + '"><i aria-hidden="true"></i><span class="an-mode-text">' + esc(t('common.demoMode')) + '</span></button>';

      // Quick search (Ctrl+K)
      if (u) h += '<button type="button" class="an-icon-btn an-top-search" data-action="openSearch" aria-label="' + esc(t('v5.search.open')) + '" title="' + esc(t('v5.search.open')) + ' (Ctrl K)">' + ui.icon('search') + '</button>';

      // Language selector
      h += '<div class="an-seg" role="group" aria-label="' + esc(t('common.language')) + '">' + AN.config.LANGS.map(function (l) {
        return '<button type="button" data-action="setLang" data-lang="' + esc(l.code) + '" aria-pressed="' + (l.code === lang ? 'true' : 'false') + '" lang="' + esc(l.code) + '" title="' + esc(l.name) + '">' + esc(l.short) + '</button>';
      }).join('') + '</div>';

      // Theme toggle
      h += '<button type="button" class="an-icon-btn" data-action="toggleTheme" aria-label="' + esc(t('common.toggleTheme')) + '" title="' + esc(dark ? t('common.themeLight') : t('common.themeDark')) + '">' + ui.icon(dark ? 'sun' : 'moon') + '</button>';

      // Notifications bell (app mode)
      if (u) {
        h += '<a class="an-icon-btn an-topbar-app" href="#/notifications" aria-label="' + esc(t('nav.notifications')) + '">' + ui.icon('bell') +
          '<span class="an-bell-dot" id="an-bell-dot"' + (unreadCount < 1 ? ' hidden' : '') + '>' + (unreadCount > 9 ? '9+' : unreadCount) + '</span></a>';
      }
      tb.innerHTML = h;
    },

    renderBottomNav: function () {
      var bn = document.getElementById('an-bottom-nav');
      if (!bn) return;
      bn.innerHTML = BOTTOM_NAV.map(function (it) {
        if (it.action) {
          return '<button type="button" class="an-bn-item" data-action="' + esc(it.action) + '">' + ui.icon(it.icon) +
            '<span>' + esc(t(it.key)) + '</span>' +
            (it.dotKey === 'unread' ? '<span class="an-bn-badge" id="an-bn-dot"' + (unreadCount < 1 ? ' hidden' : '') + '></span>' : '') +
            '</button>';
        }
        if (it.fab) {
          return '<a class="an-bn-fab" href="#' + esc(it.path) + '"' + (isActive(it.path) ? ' aria-current="page"' : '') + ' aria-label="' + esc(t(it.key)) + '">' +
            '<span class="an-bn-fab-disc"><span class="an-bn-fab-ring" aria-hidden="true"></span>' + ui.icon(it.icon) + '</span><span class="an-bn-fab-label">' + esc(t(it.key)) + '</span></a>';
        }
        return '<a class="an-bn-item" href="#' + esc(it.path) + '"' + (isActive(it.path) ? ' aria-current="page"' : '') + '>' +
          ui.icon(it.icon) + '<span>' + esc(t(it.key)) + '</span></a>';
      }).join('');
    },

    renderFooter: function () {
      var f = document.getElementById('an-footer');
      if (!f) return;
      f.hidden = false;
      f.innerHTML = ui.badge(mode === 'remote' ? t('v4.liveServer') : t('v4.simulationMode'), mode === 'remote' ? 'ok' : 'warn') +
        '<span>' + esc(t('disclaimer.footer')) + '</span>';
    },

    setLayout: function (layout) {
      var s = document.getElementById('an-shell');
      if (s) s.setAttribute('data-layout', layout === 'auth' || layout === 'landing' ? layout : 'app');
    }
  };

  AN.events.on('route', function (r) {
    var u = user();
    Shell.setLayout(r.def && r.def.layout === 'landing' ? 'landing' : (!u || (r.def && r.def.layout === 'auth') ? 'auth' : 'app'));
    Shell.render();
    Shell.toggleMenu(false);
    if (u) Shell.refreshUnread();
  });
  AN.events.on('langchange', function () { if (root) Shell.render(); });
  AN.events.on('farms:changed', function () { if (root) Shell.renderRail(); });
  AN.events.on('notifications:changed', function () { Shell.refreshUnread(); });
  AN.store.subscribe('session', function () { if (root) { Shell.render(); Shell.refreshUnread(); } });
  AN.store.subscribe('db.farms', function () { if (root) Shell.renderRail(); });
  AN.store.subscribe('db.notifications', function () { Shell.refreshUnread(); });
})(typeof window !== 'undefined' ? window : globalThis);
