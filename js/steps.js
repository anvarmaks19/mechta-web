/* Мечта 12: большая цель → три маленьких дела на выбор. Дела придумывает Claude по ключу человека (Coach.stepsPrompt).
   API: Steps.init(H) → действия для m4.js; Steps.next() → дело, взятое вчера на сегодня; Steps.took() после выбора дела.
   Данные: D.big = {t:цель, took:[{d, t}]}, D.next = {d, k, t, mini, ifThen}. */
(function(){
'use strict';
let H = null, D = null, opts = [], sel = -1, seen = [], goal = '', tok = 0;
const $ = s => document.querySelector(s), esc = s => H.esc(s), trim = s => String(s || '').trim();
const dayNow = () => D.days[H.today()] || {};
/* сегодняшнее слово уже отмечено: новое дело берём на завтра */
const later = () => dayNow().kept != null;

function open(){
  tok++;
  const was = goal || (D.big && D.big.t) || '', ideas = [];
  const add = t => { t = trim(t); if (t && t !== was && ideas.indexOf(t) < 0) ideas.push(t); };
  add(D.month && D.month.promise); add(D.boss && !D.boss.won && D.boss.title); add(D.money && D.money.goal && D.money.goal.t);
  H.sheet('<div class="cap">Большая цель</div><h1 class="step-h">Чего ты хочешь?</h1><p class="step-p">Напиши как есть, даже если непонятно, с чего начинать. Получишь три маленьких дела на выбор.</p>' +
    '<textarea class="field one" rows="1" id="stg" maxlength="200" placeholder="Хочу…">' + esc(was) + '</textarea>' +
    (ideas.length ? '<div class="mn-chips">' + ideas.slice(0, 3).map(t => '<button type="button" class="mn-chip st-chip" data-a="stIdea">' + esc(t) + '</button>').join('') + '</div>' : '') +
    (H.hasAI() ? '' : '<div class="hp-key st-key"><b>Нужен ключ Claude</b><p>Дела придумывает ИИ. Ключ создаётся на platform.claude.com, раздел API Keys. Оплата отдельно от подписки, один разбор стоит несколько центов. Ключ хранится только на этом телефоне.</p><input class="field" id="stk" placeholder="sk-ant-…" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Ключ Claude"></div>') +
    '<button class="btn" data-a="stAsk" style="--sc:var(--leaf)">Разбить на дела</button>');
}
async function start(el){
  const g = trim($('#stg') && $('#stg').value); if (g.length < 3){ H.toast('Напиши, чего хочешь'); return; }
  if (!H.hasAI()){
    const k = trim($('#stk') && $('#stk').value); if (!/^sk-ant-/.test(k)){ H.toast('Ключ должен начинаться с sk-ant-'); return; }
    const my = tok; el.disabled = true; const ok = await H.connect(k); el.disabled = false; if (!ok || my !== tok || !$('#stg')) return;
  }
  if (g !== goal) seen = [];
  goal = g; if (!D.big || D.big.t !== g) D.big = {t:g, took:[]}; H.save(); load();
}
async function load(){
  const my = ++tok; opts = []; sel = -1;
  H.sheet('<div id="stw"><div class="cap">Большая цель</div><h1 class="step-h">Ищу, с чего начать</h1><p class="step-p">«' + esc(goal) + '»</p><div class="opts st-wait" role="status" aria-label="Думаю"><i></i><i></i><i></i></div></div>');
  const took = (D.big.took || []).map(x => ({t:x.t, kept:(D.days[x.d] || {}).promise === x.t ? D.days[x.d].kept : null}));
  let r = null; try { const p = Coach.stepsPrompt(H.ctx(), goal, {took, seen, tomorrow:later()}); r = Coach.parseSteps(await H.ask(p.system, p.user, p.maxTokens, p.effort), H.ctx(), goal); } catch(e){}
  if (my !== tok || !$('#stw')) return;
  if (!r || !r.length){
    H.sheet('<div class="cap">Большая цель</div><h1 class="step-h">ИИ не ответил</h1><p class="step-p">Проверь интернет и попробуй ещё раз. Цель сохранена.</p><button class="btn" data-a="stMore">Ещё раз</button><button class="link" data-a="closeSheet" style="width:100%">Закрыть</button>'); return;
  }
  opts = r; seen = seen.concat(r.map(o => o.t)).slice(-12); show();
}
function show(){
  const d = dayNow(), swap = d.promise && d.kept == null;
  H.sheet('<div class="cap">' + esc(goal) + '</div><h1 class="step-h">' + (later() ? 'Что сделать завтра?' : 'С чего начнёшь сегодня?') + '</h1><div class="opts">' +
    opts.map((o, i) => '<button class="opt" data-a="stPick" data-i="' + i + '" aria-pressed="false"><small>' + esc(o.k) + '</small>' + esc(o.t) + '</button>').join('') + '</div>' +
    (swap ? '<p class="step-p" style="margin-top:14px">Сейчас на сегодня: «' + esc(d.promise) + '». Новое дело встанет вместо него.</p>' : '') +
    '<button class="btn" data-a="stTake" style="--sc:var(--leaf)">' + (later() ? 'Беру на завтра' : 'Беру на сегодня') + '</button>' +
    '<div class="links"><button class="link" data-a="stMore">Другие варианты</button><button class="link" data-a="stOpen">Изменить цель</button></div>');
}
function pick(el){ sel = +el.dataset.i; document.querySelectorAll('#sbox .opt').forEach(o => { const on = o === el; o.classList.toggle('sel', on); o.setAttribute('aria-pressed', on); }); H.haptic(); }
function take(){
  const o = opts[sel]; if (!o){ H.toast('Выбери одно дело'); return; }
  const tm = later(), k = tm ? H.addDays(H.today(), 1) : H.today();
  D.big.took = (D.big.took || []).filter(x => x.d !== k).concat({d:k, t:o.t}).slice(-12);
  if (tm){ D.next = {d:k, k:'С вечера', t:o.t, mini:o.mini, ifThen:o.ifThen}; H.save(); H.closeSheet(); H.haptic('medium'); H.toast('Завтра это дело будет первым в списке'); return; }
  H.promise(o);
}
/* дело, взятое с вечера, ждёт до трёх дней */
function next(){ const n = D.next; if (!n || typeof n.t !== 'string') return null; const a = H.between(n.d, H.today()); return a >= 0 && a <= 3 ? n : null; }
window.Steps = {init(h){ H = h; D = h.D; return {stOpen:open, stAsk:start, stMore:load, stPick:pick, stTake:take, stIdea:el => { const f = $('#stg'); f.value = el.textContent; f.dispatchEvent(new Event('input', {bubbles:true})); H.haptic(); }}; },
  open, next, took(){ if (next()) delete D.next; }};
})();
