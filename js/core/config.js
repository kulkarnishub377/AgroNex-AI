/* AgroNex AI - static configuration. */
(function (g) {
  'use strict';
  var AN = g.AgroNex;

  AN.config = {
    APP_NAME: 'AgroNex AI',
    STORAGE_PREFIX: 'agronex_',
    VIEW_SELECTOR: '#app-view',
    DEFAULT_LANG: 'en',
    DEFAULT_THEME: 'light',
    LANGS: [
      { code: 'en', short: 'EN', name: 'English', locale: 'en-IN' },
      { code: 'hi', short: 'हिं', name: 'हिन्दी', locale: 'hi-IN' },
      { code: 'mr', short: 'मरा', name: 'मराठी', locale: 'mr-IN' }
    ],
    DEFAULT_ROUTE: '/dashboard',
    LOGIN_ROUTE: '/login',

    // API adapter settings (consumed by js/api/api.js, written later).
    API: {
      baseUrl: (/^https?:$/.test(location.protocol) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) ? location.origin : 'http://localhost:8000',
      healthPath: '/api/health',
      // true: at boot ping baseUrl+healthPath. Reachable -> modes become 'remote'
      // (for modules whose configured mode is 'auto'); unreachable -> 'mock' (demo mode).
      autoDetect: true,
      healthTimeoutMs: 2000,
      requestTimeoutMs: 8000,
      // Per-module mode: 'auto' | 'mock' | 'remote' | 'live' | 'local'
      //  mock   = seeded localStorage data + simulated latency
      //  remote = FastAPI backend       live = third-party API (Open-Meteo)   local = pure client engine
      modes: {
        auth: 'auto', farms: 'auto', disease: 'auto', crop: 'auto', irrigation: 'auto',
        weather: 'live', calendar: 'auto', assistant: 'auto', decision: 'auto',
        admin: 'auto', notifications: 'auto', knowledge: 'auto', health: 'auto'
      },
      mockLatencyMs: [150, 400]
    },

    // Filled in at runtime by api.js / app.js: 'demo' (mock) or 'remote'.
    runtime: { backendMode: 'demo', backendChecked: false },

    // Safety / honesty limits
    MAX_CONFIDENCE_DISPLAY_PCT: 99,
    THUMB_MAX_PX: 160,
    THUMB_QUALITY: 0.6,
    WEATHER_CACHE_MIN: 60,

    // Default location: demo farm, weather without a farm, and new-farm form defaults.
    DEFAULT_LOCATION: { village: 'Shrirampur', district: 'Ahilyanagar', state: 'Maharashtra', lat: 19.62, lon: 74.65 },
    // Bump when seed data changes; app.js migrates existing browsers (see store.migrateSeed).
    SEED_VERSION: 2,

    DEMO_ACCOUNTS: [
      { role: 'farmer', phone: '9999900001', password: 'demo123' },
      { role: 'admin', phone: '9999900000', password: 'admin123' }
    ]
  };
})(typeof window !== 'undefined' ? window : globalThis);
