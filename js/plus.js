/* Мечта 8: карта денег, копия данных, итоги года.
   API: Plus.init(H) → действия для m4.js; Plus.moneyCard(), Plus.backupHTML(), Plus.backupCard(), Plus.yearCard(place), Plus.yearDue().
   Данные: D.money = {goal:{t, sum, cur, pic}, list:[{d, v}], done:[]}, D.word = {'2027':'…'}, D.backupAt, D.backupAsk. */
(function(){
'use strict';
let H = null, D = null;
const esc = s => H.esc(s), $ = s => document.querySelector(s);
const plural = (n, a, b, c) => H.plural(n, a, b, c);

/* ================= карта денег ================= */
const CUR = {sum:'сум', usd:'$', rub:'₽', eur:'€'};
const grp = n => String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
const money = (n, c) => (n < 0 ? '−' : '') + (c === 'usd' || c === 'eur' ? CUR[c] + grp(n) : grp(n) + '\u00a0' + (CUR[c] || CUR.sum));
const digits = s => { const n = parseInt(String(s || '').replace(/\D/g, '').slice(0, 12), 10); return n > 0 ? n : 0; };
const P = (d, c, a) => '<path d="' + d + '" fill="' + c + '"' + (a || '') + '/>';
const R = (x, y, w, h, c, r) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + c + '"' + (r ? ' rx="' + r + '"' : '') + '/>';
const C = (x, y, r, c) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '"/>';
/* рисунок мечты: сначала чертёж, потом цвет поднимается снизу вместе с суммой. Рамка 320×190, земля на 176 */
const PIC = {
  home: ['Дом', R(76, 92, 168, 84, '#FFF8EE') + R(76, 92, 46, 84, '#D9DCE0') + R(112, 42, 104, 52, '#FFE1B0') + R(112, 42, 30, 52, '#DDBE8E') + P('M94 46L134 10L194 10L234 46z', '#F0603F') + P('M94 46L134 10L146 10L122 46z', '#C9452C') + R(68, 88, 184, 9, '#8A5A3C', 2) + R(192, 0, 16, 26, '#8A5A3C') + R(166, 124, 30, 52, '#6A432D', 2) + R(132, 116, 22, 32, '#FFD66B') + R(208, 116, 22, 32, '#FFD66B') + R(90, 116, 22, 32, '#F2B64A') + R(150, 54, 20, 28, '#FFD66B') + R(184, 54, 20, 28, '#FFD66B') + R(270, 136, 8, 40, '#6A432D') + C(274, 112, 30, '#3FA66B') + C(286, 100, 18, '#6CC47A') + R(36, 146, 6, 30, '#6A432D') + C(39, 128, 22, '#2C8257')],
  car: ['Машина', P('M22 150V116C22 104 34 98 52 96L92 92L128 54C134 48 142 46 152 46H212C224 46 232 50 240 58L268 90C288 92 300 100 300 114V150z', '#F0603F') + P('M22 150V130H300V150z', '#C9452C') + P('M106 90L136 60H172V90z', '#7FB6D6') + P('M184 60H214C222 60 226 62 232 68L250 90H184z', '#7FB6D6') + R(276, 104, 24, 12, '#FFD66B', 4) + R(22, 108, 16, 12, '#FFF8EE', 4) + R(188, 100, 24, 5, '#FFF8EE', 2) + C(84, 150, 26, '#17263B') + C(84, 150, 12, '#D9DCE0') + C(240, 150, 26, '#17263B') + C(240, 150, 12, '#D9DCE0')],
  trip: ['Поездка', P('M36 176C70 150 130 142 188 148S282 162 304 176z', '#FFD98A') + P('M96 154C106 116 112 92 104 58L114 56C124 92 118 122 112 153z', '#8A5A3C') + P('M108 60C88 36 60 36 42 54C66 48 86 52 108 60z', '#2C8257') + P('M108 60C96 26 116 8 140 6C122 22 116 38 108 60z', '#3FA66B') + P('M108 60C132 36 162 40 176 62C152 52 132 52 108 60z', '#3FA66B') + P('M108 60C82 58 62 74 58 96C74 78 88 68 108 60z', '#6CC47A') + P('M108 60C134 62 148 78 150 98C138 80 126 70 108 60z', '#2C8257') + C(262, 44, 26, '#FFC531') + R(196, 106, 62, 58, '#F0603F', 9) + R(196, 124, 62, 7, '#C9452C') + P('M214 106V94C214 88 240 88 240 94V106H234V98H220V106z', '#17263B') + C(208, 167, 6, '#17263B') + C(246, 167, 6, '#17263B')],
  biz: ['Своё дело', R(52, 62, 216, 114, '#FFF8EE') + R(52, 62, 40, 114, '#D9DCE0') + R(70, 14, 180, 34, '#17263B', 6) + C(98, 31, 7, '#FFC531') + R(114, 27, 108, 8, '#FFF8EE', 4) + [0,1,2,3,4,5].map(i => P('M' + (40 + i*40) + ' 88V56H' + (80 + i*40) + 'V88A20 14 0 0 1 ' + (40 + i*40) + ' 88z', i % 2 ? '#FFF8EE' : '#F0603F')).join('') + R(74, 112, 88, 48, '#7FB6D6', 3) + R(84, 134, 20, 26, '#FFC531', 3) + R(110, 126, 18, 34, '#F0603F', 3) + R(134, 140, 18, 20, '#3FA66B', 3) + R(186, 108, 46, 68, '#6A432D', 3) + R(193, 116, 32, 34, '#FFD66B', 2) + C(224, 158, 3, '#FFC531')],
  thing: ['Вещь', P('M84 92H236V168C236 173 232 176 228 176H92C88 176 84 173 84 168z', '#FFC531') + P('M84 92H120V176H92C88 176 84 173 84 168z', '#E9A92B') + R(74, 64, 172, 32, '#FFD98A', 6) + R(148, 64, 24, 112, '#F0603F') + P('M160 64C140 64 108 56 112 34C116 14 148 26 160 64z', '#F0603F') + P('M160 64C180 64 212 56 208 34C204 14 172 26 160 64z', '#C9452C') + C(160, 62, 10, '#F0603F')]
};
const M = () => { if (!D.money || typeof D.money !== 'object' || Array.isArray(D.money)) D.money = {goal:null, list:[], done:[]}; ['list','done'].forEach(k => { if (!Array.isArray(D.money[k])) D.money[k] = []; }); return D.money; };
const saved = () => M().list.reduce((s, x) => s + (+x.v || 0), 0);
const pctOf = () => { const q = M().goal; return q && q.sum ? Math.max(0, Math.min(100, saved() / q.sum * 100)) : 0; };
let from = null;   // откуда поднимается цвет после взноса
function picture(kind, p, p0, img){
  const a = (PIC[kind] || PIC.home)[1], y = v => (100 - v).toFixed(1) + '%', sv = c => '<svg class="' + c + '" viewBox="0 0 320 190" aria-hidden="true">' + a + '</svg>';
  /* своё фото вместо чертежа: бледное целиком, цветом закрашена накопленная доля */
  if (img){ const ph = '<i class="mn-ph mn-ph-b" data-img="' + esc(img) + '"></i><i class="mn-ph" data-img="' + esc(img) + '"></i>'; return '<div class="mn-pic mn-own" data-a="fmView" data-n="' + esc(img) + '" style="--y:' + y(p) + ';--y0:' + y(p0 == null ? p : p0) + '"><div class="mn-dim">' + ph + '</div><div class="mn-fill' + (p0 != null ? ' go' : '') + '">' + ph + '</div><i class="mn-gr"></i></div>'; }
  return '<div class="mn-pic" style="--y:' + y(p) + ';--y0:' + y(p0 == null ? p : p0) + '">' + sv('mn-bp') + '<div class="mn-fill' + (p0 != null ? ' go' : '') + '">' + sv('mn-c') + '</div><i class="mn-gr"></i></div>';
}
/* прогноз честный: только когда есть темп хотя бы за две недели */
function forecast(){
  const m = M(), q = m.goal, left = q.sum - saved(); if (left <= 0) return '';
  const base = 'Осталось <b>' + money(left, q.cur) + '</b>.';
  if (m.list.length < 2) return base;
  const days = H.between(m.list[0].d, H.today()); if (days < 14 || saved() <= 0) return base;
  const need = Math.ceil(left / (saved() / days)); if (need > 3650) return base;
  const d = H.parse(H.addDays(H.today(), need));
  return base + ' В таком темпе накопишь к ' + ['январю','февралю','марту','апрелю','маю','июню','июлю','августу','сентябрю','октябрю','ноябрю','декабрю'][d.getMonth()] + ' ' + d.getFullYear() + '.';
}
function moneyCard(){
  const m = M(), q = m.goal;
  let h = '<div class="sec">Деньги на мечту</div>';
  if (!q) return h + '<div class="card mn" style="--sc:var(--leaf)">' + picture('home', 34) + '<h2>Сколько стоит твоя мечта?</h2><p>Назови сумму и вноси, сколько отложено. Чертёж будет становиться настоящим.</p><button class="btn" data-a="mnGoal" style="--sc:var(--leaf)">Поставить сумму</button></div>';
  const s = saved(), p = pctOf(), p0 = from; from = null;
  h += '<div class="card mn" style="--sc:var(--leaf)"><div class="cap">' + esc(q.t) + '</div>' + picture(q.pic, p, p0, window.Photo ? Photo.last('money') : '') +
    '<div class="mn-sum">' + money(s, q.cur) + '</div><p>из ' + money(q.sum, q.cur) + ', это ' + (p > 0 && p < 1 ? 'меньше 1' : Math.floor(p)) + '%. ' + forecast() + '</p>' +
    (p >= 100 ? '<button class="btn" data-a="mnDone" style="--sc:var(--leaf)">' + H.g('Накопил', 'Накопила', 'Накоплено') + '. Новая мечта</button>' : '<button class="btn" data-a="mnAdd" style="--sc:var(--leaf)">Отложить</button>') +
    '<div class="links"><button class="link" data-a="mnList">' + (m.list.length ? 'История' : 'Уже есть накопления') + '</button><button class="link" data-a="mnGoal">Изменить</button></div>' + (window.Photo ? Photo.row('money') : '') + '</div>';
  if (m.done.length) h += '<div class="card"><div class="cap">Уже накоплено раньше</div>' + m.done.slice().reverse().map(x => '<p style="padding:5px 0"><b>' + esc(x.t) + '</b><br>' + money(x.sum, x.cur) + ', ' + H.human(x.d) + ' ' + String(x.d).slice(0, 4) + '</p>').join('') + '</div>';
  return h;
}
let pic = 'home', cur = 'sum';
const chips = (o, v, a) => '<div class="mn-chips">' + Object.keys(o).map(k => '<button type="button" class="mn-chip' + (k === v ? ' on' : '') + '" data-a="' + a + '" data-v="' + k + '" aria-pressed="' + (k === v) + '">' + o[k] + '</button>').join('') + '</div>';
function goal(){
  const q = M().goal || {}; pic = q.pic || 'home'; cur = q.cur || 'sum';
  H.sheet('<div class="cap">Деньги на мечту</div><h1 class="step-h">На что копишь?</h1>' +
    chips(Object.fromEntries(Object.keys(PIC).map(k => [k, PIC[k][0]])), pic, 'mnPic') +
    '<textarea class="field one" rows="1" id="mt" maxlength="60" placeholder="Например: своя квартира">' + esc(q.t || '') + '</textarea>' +
    '<input class="field mn-in" id="ms" inputmode="numeric" autocomplete="off" placeholder="Сумма" value="' + (q.sum ? grp(q.sum) : '') + '">' + chips(CUR, cur, 'mnCur') +
    '<button class="btn" data-a="mnSaveGoal" style="--sc:var(--leaf)">Сохранить</button>' + (q.sum ? '<button class="link" data-a="mnDrop" style="width:100%">Убрать цель</button>' : ''));
}
const pickChip = el => { el.parentNode.querySelectorAll('button').forEach(b => { const on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); H.haptic(); return el.dataset.v; };
function saveGoal(){
  const t = $('#mt').value.trim(), s = digits($('#ms').value);
  if (!s){ H.toast('Напиши сумму'); return; }
  M().goal = {t: t || PIC[pic][0], sum:s, cur, pic}; H.save(); H.closeSheet(); H.render();
}
/* быстрые суммы: примерно 1, 2 и 5 процентов цели, округлённые */
function quick(){
  const nice = v => { const k = Math.pow(10, Math.floor(Math.log10(Math.max(1, v)))), q = v / k; return Math.max(1, (q < 1.5 ? 1 : q < 3.5 ? 2 : q < 7.5 ? 5 : 10) * k); };
  return Array.from(new Set([.01, .02, .05].map(x => nice(M().goal.sum * x))));
}
let sign = 1;
function add(s0){
  sign = s0 === -1 ? -1 : 1; const q = M().goal; if (!q) return goal();
  H.sheet('<div class="cap">' + esc(q.t) + '</div><h1 class="step-h">' + (sign > 0 ? 'Сколько отложено?' : 'Сколько пришлось взять?') + '</h1><input class="field mn-in" id="ma" inputmode="numeric" autocomplete="off" placeholder="0">' +
    '<div class="mn-chips">' + quick().map(v => '<button type="button" class="mn-chip" data-a="mnQuick" data-v="' + v + '">' + money(v, q.cur) + '</button>').join('') + '</div>' +
    '<button class="btn" data-a="mnSaveAdd" style="--sc:var(--leaf)">' + (sign > 0 ? 'Отложить' : 'Записать') + '</button>' +
    (sign > 0 && saved() > 0 ? '<button class="link" data-a="mnTake" style="width:100%">Пришлось взять отсюда</button>' : ''));
}
function saveAdd(){
  const v = digits($('#ma').value); if (!v){ H.toast('Напиши сумму'); return; }
  if (sign < 0 && v > saved()){ H.toast('Столько тут нет'); return; }
  const was = pctOf(); from = was; M().list.push({d:H.today(), v:v * sign}); H.save(); H.closeSheet();
  H.haptic(sign > 0 ? 'success' : 'light'); if (sign > 0 && H.audio.sfx) H.audio.sfx('stage');
  const y = H.view.scrollTop; H.render(); H.view.scrollTop = y;
  if (was < 100 && pctOf() >= 100){ if (window.World) World.salute(8); H.toast('Вся сумма собрана'); }
}
function list(){
  const m = M(), q = m.goal; if (!m.list.length) return add();
  H.sheet('<div class="cap">' + esc(q.t) + '</div><h1 class="step-h">' + money(saved(), q.cur) + '</h1>' +
    m.list.map((x, i) => [x, i]).reverse().slice(0, 60).map(a => '<div class="mn-row"><span>' + H.human(a[0].d) + '</span><b>' + (a[0].v > 0 ? '+' : '') + money(a[0].v, q.cur) + '</b><button class="link" data-a="mnDel" data-i="' + a[1] + '">Убрать</button></div>').join('') +
    '<button class="btn ghost" data-a="closeSheet">Закрыть</button>');
}
function done(){
  const m = M(), q = m.goal; m.done.push({t:q.t, sum:saved(), cur:q.cur, d:H.today()}); m.goal = null; m.list = []; H.save(); H.render(); goal();
}

/* ================= копия данных ================= */
const FILE = /^[\w.-]+\.(jpe?g|png|m4a)$/i;
function filesIn(o, out){
  out = out || new Set();
  if (typeof o === 'string'){ if (o.length < 80 && FILE.test(o)) out.add(o); }
  else if (o && typeof o === 'object') Object.values(o).forEach(v => filesIn(v, out));
  return out;
}
const mime = n => /m4a$/i.test(n) ? 'audio/mp4' : /png$/i.test(n) ? 'image/png' : 'image/jpeg';
const count = m => { const f = Array.from(filesIn(m)), v = f.filter(n => /m4a$/i.test(n)).length; return {k:+(m && m.kept) || 0, p:f.length - v, v}; };
const sayCount = c => [c.k + ' ' + plural(c.k, 'слово', 'слова', 'слов'), c.p && c.p + ' фото', c.v && c.v + ' ' + plural(c.v, 'голосовое', 'голосовых', 'голосовых')].filter(Boolean).join(', ');
function backupHTML(){
  const cl = window.Cloud && Cloud.can();
  return (cl ? Cloud.html() : '') + '<h1 class="step-h" style="margin-top:28px">' + (cl ? 'Копия файлом' : 'Копия данных') + '</h1><p class="step-p">' + (cl ? 'Запасной вариант: один файл, который можно отправить себе. ' : 'Всё хранится только на этом телефоне. Сохрани копию, и ничего не пропадёт, даже если удалить приложение. ') + (D.backupAt ? 'Последняя: ' + H.human(D.backupAt) + '.' : 'Копии пока нет.') + '</p>' +
    '<div class="set-row" style="margin-top:14px"><div><button class="btn small" data-a="bkMake">Сохранить</button></div><div><button class="btn small ghost" data-a="bkPick">Восстановить</button></div></div>';
}
function backupCard(){
  if (window.Cloud && Cloud.can()) return Cloud.card();
  const t = H.today(); if (D.kept < 5) return '';
  if (D.backupAt && H.between(D.backupAt, t) < 30) return '';
  if (D.backupAsk && H.between(D.backupAsk, t) < 7) return '';
  return '<div class="card" style="--sc:var(--skyb)"><div class="cap">Копия данных</div><p style="margin-top:10px">' + (D.backupAt ? 'Последней копии больше месяца.' : 'Твой двор и записи живут только на этом телефоне.') + ' <b>Сохрани копию, это минута.</b></p><div class="links"><button class="link" data-a="bkMake" style="color:var(--ink)">Сохранить копию</button><button class="link" data-a="bkLater">Не сейчас</button></div></div>';
}
let ready = null, bkTok = 0;
const canShare = f => { try { return !!(navigator.canShare && navigator.share && navigator.canShare({files:[f]})); } catch(e){ return false; } };
async function make(){
  const tok = ++bkTok, names = Array.from(filesIn(H.S.m4)); ready = null;
  H.sheet('<div class="cap">Копия данных</div><h1 class="step-h">Собираю копию</h1><p class="step-p" id="bkp">Фото и голосовые: 0 из ' + names.length + '</p><div class="bk-bar"><i id="bkb"></i></div>');
  const head = {app:'mechta', v:1, at:H.today(), name:H.nameOf()}, data = JSON.stringify(H.S);
  const name = 'mechta-' + H.today(), small = JSON.stringify(Object.assign({}, head, {data:H.S, files:{}, lite:true}));
  let file = null, type = 'application/json', ext = '.json';
  /* сначала смотрим, умеет ли телефон отдать файл; нет — уйдёт текстом, без фото и голоса */
  if (!canShare(new File(['{}'], name + ext, {type}))){ type = 'text/plain'; ext = '.txt'; }
  const can = canShare(new File(['{}'], name + ext, {type}));
  let miss = 0;
  if (can || !H.NATIVE){
    const parts = ['{"app":"mechta","v":1,"at":' + JSON.stringify(head.at) + ',"name":' + JSON.stringify(head.name) + ',"data":' + data + ',"files":{'];
    let n = 0, first = true;
    for (const f of names){
      const r = await H.call('getFile', {name:f, mime:mime(f)});
      if (tok !== bkTok || !$('#bkp')) return;
      n++; if (r.ok && r.url){ parts.push((first ? '' : ',') + JSON.stringify(f) + ':' + JSON.stringify(r.url)); first = false; } else miss++;
      $('#bkp').textContent = 'Фото и голосовые: ' + n + ' из ' + names.length; $('#bkb').style.transform = 'scaleX(' + n / names.length + ')';
    }
    parts.push('}}'); file = new File(parts, name + ext, {type});
  }
  if (tok !== bkTok || !$('#bkp')) return;
  ready = {file, can, small}; const c = count(H.S.m4), mb = file ? file.size / 1048576 : 0;
  H.sheet('<div class="cap">Копия данных</div><h1 class="step-h">Копия готова</h1><p class="step-p">' + (file ? sayCount(c) + '. Размер ' + (mb < .1 ? 'меньше 0,1' : mb.toFixed(1).replace('.', ',')) + ' МБ.' + (miss ? ' Не нашлось файлов: ' + miss + '.' : '') : 'Этот телефон не отдаёт файлы из приложения, поэтому копия будет без фото и голосовых: ' + c.k + ' ' + plural(c.k, 'слово', 'слова', 'слов') + ', письма, мечта и деньги.') + '</p>' +
    '<p class="step-p" style="margin-top:8px">Дальше откроется меню телефона: выбери «Сохранить в Файлы» или отправь себе. Там личное, никому не пересылай. Ключ ИИ в копию не входит.</p><button class="btn" data-a="bkSend">Сохранить</button>');
}
async function send(){
  if (!ready) return make();
  const okd = () => { D.backupAt = H.today(); H.save(); H.closeSheet(); H.toast('Копия сохранена'); H.render(); };
  if (ready.can){
    try { await navigator.share({files:[ready.file]}); okd(); }
    catch(e){ if (e && e.name === 'AbortError') return; ready = {file:null, can:false, small:ready.small}; H.toast('Файл не отдался. Нажми ещё раз: уйдёт без фото и голоса'); }
  } else if (H.NATIVE){ D.backupAt = H.today(); H.save(); H.closeSheet(); H.post({type:'share', text:ready.small}); }
  else { const a = document.createElement('a'); a.href = URL.createObjectURL(ready.file); a.download = ready.file.name; a.click(); okd(); }
}
let incoming = null;
function pickCopy(){
  let i = $('#bkf'); if (!i){ i = document.createElement('input'); i.type = 'file'; i.id = 'bkf'; i.hidden = true; document.body.appendChild(i); }
  i.value = ''; i.onchange = () => { if (i.files[0]) readCopy(i.files[0]); }; i.click();
}
async function readCopy(f){
  let j = null; try { const t = await f.text(), a = t.indexOf('{'); j = JSON.parse(t.slice(a, t.lastIndexOf('}') + 1)); } catch(e){}
  const m = j && j.data && j.data.m4;
  if (!j || j.app !== 'mechta' || !m || typeof m !== 'object' || Array.isArray(m) || !m.days || typeof m.days !== 'object'){ H.toast('Это не копия «Мечты»'); return; }
  incoming = j;
  const now = D.onb ? sayCount(count(H.S.m4)) : '';
  H.sheet('<div class="cap">Копия от ' + (/^\d{4}-\d\d-\d\d$/.test(j.at) ? H.human(j.at) + ' ' + j.at.slice(0, 4) : 'неизвестной даты') + '</div><h1 class="step-h">Восстановить?</h1><p class="step-p">В копии: <b>' + esc(sayCount(j.lite ? {k:+m.kept || 0} : count(m))) + '</b>' + (j.lite ? ', без фото и голосовых' : '') + '.</p>' +
    (now ? '<p class="step-p" style="margin-top:6px">Сейчас на телефоне: <b>' + esc(now) + '</b>. Это заменится копией, вернуть назад не получится.</p>' : '') +
    '<button class="btn" data-a="bkApply">Восстановить</button><button class="link" data-a="closeSheet" style="width:100%">Отмена</button>');
}
async function apply(){
  const j = incoming; if (!j) return; incoming = null;
  H.sheet('<div class="cap">Копия данных</div><h1 class="step-h">Восстанавливаю</h1><p class="step-p">Не закрывай приложение.</p><div class="bk-bar"><i id="bkb"></i></div>');
  const names = Object.keys(j.files || {}).filter(n => FILE.test(n) && /^data:/.test(j.files[n])); let bad = 0, n = 0;
  for (const f of names){ const r = await H.call('putFile', {name:f, b64:j.files[f]}); if (!r.ok) bad++; n++; const b = $('#bkb'); if (b) b.style.transform = 'scaleX(' + n / names.length + ')'; }
  H.replace(j.data); D.backupAt = /^\d{4}-\d\d-\d\d$/.test(j.at) ? j.at : ''; H.save();
  H.closeSheet(); H.closeOver(); H.toast(bad ? 'Готово, но не записалось файлов: ' + bad : 'Всё вернулось'); H.haptic('success');
}

/* ================= итоги года ================= */
/* окно показа: 25 декабря — 10 января; год тот, который заканчивается */
function yearDue(){
  const d = new Date(), m = d.getMonth(), n = d.getDate();
  const y = m === 11 && n >= 25 ? d.getFullYear() : m === 0 && n <= 10 ? d.getFullYear() - 1 : 0;
  return y && window.Live && Live.monthDays(String(y)).length ? y : 0;
}
const word = y => D.word && typeof D.word === 'object' && typeof D.word[y] === 'string' ? D.word[y] : '';
function yearCard(place){
  const y = yearDue(); let h = '';
  if (y && (place === 'path' || D.yearSeen !== y || new Date().getDate() === 31)){
    const last = new Date().getMonth() === 11 && new Date().getDate() < 31;
    h += '<div class="card yr" data-a="yearWatch" data-v="' + y + '"><i class="yr-r"></i><div class="cap">Итоги года</div><div class="yr-n">' + y + '</div><p>' + (last ? 'Твой год одним мультфильмом. До 31 декабря он ещё дополняется.' : 'Твой год одним мультфильмом. Сделан из того, что было на самом деле.') + '</p><span class="lv-play"><svg viewBox="0 0 16 16"><path d="M4 2.5v11l9-5.5z"/></svg></span></div>';
  }
  const ny = y ? y + 1 : new Date().getFullYear();
  if (place === 'path' && word(ny)) h += '<div class="card" data-a="yearWord" data-v="' + ny + '" style="--sc:var(--sun)"><div class="cap">Твоё слово на ' + ny + '</div><h2>' + esc(word(ny)) + '</h2></div>';
  return h;
}
async function yearWatch(el){
  const y = +el.dataset.v; if (!window.Live) return;
  H.over('', true); await Live.watch(String(y), $('#over'));
  D.yearSeen = y; H.save(); if (!$('#over').hidden) H.closeOver();
  if (!word(y + 1)) yearWord({dataset:{v:y + 1}});
}
function yearWord(el){
  const y = String(el.dataset.v);
  H.editText('Твоё слово на ' + y, 'Одна фраза себе. Через год с неё начнётся следующий фильм.', word(y), v => { if (!D.word || typeof D.word !== 'object') D.word = {}; if (v) D.word[y] = v.slice(0, 120); else delete D.word[y]; }, false, 'В ' + y + ' году я…');
}
/* факты для фильма: только то, что есть в данных */
function yearFacts(y){
  const ks = Live.monthDays(String(y)), out = [];
  let best = 0, run = 0, prev = ''; ks.forEach(k => { run = prev && H.between(prev, k) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = k; });
  if (best >= 3) out.push([best, plural(best, 'день', 'дня', 'дней') + ' подряд, самая длинная серия']);
  const v = ks.filter(k => D.days[k].proof && D.days[k].proof.type === 'voice').length, p = ks.filter(k => D.days[k].proof && D.days[k].proof.type === 'photo').length;
  if (v) out.push([v, plural(v, 'раз сказано', 'раза сказано', 'раз сказано') + ' своим голосом']);
  if (p) out.push([p, plural(p, 'момент', 'момента', 'моментов') + ' на фото']);
  const m = M(), s = m.list.filter(x => String(x.d).startsWith(String(y))).reduce((a, x) => a + (+x.v || 0), 0);
  if (m.goal && s > 0) out.push([money(s, m.goal.cur), 'отложено на мечту']);
  return out.slice(0, 4);
}

function init(h){
  H = h; D = h.D;
  document.addEventListener('input', e => { const el = e.target; if (!el.classList || !el.classList.contains('mn-in')) return; const n = digits(el.value); el.value = n ? grp(n) : ''; });
  return {
    mnGoal: goal, mnAdd: () => add(), mnTake: () => add(-1), mnSaveGoal: saveGoal, mnSaveAdd: saveAdd, mnList: list, mnDone: done,
    mnPic: el => { pic = pickChip(el); }, mnCur: el => { cur = pickChip(el); },
    mnQuick: el => { $('#ma').value = grp(+el.dataset.v); H.haptic(); },
    mnDel: el => { M().list.splice(+el.dataset.i, 1); H.save(); H.render(); if (M().list.length) list(); else H.closeSheet(); },
    mnDrop: () => { const m = M(); if (m.list.length && !drop){ drop = true; H.toast('Удалится и история. Нажми ещё раз'); setTimeout(() => { drop = false; }, 4000); return; } drop = false; m.goal = null; m.list = []; H.save(); H.closeSheet(); H.render(); },
    bkMake: make, bkSend: send, bkPick: pickCopy, bkApply: apply, bkLater: () => { D.backupAsk = H.today(); H.save(); H.render(); },
    yearWatch, yearWord
  };
}
let drop = false;
window.Plus = {init, moneyCard, backupHTML, backupCard, yearCard, yearDue, yearFacts, word, _filesIn:filesIn, _read:readCopy};
})();
