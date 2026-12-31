/* Мечта 16: режиссёр. Собирает «Фильм мечты» из всего рассказа «Как ты живёшь», а не из первых фраз.
   Рассказ → сцены (мысль, тон, что должно быть на фото) → кадры D.film. Слова человека сохраняем, ничего не выдумываем.
   С ключом ИИ раскадровку делает Claude, без ключа она собирается здесь же по темам.
   Director.beats(text): фраза → короткие титры, которые сменяют друг друга в такт.
   Данные: D.filmStory = {made, sig, src, title, hook, fin:{t,l}}, D.filmPrev = {film, filmStory, filmScript} (прежний фильм, можно вернуть).
   Поля кадра от режиссёра: story:1, tone:'calm'|'drive'|'tender', q (русский запрос фото), en (английский), beats? (титры от ИИ). */
(function(){
'use strict';
let H = {}, busy = false;
const MAXS = 14, ACTS = ['now', 'turn', 'future'];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hash = s => { let h = 5381; s = String(s || '').replace(/\s+/g, ' ').trim(); for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const stems = t => Array.from(new Set((String(t || '').toLowerCase().replace(/ё/g, 'е').match(/[a-zа-я0-9]+/g) || []).filter(w => w.length > 3).map(w => w.slice(0, 5))));
const like = (a, b) => { const x = stems(a), y = stems(b); return x.length && y.length ? x.filter(w => y.includes(w)).length / Math.min(x.length, y.length) : 0; };
const has = f => (f.imgs || []).length > 0;
const plural = (n, a, b, c) => { const k = n % 100, d = n % 10; return k > 10 && k < 20 ? c : d === 1 ? a : d > 1 && d < 5 ? b : c; };

/* ---------- титры внутри сцены ---------- */
const sentences = t => String(t || '').split(/\n+|(?<=(?:[.!?…]["»”]?))(?<!(?:^|[\s\d(])(?:тыс|руб|долл|млн|млрд|г|гг|ул|д|кв|т\.\s?д|т\.\s?п|т\.\s?е|им|см|стр|др)\.)\s+/i).map(s => s.trim()).filter(s => /[a-zа-яё0-9]/i.test(s));
function cutLong(s, max){
  if (s.length <= max) return [s];
  const mid = s.length / 2; let best = -1, bc = 1e9;
  const re = /(,\s|:\s|;\s|\s[—–-]\s|\s(?=(?:и|а|но|чтобы|потому|когда|где|который|которая|которые)\s))/gi; let m;
  while ((m = re.exec(s))){ const at = m.index + m[0].length, c = Math.abs(at - mid); if (at > 9 && s.length - at > 9 && c < bc){ bc = c; best = at; } }
  if (best < 0){ const l = s.lastIndexOf(' ', mid), r = s.indexOf(' ', mid); best = l > 0 && (r < 0 || mid - l <= r - mid) ? l + 1 : r + 1; if (best <= 0) return [s]; }
  return cutLong(s.slice(0, best).trim(), max).concat(cutLong(s.slice(best).trim(), max));
}
function beats(text){
  const out = [];
  sentences(text).forEach(s => {
    const c = s.match(/^([^:«"]{6,60}):\s+(.+)$/), list = x => x.replace(/[.!?…]+$/, '').split(/,\s+(?:а также\s+|и\s+)?|\s+и\s+(?=\S+$)/).map(y => y.trim()).filter(Boolean);
    const short = a => a.length >= 3 && a.every(x => x.length <= 24 && x.split(/\s+/).length <= 3);
    if (c && short(list(c[2]))){ out.push(c[1] + ':'); list(c[2]).forEach(x => out.push(cap(x))); return; }
    if (s.length > 34 && !c){ const a = list(s), z = a[a.length - 1] || ''; if (short(a) || short(a.slice(0, -1)) && z.length <= 48 && a.slice(0, -1).every(x => x.split(/\s+/).length <= 2)){ a.forEach(x => out.push(cap(x))); return; } }
    cutLong(s, 54).forEach((x, i) => out.push(i ? x : cap(x)));
  });
  return out.map(x => x.replace(/[,;]+$/, '').trim()).filter(Boolean);
}
const beatsOf = f => { const b = Array.isArray(f.beats) ? f.beats.filter(x => typeof x === 'string' && x.trim()) : []; return b.length ? b : beats(f.text); };

/* ---------- темы: тон сцены и что искать на фото ---------- */
const T = [
  ['mom', /(^|[^а-яё])(мам[аеуы]|мамой|матер)/i, 'tender', 'мама крупный план', 'mother portrait', 1],
  ['dad', /(^|[^а-яё])(отец|отц[аоуе]|пап[ауые]|папой|родител|бабушк|дедушк)/i, 'tender', 'родители вместе', 'parents', 1],
  ['love', /(девушк|(моя|мою|моей|с) любим(ая|ую|ой|ым)([^а-яё]|$)(?! *(работ|дел|занят))|жен[аоуы]([^а-яё]|$)|женой|муж([^а-яё]|$|а|ем)|свадьб|невест)/i, 'tender', 'пара на закате', 'couple sunset', 1],
  ['family', /(семь[яеиюё]|дет[ьи]|детьми|сын|доч[ькен]|близки|родны)/i, 'tender', 'семья за столом', 'family dinner', 1],
  ['car', /(машин|автомобил|(^|[^a-z])(bmw|mercedes|audi|porsche|tesla|toyota)|бмв|мерседес|за рул)/i, 'drive', 'спортивная машина дорога', 'sports car road'],
  ['travel', /(стран[аыу]?([^а-яё]|$)|путешеств|поездк|самол[её]т|турци|грузи|вьетнам|швейцари|казахстан|итали|япони|дуба|париж|горах|отпуск)/i, 'drive', 'путешествие горы', 'mountains travel'],
  ['money', /(доллар|\$|зарабат|доход|тыс|миллион|деньг|денег|приносит)/i, 'drive', 'рабочий стол ноутбук', 'laptop desk'],
  ['pray', /(молитв|молюсь|намаз|мечет|церк)/i, 'calm', 'рассвет тишина', 'sunrise'],
  ['body', /(осанк|тело|телом|подтянут|мышц|пресс|зеркал|трениров|трениру|спорт|зал[еа]?([^а-яё]|$)|бега[юе]|пробеж)/i, 'drive', 'тренировка в зале', 'fitness'],
  ['morning', /(просыпа|утр[оаеу]|утром|рассвет|на ногах|бодр|полон сил|полна сил|ещ[её] нет (пяти|шести|семи|восьми))/i, 'calm', 'утро рассвет окно', 'morning window'],
  ['home', /(дом[аеу]?([^а-яё]|$)|домой|квартир|комнат|веранд|вид[а-я]* из окна)/i, 'calm', 'красивый дом', 'house'],
  ['teach', /(препода|ученик|учител|урок)/i, 'drive', 'учитель у доски', 'teacher classroom'],
  ['work', /(работ|бизнес|сво[её]м? дел|мо[её] дело|компани|проект|клиент|канал|подписчик)/i, 'drive', 'работа за столом', 'office desk'],
  ['read', /(книг|чита[юе]|учусь|развива)/i, 'calm', 'книга и кофе', 'book coffee'],
  ['health', /(здоров)/i, 'calm', 'прогулка на природе', 'nature walk'],
  ['start', /(началас|начал[а-я]* нов|отправн|в тот день|с этого дня)/i, 'drive', 'рассвет дорога', 'road sunrise'],
  ['sea', /(мор[еяю]|океан|пляж)/i, 'calm', 'море закат', 'sea sunset']
];
const topic = s => T.find(t => t[1].test(s)) || null;
const LINK = /^(она|он|они|это|эта|этот|там|потом|теперь|тогда|и |а |но |ещ[её] (немного|я|у)|также|поэтому|у нас|первая|в тот день|куплен)/i;
/* рассказ → сцены без ИИ: соседние фразы об одном и том же держатся вместе */
function scenes(text){
  const out = [];
  String(text || '').split(/\n\s*\n|\n/).forEach(par => sentences(par).forEach((s, i) => {
    const t = topic(s), p = out[out.length - 1], len = p ? p.text.length + s.length : 0, soft = p && p.t && p.t[2] === 'tender', link = LINK.test(s), room = p && beats(p.text + ' ' + s).length <= 9;
    const same = p && (t && t === p.t || !t && !p.t), small = p && beats(p.text + ' ' + s).length <= 6;
    /* продолжение мысли («Она…», «В тот день…») не отрываем; новый абзац сам по себе повод для новой сцены */
    if (p && len < (soft ? 230 : 190) && (link && (!t || t === p.t || soft || len < 90) || same && (i ? small : beats(p.text + ' ' + s).length <= 2) || i && !t && small || i && room && s.length < 24)){ p.text += ' ' + s; if (!p.t) p.t = t; return; }
    out.push({text:s, t});
  }));
  /* одинокое слово в начале («Декабрь.») открывает следующую сцену */
  for (let i = out.length - 2; i >= 0; i--) if (!out[i].t && out[i].text.length < 16){ out[i + 1].text = out[i].text + ' ' + out[i + 1].text; out.splice(i, 1); }
  while (out.length > MAXS){ let k = 0, c = 1e9; for (let i = 0; i + 1 < out.length; i++){ const n = out[i].text.length + out[i + 1].text.length + (out[i].t && out[i + 1].t && out[i].t !== out[i + 1].t ? 40 : 0); if (n < c){ c = n; k = i; } } out[k].text += ' ' + out[k + 1].text; out[k].t = out[k].t || out[k + 1].t; out.splice(k + 1, 1); }
  return out.map(s => ({text:s.text, tone:s.t ? s.t[2] : 'calm', q:s.t ? s.t[3] : '', en:s.t ? s.t[4] : '', own:s.t ? !!s.t[5] : false, use:[]}));
}
const NAMES = D => D.gender === 'f' ? ['Жизнь, которую я выбрала', 'Мой год'] : D.gender === 'm' ? ['Жизнь, которую я выбрал', 'Мой год'] : ['Моя новая жизнь', 'Мой год'];
const offline = D => ({src:'offline', title:NAMES(D)[0], hook:'', fin:null, scenes:scenes(D.dream)});

/* ---------- раскадровка от Claude ---------- */
function prompt(D){
  const g = D.gender === 'f' ? 'Это женщина, «я» в женском роде.' : D.gender === 'm' ? 'Это мужчина, «я» в мужском роде.' : 'Род не указан, не добавляй слов, выдающих род.';
  const fr = (D.film || []).filter(f => has(f) && f.src !== 'month').map(f => JSON.stringify({id:f.id, text:String(f.text || '').slice(0, 160), photos:f.imgs.length})).join('\n');
  const system = 'Ты режиссёр короткого личного фильма. Человек написал рассказ о своей жизни через год и смотрит фильм по нему каждое утро, чтобы встать и начать действовать. Собери раскадровку: весь рассказ, сцена за сценой, титрами поверх фотографий под нарастающую музыку. ' + g + '\n\n' +
    'Что делает такой фильм сильным:\n' +
    '— Его собственные слова. Бери фразы из рассказа, сокращай, убирай повторы и канцелярит, исправляй опечатки. Не добавляй фактов, имён, чисел, мест, событий и чувств, которых там нет.\n' +
    '— Конкретика вместо общих слов: предмет, действие, место. Никаких «успех», «верь в себя», «мечты сбываются».\n' +
    '— Ничего важного не потеряно: каждая мысль рассказа попала в какую-то сцену, каждая один раз.\n' +
    '— Дуга: тихое утро, потом тело и дело, результат, движение (дорога, страны), самая тёплая сцена о близких ближе к концу, затем сильная последняя сцена. Соседние мысли можно переставить ради дуги, но сюжет должен читаться связно. Если в рассказе есть дата или день, с которого всё началось, это хорошая последняя сцена.\n' +
    '— Если рассказ начинается с тяжёлого прошлого, не смягчай и не прячь его: сначала прошлое, потом перелом отдельной сценой, потом новая жизнь. Этот порядок не меняй.\n' +
    '— Ритм: титр держится на экране одну-две секунды. Перечисления раздавай по одному слову на титр, важную фразу или чужую прямую речь оставляй целой.\n' +
    '— Без восклицательных знаков, эмодзи и тире.';
  const user = 'Рассказ:\n' + String(D.dream || '').trim().slice(0, 4000) + '\n\nУже есть кадры с фото (фото потеряться не должны, привяжи к подходящей сцене через use):\n' + (fr || '(нет)') +
    '\n\nПоля:\n— title: название, 2–4 слова из мира рассказа.\n— hook: одна фраза до 9 слов, с которой фильм начинается, о дистанции между сегодня и этой жизнью. Честно, без лести.\n' +
    '— scenes: от 6 до ' + MAXS + ' сцен. beats: 1–5 титров сцены по порядку, каждый до 52 знаков, вместе читаются как связный текст. tone: calm (тихо), drive (энергия), tender (самое личное, музыка стихнет; не больше двух таких сцен и не первая). ' +
    'q: что снять на фото, русский запрос 2–4 слова, видимые предметы и место. en: то же по-английски, 1–2 простых слова. own: true, если здесь нужно только своё фото (близкие люди). use: id подходящих кадров из списка или [].\n— fin: t 2–5 слов и l до 14 слов, мост к одному делу сегодня.\n\n' +
    'Ответь только JSON:\n{"title":"…","hook":"…","scenes":[{"beats":["…"],"tone":"calm","q":"…","en":"…","own":false,"use":[]}],"fin":{"t":"…","l":"…"}}';
  return {system, user, maxTokens:9000};
}
const tidy = (s, n) => typeof s === 'string' ? s.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/!+/g, '.').replace(/\s*[—–]\s*/g, ', ').replace(/\s+/g, ' ').trim().slice(0, n) : '';
/* ответ принимаем, только если он про этот рассказ: ни одного нового числа и почти все мысли на месте */
function parse(t, D){
  let j = null; try { t = String(t || ''); j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch(e){ return null; }
  if (!j || !Array.isArray(j.scenes)) return null;
  const src = String(D.dream || ''), nums = s => (String(s).replace(/(\d)[\s\u00a0.,](?=\d{3}(\D|$))/g, '$1').match(/\d+/g) || []), known = nums(src), thousand = known.map(x => x + '000'), okNum = s => nums(s).every(x => known.includes(x) || thousand.includes(x));
  const sc = j.scenes.map(s => {
    const b = (Array.isArray(s && s.beats) ? s.beats : []).map(x => tidy(x, 90)).filter(Boolean).slice(0, 7); if (!b.length || !okNum(b.join(' '))) return null;
    return {beats:b, text:b.reduce((a, x) => a + (a ? (/[.!?…:,]$/.test(a) ? ' ' : /^[а-яёa-z]/.test(x) ? ' ' : '. ') : '') + x, ''), tone:['calm', 'drive', 'tender'].includes(s.tone) ? s.tone : 'calm', q:tidy(s.q, 60), en:/^[a-z][a-z -]{1,40}$/i.test(s.en || '') ? s.en.toLowerCase() : '', own:!!s.own, use:Array.isArray(s.use) ? s.use.filter(x => typeof x === 'string') : []};
  });
  if (sc.length < 3 || sc.length > MAXS + 2 || sc.some(s => !s)) return null;
  const a = stems(src), b = stems(sc.map(s => s.text).join(' ')); if (a.length > 8 && (b.filter(w => a.includes(w)).length / Math.max(1, b.length) < .6 || a.filter(w => b.includes(w)).length / a.length < .5)) return null;
  const hook = tidy(j.hook, 80), f = j.fin || {};
  return {src:'ai', title:tidy(j.title, 40).replace(/\.$/, '') || NAMES(D)[0], hook:okNum(hook) ? hook : '', fin:tidy(f.t, 44) ? {t:tidy(f.t, 44), l:okNum(f.l || '') ? tidy(f.l, 130) : ''} : null, scenes:sc};
}

/* ---------- раскадровка → кадры ---------- */
const filesOf = p => { const o = []; ((p && p.film) || []).forEach(f => { o.push(...(f.imgs || [])); if (f.voice) o.push(f.voice); }); return o; };
function apply(D, plan){
  const old = D.film || [], before = D.filmPrev, uid = H.uid || (p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
  const fr = plan.scenes.map(s => { const f = {id:uid('f'), story:1, act:'future', text:s.text, tone:s.tone, q:s.q, en:s.en, own:s.own ? 1 : 0, img:'', imgs:[], voice:'', dur:0}; if (s.beats) f.beats = s.beats; return f; });
  const keep = [];
  old.forEach(o => {
    const said = String(o.text || '').trim(); let k = plan.scenes.findIndex(s => s.use.includes(o.id)), sc = 0;
    if (k < 0){ plan.scenes.forEach((s, i) => { const v = Math.max(like(o.text, s.text), said && topic(said) && topic(said) === topic(s.text) ? .45 : 0); if (v > sc){ sc = v; k = i; } }); if (sc < .4) k = -1; }
    /* цель месяца и кадры «Сейчас»/«Поворот» человек ставил сам, их не трогаем */
    if (o.src === 'month' || o.act !== 'future' && usable(o)){ keep.push(o); return; }
    const room = k >= 0 && fr[k].imgs.length + (o.imgs || []).length <= 4;
    if (room){
      const f = fr[k]; f.imgs.push(...(o.imgs || [])); f.img = f.imgs[0] || ''; if (o.src && !f.src) f.src = o.src;
      if (o.voice && !f.voice && said && like(said, f.text) > .8 && Math.abs(said.length - f.text.length) < 25){ f.voice = o.voice; f.dur = o.dur; }
    } else if (has(o)) keep.push(o);
  });
  /* фото без подходящей сцены остаются отдельными кадрами перед финалом */
  const own = keep.filter(o => o.act !== 'future'), extra = keep.filter(o => o.act === 'future'), last = fr.pop();
  D.filmPrev = {film:old.map(f => Object.assign({}, f, {imgs:(f.imgs || []).slice()})), filmStory:D.filmStory || null, filmScript:D.filmScript || null};
  D.film = own.sort((a, b) => ACTS.indexOf(a.act) - ACTS.indexOf(b.act)).concat(fr, extra, last ? [last] : []);
  D.filmStory = {made:H.today ? H.today() : '', sig:hash(D.dream), src:plan.src, title:plan.title, hook:plan.hook, fin:plan.fin}; D.filmScript = null;
  if (before && H.delFile){ const live = filesOf(D).concat(filesOf(D.filmPrev)); filesOf(before).forEach(n => { if (!live.includes(n)) H.delFile(n); }); }
  return D.film;
}
const usable = f => String(f.text || '').trim() || has(f);
function undo(D){
  const p = D.filmPrev; if (!p) return false;
  D.filmPrev = {film:D.film, filmStory:D.filmStory || null, filmScript:D.filmScript || null}; D.film = p.film; D.filmStory = p.filmStory; D.filmScript = p.filmScript; return true;
}
async function build(D){
  let plan = null;
  if (H.hasAI && H.hasAI() && H.ask){ const p = prompt(D); plan = parse(await H.ask(p.system, p.user, p.maxTokens, 'medium').catch(() => null), D); }
  return plan || offline(D);
}

/* ---------- интерфейс ---------- */
const ready = D => String(D.dream || '').trim().length >= 40;
const stale = D => !!D.filmStory && D.filmStory.sig !== hash(D.dream);
const secs = D => Math.round((window.Film ? Film.length(D) : 0) / 1000), mmss = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
function head(D){
  if (!ready(D)) return '';
  const st = D.filmStory, no = D.film.filter(f => f.story && !has(f)).length;
  return '<div class="dr-head"><h3>' + (!st ? 'Собрать фильм из рассказа' : stale(D) ? 'Рассказ изменился' : 'Фильм собран из рассказа') + '</h3><p>' +
    (!st ? 'Режиссёр разложит весь текст «Как ты живёшь» на сцены, поставит титры в такт музыке и подскажет, какое фото нужно каждой.' : stale(D) ? 'В фильме пока прежние слова. Фото при пересборке останутся на своих местах.' : D.film.length + ' ' + plural(D.film.length, 'сцена', 'сцены', 'сцен') + ', ' + mmss(secs(D)) + '. ' + (no ? 'Без фото: ' + no + '.' : 'Фото есть в каждой.')) + '</p>' +
    (!st || stale(D) ? '<button type="button" class="btn" data-a="drMake">' + (st ? 'Пересобрать' : 'Собрать фильм') + '</button>' : no ? '<button type="button" class="btn" data-a="drPhotos">Подобрать фото к сценам</button>' : '') +
    (st ? '<div class="links">' + (stale(D) ? '<span></span>' : '<button type="button" class="link" data-a="drMake">Собрать заново</button>') + (D.filmPrev ? '<button type="button" class="link" data-a="drUndo">Прежний фильм</button>' : '') + '</div>' : '') + '</div>';
}
async function make(){
  const D = H.D; if (busy) return; if (!ready(D)) return H.toast('Сначала опиши жизнь через год, хотя бы пару фраз');
  busy = true; const ai = H.hasAI && H.hasAI();
  H.sheet('<div class="cap">Фильм мечты</div><h1 class="step-h">Собираю фильм</h1><p class="step-p">' + (ai ? 'Читаю твой рассказ и раскладываю его на сцены. Это займёт до минуты.' : 'Раскладываю рассказ на сцены.') + '</p><div class="dr-wait"><i></i><i></i><i></i></div>');
  try { const text = D.dream, plan = await build(D); if (D.dream !== text) return; apply(D, plan); H.save(); H.refresh(); board(ai && plan.src !== 'ai'); H.haptic('success'); }
  finally { busy = false; }
}
function board(fell){
  const D = H.D, no = D.film.filter(f => f.story && !has(f)).length; let n = 0;
  H.sheet('<div class="cap">Фильм мечты</div><h1 class="step-h">' + esc(D.filmStory.title) + '</h1><p class="step-p">' + D.film.length + ' ' + plural(D.film.length, 'сцена', 'сцены', 'сцен') + ', ' + mmss(secs(D)) + '.' + (fell ? ' ИИ не ответил, собрал по темам рассказа. Можно попробовать ещё раз позже.' : '') + (no ? ' Осталось поставить фото: их не хватает в ' + no + ' ' + plural(no, 'сцене', 'сценах', 'сценах') + '.' : '') + '</p>' +
    (no ? '<button class="btn" data-a="drPhotos">Подобрать фото к сценам</button>' : '') + '<button class="btn' + (no ? ' ghost' : '') + '" data-a="fmWatch">Смотреть фильм</button>' +
    '<ol class="dr-list">' + D.film.map(f => '<li' + (f.tone === 'tender' ? ' class="t"' : '') + '><i' + (has(f) ? ' data-img="' + esc(f.imgs[0]) + '"' : '') + '>' + (has(f) ? '' : ++n && '') + '</i><span>' + esc(f.text || 'Фото без фразы') + '</span></li>').join('') + '</ol>');
  H.hydrate && H.hydrate(document.getElementById('sbox'));
}
/* фото сцена за сценой */
function photos(){
  const D = H.D, L = D.film.filter(f => f.story && !has(f)), all = L.length; let i = 0;
  if (!all || !window.Photo) return;
  const step = () => {
    while (i < all && (!D.film.includes(L[i]) || has(L[i]))) i++;
    if (i >= all){ H.closeSheet(); H.refresh(); return; }
    const f = L[i++];
    Photo.open({title:'Сцена ' + i + ' из ' + all + ': ' + f.text, q:f.q || f.text, en:f.en, exact:!!f.q, max:Math.min(4, Math.max(1, beatsOf(f).length)), own:!!f.own, add:ns => { f.imgs = (f.imgs || []).concat(ns).slice(0, 4); f.img = f.imgs[0] || ''; }, next:step});
  };
  step();
}
const actions = {
  drMake: el => { if (H.D.filmStory && !stale(H.D) && !el.dataset.sure){ el.dataset.sure = 1; el.textContent = 'Точно? Правки фраз сбросятся'; return; } make(); },
  drPhotos: photos, drUndo: () => { if (undo(H.D)){ H.save(); H.refresh(); H.toast('Вернул прежний фильм. Новый под той же кнопкой'); } }
};
window.Director = {init: h => { H = h; return actions; }, beats, beatsOf, scenes, offline, prompt, parse, apply, undo, build, head, stale, topic, hash};
})();
