/* KYUBI ART: «التنبيهات», a tab of the admin panel: how many people wait for each work, what was sent, clearing requests, and the switch.
   Loaded by js/app.js only for the owner. The database checks the owner itself (backend/stock-alerts.sql). Looks: css/mod.css and css/alerts.css. */
(()=>{'use strict';
const adm=document.getElementById('admin');if(!isA||!db||!db.rpc||!adm||document.getElementById('tp-alr'))return;
if(!document.querySelector('link[href="css/mod.css"]')){const c=document.createElement('link');c.rel='stylesheet';c.href='css/mod.css';document.head.append(c)}
const tab=document.createElement('button'),box=document.createElement('div');tab.type='button';tab.className='btn sm';tab.dataset.tab='alr';tab.innerHTML='التنبيهات <b hidden></b>';adm.querySelector('.tabs').append(tab);
box.className='tp';box.id='tp-alr';box.dir='rtl';adm.querySelector('.abox').append(box);
let A=null,who={},seq=0;const day=d=>new Date(d).toLocaleString('ar',{dateStyle:'medium',timeStyle:'short'}),live=()=>(LV&&LV.items)||[],of=id=>live().find(p=>p.id===id)||DR.items.find(p=>p.id===id),name=id=>{const p=of(id);return p?p.na||p.ne:'عمل محذوف'};
const say=e=>!navigator.onLine||/fetch|network/i.test(e.message||'')?'تعذّر الاتصال. تحقق من الإنترنت.':'تعذّر التنفيذ: '+(e.message||e);
const row=id=>{const n=A.wait[id]||0,p=of(id),l=who[id],s=A.sent_by[id]||0;return`<article class="mdc" data-id="${esc(id)}"><header><b><bdi>${esc(name(id))}</bdi></b><span class="mdw${n?' k':''}">${n?'ينتظرون: '+n:'لا أحد ينتظر'}</span>${s?`<span class="mdw">أُرسل سابقاً: ${s}</span>`:''}</header>
${l?`<div class="alw">${l.map(u=>`<div class="row"><span><bdi>${esc(u.name)}</bdi> <small class="note"><bdi>${day(u.at)}</bdi></small></span><button class="btn sm" type="button" data-al="one" data-u="${esc(u.user_id)}">حذف</button></div>`).join('')}</div>`:''}
<footer>${p&&DR.items.includes(DR.items.find(x=>x.id===id))?'<button class="btn sm" type="button" data-al="edit">تعديل المخزون</button>':''}${n?`<button class="btn sm" type="button" data-al="who" aria-expanded="${!!l}">${l?'إخفاء الأسماء':'من ينتظر؟'}</button><button class="btn r sm" type="button" data-al="all">حذف كل الطلبات</button>`:''}</footer></article>`};
function draw(){const out=live().filter(p=>stk(p)==='out').map(p=>p.id),ids=[...new Set([...Object.keys(A.wait),...out])].sort((a,b)=>(A.wait[b]||0)-(A.wait[a]||0)),n=Object.values(A.wait).reduce((a,b)=>a+b,0),b=tab.querySelector('b');b.hidden=!n;b.textContent=n;
 box.innerHTML=`<p class="note">عندما تنشر عملاً نفد بكمية جديدة، يصل إشعار لكل من ينتظره داخل حسابه في الموقع، مرة واحدة فقط.</p>
<label class="als"><input type="checkbox" id="alon" ${A.on?'checked':''}> <span>ميزة التنبيهات مفعّلة<small>عند إيقافها يختفي الزر ولا يُرسل شيء. الطلبات المسجلة تبقى، وتُرسل لما توفّر منها عند إعادة التفعيل.</small></span></label>
<div class="alk"><p><b>${n}</b>طلبات تنتظر</p><p><b>${A.people}</b>أشخاص ينتظرون</p><p><b>${A.sent}</b>تنبيهات أُرسلت</p></div>
<h3>الأعمال غير المتوفرة</h3>${ids.map(row).join('')||'<p class="empty">كل الأعمال متوفرة، ولا توجد طلبات.</p>'}
<h3>آخر ما أُرسل</h3>${A.log.map(l=>`<div class="row"><span><b>${esc(of(l.product)?name(l.product):l.name||'عمل محذوف')}</b> <small class="note"><bdi>${day(l.at)}</bdi></small></span><span class="mdw">${+l.sent} تنبيه</span></div>`).join('')||'<p class="note">لم يُرسل شيء بعد.</p>'}`}
async function load(){const my=++seq;if(!A)box.innerHTML='<p class="note" role="status">جارٍ التحميل…</p>';
 try{const r=await db.rpc('alerts_admin');if(my!==seq)return;A=r;for(const id in who)if(!A.wait[id])delete who[id];draw()}
 catch(e){if(my===seq)box.innerHTML=e.code==='PGRST202'?'<p class="empty">نظام التنبيهات لم يُفعَّل في قاعدة البيانات بعد.</p>':`<p class="empty" role="alert">${esc(say(e))}<br><button class="btn sm" type="button" data-al="again">حاول مرة أخرى</button></p>`}}
box.addEventListener('change',e=>{const c=e.target;if(c.id!=='alon')return;const on=c.checked;c.disabled=true;
 db.doc('pub/alerts').set({on}).then(()=>{toast(on?'فُعّلت التنبيهات':'أُوقفت التنبيهات');return load()},x=>{c.checked=!on;toast(say(x),1)}).finally(()=>{c.disabled=false})});
box.addEventListener('click',e=>{const b=e.target.closest('[data-al]');if(!b)return;const a=b.dataset.al,c=b.closest('.mdc'),id=c&&c.dataset.id;if(a==='again')return load();
 if(a==='edit'){adm.querySelector('[data-tab=i]').click();ed(id);document.getElementById('pqty').focus({preventScroll:false});return}
 if(a==='who'&&who[id]){delete who[id];return draw()}
 if(a!=='who'&&b.dataset.c!=='1'){const w=b.textContent;b.dataset.c='1';b.textContent='متأكد؟';setTimeout(()=>{if(b.isConnected&&!b.disabled){b.dataset.c='';b.textContent=w}},4000);return}
 hold(b,async()=>{try{if(a!=='who'){await db.rpc('alerts_clear',{p_product:id,p_user:a==='one'?b.dataset.u:null});toast(a==='one'?'حُذف الطلب':'حُذفت الطلبات')}
  if(a==='who'||a==='one')who[id]=await db.rpc('alerts_who',{p_product:id});if(a==='who')draw();else await load()}catch(x){toast(say(x),1)}})});
tab.addEventListener('click',load);db.doc('pub/live').onSnapshot(load,()=>{});
})();
