// Dumps front-end agronomy data (js/data/*.js) to backend/app/data/*.json.
// Run: node backend/scripts/export_agronomy.js
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..', '..');
for (const f of ['crops-catalog', 'soils', 'knowledge', 'weather-fallback', 'calendars', 'mandi', 'mandi-saved']) require(path.join(root, 'js', 'data', f + '.js'));
const D = globalThis.AgroNex.data;
const out = path.join(root, 'backend', 'app', 'data');
fs.mkdirSync(out, { recursive: true });
const wf = JSON.parse(JSON.stringify(D.weatherFallback));
// store day offsets instead of dates (fallback is re-based to "today" at load time)
wf.daily = wf.daily.map((d, i) => Object.assign({ dayOffset: i }, d));
delete wf.fetchedAt;
const files = { 'crops.json': D.cropsCatalog, 'soils.json': D.soils, 'knowledge.json': D.knowledge, 'weather_fallback.json': wf, 'calendars.json': D.calendars,
  'mandi.json': Object.assign({}, D.mandi, { saved: D.mandiSaved }) };
for (const [n, v] of Object.entries(files)) fs.writeFileSync(path.join(out, n), JSON.stringify(v, null, 1));
console.log('wrote', Object.keys(files).join(', '));
