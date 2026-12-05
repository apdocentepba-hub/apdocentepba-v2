// Owner-authorized promotion of exactly one already-uploaded WhatsApp version.
// No migration, secret mutation, cron mutation, provider send, or force deployment.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const repo='apdocentepba-hub/apdocentepba-v2';
const branch='refs/heads/lab/chatgpt-v2-reconciliation-20261204';
const worker='ancient-wildflower-cd37';
const prior='8dd0369a-b6bc-4924-952c-d82ceeb05af1';
const target='f4666caa-a27c-4bcb-8481-4b207c53affe';
const priorHash='a8591683e867542d504c2e91243b036b3b0c886f9bb361fc23c1dd79ebf22c85';
const targetHash='89b833d54413ce19e10e9081a084c7332f6c555b4d8840872e3a6a9e0675c433';
const origin='https://ancient-wildflower-cd37.apdocentepba.workers.dev';
const crons=['0 01 * * *','0 17 * * *','0 21 * * *','1-59/2 * * * *'].sort();
const sha=b=>createHash('sha256').update(b).digest('hex');
const eq=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null);
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let phase='init';
async function main(){
 assert.equal(process.env.GITHUB_REPOSITORY,repo);
 assert.equal(process.env.GITHUB_REF,branch);
 assert.equal(process.env.GITHUB_EVENT_NAME,'push');
 const token=process.env.CLOUDFLARE_API_TOKEN;
 assert.ok(token,'Missing token');
 let endpoint='', posts=0;
 async function cf(path,body){
  assert.ok(path.startsWith('/accounts')&&!path.includes('..'));
  if(body!==undefined){
   assert.ok(endpoint&&path===endpoint);
   assert.equal(body.strategy,'percentage');
   assert.equal(body.versions.length,1);
   assert.equal(body.versions[0].percentage,100);
   assert.equal(body.versions[0].version_id,posts===0?target:prior);
   assert.ok(++posts<=2);
  }
  const r=await fetch('https://api.cloudflare.com/client/v4'+path,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'error',signal:AbortSignal.timeout(20000)});
  const j=await r.json().catch(()=>null);
  if(!r.ok||j?.success!==true){
   console.log('APD_CF_REQUEST_FAILED '+JSON.stringify({method:body===undefined?'GET':'POST',status:r.status,codes:(j?.errors||[]).map(e=>Number(e.code)).filter(Number.isFinite)}));
   throw Error('Cloudflare request failed');
  }
  return j.result;
 }
 const accounts=await cf('/accounts?per_page=50');
 const account=String(process.env.CLOUDFLARE_ACCOUNT_ID||'').trim()||(accounts?.length===1?accounts[0].id:'');
 assert.ok(/^[a-f0-9]{32}$/.test(account)&&accounts.some(a=>a.id===account));
 const root='/accounts/'+account+'/workers/';
 endpoint=root+'scripts/'+worker+'/deployments';
 const vr=root+'workers/'+worker+'/versions';
 async function active(){
  const d=(await cf(endpoint))?.deployments?.[0];
  const v=d?.versions?.filter(x=>Number(x.percentage)>0);
  assert.ok(d?.id&&v?.length===1&&Number(v[0].percentage)===100,'Unexpected active traffic');
  return {deployment:d.id,version:v[0].version_id};
 }
 async function cron(){
  const r=await cf(root+'scripts/'+worker+'/schedules');
  const c=Array.isArray(r)?r:r?.schedules||r?.crons;
  assert.deepEqual(c?.map(x=>typeof x==='string'?x:x.cron).sort(),crons);
 }
 async function version(id,hash){
  const d=await cf(vr+'/'+id+'?include=modules');
  assert.equal(d.id,id);
  assert.ok(d.modules?.length===1&&d.main_module===d.modules[0].name);
  assert.equal(sha(Buffer.from(d.modules[0].content_base64,'base64')),hash);
  return d;
 }
 const body=id=>({strategy:'percentage',versions:[{version_id:id,percentage:100}]});
 const probe=async(path,method='GET',headers={},requestBody)=>{
  const u=new URL(path,origin);
  const r=await fetch(u,{method,headers:{'Cache-Control':'no-cache',...headers},...(requestBody===undefined?{}:{body:requestBody}),redirect:'error',signal:AbortSignal.timeout(12000)});
  return {status:r.status,json:await r.json().catch(()=>null)};
 };
 async function healthy(){
  const v=await probe('/api/version');
  assert.equal(v.status,200);
  assert.ok(v.json&&typeof v.json==='object');
  const x=await probe('/api/whatsapp/webhook','POST',{'Content-Type':'application/json'},'{}');
  assert.equal(x.status,401);assert.equal(x.json?.error,'invalid_signature');
  const y=await probe('/api/whatsapp/webhook','POST',{'Content-Type':'application/json','X-Hub-Signature-256':'sha256='+'0'.repeat(64)},'{}');
  assert.equal(y.status,401);assert.equal(y.json?.error,'invalid_signature');
 }
 phase='preflight';
 const before=await active();assert.equal(before.version,prior,'Unexpected baseline; do not redeploy');
 await cron();
 const old=await version(prior,priorHash),next=await version(target,targetHash);
 assert.equal(old.bindings.length,29);assert.equal(next.bindings.length,30);
 assert.ok(!old.bindings.some(b=>b.name==='WHATSAPP_APP_SECRET'));
 const inv=b=>b.map(x=>x.name+':'+x.type).sort();
 assert.deepEqual(inv(next.bindings),[...inv(old.bindings),'WHATSAPP_APP_SECRET:secret_text'].sort());
 for(const b of old.bindings){
  const n=next.bindings.find(x=>x.name===b.name);
  if(b.type==='plain_text')assert.ok(b.text===n.text);
  if(b.type==='kv_namespace')assert.ok((b.namespace_id||b.id)===(n.namespace_id||n.id));
 }
 for(const k of ['compatibility_date','compatibility_flags','limits','placement','usage_model','main_module'])assert.ok(eq(old[k],next[k]));
 const list=await cf(vr+'?per_page=50'),versions=Array.isArray(list)?list:list?.versions;
 assert.ok(versions?.some(v=>v.id===target)&&versions?.some(v=>v.id===prior));
 assert.ok(next.urls?.length>0);
 for(const raw of next.urls){
  const u=new URL(raw);assert.ok(u.protocol==='https:'&&u.hostname.endsWith('-'+worker+'.apdocentepba.workers.dev')&&!u.username&&!u.password&&!u.port);
  const p=await fetch(new URL('/api/version',u),{redirect:'error',signal:AbortSignal.timeout(12000)});
  assert.equal(p.status,403);assert.equal((await p.json()).error,'version_url_disabled');
 }
 const baseline=await probe('/api/version');assert.equal(baseline.status,200);assert.ok(baseline.json&&typeof baseline.json==='object');
 assert.deepEqual(await active(),before);
 console.log('APD_WA_PROMOTION_PRECHECK '+JSON.stringify({prior,target,hashes:'PASS',bindings:30,crons:4,rollbackAvailable:true,versionUrlGuard:'PASS'}));
 let created=null;
 try{
  phase='promotion';
  created=await cf(endpoint,body(target));
  assert.ok(created?.id);
  console.log('APD_WA_PROMOTION_REQUEST_CONFIRMED '+JSON.stringify({deployment:created.id,target}));
  phase='postcheck';
  let verified=false;
  for(let i=0;i<5;i++){
   const now=await active();
   assert.ok(now.deployment===created.id||now.deployment===before.deployment,'Concurrent deployment');
   if(now.deployment===created.id){
    assert.equal(now.version,target);
    try{await cron();await healthy();verified=true;break;}catch{}
   }
   if(i<4)await delay(2500);
  }
  assert.ok(verified,'Post-deployment checks failed');
  assert.deepEqual(await active(),{deployment:created.id,version:target});
  await cron();
  console.log('APD_WA_PRODUCTION_PASS '+JSON.stringify({version:target,previousVersion:prior,deployment:created.id,trafficPercent:100,crons:4,bindings:30,invalidSignatureRejected:true,versionEndpoint:'PASS',providerMessagesSent:0,databaseMigrations:0,realWhatsAppTestPending:true}));
 }catch{
  console.log('APD_WA_POSTCHECK_FAILED '+JSON.stringify({phase,promotionResponseReceived:!!created?.id}));
  phase='rollback';
  const now=await active();
  if(now.version===prior){
   console.log('APD_WA_BASELINE_ACTIVE '+JSON.stringify({version:prior,trafficPercent:100}));
  }else if(now.version===target&&created?.id&&now.deployment===created.id){
   const restored=await cf(endpoint,body(prior));
   assert.ok(restored?.id);
   let verified=false;
   for(let i=0;i<5;i++){
    const after=await active();
    assert.ok(after.deployment===created.id||after.deployment===restored.id,'Concurrent deployment');
    if(after.deployment===restored.id&&after.version===prior){
     try{await cron();assert.equal((await probe('/api/version')).status,200);verified=true;break;}catch{}
    }
    if(i<4)await delay(2500);
   }
   assert.ok(verified,'Rollback not verified');
   console.log('APD_WA_ROLLBACK_PASS '+JSON.stringify({version:prior,trafficPercent:100,crons:4}));
  }else{
   console.log('APD_WA_MANUAL_RECONCILIATION_REQUIRED '+JSON.stringify({activeVersion:now.version,reason:'Uncertain deployment identity or concurrent update'}));
  }
  throw Error('Promotion not certified');
 }
}
main().catch(()=>{console.error('APD_WA_PROMOTION_BLOCKED '+JSON.stringify({phase}));process.exitCode=1;});
