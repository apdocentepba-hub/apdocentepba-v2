// Execute the exact active-derived email sweep and selected helpers; synthetic dependencies only.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {stageRegistrationResponse} from './apd-core-register-redaction.mjs';
import {stageCoreLogout} from './apd-core-logout-stage.mjs';
import {stageEmailRefreshGuard} from './apd-core-email-refresh-guard.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
const expected='5db129070e09ddddb3c19f61715a5a3d9985f65e7d01c0126534851ccf897f6a';
export async function verifyCoreEmailRuntime(source,expectedPin=expected){
 assert.ok(sha(source)===expectedPin,'Unknown core candidate');
 const named=name=>{
  const re=new RegExp('^(?:async )?function '+name+'\\(','gm'),matches=[...source.matchAll(re)];
  assert.equal(matches.length,1,'Ambiguous function');
  const start=matches[0].index,end=source.indexOf('\n__name('+name+',',start);
  assert.ok(end>start,'Missing function boundary');return source.slice(start,end);
 };
 const names=['apdAbcOfferDeadlineAuditV1','apdStoredAbcOfferOpenAuditV1','apdDigestReservationConfirmedAuditV1','apdFilterStoredCommercialV1'];
 // Generated guard helpers precede the compiled module and have no __name markers.
 const extractGuard=(name,next)=>{const start=source.indexOf('function '+name+'(');const end=source.indexOf('\nfunction '+next+'(',start);assert.ok(start>=0&&end>start);return source.slice(start,end);};
 // Isolate only individual function declarations via brace-balanced JS evaluation:
 // generated declarations terminate at their own unindented closing brace.
 const guard=name=>{const start=source.indexOf('function '+name+'(');const end=source.indexOf('\n}',start);assert.ok(start>=0&&end>start);return source.slice(start,end+2);};
 const code=names.map(guard).concat(['runEmailAlertsSweep','buildEmailDigestDedupeKey','buildEmailAlertKey','reserveEmailDigestDeliveryLog','finishEmailDigestDeliveryLog','extractBrevoMessageId','isSupabaseDuplicateError','enviarMailBrevo','markEmailAlertsAsEmailed','clampInt'].map(named)).join('\n');
 const uid='11111111-1111-4111-8111-111111111111';
 const now=Date.parse('2026-12-03T17:00:00Z');
 const offer=(id,finoferta='2026-12-03T15:00:00Z',estado='PUBLICADA')=>({id,offer_id:'fixture-'+id,offer_payload:{cargo:'MAT',source_offer_key:'fixture-'+id,estado,finoferta},last_seen_at:'2026-12-03T16:00:00Z'});
 function fixture({rows=[offer(1)],reservation='ok',provider='ok',active=true,plan=true,optOut=false,expireBeforeSend=false,refreshUnconfirmed=false}={}){
  let clock=now,attempts=0,marked=0,reserved=0,finalized=0,unexpected=0;const sent=[],logs=[],keys=new Set();
  const user={id:uid,nombre:'Fixture',email:'test@example.invalid',activo:active};
  const response=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json'}});
  const ctx=vm.createContext({
   Date:class extends Date{constructor(...a){super(...(a.length?a:[clock]));}static now(){return clock;}},
   Intl,URL,console:{error(){},log(){},warn(){}},setTimeout,clearTimeout,
   ...Object.fromEntries([...new Set(code.match(/\b__name2*\b/g)||[])].map(n=>[n,x=>x])),
   getChannelStateStore:()=>null,loadUsersMapByIds:async()=>new Map([[uid,user]]),
   supabaseSelect:async(_env,q)=>{if(q.startsWith('user_preferences?'))return optOut?[]:[{user_id:uid}];if(q.startsWith('user_offer_state?'))return rows;unexpected++;throw Error('Unknown fixture query');},
   resolverPlanUsuario:async()=>({plan:{code:'COMPLETO'},subscription:{plan_code:'COMPLETO'}}),
   isPlanActivo:()=>plan,getPlanCodeValue:()=> 'COMPLETO',canShowPidForPlan:()=>true,
   refreshEmailUserOfferStateFromAbc:async()=>refreshUnconfirmed?{ok:false}:optOut?{ok:true,skipped:true,reason:'email_preferences_disabled',total:0}:{ok:true,refreshed:true},
   // The exact sweep runs; ABC refresh, normalization, PID projection and HTML rendering are fixtures.
   normalizeOfferPayload:p=>p,applyPidVisibilityToAlerts:p=>p,
   buildDigestHtml:items=>{if(expireBeforeSend)clock+=3600000;return JSON.stringify(items);},
   supabaseInsertReturning:async(_env,table,row)=>{
    assert.equal(table,'notification_delivery_logs');reserved++;
    if(reservation==='fail')throw Error('fixture failure');
    if(reservation==='missing')return [];
    if(keys.has(row.dedupe_key))throw Error('23505 duplicate key');
    keys.add(row.dedupe_key);logs.push({id:123,...row});return [{id:123}];
   },
   supabasePatchById:async(_env,table,id,p)=>{if(table==='notification_delivery_logs'){assert.equal(id,123);finalized++;Object.assign(logs[0],p);}else if(table==='user_offer_state'){marked++;assert.ok(rows.some(r=>r.id===id));}else{unexpected++;throw Error('Unknown fixture patch');}},
   supabaseInsert:async()=>{unexpected++;throw Error('Unreserved send logging');},
   fetch:async(url,init)=>{assert.equal(String(url),'https://api.brevo.com/v3/smtp/email');assert.equal(init.method,'POST');assert.equal(init.headers['api-key'],'fixture-provider-only');attempts++;const payload=JSON.parse(init.body);assert.equal(payload.to[0].email,user.email);sent.push(payload);return provider==='ok'?response({messageId:'fixture-message'},201):response({error:'fixture rejected'},503);}
  },{codeGeneration:{strings:false,wasm:false}});
  vm.runInContext(code,ctx,{timeout:3000});
  const env=Object.freeze({BREVO_API_KEY:'fixture-provider-only',BREVO_FROM_EMAIL:'sender@example.invalid'});
  return {run:options=>ctx.runEmailAlertsSweep(env,{source:'cron',slot_key:'2026-12-03_14',target_user_id:uid,...options}),sent,logs,get attempts(){return attempts},get marked(){return marked},get reserved(){return reserved},get finalized(){return finalized},get unexpected(){return unexpected}};
 }
 const results=[];
 const check=async(name,fn)=>{try{await fn();results.push({name,pass:true});}catch(e){results.push({name,pass:false,kind:e.name,missing:e.name==='ReferenceError'?/^([A-Za-z_$][\w$]*) is not defined$/.exec(e.message)?.[1]||'unknown':undefined,actual:typeof e.actual==='number'?e.actual:undefined,expected:typeof e.expected==='number'?e.expected:undefined});}};
 await check('valid published offer sends once and marks delivery',async()=>{const f=fixture();const r=await f.run();assert.equal(r.sent_count,1);assert.equal(f.attempts,1);assert.equal(f.marked,1);assert.equal(f.finalized,1);assert.equal(f.logs[0].status,'sent_alert_digest');assert.equal(f.unexpected,0);});
 await check('expired closed or missing deadline offers excluded',async()=>{const f=fixture({rows:[offer(1,'2026-12-03T14:00:00Z'),offer(2,'2026-12-03T15:00:00Z','CERRADA'),offer(3,'')]});assert.equal((await f.run()).sent_count,0);assert.equal(f.attempts,0);assert.equal(f.reserved,0);});
 await check('mixed offers send only current offer',async()=>{const f=fixture({rows:[offer(1),offer(2,'2026-12-03T14:00:00Z')]});assert.equal((await f.run()).notified_alerts_count,1);assert.equal(f.marked,1);assert.ok(!f.sent[0].htmlContent.includes('fixture-2'));});
 await check('repeat reservation prevents duplicate provider delivery',async()=>{const f=fixture();await f.run();await f.run();assert.equal(f.attempts,1);assert.equal(f.reserved,2);});
 await check('failed or unconfirmed reservation blocks provider',async()=>{for(const reservation of ['fail','missing']){const f=fixture({reservation});assert.equal((await f.run()).sent_count,0);assert.equal(f.attempts,0);}});
 await check('deadline crossed after rendering prevents provider call',async()=>{const f=fixture({expireBeforeSend:true});assert.equal((await f.run()).sent_count,0);assert.equal(f.attempts,0);assert.equal(f.finalized,1);});
 await check('provider failure does not mark offers sent',async()=>{const f=fixture({provider:'fail'});assert.equal((await f.run()).sent_count,0);assert.equal(f.attempts,1);assert.equal(f.marked,0);assert.equal(f.logs[0].status,'failed_alert_digest');});
 await check('inactive user or plan never receives alerts',async()=>{for(const opts of [{active:false},{plan:false}]){const f=fixture(opts);await f.run();assert.equal(f.attempts,0);}});
 await check('email opt-out blocks cached offers even in targeted sweep',async()=>{const f=fixture({optOut:true});await f.run();assert.equal(f.attempts,0);});
 await check('unconfirmed refresh never sends cached offers',async()=>{const f=fixture({refreshUnconfirmed:true});await f.run();assert.equal(f.attempts,0);assert.equal(f.reserved,0);});
 await check('dry run does not reserve or call provider',async()=>{const f=fixture();await f.run({dry_run:true});assert.equal(f.attempts,0);assert.equal(f.reserved,0);});
 return {passed:results.every(r=>r.pass),results,exactSweepExecuted:true,fullModuleExecuted:false,providerSimulated:true,abcSimulated:true,productionWrites:0,externalNetwork:false};
}
try{const raw=readFileSync(process.argv[2],'utf8');const source=stageCoreLogout(stageRegistrationResponse(raw).candidate).candidate;const baseline=await verifyCoreEmailRuntime(source);console.log('APD_CORE_EMAIL_BASELINE '+JSON.stringify(baseline));const {candidate,...report}=stageEmailRefreshGuard(source);console.log('APD_CORE_EMAIL_REFRESH_GUARD '+JSON.stringify(report));const r=await verifyCoreEmailRuntime(candidate,report.candidateSha256);console.log('APD_CORE_EMAIL_QA '+JSON.stringify(r));if(!r.passed)process.exitCode=1;}catch{console.error('APD_CORE_EMAIL_QA_BLOCKED (sanitized)');process.exitCode=1;}
