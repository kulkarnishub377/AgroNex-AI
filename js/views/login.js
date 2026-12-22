/* AgroNex AI v4 - Compact sign-in view with password visibility toggle and one-click demo accounts. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, U = AN.util, esc = U.escapeHtml, ui = AN.ui;
  function t(k, p) { return AN.i18n.t(k, p); }

  var unbind = null, offMode = null;
  function isDemo() { return AN.http.dataMode() !== 'remote'; }

  function demoHtml() {
    if (!isDemo()) {
      return '<div class="an-banner an-banner-ok mt-3">' + ui.icon('server') + '<span>' + esc(t('auth.backendLogin')) + '</span></div>';
    }
    var accts = (AN.config.DEMO_ACCOUNTS || []).map(function (a) {
      var label = t(a.role === 'admin' ? 'auth.demoAdmin' : 'auth.demoFarmer');
      return '<button type="button" class="an-auth-demo-card" data-action="fillDemo" data-phone="' + esc(a.phone) + '" data-password="' + esc(a.password) + '" aria-label="' + esc(t('auth.demoFill', { label: label })) + '">' +
        '<span class="an-qa-ico ' + (a.role === 'admin' ? 'an-qa-amber' : 'an-qa-green') + '">' + ui.icon(a.role === 'admin' ? 'shield' : 'user') + '</span>' +
        '<span><strong>' + esc(label) + '</strong><small class="an-mono">' + esc(a.phone) + '</small></span></button>';
    }).join('');
    return '<div class="mt-3"><div class="an-section-title" style="margin-top:0">' + esc(t('auth.demoTitle')) + '</div>' +
      '<p class="an-muted text-xs">' + esc(t('auth.demoHint')) + '</p>' +
      '<div class="an-auth-demo-grid">' + accts + '</div>' +
      '<div class="an-banner an-banner-sample mt-2" style="margin-bottom:0">' + ui.icon('info') + '<span class="text-xs">' + esc(t('auth.demoInsecure')) + '</span></div></div>';
  }

  function formHtml(vals, errs, topError) {
    vals = vals || {}; errs = errs || {};
    return (topError ? '<div class="mb-2">' + topError + '</div>' : '') +
      '<form data-action="login" novalidate autocomplete="on">' +
      ui.formField({ id: 'login_phone', name: 'phone', label: t('auth.phone'), type: 'tel', value: vals.phone || '', placeholder: t('auth.phonePlaceholder'),
        required: true, error: errs.phone, autocomplete: 'username', attrs: 'inputmode="numeric" maxlength="10"' }) +
      ui.formField({ id: 'login_password', name: 'password', label: t('auth.password'), type: 'password', value: '', required: true,
        error: errs.password, autocomplete: 'current-password', togglePassword: true }) +
      '<button type="submit" class="an-btn an-btn-primary w-full mt-2" id="login_submit">' + esc(t('auth.loginBtn')) + '</button></form>';
  }

  AN.views.login = {
    render: function (el, params, query) {
      query = query || {};
      var next = AN.router.safeNext(query.next), busy = false;

      function paint(vals, errs, topError) {
        el.innerHTML = '<div class="an-auth-wrap">' + ui.authAside() +
          '<section class="an-auth-body"><h1 tabindex="-1">' + esc(t('auth.loginTitle')) + '</h1>' +
          '<p class="an-muted text-sm mb-3">' + esc(t('auth.loginSubtitle')) + '</p>' +
          (next ? '<div class="an-banner an-banner-info mb-2">' + ui.icon('info') + '<span>' + esc(t('auth.nextHint')) + '</span></div>' : '') +
          '<div id="login_form">' + formHtml(vals, errs, topError) + '</div>' +
          '<div id="login_demo">' + demoHtml() + '</div>' +
          '<p class="mt-3 text-sm an-muted">' + esc(t('auth.noAccount')) + ' <a class="font-semibold" href="#/register' + (next ? '?next=' + encodeURIComponent(next) : '') + '">' + esc(t('auth.registerLink')) + '</a></p></section></div>';
      }
      paint();

      function focusFirst(errs) {
        var f = el.querySelector('#' + (errs.phone ? 'login_phone' : 'login_password'));
        if (f) f.focus();
      }

      function submit(form) {
        if (busy) return;
        var d = U.formData(form), errs = {};
        d.phone = String(d.phone || '').trim();
        if (!/^\d{10}$/.test(d.phone)) errs.phone = t('auth.phoneInvalid');
        if (!d.password) errs.password = t('auth.passwordShort');
        if (errs.phone || errs.password) { paint({ phone: d.phone }, errs); focusFirst(errs); return; }
        busy = true;
        var btn = el.querySelector('#login_submit');
        if (btn) { btn.disabled = true; btn.textContent = t('auth.signingIn'); }
        AN.api.auth.login({ phone: d.phone, password: d.password }).then(function (env) {
          busy = false;
          if (!el.isConnected) return;
          if (env.ok) {
            ui.toast(t('auth.welcomeBack', { name: env.data.user.name }), 'success');
            AN.router.navigate(next || AN.config.DEFAULT_ROUTE, { replace: true });
            return;
          }
          var e = env.error, fe = {}, top = '';
          if (e.code === 'AUTH') top = ui.errorBox(t('auth.invalidCreds'));
          else if (e.code === 'VALIDATION' && e.field === 'phone') fe.phone = t('auth.phoneInvalid');
          else if (e.code === 'VALIDATION' && e.field === 'password') fe.password = t('auth.passwordShort');
          else top = ui.errorBox(e, e.code === 'RATE_LIMIT' ? null : { retryAction: 'retry' });
          paint({ phone: d.phone }, fe, top);
          focusFirst(fe);
        });
      }

      if (unbind) unbind();
      unbind = U.bindActions(el, {
        login: function (form) { submit(form); },
        fillDemo: function (btn) {
          var p = el.querySelector('#login_phone'), w = el.querySelector('#login_password');
          if (p) p.value = btn.getAttribute('data-phone');
          if (w) { w.value = btn.getAttribute('data-password'); w.focus(); }
        },
        retry: function () { var f = el.querySelector('form'); if (f) submit(f); }
      });
      if (offMode) offMode();
      offMode = AN.events.on('backend:mode', function () {
        var d = el.querySelector('#login_demo');
        if (d) d.innerHTML = demoHtml();
      });
    },
    destroy: function () {
      if (unbind) { unbind(); unbind = null; }
      if (offMode) { offMode(); offMode = null; }
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
