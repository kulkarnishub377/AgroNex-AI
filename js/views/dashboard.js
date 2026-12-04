/* AgroNex AI - dashboard ("field desk"). Every widget loads independently; a failing widget shows its own error + Retry
   and never breaks the page. The hero (farm, date, quick actions) needs no API, so the page is usable offline. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui;
  function t(k, p) { return AN.i18n.t(k, p); }
  function fv() { return AN.fv; } // farms.js loads after this file; use lazily
  function num(n, d) { return U.formatNumber(n, { maximumFractionDigits: d == null ? 0 : d }); }
  function today() { return U.isoDate(new Date()); }

  var unbind = null, dead = false, host = null, loaders = {};

  function put(id, html) { var b = host && host.querySelector('#w-' + id); if (b) b.innerHTML = html; }

  /** Run a widget loader; paint(env) returns HTML. Failures stay inside the widget. */
  function widget(id, loader, paint) {
    loaders[id] = function () {
      put(id, ui.loading());
      var p;
      try { p = Promise.resolve(loader()); } catch (e) { p = Promise.resolve({ ok: false, error: { code: 'NETWORK' } }); }
      return p.then(function (env) {
        if (dead) return;
        try {
          put(id, env && env.ok ? paint(env) : ui.errorBox(env && env.error, { retryAction: 'retryWidget' }));
        } catch (e) {
          if (g.console) console.error('[dashboard] widget ' + id, e);
          put(id, ui.errorBox(t('common.errorGeneric')));
        }
      });
    };
    return loaders[id]();
  }

  /** Side card with an icon tile, title and a "more" link. */
  function card(id, icon, title, href, linkKey, tone) {
    return '<section class="an-card dh-card" aria-labelledby="dh-h-' + id + '"><header class="dh-card-head">' +
      '<span class="dh-ico dh-ico-' + (tone || 'green') + '">' + ui.icon(icon) + '</span>' +
      '<h2 class="an-card-title" id="dh-h-' + id + '">' + esc(title) + '</h2>' +
      '<a class="dh-more" href="' + esc(href) + '">' + esc(t(linkKey || 'common.viewAll')) + ui.icon('arrow') + '</a></header>' +
      '<div id="w-' + id + '">' + ui.loading() + '</div></section>';
  }

  function greeting(name) {
    var h = new Date().getHours();
    return t(h < 12 ? 'dash.greet.morning' : h < 17 ? 'dash.greet.afternoon' : 'dash.greet.evening', { name: name });
  }
  function wxIcon(code) { return code == null ? 'cloud' : code <= 1 ? 'sun' : code <= 48 ? 'cloud' : 'rain'; }
  function stageName(k) { return AN.i18n.has('calendar.stage.' + k) ? t('calendar.stage.' + k) : k; }

  /* ---------- painters ---------- */
  function weatherHtml(env) {
    var w = env.data || {}, c = w.current || {}, d0 = (w.daily || [])[0] || {};
    var code = c.code != null ? c.code : d0.code;
    return '<div class="dh-wx-now">' + ui.icon(wxIcon(code), 'dh-wx-icon') +
      '<span class="dh-wx-temp">' + esc(num(c.temp)) + '°</span>' +
      '<span class="dh-wx-cond">' + esc(AN.i18n.has('weather.code.' + code) ? t('weather.code.' + code) : t('weather.code.unknown')) + '</span></div>' +
      '<ul class="dh-wx-meta">' +
      '<li>' + esc(t('dash.highLow', { hi: num(d0.tmax), lo: num(d0.tmin) })) + '</li>' +
      '<li>' + esc(t('dash.rainToday', { n: num(d0.rainMm, 1) })) + '</li>' +
      '<li>' + esc(t('dash.humidity', { n: num(c.humidity) })) + '</li>' +
      '<li>' + esc(t('dash.wind', { n: num(c.windKmh) })) + '</li></ul>' +
      '<a class="dh-wx-link" href="#/weather">' + esc(t('common.viewAll')) + ui.icon('arrow') + '</a>';
  }

  function journeyHtml(env) {
    var cal = env.data || {}, st = cal.stages || [];
    if (!st.length) return '';
    var spans = st.map(function (s) { return Math.max(1, U.daysBetween(s.start, s.end) + 1); });
    var total = spans.reduce(function (a, b) { return a + b; }, 0);
    var day = U.daysBetween(cal.sowingDate, today()) + 1;
    var cur = st.filter(function (s) { var td = today(); return td >= s.start && td <= s.end; })[0];
    var pct = Math.max(0, Math.min(100, (day - 0.5) / total * 100));
    var status = day < 1 ? t('dash.notSown', { date: U.formatDate(cal.sowingDate, { day: 'numeric', month: 'short' }) })
      : day > total ? t('dash.seasonDone')
      : t('dash.stageNow', { stage: cur ? stageName(cur.key) : '' }) + ' · ' + t('dash.daysToHarvest', { n: total - day });
    return '<div class="dh-j-top"><span class="dh-j-label">' + ui.icon('sprout') + esc(t('dash.journey')) + ' · <strong>' + esc(fv().cropName(cal.cropKey)) + '</strong></span>' +
      (day >= 1 && day <= total ? '<span class="dh-j-day">' + esc(t('dash.dayOf', { day: day, total: total })) + '</span>' : '') + '</div>' +
      '<div class="dh-j-bar" role="img" aria-label="' + esc(status) + '">' + st.map(function (s, i) {
        return '<span class="dh-j-seg dh-j-' + esc(s.key) + (cur && cur.key === s.key ? ' is-now' : '') + '" style="flex:' + spans[i] + ' 1 0"></span>';
      }).join('') + (day >= 1 && day <= total ? '<span class="dh-j-pin" style="left:' + pct.toFixed(1) + '%"></span>' : '') + '</div>' +
      '<div class="dh-j-legend">' + st.map(function (s, i) {
        return '<span style="flex:' + spans[i] + ' 1 0"' + (cur && cur.key === s.key ? ' class="is-now"' : '') + '>' + esc(stageName(s.key)) + '</span>';
      }).join('') + '</div>' +
      '<p class="dh-j-status">' + esc(status) + '</p>';
  }

  function irrigationHtml(env) {
    var it = (env.data || {}).today;
    if (!it) return '<p class="an-muted">' + esc(t('common.notAvailable')) + '</p>';
    var tone = it.decision === 'irrigate' ? 'warn' : it.decision === 'delay_for_rain' ? 'info' : 'ok';
    return '<p class="dh-irr-decision">' + ui.badge(t('irrigation.decision.' + it.decision), tone) + '</p>' +
      '<div class="dh-irr"><div class="dh-big">' + esc(num(it.depthMm, 1)) + '<span>' + esc(t('common.mm')) + '</span></div>' +
      '<div class="dh-irr-meta"><span>' + ui.icon('drop') + esc(t('dash.litresShort', { n: num(it.litres) })) + '</span>' +
      '<span>' + ui.icon('calendar') + esc(t('dash.nextCheck', { date: U.formatDate(it.nextCheckDate, { day: 'numeric', month: 'short' }) })) + '</span></div></div>' +
      '<p class="dh-note">' + esc(t('disclaimer.simulated')) + '</p>';
  }

  function tasksHtml(env) {
    var cal = env.data || {};
    var list = (cal.tasks || []).filter(function (x) { return x.status !== 'done'; }).slice(0, 4);
    if (!list.length) return '<p class="an-muted">' + esc(t('calendar.noTasks')) + '</p>';
    var tone = { overdue: 'bad', due: 'warn', upcoming: 'info' };
    return '<ul class="dh-tasks">' + list.map(function (x) {
      var title = x.title ? AN.tName(x.title) : (AN.i18n.has(x.titleKey) ? t(x.titleKey) : x.titleKey);
      return '<li class="dh-task dh-task-' + esc(x.status) + '"><span class="dh-date"><b>' + esc(U.formatDate(x.date, { day: 'numeric' })) + '</b>' +
        esc(U.formatDate(x.date, { month: 'short' })) + '</span><span class="dh-task-title">' + esc(title) + '</span>' + ui.badge(t('calendar.status.' + x.status), tone[x.status]) + '</li>';
    }).join('') + '</ul>';
  }

  function diseaseHtml(env) {
    var list = fv().arr(env.data), s = list[0];
    if (!s || !s.topK || !s.topK.length) {
      return '<div class="dh-empty"><p class="an-muted">' + esc(t('disease.noHistory')) + '</p><a class="an-btn an-btn-sm" href="#/disease">' + ui.icon('scan') + esc(t('dashboard.scanLeaf')) + '</a></div>';
    }
    var top = s.topK[0], p = Math.min(99, Math.round((top.probability || 0) * 100));
    return '<div class="dh-scan"><div><strong class="dh-scan-name">' + esc(top.isHealthy ? t('disease.healthy') : fv().diseaseName(top.classLabel)) + '</strong>' +
      '<div class="dh-scan-sub">' + esc(t('dash.matchOf', { p: p })) + ' · ' + esc(t('dash.scannedOn', { date: U.formatDate(String(s.createdAt).slice(0, 10), { day: 'numeric', month: 'short' }) })) + '</div></div></div>' +
      '<div class="an-meter-track mt-2"><div class="an-meter-fill ' + (p >= 70 ? 'high' : p >= 40 ? 'medium' : 'low') + '" style="width:' + p + '%"></div></div>' +
      '<p class="dh-note">' + esc(s.model && s.model.isMock ? t('disease.sampleModel') : t('disclaimer.notDiagnosis')) + '</p>';
  }

  var CAT_ICON = { irrigation: 'drop', disease: 'scan', tasks: 'calendar', calendar: 'calendar', crop: 'sprout', weather: 'cloud', soil: 'chart', fertilizer: 'sprout', planning: 'calendar' };
  function recsHtml(env) {
    var r = env.data || {}, recs = (r.recommendations || []).slice(0, 4);
    var sub = host && host.querySelector('#dh-recs-sub');
    if (sub) {
      var hot = recs.filter(function (x) { return x.priority === 'high' || x.priority === 'medium'; }).length;
      sub.textContent = (hot ? t('dash.needsAttention', { n: hot }) : t('dash.allSet')) + ' · ' + t('dashboard.overallConfidence') + ' ' + Math.round(Math.min(0.99, r.overallConfidence || 0) * 100) + '%';
    }
    if (!recs.length) return '<p class="an-muted">' + esc(t('advisor.noRecs')) + '</p>';
    return '<ol class="dh-recs">' + recs.map(function (x) {
      var pct = Math.min(99, Math.round((x.confidence || 0) * 100)), lvl = pct >= 70 ? 'high' : pct >= 40 ? 'medium' : 'low';
      var first = (x.reasoning || [])[0];
      return '<li class="dh-rec dh-rec-' + esc(x.priority) + '"><a href="#/advisor">' +
        '<span class="dh-rec-ico">' + ui.icon(CAT_ICON[x.category] || 'bulb') + '</span>' +
        '<span class="dh-rec-body"><span class="dh-rec-tags">' + ui.badge(t('common.priority.' + x.priority), fv().priorityTone(x.priority)) + ui.badge(t('fm.cat.' + x.category), 'neutral') + '</span>' +
        '<span class="dh-rec-title">' + esc(fv().recTitle(x)) + '</span>' +
        (first ? '<span class="dh-rec-why">' + esc(fv().tx('r', first)) + '</span>' : '') + '</span>' +
        '<span class="dh-rec-conf dh-conf-' + lvl + '" title="' + esc(t('common.confidence')) + '"><b>' + pct + '%</b><small>' + esc(t('common.level.' + lvl)) + '</small></span></a></li>';
    }).join('') + '</ol>';
  }

  function quickActions() {
    var items = [['#/disease', 'scan', 'dashboard.scanLeaf', 'dash.qa.scan', 'green'], ['#/croprec', 'sprout', 'dashboard.cropAdvice', 'dash.qa.crop', 'lime'],
      ['#/irrigation', 'drop', 'dashboard.planIrrigation', 'dash.qa.irr', 'blue'], ['#/advisor', 'bulb', 'nav.advisor', 'dash.qa.adv', 'sun']];
    return '<nav class="dh-actions" aria-label="' + esc(t('dashboard.quickActions')) + '">' + items.map(function (i) {
      return '<a class="dh-action" href="' + i[0] + '"><span class="dh-ico dh-ico-' + i[4] + '">' + ui.icon(i[1]) + '</span>' +
        '<span class="dh-action-text"><strong>' + esc(t(i[2])) + '</strong><small>' + esc(t(i[3])) + '</small></span>' + ui.icon('arrow', 'dh-action-go') + '</a>';
    }).join('') + '</nav>';
  }

  function heroHtml(farm, name) {
    var chips = [[ 'pin', [farm.village, farm.district].filter(Boolean).join(', ')], ['layers', t('farms.soil.' + farm.soilType)],
      ['drop', t('farms.method.' + farm.irrigationMethod)], ['farm', num(farm.areaAcres, 1) + ' ' + t('common.acres')]];
    return '<section class="dh-hero"><div class="dh-hero-main">' +
      '<p class="dh-today">' + esc(U.formatDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' })) + '</p>' +
      '<h1 tabindex="-1">' + esc(greeting(name)) + '</h1>' +
      '<a class="dh-farm" href="#/farms/' + esc(encodeURIComponent(farm.id)) + '">' + esc(farm.name) + ui.icon('arrow') + '</a>' +
      '<ul class="dh-chips">' + chips.filter(function (c) { return c[1]; }).map(function (c) { return '<li>' + ui.icon(c[0]) + esc(c[1]) + '</li>'; }).join('') + '</ul></div>' +
      '<div class="dh-wx" id="w-weather" aria-label="' + esc(t('dashboard.todayWeather')) + '">' + ui.loading() + '</div>' +
      '<div class="dh-journey" id="w-journey"></div></section>';
  }

  AN.views.dashboard = {
    render: function (el) {
      dead = false; host = el; loaders = {};
      var user = AN.store.getUser(), farm = AN.shell.activeFarm();
      var name = user ? String(user.name || '').split(' ')[0] : '';
      if (!farm) {
        el.innerHTML = '<div class="dh"><h1 tabindex="-1">' + esc(greeting(name)) + '</h1>' +
          ui.card({ html: ui.emptyState({ icon: 'farm', title: t('dashboard.noFarms'), actionHtml: '<a class="an-btn an-btn-primary" href="#/farms">' + ui.icon('plus') + esc(t('dashboard.addFarm')) + '</a>' }) }) +
          quickActions() + '</div>';
        return;
      }
      var planting = fv().activePlanting(farm), req = planting ? { farmId: farm.id, cropPlantingId: planting.id } : null;
      var needPlanting = '<div class="dh-empty"><p class="an-muted">' + esc(t('dash.noPlanting')) + '</p><a class="an-btn an-btn-sm" href="#/farms/' + esc(encodeURIComponent(farm.id)) + '">' + ui.icon('plus') + esc(t('farms.addCrop')) + '</a></div>';

      el.innerHTML = '<div class="dh">' + heroHtml(farm, name) + quickActions() +
        '<div class="dh-grid">' +
          '<section class="an-card dh-card dh-main" aria-labelledby="dh-h-recs"><header class="dh-card-head">' +
            '<span class="dh-ico dh-ico-sun">' + ui.icon('bulb') + '</span><div><h2 class="an-card-title" id="dh-h-recs">' + esc(t('dashboard.recommendations')) + '</h2>' +
            '<p class="an-card-sub" id="dh-recs-sub"></p></div>' +
            '<a class="dh-more" href="#/advisor">' + esc(t('common.viewAll')) + ui.icon('arrow') + '</a></header>' +
            '<div id="w-recs">' + ui.loading() + '</div></section>' +
          '<div class="dh-side">' +
            card('irrigation', 'drop', t('dashboard.nextIrrigation'), '#/irrigation', 'common.details', 'blue') +
            card('tasks', 'calendar', t('fm.nextTasks'), '#/calendar', 'common.viewAll', 'lime') +
            card('disease', 'scan', t('fm.latestScan'), '#/disease', 'common.details', 'green') +
          '</div></div></div>';

      unbind = U.bindActions(el, { retryWidget: function (b) { var w = b.closest('[id^="w-"]'), f = w && loaders[w.id.slice(2)]; if (f) f(); } });

      widget('weather', function () { return fv().call('weather.get', [{ lat: farm.lat, lon: farm.lon }]); }, weatherHtml);
      widget('disease', function () { return fv().call('disease.history', [{ farmId: farm.id, limit: 1 }]); }, diseaseHtml);
      if (!req) {
        put('recs', needPlanting); put('irrigation', needPlanting); put('tasks', needPlanting);
        put('journey', '<p class="dh-j-status">' + esc(t('dash.noPlanting')) + '</p>');
        return;
      }
      widget('recs', function () { return fv().call('decision.evaluate', [req]); }, recsHtml);
      widget('irrigation', function () { return fv().call('irrigation.recommend', [req]); }, irrigationHtml);
      widget('tasks', function () { return fv().call('calendar.get', [req]); }, function (env) { put('journey', journeyHtml(env)); return tasksHtml(env); });
    },
    destroy: function () { dead = true; if (unbind) unbind(); unbind = null; loaders = {}; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
