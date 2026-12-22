/* AgroNex AI v4 - Weather mock & offline scenario simulator.
   Supports explicit simulation scenarios ('normal', 'heatwave', 'rain', 'drought') stored in store('sim.weatherScenario'),
   or 'auto' (live Open-Meteo with 60-min cache & 5s timeout, falling back to weatherFallback cleanly). */
(function (g) {
  'use strict';
  var AN = g.AgroNex, H = AN.http, S = AN.store, U = AN.util;
  var M = AN.api.mock.weather = {};

  var BASE = 'https://api.open-meteo.com/v1/forecast';
  var TIMEOUT_MS = 5000;
  var SCENARIO_KEY = 'sim.weatherScenario';

  function dayStr(offset) {
    var d = new Date();
    d.setDate(d.getDate() + offset);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  // [tmax, tmin, rainMm, rainProbPct, et0Mm, windMaxKmh, WMO code]
  var SCENARIO_ROWS = {
    normal: {
      current: { temp: 28, humidity: 58, windKmh: 9, code: 1, isDay: true },
      rows: [
        [31, 19, 0, 10, 4.8, 12, 1],
        [32, 20, 0, 10, 5.0, 13, 2],
        [30, 20, 1.5, 30, 4.4, 14, 3],
        [29, 21, 9.0, 65, 3.6, 17, 61],
        [28, 20, 4.0, 45, 3.9, 14, 80],
        [30, 19, 0, 15, 4.5, 11, 2],
        [31, 19, 0, 5, 4.9, 10, 1]
      ]
    },
    heatwave: {
      current: { temp: 39, humidity: 26, windKmh: 16, code: 0, isDay: true },
      rows: [
        [40, 26, 0, 0, 7.1, 18, 0],
        [41, 27, 0, 0, 7.4, 19, 0],
        [40, 26, 0, 5, 7.0, 16, 1],
        [38, 25, 0, 5, 6.6, 15, 1],
        [37, 24, 0, 10, 6.2, 14, 2],
        [36, 24, 0, 10, 5.9, 13, 2],
        [35, 23, 0, 15, 5.6, 12, 2]
      ]
    },
    rain: {
      current: { temp: 25, humidity: 88, windKmh: 21, code: 63, isDay: true },
      rows: [
        [26, 21, 18.5, 90, 2.5, 22, 63],
        [25, 21, 26.0, 95, 2.2, 24, 65],
        [26, 20, 14.0, 80, 2.8, 19, 80],
        [27, 21, 8.5, 70, 3.2, 16, 61],
        [28, 21, 3.0, 45, 3.8, 13, 3],
        [29, 20, 0.5, 20, 4.2, 11, 2],
        [30, 20, 0, 10, 4.6, 10, 1]
      ]
    },
    drought: {
      current: { temp: 34, humidity: 34, windKmh: 12, code: 0, isDay: true },
      rows: [
        [35, 22, 0, 0, 6.2, 13, 0],
        [36, 22, 0, 0, 6.4, 14, 0],
        [36, 23, 0, 0, 6.5, 15, 0],
        [35, 22, 0, 5, 6.1, 12, 1],
        [35, 22, 0, 5, 6.0, 11, 1],
        [34, 21, 0, 5, 5.8, 11, 1],
        [34, 21, 0, 5, 5.7, 10, 1]
      ]
    }
  };

  M.SCENARIOS = ['auto', 'normal', 'heatwave', 'rain', 'drought'];
  M.getScenario = function () {
    var sc = S.get(SCENARIO_KEY, 'auto');
    return M.SCENARIOS.indexOf(sc) >= 0 ? sc : 'auto';
  };
  M.setScenario = function (sc) {
    if (M.SCENARIOS.indexOf(sc) < 0) sc = 'auto';
    S.set(SCENARIO_KEY, sc);
    if (AN.events) AN.events.emit('weather:scenario', sc);
    return sc;
  };

  function coords(lat, lon) {
    if (lat && typeof lat === 'object') { lon = lat.lon; lat = lat.lat; }
    var la = H.num(lat), lo = H.num(lon);
    if (isNaN(la) || la < -90 || la > 90) throw H.err('VALIDATION', 'lat must be between -90 and 90', 'lat');
    if (isNaN(lo) || lo < -180 || lo > 180) throw H.err('VALIDATION', 'lon must be between -180 and 180', 'lon');
    return { lat: la, lon: lo };
  }
  function cacheKey(c) { return 'cache.weather.' + c.lat.toFixed(2) + ',' + c.lon.toFixed(2); }

  function buildScenario(name, c) {
    var s = SCENARIO_ROWS[name] || SCENARIO_ROWS.normal;
    return {
      location: { lat: c.lat, lon: c.lon, tz: 'Asia/Kolkata' },
      current: Object.assign({}, s.current),
      daily: s.rows.map(function (r, i) {
        return { date: dayStr(i), tmax: r[0], tmin: r[1], rainMm: r[2], rainProbPct: r[3], et0Mm: r[4], windMaxKmh: r[5], code: r[6] };
      }),
      fetchedAt: new Date().toISOString(),
      source: 'fallback',
      scenario: name
    };
  }

  function normalise(j, c) {
    var cur = j.current || {}, d = j.daily || {}, t = d.time || [];
    return {
      location: { lat: c.lat, lon: c.lon, tz: j.timezone || 'auto' },
      current: {
        temp: cur.temperature_2m, humidity: cur.relative_humidity_2m, windKmh: cur.wind_speed_10m,
        code: cur.weather_code, isDay: cur.is_day === 1 || cur.is_day === true
      },
      daily: t.map(function (date, i) {
        return {
          date: date, tmax: d.temperature_2m_max[i], tmin: d.temperature_2m_min[i],
          rainMm: d.precipitation_sum[i] || 0,
          rainProbPct: d.precipitation_probability_max ? (d.precipitation_probability_max[i] || 0) : 0,
          et0Mm: d.et0_fao_evapotranspiration ? d.et0_fao_evapotranspiration[i] : undefined,
          windMaxKmh: d.wind_speed_10m_max ? d.wind_speed_10m_max[i] : 0,
          code: d.weather_code ? d.weather_code[i] : 0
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
    ]).then(function (j) {
      clearTimeout(timer);
      if (!j || !j.daily || !j.daily.time) throw new Error('bad payload');
      return normalise(j, c);
    }, function (e) { clearTimeout(timer); throw e; });
  }

  function fallback(c) {
    var w = U.deepClone(AN.data.weatherFallback);
    w.location = { lat: c.lat, lon: c.lon, tz: (w.location && w.location.tz) || 'Asia/Kolkata' };
    w.fetchedAt = new Date().toISOString();
    w.source = 'fallback';
    w.scenario = 'normal';
    return w;
  }

  M.fetch = function (lat, lon, opts) {
    var c = coords(lat, lon);
    var sc = (opts && opts.scenario) || M.getScenario();
    if (sc && sc !== 'auto' && SCENARIO_ROWS[sc]) {
      return Promise.resolve(buildScenario(sc, c));
    }
    var key = cacheKey(c);
    var hit = S.get(key, null);
    if (!(opts && opts.force) && hit && hit.data && hit.data.source === 'live' && Date.now() - hit.at < (AN.config.WEATHER_CACHE_MIN || 60) * 60000) {
      return Promise.resolve(hit.data);
    }
    return fetchLive(c).then(function (w) {
      S.set(key, { at: Date.now(), data: w });
      return w;
    }, function () {
      return fallback(c);
    });
  };

  M.get = function (lat, lon, opts) {
    var started = Date.now();
    return Promise.resolve().then(function () { return M.fetch(lat, lon, opts); }).then(function (w) {
      return H.ok(w, { source: w.source === 'live' ? 'live' : 'fallback', isSample: w.source !== 'live', scenario: w.scenario || null, latencyMs: Date.now() - started });
    }, function (e) {
      return H.fail(e && e.code ? e.code : 'SERVER', e && e.message, e && e.field, { source: 'mock' });
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
