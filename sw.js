/* AgroNex AI - keeps the website usable without internet after one visit (https or localhost only).
   Site files: network first, so updates show at once; the stored copy is used when offline.
   Style and chart libraries: stored copy first, refreshed in the background.
   Server answers (/api/), weather and market prices are never stored here: old data must not pass as current. */
'use strict';
var CACHE = 'agronex-v1';
var LIBRARIES = /^https:\/\/(cdn\.tailwindcss\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)(\/|$)/;

/** index.html lists every script and stylesheet, so the list to store is read from it. */
function siteFiles(html) {
  var out = ['./', 'favicon.svg', 'site.webmanifest'], re = /(?:src|href)="([^"#:]+\.(?:js|css|png|svg))"/g, m;
  while ((m = re.exec(html))) if (out.indexOf(m[1]) < 0) out.push(m[1]);
  return out;
}

self.addEventListener('install', function (e) {
  e.waitUntil(fetch('./', { cache: 'no-cache' }).then(function (r) { return r.text(); }).then(function (html) {
    var libs = [], re = /(?:src|href)="(https:\/\/[^"]+)"/g, m;
    while ((m = re.exec(html))) if (LIBRARIES.test(m[1])) libs.push(m[1].replace(/&amp;/g, '&'));
    return caches.open(CACHE).then(function (c) {
      return Promise.all(siteFiles(html).map(function (u) { return c.add(u).catch(function () { /* optional file */ }); })
        .concat(libs.map(function (u) {
          return fetch(u, { mode: 'no-cors' }).then(function (r) { return c.put(u, r); }).catch(function () { /* later */ });
        })));
    });
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('agronex-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function store(request, response) {
  if (response && (response.ok || response.type === 'opaque')) {
    var copy = response.clone();
    caches.open(CACHE).then(function (c) { c.put(request, copy); });
  }
  return response;
}

self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (url.origin === self.location.origin) {
    // only the server's own api/ folder: the site's js/api/ scripts must be stored
    if (url.pathname.indexOf(new URL('api/', self.registration.scope).pathname) === 0) return;
    e.respondWith(fetch(req).then(function (r) { return store(req, r); }, function () {
      return caches.match(req, { ignoreSearch: true }).then(function (hit) {
        return hit || (req.mode === 'navigate' ? caches.match('./') : Response.error());
      });
    }));
  } else if (LIBRARIES.test(req.url)) {
    e.respondWith(caches.match(req).then(function (hit) {
      var fresh = fetch(req).then(function (r) { return store(req, r); });
      if (hit) { fresh.catch(function () { /* offline */ }); return hit; }
      return fresh;
    }));
  }
});
