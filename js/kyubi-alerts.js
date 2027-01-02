/* KYUBI ART: «نبّهني عند التوفر», for a work that is out of stock, and the notifications of the account (page #profile).
   Requests and notifications live in the database, which checks the stock and sends by itself when the owner publishes a work
   that is back (backend/stock-alerts.sql). Here: the button, the count on the account button, and the list.
   Loaded before js/app.js, which draws the pages. The owner's tab: js/kyubi-alerts-admin.js. */
const KAlert=(()=>{'use strict';
const D=document,E=i=>D.getElementById(i),KEY='kyubi_nf';
const X={ar:{ask:'نبّهني عند التوفر',hint:'يصلك إشعار داخل حسابك في الموقع عندما يتوفر من جديد.',hint0:'سجّل الدخول بحساب Google، ونحفظ طلبك مباشرة. يصلك الإشعار داخل حسابك في الموقع.',
  on:'طلبك مسجّل. سيصلك إشعار داخل حسابك عندما يتوفر.',off:'إلغاء التنبيه',ok:'سُجّل طلبك. سننبّهك عند التوفر',had:'طلبك مسجّل من قبل',gone:'أُلغي التنبيه',
  c_in:'هذا العمل متوفر الآن. حدّث الصفحة لتطلبه.',c_gone:'هذا العمل لم يعد معروضاً.',c_off:'التنبيهات متوقفة حالياً.',c_limit:'وصلت إلى الحد الأقصى من التنبيهات. ألغِ بعضها من حسابك.',
  ttl:'الإشعارات',back:'عاد للتوفر',none:'لا توجد إشعارات بعد.',all:'تعليم الكل كمقروء',fresh:'جديد',wait:'تنتظر توفّرها',old:'عمل لم يعد معروضاً',err:'تعذّر تحميل الإشعارات.',ld:'جارٍ التحميل…',n:'إشعارات جديدة: {n}'},
 en:{ask:'Notify me when available',hint:'You get a notification in your account on this site when it is back.',hint0:'Sign in with Google and we save your request at once. The notification comes to your account on this site.',
  on:'You are on the list. We will notify you in your account when it is back.',off:'Cancel notification',ok:'Saved. We will notify you when it is back',had:'You are already on the list',gone:'Notification cancelled',
  c_in:'This work is available now. Refresh the page to order it.',c_gone:'This work is no longer shown.',c_off:'Notifications are paused at the moment.',c_limit:'You reached the limit of notifications. Cancel some in your account.',
  ttl:'Notifications',back:'Back in stock',none:'No notifications yet.',all:'Mark all as read',fresh:'New',wait:'Waiting for',old:'A work that is no longer shown',err:'The notifications could not be loaded.',ld:'Loading…',n:'New notifications: {n}'}};
const t=k=>X[lang==='en'?'en':'ar'][k],BELL='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 2h-15zM10 21h4"/></svg>';
let sw=true,data=null,bad=false,no=false,seq=0,at=0; // sw: the owner's switch. data: this account's requests and notifications. no: the database does not have the feature
const can=()=>!!(db&&db.rpc)&&!no,waits=id=>!!data&&data.wait.includes(id);

/* the product page: nothing at all unless the work is out of stock */
function inner(id){const on=waits(id);if(!can()||!sw&&!on||ME.id&&!data&&!bad)return'';
  return on?`<p class="nfo"><i aria-hidden="true">✓</i><span>${t('on')}</span></p><button class="btn" type="button" data-nx="${esc(id)}">${t('off')}</button>`
   :`<button class="btn r" type="button" data-nf="${esc(id)}">${BELL}<span>${t('ask')}</span></button><p class="note">${t(ME.id?'hint':'hint0')}</p>`}
const box=p=>stk(p)==='out'&&p.show!==false&&!BK?`<div class="nfw" id="nfw" data-p="${esc(p.id)}">${inner(p.id)}</div>`:'';

/* the account page */
const day=d=>new Date(d).toLocaleDateString(lang==='en'?'en':'ar',{dateStyle:'medium'}),pic=p=>p&&pic0(p)?`<img src="${pic0(p)}" alt="" loading="lazy">`:'<span class="nfi">'+BELL+'</span>';
function list(){if(!data)return`<h3>${t('ttl')}</h3><p class="note" role="status">${bad?t('err'):t('ld')}</p>`;
  const by=id=>I.find(p=>p.id===id);
  return`<div class="nfh"><h3>${t('ttl')}${data.new?` <b>${data.new}</b>`:''}</h3>${data.new?`<button class="btn sm" type="button" data-nall>${t('all')}</button>`:''}</div>${data.list.map(n=>{const p=by(n.product);
    return`<a class="nfn${n.read?'':' un'}" href="#i-${esc(n.product)}" data-nr="${+n.id}">${pic(p)}<span><b>${esc(p?nm(p):L(n.na,n.ne)||t('old'))}</b><small>${t('back')} · <bdi>${day(n.at)}</bdi></small></span>${n.read?'':`<em>${t('fresh')}</em>`}</a>`}).join('')||`<p class="note">${t('none')}</p>`}${data.wait.length?`<h4>${t('wait')}</h4>${data.wait.map(id=>{const p=by(id);
    return`<div class="nfn">${pic(p)}<span><b>${p?`<a href="#i-${esc(id)}">${esc(nm(p))}</a>`:t('old')}</b></span><button class="btn sm" type="button" data-nx="${esc(id)}">${t('off')}</button></div>`}).join('')}`:''}`}
const center=()=>can()?`<div class="nfc" id="nfc" role="region" aria-label="${t('ttl')}">${list()}</div>`:'';

/* only these places are drawn again, so a name being typed in the account page or a review stays */
function draw(){const w=E('nfw'),c=E('nfc'),b=E('pb'),n=data?data.new:0;if(w)w.innerHTML=inner(w.dataset.p);if(c)c.innerHTML=list();
  if(n){b.dataset.n=n>9?'9+':n;b.setAttribute('aria-description',t('n').replace('{n}',n))}else{delete b.dataset.n;b.removeAttribute('aria-description')}}
async function load(){if(!can()||!ME.id)return;const my=++seq;at=Date.now();
  try{const r=await db.rpc('my_alerts');if(my!==seq)return;data=r;bad=false}catch(e){if(my!==seq)return;bad=true;if(e.code==='PGRST202')no=true}
  draw();const k=data&&kept();if(k)set(k,true)}
/* asked while signed out: kept during the sign-in with Google, then saved */
function kept(){try{const[id,ms]=(sessionStorage.getItem(KEY)||'').split('|');sessionStorage.removeItem(KEY);return id&&Date.now()-ms<6e5&&!waits(id)?id:''}catch(e){return''}}
async function set(id,on){const r=await db.rpc('stock_alert',{p_product:id,p_on:on}).catch(x=>{toast(why(x),1)});if(!r)return;
  if(r.status==='rejected')toast(t('c_'+r.code)||T[lang].saveE,1);else{seq++;data=data||{wait:[],list:[],new:0};data.wait=data.wait.filter(x=>x!==id);if(on)data.wait.unshift(id);toast(t(!on?'gone':r.new?'ok':'had'));okEv()}
  draw()}

D.addEventListener('click',async e=>{const g=e.target.closest&&e.target.closest('[data-nf],[data-nx],[data-nr],[data-nall]');if(!g||!can())return;const d=g.dataset;
  if(d.nr){const n=data.list.find(x=>x.id===+d.nr);if(n&&!n.read){n.read=true;data.new=Math.max(0,data.new-1);draw();db.rpc('alerts_seen',{p_id:n.id}).catch(()=>{})}return} // the link itself opens the work
  const back=()=>{const w=E('nfw'),b=w&&w.querySelector('button');if(b)b.focus({preventScroll:true})};
  if('nall'in d)return hold(g,async()=>{try{await db.rpc('alerts_seen');data.list.forEach(n=>n.read=true);data.new=0;draw()}catch(x){toast(why(x),1)}});
  if(d.nx)return hold(g,async()=>{const p=!!g.closest('#nfw');await set(d.nx,false);if(p)back()});
  if(ME.id)return hold(g,async()=>{await set(d.nf,true);back()});
  if(!U||!U.signIn)return toast(T[lang].signin,1);
  hold(g,async()=>{try{sessionStorage.setItem(KEY,d.nf+'|'+Date.now())}catch(x){}try{await U.signIn()}catch(x){try{sessionStorage.removeItem(KEY)}catch(y){}toast(why(x),1)}})});
D.addEventListener('visibilitychange',()=>{if(!D.hidden&&Date.now()-at>6e4)load()});
/* start: called once by js/app.js when the database is ready. live: after every publish, which is when notifications are sent */
const start=()=>{if(can())db.doc('pub/alerts').onSnapshot(s=>{sw=!(s.exists&&s.data().on===false);draw()},()=>{})};
return{box,center,start,live:load,draw};
})();
