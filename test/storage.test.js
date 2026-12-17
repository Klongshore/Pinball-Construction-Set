const test = require('node:test');
const assert = require('node:assert');
const T = require('./load.js')();

function same(a, b) { assert.strictEqual(JSON.stringify(a), JSON.stringify(b)); }
function mem() { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }, m }; }

test('saving lists the table, and saving the same name again replaces it', () => {
  const st = new T.Storage(mem());
  const t = T.Samples.blank();
  t.name = 'Garage Table';
  assert.ok(st.saveTable(t, '2026-12-17T10:00:00Z'));
  t.theme = 'ember';
  t.name = 'garage table';
  assert.ok(st.saveTable(t));
  const list = st.listTables();
  assert.strictEqual(list.length, 1);
  assert.strictEqual(list[0].table.theme, 'ember');
  assert.ok(st.deleteTable('GARAGE TABLE'));
  assert.strictEqual(st.listTables().length, 0);
});

test('best scores keep the top five, highest first, and report the place', () => {
  const st = new T.Storage(mem());
  assert.strictEqual(st.addScore('A', 0), 0);
  [500, 100, 900, 300, 700].forEach(s => st.addScore('A', s, '2026-12-17'));
  same(st.scores('A').map(s => s.score), [900, 700, 500, 300, 100]);
  assert.strictEqual(st.addScore('A', 50), 0);
  assert.strictEqual(st.addScore('A', 800), 2);
  same(st.scores('A').map(s => s.score), [900, 800, 700, 500, 300]);
  same(st.scores('B'), []);
});

test('broken or missing storage falls back without crashing', () => {
  const store = mem();
  store.setItem('tinkertilt.tables', '{not json');
  store.setItem('tinkertilt.scores', '"x"');
  const st = new T.Storage(store);
  same(st.listTables(), []);
  same(st.scores('A'), []);
  const full = { getItem: () => null, setItem: () => { throw new Error('full'); } };
  assert.strictEqual(new T.Storage(full).saveTable(T.Samples.blank()), false);
  const st2 = new T.Storage(null);
  st2.setSetting('muted', true);
  assert.strictEqual(st2.setting('muted', false), true);
  assert.strictEqual(st2.setting('other', 7), 7);
});

test('saved tables that were tampered with are skipped', () => {
  const store = mem();
  store.setItem('tinkertilt.tables', JSON.stringify([{ name: 'x', table: { parts: [{ t: 'cannon' }] } }, { name: 'ok', table: T.Samples.blank() }]));
  const list = new T.Storage(store).listTables();
  assert.strictEqual(list.length, 1);
  assert.strictEqual(list[0].name, 'My table');
});
