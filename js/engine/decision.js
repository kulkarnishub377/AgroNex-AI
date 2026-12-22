/*
 * AgroNex AI - decision engine (pure, deterministic, rule based; NOT machine learning).
 * AgroNex.engine.decision.evaluate(ctx) -> DecisionReport   (Node: module.exports)
 *
 * ctx = { farm, planting, cropDef, weather, irrigation (IrrigationResult), latestDisease (<=14 days or null),
 *         calendar (CropCalendar), soilTest, today? }
 *
 * Rules (docs/PLAN.md "Decision engine"): R_IRRIGATE, R_DELAY_RAIN (conflicts R_IRRIGATE), R_HEAT_STRESS,
 * R_DISEASE_CONF, R_FUNGAL_RISK, R_NO_SPRAY, R_FERT_TIMING, R_TASKS_DUE, R_SOIL_TEST, R_NEXT_CROP.
 *  - each rule declares requires (missing -> missingInfo entry and the rule is skipped) and optional paths
 *    (absent -> confidence x0.85, a caveat and a missingInfo entry)
 *  - fallback (offline sample) weather -> confidence x0.6 for weather-based rules
 *  - sample / mock disease model upstream -> confidence <= 0.5 for rules that use the scan
 *  - score = severity(3/2/1) * urgency(1.0/0.7/0.4) * confidence; priority high >= 2, medium >= 1, else low
 *  - conflicts: the higher score is kept, the loser goes into the winner's alternativesConsidered
 *  - overallConfidence = mean(confidence of top 3) * completeness
 * Every recommendation carries plain-language reasoning[] ("because ..."), evidence[] with sources, actions[],
 * caveats[] and alternativesConsidered[]. Items are {code, text, params}; text is the English fallback, the UI
 * translates 'dec.r.<code>', 'dec.a.<code>', 'dec.c.<code>', 'dec.alt.<code>' when present.
 * Disease wording is always "possible ... confirm with an expert/KVK", never a diagnosis.
 */
(function (root) {
  'use strict';
  root.AgroNex = root.AgroNex || {};
  var A = root.AgroNex;
  A.engine = A.engine || {};

  var OPT_FACTOR = 0.85, FALLBACK_WX_FACTOR = 0.6, SAMPLE_MODEL_CAP = 0.5, MAX_CONF = 0.99;
  var SOIL_TEST_MAX_AGE_DAYS = 730, DISEASE_MAX_AGE_DAYS = 14;
  var LEGUMES = ['chickpea', 'kidneybeans', 'pigeonpeas', 'mothbeans', 'mungbean', 'blackgram', 'lentil', 'soybean'];

  /* ---------- helpers ---------- */
  function parseDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN;
  }
  function diffDays(a, b) { return Math.round((parseDate(a) - parseDate(b)) / 86400000); }
  function addDays(s, n) { return new Date(parseDate(s) + n * 86400000).toISOString().slice(0, 10); }
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function r1(x) { return Math.round(x * 10) / 10; }
  function r3(x) { return Math.round(x * 1000) / 1000; }
  function effRain(p) { p = +p || 0; return p < 5 ? 0 : 0.8 * p; }
  function getPath(o, path) {
    var cur = o, parts = path.split('.');
    for (var i = 0; i < parts.length; i++) {
      if (cur === null || cur === undefined) return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  }
  function present(v) { return v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length) && !(typeof v === 'number' && isNaN(v)); }

  // item constructors (the regexes in the smoke test scan for these names)
  function rr(code, text, params) { return { code: code, text: text, params: params || {} }; }
  function aa(code, text, params, link) { var o = { code: code, text: text, params: params || {} }; if (link) o.link = link; return o; }
  function cc(code, text, params) { return { code: code, text: text, params: params || {} }; }
  function ev(label, value, source, extra) { var o = { label: label, value: String(value), source: source }; if (extra) for (var k in extra) o[k] = extra[k]; return o; }

  function cropName(c) { return (c.cropDef && c.cropDef.name && c.cropDef.name.en) || (c.planting && c.planting.cropKey) || 'crop'; }
  function diseaseName(label) {
    var d = A.data && A.data.diseases && A.data.diseases[label];
    if (d && d.name && d.name.en) return d.name.en;
    return String(label || 'unknown').replace(/___/g, ' - ').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function pct(p) { return Math.min(99, Math.round(p * 100)); }

  /* ---------- missing-information catalogue (text is the English fallback; UI uses dec.m.<code>.*) ---------- */
  var MISSING = {
    weather: { field: 'Weather forecast', why: 'Rain, heat and wind drive most timing decisions.', how: 'Set the farm latitude and longitude, then open the Weather page once while online.', link: '#/weather' },
    irrigation: { field: 'Irrigation estimate', why: 'The irrigation advice needs the water-balance estimate, which needs crop, soil and sowing date.', how: 'Complete the crop planting (crop, sowing date) and farm soil type.', link: '#/irrigation' },
    calendar: { field: 'Crop calendar', why: 'Task timing and growth stage come from the crop calendar.', how: 'Add a crop planting with its sowing date.', link: '#/calendar' },
    soilTest: { field: 'Soil test', why: 'Without a soil test, nutrient and crop-choice advice stays generic.', how: 'Get the soil tested at a lab or KVK and enter N, P, K and pH on the farm page.', link: '#/farms' },
    soilTestStale: { field: 'Soil test (older than 2 years)', why: 'Nutrient levels change over time, so an old test may no longer match the field.', how: 'Repeat the soil test and update the values on the farm page.', link: '#/farms' },
    soilMoisture: { field: 'Soil moisture reading', why: 'A real moisture reading is more accurate than the water-balance estimate alone.', how: 'Enter today\'s soil moisture (%) on the crop planting.', link: '#/farms' },
    humidity: { field: 'Current humidity', why: 'High humidity favours fungal disease; without it the risk estimate is rougher.', how: 'Refresh the Weather page while online.', link: '#/weather' }
  };
  var PATH_CODE = {
    'weather.daily': 'weather', 'irrigation.today': 'irrigation', 'calendar.tasks': 'calendar', 'calendar.stages': 'calendar',
    'calendar': 'calendar', 'soilTest': 'soilTest', 'planting.soilMoisturePct': 'soilMoisture', 'weather.current.humidity': 'humidity'
  };

  /* ---------- context preparation ---------- */
  function prepare(ctx) {
    var c = {};
    for (var k in ctx) c[k] = ctx[k];
    c.today = ctx.today || todayStr();
    c.soilTest = ctx.soilTest !== undefined ? ctx.soilTest : (ctx.farm && ctx.farm.soilTest);
    c.days = (c.weather && c.weather.daily) || [];
    c.fallbackWx = !!((c.weather && c.weather.source === 'fallback') || (c.irrigation && c.irrigation.weatherSource === 'fallback'));
    c.tasks = (c.calendar && c.calendar.tasks) || [];

    // disease: only scans from the last 14 days count
    var d = ctx.latestDisease || null;
    if (d && d.createdAt) {
      var age = diffDays(String(d.createdAt).slice(0, 10), c.today);
      if (!isNaN(age) && -age > DISEASE_MAX_AGE_DAYS) d = null;
      else if (!isNaN(age)) c.diseaseAgeDays = Math.max(0, -age);
    }
    if (d && !(d.topK && d.topK.length)) d = null;
    c.disease = d;
    c.diseaseMock = !!(d && d.model && d.model.isMock);
    c.disTop = d ? d.topK[0] : null;
    c.disProb = d ? +d.topK[0].probability || 0 : 0;
    c.diseaseActionable = !!(c.disTop && !c.disTop.isHealthy && c.disProb >= 0.4);

    // growth stage today from the calendar
    c.stage = null;
    if (c.calendar && c.calendar.stages) {
      c.calendar.stages.forEach(function (s) { if (c.today >= s.start && c.today <= s.end) c.stage = s.key; });
      if (!c.stage && c.calendar.stages.length && c.today > c.calendar.stages[c.calendar.stages.length - 1].end) c.stage = 'done';
    }
    if (!c.stage && c.irrigation && c.irrigation.today) c.stage = c.irrigation.today.stage || null;

    // irrigation need vs forecast rain over the next 2 days
    c.irr = null;
    var it = c.irrigation && c.irrigation.today;
    if (it && typeof it.depletionMm === 'number' && typeof it.rawMm === 'number') {
      var dep = it.depletionMm, raw = it.rawMm;
      var due = it.decision === 'irrigate' || it.decision === 'delay_for_rain' || dep >= raw;
      var day0 = c.days[0] ? effRain(c.days[0].rainMm) : 0;
      var need = Math.max(0, dep - day0), exp = 0;
      for (var i = 1; i <= 2; i++) {
        if (c.days[i]) exp += effRain(c.days[i].rainMm) * ((c.days[i].rainProbPct == null ? 100 : c.days[i].rainProbPct) / 100);
      }
      var cov = need > 0 ? exp / need : 1;
      if (it.decision === 'delay_for_rain') cov = Math.max(cov, 1);
      c.irr = { due: due, depletion: dep, raw: raw, stressed: dep >= raw, need: need, expRain: exp, coverage: cov, it: it };
    }
    return c;
  }

  function tasksOf(c, types, statuses) {
    return c.tasks.filter(function (t) { return types.indexOf(t.type) >= 0 && statuses.indexOf(t.status) >= 0; });
  }
  function taskTitle(t) { return (t.title && t.title.en) || t.titleKey || t.id; }
  function dayWord(c, date) {
    var n = diffDays(date, c.today);
    return n <= 0 ? 'today' : n === 1 ? 'tomorrow' : 'on ' + date;
  }
  var WX_SRC = function (c) { return 'Weather forecast (' + ((c.weather && c.weather.source) || 'unknown') + ')'; };

  /* ---------- rules ---------- */
  var RULES = [];

  RULES.push({
    id: 'R_IRRIGATE', category: 'irrigation', severity: 3, usesWeather: true,
    requires: ['irrigation.today'], optional: ['planting.soilMoisturePct'],
    run: function (c) {
      var x = c.irr; if (!x || !x.due) return null;
      var it = x.it, reasoning = [], actions = [], caveats = [];
      reasoning.push(x.stressed
        ? rr('deficit_at_limit', 'The estimated soil water deficit (' + r1(x.depletion) + ' mm) has reached the readily available water limit (' + r1(x.raw) + ' mm), the point where the crop starts to feel water stress.', { depletionMm: r1(x.depletion), rawMm: r1(x.raw) })
        : rr('deficit_near_limit', 'The estimated soil water deficit (' + r1(x.depletion) + ' mm) is projected to reach the readily available water limit (' + r1(x.raw) + ' mm) by the end of today.', { depletionMm: r1(x.depletion), rawMm: r1(x.raw) }));
      reasoning.push(rr('etc_use', 'The crop is using about ' + r1(it.etcMmDay) + ' mm of water per day (ETc) at its current growth stage.', { etcMmDay: r1(it.etcMmDay) }));
      reasoning.push(x.coverage < 0.6
        ? rr('rain_not_enough', 'Forecast rain over the next 2 days (about ' + r1(x.expRain) + ' mm effective, weighted by chance of rain) will not cover the deficit.', { rainMm: r1(x.expRain) })
        : rr('rain_may_cover', 'Forecast rain over the next 2 days could cover part of the deficit (about ' + r1(x.expRain) + ' mm effective), but it is uncertain.', { rainMm: r1(x.expRain) }));
      // water to pump (includes losses of the irrigation method) when known, otherwise the net need
      var depth = it.grossDepthMm > 0 ? it.grossDepthMm : it.depthMm > 0 ? it.depthMm : r1(x.need);
      var litres = it.grossLitres > 0 ? it.grossLitres : it.litres > 0 ? it.litres : null;
      actions.push(aa('irrigate_depth', 'Consider applying about ' + r1(depth) + ' mm of water' + (litres ? ' (about ' + litres + ' litres for this planting)' : '') + ', preferably in the morning or evening.', { depthMm: r1(depth), litres: litres || 0 }, '#/irrigation'));
      actions.push(aa('check_soil', 'Check the soil by hand (about 10 cm down) before irrigating; skip if it is still clearly moist.', {}));
      caveats.push(cc('simulated_estimate', 'This is a simulated water-balance estimate, not a measurement or a guaranteed saving.', {}));
      if (it.grossDepthMm > 0) caveats.push(cc('includes_losses', 'The amount includes typical losses of your irrigation method: about ' + Math.round(it.efficiency * 100) + '% of the pumped water reaches the roots.', { pct: Math.round(it.efficiency * 100) }));
      return {
        urgency: x.stressed ? (x.coverage >= 1 ? 0.7 : 1.0) : (x.coverage >= 0.6 ? 0.4 : 0.7), conf: 0.85,
        titleKey: 'dec.title.irrigate', params: { depthMm: r1(depth) },
        reasoning: reasoning, actions: actions, caveats: caveats,
        evidence: [
          ev('Soil water deficit', r1(x.depletion) + ' mm', 'Irrigation water-balance estimate', { labelKey: 'irrigation.depletion' }),
          ev('Readily available water (RAW)', r1(x.raw) + ' mm', 'Irrigation water-balance estimate', { labelKey: 'irrigation.raw' }),
          ev('Crop water use (ETc)', r1(it.etcMmDay) + ' mm/day', 'Irrigation water-balance estimate', { labelKey: 'irrigation.etc' }),
          ev('Expected effective rain, next 2 days', r1(x.expRain) + ' mm', WX_SRC(c))
        ]
      };
    }
  });

  RULES.push({
    id: 'R_DELAY_RAIN', category: 'irrigation', severity: 3, usesWeather: true,
    requires: ['irrigation.today', 'weather.daily'], optional: ['planting.soilMoisturePct'],
    run: function (c) {
      var x = c.irr; if (!x || !x.due || x.coverage < 0.6) return null;
      var covPct = Math.round(Math.min(1, x.coverage) * 100), recheck = addDays(c.today, 2);
      var reasoning = [
        rr('rain_covers', 'Forecast rain over the next 2 days is about ' + r1(x.expRain) + ' mm effective (weighted by chance of rain), which could cover about ' + covPct + '% of the current deficit (' + r1(x.need) + ' mm).', { rainMm: r1(x.expRain), coveragePct: covPct, deficitMm: r1(x.need) }),
        rr('delay_saves_water', 'Waiting avoids watering that the rain may replace, which saves water and reduces waterlogging and nutrient loss.', {})
      ];
      var caveats = [cc('forecast_uncertain', 'Rain forecasts can change. If the rain does not arrive, irrigate.', {})];
      if (x.stressed) caveats.push(cc('already_stressed', 'The crop is already at its water-stress limit, so do not wait more than about a day without checking the soil.', {}));
      return {
        urgency: x.coverage >= 1 ? 1.0 : 0.7, conf: 0.75,
        titleKey: 'dec.title.delay_rain', params: { rainMm: r1(x.expRain) },
        reasoning: reasoning,
        actions: [
          aa('wait_recheck', 'Consider waiting and check the soil again on ' + recheck + '.', { date: recheck }, '#/irrigation'),
          aa('irrigate_if_no_rain', 'If the forecast rain has not fallen by then, irrigate.', {})
        ],
        caveats: caveats,
        evidence: [
          ev('Expected effective rain, next 2 days', r1(x.expRain) + ' mm', WX_SRC(c)),
          ev('Current deficit', r1(x.need) + ' mm', 'Irrigation water-balance estimate', { labelKey: 'irrigation.depletion' }),
          ev('Share of deficit covered by rain', covPct + '%', 'Computed from forecast')
        ]
      };
    }
  });

  RULES.push({
    id: 'R_HEAT_STRESS', category: 'weather', severity: 2, usesWeather: true,
    requires: ['weather.daily', 'calendar.stages'], optional: [],
    run: function (c) {
      if (c.stage !== 'mid') return null;
      var hot = -1;
      for (var i = 0; i < 3 && i < c.days.length; i++) if (c.days[i].tmax >= 38) { hot = i; break; }
      if (hot < 0) return null;
      var d = c.days[hot], when = dayWord(c, d.date);
      return {
        urgency: hot <= 1 ? 1.0 : 0.7, conf: 0.8,
        titleKey: 'dec.title.heat_stress', params: { tmax: d.tmax },
        reasoning: [
          rr('tmax_forecast', 'A maximum temperature of ' + d.tmax + ' °C is forecast ' + when + ' (38 °C or more within the next 3 days).', { tmax: d.tmax, when: when }),
          rr('stage_flowering', 'The crop is in its mid-season stage (flowering and fruit or grain set), which is the most heat-sensitive period.', {})
        ],
        actions: [
          aa('keep_moist', 'Keep the soil evenly moist with light irrigation in the early morning or evening.', {}, '#/irrigation'),
          aa('avoid_midday', 'Avoid spraying and field work in the midday heat.', {}),
          aa('watch_flowers', 'Watch for flower or fruit drop and wilting, and note it for your local agriculture officer.', {})
        ],
        caveats: [cc('stage_inferred', 'The flowering stage is inferred from the sowing date; check the actual crop stage in the field.', {})],
        evidence: [
          ev('Forecast maximum temperature', d.tmax + ' °C on ' + d.date, WX_SRC(c)),
          ev('Growth stage today', 'mid-season', 'Crop calendar', { labelKey: 'irrigation.stage' })
        ]
      };
    }
  });

  RULES.push({
    id: 'R_DISEASE_CONF', category: 'disease', severity: 3, usesWeather: false, usesDisease: true,
    requires: [], optional: [],
    run: function (c) {
      if (!c.disTop) return null;
      var p = c.disProb, top = c.disTop, name = diseaseName(top.classLabel), crop = cropName(c);
      var state, sev, urg;
      if (top.isHealthy && p >= 0.4) return null;
      if (!top.isHealthy && p >= 0.70) { state = 'inspect'; sev = 3; urg = (c.diseaseAgeDays || 0) <= 3 ? 1.0 : 0.7; }
      else if (!top.isHealthy && p >= 0.40) { state = 'uncertain'; sev = 2; urg = 0.7; }
      else { state = 'inconclusive'; sev = 1; urg = 0.4; }
      var second = c.disease.topK[1];
      var reasoning = [
        rr('scan_top_match', 'The latest leaf scan ranked "' + name + '" as the closest match at about ' + pct(p) + '% (a possible match, not a diagnosis).', { classLabel: top.classLabel, pct: pct(p) })
      ];
      if (state === 'inspect') reasoning.push(rr('scan_inspect', 'The match is strong enough that it is worth inspecting the field now and confirming with an expert before any treatment.', {}));
      if (state === 'uncertain') reasoning.push(rr('scan_uncertain', 'The score is in the uncertain range (40-70%), so this could easily be another problem. Treat it as a hint to look closer, not an answer.', {}));
      if (state === 'inconclusive') reasoning.push(rr('scan_inconclusive', 'The score is low (under 40%) or the leaf looks healthy, so the scan is inconclusive.', {}));
      if (second && second.probability >= 0.15) reasoning.push(rr('scan_runner_up', 'The second closest match, "' + diseaseName(second.classLabel) + '", scored ' + pct(second.probability) + '%, so the result may be confused with it.', { classLabel: second.classLabel, pct: pct(second.probability) }));
      var actions = [
        aa('inspect_field', 'Walk the field and check several plants (both sides of leaves, nearby plants) for the same symptoms.', {}),
        aa('confirm_expert', 'Show the plant or a clear photo to your local agriculture officer or KVK before spraying anything.', {})
      ];
      if (state !== 'inspect') actions.push(aa('rescan', 'Take another clear photo of a single leaf in good daylight and scan again.', {}, '#/disease'));
      var caveats = [cc('not_diagnosis', 'This is a possible match from a leaf photo, not a diagnosis. Confirm with an expert or KVK.', {})];
      var plantCrop = c.planting && c.planting.cropKey, conf = Math.min(p, 0.95);
      if (plantCrop && top.cropKey && top.cropKey !== plantCrop && !top.isHealthy) {
        conf *= OPT_FACTOR;
        caveats.push(cc('scan_crop_mismatch', 'The scanned leaf looks like a different crop than the one planted here, so check which plant was photographed.', {}));
      }
      return {
        urgency: urg, severityOverride: sev, conf: conf, state: state, usesDisease: true,
        titleKey: 'dec.title.disease_' + state, params: { classLabel: top.classLabel, pct: pct(p), cropKey: c.planting && c.planting.cropKey },
        reasoning: reasoning, actions: actions, caveats: caveats,
        evidence: [
          ev('Closest match', name + ' (' + pct(p) + '%)', 'Leaf scan ' + String(c.disease.createdAt).slice(0, 10) + (c.diseaseMock ? ' (sample model)' : ''), { labelKey: 'dec.ev.closestMatch' }),
          ev('Model certainty', (c.disease.uncertainty && c.disease.uncertainty.level) || 'n/a', 'Leaf scan', { labelKey: 'disease.uncertainty' }),
          ev('Scan age', (c.diseaseAgeDays || 0) + ' days', 'Leaf scan')
        ]
      };
    }
  });

  RULES.push({
    id: 'R_FUNGAL_RISK', category: 'disease', severity: 2, usesWeather: true,
    requires: ['weather.daily'], optional: ['weather.current.humidity'],
    run: function (c) {
      var wet = 0, i;
      for (i = 0; i < 3 && i < c.days.length; i++) if (c.days[i].rainMm >= 2 || (c.days[i].rainProbPct || 0) >= 60) wet++;
      var hum = c.weather.current && c.weather.current.humidity;
      var humHigh = typeof hum === 'number' && hum >= 80;
      var d0 = c.days[0], avgT = (d0.tmax + d0.tmin) / 2;
      if (!((humHigh || wet >= 2) && avgT >= 18 && avgT <= 30)) return null;
      var reasoning = [];
      if (humHigh) reasoning.push(rr('humidity_high', 'Air humidity is high (' + hum + '%), which keeps leaves wet and favours fungal disease.', { humidity: hum }));
      if (wet >= 2) reasoning.push(rr('wet_days', 'Rain or a high chance of rain is forecast on ' + wet + ' of the next 3 days.', { days: wet }));
      reasoning.push(rr('warm_range', 'Average temperature (about ' + r1(avgT) + ' °C) is in the range where many leaf fungi spread quickly.', { avgTemp: r1(avgT) }));
      var withScan = c.diseaseActionable;
      if (withScan) reasoning.push(rr('recent_scan_flag', 'A recent leaf scan also pointed to a possible disease, which raises the concern.', {}));
      return {
        urgency: (humHigh && wet >= 2) || withScan ? 1.0 : 0.7, conf: 0.65, usesDisease: withScan,
        titleKey: 'dec.title.fungal_risk', params: { cropKey: c.planting && c.planting.cropKey },
        reasoning: reasoning,
        actions: [
          aa('scout_lower_leaves', 'Scout lower and inner leaves in the next 2 days for spots, rings or fuzzy growth.', {}),
          aa('avoid_evening_water', 'Avoid overhead or late-evening irrigation so leaves dry quickly.', {}),
          aa('improve_airflow', 'Improve airflow where you can (pruning, spacing, removing weeds).', {}),
          aa('confirm_before_spray', 'Do not spray on weather alone; confirm a real problem with your local agriculture officer or KVK first.', {})
        ],
        caveats: [cc('risk_not_infection', 'This shows conditions that favour disease, not that the crop is infected.', {})],
        evidence: [
          ev('Rainy days in next 3 days', wet, WX_SRC(c)),
          ev('Current humidity', typeof hum === 'number' ? hum + '%' : 'n/a', WX_SRC(c), { labelKey: 'weather.humidity' }),
          ev('Average temperature today', r1(avgT) + ' °C', WX_SRC(c))
        ]
      };
    }
  });

  RULES.push({
    id: 'R_NO_SPRAY', category: 'weather', severity: 2, usesWeather: true,
    requires: ['weather.daily'], optional: ['calendar'],
    run: function (c) {
      var d0 = c.days[0];
      var wind = Math.max(d0.windMaxKmh || 0, (c.weather.current && c.weather.current.windKmh) || 0);
      var rainy = (d0.rainMm || 0) >= 2, windy = wind >= 15;
      if (!rainy && !windy) return null;
      var sprayTasks = tasksOf(c, ['spray'], ['due', 'overdue']);
      var relevant = sprayTasks.length > 0 || c.diseaseActionable;
      if (!relevant) return null;
      var reasoning = [];
      if (rainy) reasoning.push(rr('rain_washoff', 'About ' + r1(d0.rainMm) + ' mm of rain is forecast within the day (2 mm or more), which can wash a spray off the leaves.', { rainMm: r1(d0.rainMm) }));
      if (windy) reasoning.push(rr('wind_drift', 'Wind of about ' + Math.round(wind) + ' km/h (15 km/h or more) makes spray drift away from the crop and onto neighbours.', { windKmh: Math.round(wind) }));
      if (sprayTasks.length) reasoning.push(rr('spray_task_due', 'A crop-protection task is due on the calendar, so the spray timing matters now.', {}));
      else reasoning.push(rr('scan_suggests_problem', 'A recent leaf scan pointed to a possible problem, so a spray may be on your mind.', {}));
      return {
        urgency: sprayTasks.length ? 1.0 : 0.7, conf: 0.85, usesDisease: !sprayTasks.length && c.diseaseActionable,
        titleKey: 'dec.title.no_spray', params: { rainMm: r1(d0.rainMm || 0), windKmh: Math.round(wind) },
        reasoning: reasoning,
        actions: [
          aa('postpone_spray', 'If a spray is really needed, postpone it to a calm, dry spell, ideally early morning.', {}),
          aa('confirm_need', 'Confirm the need with your local agriculture officer or KVK, and follow the product label.', {})
        ],
        caveats: [cc('timing_only', 'This is timing guidance only; it does not recommend any product.', {})],
        evidence: [
          ev('Rain forecast today', r1(d0.rainMm || 0) + ' mm', WX_SRC(c), { labelKey: 'weather.rain' }),
          ev('Wind', Math.round(wind) + ' km/h', WX_SRC(c), { labelKey: 'weather.wind' })
        ]
      };
    }
  });

  RULES.push({
    id: 'R_FERT_TIMING', category: 'fertilizer', severity: 2, usesWeather: true,
    requires: ['weather.daily', 'calendar.tasks'], optional: [],
    run: function (c) {
      var rain = 0, i;
      for (i = 0; i < 3 && i < c.days.length; i++) rain += c.days[i].rainMm || 0;
      var heavy = rain >= 20;
      if (!heavy) return null;
      var due = tasksOf(c, ['fertilizer'], ['due', 'overdue']);
      var soon = tasksOf(c, ['fertilizer'], ['upcoming']).filter(function (t) { return diffDays(t.date, c.today) <= 3; });
      if (!due.length && !soon.length) return null;
      return {
        urgency: due.length ? 1.0 : 0.7, conf: 0.75,
        titleKey: 'dec.title.fert_timing', params: { rainMm: r1(rain) },
        reasoning: [
          rr('heavy_rain_ahead', 'About ' + r1(rain) + ' mm of rain is forecast over the next 3 days (20 mm or more).', { rainMm: r1(rain) }),
          rr('fert_loss', 'Heavy rain can wash nutrients out of the root zone or off the field, wasting fertilizer and money.', {}),
          rr('fert_task_near', 'A fertilizer task is due or coming up within 3 days: ' + taskTitle(due[0] || soon[0]) + '.', { task: taskTitle(due[0] || soon[0]) })
        ],
        actions: [
          aa('postpone_fertilizer', 'Consider postponing top-dressing until the heavy rain has passed and the field can drain.', {}, '#/calendar'),
          aa('ask_amounts', 'Ask your local agriculture officer or KVK for the right amounts; this tool does not give doses.', {})
        ],
        caveats: [cc('forecast_uncertain', 'Rain forecasts can change. If the rain does not arrive, irrigate.', {})],
        evidence: [
          ev('Rain forecast, next 3 days', r1(rain) + ' mm', WX_SRC(c), { labelKey: 'weather.rain' }),
          ev('Fertilizer task', taskTitle(due[0] || soon[0]) + ' (' + (due[0] || soon[0]).date + ')', 'Crop calendar', { valueKey: (due[0] || soon[0]).titleKey })
        ]
      };
    }
  });

  RULES.push({
    id: 'R_TASKS_DUE', category: 'tasks', severity: 1, usesWeather: false,
    requires: ['calendar.tasks'], optional: [],
    run: function (c) {
      var list = c.tasks.filter(function (t) { return t.status === 'due' || t.status === 'overdue'; });
      if (!list.length) return null;
      var overdue = list.filter(function (t) { return t.status === 'overdue'; });
      return {
        severityOverride: overdue.length ? 2 : 1, urgency: overdue.length ? 1.0 : 0.7, conf: 0.95,
        titleKey: 'dec.title.tasks_due', params: { count: list.length, overdue: overdue.length },
        reasoning: [
          rr('tasks_due_count', list.length + ' calendar task(s) are due or overdue for this crop.', { count: list.length }),
          overdue.length ? rr('tasks_overdue', overdue.length + ' of them are already past their date.', { count: overdue.length })
            : rr('tasks_on_time', 'None are overdue yet, so there is still time to do them on schedule.', {})
        ],
        actions: [aa('open_calendar', 'Open the crop calendar, do the tasks and mark them done.', {}, '#/calendar')],
        caveats: [cc('template_schedule', 'Tasks come from a typical sample schedule; adjust to local practice and the actual crop condition.', {})],
        evidence: list.slice(0, 5).map(function (t) {
          return ev(t.status === 'overdue' ? 'Overdue task' : 'Due task', taskTitle(t) + ' (' + t.date + ')', 'Crop calendar', { valueKey: t.titleKey, labelKey: 'calendar.status.' + t.status });
        })
      };
    }
  });

  RULES.push({
    id: 'R_SOIL_TEST', category: 'soil', severity: 1, usesWeather: false,
    requires: [], optional: [],
    run: function (c, st) {
      var s = c.soilTest;
      var missing = !s || !(s.N != null || s.P != null || s.K != null || s.ph != null);
      var age = !missing && s.testedOn ? diffDays(c.today, s.testedOn) : NaN;
      var stale = !missing && !isNaN(age) && age > SOIL_TEST_MAX_AGE_DAYS;
      if (!missing && !stale) return null;
      st.addMissing(missing ? 'soilTest' : 'soilTestStale');
      return {
        urgency: missing ? 0.7 : 0.4, conf: 0.9,
        titleKey: missing ? 'dec.title.soil_test_missing' : 'dec.title.soil_test_old', params: { years: stale ? Math.floor(age / 365) : 0 },
        reasoning: [missing
          ? rr('no_soil_test', 'No soil test is recorded for this farm, so nutrient and crop-choice advice stays generic.', {})
          : rr('old_soil_test', 'The soil test is about ' + Math.floor(age / 365) + ' years old (over 2 years), so nutrient levels may have changed.', { years: Math.floor(age / 365) }),
          rr('soil_test_basis', 'A soil test tells you N, P, K and pH so you can avoid giving too much or too little fertilizer.', {})],
        actions: [
          aa('collect_sample', 'Collect a soil sample and have it tested at a soil-testing lab or your local KVK.', {}),
          aa('enter_results', 'Enter the results (N, P, K, pH) on the farm page.', {}, '#/farms')
        ],
        caveats: [],
        evidence: [ev('Soil test on record', missing ? 'none' : ('tested on ' + (s.testedOn || 'unknown date')), 'Farm record', { labelKey: 'farms.soilTest' })]
      };
    }
  });

  RULES.push({
    id: 'R_NEXT_CROP', category: 'planning', severity: 1, usesWeather: false,
    requires: [], optional: ['soilTest'],
    run: function (c) {
      var p = c.planting; if (!p) return null;
      var harvested = p.status === 'harvested';
      var harvestSoon = c.tasks.some(function (t) { return t.type === 'harvest' && t.status !== 'done' && diffDays(t.date, c.today) <= 14; }) || c.stage === 'done';
      if (!harvested && !harvestSoon) return null;
      var legume = LEGUMES.indexOf(p.cropKey) >= 0, crop = cropName(c);
      return {
        urgency: harvested ? 0.7 : 0.4, conf: 0.6,
        titleKey: legume ? 'dec.title.next_crop_after_legume' : 'dec.title.next_crop', params: { cropKey: p.cropKey },
        reasoning: [
          harvested ? rr('crop_harvested', crop + ' is marked as harvested, so the plot is free for the next crop.', { cropKey: p.cropKey })
            : rr('harvest_near', 'The harvest window for ' + crop + ' is within about 2 weeks.', { cropKey: p.cropKey }),
          legume ? rr('rotate_after_legume', 'Following a legume with a cereal or vegetable crop makes use of the nitrogen the legume left in the soil.', {})
            : rr('rotate_to_legume', 'Following ' + crop + ' with a legume (for example soybean, chickpea or green gram) helps break pest and disease cycles and improves the soil.', {})
        ],
        actions: [
          aa('open_croprec', 'Use the Crop Recommendation tool with your soil values to compare options for next season.', {}, '#/croprec'),
          aa('consider_market', 'Also consider water availability, market price and local advice before deciding.', {})
        ],
        caveats: [cc('sample_ranges', 'The crop recommendation tool uses typical ranges and is a stand-in, not a trained model.', {})],
        evidence: [ev('Crop status', p.status || 'growing', 'Farm record', { labelKey: 'common.status' }), ev('Crop', crop, 'Farm record')]
      };
    }
  });

  var CONFLICTS = [['R_IRRIGATE', 'R_DELAY_RAIN']];
  var ALT_REASON = {
    R_DELAY_RAIN: function (s) { return { code: 'alt_delay_rejected', text: 'Waiting for the forecast rain was considered, but it was ranked lower (score ' + s + '): the rain may not cover the deficit and the crop is already at its stress limit.', params: { score: s } }; },
    R_IRRIGATE: function (s) { return { code: 'alt_irrigate_rejected', text: 'Irrigating now was considered, but it was ranked lower (score ' + s + '): the forecast rain should cover most of the deficit, so watering could be wasted.', params: { score: s } }; }
  };

  /* ---------- main entry ---------- */
  function evaluate(ctx) {
    ctx = ctx || {};
    var c = prepare(ctx);
    var missingInfo = [], seenMissing = {}, recs = [];

    function addMissing(code) {
      if (seenMissing[code]) return;
      seenMissing[code] = 1;
      var m = MISSING[code];
      var e = { code: code, field: m.field, whyItMatters: m.why, howToProvide: m.how, link: m.link };
      if (c.farm && c.farm.id && (code === 'soilTest' || code === 'soilTestStale' || code === 'soilMoisture')) e.link = '#/farms/' + encodeURIComponent(c.farm.id);
      missingInfo.push(e);
    }
    var st = { addMissing: addMissing };

    RULES.forEach(function (rule) {
      var blocked = false;
      rule.requires.forEach(function (path) {
        if (!present(getPath(c, path))) { blocked = true; addMissing(PATH_CODE[path] || 'weather'); }
      });
      if (blocked) return;
      var res = rule.run(c, st);
      if (!res) return;

      var conf = res.conf, caveats = (res.caveats || []).slice();
      (rule.optional || []).forEach(function (path) {
        if (!present(getPath(c, path))) {
          var code = PATH_CODE[path];
          conf *= OPT_FACTOR;
          addMissing(code);
          caveats.push(cc('optional_missing', 'Not available: ' + MISSING[code].field.toLowerCase() + '. The advice is less precise without it.', { code: code }));
        }
      });
      if (rule.usesWeather && c.fallbackWx) {
        conf *= FALLBACK_WX_FACTOR;
        caveats.push(cc('fallback_weather', 'The weather used is an offline sample, not a real forecast, so confidence is reduced.', {}));
      }
      if (res.usesDisease && c.diseaseMock) {
        conf = Math.min(conf, SAMPLE_MODEL_CAP);
        caveats.push(cc('sample_model', 'The leaf scan came from a sample model, so its results are not real predictions. Confidence is capped at 50%.', {}));
      }
      conf = r3(Math.max(0, Math.min(MAX_CONF, conf)));
      var severity = res.severityOverride || rule.severity;
      var score = r3(severity * res.urgency * conf);
      var rec = {
        id: rule.id.toLowerCase() + (c.planting && c.planting.id ? ':' + c.planting.id : ''),
        ruleId: rule.id, category: rule.category,
        priority: score >= 2 ? 'high' : score >= 1 ? 'medium' : 'low',
        score: score, confidence: conf,
        titleKey: res.titleKey, params: res.params || {},
        reasoning: res.reasoning, evidence: res.evidence, actions: res.actions,
        alternativesConsidered: [], caveats: caveats
      };
      if (res.state) rec.state = res.state;
      recs.push(rec);
    });

    // conflicts: keep the higher score, record the loser as an alternative on the winner
    CONFLICTS.forEach(function (pair) {
      var a = recs.filter(function (r) { return r.ruleId === pair[0]; })[0];
      var b = recs.filter(function (r) { return r.ruleId === pair[1]; })[0];
      if (!a || !b) return;
      var win = b.score > a.score ? b : a, lose = win === a ? b : a;
      var why = ALT_REASON[lose.ruleId](lose.score);
      win.alternativesConsidered.push({ ruleId: lose.ruleId, titleKey: lose.titleKey, params: lose.params, score: lose.score, confidence: lose.confidence, whyNotChosen: why });
      recs.splice(recs.indexOf(lose), 1);
    });

    recs.sort(function (x, y) { return y.score - x.score || (x.ruleId < y.ruleId ? -1 : 1); });

    // completeness over the five key inputs
    var inputsPresent = [
      present(c.days), c.irr !== null, present(c.tasks), !!(c.soilTest && (c.soilTest.N != null || c.soilTest.ph != null)),
      !!(c.planting && typeof c.planting.soilMoisturePct === 'number')
    ].filter(Boolean).length;
    var completeness = Math.max(0.2, inputsPresent / 5);
    var top = recs.slice(0, 3), mean = top.length ? top.reduce(function (s, r) { return s + r.confidence; }, 0) / top.length : 0;

    // data sources
    var sources = [];
    if (c.weather) sources.push({ name: 'Weather forecast', source: c.weather.source || 'unknown', fetchedAt: c.weather.fetchedAt || null });
    if (c.irrigation) sources.push({ name: 'Irrigation estimate', source: 'FAO-56 water balance (simulated estimate)', fetchedAt: null });
    if (c.calendar) sources.push({ name: 'Crop calendar', source: 'sample task template', fetchedAt: null });
    if (c.disease) sources.push({ name: 'Latest leaf scan', source: ((c.disease.model && c.disease.model.name) || 'model') + (c.diseaseMock ? ' (sample model)' : ''), fetchedAt: c.disease.createdAt || null });
    if (c.soilTest) sources.push({ name: 'Soil test', source: 'farm record', fetchedAt: c.soilTest.testedOn || null });
    if (c.farm) sources.push({ name: 'Farm and crop record', source: 'farm record', fetchedAt: null });

    return {
      generatedAt: new Date().toISOString(),
      overallConfidence: r3(Math.min(MAX_CONF, mean * completeness)),
      completeness: r3(completeness),
      recommendations: recs,
      missingInfo: missingInfo,
      dataSources: sources,
      flags: { fallbackWeather: c.fallbackWx, sampleDiseaseModel: c.diseaseMock, isSample: c.fallbackWx || c.diseaseMock }
    };
  }

  var api = { evaluate: evaluate, RULE_IDS: RULES.map(function (r) { return r.id; }), CONFLICTS: CONFLICTS };
  A.engine.decision = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
