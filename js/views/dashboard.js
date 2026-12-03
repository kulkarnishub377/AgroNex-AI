/* AgroNex AI - dashboard. Every widget loads independently; a failing widget shows its own error + Retry and
   never breaks the page. Farm summary and quick actions need no API, so the page is usable offline. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui;
  function t(k, p) { return AN.i18n.t(k, p); }
  function fv() { return AN.fv; } // farms.js loads after this file; use lazily

  var unbind = null, dead = false, host = null, ctx = null, loaders = {};

  function link(href, label) { return '<a class="an-btn an-btn-sm" href="' + esc(href) + '">' + esc(label) + '</a>'; }
  function box(id, title, actions, subtitle) {
    return ui.card({ title: title, subtitle: subtitle, actionsHtml: actions || '', html: '<div id="w-' + id + '">' + ui.loading() + '</div>' });
  }
  function put(id, html) { var b = host && host.querySelector('#w-' + id); if (b) b.innerHTML = html; }

  /** Run a widget loader; paint(env) returns HTML. Failures stay inside the widget. */
  function widget(id, loader, paint) {
    loaders[id] = function () {
      put(id, ui.loading());
      var p;
      try { p = Promise.resolve(loader()); } catch (e) { p = Promise.resolve({ ok: false, error: { code: 'NETWORK' } }); }
      return p.then(function (env) {
        if (dead) return;
        try {
          put(id, env && env.ok ? paint(env) : ui.errorBox(env && env.error, { retryAction: 'retryWidget' }));
        } catch (e) {
          if (g.console) console.error('[dashboard] widget ' + id, e);
          put(id, ui.errorBox(t('common.errorGeneric')));
        }
      });
    };
    return loaders[id]();
  }

  /* ---------- painters ---------- */
  function weatherHtml(env) {
    var w = env.data || {}, c = w.current || {}, d0 = (w.daily || [])[0] || {};
    var code = c.code != null ? c.code : d0.code;
    return ui.sampleBanner(env.meta && env.meta.source === 'fallback' ? env.meta : {}) +
      '<div class="flex items-end gap-3"><div class="an-stat-value">' + esc(U.formatNumber(c.temp, { maximumFractionDigits: 0 })) + '&deg;C</div>' +
      '<div class="an-muted">' + esc(AN.i18n.has('weather.code.' + code) ? t('weather.code.' + code) : t('weather.code.unknown')) + '</div></div>' +
      '<div class="flex flex-wrap gap-2 mt-2">' +
      ui.badge(t('weather.tmax') + ' ' + U.formatNumber(d0.tmax, { maximumFractionDigits: 0 }) + '° / ' + t('weather.tmin') + ' ' + U.formatNumber(d0.tmin, { maximumFractionDigits: 0 }) + '°', 'neutral') +
      ui.badge(t('weather.rain') + ' ' + U.formatNumber(d0.rainMm) + ' ' + t('common.mm'), d0.rainMm >= 5 ? 'info' : 'neutral') +
      ui.badge(t('weather.humidity') + ' ' + U.formatNumber(c.humidity, { maximumFractionDigits: 0 }) + '%', 'neutral') +
      ui.badge(t('weather.wind') + ' ' + U.formatNumber(c.windKmh, { maximumFractionDigits: 0 }) + ' km/h', 'neutral') + '</div>';
  }

  function irrigationHtml(env) {
    var it = (env.data || {}).today;
    if (!it) return '<p class="an-muted">' + esc(t('common.notAvailable')) + '</p>';
    var tone = it.decision === 'irrigate' ? 'warn' : it.decision === 'delay_for_rain' ? 'info' : 'ok';
    return '<p>' + ui.badge(t('irrigation.decision.' + it.decision), tone) + '</p><div class="an-grid an-grid-3 mt-2">' +
      ui.statTile({ label: t('irrigation.depth'), value: U.formatNumber(it.depthMm) + ' ' + t('common.mm') }) +
      ui.statTile({ label: t('irrigation.litres'), value: U.formatNumber(it.litres, { maximumFractionDigits: 0 }) }) +
      ui.statTile({ label: t('irrigation.nextCheck'), value: U.formatDate(it.nextCheckDate, { day: 'numeric', month: 'short' }) }) + '</div>' +
      '<p class="an-muted text-xs mt-2">' + esc(t('disclaimer.simulated')) + '</p>';
  }

  function tasksHtml(env) {
    var cal = env.data || {};
    var list = (cal.tasks || []).filter(function (x) { return x.status !== 'done'; }).slice(0, 3);
    if (!list.length) return '<p class="an-muted">' + esc(t('calendar.noTasks')) + '</p>';
    var tone = { overdue: 'bad', due: 'warn', upcoming: 'info' };
    return '<ul class="an-list an-list-plain">' + list.map(function (x) {
      var title = x.title ? AN.tName(x.title) : (AN.i18n.has(x.titleKey) ? t(x.titleKey) : x.titleKey);
      return '<li class="flex flex-wrap items-center gap-2"><strong>' + esc(title) + '</strong> ' + ui.badge(t('calendar.status.' + x.status), tone[x.status]) +
        '<span class="an-muted text-sm">' + esc(U.formatDate(x.date, { day: 'numeric', month: 'short' })) + '</span></li>';
    }).join('') + '</ul>';
  }

  function diseaseHtml(env) {
    var list = fv().arr(env.data), s = list[0];
    if (!s || !s.topK || !s.topK.length) return '<p class="an-muted">' + esc(t('disease.noHistory')) + '</p>';
    var top = s.topK[0];
    return (s.model && s.model.isMock ? '<p class="an-muted text-xs">' + esc(t('disease.sampleModel')) + '</p>' : '') +
      '<p><strong>' + esc(top.isHealthy ? t('disease.healthy') : fv().diseaseName(top.classLabel)) + '</strong> ' +
      ui.badge(t('disease.probability') + ' ' + Math.min(99, Math.round((top.probability || 0) * 100)) + '%', 'neutral') + '</p>' +
      '<p class="an-muted text-sm">' + esc(U.formatDate(String(s.createdAt).slice(0, 10))) + ' - ' + esc(t('disclaimer.notDiagnosis')) + '</p>';
  }

  function recsHtml(env) {
    var r = env.data || {}, recs = (r.recommendations || []).slice(0, 3), fl = r.flags || {};
    var banner = ui.sampleBanner(env.meta);
    if (!banner && fl.isSample) banner = ui.sampleBanner({ isSample: true, source: fl.fallbackWeather ? 'fallback' : 'mock' });
    if (!recs.length) return banner + '<p class="an-muted">' + esc(t('advisor.noRecs')) + '</p>';
    return banner + '<div class="an-grid an-grid-3">' + recs.map(function (x) { return fv().recCardHtml(x, { compact: true }); }).join('') + '</div>' +
      '<p class="an-muted text-xs mt-2">' + esc(t('dashboard.overallConfidence')) + ': ' + Math.round(Math.min(0.99, r.overallConfidence || 0) * 100) + '%</p>';
  }

  function farmSummaryHtml(farm, planting) {
    var crops = (farm.crops || []).filter(function (c) { return c.status === 'growing'; });
    return '<div class="an-grid an-grid-3">' +
      ui.statTile({ label: t('dashboard.totalArea'), value: U.formatNumber(farm.areaAcres) + ' ' + t('common.acres'), icon: 'farm' }) +
      ui.statTile({ label: t('dashboard.crops'), value: crops.length, hint: crops.map(function (c) { return fv().cropName(c.cropKey); }).join(', '), icon: 'sprout' }) +
      ui.statTile({ label: t('farms.soilTest'), value: farm.soilTest ? t('common.yes') : t('common.no'), hint: farm.soilTest ? '' : t('dashboard.soilTestMissing'), icon: 'chart' }) + '</div>' +
      '<p class="an-muted text-sm mt-2">' + esc([farm.village, farm.district].filter(Boolean).join(', ')) + ' - ' + esc(t('farms.soil.' + farm.soilType)) + ' - ' + esc(t('farms.method.' + farm.irrigationMethod)) + '</p>';
  }

  function quickActions() {
    var items = [['#/disease', 'scan', 'dashboard.scanLeaf'], ['#/croprec', 'sprout', 'dashboard.cropAdvice'], ['#/irrigation', 'drop', 'dashboard.planIrrigation'],
      ['#/advisor', 'bulb', 'nav.advisor'], ['#/chat', 'chat', 'nav.chat']];
    return '<div class="flex flex-wrap gap-2">' + items.map(function (i) {
      return '<a class="an-btn" href="' + i[0] + '">' + ui.icon(i[1]) + '<span>' + esc(t(i[2])) + '</span></a>';
    }).join('') + '</div>';
  }

  AN.views.dashboard = {
    render: function (el) {
      dead = false; host = el; loaders = {};
      var user = AN.store.getUser(), farm = AN.shell.activeFarm();
      var name = user ? user.name : '';
      if (!farm) {
        el.innerHTML = '<h1 tabindex="-1">' + esc(t('dashboard.welcome', { name: name })) + '</h1>' +
          ui.card({ html: ui.emptyState({ icon: 'farm', title: t('dashboard.noFarms'), actionHtml: '<a class="an-btn an-btn-primary" href="#/farms">' + esc(t('dashboard.addFarm')) + '</a>' }) }) +
          '<div class="mt-4">' + ui.card({ title: t('dashboard.quickActions'), html: quickActions() }) + '</div>';
        return;
      }
      var planting = fv().activePlanting(farm), req = planting ? { farmId: farm.id, cropPlantingId: planting.id } : null;
      var needPlanting = '<p class="an-muted">' + esc(t('advisor.noPlanting')) + ' <a href="#/farms/' + esc(encodeURIComponent(farm.id)) + '">' + esc(t('farms.addCrop')) + '</a></p>';

      el.innerHTML = '<div class="mb-4"><h1 tabindex="-1">' + esc(t('dashboard.welcome', { name: name })) + '</h1>' +
        '<p class="an-muted">' + esc(t('dashboard.subtitle', { farm: farm.name })) + '</p></div>' +
        '<div class="an-grid an-grid-2">' +
        ui.card({ title: t('dashboard.activeFarm') + ': ' + farm.name, actionsHtml: link('#/farms/' + encodeURIComponent(farm.id), t('farms.open')), html: farmSummaryHtml(farm, planting) }) +
        box('weather', t('dashboard.todayWeather'), link('#/weather', t('common.viewAll'))) + '</div>' +
        '<div class="mt-4">' + box('recs', t('dashboard.recommendations'), link('#/advisor', t('common.viewAll'))) + '</div>' +
        '<div class="an-grid an-grid-3 mt-4">' +
        box('irrigation', t('dashboard.nextIrrigation'), link('#/irrigation', t('common.details'))) +
        box('tasks', t('fm.nextTasks'), link('#/calendar', t('common.viewAll'))) +
        box('disease', t('fm.latestScan'), link('#/disease', t('common.details'))) + '</div>' +
        '<div class="mt-4">' + ui.card({ title: t('dashboard.quickActions'), html: quickActions() }) + '</div>';

      unbind = U.bindActions(el, { retryWidget: function (b) { var w = b.closest('[id^="w-"]'), f = w && loaders[w.id.slice(2)]; if (f) f(); } });

      widget('weather', function () { return fv().call('weather.get', [{ lat: farm.lat, lon: farm.lon }]); }, weatherHtml);
      widget('disease', function () { return fv().call('disease.history', [{ farmId: farm.id, limit: 1 }]); }, diseaseHtml);
      if (!req) {
        put('recs', needPlanting); put('irrigation', needPlanting); put('tasks', needPlanting);
        return;
      }
      widget('recs', function () { return fv().call('decision.evaluate', [req]); }, recsHtml);
      widget('irrigation', function () { return fv().call('irrigation.recommend', [req]); }, irrigationHtml);
      widget('tasks', function () { return fv().call('calendar.get', [req]); }, tasksHtml);
    },
    destroy: function () { dead = true; if (unbind) unbind(); unbind = null; loaders = {}; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
