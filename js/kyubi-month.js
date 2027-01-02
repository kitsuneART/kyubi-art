/* KYUBI ART: Artwork of the Month, one chosen work shown on the home page like the main piece of an exhibition.
   The choice is one document, pub/aotm, that everybody reads and only the owner can write (the rules of the table docs in Supabase):
     {on, id, img, ar, ta, te, da, de, from, to}   id: the product. img: one of its own photos ('' = the main one). ar: width/height of that photo
   It only points at the product: nothing on the product itself (price, stock, photos) is ever changed.
   Whether it is shown is worked out at the moment of showing, so it starts and ends by itself, also in a page that is already open.
   Loaded before js/app.js, whose render() calls draw(). The owner's tab: js/kyubi-month-admin.js. Looks: css/month.css. */
const KMonth=(()=>{'use strict';
const D=document,E=i=>D.getElementById(i),str=(v,n)=>typeof v==='string'?v.slice(0,n):'',ms=v=>Number.isFinite(+v)&&+v>0?+v:0;
let raw=null,cfg=null,peek=null,timer=0;
const clean=d=>{d=d&&typeof d==='object'?d:{};return{on:d.on===true,id:str(d.id,80),img:str(d.img,600),ar:+d.ar>.2&&+d.ar<5?+d.ar:0,ta:str(d.ta,80),te:str(d.te,80),da:str(d.da,260),de:str(d.de,260),from:ms(d.from),to:ms(d.to)}};
const work=(c,l)=>c&&c.id&&(l||I).find(p=>p.id===c.id&&p.show!==false)||null;
/* '' nothing chosen, off, gone (the work is no longer published), soon, end, on */
const state=(c,l)=>{if(!c||!c.id)return'';if(!c.on)return'off';if(!work(c,l))return'gone';const n=KOffer.now();return c.to&&n>=c.to?'end':n<c.from?'soon':'on'};
const photo=(c,p)=>{const l=(p.imgs||[]).filter(su);return l.includes(c.img)?c.img:l[0]||''}; // a photo that was removed from the work: back to its main one

/* the piece on the wall, its light, its reflection, and the label beside it */
function html(c,p){const u=photo(c,p),s=u?sml(p,u):'',t=L(c.ta,c.te)||nm(p),d=L(c.da,c.de),h='#i-'+esc(p.id),ar=c.ar||.8;
  return`<div class="ams${ar>1.2?' wide':''}" style="--ar:${ar}"><i class="aml" aria-hidden="true"></i>
<div class="amw">${s?`<a class="amf" href="${h}"><img src="${s}"${su(u)!==s?` data-f="${su(u)}"`:''} alt="${esc(nm(p))}" loading="lazy" decoding="async"></a><div class="amr" aria-hidden="true"><img src="${s}" alt="" loading="lazy" decoding="async"></div>`:`<a class="amf amn" href="${h}">KYUBI</a>`}</div>
<div class="amt"><small>${esc(cl(p.cat))}</small><h3>${esc(t)}</h3>${t!==nm(p)?`<p class="amk">${esc(nm(p))}</p>`:''}${d?`<p>${esc(d)}</p>`:''}<a class="btn r" href="${h}" lang="en" dir="ltr">View Artwork<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a></div></div>`}

function draw(){const b=E('aotm'),o=E('amo');if(!b)return;const c=peek||cfg,p=peek?work(peek):state(cfg)==='on'?work(cfg):null,h=p?html(c,p):'';
  o.innerHTML=h; // the same text is not drawn twice (see innerHTML in js/app.js), so the photo does not blink
  b.style.display=p?'':'none';arm()}
/* start and end at the right moment in a page that stays open */
function arm(){clearTimeout(timer);if(!cfg||!cfg.on||!(cfg.from||cfg.to))return;KOffer.sync().then(()=>{clearTimeout(timer);const n=KOffer.now(),w=[cfg.from,cfg.to].filter(x=>x>n).map(x=>x-n);if(w.length)timer=setTimeout(tell,Math.min(...w,36e5)+50);if((state(cfg)==='on')!==(E('aotm').style.display!=='none')&&!peek)tell()})}
/* through render(), so the light, the headings and the appearing on scroll are prepared for it too */
const tell=()=>render();
D.addEventListener('visibilitychange',()=>{if(!D.hidden&&cfg&&!peek&&(state(cfg)==='on')!==(E('aotm').style.display!=='none'))tell()});

/* the real proportions, and on a large sharp screen the large photo once the small one is there */
D.addEventListener('load',e=>{const i=e.target,f=i.closest&&i.tagName==='IMG'&&i.closest('.amf');if(!f)return;const s=f.closest('.ams'),a=i.naturalWidth/i.naturalHeight;
  if(a&&Math.abs(a-parseFloat(s.style.getPropertyValue('--ar')))>.01){s.style.setProperty('--ar',a.toFixed(4));s.classList.toggle('wide',a>1.2)}
  const u=i.dataset.f;if(!u||innerWidth<761||(navigator.connection||{}).saveData||i.clientWidth*Math.min(devicePixelRatio,2)<i.naturalWidth*1.1)return;delete i.dataset.f;
  const n=new Image();n.src=u;n.decode().then(()=>{if(i.isConnected)i.src=u},()=>{})},true);

const start=()=>db.doc('pub/aotm').onSnapshot(s=>{raw=s.exists?s.data():null;cfg=clean(raw);if(window.KYUBI_DATA)tell()},()=>{});
return{start,draw,clean,state,work,photo,html,show(c){peek=c;tell()},get raw(){return raw}};
})();
