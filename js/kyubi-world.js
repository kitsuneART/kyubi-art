/* KYUBI ART: the 3D world, page side.
   Decides whether this device gets the 3D village, places it behind the page, and connects it to the site as it is:
     home            the village; scrolling walks the path, each house is one category
     #c-<category>   inside that house: the category's real products
     #i-<product>    the product hall
   It only reads the site's data (I, C, S …) and never changes products. The heavy part (js/kyubi-world3d.js and
   assets/world/) loads after the page. If it cannot run, or the visitor chose normal browsing, the site stays as it was.
   Also owns the settings panel: Lighting (day / night), 3D world on / off. */
(()=>{'use strict';
const D=document,R=D.documentElement,B=D.body,LS={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
const SRC=(D.currentScript&&D.currentScript.src)||new URL('js/kyubi-world.js',location.href).href,BASE=new URL('../assets/world/',SRC).href;
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),el=(t,c,h)=>{const e=D.createElement(t);if(c)e.className=c;if(h!=null)e.innerHTML=h;return e};
const HOUSES=['3d','art','custom','design'],mobile=innerWidth<760||matchMedia('(pointer: coarse)').matches;
const X={ar:{set:'الإعدادات',light:'الإضاءة',day:'نهار',night:'ليل',world:'العالم ثلاثي الأبعاد',on:'تشغيل',off:'تصفح عادي',enter:'ادخل البيت',load:'نفتح لك أبواب القرية…',hint:'مرّر لتمشي في القرية',skip:'تخطَّ الجولة',back:'العودة إلى القرية',empty:'قريباً',emptyP:'لم نعرض أعمالاً في هذا البيت بعد. يمكنك طلب تصميم خاص بك الآن.',order:'اطلب تصميماً',walk:'مرّر لتتجول بين المعروضات',more:'القاعة التالية',prev:'القاعة السابقة',hall:'القاعة',drag:'اسحب لتدوير المنتج · مرّر لتقترب',near:'مرّر لتقترب من اللوحة',det:'كل التفاصيل',house:'البيوت',no:'جهازك لا يدعم العرض ثلاثي الأبعاد، لذلك يظهر الموقع العادي.'},
 en:{set:'Settings',light:'Lighting Mode',day:'Day',night:'Night',world:'3D world',on:'On',off:'Browse normally',enter:'Enter the house',load:'Opening the village gates…',hint:'Scroll to walk through the village',skip:'Skip the walk',back:'Back to the village',empty:'Coming soon',emptyP:'No works are shown in this house yet. You can order a design of your own now.',order:'Order a design',walk:'Scroll to walk past the works',more:'Next hall',prev:'Previous hall',hall:'Hall',drag:'Drag to turn · scroll to come closer',near:'Scroll to come closer',det:'Full details',house:'Houses',no:'This device cannot show the 3D world, so you see the normal site.'}};
const L=()=>typeof lang!=='undefined'&&lang==='en'?'en':'ar',x=k=>X[L()][k];

/* ---------- can this device run it, and does the visitor want it ---------- */
function capable(){const p=LS.get('kyubi_world');if(p==='off')return'off';const c=D.createElement('canvas'),g=c.getContext('webgl2',{failIfMajorPerformanceCaveat:p!=='on'});if(!g)return'no';const lose=g.getExtension('WEBGL_lose_context');lose&&lose.loseContext();
  if(p!=='on'&&((navigator.connection&&navigator.connection.saveData)||(navigator.deviceMemory&&navigator.deviceMemory<2)))return'off';return'yes'}
const can=capable();let active=can==='yes',world=null,loading=null,failed=false;
let light=LS.get('kyubi_light')==='day'?'day':'night';
const rm=()=>R.classList.contains('rm')||(!LS.get('kyubi_motion')&&matchMedia('(prefers-reduced-motion: reduce)').matches);
R.classList.toggle('w3',active);R.dataset.light=light;

/* ---------- layers behind and above the page ---------- */
const stage=el('div','w3-stage'),canvas=el('canvas'),poster=el('div','w3-poster'),scrim=el('div','w3-scrim'),labels=el('div','w3-labels');canvas.id='w3';stage.setAttribute('aria-hidden','true');stage.append(poster,canvas);if(active){B.prepend(stage,scrim);B.append(labels)}
const setPoster=()=>{poster.style.backgroundImage=`url("${BASE}poster_${light}${mobile?'_s':''}.webp")`};if(active)setPoster();

/* ---------- where we are ---------- */
const hash=()=>{try{return decodeURIComponent(location.hash.slice(1))}catch(e){return''}};
const where=()=>{const h=hash();if(h.startsWith('i-'))return{place:'hall',id:h.slice(2)};if(h.startsWith('c-'))return{place:'room',cat:h.slice(2)};if(B.classList.contains('pp'))return{place:'idle'};return{place:'village'}};
const list=cat=>vis().filter(p=>p.cat===cat),abs=u=>{try{return new URL(u,location.href).href}catch(e){return''}};
const pic=p=>{const u=(p.imgs||[]).map(su).find(Boolean);if(!u)return'';const a=D.createElement('textarea');a.innerHTML=u;return abs(a.value)};
const view=p=>({id:p.id,cat:p.cat,name:nm(p),img:pic(p),glb:typeof gu==='function'?gu(p.glb):''});
const hname=id=>{const c=(typeof C!=='undefined'?C:[]).find(c=>c[0]===id);return c?(L()==='ar'?c[1]:c[2])||c[2]||c[1]:id};
let page=0,cur='',homeY=0,fromHome=false,seq=0;

/* ---------- home: the walk ---------- */
let track=null,nav=null;
function homeParts(){
  const hero=D.getElementById('top');if(!hero)return;
  if(!track){track=el('div','w3-track');track.id='w3-track';hero.after(track);track.addEventListener('click',e=>{const h=world&&world.pick(e.clientX,e.clientY);if(h&&h.house)enter(h.house)});
    track.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&world){const h=world.pick(e.clientX,e.clientY);track.style.cursor=h?'pointer':''}},{passive:true});
    nav=el('nav','w3-nav');B.append(nav);nav.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.h)goHouse(b.dataset.h);else D.getElementById('new').scrollIntoView({behavior:rm()?'auto':'smooth'})})}
  nav.setAttribute('aria-label',x('house'));nav.innerHTML=HOUSES.map(h=>`<button type="button" data-h="${h}"><i></i><span>${esc(hname(h))}</span></button>`).join('')+`<button type="button" class="sk"><i></i><span>${x('skip')}</span></button>`;
  let hint=hero.querySelector('.w3-hint');if(!hint){hint=el('div','w3-hint');hero.append(hint)}hint.textContent=x('hint');
}
const span=()=>track?Math.max(1,track.offsetTop+track.offsetHeight-innerHeight):1;
function goHouse(h){if(rm()||!world){enter(h);return}scrollTo({top:world.stops()[h]*span(),behavior:'smooth'})}
let entering=false;async function enter(h){if(entering)return;entering=true;homeY=scrollY;fromHome=true;try{if(world&&world.place()==='village')await world.enter(h)}finally{entering=false}location.hash='c-'+h}

/* ---------- inside a house, and the product hall: a stretch of scroll above the normal page ---------- */
function pageParts(){
  const v=D.getElementById('prod'),w=where();if(!v||!active)return;let t=v.querySelector(':scope>.w3-page');
  if(w.place==='idle'||w.place==='village'){t&&t.remove();return}
  const p=w.place==='hall'&&I.find(p=>p.id===w.id&&(isA||p.show!==false));if(w.place==='hall'&&!p){t&&t.remove();return} // not loaded yet, or no such product
  const key=[w.place,w.cat||w.id,L(),page].join('|');if(t&&t.dataset.k===key&&w.place==='room'){roomText(t,w);return}
  if(!t){t=el('div','w3-page');v.prepend(t);v.classList.add('w3-has');t.addEventListener('click',pageClick);t.addEventListener('pointerdown',dragOn)}
  t.dataset.k=key;t.dataset.place=w.place;
  if(w.place==='room'){t.innerHTML=`<div class="w3-stick"><div class="w3-title"><a class="w3-back" href="#top" data-home>${x('back')}</a><h1></h1><p></p><div class="w3-pager"></div></div><div class="w3-foot"></div></div>`;roomText(t,w)}
  else{const k=stk(p),wa=v.querySelector('a.btn.r[href^="https://wa.me/"]');
    t.innerHTML=`<div class="w3-stick"><div class="w3-title"><a class="w3-back" href="#c-${esc(p.cat||'')}">${esc(hname(p.cat))}</a><h1>${esc(nm(p))}</h1><div class="w3-price">${pr(p)}</div>${k?`<span class="sk ${k}">${T[L()]['s'+k]}</span>`:''}<div class="w3-act">${wa?`<a class="btn r" target="_blank" rel="noopener" href="${esc(wa.href)}">${T[L()].order}</a>`:''}<button type="button" class="btn" data-det>${x('det')}</button></div></div><div class="w3-foot">${p.cat==='art'?x('near'):x('drag')}</div></div>`}
}
function roomText(t,w){const n=list(w.cat).length,P=Math.max(1,Math.ceil(n/10));page=Math.min(page,P-1);t.querySelector('h1').textContent=hname(w.cat);t.querySelector('.w3-title p').textContent=n?'':x('emptyP');t.querySelector('.w3-foot').textContent=n>1?x('walk'):'';t.style.setProperty('--n',Math.min(10,n-page*10));t.classList.toggle('one',n<2);
  t.querySelector('.w3-pager').innerHTML=!n?`<b>${x('empty')}</b><a class="btn r" href="#custom">${x('order')}</a>`:P>1?`<button type="button" class="btn sm" data-pg="-1"${page?'':' disabled'}>${x('prev')}</button><span>${x('hall')} ${page+1} / ${P}</span><button type="button" class="btn sm" data-pg="1"${page<P-1?'':' disabled'}>${x('more')}</button>`:''}
let dragged=0;
function pageClick(e){const g=e.target.closest('[data-pg]');if(g){page+=+g.dataset.pg;scrollTo(0,0);pageParts();sync(true);return}if(e.target.closest('[data-det]')){const p=D.querySelector('#prod .pg');p&&p.scrollIntoView({behavior:rm()?'auto':'smooth',block:'start'});return}
  if(e.target.closest('a,button')||dragged>6||!world)return;const h=world.pick(e.clientX,e.clientY);if(h&&h.product)location.hash='i-'+h.product}
function dragOn(e){dragged=0;if(!world||world.place()!=='hall'||e.target.closest('a,button'))return;let lx=e.clientX;world.dragging(true);const mv=v=>{const d=v.clientX-lx;lx=v.clientX;dragged+=Math.abs(d);world.drag(d)},up=()=>{world.dragging(false);removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up)};addEventListener('pointermove',mv,{passive:true});addEventListener('pointerup',up);addEventListener('pointercancel',up)}

/* ---------- names that float near houses and works (real buttons, reachable by keyboard) ---------- */
const lb=new Map();
function drawLabels(place,a){const seen=new Set(),low=innerHeight-20;for(const l of a){if(l.a<.03)continue;const k=place+l.id;seen.add(k);let b=lb.get(k);if(!b){b=el('button','w3-lb '+place);b.type='button';lb.set(k,b);labels.append(b);b.onclick=()=>place==='village'?enter(l.id):location.hash='i-'+l.id;b.dataset.id=l.id;fillLabel(b,place,l.id)}
    const w=b.offsetWidth/2+10;b.style.transform=`translate(${clamp(l.x,w,innerWidth-w).toFixed(1)}px,${clamp(l.y,84,low).toFixed(1)}px) translate(-50%,-100%)`;b.style.opacity=(l.a*labelFade).toFixed(2);b.style.visibility=l.a*labelFade<.05?'hidden':'visible'}
  for(const [k,b] of lb)if(!seen.has(k)){b.remove();lb.delete(k)}}
function fillLabel(b,place,id){if(place==='village')b.innerHTML=`<b>${esc(hname(id))}</b><small>${x('enter')}</small>`;else{const p=I.find(p=>p.id===id);b.innerHTML=p?`<b>${esc(nm(p))}</b><small>${pr(p)}</small>`:''}}
let labelFade=1;

/* ---------- scroll drives the camera; the page below gets a calm dark backdrop ---------- */
function onScroll(){if(!active)return;const w=where(),y=scrollY,H=innerHeight;let p=0,d=1;
  if(w.place==='village'&&track){const s=span();p=clamp(y/s);d=clamp((y-s)/(H*.6));R.style.setProperty('--w3p',clamp(y/(H*.7)).toFixed(3))}
  else{const t=D.querySelector('.w3-page');if(t){const s=Math.max(1,t.offsetHeight-H);p=clamp(y/s);d=clamp((y-s)/(H*.45))}}
  if(rm()&&w.place!=='village')p=.55;labelFade=1-clamp(d*3);scrim.style.opacity=(d*.9).toFixed(3);R.classList.toggle('w3-in',w.place==='village'&&y>innerHeight*.55&&d<.3);
  if(world){world.dim(d);if(world.place()===w.place)world.progress(p);if(nav&&w.place==='village'){const st=world.stops();let b=null,m=.07;for(const h of HOUSES)if(Math.abs(st[h]-p)<m){m=Math.abs(st[h]-p);b=h}nav.querySelectorAll('button').forEach(e=>e.classList.toggle('on',e.dataset.h===b))}}}
let sq=false;const later=()=>{if(!sq){sq=true;requestAnimationFrame(()=>{sq=false;onScroll()})}};

/* ---------- show the right place ---------- */
async function sync(force){if(!world||!active)return;const w=where(),k=[w.place,w.cat||w.id||'',page].join('|');if(!force&&k===cur)return;const my=++seq;cur=k;
  try{let ok=true;if(w.place==='village'||w.place==='idle'){if(world.place()!=='village')ok=await world.go('village',{progress:w.place==='idle'?.02:clamp(scrollY/span())})}
    else if(w.place==='room')ok=await world.go('room',{cat:w.cat,page,products:list(w.cat).slice().map(view)});
    else{const p=I.find(p=>p.id===w.id&&(isA||p.show!==false));if(p)ok=await world.go('hall',{product:view(p)})}
    if(my===seq&&ok!==false){onScroll();if(rm())world.still()}}catch(e){if(my===seq)fail(e)}}
function refresh(){ // live data changed: names, prices, new products
  if(!active)return;homeParts();pageParts();lb.forEach((b,k)=>fillLabel(b,b.classList.contains('village')?'village':'room',b.dataset.id));if(!world)return;const w=where();if(w.place==='room')world.update({cat:w.cat,page,products:list(w.cat).map(view)});if(w.place==='hall'){const p=I.find(p=>p.id===w.id),s=p?JSON.stringify(view(p)):'';if(s!==hallSig){const had=hallSig;hallSig=s;if(p&&(had||world.place()!=='hall'))sync(true)}}onScroll()}
let hallSig='';

/* ---------- start, stop, fall back ---------- */
function fail(e){if(failed)return;failed=true;console.warn('kyubi world:',e&&e.message||e);off()}
function off(){active=false;R.classList.remove('w3','w3-in','w3-ready');world&&world.stop();[stage,scrim,labels,nav,track].forEach(n=>n&&n.remove());track=nav=null;D.querySelectorAll('.w3-page,.w3-hint').forEach(n=>n.remove());D.getElementById('prod').classList.remove('w3-has');world=null;D.dispatchEvent(new Event('kyubi:world-off'));panel()}
async function boot(){if(!active||loading)return;loading=1;homeParts();pageParts();onScroll();const t=el('div','w3-load',x('load'));B.append(t);
  try{const m=await import(new URL('kyubi-world3d.js',SRC).href);if(D.fonts&&D.fonts.load)await Promise.race([D.fonts.load('600 40px Cinzel'),new Promise(r=>setTimeout(r,1500))]);
    const w=await m.createWorld({canvas,base:BASE,mobile,night:light==='night',reduced:rm(),onLabels:drawLabels,onLost:()=>fail('graphics context lost'),onSlow:()=>{if(LS.get('kyubi_world')!=='on')fail('too slow on this device')}});
    if(!active){w.stop();return}world=w;w.resize(innerWidth,bigH());await sync(true);if(!world)return;R.classList.add('w3-ready');hallSig=where().place==='hall'?JSON.stringify(view(I.find(p=>p.id===where().id)||{})):'';onScroll();w.loadFox().catch(e=>console.warn('fox:',e))}catch(e){fail(e)}finally{t.remove()}}
const probe=el('div','w3-lvh');B.append(probe);const bigH=()=>Math.max(innerHeight,mobile?probe.offsetHeight:0);
let vw=innerWidth,vh=innerHeight;addEventListener('resize',()=>{if(mobile&&innerWidth===vw&&Math.abs(innerHeight-vh)<170)return;vw=innerWidth;vh=innerHeight;if(world){world.resize(innerWidth,bigH());if(rm())world.still()}later()});
addEventListener('scroll',later,{passive:true});addEventListener('pointermove',e=>{if(world&&e.pointerType==='mouse')world.pointer(e.clientX/innerWidth*2-1,e.clientY/innerHeight*2-1)},{passive:true});
D.addEventListener('visibilitychange',()=>{if(world)D.hidden?world.stop():world.start()});
let prevPlace=where().place;addEventListener('hashchange',()=>{if(!active)return;const w=where(),h=hash(),was=prevPlace;prevPlace=w.place;if(w.place==='room'&&cur.split('|')[1]!==w.cat)page=0;if(w.place==='hall'){const p=I.find(p=>p.id===w.id);hallSig=p?JSON.stringify(view(p)):''}pageParts();sync();
  if(w.place==='village'&&was!=='village'&&(h==='top'||h==='')&&fromHome){fromHome=false;const y=homeY;setTimeout(()=>{R.style.scrollBehavior='auto';scrollTo(0,y);R.style.scrollBehavior='';onScroll()},60)}else later()});
{const v=D.getElementById('prod');if(v)new MutationObserver(()=>{const w=where();if((w.place==='room'||w.place==='hall')&&active&&!v.querySelector(':scope>.w3-page')){pageParts();later()}
  const m=D.getElementById('mainimg');if(m&&!m.dataset.w3){m.dataset.w3=1;new MutationObserver(()=>world&&world.image(m.src)).observe(m,{attributes:true,attributeFilter:['src']})}}).observe(v,{childList:true})}
if(typeof window.render==='function'){const r0=window.render;window.render=function(){const v=r0.apply(this,arguments);try{refresh();panel();syncAccount()}catch(e){console.warn('kyubi world:',e)}return v}}
let wasRm=rm();new MutationObserver(()=>{const r=rm();if(r!==wasRm){wasRm=r;world&&world.reduce(r);onScroll()}}).observe(R,{attributes:true,attributeFilter:['class']});

/* ---------- settings: lighting and world ---------- */
const sun='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/></svg>',moon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.2A8.3 8.3 0 0 1 9.8 4 8.3 8.3 0 1 0 20 14.2z"/></svg>';
const gear=el('button','hbtn w3-gear','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.5h9M17 7.5h3M4 16.5h3M11 16.5h9"/><circle cx="15" cy="7.5" r="2"/><circle cx="9" cy="16.5" r="2"/></svg>');gear.type='button';gear.setAttribute('aria-expanded','false');gear.setAttribute('aria-controls','w3-set');
const box=el('div','w3-set');box.id='w3-set';box.hidden=true;box.setAttribute('role','dialog');{const h=D.querySelector('.hact');h&&h.insertBefore(gear,D.getElementById('lang'));B.append(box)}
function panel(){gear.title=x('set');gear.setAttribute('aria-label',x('set'));box.setAttribute('aria-label',x('set'));const b=(g,v,on,h,dis)=>`<button type="button" data-${g}="${v}" aria-pressed="${on}"${dis?' disabled':''}>${h}</button>`;
  box.innerHTML=`<h4>${x('light')}</h4><div class="seg">${b('l','day',light==='day',sun+x('day'),!active)}${b('l','night',light==='night',moon+x('night'),!active)}</div><h4>${x('world')}</h4><div class="seg">${b('w','on',active,x('on'),can==='no'||failed)}${b('w','off',!active,x('off'))}</div>${can==='no'||failed?`<p>${x('no')}</p>`:''}`}
const open=o=>{box.hidden=!o;gear.setAttribute('aria-expanded',String(o));if(o){const r=gear.getBoundingClientRect(),w=box.offsetWidth;box.style.left=clamp(r.left+r.width/2-w/2,10,innerWidth-w-10)+'px';box.style.top=r.bottom+10+'px'}};
gear.onclick=()=>open(box.hidden);D.addEventListener('click',e=>{if(!box.hidden&&!box.contains(e.target)&&!gear.contains(e.target))open(false)});D.addEventListener('keydown',e=>{if(e.key==='Escape'&&!box.hidden){open(false);gear.focus()}});
box.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;e.stopPropagation();const g=b.dataset;if(g.l)setLight(g.l,true);if(g.w&&(g.w==='on')!==active){LS.set('kyubi_world',g.w);location.reload();return}const k=g.l?'l':'w',v=g.l||g.w;panel();const n=box.querySelector(`[data-${k}="${v}"]`);n&&n.focus()});
function setLight(v,mine){if(v!=='day'&&v!=='night'||v===light)return;light=v;R.dataset.light=v;LS.set('kyubi_light',v);world?world.light(v==='night'):setPoster();if(mine)saveAccount()}
/* signed-in members: the choice follows the account (kept in their own profile document) */
let acct='';async function saveAccount(){try{if(typeof db==='undefined'||!db||!ME.id||PF.light===light)return;acct=ME.id;await db.doc('profiles/'+ME.id).set({...PF,light,at:PF.at||Date.now()})}catch(e){console.info('kyubi: lighting is saved on this device only')}}
function syncAccount(){if(typeof ME==='undefined'||!ME.id){acct='';return}if(acct===ME.id||!PF||!PF.light)return;acct=ME.id;if(PF.light!==light){setLight(PF.light);panel()}}
panel();window.kyubiWorld={get on(){return active},get light(){return light},setLight:v=>{setLight(v,true);panel()},get _w(){return world}};
const ready=()=>new Promise(r=>{const t=Date.now(),f=()=>!R.classList.contains('ld')||Date.now()-t>6000?setTimeout(r,250):setTimeout(f,120);f()}); // let the loading screen finish first
const go=()=>ready().then(()=>('requestIdleCallback'in window)?requestIdleCallback(boot,{timeout:900}):setTimeout(boot,200));
if(active){homeParts();pageParts();onScroll();if(D.readyState==='complete')go();else addEventListener('load',go,{once:true})}
})();
