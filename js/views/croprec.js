/* AgroNex AI v4 - Crop Recommendation view.
   Adds working "Use farm weather", quick presets, and honest handling of FastAPI's 7-field requirement. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui;
  function t(k, p) { return AN.i18n.t(k, p); }
  function num(n, d) { return U.formatNumber(n, { maximumFractionDigits: d == null ? 1 : d }); }

  var FIELDS = ['N', 'P', 'K', 'ph', 'temperature', 'humidity', 'rainfall'];
  var HARD = { N: [0, 500], P: [0, 500], K: [0, 700], ph: [0, 14], temperature: [-10, 60], humidity: [0, 100], rainfall: [0, 5000] };
  var TYPICAL = { N: [0, 140], P: [5, 145], K: [5, 205], ph: [3.5, 9.9], temperature: [8, 44], humidity: [14, 100], rainfall: [20, 300] };
  var OPTIONAL = { N: 1, P: 1, K: 1, ph: 1 };
  var LABEL = { N: 'crop.nitrogen', P: 'crop.phosphorus', K: 'crop.potassium', ph: 'crop.ph', temperature: 'crop.temperature', humidity: 'crop.humidity', rainfall: 'crop.rainfall' };
  var PRESETS = {
    rice: { N: 90, P: 42, K: 43, ph: 6.5, temperature: 24, humidity: 82, rainfall: 215 },
    cotton: { N: 118, P: 46, K: 20, ph: 6.9, temperature: 24, humidity: 80, rainfall: 82 },
    wheat: { N: 95, P: 50, K: 40, ph: 6.6, temperature: 18, humidity: 58, rainfall: 65 }
  };
  var S = { unbind: null, token: 0, values: {}, farm: null };

  function domain() { return (AN.engine && AN.engine.croprec && AN.engine.croprec.DOMAIN) || TYPICAL; }
  function cropName(key) {
    var c = AN.data && AN.data.cropsCatalog && AN.data.cropsCatalog[key];
    return c ? AN.tName(c.name) : key;
  }

  function formHtml(values, errors) {
    errors = errors || {};
    var dom = domain();
    var steps = { ph: 0.1, temperature: 0.1, humidity: 0.1, rainfall: 0.1 };
    var fields = FIELDS.map(function (f) {
      return ui.formField({
        id: 'cr_' + f, name: f, label: t(LABEL[f]), type: 'number', value: values[f] == null ? '' : values[f],
        required: !OPTIONAL[f], min: HARD[f][0], max: HARD[f][1], step: steps[f] || 'any',
        hint: t('cr.typical', { lo: dom[f][0], hi: dom[f][1] }) + (OPTIONAL[f] ? ' · ' + t('common.optional') : ''),
        error: errors[f], attrs: 'inputmode="decimal"'
      });
    }).join('');
    return '<form data-action="recommend" novalidate>' +
      '<div class="flex flex-wrap items-center justify-between gap-2 mb-2">' +
      '<div class="an-preset-row"><span class="text-xs font-bold an-muted">' + esc(t('v4.cr.presetTitle')) + ':</span>' +
      '<button type="button" class="an-chip" data-action="preset" data-preset="rice">' + esc(t('v4.cr.presetRice')) + '</button>' +
      '<button type="button" class="an-chip" data-action="preset" data-preset="cotton">' + esc(t('v4.cr.presetCotton')) + '</button>' +
      '<button type="button" class="an-chip" data-action="preset" data-preset="wheat">' + esc(t('v4.cr.presetWheat')) + '</button></div></div>' +
      '<div class="an-grid an-grid-4">' + fields + '</div>' +
      '<p class="an-muted text-xs mb-2">' + esc(t('cr.noGuess')) + '</p>' +
      '<div class="flex flex-wrap gap-2">' +
      '<button type="submit" class="an-btn an-btn-primary">' + ui.icon('sprout') + esc(t('crop.recommend')) + '</button>' +
      '<button type="button" class="an-btn" data-action="farmsoil">' + ui.icon('farm') + esc(t('crop.useFarmSoil')) + '</button>' +
      '<button type="button" class="an-btn" data-action="farmweather">' + ui.icon('cloud') + esc(t('crop.useFarmWeather')) + '</button>' +
      '<button type="button" class="an-btn an-btn-ghost" data-action="clear">' + esc(t('common.reset')) + '</button></div></form>';
  }

  function validate(values) {
    var errors = {}, input = {};
    FIELDS.forEach(function (f) {
      var raw = values[f];
      if (raw === '' || raw === null || raw === undefined) {
        if (!OPTIONAL[f]) errors[f] = t('crop.invalidInput', { field: t(LABEL[f]) });
        return;
      }
      var n = Number(raw);
      if (!isFinite(n)) { errors[f] = t('crop.invalidInput', { field: t(LABEL[f]) }); return; }
      if (n < HARD[f][0] || n > HARD[f][1]) { errors[f] = t('cr.outOfBounds', { lo: HARD[f][0], hi: HARD[f][1] }); return; }
      input[f] = n;
    });
    return { input: input, errors: errors };
  }

  function chips(reasons) {
    return (reasons || []).map(function (r) {
      var tone = r.fit >= 1 ? 'ok' : r.fit >= 0.5 ? 'warn' : 'bad';
      var rng = r.idealRange ? num(r.idealRange[0]) + '–' + num(r.idealRange[1]) : '';
      return '<span class="an-badge an-badge-' + tone + '" title="' + esc(t('crop.idealRange') + ': ' + rng) + '">' +
        esc(t(LABEL[r.feature] || r.feature)) + ': ' + esc(num(r.value)) + ' (' + esc(rng) + ')</span>';
    }).join(' ');
  }

  function warnText(w) {
    var m = /^(.+)_(low|high)$/.exec(String(w));
    return (m && LABEL[m[1]]) ? t('cr.warn.' + m[2], { field: t(LABEL[m[1]]) }) : String(w);
  }

  function rankCard(r, i) {
    var lvl = r.suitability === 'good' ? '' : r.suitability === 'fair' ? 'medium' : 'low';
    var pct = Math.max(0, Math.min(100, Math.round((r.score || 0) * 100)));
    var tone = r.suitability === 'good' ? 'ok' : r.suitability === 'fair' ? 'warn' : 'bad';
    return '<li class="an-card an-card-tight mb-2" style="list-style:none">' +
      '<div class="flex flex-wrap items-center justify-between gap-2"><h3><span class="an-muted">#' + (i + 1) + '</span> ' + esc(cropName(r.cropKey)) + '</h3>' +
      '<div class="flex gap-1">' + (i === 0 ? ui.badge(t('crop.topPick'), 'info') : '') + ui.badge(t('crop.suitability.' + r.suitability), tone) + '</div></div>' +
      '<div class="an-meter"><div class="an-meter-top"><span>' + esc(t('crop.score')) + '</span><strong class="an-mono">' + pct + '%</strong></div>' +
      '<div class="an-meter-track"><div class="an-meter-fill ' + lvl + '" style="width:' + pct + '%"></div></div></div>' +
      '<div class="flex flex-wrap gap-1 mt-1">' + chips(r.reasons) + '</div>' +
      ((r.warnings || []).length ? '<ul class="an-list text-xs mt-1">' + r.warnings.map(function (w) { return '<li>' + esc(warnText(w)) + '</li>'; }).join('') + '</ul>' : '') + '</li>';
  }

  function inputWarningList(arr) {
    if (!arr || !arr.length) return '';
    var lis = arr.map(function (w) {
      var f = LABEL[w.feature] ? t(LABEL[w.feature]) : w.feature;
      if (w.code === 'missing') return '<li>' + esc(t('cr.iw.missing', { field: f })) + '</li>';
      return '<li>' + esc(t('cr.iw.out', { field: f, value: num(w.value), lo: w.domain ? w.domain[0] : '', hi: w.domain ? w.domain[1] : '' })) + '</li>';
    }).join('');
    return '<div class="an-banner an-banner-sample" role="note">' + ui.icon('alert') + '<div><strong>' + esc(t('crop.inputWarnings')) + '</strong><ul class="an-list">' + lis + '</ul></div></div>';
  }

  function resultHtml(env) {
    var d = env.data, meta = env.meta || {};
    var sample = meta.isSample || (d.model && d.model.isMock);
    var ranked = (d.ranked || []).slice(0, 5);
    return ui.sampleBanner(sample ? { isSample: true, source: meta.source || 'mock' } : meta) +
      inputWarningList(d.inputWarnings) +
      ui.card({
        title: t('crop.results'),
        subtitle: d.model ? t('disease.model') + ': ' + (d.model.isMock ? t('crop.modelRuleBased') : d.model.name + ' ' + (d.model.version || '')) : '',
        html: ranked.length ? '<ol class="an-list-plain">' + ranked.map(rankCard).join('') + '</ol>' : ui.emptyState({ icon: 'sprout', title: t('common.notAvailable') }),
        footerHtml: '<p class="an-muted text-xs">' + esc(t('crop.disclaimer')) + '</p>'
      });
  }

  function readForm(el) {
    var form = el.querySelector('form[data-action="recommend"]');
    if (form) { var fd = U.formData(form); FIELDS.forEach(function (f) { S.values[f] = fd[f]; }); }
  }
  function redraw(el, errors) { var w = el.querySelector('#cr-form'); if (w) w.innerHTML = formHtml(S.values, errors); }

  function run(el, forceLocal) {
    readForm(el);
    var chk = validate(S.values), out = el.querySelector('#cr-result');
    if (Object.keys(chk.errors).length) { redraw(el, chk.errors); if (out) out.innerHTML = ui.errorBox(t('common.errorValidation')); return Promise.resolve(); }
    redraw(el, {});
    // Handle backend 7-field requirement cleanly without guessing soil values
    var missingSoil = Object.keys(OPTIONAL).some(function (k) { return !(k in chk.input); });
    if (!forceLocal && missingSoil && AN.http.dataMode() === 'remote') {
      if (out) {
        out.innerHTML = '<div class="an-banner an-banner-sample" role="note">' + ui.icon('alert') +
          '<div class="flex-1"><div>' + esc(t('v4.cr.remoteAllRequired')) + '</div>' +
          '<button type="button" class="an-btn an-btn-sm mt-2" data-action="runLocal">' + esc(t('v4.cr.runLocalSim')) + '</button></div></div>';
      }
      return Promise.resolve();
    }
    var my = ++S.token;
    if (out) out.innerHTML = ui.loading();
    var call = forceLocal ? AN.api.crop.recommendLocal(chk.input) : AN.api.crop.recommend(chk.input);
    return Promise.resolve(call).then(function (env) {
      if (my !== S.token) return;
      out = el.querySelector('#cr-result'); if (!out) return;
      if (!env || !env.ok) {
        var er = env && env.error;
        if (er && er.code === 'VALIDATION' && er.field && FIELDS.indexOf(er.field) >= 0) { var e = {}; e[er.field] = ui.errorMessage(er); redraw(el, e); }
        out.innerHTML = ui.errorBox(er, { retryAction: er && er.code === 'NETWORK' ? 'retry' : null });
        return;
      }
      out.innerHTML = resultHtml(env);
    });
  }

  AN.views.croprec = {
    render: function (el) {
      S.farm = AN.shell && AN.shell.activeFarm ? AN.shell.activeFarm() : null;
      S.values = {};
      el.innerHTML = ui.pageHead({ title: t('crop.title'), subtitle: t('crop.subtitle') }) +
        ui.card({ html: '<div id="cr-form">' + formHtml(S.values, {}) + '</div>' }) +
        '<div class="mt-3" id="cr-result" aria-live="polite"></div>';
      S.unbind = U.bindActions(el, {
        recommend: function () { run(el, false); },
        retry: function () { run(el, false); },
        runLocal: function () { run(el, true); },
        preset: function (b) { S.values = U.deepClone(PRESETS[b.getAttribute('data-preset')] || PRESETS.rice); redraw(el, {}); run(el, false); },
        clear: function () { S.values = {}; redraw(el, {}); var o = el.querySelector('#cr-result'); if (o) o.innerHTML = ''; },
        farmsoil: function () {
          readForm(el);
          var st = S.farm && S.farm.soilTest;
          if (!st) { ui.toast(t('cr.noSoilTest'), 'warn'); return; }
          ['N', 'P', 'K', 'ph'].forEach(function (k) { if (st[k] !== undefined && st[k] !== null) S.values[k] = st[k]; });
          redraw(el, {});
          ui.toast(t('cr.soilFilled', { date: st.testedOn ? U.formatDate(st.testedOn) : '-' }), 'success');
        },
        farmweather: function () {
          readForm(el);
          var loc = S.farm || AN.config.DEFAULT_LOCATION;
          AN.api.weather.get({ lat: loc.lat, lon: loc.lon }).then(function (env) {
            if (!env || !env.ok || !env.data) { ui.toast(t('weather.unavailable'), 'error'); return; }
            var w = env.data, cur = w.current || {}, daily = w.daily || [];
            var avgT = daily.length ? daily.reduce(function (a, d) { return a + (d.tmax + d.tmin) / 2; }, 0) / daily.length : cur.temp;
            var rainSum = daily.reduce(function (a, d) { return a + (d.rainMm || 0); }, 0);
            if (isFinite(avgT)) S.values.temperature = U.round(avgT, 1);
            if (isFinite(cur.humidity)) S.values.humidity = U.round(cur.humidity, 0);
            // Scale 7-day rain gently or use observed 7-day sum with clear note
            S.values.rainfall = Math.max(20, U.round(rainSum * 4, 0));
            redraw(el, {});
            ui.toast(t('v4.cr.weatherFilled'), 'success');
          });
        }
      });
    },
    destroy: function () { S.token++; if (S.unbind) { S.unbind(); S.unbind = null; } },
    _resultHtml: resultHtml, _formHtml: formHtml, _validate: validate
  };
})(typeof window !== 'undefined' ? window : globalThis);
