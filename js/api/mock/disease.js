/* AgroNex AI v4 - Disease prediction mock.
   Aligned to 5 MB JPG/PNG/WebP (same as UI & backend).
   Also exposes samplePredict() for instant offline leaf simulation with SVG leaf thumbnails. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, H = AN.http, S = AN.store, U = AN.util;
  var M = AN.api.mock.disease = {};
  var MODEL = { name: 'sample-disease-classifier', version: '0.1-sim', isMock: true };
  var DISCLAIMER = 'Sample result, not a real prediction. Confirm with a local agriculture expert before acting.';
  var MAX_BYTES = (AN.config && AN.config.MAX_IMAGE_BYTES) || (5 * 1024 * 1024);
  var OK_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

  function t(k, p) { return AN.i18n.t(k, p); }
  function labels(cropHint) {
    var all = Object.keys(AN.data.diseases || {}).sort();
    var own = cropHint ? all.filter(function (l) { return AN.data.diseases[l].cropKey === cropHint; }) : [];
    var rest = all.filter(function (l) { return own.indexOf(l) < 0; });
    return { own: own, rest: rest };
  }
  function item(label, p) {
    var d = AN.data.diseases[label] || {};
    return { classLabel: label, cropKey: d.cropKey || null, diseaseKey: d.diseaseKey || null, isHealthy: !!d.isHealthy, probability: p };
  }

  M.compute = function (name, size, cropHint, forcedTop) {
    var h = U.hashString(name + '|' + size + '|' + (cropHint || ''));
    var h2 = U.hashString('b' + h), h3 = U.hashString('c' + h);
    var L = labels(cropHint);
    var pool = L.own.concat(L.rest);
    if (!pool.length) throw H.err('SERVER', 'No disease data loaded');
    var picks = [];
    if (forcedTop && AN.data.diseases[forcedTop]) {
      picks.push(forcedTop);
      var sameCrop = pool.filter(function (lab) { return lab !== forcedTop && AN.data.diseases[lab].cropKey === AN.data.diseases[forcedTop].cropKey; });
      sameCrop.slice(0, 2).forEach(function (lab) { picks.push(lab); });
    }
    var n = L.own.length >= 3 ? L.own.length : pool.length;
    var base = h % n, i = 0;
    while (picks.length < 3 && i < pool.length * 2) {
      var lab = pool[(base + i * (1 + (h2 % 3))) % n];
      if (picks.indexOf(lab) < 0) picks.push(lab);
      i++;
    }
    for (i = 0; picks.length < 3 && i < pool.length; i++) if (picks.indexOf(pool[i]) < 0) picks.push(pool[i]);
    var p1 = forcedTop ? (0.64 + (h2 % 2200) / 10000) : (0.45 + (h2 % 3500) / 10000);
    var p2 = (1 - p1) * (0.35 + (h3 % 30) / 100);
    var p3 = (1 - p1 - p2) * (0.30 + ((h3 >>> 8) % 30) / 100);
    var probs = [p1, p2, p3].map(function (p) { return Math.round(p * 1000) / 1000; });
    var margin = Math.round((probs[0] - probs[1]) * 1000) / 1000;
    var level = margin >= 0.35 ? 'low' : margin >= 0.15 ? 'medium' : 'high';
    var top = AN.data.diseases[picks[0]] || {};
    var explanation = [t('api.disease.exp.sample')];
    var sym = top.symptoms && AN.i18n.tName(top.symptoms);
    if (sym) explanation.push(t('api.disease.exp.symptoms', { text: sym }));
    if (cropHint && top.cropKey && top.cropKey !== cropHint) explanation.push(t('api.disease.exp.cropMismatch'));
    return {
      model: U.deepClone(MODEL),
      topK: picks.map(function (lab, k) { return item(lab, probs[k]); }),
      uncertainty: { level: level, margin: margin, note: t('api.disease.unc.' + level) },
      explanation: explanation,
      advice: U.deepClone(top.advice || { confirmSteps: [], organic: [], chemical: [], prevention: [] }),
      disclaimer: DISCLAIMER
    };
  };

  function thumb(file) {
    try { return Promise.resolve(U.imageToThumb(file)).then(function (d) { return d; }, function () { return null; }); }
    catch (e) { return Promise.resolve(null); }
  }

  function makeSampleThumb(label) {
    if (typeof document === 'undefined') return null;
    try {
      var d = AN.data.diseases[label] || {};
      var c = document.createElement('canvas');
      c.width = 160; c.height = 160;
      var ctx = c.getContext('2d');
      var gBg = ctx.createLinearGradient(0, 0, 160, 160);
      gBg.addColorStop(0, '#132a1f'); gBg.addColorStop(1, '#1e4230');
      ctx.fillStyle = gBg; ctx.fillRect(0, 0, 160, 160);
      ctx.save(); ctx.translate(80, 82); ctx.rotate(-0.35);
      var gLf = ctx.createLinearGradient(-40, 40, 40, -50);
      gLf.addColorStop(0, d.isHealthy ? '#1f7a3d' : '#2e6f2c');
      gLf.addColorStop(1, d.isHealthy ? '#5ad17a' : '#7ea844');
      ctx.fillStyle = gLf;
      ctx.beginPath(); ctx.moveTo(-48, 38); ctx.quadraticCurveTo(-20, -48, 52, -40); ctx.quadraticCurveTo(32, 42, -48, 38); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-46, 36); ctx.quadraticCurveTo(4, -4, 48, -36); ctx.stroke();
      if (!d.isHealthy) {
        var spots = d.group === 'mite' ? [[-8, 6, 4], [10, -8, 3], [22, 2, 4], [-20, 16, 3], [4, 14, 3]]
          : [[-6, 4, 11], [18, -10, 9], [-22, 16, 8], [10, 15, 7]];
        spots.forEach(function (sp) {
          ctx.fillStyle = d.group === 'viral' ? '#eab308' : '#7c3f1c';
          ctx.beginPath(); ctx.arc(sp[0], sp[1], sp[2], 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(253,224,71,0.55)'; ctx.lineWidth = 1.5; ctx.stroke();
        });
      }
      ctx.restore();
      return c.toDataURL('image/jpeg', 0.72);
    } catch (e) { return null; }
  }

  function saveEntry(entry, opts) {
    if (entry.userId && !(opts && opts.noSave)) {
      H.ensureSeed();
      var hist = S.get('db.diseaseHistory', []);
      hist.unshift(entry);
      S.set('db.diseaseHistory', hist.slice(0, 50));
    }
  }

  M.predict = function (req, opts) {
    req = req || {};
    var started = Date.now(), file = req.image;
    return U.sleep(H.latency() + 300).then(function () {
      if (!file) throw H.err('VALIDATION', 'An image is required', 'image');
      if (file.type && OK_TYPES.indexOf(file.type) < 0) throw H.err('VALIDATION', 'File must be a JPG, PNG or WebP image', 'image');
      if (file.size > MAX_BYTES) throw H.err('VALIDATION', 'Image is larger than 5 MB', 'image');
      var user = (opts && opts.noSave) ? null : AN.store.getUser();
      var res = M.compute(file.name || 'upload', file.size || 0, req.cropHint);
      return thumb(file).then(function (th) {
        var entry = Object.assign({
          id: U.uid('dh'), userId: user ? user.id : null, farmId: req.farmId || null,
          createdAt: new Date().toISOString(), cropHint: req.cropHint || null, imageThumb: th
        }, res);
        saveEntry(entry, opts);
        return H.ok(entry, { source: 'mock', isSample: true, notSaved: !!(opts && opts.noSave), latencyMs: Date.now() - started });
      });
    }).catch(function (e) {
      var known = e && /^(VALIDATION|AUTH|NOT_FOUND|NETWORK|SERVER)$/.test(e.code || '');
      if (!known && g.console) console.error('[api.mock.disease]', e);
      return H.fail(known ? e.code : 'SERVER', e && e.message, e && e.field, { source: 'mock', isSample: true });
    });
  };

  /** Instant offline sample simulation without needing a user file. */
  M.samplePredict = function (classLabel, farmId, opts) {
    var started = Date.now();
    return U.sleep(H.latency() + 260).then(function () {
      var d = AN.data.diseases && AN.data.diseases[classLabel];
      if (!d) throw H.err('VALIDATION', 'Unknown sample class', 'classLabel');
      var user = AN.store.getUser();
      var res = M.compute('sample_' + classLabel, classLabel.length * 1024, d.cropKey, classLabel);
      var entry = Object.assign({
        id: U.uid('dh'), userId: user ? user.id : null, farmId: farmId || null,
        createdAt: new Date().toISOString(), cropHint: d.cropKey, imageThumb: makeSampleThumb(classLabel)
      }, res);
      saveEntry(entry, opts);
      return H.ok(entry, { source: 'mock', isSample: true, notSaved: !!(opts && opts.noSave), latencyMs: Date.now() - started });
    }).catch(function (e) {
      return H.fail(e.code || 'SERVER', e && e.message, e && e.field, { source: 'mock', isSample: true });
    });
  };

  M.history = function (q) {
    q = q || {};
    return H.mock(function () {
      var u = H.requireUser();
      H.ensureSeed();
      var list = S.get('db.diseaseHistory', []).filter(function (x) { return u.role === 'admin' || x.userId === u.id; });
      if (q.farmId) list = list.filter(function (x) { return x.farmId === q.farmId; });
      list.sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; });
      return U.deepClone(q.limit ? list.slice(0, q.limit) : list);
    }, { isSample: true });
  };
})(typeof window !== 'undefined' ? window : globalThis);
