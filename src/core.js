/* Tinkertilt core: shared namespace, table size and small helpers. */
(function (T) {
  'use strict';

  T.W = 600;          // table width in table units
  T.H = 1000;         // table height in table units
  T.BALL_R = 11;      // ball radius
  T.VERSION = 1;      // share-text format version

  T.clamp = function (v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; };
  T.deg = function (d) { return d * Math.PI / 180; };
  T.round1 = function (v) { return Math.round(v * 10) / 10; };

  // Small seeded random generator (mulberry32) so tests can be repeatable.
  T.makeRng = function (seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // Base64 for unicode text, in the browser and in Node.
  T.toBase64 = function (text) {
    if (typeof Buffer !== 'undefined') return Buffer.from(text, 'utf8').toString('base64');
    const bytes = new TextEncoder().encode(text);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  };
  T.fromBase64 = function (b64) {
    if (typeof Buffer !== 'undefined') return Buffer.from(b64, 'base64').toString('utf8');
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  };
})(globalThis.Tinker = globalThis.Tinker || {});
