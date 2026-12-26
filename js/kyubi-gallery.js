/* KYUBI ART: settings panel (header button): backdrop (calm, or the moving 3D lines), motion (full, or reduced) and sounds (off, or on: js/kyubi-sound.js). */
(()=>{'use strict';
const D=document,R=D.documentElement;
const LS={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
try{['kyubi_world','kyubi_light'].forEach(k=>localStorage.removeItem(k))}catch(e){} // left by earlier versions of the site
const X={ar:{set:'الإعدادات',bg:'الخلفية',calm:'هادئة',d3:'ثلاثية الأبعاد',mo:'الحركة',on:'كاملة',off:'مخففة',sn:'الأصوات',s1:'مفعّلة',s0:'معطّلة'},
 en:{set:'Settings',bg:'Backdrop',calm:'Calm',d3:'3D lines',mo:'Motion',on:'Full',off:'Reduced',sn:'Sounds',s1:'On',s0:'Off'}};
const x=k=>X[typeof lang!=='undefined'&&lang==='en'?'en':'ar'][k],reduced=()=>R.classList.contains('rm');

/* ---------- settings ---------- */
const act=D.querySelector('.hact'),gear=D.createElement('button'),box=D.createElement('div');
gear.type='button';gear.className='hbtn';gear.id='setb';gear.setAttribute('aria-expanded','false');gear.setAttribute('aria-controls','setp');
gear.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.5h9M17 7.5h3M4 16.5h3M11 16.5h9"/><circle cx="15" cy="7.5" r="2"/><circle cx="9" cy="16.5" r="2"/></svg>';
box.id='setp';box.hidden=true;box.setAttribute('role','dialog');act&&act.insertBefore(gear,D.getElementById('lang'));D.body.append(box);
const seg=(k,l)=>`<div class="seg">${l.map(([v,n,on])=>`<button type="button" data-${k}="${v}" aria-pressed="${on}">${n}</button>`).join('')}</div>`;
function panel(){gear.title=x('set');gear.setAttribute('aria-label',x('set'));box.setAttribute('aria-label',x('set'));const w=LS.get('kyubi_bg')==='3d';
  box.innerHTML=`<h4>${x('bg')}</h4>${seg('bg',[['calm',x('calm'),!w],['3d',x('d3'),w]])}<h4>${x('mo')}</h4>${seg('mo',[['full',x('on'),!reduced()],['reduce',x('off'),reduced()]])}<h4>${x('sn')}</h4>${seg('sn',[['on',x('s1'),KSound.on],['off',x('s0'),!KSound.on]])}`}
function place(){const r=gear.getBoundingClientRect(),w=box.offsetWidth;box.style.top=r.bottom+10+'px';box.style.left=Math.max(10,Math.min(innerWidth-w-10,r.left+r.width/2-w/2))+'px'}
const open=on=>{box.hidden=!on;gear.setAttribute('aria-expanded',String(on));if(on){panel();place()}};
gear.onclick=()=>open(box.hidden);addEventListener('resize',()=>{if(!box.hidden)place()});
D.addEventListener('keydown',e=>{if(e.key==='Escape'&&!box.hidden){open(false);gear.focus()}});
D.addEventListener('click',e=>{if(!box.hidden&&!e.target.closest('#setp,#setb,#mot'))open(false)});
box.addEventListener('click',e=>{e.stopPropagation();const b=e.target.closest('button');if(!b)return;
  if(b.dataset.bg&&(LS.get('kyubi_bg')==='3d')!==(b.dataset.bg==='3d')){LS.set('kyubi_bg',b.dataset.bg);location.reload();return}
  if(b.dataset.mo&&(b.dataset.mo==='reduce')!==reduced()){const m=D.getElementById('mot');m&&m.click();panel()}
  if(b.dataset.sn&&(b.dataset.sn==='on')!==KSound.on){KSound.set(b.dataset.sn==='on');panel()}});

if(typeof window.render==='function'){const r0=window.render;window.render=function(){const v=r0.apply(this,arguments);panel();return v}}
panel();
})();
