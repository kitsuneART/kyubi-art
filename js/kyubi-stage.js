/* KYUBI ART: the product stage. Photos of the product page: soft change, swipe, full-screen zoom; and the 3D view of a
   product that has its own model. Every product works with photos alone; the 3D viewer is downloaded only when it is opened. */
const KStage=(()=>{'use strict';
const D=document,R=D.documentElement,SRC=(D.currentScript&&D.currentScript.src)||new URL('js/kyubi-stage.js',location.href).href,E=s=>D.getElementById(s);
const X={ar:{load:'جارٍ تحميل المجسم…',err:'تعذّر فتح المجسم على هذا الجهاز.',tip:'اسحب للتدوير، وقرّب بإصبعين أو بعجلة الفأرة',v3:'عرض ثلاثي الأبعاد',ph:'عرض الصور',inn:'تقريب',out:'تبعيد',res:'إعادة الوضع',full:'ملء الشاشة',shut:'إغلاق',prev:'السابقة',next:'التالية',zoom:'صورة مكبّرة'},
 en:{load:'Loading the model…',err:'This device could not open the model.',tip:'Drag to turn, pinch or scroll to zoom',v3:'View in 3D',ph:'View photos',inn:'Zoom in',out:'Zoom out',res:'Reset',full:'Full screen',shut:'Close',prev:'Previous',next:'Next',zoom:'Enlarged photo'}};
const x=k=>X[typeof lang!=='undefined'&&lang==='en'?'en':'ar'][k],still=()=>R.classList.contains('rm'),rtl=()=>R.dir==='rtl',clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const thumbs=()=>[...D.querySelectorAll('#prod .th [data-s]')],at=()=>Math.max(0,thumbs().findIndex(b=>b.classList.contains('on')));

// the proportions of a photo: it is shown whole with round corners (css/shape.css, css/cards.css)
const ar=i=>{if(!i.naturalWidth)return;const v=(i.naturalWidth/i.naturalHeight).toFixed(4);i.style.setProperty('--ar',v);if(i.parentNode&&i.parentNode.classList.contains('ph')&&!i.matches('.alt,.gst'))i.parentNode.style.setProperty('--ar',v)};
D.addEventListener('load',e=>{const i=e.target;if(i.matches&&i.matches('.big>img,.zxs img,.card .ph img'))ar(i)},true);D.querySelectorAll('.card .ph img').forEach(ar);

/* a card with more photos shows its second one while a mouse rests on it; it is fetched only then */
D.addEventListener('pointerover',e=>{if(e.pointerType!=='mouse'||!e.target.closest)return;const c=e.target.closest('.card[data-h]');if(!c||c._h)return;c._h=1;const i=new Image(),b=c.querySelector('.ph');i.className='alt';i.alt='';i.src=c.dataset.h;i.decode().then(()=>{if(b){ar(i);b.append(i);b.offsetWidth;c.classList.add('two2')}}).catch(()=>{})});

/* ---------- photo change ---------- */
function sharpen(m){const f=m.dataset.f;if(!f||m.getAttribute('src')===f)return;const i=new Image();i.src=f;i.decode().then(()=>{if(m.dataset.f===f)m.src=f}).catch(()=>{})} // small copy first, then the large photo
function swap(m,b,dir){const amb=D.querySelector('.amb img'),box=m.parentNode;box.querySelectorAll('.gst').forEach(g=>g.remove());const g=still()?null:m.cloneNode();
  if(g){g.removeAttribute('id');g.className='gst';g.alt='';m.after(g)}m.dataset.f=b.dataset.s;m.src=b.dataset.m||b.dataset.s;m.alt=b.dataset.t||m.alt;if(amb)amb.src=m.src;sharpen(m);
  if(g){m.style.opacity=0;m.decode().catch(()=>{}).then(()=>{m.style.opacity='';if(!g.isConnected)return;const s=(rtl()?-1:1)*(dir||1);g.animate([{opacity:1},{opacity:0,transform:`translateX(${-3*s}%) scale(.985)`}],{duration:620,easing:'ease'}).onfinish=()=>g.remove();
    m.animate([{opacity:0,transform:`translateX(${4*s}%) scale(1.035)`},{opacity:1,transform:'none'}],{duration:900,easing:'cubic-bezier(.2,.7,.2,1)'})})}}
const go=d=>{const l=thumbs();if(l.length>1)showIm(l[(at()+d+l.length)%l.length],d)};

/* ---------- between pages ---------- */
/* opening a product: its picture travels from the card to the stage; from the path above the product back to the gallery: from the stage to its card */
let fly=false;
D.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('#site a[href^="#i-"],#prod a[href^="#i-"],#prod .crumb a');if(!a||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||still()||!D.startViewTransition||a.hash===location.hash)return;
  const home=!!a.closest('.crumb'),id=location.hash,pic=home?E('mainimg'):(a.closest('.card')||a).querySelector('.ph img');if(!pic||pic.closest('.is3'))return;e.preventDefault();pic.style.viewTransitionName='kpic';fly=true;let m=null;
  const v=D.startViewTransition(async()=>{pic.style.viewTransitionName='';const ok=new Promise(r=>{addEventListener('hashchange',()=>setTimeout(r,0),{once:true});setTimeout(r,600)});location.hash=a.hash;await ok;if(home){D.querySelectorAll('#prod .rv').forEach(c=>{const r=c.getBoundingClientRect();if(r.top<innerHeight&&r.bottom>0)c.classList.add('in')});m=[...D.querySelectorAll('#galGrid .card')].filter(c=>c.querySelector('a[href="'+id+'"]')).map(c=>c.querySelector('.ph img')).find(i=>{const r=i&&i.getBoundingClientRect();return r&&r.top<innerHeight*.8&&r.bottom>80})}else m=E('mainimg');R.classList.add('kvt');if(m){m.style.viewTransitionName='kpic';await Promise.race([m.decode().catch(()=>{}),new Promise(r=>setTimeout(r,250))])}});
  v.ready.catch(()=>{});v.finished.catch(()=>{}).then(()=>{fly=false;R.classList.remove('kvt');if(m)m.style.viewTransitionName='';pic.style.viewTransitionName=''})});

/* ---------- 3D ---------- */
let close=null,seq=0;
const note=(b,t)=>{let n=b.querySelector('.v3n');if(!t){n&&n.remove();return}if(!n){n=D.createElement('span');n.className='v3n';n.setAttribute('role','status');b.append(n)}n.textContent=t};
const word=(v,on)=>{const s=v&&v.querySelector('span');if(s)s.textContent=x(on?'ph':'v3');if(v)v.classList.toggle('on',on)};
function stop(){seq++;if(close){close();close=null}const b=E('stagebox');if(!b)return;if(D.fullscreenElement===b)D.exitFullscreen();b.classList.remove('is3');note(b,'');b.querySelectorAll('.v3c').forEach(c=>c.remove());word(D.querySelector('.v3b'),false)}
function tools(b){const c=D.createElement('div');c.className='v3c';c.innerHTML=[['inn','+'],['out','−'],['res','↺'],...(b.requestFullscreen?[['full','⛶']]:[])].map(([k,s])=>`<button type="button" data-k="${k}" aria-label="${x(k)}" title="${x(k)}">${s}</button>`).join('');
  c.onclick=e=>{const k=e.target.dataset.k;if(!k||!close)return;if(k==='full')D.fullscreenElement?D.exitFullscreen():b.requestFullscreen().catch(()=>{});else if(k==='res')close.reset();else close.zoom(k==='inn'?.75:1.33)};b.append(c)}
async function start(btn){const b=E('stagebox'),p=I.find(i=>String(i.id)===btn.dataset.v3),url=p&&gu(p.glb);if(!b||!url)return;stop();const my=seq;b.classList.add('is3');word(btn,true);note(b,x('load'));
  try{const m=await import(new URL('kyubi-viewer.js',SRC).href);if(my!==seq)return;const c=await m.openModel({box:b,url,label:nm(p),reduced:still(),onProgress:n=>{if(my===seq)note(b,x('load')+' '+n+'%')},onLost:()=>{close=null;stop()}});if(my!==seq||!b.isConnected){c();return}close=c;tools(b);note(b,x('tip'));setTimeout(()=>{if(my===seq)note(b,'')},6000)}
  catch(e){if(my===seq){stop();note(b,x('err'));setTimeout(()=>note(b,''),4000)}}}
D.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-v3]');if(b)b.classList.contains('on')?stop():start(b)});
D.addEventListener('kyubi:image',stop);addEventListener('hashchange',stop);

/* the full-screen photo grows a little as it opens and settles back as it closes */
const grow=(d,on)=>{const k=[{opacity:0,transform:'scale(.955)'},{opacity:1,transform:'none'}],o={duration:on?300:200,easing:on?'cubic-bezier(.2,.7,.2,1)':'ease-in',fill:'both'};if(!on)k.reverse();d.querySelector('.zxs').animate(k,on?{...o,fill:'none'}:o);return d.animate(k.map(x=>({opacity:x.opacity})),o)};

/* ---------- full-screen photo: wheel, pinch, double tap, drag, arrows ---------- */
let z=null;
function zoom(){const l=thumbs(),m=E('mainimg');if(!m||z)return;let i=at(),s=1,px=0,py=0,far=5;const d=D.createElement('dialog');d.className='zx';d.setAttribute('aria-label',x('zoom'));const many=l.length>1;
  d.innerHTML=`<div class="zxs"><img alt="" draggable="false"></div><div class="zxb"><span class="cnt" dir="ltr"></span><button type="button" data-z="out" aria-label="${x('out')}">−</button><button type="button" data-z="inn" aria-label="${x('inn')}">+</button><button type="button" data-z="shut" aria-label="${x('shut')}">✕</button></div>${many?`<button class="pnv pv" type="button" data-z="-1" aria-label="${x('prev')}">‹</button><button class="pnv nx" type="button" data-z="1" aria-label="${x('next')}">›</button>`:''}`;
  const st=d.querySelector('.zxs'),im=d.querySelector('img'),cnt=d.querySelector('.cnt'),pt=new Map();let moved=0,sx=0,sy=0,pinch=0,last=0,single=true,off=false;
  const fit=()=>{const w=st.clientWidth,h=st.clientHeight,k=Math.min(w/(im.naturalWidth||w),h/(im.naturalHeight||h));return[(im.naturalWidth||w)*k,(im.naturalHeight||h)*k,k]};
  const set=ease=>{const[w,h,k]=fit();far=Math.max(4,2/k);s=clamp(s,1,far);const mx=Math.max(0,(w*s-st.clientWidth)/2),my=Math.max(0,(h*s-st.clientHeight)/2);px=clamp(px,-mx,mx);py=clamp(py,-my,my);im.style.transition=ease&&!still()?'transform .35s cubic-bezier(.2,.7,.2,1)':'none';im.style.transform=`translate(${px}px,${py}px) scale(${s})`;d.classList.toggle('in',s>1.01)};
  const by=(f,cx,cy,ease)=>{const r=st.getBoundingClientRect(),ox=(cx==null?r.width/2:cx-r.left)-r.width/2,oy=(cy==null?r.height/2:cy-r.top)-r.height/2,n=clamp(s*f,1,far),k=n/s;px=ox-(ox-px)*k;py=oy-(oy-py)*k;s=n;set(ease)};
  const load=()=>{const b=l[i],u=b?b.dataset.s:m.dataset.f||m.src;im.src=b?b.dataset.m||u:m.src;im.alt=m.alt;im.dataset.f=u;s=1;px=py=0;im.style.transform='';sharpen(im);cnt.textContent=many?`${i+1} / ${l.length}`:'';set()};im.onload=()=>set();
  const step=n=>{if(!many)return;i=(i+n+l.length)%l.length;load();if(!still())im.animate([{opacity:0},{opacity:1}],{duration:380})};
  const shut=()=>{if(off)return;off=true;const b=thumbs()[i];if(b&&i!==at())showIm(b);const end=()=>{d.close();d.remove();z=null};still()?end():grow(d,false).onfinish=end};
  d.addEventListener('cancel',e=>{e.preventDefault();shut()});
  d.addEventListener('click',e=>{const k=e.target.dataset&&e.target.dataset.z;if(!k)return;k==='shut'?shut():k==='inn'?by(1.6,null,null,1):k==='out'?by(1/1.6,null,null,1):step(+k)});
  d.addEventListener('keydown',e=>{const a={ArrowLeft:[1,0],ArrowRight:[-1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];if(a){e.preventDefault();if(s>1.01){px+=a[0]*80;py+=a[1]*80;set(1)}else if(a[0])step(a[0]*(rtl()?1:-1))}else if(e.key==='+'||e.key==='=')by(1.4,null,null,1);else if(e.key==='-')by(1/1.4,null,null,1)});
  st.addEventListener('wheel',e=>{e.preventDefault();by(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-120,120)*.0035),e.clientX,e.clientY)},{passive:false});
  const two=()=>{const[a,b]=[...pt.values()];return{d:Math.hypot(a.x-b.x,a.y-b.y),x:(a.x+b.x)/2,y:(a.y+b.y)/2}};
  st.addEventListener('pointerdown',e=>{try{st.setPointerCapture(e.pointerId)}catch(_){}pt.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pt.size===1){moved=0;sx=e.clientX;sy=e.clientY;single=true}else{single=false;if(pt.size===2)pinch=two().d}});
  st.addEventListener('pointermove',e=>{const p=pt.get(e.pointerId);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;if(pt.size===2){const t=two();if(pinch)by(t.d/pinch,t.x,t.y);pinch=t.d;return}if(pt.size>2)return;moved=Math.max(moved,Math.hypot(e.clientX-sx,e.clientY-sy));if(s>1.01){px+=dx;py+=dy;set()}});
  const up=e=>{if(!pt.delete(e.pointerId))return;pinch=0;if(pt.size||!single||e.type==='pointercancel')return;const dx=e.clientX-sx,dy=e.clientY-sy;
    if(moved<8){if(e.timeStamp-last<320){last=0;if(s>1.01){s=1;set(1)}else by(2.6,e.clientX,e.clientY,1)}else{last=e.timeStamp}}else if(s<=1.01){if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy))step((dx>0)===rtl()?1:-1);else if(dy>90)shut()}};
  st.addEventListener('pointerup',up);st.addEventListener('pointercancel',up);
  z={shut:()=>{off=true;d.close();d.remove();z=null},set};D.body.append(d);d.tabIndex=-1;d.showModal();d.focus();load();if(!still())grow(d,true)}
D.addEventListener('click',e=>{if(e.target.closest&&(e.target.closest('[data-zoom]')||e.target.id==='mainimg'))zoom()});
addEventListener('hashchange',()=>{if(z)z.shut()});addEventListener('resize',()=>{if(z)z.set()});

/* ---------- each time a product page is drawn ---------- */
function ready(){const b=E('stagebox');if(!b||b._ks)return;b._ks=1;if(close||b.classList.contains('is3'))stop();const m=E('mainimg');if(m){ar(m);sharpen(m)}
  let t=null;b.addEventListener('touchstart',e=>{t=e.touches.length===1&&!b.classList.contains('is3')?[e.touches[0].clientX,e.touches[0].clientY]:null},{passive:true});
  b.addEventListener('touchend',e=>{if(!t)return;const c=e.changedTouches[0],dx=c.clientX-t[0],dy=c.clientY-t[1];t=null;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.5)go((dx>0)===rtl()?1:-1)},{passive:true});
  b.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse'||still())return;const r=b.getBoundingClientRect();b.style.setProperty('--mx',((e.clientX-r.left)/r.width*100).toFixed(1)+'%')});
  const v=D.querySelector('#prod [data-v3]');if(v&&!m)start(v)} // a product with a model and no photo opens its model
/* any other change of page: the new page fades in. It is complete and usable from the first moment */
const kind=()=>{const h=location.hash.slice(1);return!D.body.classList.contains('pp')?'':/^(gallery|arrivals|deals|c-.*)$/.test(h)?'list':h};let page=kind();
if(typeof window.route==='function'){const r0=window.route;window.route=function(){const v=r0.apply(this,arguments),k=kind();ready();if(k!==page){page=k;const p=E(k?'prod':'site');if(p&&!fly&&!still())p.animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{duration:340,easing:'cubic-bezier(.2,.7,.2,1)'})}return v}}
if(typeof window.render==='function'){const r0=window.render;window.render=function(){const v=r0.apply(this,arguments);ready();if(close&&!D.querySelector('#stagebox .v3'))stop();return v}}
ready();return{swap,go}})();
