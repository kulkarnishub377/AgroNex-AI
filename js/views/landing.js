/* AgroNex AI v4.1 - Properly scaled, sharp non-pill landing page with
   split diagnostic Field Workbench (live leaf sample switch, FAO-56 water tank sim, crop-fit engine). */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui;
  function t(k, p) { return AN.i18n.t(k, p); }
  function ic(n, cls) { return ui.icon(n, cls); }

  var DEMO = { phone: '9999900001', password: 'demo123' };
  var unbind = null, busy = false;
  var sim = { tab: 'leaf', leafSample: 'late', moisture: 31, rain: 4, rainfall: 190, temp: 24 };

  var LEAF_SAMPLES = {
    late: {
      labelKey: 'lp.scan.l1',
      bars: [['lp.scan.l1', 74, ''], ['lp.scan.l2', 16, 'medium'], ['lp.scan.l3', 6, 'low']],
      conf: 0.74, level: 'high', healthy: false,
      spots: [[92, 66, 9, '#7c3f1c', '#fde047'], [118, 48, 7, '#6b3416', '#fde047'], [74, 84, 6, '#7c3f1c', '#facc15']]
    },
    early: {
      labelKey: 'v4.lp.leafEarly',
      bars: [['lp.scan.l2', 66, 'medium'], ['lp.scan.l3', 21, 'low'], ['lp.scan.l1', 9, 'low']],
      conf: 0.66, level: 'medium', healthy: false,
      spots: [[84, 62, 8, '#854d0e', '#fef08a'], [108, 76, 6, '#713f12', '#fef08a']]
    },
    healthy: {
      labelKey: 'v4.lp.leafHealthy',
      bars: [['v4.lp.leafHealthy', 88, ''], ['lp.scan.l2', 7, 'low'], ['lp.scan.l3', 3, 'low']],
      conf: 0.88, level: 'high', healthy: true,
      spots: []
    }
  };

  function leafSvg(sample) {
    var grad = sample.healthy ? '#5ad17a' : '#7ac968';
    var spots = sample.spots.map(function (s) {
      return '<circle cx="' + s[0] + '" cy="' + s[1] + '" r="' + s[2] + '" fill="' + s[3] + '" stroke="' + s[4] + '" stroke-width="1.8"/>';
    }).join('');
    return '<svg viewBox="0 0 180 140" role="presentation" focusable="false">' +
      '<defs><linearGradient id="lp4Lf" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#196935"/><stop offset="1" stop-color="' + grad + '"/></linearGradient></defs>' +
      '<path d="M20 122 C 26 52 84 14 162 12 C 154 84 102 128 20 122 Z" fill="url(#lp4Lf)"/>' +
      '<g stroke="rgba(255,255,255,0.48)" fill="none" stroke-linecap="round">' +
        '<path d="M20 122 C 68 82 114 44 162 12" stroke-width="2.6" stroke="rgba(255,255,255,0.72)"/>' +
        '<path d="M56 96 q20 2 34 -12 M78 78 q20 0 32 -14 M102 60 q16 -2 28 -14 M58 96 q-10 -16 -6 -30 M82 76 q-10 -16 -6 -30" stroke-width="1.5"/>' +
      '</g>' + spots + '</svg>';
  }

  function simLeafHtml() {
    var s = LEAF_SAMPLES[sim.leafSample] || LEAF_SAMPLES.late;
    var rows = s.bars.map(function (r) {
      return '<div class="lp4-sim-bar-row"><span>' + esc(t(r[0])) + '</span><div class="an-meter-track"><div class="an-meter-fill ' + r[2] + '" style="width:' + r[1] + '%"></div></div><b>' + r[1] + '%</b></div>';
    }).join('');
    var btns = ['late', 'early', 'healthy'].map(function (k) {
      return '<button type="button" class="an-chip" data-action="simLeaf" data-sample="' + k + '" aria-pressed="' + (sim.leafSample === k ? 'true' : 'false') + '">' + esc(t(LEAF_SAMPLES[k].labelKey)) + '</button>';
    }).join('');
    return '<div class="lp4-diag-grid">' +
        '<div class="lp4-reticle">' + leafSvg(s) + '<i class="lp4-corner tl"></i><i class="lp4-corner tr"></i><i class="lp4-corner bl"></i><i class="lp4-corner br"></i><i class="lp4-scan-bar"></i></div>' +
        '<div class="flex flex-col gap-2">' +
          '<div class="flex items-center justify-between gap-2"><strong class="text-sm">' + esc(t(s.labelKey)) + '</strong>' + ui.badge(s.healthy ? t('disease.healthy') : t('common.level.' + s.level), s.healthy ? 'ok' : s.level === 'high' ? 'warn' : 'info') + '</div>' +
          '<div class="flex flex-col gap-1">' + rows + '</div>' +
          '<div class="an-card an-card-tight an-card-flat text-xs an-muted">' + esc(t('v4.lp.leafNote')) + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="flex flex-wrap items-center justify-between gap-2 pt-3" style="border-top:1px solid var(--border)">' +
        '<div class="an-chip-row">' + btns + '</div>' +
        '<button type="button" class="an-btn an-btn-sm an-btn-soft" data-action="demo" data-to="/disease">' + esc(t('v4.lp.openFull')) + ic('arrow') + '</button>' +
      '</div>';
  }

  function simWaterHtml() {
    var inner = '', availPct = 50, rawLine = 40;
    try {
      var days = [];
      for (var i = 0; i < 7; i++) {
        days.push({ date: U.addDays(U.isoDate(), i), tmax: 31, tmin: 20, rainMm: i === 1 ? sim.rain : (i === 2 ? Math.round(sim.rain * 0.5) : 0), rainProbPct: sim.rain > 0 ? 75 : 5, et0Mm: 4.8, windMaxKmh: 11, code: sim.rain > 5 ? 61 : 1 });
      }
      var res = AN.engine.irrigation.recommend({
        cropKey: 'tomato', sowingDate: U.addDays(U.isoDate(), -40), soilType: 'black', areaAcres: 1,
        method: 'drip', soilMoisturePct: sim.moisture, weather: { daily: days, source: 'fallback' }
      });
      var td = res.today, taw = Math.max(td.tawMm || 1, 1);
      availPct = Math.max(0, Math.min(100, Math.round(((taw - td.depletionMm) / taw) * 100)));
      rawLine = Math.max(8, Math.min(92, Math.round(((taw - td.rawMm) / taw) * 100)));
      var tone = td.decision === 'irrigate' ? 'warn' : td.decision === 'delay_for_rain' ? 'info' : 'ok';
      inner = '<div class="flex flex-wrap items-center justify-between gap-2">' + ui.badge(t('irrigation.decision.' + td.decision), tone) +
        '<strong class="an-mono text-lg">' + esc(U.formatNumber(td.depthMm, { maximumFractionDigits: 1 })) + ' ' + esc(t('common.mm')) + '</strong></div>' +
        '<div class="text-xs an-muted">ETc: <strong class="an-mono">' + esc(td.etcMmDay) + ' mm/d</strong> · ' + esc(t('irrigation.depletion')) + ': <strong class="an-mono">' + esc(td.depletionMm) + ' / ' + esc(td.rawMm) + ' mm</strong></div>' +
        '<div class="an-muted text-xs">' + esc(t('irrigation.simulatedNote')) + '</div>';
    } catch (e) { inner = '<p class="an-muted text-xs">' + esc(t('common.notAvailable')) + '</p>'; }

    return '<div class="lp4-sim-water-grid">' +
        '<div class="an-tank"><div class="an-tank-water" style="height:' + availPct + '%"></div><div class="an-tank-raw" style="bottom:' + rawLine + '%"><span>RAW</span></div></div>' +
        '<div class="flex flex-col gap-2">' +
          '<div><label class="an-label flex justify-between" for="lp4-m"><span>' + esc(t('v4.lp.simMoisture')) + '</span><span class="an-mono">' + sim.moisture + '%</span></label>' +
          '<input id="lp4-m" type="range" class="an-range" min="18" max="42" step="1" value="' + sim.moisture + '" data-action="simMoisture" data-on="input"></div>' +
          '<div><label class="an-label flex justify-between" for="lp4-r"><span>' + esc(t('v4.lp.simRain')) + '</span><span class="an-mono">' + sim.rain + ' mm</span></label>' +
          '<input id="lp4-r" type="range" class="an-range" min="0" max="35" step="1" value="' + sim.rain + '" data-action="simRain" data-on="input"></div>' +
          '<div class="an-card an-card-tight an-card-flat">' + inner + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="flex justify-end pt-3" style="border-top:1px solid var(--border)">' +
        '<button type="button" class="an-btn an-btn-sm an-btn-soft" data-action="demo" data-to="/irrigation">' + esc(t('v4.lp.openFull')) + ic('arrow') + '</button>' +
      '</div>';
  }

  function simCropHtml() {
    var rows = '';
    try {
      var res = AN.engine.croprec.recommend({ N: 85, P: 45, K: 42, ph: 6.5, temperature: sim.temp, humidity: 74, rainfall: sim.rainfall });
      rows = (res.ranked || []).slice(0, 4).map(function (c, i) {
        var name = AN.tName((AN.data.cropsCatalog[c.cropKey] || {}).name) || c.cropKey;
        var pct = Math.round((c.score || 0) * 100);
        return '<div class="lp4-sim-bar-row"><span>' + (i + 1) + '. ' + esc(name) + '</span><div class="an-meter-track"><div class="an-meter-fill ' + (pct >= 75 ? '' : pct >= 50 ? 'medium' : 'low') + '" style="width:' + pct + '%"></div></div><b>' + pct + '%</b></div>';
      }).join('');
    } catch (e) { rows = ''; }
    return '<div class="an-grid an-grid-2">' +
        '<div><label class="an-label flex justify-between" for="lp4-rf"><span>' + esc(t('v4.lp.simCrop')) + '</span><span class="an-mono">' + sim.rainfall + ' mm</span></label>' +
        '<input id="lp4-rf" type="range" class="an-range" min="25" max="280" step="5" value="' + sim.rainfall + '" data-action="simRainfall" data-on="input"></div>' +
        '<div><label class="an-label flex justify-between" for="lp4-tp"><span>' + esc(t('v4.lp.simTemp')) + '</span><span class="an-mono">' + sim.temp + '°C</span></label>' +
        '<input id="lp4-tp" type="range" class="an-range" min="12" max="38" step="1" value="' + sim.temp + '" data-action="simTemp" data-on="input"></div>' +
      '</div>' +
      '<div class="an-card an-card-tight an-card-flat flex flex-col gap-2">' + rows + '</div>' +
      '<div class="flex justify-end pt-3" style="border-top:1px solid var(--border)">' +
        '<button type="button" class="an-btn an-btn-sm an-btn-soft" data-action="demo" data-to="/croprec">' + esc(t('v4.lp.openFull')) + ic('arrow') + '</button>' +
      '</div>';
  }

  function simPaneHtml() {
    return sim.tab === 'water' ? simWaterHtml() : sim.tab === 'crop' ? simCropHtml() : simLeafHtml();
  }

  function header(user) {
    var lang = AN.i18n.getLang(), dark = document.documentElement.classList.contains('dark');
    var links = [
      ['lp4-modes', 'v4.lp.navModes'],
      ['lp4-tools', 'lp.nav.tools'],
      ['lp4-trust', 'lp.nav.trust'],
      ['lp4-how', 'lp.nav.how']
    ].map(function (l) {
      return '<button type="button" class="lp4-navlink" data-action="scrollTo" data-target="' + l[0] + '">' + esc(t(l[1])) + '</button>';
    }).join('');
    var seg = AN.config.LANGS.map(function (l) {
      return '<button type="button" data-action="setLang" data-lang="' + esc(l.code) + '" aria-pressed="' + (l.code === lang ? 'true' : 'false') + '" lang="' + esc(l.code) + '">' + esc(l.short) + '</button>';
    }).join('');
    return '<header class="lp4-nav"><div class="lp4-wrap lp4-nav-in">' +
      '<a class="an-brand" href="#/"><span class="an-brand-mark">' + ic('leaf') + '</span><span class="lp4-brand-label">' + esc(t('common.appName')) + '</span></a>' +
      '<nav class="lp4-links" aria-label="' + esc(t('nav.main')) + '">' + links + '</nav>' +
      '<div class="lp4-nav-end"><div class="an-seg" role="group" aria-label="' + esc(t('common.language')) + '">' + seg + '</div>' +
      '<button type="button" class="an-icon-btn" data-action="toggleTheme" aria-label="' + esc(t('common.toggleTheme')) + '">' + ic(dark ? 'sun' : 'moon') + '</button>' +
      (user ? '' : '<a class="an-btn an-btn-sm hide-sm" href="#/login">' + esc(t('lp.nav.signin')) + '</a>') +
      '<button type="button" class="an-btn an-btn-sm an-btn-primary" data-action="demo" data-to="/dashboard">' + esc(user ? t('lp.nav.dashboard') : t('lp.nav.demo')) + '</button></div>' +
      '</div></header>';
  }

  function hero(user) {
    var tabs = [['leaf', 'v4.lp.tabLeaf', 'scan'], ['water', 'v4.lp.tabWater', 'drop'], ['crop', 'v4.lp.tabCrop', 'sprout']];
    return '<section class="lp4-hero"><div class="lp4-wrap lp4-hero-grid">' +
      '<div><div class="lp4-kicker">' + ic('spark') + '<span>' + esc(t('v4.lp.kicker')) + '</span></div>' +
      '<h1 tabindex="-1">' + esc(t('lp.hero.title')) + '</h1>' +
      '<p class="lp4-lede">' + esc(t('lp.hero.sub')) + '</p>' +
      '<div class="lp4-cta-row">' +
        '<button type="button" class="an-btn an-btn-primary an-btn-lg" data-action="demo" data-to="/dashboard">' + esc(user ? t('lp.nav.dashboard') : t('lp.hero.cta1')) + ic('arrow') + '</button>' +
        (user ? '<a class="an-btn an-btn-lg" href="#/irrigation">' + ic('drop') + esc(t('v4.lp.tabWater')) + '</a>'
              : '<a class="an-btn an-btn-lg" href="#/login">' + esc(t('lp.hero.cta2')) + '</a>') +
      '</div>' +
      '<div class="lp4-trust-strip">' +
        '<span>' + ic('check') + esc(t('lp.hero.note')) + '</span>' +
        '<span>' + ic('shield') + esc(t('common.confidenceCapped')) + '</span>' +
      '</div></div>' +
      '<div class="lp4-sim-card">' +
        '<div class="lp4-sim-top">' +
          '<span class="text-xs font-bold flex items-center"><span class="lp4-win-dots" aria-hidden="true"><i></i><i></i><i></i></span>' + esc(t('v4.lp.simTitle')) + '</span>' +
          ui.badge(t('v4.lp.simLabel'), 'warn') +
        '</div>' +
        '<div class="lp4-sim-tabs" role="tablist">' + tabs.map(function (tb) {
          return '<button type="button" role="tab" class="lp4-sim-tab" data-action="simTab" data-tab="' + tb[0] + '" aria-selected="' + (sim.tab === tb[0] ? 'true' : 'false') + '">' + ic(tb[2]) + '<span>' + esc(t(tb[1])) + '</span></button>';
        }).join('') + '</div>' +
        '<div class="lp4-sim-pane" id="lp4-sim-pane">' + simPaneHtml() + '</div>' +
      '</div></div></section>';
  }

  function ribbon() {
    var items = [['38', 'v4.lp.stat1'], ['27', 'v4.lp.stat2'], ['7-day', 'v4.lp.stat3'], ['3', 'v4.lp.stat4']];
    return '<section class="lp4-ribbon"><div class="lp4-wrap lp4-ribbon-grid">' + items.map(function (f) {
      return '<div class="lp4-ribbon-item"><strong>' + f[0] + '</strong><span>' + esc(t(f[1])) + '</span></div>';
    }).join('') + '</div></section>';
  }

  function modes() {
    return '<section class="lp4-sec" id="lp4-modes"><div class="lp4-wrap">' +
      '<div class="lp4-head"><div><h2>' + esc(t('lp.run.title')) + '</h2><p>' + esc(t('lp.run.auto')) + '</p></div></div>' +
      '<div class="lp4-modes">' +
      '<div class="lp4-mode-card is-demo"><div class="flex items-center justify-between gap-2"><h3>' + esc(t('lp.run.demo.t')) + '</h3>' + ui.badge(t('v4.lp.badgeDemo'), 'warn') + '</div>' +
        '<p class="an-muted text-sm">' + esc(t('lp.run.demo.d')) + '</p>' +
        '<ul class="lp4-mode-list"><li>' + ic('check') + esc(t('v4.lp.demoF1')) + '</li><li>' + ic('check') + esc(t('v4.lp.demoF2')) + '</li><li>' + ic('check') + esc(t('v4.lp.demoF3')) + '</li></ul></div>' +
      '<div class="lp4-mode-card is-server"><div class="flex items-center justify-between gap-2"><h3>' + esc(t('lp.run.server.t')) + '</h3>' + ui.badge(t('v4.lp.badgeServer'), 'ok') + '</div>' +
        '<p class="an-muted text-sm">' + esc(t('lp.run.server.d')) + '</p>' +
        '<ul class="lp4-mode-list"><li>' + ic('check') + esc(t('v4.lp.srvF1')) + '</li><li>' + ic('check') + esc(t('v4.lp.srvF2')) + '</li><li>' + ic('check') + esc(t('v4.lp.srvF3')) + '</li></ul></div>' +
      '</div></div></section>';
  }

  function toolVis(key) {
    if (key === 'disease') return '<div class="lp4-tool-vis"><div class="flex justify-between text-xs font-semibold"><span>' + esc(t('lp.scan.l1')) + '</span><span class="an-mono">74%</span></div><div class="an-meter-track"><div class="an-meter-fill" style="width:74%"></div></div></div>';
    if (key === 'irrigation') return '<div class="lp4-tool-vis"><div class="lp4-mini-bars"><i style="height:40%"></i><i style="height:68%"></i><i style="height:95%"></i><i style="height:55%"></i><i style="height:30%"></i><i style="height:22%"></i><i style="height:45%"></i></div></div>';
    if (key === 'crop') return '<div class="lp4-tool-vis"><div class="flex justify-between text-xs font-semibold"><span>N · P · K · pH</span>' + ui.badge('Top 5', 'ok') + '</div><div class="an-meter-track"><div class="an-meter-fill" style="width:88%"></div></div></div>';
    if (key === 'weather') return '<div class="lp4-tool-vis"><div class="flex justify-between text-xs font-semibold an-mono"><span>31°C</span><span>58% RH</span><span>ET₀ 4.8</span></div><div class="an-meter-track"><div class="an-meter-fill medium" style="width:62%"></div></div></div>';
    if (key === 'calendar') return '<div class="lp4-tool-vis"><div class="lp4-mini-stages"><i style="flex:22;background:var(--stage-ini)"></i><i style="flex:28;background:var(--stage-dev)"></i><i style="flex:32;background:var(--stage-mid)"></i><i style="flex:18;background:var(--stage-late)"></i></div></div>';
    return '<div class="lp4-tool-vis"><div class="flex justify-between text-xs font-semibold">' + ui.badge(t('lp.tool.priority'), 'bad') + '<span class="an-mono">85%</span></div><div class="an-meter-track"><div class="an-meter-fill" style="width:85%"></div></div></div>';
  }

  function tools() {
    var list = [
      ['disease', '/disease', 'scan', 'green'],
      ['irrigation', '/irrigation', 'drop', 'water'],
      ['crop', '/croprec', 'sprout', 'green'],
      ['weather', '/weather', 'cloud', 'amber'],
      ['calendar', '/calendar', 'calendar', 'ink'],
      ['advisor', '/advisor', 'bulb', 'amber']
    ];
    var extras = [
      ['/chat', 'chat', 'nav.chat'], ['/health', 'heart', 'nav.health'],
      ['/notifications', 'bell', 'nav.notifications'], ['/knowledge', 'book', 'nav.knowledge']
    ];
    return '<section class="lp4-sec lp4-sec-alt" id="lp4-tools"><div class="lp4-wrap">' +
      '<div class="lp4-head"><div><h2>' + esc(t('lp.tools.title')) + '</h2><p>' + esc(t('lp.tools.sub')) + '</p></div></div>' +
      '<div class="lp4-tools-grid">' + list.map(function (it) {
        return '<a class="lp4-tool" href="#' + it[1] + '" data-action="goto" data-to="' + it[1] + '">' +
          '<div class="flex items-center justify-between gap-2"><span class="an-qa-ico an-qa-' + it[3] + '">' + ic(it[2]) + '</span><h3>' + esc(t('lp.tool.' + it[0] + '.t')) + '</h3><span style="margin-left:auto"></span></div>' +
          toolVis(it[0]) +
          '<p>' + esc(t('lp.tool.' + it[0] + '.d')) + '</p>' +
          '<span class="lp4-tool-go">' + esc(t('lp.tools.open')) + ic('arrow') + '</span></a>';
      }).join('') + '</div>' +
      '<div class="mt-4"><div class="text-xs font-bold an-muted" style="text-transform:uppercase;letter-spacing:.05em">' + esc(t('v4.lp.extraToolsTitle')) + '</div>' +
      '<div class="lp4-extras-grid">' + extras.map(function (ex) {
        return '<a class="lp4-extra" href="#' + ex[0] + '" data-action="goto" data-to="' + ex[0] + '">' + ic(ex[1]) + '<span>' + esc(t(ex[2])) + '</span></a>';
      }).join('') + '</div></div></div></section>';
  }

  function trust() {
    var pts = [1, 2, 3, 4, 5].map(function (n) { return '<li>' + ic('check') + '<span>' + esc(t('lp.trust.' + n)) + '</span></li>'; }).join('');
    var rows = [[t('lp.scan.l1'), 74, ''], [t('lp.scan.l2'), 16, 'medium'], [t('lp.scan.l3'), 6, 'low']].map(function (r) {
      return '<div class="lp4-sim-bar-row"><span>' + esc(r[0]) + '</span><div class="an-meter-track"><div class="an-meter-fill ' + r[2] + '" style="width:' + r[1] + '%"></div></div><b>' + r[1] + '%</b></div>';
    }).join('');
    return '<section class="lp4-sec lp4-honesty" id="lp4-trust"><div class="lp4-wrap lp4-honesty-grid">' +
      '<div><h2>' + esc(t('lp.trust.title')) + '</h2><p class="mt-2">' + esc(t('lp.trust.sub')) + '</p><ul class="lp4-checklist">' + pts + '</ul></div>' +
      '<div class="lp4-example-card">' +
        '<div class="flex items-center justify-between mb-3"><strong>' + esc(t('lp.trust.example')) + '</strong>' + ui.badge(t('common.sample'), 'warn') + '</div>' +
        '<div class="flex flex-col gap-2">' + rows + '</div>' +
        '<div class="lp4-ex-divider"></div>' +
        ui.confidenceMeter(0.77, 'high') +
        '<p class="an-muted text-xs mt-2">' + esc(t('lp.trust.exampleNote')) + '</p>' +
      '</div></div></section>';
  }

  function how() {
    return '<section class="lp4-sec" id="lp4-how"><div class="lp4-wrap">' +
      '<div class="lp4-head"><div><h2>' + esc(t('lp.how.title')) + '</h2></div></div>' +
      '<ol class="lp4-steps">' + [1, 2, 3, 4].map(function (n) {
        return '<li class="lp4-step"><span class="lp4-step-num">' + n + '</span><h3>' + esc(t('lp.how.' + n + '.t')) + '</h3><p class="an-muted text-sm">' + esc(t('lp.how.' + n + '.d')) + '</p></li>';
      }).join('') + '</ol></div></section>';
  }

  function langs() {
    var cur = AN.i18n.getLang();
    return '<section class="lp4-sec lp4-sec-alt"><div class="lp4-wrap">' +
      '<div class="lp4-head"><div><h2>' + esc(t('lp.lang.title')) + '</h2><p>' + esc(t('lp.lang.sub')) + '</p></div></div>' +
      '<div class="lp4-langs">' + AN.config.LANGS.map(function (l) {
        var active = l.code === cur;
        return '<div class="lp4-lang-card' + (active ? ' is-active' : '') + '">' +
          '<div><span class="text-xs font-bold an-muted" lang="' + esc(l.code) + '">' + esc(l.name) + '</span>' +
          '<p class="lp4-lang-quote mt-1" lang="' + esc(l.code) + '">' + esc(AN.i18n.tIn(l.code, 'lp.lang.sample')) + '</p></div>' +
          '<div>' + (active ? ui.badge(t('lp.lang.active'), 'ok') : '<button type="button" class="an-btn an-btn-sm" data-action="setLang" data-lang="' + esc(l.code) + '">' + esc(t('lp.lang.use')) + '</button>') + '</div></div>';
      }).join('') + '</div></div></section>';
  }

  function cta(user) {
    return '<section class="lp4-cta"><div class="lp4-wrap flex flex-wrap items-center justify-between gap-3">' +
      '<div><h2>' + esc(t('lp.cta.title')) + '</h2><p>' + esc(t('lp.cta.sub')) + '</p></div>' +
      '<div class="flex flex-wrap gap-2"><button type="button" class="an-btn an-btn-lg" style="background:#fff;color:#08613b;border-color:#fff" data-action="demo" data-to="/dashboard">' + esc(user ? t('lp.nav.dashboard') : t('lp.cta.primary')) + '</button>' +
      (user ? '' : '<a class="an-btn an-btn-lg" style="background:transparent;color:#fff;border-color:rgba(255,255,255,0.68)" href="#/register">' + esc(t('lp.cta.secondary')) + '</a>') + '</div></div></section>';
  }

  function footer(user) {
    return '<footer class="lp4-foot"><div class="lp4-wrap"><div class="lp4-foot-grid">' +
      '<div><a class="an-brand" href="#/"><span class="an-brand-mark">' + ic('leaf') + '</span><span>' + esc(t('common.appName')) + '</span></a><p class="an-muted text-sm mt-2">' + esc(t('lp.foot.about')) + '</p></div>' +
      '<div><h4>' + esc(t('lp.foot.product')) + '</h4><ul><li><button type="button" data-action="scrollTo" data-target="lp4-tools">' + esc(t('lp.nav.tools')) + '</button></li><li><button type="button" data-action="scrollTo" data-target="lp4-how">' + esc(t('lp.nav.how')) + '</button></li><li><button type="button" data-action="scrollTo" data-target="lp4-trust">' + esc(t('lp.nav.trust')) + '</button></li></ul></div>' +
      '<div><h4>' + esc(t('lp.foot.account')) + '</h4><ul>' + (user ? '<li><a href="#/dashboard">' + esc(t('lp.nav.dashboard')) + '</a></li>' : '<li><a href="#/login">' + esc(t('lp.nav.signin')) + '</a></li><li><a href="#/register">' + esc(t('lp.foot.register')) + '</a></li>') + '</ul></div></div>' +
      '<div class="lp4-foot-bar">' + esc(t('lp.foot.licence')) + '</div></div></footer>';
  }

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
      el.className = 'an-view lp4';
      el.innerHTML = header(user) + '<main>' + hero(user) + ribbon() + modes() + tools() + trust() + how() + langs() + cta(user) + '</main>' + footer(user);
      if (unbind) unbind();
      function updatePane() {
        var pane = el.querySelector('#lp4-sim-pane');
        if (pane) pane.innerHTML = simPaneHtml();
        Array.prototype.forEach.call(el.querySelectorAll('.lp4-sim-tab'), function (b) {
          b.setAttribute('aria-selected', b.getAttribute('data-tab') === sim.tab ? 'true' : 'false');
        });
      }
      unbind = U.bindActions(el, {
        demo: function (b) { startDemo(b.getAttribute('data-to')); },
        goto: function (a, e) { e.preventDefault(); startDemo(a.getAttribute('data-to')); },
        scrollTo: function (b) {
          var target = el.querySelector('#' + b.getAttribute('data-target'));
          if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        },
        simTab: function (b) { sim.tab = b.getAttribute('data-tab'); updatePane(); },
        simLeaf: function (b) { sim.leafSample = b.getAttribute('data-sample'); updatePane(); },
        simMoisture: function (inp) { sim.moisture = Number(inp.value); updatePane(); },
        simRain: function (inp) { sim.rain = Number(inp.value); updatePane(); },
        simRainfall: function (inp) { sim.rainfall = Number(inp.value); updatePane(); },
        simTemp: function (inp) { sim.temp = Number(inp.value); updatePane(); }
      });
    },
    destroy: function () { if (unbind) { unbind(); unbind = null; } }
  };
})(typeof window !== 'undefined' ? window : globalThis);
