/* AgroNex AI v4 - Knowledge Base (Preview): instant search, category filter chips, modal reader. */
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

  function cardsHtml(list, q, cat) {
    var shown = list.filter(function (k) { return matches(k, q, cat); });
    if (!shown.length) return ui.card({ html: ui.emptyState({ icon: 'book', title: t('stub.knowledge.empty') }) });
    return '<div class="an-grid an-grid-3">' + shown.map(function (k) {
      var catLbl = CATS.indexOf(k.category) >= 0 ? t('fm.kb.cat.' + k.category) : String(k.category || '');
      return ui.card({
        title: text(k.title),
        actionsHtml: ui.badge(catLbl, 'info'),
        html: '<p class="text-xs an-muted">' + esc(text(k.summary)) + '</p>' +
          (k.tags && k.tags.length ? '<div class="flex flex-wrap gap-1 mt-2">' + k.tags.map(function (x) { return ui.badge(x, 'neutral'); }).join('') + '</div>' : ''),
        footerHtml: '<div class="flex items-center justify-between gap-2">' +
          '<span class="an-muted text-xs">' + esc(k.source ? text(k.source) : t('fm.kb.sampleSource')) + '</span>' +
          '<button type="button" class="an-btn an-btn-sm an-btn-soft" data-action="read" data-id="' + esc(k.id) + '">' + esc(t('v4.kb.readMore')) + '</button></div>'
      });
    }).join('') + '</div>';
  }

  function paintChips() {
    var box = host.querySelector('#kb-chips');
    if (!box) return;
    box.innerHTML = '<button type="button" class="an-chip" data-action="cat" data-cat="" aria-pressed="' + (!filter.cat) + '">' + esc(t('fm.kb.all')) + '</button>' +
      CATS.map(function (c) {
        return '<button type="button" class="an-chip" data-action="cat" data-cat="' + c + '" aria-pressed="' + (filter.cat === c) + '">' + esc(t('fm.kb.cat.' + c)) + '</button>';
      }).join('');
  }
  function repaint() { host.querySelector('#kb-list').innerHTML = cardsHtml(all, filter.q, filter.cat); }

  function load() {
    var box = host.querySelector('#kb-list'); box.innerHTML = ui.loading();
    return fv.call('knowledge.list').then(function (env) {
      if (dead) return;
      if (!env.ok) { box.innerHTML = fv.errBox(env, 'retry'); return; }
      all = fv.arr(env.data, 'items'); repaint();
    });
  }

  AN.views.knowledge = {
    cardsHtml: cardsHtml,
    render: function (el) {
      dead = false; host = el; filter = { q: '', cat: '' };
      el.innerHTML = ui.pageHead({ title: t('stub.knowledge.title'), subtitle: t('fm.kb.note'), actionsHtml: ui.badge(t('common.preview'), 'info') }) +
        '<div class="an-card an-card-tight mb-3">' +
          ui.formField({ id: 'kb-q', name: 'q', label: t('stub.knowledge.search'), type: 'search', attrs: 'data-action="search" data-on="input"' }) +
          '<div id="kb-chips" class="an-chip-row mt-1"></div>' +
        '</div><div id="kb-list"></div>';
      paintChips();
      var debounced = U.debounce(function (v) { filter.q = v; repaint(); }, 120);
      unbind = U.bindActions(el, {
        retry: function () { load(); },
        search: function (inp) { debounced(inp.value); },
        cat: function (b) { filter.cat = b.getAttribute('data-cat') || ''; paintChips(); repaint(); },
        read: function (b) {
          var id = b.getAttribute('data-id');
          var art = all.filter(function (k) { return k.id === id; })[0];
          if (!art) return;
          ui.modal({
            title: text(art.title),
            html: '<p class="text-sm mb-2">' + esc(text(art.summary)) + '</p>' +
              '<div class="flex flex-wrap gap-1 mb-2">' + (art.tags || []).map(function (x) { return ui.badge(x, 'neutral'); }).join('') + '</div>' +
              '<div class="an-banner an-banner-info mb-0">' + ui.icon('info') + '<span class="text-xs">' + esc(t('fm.kb.note')) + '</span></div>',
            actions: [{ label: t('common.close'), action: 'close', primary: true }]
          });
        }
      });
      return load();
    },
    destroy: function () { dead = true; if (unbind) unbind(); unbind = null; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
