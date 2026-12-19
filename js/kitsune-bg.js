/* KYUBI ART — interactive Kitsune background.
   One Canvas 2D layer behind the page: a procedurally drawn nine-tailed fox whose head and eyes follow the
   visitor and whose tails move independently, plus embers, dust, smoke, a red sun and foxfire (kitsunebi).
   It changes place and mood per section, uses parallax for depth, lowers its cost on phones, pauses when the
   tab is hidden, and honours prefers-reduced-motion plus an on-page "reduce motion" toggle.
   Self-contained: it does not touch site data, products, the admin panel or sign-in. */
(()=>{'use strict';
if(window.__kbg)return;window.__kbg=1;
const D=document,R=D.documentElement,PI=Math.PI,TAU=PI*2;
const cv=D.createElement('canvas');cv.id='kbg';cv.setAttribute('aria-hidden','true');D.body.prepend(cv);
const ctx=cv.getContext('2d');if(!ctx)return;
const FL=D.createElement('canvas'),fc=FL.getContext('2d'); // offscreen fox layer, so the fox fades as one shape
const FB=D.createElement('canvas'),fb=FB.getContext('2d'),FF=D.createElement('canvas'),ff=FF.getContext('2d'); // low-res fog layers (back/front)
const MQ=matchMedia('(prefers-reduced-motion: reduce)'),COARSE=matchMedia('(pointer: coarse)');
const KEY='kyubi_motion',store={get(){try{return localStorage.getItem(KEY)}catch(e){return null}},set(v){try{localStorage.setItem(KEY,v)}catch(e){}}};
const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,k)=>a+(b-a)*k,rnd=(a,b)=>a+Math.random()*(b-a),ease=(dt,r)=>1-Math.exp(-dt*r);

let W=0,H=0,DPR=1,FDPR=1,FS=.5,mobile=false,q=1,base=1,LW=0,LH=0;
let reduced=false,running=false,raf=0,t=0,last=0,moodTick=0,moodDirty=true;
let RED=[193,18,31];

/* ---------- colours (follow the admin "accent" colour) ---------- */
const red=(a,m=0)=>`rgba(${RED[0]+(255-RED[0])*m|0},${RED[1]+(255-RED[1])*m|0},${RED[2]+(255-RED[2])*m|0},${a})`;
const dark=a=>`rgba(${RED[0]*.42|0},${RED[1]*.42|0},${RED[2]*.42|0},${a})`;
const IV=a=>`rgba(238,231,222,${a})`,LINE='rgba(70,12,18,.55)';
function readRed(){const c=fc;c.fillStyle='#c1121f';c.fillStyle=getComputedStyle(R).getPropertyValue('--red').trim()||'#c1121f';
  const m=/^#([0-9a-f]{6})$/i.exec(c.fillStyle);if(!m)return;const n=parseInt(m[1],16),nr=[n>>16,n>>8&255,n&255];
  if(nr.join()!==RED.join()){RED=nr;sprites();if(reduced)still()}}
new MutationObserver(readRed).observe(R,{attributes:true,attributeFilter:['style']});

/* ---------- pre-rendered sprites (cheap to draw every frame) ---------- */
const SP={};
function radial(size,stops){const c=D.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d'),r=size/2,gr=g.createRadialGradient(r,r,0,r,r,r);
  stops.forEach(s=>gr.addColorStop(s[0],s[1]));g.fillStyle=gr;g.fillRect(0,0,size,size);return c}
function sprites(){
  SP.ember=radial(64,[[0,'rgba(255,240,222,1)'],[.16,red(1,.5)],[.42,red(.32)],[1,red(0)]]);
  SP.dust=radial(32,[[0,'rgba(255,245,240,.9)'],[1,'rgba(255,245,240,0)']]);
  SP.glow=radial(256,[[0,red(.6)],[.45,red(.2)],[1,red(0)]]);
  SP.smoke=radial(256,[[0,'rgba(128,116,118,.42)'],[.55,'rgba(78,70,72,.16)'],[1,'rgba(40,38,38,0)']]);
  SP.fire=radial(128,[[0,'rgba(255,250,236,1)'],[.13,red(1,.6)],[.36,red(.5,.15)],[1,red(0)]]);
}
const spr=(img,x,y,r,g=ctx)=>g.drawImage(img,x-r,y-r,r*2,r*2);

/* ---------- particles and fog ---------- */
let P=[],FOG=[];
function mkP(fresh){const z=rnd(.25,1),e=Math.random()<.66;
  return{x:rnd(0,W),y:fresh?rnd(0,H):H+rnd(5,60),z,e,vx:rnd(-.12,.12),vy:-rnd(.12,.5)*(e?1:.45),r:e?rnd(.7,2.1):rnd(.5,1.3),ph:rnd(0,TAU),f:rnd(1.4,4)}}
function syncP(){const n=Math.round((mobile?26:92)*q);while(P.length<n)P.push(mkP(true));P.length=n}
function mkFog(){FOG=[];const n=mobile?5:8;for(let i=0;i<n;i++)FOG.push({fx:rnd(-.1,1.1),fy:i<n*.45?rnd(.35,.8):rnd(.86,1.08),r:rnd(.32,.62),ph:rnd(0,TAU),sp:rnd(.015,.05),red:i%3===0,d:rnd(.25,.7)})}

/* ---------- the fox ---------- */
const TL=[];for(let i=0;i<9;i++){const o=(i-4)/4;TL.push({o,L:430-Math.abs(o)*120+rnd(-14,14),ph:rnd(0,TAU),w:rnd(.75,1.08),W:36-Math.abs(o)*8,curl:rnd(.8,1.05)})}
const ORD=[0,8,1,7,2,6,3,5,4]; // outer tails first, centre tail last
const F={x:0,y:0,s:1,a:0,spread:1,yaw:0,pitch:0,roll:0,ex:0,ey:0,blink:0,nb:2.5,ear:0,earV:0,alert:0,vx:0,init:false};
const T={x:0,y:0,s:1,a:1,spread:1,id:'top'};
const ptr={x:-1e4,y:-1e4,sx:0,sy:0,on:false,at:-1e9,touch:false};
let sy=scrollY,sv=0,secP=.5;
const live=()=>ptr.on&&performance.now()-ptr.at<(ptr.touch?2500:4000);

/* Where the fox sits and how present it is, per section. [x (end side), scale, opacity, tail spread] */
const SECS=['top','new','cats','about','custom','contact'];
function baseScale(){return Math.min(H*(mobile?.6:.8)/560,W*(mobile?.95:.42)/700)}
function mood(){
  const rtl=(D.dir||R.dir||getComputedStyle(D.body).direction)==='rtl',endX=rtl?.17:.83,startX=1-endX;
  let id='top',p=.5;
  if(D.body.classList.contains('pp'))id='page';
  else{const mid=H*.5;for(const s of SECS){const e=D.getElementById(s);if(!e||!e.offsetParent)continue;const r=e.getBoundingClientRect();
    if(r.height&&r.top<=mid&&r.bottom>mid){id=s;p=clamp((mid-r.top)/r.height,0,1);break}}}
  secP=p;
  const M={top:[endX,.9,.92,1.05],new:[endX,.8,.32,.85],cats:[endX,.8,.32,.9],about:[endX,.88,.42,1],custom:[endX,.82,.32,1.12],contact:[endX,.86,.36,1],page:[endX,.8,.22,.85]}[id];
  if(mobile){T.x=W*(id==='top'?.5:(rtl?.24:.76));T.s=base*(id==='top'?1:.8);T.a=id==='top'?.2:.14;T.y=H*(id==='top'?1.12:1.04)}
  else{T.x=W*M[0];T.s=base*M[1];T.a=M[2];T.y=H*(id==='top'?.99:1.01)}
  T.spread=M[3];T.id=id;
}

function update(dt){
  if(!F.init){Object.assign(F,{x:T.x,y:T.y+H*.2,s:T.s,a:0,spread:T.spread});F.init=true}
  const k=ease(dt,2.2),px=F.x;
  F.x=lerp(F.x,T.x,k);F.y=lerp(F.y,T.y,k);F.s=lerp(F.s,T.s,k);F.a=lerp(F.a,T.a,ease(dt,1.5));F.spread=lerp(F.spread,T.spread,k);
  F.vx=lerp(F.vx,(F.x-px)/dt,.2);
  const y=scrollY,dy=y-sy;sv=lerp(sv,dy/dt,.15);sy=y;
  const L=live();
  ptr.sx=lerp(ptr.sx,L?ptr.x/W-.5:0,ease(dt,3));ptr.sy=lerp(ptr.sy,L?ptr.y/H-.5:0,ease(dt,3));
  // gaze: follow the visitor; when idle, look calmly over the page content
  const hx=F.x,hy=F.y-330*F.s;let gx,gy;
  if(L){gx=ptr.x;gy=ptr.y}else{gx=W*.5+Math.sin(t*.21)*W*.2+F.vx*.4;gy=H*.45+Math.sin(t*.16+1)*H*.12+clamp(sv,-600,600)*.15}
  const ty=clamp((gx-hx)/(W*.45),-1,1),tp=clamp((gy-hy)/(H*.55),-1,1),kh=ease(dt,L?3.2:1.3),ke=ease(dt,9);
  F.yaw=lerp(F.yaw,ty*.85,kh);F.pitch=lerp(F.pitch,tp*.6,kh);F.roll=lerp(F.roll,-ty*.07+Math.sin(t*.4)*.02,kh);
  F.ex=lerp(F.ex,clamp(ty*1.5,-1,1),ke);F.ey=lerp(F.ey,clamp(tp*1.5,-1,1),ke);
  F.alert=lerp(F.alert,L&&Math.hypot(ptr.x-hx,ptr.y-hy)<340*F.s?1:0,ease(dt,3));
  F.nb-=dt;if(F.nb<=0){F.blink=1;F.nb=rnd(2.8,6.5)}F.blink=Math.max(0,F.blink-dt*6.5);
  if(Math.random()<dt*.2)F.earV+=rnd(-5,5);F.earV+=(-F.ear*70-F.earV*9)*dt;F.ear+=F.earV*dt;
  // particles: drift up, get pushed by scrolling and by the pointer
  const R2=(mobile?90:140)**2;
  for(const p of P){p.y-=dy*p.z*.22;p.x+=(p.vx+Math.sin(t*.6+p.ph)*.18*p.z)*dt*60;p.y+=p.vy*p.z*dt*60;
    if(L){const ax=p.x-ptr.x,ay=p.y-ptr.y,d2=ax*ax+ay*ay;if(d2<R2&&d2>1){const d=Math.sqrt(d2),f=(1-d2/R2)*2.4*p.z*dt*60;p.x+=ax/d*f;p.y+=ay/d*f}}
    if(p.y<-20||p.x<-30||p.x>W+30)Object.assign(p,mkP(false));else if(p.y>H+80)p.y=-10}
}

/* -- fox drawing, in fox space: origin = ground under the fox, y up is negative.
      Style: slender Inari-shrine kitsune, sitting upright, red bib, nine flame-shaped tails. -- */
const yawX=(x,d)=>(x<0?x*(1+.2*F.yaw):x*(1-.2*F.yaw))+F.yaw*12*d;
const NECK=-266;
function tails(c){
  const N=mobile?10:18,A=1+clamp(Math.abs(sv)/900,0,1.4)+F.alert*.45,spread=1.32*F.spread;
  const lean=clamp((live()?(ptr.x-F.x)/W:0)*.5,-.3,.3)-clamp(F.vx*.0007,-.4,.4)+Math.sin(t*.35)*.05;
  const wf=u=>u<.62?.22+.78*Math.sin(u/.62*PI/2):Math.pow(Math.cos((u-.62)/.38*PI/2),.65);
  for(const i of ORD){const tl=TL[i],o=tl.o,seg=tl.L/N,Wd=tl.W*(1+F.alert*.06);
    let a=-PI/2+o*spread+lean*(1-Math.abs(o)*.3)+Math.sin(t*.5*tl.w+tl.ph)*.06,x=o*26,y=-40;
    const S=[[x,y,a]];
    for(let k=1;k<=N;k++){const u=k/N;
      a+=(-o*tl.curl*u*3.4+(o===0?Math.sin(t*.4+tl.ph)*.5*(1-2*u):0))/N   // C-curve: sweep outward, then curl back up like a flame
        +Math.sin(t*1.05*tl.w-k*.36+tl.ph)*.05*A*(.25+u);
      x+=Math.cos(a)*seg;y+=Math.sin(a)*seg;S.push([x,y,a])}
    const Lp=[],Rp=[];S.forEach((p,k)=>{const w=Wd*wf(k/N),nx=-Math.sin(p[2]),ny=Math.cos(p[2]);Lp.push([p[0]+nx*w,p[1]+ny*w]);Rp.push([p[0]-nx*w,p[1]-ny*w])});
    const pts=Lp.concat(Rp.reverse());
    c.beginPath();c.moveTo(pts[0][0],pts[0][1]);
    for(let j=1;j<pts.length-1;j++)c.quadraticCurveTo(pts[j][0],pts[j][1],(pts[j][0]+pts[j+1][0])/2,(pts[j][1]+pts[j+1][1])/2);
    c.closePath();
    if(!mobile){c.lineWidth=6;c.strokeStyle=red(.22);c.stroke()} // soft red aura
    const tip=S[N],g=c.createLinearGradient(S[0][0],S[0][1],tip[0],tip[1]);
    g.addColorStop(0,dark(1));g.addColorStop(.2,'rgba(226,218,210,1)');g.addColorStop(.62,IV(1));g.addColorStop(.84,red(1,.2));g.addColorStop(1,red(1,.02));
    c.fillStyle=g;c.fill();c.lineWidth=1.4;c.strokeStyle=LINE;c.stroke();
    c.lineWidth=1;c.strokeStyle='rgba(255,255,255,.4)';c.beginPath(); // fur strands
    for(const sd of[-.42,0,.42]){S.forEach((p,k)=>{if(k<3||k>N-3)return;const w=Wd*wf(k/N)*sd,X=p[0]-Math.sin(p[2])*w,Y=p[1]+Math.cos(p[2])*w;k===3?c.moveTo(X,Y):c.lineTo(X,Y)})}
    c.stroke();
    c.lineCap='round';c.strokeStyle=red(.7); // two thin brush-stroke stripes
    for(const[sd,k0,k1,lw]of[[.3,N*.34|0,N*.8|0,Wd*.16],[-.25,N*.5|0,N*.86|0,Wd*.1]]){c.lineWidth=lw;c.beginPath();
      for(let k=k0;k<=k1;k++){const p=S[k],off=Wd*wf(k/N)*sd*Math.sign(o||1);k===k0?c.moveTo(p[0]-Math.sin(p[2])*off,p[1]+Math.cos(p[2])*off):c.lineTo(p[0]-Math.sin(p[2])*off,p[1]+Math.cos(p[2])*off)}
      c.stroke()}
  }
}
function body(c){
  const b=Math.sin(t*1.6)*.01;c.save();c.scale(1+b*.5,1+b);
  c.beginPath();c.moveTo(-24,NECK);c.bezierCurveTo(-46,-236,-58,-196,-58,-150);c.bezierCurveTo(-58,-112,-80,-84,-78,-42);c.bezierCurveTo(-77,-12,-62,0,-42,0);
  c.lineTo(42,0);c.bezierCurveTo(62,0,77,-12,78,-42);c.bezierCurveTo(80,-84,58,-112,58,-150);c.bezierCurveTo(58,-196,46,-236,24,NECK);c.closePath();
  let g=c.createLinearGradient(0,NECK,0,0);g.addColorStop(0,IV(1));g.addColorStop(1,'rgba(206,196,188,1)');c.fillStyle=g;c.fill();
  g=c.createLinearGradient(-80,0,80,0);g.addColorStop(0,'rgba(40,6,10,.5)');g.addColorStop(.32,'rgba(40,6,10,0)');g.addColorStop(.68,'rgba(40,6,10,0)');g.addColorStop(1,'rgba(40,6,10,.5)');
  c.fillStyle=g;c.fill();c.lineWidth=1.5;c.strokeStyle=LINE;c.stroke();
  c.lineCap='round';c.strokeStyle=red(.9); // flame markings on the haunches
  for(const s of[-1,1]){c.lineWidth=4;c.beginPath();c.moveTo(s*70,-34);c.quadraticCurveTo(s*68,-88,s*46,-104);c.stroke();
    c.lineWidth=2.6;c.beginPath();c.moveTo(s*76,-16);c.quadraticCurveTo(s*72,-50,s*58,-60);c.stroke()}
  // white chest with fur tufts
  c.beginPath();c.moveTo(-24,NECK+4);c.bezierCurveTo(-34,-214,-28,-170,-18,-142);
  c.quadraticCurveTo(-14,-124,-9,-114);c.quadraticCurveTo(-6,-128,-2,-132);c.quadraticCurveTo(1,-116,3,-104);c.quadraticCurveTo(6,-126,10,-130);c.quadraticCurveTo(14,-118,17,-114);c.quadraticCurveTo(18,-130,18,-142);
  c.bezierCurveTo(28,-170,34,-214,24,NECK+4);c.closePath();c.fillStyle='rgba(255,255,255,.96)';c.fill();
  // slender forelegs, dark paws
  for(const s of[-1,1]){c.beginPath();c.moveTo(s*36,-150);c.quadraticCurveTo(s*38,-70,s*34,-8);c.lineTo(s*20,-8);c.quadraticCurveTo(s*22,-70,s*22,-150);c.closePath();
    g=c.createLinearGradient(0,-150,0,-8);g.addColorStop(0,IV(1));g.addColorStop(.72,'rgba(204,194,186,1)');g.addColorStop(1,dark(1));c.fillStyle=g;c.fill();c.lineWidth=1.3;c.strokeStyle=LINE;c.stroke();
    c.beginPath();c.ellipse(s*27,-6,11,5.5,0,0,TAU);c.fillStyle='#1a0a0c';c.fill()}
  c.restore();
  // red shrine bib (yodarekake), swaying gently
  const sw=Math.sin(t*1.2)*3+clamp(F.vx*.01,-6,6);
  c.beginPath();c.moveTo(-36,NECK+6);c.quadraticCurveTo(0,NECK+16,36,NECK+6);c.quadraticCurveTo(26,NECK+44,2+sw,NECK+70);c.quadraticCurveTo(-24,NECK+44,-36,NECK+6);c.closePath();
  g=c.createLinearGradient(0,NECK,0,NECK+70);g.addColorStop(0,red(1,.08));g.addColorStop(1,dark(1));c.fillStyle=g;c.fill();
  c.lineWidth=1.2;c.strokeStyle='rgba(40,4,8,.8)';c.stroke();
  c.beginPath();c.moveTo(-30,NECK+14);c.quadraticCurveTo(0,NECK+24,30,NECK+14);c.lineWidth=1;c.strokeStyle='rgba(255,215,150,.55)';c.stroke(); // thin gold trim
}
function ear(c,s){
  c.save();c.translate(s*30-F.yaw*5,-100);c.rotate(s*(.14+F.ear*.12)-s*F.alert*.1);c.scale(s,1);
  c.beginPath();c.moveTo(-14,6);c.quadraticCurveTo(-8,-46,12,-92);c.quadraticCurveTo(24,-40,19,8);c.closePath();c.fillStyle=IV(1);c.fill();c.lineWidth=1.3;c.strokeStyle=LINE;c.stroke();
  c.beginPath();c.moveTo(-6,0);c.quadraticCurveTo(-2,-36,10,-70);c.quadraticCurveTo(15,-34,11,2);c.closePath();
  const g=c.createLinearGradient(0,0,0,-70);g.addColorStop(0,dark(1));g.addColorStop(1,red(1));c.fillStyle=g;c.fill();
  c.beginPath();c.moveTo(5,-64);c.quadraticCurveTo(9,-78,12,-92);c.quadraticCurveTo(19,-74,20,-56);c.closePath();c.fillStyle='#160709';c.fill();
  c.restore();
}
function eye(c,s){
  const cx=yawX(s*21,.8),cy=-64,far=s*F.yaw<0?1-.28*Math.abs(F.yaw):1,open=1-Math.sin(F.blink*PI)*.95;
  c.save();c.translate(cx,cy);c.scale(far,open);
  c.beginPath();c.moveTo(-s*11,2);c.quadraticCurveTo(0,-7,s*14,-7);c.quadraticCurveTo(s*3,5,-s*11,2);c.closePath();
  c.save();c.clip();
  const g=c.createRadialGradient(F.ex*3,F.ey*1.4,0,F.ex*3,F.ey*1.4,12);g.addColorStop(0,'rgba(255,228,140,1)');g.addColorStop(.45,red(1,.35));g.addColorStop(1,dark(1));
  c.fillStyle=g;c.fillRect(-16,-12,32,20);
  c.beginPath();c.ellipse(F.ex*3.4,F.ey*1.6,1.6-F.alert*.4,5,0,0,TAU);c.fillStyle='#090203';c.fill();
  c.beginPath();c.arc(-s*2.5+F.ex*2,-3,1.2,0,TAU);c.fillStyle='rgba(255,255,255,.95)';c.fill();
  c.restore();
  c.lineWidth=1.8;c.strokeStyle='rgba(16,2,4,.95)';c.stroke();
  c.beginPath();c.moveTo(s*14,-7);c.quadraticCurveTo(s*20,-10,s*25,-17);c.lineWidth=2;c.strokeStyle=red(1);c.stroke();
  c.restore();
}
function head(c){
  c.save();c.translate(F.yaw*5,NECK-2+F.pitch*7);c.rotate(F.roll);c.scale(.94,.94);
  ear(c,-1);ear(c,1);
  const Rh=[[0,-120],[20,-122],[36,-114],[42,-100],[48,-86],[54,-68],[66,-54],[56,-50],[50,-46],[46,-40],[34,-22],[16,-2],[6,6]];
  c.beginPath();c.moveTo(yawX(Rh[0][0],.2),Rh[0][1]);
  for(let i=1;i<Rh.length;i+=3)c.bezierCurveTo(yawX(Rh[i][0],.2),Rh[i][1],yawX(Rh[i+1][0],.2),Rh[i+1][1],yawX(Rh[i+2][0],.2),Rh[i+2][1]);
  c.quadraticCurveTo(yawX(0,1),10,yawX(-6,1),6);
  const Lh=Rh.map(p=>[-p[0],p[1]]).reverse();
  for(let i=1;i<Lh.length;i+=3)c.bezierCurveTo(yawX(Lh[i][0],.2),Lh[i][1],yawX(Lh[i+1][0],.2),Lh[i+1][1],yawX(Lh[i+2][0],.2),Lh[i+2][1]);
  c.closePath();
  let g=c.createLinearGradient(0,-120,0,8);g.addColorStop(0,IV(1));g.addColorStop(1,'rgba(220,210,200,1)');c.fillStyle=g;c.fill();c.lineWidth=1.5;c.strokeStyle=LINE;c.stroke();
  // white cheeks and long muzzle
  c.beginPath();c.moveTo(yawX(-46,.3),-40);c.quadraticCurveTo(yawX(-24,.6),-12,yawX(0,1),6);c.quadraticCurveTo(yawX(24,.6),-12,yawX(46,.3),-40);
  c.quadraticCurveTo(yawX(20,.7),-40,yawX(0,1),-56);c.quadraticCurveTo(yawX(-20,.7),-40,yawX(-46,.3),-40);c.closePath();c.fillStyle='rgba(255,255,255,.97)';c.fill();
  // forehead flame and kumadori-style markings
  const fx=yawX(0,.8);c.beginPath();c.moveTo(fx,-114);c.quadraticCurveTo(fx+10,-98,fx,-80);c.quadraticCurveTo(fx-10,-98,fx,-114);c.fillStyle=red(1);c.fill();
  c.lineCap='round';c.lineWidth=3;c.strokeStyle=red(.95);
  for(const s of[-1,1]){c.beginPath();c.moveTo(yawX(s*32,.7),-71);c.quadraticCurveTo(yawX(s*42,.6),-84,yawX(s*44,.5),-102);c.stroke()}
  eye(c,-1);eye(c,1);
  const nx=yawX(0,1);c.beginPath();c.moveTo(nx-5,-4);c.quadraticCurveTo(nx,-8,nx+5,-4);c.quadraticCurveTo(nx+3,2,nx,3);c.quadraticCurveTo(nx-3,2,nx-5,-4);c.fillStyle='#120608';c.fill();
  c.restore();
}
function fox(){
  if(F.a<.01)return;
  if(!mobile||reduced||frames%2===0){ // phones: reshape the (faint) fox every other frame, still move it every frame
    fc.setTransform(FDPR,0,0,FDPR,0,0);fc.clearRect(0,0,LW,LH);
    fc.translate(LW/2,LH-20*base);fc.scale(F.s,F.s);fc.rotate(clamp(F.vx*.00025,-.06,.06));
    tails(fc);body(fc);head(fc)}
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=F.a;
  ctx.drawImage(FL,F.x-ptr.sx*10-LW/2,F.y-(secP-.5)*30-(LH-20*base),LW,LH);
}
function orbs(front){
  const n=mobile?2:3;ctx.globalCompositeOperation='lighter';
  for(let i=0;i<n;i++){const a=t*.35+i*TAU/n,z=Math.sin(a);if(front!==(z>0))continue;
    const x=F.x+Math.cos(a)*235*F.s-ptr.sx*18,y=F.y-250*F.s+z*30*F.s+Math.sin(t*1.3+i)*14*F.s-(secP-.5)*30;
    const fl=.8+.2*Math.sin(t*9+i*3)*Math.sin(t*5.3+i);
    ctx.globalAlpha=clamp(F.a*1.15,.18,.9)*(.65+.35*z);spr(SP.fire,x,y,(16+z*5)*F.s*fl*2.4)}
}

function draw(){
  ctx.setTransform(DPR,0,0,DPR,0,0);ctx.clearRect(0,0,W,H);
  const s=F.s,mx=ptr.sx,my=ptr.sy,sp=secP-.5,A=F.a;
  const sx=F.x-mx*14,syy=F.y-320*s-my*10-sp*55;
  // soft, blurry things (sun glow, fog, smoke) are painted at low resolution and scaled up: same look, far less work
  const fogPass=(g,front)=>{for(const f of FOG){if((f.fy>.84)!==front)continue;
    const x=f.fx*W+Math.sin(t*f.sp*TAU+f.ph)*W*.06-mx*40*f.d,y=f.fy*H+Math.cos(t*f.sp*4+f.ph)*H*.02-sp*90*f.d-my*20*f.d,r=f.r*Math.max(W,H)*.6;
    g.globalCompositeOperation=f.red?'lighter':'source-over';g.globalAlpha=f.red?.16:(front?.55:.4);spr(f.red?SP.glow:SP.smoke,x,y,r,g)}};
  fb.setTransform(FS,0,0,FS,0,0);fb.clearRect(0,0,W,H);
  fb.globalCompositeOperation='lighter';fb.globalAlpha=.5*A+.06;spr(SP.glow,sx,syy,260*s,fb);
  fogPass(fb,false);
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;ctx.drawImage(FB,0,0,W,H);
  ctx.lineWidth=1;ctx.strokeStyle=red(.18*A+.04);ctx.beginPath();ctx.arc(sx,syy,200*s,0,TAU);ctx.stroke(); // thin sun ring, kept sharp
  // dust (far)
  ctx.globalCompositeOperation='lighter';
  for(const p of P){if(p.e)continue;ctx.globalAlpha=.22*p.z+.05;spr(SP.dust,p.x-mx*30*p.z,p.y-my*20*p.z,p.r*3)}
  orbs(false);fox();orbs(true);
  // embers (near)
  ctx.globalCompositeOperation='lighter';
  for(const p of P){if(!p.e)continue;ctx.globalAlpha=(.35+.65*(.5+.5*Math.sin(t*p.f+p.ph)))*(.35+.65*p.z);spr(SP.ember,p.x-mx*36*p.z,p.y-my*24*p.z,p.r*4.2*(.6+p.z*.6))}
  // smoke in front of the fox's feet and along the bottom of the screen
  ff.setTransform(FS,0,0,FS,0,0);ff.clearRect(0,0,W,H);ff.globalCompositeOperation='source-over';
  for(let i=-1;i<=1;i++){ff.globalAlpha=.6;spr(SP.smoke,F.x+i*130*s+Math.sin(t*.3+i)*20*s,F.y-8*s,(190-Math.abs(i)*30)*s,ff)}
  fogPass(ff,true);
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;ctx.drawImage(FF,0,0,W,H);
  // soft red light under the pointer
  if(live()&&!ptr.touch){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=.11;spr(SP.glow,ptr.x,ptr.y,170)}
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
}

/* ---------- loop, quality, reduced motion ---------- */
let cost=0,frames=0;
function loop(now){
  raf=requestAnimationFrame(loop);const el=now-last;if(el<(mobile?31:15))return; // ~60fps desktop, ~30fps phones
  last=now;const dt=Math.min(el/1000,.06);t+=dt;
  if(moodDirty||--moodTick<=0){mood();moodTick=12;moodDirty=false}
  update(dt);const t0=performance.now();draw();cost=cost*.95+(performance.now()-t0)*.05;
  if(++frames%120===0&&cost>(mobile?12:9)&&q>.5){q=Math.max(.5,q-.25);resize()} // slow device: lighter quality
}
function start(){if(running||reduced||D.hidden)return;running=true;last=performance.now();raf=requestAnimationFrame(loop)}
function stop(){running=false;cancelAnimationFrame(raf)}
function still(){ // reduced motion: one calm, composed frame, redrawn only when the page changes
  mood();Object.assign(F,{x:T.x,y:T.y,s:T.s,a:T.a*.85,spread:T.spread,yaw:T.x<W/2?.3:-.3,pitch:.1,roll:0,ex:T.x<W/2?.4:-.4,ey:.1,blink:0,alert:0,vx:0,ear:0,init:true});
  sv=0;t=1.3;ptr.sx=ptr.sy=0;draw()}
let stillQ=false;const stillSoon=()=>{if(stillQ)return;stillQ=true;requestAnimationFrame(()=>{stillQ=false;if(reduced)still()})};

function resize(){
  const w=innerWidth,h=innerHeight,wc=w!==W;W=w;H=h;mobile=w<760||COARSE.matches;
  DPR=Math.min(devicePixelRatio||1,mobile?1:1.75)*(q<.8?.75:1);FDPR=mobile?1:DPR;FS=(mobile?.2:.35)*(q<.8?.7:1);
  cv.width=Math.round(W*DPR);cv.height=Math.round(H*DPR);
  FB.width=FF.width=Math.ceil(W*FS);FB.height=FF.height=Math.ceil(H*FS);
  base=baseScale();LW=760*base;LH=600*base;FL.width=Math.ceil(LW*FDPR);FL.height=Math.ceil(LH*FDPR);
  if(wc||!FOG.length)mkFog();syncP();moodDirty=true;if(reduced)still();
}

/* ---------- reduce-motion toggle ---------- */
const btn=D.createElement('button');btn.id='mot';btn.type='button';D.body.append(btn);
function apply(){
  R.classList.toggle('rm',reduced);btn.setAttribute('aria-pressed',String(reduced));
  const lb=reduced?'تشغيل الحركة · Enable motion':'تقليل الحركة · Reduce motion';btn.title=lb;btn.setAttribute('aria-label',lb);btn.textContent=reduced?'▶':'❚❚';
  if(reduced){stop();still()}else{F.init=false;start()}
}
btn.onclick=()=>{reduced=!reduced;store.set(reduced?'reduce':'full');apply()};
MQ.addEventListener&&MQ.addEventListener('change',()=>{if(!store.get()){reduced=MQ.matches;apply()}});

/* ---------- input ---------- */
const pt=e=>{ptr.x=e.clientX;ptr.y=e.clientY;ptr.at=performance.now();ptr.on=true;ptr.touch=e.pointerType!=='mouse'};
addEventListener('pointermove',e=>{if(e.pointerType==='mouse'||e.pressure>0)pt(e)},{passive:true});
addEventListener('pointerdown',pt,{passive:true});
D.addEventListener('mouseleave',()=>{ptr.on=false});
const showBtn=()=>btn.classList.toggle('on',!mobile||scrollY>H*.7); // phones: keep the hero clear, show after scrolling
addEventListener('scroll',()=>{moodDirty=true;showBtn();if(reduced)stillSoon()},{passive:true});
addEventListener('hashchange',()=>{moodDirty=true;if(reduced)setTimeout(still,60)});
addEventListener('resize',()=>{resize();showBtn()});
D.addEventListener('visibilitychange',()=>D.hidden?stop():start());

/* ---------- boot ---------- */
sprites();readRed();resize();syncP();
const saved=store.get();reduced=saved?saved==='reduce':MQ.matches;
apply();showBtn();
})();
