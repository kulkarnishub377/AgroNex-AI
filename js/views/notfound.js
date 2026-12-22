/* AgroNex AI v4 - 404 view. */
(function (g) {
  'use strict';
  var AN = g.AgroNex, esc = AN.util.escapeHtml;

  AN.views.notfound = {
    render: function (el) {
      var t = AN.i18n.t, loggedIn = AN.store.isLoggedIn();
      var target = loggedIn ? AN.config.DEFAULT_ROUTE : AN.config.LOGIN_ROUTE;
      el.innerHTML = '<div class="an-card" style="max-width:28rem;margin:2rem auto">' +
        AN.ui.emptyState({
          icon: 'alert',
          title: t('common.notFoundTitle'),
          text: t('common.notFoundText'),
          actionHtml: '<a class="an-btn an-btn-primary" href="#' + esc(target) + '">' + esc(loggedIn ? t('common.goHome') : t('nav.login')) + '</a>'
        }) + '</div>';
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
