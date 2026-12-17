#!/usr/bin/env node
/* Bundle index.html, style.css and src/*.js into one self-contained page:
   dist/tinkertilt.html. Handy for sharing the game as a single file. */
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

let html = read('index.html');
const css = read('style.css');
html = html.replace(/<link rel="stylesheet" href="style\.css">/, () => '<style>\n' + css + '\n</style>');
html = html.replace(/<script src="(src\/[a-z]+\.js)"><\/script>/g, (_, file) => {
  // Keep a literal "</script" inside a script from ending the tag early.
  const code = read(file).replace(/<\/script/gi, '<\\/script');
  return '<script>\n/* ' + file + ' */\n' + code + '\n</script>';
});
if (/src="src\//.test(html) || /href="style\.css"/.test(html)) {
  console.error('build-page: some files were not inlined');
  process.exit(1);
}
const outDir = path.join(root, 'dist');
fs.mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, 'tinkertilt.html');
fs.writeFileSync(out, html);
console.log('Wrote ' + path.relative(root, out) + ' (' + Math.round(html.length / 1024) + ' KB)');
