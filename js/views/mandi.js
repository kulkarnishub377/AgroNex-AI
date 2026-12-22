/* AgroNex AI - Digital mandi: market prices with MSP check and trend, net-income comparison, price alerts and
   produce listings. No payments happen here. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui, fv = AN.fv;
  function t(k, p) { return AN.i18n.t(k, p); }

  var TABS = ['rates', 'calc', 'alerts', 'sell'];
  var unbind = null, dead = false, host = null, token = 0, chart = null, S = null;

  function ref() { return AN.data.mandi; }
  function engine() { return AN.engine.mandi; }
  function commodity(key) { return ref().commodities.filter(function (c) { return c.key === key; })[0] || null; }
  function cname(key) { var c = commodity(key); return c ? AN.tName(c.name) : String(key || ''); }
  function rs(n) { return n == null ? '–' : '₹' + U.formatNumber(n, { maximumFractionDigits: 0 }); }
  function options(list, value) {
    return list.map(function (o) {
      return '<option value="' + esc(o[0]) + '"' + (o[0] === value ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
    }).join('');
  }
  function select(id, label, list, value, action) {
    return '<div class="an-field"><label class="an-label" for="' + id + '">' + esc(label) + '</label><select class="an-select" id="' + id +
      '" name="' + id.replace('md-', '') + '"' + (action ? ' data-action="' + action + '" data-on="change"' : '') + '>' + options(list, value) + '</select></div>';
  }
  function input(id, label, o) {
    o = o || {};
    return '<div class="an-field"><label class="an-label" for="' + id + '">' + esc(label) + '</label><input class="an-input" id="' + id +
      '" name="' + (o.name || id.replace('md-', '')) + '" type="' + (o.type || 'number') + '"' + (o.type === 'text' ? ' maxlength="' + (o.max || 80) + '"' : ' min="0" step="any" inputmode="decimal"') +
      ' value="' + esc(o.value == null ? '' : o.value) + '"' + (o.action ? ' data-action="' + o.action + '" data-on="input"' : '') + '></div>';
  }

  // ---------------- rows ----------------
  function latestRows() {
    var rows = (S.prices && S.prices.rows) || [];
    var sum = engine().summarize(rows);
    return sum ? rows.filter(function (r) { return r.date === sum.date; }) : [];
  }
  function shownRows() {
    return latestRows().filter(function (r) { return !S.district || r.district === S.district; })
      .sort(function (a, b) { return b.modal - a.modal; });
  }
  function marketList() {
    var seen = {};
    engine().plausible(latestRows()).slice().sort(function (a, b) { return b.modal - a.modal; }).forEach(function (r) { if (!seen[r.market]) seen[r.market] = r; });
    return Object.keys(seen).map(function (k) { return seen[k]; });
  }

  // ---------------- rates ----------------
  function sourceBanner() {
    var p = S.prices;
    if (!p) return '';
    if (p.source === 'none') return '<div class="an-banner an-banner-sample" role="status">' + ui.icon('alert') + '<div>' + esc(t('mandi.noData')) + '</div></div>';
    var live = p.source === 'live';
    return '<div class="an-banner ' + (live ? 'an-banner-info' : 'an-banner-sample') + '" role="status">' + ui.icon('info') + '<div>' +
      esc(t(live ? 'mandi.srcLive' : 'mandi.srcSaved', { date: U.formatDate(p.date) })) + (p.partial ? ' ' + esc(t('mandi.partial')) : '') + '</div></div>';
  }
  function mspCard(rows) {
    var c = commodity(S.commodity), sum = engine().summarize(rows);
    var tiles = '';
    if (sum) {
      tiles += ui.statTile({ label: t('mandi.middle'), value: rs(sum.modal), hint: t('mandi.perQuintal'), icon: 'chart' }) +
        ui.statTile({ label: t('mandi.range'), value: rs(sum.low) + ' – ' + rs(sum.high), hint: t('mandi.markets', { n: sum.markets }), icon: 'pin' });
    }
    if (c.msp) {
      var diff = sum ? sum.modal - c.msp : null;
      tiles += ui.statTile({ label: t('mandi.msp'), value: rs(c.msp), icon: 'shield', tone: diff != null && diff < 0 ? 'warn' : null,
        hint: t('mandi.season.' + c.season) + (diff == null ? '' : ' · ' + t(diff < 0 ? 'mandi.below' : 'mandi.above', { amount: rs(Math.abs(diff)) })) });
    }
    var note = c.msp ? t('mandi.mspNote') + (c.nextMsp ? ' ' + t('mandi.nextMsp', { amount: rs(c.nextMsp) }) : '') : t('mandi.noMsp');
    return (tiles ? '<div class="an-grid an-grid-3 mb-2">' + tiles + '</div>' : '') + '<p class="an-muted text-xs mb-3">' + esc(note) + '</p>';
  }
  function ratesTable(rows) {
    var c = commodity(S.commodity), good = engine().plausible(latestRows());
    var cols = [
      { key: 'market', label: t('mandi.market'), render: function (r) { return '<strong>' + esc(r.market) + '</strong><div class="an-muted text-xs">' + esc(r.district + (r.variety && r.variety !== 'Other' ? ' · ' + r.variety : '')) + '</div>'; } },
      { key: 'modal', label: t('mandi.usual'), align: 'right', render: function (r) { return '<strong>' + esc(rs(r.modal)) + '</strong>' + (good.indexOf(r) < 0 ? '<div>' + ui.badge(t('mandi.doubtful'), 'bad') + '</div>' : ''); } },
      { key: 'min', label: t('mandi.lowest'), align: 'right', render: function (r) { return esc(rs(r.min)); } },
      { key: 'max', label: t('mandi.highest'), align: 'right', render: function (r) { return esc(rs(r.max)); } }
    ];
    if (c.msp) cols.push({ key: 'msp', label: t('mandi.vsMsp'), align: 'right', render: function (r) {
      var d = r.modal - c.msp;
      return ui.badge((d < 0 ? '−' : '+') + rs(Math.abs(d)), d < 0 ? 'warn' : 'ok');
    } });
    return ui.table({ columns: cols, rows: rows, emptyText: t('mandi.noRows'), caption: t('mandi.tableCaption', { crop: cname(S.commodity) }) });
  }
  function ratesHtml() {
    var rows = shownRows(), districts = {};
    latestRows().forEach(function (r) { districts[r.district] = 1; });
    var list = [['', t('mandi.allDistricts')]].concat(Object.keys(districts).sort().map(function (d) { return [d, d]; }));
    return mspCard(rows) +
      ui.card({ title: t('mandi.byMarket'), subtitle: t('mandi.perQuintal'), html:
        (list.length > 2 ? '<div style="max-width:18rem">' + select('md-district', t('mandi.district'), list, S.district, 'district') + '</div>' : '') + ratesTable(rows) }) +
      ui.card({ title: t('mandi.trend'), cls: 'mt-3', html: '<div id="md-trend"></div>' });
  }
  function drawTrend() {
    var box = host.querySelector('#md-trend');
    if (!box) return;
    if (chart) { AN.charts.destroy(chart); chart = null; }
    var days = S.trend || [];
    if (days.length < 2) { box.innerHTML = '<p class="an-muted text-sm">' + esc(t('mandi.trendWait')) + '</p>'; return; }
    chart = AN.charts.line(box, {
      labels: days.map(function (d) { return U.formatDate(d.date, { day: 'numeric', month: 'short' }); }),
      datasets: [{ label: t('mandi.highest'), data: days.map(function (d) { return d.high; }) },
        { label: t('mandi.middle'), data: days.map(function (d) { return d.modal; }) },
        { label: t('mandi.lowest'), data: days.map(function (d) { return d.low; }) }],
      yTitle: '₹ / ' + t('mandi.quintalShort'), ariaLabel: t('mandi.trend')
    });
  }

  // ---------------- net income ----------------
  function calcHtml() {
    var markets = marketList();
    if (!markets.length) return ui.card({ html: ui.emptyState({ icon: 'chart', title: t('mandi.noRows') }) });
    var list = [['', t('mandi.pickMarket')]].concat(markets.map(function (r) { return [r.market, r.market + ' – ' + rs(r.modal)]; }));
    var k = S.calc;
    var cards = k.rows.map(function (row, i) {
      return '<div class="an-card an-card-tight">' + select('md-market' + i, t('mandi.marketN', { n: i + 1 }), list, row.market, 'calc') +
        input('md-transport' + i, t('mandi.transport'), { value: row.transport, action: 'calc' }) + '<div id="md-net' + i + '" aria-live="polite"></div></div>';
    }).join('');
    return ui.card({ title: t('mandi.calcTitle'), subtitle: t('mandi.calcNote'), html:
      '<div class="an-grid an-grid-3">' + input('md-quantity', t('mandi.quantity'), { value: k.quantity, action: 'calc' }) +
      input('md-commissionPct', t('mandi.commission'), { value: k.commissionPct, action: 'calc' }) +
      input('md-other', t('mandi.other'), { value: k.other, action: 'calc' }) + '</div>' +
      '<div class="an-grid an-grid-3 mt-2">' + cards + '</div>' });
  }
  function recalc() {
    var k = S.calc, val = function (id) { var e = host.querySelector('#' + id); return e ? e.value : ''; };
    k.quantity = val('md-quantity'); k.commissionPct = val('md-commissionPct'); k.other = val('md-other');
    var byName = {};
    marketList().forEach(function (r) { byName[r.market] = r; });
    var results = k.rows.map(function (row, i) {
      row.market = val('md-market' + i); row.transport = val('md-transport' + i);
      var m = byName[row.market];
      return m ? engine().netIncome({ quantity: k.quantity, price: m.modal, transport: row.transport, commissionPct: k.commissionPct, other: k.other }) : null;
    });
    var nets = results.filter(Boolean).map(function (r) { return r.net; });
    var best = nets.length > 1 ? Math.max.apply(null, nets) : null;
    results.forEach(function (r, i) {
      var box = host.querySelector('#md-net' + i);
      if (!box) return;
      if (!r) { box.innerHTML = '<p class="an-muted text-xs">' + esc(t('mandi.calcHint')) + '</p>'; return; }
      var line = function (label, v) { return '<div class="flex justify-between gap-2 text-xs"><span class="an-muted">' + esc(label) + '</span><span>' + esc(v) + '</span></div>'; };
      box.innerHTML = line(t('mandi.gross'), rs(r.gross)) + line(t('mandi.commission'), '−' + rs(r.commission)) + line(t('mandi.transport'), '−' + rs(r.transport)) +
        line(t('mandi.other'), '−' + rs(r.other)) + '<div class="an-stat-value mt-1">' + esc(rs(r.net)) + '</div>' +
        '<p class="text-xs">' + esc(t('mandi.netPer', { amount: rs(r.perQuintal) })) + '</p>' + (r.net === best ? ui.badge(t('mandi.best'), 'ok') : '');
    });
  }

  // ---------------- alerts ----------------
  function alertsHtml() {
    var markets = [['', t('mandi.anyMarket')]].concat(marketList().map(function (r) { return [r.market, r.market]; }));
    var form = '<form data-action="addAlert" data-on="submit" novalidate><div class="an-grid an-grid-3">' +
      select('md-direction', t('mandi.direction'), [['above', t('mandi.dir.above')], ['below', t('mandi.dir.below')]], 'above') +
      input('md-price', t('mandi.targetPrice')) + select('md-market', t('mandi.market'), markets, '') + '</div>' +
      '<button class="an-btn an-btn-primary" type="submit">' + ui.icon('bell') + esc(t('mandi.addAlert')) + '</button></form>';
    var list = S.alerts == null ? ui.loading() : !S.alerts.length ? '<p class="an-muted text-sm">' + esc(t('mandi.noAlerts')) + '</p>' :
      '<ul class="an-list-plain flex flex-col gap-2">' + S.alerts.map(function (a) {
        return '<li class="an-card an-card-tight flex flex-wrap items-center justify-between gap-2"><span class="text-sm">' +
          esc(t('mandi.alertLine.' + a.direction, { crop: cname(a.commodity), amount: rs(a.price), where: a.market || a.state })) +
          '</span><button type="button" class="an-btn an-btn-sm" data-action="removeAlert" data-id="' + esc(a.id) + '">' + esc(t('mandi.delete')) + '</button></li>';
      }).join('') + '</ul>';
    return ui.card({ title: t('mandi.alertTitle', { crop: cname(S.commodity) }), subtitle: t('mandi.alertNote'), html: form }) +
      ui.card({ title: t('mandi.myAlerts'), cls: 'mt-3', html: list });
  }

  // ---------------- listings ----------------
  function listingCard(x) {
    var head = '<div class="flex flex-wrap items-center gap-1"><strong>' + esc(cname(x.commodity)) + '</strong>' +
      (x.sample ? ui.badge(t('mandi.sample'), 'warn') : '') + (x.mine ? ui.badge(t('mandi.yours'), 'info') : '') +
      (x.status === 'closed' ? ui.badge(t('mandi.closed'), 'neutral') : '') + '</div>';
    var body = '<p class="text-sm">' + esc(t('mandi.offer', { qty: U.formatNumber(x.quantity), amount: rs(x.price) })) + '</p>' +
      '<p class="an-muted text-xs">' + esc([x.sellerName, x.village, x.district, x.state].filter(Boolean).join(', ')) + ' · ' + esc(U.formatDate(x.createdAt)) + '</p>' +
      (x.note ? '<p class="text-xs mt-1">' + esc(x.note) + '</p>' : '') +
      (x.phone ? '<p class="text-xs mt-1">' + esc(t('mandi.phone')) + ': <a href="tel:' + esc(x.phone) + '">' + esc(x.phone) + '</a></p>' : '');
    var act = '';
    if (x.mine) {
      act = (x.interests && x.interests.length ? '<p class="text-xs mt-1"><strong>' + esc(t('mandi.buyers')) + ':</strong> ' +
        x.interests.map(function (i) { return esc(i.name + ' (' + i.phone + ')'); }).join(', ') + '</p>' : '') +
        (x.status === 'open' ? '<button type="button" class="an-btn an-btn-sm mt-2" data-action="closeListing" data-id="' + esc(x.id) + '">' + esc(t('mandi.close')) + '</button>' : '');
    } else if (!x.sample) {
      act = x.interested ? '<p class="text-xs mt-2">' + esc(t('mandi.sent')) + '</p>' :
        '<button type="button" class="an-btn an-btn-sm an-btn-primary mt-2" data-action="interest" data-id="' + esc(x.id) + '">' + esc(t('mandi.interest')) + '</button>';
    }
    return '<div class="an-card an-card-tight">' + head + body + act + '</div>';
  }
  function sellHtml() {
    var u = AN.store.getUser() || {}, farm = AN.shell.activeFarm() || {};
    var form = '<form data-action="addListing" data-on="submit" novalidate><div class="an-grid an-grid-3">' +
      input('md-quantity', t('mandi.quantity')) + input('md-price', t('mandi.asking')) +
      input('md-village', t('mandi.village'), { type: 'text', value: farm.village || u.village }) +
      input('md-district', t('mandi.district'), { type: 'text', value: farm.district || u.district }) +
      input('md-note', t('mandi.note'), { type: 'text', max: 300 }) + '</div>' +
      '<label class="flex items-start gap-2 text-sm mb-2"><input type="checkbox" name="showPhone" id="md-showPhone"> <span>' + esc(t('mandi.showPhone')) + '</span></label>' +
      '<button class="an-btn an-btn-primary" type="submit">' + ui.icon('plus') + esc(t('mandi.post')) + '</button></form>';
    var list = S.listings == null ? ui.loading() : !S.listings.length ? '<p class="an-muted text-sm">' + esc(t('mandi.noListings')) + '</p>' :
      '<div class="an-grid an-grid-3">' + S.listings.map(listingCard).join('') + '</div>';
    return '<div class="an-banner an-banner-sample" role="note">' + ui.icon('shield') + '<div>' + esc(t('mandi.safety')) + '</div></div>' +
      ui.card({ title: t('mandi.sellTitle', { crop: cname(S.commodity) }), subtitle: t('mandi.sellNote'), html: form }) +
      ui.card({ title: t('mandi.listings'), cls: 'mt-3', html: list });
  }

  // ---------------- page ----------------
  function paint() {
    var body = host.querySelector('#md-body');
    if (chart) { AN.charts.destroy(chart); chart = null; }
    host.querySelector('#md-tabs').innerHTML = TABS.map(function (k) {
      return '<button type="button" class="an-chip" data-action="tab" data-tab="' + k + '" aria-pressed="' + (S.tab === k) + '">' + esc(t('mandi.tab.' + k)) + '</button>';
    }).join('');
    if (S.tab === 'sell') { body.innerHTML = sellHtml(); return; }
    if (!S.prices) { body.innerHTML = S.error ? fv.errBox(S.error, 'retry') : ui.loading(t('mandi.loading')); return; }
    if (S.tab === 'alerts') { body.innerHTML = sourceBanner() + alertsHtml(); return; }
    body.innerHTML = sourceBanner() + (S.tab === 'calc' ? calcHtml() : ratesHtml());
    if (S.tab === 'calc') recalc(); else drawTrend();
  }

  function load() {
    var my = ++token, q = { commodity: S.commodity, state: S.state };
    S.prices = null; S.error = null; S.trend = []; S.district = '';
    S.calc.rows.forEach(function (r) { r.market = ''; });
    paint();
    return fv.call('mandi.prices', [q]).then(function (env) {
      if (dead || my !== token) return;
      if (!env.ok) { S.error = env; paint(); return; }
      S.prices = env.data;
      marketList().slice(0, S.calc.rows.length).forEach(function (r, i) { S.calc.rows[i].market = r.market; });
      paint();
      return fv.call('mandi.trend', [q]).then(function (tr) {
        if (dead || my !== token || !tr.ok) return;
        S.trend = tr.data;
        if (S.tab === 'rates') drawTrend();
      });
    });
  }
  function reload(kind) {
    return fv.call('mandi.' + kind, kind === 'listings' ? [{}] : []).then(function (env) {
      if (dead) return;
      S[kind] = env.ok ? env.data : [];
      if (!env.ok) ui.toast(env.error.message || t('common.errorGeneric'), 'error');
      if (S.tab === (kind === 'alerts' ? 'alerts' : 'sell')) paint();
    });
  }
  function done(env, kind, message) {
    if (dead) return;
    if (!env.ok) {
      if (!fv.fieldError(host, env.error.field, env.error.message)) ui.toast(env.error.message || t('common.errorGeneric'), 'error');
      return;
    }
    ui.toast(t(message), 'success');
    reload(kind);
  }

  AN.views.mandi = {
    render: function (el, params, query) {
      dead = false; host = el; query = query || {};
      var farm = AN.shell.activeFarm(), growing = farm && fv.activePlanting(farm);
      var wanted = [query.commodity, AN.store.get('mandiCommodity'), growing && growing.cropKey, 'onion'];
      var state = AN.store.get('mandiState', 'Maharashtra');
      S = { tab: TABS.indexOf(query.tab) >= 0 ? query.tab : 'rates', commodity: wanted.filter(function (k) { return k && commodity(k); })[0],
        state: ref().states.indexOf(state) >= 0 ? state : 'Maharashtra', district: '', prices: null, trend: [], alerts: null, listings: null,
        calc: { quantity: 10, commissionPct: 0, other: 0, rows: [{ market: '', transport: 0 }, { market: '', transport: 0 }, { market: '', transport: 0 }] } };
      var crops = ref().commodities.map(function (c) { return [c.key, AN.tName(c.name)]; })
        .sort(function (a, b) { return a[1].localeCompare(b[1], AN.i18n.locale()); });
      el.innerHTML = ui.pageHead({ title: t('mandi.title'), subtitle: t('mandi.subtitle') }) +
        '<div class="an-card an-card-tight mb-3"><div class="an-grid an-grid-2">' + select('md-commodity', t('mandi.crop'), crops, S.commodity, 'commodity') +
        select('md-state', t('mandi.state'), ref().states.map(function (s) { return [s, s]; }), S.state, 'state') + '</div></div>' +
        '<div class="an-chip-row mb-3" id="md-tabs"></div><div id="md-body"></div>';
      unbind = U.bindActions(el, {
        retry: function () { load(); },
        commodity: function (s) { S.commodity = s.value; AN.store.set('mandiCommodity', s.value); load(); },
        state: function (s) { S.state = s.value; AN.store.set('mandiState', s.value); load(); },
        tab: function (b) { S.tab = b.getAttribute('data-tab'); paint(); },
        district: function (s) { S.district = s.value; paint(); },
        calc: function () { recalc(); },
        addAlert: function (form, ev) {
          ev.preventDefault(); fv.clearErrors(el);
          var f = form.elements;
          fv.call('mandi.addAlert', [{ commodity: S.commodity, state: S.state, market: f.market.value, direction: f.direction.value, price: Number(f.price.value) }])
            .then(function (env) { done(env, 'alerts', 'mandi.alertSaved'); });
        },
        removeAlert: function (b) { fv.call('mandi.removeAlert', [b.getAttribute('data-id')]).then(function (env) { done(env, 'alerts', 'mandi.alertRemoved'); }); },
        addListing: function (form, ev) {
          ev.preventDefault(); fv.clearErrors(el);
          var f = form.elements;
          fv.call('mandi.addListing', [{ commodity: S.commodity, state: S.state, quantity: Number(f.quantity.value), price: Number(f.price.value),
            village: f.village.value, district: f.district.value, note: f.note.value, showPhone: f.showPhone.checked }])
            .then(function (env) { done(env, 'listings', 'mandi.posted'); });
        },
        closeListing: function (b) { fv.call('mandi.closeListing', [b.getAttribute('data-id')]).then(function (env) { done(env, 'listings', 'mandi.listingClosed'); }); },
        interest: function (b) {
          var id = b.getAttribute('data-id');
          ui.confirm(t('mandi.confirmInterest')).then(function (yes) {
            if (yes && !dead) fv.call('mandi.interest', [id]).then(function (env) { done(env, 'listings', 'mandi.sent'); });
          });
        }
      });
      reload('alerts');
      reload('listings');
      return load();
    },
    destroy: function () {
      dead = true; if (unbind) unbind(); unbind = null;
      if (chart) { AN.charts.destroy(chart); chart = null; }
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
