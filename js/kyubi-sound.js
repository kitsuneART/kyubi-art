/* KYUBI ART: interface sounds. The owner decides everything in Sound Studio (js/kyubi-studio.js): on or off, volume, and which
   sound each action makes. The choice is one document of the database, pub/sound: everyone can read it, only the owner can write it
   (Row Level Security, backend/supabase-schema.sql). Visitors have no setting of their own.
     {on: true|false, vol: 0-100, map: {click, open, page, item, ok: name of a sound, or 'none'}}
   One action makes one sound at most. No document yet, or off: nothing is downloaded and no audio is created.
   The files are made by tools/sounds/make.py. */
const KSound=(()=>{'use strict';
const D=document,BASE=new URL('../sounds/',(D.currentScript&&D.currentScript.src)||new URL('js/x',location.href)).href;
const LIB=['soft','glass','digital','mechanical','futuristic','screen','drop','koto','silk','wind','warp','blade','bells','crystal','signal','gong'];
const DEF={on:false,vol:40,map:{click:'soft',open:'screen',page:'silk',item:'silk',ok:'bells'}},KINDS=Object.keys(DEF.map);
const GAP={click:150,open:320,page:500,item:500,ok:900}; // ms before the same kind may sound again
let cfg=DEF,ctx=null,out=null,cur=null,raw={},buf={},last={},prev=0,run=0,idle=0,acted=false;
try{localStorage.removeItem('kyubi_sound')}catch(e){} // the visitor's own switch of an earlier version
/* whatever the document holds, only known sounds and sane numbers come out */
function clean(d){d=d&&typeof d==='object'?d:{};const m=d.map&&typeof d.map==='object'?d.map:{},v=Number(d.vol);
  return{on:d.on===true,vol:d.vol==null||!isFinite(v)?DEF.vol:Math.max(0,Math.min(100,Math.round(v))),map:Object.fromEntries(KINDS.map(k=>[k,m[k]==='none'||LIB.includes(m[k])?m[k]:DEF.map[k]]))}}
const file=n=>raw[n]=raw[n]||fetch(BASE+n+'.mp3').then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()}).catch(()=>{delete raw[n];return null});
const active=()=>cfg.on&&cfg.vol>0;
/* must run inside a press: browsers (iPhone above all) allow sound only then */
function wake(){try{if(!ctx){const C=window.AudioContext||window.webkitAudioContext;if(!C)return false;ctx=new C({latencyHint:'interactive'});out=ctx.createGain();out.connect(ctx.destination)}
  if(ctx.state!=='running')ctx.resume().catch(()=>{});clearTimeout(idle);idle=setTimeout(()=>{if(ctx&&ctx.state==='running')ctx.suspend().catch(()=>{})},5000);return true}catch(e){return false}}
const decode=n=>buf[n]=buf[n]||file(n).then(a=>a&&new Promise((y,x)=>{const p=ctx.decodeAudioData(a.slice(0),y,x);p&&p.catch&&p.catch(x)})).then(b=>{if(!b){delete buf[n];return null}
  const d=b.getChannelData(0);let i=0;while(i<d.length&&Math.abs(d[i])<.0015)i++;return{b,at:Math.max(0,i/b.sampleRate-.001)}}).catch(()=>{delete buf[n];return null}); // mp3 adds a little silence in front: skip it
function start(s,g){const a=ctx.createBufferSource(),v=ctx.createGain();a.buffer=s.b;v.gain.value=g;a.connect(v);v.connect(out);a.onended=()=>{a.disconnect();v.disconnect()};a.start(0,s.at);return{a,v}}
function play(k){const n=cfg.map[k];if(!active()||n==='none'||D.hidden||!wake())return false;const t=performance.now(),slot=k==='item'?'page':k;
  if(t-(last[slot]||-1e4)<GAP[k]||k!=='ok'&&t-prev<90)return false;run=t-prev<650?Math.min(run+1,4):0;last[slot]=prev=t;const g=k==='ok'?1:Math.pow(.74,run); // many presses in a row: each one softer
  decode(n).then(s=>{if(s&&active()&&performance.now()-t<400)start(s,g*cfg.vol/100)});
  api.log&&api.log(k,n,g);return true}
/* Sound Studio: hear one sound at a volume, whatever the settings are; the one before it stops */
async function preview(n,vol){if(!LIB.includes(n)||!wake())return false;const my=preview.n=(preview.n||0)+1,s=await decode(n);if(!s||my!==preview.n)return false;
  if(cur)try{cur.v.gain.setTargetAtTime(0,ctx.currentTime,.012);cur.a.stop(ctx.currentTime+.08)}catch(e){}cur=start(s,Math.max(0,Math.min(100,vol))/100);return s.b.duration}

/* ---------- what happened? ---------- */
const page=h=>{h=(h||'').replace(/^#/,'');return/^(gallery|arrivals|deals|c-)/.test(h)?'gallery':/^(i-|pg-|profile|admin)/.test(h)?h:'home'},go=p=>play(p.startsWith('i-')?'item':'page');
const wins=()=>['#sov.on','#setp:not([hidden])','.nav nav.open','dialog[open]','#admin.on'].filter(s=>D.querySelector(s));
let was=page(location.hash),said=null; // said: the page a press has already sounded for
addEventListener('click',e=>{if(!e.isTrusted||!e.target.closest)return;acted=true;said=null;if(!active()||e.target.closest('[data-quiet]'))return;const a=e.target.closest('a[href]'),b=e.target.closest('button,.btn,.ico,[data-zoom],#mainimg'),before=wins(),from=page(location.hash);if(!a&&!b||b&&b.disabled)return;wake();
  const to=a&&a.getAttribute('href')[0]==='#'?page(a.hash):null;if(to&&to!==from){said=to;go(to);return}
  setTimeout(()=>{const now=page(location.hash);if(now!==from)go(now);else if(wins().some(w=>!before.includes(w)))play('open');else if(b||to)play('click')},0)},true);
addEventListener('hashchange',()=>{const n=page(location.hash);if(n!==was&&acted&&n!==said)go(n);said=null;was=n}); // the back button too; a press on a link has sounded already, however late a slow phone gets there
D.addEventListener('kyubi:ok',()=>play('ok'));

/* the owner's settings, now and whenever they change; the chosen files (small) are fetched when the page is at rest */
function apply(d){cfg=clean(d);if(!active()){if(ctx)ctx.suspend().catch(()=>{});return}
  const g=()=>{if(active())new Set(Object.values(cfg.map)).forEach(n=>n!=='none'&&file(n))},f=()=>window.requestIdleCallback?requestIdleCallback(g,{timeout:1200}):setTimeout(g,300);D.readyState==='complete'?f():addEventListener('load',f,{once:true})}
const api={apply,clean,preview,LIB,KINDS,get cfg(){return clean(cfg)},log:null};return api})();
