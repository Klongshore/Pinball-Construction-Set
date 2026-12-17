/* Tinkertilt storage: saved tables, best scores and settings in the browser's local storage. */
(function (T) {
  'use strict';

  const KEY_TABLES = 'tinkertilt.tables';
  const KEY_SCORES = 'tinkertilt.scores';
  const KEY_SETTINGS = 'tinkertilt.settings';
  const TOP = 5;

  function memoryStore() {
    const m = {};
    return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } };
  }

  class Storage {
    constructor(store) { this.store = store || memoryStore(); }

    read(key, fallback) {
      try {
        const s = this.store.getItem(key);
        if (s == null) return fallback;
        const v = JSON.parse(s);
        return v == null ? fallback : v;
      } catch (e) { return fallback; }
    }
    write(key, value) {
      try { this.store.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
    }

    listTables() {
      const raw = this.read(KEY_TABLES, []);
      if (!Array.isArray(raw)) return [];
      const out = [];
      for (const r of raw) {
        const v = T.Table.validate(r && r.table);
        if (v.ok) out.push({ name: v.table.name, table: v.table, saved: typeof r.saved === 'string' ? r.saved : '' });
      }
      return out;
    }

    // Saves by name; a table with the same name (any case) is replaced. Returns false if storage is full or off.
    saveTable(table, savedAt) {
      const v = T.Table.validate(table);
      if (!v.ok) return false;
      const list = this.listTables().filter(r => r.name.toLowerCase() !== v.table.name.toLowerCase());
      list.unshift({ name: v.table.name, table: v.table, saved: savedAt || new Date().toISOString() });
      return this.write(KEY_TABLES, list);
    }

    deleteTable(name) {
      const list = this.listTables().filter(r => r.name.toLowerCase() !== String(name).toLowerCase());
      return this.write(KEY_TABLES, list);
    }

    scores(tableName) {
      const all = this.read(KEY_SCORES, {});
      const list = all && Array.isArray(all[tableName]) ? all[tableName] : [];
      return list.filter(s => s && typeof s.score === 'number').slice(0, TOP);
    }

    // Adds a finished game's score. Returns its place (1 is best) or 0 if it did not make the top 5.
    addScore(tableName, score, when) {
      if (!(score > 0)) return 0;
      const all = this.read(KEY_SCORES, {}) || {};
      const list = this.scores(tableName);
      const entry = { score: score, date: when || new Date().toISOString().slice(0, 10) };
      list.push(entry);
      list.sort((a, b) => b.score - a.score);
      const place = list.indexOf(entry) + 1;
      all[tableName] = list.slice(0, TOP);
      this.write(KEY_SCORES, all);
      return place <= TOP ? place : 0;
    }

    setting(key, fallback) {
      const s = this.read(KEY_SETTINGS, {}) || {};
      return key in s ? s[key] : fallback;
    }
    setSetting(key, value) {
      const s = this.read(KEY_SETTINGS, {}) || {};
      s[key] = value;
      this.write(KEY_SETTINGS, s);
    }
  }

  T.Storage = Storage;
})(globalThis.Tinker = globalThis.Tinker || {});
