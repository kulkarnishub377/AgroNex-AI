/* AgroNex AI v4 - Theme-aware Chart.js wrapper with clean HTML table fallback when offline. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml;
  var registry = [];

  // Same values as --chart-1..6 in theme.css, used only if the stylesheet is missing.
  var FALLBACK = ['#0b7a4b', '#c07d00', '#1d6fb8', '#b3243f', '#7a5bd0', '#0f9f97'];

  function isDark() { return typeof document !== 'undefined' && document.documentElement.classList.contains('dark'); }
  function cssVar(name, fallback) {
    try {
      var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return v || fallback;
    } catch (e) { return fallback; }
  }
  function resolveEl(c) { return typeof c === 'string' ? document.querySelector(c) : c; }

  function fallbackTable(host, spec) {
    var h = '<div class="an-banner an-banner-info" role="note">' + AN.ui.icon('info') + '<div>' + esc(AN.t('v4.chartFallback')) + '</div></div>' +
      '<div class="an-table-wrap"><table class="an-table"><thead><tr><th></th>' +
      spec.datasets.map(function (d) { return '<th class="num">' + esc(d.label) + '</th>'; }).join('') + '</tr></thead><tbody>';
    (spec.labels || []).forEach(function (l, i) {
      h += '<tr><td>' + esc(l) + '</td>' + spec.datasets.map(function (d) { return '<td class="num">' + esc(U.formatNumber(d.data[i])) + '</td>'; }).join('') + '</tr>';
    });
    host.innerHTML = h + '</tbody></table></div>';
    return null;
  }

  function theme() {
    var dark = isDark();
    return {
      dark: dark,
      palette: FALLBACK.map(function (c, i) { return cssVar('--chart-' + (i + 1), c); }),
      text: cssVar('--chart-text', dark ? '#ccd3de' : '#333c4d'),
      grid: cssVar('--chart-grid', dark ? 'rgba(204,211,222,.13)' : 'rgba(32,36,47,.1)'),
      surface: cssVar('--chart-surface', dark ? '#1a1f29' : '#ffffff')
    };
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

    var th = theme();
    var circular = type === 'doughnut' || type === 'pie';
    var datasets = spec.datasets.map(function (d, i) {
      var col = d.color || th.palette[i % th.palette.length];
      var ds = { label: d.label, data: d.data };
      if (circular) {
        ds.backgroundColor = d.data.map(function (_, k) { return th.palette[k % th.palette.length]; });
        ds.borderColor = th.surface;
        ds.borderWidth = 2;
      } else if (type === 'bar') {
        ds.backgroundColor = col;
        ds.borderRadius = 6;
      } else {
        ds.borderColor = col;
        ds.backgroundColor = col + '26';
        ds.borderWidth = 2.5;
        ds.tension = 0.34;
        ds.fill = !!d.fill;
        ds.pointRadius = 3;
        ds.pointHoverRadius = 5;
      }
      if (d.stack) ds.stack = d.stack;
      return ds;
    });

    var options = {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { labels: { color: th.text, usePointStyle: true, boxWidth: 8, font: { size: 12, weight: '600' } } }
      },
      scales: circular ? {} : {
        x: { ticks: { color: th.text, font: { size: 11 } }, grid: { color: th.grid, display: false }, stacked: !!spec.stacked },
        y: {
          ticks: { color: th.text, font: { size: 11 } }, grid: { color: th.grid },
          beginAtZero: true, stacked: !!spec.stacked,
          title: { display: !!spec.yTitle, text: spec.yTitle || '', color: th.text, font: { size: 11, weight: '600' } }
        }
      }
    };
    if (spec.options) Object.keys(spec.options).forEach(function (k) { options[k] = spec.options[k]; });
    var chart = new g.Chart(canvas, { type: type, data: { labels: spec.labels, datasets: datasets }, options: options });
    registry.push(chart);
    return chart;
  }

  AN.charts = {
    PALETTE: FALLBACK,
    theme: theme,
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
