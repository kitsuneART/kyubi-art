/* KYUBI ART: «التعليقات», a tab of the admin panel: reviews that wait, refused ones and why, published ones, the word list and bans.
   Loaded by js/app.js only for the owner. Every action is a function of the database that checks the owner itself (backend/moderation.sql). */
(()=>{'use strict';
const adm=document.getElementById('admin');if(!isA||!db||!db.rpc||!adm||document.getElementById('tp-mod'))return;
const css=document.createElement('link');css.rel='stylesheet';css.href='css/mod.css';document.head.append(css);
const tab=document.createElement('button'),box=document.createElement('div');tab.type='button';tab.className='btn sm';tab.dataset.tab='mod';tab.innerHTML='التعليقات <b id="mdn" hidden></b>';adm.querySelector('.tabs').append(tab);
box.className='tp';box.id='tp-mod';box.dir='rtl';adm.querySelector('.abox').append(box);
const WHY={insult:'كلام مسيء','insult:hidden':'كلام مسيء مكتوب بطريقة ملتوية','insult:aimed':'إهانة موجّهة لشخص','insult:aimed:hidden':'إهانة موجّهة لشخص',threat:'تهديد','threat:hidden':'تهديد مكتوب بطريقة ملتوية','threat:aimed':'تهديد',unclear:'كلمة لها أكثر من معنى',hidden:'كلمة مخفية برموز',split:'كلمة مقسّمة بمسافات',
 code:'فيه كود (حُذف)',link:'فيه رابط (حُذف)',contact:'رقم هاتف أو بريد',noise:'حروف أو رموز بلا معنى','noise?':'قد يكون غير مفهوم',short:'قصير جداً','short?':'قصير',repeat:'تكرار مبالغ فيه','repeat?':'تكرار',again:'النص نفسه أُرسل أكثر من مرة',flood:'النص نفسه من عدة حسابات',long:'طويل جداً',owner:'قرارك'};
const LV={block:['ممنوعة دائماً','تُرفض أينما وردت'],review:['للمراجعة','تصلك للمراجعة، وتُرفض إذا وُجّهت لشخص'],context:['حسب السياق','كلمة عادية مثل اسم حيوان، تُرفض إذا وُجّهت لشخص'],allow:['مسموحة','كلمة بريئة تشبه كلمة ممنوعة']},VD={ok:['مقبول','ok'],review:['مشبوه: للمراجعة','rev'],bad:['مرفوض','bad']};
let view='pending',rows=[],words=[],bans=[],q='',seq=0;const say=(m,b)=>toast(m,b),item=id=>{const p=DR.items.find(x=>x.id===id)||I.find(x=>x.id===id);return p?p.na||p.ne:id},day=d=>new Date(d).toLocaleString('ar',{dateStyle:'medium',timeStyle:'short'});
box.innerHTML=`<p class="note">كل تعليق يُفحص في قاعدة البيانات قبل نشره. الواضح يُنشر، والمسيء يُرفض، وغير الواضح ينتظر قرارك هنا.</p>
<div class="mdv" role="group" aria-label="القسم">${[['pending','بانتظار المراجعة'],['rejected','المرفوضة'],['scan','فحص المنشور'],['words','الكلمات'],['bans','المحظورون']].map(([k,l])=>`<button type="button" data-mv="${k}" aria-pressed="${k==='pending'}">${l}<b></b></button>`).join('')}</div><div id="mdb" aria-live="polite"></div>`;
const out=box.querySelector('#mdb'),why=r=>[...new Set((r.reasons||[]).map(x=>WHY[x]||x))].map(x=>`<span class="mdw">${esc(x)}</span>`).join('')+((r.matched||[]).length?`<span class="mdw k">الكلمة: ${esc(r.matched.join('، '))}</span>`:'');
const one=r=>`<article class="mdc" data-id="${r.id||''}" data-u="${esc(r.user_id)}" data-p="${esc(r.product)}"><header><b>${esc(r.name||(NM[r.user_id]||{}).name||'—')}</b><span class="rt">${stars(r.stars)}</span><a href="#i-${esc(r.product)}" data-go>${esc(item(r.product))}</a>${r.created_at?`<time>${day(r.created_at)}</time>`:''}</header>
<p>${esc(r.body)||'<i>بدون نص</i>'}</p><div>${why(r)}</div>${r.strikes>2?`<p class="mds">تكررت الإساءة من هذا الحساب: ${+r.strikes} مرات</p>`:''}
<footer>${view==='scan'?`<button class="btn r sm" type="button" data-ma="remove">إزالة من الموقع</button>`:`<button class="btn sm" type="button" data-ma="approve">${view==='pending'?'قبول ونشر':'نشره رغم ذلك'}</button>${view==='pending'?'<button class="btn r sm" type="button" data-ma="reject">رفض</button>':''}<button class="btn sm" type="button" data-ma="delete">حذف نهائي</button>`}<button class="btn sm" type="button" data-ma="${r.banned?'unban':'ban'}">${r.banned?'إلغاء حظر الحساب':'حظر الحساب'}</button></footer></article>`;
const empty=m=>`<p class="empty">${m}</p>`;
function draw(){
 if(view==='words'){out.innerHTML=`<form class="mdf" id="mdt"><label for="mdx">جرّب الفلتر</label><textarea id="mdx" rows="2" maxlength="600" placeholder="اكتب تعليقاً لترى كيف سيُصنَّف، بدون نشره"></textarea><button class="btn sm" type="submit">افحص</button><div id="mdr" role="status"></div></form>
<form class="mdf" id="mda"><label for="mdk">أضف كلمة أو جملة</label><input id="mdk" maxlength="60" required autocomplete="off"><label for="mdl">كيف تُعامل؟</label><select id="mdl">${Object.keys(LV).map(k=>`<option value="${k}">${LV[k][0]}: ${LV[k][1]}</option>`).join('')}</select><p class="note">تكفي كتابة واحدة. الفلتر يعرف وحده تكرار الحروف والمسافات والرموز وأشكال الهمزة.</p><button class="btn r sm" type="submit">إضافة</button></form>
<label for="mdq">القائمة (${words.length})</label><input id="mdq" type="search" value="${esc(q)}" placeholder="ابحث في القائمة"><div class="mdl"></div>`;list();return}
 if(view==='bans'){out.innerHTML=bans.length?bans.map(b=>`<div class="row mdc" data-u="${esc(b.user_id)}"><span><b>${esc(b.name)}</b> <small class="note">منذ ${day(b.at)}</small></span><button class="btn sm" type="button" data-ma="unban">إلغاء الحظر</button></div>`).join(''):empty('لا يوجد حساب محظور.');return}
 out.innerHTML=rows.length?rows.map(one).join(''):empty(view==='pending'?'لا توجد تعليقات تنتظر المراجعة.':view==='rejected'?'لا توجد تعليقات مرفوضة.':'فُحصت التعليقات المنشورة، ولا يوجد ما يحتاج انتباهك.')}
function list(){const l=words.filter(w=>!q||w.word.toLowerCase().includes(q.trim().toLowerCase()));out.querySelector('.mdl').innerHTML=l.length?l.slice(0,60).map(w=>`<div class="row"><span>${esc(w.word)} <small class="note">${LV[w.level][0]}</small></span><button class="btn sm" type="button" data-md="${+w.id}" aria-label="إزالة ${esc(w.word)}">إزالة</button></div>`).join('')+(l.length>60?`<p class="note">تظهر أول 60 كلمة من ${l.length}. استخدم البحث للوصول إلى البقية.</p>`:''):empty('لا توجد كلمة مطابقة.')}
function count(n){const b=tab.querySelector('b');b.hidden=!n;b.textContent=n;box.querySelector('[data-mv=pending] b').textContent=n||''}
async function load(){const my=++seq;if(!out.children.length||out.dataset.v!==view)out.innerHTML='<p class="note" role="status">جارٍ التحميل…</p>';out.dataset.v=view;
 try{let r;if(view==='words')r=await db.rpc('mod_words');else if(view==='bans')r=await db.rpc('mod_bans');
  else if(view==='scan'){r=[];for(let i=0;i<50;i++){const s=await db.rpc('mod_scan',{p_from:i*20});if(my!==seq)return;r.push(...s.rows);if(s.n<20)break}}
  else{const s=await db.rpc('mod_list',{p_status:view});r=s.rows;if(my===seq)count(s.pending)}
  if(my!==seq)return;if(view==='words')words=r;else if(view==='bans')bans=r;else rows=r;draw()}
 catch(e){if(my===seq)out.innerHTML=e.code==='PGRST202'?empty('نظام المراجعة لم يُفعَّل في قاعدة البيانات بعد.'):`<p class="empty" role="alert">${esc(why2(e))}<br><button class="btn sm" type="button" data-mr>حاول مرة أخرى</button></p>`}}
const why2=e=>!navigator.onLine||/fetch|network/i.test(e.message||'')?'تعذّر الاتصال. تحقق من الإنترنت.':'تعذّر التنفيذ: '+(e.message||e);
const DONE={approve:'نُشر التعليق',reject:'رُفض التعليق',delete:'حُذف التعليق',remove:'أُزيل من الموقع، وبقيت نسخة في المرفوضة',ban:'حُظر الحساب من التعليق',unban:'أُلغي الحظر'};
box.addEventListener('click',async e=>{const v=e.target.closest('[data-mv]');if(v){view=v.dataset.mv;box.querySelectorAll('[data-mv]').forEach(b=>b.setAttribute('aria-pressed',String(b===v)));return load()}
 if(e.target.closest('[data-mr]'))return load();if(e.target.closest('[data-go]')){adm.classList.remove('on');return}
 const w=e.target.closest('[data-md]');if(w)return hold(w,async()=>{try{await db.rpc('mod_word_del',{p_id:+w.dataset.md});words=words.filter(x=>x.id!==+w.dataset.md);list();out.querySelector('[for=mdq]').textContent=`القائمة (${words.length})`;say('أُزيلت الكلمة')}catch(x){say(why2(x),1)}});
 const b=e.target.closest('[data-ma]');if(!b)return;const c=b.closest('.mdc'),a=b.dataset.ma;
 if(['delete','ban','remove'].includes(a)&&b.dataset.c!=='1'){b.dataset.c='1';b.textContent='متأكد؟';setTimeout(()=>{if(b.isConnected&&b.dataset.c==='1'&&!b.disabled){b.dataset.c='';b.textContent={delete:'حذف نهائي',ban:'حظر الحساب',remove:'إزالة من الموقع'}[a]}},4000);return}
 hold(b,async()=>{try{if(a==='ban'||a==='unban')await db.rpc('mod_ban',{p_user:c.dataset.u,p_on:a==='ban'});else if(a==='remove')await db.rpc('mod_remove',{p_user:c.dataset.u,p_product:c.dataset.p});else await db.rpc('mod_decide',{p_id:+c.dataset.id,p_action:a});say(DONE[a]);if(db.touch)db.touch('reviews/'+c.dataset.u);await load()}catch(x){say(why2(x),1)}})});
box.addEventListener('input',e=>{if(e.target.id==='mdq'){q=e.target.value;list()}});
box.addEventListener('submit',e=>{e.preventDefault();const b=e.target.querySelector('[type=submit]');hold(b,async()=>{try{
 if(e.target.id==='mdt'){const t=box.querySelector('#mdx').value;if(!t.trim())return;const r=await db.rpc('mod_test',{p_text:t});box.querySelector('#mdr').innerHTML=`<b class="mdy ${VD[r.verdict][1]}">${VD[r.verdict][0]}</b> ${why(r)}`}
 else{const k=box.querySelector('#mdk').value.trim(),l=box.querySelector('#mdl').value;if(!k)return;await db.rpc('mod_word_add',{p_word:k,p_level:l});say('أُضيفت: '+k);words=await db.rpc('mod_words');draw()}}catch(x){say(why2(x),1)}})});
tab.addEventListener('click',load);load();
})();
