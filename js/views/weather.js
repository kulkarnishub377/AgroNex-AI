/* AgroNex AI - Weather view: current conditions, 7-day cards, combo chart (temperature lines + rain bars + ET0).
   Data: AgroNex.api.weather.get({lat,lon}) -> Envelope<Weather>. Active farm lat/lon from AgroNex.shell.activeFarm(). */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui;
  function t(k, p) { return AN.i18n.t(k, p); }
  function num(n, d) { return U.formatNumber(n, { maximumFractionDigits: d == null ? 1 : d }); }

  var ICONS = {
    0: '☀️', 1: '🌤️', 2: '⛅', 3: '☁️', 45: '🌫️', 48: '🌫️',
    51: '🌦️', 53: '🌦️', 55: '🌦️', 56: '🌧️', 57: '🌧️',
    61: '🌧️', 63: '🌧️', 65: '🌧️', 66: '🌧️', 67: '🌧️',
    71: '❄️', 73: '❄️', 75: '❄️', 77: '❄️', 80: '🌦️', 81: '🌧️',
    82: '⛈️', 85: '❄️', 86: '❄️', 95: '⛈️', 96: '⛈️', 99: '⛈️'
  };
  function codeIcon(c) { return ICONS[c] || '🌡️'; }
  function codeLabel(c) {
    var k = 'weather.code.' + c;
    return AN.i18n.has(k) ? t(k) : t('weather.code.unknown');
  }

  var state = { unbind: null, chart: null, el: null, farm: null, token: 0 };

  function isFallback(env) {
    return !!(env && ((env.meta && env.meta.source === 'fallback') || (env.data && env.data.source === 'fallback')));
  }

  function currentTiles(w) {
    var c = w.current || {}, d0 = (w.daily || [])[0] || {};
    return '<div class="an-grid an-grid-4">' +
      '<div class="an-stat"><div class="an-stat-label"><span aria-hidden="true">' + codeIcon(c.code) + '</span><span>' + esc(c.isDay === false ? t('weather.night') : t('weather.day')) + '</span></div>' +
      '<div class="an-stat-value">' + esc(num(c.temp, 0)) + '°C</div><div class="an-stat-hint">' + esc(codeLabel(c.code)) + '</div></div>' +
      ui.statTile({ label: t('weather.humidity'), value: num(c.humidity, 0) + '%', icon: 'drop' }) +
      ui.statTile({ label: t('weather.wind'), value: num(c.windKmh, 0) + ' km/h', icon: 'cloud' }) +
      ui.statTile({ label: t('weather.rain') + ' (' + t('common.today') + ')', value: num(d0.rainMm, 1) + ' ' + t('common.mm'), hint: d0.rainProbPct != null ? t('weather.rainProb') + ': ' + num(d0.rainProbPct, 0) + '%' : '', icon: 'cloud' }) +
      '</div>';
  }

  function dayCards(w) {
    return '<div class="an-grid an-grid-4" role="list">' + (w.daily || []).map(function (d, i) {
      return '<div class="an-card" role="listitem" style="padding:.8rem">' +
        '<div class="an-stat-label"><strong>' + esc(i === 0 ? t('common.today') : U.formatWeekday(d.date)) + '</strong></div>' +
        '<div style="font-size:1.8rem" aria-hidden="true">' + codeIcon(d.code) + '</div>' +
        '<div class="text-sm">' + esc(codeLabel(d.code)) + '</div>' +
        '<div class="mt-1"><span title="' + esc(t('weather.tmax')) + '"><strong>' + esc(num(d.tmax, 0)) + '°</strong></span> / <span class="an-muted" title="' + esc(t('weather.tmin')) + '">' + esc(num(d.tmin, 0)) + '°C</span></div>' +
        '<div class="an-muted text-sm">' + esc(t('weather.rain')) + ': ' + esc(num(d.rainMm, 1)) + ' ' + esc(t('common.mm')) + (d.rainProbPct != null ? ' (' + esc(num(d.rainProbPct, 0)) + '%)' : '') + '</div>' +
        '<div class="an-muted text-sm">' + esc(t('weather.et0')) + ': ' + esc(num(d.et0Mm, 1)) + ' ' + esc(t('common.mm')) + '</div>' +
        '<div class="an-muted text-sm">' + esc(t('weather.wind')) + ': ' + esc(num(d.windMaxKmh, 0)) + ' km/h</div></div>';
    }).join('') + '</div>';
  }

  /** Pure HTML builder (also used by tests). */
  function buildHtml(env, farm) {
    var w = env.data, fb = isFallback(env);
    var src = ui.sourceTag({ name: fb ? t('weather.sourceFallback') : t('weather.sourceLive'), fetchedAt: w.fetchedAt });
    return ui.sampleBanner(env.meta) +
      '<div class="mb-3">' + src + '</div>' +
      ui.card({ title: t('weather.current'), html: currentTiles(w) }) +
      '<div class="mt-4"></div>' +
      ui.card({ title: t('weather.forecast'), html: dayCards(w) }) +
      '<div class="mt-4"></div>' +
      ui.card({ title: t('wx.chartTitle'), subtitle: t('wx.chartHint'), html: '<div id="wx-chart" aria-label="' + esc(t('wx.chartTitle')) + '"></div>' });
  }

  function place(farm) { return farm ? [farm.village, farm.district].filter(Boolean).join(', ') : ''; }

  function shellHtml(farm, body, loading) {
    return '<div class="flex flex-wrap items-center justify-between gap-2 mb-3"><div><h1 class="text-2xl font-bold">' + esc(t('weather.title')) + '</h1>' +
      '<p class="an-muted">' + esc(t('weather.subtitle', { farm: farm ? farm.name : '' })) + (place(farm) && place(farm) !== (farm && farm.name) ? ' · ' + esc(place(farm)) : '') + '</p></div>' +
      '<button type="button" class="an-btn an-btn-sm" data-action="refresh">' + ui.icon('refresh') + esc(t('weather.refresh')) + '</button></div>' +
      '<div id="wx-body">' + (loading ? ui.loading() : body) + '</div>';
  }

  function drawChart(el, w) {
    var host = el.querySelector && el.querySelector('#wx-chart');
    if (!host || !AN.charts) return;
    var daily = w.daily || [];
    var labels = daily.map(function (d) { return U.formatDate(d.date, { day: 'numeric', month: 'short' }); });
    var col = function (k) { return daily.map(function (d) { return d[k] == null ? null : d[k]; }); };
    var ch = AN.charts.bar(host, {
      labels: labels, ariaLabel: t('wx.chartTitle'),
      datasets: [
        { label: t('weather.rain') + ' (' + t('common.mm') + ')', data: col('rainMm'), color: '#60a5fa' },
        { label: t('weather.et0') + ' (' + t('common.mm') + ')', data: col('et0Mm'), color: '#a78bfa' },
        { label: t('weather.tmax') + ' (°C)', data: col('tmax'), color: '#f87171' },
        { label: t('weather.tmin') + ' (°C)', data: col('tmin'), color: '#F59E0B' }
      ]
    });
    state.chart = ch;
    if (!ch || !ch.data) return; // Chart.js missing -> table fallback already rendered
    ch.data.datasets.forEach(function (ds, i) {
      if (i === 0) { ds.yAxisID = 'y'; ds.order = 3; return; }
      ds.type = 'line'; ds.order = 1; ds.fill = false; ds.backgroundColor = ds.borderColor; ds.borderWidth = 2; ds.pointRadius = 3; ds.tension = .3;
      if (i === 1) { ds.yAxisID = 'y'; ds.borderDash = [5, 4]; } else ds.yAxisID = 'y1';
    });
    var dark = document.documentElement.classList.contains('dark');
    var tc = dark ? '#cfe9df' : '#26443b';
    ch.options.scales.y.title = { display: true, text: t('common.mm'), color: tc };
    ch.options.scales.y1 = { position: 'right', ticks: { color: tc }, grid: { drawOnChartArea: false }, title: { display: true, text: '°C', color: tc } };
    ch.update();
  }

  function load(el, farm) {
    var my = ++state.token;
    var body = el.querySelector('#wx-body');
    if (body) body.innerHTML = ui.loading();
    if (state.chart) { AN.charts.destroy(state.chart); state.chart = null; }
    return Promise.resolve(AN.api.weather.get({ lat: farm.lat, lon: farm.lon })).then(function (env) {
      if (my !== state.token) return;
      body = el.querySelector('#wx-body');
      if (!body) return;
      if (!env || !env.ok) {
        body.innerHTML = ui.errorBox(env && env.error, { retryAction: env && env.error && env.error.code === 'NETWORK' ? 'refresh' : null });
        return;
      }
      if (!env.data || !env.data.daily || !env.data.daily.length) {
        body.innerHTML = ui.emptyState({ icon: 'cloud', title: t('weather.unavailable') });
        return;
      }
      body.innerHTML = buildHtml(env, farm);
      drawChart(el, env.data);
      AN.i18n.applyDom(body);
    });
  }

  AN.views.weather = {
    render: function (el) {
      var farm = AN.shell && AN.shell.activeFarm ? AN.shell.activeFarm() : null;
      state.el = el; state.farm = farm;
      var note = '';
      if (!farm) { // no farm yet: show the default location so the page is still useful
        var L = AN.config.DEFAULT_LOCATION;
        farm = { name: L.village + ', ' + L.district, village: L.village, district: L.district, lat: L.lat, lon: L.lon };
        state.farm = farm;
        note = '<div class="an-banner an-banner-info" role="note">' + ui.icon('info') + '<div>' + esc(t('wx.defaultPlace')) +
          ' <a href="#/farms">' + esc(t('dashboard.addFarm')) + '</a></div></div>';
      }
      el.innerHTML = note + shellHtml(farm, '', true);
      state.unbind = U.bindActions(el, { refresh: function () { load(el, farm); } });
      return load(el, farm);
    },
    destroy: function () {
      state.token++;
      if (state.unbind) { state.unbind(); state.unbind = null; }
      if (state.chart) { AN.charts.destroy(state.chart); state.chart = null; }
    },
    _buildHtml: buildHtml
  };
})(typeof window !== 'undefined' ? window : globalThis);
