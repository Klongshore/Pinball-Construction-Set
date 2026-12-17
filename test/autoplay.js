// A simple robot player for tests: pulls the launcher, and taps a paddle when the ball comes near it.
module.exports = function autoplay(g, seconds, onFrame) {
  const dt = 1 / 60;
  let t = 0, hold = 0;
  const tap = { L: 0, R: 0 };   // >0 while pressed, <0 while resting before the next tap
  while (t < seconds && !g.over) {
    const b = g.ball;
    const press = {};
    for (const side of ['L', 'R']) {
      const near = g.flippers.some(f => f.side === side && Math.hypot(b.x - f.px, b.y - f.py) < 90);
      if (tap[side] > 0) { tap[side] -= dt; if (tap[side] <= 0) tap[side] = -0.35; }
      else if (tap[side] < 0) tap[side] = Math.min(0, tap[side] + dt);
      else if (near && b.vy > -150) tap[side] = 0.22;
      press[side] = tap[side] > 0;
    }
    let launch = false;
    if (g.ballNearLauncher() || hold > 0) {
      hold += dt;
      launch = hold < 0.6 + (g.rng() * 0.3);
      if (!launch) hold = 0;
    }
    g.setInput({ left: press.L, right: press.R, launch: launch });
    g.update(dt);
    if (onFrame) onFrame(g, t);
    t += dt;
  }
  return t;
};
