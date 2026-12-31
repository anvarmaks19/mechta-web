/* Выбор картинок на открытой странице (Pinterest): включён — касание берёт фото, а не открывает его.
   Живёт в отдельном мире WKContentWorld.defaultClient. Сообщения: {type:'pick'|'drop', id, urls:[…]}, {type:'miss'|'full'}, {type:'state', state:'wall'|'auth'|'guest'|'ok'} (старый натив state пропускает).
   Без входа Pinterest закрывает выдачу своим окном. Пока оно открыто, касания не перехватываем, иначе войти нельзя. */
(function(){
'use strict';
if (window.__pick) return;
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
function state(){
  if (/^\/(login|signup|password|reset)/.test(location.pathname)) return 'auth';
  if ([...document.querySelectorAll('[data-test-id="mobile-signup-mask"],[data-test-id="continue-email-button"],[role=dialog] [data-test-id="google-connect-button"]')].some(shown)) return 'wall';
  return document.querySelector('[data-test-id="login-button"],[data-test-id="signup-button"]') ? 'guest' : 'ok';
}
let st = '', calm = 0, card = null, typing = false;
const T = {
  wall: ['Pinterest показывает фото только после входа. Это нужно один раз.', 'Войти по почте'],
  auth: ['Входи по почте и паролю: кнопка Google внутри приложений обычно не работает. Нет пароля? Нажми «Forgot password?» («Забыли пароль?») и задай его на ту же почту.', '']
};
function tip(){
  const t = typing ? null : T[st];
  if (!t){ if (card) card.remove(); card = null; return; }
  if (card && card.isConnected && card.dataset.st === st) return;
  if (card) card.remove();
  card = document.createElement('div'); card.id = '__tip'; card.dataset.st = st;
  card.style.cssText = 'position:fixed;left:10px;right:10px;bottom:10px;z-index:2147483647;background:#17263B;color:#fff;border-radius:18px;padding:14px 16px;font:500 15px/1.4 -apple-system,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35)';
  const p = document.createElement('div'); p.textContent = t[0]; card.append(p);
  if (t[1]){
    const b = document.createElement('button'); b.type = 'button'; b.textContent = t[1];
    b.style.cssText = 'display:block;width:100%;margin-top:12px;height:48px;border:0;border-radius:24px;background:#FFC531;color:#17263B;font:700 17px -apple-system,sans-serif';
    b.addEventListener('click', () => { location.href = '/login/'; }); card.append(b);
  }
  document.body.append(card);
}
function look(){ if (!document.body) return; const s = state();
  /* «ok» только если держится: пока страница грузится, кнопок входа на ней тоже ещё нет */
  calm = s === 'ok' && document.readyState !== 'loading' ? calm + 1 : 0; if (s === 'ok' && calm < 4) return;
  if (s !== st){ st = s; send({type:'state', state:s}); } tip(); }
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
