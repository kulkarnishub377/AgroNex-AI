/* AgroNex AI v4 - Compact farm detail with quick-simulate links and one-tap irrigation logging. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui, fv = AN.fv;
  function t(k, p) { return AN.i18n.t(k, p); }

  var unbind = null, dead = false, host = null, farmId = null, farm = null;
  var STATUSES = ['growing', 'planned', 'harvested'];

  function cropFormHtml(c) {
    c = c || {};
    var grid = function (a, b) { return '<div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem">' + a + b + '</div>'; };
    return '<form id="fm-crop-form" novalidate><div id="fm-form-banner"></div>' +
      ui.formField({ name: 'cropKey', label: t('farms.crop'), type: 'select', value: c.cropKey || 'tomato', required: true, options: fv.cropOptions() }) +
      grid(ui.formField({ name: 'variety', label: t('farms.variety') + ' (' + t('common.optional') + ')', value: c.variety }),
        ui.formField({ name: 'areaAcres', label: t('farms.cropArea'), type: 'number', step: 'any', min: 0, value: c.areaAcres != null ? c.areaAcres : (farm && farm.areaAcres), required: true })) +
      grid(ui.formField({ name: 'sowingDate', label: t('farms.sowingDate'), type: 'date', value: c.sowingDate || U.isoDate(), required: true }),
        ui.formField({ name: 'status', label: t('common.status'), type: 'select', value: c.status || 'growing',
          options: STATUSES.map(function (s) { return { value: s, label: t('farms.status.' + s) }; }) })) +
      grid(ui.formField({ name: 'lastIrrigationDate', label: t('farms.lastIrrigation') + ' (' + t('common.optional') + ')', type: 'date', value: c.lastIrrigationDate }),
        ui.formField({ name: 'soilMoisturePct', label: t('farms.soilMoisture') + ' (' + t('common.optional') + ')', type: 'number', step: 'any', min: 0, max: 100, value: c.soilMoisturePct })) +
      '</form>';
  }

  function readCrop(form) {
    var d = U.formData(form), out = {};
    function bad(field, key) { return { field: field, message: t(key) }; }
    if (!d.cropKey) return bad('cropKey', 'fm.err.required');
    out.cropKey = d.cropKey;
    out.variety = String(d.variety || '').trim() || null;
    var area = Number(String(d.areaAcres).replace(',', '.'));
    if (String(d.areaAcres).trim() === '' || isNaN(area) || area <= 0) return bad('areaAcres', 'fm.err.positive');
    out.areaAcres = area;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.sowingDate || '')) return bad('sowingDate', 'fm.err.date');
    out.sowingDate = d.sowingDate;
    out.status = d.status || 'growing';
    out.lastIrrigationDate = d.lastIrrigationDate || null;
    var m = String(d.soilMoisturePct == null ? '' : d.soilMoisturePct).trim();
    if (m === '') out.soilMoisturePct = null;
    else {
      var mv = Number(m.replace(',', '.'));
      if (isNaN(mv) || mv < 0 || mv > 100) return bad('soilMoisturePct', 'fm.err.percent');
      out.soilMoisturePct = mv;
    }
    return { payload: out };
  }

  function cropModal(crop) {
    ui.modal({
      title: t(crop ? 'farms.editCrop' : 'farms.addCrop'), html: cropFormHtml(crop),
      actions: [{ label: t('common.cancel'), action: 'cancel' }, { label: t('common.save'), action: 'save', primary: true }],
      onAction: function (id, api) {
        if (id !== 'save') { api.close(); return; }
        var root = api.el, btn = root.querySelector('[data-modal-action="save"]');
        fv.clearErrors(root);
        var r = readCrop(root.querySelector('form'));
        if (!r.payload) { fv.fieldError(root, r.field, r.message); return; }
        if (btn) btn.disabled = true;
        fv.call(crop ? 'farms.updateCrop' : 'farms.addCrop', crop ? [farmId, crop.id, r.payload] : [farmId, r.payload]).then(function (env) {
          if (btn) btn.disabled = false;
          if (!env.ok) { fv.showFailure(root, env); return; }
          api.close();
          ui.toast(t('farms.cropSaved'), 'success');
          load();
        });
      }
    });
  }

  function infoRow(label, value) {
    return '<div><div class="an-muted text-xs">' + esc(label) + '</div><div class="text-sm font-semibold">' + esc(value) + '</div></div>';
  }

  function paint() {
    var f = farm, crops = f.crops || [], st = f.soilTest;
    var summary = '<div class="an-grid an-grid-3">' +
      infoRow(t('farms.location'), [f.village, f.district].filter(Boolean).join(', ') + ' (' + U.formatNumber(f.lat, { maximumFractionDigits: 3 }) + ', ' + U.formatNumber(f.lon, { maximumFractionDigits: 3 }) + ')') +
      infoRow(t('farms.area'), U.formatNumber(f.areaAcres) + ' ' + t('common.acres')) +
      infoRow(t('farms.soilType'), t('farms.soil.' + f.soilType)) +
      infoRow(t('farms.irrigationMethod'), t('farms.method.' + f.irrigationMethod)) +
      infoRow(t('farms.waterSource'), f.waterSource || t('common.notAvailable')) + '</div>';
    var soil = st ? '<div class="an-grid an-grid-4">' + infoRow(t('farms.nitrogen'), st.N) + infoRow(t('farms.phosphorus'), st.P) +
      infoRow(t('farms.potassium'), st.K) + infoRow(t('farms.ph'), st.ph) + infoRow(t('farms.testedOn'), U.formatDate(st.testedOn)) + '</div>'
      : '<p class="an-muted text-sm">' + esc(t('farms.soilTestNone')) + '</p>';
    var table = ui.table({
      emptyText: t('farms.noCrops'), caption: t('farms.crops'), rows: crops,
      columns: [
        { key: 'cropKey', label: t('farms.crop'), render: function (c) { return '<strong>' + esc(fv.cropName(c.cropKey)) + '</strong>' + (c.variety ? '<div class="an-muted text-xs">' + esc(c.variety) + '</div>' : ''); } },
        { key: 'areaAcres', label: t('farms.cropArea'), align: 'right', render: function (c) { return esc(U.formatNumber(c.areaAcres)); } },
        { key: 'sowingDate', label: t('farms.sowingDate'), render: function (c) { return esc(U.formatDate(c.sowingDate)); } },
        { key: 'status', label: t('common.status'), render: function (c) { return ui.badge(t('farms.status.' + c.status), fv.statusTone(c.status)); } },
        { key: 'lastIrrigationDate', label: t('farms.lastIrrigation'), render: function (c) { return esc(c.lastIrrigationDate ? U.formatDate(c.lastIrrigationDate) : '–'); } },
        { key: 'soilMoisturePct', label: t('farms.soilMoisture'), align: 'right', render: function (c) { return esc(c.soilMoisturePct != null ? U.formatNumber(c.soilMoisturePct) + '%' : '–'); } },
        { key: 'id', label: t('common.actions'), render: function (c) {
          return '<div class="flex flex-wrap gap-1">' +
            '<a class="an-btn an-btn-sm an-btn-soft" href="#/irrigation?planting=' + esc(encodeURIComponent(c.id)) + '">' + esc(t('v4.bn.water')) + '</a>' +
            '<button type="button" class="an-btn an-btn-sm" data-action="waterToday" data-id="' + esc(c.id) + '">' + esc(t('v4.health.logWater')) + '</button>' +
            '<button type="button" class="an-btn an-btn-sm" data-action="editCrop" data-id="' + esc(c.id) + '">' + esc(t('common.edit')) + '</button>' +
            '<button type="button" class="an-btn an-btn-sm an-btn-danger" data-action="deleteCrop" data-id="' + esc(c.id) + '">' + esc(t('common.delete')) + '</button></div>';
        } }
      ]
    });
    host.innerHTML = '<div class="mb-2"><a class="text-xs font-semibold" href="#/farms">&larr; ' + esc(t('nav.farms')) + '</a></div>' +
      ui.pageHead({
        title: f.name,
        actionsHtml: '<a class="an-btn an-btn-sm" href="#/calendar">' + ui.icon('calendar') + esc(t('nav.calendar')) + '</a>' +
          '<a class="an-btn an-btn-sm" href="#/irrigation">' + ui.icon('drop') + esc(t('v4.farms.quickSim')) + '</a>' +
          '<a class="an-btn an-btn-sm" href="#/advisor">' + ui.icon('bulb') + esc(t('nav.advisor')) + '</a>' +
          '<button type="button" class="an-btn an-btn-sm an-btn-primary" data-action="editFarm">' + esc(t('farms.edit')) + '</button>'
      }) +
      '<div class="an-grid an-grid-2 mb-3">' + ui.card({ title: t('farms.title'), html: summary }) + ui.card({ title: t('farms.soilTest'), html: soil }) + '</div>' +
      ui.card({ title: t('farms.crops'), html: table,
        actionsHtml: '<button type="button" class="an-btn an-btn-sm an-btn-primary" data-action="addCrop">' + ui.icon('plus') + esc(t('farms.addCrop')) + '</button>' });
  }

  function load() {
    host.innerHTML = ui.loading();
    return fv.call('farms.get', [farmId]).then(function (env) {
      if (dead) return;
      if (!env.ok) {
        var nf = env.error && env.error.code === 'NOT_FOUND';
        host.innerHTML = '<h1 tabindex="-1" class="sr-only">' + esc(t('farms.title')) + '</h1>' +
          (nf ? ui.emptyState({ icon: 'farm', title: t('common.errorNotFound'), actionHtml: '<a class="an-btn" href="#/farms">' + esc(t('nav.farms')) + '</a>' })
            : fv.errBox(env, 'retry'));
        return;
      }
      farm = env.data;
      AN.store.setActiveFarmId(farm.id);
      AN.shell.render();
      paint();
    });
  }

  AN.views['farm-detail'] = {
    render: function (el, params) {
      dead = false; host = el; farmId = params.id; farm = null;
      unbind = U.bindActions(el, {
        retry: function () { load(); },
        editFarm: function () { fv.farmModal(farm, function () { load(); }); },
        addCrop: function () { cropModal(null); },
        waterToday: function (b) {
          var id = b.getAttribute('data-id');
          b.disabled = true;
          fv.call('farms.updateCrop', [farmId, id, { lastIrrigationDate: U.isoDate() }]).then(function (env) {
            if (!env.ok) { b.disabled = false; ui.toast(ui.errorMessage(env.error), 'error'); return; }
            ui.toast(t('v4.health.waterLogged'), 'success');
            load();
          });
        },
        editCrop: function (b) {
          var c = (farm.crops || []).filter(function (x) { return x.id === b.getAttribute('data-id'); })[0];
          if (c) cropModal(c);
        },
        deleteCrop: function (b) {
          var id = b.getAttribute('data-id');
          ui.confirm(t('farms.deleteCropConfirm'), { danger: true, okLabel: t('common.delete') }).then(function (ok) {
            if (!ok) return;
            fv.call('farms.removeCrop', [farmId, id]).then(function (env) {
              if (!env.ok) { ui.toast(ui.errorMessage(env.error), 'error'); return; }
              ui.toast(t('farms.cropDeleted'), 'success');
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
