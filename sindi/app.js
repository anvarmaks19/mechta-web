/* Логика приложения: план, тренировка, разбор техники, история */
{
const $=id=>document.getElementById(id), DAY=864e5;
const EXI={pull:['Подтягивания','подтягиваний'],neg:['Негативные','негативных'],push:['Отжимания','отжиманий'],knee:['С колен','отжиманий с колен'],squat:['Приседания','приседаний']};
/* план на 6 недель меряем шестыми долями недели: тренировка при 2 разах даёт 3 доли, при 3 разах 2. Частота записана в самой тренировке (w.f, у старых её нет = 2),
   поэтому смена 2/3 посреди плана ничего не сбивает. Та же арифметика в js/room.js. */
const DAYS={2:[1,4],3:[1,3,5]}, DTXT={2:'понедельник и четверг',3:'понедельник, среда и пятница'}, PEND=36;
const minAt=u=>[10,15,20][Math.min(2,Math.floor(u/12))], unit=f=>f===3?2:3;
const LEVELS=[[['neg',3],['knee',10],['squat',15]],[['pull',3],['push',10],['squat',15]],[['pull',5],['push',10],['squat',15]]];
const plural=(n,a,b,c)=>{n=Math.abs(n);const d=n%100,e=n%10;return d>10&&d<20?c:e===1?a:e>1&&e<5?b:c;};
const rw=n=>plural(n,'круг','круга','кругов'), mmss=s=>{s=Math.max(0,Math.ceil(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
const MON='января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split(' '), WD=['воскресенье','понедельник','вторник','среда','четверг','пятница','суббота'];
const dm=t=>{const d=new Date(t);return d.getDate()+' '+MON[d.getMonth()];}, day0=t=>{const d=new Date(t);d.setHours(0,0,0,0);return +d;};

/* ---------- хранение: сразу в телефоне, следом в базе ---------- */
const KEY='cindy.v1';
/* в приложении для айфона данные, голос и экран ведёт сам телефон */
const N=window.__native||null, HOST=window.__host||null, NA=N&&!HOST; /* HOST: «Синди» живёт разделом внутри «Мечты» */
const tell=m=>HOST?parent.postMessage({sindi:m},'*'):window.webkit.messageHandlers.app.postMessage(m);
const ls=N?{get:k=>{try{return JSON.parse(N[k]);}catch{return null;}},set:(k,v)=>{N[k]=v==null?null:JSON.stringify(v);tell({t:'save',k,v:N[k]});}}:{get:k=>{try{return JSON.parse(localStorage.getItem(k));}catch{return null;}},set:(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v));}catch{}}};
const S=Object.assign({state:{},stateAt:0,w:{},dirty:{},gone:{}},ls.get(KEY)||{});
const st=()=>Object.assign({items:null,level:null,test:null,testAt:0,testN:0,voice:true,beep:true,warm:true,tap:'ex',loud:true,freq:2,ask3:false},S.state);
let db=null, syncing=false, again=false;
const save=()=>ls.set(KEY,S);
const setState=p=>{S.state={...st(),...p};S.stateAt=Date.now();S.dirty._state=1;save();sync();};
const ok=w=>w&&isFinite(w.at)&&isFinite(w.rounds)&&isFinite(w.min)&&Array.isArray(w.items)&&w.items.every(i=>EXI[i[0]]);
const list=()=>Object.values(S.w).filter(ok).sort((a,b)=>a.at-b.at);
async function sync(){ if(!db) return; if(syncing){again=true;return;} syncing=true;
  try{ for(const k of Object.keys(S.dirty)){ if(k==='_state'){ const at=S.stateAt; await db.doc('app/state').set({...S.state,at}); if(S.stateAt===at) delete S.dirty[k]; } else if(S.w[k]){ const c=JSON.stringify(S.w[k]); await db.doc('workouts/'+k).set(JSON.parse(c)); if(JSON.stringify(S.w[k])===c) delete S.dirty[k]; } else delete S.dirty[k]; }
    for(const k of Object.keys(S.gone)){ await db.doc('workouts/'+k).delete(); delete S.gone[k]; } }catch(e){ console.log('sync',e&&e.message); }
  syncing=false; save(); if(again){again=false;sync();} }
async function boot(){ try{ db=await window.claude?.use?.('db')||null; }catch{} if(!db) return;
  try{ const s=await db.doc('app/state').get(); if(s.exists){ const d=s.data(); if((+d.at||0)>S.stateAt&&!S.dirty._state){ const {at,...r}=d; S.state=r; S.stateAt=+at; } }
    db.collection('workouts').onSnapshot(q=>{ const seen={}; q.docs.forEach(x=>{ seen[x.id]=1; if(!S.dirty[x.id]&&!S.gone[x.id]){ const v=x.data(); if(ok(v)) S.w[x.id]={...v,id:x.id}; } }); if(!q.metadata?.fromCache) for(const k in S.w) if(!seen[k]&&!S.dirty[k]) delete S.w[k]; save(); if(!W&&!FIN) draw(); });
    draw(); sync(); }catch(e){ console.log('db',e&&e.message); } }
addEventListener('online',()=>sync());

/* ---------- звук ---------- */
let AC=null, bufs={}, cur=null, queue=[];
function audio(){ if(HOST) mute(); if(NA){ AC=AC||{state:'running',resume(){}}; return; } try{ if(!AC){ AC=new (window.AudioContext||window.webkitAudioContext)(); get('cues'); } if(AC.state!=='running') AC.resume(); }catch{} }
const mute=()=>{ try{ navigator.audioSession.type=st().loud?'playback':'ambient'; }catch{} };
const B64=n=>new Promise((y,q)=>{ const s=document.createElement('script'); s.src='v-'+n+'.js'; s.onload=()=>{ const t=atob(window.__b64[n+'.mp3']), a=new Uint8Array(t.length); for(let i=0;i<t.length;i++) a[i]=t.charCodeAt(i); delete window.__b64[n+'.mp3']; s.remove(); y(a.buffer); }; s.onerror=q; document.head.append(s); });
const asked={}, get=n=>{ if(NA){ bufs[n]=1; return; } if(asked[n]) return; asked[n]=1; (HOST?B64(n):fetch(n+'.mp3').then(r=>r.arrayBuffer())).then(b=>new Promise((y,q)=>AC.decodeAudioData(b,y,q))).then(b=>{bufs[n]=b;}).catch(()=>{asked[n]=0;}); };
const hush=()=>{queue=[];const c=cur;cur=null;try{c&&c.stop();}catch{}};
function voice(set,key){ const m=set==='cues'?VOICE.cues[key]:VOICE.coach[set.slice(6)]?.[key]; if(NA&&m&&AC){ const s={id:++vid0,stop(){ s.id===vid0&&tell({t:'hush'}); }}; cur=s; tell({t:'voice',f:set,s:Math.max(0,m[0]-.03),d:m[1]+.1,id:s.id}); return true; } if(!m||!AC||!bufs[set]||AC.state!=='running') return false; const s=AC.createBufferSource(); s.buffer=bufs[set]; s.connect(AC.destination); s.start(0,Math.max(0,m[0]-.03),m[1]+.1); cur=s; s.onended=()=>{ if(cur===s){cur=null; const n=queue.shift(); if(n) voice('cues',n);} }; return true; }
let vid0=0; window.__voiceEnd=id=>{ if(cur&&cur.id===id){ cur=null; const n=queue.shift(); if(n) voice('cues',n); } };
const say=(...k)=>{ if(!st().voice) return; hush(); queue=k.slice(1); voice('cues',k[0]); };
const beep=(f=880,d=.09,v=.25)=>{ if(NA){ if(st().beep) tell({t:'beep',f,d,v}); return; } if(!st().beep||!AC||AC.state!=='running') return; const o=AC.createOscillator(),g=AC.createGain(),t=AC.currentTime; o.frequency.value=f; o.type='triangle'; g.gain.setValueAtTime(v,t); g.gain.exponentialRampToValueAtTime(.001,t+d); o.connect(g).connect(AC.destination); o.start(t); o.stop(t+d); };
let lock=null, vid=null;
let failed=false; if(HOST) addEventListener('message',e=>{ if(e.source===parent&&e.data&&e.data.awakeFail){ failed=true; if(W&&!W.paused) awake(true); } });
async function awake(on){ if(NA||HOST&&!failed) return tell({t:'awake',on}); if(on){ try{ if(HOST) throw 0; lock=await navigator.wakeLock.request('screen'); }catch{ if(!vid){ vid=document.createElement('video'); Object.assign(vid,{src:'awake.mp4',muted:true,loop:true,playsInline:true}); if(HOST){ vid.src=window.__b64['awake.mp4']; vid.muted=false; vid.loop=false; vid.volume=.01; vid.ontimeupdate=()=>{ if(vid.currentTime>2) vid.currentTime=.2; }; } vid.setAttribute('playsinline',''); vid.style.cssText='position:fixed;width:2px;height:2px;opacity:.01;left:0;top:0;pointer-events:none'; document.body.append(vid);} vid.play().catch(()=>{}); } } else { try{lock&&lock.release();}catch{} lock=null; vid&&vid.pause(); } }
document.addEventListener('visibilitychange',()=>{ if(!document.hidden&&W&&!W.paused){ awake(true); AC&&AC.resume(); } });

/* ---------- 3D ---------- */
let G=null; const box=$('stagebox');
const put=id=>{ const s=$(id); if(box.parentNode!==s) s.prepend(box); };
async function load3d(){ const f=[['three.min.js',670],['body.js',750],['man.js',19],['stage.js',28]], tot=3300; let d=0; const bar=$('load').querySelector('b'), up=x=>{d+=x;bar.style.width=Math.min(100,d/tot*100)+'%';}; up(90);
  try{ for(const [u,k] of f){ await new Promise((y,n)=>{const s=document.createElement('script');s.src=u;s.onload=y;s.onerror=n;document.head.append(s);}); up(k); }
    const g=new StageLib.Stage($('cv'),$('chips')); await g.load(); G=g; $('load').remove(); scene(); let last=0; const loop=t=>{ requestAnimationFrame(loop); if(document.hidden||tab==='prog'&&!W&&!FIN) return; if(W&&t-last<30) return; const dt=(t-last)/1000; last=t; g.step(dt); if(tab==='tech'&&!W) lesson.tick(); }; requestAnimationFrame(loop);
  }catch(e){ console.log(e); const l=$('load'); if(l) l.textContent='3D на этом устройстве не запустилось. Таймер, счётчик и план работают как обычно.'; } }
/* что показывает человек на текущем экране */
let show=0, showT=null;
function scene(){ if(N) tell({t:'bar',light:!!W||!FIN&&(tab!=='home'||!!$('load'))}); clearTimeout(showT); if(!G) return; G.dir=1; G.shift=0; G.spin=0; G.chipBottom=12; $('slot-tech').className='slot';
  if(FIN){ G.set('win',{view:'main'}); return; }
  if(W){ workScene(); return; }
  if(tab==='home'){ const it=items(), seq=['idle',it[0][0],it[1][0],it[2][0]]; const next=()=>{ if(tab!=='home'||W||FIN) return; const e=seq[show++%4]; G.set(e); showT=setTimeout(next,e==='idle'?4200:e==='neg'?7600:6600); }; show=0; next(); }
  if(tab==='tech') tech.apply(); }

/* ---------- экраны ---------- */
let tab='home', W=null, FIN=null;
const items=()=>st().items||LEVELS[st().level??0];
const go=t=>{ tab=t; lesson.stop(); for(const s of ['home','tech','prog']) $(s).classList.toggle('on',s===t); document.querySelectorAll('#nav button').forEach(b=>b.dataset.s===t?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current')); put(t==='tech'?'slot-tech':'slot-home'); draw(); scene(); };
$('nav').onclick=e=>{const b=e.target.closest('button'); if(b) go(b.dataset.s);};
const draw=()=>{ if(tab==='home') home(); if(tab==='tech') tech.draw(); if(tab==='prog') prog(); };
const planList=()=>list().filter(w=>w.plan), planDone=()=>planList().length, freq=()=>st().freq===3?3:2;
const units=l=>l.reduce((a,w)=>a+unit(w.f),0);
/* предложить 3 раза: один раз за всё время, после двух недель и четырёх тренировок, если последняя не была тяжёлой */
const offer3=()=>{ const l=planList(); return freq()===2&&!st().ask3&&l.length>=4&&Math.round((day0(Date.now())-day0(l[0].at))/DAY)>=14&&l[l.length-1].feel!=='hard'; };
const setFreq=f=>setState({freq:f,ask3:true});
function when(){ const l=list().filter(w=>w.plan), last=l.length?l[l.length-1].at:0, today=day0(Date.now()); let d=today; const first=+new Date(2027,0,4); if(!l.length&&d<first) d=first; if(day0(last)===today) d+=DAY;
  for(let i=0;i<8;i++){ const x=new Date(d), w=x.getDay(); if(DAYS[freq()].includes(w)&&d-day0(last)>=1.5*DAY) break; x.setDate(x.getDate()+1); d=day0(x); }
  const diff=Math.round((d-today)/DAY); return {txt:diff===0?'сегодня':diff===1?'завтра':WD[new Date(d).getDay()]+', '+dm(d), diff, fresh:last&&today-day0(last)<=DAY}; }
let testN=0;
function home(){ const s=st(), el=$('today'); if(s.level==null){ el.innerHTML=`<h2>Сколько раз подтянешься чисто?</h2><p class="sub mt" style="margin-top:6px">Подбородок над перекладиной, без раскачки. По этому числу подберу вариант.</p><div class="step"><button id="t-" aria-label="Меньше">−</button><b class="num" id="tn">${testN}</b><button id="t+" aria-label="Больше">+</button></div><button class="cta" id="tok">Подобрать тренировку</button>`;
    const set=d=>{testN=Math.min(40,Math.max(0,testN+d));$('tn').textContent=testN;}; $('t-').onclick=()=>set(-1); $('t+').onclick=()=>set(1); $('tok').onclick=()=>{ const lv=testN===0?0:testN<5?1:2; setState({level:lv,test:testN,testAt:Date.now(),testN:planDone(),items:LEVELS[lv]}); draw(); scene(); }; return; }
  const pl=planList(), n=pl.length, u=units(pl), min=minAt(u), total=n+Math.ceil((PEND-u)/unit(freq())), w=when(), it=items(), best=bestFor(min,it), offer=offer3(), step=Math.floor(u/12), retest=!offer&&n>0&&step>Math.floor(units(pl.slice(0,-1))/12)&&step<=3&&s.testN<n&&s.level<2;
  el.innerHTML=`<h2>${u<PEND?`Тренировка ${n+1} из ${total}`:'План пройден, держим форму'}</h2><p class="sub">${min} минут. ${w.diff===0?'По плану сегодня':`По плану ${w.txt}`}${w.fresh&&w.diff?', мышцам нужен день отдыха':''}</p>
  <div class="trio">${it.map(([k,q])=>`<button data-k="${k}"><b class="num">${+q}</b>${EXI[k][1]}</button>`).join('')}</div>
  ${offer?`<div class="offer"><b>Две недели позади. Перейдём на 3 раза в неделю?</b><p class="sub">Понедельник, среда, пятница. Поменять можно в настройках.</p><div class="row"><button class="ghost" id="f2">Оставить 2</button><button class="ghost yes" id="f3">Перейти на 3</button></div></div>`:''}
  ${retest?`<button class="ghost" id="ret" style="width:100%;margin-bottom:10px">Ты вырос. Проверить подтягивания заново</button>`:''}
  <button class="cta" id="start">Начать ${min} минут</button><div class="row mt"><button class="ghost" id="short">Только 2 минуты</button><button class="sw" role="switch" aria-checked="${s.warm}" id="warm" style="justify-content:flex-end;gap:10px"><span>Разминка</span><i></i></button></div>${offer?'':`<p class="sub mt" style="font-size:15px">${best?`Рекорд на ${min} минут: ${score(best)}. `:''}${TIPS[Math.floor(day0(Date.now())/DAY)%TIPS.length]}</p>`}`;
  if(offer){ $('f3').onclick=()=>{setFreq(3);home();}; $('f2').onclick=()=>{setFreq(2);home();}; }
  el.querySelectorAll('.trio button').forEach(b=>b.onclick=()=>{tech.ex=b.dataset.k;tech.v='main';tech.only=null;lesson.i=0;go('tech');});
  $('start').onclick=()=>begin(min,true); $('short').onclick=()=>begin(2,false); $('warm').onclick=()=>{setState({warm:!s.warm});home();}; if(retest) $('ret').onclick=()=>{testN=s.test||0;setState({level:null});draw();}; }
const per=it=>it.reduce((a,i)=>a+ +i[1],0), val=w=>w.rounds+(+w.extra||0)/per(w.items), score=w=>`${+w.rounds}\u00a0${rw(w.rounds)}${+w.extra?` + ${+w.extra}`:''}`;
const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x[0]===b[i][0]&&+x[1]===+b[i][1]);
const bestFor=(min,it,skip)=>list().filter(w=>w.min===min&&w.id!==skip&&(!it||same(w.items,it))).sort((a,b)=>val(b)-val(a))[0];

/* ---------- урок: главы с голосом, ошибка рядом с правильным вариантом ---------- */
const I={play:'<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12.5-7.5z"/></svg>',stop:'<svg viewBox="0 0 24 24"><path d="M6 5h4.2v14H6zM13.8 5H18v14h-4.2z"/></svg>',prev:'<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',next:'<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>'};
const GR={how:'Как делать, шаг за шагом',bad:'Ошибки и как исправить',tip:'Советы'}, wide=e=>e==='push'||e==='knee';
const lesson={ on:false,i:0,t0:0,dur:1,done:0,
  get list(){ return COURSE[tech.ex]; },
  play(i){ audio(); this.on=true; this.i=i; tech.only=null; this.done=0; const set='coach-'+tech.ex; if(AC) get(set); hush(); this.wait=st().voice&&AC&&!bufs[set]?performance.now():0; const m=VOICE.coach[tech.ex][i]; this.dur=m[1]+.9; this.t0=performance.now(); this.view(); if(!this.wait) this.speak(); tech.paint(); },
  speak(){ if(st().voice) voice('coach-'+tech.ex,String(this.i)); },
  view(){ if(!G) return; const c=this.list[this.i], sl=$('slot-tech'); G.spin=0; sl.className='slot'+(c.c?' cmp'+(wide(tech.ex)?' v':''):c.f?' one':'');
    if(c.map){ tech.map(); return; }
    G.set(tech.ex,{view:c.v||'main',hold:c.hp!=null?StageLib.EX[tech.ex].phase(c.hp):c.h??null,holdP:c.hp??null,speed:c.s||(c.c?.75:1),cmp:c.c,guide:c.f||c.ln,range:c.r,force:c.h==null&&c.hp==null}); },
  tick(){ if(!this.on) return; if(this.wait){ if(bufs['coach-'+tech.ex]||performance.now()-this.wait>8000){ this.wait=0; this.t0=performance.now(); this.speak(); } else return; }
    const p=(performance.now()-this.t0)/1000/this.dur, b=$('pg')?.children[this.i]?.firstChild; if(b) b.style.width=Math.min(100,p*100)+'%'; if(p>=1){ if(this.i+1<this.list.length) this.play(this.i+1); else { this.stop(); this.i=0; tech.paint(); tech.apply(); } } },
  stop(){ if(!this.on) return; this.on=false; hush(); } };
const tech={ ex:'pull', v:'main', slow:false, only:null,
  map(only){ const pull=this.ex==='pull'||this.ex==='neg'; G.set('idle',{heat:StageLib.HEAT[this.ex],only,view:only?StageLib.SIDE[only]:pull?'back':'front'}); G.spin=only?0:.5; if(only) G.zoom=.92; },
  apply(){ if(!G) return; $('slot-tech').className='slot'; G.spin=0; if(this.only) return this.map(this.only); G.set(this.ex,{view:this.v,speed:this.slow?.45:1}); },
  draw(){ const T=[['pull','Подтягивания'],['neg','Негативные'],['push','Отжимания'],['knee','С колен'],['squat','Приседания'],['circles','Круги руками'],['jacks','Звёздочка']];
    $('texs').innerHTML=T.map(([k,n])=>`<button data-k="${k}" aria-pressed="${k===this.ex}">${n}</button>`).join(''); $('texs').onclick=e=>{const b=e.target.closest('button'); if(!b) return; lesson.stop(); lesson.i=0; this.ex=b.dataset.k; this.only=null; this.v='main'; this.draw(); this.apply();}; const cur=$('texs').querySelector('[aria-pressed=true]'); $('texs').scrollLeft=cur.offsetLeft-$('texs').offsetLeft-60;
    const L=COURSE[this.ex], min=Object.values(VOICE.coach[this.ex]).reduce((a,x)=>a+x[1]+.9,0); this.total=mmss(min); const row=(c,i)=>`<button data-c="${i}" class="${c.g}"><i></i>${c.t}</button>`;
    const grp=g=>{ const r=L.map((c,i)=>[c,i]).filter(([c])=>g==='bad'?c.g==='bad'||c.g==='fix':c.g===g); return r.length?`<div class="ch"><h3>${GR[g]}</h3>${r.map(([c,i])=>row(c,i)).join('')}</div>`:''; };
    $('tsheet').scrollTop=0; $('tsheet').innerHTML=`<div class="play"><button class="pp" id="pp"></button><p id="pt"></p><button class="nx" id="pv" aria-label="Предыдущая глава">${I.prev}</button><button class="nx" id="nx" aria-label="Следующая глава">${I.next}</button></div><div id="pg">${L.map(()=>'<i><b></b></i>').join('')}</div>
    <div class="seg mt" id="vs">${[['main','Общий вид'],['front','Спереди'],['side','Сбоку'],['back','Сзади']].map(([k,n])=>`<button data-v="${k}">${n}</button>`).join('')}<button id="slow">Медленно</button></div>
    ${grp('how')}${grp('bad')}${grp('tip')}<div class="mus" id="mus"><h3>Куда действует</h3><p class="sub" style="font-size:14px;margin-bottom:4px">Нажми на мышцу, и загорится только она.</p>${Object.entries(StageHEAT(this.ex)).map(([k,v])=>`<button data-m="${k}" class="${v>=.7?'h':''}"><span>${MN[k]}</span><i><b style="width:${v*100}%"></b></i></button>`).join('')}</div>`;
    $('tsheet').onclick=e=>{ const b=e.target.closest('button'); if(!b) return; const n=L.length, d=b.dataset;
      if(b.id==='pp'){ if(lesson.on){ lesson.stop(); this.paint(); this.apply(); } else lesson.play(lesson.i); return; }
      if(b.id==='pv'||b.id==='nx') return lesson.play(Math.max(0,Math.min(n-1,lesson.i+(b.id==='nx'?1:-1))));
      if(d.c) { lesson.play(+d.c); $('tsheet').scrollTo({top:0,behavior:'smooth'}); return; }
      lesson.stop(); if(d.v){ this.v=d.v; this.only=null; } if(b.id==='slow'){ this.slow=!this.slow; this.only=null; } if(d.m){ this.only=this.only===d.m?null:d.m; } this.paint(); this.apply(); };
    this.paint(); },
  paint(){ if(!$('pp')) return; const L=COURSE[this.ex], c=L[lesson.i]; $('pp').innerHTML=lesson.on?I.stop:I.play; $('pp').setAttribute('aria-label',lesson.on?'Остановить':'Смотреть разбор'); $('pt').innerHTML=lesson.on||lesson.i?`${c.t}<small>${c.g==='bad'?'Ошибка':c.g==='fix'?'Как исправить':c.g==='tip'?'Совет':'Шаг'}, ${lesson.i+1} из ${L.length}</small>`:`Смотреть разбор<small>Голос и показ, ${this.total}</small>`;
    [...$('pg').children].forEach((x,j)=>x.firstChild.style.width=j<lesson.i&&(lesson.on||lesson.i)?'100%':'0'); $('tsheet').querySelectorAll('[data-c]').forEach(b=>b.classList.toggle('cur',lesson.on&&+b.dataset.c===lesson.i)); $('vs').querySelectorAll('[data-v]').forEach(b=>b.setAttribute('aria-pressed',!lesson.on&&!this.only&&b.dataset.v===this.v)); $('slow').setAttribute('aria-pressed',this.slow); $('mus').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',this.only===b.dataset.m)); } };
const MN={biceps:'Бицепс',triceps:'Трицепс',delt:'Передняя дельта',reardelt:'Задняя дельта',forearm:'Предплечья',chest:'Грудь',traps:'Середина спины',lats:'Широчайшие',lower_back:'Поясница',abs:'Пресс',obliques:'Косые живота',glutes:'Ягодицы',quads:'Перед бедра',hams:'Зад бедра',calves:'Икры'};
const _h={pull:{lats:1,biceps:.82,traps:.75,reardelt:.62,forearm:.5,abs:.32},push:{chest:1,triceps:.85,delt:.75,abs:.45,obliques:.32},squat:{quads:1,glutes:.95,hams:.55,lower_back:.45,calves:.35,abs:.3},circles:{delt:.9,reardelt:.75,traps:.6},jacks:{calves:.85,delt:.7,quads:.5,glutes:.4}}; const StageHEAT=e=>_h[e==='neg'?'pull':e==='knee'?'push':e];
const TIPS=['Белок в каждом приёме пищи: мясо, яйца, творог, фасоль. Из него строятся мышцы.','Сон от 7 часов. Мышцы растут ночью, а не на перекладине.','Последнюю плотную еду убери за 2 часа до тренировки.','Начни круги медленнее, чем хочется. Быстрый старт съедает середину.','Между тренировками нужен день отдыха, иначе силы не успевают вернуться.','Дели подтягивания заранее: 3 и 2. Отказ стоит дороже паузы.','Пей воду до тренировки, а не литр во время неё.','Лёгкая боль в мышцах на второй день нормальна. Острая боль в суставе означает стоп.','Чистый повтор лучше двух грязных. Рекорд считается только из чистых.','Нет сил? Две минуты тоже считаются. Главное, не оборвать привычку.','Выдыхай на усилии: вверх на перекладине, вверх от пола, вверх из приседа.','После круга встань, опусти плечи и сделай два глубоких вдоха.'];

/* ---------- тренировка ---------- */
const WARM=[['circles',30,'Круги руками вперёд'],['circles',30,'Круги руками назад'],['jacks',45,'Звёздочка, легко'],['squat',45,'Медленные приседания'],['idle',30,'Встряхни руки, подыши']];
const LIVE='cindy.live';
function begin(min,plan){ audio(); const s=st(), it=items().map(x=>[...x]); W={min,plan,f:freq(),items:it,phase:s.warm&&min>2?'warm':'ready',t0:Date.now(),off:0,paused:0,taps:[],said:{},wi:-1,ghost:bestFor(min,it)||null}; open(); }
function open(){ lesson.stop(); $('work').classList.add('on'); put('slot-work'); awake(true); clearInterval(open.iv); open.iv=setInterval(tick,100); scene(); tick(true); }
const el=()=>((W.paused||Date.now())-W.t0)/1000;
const keep=()=>ls.set(LIVE,W&&{...W,ghost:null});
const phase=p=>{ W.phase=p; W.t0=Date.now(); W.wi=-1; W.said={}; keep(); scene(); };
const pos=()=>{ const n=W.taps.length; return {r:Math.floor(n/3),i:n%3}; };
function workScene(){ if(W.phase==='warm'){ const w=WARM[Math.max(0,W.wi)]; G.set(w[0],{speed:w[0]==='squat'?.7:1,playing:!W.paused}); return; } const [k]=W.items[pos().i]; G.set(k,{playing:!W.paused&&W.phase==='work',view:'main',speed:1}); }
function tick(force){ if(!W) return; const t=el(), bar=$('bar').firstChild; $('pause').textContent=W.paused?'Продолжить':'Пауза';
  if(W.phase==='warm'){ let a=0,i=0; while(i<WARM.length&&t>=a+WARM[i][1]) a+=WARM[i++][1]; if(i>=WARM.length){ say('w5'); return phase('ready'); } const w=WARM[i]; if(i!==W.wi){ W.wi=i; say('w'+i); scene(); if(G) G.dir=i===1?-1:1; }
    $('clock').textContent=mmss(a+w[1]-t); $('ghost').textContent=w[2]; $('rounds').textContent=(i+1)+'/5'; $('rl').textContent='разминка'; bar.style.width=t/180*100+'%'; $('pips').innerHTML=WARM.map((_,j)=>`<i class="${j<i?'d':j===i?'c':''}"></i>`).join(''); face('Дальше','Пропустить это движение'); $('undo').textContent='К тренировке'; $('cd').classList.remove('on'); return; }
  $('undo').textContent='Отменить';
  if(W.phase==='ready'){ const left=10-t, n=Math.ceil(left); $('clock').textContent=mmss(W.min*60); $('ghost').textContent=W.ghost?`Рекорд: ${score(W.ghost)}`:'Темп спокойный, на все минуты'; $('rounds').textContent='0'; $('rl').textContent='кругов'; bar.style.width=0; pips(); face('Положи телефон на пол','Старт через '+Math.max(1,n));
    if(left<=0){ $('cd').classList.remove('on'); beep(1320,.35,.35); say('go',W.items[0][0]); return phase('work'); } if(n!==W.said.n){ W.said.n=n; if(n===9&&!W.said.r){W.said.r=1;say('ready');} if(n<=3){ beep(660); say(['','one','two','three'][n]); } } $('cd').textContent=n<=5?n:''; $('cd').classList.toggle('on',n<=5); return; }
  const tot=W.min*60, left=tot-t, p=pos(); $('cd').classList.remove('on'); $('clock').textContent=mmss(left); bar.style.width=Math.min(100,t/tot*100)+'%'; $('rounds').textContent=p.r; $('rl').textContent=rw(p.r); pips();
  const [k,q]=W.items[p.i]; if(st().tap==='round') face('Круг сделан',W.items.map(i=>i[1]).join(' · ')); else face(`${+q} ${EXI[k][1]}`,'Сделал, нажми сюда');
  if(W.ghost?.splits?.length){ const g=W.ghost.splits.filter(x=>x<=t).length, d=W.taps.length-g; $('ghost').textContent=d===0?'Идёшь вровень с рекордом':d>0?`Впереди рекорда на ${d} ${plural(d,'подход','подхода','подходов')}`:`До рекорда ${-d} ${plural(d,'подход','подхода','подходов')}`; } else $('ghost').textContent=W.taps.length>2?`Круг в среднем ${mmss(t/(W.taps.length/3))}`:'Дыши ровно, не спеши';
  if(!W.paused){ const c=(id,cond,f)=>{ if(cond&&!W.said[id]){ W.said[id]=1; if(!force) f(); } }; if(W.min>=5) c('half',t>=tot/2,()=>say('half')); if(W.min>=5) c('minute',left<=60,()=>say('minute')); c('ten',left<=10,()=>say('ten')); if(left<=3&&left>0&&W.said.b!==Math.ceil(left)){ W.said.b=Math.ceil(left); beep(660); } if(left<=0) finish(tot); } }
let faceS=''; const face=(a,b)=>{ if(faceS===a+b) return; faceS=a+b; $('tap').innerHTML=`<div class="num">${a}</div><span>${b}</span>`; $('tap').firstChild.style.fontSize=a.length>14?'38px':''; };
let pipS=''; const pips=()=>{ const i=pos().i, k=W.phase+i; if($('pips').children.length===3&&pipS===k) return; pipS=k; $('pips').innerHTML=[0,1,2].map(j=>`<i class="${W.phase==='work'?(j<i?'d':j===i?'c':''):''}"></i>`).join(''); };
let lastTap=0, cueN=0; const cue=k=>{ cueN++; return cueN%2?k+'_'+(1+(cueN>>1)%3):k; };
$('tap').onclick=()=>{ audio(); if(!W) return; if(W.paused) return $('pause').click(); if(W.phase==='warm'){ let a=0; for(let i=0;i<=W.wi;i++) a+=WARM[i][1]; W.t0=Date.now()-a*1000; return tick(); } if(W.phase==='ready'){ W.t0=Math.min(W.t0,Date.now()-6800); return tick(); }
  const now=Date.now(); if(now-lastTap<450) return; lastTap=now; const t=+el().toFixed(1); if(st().tap==='round') while(true){ W.taps.push(t); if(W.taps.length%3===0) break; } else W.taps.push(t); keep(); const p=pos(); beep(p.i?880:1180,.12,.3); if(N) tell({t:'haptic'}); try{navigator.vibrate?.(30);}catch{} if(p.i===0){ const r=W.ghost?.splits, ah=r&&W.taps.length>r.length&&!W.said.ah&&W.ghost.min===W.min; if(ah){W.said.ah=1;} say(...(ah?['record']:VOICE.cues['r'+p.r]?['r'+p.r]:[]),...(st().tap==='round'?[]:[cue(W.items[0][0])])); } else say(cue(W.items[p.i][0])); scene(); tick(); };
$('undo').onclick=()=>{ if(!W) return; if(W.phase==='warm') return phase('ready'); if(W.phase!=='work'||!W.taps.length) return; if(st().tap==='round') W.taps.length=Math.max(0,(Math.ceil(W.taps.length/3)-1)*3); else W.taps.pop(); keep(); scene(); tick(); };
$('pause').onclick=()=>{ if(!W) return; audio(); if(W.paused){ W.t0+=Date.now()-W.paused; W.paused=0; awake(true); say('resume'); } else { W.paused=Date.now(); say('pause'); } keep(); if(G) G.playing=!W.paused; tick(); };
$('end').onclick=()=>{ if(!W) return; if(W.phase!=='work'||!W.taps.length) return ask('Выйти из тренировки?','Пока записывать нечего, просто закроем.','Выйти',()=>quit()); ask('Закончить сейчас?',`${mmss(el())} из ${mmss(W.min*60)}. Результат сохранится.`,'Закончить',()=>finish(el())); };
const shut=()=>{ clearInterval(open.iv); $('work').classList.remove('on'); $('cd').classList.remove('on'); faceS=pipS=''; awake(false); ls.set(LIVE,null); };
const quit=()=>{ hush(); shut(); W=null; go('home'); };
addEventListener('keydown',e=>{ if(W&&!$('ov').classList.contains('on')&&e.code==='Space'&&e.target===document.body){ e.preventDefault(); $('tap').click(); } if(e.key==='Escape') shutOv(); });
function finish(sec){ const p=pos(); let extra=0; for(let i=0;i<p.i;i++) extra+= +W.items[i][1]; const id='w'+Date.now().toString(36); FIN={id,at:Date.now(),min:W.min,sec:Math.round(sec),rounds:p.r,extra,items:W.items,plan:W.plan,f:W.f||2,splits:W.taps,feel:null}; const prev=bestFor(W.min,W.items); FIN.prev=prev?{...prev}:null; WORD=null; const rec=prev&&val(FIN)>val(prev); shut(); W=null; beep(1320,.5,.35); say('stop',...(rec?['record']:[])); put('slot-fin'); $('fin').classList.add('on'); commit(); scene(); fin(); if(HOST) tell({t:'fin'}); }
/* «Мечта» отвечает, можно ли засчитать тренировку как слово дня */
let WORD=null; if(HOST) addEventListener('message',e=>{ if(e.source===parent&&e.data&&e.data.word&&FIN){ WORD=e.data.word.mode?e.data.word:null; fin(); } });
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const commit=()=>{ const {prev,...w}=FIN; S.w[w.id]=w; S.dirty[w.id]=1; save(); sync(); };
function advice(f){ const p=f.prev, v=val(f); let s=!f.rounds&&!f.extra?'':p?(v>val(p)?`Рекорд. Было ${score(p)}.`:v===val(p)?'Ровно твой рекорд. В следующий раз ещё одно движение сверху.':`До рекорда ${score(p)}. Один ровный темп даёт больше, чем быстрый старт.`):`Первая точка есть. В следующий раз цель ${f.rounds+1}\u00a0${rw(f.rounds+1)}.`; if(f.feel==='hard') s+=' Было тяжело, поэтому начинай первые круги медленнее.'; if(f.feel==='easy') s+=' Было легко, значит можно ускорить первые круги.'; return s; }
function fin(){ const f=FIN, mx=per(f.items)-1, word=f.rounds||f.extra?WORD:null; $('fsheet').innerHTML=`<div class="res"><b class="num">${f.rounds}</b><span>${rw(f.rounds)}${f.extra?` и ещё ${f.extra}`:''}<br><span class="sub" style="font-size:15px;font-weight:500">${f.rounds*per(f.items)+f.extra} повторов за ${mmss(f.sec)}</span></span></div><p class="mt">${advice(f)}</p>
  <div class="mini mt"><span>Кругов</span><div><button data-a="rounds,-1" aria-label="Меньше кругов">−</button><b class="num">${f.rounds}</b><button data-a="rounds,1" aria-label="Больше кругов">+</button></div></div><div class="mini"><span>Повторов сверх круга</span><div><button data-a="extra,-1" aria-label="Меньше повторов">−</button><b class="num">${f.extra}</b><button data-a="extra,1" aria-label="Больше повторов">+</button></div></div>
  <div class="seg mt">${[['easy','Легко'],['ok','Нормально'],['hard','Тяжело']].map(([k,n])=>`<button data-f="${k}" aria-pressed="${f.feel===k}">${n}</button>`).join('')}</div>${word?`<p class="mt">${word.mode==='new'?'Слова на сегодня ещё нет. Тренировка подойдёт.':word.mode==='same'?`Твоё слово на сегодня: «${esc(word.promise)}».`:`Твоё слово на сегодня: «${esc(word.promise)}». Засчитать тренировку вместо него?`}</p><button class="cta mt" id="word">${word.mode==='same'?'Слово сдержано':'Засчитать как слово дня'}</button><button class="ghost" id="done" style="width:100%;margin-top:10px">${word.mode==='swap'?'Оставить как есть':'Просто закончить'}</button>`:`<p class="sub mt">${TIPS[(Math.floor(f.at/DAY)+5)%TIPS.length]}</p><button class="cta mt" id="done">Готово</button>`}`;
  $('fsheet').onclick=e=>{ const b=e.target.closest('button'); if(!b) return; if(b.id==='done'||b.id==='word'){ if(b.id==='word') tell({t:'word'}); hush(); $('fin').classList.remove('on'); FIN=null; return go('home'); } if(b.dataset.a){ const [k,d]=b.dataset.a.split(','); f[k]=Math.max(0,Math.min(k==='extra'?mx:99,f[k]+ +d)); } if(b.dataset.f) f.feel=b.dataset.f; commit(); fin(); }; }

/* ---------- прогресс ---------- */
/* клетки по неделям: сделанные с той частотой, с какой были, будущие с нынешней */
function planGrid(){ const l=planList(), wk=[[],[],[],[],[],[]]; let u=0; for(let i=0;u<PEND;i++){ wk[Math.floor(u/6)].push(`<i class="${i<l.length?'d':i===l.length?'n':''}">${minAt(u)}</i>`); u+=unit(i<l.length?l[i].f:freq()); }
  return wk.map((c,i)=>`<div><span>нед. ${i+1}</span>${c.join('')}</div>`).join(''); }
function prog(){ const l=list(), n=planDone(), best=l.slice().sort((a,b)=>val(b)-val(a))[0], reps=l.reduce((a,w)=>a+w.rounds*per(w.items)+(+w.extra||0),0), last=l.slice(-10), mx=Math.max(1,...last.map(val));
  const pace=l.filter(w=>w.min>=10&&w.sec>300).map(w=>val(w)/(w.sec/60)*20).sort((a,b)=>b-a)[0]||0; const recId=best&&best.id;
  $('prog').innerHTML=`<header><h1>Прогресс</h1><div class="big"><div><b class="num">${best?best.rounds:0}</b><span>лучший результат, ${rw(best?best.rounds:0)}</span></div><div><b class="num">${l.length}</b><span>${plural(l.length,'тренировка','тренировки','тренировок')}</span></div><div><b class="num">${reps}</b><span>${plural(reps,'повтор','повтора','повторов')} всего</span></div></div></header>
  <section><h2>Круги по тренировкам</h2>${last.length?`<div class="chart">${last.map(w=>`<div class="${w.id===recId?'rec':''}">${+w.rounds}<i style="height:${val(w)/mx*78}%"></i></div>`).join('')}</div><div class="lbl">${last.map(w=>`<span>${+w.min} мин</span>`).join('')}</div>`:`<p class="sub mt">Здесь вырастут столбики после первой тренировки. Одна точка появится уже через 2 минуты.</p>`}</section>
  <section><h2>План на 6 недель</h2><div class="plan">${planGrid()}</div><p class="sub mt">Число в клетке — минуты. Дни: ${DTXT[freq()]}, поменять можно в настройках. Пропустил, просто делай следующую, ничего не сгорает.</p></section>
  <section><h2>Дорога к результату Холланда</h2><div class="road"><b style="width:${Math.min(100,pace/27*100)}%"></b></div><p class="sub">${pace?`Твой темп: ${Math.floor(pace)} из 27 кругов за 20 минут.`:'У него 27 кругов за 20 минут. Твой темп появится после тренировки от 10 минут.'}</p></section>
  <section class="hist"><h2>История</h2>${l.length?l.slice().reverse().map((w,i)=>`<button data-i="${l.length-1-i}"><span><b>${dm(w.at)}</b><br><span class="sub">${+w.min} минут${w.feel?', '+({easy:'легко',ok:'нормально',hard:'тяжело'}[w.feel]||''):''}</span></span><span class="num">${score(w)}</span></button>`).join(''):'<p class="sub mt">Пока пусто.</p>'}</section>`;
  $('prog').querySelectorAll('.hist button').forEach(b=>b.onclick=()=>{ const w=l[+b.dataset.i]; ov(`<h2>${dm(w.at)}</h2><p class="mt">${score(w)} за ${mmss(w.sec||w.min*60)}</p><p class="sub">Круг: ${w.items.map(([k,q])=>`${+q} ${EXI[k][1]}`).join(', ')}</p><div class="row mt"><button class="ghost" id="hd" style="color:#b92a0e">Удалить</button><button class="ghost" id="hc">Закрыть</button></div>`); $('hc').onclick=shutOv; $('hd').onclick=()=>ask('Удалить тренировку?',`${dm(w.at)}, ${score(w)}. Вернуть не получится.`,'Удалить',()=>{delete S.w[w.id];delete S.dirty[w.id];S.gone[w.id]=1;save();sync();prog();}); }); }

/* ---------- окна ---------- */
const ov=h=>{$('osheet').innerHTML=h;$('ov').classList.add('on');}, shutOv=()=>$('ov').classList.remove('on'); $('ov').onclick=e=>{if(e.target===$('ov')) shutOv();};
const ask=(t,p,y,f)=>{ ov(`<h2>${t}</h2><p class="sub mt">${p}</p><div class="row mt"><button class="ghost" id="no">Нет</button><button class="cta" id="yes" style="font-size:18px;min-height:48px;border-radius:14px">${y}</button></div>`); $('no').onclick=shutOv; $('yes').onclick=()=>{shutOv();f();}; };
const remind=()=>{ if(N){ const r=st().remind; tell({t:'remind',at:r||null,days:DAYS[freq()]}); } };
window.__remindDenied=()=>{ setState({remind:null}); if($('rtime')||$('ov').classList.contains('on')) settings(); $('rmsg')&&($('rmsg').textContent='Телефон не разрешил уведомления. Включи их: Настройки, Синди, Уведомления.'); };
function settings(){ const s=st(), it=items().map(x=>[...x]); const sw=(k,n,v)=>`<button class="sw" role="switch" aria-checked="${v}" data-s="${k}"><span>${n}</span><i></i></button>`;
  ov(`<h2>Настройки</h2><h3 class="mt">Мой круг</h3>${it.map(([k,q],i)=>`<div class="mini"><span>${EXI[k][0]}</span><div><button data-q="${i},-1" aria-label="Меньше">−</button><b class="num">${+q}</b><button data-q="${i},1" aria-label="Больше">+</button></div></div>`).join('')}
  ${sw('neg','Негативные вместо обычных подтягиваний',it[0][0]==='neg')}${sw('knee','Отжимания с колен',it[1][0]==='knee')}<h3 class="mt">Тренировок в неделю</h3><div class="seg" style="margin-top:8px">${[[2,'2 раза: пн, чт'],[3,'3 раза: пн, ср, пт']].map(([f,n])=>`<button data-fr="${f}" aria-pressed="${freq()===f}">${n}</button>`).join('')}</div>${units(planList())<12?'<p class="sub" style="font-size:14px;margin-top:8px">Первые две недели лучше 2 раза: локти и плечи привыкают к турнику медленнее мышц.</p>':''}<h3 class="mt">Тренировка</h3>${sw('voice','Голос тренера',s.voice)}${sw('beep','Сигналы',s.beep)}${sw('tap','Одно нажатие за весь круг',s.tap==='round')}${N?`${sw('remind',freq()===3?'Напоминать в пн, ср и пт':'Напоминать в пн и чт',!!s.remind)}${s.remind?`<div class="mini"><span>Во сколько</span><input id="rtime" type="time" value="${s.remind}" style="font-size:20px;font-weight:700;background:var(--pale);border:0;border-radius:12px;padding:8px 12px"></div>`:''}<p class="sub" id="rmsg" style="font-size:14px"></p>`:''}<div class="row mt"><button class="ghost" id="rt">Пройти тест заново</button><button class="ghost" id="cl">Готово</button></div>${HOST?sw('loud','Голос и в беззвучном режиме',s.loud)+'<p class="sub" style="font-size:14px">Если включено, музыка из других приложений остановится.</p>':N?'':'<p class="sub mt" style="font-size:14px">Голос не слышно? Выключи беззвучный режим на телефоне.</p>'}`); if($('rtime')) $('rtime').onchange=e=>{ if(e.target.value){ setState({remind:e.target.value}); remind(); } };
  $('osheet').onclick=e=>{ const b=e.target.closest('button'); if(!b||!$('cl')) return; if(b.id==='cl'){ $('osheet').onclick=null; shutOv(); draw(); scene(); return; } if(b.id==='rt'){ $('osheet').onclick=null; testN=s.test||0; setState({level:null}); shutOv(); go('home'); return; }
    if(b.dataset.q){ const [i,d]=b.dataset.q.split(',').map(Number); it[i][1]=Math.max(1,Math.min(50,+it[i][1]+d)); setState({items:it}); } if(b.dataset.fr) setFreq(+b.dataset.fr); const k=b.dataset.s; if(k==='neg'){ it[0][0]=it[0][0]==='neg'?'pull':'neg'; setState({items:it}); } if(k==='knee'){ it[1][0]=it[1][0]==='knee'?'push':'knee'; setState({items:it}); } if(k==='voice'||k==='beep'||k==='loud') setState({[k]:!s[k]}); if(k==='loud') mute(); if(k==='remind'){ setState({remind:s.remind?null:'11:00'}); remind(); } if(k==='tap') setState({tap:s.tap==='round'?'ex':'round'}); const y=$('osheet').scrollTop; settings(); $('osheet').scrollTop=y; }; }
if(HOST){ const b=document.createElement('button'); b.id='back'; b.innerHTML='<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>Мечта'; const h=document.querySelector('#slot-home h1'), w=document.createElement('div'); h.before(w); w.append(b,h); b.onclick=()=>{ lesson.stop(); hush(); save(); tell({t:'exit'}); }; }
$('gear').onclick=()=>{ audio(); settings(); };
/* «?»: помощник открывается в «Мечте» поверх раздела; «Прогресс» перерисовывается, поэтому его кнопка живёт рядом с экранами */
if(HOST){ const mk=(p,c)=>{ const b=document.createElement('button'); b.className='ask '+c; b.textContent='?'; b.setAttribute('aria-label','Помощник: спросить, что непонятно'); p.append(b);
    b.onclick=()=>{ const step=tab==='tech'&&(lesson.on||lesson.i)?COURSE[tech.ex][lesson.i].t:''; if(lesson.on){ lesson.stop(); tech.paint(); tech.apply(); } hush(); tell({t:'help',tab,ex:tech.ex,step,circle:st().level==null?'ещё не подобран':items().map(([k,q])=>+q+' '+EXI[k][1]).join(', ')}); }; return b; };
  const g=$('gear'), w=document.createElement('div'); w.className='tools'; g.before(w); mk(w,'ic'); w.append(g); mk($('slot-tech'),'ic at'); mk($('app'),'ic pr');
  addEventListener('message',e=>{ const x=e.source===parent&&e.data&&e.data.show; if(!x||!COURSE[x]||W||FIN) return; tech.ex=x; tech.v='main'; tech.only=null; lesson.i=0; go('tech'); }); }

/* ---------- запуск ---------- */
put('slot-home'); draw(); boot(); load3d();
const live=ls.get(LIVE); if(live&&live.items&&Date.now()-live.t0<4*36e5){ W=live; W.ghost=bestFor(W.min,W.items)||null; if(!W.paused&&W.phase==='work'&&el()>W.min*60+600) W.paused=W.t0+W.min*6e4-1000; open(); }
tell&&N&&tell({t:'up'}); window.__app={get W(){return W;},get G(){return G;},S};
}
