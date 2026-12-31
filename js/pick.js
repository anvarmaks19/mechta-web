/* Выбор картинок на открытой странице (Pinterest): включён — касание берёт фото, а не открывает его.
   Живёт в отдельном мире WKContentWorld.defaultClient. Сообщения: {type:'pick'|'drop', id, urls:[…]}, {type:'miss'|'full'}, {type:'state', state:'wall'|'auth'|'guest'|'ok'} (старый натив state пропускает).
   Без входа Pinterest закрывает выдачу своим окном. Пока оно открыто, касания не перехватываем, иначе войти нельзя. */
(function(){
'use strict';
if (window.__pick) return;
/* Google не даёт входить внутри приложений, его окно остаётся белым: сразу возвращаемся назад */
if (/(^|\.)google\.[a-z.]+$/.test(location.hostname)){
  try { window.webkit.messageHandlers.pick.postMessage({type:'state', state:'wall'}); } catch(e){}
  if (history.length > 1) history.back(); else location.replace('https://www.pinterest.com/login/');
  return;
}
let on = false, left = 0; const got = new Map();
const send = m => { try { window.webkit.messageHandlers.pick.postMessage(m); } catch(e){ (window.__sent = window.__sent || []).push(m); } };
const big = r => r.width >= 70 && r.height >= 70;
function at(x, y){
  const els = document.elementsFromPoint(x, y);
  for (const e of els) if (e.tagName === 'IMG' && big(e.getBoundingClientRect())) return e;
  /* картинка может лежать под прозрачной накладкой с pointer-events:none */
  for (const e of els){
    if (e === document.body || e === document.documentElement) break;
    for (const i of e.querySelectorAll('img')){ const r = i.getBoundingClientRect(); if (big(r) && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return i; }
  }
  return null;
}
function urls(img){
  const set = (img.srcset || '').split(',').map(s => s.trim().split(/\s+/)).filter(a => a[0]).map(a => [a[0], parseFloat(a[1]) || 1]).sort((a, b) => b[1] - a[1]).map(a => a[0]);
  const src = img.currentSrc || img.src, out = [];
  if (/\/\/i[\w-]*\.pinimg\.com\//.test(src)) out.push(src.replace(/(\/\/i[\w-]*\.pinimg\.com\/)[^/]+\//, '$1736x/'));
  out.push(...set, src);
  return [...new Set(out.map(u => { try { return new URL(u, location.href).href; } catch(e){ return ''; } }))].filter(u => /^https:/.test(u)).slice(0, 5);
}
const idOf = u => u.replace(/^.*?\/\/i[\w-]*\.pinimg\.com\/[^/]+\//, '');
function mark(img, v){ img.style.outline = v ? '6px solid #FFC531' : ''; img.style.outlineOffset = v ? '-6px' : ''; img.style.opacity = v ? '.72' : ''; }
/* ---------- вход ---------- */
const shown = e => { if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 40 && r.height > 40 && getComputedStyle(e).visibility !== 'hidden'; };
/* «Поздравляем! Вы готовы к работе» с кнопкой «Продолжить в браузере»: вход уже выполнен, хотя адрес ещё от входа */
const DONE = /продолжить в браузере|continue (in|on|with|to)( the| your)? browser|continue on web/i;
function done(){
  if ([...document.querySelectorAll('input')].some(shown)) return false;
  return [...document.querySelectorAll('button,a,[role=button]')].some(e => DONE.test(e.textContent || '') && shown(e));
}
function state(){
  if (/^\/(login|signup|password|reset)/.test(location.pathname)) return done() ? 'ok' : 'auth';
  if ([...document.querySelectorAll('[data-test-id="mobile-signup-mask"],[data-test-id="continue-email-button"],[role=dialog] [data-test-id="google-connect-button"]')].some(shown)) return 'wall';
  return document.querySelector('[data-test-id="login-button"],[data-test-id="signup-button"]') ? 'guest' : 'ok';
}
let st = '', calm = 0, card = null, typing = false, google = false;
const MAIL = 'Войти по почте', NOPASS = 'Нет пароля? Создать';
const T = {
  wall: () => [google ? 'Через Google здесь войти нельзя: Google не пускает вход внутри приложений. Войди по почте, это один раз.' : 'Фото появятся после входа. Войди по почте, это один раз. Google внутри приложений не пускает.', [[MAIL, '/login/'], [NOPASS, '/password/reset/']]],
  auth: () => /^\/login/.test(location.pathname) ? [(google ? 'Через Google здесь войти нельзя. ' : '') + 'Введи почту и пароль от Pinterest. Всегда входил через Google? Сначала создай пароль на ту же почту.', [[NOPASS, '/password/reset/']]] : null
};
/* карточка вверху: внизу её перекрывала панель приложения */
function tip(){
  const t = typing || !T[st] ? null : T[st](), key = t ? st + google + location.pathname : '';
  if (!t){ if (card) card.remove(); card = null; return; }
  if (card && card.isConnected && card.dataset.key === key) return;
  if (card) card.remove();
  card = document.createElement('div'); card.id = '__tip'; card.dataset.key = key;
  card.style.cssText = 'position:fixed;left:8px;right:8px;top:8px;z-index:2147483647;background:#17263B;color:#fff;border-radius:18px;padding:12px 14px;font:500 15px/1.35 -apple-system,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35)';
  const p = document.createElement('div'); p.textContent = t[0]; card.append(p);
  const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;margin-top:10px'; card.append(row);
  t[1].forEach(([name, to], i) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = name;
    b.style.cssText = 'flex:1;min-height:44px;padding:6px 8px;border:0;border-radius:22px;font:700 15px/1.15 -apple-system,sans-serif;' + (i || t[1].length === 1 ? 'background:#33486A;color:#fff' : 'background:#FFC531;color:#17263B');
    b.addEventListener('click', () => { location.href = to; }); row.append(b);
  });
  document.body.append(card);
}
/* кнопка Google внутри приложения ведёт на белый экран: гасим её */
function dim(){ document.querySelectorAll('[data-test-id="google-connect-button"]').forEach(e => { if (e.style.pointerEvents !== 'none'){ e.style.pointerEvents = 'none'; e.style.opacity = '.3'; } }); }
function look(){ if (!document.body) return; const s = state();
  /* «ok» только если держится: пока страница грузится, кнопок входа на ней тоже ещё нет */
  calm = s === 'ok' && document.readyState !== 'loading' ? calm + 1 : 0; if (s === 'ok' && calm < 4) return;
  if (s !== st){ st = s; send({type:'state', state:s}); } tip(); if (st === 'wall' || st === 'auth') dim(); }
/* страница из памяти после «Назад»: приложение уже забыло её состояние */
window.addEventListener('pageshow', e => { if (e.persisted){ google = true; st = ''; calm = 0; look(); } });
/* пока человек печатает, подсказка не должна закрывать поле */
const field = e => !!(e.target && e.target.matches && e.target.matches('input,textarea'));
document.addEventListener('focusin', e => { if (field(e)){ typing = true; tip(); } });
document.addEventListener('focusout', e => { if (field(e)){ typing = false; setTimeout(tip, 300); } });
const active = () => on && st !== 'wall' && st !== 'auth';

function stop(e){ if (!active()) return; e.stopImmediatePropagation(); if (e.type === 'click' || e.type === 'contextmenu') e.preventDefault(); }
['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'contextmenu'].forEach(t => window.addEventListener(t, stop, {capture:true, passive:t !== 'contextmenu'}));
window.addEventListener('click', e => {
  look(); if (!active()) return; stop(e);
  const img = at(e.clientX, e.clientY), u = img ? urls(img) : [];
  if (!u.length) return send({type:'miss'});
  const id = idOf(u[0]);
  if (got.has(id)){ got.delete(id); left++; mark(img, false); return send({type:'drop', id}); }
  if (left <= 0) return send({type:'full'});
  left--; got.set(id, 1); mark(img, true); send({type:'pick', id, urls:u});
}, true);
/* лента Pinterest пересобирает карточки при прокрутке: отметки ставим заново */
setInterval(() => { if (!got.size) return; document.querySelectorAll('img').forEach(i => { const u = urls(i); if (u.length) { const v = got.has(idOf(u[0])); if (v !== (i.style.outlineOffset === '-6px')) mark(i, v); } }); }, 700);
setInterval(look, 500); look();
window.__pick = {state: () => st, mode(v, n){ on = !!v; if (n != null) left = n; }, fail(id){ if (got.delete(id)) left++; }, restore(ids, n){ ids.forEach(i => got.set(i, 1)); left = n; }};
})();
