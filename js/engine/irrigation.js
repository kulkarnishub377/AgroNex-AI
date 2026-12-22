/*
 * AgroNex AI - irrigation engine (pure functions).
 * FAO-56 style: ETc = Kc * ETo, daily root-zone soil-water balance.
 * Results are a SIMULATED ESTIMATE, not measured savings.
 *
 * Browser: window.AgroNex.engine.irrigation   Node: module.exports
 * Crop parameters come from AgroNex.data.cropsCatalog (or req.crop override),
 * soil fc/wp from AgroNex.data.soils (or the built-in table below),
 * default weather from AgroNex.data.weatherFallback (or req.weather).
 *
 * Errors: recommend() throws an Error with .code='VALIDATION' and .field for
 * unusable input (unknown crop/soil, bad sowingDate). The API mock layer catches it.
 */
(function (root) {
  'use strict';
  root.AgroNex = root.AgroNex || {};
  var A = root.AgroNex;
  A.engine = A.engine || {};

  var SOILS = {
    black:     { fc: 0.40, wp: 0.22 },
    clay_loam: { fc: 0.32, wp: 0.17 },
    loam:      { fc: 0.27, wp: 0.12 },
    alluvial:  { fc: 0.30, wp: 0.14 },
    red:       { fc: 0.22, wp: 0.10 },
    sandy:     { fc: 0.10, wp: 0.05 }
  };
  var ACRE_M2 = 4046.86;
  // Typical share of pumped water that reaches the root zone (application efficiency, not calibrated).
  var EFFICIENCY = { drip: 0.9, sprinkler: 0.75, flood: 0.6 };
  var COMPARISON_LABEL = 'simulated estimate, not measured savings';

  /* ---------- date helpers (YYYY-MM-DD, UTC arithmetic) ---------- */
  function parseDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
    if (!m) return NaN;
    return Date.UTC(+m[1], +m[2] - 1, +m[3]);
  }
  function fmtDate(ms) { return new Date(ms).toISOString().slice(0, 10); }
  function addDays(s, n) { return fmtDate(parseDate(s) + n * 86400000); }
  function diffDays(a, b) { return Math.round((parseDate(a) - parseDate(b)) / 86400000); }
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function r1(x) { return Math.round(x * 10) / 10; }
  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function err(msg, field) { var e = new Error(msg); e.code = 'VALIDATION'; e.field = field; return e; }

  /* ---------- soil / crop ---------- */
  function soilParams(soilType) {
    var d = A.data && A.data.soils && A.data.soils[soilType];
    if (d && typeof d.fc === 'number' && typeof d.wp === 'number') return d;
    return SOILS[soilType] || null;
  }
  function cropParams(cropKey) {
    return (A.data && A.data.cropsCatalog && A.data.cropsCatalog[cropKey]) || null;
  }

  // Total available water (mm) = 1000 (fc - wp) Zr
  function taw(soilType, rootDepthM) {
    var s = soilParams(soilType);
    if (!s) throw err('Unknown soilType: ' + soilType, 'soilType');
    return 1000 * (s.fc - s.wp) * rootDepthM;
  }
  function raw(soilType, rootDepthM, p) { return p * taw(soilType, rootDepthM); }
  function effectiveRain(p) { p = +p || 0; return p < 5 ? 0 : 0.8 * p; }

  function stageEnds(crop) {
    var sd = crop.stageDays, e1 = sd[0], e2 = e1 + sd[1], e3 = e2 + sd[2], e4 = e3 + sd[3];
    return [e1, e2, e3, e4];
  }
  // day = days after sowing (0 = sowing day)
  function stageAt(crop, day) {
    var e = stageEnds(crop);
    if (day < e[0]) return 'ini';
    if (day < e[1]) return 'dev';
    if (day < e[2]) return 'mid';
    return 'late';
  }
  function kcAt(crop, day) {
    var sd = crop.stageDays, e = stageEnds(crop);
    if (day < e[0]) return crop.kcIni;
    if (day < e[1]) return crop.kcIni + (crop.kcMid - crop.kcIni) * (day - e[0]) / sd[1];
    if (day < e[2]) return crop.kcMid;
    if (day < e[3]) return crop.kcMid + (crop.kcEnd - crop.kcMid) * (day - e[2]) / sd[3];
    return crop.kcEnd;
  }
  // root depth grows linearly from min to max over ini+dev, then stays at max
  function rootDepthAt(crop, day) {
    var lo = crop.rootDepthM[0], hi = crop.rootDepthM[1];
    var span = crop.stageDays[0] + crop.stageDays[1];
    if (day <= 0) return lo;
    if (day >= span) return hi;
    return lo + (hi - lo) * day / span;
  }

  /*
   * simulate(strategy, days, dr0, opts)
   *  days: [{date, etcMm, rainMm, rainProbPct, tawMm, rawMm}]
   *  dr0:  initial depletion (mm)
   *  opts: {fixedIntervalDays, fixedDepthMm, acres}
   * strategies: 'fixed' | 'threshold' | 'weather_aware'
   * Day order: irrigation decision from start-of-day depletion, then
   *   Dr' = Dr - effRain - irr + ETc ; deepPerc = max(0,-Dr') ; clamp 0..TAW
   * stressDay = end-of-day depletion above RAW.
   */
  function simulate(strategy, days, dr0, opts) {
    opts = opts || {};
    var N = Math.max(1, Math.round(opts.fixedIntervalDays || 4));
    var depth = opts.fixedDepthMm != null ? opts.fixedDepthMm : 40;
    var dr = dr0, total = 0, events = 0, stress = 0, deep = 0, series = [];
    for (var i = 0; i < days.length; i++) {
      var d = days[i];
      dr = clamp(dr, 0, d.tawMm);
      var eff = effectiveRain(d.rainMm);
      var irr = 0;
      if (strategy === 'fixed') {
        if (i % N === 0) irr = depth;
      } else {
        var trigger = dr + d.etcMm - eff >= d.rawMm;
        if (trigger) {
          var need = Math.max(0, dr - eff);
          if (strategy === 'weather_aware') {
            var exp = 0;
            for (var k = 1; k <= 2 && i + k < days.length; k++) {
              exp += effectiveRain(days[i + k].rainMm) * ((days[i + k].rainProbPct == null ? 100 : days[i + k].rainProbPct) / 100);
            }
            irr = exp >= need ? 0 : need - exp;
          } else {
            irr = need;
          }
        }
      }
      if (irr < 0.05) irr = 0;
      var next = dr - eff - irr + d.etcMm;
      if (next < 0) { deep += -next; next = 0; }
      next = Math.min(next, d.tawMm);
      if (next > d.rawMm + 1e-9) stress++;
      if (irr > 0) { events++; total += irr; }
      series.push({
        date: d.date,
        depletionMm: r1(next),
        irrigationMm: r1(irr),
        rainMm: r1(d.rainMm || 0),
        etcMm: r1(d.etcMm)
      });
      dr = next;
    }
    var acres = opts.acres == null ? 1 : opts.acres;
    return {
      id: strategy,
      totalIrrigationMm: r1(total),
      litres: Math.round(total * acres * ACRE_M2),
      events: events,
      stressDays: stress,
      deepPercolationMm: r1(deep),
      series: series
    };
  }

  function resolveWeather(req) {
    var w = req.weather || (A.data && A.data.weatherFallback) || null;
    return {
      weather: w,
      source: req.weather ? (req.weather.source || 'remote') : (w ? (w.source || 'fallback') : 'none')
    };
  }

  /* ---------- main entry ---------- */
  function recommend(req) {
    req = req || {};
    var missing = [], assumptions = [];
    var crop = req.crop || cropParams(req.cropKey);
    if (!crop) throw err('Unknown cropKey: ' + req.cropKey, 'cropKey');
    var soil = soilParams(req.soilType);
    if (!soil) throw err('Unknown soilType: ' + req.soilType, 'soilType');
    if (isNaN(parseDate(req.sowingDate))) throw err('Invalid sowingDate', 'sowingDate');

    var wx = resolveWeather(req);
    var daily = wx.weather && wx.weather.daily;
    if (!daily || !daily.length) throw err('No weather data available', 'weather');

    var horizon = Math.max(1, Math.min(req.horizonDays || 7, daily.length));
    var acres = req.areaAcres == null ? 1 : req.areaAcres;
    var interval = req.fixedIntervalDays || 4;
    var fixedDepth = req.fixedDepthMm != null ? req.fixedDepthMm : 40;
    var today = req.today || daily[0].date || todayStr();
    var eff = EFFICIENCY[req.method] || null;
    // water to pump so that `mm` reaches the roots; null when the irrigation method is unknown
    function gross(mm) { return eff ? { mm: r1(mm / eff), litres: Math.round(mm / eff * acres * ACRE_M2) } : { mm: null, litres: null }; }

    var days = [];
    for (var i = 0; i < horizon; i++) {
      var w = daily[i];
      var dayNo = diffDays(w.date, req.sowingDate);
      var kc = kcAt(crop, dayNo);
      var eto = w.et0Mm;
      if (typeof eto !== 'number') {
        eto = 4.5;
        if (missing.indexOf('et0Mm') < 0) missing.push('et0Mm');
      }
      var zr = rootDepthAt(crop, dayNo);
      var tawMm = taw(req.soilType, zr);
      days.push({
        date: w.date, dayNo: dayNo, kc: kc, etoMm: eto, etcMm: kc * eto,
        rainMm: w.rainMm || 0, rainProbPct: w.rainProbPct == null ? 100 : w.rainProbPct,
        tawMm: tawMm, rawMm: crop.p * tawMm
      });
    }
    if (missing.indexOf('et0Mm') >= 0) {
      assumptions.push({ code: 'et0_default', text: 'Reference ET missing in weather data; 4.5 mm/day assumed.' });
    }
    var d0 = days[0];

    // initial depletion
    var dr0;
    if (typeof req.soilMoisturePct === 'number') {
      // volumetric water content (%): Dr = 1000 (fc - theta) Zr
      dr0 = clamp(1000 * (soil.fc - req.soilMoisturePct / 100) * rootDepthAt(crop, d0.dayNo), 0, d0.tawMm);
      assumptions.push({ code: 'moisture_volumetric', text: 'soilMoisturePct is treated as volumetric water content (%).' });
    } else if (req.lastIrrigationDate && !isNaN(parseDate(req.lastIrrigationDate))) {
      var since = Math.max(0, diffDays(d0.date, req.lastIrrigationDate));
      dr0 = clamp(since * d0.etcMm, 0, d0.tawMm);
      missing.push('soilMoisturePct');
      assumptions.push({ code: 'depletion_from_last_irrigation', text: 'No soil moisture reading; depletion estimated as days since last irrigation x today\'s ETc, assuming the root zone was full then.', params: { days: since } });
    } else {
      dr0 = 0.5 * d0.rawMm;
      missing.push('soilMoisturePct');
      assumptions.push({ code: 'depletion_half_raw', text: 'No soil moisture reading; starting depletion assumed at 50% of readily available water.' });
    }

    var sopts = { fixedIntervalDays: interval, fixedDepthMm: fixedDepth, acres: acres };
    var fixed = simulate('fixed', days, dr0, sopts);
    var thr = simulate('threshold', days, dr0, sopts);
    var wa = simulate('weather_aware', days, dr0, sopts);
    [fixed, thr, wa].forEach(function (s) { var gr = gross(s.totalIrrigationMm); s.grossIrrigationMm = gr.mm; s.grossLitres = gr.litres; });

    // today's decision follows the weather-aware strategy
    var waToday = wa.series[0].irrigationMm, thrToday = thr.series[0].irrigationMm;
    var decision, depth = 0, reasons = [];
    var triggerToday = dr0 + d0.etcMm - effectiveRain(d0.rainMm) >= d0.rawMm;
    if (waToday > 0) {
      decision = 'irrigate'; depth = waToday;
      reasons.push({ code: 'depletion_reaches_raw', text: 'Projected depletion by end of today reaches the readily available water limit.', params: { depletionMm: r1(dr0), rawMm: r1(d0.rawMm) } });
      reasons.push({ code: 'refill', text: 'Suggested depth refills the root zone to field capacity, net of expected rain.' });
    } else if (thrToday > 0) {
      decision = 'delay_for_rain';
      reasons.push({ code: 'rain_expected', text: 'Irrigation would normally be due, but forecast rain over the next 2 days may cover the need. Re-check after the rain.' });
    } else {
      decision = 'wait';
      reasons.push({ code: 'enough_water', text: 'Root zone still holds enough readily available water.', params: { depletionMm: r1(dr0), rawMm: r1(d0.rawMm) } });
      if (triggerToday === false && d0.rainMm >= 5) {
        reasons.push({ code: 'rain_today', text: 'Rain forecast for today counts toward the soil water.', params: { rainMm: r1(d0.rainMm) } });
      }
    }
    reasons.push({ code: 'etc', text: 'ETc = Kc x ETo for the current growth stage.', params: { kc: Math.round(d0.kc * 100) / 100, etoMmDay: r1(d0.etoMm), etcMmDay: r1(d0.etcMm) } });

    // next check date
    var nextCheck;
    if (decision === 'irrigate') nextCheck = addDays(today, 1);
    else if (decision === 'delay_for_rain') nextCheck = addDays(today, 2);
    else {
      var nxt = null;
      for (var j = 1; j < wa.series.length; j++) {
        if (wa.series[j].irrigationMm > 0) { nxt = wa.series[j].date; break; }
      }
      nextCheck = nxt || addDays(today, Math.min(3, horizon));
    }

    var vsMm = fixed.totalIrrigationMm - wa.totalIrrigationMm;
    var vsPct = fixed.totalIrrigationMm > 0 ? (vsMm / fixed.totalIrrigationMm) * 100 : 0;

    assumptions.push(eff
      ? { code: 'method_efficiency', text: 'About ' + Math.round(eff * 100) + '% of the pumped water is assumed to reach the roots with ' + req.method + ' irrigation (typical value). Water to pump includes this loss.', params: { method: req.method, pct: Math.round(eff * 100) } }
      : { code: 'net_depth', text: 'Depths are net crop requirement; application efficiency of the irrigation method is not applied.' });
    var pump = gross(depth);
    assumptions.push({ code: 'effective_rain', text: 'Effective rain = 0 below 5 mm/day, otherwise 80% of rainfall.' });
    assumptions.push({ code: 'rooting', text: 'Root depth grows linearly from sowing to the end of the development stage. Crop and soil values are typical, not calibrated to this field.' });
    if (horizon < (req.horizonDays || 7)) {
      assumptions.push({ code: 'short_horizon', text: 'Weather data covers fewer days than requested.', params: { days: horizon } });
    }

    return {
      today: {
        date: d0.date,
        stage: stageAt(crop, d0.dayNo),
        kc: Math.round(d0.kc * 100) / 100,
        etoMmDay: r1(d0.etoMm),
        etcMmDay: r1(d0.etcMm),
        depletionMm: r1(dr0),
        tawMm: r1(d0.tawMm),
        rawMm: r1(d0.rawMm),
        decision: decision,
        depthMm: r1(depth),
        litres: Math.round(depth * acres * ACRE_M2),
        efficiency: eff,
        grossDepthMm: pump.mm,
        grossLitres: pump.litres,
        nextCheckDate: nextCheck,
        reasons: reasons
      },
      strategies: [fixed, thr, wa],
      comparison: { vsFixedMm: r1(vsMm), vsFixedPct: Math.round(vsPct * 10) / 10, label: COMPARISON_LABEL },
      assumptions: assumptions,
      missingInputs: missing,
      weatherSource: wx.source
    };
  }

  var api = {
    SOILS: SOILS, ACRE_M2: ACRE_M2, EFFICIENCY: EFFICIENCY,
    taw: taw, raw: raw, effectiveRain: effectiveRain,
    stageAt: stageAt, kcAt: kcAt, rootDepthAt: rootDepthAt,
    simulate: simulate, recommend: recommend,
    dateUtil: { parseDate: parseDate, fmtDate: fmtDate, addDays: addDays, diffDays: diffDays, todayStr: todayStr }
  };
  A.engine.irrigation = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
