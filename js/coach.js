/* Мечта 5 · коуч: письмо от себя через год, обещания дня, ответ на доказательство, разбор недели.
   Имя и род берутся из D.name и D.gender ('m' | 'f' | '' — без рода).
   Без зависимостей. В браузере: window.Coach. В node: module.exports.
   Ничего не сохраняет сам: только читает D и возвращает данные/промпты. */
(function(root){
'use strict';

/* ---------- даты и мелочи ---------- */
const pad = n => String(n).padStart(2,'0');
const dkey = d => d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse = k => { const [y,m,d] = String(k).split('-').map(Number); return new Date(y,(m||1)-1,d||1,12); };
const addDays = (k,n) => { const d = parse(k); d.setDate(d.getDate()+n); return dkey(d); };
const between = (a,b) => Math.round((parse(b)-parse(a))/864e5);
const MONTHS = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
const MONTHS_PREP = ['январе','феврале','марте','апреле','мае','июне','июле','августе','сентябре','октябре','ноябре','декабре'];
const WD = ['воскресенье','понедельник','вторник','среда','четверг','пятница','суббота'];
const WDS = ['вс','пн','вт','ср','чт','пт','сб'];
const human = k => { const d = parse(k); return d.getDate()+' '+MONTHS[d.getMonth()]; };
const plural = (n, a, b, c) => { n = Math.abs(n) % 100; const n1 = n % 10; if (n > 10 && n < 20) return c; if (n1 > 1 && n1 < 5) return b; if (n1 === 1) return a; return c; };
const np = (n, a, b, c) => n + ' ' + plural(n, a, b, c);
const str = v => (v == null ? '' : String(v)).replace(/\s+/g,' ').trim();
const trimEnd = s => str(s).replace(/[.!?…,;:]+$/,'');
const cut = (s, n) => { s = trimEnd(s); if (s.length <= n) return s; const c = s.slice(0, n); return c.slice(0, Math.max(c.lastIndexOf(' '), n - 15)) + '…'; };
const Q = s => '«' + trimEnd(s).replace(/^"+|"+$/g,'').replace(/«/g,'„').replace(/»/g,'“') + '»';
const sentences = t => String(t||'').split(/(?<=[.!?…])\s+|\n+/).map(s => s.trim()).filter(s => s.length > 3);
const words = t => (String(t||'').match(/[A-Za-zА-Яа-яЁё0-9-]+/g) || []).length;
const lc1 = s => s ? s.charAt(0).toLowerCase() + s.slice(1) : s;
const uc1 = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
/* детерминированный «случай»: один и тот же день даёт тот же текст, разные дни разный */
const hash = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const pick = (arr, seed) => arr[seed % arr.length];
const goalText = g => trimEnd(str(g).replace(/^через\s+30\s+дней\s+я\s*/i, ''));
/* род: gx(ctx, 'сделал', 'сделала', 'без рода') */
const genderOf = v => v === 'f' ? 'f' : v === 'm' ? 'm' : '';
const gx = (c, m, f, n) => { const g = c && c.gender; return g === 'f' ? f : g === 'm' ? m : n; };
/* в промптах: {сделал|сделала|сделал(а)} → по роду (только в нашем тексте, не в данных пользователя) */
const gp = (text, g) => String(text).replace(/\{([^{}|]*)\|([^{}|]*)\|([^{}|]*)\}/g, (_, m, f, n) => g === 'f' ? f : g === 'm' ? m : n);

/* ---------- жанры ---------- */
const GENRES = {
  start:      'первое письмо',
  return:     'возвращение после паузы',
  honest:     'честный разговор про срыв',
  gratitude:  'благодарность',
  confession: 'признание из будущего',
  unknown:    'что стало ясно потом',
  challenge:  'вызов',
  turn:       'воспоминание о повороте',
  quiet:      'тихое письмо'
};
const ROTATION = ['quiet','unknown','gratitude','challenge','confession','turn'];

/* ---------- контекст ---------- */
function context(D, helpers){
  D = D || {};
  helpers = helpers || {};
  const now = helpers.now instanceof Date ? helpers.now : new Date();
  const t = dkey(now);
  const days = (D.days && typeof D.days === 'object') ? D.days : {};
  const dayOf = k => days[k] || null;
  const keys = Object.keys(days).sort();
  const before = keys.filter(k => k < t);
  const activeBefore = before.filter(k => days[k] && (days[k].promise || days[k].letter));
  const last = activeBefore.length ? activeBefore[activeBefore.length-1] : null;
  const first = !last;
  const silent = last ? Math.max(0, between(last, t) - 1) : 0;

  const status = d => !d ? 'none' : !d.promise ? (d.letter ? 'open' : 'none')
    : d.kept === true ? ((d.keptMini || d.kept === 'mini') ? 'mini' : 'kept')
    : (d.kept === 'mini') ? 'mini' : d.kept === false ? 'fail' : 'unmarked';

  /* серия сдержанных до вчера включительно (сегодня, если уже сдержал) */
  let streak = 0;
  { let k = (dayOf(t) && dayOf(t).kept === true) ? t : addDays(t, -1);
    while (dayOf(k) && (status(dayOf(k)) === 'kept' || status(dayOf(k)) === 'mini')) { streak++; k = addDays(k, -1); } }
  let failRun = 0;
  { let k = addDays(t, -1); while (dayOf(k) && dayOf(k).promise && dayOf(k).kept === false){ failRun++; k = addDays(k, -1); } }

  const last14 = [...Array(14)].map((_,i) => addDays(t, i-14)).map(k => {
    const d = dayOf(k), s = status(d);
    return {k, wd: WDS[parse(k).getDay()], s, promise: d && d.promise ? str(d.promise) : '', voice: d && d.proof && d.proof.type === 'voice' ? str(d.proof.text) : '', photo: !!(d && d.proof && d.proof.type === 'photo')};
  });
  const kept14 = last14.filter(x => x.s === 'kept' || x.s === 'mini').length;
  const fail14 = last14.filter(x => x.s === 'fail').length;

  /* что он говорил голосом: свежие сначала, до 4 */
  const quotes = keys.filter(k => k <= t && between(k, t) <= 30).reverse()
    .map(k => { const d = days[k]; return d && d.proof && d.proof.type === 'voice' && str(d.proof.text).length > 6 ? {k, text: cut(d.proof.text, 150), promise: str(d.promise)} : null; })
    .filter(Boolean).slice(0, 4);
  /* сдержанные обещания: свежие, до 6 */
  const keptList = keys.filter(k => k < t && days[k] && days[k].kept === true && days[k].promise).reverse().slice(0, 6)
    .map(k => ({k, t: cut(days[k].promise, 70)}));

  const y = dayOf(addDays(t, -1));
  const yesterday = y && y.promise ? {promise: str(y.promise), status: status(y), mini: str(y.mini), proof: y.proof && y.proof.type === 'voice' ? str(y.proof.text) : (y.proof ? 'фото' : ''), reply: str(y.reply)} : null;
  const prevHook = y && y.hook ? str(y.hook) : '';

  let boss = null;
  if (D.boss && typeof D.boss === 'object' && !D.boss.won && D.boss.title){
    const hits = Array.isArray(D.boss.hits) ? D.boss.hits : [];
    const dayN = Math.min(8, between(D.boss.since || t, t) + 1);
    boss = {title: str(D.boss.title), day: dayN, hits: hits.length, hitToday: hits.some(h => h && h.d === t),
      lastHits: hits.slice(-3).map(h => cut(h && h.t, 60)).filter(Boolean),
      stake: str(D.stake), near: hits.length >= 4 || dayN >= 6, overdue: dayN > 7};
  }
  const bossLog = Array.isArray(D.bossLog) ? D.bossLog : [];
  const bossWins = bossLog.filter(b => b && b.won).length;

  const month = D.month && typeof D.month === 'object' ? D.month : {};
  const mDay = month.start ? between(month.start, t) + 1 : 0;
  const goal = goalText(month.promise);

  const dream = str(D.dream);
  const dreamLines = sentences(D.dream).map(s => cut(s, 160));

  /* свежий старт: даты-ориентиры (Dai, Milkman, Riis) */
  const fresh = [];
  const wd = now.getDay(), dom = now.getDate();
  if (wd === 1) fresh.push('понедельник, начало недели');
  if (dom === 1) fresh.push('первое число, новый месяц');
  if (mDay === 1 && !first) fresh.push('первый день нового 30-дневного отрезка');
  if (silent >= 2) fresh.push('первый день после паузы');
  const nyLeft = between(t, (now.getMonth() === 11 ? now.getFullYear()+1 : now.getFullYear()) + '-01-01');
  if (now.getMonth() === 11 && nyLeft <= 14) fresh.push('до Нового года ' + np(nyLeft,'день','дня','дней'));
  if (now.getMonth() === 0 && dom <= 7) fresh.push('первая неделя нового года');

  const prevLetters = before.filter(k => days[k] && days[k].letter).slice(-5).reverse();
  const recentGenres = prevLetters.map(k => days[k].genre).filter(Boolean);
  const recentOpenings = prevLetters.slice(0, 4).map(k => cut(sentences(days[k].letter)[0] || '', 70)).filter(Boolean);

  const hour = now.getHours();
  const future = new Date(now.getFullYear()+1, now.getMonth(), now.getDate(), 12);
  const ctx = {
    name: str(D.name).slice(0, 30), gender: genderOf(D.gender),
    avoid: (Array.isArray(D.avoid) ? D.avoid : []).map(str).filter(Boolean).slice(0, 12),
    now, today: t, weekday: WD[wd], hour, time: pad(hour)+':'+pad(now.getMinutes()),
    part: hour < 5 ? 'ночь' : hour < 12 ? 'утро' : hour < 18 ? 'день' : 'вечер',
    first, silent, dayNo: D.start ? between(D.start, t) + 1 : (keys.length ? between(keys[0], t) + 1 : 1),
    dream, dreamLines,
    month: {goal, day: mDay, left: mDay ? Math.max(0, 30 - mDay) : 0},
    kept: +D.kept || 0, streak, failRun, kept14, fail14, last14, keptList, quotes,
    todayPromise: dayOf(t) && dayOf(t).promise ? str(dayOf(t).promise) : '',
    yesterday, prevHook, boss, bossWins, fresh,
    rewards: (Array.isArray(D.rewards) ? D.rewards : []).slice(0, 4).map(r => cut(r, 40)),
    recentGenres, recentOpenings,
    futureDate: dkey(future), futureWd: ['воскресенье','понедельник','вторник','среда','четверг','пятница','суббота'][future.getDay()], futureHuman: human(dkey(future)) + ' ' + future.getFullYear(),
    monthPrep: MONTHS_PREP[now.getMonth()],
    seed: hash(t)
  };
  ctx.genre = pickGenre(ctx);
  ctx.text = contextText(ctx);
  return ctx;
}

function pickGenre(ctx){
  if (ctx.first) return 'start';
  if (ctx.silent >= 2) return 'return';
  const recent = ctx.recentGenres.slice(0, 3);
  const y = ctx.yesterday;
  if (y && y.status === 'fail') return (recent[0] === 'honest' && ctx.failRun < 2) ? 'quiet' : 'honest';
  if (ctx.month.day >= 28 && ctx.month.day <= 31 && !recent.includes('turn')) return 'turn';
  if (ctx.boss && ctx.boss.near && !ctx.boss.hitToday && !recent.slice(0,2).includes('challenge')) return 'challenge';
  if ([5,7,10,20,30,50,100].includes(ctx.streak) && !recent.slice(0,2).includes('gratitude')) return 'gratitude';
  if (ctx.fresh.some(f => /понедельник|первое число|нового 30/.test(f)) && !recent.slice(0,2).includes('challenge') && (ctx.boss || ctx.month.goal)) return 'challenge';
  const can = g => !(g === 'challenge' && !ctx.boss && !ctx.month.goal) && !(g === 'gratitude' && ctx.kept < 2);
  const start = ctx.seed % ROTATION.length;
  for (let i = 0; i < ROTATION.length; i++){ const g = ROTATION[(start + i) % ROTATION.length]; if (can(g) && !recent.includes(g)) return g; }
  return 'quiet';
}

const ST = {kept:'✓', mini:'✓мини', fail:'✗', unmarked:'?', open:'{открыл|открыла|открыто}, без обещания', none:'—'};
function contextText(c){
  const L = [];
  L.push('Сегодня: ' + c.weekday + ', ' + human(c.today) + ', ' + c.time + ' (' + c.part + '). День ' + c.dayNo + ' в приложении.');
  L.push('Кто: ' + (c.name || 'имя не указано') + '; ' + (c.gender === 'f' ? 'женский род (она)' : c.gender === 'm' ? 'мужской род (он)' : 'род не указан') + '.');
  L.push('Мечта {его|её|его/её} словами: ' + (c.dream ? cut(c.dream, 900) : '(не {описал|описала|описана})'));
  L.push('Цель на 30 дней: ' + (c.month.goal ? Q(c.month.goal) + ', день ' + Math.min(c.month.day, 30) + ' из 30' : 'не задана'));
  L.push('Сдержано всего: ' + c.kept + '; серия подряд: ' + c.streak + '; за 14 дней: сдержано ' + c.kept14 + ', сорвано ' + c.fail14 + (c.failRun >= 2 ? '; срывов подряд: ' + c.failRun : '') + '.');
  if (c.first) L.push('Это первое письмо, истории ещё нет.');
  if (c.silent >= 1) L.push('Тишина ' + np(c.silent,'день','дня','дней') + ' перед сегодняшним.');
  const rows = c.last14.filter(x => x.s !== 'none');
  if (rows.length) L.push('Последние 14 дней (✓ сдержано, ✗ сорвано, ? без отметки):\n' + rows.map(x =>
    x.wd + ' ' + x.k.slice(5).split('-').reverse().join('.') + ' ' + ST[x.s] + (x.promise ? ' ' + Q(cut(x.promise, 60)) : '') + (x.voice ? ' / голосом: ' + Q(cut(x.voice, 110)) : '') + (x.photo ? ' / фото' : '')).join('\n'));
  if (c.yesterday) L.push('Вчера: ' + Q(c.yesterday.promise) + ' — ' + ({kept:'сдержано', mini:'сделана мини-версия', fail:'не сдержано', unmarked:'без отметки'})[c.yesterday.status] + (c.yesterday.mini ? '; мини-версия была: ' + Q(c.yesterday.mini) : '') + '.');
  const olderQuotes = c.quotes.filter(q => !c.last14.some(x => x.k === q.k));
  if (olderQuotes.length) L.push('Ещё {его|её|его/её} голосовые: ' + olderQuotes.map(q => human(q.k) + ' ' + Q(q.text)).join('; '));
  if (c.boss) L.push('Босс недели ({дело, которое он тянет|дело, которое она тянет|дело, которое откладывается}): ' + Q(c.boss.title) + ', день ' + c.boss.day + ' из 7, ударов ' + c.boss.hits + (c.boss.lastHits.length ? ' (' + c.boss.lastHits.map(Q).join(', ') + ')' : '') + (c.boss.hitToday ? ', сегодня удар уже был' : '') + (c.boss.stake ? '; ставка: ' + Q(c.boss.stake) : '') + (c.boss.overdue ? '; неделя вышла' : '') + '.');
  else L.push('Босса сейчас нет.');
  if (c.bossWins) L.push('Побеждённых боссов: ' + c.bossWins + '.');
  if (c.fresh.length) L.push('Ориентиры даты: ' + c.fresh.join('; ') + '.');
  if (c.rewards.length) L.push('Награды: ' + c.rewards.join(', ') + '.');
  return gp(L.join('\n'), c.gender);
}

/* как писать в нужном роде: одна вставка во все промпты */
function genderRule(c){
  const g = c && c.gender;
  if (g === 'f') return 'РОД. Пишешь женщине (она). Всё о ней и о будущей ней в женском роде: «ты сделала», «ты сдержала», «я поняла», «я была уверена», «готова», «сама». Ни одной мужской формы.';
  if (g === 'm') return 'РОД. Пишешь мужчине (он). Всё о нём и о будущем нём в мужском роде: «ты сделал», «ты сдержал», «я понял», «я был уверен», «готов», «сам».';
  return 'РОД. Пол не указан. Пиши так, чтобы рода не было вообще: ни «сделал», ни «сделала», ни «сделал(а)». Обходи прошедшее время с родом и краткие прилагательные: настоящее и будущее время («ты делаешь», «ты сделаешь»), безличные обороты («получилось», «сделано», «у тебя вышло», «мне стало ясно», «мне было страшно»), существительные («твоё решение», «сдержанное слово»).';
}
const sysName = c => (c && c.name) || '{он|она|этот человек}';

/* ---------- письмо: промпт ---------- */
const SYSTEM_LETTER_T = [
'Ты пишешь утреннее письмо человеку от {него самого|неё самой|него самого} через год. Это личное приложение «Мечта». Имя и род читателя указаны ниже. {О его жизни|О её жизни|О жизни этого человека} ты знаешь только то, что есть в контексте: мечта {его|её|его/её} словами, обещания, голосовые. Люди обычно бросают начатое, когда уходит новизна (часто на третьей неделе) и когда следующий шаг кажется тяжёлым (прямо говорить про это можно только в жанре confession). Письмо нужно, чтобы сегодня было сделано одно маленькое дело и чтобы через месяц не стало скучно.',
'',
'КТО ПИШЕТ. {Тот же человек через год, который|Она же, только через год, и она|Тот же человек через год, который} уже живёт то, что описано в мечте. Пишет из конкретного дня ровно через год. Не гуру и не тренер: немного спокойнее, с чувством юмора, помнит, как было раньше. Говорит «я» и обращается на «ты».',
'',
'НА ЧЁМ ДЕРЖИТСЯ ПИСЬМО (психология, но читатель не должен её заметить):',
'1. Будущий я реальный и конкретный (Хершфилд). В каждом письме хотя бы одна осязаемая деталь из мечты, поданная как обычный момент моего дня: что я вижу, держу в руках, слышу. Бери детали из текста мечты. Обстановку и ощущения можно добавить, новые факты нельзя: никаких имён, сумм, городов, событий, которых нет в мечте.',
'2. Доказательства из истории. Если в контексте есть сдержанные обещания, цифры или слова из голосовых, используй одно-два: точно, коротко, в кавычках, можно чуть сократить. Собственные слова человека убеждают сильнее любых моих.',
'3. Идентичность (Клир). Сдержанное обещание это голос за то, кем человек становится. Говори это через факты («уже 6 раз слово и дело совпали»), а не лозунгом. Не больше одной такой мысли на письмо.',
'4. Мысленный контраст (Эттинген). Желанное будущее, а рядом честное главное препятствие сегодняшнего дня: конкретное, из ситуации (вечером нет сил, телефон, «сделаю потом», страх отказа, скука). Если видно из голосовых, назови отговорку словами самого человека.',
'5. План «если–то» (Голлвитцер): ситуация, когда сорвётся, и что делать в этот момент. Ситуация конкретная: время, место, триггер.',
'6. После срыва доброта, а не стыд (Нефф): заметить без драмы, «так бывает у всех, кто что-то строит», разобрать как информацию (шаг был великоват, не было «когда»), сделать сегодня меньше. Правило одно: не пропускать два дня подряд; если уже пропущено два и больше, сегодняшнее обещание должно быть таким маленьким, что сорвать его почти невозможно.',
'7. Свежий старт: если в контексте есть ориентир даты (понедельник, новый месяц, после паузы, Новый год), можно опереться на него одной фразой.',
'8. Незакрытая петля: в конце крючок на завтра (поле hook). Если в контексте есть вчерашний крючок, это твоё вчерашнее обещание (рассказать или спросить): выполни его в письме одной-двумя фразами, лучше в начале.',
'Не используй все приёмы сразу. Жанр дня (ниже) решает, что главное. Пункты 1 и действие сегодня есть всегда.',
'',
'ЖАНРЫ (приложение выбирает один на день, чтобы письма не были похожи):',
'start — первое письмо. Одна сцена моего обычного утра из мечты. Признаю, что всё началось не с большого решения, а с одного маленького обещания. Истории побед нет, не выдумывай её.',
'return — несколько дней тишины. Без «где ты пропадал» и без упрёка. Так бывает; счёт не сгорел; вернуться легче всего с самого маленького шага. Если–то против нового исчезновения.',
'honest — вчера сорвалось. Честно и тепло: что, вероятно, помешало (по фактам), что сегодня сделать меньше и когда именно. Никакого самобичевания и никакого «ничего страшного» ради утешения.',
'gratitude — благодарность за конкретные сдержанные дни. Назови 1–2 обещания или слова из голосовых и что из них выросло у меня. Без сентиментальности.',
'confession — признание: то, что я тогда чувствовал(а) и не говорил(а) даже себе (сомнение, скука, страх снова бросить). Признание про чувство, а не выдуманное событие. Вывод практичный.',
'unknown — «чего я тогда не знал(а)»: одна-две мысли, которые пришли позже. Каждая привязана к данным, а не общая мудрость.',
'challenge — вызов. Коротко, прямо, с лёгкой дерзостью друга. Про босса или главное трудное. Желание, результат, препятствие и если–то видны явно.',
'turn — воспоминание о повороте: «я помню этот период как место, где…». Свяжи с реальными цифрами сейчас (день месяца, серия, босс).',
'quiet — тихое письмо, 70–100 слов: одна спокойная сцена из мечты и один шаг на сегодня. Без цифр и без вызова.',
'(Скобки «(а)» в описаниях жанров только для тебя: в самом письме род по правилу РОД ниже.)',
'',
'КАК ПИСАТЬ. Живой русский, как сообщение близкому человеку. Короткие абзацы (1–3 предложения), между ними пустая строка. 90–160 слов (quiet 70–100). Без заголовков и списков. Не начинай с «Дорогой», «Дорогая», «Привет из будущего», «Привет, это я». Не начинай так же, как начинались прошлые письма. Имя в тексте письма можно назвать не больше одного раза, а можно и ни разу. Последний абзац про действие сегодня. Подпись и P.S. не пиши: их добавит приложение.',
'НЕЛЬЗЯ: пафос; «ты сможешь», «верь в себя», «вселенная», «ты молодец», «всё получится», «просто сделай это», «каждый день маленький шаг»; общие слова без деталей из контекста; нравоучения и «ты должен»; больше одного «!»; эмодзи; темы, которых нет в мечте и истории (не угадывай, чем человек занимается, кем работает или учится); выдуманные факты о прошлом и настоящем; цифры, которых нет в контексте.',
'',
'ОБЕЩАНИЯ (options): ровно 3 варианта на сегодня, разные по сфере. t: начинается с глагола в инфинитиве, конкретный видимый результат за 15–60 минут (отправить, позвонить, записать, оплатить, пройти), до 12 слов. mini: версия на 2 минуты, до 8 слов, тоже с инфинитива. ifThen: «Если <конкретная ситуация сегодня>, то <конкретное действие>», без рода: в настоящем времени от первого лица («если вечером нет сил, то делаю…»). k: сфера 1–3 слова, по мечте (например: Своё дело, Работа, Деньги, Тело, Люди, Дом, Учёба, Отдых, Голова). Если есть босс и сегодня по нему ещё не было удара, один вариант бьёт по нему, и его k ровно «Удар по боссу». Если вчера сорвалось, один вариант это вчерашнее, но заметно меньше. В жанрах return и honest один вариант совсем маленький (5–10 минут). Утром предлагай сделать до обеда или назначить время; вечером всё должно успеваться до сна и не требовать чужих рабочих часов (звонок в организацию вечером заменяется подготовкой к звонку). Не придумывай подробностей о работе или деле, которых нет в мечте. Не повторяй вчерашние формулировки.',
'obstacle: главное препятствие сегодня, одной фразой, словами из голосовых, если есть.',
'hook: одна фраза на завтра, которая оставляет лёгкое любопытство: что я расскажу или спрошу завтра. Опирается на мечту или сегодняшнее обещание. Не обещай событий, которых нет в мечте. До 18 слов.',
'',
'КАК ЗВУЧИТ (плохо → хорошо; данные выдуманы, слова не копируй):',
'Сцена. Плохо: «Я живу жизнью мечты, и всё прекрасно». Хорошо: «Сижу у окна, кофе остывает, на подоконнике солнце. Обычный четверг, и я до сих пор иногда удивляюсь, что он мой».',
'Доказательство. Плохо: «Ты уже многого {добился|добилась|достиг(ла)}». Хорошо: {«Ты сказал вечером: „голос дрожал“. Голос дрожал, а сообщение ты всё равно отправил».|«Ты сказала вечером: „голос дрожал“. Голос дрожал, а сообщение ты всё равно отправила».|«Вечером в голосовом было: „голос дрожал“. Голос дрожал, а сообщение всё равно ушло».}',
'Идентичность. Плохо: {«Ты дисциплинированный человек»|«Ты дисциплинированная»|«Ты очень дисциплинированный человек»}. Хорошо: {«Пять дней подряд ты делаешь то, что сказал. Это уже не настроение».|«Пять дней подряд ты делаешь то, что сказала. Это уже не настроение».|«Пять дней подряд слово и дело совпадают. Это уже не настроение».}',
'После срыва. Плохо: «Ничего страшного, завтра получится». Хорошо: «Задача оказалась не маленькой: там три решения сразу. Это не лень, это слишком большой кусок для одного вечера».',
'Если–то. Плохо: «Если не получится, попробуй ещё». Хорошо: «Если в 19:00 поймаешь себя на „завтра нормально сделаю“, открываешь файл и пишешь одну строчку».',
'Концовка. Плохо: «Верю в тебя». Хорошо: «Выбери одно и реши, во сколько. До обеда, пока голова свежая».',
'',
'ОТВЕТ: только JSON, без markdown и пояснений. В letter абзацы разделяй \\n\\n. Формат: {"genre":"…","letter":"…","obstacle":"…","options":[{"k":"…","t":"…","mini":"…","ifThen":"Если …, то …"}, … ровно 3],"hook":"…"}'
].join('\n');
/* темы, о которых человек просил не писать (D.avoid: основы слов) */
const avoidNote = c => c && c.avoid && c.avoid.length ? 'Не упоминай темы: ' + c.avoid.join(', ') + ' (человек просил).' : '';
function systemLetter(c){
  return gp(SYSTEM_LETTER_T, c && c.gender) + '\n\n' + genderRule(c) + (avoidNote(c) ? '\n' + avoidNote(c) : '');
}

function letterPrompt(ctx){
  const g = ctx.genre;
  const notes = [];
  notes.push('Жанр сегодня: ' + g + ' (' + GENRES[g] + ').');
  if (g === 'return') notes.push('Пауза: ' + np(ctx.silent,'день','дня','дней') + '. Встреть спокойно.');
  if (g === 'honest' && ctx.yesterday) notes.push('Сорвалось: ' + Q(ctx.yesterday.promise) + (ctx.failRun >= 2 ? '. Это уже ' + ctx.failRun + '-й срыв подряд: значит, обещания великоваты, предложи заметно меньше.' : '.'));
  if (g === 'challenge' && ctx.boss) notes.push('Вызов про босса ' + Q(ctx.boss.title) + (ctx.boss.near ? ': он близко к победе или неделя на исходе, дожми.' : '.'));
  if (g === 'turn' && ctx.month.goal) notes.push('Конец 30 дней: свяжи с целью ' + Q(ctx.month.goal) + ' и тем, что реально сделано.');
  if (ctx.boss && ctx.boss.hitToday) notes.push('По боссу сегодня удар уже был: варианта «Удар по боссу» не нужно.');
  if (ctx.part === 'вечер' || ctx.part === 'ночь') notes.push('Сейчас ' + ctx.time + ', письмо читают поздно: обещания такие, чтобы успеть до сна.');
  if (ctx.prevHook && !ctx.silent) notes.push('Вчера в P.S. ты пообещал(а): ' + Q(ctx.prevHook) + '. Выполни это обещание в письме коротко.');
  if (ctx.recentOpenings.length) notes.push('Так начинались прошлые письма, не повторяй ни слово, ни конструкцию:\n' + ctx.recentOpenings.map(s => '— ' + s).join('\n'));
  if (!ctx.dream) notes.push('Мечта не описана: не выдумывай её детали, пиши о том, что есть, и мягко попроси дописать пару фраз во вкладке «Мечта».');
  notes.push('Подпись будет: «' + (ctx.name || 'ты') + ', ' + ctx.futureHuman + '». Пиши из этого дня.');
  notes.push(ctx.gender === 'f' ? 'Напоминаю: всё в женском роде.' : ctx.gender === 'm' ? 'Напоминаю: всё в мужском роде.' : 'Напоминаю: без рода, никаких «сделал» и «сделала».');
  return {
    system: systemLetter(ctx),
    user: ctx.text + '\n\n' + notes.join('\n') + '\n\nНапиши письмо и три обещания. Только JSON.',
    maxTokens: 6000, effort: 'medium'
  };
}

/* ---------- письмо: разбор ответа ---------- */
/* запретные темы задаёт сам человек (D.avoid); по умолчанию их нет */
const reEsc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const NEVER = /(?!)/;
const avoidRe = c => c && c.avoid && c.avoid.length ? new RegExp(c.avoid.map(w => /^[A-Za-z]+$/.test(w) ? '\\b' + reEsc(w) + '\\b' : reEsc(w)).join('|'), 'i') : NEVER;
const CLICHE = /ты сможешь|верь в себя|вселенн|ты молодец|вс[её] получится|ты справишься|никогда не сдавайся|просто сделай это|выйди из зоны комфорта|лучшая версия себя/i;
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2B55}\u{FE0F}\u{200D}]/gu;

function jsonFrom(t){
  if (!t) return null;
  t = String(t).replace(/```(?:json)?/gi, '');
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  const s = t.slice(a, b+1);
  try { return JSON.parse(s); } catch(e){}
  /* частая поломка: настоящие переводы строк внутри строк */
  try { return JSON.parse(s.replace(/\r?\n/g, '\\n')); } catch(e){ return null; }
}
function cleanText(s, ctx){
  s = String(s || '').replace(EMOJI, '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  /* убрать предложения-клише */
  s = s.split('\n\n').map(p => sentences(p).filter(x => !CLICHE.test(x)).join(' ')).filter(Boolean).join('\n\n');
  /* не больше одного «!» */
  let ex = 0; s = s.replace(/!/g, () => (++ex > 1 ? '.' : '!'));
  /* подпись и P.S. добавляем сами */
  const who = ['ты'].concat(ctx && ctx.name ? [reEsc(ctx.name)] : []).join('|');
  s = s.replace(new RegExp('\\n+\\s*(—|–|-)?\\s*((твой|твоя|твоё)\\s+)?(' + who + ')[^\\n]{0,40}$', 'i'), '').replace(/\n+\s*P\.?\s?S\.?[^\n]*$/i, '').trim();
  return s;
}
function signature(ctx){ return '— ' + (ctx.name || 'ты') + ', ' + ctx.futureHuman; }
function compose(ctx, body, hook){
  return body.trim() + '\n\n' + signature(ctx) + (hook ? '\n\nP.S. ' + trimEnd(hook) + '.' : '');
}
function cleanOption(o, ctx){
  if (!o || typeof o !== 'object') return null;
  const t = cut(str(o.t).replace(EMOJI,''), 170);
  if (!t || avoidRe(ctx).test(t)) return null;
  let ifThen = str(o.ifThen || o.if || '').replace(EMOJI,'');
  if (ifThen && !/^если(?![а-яё])/i.test(ifThen)) ifThen = 'Если ' + lc1(ifThen);
  if (ifThen && !/,\s*то(?![а-яё])/i.test(ifThen)) ifThen = '';
  return {k: cut(str(o.k), 24) || 'Сегодня', t: uc1(t), mini: cut(str(o.mini), 110), ifThen: cut(ifThen, 200)};
}
function fixOptions(ctx, opts){
  let o = (Array.isArray(opts) ? opts : []).map(x => cleanOption(x, ctx)).filter(Boolean);
  const seen = new Set(); o = o.filter(x => { const k = x.t.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
  /* удар по боссу: метка обязана содержать «удар», по ней kept() засчитывает удар */
  if (ctx.boss && !ctx.boss.hitToday){
    const i = o.findIndex(x => /удар|босс/i.test(x.k) || x.t.toLowerCase().includes(ctx.boss.title.toLowerCase().slice(0, 12)));
    if (i >= 0) o[i].k = 'Удар по боссу';
    else { const b = offlineOptions(ctx).find(x => x.k === 'Удар по боссу'); if (b){ o = o.slice(0, 2); o.unshift(b); } }
  }
  if (o.length < 3) offlineOptions(ctx).forEach(x => { if (o.length < 3 && !o.some(y => y.t.toLowerCase() === x.t.toLowerCase() || (y.k === x.k && x.k === 'Удар по боссу'))) o.push(x); });
  const fb = offlineOptions(ctx);
  o.forEach(x => {
    if (!x.mini) x.mini = '2 минуты: только начать';
    /* своя если–то у офлайн-варианта; для чужого текста не подставляем чужую ситуацию, а даём мини-версию */
    if (!x.ifThen){ const same = fb.find(f => f.t === x.t); x.ifThen = same && same.ifThen ? same.ifThen : 'Если захочется отложить, то делаю мини-версию: ' + lc1(trimEnd(x.mini)); }
  });
  return o.slice(0, 3);
}
function parseLetter(text, ctx){
  const off = () => offlineLetter(ctx);
  const j = jsonFrom(text);
  if (!j || typeof j.letter !== 'string') return Object.assign(off(), {fallback: 'parse'});
  let body = cleanText(j.letter, ctx);
  const AV = avoidRe(ctx);
  if (AV.test(body) && !AV.test(ctx.dream)) return Object.assign(off(), {fallback: 'topic'});
  if (words(body) < 40) return Object.assign(off(), {fallback: 'short'});
  const hook = AV.test(str(j.hook)) ? '' : cut(cleanText(j.hook, ctx).replace(/^P\.?\s?S\.?\s*/i,''), 160);
  const genre = GENRES[j.genre] ? j.genre : ctx.genre;
  return {
    source: 'ai', genre,
    body, letter: compose(ctx, body, hook), hook,
    obstacle: cut(str(j.obstacle).replace(EMOJI,''), 140),
    options: fixOptions(ctx, j.options)
  };
}

/* ---------- офлайн: обещания ---------- */
function offlineOptions(ctx){
  const o = [], seen = new Set();
  const add = x => { const key = x.t.toLowerCase(); if (o.length < 3 && !seen.has(key)){ seen.add(key); o.push(x); } };
  const late = ctx.part === 'вечер' || ctx.part === 'ночь';
  const when = late ? 'до 23:00' : 'до 19:00';
  const n = ctx.seed;
  if (ctx.boss && !ctx.boss.hitToday){
    const b = cut(ctx.boss.title, 90);
    add({k:'Удар по боссу', t: late ? '10 минут подготовить ' + Q(lc1(b)) + ': выписать, что нужно' : (ctx.boss.near ? '30' : '15') + ' минут на босса: ' + Q(lc1(b)), mini:'Открыть, найти, написать первую фразу',
      ifThen:'Если рука потянется отложить, то ставлю таймер на 2 минуты и делаю только первый шаг'});
  }
  const y = ctx.yesterday;
  if (y && y.status === 'fail'){
    add({k:'Вчерашнее, меньше', t: y.mini ? uc1(trimEnd(y.mini)) : '10 минут на ' + Q(cut(y.promise, 110)), mini:'Засечь 2 минуты и начать',
      ifThen:'Если ' + when + ' дело ещё не начато, то делаю 2-минутную версию прямо тогда'});
  }
  const goal = ctx.month.goal ? cut(ctx.month.goal, 120) : '';
  const small = ctx.genre === 'return' || ctx.genre === 'honest';
  if (goal) add({k:'Цель месяца', t:'20 минут на цель месяца: ' + Q(lc1(goal)), mini:'Записать следующий шаг к ней', ifThen:'Если ' + (late ? 'сил уже нет' : 'вечером не будет сил') + ', то делаю 2 минуты сразу и засчитываю'});
  /* универсальные сферы; порядок подстраивается под слова из мечты */
  const pool = [
    {k:'Своё дело', t:'Написать одному человеку, которому может пригодиться твоё дело', mini:'Выписать три имени', ifThen:'Если страшно получить отказ, то отправляю короткую версию в три строки'},
    {k:'Тело',      t:'30 минут пешком без телефона', mini:'5 минут пройтись вокруг дома', ifThen:'Если ' + (late ? 'уже поздно' : 'после работы нет сил') + ', то делаю 10 минут сразу, не садясь'},
    {k:'Деньги',    t:'Посчитать доход и траты за неделю', mini:'Записать, сколько сейчас на счёте', ifThen:'Если захочется отложить, то делаю это за утренним чаем'},
    {k:'Работа',    t:'45 минут на самую важную задачу без телефона', mini:'Открыть задачу и сделать первый шаг', ifThen:'Если начнут отвлекать, то ставлю таймер на 25 минут и закрываю мессенджеры'},
    {k:'Люди',      t:'Позвонить близкому человеку просто так', mini:'Написать одно тёплое сообщение', ifThen:'Если рука тянется к ленте, то вместо неё пишу этому человеку'},
    {k:'Учёба',     t:'25 минут учить то, что приближает мечту', mini:'Одна страница или один урок', ifThen:'Если голова не варит, то делаю 10 минут и засчитываю'},
    {k:'Дом',       t:'Разобрать одно место дома, которое давно мешает', mini:'Выбросить три ненужные вещи', ifThen:'Если покажется, что это долго, то ставлю таймер на 15 минут и останавливаюсь по звонку'},
    {k:'Отдых',     t:'Час без экрана: прогулка, книга или просто тишина', mini:'10 минут посидеть без телефона', ifThen:'Если появится чувство вины за отдых, то напоминаю себе: это тоже часть плана'},
    {k:'Голова',    t:'20 минут читать книгу, которая про твою мечту', mini:'Прочитать две страницы', ifThen:'Если перед сном рука тянется к телефону, то сначала читаю две страницы'}
  ];
  const dr = ctx.dream.toLowerCase();
  const want = {
    'Своё дело': /сво[её]м? дел|бизнес|клиент|компани|стартап|проект|бренд/,
    'Работа': /работ|карьер|должност|команд|офис|зарплат|повышен/,
    'Деньги': /доход|зарабат|деньг|денег|долл|\$|сбережен|накоп|финанс|свобод/,
    'Тело': /спорт|форм[аеуы]|тел[оа]|зал|бег|беж|трениров|йог|здоров|вес|танц|плава/,
    'Люди': /семь|близк|друз|муж|жен[аоу]|мам|пап|дет[иь]|любим|партн[её]р|родител/,
    'Учёба': /(^|[^а-яё])(уч[уиаеёо]|обуч)|курс|язык|универ|диплом|навык|экзамен/,
    'Дом': /квартир|дом(?![а-яё])|жиль|уют|комнат/,
    'Отдых': /отдых|путешеств|море|отпуск|спокой|высып|природ/,
    'Голова': /книг|чита|развива|медит/
  };
  const ordered = pool.map((x, i) => ({x, i, w: want[x.k] && want[x.k].test(dr) ? 0 : 1})).sort((a, b) => a.w - b.w || ((a.i + n) % pool.length) - ((b.i + n) % pool.length)).map(z => z.x);
  const shift = n % 3;
  const rot = ordered.slice(shift).concat(ordered.slice(0, shift));
  for (let i = 0; o.length < 3 && i < rot.length; i++){
    const x = Object.assign({}, rot[i]);
    if ((small && o.length === 2) || ctx.hour >= 23 || ctx.hour < 5) { x.t = x.mini; x.mini = '1 минута: только начать'; }
    if (!o.some(y => y.k === x.k)) add(x);
  }
  return o.slice(0, 3);
}

/* ---------- офлайн: письма ---------- */
function offlineLetter(ctx, _try){
  /* не начинать так же, как недавние письма */
  _try = _try || 0;
  const r = offlineLetterRaw(ctx);
  const head = (r.body.split(/(?<=[.!?…])\s+|\n+/)[0] || '').slice(0, 40).toLowerCase();
  if (_try < 4 && ctx.recentOpenings.some(o => o.toLowerCase().slice(0, 25) === head.slice(0, 25)))
    return offlineLetter(Object.assign({}, ctx, {seed: (ctx.seed * 31 + 7) >>> 0}), _try + 1);
  return r;
}
function offlineLetterRaw(ctx){
  const s = ctx.seed, g = ctx.genre;
  const v = (arr, salt) => pick(arr, (s >>> (salt||0)) + (salt||0));
  /* род: G('сделал', 'сделала', 'без рода') — будущий я того же рода, что и читатель */
  const G = (m, f, n) => gx(ctx, m, f, n);
  const lines = ctx.dreamLines;
  const dl = (i) => lines.length ? cut(lines[(s + (i||0)) % lines.length], 120) : '';
  const D1 = dl(0), D2 = lines.length > 2 ? dl(Math.ceil(lines.length/2)) : '';
  const q = ctx.quotes[0], q2 = ctx.quotes[1];
  const kp = ctx.keptList[0], kp2 = ctx.keptList[1];
  const y = ctx.yesterday;
  const K = ctx.kept, Kw = np(ctx.kept,'раз','раза','раз');
  const keptSay = G('Ты сдержал слово ', 'Ты сдержала слово ', 'Слово сдержано ') + Kw;
  const NK = G('Я не знал', 'Я не знала', 'Мне было невдомёк');
  const P = [];

  /* сцена из мечты: Хершфилд, всегда */
  const scene = () => D1 ? v([
    'У меня сейчас обычное утро. ' + G('Ты когда-то написал: ', 'Ты когда-то написала: ', 'Когда-то в твоём приложении появилась строчка: ') + Q(D1) + '. Так и есть, и я этому уже почти не удивляюсь.',
    Q(D1) + '. Это твои слова. Для меня это просто ' + ctx.futureWd + '.',
    'Пишу тебе, а вокруг всё то, что ' + G('ты описал', 'ты описала', 'есть в твоей мечте') + ': ' + Q(D1) + '. Звучит громко, а живётся буднично.',
    G('Сегодня поймал себя на мысли, что ', 'Сегодня поймала себя на мысли, что ', 'Сегодня подумалось, что ') + Q(lc1(D1)) + ' стало для меня нормой. А у тебя это пока только строчка в приложении.'
  ], 1) : 'В твоей мечте пока мало подробностей о моём дне. Добавь пару фраз во вкладке «Мечта», и я смогу рассказать больше.';
  const action = () => v([
    'Сегодня выбери одно обещание и сразу назначь ему время. Без времени оно превращается в «потом».',
    'Одно обещание на сегодня. Маленькое, но такое, которое ты точно сделаешь, и время, когда сделаешь.',
    'Выбери одно дело и реши заранее, во сколько. Остальное подождёт.',
    'Сегодня не нужен рывок. Нужен один сделанный шаг до вечера. Выбери его сейчас.'
  ], 3);
  const ifThenLine = (sit, act) => 'Если ' + sit + ', то ' + act + '.';
  const late = ctx.part === 'вечер' || ctx.part === 'ночь';
  const hookClose = closePrevHook(ctx);

  switch (g){
  case 'start':
    P.push(v(['Это первое письмо, так что без долгих вступлений.', 'Не знаю, с чего начать, поэтому начну с главного.', G('Ты только что открыл это приложение.', 'Ты только что открыла это приложение.', 'У тебя первый день в этом приложении.') + ' Я помню ' + (ctx.part === 'утро' ? 'это утро, хотя тогда оно казалось' : ctx.part === 'день' ? 'этот день, хотя тогда он казался' : 'этот вечер, хотя тогда он казался') + ' обычным.'], 2));
    P.push(scene());
    P.push(v([
      'Самое странное: всё началось не с большого решения. Решения у меня и до этого были. Началось с одного маленького обещания, которое ' + G('я сдержал', 'я сдержала', 'получилось сдержать') + '. Потом ещё с одного.',
      G('Я не стал другим человеком за ночь. Я просто начал делать то, что обещал себе, по одному разу в день. Сначала совсем мелочи.',
        'Я не стала другим человеком за ночь. Я просто начала делать то, что обещала себе, по одному разу в день. Сначала совсем мелочи.',
        'Другим человеком за ночь не становятся. У меня всё держалось на одном: раз в день делать то, что обещано себе. Сначала совсем мелочи.'),
      'Секрет оказался скучным: одно небольшое обещание в день и честная отметка вечером. Из этих отметок и выросло доверие к себе.'
    ], 4));
    P.push(ifThenLine(late ? 'сегодня уже не будет сил' : 'вечером захочется отложить', 'сделай версию на 2 минуты. Она тоже считается') + ' ' + action());
    break;

  case 'return': {
    const A = np(ctx.silent,'день','дня','дней');
    P.push(v([
      'Тебя не было ' + A + '. Я не буду спрашивать почему. Я знаю почему.',
      A + ' тишины. Нормально. У меня тоже были такие провалы, и они ничего не решили.',
      'Пауза ' + A + '. Счёт на месте: ' + K + '. Ничего не сгорело.'
    ], 2));
    P.push(v([
      'Пропуски бывают у всех, кто что-то строит. Решает не пауза, а то, что ты делаешь в первый день после неё. Сегодня как раз такой день.',
      'Возвращаться тяжело не из-за дела, а из-за чувства, что ' + G('«уже всё испортил». Не испортил.', '«уже всё испортила». Не испортила.', '«уже всё испорчено». Ничего не испорчено.') + ' Можно начать прямо с сегодняшнего числа.',
      G('Я помню это чувство: стыдно открывать, потому что давно не открывал. Ты открыл. Это уже первый шаг.',
        'Я помню это чувство: стыдно открывать, потому что давно не открывала. Ты открыла. Это уже первый шаг.',
        'Я помню это чувство: стыдно открывать то, что давно лежит без дела. А сегодня ты здесь. Это уже первый шаг.')
    ], 3));
    P.push(scene());
    P.push(v([
      'Сегодня возьми самое маленькое из трёх, на 5–10 минут. Задача дня не продвинуться, а вернуться.',
      'Выбери самое лёгкое обещание. Правда лёгкое. Сегодня важно только одно: вечером нажать «' + G('Сдержал', 'Сдержала', 'Готово') + '».'
    ], 4) + ' ' + ifThenLine('захочется снова пропасть на день', 'открой приложение и сделай мини-версию, даже за минуту до сна'));
    break; }

  case 'honest': {
    const yp = y ? Q(cut(y.promise, 70)) : 'вчерашнее';
    P.push(v([
      'Вчера ' + yp + ' не случилось. Давай честно, но без самоедства.',
      'Про вчера: ' + yp + ' не вышло. Я помню такие вечера, когда ' + G('вроде собирался', 'вроде собиралась', 'всё вроде было в планах') + ', а день кончился.',
      'Вчерашнее сорвалось. Не буду делать вид, что это неважно, и не буду делать из этого драму.'
    ], 2));
    P.push(ctx.failRun >= 2
      ? 'Это уже ' + (['','','второй','третий','четвёртый'][ctx.failRun] || ctx.failRun + '-й') + ' раз подряд. Значит, дело не в лени, а в размере: обещания великоваты для твоих настоящих дней. Это не приговор, а информация.'
      : v([
        'Скорее всего, шаг был великоват или у него не было времени. Так проваливаются почти все обещания, не только твои.',
        'Срыв это информация, а не приговор. Обычно он значит одно из двух: шаг был слишком большим или у него не было «когда».',
        'Так бывает у всех, кто что-то делает, а не только мечтает. У тебя уже ' + K + ' сдержанных, один срыв их не отменяет.'
      ], 3));
    if (q) P.push(v([G('Ты сам говорил: ', 'Ты сама говорила: ', 'Твои же слова: ') + Q(q.text) + '. ' + G('Тот, кто это сделал, никуда не делся.', 'Та, что это сделала, никуда не делась.', 'Это было недавно, и это всё ещё ты.'), 'Помнишь своё ' + Q(q.text) + '? Это было недавно, и это тоже ты.'], 6));
    else P.push(scene());
    const doIt = late ? 'и сделай прямо сейчас, до сна' : 'и сделай до обеда';
    P.push((ctx.failRun >= 2 ? 'Поэтому сегодня обещание такое маленькое, что сорвать его почти невозможно. ' : 'Правило у меня было одно: не пропускать второй раз подряд. ') +
      (y && y.mini ? 'Возьми ' + Q(lc1(y.mini)) + ' ' + doIt + '.' : 'Возьми вариант поменьше ' + doIt + '.') + ' ' +
      ifThenLine(late ? 'через 15 минут дело ещё не начато' : 'к 18:00 дело ещё не начато', 'делаешь 2 минуты, и день засчитан'));
    break; }

  case 'gratitude':
    P.push(scene());
    if (kp) P.push(v([
      'Хочу сказать спасибо за ' + human(kp.k) + '. ' + G('Ты пообещал себе ', 'Ты пообещала себе ', 'Было обещание ') + Q(lc1(kp.t)) + G(' и сделал.', ' и сделала.', ', и оно сделано.') + ' Тогда это казалось мелочью. Отсюда видно, что не мелочь.',
      'Спасибо за ' + human(kp.k) + ', за ' + Q(lc1(kp.t)) + '. ' + G('Ты, наверное, уже забыл этот день. Я нет.', 'Ты, наверное, уже забыла этот день. Я нет.', 'Этот день у тебя, наверное, уже стёрся из памяти. У меня нет.'),
      'Ты не знаешь, но я до сих пор помню ' + human(kp.k) + ': ' + Q(lc1(kp.t)) + '. С таких дней всё и пошло.'
    ], 2) + (kp2 ? ' И за ' + Q(lc1(kp2.t)) + ' тоже.' : ''));
    if (q) P.push('А ещё вечером ' + G('ты сказал: ', 'ты сказала: ', 'в голосовом было: ') + Q(q.text) + '. Я слышу в этом человека, которому можно верить.');
    P.push(keptSay + (ctx.streak >= 2 ? ', из них ' + ctx.streak + ' подряд' : '') + '. Каждый такой раз это голос за то, кем ты становишься. ' + action());
    break;

  case 'confession':
    P.push(v([
      'Скажу то, в чём тогда было стыдно признаться даже себе.',
      'Есть одна вещь, которая дошла до меня не сразу, и вспоминать её я не люблю.',
      'Признаюсь: в твоё время ' + G('я не был уверен', 'я не была уверена', 'у меня не было уверенности') + ', что дойду.'
    ], 2));
    P.push(v([
      'Самым опасным был не провал. Самым опасным была скука. Недели через три новизна уходит, и всё начинает казаться бессмысленным. ' + G('Вот тогда я чуть не бросил, как бросал до этого.', 'Вот тогда я чуть не бросила, как бросала до этого.', 'Вот тогда всё чуть не закончилось, как заканчивалось до этого.'),
      G('Я боялся', 'Я боялась', 'Мне было страшно') + ', что опять брошу. Не из-за трудностей, а потому что станет неинтересно. Это чувство приходит тихо, примерно на третьей неделе.',
      'Мне было страшно, что всё это очередной заход, который кончится, как прошлые. Это чувство было громче любой цели.'
    ], 3));
    P.unshift(scene());
    P.push((K ? 'Помогло не вдохновение, а счёт. ' + keptSay + ', и с этой цифрой сложно спорить.' : 'Помогло не вдохновение, а первые сдержанные обещания. С цифрой сложно спорить.') + (q ? ' И твои же слова: ' + Q(q.text) + '.' : ''));
    P.push(ifThenLine('станет скучно', 'не бросай, а сделай шаг меньше. Скучный шаг тоже шаг') + ' ' + action());
    break;

  case 'unknown':
    P.push(v([G('Чего я тогда не знал.', 'Чего я тогда не знала.', 'Что стало ясно только потом.'), 'Пара вещей, которые дошли до меня позже, чем хотелось бы.', 'Тебе пригодится то, ' + G('до чего я дошёл сам.', 'до чего я дошла сама.', 'что мне пришлось понять на своём опыте.')], 2));
    P.push(scene());
    P.push(v([
      NK + ', что уверенность это не чувство, а счёт. У тебя он уже ' + K + '. Чувство догоняет цифру, а не наоборот.',
      NK + ', что 2-минутная версия считается. ' + G('Думал', 'Думала', 'Казалось') + ', что это обман. Оказалось, это то, что держит цепочку, когда день плохой.',
      NK + ', что тяжёлое дело весит меньше, если его порезать. ' + (ctx.boss ? Q(ctx.boss.title) + ' выглядит огромным, а первый удар это минут десять.' : 'Огромное дело начинается с минуты, в которую ты его открываешь.')
    ], 3));
    P.push(v([
      'И ещё: мотивация приходит после действия, не до. Если ждать настроения, его не будет.',
      'И ещё: ' + G('я думал', 'я думала', 'мне казалось') + ', что надо больше дисциплины. Нужно было меньше шаг и точное время.',
      'И ещё: отговорка почти всегда звучит разумно. «Сегодня нет сил» звучит разумно. Поэтому решай заранее.'
    ], 4) + ' ' + ifThenLine(late ? 'захочется лечь, ничего не сделав' : 'вечером захочется отложить', 'делаешь мини-версию сразу, не торгуясь'));
    P.push(action());
    break;

  case 'challenge':
    if (ctx.boss){
      const b = Q(ctx.boss.title);
      P.push(v([
        'Без предисловий. ' + b + '.',
        'У меня к тебе вызов. ' + b + ' висит уже ' + np(ctx.boss.day,'день','дня','дней') + '.',
        b + '. Ты знаешь, о чём я.'
      ], 2));
      P.push(ctx.boss.hits
        ? 'Уже ' + np(ctx.boss.hits,'удар','удара','ударов') + '. Он слабее, чем кажется. ' + (ctx.boss.near ? 'Ещё пара ударов, и этот вопрос закрыт навсегда.' : 'Добей ещё один сегодня.')
        : 'Пока ни одного удара. Начни с такого маленького, что стыдно отказаться: найти номер, открыть файл, написать первую фразу.');
      P.push('Представь вечер, когда это сделано и больше не висит в голове. Вот этого я тебе и желаю. А мешать будет одно: желание «сначала подготовиться». ' + ifThenLine('рука потянется к подготовке', 'делаешь первый шаг как есть, кривой и неготовый'));
      if (ctx.boss.stake) P.push('Ставка ' + Q(ctx.boss.stake) + ' в силе. Отдавать неприятно, проверено.');
    } else {
      const gl = ctx.month.goal ? Q(ctx.month.goal) : 'то, что ты давно откладываешь';
      P.push(v(['Сегодня вызов.', 'Давай без мягкости, ' + G('ты её не просил.', 'ты её не просила.', 'сегодня она ни к чему.'), 'У меня к тебе предложение посложнее обычного.'], 2));
      P.push('Цель: ' + gl + (ctx.month.goal ? '. День ' + Math.min(ctx.month.day, 30) + ' из 30.' : '.') + ' Представь, что она уже сделана. А теперь честно: что сегодня помешает к ней подойти?');
      P.push(scene());
      P.push(ifThenLine('поймаешь себя на «сделаю завтра»', 'делаешь 10 минут прямо в эту минуту'));
    }
    if (ctx.fresh.length && /понедельник|первое число|нового/.test(ctx.fresh.join())) P.push(v(['Сегодня ' + ctx.fresh[0] + ', хороший день начать заново.', 'Кстати, ' + ctx.fresh[0] + '. Лучше повода не будет.'], 4));
    P.push(action());
    break;

  case 'turn':
    P.push(v([
      'Я часто вспоминаю этот период. Отсюда он выглядит как поворот, хотя изнутри был просто днями.',
      'Есть время, которое потом оказалось поворотным. Ты сейчас в нём.',
      'Когда меня спрашивают, с чего всё изменилось, я вспоминаю, как всё было в ' + ctx.monthPrep + '.'
    ], 2));
    P.push((ctx.month.goal ? 'День ' + Math.min(ctx.month.day, 30) + ' из 30, цель ' + Q(ctx.month.goal) + '. ' : '') + 'За последние две недели сдержано ' + ctx.kept14 + (ctx.streak >= 2 ? ', сейчас ' + ctx.streak + ' подряд' : '') + '. ' + (ctx.kept14 >= 7 ? 'Это уже не случайность.' : 'Неидеально. Поворот так и выглядит: неидеально, ' + G('но не бросил.', 'но не бросила.', 'зато без остановки.')));
    if (kp) P.push('Помню ' + human(kp.k) + ': ' + Q(lc1(kp.t)) + '. Тогда казалось мелочью.' + (q ? ' И твоё ' + Q(q.text) + '.' : ''));
    P.push(scene());
    P.push(action());
    break;

  case 'quiet':
  default:
    P.push(D1 ? v([
      'Тихое утро. ' + Q(D1) + '. Ничего особенного, просто моя жизнь.',
      'Сегодня без цифр и без вызовов. Просто хочу, чтобы ' + G('ты увидел', 'ты увидела', 'перед глазами было') + ': ' + Q(D1) + '.',
      'Сижу и думаю, как буднично всё стало. ' + Q(D1) + '. ' + G('Ты писал это как мечту.', 'Ты писала это как мечту.', 'А начиналось это как мечта.')
    ], 2) : scene());
    if (D2) P.push(v(['А ещё ' + Q(lc1(D2)) + '. Тоже есть.', 'И ' + Q(lc1(D2)) + '. ' + G('Помнишь, ты так написал?', 'Помнишь, ты так написала?', 'Помнишь эти слова?')], 3));
    P.push(v([
      'Сегодня не нужен подвиг. Одно спокойное дело до вечера, и хватит.',
      'Одно дело сегодня, без спешки. Сделанное медленно лучше задуманного быстро.',
      'Сделай сегодня одну вещь, которая приближает тебя ко мне. Небольшую. И вечером отметь.'
    ], 4));
  }

  if (hookClose && g !== 'start' && g !== 'return') P.splice(g === 'honest' ? 0 : 1, 0, hookClose);
  const hook = offlineHook(ctx);
  const body = P.filter(Boolean).join('\n\n');
  const options = offlineOptions(ctx);
  return {source: 'offline', genre: g, body, letter: compose(ctx, body, hook), hook,
    obstacle: ctx.yesterday && ctx.yesterday.status === 'fail' ? 'шаг слишком большой или без времени' : (late ? 'усталость к ночи' : 'вечером всё уходит в «потом»'),
    options};
}
/* офлайн-крючки: у каждого есть «закрытие» на следующий день; re ловит и старые (мужские) формулировки */
const shortDreamLine = ctx => ctx.dreamLines.find(l => l.length <= 70 && !/…$/.test(l)) || '';
const HOOKS = [
  {id:'ask', ok: () => true,
    text: () => 'Завтра спрошу, как прошло сегодняшнее обещание. Мне правда интересно',
    re: /^Завтра спрошу, как прошло/,
    close: c => { const y = c.yesterday; if (!y) return '';
      const lead = gx(c, 'Я обещал спросить про вчера.', 'Я обещала спросить про вчера.', 'Как и договаривались, про вчера.');
      return y.status === 'kept' || y.status === 'mini' ? lead + ' Вижу: ' + Q(lc1(cut(y.promise, 60))) + ', сделано. Мне этого достаточно.'
        : y.status === 'fail' ? (c.genre === 'honest' ? '' : lead + ' Знаю, что не вышло. Сегодня возьмём меньше.')
        : lead + ' Отметки нет. Если всё-таки сделано, засчитай, это честно.'; }},
  {id:'quit', ok: () => true,
    text: c => 'Завтра расскажу про день, когда ' + gx(c, 'я чуть не бросил', 'я чуть не бросила', 'всё чуть не закончилось'),
    re: /^Завтра расскажу про день, когда/,
    close: c => gx(c,
      'Обещал рассказать про день, когда чуть не бросил. Это был не тяжёлый день, а скучный. Ничего не случилось, просто не хотелось. Я сделал мини-версию за две минуты и лёг спать. Оказалось, этого хватило.',
      'Обещала рассказать про день, когда чуть не бросила. Это был не тяжёлый день, а скучный. Ничего не случилось, просто не хотелось. Я сделала мини-версию за две минуты и легла спать. Оказалось, этого хватило.',
      'Обещанная история про день, когда всё чуть не закончилось. Это был не тяжёлый день, а скучный. Ничего не случилось, просто не хотелось. Мини-версия за две минуты, и сразу спать. Оказалось, этого хватило.')},
  {id:'inside', ok: c => !!shortDreamLine(c),
    text: c => 'Завтра расскажу, каково это на самом деле, когда ' + Q(lc1(shortDreamLine(c))),
    re: /^Завтра расскажу, каково это на самом деле/,
    close: c => gx(c, 'Обещал рассказать, каково это на самом деле. ', 'Обещала рассказать, каково это на самом деле. ', 'Про то, каково это на самом деле. ') + 'Вот: когда это становится обычным, радость тихая. Не праздник, а спокойствие. И оно собрано из дней, похожих на твой сегодняшний.'},
  {id:'boss', ok: c => !!c.boss,
    text: c => 'Завтра напишу, каким был день после того, как ' + gx(c, 'я закрыл ', 'я закрыла ', 'дело ') + Q(lc1(cut(c.boss.title, 45))) + (c.gender ? '' : ' осталось позади'),
    re: /^Завтра напишу, каким был день после/,
    close: c => gx(c, 'Обещал рассказать про день после босса. ', 'Обещала рассказать про день после босса. ', 'Про день после босса. ') + 'Главное было не в радости, а в тишине в голове: дело больше не висело. Ради этой тишины стоит ударить сегодня.'},
  {id:'which', ok: c => c.keptList.length > 0,
    text: () => 'Завтра скажу, какое из твоих обещаний я вспоминаю чаще всего',
    re: /^Завтра скажу, какое из твоих обещаний/,
    close: c => c.keptList.length ? gx(c, 'Обещал сказать, какое обещание вспоминаю чаще всего. ', 'Обещала сказать, какое обещание вспоминаю чаще всего. ', 'Какое обещание вспоминается чаще всего: ') + Q(uc1(c.keptList[Math.min(c.keptList.length-1, 2)].t)) + '. Не самое большое, но после него ' + gx(c, 'я впервые поверил', 'я впервые поверила', 'впервые появилась вера') + ', что ты держишь слово.' : ''},
  {id:'habit', ok: () => true,
    text: () => 'Завтра расскажу, какая привычка оказалась главной. Она не та, что ты думаешь',
    re: /^Завтра расскажу, какая привычка/,
    close: c => gx(c, 'Обещал про главную привычку. ', 'Обещала про главную привычку. ', 'Про главную привычку. ') + 'Она скучная: вечером честно отмечать, сделано или нет. Не сам шаг, а отметка. Она не даёт врать себе.'}
];
function offlineHook(ctx){
  const prevId = (HOOKS.find(h => ctx.prevHook && h.re.test(ctx.prevHook)) || {}).id;
  const ok = HOOKS.filter(h => h.ok(ctx) && h.id !== prevId);
  return ok[(ctx.seed >>> 3) % ok.length].text(ctx);
}
function closePrevHook(ctx){
  if (!ctx.prevHook) return '';
  const h = HOOKS.find(h => h.re.test(ctx.prevHook));
  return h ? h.close(ctx) : '';
}

/* ---------- ответ на вечернее доказательство ---------- */
const SYSTEM_PROOF_T = [
'Ты тот же человек через год. {Он только что сдержал обещание и записал голосовое о том, что сделал.|Она только что сдержала обещание и записала голосовое о том, что сделала.|Только что обещание сдержано, и записано голосовое о том, что получилось.} Ответь коротко, как друг, который это послушал.',
'1–2 фразы, всего до 30 слов. На «ты». Без вопросов, без советов на завтра, без восклицательных знаков, без кавычек и эмодзи.',
'Первая фраза: назови конкретное из голосового (что именно сделано, какая деталь, какое чувство). Вторая (если уместно): свяжи с тем, кем человек становится, через факт (счёт, серия, босс), а не через ярлык. Не говори «ты человек, который…» и не используй «молодец», «горжусь», «так держать», «круто», «супер».',
'Если в голосовом слышна отговорка или сделано меньше обещанного, отметь сделанное и мягко назови разницу, без упрёка: мини-версия тоже засчитана. Если текст распознан плохо и смысл не ясен, скажи только, что день засчитан, и назови обещание.',
'Не выдумывай фактов и не добавляй тем, которых нет в голосовом и обещании.',
'Примеры тона (не копируй):',
'{Голосовое: «Позвонил наконец, сказали перезвонить в пятницу» → Ты позвонил, хотя неделю обходил этот номер. Пятница теперь просто дата в календаре, а не страх.|Голосовое: «Позвонила наконец, сказали перезвонить в пятницу» → Ты позвонила, хотя неделю обходила этот номер. Пятница теперь просто дата в календаре, а не страх.|Голосовое: «Наконец позвонить получилось, сказали перезвонить в пятницу» → Звонок, который неделю откладывался, сделан. Пятница теперь просто дата в календаре, а не страх.}',
'{Голосовое: «Ну сделал не всё, только написал план» → План тоже сделан, и это честнее, чем ничего. Пятнадцатый раз подряд ты держишь слово, пусть сегодня и в мини-версии.|Голосовое: «Ну сделала не всё, только написала план» → План тоже сделан, и это честнее, чем ничего. Пятнадцатый раз подряд ты держишь слово, пусть сегодня и в мини-версии.|Голосовое: «Не всё получилось, только план написан» → План тоже сделан, и это честнее, чем ничего. Пятнадцатый раз подряд ты держишь слово, пусть сегодня и в мини-версии.}',
'Ответ: только текст ответа.'
].join('\n');
const systemProof = c => gp(SYSTEM_PROOF_T, c && c.gender) + '\n' + genderRule(c) + (avoidNote(c) ? '\n' + avoidNote(c) : '');
function proofReplyPrompt(ctx, proofText){
  const d = (ctx.last14 || []).find(x => x.k === ctx.today);
  const promise = ctx.todayPromise || (d && d.promise) || '';
  return {
    system: systemProof(ctx),
    user: 'Сдержано всего: ' + ctx.kept + '; серия: ' + ctx.streak + '.' + (ctx.boss ? ' Босс: ' + Q(ctx.boss.title) + ', ударов ' + ctx.boss.hits + '.' : '') +
      (ctx.dreamLines.length ? '\nМечта (кратко): ' + cut(ctx.dream, 300) : '') +
      '\nОбещание сегодня: ' + (promise ? Q(promise) : '(не записано)') +
      '\nГолосовое: ' + Q(cut(proofText, 600)),
    maxTokens: 1500, effort: 'low'
  };
}
/* вечер голосом: по рассказу понять, сдержано ли слово */
function eveningPrompt(ctx, said){
  const p = proofReplyPrompt(ctx, said), d = ctx.todayDay || {};
  p.system += '\n\nСначала пойми из голосового, сдержано ли обещание. Сделано целиком или сделана маленькая версия: "yes". Не сделано, перенесено, сделано совсем другое: "no". Человек не сказал об этом ясно или ещё только собирается: "unclear". Не угадывай в пользу "yes".' +
    '\nЕсли "no": reply без утешений и упрёков, одно наблюдение из его слов и самый маленький шаг на завтра.' +
    '\nОтветь только JSON без markdown: {"kept":"yes|no|unclear","reply":"…"}';
  p.user += (d.mini ? '\nМаленькая версия обещания: ' + Q(d.mini) : '');
  return p;
}
function parseEvening(text, ctx){
  const j = jsonFrom(text); if (!j || ['yes','no','unclear'].indexOf(j.kept) < 0) return null;
  return {kept: j.kept, reply: typeof j.reply === 'string' ? parseReply(j.reply, ctx) : ''};
}
/* без ИИ: только явные слова, всё сомнительное уходит в вопрос */
function offlineEvening(said){
  const t = ' ' + String(said || '').toLowerCase().replace(/ё/g, 'е').replace(/[^а-яa-z0-9 ]+/g, ' ').replace(/\s+/g, ' ') + ' ';
  const no = / не (сдела|сдержа|успе|получи|вышл|смог|дошл|дошел|пошел|пошла|позвони|было сил|удалось|хвати)| так и не | забыл| перенес| отложил| завтра сдела| пропусти/.test(t);
  const yes = / (да|сдела\w*|сделано|сделал|сделала|сдержал|сдержала|готово|получилось|вышло|успел|успела|смог|смогла|закончил|закончила|справился|справилась|выполнил|выполнила|удалось) /.test(t.replace(/ не [а-я]+/g, ' '));
  return {kept: no === yes ? 'unclear' : yes ? 'yes' : 'no', reply:''};
}
function parseReply(text, ctx){
  let t = cleanText(text, ctx).replace(/^["«„]|["»“]$/g, '').replace(/!/g, '.').replace(/\n+/g, ' ').trim();
  if (!t || avoidRe(ctx).test(t) || /молодец|горжусь|так держать/i.test(t)) return '';
  const ss = sentences(t).slice(0, 2);
  return ss.join(' ');
}
function offlineProofReply(ctx, proofText){
  const d = (ctx.last14 || []).find(x => x.k === ctx.today);
  const tp = ctx.todayPromise || (d && d.promise) || '';
  const tq = tp.replace(/[«»„“"]/g, '');
  const p = tq && tq.length <= 50 ? Q(tq) : 'сегодняшнее обещание';   // длинное не режем на полуслове
  return pick([
    'Записано. ' + uc1(p.replace(/^«|»$/g,'')) + ' сделано, и это ' + np(ctx.kept, 'сдержанное слово','сдержанных слова','сдержанных слов') + ' за всё время.',
    'Засчитано. Ещё один вечер, когда ' + gx(ctx, 'ты сказал и сделал.', 'ты сказала и сделала.', 'слово и дело совпали.') + (ctx.streak >= 3 ? ' Это уже ' + ctx.streak + ' подряд.' : ''),
    'Слышу. ' + uc1(p.replace(/^«|»$/g,'')) + ' в счёте, и счёт не врёт.'
  ], ctx.seed >>> 2);
}

/* ---------- большая цель → три маленьких дела ---------- */
function stepsPrompt(ctx, goal, o){
  o = o || {}; const took = (o.took || []).slice(-8), seen = (o.seen || []).slice(-12);
  return {
    system: 'Человек хочет чего-то большого и не знает, с чего начать. Предложи ровно три разных дела, из которых он выберет одно на ' + (o.tomorrow ? 'завтра' : 'сегодня') + '.\n\n' +
      'Каждое дело:\n' +
      '- делается за один подход, от 2 до 30 минут, без долгой подготовки и лишних трат;\n' +
      '- имеет ясный конец: вечером можно честно сказать «сделано» или «нет»;\n' +
      '- прямо двигает именно эту цель, а не «подготовиться», «подумать» или «поискать информацию» вообще;\n' +
      '- начинается с глагола в неопределённой форме, до 14 слов, простыми словами.\n\n' +
      'Три дела должны отличаться по усилию и по способу: первое совсем крошечное, до 5 минут; второе на 10–15 минут; третье посмелее, до 30 минут, например с участием другого человека или с решением, которое откладывается.\n' +
      'Если цель расплывчатая, пусть одно из дел делает её конкретной: число, срок или первый шаг на бумаге. Если что-то уже сделано, предложи следующий шаг, а не повтор. Если прошлое дело не вышло, предложи вариант полегче.\n' +
      'Учитывай время суток и день недели: ночью не предлагай звонить, в выходной не отправляй в учреждение. Не предлагай того, что вредит здоровью, и не выдумывай фактов о человеке. Не угадывай его род.\n\n' +
      'Ответь только JSON без markdown: {"options":[{"k":"2 минуты","t":"дело","mini":"ещё меньшая версия на 2 минуты","ifThen":"Если …, то …"}]}. В k напиши, сколько это займёт. В ifThen назови самую вероятную помеху и что тогда сделать.',
    user: 'Цель: ' + Q(cut(goal, 200)) + '\nСейчас: ' + ctx.weekday + ', ' + ctx.time + '.' + (o.tomorrow ? ' Дело нужно на завтра.' : '') +
      (took.length ? '\nЧто уже было выбрано по этой цели:\n' + took.map(x => '- ' + x.t + (x.kept === true ? ' (сделано)' : x.kept === false ? ' (не вышло)' : ' (не отмечено)')).join('\n') : '') +
      (seen.length ? '\nЭти варианты уже показаны, предложи другие:\n' + seen.map(x => '- ' + x).join('\n') : ''),
    maxTokens: 4000, effort: 'low'
  };
}
function parseSteps(text, ctx, goal){
  const j = jsonFrom(text); if (!j || !Array.isArray(j.options)) return null;
  /* человек сам написал цель на закрытую тему: значит, сейчас про неё можно */
  const c = avoidRe(ctx).test(goal) ? Object.assign({}, ctx, {avoid:[]}) : ctx, seen = {};
  const o = j.options.map(x => cleanOption(x, c)).filter(x => x && !seen[x.t.toLowerCase()] && (seen[x.t.toLowerCase()] = 1)).slice(0, 3);
  return o.length ? o : null;
}

/* ---------- разбор недели ---------- */
const SYSTEM_REVIEW_T = [
'Ты честный тренер. Перед тобой неделя человека в приложении «Мечта». Цель: чтобы следующая неделя была чуть лучше и чтобы {он не бросил|она не бросила|начатое не бросилось} на третьей неделе, когда уйдёт новизна.',
'Пиши по-русски, на «ты», 80–120 слов, три коротких абзаца через пустую строку. Без заголовков, списков, эмодзи и клише.',
'1) Что сработало: с цифрами и названиями обещаний из контекста, словами из голосовых, если есть.',
'2) Одна закономерность, самая полезная: в какие дни недели срывы, какие обещания сдерживаются (размер, сфера, время), что звучит в голосовых, как идёт босс. Оценивай поступки, не человека. Если данных меньше трёх дней, скажи это прямо и не выдумывай закономерность.',
'3) Один эксперимент на следующую неделю: конкретный и проверяемый, в форме «если…, то…» или с днём и временем. Не набор советов, а один.',
'Опирайся только на факты из контекста.',
'Ответ: только текст разбора.'
].join('\n');
const systemReview = c => gp(SYSTEM_REVIEW_T, c && c.gender) + '\n' + genderRule(c) + (avoidNote(c) ? '\n' + avoidNote(c) : '');
function reviewPrompt(ctx){
  return {system: systemReview(ctx), user: ctx.text + '\n\nРазбери последние 7 дней (в списке выше смотри последние семь дат).', maxTokens: 4000, effort: 'medium'};
}
function parseReview(text, ctx){
  const t = cleanText(text, ctx).replace(/^#+.*$/gm, '').replace(/^\s*[-*•]\s+/gm, '').trim();
  return avoidRe(ctx).test(t) || words(t) < 30 ? '' : t;
}

/* ---------- JSON-схема письма (если натив отправит output_config.format) ---------- */
const LETTER_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['genre','letter','obstacle','options','hook'],
  properties: {
    genre: {type:'string', enum: Object.keys(GENRES)},
    letter: {type:'string'}, obstacle: {type:'string'}, hook: {type:'string'},
    options: {type:'array', items: {type:'object', additionalProperties:false, required:['k','t','mini','ifThen'],
      properties: {k:{type:'string'}, t:{type:'string'}, mini:{type:'string'}, ifThen:{type:'string'}}}}
  }
};

const Coach = {
  GENRES, context, pickGenre, letterPrompt, parseLetter, offlineLetter, offlineOptions, offlineHook,
  eveningPrompt, parseEvening, offlineEvening,
  proofReplyPrompt, parseReply, offlineProofReply, reviewPrompt, parseReview, jsonFrom, LETTER_SCHEMA,
  stepsPrompt, parseSteps, genderRule, systemLetter, systemProof, systemReview,
  _sys: {SYSTEM_LETTER: systemLetter({gender:''}), SYSTEM_PROOF: systemProof({gender:''}), SYSTEM_REVIEW: systemReview({gender:''})}
};
if (typeof module !== 'undefined' && module.exports) module.exports = Coach;
else root.Coach = Coach;
})(typeof window !== 'undefined' ? window : this);
