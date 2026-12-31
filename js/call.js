/* Мечта 12: звонок самому себе. Записываешь голос без ограничения по времени, и в нужный день телефон «звонит»: на экране ты из прошлого.
   Срок: неделя, месяц, год или трудный день (два «не вышло» подряд либо два полных дня без приложения).
   Настоящий звонок приложению недоступен, поэтому приходит уведомление, а экран звонка открывается внутри.
   API: Call.init(H) → действия для m4.js; Call.due() → звонок, которому пора; Call.ring(c); Call.missed(); Call.card(); Call.section(); Call.notes(today).
   Данные: D.calls = [{id, file:'….m4a', dur, text, made, when, at, done, later}]; файл попадает и в копию. */
(function(){
'use strict';
let H = null, D = null, el = null, cur = null, demo = false, on = false, t0 = 0, tick = 0, bell = 0, ac = null, tok = 0, drop = '';
const HOUR = 20, $ = s => document.querySelector(s), esc = s => H.esc(s);
const list = () => { if (!Array.isArray(D.calls)) D.calls = []; return D.calls = D.calls.filter(c => c && typeof c === 'object' && c.id && typeof c.file === 'string' && /^\d{4}-\d\d-\d\d$/.test(c.made)); };
const wait = () => list().filter(c => !c.done);
const full = k => H.human(k) + ' ' + String(k).slice(0, 4);
const keyOf = ms => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const stamp = k => { const d = H.parse(k); d.setHours(HOUR, 0, 0, 0); return d.getTime(); };
const mmss = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
/* в декабре «через год» это ровно следующее 31 декабря */
function dateOf(w){
  const t = H.today(), d = H.parse(t);
  if (w === 'week') return H.addDays(t, 7);
  if (w === 'month') return H.addDays(t, 30);
  if (d.getMonth() === 11) return (d.getFullYear() + 1) + '-12-31';
  const y = d.getFullYear() + 1, m = d.getMonth(), last = new Date(y, m + 1, 0).getDate(); return keyOf(new Date(y, m, Math.min(d.getDate(), last), 12));
}

/* ---------- когда звонить ---------- */
function hardDay(){
  const t = H.today(), d = D.days[t] || {}, y = D.days[H.addDays(t, -1)] || {};
  return d.kept === false && y.kept === false || !d.promise && H.gapDays() >= 2;
}
function due(){
  const t = H.today(), now = Date.now(), W = wait().filter(c => c.later !== t);
  return W.filter(c => c.when !== 'hard' && c.at <= now).sort((a, b) => a.at - b.at)[0] || (hardDay() ? W.find(c => c.when === 'hard' && (c.rest || c.made) < t) : null) || null;
}
const from = c => (H.nameOf() ? H.nameOf() + ', ' : '') + full(c.made);
function notes(t){
  const out = wait().filter(c => c.when !== 'hard' && c.at > Date.now()).sort((a, b) => a.at - b.at).slice(0, 20).map(c => ({id:'c-' + c.id, at:c.at, title:'Входящий звонок из прошлого', body:from(c) + '. Возьми трубку.'}));
  const h = wait().find(c => c.when === 'hard');
  /* каждый запуск сдвигает этот срок, поэтому звонок придёт, только если приложение не открывали три дня */
  if (h && Object.keys(D.days).some(k => D.days[k] && D.days[k].promise)) out.push({id:'c-hard', at:stamp(H.addDays(t, 3)), title:'Входящий звонок из прошлого', body:from(h) + '. Возьми трубку.'});
  return out;
}

/* ---------- записать ---------- */
const WHEN = {hard:'В трудный день', week:'Через неделю', month:'Через месяц', year:'Через год'};
function make(){
  const row = (w, s) => '<button type="button" class="gd-row" data-a="caRec" data-v="' + w + '"><span><b>' + WHEN[w] + '</b><small>' + s + '</small></span></button>';
  H.sheet('<div class="cap">Звонок себе</div><h1 class="step-h">Когда тебе позвонить?</h1><p class="step-p">Скажи себе пару слов. В этот день на экране появится входящий звонок, и ты услышишь свой голос.</p><div class="gd-list">' +
    row('year', full(dateOf('year')) + ', в ' + HOUR + ':00') + row('hard', 'Если два раза подряд не вышло или тебя не было два дня') + row('month', full(dateOf('month')) + ', в ' + HOUR + ':00') + row('week', full(dateOf('week')) + ', в ' + HOUR + ':00') + '</div>');
}
const SAY = {year:'Где ты сейчас, чего хочешь за этот год и о чём важно не забыть.', hard:'Что ты скажешь себе, когда захочется всё бросить?', month:'Что должно измениться за месяц? Спроси с себя.', week:'Что ты хочешь услышать от себя через неделю?'};
function rec(v){
  const w = v.dataset.v; if (!WHEN[w]) return;
  H.recSheet(w === 'hard' ? 'Скажи себе на трудный день' : 'Скажи себе на ' + full(dateOf(w)), SAY[w] + ' Говори сколько хочешь.', r => {
    if (!(r.dur >= 1.5)){ H.delFile(r.file); H.toast('Слишком коротко, запиши ещё раз'); return; }
    const k = w === 'hard' ? '' : dateOf(w), c = {id:H.uid('c'), file:r.file, dur:r.dur, text:r.text || '', made:H.today(), when:w, at:k ? stamp(k) : null};
    list().push(c); D.callHide = H.today(); H.save(); H.render(); H.haptic('success');
    H.sheet('<div class="cap">Звонок себе</div><h1 class="step-h">Записано</h1><p class="step-p">' + (k ? 'Телефон напомнит ' + full(k) + ' в ' + HOUR + ':00, и ты возьмёшь трубку.' : 'Позвонит сам, когда станет трудно. Пусть это будет не скоро.') +
      (H.notifyOn() ? '' : ' Уведомления сейчас выключены, поэтому звонок появится, только когда откроешь приложение.') + '</p><button class="btn" data-a="caTry" data-v="' + c.id + '">Показать, как это будет</button><button class="link" data-a="closeSheet" style="width:100%">Готово</button><p class="step-p" id="catx" style="text-align:center">Телефон переводит голос в текст, не закрывай приложение</p>');
    if (r.later) r.later.then(t => {
      if (t && list().includes(c)){ c.text = t; H.save(); }
      const n = $('#catx'); if (n) n.textContent = t ? 'Текст готов' : 'Текст разобрать не вышло, голос сохранён';
    });
  }, Infinity);
}

/* ---------- экран звонка ---------- */
const TUBE = '<svg viewBox="0 0 24 24"><path d="M6.6 3.4l2.7-.5 1.8 4.3-2 1.7a12 12 0 0 0 6 6l1.7-2 4.3 1.8-.5 2.7c-.2 1.5-1.4 2.6-2.9 2.5C10.5 19.5 4.5 13.5 4.1 6.3 4 4.8 5.1 3.6 6.6 3.4z"/></svg>';
function chime(){
  H.haptic('medium'); setTimeout(() => { if (el && !on) H.haptic('medium'); }, 260);
  try {
    if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume();
    [[0, 659], [.16, 784], [.32, 988], [.62, 784], [.78, 988]].forEach(q => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + .03 + q[0]; o.type = 'triangle'; o.frequency.value = q[1]; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.2, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .5); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .55); });
  } catch(e){}
}
function quietBell(){ clearInterval(bell); bell = 0; if (ac){ try { ac.close(); } catch(e){} ac = null; } }
function ring(c, isDemo){
  if (el || !c) return; H.closeSheet(); H.quiet(); cur = c; demo = !!isDemo; on = false;
  el = document.createElement('section'); el.id = 'call'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Входящий звонок из прошлого');
  el.innerHTML = '<div class="cl-top"><p class="cl-s">Звонит из прошлого</p><h1>' + esc(H.nameOf() || 'Ты') + '</h1><p class="cl-d">' + full(c.made) + '</p></div>' +
    '<div class="cl-face"><i></i><i></i><i></i><div>' + (window.Live ? Live.svg({place:'home', time:'dusk', pose:'phone', hold:'phone', x:50}, {crop:1, key:'call'}) : '') + '</div></div><div class="cl-mid"></div>' +
    '<div class="cl-b"><button type="button" data-c="later"><b class="no">' + TUBE + '</b><span>Позже</span></button><button type="button" data-c="take"><b class="yes">' + TUBE + '</b><span>Ответить</span></button></div>';
  el.addEventListener('click', click); document.body.append(el); H.post({type:'theme', dark:true}); if (window.World) World.pause(true);
  chime(); bell = setInterval(chime, 2600);
}
function click(e){
  const b = e.target.closest('[data-c]'); if (!b) return; const a = b.dataset.c;
  if (a === 'later'){ if (!demo){ cur.later = H.today(); H.save(); } return shut(); }
  if (a === 'take' || a === 'again') return take();
  if (a === 'end') return end();
  if (a === 'close') return shut();
  if (a === 'rearm'){ Object.assign(cur, {done:'', rest:H.today()}); H.save(); shut(); H.toast('Позвонит в следующий трудный день'); return; }
  if (a === 'new'){ shut(true); make(); }
}
/* длинный звонок: экран не гаснет, пока слушаешь */
let lock = null;
function hold(v){ const l = lock; lock = null; if (l) l.then(x => x && x.release()).catch(() => {}); if (v) try { lock = navigator.wakeLock.request('screen').catch(() => null); } catch(e){ lock = null; } }
async function take(){
  quietBell(); on = true; hold(true); H.haptic('light'); el.classList.remove('fin'); el.classList.add('live'); const my = ++tok; t0 = Date.now();
  $('#call .cl-s').textContent = '0:00'; $('#call .cl-mid').innerHTML = '<div class="cl-w">' + Array.from({length:21}, (_, i) => '<i style="--i:' + i + ';--h:' + (22 + (i * 37 % 60)) + '"></i>').join('') + '</div>';
  $('#call .cl-b').innerHTML = '<button type="button" data-c="end"><b class="no">' + TUBE + '</b><span>Завершить</span></button>';
  clearInterval(tick); tick = setInterval(() => { const s = $('#call .cl-s'); if (s && on) s.textContent = mmss((Date.now() - t0) / 1000); }, 250);
  /* трубку берут не мгновенно: секунда тишины перед голосом */
  await new Promise(y => setTimeout(y, 700)); if (my !== tok || !el) return;
  const r = await H.call('play', {name:cur.file}); if (my !== tok || !el) return;
  end(r && r.ok === false);
}
function end(lost){
  if (!el) return; tok++; hold(false); clearInterval(tick); const was = on; on = false; if (was) H.post({type:'stopPlay'});
  if (!demo && !cur.done && lost !== true){ cur.done = H.today(); H.save(); }
  H.haptic('medium'); el.classList.remove('live'); el.classList.add('fin');
  $('#call .cl-s').textContent = lost === true ? 'Запись не нашлась на телефоне' : demo ? 'Так это и будет' : 'Звонок окончен';
  $('#call .cl-mid').innerHTML = cur.text ? '<p class="cl-t">«' + esc(cur.text.length > 220 ? cur.text.slice(0, 220).replace(/\s+\S*$/, '') + '…' : cur.text) + '»</p>' : '';
  const btn = (a, t, g) => '<button type="button" class="btn' + (g ? ' ghost' : '') + '" data-c="' + a + '">' + t + '</button>';
  $('#call .cl-b').innerHTML = '<div class="cl-e">' + (demo || lost === true ? '' : cur.when === 'hard' ? btn('rearm', 'Оставить на следующий раз') : btn('new', 'Записать ответ')) + btn('close', 'Готово', !(demo || lost === true)) + (lost === true ? '' : '<button type="button" class="link" data-c="again">Послушать ещё раз</button>') + '</div>';
  if (lost === true && !demo){ cur.done = H.today(); H.save(); }
}
function shut(stay){
  if (!el) return; tok++; hold(false); quietBell(); clearInterval(tick); if (on) H.post({type:'stopPlay'}); on = false; el.remove(); el = null; const d = demo; cur = null; demo = false;
  if (window.World) World.pause(false); H.bar(); H.render(); if (!stay && !d) H.after();
}

/* ---------- карточки ---------- */
/* пропущенный звонок стоит на «Сегодня» первым */
function missed(){
  const t = H.today(), m = wait().find(c => c.later === t && !c.done && (c.when !== 'hard' ? c.at <= Date.now() : hardDay() && (c.rest || c.made) < t));
  return !m ? '' : '<div class="card hot" style="--sc:var(--leaf)"><div class="cap">Пропущенный звонок</div><h2>' + esc(from(m)) + '</h2><button class="btn" data-a="caPick" data-v="' + m.id + '">Перезвонить</button></div>';
}
function card(){
  const t = H.today(); if (missed()) return '';
  if (D.callHide) return '';
  const d = H.parse(t), ny = d.getMonth() === 11 && d.getDate() >= 25; if (!ny && D.kept < 3) return '';
  return '<div class="card cl-card" style="--sc:var(--leaf)"><div class="cap">' + (ny ? 'Пока не кончился ' + d.getFullYear() : 'Звонок себе') + '</div><h2>' + (ny ? 'Позвони себе в следующий декабрь' : 'Позвони себе в будущее') + '</h2><p>Запиши, что хочешь сказать. ' + (ny ? '31 декабря ' + (d.getFullYear() + 1) + ' раздастся звонок, и на том конце будешь ты.' : 'В выбранный день раздастся звонок, и на том конце будешь ты.') + '</p>' +
    '<button class="btn" data-a="caNew" style="--sc:var(--leaf)">Записать</button><div class="links"><button class="link" data-a="caHide">Не сейчас</button></div></div>';
}
function section(){
  const W = wait().slice().sort((a, b) => (a.at || 0) - (b.at || 0)), O = list().filter(c => c.done).reverse();
  return '<div class="sec">Звонки себе</div><div class="card" style="--sc:var(--leaf)"><div class="cap">' + (W.length ? 'Ждут своего дня' : 'Твой голос из прошлого') + '</div>' +
    (W.length ? W.map(c => '<div class="cl-row"><span><b>' + (c.when === 'hard' ? 'В трудный день' : full(keyOf(c.at))) + '</b><small>Запись от ' + full(c.made) + ', ' + mmss(c.dur) + '</small></span><button class="link" data-a="caDel" data-v="' + c.id + '">Убрать</button></div>').join('') : '<p style="margin-top:8px">Запиши себе пару слов, и в выбранный день тебе позвонишь ты.</p>') +
    '<button class="btn ghost" data-a="caNew">Записать звонок</button>' +
    O.slice(0, 12).map(c => '<div class="voice"><button class="pbtn" data-a="play" data-f="' + esc(c.file) + '" aria-label="Слушать"><svg viewBox="0 0 16 16"><path d="M4 2.5v11l9-5.5z"/></svg></button><div style="flex:1"><div class="d">Звонок от ' + full(c.made) + '</div><div class="t">' + esc(c.text || 'Голос, ' + mmss(c.dur)) + '</div></div><button class="link" data-a="caDel" data-v="' + c.id + '">Убрать</button></div>').join('') + '</div>';
}
function del(b){
  const id = b.dataset.v, c = list().find(x => x.id === id); if (!c) return;
  if (drop !== id){ drop = id; H.toast('Запись удалится насовсем. Нажми ещё раз'); setTimeout(() => { if (drop === id) drop = ''; }, 4000); return; }
  drop = ''; D.calls = list().filter(x => x !== c); H.delFile(c.file); H.save(); H.redraw();
}
function init(h){
  H = h; D = h.D; const by = b => list().find(c => c.id === b.dataset.v);
  /* приложение уже открыто, когда подошло время */
  setInterval(() => { if (!document.hidden) H.check(); }, 20000);
  return {caNew:make, caRec:rec, caTry:b => ring(by(b), true), caPick:b => ring(by(b)), caDel:del, caHide:() => { D.callHide = H.today(); H.save(); H.redraw(); H.toast('Найдёшь в «Записать» и на вкладке «Путь»'); }};
}
window.Call = {init, due, ring, missed, card, section, notes, make, isOpen:() => !!el};
})();
