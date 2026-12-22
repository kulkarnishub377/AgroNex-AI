/* AgroNex AI v4 - Context-aware Kisan Sahayak assistant mock (NOT a real AI; always isStub).
   Enriches keyword replies with live/simulated active farm details when available. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, H = AN.http;
  var M = AN.api.mock.assistant = {};

  function pick(rec, lang) { return rec ? (rec[lang] || rec.en || '') : ''; }

  function farmContext(farmId, matched, lang) {
    try {
      var farms = AN.store.get('db.farms', []) || [];
      var f = farms.filter(function (x) { return x.id === farmId; })[0] || (AN.shell && AN.shell.activeFarm && AN.shell.activeFarm());
      if (!f) return '';
      var crop = (f.crops || []).filter(function (c) { return c.status === 'growing'; })[0] || (f.crops || [])[0];
      var cropName = crop && AN.data.cropsCatalog && AN.data.cropsCatalog[crop.cropKey]
        ? (AN.data.cropsCatalog[crop.cropKey].name[lang] || AN.data.cropsCatalog[crop.cropKey].name.en)
        : (crop ? crop.cropKey : '');
      if (matched === 'irrigation' && crop) {
        var moist = crop.soilMoisturePct != null ? (crop.soilMoisturePct + '%') : 'n/a';
        if (lang === 'hi') return '\n\n[' + f.name + ']: ' + cropName + ', मिट्टी नमी: ' + moist + ', विधि: ' + f.irrigationMethod + '।';
        if (lang === 'mr') return '\n\n[' + f.name + ']: ' + cropName + ', ओलावा: ' + moist + ', पद्धत: ' + f.irrigationMethod + '.';
        return '\n\n[' + f.name + ']: ' + cropName + ', recorded soil moisture: ' + moist + ', method: ' + f.irrigationMethod + '.';
      }
      if (matched === 'weather') {
        var sc = AN.api.mock.weather && AN.api.mock.weather.getScenario ? AN.api.mock.weather.getScenario() : 'auto';
        if (lang === 'hi') return '\n\n[' + f.name + ']: ' + f.village + ', मौसम परिदृश्य: ' + sc + '।';
        if (lang === 'mr') return '\n\n[' + f.name + ']: ' + f.village + ', हवामान परिस्थिती: ' + sc + '.';
        return '\n\n[' + f.name + ']: ' + f.village + ' (' + f.lat + ', ' + f.lon + '), scenario: ' + sc + '.';
      }
      if (matched === 'crop' && f.soilTest) {
        return '\n\n[' + f.name + ']: N=' + f.soilTest.N + ', P=' + f.soilTest.P + ', K=' + f.soilTest.K + ', pH=' + f.soilTest.ph + '.';
      }
      if (matched === 'disease') {
        var hist = (AN.store.get('db.diseaseHistory', []) || []).filter(function (h) { return h.farmId === f.id; });
        if (hist.length && hist[0].topK && hist[0].topK[0]) {
          var top = hist[0].topK[0];
          var dObj = AN.data.diseases && AN.data.diseases[top.classLabel];
          var dName = dObj ? pick(dObj.name, lang) : top.classLabel;
          var pct = Math.min(99, Math.round((top.probability || 0) * 100));
          if (lang === 'hi') return '\n\n[' + f.name + ']: हालिया नमूना स्कैन: ' + dName + ' (' + pct + '%)।';
          if (lang === 'mr') return '\n\n[' + f.name + ']: अलीकडील नमुना स्कॅन: ' + dName + ' (' + pct + '%).';
          return '\n\n[' + f.name + ']: Latest sample scan: ' + dName + ' (' + pct + '% possible match).';
        }
      }
      return '';
    } catch (e) { return ''; }
  }

  function trigrams(s) {
    var out = {}, words = String(s || '').toLowerCase().split(/[^a-z0-9\u0900-\u097f]+/).filter(Boolean);
    words.forEach(function (w) { w = ' ' + w + ' '; for (var i = 0; i + 3 <= w.length; i++) out[w.slice(i, i + 3)] = true; });
    return out;
  }
  /** The article whose title or known question is closest to the message (shared letter triples, 0..1). */
  M.closest = function (text, lang) {
    var q = trigrams(text), n = Object.keys(q).length, best = { entry: null, score: 0 };
    (AN.data.knowledge || []).forEach(function (k) {
      [pick(k.title, lang)].concat((k.questions && k.questions[lang]) || []).forEach(function (s) {
        var d = trigrams(s), m = Object.keys(d).length;
        var score = n && m ? 2 * Object.keys(q).filter(function (x) { return d[x]; }).length / (n + m) : 0;
        if (score > best.score) best = { entry: k, score: score };
      });
    });
    return best;
  };

  M.reply = function (text, lang, farmId) {
    var C = AN.data.chatCanned || {}, msg = (' ' + String(text || '').toLowerCase() + ' ');
    var best = null, bestHits = 0;
    (C.replies || []).forEach(function (r) {
      var hits = (r.keywords || []).filter(function (k) { return msg.indexOf(k) >= 0; }).length;
      if (hits > bestHits) { best = r; bestHits = hits; }
    });
    var near = M.closest(text, lang);
    function article(k) { return { reply: pick(k.title, lang) + ': ' + pick(k.summary, lang), suggestions: [], matched: 'knowledge:' + k.id }; }
    if (near.score >= 0.6) return article(near.entry); // a close match to a known question beats a single keyword
    if (best) {
      var ctx = farmContext(farmId, best.id, lang);
      return {
        reply: pick(best.reply, lang) + ctx,
        suggestions: (best.suggestions || []).map(function (s) { return pick(s, lang); }),
        matched: best.id
      };
    }
    if (near.score >= 0.45) return article(near.entry);
    return { reply: pick(C.fallback, lang), suggestions: (C.suggestions || []).map(function (s) { return pick(s, lang); }), matched: null };
  };

  M.chat = function (req) {
    return H.mock(function () {
      req = req || {};
      var msgs = req.messages;
      if (!Array.isArray(msgs) || !msgs.length) throw H.err('VALIDATION', 'messages must be a non-empty list', 'messages');
      var last = null;
      for (var i = msgs.length - 1; i >= 0; i--) if (msgs[i] && msgs[i].role !== 'assistant') { last = msgs[i]; break; }
      var text = last && (last.content != null ? last.content : last.text);
      if (!text || !String(text).trim()) throw H.err('VALIDATION', 'Message is empty', 'messages');
      if (String(text).length > 1000) throw H.err('VALIDATION', 'Message is too long', 'messages');
      var lang = req.lang || AN.i18n.getLang();
      var r = M.reply(text, lang, req.farmId);
      return { reply: r.reply, suggestions: r.suggestions, isStub: true, previewNote: pick((AN.data.chatCanned || {}).previewNote, lang) };
    }, { isSample: true });
  };
})(typeof window !== 'undefined' ? window : globalThis);
