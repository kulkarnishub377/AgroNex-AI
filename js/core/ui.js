/* AgroNex AI - UI helpers. All helpers return HTML STRINGS (except toast/modal which touch the DOM).
   Convention: parameters named *Html (html, bodyHtml, actionsHtml, render() results) are inserted RAW and must
   already be safe; every other string parameter is escaped here. Use AgroNex.th()/escapeHtml for dynamic text. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml;
  function t(k, p) { return AN.i18n.t(k, p); }

  var ICONS = {
    leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10z"/><path d="M2 21c0-3 1.9-5.4 5.1-6.6"/>',
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
    farm: '<path d="M3 21h18"/><path d="M5 21V10l7-5 7 5v11"/><path d="M10 21v-6h4v6"/>',
    scan: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3"/>',
    sprout: '<path d="M7 20h10"/><path d="M12 20v-9"/><path d="M12 11c0-3-2-5-6-5 0 3 2 5 6 5z"/><path d="M12 13c0-3 2-5 6-5 0 3-2 5-6 5z"/>',
    drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
    bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
    cloud: '<path d="M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9H7z"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.5 7.2L4 21l1.8-5.5A8 8 0 1 1 21 12z"/>',
    heart: '<path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6-8 11-8 11z"/>',
    bell: '<path d="M18 16V11a6 6 0 0 0-12 0v5l-2 2h16l-2-2z"/><path d="M10 21h4"/>',
    book: '<path d="M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4z"/><path d="M20 4h-6"/><path d="M20 4v14h-6"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.5-6 8-6s8 2 8 6"/>',
    logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l-5-5 5-5M5 12h11"/>',
    alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
    check: '<path d="M5 12l5 5L20 7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 20h16"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.5-3M4 4v4h4M4 13a8 8 0 0 0 14.5 3M20 20v-4h-4"/>',
    chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    rain: '<path d="M7 15a4 4 0 0 1-.5-8A6 6 0 0 1 18 6a4.5 4.5 0 0 1-.5 9H7z"/><path d="M8 19l-1 2M12 19l-1 2M16 19l-1 2"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>'
  };
  /** Inline SVG icon (decorative, aria-hidden). */
  function icon(name, cls) {
    return '<svg class="an-icon' + (cls ? ' ' + esc(cls) : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICONS[name] || ICONS.info) + '</svg>';
  }

  var TONES = { ok: 'an-badge-ok', warn: 'an-badge-warn', bad: 'an-badge-bad', info: 'an-badge-info', neutral: '' };

  var ui = AN.ui = {
    icon: icon,

    /** card({title, subtitle, html, footerHtml, actionsHtml, cls}) */
    card: function (o) {
      o = o || {};
      var head = (o.title || o.actionsHtml) ?
        '<div class="an-card-head"><div>' + (o.title ? '<h2 class="an-card-title">' + esc(o.title) + '</h2>' : '') +
        (o.subtitle ? '<p class="an-card-sub">' + esc(o.subtitle) + '</p>' : '') + '</div>' + (o.actionsHtml || '') + '</div>' : '';
      return '<section class="an-card' + (o.cls ? ' ' + esc(o.cls) : '') + '">' + head + (o.html || '') +
        (o.footerHtml ? '<div class="an-card-foot">' + o.footerHtml + '</div>' : '') + '</section>';
    },

    /** statTile({label, value, hint, icon, tone}) - value/label/hint are escaped. */
    statTile: function (o) {
      return '<div class="an-stat"><div class="an-stat-label">' + (o.icon ? icon(o.icon) : '') + '<span>' + esc(o.label) + '</span></div>' +
        '<div class="an-stat-value">' + esc(o.value) + '</div>' + (o.hint ? '<div class="an-stat-hint">' + esc(o.hint) + '</div>' : '') + '</div>';
    },

    /** badge(text, tone) tone: ok|warn|bad|info|neutral */
    badge: function (text, tone) {
      return '<span class="an-badge ' + (TONES[tone] || '') + '">' + esc(text) + '</span>';
    },

    /** table({columns:[{key,label,align,render(row)->html}], rows, emptyText, caption}) - cells escaped unless render() used. */
    table: function (o) {
      var cols = o.columns || [], rows = o.rows || [];
      if (!rows.length) return ui.emptyState({ title: o.emptyText || t('common.none') });
      var h = '<div class="an-table-wrap"><table class="an-table">' + (o.caption ? '<caption class="sr-only">' + esc(o.caption) + '</caption>' : '') + '<thead><tr>';
      cols.forEach(function (c) { h += '<th scope="col"' + (c.align === 'right' ? ' class="num"' : '') + '>' + esc(c.label) + '</th>'; });
      h += '</tr></thead><tbody>';
      rows.forEach(function (r) {
        h += '<tr>';
        cols.forEach(function (c) {
          h += '<td' + (c.align === 'right' ? ' class="num"' : '') + '>' + (c.render ? c.render(r) : esc(r[c.key])) + '</td>';
        });
        h += '</tr>';
      });
      return h + '</tbody></table></div>';
    },

    /** formField({id,name,label,type,value,placeholder,required,options:[{value,label}],hint,error,rows,min,max,step,attrs}) */
    formField: function (o) {
      var id = o.id || ('f_' + o.name), name = o.name || o.id;
      var type = o.type || 'text', described = [];
      if (o.hint) described.push(id + '_hint');
      if (o.error) described.push(id + '_err');
      var common = ' id="' + esc(id) + '" name="' + esc(name) + '" class="an-' + (type === 'select' ? 'select' : type === 'textarea' ? 'textarea' : 'input') + '"' +
        (o.required ? ' required' : '') + (o.disabled ? ' disabled' : '') +
        (o.error ? ' aria-invalid="true"' : '') + (described.length ? ' aria-describedby="' + described.join(' ') + '"' : '') + (o.attrs ? ' ' + o.attrs : '');
      var ctl;
      if (type === 'select') {
        ctl = '<select' + common + '>' + (o.options || []).map(function (op) {
          return '<option value="' + esc(op.value) + '"' + (String(op.value) === String(o.value) ? ' selected' : '') + '>' + esc(op.label) + '</option>';
        }).join('') + '</select>';
      } else if (type === 'textarea') {
        ctl = '<textarea' + common + ' rows="' + (o.rows || 3) + '"' + (o.placeholder ? ' placeholder="' + esc(o.placeholder) + '"' : '') + '>' + esc(o.value) + '</textarea>';
      } else {
        ctl = '<input type="' + esc(type) + '"' + common + ' value="' + esc(o.value) + '"' +
          (o.placeholder ? ' placeholder="' + esc(o.placeholder) + '"' : '') +
          (o.min !== undefined ? ' min="' + esc(o.min) + '"' : '') + (o.max !== undefined ? ' max="' + esc(o.max) + '"' : '') +
          (o.step !== undefined ? ' step="' + esc(o.step) + '"' : '') + (o.autocomplete ? ' autocomplete="' + esc(o.autocomplete) + '"' : '') + '>';
      }
      return '<div class="an-field"><label class="an-label" for="' + esc(id) + '">' + esc(o.label) + (o.required ? ' <span class="an-req" aria-hidden="true">*</span>' : '') + '</label>' + ctl +
        (o.hint ? '<div class="an-field-hint" id="' + esc(id) + '_hint">' + esc(o.hint) + '</div>' : '') +
        (o.error ? '<div class="an-field-error" id="' + esc(id) + '_err" role="alert">' + esc(o.error) + '</div>' : '') + '</div>';
    },

    loading: function (text) {
      return '<div class="an-empty" role="status" aria-live="polite"><div class="an-spinner" aria-hidden="true"></div><p>' + esc(text || t('common.loading')) + '</p></div>';
    },

    /** emptyState({icon, title, text, actionHtml}) */
    emptyState: function (o) {
      return '<div class="an-empty">' + (o.icon ? icon(o.icon, 'mx-auto') : '') + (o.title ? '<h3>' + esc(o.title) + '</h3>' : '') +
        (o.text ? '<p>' + esc(o.text) + '</p>' : '') + (o.actionHtml ? '<div class="mt-3">' + o.actionHtml + '</div>' : '') + '</div>';
    },

    /** errorBox(messageOrError, {retryAction}) - accepts a string or an Envelope error {code,message}. */
    errorBox: function (err, o) {
      var msg = typeof err === 'string' ? err : ui.errorMessage(err);
      return '<div class="an-banner an-banner-error" role="alert">' + icon('alert') + '<div><div>' + esc(msg) + '</div>' +
        (o && o.retryAction ? '<button type="button" class="an-btn an-btn-sm mt-2" data-action="' + esc(o.retryAction) + '">' + esc(t('common.retry')) + '</button>' : '') + '</div></div>';
    },
    /** Map an Envelope error to a translated message (uses error.message only for VALIDATION). */
    errorMessage: function (err) {
      if (!err) return t('common.errorGeneric');
      var map = { AUTH: 'common.errorAuth', NETWORK: 'common.errorNetwork', SERVER: 'common.errorServer', NOT_FOUND: 'common.errorNotFound', VALIDATION: 'common.errorValidation' };
      if (err.code === 'VALIDATION' && err.message) return err.message;
      return t(map[err.code] || 'common.errorGeneric');
    },

    /** authAside() - brand panel shown beside the sign-in and register forms. */
    authAside: function () {
      return '<aside class="an-auth-aside"><div><a class="an-brand" href="#/"><span class="an-brand-mark">' + icon('leaf') + '</span><span>' + esc(t('common.appName')) + '</span></a>' +
        '<h2 style="margin-top:2.2rem">' + esc(t('lp.auth.title')) + '</h2><p>' + esc(t('lp.auth.sub')) + '</p></div>' +
        '<div><ul class="an-auth-points"><li>' + icon('scan') + '<span>' + esc(t('lp.auth.p1')) + '</span></li><li>' + icon('drop') + '<span>' + esc(t('lp.auth.p2')) + '</span></li><li>' + icon('shield') + '<span>' + esc(t('lp.auth.p3')) + '</span></li></ul>' +
        '<a class="an-auth-back" href="#/" style="margin-top:1.2rem">' + icon('home') + '<span>' + esc(t('lp.auth.back')) + '</span></a></div></aside>';
    },

    /** sampleBanner(meta) - shown when meta.isSample or source is mock/fallback. Returns '' for real data. */
    sampleBanner: function (meta) {
      meta = meta || {};
      return ''; /* sample/fallback banners removed by request; the top-bar Demo-mode badge remains */
      var sample = meta.isSample !== false && (meta.isSample || meta.source === 'mock' || meta.source === 'fallback' || !meta.source);
      if (!sample) return '';
      var detail = meta.source === 'fallback' ? t('disclaimer.fallbackWeather') : t('disclaimer.sampleDetail');
      return '<div class="an-banner an-banner-sample" role="note">' + icon('info') + '<div><strong>' + esc(t('disclaimer.sample')) + '</strong> ' + esc(detail) + '</div></div>';
    },

    /** confidenceMeter(p, level) - p in 0..1 (or 0..100 if >1). Display capped at 99%. */
    confidenceMeter: function (p, level) {
      var n = Number(p);
      if (!isFinite(n)) n = 0;
      if (n > 1) n = n / 100;
      var cap = (AN.config && AN.config.MAX_CONFIDENCE_DISPLAY_PCT) || 99;
      var pct = Math.max(0, Math.min(cap, Math.round(n * 100)));
      var lvl = level || (pct >= 70 ? 'high' : pct >= 40 ? 'medium' : 'low');
      if (['high', 'medium', 'low'].indexOf(lvl) < 0) lvl = 'medium';
      return '<div class="an-meter"><div class="an-meter-top"><span>' + esc(t('common.confidence')) + ': ' + esc(t('common.level.' + lvl)) + '</span><strong>' + pct + '%</strong></div>' +
        '<div class="an-meter-track" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '" aria-label="' + esc(t('common.confidence')) + '">' +
        '<div class="an-meter-fill ' + lvl + '" style="width:' + pct + '%"></div></div></div>';
    },

    /** Items may be strings or {key, params} (translated). */
    _items: function (arr) {
      return (arr || []).map(function (x) {
        var s = x && typeof x === 'object' ? (x.key ? t(x.key, x.params) : (x.text || '')) : x;
        return '<li>' + esc(s) + '</li>';
      }).join('');
    },
    reasoningList: function (arr, title) {
      if (!arr || !arr.length) return '';
      return '<div class="an-section-title">' + esc(title || t('advisor.reasoning')) + '</div><ul class="an-list">' + ui._items(arr) + '</ul>';
    },
    assumptionsList: function (arr, title) {
      if (!arr || !arr.length) return '';
      return '<div class="an-section-title">' + esc(title || t('irrigation.assumptions')) + '</div><ul class="an-list">' + ui._items(arr) + '</ul>';
    },
    /** missingInfoList([{field, whyItMatters, howToProvide}] | [string]) */
    missingInfoList: function (arr, title) {
      if (!arr || !arr.length) return '';
      var lis = arr.map(function (m) {
        if (typeof m === 'string') return '<li>' + esc(m) + '</li>';
        return '<li><strong>' + esc(m.field) + '</strong>' +
          (m.whyItMatters ? '<div class="an-muted text-sm">' + esc(t('advisor.whyItMatters')) + ': ' + esc(m.whyItMatters) + '</div>' : '') +
          (m.howToProvide ? '<div class="an-muted text-sm">' + esc(t('advisor.howToProvide')) + ': ' + esc(m.howToProvide) + '</div>' : '') + '</li>';
      }).join('');
      return '<div class="an-section-title">' + esc(title || t('advisor.missingInfo')) + '</div><ul class="an-list">' + lis + '</ul>';
    },
    /** sourceTag({name, source, fetchedAt} | string) */
    sourceTag: function (s) {
      var label = typeof s === 'string' ? s : [s && s.name, s && s.source].filter(Boolean).join(' · ');
      var when = s && s.fetchedAt ? ' · ' + U.formatDateTime(s.fetchedAt) : '';
      return '<span class="an-source">' + icon('info') + esc(label + when) + '</span>';
    },

    // ---- DOM: toast ----
    /** toast(message, type) type: info|success|error|warn. message is plain text. */
    toast: function (msg, type) {
      if (typeof document === 'undefined') return;
      var box = document.getElementById('an-toasts');
      if (!box) {
        box = document.createElement('div');
        box.id = 'an-toasts'; box.className = 'an-toasts';
        box.setAttribute('aria-live', 'polite'); box.setAttribute('role', 'status');
        document.body.appendChild(box);
      }
      var el = document.createElement('div');
      el.className = 'an-toast ' + (type || 'info');
      el.textContent = msg;
      box.appendChild(el);
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, type === 'error' ? 6000 : 3500);
    },

    // ---- DOM: modal ----
    /** modal({title, html, actions:[{label, action:'id', primary, danger}], onAction(id, modal), onClose}) -> {el, close}
        Esc closes, focus is trapped inside, focus returns to previous element. Content html is RAW (build with escape). */
    modal: function (o) {
      var prev = document.activeElement;
      var back = document.createElement('div');
      back.className = 'an-modal-back';
      var tid = U.uid('mt');
      var foot = (o.actions || []).map(function (a) {
        return '<button type="button" class="an-btn' + (a.primary ? ' an-btn-primary' : '') + (a.danger ? ' an-btn-danger' : '') + '" data-modal-action="' + esc(a.action) + '">' + esc(a.label) + '</button>';
      }).join('');
      back.innerHTML = '<div class="an-modal" role="dialog" aria-modal="true" aria-labelledby="' + tid + '" tabindex="-1">' +
        '<h2 id="' + tid + '" class="an-card-title">' + esc(o.title || '') + '</h2><div class="mt-2">' + (o.html || '') + '</div>' +
        (foot ? '<div class="an-modal-foot">' + foot + '</div>' : '') + '</div>';
      document.body.appendChild(back);
      var box = back.firstChild, closed = false;
      function close() {
        if (closed) return; closed = true;
        document.removeEventListener('keydown', onKey, true);
        if (back.parentNode) back.parentNode.removeChild(back);
        if (prev && prev.focus) { try { prev.focus(); } catch (e) { /* ignore */ } }
        if (o.onClose) o.onClose();
      }
      function onKey(e) {
        if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
        if (e.key !== 'Tab') return;
        var f = box.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])');
        if (!f.length) { e.preventDefault(); return; }
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === box)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
      var api = { el: box, close: close };
      document.addEventListener('keydown', onKey, true);
      back.addEventListener('click', function (e) {
        if (e.target === back) { close(); return; }
        var b = e.target.closest && e.target.closest('[data-modal-action]');
        if (b) { var id = b.getAttribute('data-modal-action'); if (o.onAction) o.onAction(id, api); else close(); }
      });
      var firstCtl = box.querySelector('input,select,textarea,button');
      (firstCtl || box).focus();
      return api;
    },

    /** Promise<boolean> confirmation dialog. */
    confirm: function (message, o) {
      o = o || {};
      return new Promise(function (resolve) {
        var answered = false;
        ui.modal({
          title: o.title || t('common.confirm'),
          html: '<p>' + esc(message) + '</p>',
          actions: [{ label: t('common.cancel'), action: 'no' }, { label: o.okLabel || t('common.confirm'), action: 'yes', primary: !o.danger, danger: !!o.danger }],
          onAction: function (id, m) { answered = true; m.close(); resolve(id === 'yes'); },
          onClose: function () { if (!answered) resolve(false); }
        });
      });
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
