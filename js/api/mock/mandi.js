/* AgroNex AI - demo-mode mandi: live prices straight from data.gov.in (it allows browser requests), saved real prices
   when that fails, and alerts and listings kept in this browser. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, H = AN.http, S = AN.store, U = AN.util;
  var ALERTS = 'db.mandiAlerts', LISTINGS = 'db.mandiListings', HISTORY = 'db.mandiHistory', CACHE_MS = 30 * 60 * 1000;
  // results are kept across reloads (cache.mandi.*) to spare the free key's small request allowance
  function cached(k) { var h = S.get('cache.mandi.' + k, null); return h && Date.now() - h.at < CACHE_MS ? h.data : null; }
  var M = AN.api.mock.mandi = {};

  function ref() { return AN.data.mandi; }
  function engine() { return AN.engine.mandi; }
  function commodity(key) {
    var c = ref().commodities.filter(function (x) { return x.key === key; })[0];
    if (!c) throw H.err('VALIDATION', 'Choose a crop from the list', 'commodity');
    return c;
  }

  // ---------------- prices ----------------
  function page(c, state, offset) {
    var url = 'https://api.data.gov.in/resource/' + ref().resource + '?format=json&limit=10&offset=' + offset +
      '&api-key=' + ref().sampleKey + '&filters%5Bstate.keyword%5D=' + encodeURIComponent(state) +
      '&filters%5Bcommodity%5D=' + encodeURIComponent(c.feed);
    var ctl = g.AbortController ? new g.AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 8000);
    return g.fetch(url, ctl ? { signal: ctl.signal } : {}).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }, function (e) { clearTimeout(timer); throw e; });
  }

  /** Reads up to 8 pages one after another; the free key refuses bursts. Resolves {rows, partial}. */
  function live(c, state) {
    var rows = [], MAX = 8;
    function next(i, total) {
      if (i > 0 && i * 10 >= total) return Promise.resolve({ rows: rows, partial: false });
      if (i >= MAX) return Promise.resolve({ rows: rows, partial: true });
      return page(c, state, i * 10).then(function (js) {
        (js.records || []).forEach(function (r) { var n = engine().normalize(r); if (n) rows.push(n); });
        return next(i + 1, Number(js.total) || 0);
      }, function (e) {
        if (i === 0) throw e;
        return { rows: rows, partial: true };
      });
    }
    return next(0, 0);
  }

  function saved(c, state) {
    var s = AN.data.mandiSaved;
    if (!s || s.state !== state) return [];
    return s.rows.filter(function (r) { return r[2] === c.feed; }).map(function (r) {
      return { state: s.state, district: r[0], market: r[1], variety: r[3], date: r[4], min: r[5], max: r[6], modal: r[7] };
    });
  }

  function remember(key, state, rows) {
    var sum = engine().summarize(rows);
    if (!sum) return;
    var all = S.get(HISTORY, {}), k = key + '|' + state, days = all[k] || {};
    days[sum.date] = { modal: sum.modal, low: sum.low, high: sum.high, markets: sum.markets };
    Object.keys(days).sort().slice(0, -90).forEach(function (d) { delete days[d]; });
    all[k] = days;
    S.set(HISTORY, all);
  }

  /** prices({commodity, state}) -> {rows, source: 'live'|'saved'|'none', date, partial} */
  M.prices = function (q) {
    var started = Date.now();
    var c, state = (q && q.state) || 'Maharashtra';
    try { c = commodity(q && q.commodity); } catch (e) { return Promise.resolve(H.fail(e.code, e.message, e.field, { source: 'mock' })); }
    var k = c.key + '|' + state, hit = cached(k);
    function done(data) { return H.ok(data, { source: data.source === 'live' ? 'remote' : 'mock', latencyMs: Date.now() - started }); }
    if (hit) return Promise.resolve(done(hit));
    function fallback() {
      var rows = saved(c, state), sum = engine().summarize(rows);
      return done({ rows: rows, source: rows.length ? 'saved' : 'none', date: sum ? sum.date : null, partial: rows.length > 0 });
    }
    if (!g.fetch) return Promise.resolve(fallback());
    return live(c, state).catch(function () { return U.sleep(2500).then(function () { return live(c, state); }); }).then(function (r) {
      var sum = engine().summarize(r.rows);
      var data = { rows: r.rows, source: 'live', date: sum ? sum.date : null, partial: r.partial };
      if (data.rows.length) S.set('cache.mandi.' + k, { at: Date.now(), data: data });
      remember(c.key, state, r.rows);
      M.checkAlerts(c.key, state, r.rows);
      return done(data);
    }, fallback);
  };

  /** trend({commodity, state}) -> [{date, modal, low, high, markets}] for the days seen in this browser. */
  M.trend = function (q) {
    return H.mock(function () {
      var days = S.get(HISTORY, {})[q.commodity + '|' + q.state] || {};
      return Object.keys(days).sort().map(function (d) { return Object.assign({ date: d }, days[d]); });
    });
  };

  // ---------------- price alerts ----------------
  function mine(key) {
    var u = H.requireUser();
    return (S.get(key, []) || []).filter(function (x) { return x.userId === u.id; });
  }
  function put(key, list) { if (!S.set(key, list)) throw H.err('SERVER', 'Could not save to browser storage'); }
  function positive(v, field) {
    var n = H.num(v);
    if (!(n > 0) || n > 1e7) throw H.err('VALIDATION', 'Enter a number above zero', field);
    return n;
  }

  M.alerts = function () { return H.mock(function () { return mine(ALERTS); }); };
  M.addAlert = function (b) {
    return H.mock(function () {
      var u = H.requireUser();
      commodity(b.commodity);
      if (mine(ALERTS).length >= 20) throw H.err('VALIDATION', 'You can keep up to 20 alerts', 'price');
      var a = { id: U.uid('al'), userId: u.id, commodity: b.commodity, state: b.state || 'Maharashtra', market: b.market || '',
        direction: b.direction === 'below' ? 'below' : 'above', price: positive(b.price, 'price'), createdAt: new Date().toISOString() };
      put(ALERTS, (S.get(ALERTS, []) || []).concat(a));
      var hit = cached(a.commodity + '|' + a.state);
      if (hit) M.checkAlerts(a.commodity, a.state, hit.rows);
      return a;
    });
  };
  M.removeAlert = function (id) {
    return H.mock(function () {
      var u = H.requireUser();
      put(ALERTS, (S.get(ALERTS, []) || []).filter(function (a) { return !(a.id === id && a.userId === u.id); }));
      return { removed: id };
    });
  };

  function notify(userId, key, payload) {
    var all = H.dbGet('db.notifications', 'notifications');
    if (all.some(function (n) { return n.dedupeKey === key; })) return;
    all.push({ id: U.uid('nt'), userId: userId, type: 'market', dedupeKey: key, payload: payload, title: '', body: '',
      link: payload.link, read: false, createdAt: new Date().toISOString() });
    S.set('db.notifications', all);
    if (AN.events) AN.events.emit('notifications:changed');
  }

  /** Adds a notification for each alert that today's live rows satisfy (once per alert per day). */
  M.checkAlerts = function (key, state, rows) {
    var u = S.getUser();
    if (!u) return;
    (S.get(ALERTS, []) || []).forEach(function (a) {
      if (a.userId !== u.id || a.commodity !== key || a.state !== state) return;
      var row = engine().alertHit(a, rows);
      if (!row) return;
      notify(u.id, 'price:' + a.id + ':' + row.date, { kind: 'price', commodity: key, market: row.market, price: row.modal,
        target: a.price, direction: a.direction, date: row.date, link: '#/mandi?commodity=' + key });
    });
  };

  // ---------------- produce listings ----------------
  function sampleListings() {
    return [
      { id: 'ls_sample1', userId: 'sample', sellerName: 'Sample farmer', commodity: 'onion', quantity: 40, price: 1800, village: 'Lasalgaon',
        district: 'Nashik', state: 'Maharashtra', note: '', phone: '', status: 'open', sample: true, createdAt: '2026-12-20T06:00:00.000Z' },
      { id: 'ls_sample2', userId: 'sample', sellerName: 'Sample farmer', commodity: 'soybean', quantity: 25, price: 5500, village: 'Ausa',
        district: 'Latur', state: 'Maharashtra', note: '', phone: '', status: 'open', sample: true, createdAt: '2026-12-18T06:00:00.000Z' }
    ];
  }
  function allListings() {
    if (!S.has(LISTINGS)) S.set(LISTINGS, sampleListings());
    return S.get(LISTINGS, []) || [];
  }
  function view(x, u) {
    var own = x.userId === u.id;
    var out = { id: x.id, sellerName: x.sellerName, commodity: x.commodity, quantity: x.quantity, price: x.price, village: x.village,
      district: x.district, state: x.state, note: x.note, phone: x.phone || '', status: x.status, createdAt: x.createdAt, mine: own,
      sample: !!x.sample, interested: (x.interests || []).some(function (i) { return i.userId === u.id; }) };
    if (own) out.interests = (x.interests || []).map(function (i) { return { name: i.name, phone: i.phone, at: i.at }; });
    return out;
  }
  /** listings({commodity?}) -> open listings of everyone plus all of your own, newest first. */
  M.listings = function (q) {
    q = q || {};
    return H.mock(function () {
      var u = H.requireUser();
      return allListings().filter(function (x) {
        return (x.userId === u.id || x.status === 'open') && (!q.commodity || x.commodity === q.commodity);
      }).sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; }).map(function (x) { return view(x, u); });
    });
  };
  M.addListing = function (b) {
    return H.mock(function () {
      var u = H.requireUser();
      commodity(b.commodity);
      if (allListings().filter(function (x) { return x.userId === u.id && x.status === 'open'; }).length >= 20) {
        throw H.err('VALIDATION', 'You can keep up to 20 open listings', 'quantity');
      }
      var x = { id: U.uid('ls'), userId: u.id, sellerName: u.name, commodity: b.commodity, quantity: positive(b.quantity, 'quantity'),
        price: positive(b.price, 'price'), village: String(b.village || '').slice(0, 80), district: String(b.district || '').slice(0, 80),
        state: b.state || 'Maharashtra', note: String(b.note || '').slice(0, 300), phone: b.showPhone ? String(u.phone || '') : '',
        status: 'open', createdAt: new Date().toISOString() };
      put(LISTINGS, allListings().concat(x));
      return view(x, u);
    });
  };
  function change(id, fn) {
    var u = H.requireUser(), all = allListings(), x = all.filter(function (l) { return l.id === id; })[0];
    if (!x) throw H.err('NOT_FOUND', 'Listing not found');
    fn(x, u);
    put(LISTINGS, all);
    return view(x, u);
  }
  M.closeListing = function (id) {
    return H.mock(function () {
      return change(id, function (x, u) {
        if (x.userId !== u.id) throw H.err('NOT_FOUND', 'Listing not found');
        x.status = 'closed';
      });
    });
  };
  M.interest = function (id) {
    return H.mock(function () {
      return change(id, function (x, u) {
        if (x.userId === u.id || x.status !== 'open') throw H.err('VALIDATION', 'This listing cannot take interest');
        x.interests = x.interests || [];
        if (x.interests.some(function (i) { return i.userId === u.id; })) return;
        x.interests.push({ userId: u.id, name: u.name, phone: u.phone || '', at: new Date().toISOString() });
        if (!x.sample) notify(x.userId, 'interest:' + x.id + ':' + u.id, { kind: 'interest', commodity: x.commodity, buyer: u.name,
          phone: u.phone || '', link: '#/mandi?tab=sell' });
      });
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
