// One-shot, owner-authorized staging only. No deployment, no DB writes, no provider sends.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {prepareLiveChannelCandidate,verifyLiveChannelGates,LIVE_PIN} from './apd-live-channel-cutover-candidate.mjs';
import {stageWhatsAppCoreRelease,verifyWhatsAppCoreRelease} from './apd-whatsapp-core-release-stage.mjs';
import {verifyTrialCandidateSyntax} from './apd-commercial-stage-trial.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const repo='apdocentepba-hub/apdocentepba-v2',branch='refs/heads/lab/chatgpt-v2-reconciliation-20261204';
const worker='ancient-wildflower-cd37',baseVersion='8dd0369a-b6bc-4924-952c-d82ceeb05af1';
const candidateHash='89b833d54413ce19e10e9081a084c7332f6c555b4d8840872e3a6a9e0675c433';
const tag='apd-wa-core-89b833d54413';
const crons=['0 01 * * *','0 17 * * *','0 21 * * *','1-59/2 * * * *'].sort();
const uuid=x=>typeof x==='string'&&/^[a-f0-9-]{36}$/i.test(x);
const eq=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null);
async function main(){
 assert.equal(process.env.GITHUB_REPOSITORY,repo);
 assert.equal(process.env.GITHUB_REF,branch);
 assert.equal(process.env.GITHUB_EVENT_NAME,'push');
 const request=JSON.parse(readFileSync('docs/lab-reports/apd-wa-zero-traffic-request.json','utf8'));
 assert.deepEqual(request,{intent:'UPLOAD_WITH_ZERO_TRAFFIC',baseVersion,candidateSha256:candidateHash,tag});
 const token=process.env.CLOUDFLARE_API_TOKEN,secret=process.env.WHATSAPP_APP_SECRET;
 assert.ok(token&&secret&&secret.trim()===secret&&secret.length>=16&&secret.length<=256,'Missing staging credential');
 let posts=0;
 async function cf(path,payload){
  assert.ok(path.startsWith('/accounts')&&!path.includes('..'));
  if(payload!==undefined){assert.match(path,/^\/accounts\/[a-f0-9]{32}\/workers\/workers\/ancient-wildflower-cd37\/versions\?deploy=false$/);assert.equal(++posts,1);}
  const response=await fetch('https://api.cloudflare.com/client/v4'+path,{method:payload===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,...(payload===undefined?{}:{'Content-Type':'application/json'})},...(payload===undefined?{}:{body:JSON.stringify(payload)}),redirect:'error',signal:AbortSignal.timeout(45000)});
  const json=await response.json().catch(()=>null);
  if(!response.ok||json?.success!==true){const codes=(json?.errors||[]).map(x=>Number(x.code)).filter(Number.isFinite);console.log('APD_STAGE_HTTP '+JSON.stringify({method:payload===undefined?'GET':'POST',status:response.status,codes}));throw Error('Cloudflare request not confirmed');}
  return json.result;
 }
 const accounts=await cf('/accounts?per_page=50');
 const account=String(process.env.CLOUDFLARE_ACCOUNT_ID||'').trim()||(accounts?.length===1?accounts[0].id:'');
 assert.ok(/^[a-f0-9]{32}$/.test(account)&&accounts.some(a=>a.id===account),'Account identity');
 const root='/accounts/'+account+'/workers/',vr=root+'workers/'+worker+'/versions',deployments=root+'scripts/'+worker+'/deployments';
 async function liveState(){
  const d=await cf(deployments),v=d?.deployments?.[0]?.versions?.filter(x=>Number(x.percentage)>0);
  assert.ok(v?.length===1&&Number(v[0].percentage)===100&&v[0].version_id===baseVersion,'Production baseline changed');
  const s=await cf(root+'scripts/'+worker+'/schedules'),rows=Array.isArray(s)?s:s?.schedules||s?.crons;
  assert.ok(eq(rows?.map(x=>typeof x==='string'?x:x.cron).sort(),crons),'Cron drift');
  const sub=await cf(root+'scripts/'+worker+'/subdomain');
  assert.ok(sub?.enabled===true&&sub?.previews_enabled===true,'Preview settings changed');
  return {deploymentId:d.deployments[0].id,version:v[0].version_id};
 }
 const before=await liveState();
 const old=await cf(vr+'/'+baseVersion+'?include=modules');
 assert.ok(old.id===baseVersion&&old.modules?.length===1&&old.main_module===old.modules[0].name,'Module layout');
 const original=Buffer.from(old.modules[0].content_base64,'base64');
 assert.equal(sha(original),LIVE_PIN);
 assert.ok(Buffer.from(original.toString('utf8')).equals(original),'Encoding');
 const prepared=prepareLiveChannelCandidate(original.toString('utf8'));
 const {candidate}=stageWhatsAppCoreRelease(prepared.compatibilityCandidate);
 assert.equal(sha(candidate),candidateHash,'Candidate drift');
 verifyTrialCandidateSyntax(candidate);
 assert.equal(verifyLiveChannelGates(candidate,{strict:false}),76);
 assert.deepEqual(await verifyWhatsAppCoreRelease(candidate),{checks:11,network:0});
 const manifest=JSON.parse(readFileSync('worker-live/manifest.json','utf8'));
 const inv=xs=>xs.map(b=>b.name+':'+b.type).sort();
 assert.ok(old.bindings?.length===29&&eq(inv(old.bindings),inv(manifest.bindings)),'Bindings drift');
 assert.ok(old.bindings.every(b=>['plain_text','secret_text','kv_namespace'].includes(b.type)),'Unreviewed binding');
 assert.ok(!old.assets?.jwt&&!old.migrations&&!old.migration_tag,'Unsupported runtime resources');
 assert.ok(old.compatibility_date==='2026-04-01','Runtime compatibility drift');
 const list=await cf(vr+'?per_page=50'),versions=Array.isArray(list)?list:list?.versions;
 assert.ok(Array.isArray(versions),'Inventory unavailable');
 const matches=versions.filter(v=>v.annotations?.['workers/tag']===tag);
 assert.ok(matches.length<=1,'Duplicate staging tag');
 let id=matches[0]?.id,uploaded=false;
 if(!id){
  assert.deepEqual(await liveState(),before);
  // Explicit inheritance from the active version, not the latest staged version.
  const payload={
   main_module:old.main_module,
   modules:[{name:old.main_module,content_type:'application/javascript+module',content_base64:Buffer.from(candidate).toString('base64')}],
   bindings:[...old.bindings.map(b=>({name:b.name,type:'inherit',version_id:baseVersion})),{name:'WHATSAPP_APP_SECRET',type:'secret_text',text:secret}],
   compatibility_date:old.compatibility_date,
   compatibility_flags:old.compatibility_flags||[],
   annotations:{'workers/tag':tag,'workers/message':'APD WhatsApp core candidate; zero traffic'}
  };
  for(const k of ['limits','placement','usage_model','compatibility_flags','package_dependencies'])if(old[k]!=null)payload[k]=old[k];
  console.log('APD_STAGE_UPLOAD_BEGIN '+JSON.stringify({sha256:candidateHash,baseVersion,bindings:30,deploy:false}));
  // The only permitted POST is the version endpoint with deploy=false.
  let created;
  try{created=await cf(vr+'?deploy=false',payload);}finally{assert.deepEqual(await liveState(),before);}
  id=created?.id;uploaded=true;
 }
 assert.ok(uuid(id)&&id!==baseVersion,'Stage identifier');
 const staged=await cf(vr+'/'+id+'?include=modules');
 assert.ok(staged.id===id&&staged.modules?.length===1&&staged.main_module===old.main_module,'Staged module identity');
 assert.equal(sha(Buffer.from(staged.modules[0].content_base64,'base64')),candidateHash,'Staged bytes mismatch');
 assert.ok(eq(inv(staged.bindings),[...inv(old.bindings),'WHATSAPP_APP_SECRET:secret_text'].sort()),'Staged binding inventory mismatch');
 for(const b of old.bindings){
  const n=staged.bindings.find(x=>x.name===b.name);
  if(b.type==='plain_text')assert.ok(typeof b.text==='string'&&b.text===n.text,'Scalar binding changed');
  if(b.type==='kv_namespace')assert.ok((b.namespace_id||b.id)===(n.namespace_id||n.id),'KV target changed');
 }
 for(const k of ['compatibility_date','compatibility_flags','limits','placement','usage_model'])assert.ok(eq(old[k],staged[k]),'Runtime setting drift');
 assert.deepEqual(await liveState(),before);
 console.log('APD_STAGE_VERSION_VERIFIED '+JSON.stringify({version:id,baseVersion,sha256:candidateHash,bindings:30,crons:4,uploaded,trafficPercent:0,productionWrites:0,approvedForPromotion:false}));
 // Smoke the guarded version URL only, never real providers, payment or authenticated data.
 const urls=staged.urls||[];
 assert.ok(Array.isArray(urls)&&urls.length>0,'Version URL not returned');
 for(const raw of urls){
  const url=new URL(raw);
  assert.ok(url.protocol==='https:'&&url.hostname.endsWith('-'+worker+'.apdocentepba.workers.dev')&&!url.username&&!url.password&&!url.port,'Unreviewed version URL');
  const r=await fetch(new URL('/api/version',url),{redirect:'error',signal:AbortSignal.timeout(15000)});
  assert.equal(r.status,403,'Version URL not blocked');
  const b=await r.json();assert.equal(b.error,'version_url_disabled');
 }
 assert.deepEqual(await liveState(),before);
 console.log('APD_WA_ZERO_TRAFFIC_PASS '+JSON.stringify({version:id,activeVersion:baseVersion,trafficPercent:0,sha256:candidateHash,bindings:30,crons:4,blockedVersionUrls:urls.length,uploaded,productionWrites:0,approvedForPromotion:false}));
}
main().catch(e=>{console.error('APD stage blocked: '+(e?.message?.match(/^(Cloudflare request not confirmed|Production baseline changed|Cron drift|Preview settings changed|Module layout|Bindings drift|Unreviewed binding|Unsupported runtime resources|Runtime compatibility drift|Candidate drift|Staged bytes mismatch|Staged binding inventory mismatch|Scalar binding changed|KV target changed|Runtime setting drift|Version URL not returned|Unreviewed version URL|Version URL not blocked|Missing staging credential)$/)?.[0]||'guard failed (details withheld)'));process.exitCode=1;});
