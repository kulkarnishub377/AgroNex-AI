/* AgroNex AI v5 - mobile "More" sheet, quick search palette (Ctrl/Cmd+K) and connectivity toasts.
   Loaded after shell.js. Shell actions openMore / openSearch call into AN.sheets. All text goes through escapeHtml. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui, doc = g.document;
  function t(k, p) { return AN.i18n.t(k, p); }

  var openEl = null; // only one overlay at a time

  function closeOverlay() {
    if (!openEl) return;
    var el = openEl; openEl = null;
    el.classList.add('is-closing');
    g.setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 220);
    doc.removeEventListener('keydown', el._onKey, true);
    doc.documentElement.classList.remove('mo-lock');
    if (el._prev && el._prev.focus) { try { el._prev.focus(); } catch (e) { /* ignore */ } }
  }
  function mountOverlay(el, onKey) {
    closeOverlay();
    el._prev = doc.activeElement; el._onKey = onKey;
    doc.body.appendChild(el);
    doc.documentElement.classList.add('mo-lock');
    doc.addEventListener('keydown', onKey, true);
    openEl = el;
  }
  function visibleNav() {
    var u = AN.store.getUser(), out = [];
    AN.shell.nav.forEach(function (grp) {
      if (grp.roles && (!u || grp.roles.indexOf(u.role) < 0)) return;
      grp.items.forEach(function (it) { out.push({ it: it, group: grp.group }); });
    });
    return out;
  }
  function unread() { var b = doc.getElementById('an-bell-dot'); return b && !b.hidden ? b.textContent : ''; }

  /* ---------------- More sheet ---------------- */
  function openMore() {
    var u = AN.store.getUser();
    if (!u) return;
    var farms = AN.shell.myFarms(), active = AN.shell.activeFarm(), dark = doc.documentElement.classList.contains('dark');
    var lang = AN.i18n.getLang(), remote = AN.config.runtime && AN.config.runtime.backendMode === 'remote';
    var u0 = unread();

    var tools = visibleNav().map(function (x) {
      var badge = x.it.badgeKey === 'unread' && u0 ? '<span class="mo-tile-badge">' + esc(u0) + '</span>' : (x.it.preview ? '<span class="mo-tile-tag">' + esc(t('common.preview')) + '</span>' : '');
      return '<a class="mo-tile" href="#' + esc(x.it.path) + '" data-close="1"><span class="mo-tile-ico">' + ui.icon(x.it.icon) + '</span>' +
        '<span class="mo-tile-name">' + esc(t(x.it.key)) + '</span>' + badge + '</a>';
    }).join('');

    var farmRow = farms.length ? '<label class="mo-row"><span class="mo-row-k">' + ui.icon('farm') + esc(t('v5.more.farm')) + '</span>' +
      '<select class="an-input mo-farm" id="mo-farm" aria-label="' + esc(t('v5.more.farm')) + '">' + farms.map(function (f) {
        return '<option value="' + esc(f.id) + '"' + (active && active.id === f.id ? ' selected' : '') + '>' + esc(f.name) + '</option>';
      }).join('') + '</select></label>' : '';

    var langs = '<div class="an-seg" role="group" aria-label="' + esc(t('common.language')) + '">' + AN.config.LANGS.map(function (l) {
      return '<button type="button" data-mo-lang="' + esc(l.code) + '" aria-pressed="' + (l.code === lang ? 'true' : 'false') + '" lang="' + esc(l.code) + '">' + esc(l.name) + '</button>';
    }).join('') + '</div>';

    var el = doc.createElement('div');
    el.className = 'mo-sheet-back';
    el.innerHTML = '<div class="mo-sheet" role="dialog" aria-modal="true" aria-label="' + esc(t('v4.bn.more')) + '" tabindex="-1">' +
      '<div class="mo-grab" aria-hidden="true"><i></i></div>' +
      '<div class="mo-sheet-head"><span class="an-avatar" aria-hidden="true">' + esc(String(u.name || '?').trim().split(/\s+/).map(function (p) { return p.charAt(0); }).slice(0, 2).join('').toUpperCase()) + '</span>' +
        '<div class="flex-1" style="min-width:0"><strong>' + esc(u.name || '') + '</strong><small>' + esc(u.role === 'admin' ? t('auth.demoAdmin') : t('auth.demoFarmer')) + '</small></div>' +
        '<button type="button" class="an-icon-btn" data-close="1" aria-label="' + esc(t('common.close')) + '">' + ui.icon('close') + '</button></div>' +
      '<div class="mo-sheet-body">' +
        '<button type="button" class="mo-search" data-mo-search="1">' + ui.icon('search') + '<span>' + esc(t('v5.search.ph')) + '</span><kbd>Ctrl K</kbd></button>' +
        '<h3 class="mo-h">' + esc(t('v5.more.tools')) + '</h3><div class="mo-grid">' + tools + '</div>' +
        '<h3 class="mo-h">' + esc(t('v5.more.settings')) + '</h3><div class="mo-card">' + farmRow +
          '<div class="mo-row"><span class="mo-row-k">' + ui.icon('layers') + esc(t('common.language')) + '</span>' + langs + '</div>' +
          '<div class="mo-row"><span class="mo-row-k">' + ui.icon(dark ? 'moon' : 'sun') + esc(t('v5.more.theme')) + '</span>' +
            '<button type="button" class="an-btn an-btn-sm" data-mo-theme="1">' + ui.icon(dark ? 'sun' : 'moon') + esc(dark ? t('common.themeLight') : t('common.themeDark')) + '</button></div>' +
          '<div class="mo-row"><span class="mo-row-k">' + ui.icon('info') + esc(t('v5.more.mode')) + '</span>' +
            '<button type="button" class="an-mode ' + (remote ? 'an-mode-live' : 'an-mode-demo') + '" data-mo-mode="1"><i aria-hidden="true"></i><span>' + esc(remote ? t('v4.liveServer') : t('common.demoMode')) + '</span></button></div>' +
        '</div>' +
        '<div class="mo-actions"><button type="button" class="an-btn" data-mo-reset="1">' + ui.icon('refresh') + esc(t('common.reset')) + '</button>' +
        '<button type="button" class="an-btn an-btn-danger" data-mo-logout="1">' + ui.icon('logout') + esc(t('common.logout')) + '</button></div>' +
      '</div></div>';

    var sheet = el.firstChild;
    mountOverlay(el, function (e) { if (e.key === 'Escape') { e.stopPropagation(); closeOverlay(); } });
    g.setTimeout(function () { sheet.focus(); }, 30);

    el.addEventListener('click', function (e) {
      var tg = e.target;
      if (tg === el || tg.closest('[data-close]')) { closeOverlay(); return; }
      if (tg.closest('[data-mo-search]')) { closeOverlay(); g.setTimeout(openSearch, 240); return; }
      var lg = tg.closest('[data-mo-lang]');
      if (lg) { AN.i18n.setLang(lg.getAttribute('data-mo-lang')); closeOverlay(); return; }
      if (tg.closest('[data-mo-theme]')) { closeOverlay(); AN.shell.toggleTheme(); return; }
      if (tg.closest('[data-mo-mode]')) { closeOverlay(); AN.shell.render(); doc.querySelector('[data-action="checkServer"]') && doc.querySelector('[data-action="checkServer"]').click(); return; }
      if (tg.closest('[data-mo-reset]')) { closeOverlay(); doc.querySelector('[data-action="resetDemo"]') && doc.querySelector('[data-action="resetDemo"]').click(); return; }
      if (tg.closest('[data-mo-logout]')) { closeOverlay(); AN.shell.logout(); return; }
    });
    el.addEventListener('change', function (e) {
      if (e.target && e.target.id === 'mo-farm') {
        AN.store.setActiveFarmId(e.target.value);
        AN.shell.renderRail();
        AN.router.reload();
        closeOverlay();
      }
    });

    // swipe down to dismiss
    var y0 = null, dy = 0;
    sheet.addEventListener('touchstart', function (e) {
      var body = sheet.querySelector('.mo-sheet-body');
      if (body && body.scrollTop > 0 && !e.target.closest('.mo-grab, .mo-sheet-head')) return;
      y0 = e.touches[0].clientY; dy = 0; sheet.style.transition = 'none';
    }, { passive: true });
    sheet.addEventListener('touchmove', function (e) {
      if (y0 === null) return;
      dy = Math.max(0, e.touches[0].clientY - y0);
      sheet.style.transform = 'translateY(' + dy + 'px)';
    }, { passive: true });
    sheet.addEventListener('touchend', function () {
      if (y0 === null) return;
      sheet.style.transition = ''; sheet.style.transform = '';
      if (dy > 90) closeOverlay();
      y0 = null;
    });
  }

  /* ---------------- Quick search palette ---------------- */
  function buildItems() {
    var items = [], u = AN.store.getUser();
    if (!u) return items;
    visibleNav().forEach(function (x) {
      items.push({ kind: 'pages', icon: x.it.icon, label: t(x.it.key), sub: t(x.group), run: function () { AN.router.navigate(x.it.path); } });
    });
    AN.shell.myFarms().forEach(function (f) {
      items.push({ kind: 'farms', icon: 'farm', label: f.name, sub: [f.village, f.district].filter(Boolean).join(', '), run: function () {
        AN.store.setActiveFarmId(f.id); AN.shell.renderRail(); AN.router.navigate('/farms/' + encodeURIComponent(f.id));
      } });
    });
    items.push({ kind: 'actions', icon: 'scan', label: t('v5.act.scan'), sub: t('nav.disease'), run: function () { AN.router.navigate('/disease'); } });
    items.push({ kind: 'actions', icon: doc.documentElement.classList.contains('dark') ? 'sun' : 'moon', label: t('v5.act.theme'), sub: t('v5.more.theme'), run: function () { AN.shell.toggleTheme(); } });
    AN.config.LANGS.forEach(function (l) {
      if (l.code === AN.i18n.getLang()) return;
      items.push({ kind: 'actions', icon: 'layers', label: t('v5.act.lang', { name: l.name }), sub: t('common.language'), run: function () { AN.i18n.setLang(l.code); } });
    });
    items.push({ kind: 'actions', icon: 'logout', label: t('common.logout'), sub: '', run: function () { AN.shell.logout(); } });
    return items;
  }
  function score(it, q) {
    if (!q) return it.kind === 'pages' ? 1 : (it.kind === 'farms' ? 0.5 : 0.1);
    var hay = (it.label + ' ' + it.sub).toLowerCase(), toks = q.toLowerCase().split(/\s+/).filter(Boolean), s = 0;
    for (var i = 0; i < toks.length; i++) {
      var p = hay.indexOf(toks[i]);
      if (p < 0) return 0;
      s += p === 0 || hay.charAt(p - 1) === ' ' ? 2 : 1;
    }
    return s + (it.label.toLowerCase().indexOf(toks[0]) === 0 ? 1 : 0);
  }

  function openSearch() {
    if (!AN.store.getUser()) return;
    var all = buildItems(), cur = 0, shown = [];
    var el = doc.createElement('div');
    el.className = 'mo-pal-back';
    el.innerHTML = '<div class="mo-pal" role="dialog" aria-modal="true" aria-label="' + esc(t('v5.search.title')) + '">' +
      '<div class="mo-pal-in">' + ui.icon('search') + '<input id="mo-q" type="search" autocomplete="off" spellcheck="false" placeholder="' + esc(t('v5.search.ph')) + '" aria-label="' + esc(t('v5.search.title')) + '" aria-controls="mo-list">' +
      '<button type="button" class="an-icon-btn" data-close="1" aria-label="' + esc(t('common.close')) + '">' + ui.icon('close') + '</button></div>' +
      '<div id="mo-list" class="mo-pal-list" role="listbox"></div>' +
      '<div class="mo-pal-foot">' + esc(t('v5.search.hint')) + '</div></div>';
    var input, list;

    function paint() {
      var q = input.value.trim();
      shown = all.map(function (it) { return { it: it, s: score(it, q) }; }).filter(function (x) { return x.s > 0; })
        .sort(function (a, b) { return b.s - a.s; }).slice(0, 12).map(function (x) { return x.it; });
      if (cur >= shown.length) cur = Math.max(0, shown.length - 1);
      if (!shown.length) { list.innerHTML = '<p class="mo-pal-none">' + esc(t('v5.search.none', { q: q })) + '</p>'; return; }
      var h = '', last = '';
      shown.forEach(function (it, i) {
        if (it.kind !== last) { last = it.kind; h += '<div class="mo-pal-group">' + esc(t('v5.search.' + it.kind)) + '</div>'; }
        h += '<button type="button" role="option" class="mo-pal-item' + (i === cur ? ' is-on' : '') + '" data-i="' + i + '" aria-selected="' + (i === cur) + '">' +
          '<span class="mo-tile-ico">' + ui.icon(it.icon) + '</span><span class="mo-pal-lbl">' + esc(it.label) + '</span>' +
          (it.sub ? '<span class="mo-pal-sub">' + esc(it.sub) + '</span>' : '') + '</button>';
      });
      list.innerHTML = h;
      var on = list.querySelector('.is-on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
    }
    function run(i) { var it = shown[i]; if (!it) return; closeOverlay(); g.setTimeout(it.run, 60); }

    mountOverlay(el, function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); closeOverlay(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); cur = Math.min(shown.length - 1, cur + 1); paint(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); cur = Math.max(0, cur - 1); paint(); }
      else if (e.key === 'Enter' && doc.activeElement === input) { e.preventDefault(); run(cur); }
    });
    input = el.querySelector('#mo-q'); list = el.querySelector('#mo-list');
    input.addEventListener('input', function () { cur = 0; paint(); });
    el.addEventListener('click', function (e) {
      if (e.target === el || e.target.closest('[data-close]')) { closeOverlay(); return; }
      var b = e.target.closest('[data-i]'); if (b) run(parseInt(b.getAttribute('data-i'), 10));
    });
    el.addEventListener('mousemove', function (e) {
      var b = e.target.closest && e.target.closest('[data-i]');
      if (b) { var i = parseInt(b.getAttribute('data-i'), 10); if (i !== cur) { cur = i; paint(); } }
    });
    paint();
    g.setTimeout(function () { input.focus(); }, 30);
  }

  AN.sheets = { openMore: openMore, openSearch: openSearch, close: closeOverlay };

  /* global shortcuts */
  doc.addEventListener('keydown', function (e) {
    var tg = e.target, typing = tg && (/^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName) || tg.isContentEditable);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); }
    else if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey) { e.preventDefault(); openSearch(); }
  });
  AN.events.on('route', function () { closeOverlay(); });

  /* connectivity feedback */
  g.addEventListener('offline', function () { if (AN.store.getUser()) ui.toast(t('v5.offline'), 'warn'); });
  g.addEventListener('online', function () { if (AN.store.getUser()) ui.toast(t('v5.online'), 'success'); });

  /* tiny haptic tick on the scan button (devices that support it) */
  doc.addEventListener('pointerdown', function (e) {
    if (e.target.closest && e.target.closest('.an-bn-fab') && g.navigator.vibrate) { try { g.navigator.vibrate(12); } catch (x) { /* ignore */ } }
  }, { passive: true });
})(typeof window !== 'undefined' ? window : globalThis);
