/* AgroNex AI - Crop recommendation view.
   Data: AgroNex.api.crop.recommend({N,P,K,ph,temperature,humidity,rainfall}) -> Envelope<CropRecommendation>.
   Output is a SAMPLE (stand-in model): always shown with a sample banner while meta.isSample / model.isMock. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui;
  function t(k, p) { return AN.i18n.t(k, p); }
  function num(n, d) { return U.formatNumber(n, { maximumFractionDigits: d == null ? 1 : d }); }

  var FIELDS = ['N', 'P', 'K', 'ph', 'temperature', 'humidity', 'rainfall'];
  // Hard bounds (physically impossible outside) and typical ranges (soft warning via engine inputWarnings).
  var HARD = { N: [0, 500], P: [0, 500], K: [0, 700], ph: [0, 14], temperature: [-10, 60], humidity: [0, 100], rainfall: [0, 5000] };
  var TYPICAL = { N: [0, 140], P: [5, 145], K: [5, 205], ph: [3.5, 9.9], temperature: [8, 44], humidity: [14, 100], rainfall: [20, 300] };
  var OPTIONAL = { N: 1, P: 1, K: 1, ph: 1 }; // soil-test values: never guessed when missing
  var LABEL = { N: 'crop.nitrogen', P: 'crop.phosphorus', K: 'crop.potassium', ph: 'crop.ph', temperature: 'crop.temperature', humidity: 'crop.humidity', rainfall: 'crop.rainfall' };
  var EXAMPLE = { N: 90, P: 42, K: 43, ph: 6.5, temperature: 21, humidity: 82, rainfall: 203 };
  var S = { unbind: null, token: 0, values: {}, farm: null };

  function domain() {
    var d = AN.engine && AN.engine.croprec && AN.engine.croprec.DOMAIN;
    return d || TYPICAL;
  }
  function cropName(key) {
    var c = AN.data && AN.data.cropsCatalog && AN.data.cropsCatalog[key];
    return c ? AN.tName(c.name) : key;
  }

  function formHtml(values, errors) {
    errors = errors || {}; var dom = domain();
    var steps = { ph: 0.1, temperature: 0.1, humidity: 0.1, rainfall: 0.1 };
    var fields = FIELDS.map(function (f) {
      return ui.formField({
        id: 'cr_' + f, name: f, label: t(LABEL[f]), type: 'number', value: values[f] == null ? '' : values[f],
        required: !OPTIONAL[f], min: HARD[f][0], max: HARD[f][1], step: steps[f] || 'any',
        hint: t('cr.help.' + f) + ' · ' + t('cr.typical', { lo: dom[f][0], hi: dom[f][1] }) + (OPTIONAL[f] ? ' · ' + t('common.optional') : ''),
        error: errors[f], attrs: 'inputmode="decimal"'
      });
    }).join('');
    return '<form data-action="recommend" novalidate><div class="an-grid an-grid-3">' + fields + '</div>' +
      '<p class="an-muted text-sm mb-3">' + esc(t('cr.noGuess')) + '</p>' +
      '<div class="flex flex-wrap gap-2">' +
      '<button type="submit" class="an-btn an-btn-primary">' + ui.icon('sprout') + esc(t('crop.recommend')) + '</button>' +
      '<button type="button" class="an-btn" data-action="example">' + esc(t('cr.loadExample')) + '</button>' +
      '<button type="button" class="an-btn" data-action="farmsoil">' + ui.icon('farm') + esc(t('crop.useFarmSoil')) + '</button>' +
      '<button type="button" class="an-btn an-btn-ghost" data-action="clear">' + esc(t('common.reset')) + '</button></div></form>';
  }

  /** values (strings) -> {input, errors}. */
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
      var lab = r.fit >= 1 ? t('crop.fit.inside') : r.fit >= 0.5 ? t('crop.fit.near') : t('crop.fit.outside');
      var rng = r.idealRange ? num(r.idealRange[0]) + '–' + num(r.idealRange[1]) : '';
      return '<span class="an-badge an-badge-' + tone + '" title="' + esc(t('crop.idealRange') + ': ' + rng) + '">' + esc(t(LABEL[r.feature] || r.feature)) + ': ' +
        esc(num(r.value)) + ' → ' + esc(rng) + ' · ' + esc(lab) + '</span>';
    }).join(' ');
  }

  function warnText(w) {
    var m = /^(.+)_(low|high)$/.exec(String(w));
    if (m && LABEL[m[1]]) return t('cr.warn.' + m[2], { field: t(LABEL[m[1]]) });
    return String(w);
  }

  function rankCard(r, i) {
    var lvl = r.suitability === 'good' ? '' : r.suitability === 'fair' ? 'medium' : 'low';
    var pct = Math.max(0, Math.min(100, Math.round((r.score || 0) * 100)));
    var tone = r.suitability === 'good' ? 'ok' : r.suitability === 'fair' ? 'warn' : 'bad';
    return '<li class="an-card" style="list-style:none;padding:1rem;margin-bottom:.75rem">' +
      '<div class="flex flex-wrap items-center justify-between gap-2"><h3><span class="an-muted">#' + (i + 1) + '</span> ' + esc(cropName(r.cropKey)) + '</h3>' +
      '<div>' + (i === 0 ? ui.badge(t('crop.topPick'), 'info') + ' ' : '') + ui.badge(t('crop.suitability.' + r.suitability), tone) + '</div></div>' +
      '<div class="an-meter"><div class="an-meter-top"><span>' + esc(t('crop.score')) + '</span><strong>' + pct + '%</strong></div>' +
      '<div class="an-meter-track" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '" aria-label="' + esc(t('crop.score') + ' ' + cropName(r.cropKey)) + '">' +
      '<div class="an-meter-fill ' + lvl + '" style="width:' + pct + '%"></div></div></div>' +
      '<div class="an-section-title">' + esc(t('crop.reasons')) + '</div><div class="flex flex-wrap gap-1">' + chips(r.reasons) + '</div>' +
      ((r.warnings || []).length ? '<div class="an-section-title">' + esc(t('crop.warnings')) + '</div><ul class="an-list">' +
        r.warnings.map(function (w) { return '<li>' + esc(warnText(w)) + '</li>'; }).join('') + '</ul>' : '') + '</li>';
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
    var banner = sample ? ui.sampleBanner({ isSample: true, source: meta.source }) : ui.sampleBanner(meta);
    var ranked = (d.ranked || []).slice(0, 5);
    var missing = (d.inputWarnings || []).some(function (w) { return w.code === 'missing'; });
    return banner + inputWarningList(d.inputWarnings) +
      (missing ? '<p class="an-muted text-sm mb-2">' + esc(t('cr.noGuess')) + '</p>' : '') +
      ui.card({
        title: t('crop.results'), subtitle: d.model ? t('disease.model') + ': ' + (d.model.isMock ? t('crop.modelRuleBased') : d.model.name + ' ' + (d.model.version || '')) : '',
        html: ranked.length ? '<ol style="padding:0;margin:0">' + ranked.map(rankCard).join('') + '</ol>' : ui.emptyState({ icon: 'sprout', title: t('common.notAvailable') }),
        footerHtml: '<p class="an-muted text-sm">' + esc(d.disclaimer || t('crop.disclaimer')) + '</p><p class="an-muted text-sm">' + esc(t('crop.disclaimer')) + '</p>'
      });
  }

  function readForm(el) {
    var form = el.querySelector('form[data-action="recommend"]');
    if (form) { var fd = U.formData(form); FIELDS.forEach(function (f) { S.values[f] = fd[f]; }); }
  }
  function redraw(el, errors) {
    var w = el.querySelector('#cr-form');
    if (w) { w.innerHTML = formHtml(S.values, errors); AN.i18n.applyDom(w); }
  }

  function run(el) {
    readForm(el);
    var chk = validate(S.values), out = el.querySelector('#cr-result');
    if (Object.keys(chk.errors).length) { redraw(el, chk.errors); if (out) out.innerHTML = ui.errorBox(t('common.errorValidation')); return Promise.resolve(); }
    redraw(el, {});
    var my = ++S.token;
    if (out) out.innerHTML = ui.loading();
    return Promise.resolve(AN.api.crop.recommend(chk.input)).then(function (env) {
      if (my !== S.token) return;
      out = el.querySelector('#cr-result');
      if (!out) return;
      if (!env || !env.ok) {
        var er = env && env.error;
        if (er && er.code === 'VALIDATION' && er.field && FIELDS.indexOf(er.field) >= 0) { var e = {}; e[er.field] = ui.errorMessage(er); redraw(el, e); }
        out.innerHTML = ui.errorBox(er, { retryAction: er && er.code === 'NETWORK' ? 'retry' : null });
        return;
      }
      out.innerHTML = resultHtml(env);
      AN.i18n.applyDom(out);
    });
  }

  AN.views.croprec = {
    render: function (el) {
      S.farm = AN.shell && AN.shell.activeFarm ? AN.shell.activeFarm() : null;
      S.values = {};
      el.innerHTML = '<h1 class="text-2xl font-bold">' + esc(t('crop.title')) + '</h1><p class="an-muted mb-3">' + esc(t('crop.subtitle')) + '</p>' +
        ui.card({ html: '<div id="cr-form">' + formHtml(S.values, {}) + '</div>' }) + '<div class="mt-4" id="cr-result" aria-live="polite"></div>';
      S.unbind = U.bindActions(el, {
        recommend: function () { run(el); },
        retry: function () { run(el); },
        example: function () { S.values = U.deepClone(EXAMPLE); redraw(el, {}); },
        clear: function () { S.values = {}; redraw(el, {}); var o = el.querySelector('#cr-result'); if (o) o.innerHTML = ''; },
        farmsoil: function () {
          readForm(el);
          var st = S.farm && S.farm.soilTest;
          if (!st) { ui.toast(t('cr.noSoilTest'), 'warn'); return; }
          ['N', 'P', 'K', 'ph'].forEach(function (k) { if (st[k] !== undefined && st[k] !== null) S.values[k] = st[k]; });
          redraw(el, {});
          ui.toast(t('cr.soilFilled', { date: st.testedOn ? U.formatDate(st.testedOn) : '-' }), 'success');
        }
      });
    },
    destroy: function () { S.token++; if (S.unbind) { S.unbind(); S.unbind = null; } },
    _resultHtml: resultHtml, _formHtml: formHtml, _validate: validate
  };
})(typeof window !== 'undefined' ? window : globalThis);
