/* Копия «Мечты» в iCloud Drive. Пишет и читает файлы натив (App/CloudBackup.swift), здесь только экраны.
   Нужна сборка приложения 10 и новее: старые не ставят __CAPS.cloud, и у них остаётся копия файлом (plus.js).
   API: Cloud.can(), Cloud.on(), Cloud.init(H) → действия для m4.js; Cloud.html(); Cloud.card(). */
(function(){
'use strict';
let H = null, D = null, st = {on:false, at:0, err:'', place:'', busy:false}, found = [], pick = null, tok = 0;
const can = () => !!(window.__CAPS && window.__CAPS.cloud), $ = q => document.querySelector(q);
const key = ms => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
function when(ms){
  if (!ms) return '';
  const k = key(ms), n = H.between(k, H.today()), d = new Date(ms), t = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  return (n === 0 ? 'сегодня' : n === 1 ? 'вчера' : H.human(k)) + ' в ' + t;
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const HEAD = '<div class="cap">Копия в iCloud</div>';
const away = () => st.on && st.place !== 'icloud';

function inner(){
  if (!st.on) return '<p class="step-p">Приложение само будет складывать копию в твой iCloud: записи, фото, голосовые и тренировки. Сломается или потеряется телефон, всё можно будет вернуть.</p>' +
    '<button class="btn" data-a="clOn" style="margin-top:14px">Включить</button><button class="link" data-a="clBack" style="width:100%">Вернуть данные из iCloud</button>';
  return '<p class="step-p">' + (st.err ? '<b>' + H.esc(st.err) + '</b> ' : '') + (st.busy ? 'Копирую…' : st.at ? 'Последняя копия: ' + when(st.at) + '. Дальше всё само.' : D.onb ? 'Первая копия ещё не сделана.' : 'Копия начнётся после знакомства.') +
    (away() ? ' Похоже, папка не в iCloud Drive. Если она на самом телефоне, вместе с ним пропадёт и копия.' : '') + '</p>' +
    '<div class="set-row" style="margin-top:14px"><div><button class="btn small" data-a="clRun">Скопировать</button></div><div><button class="btn small ghost" data-a="clBack">Восстановить</button></div></div>' +
    '<div class="links"><button class="link" data-a="clOn">Другая папка</button><button class="link" data-a="clOff">Выключить</button></div>';
}
const html = () => can() ? '<h1 class="step-h" style="margin-top:28px">Копия в iCloud</h1><div id="clbox">' + inner() + '</div>' : '';
function paint(){ const b = $('#clbox'); if (b) b.innerHTML = inner(); }

/* карточка на «Сегодня»: предложить включить или сказать, что копия перестала обновляться */
function card(){
  if (!can() || !D.onb) return '';
  const t = H.today(), bad = st.on && (st.err || away());
  if (st.on && !bad || !st.on && D.kept < 1) return '';
  if (D.cloudAsk && H.between(D.cloudAsk, t) < (bad ? 2 : 7)) return '';
  return '<div class="card" style="--sc:var(--skyb)">' + HEAD + '<p style="margin-top:10px">' +
    (bad ? (st.err ? H.esc(st.err) : 'Папка для копии, похоже, не в iCloud Drive.') + ' <b>Выбери папку ещё раз.</b>' : 'Всё, что здесь есть, живёт только на этом телефоне. <b>Включи копию один раз, дальше она сама.</b>') +
    '</p><div class="links"><button class="link" data-a="clOn" style="color:var(--ink)">' + (bad ? 'Выбрать папку' : 'Включить') + '</button><button class="link" data-a="clLater">Не сейчас</button></div></div>';
}

/* перед системным окном объясняем, что в нём нажать */
function how(next, title, text){
  H.sheet(HEAD + '<h1 class="step-h">' + title + '</h1><p class="step-p">' + text + '</p>' +
    '<p class="step-p" style="margin-top:12px"><b>1.</b> Внизу нажми «Обзор».<br><b>2.</b> Выбери «iCloud Drive».<br><b>3.</b> Нажми «Открыть» справа вверху.</p>' +
    '<button class="btn" data-a="' + next + '">Выбрать папку</button><button class="link" data-a="closeSheet" style="width:100%">Отмена</button>');
}
const on = () => how('clPick', 'Покажи, куда складывать', 'Откроется окно телефона. Внутри iCloud Drive появится папка «Мечта».');
async function choose(){
  const r = await H.call('cloudPick'); if (r.cancel) return false;
  if (!r.ok){ H.toast(r.err || 'Не получилось выбрать папку'); return false; }
  st = r; return true;
}
async function pickOn(){
  if (!await choose()) return;
  /* в папке уже лежит чья-то копия, а здесь пусто: скорее всего, это новый телефон */
  if (!D.onb) return look();
  await run();
}
async function run(){
  const my = ++tok;
  H.sheet(HEAD + '<h1 class="step-h">Копирую</h1><p class="step-p">Первый раз дольше: переносятся все фото и голосовые. Окно можно закрыть.</p>');
  const mine = $('#sbox').firstChild; st = await H.call('cloudRun');
  if (my !== tok || $('#sbox').firstChild !== mine || $('#sheet').hidden){ H.render(); return; }
  H.sheet(HEAD + '<h1 class="step-h">' + (st.err ? 'Не получилось' : 'Копия готова') + '</h1><p class="step-p">' + (st.err ? H.esc(st.err) : away() ?
    'Копия записана, но папка, похоже, не в iCloud Drive. Если она на самом телефоне, вместе с ним пропадёт и копия.' :
    'Лежит в iCloud Drive, папка «Мечта». Телефон отправит её в облако, когда будет интернет. Дальше приложение обновляет копию само.') + '</p>' +
    (st.err || away() ? '<button class="btn" data-a="clOn">Выбрать другую папку</button><button class="link" data-a="closeSheet" style="width:100%">Закрыть</button>' : '<button class="btn" data-a="closeSheet">Хорошо</button>'));
  if (!st.err) H.haptic('success'); H.render();
}

/* ---------- восстановление ---------- */
const back = () => st.on ? look() : how('clFind', 'Где лежит копия?', 'Покажи то же место, что и на прошлом телефоне. Обычно это сам iCloud Drive.');
const say = c => [(+c.kept || 0) + ' ' + H.plural(+c.kept || 0, 'слово', 'слова', 'слов'), +c.photos && (+c.photos) + ' фото', +c.voices && (+c.voices) + ' ' + H.plural(+c.voices, 'голосовое', 'голосовых', 'голосовых')].filter(Boolean).join(', ');
async function look(){
  H.sheet(HEAD + '<h1 class="step-h">Ищу копии</h1><p class="step-p">Если телефон новый, iCloud может скачивать их минуту-другую.</p>');
  const mine = $('#sbox').firstChild, r = await H.call('cloudList');
  if ($('#sbox').firstChild !== mine || $('#sheet').hidden) return;
  found = Array.isArray(r.list) ? r.list : [];
  if (!found.length){
    H.sheet(HEAD + '<h1 class="step-h">Копий не видно</h1><p class="step-p">' + (r.err ? H.esc(r.err) : 'В этой папке их нет, или iCloud ещё не успел её загрузить. Подожди минуту и поищи снова.') + '</p><button class="btn" data-a="clLook">Поискать ещё</button><button class="btn ghost" data-a="clFindHow">Выбрать другую папку</button><button class="link" data-a="closeSheet" style="width:100%">Закрыть</button>');
    return;
  }
  H.sheet(HEAD + '<h1 class="step-h">Какую вернуть?</h1><div class="opts" style="margin-top:14px;display:grid;gap:10px">' + found.map((c, i) => '<button class="opt" data-a="clSee" data-i="' + i + '"><small>' + cap(when(+c.at) || 'неизвестно когда') + (c.mine ? ', этот телефон' : '') + '</small>' + H.esc(String(c.name || 'Без имени')) + ': ' + say(c) + '</button>').join('') + '</div><button class="link" data-a="closeSheet" style="width:100%">Отмена</button>');
}
function see(i, file){
  const c = found[i]; if (!c) return; pick = {c, i, file:file || 'data.json'};
  const now = D.onb ? '<p class="step-p" style="margin-top:6px">То, что сейчас на телефоне, заменится. ' + 'Перед этим оно тоже сохранится в iCloud.</p>' : '';
  H.sheet(HEAD + '<h1 class="step-h">Восстановить?</h1><p class="step-p"><b>' + H.esc(String(c.name || 'Без имени')) + '</b>, ' + (file ? 'снимок: ' + dayName(file) : when(+c.at) + '. ' + say(c)) + '.</p>' + now +
    '<button class="btn" data-a="clApply">Восстановить</button>' + (!file && (c.days || []).length > 1 ? '<button class="link" data-a="clDays" style="width:100%">Вернуть более ранний день</button>' : '') + '<button class="link" data-a="closeSheet" style="width:100%">Отмена</button>');
}
const dayName = f => { const m = /^data-(\d{4}-\d\d-\d\d)(?:-(\d\d)(\d\d))?\.json$/.exec(f); return m ? H.human(m[1]) + (m[2] ? ' в ' + m[2] + ':' + m[3] : ', начало дня') : f; };
function days(){
  if (!pick) return;
  H.sheet(HEAD + '<h1 class="step-h">Какой день вернуть?</h1><div class="opts" style="margin-top:14px;display:grid;gap:10px">' + (pick.c.days || []).filter(f => /^data-[\d-]+\.json$/.test(f)).map(f => '<button class="opt" data-a="clDay" data-v="' + f + '">' + cap(dayName(f)) + '</button>').join('') + '</div><button class="link" data-a="closeSheet" style="width:100%">Отмена</button>');
}
async function apply(){
  if (!pick) return; const p = pick; pick = null;
  H.sheet(HEAD + '<h1 class="step-h">Восстанавливаю</h1><p class="step-p">Не закрывай приложение: фото и голосовые скачиваются из iCloud.</p><div class="bk-bar"><i id="clb"></i></div>');
  const r = await H.call('cloudRestore', {dir:p.c.dir, file:p.file});
  let j = null; try { j = JSON.parse(r.text); } catch(e){}
  const m = j && j.data && j.data.m4;
  if (!r.ok || !m || typeof m !== 'object' || Array.isArray(m) || !m.days || typeof m.days !== 'object'){
    H.sheet(HEAD + '<h1 class="step-h">Не получилось</h1><p class="step-p">' + H.esc(r.err || 'Копия не читается. Попробуй более ранний день.') + ' На телефоне ничего не изменилось.</p><button class="btn" data-a="clLook">К списку копий</button><button class="link" data-a="closeSheet" style="width:100%">Закрыть</button>'); return;
  }
  H.replace(j.data); H.save(); H.closeSheet(); H.closeOver(); H.render(); H.haptic('success');
  H.toast(r.miss ? 'Вернулось, но не скачалось файлов: ' + r.miss + '. Повтори позже' : 'Всё вернулось');
}
/* на первом экране: откуда возвращать */
const from = () => can() ? H.sheet('<div class="cap">Копия данных</div><h1 class="step-h">Откуда вернуть?</h1><button class="btn" data-a="clBack">Из iCloud</button><button class="btn ghost" data-a="bkPick">Из файла</button><button class="link" data-a="closeSheet" style="width:100%">Отмена</button>') : null;

window.__cloudEvent = e => {
  if (!e) return;
  if (e.progress != null){ const b = $('#clb'); if (b) b.style.transform = 'scaleX(' + e.progress + ')'; return; }
  st = e; paint();
};
function init(h){
  H = h; D = h.D;
  if (can()) H.call('cloudStatus').then(r => { if (r.ok){ st = r; paint(); if (D.onb && card() && $('#over').hidden) H.render(); } });
  return {clOn: on, clPick: pickOn, clRun: run, clBack: back, clLook: look, clFindHow: () => { st.on = false; back(); st.on = true; },
    clFind: async () => { if (await choose()) look(); }, clSee: el => see(+el.dataset.i), clDays: days, clDay: el => { if (pick) see(pick.i, el.dataset.v); }, clApply: apply,
    clOff: async () => { st = await H.call('cloudOff'); paint(); H.toast('Выключено. Уже сделанная копия осталась в iCloud'); },
    clLater: () => { D.cloudAsk = H.today(); H.save(); H.render(); }, clFrom: from};
}
window.Cloud = {init, can, on: () => can() && !!st.on, html, card};
})();
