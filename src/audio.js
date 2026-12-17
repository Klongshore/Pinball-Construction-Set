/* Tinkertilt sounds, made on the fly with the Web Audio API (no sound files). */
(function (T) {
  'use strict';

  class Sound {
    constructor() { this.ctx = null; this.muted = false; this.last = {}; }

    // Browsers only allow sound after the player clicks or presses a key.
    unlock() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.35;
      this.master.connect(this.ctx.destination);
    }

    tone(freq, dur, type, vol, slideTo, delay) {
      if (!this.ctx || this.muted) return;
      const t0 = this.ctx.currentTime + (delay || 0);
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.3, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(this.master);
      o.start(t0); o.stop(t0 + dur + 0.02);
    }

    noise(dur, vol, freq) {
      if (!this.ctx || this.muted) return;
      const n = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      src.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq || 1200; g.gain.value = vol || 0.3;
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start();
    }

    // Do not repeat the same sound faster than `gap` seconds.
    ok(name, gap) {
      const now = this.ctx ? this.ctx.currentTime : 0;
      if (this.last[name] && now - this.last[name] < gap) return false;
      this.last[name] = now;
      return true;
    }

    play(name, data) {
      if (!this.ctx || this.muted) return;
      switch (name) {
        case 'flip': if (this.ok('flip', 0.05)) this.noise(0.05, 0.25, 2400); break;
        case 'thump': if (this.ok('thump', 0.04)) { this.tone(330, 0.12, 'square', 0.18, 150); this.tone(660, 0.06, 'sine', 0.1); } break;
        case 'kick': if (this.ok('kick', 0.04)) { this.noise(0.06, 0.35, 900); this.tone(520, 0.05, 'triangle', 0.12); } break;
        case 'target': this.tone(1320, 0.12, 'sine', 0.22); this.tone(1980, 0.08, 'sine', 0.1, null, 0.03); break;
        case 'drop': this.noise(0.08, 0.35, 600); this.tone(240, 0.1, 'triangle', 0.18, 120); break;
        case 'bank': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.14, 'triangle', 0.18, null, i * 0.07)); break;
        case 'dropsUp': this.tone(180, 0.15, 'triangle', 0.12, 360); break;
        case 'lane': this.tone(880, 0.1, 'sine', 0.2); this.tone(1175, 0.12, 'sine', 0.15, null, 0.05); break;
        case 'lanes': [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.12, 'sine', 0.18, null, i * 0.06)); break;
        case 'spin': {
          const n = Math.min(8, (data && data.turns) || 1);
          for (let i = 0; i < n; i++) this.tone(1600 - i * 60, 0.03, 'square', 0.06, null, i * 0.045);
          break;
        }
        case 'burrow': this.tone(200, 0.3, 'sine', 0.25, 600); break;
        case 'eject': this.noise(0.1, 0.3, 500); this.tone(500, 0.15, 'sawtooth', 0.08, 150); break;
        case 'launch': this.noise(0.18, 0.3 + 0.3 * ((data && data.power) || 0), 300); break;
        case 'clank': if (this.ok('clank', 0.06)) this.tone(150 + Math.random() * 40, 0.05, 'triangle', Math.min(0.15, ((data && data.impact) || 300) / 4000)); break;
        case 'peg': if (this.ok('peg', 0.05)) this.tone(700, 0.05, 'sine', 0.12); break;
        case 'flipperHit': if (this.ok('fh', 0.06)) this.noise(0.03, 0.2, 1800); break;
        case 'multiplier': this.tone(660, 0.1, 'square', 0.1); this.tone(990, 0.16, 'square', 0.1, null, 0.08); break;
        case 'save': this.tone(784, 0.1, 'triangle', 0.2); this.tone(1047, 0.18, 'triangle', 0.2, null, 0.1); break;
        case 'drain': this.tone(440, 0.5, 'sawtooth', 0.12, 110); break;
        case 'extraBall': [523, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.12, 'square', 0.12, null, i * 0.08)); break;
        case 'gameOver': [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.2, null, i * 0.2)); break;
        case 'shake': this.noise(0.15, 0.2, 200); break;
        case 'place': this.tone(520, 0.05, 'triangle', 0.15); break;
        case 'remove': this.tone(260, 0.08, 'triangle', 0.15, 160); break;
        default: break;
      }
    }
  }

  T.Sound = Sound;
})(globalThis.Tinker = globalThis.Tinker || {});
