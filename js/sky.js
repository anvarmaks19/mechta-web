/* Живое небо: облака, птицы, звёзды, огни города. Только CSS/SVG, без картинок.
   API: Sky.init(), Sky.setPhase('dawn'|'day'|'dusk'|'night'), Sky.celebrate(), Sky.live(bool), Sky.far().
   Двигаются только transform/opacity. Живёт, пока видна вкладка «Сегодня»; в фоне и при reduce-motion стоит. */
(function(){
'use strict';
const NS = 'http://www.w3.org/2000/svg';
const reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
let root = null, box = null, ph = '', on = true, timers = [];

/* детерминированный рандом: сцена не прыгает от рендера к рендеру */
function rng(seed){ let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
const rnd = (a, b) => a + Math.random() * (b - a);

/* формы облаков: плоская иллюстрация, светлый верх на тёмной «подложке» снизу */
const DEFS = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
  // кучевое
  '<symbol id="skC1" viewBox="0 0 140 56"><path d="M8 52c-6 0-8-10 0-13 2-9 12-12 19-8 4-12 18-17 29-10 6-12 25-15 34-3 10-5 23 1 24 12 9-1 18 6 16 15 7 1 9 7 5 7z"/></symbol>' +
  '<symbol id="skC2" viewBox="0 0 110 44"><path d="M6 41c-5 0-6-8 1-10 2-8 11-10 17-6 5-10 19-13 27-4 7-8 21-6 24 4 8-3 17 2 17 9 7 0 10 6 6 7z"/></symbol>' +
  // слоистое (рассвет)
  '<symbol id="skS1" viewBox="0 0 200 24"><path d="M2 22c-3 0-2-6 6-7 6-6 18-7 26-3 8-6 22-8 32-3 10-5 26-6 36 0 10-4 24-3 30 2 10-3 26-2 32 3 9 0 18 2 22 5 7 1 10 3 9 3z"/></symbol>' +
  '<symbol id="skS2" viewBox="0 0 150 18"><path d="M2 16c-2 0-1-5 6-6 7-5 20-5 28-1 9-4 24-5 33 0 10-3 26-3 34 2 12-1 24 1 30 3 9 1 15 2 14 2z"/></symbol>' +
  // птица «галочкой»
  '<symbol id="skB" viewBox="0 0 16 8"><path d="M1 6.5C3 3 5.5 2.2 8 5.6 10.5 2.2 13 3 15 6.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></symbol>' +
  '</defs></svg>';

/* reduce-motion: облако просто стоит в случайном месте, без анимации */
const drift = dur => reduce ? 'left:' + rnd(-10, 75).toFixed(0) + '%;animation:none' : 'animation-duration:' + dur + 's;animation-delay:-' + (Math.random()*dur).toFixed(1) + 's';
function cloud(id, w, top, dur, cls, opa){
  const h = id[2] === 'S' ? w * (id === 'skS1' ? 24/200 : 18/150) : w * (id === 'skC1' ? 56/140 : 44/110);
  const off = id[2] === 'S' ? 2.5 : 5;
  return '<div class="cl ' + cls + '" style="top:' + top + 'px;width:' + w + 'px;height:' + (h + off) + 'px;' + drift(dur) + '' + (opa ? ';opacity:' + opa : '') + '">' +
    '<svg viewBox="0 0 ' + w + ' ' + (h + off) + '"><use href="#' + id + '" y="' + off + '" width="' + w + '" height="' + h + '" class="sh"/><use href="#' + id + '" width="' + w + '" height="' + h + '" class="lt"/></svg></div>';
}
function cirrus(w, top, dur, tilt){
  // перистые: тонкие вытянутые ленты лесенкой, светлый верх на тёплой подложке
  const r = rng(w * 7 + top);
  let p = '';
  for (let i = 0; i < 3; i++){
    const x = i * w * .2 + r() * 14, y = 4 + i * 7 + r() * 2, len = w * (.5 + r() * .3), th = 6 + r() * 3;
    p += '<use href="#skS2" x="' + x.toFixed(0) + '" y="' + (y + 1.6).toFixed(1) + '" width="' + len.toFixed(0) + '" height="' + th.toFixed(1) + '" preserveAspectRatio="none" class="sh"/>' +
      '<use href="#skS2" x="' + x.toFixed(0) + '" y="' + y.toFixed(1) + '" width="' + len.toFixed(0) + '" height="' + th.toFixed(1) + '" preserveAspectRatio="none" class="lt"/>';
  }
  return '<div class="cl ci" style="top:' + top + 'px;width:' + w + 'px;height:34px;' + drift(dur) + '">' +
    '<svg viewBox="0 0 ' + w + ' 34" style="transform:rotate(' + tilt + 'deg)">' + p + '</svg></div>';
}
/* звёзды: три слоя фоновых точек с разной яркостью и своим ритмом мерцания + несколько крупных */
function starLayer(seed, n, size, cls){
  const r = rng(seed), g = [];
  for (let i = 0; i < n; i++){
    const s = size * (.75 + r() * .5);
    g.push('radial-gradient(' + s.toFixed(1) + 'px ' + s.toFixed(1) + 'px at ' + (r()*100).toFixed(1) + '% ' + (4 + Math.pow(r(), 1.3)*235).toFixed(0) + 'px,#fff 98%,transparent)');
  }
  return '<i class="st ' + cls + '" style="background-image:' + g.join(',') + '"></i>';
}
function bigStars(){
  const P = [[14,34],[37,16],[71,58],[86,22],[55,130]];
  return P.map((p, i) => '<i class="bs" style="left:' + p[0] + '%;top:' + p[1] + 'px;animation-delay:-' + (i*1.7).toFixed(1) + 's;animation-duration:' + (4 + i*.9).toFixed(1) + 's"></i>').join('');
}

function scene(p){
  let h = '';
  if (p === 'night'){
    h += starLayer(11, 34, 1.1, 's1') + starLayer(23, 22, 1.5, 's2') + starLayer(37, 12, 2, 's3') + bigStars();
    h += cloud('skS1', 260, 150, 210, 'far', .5);
  } else if (p === 'dawn'){
    h += starLayer(11, 14, 1.1, 's1 fade');
    h += cloud('skS2', 230, 54, 150, 'far') + cloud('skS1', 300, 128, 110, 'mid') + cloud('skS2', 200, 214, 75, 'near') + cloud('skS1', 220, 4, 170, 'far');
  } else if (p === 'day'){
    h += cloud('skC2', 90, 46, 150, 'far') + cloud('skC2', 120, 112, 125, 'far') + cloud('skC1', 150, 184, 95, 'mid') + cloud('skC1', 210, 250, 70, 'near');
  } else {
    h += cirrus(230, 30, 170, -3) + cirrus(280, 104, 130, -2) + cloud('skS2', 230, 206, 80, 'near') + cloud('skS1', 280, 168, 110, 'far');
  }
  return h;
}

/* ---------- город на дальнем холме: силуэт + окна ---------- */
const CREST = [34,26.1,20.4,16.9,15.7,16.8,20.3,26.1,32.4,38,42.2,44.5,44,40.2,35.6,28.4,23.8,17.7,13.1,10.1,12];
const crest = x => { const i = Math.min(19, Math.floor(x / 20)), t = x / 20 - i; return CREST[i] + (CREST[i+1] - CREST[i]) * t; };
let CITY = null;
function city(){
  if (CITY) return CITY;
  const r = rng(2026), B = [], W = [];
  let x = 146;
  while (x < 302){
    const w = 7 + Math.floor(r() * 9), base = Math.min(crest(x), crest(x + w));
    const tall = r() < .18 ? 18 : 0;
    const top = Math.max(-20, base - 8 - Math.floor(r() * 18) - tall);
    B.push([x, top, w]);
    for (let wy = top + 3; wy < base - 2.5; wy += 4.4)
      for (let wx = x + 2; wx + 1.8 <= x + w - 1.5; wx += 3.6) if (r() < .55) W.push([wx, wy]);
    x += w + (r() < .3 ? 2 + Math.floor(r() * 5) : 0);
  }
  // порядок, в котором загораются окна
  const ord = W.map((_, i) => i); const r2 = rng(77);
  for (let i = ord.length - 1; i > 0; i--){ const j = Math.floor(r2() * (i + 1)); [ord[i], ord[j]] = [ord[j], ord[i]]; }
  return CITY = {B, W, ord};
}
function far(){
  const c = city(), now = new Date(), f = now.getHours() + now.getMinutes() / 60;
  const N = c.W.length, rank = []; c.ord.forEach((w, i) => rank[w] = i);
  let lit = 0, up = 0, blink = 0;
  if (ph === 'dusk'){ lit = Math.round(N * (.12 + .6 * Math.min(1, Math.max(0, (f - 17) / 4)))); up = reduce ? 0 : 7; }
  else if (ph === 'night'){ const late = (f >= 0 && f < 5) ? .4 : .72; lit = Math.round(N * late); blink = reduce ? 0 : 3; }
  else if (ph === 'dawn'){ lit = Math.round(N * .18 * Math.max(0, 1 - (f - 5) / 3)); }
  let s = '<svg class="far" viewBox="0 -42 400 116" preserveAspectRatio="none" aria-hidden="true"><g class="bld">';
  c.B.forEach(b => s += '<rect x="' + b[0] + '" y="' + b[1] + '" width="' + b[2] + '" height="' + (74 - b[1]) + '"/>');
  s += '</g><g class="win">';
  c.W.forEach((w, i) => {
    const k = rank[i];
    let cls = '', st = '';
    if (k < lit) cls = k < blink ? 'on bl' : 'on';
    else if (k < lit + up) { cls = 'up'; st = ' style="animation-delay:' + (1.2 + (k - lit) * 3.4).toFixed(1) + 's"'; }
    if (cls.indexOf('bl') >= 0) st = ' style="animation-delay:-' + (k * 3.3).toFixed(1) + 's;animation-duration:' + (11 + k * 4) + 's"';
    if (cls) s += '<rect class="' + cls + '"' + st + ' x="' + w[0].toFixed(1) + '" y="' + w[1].toFixed(1) + '" width="1.8" height="2.2"/>';
  });
  s += '</g></svg>';
  if (ph === 'dawn') s += '<i class="fog f1"></i><i class="fog f2"></i>';
  return s;
}

/* ---------- птицы ---------- */
function bird(x, y, d, s){ return '<i class="bd" style="left:' + x + 'px;top:' + y + 'px;--s:' + (s || 1) + '"><svg viewBox="0 0 16 8" style="animation-delay:-' + d + 's"><use href="#skB" width="16" height="8"/></svg></i>'; }
function flock(kind, n, top){
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'flock ' + kind;
  el.style.top = top + 'px';
  let h = '';
  const V = [[0,0],[-16,-7],[-15,8],[-32,-13],[-31,15],[-48,-5],[-46,19],[-63,3],[-64,-17]];
  for (let i = 0; i < n; i++){ const v = V[i % V.length]; h += bird(v[0] + rnd(-3, 3), v[1] + rnd(-2, 2), rnd(0, .5).toFixed(2), rnd(.8, 1.1).toFixed(2)); }
  el.innerHTML = h;
  el.addEventListener('animationend', e => { if (e.target === el) el.remove(); });
  box.appendChild(el);
  setTimeout(() => el.remove(), 30000);
}
function shoot(big){
  if (!box) return;
  const el = document.createElement('i');
  el.className = big ? 'meteor comet' : 'meteor';
  el.style.left = (big ? rnd(-40, -25) : rnd(5, 60)).toFixed(0) + '%';
  el.style.top = (big ? rnd(-10, 20) : rnd(10, 110)).toFixed(0) + 'px';
  el.addEventListener('animationend', () => el.remove());
  box.appendChild(el);
}

/* расписание редких событий */
function plan(){
  timers.forEach(clearTimeout); timers = [];
  if (reduce || !on || !ph) return;
  const loop = (fn, a, b, first) => { const go = () => { fn(); timers.push(setTimeout(go, rnd(a, b) * 1000)); }; timers.push(setTimeout(go, (first || rnd(a, b)) * 1000)); };
  if (ph === 'dawn') loop(() => flock('fly', 5 + Math.floor(rnd(0, 3)), rnd(70, 150)), 20, 40, rnd(2, 6));
  else if (ph === 'day') loop(() => flock('fly', Math.random() < .5 ? 1 : 2, rnd(60, 170)), 30, 60, rnd(6, 14));
  else if (ph === 'dusk') loop(() => flock('home', 4 + Math.floor(rnd(0, 3)), rnd(60, 120)), 22, 38, rnd(3, 7));
  else loop(() => shoot(false), 15, 30, rnd(4, 9));
}

function paused(){ return !on || document.hidden || document.body.classList.contains('over'); }
function sync(){
  const p = paused();
  document.body.classList.toggle('sky-still', reduce);
  document.body.classList.toggle('sky-pause', p && !reduce);
  if (p) { timers.forEach(clearTimeout); timers = []; } else if (!timers.length) plan();
}

const Sky = {
  init(){
    root = document.getElementById('sky'); if (!root || box) return;
    root.insertAdjacentHTML('afterbegin', DEFS);
    box = document.createElement('div'); box.className = 'live';
    const orb = root.querySelector('.orb');
    root.insertBefore(box, orb || null);
    document.addEventListener('visibilitychange', sync);
    // открытие/закрытие полноэкранного слоя меняет класс body.over
    new MutationObserver(sync).observe(document.body, {attributes:true, attributeFilter:['class']});
  },
  setPhase(p){
    if (!box) Sky.init();
    if (!box || p === ph) return;
    ph = p;
    box.innerHTML = scene(p);
    timers.forEach(clearTimeout); timers = [];
    sync();
  },
  live(v){ v = !!v; if (v === on) return; on = v; sync(); },
  far(){ return ph ? far() : ''; },
  celebrate(){
    if (reduce || !box || paused()) return;
    if (ph === 'night' || ph === 'dusk'){ shoot(true); setTimeout(() => shoot(false), 650); }
    else { flock('rise', 9, 200); setTimeout(() => flock('rise r2', 5, 230), 260); }
  },
  get phase(){ return ph; }
};
window.Sky = Sky;
})();
