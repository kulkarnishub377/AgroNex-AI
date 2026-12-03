/* AgroNex AI - crop recommendation mock -> AgroNex.engine.croprec (stand-in, SAMPLE result). */
(function (g) {
  'use strict';
  var AN = g.AgroNex, H = AN.http;
  var M = AN.api.mock.crop = {};
  var FEATURES = ['N', 'P', 'K', 'ph', 'temperature', 'humidity', 'rainfall'];

  M.recommend = function (input) {
    return H.mock(function () {
      input = input || {};
      var clean = {}, any = false;
      FEATURES.forEach(function (f) {
        if (input[f] === undefined || input[f] === null || input[f] === '') return;
        var n = H.num(input[f]);
        if (isNaN(n)) throw H.err('VALIDATION', f + ' must be a number', f);
        clean[f] = n; any = true;
      });
      if (!any) throw H.err('VALIDATION', 'Provide at least one soil or climate value', 'N');
      if (!AN.engine || !AN.engine.croprec) throw H.err('SERVER', 'Crop engine not loaded');
      return AN.engine.croprec.recommend(clean);
    }, { isSample: true });
  };
})(typeof window !== 'undefined' ? window : globalThis);
