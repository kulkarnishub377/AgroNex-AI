/* AgroNex AI - market price sums. Pure functions, shared by the demo mode and the views (backend/app/services/mandi.py
   repeats normalize, summarize and alertHit). Prices are Rs per quintal. */
(function (root) {
  'use strict';
  root.AgroNex = root.AgroNex || {};
  root.AgroNex.engine = root.AgroNex.engine || {};

  function num(v) { var n = typeof v === 'number' ? v : parseFloat(v); return isFinite(n) && n >= 0 ? n : null; }
  function clean(v) { return String(v == null ? '' : v).trim(); }

  /** One record of the data.gov.in feed -> {state,district,market,variety,date,min,max,modal}, or null if unusable. */
  function normalize(r) {
    var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(clean(r && r.arrival_date));
    var modal = num(r && r.modal_price);
    if (!m || !modal || !clean(r.market)) return null;
    return { state: clean(r.state), district: clean(r.district), market: clean(r.market), variety: clean(r.variety),
      date: m[3] + '-' + m[2] + '-' + m[1], min: num(r.min_price), max: num(r.max_price), modal: modal };
  }

  function median(values) {
    var s = values.slice().sort(function (a, b) { return a - b; }), h = s.length >> 1;
    if (!s.length) return null;
    return s.length % 2 ? s[h] : Math.round((s[h - 1] + s[h]) / 2);
  }

  /** The feed has typing mistakes (onion at Rs 10 a quintal). A price ten times away from the middle is not trusted. */
  function plausible(rows) {
    var mid = median(rows.map(function (r) { return r.modal; }));
    return rows.filter(function (r) { return r.modal >= mid / 10 && r.modal <= mid * 10; });
  }

  /** Newest day in the rows with its middle, lowest and highest usual price; null without rows. */
  function summarize(rows) {
    if (!rows.length) return null;
    var date = rows.reduce(function (d, r) { return r.date > d ? r.date : d; }, rows[0].date);
    var modals = plausible(rows.filter(function (r) { return r.date === date; })).map(function (r) { return r.modal; });
    return { date: date, modal: median(modals), low: Math.min.apply(null, modals), high: Math.max.apply(null, modals), markets: modals.length };
  }

  /** The row that satisfies a price alert (the best one for the farmer's wish), or null. */
  function alertHit(alert, rows) {
    var above = alert.direction === 'above';
    var hits = plausible(rows).filter(function (r) {
      return (!alert.market || r.market === alert.market) && (above ? r.modal >= alert.price : r.modal <= alert.price);
    });
    hits.sort(function (a, b) { return above ? b.modal - a.modal : a.modal - b.modal; });
    return hits[0] || null;
  }

  /** Money left after selling: quantity in quintals, transport and other costs in Rs, commission in percent. */
  function netIncome(o) {
    var qty = num(o.quantity), price = num(o.price);
    if (!qty || !price) return null;
    var gross = qty * price;
    var commission = gross * Math.min(num(o.commissionPct) || 0, 100) / 100;
    var transport = num(o.transport) || 0, other = num(o.other) || 0;
    var net = gross - commission - transport - other;
    return { gross: Math.round(gross), commission: Math.round(commission), transport: Math.round(transport), other: Math.round(other),
      net: Math.round(net), perQuintal: Math.round(net / qty) };
  }

  root.AgroNex.engine.mandi = { normalize: normalize, median: median, plausible: plausible, summarize: summarize, alertHit: alertHit, netIncome: netIncome };
})(typeof window !== 'undefined' ? window : globalThis);
