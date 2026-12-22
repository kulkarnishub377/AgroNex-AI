/* AgroNex AI v5 - simulated smart-irrigation device engine (pump, valves, soil sensors, tank).
   Everything here is a SIMULATION that lives in the browser (localStorage 'db.devices'). No real hardware is controlled.
   Simulated clock: 1 real second = SIM_RATE (1) simulated minute, so a 30 minute run finishes in about 30 seconds.
   State per farm: { farmId, auto, settings, zones[], devices[], schedules[], run, stats, log[], lastTs }. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util;

  var KEY = 'db.devices';
  var SIM_RATE = 1;             // simulated minutes per real second
  var GAIN = 0.8;               // % soil moisture gained per simulated minute per open zone
  var LOSS = 0.045;             // % soil moisture lost per simulated minute (evaporation, uptake)
  var FLOW_LPM = 40;            // litres per minute per open zone
  var TANK_DRAIN = 0.12;        // % tank per simulated minute per open zone
  var TANK_MIN = 10;            // pump is locked below this level
  var MAX_LOG = 40;
  var loopId = null, lastLoop = 0, rain = {};

  function now() { return Date.now(); }
  function today() { return U.isoDate(new Date()); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function load() { return AN.store.get(KEY, {}) || {}; }
  function persist(all) { AN.store.set(KEY, all); }

  function seedFor(farmId) {
    var h = 0, i;
    for (i = 0; i < farmId.length; i++) h = (h * 31 + farmId.charCodeAt(i)) % 97;
    var za = U.uid('z'), zb = U.uid('z');
    return {
      farmId: farmId, auto: false,
      settings: { startBelow: 30, stopAt: 60, maxMin: 45, skipRain: true, windowOn: true, from: '05:00', to: '20:00' },
      zones: [{ id: za, name: 'Zone A', m: 24 + (h % 8) }, { id: zb, name: 'Zone B', m: 40 + (h % 12) }],
      devices: [
        { id: U.uid('d'), type: 'pump', name: 'Main pump', on: false, online: true, kw: 0.75 },
        { id: U.uid('d'), type: 'valve', name: 'Valve A', zoneId: za, open: false, online: true },
        { id: U.uid('d'), type: 'valve', name: 'Valve B', zoneId: zb, open: false, online: true },
        { id: U.uid('d'), type: 'sensor', name: 'Moisture A', zoneId: za, online: true, battery: 86 },
        { id: U.uid('d'), type: 'sensor', name: 'Moisture B', zoneId: zb, online: true, battery: 72 },
        { id: U.uid('d'), type: 'tank', name: 'Water tank', level: 72, online: true }
      ],
      schedules: [{ id: U.uid('s'), time: '06:00', minutes: 20, enabled: false, fired: '' }],
      run: { reason: null, left: 0, total: 0, opened: [], targets: [] },
      stats: { day: today(), minutes: 0, litres: 0, kwh: 0 },
      log: [], lastTs: now()
    };
  }

  function log(st, k, p) {
    st.log.unshift({ t: now(), k: k, p: p || {} });
    if (st.log.length > MAX_LOG) st.log.length = MAX_LOG;
  }
  function dev(st, type) { return st.devices.filter(function (d) { return d.type === type; }); }
  function pump(st) { return dev(st, 'pump')[0] || null; }
  function tank(st) { return dev(st, 'tank')[0] || null; }
  function zoneById(st, id) { return st.zones.filter(function (z) { return z.id === id; })[0] || null; }
  function sensorOf(st, zoneId) { return st.devices.filter(function (d) { return d.type === 'sensor' && d.zoneId === zoneId; })[0] || null; }
  function valvesOf(st, zoneId) { return st.devices.filter(function (d) { return d.type === 'valve' && d.zoneId === zoneId; }); }
  function openValves(st) { return st.devices.filter(function (d) { return d.type === 'valve' && d.open && d.online; }); }
  function minutesNow() { var d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
  function toMin(hhmm) { var p = String(hhmm || '0:0').split(':'); return (parseInt(p[0], 10) || 0) * 60 + (parseInt(p[1], 10) || 0); }
  function inWindow(st) {
    var s = st.settings;
    if (!s.windowOn) return true;
    var n = minutesNow(), a = toMin(s.from), b = toMin(s.to);
    return a <= b ? (n >= a && n <= b) : (n >= a || n <= b);
  }

  /** Why the pump cannot start right now (null = it can). */
  function blocker(st) {
    var p = pump(st), tk = tank(st);
    if (!p) return 'noPump';
    if (!p.online) return 'pumpOffline';
    if (tk && tk.level < TANK_MIN) return 'tankLow';
    return null;
  }

  function startRun(st, reason, minutes, zoneIds) {
    var p = pump(st), why = blocker(st);
    if (why) { log(st, 'dv.log.blocked', { why: why }); return why; }
    var opened = [];
    var vs = zoneIds ? zoneIds.reduce(function (a, z) { return a.concat(valvesOf(st, z)); }, []) : (reason === 'manual' ? openValves(st) : st.devices.filter(function (d) { return d.type === 'valve'; }));
    if (reason === 'manual' && !vs.length) { vs = st.devices.filter(function (d) { return d.type === 'valve'; }); }
    vs.forEach(function (v) { if (v.online && !v.open) { v.open = true; opened.push(v.id); } });
    if (!openValves(st).length) { log(st, 'dv.log.blocked', { why: 'noValve' }); return 'noValve'; }
    p.on = true;
    st.run = { reason: reason, left: minutes, total: minutes, opened: opened, targets: zoneIds || [] };
    log(st, 'dv.log.pumpOn', { reason: reason, min: minutes });
    return null;
  }
  function stopRun(st, why) {
    var p = pump(st);
    if (p) p.on = false;
    (st.run.opened || []).forEach(function (id) {
      var v = st.devices.filter(function (d) { return d.id === id; })[0];
      if (v) v.open = false;
    });
    if (st.run.reason) log(st, 'dv.log.pumpOff', { why: why || 'manual' });
    st.run = { reason: null, left: 0, total: 0, opened: [], targets: [] };
  }

  function stepSim(st, dt) {
    var d0 = today();
    if (st.stats.day !== d0) st.stats = { day: d0, minutes: 0, litres: 0, kwh: 0 };
    var p = pump(st), tk = tank(st);

    // schedules (real clock)
    var nowMin = minutesNow();
    st.schedules.forEach(function (s) {
      if (s.enabled && s.fired !== d0 && toMin(s.time) <= nowMin && nowMin - toMin(s.time) < 5) {
        s.fired = d0;
        if (!p || !p.on) { var e = startRun(st, 'schedule', s.minutes); if (!e) log(st, 'dv.log.scheduleFired', { time: s.time }); }
      }
    });

    if (p && p.on) {
      var open = openValves(st);
      if (!p.online) { stopRun(st, 'offline'); }
      else if (!open.length) { stopRun(st, 'noValve'); }
      else if (tk && tk.level <= 3) { stopRun(st, 'tankLow'); }
      else {
        open.forEach(function (v) { var z = zoneById(st, v.zoneId); if (z) z.m = clamp(z.m + GAIN * dt, 0, 100); });
        var litres = FLOW_LPM * open.length * dt;
        st.stats.litres += litres; st.stats.minutes += dt; st.stats.kwh += (p.kw || 0.75) * dt / 60;
        if (tk) tk.level = clamp(tk.level - TANK_DRAIN * open.length * dt, 0, 100);
        st.run.left -= dt;
        if (st.run.reason === 'auto') {
          var targets = st.run.targets.map(function (id) { return zoneById(st, id); }).filter(Boolean);
          if (targets.length && targets.every(function (z) { return z.m >= st.settings.stopAt; })) { stopRun(st, 'target'); }
        }
        if (st.run.reason && st.run.left <= 0) stopRun(st, 'timer');
      }
    }
    st.zones.forEach(function (z) { z.m = clamp(z.m - LOSS * dt, 4, 100); });
    st.devices.forEach(function (d) { if (d.type === 'sensor' && d.online) d.battery = clamp((d.battery || 80) - 0.0008 * dt, 1, 100); });

    // auto control
    if (st.auto && (!p || !p.on)) autoControl(st);
  }

  function autoStatus(st) {
    if (!st.auto) return 'off';
    var p = pump(st);
    if (p && p.on && st.run.reason === 'auto') return 'watering';
    if (!inWindow(st)) return 'window';
    var live = st.zones.filter(function (z) { var s = sensorOf(st, z.id); return s && s.online; });
    if (!live.length) return 'sensorOffline';
    if (st.settings.skipRain && rain[st.farmId]) return 'rain';
    var why = blocker(st); if (why) return why;
    return 'watching';
  }
  function autoControl(st) {
    if (autoStatus(st) !== 'watching') return;
    var s = st.settings;
    var need = st.zones.filter(function (z) { var sn = sensorOf(st, z.id); return sn && sn.online && z.m < s.startBelow && valvesOf(st, z.id).some(function (v) { return v.online; }); });
    if (!need.length) return;
    var ids = need.map(function (z) { return z.id; });
    var err = startRun(st, 'auto', s.maxMin, ids);
    if (!err) log(st, 'dv.log.autoTrigger', { zones: need.map(function (z) { return z.name; }).join(', '), pct: Math.round(need[0].m) });
  }

  function emit(farmId) { if (AN.events) AN.events.emit('devices:changed', { farmId: farmId }); }

  var D = AN.devices = {
    SIM_RATE: SIM_RATE, TANK_MIN: TANK_MIN, FLOW_LPM: FLOW_LPM,
    get: function (farmId) {
      var all = load();
      if (!all[farmId]) { all[farmId] = seedFor(farmId); persist(all); }
      return all[farmId];
    },
    /** Run fn(state) on a farm's state, persist, and notify. fn may return an error code string. */
    mutate: function (farmId, fn) {
      var all = load(), st = all[farmId] || seedFor(farmId);
      var res = fn(st);
      all[farmId] = st; persist(all); emit(farmId);
      return res;
    },
    pump: pump, tank: tank, sensorOf: sensorOf, valvesOf: valvesOf, openValves: openValves, zoneById: zoneById,
    blocker: blocker, autoStatus: autoStatus, inWindow: inWindow,
    setRainExpected: function (farmId, yes) { rain[farmId] = !!yes; },
    rainExpected: function (farmId) { return !!rain[farmId]; },

    start: function (farmId, minutes) { return D.mutate(farmId, function (st) { return startRun(st, 'manual', clamp(minutes || 15, 1, 180)); }); },
    stop: function (farmId) { return D.mutate(farmId, function (st) { stopRun(st, 'manual'); }); },
    setAuto: function (farmId, on) {
      return D.mutate(farmId, function (st) {
        st.auto = !!on; log(st, on ? 'dv.log.autoOn' : 'dv.log.autoOff');
        if (!on && st.run.reason === 'auto') stopRun(st, 'manual');
      });
    },
    emergencyStop: function (farmId) {
      return D.mutate(farmId, function (st) {
        stopRun(st, 'emergency');
        st.devices.forEach(function (d) { if (d.type === 'valve') d.open = false; if (d.type === 'pump') d.on = false; });
        st.auto = false; log(st, 'dv.log.emergency');
      });
    },
    toggleValve: function (farmId, id) {
      return D.mutate(farmId, function (st) {
        var v = st.devices.filter(function (d) { return d.id === id; })[0];
        if (!v || v.type !== 'valve') return;
        if (!v.online) return 'offline';
        v.open = !v.open;
        var z = zoneById(st, v.zoneId);
        log(st, v.open ? 'dv.log.valveOpen' : 'dv.log.valveClose', { zone: z ? z.name : v.name });
        if (!v.open && pump(st).on && !openValves(st).length) stopRun(st, 'noValve');
      });
    },
    toggleOnline: function (farmId, id) {
      return D.mutate(farmId, function (st) {
        var d = st.devices.filter(function (x) { return x.id === id; })[0];
        if (!d) return;
        d.online = !d.online;
        if (!d.online && d.type === 'valve') d.open = false;
        if (!d.online && d.type === 'pump' && d.on) stopRun(st, 'offline');
        log(st, d.online ? 'dv.log.online' : 'dv.log.offline', { name: d.name });
      });
    },
    addDevice: function (farmId, o) {
      return D.mutate(farmId, function (st) {
        var name = String(o.name || '').trim().slice(0, 40);
        if (!name) return 'name';
        var type = ['pump', 'valve', 'sensor', 'tank'].indexOf(o.type) >= 0 ? o.type : 'valve';
        if (type === 'pump' && pump(st)) return 'onePump';
        if (type === 'tank' && tank(st)) return 'oneTank';
        var d = { id: U.uid('d'), type: type, name: name, online: true };
        if (type === 'pump') { d.on = false; d.kw = 0.75; }
        if (type === 'valve' || type === 'sensor') {
          var zid = o.zoneId;
          if (zid === '__new') {
            var zn = String(o.zoneName || '').trim().slice(0, 30) || ('Zone ' + String.fromCharCode(65 + st.zones.length));
            var z = { id: U.uid('z'), name: zn, m: 35 }; st.zones.push(z); zid = z.id;
          }
          if (!zoneById(st, zid)) zid = st.zones[0] && st.zones[0].id;
          d.zoneId = zid;
          if (type === 'valve') d.open = false; else d.battery = 100;
        }
        if (type === 'tank') d.level = 100;
        st.devices.push(d); log(st, 'dv.log.added', { name: name });
      });
    },
    removeDevice: function (farmId, id) {
      return D.mutate(farmId, function (st) {
        var d = st.devices.filter(function (x) { return x.id === id; })[0];
        if (!d) return;
        if (d.type === 'pump' && d.on) stopRun(st, 'manual');
        st.devices = st.devices.filter(function (x) { return x.id !== id; });
        log(st, 'dv.log.removed', { name: d.name });
      });
    },
    renameDevice: function (farmId, id, name) {
      return D.mutate(farmId, function (st) {
        var d = st.devices.filter(function (x) { return x.id === id; })[0], n = String(name || '').trim().slice(0, 40);
        if (d && n) d.name = n;
      });
    },
    setSettings: function (farmId, patch) {
      return D.mutate(farmId, function (st) {
        var s = st.settings;
        if (patch.startBelow != null) s.startBelow = clamp(Math.round(patch.startBelow), 5, 80);
        if (patch.stopAt != null) s.stopAt = clamp(Math.round(patch.stopAt), 20, 95);
        if (s.stopAt <= s.startBelow + 4) { if (patch.stopAt != null) s.startBelow = Math.max(5, s.stopAt - 5); else s.stopAt = Math.min(95, s.startBelow + 5); }
        if (patch.maxMin != null) s.maxMin = clamp(Math.round(patch.maxMin), 5, 180);
        ['skipRain', 'windowOn'].forEach(function (k) { if (patch[k] != null) s[k] = !!patch[k]; });
        ['from', 'to'].forEach(function (k) { if (patch[k] && /^\d{1,2}:\d{2}$/.test(patch[k])) s[k] = patch[k]; });
      });
    },
    addSchedule: function (farmId, time, minutes) {
      return D.mutate(farmId, function (st) {
        if (!/^\d{1,2}:\d{2}$/.test(time || '')) return 'time';
        if (st.schedules.length >= 8) return 'many';
        st.schedules.push({ id: U.uid('s'), time: time, minutes: clamp(Math.round(minutes) || 15, 1, 180), enabled: true, fired: '' });
        st.schedules.sort(function (a, b) { return toMin(a.time) - toMin(b.time); });
        log(st, 'dv.log.scheduleAdded', { time: time });
      });
    },
    toggleSchedule: function (farmId, id) { return D.mutate(farmId, function (st) { st.schedules.forEach(function (s) { if (s.id === id) s.enabled = !s.enabled; }); }); },
    removeSchedule: function (farmId, id) { return D.mutate(farmId, function (st) { st.schedules = st.schedules.filter(function (s) { return s.id !== id; }); }); },
    refillTank: function (farmId) {
      return D.mutate(farmId, function (st) { var tk = tank(st); if (tk) { tk.level = 100; log(st, 'dv.log.refilled'); } });
    },
    reset: function (farmId) { return D.mutate(farmId, function (st) { var f = seedFor(farmId); Object.keys(f).forEach(function (k) { st[k] = f[k]; }); }); },

    /** Advance every stored farm by the real time since the last call (bounded), in one-minute steps. */
    advance: function () {
      var all = load(), ids = Object.keys(all), t0 = now(), changed = [];
      ids.forEach(function (id) {
        var st = all[id], realSec = clamp((t0 - (st.lastTs || t0)) / 1000, 0, 180 / SIM_RATE);
        var simMin = realSec * SIM_RATE;
        if (simMin <= 0) return;
        var steps = Math.max(1, Math.ceil(simMin)), dt = simMin / steps;
        for (var i = 0; i < steps; i++) stepSim(st, dt);
        st.lastTs = t0; changed.push(id);
      });
      if (changed.length) { persist(all); changed.forEach(emit); }
    },
    start_loop: function () {
      if (loopId) return;
      D.advance();
      loopId = g.setInterval(function () { if (AN.store.getUser()) D.advance(); }, 1000);
    }
  };

  D.start_loop();
})(typeof window !== 'undefined' ? window : globalThis);
