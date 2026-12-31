/* KYUBI ART: cherry petals that fall past the logo of the home page.
   Three depths: far ones behind the logo (small, faint), middle ones in front of it (sharp), and now and then one close to
   the viewer (large, soft, like something out of focus). Two canvases: one behind the logo, one between the logo and the
   texts, so a petal can pass over the logo but never over a line of text or a button (order: css/hero.css).
   Every petal has its own weight, swing, spin and pause, and all of them feel the same light breeze.
   Runs only while the hero is on screen and the tab is open; nothing with reduced motion. Decoration only: reads no site data. */
(()=>{'use strict';
const D=document,R=D.documentElement,hero=D.getElementById('top'),host=D.getElementById('petals'),logo=D.getElementById('herologo');
if(!hero||!host||!logo||window.__kyubiPetals)return;window.__kyubiPetals=1;
const TAU=Math.PI*2,rnd=(a,b)=>a+Math.random()*(b-a),clamp=(v,a,b)=>v<a?a:v>b?b:v,sm=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
const bell=()=>(Math.random()+Math.random()+Math.random())/1.5-1; // -1 … 1, more often near 0
const MQ=matchMedia('(prefers-reduced-motion: reduce)'),COARSE=matchMedia('(pointer: coarse)');
const still=()=>MQ.matches||R.classList.contains('rm');

const back=D.createElement('canvas'),front=D.createElement('canvas');front.id='petalsf';
[back,front].forEach(c=>c.setAttribute('aria-hidden','true'));host.append(back);logo.after(front);
const bx=back.getContext('2d'),fx=front.getContext('2d');

/* ---------- the petals: drawn once, then only turned and tilted ---------- */
const U=128; // size of one drawing; a petal is about 100 long in it
const SHAPES=[[34,.0,9],[29,.1,7],[38,-.08,11]]; // half width, lean, depth of the notch at the tip
function petal([w,lean,n],under,soft){
  const one=D.createElement('canvas');one.width=one.height=U;const g=one.getContext('2d');
  g.translate(U/2,U/2);g.transform(1,0,lean,1,0,0);
  g.beginPath();g.moveTo(0,48);g.bezierCurveTo(-w*.55,34,-w*1.12,4,-w*.86,-24);g.bezierCurveTo(-w*.7,-41,-w*.34,-49,-n*.55,-46);g.quadraticCurveTo(-n*.2,-44,0,-46+n);
  g.quadraticCurveTo(n*.25,-45,n*.7,-47);g.bezierCurveTo(w*.4,-49,w*.76,-39,w*.9,-21);g.bezierCurveTo(w*1.08,6,w*.5,35,0,48);g.closePath();
  let c=g.createLinearGradient(0,-48,0,50);(under?[[0,'#f3b9c8'],[.55,'#dd8ba2'],[1,'#a94763']]:[[0,'#ffe3ea'],[.5,'#f8b6c7'],[.85,'#e27c98'],[1,'#b9486a']]).forEach(s=>c.addColorStop(s[0],s[1]));
  g.fillStyle=c;g.fill();g.save();g.clip();
  c=g.createLinearGradient(-w,0,w,0);c.addColorStop(0,'rgba(120,20,48,.30)');c.addColorStop(.32,'rgba(255,255,255,.16)');c.addColorStop(.55,'rgba(255,255,255,0)');c.addColorStop(1,'rgba(120,20,48,.22)');g.fillStyle=c;g.fillRect(-U/2,-U/2,U,U); // it is a little hollow
  g.strokeStyle='rgba(176,62,96,.20)';g.lineWidth=1.1;for(let i=-3;i<4;i++){g.beginPath();g.moveTo(i*1.2,46);g.quadraticCurveTo(i*w*.2,4,i*w*.25,-34+Math.abs(i)*4);g.stroke()}
  g.restore();if(!soft)return one;
  // out of focus: many faint copies around the place (the blur filter of canvas is missing in Safari)
  const o=D.createElement('canvas');o.width=o.height=U;const x=o.getContext('2d'),N=44;x.globalCompositeOperation='lighter';x.globalAlpha=1/N;
  for(let i=0;i<N;i++){const r=soft*Math.sqrt((i+.5)/N),a=i*2.39996;x.drawImage(one,U*.06+Math.cos(a)*r,U*.06+Math.sin(a)*r,U*.88,U*.88)}
  return o;
}
let SP=null;const make=()=>{SP=[1.6,0,7].map(s=>SHAPES.map(k=>[petal(k,false,s),petal(k,true,s)]))};

/* ---------- depths: size in px, speed in px/s, opacity, how far the breeze carries it, spread around the logo, count [computer, phone] ---------- */
const Z=[
  {s:[10,16],v:[24,38],  a:[.34,.52],w:.55,x:1.05,n:[9,5]},
  {s:[20,34],v:[42,66],  a:[.86,.98],w:1,  x:.62, n:[9,5]},
  {s:[62,88],v:[84,116], a:[.56,.7], w:1.7,x:.7,  n:[2,1]}
];
let W=0,H=0,X=0,CW=0,dpr=1,phone=false,lg={x:0,w:0,b:0},P=[],t=0,last=0,raf=0,seen=true;
function drop(z,first){const k=Z[z],u=phone?.8:1;
  return{z,k:Math.random()*3|0,s:rnd(...k.s)*u,v:rnd(...k.v)*clamp(H/800,.8,1.25)*u,a:rnd(...k.a),
    x:lg.x+bell()*lg.w*k.x*(phone?.85:1)+(z===2?(Math.random()<.5?-1:1)*lg.w*.16:0),y:first?rnd(-.05,.8)*H:z===2?-90:-60,
    wait:first?0:rnd(0,z===2?9:3.2),ph:rnd(0,TAU),sw:rnd(.55,1.05),am:rnd(14,34)*(z===0?.6:1),r:rnd(0,TAU),vr:rnd(.12,.42)*(Math.random()<.5?-1:1),f:rnd(0,TAU),vf:rnd(.7,1.6)}}
function fill(){P=[];Z.forEach((k,z)=>{for(let i=0;i<k.n[phone?1:0];i++)P.push(drop(z,true))});P.forEach(p=>{if(p.z===2){p.y=-90;p.wait=rnd(.6,7)}})}
// a light breeze: never the same twice, now and then a little stronger
const wind=()=>-7+9*Math.sin(t*.23)+6*Math.sin(t*.61+1.3)-20*Math.pow(Math.max(0,Math.sin(t*.137+.6)),6);

function step(dt){const w=wind();
  for(let i=0;i<P.length;i++){const p=P[i];if(p.wait>0){p.wait-=dt;continue}
    p.ph+=p.sw*dt;const c=Math.cos(p.ph),k=Z[p.z].w;
    p.x+=(w*k+c*p.am)*dt;p.y+=p.v*(.72+.5*c*c)*dt;            // it glides sideways, then sinks
    p.r+=(p.vr+c*.35)*dt;p.f+=p.vf*(.65+.5*Math.abs(c))*dt;
    if(p.y>H*.97||p.x<-80||p.x>W+80)P[i]=drop(p.z,false)}
}
function draw(){
  for(const [g,c] of [[bx,back],[fx,front]]){g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,c.width,c.height)}
  for(const p of P){if(p.wait>0)continue;const g=p.z?fx:bx,m=p.z?dpr:1,x=p.x-X;
    const a=p.a*sm((p.y+50)/70)*(1-.72*sm((p.y-lg.b)/70))*(1-sm((p.y/H-.74)/.22))*(CW<W?sm(x/90)*sm((CW-x)/90):1);if(a<.01)continue; // faint below the logo, where the texts are, and gone before the next section
    let f=Math.cos(p.f);const side=f<0?1:0;f=Math.max(.16,Math.abs(f)); // the tilt: seen from above, from the edge, from below
    const q=p.s/100*m,co=Math.cos(p.r),si=Math.sin(p.r);
    g.setTransform(co*q*f,si*q*f,-si*q,co*q,x*m,p.y*m);g.globalAlpha=a*(.8+.2*f);g.drawImage(SP[p.z][p.k][side],-U/2,-U/2)}
}
function size(){const h=hero.getBoundingClientRect(),l=logo.getBoundingClientRect(),i=logo.querySelector('.logoimg'),w=front.parentNode.getBoundingClientRect();if(!h.width||!h.height)return;
  const nw=Math.round(h.width),nh=Math.round(h.height);lg={x:l.left-h.left+l.width/2,b:l.bottom-h.top-20,w:i&&i.offsetWidth||Math.min(560,nw*.92)};
  // the canvases cover only the part around the logo where petals fall, not the whole width of a large screen
  const cw=Math.round(Math.min(nw,lg.w*2.2)),x0=Math.round(lg.x-cw/2);X=x0;
  front.style.left=h.left-w.left+x0+'px';front.style.top=h.top-w.top+'px';back.style.left=x0+'px';
  const ph=nw<761||COARSE.matches,d=Math.min(devicePixelRatio||1,1.5);
  if(nw!==W||nh!==H||cw!==CW||d!==dpr||ph!==phone){const again=!P.length||ph!==phone||Math.abs(nw-W)>80;W=nw;H=nh;CW=cw;dpr=d;phone=ph;
    [back,front].forEach(c=>{const k=c===back?1:dpr;c.width=CW*k;c.height=H*k;c.style.width=CW+'px';c.style.height=H+'px'});if(again)fill();if(raf)draw()}}

/* ---------- loop ---------- */
function loop(now){raf=requestAnimationFrame(loop);const dt=Math.min(.05,(now-last)/1000);last=now;t+=dt;step(dt);draw()}
function run(){const on=seen&&!D.hidden&&!still()&&!R.classList.contains('ld');host.classList.toggle('off',!seen);
  if(on&&!raf){if(!SP)make();size();if(!W)return;[back,front].forEach(c=>c.classList.add('on'));last=performance.now();raf=requestAnimationFrame(loop)}
  else if(!on&&raf){cancelAnimationFrame(raf);raf=0}}
if('IntersectionObserver'in window)new IntersectionObserver(e=>{seen=e[e.length-1].isIntersecting;run()}).observe(hero);
if('ResizeObserver'in window){const o=new ResizeObserver(()=>{if(raf)size()});[hero,logo,front.parentNode].forEach(e=>o.observe(e))}else addEventListener('resize',()=>{if(raf)size()});
D.addEventListener('visibilitychange',run);MQ.addEventListener&&MQ.addEventListener('change',run);
new MutationObserver(run).observe(R,{attributes:true,attributeFilter:['class']}); // the end of the loading screen, the motion setting
run();
})();
