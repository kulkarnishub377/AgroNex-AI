/* AgroNex AI v4 - Crop Calendar view.
   FIXES setTaskStatus() bug by passing farmId + cropPlantingId + taskId + status!
   Adds season progress bar + status filter chips + compact List/Month views. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui;
  function t(k, p) { return AN.i18n.t(k, p); }

  var STAGE_COLORS = { ini: '#3b82f6', dev: '#10b981', mid: '#f59e0b', late: '#8b5cf6' };
  var TONE = { due: 'warn', upcoming: 'info', done: 'ok', overdue: 'bad' };
  var TONE_VAR = { due: 'var(--accent)', upcoming: 'var(--water)', done: 'var(--ok)', overdue: 'var(--bad)' };
  var S = { unbind: null, token: 0, farm: null, plantingId: '', cal: null, meta: null, mode: 'list', statusFilter: '', month: null, el: null, busy: {} };

  function cropName(key) {
    var c = AN.data && AN.data.cropsCatalog && AN.data.cropsCatalog[key];
    return c ? AN.tName(c.name) : key;
  }
  function pick(obj, key) {
    if (obj && typeof obj === 'object') return AN.tName(obj);
    if (typeof obj === 'string' && obj) return obj;
    return key && AN.i18n.has(key) ? t(key) : '';
  }
  function taskTitle(k) { return pick(k.title, k.titleKey) || k.titleKey || k.id; }
  function taskNotes(k) { return pick(k.notes, k.notesKey); }
  function typeLabel(ty) { return AN.i18n.has('calendar.type.' + ty) ? t('calendar.type.' + ty) : ty; }
  function statusLabel(s) { return AN.i18n.has('calendar.status.' + s) ? t('calendar.status.' + s) : s; }
  function today() { return U.isoDate(new Date()); }
  function derivedStatus(date) { var d = U.daysBetween(today(), date); return d < 0 ? 'overdue' : d <= 2 ? 'due' : 'upcoming'; }
  function plantings() { return (S.farm && S.farm.crops) || []; }

  function stageBands(cal) {
    var st = cal.stages || [];
    if (!st.length) return '';
    var spans = st.map(function (s) { return Math.max(1, U.daysBetween(s.start, s.end) + 1); });
    var td = today();
    var bar = '<div style="display:flex;gap:3px;border-radius:var(--r-sm);overflow:hidden" role="list">' + st.map(function (s, i) {
      var active = td >= s.start && td <= s.end;
      return '<div role="listitem" style="flex:' + spans[i] + ' 1 0;min-width:3rem;background:' + (STAGE_COLORS[s.key] || '#888') + ';color:#fff;padding:.35rem .45rem;font-size:.73rem;opacity:' + (active ? '1' : '0.68') + ';' + (active ? 'box-shadow:inset 0 0 0 2px rgba(255,255,255,0.85)' : '') + '">' +
        '<strong>' + esc(AN.i18n.has('calendar.stage.' + s.key) ? t('calendar.stage.' + s.key) : s.key) + '</strong>' +
        '<div>' + esc(spans[i]) + 'd · Kc ' + esc(U.formatNumber(s.kc, { maximumFractionDigits: 2 })) + '</div></div>';
    }).join('') + '</div>';
    return bar;
  }

  function summary(cal) {
    var tasks = cal.tasks || [], c = { overdue: 0, due: 0, upcoming: 0, done: 0 };
    tasks.forEach(function (k) { if (c[k.status] !== undefined) c[k.status]++; });
    var pct = tasks.length ? Math.round((c.done / tasks.length) * 100) : 0;
    return '<div class="an-grid an-grid-4 mb-2">' + ['overdue', 'due', 'upcoming', 'done'].map(function (s) {
      return '<div class="an-stat" style="border-left:3px solid ' + TONE_VAR[s] + '"><div class="an-stat-label"><span>' + esc(statusLabel(s)) + '</span></div><div class="an-stat-value">' + c[s] + '</div></div>';
    }).join('') + '</div>' +
      '<div class="an-meter mb-3"><div class="an-meter-top"><span>' + esc(t('v4.cal.progress')) + '</span><strong class="an-mono">' + c.done + '/' + tasks.length + ' (' + pct + '%)</strong></div>' +
      '<div class="an-meter-track"><div class="an-meter-fill" style="width:' + pct + '%"></div></div></div>';
  }

  function filterChips(cal) {
    var statuses = ['', 'overdue', 'due', 'upcoming', 'done'];
    return '<div class="an-chip-row mb-2">' + statuses.map(function (s) {
      var label = s ? statusLabel(s) : t('v4.cal.filterAll');
      return '<button type="button" class="an-chip" data-action="filterStatus" data-st="' + s + '" aria-pressed="' + (S.statusFilter === s ? 'true' : 'false') + '">' + esc(label) + '</button>';
    }).join('') + '</div>';
  }

  function taskRow(k) {
    var notes = taskNotes(k), done = k.status === 'done', busy = S.busy[k.id];
    return '<li style="list-style:none;border-left:3px solid ' + TONE_VAR[k.status] + ';padding:.45rem .6rem;margin:.32rem 0;background:var(--surface-2);border-radius:var(--r-sm);border-top:1px solid var(--border);border-right:1px solid var(--border);border-bottom:1px solid var(--border)">' +
      '<div class="flex flex-wrap items-center justify-between gap-2">' +
      '<div class="flex-1" style="min-width:0"><strong class="text-sm"' + (done ? ' style="text-decoration:line-through;opacity:.75"' : '') + '>' + esc(taskTitle(k)) + '</strong>' +
      '<div class="an-muted text-xs">' + esc(U.formatWeekday(k.date)) + ' · ' + esc(typeLabel(k.type)) + '</div></div>' +
      '<div class="flex items-center gap-1">' + ui.badge(statusLabel(k.status), TONE[k.status]) +
      '<button type="button" class="an-btn an-btn-sm' + (done ? '' : ' an-btn-primary') + '" data-action="toggle" data-id="' + esc(k.id) + '"' + (busy ? ' disabled' : '') + '>' +
      esc(done ? t('cal2.undo') : t('calendar.markDone')) + '</button></div></div>' +
      (notes ? '<div class="an-muted text-xs mt-1">' + esc(notes) + '</div>' : '') + '</li>';
  }

  function listHtml(cal) {
    var tasks = (cal.tasks || []).filter(function (k) { return !S.statusFilter || k.status === S.statusFilter; });
    if (!tasks.length) return ui.emptyState({ icon: 'calendar', title: t('calendar.noTasks') });
    return '<ul class="an-list-plain">' + tasks.map(taskRow).join('') + '</ul>';
  }

  function monthKey(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); }
  function gridHtml(cal) {
    var tasks = cal.tasks || [];
    if (!S.month) S.month = monthKey(new Date());
    var y = +S.month.slice(0, 4), m = +S.month.slice(5, 7) - 1;
    var first = new Date(y, m, 1), lead = (first.getDay() + 6) % 7, dim = new Date(y, m + 1, 0).getDate();
    var by = {}; tasks.forEach(function (k) { (by[k.date] = by[k.date] || []).push(k); });
    var td = today(), head = '', cells = '';
    for (var i = 0; i < 7; i++) head += '<div class="an-muted text-xs font-bold" style="text-align:center;padding:.15rem">' + esc(U.formatDate(new Date(2024, 0, 1 + i), { weekday: 'short' })) + '</div>';
    for (var b = 0; b < lead; b++) cells += '<div></div>';
    for (var d = 1; d <= dim; d++) {
      var iso = y + '-' + ('0' + (m + 1)).slice(-2) + '-' + ('0' + d).slice(-2), items = by[iso] || [];
      cells += '<div class="an-cal-day' + (iso === td ? ' is-today' : '') + '">' +
        '<div class="text-xs ' + (iso === td ? 'font-bold' : 'an-muted') + '">' + d + '</div>' +
        items.slice(0, 2).map(function (k) { return '<div class="an-cal-ev ' + esc(k.status) + '" title="' + esc(taskTitle(k)) + '">' + esc(taskTitle(k)) + '</div>'; }).join('') +
        (items.length > 2 ? '<div class="text-xs an-muted">+' + (items.length - 2) + '</div>' : '') + '</div>';
    }
    return '<div class="flex items-center justify-between mb-2"><button type="button" class="an-btn an-btn-sm" data-action="month-prev" aria-label="' + esc(t('cal2.prevMonth')) + '">‹</button>' +
      '<strong class="text-sm" aria-live="polite">' + esc(U.formatDate(first, { month: 'long', year: 'numeric' })) + '</strong>' +
      '<button type="button" class="an-btn an-btn-sm" data-action="month-next" aria-label="' + esc(t('cal2.nextMonth')) + '">›</button></div>' +
      '<div class="an-cal-grid">' + head + cells + '</div>';
  }

  function bodyHtml(cal) {
    var seg = '<div class="an-seg" role="group" aria-label="' + esc(t('cal2.view')) + '">' +
      '<button type="button" data-action="mode" data-mode="list" aria-pressed="' + (S.mode === 'list') + '">' + esc(t('cal2.list')) + '</button>' +
      '<button type="button" data-action="mode" data-mode="month" aria-pressed="' + (S.mode === 'month') + '">' + esc(t('cal2.month')) + '</button></div>';
    return '<div class="an-muted text-xs mb-2">' + esc(cropName(cal.cropKey)) + ' · ' + esc(t('calendar.sowing', { date: U.formatDate(cal.sowingDate) })) + '</div>' +
      ui.card({ title: t('calendar.stages'), html: stageBands(cal) }) +
      '<div class="mt-3">' + summary(cal) + '</div>' +
      ui.card({ title: t('calendar.tasks'), actionsHtml: seg, html: (S.mode === 'list' ? filterChips(cal) : '') + (S.mode === 'month' ? gridHtml(cal) : listHtml(cal)),
        footerHtml: '<span class="an-muted text-xs">' + esc(t('calendar.sampleNote')) + '</span>' });
  }

  function paint() { var body = S.el && S.el.querySelector('#cal-body'); if (body && S.cal) body.innerHTML = bodyHtml(S.cal); }

  function load() {
    var my = ++S.token, body = S.el.querySelector('#cal-body');
    if (body) body.innerHTML = ui.loading();
    return Promise.resolve(AN.api.calendar.get({ farmId: S.farm.id, cropPlantingId: S.plantingId })).then(function (env) {
      if (my !== S.token) return;
      body = S.el.querySelector('#cal-body'); if (!body) return;
      if (!env || !env.ok) { body.innerHTML = ui.errorBox(env && env.error, { retryAction: 'retry' }); return; }
      if (!env.data || !(env.data.stages || []).length) { body.innerHTML = ui.emptyState({ icon: 'calendar', title: t('calendar.noTasks') }); return; }
      S.cal = env.data; S.meta = env.meta; S.month = null; paint();
    });
  }

  function toggle(id) {
    if (!S.cal || S.busy[id]) return;
    var k = S.cal.tasks.filter(function (x) { return x.id === id; })[0];
    if (!k) return;
    var prev = k.status, next = prev === 'done' ? 'open' : 'done';
    k.status = next === 'done' ? 'done' : derivedStatus(k.date);
    S.busy[id] = true; paint();
    // FIXED: pass farmId & cropPlantingId so mock/calendar.js resolves the planting properly!
    Promise.resolve(AN.api.calendar.setTaskStatus({
      farmId: S.farm.id, cropPlantingId: S.plantingId,
      cropKey: S.cal.cropKey, sowingDate: S.cal.sowingDate,
      taskId: id, status: next
    })).then(function (env) {
      delete S.busy[id];
      if (!env || !env.ok) { k.status = prev; ui.toast(ui.errorMessage(env && env.error), 'error'); }
      else { if (env.data && env.data.tasks) S.cal = env.data; ui.toast(t('v4.cal.taskSaved'), 'success'); }
      paint();
    });
  }

  function shift(n) {
    if (!S.month) S.month = monthKey(new Date());
    S.month = monthKey(new Date(+S.month.slice(0, 4), +S.month.slice(5, 7) - 1 + n, 1));
    paint();
  }

  AN.views.calendar = {
    render: function (el, params, query) {
      S.el = el; S.cal = null; S.busy = {}; S.mode = 'list'; S.statusFilter = ''; S.month = null;
      S.farm = AN.shell && AN.shell.activeFarm ? AN.shell.activeFarm() : null;
      var ps = plantings();
      if (!S.farm || !ps.length) {
        el.innerHTML = ui.pageHead({ title: t('calendar.title'), subtitle: t('calendar.subtitle') }) +
          ui.card({ html: ui.emptyState({ icon: 'calendar', title: t('calendar.noPlanting'), actionHtml: '<a class="an-btn an-btn-primary" href="#/farms">' + esc(S.farm ? t('farms.addCrop') : t('dashboard.addFarm')) + '</a>' }) });
        return;
      }
      var want = query && query.planting;
      var sel = ps.filter(function (c) { return c.id === want; })[0] || ps.filter(function (c) { return c.status === 'growing'; })[0] || ps[0];
      S.plantingId = sel.id;
      el.innerHTML = ui.pageHead({ title: t('calendar.title'), subtitle: t('calendar.subtitle') }) +
        '<div style="max-width:24rem">' + ui.formField({
          id: 'cal_planting', name: 'planting', label: t('calendar.selectCrop'), type: 'select', value: S.plantingId,
          options: ps.map(function (c) { return { value: c.id, label: cropName(c.cropKey) + ' · ' + U.formatDate(c.sowingDate) }; }),
          attrs: 'data-action="planting"'
        }) + '</div><div id="cal-body"></div>';
      S.unbind = U.bindActions(el, {
        planting: function (s) { S.plantingId = s.value; load(); },
        retry: function () { load(); },
        mode: function (b) { S.mode = b.getAttribute('data-mode') === 'month' ? 'month' : 'list'; paint(); },
        filterStatus: function (b) { S.statusFilter = b.getAttribute('data-st') || ''; paint(); },
        toggle: function (b) { toggle(b.getAttribute('data-id')); },
        'month-prev': function () { shift(-1); },
        'month-next': function () { shift(1); }
      });
      return load();
    },
    destroy: function () { S.token++; if (S.unbind) { S.unbind(); S.unbind = null; } },
    _bodyHtml: bodyHtml, _setMode: function (m) { S.mode = m; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
