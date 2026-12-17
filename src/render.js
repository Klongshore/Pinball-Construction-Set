/* Tinkertilt drawing on a canvas. */
(function (T) {
  'use strict';

  const Parts = T.Parts;
  const BORDER = 18;

  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.scale = 1;
      this.bgKey = '';
      this.bg = null;
    }

    // Fit the table into a box of cssW x cssH pixels.
    resize(cssW, cssH) {
      const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
      const fullW = T.W + BORDER * 2, fullH = T.H + BORDER * 2;
      const s = Math.max(0.2, Math.min(cssW / fullW, cssH / fullH));
      this.cssScale = s;
      this.canvas.style.width = Math.round(fullW * s) + 'px';
      this.canvas.style.height = Math.round(fullH * s) + 'px';
      this.canvas.width = Math.round(fullW * s * dpr);
      this.canvas.height = Math.round(fullH * s * dpr);
      this.scale = s * dpr;
      this.bgKey = '';
    }

    // Pointer position (client pixels) to table units.
    toTable(clientX, clientY) {
      const r = this.canvas.getBoundingClientRect();
      const s = r.width / (T.W + BORDER * 2);
      return { x: (clientX - r.left) / s - BORDER, y: (clientY - r.top) / s - BORDER };
    }

    background(theme, grid) {
      const key = theme.id + '|' + this.canvas.width + '|' + (grid ? 1 : 0);
      if (key === this.bgKey && this.bg) return this.bg;
      const c = (typeof OffscreenCanvas !== 'undefined') ? new OffscreenCanvas(this.canvas.width, this.canvas.height) : document.createElement('canvas');
      c.width = this.canvas.width; c.height = this.canvas.height;
      const g = c.getContext('2d');
      g.setTransform(this.scale, 0, 0, this.scale, 0, 0);
      // Wooden cabinet rim.
      const wood = g.createLinearGradient(0, 0, T.W + BORDER * 2, 0);
      wood.addColorStop(0, '#5a3418'); wood.addColorStop(0.5, '#8a5428'); wood.addColorStop(1, '#4a2a12');
      g.fillStyle = wood;
      g.fillRect(0, 0, T.W + BORDER * 2, T.H + BORDER * 2);
      g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 1;
      for (let y = 6; y < T.H + BORDER * 2; y += 11) { g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(200, y + 4, 400, y - 4, T.W + BORDER * 2, y + 2); g.stroke(); }
      g.translate(BORDER, BORDER);
      // Playfield paint.
      const field = g.createLinearGradient(0, 0, 0, T.H);
      field.addColorStop(0, theme.top); field.addColorStop(1, theme.bottom);
      g.fillStyle = field;
      g.fillRect(0, 0, T.W, T.H);
      const glow = g.createRadialGradient(278, 260, 20, 278, 260, 420);
      glow.addColorStop(0, hexA(theme.accent, 0.22)); glow.addColorStop(1, hexA(theme.accent, 0));
      g.fillStyle = glow; g.fillRect(0, 0, T.W, T.H);
      // Pinstripes and a big faint cog, the Tinkertilt mark.
      g.save();
      g.beginPath(); g.rect(0, 0, T.W, T.H); g.clip();
      g.strokeStyle = hexA(theme.glow, 0.035); g.lineWidth = 6;
      for (let x = -T.H; x < T.W; x += 34) { g.beginPath(); g.moveTo(x, T.H); g.lineTo(x + T.H, 0); g.stroke(); }
      g.translate(278, 520);
      g.fillStyle = hexA(theme.glow, 0.05);
      g.beginPath();
      const teeth = 12;
      for (let i = 0; i < teeth * 2; i++) {
        const a = i * Math.PI / teeth, r = i % 2 ? 150 : 175;
        const a2 = a + Math.PI / teeth;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.lineTo(Math.cos(a2) * r, Math.sin(a2) * r);
      }
      g.closePath(); g.fill();
      g.globalCompositeOperation = 'destination-out';
      g.beginPath(); g.arc(0, 0, 70, 0, Math.PI * 2); g.fill();
      g.globalCompositeOperation = 'source-over';
      g.restore();
      if (grid) {
        g.strokeStyle = 'rgba(255,255,255,0.07)'; g.lineWidth = 1;
        for (let x = 0; x <= T.W; x += grid) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, T.H); g.stroke(); }
        for (let y = 0; y <= T.H; y += grid) { g.beginPath(); g.moveTo(0, y); g.lineTo(T.W, y); g.stroke(); }
      }
      // Bottom drain shadow.
      const dr = g.createLinearGradient(0, T.H - 60, 0, T.H);
      dr.addColorStop(0, 'rgba(0,0,0,0)'); dr.addColorStop(1, 'rgba(0,0,0,0.55)');
      g.fillStyle = dr; g.fillRect(0, T.H - 60, T.W, 60);
      this.bg = c; this.bgKey = key;
      return c;
    }

    // Look up a part's live state in the game, by part index.
    liveIndex(game) {
      if (!game) return null;
      if (game._live) return game._live;
      const m = { flipper: {}, drop: {}, spinner: {}, lane: {}, burrow: {} };
      game.flippers.forEach(f => { m.flipper[f.i] = f; });
      game.drops.forEach(d => { m.drop[d.i] = d; });
      game.spinners.forEach(s => { m.spinner[s.i] = s; });
      game.lanes.forEach(l => { m.lane[l.i] = l; });
      game.burrows.forEach(b => { m.burrow[b.i] = b; });
      game._live = m;
      return m;
    }

    draw(table, game, ed, time) {
      const g = this.ctx, theme = T.Table.themeById(table.theme);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(this.background(theme, ed && ed.grid ? ed.grid : 0), 0, 0);
      g.setTransform(this.scale, 0, 0, this.scale, this.scale * BORDER, this.scale * BORDER);
      const live = this.liveIndex(game);
      g.save();
      g.beginPath(); g.rect(-2, -2, T.W + 4, T.H + 4); g.clip();
      // Lights and flat things first, then raised parts, then rails on top.
      const order = ['lane', 'burrow', 'launcher', 'spinner', 'drop', 'bullseye', 'kicker', 'peg', 'thumper', 'flipper', 'arc', 'rail'];
      for (const type of order) {
        table.parts.forEach((p, i) => {
          if (p.t !== type) return;
          const rt = game ? game.rt[i] : null;
          this.part(p, i, theme, rt, live, game, time || 0);
        });
      }
      if (game && game.state !== 'held' && game.state !== 'over') this.ball(game.ball);
      if (game && game.state === 'held') this.ball(game.ball, 0.6);
      if (ed) this.editorOverlay(table, ed, theme);
      g.restore();
      if (game && game.message) this.message(game.message, theme);
    }

    brass(pathFn, width) {
      const g = this.ctx;
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = width + 3; g.save(); g.translate(2, 3); pathFn(); g.stroke(); g.restore();
      g.strokeStyle = '#a8792a'; g.lineWidth = width; pathFn(); g.stroke();
      g.strokeStyle = 'rgba(255,232,160,0.75)'; g.lineWidth = Math.max(1, width * 0.3); g.save(); g.translate(-0.8, -0.8); pathFn(); g.stroke(); g.restore();
    }

    part(p, i, theme, rt, live, game, time) {
      const g = this.ctx, flash = rt ? rt.flash : 0, S = Parts.SIZES;
      switch (p.t) {
        case 'rail':
          this.brass(() => { g.beginPath(); g.moveTo(p.ax, p.ay); g.lineTo(p.bx, p.by); }, S.railRad * 2);
          break;
        case 'arc': {
          const pts = Parts.arcPoints(p);
          this.brass(() => { g.beginPath(); pts.forEach((q, k) => k ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)); }, S.railRad * 2);
          break;
        }
        case 'thumper': {
          const r = S.thumperR + flash * 3;
          g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(p.x + 3, p.y + 4, r, 0, Math.PI * 2); g.fill();
          if (flash > 0) { g.fillStyle = hexA(theme.glow, 0.35 * flash); g.beginPath(); g.arc(p.x, p.y, r + 14, 0, Math.PI * 2); g.fill(); }
          g.fillStyle = '#20242a'; g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2); g.fill();
          g.fillStyle = theme.accent; g.beginPath(); g.arc(p.x, p.y, r - 4, 0, Math.PI * 2); g.fill();
          const cap = g.createRadialGradient(p.x - 5, p.y - 6, 2, p.x, p.y, r - 8);
          cap.addColorStop(0, '#ffffff'); cap.addColorStop(1, flash > 0.3 ? theme.glow : '#d9d4c4');
          g.fillStyle = cap; g.beginPath(); g.arc(p.x, p.y, r - 9, 0, Math.PI * 2); g.fill();
          g.strokeStyle = theme.accent; g.lineWidth = 2;
          g.beginPath();
          for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * Math.PI * 2 / 5; g.moveTo(p.x, p.y); g.lineTo(p.x + Math.cos(a) * 8, p.y + Math.sin(a) * 8); }
          g.stroke();
          break;
        }
        case 'peg':
          g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(p.x + 2, p.y + 3, S.pegR, 0, Math.PI * 2); g.fill();
          g.fillStyle = flash > 0.2 ? theme.glow : '#f1ede2'; g.beginPath(); g.arc(p.x, p.y, S.pegR, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#7d6a4e'; g.beginPath(); g.arc(p.x, p.y, 3, 0, Math.PI * 2); g.fill();
          break;
        case 'kicker': {
          const k = Parts.kickerPoints(p);
          g.fillStyle = 'rgba(0,0,0,0.35)';
          g.beginPath(); k.forEach((q, n) => n ? g.lineTo(q.x + 3, q.y + 4) : g.moveTo(q.x + 3, q.y + 4)); g.closePath(); g.fill();
          g.fillStyle = '#1d2026';
          g.beginPath(); k.forEach((q, n) => n ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)); g.closePath(); g.fill();
          g.strokeStyle = '#e9e4d6'; g.lineWidth = 6; g.lineJoin = 'round'; g.stroke();
          g.strokeStyle = flash > 0.2 ? theme.glow : theme.accent; g.lineWidth = 7; g.lineCap = 'round';
          g.beginPath(); g.moveTo(k[2].x, k[2].y); g.lineTo(k[0].x, k[0].y); g.stroke();
          const cx = (k[0].x + k[1].x + k[2].x) / 3, cy = (k[0].y + k[1].y + k[2].y) / 3;
          g.fillStyle = hexA(theme.accent, 0.5 + flash * 0.5); g.beginPath(); g.arc(cx, cy, 5, 0, Math.PI * 2); g.fill();
          break;
        }
        case 'drop': {
          const d = live && live.drop[i];
          const s = Parts.centredSeg(p, S.dropLen);
          if (d && d.down) {
            g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 6; g.lineCap = 'butt';
            g.beginPath(); g.moveTo(s.ax, s.ay); g.lineTo(s.bx, s.by); g.stroke();
          } else {
            g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 11; g.lineCap = 'butt';
            g.beginPath(); g.moveTo(s.ax + 2, s.ay + 4); g.lineTo(s.bx + 2, s.by + 4); g.stroke();
            g.strokeStyle = flash > 0.2 ? '#ffffff' : theme.accent; g.lineWidth = 10;
            g.beginPath(); g.moveTo(s.ax, s.ay); g.lineTo(s.bx, s.by); g.stroke();
            g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 2;
            g.beginPath(); g.moveTo(s.ax, s.ay); g.lineTo(s.bx, s.by); g.stroke();
          }
          break;
        }
        case 'bullseye': {
          const s = Parts.centredSeg(p, S.bullLen);
          g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 11; g.lineCap = 'round';
          g.beginPath(); g.moveTo(s.ax + 2, s.ay + 4); g.lineTo(s.bx + 2, s.by + 4); g.stroke();
          g.strokeStyle = '#f4efe2'; g.lineWidth = 10;
          g.beginPath(); g.moveTo(s.ax, s.ay); g.lineTo(s.bx, s.by); g.stroke();
          g.fillStyle = flash > 0.2 ? theme.glow : '#d2382c';
          g.beginPath(); g.arc(p.x, p.y, 5, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#f4efe2'; g.beginPath(); g.arc(p.x, p.y, 2.2, 0, Math.PI * 2); g.fill();
          break;
        }
        case 'spinner': {
          const sp = live && live.spinner[i];
          const s = Parts.centredSeg(p, S.spinLen);
          g.strokeStyle = '#8b8f97'; g.lineWidth = 2; g.lineCap = 'round';
          g.beginPath(); g.moveTo(s.ax, s.ay); g.lineTo(s.bx, s.by); g.stroke();
          const ang = sp ? sp.angle : 0.6;
          const w = 3 + 7 * Math.abs(Math.cos(ang));
          const nx = -(s.by - s.ay) / S.spinLen, ny = (s.bx - s.ax) / S.spinLen;
          g.fillStyle = flash > 0.2 ? theme.glow : hexA(theme.glow, 0.85);
          g.beginPath();
          g.moveTo(s.ax + nx * w * 0.5, s.ay + ny * w * 0.5); g.lineTo(s.bx + nx * w * 0.5, s.by + ny * w * 0.5);
          g.lineTo(s.bx - nx * w * 0.5, s.by - ny * w * 0.5); g.lineTo(s.ax - nx * w * 0.5, s.ay - ny * w * 0.5);
          g.closePath(); g.fill();
          g.fillStyle = '#c8ccd3';
          g.beginPath(); g.arc(s.ax, s.ay, 3, 0, Math.PI * 2); g.arc(s.bx, s.by, 3, 0, Math.PI * 2); g.fill();
          break;
        }
        case 'lane': {
          const l = live && live.lane[i];
          const lit = l ? l.lit : false;
          if (lit || flash > 0) { g.fillStyle = hexA(theme.glow, lit ? 0.35 : 0.2 * flash); g.beginPath(); g.arc(p.x, p.y, S.laneR + 9, 0, Math.PI * 2); g.fill(); }
          g.fillStyle = lit ? theme.glow : 'rgba(0,0,0,0.35)';
          g.beginPath(); g.arc(p.x, p.y, S.laneR - 3, 0, Math.PI * 2); g.fill();
          g.strokeStyle = lit ? '#ffffff' : hexA(theme.accent, 0.9); g.lineWidth = 2;
          g.beginPath(); g.arc(p.x, p.y, S.laneR, 0, Math.PI * 2); g.stroke();
          g.fillStyle = lit ? hexA(theme.accent, 0.9) : hexA(theme.glow, 0.5);
          g.beginPath(); g.moveTo(p.x, p.y - 6); g.lineTo(p.x + 5, p.y + 4); g.lineTo(p.x - 5, p.y + 4); g.closePath(); g.fill();
          break;
        }
        case 'burrow': {
          const d = Parts.burrowDir(p);
          g.strokeStyle = hexA(theme.glow, 0.25 + flash * 0.6); g.lineWidth = 3; g.lineCap = 'round';
          g.beginPath(); g.moveTo(p.x + d.x * 22, p.y + d.y * 22); g.lineTo(p.x + d.x * 40, p.y + d.y * 40); g.stroke();
          g.beginPath();
          g.moveTo(p.x + d.x * 46, p.y + d.y * 46);
          g.lineTo(p.x + d.x * 36 - d.y * 6, p.y + d.y * 36 + d.x * 6);
          g.lineTo(p.x + d.x * 36 + d.y * 6, p.y + d.y * 36 - d.x * 6);
          g.closePath(); g.fillStyle = hexA(theme.glow, 0.25 + flash * 0.6); g.fill();
          const rim = g.createRadialGradient(p.x, p.y, 4, p.x, p.y, S.burrowR + 3);
          rim.addColorStop(0, '#000'); rim.addColorStop(0.7, '#0b0b0e'); rim.addColorStop(1, flash > 0.2 ? theme.glow : '#6b5a3a');
          g.fillStyle = rim; g.beginPath(); g.arc(p.x, p.y, S.burrowR + 3, 0, Math.PI * 2); g.fill();
          break;
        }
        case 'launcher': {
          const off = game ? game.pull * 28 : 0;
          g.fillStyle = '#2b2b30'; g.fillRect(p.x - 4, p.y + off, 8, T.H - p.y - off + 4);
          g.fillStyle = '#c33b2b'; g.fillRect(p.x - 13, p.y - 4 + off, 26, 8);
          g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(p.x - 13, p.y - 4 + off, 26, 2);
          // spring coils
          g.strokeStyle = '#9aa0a8'; g.lineWidth = 2;
          for (let k = 0; k < 5; k++) { const y = p.y + 8 + off + k * (T.H - p.y - 10 - off) / 5; g.beginPath(); g.moveTo(p.x - 8, y); g.lineTo(p.x + 8, y + 4); g.stroke(); }
          break;
        }
        case 'flipper': {
          const f = live && live.flipper[i];
          const angle = f ? f.angle : Parts.flipperAngles(p).rest;
          this.flipperShape(p.x, p.y, angle, theme, true);
          this.flipperShape(p.x, p.y, angle, theme, false);
          break;
        }
        default: break;
      }
    }

    flipperShape(px, py, angle, theme, shadow) {
      const g = this.ctx, S = Parts.SIZES, L = S.flipLen, rb = S.flipRb, rt = S.flipRt;
      g.save();
      g.translate(px + (shadow ? 3 : 0), py + (shadow ? 5 : 0));
      g.rotate(angle);
      const off = Math.asin((rb - rt) / L);
      g.beginPath();
      g.arc(0, 0, rb, Math.PI / 2 - off, Math.PI * 1.5 + off);
      g.arc(L, 0, rt, -Math.PI / 2 + off, Math.PI / 2 - off);
      g.closePath();
      if (shadow) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fill(); g.restore(); return; }
      const grad = g.createLinearGradient(0, -rb, 0, rb);
      grad.addColorStop(0, '#fffdf4'); grad.addColorStop(1, '#cfc7b1');
      g.fillStyle = grad; g.fill();
      g.strokeStyle = theme.accent; g.lineWidth = 3; g.stroke();
      g.fillStyle = '#7d6a4e'; g.beginPath(); g.arc(0, 0, 4, 0, Math.PI * 2); g.fill();
      g.restore();
    }

    ball(b, alpha) {
      const g = this.ctx;
      g.save();
      if (alpha != null) g.globalAlpha = alpha;
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(b.x + 3, b.y + 4, b.r, 0, Math.PI * 2); g.fill();
      const grad = g.createRadialGradient(b.x - 4, b.y - 5, 1, b.x, b.y, b.r);
      grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.35, '#d5d9df'); grad.addColorStop(1, '#5d6570');
      g.fillStyle = grad; g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.fill();
      g.restore();
    }

    message(text, theme) {
      const g = this.ctx;
      g.setTransform(this.scale, 0, 0, this.scale, this.scale * BORDER, this.scale * BORDER);
      g.font = 'bold 34px Georgia, "Times New Roman", serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const w = g.measureText(text).width + 40;
      g.fillStyle = 'rgba(0,0,0,0.6)';
      g.fillRect(278 - w / 2, 610, w, 56);
      g.strokeStyle = theme.accent; g.lineWidth = 2; g.strokeRect(278 - w / 2, 610, w, 56);
      g.fillStyle = theme.glow; g.fillText(text, 278, 639);
    }

    editorOverlay(table, ed, theme) {
      const g = this.ctx;
      if (ed.hover != null && ed.hover >= 0 && ed.hover !== ed.selected) this.outline(table.parts[ed.hover], 'rgba(255,255,255,0.35)');
      if (ed.selected != null && ed.selected >= 0 && table.parts[ed.selected]) {
        const p = table.parts[ed.selected];
        this.outline(p, '#ffffff');
        for (const h of T.Editor.handles(p)) {
          g.fillStyle = theme.accent; g.strokeStyle = '#fff'; g.lineWidth = 2;
          g.beginPath(); g.arc(h.x, h.y, 8, 0, Math.PI * 2); g.fill(); g.stroke();
        }
        if (p.t === 'arc') { g.fillStyle = '#fff'; g.beginPath(); g.arc(p.x, p.y, 3, 0, Math.PI * 2); g.fill(); }
      }
      if (ed.ghost) {
        g.save(); g.globalAlpha = 0.55;
        this.part(ed.ghost, -1, theme, null, null, null, 0);
        g.restore();
      }
    }

    outline(p, color) {
      const g = this.ctx;
      g.save();
      g.setLineDash([6, 5]); g.strokeStyle = color; g.lineWidth = 2;
      g.beginPath();
      if (p.t === 'rail') { g.moveTo(p.ax, p.ay); g.lineTo(p.bx, p.by); g.lineWidth = 16; g.globalAlpha = 0.5; }
      else if (p.t === 'arc') { Parts.arcPoints(p).forEach((q, k) => k ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)); g.lineWidth = 16; g.globalAlpha = 0.5; }
      else if (p.t === 'kicker') { const k = Parts.kickerPoints(p); const cx = (k[0].x + k[1].x + k[2].x) / 3, cy = (k[0].y + k[1].y + k[2].y) / 3; g.arc(cx, cy, 52, 0, Math.PI * 2); }
      else if (p.t === 'flipper') { const a = Parts.flipperAngles(p).rest; g.arc(p.x + Math.cos(a) * 36, p.y + Math.sin(a) * 36, 46, 0, Math.PI * 2); }
      else { const r = { thumper: 32, peg: 15, lane: 20, burrow: 22, drop: 24, bullseye: 22, spinner: 30, launcher: 22 }[p.t] || 24; g.arc(p.x, p.y, r, 0, Math.PI * 2); }
      g.stroke();
      g.restore();
    }
  }

  Renderer.BORDER = BORDER;
  T.Renderer = Renderer;
})(globalThis.Tinker = globalThis.Tinker || {});
