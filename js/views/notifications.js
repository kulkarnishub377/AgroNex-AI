/* AgroNex AI - notifications list with mark-read (Preview). */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui, fv = AN.fv;
  function t(k, p) { return AN.i18n.t(k, p); }

  var unbind = null, dead = false, host = null, items = [];
  var TYPES = ['irrigation', 'weather', 'disease', 'task', 'system'];
  var TONE = { irrigation: 'info', weather: 'info', disease: 'warn', task: 'ok', system: 'neutral' };

  function text(v) { return v && typeof v === 'object' ? AN.tName(v) : (v == null ? '' : String(v)); }

  /** Pure builder (also used by the smoke test). */
  function listHtml(list) {
    if (!list.length) return ui.emptyState({ icon: 'bell', title: t('stub.notifications.empty') });
    return '<ul class="an-list-plain" style="list-style:none;padding:0;margin:0">' + list.map(function (n) {
      var type = TYPES.indexOf(n.type) >= 0 ? n.type : 'system';
      var link = n.link && /^#\//.test(n.link) ? '<a class="an-btn an-btn-sm" href="' + esc(n.link) + '">' + esc(t('common.details')) + '</a>' : '';
      return '<li class="an-card mb-2" style="padding:.75rem;' + (n.read ? '' : 'border-color:var(--ring)') + '"><div class="flex flex-wrap items-start justify-between gap-2">' +
        '<div><div class="flex flex-wrap items-center gap-2">' + (n.read ? '' : '<span class="an-badge an-badge-info">' + esc(t('fm.notif.new')) + '</span>') +
        ui.badge(t('fm.notif.type.' + type), TONE[type]) + '<strong>' + esc(text(n.title)) + '</strong></div>' +
        '<p class="text-sm mt-1">' + esc(text(n.body)) + '</p>' +
        '<p class="an-muted text-xs">' + esc(U.formatDateTime(n.createdAt)) + '</p></div>' +
        '<div class="flex gap-2">' + link + (n.read ? '' : '<button type="button" class="an-btn an-btn-sm" data-action="markRead" data-id="' + esc(n.id) + '">' + esc(t('stub.notifications.markRead')) + '</button>') + '</div></div></li>';
    }).join('') + '</ul>';
  }

  function paint() {
    var unread = items.filter(function (n) { return !n.read; }).length;
    host.querySelector('#nt-body').innerHTML = (unread ? '<div class="mb-3"><button type="button" class="an-btn an-btn-sm" data-action="markAll">' + esc(t('stub.notifications.markAll')) + ' (' + unread + ')</button></div>' : '') + listHtml(items);
  }

  function load() {
    var box = host.querySelector('#nt-body');
    box.innerHTML = ui.loading();
    return fv.call('notifications.list').then(function (env) {
      if (dead) return;
      if (!env.ok) { box.innerHTML = fv.errBox(env, 'retry'); return; }
      items = fv.arr(env.data, 'items').slice().sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; });
      paint();
    });
  }

  function mark(ids) {
    return Promise.all(ids.map(function (id) { return fv.call('notifications.markRead', [id]); })).then(function (res) {
      if (dead) return;
      var failed = 0;
      res.forEach(function (env, i) {
        if (env.ok) items.forEach(function (n) { if (n.id === ids[i]) n.read = true; }); else failed++;
      });
      if (failed) ui.toast(t('common.errorGeneric'), 'error');
      paint();
    });
  }

  AN.views.notifications = {
    listHtml: listHtml,
    render: function (el) {
      dead = false; host = el;
      el.innerHTML = '<div class="flex flex-wrap items-center gap-2 mb-4"><h1 tabindex="-1">' + esc(t('stub.notifications.title')) + '</h1>' + ui.badge(t('common.preview'), 'info') + '</div>' +
        '<div class="an-banner an-banner-info" role="note">' + ui.icon('info') + '<div>' + esc(t('stub.previewNote')) + '</div></div><div id="nt-body"></div>';
      unbind = U.bindActions(el, {
        retry: function () { load(); },
        markRead: function (b) { mark([b.getAttribute('data-id')]); },
        markAll: function () { mark(items.filter(function (n) { return !n.read; }).map(function (n) { return n.id; })); }
      });
      return load();
    },
    destroy: function () { dead = true; if (unbind) unbind(); unbind = null; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
