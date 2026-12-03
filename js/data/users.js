/* AgroNex AI - demo users (mock only). Plain-text passwords exist ONLY for the local mock login; never do this in a real backend. */
(function (root) {
  'use strict';
  root.AgroNex = root.AgroNex || {};
  root.AgroNex.data = root.AgroNex.data || {};
  var now = new Date();
  function iso(daysAgo) { return new Date(now.getTime() - daysAgo * 86400000).toISOString(); }

  root.AgroNex.data.users = [
    {
      id: 'user_admin', name: 'AgroNex Admin', phone: '9999900000', role: 'admin',
      village: 'Pune', district: 'Pune', state: 'Maharashtra', preferredLang: 'en',
      createdAt: iso(120), password: 'admin123'
    },
    {
      id: 'user_farmer1', name: 'Ramesh Patil', phone: '9999900001', role: 'farmer',
      village: 'Pimpalgaon Baswant', district: 'Nashik', state: 'Maharashtra', preferredLang: 'mr',
      createdAt: iso(60), password: 'demo123'
    }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
