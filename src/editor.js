/* Tinkertilt editor logic: picking, moving, turning and editing parts. No DOM here. */
(function (T) {
  'use strict';

  const Parts = T.Parts, P = T.Physics;

  function segDist(x, y, ax, ay, bx, by) {
    const c = P.closestOnSeg(x, y, ax, ay, bx, by);
    return Math.hypot(x - c.x, y - c.y);
  }

  function normAngle(a) { a %= 360; return a < 0 ? a + 360 : a; }

  // How far (x, y) is from a part, in table units. Small means "on it".
  function distance(p, x, y) {
    switch (p.t) {
      case 'rail': return segDist(x, y, p.ax, p.ay, p.bx, p.by);
      case 'arc': {
        const d = Math.abs(Math.hypot(x - p.x, y - p.y) - p.r);
        let a1 = p.a1; while (a1 <= p.a0) a1 += 360;
        const ang = Math.atan2(y - p.y, x - p.x) * 180 / Math.PI;
        let rel = normAngle(ang - p.a0);
        return rel <= (a1 - p.a0) ? d : Infinity;
      }
      case 'flipper': {
        const a = Parts.flipperAngles(p).rest, L = Parts.SIZES.flipLen;
        return segDist(x, y, p.x, p.y, p.x + Math.cos(a) * L, p.y + Math.sin(a) * L) - 8;
      }
      case 'kicker': {
        const k = Parts.kickerPoints(p);
        if (inTriangle(x, y, k)) return 0;
        return Math.min(segDist(x, y, k[0].x, k[0].y, k[1].x, k[1].y), segDist(x, y, k[1].x, k[1].y, k[2].x, k[2].y), segDist(x, y, k[2].x, k[2].y, k[0].x, k[0].y));
      }
      case 'drop': case 'bullseye': case 'spinner': {
        const len = p.t === 'drop' ? Parts.SIZES.dropLen : p.t === 'bullseye' ? Parts.SIZES.bullLen : Parts.SIZES.spinLen;
        const s = Parts.centredSeg(p, len);
        return segDist(x, y, s.ax, s.ay, s.bx, s.by) - 3;
      }
      case 'thumper': return Math.hypot(x - p.x, y - p.y) - Parts.SIZES.thumperR;
      case 'peg': return Math.hypot(x - p.x, y - p.y) - Parts.SIZES.pegR;
      case 'lane': return Math.hypot(x - p.x, y - p.y) - Parts.SIZES.laneR;
      case 'burrow': return Math.hypot(x - p.x, y - p.y) - Parts.SIZES.burrowR;
      case 'launcher': return Math.max(Math.abs(x - p.x) - 14, Math.abs(y - p.y) - 10, 0);
      default: return Infinity;
    }
  }

  function inTriangle(x, y, k) {
    const s1 = P.side(x, y, k[0].x, k[0].y, k[1].x, k[1].y);
    const s2 = P.side(x, y, k[1].x, k[1].y, k[2].x, k[2].y);
    const s3 = P.side(x, y, k[2].x, k[2].y, k[0].x, k[0].y);
    return (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0);
  }

  // The part under the pointer, preferring the one drawn last (on top). -1 for none.
  function hitTest(table, x, y, tolerance) {
    const tol = tolerance == null ? 8 : tolerance;
    let best = -1, bestD = tol;
    for (let i = table.parts.length - 1; i >= 0; i--) {
      const d = distance(table.parts[i], x, y);
      if (d < bestD) { best = i; bestD = d; if (d <= 0) break; }
    }
    return best;
  }

  function arcEnd(p, which) {
    const a = T.deg(which === 'a0' ? p.a0 : p.a1);
    return { x: p.x + Math.cos(a) * p.r, y: p.y + Math.sin(a) * p.r };
  }

  // Drag dots for parts that can be reshaped.
  function handles(p) {
    if (p.t === 'rail') return [{ k: 'a', x: p.ax, y: p.ay }, { k: 'b', x: p.bx, y: p.by }];
    if (p.t === 'arc') {
      const e0 = arcEnd(p, 'a0'), e1 = arcEnd(p, 'a1');
      return [{ k: 'a0', x: e0.x, y: e0.y }, { k: 'a1', x: e1.x, y: e1.y }];
    }
    return [];
  }

  function hitHandle(p, x, y, tolerance) {
    const tol = tolerance == null ? 14 : tolerance;
    for (const h of handles(p)) if (Math.hypot(h.x - x, h.y - y) < tol) return h.k;
    return null;
  }

  function snap(v, grid) { return grid ? Math.round(v / grid) * grid : v; }

  function clampXY(x, y) { return { x: T.clamp(x, 0, T.W), y: T.clamp(y, 0, T.H) }; }

  function moveHandle(p, key, x, y, grid) {
    const q = clampXY(snap(x, grid), snap(y, grid));
    if (p.t === 'rail') {
      if (key === 'a') { p.ax = q.x; p.ay = q.y; } else if (key === 'b') { p.bx = q.x; p.by = q.y; }
    } else if (p.t === 'arc') {
      const ang = Math.atan2(y - p.y, x - p.x) * 180 / Math.PI;
      let a = Math.round(ang / (grid ? 5 : 1)) * (grid ? 5 : 1);
      p.r = T.clamp(Math.round(Math.hypot(x - p.x, y - p.y)), 15, 400);
      if (key === 'a0') {
        // Keep the start before the end, and the sweep under one full turn.
        while (a > p.a1) a -= 360;
        while (a <= p.a1 - 360) a += 360;
        p.a0 = a;
      } else if (key === 'a1') {
        while (a < p.a0) a += 360;
        while (a >= p.a0 + 360) a -= 360;
        p.a1 = a;
      }
      tidyArc(p);
    }
  }

  function tidyArc(p) {
    // Keep angles small numbers so share text stays tidy.
    while (p.a0 >= 360) { p.a0 -= 360; p.a1 -= 360; }
    while (p.a0 < -360) { p.a0 += 360; p.a1 += 360; }
    if (p.a1 - p.a0 < 5) p.a1 = p.a0 + 5;
  }

  function move(p, dx, dy) {
    if (p.t === 'rail') {
      const nx = T.clamp(dx, -Math.min(p.ax, p.bx), T.W - Math.max(p.ax, p.bx));
      const ny = T.clamp(dy, -Math.min(p.ay, p.by), T.H - Math.max(p.ay, p.by));
      p.ax += nx; p.bx += nx; p.ay += ny; p.by += ny;
    } else {
      const q = clampXY(p.x + dx, p.y + dy);
      p.x = q.x; p.y = q.y;
    }
  }

  // Put a part's centre at (x, y), snapping to the grid.
  function moveTo(p, x, y, grid) {
    const c = Parts.centre(p);
    move(p, snap(x, grid) - c.x, snap(y, grid) - c.y);
  }

  function rotate(p, degrees) {
    if (p.t === 'rail') {
      const c = Parts.centre(p), a = T.deg(degrees);
      const A = Parts.rotPt(p.ax - c.x, p.ay - c.y, c.x, c.y, a), B = Parts.rotPt(p.bx - c.x, p.by - c.y, c.x, c.y, a);
      p.ax = T.round1(A.x); p.ay = T.round1(A.y); p.bx = T.round1(B.x); p.by = T.round1(B.y);
    } else if (p.t === 'arc') {
      p.a0 += degrees; p.a1 += degrees; tidyArc(p);
    } else if ('rot' in p || p.t === 'drop' || p.t === 'bullseye' || p.t === 'spinner' || p.t === 'burrow' || p.t === 'flipper' || p.t === 'kicker') {
      p.rot = ((p.rot || 0) + degrees);
      while (p.rot > 180) p.rot -= 360;
      while (p.rot <= -180) p.rot += 360;
    }
  }

  // Mirror a part left-to-right about its own centre.
  function flip(p) {
    const c = Parts.centre(p);
    if (p.t === 'rail') { p.ax = 2 * c.x - p.ax; p.bx = 2 * c.x - p.bx; return; }
    if (p.t === 'arc') { const a0 = 180 - p.a1, a1 = 180 - p.a0; p.a0 = a0; p.a1 = a1; tidyArc(p); return; }
    if (p.side) p.side = p.side === 'L' ? 'R' : 'L';
    if ('rot' in p) p.rot = -p.rot;
  }

  // New parts go just before the launcher, so the launcher stays last.
  function insert(table, p) {
    const last = table.parts.length - 1;
    if (last >= 0 && table.parts[last].t === 'launcher') table.parts.splice(last, 0, p);
    else table.parts.push(p);
  }

  function add(table, key, x, y, grid) {
    const def = Parts.PALETTE.find(d => d.key === key);
    if (!def) return -1;
    if (table.parts.length >= T.Table.MAX_PARTS) return -1;
    const p = def.make(snap(x, grid), snap(y, grid));
    insert(table, p);
    return table.parts.indexOf(p);
  }

  function remove(table, i) {
    const p = table.parts[i];
    if (!p || p.t === 'launcher') return false;
    table.parts.splice(i, 1);
    return true;
  }

  function duplicate(table, i) {
    const p = table.parts[i];
    if (!p || p.t === 'launcher' || table.parts.length >= T.Table.MAX_PARTS) return -1;
    const q = JSON.parse(JSON.stringify(p));
    move(q, 24, 24);
    insert(table, q);
    return table.parts.indexOf(q);
  }

  // Undo and redo, as whole-table snapshots.
  class History {
    constructor(limit) { this.limit = limit || 60; this.past = []; this.future = []; }
    record(table) {
      this.past.push(JSON.stringify(table));
      if (this.past.length > this.limit) this.past.shift();
      this.future = [];
    }
    undo(current) {
      if (!this.past.length) return null;
      this.future.push(JSON.stringify(current));
      return JSON.parse(this.past.pop());
    }
    redo(current) {
      if (!this.future.length) return null;
      this.past.push(JSON.stringify(current));
      return JSON.parse(this.future.pop());
    }
    clear() { this.past = []; this.future = []; }
  }

  T.Editor = {
    distance: distance, hitTest: hitTest, handles: handles, hitHandle: hitHandle, moveHandle: moveHandle,
    move: move, moveTo: moveTo, rotate: rotate, flip: flip, add: add, remove: remove, duplicate: duplicate,
    snap: snap, History: History
  };
})(globalThis.Tinker = globalThis.Tinker || {});
