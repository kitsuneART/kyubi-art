/* KYUBI ART: interface sounds. Off until the visitor turns them on in the settings panel; the choice is kept (kyubi_sound).
   One place decides everything: one action makes one sound at most.
     whoosh = another page or a work opens · open = a menu or window opens · ok = something was saved · click = any other button
   While off, nothing is downloaded and no audio is created. The files are made by tools/sounds/make.py. */
const KSound=(()=>{'use strict';
const D=document,BASE=new URL('../sounds/',(D.currentScript&&D.currentScript.src)||new URL('js/x',location.href)).href,KEY='kyubi_sound';
const GAP={click:150,whoosh:500,open:320,ok:900},NAMES=Object.keys(GAP),VOL=.55; // ms before the same sound may play again
let on=false,ctx=null,out=null,raw={},buf={},last={},prev=0,run=0,idle=0,acted=false;
const read=()=>{try{return localStorage.getItem(KEY)==='on'}catch(e){return false}};
const fetchAll=()=>NAMES.forEach(n=>raw[n]=raw[n]||fetch(BASE+n+'.mp3').then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()}).catch(()=>{delete raw[n];return null}));
/* must run inside a press: browsers (iPhone above all) allow sound only then */
function wake(){try{if(!ctx){const C=window.AudioContext||window.webkitAudioContext;if(!C)return false;ctx=new C({latencyHint:'interactive'});out=ctx.createGain();out.gain.value=VOL;out.connect(ctx.destination)}
  if(ctx.state!=='running')ctx.resume().catch(()=>{});clearTimeout(idle);idle=setTimeout(()=>{if(ctx&&ctx.state==='running')ctx.suspend().catch(()=>{})},5000);return true}catch(e){return false}}
const decode=n=>buf[n]=buf[n]||Promise.resolve(raw[n]).then(a=>a&&new Promise((y,x)=>{const p=ctx.decodeAudioData(a.slice(0),y,x);p&&p.catch&&p.catch(x)})).then(b=>{if(!b){delete buf[n];return null}
  const d=b.getChannelData(0);let i=0;while(i<d.length&&Math.abs(d[i])<.0015)i++;return{b,at:Math.max(0,i/b.sampleRate-.001)}}).catch(()=>{delete buf[n];return null}); // mp3 adds a little silence in front: skip it
function play(n){if(!on||D.hidden||!wake())return false;const t=performance.now();
  if(t-(last[n]||-1e4)<GAP[n]||n!=='ok'&&t-prev<90)return false;run=t-prev<650?Math.min(run+1,4):0;last[n]=prev=t;const g=n==='ok'?1:Math.pow(.74,run); // many presses in a row: each one softer
  fetchAll();decode(n).then(s=>{if(!s||!on||performance.now()-t>400)return;const a=ctx.createBufferSource(),v=ctx.createGain();a.buffer=s.b;v.gain.value=g;a.connect(v);v.connect(out);a.onended=()=>{a.disconnect();v.disconnect()};a.start(0,s.at)});
  KSound.log&&KSound.log(n,g);return true}

/* ---------- what happened? ---------- */
const page=h=>{h=(h||'').replace(/^#/,'');return/^(gallery|arrivals|c-)/.test(h)?'gallery':/^(i-|pg-|profile|admin)/.test(h)?h:'home'};
const wins=()=>['#sov.on','#setp:not([hidden])','.nav nav.open','dialog[open]','#admin.on'].filter(s=>D.querySelector(s));
let was=page(location.hash);
addEventListener('click',e=>{if(!on||!e.isTrusted||!e.target.closest)return;acted=true;const a=e.target.closest('a[href]'),b=e.target.closest('button,.btn,.ico,[data-zoom],#mainimg'),before=wins(),from=page(location.hash);if(!a&&!b||b&&b.disabled)return;wake();
  const to=a&&a.getAttribute('href')[0]==='#'?page(a.hash):null;if(to&&to!==from){play('whoosh');return}
  setTimeout(()=>{if(page(location.hash)!==from)play('whoosh');else if(wins().some(w=>!before.includes(w)))play('open');else if(b||to)play('click')},0)},true);
addEventListener('hashchange',()=>{const n=page(location.hash);if(n!==was&&acted)play('whoosh');was=n}); // the back button too; right after a press the gap keeps it to one sound
D.addEventListener('kyubi:ok',()=>play('ok'));
addEventListener('storage',e=>{if(e.key===KEY)on=read()});

function set(v){on=!!v;try{on?localStorage.setItem(KEY,'on'):localStorage.removeItem(KEY)}catch(e){}if(on){acted=true;fetchAll();last={};prev=0;play('ok')}else if(ctx)ctx.suspend().catch(()=>{})}
on=read();if(on){const f=()=>(window.requestIdleCallback||setTimeout)(fetchAll);D.readyState==='complete'?f():addEventListener('load',f,{once:true})}
return{set,get on(){return on},log:null}})();
