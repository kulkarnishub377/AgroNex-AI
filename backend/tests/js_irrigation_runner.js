// Reads {req} JSON on stdin, runs the JS irrigation engine, prints the result JSON.
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
for (const f of ['crops-catalog', 'soils']) require(path.join(root, 'js', 'data', f + '.js'));
const eng = require(path.join(root, 'js', 'engine', 'irrigation.js'));
let buf = '';
process.stdin.on('data', (d) => (buf += d));
process.stdin.on('end', () => {
  const req = JSON.parse(buf);
  process.stdout.write(JSON.stringify(eng.recommend(req)));
});
