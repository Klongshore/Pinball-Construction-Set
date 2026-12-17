// Dev helper: draws a sample table's shapes plus a simulated ball path as ImageMagick MVG.
// node tools/preview.js <sampleIndex> <seconds> <seed> > out.mvg ; convert -size 600x1000 xc:#123 -draw @out.mvg out.png
const load = require('../test/load.js');
const T = load();
const idx = Number(process.argv[2] || 0), secs = Number(process.argv[3] || 0), seed = Number(process.argv[4] || 1);
const table = T.Samples.list()[idx];
const rng = T.makeRng(seed);
const g = new T.Game(table, { rng: rng, endless: true });
const out = [];
const line = (a, col, w) => out.push(`stroke '${col}' stroke-width ${w} stroke-linecap round line ${a.ax},${a.ay} ${a.bx},${a.by}`);
for (const x of g.segs) line(x, x.kick ? '#f80' : '#db5', x.rad * 2);
out.push("stroke none");
for (const c of g.circles) out.push(`fill '#e44' circle ${c.x},${c.y} ${c.x + c.r},${c.y}`);
for (const f of g.flippers) { line({ ax: f.px, ay: f.py, bx: f.px + Math.cos(f.restA) * f.len, by: f.py + Math.sin(f.restA) * f.len }, '#fff', 18); line({ ax: f.px, ay: f.py, bx: f.px + Math.cos(f.upA) * f.len, by: f.py + Math.sin(f.upA) * f.len }, '#888', 4); }
for (const d of g.drops) line(d, '#4cf', 10);
for (const d of g.spinners) line(d, '#c6f', 4);
for (const l of g.lanes) out.push(`fill none stroke '#ff0' stroke-width 2 circle ${l.x},${l.y} ${l.x + 13},${l.y}`);
for (const b of g.burrows) { out.push(`fill '#000' stroke '#0f0' circle ${b.x},${b.y} ${b.x + 15},${b.y}`); line({ ax: b.x, ay: b.y, bx: b.x + b.dir.x * 40, by: b.y + b.dir.y * 40 }, '#0f0', 2); }
// Simulate with the test robot player.
const pts = [];
const events = {};
g.onEvent = (n) => { events[n] = (events[n] || 0) + 1; };
require('../test/autoplay.js')(g, secs, (gg) => pts.push(gg.ball.x.toFixed(1) + ',' + gg.ball.y.toFixed(1)));
if (pts.length > 1) out.push(`fill none stroke '#7f7' stroke-width 1 polyline ${pts.join(' ')}`);
out.push(`fill '#ccc' stroke none circle ${g.ball.x},${g.ball.y} ${g.ball.x + 11},${g.ball.y}`);
process.stdout.write(out.join('\n') + '\n');
process.stderr.write(JSON.stringify({ score: g.score, events }) + '\n');
