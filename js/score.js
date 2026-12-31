/* Мечта 16: звук «Фильма мечты».
   Score: мотивационный трек, который собирается прямо на телефоне (ни файлов, ни чужих прав) и растёт вместе с сюжетом:
     now (тихое пианино) → turn (пульс, струнные) → future (барабаны, тема) → end (тёплый финал).
   Mix: один звуковой тракт на показ: музыка (rise | calm | own | off), голос за кадром на весь фильм, голоса кадров, приглушение музыки под голос.
   Голос играет тут же, а не нативным плеером: иначе iOS может прервать музыку страницы.
   D.filmMix = {music, own:'….m4a', ownName, voice:'….m4a', vdur, text}. Имена файлов на .m4a, чтобы попадали в копию iCloud (свою музыку тоже так называем, формат определяется по содержимому). */
(function(){
'use strict';
const BPM = 92, B = 60 / BPM, BAR = B * 4;
const hz = m => 440 * Math.pow(2, (m - 69) / 12), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const AC = () => window.AudioContext || window.webkitAudioContext, OAC = () => window.OfflineAudioContext || window.webkitOfflineAudioContext;
const dsp = () => window.M.audio._dsp;

/* ---------- инструменты: рисуем один раз ---------- */
const SR = 44100, STR = [40, 47, 52, 57, 62, 66, 71, 76, 81, 86], SLEN = 4.4;
let bank = null, bankP = null;
function mono(x){ const b = new AudioBuffer({length:x.length, numberOfChannels:1, sampleRate:SR}); b.getChannelData(0).set(x); return b; }
function drum(kind){
  const D = dsp(), r = D.rng(kind.length * 91 + 5), sec = {taiko:1.5, kick:.5, clap:.45, hat:.09, crash:3.4, rise:3.2, boom:2.6}[kind], n = Math.round(sec * SR), x = new Float32Array(n);
  let ph = 0;
  if (kind === 'taiko' || kind === 'kick' || kind === 'boom'){
    const [hi, lo, sw, dec, nz] = {taiko:[128, 62, .05, .34, .5], kick:[150, 47, .035, .15, .3], boom:[80, 36.7, .12, .75, .25]}[kind];
    const h = D.filt(D.noise(n, r), 'lp', kind === 'taiko' ? 900 : 1500, .7, SR);
    for (let i = 0; i < n; i++){ const t = i / SR; ph += 6.28318 * (lo + (hi - lo) * Math.exp(-t / sw)) / SR; x[i] = Math.tanh(1.5 * (Math.sin(ph) * Math.exp(-t / dec) + h[i] * nz * Math.exp(-t / .018))) * Math.min(1, t / .001) * Math.min(1, (sec - t) / .1); }
  } else {
    const h = D.filt(D.noise(n, r), 'hp', {clap:900, hat:7500, crash:3200, rise:500}[kind], .7, SR);
    if (kind === 'clap') D.filt(h, 'lp', 5200, .7, SR);
    if (kind === 'rise') D.filt(h, 'lp', t => 500 + 6500 * Math.pow(t / sec, 2.2), .8, SR);
    if (kind === 'crash') D.filt(h, 'lp', t => 11000 - 2200 * t, .6, SR);
    for (let i = 0; i < n; i++){ const t = i / SR; x[i] = h[i] * (kind === 'clap' ? (Math.exp(-t / .1) + (t < .03 ? .8 * Math.exp(-(t % .011) / .003) : 0)) : kind === 'hat' ? Math.exp(-t / .022) : kind === 'crash' ? Math.exp(-t / .75) * Math.min(1, t / .002) : Math.pow(t / sec, 2.6)) * Math.min(1, (sec - t) / .02); }
  }
  let p = 0; for (let i = 0; i < n; i++) p = Math.max(p, Math.abs(x[i])); for (let i = 0; i < n; i++) x[i] *= .8 / (p || 1);
  return mono(x);
}
/* группа струнных: шесть чуть расстроенных голосов со своим вибрато */
async function strings(){
  const gap = SLEN + .1, c = new (OAC())(1, Math.ceil(gap * STR.length * SR), SR), r = dsp().rng(77);
  STR.forEach((m, k) => {
    const t = k * gap, f = c.createBiquadFilter(), body = c.createBiquadFilter(), hp = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.frequency.value = clamp(hz(m) * 8, 1500, 7000); f.Q.value = .4; body.type = 'peaking'; body.frequency.value = 480; body.gain.value = 3; body.Q.value = .8; hp.type = 'highpass'; hp.frequency.value = hz(m) * .7;
    g.gain.value = .13; f.connect(body); body.connect(hp); hp.connect(g); g.connect(c.destination);
    for (let v = 0; v < 6; v++){
      const o = c.createOscillator(), l = c.createOscillator(), lg = c.createGain(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = (v - 2.5) * 4.6 + (r() - .5) * 4;
      l.frequency.value = 4.6 + r() * 1.6; lg.gain.value = 5 + r() * 5; l.connect(lg); lg.connect(o.detune); o.connect(f); o.start(t + r() * .012); l.start(t); o.stop(t + SLEN); l.stop(t + SLEN);
    }
  });
  const b = await new Promise((ok, no) => { c.oncomplete = e => ok(e.renderedBuffer); const p = c.startRendering(); if (p && p.then) p.then(ok, no); });
  const all = b.getChannelData(0), n = Math.round(SLEN * SR);
  return STR.map((m, k) => { const at = Math.round(k * gap * SR); return {m, b: mono(all.subarray(at, at + n))}; });
}
function prepare(){
  return bankP || (bankP = (async () => {
    const D = dsp(), P = [];
    for (let m = 35; m <= 95; m += 5){ P.push({m, b: mono(D.piano(SR, m, 1, D.rng(m)))}); if (m % 2) await new Promise(r => setTimeout(r, 0)); }
    const k = {piano: P, bell: [74, 81, 88].map(m => ({m, b: mono(D.bell(SR, m, D.rng(m), 3))})), str: await strings()};
    ['taiko', 'kick', 'clap', 'hat', 'crash', 'rise', 'boom'].forEach(n => k[n] = drum(n));
    return bank = k;
  })().catch(e => { bankP = null; throw e; }));
}

/* ---------- партитура ---------- */
/* аккорд: [бас, голоса струнных, ступени для пианино] */
const CH = {
  Bm:[35, [54, 59, 62, 66], [47, 54, 59, 61, 62, 61, 59, 54]], G:[31, [55, 59, 62, 66], [43, 50, 55, 59, 62, 59, 57, 50]], D:[38, [54, 57, 62, 66], [50, 57, 62, 64, 66, 64, 62, 57]],
  'D/F#':[30, [54, 57, 62, 69], [42, 50, 57, 62, 66, 62, 57, 50]], A:[33, [52, 57, 61, 64], [45, 52, 57, 61, 64, 61, 57, 52]], Asus:[33, [52, 57, 62, 64], [45, 52, 57, 62, 64, 62, 57, 52]], 'G/D':[38, [55, 59, 62, 67], [50, 55, 59, 62, 67, 62, 59, 55]]
};
const SEC = {
  now:['Bm', 'G', 'D/F#', 'Asus'], turn:['Bm', 'G', 'D', 'A'],
  soft:['G', 'D/F#', 'Bm', 'Asus'], future:['D', 'A', 'Bm', 'G', 'D', 'A', 'Bm', 'G', 'G', 'A', 'Bm', 'D/F#', 'G', 'A', 'Bm', 'A'], end:['D', 'G/D']
};
SEC.finale = SEC.future.slice(8);
/* тема: такт = [нота, доли]… */
const TUNE = [
  [[78, 2], [81, 1], [78, 1]], [[76, 3], [73, 1]], [[74, 2], [78, 1], [74, 1]], [[71, 3], [74, 1]],
  [[78, 2], [81, 1], [83, 1]], [[81, 2.5], [76, 1.5]], [[78, 2], [74, 1], [78, 1]], [[79, 2], [78, 1], [76, 1]],
  [[83, 2], [81, 1], [79, 1]], [[81, 2], [76, 2]], [[78, 2], [83, 2]], [[81, 3], [78, 1]],
  [[79, 1.5], [81, .5], [83, 2]], [[85, 2], [83, 1], [81, 1]], [[83, 4]], [[81, 4]]
];
function Score(ctx, out, o){
  o = o || {};
  const dry = ctx.createGain(), wet = ctx.createGain(), rev = ctx.createConvolver(); rev.buffer = dsp().ir(ctx, 2.8, dsp().rng(11)); wet.gain.value = .5; 
  /* динамик телефона не играет низ: убираем гул и добавляем воздуха */
  const cut = ctx.createBiquadFilter(), low = ctx.createBiquadFilter(), air = ctx.createBiquadFilter(), lift = ctx.createGain(); cut.type = 'highpass'; cut.frequency.value = 38; low.type = 'lowshelf'; low.frequency.value = 170; low.gain.value = -6; air.type = 'highshelf'; air.frequency.value = 1600; air.gain.value = 7; lift.gain.value = 1.15;
  cut.connect(low); low.connect(air); air.connect(lift); lift.connect(out); dry.connect(cut); wet.connect(rev); rev.connect(cut);
  let sec = null, tm = 0;
  function note(set, m, t, len, g, pan, send, atk, rel){
    let s0 = set[0]; for (const s of set) if (Math.abs(s.m - m) < Math.abs(s0.m - m)) s0 = s;
    shot(s0.b, t, g, pan, send, Math.pow(2, (m - s0.m) / 12), len, atk, rel);
  }
  function shot(b, t, g, pan, send, rate, len, atk, rel){
    const s = ctx.createBufferSource(), v = ctx.createGain(), k = sec; s.buffer = b; s.playbackRate.value = rate || 1;
    if (atk){ v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + atk); } else v.gain.setValueAtTime(g, t);
    if (len){ v.gain.setTargetAtTime(0, t + Math.max(len, atk || 0), rel || .12); }
    let e = v; if (pan && ctx.createStereoPanner){ const p = ctx.createStereoPanner(); p.pan.value = pan; v.connect(p); e = p; }
    s.connect(v); e.connect(k.dry); if (send !== 0){ const w = ctx.createGain(); w.gain.value = send || .3; e.connect(w); w.connect(k.wet); }
    s.start(t); if (len) s.stop(t + Math.max(len, atk || 0) + (rel || .12) * 6);
  }
  function bass(m, t, len, g){
    const a = ctx.createOscillator(), f = ctx.createBiquadFilter(), v = ctx.createGain(); a.type = 'sawtooth'; a.frequency.value = hz(m < 33 ? m + 12 : m); f.type = 'lowpass'; f.frequency.value = 260; f.Q.value = .5;
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .03); v.gain.setTargetAtTime(0, t + len - .05, .06); a.connect(f); f.connect(v); v.connect(sec.dry); a.start(t); a.stop(t + len + .4);
  }
  function bar(name, i, t){
    const K = bank, list = SEC[name], c = CH[list[i % list.length]], V = c[1], P = c[2], hum = () => (Math.random() - .5) * .012;
    if (name === 'now' || name === 'soft'){
      P.forEach((m, k) => { if (k !== 7) note(K.piano, m, t + k * B / 2 + .012 + hum(), 3, (k ? .2 : .32) * (.9 + Math.random() * .2), (k - 3) * .08, .45); });
      if (i % 2 === 1) note(K.piano, V[3] + 12, t + 2.5 * B, 3, .15, .2, .6);
      V.forEach((m, k) => note(K.str, m, t, BAR, Math.min(.05, .018 + i * .008), (k - 1.5) * .3, .5, 1.1, .7));
    }
    if (name === 'turn'){
      const up = Math.min(1, .5 + i * .14);
      for (let k = 0; k < 8; k++){ const m = [V[0], V[2], V[1], V[2]][k % 4]; note(K.str, m, t + k * B / 2 + hum() * .5 + .006, .13, (k % 4 ? .17 : .27) * up, k % 2 ? .3 : -.3, .25, .012, .06); if (i > 1) note(K.str, m + 12, t + k * B / 2 + .006, .1, .1 * up, k % 2 ? -.4 : .4, .3, .012, .05); }
      V.forEach((m, k) => note(K.str, m, t, BAR, .055 * up, (k - 1.5) * .35, .5, .5, .5));
      note(K.piano, c[0] + 12, t, 3, .34, -.1, .3); note(K.piano, V[3], t, 3, .2, .15, .4); note(K.piano, V[2], t + 2 * B, 3, .16, .1, .4);
      bass(c[0], t, BAR * .96, .15 * up);
      shot(K.taiko, t, .42 * up, 0, .35); if (i > 0) shot(K.taiko, t + 2.5 * B, .26 * up, .15, .35, 1.12);
      if (i % 4 === 3) [3, 3.5].forEach((q, k) => shot(K.taiko, t + q * B, .3 + k * .08, -.2 + k * .4, .4, 1.1));
      if (i > 1) for (let k = 0; k < 8; k++) shot(K.hat, t + k * B / 2, k % 2 ? .07 : .035, .25, .1);
    }
    const top = name === 'finale';
    if (name === 'future' || top){
      const big = top ? 1.08 : i >= 8 ? 1 : .88;
      V.forEach((m, k) => { note(K.str, m, t, BAR, .085 * big, (k - 1.5) * .4, .45, .16, .3); if (k > 1) note(K.str, m + 12, t, BAR, .045 * big, (k - 2.5) * .7, .5, .22, .3); });
      for (let k = 0; k < 8; k++) note(K.str, [V[0], V[2], V[3], V[2]][k % 4] + (i % 8 > 3 ? 12 : 0), t + k * B / 2 + .005, .12, k % 4 ? .11 : .17, k % 2 ? .45 : -.45, .25, .01, .05);
      for (let k = 0; k < 8; k++) bass(c[0], t + k * B / 2, B / 2 * .92, k % 2 ? .12 : .17);
      note(K.piano, c[0] + 12, t, 3, .36, -.1, .3); [0, 1.5, 3].forEach(q => V.slice(1).forEach((m, k) => note(K.piano, m, t + q * B + hum(), 1.4, q ? .13 : .19, (k - 1) * .25, .3)));
      [0, 1, 2, 3].forEach(q => shot(K.kick, t + q * B, .4 * big, 0, .05)); [1, 3].forEach(q => shot(K.clap, t + q * B, .2 * big, .05, .4));
      [[0, .4], [1.5, .22], [2.5, .28]].forEach(q => shot(K.taiko, t + q[0] * B, q[1] * big, 0, .35));
      if (i % 4 === 3) [3, 3.25, 3.5, 3.75].forEach((q, k) => shot(K.taiko, t + q * B, .2 + k * .06, -.3 + k * .2, .4, 1.15));
      for (let k = 0; k < 8; k++) shot(K.hat, t + k * B / 2, k % 2 ? .11 : .05, .3, .1);
      if (i && i % 8 === 0) shot(K.crash, t, .2, -.2, .3);
      if (!o.voiced || top){ let q = 0; TUNE[(top ? i + 8 : i) % 16].forEach(([m, l]) => { const a = t + q * B, L = l * B; q += l; note(K.str, m, a, L * .96, .1 * big, .1, .5, .07, .14); note(K.str, m - 12, a, L * .96, .075, -.15, .4, .07, .14); note(K.piano, m, a, 2.5, .24, .1, .4); note(K.bell, m + 12, a, 2.5, .045, .3, .6); }); }
    }
    if (name === 'end'){
      V.forEach((m, k) => { note(K.str, m, t, BAR, .065, (k - 1.5) * .35, .55, .5, .8); });
      P.forEach((m, k) => note(K.piano, m, t + k * B / 2 + hum() + .012, 3, k ? .17 : .3, (k - 3) * .08, .5)); note(K.bell, V[3] + 12, t, 3, .06, .3, .7); bass(c[0], t, BAR * .97, .1);
    }
  }
  function open(name, t){
    const old = sec; if (old) drop(old, t, name === 'end' ? .5 : .12);
    sec = {name, i:0, t0:t, next:t, dry:ctx.createGain(), wet:ctx.createGain()}; sec.dry.connect(dry); sec.wet.connect(wet);
    if (name === 'future' || name === 'finale'){ shot(bank.crash, t, .32, .1, .4); shot(bank.boom, t, .6, 0, .3); }
    else if (name === 'turn') shot(bank.boom, t, .42, 0, .4);
    else if (name === 'end'){ shot(bank.boom, t, .4, 0, .4); shot(bank.crash, t, .12, 0, .5); }
  }
  function drop(k, t, tc){ [k.dry, k.wet].forEach(g => { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(1, t); g.gain.setTargetAtTime(0, t, tc); }); if (!o.offline) setTimeout(() => { k.dry.disconnect(); k.wet.disconnect(); }, (t - ctx.currentTime + tc * 8) * 1000 + 200); }
  /* дописать такты до момента until */
  const fill = until => { while (sec && sec.next < until){ bar(sec.name, sec.i, sec.next); sec.i++; sec.next += BAR; } };
  const me = {
    go(name, at){ if (sec && sec.name === name) return; open(name, at || ctx.currentTime + .05); if (!o.offline){ fill(ctx.currentTime + 1.4); if (!tm) tm = setInterval(() => fill(ctx.currentTime + 1.4), 200); } },
    /* нарастание к смене акта через s секунд; если листнули раньше, уйдёт вместе со своим разделом */
    rise(s, at){ if (!sec || s < 1.2) return; const t = at || ctx.currentTime, len = Math.min(3.2, s), k = 3.2 / len; shot(bank.rise, t + s - len, .2, 0, .35, k); },
    fill, left(d){ if (!sec) return d; const h = BAR / 2, e = ctx.currentTime - sec.t0; return Math.max(1, Math.round((e + d) / h)) * h - e; }, end(){ clearInterval(tm); tm = 0; }, sec: () => sec && sec.name, phase: () => sec ? ((ctx.currentTime - sec.t0) / (BAR / 2)) % 1 : 0
  };
  return me;
}

/* ---------- голос: громкость, паузы, фразы ---------- */
function analyse(b){
  const x = b.getChannelData(0), sr = b.sampleRate, w = Math.round(sr * .02), n = Math.floor(x.length / w), e = new Float32Array(n);
  for (let i = 0; i < n; i++){ let s = 0; for (let j = i * w; j < (i + 1) * w; j += 2) s += x[j] * x[j]; e[i] = Math.sqrt(s / (w / 2)); }
  const so = Array.from(e).sort((a, c) => a - c), hi = so[Math.floor(n * .95)] || 0, lo = so[Math.floor(n * .08)] || 0, th = Math.max(hi * .09, Math.min(lo * 2.2, hi * .3), 1e-4);
  const pauses = []; let from = -1, first = -1, last = 0, sum = 0, cnt = 0;
  for (let i = 0; i < n; i++){ if (e[i] > th){ if (first < 0) first = i; else if (from >= 0 && (i - from) * .02 >= .26) pauses.push({s: from * .02, e: i * .02}); from = -1; last = i; sum += e[i] * e[i]; cnt++; } else if (from < 0) from = i; }
  return {start: Math.max(0, first) * .02, end: cnt ? (last + 1) * .02 : b.duration, pauses, rms: cnt ? Math.sqrt(sum / cnt) : 0, dur: b.duration};
}
function phrases(text){
  const out = [];
  String(text || '').split(/\n+|(?<=[.!?…]»?)\s+|(?<=:)\s+(?=«)/).map(s => s.trim()).filter(s => /[a-zа-яё0-9]/i.test(s)).forEach(s => {
    while (s.length > 76){ const h = s.slice(30, 76); let k = Math.max(h.lastIndexOf(', '), h.lastIndexOf(': '), h.lastIndexOf('; ')); k = k >= 0 ? 31 + k : 30 + h.lastIndexOf(' '); if (k < 30) k = 76; out.push(s.slice(0, k).trim()); s = s.slice(k).trim(); }
    if (s) out.push(s);
  });
  return out;
}
/* когда звучит каждая фраза: по длине текста, с поправкой на настоящие паузы в записи.
   Если темп не похож на чтение этого текста, возвращаем [] (фильм идёт без подписей). */
function align(text, v){
  const L = phrases(text), talk = v.end - v.start, chars = L.reduce((a, s) => a + s.length, 0);
  if (!L.length || talk < 2 || chars / talk < 5.5 || chars / talk > 26) return [];
  const w = L.map(s => s.length + 6), out = []; let t = v.start, rest = w.reduce((a, x) => a + x, 0);
  L.forEach((s, i) => {
    out.push({t, text: s}); if (i === L.length - 1) return;
    const len = (v.end - t) * w[i] / rest, x = t + len, win = Math.max(.7, len * .5); rest -= w[i];
    let best = null, bc = 1e9; v.pauses.forEach(p => { const m = (p.s + p.e) / 2, d = Math.abs(m - x); if (m > t + .5 && d < win){ const c = d - 1.6 * (p.e - p.s); if (c < bc){ bc = c; best = p; } } });
    t = best ? best.e : x;
  });
  return out;
}

/* караоке: человек сам отметил касанием, где началась каждая фраза. Касание чуть раньше или позже слова, поэтому притягиваем его к началу звука */
function marked(text, v, marks){
  const L = phrases(text); if (!Array.isArray(marks) || marks.length < (L.length - 1) * .6 || L.length < 2) return [];
  const out = [{t: v.start, text: L[0]}];
  for (let i = 0; i < marks.length && i + 1 < L.length; i++){
    const m = +marks[i], prev = out[out.length - 1].t; let best = null, bc = 9; if (!(m > prev + .15) || m > v.end) continue;
    v.pauses.forEach(p => { if (p.e < prev + .3) return; const inside = m >= p.s - .25 && m <= p.e + .1, d = inside ? 0 : Math.min(Math.abs(p.s - m), Math.abs(p.e - m)); if (d < .9 && d < bc){ bc = d; best = p; } });
    out.push({t: best ? best.e : m, text: L[i + 1]});
  }
  return out;
}
/* докуда звучит фраза: слова загораются ровно за это время */
const ends = v => { v.subs.forEach((q, i) => { const n = v.subs[i + 1], e = n ? n.t : v.end, p = n && v.pauses.find(p => Math.abs(p.e - n.t) < .06); q.e = Math.max(q.t + .3, p ? p.s : e); }); return v; };

/* ---------- тракт показа ---------- */
const bytes = u => { const s = atob(u.slice(u.indexOf(',') + 1)), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; };
const decode = (ctx, ab) => new Promise((ok, no) => { const p = ctx.decodeAudioData(ab, ok, e => no(e || Error('decode'))); if (p && p.catch) p.catch(no); });
/* свой трек часто начинается почти неслышно («тихое начало»): под голосом такое пропадает.
   Подтягиваем тихие места, оставляя рост, и пропускаем пустоту в начале. Возвращает, с какой секунды играть. */
function level(b, T){
  const sr = b.sampleRate, N = b.numberOfChannels, X = []; for (let c = 0; c < N; c++) X.push(b.getChannelData(c));
  const n = Math.max(1, Math.ceil(b.duration)), e = new Float32Array(n), pk = new Float32Array(n);
  for (let i = 0; i < n; i++){ let q = 0, k = 0; const to = Math.min(b.length, (i + 1) * sr); for (const x of X) for (let j = i * sr; j < to; j += 4){ const v = x[j]; q += v * v; k++; if (v > pk[i]) pk[i] = v; else if (-v > pk[i]) pk[i] = -v; } e[i] = k ? q / k : 0; }
  const all = Math.sqrt(e.reduce((a, v) => a + v, 0) / n) || .1, loc = Array.from(e, (_, i) => { let q = 0, k = 0; for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++){ q += e[j]; k++; } return Math.sqrt(q / k); });
  const g = loc.map((v, i) => Math.min(45, T / (Math.pow(all, .15) * Math.pow(Math.max(v, all * .008), .85)), 1.1 / (pk[i] || .01)));
  /* где трек «взрывается»: дальше громко, а перед этим было тише */
  const sum = (from, to) => { let q = 0, k = 0; for (let j = Math.max(0, from); j < Math.min(n, to); j++){ q += e[j]; k++; } return k ? q / k : 0; };
  let hit = 0, hs = -1; for (let i = 0; i <= Math.max(0, n - 14); i++){ const c = sum(i, i + 12) - .55 * sum(i - 6, i); if (c > hs){ hs = c; hit = i; } }
  if (hit){ const w = Math.round(sr * .05), x = X[0], en = t => { let q = 0; const a = Math.max(0, Math.round(t * sr)), z = Math.min(b.length, a + w * 6); for (let j = a; j < z; j += 4) q += x[j] * x[j]; return q; }; let at = hit, m = 0; for (let t = Math.max(.4, hit - 1.2); t < hit + 1.2; t += .05){ const k = en(t) / (en(t - .3) + 1e-3); if (k > m){ m = k; at = t; } } hit = at; }
  for (const x of X) for (let i = 0; i < b.length; i++){ const t = i / sr - .5, k = Math.floor(t), f = t - k, a = g[k < 0 ? 0 : k], z = g[Math.min(n - 1, k + 1)]; x[i] *= a + (z - a) * f; }
  let s = 0; while (s < n - 10 && Math.sqrt(e[s]) < all * .008) s++; return {from: Math.max(0, s - .3), hit};
}
/* ритм трека в его самом мощном куске: длина доли и где стоит ближайшая. Если ритм не слышен уверенно, null */
function pulse(b, hit){
  const sr = b.sampleRate, x = b.getChannelData(0), hop = Math.round(sr / 100), a = Math.max(0, Math.round(hit * sr)), n = Math.min(1600, Math.floor((b.length - a) / hop)); if (n < 600) return null;
  const f = new Float32Array(n); let was = 0; for (let i = 0; i < n; i++){ let q = 1e-7; for (let j = a + i * hop, z = j + hop; j < z; j += 2) q += x[j] * x[j]; const l = Math.log(q); f[i] = i ? Math.max(0, l - was) : 0; was = l; }
  const mean = f.reduce((s, v) => s + v, 0) / n; for (let i = 0; i < n; i++) f[i] = Math.max(0, f[i] - mean);
  const at = (lag, ph) => { let s = 0, c = 0; for (let t = ph; t < n - 1; t += lag){ const k = Math.round(t); s += Math.max(f[k] || 0, f[k - 1] || 0, f[k + 1] || 0); c++; } return s / c; };
  let best = 0, bs = 0, ph = 0, sum = 0, cnt = 0;
  for (let lag = 34; lag <= 100; lag += .25){ let m = 0, mp = 0; for (let p = 0; p < lag; p += 1){ const v = at(lag, p); if (v > m){ m = v; mp = p; } } sum += m; cnt++; const w = m * (1 - Math.abs(Math.log2(lag / 55)) * .12); if (w > bs){ bs = w; best = lag; ph = mp; } }
  if (!best || bs < sum / cnt * 1.35) return null; return {p: best / 100, t: hit + ph / 100};
}
/* главный момент рассказа: чужие слова в кавычках или самая личная фраза. Перед ней тишина, после неё музыка в полную силу.
   Паузы вставляем прямо в запись, там, где человек и сам остановился, поэтому слова не режутся. */
const DEAR = /(^|[^а-яё])(мам|пап[аеуы]|отец|отц|родител|сын|доч|жен[аеуы]|муж|обня|обним|сл[её]з|горжусь|гордится|спасибо|люблю|любим)/i;
function moment(subs, end){
  const n = subs.length, out = []; if (n < 4) return out; const at = i => subs[i].t / end;
  for (let i = n - 1; i > 0; i--) if (/^[^«]{0,14}«[^»]*\s/.test(subs[i].text) && at(i) > .2){ let z = i; while (z < n - 1 && !/»/.test(subs[z].text) && z < i + 3) z++; out.push({i, z, k: 9 + at(i)}); }
  for (let i = 1; i < n - 1; i++) if (at(i) > .3 && DEAR.test(subs[i].text)) out.push({i, z: i, k: 1 + at(i) - Math.abs(subs[i].text.length - 40) / 120});
  return out.sort((a, b) => b.k - a.k);
}
/* рассказ «от плохого к хорошему»: номер фразы, где всё меняется, или -1. Без тяжёлого начала перелома нет */
const PAIN = /(привычк|презира|боял|страшн|стыд|ненавид|противн|пуст|устал|откладыва|потерял|хуже|тяжел|тяжёл|курил|пил |пила |залипа|сдавал|обманыва|жалел|не узнава|не мог|слаб|ленил|лень|бессмысл)/i;
const TURN = /(хватит|больше не |с того дня|с этого дня|в тот день|в ту ночь|в новогоднюю|31 декабря|1 января|первого января|тридцать первое|решил|начал[аи]? (?:менять|новую|заново|с )|начинаю|вс[её] изменилось|изменил|переломн|и тогда|а потом|в новом году|с нового года|дал[аи]? себе слово|пообещал)/i;
function turnAt(list){
  let pain = -1; const lim = list.length * .72;
  for (let i = 0; i < list.length && i < lim; i++){ const t = String(list[i] || ''); if (pain >= 0 && i > pain && TURN.test(t)) return i; if (pain < 0 && i < list.length * .45 && PAIN.test(t)) pain = i; }
  return -1;
}
function breathe(v){
  const subs = v.subs, n = subs.length, ins = [];
  const gap = i => i > 0 && i < n && v.pauses.find(p => Math.abs(p.e - subs[i].t) < .06);
  const add = (i, len, tag) => { const p = gap(i); if (p) ins.push({at: (p.s + p.e) / 2, len, tag, s: p.s, e: p.e}); return !!p; };
  /* только там, где в записи перед фразой есть настоящая пауза */
  const k = moment(subs, v.end).find(q => gap(q.i)), pre = k && add(k.i, 1.3, 'pre'); if (pre && k.z + 1 < n) add(k.z + 1, 2.6, 'post');
  if (n > 3 && !(k && k.z >= n - 2)) add(n - 1, .9, 'last');
  if (!ins.length){ const T = turnAt(subs.map(q => q.text)); return T > 0 ? Object.assign({}, v, {turn: subs[T].t}) : v; } ins.sort((a, b) => a.at - b.at);
  const b = v.b, sr = b.sampleRate, x = b.getChannelData(0), extra = ins.reduce((a, q) => a + q.len, 0), out = new AudioBuffer({length: b.length + Math.ceil(extra * sr) + 8, numberOfChannels: 1, sampleRate: sr}), y = out.getChannelData(0), F = Math.round(sr * .04);
  let from = 0, to = 0; ins.forEach(q => { const z = Math.min(b.length, Math.round(q.at * sr)); y.set(x.subarray(from, z), to); const e = to + z - from; for (let i = 0; i < F && e - 1 - i >= 0; i++) y[e - 1 - i] *= i / F; to = e + Math.round(q.len * sr); q.y = to; from = z; });
  y.set(x.subarray(from), to); ins.forEach(q => { for (let i = 0; i < F && q.y + i < y.length; i++) y[q.y + i] *= i / F; });
  const sh = t => t + ins.reduce((a, q) => a + (q.at < t ? q.len : 0), 0), tag = t => ins.find(q => q.tag === t), P = tag('pre'), Q = tag('post'), L = tag('last'), r = Object.assign({}, v, {b: out, dur: out.duration, end: sh(v.end), subs: subs.map(q => ({t: sh(q.t), e: sh(q.e || q.t), text: q.text})), pauses: v.pauses.filter(p => !ins.some(q => q.s === p.s)).map(p => ({s: sh(p.s), e: sh(p.e)}))});
  if (P) r.key = {a: sh(P.s), b: sh(P.e), h: Q ? sh(Q.s) + .12 : sh(v.end), c: Q ? sh(Q.e) : sh(v.end), i: k.i, z: k.z};
  const T = turnAt(v.subs.map(q => q.text)); if (T > 0) r.turn = sh(v.subs[T].t);
  if (L) r.last = {a: sh(L.s), b: sh(L.e)}; return r;
}
/* громкость музыки: выбор человека; под голосом музыка тише, но слышна */
const volume = v => v <= 0 ? 0 : .78 * Math.pow(10, (v < 50 ? (v - 50) * .024 : (v - 50) * .008)), LOW = .6, HIT = 1.35, TOP = 1.75;
/* звук слышен и в беззвучном режиме, пока идёт фильм */
const session = t => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch(e){} };
const KINDS = ['rise', 'calm', 'own', 'off'];
const cfg = D => { const m = D.filmMix && typeof D.filmMix === 'object' && !Array.isArray(D.filmMix) ? D.filmMix : (D.filmMix = {}); if (!KINDS.includes(m.music) || m.music === 'own' && !m.own) m.music = 'rise'; if (!Array.isArray(m.marks)) m.marks = []; if (typeof m.vol !== 'number' || !(m.vol >= 0 && m.vol <= 100)) m.vol = {low: 35, high: 65}[m.vol] || 50; return m; };

let live = null;
function Mix(D, H){
  if (live) live.kill();
  const m = cfg(D), C = AC(); if (!C) return null;
  session('playback');
  const ctx = new C(), master = ctx.createGain(), lim = ctx.createDynamicsCompressor(), mus = ctx.createGain(), duck = ctx.createGain(), vin = ctx.createGain(), hp = ctx.createBiquadFilter(), vc = ctx.createDynamicsCompressor();
  lim.threshold.value = -11; lim.ratio.value = 12; lim.attack.value = .002; lim.release.value = .2;
  /* резкие удары мягко упираются в потолок, без хруста */
  const clip = ctx.createWaveShaper(), cv = new Float32Array(2049); for (let i = 0; i < 2049; i++){ const x = i / 1024 - 1, a = Math.abs(x); cv[i] = Math.sign(x) * (a < .7 ? a : .7 + .27 * Math.tanh((a - .7) / .27)); } clip.curve = cv;
  hp.type = 'highpass'; hp.frequency.value = 85; vc.threshold.value = -22; vc.ratio.value = 3; vc.attack.value = .006; vc.release.value = .16;
  mus.connect(duck); duck.connect(lim); vin.connect(hp); hp.connect(vc); vc.connect(lim); lim.connect(clip); clip.connect(master); master.connect(ctx.destination); mus.gain.value = volume(m.vol);
  let score = null, own = null, voice = null, src = null, vt0 = 0, dead = false, started = false, cur = 'now'; const clips = {}, data = {};
  const load = async n => data[n] || (data[n] = (async () => { const r = await H.audioFile(n); return r ? decode(ctx, bytes(r)) : null; })().catch(() => null));
  const wake = () => { if (!dead && ctx.state !== 'running') ctx.resume().catch(() => {}); };
  const vis = () => { if (dead) return; if (document.hidden) ctx.suspend().catch(() => {}); else wake(); };
  document.addEventListener('visibilitychange', vis); document.addEventListener('click', wake, true); wake();
  const calm = () => m.music === 'calm' && H.audio;
  const hush = (t, k, tc) => duck.gain.setTargetAtTime(k, t, tc || .12);
  function speak(b, info, off, low){
    hushOff(); const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime + .03; s.buffer = b; g.gain.value = clamp(.16 / (info.rms || .1), .5, 9); s.connect(g); g.connect(vin); s.start(t, off || 0); src = s; vt0 = t - (off || 0);
    duck.gain.cancelScheduledValues(t); const dark = info.turn && (off || 0) < info.turn; hush(t, dark ? low * .7 : low);
    if (dark){ hush(vt0 + info.turn - .5, .25, .15); hush(vt0 + info.turn + .1, low * 1.1, .5); }
    info.pauses.forEach(p => { if (p.e - p.s > 1.1 && vt0 + p.s > t && !(info.turn && p.e < info.turn + .3)){ hush(vt0 + p.s + .15, .88, .35); hush(vt0 + p.e - .25, low, .1); } });
    const on = (at, k, tc) => { if (vt0 + at > t) hush(vt0 + at, k, tc); };
    if (info.key){ const K = info.key; on(K.a, .07, .3); on(K.h, HIT, .05); if (K.c < info.end) on(K.c - .45, low, .16); }
    if (info.last) on(info.last.a, .3, .35);
    /* перед финалом всё замирает на вдохе */
    hush(vt0 + info.end + .1, info.fin ? .06 : 1, info.fin ? .22 : .5); if (calm()) try { H.audio.duck(info.end - (off || 0), LOW); } catch(e){}
    return new Promise(r => { s.onended = () => r(src === s); });
  }
  function hushOff(){ if (src){ const s = src; src = null; try { s.stop(); } catch(e){} } }
  let ownP = null, lead = 0, begun = 0, band = null;
  /* удар финала: если трек сейчас не на своём пике, переходим на него */
  function climax(){
    const t = ctx.currentTime; if (!band || !own || Math.abs(t - band.zero - own.hit) < 1.3) return;
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = own.b; s.loop = true; s.loopStart = own.from; s.loopEnd = own.b.duration; s.connect(g); g.connect(mus); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + .06); s.start(t, own.hit);
    const o = band; o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, .12); try { o.s.stop(t + 1); } catch(e){} band = {s, g, zero: t - own.hit};
  }
  const track = () => ownP || (ownP = (async () => {
    let b = await load(m.own); if (!b && !dead){ delete data[m.own]; await new Promise(r => setTimeout(r, 400)); b = await load(m.own); }
    if (b) own = Object.assign({b}, level(b, .15)); try { own.beat = pulse(b, own.hit); } catch(e){} return own;
  })());
  const built = () => prepare().then(() => { if (dead) return; score = Score(ctx, mus, {voiced: !!voice}); score.go(cur); }).catch(() => {});
  const me = {
    /* всё, что должно быть готово до первого кадра */
    async ready(names){
      const jobs = [];
      if (m.music === 'rise') jobs.push(Promise.race([prepare().catch(() => null), new Promise(r => setTimeout(r, 3500))]));
      /* свой трек ждём недолго: не успел, вступит позже, а не пропадёт */
      if (m.music === 'own') jobs.push(Promise.race([track(), new Promise(r => setTimeout(r, 5000))]));
      if (m.voice) jobs.push(load(m.voice).then(b => { if (b && b.duration > 1.5){ const a = analyse(b); if (a.rms > .0008) { const own = marked(m.text, a, m.marks); voice = ends(Object.assign(a, {b, subs: own.length ? own : align(m.text, a)})); try { voice = breathe(voice); } catch(e){} } } }));
      (names || []).forEach(n => jobs.push(load(n).then(b => { if (b) clips[n] = {b, a: analyse(b)}; })));
      await Promise.all(jobs); return !dead;
    },
    voice: () => voice, level: v => mus.gain.setTargetAtTime(volume(v), ctx.currentTime, .04),
    start(sec){
      if (dead || started) return; started = true; lead = sec || 0; begun = ctx.currentTime; wake();
      if (m.music === 'own') track().then(o => {
        if (dead) return; if (!o){ H.toast && H.toast('Твой трек не открылся, играет встроенный. Добавь файл ещё раз'); return built(); }
        const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime; s.buffer = o.b; s.loop = true; s.loopStart = o.from; s.loopEnd = o.b.duration; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + .8); s.connect(g); g.connect(mus); 
        /* начинаем с такого места, чтобы самый мощный кусок пришёлся на финал */
        const left = lead ? Math.max(0, lead - (t - begun)) : 0, at = left && o.hit - left > o.from ? o.hit - left : o.from; s.start(t, at); band = {s, g, zero: t - at};
        if (cur === 'finale') climax();
      });
      else if (m.music === 'calm'){ try { H.audio.setMusic(true); } catch(e){} }
      /* инструменты не успели к началу: музыка вступит, как только будут готовы */
      else if (m.music !== 'off') built();
    },
    act(a){
      const was = cur, t = ctx.currentTime; cur = a === 'today' ? 'end' : a === 'proof' ? 'soft' : a;
      if (a === 'finale' && was !== a){ duck.gain.cancelScheduledValues(t); hush(t, TOP, .04); climax(); }
      if (a === 'proof' && was !== a){ duck.gain.cancelScheduledValues(t); hush(t, .3, .5); hush(t + 2.4, .75, 1.1); }
      if (was === 'finale' && cur !== was && !src){ duck.gain.cancelScheduledValues(t); hush(t, cur === 'end' && m.music === 'own' ? .8 : 1, .9); }
      if (score) score.go(cur); if (calm()) try { H.audio.setMood(a === 'future' || a === 'today' || a === 'finale' ? 'day' : 'night'); } catch(e){} },
    rise(s){ if (score) score.rise(s); },
    /* сдвинуть длину сцены так, чтобы склейка попала в долю */
    left(s){ return score && !voice ? score.left(s) : s; },
    /* сетка для склеек финала: шаг около 1,3 с и сколько ждать ближайшей доли */
    grid(){
      const o = own && own.beat; if (!band || !o) return null; const k = [1, 2, 4].reduce((a, q) => Math.abs(q * o.p - 1.3) < Math.abs(a * o.p - 1.3) ? q : a, 1), pos = ctx.currentTime - band.zero;
      let off = (o.t - pos) % o.p; if (off < 0) off += o.p; if (off > o.p - .06) off -= o.p; return {unit: k * o.p, off};
    },
    /* держит палец: музыка растёт; отпустил раньше, возвращается */
    swell(on){ const t = ctx.currentTime; duck.gain.cancelScheduledValues(t); hush(t, on ? 1.6 : .8, on ? .7 : .3); },
    narrate(off){ if (voice) speak(voice.b, voice, off, LOW); }, pos: () => ctx.currentTime - vt0,
    has: n => !!clips[n], say: n => speak(clips[n].b, clips[n].a, 0, LOW),
    hushVoice(){ if (!src) return; hushOff(); const t = ctx.currentTime; duck.gain.cancelScheduledValues(t); hush(t, 1, .4); },
    /* мягко увести звук и закрыть */
    kill(slow){
      if (dead) return; dead = true; if (live === me) live = null; if (score) score.end();
      const t = ctx.currentTime, d = slow ? 2.2 : .25; master.gain.setValueAtTime(1, t); master.gain.linearRampToValueAtTime(0, t + d);
      if (calm()) try { H.audio.setMusic(false); } catch(e){}
      document.removeEventListener('visibilitychange', vis); document.removeEventListener('click', wake, true);
      setTimeout(() => { hushOff(); ctx.close().catch(() => {}); if (!live) session('auto'); }, d * 1000 + 80);
    }, _ctx: ctx, _tap: lim, _mus: duck, _voc: vc, _band: () => band && ctx.currentTime - band.zero, _own: () => own, _score: () => score
  };
  return live = me;
}
/* послушать трек без фильма */
async function preview(D, H, done, talk){
  const x = Mix(D, H); if (!x) return null; let on = true, tms = [];
  const stop = () => { if (!on) return; on = false; tms.forEach(clearTimeout); x.kill(); done && done(); };
  stop.level = x.level;
  x.ready([]).then(ok => { if (!ok || !on) return; x.start(); if (talk && x.voice()){ const v = x.voice(); v.turn = 0; v.key = v.last = null; x.act('turn'); x.narrate(0); tms.push(setTimeout(stop, Math.min(20, v.end + 1) * 1000)); return; } x.act('now'); const go = (s, f) => tms.push(setTimeout(f, s * 1000)); go(5.2, () => { x.act('turn'); x.rise(5.2); }); go(10.4, () => x.act('future')); go(31.3, () => x.act('today')); go(36.5, () => { if (on){ on = false; x.kill(true); done && done(); } }); });
  return stop;
}
/* свой аудиофайл → имя в media или текст ошибки */
async function importFile(f, H){
  if (!f) return {}; if (f.size > 20e6) return {err: 'Файл больше 20 МБ, возьми покороче'};
  const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.onerror = () => r(''); fr.readAsDataURL(f); }); if (!url) return {err: 'Файл не прочитался'};
  const C = OAC(), b = await decode(new C(1, 1, 22050), bytes(url)).catch(() => null); if (!b || b.duration < 3) return {err: 'Этот файл не играет. Подойдут mp3, m4a и wav'}; if (b.duration > 480) return {err: 'Трек длиннее 8 минут, возьми покороче'};
  const name = H.uid('m') + '.m4a', r = await H.call('putFile', {name, b64: url}); return r.ok ? {name, title: String(f.name || 'Моя музыка').replace(/\.\w+$/, '').slice(0, 60)} : {err: 'Не получилось сохранить'};
}
/* показ целиком в буфер: для проверки и для предпрослушивания */
async function render(plan, secs, voiced){
  await prepare(); const c = new (OAC())(2, Math.round(secs * SR), SR), lim = c.createDynamicsCompressor(); lim.threshold.value = -11; lim.ratio.value = 12; lim.attack.value = .002; lim.release.value = .2;
  const g = c.createGain(); g.gain.value = .72; g.connect(lim); lim.connect(c.destination); const s = Score(c, g, {offline: true, voiced});
  plan.forEach((p, i) => { const end = i + 1 < plan.length ? plan[i + 1][1] : secs; s.go(p[0], p[1]); if (plan[i + 1] && plan[i + 1][0] !== 'end') s.rise(end - p[1], p[1]); s.fill(end); }); return c.startRendering();
}
window.Score = {HALF: BAR / 2, Mix, preview, importFile, cfg, prepare, render, analyse, align, phrases, breathe, moment, level, turnAt, pulse, marked, ends};
})();
