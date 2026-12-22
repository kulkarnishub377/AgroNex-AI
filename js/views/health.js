/* AgroNex AI v4 - Crop Health Timeline (Preview) with summary KPIs + one-tap irrigation logging. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui, fv = AN.fv;
  function t(k, p) { return AN.i18n.t(k, p); }

  var unbind = null, dead = false, host = null, sel = { farmId: null, plantingId: null }, token = 0;

  function diseaseEvent(s) {
    var top = (s.topK && s.topK[0]) || {}, p = Math.min(99, Math.round((top.probability || 0) * 100));
    var healthy = !!top.isHealthy;
    return {
      date: String(s.createdAt || s.date || '').slice(0, 10), kind: 'disease',
      title: healthy ? t('disease.healthy') : t('fm.health.possible', { disease: fv.diseaseName(top.classLabel) }),
      detail: t('disease.probability') + ' ' + p + '% · ' + t('disclaimer.notDiagnosis'),
      tone: healthy ? 'ok' : p >= 70 ? 'warn' : 'neutral', sample: !!(s.model && s.model.isMock)
    };
  }
  function taskEvent(x) {
    return {
      date: String(x.date || '').slice(0, 10), kind: 'task',
      title: x.title ? AN.tName(x.title) : (x.titleKey && AN.i18n.has(x.titleKey) ? t(x.titleKey) : (x.titleKey || x.id || '')),
      detail: t('calendar.type.' + x.type), tone: 'ok', sample: false
    };
  }
  function fromApi(list) {
    return list.map(function (e) {
      if (e.type === 'sowing') return { date: e.date, kind: 'sowing', title: t('api.health.sowing', { crop: fv.cropName(e.params && e.params.crop), farm: (e.params && e.params.farm) || '' }), detail: t('farms.sowingDate'), tone: 'ok', sample: false };
      if (e.type === 'irrigation') return { date: e.date, kind: 'irrigation', title: t('api.health.irrigated', { crop: fv.cropName(e.params && e.params.crop), farm: (e.params && e.params.farm) || '' }), detail: t('farms.lastIrrigation'), tone: 'water', sample: false };
      if (e.type === 'scan') return { date: e.date, kind: 'disease', title: t('fm.health.possible', { disease: fv.diseaseName((e.params && e.params.result) || '') }), detail: t('disclaimer.notDiagnosis'), tone: 'warn', sample: true };
      if (e.kind === 'disease' || e.topK) return diseaseEvent(e.topK ? e : (e.data || e));
      if (e.kind === 'task' || e.titleKey || e.title) return taskEvent(e.data || e);
      return null;
    }).filter(function (e) { return e && e.date; });
  }

  function eventsHtml(events, assumed) {
    var scans = events.filter(function (e) { return e.kind === 'disease'; }).length;
    var tasks = events.filter(function (e) { return e.kind === 'task'; }).length;
    var kpis = '<div class="an-grid an-grid-3 mb-3">' +
      ui.statTile({ label: t('v4.health.scansCount'), value: scans, icon: 'scan', tone: 'warn' }) +
      ui.statTile({ label: t('v4.health.tasksCount'), value: tasks, icon: 'check' }) +
      ui.statTile({ label: t('stub.health.title'), value: events.length, icon: 'clock', tone: 'water' }) + '</div>';
    if (!events.length) return kpis + ui.card({ html: ui.emptyState({ icon: 'heart', title: t('fm.health.empty') }) });
    events.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    var h = kpis + ui.card({
      html: '<ol class="an-timeline">' + events.map(function (e) {
        var badgeText = e.kind === 'disease' ? t('fm.health.kindScan') : e.kind === 'task' ? t('fm.health.kindTask') : e.kind === 'irrigation' ? t('farms.lastIrrigation') : t('farms.sowingDate');
        var dotCls = e.tone === 'warn' ? ' warn' : e.tone === 'water' ? ' water' : '';
        return '<li class="an-tl-item"><span class="an-tl-dot' + dotCls + '"></span>' +
          '<div class="an-tl-card"><div class="flex flex-wrap items-center gap-1"><strong class="text-sm">' + esc(e.title) + '</strong>' +
          ui.badge(badgeText, e.kind === 'disease' ? 'warn' : e.kind === 'irrigation' ? 'info' : 'ok') +
          (e.sample ? ui.badge(t('common.sample'), 'neutral') : '') + '</div>' +
          '<div class="an-muted text-xs mt-1">' + esc(U.formatDate(e.date)) + ' · ' + esc(e.detail) + '</div></div></li>';
      }).join('') + '</ol>' + (assumed ? '<p class="an-muted text-xs mt-2">' + esc(t('fm.health.assumedNote')) + '</p>' : '')
    });
    return h;
  }

  function load() {
    var out = host.querySelector('#hl-out'), my = ++token;
    var farm = AN.shell.myFarms().filter(function (f) { return f.id === sel.farmId; })[0];
    var planting = fv.activePlanting(farm, sel.plantingId);
    if (!planting) { out.innerHTML = ui.card({ html: ui.emptyState({ icon: 'sprout', title: t('advisor.noPlanting') }) }); return Promise.resolve(); }
    out.innerHTML = ui.loading();
    var req = { farmId: farm.id, cropPlantingId: planting.id };
    return Promise.all([fv.call('health.timeline', [{ farmId: farm.id }]), fv.call('calendar.get', [req])]).then(function (r) {
      if (dead || my !== token) return;
      var tl = r[0], cal = r[1];
      if (!tl.ok && !cal.ok) { out.innerHTML = fv.errBox(tl, 'retry'); return; }
      var events = tl.ok ? fromApi(fv.arr(tl.data)) : [];
      var td = U.isoDate();
      if (cal.ok && cal.data && cal.data.tasks) {
        cal.data.tasks.forEach(function (x) { if (x.status === 'done' && x.date <= td) events.push(taskEvent(x)); });
      }
      out.innerHTML = eventsHtml(events, !!(cal.ok && cal.data && cal.data.assumedPastDone));
    });
  }

  function paintSelectors() {
    var farms = AN.shell.myFarms(), farm = farms.filter(function (f) { return f.id === sel.farmId; })[0];
    var planting = fv.activePlanting(farm, sel.plantingId);
    sel.plantingId = planting ? planting.id : null;
    host.querySelector('#hl-sel').innerHTML = '<div class="an-card an-card-tight mb-3"><div class="an-grid an-grid-2">' +
      ui.formField({ id: 'hl-farm', name: 'farm', label: t('common.farm'), type: 'select', value: sel.farmId, attrs: 'data-action="selFarm"',
        options: farms.map(function (f) { return { value: f.id, label: f.name }; }) }) +
      ui.formField({ id: 'hl-planting', name: 'planting', label: t('advisor.selectPlanting'), type: 'select', value: sel.plantingId, attrs: 'data-action="selPlanting"',
        options: fv.plantings(farm).map(function (c) { return { value: c.id, label: fv.plantingLabel(c) }; }) }) + '</div></div>';
  }

  AN.views.health = {
    eventsHtml: eventsHtml, diseaseEvent: diseaseEvent, taskEvent: taskEvent,
    render: function (el) {
      dead = false; host = el;
      el.innerHTML = ui.pageHead({
        title: t('stub.health.title'), subtitle: t('stub.health.desc'),
        actionsHtml: ui.badge(t('common.preview'), 'info') +
          '<button type="button" class="an-btn an-btn-sm an-btn-primary" data-action="logWater">' + ui.icon('drop') + esc(t('v4.health.logWater')) + '</button>'
      }) + '<div id="hl-sel"></div><div id="hl-out"></div>';
      var farms = AN.shell.myFarms(), af = AN.shell.activeFarm();
      if (!farms.length) { el.querySelector('#hl-out').innerHTML = ui.card({ html: ui.emptyState({ icon: 'farm', title: t('dashboard.noFarms'), actionHtml: '<a class="an-btn an-btn-primary" href="#/farms">' + esc(t('dashboard.addFarm')) + '</a>' }) }); return; }
      sel.farmId = af ? af.id : farms[0].id; sel.plantingId = null;
      paintSelectors();
      unbind = U.bindActions(el, {
        retry: function () { load(); },
        selFarm: function (s) { sel.farmId = s.value; sel.plantingId = null; paintSelectors(); load(); },
        selPlanting: function (s) { sel.plantingId = s.value; load(); },
        logWater: function (b) {
          if (!sel.farmId || !sel.plantingId) return;
          b.disabled = true;
          fv.call('farms.updateCrop', [sel.farmId, sel.plantingId, { lastIrrigationDate: U.isoDate() }]).then(function (env) {
            b.disabled = false;
            if (!env.ok) { ui.toast(ui.errorMessage(env.error), 'error'); return; }
            ui.toast(t('v4.health.waterLogged'), 'success');
            load();
          });
        }
      });
      return load();
    },
    destroy: function () { dead = true; token++; if (unbind) unbind(); unbind = null; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
