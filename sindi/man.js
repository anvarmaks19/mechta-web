/* Трёхмерный человек: сетка, скелет, материалы, подсветка мышц.
   Модель собрана из открытых данных MakeHuman (CC0). */
{
const T = THREE, D = BODY;
const V3 = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
const bin = (s, A) => { const b = atob(s), u = new Uint8Array(b.length); for (let i=0;i<b.length;i++) u[i]=b.charCodeAt(i); return new A(u.buffer); };

function geo(m){
  const g = new T.BufferGeometry(), q = bin(m.p,Uint16Array), p = new Float32Array(q.length);
  for (let i=0;i<q.length;i++) p[i] = q[i]/65535*3.3-1;
  g.setAttribute('position', new T.BufferAttribute(p,3));
  g.setAttribute('normal', new T.BufferAttribute(Float32Array.from(bin(m.nr,Int8Array), v=>v/127),3));
  g.setAttribute('uv', new T.BufferAttribute(bin(m.uv,Uint16Array),2,true));
  g.setAttribute('skinIndex', new T.BufferAttribute(bin(m.si,Uint8Array),4));
  g.setAttribute('skinWeight', new T.BufferAttribute(bin(m.sw,Uint8Array),4,true));
  g.setIndex(new T.BufferAttribute(bin(m.ix,Uint16Array),1));
  g.boundingSphere = new T.Sphere(V3(0,1,0), 9);
  return g;
}
const tex = (url, srgb, near) => new Promise(r => new T.TextureLoader().load((window.__b64||{})[url]||url, t => {
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  if (near) { t.magFilter = t.minFilter = T.NearestFilter; t.generateMipmaps = false; }
  t.anisotropy = near ? 1 : 4; r(t); }, undefined, () => r(null)));

function eyeTexture(){
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#ddd5cf'; x.fillRect(0,0,256,256);
  let g = x.createRadialGradient(128,128,40,128,128,130); g.addColorStop(0,'rgba(200,120,100,0)'); g.addColorStop(1,'rgba(170,90,80,.55)'); x.fillStyle=g; x.fillRect(0,0,256,256);
  g = x.createRadialGradient(128,128,10,128,128,47); g.addColorStop(0,'#7a4a24'); g.addColorStop(.75,'#4a2a14'); g.addColorStop(1,'#1c0f08');
  x.fillStyle=g; x.beginPath(); x.arc(128,128,46,0,7); x.fill();
  x.fillStyle='#050303'; x.beginPath(); x.arc(128,128,20,0,7); x.fill();
  x.fillStyle='rgba(255,255,255,.95)'; x.beginPath(); x.arc(143,112,8,0,7); x.fill();
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
function shoeTexture(){
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'); const h=512;
  x.fillStyle='#26282e'; x.fillRect(0,0,1024,512);
  for(let i=0;i<5200;i++){ x.fillStyle=Math.random()<.5?'rgba(255,255,255,.035)':'rgba(0,0,0,.10)'; const a=Math.random()*1024,b=Math.random()*340; x.fillRect(a,b,5,2); }
  x.fillStyle='#1b1c21'; x.beginPath(); x.moveTo(820,340); x.quadraticCurveTo(900,200,1024,190); x.lineTo(1024,340); x.fill(); x.beginPath(); x.moveTo(0,120); x.quadraticCurveTo(110,170,150,340); x.lineTo(0,340); x.fill();
  x.fillStyle='#e9e7e2'; x.fillRect(0,352,1024,160); x.fillStyle='#cfccc5'; x.fillRect(0,346,1024,7); x.fillStyle='#8f8c86'; for(let i=0;i<1024;i+=22) x.fillRect(i,470,10,42);
  x.strokeStyle='#e9e7e2'; x.lineWidth=20; x.lineCap='round'; x.beginPath(); x.moveTo(330,330); x.quadraticCurveTo(420,250,560,120); x.stroke();
  x.strokeStyle='#d8d6d0'; x.lineWidth=9; for (let i=0;i<6;i++){ x.beginPath(); x.moveTo(560+i*36,26+i*16); x.lineTo(590+i*36,100+i*13); x.stroke(); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy=8; return t;
}
/* ткань: переплетение и складки */
function clothBump(){ const c=document.createElement('canvas'); c.width=c.height=1024; const x=c.getContext('2d'); x.fillStyle='#808080'; x.fillRect(0,0,1024,1024); 
  for(let i=0;i<130;i++){ const a=Math.random()*1024,b=Math.random()*1024,l=60+Math.random()*180; const g=x.createLinearGradient(a-14,0,a+14,0); const v=Math.random()<.5?'255,255,255':'0,0,0'; g.addColorStop(0,`rgba(${v},0)`); g.addColorStop(.5,`rgba(${v},.20)`); g.addColorStop(1,`rgba(${v},0)`); x.save(); x.translate(a,b); x.rotate((Math.random()-.5)*1.1); x.translate(-a,-b); x.fillStyle=g; x.fillRect(a-14,b,28,l); x.restore(); }
  x.globalAlpha=.10; for(let i=0;i<1024;i+=3){ x.fillStyle=i%2?'#000':'#fff'; x.fillRect(i,0,1,1024); x.fillRect(0,i,1024,1); }
  return new T.CanvasTexture(c); }

/* ---------- тело ---------- */
class Man {
  async load(base=''){
    const [skin, nrm, mid, mst] = await Promise.all([tex(base+'skin.jpg',1), tex(base+'nrm.jpg'), tex(base+'mid.png',0,1), tex(base+'mst.jpg')]);
    this.heat = new Float32Array(16); this.show = {value:1};
    this.pulse = {value:1}; this.uheat = {value:this.heat}; this.blink = {value:0}; this.effort={value:0}; this.smile={value:0}; this.flex={value:0}; this.only={value:-1};
    const patch = (mat, o={}) => { mat.onBeforeCompile = s => {
        Object.assign(s.uniforms, {mid:{value:mid}, mst:{value:mst}, heat:this.uheat, pulse:this.pulse, show:this.show, blinkK:this.blink, effK:this.effort, smK:this.smile, flex:this.flex, only:this.only, shell:o.shell||{value:0}});
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
          uniform float shell, blinkK, effK, smK, flex; uniform float heat[16]; uniform sampler2D mid, mst; varying vec2 vU; varying vec3 vRest; ${o.blink?'attribute vec3 blink, effort, smile;':''}`)
          .replace('#include <begin_vertex>', `#include <begin_vertex>
          vU=uv; vRest=position; transformed += normal*shell; ${o.blink?`transformed += blink*blinkK+effort*effK+smile*smK;
          { float bi=floor(texture2D(mid,uv).r*255./8.+.5); float bs=texture2D(mst,uv).r; float bh=0.; for(int i=0;i<16;i++){ if(abs(bi-float(i)-1.)<.5) bh=heat[i]; } transformed += normal*bs*bh*flex*.0045; }`:''}`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          uniform sampler2D mid, mst; uniform float heat[16]; uniform float pulse, show, shell, only; varying vec2 vU; varying vec3 vRest;
          float hsh(vec2 p){ return fract(sin(dot(floor(p),vec2(127.1,311.7)))*43758.5453); }`)
        if (o.cloth) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          float cw=max(fwidth(vRest.y),1e-5); diffuseColor.a=clamp((1.012-vRest.y)/cw,0.,1.)*clamp((vRest.y-.645)/cw,0.,1.); if(diffuseColor.a<.02) discard;
          float edge=max(smoothstep(.985,.987,vRest.y),1.-smoothstep(.655,.657,vRest.y)); float str=step(abs(vRest.z-.01),.017)*step(.10,abs(vRest.x))*step(.66,vRest.y);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.62,.60),str); diffuseColor.rgb*=1.-.35*edge*(1.-str);`);
        if (o.muscle) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          float id = floor(texture2D(mid,vU).r*255./8.+.5); vec2 ms = texture2D(mst,vU).rg; float h=0.;
          for(int i=0;i<16;i++){ if(abs(id-float(i)-1.)<.5) h=heat[i]; }
          if(only>=0.) h = abs(id-only-1.)<.5 ? 1. : h*.0;
          float a = smoothstep(.0,.75,ms.r)*smoothstep(.05,.3,h)*show;
          vec3 hot = mix(vec3(1.,.36,.08), vec3(.93,.045,.03), smoothstep(.55,.78,h)); hot *= .90+.16*ms.g;
          float lum = dot(diffuseColor.rgb, vec3(.35,.5,.15)); float lit = a*(.50+.20*pulse)*${o.muscle.toFixed(2)};
          diffuseColor.rgb = mix(diffuseColor.rgb, hot*(.42+${o.cloth?'.55':'1.55*lum'}), lit);
          float glow = lit*(.05+.16*pulse);`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += hot*glow;`);
        if (o.sss) s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', T.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', `
          float rawNL = dot( geometryNormal, directLight.direction ); vec3 wr = vec3(.30,.10,.055);
          vec3 irradiance = clamp((vec3(rawNL)+wr)/(1.+wr),0.,1.); irradiance *= irradiance*(.35)+.65; irradiance *= directLight.color;`));
        if (o.rim) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
          float fr = pow(1.-saturate(dot(normalize(vViewPosition),normal)),3.); outgoingLight += diffuseColor.rgb*fr*vec3(.75,.72,.80)*${o.rim.toFixed(2)};
          #include <opaque_fragment>`);
        if (o.lash) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          if (fract(vU.x*o_L)>.5) discard; diffuseColor.rgb=vec3(.02,.014,.012);`.replace('o_L','640.'));
        if (o.hair) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          vec2 hm = texture2D(map,vU).rg; float dn=hm.r, len=hm.g; float k = shell/.030;
          vec2 su = vU + vec2(-.0035,.0012)*k*(1.+.5*sin(vU.y*90.));
          float n1=hsh(su*1150.), n2=hsh(su*420.+7.); float root=smoothstep(.40,.95,dn);
          float tip = len*(.55+.45*n2)*(.55+.45*n1); if (k>tip || root < .15+.75*n1*step(k,.2)*(1.-root)+k*.4) discard;
          if (n1 < .10+.42*k/max(len,.08)) discard;
          float sh = k/max(len,.05); diffuseColor.rgb = mix(vec3(.010,.007,.006), vec3(.030,.020,.015)*(.6+.8*n2), sh);`);
      }; mat.customProgramCacheKey = () => JSON.stringify([o.muscle,o.rim,o.blink,o.hair,o.cloth,o.sss,o.lash]); return mat; };

    /* кости: в покое все без поворота, поэтому поворот кости = поворот в мире */
    this.names = D.bones; this.H = {}; this.TL = {}; this.par = {};
    for (const k in D.head){ this.H[k]=V3(...D.head[k]); this.TL[k]=V3(...D.tail[k]); this.par[k]=D.parent[k]==='Root'?null:D.parent[k]; }
    for (const s of 'lr'){
      this.H['upperarm_tw_'+s]=this.H['upperarm_'+s]; this.par['upperarm_tw_'+s]='clavicle_'+s;
      this.H['lowerarm_tw_'+s]=this.H['lowerarm_'+s]; this.par['lowerarm_tw_'+s]='upperarm_'+s;
    }
    this.R = {}; this.P = {};
    for (const k of this.names){ this.R[k]=new T.Quaternion(); this.P[k]=this.H[k].clone(); }
    const bones = this.names.map(k => { const b = new T.Bone(); b.matrixAutoUpdate=false; b.matrixWorldAutoUpdate=false; b.name=k; return b; });
    this.bones = bones;
    this.skeleton = new T.Skeleton(bones, this.names.map(k => new T.Matrix4().makeTranslation(-this.H[k].x,-this.H[k].y,-this.H[k].z)));
    this.group = new T.Group();
    const add = (key, mat, shadow=true) => { const m = new T.SkinnedMesh(key.isBufferGeometry?key:geo(D[key]), mat); m.bind(this.skeleton, new T.Matrix4()); m.frustumCulled=false; m.castShadow=shadow; m.receiveShadow=true; this.group.add(m); return m; };
    const bg = geo(D.body); for (const k of ['blink','effort','smile']){ const bl = new Float32Array(D.body.n*3), bi = bin(D[k].i,Uint16Array), bd = bin(D[k].d,Float32Array);
      bi.forEach((v,i)=>{ bl[v*3]=bd[i*3]; bl[v*3+1]=bd[i*3+1]; bl[v*3+2]=bd[i*3+2]; }); bg.setAttribute(k, new T.BufferAttribute(bl,3)); }
    this.body = add(bg, patch(new T.MeshPhysicalMaterial({map:skin, normalMap:nrm, normalScale:new T.Vector2(1,1), roughness:.50, specularIntensity:.62, envMapIntensity:.75}), {muscle:1, rim:.16, blink:1, sss:1}));
    const cb=clothBump(); this.shorts = add('shorts', patch(new T.MeshStandardMaterial({color:'#24262c', roughness:.94, bumpMap:cb, bumpScale:2.2, side:T.DoubleSide, alphaToCoverage:true, envMapIntensity:.7}), {muscle:.85, rim:.5, cloth:1}));
    this.shoes = add('shoes', new T.MeshStandardMaterial({map:shoeTexture(), roughness:.72}));
    this.eyes = add('eyes', new T.MeshPhysicalMaterial({map:eyeTexture(), roughness:.22, clearcoat:1, clearcoatRoughness:.04, envMapIntensity:.8}), false);
    this.lash = add('lash', patch(new T.MeshStandardMaterial({color:'#0a0706', side:T.DoubleSide, roughness:1}), {lash:1}), false);
    const ht = await tex(base+'hair.png'); const hg = geo(D.hair);
    for (let i=0;i<20;i++) add(hg, patch(new T.MeshStandardMaterial({map:ht, roughness:.95, envMapIntensity:.22}), {hair:1, shell:{value:.0006+i*.0010}}), i===8);
    this.rest(); return this;
  }
  setHeat(map){ D.muscles.forEach((m,i)=>this.heat[i]=map[m]||0); }
  rest(){ for (const k of this.names) this.R[k].identity(); }
  /* прямая кинематика части скелета */
  fk(k){ const p=this.par[k]; if(!p) return; this.P[k].copy(this.H[k]).sub(this.H[p]).applyQuaternion(this.R[p]).add(this.P[p]); }
  at(bone, restPoint){ return restPoint.clone().sub(this.H[bone]).applyQuaternion(this.R[bone]).add(this.P[bone]); }
  flush(){ this.names.forEach((k,i)=>{ const b=this.bones[i]; b.matrixWorld.compose(this.P[k],this.R[k],ONE); }); this.skeleton.update(); }
}
const ONE = V3(1,1,1);

/* ---------- решение позы ---------- */
const _m1=new T.Matrix4(), _m2=new T.Matrix4();
/* поворот, переводящий пару (направление a0, ось h0) в (a1, h1) */
function frame(a0,h0,a1,h1){
  const f=(m,a,h)=>{ const x=a.clone().normalize(), z=h.clone().addScaledVector(x,-h.dot(x)).normalize(), y=z.clone().cross(x); return m.makeBasis(x,y,z); };
  f(_m1,a1,h1); f(_m2,a0,h0).transpose(); return new T.Quaternion().setFromRotationMatrix(_m1.multiply(_m2));
}
const swing=(a,b)=>new T.Quaternion().setFromUnitVectors(a.clone().normalize(),b.clone().normalize());
const lerp=(a,b,t)=>a+(b-a)*t, clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const axisQ=(x,y,z,a)=>new T.Quaternion().setFromAxisAngle(V3(x,y,z),a);

Man.prototype.prep = function(){
  const H=this.H, c=this.c={};
  for (const s of 'lr'){
    const A=H['upperarm_'+s],B=H['lowerarm_'+s],C=H['hand_'+s]; const u=B.clone().sub(A),l=C.clone().sub(B);
    const T0=H['thigh_'+s],K=H['calf_'+s],N=H['foot_'+s]; const tu=K.clone().sub(T0), tl=N.clone().sub(K);
    const wr=C, kn=H['middle_01_'+s].clone().add(H['ring_01_'+s]).multiplyScalar(.5), idx=H['index_01_'+s], pin=H['pinky_01_'+s];
    const fd=kn.clone().sub(wr).normalize(), ac=idx.clone().sub(pin).normalize(); // к указательному
    let pn=fd.clone().cross(ac).normalize(); if(s==='r') pn.negate();            // нормаль ладони
    c[s]={u,l,Lu:u.length(),Ll:l.length(),ah:u.clone().cross(l).normalize(),tu,tl,Tu:tu.length(),Tl:tl.length(),lh:V3(1,0,0),fd,pn,ac,palm:kn.clone().lerp(wr,.25).sub(wr)};
  }
  c.sh=H.upperarm_l.clone().add(H.upperarm_r).multiplyScalar(.5);
};
/* два звена: возвращает точку сустава */
function joint(a,t,L1,L2,pole){
  const d=t.clone().sub(a); let L=d.length(); const mx=(L1+L2)*.9995; if(L>mx){ d.multiplyScalar(mx/L); L=mx; }
  const n=d.clone().normalize(), x=(L1*L1-L2*L2+L*L)/(2*L), h=Math.sqrt(Math.max(0,L1*L1-x*x));
  const p=pole.clone().addScaledVector(n,-pole.dot(n)).normalize();
  return {j:a.clone().addScaledVector(n,x).addScaledVector(p,h), e:a.clone().add(d), p};
}
/* рука: цель запястья, куда смотрит локоть, ориентация кисти */
Man.prototype.arm = function(s, target, pole, fdir, pnorm, grip=0){
  const c=this.c[s], P=this.P, R=this.R; this.fk('clavicle_'+s); this.fk('upperarm_'+s); P['upperarm_tw_'+s].copy(P['upperarm_'+s]);
  const a=P['upperarm_'+s], r=joint(a,target,c.Lu,c.Ll,pole);
  const d1=r.j.clone().sub(a), d2=r.e.clone().sub(r.j); let hx=d1.clone().normalize().cross(r.p.clone().negate()); 
  hx.normalize();
  R['upperarm_tw_'+s].copy(frame(c.u,c.ah,d1,hx));
  /* плечо у сустава крутится вместе с лопаткой, а к локтю добирает скрутку */
  const rc=R['clavicle_'+s], d0=c.u.clone().applyQuaternion(rc), sw=swing(d0,d1).multiply(rc);
  R['upperarm_'+s].copy(sw).slerp(R['upperarm_tw_'+s],.35);
  P['lowerarm_'+s].copy(r.j); P['lowerarm_tw_'+s].copy(r.j); P['hand_'+s].copy(r.e);
  R['lowerarm_'+s].copy(frame(c.l,c.ah,d2,hx));
  if (fdir) R['hand_'+s].copy(frame(c.fd,c.pn,fdir,pnorm)); else R['hand_'+s].copy(R['lowerarm_'+s]);
  /* скрутка предплечья к кисти */
  const q=R['lowerarm_'+s].clone().invert().multiply(R['hand_'+s]), ax=c.l.clone().normalize(); const dt=q.x*ax.x+q.y*ax.y+q.z*ax.z; let an=2*Math.atan2(dt,q.w); if(an>Math.PI)an-=2*Math.PI; if(an<-Math.PI)an+=2*Math.PI;
  R['lowerarm_tw_'+s].copy(R['lowerarm_'+s]).multiply(new T.Quaternion().setFromAxisAngle(ax,an*.85));
  this.fingers(s,grip);
};
Man.prototype.fingers = function(s,g){
  const c=this.c[s], R=this.R, hand=R['hand_'+s];
  /* ось сгиба: поперёк ладони */
  const curl=c.fd.clone().cross(c.pn).normalize();
  for (const f of ['index','middle','ring','pinky']) for (let i=1;i<=3;i++){
    const k=f+'_0'+i+'_'+s, a = g>=0 ? g*[.95,1.35,.95][i-1] : g*[.10,.30,.24][i-1];
    const p=i===1?hand:R[f+'_0'+(i-1)+'_'+s]; this.fk(k); R[k].copy(p).multiply(new T.Quaternion().setFromAxisAngle(curl,a));
  }
  for (let i=1;i<=3;i++){ const k='thumb_0'+i+'_'+s, p=i===1?hand:R['thumb_0'+(i-1)+'_'+s]; this.fk(k);
    const ax=i===1?c.fd.clone():c.ac.clone(); const sg=s==='l'?1:-1;
    R[k].copy(p).multiply(new T.Quaternion().setFromAxisAngle(i===1?c.fd:curl, i===1?sg*Math.max(0,g)*.55:Math.max(0,g)*.45)); }
};
/* нога: цель лодыжки, куда колено, поворот стопы */
Man.prototype.leg = function(s, target, pole, footQ, toe=0){
  const c=this.c[s], P=this.P, R=this.R; this.fk('thigh_'+s);
  const a=P['thigh_'+s], r=joint(a,target,c.Tu,c.Tl,pole), d1=r.j.clone().sub(a), d2=r.e.clone().sub(r.j);
  const h=r.p.clone().cross(d1.clone().normalize()).normalize(); // ось колена, направо-налево
  const h0=V3(0,0,1).cross(c.tu.clone().normalize()).normalize();
  R['thigh_'+s].copy(frame(c.tu,h0,d1,h)); R['calf_'+s].copy(frame(c.tl,h0,d2,h));
  P['calf_'+s].copy(r.j); P['foot_'+s].copy(r.e);
  R['foot_'+s].copy(footQ||R['calf_'+s]); this.fk('ball_'+s); R['ball_'+s].copy(R['foot_'+s]).multiply(axisQ(1,0,0,toe));
};
/* позвоночник: наклон таза и сгибы по отделам (вперёд = плюс) */
Man.prototype.trunk = function(pel, sp, neck=0, hd=0, yaw=0){
  const R=this.R, x=(q,a)=>q.clone().multiply(axisQ(1,0,0,a));
  R.pelvis.copy(axisQ(0,1,0,yaw)).multiply(axisQ(1,0,0,pel));
  R.spine_01.copy(x(R.pelvis,sp[0])); R.spine_02.copy(x(R.spine_01,sp[1])); R.spine_03.copy(x(R.spine_02,sp[2])); R.neck_01.copy(x(R.spine_03,neck)); R.head.copy(x(R.neck_01,hd));
  for (const s of 'lr') R['clavicle_'+s].copy(R.spine_03);
};
/* лопатки: up = вверх, fwd = вперёд (радианы) */
Man.prototype.scap = function(up,fwd){
  for (const s of 'lr'){ const k=s==='l'?1:-1; this.R['clavicle_'+s].copy(this.R.spine_03).multiply(axisQ(0,0,1,k*up)).multiply(axisQ(0,1,0,-k*fwd)); }
};
Man.prototype.core = function(pos){ this.P.pelvis.copy(pos); for (const k of ['spine_01','spine_02','spine_03','neck_01','head']) this.fk(k); };
/* поставить так, чтобы середина плеч попала в точку */
Man.prototype.placeShoulders = function(S){ this.core(V3()); const c=V3(); for (const s of 'lr'){ this.fk('clavicle_'+s); this.fk('upperarm_'+s); c.add(this.P['upperarm_'+s]); } c.multiplyScalar(.5); this.core(S.clone().sub(c)); };

window.ManLib = {Man, V3, axisQ, lerp, clamp, smooth, swing, frame};
}
