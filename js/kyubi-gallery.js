/* KYUBI ART: small helpers of the gallery.
   1) Settings panel (header button): backdrop (calm, or the moving 3D lines) and motion (full, or reduced).
   2) 360° view: opens a product's own 3D model (.glb, added by the owner) inside its picture frame on the product page.
      The viewer (js/kyubi-viewer.js) is downloaded only when a visitor presses 360°.
   Only reads products; never changes them. */
(()=>{'use strict';
const D=document,R=D.documentElement,SRC=(D.currentScript&&D.currentScript.src)||new URL('js/kyubi-gallery.js',location.href).href;
const LS={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
try{['kyubi_world','kyubi_light'].forEach(k=>localStorage.removeItem(k))}catch(e){} // left by earlier versions of the site
const X={ar:{set:'الإعدادات',bg:'الخلفية',calm:'هادئة',d3:'ثلاثية الأبعاد',mo:'الحركة',on:'كاملة',off:'مخففة',load:'جارٍ تحميل المجسم…',err:'تعذّر فتح المجسم على هذا الجهاز.',tip:'اسحب للتدوير',shut:'عرض الصور'},
 en:{set:'Settings',bg:'Backdrop',calm:'Calm',d3:'3D lines',mo:'Motion',on:'Full',off:'Reduced',load:'Loading the model…',err:'This device could not open the model.',tip:'Drag to turn',shut:'Show images'}};
const x=k=>X[typeof lang!=='undefined'&&lang==='en'?'en':'ar'][k],reduced=()=>R.classList.contains('rm');

/* ---------- settings ---------- */
const act=D.querySelector('.hact'),gear=D.createElement('button'),box=D.createElement('div');
gear.type='button';gear.className='hbtn';gear.id='setb';gear.setAttribute('aria-expanded','false');gear.setAttribute('aria-controls','setp');
gear.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.5h9M17 7.5h3M4 16.5h3M11 16.5h9"/><circle cx="15" cy="7.5" r="2"/><circle cx="9" cy="16.5" r="2"/></svg>';
box.id='setp';box.hidden=true;box.setAttribute('role','dialog');act&&act.insertBefore(gear,D.getElementById('lang'));D.body.append(box);
const seg=(k,l)=>`<div class="seg">${l.map(([v,n,on])=>`<button type="button" data-${k}="${v}" aria-pressed="${on}">${n}</button>`).join('')}</div>`;
function panel(){gear.title=x('set');gear.setAttribute('aria-label',x('set'));box.setAttribute('aria-label',x('set'));const w=LS.get('kyubi_bg')==='3d';
  box.innerHTML=`<h4>${x('bg')}</h4>${seg('bg',[['calm',x('calm'),!w],['3d',x('d3'),w]])}<h4>${x('mo')}</h4>${seg('mo',[['full',x('on'),!reduced()],['reduce',x('off'),reduced()]])}`}
function place(){const r=gear.getBoundingClientRect(),w=box.offsetWidth;box.style.top=r.bottom+10+'px';box.style.left=Math.max(10,Math.min(innerWidth-w-10,r.left+r.width/2-w/2))+'px'}
const open=on=>{box.hidden=!on;gear.setAttribute('aria-expanded',String(on));if(on){panel();place()}};
gear.onclick=()=>open(box.hidden);addEventListener('resize',()=>{if(!box.hidden)place()});
D.addEventListener('keydown',e=>{if(e.key==='Escape'&&!box.hidden){open(false);gear.focus()}});
D.addEventListener('click',e=>{if(!box.hidden&&!e.target.closest('#setp,#setb,#mot'))open(false)});
box.addEventListener('click',e=>{e.stopPropagation();const b=e.target.closest('button');if(!b)return;
  if(b.dataset.bg&&(LS.get('kyubi_bg')==='3d')!==(b.dataset.bg==='3d')){LS.set('kyubi_bg',b.dataset.bg);location.reload();return}
  if(b.dataset.mo&&(b.dataset.mo==='reduce')!==reduced()){const m=D.getElementById('mot');m&&m.click();panel()}});

/* ---------- 360° ---------- */
let close=null,seq=0;
const note=(b,t)=>{let n=b.querySelector('.v3n');if(!t){n&&n.remove();return}if(!n){n=D.createElement('span');n.className='v3n';b.append(n)}n.textContent=t};
function stop(){seq++;if(close){close();close=null}const b=D.getElementById('stagebox');if(b){b.classList.remove('is3');note(b,'')}const v=D.querySelector('.v3b');if(v){v.classList.remove('on');v.textContent='360°'}}
async function start(btn){const b=D.getElementById('stagebox'),p=I.find(i=>String(i.id)===btn.dataset.v3),url=p&&gu(p.glb);if(!b||!url)return;stop();const my=seq;b.classList.add('is3');btn.classList.add('on');btn.textContent=x('shut');note(b,x('load'));
  try{const m=await import(new URL('kyubi-viewer.js',SRC).href);if(my!==seq)return;const c=await m.openModel({box:b,url,reduced:reduced(),red:getComputedStyle(R).getPropertyValue('--red').trim()||'#c1121f',onLost:()=>{close=null;stop()}});if(my!==seq||!b.isConnected){c();return}close=c;note(b,x('tip'))}
  catch(e){if(my===seq){stop();note(b,x('err'));setTimeout(()=>note(b,''),4000)}}}
D.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-v3]');if(b)b.classList.contains('on')?stop():start(b)});
D.addEventListener('kyubi:image',stop);addEventListener('hashchange',stop);

if(typeof window.render==='function'){const r0=window.render;window.render=function(){const v=r0.apply(this,arguments);panel();const b=D.getElementById('stagebox');if(close&&!(b&&b.querySelector('.v3')))stop();return v}}
panel();
})();
