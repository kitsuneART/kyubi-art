/* KYUBI ART: sharing a product. Any [data-share="<id>"] button opens one window: the phone's own share menu, WhatsApp, Telegram,
   Facebook, or copying the link. No account needed. The link is the product's own page, p/<id>/ (tools/share/build.mjs), which carries
   the photo, name and description for link previews. Only published, visible products can be shared. */
const KShare=(()=>{'use strict';
const D=document,X={ar:{t:'مشاركة المنتج',nat:'المزيد',copy:'نسخ الرابط',ok:'تم النسخ ✓',no:'حدّد الرابط وانسخه يدوياً',shut:'إغلاق',link:'رابط المنتج'},en:{t:'Share this work',nat:'More',copy:'Copy link',ok:'Copied ✓',no:'Select the link and copy it',shut:'Close',link:'Product link'}},x=k=>X[lang==='en'?'en':'ar'][k];
const find=id=>I.find(p=>String(p.id)===id),can=p=>!!p&&!BK&&p.show!==false;
const url=p=>location.origin+location.pathname.replace(/[^/]*$/,'')+'p/'+encodeURIComponent(p.id)+'/'+(lang==='en'?'en/':'');
const brief=p=>{const s=String(ds(p)||'').replace(/\s+/g,' ').trim();if(s.length<=140)return s;const t=s.slice(0,139),i=t.lastIndexOf(' ');return(i>80?t.slice(0,i):t)+'…'};
const S1=d=>`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`,IC={nat:S1('<path d="M12 15V4M8 7.500 12 3.500l4 4M6 11H5v9h14v-9h-1"/>'),wa:WAI,tg:S1('<path d="M20.500 4.500 3.500 11l5.500 2 2 6 3-4 4.500 3.500zM9 13l8-6"/>'),fb:S1('<path d="M14 21v-8h3l.5-3.500H14V7.500c0-1.200.5-2 2-2h1.700V2.600C17.200 2.500 16.300 2.400 15.300 2.400 12.600 2.400 10.700 4 10.700 7v2.500H7.700V13h3v8"/>'),copy:S1('<rect x="8.500" y="8.500" width="11.500" height="11.500" rx="2.500"/><path d="M15.500 8.500V6A2 2 0 0 0 13.500 4H6a2 2 0 0 0-2 2v7.500a2 2 0 0 0 2 2h2.500"/>')};
let d=null;
const gone=o=>D.documentElement.classList.contains('rm')?o.remove():setTimeout(()=>o.remove(),300); // after its closing movement (css/motion.css)
const shut=()=>{if(!d)return;const o=d;d=null;o.close();gone(o)};
function open(id){const p=find(id);if(!can(p))return;shut();const u=url(p),n=nm(p),b=brief(p),pic=pic0(p),e=encodeURIComponent,text=[n,b].filter(Boolean).join('\n');
  const go=(k,h,l)=>`<a class="sho" data-k="${k}" href="${esc(h)}" target="_blank" rel="noopener noreferrer"><i>${IC[k]}</i><span>${l}</span></a>`,bt=(k,l)=>`<button class="sho" type="button" data-k="${k}"><i>${IC[k]}</i><span>${l}</span></button>`;
  d=D.createElement('dialog');d.className='shd';d.setAttribute('aria-labelledby','sht');
  d.innerHTML=`<div class="shb"><div class="shh"><h3 id="sht">${x('t')}</h3><button type="button" class="shx" data-k="shut" aria-label="${x('shut')}">✕</button></div>
<div class="shp">${pic?`<img src="${pic}" alt="">`:''}<div><b>${esc(n)}</b>${b?`<p>${esc(b)}</p>`:''}</div></div>
<div class="shg">${typeof navigator.share==='function'?bt('nat',x('nat')):''}${go('wa','https://wa.me/?text='+e(text+'\n'+u),'WhatsApp')}${go('tg','https://t.me/share/url?url='+e(u)+'&text='+e(text),'Telegram')}${go('fb','https://www.facebook.com/sharer/sharer.php?u='+e(u),'Facebook')}</div>
<div class="shl"><input type="text" readonly dir="ltr" value="${esc(u)}" aria-label="${x('link')}"><button type="button" class="btn r sm" data-k="copy">${IC.copy}<span role="status">${x('copy')}</span></button></div></div>`;
  const me=d;d.addEventListener('close',()=>{gone(me);if(d===me)d=null});
  d.addEventListener('click',ev=>{if(ev.target===me)return shut();const o=ev.target.closest('[data-k]'),k=o&&o.dataset.k;if(k==='shut')shut();else if(k==='copy')copy(me,u);
    else if(k==='nat')navigator.share({title:n,text,url:u}).then(shut).catch(()=>{}); // closed without choosing: the window stays
    });
  me.querySelector('.shl input').addEventListener('focus',ev=>ev.target.select());D.body.append(d);d.showModal()}
async function copy(w,u){const i=w.querySelector('.shl input'),s=w.querySelector('.shl span');let ok=false;try{await navigator.clipboard.writeText(u);ok=true}catch(e){i.focus();i.select();try{ok=D.execCommand('copy')}catch(_){}}
  s.textContent=x(ok?'ok':'no');if(ok)D.dispatchEvent(new Event('kyubi:ok'));clearTimeout(w._t);w._t=setTimeout(()=>{s.textContent=x('copy')},2600)}
D.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-share]');if(b){e.preventDefault();open(b.dataset.share)}});
addEventListener('hashchange',shut);
return{url,open}})();
