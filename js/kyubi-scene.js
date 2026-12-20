/* KYUBI ART — living Kyubi scene.
   The brand artwork (img/kyubi-fox*.webp) is brought to life by one WebGL shader pass:
   breathing, a head that turns toward the visitor, twitching ears, nine tails swaying on their own rhythms,
   a scarf moving in the wind, eyes that glow open when the visitor comes close (and blink), red glow in the tails,
   moon halo, drifting fog, parallax depth and a red light under the cursor. A light 2D canvas on top adds embers.
   The image loads after the page, motion is lighter on phones, it pauses in background tabs, and it honours
   prefers-reduced-motion plus an on-page toggle. It does not touch site data, products, the admin panel or sign-in. */
(()=>{'use strict';
if(window.__kyubi)return;window.__kyubi=1;
const D=document,R=D.documentElement,PI=Math.PI,TAU=PI*2;
const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,k)=>a+(b-a)*k,rnd=(a,b)=>a+Math.random()*(b-a),ease=(dt,r)=>1-Math.exp(-dt*r);
const IMG_W=1672,IMG_H=941,AR=IMG_W/IMG_H;
const HEADP=[.53,.17]; // fox head in image coordinates (0..1)
const MOON={x:947/IMG_W,y:-46/IMG_H,w:400/IMG_W,h:400/IMG_H}; // the moon layer (img/kyubi-moon.webp) in image coordinates
const MQ=matchMedia('(prefers-reduced-motion: reduce)'),COARSE=matchMedia('(pointer: coarse)');
const KEY='kyubi_motion',store={get(){try{return localStorage.getItem(KEY)}catch(e){return null}},set(v){try{localStorage.setItem(KEY,v)}catch(e){}}};

R.classList.add('ks'); // hero layout for the scene (CSS), applied before first paint to avoid a layout jump

/* ---------- canvases ---------- */
const sc=D.createElement('canvas');sc.id='kscene';sc.setAttribute('aria-hidden','true');
const pc=D.createElement('canvas');pc.id='kbg';pc.setAttribute('aria-hidden','true');
D.body.prepend(pc);D.body.prepend(sc);
const px=pc.getContext('2d');

let W=0,H=0,DPR=1,SDPR=1,SDPR0=1,sq=1,amb=false,mobile=false,portrait=false,q=1;
let reduced=false,running=false,raf=0,t=0,last=0,frames=0;
let img=null,ready=false,fade=0;
const rect={x:0,y:0,w:1,h:1},base0={x:0,y:0,w:1,h:1},mrect={x:0,y:0,w:1,h:1}; // where the artwork sits on screen (CSS px): base0 at rest, rect this frame
const st={ls:1,lsSet:1,mx:0,my:0,ml:0,aw:0,yaw:0,pitch:0,ts:0,dim:1,prog:0,blink:0,nb:3,wake:0,nw:9};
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
uniform sampler2D T;uniform sampler2D TM;uniform vec4 MR;uniform vec2 RS;uniform vec4 IR;uniform float t;uniform vec2 M;uniform vec2 MS;uniform float ML;uniform float AW;
uniform float DIM;uniform vec2 HD;uniform float TS;uniform float FADE;uniform float PORT;uniform float DPR;
const float A=${AR.toFixed(4)};
vec2 rot(vec2 u,vec2 c,float a){vec2 q=(u-c)*vec2(A,1.);float s=sin(a),k=cos(a);q=vec2(k*q.x-s*q.y,s*q.x+k*q.y);return c+q/vec2(A,1.);}
float ell(vec2 u,vec2 c,vec2 r,float f){return 1.-smoothstep(1.-f,1.,length((u-c)/r));}
float seg(vec2 u,vec2 a,vec2 b,out float h){vec2 pa=(u-a)*vec2(A,1.),ba=(b-a)*vec2(A,1.);h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h);}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<2;i++){v+=a*noise(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
float tw(float tt,float per,float off){float f=fract((tt+off)/per)*per;return exp(-f*3.2)*sin(f*38.);}
void main(){
  vec2 p=vec2(gl_FragCoord.x,RS.y-gl_FragCoord.y)/DPR,su=p/(RS/DPR);
  vec2 u0=(p-IR.xy)/IR.zw,u=u0;
  // regions (on the undistorted artwork)
  float head=ell(u0,vec2(.523,.165),vec2(.085,.135),.5);
  float body=max(ell(u0,vec2(.52,.57),vec2(.1,.32),.4),head);
  float earL=ell(u0,vec2(.478,.085),vec2(.024,.062),.55),earR=ell(u0,vec2(.552,.114),vec2(.015,.032),.55);
  float tailL=ell(u0,vec2(.26,.46),vec2(.27,.46),.4)*(1.-body),tailR=ell(u0,vec2(.67,.72),vec2(.13,.25),.45)*(1.-body);
  // parallax depth: sky far, fox middle, rocks and blossoms near
  float dep=.25+.45*smoothstep(.72,1.,u0.y)+.3*max(body,max(tailL,tailR));
  u+=M*(dep-.55)*vec2(.014,.009);
  // breathing (chest) and head
  float br=.5+.5*sin(t*1.25);
  u-=(u-vec2(.52,.64))*vec2(.004,.008)*br*body*(1.-head);
  u.y+=.0025*br*head;
  u=mix(u,rot(u,vec2(.515,.29),HD.x*.05+sin(t*.37)*.012),head);
  u.y+=HD.y*.006*head;
  // ears twitch
  u=mix(u,rot(u,vec2(.48,.135),tw(t,5.3,0.)*.12),earL);
  u=mix(u,rot(u,vec2(.55,.135),tw(t,7.1,2.4)*.16),earR);
  // nine tails: rotational sway around the hips, phase depends on angle so each tail moves on its own
  vec2 qL=(u0-vec2(.47,.7))*vec2(A,1.);float rL=length(qL),aL=atan(qL.y,qL.x);
  float angL=(sin(t*.9+aL*3.3+rL*5.)*.022+sin(t*.53+aL*1.7)*.014)*(.7+TS)+M.x*.012;
  u=mix(u,rot(u,vec2(.47,.7),angL*smoothstep(.05,.4,rL)),tailL);
  vec2 qR=(u0-vec2(.58,.74))*vec2(A,1.);float rR=length(qR),aR=atan(qR.y,qR.x);
  float angR=(sin(t*1.05+aR*2.6+rR*6.+1.3)*.026+sin(t*.61+aR*1.3)*.012)*(.7+TS)+M.x*.01;
  u=mix(u,rot(u,vec2(.58,.74),angR*smoothstep(.04,.3,rR)),tailR);
  // scarf ripples in the wind
  float hs;float ds=seg(u0,vec2(.43,.42),vec2(.12,.72),hs);float scarf=(1.-smoothstep(.05,.11,ds))*(1.-head);
  u+=normalize(vec2(.31,.30))*sin(t*2.1-hs*9.)*.006*hs*scarf;
  vec3 c=texture2D(T,clamp(u,.001,.999)).rgb;
  // red glow travelling through the tails
  float red=clamp(c.r-max(c.g,c.b)*1.05,0.,1.);
  c+=vec3(1.,.12,.15)*red*(tailL*(.5+.5*sin(t*1.6-rL*9.))+tailR*(.5+.5*sin(t*1.4-rR*9.+2.)))*.45;
  // eyes: a glowing slit that opens when the visitor comes close
  float he;float de=seg(u,vec2(.523,.159),vec2(.547,.168),he);
  c+=vec3(1.,.18,.08)*exp(-de*de/(.00002+.0001*AW))*(.18+.8*AW);
  c+=vec3(1.,.86,.55)*exp(-de*de/(.0000035*(.3+AW)))*AW*smoothstep(0.,.2,he)*smoothstep(1.,.8,he);
  // the moon: a separate layer fixed on screen (no parallax, no scroll, no push-in); the fox passes in front of it
  float fg=smoothstep(.36,.6,dot(c,vec3(.3,.59,.11)))*ell(u0,vec2(.53,.16),vec2(.13,.22),.4);
  vec2 mu=(p-MR.xy)/MR.zw;
  if(mu.x>0.&&mu.x<1.&&mu.y>0.&&mu.y<1.){vec4 mo=texture2D(TM,mu);c=mix(c,mo.rgb,mo.a*(1.-fg));}
  float md=length((p-MR.xy-MR.zw*.5)/MR.zw)/.375;
  c+=vec3(1.,.8,.84)*(.07+.035*sin(t*.7))*smoothstep(2.6,.95,md)*smoothstep(.78,1.06,md)*(1.-fg);
  // drifting fog: low mist + red haze around the tails
  float n1=fbm(vec2(su.x*2.6+t*.035,su.y*3.4-t*.01)),n2=fbm(vec2(su.x*4.-t*.05,su.y*2.5+t*.02)+5.);
  c=mix(c,vec3(.62,.5,.54),smoothstep(.58,1.,su.y)*n1*.42);
  c+=vec3(.5,.04,.07)*n2*max(tailL,tailR)*.22;
  // cursor light
  vec2 ld=(su-MS)*vec2(RS.x/RS.y,1.);float l2=dot(ld,ld);
  c+=vec3(.85,.12,.16)*ML*.2*exp(-l2*7.)+vec3(1.,.9,.9)*ML*.04*exp(-l2*40.);
  // grade: deep blacks, vignette
  c=pow(max(c,0.),vec3(1.06));
  c*=mix(.5,1.,smoothstep(1.15,.35,length((su-.5)*vec2(1.25,1.))));
  float edge=smoothstep(0.,.02,u0.x)*smoothstep(1.,.98,u0.x)*smoothstep(0.,.02,u0.y)*mix(smoothstep(1.,.97,u0.y),smoothstep(1.,.72,u0.y),PORT);
  float a=FADE*edge;
  gl_FragColor=vec4(c*DIM*a,a);
}`;
let gl=null,prog=null,U={},tex=null,mtex=null,moon=null;
function initGL(){
  try{gl=sc.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,powerPreference:'low-power'})}catch(e){gl=null}
  if(!gl)return false;
  const sh=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){console.warn('kyubi shader:',gl.getShaderInfoLog(s));return null}return s};
  const v=sh(gl.VERTEX_SHADER,VS),f=sh(gl.FRAGMENT_SHADER,FS);if(!v||!f){gl=null;return false}
  prog=gl.createProgram();gl.attachShader(prog,v);gl.attachShader(prog,f);gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS)){gl=null;return false}
  gl.useProgram(prog);
  const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const al=gl.getAttribLocation(prog,'a');gl.enableVertexAttribArray(al);gl.vertexAttribPointer(al,2,gl.FLOAT,false,0,0);
  ['T','TM','MR','RS','IR','t','M','MS','ML','AW','DIM','HD','TS','FADE','PORT','DPR'].forEach(n=>U[n]=gl.getUniformLocation(prog,n));
  sc.addEventListener('webglcontextlost',e=>{e.preventDefault();gl=null;ready=false;stop();sc.remove();R.classList.remove('ks-gl')},false);
  R.classList.add('ks-gl');return true;
}
function upload(){
  tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,img);
  mtex=gl.createTexture();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,mtex);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,moon);gl.activeTexture(gl.TEXTURE0);
}
function renderGL(){
  if(!gl||!ready)return;
  gl.viewport(0,0,sc.width,sc.height);
  gl.uniform1i(U.T,0);gl.uniform1i(U.TM,1);gl.uniform4f(U.MR,mrect.x,mrect.y,mrect.w,mrect.h);gl.uniform2f(U.RS,sc.width,sc.height);gl.uniform1f(U.DPR,SDPR);
  gl.uniform4f(U.IR,rect.x,rect.y,rect.w,rect.h);gl.uniform1f(U.t,t);
  gl.uniform2f(U.M,st.mx,st.my);gl.uniform2f(U.MS,ptr.x/W,ptr.y/H);gl.uniform1f(U.ML,st.ml);
  gl.uniform1f(U.AW,st.aw*(1-st.blink));gl.uniform1f(U.DIM,st.dim);gl.uniform2f(U.HD,st.yaw,st.pitch);
  gl.uniform1f(U.TS,st.ts);gl.uniform1f(U.FADE,fade);gl.uniform1f(U.PORT,portrait?1:0);
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
}
/* no WebGL: the same artwork with gentle breathing and parallax on a 2D canvas */
let sx2=null;
function render2D(){
  if(!ready)return;if(!sx2)sx2=sc.getContext('2d');if(!sx2)return;
  sx2.setTransform(SDPR,0,0,SDPR,0,0);sx2.clearRect(0,0,W,H);
  const b=1+.004*Math.sin(t*1.25);sx2.globalAlpha=fade*st.dim;
  sx2.drawImage(img,rect.x-st.mx*8,rect.y-st.my*5+(1-b)*rect.h,rect.w,rect.h*b);
  sx2.drawImage(moon,mrect.x,mrect.y,mrect.w,mrect.h);sx2.globalAlpha=1; // moon stays fixed
}
const renderScene=()=>gl?renderGL():render2D();

/* ---------- layout: where the fox sits ---------- */
function layout(){
  portrait=W/H<1.05||W<761;
  let s,x,y;
  if(portrait){ // fox in the upper part of the screen, hero text below it
    s=Math.max(H*.6/IMG_H,W*1.05/IMG_W);x=W*.5-.52*IMG_W*s;y=Math.min(64,H*.08);
  }else{ // fox on the left, hero text on the right
    s=Math.max(W/IMG_W,H/IMG_H)*1.12;x=W*.34-.52*IMG_W*s;y=(H-IMG_H*s)*.35;
    x=clamp(x,W-IMG_W*s,0);
  }
  Object.assign(base0,{x,y,w:IMG_W*s,h:IMG_H*s});place(0);
  // the moon is pinned to where it sits at rest: it does not follow the fox, the cursor or the scroll
  Object.assign(mrect,{x:x+MOON.x*base0.w,y:y+MOON.y*base0.h,w:MOON.w*base0.w,h:MOON.h*base0.h});
}
function place(pr){ // scroll: slow cinematic push-in toward the fox, image drifts up slower than the page
  const k=1+.14*pr,ax=base0.x+.52*base0.w,ay=base0.y+.5*base0.h;
  rect.w=base0.w*k;rect.h=base0.h*k;rect.x=ax-(ax-base0.x)*k;rect.y=ay-(ay-base0.y)*k-pr*H*(portrait?.08:.16);
  if(!portrait){rect.x=clamp(rect.x,W-rect.w,0);rect.y=clamp(rect.y,H-rect.h,0)}
}

/* ---------- embers and dust (2D) ---------- */
let RED=[193,18,31],SP={},P=[];
const red=(a,m=0)=>`rgba(${RED[0]+(255-RED[0])*m|0},${RED[1]+(255-RED[1])*m|0},${RED[2]+(255-RED[2])*m|0},${a})`;
function radial(size,stops){const c=D.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d'),r=size/2,gr=g.createRadialGradient(r,r,0,r,r,r);
  stops.forEach(s=>gr.addColorStop(s[0],s[1]));g.fillStyle=gr;g.fillRect(0,0,size,size);return c}
function sprites(){SP.ember=radial(64,[[0,'rgba(255,240,222,1)'],[.16,red(1,.5)],[.42,red(.32)],[1,red(0)]]);SP.dust=radial(32,[[0,'rgba(255,245,240,.9)'],[1,'rgba(255,245,240,0)']])}
function readRed(){const c=px;c.fillStyle='#c1121f';c.fillStyle=getComputedStyle(R).getPropertyValue('--red').trim()||'#c1121f';
  const m=/^#([0-9a-f]{6})$/i.exec(c.fillStyle);if(!m)return;const n=parseInt(m[1],16),nr=[n>>16,n>>8&255,n&255];if(nr.join()!==RED.join()){RED=nr;sprites()}}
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
  place(st.prog);
  st.dim=lerp(1,mobile?.16:.24,clamp((st.prog-.15)/.7,0,1));
  const L=live();
  st.mx=lerp(st.mx,L?ptr.x/W*2-1:0,ease(dt,2.5));st.my=lerp(st.my,L?ptr.y/H*2-1:0,ease(dt,2.5));
  st.ml=lerp(st.ml,L&&!ptr.touch?1:0,ease(dt,3));
  // head follows the visitor; idles with a calm look around
  const hx=rect.x+HEADP[0]*rect.w,hy=rect.y+HEADP[1]*rect.h;
  const ty=L?clamp((ptr.x-hx)/(W*.4),-1,1):Math.sin(t*.19)*.35,tp=L?clamp((ptr.y-hy)/(H*.5),-1,1):Math.sin(t*.13+1)*.25;
  st.yaw=lerp(st.yaw,ty,ease(dt,L?2.8:1.2));st.pitch=lerp(st.pitch,tp,ease(dt,L?2.8:1.2));
  // eyes: open when the visitor comes close; also wake briefly on their own now and then; blink
  const near=L&&Math.hypot(ptr.x-hx,ptr.y-hy)<Math.max(170,rect.h*.22);
  st.nw-=dt;if(st.nw<=0){st.wake=2.2;st.nw=rnd(9,16)}st.wake=Math.max(0,st.wake-dt);
  st.aw=lerp(st.aw,near||st.wake>0?1:0,ease(dt,near?3:1.6));
  st.nb-=dt;if(st.nb<=0){st.blink=1;st.nb=rnd(2.6,6)}st.blink=Math.max(0,st.blink-dt*7);
  st.ts=lerp(st.ts,clamp(Math.abs(sv)/1400,0,.9)+(near?.4:0),ease(dt,2));
  if(ready&&fade<1)fade=Math.min(1,fade+dt/1.4);
  logo(dt,onPage);
  particles(dt,dy);
}

/* ---------- hero logo grows smoothly with the scroll (uniform scale: proportions never change) ---------- */
function logo(dt,onPage){
  const el=D.querySelector('#herologo .logoimg,#herologo .logo');if(!el)return;
  const p=onPage?0:clamp(scrollY/(heroH()*(portrait?.5:.6)),0,1),e=p*p*(3-2*p);
  st.ls=lerp(st.ls,1+(portrait?.28:.32)*e,ease(dt,6));
  if(Math.abs(st.ls-st.lsSet)>.0008){st.lsSet=st.ls;el.style.transformOrigin='50% 100%';el.style.scale=st.ls.toFixed(4)}
}

/* ---------- loop ---------- */
let cost=0,gap=16;
function sizeScene(){ // scene resolution: device quality x adaptive quality, lower when it is only an ambient backdrop
  const r=SDPR0*sq*(amb?.6:1);if(Math.abs(r-SDPR)<.01&&sc.width)return;SDPR=r;sc.width=Math.round(W*SDPR);sc.height=Math.round(H*SDPR);
  if(sx2){sx2=null}}
function loop(now){
  raf=requestAnimationFrame(loop);const el=now-last,target=mobile||amb?31:15;
  if(el<target)return; // ~60fps on desktop in the hero, ~30fps on phones and behind content
  last=now;const dt=Math.min(el/1000,.06);t+=dt;frames++;
  const a=st.prog>.95;if(a!==amb){amb=a;sizeScene()}
  update(dt);const t0=performance.now();renderScene();drawP();cost=cost*.95+(performance.now()-t0)*.05;
  // keep it smooth on weak devices: if frames arrive late (GPU or CPU struggling), lower the scene resolution step by step
  gap=gap*.92+el*.08;
  if(frames%90===0&&ready&&fade>=1){if(gap>(target+2)*1.45&&sq>.5){sq=Math.max(.5,sq*.75);sizeScene()}
    if(cost>(mobile?12:9)&&q>.5){q=Math.max(.5,q-.25);syncP()}}
}
function start(){if(running||reduced||D.hidden)return;running=true;last=performance.now();raf=requestAnimationFrame(loop)}
function stop(){running=false;cancelAnimationFrame(raf)}
function still(){ // reduced motion: the artwork, calm and still
  const y=scrollY,onPage=D.body.classList.contains('pp'),pr=onPage?1:clamp(y/heroH(),0,1);
  place(pr);
  Object.assign(st,{prog:pr,dim:lerp(1,mobile?.16:.24,clamp((pr-.15)/.7,0,1)),mx:0,my:0,ml:0,aw:0,blink:0,yaw:0,pitch:0,ts:0});
  {const el=D.querySelector('#herologo .logoimg,#herologo .logo');if(el)el.style.scale='';st.ls=st.lsSet=1}
  t=0;if(ready)fade=1;renderScene();px.setTransform(1,0,0,1,0,0);px.clearRect(0,0,pc.width,pc.height)}
let stillQ=false;const stillSoon=()=>{if(stillQ)return;stillQ=true;requestAnimationFrame(()=>{stillQ=false;if(reduced)still()})};

function resize(){
  W=innerWidth;H=innerHeight;mobile=W<760||COARSE.matches;
  DPR=Math.min(devicePixelRatio||1,mobile?1:1.5)*(q<.8?.75:1);
  SDPR0=Math.min(devicePixelRatio||1,mobile?1.5:1.25);SDPR=0;
  pc.width=Math.round(W*DPR);pc.height=Math.round(H*DPR);sizeScene();
  layout();syncP();if(reduced)still();
}

/* ---------- load the artwork after the page itself ---------- */
function loadArt(){
  const get=src=>new Promise((ok,no)=>{const im=new Image();im.decoding='async';im.onload=()=>ok(im);im.onerror=no;im.src=src});
  Promise.all([get((W<900||portrait)?'img/kyubi-fox-m.webp':'img/kyubi-fox.webp'),get('img/kyubi-moon.webp')])
    .then(([a,b])=>{img=a;moon=b;if(gl)upload();ready=true;if(reduced)still()})
    .catch(()=>{R.classList.remove('ks','ks-gl')});
}
const later=()=>('requestIdleCallback' in window)?requestIdleCallback(loadArt,{timeout:1200}):setTimeout(loadArt,300);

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

/* ---------- input ---------- */
const pt=e=>{ptr.x=e.clientX;ptr.y=e.clientY;ptr.at=performance.now();ptr.on=true;ptr.touch=e.pointerType!=='mouse'};
addEventListener('pointermove',e=>{if(e.pointerType==='mouse'||e.pressure>0)pt(e)},{passive:true});
addEventListener('pointerdown',pt,{passive:true});
D.addEventListener('mouseleave',()=>{ptr.on=false});
addEventListener('scroll',()=>{showBtn();if(reduced)stillSoon()},{passive:true});
addEventListener('hashchange',()=>{if(reduced)setTimeout(still,60)});
addEventListener('resize',()=>{resize();showBtn()});
D.addEventListener('visibilitychange',()=>D.hidden?stop():start());

/* ---------- boot ---------- */
sprites();readRed();initGL();resize();
const saved=store.get();reduced=saved?saved==='reduce':MQ.matches;
apply();showBtn();
if(D.readyState==='complete')later();else addEventListener('load',later,{once:true});
})();
