/* Tinkertilt physics: ball against capsules (thick line segments) and circles. */
(function (T) {
  'use strict';

  function closestOnSeg(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return { x: ax + dx * t, y: ay + dy * t, t: t };
  }

  // Resolve one contact. (nx, ny) points from the surface toward the ball.
  // svx/svy is the surface's own velocity at the contact (moving flippers).
  function resolve(ball, nx, ny, pen, rest, svx, svy) {
    ball.x += nx * pen;
    ball.y += ny * pen;
    let rvx = ball.vx - svx, rvy = ball.vy - svy;
    const vn = rvx * nx + rvy * ny;
    if (vn >= 0) return 0;
    const impact = -vn;
    const e = impact < 40 ? 0 : rest; // no bounce for resting contact, so the ball can roll
    rvx -= (1 + e) * vn * nx;
    rvy -= (1 + e) * vn * ny;
    ball.vx = rvx + svx;
    ball.vy = rvy + svy;
    return impact;
  }

  // Ball against a capsule from (ax,ay) to (bx,by) with radius rad.
  // Returns null for no contact, else {nx, ny, impact, t}.
  function capsule(ball, ax, ay, bx, by, rad, rest, svx, svy) {
    const R = ball.r + rad;
    // Quick box reject.
    if (ball.x + R < Math.min(ax, bx) || ball.x - R > Math.max(ax, bx) ||
        ball.y + R < Math.min(ay, by) || ball.y - R > Math.max(ay, by)) return null;
    const c = closestOnSeg(ball.x, ball.y, ax, ay, bx, by);
    let dx = ball.x - c.x, dy = ball.y - c.y;
    const d2 = dx * dx + dy * dy;
    if (d2 >= R * R) return null;
    let d = Math.sqrt(d2), nx, ny;
    if (d < 1e-6) { // centre exactly on the line: push out along the segment's normal
      const sx = bx - ax, sy = by - ay, sl = Math.hypot(sx, sy) || 1;
      nx = -sy / sl; ny = sx / sl; d = 0;
    } else { nx = dx / d; ny = dy / d; }
    const impact = resolve(ball, nx, ny, R - d, rest, svx || 0, svy || 0);
    return { nx: nx, ny: ny, impact: impact, t: c.t };
  }

  function circle(ball, cx, cy, cr, rest) {
    const R = ball.r + cr;
    const dx = ball.x - cx, dy = ball.y - cy;
    if (dx > R || dx < -R || dy > R || dy < -R) return null;
    const d2 = dx * dx + dy * dy;
    if (d2 >= R * R) return null;
    let d = Math.sqrt(d2), nx = 0, ny = -1;
    if (d > 1e-6) { nx = dx / d; ny = dy / d; }
    const impact = resolve(ball, nx, ny, R - d, rest, 0, 0);
    return { nx: nx, ny: ny, impact: impact };
  }

  // Flipper: a tapered capsule turning about its pivot.
  // f = {px, py, len, rb, rt, angle, omega}
  function flipper(ball, f, rest) {
    const ca = Math.cos(f.angle), sa = Math.sin(f.angle);
    const tx = f.px + ca * f.len, ty = f.py + sa * f.len;
    const reach = ball.r + Math.max(f.rb, f.rt);
    if (ball.x + reach < Math.min(f.px, tx) || ball.x - reach > Math.max(f.px, tx) ||
        ball.y + reach < Math.min(f.py, ty) || ball.y - reach > Math.max(f.py, ty)) return null;
    const c = closestOnSeg(ball.x, ball.y, f.px, f.py, tx, ty);
    const rad = f.rb + (f.rt - f.rb) * c.t;
    const R = ball.r + rad;
    const dx = ball.x - c.x, dy = ball.y - c.y;
    const d2 = dx * dx + dy * dy;
    if (d2 >= R * R) return null;
    let d = Math.sqrt(d2), nx, ny;
    if (d < 1e-6) { nx = -sa; ny = ca; d = 0; } else { nx = dx / d; ny = dy / d; }
    // Surface velocity of the flipper where the ball touches it.
    const cx = ball.x - nx * ball.r, cy = ball.y - ny * ball.r;
    const svx = -(cy - f.py) * f.omega, svy = (cx - f.px) * f.omega;
    const impact = resolve(ball, nx, ny, R - d, rest, svx, svy);
    return { nx: nx, ny: ny, impact: impact, t: c.t };
  }

  // Signed side of a point relative to the line a->b (positive on the left of a->b in screen space).
  function side(px, py, ax, ay, bx, by) {
    return (bx - ax) * (py - ay) - (by - ay) * (px - ax);
  }

  T.Physics = { closestOnSeg: closestOnSeg, capsule: capsule, circle: circle, flipper: flipper, side: side };
})(globalThis.Tinker = globalThis.Tinker || {});
