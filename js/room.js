/* Мечта 10: разделы-приложения внутри. Сейчас один: «Синди», тренировка с турником.
   Раздел живёт в iframe (sindi/index.html), данные хранит здесь, в D.sindi = {'cindy.v1': строка, 'cindy.live': строка}, поэтому попадает и в копию.
   API: Room.init(H) → действия для m4.js; Room.card(); Room.row(); Room.notes(t); Room.open(); Room.isOpen(); Room.due().
   После тренировки её можно засчитать как слово дня: wordOf() решает, что предложить, count() отмечает. */
(function(){
'use strict';
let H = null, D = null, el = null, frame = null;
const DAYS = {2:[1,4], 3:[1,3,5]}, DAY = ['воскресенье','понедельник','вторник','среду','четверг','пятницу','субботу'];
const read = () => { try { return JSON.parse((D.sindi || {})['cindy.v1']) || {}; } catch(e){ return {}; } };
const live = () => { try { const l = JSON.parse((D.sindi || {})['cindy.live']); return !!l && Date.now() - l.t0 < 4*36e5; } catch(e){ return false; } };
const works = s => Object.values(s.w || {}).filter(w => w && isFinite(w.at)).sort((a, b) => a.at - b.at);
const keyOf = ms => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); };

/* план считаем шестыми долями недели, как в sindi/app.js: тренировка при 2 разах в неделю даёт 3 доли, при 3 разах 2 */
const minutes = P => [10,15,20][Math.min(2, Math.floor(P.reduce((a, w) => a + (w.f === 3 ? 2 : 3), 0) / 12))];
/* день тренировки: подходит по расписанию, и после прошлой по плану был хотя бы день отдыха */
const fits = (s, lastPlan, k) => { const d = H.parse(k); return DAYS[(s.state || {}).freq === 3 ? 3 : 2].includes(d.getDay()) && (!lastPlan || Math.round((d - H.parse(keyOf(lastPlan.at))) / 864e5) >= 2); };
function info(){
  const s = read(), L = works(s), last = L[L.length-1], P = L.filter(w => w.plan), lp = P[P.length-1], min = minutes(P), t = H.today();
  const doneToday = last && keyOf(last.at) === t;
  let i = 1; while (i < 8 && !fits(s, lp, H.addDays(t, i))) i++;
  return {L, last, lp, min, doneToday, today: fits(s, lp, t) && !doneToday, next: DAY[H.parse(H.addDays(t, i)).getDay()], live: live()};
}
const rounds = w => (+w.rounds || 0) + ' ' + H.plural(+w.rounds || 0, 'круг', 'круга', 'кругов') + (+w.extra ? ' и ' + (+w.extra) + ' ' + H.plural(+w.extra, 'повтор', 'повтора', 'повторов') : '');
function text(i){
  if (i.live) return ['Тренировка идёт', 'Время не остановилось. Вернись и закончи круг.', 'Продолжить'];
  if (!i.L.length) return ['Тренировка «Синди»', 'Подтягивания, отжимания, приседания. Человек покажет каждое движение, тренер объяснит голосом.', 'Начать'];
  if (i.doneToday) return [rounds(i.last), 'Сегодняшняя тренировка записана. Следующая в ' + i.next + '.', 'Открыть'];
  return [i.today ? 'Сегодня «Синди», ' + i.min + ' минут' : 'Следующая тренировка в ' + i.next, 'Прошлый раз: ' + rounds(i.last) + ' за ' + (+i.last.min) + ' ' + H.plural(+i.last.min, 'минуту', 'минуты', 'минут') + '.', i.today ? 'Начать' : 'Открыть'];
}
/* что предложить после тренировки: new — слова на сегодня нет, same — слово и было про тренировку, swap — слово другое */
const TRAIN = /синди|трениров|подтяг|отжим|присед|турник|зал(?![а-яё])|спорт|размин|упражн|заряд/i;
function wordOf(){
  const i = info(), w = i.last, d = D.days[H.today()] || {};
  if (!i.doneToday || i.live || !w || !(+w.rounds || +w.extra) || d.kept === true) return null;
  return {id:w.id, promise:d.promise || '', mode: !d.promise ? 'new' : TRAIN.test(d.promise) ? 'same' : 'swap'};
}
function count(){
  const x = wordOf(); if (!x) return; const d = H.day(), w = info().last;
  if (x.mode !== 'same'){
    if (x.mode === 'swap') d.was = {t:d.promise, mini:d.mini || '', ifThen:d.ifThen || ''};
    Object.assign(d, {promise:'Тренировка «Синди»' + (+w.rounds ? ', ' + (+w.rounds) + ' ' + H.plural(+w.rounds, 'круг', 'круга', 'кругов') : ''), mini:'', ifThen:'', pk:'Тело', kept:null});
  }
  d.sindi = x.id; H.save(); const wait = el ? 420 : 0; close(); setTimeout(() => H.kept(), wait);
}
function askWord(){
  const x = wordOf(); if (!x) return; if (x.mode !== 'swap') return count();
  H.sheet('<div class="cap">Слово на сегодня</div><h1 class="step-h">Засчитать тренировку?</h1><p class="step-p">Сейчас твоё слово: «' + H.esc(x.promise) + '». Тренировка встанет вместо него, и день будет сдержан.</p><button class="btn" data-a="rmCount" style="--sc:var(--leaf)">Засчитать тренировку</button><button class="link" data-a="closeSheet" style="width:100%">Оставить как есть</button>');
}
function card(){
  const t = text(info()), x = wordOf();
  return '<div class="card rm" style="--sc:#8FA0FF"><div class="cap">Тело</div><h2>' + H.esc(t[0]) + '</h2><p>' + H.esc(t[1]) + '</p><button class="btn" data-a="rmSindi">' + t[2] + '</button>' + (x ? '<button class="btn ghost" data-a="rmWord">' + (x.mode === 'same' ? 'Отметить слово дня' : 'Засчитать как слово дня') + '</button>' : '') + '</div>';
}
/* строка в меню «Записать» */
const row = () => { const t = text(info()); return ['sindi', 'body', 'skyb', 'Тренировка «Синди»', info().L.length ? t[0] : 'Турник, пол и 10 минут']; };

/* напоминания по дням тренировок: 2 или 3 раза в неделю и время ставятся в настройках «Синди» */
function notes(today){
  const s = read(), at = (s.state || {}).remind, f = info(); if (!/^\d\d:\d\d$/.test(at || '')) return [];
  const out = [];
  for (let i = 0; i < 14; i++){ const k = H.addDays(today, i), d = H.parse(k); if (!fits(s, f.lp, k) || !i && f.doneToday) continue;
    d.setHours(+at.slice(0,2), +at.slice(3), 0, 0); out.push({id:'s-' + k, at:d.getTime(), title:'Сегодня «Синди»', body:'Турник ждёт. Нет сил? Хватит и двух минут.'}); }
  return out;
}
/* приложение открыли по напоминанию о тренировке: оно сработало меньше получаса назад */
function due(){ const at = (read().state || {}).remind, i = info(); if (!at || !i.today) return false; const d = new Date(); d.setHours(+at.slice(0,2), +at.slice(3), 0, 0); const m = (Date.now() - d) / 6e4; return m >= 0 && m < 30; }

function inset(){ const p = document.createElement('div'); p.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)'; document.body.append(p); const c = getComputedStyle(p), r = {st:parseFloat(c.paddingTop) || 0, sb:parseFloat(c.paddingBottom) || 0}; p.remove(); return r; }
function open(){
  if (el) return;
  H.closeSheet(); H.quiet();
  D.sindi = D.sindi && typeof D.sindi === 'object' ? D.sindi : {};
  el = document.createElement('section'); el.id = 'room'; el.innerHTML = '<div class="rm-load">Синди</div>';
  frame = document.createElement('iframe'); frame.name = JSON.stringify({s:D.sindi, ...inset()}); frame.setAttribute('allow', 'autoplay; screen-wake-lock'); frame.title = 'Синди'; frame.src = 'sindi/index.html';
  el.append(frame); document.body.append(el); requestAnimationFrame(() => requestAnimationFrame(() => el && el.classList.add('on')));
  if (window.World) World.pause(true); H.post({type:'theme', dark:true});
}
/* экран не гаснет, пока идёт тренировка */
let lock = null;
async function awake(on){
  if (!on){ const l = lock; lock = null; try { l && await l.release(); } catch(e){} return; }
  if (lock && !lock.released) return;
  try { lock = await navigator.wakeLock.request('screen'); } catch(e){ lock = null; if (frame) frame.contentWindow.postMessage({awakeFail:1}, '*'); }
}
function close(){
  if (!el) return; awake(false); const x = el; el = frame = null; x.classList.remove('on'); setTimeout(() => x.remove(), 380);
  if (window.World) World.pause(false); H.bar(); H.render();
}
addEventListener('message', e => {
  if (!frame || e.source !== frame.contentWindow || !e.data || !e.data.sindi) return; const m = e.data.sindi;
  if (m.t === 'save' && (m.k === 'cindy.v1' || m.k === 'cindy.live')){ if (m.v == null) delete D.sindi[m.k]; else D.sindi[m.k] = String(m.v); H.save(); }
  else if (m.t === 'bar') H.post({type:'theme', dark:!!m.light});
  else if (m.t === 'awake') awake(m.on);
  else if (m.t === 'haptic') H.haptic('medium');
  else if (m.t === 'remind'){ if (m.at && !H.notifyOn()) H.toast('Включи уведомления в настройках «Мечты»'); H.save(); }
  else if (m.t === 'help'){ if (window.Help) Help.open({app:'sindi', tab:String(m.tab || 'home'), ex:String(m.ex || ''), step:String(m.step || '').slice(0, 60), circle:String(m.circle || '').slice(0, 90)}); }
  else if (m.t === 'fin') frame.contentWindow.postMessage({word:wordOf() || {mode:''}}, '*');
  else if (m.t === 'word') count();
  else if (m.t === 'exit') close();
});
window.Room = {init(h){ H = h; D = h.D; return {rmSindi: () => { H.haptic(); open(); }, rmWord: () => { H.haptic(); askWord(); }, rmCount: () => { H.closeSheet(); count(); }}; }, card, row, notes, due, open, isOpen: () => !!el, show: ex => { if (frame) frame.contentWindow.postMessage({show:ex}, '*'); }, hot: () => { const i = info(); return i.today || i.live; }};
})();
