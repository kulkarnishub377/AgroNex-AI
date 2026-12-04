/* AgroNex AI - landing (brand) page. First page a visitor sees; the sign-in form lives at #/login.
   Self-contained styling in assets/css/landing.css (always light). All text goes through t() and is escaped. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui;
  function t(k, p) { return AN.i18n.t(k, p); }
  function ic(n, cls) { return ui.icon(n, cls); }

  var DEMO = { phone: '9999900001', password: 'demo123' };
  var unbind = null, busy = false;
  var ARROW = '<svg class="an-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

  /* ---------- small visual helpers ---------- */
  function leafSvg(opts) {
    opts = opts || {};
    var veins = '';
    for (var i = 1; i <= 6; i++) {
      var x = 34 + i * 26, y = 168 - i * 23;
      veins += '<path d="M' + x + ' ' + y + ' q22 -2 40 -20 M' + x + ' ' + y + ' q-22 -4 -34 -26" />';
    }
    return '<svg class="lp-leaf" viewBox="0 0 240 200" role="presentation" focusable="false">' +
      '<defs><linearGradient id="lpLeafG' + (opts.id || '') + '" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#2f7a16"/><stop offset="1" stop-color="#8cc63f"/></linearGradient></defs>' +
      '<path d="M22 182 C 26 88 112 20 220 14 C 214 112 142 188 22 182 Z" fill="url(#lpLeafG' + (opts.id || '') + ')"/>' +
      '<g fill="none" stroke="rgba(255,255,255,.55)" stroke-width="2.2" stroke-linecap="round">' +
      '<path d="M22 182 C 80 124 150 70 220 14" stroke-width="3.6" stroke="rgba(255,255,255,.8)"/>' + veins + '</g></svg>';
  }
  function dayLabel(offset) {
    var loc = AN.i18n.locale();
    var d = new Date(); d.setDate(d.getDate() + offset);
    try { return new Intl.DateTimeFormat(loc, { weekday: 'short' }).format(d); } catch (e) { return ''; }
  }
  function cropName(key, fallback) {
    try { return AN.i18n.tName(AN.data.cropsCatalog[key].name) || fallback; } catch (e) { return fallback; }
  }

  /* ---------- sections ---------- */
  function nav(user) {
    var lang = AN.i18n.getLang();
    var links = [['lp-why', 'lp.nav.why'], ['lp-tools', 'lp.nav.tools'], ['lp-how', 'lp.nav.how'], ['lp-trust', 'lp.nav.trust']].map(function (l) {
      return '<button type="button" class="lp-navlink" data-action="scrollTo" data-target="' + l[0] + '">' + esc(t(l[1])) + '</button>';
    }).join('');
    var seg = AN.config.LANGS.map(function (l) {
      return '<button type="button" data-action="setLang" data-lang="' + esc(l.code) + '" aria-pressed="' + (l.code === lang ? 'true' : 'false') + '" lang="' + esc(l.code) + '" title="' + esc(l.name) + '">' + esc(l.short) + '</button>';
    }).join('');
    return '<header class="lp-nav"><div class="lp-wrap lp-nav-in">' +
      '<a class="lp-brand" href="#/" aria-label="' + esc(t('common.appName')) + '"><span class="lp-mark">' + ic('leaf') + '</span><span>' + esc(t('common.appName')) + '</span></a>' +
      '<nav class="lp-links" aria-label="' + esc(t('nav.main')) + '">' + links + '</nav>' +
      '<div class="lp-nav-end"><div class="lp-seg" role="group" aria-label="' + esc(t('common.language')) + '">' + seg + '</div>' +
      (user ? '' : '<a class="lp-btn lp-btn-quiet lp-hide-sm" href="#/login">' + esc(t('lp.nav.signin')) + '</a>') +
      '<button type="button" class="lp-btn lp-btn-solid" data-action="demo" data-to="/dashboard">' + esc(user ? t('lp.nav.dashboard') : t('lp.nav.demo')) + '</button></div>' +
      '</div></header>';
  }

  function hero(user) {
    var bars = [[t('lp.scan.l1'), 74], [t('lp.scan.l2'), 16], [t('lp.scan.l3'), 6]].map(function (r, i) {
      return '<div class="lp-res lp-res-' + i + '"><span class="lp-res-l">' + esc(r[0]) + '</span><span class="lp-bar"><i style="--w:' + r[1] + '%"></i></span><span class="lp-res-p">' + r[1] + '%</span></div>';
    }).join('');
    return '<section class="lp-hero" id="lp-top"><div class="lp-rows" aria-hidden="true"></div><div class="lp-wrap lp-hero-grid">' +
      '<div class="lp-hero-copy"><h1 tabindex="-1">' + esc(t('lp.hero.title')) + '</h1>' +
      '<p class="lp-lede">' + esc(t('lp.hero.sub')) + '</p>' +
      '<div class="lp-cta"><button type="button" class="lp-btn lp-btn-solid lp-btn-lg" data-action="demo" data-to="/dashboard">' + esc(user ? t('lp.nav.dashboard') : t('lp.hero.cta1')) + '</button>' +
      (user ? '' : '<a class="lp-btn lp-btn-line lp-btn-lg" href="#/login">' + esc(t('lp.hero.cta2')) + '</a>') + '</div>' +
      '<p class="lp-note">' + ic('info') + '<span>' + esc(t('lp.hero.note')) + '</span></p></div>' +
      '<div class="lp-device" aria-hidden="true"><div class="lp-dev-card">' +
        '<div class="lp-dev-head"><span class="lp-dev-title">' + ic('scan') + esc(t('lp.scan.title')) + '</span><span class="lp-chip lp-chip-ok">' + esc(t('lp.scan.status')) + '</span></div>' +
        '<div class="lp-leafbox">' + leafSvg({ id: 'h' }) + '<i class="lp-scanline"></i><i class="lp-spot s1"></i><i class="lp-spot s2"></i><i class="lp-spot s3"></i></div>' +
        '<div class="lp-results"><div class="lp-res-title">' + esc(t('lp.scan.top')) + '</div>' + bars + '</div></div>' +
        '<div class="lp-float lp-float-a"><span class="lp-float-ic lp-ic-blue">' + ic('drop') + '</span><span><small>' + esc(t('lp.float.water')) + '</small><b>' + esc(t('lp.float.waterVal')) + '</b></span></div>' +
        '<div class="lp-float lp-float-b"><span class="lp-float-ic lp-ic-green">' + ic('sprout') + '</span><span><small>' + esc(t('lp.float.crop')) + '</small><b>' + esc(t('lp.float.cropVal')) + '</b></span></div>' +
      '</div></div></section>';
  }

  function facts() {
    var items = [['38', 'lp.fact.diseases'], ['22', 'lp.fact.crops'], ['7', 'lp.fact.forecast'], ['3', 'lp.fact.langs']];
    return '<section class="lp-facts" aria-label="AgroNex AI"><div class="lp-wrap"><ul>' + items.map(function (f) {
      return '<li><b>' + f[0] + '</b><span>' + esc(t(f[1])) + '</span></li>';
    }).join('') + '</ul></div></section>';
  }

  function problem() {
    var rows = [['scan', 'bad'], ['drop', 'blue'], ['sprout', 'green'], ['globe', 'sun']].map(function (r, i) {
      var n = i + 1, icn = r[0] === 'globe' ? 'info' : r[0] === 'scan' ? 'alert' : r[0];
      return '<li><span class="lp-pico lp-pico-' + r[1] + '">' + ic(icn) + '</span><div><h3>' + esc(t('lp.problem.' + n + '.t')) + '</h3><p>' + esc(t('lp.problem.' + n + '.d')) + '</p></div></li>';
    }).join('');
    return '<section class="lp-sec" id="lp-why"><div class="lp-wrap lp-split"><div class="lp-split-head"><h2>' + esc(t('lp.problem.title')) + '</h2><p class="lp-sub">' + esc(t('lp.problem.sub')) + '</p></div>' +
      '<ul class="lp-problems">' + rows + '</ul></div></section>';
  }

  function tools() {
    var rice = cropName('rice', 'Rice'), jute = cropName('jute', 'Jute'), cane = cropName('sugarcane', 'Sugarcane');
    function head(key, to) { return '<a class="lp-tile lp-t-' + key + '" href="#' + to + '" data-action="goto" data-to="' + to + '">'; }
    function foot(key) {
      return '<h3>' + esc(t('lp.tool.' + key + '.t')) + '</h3><p>' + esc(t('lp.tool.' + key + '.d')) + '</p><span class="lp-tile-go">' + esc(t('lp.tools.open')) + ARROW + '</span></a>';
    }
    var weather = [0, 1, 2, 3, 4].map(function (i) {
      return '<span><small>' + esc(i === 0 ? t('lp.tool.today') : dayLabel(i)) + '</small>' + ic(i === 0 ? 'cloud' : 'sun') + '<b>' + (31 + (i % 3 === 2 ? 1 : 0)) + '°</b></span>';
    }).join('');
    var rain = [2, 0, 0, 5, 14, 9, 1].map(function (h) { return '<i style="height:' + (12 + h * 5) + '%"></i>'; }).join('');
    return '<section class="lp-sec lp-sec-mist" id="lp-tools"><div class="lp-wrap"><div class="lp-head"><h2>' + esc(t('lp.tools.title')) + '</h2><p class="lp-sub">' + esc(t('lp.tools.sub')) + '</p></div>' +
      '<div class="lp-bento">' +
      head('disease', '/disease') + '<div class="lp-vis lp-vis-leaf">' + leafSvg({ id: 't' }) + '<i class="lp-box"></i><span class="lp-tag">' + esc(t('lp.scan.l1')) + ' 74%</span></div>' + foot('disease') +
      head('irrigation', '/irrigation') + '<div class="lp-vis lp-vis-irr"><div class="lp-gauge"><i></i><b></b></div><div class="lp-rain" aria-hidden="true">' + rain + '</div><div class="lp-irr-txt"><small>' + esc(t('lp.float.water')) + '</small><b>' + esc(t('lp.float.waterVal')) + '</b></div></div>' + foot('irrigation') +
      head('crop', '/croprec') + '<div class="lp-vis lp-vis-crop">' + [[rice, 100], [jute, 89], [cane, 86]].map(function (c) { return '<div><span>' + esc(c[0]) + '</span><em><i style="width:' + c[1] + '%"></i></em><b>' + c[1] + '%</b></div>'; }).join('') + '</div>' + foot('crop') +
      head('weather', '/weather') + '<div class="lp-vis lp-vis-weather">' + weather + '</div>' + foot('weather') +
      head('calendar', '/calendar') + '<div class="lp-vis lp-vis-cal"><div><i style="flex:30"></i><i style="flex:40"></i><i style="flex:45"></i><i style="flex:30"></i></div><span class="lp-now" style="left:38%">' + esc(t('lp.tool.today')) + '</span></div>' + foot('calendar') +
      head('advisor', '/advisor') + '<div class="lp-vis lp-vis-adv"><span class="lp-chip lp-chip-sun">' + esc(t('lp.tool.priority')) + '</span><div class="lp-meter"><i style="width:85%"></i></div><b>85%</b></div>' + foot('advisor') +
      '</div></div></section>';
  }

  function preview() {
    var tabs = [['dashboard', 'lp.preview.tab1'], ['disease', 'lp.preview.tab2'], ['crop', 'lp.preview.tab3']];
    return '<section class="lp-sec"><div class="lp-wrap"><div class="lp-head"><h2>' + esc(t('lp.preview.title')) + '</h2><p class="lp-sub">' + esc(t('lp.preview.sub')) + '</p></div>' +
      '<div class="lp-tabs" role="tablist">' + tabs.map(function (tb, i) {
        return '<button type="button" role="tab" class="lp-tab" id="lp-tab-' + tb[0] + '" data-action="tab" data-tab="' + tb[0] + '" aria-selected="' + (i === 0 ? 'true' : 'false') + '" aria-controls="lp-pane-' + tb[0] + '">' + esc(t(tb[1])) + '</button>';
      }).join('') + '</div>' +
      '<div class="lp-browser"><div class="lp-browser-bar"><i></i><i></i><i></i><span>agronex.ai</span></div><div class="lp-browser-body">' +
      tabs.map(function (tb, i) {
        return '<img role="tabpanel" id="lp-pane-' + tb[0] + '" aria-labelledby="lp-tab-' + tb[0] + '" src="assets/img/screens/' + tb[0] + '.jpg" alt="' + esc(t(tb[1])) + '" width="1440" height="' + (tb[0] === 'crop' ? 1010 : 860) + '"' + (i === 0 ? '' : ' hidden') + '>';
      }).join('') + '</div></div></div></section>';
  }

  function how() {
    return '<section class="lp-sec lp-sec-mist" id="lp-how"><div class="lp-wrap"><div class="lp-head"><h2>' + esc(t('lp.how.title')) + '</h2></div><ol class="lp-steps">' +
      [1, 2, 3, 4].map(function (n) {
        return '<li><span class="lp-step-n">' + n + '</span><h3>' + esc(t('lp.how.' + n + '.t')) + '</h3><p>' + esc(t('lp.how.' + n + '.d')) + '</p></li>';
      }).join('') + '</ol></div></section>';
  }

  function trust() {
    var pts = [1, 2, 3, 4, 5].map(function (n) { return '<li>' + ic('check') + '<span>' + esc(t('lp.trust.' + n)) + '</span></li>'; }).join('');
    var rows = [[t('lp.scan.l1'), 74], [t('lp.scan.l2'), 16], [t('lp.scan.l3'), 6]].map(function (r) {
      return '<div class="lp-ex-row"><span>' + esc(r[0]) + '</span><span class="lp-bar"><i style="--w:' + r[1] + '%;animation:none;width:' + r[1] + '%"></i></span><b>' + r[1] + '%</b></div>';
    }).join('');
    return '<section class="lp-sec lp-sec-dark" id="lp-trust"><div class="lp-wrap lp-split"><div><h2>' + esc(t('lp.trust.title')) + '</h2><p class="lp-sub">' + esc(t('lp.trust.sub')) + '</p><ul class="lp-checks">' + pts + '</ul></div>' +
      '<div class="lp-example"><div class="lp-ex-head">' + esc(t('lp.trust.example')) + '</div>' + rows + '<div class="lp-ex-meter"><span>' + esc(t('lp.tool.priority')) + '</span><div class="lp-meter"><i style="width:77%"></i></div><b>77%</b></div><p>' + esc(t('lp.trust.exampleNote')) + '</p></div></div></section>';
  }

  function langs() {
    var cur = AN.i18n.getLang();
    var cards = AN.config.LANGS.map(function (l) {
      var active = l.code === cur, text = AN.i18n.tIn(l.code, 'lp.lang.sample');
      return '<div class="lp-lang' + (active ? ' is-active' : '') + '"><span class="lp-lang-name" lang="' + esc(l.code) + '">' + esc(l.name) + '</span><p lang="' + esc(l.code) + '">' + esc(text) + '</p>' +
        (active ? '<span class="lp-chip lp-chip-ok">' + esc(t('lp.lang.active')) + '</span>' : '<button type="button" class="lp-btn lp-btn-line lp-btn-sm" data-action="setLang" data-lang="' + esc(l.code) + '">' + esc(t('lp.lang.use')) + '</button>') + '</div>';
    }).join('');
    return '<section class="lp-sec"><div class="lp-wrap"><div class="lp-head"><h2>' + esc(t('lp.lang.title')) + '</h2><p class="lp-sub">' + esc(t('lp.lang.sub')) + '</p></div><div class="lp-langs">' + cards + '</div></div></section>';
  }

  function run() {
    return '<section class="lp-sec lp-sec-mist"><div class="lp-wrap"><div class="lp-head"><h2>' + esc(t('lp.run.title')) + '</h2></div><div class="lp-modes">' +
      '<div class="lp-mode"><span class="lp-pico lp-pico-sun">' + ic('cloud') + '</span><h3>' + esc(t('lp.run.demo.t')) + '</h3><p>' + esc(t('lp.run.demo.d')) + '</p></div>' +
      '<div class="lp-mode"><span class="lp-pico lp-pico-green">' + ic('shield') + '</span><h3>' + esc(t('lp.run.server.t')) + '</h3><p>' + esc(t('lp.run.server.d')) + '</p></div></div>' +
      '<p class="lp-auto">' + ic('refresh') + '<span>' + esc(t('lp.run.auto')) + '</span></p></div></section>';
  }

  function cta(user) {
    return '<section class="lp-cta-band"><div class="lp-wrap lp-cta-in"><div><h2>' + esc(t('lp.cta.title')) + '</h2><p>' + esc(t('lp.cta.sub')) + '</p></div><div class="lp-cta-btns">' +
      '<button type="button" class="lp-btn lp-btn-white lp-btn-lg" data-action="demo" data-to="/dashboard">' + esc(user ? t('lp.nav.dashboard') : t('lp.cta.primary')) + '</button>' +
      (user ? '' : '<a class="lp-btn lp-btn-ghostw lp-btn-lg" href="#/register">' + esc(t('lp.cta.secondary')) + '</a>') + '</div></div></section>';
  }

  function footer(user) {
    return '<footer class="lp-foot"><div class="lp-wrap lp-foot-in"><div class="lp-foot-brand"><a class="lp-brand" href="#/"><span class="lp-mark">' + ic('leaf') + '</span><span>' + esc(t('common.appName')) + '</span></a>' +
      '<p>' + esc(t('lp.foot.about')) + '</p></div>' +
      '<div><h4>' + esc(t('lp.foot.product')) + '</h4><ul><li><button type="button" data-action="scrollTo" data-target="lp-tools">' + esc(t('lp.nav.tools')) + '</button></li><li><button type="button" data-action="scrollTo" data-target="lp-how">' + esc(t('lp.nav.how')) + '</button></li><li><button type="button" data-action="scrollTo" data-target="lp-trust">' + esc(t('lp.nav.trust')) + '</button></li></ul></div>' +
      '<div><h4>' + esc(t('lp.foot.account')) + '</h4><ul>' + (user ? '<li><a href="#/dashboard">' + esc(t('lp.nav.dashboard')) + '</a></li>' : '<li><a href="#/login">' + esc(t('lp.nav.signin')) + '</a></li><li><a href="#/register">' + esc(t('lp.foot.register')) + '</a></li>') + '</ul></div></div>' +
      '<div class="lp-wrap lp-legal"><p>' + esc(t('lp.foot.licence')) + '</p></div></footer>';
  }

  /* ---------- actions ---------- */
  function startDemo(to) {
    if (AN.store.getUser()) { AN.router.navigate(to || '/dashboard'); return; }
    if (busy) return;
    busy = true;
    AN.api.auth.login({ phone: DEMO.phone, password: DEMO.password }).then(function (env) {
      busy = false;
      if (env && env.ok) { AN.router.navigate(to || '/dashboard'); return; }
      ui.toast(t('lp.demoFail'), 'error');
      AN.router.navigate('/login');
    }, function () { busy = false; ui.toast(t('lp.demoFail'), 'error'); AN.router.navigate('/login'); });
  }

  AN.views.landing = {
    render: function (el) {
      var user = AN.store.getUser();
      el.className = 'an-view lp';
      el.innerHTML = nav(user) + '<main>' + hero(user) + facts() + problem() + tools() + preview() + how() + trust() + langs() + run() + cta(user) + '</main>' + footer(user);
      if (unbind) unbind();
      unbind = U.bindActions(el, {
        demo: function (b, e) { startDemo(b.getAttribute('data-to')); },
        goto: function (a, e) { e.preventDefault(); startDemo(a.getAttribute('data-to')); },
        scrollTo: function (b) {
          var target = el.querySelector('#' + b.getAttribute('data-target'));
          if (target) target.scrollIntoView({ behavior: g.matchMedia && g.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
        },
        tab: function (b) {
          var id = b.getAttribute('data-tab');
          Array.prototype.forEach.call(el.querySelectorAll('.lp-tab'), function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); });
          Array.prototype.forEach.call(el.querySelectorAll('.lp-browser-body img'), function (im) { im.hidden = im.id !== 'lp-pane-' + id; });
        }
      });
    },
    destroy: function () {
      if (unbind) { unbind(); unbind = null; }
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
