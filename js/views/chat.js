/* AgroNex AI v4 - Kisan Sahayak chat (Preview).
   Persisted in localStorage ('db.chat'), XSS-safe via escapeHtml, context-aware offline replies. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui;
  function t(k, p) { return AN.i18n.t(k, p); }

  var MAX_LEN = 1000, MAX_SENT = 20, STORE_KEY = 'db.chat';
  var suggestions = null, unbind = null, dead = false, host = null, busy = false;

  function loadMessages() {
    var raw = AN.store.get(STORE_KEY, []);
    return Array.isArray(raw) ? raw.filter(function (m) { return m && (m.role === 'user' || m.role === 'assistant') && m.text != null; }) : [];
  }
  function saveMessages(list) { AN.store.set(STORE_KEY, list.slice(-50)); }

  function bubbleHtml(m) {
    var mine = m.role === 'user';
    return '<div class="an-bubble ' + (mine ? 'an-bubble-user' : 'an-bubble-bot') + '">' +
      '<div class="an-bubble-meta">' + esc(mine ? t('stub.chat.you') : t('stub.chat.assistant')) + '</div>' +
      '<div>' + esc(m.text) + '</div></div>';
  }
  function chipsHtml(list) {
    return (list || []).filter(Boolean).map(function (s) {
      return '<button type="button" class="an-chip" data-action="suggest" data-text="' + esc(s) + '">' + esc(s) + '</button>';
    }).join('');
  }
  function defaultSuggestions() {
    var C = AN.data && AN.data.chatCanned;
    return C && C.suggestions ? C.suggestions.map(function (s) { return AN.tName(s); }) : [];
  }
  function greeting() {
    var C = AN.data && AN.data.chatCanned;
    return C && C.greeting ? AN.tName(C.greeting) : t('stub.chat.welcome');
  }
  function logHtml(msgs, typing) {
    var h = bubbleHtml({ role: 'assistant', text: greeting() });
    msgs.forEach(function (m) { h += bubbleHtml(m); });
    if (typing) h += '<p class="an-muted text-xs" role="status">' + esc(t('stub.chat.typing')) + '</p>';
    return h;
  }

  function paint(typing) {
    var msgs = loadMessages();
    var log = host.querySelector('#ch-log');
    log.innerHTML = logHtml(msgs, typing);
    log.scrollTop = log.scrollHeight;
    host.querySelector('#ch-chips').innerHTML = chipsHtml(suggestions || defaultSuggestions());
    var inp = host.querySelector('#ch-input'), btn = host.querySelector('#ch-send');
    if (inp) inp.disabled = busy;
    if (btn) btn.disabled = busy;
  }

  function send(text) {
    text = String(text || '').trim().slice(0, MAX_LEN);
    if (!text || busy) return;
    var msgs = loadMessages();
    msgs.push({ role: 'user', text: text });
    saveMessages(msgs);
    busy = true; paint(true);
    var payload = msgs.filter(function (m) { return !m.error; }).slice(-MAX_SENT).map(function (m) { return { role: m.role, content: m.text }; });
    var farm = AN.shell.activeFarm();
    AN.fv.call('assistant.chat', [{ messages: payload, lang: AN.i18n.getLang(), farmId: farm ? farm.id : undefined }]).then(function (env) {
      busy = false;
      if (dead) return;
      var cur = loadMessages();
      if (env.ok && env.data) {
        cur.push({ role: 'assistant', text: String(env.data.reply || '') });
        suggestions = env.data.suggestions && env.data.suggestions.length ? env.data.suggestions : null;
      } else {
        cur.push({ role: 'assistant', text: ui.errorMessage(env.error), error: true });
      }
      saveMessages(cur);
      paint(false);
      var inp = host.querySelector('#ch-input'); if (inp) inp.focus();
    });
  }

  AN.views.chat = {
    logHtml: logHtml, bubbleHtml: bubbleHtml,
    render: function (el) {
      dead = false; host = el; busy = false;
      el.innerHTML = ui.pageHead({
        title: t('fm.chat.title'),
        subtitle: t('fm.chat.previewNote'),
        actionsHtml: ui.badge(t('common.preview'), 'info') +
          '<button type="button" class="an-btn an-btn-sm" data-action="clear">' + ui.icon('trash') + esc(t('stub.chat.clear')) + '</button>'
      }) +
      '<div class="an-chat-shell">' +
        '<div id="ch-log" class="an-chat-log" aria-live="polite"></div>' +
        '<div class="an-chat-foot">' +
          '<div id="ch-chips" class="an-chip-row"></div>' +
          '<form class="flex gap-2" data-action="send" autocomplete="off">' +
            '<label class="sr-only" for="ch-input">' + esc(t('stub.chat.placeholder')) + '</label>' +
            '<input id="ch-input" class="an-input flex-1" maxlength="' + MAX_LEN + '" placeholder="' + esc(t('stub.chat.placeholder')) + '">' +
            '<button id="ch-send" type="submit" class="an-btn an-btn-primary">' + ui.icon('send') + esc(t('stub.chat.send')) + '</button>' +
          '</form></div></div>';
      unbind = U.bindActions(el, {
        send: function (form) { var inp = form.querySelector('#ch-input'); var v = inp.value; inp.value = ''; send(v); },
        suggest: function (b) { send(b.getAttribute('data-text')); },
        clear: function () { saveMessages([]); suggestions = null; paint(false); }
      });
      paint(false);
    },
    destroy: function () { dead = true; if (unbind) unbind(); unbind = null; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
