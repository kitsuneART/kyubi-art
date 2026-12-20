/* Standalone replacement for the Claude artifact runtime (window.claude).
   Provides the same interfaces the site uses: db, user, assets, sample.
   LOCAL MODE: data lives in this browser's localStorage only. When Supabase is configured in js/config.js,
   js/kyubi-auth.js provides these services instead and this file only shares the AI helper (see README). */
(()=>{
const CFG=window.KYUBI_CONFIG||{},KEY='kyubi_local_db_v1',cp=o=>JSON.parse(JSON.stringify(o));
let store=null;try{store=JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){}
if(!store)store=cp(window.KYUBI_SEED||{});
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(store))}catch(e){throw Error('Browser storage is full')}};
const ls={},cl=[];
const snap=p=>({exists:p in store,id:p.split('/').pop(),data:()=>cp(store[p])});
const cq=c=>({docs:Object.keys(store).filter(k=>k.startsWith(c+'/')&&k.split('/').length==2).map(snap)});
const fire=p=>{(ls[p]||[]).forEach(f=>f(snap(p)));cl.filter(x=>x[0]==p.split('/')[0]).forEach(x=>x[1](cq(x[0])))};
const db={doc:p=>({get:async()=>snap(p),set:async d=>{store[p]=cp(d);save();fire(p)},delete:async()=>{delete store[p];save();fire(p)},
 onSnapshot:f=>{(ls[p]=ls[p]||[]).push(f);f(snap(p));return()=>{ls[p]=ls[p].filter(x=>x!==f)}}}),
 collection:c=>({onSnapshot:f=>{const e=[c,f];cl.push(e);f(cq(c));return()=>{const i=cl.indexOf(e);if(i>=0)cl.splice(i,1)}}})};
const on=CFG.localAdmin!==false;
const user={me:async()=>on?{id:'local-owner',name:'Local owner',avatarUrl:''}:{id:null,name:'',avatarUrl:''},canEdit:async()=>on,
 profiles:async ids=>Object.fromEntries(ids.map(i=>[i,{name:i=='local-owner'?'Local owner':'User '+String(i).slice(0,6)}]))};
const assets={upload:async b=>({url:await new Promise((r,j)=>{const f=new FileReader();f.onload=()=>r(f.result);f.onerror=j;f.readAsDataURL(b)})})};
async function sample(prompt,o){const tools=(o&&o.tools)||[],msgs=[{role:'user',content:prompt}],ts=tools.map(t=>({name:t.name,description:t.description,input_schema:t.inputSchema}));
 for(let i=0;i<8;i++){const r=await fetch(CFG.aiEndpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:msgs,tools:ts})});if(!r.ok)throw Error('AI endpoint error '+r.status);
  const j=await r.json(),c=j.content||[];msgs.push({role:'assistant',content:c});const calls=c.filter(b=>b.type=='tool_use');
  if(j.stop_reason!='tool_use'||!calls.length)return{text:c.filter(b=>b.type=='text').map(b=>b.text).join('\n')};
  const res=[];for(const k of calls){const t=tools.find(x=>x.name==k.name);try{res.push({type:'tool_result',tool_use_id:k.id,content:String(await t.execute(k.input))})}catch(e){res.push({type:'tool_result',tool_use_id:k.id,content:'Error: '+e.message,is_error:true})}}
  msgs.push({role:'user',content:res})}return{text:''}}
window.KYUBI_AI_SAMPLE=CFG.aiEndpoint?sample:null; // shared with js/kyubi-auth.js
if(window.claude)return; // Supabase is configured: js/kyubi-auth.js already provides the services
window.claude={use:async n=>({db,user,assets,sample:CFG.aiEndpoint?sample:null})[n]||null};
})();
