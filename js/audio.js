/* «Мечта 2.0» — M.audio
 * Всё синтезируется в рантайме: короткие звуки и сэмплы «войлочного пианино» / колокольчиков
 * рендерятся в JS-буферы (модальный синтез: затухающие парциали + шумовые слои), затем
 * играются через Web Audio. Генеративная музыка — планировщик с упреждением (lookahead).
 * API: unlock(), sfx(name), setMusic(on), setSound(on), setMood('day'|'night'), duck(sec).
 */
(function () {
  'use strict';
  var M = window.M = window.M || {};
  var TAU = Math.PI * 2;

  /* ------------------------------------------------------------------ utils */
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function RNG(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pickW(rng, items, weights) {
    var s = 0, i;
    for (i = 0; i < weights.length; i++) s += weights[i];
    var r = rng() * s;
    for (i = 0; i < items.length; i++) { r -= weights[i]; if (r <= 0) return items[i]; }
    return items[items.length - 1];
  }

  /* ------------------------------------------------------- offline DSP (JS) */
  function biq(type, f, q, sr) {
    f = clamp(f, 10, sr * 0.45);
    var w = TAU * f / sr, cw = Math.cos(w), al = Math.sin(w) / (2 * q);
    var b0, b1, b2, a0 = 1 + al, a1 = -2 * cw, a2 = 1 - al;
    if (type === 'lp') { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; }
    else if (type === 'hp') { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; }
    else { b0 = al; b1 = 0; b2 = -al; } // band-pass, 0 dB peak
    return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
  }
  // static or swept biquad (fFn(tSec) → Hz), in place
  function filt(x, type, f, q, sr) {
    var swept = typeof f === 'function';
    var c = biq(type, swept ? f(0) : f, q, sr);
    var x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (var i = 0; i < x.length; i++) {
      if (swept && (i & 31) === 0) c = biq(type, f(i / sr), q, sr);
      var xi = x[i];
      var y = c[0] * xi + c[1] * x1 + c[2] * x2 - c[3] * y1 - c[4] * y2;
      x2 = x1; x1 = xi; y2 = y1; y1 = y; x[i] = y;
    }
    return x;
  }
  function noise(n, rng) { var x = new Float32Array(n); for (var i = 0; i < n; i++) x[i] = rng() * 2 - 1; return x; }
  function env(x, sr, fn) { for (var i = 0; i < x.length; i++) x[i] *= fn(i / sr); return x; }
  function fadeIn(x, sr, sec) {
    var n = Math.min(x.length, Math.max(1, Math.round(sec * sr)));
    for (var i = 0; i < n; i++) x[i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / n);
    return x;
  }
  function fadeOut(x, sr, sec) {
    var n = Math.min(x.length, Math.round(sec * sr)), L = x.length;
    for (var i = 0; i < n; i++) x[L - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / n);
    return x;
  }
  function peakOf(x) { var p = 0; for (var i = 0; i < x.length; i++) { var a = Math.abs(x[i]); if (a > p) p = a; } return p; }

  /* Sum of exponentially decaying sinusoids. parts: [ratio, amp, tauSlow, fastFrac, tauFast]
   * Recursive phasor — cheap; early exit once inaudible. */
  function modal(sr, f0, parts, dur, rng, out) {
    var n = Math.round(dur * sr);
    out = out || new Float32Array(n);
    var nyq = sr * 0.45;
    for (var p = 0; p < parts.length; p++) {
      var P = parts[p], f = f0 * P[0];
      if (f > nyq || f < 20) continue;
      var w = TAU * f / sr, c = Math.cos(w), s = Math.sin(w);
      var ph = rng ? rng() * TAU : 0, x = Math.cos(ph), y = Math.sin(ph);
      var ff = P[3] || 0;
      var e1 = P[1] * (1 - ff), e2 = P[1] * ff;
      var k1 = Math.exp(-1 / (P[2] * sr)), k2 = Math.exp(-1 / ((P[4] || P[2] * 0.2) * sr));
      for (var i = 0; i < n; i++) {
        out[i] += y * (e1 + e2);
        e1 *= k1; e2 *= k2;
        var nx = x * c - y * s; y = x * s + y * c; x = nx;
        if ((i & 1023) === 1023) {
          var r = 1 / Math.sqrt(x * x + y * y); x *= r; y *= r;
          if (e1 + e2 < 1e-5) break;
        }
      }
    }
    return out;
  }

  // stereo accumulation buffer
  function Out(sr, sec) { this.sr = sr; this.n = Math.ceil(sec * sr); this.L = new Float32Array(this.n); this.R = new Float32Array(this.n); }
  Out.prototype.add = function (x, t0, gain, pan) {
    pan = pan || 0;
    var a = (pan + 1) * Math.PI / 4, gl = Math.cos(a) * Math.SQRT2 * gain, gr = Math.sin(a) * Math.SQRT2 * gain;
    var o = Math.round(t0 * this.sr), L = this.L, R = this.R, n = this.n;
    for (var i = 0; i < x.length && o + i < n; i++) { var v = x[i]; L[o + i] += v * gl; R[o + i] += v * gr; }
    return this;
  };
  // moving pan: panFn(t01)
  Out.prototype.addPan = function (x, t0, gain, panFn) {
    var o = Math.round(t0 * this.sr), L = this.L, R = this.R, n = this.n, len = x.length;
    for (var i = 0; i < len && o + i < n; i++) {
      var a = (panFn(i / len) + 1) * Math.PI / 4;
      L[o + i] += x[i] * Math.cos(a) * Math.SQRT2 * gain; R[o + i] += x[i] * Math.sin(a) * Math.SQRT2 * gain;
    }
    return this;
  };
  Out.prototype.norm = function (peak) {
    var p = Math.max(peakOf(this.L), peakOf(this.R)) || 1, g = peak / p;
    for (var i = 0; i < this.n; i++) { this.L[i] *= g; this.R[i] *= g; }
    fadeOut(this.L, this.sr, 0.03); fadeOut(this.R, this.sr, 0.03);
    return this;
  };

  /* ------------------------------------------------------------ instruments */
  // Felt piano: soft hammer (slow attack, dark), slightly stretched partials, detuned unison twin,
  // two-stage decay (prompt + aftersound), felt thump and key-mechanism knock.
  function genPiano(sr, midi, vel, rng, durOpt) {
    var f0 = mtof(midi);
    var dur = durOpt || clamp(4.8 * Math.pow(262 / f0, 0.3), 2.6, 5.2);
    var n = Math.round(dur * sr), x = new Float32Array(n);
    var tau = clamp(1.25 * Math.pow(262 / f0, 0.5), 0.42, 2.6);
    var B = 0.00022, bright = 1500 + 1600 * vel, parts = [], twin = [];
    for (var k = 1; k <= 12; k++) {
      var r = k * Math.sqrt(1 + B * k * k), fk = f0 * r;
      if (fk > 6500) break;
      var a = (k === 1 ? 1 : 0.62 / Math.pow(k, 1.25)) * Math.exp(-fk / bright);
      a *= 0.45 + 0.55 * Math.abs(Math.sin(Math.PI * k / 7.7)); // hammer-position comb
      var tk = tau / (1 + 0.5 * (k - 1));
      if (a < 0.004) continue;
      parts.push([r, a, tk, 0.5, tk * 0.16]);
      if (k <= 5) twin.push([r * (1.00055 + 0.0003 * rng()), a * 0.33, tk * 1.15, 0.3, tk * 0.2]);
    }
    modal(sr, f0, parts, dur, rng, x);
    modal(sr, f0, twin, dur, rng, x);
    fadeIn(x, sr, 0.006 + 0.004 * (1 - vel));
    // felt hammer: short dark noise
    var hn = Math.round(0.06 * sr), h = filt(filt(noise(hn, rng), 'lp', Math.min(2200, f0 * 5), 0.7, sr), 'hp', 120, 0.7, sr);
    env(h, sr, function (t) { return Math.min(1, t / 0.0015) * Math.exp(-t / 0.011); });
    for (var i = 0; i < hn; i++) x[i] += h[i] * 0.22 * vel;
    // key knock (mechanism), very low and soft
    modal(sr, 72, [[1, 0.02 * vel, 0.03]], 0.2, rng, x);
    fadeOut(x, sr, Math.min(0.8, dur * 0.25));
    var p = peakOf(x) || 1; for (i = 0; i < n; i++) x[i] *= 0.8 / p;
    return x;
  }
  // Soft bell / celesta: gently inharmonic, shimmer from detuned twins.
  function genBell(sr, midi, rng, durOpt) {
    var f0 = mtof(midi), dur = durOpt || 4;
    var t = clamp(1.5 * Math.pow(880 / f0, 0.4), 0.7, 2.6);
    var x = modal(sr, f0, [
      [0.5, 0.06, t * 1.3], [1, 1, t, 0.25, 0.08], [1.0016, 0.45, t * 0.9],
      [2.005, 0.22, t * 0.5, 0.3, 0.05], [2.76, 0.11, t * 0.3], [5.4, 0.035, t * 0.1], [8.93, 0.012, t * 0.05]
    ], dur, rng);
    fadeIn(x, sr, 0.0025);
    var hn = Math.round(0.02 * sr), h = filt(noise(hn, rng), 'bp', Math.min(5000, f0 * 3), 1.2, sr);
    env(h, sr, function (tt) { return Math.exp(-tt / 0.003); });
    for (var i = 0; i < hn; i++) x[i] += h[i] * 0.05;
    fadeOut(x, sr, 0.6);
    var p = peakOf(x) || 1; for (i = 0; i < x.length; i++) x[i] *= 0.8 / p;
    return x;
  }
  // Wooden mallet (marimba-like bar with resonator)
  function genMallet(sr, midi, rng, soft) {
    var f0 = mtof(midi), tau = clamp(0.32 * Math.pow(440 / f0, 0.35), 0.12, 0.6);
    var x = modal(sr, f0, [[1, 1, tau, 0.35, 0.04], [3.98, soft ? 0.08 : 0.2, tau * 0.18], [9.2, soft ? 0.01 : 0.04, tau * 0.05]], tau * 6 + 0.05, rng);
    fadeIn(x, sr, soft ? 0.004 : 0.0018);
    var hn = Math.round(0.02 * sr), h = filt(noise(hn, rng), 'bp', Math.min(4000, f0 * 2.2), 1.1, sr);
    env(h, sr, function (t) { return Math.exp(-t / 0.0035); });
    for (var i = 0; i < hn; i++) x[i] += h[i] * (soft ? 0.08 : 0.18);
    return x;
  }
  // Small wooden knock (box / block)
  function genWood(sr, f, rng, len) {
    var x = modal(sr, f, [[1, 1, 0.028 * (len || 1)], [2.31, 0.45, 0.014], [3.87, 0.18, 0.007], [0.62, 0.15, 0.02]], 0.16, rng);
    fadeIn(x, sr, 0.0012);
    var hn = Math.round(0.012 * sr), h = filt(noise(hn, rng), 'bp', Math.min(4500, f * 2.6), 1.0, sr);
    env(h, sr, function (t) { return Math.exp(-t / 0.0025); });
    for (var i = 0; i < hn; i++) x[i] += h[i] * 0.35;
    return x;
  }
  // Soft felt drum / thump with pitch drop
  function genThump(sr, fa, fb, tau, rng) {
    var n = Math.round((tau * 7 + 0.02) * sr), x = new Float32Array(n), ph = 0;
    for (var i = 0; i < n; i++) {
      var t = i / sr, f = fb + (fa - fb) * Math.exp(-t / 0.035);
      ph += TAU * f / sr;
      x[i] = Math.sin(ph) * Math.min(1, t / 0.003) * Math.exp(-t / tau);
    }
    var h = filt(noise(Math.round(0.03 * sr), rng), 'lp', 900, 0.7, sr);
    env(h, sr, function (t) { return Math.exp(-t / 0.006); });
    for (i = 0; i < h.length; i++) x[i] += h[i] * 0.2;
    return x;
  }
  // Paper: airy swept band noise + crinkle micro-impulses + low flap; all kept under ~7 kHz.
  function genPaper(sr, dur, rng, o) {
    var n = Math.round(dur * sr);
    var air = filt(noise(n, rng), 'bp', function (t) { return o.f(t / dur); }, o.q || 0.9, sr);
    env(air, sr, function (t) { return o.e(t / dur); });
    var cr = new Float32Array(n), rate = o.crinkle || 0;
    for (var i = 0; i < n; i++) {
      var e = o.e(i / n);
      if (rng() < rate * e / sr * 1000) cr[i] = (rng() * 2 - 1) * (0.4 + 0.6 * rng()) * e;
    }
    filt(cr, 'bp', o.cf || 3200, 1.3, sr);
    var x = new Float32Array(n);
    for (i = 0; i < n; i++) x[i] = air[i] * (o.air == null ? 1 : o.air) + cr[i] * 2.2;
    filt(x, 'lp', 6500, 0.6, sr); filt(x, 'lp', 7000, 0.6, sr); filt(x, 'hp', 180, 0.7, sr);
    fadeIn(x, sr, 0.003); fadeOut(x, sr, 0.01);
    return x;
  }
  function hump(a, p) { // asymmetric smooth hump on [0,1], peak at a
    return function (u) { if (u <= 0 || u >= 1) return 0; var v = u < a ? u / a : (1 - u) / (1 - a); return Math.pow(Math.sin(v * Math.PI / 2), p || 2); };
  }

  /* ------------------------------------------------------------------ moods */
  var MOODS = {
    day: { // D lydian / D major pentatonic, airy, brighter, a bit denser
      root: 62, pent: [0, 2, 4, 7, 9], color: [6, 11], lo: 62, hi: 86,
      grid: 0.6, chordLens: [12, 16, 16, 20], noteP: 0.5, dyadP: 0.2, bellP: 0.45, rollP: 0.3,
      chords: { I: [50, 57, 64, 66], II: [52, 59, 64, 68], vi: [47, 54, 57, 62], iii: [54, 61, 64, 69], V: [45, 52, 59, 61] },
      next: { I: { II: 0.35, vi: 0.3, V: 0.2, iii: 0.15 }, II: { I: 0.5, vi: 0.3, iii: 0.2 }, vi: { II: 0.3, I: 0.3, iii: 0.2, V: 0.2 },
        iii: { vi: 0.4, II: 0.3, I: 0.3 }, V: { I: 0.5, vi: 0.3, II: 0.2 } },
      start: 'I', lpf: 4200, padCut: [650, 1100], padGain: 0.055, rev: 0.5, water: [0.16, 0.42], birds: true,
      step: [69, 74, 76, 78, 81, 83, 86], err: [69, 66], arp: [62, 66, 69, 74], chord: [50, 62, 66, 69, 76], top: [78, 81, 86, 90],
      week: [62, 64, 66, 69, 71, 74]
    },
    night: { // C# aeolian / minor pentatonic, lower, slower, darker, more pad
      root: 61, pent: [0, 3, 5, 7, 10], color: [2, 8], lo: 56, hi: 78,
      grid: 0.78, chordLens: [10, 12, 12, 16], noteP: 0.38, dyadP: 0.25, bellP: 0.3, rollP: 0.4,
      chords: { i: [49, 56, 59, 64], VI: [45, 52, 56, 61], III: [52, 59, 63, 66], iv: [54, 61, 64, 68], VII: [47, 54, 61, 63] },
      next: { i: { VI: 0.4, iv: 0.3, III: 0.2, VII: 0.1 }, VI: { i: 0.3, III: 0.3, iv: 0.2, VII: 0.2 }, III: { VI: 0.3, i: 0.4, VII: 0.3 },
        iv: { i: 0.5, VI: 0.3, VII: 0.2 }, VII: { i: 0.4, III: 0.4, VI: 0.2 } },
      start: 'i', lpf: 2300, padCut: [420, 720], padGain: 0.06, rev: 0.68, water: [0.12, 0.3], crickets: true,
      step: [68, 73, 76, 78, 80, 83, 85], err: [68, 64], arp: [61, 64, 68, 73], chord: [49, 61, 64, 68, 75], top: [76, 80, 85, 88],
      week: [61, 63, 64, 68, 71, 73]
    }
  };
  Object.keys(MOODS).forEach(function (k) {
    var md = MOODS[k], pool = [], w = [];
    for (var m = md.lo; m <= md.hi; m++) {
      var pc = ((m - md.root) % 12 + 12) % 12;
      if (md.pent.indexOf(pc) >= 0) { pool.push(m); w.push(1); }
      else if (md.color.indexOf(pc) >= 0) { pool.push(m); w.push(0.3); }
    }
    md.pool = pool; md.poolW = w; md.name = k;
  });

  /* ---------------------------------------------------------- SFX recipes */
  // each returns Out (stereo). mood-tuned where pitched.
  var SFX = {
    tap: function (sr, rng) {
      var o = new Out(sr, 0.16);
      o.add(genWood(sr, 1050, rng, 0.8), 0, 0.8, 0);
      var p = filt(noise(Math.round(0.008 * sr), rng), 'bp', 2600, 0.8, sr);
      env(p, sr, function (t) { return Math.exp(-t / 0.0018); });
      o.add(p, 0, 0.2, 0);
      return o.norm(0.2);
    },
    toggle: function (sr, rng) {
      var o = new Out(sr, 0.22);
      o.add(genWood(sr, 1500, rng, 0.6), 0, 0.5, -0.05);
      o.add(genWood(sr, 1080, rng, 0.9), 0.042, 1, 0.05);
      o.add(genThump(sr, 220, 140, 0.018, rng), 0.042, 0.35, 0);
      return o.norm(0.26);
    },
    open: function (sr, rng, md) {
      var o = new Out(sr, 0.7);
      o.add(genMallet(sr, md.arp[2], rng), 0, 0.7, -0.15);
      o.add(genMallet(sr, md.arp[3], rng), 0.075, 1, 0.15);
      o.add(genPaper(sr, 0.26, rng, { f: function (u) { return 900 + 1900 * u; }, e: hump(0.6, 2), crinkle: 2, air: 0.9 }), 0, 0.5, 0);
      return o.norm(0.34);
    },
    close: function (sr, rng, md) {
      var o = new Out(sr, 0.6);
      o.add(genMallet(sr, md.arp[3], rng, true), 0, 0.7, 0.15);
      o.add(genMallet(sr, md.arp[2], rng, true), 0.07, 0.9, -0.15);
      o.add(genPaper(sr, 0.22, rng, { f: function (u) { return 2500 - 1700 * u; }, e: hump(0.35, 2), crinkle: 1.5, air: 0.9 }), 0, 0.45, 0);
      return o.norm(0.28);
    },
    step: function (sr, rng, md, midi) {
      var o = new Out(sr, 1.5), f0 = mtof(midi);
      // warm "ding": celesta-like bar, mostly fundamental, soft octave, faint inharmonic shimmer
      var d = modal(sr, f0, [[1, 1, 0.5, 0.35, 0.07], [1.0012, 0.28, 0.45], [2.003, 0.2, 0.2, 0.3, 0.04], [3.01, 0.05, 0.09], [4.07, 0.035, 0.04]], 1.5, rng);
      fadeIn(d, sr, 0.0025);
      o.add(d, 0, 1, 0);
      // wooden body under the ding (warmth, "tactile" weight)
      var b = modal(sr, f0 / 2, [[1, 1, 0.07], [1.5, 0.15, 0.03]], 0.4, rng); fadeIn(b, sr, 0.003);
      o.add(b, 0, 0.2, 0);
      // felt mallet contact
      var h = filt(noise(Math.round(0.03 * sr), rng), 'lp', 1900, 0.7, sr);
      env(h, sr, function (t) { return Math.min(1, t / 0.001) * Math.exp(-t / 0.006); });
      o.add(h, 0, 0.16, 0);
      // paper rustle (a ticked-off checklist item)
      var pan = (rng() - 0.5) * 0.5;
      o.add(genPaper(sr, 0.17, rng, { f: function (u) { return 2200 + 1200 * u; }, e: hump(0.3, 1.5), crinkle: 5, air: 0.6, cf: 3000 }), 0.004, 0.8, pan);
      return o.norm(0.5);
    },
    // heavy recipes are generators: they yield between layers so warm-up can be sliced across frames
    stage: function* (sr, rng, md) {
      var o = new Out(sr, 3.2), i;
      // construction knocks
      o.add(genWood(sr, 520, rng, 1.3), 0.0, 0.45, -0.3);
      o.add(genWood(sr, 610, rng, 1.3), 0.12, 0.4, 0.3);
      o.add(genThump(sr, 150, 70, 0.08, rng), 0, 0.55, 0);
      yield;
      // rising mallet arpeggio
      for (i = 0; i < md.arp.length; i++) o.add(genMallet(sr, md.arp[i], rng), 0.05 + i * 0.085, 0.45 + i * 0.08, -0.3 + i * 0.2);
      yield;
      // felt piano chord swell (slightly rolled)
      for (i = 0; i < md.chord.length; i++) { o.add(genPiano(sr, md.chord[i], 0.55, rng, 2.4), 0.42 + i * 0.022, i === 0 ? 0.42 : 0.3, -0.25 + i * 0.12); yield; }
      o.add(genThump(sr, 120, 58, 0.12, rng), 0.42, 0.5, 0);
      // bells sparkle on top
      for (i = 0; i < md.top.length; i++) { o.add(genBell(sr, md.top[i], rng, 2.2), 0.5 + i * 0.13, 0.17 - i * 0.02, i % 2 ? 0.4 : -0.4); yield; }
      return o.norm(0.58);
    },
    week: function* (sr, rng, md) {
      var o = new Out(sr, 3.6), t = 0, i, m;
      for (i = 0; i < md.week.length; i++) {
        m = md.week[i];
        o.add(genPiano(sr, m + 12, 0.5 + i * 0.03, rng, 2.2), t, 0.32, -0.3 + i * 0.12);
        if (i % 2 === 1) o.add(genBell(sr, m + 24, rng, 2), t + 0.01, 0.07, 0.35);
        t += i < 3 ? 0.15 : 0.19;
        yield;
      }
      t += 0.12;
      var ch = [md.chord[0] - 12].concat(md.chord.slice(1));
      for (i = 0; i < ch.length; i++) { o.add(genPiano(sr, ch[i], 0.6, rng, 2.6), t + i * 0.03, i === 0 ? 0.45 : 0.27, -0.3 + i * 0.15); yield; }
      o.add(genThump(sr, 120, 55, 0.14, rng), t, 0.45, 0);
      for (i = 0; i < md.top.length; i++) { o.add(genBell(sr, md.top[i], rng, 2.2), t + 0.08 + i * 0.16, 0.14 - i * 0.02, i % 2 ? 0.45 : -0.45); yield; }
      return o.norm(0.56);
    },
    card: function (sr, rng) {
      var o = new Out(sr, 0.5);
      var e = function (u) { return 0.75 * hump(0.18, 2)(u / 0.55) + hump(0.4, 2)((u - 0.45) / 0.55); };
      var p = genPaper(sr, 0.36, rng, { f: function (u) { return u < 0.5 ? 1300 + 2600 * u : 2600 - 1400 * (u - 0.5); }, e: e, crinkle: 5, air: 1 });
      o.addPan(p, 0, 1, function (u) { return -0.35 + 0.7 * u; });
      o.add(genThump(sr, 150, 95, 0.025, rng), 0.27, 0.22, 0.25);
      return o.norm(0.3);
    },
    page: function (sr, rng) {
      var o = new Out(sr, 0.75);
      var p = genPaper(sr, 0.58, rng, { f: function (u) { return 700 + 2300 * Math.sin(u * Math.PI * 0.85); }, e: hump(0.62, 1.6), crinkle: 7, air: 0.9 });
      o.addPan(p, 0, 1, function (u) { return 0.45 - 0.9 * u; });
      o.add(genThump(sr, 140, 90, 0.03, rng), 0.5, 0.2, -0.35);
      return o.norm(0.28);
    },
    stamp: function (sr, rng) {
      var o = new Out(sr, 0.55);
      o.add(genThump(sr, 170, 78, 0.06, rng), 0, 0.8, 0);       // rubber + desk body
      o.add(genWood(sr, 330, rng, 1.8), 0.002, 0.85, 0);         // wooden handle "thock"
      o.add(genWood(sr, 610, rng, 1.0), 0.003, 0.3, 0);
      var s = filt(noise(Math.round(0.05 * sr), rng), 'lp', 2400, 0.7, sr);
      env(s, sr, function (t) { return Math.min(1, t / 0.0008) * Math.exp(-t / 0.01); });
      o.add(s, 0.001, 0.5, 0);
      o.add(genPaper(sr, 0.09, rng, { f: function () { return 2600; }, e: hump(0.2, 1), crinkle: 6, air: 0.3 }), 0.03, 0.15, 0.1);
      o.add(genPaper(sr, 0.05, rng, { f: function () { return 3000; }, e: hump(0.3, 1), crinkle: 8, air: 0.4 }), 0.33, 0.1, -0.1); // lift-off
      return o.norm(0.46);
    },
    whoosh: function (sr, rng) {
      var o = new Out(sr, 0.7), dur = 0.56;
      var a = genPaper(sr, dur, rng, { f: function (u) { return 350 + 1400 * Math.sin(Math.PI * Math.pow(u, 0.8)); }, e: hump(0.58, 2.2), crinkle: 0, air: 1, q: 1.1 });
      var n = Math.round(dur * sr), low = filt(noise(n, rng), 'lp', 520, 0.7, sr);
      env(low, sr, function (t) { return hump(0.55, 2)(t / dur); });
      for (var i = 0; i < n; i++) a[i] += low[i] * 0.7;
      o.addPan(a, 0, 1, function (u) { return -0.6 + 1.2 * u; });
      return o.norm(0.28);
    },
    soft_error: function (sr, rng, md) {
      var o = new Out(sr, 0.65);
      var a = genMallet(sr, md.err[0], rng, true), b = genMallet(sr, md.err[1], rng, true);
      filt(a, 'lp', 1500, 0.7, sr); filt(b, 'lp', 1300, 0.7, sr);
      o.add(a, 0, 0.8, -0.1).add(b, 0.14, 1, 0.1);
      o.add(genThump(sr, 160, 110, 0.03, rng), 0.14, 0.25, 0);
      return o.norm(0.28);
    }
  };
  var SFX_VARIANTS = { card: 3, page: 3, stamp: 2, whoosh: 2, tap: 2, toggle: 2 };
  var SFX_DUCK = { stage: [1.7, 0.3], week: [2.6, 0.3], step: [0.5, 0.65], soft_error: [0.4, 0.7] };
  var SFX_JITTER = { tap: 0.04, toggle: 0.03, card: 0.06, page: 0.05, stamp: 0.04, whoosh: 0.08, open: 0.004, close: 0.004, step: 0.003 };

  /* ----------------------------------------------------- nature generators */
  function genBird(sr, rng) {
    var type = rng(), notes = [], t = 0, i;
    if (type < 0.45) { // warble
      var base = 2700 + rng() * 1100, k = 4 + Math.floor(rng() * 4);
      for (i = 0; i < k; i++) { var d = 0.05 + rng() * 0.05; notes.push([t, d, base + (rng() - 0.5) * 700, (rng() - 0.5) * 1400]); t += d + 0.03 + rng() * 0.06; }
    } else if (type < 0.75) { // two-tone call
      var hi = 3300 + rng() * 600, reps = rng() < 0.5 ? 1 : 2;
      for (i = 0; i < reps; i++) { notes.push([t, 0.16, hi, -60]); t += 0.22; notes.push([t, 0.2, hi * 0.8, -40]); t += 0.45; }
    } else { // trill
      var f = 3800 + rng() * 700, m = 9 + Math.floor(rng() * 8), rate = 0.045 + rng() * 0.02;
      for (i = 0; i < m; i++) { notes.push([t, rate * 0.6, f * (1 - i * 0.008), 500]); t += rate; }
    }
    var dur = t + 0.1, n = Math.round(dur * sr), x = new Float32Array(n);
    notes.forEach(function (nt) {
      var s0 = Math.round(nt[0] * sr), len = Math.round(nt[1] * sr), ph = 0, vib = 20 + rng() * 25;
      for (var j = 0; j < len && s0 + j < n; j++) {
        var u = j / len, f = nt[2] + nt[3] * u + 120 * Math.sin(TAU * vib * j / sr);
        ph += TAU * f / sr;
        var a = Math.pow(Math.sin(Math.PI * u), 2);
        x[s0 + j] += (Math.sin(ph) + 0.06 * Math.sin(2 * ph)) * a;
      }
    });
    filt(x, 'lp', 6000, 0.7, sr);
    var p = peakOf(x) || 1; for (i = 0; i < n; i++) x[i] /= p;
    return x;
  }
  function genCrickets(sr, rng) {
    var dur = 1.5, n = Math.round(dur * sr), x = new Float32Array(n), f = 4300 + rng() * 300;
    for (var c = 0; c < 3; c++) {
      var t0 = 0.05 + c * 0.48 + rng() * 0.04, pulses = 3 + (rng() < 0.5 ? 1 : 0);
      for (var p = 0; p < pulses; p++) {
        var s0 = Math.round((t0 + p * 0.024) * sr), len = Math.round(0.014 * sr), amp = 0.7 + rng() * 0.3;
        for (var j = 0; j < len; j++) x[s0 + j] += Math.sin(TAU * f * j / sr) * Math.pow(Math.sin(Math.PI * j / len), 2) * amp;
      }
    }
    return x;
  }

  /* ------------------------------------------------------- reverb impulse */
  function makeIR(ctx, sec, rng) {
    var sr = ctx.sampleRate, n = Math.round(sec * sr), b = ctx.createBuffer(2, n, sr);
    var t60 = sec * 0.85, pre = Math.round(0.014 * sr);
    for (var ch = 0; ch < 2; ch++) {
      var d = b.getChannelData(ch), lp = 0, a = 1, k = 0, kd = Math.exp(-6.9 / (t60 * sr));
      for (var i = pre; i < n; i++) {
        if (((i - pre) & 63) === 0) { // tail darkens: 7 kHz → 1.2 kHz
          var fc = 7000 * Math.pow(1200 / 7000, i / n);
          k = 1 - Math.exp(-TAU * fc / sr);
        }
        var t = (i - pre) / sr;
        lp += k * ((rng() * 2 - 1) - lp);
        d[i] = lp * a * (t < 0.02 ? t / 0.02 : 1);
        a *= kd;
      }
      // a few early reflections
      for (var r = 0; r < 6; r++) { var at = Math.round((0.012 + rng() * 0.05) * sr) + pre; d[at] += (rng() - 0.5) * 0.6 * Math.exp(-r * 0.3); }
      fadeOut(d, sr, 0.3);
    }
    return b;
  }

  /* ================================================================ Engine */
  function Engine(ctx, opt) {
    opt = opt || {};
    this.ctx = ctx;
    this.rng = opt.seed != null ? RNG(opt.seed) : Math.random;
    this.sr = ctx.sampleRate;
    this.mood = 'day'; this.md = MOODS.day;
    this.cache = {}; this.jobs = {}; this.vEnds = []; this.sfxVoices = 0;
    this.lastStep = { i: -1, t: -9 };
    var c = ctx;
    // safety soft-clipper: linear below 0.6, smooth knee up to ~0.95 (no makeup gain, no pumping)
    this.out = c.createWaveShaper();
    var cn = 2049, curve = new Float32Array(cn);
    for (var ci = 0; ci < cn; ci++) {
      var xv = ci / (cn - 1) * 2 - 1, ax = Math.abs(xv);
      curve[ci] = (ax < 0.6 ? ax : 0.6 + 0.35 * Math.tanh((ax - 0.6) / 0.35)) * (xv < 0 ? -1 : 1);
    }
    this.out.curve = curve; this.out.oversample = 'none';
    this.master = c.createGain(); this.master.gain.value = 0.9;
    this.master.connect(this.out); this.out.connect(c.destination);

    this.reverb = c.createConvolver();
    var rv = this.reverb;
    if (opt.deferIR) setTimeout(function () { rv.buffer = makeIR(c, 2.6, RNG(7)); }, 30); // keep unlock() light
    else rv.buffer = makeIR(c, 2.6, RNG(7));
    this.revOut = c.createGain(); this.revOut.gain.value = 0.8;
    this.reverb.connect(this.revOut); this.revOut.connect(this.master);

    this.sfxBus = c.createGain(); this.sfxBus.gain.value = 1;
    this.sfxBus.connect(this.master);
    this.sfxSend = c.createGain(); this.sfxSend.gain.value = 0.16;
    this.sfxBus.connect(this.sfxSend); this.sfxSend.connect(this.reverb);

    // music: voices → lpf → mix ┐
    //        nature → natMix    ├→ level (fade) → duck → master (+ reverb send)
    this.musIn = c.createGain();
    this.musLP = c.createBiquadFilter(); this.musLP.type = 'lowpass'; this.musLP.frequency.value = this.md.lpf; this.musLP.Q.value = 0.5;
    this.natMix = c.createGain(); this.natMix.gain.value = 3;
    this.level = c.createGain(); this.level.gain.value = 0;
    this.duckG = c.createGain(); this.duckG.gain.value = 1;
    this.musSend = c.createGain(); this.musSend.gain.value = this.md.rev;
    this.musIn.connect(this.musLP); this.musLP.connect(this.level); this.natMix.connect(this.level);
    this.level.connect(this.duckG); this.duckG.connect(this.master);
    this.duckG.connect(this.musSend); this.musSend.connect(this.reverb);
    this.musicGain = opt.musicGain || 0.18;

    var real = new Float32Array([0, 0, 0, 0, 0, 0, 0]), imag = new Float32Array([0, 1, 0.28, 0.12, 0.05, 0.025, 0.01]);
    this.padWave = c.createPeriodicWave(real, imag);
    this.mus = { on: false, next: 0, chordName: null, stepIn: 0, chordLen: 0, idx: -1, rest: 0, phraseLeft: 4, cur: [], motif: null, mpos: 0 };
    this.nat = { lapAt: 0, birdAt: 0, crA: 0, crB: 0, src: null };
  }
  var E = Engine.prototype;

  // make() returns Float32Array | Out | iterator (generator recipe). budgetMs: slice the work (warm-up).
  E.buf = function (key, make, budgetMs) {
    var b = this.cache[key];
    if (b) return b;
    var o, job = this.jobs[key];
    if (!job) {
      o = make();
      if (o && typeof o.next === 'function') job = this.jobs[key] = o;
    }
    if (job) {
      var t0 = Date.now(), r;
      do { r = job.next(); } while (!r.done && (budgetMs == null || Date.now() - t0 < budgetMs));
      if (!r.done) return null;
      delete this.jobs[key];
      o = r.value;
    }
    if (o instanceof Float32Array) { b = this.ctx.createBuffer(1, o.length, this.sr); b.getChannelData(0).set(o); }
    else { b = this.ctx.createBuffer(2, o.n, this.sr); b.getChannelData(0).set(o.L); b.getChannelData(1).set(o.R); }
    return (this.cache[key] = b);
  };
  E.sfxBuf = function (name, variant, midi, budgetMs) {
    var self = this, md = this.md, pitched = /open|close|stage|week|soft_error|step/.test(name);
    var key = 'sfx:' + name + ':' + (pitched ? md.name : '') + ':' + (variant || 0) + ':' + (midi || '');
    return this.buf(key, function () { return SFX[name](self.sr, RNG(1 + (variant || 0) * 977 + (midi || 0) * 31 + name.length * 7), md, midi); }, budgetMs);
  };
  E.stepMidi = function (now) {
    var notes = this.md.step, L = this.lastStep, i;
    if (now - L.t < 2.2 && L.i >= 0) { i = L.i + 1 + (this.rng() < 0.2 ? 1 : 0); if (i >= notes.length) i = 2 + Math.floor(this.rng() * 3); }
    else { i = Math.floor(this.rng() * 3); if (i === L.i) i = (i + 1) % 3; }
    L.i = i; L.t = now;
    return notes[i];
  };
  E.sfx = function (name, when) {
    if (!SFX[name]) return;
    var c = this.ctx, t = when != null ? when : c.currentTime;
    if (this.sfxVoices > 10) return;
    var midi = name === 'step' ? this.stepMidi(t) : 0;
    var nv = SFX_VARIANTS[name] || 1, v = nv > 1 ? Math.floor(this.rng() * nv) : 0;
    var b = this.sfxBuf(name, v, midi);
    var s = c.createBufferSource(), g = c.createGain(), self = this;
    s.buffer = b;
    var j = SFX_JITTER[name] || 0;
    s.playbackRate.value = 1 + (this.rng() * 2 - 1) * j;
    g.gain.value = 0.88 + this.rng() * 0.12;
    s.connect(g); g.connect(this.sfxBus);
    this.sfxVoices++;
    s.onended = function () { self.sfxVoices--; try { g.disconnect(); } catch (e) { } };
    s.start(t);
    var d = SFX_DUCK[name];
    if (d && this.mus.on) this.duck(d[0], d[1], t);
  };
  E.duck = function (sec, depth, when) {
    var p = this.duckG.gain, t = when != null ? when : this.ctx.currentTime;
    depth = depth == null ? 0.3 : depth;
    p.cancelScheduledValues(t);
    p.setTargetAtTime(depth, t, 0.06);
    p.setTargetAtTime(1, t + Math.max(0.1, sec), 0.5);
  };
  E.setSound = function (on, when) {
    var t = when != null ? when : this.ctx.currentTime, p = this.sfxBus.gain;
    p.cancelScheduledValues(t); p.setTargetAtTime(on ? 1 : 0, t, 0.03);
  };
  E.setMood = function (mood, when) {
    if (!MOODS[mood] || mood === this.mood) return;
    var t = when != null ? when : this.ctx.currentTime, old = this.md;
    this.mood = mood; this.md = MOODS[mood];
    this.musLP.frequency.setTargetAtTime(this.md.lpf, t, 1);
    this.musSend.gain.setTargetAtTime(this.md.rev, t, 1);
    var m = this.mus;
    if (m.idx >= 0) { var prev = old.pool[m.idx]; m.idx = this.nearest(prev); }
    m.chordName = null; m.chordLen = 0; m.motif = null;
    this.lastStep.i = -1;
  };
  E.nearest = function (midi) {
    var pool = this.md.pool, bi = 0, bd = 1e9;
    for (var i = 0; i < pool.length; i++) { var d = Math.abs(pool[i] - midi); if (d < bd) { bd = d; bi = i; } }
    return bi;
  };

  /* ---- music voices */
  E.piano = function (midi, t, vel, pan) {
    if (this.busy(t) >= 16) return;
    var center = clamp(36 + Math.round((midi - 36) / 6) * 6, 36, 96), self = this;
    var b = this.buf('pno:' + center, function () { return genPiano(self.sr, center, 0.6, RNG(center * 13)); });
    this.voice(b, t, Math.pow(2, (midi - center) / 12), vel * 2.0, pan == null ? clamp((midi - 64) / 40, -0.45, 0.45) : pan);
  };
  E.bell = function (midi, t, vel, pan) {
    if (this.busy(t) >= 16) return;
    var center = clamp(72 + Math.round((midi - 72) / 6) * 6, 72, 102), self = this;
    var b = this.buf('bell:' + center, function () { return genBell(self.sr, center, RNG(center * 17), 3.6); });
    this.voice(b, t, Math.pow(2, (midi - center) / 12), vel * 0.6, pan);
  };
  // voice cap by scheduled end-times (works for lookahead scheduling and offline rendering alike)
  E.busy = function (t) {
    var v = this.vEnds, k = 0;
    for (var i = 0; i < v.length; i++) if (v[i] > t) v[k++] = v[i];
    v.length = k;
    return k;
  };
  E.voice = function (b, t, rate, gain, pan) {
    var c = this.ctx, s = c.createBufferSource(), g = c.createGain(), last = g;
    s.buffer = b; s.playbackRate.value = rate; g.gain.value = gain;
    s.connect(g);
    if (c.createStereoPanner) { var p = c.createStereoPanner(); p.pan.value = pan || 0; g.connect(p); last = p; }
    last.connect(this.musIn);
    this.vEnds.push(t + b.duration / rate);
    s.onended = function () { try { last.disconnect(); } catch (e) { } };
    s.start(t);
  };
  E.pad = function (chord, t, dur) {
    var c = this.ctx, md = this.md, rng = this.rng;
    var f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.Q.value = 0.6;
    var c0 = md.padCut[0] + rng() * 120, c1 = md.padCut[1] - rng() * 150;
    var atk = 2.6 + rng() * 1.2, rel = 4, end = t + dur;
    f.frequency.setValueAtTime(c0, t);
    f.frequency.linearRampToValueAtTime(c1, t + dur * 0.55);
    f.frequency.linearRampToValueAtTime(c0 * 0.8, end + rel);
    g.gain.setValueAtTime(0, t);
    g.gain.setTargetAtTime(md.padGain, t, atk / 3);
    g.gain.setTargetAtTime(0, end, rel / 4);
    f.connect(g); g.connect(this.musIn);
    var stopAt = end + rel * 1.6, oscs = [];
    chord.forEach(function (m, i) {
      for (var k = 0; k < 2; k++) {
        var o = c.createOscillator();
        o.setPeriodicWave(this.padWave);
        o.frequency.value = mtof(m);
        o.detune.value = (k ? 7 : -7) + (rng() - 0.5) * 4;
        var node = o;
        if (c.createStereoPanner) { var p = c.createStereoPanner(); p.pan.value = (k ? 0.5 : -0.5) * (0.5 + i * 0.15); o.connect(p); node = p; }
        node.connect(f);
        o.start(t); o.stop(stopAt);
        oscs.push(o);
      }
    }, this);
    oscs[oscs.length - 1].onended = function () { try { g.disconnect(); f.disconnect(); } catch (e) { } };
  };

  E.newChord = function (t) {
    var md = this.md, m = this.mus, rng = this.rng, name;
    if (!m.chordName || !md.chords[m.chordName]) name = md.start;
    else { var nx = md.next[m.chordName], keys = Object.keys(nx); name = pickW(rng, keys, keys.map(function (k) { return nx[k]; })); }
    m.chordName = name;
    m.chordLen = md.chordLens[Math.floor(rng() * md.chordLens.length)];
    m.stepIn = 0;
    var ch = md.chords[name], g = md.grid;
    this.pad(ch, t, m.chordLen * g);
    var bass = ch[0] - 12 >= 40 ? ch[0] - 12 : ch[0];
    if (rng() < 0.85) this.piano(bass, t + rng() * 0.02, 0.3 + rng() * 0.1, -0.2);
    if (rng() < 0.4) this.piano(ch[1] - 12 >= 36 ? ch[1] - 12 : ch[1], t + g * 2, 0.3, -0.15);
    if (rng() < md.rollP) { // gently rolled mid-register chord
      for (var i = 1; i < ch.length; i++) this.piano(ch[i], t + g * 0.5 + i * (0.05 + rng() * 0.04), 0.25 + rng() * 0.1);
    }
    if (rng() < md.bellP) {
      var k = 1 + Math.floor(rng() * 3), bt = t + g * (1 + Math.floor(rng() * 4));
      for (var b = 0; b < k; b++) {
        var bm = ch[1 + Math.floor(rng() * (ch.length - 1))];
        while (bm < 79) bm += 12; if (bm > 98) bm -= 12;
        this.bell(bm, bt, 0.5 + rng() * 0.5, (rng() - 0.5) * 1.2);
        bt += 0.3 + rng() * 0.9;
      }
    }
  };
  E.melodyNote = function (strong) {
    var md = this.md, m = this.mus, rng = this.rng, pool = md.pool, n = pool.length, center = (n - 1) * 0.45, step;
    if (m.idx < 0) m.idx = Math.round(center);
    if (m.motif && m.mpos < m.motif.length) step = m.motif[m.mpos++];
    else {
      step = pickW(rng, [-3, -2, -1, 0, 1, 2, 3], [0.04, 0.16, 0.3, 0.05, 0.3, 0.16, 0.04]);
      if (m.idx > center + 4 && step > 0 && rng() < 0.5) step = -step;
      if (m.idx < center - 4 && step < 0 && rng() < 0.5) step = -step;
    }
    var idx = m.idx + step;
    if (idx < 0) idx = -idx; if (idx >= n) idx = 2 * (n - 1) - idx;
    idx = clamp(idx, 0, n - 1);
    if (md.poolW[idx] < 1 && rng() < 0.6) idx = clamp(idx + (step >= 0 ? 1 : -1), 0, n - 1);
    if (strong && rng() < 0.6) { // land on a chord tone
      var pcs = md.chords[m.chordName].map(function (x) { return x % 12; });
      for (var d = 0; d < 3; d++) {
        if (idx + d < n && pcs.indexOf(pool[idx + d] % 12) >= 0) { idx += d; break; }
        if (idx - d >= 0 && pcs.indexOf(pool[idx - d] % 12) >= 0) { idx -= d; break; }
      }
    }
    m.cur.push(idx - m.idx);
    m.idx = idx;
    return pool[idx];
  };
  E.stepMusic = function (t) {
    var md = this.md, m = this.mus, rng = this.rng;
    if (!m.chordName || m.stepIn >= m.chordLen) this.newChord(t);
    var s = m.stepIn++;
    if (m.rest > 0) { m.rest--; return; }
    var p = md.noteP * (s % 2 === 0 ? 1.3 : 0.7);
    if (rng() >= p) return;
    var note = this.melodyNote(s % 4 === 0), vel = 0.32 + rng() * 0.28 + (s % 4 === 0 ? 0.08 : 0);
    var tt = t + (rng() - 0.3) * 0.035;
    this.piano(note, tt, vel);
    if (rng() < md.dyadP && m.idx > 2) this.piano(md.pool[m.idx - 2], tt + 0.012, vel * 0.55);
    if (--m.phraseLeft <= 0) {
      m.rest = 2 + Math.floor(rng() * 6);
      m.phraseLeft = 3 + Math.floor(rng() * 5);
      if (rng() < 0.35 && m.cur.length > 2) { m.motif = m.cur.slice(0); m.mpos = 0; m.idx = clamp(m.idx + Math.floor((rng() - 0.5) * 6), 0, md.pool.length - 1); }
      else m.motif = null;
      m.cur = [];
    }
  };

  /* ---- nature */
  E.natureStart = function (t) {
    var c = this.ctx, nt = this.nat, self = this;
    if (nt.src) return;
    var b = this.buf('water', function () {
      var r = RNG(99), sr = self.sr, n = Math.round(5.3 * sr), o = new Out(sr, 5.3);
      for (var ch = 0; ch < 2; ch++) { // pinkish noise, seamless loop (crossfaded ends)
        var d = ch ? o.R : o.L, b0 = 0, b1 = 0, b2 = 0;
        for (var i = 0; i < n; i++) { var w = r() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
        var xf = Math.round(0.25 * sr);
        for (i = 0; i < xf; i++) { var u = i / xf; d[i] = d[i] * u + d[n - xf + i] * (1 - u); }
      }
      o.n = n - Math.round(0.25 * sr); o.L = o.L.subarray(0, o.n); o.R = o.R.subarray(0, o.n);
      return o;
    });
    var s = c.createBufferSource(); s.buffer = b; s.loop = true;
    var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 170; hp.Q.value = 0.6;
    var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 750; lp.Q.value = 0.4;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.7;
    var gw = c.createGain(), gs = c.createGain();
    gw.gain.value = 0; gs.gain.value = 0;
    s.connect(hp); hp.connect(lp); lp.connect(gw); gw.connect(this.natMix);
    s.connect(bp); bp.connect(gs); gs.connect(this.natMix);
    s.start(t, this.rng() * 4);
    nt.src = s; nt.gw = gw; nt.gs = gs; nt.lapAt = t; nt.birdAt = t + 3 + this.rng() * 5; nt.crA = t + 1; nt.crB = t + 1.7;
    gw.gain.setValueAtTime(0, t);
  };
  E.natureStop = function (t) {
    var nt = this.nat;
    if (!nt.src) return;
    try { nt.src.stop(t); } catch (e) { }
    var g1 = nt.gw, g2 = nt.gs; nt.src.onended = function () { try { g1.disconnect(); g2.disconnect(); } catch (e) { } };
    nt.src = null;
  };
  E.lap = function (t) {
    var nt = this.nat, rng = this.rng, w = this.md.water, dur = 2 + rng() * 2.8;
    var peak = w[0] + (w[1] - w[0]) * rng(), trough = w[0] * (0.35 + rng() * 0.3);
    var gw = nt.gw.gain, gs = nt.gs.gain;
    gw.linearRampToValueAtTime(peak, t + dur * 0.4);
    gw.linearRampToValueAtTime(trough, t + dur);
    gs.linearRampToValueAtTime(0, t + dur * 0.3);
    gs.linearRampToValueAtTime(peak * 0.16, t + dur * 0.45);   // little splash at the crest
    gs.linearRampToValueAtTime(0, t + dur * 0.85);
    nt.lapAt = t + dur;
  };
  E.tickNature = function (now, horizon) {
    var nt = this.nat, md = this.md, rng = this.rng, self = this;
    if (!nt.src) return;
    if (nt.lapAt < now) { nt.lapAt = now + 0.05; nt.gw.gain.cancelScheduledValues(now); nt.gs.gain.cancelScheduledValues(now); nt.gw.gain.setTargetAtTime(md.water[0] * 0.5, now, 0.3); }
    while (nt.lapAt < horizon) this.lap(nt.lapAt);
    if (nt.birdAt < now) nt.birdAt = now + 1 + rng() * 3;
    while (nt.birdAt < horizon) {
      if (md.birds) {
        var v = Math.floor(rng() * 5);
        var b = this.buf('bird:' + v, function () { return genBird(self.sr, RNG(500 + v * 7)); });
        var reps = rng() < 0.3 ? 2 : 1;
        for (var k = 0; k < reps; k++) this.voiceNat(b, nt.birdAt + k * (b.duration + 0.4 + rng()), 0.93 + rng() * 0.14, 0.05 + rng() * 0.07, (rng() - 0.5) * 1.6);
      }
      nt.birdAt += 4 + rng() * 9;
    }
    ['crA', 'crB'].forEach(function (key, i) {
      if (nt[key] < now) nt[key] = now + 0.2 + rng();
      while (nt[key] < horizon) {
        if (md.crickets) {
          var b = self.buf('cr:' + i, function () { return genCrickets(self.sr, RNG(800 + i)); });
          self.voiceNat(b, nt[key], i ? 1.04 : 0.97, 0.012 + rng() * 0.008, i ? 0.6 : -0.55);
          nt[key] += b.duration + 0.15 + rng() * 1.6;
        } else nt[key] += 1 + rng() * 2;
      }
    });
  };
  E.voiceNat = function (b, t, rate, gain, pan) {
    var c = this.ctx, s = c.createBufferSource(), g = c.createGain(), last = g;
    s.buffer = b; s.playbackRate.value = rate; g.gain.value = gain;
    s.connect(g);
    if (c.createStereoPanner) { var p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); last = p; }
    last.connect(this.natMix);
    s.onended = function () { try { last.disconnect(); } catch (e) { } };
    s.start(t);
  };

  /* ---- transport */
  E.musicOn = function (when) {
    var t = when != null ? when : this.ctx.currentTime, m = this.mus;
    if (m.stopAt) m.stopAt = 0;
    var p = this.level.gain;
    p.cancelScheduledValues(t); p.setTargetAtTime(this.musicGain, t, 0.85);
    if (m.on) return;
    m.on = true; m.next = t + 0.25; m.chordName = null; m.rest = 1;
    this.natureStart(t);
  };
  E.musicOff = function (when) {
    var t = when != null ? when : this.ctx.currentTime, m = this.mus;
    if (!m.on) return;
    var p = this.level.gain;
    p.cancelScheduledValues(t); p.setTargetAtTime(0, t, 0.7);
    m.stopAt = t + 3.2;
  };
  // schedule everything up to `horizon` (seconds, ctx time)
  E.tick = function (horizon, nowOpt) {
    var m = this.mus, now = nowOpt != null ? nowOpt : this.ctx.currentTime;
    if (!m.on) return;
    if (m.stopAt && now >= m.stopAt) { m.on = false; m.stopAt = 0; this.natureStop(now); return; }
    if (m.next < now) m.next = now + 0.05;
    var lim = m.stopAt ? Math.min(horizon, m.stopAt) : horizon;
    while (m.next < lim) { this.stepMusic(m.next); m.next += this.md.grid; }
    this.tickNature(now, lim);
  };
  // warm the caches a little at a time (called from idle slices)
  E.prewarmList = function () {
    var md = this.md, list = [], self = this;
    md.step.forEach(function (m) { list.push(function () { return self.sfxBuf('step', 0, m); }); });
    ['tap', 'open', 'close', 'toggle', 'card', 'page', 'stamp', 'whoosh', 'soft_error', 'stage', 'week'].forEach(function (n) {
      list.push(function (budget) { return self.sfxBuf(n, 0, 0, budget); });
    });
    return list;
  };
  E.musicWarmList = function () {
    var self = this, list = [], md = this.md, seen = {};
    var notes = md.pool.slice();
    Object.keys(md.chords).forEach(function (k) { md.chords[k].forEach(function (m) { notes.push(m, m - 12); }); });
    notes.forEach(function (m) { var c = clamp(36 + Math.round((m - 36) / 6) * 6, 36, 96); if (!seen[c]) { seen[c] = 1; list.push(function () { return self.buf('pno:' + c, function () { return genPiano(self.sr, c, 0.6, RNG(c * 13)); }); }); } });
    return list;
  };

  /* ================================================================ live API */
  var A = M.audio = M.audio || {};
  var ctx = null, eng = null, timer = null, warmTimer = null;
  var st = { sound: true, music: false, mood: 'day', resumeAt: 0, lastCT: -1, stall: 0, broken: false };

  function AC() { return window.AudioContext || window.webkitAudioContext; }
  function running() { return ctx && ctx.state === 'running'; }
  function tryResume() {
    if (!ctx || document.hidden) return;
    if (ctx.state !== 'running') { st.resumeAt = Date.now(); try { var p = ctx.resume(); if (p && p.catch) p.catch(function () { }); } catch (e) { } }
  }
  function build() {
    var C = AC();
    if (!C) return false;
    try { if (navigator.audioSession && navigator.audioSession.type === 'auto') navigator.audioSession.type = 'ambient'; } catch (e) { }
    try { ctx = new C({ latencyHint: 'interactive' }); } catch (e) { try { ctx = new C(); } catch (e2) { ctx = null; return false; } }
    eng = new Engine(ctx, { deferIR: true });
    eng.setMood(st.mood);
    eng.setSound(st.sound, 0);
    ctx.onstatechange = function () {
      if (!ctx) return;
      if (ctx.state === 'running') { if (st.music) startTimer(); }
      else stopTimer(); // 'suspended' / 'interrupted' (calls, Siri, other apps)
    };
    st.broken = false; st.stall = 0;
    return true;
  }
  function teardown() {
    stopTimer();
    if (ctx) { try { ctx.onstatechange = null; ctx.close(); } catch (e) { } }
    ctx = null; eng = null;
  }
  function startTimer() {
    if (timer || !eng) return;
    var tk = function () {
      if (!running()) return;
      // watchdog: iOS can leave a "running" context whose clock is frozen after backgrounding
      var ct = ctx.currentTime;
      if (ct === st.lastCT && !document.hidden) { if (++st.stall === 6) { try { ctx.suspend().then(tryResume); } catch (e) { } } if (st.stall > 20) st.broken = true; }
      else st.stall = 0;
      st.lastCT = ct;
      eng.tick(ct + 1.4);
      if (!eng.mus.on) stopTimer();
    };
    timer = setInterval(tk, 250); tk();
  }
  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }
  function idleQueue(list) {
    if (warmTimer) clearTimeout(warmTimer);
    var i = 0;
    var go = function () {
      warmTimer = null;
      if (!eng || i >= list.length || document.hidden) return;
      var t0 = Date.now();
      while (i < list.length && Date.now() - t0 < 10) { if (list[i](8)) i++; else break; }
      if (i < list.length) warmTimer = setTimeout(go, 40);
    };
    warmTimer = setTimeout(go, 60);
  }
  function startMusic() {
    if (!eng) return;
    // piano samples (~5–10 ms each) are rendered in idle slices; the scheduler renders on demand if needed
    eng.musicOn();
    if (running()) startTimer();
    idleQueue(eng.musicWarmList().concat(eng.prewarmList()));
  }

  A.unlock = function () {
    if (st.broken) teardown();
    if (!ctx) {
      if (!build()) return;
      st.resumeAt = Date.now();
      if (st.music) startMusic(); else idleQueue(eng.prewarmList());
    }
    tryResume();
    try { // classic iOS unlock: start a silent buffer inside the gesture
      var s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(ctx.destination); s.start(0);
    } catch (e) { }
  };
  A.sfx = function (name) {
    if (!st.sound || !SFX[name]) return;
    if (!ctx) return;
    if (!running()) { tryResume(); if (Date.now() - st.resumeAt > 600) return; } // don't queue stale sounds
    try { eng.sfx(name); } catch (e) { }
  };
  A.setSound = function (on) { st.sound = !!on; if (eng) eng.setSound(st.sound); };
  A.setMusic = function (on) {
    on = !!on;
    if (on === st.music) return;
    st.music = on;
    if (!eng) return;
    if (on) startMusic(); else { eng.musicOff(); }
  };
  A.setMood = function (mood) {
    if (!MOODS[mood]) return;
    st.mood = mood;
    if (eng) { eng.setMood(mood); idleQueue(eng.musicWarmList().concat(eng.prewarmList())); }
  };
  A.duck = function (sec, depth) { if (eng && eng.mus.on) eng.duck(sec == null ? 1.5 : sec, depth || 0.3); };
  A.state = function () { return { ctx: ctx ? ctx.state : 'none', sound: st.sound, music: st.music, mood: st.mood }; };
  // for offline tests
  A._Engine = Engine; A._MOODS = MOODS; A._SFX = Object.keys(SFX);
  A._dsp = { piano: genPiano, bell: genBell, ir: makeIR, rng: RNG, noise: noise, filt: filt };   // общие кирпичики для js/score.js

  // lifecycle: suspend when hidden (saves battery, avoids iOS zombie contexts), resume when back
  function onHide() { stopTimer(); if (ctx && ctx.state === 'running') { try { ctx.suspend(); } catch (e) { } } }
  function onShow() { if (!ctx) return; if (st.broken) return; tryResume(); if (st.music && eng) { eng.musicOn(); if (running()) startTimer(); } }
  document.addEventListener('visibilitychange', function () { if (document.hidden) onHide(); else onShow(); });
  window.addEventListener('pagehide', onHide);
  window.addEventListener('pageshow', onShow);
  // any gesture: (re)unlock if needed — covers 'interrupted' after calls/Siri and the first tap
  var onGesture = function () { if (!ctx || st.broken || ctx.state !== 'running') A.unlock(); };
  ['touchend', 'click', 'keydown'].forEach(function (ev) { document.addEventListener(ev, onGesture, { capture: true, passive: true }); });
})();
