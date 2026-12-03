/* AgroNex AI - Irrigation planner view.
   Data: AgroNex.api.irrigation.recommend(IrrigationRequest) -> Envelope<IrrigationResult>.
   Results are a SIMULATED ESTIMATE (never "measured savings"). */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui;
  function t(k, p) { return AN.i18n.t(k, p); }
  function num(n, d) { return U.formatNumber(n, { maximumFractionDigits: d == null ? 1 : d }); }

  var SOILS = ['black', 'red', 'alluvial', 'sandy', 'loam', 'clay_loam'];
  var METHODS = ['drip', 'sprinkler', 'flood'];
  var STRAT_COLORS = { fixed: '#F59E0B', threshold: '#60a5fa', weather_aware: '#34d399' };
  var LABEL_EXACT = 'simulated estimate, not measured savings';
  var S = { unbind: null, chart: null, token: 0, farm: null, values: null, errors: {}, el: null };

  function cropName(key) {
    var c = AN.data && AN.data.cropsCatalog && AN.data.cropsCatalog[key];
    return c ? AN.tName(c.name) : key;
  }
  function cropOptions() {
    var cat = (AN.data && AN.data.cropsCatalog) || {};
    return Object.keys(cat).map(function (k) { return { value: k, label: AN.tName(cat[k].name) }; })
      .sort(function (a, b) { return a.label.localeCompare(b.label); });
  }

  /** Translate item {code,text,params} via prefix+code, falling back to the engine's English text. */
  function codeText(prefix, item) {
    if (item === null || item === undefined) return '';
    if (typeof item === 'string') return item;
    var k = prefix + item.code;
    return item.code && AN.i18n.has(k) ? t(k, item.params) : (item.text || item.code || '');
  }

  function defaultsFromFarm(farm, plantingId) {
    var v = { cropPlantingId: '', cropKey: '', sowingDate: '', soilType: 'loam', areaAcres: '', method: 'drip',
      soilMoisturePct: '', lastIrrigationDate: '', horizonDays: 7, fixedIntervalDays: 4, fixedDepthMm: 40 };
    if (!farm) return v;
    v.soilType = farm.soilType || v.soilType; v.method = farm.irrigationMethod || v.method; v.areaAcres = farm.areaAcres != null ? farm.areaAcres : '';
    var crops = farm.crops || [];
    var p = crops.filter(function (c) { return c.id === plantingId; })[0] || crops.filter(function (c) { return c.status === 'growing'; })[0] || crops[0];
    if (p) {
      v.cropPlantingId = p.id; v.cropKey = p.cropKey; v.sowingDate = p.sowingDate || '';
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
    var picker = farm && (farm.crops || []).length ? ui.formField({ id: 'irr_planting', name: 'cropPlantingId', label: t('calendar.selectCrop'), type: 'select', value: v.cropPlantingId, options: plantingOptions(farm),
      attrs: 'data-action="pick-planting"' }) : '';
    return '<form data-action="calc" novalidate>' + picker +
      '<div class="an-grid an-grid-3">' +
      f({ name: 'cropKey', label: t('irrigation.crop'), type: 'select', required: true, value: v.cropKey, options: [{ value: '', label: '—' }].concat(cropOptions()) }) +
      f({ name: 'sowingDate', label: t('irrigation.sowingDate'), type: 'date', required: true, value: v.sowingDate }) +
      f({ name: 'soilType', label: t('irrigation.soilType'), type: 'select', required: true, value: v.soilType, options: soilOpts }) +
      f({ name: 'areaAcres', label: t('irrigation.area'), type: 'number', required: true, value: v.areaAcres, min: 0.1, step: 'any' }) +
      f({ name: 'method', label: t('irrigation.method'), type: 'select', value: v.method, options: methodOpts }) +
      f({ name: 'soilMoisturePct', label: t('irrigation.soilMoisture') + ' (' + t('common.optional') + ')', type: 'number', value: v.soilMoisturePct, min: 0, max: 100, step: 'any', hint: t('irr.moistureHint') }) +
      f({ name: 'lastIrrigationDate', label: t('irrigation.lastIrrigation') + ' (' + t('common.optional') + ')', type: 'date', value: v.lastIrrigationDate }) +
      f({ name: 'horizonDays', label: t('irrigation.horizon'), type: 'number', value: v.horizonDays, min: 1, max: 7, step: 1 }) +
      f({ name: 'fixedIntervalDays', label: t('irrigation.fixedInterval'), type: 'number', value: v.fixedIntervalDays, min: 1, max: 30, step: 1 }) +
      f({ name: 'fixedDepthMm', label: t('irrigation.fixedDepth'), type: 'number', value: v.fixedDepthMm, min: 1, max: 200, step: 'any' }) +
      '</div><button type="submit" class="an-btn an-btn-primary">' + ui.icon('drop') + esc(t('irrigation.calculate')) + '</button></form>';
  }

  function optNum(x) { return x === '' || x === null || x === undefined ? undefined : Number(x); }

  /** Validate raw form values -> {req, errors}. */
  function toRequest(v, farm) {
    var e = {}, bad = function (k) { e[k] = t('irr.err.' + k); };
    if (!v.cropKey) bad('cropKey');
    if (!U.parseISO(v.sowingDate)) bad('sowingDate');
    var area = Number(v.areaAcres);
    if (v.areaAcres === '' || !isFinite(area) || area <= 0) bad('areaAcres');
    var sm = optNum(v.soilMoisturePct);
    if (sm !== undefined && (!isFinite(sm) || sm < 0 || sm > 100)) bad('soilMoisturePct');
    var hz = Number(v.horizonDays); if (!isFinite(hz) || hz < 1 || hz > 7) bad('horizonDays');
    var fi = Number(v.fixedIntervalDays); if (!isFinite(fi) || fi < 1 || fi > 30) bad('fixedIntervalDays');
    var fd = Number(v.fixedDepthMm); if (!isFinite(fd) || fd < 1 || fd > 200) bad('fixedDepthMm');
    if (v.lastIrrigationDate && !U.parseISO(v.lastIrrigationDate)) bad('lastIrrigationDate');
    if (Object.keys(e).length) return { errors: e };
    var req = {
      farmId: farm ? farm.id : undefined, cropPlantingId: v.cropPlantingId || undefined,
      cropKey: v.cropKey, sowingDate: v.sowingDate, soilType: v.soilType, areaAcres: area, method: v.method,
      lat: farm ? farm.lat : undefined, lon: farm ? farm.lon : undefined,
      horizonDays: Math.round(hz), fixedIntervalDays: Math.round(fi), fixedDepthMm: fd
    };
    if (sm !== undefined) req.soilMoisturePct = sm;
    if (v.lastIrrigationDate) req.lastIrrigationDate = v.lastIrrigationDate;
    return { req: req, errors: {} };
  }

  function gauge(today) {
    var taw = Math.max(today.tawMm || 0, 0.0001), dep = Math.max(0, Math.min(today.depletionMm || 0, taw));
    var rawPct = Math.min(100, (today.rawMm / taw) * 100), depPct = (dep / taw) * 100;
    var over = dep > today.rawMm;
    var label = t('irrigation.depletion') + ': ' + num(today.depletionMm) + ' / RAW ' + num(today.rawMm) + ' / TAW ' + num(today.tawMm);
    return '<div class="an-meter" style="margin-top:.75rem"><div class="an-meter-top"><span>' + esc(t('irrigation.depletion')) + '</span><strong>' + esc(num(today.depletionMm)) + ' ' + esc(t('common.mm')) + '</strong></div>' +
      '<div class="an-meter-track" style="position:relative;height:.9rem" role="meter" aria-valuemin="0" aria-valuemax="' + esc(String(Math.round(taw * 10) / 10)) + '" aria-valuenow="' + esc(String(Math.round(dep * 10) / 10)) + '" aria-label="' + esc(label) + '">' +
      '<div class="an-meter-fill ' + (over ? 'low' : '') + '" style="width:' + depPct.toFixed(1) + '%"></div>' +
      '<div style="position:absolute;top:-2px;bottom:-2px;left:' + rawPct.toFixed(1) + '%;width:2px;background:var(--accent)" aria-hidden="true"></div></div>' +
      '<div class="an-meter-top" style="margin-top:.2rem"><span class="an-muted">0</span><span class="an-muted">RAW ' + esc(num(today.rawMm)) + '</span><span class="an-muted">TAW ' + esc(num(today.tawMm)) + '</span></div>' +
      '<div class="an-muted text-sm">' + esc(t('irr.gaugeHint')) + '</div></div>';
  }

  function todayCard(r) {
    var td = r.today, tone = td.decision === 'irrigate' ? 'warn' : td.decision === 'delay_for_rain' ? 'info' : 'ok';
    var reasons = (td.reasons || []).map(function (x) { return codeText('reason.', x); });
    var tiles = '<div class="an-grid an-grid-4 mt-3">' +
      ui.statTile({ label: t('irrigation.eto'), value: num(td.etoMmDay) }) +
      ui.statTile({ label: t('irrigation.kc'), value: num(td.kc, 2), hint: t('irrigation.stage') + ': ' + (AN.i18n.has('calendar.stage.' + td.stage) ? t('calendar.stage.' + td.stage) : td.stage) }) +
      ui.statTile({ label: t('irrigation.etc'), value: num(td.etcMmDay) }) +
      ui.statTile({ label: t('irrigation.depth'), value: num(td.depthMm) + ' ' + t('common.mm'), hint: num(td.litres, 0) + ' ' + t('common.litres') }) + '</div>';
    return ui.card({
      title: t('irrigation.today'), subtitle: U.formatDate(td.date),
      actionsHtml: ui.badge(t('irrigation.decision.' + td.decision), tone),
      html: '<p class="text-lg font-semibold">' + esc(t('irrigation.decision.' + td.decision)) + '</p>' +
        '<p class="an-muted">' + esc(t('irrigation.nextCheck')) + ': ' + esc(U.formatDate(td.nextCheckDate)) + '</p>' + tiles + gauge(td) +
        ui.reasoningList(reasons, t('irrigation.reasons'))
    });
  }

  function strategyTable(r) {
    var rows = r.strategies || [];
    var tbl = ui.table({
      caption: t('irrigation.strategies'),
      columns: [
        { key: 'id', label: t('irrigation.strategies'), render: function (x) { return '<span style="color:' + (STRAT_COLORS[x.id] || 'inherit') + '" aria-hidden="true">●</span> ' + esc(t('irrigation.strategy.' + x.id)); } },
        { key: 'totalIrrigationMm', label: t('irrigation.totalMm'), align: 'right', render: function (x) { return esc(num(x.totalIrrigationMm)) + '<div class="an-muted text-xs">' + esc(num(x.litres, 0)) + ' ' + esc(t('common.litres')) + '</div>'; } },
        { key: 'events', label: t('irrigation.events'), align: 'right', render: function (x) { return esc(num(x.events, 0)); } },
        { key: 'stressDays', label: t('irrigation.stressDays'), align: 'right', render: function (x) { return x.stressDays > 0 ? ui.badge(num(x.stressDays, 0), 'warn') : esc(num(x.stressDays, 0)); } },
        { key: 'deepPercolationMm', label: t('irrigation.deepPerc'), align: 'right', render: function (x) { return esc(num(x.deepPercolationMm)); } }
      ],
      rows: rows
    });
    var cmp = r.comparison || {}, pct = Number(cmp.vsFixedPct) || 0;
    var cmpText = pct > 0 ? t('irrigation.saves', { pct: num(pct) }) : pct < 0 ? t('irrigation.uses', { pct: num(Math.abs(pct)) }) : t('irr.sameAsFixed');
    // Honesty: weather_aware must not hide that it can leave more stress days than the alternatives.
    var by = {}; rows.forEach(function (x) { by[x.id] = x; });
    var warn = '';
    if (by.weather_aware) {
      var worse = ['fixed', 'threshold'].filter(function (k) { return by[k] && by.weather_aware.stressDays > by[k].stressDays; });
      if (worse.length) {
        warn = '<div class="an-banner an-banner-sample" role="note">' + ui.icon('alert') + '<div>' + worse.map(function (k) {
          return esc(t('irr.moreStress', { s: t('irrigation.strategy.' + k), a: by.weather_aware.stressDays, b: by[k].stressDays }));
        }).join('<br>') + '</div></div>';
      }
    }
    return ui.card({
      title: t('irrigation.strategies'), subtitle: t('irrigation.comparison') + ': ' + cmpText,
      html: tbl + '<div class="mt-3"><span class="an-badge an-badge-info" data-testid="sim-label">' + esc(cmp.label || LABEL_EXACT) + '</span> ' +
        '<span class="an-muted text-sm">' + esc(t('irrigation.simulatedNote')) + '</span></div>' + '<div class="mt-3">' + warn + '</div>'
    });
  }

  function resultHtml(env) {
    var r = env.data;
    var assumptions = (r.assumptions || []).map(function (x) { return codeText('assume.', x); });
    var missing = (r.missingInputs || []).map(function (k) { return AN.i18n.has('irr.missing.' + k) ? t('irr.missing.' + k) : k; });
    var fb = r.weatherSource === 'fallback';
    return ui.sampleBanner(env.meta) +
      (fb ? '<div class="an-banner an-banner-sample" role="note">' + ui.icon('info') + '<div>' + esc(t('disclaimer.fallbackWeather')) + '</div></div>' : '') +
      todayCard(r) + '<div class="mt-4"></div>' + strategyTable(r) + '<div class="mt-4"></div>' +
      ui.card({ title: t('irrigation.chartTitle'), html: '<div id="irr-chart" aria-label="' + esc(t('irrigation.chartTitle')) + '"></div>' }) + '<div class="mt-4"></div>' +
      ui.card({
        html: ui.assumptionsList(assumptions, t('irrigation.assumptions')) + ui.missingInfoList(missing, t('irrigation.missingInputs')) +
          '<div class="mt-3">' + ui.sourceTag(t('irrigation.weatherSource') + ': ' + (r.weatherSource || '-')) + '</div>' +
          '<p class="an-muted text-sm mt-2">' + esc(t('disclaimer.notAgronomic')) + '</p>'
      });
  }

  function drawChart(el, r) {
    var host = el.querySelector && el.querySelector('#irr-chart');
    if (!host || !AN.charts || !r.strategies || !r.strategies.length) return;
    var labels = r.strategies[0].series.map(function (p) { return U.formatDate(p.date, { day: 'numeric', month: 'short' }); });
    var datasets = r.strategies.map(function (s) {
      return { label: t('irrigation.strategy.' + s.id), color: STRAT_COLORS[s.id], data: s.series.map(function (p) { return p.depletionMm; }) };
    });
    datasets.push({ label: 'RAW (' + t('common.mm') + ')', color: '#f87171', data: labels.map(function () { return r.today.rawMm; }) });
    S.chart = AN.charts.line(host, { labels: labels, datasets: datasets, yTitle: t('irrigation.depletion'), ariaLabel: t('irrigation.chartTitle') });
    if (S.chart && S.chart.data) {
      var ds = S.chart.data.datasets[S.chart.data.datasets.length - 1];
      ds.borderDash = [6, 4]; ds.pointRadius = 0;
      S.chart.update();
    }
  }

  function setForm(el, errors) {
    var w = el.querySelector('#irr-form');
    if (w) { w.innerHTML = formHtml(S.farm, S.values, errors || {}); AN.i18n.applyDom(w); }
  }

  function run(el) {
    var form = el.querySelector('form[data-action="calc"]');
    if (form) { var fd = U.formData(form); Object.keys(fd).forEach(function (k) { S.values[k] = fd[k]; }); }
    var chk = toRequest(S.values, S.farm);
    var out = el.querySelector('#irr-result');
    if (Object.keys(chk.errors).length) {
      setForm(el, chk.errors);
      if (out) out.innerHTML = ui.errorBox(t('common.errorValidation'));
      return Promise.resolve();
    }
    setForm(el, {});
    var my = ++S.token;
    if (S.chart) { AN.charts.destroy(S.chart); S.chart = null; }
    if (out) out.innerHTML = ui.loading();
    return Promise.resolve(AN.api.irrigation.recommend(chk.req)).then(function (env) {
      if (my !== S.token) return;
      out = el.querySelector('#irr-result');
      if (!out) return;
      if (!env || !env.ok) {
        var er = env && env.error;
        if (er && er.code === 'VALIDATION' && er.field && S.values.hasOwnProperty(er.field)) { var e = {}; e[er.field] = ui.errorMessage(er); setForm(el, e); }
        out.innerHTML = ui.errorBox(er, { retryAction: er && er.code === 'NETWORK' ? 'retry' : null });
        return;
      }
      if (!env.data || !env.data.today) { out.innerHTML = ui.emptyState({ icon: 'drop', title: t('common.notAvailable') }); return; }
      out.innerHTML = resultHtml(env);
      drawChart(el, env.data);
      AN.i18n.applyDom(out);
    });
  }

  AN.views.irrigation = {
    render: function (el, params, query) {
      var farm = AN.shell && AN.shell.activeFarm ? AN.shell.activeFarm() : null;
      S.el = el; S.farm = farm; S.errors = {};
      S.values = defaultsFromFarm(farm, query && query.planting);
      var head = '<h1 class="text-2xl font-bold">' + esc(t('irrigation.title')) + '</h1><p class="an-muted mb-3">' + esc(t('irrigation.subtitle')) + '</p>';
      if (!farm) {
        el.innerHTML = head + '<div class="an-banner an-banner-info" role="note">' + ui.icon('info') + '<div>' + esc(t('irr.noFarm')) + '</div></div>';
      } else {
        el.innerHTML = head + '<p class="an-muted text-sm mb-3">' + esc(t('common.farm')) + ': <strong>' + esc(farm.name) + '</strong></p>';
      }
      el.innerHTML += ui.card({ html: '<div id="irr-form">' + formHtml(farm, S.values, {}) + '</div>' }) + '<div class="mt-4" id="irr-result"></div>';
      S.unbind = U.bindActions(el, {
        calc: function () { run(el); },
        retry: function () { run(el); },
        'pick-planting': function (sel) {
          var form = el.querySelector('form[data-action="calc"]');
          if (form) { var fd = U.formData(form); Object.keys(fd).forEach(function (k) { S.values[k] = fd[k]; }); }
          var d = defaultsFromFarm(S.farm, sel.value);
          ['cropPlantingId', 'cropKey', 'sowingDate', 'areaAcres', 'soilMoisturePct', 'lastIrrigationDate'].forEach(function (k) { S.values[k] = d[k]; });
          setForm(el, {});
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
