/* Сцена: упражнения, свет, камера, подписи мышц */
{
const T = THREE, {Man, V3, axisQ, lerp, clamp, smooth} = ManLib;
const FLOOR = -.012, BAR = V3(0,2.20,0);
const MUS = {
  biceps:['Бицепс','upperarm_tw_l',[.315,1.325,.075]], triceps:['Трицепс','upperarm_tw_l',[.325,1.27,-.045]], delt:['Передняя дельта','clavicle_l',[.225,1.405,.075]], reardelt:['Задняя дельта','clavicle_l',[.225,1.41,-.05]],
  forearm:['Предплечье','lowerarm_l',[.43,1.17,.10]], chest:['Грудь','spine_03',[.10,1.31,.13]], traps:['Трапеция','spine_03',[.05,1.36,-.115]], lats:['Широчайшие','spine_03',[.145,1.22,-.09]],
  lower_back:['Поясница','spine_01',[.03,1.08,-.09]], abs:['Пресс','spine_01',[.035,1.10,.10]], obliques:['Косые','spine_01',[.12,1.09,.06]], glutes:['Ягодицы','pelvis',[.10,.92,-.135]],
  quads:['Квадрицепс','thigh_l',[.15,.73,.10]], hams:['Бицепс бедра','thigh_l',[.14,.69,-.085]], calves:['Икры','calf_l',[.18,.36,-.06]]
};
const HEAT = {
  pull:{lats:1,biceps:.82,traps:.75,reardelt:.62,forearm:.5,abs:.32},
  push:{chest:1,triceps:.85,delt:.75,abs:.45,obliques:.32},
  squat:{quads:1,glutes:.95,hams:.55,lower_back:.45,calves:.35,abs:.3},
  circles:{delt:.9,reardelt:.75,traps:.6}, jacks:{calves:.85,delt:.7,quads:.5,glutes:.4}, idle:{}, win:{}
};
HEAT.neg=HEAT.pull; HEAT.knee=HEAT.push;

const gripWrist = (m,s,x) => { // запястье, чтобы ладонь легла на перекладину
  const f=V3(0,.93,.36).normalize(), n=V3(0,-.36,.93).normalize(), c=m.c[s], L=c.palm.length();
  return {w:V3(x,BAR.y,BAR.z).addScaledVector(f,-L).addScaledVector(n,-.026), f, n};
};
function pullBody(m,k,o={}){
  const sw=o.bad==='swing'?Math.sin(o.t*3.1)*.32:0, shr=o.bad==='shrug'?1:0, tr=Math.sin(o.t*37)*.0011*k;
  const e=smooth(k), S=V3(0, BAR.y-lerp(.605,.105+.05*shr,e)+tr, lerp(-.03,-.185,Math.pow(e,.8))+sw*.12);
  const lean=-lerp(.02,.20,e)+sw*.35;
  m.trunk(lean,[-.03*e,-.05*e,-.08*e],lerp(.02,.02,e),lerp(-.22,-.10,e)-shr*.28*e);
  m.scap(lerp(lerp(.34,.02,smooth(k*4)),.42,shr),lerp(lerp(.02,-.16,e),.18,shr)); m.placeShoulders(S);
  for (const s of 'lr'){ const q=s==='l'?1:-1, g=gripWrist(m,s,q*.315);
    m.arm(s,g.w,V3(q*lerp(.75,.62,e),-.55,lerp(.25,.42+.5*shr,e)),g.f,g.n,1.18); }
}
const hangLegs=(m,fw,bend,o={})=>{ for (const s of 'lr'){ const q=s==='l'?1:-1; m.fk('thigh_'+s); const h=m.P['thigh_'+s], L=m.c[s].Tu+m.c[s].Tl;
  const a=fw, d=L*Math.cos(bend/2)*.998; m.leg(s,V3(h.x*.72,h.y-d*Math.cos(a),h.z+d*Math.sin(a)),V3(q*.12,.1,1),axisQ(1,0,0,.75-a*.6+(o.f||0)),.12);} };

const FOOT = {l:V3(.199,.073,.015), r:V3(-.199,.073,.015)};
const EX = {
  pull:{ name:'Подтягивания', dur:2.9, phase:p=>p<.10?0:p<.42?smooth((p-.10)/.32):p<.52?1:p<.92?1-smooth((p-.52)/.40):0,
    pose(m,k,o){ if(o.bad==='half') k=.24+.36*k; const w=o.bad==='swing'; pullBody(m,k,o); hangLegs(m, w?Math.sin(o.t*3.1+.8)*.55:lerp(.10,.16,k), w?.9:.14); } },
  neg:{ name:'Негативные подтягивания', dur:7, stool:1, phase:(p,b)=>p<.06?0:b==='drop'?(p<.17?smooth((p-.06)/.11):p<.27?1:p<.33?1-Math.pow((p-.27)/.06,2):0):p<.17?smooth((p-.06)/.11):p<.24?1:p<.88?1-(p-.24)/.64:0,
    pose(m,k,o){ pullBody(m,k,o); const p=o.p; const on = p<.10?1:p<.17?1-smooth((p-.10)/.07):p>.90?smooth((p-.90)/.08):0;
      for (const s of 'lr'){ const q=s==='l'?1:-1; m.fk('thigh_'+s); const h=m.P['thigh_'+s];
        const st=V3(q*.11,.30+.085,-.02), tk=V3(h.x*.8,h.y-.60,h.z-.44); const tg=tk.lerp(st,on); m.leg(s,tg,V3(q*.15,-.15,1),axisQ(1,0,0,lerp(1.5,0,on)),0); } } },
  push:{ name:'Отжимания', dur:2.6, phase:p=>p<.10?0:p<.46?smooth((p-.10)/.36):p<.54?1:p<.88?1-smooth((p-.54)/.34):0,
    pose(m,k,o){ plank(m,k,o,false); } },
  knee:{ name:'Отжимания с колен', dur:2.8, phase:p=>p<.10?0:p<.46?smooth((p-.10)/.36):p<.54?1:p<.88?1-smooth((p-.54)/.34):0,
    pose(m,k,o){ plank(m,k,o,true); } },
  squat:{ name:'Приседания', dur:2.7, phase:p=>p<.08?0:p<.46?smooth((p-.08)/.38):p<.54?1:p<.86?1-smooth((p-.54)/.32):0,
    pose(m,k,o){
      const kn=o.bad==='knees'?1:0, hl=o.bad==='heels'?1:0, rd=o.bad==='round'?1:0, e=k; m.trunk(lerp(.02,.60,e)+hl*-.12*e+rd*-.05*e,[.05*e+rd*.17*e,.03*e+rd*.22*e,-.06*e+rd*.26*e],-.12*e+rd*.05*e,-.30*e+rd*.12*e);
      m.scap(.02,lerp(0,.18,e)); m.core(V3(0,lerp(.948,kn?.50:hl?.47:.425,e),lerp(-.005,hl?-.10:-.265,e)));
      for (const s of 'lr'){ const q=s==='l'?1:-1, yaw=.30*q, lift=hl*.52*e;
        const f=axisQ(0,1,0,yaw).multiply(axisQ(1,0,0,lift)); const ball=V3(q*.205,.008,.144), A=ball.clone().sub(V3(q*.003,-.065,.129).applyQuaternion(f));
        m.leg(s,A,V3(q*lerp(.32,kn?-.12:.42,e),0,1),f,-lift);
        m.fk('clavicle_'+s); m.fk('upperarm_'+s); const a=lerp(.10,1.50,smooth(e*1.15)), sh=m.P['upperarm_'+s], L=m.c[s].Lu+m.c[s].Ll;
        const d=V3(q*lerp(.17,-.10,e),-Math.cos(a),Math.sin(a)).normalize(); m.arm(s,sh.clone().addScaledVector(d,L*lerp(.985,.975,e)),V3(q*.5,-.35,-1),d,V3(-q,0,0),.14); }
    } },
  circles:{ name:'Круги руками', dur:2.2, phase:p=>p, loop:1,
    pose(m,k,o){ const a=k*Math.PI*2*(o.dir||1), br=Math.sin(o.t*2)*.004; m.trunk(.01,[0,-.02,-.03],0,0); m.scap(.10+.12*-Math.cos(a),.12*Math.sin(a)); m.core(V3(0,.952+br,0)); stand(m,.0);
      for (const s of 'lr'){ const q=s==='l'?1:-1; m.fk('clavicle_'+s); m.fk('upperarm_'+s); const sh=m.P['upperarm_'+s], L=m.c[s].Lu+m.c[s].Ll;
        const d=V3(q*(.42+.12*Math.sin(a)),-Math.cos(a),Math.sin(a)*.86-.08).normalize(); const pn=V3(-q,0,0); m.arm(s,sh.clone().addScaledVector(d,L*.985),V3(q*.6,-.2,-1).applyAxisAngle(V3(1,0,0),-a),d,pn,.15); } } },
  jacks:{ name:'Прыжки «звёздочка»', dur:1.05, phase:p=>.5-.5*Math.cos(p*2*Math.PI),
    pose(m,k,o){ const air=Math.abs(Math.sin(o.p*2*Math.PI))*.075; m.trunk(.03,[0,0,-.03],0,0); m.scap(lerp(0,.42,k),0); m.core(V3(0,.935-.035*Math.abs(Math.cos(o.p*2*Math.PI))+air-.03*k,0));
      for (const s of 'lr'){ const q=s==='l'?1:-1, tp=.35*clamp(air/.05); const f=axisQ(0,1,0,.2*q).multiply(axisQ(1,0,0,.12+tp));
        m.leg(s,V3(q*lerp(.10,.36,k),.085+air+tp*.08,.0),V3(q*.35,0,1),f,-.1); m.fk('clavicle_'+s); m.fk('upperarm_'+s); const sh=m.P['upperarm_'+s], L=m.c[s].Lu+m.c[s].Ll, a=lerp(.22,2.72,k);
        const d=V3(q*Math.sin(a),-Math.cos(a),.10).normalize(); m.arm(s,sh.clone().addScaledVector(d,L*.97),V3(0,-.1,-1),d,V3(-q*Math.cos(a),-Math.sin(a),.35*1).normalize(),.12); } } },
  idle:{ name:'', dur:4.2, phase:p=>.5-.5*Math.cos(p*2*Math.PI),
    pose(m,k,o){ const sw=Math.sin(o.t*.55)*.012; m.trunk(-.02,[-.01,-.02-.012*k,-.03-.012*k],.02,.02+Math.sin(o.t*.4)*.02,Math.sin(o.t*.3)*.03); m.scap(.03+.03*k,-.02); m.core(V3(sw,.95+.002*k,0)); stand(m,.03);
      for (const s of 'lr'){ const q=s==='l'?1:-1; m.fk('clavicle_'+s); m.fk('upperarm_'+s); const sh=m.P['upperarm_'+s], L=m.c[s].Lu+m.c[s].Ll, d=V3(q*(.20+.01*k),-1,.07).normalize();
        m.arm(s,sh.clone().addScaledVector(d,L*.965),V3(q*.35,0,-1),V3(q*.05,-1,.12).normalize(),V3(-q*.92,0,-.25),.30); } } },
  win:{ name:'', dur:2.4, phase:p=>.5-.5*Math.cos(p*2*Math.PI),
    pose(m,k,o){ m.trunk(-.05,[-.03,-.05,-.06],0,-.03); m.scap(.20,-.10); m.core(V3(0,.95,0)); stand(m,.05);
      for (const s of 'lr'){ const q=s==='l'?1:-1; m.fk('clavicle_'+s); m.fk('upperarm_'+s); const sh=m.P['upperarm_'+s], c=m.c[s];
        const el=V3(q*.96,.14+.05*k,.10).normalize().multiplyScalar(c.Lu), f=V3(-q*(.42+.12*k),.92,.10).normalize().multiplyScalar(c.Ll); const w=sh.clone().add(el).add(f);
        m.arm(s,w,V3(q,.1,-.1),V3(-q*.62,.78,.05).normalize(),V3(-q*.78,-.62,0).normalize(),1.25); } } }
};
function stand(m,out){ for (const s of 'lr'){ const q=s==='l'?1:-1; m.leg(s,V3(q*(.135+out),.073,.0),V3(q*.28,0,1),axisQ(0,1,0,.22*q),0); } }
function plank(m,k,o,knee){
  const fl=o.bad==='flare'?1:0, sg=o.bad==='sag'?1:o.bad==='pike'?-1.5:o.bad==='kpike'?-2.6:0, b=sg, H=m.H, sh=m.c.sh; const yS=lerp(.548,.195,k)+Math.sin(o.t*33)*.0009*k;
  let base, piv;
  const fa=1.12, fq=axisQ(1,0,0,fa), vec=V3(0,-.065,.129).applyQuaternion(fq);
  if (knee){ piv=V3(0,.062,-.42); base=V3(0,.516,.027); } else { piv=V3(0,.010,-.86).sub(vec); base=V3(0,.073,.015); }
  const r=sh.clone().sub(base), L=Math.hypot(r.y,r.z), el=Math.asin(clamp((yS-piv.y)/L,-1,1)), off=Math.atan2(r.z,r.y), phi=Math.PI/2-el-off;
  const S=V3(0,yS,piv.z+Math.cos(el)*L);
  const topEl=Math.asin(clamp((.548-piv.y)/L)), hz=piv.z+Math.cos(topEl)*L-.035;
  const sag=b*.17; m.trunk(phi-sag,[-b*.05,-b*.05,b*.10],(b>0?.18:-.06*b)+.02,(b>0?.14:0)-.16);
  m.scap(.0,lerp(.20,-.20,k)); m.placeShoulders(S);
  for (const s of 'lr'){ const q=s==='l'?1:-1;
    const f=V3(q*-.10,0,1).normalize(); m.arm(s,V3(q*(fl?.37:.285),.036,hz-.06+(fl?.10:0)),fl?V3(q*1,.25,.02):V3(q*.62,.45,-.72),f,V3(0,-1,0),-1);
    if (knee){ m.fk('thigh_'+s); const a=V3(q*.05,.40,piv.z-.27); m.leg(s,a,V3(0,-1,.35),axisQ(1,0,0,2.25),.1); }
    else m.leg(s,V3(q*.085,piv.y,piv.z),V3(q*.1,-1,.0),fq,-fa); }
}

const VIEWS = { // угол, наклон, дистанция, центр
  pull:{main:[2.55,.02,4.55,[0,1.33,-.05]], side:[1.2,.0,4.55,[0,1.33,-.05]], front:[.25,.0,4.55,[0,1.33,-.05]], back:[Math.PI,.04,4.5,[0,1.33,-.05]]},
  neg:{main:[2.45,.03,4.55,[0,1.30,-.05]], side:[1.2,.0,4.55,[0,1.30,-.05]], front:[.3,.02,4.55,[0,1.30,0]], back:[Math.PI,.04,4.5,[0,1.30,0]]},
  push:{main:[.80,.10,2.6,[0,.34,-.02]], side:[1.57,.06,2.6,[0,.34,.02]], front:[.30,.02,2.5,[0,.36,.1]], back:[2.5,.42,2.8,[0,.34,-.1]], top:[1.57,1.22,2.8,[0,.30,.02]]},
  squat:{main:[.72,.06,3.8,[0,.87,0]], side:[1.57,.03,3.8,[0,.87,.13]], front:[.0,.04,3.8,[0,.87,0]], back:[2.62,.06,3.8,[0,.87,0]]},
  circles:{main:[.6,.05,4.3,[0,1.06,0]], front:[0,.04,4.3,[0,1.06,0]], back:[Math.PI-.4,.05,4.3,[0,1.06,0]], side:[1.57,.03,4.3,[0,1.06,0]]},
  idle:{main:[.38,.02,3.75,[0,.88,0]], back:[Math.PI-.4,.05,3.35,[0,.93,0]], front:[0,.02,3.35,[0,.93,0]], side:[1.57,.02,3.35,[0,.93,0]]}
};
VIEWS.knee=VIEWS.push; VIEWS.jacks=VIEWS.circles; VIEWS.win=VIEWS.idle;

/* мягкий студийный свет для отражений на коже */
function studio(r){ const s=new T.Scene(); s.background=new T.Color('#6f6860'); const add=(c,i,w,h,x,y,z)=>{ const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(i),side:T.DoubleSide})); m.position.set(x,y,z); m.lookAt(0,0,0); s.add(m); };
  add('#fff4e6',7,4,4,-5,4,3); add('#e6eeff',3.2,3,5,6,2,-2); add('#ffffff',2.2,6,2,0,6,0); add('#7a5a3e',.8,14,14,0,-4,0); add('#ffe9d2',1.6,3,3,2,2,7);
  const g=new T.PMREMGenerator(r), t=g.fromScene(s,.04).texture; return t; }
const canvas=(w,h,f)=>{ const c=document.createElement('canvas'); c.width=w; c.height=h; f(c.getContext('2d'),w,h); const t=new T.CanvasTexture(c); t.colorSpace=T.SRGBColorSpace; t.wrapS=t.wrapT=T.RepeatWrapping; t.anisotropy=8; return t; };
/* комната: деревянный пол, коврик, светлая стена */
function room(s){ let sd=7; const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647;
  const wood=canvas(1024,1024,(x,w,h)=>{ for(let i=0;i<8;i++){ const off=rnd()*600; for(let j=-1;j<2;j++){ const L=30+rnd()*9, y0=j*620+off; x.fillStyle=`hsl(${27+rnd()*6} ${30+rnd()*9}% ${L+16}%)`; x.fillRect(i*128,y0,128,620); for(let g=0;g<46;g++){ x.strokeStyle=`rgba(60,34,14,${.03+rnd()*.10})`; x.lineWidth=.6+rnd()*1.8; const a=i*128+rnd()*128; x.beginPath(); x.moveTo(a,y0); x.bezierCurveTo(a+rnd()*12-6,y0+200,a+rnd()*12-6,y0+420,a+rnd()*8-4,y0+620); x.stroke(); } x.fillStyle='rgba(30,16,6,.55)'; x.fillRect(i*128,y0,128,2.5); } x.fillStyle='rgba(30,16,6,.6)'; x.fillRect(i*128,0,2.5,h); } });
  wood.repeat.set(9,9); const fl=new T.Mesh(new T.PlaneGeometry(18,18),new T.MeshStandardMaterial({map:wood,roughness:.48,envMapIntensity:.55})); fl.rotation.x=-Math.PI/2; fl.position.y=FLOOR-.008; fl.receiveShadow=true; s.add(fl);
  const mat=canvas(512,512,(x)=>{ x.fillStyle='#34373b'; x.fillRect(0,0,512,512); for(let i=0;i<9000;i++){ x.fillStyle=rnd()<.5?'rgba(255,255,255,.045)':'rgba(0,0,0,.12)'; x.fillRect(rnd()*512,rnd()*512,2,2);} }); mat.repeat.set(3,5);
  const mt=new T.Mesh(new T.BoxGeometry(1.25,.008,2.5),new T.MeshStandardMaterial({map:mat,roughness:.92})); mt.position.set(0,FLOOR-.004,0); mt.receiveShadow=true; s.add(mt);
  const wall=canvas(512,512,(x)=>{ x.fillStyle='#cfc8bd'; x.fillRect(0,0,512,512); for(let i=0;i<900;i++){ x.fillStyle=rnd()<.5?'rgba(255,255,255,.022)':'rgba(90,75,60,.016)'; const r=8+rnd()*50,a=rnd()*512,b=rnd()*512,q=rnd()*3; for(const dx of [-512,0,512]) for(const dy of [-512,0,512]){ x.beginPath(); x.ellipse(a+dx,b+dy,r,r*.6,q,0,7); x.fill(); } } }); wall.repeat.set(4,2);
  const wm=new T.MeshStandardMaterial({map:wall,roughness:.96,envMapIntensity:.55}), base=new T.MeshStandardMaterial({color:'#e8e3da',roughness:.7});
  const win=new T.MeshBasicMaterial({color:'#fffaf0',fog:false}), frm=new T.MeshStandardMaterial({color:'#ece8e0',roughness:.6});
  for(let i=0;i<4;i++){ const g=new T.Group(); const w=new T.Mesh(new T.PlaneGeometry(18,5),wm); w.position.set(0,2.5+FLOOR,-9); w.receiveShadow=true; g.add(w); const b=new T.Mesh(new T.BoxGeometry(18,.14,.03),base); b.position.set(0,.07+FLOOR,-8.98); g.add(b);
    if(i===1||i===3) for(const x of [-2.6,0,2.6]){ const q=new T.Mesh(new T.PlaneGeometry(1.7,2.5),win); q.position.set(x,2.15,-8.96); g.add(q); for(const dx of [-.88,0,.88]){ const f=new T.Mesh(new T.BoxGeometry(.07,2.6,.06),frm); f.position.set(x+dx,2.15,-8.95); g.add(f);} for(const dy of [-1.28,.35,1.28]){ const f=new T.Mesh(new T.BoxGeometry(1.84,.07,.06),frm); f.position.set(x,2.15+dy,-8.95); g.add(f);} }
    g.rotation.y=i*Math.PI/2; s.add(g); } }

/* сколько места нужно фигуре: ширина спереди, ширина сбоку, высота (м) */
const FIT={pull:[1.12,.85,2.62],neg:[1.12,.95,2.62],push:[1.05,1.98,.82],knee:[1.05,1.80,.82],squat:[.98,1.42,2.0],circles:[1.45,1.35,2.15],jacks:[1.75,.8,2.42],idle:[.86,.7,1.98],win:[1.15,.8,2.05]};

class Stage {
  constructor(canvas, labels){
    this.cv=canvas; this.lab=labels; const r=this.r=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
    r.setPixelRatio(Math.min(devicePixelRatio||1,2)); r.shadowMap.enabled=true; r.shadowMap.type=T.PCFSoftShadowMap; r.toneMapping=T.ACESFilmicToneMapping; r.toneMappingExposure=1.12;
    const s=this.s=new T.Scene(); this.cam=new T.PerspectiveCamera(30,1,.1,30);
    s.background=new T.Color('#b9b3a9'); s.fog=new T.Fog('#b9b3a9',10,24);
    s.environment=studio(r); 
    s.add(new T.HemisphereLight('#fff6ea','#8a7460',.55));
    const k=this.key=new T.DirectionalLight('#fff3e4',2.6); k.castShadow=true; k.shadow.mapSize.set(2048,2048); Object.assign(k.shadow.camera,{left:-1.5,right:1.5,top:1.8,bottom:-1.5,near:.5,far:9}); k.shadow.bias=-.0004; k.shadow.normalBias=.010; k.shadow.radius=5; s.add(k,k.target);
    this.rim=new T.DirectionalLight('#dfe8ff',1.5); s.add(this.rim,this.rim.target); this.fill=new T.DirectionalLight('#ffe6d2',.35); s.add(this.fill,this.fill.target);
    room(s);
    const met=new T.MeshStandardMaterial({color:'#c9ccd1',roughness:.28,metalness:.95}), dark=new T.MeshStandardMaterial({color:'#17181b',roughness:.55,metalness:.3});
    const cyl=(r1,h,m)=>{const q=new T.Mesh(new T.CylinderGeometry(r1,r1,h,24),m);q.castShadow=true;q.receiveShadow=true;return q;};
    this.bar=new T.Group(); const b=cyl(.0165,1.56,met); b.rotation.z=Math.PI/2; b.position.copy(BAR); this.bar.add(b);
    for (const q of [-1,1]){ const p=cyl(.024,BAR.y+.06-FLOOR,dark); p.position.set(q*.78,(BAR.y+.06+FLOOR)/2,0); this.bar.add(p); const f=new T.Mesh(new T.BoxGeometry(.06,.035,.95),dark); f.position.set(q*.78,FLOOR+.018,0); f.castShadow=true; this.bar.add(f); const g=cyl(.0195,.12,dark); g.rotation.z=Math.PI/2; g.position.set(q*.315,BAR.y,0); this.bar.add(g); }
    s.add(this.bar);
    this.stool=new T.Group(); const top=new T.Mesh(new T.BoxGeometry(.46,.05,.36),new T.MeshStandardMaterial({color:'#a9794f',roughness:.7})); top.position.y=.30-.025-.012; top.castShadow=top.receiveShadow=true; this.stool.add(top);
    for (const x of [-.19,.19]) for (const z of [-.14,.14]){ const l=cyl(.016,.26,dark); l.position.set(x,.12,z); this.stool.add(l);} this.stool.position.z=.04; s.add(this.stool);
    this.ex='idle'; this.t=0; this.p=0; this.speed=1; this.playing=true; this.bad=false; this.hold=null; this.view={y:.4,p:.03,d:3.4,c:V3(0,.95,0)}; this.want={y:.4,p:.03,d:3.4,c:V3(0,.95,0)}; this.user=0; this.zoom=1; this.shift=0; this.reps=0; this.labels=false; this.spin=0;
    this.mix=1; this.drag();
  }
  async load(){ this.m=new Man(); await this.m.load(); this.m.prep(); this.s.add(this.m.group); this.set('idle'); this.ready=true; return this; }
  set(ex,o={}){
    if (ex!==this.ex||o.force||!this.last){ this.from=this.last?this.snap():null; this.mix=this.from?0:1; this.ex=ex; this.p=0; this.reps=0; }
    this.bad=o.bad||null; this.cmp=o.cmp||null; this.guide=o.guide||null; this.range=o.range||null; if(o.holdP!=null) this.holdP=o.holdP; else this.holdP=null; this.m.only.value=o.only!=null?BODY.muscles.indexOf(o.only):-1; this.speed=o.speed||1; this.hold=o.hold??null; this.playing=o.playing??true;
    this.hm=o.heat||HEAT[ex]||{}; this.m.setHeat(this.hm); this.calm=!!o.heat; this.look(o.view||'main',o.cut);
    this.bar.visible=ex==='pull'||ex==='neg'; this.stool.visible=ex==='neg';
  }
  look(v,cut){ const q=(VIEWS[this.ex]||VIEWS.idle)[v]||VIEWS[this.ex].main; let y=q[0]; const c=this.view.y; y+=Math.round((c-y)/(2*Math.PI))*2*Math.PI; this.want={y,p:q[1],d:q[2],c:V3(...q[3])}; this.zoom=1; this.viewName=v; if(cut) this.view={...this.want,c:this.want.c.clone()}; }
  snap(){ const m=this.m,R={},P={}; for (const k of m.names){R[k]=m.R[k].clone();P[k]=m.P[k].clone();} return {R,P}; }
  drag(){ const pts=new Map(); let d0=0; const c=this.cv;
    c.addEventListener('pointerdown',e=>{pts.set(e.pointerId,[e.clientX,e.clientY]); c.setPointerCapture?.(e.pointerId); d0=0; this.touching=true;});
    c.addEventListener('pointermove',e=>{ const p=pts.get(e.pointerId); if(!p) return; const dx=e.clientX-p[0],dy=e.clientY-p[1]; pts.set(e.pointerId,[e.clientX,e.clientY]);
      if(pts.size===1){ this.want.y-=dx*.0095; this.view.y-=dx*.0095; this.want.p=clamp(this.want.p+dy*.006,-.12,1.2); this.view.p=this.want.p; this.onturn?.(); }
      else { const a=[...pts.values()], d=Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1]); if(d0) this.zoom=clamp(this.zoom*d0/d,.45,1.35); d0=d; } });
    const up=e=>{pts.delete(e.pointerId); d0=0; this.touching=pts.size>0;}; c.addEventListener('pointerup',up); c.addEventListener('pointercancel',up);
    c.addEventListener('wheel',e=>{ if(!this.wheel) return; e.preventDefault(); this.zoom=clamp(this.zoom*(1+e.deltaY*.001),.45,1.35); },{passive:false}); }
  size(){ const w=this.cv.clientWidth,h=this.cv.clientHeight; if(!w||!h) return false; if(w!==this.w||h!==this.h){ this.w=w; this.h=h; this.r.setSize(w,h,false); this.cam.aspect=w/h; } return true; }
  /* линии тела поверх картинки: красная там, где ошибка, зелёная там, где верно */
  lines(name,ok,x0,y0,w,h){ const G2=GUIDE[name]; if(!G2) return ''; const m=this.m; let s=''; for(let g of G2){ if(ok&&(name==='sag'||name==='pike'||name==='kpike')) g=[g[0],g[2]]; const p=g.map(k=>{ const v=pt(m,k).project(this.cam); return [x0+(v.x+1)/2*w,y0+(1-v.y)/2*h]; }); const d=p.map(q=>q[0].toFixed(1)+' '+q[1].toFixed(1)).join('L'); s+=`<path class="u" d="M${d}"/><path class="${ok?'ok':'no'}" d="M${d}"/>`+p.map(q=>`<circle class="${ok?'ok':'no'}" cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="4.5"/>`).join(''); } return s; }
  camera(w,h){ const v=this.view, asp=w/h, e=FIT[this.ex]||FIT.idle, sn=Math.abs(Math.sin(v.y)), up=clamp((v.p-.5)/.6); const wide=lerp(e[0],e[1],sn), tall=lerp(e[2],Math.max(e[2],lerp(e[1],e[0],sn)),up); const d=Math.min(7.6,Math.max(tall,wide/asp)/(2*Math.tan(Math.PI/12))*1.05)*this.zoom;
    const cam=this.cam; cam.aspect=asp; cam.position.set(v.c.x+Math.sin(v.y)*Math.cos(v.p)*d,Math.max(.08,v.c.y+Math.sin(v.p)*d+.05),v.c.z+Math.cos(v.y)*Math.cos(v.p)*d); cam.lookAt(v.c.x,v.c.y,v.c.z); if(this.shift) cam.setViewOffset(w,h,0,this.shift*h,w,h); else cam.clearViewOffset(); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); }
  solve(){ const e=EX[this.ex], k=this.hold!=null?this.hold:e.phase(this.p,this.bad); let kk=k; if(this.range&&this.hold==null) kk=lerp(this.range[0],this.range[1],k); this.k=kk; e.pose(this.m,kk,{t:this.t,p:this.hold!=null?(this.holdP??.5):this.p,bad:this.bad,dir:this.dir}); }
  step(dt){
    if(!this.ready||!this.size()) return; dt=Math.min(dt,.08); this.t+=dt; const e=EX[this.ex], m=this.m;
    if (this.playing&&this.hold==null&&this.mix>=.6){ const p0=this.p; this.p+=dt*this.speed/e.dur; if(this.p>=1){ this.p%=1; this.reps++; this.onrep?.(this.reps); } }
    this.solve();
    if (this.mix<1&&this.from){ this.mix=Math.min(1,this.mix+dt/.55); const a=smooth(this.mix); for (const k of m.names){ m.R[k].copy(this.from.R[k].clone().slerp(m.R[k],a)); m.P[k].lerpVectors(this.from.P[k],m.P[k],a); } }
    this.last=1; m.flush();
    const bl=(this.t+2)%3.7; m.blink.value=bl<.16?Math.sin(bl/.16*Math.PI):0;
    const work=this.ex==='pull'||this.ex==='neg'?this.k:this.ex==='idle'?(this.calm?.5+.5*Math.sin(this.t*2.6):0):.35+.65*Math.sin(Math.min(1,this.k)*Math.PI*.5); m.pulse.value=.2+.8*work; const act=this.ex!=='idle'&&this.ex!=='win'&&this.ex!=='circles'; m.flex.value=lerp(m.flex.value,act?work:.15,Math.min(1,dt*8)); m.effort.value=lerp(m.effort.value,act?.25+.65*work:0,Math.min(1,dt*5)); m.smile.value=lerp(m.smile.value,this.ex==='win'?1:this.ex==='idle'?.55:0,Math.min(1,dt*4));
    /* камера */
    if(this.spin&&!this.touching) this.want.y+=dt*this.spin;
    const v=this.view,w=this.want,a=1-Math.exp(-dt*5); v.y=lerp(v.y,w.y,a); v.p=lerp(v.p,w.p,a); v.d=lerp(v.d,w.d,a); v.c.lerp(w.c,a);
    const ly=v.y-.75; this.key.target.position.copy(v.c); this.key.position.set(v.c.x+Math.sin(ly)*2.6,v.c.y+3.1,v.c.z+Math.cos(ly)*2.6); const ry=v.y+2.5; this.rim.target.position.copy(v.c); this.rim.position.set(Math.sin(ry)*3,v.c.y+1.4,Math.cos(ry)*3); this.fill.target.position.copy(v.c); this.fill.position.set(Math.sin(v.y+.9)*3,v.c.y+.2,Math.cos(v.y+.9)*3);
    const r=this.r, W=this.w, H=this.h; let svg='';
    if(this.cmp){ const vert=this.ex==='push'||this.ex==='knee', hw=vert?W:W/2, hh=vert?H/2:H; r.setScissorTest(true); const p0=this.p;
      for(const i of [0,1]){ this.bad=i?null:this.cmp; this.solve(); m.flush(); const x=vert?0:i*hw, y=vert?i*hh:0; this.camera(hw,hh); r.setViewport(x,H-y-hh,hw,hh); r.setScissor(x,H-y-hh,hw,hh); r.render(this.s,this.cam); svg+=this.lines(this.cmp,!!i,x,y,hw,hh); }
      r.setScissorTest(false); r.setViewport(0,0,W,H); this.bad=null; }
    else { this.camera(W,H); r.render(this.s,this.cam); if(this.guide) svg=this.lines(this.guide,!this.bad,0,0,W,H); }
    if(svg!==this.svg){ this.lab.innerHTML=svg?`<svg>${svg}</svg>`:''; this.svg=svg; }
  }
}
/* какие суставы соединять линией для каждой ошибки */
const GUIDE={ sag:[['c7','hip','ankM']], pike:[['c7','hip','ankM']], kpike:[['c7','hip','kneeM']], flare:[['lowerarm_l','upperarm_l','thigh_l'],['lowerarm_r','upperarm_r','thigh_r']],
  half:[['hand_l','lowerarm_l','upperarm_l'],['hand_r','lowerarm_r','upperarm_r']], swing:[['sh','hip','ankM']], shrug:[['earl','upperarm_l'],['earr','upperarm_r']], drop:[['hand_l','lowerarm_l','upperarm_l'],['hand_r','lowerarm_r','upperarm_r']],
  knees:[['thigh_l','calf_l','foot_l'],['thigh_r','calf_r','foot_r']], heels:[['calf_l','foot_l'],['heel','toe']], round:[['hip','spine_01','spine_02','spine_03','neck_01','ear']] };
const mid=(m,a)=>m.P[a+'_l'].clone().add(m.P[a+'_r']).multiplyScalar(.5);
const pt=(m,k)=>k==='c7'?m.at('spine_03',V3(0,1.42,.018)):k==='sh'?mid(m,'upperarm'):k==='hip'?mid(m,'thigh'):k==='kneeM'?mid(m,'calf'):k==='ankM'?mid(m,'foot'):k==='ear'?m.at('head',V3(0,1.65,.04)):k==='earl'?m.at('head',V3(.08,1.645,.03)):k==='earr'?m.at('head',V3(-.08,1.645,.03)):k==='heel'?m.at('foot_l',V3(.20,.0,-.045)):k==='toe'?m.at('ball_l',V3(.20,.0,.215)):m.P[k].clone();
/* с какой стороны лучше видно мышцу */
const SIDE={biceps:'front',triceps:'back',delt:'front',reardelt:'back',forearm:'front',chest:'front',traps:'back',lats:'back',lower_back:'back',abs:'front',obliques:'front',glutes:'back',quads:'front',hams:'back',calves:'back'};
window.StageLib={Stage,EX,HEAT,MUS,VIEWS,SIDE};
}
