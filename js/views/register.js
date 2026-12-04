/* AgroNex AI - registration view. Client checks mirror the backend (name >= 2, phone 10 digits, password >= 6);
   server-side field errors (error.field) are shown next to the matching input. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui;
  function t(k, p) { return AN.i18n.t(k, p); }

  var unbind = null;
  var FIELDS = ['name', 'phone', 'password', 'village', 'district', 'state', 'preferredLang'];

  function fieldMsg(field, e) {
    // translated messages for known fields; server text only for unknown ones
    if (field === 'phone') return /already/i.test(e && e.message || '') ? t('auth.phoneTaken') : t('auth.phoneInvalid');
    if (field === 'password') return t('auth.passwordShort');
    if (field === 'name') return t('auth.nameTooShort');
    return (e && e.message) || t('common.errorValidation');
  }

  var V = AN.views.register = {
    render: function (el, params, query) {
      query = query || {};
      var next = AN.router.safeNext(query.next), busy = false;

      function form(vals, errs, top) {
        vals = vals || {}; errs = errs || {};
        var lang = vals.preferredLang || AN.i18n.getLang();
        return (top ? '<div class="mb-3">' + top + '</div>' : '') + '<form data-action="register" novalidate>' +
          ui.formField({ id: 'reg_name', name: 'name', label: t('auth.name'), value: vals.name || '', required: true, error: errs.name, autocomplete: 'name' }) +
          ui.formField({ id: 'reg_phone', name: 'phone', label: t('auth.phone'), type: 'tel', value: vals.phone || '', placeholder: t('auth.phonePlaceholder'), hint: t('auth.phoneHint'),
            required: true, error: errs.phone, autocomplete: 'tel-national', attrs: 'inputmode="numeric" maxlength="10"' }) +
          ui.formField({ id: 'reg_password', name: 'password', label: t('auth.password'), type: 'password', value: '', hint: t('auth.passwordHint'), required: true,
            error: errs.password, autocomplete: 'new-password' }) +
          '<div class="an-grid an-grid-2">' +
            ui.formField({ id: 'reg_village', name: 'village', label: t('auth.village'), value: vals.village || '', error: errs.village }) +
            ui.formField({ id: 'reg_district', name: 'district', label: t('auth.district'), value: vals.district || '', error: errs.district }) +
          '</div>' +
          ui.formField({ id: 'reg_state', name: 'state', label: t('auth.state'), value: vals.state || '', error: errs.state }) +
          ui.formField({ id: 'reg_lang', name: 'preferredLang', label: t('auth.preferredLang'), type: 'select', value: lang, error: errs.preferredLang,
            options: AN.config.LANGS.map(function (l) { return { value: l.code, label: l.name }; }) }) +
          '<button type="submit" class="an-btn an-btn-primary w-full mt-2" id="reg_submit">' + esc(t('auth.registerBtn')) + '</button></form>';
      }
      function paint(vals, errs, top) {
        el.innerHTML = '<div class="an-auth">' + ui.authAside() + '<section class="an-card"><h1 class="text-2xl font-bold mb-1" tabindex="-1">' + esc(t('auth.registerTitle')) + '</h1>' +
          '<p class="an-muted mb-4">' + esc(t('auth.registerSubtitle')) + '</p>' + form(vals, errs, top) +
          '<p class="mt-4 text-sm">' + esc(t('auth.haveAccount')) + ' <a href="#/login' + (next ? '?next=' + encodeURIComponent(next) : '') + '">' + esc(t('auth.loginLink')) + '</a></p></section></div>';
      }
      function focusFirstError(errs) {
        for (var i = 0; i < FIELDS.length; i++) {
          if (errs[FIELDS[i]]) {
            var id = FIELDS[i] === 'preferredLang' ? 'reg_lang' : 'reg_' + FIELDS[i];
            var f = el.querySelector('#' + id); if (f) f.focus(); return;
          }
        }
      }
      paint();

      function submit(formEl) {
        if (busy) return;
        var d = U.formData(formEl), errs = {};
        d.name = String(d.name || '').trim(); d.phone = String(d.phone || '').trim();
        if (d.name.length < 2) errs.name = t('auth.nameTooShort');
        if (!/^\d{10}$/.test(d.phone)) errs.phone = t('auth.phoneInvalid');
        if (String(d.password || '').length < 6) errs.password = t('auth.passwordShort');
        var keep = Object.assign({}, d); delete keep.password;
        if (Object.keys(errs).length) { paint(keep, errs); focusFirstError(errs); return; }
        busy = true;
        var btn = el.querySelector('#reg_submit');
        if (btn) { btn.disabled = true; btn.textContent = t('auth.creating'); }
        AN.api.auth.register(d).then(function (env) {
          busy = false;
          if (!el.isConnected) return;
          if (env.ok) {
            ui.toast(t('auth.accountCreated', { name: env.data.user.name }), 'success');
            AN.router.navigate(next || AN.config.DEFAULT_ROUTE, { replace: true });
            return;
          }
          var e = env.error, fe = {}, top = '';
          if (e.code === 'VALIDATION' && e.field && FIELDS.indexOf(e.field) >= 0) fe[e.field] = fieldMsg(e.field, e);
          else top = ui.errorBox(e, { retryAction: 'retry' });
          paint(keep, fe, top);
          focusFirstError(fe);
        });
      }

      if (unbind) unbind();
      unbind = U.bindActions(el, {
        register: function (f) { submit(f); },
        retry: function () { var f = el.querySelector('form'); if (f) submit(f); }
      });
    },
    destroy: function () { if (unbind) { unbind(); unbind = null; } }
  };
})(typeof window !== 'undefined' ? window : globalThis);
