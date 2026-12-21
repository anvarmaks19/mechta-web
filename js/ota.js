/* Обновления по воздуху: строка версии и кнопка в настройках, тихий тост о скачанном обновлении.
   API: OTA.status(), OTA.check(), OTA.apply(), OTA.line(st), OTA.html(), OTA.mount(root).
   Мост: {type:'otaStatus'|'otaCheck'|'otaApply'}; натив сам шлёт window.__otaEvent({type:'downloaded', version}). */
(function(){
'use strict';
const NATIVE = !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.app);
const pend = {};
let seq = 900000;   // свой диапазон id, чтобы не пересекаться с m4.js

// m4.js владеет window.__res; оборачиваем его (заново, если m4.js его переназначил)
function hook(){
  if (window.__res && window.__res.__ota) return;
  const prev = window.__res;
  const f = function(id, p){
    const cb = pend[id];
    if (cb) { delete pend[id]; cb(p || {}); }
    else if (typeof prev === 'function') prev(id, p);
  };
  f.__ota = true;
  window.__res = f;
}

/* ---------- мок для браузера ---------- */
const MOCK = Object.assign({ok:true, current:1, source:'bundle', bundle:1, available:1, pending:0,
  lastCheck: Date.now() - 3600e3, updatedAt:0, checking:false, error:'', rolledBack:0}, window.__MOCKOTA || {});
function mock(m, done){
  if (m.type === 'otaStatus') return setTimeout(() => done(Object.assign({}, MOCK)), 30);
  if (m.type === 'otaCheck') return setTimeout(() => {
    MOCK.lastCheck = Date.now();
    let result = 'uptodate';
    if (window.__MOCKOTA_NEXT && !MOCK.pending) { MOCK.pending = MOCK.available = window.__MOCKOTA_NEXT; result = 'downloaded'; }
    else if (MOCK.pending) result = 'downloaded';
    done(Object.assign({}, MOCK, {result}));
  }, 900);
  if (m.type === 'otaApply') {
    const ok = !!MOCK.pending;
    if (ok) { MOCK.current = MOCK.pending; MOCK.pending = 0; MOCK.source = 'ota'; MOCK.updatedAt = Date.now(); }
    return setTimeout(() => done({ok}), 30);
  }
  setTimeout(() => done({ok:false}), 30);
}

function call(type){
  return new Promise(res => {
    if (!NATIVE) return mock({type}, res);
    hook();
    const id = ++seq;
    pend[id] = res;
    try { window.webkit.messageHandlers.app.postMessage({type, cb:id}); }
    catch(e){ delete pend[id]; res({ok:false}); }
  });
}

/* ---------- тексты ---------- */
const MONTHS = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
function day(ms){
  const d = new Date(ms), now = new Date();
  const k = x => x.getFullYear()*1e4 + x.getMonth()*100 + x.getDate();
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (k(d) === k(now)) return 'сегодня';
  if (k(d) === k(y)) return 'вчера';
  return d.getDate() + ' ' + MONTHS[d.getMonth()];
}
function ago(ms){
  if (!ms) return 'ещё не проверялось';
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'проверено только что';
  if (m < 60) return 'проверено ' + m + ' мин назад';
  const h = Math.round(m / 60);
  if (h < 24) return 'проверено ' + h + ' ч назад';
  return 'проверено ' + day(ms);
}
function line(st){
  st = st || {};
  const v = 'Версия интерфейса ' + (st.current || 1);
  return v + ' · ' + (st.source === 'ota' && st.updatedAt ? 'обновлено ' + day(st.updatedAt) : 'встроенная');
}

/* ---------- тост ---------- */
function toast(t){
  let el = document.getElementById('toast');
  if (!el){ el = document.createElement('div'); el.id = 'toast'; el.className = 'ota-toast'; document.body.appendChild(el); }
  el.textContent = t;
  el.classList.add('on');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('on'), 3200);
}
function once(key, fn){
  try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch(e){}
  fn();
}

/* ---------- блок для настроек ---------- */
const CSS = '.ota{margin-top:14px;font:inherit;color:inherit}' +
  '.ota-line{font-size:15px;line-height:1.35}' +
  '.ota-sub{font-size:13px;opacity:.62;margin-top:3px;min-height:1em}' +
  '.ota-row{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}' +
  '.ota button{font:inherit;font-size:14px;color:inherit;background:transparent;border:1px solid currentColor;' +
  'border-radius:999px;padding:8px 14px;opacity:.85;-webkit-tap-highlight-color:transparent}' +
  '.ota button[disabled]{opacity:.4}' +
  '.ota button.ota-go{opacity:1;font-weight:600}' +
  '.ota-toast{position:fixed;left:16px;right:16px;bottom:calc(24px + env(safe-area-inset-bottom));padding:12px 16px;' +
  'border-radius:14px;background:rgba(20,20,20,.88);color:#fff;font-size:14px;opacity:0;transition:opacity .25s;pointer-events:none;z-index:99}' +
  '.ota-toast.on{opacity:1}';
function style(){
  if (document.getElementById('ota-css')) return;
  const s = document.createElement('style'); s.id = 'ota-css'; s.textContent = CSS;
  (document.head || document.documentElement).appendChild(s);
}

function html(){ return '<div class="ota" id="ota-box"><div class="ota-line">Версия интерфейса…</div></div>'; }

function paint(box, st, note){
  box.textContent = '';
  const a = document.createElement('div'); a.className = 'ota-line'; a.textContent = line(st);
  const b = document.createElement('div'); b.className = 'ota-sub';
  b.textContent = note || (st.pending ? 'Скачано обновление ' + st.pending + '. Применится при следующем запуске' : (st.error ? st.error : ago(st.lastCheck)));
  const row = document.createElement('div'); row.className = 'ota-row';
  const chk = document.createElement('button'); chk.type = 'button'; chk.dataset.ota = 'check';
  chk.textContent = st.checking ? 'Проверяю…' : 'Проверить обновления';
  chk.disabled = !!st.checking;
  row.appendChild(chk);
  if (st.pending){
    const go = document.createElement('button'); go.type = 'button'; go.dataset.ota = 'apply'; go.className = 'ota-go';
    go.textContent = 'Обновить сейчас';
    row.appendChild(go);
  }
  box.appendChild(a); box.appendChild(b); box.appendChild(row);
}

async function mount(root){
  style();
  const box = (root || document).querySelector('#ota-box');
  if (!box || box._ota) return;
  box._ota = true;
  let st = await status();
  paint(box, st);
  box.addEventListener('click', async e => {
    const btn = e.target.closest('[data-ota]'); if (!btn) return;
    e.preventDefault(); e.stopPropagation();
    if (btn.dataset.ota === 'check'){
      paint(box, Object.assign({}, st, {checking:true}), 'Проверяю…');
      st = await check();
      const r = st.result;
      const note = r === 'downloaded' ? 'Обновление ' + st.pending + ' скачано. Перезапусти приложение или нажми «Обновить сейчас»'
        : r === 'uptodate' ? 'У тебя последняя версия'
        : r === 'incompatible' ? (st.error || 'Для этой версии нужно переустановить приложение')
        : (st.error || 'Не получилось проверить, попробую позже');
      paint(box, st, note);
    } else if (btn.dataset.ota === 'apply'){
      btn.disabled = true; btn.textContent = 'Обновляю…';
      const r = await apply();
      if (!r.ok){ st = await status(); paint(box, st, 'Обновление уже применено или пропало'); }
      else if (!NATIVE){ st = await status(); paint(box, st, 'Обновлено (проба в браузере)'); }
    }
  });
}

function status(){ return call('otaStatus'); }
function check(){ return call('otaCheck'); }
function apply(){ return call('otaApply'); }

/* ---------- события натива и стартовая проверка ---------- */
window.__otaEvent = ev => {
  if (ev && ev.type === 'downloaded'){
    once('ota_toast_' + ev.version, () => toast('Вышло обновление, перезапусти приложение'));
    const box = document.getElementById('ota-box');
    if (box && box._ota) status().then(st => paint(box, st));
  }
};
setTimeout(() => {
  status().then(st => {
    if (st.pending) once('ota_toast_' + st.pending, () => toast('Вышло обновление, перезапусти приложение'));
    else if (st.rolledBack) once('ota_back_' + st.rolledBack, () => toast('Обновление не запустилось, вернулась прошлая версия'));
  });
}, 2500);

window.OTA = {status, check, apply, line, html, mount, toast};
})();
