/* AgroNex AI - Crop calendar view: growth-stage bands, task list / month grid toggle, mark tasks done.
   Data: AgroNex.api.calendar.get({farmId, cropPlantingId}) -> Envelope<CropCalendar>;
         AgroNex.api.calendar.setTaskStatus({taskId, status}) -> Envelope. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui;
  function t(k, p) { return AN.i18n.t(k, p); }

  var STAGE_COLORS = { ini: '#60a5fa', dev: '#34d399', mid: '#F59E0B', late: '#a78bfa' };
  var TONE = { due: 'warn', upcoming: 'info', done: 'ok', overdue: 'bad' };
  var TONE_VAR = { due: 'var(--warn)', upcoming: 'var(--info)', done: 'var(--ok)', overdue: 'var(--bad)' };
  var S = { unbind: null, token: 0, farm: null, plantingId: '', cal: null, meta: null, mode: 'list', month: null, el: null, busy: {} };

  function cropName(key) {
    var c = AN.data && AN.data.cropsCatalog && AN.data.cropsCatalog[key];
    return c ? AN.tName(c.name) : key;
  }
  /** Prefer localized {en,hi,mr} text carried on the task, then the i18n key, then the key. */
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

  /** Local re-derivation of status when a task is un-done. */
  function derivedStatus(date) {
    var d = U.daysBetween(today(), date);
    return d < 0 ? 'overdue' : d <= 2 ? 'due' : 'upcoming';
  }

  function plantings() { return (S.farm && S.farm.crops) || []; }

  function pickerHtml() {
    var ps = plantings();
    return ui.formField({
      id: 'cal_planting', name: 'planting', label: t('calendar.selectCrop'), type: 'select', value: S.plantingId,
      options: ps.map(function (c) { return { value: c.id, label: cropName(c.cropKey) + ' · ' + t('calendar.sowing', { date: U.formatDate(c.sowingDate) }) }; }),
      attrs: 'data-action="planting"'
    });
  }

  function stageBands(cal) {
    var st = cal.stages || [];
    if (!st.length) return '';
    var spans = st.map(function (s) { return Math.max(1, U.daysBetween(s.start, s.end) + 1); });
    var td = today();
    var bar = '<div style="display:flex;border-radius:.6rem;overflow:hidden;border:1px solid var(--border)" role="list">' + st.map(function (s, i) {
      var active = td >= s.start && td <= s.end;
      return '<div role="listitem" style="flex:' + spans[i] + ' 1 0;min-width:3.2rem;background:' + (STAGE_COLORS[s.key] || '#888') + (active ? '' : 'cc') + ';color:#04210f;padding:.4rem .5rem;font-size:.78rem;' + (active ? 'outline:2px solid var(--text);outline-offset:-2px;' : '') + '">' +
        '<strong>' + esc(AN.i18n.has('calendar.stage.' + s.key) ? t('calendar.stage.' + s.key) : s.key) + '</strong>' + (active ? ' ●' : '') +
        '<div>' + esc(spans[i]) + ' ' + esc(t('common.days')) + '</div></div>';
    }).join('') + '</div>';
    var rows = st.map(function (s) {
      return '<tr><td>' + esc(AN.i18n.has('calendar.stage.' + s.key) ? t('calendar.stage.' + s.key) : s.key) + (td >= s.start && td <= s.end ? ' ' + ui.badge(t('common.today'), 'info') : '') + '</td><td>' +
        esc(U.formatDate(s.start)) + ' – ' + esc(U.formatDate(s.end)) + '</td><td class="num">' + esc(U.formatNumber(s.kc, { maximumFractionDigits: 2 })) + '</td></tr>';
    }).join('');
    return bar + '<div class="an-table-wrap mt-3"><table class="an-table"><caption class="sr-only">' + esc(t('calendar.stages')) + '</caption><thead><tr><th scope="col">' + esc(t('irrigation.stage')) +
      '</th><th scope="col">' + esc(t('common.date')) + '</th><th scope="col" class="num">Kc</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  function summary(cal) {
    var c = { overdue: 0, due: 0, upcoming: 0, done: 0 };
    (cal.tasks || []).forEach(function (k) { if (c[k.status] !== undefined) c[k.status]++; });
    return '<div class="an-grid an-grid-4 mb-3">' + ['overdue', 'due', 'upcoming', 'done'].map(function (s) {
      return '<div class="an-stat" style="border-left:4px solid ' + TONE_VAR[s] + '"><div class="an-stat-label"><span>' + esc(statusLabel(s)) + '</span></div><div class="an-stat-value">' + c[s] + '</div></div>';
    }).join('') + '</div>';
  }

  function taskRow(k) {
    var notes = taskNotes(k), done = k.status === 'done', busy = S.busy[k.id];
    return '<li style="list-style:none;border-left:4px solid ' + TONE_VAR[k.status] + ';padding:.6rem .8rem;margin:.5rem 0;background:var(--surface2);border-radius:.6rem">' +
      '<div class="flex flex-wrap items-center justify-between gap-2"><div><strong' + (done ? ' style="text-decoration:line-through;opacity:.8"' : '') + '>' + esc(taskTitle(k)) + '</strong>' +
      '<div class="an-muted text-sm">' + esc(U.formatWeekday(k.date)) + ' · ' + esc(typeLabel(k.type)) + '</div></div>' +
      '<div class="flex items-center gap-2">' + ui.badge(statusLabel(k.status), TONE[k.status]) +
      '<button type="button" class="an-btn an-btn-sm' + (done ? '' : ' an-btn-primary') + '" data-action="toggle" data-id="' + esc(k.id) + '"' + (busy ? ' disabled' : '') + '>' +
      esc(done ? t('cal2.undo') : t('calendar.markDone')) + '</button></div></div>' +
      (notes ? '<div class="an-muted text-sm mt-1">' + esc(notes) + '</div>' : '') + '</li>';
  }

  function listHtml(cal) {
    var tasks = cal.tasks || [];
    if (!tasks.length) return ui.emptyState({ icon: 'calendar', title: t('calendar.noTasks') });
    return '<ul style="padding:0;margin:0">' + tasks.map(taskRow).join('') + '</ul>';
  }

  function monthKey(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); }
  function gridHtml(cal) {
    var tasks = cal.tasks || [];
    if (!S.month) S.month = monthKey(new Date());
    var y = +S.month.slice(0, 4), m = +S.month.slice(5, 7) - 1;
    var first = new Date(y, m, 1), lead = (first.getDay() + 6) % 7, dim = new Date(y, m + 1, 0).getDate();
    var by = {};
    tasks.forEach(function (k) { (by[k.date] = by[k.date] || []).push(k); });
    var td = today();
    var head = '';
    for (var i = 0; i < 7; i++) head += '<div class="an-muted text-xs" style="text-align:center;padding:.2rem">' + esc(U.formatDate(new Date(2024, 0, 1 + i), { weekday: 'short' })) + '</div>';
    var cells = '';
    for (var b = 0; b < lead; b++) cells += '<div></div>';
    for (var d = 1; d <= dim; d++) {
      var iso = y + '-' + ('0' + (m + 1)).slice(-2) + '-' + ('0' + d).slice(-2), items = by[iso] || [];
      cells += '<div style="min-height:4.6rem;border:1px solid ' + (iso === td ? 'var(--ring)' : 'var(--border)') + ';border-radius:.5rem;padding:.2rem .3rem;background:var(--surface);overflow:hidden">' +
        '<div class="text-xs ' + (iso === td ? 'font-bold' : 'an-muted') + '">' + d + '</div>' +
        items.slice(0, 3).map(function (k) {
          return '<div class="text-xs" title="' + esc(taskTitle(k) + ' - ' + statusLabel(k.status)) + '" style="border-left:3px solid ' + TONE_VAR[k.status] + ';padding-left:.25rem;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(taskTitle(k)) + '</div>';
        }).join('') + (items.length > 3 ? '<div class="text-xs an-muted">+' + (items.length - 3) + '</div>' : '') + '</div>';
    }
    var title = U.formatDate(first, { month: 'long', year: 'numeric' });
    return '<div class="flex items-center justify-between mb-2"><button type="button" class="an-btn an-btn-sm" data-action="month-prev" aria-label="' + esc(t('cal2.prevMonth')) + '">‹</button>' +
      '<strong aria-live="polite">' + esc(title) + '</strong><button type="button" class="an-btn an-btn-sm" data-action="month-next" aria-label="' + esc(t('cal2.nextMonth')) + '">›</button></div>' +
      '<div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px">' + head + cells + '</div>' +
      '<div class="flex flex-wrap gap-2 mt-3">' + ['overdue', 'due', 'upcoming', 'done'].map(function (s) { return ui.badge(statusLabel(s), TONE[s]); }).join('') + '</div>';
  }

  /** Pure builder for the calendar body (also used by tests). */
  function bodyHtml(cal, meta) {
    var seg = '<div class="an-seg" role="group" aria-label="' + esc(t('cal2.view')) + '">' +
      '<button type="button" data-action="mode" data-mode="list" aria-pressed="' + (S.mode === 'list') + '">' + esc(t('cal2.list')) + '</button>' +
      '<button type="button" data-action="mode" data-mode="month" aria-pressed="' + (S.mode === 'month') + '">' + esc(t('cal2.month')) + '</button></div>';
    return ui.sampleBanner(meta) +
      '<p class="an-muted mb-3">' + esc(cropName(cal.cropKey)) + ' · ' + esc(t('calendar.sowing', { date: U.formatDate(cal.sowingDate) })) + '</p>' +
      ui.card({ title: t('calendar.stages'), html: stageBands(cal) }) + '<div class="mt-4"></div>' + summary(cal) +
      ui.card({ title: t('calendar.tasks'), actionsHtml: seg, html: S.mode === 'month' ? gridHtml(cal) : listHtml(cal), footerHtml: '<span class="an-muted text-sm">' + esc(t('calendar.sampleNote')) + '</span>' });
  }

  function paint() {
    var body = S.el && S.el.querySelector('#cal-body');
    if (body && S.cal) { body.innerHTML = bodyHtml(S.cal, S.meta); AN.i18n.applyDom(body); }
  }

  function load() {
    var my = ++S.token, body = S.el.querySelector('#cal-body');
    if (body) body.innerHTML = ui.loading();
    return Promise.resolve(AN.api.calendar.get({ farmId: S.farm.id, cropPlantingId: S.plantingId })).then(function (env) {
      if (my !== S.token) return;
      body = S.el.querySelector('#cal-body'); if (!body) return;
      if (!env || !env.ok) {
        body.innerHTML = ui.errorBox(env && env.error, { retryAction: env && env.error && env.error.code === 'NETWORK' ? 'retry' : null });
        return;
      }
      if (!env.data || !(env.data.stages || []).length) { body.innerHTML = ui.emptyState({ icon: 'calendar', title: t('calendar.noTasks') }); return; }
      S.cal = env.data; S.meta = env.meta;
      S.month = null;
      paint();
    });
  }

  function toggle(id) {
    if (!S.cal || S.busy[id]) return;
    var k = S.cal.tasks.filter(function (x) { return x.id === id; })[0];
    if (!k) return;
    var prev = k.status, next = prev === 'done' ? derivedStatus(k.date) : 'done';
    k.status = next; S.busy[id] = true; paint();
    Promise.resolve(AN.api.calendar.setTaskStatus({ taskId: id, status: next })).then(function (env) {
      delete S.busy[id];
      if (!env || !env.ok) { k.status = prev; ui.toast(ui.errorMessage(env && env.error), 'error'); }
      paint();
    });
  }

  AN.views.calendar = {
    render: function (el, params, query) {
      S.el = el; S.cal = null; S.busy = {}; S.mode = 'list'; S.month = null;
      S.farm = AN.shell && AN.shell.activeFarm ? AN.shell.activeFarm() : null;
      var head = '<h1 class="text-2xl font-bold">' + esc(t('calendar.title')) + '</h1><p class="an-muted mb-3">' + esc(t('calendar.subtitle')) + '</p>';
      var ps = plantings();
      if (!S.farm || !ps.length) {
        el.innerHTML = head + ui.emptyState({ icon: 'calendar', title: t('calendar.noPlanting'), actionHtml: '<a class="an-btn an-btn-primary" href="#/farms">' + esc(S.farm ? t('farms.addCrop') : t('dashboard.addFarm')) + '</a>' });
        return;
      }
      var want = query && query.planting;
      var sel = ps.filter(function (c) { return c.id === want; })[0] || ps.filter(function (c) { return c.status === 'growing'; })[0] || ps[0];
      S.plantingId = sel.id;
      el.innerHTML = head + '<div style="max-width:28rem">' + pickerHtml() + '</div><div id="cal-body"></div>';
      S.unbind = U.bindActions(el, {
        planting: function (s) { S.plantingId = s.value; load(); },
        retry: function () { load(); },
        mode: function (b) { S.mode = b.getAttribute('data-mode') === 'month' ? 'month' : 'list'; paint(); },
        toggle: function (b) { toggle(b.getAttribute('data-id')); },
        'month-prev': function () { shift(-1); },
        'month-next': function () { shift(1); }
      });
      return load();
    },
    destroy: function () { S.token++; if (S.unbind) { S.unbind(); S.unbind = null; } },
    _bodyHtml: bodyHtml, _setMode: function (m) { S.mode = m; }
  };

  function shift(n) {
    if (!S.month) S.month = monthKey(new Date());
    var d = new Date(+S.month.slice(0, 4), +S.month.slice(5, 7) - 1 + n, 1);
    S.month = monthKey(d); paint();
  }
})(typeof window !== 'undefined' ? window : globalThis);
