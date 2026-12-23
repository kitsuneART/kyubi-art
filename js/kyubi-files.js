/* KYUBI ART, admin panel: photos and 3D file of ONE product (the product open in the form).
   Photos: add many at once or drop them, order, choose the main one, remove (with undo). Each photo is stored large for the
   product page plus a small copy for the cards. 3D file: .glb / .gltf / .stl, prepared by js/kyubi-model.js, always previewed.
   Nothing is written to the product until «Save item»; removing here never deletes the uploaded file itself. */
var pSm={}; // large photo link → its small copy
const FX=(()=>{'use strict';
const D=document,SRC=(D.currentScript&&D.currentScript.src)||new URL('js/kyubi-files.js',location.href).href,E=s=>D.getElementById(s);
const BIG=2800,SMALL=1000;let busy=0,turn=0,undo=null,stop3=null,cur=null; // turn: changes when another product opens, so late uploads never land in the wrong one
const ERR={notglb:'هذا ليس ملف GLB صحيحاً.',notstl:'هذا ليس ملف STL صحيحاً.',version:'الملف بصيغة glTF قديمة. صدّره كـ glTF 2.0 / GLB.',packed:'الملف مضغوط بطريقة لا يدعمها الموقع. صدّره GLB بدون ضغط (Draco / Meshopt / KTX2).',empty:'لا يوجد مجسم داخل الملف.',broken:'الملف تالف أو ناقص.',picture:'صور الملف بصيغة غير مدعومة (استخدم PNG أو JPG أو WebP).',big:'حجم المجسم أكبر من 25MB. قلّل عدد المضلعات أو حجم الصور ثم أعد المحاولة.',kind:'اختر ملف GLB أو GLTF أو STL. الصيغ الأخرى (OBJ, 3MF, FBX) صدّرها GLB من برنامجك.'};
const msg=(e,m,bad)=>{const n=E(e);n.textContent=m||'';n.classList.toggle('bad',!!bad)};
const say=x=>x&&x.code==='missing'?'اختر ملف GLTF ومعه بقية ملفاته في المرة نفسها. الملف الناقص: '+x.info:ERR[x&&x.code]?ERR[x.code]+(x.info?' ('+x.info+')':''):/mime|size|exceed/i.test(x&&x.message||'')?'رفض التخزين هذا الملف (النوع أو الحجم). '+x.message:'تعذّر الرفع: '+(x&&(x.message||x.code)||'');
const work=n=>{busy+=n;E('pf').querySelector('[type=submit]').disabled=busy>0};
async function put(b){const A=await claude.use('assets');if(!A)throw Error('سجّل الدخول بحساب المالك أولاً');return (await A.upload(b)).url}

/* ---------- photos ---------- */
const draw=(bm,max)=>{const k=Math.min(1,max/Math.max(bm.width,bm.height)),c=D.createElement('canvas');c.width=Math.max(1,Math.round(bm.width*k));c.height=Math.max(1,Math.round(bm.height*k));const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(bm,0,0,c.width,c.height);return c};
const clear=(f,bm)=>{if(!/png|webp|avif/.test(f.type))return false;const c=draw(bm,96),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;for(let i=3;i<d.length;i+=4)if(d[i]<250)return true;return false};
const blob=(c,t,q)=>new Promise((r,j)=>c.toBlob(b=>b?r(b):j(Error('canvas')),t,q));
async function photo(f){ // redrawn, so the place and camera details hidden in phone photos are not published
  let bm;try{bm=await createImageBitmap(f)}catch(e){throw Error('لا يستطيع المتصفح فتح '+f.name+'. استخدم JPG أو PNG أو WebP.')}
  const t=clear(f,bm)?'image/webp':'image/jpeg',big=f.type==='image/gif'?f:await blob(draw(bm,BIG),t,.92),u=await put(big);let s='';
  if(!u.startsWith('data:')&&Math.max(bm.width,bm.height)>SMALL)try{s=await put(await blob(draw(bm,SMALL),t,.86))}catch(e){}
  return{u,s,low:Math.max(bm.width,bm.height)<1200}}
async function addPhotos(l){const fs=[...l].filter(f=>f.type.startsWith('image/')||/\.hei[cf]$/i.test(f.name)),my=turn,bad=[];let low=0,n=0;if(!fs.length)return;work(1);
  try{for(const f of fs){msg('pims',`جارٍ رفع الصورة ${++n} من ${fs.length}…`);try{const r=await photo(f);if(my!==turn)return;imgs.push(r.u);if(r.s)pSm[r.u]=r.s;low+=r.low;show()}catch(x){bad.push(say(x))}}
    msg('pims',bad.length?bad.join(' '):'تم رفع الصور ✓ اضغط «Save item» لحفظها.'+(low?' ملاحظة: بعض الصور أصغر من 1200 بكسل، الأكبر تظهر أوضح عند التكبير.':''),bad.length)}
  finally{work(-1)}}
function show(){E('pth').innerHTML=imgs.map((u,i)=>`<div class="fxi" draggable="true" data-i="${i}"><img src="${su(pSm[u])||su(u)}" alt="صورة ${i+1}">${i?'':'<b>الرئيسية</b>'}<div><button type="button" data-f="-1" aria-label="قدّم" title="قدّم"${i?'':' disabled'}>‹</button><button type="button" data-f="main" aria-label="اجعلها الرئيسية" title="اجعلها الرئيسية"${i?'':' disabled'}>★</button><button type="button" data-f="1" aria-label="أخّر" title="أخّر"${i<imgs.length-1?'':' disabled'}>›</button><button type="button" data-f="del" aria-label="احذف" title="احذف">✕</button></div></div>`).join('')}
const move=(a,b)=>{if(b<0||b>=imgs.length||a===b)return;imgs.splice(b,0,imgs.splice(a,1)[0]);show()};
E('pth').addEventListener('click',e=>{const b=e.target.closest('[data-f]');if(!b)return;const i=+b.closest('.fxi').dataset.i,f=b.dataset.f;
  if(f==='del'){undo={i,u:imgs[i]};imgs.splice(i,1);show();const n=E('pims');n.classList.remove('bad');n.innerHTML='أُزيلت الصورة من المنتج. <button type="button" class="lnk" id="pund">تراجع</button>'}else move(i,f==='main'?0:i+ +f)});
E('pims').addEventListener('click',e=>{if(e.target.id==='pund'&&undo){imgs.splice(undo.i,0,undo.u);undo=null;show();msg('pims','')}});
let from=-1;E('pth').addEventListener('dragstart',e=>{const c=e.target.closest('.fxi');from=c?+c.dataset.i:-1;if(c){e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','')}});
E('pth').addEventListener('dragover',e=>{if(from>=0)e.preventDefault()});E('pth').addEventListener('dragend',()=>{from=-1});
E('pth').addEventListener('drop',e=>{const c=e.target.closest('.fxi');if(from<0)return;e.preventDefault();e.stopPropagation();if(c)move(from,+c.dataset.i);from=-1});
E('pim').onchange=async e=>{const l=[...e.target.files];e.target.value='';await addPhotos(l)};

/* ---------- 3D file ---------- */
function shut(){if(stop3){stop3();stop3=null}}
let seen=0;async function look(url){const my=++seen;shut();const b=E('pglbv');b.hidden=false;const m=await import(new URL('kyubi-viewer.js',SRC).href),c=await m.openModel({box:b,url,reduced:true,onLost:()=>{stop3=null}});if(my!==seen){c();return}stop3=c}
async function lookBlob(b){const u=URL.createObjectURL(b);try{await look(u)}finally{URL.revokeObjectURL(u)}}
const gl=()=>{try{const c=D.createElement('canvas').getContext('webgl2');c&&c.getExtension('WEBGL_lose_context')?.loseContext();return !!c}catch(e){return false}};
function model(u){pGlb=gu(u);cur=null;seen++;shut();E('pglbv').hidden=true;E('pstl').hidden=true;msg('pglbs','');E('pglbx').hidden=!pGlb}
async function send(b){const my=turn;work(1);try{msg('pglbs','جارٍ رفع المجسم ('+(b.size/1048576).toFixed(1)+'MB)…');const u=await put(b);if(my!==turn)return;pGlb=gu(u);cur=null;E('pstl').hidden=true;E('pglbx').hidden=!pGlb;msg('pglbs','تم رفع المجسم ✓ تأكد من المعاينة ثم اضغط «Save item».')}catch(x){if(my===turn)msg('pglbs',say(x),1)}finally{work(-1)}}
async function addModel(l){if(!l.length)return;const my=turn;cur=null;E('pstl').hidden=true;msg('pglbs','جارٍ قراءة الملف…');work(1);
  try{const m=await import(new URL('kyubi-model.js',SRC).href),r=await m.read(l);if(my!==turn)return;
    if(r.stl){cur=r.stl;E('pstl').hidden=false;const s=cur.size.map(v=>+v.toFixed(1)).join(' × ');msg('pglbs',`المقاس من الملف: \u2066${s} mm\u2069. ملف STL لا يحمل ألواناً: اختر لون القطعة الحقيقي ثم اضغط «تحويل ورفع».`);await again();return}
    if(gl())try{await lookBlob(r.blob)}catch(e){throw{code:'broken'}}if(my!==turn)return;await send(r.blob)}
  catch(x){if(my===turn){shut();E('pglbv').hidden=true;E('pstl').hidden=true;msg('pglbs',say(x)+(pGlb?' المجسم السابق ما زال كما هو.':''),1)}}finally{work(-1)}}
const made=()=>cur.build({color:E('pcol').value,gloss:E('pfin').value==='gloss'});
async function again(){if(cur&&gl())await lookBlob(made())}
const redo=()=>again().catch(()=>{});E('pcol').onchange=redo;E('pfin').onchange=redo;
E('pstl').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b||!cur)return;if(b.dataset.turn){cur.turn(b.dataset.turn);redo();return}
  const x=made();if(x.size>25*1048576)msg('pglbs',ERR.big,1);else await send(x)});
E('pglb').onchange=async e=>{const l=[...e.target.files];e.target.value='';await addModel(l)};
E('pglbx').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.x==='see')look(pGlb).catch(()=>msg('pglbs','تعذّرت المعاينة على هذا الجهاز.',1));else{model('');msg('pglbs','أُزيل المجسم من المنتج. اضغط «Save item» للحفظ، وسيبقى المنتج معروضاً بالصور.')}});

/* files dropped on the two boxes; a file dropped beside them must not replace the page */
[['pimd',addPhotos],['pglbd',addModel]].forEach(([id,f])=>{const b=E(id);b.addEventListener('dragover',e=>{e.preventDefault();b.classList.add('over')});b.addEventListener('dragleave',()=>b.classList.remove('over'));b.addEventListener('drop',e=>{e.preventDefault();b.classList.remove('over');f([...e.dataTransfer.files])})});
['dragover','drop'].forEach(t=>E('admin').addEventListener(t,e=>{if([...(e.dataTransfer&&e.dataTransfer.types||[])].includes('Files'))e.preventDefault()}));
return{open(p){turn++;undo=null;pSm={...(p&&p.sm||{})};msg('pims','');show();model(p&&p.glb)},small:()=>Object.fromEntries(imgs.filter(u=>su(pSm[u])).map(u=>[u,pSm[u]]))}})();
