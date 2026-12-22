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

    // API adapter settings (consumed by js/api/api.js).
    API: {
      // Opened from the AgroNex server (this computer or the local network): same address. Otherwise try this computer.
      baseUrl: (typeof location !== 'undefined' && /^https?:$/.test(location.protocol) &&
        /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname))
        ? location.origin
        : 'http://localhost:8000',
      healthPath: '/api/health',
      autoDetect: true,
      healthTimeoutMs: 1800,
      requestTimeoutMs: 8000,
      // Per-module mode: 'auto' | 'mock' | 'remote' | 'live' | 'local'
      //  auto   = backend when reachable, browser simulation/localStorage when offline
      //  mock   = browser simulation + localStorage seed data
      //  remote = FastAPI backend
      //  live   = Open-Meteo in-browser (or backend when online) with offline sample fallback
      //  local  = pure client engine
      modes: {
        auth: 'auto', farms: 'auto', disease: 'auto', crop: 'auto', irrigation: 'auto',
        weather: 'live', calendar: 'auto', assistant: 'auto', decision: 'auto',
        admin: 'auto', notifications: 'auto', knowledge: 'local', health: 'local', mandi: 'auto'
      },
      mockLatencyMs: [120, 280]
    },

    runtime: { backendMode: 'demo', backendChecked: false },

    // Safety / honesty limits
    MAX_CONFIDENCE_DISPLAY_PCT: 99,
    MAX_IMAGE_BYTES: 5 * 1024 * 1024,
    THUMB_MAX_PX: 160,
    THUMB_QUALITY: 0.6,
    WEATHER_CACHE_MIN: 60,

    // Default location: sample farm, weather without a farm, and new-farm form defaults.
    DEFAULT_LOCATION: { village: 'Shrirampur', district: 'Ahilyanagar', state: 'Maharashtra', lat: 19.62, lon: 74.65 },
    SEED_VERSION: 2,

    DEMO_ACCOUNTS: [
      { role: 'farmer', phone: '9999900001', password: 'demo123' },
      { role: 'admin', phone: '9999900000', password: 'admin123' }
    ]
  };
})(typeof window !== 'undefined' ? window : globalThis);
