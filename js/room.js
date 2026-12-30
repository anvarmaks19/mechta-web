/* Мечта 10: разделы-приложения внутри. Сейчас один: «Синди», тренировка с турником.
   Раздел живёт в iframe (sindi/index.html), данные хранит здесь, в D.sindi = {'cindy.v1': строка, 'cindy.live': строка}, поэтому попадает и в копию.
   API: Room.init(H) → действия для m4.js; Room.card(); Room.row(); Room.notes(t); Room.open(); Room.isOpen(); Room.due(). */
(function(){
'use strict';
let H = null, D = null, el = null, frame = null;
const PLAN = [10,10,10,10,15,15,15,15,20,20,20,20], DAY = ['воскресенье','понедельник','вторник','среду','четверг','пятницу','субботу'];
const read = () => { try { return JSON.parse((D.sindi || {})['cindy.v1']) || {}; } catch(e){ return {}; } };
const live = () => { try { const l = JSON.parse((D.sindi || {})['cindy.live']); return !!l && Date.now() - l.t0 < 4*36e5; } catch(e){ return false; } };
const works = s => Object.values(s.w || {}).filter(w => w && isFinite(w.at)).sort((a, b) => a.at - b.at);
const keyOf = ms => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); };

function info(){
  const s = read(), L = works(s), last = L[L.length-1], n = L.filter(w => w.plan).length, min = PLAN[Math.min(n, 11)], wd = new Date().getDay();
  const doneToday = last && keyOf(last.at) === H.today();
  let next = wd; do next = (next + 1) % 7; while (next !== 1 && next !== 4);
  return {L, last, n, min, doneToday, today: (wd === 1 || wd === 4) && !doneToday, next: DAY[next], live: live()};
}
const rounds = w => (+w.rounds || 0) + ' ' + H.plural(+w.rounds || 0, 'круг', 'круга', 'кругов') + (+w.extra ? ' и ' + (+w.extra) + ' ' + H.plural(+w.extra, 'повтор', 'повтора', 'повторов') : '');
function text(i){
  if (i.live) return ['Тренировка идёт', 'Время не остановилось. Вернись и закончи круг.', 'Продолжить'];
  if (!i.L.length) return ['Тренировка «Синди»', 'Подтягивания, отжимания, приседания. Человек покажет каждое движение, тренер объяснит голосом.', 'Начать'];
  if (i.doneToday) return [rounds(i.last), 'Сегодняшняя тренировка записана. Следующая в ' + i.next + '.', 'Открыть'];
  return [i.today ? 'Сегодня «Синди», ' + i.min + ' минут' : 'Следующая тренировка в ' + i.next, 'Прошлый раз: ' + rounds(i.last) + ' за ' + (+i.last.min) + ' ' + H.plural(+i.last.min, 'минуту', 'минуты', 'минут') + '.', i.today ? 'Начать' : 'Открыть'];
}
function card(){
  const t = text(info());
  return '<div class="card rm" style="--sc:#8FA0FF"><div class="cap">Тело</div><h2>' + H.esc(t[0]) + '</h2><p>' + H.esc(t[1]) + '</p><button class="btn" data-a="rmSindi">' + t[2] + '</button></div>';
}
/* строка в меню «Записать» */
const row = () => { const t = text(info()); return ['sindi', 'body', 'skyb', 'Тренировка «Синди»', info().L.length ? t[0] : 'Турник, пол и 10 минут']; };

/* напоминания в понедельник и четверг: время ставится в настройках «Синди» */
function notes(today){
  const at = (read().state || {}).remind; if (!/^\d\d:\d\d$/.test(at || '')) return [];
  const out = [];
  for (let i = 0; i < 14; i++){ const k = H.addDays(today, i), d = H.parse(k), w = d.getDay(); if (w !== 1 && w !== 4 || !i && info().doneToday) continue;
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
  else if (m.t === 'exit') close();
});
window.Room = {init(h){ H = h; D = h.D; return {rmSindi: () => { H.haptic(); open(); }}; }, card, row, notes, due, open, isOpen: () => !!el, show: ex => { if (frame) frame.contentWindow.postMessage({show:ex}, '*'); }, hot: () => { const i = info(); return i.today || i.live; }};
})();
