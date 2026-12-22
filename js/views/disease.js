/* AgroNex AI v4 - Leaf Disease Detection view.
   Includes instant offline sample-leaf simulation chips + real 5 MB JPG/PNG/WebP upload & drag-drop. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui;
  function t(k, p) { return AN.i18n.t(k, p); }
  function pct(p) { var n = Number(p) || 0; if (n > 1) n = n / 100; return Math.max(0, Math.min(99, Math.round(n * 100))); }

  var MAX_BYTES = (AN.config && AN.config.MAX_IMAGE_BYTES) || (5 * 1024 * 1024);
  var OK_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  var TABS = ['confirmSteps', 'organic', 'chemical', 'prevention'];
  var SAMPLES = [
    'Tomato___Late_blight',
    'Tomato___Early_blight',
    'Potato___Late_blight',
    'Corn_(maize)___Common_rust_',
    'Soybean___healthy'
  ];
  var S = { unbind: null, token: 0, file: null, previewUrl: null, farm: null, history: [], current: null, tab: 'confirmSteps', offDnd: null };

  function cropName(key) {
    var c = AN.data && AN.data.cropsCatalog && AN.data.cropsCatalog[key];
    return c ? AN.tName(c.name) : key;
  }
  function className(item) {
    if (!item) return '';
    var label = typeof item === 'string' ? item : item.classLabel;
    var d = AN.data && AN.data.diseases && AN.data.diseases[label];
    if (d && d.name) return AN.tName(d.name);
    return String(label || '').replace(/___/g, ' - ').replace(/_/g, ' ');
  }
  function itemText(x) {
    if (x === null || x === undefined) return '';
    if (typeof x !== 'object') return String(x);
    if (x.key) return t(x.key, x.params);
    var k = x.code && 'dz.ex.' + x.code; // server explanation: translate by code; scans saved before params existed keep their text
    if (k && x.params && AN.i18n.has(k)) return t(k, AN.fv.params(x.params));
    if (x.text) return String(x.text);
    return AN.tName(x);
  }
  function safeThumb(s) { return typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(s) ? s : null; }
  function thumbImg(s, alt, size) {
    var u = safeThumb(s), px = size || 52;
    return u
      ? '<img src="' + esc(u) + '" alt="' + esc(alt) + '" width="' + px + '" height="' + px + '" style="object-fit:cover;border-radius:var(--r-sm);width:' + px + 'px;height:' + px + 'px;flex:none">'
      : '<div class="an-muted" style="width:' + px + 'px;height:' + px + 'px;display:grid;place-items:center;border:1px solid var(--border);background:var(--surface-2);border-radius:var(--r-sm);flex:none" aria-hidden="true">' + ui.icon('leaf') + '</div>';
  }
  function levelToConf(u) { return u === 'low' ? 'high' : u === 'high' ? 'low' : 'medium'; }

  function cropOptions() {
    var cat = (AN.data && AN.data.cropsCatalog) || {}, dz = (AN.data && AN.data.diseases) || {};
    var withModel = {}; Object.keys(dz).forEach(function (k) { if (dz[k].cropKey) withModel[dz[k].cropKey] = 1; });
    var keys = Object.keys(cat).filter(function (k) { return withModel[k]; });
    if (!keys.length) keys = Object.keys(cat);
    var opts = keys.map(function (k) { return { value: k, label: AN.tName(cat[k].name) }; }).sort(function (a, b) { return a.label.localeCompare(b.label); });
    return [{ value: '', label: t('disease.anyCrop') }].concat(opts);
  }

  function sampleButtonsHtml() {
    return '<div class="mt-3 an-card an-card-tight an-card-flat">' +
      '<div class="text-xs font-bold mb-1">' + ui.icon('spark') + ' ' + esc(t('v4.dz.simSamples')) + '</div>' +
      '<p class="an-muted text-xs mb-2">' + esc(t('v4.dz.simHint')) + '</p>' +
      '<div class="an-preset-row">' + SAMPLES.filter(function (k) { return AN.data.diseases && AN.data.diseases[k]; }).map(function (k) {
        var d = AN.data.diseases[k];
        return '<button type="button" class="an-btn an-btn-sm" data-action="sampleLeaf" data-label="' + esc(k) + '">' + esc(cropName(d.cropKey)) + ': ' + esc(className(k)) + '</button>';
      }).join('') + '</div></div>';
  }

  function pageHtml(selectedCrop) {
    return ui.pageHead({ title: t('disease.title'), subtitle: t('disease.subtitle') }) +
      '<div class="an-grid an-grid-2">' +
      ui.card({
        title: t('disease.upload'),
        html: '<div class="an-dropzone" id="dz-zone">' + ui.icon('upload') +
          '<p class="text-xs">' + esc(t('disease.dropHint')) + '</p>' +
          '<div class="flex flex-wrap justify-center gap-2">' +
          '<button type="button" class="an-btn an-btn-sm" data-action="pick">' + ui.icon('upload') + esc(t('disease.upload')) + '</button>' +
          '<button type="button" class="an-btn an-btn-sm" data-action="camera">' + ui.icon('camera') + esc(t('dz.camera')) + '</button></div>' +
          '<input type="file" id="dz-file" class="sr-only" accept="image/jpeg,image/png,image/webp" data-action="file" aria-label="' + esc(t('disease.upload')) + '" tabindex="-1">' +
          '<input type="file" id="dz-cam" class="sr-only" accept="image/*" capture="environment" data-action="file" aria-label="' + esc(t('dz.camera')) + '" tabindex="-1"></div>' +
          '<div id="dz-error" role="alert"></div><div id="dz-preview" class="mt-2"></div>' +
          '<div class="mt-2">' + ui.formField({ id: 'dz_crop', name: 'cropHint', label: t('disease.cropHint'), type: 'select', value: selectedCrop || '', options: cropOptions() }) + '</div>' +
          '<button type="button" class="an-btn an-btn-primary w-full" id="dz-analyze" data-action="analyze">' + ui.icon('scan') + esc(t('disease.analyze')) + '</button>' +
          sampleButtonsHtml()
      }) +
      '<div id="dz-result" aria-live="polite">' + ui.card({ html: ui.emptyState({ icon: 'leaf', title: t('disease.result'), text: t('dz.resultEmpty') }) }) + '</div></div>' +
      '<div class="mt-3" id="dz-history"></div>';
  }

  function advicePanels(advice) {
    advice = advice || {};
    var head = '<div class="an-seg" role="group" aria-label="' + esc(t('dz.adviceTabs')) + '">' + TABS.map(function (k) {
      return '<button type="button" data-action="tab" data-tab="' + k + '" aria-pressed="' + (S.tab === k) + '">' + esc(t('disease.' + k)) + '</button>';
    }).join('') + '</div>';
    var panels = TABS.map(function (k) {
      var items = (advice[k] || []).map(itemText).filter(Boolean);
      return '<div data-panel="' + k + '"' + (S.tab === k ? '' : ' hidden') + ' class="mt-2">' +
        (items.length ? '<ul class="an-list">' + items.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' : '<p class="an-muted text-sm">' + esc(t('common.none')) + '</p>') +
        (k === 'chemical' ? '<p class="an-muted text-xs mt-1">' + esc(t('dz.chemicalNote')) + '</p>' : '') + '</div>';
    }).join('');
    return '<div class="an-section-title">' + esc(t('dz.adviceTitle')) + '</div>' + head + panels;
  }

  function compareHtml(cur, prev) {
    if (!cur || !prev) return '<p class="an-muted text-xs">' + esc(t('dz.noPrevious')) + '</p>';
    var a = cur.topK && cur.topK[0], b = prev.topK && prev.topK[0];
    if (!a || !b) return '<p class="an-muted text-xs">' + esc(t('dz.noPrevious')) + '</p>';
    var same = a.classLabel === b.classLabel, delta = pct(a.probability) - pct(b.probability);
    var side = function (p, it, label) {
      return '<div class="an-card an-card-tight an-card-flat"><div class="text-xs font-bold an-muted">' + esc(label) + ' · ' + esc(U.formatDate(p.createdAt)) + '</div>' +
        '<div class="flex gap-2 items-center mt-1">' + thumbImg(p.imageThumb, label, 48) + '<div><strong class="text-sm">' + esc(className(it)) + '</strong><div class="an-muted text-xs">' + esc(t('disease.probability')) + ': ' + pct(it.probability) + '%</div></div></div></div>';
    };
    return '<div class="an-grid an-grid-2">' + side(prev, b, t('dz.previous')) + side(cur, a, t('dz.latest')) + '</div>' +
      '<p class="text-xs font-semibold mt-2">' + esc(same ? t('dz.sameCondition', { delta: (delta > 0 ? '+' : '') + delta }) : t('dz.changedCondition', { from: className(b), to: className(a) })) + '</p>' +
      '<p class="an-muted text-xs">' + esc(t('dz.compareNote')) + '</p>';
  }

  function previousOf(p) {
    var list = S.history.filter(function (h) { return h.id !== p.id && String(h.createdAt) < String(p.createdAt); });
    var sameCrop = list.filter(function (h) { return h.cropHint === p.cropHint; });
    return (sameCrop[0] || list[0]) || null;
  }

  function resultHtml(env) {
    var p = env.data, meta = env.meta || {}, top = p.topK || [], t1 = top[0];
    var sample = meta.isSample || (p.model && p.model.isMock);
    var unc = (p.uncertainty && p.uncertainty.level) || 'medium';
    var inconclusive = !t1 || unc === 'high' || pct(t1.probability) < 40;
    var title = !t1 ? t('common.notAvailable') : inconclusive ? t('dz.inconclusive') :
      (t1.isHealthy ? t('dz.possibleHealthy') : t('dz.possibleCondition', { name: className(t1) }));
    var list = top.slice(0, 3).map(function (it, i) {
      return '<li style="list-style:none;margin:.38rem 0"><div class="flex justify-between gap-2 text-sm"><span><strong>' + (i + 1) + '.</strong> ' + esc(className(it)) +
        (it.isHealthy ? ' ' + ui.badge(t('disease.healthy'), 'ok') : '') + '</span></div>' +
        (i === 0 ? ui.confidenceMeter(it.probability, levelToConf(unc))
          : '<div class="an-meter"><div class="an-meter-top"><span>' + esc(t('disease.probability')) + '</span><strong class="an-mono">' + pct(it.probability) + '%</strong></div><div class="an-meter-track"><div class="an-meter-fill medium" style="width:' + pct(it.probability) + '%"></div></div></div>') + '</li>';
    }).join('');
    var expl = (p.explanation || []).map(itemText).filter(Boolean);
    return ui.sampleBanner(sample ? { isSample: true, source: meta.source || 'mock' } : meta) +
      ui.card({
        title: title, subtitle: p.cropHint ? t('disease.cropHint') + ': ' + cropName(p.cropHint) : '',
        actionsHtml: ui.badge(t('disease.uncertainty.' + unc), unc === 'low' ? 'ok' : unc === 'medium' ? 'warn' : 'bad'),
        html: '<div class="an-section-title" style="margin-top:0">' + esc(t('disease.topPredictions')) + '</div><ul class="an-list-plain">' + list + '</ul>' +
          '<div class="an-section-title">' + esc(t('disease.uncertainty')) + '</div><p class="text-xs">' + esc(t('disease.uncertainty.' + unc)) +
          (p.uncertainty && p.uncertainty.margin != null ? ' · ' + esc(t('dz.margin', { pts: pct(p.uncertainty.margin) })) : '') + '</p>' +
          (inconclusive ? '<div class="an-banner an-banner-error mt-2" role="note">' + ui.icon('alert') + '<div>' + esc(t('disclaimer.lowConfidence')) + '</div></div>' : '') +
          ui.reasoningList(expl, t('disease.explanation')) + advicePanels(p.advice) +
          '<div class="mt-2"><button type="button" class="an-btn an-btn-sm" data-action="compare-current">' + esc(t('dz.compare')) + '</button></div><div id="dz-compare-current" class="mt-2"></div>',
        footerHtml: '<p class="an-muted text-xs">' + esc(t('disease.notDiagnosis')) + ' · ' + esc(t('common.confidenceCapped')) + '</p>'
      });
  }

  function historyHtml(list) {
    if (!list.length) return ui.card({ title: t('disease.history'), html: ui.emptyState({ icon: 'scan', title: t('disease.noHistory') }) });
    var rows = list.slice(0, 20).map(function (h) {
      var it = h.topK && h.topK[0];
      return '<li style="list-style:none;padding:.45rem 0;border-top:1px solid var(--border)">' +
        '<div class="flex gap-2 items-center">' + thumbImg(h.imageThumb, it ? className(it) : '', 44) +
        '<div class="flex-1" style="min-width:0"><div class="text-sm"><strong>' + esc(it ? className(it) : '-') + '</strong> ' +
        (it ? ui.badge(pct(it.probability) + '%', it.isHealthy ? 'ok' : 'warn') : '') + '</div>' +
        '<div class="an-muted text-xs">' + esc(U.formatDateTime(h.createdAt)) + (h.cropHint ? ' · ' + esc(cropName(h.cropHint)) : '') + '</div></div>' +
        '<button type="button" class="an-btn an-btn-sm" data-action="compare" data-id="' + esc(h.id) + '">' + esc(t('dz.compare')) + '</button></div>' +
        '<div id="dz-cmp-' + esc(h.id) + '" class="mt-2"></div></li>';
    }).join('');
    return ui.card({ title: t('disease.history'), html: '<ul class="an-list-plain">' + rows + '</ul>' });
  }

  function loadHistory(el) {
    var host = el.querySelector('#dz-history');
    if (host) host.innerHTML = ui.loading();
    var my = S.token;
    return Promise.resolve(AN.api.disease.history(S.farm ? { farmId: S.farm.id } : {})).then(function (env) {
      if (my !== S.token) return;
      host = el.querySelector('#dz-history'); if (!host) return;
      if (!env || !env.ok) { host.innerHTML = ui.errorBox(env && env.error, { retryAction: env && env.error && env.error.code === 'NETWORK' ? 'reload-history' : null }); return; }
      S.history = (env.data || []).slice().sort(function (a, b) { return String(b.createdAt) < String(a.createdAt) ? -1 : 1; });
      host.innerHTML = historyHtml(S.history);
    });
  }

  function showError(el, msg) { var e = el.querySelector('#dz-error'); if (e) e.innerHTML = msg ? '<div class="an-field-error">' + esc(msg) + '</div>' : ''; }

  function validateFile(f) {
    if (!f) return t('disease.imageRequired');
    if (!f.type || OK_TYPES.indexOf(f.type) < 0) return t('disease.imageType');
    if (f.size > MAX_BYTES) return t('disease.imageTooBig');
    return null;
  }
  function setFile(el, f) {
    var err = validateFile(f);
    showError(el, err);
    if (S.previewUrl && g.URL) { try { URL.revokeObjectURL(S.previewUrl); } catch (e) { /* ignore */ } S.previewUrl = null; }
    var pv = el.querySelector('#dz-preview');
    if (err || !f) { S.file = null; if (pv) pv.innerHTML = ''; return; }
    S.file = f;
    if (pv && g.URL && URL.createObjectURL) {
      S.previewUrl = URL.createObjectURL(f);
      pv.innerHTML = '<div class="flex items-center gap-2 an-card an-card-tight an-card-flat">' +
        '<img src="' + esc(S.previewUrl) + '" alt="' + esc(t('dz.previewAlt')) + '" style="width:4rem;height:4rem;object-fit:cover;border-radius:var(--r-sm)">' +
        '<div class="flex-1 text-xs" style="min-width:0;overflow:hidden;text-overflow:ellipsis"><strong>' + esc(f.name) + '</strong><div class="an-muted">' + esc(U.formatNumber(f.size / 1024, { maximumFractionDigits: 0 })) + ' KB</div></div>' +
        '<button type="button" class="an-btn an-btn-sm" data-action="clearFile">' + esc(t('v4.dz.clearPhoto')) + '</button></div>';
    }
  }

  function showPrediction(el, my, promise) {
    return Promise.resolve(promise).then(function (env) {
      if (my !== S.token) return;
      var btn = el.querySelector('#dz-analyze'); if (btn) btn.disabled = false;
      var out = el.querySelector('#dz-result'); if (!out) return;
      if (!env || !env.ok) { out.innerHTML = ui.errorBox(env && env.error, { retryAction: env && env.error && env.error.code === 'NETWORK' ? 'analyze' : null }); return; }
      S.current = env.data; S.tab = 'confirmSteps';
      out.innerHTML = resultHtml(env);
      if (env.meta && env.meta.notSaved) ui.toast(t('dz.sampleShown'), 'info'); else ui.toast(t('disease.saved'), 'success');
      return loadHistory(el);
    });
  }

  function analyze(el) {
    var err = validateFile(S.file);
    showError(el, err);
    if (err) return Promise.resolve();
    var sel = el.querySelector('#dz_crop'), hint = sel ? sel.value : '';
    var my = ++S.token, out = el.querySelector('#dz-result'), btn = el.querySelector('#dz-analyze');
    if (out) out.innerHTML = ui.card({ html: ui.loading(t('disease.analyzing')) });
    if (btn) btn.disabled = true;
    var req = { image: S.file, cropHint: hint || undefined };
    if (S.farm) req.farmId = S.farm.id;
    return showPrediction(el, my, AN.api.disease.predict(req));
  }

  AN.views.disease = {
    render: function (el) {
      S.farm = AN.shell && AN.shell.activeFarm ? AN.shell.activeFarm() : null;
      S.file = null; S.current = null; S.tab = 'confirmSteps'; S.history = [];
      var pre = '';
      if (S.farm) { var c = (S.farm.crops || []).filter(function (x) { return x.status === 'growing'; })[0]; pre = c ? c.cropKey : ''; }
      var known = cropOptions().some(function (o) { return o.value === pre; });
      el.innerHTML = pageHtml(known ? pre : '');
      S.unbind = U.bindActions(el, {
        pick: function () { var i = el.querySelector('#dz-file'); if (i) i.click(); },
        camera: function () { var i = el.querySelector('#dz-cam'); if (i) i.click(); },
        file: function (inp) { setFile(el, inp.files && inp.files[0]); inp.value = ''; },
        clearFile: function () { setFile(el, null); },
        analyze: function () { analyze(el); },
        sampleLeaf: function (b) {
          var label = b.getAttribute('data-label'), my = ++S.token;
          var out = el.querySelector('#dz-result');
          if (out) out.innerHTML = ui.card({ html: ui.loading(t('disease.analyzing')) });
          showPrediction(el, my, AN.api.disease.samplePredict(label, S.farm ? S.farm.id : undefined));
        },
        tab: function (b) {
          S.tab = b.getAttribute('data-tab');
          Array.prototype.forEach.call(el.querySelectorAll('[data-action="tab"]'), function (x) { x.setAttribute('aria-pressed', String(x === b)); });
          Array.prototype.forEach.call(el.querySelectorAll('[data-panel]'), function (p) { if (p.getAttribute('data-panel') === S.tab) p.removeAttribute('hidden'); else p.setAttribute('hidden', ''); });
        },
        compare: function (b) {
          var id = b.getAttribute('data-id'), cur = S.history.filter(function (h) { return h.id === id; })[0];
          var host = el.querySelector('#dz-cmp-' + (g.CSS && CSS.escape ? CSS.escape(id) : id));
          if (!host || !cur) return;
          host.innerHTML = host.innerHTML ? '' : compareHtml(cur, previousOf(cur));
        },
        'compare-current': function () {
          var host = el.querySelector('#dz-compare-current');
          if (host) host.innerHTML = host.innerHTML ? '' : compareHtml(S.current, S.current ? previousOf(S.current) : null);
        },
        'reload-history': function () { loadHistory(el); }
      });
      var zone = function (e) { return e.target.closest && e.target.closest('#dz-zone'); };
      var over = function (e) { var z = zone(e); if (z) { e.preventDefault(); z.classList.add('drag'); } };
      var leave = function (e) { var z = zone(e); if (z) z.classList.remove('drag'); };
      var drop = function (e) { var z = zone(e); if (!z) return; e.preventDefault(); z.classList.remove('drag'); setFile(el, e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]); };
      el.addEventListener('dragover', over); el.addEventListener('dragleave', leave); el.addEventListener('drop', drop);
      S.offDnd = function () { el.removeEventListener('dragover', over); el.removeEventListener('dragleave', leave); el.removeEventListener('drop', drop); };
      return loadHistory(el);
    },
    destroy: function () {
      S.token++;
      if (S.unbind) { S.unbind(); S.unbind = null; }
      if (S.offDnd) { S.offDnd(); S.offDnd = null; }
      if (S.previewUrl && g.URL) { try { URL.revokeObjectURL(S.previewUrl); } catch (e) { /* ignore */ } S.previewUrl = null; }
    },
    _resultHtml: resultHtml, _historyHtml: historyHtml, _compareHtml: compareHtml, _validateFile: validateFile
  };
})(typeof window !== 'undefined' ? window : globalThis);
