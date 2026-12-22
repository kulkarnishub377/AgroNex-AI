// Runs the browser engines in node for the parity tests.
// stdin: [{engine: 'irrigation'|'calendar'|'decision', args: [...]}, ...]   stdout: the results as a JSON list.
const path = require('path');
const js = path.resolve(__dirname, '..', '..', 'js');
for (const f of ['crops-catalog', 'soils', 'calendars', 'diseases', 'mandi']) require(path.join(js, 'data', f + '.js'));
const run = {
  irrigation: require(path.join(js, 'engine', 'irrigation.js')).recommend,
  calendar: require(path.join(js, 'engine', 'calendar.js')).generate,
  decision: require(path.join(js, 'engine', 'decision.js')).evaluate,
  mandiSummary: (rows) => { require(path.join(js, 'engine', 'mandi.js')); return globalThis.AgroNex.engine.mandi.summarize(rows); },
  mandiAlert: (alert, rows) => { require(path.join(js, 'engine', 'mandi.js')); return globalThis.AgroNex.engine.mandi.alertHit(alert, rows); },
  mandiNet: (o) => { require(path.join(js, 'engine', 'mandi.js')); return globalThis.AgroNex.engine.mandi.netIncome(o); },
};
let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => (buf += d));
process.stdin.on('end', () => process.stdout.write(JSON.stringify(JSON.parse(buf).map((c) => run[c.engine](...c.args)))));
