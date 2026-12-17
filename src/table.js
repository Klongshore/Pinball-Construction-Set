/* Tinkertilt tables: checking, copying and the share text format. */
(function (T) {
  'use strict';

  const PREFIX = 'TINKERTILT1:';
  const MAX_PARTS = 400;

  const THEMES = [
    { id: 'tide',  name: 'Deep tide', top: '#13506a', bottom: '#071b24', accent: '#3ad1c4', glow: '#9ff7ee' },
    { id: 'ember', name: 'Ember',     top: '#6a2416', bottom: '#1f0806', accent: '#ff9a3c', glow: '#ffd59a' },
    { id: 'grove', name: 'Grove',     top: '#1f5a2e', bottom: '#08180c', accent: '#a8e05f', glow: '#e4ffb8' },
    { id: 'dusk',  name: 'Dusk',      top: '#3e2470', bottom: '#0e0720', accent: '#ff6fb5', glow: '#ffc6e3' },
    { id: 'sand',  name: 'Sandstone', top: '#8a6236', bottom: '#2e1b0c', accent: '#ffd36b', glow: '#fff0c2' }
  ];

  const NUM_FIELDS = {
    rail: ['ax', 'ay', 'bx', 'by'],
    arc: ['x', 'y', 'r', 'a0', 'a1'],
    flipper: ['x', 'y', 'rot'],
    thumper: ['x', 'y'],
    kicker: ['x', 'y', 'rot'],
    drop: ['x', 'y', 'rot'],
    bullseye: ['x', 'y', 'rot'],
    spinner: ['x', 'y', 'rot'],
    lane: ['x', 'y'],
    burrow: ['x', 'y', 'rot'],
    peg: ['x', 'y'],
    launcher: ['x', 'y']
  };
  const SIDED = { flipper: true, kicker: true };

  function themeById(id) {
    return THEMES.find(t => t.id === id) || THEMES[0];
  }

  function cleanName(name) {
    let s = typeof name === 'string' ? name : '';
    s = s.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 40);
    return s || 'Untitled table';
  }

  function defaultLauncher() { return { t: 'launcher', x: 578, y: 962 }; }

  // Check a table that came from storage, share text or the editor, and return a clean copy.
  function validate(obj) {
    if (!obj || typeof obj !== 'object') return { ok: false, error: 'That is not a table.' };
    const raw = Array.isArray(obj.parts) ? obj.parts : null;
    if (!raw) return { ok: false, error: 'The table has no parts list.' };
    if (raw.length > MAX_PARTS) return { ok: false, error: 'A table can hold at most ' + MAX_PARTS + ' parts.' };
    const parts = [];
    let launcher = null;
    for (const p of raw) {
      if (!p || typeof p !== 'object' || !NUM_FIELDS[p.t]) return { ok: false, error: 'The table has a part this game does not know.' };
      const q = { t: p.t };
      for (const f of NUM_FIELDS[p.t]) {
        let v = p[f];
        if (v === undefined && (f === 'rot')) v = 0;
        if (typeof v !== 'number' || !isFinite(v)) return { ok: false, error: 'A part has a bad number in it.' };
        if (f === 'x' || f === 'ax' || f === 'bx') v = T.clamp(v, -20, T.W + 20);
        else if (f === 'y' || f === 'ay' || f === 'by') v = T.clamp(v, -20, T.H + 20);
        else if (f === 'r') v = T.clamp(v, 15, 400);
        else if (f === 'rot' || f === 'a0' || f === 'a1') v = T.clamp(v, -720, 720);
        q[f] = T.round1(v);
      }
      if (SIDED[p.t]) q.side = p.side === 'R' ? 'R' : 'L';
      if (q.t === 'launcher') { if (!launcher) launcher = q; continue; }
      parts.push(q);
    }
    parts.push(launcher || defaultLauncher());
    return {
      ok: true,
      table: { v: T.VERSION, name: cleanName(obj.name), theme: themeById(obj.theme).id, parts: parts }
    };
  }

  function clone(table) { return JSON.parse(JSON.stringify(table)); }

  function launcherOf(table) {
    return table.parts.find(p => p.t === 'launcher') || defaultLauncher();
  }

  function encode(table) {
    const v = validate(table);
    if (!v.ok) throw new Error(v.error);
    return PREFIX + T.toBase64(JSON.stringify(v.table));
  }

  function decode(text) {
    if (typeof text !== 'string') return { ok: false, error: 'Paste the table text first.' };
    let s = text.replace(/\s+/g, '');
    if (s.startsWith(PREFIX)) s = s.slice(PREFIX.length);
    if (!s) return { ok: false, error: 'Paste the table text first.' };
    if (s.length > 200000) return { ok: false, error: 'That text is too long to be a table.' };
    let obj;
    try { obj = JSON.parse(T.fromBase64(s)); } catch (e) { return { ok: false, error: 'That text is not a Tinkertilt table.' }; }
    return validate(obj);
  }

  // The fixed cabinet walls: left, right and top. The bottom is open (the drain).
  function frameSegs() {
    return [
      { ax: -4, ay: -40, bx: -4, by: T.H + 200, rad: 4 },
      { ax: T.W + 4, ay: -40, bx: T.W + 4, by: T.H + 200, rad: 4 },
      { ax: -40, ay: -4, bx: T.W + 40, by: -4, rad: 4 }
    ];
  }

  T.Table = {
    PREFIX: PREFIX, THEMES: THEMES, MAX_PARTS: MAX_PARTS,
    themeById: themeById, validate: validate, clone: clone, encode: encode, decode: decode,
    launcherOf: launcherOf, frameSegs: frameSegs, defaultLauncher: defaultLauncher, cleanName: cleanName
  };
})(globalThis.Tinker = globalThis.Tinker || {});
