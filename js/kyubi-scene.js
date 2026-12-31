/* KYUBI ART — living background.
   A dark, independent backdrop drawn by one WebGL shader pass (no images): deep black, slow crimson smoke
   rising from below, a breathing red glow behind the hero, a thin ensō ring that turns slowly, faint seigaiha waves,
   gentle parallax with the cursor and the scroll, and a red light under the cursor. A light 2D canvas on top adds embers.
   Motion is lighter on phones, it pauses in background tabs, and it honours prefers-reduced-motion plus an on-page toggle.
   Visitors can pick a second backdrop in the settings: a 3D wireframe terrain (js/kyubi-terrain.js, Three.js), loaded
   only then; this shader is the default and the fallback.
   It does not touch site data, products, the admin panel or sign-in. */
(()=>{'use strict';
if(window.__kyubi)return;window.__kyubi=1;
const D=document,R=D.documentElement,PI=Math.PI,TAU=PI*2;
const SRC=(D.currentScript&&D.currentScript.src)||new URL('js/kyubi-scene.js',location.href).href;
const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,k)=>a+(b-a)*k,rnd=(a,b)=>a+Math.random()*(b-a),ease=(dt,r)=>1-Math.exp(-dt*r);
const MQ=matchMedia('(prefers-reduced-motion: reduce)'),COARSE=matchMedia('(pointer: coarse)');
const KEY='kyubi_motion',store={get(){try{return localStorage.getItem(KEY)}catch(e){return null}},set(v){try{localStorage.setItem(KEY,v)}catch(e){}}};

const wire=()=>{try{return localStorage.getItem('kyubi_bg')==='3d'}catch(e){return false}}; // the visitor chose the moving 3D backdrop in the settings
R.classList.add('ks'); // hero layout for the scene (CSS), applied before first paint to avoid a layout jump

/* ---------- canvases ---------- */
let sc=D.createElement('canvas');sc.id='kscene';sc.setAttribute('aria-hidden','true');
const pc=D.createElement('canvas');pc.id='kbg';pc.setAttribute('aria-hidden','true');
D.body.prepend(pc);D.body.prepend(sc);
const px=pc.getContext('2d');

let W=0,H=0,DPR=1,SDPR=1,SDPR0=1,sq=1,amb=false,mobile=false,portrait=false,q=1;
let reduced=false,running=false,raf=0,t=0,last=0,frames=0;
let fade=0,terrain=null,retired=false;
const st={mx:0,my:0,ml:0,ts:0,dim:1,prog:0};
const ptr={x:-1e4,y:-1e4,on:false,at:-1e9,touch:false};
const live=()=>ptr.on&&performance.now()-ptr.at<(ptr.touch?2500:4000);
let sy=scrollY,sv=0;

/* ---------- WebGL scene ---------- */
const VS=`attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
const FS=`#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 RS;uniform float t;uniform vec2 M;uniform vec2 MS;uniform float ML;uniform float DIM;uniform float TS;
uniform float FADE;uniform float PORT;uniform float DPR;uniform float SC;uniform vec3 RC;uniform vec3 LG;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<3;i++){v+=a*noise(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
void main(){
  vec2 p=vec2(gl_FragCoord.x,RS.y-gl_FragCoord.y)/DPR,R=RS/DPR,su=p/R;
  float ar=R.x/R.y;vec2 q=(su-.5)*vec2(ar,1.); // centred, aspect-correct
  vec3 base=vec3(.024,.016,.02);vec3 c=base;
  // crimson smoke rising from below (domain-warped noise), layered with parallax
  vec2 sp=vec2(q.x*1.6,su.y*1.9+SC*.35)-M*.03;
  vec2 w=vec2(fbm(sp*1.3+vec2(0.,t*.05)),fbm(sp*1.3+vec2(5.2,1.3-t*.04)));
  float sm=fbm(sp*1.1+w*1.6+vec2(t*.012,t*.07));
  float rise=smoothstep(.05,1.,su.y+.1*sin(q.x*2.+t*.2));
  c+=RC*.75*pow(sm,2.4)*rise*(.75+TS);
  vec2 sp2=vec2(q.x*2.8,su.y*3.2+SC*.6)-M*.06;
  float sm2=fbm(sp2+vec2(-t*.03,t*.09)+w);
  c+=mix(RC,vec3(.9,.85,.86),.35)*.07*smoothstep(.55,.9,sm2)*rise;
  // breathing glow behind the hero
  vec2 g=q-vec2(0.,mix(-.07,-.08,PORT))-M*vec2(.02,.015);g.y+=SC*.25;
  if(LG.z>0.)g=(p-LG.xy)/R.y; // the light stands behind the logo
  float gl=exp(-dot(g,g)*mix(4.,3.,PORT))*(.85+.15*sin(t*.6));
  c+=RC*(LG.z>0.?.15:.24)*gl;
  // ensō: a thin ring of light that turns slowly, brighter on one side like a brush stroke
  float rr=LG.z>0.?LG.z/R.y:mix(.32,min(.32,.56*ar),PORT),d=length(g),an=atan(g.y,g.x);
  float stroke=.55+.45*sin(an+t*.12)+.15*noise(vec2(an*3.,t*.2));
  float ring=exp(-pow((d-rr)/.0035,2.))*.55+exp(-pow((d-rr)/.03,2.))*.18;
  if(LG.z>0.)ring*=.62*smoothstep(.62,-.35,g.y/rr); // around the logo it is lit from above and is lost in the smoke below
  c+=mix(RC,vec3(1.,.8,.8),.25)*ring*stroke*(1.-.6*clamp(SC,0.,1.));
  // faint seigaiha waves near the bottom
  vec2 wv=vec2(q.x*9.,su.y*9.+SC*2.);vec2 cell=floor(wv);vec2 f=fract(wv)-vec2(.5,0.);f.x+=mod(cell.y,2.)*.5-.25*mod(cell.y,2.);
  float wd=length(vec2(fract(wv.x+.5*mod(cell.y,2.))-.5,fract(wv.y)));
  float arcs=smoothstep(.06,0.,abs(fract(wd*4.)-.5)-.38)*step(wd,1.);
  c+=RC*.05*arcs*smoothstep(.62,1.,su.y);
  // cursor light
  vec2 ld=(su-MS)*vec2(ar,1.);float l2=dot(ld,ld);
  c+=RC*ML*.28*exp(-l2*7.)+vec3(1.,.9,.9)*ML*.035*exp(-l2*40.);
  // grade: deep blacks, vignette, a touch of grain against banding
  c*=mix(.45,1.,smoothstep(1.2,.3,length((su-.5)*vec2(1.2,1.))));
  c+=(hash(p+fract(t))-.5)*.012;
  c=max(c,0.);
  c=mix(base,c,FADE);
  gl_FragColor=vec4(c*mix(.55,1.,DIM),1.);
}`;
let gl=null,prog=null,U={};
function initGL(){
  try{gl=sc.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'})}catch(e){gl=null}
  if(!gl)return false;
  const sh=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){console.warn('kyubi shader:',gl.getShaderInfoLog(s));return null}return s};
  const v=sh(gl.VERTEX_SHADER,VS),f=sh(gl.FRAGMENT_SHADER,FS);if(!v||!f){gl=null;return false}
  prog=gl.createProgram();gl.attachShader(prog,v);gl.attachShader(prog,f);gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS)){gl=null;return false}
  gl.useProgram(prog);
  const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const al=gl.getAttribLocation(prog,'a');gl.enableVertexAttribArray(al);gl.vertexAttribPointer(al,2,gl.FLOAT,false,0,0);
  ['RS','t','M','MS','ML','DIM','TS','FADE','PORT','DPR','SC','RC','LG'].forEach(n=>U[n]=gl.getUniformLocation(prog,n));
  sc.addEventListener('webglcontextlost',e=>{e.preventDefault();if(retired)return;gl=null;sx2=null;R.classList.remove('ks-gl');const n=sc.cloneNode();sc.replaceWith(n);sc=n;sizeScene(true)},false);
  R.classList.add('ks-gl');return true;
}
function renderGL(){
  gl.viewport(0,0,sc.width,sc.height);
  gl.uniform2f(U.RS,sc.width,sc.height);gl.uniform1f(U.DPR,SDPR);gl.uniform1f(U.t,t);
  gl.uniform2f(U.M,st.mx,st.my);gl.uniform2f(U.MS,ptr.x/W,ptr.y/H);gl.uniform1f(U.ML,st.ml);
  gl.uniform1f(U.DIM,st.dim);gl.uniform1f(U.TS,st.ts);gl.uniform1f(U.FADE,fade);gl.uniform1f(U.PORT,portrait?1:0);
  gl.uniform1f(U.SC,st.prog);gl.uniform3f(U.LG,ring.x,ring.y,ring.r);gl.uniform3f(U.RC,RED[0]/255,RED[1]/255,RED[2]/255);
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
}
/* no WebGL: the same mood with soft gradients on a 2D canvas */
let sx2=null;
function render2D(){
  if(!sx2)sx2=sc.getContext('2d');if(!sx2)return;
  sx2.setTransform(SDPR,0,0,SDPR,0,0);sx2.fillStyle='#060405';sx2.fillRect(0,0,W,H);
  const k=mix2(.55,1,st.dim)*fade,cx=ring.r?ring.x:W/2+st.mx*12,cy=ring.r?ring.y:H*(portrait?.42:.43)-st.prog*H*.25+st.my*8,r=Math.max(W,H)*.45*(1+.03*Math.sin(t*.6));
  let g=sx2.createRadialGradient(cx,cy,0,cx,cy,r);g.addColorStop(0,red(.32*k));g.addColorStop(1,red(0));sx2.fillStyle=g;sx2.fillRect(0,0,W,H);
  g=sx2.createLinearGradient(0,H,0,H*.35);g.addColorStop(0,red(.22*k));g.addColorStop(1,red(0));sx2.fillStyle=g;sx2.fillRect(0,0,W,H);
  sx2.strokeStyle=red(.35*k);sx2.lineWidth=1;sx2.beginPath();sx2.arc(cx,cy,ring.r||(portrait?Math.min(W*.56,H*.32):H*.32),t*.12,t*.12+TAU*.92);sx2.stroke();
}
const mix2=(a,b,k)=>a+(b-a)*k;
const renderScene=()=>gl?renderGL():render2D();

/* ---------- embers and dust (2D) ---------- */
let RED=[193,18,31],SP={},P=[];
const red=(a,m=0)=>`rgba(${RED[0]+(255-RED[0])*m|0},${RED[1]+(255-RED[1])*m|0},${RED[2]+(255-RED[2])*m|0},${a})`;
function radial(size,stops){const c=D.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d'),r=size/2,gr=g.createRadialGradient(r,r,0,r,r,r);
  stops.forEach(s=>gr.addColorStop(s[0],s[1]));g.fillStyle=gr;g.fillRect(0,0,size,size);return c}
function sprites(){SP.ember=radial(64,[[0,'rgba(255,240,222,1)'],[.16,red(1,.5)],[.42,red(.32)],[1,red(0)]]);SP.dust=radial(32,[[0,'rgba(255,245,240,.9)'],[1,'rgba(255,245,240,0)']])}
function readRed(){const c=px;c.fillStyle='#c1121f';c.fillStyle=getComputedStyle(R).getPropertyValue('--red').trim()||'#c1121f';
  const m=/^#([0-9a-f]{6})$/i.exec(c.fillStyle);if(!m)return;const n=parseInt(m[1],16),nr=[n>>16,n>>8&255,n&255];if(nr.join()!==RED.join()){RED=nr;sprites();if(terrain)terrain.setRed(RED)}}
new MutationObserver(readRed).observe(R,{attributes:true,attributeFilter:['style']});
function mkP(fresh){const z=rnd(.25,1),e=Math.random()<.7;
  return{x:rnd(0,W),y:fresh?rnd(0,H):H+rnd(5,60),z,e,vx:rnd(-.12,.12),vy:-rnd(.15,.55)*(e?1:.45),r:e?rnd(.7,2.2):rnd(.5,1.3),ph:rnd(0,TAU),f:rnd(1.4,4)}}
function syncP(){const n=Math.round((mobile?28:80)*q);while(P.length<n)P.push(mkP(true));P.length=n}
function particles(dt,dy){
  const L=live(),R2=(mobile?90:140)**2;
  for(const p of P){p.y-=dy*p.z*.22;p.x+=(p.vx+Math.sin(t*.6+p.ph)*.18*p.z)*dt*60;p.y+=p.vy*p.z*dt*60;
    if(L){const ax=p.x-ptr.x,ay=p.y-ptr.y,d2=ax*ax+ay*ay;if(d2<R2&&d2>1){const d=Math.sqrt(d2),f=(1-d2/R2)*2.4*p.z*dt*60;p.x+=ax/d*f;p.y+=ay/d*f}}
    if(p.y<-20||p.x<-30||p.x>W+30)Object.assign(p,mkP(false));else if(p.y>H+80)p.y=-10}
}
function drawP(){
  px.setTransform(DPR,0,0,DPR,0,0);px.clearRect(0,0,W,H);px.globalCompositeOperation='lighter';
  const mx=st.mx*.5,my=st.my*.5;
  for(const p of P){if(p.e){px.globalAlpha=(.35+.65*(.5+.5*Math.sin(t*p.f+p.ph)))*(.35+.65*p.z);const r=p.r*4.2*(.6+p.z*.6);px.drawImage(SP.ember,p.x-mx*36*p.z-r,p.y-my*24*p.z-r,r*2,r*2)}
    else{px.globalAlpha=.22*p.z+.05;const r=p.r*3;px.drawImage(SP.dust,p.x-mx*30*p.z-r,p.y-my*20*p.z-r,r*2,r*2)}}
  px.globalCompositeOperation='source-over';px.globalAlpha=1;
}

/* ---------- state per frame ---------- */
function heroH(){const h=D.getElementById('top');return h&&h.offsetParent?h.offsetHeight:H}
function update(dt){
  const y=scrollY,dy=y-sy;sv=lerp(sv,dy/dt,.15);sy=y;
  const onPage=D.body.classList.contains('pp');
  const pr=onPage?1:clamp(y/heroH(),0,1);st.prog=lerp(st.prog,pr,ease(dt,6));
  st.dim=lerp(1,mobile?.16:.24,clamp((st.prog-.15)/.7,0,1));
  const L=live();
  st.mx=lerp(st.mx,L?ptr.x/W*2-1:0,ease(dt,2.5));st.my=lerp(st.my,L?ptr.y/H*2-1:0,ease(dt,2.5));
  st.ml=lerp(st.ml,L&&!ptr.touch?1:0,ease(dt,3));
  st.ts=lerp(st.ts,clamp(Math.abs(sv)/1400,0,.9),ease(dt,2));
  if(fade<1)fade=Math.min(1,fade+dt/1.4);
  logo(dt,onPage);
  particles(dt,dy);
}

/* ---------- hero logo: part of the backdrop (css/hero.css, layers from tools/logo/make.py) ----------
   The light behind it moves least, the logo a little more, the smoke in front the most: that is what gives depth.
   Uniform scale only: its proportions never change. The ring of the shader follows the logo and stands around its golden circle */
let lay=null;const ring={x:0,y:0,r:0};
function measure(){const h=D.querySelector('#herologo .lgs'),i=h&&h.querySelector('.logoimg');lay=null;if(!h||!h.offsetWidth)return;
  let x=0,y=0;for(let e=i;e;e=e.offsetParent){x+=e.offsetLeft;y+=e.offsetTop}
  lay={h,x,y,w:i.offsetWidth,k:i.offsetHeight,b:h.querySelector('.lg-b'),m:h.querySelector('.lg-m'),f:h.querySelectorAll('.lg-f'),set:''}}
// the logo arrives after the background (and changes size with the window): look again, also when nothing moves
if('ResizeObserver'in window&&D.getElementById('herologo'))new ResizeObserver(()=>{lay=null;if(reduced)stillSoon()}).observe(D.getElementById('herologo'));
function logo(dt,onPage){
  if(!lay||!lay.h.isConnected||frames%45===0)measure();
  if(!lay||!lay.k){ring.r=0;return}
  const p=clamp(st.prog,0,1),e=onPage?0:p*p*(3-2*p),mx=mobile?0:st.mx,my=mobile?0:st.my;
  ring.x=lay.x+lay.w*.505-mx*4;ring.y=lay.y+lay.k*.47-scrollY*.82-my*3;ring.r=lay.w*.545;
  if(p>=1)return;
  const k=[e,mx,my].map(v=>v.toFixed(3)).join();if(k===lay.set)return;lay.set=k;
  if(lay.b)lay.b.style.transform=`translate3d(${(-mx*7).toFixed(1)}px,${(e*46-my*5).toFixed(1)}px,0) scale(${(1+e*.1).toFixed(4)})`;
  lay.m.style.transform=`translate3d(${(mx*3).toFixed(1)}px,${(my*2).toFixed(1)}px,0) scale(${(1+e*.05).toFixed(4)})`;
  lay.f.forEach((f,i)=>{f.style.transform=`translate3d(${(mx*(9+i*7)).toFixed(1)}px,${(-e*(50+i*50)).toFixed(1)}px,0)`;f.style.opacity=(1-e*.4).toFixed(3)});
}

/* ---------- loop ---------- */
let cost=0,gap=16;
function sizeScene(force){ // scene resolution: device quality x adaptive quality, lower when it is only an ambient backdrop
  const r=SDPR0*sq*(amb?.6:1);if(!force&&Math.abs(r-SDPR)<.01&&sc.width)return;SDPR=r;sc.width=Math.round(W*SDPR);sc.height=Math.round(H*SDPR);
  if(sx2){sx2=null}}
function loop(now){
  raf=requestAnimationFrame(loop);if(R.classList.contains('ld')){last=now;return} // loading screen on top: nothing to draw yet
  const el=now-last,target=mobile||amb?31:15;
  if(el<target)return; // ~60fps on desktop in the hero, ~30fps on phones and behind content
  last=now;const dt=Math.min(el/1000,.06);t+=dt;frames++;
  const a=st.prog>.95;if(a!==amb){amb=a;sizeScene()}
  update(dt);const t0=performance.now();
  if(terrain)terrain.render(dt,tstate());
  if(!retired){renderScene();drawP()}
  cost=cost*.95+(performance.now()-t0)*.05;
  // keep it smooth on weak devices: if frames arrive late (GPU or CPU struggling), lower the scene resolution step by step
  gap=gap*.92+el*.08;
  if(terrain&&retired){if(frames%90===0&&gap>(target+2)*1.45&&terrain.lower())gap=target;return}
  if(frames%90===0&&fade>=1){if(gap>(target+2)*1.45&&sq>.5){sq=Math.max(.5,sq*.75);sizeScene()}
    if(cost>(mobile?12:9)&&q>.5){q=Math.max(.5,q-.25);syncP()}}
}
function start(){if(running||reduced||D.hidden)return;running=true;last=performance.now();raf=requestAnimationFrame(loop)}
function stop(){running=false;cancelAnimationFrame(raf)}
function still(){ // reduced motion: the background, calm and still
  const y=scrollY,onPage=D.body.classList.contains('pp'),pr=onPage?1:clamp(y/heroH(),0,1);
  Object.assign(st,{prog:pr,dim:lerp(1,mobile?.16:.24,clamp((pr-.15)/.7,0,1)),mx:0,my:0,ml:0,ts:0});
  D.querySelectorAll('#herologo .lgs>*').forEach(e=>{e.style.transform=e.style.opacity=''});measure();if(lay){lay.set='';ring.x=lay.x+lay.w*.505;ring.y=lay.y+lay.k*.47-y*.95;ring.r=lay.w*.545}else ring.r=0;
  t=0;fade=1;if(terrain)terrain.render(0,tstate());if(!retired)renderScene();px.setTransform(1,0,0,1,0,0);px.clearRect(0,0,pc.width,pc.height)}
let stillQ=false;const stillSoon=()=>{if(stillQ)return;stillQ=true;requestAnimationFrame(()=>{stillQ=false;if(reduced)still()})};

function resize(e){
  // phones: the address bar showing or hiding only changes the height a little; the canvases already cover the
  // largest viewport (CSS 100lvh), so keep drawing as is instead of resizing mid-scroll (no flash, no jump)
  if(e&&mobile&&innerWidth===W&&Math.abs(innerHeight-H)<160)return;
  W=innerWidth;H=Math.max(innerHeight,pc.clientHeight||0);mobile=W<760||COARSE.matches;
  DPR=Math.min(devicePixelRatio||1,mobile?1:1.5)*(q<.8?.75:1);
  SDPR0=Math.min(devicePixelRatio||1,mobile?1.5:1.25);SDPR=0;
  pc.width=Math.round(W*DPR);pc.height=Math.round(H*DPR);sizeScene();
  portrait=W/H<1.05||W<761;lay=null;syncP();if(terrain)terrain.resize(W,H,portrait);if(reduced)still();
}

/* ---------- 3D wireframe terrain: loaded after the page, replaces this shader when it runs ---------- */
const tstate=()=>({mx:st.mx,my:st.my,prog:st.prog,dim:st.dim,ts:st.ts,fade:1,amb});
function loadTerrain(){
  if(!gl||!wire())return; // calm backdrop chosen (the default), or no WebGL here
  import(new URL('kyubi-terrain.js',SRC).href).then(m=>{
    let tr;try{tr=m.createTerrain({mobile,portrait,W,H,red:RED})}catch(e){console.warn('kyubi terrain:',e);return}
    const c=tr.canvas;c.id='kterrain';c.setAttribute('aria-hidden','true');sc.after(c);
    c.addEventListener('webglcontextlost',e=>{e.preventDefault();terrain=null;c.remove();if(retired)revive()},false);
    terrain=tr;terrain.render(0,tstate());
    requestAnimationFrame(()=>requestAnimationFrame(()=>c.classList.add('on')));
    setTimeout(retire,1700);if(reduced)still();
  }).catch(e=>console.warn('kyubi terrain:',e));
}
function retire(){ // the terrain is showing: stop the fallback shader and the 2D embers, free its GPU context
  if(!terrain)return;retired=true;
  try{const x=gl&&gl.getExtension('WEBGL_lose_context');gl=null;sc.remove();x&&x.loseContext()}catch(e){}
  px.setTransform(1,0,0,1,0,0);px.clearRect(0,0,pc.width,pc.height);
}
function revive(){ // the terrain lost its context: bring back the light 2D backdrop
  retired=false;sx2=null;const n=D.createElement('canvas');n.id='kscene';n.setAttribute('aria-hidden','true');D.body.prepend(n);sc=n;sizeScene(true);if(reduced)still();
}
const later=()=>R.classList.contains('ld')?D.addEventListener('kyubi:ready',later,{once:true}):('requestIdleCallback' in window)?requestIdleCallback(loadTerrain,{timeout:1500}):setTimeout(loadTerrain,400);

/* ---------- reduce-motion toggle ---------- */
const btn=D.createElement('button');btn.id='mot';btn.type='button';D.body.append(btn);
function apply(){
  R.classList.toggle('rm',reduced);btn.setAttribute('aria-pressed',String(reduced));
  const lb=reduced?'تشغيل الحركة · Enable motion':'تقليل الحركة · Reduce motion';btn.title=lb;btn.setAttribute('aria-label',lb);btn.textContent=reduced?'▶':'❚❚';
  if(reduced){stop();still()}else start();
}
btn.onclick=()=>{reduced=!reduced;store.set(reduced?'reduce':'full');apply()};
MQ.addEventListener&&MQ.addEventListener('change',()=>{if(!store.get()){reduced=MQ.matches;apply()}});
const showBtn=()=>btn.classList.toggle('on',!mobile||scrollY>H*.7); // phones: keep the hero clear, show after scrolling

/* ---------- header: lighter, more transparent glass as the page scrolls (0 at the top, 1 after ~260px) ---------- */
let hq=false;const hdr=D.querySelector('header');
const hglass=()=>{hq=false;if(hdr)hdr.style.setProperty('--hp',clamp(scrollY/260,0,1).toFixed(3))};
addEventListener('scroll',()=>{if(!hq){hq=true;requestAnimationFrame(hglass)}},{passive:true});hglass();

/* ---------- input ---------- */
const pt=e=>{ptr.x=e.clientX;ptr.y=e.clientY;ptr.at=performance.now();ptr.on=true;ptr.touch=e.pointerType!=='mouse'};
addEventListener('pointermove',e=>{if(e.pointerType==='mouse'||e.pressure>0)pt(e)},{passive:true});
addEventListener('pointerdown',pt,{passive:true});
D.addEventListener('mouseleave',()=>{ptr.on=false});
addEventListener('scroll',()=>{showBtn();if(reduced)stillSoon()},{passive:true});
addEventListener('hashchange',()=>{if(reduced)setTimeout(still,60)});
addEventListener('resize',e=>{resize(e);showBtn()});
D.addEventListener('visibilitychange',()=>D.hidden?stop():start());

/* ---------- boot ---------- */
sprites();readRed();initGL();resize();
const saved=store.get();reduced=saved?saved==='reduce':MQ.matches;
apply();showBtn();
if(D.readyState==='complete')later();else addEventListener('load',later,{once:true});
})();
