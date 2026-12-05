// Read-only production parity check. Do not print or persist live source or binding values.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {stageWhatsAppCoreRelease,verifyWhatsAppCoreRelease} from './apd-whatsapp-core-release-stage.mjs';
import {prepareLiveChannelCandidate,verifyLiveChannelGates} from './apd-live-channel-cutover-candidate.mjs';
import {stageScheduleEntitlementAudit} from './apd-schedule-entitlement-audit-stage.mjs';
import {stageScheduleBellRoute} from './apd-schedule-bell-route-stage.mjs';
import {stageAutomaticScheduleDelivery} from './apd-automatic-schedule-delivery-stage.mjs';
import {stageBotAlertChoice} from './apd-bot-alert-choice-stage.mjs';
import {stageTelegramAutomaticDelivery} from './apd-telegram-auto-delivery-stage.mjs';
import {stageLiveSecureChannelLink} from './apd-live-secure-channel-link-stage.mjs';
import {stageExactClockRoute} from './apd-exact-clock-route-stage.mjs';
import {verifyLiveSecureChannelBoundary} from './apd-live-secure-channel-boundary-test.mjs';
import {verifyTrialCandidateSyntax} from './apd-commercial-stage-trial.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(process.env.GITHUB_REPOSITORY,'apdocentepba-hub/apdocentepba-v2');
const token=process.env.CLOUDFLARE_API_TOKEN;
const configured=String(process.env.CLOUDFLARE_ACCOUNT_ID||'').trim();
const worker='ancient-wildflower-cd37';
async function main(){
 assert.ok(token,'Credential unavailable');
 const get=async p=>{
  const r=await fetch('https://api.cloudflare.com/client/v4'+p,{method:'GET',headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(20000)});
  assert.ok(r.ok,'Cloudflare HTTP '+r.status);const j=await r.json();assert.ok(j.success===true,'Cloudflare rejected read');return j.result;
 };
 const accounts=await get('/accounts?per_page=50');
 const id=configured||(accounts?.length===1?String(accounts[0].id):'');
 assert.ok(/^[a-f0-9]{32}$/i.test(id)&&accounts.some(a=>a.id===id),'Account selection failed');
 const root='/accounts/'+id+'/workers/';
 const current=async()=>{const d=await get(root+'scripts/'+worker+'/deployments');const v=(d?.deployments?.[0]?.versions||[]).filter(x=>Number(x.percentage)>0);assert.ok(v.length===1&&Number(v[0].percentage)===100&&/^[a-f0-9-]{36}$/i.test(v[0].version_id),'Unexpected traffic allocation');return v[0].version_id;};
 const version=await current();
 const data=await get(root+'workers/'+worker+'/versions/'+version+'?include=modules');
 assert.ok(data.id===version&&data.modules?.length===1&&data.main_module===data.modules[0].name,'Unexpected module layout');
 const encoded=data.modules[0].content_base64;
 assert.ok(typeof encoded==='string'&&encoded.length<5000000,'Unexpected source size');
 const bytes=Buffer.from(encoded,'base64'),live=bytes.toString('utf8');
 assert.ok(Buffer.from(live).equals(bytes),'Invalid UTF-8');
 const base=readFileSync('worker-live/worker_hotfix.js','utf8');
 const candidate=readFileSync('tmp/apd-reconciled-v2/worker_hotfix.mjs','utf8');
 const names=['resolveTelegramEntitlement','resolveWhatsAppEntitlement','resolverPlanUsuario','isPlanActivo','handleTelegramWebhook','handleWhatsAppWebhook','handleTelegramStatus','handleWhatsAppStatus','getTelegramState','getTelegramUserIdByChat','saveTelegramState','runWhatsAppAlertsSweep','runEmailAlertsSweep','getSessionUserByBearer','handleGuardarPreferenciasChannelsAware'];
 const sections=(s,name)=>{const re=new RegExp('(?:^|\\n)(?:async )?function '+name+'\\(','g'),rows=[];for(const m of s.matchAll(re)){const a=m.index+(m[0].startsWith('\n')?1:0),z=s.indexOf('\n__name('+name+',',a);if(z>a)rows.push(sha(s.slice(a,z)));else rows.push(null);}return rows;};
 const funcs=names.map(name=>{const l=sections(live,name),b=sections(base,name),c=sections(candidate,name);return {name,live:l.length,historical:b.length,candidate:c.length,sameHistorical:l.length===1&&l[0]!==null&&l[0]===b[0],sameCandidate:l.length===1&&l[0]!==null&&l[0]===c[0]};});
 const features={legacyWhatsAppCopy:live.includes('WhatsApp queda reservado para el plan Insigne'),legacyWhatsAppGate:live.includes('flags?.whatsapp || planCode === "INSIGNE"'),commercialCore:live.includes('apdCommercialNewToolsV1'),indefinite:live.includes('apdIsIndefiniteCompleteV1'),verifiedTelegramLink:live.includes('apdVerifiedTelegramLinkV1'),catalogCutover:live.includes('apdChannelCatalogCutoverV1'),secureTelegramRpc:live.includes('apd_telegram_consume_link')};
 const schedules=await get(root+'scripts/'+worker+'/schedules');
 const crons=Array.isArray(schedules)?schedules:schedules?.schedules||schedules?.crons;
 assert.ok(Array.isArray(crons),'Schedule metadata unavailable');
 let prepared;
 try{prepared=prepareLiveChannelCandidate(live);}catch(e){const m=String(e?.message||'');const match=m.match(/^(?:Function inventory |Function boundary |Anchor )([A-Za-z_][A-Za-z0-9_]{0,80})/);const known=['Live source changed','Unexpected existing gate','Unrelated changes','Route dispatch drift','Indefinite policy anchor drift','Already staged','Channel cutover anchor drift','Apply indefinite policy first','Verified entitlement required','WhatsApp copy must already be reconciled']; console.error('APD_CANDIDATE_DIAGNOSTIC '+JSON.stringify({name:e?.name==='AssertionError'?'AssertionError':'Error',anchor:match?match[0]:known.find(k=>m.startsWith(k))||'other',code:e?.code==='ERR_ASSERTION'?'ERR_ASSERTION':'unknown',location:String(e?.stack||'').match(/(?:apd-live-channel-cutover-candidate|apd-commercial-indefinite-stage|apd-channel-catalog-cutover-stage|apd-whatsapp-sweep-entitlement-stage)\.mjs:\d+:\d+/)?.[0]||'unknown'}));throw e;}
 const assertions=verifyLiveChannelGates(prepared.strictCandidate);
 console.log('APD_LIVE_CHANNEL_CANDIDATE '+JSON.stringify({...prepared.report,assertions,writes:0}));
 const coreWhatsApp=stageWhatsAppCoreRelease(prepared.compatibilityCandidate);
 verifyTrialCandidateSyntax(coreWhatsApp.candidate);
 assert.equal(verifyLiveChannelGates(coreWhatsApp.candidate,{strict:false}),76);
 const coreBoundary=await verifyWhatsAppCoreRelease(coreWhatsApp.candidate);
 // Promotion preflight only. No deployment endpoint POST, no secret values in logs.
 const stagedId='f4666caa-a27c-4bcb-8481-4b207c53affe';
 const rollbackId='8dd0369a-b6bc-4924-952c-d82ceeb05af1';
 assert.equal(version,rollbackId,'Production changed since staging');
 const versionRoot=root+'workers/'+worker+'/versions';
 const staged=await get(versionRoot+'/'+stagedId+'?include=modules');
 assert.equal(staged.id,stagedId);
 assert.equal(staged.modules?.length,1);
 assert.equal(staged.main_module,data.main_module);
 assert.equal(sha(Buffer.from(staged.modules[0].content_base64,'base64')),sha(coreWhatsApp.candidate));
 assert.equal(sha(coreWhatsApp.candidate),'89b833d54413ce19e10e9081a084c7332f6c555b4d8840872e3a6a9e0675c433');
 const bindingNames=xs=>xs.map(b=>b.name+':'+b.type).sort();
 assert.deepEqual(bindingNames(staged.bindings),[...bindingNames(data.bindings),'WHATSAPP_APP_SECRET:secret_text'].sort());
 for(const old of data.bindings){
  const next=staged.bindings.find(b=>b.name===old.name);
  if(old.type==='plain_text')assert.ok(old.text===next.text,'Plain binding drift');
  if(old.type==='kv_namespace')assert.ok((old.namespace_id||old.id)===(next.namespace_id||next.id),'KV binding drift');
 }
 for(const k of ['compatibility_date','compatibility_flags','limits','placement','usage_model'])assert.ok(JSON.stringify(staged[k]??null)===JSON.stringify(data[k]??null),'Runtime drift');
 const list=await get(versionRoot+'?per_page=50');
 const available=Array.isArray(list)?list:list?.versions;
 assert.ok(available?.some(v=>v.id===stagedId)&&available?.some(v=>v.id===rollbackId),'Rollback or candidate absent from recent versions');
 assert.equal(await current(),rollbackId,'Concurrent deployment');
 assert.ok(staged.urls?.length>0);
 for(const raw of staged.urls){
  const u=new URL(raw);
  assert.ok(u.protocol==='https:'&&u.hostname.endsWith('-'+worker+'.apdocentepba.workers.dev')&&!u.username&&!u.password&&!u.port);
  const probe=await fetch(new URL('/api/version',u),{redirect:'error',signal:AbortSignal.timeout(15000)});
  assert.equal(probe.status,403);
  assert.equal((await probe.json()).error,'version_url_disabled');
 }
 assert.equal(await current(),rollbackId);
 // Exact future deployment/rollback bodies for operator review; no force flag.
 console.log('APD_WA_PROMOTION_PREFLIGHT '+JSON.stringify({candidate:stagedId,rollback:rollbackId,hash:'PASS',bindings:staged.bindings.length,versionUrlGuard:'PASS',bothVersionsAvailable:true,productionTrafficChanged:false,approvedForPromotion:false,promotion:{strategy:'percentage',versions:[{version_id:stagedId,percentage:100}]},rollbackRequest:{strategy:'percentage',versions:[{version_id:rollbackId,percentage:100}]}}));
 // Positive HMAC integration: use a real candidate, synthetic credentials and a no-recipient event.
 // No network, no provider sends, no production state. The body must remain readable after verification.
 const marker='export {apdCoreReleaseWorkerV1 as default};';
 assert.equal(coreWhatsApp.candidate.split(marker).length,2);
 const coreWorker=new Function(coreWhatsApp.candidate.replace(marker,'return apdCoreReleaseWorkerV1;'))();
 const fixtureSecret='offline-hmac-fixture-not-a-real-credential';
 const fixtureEnv=Object.freeze({WHATSAPP_APP_SECRET:fixtureSecret,WHATSAPP_ACCESS_TOKEN:'fixture',WHATSAPP_PHONE_NUMBER_ID:'fixture'});
 const payload=JSON.stringify({object:'whatsapp_business_account',entry:[{changes:[{field:'messages',value:{messages:[{type:'text',text:{body:'ALERTAS'}}]}}]}]});
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(fixtureSecret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const signature='sha256='+Buffer.from(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(payload))).toString('hex');
 let blockedCalls=0;
 const previousFetch=globalThis.fetch;
 globalThis.fetch=async()=>{blockedCalls++;throw Error('Fixture network forbidden');};
 try{
  const send=(body,sig)=>coreWorker.fetch(new Request('https://ancient-wildflower-cd37.apdocentepba.workers.dev/api/whatsapp/webhook',{method:'POST',headers:{'Content-Type':'application/json','X-Hub-Signature-256':sig},body}),fixtureEnv,{waitUntil(){throw Error('Unexpected background job');}});
  const valid=await send(payload,signature);
  assert.equal(valid.status,200);
  const result=await valid.json();
  assert.equal(result.ok,true);assert.equal(result.handled,1);assert.equal(result.delivered,0);
  assert.equal(result.results?.[0]?.reason,'missing_from');
  const modified=await send(payload+' ',signature);
  assert.equal(modified.status,401);
  assert.equal((await modified.json()).error,'invalid_signature');
  assert.equal(blockedCalls,0);
  console.log('APD_WA_SIGNED_POST_OFFLINE '+JSON.stringify({validSignature:'PASS',bodyPreserved:'PASS',tamperRejected:'PASS',network:0,delivered:0,productionWrites:0}));
 }finally{globalThis.fetch=previousFetch;}
 console.log('APD_WHATSAPP_CORE_RELEASE '+JSON.stringify({sha256:sha(coreWhatsApp.candidate),baseVersion:version,assertions:76,boundary:coreBoundary,approvedForDeploy:false,uploaded:false}));

 const scheduleResults=[];
 for(const [mode,src] of [['compatibility',prepared.compatibilityCandidate],['strict',prepared.strictCandidate]]){
  const next=stageScheduleEntitlementAudit(src);
  verifyTrialCandidateSyntax(next.candidate);
  const routes=s=>[...s.matchAll(/^\s*if \(path === [^\n]+/gm)].map(m=>m[0].trim());
  assert.deepEqual(routes(next.candidate),routes(src),'Schedule route drift');
  assert.equal(next.unrelatedBytesPreserved,true);
  assert.equal(verifyLiveChannelGates(next.candidate,{strict:mode==='strict'}),76);
  scheduleResults.push({mode,sha256:sha(next.candidate),routes:routes(next.candidate).length,channelAssertions:76,approvedForDeploy:false});
 }
 console.log('APD_LIVE_SCHEDULE_ENTITLEMENT '+JSON.stringify(scheduleResults));
 const bellResults=[];
 for(const [mode,src] of [['compatibility',prepared.compatibilityCandidate],['strict',prepared.strictCandidate]]){
  const next=stageScheduleBellRoute(stageScheduleEntitlementAudit(src).candidate);
  verifyTrialCandidateSyntax(next.candidate);
  assert.equal(verifyLiveChannelGates(next.candidate,{strict:mode==='strict'}),76);
  bellResults.push({mode,sha256:sha(next.candidate),syntax:'PASS',channelAssertions:76,approvedForDeploy:false});
 }
 console.log('APD_LIVE_BELL_ROUTE '+JSON.stringify(bellResults));
 const legacyEmailStart=live.indexOf('async function sendPendingEmailDigests('),legacyEmailEnd=live.indexOf('\n__name(sendPendingEmailDigests,',legacyEmailStart);
 const legacyEmail=live.slice(legacyEmailStart,legacyEmailEnd);
 const inspectedAnchors=[
  ['rows_read','const rows = await supabaseSelect('],
  ['rows_guard','if (!Array.isArray(rows) || !rows.length) continue;'],
  ['nuevas_rows','const nuevas = rows.filter('],
  ['nuevas_active','const nuevas = rows.filter((x) => x && x.is_active !== false).sort'],
  ['nuevas_simple','const nuevas = rows.slice('],
  ['nuevas_declaration','const nuevas ='],
  ['map','nuevas.map('],
  ['html','buildTop5NuevasHtml(alerts, user)'],
  ['blocked','return await runEmailAlertsSweep('],
  ['stored','loadStoredEmailAlerts('],
  ['provider','await enviarMailBrevo(']
 ];
 console.log('APD_LEGACY_EMAIL_ANCHORS '+JSON.stringify({exists:legacyEmailStart>=0&&legacyEmailEnd>legacyEmailStart,anchors:inspectedAnchors.map(([name,needle])=>({name,count:legacyEmail.split(needle).length-1}))}));
 const reviewedSinks=['enviarMailBrevo','sendTelegramText','sendTelegramLongText','sendWhatsAppTemplate','sendPendingEmailDigests','runEmailAlertsQueueSweep','sendEmailAlertForUser','sendWhatsAppAlertForUser'];
 const scopeNames=[...live.matchAll(/^(?:async )?function ([A-Za-z0-9_]+)\(/gm)].map(m=>m[1]);
 const knownScopes=new Set(['apdSendExpiryNoticeOnce','sendInitialAlertsDigestIfNeeded','runEmailAlertsSweep','sendPendingEmailDigests','handleTestMail','sendTelegramLongText','handleTelegramWebhook','handleWhatsAppTestSend','sendWhatsAppAlertForUser','handleAdminVerificarCasoV2','runEmailAlertsQueueSweep','runWhatsAppAlertsSweep','sendEmailAlertForUser','handleWhatsAppWebhook','handleTestDigest']);
 const callInventory=Object.fromEntries(reviewedSinks.map(name=>[name,{known:[],other:0}]));
 let scope='';
 for(const line of live.split('\n')){
  const m=line.match(/^(?:async )?function (\w+)\(/);if(m)scope=m[1];
  for(const name of reviewedSinks)if(!m&&line.includes(name+'(')){const entry=callInventory[name];if(knownScopes.has(scope)){if(!entry.known.includes(scope))entry.known.push(scope);}else entry.other++;}
 }
 console.log('APD_DELIVERY_SINK_INVENTORY '+JSON.stringify({functionCount:scopeNames.length,calls:callInventory}));
 const anchorChecks=[
 ['sendInitialAlertsDigestIfNeeded',['const items =','const items = Array.isArray(alertData?.resultados)','const items = Array.isArray(alertData?.resultados) ? alertData.resultados : [];','const items = Array.isArray(alertData?.alertas)','const alerts = await enrichAlertsForRichChannels','if (!items.length)','const MAX_VISIBLE = 5;']],
 ['runEmailAlertsQueueSweep',['const allItems =','const allItems = Array.isArray(alertData?.resultados) ? alertData.resultados : [];','if (!allItems.length)','const sortedLatest = allItems.slice()']]
 ];
 console.log('APD_DELIVERY_ADDITIONAL_ANCHORS '+JSON.stringify(anchorChecks.map(([name,needles])=>{const start=live.indexOf('async function '+name+'('),end=live.indexOf('\n__name('+name+',',start);const fn=live.slice(start,end);return {name,anchors:needles.map((needle,i)=>({i,count:fn.split(needle).length-1}))};})));
 const deliveries=[];
 for(const [mode,src] of [['compatibility',prepared.compatibilityCandidate],['strict',prepared.strictCandidate]]){
  const base=stageScheduleBellRoute(stageScheduleEntitlementAudit(src).candidate).candidate;
  let next;
  try{next=stageAutomaticScheduleDelivery(base);}catch(e){const m=String(e?.message||'').match(/^(?:Anchor|Boundary|Function inventory) [A-Za-z0-9_]+/);console.log('APD_DELIVERY_ANCHOR '+JSON.stringify({mode,problem:m?.[0]||'other'}));throw e;}
  verifyTrialCandidateSyntax(next.candidate);
  assert.equal(verifyLiveChannelGates(next.candidate,{strict:mode==='strict'}),76);
  deliveries.push({mode,sha256:sha(next.candidate),functions:next.changed,syntax:'PASS',approvedForDeploy:false});
 }
 console.log('APD_LIVE_AUTOMATIC_SCHEDULE_DELIVERY '+JSON.stringify(deliveries));
 const choices=[];
 for(const [mode,src] of [['compatibility',prepared.compatibilityCandidate],['strict',prepared.strictCandidate]]){
  const base=stageAutomaticScheduleDelivery(stageScheduleBellRoute(stageScheduleEntitlementAudit(src).candidate).candidate).candidate;
  let next;
  try{next=stageBotAlertChoice(base);}catch(e){console.log('APD_BOT_CHOICE_ANCHOR '+JSON.stringify({mode,problem:String(e?.message||'').match(/^(?:Anchor|Boundary|Function inventory) [A-Za-z0-9_]+/)?.[0]||'other'}));throw e;}
  verifyTrialCandidateSyntax(next.candidate);
  assert.equal(verifyLiveChannelGates(next.candidate,{strict:mode==='strict'}),76);
  choices.push({mode,sha256:sha(next.candidate),syntax:'PASS',approvedForDeploy:false});
 }
 console.log('APD_LIVE_BOT_CHOICE '+JSON.stringify(choices));
 const telegramAuto=[];
 for(const [mode,src] of [['compatibility',prepared.compatibilityCandidate],['strict',prepared.strictCandidate]]){
  const base=stageBotAlertChoice(stageAutomaticScheduleDelivery(stageScheduleBellRoute(stageScheduleEntitlementAudit(src).candidate).candidate).candidate).candidate;
  const next=stageTelegramAutomaticDelivery(base);
  verifyTrialCandidateSyntax(next.candidate);
  assert.equal(next.enabledByDefault,false);
  assert.equal(verifyLiveChannelGates(next.candidate,{strict:mode==='strict'}),76);
  const begin=next.candidate.indexOf('async function apdTelegramAutoCronV1('),end=next.candidate.indexOf('\n}\n',begin)+2;
  assert.ok(begin>=0&&end>begin);
  const disabledFn=new Function(next.candidate.slice(begin,end)+'\nreturn apdTelegramAutoCronV1;')();
  await disabledFn({},Object.freeze({APD_TELEGRAM_AUTO_ENABLED:"false"}));
  await disabledFn({},Object.freeze({}));
  telegramAuto.push({mode,sha256:sha(next.candidate),syntax:'PASS',disabledGuard:'PASS',approvedForDeploy:false});
 }
 console.log('APD_LIVE_TELEGRAM_AUTO '+JSON.stringify(telegramAuto));
 const secure=[];
 for(const [mode,src] of [['compatibility',prepared.compatibilityCandidate],['strict',prepared.strictCandidate]]){
  const base=stageTelegramAutomaticDelivery(stageBotAlertChoice(stageAutomaticScheduleDelivery(stageScheduleBellRoute(stageScheduleEntitlementAudit(src).candidate).candidate).candidate).candidate).candidate;
  let next;
  try{next=stageLiveSecureChannelLink(base);}catch(e){console.log('APD_SECURE_LINK_STAGE_BLOCK '+JSON.stringify({mode,anchor:String(e?.message||'').match(/^(?:Unknown function [A-Za-z0-9_]+|Unexpected anchor|Worker export drift|Legacy link builder drift|Already staged|Unrelated changes)/)?.[0]||'other',line:String(e?.stack||'').match(/(?:apd-telegram-verified-authority-stage|apd-live-secure-channel-link-stage)\.mjs:\d+:\d+/)?.[0]||'unknown'}));throw e;}
  verifyTrialCandidateSyntax(next.candidate);
  assert.equal(verifyLiveChannelGates(next.candidate,{strict:mode==='strict'}),76);
  let boundary;try{boundary=await verifyLiveSecureChannelBoundary(next.candidate);}catch(e){console.log('APD_SECURE_BOUNDARY_BLOCK '+JSON.stringify({mode,kind:e?.name==='AssertionError'?'assertion':'runtime',line:String(e?.stack||'').match(/apd-live-secure-channel-boundary-test\.mjs:\d+:\d+/)?.[0]||'unknown'}));throw Error('Secure boundary check failed');}
  secure.push({mode,sha256:sha(next.candidate),syntax:'PASS',verifiedAuthority:true,boundary,approvedForDeploy:false});
 }
 console.log('APD_LIVE_SECURE_LINK '+JSON.stringify(secure));
 const clockResults=[];
 for(const [mode,src] of [['compatibility',prepared.compatibilityCandidate],['strict',prepared.strictCandidate]]){
  const base=stageExactClockRoute(stageScheduleBellRoute(stageScheduleEntitlementAudit(src).candidate).candidate).candidate;
  const next=stageLiveSecureChannelLink(stageTelegramAutomaticDelivery(stageBotAlertChoice(stageAutomaticScheduleDelivery(base).candidate).candidate).candidate);
  verifyTrialCandidateSyntax(next.candidate);
  assert.equal(verifyLiveChannelGates(next.candidate,{strict:mode==='strict'}),76);
  const boundary=await verifyLiveSecureChannelBoundary(next.candidate);
  clockResults.push({mode,sha256:sha(next.candidate),syntax:'PASS',boundary,approvedForDeploy:false});
 }
 console.log('APD_LIVE_EXACT_CLOCKS '+JSON.stringify(clockResults));
 // Release readiness: never disclose binding values, including legacy plaintext secrets.
 const required=['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','EMAIL_SWEEP_STATE','BREVO_API_KEY','TELEGRAM_BOT_TOKEN','TELEGRAM_BOT_USERNAME','TELEGRAM_WEBHOOK_SECRET','WHATSAPP_APP_SECRET','WHATSAPP_ACCESS_TOKEN','WHATSAPP_VERIFY_TOKEN','WHATSAPP_PHONE_NUMBER_ID'];
 assert.ok(Array.isArray(data.bindings)&&new Set(data.bindings.map(x=>x.name)).size===data.bindings.length,'Binding inventory invalid');
 const bindings=new Map(data.bindings.map(x=>[x.name,x]));
 const readiness=required.map(name=>{const b=bindings.get(name);return {name,present:!!b,type:b?.type||null,configured:b?.type==='plain_text'?typeof b.text==='string'&&b.text.trim().length>0:!!b};});
 const expectedCrons=['0 01 * * *','0 17 * * *','0 21 * * *','1-59/2 * * * *'];
 const actualCrons=crons.map(c=>typeof c==='string'?c:c.cron).sort();
 const cronMatch=JSON.stringify(actualCrons)===JSON.stringify(expectedCrons.sort());
 console.log('APD_RELEASE_PREFLIGHT '+JSON.stringify({missing:readiness.filter(b=>!b.configured).map(b=>b.name),bindingCount:data.bindings.length,cronCount:crons.length,cronMatch,actualCrons,cronShape:crons.map(c=>typeof c==='string'?'string':Object.keys(c).sort()),telegramAutoFlag:bindings.has('APD_TELEGRAM_AUTO_ENABLED')}));
 assert.ok(cronMatch,'Cron inventory changed');
 const config=readFileSync('wrangler.toml','utf8');
 assert.ok(config.includes('PRODUCTION_SOURCE_GUARD_V1')&&config.includes('keep_vars = true')&&config.includes('main = "worker-live/worker_hotfix.js"')&&!/\n\s*\[vars\]/.test(config),'Unsafe staging config');
 const stageConfig=config.replace('main = "worker-live/worker_hotfix.js"','main = "worker-stage.mjs"');
 const configHash=sha(stageConfig);
 console.log('APD_RELEASE_READINESS '+JSON.stringify({activeVersion:version,candidates:clockResults.map(({mode,sha256})=>({mode,sha256})),configHash,bindings:readiness,crons:actualCrons,missing:readiness.filter(b=>!b.configured).map(b=>b.name),telegramAutoFlag:bindings.has('APD_TELEGRAM_AUTO_ENABLED'),trafficChanges:0,stageUploaded:false,approvedForDeploy:false}));
 // Version URLs can access the same database and providers. Inspect, never modify routing here.
 let preview={known:false,enabled:null};
 try{
  const subdomain=await get(root+'scripts/'+worker+'/subdomain');
  if(typeof subdomain?.previews_enabled==='boolean')preview={known:true,enabled:subdomain.previews_enabled,workersDevEnabled:subdomain.enabled===true};
 }catch{}
 console.log('APD_VERSION_URL_PREFLIGHT '+JSON.stringify(preview));
 assert.equal(await current(),version,'Concurrent deployment');
 console.log('APD_LIVE_PARITY '+JSON.stringify({version,bytes:bytes.length,sha256:sha(bytes),candidateSha256:sha(candidate),bindingCount:data.bindings?.length,cronCount:crons.length,features,funcs,sourceExport:false,writes:0}));
}
main().catch(e=>{console.error('APD live parity blocked: '+(e?.message?.match(/^(Cloudflare HTTP \d{3}|Credential unavailable|Account selection failed|Unexpected traffic allocation|Unexpected module layout|Unexpected source size|Invalid UTF-8|Schedule metadata unavailable|Concurrent deployment|Cloudflare rejected read)$/)?.[0]||'candidate check failed (details suppressed)'));process.exitCode=1;});
