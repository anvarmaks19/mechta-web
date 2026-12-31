/* Мечта 9: «Подобрать фото» к мечте, цели, деньгам и кадрам фильма.
   Источники: Pinterest внутри приложения (window.__CAPS.pin), подсказки Pexels (__CAPS.photos, нужен бесплатный ключ), галерея.
   На старой установке (__CAPS нет) остаётся только галерея.
   API: Photo.init(H) → действия; Photo.open({title, q, max, add}); Photo.row(src); Photo.lock(). */
(function(){
'use strict';
let H = null, D = null, cx = null, list = [], sel = [], page = 1, tok = 0, busy = false;
const $ = s => document.querySelector(s), esc = s => H.esc(s), caps = () => window.__CAPS || {};
const MAX = 4;

/* ---------- что искать ---------- */
const STOP = new Set('я ты он она мы вы они мой моя моё мои моего моей моих своя свой своё свои своего своей меня мне мной нас нам наш наша наши это этот эта эти тот та те что чтобы как когда где куда уже ещё еще очень просто каждый каждое каждая каждую каждые день утро утром вечером буду будет будут быть есть был была было были живу хочу могу нужно надо стать стал стала через год года лет и а но да или в во на с со у к ко по о об от до из за для без под над при не ни бы же ли все всё весь вся всех сам сама само пью утрам вечерам рядом каждым'.split(' '));
const PRE = /^(в|на|у|с|со|для|без|под|над|из)$/, VERB = /([аяе]ю|ть|ться|тись|йти|усь|юсь)$/;
function words(t){
  const s = String(t || '').split(/[.!?\n]/).map(x => x.trim()).filter(Boolean)[0] || '';
  const w = s.toLowerCase().match(/[a-zа-яё0-9-]+/gi) || [], out = []; let n = 0, pre = '';
  for (const x of w){
    if (PRE.test(x)){ pre = x; continue; }
    if (x.length < 3 || STOP.has(x) || VERB.test(x)){ pre = ''; continue; }
    if (pre && n) out.push(pre); pre = ''; out.push(x); if (++n >= 4) break;
  }
  return n ? out.join(' ') : w.slice(0, 4).join(' ');
}
async function better(text, my){
  if (!H.hasAI() || !text) return;
  const r = await H.ask('Ты подбираешь поисковый запрос для Pinterest. Верни ТОЛЬКО запрос: 2–5 русских слов, предметы, место и настроение, которые можно увидеть на красивом фото. Без кавычек, точек, глаголов и абстракций. Пример: «Хочу быть свободным и жить у моря» → терраса у моря утро кофе', 'Мечта или цель: ' + text.slice(0, 500), 1000, 'low');
  const f = $('#pq'), q = String(r || '').split('\n')[0].replace(/[«»".]/g, '').trim();
  if (my !== tok || !f || f.dataset.own || !q || q.length > 70) return;
  f.value = q; f.dispatchEvent(new Event('input', {bubbles:true})); delete f.dataset.own;
  if (caps().photos) load(true);
}

/* ---------- окно ---------- */
function open(o){
  cx = Object.assign({max: MAX}, o); list = []; sel = []; page = 1; busy = false; const my = ++tok;
  if (!caps().pin) return fromPhone();
  const q = words(cx.q), ph = caps().photos;
  H.sheet('<h1 class="step-h">Подобрать фото</h1>' + (cx.title ? '<p class="step-p">' + esc(cx.title) + '</p>' : '') +
    '<textarea class="field one" rows="1" id="pq" maxlength="70" placeholder="Что должно быть на фото?">' + esc(q) + '</textarea>' +
    (ph ? '<div id="pgrid"></div>' : '') +
    '<button class="btn' + (ph ? ' ghost' : '') + '" data-a="phPin">Искать в Pinterest</button><button class="btn ghost" data-a="phPhone">Из галереи телефона</button>' +
    '<p class="step-p" style="font-size:13.5px">В первый раз Pinterest попросит войти, лучше по почте и паролю. Не хочешь входить? Сохрани фото из приложения Pinterest в галерею и возьми оттуда.</p>' +
    (ph ? '' : '<button class="link" data-a="phKey" style="width:100%">Хочу, чтобы фото предлагались сами</button>'));
  const f = $('#pq'); f.addEventListener('input', e => { if (e.isTrusted) f.dataset.own = 1; }); f.addEventListener('change', () => { if (caps().photos && f.isConnected && f.dataset.own) load(true); });
  if (ph) load(true); better(cx.q, my);
}
const query = () => (($('#pq') || {}).value || '').trim();
async function load(reset){
  const q = query(), g = $('#pgrid'); if (!g) return;
  if (!q){ g.innerHTML = ''; return; }
  if (reset){ list = []; sel = []; page = 1; } const my = tok, p = page, was = q;
  if (reset) g.innerHTML = '<div class="ph-grid">' + '<i class="ph-w"></i>'.repeat(9) + '</div>';
  const r = await H.call('photos', {q, page: p});
  if (my !== tok || !$('#pgrid') || was !== query()) return;
  if (!r.ok){ g.innerHTML = '<p class="step-p">' + (r.code === 401 || r.code === 403 ? 'Ключ Pexels не подошёл. <button class="link" data-a="phKey">Проверить ключ</button>' : 'Подсказки не загрузились. Проверь интернет.') + '</p>'; return; }
  list = list.concat(r.list || []); draw();
}
function draw(){
  const g = $('#pgrid'); if (!g) return;
  if (!list.length){ g.innerHTML = '<p class="step-p">По этим словам ничего не нашлось. Попробуй проще: «дом у моря».</p>'; return; }
  g.innerHTML = '<div class="ph-grid">' + list.map((x, i) => '<button type="button" class="ph-c' + (sel.includes(i) ? ' on' : '') + '" data-a="phSel" data-i="' + i + '" aria-pressed="' + sel.includes(i) + '" aria-label="Фото ' + (i + 1) + '"><img src="' + esc(x.small) + '" alt="" loading="lazy"></button>').join('') + '</div>' +
    '<div class="links"><button class="link" data-a="phMore">Ещё фото</button><button class="link" data-a="phSite">Фото: Pexels</button></div>' +
    (sel.length ? '<button class="btn" data-a="phTake"' + (busy ? ' disabled' : '') + '>' + (busy ? 'Сохраняю фото' : 'Взять в фильм: ' + sel.length) + '</button>' : '');
}
function finish(names){
  if (!names.length || !cx) return;
  cx.add(names); const n = names.length;
  H.closeSheet(); H.save(); H.refresh(); H.haptic('success');
  H.toast(n === 1 ? 'Фото в фильме мечты' : 'В фильме мечты: ' + n + ' фото');
}
async function fromPhone(){ const c = cx, n = await H.pickPhotos(c.max); if (n.length){ cx = c; finish(n); } }
async function pin(){
  const c = cx, f = $('#pq'); if (f) f.blur();
  const r = await H.call('pinterest', {q: query(), max: c.max});
  if (r.ok && r.names && r.names.length){ cx = c; finish(r.names); }
}
async function take(){
  if (busy || !sel.length) return; busy = true; draw(); const my = tok, c = cx;
  const rs = await Promise.all(sel.map(i => H.call('grab', {urls: [list[i].big, list[i].small]})));
  const names = rs.filter(r => r.ok && r.name).map(r => r.name); busy = false;
  if (my !== tok || !$('#pgrid')){ names.forEach(n => H.delFile(n)); return; }
  if (!names.length){ draw(); H.toast('Фото не скачались. Проверь интернет'); return; }
  cx = c; finish(names);
}

/* ---------- ключ Pexels ---------- */
let again = null;
function keySheet(){
  again = cx; tok++;
  H.sheet('<h1 class="step-h">Фото подбираются сами</h1><p class="step-p">Приложение будет показывать 9 фото под твою мечту из Pexels, это бесплатный фотобанк. Нужен бесплатный ключ, один раз:</p>' +
    '<ol class="ph-ol"><li>Открой сайт и зарегистрируйся.</li><li>Нажми «Your API Key» и скопируй ключ.</li><li>Вставь его сюда.</li></ol><button class="btn ghost" data-a="phKeySite">Открыть Pexels</button>' +
    '<input class="field" id="pk" placeholder="Ключ Pexels" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn" data-a="phKeySave">Сохранить</button>' +
    (caps().photos ? '<button class="link" data-a="phKeyDrop" style="width:100%">Убрать ключ</button>' : '') + '<p class="step-p" style="font-size:13.5px">Ключ хранится только на этом телефоне.</p>');
}
async function keySave(){
  const k = $('#pk').value.trim(); if (!/^[\w-]{20,}$/.test(k)){ H.toast('Это не похоже на ключ'); return; }
  await H.call('setPhotoKey', {key: k});
  const r = await H.call('photos', {q: 'море', page: 1});
  if (!r.ok && (r.code === 401 || r.code === 403)){ await H.call('setPhotoKey', {key: ''}); caps().photos = false; H.toast('Pexels не принял этот ключ'); return; }
  caps().photos = true; H.toast('Готово, фото будут подбираться сами'); if (again) open(again); else H.closeSheet();
}

/* ---------- куда кладём: кадр фильма, привязанный к мечте, цели или сумме ---------- */
const first = t => { t = String(t || '').trim(); const s = (t.match(/^[^.!?\n]+[.!?]?/) || [t])[0].trim(); return s.length > 120 ? s.slice(0, s.lastIndexOf(' ', 118)) + '…' : s; };
const SRC = {
  dream: {act: 'future', title: 'К жизни через год', text: () => D.dream},
  month: {act: 'turn', title: 'К цели на 30 дней', text: () => D.month.promise},
  money: {act: 'future', title: 'К сумме мечты', text: () => D.money && D.money.goal ? D.money.goal.t : ''}
};
const framesOf = src => D.film.filter(f => f && f.src === src);
function put(src, names){
  const s = SRC[src]; let rest = names.slice();
  framesOf(src).forEach(f => { f.imgs = f.imgs || []; while (rest.length && f.imgs.length < MAX) f.imgs.push(rest.shift()); f.img = f.imgs[0] || ''; });
  if (!rest.length) return;
  const rank = a => ['now', 'turn', 'future'].indexOf(a); let at = -1; D.film.forEach((x, i) => { if (rank(x.act) <= rank(s.act)) at = i; });
  D.film.splice(at + 1, 0, {id: H.uid('f'), src, img: rest[0], imgs: rest, act: s.act, text: first(s.text()), voice: '', dur: 0});
}
function forSrc(src){
  const s = SRC[src]; if (!s) return;
  if (!String(s.text() || '').trim()) return H.toast('Сначала напиши пару слов');
  open({title: s.title + ': ' + first(s.text()), q: s.text(), max: MAX, add: n => put(src, n)});
}
/* ряд выбранных фото и кнопка на карточке */
function row(src){
  if (!String(SRC[src].text() || '').trim()) return '';
  const im = [].concat(...framesOf(src).map(f => f.imgs || []));
  return '<div class="ph-row">' + im.slice(-3).map(n => '<i data-img="' + esc(n) + '"></i>').join('') + '<button type="button" class="ph-add" data-a="phFor" data-v="' + src + '"><svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="14" rx="3"/><path d="M4 16.5l5-5 4 4 2.5-2.5 4.5 4"/></svg>' + (im.length ? 'Ещё фото' : 'Подобрать фото') + '</button></div>';
}

/* ---------- дело дня на экране блокировки ---------- */
let was = null;
function lock(){
  if (!caps().lock || !D.onb) return;
  const d = D.days[H.today()] || {}, on = d.promise && d.kept == null && !D.lockOff, s = on ? d.promise : '';
  if (s === was) return; was = s;
  H.post({type: 'lock', text: s, note: 'Твоё слово на сегодня'});
}
const settings = () => (caps().lock ? '<button class="opt' + (D.lockOff ? '' : ' sel') + '" style="width:100%;margin-top:12px" data-a="phLock"><small>Экран блокировки</small>' + (D.lockOff ? 'Не показывать дело дня' : 'Показывать дело дня') + '</button>' : '');

function init(h){
  H = h; D = h.D;
  return {
    phFor: el => { H.haptic(); if (el.dataset.save && window.__saveText) window.__saveText(); forSrc(el.dataset.v); },
    phPin: pin, phPhone: fromPhone, phTake: take, phKey: keySheet, phKeySave: keySave,
    phSel: el => { const i = +el.dataset.i, k = sel.indexOf(i); if (busy) return; if (k >= 0) sel.splice(k, 1); else if (sel.length < cx.max) sel.push(i); else return H.toast('В один кадр до ' + cx.max + ' фото'); H.haptic(); draw(); },
    phMore: () => { page++; load(false); },
    phSite: () => H.post({type: 'open', url: 'https://www.pexels.com/ru-ru/'}), phKeySite: () => H.post({type: 'open', url: 'https://www.pexels.com/ru-ru/api/'}),
    phKeyDrop: async () => { await H.call('setPhotoKey', {key: ''}); caps().photos = false; if (again) open(again); else H.closeSheet(); },
    phLock: el => { D.lockOff = !D.lockOff; H.save(); el.classList.toggle('sel', !D.lockOff); el.innerHTML = '<small>Экран блокировки</small>' + (D.lockOff ? 'Не показывать дело дня' : 'Показывать дело дня'); lock(); }
  };
}
window.Photo = {init, open, row, lock, settings, _words: words};
})();
