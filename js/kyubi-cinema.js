/* KYUBI ART: cinematic scroll layer (scrollytelling).
   One fixed atmosphere between the 3D background and the page: drifting smoke and fog in three depths (parallax), a soft
   red key light and rising sparks. Every value follows the scroll
   position itself (never time-based "play once" animations), so the whole scene runs forward when scrolling down and
   backward when scrolling up, and the visitor keeps full control: no scroll hijacking, no snapping.
     - each section is a "scene": the light and the fog glide to that scene's place and mood as it arrives
     - headings reveal word by word, a red brush cut opens each scene, a faint kanji drifts behind it
     - product and category images open with a reveal and move with a light parallax / zoom while in view
   Appearing on scroll is started by the watcher in js/app.js (.rv/.in); windows and buttons are in css/motion.css and css/glass.css.
   Only reads the page: products, texts, sign-in, admin and data are untouched. Pauses in background tabs and on the
   product page, is lighter on phones, and turns itself off with prefers-reduced-motion or the on-page motion toggle. */
(()=>{'use strict';
if(window.__kyubiCine)return;window.__kyubiCine=1;
const D=document,R=D.documentElement,B=D.body,PI=Math.PI;
const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,k)=>a+(b-a)*k,sm=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
const MQ=matchMedia('(prefers-reduced-motion: reduce)'),COARSE=matchMedia('(pointer: coarse)');
const still=()=>MQ.matches||R.classList.contains('rm');
R.classList.add('kc');

/* ---------- atmosphere layer ---------- */
const box=D.createElement('div');box.id='kcine';box.setAttribute('aria-hidden','true');
box.innerHTML='<div class="kc-light"></div><div class="kc-fog f1"></div><div class="kc-fog f2"></div><div class="kc-fog f3"></div><canvas></canvas><div class="kc-vig"></div>';
const bg=D.getElementById('kbg');if(bg)bg.after(box);else B.prepend(box);
const cv=box.querySelector('canvas'),cx=cv.getContext('2d');

/* ---------- scenes: how the light falls and how dense the fog is in each section (x mirrors in RTL) ---------- */
const SC={
  top:    {lx:.5, ly:.42,li:1,  fog:.75},
  aotm:   {lx:.5, ly:.3, li:.5, fog:.4},
  new:    {lx:.82,ly:.35,li:.55,fog:.45},
  offers: {lx:.3, ly:.4, li:.7, fog:.5},
  cats:   {lx:.2, ly:.45,li:.6, fog:.55},
  about:  {lx:.72,ly:.45,li:1,  fog:.85},
  contact:{lx:.5, ly:.6, li:.85,fog:.8}
};
const KJ={new:'新',offers:'特',cats:'品',about:'狐',contact:'縁'};
const KEYS=['lx','ly','li','fog'];
const cur={lx:.5,ly:.42,li:1,fog:.75};let tgt={...cur},sceneIx=0;

let W=0,H=0,DPR=1,mobile=false,sy=scrollY,sv=0,svs=0,t=0,last=0,raf=0,dirty=true,sparks=[],seen=new Set();
const secs=()=>['top','aotm','new','offers','cats','about','contact'].map(id=>D.getElementById(id)).filter(e=>e&&e.offsetParent!==null);

/* scene blend from the scroll position: hold a scene, then cross-fade into the next one near its end */
function scene(){
  const L=secs(),vc=H*.5,rtl=R.dir==='rtl';if(!L.length)return;
  let i=0,f=0;
  for(let k=0;k<L.length;k++){const r=L[k].getBoundingClientRect();if(r.top<=vc){i=k;f=r.height?(vc-r.top)/r.height:1}}
  const a=SC[L[i].id],b=SC[(L[i+1]||L[i]).id],m=sm((f-.55)/.45);
  KEYS.forEach(k=>tgt[k]=lerp(a[k],b[k],m));sceneIx=i+m;
  if(rtl)tgt.lx=1-tgt.lx;
  // values for CSS: --sp (-1 above … 0 centred … 1 below) and the brush cut that opens each scene. Written on the two elements that
  // use them, not on the section: a value on the section makes the browser work through everything inside it on every frame
  L.forEach(e=>{const r=e.getBoundingClientRect();if(r.bottom<-H||r.top>2*H)return;
    const o=e.querySelector(':scope>.kc-kj'),c=e.querySelector(':scope>.kc-cut');
    if(o)o.style.setProperty('--sp',clamp((r.top+r.height/2-vc)/H,-1.5,1.5).toFixed(3));
    if(c)c.style.setProperty('--cut',sm((H-r.top)/(H*.55)).toFixed(3))});
  box.style.setProperty('--s',sceneIx.toFixed(3));
  // hero exit: each line stays clear while it is read, then drifts and fades only as it reaches the header (and comes back on the way up)
  const hero=D.getElementById('top');if(hero){const v=clamp(-hero.getBoundingClientRect().top/(hero.offsetHeight*.7),0,1).toFixed(3);hero.querySelectorAll('.sub,.kj').forEach(e=>e.style.setProperty('--hx',v))}
  D.querySelectorAll('.hero p,.hero .cta,.hero .soc').forEach(e=>{const y=e.getBoundingClientRect().top+(e._hy||0)*18,v=clamp((140-y)/85,0,1);if(v===e._hy)return;e._hy=v;e.style.setProperty('--hy',v.toFixed(3));e.style.setProperty('--hf',v?`opacity(${(1-v).toFixed(3)})`:'none')});
}
/* images in view: light parallax and zoom tied to their place on screen */
const io='IntersectionObserver'in window?new IntersectionObserver(es=>es.forEach(e=>e.isIntersecting?seen.add(e.target):seen.delete(e.target)),{rootMargin:'15% 0px'}):null;
function images(){seen.forEach(c=>{const r=c.getBoundingClientRect();const v=clamp((r.top+r.height/2-H/2)/H,-1,1);c.style.setProperty('--cp',v.toFixed(3));c.style.setProperty('--ca',Math.abs(v).toFixed(3))})}

/* ---------- headings: word by word reveal (rebuilt whenever the site redraws a text) ---------- */
function split(h){
  const tx=h.textContent;if(h.dataset.kw===tx&&h.querySelector('.kw'))return;
  // Latin words stay together in Arabic, otherwise their order would flip
  const w=(R.dir==='rtl'&&h.dir!=='ltr'?tx.replace(/([A-Za-z])\s+(?=[A-Za-z])/g,'$1\u00a0'):tx).split(/([ \t\n]+)/);h.textContent='';let n=0;
  w.forEach(p=>{if(!p)return;if(/^[ \t\n]+$/.test(p)){h.append(p);return}const o=D.createElement('span'),i=D.createElement('span');o.className='kw';i.textContent=p;o.style.setProperty('--i',n++);o.append(i);h.append(o)});
  h.dataset.kw=h.textContent;h.classList.add('kx');
}
function decorate(){
  D.querySelectorAll('#site section h2').forEach(split);
  secs().forEach(s=>{
    if(s.id!=='top'&&!s.querySelector(':scope>.kc-cut')){const c=D.createElement('i');c.className='kc-cut';c.setAttribute('aria-hidden','true');s.prepend(c)}
    if(KJ[s.id]&&!s.querySelector(':scope>.kc-kj')){const k=D.createElement('span');k.className='kc-kj';k.lang='ja';k.setAttribute('aria-hidden','true');k.textContent=KJ[s.id];s.prepend(k)}
  });
  if(io)D.querySelectorAll('#site .tile,#site .seal').forEach(c=>{if(!c._kc){c._kc=1;io.observe(c)}});
  dirty=true;kick();
}
// the site redraws its content when data or language change: decorate again right after each redraw
if(typeof window.render==='function'){const r0=window.render;window.render=function(){const v=r0.apply(this,arguments);try{decorate()}catch(e){}return v}}

/* ---------- canvas: sparks ---------- */
let spr=null;
function sprite(){spr=D.createElement('canvas');spr.width=spr.height=32;const g=spr.getContext('2d'),r=g.createRadialGradient(16,16,0,16,16,16);
  r.addColorStop(0,'rgba(255,235,225,1)');r.addColorStop(.25,'rgba(255,70,70,.85)');r.addColorStop(1,'rgba(193,18,31,0)');g.fillStyle=r;g.fillRect(0,0,32,32)}
function seed(){const n=mobile?26:60;sparks=[];for(let i=0;i<n;i++)sparks.push(spark(true))}
function spark(any){const z=Math.random();return{x:Math.random()*W,y:any?Math.random()*H*DPR:H*DPR+20,z,v:(8+Math.random()*22)*(.4+z),r:(1+z*2.6)*DPR,ph:Math.random()*6.3,l:Math.random()}}
function size(){
  mobile=COARSE.matches||innerWidth<761;DPR=Math.min(devicePixelRatio||1,mobile?1:1.25);
  // W: canvas width in device pixels; H: viewport height in CSS pixels (scroll maths)
  W=Math.round(innerWidth*DPR);H=innerHeight;cv.width=W;cv.height=Math.round(H*DPR);seed();dirty=true;
}
function draw(dt){
  cx.setTransform(1,0,0,1,0,0);cx.clearRect(0,0,cv.width,cv.height);
  cx.globalCompositeOperation='lighter';const hD=H*DPR,drift=svs*.06;
  sparks.forEach((p,i)=>{p.y-=(p.v*DPR*dt)+drift*p.z*DPR*dt;p.x+=Math.sin(t*.7+p.ph)*.25*DPR;p.l+=dt*.12;
    if(p.y<-20||p.y>hD+40||p.l>1)sparks[i]=spark(false),p=sparks[i];
    const a=Math.sin(PI*clamp(p.l,0,1))*(.25+.75*p.z)*(.5+.5*cur.fog);cx.globalAlpha=a;cx.drawImage(spr,p.x-p.r*2,p.y-p.r*2,p.r*4,p.r*4)});
  cx.globalAlpha=1;cx.globalCompositeOperation='source-over';
}

/* ---------- loop: eases toward the scroll targets; sleeps when nothing moves ---------- */
function frame(now){
  raf=0;const dt=Math.min(.05,(now-(last||now))/1000);last=now;t+=dt;
  const y=scrollY;sv=lerp(sv,dt?(y-sy)/dt:0,.2);sy=y;svs=lerp(svs,sv,.1);
  if(dirty){scene();images();dirty=false}
  const k=1-Math.exp(-dt*3.2);KEYS.forEach(n=>cur[n]=lerp(cur[n],tgt[n],k));
  box.style.setProperty('--lx',(cur.lx*100).toFixed(2)+'%');box.style.setProperty('--ly',(cur.ly*100).toFixed(2)+'%');
  box.style.setProperty('--li',cur.li.toFixed(3));box.style.setProperty('--fog',cur.fog.toFixed(3));
  draw(dt);
  if(!D.hidden&&!still())raf=requestAnimationFrame(frame);
}
function kick(){if(!raf&&!D.hidden&&!still()){last=0;raf=requestAnimationFrame(frame)}}
function stillFrame(){ // reduced motion: a calm still picture that follows the section, no movement
  if(raf){cancelAnimationFrame(raf);raf=0}scene();Object.assign(cur,tgt);
  box.style.setProperty('--lx',(cur.lx*100)+'%');box.style.setProperty('--ly',(cur.ly*100)+'%');box.style.setProperty('--li',cur.li);box.style.setProperty('--fog',cur.fog);
  draw(0);
}
let sq=false;
addEventListener('scroll',()=>{dirty=true;if(still()){if(!sq){sq=true;setTimeout(()=>{sq=false;stillFrame()},120)}}else kick()},{passive:true});
let rt=0;addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(()=>{size();still()?stillFrame():kick()},150)});
addEventListener('hashchange',()=>{dirty=true;setTimeout(()=>still()?stillFrame():kick(),60)});
D.addEventListener('visibilitychange',()=>{if(!D.hidden)still()?stillFrame():kick()});
const onMode=()=>{still()?stillFrame():kick()};MQ.addEventListener&&MQ.addEventListener('change',onMode);
new MutationObserver(onMode).observe(R,{attributes:true,attributeFilter:['class','dir']});
sprite();size();decorate();
// begin once the loading screen is gone (nothing competes with it), or at once if it is not there
const go=()=>{dirty=true;still()?stillFrame():kick()};
if(R.classList.contains('ld'))D.addEventListener('kyubi:ready',go,{once:true});else go();
})();
