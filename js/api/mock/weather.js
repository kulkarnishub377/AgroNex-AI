/* AgroNex AI - weather "mock": live Open-Meteo straight from the browser (60-min cache, 5 s timeout),
   falling back to AgroNex.data.weatherFallback (source 'fallback', flagged as sample). Normalised to the Weather shape. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, H = AN.http, S = AN.store, U = AN.util;
  var M = AN.api.mock.weather = {};

  var BASE = 'https://api.open-meteo.com/v1/forecast';
  var TIMEOUT_MS = 5000;

  function coords(lat, lon) {
    if (lat && typeof lat === 'object') { lon = lat.lon; lat = lat.lat; }
    var la = H.num(lat), lo = H.num(lon);
    if (isNaN(la) || la < -90 || la > 90) throw H.err('VALIDATION', 'lat must be between -90 and 90', 'lat');
    if (isNaN(lo) || lo < -180 || lo > 180) throw H.err('VALIDATION', 'lon must be between -180 and 180', 'lon');
    return { lat: la, lon: lo };
  }
  function cacheKey(c) { return 'cache.weather.' + c.lat.toFixed(2) + ',' + c.lon.toFixed(2); }

  function normalise(j, c) {
    var cur = j.current || {}, d = j.daily || {}, t = d.time || [];
    return {
      location: { lat: c.lat, lon: c.lon, tz: j.timezone || 'auto' },
      current: { temp: cur.temperature_2m, humidity: cur.relative_humidity_2m, windKmh: cur.wind_speed_10m, code: cur.weather_code, isDay: cur.is_day === 1 || cur.is_day === true },
      daily: t.map(function (date, i) {
        return {
          date: date, tmax: d.temperature_2m_max[i], tmin: d.temperature_2m_min[i], rainMm: d.precipitation_sum[i] || 0,
          rainProbPct: d.precipitation_probability_max ? (d.precipitation_probability_max[i] || 0) : 0,
          et0Mm: d.et0_fao_evapotranspiration ? d.et0_fao_evapotranspiration[i] : undefined,
          windMaxKmh: d.wind_speed_10m_max ? d.wind_speed_10m_max[i] : 0, code: d.weather_code ? d.weather_code[i] : 0
        };
      }),
      fetchedAt: new Date().toISOString(),
      source: 'live'
    };
  }

  function fetchLive(c) {
    var url = BASE + '?latitude=' + c.lat + '&longitude=' + c.lon +
      '&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code,is_day' +
      '&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,et0_fao_evapotranspiration,wind_speed_10m_max,weather_code' +
      '&timezone=auto&forecast_days=7';
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer;
    var killer = new Promise(function (_, rej) {
      timer = setTimeout(function () { if (ctl) ctl.abort(); rej(new Error('timeout')); }, TIMEOUT_MS);
      if (timer && timer.unref) timer.unref();
    });
    return Promise.race([
      Promise.resolve(g.fetch(url, ctl ? { signal: ctl.signal } : undefined)).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }),
      killer
    ]).then(function (j) { clearTimeout(timer); if (!j || !j.daily || !j.daily.time) throw new Error('bad payload'); return normalise(j, c); },
      function (e) { clearTimeout(timer); throw e; });
  }

  function fallback(c) {
    var w = U.deepClone(AN.data.weatherFallback);
    w.location = { lat: c.lat, lon: c.lon, tz: (w.location && w.location.tz) || 'Asia/Kolkata' };
    w.fetchedAt = new Date().toISOString();
    w.source = 'fallback';
    return w;
  }

  /** Promise<Weather> (never rejects except VALIDATION). Used directly by other mocks. */
  M.fetch = function (lat, lon) {
    var c = coords(lat, lon), key = cacheKey(c);
    var hit = S.get(key, null);
    if (hit && hit.data && hit.data.source === 'live' && Date.now() - hit.at < (AN.config.WEATHER_CACHE_MIN || 60) * 60000) {
      return Promise.resolve(hit.data);
    }
    return fetchLive(c).then(function (w) { S.set(key, { at: Date.now(), data: w }); return w; },
      function () { return fallback(c); });
  };

  M.get = function (lat, lon) {
    var started = Date.now();
    return Promise.resolve().then(function () { return M.fetch(lat, lon); }).then(function (w) {
      return H.ok(w, { source: w.source === 'live' ? 'live' : 'fallback', isSample: w.source !== 'live', latencyMs: Date.now() - started });
    }, function (e) {
      return H.fail(e && e.code ? e.code : 'SERVER', e && e.message, e && e.field, { source: 'mock' });
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
