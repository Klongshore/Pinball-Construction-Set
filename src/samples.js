/* Tinkertilt sample tables. All original layouts. Playfield runs x 0..556; the launch lane is x 556..600. */
(function (T) {
  'use strict';

  const MID = 278; // playfield centre line, used to mirror parts

  function mirror(p) {
    const q = Object.assign({}, p);
    if (p.t === 'rail') { q.ax = 2 * MID - p.ax; q.bx = 2 * MID - p.bx; return q; }
    q.x = 2 * MID - p.x;
    if ('rot' in p) q.rot = -p.rot;
    if (p.side) q.side = p.side === 'L' ? 'R' : 'L';
    if (p.t === 'arc') { q.a0 = 180 - p.a1; q.a1 = 180 - p.a0; }
    return q;
  }
  function pair(p) { return [p, mirror(p)]; }

  // Parts every sample shares: launch lane, top arch, paddles, kickers and the guides to the paddles.
  function base(opts) {
    opts = opts || {};
    const parts = [
      { t: 'rail', ax: 556, ay: 1010, bx: 556, by: 262 },
      { t: 'arc', x: 300, y: 300, r: 296, a0: 180, a1: 360 },
      { t: 'launcher', x: 580, y: 962 }
    ];
    parts.push.apply(parts, pair({ t: 'flipper', x: 192, y: 880, side: 'L', rot: 0 }));
    if (opts.outlanes) {
      // A thin post splits each side into a draining outlane and an inlane that feeds the paddle.
      parts.push.apply(parts, pair({ t: 'rail', ax: 38, ay: 728, bx: 44, by: 800 }));
      parts.push.apply(parts, pair({ t: 'rail', ax: 44, ay: 800, bx: 180, by: 866 }));
      // Side guides turn a ball that falls along the wall back toward the middle.
      parts.push.apply(parts, pair({ t: 'rail', ax: 2, ay: 540, bx: 54, by: 592 }));
    } else {
      parts.push.apply(parts, pair({ t: 'rail', ax: 2, ay: 720, bx: 180, by: 866 }));
    }
    if (opts.kickers !== false) parts.push.apply(parts, pair({ t: 'kicker', x: opts.outlanes ? 114 : 100, y: 690, side: 'L', rot: 0 }));
    return parts;
  }

  function topLanes(xs, y) {
    const parts = [];
    for (const x of xs) parts.push({ t: 'lane', x: x, y: y });
    for (let i = 0; i <= xs.length; i++) {
      const gap = xs.length > 1 ? xs[1] - xs[0] : 60;
      const x = i < xs.length ? xs[i] - gap / 2 : xs[xs.length - 1] + gap / 2;
      parts.push({ t: 'rail', ax: x, ay: y - 22, bx: x, by: y + 18 });
    }
    return parts;
  }

  const SAMPLES = [
    {
      name: 'Tinker\u2019s First', theme: 'tide',
      parts: base().concat(
        topLanes([218, 278, 338], 170),
        [
          { t: 'thumper', x: 208, y: 300 }, { t: 'thumper', x: 348, y: 300 }, { t: 'thumper', x: 278, y: 390 },
          { t: 'spinner', x: 278, y: 560, rot: 0 },
          { t: 'drop', x: 492, y: 440, rot: 80 }, { t: 'drop', x: 497, y: 478, rot: 80 }, { t: 'drop', x: 502, y: 516, rot: 80 },
          { t: 'bullseye', x: 52, y: 470, rot: 100 },
          { t: 'burrow', x: 74, y: 300, rot: 40 }
        ])
    },
    {
      name: 'Clockwork Orchard', theme: 'grove',
      parts: base({ outlanes: true }).concat(
        topLanes([188, 248, 308, 368], 160),
        [
          { t: 'thumper', x: 190, y: 290 }, { t: 'thumper', x: 278, y: 250 }, { t: 'thumper', x: 366, y: 290 }, { t: 'thumper', x: 278, y: 350 },
          { t: 'arc', x: 278, y: 560, r: 150, a0: 200, a1: 250 },
          { t: 'arc', x: 278, y: 560, r: 150, a0: 290, a1: 340 },
          { t: 'spinner', x: 160, y: 470, rot: -25 },
          { t: 'spinner', x: 396, y: 470, rot: 25 },
          { t: 'bullseye', x: 238, y: 470, rot: 0 }, { t: 'bullseye', x: 318, y: 470, rot: 0 },
          { t: 'peg', x: 120, y: 600 }, { t: 'peg', x: 436, y: 600 }, { t: 'peg', x: 278, y: 640 },
          { t: 'burrow', x: 470, y: 230, rot: -60 }
        ])
    },
    {
      name: 'Ember Forge', theme: 'ember',
      parts: base().concat(
        [
          { t: 'drop', x: 190, y: 200, rot: 0 }, { t: 'drop', x: 230, y: 200, rot: 0 }, { t: 'drop', x: 270, y: 200, rot: 0 },
          { t: 'drop', x: 310, y: 200, rot: 0 }, { t: 'drop', x: 350, y: 200, rot: 0 },
          { t: 'thumper', x: 150, y: 330 }, { t: 'thumper', x: 406, y: 330 },
          { t: 'kicker', x: 210, y: 430, side: 'R', rot: 0 },
          { t: 'kicker', x: 346, y: 430, side: 'L', rot: 0 },
          { t: 'burrow', x: 278, y: 330, rot: 0 },
          { t: 'lane', x: 60, y: 560 }, { t: 'lane', x: 496, y: 560 }, { t: 'lane', x: 278, y: 620 },
          { t: 'rail', ax: 30, ay: 470, bx: 90, by: 520 }, { t: 'rail', ax: 526, ay: 470, bx: 466, by: 520 },
          { t: 'bullseye', x: 30, y: 390, rot: 90 }, { t: 'bullseye', x: 526, y: 390, rot: 90 },
          { t: 'peg', x: 278, y: 520 }
        ])
    },
    {
      name: 'Night Kite', theme: 'dusk',
      parts: base({ outlanes: true }).concat(
        topLanes([158, 218, 278, 338, 398], 150),
        [
          { t: 'arc', x: 278, y: 430, r: 110, a0: 120, a1: 230 },
          { t: 'arc', x: 278, y: 430, r: 110, a0: 310, a1: 420 },
          { t: 'thumper', x: 278, y: 430 },
          { t: 'spinner', x: 278, y: 290, rot: 0 },
          { t: 'spinner', x: 110, y: 560, rot: 30 }, { t: 'spinner', x: 446, y: 560, rot: -30 },
          { t: 'thumper', x: 140, y: 300 }, { t: 'thumper', x: 416, y: 300 },
          { t: 'burrow', x: 278, y: 600, rot: 0 },
          { t: 'bullseye', x: 200, y: 640, rot: 30 }, { t: 'bullseye', x: 356, y: 640, rot: -30 }
        ])
    }
  ];

  function blank() {
    return T.Table.validate({ v: T.VERSION, name: 'My table', theme: 'tide', parts: base() }).table;
  }

  function list() {
    return SAMPLES.map(s => T.Table.validate({ v: T.VERSION, name: s.name, theme: s.theme, parts: s.parts }).table);
  }

  T.Samples = { list: list, blank: blank, mirror: mirror, MID: MID };
})(globalThis.Tinker = globalThis.Tinker || {});
