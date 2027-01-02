/* KYUBI ART: discounts and temporary offers. The discount lives on the product itself (saved and published with it, in Supabase):
     sale: {k:'price'|'pct', v:number, from:ms|0, to:ms|0}
   price is never changed. Whether an offer is running is worked out at the moment of showing it, so it starts and ends by itself:
   nobody has to open the site to stop it, and a page that is already open changes at the right second.
   Loaded before js/app.js, which draws the cards. The form is part of the product form (admin, Items). */
const KOffer=(()=>{'use strict';
const D=document,E=id=>D.getElementById(id),r2=x=>Math.round(x*100)/100,t=k=>T[lang][k];
let off=0,asked=null,timer=0,last='',keep=false;
const now=()=>Date.now()+off; // off: how wrong the visitor's clock is

/* a plain number, also with Arabic digits or 1,200. Anything else ("from 50") is not a price that can be reduced */
const num=s=>{const x=String(s==null?'':s).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g,'.').replace(/[,٬](?=\d{3}(\D|$))/g,'').trim();return/^\d+(\.\d+)?$/.test(x)?+x:NaN};
/* new price and percent, or null when the discount is not a real one */
function calc(price,s){const o=num(price),v=s?+s.v:NaN;if(!(o>0)||!(v>0))return null;const n=s.k==='pct'?r2(o*(1-v/100)):r2(v),pc=s.k==='pct'?v:100-n/o*100;return n>0&&n<o&&pc>=1&&pc<=99?{o,n,pc:s.k==='pct'?r2(v):Math.round(pc)}:null}
/* '' none, bad (cannot run), soon, on, end */
function state(p){const s=p&&p.sale;if(!s||typeof s!=='object')return'';const a=+s.from||0,b=+s.to||0,n=now();return!calc(p.price,s)||b&&b<=a?'bad':b&&n>=b?'end':n<a?'soon':'on'}
const on=p=>state(p)==='on'?{...calc(p.price,p.sale),to:+p.sale.to||0}:null;
const money=(n,p)=>(/[,٬]/.test(String(p.price))?n.toLocaleString('en-US'):String(n))+' '+S.cur;

/* time left: whole days and hours, then a clock on the last day */
const AR=(n,one,two,few,many)=>n===1?one:n===2?two:n<=10?n+' '+few:n+' '+many;
function left(ms){const s=Math.max(0,Math.ceil(ms/1000)),d=Math.floor(s/86400),h=Math.floor(s%86400/3600),p=n=>String(n).padStart(2,'0');
  if(!d)return`${p(h)}:${p(Math.floor(s%3600/60))}:${p(s%60)}`;
  return lang==='en'?`${d} day${d>1?'s':''}${h?` ${h} h`:''}`:AR(d,'يوم واحد','يومين','أيام','يوماً')+(h?' و'+AR(h,'ساعة','ساعتين','ساعات','ساعة'):'')}

/* pieces of the page */
// an amount: the number large, its currency small beside it. .ofs (money saved) shows on large cards and the product page, .ofp (percent) in search rows, where there is no seal
const amt=s=>{const i=s.lastIndexOf(' ');return`<span class="am">${i>0?`${esc(s.slice(0,i))} <i>${esc(s.slice(i+1))}</i>`:esc(s)}</span>`};
const price=p=>{const o=on(p);return o?`<ins><span class="vh">${t('ofNow')} </span>${amt(money(o.n,p))}</ins> <del><span class="vh">${t('ofWas')} </span>${esc(p.price)} ${esc(S.cur)}</del> <b class="ofs">${t('ofSave')} <span>${esc(money(r2(o.o-o.n),p))}</span></b><b class="ofp" dir="ltr">-${o.pc}%</b>`:''};
const badge=p=>{const o=on(p);return o?`<span class="ofb"><small>${t('ofTag')}</small> <bdi>${o.pc}%</bdi></span>`:''};
const ends=p=>{const o=on(p);return o&&o.to?`<div class="oft"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/></svg><span>${t('ofEnds')} <b data-oft="${o.to}">${left(o.to-now())}</b></span></div>`:''};
const list=()=>vis().filter(p=>p.show!==false&&on(p)).sort((a,b)=>(+a.sale.to||Infinity)-(+b.sale.to||Infinity)||0); // the offer that ends first comes first
const worth=p=>{const o=on(p);return o?o.n:null}; // for sorting by price

/* start and end at the right second, in a page that stays open */
const sign=()=>I.map(p=>{const o=on(p);return o?p.id+o.pc+'/'+o.n:''}).join();
function tick(){D.querySelectorAll('[data-oft]').forEach(e=>{const x=left(e.dataset.oft-now());if(e.textContent!==x)e.textContent=x});if(sign()!==last){keep=true;try{render()}finally{keep=false}}}
function arm(){last=sign();clearInterval(timer);timer=0;const w=I.concat(isA?DR.items:[]).some(p=>{const s=state(p);return s==='soon'||s==='on'&&+p.sale.to});if(!w)return;timer=setInterval(tick,1000);clock()}
D.addEventListener('visibilitychange',()=>{if(!D.hidden&&timer)tick()});
function clock(){return asked=asked||(/^http/.test(location.protocol)?fetch(location.pathname,{method:'HEAD',cache:'no-store'}).then(r=>{const d=Date.parse(r.headers.get('date'))-Date.now();if(Math.abs(d)>9e4){off=d;tick()}}).catch(()=>{}):Promise.resolve())}

/* ---------- admin: the discount part of the product form ---------- */
const F={};['On','Box','Or','Pr','Pc','Fr','To','Msg','Del'].forEach(k=>F[k]=E('of'+k));
let kind='pct',had=null;
const loc=ms=>{if(!ms)return'';const d=new Date(ms);return new Date(ms-d.getTimezoneOffset()*6e4).toISOString().slice(0,16)},ms=e=>e.value?new Date(e.value).getTime():0;
const day=x=>new Date(x).toLocaleString('ar-u-nu-latn',{day:'numeric',month:'long',hour:'numeric',minute:'2-digit'});
const pcv=()=>num(F.Pc.value.replace(/[%٪]/g,'')),val=()=>({k:kind,v:kind==='pct'?pcv():num(F.Pr.value),from:ms(F.Fr),to:ms(F.To)});
function wrong(s){const o=num(F.Or.value);
  if(!(o>0))return[F.Or,'اكتب السعر الأصلي رقماً فقط، مثل 900.'];
  if(kind==='pct'&&!(s.v>=1&&s.v<=99))return[F.Pc,'نسبة الخصم يجب أن تكون بين 1% و99%.'];
  if(kind==='price'&&!(s.v>0))return[F.Pr,'اكتب سعر التخفيض أو نسبة الخصم.'];
  if(kind==='price'&&s.v>=o)return[F.Pr,'سعر التخفيض يجب أن يكون أقل من السعر الأصلي.'];
  if(!calc(F.Or.value,s))return[kind==='pct'?F.Pc:F.Pr,'الخصم يجب أن يكون بين 1% و99% من السعر الأصلي.'];
  if(F.Fr.validity.badInput||F.To.validity.badInput)return[F.Fr.validity.badInput?F.Fr:F.To,'أكمل التاريخ والوقت، أو امسح الخانة.'];
  if(s.to&&s.to<=(s.from||0))return[F.To,'وقت النهاية يجب أن يكون بعد وقت البداية.'];
  if(s.to&&s.to<=now())return[F.To,'وقت النهاية مضى. اختر وقتاً قادماً.'];return null}
function say(m,bad){F.Msg.textContent=m;F.Msg.classList.toggle('bad',!!bad)}
function show(strict){const w=[F.Or,F.Pr,F.Pc,F.Fr,F.To];w.forEach(e=>e.removeAttribute('aria-invalid'));F.Box.hidden=!F.On.checked;F.Del.hidden=!had;
  if(!F.On.checked){say(had?(state(had)==='end'?'انتهى التخفيض السابق ورجع المنتج لسعره الأصلي تلقائياً. فعّله من جديد لعرض آخر.':'سيُلغى التخفيض عند الحفظ ثم النشر.'):'');return null}
  const s=val(),c=calc(F.Or.value,s);if(kind==='pct')F.Pr.value=c?c.n:'';else F.Pc.value=c?c.pc:'';
  const e=wrong(s),empty=!(kind==='pct'?F.Pc:F.Pr).value.trim();
  if(e){if(strict||!empty){say(e[1],true);e[0].setAttribute('aria-invalid','true')}else say('اكتب سعر التخفيض أو النسبة، والخانة الأخرى تُحسب وحدها.');return e}
  say(`${c.o} ← ${c.n} ${DR.site.cur||''} · خصم ${c.pc}% · ${s.from>now()?'يبدأ '+day(s.from):'يبدأ فور النشر'} · ${s.to?'ينتهي '+day(s.to):'بلا موعد نهاية'}`);return null}
if(F.On){
  F.On.onchange=()=>{F.Or.value=E('ppr').value;show()};
  F.Or.oninput=()=>{E('ppr').value=F.Or.value;show()};E('ppr').addEventListener('input',()=>{F.Or.value=E('ppr').value;show()});
  F.Pr.oninput=()=>{kind='price';show()};F.Pc.oninput=()=>{kind='pct';show()};F.Fr.onchange=F.To.onchange=()=>show();
  F.Del.onclick=()=>{F.On.checked=false;show()};
}
/* fill the form from a product (or empty it) */
function open(p){const s=p&&p.sale,z=state(p);had=s?p:null;kind=s&&s.k==='price'?'price':'pct';F.On.checked=!!s&&z!=='end';F.Or.value=p&&p.price||'';F.Pr.value=s&&s.k==='price'?s.v:'';F.Pc.value=s&&s.k==='pct'?s.v:'';F.Fr.value=loc(s&&s.from);F.To.value=loc(s&&s.to);const c=s&&calc(p.price,s);if(c){F.Pr.value=c.n;F.Pc.value=c.pc}show()}
/* what to save: {sale} (undefined: none), or null when something is wrong */
function read(){if(!F.On.checked)return{};const e=show(true);if(e){e[0].focus();return null}return{sale:val()}}
/* one line and a button in the list of items */
const row=p=>{const z=state(p),s=p.sale;if(!z)return'';const c=calc(p.price,s);return' · '+({bad:'⚠ تخفيض غير صالح: راجع السعر',end:'انتهى التخفيض',soon:c&&`تخفيض ${c.pc}% يبدأ ${day(s.from)}`,on:c&&`تخفيض ${c.pc}%${+s.to?' حتى '+day(s.to):''}`})[z]};
const btn=p=>/on|soon|bad/.test(state(p))?`<button class="btn sm" data-on="ofx" data-a="${esc(p.id)}">إلغاء التخفيض</button>`:'';
window.ofx=async(id,b)=>{if(b.dataset.s!=='1'){b.dataset.s='1';b.textContent='تأكيد الإلغاء؟';return}
  const p=DR.items.find(x=>x.id===id);if(!p)return;delete p.sale;if(E('pid').value===id){F.On.checked=false;had=null;show()}await saveDR('أُلغي التخفيض في المسودة. اضغط «Publish / نشر» ليتوقف عند الزوار.')};

return{now,sync:clock,on,state,calc,num,price,amt,badge,ends,list,worth,money,arm,row,btn,open,read,get keep(){return keep}}})();
