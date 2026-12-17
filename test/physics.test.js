const test = require('node:test');
const assert = require('node:assert');
const T = require('./load.js')();
const P = T.Physics;

test('a ball dropped on a flat rail comes to rest on top of it', () => {
  const ball = { x: 100, y: 50, vx: 0, vy: 0, r: 11 };
  for (let i = 0; i < 720 * 2; i++) {
    ball.vy += 1350 / 720;
    ball.x += ball.vx / 720; ball.y += ball.vy / 720;
    P.capsule(ball, 0, 100, 200, 100, 4, 0.45, 0, 0);
  }
  assert.ok(Math.abs(ball.y - (100 - 15)) < 0.5, 'rests on the rail, y=' + ball.y);
  assert.ok(Math.abs(ball.vy) < 5);
});

test('a ball at top speed bounces off a rail instead of passing through', () => {
  const ball = { x: 100, y: 0, vx: 0, vy: 2800, r: 11 };
  let hit = null;
  for (let i = 0; i < 100 && !hit; i++) {
    ball.y += ball.vy / 720;
    hit = P.capsule(ball, 0, 100, 200, 100, 4, 0.45, 0, 0);
  }
  assert.ok(hit, 'hit the rail');
  assert.ok(ball.vy < 0, 'moving back up');
  assert.ok(Math.abs(ball.vy) < 2800 * 0.5, 'lost some speed');
  assert.ok(ball.y <= 85.01);
});

test('a ball overlapping a circle is pushed out along the line between centres', () => {
  const ball = { x: 110, y: 100, vx: -300, vy: 0, r: 11 };
  const hit = P.circle(ball, 100, 100, 24, 0.5);
  assert.ok(hit);
  assert.ok(ball.x >= 100 + 35 - 1e-9);
  assert.ok(ball.vx > 0, 'bounced away');
});

test('a paddle swinging up throws a resting ball up the table', () => {
  const f = { px: 0, py: 0, len: 72, rb: 12, rt: 6.5, angle: T.deg(30), omega: 0 };
  const ball = { x: 50, y: 30 - 22, vx: 0, vy: 0, r: 11 };
  const up = T.deg(-28);
  for (let i = 0; i < 60; i++) {
    const step = Math.max(-24 / 720, up - f.angle);
    f.angle += step; f.omega = step * 720;
    ball.x += ball.vx / 720; ball.y += ball.vy / 720;
    P.flipper(ball, f, 0.3);
  }
  assert.ok(ball.vy < -700, 'thrown upward, vy=' + ball.vy);
});
