/* KYUBI ART: «Artwork of the Month», a tab of the admin panel. Loaded by js/app.js only for the owner. Saving writes one document, pub/aotm;
   the database refuses it from any other account. The products are only read. Looks: css/month.css (the preview is the real section). */
(()=>{'use strict';
const adm=document.getElementById('admin');if(!isA||!db||!adm||document.getElementById('tp-mon'))return;
const tab=document.createElement('button'),box=document.createElement('div');tab.type='button';tab.className='btn sm';tab.dataset.tab='mon';tab.textContent='Artwork of the Month';adm.querySelector('.tabs').append(tab);
box.className='tp';box.id='tp-mon';box.dir='rtl';adm.querySelector('.abox').append(box);
box.innerHTML=`<h3>عمل الشهر</h3><p class="note">عمل واحد يُعرض في الصفحة الرئيسية. اختياره لا يغيّر سعر المنتج ولا توفّره ولا صوره.</p><p class="amst" id="amst" role="status"></p>
<h4 id="amoL">العرض على الموقع</h4><div class="seg" role="group" aria-labelledby="amoL"><button type="button" data-mo="1">مفعّل</button><button type="button" data-mo="0">متوقف</button></div>
<h4 id="ampL">1. اختر العمل</h4><input id="amq" type="search" placeholder="ابحث باسم العمل" aria-label="ابحث باسم العمل" autocomplete="off"><div class="amg" id="amg" role="group" aria-labelledby="ampL"></div>
<div id="amiB"><h4 id="amiL">2. اختر الصورة</h4><div class="ami" id="ami" role="group" aria-labelledby="amiL"></div></div>
<h4>3. النص</h4><div class="two"><div><label for="amta">عنوان العرض (عربي)</label><input id="amta" maxlength="80"></div><div><label for="amte">عنوان العرض (إنجليزي)</label><input id="amte" maxlength="80" dir="ltr"></div>
<div><label for="amda">وصف قصير، اختياري (عربي)</label><textarea id="amda" rows="3" maxlength="260"></textarea></div><div><label for="amde">وصف قصير، اختياري (إنجليزي)</label><textarea id="amde" rows="3" maxlength="260" dir="ltr"></textarea></div></div><p class="note">إذا تركت العنوان فارغاً يظهر اسم العمل.</p>
<h4>4. المدة</h4><div class="two"><div><label for="amfr">البداية</label><input id="amfr" type="datetime-local"></div><div><label for="amto">النهاية</label><input id="amto" type="datetime-local"></div></div>
<p class="note">بداية فارغة: يبدأ فور الحفظ. نهاية فارغة: يبقى حتى توقفه. <button class="btn sm" type="button" id="amend">حتى نهاية الشهر</button></p>
<h4>المعاينة</h4><div class="amv amc" id="amv"></div><button class="btn sm" type="button" id="amfull">معاينة على الصفحة الرئيسية</button>
<div class="ambar"><button type="button" class="btn r sm" id="amsave">حفظ وتطبيق على الموقع</button><button type="button" class="btn sm" id="amundo">تراجع</button><span class="note" id="ammsg" role="status"></span></div>`;
const $q=s=>box.querySelector(s),TX=['ta','te','da','de'],F={from:$q('#amfr'),to:$q('#amto')},NEW={...KMonth.clean(null),on:true};
let saved={...NEW},c={...NEW},has=false,busy=false,msg='',bad=false,timer=0;
const live=()=>((LV&&LV.items)||[]).filter(p=>p.show!==false),same=()=>JSON.stringify({...c,ar:0})===JSON.stringify({...saved,ar:0})&&!F.from.validity.badInput&&!F.to.validity.badInput;
const loc=x=>{if(!x)return'';const d=new Date(x);return new Date(x-d.getTimezoneOffset()*6e4).toISOString().slice(0,16)},day=x=>new Date(x).toLocaleString('ar-u-nu-latn',{day:'numeric',month:'long',hour:'numeric',minute:'2-digit'}),nameOf=p=>p.na||p.ne||'بدون اسم';
function stat(){const z=has?KMonth.state(saved,live()):'',p=KMonth.work(saved,live()),n=p?`«${nameOf(p)}»`:'';$q('#amst').className='amst'+(z==='on'?' ok':z==='gone'?' no':'');
  $q('#amst').textContent=({'':'لا يوجد عمل مختار. القسم مخفي عن الزوار.',off:`العرض متوقف ${n}. القسم مخفي عن الزوار.`,gone:'العمل المختار لم يعد منشوراً. القسم مخفي حتى تختار غيره.',soon:`مجدول: ${n} يبدأ ${day(saved.from)}.`,end:`انتهى عرض ${n} في ${day(saved.to)}. القسم مخفي عن الزوار.`,on:`معروض الآن: ${n}${saved.to?' حتى '+day(saved.to):''}.`})[z]}
function grid(){const q=$q('#amq').value.trim().toLowerCase(),a=live(),l=a.filter(p=>!q||(p.na+' '+p.ne).toLowerCase().includes(q));$q('#amq').hidden=a.length<9;
  $q('#amg').innerHTML=l.map(p=>`<button type="button" data-mp="${esc(p.id)}" aria-pressed="${p.id===c.id}">${pic0(p)?`<img src="${pic0(p)}" alt="" loading="lazy">`:'<i>KYUBI</i>'}<span>${esc(nameOf(p))}</span></button>`).join('')||`<p class="note">${a.length?'لا توجد نتيجة.':'لا توجد أعمال منشورة. انشر عملاً أولاً.'}</p>`}
function pics(){const p=KMonth.work(c,live()),l=p?(p.imgs||[]).filter(su):[],on=p?KMonth.photo(c,p):'';$q('#amiB').hidden=!l.length;$q('#ami').innerHTML=l.map((u,i)=>`<button type="button" data-mi="${i}" aria-pressed="${u===on}" aria-label="${i?'صورة '+(i+1):'الصورة الرئيسية'}"><img src="${sml(p,u)}" alt="" loading="lazy">${i?'':'<b>الرئيسية</b>'}</button>`).join('')}
function view(){const p=KMonth.work(c,live()),v=$q('#amv'),h=p?KMonth.html(c,p):'<p class="note">اختر عملاً لترى شكل العرض هنا.</p>';v.innerHTML=h;$q('#amfull').disabled=!p}
function bar(){box.querySelectorAll('[data-mo]').forEach(b=>b.setAttribute('aria-pressed',String((b.dataset.mo==='1')===c.on)));const d=!same();$q('#amsave').disabled=busy||!d;$q('#amundo').disabled=busy||!d;
  const m=$q('#ammsg');m.textContent=busy?'جارٍ الحفظ…':msg||(d&&c.id?'● تغييرات لم تُحفظ بعد':'');m.className='note'+(bad?' bad':d?' dirty':'')}
function fill(){TX.forEach(k=>$q('#am'+k).value=c[k]);F.from.value=loc(c.from);F.to.value=loc(c.to);all()}
function all(){grid();pics();view();stat();bar()}
const touch=()=>{msg='';bad=false;box.querySelectorAll('[aria-invalid]').forEach(e=>e.removeAttribute('aria-invalid'));view();bar()};
function wrong(){const n=KOffer.now();
  if(!KMonth.work(c,live()))return[$q('#amg button')||$q('#amg'),c.on?'اختر العمل الذي تريد عرضه.':'اختر عملاً أولاً.'];
  for(const k in F)if(F[k].validity.badInput)return[F[k],'أكمل التاريخ والوقت، أو امسح الخانة.'];
  if(c.to&&c.to<=c.from)return[F.to,'وقت النهاية يجب أن يكون بعد وقت البداية.'];
  if(c.on&&c.to&&c.to<=n)return[F.to,'وقت النهاية مضى. اختر وقتاً قادماً، أو أوقف العرض.'];return null}
const ratio=u=>new Promise(r=>{const i=new Image();i.onload=()=>r(i.naturalWidth/i.naturalHeight||0);i.onerror=()=>r(0);setTimeout(()=>r(0),8000);i.src=u});
async function save(){const w=wrong();if(w){msg=w[1];bad=true;if(w[0].matches('input'))w[0].setAttribute('aria-invalid','true');w[0].focus();return bar()}
  busy=true;msg='';bad=false;bar();const p=KMonth.work(c,live()),u=KMonth.photo(c,p),d=KMonth.clean({...c,ar:u?+(await ratio(sml(p,u))).toFixed(4):0});
  try{await db.doc('pub/aotm').set({...d,at:Date.now()});saved=d;c={...d};has=true;const z=KMonth.state(d,live());msg=z==='on'?'✓ حُفظ، وهو معروض الآن على الموقع':z==='soon'?'✓ حُفظ، ويظهر في موعده':'✓ حُفظ، والعرض متوقف';okEv()}
  catch(x){bad=true;msg='لم يُحفظ: '+(x.message||x.code||x)}busy=false;fill()}
/* the real home page with the unsaved choice, seen only here */
function full(){const b=document.createElement('div');b.id='ambk';b.dir='rtl';b.innerHTML='<span>معاينة عمل الشهر (لا يراها الزوار)</span> <button class="btn r sm" type="button">رجوع إلى اللوحة</button>';document.body.append(b);
  adm.classList.remove('on');KMonth.show({...c});const go=()=>document.getElementById('aotm').scrollIntoView({behavior:'instant',block:'start'});
  const end=()=>{removeEventListener('hashchange',leave);b.remove();KMonth.show(null)},leave=()=>{if(document.body.classList.contains('pp'))end()};
  if(document.body.classList.contains('pp')||location.hash==='#admin')location.hash='top';setTimeout(()=>{go();addEventListener('hashchange',leave)},350);
  b.querySelector('button').onclick=()=>{end();adm.classList.add('on');$q('#amfull').focus()}}
box.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled||busy){if(e.target.closest('.amv a'))e.preventDefault();return}const d=b.dataset;
  if(d.mo){c.on=d.mo==='1';touch()}
  else if(d.mp){if(c.id!==d.mp){c.id=d.mp;c.img='';c.ar=0}touch();box.querySelectorAll('[data-mp]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));pics()}
  else if(d.mi){const p=KMonth.work(c,live());c.img=+d.mi?(p.imgs||[]).filter(su)[+d.mi]:'';c.ar=0;touch();box.querySelectorAll('[data-mi]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)))}
  else if(b.id==='amend'){const n=new Date(Math.max(c.from,KOffer.now()));c.to=new Date(n.getFullYear(),n.getMonth()+1,0,23,59).getTime();F.to.value=loc(c.to);touch()}
  else if(b.id==='amfull')full();else if(b.id==='amundo'){c={...saved};msg='';bad=false;fill()}else if(b.id==='amsave')save()});
box.addEventListener('input',e=>{const t=e.target;if(t.id==='amq')return grid();const k=t.id.slice(2);if(TX.includes(k)){c[k]=t.value;touch()}});
for(const k in F)F[k].addEventListener('input',()=>{c[k]=F[k].value?new Date(F[k].value).getTime():0;touch()});
tab.addEventListener('click',()=>{all();clearInterval(timer);timer=setInterval(()=>box.classList.contains('on')?stat():clearInterval(timer),15000)});
/* saved from another device: follow it, unless something is being changed here. New products: only the choices are drawn again */
db.doc('pub/aotm').onSnapshot(s=>{const clear=same();has=s.exists;saved=s.exists?KMonth.clean(s.data()):{...NEW};if(clear&&!busy){c={...saved};fill()}else{stat();bar()}},()=>{});
db.doc('pub/live').onSnapshot(()=>{setTimeout(all)},()=>{});
fill();
})();
