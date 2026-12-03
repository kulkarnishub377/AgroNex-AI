/* AgroNex AI - assistant mock: keyword match over AgroNex.data.chatCanned, then knowledge entries. NOT an AI; always isStub. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, H = AN.http;
  var M = AN.api.mock.assistant = {};

  function pick(rec, lang) { return rec ? (rec[lang] || rec.en || '') : ''; }

  M.reply = function (text, lang) {
    var C = AN.data.chatCanned || {}, msg = (' ' + String(text || '').toLowerCase() + ' ');
    var best = null, bestHits = 0;
    (C.replies || []).forEach(function (r) {
      var hits = (r.keywords || []).filter(function (k) { return msg.indexOf(k) >= 0; }).length;
      if (hits > bestHits) { best = r; bestHits = hits; }
    });
    if (best) return { reply: pick(best.reply, lang), suggestions: (best.suggestions || []).map(function (s) { return pick(s, lang); }), matched: best.id };
    // knowledge fallback: any >=4-letter word of the message found in an entry's tags/title
    var words = msg.split(/[^a-z0-9ऀ-ॿ]+/).filter(function (w) { return w.length >= 4; });
    var hit = null;
    (AN.data.knowledge || []).forEach(function (k) {
      if (hit) return;
      var hay = ((k.tags || []).join(' ') + ' ' + (k.title && k.title.en || '') + ' ' + (k.category || '')).toLowerCase();
      if (words.some(function (w) { return hay.indexOf(w) >= 0; })) hit = k;
    });
    if (hit) return { reply: pick(hit.title, lang) + ': ' + pick(hit.summary, lang), suggestions: [], matched: 'knowledge:' + hit.id };
    return { reply: pick(C.fallback, lang), suggestions: (C.suggestions || []).map(function (s) { return pick(s, lang); }), matched: null };
  };

  /** chat({messages:[{role,content}], lang, farmId?}) -> {reply, suggestions, isStub:true, previewNote} */
  M.chat = function (req) {
    return H.mock(function () {
      req = req || {};
      var msgs = req.messages;
      if (!Array.isArray(msgs) || !msgs.length) throw H.err('VALIDATION', 'messages must be a non-empty list', 'messages');
      var last = null;
      for (var i = msgs.length - 1; i >= 0; i--) if (msgs[i] && msgs[i].role !== 'assistant') { last = msgs[i]; break; }
      var text = last && (last.content != null ? last.content : last.text);
      if (!text || !String(text).trim()) throw H.err('VALIDATION', 'Message is empty', 'messages');
      if (String(text).length > 2000) throw H.err('VALIDATION', 'Message is too long', 'messages');
      var lang = req.lang || AN.i18n.getLang();
      var r = M.reply(text, lang);
      return { reply: r.reply, suggestions: r.suggestions, isStub: true, previewNote: pick((AN.data.chatCanned || {}).previewNote, lang) };
    }, { isSample: true });
  };
})(typeof window !== 'undefined' ? window : globalThis);
