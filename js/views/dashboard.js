/* AgroNex AI v4 - Compact Dashboard Command Desk.
   Independent widgets, live/simulated weather scenario awareness, inline task completion (fixed farmId+cropPlantingId!). */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui;
  function t(k, p) { return AN.i18n.t(k, p); }
  function fv() { return AN.fv; }
  function num(n, d) { return U.formatNumber(n, { maximumFractionDigits: d == null ? 0 : d }); }
  function today() { return U.isoDate(new Date()); }

  var unbind = null, dead = false, host = null, loaders = {}, activeFarm = null, activePlanting = null;
  var CAT_ICON = { irrigation: 'drop', disease: 'scan', tasks: 'calendar', calendar: 'calendar', crop: 'sprout', weather: 'cloud', soil: 'chart', fertilizer: 'sprout', planning: 'calendar' };

  function put(id, html) { var b = host && host.querySelector('#w-' + id); if (b) b.innerHTML = html; }
  function setKpi(id, val, hint) {
    var v = host && host.querySelector('#kpi-' + id), h = host && host.querySelector('#kpih-' + id);
    if (v) v.textContent = val;
    if (h && hint != null) h.textContent = hint;
  }

  function widget(id, loader, paint) {
    loaders[id] = function () {
      put(id, ui.loading());
      var p;
      try { p = Promise.resolve(loader()); } catch (e) { p = Promise.resolve({ ok: false, error: { code: 'NETWORK' } }); }
      return p.then(function (env) {
        if (dead) return;
        try { put(id, env && env.ok ? paint(env) : ui.errorBox(env && env.error, { retryAction: 'retryWidget' })); }
        catch (e) { if (g.console) console.error('[dashboard] ' + id, e); put(id, ui.errorBox(t('common.errorGeneric'))); }
      });
    };
    return loaders[id]();
  }

  function greeting(name) {
    var h = new Date().getHours();
    return t(h < 12 ? 'dash.greet.morning' : h < 17 ? 'dash.greet.afternoon' : 'dash.greet.evening', { name: name });
  }
  function wxIcon(code) { return code == null ? 'cloud' : code <= 1 ? 'sun' : code <= 48 ? 'cloud' : 'rain'; }
  function stageName(k) { return AN.i18n.has('calendar.stage.' + k) ? t('calendar.stage.' + k) : k; }

  function weatherHtml(env) {
    var w = env.data || {}, c = w.current || {}, d0 = (w.daily || [])[0] || {};
    var code = c.code != null ? c.code : d0.code;
    var sc = w.scenario ? ui.badge(t('v4.wx.sc.' + w.scenario), 'warn') : '';
    return '<div class="an-dh-wx-top">' + ui.icon(wxIcon(code), 'an-icon-lg') +
      '<span class="an-dh-wx-temp">' + esc(num(c.temp)) + '°</span>' +
      '<div class="flex-1"><div class="an-dh-wx-cond">' + esc(AN.i18n.has('weather.code.' + code) ? t('weather.code.' + code) : t('weather.code.unknown')) + '</div>' + (sc ? '<div class="mt-1">' + sc + '</div>' : '') + '</div></div>' +
      '<ul class="an-dh-wx-grid">' +
      '<li>' + esc(t('dash.highLow', { hi: num(d0.tmax), lo: num(d0.tmin) })) + '</li>' +
      '<li>' + esc(t('dash.rainToday', { n: num(d0.rainMm, 1) })) + '</li>' +
      '<li>' + esc(t('dash.humidity', { n: num(c.humidity) })) + '</li>' +
      '<li>' + esc(t('dash.wind', { n: num(c.windKmh) })) + '</li></ul>' +
      '<a class="an-dh-wx-link" href="#/weather">' + esc(t('common.viewAll')) + ui.icon('arrow') + '</a>';
  }

  function journeyHtml(env) {
    var cal = env.data || {}, st = cal.stages || [];
    if (!st.length) return '';
    var spans = st.map(function (s) { return Math.max(1, U.daysBetween(s.start, s.end) + 1); });
    var total = spans.reduce(function (a, b) { return a + b; }, 0);
    var td = today(), day = U.daysBetween(cal.sowingDate, td) + 1;
    var cur = st.filter(function (s) { return td >= s.start && td <= s.end; })[0];
    var pct = Math.max(0, Math.min(100, (day - 0.5) / total * 100));
    var status = day < 1 ? t('dash.notSown', { date: U.formatDate(cal.sowingDate, { day: 'numeric', month: 'short' }) })
      : day > total ? t('dash.seasonDone')
      : t('dash.stageNow', { stage: cur ? stageName(cur.key) : '' }) + ' · ' + t('dash.daysToHarvest', { n: total - day });
    return '<div class="flex flex-wrap items-center justify-between gap-2 text-xs">' +
      '<span class="flex items-center gap-1">' + ui.icon('sprout') + esc(t('dash.journey')) + ': <strong>' + esc(fv().cropName(cal.cropKey)) + '</strong> · ' + esc(status) + '</span>' +
      (day >= 1 && day <= total ? '<strong class="an-mono">' + esc(t('dash.dayOf', { day: day, total: total })) + '</strong>' : '') + '</div>' +
      '<div class="an-j-bar" role="img" aria-label="' + esc(status) + '">' +
      st.map(function (s, i) { return '<span class="an-j-seg an-j-' + esc(s.key) + (cur && cur.key === s.key ? ' is-now' : '') + '" style="flex:' + spans[i] + ' 1 0"></span>'; }).join('') +
      (day >= 1 && day <= total ? '<span class="an-j-pin" style="left:' + pct.toFixed(1) + '%"></span>' : '') + '</div>' +
      '<div class="an-j-legend">' + st.map(function (s, i) {
        return '<span style="flex:' + spans[i] + ' 1 0"' + (cur && cur.key === s.key ? ' class="is-now"' : '') + '>' + esc(stageName(s.key)) + '</span>';
      }).join('') + '</div>';
  }

  function irrigationHtml(env) {
    var it = (env.data || {}).today;
    if (!it) return '<p class="an-muted text-sm">' + esc(t('common.notAvailable')) + '</p>';
    setKpi('irr', num(it.depthMm, 1) + ' ' + t('common.mm'), t('irrigation.decision.' + it.decision));
    var tone = it.decision === 'irrigate' ? 'warn' : it.decision === 'delay_for_rain' ? 'info' : 'ok';
    return '<div class="flex items-center justify-between gap-2 mb-2">' + ui.badge(t('irrigation.decision.' + it.decision), tone) +
      '<span class="an-muted text-xs">' + esc(t('dash.nextCheck', { date: U.formatDate(it.nextCheckDate, { day: 'numeric', month: 'short' }) })) + '</span></div>' +
      '<div class="flex items-center justify-between gap-2"><strong style="font-size:1.4rem;font-family:var(--font-display)">' + esc(num(it.depthMm, 1)) + ' ' + esc(t('common.mm')) + '</strong>' +
      '<span class="an-muted text-xs">' + esc(it.grossLitres ? t('irr.toPump', { n: num(it.grossLitres) }) : t('dash.litresShort', { n: num(it.litres) })) + '</span></div>' +
      '<div class="an-muted text-xs mt-1">' + esc(t('irrigation.simulatedNote')) + '</div>';
  }

  function tasksHtml(env) {
    var cal = env.data || {};
    var open = (cal.tasks || []).filter(function (x) { return x.status !== 'done'; });
    setKpi('tasks', String(open.length), open.filter(function (x) { return x.status === 'overdue'; }).length + ' ' + t('calendar.status.overdue'));
    var list = open.slice(0, 4);
    if (!list.length) return '<p class="an-muted text-sm">' + esc(t('calendar.noTasks')) + '</p>';
    var tone = { overdue: 'bad', due: 'warn', upcoming: 'info' };
    return '<div class="flex flex-col gap-1">' + list.map(function (x) {
      var title = x.title ? AN.tName(x.title) : (AN.i18n.has(x.titleKey) ? t(x.titleKey) : x.titleKey);
      return '<div class="an-task-row is-' + esc(x.status) + '">' +
        '<span class="an-task-date"><b>' + esc(U.formatDate(x.date, { day: 'numeric' })) + '</b>' + esc(U.formatDate(x.date, { month: 'short' })) + '</span>' +
        '<div class="flex-1" style="min-width:0"><div class="text-sm font-semibold" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(title) + '</div>' +
        ui.badge(t('calendar.status.' + x.status), tone[x.status]) + '</div>' +
        '<button type="button" class="an-btn an-btn-sm" data-action="markTaskDone" data-id="' + esc(x.id) + '">' + esc(t('v4.dash.quickDone')) + '</button></div>';
    }).join('') + '</div>';
  }

  function diseaseHtml(env) {
    var list = fv().arr(env.data), s = list[0];
    if (!s || !s.topK || !s.topK.length) {
      return '<div class="flex items-center justify-between gap-2"><span class="an-muted text-sm">' + esc(t('disease.noHistory')) + '</span>' +
        '<a class="an-btn an-btn-sm an-btn-soft" href="#/disease">' + esc(t('dashboard.scanLeaf')) + '</a></div>';
    }
    var top = s.topK[0], p = Math.min(99, Math.round((top.probability || 0) * 100));
    return '<div class="flex items-center justify-between gap-2"><strong class="text-sm">' + esc(top.isHealthy ? t('disease.healthy') : fv().diseaseName(top.classLabel)) + '</strong>' +
      ui.badge(p + '%', p >= 70 ? 'ok' : p >= 40 ? 'warn' : 'bad') + '</div>' +
      '<div class="an-muted text-xs mt-1">' + esc(t('dash.matchOf', { p: p })) + ' · ' + esc(t('dash.scannedOn', { date: U.formatDate(String(s.createdAt).slice(0, 10), { day: 'numeric', month: 'short' }) })) + '</div>' +
      '<div class="an-meter-track mt-1"><div class="an-meter-fill ' + (p >= 70 ? '' : p >= 40 ? 'medium' : 'low') + '" style="width:' + p + '%"></div></div>' +
      '<div class="an-muted text-xs mt-1">' + esc(s.model && s.model.isMock ? t('disease.sampleModel') : t('disclaimer.notDiagnosis')) + '</div>';
  }

  function recsHtml(env) {
    var r = env.data || {}, recs = (r.recommendations || []).slice(0, 4);
    var sub = host && host.querySelector('#dh-recs-sub');
    if (sub) {
      var hot = recs.filter(function (x) { return x.priority === 'high' || x.priority === 'medium'; }).length;
      sub.textContent = (hot ? t('dash.needsAttention', { n: hot }) : t('dash.allSet')) + ' · ' + t('dashboard.overallConfidence') + ' ' + Math.round(Math.min(0.99, r.overallConfidence || 0) * 100) + '%';
    }
    if (!recs.length) return '<p class="an-muted text-sm">' + esc(t('advisor.noRecs')) + '</p>';
    return '<div class="flex flex-col gap-2">' + recs.map(function (x) {
      var pct = Math.min(99, Math.round((x.confidence || 0) * 100)), lvl = pct >= 70 ? 'high' : pct >= 40 ? 'medium' : 'low';
      var first = (x.reasoning || [])[0];
      return '<a class="an-rec-item prio-' + esc(x.priority) + '" href="#/advisor">' +
        '<div class="flex-1" style="min-width:0">' +
        '<div class="flex flex-wrap gap-1 mb-1">' + ui.badge(t('common.priority.' + x.priority), fv().priorityTone(x.priority)) + ui.badge(t('fm.cat.' + x.category), 'neutral') + '</div>' +
        '<div class="text-sm font-bold">' + esc(fv().recTitle(x)) + '</div>' +
        (first ? '<div class="an-muted text-xs mt-1">' + esc(fv().tx('r', first)) + '</div>' : '') + '</div>' +
        '<div class="an-rec-score ' + (lvl === 'high' ? '' : lvl) + '"><b>' + pct + '%</b><small>' + esc(t('common.level.' + lvl)) + '</small></div></a>';
    }).join('') + '</div>';
  }

  function sideCard(id, icon, title, href, linkKey) {
    return '<section class="an-card"><div class="an-card-head"><h2 class="an-card-title flex items-center gap-1">' + ui.icon(icon) + esc(title) + '</h2>' +
      '<a class="an-btn an-btn-sm an-btn-ghost" href="' + esc(href) + '">' + esc(t(linkKey || 'common.viewAll')) + ui.icon('arrow') + '</a></div>' +
      '<div id="w-' + id + '">' + ui.loading() + '</div></section>';
  }

  function quickActions() {
    var items = [
      ['#/disease', 'scan', 'dashboard.scanLeaf', 'dash.qa.scan', 'green'],
      ['#/croprec', 'sprout', 'dashboard.cropAdvice', 'dash.qa.crop', 'green'],
      ['#/irrigation', 'drop', 'dashboard.planIrrigation', 'dash.qa.irr', 'water'],
      ['#/advisor', 'bulb', 'nav.advisor', 'dash.qa.adv', 'amber'],
      ['#/mandi', 'chart', 'mandi.quick', 'mandi.quickHint', 'amber'],
      ['#/calendar', 'calendar', 'nav.calendar', 'dash.qa.cal', 'water']
    ];
    return '<div class="an-qa-grid">' + items.map(function (i) {
      return '<a class="an-qa" href="' + i[0] + '"><span class="an-qa-ico an-qa-' + i[4] + '">' + ui.icon(i[1]) + '</span>' +
        '<div><strong>' + esc(t(i[2])) + '</strong><small>' + esc(t(i[3])) + '</small></div></a>';
    }).join('') + '</div>';
  }

  AN.views.dashboard = {
    render: function (el) {
      dead = false; host = el; loaders = {};
      var user = AN.store.getUser(), farm = activeFarm = AN.shell.activeFarm();
      var name = user ? String(user.name || '').split(' ')[0] : '';
      if (!farm) {
        el.innerHTML = '<div class="an-dh"><div class="an-card">' + ui.emptyState({
          icon: 'farm', title: greeting(name), text: t('dashboard.noFarms'),
          actionHtml: '<a class="an-btn an-btn-primary" href="#/farms">' + ui.icon('plus') + esc(t('dashboard.addFarm')) + '</a>'
        }) + '</div>' + quickActions() + '</div>';
        return;
      }
      var planting = activePlanting = fv().activePlanting(farm);
      var req = planting ? { farmId: farm.id, cropPlantingId: planting.id } : null;
      var sc = AN.api.weather && AN.api.weather.getScenario ? AN.api.weather.getScenario() : 'auto';
      var chips = [
        ['pin', [farm.village, farm.district].filter(Boolean).join(', ')],
        ['layers', t('farms.soil.' + farm.soilType)],
        ['drop', t('farms.method.' + farm.irrigationMethod)],
        ['farm', num(farm.areaAcres, 1) + ' ' + t('common.acres')]
      ];
      var needPlanting = '<div class="flex items-center justify-between gap-2"><span class="an-muted text-sm">' + esc(t('dash.noPlanting')) + '</span><a class="an-btn an-btn-sm" href="#/farms/' + esc(encodeURIComponent(farm.id)) + '">' + ui.icon('plus') + esc(t('farms.addCrop')) + '</a></div>';
      var scBar = sc !== 'auto'
        ? '<div class="an-sim-bar"><span class="an-sim-bar-title">' + ui.icon('sliders') + esc(t('v4.wx.simActive', { name: t('v4.wx.sc.' + sc) })) + '</span><a class="an-btn an-btn-sm" href="#/weather">' + esc(t('v4.wx.simLabel')) + '</a></div>'
        : '';

      el.innerHTML = '<div class="an-dh">' + scBar +
        '<section class="an-dh-hero">' +
          '<div><p class="an-dh-date">' + esc(U.formatDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' })) + '</p>' +
          '<h1 tabindex="-1">' + esc(greeting(name)) + '</h1>' +
          '<a class="an-dh-farm-link" href="#/farms/' + esc(encodeURIComponent(farm.id)) + '">' + esc(farm.name) + ui.icon('arrow') + '</a>' +
          '<ul class="an-dh-pills">' + chips.filter(function (c) { return c[1]; }).map(function (c) { return '<li>' + ui.icon(c[0]) + esc(c[1]) + '</li>'; }).join('') + '</ul></div>' +
          '<div class="an-dh-wx" id="w-weather">' + ui.loading() + '</div>' +
          '<div class="an-dh-journey" id="w-journey"></div></section>' +
        '<div class="an-grid an-grid-4">' +
          ui.statTile({ label: t('dashboard.totalArea'), value: num(farm.areaAcres, 1) + ' ' + t('common.acres'), icon: 'farm' }) +
          ui.statTile({ label: t('dashboard.crops'), value: String((farm.crops || []).length), hint: planting ? fv().cropName(planting.cropKey) : t('common.none'), icon: 'sprout' }) +
          '<div class="an-stat an-stat-water"><div class="an-stat-label">' + ui.icon('drop') + '<span>' + esc(t('dashboard.nextIrrigation')) + '</span></div><div class="an-stat-value" id="kpi-irr">–</div><div class="an-stat-hint" id="kpih-irr">' + esc(t('irrigation.simulatedNote')) + '</div></div>' +
          '<div class="an-stat an-stat-warn"><div class="an-stat-label">' + ui.icon('calendar') + '<span>' + esc(t('v4.dash.pendingTasks')) + '</span></div><div class="an-stat-value" id="kpi-tasks">–</div><div class="an-stat-hint" id="kpih-tasks"></div></div>' +
        '</div>' +
        quickActions() +
        '<div class="an-split-2-1">' +
          '<section class="an-card"><div class="an-card-head"><div><h2 class="an-card-title flex items-center gap-1">' + ui.icon('bulb') + esc(t('dashboard.recommendations')) + '</h2><p class="an-card-sub" id="dh-recs-sub"></p></div>' +
            '<a class="an-btn an-btn-sm an-btn-soft" href="#/advisor">' + esc(t('common.viewAll')) + ui.icon('arrow') + '</a></div><div id="w-recs">' + ui.loading() + '</div></section>' +
          '<div class="flex flex-col gap-3">' +
            sideCard('irrigation', 'drop', t('dashboard.nextIrrigation'), '#/irrigation', 'common.details') +
            sideCard('tasks', 'calendar', t('fm.nextTasks'), '#/calendar', 'common.viewAll') +
            sideCard('disease', 'scan', t('fm.latestScan'), '#/disease', 'common.details') +
          '</div></div></div>';

      unbind = U.bindActions(el, {
        retryWidget: function (b) { var w = b.closest('[id^="w-"]'), f = w && loaders[w.id.slice(2)]; if (f) f(); },
        markTaskDone: function (b) {
          if (!activeFarm || !activePlanting) return;
          var taskId = b.getAttribute('data-id');
          b.disabled = true;
          AN.api.calendar.setTaskStatus({ farmId: activeFarm.id, cropPlantingId: activePlanting.id, taskId: taskId, status: 'done' }).then(function (env) {
            if (!env || !env.ok) { b.disabled = false; ui.toast(ui.errorMessage(env && env.error), 'error'); return; }
            ui.toast(t('v4.cal.taskSaved'), 'success');
            if (loaders.tasks) loaders.tasks();
          });
        }
      });

      widget('weather', function () { return fv().call('weather.get', [{ lat: farm.lat, lon: farm.lon }]); }, weatherHtml);
      widget('disease', function () { return fv().call('disease.history', [{ farmId: farm.id, limit: 1 }]); }, diseaseHtml);
      if (!req) {
        put('recs', needPlanting); put('irrigation', needPlanting); put('tasks', needPlanting);
        return;
      }
      widget('recs', function () { return fv().call('decision.evaluate', [req]); }, recsHtml);
      widget('irrigation', function () { return fv().call('irrigation.recommend', [req]); }, irrigationHtml);
      widget('tasks', function () { return fv().call('calendar.get', [req]); }, function (env) { put('journey', journeyHtml(env)); return tasksHtml(env); });
    },
    destroy: function () { dead = true; if (unbind) unbind(); unbind = null; loaders = {}; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
