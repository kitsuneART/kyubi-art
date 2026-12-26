/* KYUBI ART: Sound Studio, a tab of the admin panel. Loaded by js/app.js only after the server confirmed the owner, so visitors
   never download it. Saving writes one document, pub/sound; the database refuses it from any other account. */
(()=>{'use strict';
const adm=document.getElementById('admin');if(!isA||!db||!adm||document.getElementById('tp-snd'))return;
const NAMES={soft:['Soft Click','نقرة ناعمة'],glass:['Glass Touch','لمسة زجاج'],digital:['Digital','نقرة رقمية'],mechanical:['Mechanical','مفتاح ميكانيكي'],futuristic:['Futuristic','وميض مستقبلي'],
 screen:['Sliding Screen','باب ياباني منزلق'],drop:['Water Drop','قطرة ماء'],koto:['Koto','وتر كوتو ياباني'],silk:['Silk','مرور حرير'],wind:['Night Wind','نسمة ليلية'],warp:['Warp','انزلاق مستقبلي'],blade:['Katana','سيف يُسحب من غمده'],
 bells:['Temple Bells','جرسان هادئان'],crystal:['Crystal','ثلاث نغمات صافية'],signal:['Signal','نغمتان رقميتان'],gong:['Gong','جونغ برونزي'],none:['Silent','بدون صوت']};
const KIND={click:['الأزرار','عند الضغط على أي زر',['soft','glass','digital','mechanical','futuristic']],open:['القوائم والنوافذ','القائمة، البحث، الإعدادات، تكبير الصورة',['screen','drop','koto']],
 page:['الانتقال بين الصفحات','المعرض، التصنيفات، الرجوع',['silk','wind','warp','blade']],item:['فتح منتج','عند فتح تفاصيل قطعة',['silk','wind','warp','blade']],ok:['نجاح العملية','بعد حفظ المفضلة أو التقييم أو الإعدادات',['bells','crystal','signal','gong']]};
const css=document.createElement('link');css.rel='stylesheet';css.href='css/studio.css';document.head.append(css);
const tab=document.createElement('button'),box=document.createElement('div');tab.type='button';tab.className='btn sm';tab.dataset.tab='snd';tab.textContent='Sound Studio ♪';adm.querySelector('.tabs').append(tab);
box.className='tp';box.id='tp-snd';box.dir='rtl';box.dataset.quiet='';adm.querySelector('.abox').append(box);
let saved=KSound.cfg,c=KSound.cfg,kind='click',busy=false,msg='',bad=false,stop=0;
const same=()=>JSON.stringify(c)===JSON.stringify(saved),PLAY='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.500-6.500z"/></svg>';
box.innerHTML=`<div class="sth"><p class="en stk">KYUBI ART</p><h3 class="en">Sound Studio</h3><p class="note">اختياراتك هنا تُطبَّق على الموقع لجميع الزوار بعد الحفظ. لا يرى الزوار هذه الصفحة ولا يستطيعون تغيير الأصوات.</p></div>
<div class="stm"><div><h4 id="sto">أصوات الموقع</h4><div class="seg" role="group" aria-labelledby="sto"><button type="button" data-so="1">مفعّلة</button><button type="button" data-so="0">معطّلة</button></div></div>
<div><h4><label for="stv">مستوى الصوت</label><output id="stp" for="stv"></output></h4><input type="range" id="stv" min="0" max="100" step="5"></div></div>
<h4>التفاعل</h4><div class="stt" role="group" aria-label="التفاعل">${KSound.KINDS.map(k=>`<button type="button" data-sk="${k}"><b>${KIND[k][0]}</b><span></span></button>`).join('')}</div>
<p class="note" id="std"></p><div id="stl2"></div>
<div class="sts"><button type="button" class="btn r sm" id="stsave">حفظ وتطبيق على الموقع</button><button type="button" class="btn sm" id="stundo">تراجع</button><span class="note" id="stmsg" role="status"></span></div>`;
const $q=s=>box.querySelector(s),all=s=>box.querySelectorAll(s);
const cardOf=n=>`<div class="stc" data-n="${n}">${n==='none'?'<i></i>':`<button type="button" class="stb" data-sp="${n}" aria-label="معاينة ${NAMES[n][0]}" title="معاينة">${PLAY}</button>`}<button type="button" class="stn" data-ss="${n}"><b class="en">${NAMES[n][0]}</b><small>${NAMES[n][1]}</small></button></div>`;
function lib(){const f=KIND[kind][2],o=KSound.LIB.filter(n=>!f.includes(n));$q('#std').textContent=KIND[kind][1];$q('#stl2').innerHTML=`<h4>أصوات مقترحة</h4><div class="stg">${[...f,'none'].map(cardOf).join('')}</div><details${o.includes(c.map[kind])?' open':''}><summary>أصوات أخرى</summary><div class="stg">${o.map(cardOf).join('')}</div></details>`;draw()}
function draw(){all('[data-so]').forEach(b=>b.setAttribute('aria-pressed',String((b.dataset.so==='1')===c.on)));$q('#stv').value=c.vol;$q('#stv').style.setProperty('--v',c.vol+'%');$q('#stp').textContent=c.vol+'%';
  all('[data-sk]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.sk===kind));b.lastChild.textContent=NAMES[c.map[b.dataset.sk]][0]});
  all('[data-ss]').forEach(b=>{const on=c.map[kind]===b.dataset.ss;b.setAttribute('aria-pressed',String(on));b.parentNode.classList.toggle('on',on)});
  box.classList.toggle('off',!c.on);const d=!same();$q('#stsave').disabled=busy||!d;$q('#stundo').disabled=busy||!d;const m=$q('#stmsg');m.textContent=busy?'جارٍ الحفظ…':msg||(d?'● تغييرات لم تُحفظ بعد':c.on?'✓ مطبّق على الموقع':'الأصوات معطّلة على الموقع');m.className='note'+(bad?' bad':d?' dirty':'')}
async function hear(n){clearTimeout(stop);all('.stb.on').forEach(b=>b.classList.remove('on'));if(n==='none')return;const b=$q(`[data-sp="${n}"]`),s=await KSound.preview(n,c.vol);if(s===false||!b)return;b.classList.add('on');stop=setTimeout(()=>b.classList.remove('on'),s*1000)}
const touch=()=>{msg='';bad=false;draw()};
box.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled||busy)return;const d=b.dataset;
  if(d.so){c.on=d.so==='1';touch()}else if(d.sk){kind=d.sk;lib()}else if(d.sp)hear(d.sp);else if(d.ss){c.map[kind]=d.ss;touch();hear(d.ss)}
  else if(b.id==='stundo'){c=KSound.clean(saved);touch();lib()}else if(b.id==='stsave')save()});
$q('#stv').addEventListener('input',e=>{c.vol=+e.target.value;touch()});$q('#stv').addEventListener('change',()=>hear(c.map[kind]==='none'?'soft':c.map[kind]));
async function save(){busy=true;msg='';bad=false;draw();const d=KSound.clean(c);
  try{await db.doc('pub/sound').set({...d,at:Date.now()});saved=KSound.clean(d);KSound.apply(d);msg='✓ حُفظ وطُبّق على الموقع لجميع الزوار';okEv()}
  catch(x){bad=true;msg='لم يُحفظ: '+(x.message||x.code||x)}busy=false;draw()}
/* saved from another device: follow it, unless something is being changed here */
db.doc('pub/sound').onSnapshot(s=>{const n=KSound.clean(s.exists?s.data():null),clear=same();saved=n;if(clear&&!busy){c=KSound.clean(n);lib()}else draw()},()=>{});
lib();
})();
