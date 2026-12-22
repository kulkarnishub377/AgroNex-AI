/* AgroNex AI v4 - Weather Intelligence view.
   Adds offline scenario simulation bar (Auto/Normal/Heatwave/Heavy rain/Dry spell),
   spray-window & heat-stress alerts, and theme-aware Chart.js combo chart. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui;
  function t(k, p) { return AN.i18n.t(k, p); }
  function num(n, d) { return U.formatNumber(n, { maximumFractionDigits: d == null ? 1 : d }); }

  var SCENARIOS = ['auto', 'normal', 'heatwave', 'rain', 'drought'];
  var ICONS = {
    0: 'sun', 1: 'sun', 2: 'cloud', 3: 'cloud', 45: 'cloud', 48: 'cloud',
    51: 'rain', 53: 'rain', 55: 'rain', 56: 'rain', 57: 'rain',
    61: 'rain', 63: 'rain', 65: 'rain', 66: 'rain', 67: 'rain',
    71: 'cloud', 73: 'cloud', 75: 'cloud', 77: 'cloud', 80: 'rain', 81: 'rain',
    82: 'rain', 85: 'cloud', 86: 'cloud', 95: 'rain', 96: 'rain', 99: 'rain'
  };
  function codeIcon(c) { return ICONS[c] || 'cloud'; }
  function codeLabel(c) { var k = 'weather.code.' + c; return AN.i18n.has(k) ? t(k) : t('weather.code.unknown'); }

  var state = { unbind: null, chart: null, token: 0 };

  function scenarioBarHtml(active) {
    return '<div class="an-sim-bar"><div class="flex flex-col">' +
      '<span class="an-sim-bar-title">' + ui.icon('sliders') + esc(t('v4.wx.simLabel')) + '</span>' +
      '<span class="text-xs" style="opacity:.85">' + esc(t('v4.wx.simHint')) + '</span></div>' +
      '<div class="an-chip-row">' + SCENARIOS.map(function (sc) {
        return '<button type="button" class="an-chip" data-action="scenario" data-sc="' + sc + '" aria-pressed="' + (active === sc ? 'true' : 'false') + '">' + esc(t('v4.wx.sc.' + sc)) + '</button>';
      }).join('') + '</div></div>';
  }

  function advisoryStrip(w) {
    var daily = w.daily || [], d0 = daily[0] || {}, cur = w.current || {};
    var wind = Math.max(d0.windMaxKmh || 0, cur.windKmh || 0);
    var sprayOk = (d0.rainMm || 0) < 2 && wind < 15;
    var peak = daily.slice(0, 3).reduce(function (m, d) { return Math.max(m, d.tmax || 0); }, 0);
    var h = '<div class="an-banner ' + (sprayOk ? 'an-banner-ok' : 'an-banner-sample') + '">' + ui.icon(sprayOk ? 'check' : 'alert') +
      '<span>' + esc(t(sprayOk ? 'v4.wx.sprayGood' : 'v4.wx.sprayHold')) + '</span></div>';
    if (peak >= 38) {
      h += '<div class="an-banner an-banner-error">' + ui.icon('thermometer') + '<span>' + esc(t('v4.wx.heatAlert', { tmax: num(peak, 0) })) + '</span></div>';
    }
    return h;
  }

  function currentTiles(w) {
    var c = w.current || {}, d0 = (w.daily || [])[0] || {};
    return '<div class="an-grid an-grid-4">' +
      ui.statTile({ label: c.isDay === false ? t('weather.night') : t('weather.day'), value: num(c.temp, 0) + '°C', hint: codeLabel(c.code), icon: codeIcon(c.code) }) +
      ui.statTile({ label: t('weather.humidity'), value: num(c.humidity, 0) + '%', icon: 'drop', tone: 'water' }) +
      ui.statTile({ label: t('weather.wind'), value: num(c.windKmh, 0) + ' km/h', icon: 'wind' }) +
      ui.statTile({ label: t('weather.rain'), value: num(d0.rainMm, 1) + ' ' + t('common.mm'), hint: d0.rainProbPct != null ? t('weather.rainProb') + ': ' + num(d0.rainProbPct, 0) + '%' : '', icon: 'rain', tone: 'water' }) +
      '</div>';
  }

  function dayCards(w) {
    return '<div class="an-wx-strip" role="list">' + (w.daily || []).map(function (d, i) {
      return '<div class="an-wx-day' + (i === 0 ? ' is-today' : '') + '" role="listitem">' +
        '<div class="text-xs font-bold">' + esc(i === 0 ? t('common.today') : U.formatWeekday(d.date)) + '</div>' +
        '<div style="color:var(--primary);margin:.15rem 0">' + ui.icon(codeIcon(d.code), 'an-icon-lg') + '</div>' +
        '<div class="text-xs an-muted">' + esc(codeLabel(d.code)) + '</div>' +
        '<div class="text-sm font-bold an-mono">' + esc(num(d.tmax, 0)) + '° <span class="an-muted">/ ' + esc(num(d.tmin, 0)) + '°</span></div>' +
        '<div class="text-xs an-mono" style="color:var(--water)">' + esc(num(d.rainMm, 1)) + ' ' + esc(t('common.mm')) + (d.rainProbPct != null ? ' · ' + esc(num(d.rainProbPct, 0)) + '%' : '') + '</div>' +
        '<div class="text-xs an-muted">' + esc(t('weather.et0')) + ': ' + esc(num(d.et0Mm, 1)) + '</div>' +
        '</div>';
    }).join('') + '</div>';
  }

  function buildHtml(env) {
    var w = env.data, fb = (env.meta && env.meta.source === 'fallback') || w.source === 'fallback';
    var src = ui.sourceTag({ name: fb ? t('weather.sourceFallback') : t('weather.sourceLive'), fetchedAt: w.fetchedAt });
    return ui.sampleBanner(env.meta) +
      '<div class="flex flex-wrap items-center gap-2 mb-2">' + src +
      (w.scenario ? ui.badge(t('v4.wx.sc.' + w.scenario), 'warn') : '') + '</div>' +
      advisoryStrip(w) +
      currentTiles(w) +
      '<div class="mt-3">' + ui.card({ title: t('weather.forecast'), html: dayCards(w) }) + '</div>' +
      '<div class="mt-3">' + ui.card({ title: t('wx.chartTitle'), subtitle: t('wx.chartHint'), html: '<div id="wx-chart" aria-label="' + esc(t('wx.chartTitle')) + '"></div>' }) + '</div>';
  }

  function drawChart(el, w) {
    var host = el.querySelector && el.querySelector('#wx-chart');
    if (!host || !AN.charts) return;
    var daily = w.daily || [], th = AN.charts.theme();
    var labels = daily.map(function (d) { return U.formatDate(d.date, { day: 'numeric', month: 'short' }); });
    var col = function (k) { return daily.map(function (d) { return d[k] == null ? null : d[k]; }); };
    var ch = AN.charts.bar(host, {
      labels: labels, ariaLabel: t('wx.chartTitle'),
      datasets: [
        { label: t('weather.rain') + ' (' + t('common.mm') + ')', data: col('rainMm'), color: th.dark ? '#38bdf8' : '#027bb5' },
        { label: t('weather.et0') + ' (' + t('common.mm') + ')', data: col('et0Mm'), color: th.dark ? '#a78bfa' : '#7c3aed' },
        { label: t('weather.tmax') + ' (°C)', data: col('tmax'), color: th.dark ? '#fb923c' : '#bd3813' },
        { label: t('weather.tmin') + ' (°C)', data: col('tmin'), color: th.dark ? '#fbbf24' : '#c96a08' }
      ]
    });
    state.chart = ch;
    if (!ch || !ch.data) return;
    ch.data.datasets.forEach(function (ds, i) {
      if (i === 0) { ds.yAxisID = 'y'; ds.order = 3; return; }
      ds.type = 'line'; ds.order = 1; ds.fill = false; ds.backgroundColor = ds.borderColor; ds.borderWidth = 2; ds.pointRadius = 3; ds.tension = 0.3;
      if (i === 1) { ds.yAxisID = 'y'; ds.borderDash = [5, 4]; } else ds.yAxisID = 'y1';
    });
    ch.options.scales.y.title = { display: true, text: t('common.mm'), color: th.text };
    ch.options.scales.y1 = { position: 'right', ticks: { color: th.text }, grid: { drawOnChartArea: false }, title: { display: true, text: '°C', color: th.text } };
    ch.update();
  }

  function load(el, farm, force) {
    var my = ++state.token;
    var body = el.querySelector('#wx-body');
    if (body) body.innerHTML = ui.loading();
    if (state.chart) { AN.charts.destroy(state.chart); state.chart = null; }
    var sc = AN.api.weather.getScenario ? AN.api.weather.getScenario() : 'auto';
    var bar = el.querySelector('#wx-sc-bar');
    if (bar) bar.innerHTML = scenarioBarHtml(sc);
    return Promise.resolve(AN.api.weather.get({ lat: farm.lat, lon: farm.lon, force: !!force })).then(function (env) {
      if (my !== state.token) return;
      body = el.querySelector('#wx-body'); if (!body) return;
      if (!env || !env.ok) { body.innerHTML = ui.errorBox(env && env.error, { retryAction: 'refresh' }); return; }
      if (!env.data || !env.data.daily || !env.data.daily.length) { body.innerHTML = ui.emptyState({ icon: 'cloud', title: t('weather.unavailable') }); return; }
      body.innerHTML = buildHtml(env);
      drawChart(el, env.data);
    });
  }

  AN.views.weather = {
    render: function (el) {
      var farm = AN.shell && AN.shell.activeFarm ? AN.shell.activeFarm() : null;
      var note = '';
      if (!farm) {
        var L = AN.config.DEFAULT_LOCATION;
        farm = { name: L.village + ', ' + L.district, village: L.village, district: L.district, lat: L.lat, lon: L.lon };
        note = '<div class="an-banner an-banner-info">' + ui.icon('info') + '<div>' + esc(t('wx.defaultPlace')) + ' <a href="#/farms">' + esc(t('dashboard.addFarm')) + '</a></div></div>';
      }
      var sc = AN.api.weather.getScenario ? AN.api.weather.getScenario() : 'auto';
      el.innerHTML = ui.pageHead({
        title: t('weather.title'),
        subtitle: t('weather.subtitle', { farm: farm.name }),
        actionsHtml: '<button type="button" class="an-btn an-btn-sm" data-action="refresh">' + ui.icon('refresh') + esc(t('weather.refresh')) + '</button>'
      }) + note + '<div id="wx-sc-bar">' + scenarioBarHtml(sc) + '</div><div id="wx-body"></div>';
      state.unbind = U.bindActions(el, {
        refresh: function () { load(el, farm, true); },
        scenario: function (b) {
          AN.api.weather.setScenario(b.getAttribute('data-sc'));
          load(el, farm, false);
        }
      });
      return load(el, farm, false);
    },
    destroy: function () {
      state.token++;
      if (state.unbind) { state.unbind(); state.unbind = null; }
      if (state.chart) { AN.charts.destroy(state.chart); state.chart = null; }
    },
    _buildHtml: buildHtml
  };
})(typeof window !== 'undefined' ? window : globalThis);
