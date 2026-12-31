/* Мечта 9: «Подобрать фото» к мечте, цели, деньгам и кадрам фильма.
   Источники: Pinterest внутри приложения (window.__CAPS.pin), подсказки без ключа (Openverse), галерея.
   У кого уже есть ключ Pexels (__CAPS.photos), подсказки идут оттуда; новые ключи Pexels с конца 2026 не выдаёт, поэтому ссылки на ключ больше нет.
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
  if (!H.hasAI() || !text) return load(true);
  const r = await H.ask('Ты подбираешь поисковый запрос для красивого фото. Верни ТОЛЬКО одну строку: русский запрос, знак |, английский запрос. Русский: 2–5 слов, предметы, место и настроение, которые можно увидеть на фото. Английский: 1–3 простых слова, самое главное первым. Без кавычек, точек, глаголов и абстракций. Пример: «Хочу быть свободным и жить у моря» → терраса у моря утро кофе | sea terrace', 'Мечта или цель: ' + text.slice(0, 500), 1000, 'low');
  const f = $('#pq'), p = String(r || '').split('\n')[0].replace(/[«»".]/g, '').split('|').map(x => x.trim()), q = p[0];
  if (my !== tok || !f || f.dataset.own) return;
  if (q && q.length <= 70){ f.value = q; f.dispatchEvent(new Event('input', {bubbles:true})); delete f.dataset.own; if (/^[a-z][a-z -]{1,40}$/i.test(p[1] || '')) EN[q.toLowerCase()] = p[1].toLowerCase(); }
  load(true);
}

/* ---------- подсказки без ключа: открытая библиотека Openverse ----------
   Понимает только английский, без регистрации даёт 10 поисков в день на адрес: ответы храним неделю. */
const EN = {}, OV = 'https://api.openverse.org/v1/images/', STORE = 'ph_ov1', WEEK = 7 * 864e5;
const DICT = [['house', /^(дом|дома|доме|домик|коттедж|вилл)/], ['apartment interior', /^(квартир|интерьер|ремонт)/], ['cozy room', /^(комнат|уют|спальн|гостин)/], ['kitchen', /^кухн/], ['window', /^ок(но|на|не|он)/], ['terrace', /^(террас|веранд|балкон)/], ['garden', /^(сад$|сада|саду|садом|цвет)/],
  ['sea', /^(мор[еяю]|морск|океан|побереж)/], ['beach', /^пляж/], ['mountains', /^(гор[ыае]$|горах|горы|горн)/], ['forest', /^лес/], ['lake', /^озер/], ['river', /^рек[аиу]/], ['sunset', /^закат/], ['sunrise', /^(рассвет|восход)/], ['snow', /^(снег|снеж|зим)/], ['desert', /^пустын/], ['nature', /^природ/],
  ['car', /^(машин|авто|тачк|bmw|mercedes|tesla)/], ['motorcycle', /^мотоцикл/], ['bicycle', /^велосипед/], ['airplane', /^(самол[её]т|пол[её]т)/], ['yacht', /^(яхт|лодк|корабл)/], ['travel', /^(путешеств|поездк|отпуск|туризм)/], ['city', /^город/], ['paris', /^париж/], ['london', /^лондон/], ['new york', /^нью/], ['istanbul', /^стамбул/], ['dubai', /^дуба/], ['japan', /^япон/], ['italy', /^итал/],
  ['fitness', /^(спорт|тренир|фитнес|тело|мышц|пресс$|зал$)/], ['running', /^(бег|марафон|пробеж)/], ['tennis', /^теннис/], ['football', /^футбол/], ['swimming', /^(плаван|бассейн)/], ['yoga', /^йог/], ['family', /^(семь|родител|мам|пап)/], ['children', /^(дет[ия]|реб[её]н|сын|доч)/], ['couple', /^(любов|пара$|отношен|девушк|жен[аыо])/], ['wedding', /^свадьб/], ['friends', /^друз/],
  ['office', /^(офис|работ|бизнес|компани)/], ['laptop', /^(ноутбук|компьютер|программ)/], ['money', /^(деньг|миллион|доход|богат|доллар)/], ['books', /^(книг|чтен|библиотек)/], ['university', /^(универ|уч[её]б|студент|диплом)/], ['stage', /^(сцен|выступ|публик)/], ['microphone', /^(микрофон|подкаст)/], ['guitar', /^гитар/], ['piano', /^(пианин|роял)/], ['music', /^музык/], ['camera', /^(камер|видео|фотограф|блог)/], ['painting', /^(картин|рисов|живопис)/],
  ['coffee', /^кофе/], ['breakfast', /^завтрак/], ['restaurant', /^ресторан/], ['food', /^(еда|еды|кулинар)/], ['dog', /^(собак|щен)/], ['cat', /^(кот$|кота|кошк|кот[её]н)/], ['horse', /^(лошад|кон[ья])/], ['suit', /^костюм/], ['watch', /^часы/], ['morning', /^утр/], ['night', /^ноч/], ['stars', /^(зв[её]зд|космос)/]];
async function english(q){
  const k = q.toLowerCase(); if (/^[a-z0-9 -]+$/i.test(q)) return k; if (EN[k]) return EN[k];
  const own = [...new Set((k.match(/[a-zа-яё]+/gi) || []).map(w => (DICT.find(d => d[1].test(w)) || [''])[0]).filter(Boolean))].slice(0, 2).join(' ');
  if (H.hasAI()){
    const r = String(await H.ask('Переведи запрос для поиска фото на английский. Верни ТОЛЬКО 1–3 простых слова, самое главное первым.', q, 300, 'low') || '').split('\n')[0].replace(/[^a-z -]/gi, '').trim().toLowerCase();
    if (r && r.length <= 40) return EN[k] = r;
  }
  return own;
}
const kept = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch(e){ return {}; } };
async function ask1(en){
  const box = kept(), c = box[en]; if (c && Date.now() - c.t < WEEK) return {ok:true, list:c.l};
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(OV + '?' + new URLSearchParams({q: en, source: 'stocksnap,flickr', category: 'photograph', page_size: 20}), {signal: ctl.signal});
    if (!r.ok) return {ok:false, code:r.status};
    const l = ((await r.json()).results || []).sort((a, b) => (b.source === 'stocksnap') - (a.source === 'stocksnap')).filter(x => x.thumbnail && /^https:/.test(x.url)).map(x => ({small: x.thumbnail, big: x.url}));
    box[en] = {t: Date.now(), l}; const ks = Object.keys(box).sort((a, b) => box[b].t - box[a].t); ks.slice(30).forEach(x => delete box[x]);
    try { localStorage.setItem(STORE, JSON.stringify(box)); } catch(e){}
    return {ok:true, list:l};
  } catch(e){ return {ok:false, code:0}; } finally { clearTimeout(t); }
}
async function free(q){
  const en = await english(q); if (!en) return {ok:true, list:[]};
  const a = await ask1(en); if (!a.ok || a.list.length >= 6 || !en.includes(' ')) return a;
  const b = await ask1(en.split(' ')[0]); return {ok:true, list: a.list.concat((b.list || []).filter(x => !a.list.some(y => y.big === x.big)))};
}

/* ---------- окно ---------- */
function open(o){
  cx = Object.assign({max: MAX}, o); list = []; sel = []; page = 1; busy = false; const my = ++tok;
  if (!caps().pin) return fromPhone();
  const q = cx.exact ? String(cx.q).slice(0, 70) : words(cx.q); if (cx.en) EN[q.toLowerCase()] = cx.en;
  H.sheet('<h1 class="step-h">Подобрать фото</h1>' + (cx.title ? '<p class="step-p">' + esc(cx.title) + '</p>' : '') +
    (cx.own ? '<p class="step-p"><b>Здесь сильнее всего сработает твоё настоящее фото из галереи.</b></p>' : '') +
    '<textarea class="field one" rows="1" id="pq" maxlength="70" placeholder="Что должно быть на фото?">' + esc(q) + '</textarea>' +
    '<div id="pgrid"></div><button class="btn ghost" data-a="phPin">Искать в Pinterest</button><button class="btn' + (cx.own ? '' : ' ghost') + '" data-a="phPhone">Из галереи телефона</button>' + (cx.next ? '<button class="link" data-a="phSkip" style="width:100%">Пропустить сцену</button>' : '') +
    '<p class="step-p" style="font-size:13.5px">Pinterest один раз попросит войти по почте и паролю, через Google не пустит. Не хочешь входить? Сохрани фото из приложения Pinterest в галерею и возьми оттуда.</p>');
  const f = $('#pq'); f.addEventListener('input', e => { if (e.isTrusted) f.dataset.own = 1; }); f.addEventListener('change', () => { if (f.isConnected && f.dataset.own) load(true); });
  wait(); if (cx.exact) load(true); else better(cx.q, my);
}
const query = () => (($('#pq') || {}).value || '').trim();
const wait = () => { const g = $('#pgrid'); if (g) g.innerHTML = '<div class="ph-grid">' + '<i class="ph-w"></i>'.repeat(9) + '</div>'; };
async function load(reset){
  const q = query(), g = $('#pgrid'); if (!g) return;
  if (!q){ g.innerHTML = ''; return; }
  if (reset){ list = []; sel = []; page = 1; } const my = tok, p = page, was = q;
  if (reset) wait();
  const own = caps().photos, r = own ? await H.call('photos', {q, page: p}) : await free(q);
  if (my !== tok || !$('#pgrid') || was !== query()) return;
  if (!r.ok){ g.innerHTML = '<p class="step-p">' + (r.code === 401 || r.code === 403 ? 'Ключ Pexels не подошёл. <button class="link" data-a="phKey">Проверить ключ</button>' : r.code === 429 ? 'На сегодня бесплатные подсказки закончились, завтра появятся снова. Пока возьми фото из Pinterest или галереи.' : 'Подсказки не загрузились. Проверь интернет.') + '</p>'; return; }
  list = list.concat(r.list || []); shown = own ? list.length : 9; draw();
}
let shown = 9;
function draw(){
  const g = $('#pgrid'); if (!g) return;
  if (!list.length){ g.innerHTML = '<p class="step-p">По этим словам ничего не нашлось. Попробуй проще: «дом у моря».</p>'; return; }
  g.innerHTML = '<div class="ph-grid">' + list.slice(0, shown).map((x, i) => '<button type="button" class="ph-c' + (sel.includes(i) ? ' on' : '') + '" data-a="phSel" data-i="' + i + '" aria-pressed="' + sel.includes(i) + '" aria-label="Фото ' + (i + 1) + '"><img src="' + esc(x.small) + '" alt="" loading="lazy"></button>').join('') + '</div>' +
    '<div class="links">' + (caps().photos || shown < list.length ? '<button class="link" data-a="phMore">Ещё фото</button>' : '<span></span>') + '<button class="link" data-a="phSite">Фото: ' + (caps().photos ? 'Pexels' : 'Openverse') + '</button></div>' +
    (sel.length ? '<button class="btn" data-a="phTake"' + (busy ? ' disabled' : '') + '>' + (busy ? 'Сохраняю фото' : 'Взять в фильм: ' + sel.length) + '</button>' : '');
}
function finish(names){
  if (!names.length || !cx) return;
  cx.add(names); const n = names.length, go = cx.next; if (go){ H.save(); H.haptic('success'); return go(); }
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
/* последнее фото цели: им рисуется карточка «Деньги на мечту» */
const last = src => { const im = [].concat(...framesOf(src).map(f => f.imgs || [])); return im[im.length - 1] || ''; };
/* ряд выбранных фото и кнопка на карточке */
function row(src){
  if (!String(SRC[src].text() || '').trim()) return '';
  const im = [].concat(...framesOf(src).map(f => f.imgs || []));
  return '<div class="ph-row">' + im.slice(-3).map(n => '<i data-img="' + esc(n) + '" data-a="fmView" data-n="' + esc(n) + '" role="button" aria-label="Открыть фото"></i>').join('') + '<button type="button" class="ph-add" data-a="phFor" data-v="' + src + '"><svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="14" rx="3"/><path d="M4 16.5l5-5 4 4 2.5-2.5 4.5 4"/></svg>' + (im.length ? 'Ещё фото' : 'Подобрать фото') + '</button></div>';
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
    phSkip: () => { if (cx && cx.next) cx.next(); }, phPin: pin, phPhone: fromPhone, phTake: take, phKey: keySheet, phKeySave: keySave,
    phSel: el => { const i = +el.dataset.i, k = sel.indexOf(i); if (busy) return; if (k >= 0) sel.splice(k, 1); else if (sel.length < cx.max) sel.push(i); else return H.toast('В один кадр до ' + cx.max + ' фото'); H.haptic(); draw(); },
    phMore: () => { if (!caps().photos){ shown += 9; return draw(); } page++; load(false); },
    phSite: () => H.post({type: 'open', url: caps().photos ? 'https://www.pexels.com/ru-ru/' : 'https://openverse.org/'}), phKeySite: () => H.post({type: 'open', url: 'https://www.pexels.com/ru-ru/api/'}),
    phKeyDrop: async () => { await H.call('setPhotoKey', {key: ''}); caps().photos = false; if (again) open(again); else H.closeSheet(); },
    phLock: el => { D.lockOff = !D.lockOff; H.save(); el.classList.toggle('sel', !D.lockOff); el.innerHTML = '<small>Экран блокировки</small>' + (D.lockOff ? 'Не показывать дело дня' : 'Показывать дело дня'); lock(); }
  };
}
window.Photo = {init, open, row, last, lock, settings, _words: words};
})();
