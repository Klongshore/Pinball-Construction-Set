// Loads the browser scripts into a fresh context for tests, the same order index.html uses.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const FILES = ['core', 'physics', 'parts', 'table', 'samples', 'game', 'editor', 'storage'];

module.exports = function load() {
  const ctx = { console: console, Buffer: Buffer, Math: Math };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of FILES) {
    const file = path.join(__dirname, '..', 'src', f + '.js');
    if (!fs.existsSync(file)) continue;
    vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
  }
  return ctx.Tinker;
};
