/* Выбор картинок на открытой странице (Pinterest): включён — касание берёт фото, а не открывает его.
   Живёт в отдельном мире WKContentWorld.defaultClient. Сообщения: {type:'pick'|'drop', id, urls:[…]}, {type:'miss'} */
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
  if (/\/\/i\.pinimg\.com\//.test(src)) out.push(src.replace(/(\/\/i\.pinimg\.com\/)[^/]+\//, '$1736x/'));
  out.push(...set, src);
  return [...new Set(out.map(u => { try { return new URL(u, location.href).href; } catch(e){ return ''; } }))].filter(u => /^https:/.test(u)).slice(0, 5);
}
const idOf = u => u.replace(/^.*?\/\/i\.pinimg\.com\/[^/]+\//, '');
function mark(img, v){ img.style.outline = v ? '6px solid #FFC531' : ''; img.style.outlineOffset = v ? '-6px' : ''; img.style.opacity = v ? '.72' : ''; }
function stop(e){ if (!on) return; e.stopImmediatePropagation(); if (e.type === 'click' || e.type === 'contextmenu') e.preventDefault(); }
['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'contextmenu'].forEach(t => window.addEventListener(t, stop, {capture:true, passive:t !== 'contextmenu'}));
window.addEventListener('click', e => {
  if (!on) return; stop(e);
  const img = at(e.clientX, e.clientY), u = img ? urls(img) : [];
  if (!u.length) return send({type:'miss'});
  const id = idOf(u[0]);
  if (got.has(id)){ got.delete(id); left++; mark(img, false); return send({type:'drop', id}); }
  if (left <= 0) return send({type:'full'});
  left--; got.set(id, 1); mark(img, true); send({type:'pick', id, urls:u});
}, true);
/* лента Pinterest пересобирает карточки при прокрутке: отметки ставим заново */
setInterval(() => { if (!got.size) return; document.querySelectorAll('img').forEach(i => { const u = urls(i); if (u.length) { const v = got.has(idOf(u[0])); if (v !== (i.style.outlineOffset === '-6px')) mark(i, v); } }); }, 700);
window.__pick = {mode(v, n){ on = !!v; if (n != null) left = n; }, fail(id){ if (got.delete(id)) left++; }, restore(ids, n){ ids.forEach(i => got.set(i, 1)); left = n; }};
})();
