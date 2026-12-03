/* AgroNex AI - "Kisan Sahayak" chat (Preview: canned/keyword replies, not a real AI).
   SECURITY: every message (user or assistant) goes through escapeHtml; raw text is never put into innerHTML. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui;
  function t(k, p) { return AN.i18n.t(k, p); }

  var MAX_LEN = 500, MAX_SENT = 20;
  var messages = [];          // [{role:'user'|'assistant', text, error?}] kept while the app stays open
  var suggestions = null;     // string[] | null (null = use canned defaults)
  var unbind = null, dead = false, host = null, busy = false;

  function bubbleHtml(m) {
    var mine = m.role === 'user';
    var who = mine ? t('stub.chat.you') : t('stub.chat.assistant');
    return '<div class="flex ' + (mine ? 'justify-end' : 'justify-start') + ' mb-2"><div style="max-width:85%;padding:.55rem .8rem;border-radius:.9rem;border:1px solid var(--border);' +
      (mine ? 'background:var(--primary);color:var(--on-primary)' : 'background:var(--surface2)') + '">' +
      '<div class="text-xs" style="opacity:.75">' + esc(who) + '</div>' +
      '<div style="white-space:pre-wrap;word-break:break-word">' + esc(m.text) + '</div></div></div>';
  }
  function chipsHtml(list) {
    return (list || []).filter(Boolean).map(function (s) {
      return '<button type="button" class="an-btn an-btn-sm" data-action="suggest" data-text="' + esc(s) + '">' + esc(s) + '</button>';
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

  /** Pure builder for the log area (also used by the smoke test). */
  function logHtml(msgs, typing) {
    var h = bubbleHtml({ role: 'assistant', text: greeting() });
    msgs.forEach(function (m) { h += bubbleHtml(m); });
    if (typing) h += '<p class="an-muted text-sm" role="status">' + esc(t('stub.chat.typing')) + '</p>';
    return h;
  }

  function paint(typing) {
    var log = host.querySelector('#ch-log');
    log.innerHTML = logHtml(messages, typing);
    log.scrollTop = log.scrollHeight;
    host.querySelector('#ch-chips').innerHTML = chipsHtml(suggestions || defaultSuggestions());
    var inp = host.querySelector('#ch-input'), btn = host.querySelector('#ch-send');
    if (inp) inp.disabled = busy;
    if (btn) btn.disabled = busy;
  }

  function send(text) {
    text = String(text || '').trim().slice(0, MAX_LEN);
    if (!text || busy) return;
    messages.push({ role: 'user', text: text });
    busy = true; paint(true);
    var payload = messages.filter(function (m) { return !m.error; }).slice(-MAX_SENT).map(function (m) { return { role: m.role, content: m.text }; });
    var farm = AN.shell.activeFarm();
    AN.fv.call('assistant.chat', [{ messages: payload, lang: AN.i18n.getLang(), farmId: farm ? farm.id : undefined }]).then(function (env) {
      busy = false;
      if (dead) return;
      if (env.ok && env.data) {
        messages.push({ role: 'assistant', text: String(env.data.reply || '') });
        suggestions = env.data.suggestions && env.data.suggestions.length ? env.data.suggestions : null;
      } else {
        messages.push({ role: 'assistant', text: ui.errorMessage(env.error), error: true });
      }
      paint(false);
      var inp = host.querySelector('#ch-input'); if (inp) inp.focus();
    });
  }

  AN.views.chat = {
    logHtml: logHtml, bubbleHtml: bubbleHtml,
    render: function (el) {
      dead = false; host = el; busy = false;
      el.innerHTML = '<div class="flex flex-wrap items-center gap-2"><h1 tabindex="-1">' + esc(t('fm.chat.title')) + '</h1>' + ui.badge(t('common.preview'), 'info') + '</div>' +
        '<div class="an-banner an-banner-info mt-2" role="note">' + ui.icon('info') + '<div>' + esc(t('stub.previewNote')) + ' ' + esc(t('fm.chat.previewNote')) + '</div></div>' +
        '<div class="an-card"><div id="ch-log" style="min-height:14rem;max-height:55vh;overflow-y:auto" aria-live="polite"></div>' +
        '<div id="ch-chips" class="flex flex-wrap gap-2 my-2"></div>' +
        '<form class="flex gap-2" data-action="send" autocomplete="off"><label class="sr-only" for="ch-input">' + esc(t('stub.chat.placeholder')) + '</label>' +
        '<input id="ch-input" class="an-input" maxlength="' + MAX_LEN + '" placeholder="' + esc(t('stub.chat.placeholder')) + '">' +
        '<button id="ch-send" type="submit" class="an-btn an-btn-primary">' + esc(t('stub.chat.send')) + '</button></form>' +
        '<div class="mt-2"><button type="button" class="an-btn an-btn-sm an-btn-ghost" data-action="clear">' + esc(t('stub.chat.clear')) + '</button></div></div>';
      unbind = U.bindActions(el, {
        send: function (form) { var inp = form.querySelector('#ch-input'); var v = inp.value; inp.value = ''; send(v); },
        suggest: function (b) { send(b.getAttribute('data-text')); },
        clear: function () { messages = []; suggestions = null; paint(false); }
      });
      paint(false);
    },
    destroy: function () { dead = true; if (unbind) unbind(); unbind = null; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
