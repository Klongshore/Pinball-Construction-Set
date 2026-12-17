/* Tinkertilt app: wires the game, the editor, the drawing and the page together. */
(function (T) {
  'use strict';

  const $ = id => document.getElementById(id);
  const Ed = T.Editor;

  let storage;
  try { storage = new T.Storage(globalThis.localStorage); } catch (e) { storage = new T.Storage(null); }
  const sound = new T.Sound();
  sound.muted = !!storage.setting('muted', false);
  const renderer = new T.Renderer($('board'));
  const samples = T.Samples.list();
  const history = new Ed.History(80);

  const app = {
    mode: 'play',          // 'play', 'build' or 'test'
    table: null,           // the table being played or edited
    game: null,
    paused: false,
    selected: -1,
    hover: -1,
    placing: null,         // palette key while placing a part
    ghost: null,
    drag: null,
    grid: storage.setting('grid', true) ? 10 : 0,
    pick: 'sample:0',
    lastPlace: 0,
    pointers: {}
  };

  // ---------- table choice ----------
  function loadDraft() {
    const d = storage.setting('draft', null);
    if (d) { const v = T.Table.validate(d.table); if (v.ok) { app.pick = d.pick || 'draft'; return v.table; } }
    return T.Table.clone(samples[0]);
  }

  function saveDraft() { storage.setSetting('draft', { table: app.table, pick: app.pick }); }

  function fillPicker() {
    const sel = $('tablePick');
    sel.textContent = '';
    const g1 = document.createElement('optgroup'); g1.label = 'Sample tables';
    samples.forEach((s, i) => { const o = document.createElement('option'); o.value = 'sample:' + i; o.textContent = s.name; g1.appendChild(o); });
    sel.appendChild(g1);
    const saved = storage.listTables();
    if (saved.length) {
      const g2 = document.createElement('optgroup'); g2.label = 'My tables';
      saved.forEach(s => { const o = document.createElement('option'); o.value = 'saved:' + s.name; o.textContent = s.name; g2.appendChild(o); });
      sel.appendChild(g2);
    }
    const o = document.createElement('option'); o.value = 'draft'; o.textContent = 'Table in progress: ' + app.table.name;
    if (!Array.from(sel.options).some(x => x.value === app.pick)) { sel.appendChild(o); sel.value = 'draft'; }
    else sel.value = app.pick;
  }

  function choose(value) {
    let t = null;
    if (value.startsWith('sample:')) t = samples[Number(value.slice(7))];
    else if (value.startsWith('saved:')) { const s = storage.listTables().find(r => r.name === value.slice(6)); t = s && s.table; }
    if (!t) return;
    if (app.mode === 'build') history.record(app.table);
    app.table = T.Table.clone(t);
    app.pick = value;
    app.selected = -1;
    saveDraft();
    afterTableChange();
    if (app.mode !== 'build') startGame(app.mode === 'test');
  }

  function afterTableChange() {
    $('nameInput').value = app.table.name;
    $('themeSelect').value = app.table.theme;
    $('tableTitle').textContent = app.table.name;
    const isSaved = storage.listTables().some(r => r.name.toLowerCase() === app.table.name.toLowerCase());
    $('deleteSavedBtn').hidden = !isSaved;
    fillPicker();
    updateSelInfo();
    updateBest();
  }

  // ---------- modes ----------
  function setMode(mode) {
    app.mode = mode;
    releaseAll();
    $('modePlay').setAttribute('aria-selected', mode !== 'build');
    $('modeBuild').setAttribute('aria-selected', mode === 'build');
    $('buildPanel').hidden = mode !== 'build';
    $('playPanel').hidden = mode === 'build';
    $('testBanner').hidden = mode !== 'test';
    $('newGameBtn').hidden = mode === 'build';
    $('pauseBtn').hidden = mode === 'build';
    $('touchPad').hidden = mode === 'build' || !isTouch();
    app.placing = null; app.ghost = null; app.drag = null;
    markPalette();
    setPaused(false);
    if (mode === 'build') { app.game = null; }
    else startGame(mode === 'test');
    layout();
  }

  function startGame(endless) {
    try {
      app.game = new T.Game(app.table, { endless: endless, onEvent: onGameEvent });
    } catch (e) {
      app.game = null;
      buildStatus('This table cannot be played: ' + e.message, true);
      return;
    }
    app.newBest = 0;
    updateBest();
  }

  function onGameEvent(name, data) {
    sound.play(name, data);
    if (name === 'gameOver' && app.mode === 'play') {
      app.newBest = storage.addScore(app.table.name, data.score);
      updateBest();
    }
  }

  function setPaused(p) {
    app.paused = p;
    if (app.game) app.game.paused = p;
    $('pauseCover').hidden = !p;
    $('pauseBtn').textContent = p ? 'Carry on' : 'Pause';
    if (p) releaseAll();
  }

  function releaseAll() {
    keys.left.clear(); keys.right.clear(); keys.launch.clear();
    app.pointers = {};
    if (app.game) app.game.setInput({ left: false, right: false, launch: false });
  }

  // ---------- HUD ----------
  let hudCache = '';
  function updateHud() {
    const g = app.game;
    if (!g) return;
    const ball = app.mode === 'test' ? 'Endless (test)' : (g.ballNo + ' of ' + g.ballCount);
    const key = g.score + '|' + ball + '|' + g.bonus + '|' + g.multiplier;
    if (key === hudCache) return;
    hudCache = key;
    $('scoreOut').textContent = g.score.toLocaleString('en-US');
    $('ballOut').textContent = ball;
    $('bonusOut').textContent = g.bonus.toLocaleString('en-US') + ' \u00d7 ' + g.multiplier;
  }

  function updateBest() {
    const list = storage.scores(app.table.name);
    const ol = $('bestOut');
    ol.textContent = '';
    if (!list.length) { const li = document.createElement('li'); li.textContent = 'No scores yet'; li.style.listStyle = 'none'; ol.appendChild(li); return; }
    list.forEach((s, i) => {
      const li = document.createElement('li');
      li.textContent = s.score.toLocaleString('en-US') + '  ' + (s.date || '');
      if (app.newBest === i + 1) li.className = 'new';
      ol.appendChild(li);
    });
  }

  // ---------- build panel ----------
  const PALETTE_COLORS = { rail: '#d9a845', arc: '#d9a845', flipperL: '#f4efe2', flipperR: '#f4efe2', thumper: '#e0644f', kickerL: '#ff9a3c', kickerR: '#ff9a3c', drop: '#3ad1c4', bullseye: '#d2382c', spinner: '#c6a0ff', lane: '#ffe07a', burrow: '#222', peg: '#f1ede2' };

  function buildPalette() {
    const box = $('palette');
    T.Parts.PALETTE.forEach(def => {
      const b = document.createElement('button');
      b.dataset.key = def.key;
      const sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.background = PALETTE_COLORS[def.key] || '#888';
      sw.style.borderRadius = /thumper|peg|lane|burrow/.test(def.key) ? '50%' : '3px';
      b.appendChild(sw);
      b.appendChild(document.createTextNode(def.label));
      b.title = T.Parts.CATALOG[def.make(0, 0).t].help;
      b.addEventListener('click', () => {
        app.placing = app.placing === def.key ? null : def.key;
        app.ghost = null;
        markPalette();
        buildStatus(app.placing ? 'Click the table to place the ' + def.label.toLowerCase() + '. Hold Shift to place more than one.' : '');
      });
      box.appendChild(b);
    });
    const th = $('themeSelect');
    T.Table.THEMES.forEach(t => { const o = document.createElement('option'); o.value = t.id; o.textContent = t.name; th.appendChild(o); });
    const help = $('partHelp');
    Object.keys(T.Parts.CATALOG).forEach(k => {
      const li = document.createElement('li');
      const b = document.createElement('b'); b.textContent = T.Parts.CATALOG[k].label + ': ';
      li.appendChild(b); li.appendChild(document.createTextNode(T.Parts.CATALOG[k].help));
      help.appendChild(li);
    });
  }

  function markPalette() {
    document.querySelectorAll('#palette button').forEach(b => b.classList.toggle('active', b.dataset.key === app.placing));
  }

  function updateSelInfo() {
    const p = app.table.parts[app.selected];
    const box = $('selInfo');
    box.textContent = '';
    const has = !!p;
    ['turnLeftBtn', 'turnRightBtn', 'flipBtn', 'copyBtn', 'removeBtn'].forEach(id => { $(id).disabled = !has; });
    if (!p) { box.textContent = 'Nothing selected. Click a part on the table.'; return; }
    const c = T.Parts.CATALOG[p.t];
    const b = document.createElement('b');
    b.textContent = (p.side ? (p.side === 'L' ? 'Left ' : 'Right ') + c.label.toLowerCase() : c.label);
    box.appendChild(b);
    box.appendChild(document.createElement('br'));
    box.appendChild(document.createTextNode(c.help));
    if (p.t === 'launcher') { $('removeBtn').disabled = true; $('copyBtn').disabled = true; $('flipBtn').disabled = true; $('turnLeftBtn').disabled = true; $('turnRightBtn').disabled = true; }
  }

  let statusTimer = 0;
  function buildStatus(text, isError) {
    const el = $('buildStatus');
    el.textContent = text || '';
    el.classList.toggle('error', !!isError);
    clearTimeout(statusTimer);
    if (text && !isError) statusTimer = setTimeout(() => { el.textContent = ''; }, 6000);
  }

  function edit(fn) {
    history.record(app.table);
    fn();
    changed();
  }

  function changed() {
    if (app.pick !== 'draft') {
      app.pick = 'draft';
    }
    saveDraft();
    fillPicker();
    updateSelInfo();
  }

  function selectedPart() { return app.table.parts[app.selected]; }

  function doRotate(deg) { const p = selectedPart(); if (p && p.t !== 'launcher') edit(() => Ed.rotate(p, deg)); }
  function doFlip() { const p = selectedPart(); if (p && p.t !== 'launcher') edit(() => Ed.flip(p)); }
  function doCopy() {
    const p = selectedPart(); if (!p || p.t === 'launcher') return;
    let idx = -1;
    edit(() => { idx = Ed.duplicate(app.table, app.selected); });
    if (idx >= 0) app.selected = idx; else buildStatus('The table is full.', true);
    updateSelInfo();
  }
  function doRemove() {
    const p = selectedPart(); if (!p) return;
    if (p.t === 'launcher') { buildStatus('Every table needs its launcher. Drag it to move it.', true); return; }
    edit(() => Ed.remove(app.table, app.selected));
    app.selected = -1;
    sound.play('remove');
    updateSelInfo();
  }
  function doUndo() {
    const t = history.undo(app.table);
    if (t) { app.table = t; app.selected = -1; changed(); afterTableChange(); }
  }
  function doRedo() {
    const t = history.redo(app.table);
    if (t) { app.table = t; app.selected = -1; changed(); afterTableChange(); }
  }

  // ---------- pointer on the board ----------
  const board = $('board');

  function isTouch() { return ('ontouchstart' in globalThis) || (navigator.maxTouchPoints > 0); }

  board.addEventListener('pointerdown', e => {
    sound.unlock();
    const pt = renderer.toTable(e.clientX, e.clientY);
    if (app.mode === 'build') { buildPointerDown(e, pt); return; }
    if (app.paused) return;
    // Play: right lane bottom launches, otherwise the half of the table picks the paddle.
    let role;
    const L = T.Table.launcherOf(app.game ? app.game.table : app.table);
    if (pt.x > L.x - 30 && pt.y > L.y - 260) role = 'launch';
    else role = pt.x < T.Samples.MID ? 'left' : 'right';
    app.pointers[e.pointerId] = role;
    try { board.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
    applyInput();
    e.preventDefault();
  });

  function endPointer(e) {
    if (app.mode === 'build') { buildPointerUp(e); return; }
    delete app.pointers[e.pointerId];
    applyInput();
  }
  board.addEventListener('pointerup', endPointer);
  board.addEventListener('pointercancel', endPointer);
  board.addEventListener('contextmenu', e => e.preventDefault());

  board.addEventListener('pointermove', e => {
    if (app.mode !== 'build') return;
    const pt = renderer.toTable(e.clientX, e.clientY);
    if (app.placing) {
      const def = T.Parts.PALETTE.find(d => d.key === app.placing);
      app.ghost = def.make(Ed.snap(pt.x, app.grid), Ed.snap(pt.y, app.grid));
      return;
    }
    const d = app.drag;
    if (d) {
      const p = app.table.parts[d.index];
      if (!p) return;
      if (!d.recorded && Math.hypot(pt.x - d.startX, pt.y - d.startY) > 2) { history.record(d.before); d.recorded = true; }
      if (!d.recorded) return;
      if (d.handle) Ed.moveHandle(p, d.handle, pt.x, pt.y, app.grid);
      else Ed.moveTo(p, pt.x - d.offX, pt.y - d.offY, app.grid);
      return;
    }
    app.hover = Ed.hitTest(app.table, pt.x, pt.y, 8);
    board.style.cursor = app.hover >= 0 ? 'move' : 'default';
  });

  board.addEventListener('pointerleave', () => { app.ghost = null; app.hover = -1; });

  function buildPointerDown(e, pt) {
    if (app.placing) {
      const key = app.placing;
      let idx = -1;
      edit(() => { idx = Ed.add(app.table, key, pt.x, pt.y, app.grid); });
      if (idx < 0) { buildStatus('The table is full (' + T.Table.MAX_PARTS + ' parts).', true); return; }
      app.selected = idx;
      sound.play('place');
      if (!e.shiftKey) { app.placing = null; app.ghost = null; markPalette(); buildStatus(''); }
      updateSelInfo();
      return;
    }
    const sel = selectedPart();
    const handle = sel ? Ed.hitHandle(sel, pt.x, pt.y, isTouch() ? 22 : 14) : null;
    let index = app.selected;
    if (!handle) index = Ed.hitTest(app.table, pt.x, pt.y, isTouch() ? 16 : 8);
    app.selected = index;
    updateSelInfo();
    if (index < 0) return;
    const p = app.table.parts[index];
    const c = T.Parts.centre(p);
    app.drag = { index: index, handle: handle, offX: pt.x - c.x, offY: pt.y - c.y, startX: pt.x, startY: pt.y, before: T.Table.clone(app.table), recorded: false };
    try { board.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
    e.preventDefault();
  }

  function buildPointerUp() {
    if (app.drag && app.drag.recorded) changed();
    app.drag = null;
  }

  // ---------- keyboard ----------
  const keys = { left: new Set(), right: new Set(), launch: new Set() };
  const KEYMAP = {
    KeyZ: 'left', ShiftLeft: 'left', ArrowLeft: 'left',
    Slash: 'right', ShiftRight: 'right', ArrowRight: 'right',
    Space: 'launch', ArrowDown: 'launch', Enter: 'launch'
  };

  function applyInput() {
    if (!app.game) return;
    const roles = Object.values(app.pointers);
    app.game.setInput({
      left: keys.left.size > 0 || roles.includes('left'),
      right: keys.right.size > 0 || roles.includes('right'),
      launch: keys.launch.size > 0 || roles.includes('launch')
    });
  }

  function typingTarget(e) {
    const t = e.target;
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  }

  document.addEventListener('keydown', e => {
    if (typingTarget(e) || document.querySelector('dialog[open]')) return;
    sound.unlock();
    if (app.mode === 'build') { buildKey(e); return; }
    const role = KEYMAP[e.code];
    if (role) {
      e.preventDefault();
      if (!app.paused) { keys[role].add(e.code); applyInput(); }
      return;
    }
    if (e.code === 'KeyP') togglePause();
    else if (e.code === 'KeyM') toggleMute();
    else if (e.code === 'KeyN' && app.mode === 'play') newGame();
    else if ((e.code === 'Escape' || e.code === 'KeyB') && app.mode === 'test') setMode('build');
  });

  document.addEventListener('keyup', e => {
    const role = KEYMAP[e.code];
    if (role) { keys[role].delete(e.code); applyInput(); }
  });

  globalThis.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden && app.mode !== 'build' && app.game && !app.game.over) setPaused(true); });

  function buildKey(e) {
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && e.code === 'KeyZ') { e.preventDefault(); if (e.shiftKey) doRedo(); else doUndo(); return; }
    if (ctrl && e.code === 'KeyY') { e.preventDefault(); doRedo(); return; }
    if (ctrl) return;
    const p = selectedPart();
    switch (e.code) {
      case 'Delete': case 'Backspace': e.preventDefault(); doRemove(); break;
      case 'KeyQ': doRotate(e.shiftKey ? -5 : -15); break;
      case 'KeyE': doRotate(e.shiftKey ? 5 : 15); break;
      case 'KeyF': doFlip(); break;
      case 'KeyD': doCopy(); break;
      case 'KeyG': $('gridCheck').checked = !$('gridCheck').checked; setGrid(); break;
      case 'KeyT': setMode('test'); break;
      case 'KeyM': toggleMute(); break;
      case 'Escape': app.placing = null; app.ghost = null; app.selected = -1; markPalette(); updateSelInfo(); break;
      case 'ArrowLeft': case 'ArrowRight': case 'ArrowUp': case 'ArrowDown': {
        if (!p) return;
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.code === 'ArrowLeft' ? -step : e.code === 'ArrowRight' ? step : 0;
        const dy = e.code === 'ArrowUp' ? -step : e.code === 'ArrowDown' ? step : 0;
        edit(() => Ed.move(p, dx, dy));
        break;
      }
      default: break;
    }
  }

  // ---------- buttons ----------
  function togglePause() { if (app.mode !== 'build' && app.game && !app.game.over) setPaused(!app.paused); }
  function toggleMute() {
    sound.muted = !sound.muted;
    storage.setSetting('muted', sound.muted);
    $('muteBtn').textContent = 'Sound: ' + (sound.muted ? 'off' : 'on');
  }
  function newGame() { setPaused(false); startGame(app.mode === 'test'); hudCache = ''; }
  function setGrid() {
    app.grid = $('gridCheck').checked ? 10 : 0;
    storage.setSetting('grid', !!app.grid);
  }

  $('modePlay').addEventListener('click', () => { sound.unlock(); setMode('play'); });
  $('modeBuild').addEventListener('click', () => setMode('build'));
  $('tablePick').addEventListener('change', e => choose(e.target.value));
  $('newGameBtn').addEventListener('click', () => { sound.unlock(); newGame(); });
  $('pauseBtn').addEventListener('click', togglePause);
  $('muteBtn').addEventListener('click', () => { sound.unlock(); toggleMute(); });
  $('helpBtn').addEventListener('click', () => { setPaused(app.mode !== 'build' && app.game && !app.game.over ? true : app.paused); $('helpDlg').showModal(); });
  $('turnLeftBtn').addEventListener('click', () => doRotate(-15));
  $('turnRightBtn').addEventListener('click', () => doRotate(15));
  $('flipBtn').addEventListener('click', doFlip);
  $('copyBtn').addEventListener('click', doCopy);
  $('removeBtn').addEventListener('click', doRemove);
  $('undoBtn').addEventListener('click', doUndo);
  $('redoBtn').addEventListener('click', doRedo);
  $('gridCheck').checked = !!app.grid;
  $('gridCheck').addEventListener('change', setGrid);
  $('testBtn').addEventListener('click', () => { sound.unlock(); setMode('test'); });

  $('nameInput').addEventListener('change', e => {
    const name = T.Table.cleanName(e.target.value);
    edit(() => { app.table.name = name; });
    afterTableChange();
  });
  $('themeSelect').addEventListener('change', e => { edit(() => { app.table.theme = T.Table.themeById(e.target.value).id; }); });

  $('blankBtn').addEventListener('click', () => {
    edit(() => { app.table = T.Samples.blank(); });
    app.selected = -1;
    afterTableChange();
    buildStatus('Started a blank table. Undo brings the old one back.');
  });

  // Ask a yes/no question in a page dialog (browser confirm() is blocked in some frames).
  function ask(message, yesLabel, then) {
    const dlg = $('askDlg');
    $('askText').textContent = message;
    $('askYes').textContent = yesLabel;
    dlg.returnValue = '';
    dlg.addEventListener('close', function onClose() {
      dlg.removeEventListener('close', onClose);
      if (dlg.returnValue === 'yes') then();
    });
    dlg.showModal();
  }

  $('saveBtn').addEventListener('click', () => {
    const exists = storage.listTables().some(r => r.name.toLowerCase() === app.table.name.toLowerCase());
    if (exists && app.pick !== 'saved:' + app.table.name) {
      ask('You already have a saved table called "' + app.table.name + '". Replace it?', 'Replace', saveNow);
    } else saveNow();
  });

  function saveNow() {
    if (storage.saveTable(app.table)) {
      app.pick = 'saved:' + app.table.name;
      saveDraft();
      afterTableChange();
      buildStatus('Saved "' + app.table.name + '" in this browser.');
    } else buildStatus('Could not save. This browser may have storage turned off or full.', true);
  }

  $('deleteSavedBtn').addEventListener('click', () => {
    ask('Delete the saved copy of "' + app.table.name + '"? The table stays open here.', 'Delete', deleteNow);
  });

  function deleteNow() {
    storage.deleteTable(app.table.name);
    app.pick = 'draft';
    saveDraft();
    afterTableChange();
    buildStatus('Deleted the saved copy.');
  }

  function openShare(importing) {
    $('shareTitle').textContent = importing ? 'Load from text' : 'Share as text';
    $('shareHint').textContent = importing ? 'Paste table text that someone shared with you.' : 'Copy this text and send it to a friend. They can paste it with Load from text.';
    $('shareText').value = importing ? '' : T.Table.encode(app.table);
    $('shareText').readOnly = !importing;
    $('shareCopy').hidden = importing;
    $('shareLoad').hidden = !importing;
    $('shareError').textContent = '';
    $('shareDlg').showModal();
    if (importing) $('shareText').focus(); else $('shareText').select();
  }
  $('shareBtn').addEventListener('click', () => openShare(false));
  $('importBtn').addEventListener('click', () => openShare(true));
  $('shareCopy').addEventListener('click', () => {
    const text = $('shareText').value;
    const done = () => { $('shareError').classList.remove('error'); $('shareError').textContent = 'Copied.'; };
    const fallback = () => {
      let ok = false;
      try { $('shareText').select(); ok = document.execCommand('copy'); } catch (e) { ok = false; }
      if (ok) done();
      else { $('shareError').classList.remove('error'); $('shareError').textContent = 'The text is selected. Copy it with Ctrl+C or your menu.'; }
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback);
      else fallback();
    } catch (e) { fallback(); }
  });
  $('shareLoad').addEventListener('click', () => {
    const r = T.Table.decode($('shareText').value);
    if (!r.ok) { $('shareError').classList.add('error'); $('shareError').textContent = r.error; return; }
    edit(() => { app.table = r.table; });
    app.selected = -1;
    afterTableChange();
    $('shareDlg').close();
    buildStatus('Loaded "' + r.table.name + '". Save it to keep it in this browser.');
  });

  ['touchLeft', 'touchRight', 'touchLaunch'].forEach(id => {
    const role = id === 'touchLeft' ? 'left' : id === 'touchRight' ? 'right' : 'launch';
    const el = $(id);
    el.addEventListener('pointerdown', e => { sound.unlock(); app.pointers['t' + e.pointerId] = role; applyInput(); e.preventDefault(); });
    const up = e => { delete app.pointers['t' + e.pointerId]; applyInput(); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', up);
  });

  // ---------- layout and loop ----------
  function layout() {
    const stage = $('stage');
    const r = stage.getBoundingClientRect();
    const narrow = globalThis.innerWidth <= 900;
    const h = narrow ? Math.max(420, globalThis.innerHeight - 70) : r.height - 12;
    renderer.resize(r.width - 12, h);
  }
  globalThis.addEventListener('resize', layout);

  let last = 0;
  function frame(ts) {
    const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0;
    last = ts;
    if (app.mode === 'build') {
      renderer.draw(app.table, null, { selected: app.selected, hover: app.hover, grid: app.grid ? 20 : 0, ghost: app.ghost }, ts / 1000);
    } else if (app.game) {
      app.game.update(dt);
      renderer.draw(app.game.table, app.game, null, ts / 1000);
      updateHud();
    }
    requestAnimationFrame(frame);
  }

  // ---------- start ----------
  app.table = loadDraft();
  buildPalette();
  $('muteBtn').textContent = 'Sound: ' + (sound.muted ? 'off' : 'on');
  afterTableChange();
  setMode('play');
  requestAnimationFrame(frame);

  T.app = app; // handy for poking at in the browser console
})(globalThis.Tinker = globalThis.Tinker || {});
