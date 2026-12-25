/* «Мечта 5» — Живой фильм месяца: каждое сдержанное слово становится нарисованной сценой.
 * ИИ отдаёт не картинку, а описание сцены (место, время, поза, предметы, одна вещь, нарисованная с нуля), здесь оно оживает в SVG.
 * window.Live = {init, svg, clean, offline, ensureDay, drawMissing, monthKeys, monthCard, watch, stop, scenePrompt, parseScenes}
 * Данные: D.days[k].scene = описание; D.movies['ГГГГ-ММ'] = {sig, title, open, end, lines, src}
 */
(function(){
'use strict';
let H = {};
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = (v, a, b, d) => { v = Number(v); return Number.isFinite(v) ? Math.max(a, Math.min(b, Math.round(v * 10) / 10)) : d; };
const one = (v, list, d) => list.indexOf(v) >= 0 ? v : d;
const hash = s => { let h = 5381; s = String(s); for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15; return h >>> 0; };
const MON = ['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'];
const MONR = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
const plural = (n, a, b, c) => { n = Math.abs(n) % 100; const k = n % 10; return n > 10 && n < 20 ? c : k > 1 && k < 5 ? b : k === 1 ? a : c; };
const human = k => { const p = String(k).split('-').map(Number); return p[2] + ' ' + MONR[p[1]-1]; };
const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
const G = (m, f, n) => { const g = H.D && H.D.gender; return g === 'f' ? f : g === 'm' ? m : n; };
const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch(e){ return false; } };

/* ---------- словарь сцены ---------- */
const PLACES = ['room','office','kitchen','gym','cafe','shop','street','park','court','road','home','stage','sea','mountain'];
const INDOOR = {room:1, office:1, kitchen:1, gym:1, cafe:1, shop:1, stage:1};
const TIMES = ['dawn','day','dusk','night'];
const WEATHER = ['clear','rain','snow','wind'];
const POSES = ['stand','walk','run','sit','phone','write','read','lift','swing','cook','carry','cheer','think','stretch','talk','sleep'];
const HOLD = ['none','racket','phone','book','cup','bag','box','flower','dumbbell','letter','key'];
const PROPS = ['tree','pine','bench','lamp','plant','desk','table','laptop','bed','shelf','sofa','door','car','bike','house','box','boxes','coins','clock','board','ball','cat','dog','sign','flag','suitcase','monster','broom','bookpile','mirror','tent'];
const COLORS = ['sun','coral','leaf','sky','honey','paper','ink','wood','grey','shirt'];
const MOVES = ['none','sway','bob','spin','pulse','drift'];

const PAL = {
  dawn: {s1:'#4E6E9E', s2:'#F2B49A', far:'#9AA7BE', mid:'#66799A', near:'#33465F', wall:'#D9B7A4', wall2:'#C79F8E', floor:'#7A5A55'},
  day:  {s1:'#4B98DB', s2:'#CBE7F5', far:'#9CCBB8', mid:'#5E9E8C', near:'#2C6555', wall:'#E9D3AE', wall2:'#D8BC90', floor:'#8E6A4B'},
  dusk: {s1:'#2B3F72', s2:'#F2A263', far:'#B0675A', mid:'#7C413D', near:'#43282C', wall:'#C98B62', wall2:'#AF7250', floor:'#5C3A34'},
  night:{s1:'#0B1428', s2:'#263E63', far:'#243855', mid:'#1A2A42', near:'#101B2C', wall:'#34486A', wall2:'#2A3B58', floor:'#1B2638'}
};
const COL = {sun:'#FFB43C', coral:'#FF8662', leaf:'#6CC47A', sky:'#6FB4F0', honey:'#FFD36B', paper:'#FBF3E4', ink:'#1E2A3A', wood:'#9A6B47', grey:'#8C97A6', shirt:'#FF8662'};
const SHIRTS = ['#FF8662','#FFB43C','#4FA3E0','#5DB573','#E8645A','#F2C14E'];

/* ---------- приведение к безопасному виду ---------- */
function text(s, n){
  if (typeof s !== 'string') return '';
  s = s.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\s+/g, ' ').trim().replace(/^[«"'„“]+|[»"'”]+$/g, '').replace(/!+/g, '.').trim();
  if (s.length > n){ const c = s.slice(0, n); s = c.slice(0, Math.max(c.lastIndexOf(' '), n - 14)).replace(/[,;:\s]+$/, '') + '…'; }
  return s;
}
function shape(o){
  if (!o || typeof o !== 'object') return null;
  const c = one(o.c, COLORS, 'sun'), N = v => num(v, -20, 120, 50);
  if (o.s === 'circle') return {s:'circle', x:N(o.x), y:N(o.y), r:num(o.r, 1, 60, 10), c};
  if (o.s === 'ellipse') return {s:'ellipse', x:N(o.x), y:N(o.y), rx:num(o.rx, 1, 60, 14), ry:num(o.ry, 1, 60, 8), c};
  if (o.s === 'rect') return {s:'rect', x:N(o.x), y:N(o.y), w:num(o.w, 1, 120, 20), h:num(o.h, 1, 120, 20), r:num(o.r, 0, 40, 2), c};
  if (o.s === 'poly' || o.s === 'line'){
    const p = (Array.isArray(o.p) ? o.p.flat() : []).slice(0, 40).map(N);
    if (p.length % 2) p.pop();
    if (p.length < (o.s === 'poly' ? 6 : 4)) return null;
    return o.s === 'poly' ? {s:'poly', p, c} : {s:'line', p, w:num(o.w, 1, 20, 4), c};
  }
  return null;
}
function clean(j){
  if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
  const s = {
    place: one(j.place, PLACES, 'road'), time: one(j.time, TIMES, 'day'), weather: one(j.weather, WEATHER, 'clear'),
    pose: one(j.pose, POSES, 'stand'), hold: one(j.hold, HOLD, 'none'), x: num(j.x, 25, 75, 46), friend: !!j.friend,
    props: (Array.isArray(j.props) ? j.props : []).map(p => typeof p === 'string' ? {n:p, x:80} : p).filter(p => p && PROPS.indexOf(p.n) >= 0).slice(0, 4).map(p => ({n:p.n, x:num(p.x, 4, 96, 80)})),
    line: text(j.line, 170)
  };
  if (j.draw && typeof j.draw === 'object'){
    const sh = (Array.isArray(j.draw.shapes) ? j.draw.shapes : []).slice(0, 16).map(shape).filter(Boolean);
    if (sh.length) s.draw = {shapes:sh, x:num(j.draw.x, 10, 90, 78), up:num(j.draw.up, 0, 380, 0), size:num(j.draw.size, 40, 190, 110), move:one(j.draw.move, MOVES, 'none')};
  }
  if (j.src === 'ai') s.src = 'ai';
  return s;
}

/* ---------- рисование ---------- */
const R = (x, y, w, h, c, r, a) => '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'"'+(r?' rx="'+r+'"':'')+(a||'')+'/>';
const C = (x, y, r, c, a) => '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"'+(a||'')+'/>';
const E = (x, y, rx, ry, c, a) => '<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+c+'"'+(a||'')+'/>';
const PT = (d, c, a) => '<path d="'+d+'" fill="'+c+'"'+(a||'')+'/>';
const LN = (d, c, w, a) => '<path d="'+d+'" fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"'+(a||'')+'/>';
const AT = (x, y, s, inner) => '<g transform="translate('+x+' '+y+')'+(s && s !== 1 ? ' scale('+s+')' : '')+'">'+inner+'</g>';
const MV = (cls, inner, st) => '<g class="'+cls+'"'+(st?' style="'+st+'"':'')+'>'+inner+'</g>';
const GY = 520;   // линия земли

/* предметы: начало координат — низ по центру */
function prop(n, P){
  const w = COL.wood, k = '#1E2A3A', pp = COL.paper;
  switch (n){
    case 'tree': return R(-7, -90, 14, 90, '#6B4A36', 3) + MV('lv-sway', C(0, -138, 50, COL.leaf) + C(-34, -108, 32, '#58AD69') + C(34, -112, 34, '#7FD08A'));
    case 'pine': return R(-6, -30, 12, 30, '#6B4A36', 2) + MV('lv-sway', PT('M-48 -26L0 -100L48 -26z', '#3E8A63') + PT('M-38 -72L0 -138L38 -72z', '#4B9C71') + PT('M-27 -114L0 -168L27 -114z', '#5DB083'));
    case 'bench': return R(-60, -34, 120, 9, w, 3) + R(-60, -66, 120, 9, w, 3) + R(-60, -52, 120, 7, '#855A3B', 3) + R(-50, -30, 7, 30, k) + R(43, -30, 7, 30, k);
    case 'lamp': return R(-3, -210, 6, 210, k, 3) + PT('M-20 -206L20 -206L12 -226L-12 -226z', k) + MV('lv-flick', E(0, -203, 16, 5, COL.honey));
    case 'plant': return PT('M-20 -34L20 -34L15 0L-15 0z', COL.coral) + MV('lv-sway', PT('M0 -34C-34 -48 -38 -84 -28 -98C-10 -86 0 -60 0 -34z', '#58AD69') + PT('M0 -34C32 -46 40 -76 32 -92C12 -82 2 -58 0 -34z', COL.leaf) + PT('M0 -34C-10 -70 0 -104 6 -112C16 -92 12 -58 0 -34z', '#7FD08A'));
    case 'desk': case 'table': return R(-74, -86, 148, 11, w, 3) + R(-64, -76, 9, 76, '#7B5236') + R(55, -76, 9, 76, '#7B5236');
    case 'laptop': return prop('table', P) + PT('M-30 -88L26 -88L34 -130L-22 -130z', k) + MV('lv-flick', PT('M-23 -93L22 -93L28 -125L-17 -125z', '#BFE0F7')) + R(-46, -90, 76, 4, COL.grey, 2);
    case 'bed': return R(-105, -40, 210, 26, w, 6) + R(-105, -78, 12, 78, '#7B5236', 4) + R(93, -50, 10, 50, '#7B5236', 4) + R(-92, -60, 186, 24, pp, 9) + R(-30, -64, 124, 30, COL.sky, 10) + R(-90, -74, 48, 20, '#fff', 9);
    case 'shelf': return R(-48, -170, 96, 170, '#7B5236', 4) + [0,1,2].map(i => R(-41, -162 + i*54, 82, 46, '#5B3C29') + [0,1,2,3,4].map(j => R(-37 + j*15, -156 + i*54 + (j*7+i*5)%12, 11, 40 - (j*7+i*5)%12, [COL.coral, COL.honey, COL.sky, COL.leaf, pp][(i*2+j)%5], 1)).join('')).join('');
    case 'sofa': return R(-86, -92, 172, 60, '#3E7E9E', 18) + R(-100, -62, 32, 54, '#4C90B2', 13) + R(68, -62, 32, 54, '#4C90B2', 13) + R(-74, -50, 148, 38, '#5BA3C6', 10) + R(-78, -10, 9, 10, k) + R(69, -10, 9, 10, k);
    case 'door': return R(-42, -178, 84, 178, '#5B3C29', 3) + R(-35, -171, 70, 171, COL.coral, 2) + R(-24, -156, 48, 56, '#E5714F', 2) + R(-24, -86, 48, 66, '#E5714F', 2) + C(24, -92, 5, COL.honey);
    case 'car': return PT('M-96 -26C-96 -52 -72 -56 -56 -58L-34 -88C-30 -93 28 -93 34 -88L56 -58C88 -56 98 -48 98 -26L98 -18L-96 -18z', COL.coral) + PT('M-44 -60L-28 -82L-3 -82L-3 -60z', '#CFE7F4') + PT('M4 -82L26 -82L44 -60L4 -60z', '#CFE7F4') + [-55, 56].map(x => AT(x, -17, 1, MV('lv-spin', C(0, 0, 18, k) + C(0, 0, 8, COL.grey) + R(-1.5, -8, 3, 16, k)))).join('');
    case 'bike': return [-42, 42].map(x => AT(x, -28, 1, MV('lv-spin', '<circle r="26" fill="none" stroke="'+k+'" stroke-width="5"/>' + LN('M-24 0H24M0 -24V24', COL.grey, 1.6)))).join('') + LN('M-42 -28L-14 -70L30 -70L0 -30L-42 -28M-14 -70L0 -30M30 -70L42 -28M30 -70L26 -88L40 -90M-22 -78L-6 -78', COL.coral, 6);
    case 'house': return R(-80, -110, 160, 110, pp, 2) + PT('M-98 -106L0 -176L98 -106z', COL.coral) + R(42, -164, 18, 36, '#C75F41') + MV('lv-smoke', C(51, -174, 8, '#fff', ' opacity=".6"')) + R(-54, -78, 40, 36, COL.honey, 2, ' class="lv-flick"') + LN('M-34 -78V-42M-54 -60H-14', w, 3) + R(16, -70, 38, 70, w, 2) + C(46, -34, 3, COL.honey);
    case 'box': return R(-30, -46, 60, 46, '#C99663', 2) + R(-5, -46, 10, 46, '#E5BC8B') + LN('M-30 -32H30', '#A87646', 2);
    case 'boxes': return AT(-22, 0, 1, prop('box', P)) + AT(38, 0, .8, prop('box', P)) + AT(-16, -46, .84, prop('box', P));
    case 'coins': return [0,1,2].map(i => { let s = ''; for (let j = 0; j <= 2 + i*2; j++) s += E(-34 + i*34, -5 - j*8, 16, 6, j % 2 ? COL.honey : '#E9A92F'); return MV('lv-grow', s, 'animation-delay:' + i*.35 + 's'); }).join('');
    case 'clock': return AT(0, -210, 1, C(0, 0, 32, k) + C(0, 0, 27, pp) + MV('lv-spin slow', LN('M0 0V-19', k, 3.5)) + LN('M0 0L11 6', COL.coral, 4) + C(0, 0, 3, k));
    case 'board': return R(-70, -200, 140, 96, w, 4) + R(-64, -194, 128, 84, pp, 2) + MV('lv-draw', LN('M-50 -124L-24 -146L0 -136L26 -166L50 -180', COL.coral, 5, ' pathLength="100"')) + LN('M-50 -174H-14M-50 -162H-26', COL.grey, 3);
    case 'ball': return MV('lv-bounce', C(0, -12, 11, '#D9EE5B') + LN('M-9 -18C-3 -14 -3 -8 -9 -5', '#fff', 2));
    case 'cat': return MV('lv-tail', LN('M24 -10C44 -14 42 -40 34 -46', '#E9A15A', 7)) + E(4, -20, 24, 20, '#E9A15A') + C(-14, -44, 16, '#E9A15A') + PT('M-28 -52L-27 -68L-16 -58zM-2 -52L-3 -68L-13 -58z', '#E9A15A') + C(-19, -45, 2, k) + C(-9, -45, 2, k);
    case 'dog': return MV('lv-tail', LN('M34 -42C46 -48 48 -60 46 -66', w, 7)) + R(-26, -52, 62, 28, w, 13) + R(-22, -30, 9, 30, w, 4) + R(22, -30, 9, 30, w, 4) + R(-46, -76, 34, 28, w, 11) + R(-56, -64, 18, 14, '#B58560', 6) + PT('M-20 -76L-12 -52L-24 -58z', '#6B4A36') + C(-36, -66, 2.4, k) + C(-55, -61, 3, k);
    case 'sign': return R(-4, -120, 8, 120, '#7B5236') + PT('M-44 -134L36 -134L54 -116L36 -98L-44 -98z', COL.honey);
    case 'flag': return R(-3, -190, 6, 190, pp, 3) + MV('lv-flag', PT('M3 -188C28 -200 48 -176 78 -188L78 -140C48 -128 28 -152 3 -140z', COL.coral));
    case 'suitcase': return R(-30, -66, 60, 58, COL.sky, 8) + LN('M-12 -66V-90H12V-66', k, 5) + LN('M-14 -58V-16M14 -58V-16', '#4B90CE', 4) + C(-20, -5, 5, k) + C(20, -5, 5, k);
    case 'monster': return MV('lv-wobble', PT('M-70 0C-78 -90 -52 -150 0 -150C52 -150 78 -90 70 0C54 -12 44 0 28 -2C14 -14 -8 -14 -22 -2C-40 2 -52 -12 -70 0z', '#5B6EA8') + PT('M-44 -126L-60 -164L-24 -146zM44 -126L60 -164L24 -146z', '#46568A') + C(-22, -92, 15, pp) + C(22, -92, 15, pp) + C(-18, -88, 6, k) + C(18, -88, 6, k) + LN('M-24 -48C-10 -62 12 -62 26 -48', k, 5));
    case 'broom': return LN('M0 -150L0 -40', w, 7) + PT('M-18 -42L18 -42L28 0L-28 0z', COL.honey) + LN('M-10 -30L-14 -4M0 -30V-4M10 -30L14 -4', '#C98F2B', 2.5);
    case 'bookpile': return [COL.coral, COL.sky, COL.honey, COL.leaf].map((c, i) => R(-34 + (i%2)*7, -15 - i*14, 62 - i*4, 13, c, 2) + R(-28 + (i%2)*7, -11 - i*14, 50 - i*4, 2, '#fff', 0, ' opacity=".5"')).join('');
    case 'mirror': return R(-34, -178, 68, 172, w, 30) + R(-27, -171, 54, 158, '#CFE7F4', 25) + LN('M-12 -140L8 -160M-12 -118L14 -144', '#fff', 4);
    case 'tent': return PT('M-90 0L0 -120L90 0z', COL.sun) + PT('M-24 0L0 -120L24 0z', '#7A3E1C') + LN('M0 -120V-134', k, 4);
  }
  return '';
}

function held(n){
  const k = '#1E2A3A';
  switch (n){
    case 'racket': return LN('M0 0L0 30', COL.wood, 6) + '<ellipse cx="0" cy="52" rx="17" ry="23" fill="rgba(255,255,255,.35)" stroke="' + COL.coral + '" stroke-width="5"/>' + LN('M-6 33V71M6 33V71M-15 44H15M-15 58H15', '#fff', 1.3);
    case 'phone': return R(-7, -8, 14, 26, k, 3) + R(-5, -5, 10, 19, '#BFE0F7', 1);
    case 'book': return PT('M-22 0L0 6L22 0L22 24L0 30L-22 24z', COL.coral) + PT('M-18 -1L0 4L18 -1L18 20L0 26L-18 20z', COL.paper) + LN('M0 4V26', COL.grey, 1.5);
    case 'cup': return R(-9, -4, 18, 20, COL.paper, 4) + LN('M9 2C17 2 17 12 9 12', COL.paper, 3.5) + MV('lv-steam', LN('M-3 -10C-7 -16 1 -18 -3 -25', '#fff', 2.5, ' opacity=".7"'));
    case 'bag': return LN('M-9 12C-9 -6 9 -6 9 12', k, 3.5) + R(-19, 10, 38, 42, COL.honey, 4);
    case 'box': return R(-28, -4, 56, 42, '#C99663', 2) + R(-5, -4, 10, 42, '#E5BC8B');
    case 'flower': return LN('M0 10V-28', COL.leaf, 4) + [0,72,144,216,288].map(a => '<circle cx="0" cy="-45" r="7" fill="' + COL.coral + '" transform="rotate(' + a + ' 0 -36)"/>').join('') + C(0, -36, 6, COL.honey);
    case 'dumbbell': return R(-24, 0, 48, 7, COL.grey, 3) + R(-32, -10, 11, 27, k, 3) + R(21, -10, 11, 27, k, 3);
    case 'letter': return R(-18, -4, 36, 25, COL.paper, 2) + LN('M-17 -2L0 11L17 -2', COL.coral, 2.5);
    case 'key': return '<circle cx="0" cy="8" r="8" fill="none" stroke="' + COL.honey + '" stroke-width="5"/>' + LN('M0 16V38M0 36H8M0 28H6', COL.honey, 5);
  }
  return '';
}

/* суставы: [от, до] в градусах; порядок: бедро, голень, бедро2, голень2, плечо, предплечье, плечо2 (передняя рука), предплечье2; наклон, скорость */
const POSE = {
  stand:  {a:[[4,4],[0,0],[-4,-4],[0,0],[12,9],[-8,-10],[-10,-14],[-12,-18]], l:0, t:2.4},
  walk:   {a:[[26,-26],[8,18],[-26,26],[18,8],[-28,24],[-18,-26],[24,-28],[-26,-18]], l:-3, t:.62, go:1},
  run:    {a:[[42,-48],[62,28],[-48,42],[28,62],[-52,40],[-84,-70],[40,-52],[-70,-84]], l:-11, t:.36, go:1},
  sit:    {a:[[-84,-84],[82,82],[-90,-90],[86,86],[-18,-22],[-40,-44],[-28,-34],[-46,-52]], l:-2, t:2.6, seat:1},
  phone:  {a:[[5,5],[0,0],[-6,-6],[2,2],[10,14],[-14,-18],[-38,-42],[-134,-128]], l:0, t:1.6},
  write:  {a:[[-84,-84],[82,82],[-90,-90],[86,86],[-38,-38],[-46,-44],[-42,-38],[-58,-46]], l:-7, t:.7, seat:1},
  read:   {a:[[-84,-84],[82,82],[-90,-90],[86,86],[-34,-36],[-70,-72],[-36,-38],[-72,-75]], l:-4, t:2.8, seat:1},
  lift:   {a:[[18,14],[-4,-2],[-18,-14],[6,3],[-120,-172],[-70,-6],[-120,-172],[-70,-6]], l:0, t:1.3},
  swing:  {a:[[24,18],[6,4],[-28,-36],[16,24],[34,18],[-30,-40],[72,-118],[-22,-8]], l:-6, t:.72},
  cook:   {a:[[4,4],[0,0],[-4,-4],[0,0],[-36,-40],[-52,-48],[-44,-30],[-46,-64]], l:-4, t:.8},
  carry:  {a:[[22,-22],[6,16],[-22,22],[16,6],[-46,-44],[-46,-48],[-48,-46],[-44,-46]], l:3, t:.76, go:1},
  cheer:  {a:[[10,16],[0,-6],[-10,-16],[0,6],[-158,-178],[-14,8],[158,178],[14,-8]], l:0, t:.5, hop:1},
  think:  {a:[[5,5],[0,0],[-6,-6],[2,2],[-30,-30],[-74,-74],[-52,-50],[-128,-122]], l:0, t:2},
  stretch:{a:[[24,22],[0,0],[-24,-22],[0,0],[-168,-150],[-8,-14],[168,150],[8,14]], l:-6, t:2.2, sway:1},
  talk:   {a:[[4,4],[0,0],[-6,-6],[2,2],[14,10],[-24,-34],[-46,-70],[-56,-24]], l:-2, t:.9},
  sleep:  {a:[[2,2],[0,0],[-3,-3],[0,0],[6,6],[0,0],[-6,-6],[0,0]], l:0, t:3, lie:1}
};
function person(o){
  const p = POSE[o.pose] || POSE.stand, skin = '#E9B48C', skin2 = '#D39C75', hair = o.hair || '#2C2230', legs = o.legs || '#2B3A55', legs2 = '#223049', sh = o.shirt, w = o.f ? 20 : 25;
  const T = 'animation-duration:' + p.t + 's';
  const j = (i, inner) => '<g class="lv-j" style="--a:' + p.a[i][0] + 'deg;--b:' + p.a[i][1] + 'deg;' + T + '">' + inner + '</g>';
  const limb = (i, L, c1, c2, w1, end, over) => j(i, LN('M0 0V' + L, c1, w1) + AT(0, L, 1, j(i + 1, LN('M0 0V' + (L - 3), c2, w1 - 1.5) + AT(0, L - 3, 1, end || '')))) + (over || '');
  const shoe = '<path d="M-7 -5h13c8 0 13 5 13 11H-7z" fill="' + COL.paper + '"/>';
  const hand = c => C(0, 0, 6, c);
  const head = o.f
    ? PT('M-19 -8C-32 10 -25 34 -31 58C-22 65 -9 63 -5 52C0 40 5 32 9 22C17 14 19 2 18 -8z', hair) + C(0, 0, 18, skin) + PT('M-20 2C-22 -26 16 -30 20 -4C10 -4 0 -8 -4 -14C-8 -6 -14 0 -20 2z', hair)
    : C(0, 0, 18, skin) + PT('M-19 2C-24 -24 14 -30 19 -5C8 -4 -2 -8 -6 -11C-8 -4 -12 2 -19 2z', hair);
  const face = o.pose === 'sleep' ? LN('M5 1H12', '#2C2230', 2) : C(9, -1, 2.1, '#2C2230') + (o.f ? LN('M9 -3L14 -6', '#2C2230', 1.8) : '') + LN(o.pose === 'cheer' ? 'M5 7C8 12 13 11 14 7' : 'M7 8C9 10 12 10 14 8', '#A85F48', 2.2);
  const front = o.hold && o.hold !== 'none' && o.hold !== 'box' ? '<g transform="rotate(' + (o.pose === 'swing' ? 0 : o.pose === 'phone' ? 170 : o.pose === 'lift' ? 0 : -((p.a[6][0] + p.a[7][0] + p.l))) + ')">' + held(o.hold) + '</g>' : '';
  const box = o.hold === 'box' ? AT(44, -56, 1, held('box')) : '';
  const body = '<g transform="rotate(' + (-p.l) + ')">' +
    AT(0, -72, 1, limb(4, 36, sh, skin2, 13, hand(skin2))) +
    (o.f ? '<path d="M-12 -72C-12 -84 12 -84 12 -72C15 -58 11 -46 9 -36C12 -24 15 -10 16 4H-16C-15 -10 -12 -24 -9 -36C-11 -46 -15 -58 -12 -72z" fill="' + sh + '" stroke="' + sh + '" stroke-width="8" stroke-linejoin="round"/>' : '<path d="M' + (-w + 7) + ' -70C' + (-w + 7) + ' -86 ' + (w - 7) + ' -86 ' + (w - 7) + ' -70L14 6H-14z" fill="' + sh + '" stroke="' + sh + '" stroke-width="8" stroke-linejoin="round"/>') +
    R(-5.5, -96, 11, 18, skin2, 5) + AT(2, -108, 1, MV('lv-nod', head + face)) + box +
    AT(0, -72, 1, limb(6, 36, sh, skin, 13, hand(skin) + front)) + '</g>';
  /* платье: половинка подола на каждой ноге, поэтому он шагает и садится вместе с ней */
  const skirt = i => o.f ? j(i, '<path d="M-15 -6H15L21 37H-21z" fill="' + sh + '" stroke="' + sh + '" stroke-width="6" stroke-linejoin="round"/>') : '';
  const inner = limb(0, 50, legs2, legs2, o.f ? 12 : 16, shoe, skirt(0)) + limb(2, 50, legs, legs, o.f ? 12 : 16, shoe, skirt(2)) + body;
  if (p.lie) return AT(-60, -78, 1, '<g transform="rotate(-78)">' + head + face + '</g>') + MV('lv-breathe', PT('M-40 -36C-36 -76 -8 -84 26 -76C58 -70 88 -60 96 -36z', COL.sky), 'animation-duration:3s') + MV('lv-bob', LN('M-30 -128h12l-12 14h12M-8 -152h16l-16 18h16', '#fff', 3.4, ' opacity=".75"'));
  const chair = p.seat ? R(-26, 8, 58, 9, COL.wood, 3) + R(-30, -52, 8, 68, COL.wood, 3) + R(-24, 14, 7, 85, '#7B5236') + R(22, 14, 7, 85, '#7B5236') : '';
  const bob = p.hop ? 'lv-hop' : p.go ? 'lv-step' : 'lv-breathe';
  return E(0, 3, 40, 6, '#000', ' opacity=".18"') + AT(0, -102, 1, chair + MV(bob, inner, T));
}

function skyline(P, seed, night){
  let s = '';
  for (let i = 0; i < 9; i++){
    const w = 34 + (seed >> i) % 22, h = 90 + ((seed >> (i + 3)) % 120), x = -12 + i * 47;
    s += R(x, GY - h, w, h + 10, P.mid);
    for (let r = 0; r < Math.floor(h / 26); r++) for (let c = 0; c < 2; c++) if (((seed >> ((r * 3 + c + i) % 17)) & 1)) s += R(x + 7 + c * 15, GY - h + 12 + r * 24, 8, 11, night ? COL.honey : P.far, 1, night ? ' class="lv-win" style="animation-delay:' + ((r * 5 + i * 3 + c) % 9) * .4 + 's"' : '');
  }
  return s;
}
const hills = P => PT('M-60 440C20 380 90 372 170 412S330 380 460 404V560H-60z', P.far) + PT('M-60 480C40 440 130 450 210 474S360 440 460 462V560H-60z', P.mid);

function backdrop(s, P, seed){
  const night = s.time === 'night', dusk = s.time === 'dusk', id = 'g' + seed + s.time;
  let b = '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + P.s1 + '"/><stop offset="1" stop-color="' + P.s2 + '"/></linearGradient></defs>';
  const skyBits = (x0, y0, w, h) => {
    let t = R(x0, y0, w, h, 'url(#' + id + ')');
    if (night) for (let i = 0; i < 26; i++) t += C(x0 + (hash(seed + 'x' + i) % 1000) / 1000 * w, y0 + (hash(seed + 'y' + i) % 1000) / 1000 * h * .6, 1 + (i % 3) * .6, '#F2EADB', ' class="lv-star" style="animation-delay:' + (i % 7) * .5 + 's"');
    const sx = x0 + w * (.18 + (seed % 48) / 100), sy = y0 + h * (dusk || s.time === 'dawn' ? .5 : .2);
    t += night ? AT(sx, sy, w > 200 ? 1 : .46, PT('M-8 -26A27 27 0 1 0 25 9A22 22 0 1 1 -8 -26z', '#F2EADB')) : MV('lv-bob', C(sx, sy, w > 200 ? 34 : 15, dusk ? '#FFB25C' : '#FFE08A'));
    return t;
  };
  if (INDOOR[s.place]){
    b += R(-60, -60, 510, 820, P.wall) + R(-60, 400, 510, GY - 400, P.wall2);
    if (s.place === 'stage') b += R(-60, -60, 510, 580, '#5A2B35') + [-40, 20, 80, 140, 200, 260, 320, 380].map(x => R(x, -60, 26, 580, '#6E3541')).join('') + PT('M120 -60L250 -60L330 520L40 520z', '#FFE9B8', ' opacity=".22" class="lv-flick"');
    else if (s.place === 'gym') b += R(-60, 210, 510, 10, P.wall2) + AT(330, GY, 1, R(-46, -96, 92, 8, '#1E2A3A') + R(-46, -50, 92, 8, '#1E2A3A') + [0,1,2].map(i => AT(-28 + i*28, -104, .5, held('dumbbell')) + AT(-28 + i*28, -58, .5, held('dumbbell'))).join('') + R(-46, -96, 6, 96, '#1E2A3A') + R(40, -96, 6, 96, '#1E2A3A'));
    else {
      const wx = 36, wy = 170, ww = s.place === 'cafe' ? 220 : 130, wh = 150;
      b += R(wx - 8, wy - 8, ww + 16, wh + 16, COL.paper, 4) + '<svg x="' + wx + '" y="' + wy + '" width="' + ww + '" height="' + wh + '" viewBox="0 0 ' + ww + ' ' + wh + '" overflow="hidden">' + skyBits(0, 0, ww, wh) + PT('M0 ' + (wh-26) + 'C30 ' + (wh-46) + ' 70 ' + (wh-14) + ' ' + ww + ' ' + (wh-36) + 'V' + wh + 'H0z', P.mid) + fall(s, ww, wh, 12) + '</svg>' + R(wx + ww/2 - 3, wy, 6, wh, COL.paper) + R(wx - 14, wy + wh + 6, ww + 28, 9, COL.paper, 3);
      if (s.place === 'cafe') b += [110, 250, 340].map(x => LN('M' + x + ' -60V70', '#1E2A3A', 3) + PT('M' + (x-22) + ' 94L' + (x+22) + ' 94L' + (x+9) + ' 66L' + (x-9) + ' 66z', COL.coral) + E(x, 95, 16, 5, COL.honey, ' class="lv-flick"')).join('');
      if (s.place === 'kitchen') b += R(196, 250, 200, 60, COL.wood, 4) + LN('M296 254V306', '#7B5236', 3) + AT(312, GY, 1, R(-92, -92, 190, 92, COL.paper, 3) + R(-98, -100, 202, 12, COL.wood, 3) + LN('M0 -84V-6', COL.grey, 2) + R(-22, -118, 50, 18, '#1E2A3A', 5) + LN('M28 -112H56', '#1E2A3A', 6) + MV('lv-steam', LN('M-6 -126C-14 -140 2 -146 -6 -160M12 -126C4 -140 20 -146 12 -160', '#fff', 4, ' opacity=".6"')));
      if (s.place === 'shop') b += AT(310, GY - 20, 1, prop('shelf', P)) ;
      if (s.place === 'room') b += R(230, 190, 62, 78, COL.wood, 2) + R(236, 196, 50, 66, P.s1) + PT('M236 262L254 226L266 244L276 232L286 262z', COL.leaf);
      if (s.place === 'office') b += R(224, 176, 116, 76, COL.paper, 3) + MV('lv-draw', LN('M238 236L262 214L284 222L324 190', COL.coral, 5, ' pathLength="100"'));
    }
    b += R(-60, GY - 8, 510, 8, 'rgba(0,0,0,.16)') + R(-60, GY, 510, 260, P.floor);
    return b;
  }
  b += skyBits(-60, -60, 510, 640);
  if (!night) b += [0,1].map(i => MV('lv-cloud', AT(0, 120 + i * 84, i ? .7 : 1, R(0, 0, 110, 24, '#fff', 12, ' opacity=".75"') + R(24, -16, 58, 30, '#fff', 15, ' opacity=".75"')), 'animation-duration:' + (46 + i*22) + 's;animation-delay:-' + (12 + (seed % 20) + i*30) + 's')).join('');
  if (s.place === 'sea') b += R(-60, 420, 510, 140, '#3C86B5') + [436, 462, 490].map((y, i) => MV('lv-wave', LN('M-80 ' + y + 'q20 -9 40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0', '#BFE0F0', 3, ' opacity=".7"'), 'animation-delay:-' + i + 's')).join('');
  else if (s.place === 'mountain') b += PT('M-60 520L70 230L170 420L270 190L450 520z', P.far) + PT('M70 230L42 292L66 280L84 296L98 284zM270 190L238 262L262 250L284 268L306 254z', '#fff') + PT('M-60 480C60 440 150 470 240 482S380 452 460 474V560H-60z', P.mid);
  else if (s.place === 'street') b += skyline(P, seed, night || dusk);
  else b += hills(P);
  if (s.place === 'home') b += AT(292, GY, 1.15, prop('house', P));
  const g = s.place === 'court' ? '#C8693F' : s.place === 'sea' ? '#E8CB94' : P.near;
  b += R(-60, GY, 510, 260, g);
  if (s.place === 'court') b += R(-60, GY + 26, 510, 5, '#fff', 0, ' opacity=".85"') + R(-60, GY + 104, 510, 7, '#fff', 0, ' opacity=".85"') + AT(330, GY, 1, R(-3, -76, 7, 76, '#1E2A3A') + LN('M0 -70H130M0 -56H130M0 -42H130M0 -28H130M0 -14H130M18 -70V0M36 -70V0M54 -70V0', '#fff', 1.6, ' opacity=".8"') + R(0, -76, 130, 8, '#fff'));
  if (s.place === 'street' || s.place === 'road') b += R(-60, GY + 20, 510, 74, 'rgba(0,0,0,.22)') + MV((POSE[s.pose] || {}).go ? 'lv-road' : '', [0,1,2,3,4,5,6].map(i => R(-60 + i*90, GY + 54, 46, 5, COL.honey, 2, ' opacity=".8"')).join(''));
  if (s.place === 'park') b += [-20, 60, 150, 250, 350].map((x, i) => LN('M' + x + ' ' + (GY + 34 + (i % 3) * 22) + 'l-4 -13m8 13l0 -16m8 16l5 -12', COL.leaf, 3, ' opacity=".55"')).join('');
  return b;
}
function fall(s, w, h, n){
  if (s.weather !== 'rain' && s.weather !== 'snow') return '';
  let t = '';
  for (let i = 0; i < n; i++){
    const x = (i * 61 + 17) % w, d = -(i * 37 % 100) / 100;
    t += '<g transform="translate(' + x + ' 0)"><g class="lv-' + s.weather + '" style="--h:' + h + 'px;animation-delay:' + (d * (s.weather === 'rain' ? 1.1 : 6)).toFixed(2) + 's">' + (s.weather === 'rain' ? LN('M0 -20L-4 0', '#DCEBF7', 2.2, ' opacity=".7"') : C(0, -8, 2.4 + i % 3, '#fff', ' opacity=".9"')) + '</g></g>';
  }
  return t;
}
function drawn(d){
  const c = o => COL[o.c] || COL.sun;
  const inner = d.shapes.map(o => o.s === 'circle' ? C(o.x, o.y, o.r, c(o)) : o.s === 'ellipse' ? E(o.x, o.y, o.rx, o.ry, c(o)) : o.s === 'rect' ? R(o.x, o.y, o.w, o.h, c(o), o.r)
    : o.s === 'poly' ? '<polygon points="' + o.p.join(' ') + '" fill="' + c(o) + '"/>' : '<polyline points="' + o.p.join(' ') + '" fill="none" stroke="' + c(o) + '" stroke-width="' + o.w + '" stroke-linecap="round" stroke-linejoin="round"/>').join('');
  const k = d.size / 100;
  return AT(d.x * 3.9, GY - d.up, 1, MV('lv-d-' + d.move, '<g transform="scale(' + k + ') translate(-50 -100)">' + inner + '</g>'));
}
let uidN = 0;
function svg(spec, o){
  o = o || {};
  const s = clean(spec) || clean({}); if (spec && spec.fall) s.fall = 1;
  const seed = hash(JSON.stringify(s)), P = PAL[s.time], p = POSE[s.pose], f = (o.gender || (H.D && H.D.gender)) === 'f';
  const shirt = SHIRTS[hash(o.key || s.line || s.place) % SHIRTS.length];
  let hold = s.hold;
  if (hold === 'none') hold = {swing:'racket', phone:'phone', read:'book', lift:'dumbbell', carry:'box'}[s.pose] || 'none';
  if (/write|cook|sleep/.test(s.pose) || s.pose === 'swing' && hold !== 'racket' || s.pose === 'lift' && hold !== 'dumbbell' || s.pose === 'read' && hold !== 'book' || s.pose === 'phone' && hold !== 'phone') hold = {swing:'racket', lift:'dumbbell', read:'book', phone:'phone'}[s.pose] || 'none';
  const props = s.props.filter(q => !(s.place === 'home' && q.n === 'house'));
  if (p.lie && !props.some(q => q.n === 'bed')) props.unshift({n:'bed', x:s.x});
  if (p.lie) props.forEach(q => { if (q.n === 'bed') q.x = s.x; });
  if (s.pose === 'write' && !props.some(q => /desk|table|laptop/.test(q.n))) props.push({n:'laptop', x:s.x + 22});
  if (s.pose === 'swing' && !props.some(q => q.n === 'ball')) props.push({n:'ball', x:82});
  /* предметы не лезут на человека */
  const NEAR = {laptop:1, desk:1, table:1, bed:1, ball:1, clock:1, board:1};
  props.forEach(q => { if (!NEAR[q.n] && Math.abs(q.x - s.x) < 24) q.x = q.x >= s.x ? Math.min(94, s.x + 32) : Math.max(6, s.x - 32); if (p.seat && /laptop|desk|table/.test(q.n)) q.x = s.x + 22; });
  const wall = {clock:1, board:1, mirror:1, shelf:1, door:1, lamp:1, tree:1, pine:1, house:1, flag:1};
  const P1 = q => AT((q.x * 3.9).toFixed(1), GY + (wall[q.n] ? 0 : 10), q.n === 'monster' && s.fall ? 1.1 : 1, q.n === 'monster' && s.fall ? MV('lv-fall', prop(q.n, P)) : prop(q.n, P));
  const go = p.go && !INDOOR[s.place];
  let m = backdrop(s, P, seed);
  m += props.filter(q => wall[q.n]).map(P1).join('');
  if (go) m += MV('lv-pass', [0, 1, 2].map(i => AT(-20 + i * 390, GY + 6, .8, prop(s.place === 'street' ? 'lamp' : s.place === 'mountain' ? 'pine' : 'tree', P))).join(''));
  const deep = props.filter(q => !wall[q.n]), under = deep.filter(q => q.n === 'bed'), rest = deep.filter(q => q.n !== 'bed');
  m += under.map(P1).join('');
  if (s.draw) m += drawn(s.draw);
  if (s.friend) m += AT((s.x > 50 ? s.x - 34 : s.x + 34) * 3.9, GY + 14, s.x > 50 ? 1.12 : 1.12, '<g transform="scale(' + (s.x > 50 ? 1 : -1) + ' 1)">' + person({pose: p.seat || p.lie ? 'sit' : p.go ? 'stand' : 'talk', shirt:COL.sky, f:!f, hair:'#5A3626', legs:'#4A3B4F'}) + '</g>');
  m += AT(s.x * 3.9, GY + (p.lie ? 10 : 16), p.lie ? 1 : 1.18, person({pose:s.pose, hold, shirt, f}));
  m += rest.map(P1).join('');
  if (!INDOOR[s.place]) m += fall(s, 390, 700, 30);
  if (s.weather === 'wind' && !INDOOR[s.place]) m += [150, 230, 320].map((y, i) => MV('lv-gust', LN('M0 ' + y + 'c40 -14 70 12 110 0s40 -20 24 -26', '#fff', 3, ' opacity=".5"'), 'animation-delay:' + i * 1.1 + 's')).join('');
  if (s.time === 'night' && INDOOR[s.place]) m += '<rect x="-60" y="-60" width="510" height="820" fill="#0A1230" opacity=".18"/>';
  const vb = o.crop ? '0 250 390 290' : '0 0 390 700';
  return '<svg class="lv-svg' + (go ? ' lv-go' : '') + '" viewBox="' + vb + '" preserveAspectRatio="xMidYMid slice" aria-hidden="true" data-n="' + (++uidN) + '">' + m + '</svg>';
}
/* финал: дом, где каждое сдержанное слово зажигает окно */
function cityFinale(total, kept){
  const P = PAL.night, cols = 5, rows = Math.ceil(total / cols);
  let m = backdrop({place:'street', time:'night', weather:'clear', pose:'stand'}, P, 90417);
  const x = 88, w = 214, h = rows * 47 + 34, y = GY - h;
  m += R(x, y, w, h, '#33466A', 4) + R(x - 8, y - 12, w + 16, 14, '#46608E', 3);
  for (let i = 0; i < total; i++){
    const cx = x + 17 + (i % cols) * 38, cy = y + 18 + Math.floor(i / cols) * 47, on = kept.indexOf(i + 1);
    m += R(cx, cy, 27, 31, '#1C2A44', 2);
    if (on >= 0) m += R(cx, cy, 27, 31, COL.honey, 2, ' class="lv-lit" style="animation-delay:' + (.7 + on * Math.min(.3, 4 / kept.length)).toFixed(2) + 's"');
  }
  m += AT(330, GY + 16, .74, person({pose:'stand', shirt:SHIRTS[0], f:H.D && H.D.gender === 'f'}));
  return '<svg class="lv-svg" viewBox="0 0 390 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + m + '</svg>';
}

/* ---------- сцена без ИИ: по словам обещания ---------- */
const RULES = [
  [/тенни|ракет|корт/i, {place:'court', pose:'swing', hold:'racket'}],
  [/пробеж|бегать|бег(?![а-яё])|бежа|пробежал/i, {place:'park', pose:'run', time:'dawn'}],
  [/зал(?![а-яё])|трениров|отжим|присед|гантел|спорт|упражн|планк/i, {place:'gym', pose:'lift', hold:'dumbbell'}],
  [/растяж|йог|заряд|размин/i, {place:'room', pose:'stretch', time:'dawn', props:[{n:'plant', x:84}]}],
  [/прогул|пешком|пройти|шаг(ов|и)(?![а-яё])|погуля/i, {place:'park', pose:'walk', props:[{n:'bench', x:84}]}],
  [/позвон|звон[оки]|созвон|набрать/i, {place:'street', pose:'phone', hold:'phone', time:'dusk'}],
  [/встре[чт]|разговор|поговор|обсуд|девуш|друз|друг|мам|пап|родител|семь/i, {place:'cafe', pose:'talk', friend:true, props:[{n:'plant', x:92}]}],
  [/(^|[^с])чита|чтени|книг|страниц/i, {place:'room', pose:'read', hold:'book', time:'night', props:[{n:'lamp', x:14}, {n:'bookpile', x:84}]}],
  [/уборк|убрать|разобрать|помыть|порядок|выбросить|постир/i, {place:'room', pose:'carry', hold:'box', props:[{n:'broom', x:12}, {n:'boxes', x:84}]}],
  [/готов[иь]т?ь?(?![а-яё])|приготов|завтрак|обед|ужин|еда|свар/i, {place:'kitchen', pose:'cook'}],
  [/деньг|денег|доход|трат|расход|счёт|счет|долг|накоп|отлож|бюджет|оплат/i, {place:'office', pose:'think', props:[{n:'coins', x:84}]}],
  [/купи|магазин|заказ/i, {place:'shop', pose:'walk', hold:'bag'}],
  [/лечь|спать|сон(?![а-яё])|отбой|высп/i, {place:'room', pose:'sleep', time:'night', props:[{n:'plant', x:92}]}],
  [/встать|проснут|подъём|подъем/i, {place:'room', pose:'stretch', time:'dawn', props:[{n:'bed', x:80}]}],
  [/снять|ролик|видео|запис|выступ/i, {place:'stage', pose:'talk'}],
  [/плават|басс?ейн|море/i, {place:'sea', pose:'stretch'}],
  [/медит|без телефон|без экран|тишин|отдох|отдых/i, {place:'sea', pose:'sit', time:'dusk'}],
  [/напис|план|задач|сделать|работ|проект|бизнес|дело|открыть|отправ|сайт|учи|урок|курс|язык|минут/i, {place:'office', pose:'write', props:[{n:'plant', x:8}]}]
];
function offline(d, k){
  const t = String((d && d.promise) || ''), h = hash(k + t), r = RULES.find(x => x[0].test(t));
  const base = r ? r[1] : [{place:'road', pose:'walk'}, {place:'mountain', pose:'walk'}, {place:'park', pose:'cheer'}, {place:'street', pose:'walk', time:'dusk'}][h % 4];
  const mon = +String(k).split('-')[1];
  const s = Object.assign({time: TIMES[[1, 1, 2, 0, 3][h % 5]], x: 40 + h % 14}, base);
  s.weather = (mon === 12 || mon <= 2) && h % 3 === 0 ? 'snow' : (mon >= 9 && mon <= 11 || mon >= 3 && mon <= 4) && h % 3 === 0 ? 'rain' : 'clear';
  s.line = text(t, 84);
  return clean(s);
}
const bossScene = b => Object.assign(clean({place:'road', time:'dusk', pose:'cheer', x:30, props:[{n:'monster', x:74}], line:b.title}), {fall:1});

/* ---------- ИИ: рисует сцены ---------- */
function jsonFrom(t){ if (!t) return null; t = String(t); const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a < 0 || b <= a) return null; try { return JSON.parse(t.slice(a, b + 1)); } catch(e){ return null; } }
const genderLine = () => G('Это мужчина, о нём в мужском роде.', 'Это женщина, о ней в женском роде.', 'Род не указан: пиши без рода.');
function avoidBad(t, src){
  const a = (H.D && Array.isArray(H.D.avoid)) ? H.D.avoid : [];
  return a.some(w => { w = String(w).trim().toLowerCase(); return w && String(t).toLowerCase().indexOf(w) >= 0 && String(src || '').toLowerCase().indexOf(w) < 0; });
}
function scenePrompt(list){
  const system = 'Ты художник-мультипликатор. Для каждого сдержанного обещания человека придумываешь одну живую сцену в простой плоской графике: маленький герой делает именно это дело. ' + genderLine() + ' ' +
    'Картинку нарисует приложение, ты отдаёшь описание сцены в JSON.\n' +
    'Холст 390 на 520 до линии земли. Поля сцены:\n' +
    'place: ' + PLACES.join(', ') + '\ntime: ' + TIMES.join(', ') + '\nweather: ' + WEATHER.join(', ') + '\npose: ' + POSES.join(', ') + '\nhold (в руке): ' + HOLD.join(', ') +
    '\nx: где стоит герой, 25–75. friend: true, если в деле участвует другой человек.' +
    '\nprops: до 3 предметов {"n":имя,"x":4–96}. Имена: ' + PROPS.join(', ') +
    '\ndraw: одна вещь, которую ты рисуешь сам с нуля, самая узнаваемая деталь именно этого дела, которой нет в списке предметов. Квадрат 100 на 100, y растёт вниз, низ вещи на y=100. ' +
    '{"x":10–90,"up":высота над землёй 0–380,"size":40–190,"move":"' + MOVES.join('|') + '","shapes":[до 14 фигур по порядку от дальней к ближней]}. ' +
    'Фигуры: {"s":"circle","x","y","r","c"}, {"s":"ellipse","x","y","rx","ry","c"}, {"s":"rect","x","y","w","h","r","c"}, {"s":"poly","p":[x1,y1,x2,y2,…],"c"}, {"s":"line","p":[…],"w","c"}. Цвета c: ' + COLORS.join(', ') + '.' +
    '\nline: титр до 9 слов, живой, с конкретной деталью из слов человека. Без пафоса, без похвалы, без восклицательных знаков, эмодзи и тире. Ничего не выдумывай о людях, суммах и местах.\n' +
    'Правила: draw не должна закрывать героя (расстояние по x не меньше 28) и не должна повторять то, что уже есть в props. Соседние сцены делай разными по месту, времени суток и позе. Если точного места нет, выбери близкое по смыслу.';
  const user = 'Сдержанные обещания:\n' + list.map(x => JSON.stringify({k:x.k, promise:String(x.d.promise || '').slice(0, 160), voice:x.d.proof && x.d.proof.type === 'voice' ? String(x.d.proof.text || '').slice(0, 400) : ''})).join('\n') +
    '\n\nОтветь только JSON без markdown: {"scenes":{"' + list[0].k + '":{"place":"…","time":"…","weather":"…","pose":"…","hold":"…","x":46,"friend":false,"props":[],"draw":{…},"line":"…"}}}';
  return {system, user, maxTokens: 3500 + 900 * list.length, effort:'low'};
}
function parseScenes(t, list){
  const j = jsonFrom(t), out = {}; if (!j || !j.scenes || typeof j.scenes !== 'object') return out;
  list.forEach(x => {
    const raw = j.scenes[x.k]; if (!raw || PLACES.indexOf(raw.place) < 0) return;
    const s = clean(raw); if (!s) return;
    if (!s.line || avoidBad(s.line, x.d.promise + ' ' + ((x.d.proof && x.d.proof.text) || ''))) s.line = text(String(x.d.promise || ''), 84);
    s.src = 'ai'; out[x.k] = s;
  });
  return out;
}
const isKept = d => d && d.kept === true && d.promise;
let drawing = null; const tried = {};
/* дорисовать дни, у которых сцена ещё черновая; не чаще двух попыток на день */
function drawMissing(keys){
  const D = H.D; if (!D || !H.ask || !H.hasAI || !H.hasAI()) return Promise.resolve(false);
  if (drawing) return drawing.then(() => drawMissing(keys));
  const all = (keys || Object.keys(D.days).sort().reverse()).filter(k => isKept(D.days[k]) && !(D.days[k].scene && D.days[k].scene.src === 'ai') && (tried[k] || 0) < 2).slice(0, 5);
  if (!all.length) return Promise.resolve(false);
  all.forEach(k => { tried[k] = (tried[k] || 0) + 1; });
  const list = all.map(k => ({k, d:D.days[k]})), p = scenePrompt(list);
  drawing = Promise.resolve(H.ask(p.system, p.user, p.maxTokens, p.effort)).then(t => {
    const got = parseScenes(t, list), n = Object.keys(got);
    n.forEach(k => { if (D.days[k]) D.days[k].scene = got[k]; });
    if (n.length){ H.save && H.save(); H.drawn && H.drawn(n); }
    return n.length > 0;
  }).catch(() => false).then(r => { drawing = null; return r; });
  return drawing;
}
function sceneOf(k){
  const d = H.D.days[k]; if (!d) return null;
  if (!d.scene || !clean(d.scene)) d.scene = offline(d, k);
  return d.scene;
}
function ensureDay(k, now){ const d = H.D.days[k]; if (!isKept(d)) return; if (!d.scene || d.scene.src !== 'ai') d.scene = offline(d, k); H.save && H.save(); if (now) drawMissing([k]); }

/* ---------- месяц ---------- */
const mk = k => String(k).slice(0, 7);
/* m — месяц «2026-12» или целый год «2026» */
const isYear = m => String(m).length === 4;
const monthDays = m => Object.keys(H.D.days).filter(k => k.startsWith(m) && isKept(H.D.days[k])).sort();
const monthKeys = () => Array.from(new Set(Object.keys(H.D.days).filter(k => isKept(H.D.days[k])).map(mk))).sort().reverse();
const mName = m => isYear(m) ? m + ' год' : MON[+m.slice(5) - 1];
function choose(ks, max){
  if (ks.length <= max) return ks;
  const must = new Set([ks[0], ks[ks.length - 1]]);
  ks.filter(k => H.D.days[k].proof).slice(-Math.floor(max / 2)).forEach(k => must.add(k));
  for (let i = 0; must.size < max && i < max * 3; i++) must.add(ks[Math.floor(i * ks.length / (max * 3))]);
  return Array.from(must).sort().slice(0, max);
}
const bossesOf = m => (H.D.bossLog || []).filter(b => b && b.won && String(b.won).startsWith(m));
function monthSig(m){ return hash(monthDays(m).map(k => { const s = H.D.days[k].scene; return k + (s && s.src === 'ai' ? 'a' : ''); }).join() + '|' + bossesOf(m).map(b => b.title).join()).toString(36); }
function offlineMovie(m){
  const n = monthDays(m).length, h = hash(m + n);
  if (isYear(m)) return {title:'Мой ' + m, open: H.D.word && H.D.word[m] ? 'Слово, с которого всё началось: ' + text(H.D.word[m], 120) : 'Первое сдержанное слово: ' + human(monthDays(m)[0]).replace(' ', '\u00a0') + '.', end:'Каждое окно зажжено одним сдержанным словом.', src:'off'};
  return {title: [cap1(mName(m)) + ', который был', 'Мой ' + mName(m), 'Не на словах'][h % 3],
    open: 'Не мечта, а то, что сделано. ' + n + ' ' + plural(n, 'обещание', 'обещания', 'обещаний') + ' себе.', end: ['Каждое окно зажжено одним сдержанным словом.', 'Столько света из маленьких дел.'][h % 2], src:'off'};
}
async function script(m){
  const D = H.D, sig = monthSig(m); D.movies = D.movies && typeof D.movies === 'object' && !Array.isArray(D.movies) ? D.movies : {};
  const cur = D.movies[m]; if (cur && cur.sig === sig && cur.src === 'ai') return cur;
  if (!H.hasAI || !H.hasAI()) return offlineMovie(m);
  const ks = monthDays(m);
  const sys = 'Ты сценарист короткого документального мультфильма о ' + (isYear(m) ? 'годе' : 'месяце') + ' одного человека. ' + genderLine() + ' Пишешь титры по-русски, просто и точно, как закадровый голос хорошего фильма. Найди в этих делах сюжет: с чего началось, что менялось, к чему пришло. Только факты из списка. Без пафоса, похвалы, клише, восклицательных знаков, эмодзи, кавычек и тире.';
  const usr = (isYear(m) ? 'Год: ' + m : 'Месяц: ' + mName(m)) + '. Сдержано: ' + ks.length + '.' + (bossesOf(m).length ? ' Побеждены большие отложенные дела: ' + bossesOf(m).map(b => b.title).join('; ') + '.' : '') + (D.month && D.month.promise ? ' Цель на 30 дней: ' + String(D.month.promise).slice(0, 160) + '.' : '') +
    '\nДни:\n' + choose(ks, 60).map(k => human(k) + ': ' + String(D.days[k].promise).slice(0, 110) + (D.days[k].proof && D.days[k].proof.text ? ' (сказано вечером: ' + String(D.days[k].proof.text).slice(0, 160) + ')' : '')).join('\n') +
    '\n\nОтветь только JSON: {"title":"2–4 слова","open":"открывающая фраза до 14 слов","turn":"фраза на середину фильма до 12 слов, что изменилось","end":"последняя фраза до 14 слов поверх дома, где каждое сдержанное слово зажгло окно"}';
  let j = null; try { j = jsonFrom(await H.ask(sys, usr, 1500, 'low')); } catch(e){}
  const f = offlineMovie(m), src = ks.map(k => D.days[k].promise + ' ' + ((D.days[k].proof && D.days[k].proof.text) || '')).join(' ');
  if (!j || !text(j.title, 40) || avoidBad([j.title, j.open, j.turn, j.end].join(' '), src)) return cur || f;
  const r = {sig, title:text(j.title, 40), open:text(j.open, 130) || f.open, turn:text(j.turn, 120), end:text(j.end, 130) || f.end, src:'ai'};
  D.movies[m] = r; H.save && H.save();
  return r;
}

/* финал года: окно на каждый день от первого слова до 31 декабря; длинный год — 12 колонок по месяцам */
function yearFinale(y, ks){
  const day = k => { const p = k.split('-').map(Number); return Date.UTC(p[0], p[1] - 1, p[2]) / 864e5; };
  const last = day(y + '-12-31'), a = day(ks[0]), span = last - a + 1;
  let m;
  if (span <= 35) m = cityFinale(span, ks.map(k => day(k) - a + 1));
  else {
    const P = PAL.night, x = 72, y0 = GY - 416;
    m = backdrop({place:'street', time:'night', weather:'clear', pose:'stand'}, P, 90417) + R(x, y0, 246, 416, '#33466A', 4) + R(x - 8, y0 - 12, 262, 14, '#46608E', 3);
    const on = new Map(ks.map((k, i) => [k.slice(5), i]));
    for (let c = 0; c < 12; c++) for (let r = 0; r < new Date(+y, c + 1, 0).getDate(); r++){
      const X = x + 10 + c * 19, Y = y0 + 12 + r * 12.8, i = on.get(String(c + 1).padStart(2, '0') + '-' + String(r + 1).padStart(2, '0'));
      m += R(X, Y, 14, 9, '#1C2A44', 1); if (i != null) m += R(X, Y, 14, 9, COL.honey, 1, ' class="lv-lit" style="animation-delay:' + (.7 + i * Math.min(.3, 4 / ks.length)).toFixed(2) + 's"');
    }
    m = '<svg class="lv-svg" viewBox="0 0 390 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + m + AT(344, GY + 16, .74, person({pose:'cheer', shirt:SHIRTS[0], f:H.D.gender === 'f'})) + '</svg>';
  }
  const col = ['#FFD466','#FF7A5C','#7CC8FF','#FFF3BF','#5CCB86'];
  const fw = [[62, 150, 1, 1.4], [330, 120, .8, 2.3], [196, 84, 1.1, 3.1], [340, 236, .7, 4], [40, 262, .7, 3.6]].map((q, n) => '<g transform="translate(' + q[0] + ' ' + q[1] + ') scale(' + q[2] + ')"><g class="lv-fw" style="animation-delay:' + q[3] + 's">' + [0,1].map(r => Array.from({length:12}, (_, i) => '<g transform="rotate(' + (i * 30 + r * 15) + ')">' + R(-2, r ? -32 : -58, 4, 13, col[(i % 2 + r * 2 + n) % 5], 2) + '</g>').join('')).join('') + '</g></g>').join('');
  return m.replace(/<\/svg>$/, fw + '</svg>');
}

function monthCard(m){
  const ks = monthDays(m); if (!ks.length) return '';
  const last = ks[ks.length - 1], s = sceneOf(last), n = ks.length;
  return '<div class="card lv-card" style="--sc:var(--honey)"><button type="button" class="lv-prev" data-a="lvWatch" data-v="' + m + '" aria-label="Смотреть фильм месяца">' + svg(s, {crop:1, key:last}) +
    '<span class="lv-play"><svg viewBox="0 0 16 16"><path d="M4 2.5v11l9-5.5z"/></svg></span></button>' +
    '<h2>' + esc(cap1(mName(m))) + ': ' + n + ' ' + plural(n, 'сцена', 'сцены', 'сцен') + '</h2><p>' + (n < 3 ? 'Каждое сдержанное слово добавляет сцену. ' : 'Мультфильм о том, что ты делаешь на самом деле. ') + 'Последняя: ' + esc(human(last)) + '.</p></div>';
}
const dayScene = k => { const s = sceneOf(k); return '<div class="lv-today" data-scene="' + esc(k) + '">' + svg(s, {crop:1, key:k}) + '</div>'; };

/* ---------- показ ---------- */
let P0 = null;
function stop(){ if (P0){ const p = P0; P0 = null; p(); } }
async function watch(m, box){
  stop();
  const D = H.D, all = monthDays(m); if (!all.length) return;
  let dead = false, tok = 0, i = -1; const timers = new Set();
  const later = (f, ms) => { const t = setTimeout(() => { timers.delete(t); if (!dead) f(); }, ms); timers.add(t); };
  return new Promise(resolve => {
    const root = document.createElement('div'); root.className = 'lv' + (reduced() ? ' lv-still' : '');
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', isYear(m) ? 'Фильм года' : 'Фильм месяца');
    root.innerHTML = '<div class="lv-stage"></div><div class="lv-prog"></div><button type="button" class="lv-x" aria-label="Закрыть фильм"><svg viewBox="0 0 20 20"><path d="M5 5l10 10M15 5L5 15"/></svg></button><div class="lv-wait"><p>Дорисовываю новые сцены</p><i><b></b></i></div>';
    box.innerHTML = ''; box.appendChild(root);
    const stage = root.querySelector('.lv-stage'), prog = root.querySelector('.lv-prog');
    const end = () => { if (dead) return; dead = true; P0 = null; timers.forEach(clearTimeout); try { H.stopVoice && H.stopVoice(); H.audio && H.audio.setMusic && H.audio.setMusic(false); } catch(e){} root.remove(); resolve(); };
    P0 = end;
    let scenes = [];
    root.addEventListener('click', e => { e.stopPropagation(); if (e.target.closest('.lv-x')) return end(); if (scenes.length){ H.haptic && H.haptic('light'); next(); } });
    const yr = isYear(m), picked = choose(all, yr ? 8 : 10);
    const prep = (async () => { const miss = picked.filter(k => !(D.days[k].scene && D.days[k].scene.src === 'ai')); if (miss.length) await drawMissing(miss); return script(m); })();
    Promise.race([prep, new Promise(r => later(() => r(null), 25000))]).then(async mv => {
      if (dead) return;
      mv = mv || (D.movies && D.movies[m]) || offlineMovie(m);
      const photo = {};
      await Promise.all(picked.map(async k => { const p = D.days[k].proof; if (p && p.type === 'photo' && H.fileUrl) photo[k] = await H.fileUrl(p.file).catch(() => ''); }));
      if (dead) return;
      scenes = [{t:'open'}]; if (yr) scenes.push({t:'num'});
      const facts = yr && window.Plus ? Plus.yearFacts(m) : [];
      picked.forEach((k, n) => { if (mv.turn && picked.length >= 4 && n === Math.ceil(picked.length / 2)) scenes.push({t:'turn', k}); scenes.push({t:'day', k}); });
      if (facts.length) scenes.push({t:'facts'});
      bossesOf(m).slice(yr ? -3 : -2).forEach(b => scenes.push({t:'boss', b}));
      scenes.push({t:'end'});
      prog.innerHTML = scenes.map(() => '<i><b></b></i>').join('');
      root.classList.add('lv-on');
      try { H.audio.setMusic(true); H.audio.setMood && H.audio.setMood('day'); } catch(e){}
      const [yy, mm] = m.split('-').map(Number), total = new Date(yy, mm, 0).getDate();
      const cap = (small, big, cls) => '<div class="lv-cap ' + (cls || '') + '">' + (small ? '<small>' + esc(small) + '</small>' : '') + '<p class="' + (String(big).length > 60 ? 'long' : '') + '">' + esc(big) + '</p></div>';
      const draw = s => {
        if (s.t === 'open') return {d:4600, h: svg({place:'road', time:'dawn', pose:'walk', x:46}, {key:'open'}) + '<div class="lv-tt"><small>' + esc(yr ? 'итоги года' : mName(m) + ' ' + yy) + '</small><h1>' + esc(mv.title) + '</h1><p>' + esc(mv.open) + '</p></div>'};
        if (s.t === 'turn') return {d:4200, h: svg({place:'mountain', time:'dusk', pose:'walk', x:44, weather:'wind'}, {key:'turn'}) + '<div class="lv-tt"><h1 class="s">' + esc(mv.turn) + '</h1></div>'};
        if (s.t === 'boss') return {d:5200, h: svg(bossScene(s.b), {key:'boss'}) + cap('Босс повержен · ' + human(s.b.won), s.b.title)};
        const num = (n, t, i) => '<div style="--i:' + i + '"><b' + (String(n).length > 6 ? ' class="s"' : '') + '>' + esc(n) + '</b><span>' + esc(t) + '</span></div>';
        if (s.t === 'num') return {d:4400, h:'<div class="lv-num one">' + num(all.length, plural(all.length, 'слово, данное себе и сдержанное', 'слова, данных себе и сдержанных', 'слов, данных себе и сдержанных'), 0) + '</div>'};
        if (s.t === 'facts') return {d:3400 + facts.length * 1100, h:'<div class="lv-num">' + facts.map((q, i) => num(q[0], q[1], i)).join('') + '</div>'};
        if (s.t === 'end' && yr) return {d:10000, h: yearFinale(m, all) + '<div class="lv-tt lv-end"><h1>' + (+m + 1) + ', привет</h1><p>' + esc(mv.end) + '</p></div>'};
        if (s.t === 'end') return {d:8500, h: cityFinale(total, all.map(k => +k.slice(8))) + '<div class="lv-tt lv-end"><h1>' + all.length + ' из ' + total + '</h1><p>' + esc(mv.end) + '</p></div>'};
        const d = D.days[s.k], v = d.proof && d.proof.type === 'voice' ? d.proof : null, sc = sceneOf(s.k);
        return {d: photo[s.k] ? 6600 : 5400, v, h: svg(sc, {key:s.k}) + (photo[s.k] ? '<div class="lv-pic"><img src="' + esc(photo[s.k]) + '" alt=""></div>' : '') + cap(human(s.k) + (v ? ' · твой голос' : ''), v && v.text ? text(v.text, 200) : (sc.line && !/…$/.test(sc.line) ? sc.line : d.promise))};
      };
      next = () => {
        i++; const my = ++tok; if (i >= scenes.length) return end();
        try { H.stopVoice && H.stopVoice(); } catch(e){}
        const q = draw(scenes[i]), el = document.createElement('div'); el.className = 'lv-sc' + (i % 2 ? ' lv-r' : ''); el.style.setProperty('--dur', (q.d + 900) + 'ms'); el.innerHTML = q.h;
        const old = stage.lastElementChild; stage.appendChild(el); if (old) later(() => old.remove(), 720);
        prog.querySelectorAll('i').forEach((b, j) => { b.className = j < i ? 'done' : j === i ? 'cur' : ''; if (j === i) b.style.setProperty('--dur', q.d + 'ms'); });
        let min = false, said = !q.v; const go = () => { if (my === tok && min && said) next(); };
        later(() => { min = true; go(); }, q.d);
        if (q.v && H.playVoice){ later(() => { if (my !== tok) return; try { H.audio.duck && H.audio.duck((+q.v.dur || 5) + 1); } catch(e){} H.playVoice(q.v.file).then(() => { if (my === tok) later(() => { said = true; go(); }, 400); }); }, 700); later(() => { said = true; go(); }, 24000); } else said = true;
      };
      next();
    });
    let next = () => {};
  });
}
function init(h){ H = h; return window.Live; }
window.Live = {init, person, svg, clean, offline, ensureDay, drawMissing, monthKeys, monthDays, monthCard, dayScene, watch, stop, scenePrompt, parseScenes, cityFinale, bossScene, isKept, PLACES, POSES, PROPS, HOLD, _script:script};
})();
