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
  if (!D || !(D.film || []).some(usable)) return false;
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
  {f:[1.05, 0, 0],   t:[1.17, -2.5, -2]},   // наезд к левому верху
  {f:[1.18, 3, 1],   t:[1.06, -1.5, 0]},    // отъезд с панорамой влево
  {f:[1.12, -4, 0],  t:[1.12, 4, 0]},       // панорама вправо
  {f:[1.14, 0, 4],   t:[1.08, 0, -3]},      // подъём
  {f:[1.06, 2, -2],  t:[1.2, -1, 2]},       // наезд вниз-влево
  {f:[1.2, -2, -3],  t:[1.06, 1, 1]}        // отъезд к центру
];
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
function capSize(t){ const n = String(t||'').length; return n <= 34 ? 'l' : n <= 80 ? 'm' : 's'; }

function buildScenes(script, D, o, urls){
  const byId = {}; D.film.forEach(f => { byId[f.id] = f; });
  const list = [{kind:'open', act:'now', title:script.title, line:''}];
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
    else if (s.kind === 'today') s.dur = 6800;
    else if (s.kind === 'title') {
      s.dur = clamp(2400 + nw*260, 3000, 5200);
      const nx = list.slice(i+1).find(x => x.kind === 'frame');
      if (nx && nx.act === s.act && nx.imgs.length) s.bgImg = nx.imgs[0];   // титр поверх приглушённого следующего кадра
    } else {
      const text = String(s.f.text||'').trim() || s.line || '';
      s.text = text;
      const read = 2000 + text.length * 50;
      const shots = s.imgs.length > 1 ? s.imgs.length * 2300 : 0;
      s.voice = s.f.voice || '';
      s.vdur = s.voice ? Math.max(1.5, +s.f.dur || 4) * 1000 : 0;
      s.dur = clamp(Math.max(5000, read, shots, s.vdur ? s.vdur + 900 : 0), 5000, s.voice ? 30000 : 13000);
      s.kb = []; for (let k = 0; k < Math.max(1, s.imgs.length); k++) s.kb.push(KB[(kbi++) % KB.length]);
    }
  });
  return list;
}
/* план смены фото внутри кадра: что показываем и какую долю времени */
function shotPlan(imgs){
  const n = imgs.length;
  if (n <= 1) return [{type:'full', imgs:imgs.slice(0,1), share:1}];
  if (n === 2) return [{type:'full', imgs:[imgs[0]], share:.52}, {type:'full', imgs:[imgs[1]], share:.48, enter:'push'}];
  if (n === 3) return [{type:'full', imgs:[imgs[0]], share:.38}, {type:'split', imgs:[imgs[1], imgs[2]], share:.62, enter:'wipe'}];
  return [{type:'full', imgs:[imgs[0]], share:.3}, {type:'split', imgs:[imgs[1], imgs[2]], share:.36, enter:'wipe'}, {type:'full', imgs:[imgs[3]], share:.34, enter:'dissolve'}];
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
  if (D.filmScript && D.filmScript.scenes) script = normalize(D.filmScript, D, D.filmScript.src);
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
  let dead = false, idx = -1, curEl = null, sceneTok = 0, curAct = '', scenes = [];

  const root = document.createElement('div');
  root.className = 'fm' + (RM ? ' fm-rm' : '');
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Фильм мечты');
  root.innerHTML =
    '<div class="fm-stage"></div><div class="fm-grain"></div>' +
    '<div class="fm-lb fm-lb-t"></div><div class="fm-lb fm-lb-b"></div>' +
    '<div class="fm-top"><div class="fm-prog"></div><div class="fm-row"><div class="fm-act"></div><button class="fm-x" type="button" aria-label="Пропустить фильм">' +
      '<svg viewBox="0 0 20 20" width="18" height="18"><path d="M5 5l10 10M15 5L5 15"/></svg></button></div></div>' +
    '<div class="fm-hint">Нажми, чтобы листать</div><div class="fm-flash"></div>';
  if (container){ container.innerHTML = ''; container.appendChild(root); } else document.body.appendChild(root);
  const stage = root.querySelector('.fm-stage'), prog = root.querySelector('.fm-prog'), actEl = root.querySelector('.fm-act');
  requestAnimationFrame(() => root.classList.add('fm-on'));

  const onTap = e => {
    if (dead) return;
    if (e.target.closest('.fm-x')) { e.stopPropagation(); finish(); return; }
    next(true);
  };
  root.addEventListener('click', onTap);
  const onKey = e => { if (dead) return; if (e.key === 'Escape') finish(); else if (e.key === 'ArrowRight' || e.key === ' ') next(true); };
  document.addEventListener('keydown', onKey);

  this.kill = () => {
    if (dead) return; dead = true;
    timers.forEach(clearTimeout); timers.clear();
    anims.forEach(a => { try { a.cancel(); } catch(e){} });
    try { o.stopVoice && o.stopVoice(); } catch(e){}
    document.removeEventListener('keydown', onKey);
    root.remove();
    try {
      if (prevAudio && prevAudio.mood && audio.setMood) audio.setMood(prevAudio.mood);
      if (prevAudio && !prevAudio.music) audio.setMusic(false);
    } catch(e){}
  };
  function finish(){
    if (dead) return;
    sceneTok++;
    try { o.stopVoice && o.stopVoice(); } catch(e){}
    root.classList.add('fm-out');
    later(() => { if (P === me) P = null; me.kill(); o.onEnd && o.onEnd(); resolve('ended'); }, RM ? 200 : 650);
  }

  /* фото: грузим заранее, чтобы не мигало */
  const names = []; D.film.forEach(f => (f.imgs||[]).forEach(n => { if (n && names.indexOf(n) < 0) names.push(n); }));
  const urls = {};
  const load = Promise.all(names.map(n => Promise.resolve(o.fileUrl ? o.fileUrl(n) : '').then(u => {
    if (!u) return;
    urls[n] = u;
    return new Promise(r => { const im = new Image(); im.onload = im.onerror = r; im.src = u; if (im.decode) im.decode().then(r, r); });
  }).catch(() => {})));
  Promise.race([load, new Promise(r => later(r, 1800))]).then(() => {
    if (dead) return;
    scenes = buildScenes(script, D, o, urls);
    const total = scenes.reduce((a, s) => a + s.dur, 0);
    prog.innerHTML = scenes.map(s => '<i style="flex:' + (s.dur / total).toFixed(4) + '"><b></b></i>').join('');
    try { audio.setMusic && audio.setMusic(true); audio.setMood && audio.setMood('night'); } catch(e){}
    later(() => root.querySelector('.fm-hint') && root.querySelector('.fm-hint').classList.add('fm-gone'), 3200);
    later(() => show(0), RM ? 100 : 700);
  });

  function next(manual){
    if (dead || !scenes.length) return;
    if (manual){ try { o.stopVoice && o.stopVoice(); } catch(e){} haptic('light'); }
    if (idx + 1 >= scenes.length) return finish();
    show(idx + 1);
  }

  function transition(prev, s){
    if (!prev) return 'first';
    if (RM) return 'fade';
    if (s.kind === 'today') return 'flash';
    if (prev.act !== s.act && s.kind !== 'open') return s.act === 'future' ? 'flash' : 'fade';
    if (s.kind === 'frame' && prev.kind === 'frame') return idx % 2 ? 'shift' : 'fade';
    return 'fade';
  }

  function show(i){
    const prevS = scenes[idx], s = scenes[i];
    idx = i;
    const tok = ++sceneTok;
    const el = render(s);
    const tr = transition(prevS, s);
    const old = curEl; curEl = el;
    stage.appendChild(el);
    fit(el);
    enter(el, old, tr);
    // прогресс
    prog.querySelectorAll('i').forEach((b, j) => { b.classList.toggle('fm-done', j < i); const bb = b.firstChild; if (j !== i && bb.getAnimations) bb.getAnimations().forEach(a => a.cancel()); });
    const bar = prog.children[i] && prog.children[i].firstChild;
    ani(bar, [{transform:'scaleX(0)'}, {transform:'scaleX(1)'}], {duration:s.dur, easing:'linear', fill:'forwards'});
    // акт и музыка
    const act = s.kind === 'today' ? 'today' : s.kind === 'open' ? '' : s.act;
    if (act !== curAct){
      curAct = act;
      actEl.classList.remove('fm-show');
      later(() => {
        if (tok !== sceneTok) return;
        actEl.innerHTML = act && act !== 'today' ? '<b>0' + (rankOf(act)+1) + '</b>' + esc(ACT_NAME[act]) : '';
        if (act && act !== 'today') actEl.classList.add('fm-show');
      }, 260);
      try { audio.setMood && audio.setMood(act === 'future' || act === 'today' ? 'day' : 'night'); } catch(e){}
      if (i > 1) haptic(tr === 'flash' ? 'medium' : 'light');
    }
    root.classList.toggle('fm-open', s.kind === 'today');
    // время сцены: не меньше расчётного и не раньше, чем договорит голос
    let minDone = false, voiceDone = !s.voice;
    const go = () => { if (tok === sceneTok && minDone && voiceDone) next(false); };
    later(() => { minDone = true; go(); }, s.dur);
    if (s.voice && o.playVoice){
      later(() => {
        if (tok !== sceneTok) return;
        try { audio.duck && audio.duck(s.vdur / 1000 + 0.6); } catch(e){}
        Promise.resolve(o.playVoice(s.voice)).then(() => { if (tok !== sceneTok) return; later(() => { voiceDone = true; go(); }, 450); });
      }, 420);
      later(() => { voiceDone = true; go(); }, s.dur + 15000);   // страховка, если звук не ответил
    } else voiceDone = true;
    if (s.kind === 'frame') runShots(el, s, tok);
    if (s.kind === 'today') countUp(el, s);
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

  function render(s){
    const el = document.createElement('div');
    el.className = 'fm-sc fm-k-' + s.kind;
    let h = '';
    if (s.kind === 'open'){
      h = sky('now') + '<div class="fm-open-box"><div class="fm-over">' + esc('Фильм мечты') + '</div><div class="fm-rule"></div>' +
        '<h1 class="fm-tt">' + words(s.title, 500, 140, true, false) + '</h1></div>';
    } else if (s.kind === 'title'){
      const nw = String(s.title).split(/\s+/).length;
      h = sky(SKY[s.act] || 'now') + (s.bgImg ? '<div class="fm-bgph"><div class="fm-ph" style="background-image:url(&quot;' + esc(s.bgImg) + '&quot;)"></div></div>' : '') +
        '<div class="fm-title-box"><h1 class="fm-tt' + (nw > 3 ? ' fm-tt-s' : '') + '">' + words(s.title, 200, 150, true, true) + '</h1>' +
        (s.line ? '<p class="fm-tl">' + words(s.line, 300 + nw*150 + 250, 55, false, false) + '</p>' : '') + '</div>';
    } else if (s.kind === 'today'){
      const n = dayNumber(D, o);
      h = sky('today') + '<div class="fm-today"><div class="fm-day"><span>День</span><b class="fm-num">' + n + '</b></div>' +
        '<h1 class="fm-tt fm-tt-s">' + words(s.title, 900, 140, true, true) + '</h1>' +
        '<p class="fm-tl">' + words(s.line, 1500, 60, false, false) + '</p></div>';
    } else {
      const has = s.imgs.length > 0;
      const step = s.vdur ? clamp(s.vdur * 0.7 / Math.max(1, s.text.split(/\s+/).length), 70, 340) : 90;
      const art = !has && window.Live && s.text ? Live.svg(Live.offline({promise:s.text}, 'x-0-' + (s.f.id || '')), {key:s.f.id}) : '';
      h = (has ? '' : art ? '<div class="fm-art">' + art + '</div>' : sky(SKY[s.act] || 'future')) + '<div class="fm-shots"></div><div class="fm-shade' + (has || art ? '' : ' fm-shade-soft') + '"></div>' +
        '<div class="fm-cap' + (has || art ? '' : ' fm-cap-mid') + '">' + (s.title ? '<div class="fm-over">' + esc(s.title) + '</div>' : '') +
        '<p class="fm-txt fm-sz-' + capSize(s.text) + '">' + words(s.text, 450, step, false, false) + '</p></div>';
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

  function photo(url, kb, dur, ox){
    const d = document.createElement('div'); d.className = 'fm-ph';
    d.style.backgroundImage = 'url("' + String(url).replace(/"/g, '%22') + '")';
    if (!RM) ani(d, [{transform:kbT(kb.f)}, {transform:kbT(kb.t)}], {duration:dur, easing:'cubic-bezier(.3,.1,.4,1)', fill:'both'});
    else d.style.transform = 'scale(1.04)';
    if (ox) d.style.backgroundPosition = ox;
    return d;
  }

  function runShots(el, s, tok){
    const box = el.querySelector('.fm-shots');
    if (!s.imgs.length) return;
    const plan = shotPlan(s.imgs);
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
            const kb = j ? {f:[1.14, 3.5, 0], t:[1.14, -3.5, 0]} : {f:[1.14, -3.5, 0], t:[1.14, 3.5, 0]};
            half.appendChild(photo(u, kb, life));
            node.appendChild(half);
            if (!RM) ani(half, [{clipPath:j ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)'}, {clipPath:'inset(0 0 0 0)'}],
              {duration:760, delay:j * 170, easing:'cubic-bezier(.7,0,.2,1)', fill:'backwards'});
          });
        }
        box.appendChild(node);
        const old = prevShot; prevShot = node;
        if (k === 0) return;
        if (RM || sh.enter === 'dissolve'){
          ani(node, [{opacity:0}, {opacity:1}], {duration:RM ? 400 : 900, easing:'ease-in-out', fill:'backwards'});
        } else if (sh.enter === 'push'){
          ani(node, [{transform:'translateX(100%)'}, {transform:'translateX(0)'}], {duration:760, easing:'cubic-bezier(.65,0,.25,1)'});
          if (old) ani(old, [{transform:'translateX(0)'}, {transform:'translateX(-30%)', opacity:.3}], {duration:760, easing:'cubic-bezier(.65,0,.25,1)', fill:'forwards'});
        }
        if (old) later(() => old.remove(), 1000);
      }, start === 0 ? 0 : start);
    });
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

  this._debug = {goto: i => { if (scenes[i]) { try { o.stopVoice && o.stopVoice(); } catch(e){} show(i); } }, scenes: () => scenes, index: () => idx};
}

/* ---------- редактор ---------- */
function frameHTML(f, i, list){
  const sameAct = list.filter(x => x.act === f.act);
  const pos = sameAct.indexOf(f);
  const imgs = f.imgs || [];
  let ph = imgs.map((n, j) => '<div class="fme-th" data-img="' + esc(n) + '"><button type="button" class="fme-thx" data-a="fmImgDel" data-i="' + i + '" data-j="' + j + '" aria-label="Убрать фото">' +
    '<svg viewBox="0 0 12 12" width="10" height="10"><path d="M3 3l6 6M9 3L3 9"/></svg></button></div>').join('');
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
  let h = '<div class="fme">';
  ACTS.forEach((a, k) => {
    const fr = list.filter(f => f.act === a);
    if (opt.compact && !fr.length && a !== 'future') return;
    h += '<section class="fme-act fme-act-' + a + '"><header><b>0' + (k+1) + '</b><div><h3>' + ACT_NAME[a] + '</h3><p>' + ACT_HINT[a] + '</p></div></header>';
    h += fr.map(f => frameHTML(f, list.indexOf(f), list)).join('');
    if (!fr.length) h += '<p class="fme-none">' + (a === 'future' ? 'Пока пусто. Добавь первый кадр: фото и фразу о жизни мечты.' : 'Можно оставить пустым, фильм сам подпишет этот акт.') + '</p>';
    if (list.length < 16) h += '<button type="button" class="fme-addfr" data-a="fmAdd" data-v="' + a + '"><svg viewBox="0 0 20 20" width="16" height="16"><path d="M10 4v12M4 10h12"/></svg>Кадр в «' + ACT_NAME[a] + '»</button>';
    h += '</section>';
  });
  if (!opt.compact){
    const s = D.filmScript;
    const ai = s && s.src === 'ai' && !needsScript(D);
    h += '<div class="fme-script"><div><b>Сюжет</b><p>' + (ai ? 'Собран ИИ ' + humanDate(s.made) + '. Обновится сам через неделю или когда поменяешь кадры.'
      : 'Собирается из твоих кадров. ' + (canAI() ? 'С ИИ титры будут точнее про тебя.' : 'Подключи ИИ, и титры будут про тебя.')) + '</p></div>' +
      (canAI() ? '<button type="button" data-a="fmScript">' + (ai ? 'Пересобрать' : 'Собрать') + '</button>' : '') + '</div>';
    if (D.film.some(usable)) h += '<button type="button" class="btn fme-watch" data-a="fmWatch"><svg viewBox="0 0 16 16" width="14" height="14"><path d="M4 2.5v11l9-5.5z"/></svg>Смотреть фильм</button>';
  }
  return h + '</div>';
}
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
  fmImgDel: el => {
    const f = frameAt(el); if (!f) return;
    const j = +el.dataset.j, n = (f.imgs||[])[j]; if (!n) return;
    f.imgs.splice(j, 1); syncImg(f);
    H.delFile && H.delFile(n);
    refresh();
  },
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
    H.editText('Фраза кадра', ACT_TEXT_SUB[f.act] || ACT_TEXT_SUB.future, f.text, v => { f.text = v; refresh(); });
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
    const D = H.D, f = frameAt(el); if (!f) return;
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
  fmWatch: () => { H.onWatch && H.onWatch(); }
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

function init(hooks){ H = Object.assign({}, hooks || {}); if (H.D) migrate(H.D); return window.Film; }

window.Film = {init, migrate, play, stop, scriptPrompt, parseScript, offlineScript, needsScript, refreshScript, editorHTML, actions,
  ACTS, ACT_NAME, _current: () => P, _sig: sig};
})();
