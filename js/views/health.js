/* AgroNex AI - crop health timeline (Preview): per crop planting, disease scan records + completed calendar tasks.
   Uses api.health.timeline when available; otherwise composes the same view from api.disease.history + api.calendar.get. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui, fv = AN.fv;
  function t(k, p) { return AN.i18n.t(k, p); }

  var unbind = null, dead = false, host = null, sel = { farmId: null, plantingId: null }, token = 0;

  /* ---------- normalized events: {date, kind:'disease'|'task', title, detail, tone, sample} ---------- */
  function diseaseEvent(s) {
    var top = (s.topK && s.topK[0]) || {}, p = Math.min(99, Math.round((top.probability || 0) * 100));
    var healthy = !!top.isHealthy;
    return {
      date: String(s.createdAt || s.date || '').slice(0, 10), kind: 'disease',
      title: healthy ? t('disease.healthy') : t('fm.health.possible', { disease: fv.diseaseName(top.classLabel) }),
      detail: t('disease.probability') + ' ' + p + '% - ' + t('disclaimer.notDiagnosis'),
      tone: healthy ? 'ok' : p >= 70 ? 'warn' : 'neutral', sample: !!(s.model && s.model.isMock), cropKey: s.cropHint || top.cropKey
    };
  }
  function taskEvent(x) {
    return {
      date: String(x.date || '').slice(0, 10), kind: 'task',
      title: x.title ? AN.tName(x.title) : (x.titleKey && AN.i18n.has(x.titleKey) ? t(x.titleKey) : (x.titleKey || x.id || '')),
      detail: t('calendar.type.' + x.type), tone: 'ok', sample: false
    };
  }
  /** Tolerant normalizer for API-provided timeline events. */
  function fromApi(list) {
    return list.map(function (e) {
      var kind = e.kind || e.type;
      if (kind === 'disease' || e.topK) return diseaseEvent(e.topK ? e : (e.data || e));
      if (kind === 'task' || e.titleKey || e.title) return taskEvent(e.data || e);
      return null;
    }).filter(function (e) { return e && e.date; });
  }

  function eventsHtml(events, assumed) {
    if (!events.length) return ui.emptyState({ icon: 'heart', title: t('fm.health.empty') });
    events.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    var h = '<ol class="an-list-plain" style="list-style:none;padding:0;margin:0;border-left:2px solid var(--border)">' + events.map(function (e) {
      return '<li style="padding:.1rem 0 .9rem 1rem;position:relative"><span style="position:absolute;left:-.45rem;top:.35rem;width:.8rem;height:.8rem;border-radius:50%;background:var(--' + (e.tone === 'warn' ? 'accent' : 'ok') + ')"></span>' +
        '<div class="flex flex-wrap items-center gap-2"><strong>' + esc(e.title) + '</strong>' + ui.badge(t(e.kind === 'disease' ? 'fm.health.kindScan' : 'fm.health.kindTask'), e.kind === 'disease' ? 'info' : 'ok') +
        (e.sample ? ui.badge(t('common.sample'), 'warn') : '') + '</div>' +
        '<div class="an-muted text-sm">' + esc(U.formatDate(e.date)) + ' - ' + esc(e.detail) + '</div></li>';
    }).join('') + '</ol>';
    if (assumed) h += '<p class="an-muted text-xs mt-2">' + esc(t('fm.health.assumedNote')) + '</p>';
    return h;
  }

  function load() {
    var out = host.querySelector('#hl-out'), my = ++token;
    var farm = AN.shell.myFarms().filter(function (f) { return f.id === sel.farmId; })[0];
    var planting = fv.activePlanting(farm, sel.plantingId);
    if (!planting) { out.innerHTML = ui.emptyState({ icon: 'sprout', title: t('advisor.noPlanting') }); return Promise.resolve(); }
    out.innerHTML = ui.loading();
    var req = { farmId: farm.id, cropPlantingId: planting.id };
    return fv.call('health.timeline', [req]).then(function (env) {
      if (env.ok) {
        var list = fv.arr(env.data, 'events').concat(Array.isArray(env.data) ? [] : fv.arr(env.data, 'items'));
        return { events: fromApi(list), assumed: false, meta: env.meta, ok: true };
      }
      return Promise.all([fv.call('disease.history', [{ farmId: farm.id }]), fv.call('calendar.get', [req])]).then(function (r) {
        var dis = r[0], cal = r[1];
        if (!dis.ok && !cal.ok) return { ok: false, env: dis };
        var events = [];
        fv.arr(dis.data).forEach(function (s) {
          var top = s.topK && s.topK[0];
          if (s.cropHint === planting.cropKey || (top && top.cropKey === planting.cropKey)) events.push(diseaseEvent(s));
        });
        var today = U.isoDate();
        ((cal.ok && cal.data && cal.data.tasks) || []).forEach(function (x) { if (x.status === 'done' && x.date <= today) events.push(taskEvent(x)); });
        return { events: events, assumed: !!(cal.ok && cal.data && cal.data.assumedPastDone), meta: dis.meta, ok: true };
      });
    }).then(function (res) {
      if (dead || my !== token) return;
      out.innerHTML = res.ok ? ui.sampleBanner(res.meta) + eventsHtml(res.events, res.assumed) : fv.errBox(res.env, 'retry');
    });
  }

  function paintSelectors() {
    var farms = AN.shell.myFarms(), farm = farms.filter(function (f) { return f.id === sel.farmId; })[0];
    var planting = fv.activePlanting(farm, sel.plantingId);
    sel.plantingId = planting ? planting.id : null;
    host.querySelector('#hl-sel').innerHTML = '<div class="an-card mb-4"><div class="an-grid an-grid-2">' +
      ui.formField({ id: 'hl-farm', name: 'farm', label: t('common.farm'), type: 'select', value: sel.farmId, attrs: 'data-action="selFarm"',
        options: farms.map(function (f) { return { value: f.id, label: f.name }; }) }) +
      ui.formField({ id: 'hl-planting', name: 'planting', label: t('advisor.selectPlanting'), type: 'select', value: sel.plantingId, attrs: 'data-action="selPlanting"',
        options: fv.plantings(farm).map(function (c) { return { value: c.id, label: fv.plantingLabel(c) }; }) }) + '</div></div>';
  }

  AN.views.health = {
    eventsHtml: eventsHtml, diseaseEvent: diseaseEvent, taskEvent: taskEvent,
    render: function (el) {
      dead = false; host = el;
      el.innerHTML = '<div class="flex flex-wrap items-center gap-2"><h1 tabindex="-1">' + esc(t('stub.health.title')) + '</h1>' + ui.badge(t('common.preview'), 'info') + '</div>' +
        '<p class="an-muted mb-4">' + esc(t('stub.health.desc')) + '</p><div id="hl-sel"></div><div id="hl-out"></div>';
      var farms = AN.shell.myFarms(), af = AN.shell.activeFarm();
      if (!farms.length) { el.querySelector('#hl-out').innerHTML = ui.emptyState({ icon: 'farm', title: t('dashboard.noFarms'), actionHtml: '<a class="an-btn an-btn-primary" href="#/farms">' + esc(t('dashboard.addFarm')) + '</a>' }); return; }
      sel.farmId = af ? af.id : farms[0].id; sel.plantingId = null;
      paintSelectors();
      unbind = U.bindActions(el, {
        retry: function () { load(); },
        selFarm: function (s) { sel.farmId = s.value; sel.plantingId = null; paintSelectors(); load(); },
        selPlanting: function (s) { sel.plantingId = s.value; load(); }
      });
      return load();
    },
    destroy: function () { dead = true; token++; if (unbind) unbind(); unbind = null; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
