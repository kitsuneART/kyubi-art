/* KYUBI ART: cinematic scroll layer (scrollytelling).
   One fixed atmosphere between the 3D background and the page: drifting smoke and fog in three depths (parallax), a soft
   red key light, rising sparks and a nine-tailed kitsune drawn as glowing line art. Every value follows the scroll
   position itself (never time-based "play once" animations), so the whole scene runs forward when scrolling down and
   backward when scrolling up, and the visitor keeps full control: no scroll hijacking, no snapping.
     - each section is a "scene": the fox, the light and the fog glide to that scene's place and mood as it arrives
     - headings reveal word by word, a red brush cut opens each scene, a faint kanji drifts behind it
     - product and category images open with a reveal and move with a light parallax / zoom while in view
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

/* ---------- scenes: where the fox sits and how the light falls in each section (x mirrors in RTL) ---------- */
const SC={
  top:    {x:.5, y:.58,s:1.05,a:.13,sp:.2, lx:.5, ly:.42,li:1,  fog:.75},
  new:    {x:.86,y:.5, s:.78, a:.17,sp:.62,lx:.82,ly:.35,li:.55,fog:.45},
  cats:   {x:.12,y:.54,s:.74, a:.13,sp:.78,lx:.2, ly:.45,li:.6, fog:.55},
  about:  {x:.74,y:.52,s:.95,a:.32,sp:1,  lx:.72,ly:.45,li:1,  fog:.85},
  custom: {x:.18,y:.5, s:.82, a:.15,sp:.72,lx:.25,ly:.5, li:.55,fog:.5},
  contact:{x:.5, y:.6, s:.92, a:.2, sp:1,  lx:.5, ly:.6, li:.85,fog:.8}
};
const KJ={new:'新',cats:'品',about:'狐',custom:'創',contact:'縁'};
const KEYS=['x','y','s','a','sp','lx','ly','li','fog'];
const cur={x:.5,y:.58,s:1,a:0,sp:.2,lx:.5,ly:.42,li:1,fog:.75};let tgt={...cur},sceneIx=0;

let W=0,H=0,DPR=1,mobile=false,sy=scrollY,sv=0,svs=0,t=0,last=0,raf=0,dirty=true,sparks=[],seen=new Set();
const secs=()=>['top','new','cats','about','custom','contact'].map(id=>D.getElementById(id)).filter(e=>e&&e.offsetParent!==null);

/* scene blend from the scroll position: hold a scene, then cross-fade into the next one near its end */
function scene(){
  const L=secs(),vc=H*.5,rtl=R.dir==='rtl';if(!L.length)return;
  let i=0,f=0;
  for(let k=0;k<L.length;k++){const r=L[k].getBoundingClientRect();if(r.top<=vc){i=k;f=r.height?(vc-r.top)/r.height:1}}
  const a=SC[L[i].id],b=SC[(L[i+1]||L[i]).id],m=sm((f-.55)/.45);
  KEYS.forEach(k=>tgt[k]=lerp(a[k],b[k],m));sceneIx=i+m;
  if(rtl){tgt.x=1-tgt.x;tgt.lx=1-tgt.lx}
  if(mobile){tgt.x=lerp(tgt.x,.5,.75);tgt.a*=.62;tgt.s*=.92}
  if(B.classList.contains('pp'))tgt.a=0;
  // per-section values for CSS: --sp (-1 above … 0 centred … 1 below) and the brush cut that opens each scene
  L.forEach(e=>{const r=e.getBoundingClientRect();if(r.bottom<-H||r.top>2*H)return;
    e.style.setProperty('--sp',clamp((r.top+r.height/2-vc)/H,-1.5,1.5).toFixed(3));
    e.style.setProperty('--cut',sm((H-r.top)/(H*.55)).toFixed(3))});
  box.style.setProperty('--s',sceneIx.toFixed(3));
  // hero exit: text drifts and fades as the hero leaves (and comes back on the way up)
  const hero=D.getElementById('top');if(hero)hero.style.setProperty('--hx',clamp(-hero.getBoundingClientRect().top/(hero.offsetHeight*.7),0,1).toFixed(3));
}
/* images in view: light parallax and zoom tied to their place on screen */
const io='IntersectionObserver'in window?new IntersectionObserver(es=>es.forEach(e=>e.isIntersecting?seen.add(e.target):seen.delete(e.target)),{rootMargin:'15% 0px'}):null;
function images(){seen.forEach(c=>{const r=c.getBoundingClientRect();const v=clamp((r.top+r.height/2-H/2)/H,-1,1);c.style.setProperty('--cp',v.toFixed(3));c.style.setProperty('--ca',Math.abs(v).toFixed(3))})}

/* ---------- headings: word by word reveal (rebuilt whenever the site redraws a text) ---------- */
function split(h){
  const tx=h.textContent;if(h.dataset.kw===tx&&h.querySelector('.kw'))return;
  const w=tx.split(/(\s+)/);h.textContent='';let n=0;
  w.forEach(p=>{if(!p)return;if(/^\s+$/.test(p)){h.append(p);return}const o=D.createElement('span'),i=D.createElement('span');o.className='kw';i.textContent=p;o.style.setProperty('--i',n++);o.append(i);h.append(o)});
  h.dataset.kw=tx;h.classList.add('kx');
}
function decorate(){
  D.querySelectorAll('#site section h2').forEach(split);
  secs().forEach(s=>{
    if(s.id!=='top'&&!s.querySelector(':scope>.kc-cut')){const c=D.createElement('i');c.className='kc-cut';c.setAttribute('aria-hidden','true');s.prepend(c)}
    if(KJ[s.id]&&!s.querySelector(':scope>.kc-kj')){const k=D.createElement('span');k.className='kc-kj';k.lang='ja';k.setAttribute('aria-hidden','true');k.textContent=KJ[s.id];s.prepend(k)}
  });
  if(io)D.querySelectorAll('#site .card,#site .tile,#site .seal').forEach(c=>{if(!c._kc){c._kc=1;io.observe(c)}});
  dirty=true;kick();
}
// the site redraws its content when data or language change: decorate again right after each redraw
if(typeof window.render==='function'){const r0=window.render;window.render=function(){const v=r0.apply(this,arguments);try{decorate()}catch(e){}return v}}

/* ---------- canvas: sparks + nine-tailed kitsune ---------- */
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
// geometric sitting fox (low-poly, unit size, y down): head 0–18, chest 19–24
const V=[[0,-.36],[-.6,-1.12],[-.82,-.2],[-.28,-.46],[.6,-1.12],[.82,-.2],[.28,-.46],[-.55,-.68],[.55,-.68],
 [-.78,.1],[.78,.1],[-.42,.42],[.42,.42],[-.14,.66],[.14,.66],[0,.84],[-.33,-.05],[.33,-.05],[0,.12],
 [-.7,1.08],[.7,1.08],[0,1.02],[-.34,1.46],[.34,1.46],[0,1.62]];
const TR=[[1,2,7],[1,7,3],[7,2,3],[4,8,5],[4,6,8],[8,6,5],[0,3,16],[0,16,18],[0,18,17],[0,17,6],[3,2,16],[6,17,5],[2,9,16],[5,17,10],
 [9,11,16],[10,17,12],[16,11,18],[17,18,12],[11,13,18],[12,18,14],[13,15,18],[14,18,15],
 [9,19,11],[11,19,21],[11,21,13],[13,21,15],[15,21,14],[14,21,12],[12,21,20],[10,12,20],[19,22,21],[21,22,24],[21,24,23],[21,23,20]];
const EAR=new Set([1,7]),CHEST=new Set([22,23,24,25,26,27,28,29,30,31,32,33]);
const ED=(()=>{const s=new Set(),o=[];TR.forEach(t=>[[0,1],[1,2],[2,0]].forEach(([a,b])=>{const k=Math.min(t[a],t[b])+'-'+Math.max(t[a],t[b]);if(!s.has(k)){s.add(k);o.push([t[a],t[b]])}}));return o})();

// one bushy tail: thin at the root, full toward the end, a rounded white tip; it sweeps outward and sways
function tail(px,py,size,ang,len,i,spread){
  const N=34,pts=[];let x=px,y=py,a=ang;const side=(i-4)/4,step=len/N;
  for(let k=0;k<=N;k++){const u=k/N;pts.push([x,y,u]);
    a+=(side*(u<.5?.055:-.025)+Math.sign(side||1)*Math.sin(u*PI*1.6)*.018+Math.sin(t*.75+i*.9+u*2.2)*.03*(1+Math.min(2,Math.abs(svs)/600))+svs*.0003*u)*(.35+u);x+=Math.cos(a)*step;y+=Math.sin(a)*step}
  const L=[],Rr=[];
  for(let k=0;k<pts.length;k++){const p=pts[k],q=pts[Math.min(k+1,N)],o=pts[Math.max(k-1,0)],dx=q[0]-o[0],dy=q[1]-o[1],d=Math.hypot(dx,dy)||1,u=p[2],
    w=size*.2*Math.pow(u,.5)*Math.pow(Math.max(0,1-u),.85)/.41*(.78+.22*spread)+size*.008;L.push([p[0]-dy/d*w,p[1]+dx/d*w]);Rr.push([p[0]+dy/d*w,p[1]-dx/d*w])}
  const e=pts[N],g=cx.createLinearGradient(px,py,e[0],e[1]);
  g.addColorStop(0,'rgba(120,8,16,0)');g.addColorStop(.3,'rgba(150,12,24,.24)');g.addColorStop(.75,'rgba(200,24,36,.36)');g.addColorStop(1,'rgba(225,50,56,.4)');
  cx.beginPath();cx.moveTo(L[0][0],L[0][1]);L.forEach(p=>cx.lineTo(p[0],p[1]));for(let k=Rr.length-1;k>=0;k--)cx.lineTo(Rr[k][0],Rr[k][1]);cx.closePath();
  cx.fillStyle=g;cx.fill();cx.strokeStyle='rgba(230,40,50,.5)';cx.lineWidth=Math.max(1,size*.005);cx.stroke();
  // white tip: only the last part of the tail itself
  const t0=Math.floor(N*.84);cx.beginPath();cx.moveTo(L[t0][0],L[t0][1]);for(let k=t0;k<=N;k++)cx.lineTo(L[k][0],L[k][1]);for(let k=N;k>=t0;k--)cx.lineTo(Rr[k][0],Rr[k][1]);cx.closePath();
  cx.fillStyle='rgba(255,226,222,.38)';cx.fill();
  // fur strands along the tail
  cx.beginPath();for(let k=4;k<=N;k++)cx.lineTo(pts[k][0],pts[k][1]);cx.strokeStyle='rgba(255,150,150,.12)';cx.lineWidth=Math.max(1,size*.004);cx.stroke();
}
function fox(){
  const s=Math.min(W,H*DPR)*.34*cur.s,x=cur.x*W,y=(cur.y-.12)*H*DPR,sp=cur.sp,h=s*.62;if(cur.a<.005)return;
  const P=V.map(v=>[x+v[0]*h,y+v[1]*h]);
  cx.save();cx.globalAlpha=cur.a;cx.globalCompositeOperation='lighter';
  // nine tails fan out from behind the body; they open as the story goes on, sway with time and trail the scroll
  const bx=x,by=y+h*1.2,fan=.3+1.35*sp;
  for(const i of [0,8,1,7,2,6,3,5,4]){const k=(i-4)/4,ang=-PI/2+k*fan+Math.sin(t*.5+i)*.025,len=s*(1.75+.35*Math.cos(k*1.5))*(.7+.3*sp);tail(bx,by,s,ang,len,i,sp)}
  cx.globalCompositeOperation='source-over';
  // body: dark facets for the head, pale fur on the chest, red inner ears
  TR.forEach((t3,n)=>{cx.beginPath();cx.moveTo(P[t3[0]][0],P[t3[0]][1]);cx.lineTo(P[t3[1]][0],P[t3[1]][1]);cx.lineTo(P[t3[2]][0],P[t3[2]][1]);cx.closePath();
    cx.fillStyle=n===1||n===4?'rgba(120,10,20,.9)':CHEST.has(n)?`rgba(${46+(n*9)%22},${38+(n*7)%14},${40+(n*5)%14},.9)`:`rgba(${16+(n*7)%14},${6+(n*3)%6},${8+(n*5)%7},.94)`;cx.fill()});
  cx.globalCompositeOperation='lighter';cx.beginPath();ED.forEach(([a,b])=>{cx.moveTo(P[a][0],P[a][1]);cx.lineTo(P[b][0],P[b][1])});
  cx.strokeStyle='rgba(193,18,31,.32)';cx.lineWidth=Math.max(2,s*.014);cx.stroke();cx.strokeStyle='rgba(255,95,95,.75)';cx.lineWidth=Math.max(1,s*.0045);cx.stroke();
  // kitsune markings above the eyes, and the eyes: slanted slits that glow brighter while the page moves
  cx.globalAlpha=Math.min(1,cur.a*2.4);const gl=.6+.4*Math.min(1,Math.abs(svs)/900)+.12*Math.sin(t*1.7);
  [[-1,16],[1,17]].forEach(([d,vi])=>{const ex=P[vi][0],ey=P[vi][1];
    cx.beginPath();cx.moveTo(ex-d*h*.02,ey-h*.1);cx.quadraticCurveTo(ex+d*h*.1,ey-h*.32,ex+d*h*.05,ey-h*.5);cx.strokeStyle='rgba(225,30,40,.7)';cx.lineWidth=Math.max(1.5,h*.022);cx.stroke();
    cx.beginPath();cx.moveTo(ex-d*h*.15,ey+h*.04);cx.quadraticCurveTo(ex,ey-h*.06,ex+d*h*.15,ey-h*.07);cx.quadraticCurveTo(ex,ey+h*.02,ex-d*h*.15,ey+h*.04);
    cx.fillStyle=`rgba(255,45,50,${.85*gl})`;cx.fill();cx.fillStyle=`rgba(255,240,235,${.75*gl})`;cx.beginPath();cx.arc(ex+d*h*.01,ey-h*.02,Math.max(1,h*.018),0,7);cx.fill()});
  cx.restore();
}
function draw(dt){
  cx.setTransform(1,0,0,1,0,0);cx.clearRect(0,0,cv.width,cv.height);
  fox();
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
  if(raf){cancelAnimationFrame(raf);raf=0}scene();Object.assign(cur,tgt);cur.sp=1;
  box.style.setProperty('--lx',(cur.lx*100)+'%');box.style.setProperty('--ly',(cur.ly*100)+'%');box.style.setProperty('--li',cur.li);box.style.setProperty('--fog',cur.fog);
  cx.setTransform(1,0,0,1,0,0);cx.clearRect(0,0,cv.width,cv.height);fox();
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
