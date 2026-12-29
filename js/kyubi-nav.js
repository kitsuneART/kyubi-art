/* KYUBI ART: finding the way. The link of the present section or page, the back button (it closes an open window first, and brings the
   visitor back to the same place on the home page), the menu, moving through the search with the keyboard, and names of the header buttons.
   Pages themselves: route() in js/app.js. Looks: css/nav.css. */
(()=>{'use strict';
const D=document,E=i=>D.getElementById(i),R=D.documentElement,nav=D.querySelector('.nav nav'),site=E('site');
const X={ar:{sb:'البحث',pb:'حسابي',mb:'القائمة',btt:'العودة إلى الأعلى',sx:'إغلاق البحث',nav:'التنقل الرئيسي'},en:{sb:'Search',pb:'My account',mb:'Menu',btt:'Back to top',sx:'Close search',nav:'Main'}};
const list=h=>/^(gallery$|arrivals$|deals$|c-)/.test(h),here=()=>location.hash.slice(1);

/* ---------- where am I? ---------- */
const seen=new Set();let io=null;
function cur(){const h=here();let to='';
  if(D.body.classList.contains('pp'))to=h==='arrivals'?'new':h==='deals'?'offers':list(h)||h.startsWith('i-')?'gallery':h;
  else{const s=[...site.querySelectorAll('section[id]')].filter(e=>seen.has(e)).pop();to=s?s.id:''}
  nav.querySelectorAll('a').forEach(a=>{const on=!!to&&a.getAttribute('href')==='#'+to;a.classList.toggle('cur',on);on?a.setAttribute('aria-current',D.body.classList.contains('pp')?'page':'location'):a.removeAttribute('aria-current')});
  const p=E('pb');h==='profile'?p.setAttribute('aria-current','page'):p.removeAttribute('aria-current')}
function watch(){if(!('IntersectionObserver'in window))return;if(io)io.disconnect();seen.clear();
  io=new IntersectionObserver(l=>{l.forEach(e=>e.isIntersecting?seen.add(e.target):seen.delete(e.target));cur()},{rootMargin:'-40% 0px -59% 0px'});site.querySelectorAll('section[id]').forEach(s=>io.observe(s))}

/* ---------- the row of categories: a soft edge where more of them wait ---------- */
function edge(){const b=D.querySelector('.gts');if(!b)return;const x=Math.abs(b.scrollLeft),m=b.scrollWidth-b.clientWidth;b.classList.toggle('m0',x>4);b.classList.toggle('m1',m-x>4)}
D.addEventListener('scroll',e=>{if(e.target.classList&&e.target.classList.contains('gts'))edge()},true);addEventListener('resize',edge);

/* ---------- every step in the history has a key, so going back finds the place on the home page again ---------- */
const POS=new Map(),mk=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
let key=(history.state||{}).k,hash=location.hash;if(!key)history.replaceState({k:key=mk()},'');
const r0=window.route;
window.route=function(){let to=null;
  if(location.hash!==hash){const pp=D.body.classList.contains('pp');if(!pp)POS.set(key,scrollY);
    const k=(history.state||{}).k;hash=location.hash;if(k)key=k;else history.replaceState({k:key=mk()},'');
    window._pp0=pp;to=k&&POS.has(k)?POS.get(k):null;window._hb=to!=null}
  const v=r0.apply(this,arguments);if(to!=null&&!D.body.classList.contains('pp'))scrollTo({top:to,behavior:'instant'});cur();edge();return v};

/* ---------- windows: the back button closes the open one and stays on the page ---------- */
const W=[['#sov.on',()=>E('sx').click()],['.nav nav.open',()=>nav.classList.remove('open')],['#setp:not([hidden])',()=>E('setb').click()],['dialog.shd[open]',d=>d.querySelector('.shx').click()],['dialog.zx[open]',d=>d.querySelector('[data-z=shut]').click()]];
let step=false,wait=false,t=0; // step: an extra step of the history stands for the open window. wait: that step is being taken back
const some=()=>W.some(([s])=>D.querySelector(s));
function sync(){clearTimeout(t);t=setTimeout(()=>{if(wait)return;const o=some();
  if(o&&!step){step=true;history.scrollRestoration='manual';history.pushState({k:key,w:1},'')}
  else if(!o&&step){if((history.state||{}).w){wait=true;history.back()}else step=false}},60)} // a link has moved on already: nothing to take back
function moved(){const w=!!(history.state||{}).w,had=step&&!w&&!wait;step=w;wait=false;if(!w)history.scrollRestoration='auto';
  if(had)W.forEach(([s,f])=>{const e=D.querySelector(s);if(e)f(e)});sync()}
addEventListener('popstate',moved);addEventListener('hashchange',()=>{if(step&&!(history.state||{}).w)moved()});
const mo=new MutationObserver(l=>{E('mb').setAttribute('aria-expanded',String(nav.classList.contains('open')));for(const m of l)for(const n of m.addedNodes||[])if(n.nodeName==='DIALOG')mo.observe(n,{attributes:true,attributeFilter:['open']});sync()});
mo.observe(D.body,{childList:true});for(const e of [E('sov'),nav,E('setp')])if(e)mo.observe(e,{attributes:true,attributeFilter:['class','hidden']});
E('mb').setAttribute('aria-expanded','false');E('mb').setAttribute('aria-haspopup','true');

/* ---------- the menu closes with Escape and with a press beside it ---------- */
D.addEventListener('click',e=>{if(nav.classList.contains('open')&&!e.target.closest('header'))nav.classList.remove('open')});
D.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('open')){nav.classList.remove('open');E('mb').focus()}});
/* the link of the page that is open already: back to its beginning */
D.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[href^="#"]');if(a&&a.hash===location.hash&&D.body.classList.contains('pp')&&!here().startsWith('i-'))scrollTo({top:0,behavior:R.classList.contains('rm')?'instant':'smooth'})});

/* ---------- search with the keyboard: arrows move, Enter opens the first result, Tab stays inside ---------- */
E('sov').addEventListener('keydown',e=>{const q=E('sq'),l=[...E('sres').querySelectorAll('a')],i=l.indexOf(D.activeElement);
  if(e.key==='Enter'&&e.target===q){e.preventDefault();const f=q.value.trim()&&E('sres').querySelector('.sr');f?f.click():q.blur()}
  else if(e.key==='ArrowDown'||e.key==='ArrowUp'){if(!l.length)return;e.preventDefault();const n=i+(e.key==='ArrowDown'?1:-1);(n<0?q:l[Math.min(n,l.length-1)]).focus()}
  else if(e.key==='Tab'){const f=[...E('sov').querySelectorAll('input,button,a')].filter(x=>x.offsetWidth),a=f[0],z=f[f.length-1];if(e.shiftKey&&D.activeElement===a){e.preventDefault();z.focus()}else if(!e.shiftKey&&D.activeElement===z){e.preventDefault();a.focus()}}});

/* ---------- after each drawing of the page ---------- */
function names(){const x=X[lang==='en'?'en':'ar'];for(const i of ['sb','pb','mb','btt','sx']){const b=E(i);b.setAttribute('aria-label',x[i]);if(i!=='pb'||!b.classList.contains('in'))b.title=x[i]}nav.setAttribute('aria-label',x.nav);E('sov').setAttribute('aria-label',x.sb)}
const d0=window.render;window.render=function(){const v=d0.apply(this,arguments);names();watch();cur();return v};
names();watch();cur();edge();
})();
