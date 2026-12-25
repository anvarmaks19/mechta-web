/* Мир «Мечты»: одна нарисованная долина за всеми экранами.
   Вкладки — это камера: «Сегодня» — двор с героем, «Мечта» — кино под открытым небом, «Путь» — дорога с фонарями недели.
   Каждое сдержанное слово достраивает двор. Свет идёт от солнца справа: тени падают влево, цвет задаёт час.
   API: World.init(), setPhase(p), set({kept, week, photo, pose, hold, gender}), cam(tab), scroll(y), celebrate(fromKept), next(n), poke(), pause(bool)
   Крупные слои стоят или двигаются целиком (transform), анимации живут только в маленьких SVG. */
(function(){
'use strict';
const reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const T = (d, c, a) => '<path d="' + d + '" fill="' + c + '"' + (a || '') + '/>';
const R = (x, y, w, h, c, r, a) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + c + '"' + (r ? ' rx="' + r + '"' : '') + (a || '') + '/>';
const C = (x, y, r, c, a) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '"' + (a || '') + '/>';
const L = (d, c, w, a) => '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"' + (a || '') + '/>';
/* тень на земле: от подошвы влево и вперёд */
const S = (x1, x2, len) => T('M' + x1 + ' -1L' + x2 + ' -1L' + (x2 - len) + ' 13L' + (x1 - len) + ' 13z', '#000', ' opacity=".17"');
const INK = '#17263B', WOOD = '#8A5A3C', WOOD2 = '#6A432D', PAPER = '#FFF8EE', RED = '#F0603F', RED2 = '#C9452C', LEAF = '#3FA66B', LEAF2 = '#2C8257', SUN = '#FFC531';

/* предмет: рамка [слева, сверху, ширина, высота] в своих координатах, ноль — точка на земле */
const ART = {
  tent: [[-78, -88, 150, 104], S(-56, 50, 22) + T('M-60 0L0 -82L60 0z', RED) + T('M0 -82L-60 0L-14 0z', RED2) + T('M0 -82L-16 0L20 0z', INK) + T('M0 -82L-16 0L-2 0z', '#FFD98A') + L('M0 -82V-88', WOOD, 4)],
  fire: [[-30, -56, 60, 66], T('M-24 0L20 -9L24 -3L-20 6z', WOOD2) + T('M24 0L-20 -9L-24 -3L20 6z', WOOD) + '<g class="w-fire">' + T('M0 -52C6 -34 18 -28 16 -12C14 -2 -14 -2 -16 -12C-18 -24 -4 -30 0 -52z', '#FF7A33') + T('M1 -32C5 -22 10 -18 8 -10C6 -4 -7 -4 -8 -10C-9 -18 -2 -20 1 -32z', SUN) + '</g>'],
  tree: [[-62, -168, 112, 186], S(-7, 7, 46) + R(-6, -70, 12, 71, WOOD2, 3) + '<g class="w-sway">' + C(0, -112, 44, LEAF2) + C(-24, -84, 28, LEAF2) + C(24, -86, 26, LEAF) + C(10, -118, 36, LEAF) + C(18, -130, 20, '#6CC47A') + '</g>'],
  fir: [[-56, -172, 108, 188], S(-7, 7, 46) + R(-5, -26, 10, 27, WOOD2, 2) + '<g class="w-sway">' + T('M-44 -22L0 -92L44 -22z', LEAF2) + T('M0 -92L44 -22L6 -22z', LEAF) + T('M-36 -64L0 -122L36 -64z', LEAF2) + T('M0 -122L36 -64L4 -64z', LEAF) + T('M-26 -102L0 -152L26 -102z', LEAF2) + T('M0 -152L26 -102L3 -102z', LEAF) + L('M-26 -106Q0 -92 28 -108M-36 -68Q0 -50 38 -70M-42 -28Q0 -10 44 -30', '#FFE7A8', 1.6, ' opacity=".7"') + '</g>',
    [[-20,-101,RED],[-4,-97,SUN],[14,-100,'#7CC8FF'],[-28,-62,SUN],[-10,-57,'#7CC8FF'],[10,-57,RED],[28,-64,SUN],[-32,-22,'#7CC8FF'],[-12,-17,RED],[12,-18,SUN],[33,-25,RED]].map((q, i) => C(q[0], q[1], 3.6, q[2], ' class="w-bulb" style="animation-delay:-' + (i % 4) * .55 + 's"')).join('') + T('M0 -168L4.5 -157L16 -156L7 -149L10 -138L0 -144L-10 -138L-7 -149L-16 -156L-4.5 -157z', SUN)],
  bench: [[-52, -46, 96, 60], S(-36, 36, 14) + R(-32, -20, 6, 21, INK) + R(26, -20, 6, 21, INK) + R(-40, -24, 80, 7, '#A66E49', 3) + R(-40, -41, 80, 6, WOOD, 3) + R(-40, -33, 80, 5, WOOD, 2)],
  house: [[-92, -146, 172, 162], S(-58, 58, 30) + R(-58, -76, 116, 77, PAPER) + R(-58, -76, 34, 77, '#D9DCE0') + T('M-72 -72L-24 -124L40 -124L74 -72z', RED) + T('M-72 -72L-24 -124L-14 -124L-44 -72z', RED2) + R(24, -140, 14, 26, WOOD) + R(8, -48, 26, 49, WOOD, 2) + C(28, -22, 2, SUN) + R(-14, -56, 0, 0, INK) + R(-13, -54, 14, 24, '#7FB6D6') + R(40, -54, 12, 24, '#7FB6D6') + R(-50, -54, 18, 24, '#6E9DBB') + '<g class="w-smoke">' + C(31, -146, 5, '#fff', ' opacity=".7"') + '</g>',
    R(-13, -54, 14, 24, '#FFD66B') + R(40, -54, 12, 24, '#FFD66B') + R(-50, -54, 18, 24, '#F2B64A') + L('M-6 -54V-30M46 -54V-30M-41 -54V-30', PAPER, 2)],
  house2: [[-98, -214, 182, 230], S(-62, 62, 34) + R(-62, -82, 124, 83, PAPER) + R(-62, -82, 36, 83, '#D9DCE0') + R(-44, -148, 92, 70, '#FFE1B0') + R(-44, -148, 28, 70, '#DDBE8E') + R(-66, -84, 132, 7, WOOD) + T('M-58 -144L-14 -196L34 -196L64 -144z', RED) + T('M-58 -144L-14 -196L-5 -196L-32 -144z', RED2) + R(20, -210, 14, 24, WOOD) + R(8, -50, 27, 51, WOOD, 2) + C(29, -23, 2, SUN) + R(-14, -58, 15, 26, '#7FB6D6') + R(42, -58, 13, 26, '#7FB6D6') + R(-54, -58, 18, 26, '#6E9DBB') + R(-6, -130, 16, 28, '#7FB6D6') + R(22, -130, 16, 28, '#7FB6D6') + R(-37, -130, 13, 28, '#6E9DBB') + '<g class="w-smoke">' + C(27, -214, 5, '#fff', ' opacity=".7"') + '</g>',
    R(-14, -58, 15, 26, '#FFD66B') + R(42, -58, 13, 26, '#FFD66B') + R(-54, -58, 18, 26, '#F2B64A') + R(-6, -130, 16, 28, '#FFD66B') + R(22, -130, 16, 28, '#F2B64A') + L('M-7 -58V-32M48 -58V-32M-45 -58V-32M2 -130V-102M30 -130V-102', PAPER, 2)],
  lamp: [[-26, -134, 50, 148], S(-3, 3, 40) + R(-2.5, -112, 5, 113, INK, 2) + T('M-10 -112L10 -112L13 -128L-13 -128z', INK) + R(-8, -125, 16, 11, '#C9D3DA', 2), R(-8, -125, 16, 11, '#FFE08A', 2) + T('M-8 -112L8 -112L40 4L-40 4z', '#FFE08A', ' opacity=".13"')],
  dog: [[-44, -52, 84, 64], S(-22, 26, 12) + '<g class="w-tail">' + L('M26 -26C36 -30 38 -40 36 -46', '#C98450', 6) + '</g>' + R(-20, -34, 48, 22, '#D9935C', 11) + R(-17, -20, 7, 21, '#C98450', 3) + R(17, -20, 7, 21, '#C98450', 3) + R(-36, -50, 27, 22, '#D9935C', 9) + R(-42, -41, 13, 11, '#F2C79C', 5) + T('M-16 -50L-9 -31L-19 -36z', WOOD2) + C(-28, -42, 1.9, INK) + C(-41, -39, 2.4, INK)],
  flowers: [[-46, -34, 92, 42], [[-36,18,RED],[-22,26,SUN],[-8,20,'#FF9FB0'],[8,28,RED],[22,19,SUN],[36,25,'#FF9FB0']].map((q, i) => '<g class="w-sway" style="animation-delay:-' + i * .6 + 's">' + L('M' + q[0] + ' 0V-' + q[1], LEAF, 3) + C(q[0], -q[1] - 2, 6, q[2]) + C(q[0], -q[1] - 2, 2.2, PAPER) + '</g>').join('')],
  bike: [[-50, -64, 92, 78], S(-34, 34, 12) + [-24, 24].map(x => '<circle cx="' + x + '" cy="-15" r="15" fill="none" stroke="' + INK + '" stroke-width="3.6"/>').join('') + L('M-24 -15L-8 -40L17 -40L1 -16L-24 -15M-8 -40L1 -16M17 -40L24 -15M17 -40L14 -52L23 -54M-13 -45H-3', SUN, 4)],
  pines: [[-66, -118, 130, 128], S(-40, 44, 16) + [[-34, .72], [32, .82], [0, 1]].map(q => '<g transform="translate(' + q[0] + ' 0) scale(' + q[1] + ')">' + R(-4, -18, 8, 18, WOOD2) + T('M-30 -14L0 -72L30 -14z', LEAF2) + T('M0 -72L30 -14L4 -14z', LEAF) + T('M-23 -50L0 -110L23 -50z', LEAF2) + T('M0 -110L23 -50L3 -50z', LEAF) + '</g>').join('')],
  mill: [[-56, -128, 112, 134], T('M-16 0L-11 -76L11 -76L16 0z', PAPER) + T('M-16 0L-11 -76L-3 -76L-5 0z', '#D9DCE0') + T('M-14 -76L0 -94L14 -76z', RED) + R(-5, -18, 10, 18, WOOD) + '<g transform="translate(0 -76)"><g class="w-spin">' + [0, 90, 180, 270].map(a => '<g transform="rotate(' + a + ')">' + R(-1.5, -46, 3, 46, WOOD) + R(1, -46, 11, 34, PAPER, 1, ' opacity=".95"') + '</g>').join('') + C(0, 0, 4, INK) + '</g></g>'],
  balloon: [[-44, -112, 88, 118], T('M-13 -20L-26 -48L26 -48L13 -20z', '#E9B33A') + '<ellipse cx="0" cy="-70" rx="37" ry="39" fill="' + RED + '"/><ellipse cx="0" cy="-70" rx="21" ry="39" fill="' + SUN + '"/><ellipse cx="0" cy="-70" rx="7" ry="39" fill="' + PAPER + '"/>' + T('M-37 -70A37 39 0 0 0 0 -31A46 46 0 0 1 -22 -100A37 39 0 0 0 -37 -70z', '#000', ' opacity=".13"') + L('M-11 -20L-7 -10M11 -20L7 -10', INK, 1.6) + R(-9, -11, 18, 13, WOOD, 3)],
  logs: [[-44, -36, 88, 48], S(-30, 30, 12) + R(-34, -22, 68, 9, '#A66E49', 3) + R(-26, -14, 8, 15, WOOD2) + R(18, -14, 8, 15, WOOD2)]
};
/* двор растёт: на каком слове что появляется; x — % ширины экрана, d — насколько ближе к зрителю */
const YARD = [
  {n:0, till:7, k:'tent', x:21, d:24, s:.86}, {n:1, k:'fire', x:41, d:62, s:.75, t:'костёр', w:'Зажжётся'},
  {n:3, k:'tree', x:92, d:14, s:.95, t:'дерево', w:'Вырастет'}, {n:5, k:'bench', x:77, d:40, s:.88, t:'скамейка', w:'Появится'},
  {n:7, till:30, k:'house', x:20, d:22, s:.8, t:'дом вместо палатки', w:'Построится'}, {n:10, k:'lamp', x:43, d:22, s:.8, t:'фонарь у дома', w:'Зажжётся'},
  {n:14, k:'dog', x:73, d:66, s:.8, t:'собака', w:'Прибежит'}, {n:21, k:'flowers', x:14, d:62, s:.95, t:'клумба', w:'Расцветёт'},
  {n:30, k:'house2', x:20, d:24, s:.62, t:'второй этаж', w:'Построится'}, {n:40, k:'bike', x:92, d:58, s:.8, t:'велосипед', w:'Появится'},
  {n:50, k:'pines', x:78, d:0, s:.7, t:'лес за домом', w:'Вырастет'}, {n:75, k:'mill', x:52, d:-34, s:.62, t:'мельница на холме', w:'Построится'},
  {n:100, k:'balloon', x:93, d:-168, s:.5, t:'воздушный шар', w:'Прилетит'}
];
let root = null, el = {}, ph = '', tab = 'today', st = {kept:0, week:[], pose:'stand', hold:'none', photo:''}, shown = {}, cheerT = 0, busy = false;
const festive = () => { const d = new Date(), m = d.getMonth(), n = d.getDate(); return (m === 11 && n >= 15) || (m === 0 && n <= 14); };
const winter = () => { const m = new Date().getMonth(); return m === 11 || m < 2; };

function art(k, cls){
  const a = ART[k], b = a[0], vb = b.join(' '), sv = (inner, c) => '<svg' + (c ? ' class="' + c + '"' : '') + ' viewBox="' + vb + '" width="' + b[2] + '" height="' + b[3] + '">' + inner + '</svg>';
  return '<span class="w-in' + (cls || '') + '" style="left:' + b[0] + 'px;top:' + b[1] + 'px;transform-origin:' + -b[0] + 'px ' + -b[1] + 'px">' + sv(a[1], 'w-b') + (a[2] ? sv(a[2], 'w-l') : '') + '</span>';
}
const ob = (k, x, d, s, id, cls) => '<i class="w-ob' + (cls || '') + '"' + (id ? ' data-id="' + id + '"' : '') + ' style="left:' + x + '%;top:' + d + 'px;--s:' + (s || 1) + ';z-index:' + Math.round(d + 200) + '">' + art(k) + '</i>';
function heroSvg(pose, hold, o){
  o = o || {};
  const f = st.gender === 'f';
  return '<span class="w-in" style="left:-75px;top:-262px"><svg class="w-b" viewBox="-75 -262 150 282" width="150" height="282">' + S(-16, 16, 44) + (window.Live ? Live.person({pose, hold: hold || 'none', shirt: o.shirt || '#FFC531', f, legs:'#24406B'}) : '') + '</svg></span>';
}
const heroOb = (id, x, d, s, pose, hold, cls) => '<i class="w-ob w-hero' + (cls || '') + '" data-id="' + id + '" style="left:' + x + '%;top:' + d + 'px;--s:' + s + ';z-index:' + Math.round(d + 200) + '">' + heroSvg(pose, hold) + '</i>';

/* ---------- слои ---------- */
const HILL = (w, h, d, c) => '<path d="' + d + ' V' + h + ' H0z" fill="var(' + c + ')"/>';
function city(){
  /* город мечты на горизонте: огни загораются вечером, каждые слова после сотого добавляют окна */
  let b = '', w = '', x = 352, seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let i = 0;
  while (x < 500){
    const bw = 9 + Math.floor(r() * 10), mid = 1 - Math.abs(x - 430) / 90, h = 18 + r() * 22 + Math.max(0, mid) * 44;
    b += '<rect x="' + x + '" y="' + (104 - h).toFixed(0) + '" width="' + bw + '" height="' + (h + 40).toFixed(0) + '"/>';
    for (let y = 104 - h + 5; y < 98; y += 7) for (let q = x + 2.5; q < x + bw - 3; q += 4.5) if (r() < .5) w += '<rect x="' + q.toFixed(1) + '" y="' + y.toFixed(1) + '" width="2.2" height="3" class="c' + (i++ % 4) + '"/>';
    x += bw + (r() < .35 ? 4 : 0);
  }
  return '<g fill="var(--city)">' + b + '</g><g class="w-win" fill="var(--win)">' + w + '</g>';
}
const CLOUD = '<svg viewBox="0 0 150 46"><path d="M10 46a13 13 0 0 1 2-26 24 24 0 0 1 43-9 20 20 0 0 1 34 6 17 17 0 0 1 28 6 12 12 0 0 1 22 8 8 8 0 0 1 0 15z" fill="var(--cl)"/></svg>';
const BIRD = '<svg viewBox="0 0 22 10" width="22" height="10"><path d="M1 8C5 2 8 2 11 7 14 2 17 2 21 8" fill="none" stroke="var(--bird)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function stars(){
  let g = [], s = 0; const r = () => { const v = Math.sin(++s * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < 46; i++){ const k = (.7 + r() * 1.3).toFixed(1); g.push('radial-gradient(' + k + 'px ' + k + 'px at ' + (r()*100).toFixed(1) + '% ' + (r()*92).toFixed(1) + '%,#EAF2FF 96%,transparent)'); }
  return '<i class="w-stars" style="background-image:' + g.join(',') + '"></i>' + [[12,30],[44,16],[31,58],[91,40]].map((p, i) => '<i class="w-star" style="left:' + p[0] + '%;top:' + p[1] + '%;animation-delay:-' + i * 1.3 + 's"></i>').join('');
}
function build(){
  root.innerHTML =
    '<div class="w-sky"><div class="w-bands"></div>' + stars() + '<i class="w-sun"></i><i class="w-cloud a">' + CLOUD + '</i><i class="w-cloud b">' + CLOUD + '</i><i class="w-cloud c">' + CLOUD + '</i><div class="w-birds"></div></div>' +
    '<div class="w-far"><svg viewBox="0 0 544 170" preserveAspectRatio="none">' + HILL(0, 170, 'M0 96L46 58L78 80L132 26L176 70L206 50L262 104L320 78L372 108L544 112', '--far') + '<path d="M132 26L112 46L126 44L134 54L146 42L154 48zM46 58L34 68L46 66L56 74L60 67z" fill="var(--snow)"/>' + city() + '<path d="M0 118C70 92 150 96 230 112S400 124 544 98V170H0z" fill="var(--far2)"/></svg></div>' +
    '<div class="w-mid"><svg viewBox="0 0 760 200" preserveAspectRatio="none"><path d="M0 60C60 22 130 18 200 44S330 70 410 40 560 10 640 40 720 54 760 44V200H0z" fill="var(--mid)"/><path d="M0 96C80 70 170 74 260 92S460 74 560 88 700 96 760 82V200H0z" fill="var(--mid2)"/></svg></div>' +
    '<div class="w-near"><svg class="w-gr" viewBox="0 0 1200 900" preserveAspectRatio="none"><path d="M0 14C90 -2 220 0 330 12S560 26 680 10 860 2 960 12 1130 24 1200 10V900H0z" fill="var(--near)"/><path d="M0 92C120 74 240 78 380 92S660 104 800 88 1080 80 1200 94V900H0z" fill="var(--ground)"/><path d="M800 60C880 46 960 74 1040 60S1150 52 1200 60V78C1150 70 1110 78 1040 80S880 66 800 80z" fill="var(--road)"/></svg>' +
    '<div class="w-sec" data-s="today"></div><div class="w-sec" data-s="dream"></div><div class="w-sec" data-s="path"></div></div><div class="w-snow"></div>';
  el = {far: root.querySelector('.w-far'), mid: root.querySelector('.w-mid'), near: root.querySelector('.w-near'), sky: root.querySelector('.w-sky'), birds: root.querySelector('.w-birds')};
  ['today', 'dream', 'path'].forEach(s => el[s] = root.querySelector('[data-s=' + s + ']'));
  if (winter() && !reduce){
    let s = ''; for (let i = 0; i < 14; i++) s += '<i style="left:' + (i * 37 + 11) % 100 + '%;--z:' + (.5 + (i * 7 % 10) / 14).toFixed(2) + ';animation-duration:' + (9 + i * 5 % 8) + 's;animation-delay:-' + (i * 2.3).toFixed(1) + 's"></i>';
    root.querySelector('.w-snow').innerHTML = s;
  }
}
/* ---------- наполнение ---------- */
function yard(){
  const n = st.kept;
  YARD.forEach(q => {
    const on = n >= q.n && !(q.till && n >= q.till), id = 'y' + q.n, was = shown[id];
    if (on && !was){ el.today.insertAdjacentHTML('beforeend', ob(q.k === 'tree' && festive() ? 'fir' : q.k, q.x, q.d, q.s, id, (busy ? ' w-new' : '') + (q.k === 'balloon' ? ' w-fly' : ''))); shown[id] = 1; }
    else if (!on && was){ const e = el.today.querySelector('[data-id=' + id + ']'); if (e) e.remove(); delete shown[id]; }
  });
  root.classList.toggle('w-city', n > 100);
}
let heroKey = '';
function hero(pose, hold){
  const key = pose + '|' + hold + '|' + st.gender; if (key === heroKey && el.today.querySelector('[data-id=h0]')) return;
  heroKey = key;
  const e = el.today.querySelector('[data-id=h0]');
  if (e) e.innerHTML = heroSvg(pose, hold); else el.today.insertAdjacentHTML('beforeend', heroOb('h0', 61, 48, .62, pose, hold));
}
let dreamKey = '';
function cinema(){
  const key = (st.photo || '') + st.gender; if (key === dreamKey && el.dream.innerHTML) return; dreamKey = key;
  el.dream.innerHTML = '<i class="w-screen"><b class="p1"></b><b class="p2"></b><span class="w-pic"' + (st.photo ? ' style="background-image:url(&quot;' + st.photo + '&quot;)"' : '') + '>' + (st.photo || !window.Live ? '' : Live.svg({place:'sea', time:'dawn', pose:'cheer', x:32, props:[{n:'house', x:78}, {n:'bike', x:4}]}, {crop:1, key:'dream'}).replace('0 250 390 290', '-60 226 510 316')) + '</span></i>' +
    heroOb('h1', 17, 62, .56, 'sit', 'cup', ' w-seat') + ob('pines', 95, 8, .8) + ob('flowers', 82, 70, .9);
}
let weekKey = '';
function road(){
  const key = JSON.stringify(st.week) + st.gender; if (key === weekKey) return; weekKey = key;
  el.path.innerHTML = st.week.map((d, i) => '<i class="w-day' + (d.k ? ' k' : d.no ? ' n' : '') + (d.t ? ' t' : '') + '" style="left:' + (9 + i * 13.6) + '%;--i:' + i + '"><b></b><span>' + d.w + '</span></i>').join('') +
    heroOb('h2', 50, 30, .56, 'walk', 'bag', ' w-walker') + ob('pines', 6, -6, .62) + ob('mill', 93, -22, .7);
}

/* ---------- жизнь ---------- */
let birdT = 0;
function flock(n, rise){
  if (reduce || !el.birds || paused()) return;
  const V = [[0,0],[-22,-9],[-21,11],[-44,-18],[-42,20],[-64,-6],[-66,26]];
  const e = document.createElement('div'); e.className = 'w-flock' + (rise ? ' up' : ''); e.style.top = (rise ? 300 : 90 + Math.random() * 90) + 'px';
  e.innerHTML = V.slice(0, n).map((v, i) => '<i style="left:' + v[0] + 'px;top:' + v[1] + 'px;animation-delay:-' + (i * .13).toFixed(2) + 's">' + BIRD + '</i>').join('');
  el.birds.appendChild(e); setTimeout(() => e.remove(), rise ? 4200 : 21000);
}
let stop = false;
const paused = () => stop || document.hidden;
function sync(){ root && root.classList.toggle('w-pause', paused()); }
/* реплика: поверх экрана, у головы говорящего, целиком внутри экрана */
function say(e, id){
  const b = root.querySelector('.act [data-id=' + (id || 'h0') + ']'); if (!b) return;
  document.querySelectorAll('.w-say').forEach(x => x.remove());
  const s = document.createElement('u'), i = b.querySelector('.w-in') || b, r = i.getBoundingClientRect(), W = innerWidth;
  s.className = 'w-say'; s.textContent = e; document.body.appendChild(s);
  const w = s.offsetWidth / 2 + 12, c = Math.min(Math.max(r.left + r.width / 2, w), W - w), top = r.top + (id ? 0 : r.height * .3) - s.offsetHeight - 6;
  s.style.left = c + 'px'; s.style.top = Math.max(60, top) + 'px';
  setTimeout(() => s.remove(), 1900);
}
const kindOf = id => { const q = YARD.find(q => 'y' + q.n === id); return q ? q.k : ''; };
/* салют: плоские лучи, без свечения */
function firework(x, y, k){
  if (reduce || paused()) return;
  const c = ['#FFD466','#FF7A5C','#7CC8FF','#FFF3BF','#5CCB86'], e = document.createElement('div');
  e.className = 'w-fw'; e.style.cssText = 'left:' + x + '%;top:' + y + 'px;--k:' + (k || 1);
  let h = '<b></b>'; for (let r = 0; r < 2; r++) for (let i = 0; i < 12; i++) h += '<i style="--a:' + (i * 30 + r * 15) + 'deg;--l:' + (r ? 34 : 62) + 'px;--c:' + c[(i % 2 + r * 2 + Math.floor(x)) % 5] + '"></i>';
  e.innerHTML = h; el.sky.appendChild(e); setTimeout(() => e.remove(), 2300);
}
function salute(n){ for (let i = 0; i < n; i++) setTimeout(() => firework(14 + (i * 37) % 74, 70 + (i * 53) % 120, .8 + (i % 3) * .3), i * 420); }

const World = {
  init(){ root = document.getElementById('sky'); if (!root || el.near) return; build(); document.addEventListener('visibilitychange', sync); clearInterval(birdT); birdT = setInterval(() => { if (ph !== 'night') flock(3 + Math.floor(Math.random() * 4)); }, 26000); setTimeout(() => ph !== 'night' && flock(5), 2500);
    const ny = () => { const d = new Date(); return (d.getMonth() === 11 && d.getDate() === 31 && d.getHours() >= 21) || (d.getMonth() === 0 && d.getDate() === 1 && (d.getHours() < 3 || d.getHours() >= 21)); };
    setInterval(() => { if (ny()) salute(3); }, 7000); },
  setPhase(p){ if (!el.near) World.init(); ph = p; },
  set(o){
    if (!el.near) World.init(); if (!el.near) return;
    Object.assign(st, o);
    yard(); if (!cheerT) hero(st.pose, st.hold); cinema(); road();
  },
  cam(t){
    if (!el.near) return;
    tab = t; const i = t === 'today' ? 0 : t === 'dream' ? 1 : 2;
    root.style.setProperty('--cam', i);
    ['today', 'dream', 'path'].forEach(s => el[s].classList.toggle('act', s === t));
  },
  scroll(y){ if (y > 20) document.querySelectorAll('.w-say').forEach(x => x.remove()); if (root) root.style.transform = y ? 'translate3d(0,' + (-y * .62).toFixed(1) + 'px,0)' : ''; },
  /* после «сдержал»: кольца света от солнца, птицы, герой радуется, новая вещь падает во двор */
  celebrate(){
    if (!el.near) return;
    busy = true; clearTimeout(cheerT);
    cheerT = setTimeout(() => { cheerT = 0; busy = false; hero(st.pose, st.hold); }, 6500);
    hero('cheer', 'none');
    if (!reduce){
      for (let i = 0; i < 3; i++){ const r = document.createElement('i'); r.className = 'w-ring'; r.style.animationDelay = (.5 + i * .22) + 's'; el.sky.appendChild(r); setTimeout(() => r.remove(), 3200); }
      setTimeout(() => { if (ph === 'night' || ph === 'dusk') salute(6); else flock(7, true); }, 700);
    }
  },
  poke(){ if (cheerT) return; cheerT = setTimeout(() => { cheerT = 0; hero(st.pose, st.hold); }, 1700); hero('cheer', 'none'); },
  say, salute,
  /* касание двора: каждая вещь отвечает по-своему */
  touch(x, y){
    let best = null, z = -1e9;
    el.today.querySelectorAll('.w-ob').forEach(o => { const r = o.querySelector('.w-in svg').getBoundingClientRect(), w = +o.style.zIndex, m = o.dataset.id === 'h0' ? r.width * .28 : 0; if (x > r.left + m && x < r.right - m && y > r.top + (m ? r.height * .1 : 0) && y < r.bottom && w > z){ z = w; best = o; } });
    if (!best) return '';
    const id = best.dataset.id; if (id === 'h0') return 'hero';
    const k = kindOf(id), i = best.querySelector('.w-in');
    best.classList.remove('w-new', 'w-tap', 'w-jump'); void best.offsetWidth; best.classList.add(k === 'dog' || k === 'fire' ? 'w-jump' : 'w-tap');
    if (/house|lamp/.test(k)) i.classList.toggle(ph === 'day' || ph === 'dawn' ? 'w-onn' : 'w-off');
    if (k === 'dog') say(['Гав', 'Гулять?', 'Гав-гав'][Math.floor(Math.random() * 3)], id);
    if (k === 'tree' || k === 'pines') flock(5, true);
    if (k === 'tent') say('Тут всё начиналось', id);
    return k;
  },
  /* что появится дальше: {n, left, text} */
  next(n){ const q = YARD.find(q => q.n > n); return q ? {n:q.n, left:q.n - n, t:q.t, text:q.w + ' ' + q.t} : null; },
  got(n){ const q = YARD.find(q => q.n === n && n > 0); return q ? q.t : ''; },
  prev(n){ return YARD.filter(q => q.n <= n).pop().n; },
  pause(v){ stop = !!v; sync(); },
  art, get phase(){ return ph; }
};
window.World = World;
})();
