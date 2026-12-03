/* AgroNex AI - admin dashboard: stat tiles, charts (scans per day, top disease results, crop area, language split) and tables. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui;
  function t(k, p) { return AN.i18n.t(k, p); }

  var unbind = null, dead = false, host = null;

  function langName(code) {
    var l = AN.config.LANGS.filter(function (x) { return x.code === code; })[0];
    return l ? l.name : code;
  }
  function diseaseName(label) { return AN.fv ? AN.fv.diseaseName(label) : String(label); }
  function cropName(key) { return AN.fv ? AN.fv.cropName(key) : String(key); }
  function chartCard(id, title) { return ui.card({ title: title, html: '<div id="' + id + '" class="an-chart-host"></div>' }); }

  /** Pure HTML for the page body (charts are mounted afterwards). */
  function bodyHtml(env) {
    var s = env.data || {}, days = s.predictionsByDay || [], tops = s.topDiseases || [], crops = s.cropsByArea || [];
    var langs = Object.keys(s.languages || {});
    var total = days.reduce(function (a, d) { return a + (d.count || 0); }, 0);
    var sample = s.sampleOnly || (env.meta && env.meta.isSample);
    var h = (sample ? '<div class="an-banner an-banner-sample" role="note">' + ui.icon('info') + '<div><strong>' + esc(t('disclaimer.sample')) + '</strong> ' + esc(t('admin.sampleOnly')) + '</div></div>' : '');
    h += '<div class="an-grid an-grid-4 mb-4">' +
      ui.statTile({ label: t('admin.users'), value: U.formatNumber(s.users, { maximumFractionDigits: 0 }), icon: 'user' }) +
      ui.statTile({ label: t('admin.farms'), value: U.formatNumber(s.farms, { maximumFractionDigits: 0 }), icon: 'farm' }) +
      ui.statTile({ label: t('fm.admin.totalScans'), value: U.formatNumber(total, { maximumFractionDigits: 0 }), hint: t('fm.admin.lastDays', { n: days.length }), icon: 'scan' }) +
      ui.statTile({ label: t('fm.admin.totalArea'), value: U.formatNumber(crops.reduce(function (a, c) { return a + (c.acres || 0); }, 0), { maximumFractionDigits: 0 }), hint: t('common.acres'), icon: 'sprout' }) + '</div>';
    h += '<div class="an-grid an-grid-2">' + chartCard('ad-pred', t('admin.predictions')) + chartCard('ad-dis', t('admin.topDiseases')) +
      chartCard('ad-crop', t('admin.cropsByArea')) + chartCard('ad-lang', t('admin.languages')) + '</div>';
    h += '<div class="an-grid an-grid-3 mt-4">' +
      ui.card({ title: t('admin.topDiseases'), html: ui.table({ rows: tops, caption: t('admin.topDiseases'), columns: [
        { key: 'classLabel', label: t('common.name'), render: function (r) { return esc(diseaseName(r.classLabel)); } },
        { key: 'count', label: t('fm.admin.count'), align: 'right', render: function (r) { return esc(U.formatNumber(r.count, { maximumFractionDigits: 0 })); } }] }) }) +
      ui.card({ title: t('admin.cropsByArea'), html: ui.table({ rows: crops, caption: t('admin.cropsByArea'), columns: [
        { key: 'cropKey', label: t('farms.crop'), render: function (r) { return esc(cropName(r.cropKey)); } },
        { key: 'acres', label: t('common.acres'), align: 'right', render: function (r) { return esc(U.formatNumber(r.acres, { maximumFractionDigits: 0 })); } }] }) }) +
      ui.card({ title: t('admin.languages'), html: ui.table({ rows: langs.map(function (k) { return { code: k, n: s.languages[k] }; }), caption: t('admin.languages'), columns: [
        { key: 'code', label: t('common.language'), render: function (r) { return esc(langName(r.code)); } },
        { key: 'n', label: t('admin.users'), align: 'right', render: function (r) { return esc(U.formatNumber(r.n, { maximumFractionDigits: 0 })); } }] }) }) + '</div>';
    return h;
  }

  function mountCharts(s) {
    if (!AN.charts) return;
    var days = s.predictionsByDay || [], tops = s.topDiseases || [], crops = s.cropsByArea || [], langs = s.languages || {};
    AN.charts.line('#ad-pred', { labels: days.map(function (d) { return U.formatDate(d.date, { day: 'numeric', month: 'short' }); }),
      datasets: [{ label: t('admin.predictions'), data: days.map(function (d) { return d.count; }), fill: true }], ariaLabel: t('admin.predictions') });
    AN.charts.bar('#ad-dis', { labels: tops.map(function (d) { return diseaseName(d.classLabel); }),
      datasets: [{ label: t('admin.topDiseases'), data: tops.map(function (d) { return d.count; }) }], ariaLabel: t('admin.topDiseases'),
      options: { indexAxis: 'y' } });
    AN.charts.bar('#ad-crop', { labels: crops.map(function (d) { return cropName(d.cropKey); }),
      datasets: [{ label: t('common.acres'), data: crops.map(function (d) { return d.acres; }) }], ariaLabel: t('admin.cropsByArea') });
    AN.charts.doughnut('#ad-lang', { labels: Object.keys(langs).map(langName),
      datasets: [{ label: t('admin.languages'), data: Object.keys(langs).map(function (k) { return langs[k]; }) }], ariaLabel: t('admin.languages') });
  }

  function load() {
    var box = host.querySelector('#ad-body');
    box.innerHTML = ui.loading();
    return AN.fv.call('admin.stats').then(function (env) {
      if (dead) return;
      if (!env.ok) {
        box.innerHTML = env.error && env.error.code === 'AUTH' ? ui.errorBox(t('admin.accessDenied')) : AN.fv.errBox(env, 'retry');
        return;
      }
      box.innerHTML = bodyHtml(env);
      mountCharts(env.data || {});
    });
  }

  AN.views.admin = {
    bodyHtml: bodyHtml,
    render: function (el) {
      dead = false; host = el;
      el.innerHTML = '<h1 tabindex="-1">' + esc(t('admin.title')) + '</h1><p class="an-muted mb-4">' + esc(t('admin.subtitle')) + '</p><div id="ad-body"></div>';
      unbind = U.bindActions(el, { retry: function () { load(); } });
      return load();
    },
    destroy: function () { dead = true; if (unbind) unbind(); unbind = null; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
