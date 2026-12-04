/* AgroNex AI - offline weather fallback (Weather shape, Shrirampur, Ahilyanagar area). SAMPLE numbers, not a real forecast. Dates start today. */
(function (root) {
  'use strict';
  root.AgroNex = root.AgroNex || {};
  root.AgroNex.data = root.AgroNex.data || {};

  function dayStr(offset) {
    var d = new Date();
    d.setDate(d.getDate() + offset);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  // [tmax, tmin, rainMm, rainProbPct, et0Mm, windMaxKmh, WMO code]
  var ROWS = [
    [31, 19, 0, 5, 4.8, 14, 1],
    [32, 20, 0, 10, 5.0, 16, 2],
    [30, 20, 1.2, 35, 4.4, 15, 3],
    [28, 21, 12.5, 80, 3.2, 20, 61],
    [27, 21, 6.0, 55, 3.5, 18, 80],
    [29, 20, 0, 15, 4.3, 12, 2],
    [31, 19, 0, 5, 4.9, 11, 1]
  ];
  root.AgroNex.data.weatherFallback = {
    location: { lat: 19.62, lon: 74.65, tz: 'Asia/Kolkata' },
    current: { temp: 27, humidity: 62, windKmh: 10, code: 1, isDay: true },
    daily: ROWS.map(function (r, i) {
      return { date: dayStr(i), tmax: r[0], tmin: r[1], rainMm: r[2], rainProbPct: r[3], et0Mm: r[4], windMaxKmh: r[5], code: r[6] };
    }),
    fetchedAt: new Date().toISOString(),
    source: 'fallback'
  };
})(typeof window !== 'undefined' ? window : globalThis);
