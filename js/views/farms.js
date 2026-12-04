/* AgroNex AI - farms list view + shared farmer-view helpers (AgroNex.fv), used by dashboard, farm-detail, advisor,
   health, etc. (they only use fv at render time, so script order does not matter).
   Data only via AgroNex.api.* Envelopes. All dynamic text is escaped. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui;
  function t(k, p) { return AN.i18n.t(k, p); }

  var SOILS = ['black', 'red', 'alluvial', 'sandy', 'loam', 'clay_loam'];
  var METHODS = ['drip', 'sprinkler', 'flood'];
  var fv = AN.fv = AN.fv || {};
  fv.SOILS = SOILS; fv.METHODS = METHODS;

  /* ---------- API access that never throws ---------- */
  function failEnv(code, msg) { return { ok: false, error: { code: code, message: msg || '' }, meta: {} }; }
  fv.call = function (path, args) {
    try {
      var parts = path.split('.'), ctx = AN.api, fn = AN.api;
      for (var i = 0; i < parts.length; i++) { ctx = fn; fn = fn && fn[parts[i]]; }
      if (typeof fn !== 'function') return Promise.resolve(failEnv('NETWORK', 'api.' + path + ' unavailable'));
      return Promise.resolve(fn.apply(ctx, args || [])).then(function (env) {
        return env && typeof env === 'object' && 'ok' in env ? env : failEnv('SERVER');
      }, function () { return failEnv('NETWORK'); });
    } catch (e) { return Promise.resolve(failEnv('NETWORK')); }
  };
  /** Array out of an Envelope data value ([] or {prop: []}). */
  fv.arr = function (data, prop) {
    if (Array.isArray(data)) return data;
    if (data && prop && Array.isArray(data[prop])) return data[prop];
    return [];
  };

  /* ---------- names and labels ---------- */
  fv.cropName = function (key) {
    var c = AN.data && AN.data.cropsCatalog && AN.data.cropsCatalog[key];
    return c ? AN.tName(c.name) : String(key == null ? '' : key);
  };
  fv.diseaseName = function (label) {
    var d = AN.data && AN.data.diseases && AN.data.diseases[label];
    if (d && d.name) return AN.tName(d.name);
    return String(label || '').replace(/___/g, ' - ').replace(/_/g, ' ').trim();
  };
  fv.cropOptions = function (selected) {
    var cat = (AN.data && AN.data.cropsCatalog) || {};
    var keys = Object.keys(cat).sort(function (a, b) { return fv.cropName(a).localeCompare(fv.cropName(b), AN.i18n.locale()); });
    return keys.map(function (k) { return { value: k, label: fv.cropName(k) }; });
  };
  fv.plantings = function (farm) { return (farm && farm.crops) || []; };
  fv.activePlanting = function (farm, id) {
    var list = fv.plantings(farm);
    return list.filter(function (c) { return c.id === id; })[0] ||
      list.filter(function (c) { return c.status === 'growing'; })[0] || list[0] || null;
  };
  fv.plantingLabel = function (c) { return fv.cropName(c.cropKey) + ' - ' + U.formatDate(c.sowingDate); };
  fv.statusTone = function (s) { return s === 'growing' ? 'ok' : s === 'planned' ? 'info' : 'neutral'; };

  /* ---------- decision text (items are {code,text,params}; translate dec.<kind>.<code> when available) ---------- */
  function prepParams(p, kind) {
    var o = {}, k;
    for (k in (p || {})) o[k] = p[k];
    if (o.classLabel) o.disease = fv.diseaseName(o.classLabel);
    if (o.cropKey) o.crop = fv.cropName(o.cropKey);
    if (o.code && kind === 'c') o.field = t('dec.m.' + o.code + '.field').toLowerCase();
    if (typeof o.when === 'string') {
      o.when = o.when === 'today' ? t('common.today') : o.when === 'tomorrow' ? t('common.tomorrow') :
        U.formatDate(o.when.replace(/^on /, ''));
    }
    if (typeof o.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.date)) o.date = U.formatDate(o.date);
    return o;
  }
  fv.tx = function (kind, item) {
    if (!item) return '';
    if (typeof item === 'string') return item;
    var key = 'dec.' + kind + '.' + item.code;
    if (item.code && AN.i18n.has(key)) return t(key, prepParams(item.params, kind));
    return item.text || '';
  };
  fv.recTitle = function (rec) {
    return AN.i18n.has(rec.titleKey) ? t(rec.titleKey, prepParams(rec.params, 't')) : rec.titleKey;
  };
  fv.priorityTone = function (p) { return p === 'high' ? 'bad' : p === 'medium' ? 'warn' : 'info'; };

  /* ---------- error helpers ---------- */
  fv.errBox = function (env, retryAction) { return ui.errorBox(env && env.error, retryAction ? { retryAction: retryAction } : null); };
  /** Show an Envelope error on a named form field (falls back to the banner slot). Returns true if placed on a field. */
  fv.fieldError = function (root, field, message) {
    var form = root.querySelector('form'), ctl = form && field ? form.elements[field] : null;
    if (!ctl || !ctl.parentNode) return false;
    ctl.setAttribute('aria-invalid', 'true');
    var d = document.createElement('div');
    d.className = 'an-field-error'; d.setAttribute('role', 'alert'); d.setAttribute('data-fm-err', '1');
    d.textContent = message;
    ctl.parentNode.appendChild(d);
    try { ctl.focus(); } catch (e) { /* ignore */ }
    return true;
  };
  fv.clearErrors = function (root) {
    Array.prototype.forEach.call(root.querySelectorAll('[data-fm-err]'), function (n) { n.parentNode.removeChild(n); });
    Array.prototype.forEach.call(root.querySelectorAll('[aria-invalid]'), function (n) { n.removeAttribute('aria-invalid'); });
    var b = root.querySelector('#fm-form-banner'); if (b) b.innerHTML = '';
  };
  /** Place a failed envelope on its field (VALIDATION) or in the banner (everything else). */
  fv.showFailure = function (root, env) {
    var err = env.error || {};
    var msg = ui.errorMessage(err);
    if (err.code === 'VALIDATION' && err.field && fv.fieldError(root, err.field, msg)) return;
    var b = root.querySelector('#fm-form-banner');
    if (b) b.innerHTML = ui.errorBox(msg + (err.code === 'NETWORK' ? ' ' + t('fm.retryHint') : ''));
  };

  /* ---------- farm form (modal) ---------- */
  function num(v) { var s = String(v == null ? '' : v).trim().replace(',', '.'); return s === '' ? NaN : Number(s); }
  function two(n) { return n < 10 ? '0' + n : '' + n; }

  fv.farmFormHtml = function (f) {
    f = f || {};
    if (!f.id) { // new farm: prefill the default location (editable, and "Use my location" replaces it)
      var L = (AN.config && AN.config.DEFAULT_LOCATION) || {};
      f = Object.assign({ village: L.village, district: L.district, lat: L.lat, lon: L.lon }, f);
    }
    var st = f.soilTest || {};
    var grid = function (a, b) { return '<div style="display:grid;grid-template-columns:1fr 1fr;gap:.75rem">' + a + b + '</div>'; };
    return '<form id="fm-farm-form" novalidate><div id="fm-form-banner"></div>' +
      ui.formField({ name: 'name', label: t('farms.name'), value: f.name, required: true }) +
      grid(ui.formField({ name: 'village', label: t('farms.village'), value: f.village }),
        ui.formField({ name: 'district', label: t('farms.district'), value: f.district })) +
      grid(ui.formField({ name: 'lat', label: t('farms.lat'), type: 'number', step: 'any', value: f.lat, required: true }),
        ui.formField({ name: 'lon', label: t('farms.lon'), type: 'number', step: 'any', value: f.lon, required: true })) +
      '<div class="mb-3"><button type="button" class="an-btn an-btn-sm" data-geo="1">' + ui.icon('farm') + '<span>' + esc(t('fm.useMyLocation')) + '</span></button>' +
      ' <span class="an-muted text-xs" id="fm-geo-note"></span></div>' +
      grid(ui.formField({ name: 'areaAcres', label: t('farms.area'), type: 'number', step: 'any', min: 0, value: f.areaAcres, required: true }),
        ui.formField({ name: 'waterSource', label: t('farms.waterSource'), value: f.waterSource })) +
      grid(ui.formField({ name: 'soilType', label: t('farms.soilType'), type: 'select', value: f.soilType || 'loam',
        options: SOILS.map(function (k) { return { value: k, label: t('farms.soil.' + k) }; }) }),
        ui.formField({ name: 'irrigationMethod', label: t('farms.irrigationMethod'), type: 'select', value: f.irrigationMethod || 'flood',
          options: METHODS.map(function (k) { return { value: k, label: t('farms.method.' + k) }; }) })) +
      '<fieldset class="an-card" style="padding:.75rem"><legend class="an-section-title" style="margin:0 .25rem">' + esc(t('farms.soilTest') + ' (' + t('common.optional') + ')') + '</legend>' +
      '<p class="an-muted text-xs mb-2">' + esc(t('fm.soilTestAllOrNone')) + '</p>' +
      grid(ui.formField({ name: 'soilTest.N', label: t('farms.nitrogen'), type: 'number', step: 'any', min: 0, value: st.N }),
        ui.formField({ name: 'soilTest.P', label: t('farms.phosphorus'), type: 'number', step: 'any', min: 0, value: st.P })) +
      grid(ui.formField({ name: 'soilTest.K', label: t('farms.potassium'), type: 'number', step: 'any', min: 0, value: st.K }),
        ui.formField({ name: 'soilTest.ph', label: t('farms.ph'), type: 'number', step: 'any', min: 0, max: 14, value: st.ph })) +
      ui.formField({ name: 'soilTest.testedOn', label: t('farms.testedOn'), type: 'date', value: st.testedOn }) +
      '</fieldset></form>';
  };

  /** Read + validate the farm form. Returns {payload} or {field, message}. */
  fv.readFarmForm = function (form) {
    var d = U.formData(form), out = {};
    function bad(field, key) { return { field: field, message: t(key || 'fm.err.number') }; }
    if (!String(d.name || '').trim()) return bad('name', 'fm.err.required');
    out.name = String(d.name).trim();
    out.village = String(d.village || '').trim();
    out.district = String(d.district || '').trim();
    var lat = num(d.lat), lon = num(d.lon), area = num(d.areaAcres);
    if (isNaN(lat) || lat < -90 || lat > 90) return bad('lat', 'fm.err.lat');
    if (isNaN(lon) || lon < -180 || lon > 180) return bad('lon', 'fm.err.lon');
    if (isNaN(area) || area <= 0) return bad('areaAcres', 'fm.err.positive');
    out.lat = lat; out.lon = lon; out.areaAcres = area;
    out.waterSource = String(d.waterSource || '').trim();
    out.soilType = d.soilType; out.irrigationMethod = d.irrigationMethod;
    var keys = ['N', 'P', 'K', 'ph'], filled = keys.filter(function (k) { return String(d['soilTest.' + k] || '').trim() !== ''; });
    if (!filled.length) out.soilTest = null;
    else {
      var st = {};
      for (var i = 0; i < keys.length; i++) {
        var v = num(d['soilTest.' + keys[i]]);
        if (isNaN(v) || v < 0 || (keys[i] === 'ph' && v > 14)) return bad('soilTest.' + keys[i], keys[i] === 'ph' ? 'fm.err.ph' : 'fm.err.number');
        st[keys[i]] = v;
      }
      var now = new Date();
      st.testedOn = d['soilTest.testedOn'] || (now.getFullYear() + '-' + two(now.getMonth() + 1) + '-' + two(now.getDate()));
      out.soilTest = st;
    }
    return { payload: out };
  };

  function geolocate(root) {
    var note = root.querySelector('#fm-geo-note');
    if (!g.navigator || !g.navigator.geolocation) { if (note) note.textContent = t('fm.geoUnavailable'); return; }
    if (note) note.textContent = t('common.loading');
    g.navigator.geolocation.getCurrentPosition(function (pos) {
      var form = root.querySelector('form');
      if (form) {
        form.elements.lat.value = Math.round(pos.coords.latitude * 10000) / 10000;
        form.elements.lon.value = Math.round(pos.coords.longitude * 10000) / 10000;
      }
      if (note) note.textContent = '';
    }, function () { if (note) note.textContent = t('fm.geoUnavailable'); }, { timeout: 8000, maximumAge: 600000 });
  }

  /** Open the create/edit farm modal. onSaved(farm) is called after a successful save. */
  fv.farmModal = function (farm, onSaved) {
    var m = ui.modal({
      title: t(farm ? 'farms.edit' : 'farms.add'), html: fv.farmFormHtml(farm),
      actions: [{ label: t('common.cancel'), action: 'cancel' }, { label: t('common.save'), action: 'save', primary: true }],
      onAction: function (id, api) {
        if (id !== 'save') { api.close(); return; }
        var root = api.el, btn = root.querySelector('[data-modal-action="save"]');
        fv.clearErrors(root);
        var r = fv.readFarmForm(root.querySelector('form'));
        if (!r.payload) { fv.fieldError(root, r.field, r.message); return; }
        if (btn) btn.disabled = true;
        fv.call(farm ? 'farms.update' : 'farms.create', farm ? [farm.id, r.payload] : [r.payload]).then(function (env) {
          if (btn) btn.disabled = false;
          if (!env.ok) { fv.showFailure(root, env); return; }
          api.close();
          ui.toast(t('farms.saved'), 'success');
          if (!farm && env.data && env.data.id && !AN.store.getActiveFarmId()) AN.store.setActiveFarmId(env.data.id);
          if (onSaved) onSaved(env.data);
        });
      }
    });
    m.el.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-geo]')) geolocate(m.el);
    });
    return m;
  };

  /* ---------- farms list view ---------- */
  var unbind = null, dead = false, host = null;

  function cardHtml(f, activeId) {
    var crops = f.crops || [], active = f.id === activeId;
    var body = '<p class="an-muted text-sm">' + esc([f.village, f.district].filter(Boolean).join(', ') || t('common.notAvailable')) + '</p>' +
      '<div class="flex flex-wrap gap-2 my-2">' +
      ui.badge(U.formatNumber(f.areaAcres) + ' ' + t('common.acres'), 'neutral') +
      ui.badge(t('farms.soil.' + f.soilType), 'neutral') + ui.badge(t('farms.method.' + f.irrigationMethod), 'neutral') +
      ui.badge(f.soilTest ? t('farms.soilTest') : t('farms.soilTestNone'), f.soilTest ? 'ok' : 'warn') + '</div>' +
      '<p class="text-sm">' + esc(t('farms.crops')) + ': ' + (crops.length ? esc(crops.map(function (c) { return fv.cropName(c.cropKey); }).join(', ')) : '<span class="an-muted">' + esc(t('farms.noCrops')) + '</span>') + '</p>';
    var foot = '<div class="flex flex-wrap gap-2"><a class="an-btn an-btn-primary an-btn-sm" href="#/farms/' + esc(encodeURIComponent(f.id)) + '">' + esc(t('farms.open')) + '</a>' +
      (active ? '' : '<button type="button" class="an-btn an-btn-sm" data-action="activate" data-id="' + esc(f.id) + '">' + esc(t('fm.setActive')) + '</button>') +
      '<button type="button" class="an-btn an-btn-sm" data-action="editFarm" data-id="' + esc(f.id) + '">' + esc(t('common.edit')) + '</button>' +
      '<button type="button" class="an-btn an-btn-sm an-btn-danger" data-action="deleteFarm" data-id="' + esc(f.id) + '">' + esc(t('common.delete')) + '</button></div>';
    return ui.card({ title: f.name, subtitle: f.waterSource ? t('farms.waterSource') + ': ' + f.waterSource : '', html: body, footerHtml: foot,
      actionsHtml: active ? ui.badge(t('fm.activeBadge'), 'ok') : '' });
  }

  fv.farmsListHtml = function (farms, activeId) {
    if (!farms.length) {
      return ui.emptyState({ icon: 'farm', title: t('farms.empty'), text: t('farms.emptyText'),
        actionHtml: '<button type="button" class="an-btn an-btn-primary" data-action="addFarm">' + esc(t('farms.add')) + '</button>' });
    }
    return '<div class="an-grid an-grid-3">' + farms.map(function (f) { return cardHtml(f, activeId); }).join('') + '</div>';
  };

  var farms = [];
  function load() {
    var box = host.querySelector('#fm-farms-body');
    box.innerHTML = ui.loading();
    return fv.call('farms.list').then(function (env) {
      if (dead) return;
      if (!env.ok) { box.innerHTML = fv.errBox(env, 'retry'); return; }
      farms = fv.arr(env.data);
      box.innerHTML = fv.farmsListHtml(farms, AN.store.getActiveFarmId());
    });
  }

  AN.views.farms = {
    render: function (el) {
      dead = false; host = el;
      el.innerHTML = '<div class="flex flex-wrap items-center justify-between gap-2 mb-4"><div><h1 tabindex="-1">' + esc(t('farms.title')) + '</h1>' +
        '<p class="an-muted">' + esc(t('farms.subtitle')) + '</p></div>' +
        '<button type="button" class="an-btn an-btn-primary" data-action="addFarm">' + ui.icon('plus') + '<span>' + esc(t('farms.add')) + '</span></button></div>' +
        '<div id="fm-farms-body"></div>';
      unbind = U.bindActions(el, {
        retry: function () { load(); },
        addFarm: function () { fv.farmModal(null, function () { load(); }); },
        editFarm: function (b) {
          var f = farms.filter(function (x) { return x.id === b.getAttribute('data-id'); })[0];
          if (f) fv.farmModal(f, function () { load(); });
        },
        activate: function (b) { AN.store.setActiveFarmId(b.getAttribute('data-id')); load(); AN.shell.renderTopbar(); },
        deleteFarm: function (b) {
          var id = b.getAttribute('data-id');
          ui.confirm(t('farms.deleteConfirm'), { danger: true, okLabel: t('common.delete') }).then(function (ok) {
            if (!ok) return;
            fv.call('farms.remove', [id]).then(function (env) {
              if (!env.ok) { ui.toast(ui.errorMessage(env.error), 'error'); return; }
              ui.toast(t('farms.deleted'), 'success');
              load();
            });
          });
        }
      });
      return load();
    },
    destroy: function () { dead = true; if (unbind) unbind(); unbind = null; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
