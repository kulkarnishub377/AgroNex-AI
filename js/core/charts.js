/* AgroNex AI - thin Chart.js wrapper (Chart.js loaded from CDN in index.html).
   If Chart.js is unavailable (offline file://), a plain data table is rendered instead.
   AgroNex.charts.line/bar/doughnut(container, {labels, datasets:[{label,data,color?}], yTitle?, ariaLabel?})
   Charts are registered and destroyed by router before each view change (charts.destroyAll). */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml;
  var registry = [];
  var PALETTE = ['#34d399', '#F59E0B', '#60a5fa', '#f472b6', '#a78bfa', '#f87171', '#2dd4bf', '#fb923c'];

  function isDark() { return typeof document !== 'undefined' && document.documentElement.classList.contains('dark'); }
  function resolveEl(c) { return typeof c === 'string' ? document.querySelector(c) : c; }

  function fallbackTable(host, spec) {
    var h = '<div class="an-banner an-banner-info" role="note">' + AN.ui.icon('info') + '<div>' + esc(AN.t('common.notAvailable'))+ '</div></div>' +
      '<div class="an-table-wrap"><table class="an-table"><thead><tr><th></th>' +
      spec.datasets.map(function (d) { return '<th>' + esc(d.label) + '</th>'; }).join('') + '</tr></thead><tbody>';
    (spec.labels || []).forEach(function (l, i) {
      h += '<tr><td>' + esc(l) + '</td>' + spec.datasets.map(function (d) { return '<td class="num">' + esc(U.formatNumber(d.data[i])) + '</td>'; }).join('') + '</tr>';
    });
    host.innerHTML = h + '</tbody></table></div>';
    return null;
  }

  function create(container, type, spec) {
    var host = resolveEl(container);
    if (!host) return null;
    spec = spec || { labels: [], datasets: [] };
    if (!g.Chart) return fallbackTable(host, spec);

    var canvas = host.tagName === 'CANVAS' ? host : document.createElement('canvas');
    if (canvas !== host) {
      host.innerHTML = '';
      var box = document.createElement('div');
      box.className = 'an-chart-box';
      box.appendChild(canvas);
      host.appendChild(box);
    }
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', spec.ariaLabel || '');

    var dark = isDark();
    var text = dark ? '#cfe9df' : '#26443b', grid = dark ? 'rgba(157,194,181,.18)' : 'rgba(15,42,34,.12)';
    var circular = type === 'doughnut' || type === 'pie';
    var datasets = spec.datasets.map(function (d, i) {
      var col = d.color || PALETTE[i % PALETTE.length];
      var ds = { label: d.label, data: d.data };
      if (circular) { ds.backgroundColor = d.data.map(function (_, k) { return PALETTE[k % PALETTE.length]; }); ds.borderColor = dark ? '#04382c' : '#ffffff'; }
      else if (type === 'bar') { ds.backgroundColor = col; ds.borderRadius = 4; }
      else { ds.borderColor = col; ds.backgroundColor = col + '33'; ds.tension = .3; ds.fill = !!d.fill; ds.pointRadius = 3; }
      if (d.stack) ds.stack = d.stack;
      return ds;
    });
    var options = {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: text } } },
      scales: circular ? {} : {
        x: { ticks: { color: text }, grid: { color: grid }, stacked: !!spec.stacked },
        y: { ticks: { color: text }, grid: { color: grid }, beginAtZero: true, stacked: !!spec.stacked, title: { display: !!spec.yTitle, text: spec.yTitle || '', color: text } }
      }
    };
    if (spec.options) Object.keys(spec.options).forEach(function (k) { options[k] = spec.options[k]; });
    var chart = new g.Chart(canvas, { type: type, data: { labels: spec.labels, datasets: datasets }, options: options });
    registry.push(chart);
    return chart;
  }

  AN.charts = {
    PALETTE: PALETTE,
    line: function (c, spec) { return create(c, 'line', spec); },
    bar: function (c, spec) { return create(c, 'bar', spec); },
    doughnut: function (c, spec) { return create(c, 'doughnut', spec); },
    destroy: function (chart) {
      if (!chart) return;
      try { chart.destroy(); } catch (e) { /* ignore */ }
      registry = registry.filter(function (c) { return c !== chart; });
    },
    destroyAll: function () {
      registry.forEach(function (c) { try { c.destroy(); } catch (e) { /* ignore */ } });
      registry = [];
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
