/*
 * AgroNex AI - crop recommendation stand-in (pure functions).
 * Ideal-range fit scoring; to be replaced by a trained RandomForest later.
 * Output is a SAMPLE result, not a real prediction.
 *
 * Browser: window.AgroNex.engine.croprec   Node: module.exports
 * Reads AgroNex.data.cropsCatalog[*].idealRanges unless opts.catalog is given.
 */
(function (root) {
  'use strict';
  root.AgroNex = root.AgroNex || {};
  var A = root.AgroNex;
  A.engine = A.engine || {};

  var WEIGHTS = { rainfall: 0.2, temperature: 0.2, humidity: 0.15, ph: 0.15, N: 0.1, P: 0.1, K: 0.1 };
  var FEATURES = ['N', 'P', 'K', 'temperature', 'humidity', 'ph', 'rainfall'];
  var DOMAIN = {
    N: [0, 140], P: [5, 145], K: [5, 205], ph: [3.5, 9.9],
    temperature: [8, 44], humidity: [14, 100], rainfall: [20, 300]
  };
  var DISCLAIMER = 'Sample result, not a real prediction. Rule-based stand-in using typical crop ranges; not a trained model and not agronomic advice.';

  function fit(v, range) {
    var lo = range[0], hi = range[1];
    if (v >= lo && v <= hi) return 1;
    var dist = v < lo ? lo - v : v - hi;
    var width = Math.max(hi - lo, 1e-9);
    return Math.max(0, 1 - dist / width);
  }
  function r3(x) { return Math.round(x * 1000) / 1000; }

  function checkInput(input) {
    var warnings = [], vals = {};
    FEATURES.forEach(function (f) {
      var v = input ? input[f] : undefined;
      if (v === '' || v === null || v === undefined || typeof v === 'boolean' || !isFinite(Number(v))) {
        warnings.push({ feature: f, value: null, domain: DOMAIN[f], code: 'missing' });
        return;
      }
      v = Number(v);
      vals[f] = v;
      if (v < DOMAIN[f][0] || v > DOMAIN[f][1]) {
        warnings.push({ feature: f, value: v, domain: DOMAIN[f], code: 'out_of_domain' });
      }
    });
    return { values: vals, warnings: warnings };
  }

  /*
   * recommend(input, opts) -> CropRecommendation
   * input {N,P,K,ph,temperature,humidity,rainfall}; opts {catalog, topN}
   * missing features are skipped and remaining weights renormalised.
   */
  function recommend(input, opts) {
    opts = opts || {};
    var catalog = opts.catalog || (A.data && A.data.cropsCatalog) || {};
    var topN = opts.topN || 5;
    var chk = checkInput(input);
    var vals = chk.values;
    var present = FEATURES.filter(function (f) { return f in vals; });
    var wsum = present.reduce(function (s, f) { return s + WEIGHTS[f]; }, 0);

    var scored = Object.keys(catalog).map(function (key) {
      var ranges = catalog[key].idealRanges;
      if (!ranges) return null;
      var score = 0, reasons = [], warnings = [];
      present.forEach(function (f) {
        var r = ranges[f];
        if (!r) return;
        var fv = fit(vals[f], r);
        score += (WEIGHTS[f] / (wsum || 1)) * fv;
        reasons.push({ feature: f, value: vals[f], idealRange: r.slice(), fit: r3(fv) });
        if (fv < 0.5) warnings.push(f + (vals[f] < r[0] ? '_low' : '_high'));
      });
      if (!present.length) score = 0;
      return {
        cropKey: key,
        score: r3(score),
        suitability: score >= 0.75 ? 'good' : score >= 0.5 ? 'fair' : 'poor',
        reasons: reasons,
        warnings: warnings
      };
    }).filter(Boolean);

    scored.sort(function (a, b) { return b.score - a.score || (a.cropKey < b.cropKey ? -1 : 1); });

    return {
      model: { name: 'ideal-range-fit', version: '0.1-standin', isMock: true },
      ranked: scored.slice(0, topN),
      inputWarnings: chk.warnings,
      disclaimer: DISCLAIMER
    };
  }

  var api = { WEIGHTS: WEIGHTS, DOMAIN: DOMAIN, FEATURES: FEATURES, fit: fit, checkInput: checkInput, recommend: recommend };
  A.engine.croprec = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
