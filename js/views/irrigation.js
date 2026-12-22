/* AgroNex AI v4 - Irrigation Planner with live simulation sliders, root-zone water tank visual,
   strategy comparison (Fixed vs Threshold vs Weather-Aware), and honest simulated-estimate disclaimer. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui;
  function t(k, p) { return AN.i18n.t(k, p); }
  function num(n, d) { return U.formatNumber(n, { maximumFractionDigits: d == null ? 1 : d }); }

  var SOILS = ['black', 'red', 'alluvial', 'sandy', 'loam', 'clay_loam'];
  var METHODS = ['drip', 'sprinkler', 'flood'];
  var STRAT_COLORS = { fixed: 2, threshold: 3, weather_aware: 1 }; // --chart-N in theme.css
  var LABEL_EXACT = 'simulated estimate, not measured savings';
  var S = { unbind: null, chart: null, token: 0, farm: null, values: null };

  function cropName(key) {
    var c = AN.data && AN.data.cropsCatalog && AN.data.cropsCatalog[key];
    return c ? AN.tName(c.name) : key;
  }
  function cropOptions() {
    var cat = (AN.data && AN.data.cropsCatalog) || {};
    return Object.keys(cat).map(function (k) { return { value: k, label: AN.tName(cat[k].name) }; }).sort(function (a, b) { return a.label.localeCompare(b.label); });
  }
  function codeText(prefix, item) {
    if (item === null || item === undefined) return '';
    if (typeof item === 'string') return item;
    var k = prefix + item.code;
    return item.code && AN.i18n.has(k) ? t(k, item.params) : (item.text || item.code || '');
  }

  function defaultsFromFarm(farm, plantingId) {
    var v = {
      cropPlantingId: '', cropKey: 'tomato', sowingDate: U.addDays(U.isoDate(), -35), soilType: 'loam', areaAcres: 1, method: 'drip',
      soilMoisturePct: '', lastIrrigationDate: '', horizonDays: 7, fixedIntervalDays: 4, fixedDepthMm: 40
    };
    if (!farm) return v;
    v.soilType = farm.soilType || v.soilType; v.method = farm.irrigationMethod || v.method;
    v.areaAcres = farm.areaAcres != null ? farm.areaAcres : 1;
    var crops = farm.crops || [];
    var p = crops.filter(function (c) { return c.id === plantingId; })[0] || crops.filter(function (c) { return c.status === 'growing'; })[0] || crops[0];
    if (p) {
      v.cropPlantingId = p.id; v.cropKey = p.cropKey; v.sowingDate = p.sowingDate || v.sowingDate;
      if (p.areaAcres != null) v.areaAcres = p.areaAcres;
      if (p.soilMoisturePct != null) v.soilMoisturePct = p.soilMoisturePct;
      if (p.lastIrrigationDate) v.lastIrrigationDate = p.lastIrrigationDate;
    }
    return v;
  }

  function plantingOptions(farm) {
    var o = [{ value: '', label: '—' }];
    ((farm && farm.crops) || []).forEach(function (c) { o.push({ value: c.id, label: cropName(c.cropKey) + ' · ' + U.formatDate(c.sowingDate) }); });
    return o;
  }

  function formHtml(farm, v, errors) {
    errors = errors || {};
    var f = function (o) { o.error = errors[o.name]; return ui.formField(o); };
    var soilOpts = SOILS.map(function (k) { return { value: k, label: t('farms.soil.' + k) }; });
    var methodOpts = METHODS.map(function (k) { return { value: k, label: t('farms.method.' + k) }; });
    var picker = farm && (farm.crops || []).length ? ui.formField({ id: 'irr_planting', name: 'cropPlantingId', label: t('calendar.selectCrop'), type: 'select', value: v.cropPlantingId, options: plantingOptions(farm), attrs: 'data-action="pick-planting"' }) : '';
    var mv = v.soilMoisturePct === '' ? 28 : Number(v.soilMoisturePct);
    return '<form data-action="calc" novalidate>' + picker +
      '<div class="an-grid an-grid-4">' +
      f({ name: 'cropKey', label: t('irrigation.crop'), type: 'select', required: true, value: v.cropKey, options: [{ value: '', label: '—' }].concat(cropOptions()) }) +
      f({ name: 'sowingDate', label: t('irrigation.sowingDate'), type: 'date', required: true, value: v.sowingDate }) +
      f({ name: 'soilType', label: t('irrigation.soilType'), type: 'select', required: true, value: v.soilType, options: soilOpts }) +
      f({ name: 'areaAcres', label: t('irrigation.area'), type: 'number', required: true, value: v.areaAcres, min: 0.1, step: 'any' }) +
      f({ name: 'method', label: t('irrigation.method'), type: 'select', value: v.method, options: methodOpts }) +
      f({ name: 'soilMoisturePct', label: t('irrigation.soilMoisture') + ' (' + t('common.optional') + ')', type: 'number', value: v.soilMoisturePct, min: 0, max: 100, step: 'any' }) +
      f({ name: 'lastIrrigationDate', label: t('irrigation.lastIrrigation') + ' (' + t('common.optional') + ')', type: 'date', value: v.lastIrrigationDate }) +
      f({ name: 'horizonDays', label: t('irrigation.horizon'), type: 'number', value: v.horizonDays, min: 1, max: 7, step: 1 }) +
      '</div>' +
      '<div class="an-card an-card-tight an-card-flat mt-2">' +
      '<div class="flex items-center justify-between gap-2 mb-1"><span class="text-xs font-bold">' + ui.icon('sliders') + ' ' + esc(t('v4.irr.simControls')) + '</span><span class="an-muted text-xs">' + esc(t('v4.irr.autoCalc')) + '</span></div>' +
      '<div class="an-grid an-grid-3">' +
      '<div><label class="an-label flex justify-between" for="irr_sl_m"><span>' + esc(t('v4.irr.moistureLabel')) + '</span><span class="an-mono" id="irr_sv_m">' + (v.soilMoisturePct === '' ? '—' : mv + '%') + '</span></label>' +
      '<input id="irr_sl_m" type="range" class="an-range" min="5" max="50" step="1" value="' + mv + '" data-action="slide" data-on="input" data-field="soilMoisturePct"></div>' +
      '<div><label class="an-label flex justify-between" for="irr_sl_fi"><span>' + esc(t('irrigation.fixedInterval')) + '</span><span class="an-mono" id="irr_sv_fi">' + esc(v.fixedIntervalDays) + ' d</span></label>' +
      '<input id="irr_sl_fi" type="range" class="an-range" min="1" max="14" step="1" value="' + esc(v.fixedIntervalDays) + '" data-action="slide" data-on="input" data-field="fixedIntervalDays"></div>' +
      '<div><label class="an-label flex justify-between" for="irr_sl_fd"><span>' + esc(t('irrigation.fixedDepth')) + '</span><span class="an-mono" id="irr_sv_fd">' + esc(v.fixedDepthMm) + ' mm</span></label>' +
      '<input id="irr_sl_fd" type="range" class="an-range" min="10" max="100" step="5" value="' + esc(v.fixedDepthMm) + '" data-action="slide" data-on="input" data-field="fixedDepthMm"></div>' +
      '</div></div>' +
      '<div class="mt-2"><button type="submit" class="an-btn an-btn-primary">' + ui.icon('drop') + esc(t('irrigation.calculate')) + '</button></div></form>';
  }

  function optNum(x) { return x === '' || x === null || x === undefined ? undefined : Number(x); }
  function toRequest(v, farm) {
    var e = {}, bad = function (k) { e[k] = t('irr.err.' + k); };
    if (!v.cropKey) bad('cropKey');
    if (!U.parseISO(v.sowingDate)) bad('sowingDate');
    var area = Number(v.areaAcres); if (v.areaAcres === '' || !isFinite(area) || area <= 0) bad('areaAcres');
    var sm = optNum(v.soilMoisturePct); if (sm !== undefined && (!isFinite(sm) || sm < 0 || sm > 100)) bad('soilMoisturePct');
    var hz = Number(v.horizonDays); if (!isFinite(hz) || hz < 1 || hz > 7) bad('horizonDays');
    var fi = Number(v.fixedIntervalDays); if (!isFinite(fi) || fi < 1 || fi > 30) bad('fixedIntervalDays');
    var fd = Number(v.fixedDepthMm); if (!isFinite(fd) || fd < 1 || fd > 200) bad('fixedDepthMm');
    if (v.lastIrrigationDate && !U.parseISO(v.lastIrrigationDate)) bad('lastIrrigationDate');
    if (Object.keys(e).length) return { errors: e };
    var L = AN.config.DEFAULT_LOCATION || { lat: 19.62, lon: 74.65 };
    var req = {
      farmId: farm ? farm.id : undefined, cropPlantingId: v.cropPlantingId || undefined,
      cropKey: v.cropKey, sowingDate: v.sowingDate, soilType: v.soilType, areaAcres: area, method: v.method,
      lat: farm ? farm.lat : L.lat, lon: farm ? farm.lon : L.lon,
      horizonDays: Math.round(hz), fixedIntervalDays: Math.round(fi), fixedDepthMm: fd
    };
    if (sm !== undefined) req.soilMoisturePct = sm;
    if (v.lastIrrigationDate) req.lastIrrigationDate = v.lastIrrigationDate;
    return { req: req, errors: {} };
  }

  function tankHtml(td) {
    var taw = Math.max(td.tawMm || 1, 1);
    var dep = Math.max(0, Math.min(td.depletionMm || 0, taw));
    var availPct = Math.round(((taw - dep) / taw) * 100);
    var rawLinePct = Math.max(5, Math.min(95, ((taw - td.rawMm) / taw) * 100));
    return '<div class="an-tank-wrap">' +
      '<div class="an-tank" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + availPct + '" aria-label="' + esc(t('v4.irr.tankTitle')) + '">' +
        '<div class="an-tank-water" style="height:' + availPct + '%"></div>' +
        '<div class="an-tank-raw" style="bottom:' + rawLinePct + '%"><span>RAW</span></div>' +
      '</div><div>' +
        '<div class="text-sm font-bold">' + esc(t('v4.irr.availablePct', { pct: availPct })) + '</div>' +
        '<div class="an-muted text-xs mt-1">' + esc(t('irrigation.depletion')) + ': <strong class="an-mono">' + esc(num(td.depletionMm)) + ' mm</strong> / RAW <strong class="an-mono">' + esc(num(td.rawMm)) + ' mm</strong> / TAW <strong class="an-mono">' + esc(num(td.tawMm)) + ' mm</strong></div>' +
        '<p class="an-muted text-xs mt-1">' + esc(t('irr.gaugeHint')) + '</p>' +
      '</div></div>';
  }

  function todayCard(r) {
    var td = r.today, tone = td.decision === 'irrigate' ? 'warn' : td.decision === 'delay_for_rain' ? 'info' : 'ok';
    var reasons = (td.reasons || []).map(function (x) { return codeText('reason.', x); });
    return ui.card({
      title: t('irrigation.today'), subtitle: U.formatDate(td.date) + ' · ' + t('irrigation.nextCheck') + ': ' + U.formatDate(td.nextCheckDate),
      actionsHtml: ui.badge(t('irrigation.decision.' + td.decision), tone),
      html: '<div class="an-grid an-grid-4 mb-2">' +
        ui.statTile({ label: t('irrigation.eto'), value: num(td.etoMmDay), icon: 'sun' }) +
        ui.statTile({ label: t('irrigation.kc'), value: num(td.kc, 2), hint: AN.i18n.has('calendar.stage.' + td.stage) ? t('calendar.stage.' + td.stage) : td.stage, icon: 'sprout' }) +
        ui.statTile({ label: t('irrigation.etc'), value: num(td.etcMmDay), icon: 'drop', tone: 'water' }) +
        ui.statTile({ label: t('irrigation.depth'), value: num(td.depthMm) + ' ' + t('common.mm'), hint: num(td.litres, 0) + ' ' + t('common.litres'), icon: 'drop', tone: 'water' }) +
        (td.grossDepthMm > 0 ? ui.statTile({ label: t('irr.pump'), value: num(td.grossLitres, 0) + ' ' + t('common.litres'), hint: t('irr.pumpHint', { mm: num(td.grossDepthMm) }), icon: 'power', tone: 'water' }) : '') + '</div>' +
        tankHtml(td) + ui.reasoningList(reasons, t('irrigation.reasons'))
    });
  }

  function strategyTable(r) {
    var rows = r.strategies || [];
    var tbl = ui.table({
      caption: t('irrigation.strategies'),
      columns: [
        { key: 'id', label: t('irrigation.strategies'), render: function (x) { return '<span style="color:' + (STRAT_COLORS[x.id] ? 'var(--chart-' + STRAT_COLORS[x.id] + ')' : 'inherit') + '" aria-hidden="true">■</span> ' + esc(t('irrigation.strategy.' + x.id)); } },
        { key: 'totalIrrigationMm', label: t('irrigation.totalMm'), align: 'right', render: function (x) { return esc(num(x.totalIrrigationMm)) + '<div class="an-muted text-xs">' + esc(num(x.litres, 0)) + ' ' + esc(t('common.litres')) + (x.grossLitres ? '<br>' + esc(t('irr.toPump', { n: num(x.grossLitres, 0) })) : '') + '</div>'; } },
        { key: 'events', label: t('irrigation.events'), align: 'right', render: function (x) { return esc(num(x.events, 0)); } },
        { key: 'stressDays', label: t('irrigation.stressDays'), align: 'right', render: function (x) { return x.stressDays > 0 ? ui.badge(num(x.stressDays, 0), 'warn') : esc(num(x.stressDays, 0)); } },
        { key: 'deepPercolationMm', label: t('irrigation.deepPerc'), align: 'right', render: function (x) { return esc(num(x.deepPercolationMm)); } }
      ],
      rows: rows
    });
    var cmp = r.comparison || {}, pct = Number(cmp.vsFixedPct) || 0;
    var cmpText = pct > 0 ? t('irrigation.saves', { pct: num(pct) }) : pct < 0 ? t('irrigation.uses', { pct: num(Math.abs(pct)) }) : t('irr.sameAsFixed');
    var by = {}; rows.forEach(function (x) { by[x.id] = x; });
    var warn = '';
    if (by.weather_aware) {
      var worse = ['fixed', 'threshold'].filter(function (k) { return by[k] && by.weather_aware.stressDays > by[k].stressDays; });
      if (worse.length) {
        warn = '<div class="an-banner an-banner-sample mt-2" role="note">' + ui.icon('alert') + '<div>' + worse.map(function (k) {
          return esc(t('irr.moreStress', { s: t('irrigation.strategy.' + k), a: by.weather_aware.stressDays, b: by[k].stressDays }));
        }).join('<br>') + '</div></div>';
      }
    }
    return ui.card({
      title: t('irrigation.strategies'), subtitle: cmpText,
      html: tbl + '<div class="mt-2 flex flex-wrap gap-2 items-center">' + ui.badge(cmp.label || LABEL_EXACT, 'info') +
        '<span class="an-muted text-xs">' + esc(t('irrigation.simulatedNote')) + '</span></div>' + warn
    });
  }

  function resultHtml(env) {
    var r = env.data;
    var assumptions = (r.assumptions || []).map(function (x) { return codeText('assume.', x); });
    var missing = (r.missingInputs || []).map(function (k) { return AN.i18n.has('irr.missing.' + k) ? t('irr.missing.' + k) : k; });
    return ui.sampleBanner(env.meta) +
      todayCard(r) + '<div class="mt-3"></div>' +
      '<div class="an-grid an-grid-2">' + strategyTable(r) + ui.card({ title: t('irrigation.chartTitle'), html: '<div id="irr-chart" aria-label="' + esc(t('irrigation.chartTitle')) + '"></div>' }) + '</div>' +
      '<div class="mt-3"></div>' +
      ui.card({
        html: ui.assumptionsList(assumptions, t('irrigation.assumptions')) + ui.missingInfoList(missing, t('irrigation.missingInputs')) +
          '<div class="mt-2 flex flex-wrap items-center gap-2">' + ui.sourceTag(t('irrigation.weatherSource') + ': ' + (r.weatherSource || '-')) +
          '<span class="an-muted text-xs">' + esc(t('disclaimer.notAgronomic')) + '</span></div>'
      });
  }

  function drawChart(el, r) {
    var host = el.querySelector && el.querySelector('#irr-chart');
    if (!host || !AN.charts || !r.strategies || !r.strategies.length) return;
    var th = AN.charts.theme();
    var labels = r.strategies[0].series.map(function (p) { return U.formatDate(p.date, { day: 'numeric', month: 'short' }); });
    var datasets = r.strategies.map(function (s) {
      return { label: t('irrigation.strategy.' + s.id), color: th.palette[STRAT_COLORS[s.id] - 1], data: s.series.map(function (p) { return p.depletionMm; }) };
    });
    datasets.push({ label: 'RAW (' + t('common.mm') + ')', color: th.palette[3], data: labels.map(function () { return r.today.rawMm; }) });
    S.chart = AN.charts.line(host, { labels: labels, datasets: datasets, yTitle: t('irrigation.depletion'), ariaLabel: t('irrigation.chartTitle') });
    if (S.chart && S.chart.data) {
      var ds = S.chart.data.datasets[S.chart.data.datasets.length - 1];
      ds.borderDash = [5, 4]; ds.pointRadius = 0; ds.borderWidth = 2;
      S.chart.update();
    }
  }

  function setForm(el, errors) { var w = el.querySelector('#irr-form'); if (w) w.innerHTML = formHtml(S.farm, S.values, errors || {}); }

  function run(el) {
    var chk = toRequest(S.values, S.farm), out = el.querySelector('#irr-result');
    if (Object.keys(chk.errors).length) { setForm(el, chk.errors); if (out) out.innerHTML = ui.errorBox(t('common.errorValidation')); return Promise.resolve(); }
    var my = ++S.token;
    if (S.chart) { AN.charts.destroy(S.chart); S.chart = null; }
    if (out) out.innerHTML = ui.loading();
    return Promise.resolve(AN.api.irrigation.recommend(chk.req)).then(function (env) {
      if (my !== S.token) return;
      out = el.querySelector('#irr-result'); if (!out) return;
      if (!env || !env.ok) { out.innerHTML = ui.errorBox(env && env.error, { retryAction: 'retry' }); return; }
      if (!env.data || !env.data.today) { out.innerHTML = ui.emptyState({ icon: 'drop', title: t('common.notAvailable') }); return; }
      out.innerHTML = resultHtml(env);
      drawChart(el, env.data);
    });
  }

  AN.views.irrigation = {
    render: function (el, params, query) {
      var farm = AN.shell && AN.shell.activeFarm ? AN.shell.activeFarm() : null;
      S.farm = farm; S.values = defaultsFromFarm(farm, query && query.planting);
      var debouncedRun = U.debounce(function () { run(el); }, 200);
      var note = !farm ? '<div class="an-banner an-banner-info">' + ui.icon('info') + '<span>' + esc(t('v4.irr.usingDefaultLoc')) + '</span></div>' : '';
      el.innerHTML = ui.pageHead({ title: t('irrigation.title'), subtitle: t('irrigation.subtitle') + (farm ? ' · ' + farm.name : '') }) +
        note + ui.card({ html: '<div id="irr-form">' + formHtml(farm, S.values, {}) + '</div>' }) +
        '<div class="mt-3" id="irr-result"></div>';
      S.unbind = U.bindActions(el, {
        calc: function () {
          var form = el.querySelector('form[data-action="calc"]');
          if (form) { var fd = U.formData(form); Object.keys(fd).forEach(function (k) { S.values[k] = fd[k]; }); }
          run(el);
        },
        retry: function () { run(el); },
        slide: function (inp) {
          var field = inp.getAttribute('data-field');
          S.values[field] = Number(inp.value);
          var form = el.querySelector('form[data-action="calc"]');
          if (form && form.elements[field]) form.elements[field].value = inp.value;
          var lbl = el.querySelector('#irr_sv_' + (field === 'soilMoisturePct' ? 'm' : field === 'fixedIntervalDays' ? 'fi' : 'fd'));
          if (lbl) lbl.textContent = inp.value + (field === 'soilMoisturePct' ? '%' : field === 'fixedIntervalDays' ? ' d' : ' mm');
          debouncedRun();
        },
        'pick-planting': function (sel) {
          var d = defaultsFromFarm(S.farm, sel.value);
          ['cropPlantingId', 'cropKey', 'sowingDate', 'areaAcres', 'soilMoisturePct', 'lastIrrigationDate'].forEach(function (k) { S.values[k] = d[k]; });
          setForm(el, {});
          run(el);
        }
      });
      if (S.values.cropKey && S.values.sowingDate) return run(el);
    },
    destroy: function () {
      S.token++;
      if (S.unbind) { S.unbind(); S.unbind = null; }
      if (S.chart) { AN.charts.destroy(S.chart); S.chart = null; }
    },
    _resultHtml: resultHtml, _formHtml: formHtml, _toRequest: toRequest, _defaults: defaultsFromFarm
  };
})(typeof window !== 'undefined' ? window : globalThis);
