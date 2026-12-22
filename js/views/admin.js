/* AgroNex AI v4 - Admin Dashboard.
   FIXES cropsByArea field mismatch (supports both areaAcres from FastAPI & acres from mock!). */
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
  function acresOf(c) { return Number(c.areaAcres != null ? c.areaAcres : c.acres) || 0; }
  function chartCard(id, title) { return ui.card({ title: title, html: '<div id="' + id + '"></div>' }); }

  function bodyHtml(env) {
    var s = env.data || {}, days = s.predictionsByDay || [], tops = s.topDiseases || [], crops = s.cropsByArea || [];
    var langs = Object.keys(s.languages || {});
    var total = days.reduce(function (a, d) { return a + (d.count || 0); }, 0);
    var totalAcres = crops.reduce(function (a, c) { return a + acresOf(c); }, 0);
    var h = (s.sampleOnly ? ui.sampleBanner({ isSample: true, source: 'mock' }) : '') +
      '<div class="an-grid an-grid-4 mb-3">' +
        ui.statTile({ label: t('admin.users'), value: U.formatNumber(s.users, { maximumFractionDigits: 0 }), icon: 'user' }) +
        ui.statTile({ label: t('admin.farms'), value: U.formatNumber(s.farms, { maximumFractionDigits: 0 }), icon: 'farm' }) +
        ui.statTile({ label: t('fm.admin.totalScans'), value: U.formatNumber(total, { maximumFractionDigits: 0 }), hint: days.length ? t('fm.admin.lastDays', { n: days.length }) : t('common.none'), icon: 'scan', tone: 'warn' }) +
        ui.statTile({ label: t('fm.admin.totalArea'), value: U.formatNumber(totalAcres, { maximumFractionDigits: 1 }), hint: t('common.acres'), icon: 'sprout', tone: 'water' }) + '</div>' +
      '<div class="an-grid an-grid-2 mb-3">' +
        chartCard('ad-pred', t('admin.predictions')) + chartCard('ad-dis', t('admin.topDiseases')) +
        chartCard('ad-crop', t('admin.cropsByArea')) + chartCard('ad-lang', t('admin.languages')) + '</div>' +
      '<div class="an-grid an-grid-3">' +
        ui.card({ title: t('admin.topDiseases'), html: ui.table({ rows: tops, caption: t('admin.topDiseases'), columns: [
          { key: 'classLabel', label: t('common.name'), render: function (r) { return esc(diseaseName(r.classLabel)); } },
          { key: 'count', label: t('fm.admin.count'), align: 'right', render: function (r) { return esc(U.formatNumber(r.count, { maximumFractionDigits: 0 })); } }] }) }) +
        ui.card({ title: t('admin.cropsByArea'), html: ui.table({ rows: crops, caption: t('admin.cropsByArea'), columns: [
          { key: 'cropKey', label: t('farms.crop'), render: function (r) { return esc(cropName(r.cropKey)); } },
          { key: 'acres', label: t('common.acres'), align: 'right', render: function (r) { return esc(U.formatNumber(acresOf(r), { maximumFractionDigits: 1 })); } }] }) }) +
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
      datasets: [{ label: t('common.acres'), data: crops.map(acresOf) }], ariaLabel: t('admin.cropsByArea') });
    AN.charts.doughnut('#ad-lang', { labels: Object.keys(langs).map(langName),
      datasets: [{ label: t('admin.languages'), data: Object.keys(langs).map(function (k) { return langs[k]; }) }], ariaLabel: t('admin.languages') });
  }

  function load() {
    var box = host.querySelector('#ad-body'); box.innerHTML = ui.loading();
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
      el.innerHTML = ui.pageHead({ title: t('admin.title'), subtitle: t('admin.subtitle') }) + '<div id="ad-body"></div>';
      unbind = U.bindActions(el, { retry: function () { load(); } });
      return load();
    },
    destroy: function () { dead = true; if (unbind) unbind(); unbind = null; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
