/* Tinkertilt game: ball physics on a table plus the scoring rules. No drawing or DOM here. */
(function (T) {
  'use strict';

  const P = T.Physics, Parts = T.Parts;

  const STEP = 1 / 720;          // fixed physics step in seconds
  const GRAVITY = 1350;          // table units per second squared, down the table
  const MAX_SPEED = 2800;
  const FLIP_UP_SPEED = 24;      // radians per second
  const FLIP_DOWN_SPEED = 14;
  const THUMP_SPEED = 820;
  const KICK_SPEED = 650;
  const SAVE_TIME = 7;           // seconds of ball saver after each new ball's launch
  const BALLS_PER_GAME = 3;
  const FIRST_EXTRA = 50000, EXTRA_EVERY = 100000;

  const SCORE = { thumper: 100, kicker: 10, bullseye: 500, drop: 250, bank: 5000, lane: 250, laneAgain: 50, lanes: 2000, spin: 100, burrow: 2500 };

  class Game {
    constructor(table, opts) {
      opts = opts || {};
      this.rng = opts.rng || Math.random;
      this.onEvent = opts.onEvent || function () {};
      this.endless = !!opts.endless;   // test play from the editor: balls never run out
      this.input = { left: false, right: false, launch: false };
      this.paused = false;
      this.load(table);
    }

    emit(name, data) { try { this.onEvent(name, data || {}); } catch (e) { /* drawing or sound errors must not stop the game */ } }

    load(table) {
      const v = T.Table.validate(table);
      if (!v.ok) throw new Error(v.error);
      this.table = v.table;
      this.build();
      this.newGame();
    }

    build() {
      const parts = this.table.parts;
      this.rt = parts.map(() => ({ flash: 0, cool: 0 }));
      this.segs = [];
      this.circles = [];
      this.flippers = [];
      this.drops = [];
      this.spinners = [];
      this.lanes = [];
      this.burrows = [];
      for (const s of T.Table.frameSegs()) this.segs.push(Object.assign({ i: -1, type: 'frame', rest: 0.45 }, s));
      parts.forEach((p, i) => {
        const sh = Parts.shapes(p);
        const rest = p.t === 'kicker' ? 0.5 : p.t === 'bullseye' ? 0.35 : p.t === 'launcher' ? 0.05 : 0.45;
        for (const s of sh.segs) this.segs.push(Object.assign({ i: i, type: p.t, rest: rest }, s));
        for (const c of sh.circles) this.circles.push(Object.assign({ i: i, type: p.t, rest: p.t === 'peg' ? 0.55 : 0.5 }, c));
        if (p.t === 'flipper') {
          const a = Parts.flipperAngles(p);
          this.flippers.push({ i: i, side: p.side, px: p.x, py: p.y, len: Parts.SIZES.flipLen, rb: Parts.SIZES.flipRb, rt: Parts.SIZES.flipRt, restA: a.rest, upA: a.up, angle: a.rest, omega: 0, held: false });
        } else if (p.t === 'drop') {
          const s = Parts.centredSeg(p, Parts.SIZES.dropLen);
          this.drops.push(Object.assign({ i: i, down: false, rad: 5 }, s));
        } else if (p.t === 'spinner') {
          const s = Parts.centredSeg(p, Parts.SIZES.spinLen);
          this.spinners.push(Object.assign({ i: i, angle: 0, speed: 0, lastSide: 0 }, s));
        } else if (p.t === 'lane') {
          this.lanes.push({ i: i, x: p.x, y: p.y, lit: false, inside: false });
        } else if (p.t === 'burrow') {
          this.burrows.push({ i: i, x: p.x, y: p.y, dir: Parts.burrowDir(p), cool: 0 });
        }
      });
      const L = T.Table.launcherOf(this.table);
      this.launcher = { x: L.x, y: L.y, restX: L.x, restY: L.y - T.BALL_R - 4 - 1 };
    }

    newGame() {
      this.score = 0;
      this.ballNo = 1;
      this.ballCount = BALLS_PER_GAME;
      this.nextExtra = FIRST_EXTRA;
      this.over = false;
      this.message = '';
      this.messageTime = 0;
      this.serve();
    }

    serve() {
      this.ball = { x: this.launcher.restX, y: this.launcher.restY, vx: 0, vy: 0, r: T.BALL_R };
      this.state = 'play';
      this.pull = 0;
      this.multiplier = 1;
      this.bonus = 0;
      this.saveTimer = 0;
      this.saverArmed = true;      // armed until the first launch of this ball
      this.stillTime = 0;
      this.holdTime = 0;
      this.heldBurrow = null;
      this.drainTime = 0;
      this.dropResetTime = 0;
      this.laneResetTime = 0;
      for (const d of this.drops) d.down = false;
      for (const l of this.lanes) { l.lit = false; l.inside = false; }
      for (const s of this.spinners) s.lastSide = 0;
      this.acc = 0;
    }

    say(text, seconds) { this.message = text; this.messageTime = seconds || 2; }

    addScore(points) {
      this.score += points;
      while (this.score >= this.nextExtra) {
        this.nextExtra += EXTRA_EVERY;
        if (!this.endless) {
          this.ballCount += 1;
          this.say('Extra ball!', 2.5);
          this.emit('extraBall');
        }
      }
    }

    setInput(inp) {
      if ('left' in inp) this.input.left = !!inp.left;
      if ('right' in inp) this.input.right = !!inp.right;
      if ('launch' in inp) this.input.launch = !!inp.launch;
    }

    ballNearLauncher() {
      const b = this.ball;
      return Math.abs(b.x - this.launcher.restX) < 16 && Math.abs(b.y - (this.launcher.restY + this.pull * 28)) < 26 && Math.hypot(b.vx, b.vy) < 260;
    }

    update(dt) {
      if (this.paused || this.over) return;
      if (!(dt > 0)) return;
      this.acc += Math.min(dt, 0.05);
      let n = 0;
      while (this.acc >= STEP && n < 100) { this.tick(STEP); this.acc -= STEP; n++; }
    }

    tick(h) {
      // Timers and lights.
      for (const r of this.rt) { if (r.flash > 0) r.flash = Math.max(0, r.flash - h * 3); if (r.cool > 0) r.cool -= h; }
      if (this.messageTime > 0) { this.messageTime -= h; if (this.messageTime <= 0) this.message = ''; }
      for (const s of this.spinners) { s.angle += s.speed * h; s.speed *= Math.max(0, 1 - h * 1.6); }
      for (const b of this.burrows) if (b.cool > 0) b.cool -= h;
      if (this.dropResetTime > 0) {
        this.dropResetTime -= h;
        if (this.dropResetTime <= 0) {
          const clear = this.drops.every(d => !this.touches(d));
          if (clear) { for (const d of this.drops) d.down = false; this.emit('dropsUp'); } else this.dropResetTime = 0.2;
        }
      }
      if (this.laneResetTime > 0) {
        this.laneResetTime -= h;
        if (this.laneResetTime <= 0) for (const l of this.lanes) l.lit = false;
      }
      this.moveFlippers(h);
      this.updateLauncher(h);

      if (this.state === 'drained') {
        this.drainTime -= h;
        if (this.drainTime <= 0) this.nextBall();
        return;
      }
      if (this.state === 'held') {
        this.holdTime -= h;
        if (this.holdTime <= 0) this.eject();
        return;
      }
      if (this.saveTimer > 0) this.saveTimer -= h;
      this.moveBall(h);
    }

    moveFlippers(h) {
      for (const f of this.flippers) {
        const pressed = f.side === 'R' ? this.input.right : this.input.left;
        if (pressed && !f.held) this.emit('flip', { side: f.side });
        f.held = pressed;
        const target = pressed ? f.upA : f.restA;
        const diff = target - f.angle;
        const speed = pressed ? FLIP_UP_SPEED : FLIP_DOWN_SPEED;
        const step = Math.sign(diff) * Math.min(Math.abs(diff), speed * h);
        f.angle += step;
        f.omega = step / h;
      }
    }

    updateLauncher(h) {
      if (this.input.launch) {
        this.pull = Math.min(1, this.pull + h / 0.9);
      } else if (this.pull > 0) {
        if (this.state === 'play' && this.ballNearLauncher()) {
          this.ball.vy = -(450 + 1900 * this.pull);
          this.ball.y = this.launcher.restY;
          this.emit('launch', { power: this.pull });
          if (this.saverArmed) { this.saveTimer = SAVE_TIME; this.saverArmed = false; }
        }
        this.pull = 0;
      }
    }

    // The launcher only ever pushes up, and the ball rides it down as it is pulled.
    launcherContact(s) {
      const b = this.ball;
      const top = s.ay + this.pull * 28 - s.rad - b.r;
      if (Math.abs(b.x - (s.ax + s.bx) / 2) < 13 + b.r * 0.6 && b.y > top && b.y < top + 40) {
        b.y = top;
        if (b.vy > 0) b.vy = b.vy > 250 ? -b.vy * 0.15 : 0;
        b.vx *= 0.9;
      }
    }

    touches(seg) {
      const b = this.ball;
      const c = P.closestOnSeg(b.x, b.y, seg.ax, seg.ay, seg.bx, seg.by);
      return Math.hypot(b.x - c.x, b.y - c.y) < b.r + (seg.rad || 0) + 2;
    }

    moveBall(h) {
      const b = this.ball;
      b.vy += GRAVITY * h;
      b.x += b.vx * h;
      b.y += b.vy * h;

      for (const s of this.segs) {
        if (s.type === 'launcher') { this.launcherContact(s); continue; }
        const hit = P.capsule(b, s.ax, s.ay, s.bx, s.by, s.rad, s.rest, 0, 0);
        if (hit) this.onSegHit(s, hit);
      }
      for (const c of this.circles) {
        const hit = P.circle(b, c.x, c.y, c.r, c.rest);
        if (hit) this.onCircleHit(c, hit);
      }
      for (const f of this.flippers) {
        const hit = P.flipper(b, f, 0.3);
        if (hit && hit.impact > 400) this.emit('flipperHit', { impact: hit.impact });
      }
      for (const d of this.drops) {
        if (d.down) continue;
        const hit = P.capsule(b, d.ax, d.ay, d.bx, d.by, d.rad, 0.3, 0, 0);
        if (hit && hit.impact > 30) {
          d.down = true;
          this.rt[d.i].flash = 1;
          this.addScore(SCORE.drop);
          this.bonus += 100;
          this.emit('drop', { i: d.i });
          if (this.drops.every(x => x.down)) {
            this.addScore(SCORE.bank);
            this.raiseMultiplier();
            this.say('Tile set cleared! +5,000', 2);
            this.emit('bank');
            this.dropResetTime = 1.5;
          }
        }
      }
      this.sensors();

      // Keep speed sane.
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > MAX_SPEED) { b.vx *= MAX_SPEED / sp; b.vy *= MAX_SPEED / sp; }
      b.vx *= 1 - 0.04 * h; b.vy *= 1 - 0.04 * h;

      // Lost through the bottom, or escaped the cabinet somehow.
      if (b.y > T.H + 40) { this.drain(); return; }
      if (b.y < -60 || b.x < -60 || b.x > T.W + 60) { this.drain(); return; }

      // A ball sitting still anywhere but the launcher gets a shake.
      if (sp < 8 && !this.ballNearLauncher()) {
        this.stillTime += h;
        if (this.stillTime > 4) {
          this.stillTime = 0;
          b.vy = -520; b.vx = (this.rng() < 0.5 ? -1 : 1) * (120 + 160 * this.rng());
          this.say('Shake!', 1);
          this.emit('shake');
        }
      } else this.stillTime = 0;
    }

    onSegHit(s, hit) {
      const b = this.ball, r = s.i >= 0 ? this.rt[s.i] : null;
      if (s.type === 'kicker' && s.kick && hit.impact > 50) {
        b.vx += hit.nx * KICK_SPEED; b.vy += hit.ny * KICK_SPEED;
        if (r.cool <= 0) { this.addScore(SCORE.kicker); this.bonus += 10; r.cool = 0.08; this.emit('kick', { i: s.i }); }
        r.flash = 1;
      } else if (s.type === 'bullseye' && hit.impact > 60 && r.cool <= 0) {
        r.cool = 0.25; r.flash = 1;
        this.addScore(SCORE.bullseye); this.bonus += 100;
        this.emit('target', { i: s.i });
      } else if (hit.impact > 260 && (s.type === 'rail' || s.type === 'arc' || s.type === 'frame' || s.type === 'kicker')) {
        this.emit('clank', { impact: hit.impact });
      }
    }

    onCircleHit(c, hit) {
      const b = this.ball, r = this.rt[c.i];
      if (c.type === 'thumper') {
        const vn = b.vx * hit.nx + b.vy * hit.ny;
        if (vn < THUMP_SPEED) { b.vx += hit.nx * (THUMP_SPEED - vn); b.vy += hit.ny * (THUMP_SPEED - vn); }
        r.flash = 1;
        if (r.cool <= 0) { r.cool = 0.06; this.addScore(SCORE.thumper); this.bonus += 10; this.emit('thump', { i: c.i }); }
      } else if (c.type === 'peg' && hit.impact > 150) {
        r.flash = 1;
        this.emit('peg', { impact: hit.impact });
      }
    }

    raiseMultiplier() {
      if (this.multiplier < 5) { this.multiplier += 1; this.emit('multiplier', { value: this.multiplier }); }
    }

    sensors() {
      const b = this.ball;
      const sp = Math.hypot(b.vx, b.vy);
      for (const l of this.lanes) {
        const d = Math.hypot(b.x - l.x, b.y - l.y);
        if (d < Parts.SIZES.laneR) {
          if (!l.inside) {
            l.inside = true;
            this.rt[l.i].flash = 1;
            if (!l.lit && this.laneResetTime <= 0) {
              l.lit = true;
              this.addScore(SCORE.lane); this.bonus += 100;
              this.emit('lane', { i: l.i });
              if (this.lanes.every(x => x.lit)) {
                this.addScore(SCORE.lanes);
                this.raiseMultiplier();
                this.say('All lanes lit! +2,000', 2);
                this.emit('lanes');
                this.laneResetTime = 1.2;
              }
            } else this.addScore(SCORE.laneAgain);
          }
        } else if (d > Parts.SIZES.laneR + b.r) l.inside = false;
      }
      for (const s of this.spinners) {
        const sd = P.side(b.x, b.y, s.ax, s.ay, s.bx, s.by);
        const sign = sd > 0 ? 1 : sd < 0 ? -1 : 0;
        if (sign !== 0 && s.lastSide !== 0 && sign !== s.lastSide) {
          const c = P.closestOnSeg(b.x, b.y, s.ax, s.ay, s.bx, s.by);
          const len = Math.hypot(s.bx - s.ax, s.by - s.ay);
          if (c.t > 0 && c.t < 1 && Math.abs(sd / len) < b.r + 4) {
            const turns = T.clamp(Math.round(sp / 160), 1, 20);
            s.speed = Math.min(60, sp / 18);
            this.rt[s.i].flash = 1;
            this.addScore(SCORE.spin * turns);
            this.emit('spin', { i: s.i, turns: turns });
          }
        }
        if (sign !== 0) s.lastSide = sign;
      }
      for (const bu of this.burrows) {
        if (bu.cool > 0) continue;
        if (Math.hypot(b.x - bu.x, b.y - bu.y) < 13 && sp < 1400) {
          this.state = 'held';
          this.heldBurrow = bu;
          this.holdTime = 1.1;
          b.x = bu.x; b.y = bu.y; b.vx = 0; b.vy = 0;
          this.rt[bu.i].flash = 1;
          this.addScore(SCORE.burrow); this.bonus += 200;
          this.emit('burrow', { i: bu.i });
          return;
        }
      }
    }

    eject() {
      const bu = this.heldBurrow, b = this.ball;
      const jitter = (this.rng() - 0.5) * 0.12;
      const dx = bu.dir.x * Math.cos(jitter) - bu.dir.y * Math.sin(jitter);
      const dy = bu.dir.x * Math.sin(jitter) + bu.dir.y * Math.cos(jitter);
      b.x = bu.x + dx * 16; b.y = bu.y + dy * 16;
      b.vx = dx * 820; b.vy = dy * 820;
      bu.cool = 0.6;
      this.heldBurrow = null;
      this.state = 'play';
      this.emit('eject');
    }

    drain() {
      if (this.saveTimer > 0) {
        this.saveTimer = 0;
        this.ball = { x: this.launcher.restX, y: this.launcher.restY, vx: 0, vy: 0, r: T.BALL_R };
        this.say('Ball saved!', 2);
        this.emit('save');
        return;
      }
      const bonus = this.bonus * this.multiplier;
      this.addScore(bonus);
      this.lastBonus = bonus;
      this.say(bonus > 0 ? 'Bonus ' + bonus.toLocaleString('en-US') + (this.multiplier > 1 ? ' (' + this.multiplier + 'x)' : '') : 'Ball lost', 2);
      this.state = 'drained';
      this.drainTime = 2;
      this.emit('drain', { bonus: bonus });
    }

    nextBall() {
      if (!this.endless) this.ballNo += 1;
      if (!this.endless && this.ballNo > this.ballCount) {
        this.ballNo = this.ballCount;
        this.over = true;
        this.state = 'over';
        this.say('Game over', 9999);
        this.emit('gameOver', { score: this.score });
        return;
      }
      this.serve();
      this.emit('newBall', { ballNo: this.ballNo });
    }

    ballsLeft() { return Math.max(0, this.ballCount - this.ballNo); }
  }

  Game.STEP = STEP;
  Game.SCORE = SCORE;
  Game.BALLS_PER_GAME = BALLS_PER_GAME;
  T.Game = Game;
})(globalThis.Tinker = globalThis.Tinker || {});
