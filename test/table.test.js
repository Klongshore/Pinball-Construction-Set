const test = require('node:test');
const assert = require('node:assert');
const T = require('./load.js')();

test('every sample table is valid and has exactly one launcher', () => {
  const list = T.Samples.list();
  assert.ok(list.length >= 4);
  for (const t of list) {
    assert.ok(T.Table.validate(t).ok, t.name);
    assert.strictEqual(t.parts.filter(p => p.t === 'launcher').length, 1, t.name);
  }
});

test('share text round-trips a table exactly', () => {
  for (const t of T.Samples.list()) {
    const text = T.Table.encode(t);
    assert.ok(text.startsWith(T.Table.PREFIX));
    const back = T.Table.decode(text);
    assert.ok(back.ok);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(back.table)), JSON.parse(JSON.stringify(t)));
  }
});

test('share text still loads with spaces and line breaks pasted into it, or without its prefix', () => {
  const text = T.Table.encode(T.Samples.list()[1]);
  const messy = '  ' + text.slice(0, 40) + '\n' + text.slice(40, 90) + ' \r\n' + text.slice(90) + '\n';
  assert.ok(T.Table.decode(messy).ok);
  assert.ok(T.Table.decode(text.slice(T.Table.PREFIX.length)).ok);
});

test('bad share text is refused with a plain reason', () => {
  for (const bad of ['', 'hello', T.Table.PREFIX + '!!!', T.Table.PREFIX + T.toBase64('{"parts":[{"t":"cannon","x":1,"y":2}]}'),
    T.Table.PREFIX + T.toBase64('{"parts":[{"t":"peg","x":"a","y":2}]}'), T.Table.PREFIX + T.toBase64('[1,2]'), null]) {
    const r = T.Table.decode(bad);
    assert.strictEqual(r.ok, false, String(bad));
    assert.ok(typeof r.error === 'string' && r.error.length > 0);
  }
  const many = { parts: Array.from({ length: T.Table.MAX_PARTS + 1 }, () => ({ t: 'peg', x: 10, y: 10 })) };
  assert.strictEqual(T.Table.validate(many).ok, false);
});

test('checking a table cleans names, clamps positions and fixes the launcher', () => {
  const r = T.Table.validate({ name: '<b>Big\u0007 Table</b>', theme: 'nope', parts: [
    { t: 'peg', x: -500, y: 99999 }, { t: 'drop', x: 10, y: 10 },
    { t: 'launcher', x: 500, y: 900 }, { t: 'launcher', x: 100, y: 100 }, { t: 'flipper', x: 1, y: 1, side: 'X' }
  ] });
  assert.ok(r.ok);
  const t = r.table;
  assert.strictEqual(t.name, 'bBig Table/b');
  assert.strictEqual(t.theme, 'tide');
  assert.strictEqual(t.parts[0].x, -20);
  assert.strictEqual(t.parts[0].y, T.H + 20);
  assert.strictEqual(t.parts[1].rot, 0);
  assert.strictEqual(t.parts.filter(p => p.t === 'launcher').length, 1);
  assert.strictEqual(t.parts[t.parts.length - 1].x, 500, 'first launcher kept, and kept last');
  assert.strictEqual(t.parts.find(p => p.t === 'flipper').side, 'L');
  const none = T.Table.validate({ parts: [] });
  assert.ok(none.ok);
  assert.strictEqual(none.table.parts[0].t, 'launcher');
  assert.strictEqual(none.table.name, 'Untitled table');
});

test('names with letters from any language survive the share text', () => {
  const t = T.Samples.blank();
  t.name = 'Flipperkönig 弹珠';
  const back = T.Table.decode(T.Table.encode(t));
  assert.ok(back.ok);
  assert.strictEqual(back.table.name, 'Flipperkönig 弹珠');
});
