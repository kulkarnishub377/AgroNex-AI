/* AgroNex AI v4 - Smart Advisor view.
   Compact collapsible accordion recommendations with full evidence, reasoning, caveats, alternatives & missing info. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui, fv = AN.fv;
  function t(k, p) { return AN.i18n.t(k, p); }

  var SRC_KEYS = { 'Irrigation water-balance estimate': 'dec.src.irrigation', 'Crop calendar': 'dec.src.calendar', 'Farm record': 'dec.src.farm', 'Computed from forecast': 'dec.src.computed' };
  var SRC_NAME = { 'Weather forecast': 'dec.src.weather', 'Irrigation estimate': 'dec.src.irrigation', 'Crop calendar': 'dec.src.calendar', 'Latest leaf scan': 'dec.src.scan', 'Soil test': 'farms.soilTest', 'Farm and crop record': 'dec.src.farm' };

  function srcText(s) {
    s = String(s || '');
    if (SRC_KEYS[s]) return t(SRC_KEYS[s]);
    var m = /^Weather forecast \((.*)\)$/.exec(s);
    if (m) return t('dec.src.weather') + ' (' + m[1] + ')';
    m = /^Leaf scan (\S+)(.*)$/.exec(s);
    if (m) return t('dec.src.scan') + ' ' + U.formatDate(m[1]) + (m[2] ? ' (' + t('fm.sampleModel') + ')' : '');
    return s;
  }
  function evLabel(e) { return e.labelKey && AN.i18n.has(e.labelKey) ? t(e.labelKey) : e.label; }
  function evValue(e) {
    var v = String(e.value);
    if (e.valueKey && AN.i18n.has(e.valueKey)) {
      var d = /\((\d{4}-\d{2}-\d{2})\)$/.exec(v);
      return t(e.valueKey) + (d ? ' (' + U.formatDate(d[1]) + ')' : '');
    }
    if (v === 'none') return t('common.none');
    if (v === 'n/a') return t('common.notAvailable');
    if (v === 'mid-season') return t('calendar.stage.mid');
    if (v === 'growing' || v === 'planned' || v === 'harvested') return t('farms.status.' + v);
    var m = /^tested on (.+)$/.exec(v);
    if (m) return t('farms.testedOn') + ' ' + (/^\d{4}-\d{2}-\d{2}$/.test(m[1]) ? U.formatDate(m[1]) : m[1]);
    m = /^(\d+) days$/.exec(v); if (m) return m[1] + ' ' + t('common.days');
    if (/^(low|medium|high)$/.test(v) && e.labelKey === 'disease.uncertainty') return t('disease.uncertainty.' + v);
    m = /^(.*) on (\d{4}-\d{2}-\d{2})$/.exec(v); if (m) return m[1] + ' (' + U.formatDate(m[2]) + ')';
    return v;
  }
  function listHtml(title, items) {
    if (!items || !items.length) return '';
    return '<div class="an-section-title">' + esc(title) + '</div><ul class="an-list">' + items.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>';
  }

  fv.recCardHtml = function (rec, opts) {
    opts = opts || {};
    var badges = '<div class="flex flex-wrap items-center gap-1">' +
      ui.badge(t('common.priority.' + rec.priority), fv.priorityTone(rec.priority)) +
      ui.badge(t('fm.cat.' + rec.category), 'neutral') +
      (rec.state === 'uncertain' || rec.state === 'inconclusive' ? ui.badge(t('fm.state.' + rec.state), 'warn') : '') + '</div>';
    var pct = Math.min(99, Math.round((rec.confidence || 0) * 100));
    var lvl = pct >= 70 ? 'high' : pct >= 40 ? 'medium' : 'low';
    var evidence = (rec.evidence || []).length ? '<div class="an-section-title">' + esc(t('advisor.evidence')) + '</div>' + ui.table({
      caption: t('advisor.evidence'), rows: rec.evidence,
      columns: [
        { key: 'label', label: t('common.name'), render: function (e) { return esc(evLabel(e)); } },
        { key: 'value', label: t('fm.value'), render: function (e) { return esc(evValue(e)); } },
        { key: 'source', label: t('common.source'), render: function (e) { return '<span class="an-muted">' + esc(srcText(e.source)) + '</span>'; } }
      ]
    }) : '';
    var actions = listHtml(t('advisor.actions'), (rec.actions || []).map(function (a) {
      return esc(fv.tx('a', a)) + (a.link ? ' <a class="font-semibold" href="' + esc(a.link) + '">' + esc(t('fm.openTool')) + '</a>' : '');
    }));
    var caveats = listHtml(t('advisor.caveats'), (rec.caveats || []).map(function (c) { return esc(fv.tx('c', c)); }));
    var alts = listHtml(t('advisor.alternatives'), (rec.alternativesConsidered || []).map(function (a) {
      return '<strong>' + esc(AN.i18n.has(a.titleKey) ? t(a.titleKey, a.params) : a.titleKey) + '</strong> – ' + esc(fv.tx('alt', a.whyNotChosen));
    }));
    var body = ui.confidenceMeter(rec.confidence) +
      ui.reasoningList((rec.reasoning || []).map(function (x) { return { text: fv.tx('r', x) }; }), t('advisor.reasoning')) +
      evidence + actions + caveats + alts;

    return '<details class="an-acc"' + (opts.open ? ' open' : '') + '>' +
      '<summary><div class="flex-1" style="min-width:0">' + badges + '<h3 class="mt-1">' + esc(fv.recTitle(rec)) + '</h3></div>' +
      '<div class="an-rec-score ' + (lvl === 'high' ? '' : lvl) + '"><b>' + pct + '%</b><small>' + esc(t('common.level.' + lvl)) + '</small></div></summary>' +
      '<div class="an-acc-body">' + body + '</div></details>';
  };

  fv.missingHtml = function (list) {
    if (!list || !list.length) return '';
    var lis = list.map(function (m) {
      var k = 'dec.m.' + m.code + '.', has = m.code && AN.i18n.has(k + 'field');
      return '<li class="mb-2"><strong>' + esc(has ? t(k + 'field') : m.field) + '</strong>' +
        '<div class="an-muted text-xs">' + esc(t('advisor.whyItMatters')) + ': ' + esc(has ? t(k + 'why') : m.whyItMatters) + '</div>' +
        '<div class="an-muted text-xs">' + esc(t('advisor.howToProvide')) + ': ' + esc(has ? t(k + 'how') : m.howToProvide) + '</div>' +
        (m.link && /^#\//.test(m.link) ? '<a class="an-btn an-btn-sm mt-1" href="' + esc(m.link) + '">' + esc(t('fm.fixThis')) + '</a>' : '') + '</li>';
    }).join('');
    return ui.card({ title: t('advisor.missingInfo'), html: '<ul class="an-list-plain">' + lis + '</ul>' });
  };

  fv.sourcesHtml = function (list) {
    if (!list || !list.length) return '';
    return '<div class="an-section-title">' + esc(t('advisor.dataSources')) + '</div><div class="flex flex-wrap gap-1">' + list.map(function (s) {
      var n = SRC_NAME[s.name];
      return ui.sourceTag({ name: n ? t(n) : s.name, source: s.source, fetchedAt: s.fetchedAt });
    }).join('') + '</div>';
  };

  fv.reportHtml = function (env) {
    var r = env.data || {}, recs = r.recommendations || [], fl = r.flags || {};
    var banner = ui.sampleBanner(fl.isSample ? { isSample: true, source: fl.fallbackWeather ? 'fallback' : (env.meta && env.meta.source) || 'mock' } : env.meta);
    var h = banner +
      '<div class="an-grid an-grid-3 mb-3">' +
        '<div class="an-stat"><div class="an-stat-label">' + esc(t('advisor.overallConfidence')) + '</div>' + ui.confidenceMeter(r.overallConfidence || 0) +
        '<div class="an-stat-hint">' + esc(t('fm.completeness', { pct: Math.round((r.completeness || 0) * 100) })) + '</div></div>' +
        ui.statTile({ label: t('advisor.recommendations'), value: recs.length, icon: 'bulb', tone: 'warn' }) +
        ui.statTile({ label: t('advisor.missingInfo'), value: (r.missingInfo || []).length, icon: 'info', tone: 'water' }) + '</div>';
    h += recs.length ? '<div>' + recs.map(function (x, i) { return fv.recCardHtml(x, { open: i === 0 }); }).join('') + '</div>'
      : ui.card({ html: ui.emptyState({ icon: 'check', title: t('advisor.noRecs') }) });
    if ((r.missingInfo || []).length) h += '<div class="mt-3">' + fv.missingHtml(r.missingInfo) + '</div>';
    h += '<div class="mt-2">' + fv.sourcesHtml(r.dataSources) + '</div>';
    h += '<p class="an-muted text-xs mt-2">' + esc(t('advisor.sampleNote')) + ' ' + esc(t('disclaimer.notAgronomic')) + '</p>';
    return h;
  };

  var unbind = null, dead = false, host = null, sel = { farmId: null, plantingId: null }, token = 0;
  function farmById(id) { return AN.shell.myFarms().filter(function (f) { return f.id === id; })[0] || null; }

  function selectorsHtml(farms, farm, planting) {
    return '<div class="an-card an-card-tight mb-3"><div class="an-grid an-grid-2">' +
      ui.formField({ id: 'adv-farm', name: 'farm', label: t('common.farm'), type: 'select', value: farm && farm.id, attrs: 'data-action="selFarm"',
        options: farms.map(function (f) { return { value: f.id, label: f.name }; }) }) +
      ui.formField({ id: 'adv-planting', name: 'planting', label: t('advisor.selectPlanting'), type: 'select', value: planting && planting.id, attrs: 'data-action="selPlanting"',
        options: fv.plantings(farm).map(function (c) { return { value: c.id, label: fv.plantingLabel(c) }; }) }) +
      '</div></div>';
  }

  function run() {
    var out = host.querySelector('#adv-out'), my = ++token;
    if (!sel.farmId || !sel.plantingId) {
      out.innerHTML = ui.card({ html: ui.emptyState({ icon: 'sprout', title: t('advisor.noPlanting'), actionHtml: sel.farmId ? '<a class="an-btn an-btn-primary" href="#/farms/' + esc(encodeURIComponent(sel.farmId)) + '">' + esc(t('farms.addCrop')) + '</a>' : '' }) });
      return Promise.resolve();
    }
    out.innerHTML = ui.loading(t('advisor.generating'));
    return fv.call('decision.evaluate', [{ farmId: sel.farmId, cropPlantingId: sel.plantingId }]).then(function (env) {
      if (dead || my !== token) return;
      out.innerHTML = env.ok ? fv.reportHtml(env) : fv.errBox(env, 'retry');
    });
  }

  function paintSelectors() {
    var farms = AN.shell.myFarms(), farm = farmById(sel.farmId), planting = fv.activePlanting(farm, sel.plantingId);
    sel.plantingId = planting ? planting.id : null;
    host.querySelector('#adv-sel').innerHTML = selectorsHtml(farms, farm, planting);
  }

  AN.views.advisor = {
    render: function (el, params, query) {
      dead = false; host = el; query = query || {};
      var farms = AN.shell.myFarms(), af = AN.shell.activeFarm();
      el.innerHTML = ui.pageHead({ title: t('advisor.title'), subtitle: t('advisor.subtitle') }) + '<div id="adv-sel"></div><div id="adv-out"></div>';
      if (!farms.length) {
        el.querySelector('#adv-out').innerHTML = ui.card({ html: ui.emptyState({ icon: 'farm', title: t('dashboard.noFarms'), actionHtml: '<a class="an-btn an-btn-primary" href="#/farms">' + esc(t('dashboard.addFarm')) + '</a>' }) });
        return;
      }
      sel.farmId = (query.farm && farmById(query.farm) ? query.farm : (af && af.id)) || farms[0].id;
      sel.plantingId = query.crop || null;
      paintSelectors();
      unbind = U.bindActions(el, {
        retry: function () { run(); },
        selFarm: function (s) { sel.farmId = s.value; sel.plantingId = null; paintSelectors(); run(); },
        selPlanting: function (s) { sel.plantingId = s.value; run(); }
      });
      return run();
    },
    destroy: function () { dead = true; token++; if (unbind) unbind(); unbind = null; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
