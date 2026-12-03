/* AgroNex AI - 404 view. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, esc = AN.util.escapeHtml;

  AN.views.notfound = {
    render: function (el) {
      var t = AN.i18n.t, loggedIn = AN.store.isLoggedIn();
      var target = loggedIn ? AN.config.DEFAULT_ROUTE : AN.config.LOGIN_ROUTE;
      el.innerHTML = '<div class="an-empty" style="min-height:50vh">' + AN.ui.icon('alert') +
        '<h1 class="text-2xl font-bold" tabindex="-1">' + esc(t('common.notFoundTitle')) + '</h1>' +
        '<p class="an-muted">' + esc(t('common.notFoundText')) + '</p>' +
        '<div class="mt-3"><a class="an-btn an-btn-primary" href="#' + esc(target) + '">' + esc(loggedIn ? t('common.goHome') : t('nav.login')) + '</a></div></div>';
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
