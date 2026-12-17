const test = require('node:test');
const assert = require('node:assert');
const T = require('./load.js')();
const Ed = T.Editor;

function fresh() { return T.Table.clone(T.Samples.blank()); }

test('new parts go before the launcher, and every palette part can be placed', () => {
  const t = fresh();
  for (const def of T.Parts.PALETTE) {
    const i = Ed.add(t, def.key, 300, 500, 10);
    assert.ok(i >= 0, def.key);
    assert.strictEqual(t.parts[t.parts.length - 1].t, 'launcher');
  }
  assert.ok(T.Table.validate(t).ok);
  assert.strictEqual(Ed.add(t, 'nonsense', 1, 1), -1);
});

test('placing snaps to the grid', () => {
  const t = fresh();
  const i = Ed.add(t, 'thumper', 303, 497, 10);
  assert.strictEqual(t.parts[i].x, 300);
  assert.strictEqual(t.parts[i].y, 500);
});

test('the launcher cannot be removed or copied, other parts can', () => {
  const t = fresh();
  const li = t.parts.findIndex(p => p.t === 'launcher');
  assert.strictEqual(Ed.remove(t, li), false);
  assert.strictEqual(Ed.duplicate(t, li), -1);
  const n = t.parts.length;
  const i = Ed.add(t, 'peg', 200, 200);
  const j = Ed.duplicate(t, i);
  assert.strictEqual(t.parts.length, n + 2);
  assert.strictEqual(t.parts[j].x, 224);
  assert.ok(Ed.remove(t, i));
  assert.strictEqual(t.parts.length, n + 1);
});

test('clicking a part finds it, clicking empty table finds nothing', () => {
  const t = fresh();
  const i = Ed.add(t, 'thumper', 300, 400);
  assert.strictEqual(Ed.hitTest(t, 305, 405), i);
  assert.strictEqual(Ed.hitTest(t, 300, 520), -1);
  const k = Ed.add(t, 'kickerL', 300, 600);
  assert.strictEqual(Ed.hitTest(t, 300, 610), k);
});

test('turning a rail keeps its length, and mirroring swaps paddle and kicker sides', () => {
  const t = fresh();
  const i = Ed.add(t, 'rail', 300, 300);
  const p = t.parts[i];
  const len = Math.hypot(p.bx - p.ax, p.by - p.ay);
  Ed.rotate(p, 30);
  assert.ok(Math.abs(Math.hypot(p.bx - p.ax, p.by - p.ay) - len) < 0.5);
  const f = t.parts[Ed.add(t, 'flipperL', 200, 800)];
  Ed.rotate(f, 15);
  Ed.flip(f);
  assert.strictEqual(f.side, 'R');
  assert.strictEqual(f.rot, -15);
  Ed.rotate(f, 400);
  assert.ok(f.rot > -180 && f.rot <= 180);
});

test('dragging arc ends changes radius and sweep but never flips the arc inside out', () => {
  const t = fresh();
  const p = t.parts[Ed.add(t, 'arc', 300, 400)];
  const h = Ed.handles(p);
  assert.strictEqual(h.length, 2);
  Ed.moveHandle(p, 'a1', 300 + 100, 400, 0);
  assert.strictEqual(p.r, 100);
  assert.ok(p.a1 > p.a0 && p.a1 - p.a0 < 360);
  Ed.moveHandle(p, 'a0', 300, 400 + 100, 0);
  assert.ok(p.a1 > p.a0 && p.a1 - p.a0 < 360);
  assert.ok(T.Table.validate(t).ok);
});

test('moving keeps parts on the table', () => {
  const t = fresh();
  const p = t.parts[Ed.add(t, 'peg', 300, 300)];
  Ed.move(p, -9999, 9999);
  assert.strictEqual(p.x, 0);
  assert.strictEqual(p.y, T.H);
  const r = t.parts[Ed.add(t, 'rail', 300, 300)];
  Ed.move(r, 9999, 0);
  assert.ok(Math.max(r.ax, r.bx) <= T.W);
  assert.ok(Math.abs(Math.abs(r.bx - r.ax) - 100) < 1e-9, 'rail keeps its shape');
});

test('undo and redo walk back and forth through changes', () => {
  const t0 = fresh();
  const h = new Ed.History(10);
  h.record(t0);
  const t1 = T.Table.clone(t0);
  Ed.add(t1, 'peg', 100, 100);
  const back = h.undo(t1);
  assert.strictEqual(back.parts.length, t0.parts.length);
  const fwd = h.redo(back);
  assert.strictEqual(fwd.parts.length, t1.parts.length);
  assert.strictEqual(h.redo(fwd), null);
});
