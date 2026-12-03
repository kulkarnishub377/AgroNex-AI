/* AgroNex AI - admin stats mock (made-up numbers from AgroNex.data.adminStats, sampleOnly:true). Admin role required. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, H = AN.http, U = AN.util;
  var M = AN.api.mock.admin = {};

  M.stats = function () {
    return H.mock(function () {
      var u = H.requireUser();
      if (u.role !== 'admin') throw H.err('AUTH', 'Admin access required');
      var s = U.deepClone(AN.data.adminStats || {});
      s.sampleOnly = true;
      return s;
    }, { isSample: true });
  };
})(typeof window !== 'undefined' ? window : globalThis);
