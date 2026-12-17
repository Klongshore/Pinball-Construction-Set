/* Tinkertilt parts: what each piece is, its defaults, and its shape on the table. */
(function (T) {
  'use strict';

  const deg = T.deg;

  // type -> description. Score values are used by the game rules.
  const CATALOG = {
    rail:     { label: 'Rail',        help: 'A brass wall. Drag its two ends to shape it.' },
    arc:      { label: 'Arc rail',    help: 'A curved wall. Drag the dots to change its size and sweep.' },
    flipper:  { label: 'Paddle',      help: 'Swings when you press its side. Left: Z or Left arrow. Right: / or Right arrow.' },
    thumper:  { label: 'Thumper',     help: 'Bounces the ball away hard. 100 points.' },
    kicker:   { label: 'Kicker',      help: 'Its long face kicks the ball. 10 points.' },
    drop:     { label: 'Drop tile',   help: 'Falls when hit (250). Drop every tile for 5,000 and a higher bonus multiplier.' },
    bullseye: { label: 'Bullseye',    help: 'A standing target. 500 points.' },
    spinner:  { label: 'Whirligig',   help: 'The ball passes through and spins it. 100 points a turn.' },
    lane:     { label: 'Glow lane',   help: 'Roll over it to light it (250). Light them all for 2,000 and a higher multiplier.' },
    burrow:   { label: 'Burrow',      help: 'Catches the ball, scores 2,500, then shoots it out. Rotate it to aim.' },
    peg:      { label: 'Peg',         help: 'A small rubber post.' },
    launcher: { label: 'Launcher',    help: 'Where each ball starts. Hold Space or Down, then let go to launch.' }
  };

  // Buttons shown in the build palette. Each makes a new part centred on (x, y).
  const PALETTE = [
    { key: 'rail',     label: 'Rail',         make: (x, y) => ({ t: 'rail', ax: x - 50, ay: y, bx: x + 50, by: y }) },
    { key: 'arc',      label: 'Arc rail',     make: (x, y) => ({ t: 'arc', x: x, y: y, r: 70, a0: 180, a1: 360 }) },
    { key: 'flipperL', label: 'Left paddle',  make: (x, y) => ({ t: 'flipper', x: x, y: y, side: 'L', rot: 0 }) },
    { key: 'flipperR', label: 'Right paddle', make: (x, y) => ({ t: 'flipper', x: x, y: y, side: 'R', rot: 0 }) },
    { key: 'thumper',  label: 'Thumper',      make: (x, y) => ({ t: 'thumper', x: x, y: y }) },
    { key: 'kickerL',  label: 'Left kicker',  make: (x, y) => ({ t: 'kicker', x: x, y: y, side: 'L', rot: 0 }) },
    { key: 'kickerR',  label: 'Right kicker', make: (x, y) => ({ t: 'kicker', x: x, y: y, side: 'R', rot: 0 }) },
    { key: 'drop',     label: 'Drop tile',    make: (x, y) => ({ t: 'drop', x: x, y: y, rot: 0 }) },
    { key: 'bullseye', label: 'Bullseye',     make: (x, y) => ({ t: 'bullseye', x: x, y: y, rot: 0 }) },
    { key: 'spinner',  label: 'Whirligig',    make: (x, y) => ({ t: 'spinner', x: x, y: y, rot: 0 }) },
    { key: 'lane',     label: 'Glow lane',    make: (x, y) => ({ t: 'lane', x: x, y: y }) },
    { key: 'burrow',   label: 'Burrow',       make: (x, y) => ({ t: 'burrow', x: x, y: y, rot: 0 }) },
    { key: 'peg',      label: 'Peg',          make: (x, y) => ({ t: 'peg', x: x, y: y }) }
  ];

  const SIZES = {
    railRad: 4, thumperR: 24, pegR: 8, laneR: 13, burrowR: 15,
    dropLen: 34, bullLen: 30, spinLen: 46, flipLen: 72, flipRb: 12, flipRt: 6.5
  };

  function rotPt(x, y, cx, cy, a) {
    const c = Math.cos(a), s = Math.sin(a);
    return { x: cx + x * c - y * s, y: cy + x * s + y * c };
  }

  // A short segment centred on the part, turned by part.rot.
  function centredSeg(p, len) {
    const a = deg(p.rot || 0), h = len / 2;
    const c = Math.cos(a), s = Math.sin(a);
    return { ax: p.x - c * h, ay: p.y - s * h, bx: p.x + c * h, by: p.y + s * h };
  }

  function kickerPoints(p) {
    const m = p.side === 'R' ? -1 : 1;
    const local = [[-22 * m, -48], [-22 * m, 38], [26 * m, 60]];
    const a = deg(p.rot || 0);
    return local.map(q => rotPt(q[0], q[1], p.x, p.y, a));
  }

  function flipperAngles(p) {
    const r = deg(p.rot || 0);
    if (p.side === 'R') return { rest: deg(150) + r, up: deg(208) + r };
    return { rest: deg(30) + r, up: deg(-28) + r };
  }

  function arcPoints(p) {
    let a0 = p.a0, a1 = p.a1;
    while (a1 <= a0) a1 += 360;
    if (a1 - a0 > 360) a1 = a0 + 360;
    const n = Math.max(3, Math.ceil((a1 - a0) / 10));
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const a = deg(a0 + (a1 - a0) * i / n);
      pts.push({ x: p.x + Math.cos(a) * p.r, y: p.y + Math.sin(a) * p.r });
    }
    return pts;
  }

  function burrowDir(p) {
    const a = deg(-90 + (p.rot || 0));
    return { x: Math.cos(a), y: Math.sin(a) };
  }

  function launcherSeg(p) {
    return { ax: p.x - 13, ay: p.y, bx: p.x + 13, by: p.y };
  }

  // Static collision shapes for a part (flippers, drop tiles and sensors are handled by the game).
  function shapes(p) {
    const segs = [], circles = [];
    switch (p.t) {
      case 'rail': segs.push({ ax: p.ax, ay: p.ay, bx: p.bx, by: p.by, rad: SIZES.railRad }); break;
      case 'arc': {
        const pts = arcPoints(p);
        for (let i = 1; i < pts.length; i++) segs.push({ ax: pts[i - 1].x, ay: pts[i - 1].y, bx: pts[i].x, by: pts[i].y, rad: SIZES.railRad });
        break;
      }
      case 'kicker': {
        const k = kickerPoints(p);
        segs.push({ ax: k[0].x, ay: k[0].y, bx: k[1].x, by: k[1].y, rad: 5 });
        segs.push({ ax: k[1].x, ay: k[1].y, bx: k[2].x, by: k[2].y, rad: 5 });
        segs.push({ ax: k[2].x, ay: k[2].y, bx: k[0].x, by: k[0].y, rad: 5, kick: true });
        break;
      }
      case 'bullseye': { const s = centredSeg(p, SIZES.bullLen); s.rad = 5; segs.push(s); break; }
      case 'thumper': circles.push({ x: p.x, y: p.y, r: SIZES.thumperR }); break;
      case 'peg': circles.push({ x: p.x, y: p.y, r: SIZES.pegR }); break;
      case 'launcher': { const s = launcherSeg(p); s.rad = 4; segs.push(s); break; }
      default: break;
    }
    return { segs: segs, circles: circles };
  }

  // Rough centre of any part, used for moving and picking.
  function centre(p) {
    if (p.t === 'rail') return { x: (p.ax + p.bx) / 2, y: (p.ay + p.by) / 2 };
    return { x: p.x, y: p.y };
  }

  T.Parts = {
    CATALOG: CATALOG, PALETTE: PALETTE, SIZES: SIZES,
    shapes: shapes, centre: centre, centredSeg: centredSeg, kickerPoints: kickerPoints,
    flipperAngles: flipperAngles, arcPoints: arcPoints, burrowDir: burrowDir,
    launcherSeg: launcherSeg, rotPt: rotPt
  };
})(globalThis.Tinker = globalThis.Tinker || {});
