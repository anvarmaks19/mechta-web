/* «Мечта 5» — Фильм мечты: сюжет в трёх актах, кинематографичный плеер, редактор кадров.
 * window.Film = {init, migrate, play, stop, scriptPrompt, parseScript, offlineScript, needsScript, refreshScript, editorHTML, actions}
 * Модель кадра: {id, img, imgs:[≤4], act:'now'|'turn'|'future', text, voice, dur}. img = imgs[0] (совместимость).
 * Сценарий: D.filmScript = {made, sig, src, title, scenes:[{frameId|null, act, kind:'title'|'frame'|'today', title, line}]}
 */
(function(){
'use strict';

const ACTS = ['now', 'turn', 'future'];
const ACT_NAME = {now:'Сейчас', turn:'Поворот', future:'Через год'};
/* род из D.gender: G(D, 'решил', 'решила', 'без рода') */
const G = (D, m, f, n) => { const g = D && D.gender; return g === 'f' ? f : g === 'm' ? m : n; };
const ACT_HINT = {now:'Где ты сегодня. Честно, как есть.', turn:'Момент решения и первый шаг.', future:'Жизнь мечты, как будто она уже наступила.'};
const ACT_TEXT_SUB = {
  now:'Как есть сейчас, без прикрас: «Сейчас я…»',
  turn:'Момент решения: «В тот день я…», «Хватит откладывать…»',
  future:'В настоящем времени: «Я живу…», «У меня…»'
};
const MAX_IMGS = 4;

let H = {};                     // хуки от приложения (Film.init)
const canAI = () => !!H.ask && (!H.hasAI || !!H.hasAI());
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const dkey = d => d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate());
const parseK = k => { const [y,m,d] = String(k).split('-').map(Number); return new Date(y, (m||1)-1, d||1, 12); };
const today = () => (H.today ? H.today() : dkey(new Date()));
const between = (a, b) => Math.round((parseK(b) - parseK(a)) / 864e5);
let seq = 0;
const uid = p => H.uid ? H.uid(p) : (p||'x') + Date.now().toString(36) + (seq++).toString(36);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const rankOf = a => { const i = ACTS.indexOf(a); return i < 0 ? 2 : i; };
const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch(e){ return false; } };
const weekNo = () => Math.floor(between('2024-01-01', today()) / 7);
const pick = (arr, salt) => arr[(((weekNo() + (salt||0)) % arr.length) + arr.length) % arr.length];

function jsonFrom(t){
  if (!t) return null;
  t = String(t);
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(t.slice(a, b+1)); } catch(e){ return null; }
}
/* чистка текста от ИИ: без кавычек-обёрток, эмодзи, восклицаний и лишней длины */
function clean(s, n){
  if (typeof s !== 'string') return '';
  s = s.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\s+/g, ' ').trim()
       .replace(/^[«"'„“]+|[»"'”]+$/g, '').replace(/!+/g, '.').replace(/\.\.$/, '.').trim();
  if (n && s.length > n){ const c = s.slice(0, n); s = c.slice(0, Math.max(c.lastIndexOf(' '), n - 12)).replace(/[,;:\s]+$/, '') + '…'; }
  return s;
}
const shortQ = (s, n) => clean(String(s||'').replace(/[.!?…]+$/, ''), n || 48);

/* ---------- модель ---------- */
const usable = f => f && ((typeof f.text === 'string' && f.text.trim()) || (Array.isArray(f.imgs) && f.imgs.length));
function syncImg(f){ f.imgs = (f.imgs || []).filter(Boolean).slice(0, MAX_IMGS); f.img = f.imgs[0] || ''; }
function migrate(D){
  if (!D || typeof D !== 'object') return D;
  if (!Array.isArray(D.film)) D.film = [];
  D.film = D.film.filter(f => f && typeof f === 'object' && !Array.isArray(f));
  D.film.forEach(f => {
    if (!f.id) f.id = uid('f');
    let imgs = Array.isArray(f.imgs) ? f.imgs.filter(s => typeof s === 'string' && s) : [];
    if (typeof f.img === 'string' && f.img && imgs.indexOf(f.img) < 0) imgs.unshift(f.img);
    f.imgs = imgs.slice(0, MAX_IMGS); f.img = f.imgs[0] || '';
    if (ACTS.indexOf(f.act) < 0) f.act = 'future';
    if (typeof f.text !== 'string') f.text = f.text == null ? '' : String(f.text);
    if (typeof f.voice !== 'string') f.voice = '';
    f.dur = +f.dur || 0;
  });
  if (window.Score) Score.cfg(D);
  const s = D.filmScript;
  if (s != null && (typeof s !== 'object' || !Array.isArray(s.scenes))) D.filmScript = null;
  return D;
}
function sig(D){
  const str = (D.film || []).filter(usable).map(f => f.id + ':' + f.act + ':' + String(f.text||'').trim() + ':' + (f.imgs||[]).length + (f.voice ? 'v' : '')).join('|') + '#' + String(D.dream||'').length;
  let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
function needsScript(D){
  const s = D && D.filmScript;
  if (!D || !(D.film || []).some(usable) || isStory(D)) return false;
  if (!s || !Array.isArray(s.scenes) || !s.scenes.length || !s.made) return true;
  if (s.sig !== sig(D)) return true;
  return between(s.made, today()) >= 7;
}
function dayNumber(D, o){
  if (o && +o.dayNumber > 0) return +o.dayNumber;
  return D && D.start ? Math.max(1, between(D.start, today()) + 1) : 1;
}

/* ---------- сценарист (ИИ) ---------- */
/* {m|f|n} в нашем тексте промпта → по роду */
const gp = (text, g) => String(text).replace(/\{([^{}|]*)\|([^{}|]*)\|([^{}|]*)\}/g, (_, m, f, n) => g === 'f' ? f : g === 'm' ? m : n);
function genderRule(D){
  const g = D && D.gender;
  if (g === 'f') return 'Род: это женщина. Всё о ней и от её «я» в женском роде («я решила», «я выбрала», «я перестала откладывать»).';
  if (g === 'm') return 'Род: это мужчина. Всё о нём и от его «я» в мужском роде («я решил», «я выбрал», «я перестал откладывать»).';
  return 'Род не указан: пиши без рода. Никаких «я решил», «я решила», «решил(а)»: настоящее время, безличные обороты и существительные («решение принято», «день решения», «хватит откладывать»).';
}
function scriptPrompt(D, o){
  migrate(D);
  const frames = D.film.filter(usable);
  const n = dayNumber(D, o);
  const ks = Object.keys(D.days || {}).filter(k => k < today()).sort().slice(-7);
  const kept7 = ks.filter(k => D.days[k] && D.days[k].kept === true).length;
  const miss7 = ks.filter(k => D.days[k] && D.days[k].kept === false).length;
  const boss = D.boss && !D.boss.won ? D.boss.title : '';
  const g = D.gender === 'f' ? 'f' : D.gender === 'm' ? 'm' : '';
  const name = String(D.name || '').trim().slice(0, 30);
  const system = gp(
    'Ты режиссёр монтажа и сценарист. Собираешь для человека ' + (name ? 'по имени ' + name + ' ' : '') + 'личный «фильм мечты» (mind movie) на 60–90 секунд, который {он смотрит|она смотрит|смотрят} каждое утро в приложении «Мечта». ' +
    'Пишешь по-русски, коротко и живо, как титры хорошего трейлера. Без пафоса и мотивационных клише («ты сможешь», «верь в себя», «вселенная», «успех», «мечты сбываются»), без канцелярита, без эмодзи, без восклицательных знаков, без кавычек, без тире-цепочек. ' +
    'Не выдумывай фактов: никаких имён, сумм, мест и событий, которых нет в тексте мечты и кадров. Не добавляй тем, которых там нет. Обстановку и ощущения добавлять можно. ' +
    'Как это работает психологически, на это и опирайся: ' +
    '1) мысленный контраст: сначала честно, где человек сейчас, потом мечта; такой контраст двигает к действию сильнее, чем одна сладкая фантазия; ' +
    '2) идентичность: поворот это не «однажды», а решение стать человеком, который держит слово себе; каждое сдержанное маленькое обещание это голос за этого человека; ' +
    '3) жизнь мечты в настоящем времени, через тело и чувства: что видно, слышно, ощущается утром обычного дня; конкретика, а не абстракции; ' +
    '4) финал всегда возвращает в сегодня: мост к одному маленькому обещанию, которое выбирается сразу после фильма. ' +
    'Титры от первого лица («я») или на «ты». ', g) + genderRule(D);
  const fr = frames.map(f => JSON.stringify({id:f.id, act:f.act, text:String(f.text||'').trim().slice(0, 200), photos:(f.imgs||[]).length, voice:!!f.voice})).join('\n');
  const user = gp(
    'Жизнь мечты {его|её|его/её} словами: ' + (String(D.dream||'').trim().slice(0, 1200) || '(не описана)') +
    '\nДень пути в приложении: ' + n +
    '\nСдержано обещаний всего: ' + (+D.kept || 0) + '. За последние 7 дней: сдержано ' + kept7 + ', не сдержано ' + miss7 + '.' +
    '\nДело, которое откладывается (босс недели): ' + (boss || 'нет') +
    '\nЦель на 30 дней: ' + ((D.month && D.month.promise) || 'не задана') +
    '\n\nКадры (act {он задал сам|она задала сама|задан заранее}, не меняй его; text озвучен своим голосом, если voice=true):\n' + (fr || '(пусто)') +
    '\n\nСобери трейлер в трёх актах:\n' +
    '— Акт now «Сейчас»: 1–2 титра. Честно и коротко, где человек сегодня, по фактам выше (день пути, счёт обещаний, что откладывается). Без стыда и без жалости. Потом кадры с act=now, если есть.\n' +
    '— Акт turn «Поворот»: 1 титр про момент решения, день, когда откладывать стало нельзя. Если есть босс недели, можно на него сослаться. Потом кадры с act=turn.\n' +
    '— Акт future «Через год»: титр-открытие акта, затем кадры с act=future в самом сильном порядке (от утра и тела к делу, деньгам и дому или как ложится сюжет). Между ними 1–2 коротких титра-перебивки, которые подхватывают следующий кадр.\n' +
    '— Финал today: title 2–5 слов и line до 16 слов, мост к одному обещанию сегодня. Номер дня не пиши, приложение подставит его само.\n' +
    'Правила: title у титров 2–5 слов; line у титров необязательна, до 12 слов. Каждый кадр ровно один раз, ссылайся по frameId. ' +
    'У сцены-кадра title это необязательная надпись 1–3 слова поверх кадра (место, время суток), line пустая, если у кадра есть text; если text пустой, напиши line: одна фраза в настоящем времени до 12 слов по мотивам мечты. ' +
    'Всего титров не больше 6. Название фильма: 2–4 слова.\n\n', g) +
    'Ответь только JSON, без markdown и пояснений:\n' +
    '{"title":"…","scenes":[{"kind":"title","act":"now","title":"…","line":"…"},{"kind":"frame","act":"future","frameId":"…","title":"","line":""},{"kind":"today","act":"future","title":"…","line":"…"}]}';
  return {system, user, maxTokens:1400};
}

/* фильм из рассказа (js/director.js): без служебных актов, сразу история */
function storyScript(D){
  const st = D.filmStory, d = defaultToday(), kept = +D.kept || 0, sc = [];
  const own = D.film.filter(f => usable(f) && !f.story && f.act !== 'future'), tale = D.film.filter(f => usable(f) && own.indexOf(f) < 0);
  const day = Math.floor(between('2024-01-01', today()));
  const lines = kept ? ['Сдержано обещаний: ' + kept + '. Каждое ведёт сюда.', 'Уже ' + kept + ' раз слово сдержано. Дальше так.', 'Счёт открыт: ' + kept + '. Сегодня может стать больше.'] : ['Всё это начинается с одного обещания.', 'Первый шаг можно сделать сегодня.'];
  own.forEach(f => sc.push({frameId:f.id, act:f.act, kind:'frame', title:'', line:''}));
  sc.push({frameId:null, act:'now', kind:'title', title:st.hook || 'Вот куда я иду', line:lines[day % lines.length]});
  tale.forEach(f => sc.push({frameId:f.id, act:'future', kind:'frame', title:'', line:''}));
  const f = st.fin && day % 2 === 0 ? st.fin : null;
  sc.push({frameId:null, act:'future', kind:'today', title:f ? f.t : d.t, line:f ? f.l || d.l : d.l});
  return {story:1, made:st.made, src:st.src, title:st.title, scenes:sc};
}
const isStory = D => !!(window.Director && D.filmStory && D.film.some(f => f.story));
function defaultToday(){
  return pick([
    {t:'Всё решает сегодня', l:'Год складывается из таких дней. Выбери одно обещание и сдержи его.'},
    {t:'Следующий кадр за тобой', l:'Фильм закончился. Дальше снимаешь ты: одно дело сегодня.'},
    {t:'Начинается с малого', l:'Всё, что было в фильме, начинается с одного сдержанного слова. Сегодня.'}
  ], 1);
}
/* приводит любой сценарий к рабочему виду: только живые кадры, каждый один раз, акты по порядку, финал в конце */
function normalize(j, D, src){
  if (!j || !Array.isArray(j.scenes)) return null;
  const frames = (D.film || []).filter(usable), byId = {};
  frames.forEach(f => { byId[f.id] = f; });
  const used = {}, out = [];
  let fin = null, titles = 0;
  j.scenes.forEach(s => {
    if (!s || typeof s !== 'object') return;
    const kind = s.kind === 'frame' || s.kind === 'today' ? s.kind : (s.frameId && byId[s.frameId] ? 'frame' : 'title');
    if (kind === 'frame'){
      const f = byId[s.frameId]; if (!f || used[f.id]) return; used[f.id] = 1;
      out.push({frameId:f.id, act:f.act, kind, title:clean(s.title, 28), line:String(f.text||'').trim() ? '' : clean(s.line, 110)});
    } else if (kind === 'today'){
      if (!fin) fin = {frameId:null, act:'future', kind, title:clean(s.title, 40), line:clean(s.line, 150)};
    } else {
      const t = clean(s.title, 44); if (!t || titles >= 7) return;
      const prev = out[out.length-1];
      if (prev && prev.kind === 'title' && prev.title === t) return;
      titles++;
      out.push({frameId:null, act:ACTS.indexOf(s.act) >= 0 ? s.act : 'future', kind:'title', title:t, line:clean(s.line, 110)});
    }
  });
  frames.forEach(f => { if (!used[f.id]) out.push({frameId:f.id, act:f.act, kind:'frame', title:'', line:''}); });
  if (frames.length && !out.some(s => s.kind === 'frame')) return null;
  const scenes = out.map((s, i) => ({s, i})).sort((a, b) => rankOf(a.s.act) - rankOf(b.s.act) || a.i - b.i).map(x => x.s);
  const d = defaultToday();
  scenes.push({frameId:null, act:'future', kind:'today', title:(fin && fin.title) || d.t, line:(fin && fin.line) || d.l});
  return {made: j.made || today(), sig: j.sig || sig(D), src: src || j.src || 'ai', title: clean(j.title, 40) || G(D, 'Год, который я выбрал', 'Год, который я выбрала', 'Мой выбор на год'), scenes};
}
function parseScript(text, D){
  migrate(D);
  const j = (text && typeof text === 'object') ? text : jsonFrom(text);
  const s = normalize(j && {title:j.title, scenes:j.scenes}, D, 'ai');
  if (s){ s.made = today(); s.sig = sig(D); }
  return s;
}

/* сценарий без ИИ: из его кадров, счёта и босса */
/* перебивки по словам из кадров: только универсальные сферы */
const KEYS = [
  [/бизнес|сво[её]м? дел|компани|клиент|продаж|проект/i, 'Своё дело'],
  [/работ|карьер|команд|офис|коллег/i, 'Работа'],
  [/квартир|сво[йё]м? дом|жиль|ключи|комнат/i, 'Свой дом'],
  [/доход|зарабат|\$|долл|деньг|денег|сбережен|накоп/i, 'Свои деньги'],
  [/спорт|зал|тело|форм[ае]|бега?ю|пробеж|трениров|йог|танц/i, 'Тело'],
  [/уч[уиаеёо]с|курс|язык|универ|диплом/i, 'Учёба'],
  [/просыпа|утр[оа]/i, 'Утро'],
  [/путешеств|море|страны|перелёт|самол|отпуск/i, 'Дорога'],
  [/семь|родител|любим|муж|жен[аы]|дет[иь]|друз|близк/i, 'Свои люди']
];
function offlineScript(D, o){
  migrate(D);
  const frames = D.film.filter(usable);
  const kept = +D.kept || 0;
  const boss = D.boss && !D.boss.won ? D.boss.title : '';
  const by = a => frames.filter(f => f.act === a);
  const sc = [];
  const T = (act, title, line) => sc.push({frameId:null, act, kind:'title', title, line:line || ''});
  const F = f => sc.push({frameId:f.id, act:f.act, kind:'frame', title:'', line:''});
  // Акт 1: честно, где я сейчас
  if (kept === 0) T('now', pick(['Пока это только план', 'Где я сейчас', 'Точка отсчёта']), 'Ни одного сдержанного обещания. Нормальный старт, если начать.');
  else T('now', pick(['Уже не ноль', 'Где я сейчас', 'Счёт открыт']), 'Сдержано обещаний: ' + kept + '. Каждое считается как голос за то, кем я становлюсь.');
  by('now').forEach(F);
  // Акт 2: поворот
  if (boss) T('turn', 'Хватит откладывать', shortQ(boss, 90) + '. Неделя маленьких ударов.');
  else { const v = pick([
    {t:G(D, 'День, когда я перестал откладывать', 'День, когда я перестала откладывать', 'День, когда откладывать стало нельзя'), l:'Не с понедельника. С одного обещания сегодня.'},
    {t:G(D, 'Я выбрал', 'Я выбрала', 'Выбор сделан'), l:'Не идеальный момент. Просто этот.'},
    {t:'Без «потом»', l:'Одно маленькое дело в день. Каждый день.'}
  ], 2); T('turn', v.t, v.l); }
  by('turn').forEach(F);
  // Акт 3: через год
  const fut = by('future');
  T('future', pick(['Через год', 'Год спустя', 'Обычное утро']), pick(['Это уже обычная жизнь.', 'Всё это уже моё.', 'Так теперь выглядит мой день.'], 3));
  const usedK = {}; let inter = 0;
  fut.forEach((f, i) => {
    if (i > 0 && i % 2 === 0 && inter < 2){
      const k = KEYS.find(([re, t]) => !usedK[t] && re.test(f.text || ''));
      if (k){ usedK[k[1]] = 1; inter++; T('future', k[1], ''); }
    }
    F(f);
  });
  const d = defaultToday();
  sc.push({frameId:null, act:'future', kind:'today', title:d.t, line:d.l});
  const titles = [
    G(D, 'Год, который я выбрал', 'Год, который я выбрала', 'Мой выбор на год'), 'Человек, который держит слово', 'Моя следующая глава', 'Сначала было слово себе'
  ];
  return {made:today(), sig:sig(D), src:'offline', title:pick(titles, 4), scenes:sc};
}

let scriptBusy = false;
const scriptTried = {};
/* обновить сценарий через ИИ (раз в неделю или когда изменились кадры). Возвращает true, если обновил */
async function refreshScript(D, o){
  o = o || {};
  const ask = o.ask || (canAI() ? H.ask : null);
  if (!ask || scriptBusy) return false;
  migrate(D);
  if (!D.film.some(usable)) return false;
  if (!o.force && !needsScript(D)) return false;
  const key = sig(D) + today();
  if (!o.force && scriptTried[key]) return false;
  scriptTried[key] = 1; scriptBusy = true;
  try {
    const p = scriptPrompt(D, o);
    const t = await ask(p.system, p.user, p.maxTokens);
    const s = parseScript(t, D);
    if (!s) return false;
    D.filmScript = s; H.save && H.save();
    return true;
  } catch(e){ return false; }
  finally { scriptBusy = false; }
}

/* ---------- плеер ---------- */
const KB = [
  {f:[1, 0, 0],      t:[1.06, 0, -.8]},   // медленный наезд
  {f:[1.06, 0, 0],   t:[1, 0, 0]},        // отъезд
  {f:[1.04, -1, 0],  t:[1.04, 1, 0]},     // панорама вправо
  {f:[1.05, 0, 1],   t:[1.02, 0, -.6]}    // подъём
];
/* какая доля фото видна, если заполнить им рамку w×h; ниже FIT показываем целиком на размытом фоне */
const FIT = .9;
const seen = (d, w, h) => { if (!d || !d.w || !d.h || !w || !h) return 1; const a = d.w / d.h, b = w / h; return Math.min(a / b, b / a); };
const kbT = a => 'translate(' + a[1] + '%,' + a[2] + '%) scale(' + a[0] + ')';
const SKY = {now:'now', turn:'turn', future:'future', today:'today', open:'now'};

function words(text, d0, step, mask, accentLast){
  const ws = String(text||'').split(/\s+/).filter(Boolean);
  return ws.map((w, k) => {
    const cls = 'fm-w' + (accentLast && k === ws.length - 1 && ws.length > 1 ? ' fm-acc' : '');
    const inner = '<span class="' + cls + '" style="--d:' + Math.round(d0 + k*step) + 'ms">' + esc(w) + '</span>';
    return mask ? '<span class="fm-m">' + inner + '</span>' : inner;
  }).join(' ');
}
/* слова загораются по мере того, как их произносят */
function sung(text, sec){
  const ws = String(text || '').split(/\s+/).filter(Boolean), W = ws.reduce((a, w) => a + w.length + 2, 0) || 1, T = clamp(sec, .3, 14) * 1000; let c = 0;
  return ws.map(w => { const d = Math.round(T * c / W); c += w.length + 2; return '<span class="fm-w" style="--d:' + d + 'ms">' + esc(w) + '</span>'; }).join(' ');
}
function capSize(t){ const n = String(t||'').length; return n <= 34 ? 'l' : n <= 80 ? 'm' : 's'; }

function buildScenes(script, D, o, urls){
  const byId = {}; D.film.forEach(f => { byId[f.id] = f; });
  const list = [{kind:'open', act:'now', title:script.title, line:''}], H2 = window.Score ? Score.HALF * 1000 : 1300;
  script.scenes.forEach(s => {
    if (s.kind === 'frame'){
      const f = byId[s.frameId]; if (!f || !usable(f)) return;
      list.push(Object.assign({}, s, {f, imgs:(f.imgs||[]).filter(n => urls[n]).map(n => urls[n])}));
    } else list.push(Object.assign({}, s));
  });
  let kbi = Math.floor(Math.random() * KB.length);
  list.forEach((s, i) => {
    const txt = (s.title || '') + ' ' + (s.line || '');
    const nw = txt.split(/\s+/).filter(Boolean).length;
    if (s.kind === 'open') s.dur = 3400;
    else if (s.kind === 'today') s.dur = 11000;
    else if (s.kind === 'title') {
      s.dur = clamp(2400 + nw*(script.story ? 150 : 260), 3000, script.story ? 4000 : 5200);
      const nx = list.slice(i+1).find(x => x.kind === 'frame');
      if (nx && nx.act === s.act && nx.imgs.length) s.bgImg = nx.imgs[0];   // титр поверх приглушённого следующего кадра
    } else {
      const text = String(s.f.text||'').trim() || s.line || '';
      s.text = text;
      /* длинная фраза идёт короткими титрами, каждый держится столько, сколько читается, и меняется в такт */
      const bt = window.Director ? Director.beatsOf(s.f.text ? s.f : {text}) : [text];
      if (bt.length > 1 || s.f.story && s.f.text){
        const vd = s.f.voice ? Math.max(1.5, +s.f.dur || 4) * 1000 : 0, w = bt.map(b => b.length + 5), W = w.reduce((a, x) => a + x, 0);
        s.beats = bt.map((b, k) => ({text:b, d:vd ? vd * w[k] / W : Math.max(b.length > 13 ? 2 : 1, Math.round((650 + b.length * 46) / H2) + (bt.length === 1 ? 1 : 0)) * H2}));
        s.voice = s.f.voice || ''; s.vdur = vd; s.dur = s.beats.reduce((a, b) => a + b.d, 0) + (vd ? 900 : 0);
        s.kb = Array.from({length:Math.max(1, s.imgs.length)}, () => KB[(kbi++) % KB.length]); return;
      }
      const read = 2000 + text.length * 50;
      const shots = s.imgs.length > 1 ? s.imgs.length * 2600 : 0;
      s.voice = s.f.voice || '';
      s.vdur = s.voice ? Math.max(1.5, +s.f.dur || 4) * 1000 : 0;
      s.dur = clamp(Math.max(5000, read, shots, s.vdur ? s.vdur + 900 : 0), 5000, s.voice ? 30000 : 13000);
      s.kb = []; for (let k = 0; k < Math.max(1, s.imgs.length); k++) s.kb.push(KB[(kbi++) % KB.length]);
    }
  });
  if (script.story) moods(list, (s, i) => s.kind === 'frame' && (s.f.story || s.f.act === 'future'), list.map(s => s.dur));
  addFinale(list, D, urls); addProof(list, D, urls);
  const pic = list.filter(s => s.kind === 'frame' && s.imgs.length); if (script.story && pic.length){ list[0].bgImg = pic[0].imgs[0]; list[list.length - 1].bgImg = pic[pic.length - 1].imgs[0]; }
  return list;
}
/* «это уже не мечта»: сдержанные обещания и фото из настоящих дней. С каждым днём сцена растёт */
function addProof(list, D, urls){
  const days = D.days || {}, ks = Object.keys(days).filter(k => days[k] && days[k].kept === true).sort(), n = Math.max(+D.kept || 0, ks.length); if (n < 1) return;
  const ph = proofPics(D).filter(f => urls[f]).map(f => urls[f]), said = ks.map(k => String(days[k].promise || '').trim()).filter(t => t && t.length <= 60).slice(-4);
  const fi = list.findIndex(s => s.kind === 'finale'), at = fi > 0 ? fi : list.length - 1;
  list.splice(at, 0, {kind:'proof', act:'future', mood:'proof', title:'', line:'', n, said, pics:ph, dur:3600 + Math.max(said.length, 1) * 900});
}
const proofPics = D => { const days = D.days || {}; return Object.keys(days).sort().map(k => days[k] && days[k].proof).filter(p => p && p.type === 'photo' && p.file).map(p => p.file).slice(-5); };
/* финал без слов: все фото под музыку в полную силу, склейки всё чаще, последнее фото держится */
function addFinale(list, D, urls){
  /* фото из мрачной части в финал не берём */
  const all = [], no = []; list.forEach(s => s.dark && (s.imgs || []).forEach(u => no.push(u))); list.forEach(s => s.dark || (s.imgs || []).forEach(u => { if (!all.includes(u)) all.push(u); }));
  D.film.forEach(f => usable(f) && (f.imgs || []).forEach(n => { if (urls[n] && !all.includes(urls[n]) && !no.includes(urls[n])) all.push(urls[n]); }));
  const n = all.length; if (n < 2) return; const H2 = window.Score ? Score.HALF * 1000 : 1300;
  /* последним остаётся самое личное фото, иначе последнее из рассказа */
  const dear = list.filter(s => s.kind === 'frame' && s.f && s.f.tone === 'tender' && !s.dark && (s.imgs || []).length).pop(), end = dear ? dear.imgs[0] : all[n - 1], seq = all.filter(u => u !== end);
  const want = n < 4 ? n - 1 : clamp(n - 1, 7, 13), shots = []; for (let k = 0; k < want; k++) shots.push(seq[k % seq.length]);
  const len = k => { const q = k / Math.max(1, want - 1); return want < 4 ? 2 : q < .4 ? 1 : .5; };
  let ds = shots.map((u, k) => len(k)); const sum = ds.reduce((a, b) => a + b, 0), up = Math.ceil(sum * 2) / 2 - sum; ds[0] += up;
  shots.push(end); ds.push(3); const T = ds.reduce((a, b) => a + b, 0);
  list.splice(list.length - 1, 0, {kind:'finale', units:ds, act:'future', mood:'finale', title:'', line:'', imgs:shots, cuts:ds.map(d => d / T), dur:T * H2, kb:KB.slice()});
}
/* музыка по ходу рассказа: тихо, пульс, в полную силу; на самой личной сцене стихает и возвращается */
function moods(list, isTale, len){
  const T = list.reduce((a, s, i) => a + (isTale(s, i) ? len[i] : 0), 0) || 1; let t = 0, soft = 0;
  /* мрачное начало: до перелома тихо и без цвета, на переломе пульс, дальше в полную силу */
  const tale = list.map((s, i) => i).filter(i => isTale(list[i], i)), vt = list.turn, tn = vt ? 0 : window.Score && Score.turnAt ? Score.turnAt(tale.map(i => list[i].f.text)) : -1, cut = tn > 0 ? tale[tn] : -1, bad = i => vt ? list[i].vt < vt - .3 : cut > 0 && i < cut;
  const arc = vt || cut > 0; let since = 0;
  const last = list.reduce((a, s, i) => isTale(s, i) ? i : a, -1);
  list.forEach((s, i) => {
    if (s.kind === 'today' || s.kind === 'finale' || s.kind === 'proof'){ s.mood = s.kind; return; }
    if (!isTale(s, i)){ s.mood = 'now'; if (arc && cut > 0 && i < cut) s.dark = 1; return; }
    const k = t / T; t += len[i]; s.mood = i === last && T > 12000 ? 'future' : k < .2 ? 'now' : k < .42 ? 'turn' : 'future';
    if (arc){ if (bad(i)){ s.mood = 'now'; s.dark = 1; return; } since += len[i]; s.mood = since - len[i] < T * .16 && i !== last ? 'turn' : 'future'; if (s.mood === 'turn') return; }
    if (s.f.tone === 'tender' && k > .25 && i !== last && (soft < 2 || list[i-1].mood === 'soft')){ s.mood = 'soft'; soft++; }
  });
}
const length = D => { migrate(D); if (!D.film.some(usable)) return 0; const u = {}; D.film.forEach(f => f.imgs.forEach(n => u[n] = n)); return buildScenes(isStory(D) ? storyScript(D) : D.filmScript && normalize(D.filmScript, D, D.filmScript.src) || offlineScript(D, {}), D, {}, u).reduce((a, s) => a + s.dur, 0); };
/* план смены фото внутри кадра: что показываем и какую долю времени */
function shotPlan(imgs, dims){
  const n = imgs.length;
  /* две фотографии на экране сразу только когда обе лежачие, иначе от них остались бы полоски */
  const wide = u => { const d = dims && dims[u]; return !!d && d.w / d.h > .95; };
  if (n > 2 && !(wide(imgs[1]) && wide(imgs[2]))) return imgs.map((u, k) => ({type:'full', imgs:[u], share:1 / n, enter:k % 2 ? 'push' : 'dissolve'}));
  if (n <= 1) return [{type:'full', imgs:imgs.slice(0,1), share:1}];
  if (n === 2) return [{type:'full', imgs:[imgs[0]], share:.52}, {type:'full', imgs:[imgs[1]], share:.48, enter:'push'}];
  if (n === 3) return [{type:'full', imgs:[imgs[0]], share:.38}, {type:'split', imgs:[imgs[1], imgs[2]], share:.62, enter:'wipe'}];
  return [{type:'full', imgs:[imgs[0]], share:.3}, {type:'split', imgs:[imgs[1], imgs[2]], share:.36, enter:'wipe'}, {type:'full', imgs:[imgs[3]], share:.34, enter:'dissolve'}];
}

/* голос на весь фильм: кадры встают на те слова, про которые они, остальные заполняют промежутки */
const stems = t => Array.from(new Set((String(t || '').toLowerCase().replace(/ё/g, 'е').match(/[a-zа-я0-9]+/g) || []).filter(w => w.length > 3).map(w => w.slice(0, 5))));
function buildVoiced(title, script, D, urls, v){
  const all = (script ? script.scenes.filter(s => s.kind === 'frame').map(s => D.film.find(f => f.id === s.frameId)) : D.film).filter(f => f && usable(f));
  const withPh = all.filter(f => (f.imgs || []).some(n => urls[n])), fr = withPh.length ? withPh : all;
  const LEN = v.end + 1.1, pics = f => (f.imgs || []).filter(n => urls[n]).map(n => urls[n]);
  const subs = v.subs, ph = subs.map(s => stems(s.text)), taken = {};
  let segs = [], rest = [];
  fr.forEach(f => {
    const st = stems(f.text); let best = -1, bs = 0;
    if (st.length) ph.forEach((p, i) => { const c = st.filter(w => p.includes(w)).length, k = c / Math.min(st.length, Math.max(2, p.length)); if ((c >= 2 || c === st.length) && k >= .5 && k > bs && !taken[i]){ bs = k; best = i; } });
    if (best >= 0){ taken[best] = 1; segs.push({t:best ? subs[best].t : 0, f}); } else rest.push(f);
  });
  segs.sort((a, b) => a.t - b.t);
  if (!segs.length){ segs = rest.map((f, i) => ({t:LEN * i / rest.length, f})); rest = []; }
  if (segs[0].t > 0){ if (segs[0].t > 2.5 && rest.length) segs.unshift({t:0, f:rest.shift()}); else segs[0].t = 0; }
  const span = i => (i + 1 < segs.length ? segs[i + 1].t : LEN) - segs[i].t;
  rest.forEach(f => { let b = 0; segs.forEach((s, i) => { if (span(i) > span(b)) b = i; }); if (span(b) >= 5) segs.splice(b + 1, 0, {t:segs[b].t + span(b) / 2, f}); });
  /* на переломе кадр меняется обязательно */
  if (v.turn){ const i = segs.reduce((a, s, k) => s.t <= v.turn ? k : a, 0), a = v.turn - segs[i].t, b = segs[i].t + span(i) - v.turn; if (a > .3){ if (i + 1 < segs.length && b < 1.8) segs[i + 1].t = v.turn; else if (a < 1.8 && i) segs[i].t = v.turn; else { const f = fr[(fr.indexOf(segs[i].f) + 1) % fr.length]; segs.splice(i + 1, 0, {t:v.turn, f}); } } }
  segs = segs.filter((s, i) => { if (i + 1 < segs.length && span(i) < 1.8){ segs[i + 1].t = s.t; return false; } return true; });
  // слишком долгий план разбавляем другими фото
  const pool = []; fr.forEach(f => pics(f).forEach(u => pool.push({f, u}))); let pi = 0; const out = [];
  segs.forEach((s, i) => {
    const L = span(i), own = pics(s.f), hold = Math.max(1, own.length) * 8, parts = L > hold * 1.5 && pool.length > own.length ? Math.ceil((L - hold) / 7) : 0, first = parts ? L * hold / (hold + parts * 7) : L;
    out.push({t:s.t, f:s.f, imgs:own.slice(0, Math.max(1, Math.floor(first / 2.2)))});
    for (let k = 0; k < parts; k++){ let q, n = 0; do q = pool[pi++ % pool.length]; while (own.includes(q.u) && ++n <= pool.length); out.push({t:s.t + first + k * (L - first) / parts, f:q.f, imgs:[q.u]}); }
  });
  let kbi = Math.floor(Math.random() * KB.length);
  const list = [{kind:'open', act:'now', mood:'now', title, line:'', dur:3400}];
  out.forEach((s, i) => { const d = (i + 1 < out.length ? out[i + 1].t : LEN) - s.t; list.push({kind:'frame', voiced:1, act:s.f.act, f:s.f, imgs:s.imgs, title:'', line:'', text:'', vt:s.t, dur:d * 1000, kb:Array.from({length:Math.max(1, s.imgs.length)}, () => KB[(kbi++) % KB.length])}); });
  const td = script && script.scenes.find(s => s.kind === 'today') || {}, d = defaultToday();
  list.push({kind:'today', act:'future', mood:'today', title:td.title || d.t, line:td.line || d.l, dur:11000});
  if (v.turn) list.turn = v.turn;
  moods(list, s => s.kind === 'frame', list.map(s => s.dur));
  addFinale(list, D, urls); addProof(list, D, urls);
  return list;
}

let P = null;   // текущий показ

function stop(){
  if (!P) return;
  const p = P; P = null;
  p.kill();
  p.resolve('stopped');
}

function play(container, D, opts){
  stop();
  const o = Object.assign({}, H, opts || {});
  migrate(D);
  if (!D.film.some(usable)) { o.onEnd && o.onEnd(); return Promise.resolve('empty'); }
  let script = null;
  if (isStory(D)) script = storyScript(D);
  else if (D.filmScript && D.filmScript.scenes) script = normalize(D.filmScript, D, D.filmScript.src);
  if (!script) script = offlineScript(D, o);
  if (o.ask && (!o.hasAI || o.hasAI()) && needsScript(D)) refreshScript(D, {ask:o.ask}).catch(() => {});   // к следующему показу
  return new Promise(resolve => { P = new Player(container, D, script, o, resolve); });
}

function Player(container, D, script, o, resolve){
  const me = this;
  this.resolve = resolve;
  const RM = reduced();
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const anims = [];
  const ani = (el, kf, op) => { if (!el || !el.animate) return null; const a = el.animate(kf, op); anims.push(a); if (anims.length > 60) anims.splice(0, 20); return a; };
  const audio = o.audio || {setMusic(){}, setMood(){}, duck(){}, sfx(){}};
  const prevAudio = audio.state ? audio.state() : null;
  const haptic = s => { try { o.haptic && o.haptic(s); } catch(e){} };
  let dead = false, idx = -1, idx0 = -1, curEl = null, sceneTok = 0, curAct = '', scenes = [], vo = null, subTok = 0;
  let mix = null; try { mix = window.Score && o.audioFile ? Score.Mix(D, o) : null; } catch(e){}
  const dims = {}, quietVoice = () => { subTok++; root.classList.remove('fm-key'); if (mix) mix.hushVoice(); try { o.stopVoice && o.stopVoice(); } catch(e){} };

  const root = document.createElement('div');
  root.className = 'fm' + (RM ? ' fm-rm' : '');
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Фильм мечты');
  root.innerHTML =
    '<div class="fm-stage"></div><div class="fm-grain"></div>' +
    '<div class="fm-lb fm-lb-t"></div><div class="fm-lb fm-lb-b"></div>' +
    '<div class="fm-top"><div class="fm-prog"></div><div class="fm-row"><div class="fm-act"></div><button class="fm-x" type="button" aria-label="Пропустить фильм">' +
      '<svg viewBox="0 0 20 20" width="18" height="18"><path d="M5 5l10 10M15 5L5 15"/></svg></button></div></div>' +
    '<div class="fm-sub" aria-live="off"></div><div class="fm-hint">Справа дальше, слева назад</div><div class="fm-flash"></div>';
  if (container){ container.innerHTML = ''; container.appendChild(root); } else document.body.appendChild(root);
  const stage = root.querySelector('.fm-stage'), prog = root.querySelector('.fm-prog'), actEl = root.querySelector('.fm-act');
  requestAnimationFrame(() => root.classList.add('fm-on'));

  const onTap = e => {
    if (dead || ended) return;
    if (e.target.closest('.fm-x')) { e.stopPropagation(); finish(); return; }
    const w = root.clientWidth || innerWidth, x = e.clientX - root.getBoundingClientRect().left; if (e.detail && x < w * .33) back1(); else next(true);
  };
  root.addEventListener('click', onTap);
  const onKey = e => { if (dead) return; if (e.key === 'Escape') finish(); else if (e.key === 'ArrowLeft') back1(); else if (e.key === 'ArrowRight' || e.key === ' ') next(true); };
  document.addEventListener('keydown', onKey);

  this.kill = () => {
    if (dead) return; dead = true;
    timers.forEach(clearTimeout); timers.clear();
    anims.forEach(a => { try { a.cancel(); } catch(e){} });
    try { o.stopVoice && o.stopVoice(); } catch(e){}
    if (mix) mix.kill(ended);
    document.removeEventListener('keydown', onKey);
    root.remove();
    try {
      if (prevAudio && prevAudio.mood && audio.setMood) audio.setMood(prevAudio.mood);
      if (prevAudio && !prevAudio.music) audio.setMusic(false);
    } catch(e){}
  };
  let ended = false;
  function finish(){
    if (dead || ended) return;
    sceneTok++; ended = true; quietVoice();
    root.classList.add('fm-out');
    later(() => { if (P === me) P = null; me.kill(); o.onEnd && o.onEnd(); resolve('ended'); }, RM ? 200 : 650);
  }

  /* фото: грузим заранее, чтобы не мигало */
  const names = []; D.film.forEach(f => (f.imgs||[]).forEach(n => { if (n && names.indexOf(n) < 0) names.push(n); })); proofPics(D).forEach(n => { if (names.indexOf(n) < 0) names.push(n); });
  const urls = {};
  const load = Promise.all(names.map(n => Promise.resolve(o.fileUrl ? o.fileUrl(n) : '').then(u => {
    if (!u) return;
    urls[n] = u;
    return new Promise(r => { const im = new Image(); im.onload = () => { dims[u] = {w:im.naturalWidth, h:im.naturalHeight}; r(); }; im.onerror = r; im.src = u; if (im.decode) im.decode().then(r, r); });
  }).catch(() => {})));
  const clips = D.film.map(f => f.voice).filter(Boolean), sound = mix ? mix.ready(clips).catch(() => {}) : null;
  Promise.all([Promise.race([load, new Promise(r => later(r, 2500))]), sound && Promise.race([sound, new Promise(r => later(r, 20000))])]).then(() => {
    if (dead) return;
    vo = mix && mix.voice();
    scenes = vo ? buildVoiced(script.title, script, D, urls, vo) : buildScenes(script, D, o, urls);
    root.classList.toggle('fm-voiced', !!vo);
    const total = scenes.reduce((a, s) => a + s.dur, 0);
    prog.innerHTML = scenes.map(s => '<i style="flex:' + (s.dur / total).toFixed(4) + '"><b></b></i>').join('');
    const fi = scenes.findIndex(s => s.kind === 'finale'); if (vo) vo.fin = fi > 0;
    if (mix) mix.start(fi > 0 ? (RM ? .1 : .7) + scenes.slice(0, fi).reduce((a, s) => a + s.dur, 0) / 1000 : 0); else try { audio.setMusic && audio.setMusic(true); audio.setMood && audio.setMood('night'); } catch(e){}
    later(() => root.querySelector('.fm-hint') && root.querySelector('.fm-hint').classList.add('fm-gone'), 3200);
    later(() => show(0), RM ? 100 : 700);
  });

  function next(manual){
    if (dead || ended || !scenes.length) return;
    if (manual){ quietVoice(); haptic('light'); }
    if (idx + 1 >= scenes.length) return finish();
    show(idx + 1, manual);
  }

  /* как в сторис: слева назад. Голос продолжается с начала той сцены */
  function back1(){ if (dead || ended || !scenes.length || idx < 0) return; quietVoice(); haptic('light'); show(Math.max(0, idx - 1), true); }

  function transition(prev, s, i){
    if (!prev) return 'first';
    if (i <= idx0) return 'cut';
    if (root.classList.contains('fm-key')) return 'fade';
    if (RM) return 'fade';
    if (s.kind === 'today') return prev.kind === 'finale' ? 'fade' : 'flash';
    if (s.kind === 'finale') return 'flash';
    if (s.kind === 'proof') return 'fade';
    if (s.mood) { if (prev.mood !== s.mood && s.mood === 'future') return 'flash'; if (s.mood === 'future' && s.kind === 'frame' && prev.kind === 'frame') return idx % 3 === 2 ? 'shift' : 'cut'; }
    else if (prev.act !== s.act && s.kind !== 'open') return s.act === 'future' ? 'flash' : 'fade';
    if (s.kind === 'frame' && prev.kind === 'frame') return idx % 2 ? 'shift' : 'fade';
    return 'fade';
  }

  /* подписи к голосу идут своим слоем, кадры меняются под ними */
  function narrate(from){
    const my = ++subTok, box = root.querySelector('.fm-sub'); mix.narrate(from);
    vo.subs.forEach((q, i) => {
      const nx = vo.subs[i + 1], end = nx ? nx.t : vo.end + .4; if (end <= from + .3) return;
      later(() => { if (my !== subTok || dead) return; box.innerHTML = '<p class="fm-txt fm-sz-' + capSize(q.text) + '">' + sung(q.text, (q.e || end) - Math.max(q.t, from)) + '</p>'; fit(box); }, Math.max(0, q.t - from - .12) * 1000);
    });
    /* главный момент: картинка гаснет, остаются слова; потом свет и музыка возвращаются разом */
    const K = vo.key, at = (t, fn) => { if (t > from) later(() => { if (my === subTok && !dead) fn(); }, (t - from) * 1000); };
    if (vo.turn) at(vo.turn, () => { root.classList.remove('fm-dark'); haptic('light'); });
    root.classList.toggle('fm-key', !!K && from >= K.a && from < K.h);
    if (K){ at(K.a, () => root.classList.add('fm-key')); at(K.h, () => { root.classList.remove('fm-key'); box.innerHTML = ''; if (!RM) ani(root.querySelector('.fm-flash'), [{opacity:.7}, {opacity:0}], {duration:900, easing:'ease-out'}); haptic('medium'); }); }
    later(() => { if (my === subTok) box.innerHTML = ''; }, Math.max(0, vo.end - from + .7) * 1000);
  }
  const moodOf = s => s.mood || (s.kind === 'today' ? 'today' : s.act);

  function show(i, manual){
    const prevS = scenes[idx], s = scenes[i];
    if (s.voiced){ if (manual || !prevS || !prevS.voiced) narrate(s.vt); s.dur = Math.max(600, ((scenes[i+1].vt || vo.end + (vo.fin ? .9 : 1.1)) - Math.max(s.vt, mix.pos())) * 1000); }
    else if (vo){ subTok++; root.querySelector('.fm-sub').innerHTML = ''; }
    if (mix){ const plan = s.dur; mix.act(moodOf(s)); if (!s.voiced && !s.voice && s.kind !== 'today' && s.kind !== 'open' && s.kind !== 'finale' && s.kind !== 'proof'){ s.dur = Math.max(900, mix.left(plan / 1000) * 1000); if (s.beats) s.stretch = s.dur / plan; } const nx = scenes[i+1]; if (nx && moodOf(nx) !== moodOf(s) && moodOf(nx) !== 'today' && !s.voice && s.kind !== 'finale') mix.rise(s.dur / 1000);
      if (s.kind === 'finale' && s.units){ const g = mix.grid(); if (g){ const c = s.units.map((u, k) => u * g.unit + (k ? 0 : g.off)), T = c.reduce((a, x) => a + x, 0); s.cuts = c.map(x => x / T); s.dur = T * 1000; } } }
    const was = idx; idx = i; idx0 = was;
    root.classList.toggle('fm-dark', !!s.dark);
    const tok = ++sceneTok;
    const el = render(s);
    const tr = transition(prevS, s, i);
    const old = curEl; curEl = el;
    stage.appendChild(el);
    fit(el);
    enter(el, old, tr);
    // прогресс
    prog.querySelectorAll('i').forEach((b, j) => { b.classList.toggle('fm-done', j < i); const bb = b.firstChild; if (j !== i && bb.getAnimations) bb.getAnimations().forEach(a => a.cancel()); });
    const bar = prog.children[i] && prog.children[i].firstChild;
    ani(bar, [{transform:'scaleX(0)'}, {transform:'scaleX(1)'}], {duration:s.dur, easing:'linear', fill:'forwards'});
    // акт и музыка
    const act = s.kind === 'today' ? 'today' : s.kind === 'open' || s.voiced || script.story ? '' : s.act;
    if (act !== curAct){
      curAct = act;
      actEl.classList.remove('fm-show');
      later(() => {
        if (tok !== sceneTok) return;
        actEl.innerHTML = act && act !== 'today' ? '<b>0' + (rankOf(act)+1) + '</b>' + esc(ACT_NAME[act]) : '';
        if (act && act !== 'today') actEl.classList.add('fm-show');
      }, 260);
      if (!mix) try { audio.setMood && audio.setMood(act === 'future' || act === 'today' ? 'day' : 'night'); } catch(e){}
      if (i > 1) haptic(tr === 'flash' ? 'medium' : 'light');
    }
    root.classList.toggle('fm-open', s.kind === 'today');
    // время сцены: не меньше расчётного и не раньше, чем договорит голос
    let minDone = false, voiceDone = !s.voice;
    const go = () => { if (tok === sceneTok && minDone && voiceDone) next(false); };
    const over1 = () => { if (tok === sceneTok && el.querySelector('.fm-hold.on')) return later(over1, 300); minDone = true; go(); }; later(over1, s.dur);
    if (s.voice && o.playVoice){
      later(() => {
        if (tok !== sceneTok) return;
        const own = mix && mix.has(s.voice); if (!own) try { audio.duck && audio.duck(s.vdur / 1000 + 0.6); } catch(e){}
        Promise.resolve(own ? mix.say(s.voice) : o.playVoice(s.voice)).then(() => { if (tok !== sceneTok) return; later(() => { voiceDone = true; go(); }, 450); });
      }, 420);
      later(() => { voiceDone = true; go(); }, s.dur + 15000);   // страховка, если звук не ответил
    } else voiceDone = true;
    if (s.kind === 'frame' || s.kind === 'finale') runShots(el, s, tok);
    if (s.beats) runBeats(el, s, tok);
    if (s.kind === 'today'){ countUp(el, s); holdable(el, tok); }
    if (s.kind === 'proof') runProof(el, s, tok);
  }

  function enter(el, old, tr){
    const ease = 'cubic-bezier(.65,0,.25,1)';
    const drop = (ms) => { if (old) later(() => old.remove(), ms); };
    if (tr === 'first'){ ani(el, [{opacity:0}, {opacity:1}], {duration:RM ? 300 : 1100, easing:'ease-out', fill:'backwards'}); return; }
    if (tr === 'shift'){
      ani(el, [{transform:'translateX(100%)'}, {transform:'translateX(0)'}], {duration:820, easing:ease});
      if (old) ani(old, [{transform:'translateX(0)', opacity:1}, {transform:'translateX(-32%)', opacity:.25}], {duration:820, easing:ease, fill:'forwards'});
      drop(840); return;
    }
    if (tr === 'cut'){ ani(el, [{opacity:0, transform:'scale(1.045)'}, {opacity:1, transform:'scale(1.02)', offset:.3}, {opacity:1, transform:'scale(1)'}], {duration:460, easing:'ease-out'}); drop(300); return; }
    if (tr === 'flash'){
      const fl = root.querySelector('.fm-flash');
      ani(fl, [{opacity:0}, {opacity:.94, offset:.32}, {opacity:.94, offset:.42}, {opacity:0}], {duration:1100, easing:'ease-out'});
      ani(el, [{opacity:0}, {opacity:0, offset:.99}, {opacity:1}], {duration:400, fill:'backwards'});
      try { audio.sfx && audio.sfx('whoosh'); } catch(e){}
      drop(420); return;
    }
    // fade: короткое затемнение и проявка
    if (old) ani(old, [{opacity:1}, {opacity:0}], {duration:RM ? 300 : 520, easing:'ease-in', fill:'forwards'});
    ani(el, [{opacity:0}, {opacity:1}], {duration:RM ? 400 : 900, delay:RM ? 0 : 360, easing:'ease-out', fill:'backwards'});
    drop(RM ? 320 : 560);
  }

  /* крупный текст не должен вылезать за край: уменьшаем, пока не влезет самое длинное слово */
  function fit(el){
    el.querySelectorAll('.fm-tt, .fm-txt, .fm-num').forEach(t => {
      let fs = parseFloat(getComputedStyle(t).fontSize) || 40, n = 0;
      while (t.scrollWidth > t.clientWidth + 1 && fs > 20 && n++ < 30){ fs -= 2; t.style.fontSize = fs + 'px'; }
    });
  }

  function sky(kind){ return '<div class="fm-sky fm-sky-' + kind + '"></div><div class="fm-leak fm-leak-' + kind + '"></div>'; }

  const back = s => s.bgImg ? '<div class="fm-bgph"><div class="fm-ph" style="background-image:url(&quot;' + esc(s.bgImg) + '&quot;)"></div></div>' : '';
  function render(s){
    const el = document.createElement('div');
    el.className = 'fm-sc fm-k-' + s.kind;
    let h = '';
    if (s.kind === 'open'){
      const dn = dayNumber(D, o);
      h = sky('now') + back(s) + '<div class="fm-open-box"><div class="fm-over">' + (script.story && dn <= 365 ? 'День ' + dn + ' из 365' : 'Фильм мечты') + '</div><div class="fm-rule"></div>' +
        '<h1 class="fm-tt">' + words(s.title, 500, 140, true, false) + '</h1></div>';
    } else if (s.kind === 'title'){
      const nw = String(s.title).split(/\s+/).length;
      h = sky(SKY[s.act] || 'now') + back(s) +
        '<div class="fm-title-box"><h1 class="fm-tt' + (nw > 3 ? ' fm-tt-s' : '') + '">' + words(s.title, 200, 150, true, true) + '</h1>' +
        (s.line ? '<p class="fm-tl">' + words(s.line, 300 + nw*150 + 250, 55, false, false) + '</p>' : '') + '</div>';
    } else if (s.kind === 'today'){
      const n = dayNumber(D, o);
      h = sky('today') + back(s) + '<div class="fm-today"><div class="fm-day"><span>День</span><b class="fm-num">' + n + '</b></div>' +
        '<h1 class="fm-tt fm-tt-s">' + words(s.title, 900, 140, true, true) + '</h1>' +
        '<p class="fm-tl">' + words(s.line, 1500, 60, false, false) + '</p><button type="button" class="fm-hold"><i></i><span>Держи палец и начни день</span></button></div>';
    } else if (s.kind === 'proof'){
      h = sky('turn') + '<div class="fm-prph"></div><div class="fm-proof"><div class="fm-over">Это уже не мечта</div><b class="fm-num">0</b><p class="fm-prl">' + (s.n % 10 > 1 && s.n % 10 < 5 && !(s.n % 100 > 11 && s.n % 100 < 15) ? 'раза ' : 'раз ') + G(D, 'ты сдержал слово', 'ты сдержала слово', 'слово сдержано') + '</p><p class="fm-prs"></p></div>';
    } else if (s.kind === 'finale') h = '<div class="fm-shots"></div>';
    else {
      const has = s.imgs.length > 0;
      const step = s.vdur ? clamp(s.vdur * 0.7 / Math.max(1, s.text.split(/\s+/).length), 70, 340) : 90;
      const said = s.text || (s.voiced ? s.f.text : '');
      const art = !has && !s.f.story && window.Live && said ? Live.svg(Live.offline({promise:said}, 'x-0-' + (s.f.id || '')), {key:s.f.id}) : '';
      h = (has ? '' : art ? '<div class="fm-art">' + art + '</div>' : sky(s.mood ? {soft:'turn', now:'now', turn:'turn'}[s.mood] || 'future' : SKY[s.act] || 'future')) + '<div class="fm-shots"></div><div class="fm-shade' + (has || art ? '' : ' fm-shade-soft') + '"></div>' +
        '<div class="fm-cap' + (has || art ? '' : ' fm-cap-mid') + '">' + (s.title ? '<div class="fm-over">' + esc(s.title) + '</div>' : '') +
        '<p class="fm-txt fm-sz-' + capSize(s.beats ? s.beats[0].text : s.text) + '">' + words(s.beats ? s.beats[0].text : s.text, s.mood === 'future' ? 80 : 450, s.beats ? Math.min(step, 100) : step, false, false) + '</p></div>';
    }
    el.innerHTML = h;
    // медленная камера по фону титров и неба
    const bg = el.querySelector('.fm-bgph .fm-ph');
    if (bg && !RM) ani(bg, [{transform:'scale(1.12)'}, {transform:'scale(1.02)'}], {duration:s.dur + 1500, easing:'linear', fill:'forwards'});
    const sk = el.querySelector('.fm-sky');
    if (sk && !RM) ani(sk, [{backgroundPosition:'50% 0%'}, {backgroundPosition:'50% 100%'}], {duration:s.dur + 1500, easing:'ease-in-out', fill:'forwards'});
    const lk = el.querySelector('.fm-leak');
    if (lk && !RM){ const dir = Math.random() < .5 ? 1 : -1; ani(lk, [{transform:'translate(' + (-30*dir) + '%,6%) rotate(-12deg)'}, {transform:'translate(' + (30*dir) + '%,-4%) rotate(-12deg)'}], {duration:s.dur + 1500, easing:'ease-in-out', fill:'forwards'}); }
    const tb = el.querySelector('.fm-title-box,.fm-open-box');
    if (tb && !RM) ani(tb, [{transform:'scale(1)'}, {transform:'scale(1.035)'}], {duration:s.dur + 900, easing:'linear', fill:'forwards'});
    return el;
  }

  function photo(url, kb, dur, ox, half){
    const w = root.clientWidth || innerWidth, h = root.clientHeight || innerHeight;
    if (!ox && seen(dims[url], w, half ? h * .4 : h) < FIT){
      const box = document.createElement('div'), bg = document.createElement('div'), im = document.createElement('div'), u = 'url("' + String(url).replace(/"/g, '%22') + '")';
      box.className = 'fm-fit' + (half ? ' fm-fit-half' : ''); bg.className = 'fm-fit-bg'; im.className = 'fm-fit-im'; bg.style.backgroundImage = im.style.backgroundImage = u; box.append(bg, im);
      if (!RM) ani(bg, [{transform:'scale(1.25)'}, {transform:'scale(1.4)'}], {duration:dur, easing:'linear', fill:'both'});
      if (!RM) ani(im, [{transform:'scale(.965)'}, {transform:'scale(1)'}], {duration:dur, easing:'cubic-bezier(.2,.5,.4,1)', fill:'both'});
      return box;
    }
    const d = document.createElement('div'); d.className = 'fm-ph';
    d.style.backgroundImage = 'url("' + String(url).replace(/"/g, '%22') + '")';
    if (!RM) ani(d, [{transform:kbT(kb.f)}, {transform:kbT(kb.t)}], {duration:dur, easing:'cubic-bezier(.3,.1,.4,1)', fill:'both'});
    else d.style.transform = 'scale(1.04)';
    if (ox) d.style.backgroundPosition = ox;
    return d;
  }

  /* титры сцены по очереди */
  function runBeats(el, s, tok){
    const p = el.querySelector('.fm-txt'); let t = 0;
    s.beats.forEach((b, k) => {
      const at = t; t += b.d * (s.stretch || 1); if (!k) return;
      later(() => {
        if (tok !== sceneTok || dead) return; p.className = 'fm-txt fm-sz-' + capSize(b.text); p.style.fontSize = '';
        p.innerHTML = words(b.text, 0, clamp(b.d * .4 / b.text.split(/\s+/).length, 30, 110), false, false); fit(el);
      }, at);
    });
  }

  function runShots(el, s, tok){
    const box = el.querySelector('.fm-shots');
    if (!s.imgs.length) return;
    let plan = shotPlan(s.imgs, dims);
    /* титров не меньше, чем фото: каждое фото приходит вместе со своим титром */
    if (s.beats && s.beats.length >= s.imgs.length && s.imgs.length > 1){
      const nb = s.beats.length, np = s.imgs.length, sum = s.beats.reduce((a, b) => a + b.d, 0);
      plan = s.imgs.map((u, k) => ({type:'full', imgs:[u], enter:'cut', share:s.beats.slice(Math.round(k * nb / np), Math.round((k + 1) * nb / np)).reduce((a, b) => a + b.d, 0) / sum}));
    }
    if (s.cuts) plan = s.imgs.map((u, k) => ({type:'full', imgs:[u], enter:k === s.imgs.length - 1 ? 'dissolve' : 'cut', share:s.cuts[k]}));
    let t = 0, kbi = 0, prevShot = null;
    plan.forEach((sh, k) => {
      const len = s.dur * sh.share;
      const start = t; t += len;
      later(() => {
        if (tok !== sceneTok || dead) return;
        const node = document.createElement('div');
        node.className = 'fm-shot fm-shot-' + sh.type;
        const life = len + 1600;
        if (sh.type === 'full') node.appendChild(photo(sh.imgs[0], s.kb[kbi++ % s.kb.length], life));
        else {
          // две половины, едут в разные стороны: параллакс
          sh.imgs.forEach((u, j) => {
            const half = document.createElement('div'); half.className = 'fm-half fm-half-' + j;
            const kb = j ? {f:[1.05, 1.5, 0], t:[1.05, -1.5, 0]} : {f:[1.05, -1.5, 0], t:[1.05, 1.5, 0]};
            half.appendChild(photo(u, kb, life, '', true));
            node.appendChild(half);
            if (!RM) ani(half, [{clipPath:j ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)'}, {clipPath:'inset(0 0 0 0)'}],
              {duration:760, delay:j * 170, easing:'cubic-bezier(.7,0,.2,1)', fill:'backwards'});
          });
        }
        box.appendChild(node);
        const old = prevShot; prevShot = node;
        if (k === 0) return;
        if (!RM && sh.enter === 'cut') ani(node, [{opacity:0}, {opacity:1}], {duration:160, easing:'ease-out', fill:'backwards'});
        else if (RM || sh.enter === 'dissolve'){
          ani(node, [{opacity:0}, {opacity:1}], {duration:RM ? 400 : 900, easing:'ease-in-out', fill:'backwards'});
        } else if (sh.enter === 'push'){
          ani(node, [{transform:'translateX(100%)'}, {transform:'translateX(0)'}], {duration:760, easing:'cubic-bezier(.65,0,.25,1)'});
          if (old) ani(old, [{transform:'translateX(0)'}, {transform:'translateX(-30%)', opacity:.3}], {duration:760, easing:'cubic-bezier(.65,0,.25,1)', fill:'forwards'});
        }
        if (old) later(() => old.remove(), 1000);
      }, start === 0 ? 0 : start);
    });
  }

  /* счётчик, под ним сами обещания, на фоне фото из тех дней */
  function runProof(el, s, tok){
    const num = el.querySelector('.fm-num'), said = el.querySelector('.fm-prs'), box = el.querySelector('.fm-prph'), T = 1300, t0 = performance.now(), ok = () => tok === sceneTok && !dead;
    const tick = now => { if (!ok()) return; const k = RM ? 1 : clamp((now - t0 - 500) / T, 0, 1); num.textContent = Math.round(s.n * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(tick); else haptic('medium'); }; requestAnimationFrame(tick);
    s.said.forEach((t, i) => later(() => { if (!ok()) return; said.textContent = t; ani(said, [{opacity:0, transform:'translateY(10px)'}, {opacity:1, transform:'none'}], {duration:260, easing:'ease-out'}); }, 1900 + i * 900));
    s.pics.forEach((u, i) => later(() => { if (!ok()) return; const p = document.createElement('div'); p.className = 'fm-ph'; p.style.backgroundImage = 'url("' + String(u).replace(/"/g, '%22') + '")'; box.append(p); ani(p, [{opacity:0, transform:'scale(1.12)'}, {opacity:1, transform:'scale(1.04)'}], {duration:700, easing:'ease-out', fill:'forwards'}); }, i * (s.dur - 600) / s.pics.length));
  }

  /* последний кадр: держишь палец, музыка растёт, и день начат. Не хочешь держать, фильм закончится сам */
  function holdable(el, tok){
    const b = el.querySelector('.fm-hold'); if (!b) return; const bar = b.querySelector('i'), HOLD = 1500; let a = null, tm = 0, done = false;
    const up = () => { if (!a || done) return; clearTimeout(tm); timers.delete(tm); const w = getComputedStyle(bar).transform; a.cancel(); a = null; bar.style.transform = ''; ani(bar, [{transform:w}, {transform:'scaleX(0)'}], {duration:260, easing:'ease-out'}); b.classList.remove('on'); if (mix) mix.swell(false); };
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); if (done || a || dead || tok !== sceneTok) return; try { b.setPointerCapture(e.pointerId); } catch(x){}
      b.classList.add('on'); haptic('light'); if (mix) mix.swell(true); a = bar.animate([{transform:'scaleX(0)'}, {transform:'scaleX(1)'}], {duration:HOLD, easing:'linear', fill:'forwards'}); anims.push(a);
      tm = later(() => { if (dead || tok !== sceneTok) return; done = true; sceneTok++; b.classList.add('ok'); b.querySelector('span').textContent = 'День начат'; haptic('medium'); if (!RM) ani(root.querySelector('.fm-flash'), [{opacity:.8}, {opacity:0}], {duration:1100, easing:'ease-out'}); later(finish, 1300); }, HOLD);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => b.addEventListener(n, up)); b.addEventListener('contextmenu', e => e.preventDefault());
    b.addEventListener('click', e => e.stopPropagation());
  }

  function countUp(el, s){
    const b = el.querySelector('.fm-num'); if (!b) return;
    const n = dayNumber(D, o);
    if (RM || n < 2) return;
    const from = Math.max(1, n - 9), t0 = performance.now(), T = 900;
    b.textContent = from;
    const tick = now => {
      if (dead || !b.isConnected) return;
      const k = Math.min(1, (now - t0 - 350) / T);
      if (k >= 0) b.textContent = Math.round(from + (n - from) * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  this._debug = {goto: i => { if (scenes[i]) { quietVoice(); show(i, true); } }, mix: () => mix, voice: () => vo, scenes: () => scenes, index: () => idx};
}

/* ---------- редактор ---------- */
function frameHTML(f, i, list){
  const sameAct = list.filter(x => x.act === f.act);
  const pos = sameAct.indexOf(f);
  const imgs = f.imgs || [];
  let ph = imgs.map((n, j) => '<button type="button" class="fme-th" data-img="' + esc(n) + '" data-a="fmView" data-n="' + esc(n) + '" aria-label="Открыть фото ' + (j + 1) + '"></button>').join('');
  if (imgs.length < MAX_IMGS) ph += '<button type="button" class="fme-th fme-add-ph" data-a="fmImg" data-i="' + i + '" aria-label="Добавить фото">' +
    '<svg viewBox="0 0 20 20" width="18" height="18"><path d="M10 4v12M4 10h12"/></svg>' + (imgs.length ? '' : '<span>Фото</span>') + '</button>';
  return '<div class="fme-fr" data-id="' + esc(f.id) + '">' +
    '<div class="fme-ph">' + ph + '</div>' +
    '<button type="button" class="fme-txt' + (f.text ? '' : ' fme-empty') + '" data-a="fmText" data-i="' + i + '">' + esc(f.text || 'Нажми, чтобы написать фразу') + '</button>' +
    '<div class="fme-seg" role="group" aria-label="Акт">' + ACTS.map(a => '<button type="button" class="' + (f.act === a ? 'on' : '') + '" data-a="fmAct" data-i="' + i + '" data-v="' + a + '">' + ACT_NAME[a] + '</button>').join('') + '</div>' +
    '<div class="fme-ctl">' +
      (f.voice ? '<button type="button" class="fme-on" data-a="play" data-f="' + esc(f.voice) + '">Слушать</button><button type="button" data-a="fmVoice" data-i="' + i + '">Перезаписать</button>'
               : '<button type="button" data-a="fmVoice" data-i="' + i + '">Записать голос</button>') +
      '<span class="fme-sp"></span>' +
      (pos > 0 ? '<button type="button" class="fme-ic" data-a="fmUp" data-i="' + i + '" aria-label="Выше"><svg viewBox="0 0 16 16" width="14" height="14"><path d="M8 13V3M3.5 7.5L8 3l4.5 4.5"/></svg></button>' : '') +
      (pos < sameAct.length - 1 ? '<button type="button" class="fme-ic" data-a="fmDown" data-i="' + i + '" aria-label="Ниже"><svg viewBox="0 0 16 16" width="14" height="14"><path d="M8 3v10M3.5 8.5L8 13l4.5-4.5"/></svg></button>' : '') +
      '<button type="button" class="fme-del" data-a="fmDel" data-i="' + i + '">Убрать</button>' +
    '</div></div>';
}
function editorHTML(D, opt){
  opt = opt || {};
  migrate(D);
  const list = D.film;
  let h = '<div class="fme">' + (!opt.compact && window.Director ? Director.head(D) : '');
  ACTS.forEach((a, k) => {
    const fr = list.filter(f => f.act === a);
    if (opt.compact && !fr.length && a !== 'future') return;
    h += '<section class="fme-act fme-act-' + a + '"><header><b>0' + (k+1) + '</b><div><h3>' + ACT_NAME[a] + '</h3><p>' + ACT_HINT[a] + '</p></div></header>';
    h += fr.map(f => frameHTML(f, list.indexOf(f), list)).join('');
    if (!fr.length) h += '<p class="fme-none">' + (a === 'future' ? 'Пока пусто. Добавь первый кадр: фото и фразу о жизни мечты.' : 'Можно оставить пустым, фильм сам подпишет этот акт.') + '</p>';
    if (list.length < 24) h += '<button type="button" class="fme-addfr" data-a="fmAdd" data-v="' + a + '"><svg viewBox="0 0 20 20" width="16" height="16"><path d="M10 4v12M4 10h12"/></svg>Кадр в «' + ACT_NAME[a] + '»</button>';
    h += '</section>';
  });
  if (!opt.compact){
    const s = D.filmScript, tale = isStory(D);
    const ai = s && s.src === 'ai' && !needsScript(D);
    h += soundHTML(D);
    if (!tale) h += '<div class="fme-script"><div><b>Сюжет</b><p>' + (ai ? 'Собран ИИ ' + humanDate(s.made) + '. Обновится сам через неделю или когда поменяешь кадры.'
      : 'Собирается из твоих кадров. ' + (canAI() ? 'С ИИ титры будут точнее про тебя.' : 'Подключи ИИ, и титры будут про тебя.')) + '</p></div>' +
      (canAI() ? '<button type="button" data-a="fmScript">' + (ai ? 'Пересобрать' : 'Собрать') + '</button>' : '') + '</div>';
    if (D.film.some(usable)) h += '<button type="button" class="btn fme-watch" data-a="fmWatch"><svg viewBox="0 0 16 16" width="14" height="14"><path d="M4 2.5v11l9-5.5z"/></svg>Смотреть фильм</button>';
  }
  return h + '</div>';
}
/* звук фильма: музыка и голос за кадром */
const mmss = s => { s = Math.max(0, Math.round(+s || 0)); return Math.floor(s / 60) + ':' + pad(s % 60); };
const TRACKS = [['rise', 'Мотивация'], ['calm', 'Спокойная'], ['own', 'Своя'], ['off', 'Без музыки']];
function soundHTML(D){
  if (!window.Score) return '';
  const m = Score.cfg(D), b = (a, t, x) => '<button type="button" data-a="' + a + '"' + (x || '') + '>' + t + '</button>';
  const about = {rise:'Начинается тихо и разгоняется к «Через год».', calm:'Негромкое пианино, без барабанов.', own:'Играет «' + esc(m.ownName || 'Моя музыка') + '».', off:'Только голос и тишина.'}[m.music];
  return '<div class="fme-snd"><b>Музыка</b><div class="fme-seg fme-seg2" role="group" aria-label="Музыка фильма">' + TRACKS.map(t => '<button type="button" class="' + (m.music === t[0] ? 'on' : '') + '" data-a="fmMusic" data-v="' + t[0] + '" aria-pressed="' + (m.music === t[0]) + '">' + t[1] + '</button>').join('') + '</div><p>' + about + '</p>' +
    '<div class="fme-ctl">' + (m.music === 'off' ? '' : b('fmHear', 'Послушать', ' class="fme-on" id="fmHear"')) + (m.music === 'own' ? b('fmOwn', 'Другой файл') : '') + '</div>' +
    (m.music === 'off' || m.music === 'calm' ? '' : '<label class="fme-vol"><span>Громкость музыки</span><input type="range" id="fmVol" min="0" max="100" step="1" value="' + m.vol + '" aria-label="Громкость музыки в фильме"></label>' + (m.voice ? '<div class="fme-ctl">' + b('fmHearVoice', 'Проверить с моим голосом', ' id="fmHearV"') + '</div>' : '')) + '</div>' +
    '<div class="fme-snd"><b>Мой голос на весь фильм</b><p>' + (m.voice ? 'Записан, ' + mmss(m.vdur) + '. Кадры идут под твои слова, музыка сама становится тише.' : 'Прочитай текст «Как ты живёшь» одной записью. Кадры встанут под твои слова, музыка будет играть тише.') + '</p>' +
    '<div class="fme-ctl">' + (m.voice ? b('play', 'Слушать', ' class="fme-on" data-f="' + esc(m.voice) + '"') + b('fmTell', 'Перезаписать') + b('fmSync', 'Субтитры') + '<span class="fme-sp"></span>' + b('fmTellDel', 'Удалить', ' class="fme-del"') : b('fmTell', 'Записать голос', ' class="fme-on"')) + '</div></div>';
}
let hear = null;
function hush(){ const f = hear; hear = null; if (f) Promise.resolve(f).then(s => s && s()); const b = document.getElementById('fmHear'); if (b) b.textContent = 'Послушать'; const w = document.getElementById('fmHearV'); if (w) w.textContent = 'Проверить с моим голосом'; }
/* громкость меняется прямо во время прослушивания */
document.addEventListener('input', e => { if (!e.target || e.target.id !== 'fmVol' || !H.D) return; const v = +e.target.value; Score.cfg(H.D).vol = v; if (hear) Promise.resolve(hear).then(s => s && s.level && s.level(v)); });
document.addEventListener('change', e => { if (e.target && e.target.id === 'fmVol' && H.save) H.save(); });
/* караоке: текущая фраза крупно, следующая под ней; касание отмечает время и листает */
let sync = null;
function karaoke(before, L, now, done){
  const d = document.createElement('div'), me = {marks:[], total:L.length, reset(){ me.marks.length = 0; i = 0; draw(); }}; let i = 0, last = 0; d.className = 'fm-kar'; d.setAttribute('role', 'button');
  const draw = () => { d.innerHTML = '<i>' + (i + 1) + ' из ' + L.length + '</i><p>' + esc(L[i]) + '</p><span>' + (L[i + 1] ? esc(L[i + 1]) : 'Последняя фраза. Дочитал, коснись ещё раз.') + '</span>'; };
  d.addEventListener('click', () => { const t = now(); if (t < 0){ H.toast && H.toast('Сначала включи запись'); return; } if (Date.now() - last < 350) return; last = Date.now(); H.haptic && H.haptic('light'); if (i + 1 >= L.length) return done(); me.marks.push(Math.round(t * 100) / 100); i++; draw(); });
  draw(); before.before(d); return me;
}
const sure = (el, t) => { if (el.dataset.sure) return true; const was = el.textContent; el.dataset.sure = 1; el.textContent = t; setTimeout(() => { if (el.isConnected && el.dataset.sure){ delete el.dataset.sure; el.textContent = was; } }, 3500); return false; };

/* просмотр фото: на весь экран, листать, удалить */
let V = null;
const allPics = () => [].concat(...(H.D.film || []).map(f => (f.imgs || []).map(n => ({f, n}))));
function view(name){
  const L = allPics(); if (!L.length) return unview();
  let at = Math.max(0, L.findIndex(x => x.n === name));
  if (!V){ V = document.createElement('section'); V.className = 'fmv'; V.setAttribute('role', 'dialog'); V.setAttribute('aria-modal', 'true'); V.setAttribute('aria-label', 'Фото фильма'); document.body.append(V); }
  V.innerHTML = '<div class="fmv-top"><span></span><button type="button" data-a="fmViewX" aria-label="Закрыть"><svg viewBox="0 0 20 20" width="20" height="20"><path d="M5 5l10 10M15 5L5 15"/></svg></button></div><div class="fmv-row">' + L.map(() => '<div class="fmv-p"><img alt=""></div>').join('') + '</div><div class="fmv-b"><p></p><button type="button" data-a="fmViewDel">Удалить фото</button></div>';
  const row = V.querySelector('.fmv-row'), del = V.querySelector('[data-a=fmViewDel]');
  const set = () => {
    V.querySelector('.fmv-top span').textContent = (at + 1) + ' из ' + L.length; V.querySelector('.fmv-b p').textContent = L[at].f.text || ''; del.dataset.n = L[at].n; delete del.dataset.sure; del.textContent = 'Удалить фото';
    [at, at + 1, at - 1].forEach(i => { const im = row.children[i] && row.children[i].firstChild; if (im && !im.dataset.on){ im.dataset.on = 1; Promise.resolve(H.fileUrl(L[i].n)).then(u => { if (u) im.src = u; }); } });
  };
  row.scrollLeft = at * row.clientWidth; set();
  row.addEventListener('scroll', () => { const k = clamp(Math.round(row.scrollLeft / Math.max(1, row.clientWidth)), 0, L.length - 1); if (k !== at){ at = k; set(); } }, {passive:true});
}
function unview(){ if (V){ V.remove(); V = null; } }
const MON = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
function humanDate(k){ const d = parseK(k); return d.getDate() + ' ' + MON[d.getMonth()]; }

const refresh = () => { H.save && H.save(); H.refresh && H.refresh(); };
const frameAt = el => (H.D && H.D.film || [])[+el.dataset.i];
const actions = {
  fmAdd: el => {
    const D = H.D; if (!D) return;
    const a = ACTS.indexOf(el.dataset.v) >= 0 ? el.dataset.v : 'future';
    const f = {id:uid('f'), img:'', imgs:[], act:a, text:'', voice:'', dur:0};
    // новый кадр ставим в конец своего акта
    let at = -1; D.film.forEach((x, i) => { if (rankOf(x.act) <= rankOf(a)) at = i; });
    D.film.splice(at + 1, 0, f);
    refresh();
    actions.fmText({dataset:{i:String(D.film.indexOf(f))}});
  },
  fmImg: async el => {
    const f = frameAt(el); if (!f || !H.pickPhoto) return;
    if ((f.imgs||[]).length >= MAX_IMGS){ H.toast && H.toast('В кадре до ' + MAX_IMGS + ' фото'); return; }
    const left = MAX_IMGS - (f.imgs || []).length;
    const add = ns => { f.imgs = (f.imgs || []).concat(ns); syncImg(f); };
    if (window.Photo && (window.__CAPS || {}).pin) return Photo.open({title: f.text || '', q: f.text || H.D.dream || '', max: left, add});
    const ns = H.pickPhotos ? await H.pickPhotos(left) : [await H.pickPhoto()].filter(Boolean); if (!ns.length) return;
    add(ns); refresh();
  },
  fmView: el => { H.haptic && H.haptic('light'); view(el.dataset.n); },
  fmViewX: unview,
  fmViewDel: el => {
    if (!sure(el, 'Точно удалить?')) return;
    const L = allPics(), i = L.findIndex(x => x.n === el.dataset.n); if (i < 0) return;
    const {f, n} = L[i], D = H.D; f.imgs = f.imgs.filter(x => x !== n); syncImg(f);
    if (!usable(f)) D.film.splice(D.film.indexOf(f), 1);
    if (!allPics().some(x => x.n === n)){ ((D.filmPrev || {}).film || []).forEach(p => { p.imgs = (p.imgs || []).filter(x => x !== n); p.img = p.imgs[0] || ''; }); H.delFile && H.delFile(n); }
    const nx = L[i + 1] || L[i - 1]; refresh(); H.toast && H.toast('Фото удалено'); if (nx) view(nx.n); else unview();
  },
  fmMusic: async el => {
    const m = Score.cfg(H.D), v = el.dataset.v; hush();
    if (v === 'own' && !m.own) return actions.fmOwn();
    m.music = v; H.haptic && H.haptic('light'); refresh();
  },
  fmHearVoice: el => { if (hear) return hush(); H.stopVoice && H.stopVoice(); el.textContent = 'Стоп'; hear = Score.preview(H.D, H, () => { hear = null; const b = document.getElementById('fmHearV'); if (b) b.textContent = 'Проверить с моим голосом'; }, true); },
  fmOwn: () => {
    hush(); const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'audio/*,.mp3,.m4a,.wav,.aac'; inp.style.display = 'none'; document.body.append(inp);
    inp.onchange = async () => {
      const f = inp.files && inp.files[0]; inp.remove(); if (!f) return; H.toast && H.toast('Добавляю музыку…');
      const r = await Score.importFile(f, H); if (r.err) return H.toast && H.toast(r.err); if (!r.name) return;
      const m = Score.cfg(H.D), old = m.own; m.own = r.name; m.ownName = r.title; m.music = 'own'; if (old) H.delFile(old); refresh(); H.toast && H.toast('Музыка в фильме');
    };
    inp.click();
  },
  fmHear: el => { if (hear) return hush(); H.stopVoice && H.stopVoice(); el.textContent = 'Стоп'; hear = Score.preview(H.D, H, () => { hear = null; const b = document.getElementById('fmHear'); if (b) b.textContent = 'Послушать'; }); },
  fmTell: () => {
    const D = H.D, text = String(D.dream || '').trim(), L = Score.phrases(text); hush(); H.stopVoice && H.stopVoice(); let kar = null;
    H.recSheet('Прочитай свой фильм', L.length > 1 ? 'Нажми красную кнопку и читай вслух. Дочитал фразу, коснись текста: появится следующая.' : text ? 'Не спеши и делай паузы между фразами.' : 'Расскажи, как ты живёшь через год. Говори сколько хочешь.', v => {
      if (!v || !v.file) return; if (!(v.dur >= 3)){ H.delFile(v.file); H.toast('Слишком коротко, запиши ещё раз'); return; }
      const m = Score.cfg(D), old = m.voice, marks = kar ? kar.marks.slice() : []; m.voice = v.file; m.vdur = v.dur; m.text = text; m.marks = marks; if (old) H.delFile(old); refresh(); H.toast('Голос в фильме');
      /* подписи берём из текста; если сказано было другое, их не показываем */
      if (v.later && !marks.length) v.later.then(t => { if (m.voice !== v.file || m.marks.length) return; const a = stems(t), b = stems(m.text); if (a.length >= 8 && a.filter(w => b.includes(w)).length / a.length < .4){ m.text = ''; H.save(); } });
    }, Infinity);
    const rec = document.getElementById('rec'); if (!rec || !text) return;
    if (L.length < 2){ const d = document.createElement('div'); d.className = 'fm-read'; d.textContent = text; rec.before(d); return; }
    kar = karaoke(rec, L, () => window.__recT0 ? (Date.now() - window.__recT0) / 1000 : -1, () => rec.querySelector('.ring').click()); rec.classList.add('fm-rec');
  },
  /* готовая запись: слушаешь и отмечаешь касанием, где началась каждая фраза */
  fmSync: () => {
    const m = Score.cfg(H.D), text = String(m.text || H.D.dream || '').trim(), L = Score.phrases(text); if (!m.voice || L.length < 2) return H.toast('Сначала нужен текст в «Как ты живёшь»'); hush(); H.stopVoice && H.stopVoice();
    H.sheet('<div class="cap">Субтитры</div><h1 class="step-h">Подогнать под голос</h1><p class="step-p">Включи запись. Как только зазвучит следующая фраза, коснись текста.</p><div id="fmsy" class="fm-sy"><button class="btn" data-a="fmSyncGo">Включить запись</button></div><button class="link" data-a="fmSyncX" style="width:100%;text-align:center">Отмена</button>');
    const S = sync = {t0:0, on:true}; S.save = () => { if (!S.on) return; S.on = false; m.text = text; m.marks = S.k.marks.slice(); H.stopVoice(); H.closeSheet(); refresh(); H.toast('Субтитры подогнаны'); };
    S.k = karaoke(document.getElementById('fmsy'), L, () => S.t0 ? (Date.now() - S.t0) / 1000 : -1, S.save); S.voice = m.voice;
  },
  fmSyncGo: async el => { const S = sync; if (!S || !S.on) return; H.stopVoice(); S.k.reset(); el.textContent = 'С начала'; const n = S.run = (S.run || 0) + 1; S.t0 = 0; const p = H.playVoice(S.voice, () => { if (S.run === n) S.t0 = Date.now(); }); if (!S.t0) S.t0 = Date.now(); await p; if (!S.on || S.run !== n || !document.getElementById('fmsy')) return; if (S.k.marks.length >= S.k.total - 2) S.save(); else { S.t0 = 0; S.k.reset(); el.textContent = 'Включить запись'; H.toast('Не все фразы отмечены, попробуй ещё раз'); } },
  fmSyncX: () => { if (sync) sync.on = false; H.stopVoice(); H.closeSheet(); },
  fmTellDel: el => { if (!sure(el, 'Точно?')) return; const m = Score.cfg(H.D); H.stopVoice && H.stopVoice(); if (m.voice) H.delFile(m.voice); m.voice = ''; m.vdur = 0; m.text = ''; m.marks = []; refresh(); },
  fmAct: el => {
    const f = frameAt(el); if (!f || ACTS.indexOf(el.dataset.v) < 0 || f.act === el.dataset.v) return;
    const D = H.D, a = el.dataset.v;
    D.film.splice(D.film.indexOf(f), 1);
    f.act = a;
    let at = -1; D.film.forEach((x, i) => { if (rankOf(x.act) <= rankOf(a)) at = i; });
    D.film.splice(at + 1, 0, f);
    H.haptic && H.haptic('light');
    refresh();
  },
  fmText: el => {
    const f = frameAt(el); if (!f || !H.editText) return;
    H.editText('Фраза кадра', ACT_TEXT_SUB[f.act] || ACT_TEXT_SUB.future, f.text, v => { f.text = v; delete f.beats; refresh(); });
  },
  fmVoice: el => {
    const f = frameAt(el); if (!f || !H.recSheet) return;
    H.recSheet('Скажи фразу вслух', '«' + (f.text || '…') + '». Спокойно, как о том, что уже есть.', v => {
      if (!v || !v.file) return;
      if (f.voice && H.delFile) H.delFile(f.voice);
      f.voice = v.file; f.dur = +v.dur || 0; refresh();
    }, 20);
  },
  fmUp: el => move(el, -1),
  fmDown: el => move(el, 1),
  fmDel: el => {
    const D = H.D, f = frameAt(el); if (!f || !sure(el, 'Точно?')) return;
    D.film.splice(D.film.indexOf(f), 1);
    if (H.delFile){ (f.imgs||[]).forEach(n => H.delFile(n)); if (f.voice) H.delFile(f.voice); }
    refresh();
  },
  fmScript: async () => {
    const D = H.D; if (!D) return;
    H.toast && H.toast('Собираю сюжет…');
    const ok = await refreshScript(D, {force:true});
    H.toast && H.toast(ok ? 'Сюжет готов' : 'Не получилось, фильм соберётся из кадров');
    H.refresh && H.refresh();
  },
  fmWatch: () => { hush(); H.closeSheet && H.closeSheet(); H.onWatch && H.onWatch(); }
};
function move(el, dir){
  const D = H.D, f = frameAt(el); if (!f) return;
  const i = D.film.indexOf(f);
  let j = i + dir;
  while (j >= 0 && j < D.film.length && D.film[j].act !== f.act) j += dir;
  if (j < 0 || j >= D.film.length) return;
  D.film[i] = D.film[j]; D.film[j] = f;
  refresh();
}

function init(hooks){ H = Object.assign({}, hooks || {}); if (H.D){ migrate(H.D); if (window.Score && H.D.film.some(usable) && Score.cfg(H.D).music === 'rise') setTimeout(() => Score.prepare().catch(() => {}), 7000); } return window.Film; }

window.Film = {init, migrate, play, stop, scriptPrompt, parseScript, offlineScript, needsScript, refreshScript, editorHTML, actions, hush, length,
  ACTS, ACT_NAME, _current: () => P, _sig: sig};
})();
