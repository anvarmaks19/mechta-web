/* Мечта 8: понятное управление. Кнопка «Записать» ведёт куда надо, «С чего начать» — по шагу за раз, подсказка на каждой вкладке.
   API: Guide.init(H) → действия для m4.js; Guide.start(), Guide.tip(tab).
   Данные: D.startHide, D.startOpen, D.tips = {dream:1, path:1}. */
(function(){
'use strict';
let H = null, D = null;
const $ = s => document.querySelector(s), esc = s => H.esc(s);
const I = {
  split: '<path d="M12 4v5M12 9L5 15v4M12 9v10M12 9l7 6v4"/>', tube: '<path d="M6.6 3.4l2.7-.5 1.8 4.3-2 1.7a12 12 0 0 0 6 6l1.7-2 4.3 1.8-.5 2.7c-.2 1.5-1.4 2.6-2.9 2.5C10.5 19.5 4.5 13.5 4.1 6.3 4 4.8 5.1 3.6 6.6 3.4z"/>',
  day: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>',
  money: '<ellipse cx="12" cy="6.5" rx="7" ry="3"/><path d="M5 6.5v5.5c0 1.7 3.1 3 7 3s7-1.3 7-3V6.5M5 12v5.5c0 1.7 3.1 3 7 3s7-1.3 7-3V12"/>',
  boss: '<path d="M6 21V4M6 5h12l-3 4 3 4H6"/>', pic: '<rect x="3.5" y="5" width="17" height="14" rx="3"/><path d="M4 16.5l5-5 4 4 2.5-2.5 4.5 4"/>', body: '<path d="M3 5h18M7 5v5a5 5 0 0 0 10 0V5M12 15v6"/>', goal: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/>'
};
const ico = (k, c) => '<i class="gd-i" style="--sc:var(--' + c + ')"><svg viewBox="0 0 24 24">' + I[k] + '</svg></i>';
const hasPhoto = () => D.film.some(f => f && ((f.imgs && f.imgs.length) || f.img));
const hasWord = () => Object.keys(D.days).some(k => D.days[k] && D.days[k].promise);

/* ---------- куда вести ---------- */
function go(tab, sel){
  H.closeSheet(); if (!$('#over').hidden) H.closeOver(); H.setTab(tab);
  const v = H.view, e = sel && v.querySelector(sel); v.scrollTop = 0;
  if (e) setTimeout(() => { let y = 0, n = e; while (n && n !== v){ y += n.offsetTop; n = n.offsetParent; } v.scrollTo({top:Math.max(0, y - 90), behavior:'smooth'}); }, 60);
}
const GO = {
  day: () => { H.closeSheet(); H.act.choosePromise(); },
  sindi: () => { H.closeSheet(); H.act.rmSindi(); },
  mark: () => go('today', '.hold'),
  voice: () => { go('today'); H.act.tellDay(); },
  proof: () => go('today', '.kept-today'),
  money: () => { go('dream', '.mn'); D.money && D.money.goal ? H.act.mnAdd() : H.act.mnGoal(); },
  boss: () => { go('today'); H.act.newBoss(); },
  hit: () => { go('today'); H.act.bossHit(); },
  photo: () => go('dream', '.film-ed'),
  dream: () => { go('dream'); H.act.editDream(); },
  month: () => { go('dream'); H.act.editMonth(); },
  steps: () => { H.closeSheet(); H.act.stOpen(); },
  call: () => { H.closeSheet(); H.act.caNew(); }
};

/* ---------- «Записать» ---------- */
function plus(){
  const d = D.days[H.today()] || {}, L = [];
  if (!d.promise) L.push(['day', 'day', 'leaf', 'Дело на сегодня', 'Одно. Вечером отметишь, получилось ли']);
  else if (d.kept == null) L.push(['mark', 'day', 'leaf', H.g('Сделал, отметить', 'Сделала, отметить', 'Сделано, отметить'), d.promise], ['voice', 'mic', 'coral', 'Рассказать голосом, как прошло', 'Отметка поставится сама']);
  else if (d.kept && !d.proof) L.push(['proof', 'mic', 'coral', 'Фото или голос к сегодняшнему дню', 'Останется в неделе и в фильме месяца']);
  if (window.Steps) L.push(['steps', 'split', 'leaf', 'Разбить большую цель', 'Три маленьких дела на выбор']);
  if (window.Room) L.push(Room.row());
  if (window.Call) L.push(['call', 'tube', 'sun', 'Позвонить себе в будущее', 'Минута голосом, а в нужный день звонок']);
  L.push(['money', 'money', 'honey', H.g('Отложил деньги', 'Отложила деньги', 'Отложены деньги'), D.money && D.money.goal ? 'На «' + D.money.goal.t + '»' : 'Сначала назови сумму мечты']);
  L.push(D.boss && !D.boss.won ? ['hit', 'boss', 'coral', 'Шаг в деле, которое откладываешь', D.boss.title] : ['boss', 'boss', 'coral', 'Дело, которое давно откладываю', 'Разобьём на 7 маленьких шагов']);
  L.push(['photo', 'pic', 'skyb', 'Фото или фразу в фильм мечты', 'Его увидишь каждое утро'], ['month', 'goal', 'leaf', 'Цель на 30 дней', D.month.promise || 'Одна, конкретная']);
  if (d.promise && d.kept == null) L.push(['day', 'day', 'skyb', 'Поменять дело на сегодня', 'Если планы изменились']);
  H.sheet('<h1 class="step-h">Что записать?</h1><div class="gd-list">' + L.map(q => '<button type="button" class="gd-row" data-a="gdGo" data-v="' + q[0] + '">' + ico(q[1], q[2]) + '<span><b>' + esc(q[3]) + '</b><small>' + esc(q[4]) + '</small></span></button>').join('') + '</div>' +
    '<button class="link" data-a="gdHow" style="width:100%">Как тут всё устроено</button>' + (window.Help ? '<button class="link" data-a="help" style="width:100%">Спросить помощника</button>' : ''));
}

/* ---------- с чего начать ---------- */
const steps = () => [
  ['dream', !!String(D.dream || '').trim(), 'Опиши жизнь через год', 'Пара фраз, как будто она уже есть. Из них сложатся письма.'],
  ['day', hasWord(), 'Выбери одно дело на сегодня', 'Маленькое. Это и есть «слово», которое ты даёшь себе.'],
  ['mark', D.kept > 0, 'Вечером отметь, что сделано', 'Зажми кнопку «' + H.keptWord() + '» и держи, пока не встанет солнце.'],
  ['month', !!String(D.month.promise || '').trim(), 'Поставь цель на 30 дней', 'Одна цель. Через месяц сравнишь с тем, что вышло.'],
  ['photo', hasPhoto(), 'Добавь фото в фильм мечты', 'Дом, место, вещь. Каждое утро фильм начинается с них.'],
  ['money', !!(D.money && (D.money.goal || (D.money.done || []).length)), 'Назови сумму мечты', 'Вноси, сколько отложено, и чертёж станет настоящим.']
];
function start(){
  if (D.startHide) return '';
  const S = steps(), n = S.filter(s => s[1]).length; if (n === S.length) return '';
  /* отметить можно только после выбора дела */
  const next = S.find(s => !s[1] && !(s[0] === 'mark' && !(D.days[H.today()] || {}).promise)) || S.find(s => !s[1]);
  return '<div class="card gd-start" style="--sc:var(--sun)"><div class="cap">С чего начать: ' + n + ' из ' + S.length + '</div><div class="gd-seg">' + S.map(s => '<i class="' + (s[1] ? 'on' : '') + '"></i>').join('') + '</div>' +
    (D.startOpen ? '<div class="gd-list">' + S.map(s => '<button type="button" class="gd-row' + (s[1] ? ' done' : '') + '" data-a="gdGo" data-v="' + s[0] + '"><i class="gd-c"></i><span><b>' + s[2] + '</b>' + (s[1] ? '' : '<small>' + esc(s[3]) + '</small>') + '</span></button>').join('') + '</div>'
      : '<button type="button" class="gd-next" data-a="gdGo" data-v="' + next[0] + '"><span><b>' + next[2] + '</b><small>' + esc(next[3]) + '</small></span><i><svg viewBox="0 0 20 20"><path d="M7 4l6 6-6 6"/></svg></i></button>') +
    '<div class="links"><button class="link" data-a="gdAll">' + (D.startOpen ? 'Свернуть' : 'Все шаги') + '</button><button class="link" data-a="gdHide">Скрыть</button></div></div>';
}

/* ---------- подсказки вкладок ---------- */
const TIPS = {
  dream: ['Тут то, ради чего всё', 'Жизнь через год, деньги, фильм и цель. Заполни один раз и правь, когда захочется.'],
  path: ['Тут ничего заполнять не нужно', 'Всё собирается само из твоих дней: неделя, голосовые, фильм месяца.']
};
function tip(tab){
  const t = TIPS[tab]; if (!t || (D.tips && D.tips[tab])) return '';
  return '<div class="card gd-tip"><p><b>' + t[0] + '.</b> ' + t[1] + '</p><button class="link" data-a="gdTip" data-v="' + tab + '">Понятно</button></div>';
}

/* ---------- как устроено ---------- */
function how(){
  H.closeSheet();
  const row = (t, s, v) => '<button type="button" class="gd-row" data-a="gdGo" data-v="' + v + '"><span><b>' + t + '</b><small>' + s + '</small></span></button>', st = D.settings, d = D.days[H.today()] || {};
  H.over('<button class="x" data-a="closeOver">×</button><h1 class="step-h">Как тут всё устроено</h1>' +
    '<div class="card" style="--sc:var(--sun)"><div class="cap">Каждое утро, ' + esc(st.morning) + '</div><h2>Одно дело</h2><p>Посмотри фильм, прочитай письмо и выбери одно дело на день. Это твоё слово.</p>' + (d.promise ? '' : '<button class="btn" data-a="gdGo" data-v="day">Выбрать на сегодня</button>') + '</div>' +
    '<div class="card" style="--sc:var(--leaf)"><div class="cap">Каждый вечер, ' + esc(st.evening) + '</div><h2>Получилось?</h2><p>Зажми «' + H.keptWord() + '» или честно нажми «Сегодня не вышло». Счёт от этого не сгорает. Можно добавить фото или 15 секунд голосом.</p></div>' +
    '<div class="card" style="--sc:var(--skyb)"><div class="cap">Один раз, вкладка «Мечта»</div><div class="gd-list">' + row('Жизнь через год', 'из неё сложатся письма', 'dream') + row('Фото и фразы', 'из них собирается утренний фильм', 'photo') + row('Цель на 30 дней', 'через месяц придёт отчёт', 'month') + row('Сумма мечты', 'и сколько уже отложено', 'money') + '</div></div>' +
    '<div class="card" style="--sc:var(--coral)"><div class="cap">Когда накопилось</div><h2>Босс недели</h2><p>Это дело, которое ты давно откладываешь. Бьёшь по нему маленькими шагами, на это есть 7 дней.</p></div>' +
    '<div class="card" style="--sc:#8FA0FF"><div class="cap">2 или 3 раза в неделю</div><h2>Тренировка «Синди»</h2><p>Карточка «Тело» на вкладке «Сегодня». Внутри таймер, круги, показ каждого движения и голос тренера.</p></div>' +
    '<div class="card" style="--sc:var(--honey)"><div class="cap">Само собой</div><p style="margin-top:10px">Двор растёт от каждого сдержанного слова. Неделя, фильм месяца и итоги года собираются на вкладке «Путь».</p></div>' +
    '<p class="step-p" style="margin-top:18px">Не знаешь, куда записать? Кнопка «Записать» внизу справа сама отведёт.</p><button class="btn" data-a="closeOver">Понятно</button>');
}

function init(h){
  H = h; D = h.D;
  return {
    gdPlus: () => { H.haptic(); plus(); }, gdHow: how,
    gdGo: el => { H.haptic(); const f = GO[el.dataset.v]; if (el.dataset.v === 'mark' && !(D.days[H.today()] || {}).promise) return GO.day(); if (f) f(); },
    gdAll: () => { D.startOpen = !D.startOpen; H.save(); H.render(); }, gdHide: () => { D.startHide = true; H.save(); H.render(); H.toast('Все подсказки: «Записать», внизу «Как тут всё устроено»'); },
    gdTip: el => { D.tips = Object.assign({}, D.tips); D.tips[el.dataset.v] = 1; H.save(); H.render(); }
  };
}
window.Guide = {init, start, tip};
})();
