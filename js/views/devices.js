/* AgroNex AI v5 - Smart irrigation: pump / valve / soil-sensor / tank control with auto mode, schedules and an activity log.
   All devices are simulated (see js/engine/devices.js). Structure is rendered once; the 1 Hz engine tick only repaints live values
   (data-b bindings) so buttons never get replaced under the user's finger. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui, D = AN.devices;
  function t(k, p) { return AN.i18n.t(k, p); }
  function num(n, d) { return U.formatNumber(n, { maximumFractionDigits: d == null ? 0 : d }); }

  var host = null, farm = null, unsub = null, offs = [], runMin = 15, sigs = {}, dead = false;

  function fid() { return farm.id; }
  function st() { return D.get(fid()); }
  function say(msg, type) { ui.toast(msg, type || 'info'); }
  function err(code) { if (code) say(AN.i18n.has('dv.err.' + code) ? t('dv.err.' + code) : String(code), 'error'); return !!code; }
  function ago(ts) {
    var s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (s < 60) return s + 's';
    if (s < 3600) return Math.floor(s / 60) + 'm';
    return Math.floor(s / 3600) + 'h';
  }
  function logText(e) {
    var p = Object.assign({}, e.p || {});
    if (p.reason) p.reason = t('dv.reason.' + p.reason);
    if (p.why) p.why = AN.i18n.has('dv.why.' + p.why) ? t('dv.why.' + p.why) : p.why;
    return t(e.k, p);
  }
  function zoneState(z, s) { return z.m < s.settings.startBelow ? 'dry' : (z.m > s.settings.stopAt ? 'wet' : 'ok'); }
  function typeIcon(type) { return { pump: 'power', valve: 'valve', sensor: 'sensor', tank: 'tank' }[type] || 'info'; }
  function sw(act, on, label, extra) {
    return '<button type="button" class="dv-switch" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" data-action="' + act + '" ' + (extra || '') + ' aria-label="' + esc(label) + '"><i></i></button>';
  }

  /* ---------------- markup ---------------- */
  function pumpState(s) {
    var p = D.pump(s), why = D.blocker(s);
    if (!p) return { key: 'none', cls: 'is-off', label: t('dv.err.noPump') };
    if (p.on) return { key: 'on', cls: 'is-on', label: t('dv.state.running') };
    if (why) return { key: 'lock', cls: 'is-lock', label: why === 'pumpOffline' ? t('dv.pumpOffline') : t('dv.state.locked') };
    return { key: 'off', cls: 'is-off', label: t('dv.state.stopped') };
  }

  function controlHtml(s) {
    var ps = pumpState(s), p = D.pump(s), running = p && p.on;
    var presets = [15, 30, 60].map(function (m) {
      return '<button type="button" class="an-chip" data-action="setRun" data-min="' + m + '" aria-pressed="' + (runMin === m ? 'true' : 'false') + '">' + esc(t('dv.runMin', { n: m })) + '</button>';
    }).join('');
    var main = running
      ? '<button type="button" class="an-btn an-btn-danger an-btn-lg" data-action="pumpStop">' + ui.icon('power') + esc(t('dv.stop')) + '</button>'
      : '<button type="button" class="an-btn an-btn-primary an-btn-lg" data-action="pumpStart"' + (p ? '' : ' disabled') + '>' + ui.icon('power') + esc(t('dv.start')) + '</button>';
    return '<div class="dv-pumpwrap">' +
      '<button type="button" class="dv-pump ' + ps.cls + '" data-action="' + (running ? 'pumpStop' : 'pumpStart') + '" aria-label="' + esc(running ? t('dv.stop') : t('dv.start')) + '">' +
        '<span class="dv-wave" aria-hidden="true"></span><span class="dv-wave w2" aria-hidden="true"></span>' +
        '<svg class="dv-ring" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54" class="dv-ring-bg"/><circle cx="60" cy="60" r="54" class="dv-ring-fg" data-b="ring" pathLength="100"/></svg>' +
        '<svg class="dv-imp" viewBox="0 0 48 48" aria-hidden="true"><g fill="currentColor"><path d="M24 24c0-9 3-14 9-15-1 7-4 12-9 15z"/><path d="M24 24c8-4 14-3 17 3-6 3-12 2-17-3z"/><path d="M24 24c-1 9-5 13-12 12 1-7 5-11 12-12z"/><path d="M24 24c-8 4-14 2-16-4 6-3 11-2 16 4z" opacity=".85"/></g><circle cx="24" cy="24" r="3.2" fill="var(--surface)"/></svg>' +
      '</button>' +
      '<div class="dv-pump-text"><strong data-b="pumpLabel">' + esc(ps.label) + '</strong>' +
        '<span data-b="pumpLeft">' + (running && s.run.reason ? esc(t('dv.left', { n: Math.max(1, Math.ceil(s.run.left)) }) + ' · ' + t('dv.reason.' + s.run.reason)) : '') + '</span></div></div>' +
      '<div class="dv-ctl-side">' +
        '<div class="dv-mode"><span class="dv-k">' + esc(t('dv.mode')) + '</span>' +
          '<div class="an-seg" role="group" aria-label="' + esc(t('dv.mode')) + '">' +
            '<button type="button" data-action="setAuto" data-on="0" aria-pressed="' + (!s.auto) + '">' + esc(t('dv.mode.manual')) + '</button>' +
            '<button type="button" data-action="setAuto" data-on="1" aria-pressed="' + (!!s.auto) + '">' + ui.icon('bolt') + esc(t('dv.mode.auto')) + '</button></div>' +
          '<p class="dv-hint">' + esc(t(s.auto ? 'dv.mode.autoHint' : 'dv.mode.manualHint')) + '</p></div>' +
        '<div class="dv-run"><span class="dv-k">' + esc(t('dv.run')) + '</span><div class="an-chip-row">' + presets + '</div></div>' +
        '<div class="flex flex-wrap gap-2">' + main +
          '<button type="button" class="an-btn an-btn-danger" data-action="emergency" title="' + esc(t('dv.emergencyHint')) + '">' + ui.icon('alert') + esc(t('dv.emergency')) + '</button></div>' +
      '</div>';
  }

  function autoLine(s) {
    var a = D.autoStatus(s);
    var cls = a === 'watching' || a === 'watering' ? 'ok' : (a === 'off' ? 'neutral' : 'warn');
    var txt = t('dv.auto.' + a);
    if (a === 'window') txt += ' (' + s.settings.from + '–' + s.settings.to + ')';
    return '<span class="dv-dot ' + cls + '"></span>' + esc(txt);
  }

  function kpiHtml(s) {
    var tk = D.tank(s);
    function tile(icon, label, bind, val, unit, cls) {
      return '<div class="an-stat ' + (cls || '') + '"><div class="an-stat-label">' + ui.icon(icon) + '<span>' + esc(label) + '</span></div>' +
        '<div class="an-stat-value"><span data-b="' + bind + '">' + val + '</span> <small>' + esc(unit) + '</small></div></div>';
    }
    return tile('drop', t('dv.kpi.water'), 'litres', num(s.stats.litres), t('dv.unit.l'), 'an-stat-water') +
      tile('clock', t('dv.kpi.runtime'), 'minutes', num(s.stats.minutes), t('dv.unit.min'), 'an-stat-warn') +
      tile('zap', t('dv.kpi.energy'), 'kwh', num(s.stats.kwh, 2), 'kWh', '') +
      '<div class="an-stat an-stat-water dv-tank"><div class="an-stat-label">' + ui.icon('tank') + '<span>' + esc(t('dv.kpi.tank')) + '</span></div>' +
        (tk ? '<div class="an-stat-value"><span data-b="tank">' + num(tk.level) + '</span><small>%</small></div>' +
          '<div class="dv-bar"><i data-b="tankbar" style="width:' + clampPct(tk.level) + '%"></i><b style="left:' + D.TANK_MIN + '%"></b></div>' : '<div class="an-stat-hint">–</div>') + '</div>';
  }
  function clampPct(v) { return Math.max(0, Math.min(100, v)); }

  function zonesHtml(s) {
    if (!s.zones.length) return '<p class="an-muted text-sm">' + esc(t('dv.dev.empty')) + '</p>';
    return '<div class="dv-zones">' + s.zones.map(function (z) {
      var sn = D.sensorOf(s, z.id), vs = D.valvesOf(s, z.id), v = vs[0], zs = zoneState(z, s);
      return '<article class="dv-zone is-' + zs + '" data-zone="' + esc(z.id) + '">' +
        '<header><h3>' + esc(z.name) + '</h3><span class="an-badge dv-zbadge" data-b="zbadge">' + esc(t('dv.zone.' + zs)) + '</span></header>' +
        '<div class="dv-moist"><strong data-b="zm">' + num(z.m) + '</strong><small>%</small><span class="dv-k">' + esc(t('dv.zone.moisture')) + '</span></div>' +
        '<div class="dv-bar dv-bar-band"><i data-b="zbar" style="width:' + clampPct(z.m) + '%"></i>' +
          '<b class="a" style="left:' + s.settings.startBelow + '%"></b><b class="b" style="left:' + s.settings.stopAt + '%"></b></div>' +
        '<p class="dv-hint">' + esc(t('dv.zone.band', { a: s.settings.startBelow, b: s.settings.stopAt })) + '</p>' +
        '<footer><span class="dv-sensor ' + (sn && sn.online ? 'on' : 'off') + '">' + ui.icon('sensor') + esc(sn ? (sn.online ? t('dv.dev.battery', { n: Math.round(sn.battery) }) : t('dv.dev.offline')) : t('dv.zone.noSensor')) + '</span>' +
        (v ? '<label class="dv-valve"><span data-b="vlabel">' + esc(t(v.open ? 'dv.valve.open' : 'dv.valve.closed')) + '</span>' + sw('toggleValve', v.open, t('dv.zone.valve') + ' ' + z.name, 'data-id="' + esc(v.id) + '"') + '</label>' : '') + '</footer></article>';
    }).join('') + '</div>';
  }

  function rulesHtml(s) {
    var c = s.settings;
    function range(id, label, val, min, max, unit) {
      return '<div class="dv-rule"><label for="' + id + '"><span>' + esc(label) + '</span><output id="' + id + '-o">' + val + ' ' + unit + '</output></label>' +
        '<input id="' + id + '" class="an-range" type="range" min="' + min + '" max="' + max + '" value="' + val + '" data-rule="' + id.replace('dv-', '') + '"></div>';
    }
    return range('dv-startBelow', t('dv.rule.start'), c.startBelow, 5, 80, '%') + range('dv-stopAt', t('dv.rule.stop'), c.stopAt, 20, 95, '%') +
      range('dv-maxMin', t('dv.rule.max'), c.maxMin, 5, 120, t('dv.unit.min')) +
      '<label class="dv-check"><span>' + esc(t('dv.rule.rain')) + '</span>' + sw('ruleToggle', c.skipRain, t('dv.rule.rain'), 'data-k="skipRain"') + '</label>' +
      '<div class="dv-window"><label class="dv-check"><span>' + esc(t('dv.rule.window')) + '</span>' + sw('ruleToggle', c.windowOn, t('dv.rule.window'), 'data-k="windowOn"') + '</label>' +
        '<div class="dv-time' + (c.windowOn ? '' : ' is-off') + '"><label class="sr-only" for="dv-from">' + esc(t('dv.rule.from')) + '</label><input id="dv-from" type="time" class="an-input" value="' + esc(c.from) + '" data-rule="from">' +
        '<span>' + esc(t('dv.rule.to')) + '</span><input id="dv-to" type="time" class="an-input" value="' + esc(c.to) + '" data-rule="to"></div></div>' +
      '<p class="dv-hint" data-b="rainNote"' + (D.rainExpected(fid()) ? '' : ' hidden') + '>' + ui.icon('rain') + esc(t('dv.rule.rainNow')) + '</p>';
  }

  function schedHtml(s) {
    var rows = s.schedules.length ? s.schedules.map(function (x) {
      return '<li class="dv-sched' + (x.enabled ? '' : ' is-off') + '"><strong>' + esc(x.time) + '</strong><span>' + esc(t('dv.sched.every', { min: x.minutes })) + '</span>' +
        sw('schedToggle', x.enabled, x.time, 'data-id="' + esc(x.id) + '"') +
        '<button type="button" class="an-icon-btn" data-action="schedDel" data-id="' + esc(x.id) + '" aria-label="' + esc(t('dv.dev.remove')) + '">' + ui.icon('trash') + '</button></li>';
    }).join('') : '<li class="an-muted text-sm">' + esc(t('dv.sched.empty')) + '</li>';
    return '<ul class="dv-list">' + rows + '</ul>' +
      '<form class="dv-add" data-form="sched"><div class="an-field"><label for="dv-st">' + esc(t('dv.sched.time')) + '</label><input id="dv-st" name="time" type="time" class="an-input" value="06:00" required></div>' +
      '<div class="an-field"><label for="dv-sm">' + esc(t('dv.sched.min')) + '</label><input id="dv-sm" name="min" type="number" class="an-input" min="1" max="180" value="20"></div>' +
      '<button type="submit" class="an-btn an-btn-soft">' + ui.icon('plus') + esc(t('dv.sched.add')) + '</button></form>';
  }

  function devicesHtml(s) {
    if (!s.devices.length) return '<p class="an-muted text-sm">' + esc(t('dv.dev.empty')) + '</p>';
    return '<ul class="dv-list dv-devs">' + s.devices.map(function (d) {
      var z = d.zoneId ? D.zoneById(s, d.zoneId) : null, meta = [t('dv.type.' + d.type)];
      if (z) meta.push(z.name);
      if (d.type === 'sensor') meta.push(t('dv.dev.battery', { n: Math.round(d.battery) }));
      if (d.type === 'tank') meta.push(Math.round(d.level) + '%');
      return '<li class="dv-dev' + (d.online ? '' : ' is-off') + '"><span class="dv-dev-ico">' + ui.icon(typeIcon(d.type)) + '</span>' +
        '<div class="dv-dev-main"><strong>' + esc(d.name) + '</strong><small>' + esc(meta.join(' · ')) + '</small></div>' +
        (d.type === 'tank' ? '<button type="button" class="an-btn an-btn-sm" data-action="refill">' + ui.icon('refresh') + esc(t('dv.dev.refill')) + '</button>' : '') +
        '<span class="dv-conn">' + esc(t(d.online ? 'dv.dev.online' : 'dv.dev.offline')) + '</span>' +
        sw('toggleOnline', d.online, d.name + ' ' + t('dv.dev.online'), 'data-id="' + esc(d.id) + '"') +
        '<button type="button" class="an-icon-btn" data-action="renameDev" data-id="' + esc(d.id) + '" aria-label="' + esc(t('dv.dev.rename')) + '">' + ui.icon('edit') + '</button>' +
        '<button type="button" class="an-icon-btn" data-action="removeDev" data-id="' + esc(d.id) + '" aria-label="' + esc(t('dv.dev.remove')) + '">' + ui.icon('trash') + '</button></li>';
    }).join('') + '</ul>';
  }

  function logHtml(s) {
    if (!s.log.length) return '<p class="an-muted text-sm">' + esc(t('dv.log.empty')) + '</p>';
    return '<ol class="dv-log">' + s.log.slice(0, 14).map(function (e) {
      var tone = /emergency|blocked|offline/.test(e.k) ? 'bad' : /pumpOn|autoTrigger|scheduleFired/.test(e.k) ? 'ok' : '';
      return '<li class="' + tone + '"><span>' + esc(logText(e)) + '</span><time>' + esc(ago(e.t)) + '</time></li>';
    }).join('') + '</ol>';
  }

  function build() {
    var s = st();
    host.innerHTML = '<div class="dv">' +
      '<div class="an-page-head"><div><h1 tabindex="-1">' + esc(t('dv.title')) + '</h1><p>' + esc(t('dv.sub')) + '</p>' +
        '<p class="dv-farmname">' + ui.icon('pin') + esc(farm.name) + '</p></div>' +
        '<div class="flex flex-wrap gap-2 items-center"><a class="an-btn an-btn-sm" href="#/irrigation">' + ui.icon('drop') + esc(t('dv.goPlanner')) + '</a></div></div>' +
      '<div class="an-banner an-banner-sample dv-sim">' + ui.icon('info') + '<span>' + esc(t('dv.sim')) + '</span></div>' +
      '<section class="an-card dv-ctl" id="dv-ctl" aria-live="off">' + controlHtml(s) + '</section>' +
      '<p class="dv-autoline" id="dv-autoline">' + autoLine(s) + '</p>' +
      '<div class="an-grid an-grid-4" id="dv-kpi">' + kpiHtml(s) + '</div>' +
      '<section class="an-card"><div class="an-card-head"><h2 class="an-card-title">' + esc(t('dv.zones')) + '</h2></div><div id="dv-zones">' + zonesHtml(s) + '</div></section>' +
      '<div class="an-split-2-1 dv-split">' +
        '<div class="dv-col">' +
          '<section class="an-card"><div class="an-card-head"><h2 class="an-card-title">' + ui.icon('sliders') + ' ' + esc(t('dv.rules')) + '</h2></div><div id="dv-rules">' + rulesHtml(s) + '</div></section>' +
          '<section class="an-card"><div class="an-card-head"><h2 class="an-card-title">' + esc(t('dv.dev')) + '</h2>' +
            '<button type="button" class="an-btn an-btn-sm an-btn-primary" data-action="addDev">' + ui.icon('plus') + esc(t('dv.dev.add')) + '</button></div><div id="dv-devs">' + devicesHtml(s) + '</div></section></div>' +
        '<div class="dv-col">' +
          '<section class="an-card"><div class="an-card-head"><h2 class="an-card-title">' + ui.icon('clock') + ' ' + esc(t('dv.sched')) + '</h2></div><div id="dv-sched">' + schedHtml(s) + '</div></section>' +
          '<section class="an-card"><div class="an-card-head"><h2 class="an-card-title">' + esc(t('dv.log')) + '</h2></div><div id="dv-log">' + logHtml(s) + '</div>' +
            '<div class="an-card-foot"><button type="button" class="an-btn an-btn-sm an-btn-ghost" data-action="resetDevs">' + ui.icon('refresh') + esc(t('dv.reset')) + '</button></div></section></div></div>' +
      '</div>';
    sigs = {};
    paint();
  }

  /* ---------------- live repaint (no structural change) ---------------- */
  function setText(root, sel, v) { var e = root.querySelector(sel); if (e && e.textContent !== v) e.textContent = v; }
  function paint() {
    if (dead || !host || !host.querySelector('.dv')) return;
    var s = st(), p = D.pump(s), ps = pumpState(s), running = p && p.on;
    var sig = [ps.key, s.auto, runMin, s.run.reason].join('|');
    if (sigs.ctl !== sig) { sigs.ctl = sig; var c = host.querySelector('#dv-ctl'); if (c) c.innerHTML = controlHtml(s); }
    var pump = host.querySelector('.dv-pump');
    if (pump) { pump.className = 'dv-pump ' + ps.cls; }
    setText(host, '[data-b="pumpLabel"]', ps.label);
    setText(host, '[data-b="pumpLeft"]', running && s.run.reason ? t('dv.left', { n: Math.max(1, Math.ceil(s.run.left)) }) + ' · ' + t('dv.reason.' + s.run.reason) : '');
    var ring = host.querySelector('[data-b="ring"]');
    if (ring) ring.style.strokeDashoffset = running && s.run.total ? String(100 - Math.max(0, Math.min(100, s.run.left / s.run.total * 100))) : '100';
    var al = host.querySelector('#dv-autoline'); if (al) { var h = autoLine(s); if (al.innerHTML !== h) al.innerHTML = h; }
    setText(host, '[data-b="litres"]', num(s.stats.litres)); setText(host, '[data-b="minutes"]', num(s.stats.minutes)); setText(host, '[data-b="kwh"]', num(s.stats.kwh, 2));
    var tk = D.tank(s);
    if (tk) { setText(host, '[data-b="tank"]', num(tk.level)); var tb = host.querySelector('[data-b="tankbar"]'); if (tb) { tb.style.width = clampPct(tk.level) + '%'; tb.parentNode.classList.toggle('is-low', tk.level < D.TANK_MIN + 5); } }
    s.zones.forEach(function (z) {
      var card = host.querySelector('[data-zone="' + z.id + '"]'); if (!card) return;
      var zs = zoneState(z, s);
      card.className = 'dv-zone is-' + zs;
      setText(card, '[data-b="zm"]', num(z.m));
      setText(card, '[data-b="zbadge"]', t('dv.zone.' + zs));
      var bar = card.querySelector('[data-b="zbar"]'); if (bar) bar.style.width = clampPct(z.m) + '%';
      var v = D.valvesOf(s, z.id)[0];
      if (v) {
        var sws = card.querySelector('.dv-switch'); if (sws) sws.setAttribute('aria-checked', v.open ? 'true' : 'false');
        setText(card, '[data-b="vlabel"]', t(v.open ? 'dv.valve.open' : 'dv.valve.closed'));
      }
    });
    var rn = host.querySelector('[data-b="rainNote"]'); if (rn) rn.hidden = !D.rainExpected(fid());
    var top = s.log[0] ? s.log[0].t + ':' + s.log.length : 'none';
    if (sigs.log !== top) { sigs.log = top; var lg = host.querySelector('#dv-log'); if (lg) lg.innerHTML = logHtml(s); }
    syncPill();
  }

  /* ---------------- topbar "pump running" pill (all pages) ---------------- */
  function syncPill() {
    var f = AN.shell && AN.shell.activeFarm && AN.shell.activeFarm();
    var tb = document.getElementById('an-topbar'), pill = document.getElementById('an-pump-pill');
    var on = false, left = 0;
    if (f && AN.store.getUser() && D) {
      var s = D.get(f.id), p = D.pump(s);
      on = !!(p && p.on); left = Math.max(1, Math.ceil(s.run.left));
    }
    if (!tb || !on) { if (pill && pill.parentNode) pill.parentNode.removeChild(pill); return; }
    if (!pill) {
      pill = document.createElement('a');
      pill.id = 'an-pump-pill'; pill.className = 'dv-pill'; pill.href = '#/devices';
      var anchor = tb.querySelector('.an-topbar-spacer');
      if (anchor && anchor.nextSibling) tb.insertBefore(pill, anchor.nextSibling); else tb.appendChild(pill);
    }
    var txt = t('dv.pill') + ' · ' + t('dv.left', { n: left });
    pill.innerHTML = '<i aria-hidden="true"></i><span>' + esc(txt) + '</span>';
  }

  /* ---------------- actions ---------------- */
  function rerender() { build(); AN.i18n.applyDom && AN.i18n.applyDom(host); }

  function deviceForm(title, bodyHtml, okLabel, onOk) {
    var m = ui.modal({ title: title, html: bodyHtml, actions: [{ label: t('common.cancel'), action: 'no' }, { label: okLabel, action: 'ok', primary: true }],
      onAction: function (id, api) { if (id === 'ok') { if (onOk(api.el)) api.close(); } else api.close(); } });
    return m;
  }

  var actions = {
    pumpStart: function () { if (!err(D.start(fid(), runMin))) { paint(); } },
    pumpStop: function () { D.stop(fid()); },
    setRun: function (btn) { runMin = parseInt(btn.getAttribute('data-min'), 10) || 15; var s = st(); sigs.ctl = null; paint(); },
    setAuto: function (btn) { D.setAuto(fid(), btn.getAttribute('data-on') === '1'); sigs.ctl = null; paint(); },
    emergency: function () { D.emergencyStop(fid()); say(t('dv.emergencyDone'), 'warn'); sigs.ctl = null; paint(); },
    toggleValve: function (btn) { err(D.toggleValve(fid(), btn.getAttribute('data-id'))); },
    toggleOnline: function (btn) { D.toggleOnline(fid(), btn.getAttribute('data-id')); rerender(); },
    ruleToggle: function (btn) { var k = btn.getAttribute('data-k'), patch = {}; patch[k] = btn.getAttribute('aria-checked') !== 'true'; D.setSettings(fid(), patch); rerender(); },
    schedToggle: function (btn) { D.toggleSchedule(fid(), btn.getAttribute('data-id')); rerender(); },
    schedDel: function (btn) { D.removeSchedule(fid(), btn.getAttribute('data-id')); rerender(); },
    refill: function () { D.refillTank(fid()); say(t('dv.dev.refilled'), 'success'); rerender(); },
    resetDevs: function () {
      ui.confirm(t('dv.resetConfirm'), { danger: true }).then(function (ok) { if (ok) { D.reset(fid()); rerender(); } });
    },
    removeDev: function (btn) {
      var id = btn.getAttribute('data-id'), d = st().devices.filter(function (x) { return x.id === id; })[0];
      if (!d) return;
      ui.confirm(t('dv.dev.removeConfirm', { name: d.name }), { danger: true, okLabel: t('dv.dev.remove') }).then(function (ok) { if (ok) { D.removeDevice(fid(), id); rerender(); } });
    },
    renameDev: function (btn) {
      var id = btn.getAttribute('data-id'), d = st().devices.filter(function (x) { return x.id === id; })[0];
      if (!d) return;
      deviceForm(t('dv.dev.rename'), '<div class="an-field"><label for="dv-rn">' + esc(t('dv.dev.renamePrompt')) + '</label><input id="dv-rn" class="an-input" maxlength="40" value="' + esc(d.name) + '"></div>', t('common.save'), function (el) {
        var v = el.querySelector('#dv-rn').value.trim(); if (!v) return false; D.renameDevice(fid(), id, v); rerender(); return true;
      });
    },
    addDev: function () {
      var s = st();
      var zones = s.zones.map(function (z) { return '<option value="' + esc(z.id) + '">' + esc(z.name) + '</option>'; }).join('') + '<option value="__new">' + esc(t('dv.dev.newZone')) + '</option>';
      var html = '<div class="an-field"><label for="dv-an">' + esc(t('dv.dev.name')) + '</label><input id="dv-an" class="an-input" maxlength="40"></div>' +
        '<div class="an-field"><label for="dv-at">' + esc(t('dv.dev.type')) + '</label><select id="dv-at" class="an-input">' +
          ['valve', 'sensor', 'pump', 'tank'].map(function (k) { return '<option value="' + k + '">' + esc(t('dv.type.' + k)) + '</option>'; }).join('') + '</select></div>' +
        '<div class="an-field" id="dv-azw"><label for="dv-az">' + esc(t('dv.dev.zone')) + '</label><select id="dv-az" class="an-input">' + zones + '</select></div>' +
        '<div class="an-field" id="dv-anw" hidden><label for="dv-anz">' + esc(t('dv.dev.zoneName')) + '</label><input id="dv-anz" class="an-input" maxlength="30"></div>';
      var m = deviceForm(t('dv.dev.add'), html, t('dv.dev.add'), function (el) {
        var name = el.querySelector('#dv-an').value.trim();
        var res = D.addDevice(fid(), { name: name, type: el.querySelector('#dv-at').value, zoneId: el.querySelector('#dv-az').value, zoneName: el.querySelector('#dv-anz').value });
        if (err(res)) return false;
        say(t('dv.dev.added', { name: name }), 'success'); rerender(); return true;
      });
      var el = m.el, tp = el.querySelector('#dv-at'), zs = el.querySelector('#dv-az');
      function sync() {
        el.querySelector('#dv-azw').hidden = !(tp.value === 'valve' || tp.value === 'sensor');
        el.querySelector('#dv-anw').hidden = !(zs.value === '__new' && !el.querySelector('#dv-azw').hidden);
      }
      tp.addEventListener('change', sync); zs.addEventListener('change', sync); sync();
    }
  };

  AN.views.devices = {
    render: function (el) {
      dead = false; host = el; farm = AN.shell.activeFarm(); sigs = {};
      if (!farm) {
        el.innerHTML = '<div class="an-card">' + ui.emptyState({ icon: 'farm', title: t('dv.title'), text: t('dv.noFarm'),
          actionHtml: '<a class="an-btn an-btn-primary" href="#/farms">' + ui.icon('plus') + esc(t('dashboard.addFarm')) + '</a>' }) + '</div>';
        return;
      }
      build();

      offs.push(U.bindActions(el, actions));
      var onInput = function (e) {
        var r = e.target.closest && e.target.closest('[data-rule]');
        if (r && r.type === 'range') {
          var o = el.querySelector('#' + r.id + '-o');
          if (o) o.textContent = r.value + ' ' + (r.id === 'dv-maxMin' ? t('dv.unit.min') : '%');
        }
      };
      var onChange = function (e) {
        var r = e.target.closest && e.target.closest('[data-rule]');
        if (!r) return;
        var k = r.getAttribute('data-rule'), patch = {};
        patch[k] = r.type === 'range' ? parseFloat(r.value) : r.value;
        D.setSettings(fid(), patch);
        rerender();
      };
      var onSubmit = function (e) {
        if (!e.target.matches('[data-form="sched"]')) return;
        e.preventDefault();
        var f = e.target, res = D.addSchedule(fid(), f.elements.time.value, parseInt(f.elements.min.value, 10));
        if (!err(res)) rerender();
      };
      el.addEventListener('input', onInput); el.addEventListener('change', onChange); el.addEventListener('submit', onSubmit);
      offs.push(function () { el.removeEventListener('input', onInput); el.removeEventListener('change', onChange); el.removeEventListener('submit', onSubmit); });
      unsub = AN.events.on('devices:changed', function (e) { if (!e || e.farmId === fid()) paint(); });

      // rain forecast for the "skip when rain is expected" rule
      var la = farm.lat != null ? farm.lat : (AN.config.DEFAULT_LOCATION || {}).lat, lo = farm.lon != null ? farm.lon : (AN.config.DEFAULT_LOCATION || {}).lon;
      if (AN.api.weather && AN.api.weather.get) {
        Promise.resolve(AN.api.weather.get(la, lo)).then(function (env) {
          if (dead || !env || !env.ok) return;
          var d = (env.data && env.data.daily) || [];
          D.setRainExpected(fid(), ((d[0] && d[0].rainMm) || 0) + ((d[1] && d[1].rainMm) || 0) >= 3);
          paint();
        }, function () { /* offline: keep default */ });
      }
    },
    destroy: function () {
      dead = true;
      offs.forEach(function (f) { try { f(); } catch (e) { /* ignore */ } }); offs = [];
      if (typeof unsub === 'function') unsub(); unsub = null;
      host = null;
    }
  };

  AN.events.on('devices:changed', syncPill);
  AN.events.on('route', syncPill);
  AN.events.on('langchange', syncPill);
})(typeof window !== 'undefined' ? window : globalThis);
