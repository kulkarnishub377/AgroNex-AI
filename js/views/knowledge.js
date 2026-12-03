/* AgroNex AI - knowledge base: searchable article cards with source and last-updated (Preview, sample content). */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui, fv = AN.fv;
  function t(k, p) { return AN.i18n.t(k, p); }

  var unbind = null, dead = false, host = null, all = [], filter = { q: '', cat: '' };
  var CATS = ['water', 'soil', 'disease', 'weather', 'crops', 'ai'];

  function text(v) { return v && typeof v === 'object' ? AN.tName(v) : (v == null ? '' : String(v)); }

  function matches(k, q, cat) {
    if (cat && k.category !== cat) return false;
    if (!q) return true;
    var hay = [text(k.title), text(k.summary), (k.tags || []).join(' '), k.category].join(' ').toLowerCase();
    return q.toLowerCase().split(/\s+/).filter(Boolean).every(function (w) { return hay.indexOf(w) >= 0; });
  }

  /** Pure builder: cards for the filtered list. */
  function cardsHtml(list, q, cat) {
    var shown = list.filter(function (k) { return matches(k, q, cat); });
    if (!shown.length) return ui.emptyState({ icon: 'book', title: t('stub.knowledge.empty') });
    return '<div class="an-grid an-grid-3">' + shown.map(function (k) {
      var cat2 = CATS.indexOf(k.category) >= 0 ? t('fm.kb.cat.' + k.category) : esc(k.category || '');
      return ui.card({
        title: text(k.title),
        html: '<div class="mb-2">' + (CATS.indexOf(k.category) >= 0 ? ui.badge(cat2, 'info') : ui.badge(k.category || '', 'info')) + '</div><p>' + esc(text(k.summary)) + '</p>' +
          (k.tags && k.tags.length ? '<p class="mt-2">' + k.tags.map(function (x) { return ui.badge(x, 'neutral'); }).join(' ') + '</p>' : ''),
        footerHtml: '<span class="an-muted text-xs">' + esc(t('common.source')) + ': ' + esc(k.source ? text(k.source) : t('fm.kb.sampleSource')) + ' &middot; ' +
          esc(t('fm.kb.lastUpdated')) + ': ' + esc(k.updatedAt ? U.formatDate(String(k.updatedAt).slice(0, 10)) : t('fm.kb.noDate')) + '</span>'
      });
    }).join('') + '</div>';
  }

  function repaint() { host.querySelector('#kb-list').innerHTML = cardsHtml(all, filter.q, filter.cat); }

  function load() {
    var box = host.querySelector('#kb-list');
    box.innerHTML = ui.loading();
    return fv.call('knowledge.list').then(function (env) {
      if (dead) return;
      if (!env.ok) { box.innerHTML = fv.errBox(env, 'retry'); return; }
      all = fv.arr(env.data, 'items');
      repaint();
    });
  }

  AN.views.knowledge = {
    cardsHtml: cardsHtml,
    render: function (el) {
      dead = false; host = el; filter = { q: '', cat: '' };
      el.innerHTML = '<div class="flex flex-wrap items-center gap-2 mb-4"><h1 tabindex="-1">' + esc(t('stub.knowledge.title')) + '</h1>' + ui.badge(t('common.preview'), 'info') + '</div>' +
        '<div class="an-banner an-banner-info" role="note">' + ui.icon('info') + '<div>' + esc(t('fm.kb.note')) + '</div></div>' +
        '<div class="an-grid an-grid-2 mb-4">' +
        ui.formField({ id: 'kb-q', name: 'q', label: t('stub.knowledge.search'), type: 'search', attrs: 'data-action="search" data-on="input"' }) +
        ui.formField({ id: 'kb-cat', name: 'cat', label: t('fm.kb.category'), type: 'select', value: '', attrs: 'data-action="category"',
          options: [{ value: '', label: t('fm.kb.all') }].concat(CATS.map(function (c) { return { value: c, label: t('fm.kb.cat.' + c) }; })) }) +
        '</div><div id="kb-list"></div>';
      var debounced = U.debounce(function (v) { filter.q = v; repaint(); }, 150);
      unbind = U.bindActions(el, {
        retry: function () { load(); },
        search: function (inp) { debounced(inp.value); },
        category: function (s) { filter.cat = s.value; repaint(); }
      });
      return load();
    },
    destroy: function () { dead = true; if (unbind) unbind(); unbind = null; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
