const test = require('node:test');
const assert = require('node:assert');
const T = require('./load.js')();
const autoplay = require('./autoplay.js');

function tableWith(parts) { return { name: 'Test', theme: 'tide', parts: parts.concat([{ t: 'launcher', x: 580, y: 962 }]) }; }
function run(g, seconds) { for (let i = 0; i < seconds * 60; i++) g.update(1 / 60); }
function place(g, x, y, vx, vy) { Object.assign(g.ball, { x: x, y: y, vx: vx || 0, vy: vy || 0 }); }

test('holding and letting go of the launcher sends the ball up the lane', () => {
  const g = new T.Game(T.Samples.list()[0], { rng: T.makeRng(1) });
  const events = [];
  g.onEvent = n => events.push(n);
  assert.ok(g.ballNearLauncher());
  g.setInput({ launch: true }); run(g, 0.8);
  assert.ok(g.pull > 0.8);
  assert.ok(g.ball.y > g.launcher.restY + 15, 'ball rides the launcher down');
  g.setInput({ launch: false }); run(g, 0.3);
  assert.ok(events.includes('launch'));
  assert.ok(g.ball.y < 700, 'ball is on its way up, y=' + g.ball.y);
  assert.ok(g.saveTimer > 0, 'ball saver is on');
});

test('letting go with the ball away from the launcher does nothing', () => {
  const g = new T.Game(tableWith([]), {});
  place(g, 300, 300);
  g.setInput({ launch: true }); run(g, 0.2);
  g.setInput({ launch: false }); run(g, 0.05);
  assert.strictEqual(g.pull, 0);
  assert.strictEqual(g.saverArmed, true);
});

test('a thumper scores 100 and throws the ball away hard', () => {
  const g = new T.Game(tableWith([{ t: 'thumper', x: 300, y: 300 }]), {});
  place(g, 300, 240, 0, 200);
  run(g, 0.1);
  assert.strictEqual(g.score, 100);
  assert.ok(g.ball.vy < -500);
});

test('dropping every tile gives 5,000, raises the multiplier, and the tiles come back', () => {
  const g = new T.Game(tableWith([{ t: 'drop', x: 200, y: 300 }, { t: 'drop', x: 300, y: 300 }]), {});
  const ev = [];
  g.onEvent = n => ev.push(n);
  place(g, 200, 250, 0, 500); run(g, 0.15);
  assert.strictEqual(g.drops[0].down, true);
  assert.strictEqual(g.score, 250);
  place(g, 300, 250, 0, 500); run(g, 0.15);
  assert.strictEqual(g.score, 250 * 2 + 5000);
  assert.strictEqual(g.multiplier, 2);
  assert.ok(ev.includes('bank'));
  place(g, 100, 100); run(g, 2);
  assert.ok(g.drops.every(d => !d.down), 'tiles are back up');
});

test('lighting every glow lane raises the multiplier', () => {
  const g = new T.Game(tableWith([{ t: 'lane', x: 200, y: 300 }, { t: 'lane', x: 300, y: 300 }]), {});
  place(g, 200, 290, 0, 100); run(g, 0.1);
  assert.strictEqual(g.lanes[0].lit, true);
  place(g, 300, 290, 0, 100); run(g, 0.1);
  assert.strictEqual(g.multiplier, 2);
  assert.strictEqual(g.score, 250 + 250 + 2000);
});

test('a burrow holds the ball, scores 2,500, then shoots it out the way it points', () => {
  const g = new T.Game(tableWith([{ t: 'burrow', x: 300, y: 500, rot: 90 }]), { rng: () => 0.5 });
  place(g, 300, 490, 0, 300); run(g, 0.05);
  assert.strictEqual(g.state, 'held');
  assert.strictEqual(g.score, 2500);
  run(g, 1.2);
  assert.strictEqual(g.state, 'play');
  assert.ok(g.ball.x > 300, 'went right');
});

test('passing through a whirligig scores by speed', () => {
  const g = new T.Game(tableWith([{ t: 'spinner', x: 300, y: 400, rot: 0 }]), {});
  place(g, 300, 450, 0, -1600); run(g, 0.1);
  assert.ok(g.score >= 500, 'score ' + g.score);
  assert.ok(g.spinners[0].speed > 0);
});

test('the ball saver gives the ball back once, then draining costs a ball and pays the bonus', () => {
  const g = new T.Game(tableWith([]), {});
  const ev = [];
  g.onEvent = n => ev.push(n);
  g.setInput({ launch: true }); run(g, 0.5); g.setInput({ launch: false }); run(g, 0.05);
  place(g, 300, 990, 0, 600); run(g, 0.2);
  assert.ok(ev.includes('save'));
  assert.strictEqual(g.ballNo, 1);
  assert.ok(g.ballNearLauncher());
  g.bonus = 300; g.multiplier = 3;
  place(g, 300, 990, 0, 600); run(g, 0.2);
  assert.strictEqual(g.state, 'drained');
  assert.strictEqual(g.score, 900);
  run(g, 2.1);
  assert.strictEqual(g.ballNo, 2);
  assert.strictEqual(g.multiplier, 1);
});

test('three drained balls end the game; endless test play never ends', () => {
  for (const endless of [false, true]) {
    const g = new T.Game(tableWith([]), { endless: endless });
    for (let i = 0; i < 3; i++) { place(g, 300, 990, 0, 600); run(g, 2.5); }
    assert.strictEqual(g.over, !endless);
  }
});

test('scoring 50,000 earns an extra ball', () => {
  const g = new T.Game(tableWith([]), {});
  g.addScore(49999);
  assert.strictEqual(g.ballCount, 3);
  g.addScore(1);
  assert.strictEqual(g.ballCount, 4);
  g.addScore(100000);
  assert.strictEqual(g.ballCount, 5);
});

test('a ball stuck still for a few seconds gets shaken loose', () => {
  const g = new T.Game(tableWith([{ t: 'rail', ax: 100, ay: 500, bx: 300, by: 500 }]), { rng: T.makeRng(3) });
  const ev = [];
  g.onEvent = n => ev.push(n);
  place(g, 200, 480); run(g, 5);
  assert.ok(ev.includes('shake'));
});

test('paused games do not move', () => {
  const g = new T.Game(tableWith([]), {});
  place(g, 300, 300);
  g.paused = true; run(g, 1);
  assert.strictEqual(g.ball.y, 300);
});

test('a robot player can play every sample table without the ball escaping or sticking', () => {
  T.Samples.list().forEach((table, i) => {
    for (const seed of [11, 22]) {
      const g = new T.Game(table, { endless: true, rng: T.makeRng(seed + i) });
      let shakes = 0, escapes = 0;
      g.onEvent = n => { if (n === 'shake') shakes++; };
      autoplay(g, 90, gg => { const b = gg.ball; if (b.x < 0 || b.x > T.W || b.y < 0) escapes++; });
      assert.strictEqual(escapes, 0, table.name + ': ball left the cabinet');
      assert.ok(shakes <= 2, table.name + ': ball got stuck ' + shakes + ' times');
      assert.ok(g.score > 1000, table.name + ': scored ' + g.score);
    }
  });
});
