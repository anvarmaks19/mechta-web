/* Мечта 4: фильм мечты → письмо из будущего → одно обещание → вечером «сдержал» + доказательство. */
(function(){
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const A = (window.M && window.M.audio) || {sfx(){}, unlock(){}, setMusic(){}, setSound(){}};

/* ---------- даты ---------- */
const pad = n => String(n).padStart(2,'0');
const dkey = d => d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse = k => { const [y,m,d] = String(k).split('-').map(Number); return new Date(y,(m||1)-1,d||1,12); };
const today = () => dkey(new Date());
const addDays = (k,n) => { const d = parse(k); d.setDate(d.getDate()+n); return dkey(d); };
const between = (a,b) => Math.round((parse(b)-parse(a))/864e5);
const MONTHS = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
const MONTHS_N = ['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'];
const WD = ['воскресенье','понедельник','вторник','среда','четверг','пятница','суббота'];
const WDS = ['вс','пн','вт','ср','чт','пт','сб'];
const human = k => { const d = parse(k); return d.getDate()+' '+MONTHS[d.getMonth()]; };
const plural = (n, a, b, c) => { n = Math.abs(n) % 100; const n1 = n % 10; if (n > 10 && n < 20) return c; if (n1 > 1 && n1 < 5) return b; if (n1 === 1) return a; return c; };
const rnd = a => a[Math.floor(Math.random()*a.length)];
let seq = 0;
const uid = p => (p||'x') + Date.now().toString(36) + (seq++).toString(36);

/* ---------- мост ---------- */
const NATIVE = !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.app);
const cbs = {}; let cbn = 0;
window.__res = (id, p) => { const f = cbs[id]; delete cbs[id]; if (f) f(p || {}); };
function post(m){ try { if (NATIVE) window.webkit.messageHandlers.app.postMessage(m); } catch(e){} }
function call(type, m){
  return new Promise(res => {
    const id = ++cbn; cbs[id] = res;
    m = Object.assign({type, cb:id}, m||{});
    if (NATIVE) post(m); else mock(m);
  });
}
/* браузерная проба без айфона */
const memFiles = {};
let mockRec = null;
function mock(m){
  const r = p => setTimeout(() => window.__res(m.cb, p), 60);
  switch (m.type){
    case 'putFile': memFiles[m.name] = m.b64; try{ localStorage.setItem('f_'+m.name, m.b64); }catch(e){} r({ok:true}); break;
    case 'getFile': { const v = memFiles[m.name] || localStorage.getItem('f_'+m.name); r(v ? {ok:true, url:v} : {ok:false}); break; }
    case 'recStart': mockRec = Date.now(); r({ok:true}); break;
    case 'recStop': r({ok:true, name:m.name||'v.m4a', dur:(Date.now()-(mockRec||Date.now()))/1000, text: window.__MOCKTEXT || 'Сегодня наконец позвонить получилось, неделю это откладывалось.'}); break;
    case 'play': setTimeout(() => window.__res(m.cb, {ok:true, ended:true}), 2200); break;
    case 'setKey': localStorage.setItem('mk', m.key||''); window.__HASKEY = !!m.key; r({ok:true, has:!!m.key}); break;
    case 'ai': if (window.__MOCKAI) setTimeout(() => window.__res(m.cb, {ok:true, text: window.__MOCKAI(m)}), 900); else r({ok:false, err:'nokey'}); break;
    default: r({ok:true});
  }
}
const haptic = s => post({type:'haptic', style:s||'light'});

/* ---------- данные ---------- */
let S0 = (window.__SAVED && typeof window.__SAVED === 'object') ? window.__SAVED : (()=>{ try { return JSON.parse(localStorage.getItem('dream_v1')); } catch(e){ return null; } })();
const S = (S0 && typeof S0 === 'object' && !Array.isArray(S0)) ? S0 : {};
function fresh(){
  const t = today();
  return {start:t, onb:false, name:'', gender:'', dream:'', film:[], boss:null, bossLog:[], stake:'',
    rewards:['Кофе в любимом месте','Вечер кино','Вещь из списка желаний','Час на что угодно без вины'],
    month:{start:t, promise:''}, months:[], days:{}, kept:0, lastBonus:null,
    settings:{morning:'08:00', evening:'21:30', notify:true}};
}
const firstV4 = !(S.m4 && typeof S.m4 === 'object' && S.m4.settings && typeof S.m4.settings === 'object');
const oldM4 = (S.m4 && typeof S.m4 === 'object' && !Array.isArray(S.m4)) ? S.m4 : {};
const hadGender = 'gender' in oldM4;
S.m4 = Object.assign(fresh(), (S.m4 && typeof S.m4 === 'object' && !Array.isArray(S.m4)) ? S.m4 : {});
const D = S.m4;
function sane(){
  ['film','bossLog','months','rewards'].forEach(k => { if (!Array.isArray(D[k])) D[k] = []; });
  if (window.Film) Film.migrate(D);
  if (!D.days || typeof D.days !== 'object' || Array.isArray(D.days)) D.days = {};
  if (D.boss && typeof D.boss !== 'object') D.boss = null;
  if (D.boss && !Array.isArray(D.boss.hits)) D.boss.hits = [];
  if (D.boss && !D.boss.since) D.boss.since = today();
  D.kept = +D.kept || 0;
}
sane();
/* имя и род: в данных до Мечты 5 их нет — это данные первого владельца, оставляем ему прежнее имя и мужской род */
let migratedName = false;
if (D.onb && !(typeof D.name === 'string' && D.name.trim())){
  D.name = 'Макс'; migratedName = true;
  if (!hadGender) D.gender = 'm';
  /* темы, которые раньше были зашиты в промпты: теперь это личная настройка в данных */
  if (!Array.isArray(D.avoid)) D.avoid = ['математ', 'учени', 'репетит', 'SAT', 'ДТМ', 'DTM', 'экзамен'];
}
if (!Array.isArray(D.avoid)) D.avoid = [];
if (typeof D.name !== 'string') D.name = '';
if (D.gender !== 'm' && D.gender !== 'f') D.gender = '';
D.settings = Object.assign(fresh().settings, (D.settings && typeof D.settings === 'object') ? D.settings : {});
/* перенос времени из Мечты 3, если в v4 его ещё не настраивали */
if (firstV4 && S.settings && typeof S.settings === 'object'){
  const hm = v => typeof v === 'string' && /^\d{1,2}:\d{2}$/.test(v) ? v.padStart(5,'0') : null;
  if (hm(S.settings.morning)) D.settings.morning = hm(S.settings.morning);
  if (hm(S.settings.evening)) D.settings.evening = hm(S.settings.evening);
}
if (!D.month || typeof D.month !== 'object') D.month = {start:today(), promise:''};
if (!D.month.start) D.month.start = today();
if (!D.dream && Array.isArray(S.goals) && S.goals.length){
  const t = S.goals.filter(g => !g.archived).map(g => g.title).filter(Boolean).slice(0,4);
  if (t.length) D.dreamHint = 'Мои цели из прошлой версии: ' + t.join(', ') + '.';
}
/* восстановление из копии: объекты S и D остаются теми же, меняется содержимое */
function replace(data){
  Object.keys(D).forEach(k => { delete D[k]; }); Object.assign(D, fresh(), data.m4);
  Object.keys(S).forEach(k => { if (k !== 'm4') delete S[k]; }); Object.keys(data).forEach(k => { if (k !== 'm4' && k !== '__proto__') S[k] = data[k]; });
  sane(); if (typeof D.name !== 'string') D.name = ''; if (D.gender !== 'm' && D.gender !== 'f') D.gender = '';
  if (!Array.isArray(D.avoid)) D.avoid = [];
  D.settings = Object.assign(fresh().settings, (D.settings && typeof D.settings === 'object') ? D.settings : {});
  if (!D.month || typeof D.month !== 'object') D.month = {start:today(), promise:''}; if (!D.month.start) D.month.start = today();
  Object.keys(D.days).forEach(k => { if (!/^\d{4}-\d\d-\d\d$/.test(k) || !D.days[k] || typeof D.days[k] !== 'object') delete D.days[k]; });
  Object.keys(urlCache).forEach(k => { delete urlCache[k]; });
  tab = 'today'; shownTab = ''; worldPhoto = null;
}
let saveT = 0;
function save(){
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    const s = JSON.stringify(S);
    if (NATIVE) post({type:'save', data:s}); else try { localStorage.setItem('dream_v1', s); } catch(e){}
  }, 120);
  planNotifications();
}
/* род для обращений: g('сделал', 'сделала', 'нейтрально без рода') */
const g = (m, f, n) => D.gender === 'f' ? f : D.gender === 'm' ? m : n;
const nameOf = () => String(D.name || '').trim();
const keptWord = () => g('Сдержал', 'Сдержала', 'Готово');
const keptAsk = () => g('сдержал?', 'сдержала?', 'получилось?');
const day = k => { k = k || today(); return D.days[k] || (D.days[k] = {}); };
const dayIf = k => D.days[k || today()] || null;

/* ---------- медиа ---------- */
const urlCache = {};
async function fileUrl(name, mime){
  if (!name) return '';
  if (urlCache[name]) return urlCache[name];
  const r = await call('getFile', {name, mime: mime || 'image/jpeg'});
  if (r.ok) urlCache[name] = r.url;
  return r.ok ? r.url : '';
}
function hydrate(root){
  (root || document).querySelectorAll('[data-img]').forEach(async el => {
    const u = await fileUrl(el.dataset.img);
    if (u) el.style.backgroundImage = 'url("'+u+'")';
  });
}
/* одно фото: имя файла; pickPhotos(n): до n фото за раз, список имён */
const pickPhoto = () => pickPhotos(1).then(a => a[0] || null);
function pickPhotos(max){
  return new Promise(res => {
    const inp = $('#pick'); inp.value = ''; inp.multiple = max > 1;
    inp.onchange = async () => {
      const out = [];
      for (const f of Array.from(inp.files || []).slice(0, max)){ const n = await storePhoto(f); if (n) out.push(n); }
      res(out);
    };
    inp.click();
  });
}
function storePhoto(f){
  return new Promise(res => {
      const fr = new FileReader();
      fr.onload = () => {
        const img = new Image();
        img.onload = async () => {
          const max = 1280, k = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement('canvas'); c.width = Math.round(img.width*k); c.height = Math.round(img.height*k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          const url = c.toDataURL('image/jpeg', .82);
          const name = uid('p') + '.jpg';
          const r = await call('putFile', {name, b64: url});
          if (!r.ok) { toast('Не получилось сохранить фото'); return res(null); }
          urlCache[name] = url; res(name);
        };
        img.onerror = () => res(null);
        img.src = fr.result;
      };
      fr.onerror = () => res(null);
      fr.readAsDataURL(f);
  });
}
let playing = null;
function playVoice(name){
  return new Promise(res => {
    if (!name) return res();
    if (playing) post({type:'stopPlay'});
    playing = name;
    call('play', {name}).then(() => { if (playing === name) playing = null; res(); });
  });
}
let playAllTok = 0, playAllOn = false;
function stopVoice(){ playAllTok++; if (playing) { playing = null; post({type:'stopPlay'}); } }

/* ---------- ИИ ---------- */
const hasAI = () => !!window.__HASKEY;
const cctx = () => Coach.context(D, {now: new Date()});
async function ask(system, user, maxTokens, effort){
  if (!hasAI()) return null;
  const r = await call('ai', {system, user, maxTokens: maxTokens || 1500, effort: effort || 'low'});
  if (!r.ok) { if (r.err && r.err !== 'nokey') toast('ИИ не ответил: ' + String(r.err).slice(0,60)); return null; }
  return r.text;
}
/* ---------- мелочи для текста ---------- */
function sentences(t){ return String(t||'').split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(s => s.length > 3); }
const dayNo = () => between('2024-01-01', today());
const trimEnd = s => String(s||'').trim().replace(/[.!?…]+$/,'');
const shortQ = (s, n) => { s = trimEnd(s); n = n || 60; if (s.length <= n) return s; const c = s.slice(0, n); return c.slice(0, Math.max(c.lastIndexOf(' '), n - 15)) + '…'; };

/* ---------- уведомления ---------- */
function at(k, hm){ const [h,m] = String(hm).split(':').map(Number); const d = parse(k); d.setHours(h||0, m||0, 0, 0); return d.getTime(); }
let notifT = 0;
function planNotifications(){
  clearTimeout(notifT);
  notifT = setTimeout(() => {
    if (!D.settings.notify || !D.onb) { post({type:'notify', items:[]}); return; }
    const items = (window.Room ? Room.notes(today()) : []).concat(window.Call ? Call.notes(today()) : []), t = today(), td = dayIf(t) || {};
    const ss = sentences(D.dream);
    for (let i = 0; i < 7; i++){
      const k = addDays(t, i);
      const away = i >= 2;
      items.push({id:'m-'+k, at:at(k, D.settings.morning),
        title: away && i >= 4 ? 'Можно вернуться в любой день' : ['Письмо от тебя через год','Тебе письмо из следующего года','Минута фильма и одно обещание'][i % 3],
        body: away && i >= 4 ? 'Хватит одного обещания на 2 минуты. Без упрёков.' : (ss.length ? '«' + ss[i % ss.length].slice(0,90) + '»' : 'Минута фильма и одно обещание на сегодня.')});
    }
    if (td.promise && td.kept == null) items.push({id:'e-'+t, at:at(t, D.settings.evening), title:g('Сдержал обещание?', 'Сдержала обещание?', 'Как там обещание?'), body:td.promise});
    else if (!td.promise) items.push({id:'e-'+t, at:at(t, D.settings.evening), title:'Ещё не поздно', body:'Одно маленькое обещание на вечер тоже считается.'});
    /* 31 декабря в семь вечера: фильм года готов */
    const ye = new Date().getFullYear() + '-12-31';
    if (between(t, ye) < 7 && window.Live && Live.monthDays(ye.slice(0, 4)).length) items.push({id:'y-'+ye, at:at(ye, '19:00'), title:'Итоги года готовы', body:'Твой ' + ye.slice(0, 4) + ' одним мультфильмом. Две минуты до праздника.'});
    const soon = Date.now() + 30000;
    post({type:'notify', items: items.filter(it => it.at > soon && !(td.promise && it.id === 'm-'+t))});
  }, 300);
}

/* ---------- UI: общее ---------- */
let tab = 'today';
const view = $('#view');
function toast(t){ const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 2600); }
function sheet(html){ $('#toast').classList.remove('on'); $('#sbox').innerHTML = html; $('#sheet').hidden = false; }
/* закрыли окно посреди записи: микрофон выключаем, запись не сохраняем */
function recDrop(){ if (!recOn) return; recOn = false; window.__recT0 = 0; recFree(); clearInterval(recTick); const n = window.__recName; call('recStop', {transcribe:false}).then(() => post({type:'delFile', name:n})); }
function closeSheet(){ recDrop(); $('#sheet').hidden = true; $('#sbox').innerHTML = ''; }
function over(html, dark){ const o = $('#over'); o.className = dark ? 'dark' : ''; o.innerHTML = html; o.hidden = false; o.scrollTop = 0; document.body.classList.add('over'); document.body.classList.remove('meet'); if (window.World) World.pause(true); }
function closeOver(){ stopVoice(); filmStop(); const o = $('#over'); o.hidden = true; o.innerHTML = ''; document.body.classList.remove('over', 'meet'); if (window.World) World.pause(false); A.setMusic(false); render(); }
/* небо дня: рассвет 5–9, день 9–17, закат 17–21, ночь 21–5; солнце/луна идут по дуге */
let sunF = null, sunX = null;
let lightPhase = false, barWas = null;
/* часы и батарея телефона: тёмные на светлом небе, светлые на земле */
function statusBar(){
  if (window.Room && Room.isOpen() || window.Call && Call.isOpen()) return;
  const b = document.body.classList, dark = !lightPhase || b.contains('scrolled') || (b.contains('over') && !b.contains('meet'));
  if (dark !== barWas){ barWas = dark; post({type:'theme', dark}); }
}
new MutationObserver(statusBar).observe(document.body, {attributes:true, attributeFilter:['class']});
function theme(){
  const now = new Date(), f = sunF == null ? now.getHours() + now.getMinutes()/60 : sunF, h = Math.floor(f), dark = h >= 21 || h < 5;
  const ph = dark ? 'night' : h < 9 ? 'dawn' : h < 17 ? 'day' : 'dusk';
  const b = document.body;
  ['dawn','day','dusk','night'].forEach(p => b.classList.toggle('ph-'+p, p === ph));
  b.classList.toggle('night', dark);
  const t = dark ? (((f - 21) + 24) % 24) / 8 : Math.min(1, Math.max(0, (f - 5) / 16));
  const arc = Math.sin(Math.PI*t);
  b.style.setProperty('--sun-x', sunX == null ? (68 + 20*t).toFixed(1) + '%' : sunX.toFixed(0) + 'px');
  b.style.setProperty('--sun-y', (dark ? 176 - 40*arc : 268 - 142*arc).toFixed(0) + 'px');
  if (window.World) World.setPhase(ph);
  lightPhase = ph === 'dawn' || ph === 'day'; statusBar();
}
/* путь к следующей обновке во дворе; после сотого слова — огни в городе, каждые 50 */
function tally(n, fresh){
  const w = window.World && World.next(n), next = w ? w.n : (Math.floor(n/50)+1)*50, prev = w ? World.prev(n) : Math.floor(n/50)*50;
  const span = next - prev, done = n - prev, cells = Math.min(span, 10), on = Math.floor(done * cells / span), left = next - n;
  let seg = '';
  for (let i = 0; i < cells; i++) seg += '<i class="' + (i < on ? 'on' : '') + (fresh && i === on - 1 ? ' new' : '') + '"></i>';
  return '<div class="tally"><div class="seg">' + seg + '</div><div class="t"><b>' + (w ? w.text : 'В городе загорятся новые огни') + '</b> ' +
    (left === 1 ? 'на следующем сдержанном слове' : 'через ' + left + ' ' + plural(left,'сдержанное слово','сдержанных слова','сдержанных слов')) + '</div></div>';
}
const GEAR = '<svg viewBox="0 0 24 24"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/></svg>';
const PLAY = '<svg viewBox="0 0 16 16"><path d="M4 2.5v11l9-5.5z"/></svg>';
const hero = (inner) => '<header class="hero">' + inner + '<i class="sunhit"></i></header>';
const land = (inner) => '<section class="land">' + inner + '</section>';

/* мир за экраном: двор, экран кино и дорога недели берут всё из данных */
const TABS = ['today','dream','path'];
let shownTab = '', worldPhoto = null;
function world(){
  if (!window.World) return;
  const d = dayIf() || {}, h = new Date().getHours();
  const pose = d.kept === true ? ['stand','cup'] : d.kept === false ? ['stand','none'] : d.promise ? ['phone','phone'] : h < 12 && !d.letter ? ['stretch','none'] : ['stand','letter'];
  World.set({kept:D.kept, gender:D.gender, pose:pose[0], hold:pose[1],
    week: weekDays().map(k => { const x = D.days[k]; return {k: !!(x && x.kept === true), no: !!(x && x.kept === false), t: k === today(), w: WDS[parse(k).getDay()]}; })});
  const imgs = []; D.film.forEach(f => { if (f && f.imgs && f.imgs.length) imgs.push(...f.imgs); else if (f && f.img) imgs.push(f.img); });
  const want = imgs.length ? imgs[dayNo() % imgs.length] : '';
  if (want !== worldPhoto){ worldPhoto = want; fileUrl(want).then(u => { if (worldPhoto === want) World.set({photo: u || ''}); }); }
}
function render(){
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === tab));
  $('#tabs').style.setProperty('--ti', TABS.indexOf(tab));
  world();
  if (!D.onb) { if ($('#over').hidden) onboarding(0); return; }
  const enter = shownTab !== tab, dir = TABS.indexOf(tab) < TABS.indexOf(shownTab) ? -1 : 1;
  shownTab = tab;
  view.innerHTML = '<div class="v-in' + (enter ? ' enter' : '') + (freshKept ? ' fresh' : '') + '" style="--dir:' + dir + '">' + (tab === 'today' ? vToday() : tab === 'dream' ? vDream() : vPath()) + '</div>';
  freshKept = false;
  hydrate(view); fitHero();
  if (window.World) World.cam(tab);
  if (window.Photo) Photo.lock();
}
/* длинное имя уходит на вторую строку: счёт становится меньше, чтобы не лечь на двор */
function fitHero(){ const h = view.querySelector('.hello'), s = view.querySelector('.score'); if (h && s) s.classList.toggle('tight', h.offsetHeight > 46); }
/* поле растёт вместе с текстом: ничего не прячется за край */
const growField = el => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; };
const growAll = () => document.querySelectorAll('textarea.one').forEach(growField);
new MutationObserver(growAll).observe($('#sbox'), {childList:true, subtree:true});
new MutationObserver(growAll).observe($('#over'), {childList:true, subtree:true});
document.addEventListener('input', e => { const el = e.target; if (!el.classList || !el.classList.contains('one')) return; if (/\n/.test(el.value)) el.value = el.value.replace(/\s*\n+\s*/g, ' '); growField(el); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('one')){ e.preventDefault(); e.target.blur(); } });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { fitHero(); growAll(); });
let scrollRaf = 0;
view.addEventListener('scroll', () => { if (!scrollRaf) scrollRaf = requestAnimationFrame(() => { scrollRaf = 0; const y = Math.max(0, view.scrollTop); if (window.World) World.scroll(y); document.body.classList.toggle('scrolled', y > 300); }); }, {passive:true});

/* ---------- Сегодня ---------- */
let freshTally = false, freshKept = false;
function vToday(){
  const t = today(), d = dayIf(t) || {};
  const h = new Date().getHours();
  const hi = h < 5 ? 'Не спится' : h < 12 ? 'Доброе утро' : h < 18 ? 'Привет' : 'Добрый вечер';
  const n = D.kept;
  const num = freshTally && n > 0
    ? '<span class="num roll"><span class="o">' + (n-1) + '</span><span class="n">' + n + '</span></span>'
    : '<span class="num">' + n + '</span>';
  let top = '<div class="top"><div class="date">' + WD[new Date().getDay()] + ', ' + human(t) + '</div>' +
    (window.Help ? Help.btn() : '') + '<button class="gear" data-a="settings" aria-label="Настройки">' + GEAR + '</button></div>' +
    '<h1 class="hello">' + hi + (nameOf() ? ', <em>' + esc(nameOf()) + '</em>' : '') + '</h1>' +
    '<div class="score">' + num + '<div class="lbl">' + (n === 0 ? 'первое слово<br>будет сегодня' : plural(n,'слово','слова','слов') + '<br>' + g('ты сдержал', 'ты сдержала', 'сдержано')) + '</div></div>' +
    '<button class="poke" data-a="poke" aria-label="Герой"></button>';
  const grow = '<div class="card grow" style="--sc:var(--sun)"><div class="cap">Твой двор</div>' + '<div style="margin-top:14px">' + tally(n, freshTally) + '</div></div>';
  freshTally = false;

  let html = (window.Call ? Call.missed() : '') + (window.Guide ? Guide.start() : '');
  if (!d.promise){
    html += '<div class="card focus" style="--sc:var(--sun)"><div class="cap">' + (h < 5 ? 'Ночь' : h < 12 ? 'Утро' : h < 18 ? 'День' : 'Вечер') + ' · 2 минуты</div><h2>Фильм, письмо из будущего и одно обещание</h2>' +
      '<p>Минута твоей мечты, короткое письмо и одно дело на сегодня. Больше ничего.</p>' +
      '<button class="btn" data-a="morning">Смотреть</button>' +
      '<div class="links"><button class="link" data-a="quickPromise">Сразу к обещанию</button></div></div>';
  } else if (d.kept == null){
    html += '<div class="card focus" style="--sc:var(--leaf)"><div class="cap">Твоё слово на сегодня</div><h2' + (String(d.promise).length > 55 ? ' class="long"' : '') + '>' + esc(d.promise) + '</h2>' +
      '<button class="hold" data-a="kept" aria-label="' + keptWord() + ': удерживай"><span class="lbl">' + keptWord() + '<small>Держи до восхода</small></span>' +
      '<span class="ink" aria-hidden="true"><span class="lbl">' + keptWord() + '<small>Держи до восхода</small></span></span><i class="knob"></i>' +
      '<svg class="hillf" viewBox="0 0 340 26" preserveAspectRatio="none" aria-hidden="true"><path d="M0 14C50 2 110 4 170 12S280 20 340 6V26H0z"/></svg></button>' +
      '<button class="btn ghost" data-a="tellDay">Рассказать голосом</button>' +
      (d.mini ? '<p style="margin-top:16px">Тяжёлый день? Хватит и этого: <b>' + esc(d.mini) + '</b></p>' : '') + (d.ifThen ? '<p class="ifthen">' + esc(d.ifThen) + '</p>' : '') +
      '<div class="links"><button class="link" data-a="notKept">Сегодня не вышло</button><button class="link" data-a="quickPromise">Изменить</button></div></div>';
  } else if (d.kept === true){
    html += '<div class="card focus kept-today"><span class="stamp">Сдержано</span><div class="cap">Сегодня</div><h2' + (String(d.promise).length > 55 ? ' class="long"' : '') + '>' + esc(d.promise) + '</h2>';
    if (!d.proof && !d.proofSkip){
      html += '<p>Сохрани момент: фото или 15 секунд голосом. В воскресенье послушаешь всю неделю.</p>' +
        '<div class="row"><button class="btn small" data-a="proofPhoto" style="--sc:var(--skyb)">Фото</button><button class="btn small" data-a="proofVoice" style="--sc:var(--coral)">Голос</button></div>' +
        '<div class="links"><button class="link" data-a="proofSkip">Пропустить</button></div>';
    } else {
      if (d.proof && d.proof.type === 'photo') html += '<div class="thumbs"><div class="ph" data-img="' + esc(d.proof.file) + '"></div></div>';
      if (d.proof && d.proof.type === 'voice') html += '<div class="voice"><button class="pbtn" data-a="play" data-f="' + esc(d.proof.file) + '">' + PLAY + '</button><div class="t">' + esc(d.proof.text || 'Голосовая заметка') + '</div></div>';
      if (d.reply) html += '<p style="margin-top:12px;color:var(--ink);font-weight:600">' + esc(d.reply) + '</p>';
      html += '<p style="margin-top:12px">Готово. Завтра будет ещё одно.</p>';
    }
    if (window.Live) html += Live.dayScene(t) + '<div class="links"><button class="link" data-a="lvWatch" data-v="' + t.slice(0,7) + '">' + (sceneBusy ? 'Рисую эту сцену…' : 'Новая сцена в фильме месяца') + '</button></div>';
    if (d.bonus) html += '<p style="margin-top:12px"><span class="chip" style="--sc:var(--honey)">Бонус</span> <b>' + esc(d.bonus) + '</b>. ' + g('Заработал', 'Заработала', 'Заслужено') + ', забирай.</p>';
    html += '</div>';
  } else {
    html += '<div class="card focus" style="--sc:var(--coral)"><div class="cap">Сегодня</div><h2>Не вышло. Бывает</h2><p>' + (d.reply ? esc(d.reply) : 'Счёт на месте. Завтра возьми шаг поменьше. Главное, не пропустить второй день подряд.') + '</p>' +
      '<div class="links"><button class="link" data-a="undoKept">' + g('Всё-таки сдержал', 'Всё-таки сдержала', 'Всё-таки получилось') + '</button></div></div>';
  }

  if (window.Call) html += Call.card();
  if (window.Room) html += Room.card();
  if (d.letter){
    html += '<div class="card" data-a="readLetter" style="--sc:var(--skyb)"><div class="cap">Письмо от тебя через год</div><div class="letter-text clip" style="margin-top:12px">' + esc(d.letter) + '</div>' +
      '<div class="links"><span class="link">Прочитать целиком</span></div></div>';
  }
  if (window.Plus) html += Plus.yearCard('today');
  html += grow + bossCard();
  if (window.Plus) html += Plus.backupCard();
  const wk = weekDue(); if (wk) html += '<div class="card hot" style="--sc:var(--skyb)"><div class="cap">Неделя</div><h2>Итоги недели готовы</h2><p>Твои фото, голосовые и счёт за 7 дней.</p><button class="btn" data-a="tab" data-v="path" style="--sc:var(--skyb)">Открыть</button></div>';
  if (between(D.month.start, t) >= 29) html += '<div class="card hot" style="--sc:var(--leaf)"><div class="cap">30 дней</div><h2>Отчёт месяца готов</h2><p>' + g('Что ты обещал себе 30 дней назад и что сделал на самом деле.', 'Что ты обещала себе 30 дней назад и что сделала на самом деле.', 'Обещание себе 30 дней назад и то, что сделано на самом деле.') + '</p><button class="btn" data-a="monthReport" style="--sc:var(--leaf)">Открыть отчёт</button></div>';
  return hero(top) + land(html);
}
let bossHitFresh = false;
function bossCard(){
  const b = D.boss;
  if (!b) return '<div class="card" style="--sc:var(--coral)"><div class="cap">Босс недели</div><h2>Какое дело ты откладываешь?</h2><p>Звонок, разговор, решение. Неделя маленьких ударов, и его нет.</p><button class="btn ghost" data-a="newBoss">Назначить босса</button></div>';
  const dn = between(b.since, today()) + 1;
  if (b.won) return '';
  const hp = Math.max(1, 7 - b.hits.length);
  let bar = '';
  for (let i = 0; i < 7; i++) bar += '<i class="' + (i >= hp ? 'off' : '') + (bossHitFresh && i === hp ? ' hit' : '') + '"></i>';
  bossHitFresh = false;
  let h = '<div class="card hot" style="--sc:var(--coral)"><div class="cap">Босс недели · день ' + Math.min(dn,7) + ' из 7</div><h2>' + esc(b.title) + '</h2>';
  h += '<div class="hp">' + bar + '</div><div class="hp-t"><span>' + (b.hits.length ? b.hits.length + ' ' + plural(b.hits.length,'удар','удара','ударов') : 'Ещё ни одного удара') + '</span>' +
    (b.hits.length ? '<span>последний: ' + esc(b.hits[b.hits.length-1].t) + '</span>' : '<span>начни с самого маленького</span>') + '</div>';
  if (dn > 7){
    h += '<p style="margin-top:12px">Неделя прошла, а босс жив.' + (D.stake ? ' Ставка: <b>' + esc(D.stake) + '</b>.' : '') + '</p>' +
      '<div class="row"><button class="btn small" data-a="bossWon" style="--sc:var(--leaf)">' + g('Всё-таки победил', 'Всё-таки победила', 'Всё-таки победа') + '</button><button class="btn small ghost" data-a="bossLost">Отдаю ставку</button></div>';
  } else {
    h += '<div class="row"><button class="btn small ghost" data-a="bossHit">' + g('Ударил сегодня', 'Ударила сегодня', 'Удар сегодня') + '</button><button class="btn small" data-a="bossWon" style="--sc:var(--leaf)">' + g('Победил', 'Победила', 'Победа') + '</button></div>';
  }
  return h + '</div>';
}

/* ---------- утро: фильм → письмо → обещание ---------- */
let filmTimer = 0, filmToken = 0;
const fromLine = () => 'От: ' + (nameOf() || 'тебя') + ', через год';
/* подпись коуча «— Имя, 21 декабря 2027» уже в тексте письма */
const SIGNED = /\n— [^\n]{1,40}, \d{1,2} [а-яё]+ \d{4}/;
function filmStop(){ filmToken++; clearTimeout(filmTimer); stopVoice(); if (window.Film) Film.stop(); if (window.Live) Live.stop(); }
let morningBusy = false;
function waitLetter(){
  over('<button class="x" data-a="closeOver">×</button><div class="letter" id="wl"><div class="cap">' + human(today()) + '</div>' +
    '<div class="paper"><div class="from">' + esc(fromLine()) + '</div><div class="letter-text typing">Пишу письмо…</div></div></div>');
}
async function morning(){
  if (morningBusy) return;
  morningBusy = true;
  try {
    A.unlock && A.unlock();
    const d = day();
    let ready = !!d.letter, waited = false;
    const letterP = d.letter ? Promise.resolve(null) : makeLetter().catch(() => null);
    letterP.then(() => { ready = true; });
    if (filmFrames().length) await playFilm();
    await Promise.resolve();
    if (!ready){ waitLetter(); waited = true; }
    const L = await letterP;
    if (L){ Object.assign(d, {letter:L.letter, options:L.options, genre:L.genre, hook:L.hook, obstacle:L.obstacle}); save(); }
    if (!d.letter){ const O = Coach.offlineLetter(cctx()); Object.assign(d, {letter:O.letter, options:O.options, genre:O.genre, hook:O.hook, obstacle:O.obstacle}); save(); }
    if (waited && !$('#wl')) { render(); return; }   // закрыл ожидание: письмо уже на главном экране
    showLetter(true);
  } finally { morningBusy = false; }
}
async function makeLetter(){
  const ctx = cctx(), p = Coach.letterPrompt(ctx);
  const t = await ask(p.system, p.user, p.maxTokens, p.effort);
  return t ? Coach.parseLetter(t, ctx) : null;
}
const filmFrames = () => D.film.filter(f => f && ((f.text && String(f.text).trim()) || f.img || (f.imgs && f.imgs.length)));
function playFilm(){
  if (window.Film){ if (!filmFrames().length) return Promise.resolve(); over('', true); return Film.play($('#over'), D, {dayNumber: between(D.start || today(), today()) + 1}); }
  return new Promise(resolve => {
    const fr = filmFrames();
    if (!fr.length) return resolve();
    const tok = ++filmToken;
    over('<div class="film" data-a="filmNext">' + fr.map((f,i) =>
      '<div class="sl" data-i="'+i+'">' + (f.img ? '<div class="bg" data-img="'+esc(f.img)+'"></div>' : '<div class="noimg"></div>') + '<div class="shade"></div><div class="cap2"></div></div>').join('') +
      '<div class="bar">' + fr.map(() => '<i><b></b></i>').join('') + '</div>' +
      '<button class="x" data-a="filmSkip">×</button><div class="hint">Нажми, чтобы листать</div></div>', true);
    hydrate($('#over'));
    const hasVoice = fr.some(f => f.voice);
    if (!hasVoice) A.setMusic(true);
    let i = -1;
    const finish = () => { if (tok !== filmToken) return; filmToken++; clearTimeout(filmTimer); stopVoice(); A.setMusic(false); resolve(); };
    window.__filmNext = () => { if (tok !== filmToken) return; stopVoice(); clearTimeout(filmTimer); next(); };
    window.__filmSkip = finish;
    function next(){
      i++;
      if (i >= fr.length) return finish();
      const sl = document.querySelectorAll('.film .sl'), bars = document.querySelectorAll('.film .bar i');
      sl.forEach((s,j) => s.classList.toggle('on', j === i));
      bars.forEach((b,j) => b.classList.toggle('done', j < i));
      const bar = bars[i] && bars[i].querySelector('b');
      const cap = sl[i].querySelector('.cap2');
      cap.innerHTML = String(fr[i].text||'').split(/\s+/).map((w,k) => '<span style="animation-delay:'+(0.25+k*0.09)+'s">'+esc(w)+'&nbsp;</span>').join('');
      const f = fr[i];
      const dur = Math.max(4200, Math.min(9000, String(f.text||'').length * 75));
      const me = i;
      if (f.voice){
        const est = Math.max(2500, (f.dur||4)*1000);
        if (bar){ bar.style.transition = 'transform ' + est + 'ms linear'; requestAnimationFrame(() => bar.style.transform = 'scaleX(1)'); }
        playVoice(f.voice).then(() => { if (tok === filmToken && i === me){ clearTimeout(filmTimer); filmTimer = setTimeout(next, 900); } });
      } else {
        if (bar){ bar.style.transition = 'transform ' + dur + 'ms linear'; requestAnimationFrame(() => bar.style.transform = 'scaleX(1)'); }
        filmTimer = setTimeout(next, dur);
      }
    }
    setTimeout(next, 250);
  });
}
function showLetter(withPromise){
  const d = day();
  over('<button class="x" data-a="closeOver">×</button><div class="letter"><div class="cap">' + human(today()) + '</div>' +
    '<div class="paper"><div class="from">' + esc(fromLine()) + '</div><div class="letter-text typing" id="lt"></div><div class="sig" id="sig" style="opacity:0">' + (SIGNED.test(d.letter||'') ? '' : '— ты') + '</div></div>' +
    (withPromise ? '<button class="btn" id="toPromise" data-a="choosePromise" style="opacity:0;transition:opacity .5s">Выбрать обещание</button>' : '<button class="btn ghost" data-a="closeOver">Закрыть</button>') + '</div>');
  const el = $('#lt'), txt = d.letter || '';
  let n = 0;
  const step = () => {
    if (!el.isConnected) return;
    n = Math.min(txt.length, n + 3);
    el.textContent = txt.slice(0, n);
    if (n < txt.length) setTimeout(step, 18);
    else { el.classList.remove('typing'); $('#sig').style.opacity = 1; const b = $('#toPromise'); if (b) b.style.opacity = 1; }
  };
  step();
  el.parentNode.addEventListener('click', () => { n = txt.length - 1; });
}
let chosen = null;
function choosePromise(){
  const d = day();
  const valid = Array.isArray(d.options) ? d.options.filter(o => o && typeof o.t === 'string' && o.t.trim()) : [];
  let opts = valid.length ? valid : Coach.offlineOptions(cctx());
  const eve = window.Steps && Steps.next();   // дело, выбранное вчера вечером, стоит первым
  if (eve) opts = [{k:eve.k || 'С вечера', t:eve.t, mini:eve.mini || '', ifThen:eve.ifThen || ''}].concat(opts.filter(o => o.t !== eve.t)).slice(0, 4);
  d.options = opts; chosen = null;
  over('<button class="x" data-a="closeOver">×</button><div class="cap">Одно обещание</div><h1 class="step-h">Что ты точно сделаешь сегодня?</h1>' +
    '<p class="step-p">Маленькое, но настоящее. Сдержанное маленькое лучше несдержанного большого.</p><div class="opts">' +
    opts.map((o,i) => '<button class="opt" data-a="pickOpt" data-i="'+i+'"><small>'+esc(o.k||'Вариант')+'</small>'+esc(o.t)+(o.ifThen?'<em class="ifthen">'+esc(o.ifThen)+'</em>':'')+'</button>').join('') +
    '</div><textarea class="field one" rows="1" id="own" placeholder="Или своё обещание…" maxlength="120"></textarea>' +
    '<button class="btn" data-a="setPromise">Обещаю</button>' + (window.Steps ? '<button class="btn ghost" data-a="stOpen">Разбить большую цель</button>' : ''));
}
function setPromise(){
  const d = day();
  const own = ($('#own') && $('#own').value.trim()) || '';
  let p = null;
  if (own) p = {t:own, mini:''};
  else if (chosen != null) p = d.options[chosen];
  if (!p || !p.t) { toast('Выбери вариант или напиши своё'); return; }
  takePromise(p, own ? '' : (p.k || ''));
}
function takePromise(p, pk){
  const d = day(); if (window.Steps) Steps.took();
  d.promise = p.t; d.mini = p.mini || ''; d.ifThen = p.ifThen || ''; d.pk = pk; d.kept = null; delete d.was; delete d.reply;
  haptic('medium'); A.sfx && A.sfx('stamp');
  save(); closeSheet(); tab = 'today'; closeOver(); view.scrollTop = 0; toast('Обещание записано');
}

/* ---------- вечер ---------- */
function kept(){
  const d = day();
  if (d.kept === false) delete d.reply;   // ответ был про «не вышло»
  let got = '';
  if (d.kept !== true){ d.kept = true; D.kept++; freshTally = freshKept = true; if (window.World){ World.celebrate(); got = World.got(D.kept); } tab = 'today'; view.scrollTop = 0; }
  if (D.boss && !D.boss.won && /босс|удар/i.test((d.pk || '') + ' ' + (d.promise || '')) && !D.boss.hits.some(h => h.d === today())){ D.boss.hits.push({d:today(), t:d.promise}); bossHitFresh = true; }
  // случайный бонус: примерно каждый четвёртый день, но не два дня подряд
  const last = D.lastBonus ? between(D.lastBonus, today()) : 99;
  if (!d.bonus && D.rewards.length && last > 1 && Math.random() < 0.27){ d.bonus = rnd(D.rewards); D.lastBonus = today(); }
  if (window.Live) Live.ensureDay(today(), false);
  haptic('success'); A.sfx && A.sfx('stamp');
  save(); render();
  if (got) setTimeout(() => { haptic('medium'); A.sfx && A.sfx('card'); toast('Новое во дворе: ' + got); }, 1700);
  const bonus = () => { if (!$('#sheet').hidden || !$('#over').hidden){ setTimeout(bonus, 1200); return; } sheet('<div class="bonus"><div class="cap">Случайный бонус</div><div class="ico"></div><h1 class="step-h">' + esc(d.bonus) + '</h1><p class="step-p">Выпал сегодня. ' + g('Ты его заработал', 'Ты его заработала', 'Он заслужен') + ', так что без чувства вины.</p><button class="btn" data-a="closeSheet">Забираю</button></div>'); };
  if (d.bonus) setTimeout(bonus, got ? 4200 : 2900);
}
/* «Сдержал» долгим нажатием: кольцо и заливка растут ~0.8 с, отпустил раньше — откат */
const HOLD_MS = 800;
let holdSt = null;
function holdStart(el, e){
  if (holdSt || el.classList.contains('done')) return;
  try { el.setPointerCapture && e && el.setPointerCapture(e.pointerId); } catch(_){}
  A.unlock && A.unlock();
  haptic('light'); A.sfx && A.sfx('tap');
  el.classList.add('holding');
  const t0 = performance.now();
  holdSt = {el, half:false, raf:0};
  const tick = now => {
    if (!holdSt || holdSt.el !== el) return;
    const p = Math.min(1, (now - t0) / HOLD_MS);
    const eased = 1 - Math.pow(1 - p, 1.6);
    el.style.setProperty('--p', eased.toFixed(4));
    if (p > .5 && !holdSt.half){ holdSt.half = true; haptic('light'); }
    if (p >= 1){ holdSt = null; el.classList.remove('holding'); el.classList.add('done'); keptBurst(el); return; }
    holdSt.raf = requestAnimationFrame(tick);
  };
  holdSt.raf = requestAnimationFrame(tick);
}
function holdEnd(early){
  if (!holdSt) return;
  const el = holdSt.el; cancelAnimationFrame(holdSt.raf); holdSt = null;
  el.classList.remove('holding'); el.style.setProperty('--p', 0);
  if (early){ el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); toast('Держи, пока солнце не встанет'); }
}
function keptBurst(el){
  const r = el ? (el.querySelector('.knob') || el).getBoundingClientRect() : {left:innerWidth/2, top:innerHeight/2, width:0, height:0};
  const x = r.left + r.width/2, y = r.top + r.height/2;
  haptic('medium'); A.sfx && A.sfx('stage');
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const b = document.createElement('div');
  b.className = 'burst'; b.style.setProperty('--x', x + 'px'); b.style.setProperty('--y', y + 'px');
  b.innerHTML = (reduce ? '' : ['#FF8F4F','#FFAE45','#FFC531','#FFE07A','#FFF3BF'].map((c, i) => '<i style="--c:' + c + ';--n:' + i + ';--e:' + [26,15,10,6.4,3.8][i] + '"></i>').join('')) + '<b class="plus">+1</b>';
  document.body.appendChild(b);
  setTimeout(() => { kept(); }, reduce ? 50 : 700);
  setTimeout(() => b.remove(), 2000);
}
/* для автотестов: сразу засчитать, как после удержания */
window.__keptNow = () => { const el = document.querySelector('.hold[data-a=kept]'); if (el){ el.classList.add('done'); keptBurst(el); } else kept(); };
document.addEventListener('pointerdown', e => { const el = e.target.closest && e.target.closest('.hold[data-a=kept]'); if (el && e.button === 0){ e.preventDefault(); holdStart(el, e); } });
document.addEventListener('pointerup', () => holdEnd(true));
document.addEventListener('pointercancel', () => holdEnd(false));
document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('.hold')) e.preventDefault(); });
function notKept(){ const d = day(); if (d.kept === true) D.kept = Math.max(0, D.kept-1); d.kept = false; save(); render(); setTimeout(ringDue, 1500); }
function undoKept(){ kept(); }
async function proofPhoto(){
  const n = await pickPhoto(); if (!n) return;
  const d = day(); d.proof = {type:'photo', file:n}; save(); drawToday(); render();
}
let recOn = false, recT0 = 0, recTick = 0, recBusy = false, recLock = null, recSure = 0;
/* запись без предела (звонок себе): держим экран, а если приложение всё же свернули, сразу сохраняем сказанное */
const recLong = () => window.__recMax === Infinity;
const recFree = () => { const l = recLock; recLock = null; if (l) l.then(x => x && x.release()).catch(() => {}); };
function recSheet(title, sub, onDone, maxSec){
  sheet('<div class="cap">Голос</div><h1 class="step-h">' + esc(title) + '</h1><p class="step-p">' + esc(sub) + '</p>' +
    '<div class="rec" id="rec"><button class="ring" data-a="recToggle"><b></b></button><div class="tm" id="rtm">Нажми и говори</div></div>' + (maxSec === Infinity ? '<p class="step-p" id="rnote" style="text-align:center"></p>' : '') +
    '<button class="link" data-a="closeSheet" style="width:100%;text-align:center">Отмена</button>');
  window.__recDone = onDone; window.__recMax = maxSec || 15;
}
async function recToggle(){
  const box = $('#rec'); if (recBusy) return;
  if (!recOn){
    const name = uid('v') + '.m4a'; recBusy = true;
    /* просить до await: iOS разрешает это только сразу после касания */
    if (recLong()) try { recLock = navigator.wakeLock.request('screen').catch(() => null); } catch(e){ recLock = null; }
    const r = await call('recStart', {name}); recBusy = false;
    if (!r.ok){ recFree(); toast(r.err || 'Запись не включилась'); return; }
    if (!box.isConnected){ recFree(); call('recStop', {transcribe:false}).then(() => post({type:'delFile', name})); return; }
    if (recLong()) Promise.resolve(recLock).then(l => { const n = $('#rnote'); if (n && recOn) n.textContent = l ? 'Экран не погаснет. Нажми на кнопку, когда закончишь.' : 'Иногда касайся экрана, чтобы он не погас. Если погаснет, сказанное сохранится.'; });
    recOn = true; recT0 = window.__recT0 = Date.now(); box.classList.add('on'); haptic('medium');
    window.__recName = name;
    clearInterval(recTick);
    recTick = setInterval(() => {
      const s = (Date.now()-recT0)/1000, left = Math.max(0, Math.ceil(window.__recMax - s)), up = Math.floor(s);
      const el = $('#rtm'); if (el) el.textContent = recLong() ? Math.floor(up / 60) + ':' + pad(up % 60) : '0:' + pad(left);
      if (s >= window.__recMax) recToggle();
    }, 250);
  } else {
    recOn = false; window.__recT0 = 0; clearInterval(recTick); box && box.classList.remove('on');
    const el = $('#rtm'); if (el) el.textContent = 'Сохраняю…';
    /* звонок себе сохраняем сразу, текст допишется, когда телефон его разберёт: долгая расшифровка не должна стоить записи */
    if (recLong()){
      const dur = (Date.now() - recT0) / 1000, text = call('recStop', {transcribe:true}); recFree(); closeSheet();
      if (window.__recDone) window.__recDone({file:window.__recName, dur, text:'', later:text.then(x => x && x.text || '')});
      return;
    }
    recBusy = true; const r = await call('recStop', {transcribe:true}); recBusy = false; recFree();
    closeSheet(); if (!r.ok) toast('Запись не сохранилась');
    if (r.ok && window.__recDone) window.__recDone({file:r.name || window.__recName, dur:r.dur||0, text:r.text||''});
  }
}
function proofVoice(){
  recSheet(g('Что ты сделал сегодня?', 'Что ты сделала сегодня?', 'Что сегодня получилось?'), 'До 15 секунд. В воскресенье послушаешь всё подряд.', async v => {
    const d = day(); d.proof = {type:'voice', file:v.file, text:v.text, dur:v.dur}; save(); drawToday(); render();
    if (v.text){
      const ctx = cctx();
      let r = null;
      if (hasAI()){ const p = Coach.proofReplyPrompt(ctx, v.text); const t = await ask(p.system, p.user, p.maxTokens, p.effort); r = t && Coach.parseReply(t, ctx); }
      if (!r && Coach.offlineProofReply) r = Coach.offlineProofReply(ctx, v.text);
      if (r){ d.reply = r; save(); if (tab === 'today') render(); }
    }
  });
}

/* сцена дня: сразу черновик по словам обещания, потом её рисует ИИ */
let sceneBusy = false;
function drawToday(){
  if (!window.Live || !hasAI() || sceneBusy) return;
  const d = dayIf(); if (!d || (d.scene && d.scene.src === 'ai')) return;
  sceneBusy = true;
  Live.drawMissing([today()]).finally(() => { sceneBusy = false; if (tab === 'today' && $('#over').hidden && $('#sheet').hidden) render(); });
}
/* ---------- вечер голосом ---------- */
function tellDay(){
  const p = day().promise;
  recSheet('Как прошло?', '«' + p + '». Расскажи своими словами, до 30 секунд. Отметка поставится сама.', async v => {
    const d = day(); if (!d.promise || d.kept != null) return;
    let r = null;
    if (v.text){
      const ctx = cctx(); ctx.todayDay = d;
      if (hasAI()){ sheet('<div class="cap">Вечер</div><h1 class="step-h">Слушаю…</h1><p class="step-p">«' + esc(shortQ(v.text, 180)) + '»</p>'); const q = Coach.eveningPrompt(ctx, v.text); const t = await ask(q.system, q.user, q.maxTokens, q.effort); r = t && Coach.parseEvening(t, ctx); }
      if (!r) r = Coach.offlineEvening(v.text);
    }
    if (d.kept != null) return;
    if (r && r.kept !== 'unclear') return applyEvening(v, r.kept === 'yes', r.reply);
    window.__evening = ok => applyEvening(v, ok, r && r.reply);
    sheet('<div class="cap">Вечер</div><h1 class="step-h">' + (v.text ? 'Так сдержано или нет?' : 'Слов не слышно') + '</h1><p class="step-p">' + (v.text ? '«' + esc(shortQ(v.text, 180)) + '»' : 'Запись сохранена. Отметь сам, одним нажатием.') + '</p>' +
      '<button class="btn" data-a="evYes" style="--sc:var(--leaf)">Сдержано</button><button class="btn ghost" data-a="evNo">Не вышло</button>');
  }, 30);
}
function applyEvening(v, ok, reply){
  const d = day(); closeSheet();
  if (d.kept != null) return;
  const note = {type:'voice', file:v.file, text:v.text || '', dur:v.dur || 0};
  if (ok){
    d.proof = note;
    if (!reply && v.text && Coach.offlineProofReply) reply = Coach.offlineProofReply(cctx(), v.text);
    if (reply) d.reply = reply;
    keptBurst(null);
    setTimeout(() => drawToday(), 600);
  } else { d.note = note; if (reply) d.reply = reply; notKept(); view.scrollTop = 0; }
  toast(ok ? 'Отметка стоит: сдержано' : 'Отметка стоит: не вышло. Счёт на месте');
}

/* ---------- возвращение: два и больше полных дня без приложения ---------- */
function gapDays(){
  const t = today(), ks = Object.keys(D.days).filter(k => k < t && D.days[k] && (D.days[k].promise || D.days[k].kept != null)).sort();
  return ks.length ? between(ks[ks.length-1], t) - 1 : 0;
}
let backOpts = [], backI = 0;
function backDue(){ const d = dayIf(); return D.onb && gapDays() >= 2 && !(d && d.promise) && D.backSeen !== today(); }
function backScreen(){
  if (!backOpts.length){
    const seen = {};
    backOpts = Coach.offlineOptions(cctx()).map(o => ({k:o.k, t:o.k === 'Удар по боссу' && D.boss ? '2 минуты на «' + shortQ(D.boss.title, 90) + '»: только первый шаг' : String(o.mini || o.t).replace(/ к ней$/, ' к цели месяца')}))
      .concat([{t:'2 минуты: открыть то, что откладывается, и сделать первый шаг'}, {t:'Выйти на улицу и пройтись 5 минут'}, {t:'Написать одному близкому человеку'}])
      .filter(o => o.t && !/^1 минута/.test(o.t) && !seen[o.t.toLowerCase()] && (seen[o.t.toLowerCase()] = 1)).slice(0, 5);
    backI = 0;
  }
  const o = backOpts[backI % backOpts.length];
  over('<div class="back"><div class="back-pic">' + (window.Live ? Live.svg({place:'home', time:'dusk', pose:'walk', x:30}, {crop:1, key:'back'}) : '') + '</div>' +
    '<h1 class="step-h">С возвращением' + (nameOf() ? ', ' + esc(nameOf()) : '') + '</h1><p class="step-p">' + (D.kept ? 'Счёт на месте: ' + D.kept + '. ' : '') + 'Одно дело на 2 минуты, и ты снова в игре.</p>' +
    '<div class="back-do">' + esc(o.t) + '</div><button class="btn" data-a="backTake">Беру</button>' +
    '<div class="links" style="justify-content:center"><button class="link" data-a="backNext">Другое дело</button><button class="link" data-a="backClose">Просто посмотрю</button></div></div>');
}
function backTake(){
  const o = backOpts[backI % backOpts.length], d = day();
  Object.assign(d, {promise:o.t, mini:'', ifThen:'', pk:o.k || '', kept:null, back:gapDays()});
  D.backSeen = today(); D.returns = (+D.returns || 0) + 1;
  haptic('medium'); A.sfx && A.sfx('stamp'); save(); closeOver(); view.scrollTop = 0; toast('Сделай прямо сейчас, это 2 минуты');
}
const idle = () => D.onb && $('#over').hidden && $('#sheet').hidden && !recOn && !sunDrag && !(window.Room && Room.isOpen()) && !(window.Help && Help.isOpen());
function ringDue(){ const c = window.Call && !Call.isOpen() && idle() && Call.due(); if (!c) return false; Call.ring(c); return true; }
function maybeBack(){ if (window.Call && Call.isOpen() || ringDue()) return true; if (backDue() && $('#over').hidden && $('#sheet').hidden) { tab = 'today'; render(); backOpts = []; backScreen(); return true; } return false; }

/* ---------- босс ---------- */
function newBoss(){
  sheet('<div class="cap">Босс недели</div><h1 class="step-h">Дело, которое ты тянешь</h1><p class="step-p">Звонок, разговор, решение, документ. Семь дней маленьких ударов.</p>' +
    '<textarea class="field one" rows="1" id="bt" maxlength="90" placeholder="Например: позвонить в…">' + esc(D.boss && !D.boss.won && between(D.boss.since,today()) <= 7 ? D.boss.title : '') + '</textarea>' +
    '<textarea class="field one" rows="1" id="bs" maxlength="90" placeholder="Ставка, можно без неё">' + esc(D.stake||'') + '</textarea>' +
    '<p class="step-p" style="font-size:13.5px;margin-top:8px">Например: «перевести другу сумму, которую жалко» или «неделя без YouTube». Только то, что правда отдашь.</p>' +
    '<button class="btn" data-a="saveBoss">Вызов принят</button>');
}
function saveBoss(){
  const t = $('#bt').value.trim(); if (!t) { toast('Напиши, что это за дело'); return; }
  D.stake = $('#bs').value.trim();
  if (D.boss && !D.boss.won && D.boss.title !== t && D.boss.hits.length) D.bossLog.push(Object.assign({}, D.boss, {end:today(), lost:true}));
  if (!D.boss || D.boss.won || D.boss.title !== t) D.boss = {id:uid('b'), title:t, since:today(), hits:[], won:null};
  save(); closeSheet(); render(); toast('Босс назначен на 7 дней');
}
function bossHit(){
  sheet('<div class="cap">Удар по боссу</div><h1 class="step-h">' + g('Что сделал сегодня?', 'Что сделала сегодня?', 'Какой шаг сегодня?') + '</h1><textarea class="field one" rows="1" id="bh" maxlength="90" placeholder="Одной фразой"></textarea><button class="btn" data-a="saveHit">Засчитать удар</button>');
}
function saveHit(){
  const t = $('#bh').value.trim() || 'удар';
  D.boss.hits = D.boss.hits.filter(h => h.d !== today()); D.boss.hits.push({d:today(), t});
  bossHitFresh = true; haptic('medium'); A.sfx && A.sfx('card'); save(); closeSheet(); render();
}
function bossWon(){
  const b = D.boss; b.won = today();
  D.bossLog.push(Object.assign({}, b));
  haptic('success'); A.sfx && A.sfx('stage');
  const dn = between(b.since, today()) + 1;
  sheet('<div class="bonus"><div class="cap">Босс повержен</div><div class="ico"></div><h1 class="step-h">' + esc(b.title) + '</h1><p class="step-p">' + dn + ' ' + plural(dn,'день','дня','дней') + ', ' + b.hits.length + ' ' + plural(b.hits.length,'удар','удара','ударов') + '. Вот так это и делается: по удару в день.</p><button class="btn" data-a="newBossAfter">Следующий босс</button><button class="link" data-a="closeSheet" style="width:100%;text-align:center">Потом</button></div>');
  D.boss = null; save(); render();
}
function bossLost(){
  D.bossLog.push(Object.assign({}, D.boss, {end:today(), lost:true}));
  D.boss = null; D.stake = ''; save(); render(); newBoss();
}

/* ---------- Мечта: текст и фильм ---------- */
function vDream(){
  const top = '<div class="top"><div class="date">Твоя мечта</div>' + (window.Help ? Help.btn() : '') + '</div><h1 class="hello">Жизнь через год, <em>как будто она уже есть</em></h1>' +
    '<button class="playbtn" data-a="' + (filmFrames().length ? 'filmOnly' : 'fmAdd') + '" data-v="future" aria-label="Смотреть фильм мечты"><span>' + PLAY + '</span></button>';
  let h = (window.Guide ? Guide.tip('dream') : '') + '<div class="card focus" data-a="editDream" style="--sc:var(--sun)"><div class="cap">Как ты живёшь</div><div class="dream-text' + (String(D.dream || '').length > 170 ? ' long' : '') + '">' + esc(D.dream || 'Пока пусто. Нажми и напиши пару фраз в настоящем времени.') + '</div><div class="links"><span class="link">Изменить</span></div>' + (window.Photo ? Photo.row('dream') : '') + '</div>';
  if (window.Plus) h += Plus.moneyCard();
  h += '<div class="sec">Фильм мечты</div><p class="soft" style="font-size:15px;line-height:1.45;margin:8px 4px 0">Твой рассказ, твои фото и музыка. Каждое утро, перед первым делом.</p>';
  h += window.Film ? '<div class="card film-ed">' + Film.editorHTML(D) + '</div>' : '';
  h += '<div class="sec">Цель на 30 дней</div><div class="card" data-a="editMonth" style="--sc:var(--leaf)"><div class="cap">Отчёт ' + human(addDays(D.month.start, 29)) + '</div><p style="margin-top:10px">' + (D.month.promise ? '<b>' + esc(D.month.promise) + '</b>' : 'Не задана. Нажми, чтобы задать.') + '</p>' + (window.Photo ? Photo.row('month') : '') + '</div>';
  h += '<div class="sec">Награды для бонуса</div><div class="card" data-a="editRewards" style="--sc:var(--honey)"><div class="cap">Иногда выпадают после «Сдержал»</div><p style="margin-top:10px">' + D.rewards.map(esc).join(' · ') + '</p></div>';
  return hero(top) + land(h);
}
function editText(title, sub, value, onSave, area, ph, src){
  sheet('<h1 class="step-h">' + esc(title) + '</h1>' + (sub ? '<p class="step-p">' + esc(sub) + '</p>' : '') +
    (area ? '<textarea class="field" id="et" placeholder="'+esc(ph||'')+'">' + esc(value||'') + '</textarea>' : '<textarea class="field one" rows="1" id="et" placeholder="'+esc(ph||'')+'">' + esc(value||'') + '</textarea>') +
    '<button class="btn" data-a="saveText">Сохранить</button>' + (src && window.Photo ? '<button class="btn ghost" data-a="phFor" data-v="' + src + '" data-save="1">Сохранить и подобрать фото</button>' : ''));
  window.__saveText = () => { onSave($('#et').value.trim()); save(); closeSheet(); render(); };
}
async function frameVoice(i){
  recSheet('Скажи фразу вслух', '«' + (D.film[i].text || '…') + '». Спокойно, как о том, что уже есть.', v => {
    if (D.film[i].voice) post({type:'delFile', name:D.film[i].voice});
    D.film[i].voice = v.file; D.film[i].dur = v.dur; save(); refreshFilmEditor();
  }, 20);
}

/* ---------- Путь: неделя, голоса, месяц ---------- */
function weekDays(){ const t = today(); return [...Array(7)].map((_,i) => addDays(t, i-6)); }
function weekDue(){
  const dw = new Date().getDay();
  if (dw !== 0) return false;
  return weekDays().some(k => D.days[k] && D.days[k].kept === true) && !(D.weekSeen === today());
}
function vPath(){
  if (weekDue()){ D.weekSeen = today(); save(); }
  const ks = weekDays();
  const kc = ks.filter(k => D.days[k] && D.days[k].kept === true).length;
  const top = '<div class="top"><div class="date">Путь за 7 дней</div>' + (window.Help ? Help.btn() : '') + '</div>' +
    '<div class="big">' + kc + '<small>из 7</small></div><h1 class="hello" style="margin-top:12px">' + (kc >= 5 ? 'Сильная неделя' : kc >= 3 ? 'Держишь ритм' : kc ? 'Есть начало' : 'Неделя ждёт первого сдержанного слова') + '</h1>';
  const photos = [], voices = [];
  Object.keys(D.days).sort().reverse().forEach(k => { const p = D.days[k].proof; if (!p) return; (p.type === 'photo' ? photos : voices).push(Object.assign({k}, p)); });
  const wPhotos = photos.filter(p => ks.includes(p.k)), wVoices = voices.filter(p => ks.includes(p.k));
  const ms = window.Live ? Live.monthKeys() : [];
  let h = (window.Guide ? Guide.tip('path') : '') + (window.Plus ? Plus.yearCard('path') : '');
  h += ms.length ? Live.monthCard(ms[0]) + (ms.length > 1 ? '<div class="links" style="flex-wrap:wrap;margin:0 2px 14px">' + ms.slice(1, 7).map(m => '<button class="link" data-a="lvWatch" data-v="' + m + '">Фильм: ' + MONTHS_N[+m.slice(5)-1] + '</button>').join('') + '</div>' : '') : '';
  h += '<div class="card" style="--sc:var(--coral)"><div class="cap">Голосовые за неделю</div>' + (wVoices.length ? wVoices.map(v => '<div class="voice"><button class="pbtn" data-a="play" data-f="'+esc(v.file)+'">'+PLAY+'</button><div><div class="d">'+human(v.k)+'</div><div class="t">'+esc(v.text||'Голосовая заметка')+'</div></div></div>').join('') + (wVoices.length > 1 ? '<button class="btn ghost" data-a="playAll">Слушать подряд</button>' : '') : '<p style="margin-top:8px">Пока пусто. Вечером после «' + keptWord() + '» запиши 15 секунд.</p>') + '</div>';
  if (wPhotos.length) h += '<div class="card" style="--sc:var(--skyb)"><div class="cap">Фото за неделю</div><div class="thumbs">' + wPhotos.map(p => '<div class="ph" data-img="'+esc(p.file)+'"></div>').join('') + '</div></div>';
  h += '<div class="card hot" style="--sc:var(--skyb)"><div class="cap">Разбор недели</div>' + (D.review && D.review.k === today() ? '<div class="letter-text" style="margin-top:12px;font-size:16px">' + esc(D.review.t) + '</div>' : '<p style="margin-top:8px">' + (hasAI() ? 'ИИ посмотрит на обещания и голосовые и честно скажет, что работает, а что нет.' : 'Подключи ИИ в настройках, и здесь будет честный разбор недели.') + '</p>' + (hasAI() ? '<button class="btn" data-a="review" style="--sc:var(--skyb)">Разобрать неделю</button>' : '')) +
    '<button class="btn ghost" data-a="shareWeek">Отправить отчёт другу</button></div>';
  if (window.Call) h += Call.section();
  const md = between(D.month.start, today()) + 1;
  h += '<div class="sec">30 дней</div><div class="card" style="--sc:var(--leaf)"><div class="cap">День ' + Math.min(md,30) + ' из 30</div><div class="tally m30" style="margin-top:14px"><div class="seg">' + [...Array(30)].map((_,i) => '<i class="' + (i < Math.min(md,30) ? 'on' : '') + '" ></i>').join('') + '</div></div><p style="margin-top:12px">' + (D.month.promise ? 'Цель: <b>' + esc(D.month.promise) + '</b>' : 'Цель месяца не задана.') + '</p>' + (md >= 30 ? '<button class="btn" data-a="monthReport" style="--sc:var(--leaf)">Отчёт месяца</button>' : '') + '</div>';
  if (D.bossLog.length) h += '<div class="sec">Боссы</div><div class="card">' + D.bossLog.slice().reverse().map(b => '<p style="padding:6px 0">' + (b.won ? '<span class="chip" style="--sc:var(--leaf)">победа</span> ' : '<span class="chip" style="--sc:var(--faint)">не в этот раз</span> ') + esc(b.title) + ' <span class="cap">' + (b.hits||[]).length + ' ' + plural((b.hits||[]).length,'удар','удара','ударов') + '</span></p>').join('') + '</div>';
  return hero(top) + land(h);
}
async function playAll(el){
  if (playAllOn){ stopVoice(); return; }
  const ks = weekDays().slice().reverse();   // как в списке: сначала новые
  const vs = ks.map(k => D.days[k] && D.days[k].proof).filter(p => p && p.type === 'voice');
  const tok = ++playAllTok;
  playAllOn = true;
  if (el) el.textContent = 'Остановить';
  try {
    for (const v of vs){
      if (tok !== playAllTok) break;
      toast(v.text ? v.text.slice(0,60) : 'Голосовая заметка');
      await playVoice(v.file);
    }
  } finally {
    playAllOn = false;
    if (el && el.isConnected) el.textContent = 'Слушать подряд';
  }
}
function weekText(){
  const ks = weekDays();
  const lines = ks.map(k => { const d = D.days[k]; return WDS[parse(k).getDay()] + ' ' + human(k) + ': ' + (d && d.promise ? (d.kept === true ? '✓ ' : d.kept === false ? '✗ ' : '· ') + d.promise : '—'); });
  const kc = ks.filter(k => D.days[k] && D.days[k].kept === true).length;
  return 'Мой отчёт за неделю' + (nameOf() ? ', ' + nameOf() : '') + '\n' + g('Сдержал обещаний', 'Сдержала обещаний', 'Сдержано обещаний') + ': ' + kc + ' из 7.\n\n' + lines.join('\n') +
    (D.boss ? '\n\nБосс недели: ' + D.boss.title + ', ' + D.boss.hits.length + ' ' + plural(D.boss.hits.length,'удар','удара','ударов') : '') +
    '\n\nЧерез неделю спроси с меня.';
}
async function review(){
  toast('Разбираю неделю…');
  const ctx = cctx(), p = Coach.reviewPrompt(ctx);
  const t0 = await ask(p.system, p.user, p.maxTokens, p.effort);
  const t = t0 && Coach.parseReview(t0, ctx);
  if (t){ D.review = {k:today(), t:t.trim()}; save(); render(); }
}
function monthReport(){
  const ks = [...Array(30)].map((_,i) => addDays(D.month.start, i));
  const kept = ks.filter(k => D.days[k] && D.days[k].kept === true);
  const photos = ks.map(k => D.days[k] && D.days[k].proof).filter(p => p && p.type === 'photo');
  over('<button class="x" data-a="closeOver">×</button><div class="cap">' + human(D.month.start) + ' — ' + human(ks[29]) + '</div><h1 class="step-h">Отчёт за 30 дней</h1>' +
    '<div class="card" style="--sc:var(--ochre)"><div class="cap">' + g('Ты обещал себе', 'Ты обещала себе', 'Обещание себе') + '</div><h2>' + esc(D.month.promise || 'Цель не была задана') + '</h2></div>' +
    '<div class="card flat"><div class="cap">' + g('Что ты сделал на самом деле', 'Что ты сделала на самом деле', 'Что сделано на самом деле') + ' · ' + kept.length + ' из 30</div>' + (kept.length ? kept.map(k => '<p style="padding:5px 0"><span class="cap">' + human(k) + '</span><br>' + esc(D.days[k].promise) + '</p>').join('') : '<p>Пока пусто. Это тоже честный ответ.</p>') + '</div>' +
    (photos.length ? '<div class="card flat"><div class="cap">Плёнка месяца</div><div class="thumbs">' + photos.map(p => '<div class="ph" data-img="'+esc(p.file)+'"></div>').join('') + '</div></div>' : '') +
    '<button class="btn" data-a="newMonth">Начать новые 30 дней</button>');
  hydrate($('#over'));
}
function newMonth(){
  editText('Цель на следующие 30 дней', 'Что конкретно ты сделаешь? Одно предложение.', '', v => {
    D.months.push(Object.assign({}, D.month, {end:today()}));
    D.month = {start:today(), promise:v};
  }, false, 'Через 30 дней я…');
  closeOver();
}

/* ---------- настройки ---------- */
let notifyPending = null, genderPending = null;
const notifyText = on => on ? 'Включены: утром письмо, вечером «' + keptAsk() + '»' : 'Выключены';
/* «Он / Она»: повторное нажатие снимает выбор */
const genderPick = (v, a) => '<div class="g-pick" role="group" aria-label="Как к тебе обращаться" style="display:flex;gap:10px;margin-top:10px">' +
  [['m','Он'],['f','Она']].map(([k, t]) => '<button type="button" class="opt' + (v === k ? ' sel' : '') + '" style="flex:1;min-width:0" data-a="' + a + '" data-v="' + k + '" aria-pressed="' + (v === k) + '">' + t + '</button>').join('') + '</div>';
function pickGender(el, cur){
  const v = cur === el.dataset.v ? '' : el.dataset.v;
  el.parentNode.querySelectorAll('button').forEach(b => { const on = b.dataset.v === v; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); });
  haptic();
  return v;
}
function settings(){
  const s = D.settings;
  notifyPending = s.notify; genderPending = D.gender || '';
  sheet('<div class="cap">Настройки</div><h1 class="step-h">Ты</h1>' +
    '<label class="cap" for="sn" style="display:block;margin-top:14px">Имя</label><input class="field" id="sn" maxlength="30" autocomplete="given-name" value="' + esc(D.name || '') + '">' +
    '<p class="step-p" style="font-size:13.5px;margin-top:10px">Как к тебе обращаться. Можно не выбирать.</p>' + genderPick(genderPending, 'setG') +
    '<h1 class="step-h" style="margin-top:28px">Ритм</h1>' +
    '<div class="set-row" style="margin-top:14px"><div><label class="cap">Утро</label><input class="field" id="sm" type="time" value="'+esc(s.morning)+'"></div>' +
    '<div><label class="cap">Вечер</label><input class="field" id="se" type="time" value="'+esc(s.evening)+'"></div></div>' +
    '<button class="opt'+(s.notify?' sel':'')+'" style="width:100%;margin-top:16px" data-a="toggleNotify"><small>Уведомления</small>' + notifyText(s.notify) + '</button>' + (window.Photo ? Photo.settings() : '') +
    '<h1 class="step-h" style="margin-top:28px">ИИ</h1>' +
    '<p class="step-p">' + (hasAI() ? 'Подключён. Письма, обещания и разборы пишет ИИ.' : 'Без ключа письма собираются из твоих же слов. С ключом их пишет ИИ: каждый раз по-новому и по твоим реальным делам.') + '</p>' +
    '<input class="field" id="sk" inputmode="text" placeholder="' + (hasAI() ? 'Новый ключ (если нужно заменить)' : 'Ключ Claude: sk-ant-…') + '" autocomplete="off" autocapitalize="off" spellcheck="false">' +
    '<p class="step-p" style="font-size:13.5px;margin-top:8px">Ключ хранится только на этом телефоне. Создаётся на platform.claude.com → API Keys. Оплата по факту, обычно меньше 1–2 $ в месяц.</p>' +
    (hasAI() ? '<button class="link" data-a="dropKey">Отключить ИИ</button>' : '') +
    (window.Guide ? '<button class="btn ghost" data-a="gdHow" style="margin-top:24px">Как тут всё устроено</button>' : '') + (window.Plus ? Plus.backupHTML() : '') + (window.OTA ? OTA.html() : '') +
    '<button class="btn" data-a="saveSettings">Сохранить</button>');
  window.OTA && OTA.mount($('#sbox'));
}
async function connectKey(k){
  const r = await call('setKey', {key:k}); window.__HASKEY = !!r.has;
  toast('Проверяю ключ…');
  const t = await ask('Отвечай одним словом.', 'Скажи «работает».', 1000, 'low');
  if (!t){ await call('setKey', {key:''}); window.__HASKEY = false; }
  toast(t ? 'ИИ подключён' : 'Ключ не сработал, проверь его');
  return !!t;
}
async function saveSettings(){
  const nm = ($('#sn') && $('#sn').value.trim()) || '';
  if (!nm){ toast('Напиши, как тебя зовут'); return; }
  D.name = nm.slice(0, 30);
  if (genderPending != null) D.gender = genderPending;
  D.settings.morning = $('#sm').value || '08:00';
  D.settings.evening = $('#se').value || '21:30';
  const k = $('#sk').value.trim();
  if (k){
    if (!/^sk-ant-/.test(k)) { toast('Ключ должен начинаться с sk-ant-'); return; }
    await connectKey(k);
  }
  if (notifyPending != null) D.settings.notify = notifyPending;
  notifyPending = null;
  save(); closeSheet(); render();
}

/* ---------- первый запуск ---------- */
let ob = {};
function dots(i, n){ return '<div class="dots">' + [...Array(n)].map((_,j) => '<i class="'+(j<=i?'on':'')+(j===i?' cur':'')+'"></i>').join('') + '</div>'; }
const obYard = n => window.World ? '<div class="ob-yard" aria-hidden="true">' + [['tent',24],['fire',50],['tree',84],['bench',66]].slice(0, n).map(q => '<i style="left:' + q[1] + '%">' + World.art(q[0]) + '</i>').join('') + '</div>' : '';
function onboarding(step){
  const N = 6;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.remove('on'));
  if (step === 0){
    over(dots(0,N) + '<h1 class="step-h">Привет. Как тебя зовут?</h1>' +
      '<p class="step-p">Так будут подписаны твои письма из будущего.</p>' +
      '<input class="field" id="obn" maxlength="30" placeholder="Имя" autocomplete="given-name" value="' + esc(D.name || '') + '">' +
      '<p class="step-p" style="font-size:13.5px;margin-top:18px">Как к тебе обращаться? Можно не выбирать.</p>' + genderPick(D.gender, 'obG') +
      '<button class="btn" data-a="ob" data-s="1">Дальше</button>' + (window.Plus && !D.onb ? '<button class="link" data-a="' + (window.Cloud && Cloud.can() ? 'clFrom' : 'bkPick') + '" style="width:100%;color:inherit">Есть копия? Восстановить</button>' : '') + obYard(1));
  } else if (step === 1){
    over(dots(1,N) + '<div class="kick">' + esc(nameOf()) + ', каждое утро письмо от тебя через год</div>' +
      '<p class="step-p" style="margin-top:16px">Фильм твоей мечты, одно обещание в день и счёт, который только растёт. Настройка займёт 5 минут, всё можно поменять потом.</p>' +
      '<button class="btn" data-a="ob" data-s="2">Начать</button>');
    document.body.classList.add('meet'); if (window.World){ World.cam('today'); World.pause(false); }
  } else if (step === 2){
    over(dots(2,N) + '<h1 class="step-h">Опиши жизнь через год, как будто она уже наступила</h1>' +
      '<p class="step-p">Настоящее время, конкретно: где живёшь, чем занимаешься, сколько зарабатываешь, кто рядом, как ты себя чувствуешь.</p>' +
      '<textarea class="field" id="obd" placeholder="Я просыпаюсь в… Мой день начинается с… Я зарабатываю… Рядом со мной…">' + esc(D.dream || '') + '</textarea>' +
      (D.dreamHint ? '<p class="step-p" style="font-size:13.5px;margin-top:8px">' + esc(D.dreamHint) + '</p>' : '') +
      '<button class="btn" data-a="ob" data-s="3">Дальше</button>');
  } else if (step === 3){
    if (!D.film.length && !ob.filmInit){
      ob.filmInit = true;
      if (window.Director && String(D.dream).trim().length >= 40){ Director.apply(D, Director.offline(D)); D.filmPrev = null; }
      else D.film = sentences(D.dream).slice(0,6).map(t => ({id:uid('f'), img:'', imgs:[], act:'future', text:t, voice:'', dur:0}));
      save();
    }
    over(dots(3,N) + '<h1 class="step-h">Фильм мечты</h1><p class="step-p">К каждой фразе добавь до 4 фото из галереи и скажи её своим голосом. Сейчас хватит пары кадров, остальное добавишь во вкладке «Мечта».</p>' +
      '<div id="obf" class="card film-ed">' + Film.editorHTML(D, {compact:true}) + '</div>' +
      '<button class="btn" data-a="ob" data-s="4">Дальше</button>');
    hydrate($('#over'));
  } else if (step === 4){
    over(dots(4,N) + '<h1 class="step-h">Цель на 30 дней</h1><p class="step-p">Через 30 дней приложение покажет: ' + g('что ты обещал и что сделал на самом деле', 'что ты обещала и что сделала на самом деле', 'какое было обещание и что сделано на самом деле') + '.</p>' +
      '<textarea class="field one" rows="1" id="obm" maxlength="120" placeholder="Через 30 дней я…">' + esc(D.month.promise||'') + '</textarea>' +
      '<h1 class="step-h" style="margin-top:30px;font-size:22px">Награды для случайного бонуса</h1><p class="step-p">Иногда после «' + keptWord() + '» выпадает одна из них. Через запятую.</p>' +
      '<textarea class="field one" rows="1" id="obr">' + esc(D.rewards.join(', ')) + '</textarea>' +
      '<button class="btn" data-a="ob" data-s="5">Дальше</button>' + obYard(3));
  } else if (step === 5){
    over(dots(5,N) + '<h1 class="step-h">Время</h1><p class="step-p">Утром придёт письмо, вечером короткое «' + keptAsk() + '». Больше ничего.</p>' +
      '<div class="set-row" style="margin-top:18px"><div><label class="cap">Утро</label><input class="field" id="obt1" type="time" value="'+esc(D.settings.morning)+'"></div>' +
      '<div><label class="cap">Вечер</label><input class="field" id="obt2" type="time" value="'+esc(D.settings.evening)+'"></div></div>' +
      '<p class="step-p" style="margin-top:22px">Босса недели (дело, которое ты откладываешь) назначишь на главном экране, ИИ подключишь в настройках.</p>' +
      '<button class="btn" data-a="ob" data-s="6">Готово</button>' + obYard(4));
  }
}
function obSave(next){
  if ($('#obn')){
    const nm = $('#obn').value.trim();
    if (!nm){ toast('Напиши, как тебя зовут'); return; }
    D.name = nm.slice(0, 30);
  }
  if ($('#obd')) D.dream = $('#obd').value.trim();
  if ($('#obm')) D.month.promise = $('#obm').value.trim();
  if ($('#obr')) D.rewards = $('#obr').value.split(',').map(s => s.trim()).filter(Boolean).slice(0,12);
  if ($('#obt1')) { D.settings.morning = $('#obt1').value || '08:00'; D.settings.evening = $('#obt2').value || '21:30'; }
  if (next === 3 && !D.dream){ toast('Напиши хотя бы пару предложений'); return; }
  save();
  if (next >= 6){ D.onb = true; D.start = D.start || today(); D.month.start = today(); save(); closeOver(); tab = 'today'; render(); return; }
  onboarding(next);
}

/* солнце можно потянуть: час идёт за пальцем, отпустил — время возвращается */
let sunDrag = null;
const realF = () => { const n = new Date(); return n.getHours() + n.getMinutes()/60; };
document.addEventListener('pointerdown', e => {
  const el = e.target.closest && e.target.closest('.sunhit'); if (!el || sunDrag) return;
  e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch(_){}
  const r = el.getBoundingClientRect();
  sunDrag = {id:e.pointerId, x0:e.clientX, cx:r.left + r.width/2, f0:sunF == null ? realF() : sunF, h:-1}; haptic('light');
});
document.addEventListener('pointermove', e => {
  if (!sunDrag || sunDrag.back || e.pointerId !== sunDrag.id) return;
  const dx = e.clientX - sunDrag.x0;
  sunX = Math.max(20, Math.min(innerWidth - 20, sunDrag.cx + dx));
  sunF = (((sunDrag.f0 + dx / innerWidth * 22) % 24) + 24) % 24;
  if (Math.floor(sunF) !== sunDrag.h){ sunDrag.h = Math.floor(sunF); haptic('light'); }
  theme();
});
function sunBack(e){
  if (!sunDrag || sunDrag.back || e.pointerId !== sunDrag.id) return;
  if (sunF == null){ sunDrag = null; return; }
  sunDrag.back = true;
  const x0 = sunX, x1 = sunDrag.cx, f0 = sunF, d = realF() - f0, dd = d > 12 ? d - 24 : d < -12 ? d + 24 : d, t0 = performance.now();
  const step = now => {
    const p = Math.min(1, (now - t0) / 1100), q = 1 - Math.pow(1 - p, 3);
    if (p >= 1){ sunF = sunX = null; sunDrag = null; theme(); haptic('medium'); return; }
    sunX = x0 + (x1 - x0) * q; sunF = (((f0 + dd * q) % 24) + 24) % 24; theme(); requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
document.addEventListener('pointerup', sunBack); document.addEventListener('pointercancel', sunBack);

/* герой отвечает на касание */
let pokeN = 0;
function pokeLine(){
  const d = dayIf() || {}, w = window.World && World.next(D.kept);
  const a = d.kept === true ? ['Слово сдержано', 'Хороший день', w ? 'Дальше: ' + w.t : 'Красота'] : d.promise ? ['Осталось одно дело', 'Верю в тебя', 'Хватит и 2 минут'] : ['Привет', 'Тебе письмо', 'Что пообещаем?'];
  return a[pokeN++ % a.length];
}

/* ---------- действия ---------- */
const act = {
  tab: el => { tab = el.dataset.v; haptic(); render(); view.scrollTop = 0; },
  settings, closeOver,
  /* длинную запись случайным касанием мимо окна не стереть */
  closeSheet: () => { if (recOn && recLong() && Date.now() - recT0 > 5000 && Date.now() - recSure > 4000){ recSure = Date.now(); toast('Запись сотрётся. Чтобы отменить, нажми ещё раз'); return; } recSure = 0; closeSheet(); },
  poke: (el, e) => { if (!window.World) return; const r = view.scrollTop < 40 && World.touch(e.clientX, e.clientY); if (!r) return; haptic(r === 'hero' ? 'light' : 'medium'); A.sfx && A.sfx('tap'); if (r === 'hero'){ World.poke(); World.say(pokeLine()); } },
  morning: () => morning(),
  quickPromise: () => choosePromise(),
  choosePromise: () => choosePromise(),
  pickOpt: el => { chosen = +el.dataset.i; document.querySelectorAll('.opt').forEach(o => o.classList.toggle('sel', o === el)); const own = $('#own'); if (own) own.value = ''; haptic(); },
  setPromise, notKept, undoKept, proofPhoto, proofVoice, tellDay,
  evYes: () => window.__evening && window.__evening(true), evNo: () => window.__evening && window.__evening(false),
  backTake, backNext: () => { backI++; haptic(); backScreen(); }, backClose: () => { D.backSeen = today(); save(); closeOver(); },
  lvWatch: async el => { if (!window.Live) return; over('', true); await Live.watch(el.dataset.v, $('#over')); if (!$('#over').hidden) closeOver(); },
  /* у кнопки-удержания клик не засчитывает (только удержание); с клавиатуры (detail 0) — можно */
  kept: (el, e) => { if (el && el.classList && el.classList.contains('hold') && !(e && e.detail === 0)) return; kept(); },
  proofSkip: () => { day().proofSkip = true; save(); drawToday(); render(); },
  readLetter: () => showLetter(false),
  play: el => { playAllTok++; if (window.Film) Film.hush(); playVoice(el.dataset.f); },
  recToggle, newBoss, saveBoss, bossHit, saveHit, bossWon, bossLost,
  newBossAfter: () => { closeSheet(); newBoss(); },
  filmNext: () => window.__filmNext && window.__filmNext(),
  filmSkip: () => window.__filmSkip && window.__filmSkip(),
  filmOnly: async () => { if (!filmFrames().length) { toast('Добавь в кадр фразу или картинку'); return; } await playFilm(); closeOver(); },
  editDream: () => editText('Жизнь через год', 'Настоящее время, конкретно.', D.dream, v => { D.dream = v; }, true, '', 'dream'),
  editMonth: () => editText('Цель на 30 дней', '', D.month.promise, v => { D.month.promise = v; }, false, 'Через 30 дней я…', 'month'),
  editRewards: () => editText('Награды', 'Через запятую.', D.rewards.join(', '), v => { D.rewards = v.split(',').map(s => s.trim()).filter(Boolean).slice(0,12); }),
  saveText: () => window.__saveText && window.__saveText(),
  frameAdd: () => { D.film.push({id:uid('f'), img:'', text:'', voice:'', dur:0}); save(); refreshFilmEditor(); act.frameText({dataset:{i:D.film.length-1}}); },
  frameImg: async el => { const i = +el.dataset.i; const n = await pickPhoto(); if (!n) return; if (D.film[i].img) post({type:'delFile', name:D.film[i].img}); D.film[i].img = n; save(); refreshFilmEditor(); },
  frameText: el => { const i = +el.dataset.i; editText('Фраза кадра', 'В настоящем времени: «Я живу…», «У меня…».', D.film[i].text, v => { D.film[i].text = v; }); const f = window.__saveText; window.__saveText = () => { f(); refreshFilmEditor(); }; },
  frameVoice: el => frameVoice(+el.dataset.i),
  frameUp: el => { const i = +el.dataset.i; const f = D.film.splice(i,1)[0]; D.film.splice(i-1,0,f); save(); refreshFilmEditor(); },
  frameDel: el => { const i = +el.dataset.i; const f = D.film.splice(i,1)[0]; if (f.img) post({type:'delFile', name:f.img}); if (f.voice) post({type:'delFile', name:f.voice}); save(); refreshFilmEditor(); },
  playAll, review, shareWeek: () => { if (NATIVE) post({type:'share', text:weekText()}); else { console.log(weekText()); toast('Отчёт готов к отправке'); } },
  monthReport, newMonth,
  toggleNotify: el => { notifyPending = !(notifyPending == null ? D.settings.notify : notifyPending); el.classList.toggle('sel', notifyPending); el.innerHTML = '<small>Уведомления</small>' + notifyText(notifyPending); },
  setG: el => { genderPending = pickGender(el, genderPending); },
  obG: el => { D.gender = pickGender(el, D.gender); },
  dropKey: async () => { await call('setKey', {key:''}); window.__HASKEY = false; toast('ИИ отключён'); closeSheet(); render(); },
  saveSettings,
  ob: el => obSave(+el.dataset.s),
};
function refreshFilmEditor(){ if (!$('#over').hidden && $('#obf')) { onboarding(3); } else render(); }
if (window.Photo) Object.assign(act, Photo.init({D, esc, today, save, sheet, closeSheet, toast, haptic, call, post, uid, ask, hasAI, pickPhotos, refresh: () => refreshFilmEditor(), delFile: name => post({type:'delFile', name})}));
if (window.Steps) Object.assign(act, Steps.init({D, esc, today, addDays, between, save, sheet, closeSheet, toast, haptic, ask, hasAI, ctx: cctx, connect: k => connectKey(k), promise: o => takePromise(o, o.k || '')}));
if (window.Call) Object.assign(act, Call.init({D, esc, today, addDays, parse, human, uid, nameOf, save, sheet, closeSheet, render, toast, haptic, post, call, recSheet, gapDays, notifyOn: () => D.settings.notify,
  delFile: name => post({type:'delFile', name}), redraw: () => { const y = view.scrollTop; render(); view.scrollTop = y; }, check: () => ringDue(), after: () => maybeBack(),
  bar: () => { barWas = null; statusBar(); }, quiet: () => { stopVoice(); filmStop(); A.setMusic(false); }}));
if (window.Room) Object.assign(act, Room.init({D, day, sheet, kept: () => keptBurst(null), esc, plural, addDays, parse, today, save, closeSheet, render, toast, haptic, post, notifyOn: () => D.settings.notify,
  bar: () => { barWas = null; statusBar(); }, quiet: () => { stopVoice(); filmStop(); A.setMusic(false); }}));
if (window.Guide) Object.assign(act, Guide.init({D, act, esc, today, g, keptWord, save, sheet, closeSheet, over, closeOver, render, toast, haptic, view, setTab: t => { tab = t; render(); }}));
if (window.Help) Object.assign(act, Help.init({esc, toast, haptic, ask, hasAI, connect: connectKey, tab: () => tab,
  go: v => { if (v === 'settings') return settings(); if (v === 'how') return act.gdHow(); act.gdGo({dataset:{v}}); }}));
const plusH = {D, S, esc, plural, between, addDays, parse, today, human, g, nameOf, save, sheet, closeSheet, over, closeOver, render, toast, haptic, audio:A, view, call, post, NATIVE, replace, editText: (...a) => editText(...a)};
if (window.Plus) Object.assign(act, Plus.init(plusH));
if (window.Cloud) Object.assign(act, Cloud.init(plusH));
if (window.Live){
  Live.init({D, save, ask, hasAI, fileUrl, playVoice, stopVoice, haptic, audio: A});
  setTimeout(() => { if (hasAI()) Live.drawMissing(); }, 9000);   // прошлые дни, которые ещё не нарисованы, понемногу
}
if (window.Film){
  Film.init({D, save, refresh: refreshFilmEditor, pickPhoto, pickPhotos, recSheet, fileUrl, playVoice, stopVoice, toast, uid, haptic, today,
    editText: (title, sub, value, onSave) => editText(title, sub, value, onSave),
    call, sheet, closeSheet, hydrate, audioFile: async name => { const r = await call('getFile', {name, mime:'audio/mp4'}); return r.ok ? r.url : ''; },
    delFile: name => post({type:'delFile', name}),
    ask: (sys, user, max, eff) => ask(sys, user, max, eff), hasAI,
    audio: A, onWatch: () => act.filmOnly()});
  Object.assign(act, Film.actions);
  if (window.Director) Object.assign(act, Director.init({D, save, refresh: refreshFilmEditor, toast, uid, haptic, today, ask, hasAI, sheet, closeSheet, hydrate, delFile: name => post({type:'delFile', name})}));
  setTimeout(() => { if (hasAI()) Film.refreshScript(D); }, 4000);   // сюжет готовится заранее, не чаще раза в неделю или после правки кадров
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]'); if (!el) return;
  const f = act[el.dataset.a]; if (!f) return;
  e.preventDefault(); A.unlock && A.unlock();
  f(el, e);
});
window.__open = what => {
  if (!D.onb || recOn && recLong() || (window.Room && Room.isOpen())) return;
  if (window.Help) Help.close();
  if (window.Call && (Call.isOpen() || (closeSheet(), ringDue()))) return;
  if (window.Room && what === 'morning' && Room.due() && $('#over').hidden) { Room.open(); return; }
  closeSheet();
  if (!$('#over').hidden) return;
  tab = 'today'; render();
  if (maybeBack()) return;
  const d = dayIf();
  if (what === 'morning' && !(d && d.promise)) morning();
  if (what === 'evening' && d && d.promise && d.kept == null) tellDay();
};

/* ---------- старт ---------- */
if (migratedName) save();   // имя и род из миграции сразу в хранилище
theme(); setInterval(theme, 60000);
render();
maybeBack();
post({type:'ready'});
planNotifications();
document.addEventListener('visibilitychange', () => { if (document.hidden && recOn && recLong()) recToggle(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && !(window.Room && Room.isOpen())){ theme(); if ($('#over').hidden){ if (!maybeBack()) render(); } } });
})();
