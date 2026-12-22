/* AgroNex AI v4 - Notifications view (Preview).
   Uses fixed POST /api/notifications/read-all endpoint via API facade, All/Unread filters, live badge sync. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui, fv = AN.fv;
  function t(k, p) { return AN.i18n.t(k, p); }

  var unbind = null, dead = false, host = null, items = [], filter = 'all';
  var TYPES = ['irrigation', 'weather', 'disease', 'task', 'market', 'system'];
  var TONE = { irrigation: 'info', weather: 'info', disease: 'warn', task: 'ok', market: 'ok', system: 'neutral' };
  function rupees(n) { return '₹' + U.formatNumber(n, { maximumFractionDigits: 0 }); }
  function produce(key) {
    var c = ((AN.data.mandi || {}).commodities || []).filter(function (x) { return x.key === key; })[0];
    return c ? AN.tName(c.name) : String(key || '');
  }
  /** Server notifications carry a payload that is translated here; others have ready {en,hi,mr} or plain text. */
  function titleOf(n) {
    var p = n.payload || {}, crop = p.cropKey ? fv.cropName(p.cropKey) : '';
    if (p.kind === 'price') return t('nt.priceTitle', { crop: produce(p.commodity), amount: rupees(p.price), market: p.market });
    if (p.kind === 'interest') return t('nt.interestTitle', { crop: produce(p.commodity) });
    if (p.kind === 'advice') return fv.recTitle(p) + (crop ? ' (' + crop + ')' : '');
    if (p.kind === 'task') return t('nt.taskTitle', { task: AN.tName(p.taskTitle), crop: crop });
    return text(n.title);
  }
  function bodyOf(n) {
    var p = n.payload || {};
    if (p.kind === 'price') return t('nt.priceBody.' + p.direction, { target: rupees(p.target), date: U.formatDate(p.date) });
    if (p.kind === 'interest') return t('nt.interestBody', { buyer: p.buyer, phone: p.phone });
    if (p.kind === 'advice') return fv.tx('r', p.item) + ' ' + p.farm;
    if (p.kind === 'task') return t('nt.taskDue', { date: U.formatDate(p.date), farm: p.farm }) + ' ' + AN.tName(p.taskNotes);
    return text(n.body);
  }
  function text(v) { return v && typeof v === 'object' ? AN.tName(v) : (v == null ? '' : String(v)); }

  function listHtml(list) {
    var shown = filter === 'unread' ? list.filter(function (n) { return !n.read; }) : list;
    if (!shown.length) return ui.card({ html: ui.emptyState({ icon: 'bell', title: t(filter === 'unread' ? 'v4.notif.noneUnread' : 'stub.notifications.empty') }) });
    return '<ul class="an-list-plain flex flex-col gap-2">' + shown.map(function (n) {
      var type = TYPES.indexOf(n.type) >= 0 ? n.type : 'system';
      var link = n.link && /^#\//.test(n.link) ? '<a class="an-btn an-btn-sm an-btn-soft" href="' + esc(n.link) + '">' + esc(t('common.details')) + '</a>' : '';
      return '<li class="an-card an-card-tight" style="' + (n.read ? '' : 'border-left:3px solid var(--primary)') + '">' +
        '<div class="flex flex-wrap items-start justify-between gap-2">' +
        '<div class="flex-1" style="min-width:0"><div class="flex flex-wrap items-center gap-1">' +
        (n.read ? '' : ui.badge(t('fm.notif.new'), 'ok')) +
        ui.badge(t('fm.notif.type.' + type), TONE[type]) +
        '<strong class="text-sm">' + esc(titleOf(n)) + '</strong></div>' +
        '<p class="text-xs mt-1">' + esc(bodyOf(n)) + '</p>' +
        '<p class="an-muted text-xs mt-1">' + esc(U.formatDateTime(n.createdAt)) + '</p></div>' +
        '<div class="flex gap-1">' + link + (n.read ? '' : '<button type="button" class="an-btn an-btn-sm" data-action="markRead" data-id="' + esc(n.id) + '">' + esc(t('stub.notifications.markRead')) + '</button>') + '</div></div></li>';
    }).join('') + '</ul>';
  }

  function paint() {
    var unread = items.filter(function (n) { return !n.read; }).length;
    var bar = '<div class="flex flex-wrap items-center justify-between gap-2 mb-2">' +
      '<div class="an-chip-row">' +
        '<button type="button" class="an-chip" data-action="filter" data-f="all" aria-pressed="' + (filter === 'all') + '">' + esc(t('v4.notif.all')) + ' (' + items.length + ')</button>' +
        '<button type="button" class="an-chip" data-action="filter" data-f="unread" aria-pressed="' + (filter === 'unread') + '">' + esc(t('v4.notif.unread')) + ' (' + unread + ')</button>' +
      '</div>' +
      (unread ? '<button type="button" class="an-btn an-btn-sm" data-action="markAll">' + ui.icon('check') + esc(t('stub.notifications.markAll')) + '</button>' : '') + '</div>';
    host.querySelector('#nt-body').innerHTML = bar + listHtml(items);
  }

  function load() {
    var box = host.querySelector('#nt-body'); box.innerHTML = ui.loading();
    return fv.call('notifications.list').then(function (env) {
      if (dead) return;
      if (!env.ok) { box.innerHTML = fv.errBox(env, 'retry'); return; }
      items = fv.arr(env.data, 'items').slice().sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; });
      paint();
    });
  }

  AN.views.notifications = {
    listHtml: listHtml,
    render: function (el) {
      dead = false; host = el; filter = 'all';
      el.innerHTML = ui.pageHead({ title: t('stub.notifications.title'), actionsHtml: ui.badge(t('common.preview'), 'info') }) + '<div id="nt-body"></div>';
      unbind = U.bindActions(el, {
        retry: function () { load(); },
        filter: function (b) { filter = b.getAttribute('data-f') === 'unread' ? 'unread' : 'all'; paint(); },
        markRead: function (b) {
          var id = b.getAttribute('data-id');
          fv.call('notifications.markRead', [id]).then(function (env) {
            if (dead) return;
            if (!env.ok) { ui.toast(t('common.errorGeneric'), 'error'); return; }
            items.forEach(function (n) { if (n.id === id) n.read = true; });
            paint();
          });
        },
        markAll: function () {
          fv.call('notifications.markRead', ['all']).then(function (env) {
            if (dead) return;
            if (!env.ok) { ui.toast(t('common.errorGeneric'), 'error'); return; }
            items.forEach(function (n) { n.read = true; });
            paint();
          });
        }
      });
      return load();
    },
    destroy: function () { dead = true; if (unbind) unbind(); unbind = null; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
