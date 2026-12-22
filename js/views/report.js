/* AgroNex AI - one-page farm report to print or save as PDF (for a bank, an officer or your own file). */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui, fv = AN.fv;
  function t(k, p) { return AN.i18n.t(k, p); }

  var unbind = null, dead = false, token = 0;
  function num(n) { return U.formatNumber(n); }
  function day(d) { return U.formatDate(d, { day: 'numeric', month: 'short' }); }
  function table(cols, rows, empty) { return ui.table({ columns: cols, rows: rows, emptyText: empty }); }
  function col(key, label, render, right) { return { key: key, label: label, render: render, align: right ? 'right' : undefined }; }
  function section(title, html) { return '<section class="an-card an-report-part"><h2 class="an-card-title">' + esc(title) + '</h2>' + html + '</section>'; }
  function failed(env) { return '<p class="an-muted text-sm">' + esc((env && env.error && env.error.message) || t('common.errorGeneric')) + '</p>'; }

  function farmPart(farm) {
    var test = farm.soilTest;
    var facts = [
      [t('report.place'), [farm.village, farm.district].filter(Boolean).join(', ')],
      [t('report.area'), num(farm.areaAcres) + ' ' + t('common.acres')],
      [t('report.soil'), t('farms.soil.' + farm.soilType)],
      [t('report.method'), t('farms.method.' + farm.irrigationMethod)],
      [t('report.soilTest'), test ? 'N ' + num(test.N) + ', P ' + num(test.P) + ', K ' + num(test.K) + ', pH ' + num(test.ph) : t('common.none')]
    ];
    var crops = fv.plantings(farm);
    return section(t('report.farm'), '<dl class="an-report-facts">' + facts.map(function (f) {
      return '<div><dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1] || '–') + '</dd></div>';
    }).join('') + '</dl>') +
      section(t('report.crops'), table([
        col('crop', t('farms.crop'), function (c) { return esc(fv.cropName(c.cropKey)); }),
        col('sown', t('report.sown'), function (c) { return esc(U.formatDate(c.sowingDate)); }),
        col('area', t('common.acres'), function (c) { return esc(num(c.areaAcres)); }, true),
        col('status', t('report.status'), function (c) { return esc(t('farms.status.' + c.status)); })
      ], crops, t('farms.noCrops')));
  }

  function adviceHtml(env) {
    if (!env.ok) return failed(env);
    var recs = env.data.recommendations || [];
    if (!recs.length) return '<p class="an-muted text-sm">' + esc(t('advisor.noRecs')) + '</p>';
    return '<ul class="an-list">' + recs.map(function (r) {
      var why = (r.reasoning || [])[0];
      return '<li><strong>' + esc(fv.recTitle(r)) + '</strong> (' + esc(t('common.priority.' + r.priority)) + ')' +
        (why ? '<div class="text-xs">' + esc(fv.tx('r', why)) + '</div>' : '') + '</li>';
    }).join('') + '</ul>';
  }
  function tasksHtml(env) {
    if (!env.ok) return failed(env);
    var until = U.addDays(U.isoDate(), 14);
    var rows = (env.data.tasks || []).filter(function (x) { return x.status !== 'done' && x.date <= until; }).slice(0, 12);
    return table([
      col('date', t('report.date'), function (x) { return esc(day(x.date)); }),
      col('task', t('report.task'), function (x) { return '<strong>' + esc(AN.tName(x.title)) + '</strong><div class="text-xs an-muted">' + esc(AN.tName(x.notes)) + '</div>'; })
    ], rows, t('report.noTasks'));
  }
  function weatherHtml(env) {
    if (!env.ok) return failed(env);
    var note = env.meta && (env.meta.source === 'fallback' || env.meta.isSample) ? '<p class="text-xs">' + esc(t('report.sampleWeather')) + '</p>' : '';
    return note + table([
      col('date', t('report.date'), function (d) { return esc(day(d.date)); }),
      col('tmax', t('weather.tmax') + ' °C', function (d) { return esc(num(d.tmax)); }, true),
      col('tmin', t('weather.tmin') + ' °C', function (d) { return esc(num(d.tmin)); }, true),
      col('rain', t('weather.rain') + ' ' + t('common.mm'), function (d) { return esc(num(d.rainMm)); }, true)
    ], (env.data.daily || []).slice(0, 7), t('common.none'));
  }
  function scansHtml(env) {
    if (!env.ok) return failed(env);
    return table([
      col('date', t('report.date'), function (s) { return esc(U.formatDate(String(s.createdAt).slice(0, 10))); }),
      col('match', t('report.match'), function (s) {
        var top = (s.topK || [])[0];
        return top ? esc(fv.diseaseName(top.classLabel) + ' (' + Math.min(99, Math.round((top.probability || 0) * 100)) + '%)') +
          (s.model && s.model.isMock ? ' ' + ui.badge(t('report.sample'), 'warn') : '') : '–';
      })
    ], fv.arr(env.data, 'items').slice(0, 5), t('report.noScans'));
  }

  function draw(el) {
    var farm = AN.shell.activeFarm(), box = el.querySelector('#rp-body'), my = ++token;
    if (!farm) {
      box.innerHTML = ui.card({ html: ui.emptyState({ icon: 'farm', title: t('dashboard.noFarms'), actionHtml: '<a class="an-btn an-btn-primary" href="#/farms">' + esc(t('dashboard.addFarm')) + '</a>' }) });
      return Promise.resolve();
    }
    var planting = fv.activePlanting(farm);
    var none = Promise.resolve(null);
    box.innerHTML = ui.loading();
    return Promise.all([
      planting ? fv.call('decision.evaluate', [{ farmId: farm.id, cropPlantingId: planting.id }]) : none,
      planting ? fv.call('calendar.get', [{ farmId: farm.id, cropPlantingId: planting.id }]) : none,
      fv.call('weather.get', [farm.lat, farm.lon]),
      fv.call('disease.history', [{ farmId: farm.id, limit: 5 }])
    ]).then(function (r) {
      if (dead || my !== token) return;
      var u = AN.store.getUser() || {};
      var cropName = planting ? ' (' + fv.cropName(planting.cropKey) + ')' : '';
      box.innerHTML = '<p class="text-sm mb-2"><strong>' + esc(farm.name) + '</strong> · ' + esc(u.name || '') + ' · ' + esc(t('report.made', { date: U.formatDate(U.isoDate()) })) + '</p>' +
        farmPart(farm) +
        (r[0] ? section(t('report.advice') + cropName, adviceHtml(r[0])) : '') +
        (r[1] ? section(t('report.tasks') + cropName, tasksHtml(r[1])) : '') +
        section(t('report.weather'), weatherHtml(r[2])) +
        section(t('report.scans'), scansHtml(r[3])) +
        '<p class="text-xs an-muted">' + esc(t('report.disclaimer')) + (AN.config.runtime.backendMode === 'remote' ? '' : ' ' + esc(t('report.demo'))) + '</p>';
    });
  }

  AN.views.report = {
    render: function (el) {
      dead = false;
      el.innerHTML = ui.pageHead({ title: t('report.title'), subtitle: t('report.subtitle'),
        actionsHtml: '<button type="button" class="an-btn an-btn-primary" data-action="print">' + ui.icon('check') + esc(t('report.print')) + '</button>' }) +
        '<div id="rp-body"></div>';
      unbind = U.bindActions(el, { print: function () { g.print(); } });
      return draw(el);
    },
    destroy: function () { dead = true; if (unbind) unbind(); unbind = null; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
