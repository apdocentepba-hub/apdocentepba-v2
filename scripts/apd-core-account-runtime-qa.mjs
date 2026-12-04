// Full Worker module, synthetic accounts and database only. No external calls.
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {webcrypto,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {stageRegistrationResponse} from './apd-core-register-redaction.mjs';
import {stageCoreLogout} from './apd-core-logout-stage.mjs';
const pin='53207124e186821f42748701ab6fc6341d87a36c13ea5b1196ac5f9f5ebf7667';
export async function verifyCoreAccountRuntime(source,expectedPin=pin,{logout=false}={}){
 assert.ok(createHash('sha256').update(source).digest('hex')===expectedPin,'Unreviewed candidate');
 const origin='https://fixture.invalid',key='synthetic-db-only';
 const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
 const C='33333333-3333-4333-8333-333333333333';
 const now=Date.now(),future=new Date(now+86400000).toISOString(),past=new Date(now-86400000).toISOString();
 const users=[{id:A,email:'a@example.invalid',nombre:'Fixture A',apellido:'Test',activo:true,es_admin:false,password_hash:'fixture-a-not-a-real-hash'},{id:B,email:'b@example.invalid',nombre:'Fixture B',apellido:'Test',activo:true,es_admin:false,password_hash:'fixture-b-not-a-real-hash'}];
 const sessions=[{token:'fixture-a',user_id:A,activo:true,expires_at:future},{token:'fixture-b',user_id:B,activo:true,expires_at:future},{token:'fixture-expired',user_id:A,activo:true,expires_at:past},{token:'fixture-null',user_id:A,activo:true,expires_at:null},{token:'fixture-disabled',user_id:B,activo:false,expires_at:future}];
 const preferences=[{user_id:A,distrito_principal:'AVELLANEDA',otros_distritos:[],cargos:['MAT'],materias:[],niveles:[],turnos:[],alertas_activas:false,alertas_email:false},{user_id:B,distrito_principal:'QUILMES',otros_distritos:[],cargos:['FIS'],materias:[],niveles:[],turnos:[],alertas_activas:false,alertas_email:false}];
 const subscriptions=[A,B].map(user_id=>({id:randomUUID(),user_id,plan_code:'FREE',status:'ACTIVE',source:'apd_free_verified',started_at:past}));
 const catalog=[['FREE',0,0,1,1],['TRIAL_14D',0,14,5,10],['COMPLETO',2000,0,5,10]].map(([code,price_ars,trial_days,max_distritos,max_cargos])=>({code,nombre:code,price_ars,trial_days,max_distritos,max_cargos,is_active:true,public_visible:code!=='TRIAL_14D',feature_flags:{email:true,telegram:true,whatsapp:code!=='FREE'}}));
 const tables={users,sessions,user_preferences:preferences,user_subscriptions:subscriptions,subscription_plans:catalog,apd_commercial_release_control:[{enrollment_open:true}]};
 let externalBlocked=0,unexpected=0,writes=0;const unknownNames=new Set();let enrollment=true,failSessionPatch=false;
 const requests=[];
 const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json'}});
 const matches=(row,q)=>[...q].every(([k,v])=>{if(v.startsWith('eq.'))return String(row[k])===v.slice(3);if(v.startsWith('ilike.'))return String(row[k]||'').toLowerCase()===v.slice(6).toLowerCase();return true;});
 const project=(rows,q)=>{const select=q.get('select');return select&&select!=='*'?rows.map(r=>Object.fromEntries(select.split(',').filter(k=>Object.hasOwn(r,k)).map(k=>[k,r[k]]))):rows;};
 const fetchFixture=async(input,init={})=>{
  const u=new URL(typeof input==='string'||input instanceof URL?input:input.url);
  if(u.origin!==origin){externalBlocked++;return json({ok:false},503);}
  if(!u.pathname.startsWith('/rest/v1/')){unexpected++;return json({},500);}
  assert.ok(new Headers(init.headers).get('authorization')==='Bearer '+key,'Fixture authentication');
  const name=u.pathname.slice('/rest/v1/'.length),method=String(init.method||'GET').toUpperCase();
  requests.push({name,method});
  if(method==='POST'&&name==='rpc/apd_claim_complete_trial'){
   writes++;const {p_user_id:id}=JSON.parse(init.body);
   if(!users.some(u=>u.id===id&&u.activo===true))return json({ok:false,reason:'account_unavailable'});
   if(!enrollment)return json({ok:false,reason:'release_paused'});
   if(subscriptions.some(r=>r.user_id===id))return json({ok:false,reason:'existing_history'});
   const end=new Date(Date.now()+336*3600000).toISOString();
   subscriptions.push({id:randomUUID(),user_id:id,plan_code:'TRIAL_14D',status:'ACTIVE',source:'trial_complete_14d',started_at:new Date().toISOString(),trial_ends_at:end});
   return json({ok:true,plan_code:'TRIAL_14D',trial_ends_at:end});
  }
  if(method==='POST'&&name==='rpc/apd_save_free_preferences'){
   writes++;const {p_user_id:id,p_expected:expected,p_next:next}=JSON.parse(init.body);
   if(next?.user_id!==id||expected!==null&&expected?.user_id!==id)return json({ok:false,reason:'invalid_payload'});
   if(!users.some(u=>u.id===id&&u.activo===true))return json({ok:false,reason:'account_unavailable'});
   let row=preferences.find(r=>r.user_id===id);
   if(JSON.stringify(row??null)!==JSON.stringify(expected))return json({ok:false,reason:'conflict'});
   if(row)Object.assign(row,next);else{row={...next};preferences.push(row);}
   return json({ok:true,preferences:row});
  }
  const rows=tables[name];
  if(!rows){unexpected++;unknownNames.add(/^[a-z0-9_]+(?:\/[a-z0-9_]+)?$/.test(name)?name:'unrecognized');return json({},500);}
  if(method==='GET')return json(project(rows.filter(r=>matches(r,u.searchParams)),u.searchParams));
  if(method==='POST'||method==='PATCH'){
   writes++;
   const raw=JSON.parse(init.body),items=Array.isArray(raw)?raw:[raw];
   if(method==='PATCH'){if(name==='sessions'&&failSessionPatch)return json({ok:false},503);const found=rows.filter(r=>matches(r,u.searchParams));for(const row of found)Object.assign(row,raw);return json(found);}
   const result=[];
   for(const item of items){
    if(name==='users'){if(users.some(x=>x.email===item.email))return json({code:'23505'},409);const row={...item,id:C};users.push(row);result.push(row);}
    else if(name==='sessions'||name==='user_subscriptions'){const row={id:randomUUID(),...item};rows.push(row);result.push(row);}
    else if(name==='user_preferences'){let row=rows.find(x=>x.user_id===item.user_id);if(row)Object.assign(row,item);else{row={...item};rows.push(row);}result.push(row);}
    else{unexpected++;return json({},500);}
   }
   return json(result,201);
  }
  unexpected++;return json({},500);
 };
 const context=vm.createContext({URL,URLSearchParams,Request,Response,Headers,TextEncoder,TextDecoder,AbortController,AbortSignal,crypto:webcrypto,atob,btoa,structuredClone,fetch:fetchFixture,setTimeout,clearTimeout,console:{log(){},warn(){},error(){},info(){},debug(){}}},{codeGeneration:{strings:false,wasm:false}});
 const module=new vm.SourceTextModule(source,{context,identifier:'apd-core-runtime-fixture.mjs',importModuleDynamically:async()=>{throw Error('External import forbidden');}});
 await module.link(async()=>{throw Error('External import forbidden');});await module.evaluate({timeout:3000});
 const worker=module.namespace.default;assert.equal(typeof worker?.fetch,'function');
 const env=Object.freeze({SUPABASE_URL:origin,SUPABASE_SERVICE_ROLE_KEY:key});
 const call=async(path,{method='GET',token,body}={})=>{
  const headers=new Headers({Origin:'https://alertasapd.com.ar'});if(token)headers.set('Authorization','Bearer '+token);if(body!==undefined)headers.set('Content-Type','application/json');
  const pending=[];let timer;
  try{
   const res=await Promise.race([worker.fetch(new Request(origin+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)}),env,{waitUntil:p=>pending.push(Promise.resolve(p)),passThroughOnException:()=>{throw Error('Pass through forbidden');}}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Fixture timeout')),8000);})]);
   const data=await res.json().catch(()=>null);await Promise.allSettled(pending);return {status:res.status,data};
  }finally{clearTimeout(timer);}
 };
 const results=[],diagnostics={};
 const check=async(name,fn)=>{try{await fn();results.push({name,pass:true});}catch(e){results.push({name,pass:false,kind:e.name,actual:typeof e.actual==='number'?e.actual:undefined,expected:typeof e.expected==='number'?e.expected:undefined});}};
 const rejectPrivate=async(path,token)=>{const r=await call(path,{token});assert.ok([401,403].includes(r.status),'Private request not denied');};
 await check('anonymous private profile and preferences denied',async()=>{await rejectPrivate('/api/account/profile');await rejectPrivate('/api/account/preferences');});
 await check('invalid expired null and disabled sessions denied',async()=>{for(const token of ['fixture-unknown','fixture-expired','fixture-null','fixture-disabled'])await rejectPrivate('/api/account/preferences',token);});
 await check('profile ownership and no password hash',async()=>{const r=await call('/api/account/profile?user_id='+B,{token:'fixture-a'});assert.equal(r.status,200);assert.equal(r.data.user.id,A);assert.ok(!JSON.stringify(r.data).includes('password_hash'));});
 await check('two accounts read only their own preferences',async()=>{for(const [token,id,other,district] of [['fixture-a',A,B,'AVELLANEDA'],['fixture-b',B,A,'QUILMES']]){const r=await call('/api/account/preferences?user_id='+other,{token});assert.equal(r.status,200);assert.equal(r.data.preferences.user_id,id);assert.equal(r.data.preferences.distrito_principal,district);}});
 await check('anonymous alert read denied',async()=>{await rejectPrivate('/api/mis-alertas?user_id='+B);});
 await check('cross-account alert read denied or bound to session',async()=>{const r=await call('/api/mis-alertas?user_id='+B,{token:'fixture-a'});assert.ok([400,401,403].includes(r.status)||r.status===200&&!JSON.stringify(r.data).includes(B));});
 await check('anonymous preferences mutation denied',async()=>{const before=writes;const r=await call('/api/guardar-preferencias',{method:'POST',body:{user_id:B,preferencias:{distrito_principal:'WILDE',alertas_activas:false}}});assert.ok([401,403].includes(r.status));assert.equal(writes,before);});
 await check('cross-account preferences mutation denied or owner-bound',async()=>{const snapshot=JSON.stringify(preferences.find(r=>r.user_id===B));const r=await call('/api/guardar-preferencias',{method:'POST',token:'fixture-a',body:{user_id:B,preferencias:{distrito_principal:'WILDE',alertas_activas:false}}});diagnostics.crossPreferenceStatus=r.status;diagnostics.crossPreferenceChanged=JSON.stringify(preferences.find(r=>r.user_id===B))!==snapshot;assert.ok([200,400,401,403,409].includes(r.status));assert.equal(diagnostics.crossPreferenceChanged,false);});
 const reg={nombre:'Fixture',apellido:'New',email:'new@example.invalid',password:'Synthetic-only-42!',celular:''};
 let registered=false;
 await check('register synthetic account',async()=>{const r=await call('/api/register',{method:'POST',body:reg});registered=users.some(u=>u.email===reg.email);diagnostics.registrationStatus=r.status;diagnostics.registrationCreated=registered;diagnostics.credentialFieldReturned=JSON.stringify(r.data).includes('password_hash')||JSON.stringify(r.data).includes(reg.password);assert.ok([200,201].includes(r.status));assert.equal(r.data.ok,true);assert.ok(registered);assert.ok(users.find(u=>u.email===reg.email).password_hash!==reg.password);assert.equal(diagnostics.credentialFieldReturned,false,'Registration exposed credential material');});
 await check('duplicate registration rejected',async()=>{assert.ok(registered);const r=await call('/api/register',{method:'POST',body:reg});assert.equal(r.status,409);assert.equal(users.filter(u=>u.email===reg.email).length,1);});
 await check('registration grants current 14-day trial or verified free, never legacy 7-day',async()=>{assert.ok(registered);const rows=subscriptions.filter(r=>r.user_id===C);assert.ok(rows.length>0);assert.ok(rows.every(r=>['TRIAL_14D','FREE'].includes(r.plan_code)));});
 await check('registered account login issues working session',async()=>{assert.ok(registered);const r=await call('/api/login',{method:'POST',body:{email:reg.email,password:reg.password}});diagnostics.loginStatus=r.status;assert.equal(r.status,200);assert.ok(typeof r.data.session_token==='string'&&r.data.session_token.length>=32);const p=await call('/api/account/profile',{token:r.data.session_token});assert.equal(p.status,200);assert.equal(p.data.user.id,C);});
 await check('incorrect password denied',async()=>{const r=await call('/api/login',{method:'POST',body:{email:reg.email,password:'wrong-fixture-password'}});assert.ok([400,401,403].includes(r.status));assert.ok(!r.data?.session_token);});
 if(logout){
  await check('logout rejects anonymous and non-POST without writes',async()=>{const before=writes;assert.equal((await call('/api/account/logout',{method:'POST'})).status,401);assert.equal((await call('/api/account/logout',{token:'fixture-a'})).status,405);assert.equal(writes,before);});
  await check('logout revokes only the current session and denies subsequent access',async()=>{
   const first=await call('/api/login',{method:'POST',body:{email:reg.email,password:reg.password}});
   const second=await call('/api/login',{method:'POST',body:{email:reg.email,password:reg.password}});
   const t=first.data?.session_token,other=second.data?.session_token;
   assert.ok(t&&other&&t!==other);
   const result=await call('/api/account/logout',{method:'POST',token:t,body:{user_id:B}});
   assert.equal(result.status,200);assert.equal(result.data.ok,true);
   assert.equal(sessions.find(s=>s.token===t).activo,false);
   assert.equal((await call('/api/account/profile',{token:t})).status,401);
   assert.equal((await call('/api/account/profile',{token:other})).status,200);
   assert.equal((await call('/api/account/profile',{token:'fixture-b'})).status,200);
   assert.equal((await call('/api/account/logout',{method:'POST',token:t})).status,401);
  });
  await check('logout reports unconfirmed database failure without false success',async()=>{
   failSessionPatch=true;try{
    const r=await call('/api/account/logout',{method:'POST',token:'fixture-a'});
    assert.equal(r.status,503);assert.equal(r.data.ok,false);
    assert.equal(sessions.find(s=>s.token==='fixture-a').activo,true);
   }finally{failSessionPatch=false;}
  });
 }
 return {passed:results.every(r=>r.pass)&&unexpected===0,results,diagnostics,unknownFixtureEndpoints:[...unknownNames],unexpectedFixtureRequests:unexpected,blockedExternalAttempts:externalBlocked,syntheticWrites:writes,productionWrites:0,externalNetwork:false,fullModuleExecuted:true,scheduledInvoked:false};
}
if(process.argv.length===3||process.argv.length===4){
 try{const input=readFileSync(process.argv[2],'utf8');let source=input,expected=pin;if(['--register-redacted','--logout'].includes(process.argv[3])){const {candidate,...report}=stageRegistrationResponse(input);source=candidate;expected=report.candidateSha256;console.log('APD_CORE_REGISTER_REDACTION '+JSON.stringify(report));}else if(process.argv.length!==3)throw Error('Unknown QA option');const logout=process.argv[3]==='--logout';if(logout){const {candidate,...report}=stageCoreLogout(source);source=candidate;expected=report.candidateSha256;console.log('APD_CORE_LOGOUT '+JSON.stringify(report));}const r=await verifyCoreAccountRuntime(source,expected,{logout});console.log('APD_CORE_RUNTIME '+JSON.stringify(r));if(!r.passed)process.exitCode=1;}
 catch{console.error('APD_CORE_RUNTIME_BLOCKED (sanitized)');process.exitCode=1;}
}
