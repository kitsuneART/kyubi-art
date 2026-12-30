/* KYUBI ART — accounts (Google sign-in) and shared data on Supabase.
   Active only when js/config.js has supabaseUrl + supabaseAnonKey; otherwise the site keeps its local mode (js/claude-shim.js).
   It provides the same services the site already uses — window.claude.use('db' | 'user' | 'assets' | 'sample') — so
   js/app.js works unchanged on top of it:
     user   : me() name/avatar of the signed-in visitor, canEdit() true only for the owner (server table `admins`),
              profiles(ids) public display names of reviewers, signIn() with Google, signOut()
     db     : documents in the `docs` table (path = 'collection/id'), live updates through Supabase Realtime
     assets : image upload to the Storage bucket `images` (owner only)
   Who may read or write what is enforced by the database (Row Level Security, backend/supabase-schema.sql), not here:
   a visitor can only ever touch their own profile and reviews, and only the owner can edit the site.
   The session is kept by the browser (localStorage), so visitors stay signed in when they come back.
   Works on any static hosting (GitHub Pages included): Google returns to this same page. */
(()=>{'use strict';
const CFG=window.KYUBI_CONFIG||{};
if(!CFG.supabaseUrl||!CFG.supabaseAnonKey||window.claude)return;
const SRC=(document.currentScript&&document.currentScript.src)||new URL('js/kyubi-auth.js',location.href).href;
const BACK='kyubi_after_login';

/* ---------- Supabase client (library loaded on demand, ~57 KB gzipped) ---------- */
let ready=null;
function client(){
  if(ready)return ready;
  ready=new Promise((ok,no)=>{
    const go=()=>{try{ok(window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseAnonKey,{auth:{flowType:'pkce',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:'kyubi-auth'}}))}catch(e){no(e)}};
    if(window.supabase&&window.supabase.createClient)return go();
    const s=document.createElement('script');s.src=new URL('vendor/supabase.js',SRC).href;s.onload=go;s.onerror=()=>no(Error('Supabase library failed to load'));document.head.append(s);
  }).then(async sb=>{
    // back from Google: the library exchanges ?code=… for a session; then clean the address bar and return where the visitor was
    const q=new URLSearchParams(location.search);
    if(q.has('code')||q.has('error')){
      await sb.auth.getSession();
      let back='#profile';try{back=sessionStorage.getItem(BACK)||back;sessionStorage.removeItem(BACK)}catch(e){}
      history.replaceState(null,'',location.pathname+back);
      dispatchEvent(new HashChangeEvent('hashchange'));
    }
    // signed in or out in another tab, or the session ended: reload so every part of the page matches
    sb.auth.onAuthStateChange((ev,session)=>{if(!booted)return;const id=(session&&session.user&&session.user.id)||null;if(id!==me.id)setTimeout(()=>location.reload(),0)});
    return sb;
  });
  return ready;
}

/* ---------- user ---------- */
let me={id:null,name:'',avatarUrl:''},booted=false;
const user={
  async me(){
    const sb=await client();const{data}=await sb.auth.getSession();const u=data&&data.session&&data.session.user;
    booted=true;
    if(!u)return me={id:null,name:'',avatarUrl:''};
    const m=u.user_metadata||{};
    me={id:u.id,name:m.full_name||m.name||(u.email||'').split('@')[0],avatarUrl:m.avatar_url||m.picture||''};
    return me;
  },
  // owner only: decided by the server (table `admins`, not reachable by visitors); a failed check means no
  async canEdit(){
    if(!me.id)return false;
    try{const sb=await client();const{data,error}=await sb.rpc('is_admin');return !error&&data===true}catch(e){return false}
  },
  async profiles(ids){
    const sb=await client();const{data,error}=await sb.rpc('member_names',{ids});if(error)throw error;
    return Object.fromEntries((data||[]).map(r=>[r.id,{name:r.name}]));
  },
  async signIn(){
    const sb=await client();
    try{sessionStorage.setItem(BACK,location.hash||'#top')}catch(e){}
    const{error}=await sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname,queryParams:{prompt:'select_account'}}});
    if(error)throw error;
  },
  async signOut(){const sb=await client();await sb.auth.signOut({scope:'local'})}
};

/* ---------- db: documents with live updates ---------- */
const snap=(p,row)=>({exists:!!row,id:p.split('/').pop(),data:()=>row?JSON.parse(JSON.stringify(row.data)):undefined});
const inCol=(c,p)=>p.startsWith(c+'/')&&p.split('/').length===2;
const watchers=new Set();let chan=null;
async function live(){
  if(chan)return;const sb=await client();
  chan=sb.channel('kyubi-docs').on('postgres_changes',{event:'*',schema:'public',table:'docs'},ev=>{
    const p=(ev.new&&ev.new.path)||(ev.old&&ev.old.path);if(!p)return;
    watchers.forEach(w=>w(p));
  }).subscribe();
}
async function getDoc(p){
  // the published site is not in the database yet (or the database cannot be reached): show the exported content
  const fallback=p==='pub/live'&&window.KYUBI_SEED&&window.KYUBI_SEED['pub/live']?{data:window.KYUBI_SEED['pub/live']}:null;
  try{
    const sb=await client();const{data,error}=await sb.from('docs').select('data').eq('path',p).maybeSingle();
    if(error)throw error;
    return data||fallback;
  }catch(e){if(fallback)return fallback;throw e}
}
async function getCol(c){
  const sb=await client();const{data,error}=await sb.from('docs').select('path,data').like('path',c+'/%');if(error)throw error;
  return{docs:(data||[]).filter(r=>inCol(c,r.path)).map(r=>snap(r.path,r))};
}
function watch(match,load,cb,err){
  let on=true,t=0;
  const run=()=>load().then(v=>{if(on)cb(v)},e=>{if(on&&err)err(e)});
  const w=p=>{if(match(p)){clearTimeout(t);t=setTimeout(run,60)}};
  watchers.add(w);run();live().catch(()=>{});
  return()=>{on=false;watchers.delete(w)};
}
const db={
  doc:p=>({
    get:async()=>snap(p,await getDoc(p)),
    async set(d){
      const sb=await client();const{error}=await sb.from('docs').upsert({path:p,data:d,updated_at:new Date().toISOString()});if(error)throw error;
      watchers.forEach(w=>w(p)); // update this page at once, without waiting for Realtime
    },
    async delete(){const sb=await client();const{error}=await sb.from('docs').delete().eq('path',p);if(error)throw error;watchers.forEach(w=>w(p))},
    onSnapshot:(cb,err)=>{
      // the published site: if the database is slow to answer (it retries for several seconds when unreachable),
      // show the exported content after a moment instead of an empty page, then switch as soon as it answers
      let got=false;const seed=p==='pub/live'&&window.KYUBI_SEED&&window.KYUBI_SEED['pub/live'];
      const t=seed&&setTimeout(()=>{if(!got)cb(snap(p,{data:seed}))},2500);
      return watch(x=>x===p,async()=>snap(p,await getDoc(p)),v=>{got=true;clearTimeout(t);cb(v)},err);
    }
  }),
  // functions of the database: reviews are checked and published there, never written directly (backend/moderation.sql)
  async rpc(name,args){const sb=await client();const{data,error}=await sb.rpc(name,args||{});if(error)throw error;return data},
  touch(p){watchers.forEach(w=>w(p))},
  collection:c=>({onSnapshot:(cb,err)=>watch(x=>inCol(c,x),()=>getCol(c),cb,err)})
};

/* ---------- assets: owner uploads images to Storage ---------- */
const assets={async upload(blob){
  const sb=await client();
  const ext=blob.type==='model/gltf-binary'?'glb':(blob.type&&blob.type.split('/')[1]||'bin').replace(/[^a-z0-9]/g,'').slice(0,5)||'bin';
  const path=`u/${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}.${ext}`;
  const{error}=await sb.storage.from('images').upload(path,blob,{contentType:blob.type||undefined,cacheControl:'31536000',upsert:false});if(error)throw error;
  return{url:sb.storage.from('images').getPublicUrl(path).data.publicUrl};
}};

window.claude={use:async n=>{
  if(n==='sample')return window.KYUBI_AI_SAMPLE||null;
  if(n==='db'||n==='user'||n==='assets'){try{await client()}catch(e){console.warn('KYUBI auth:',e.message);return null}}
  return({db,user,assets})[n]||null;
}};
window.KYUBI_AUTH=true;
})();
