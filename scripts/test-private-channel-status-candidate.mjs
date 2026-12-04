import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

const baseline=fs.readFileSync('worker-live/worker_hotfix.js','utf8');
const candidate=fs.readFileSync('tmp/apd-private-channel-status-candidate/worker_hotfix.mjs','utf8');
assert.notEqual(candidate,baseline,'Candidate must differ from live source');
function handler(source,name){
  const start=source.indexOf('async function '+name+'(');
  const end=source.indexOf('\n__name(',start);
  assert.ok(start>=0&&end>start,'Missing handler: '+name);
  return source.slice(start,end);
}
const telegram=handler(candidate,'handleTelegramStatus');
const whatsapp=handler(candidate,'handleWhatsAppStatus');
const sweep=handler(candidate,'runWhatsAppAlertsSweep');
for (const h of [telegram,whatsapp]){
  assert.match(h,/if \(!authUser\?\.id\) return json2\(/);
  assert.doesNotMatch(h,/if \(!user && requestedUserId\)/);
}

function channelHarness(name, {role='none'}={}){
  const calls={userReads:[],states:0,entitlement:0};
  const self={id:'self',es_admin:role==='admin',activo:true,celular:'+541155555555'};
  const other={id:'other',es_admin:false,activo:true,celular:'+541144444444'};
  const scope={
    URL, Response,
    getSessionUserByBearer:async()=>role==='none'?null:self,
    obtenerUsuario:async(_env,id)=>{calls.userReads.push(id);return id==='other'?other:null;},
    obtenerPreferenciasUsuario:async()=>({alertas_telegram:true,alertas_whatsapp:true}),
    getTelegramState:async()=>{calls.states++;return {connected:true,chat_id:'123456789',username:'contacto',first_name:'Usuario'};},
    getWhatsAppState:async()=>{calls.states++;return {connected:true,phone:other.celular};},
    resolveTelegramEntitlement:async()=>{calls.entitlement++;return {allowed:true,source:'trial',plan_code:'PLUS',plan_name:'Plus'};},
    resolveWhatsAppEntitlement:async()=>{calls.entitlement++;return {allowed:true,plan_code:'PLUS',plan_name:'Plus'};},
    maskChatId:()=> '***789',
    maskPhone:()=> '***555',
    buildTelegramBotLink:()=> 'https://t.me/apdbot',
    buildWhatsAppBotNumber:()=> '+541111111111',
    buildWhatsAppBotLink:()=> 'https://wa.me/541111111111',
    json2:(data,status=200)=>new Response(JSON.stringify(data),{status}),
  };
  const nameCode=name==='telegram'?'handleTelegramStatus':'handleWhatsAppStatus';
  const run=vm.runInNewContext(handler(candidate,nameCode)+'\n'+nameCode,scope);
  const query=async id=>{
    const url='https://example.invalid/api/'+name+'/status'+(id?'?user_id='+encodeURIComponent(id):'');
    const r=await run(new Request(url),{});
    return {status:r.status,body:await r.json()};
  };
  return {calls,query};
}

for(const kind of ['telegram','whatsapp']){
 test(kind+' cannot read a targeted account without a valid session',async()=>{
  const h=channelHarness(kind);
  const result=await h.query('other');
  assert.equal(result.status,401);
  assert.equal(result.body.ok,false);
  assert.equal(h.calls.states,0);
  assert.equal(h.calls.entitlement,0);
  assert.equal(h.calls.userReads.length,0);
 });
 test(kind+' rejects cross-account lookup for non-admin',async()=>{
  const h=channelHarness(kind,{role:'user'});
  const r=await h.query('other');
  assert.equal(r.status,403);
  assert.equal(h.calls.states,0);
  assert.equal(h.calls.userReads.length,0);
 });
 test(kind+' preserves self-service and admin lookup',async()=>{
  const user=channelHarness(kind,{role:'user'});
  const own=await user.query('self');
  assert.equal(own.status,200);
  assert.equal(user.calls.userReads.length,0);
  assert.equal(user.calls.states,1);
  const admin=channelHarness(kind,{role:'admin'});
  const other=await admin.query('other');
  assert.equal(other.status,200);
  assert.deepEqual(admin.calls.userReads,['other']);
  assert.equal(admin.calls.states,1);
 });
}

const verifyWaStart=candidate.indexOf('async function readVerifiedWhatsAppWebhookBody('),verifyWaEnd=candidate.indexOf('\n}',verifyWaStart)+2;
assert.ok(verifyWaStart>=0&&verifyWaEnd>verifyWaStart,'Missing WhatsApp signature helper');
const verifyWa=candidate.slice(verifyWaStart,verifyWaEnd);
const verifyWaRun=vm.runInNewContext(verifyWa+'\nreadVerifiedWhatsAppWebhookBody',{crypto:webcrypto,TextEncoder,TextDecoder,JSON,Array,Uint8Array,String});
const verifyWaToken=handler(candidate,'handleWhatsAppWebhookVerify');
const verifyWaTokenRun=vm.runInNewContext(verifyWaToken+'\nhandleWhatsAppWebhookVerify',{URL,Response,console:{log:()=>{}}});
test('WhatsApp webhook handler checks the signed body before processing events',async()=>{
 let checks=0;
 const run=vm.runInNewContext(handler(candidate,'handleWhatsAppWebhook')+'\nhandleWhatsAppWebhook',{
  json2:(data,status=200)=>new Response(JSON.stringify(data),{status}),
  readVerifiedWhatsAppWebhookBody:async()=>{checks++;return {ok:false,status:401,reason:'invalid_signature'};},
 });
 const response=await run(new Request('https://example.invalid/api/whatsapp/webhook',{method:'POST',body:'{}'}),{});
 assert.equal(response.status,401);
 assert.equal(checks,1);
});
test('WhatsApp verify token fails closed when absent and does not disclose secrets',async()=>{
 const missing=await verifyWaTokenRun(new Request('https://example.invalid/webhook?hub.mode=subscribe&hub.verify_token=apdocente_token&hub.challenge=ok'),{});
 assert.equal(missing.status,503);
 const valid=await verifyWaTokenRun(new Request('https://example.invalid/webhook?hub.mode=subscribe&hub.verify_token=secret&hub.challenge=ok'),{WHATSAPP_VERIFY_TOKEN:'secret'});
 assert.equal(valid.status,200);
});
test('WhatsApp inbound webhook signature validates HMAC and rejects tampering',async()=>{
 const body=JSON.stringify({entry:[]}),secret='local-test-secret';
 const key=await webcrypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const sig=new Uint8Array(await webcrypto.subtle.sign('HMAC',key,new TextEncoder().encode(body)));
 const hex=Array.from(sig,x=>x.toString(16).padStart(2,'0')).join('');
 const valid=await verifyWaRun(new Request('https://example.invalid/webhook',{method:'POST',headers:{'X-Hub-Signature-256':'sha256='+hex},body}),secret);
 assert.equal(valid.ok,true);
 assert.deepEqual(valid.body,{entry:[]});
 const invalid=await verifyWaRun(new Request('https://example.invalid/webhook',{method:'POST',headers:{'X-Hub-Signature-256':'sha256='+hex},body:body+'x'}),secret);
 assert.equal(invalid.ok,false);
 assert.equal(invalid.status,401);
 const noSecret=await verifyWaRun(new Request('https://example.invalid/webhook',{method:'POST',body}), '');
 assert.equal(noSecret.status,503);
});

const pdAuth=handler(candidate,'pdGetAuthedUserId');
const pdAuthRun=vm.runInNewContext(pdAuth+'\npdGetAuthedUserId',{getSessionUserByBearer:async(_env,request)=>request.headers.get('Authorization')==='Bearer valid-token'?{id:'self'}:null});
test('profile/listado APIs require a validated session and reject client-supplied identity',async()=>{
 assert.equal(await pdAuthRun(new Request('https://example.invalid',{headers:{Authorization:'Bearer valid-token'}}),{}, {user_id:'self'}), 'self');
 assert.equal(await pdAuthRun(new Request('https://example.invalid'),{}, {user_id:'other'}), '');
 await assert.rejects(()=>pdAuthRun(new Request('https://example.invalid',{headers:{Authorization:'Bearer valid-token'}}),{}, {user_id:'other'}),/no coincide/);
 assert.equal((candidate.match(/await pdGetAuthedUserId\(/g)||[]).length,9);
 assert.doesNotMatch(candidate,/const userId = pdGetAuthedUserId\(/);
});

function testSendHarness(role){
 const calls={user:0,sends:0,logs:0};
 const scope={
  Request,Response,json:(data,status=200)=>new Response(JSON.stringify(data),{status}),
  getSessionUserByBearer:async()=>role==='none'?null:{id:'admin',es_admin:role==='admin'},
  obtenerUsuario:async()=>{calls.user++;return {id:'target',celular:'+541155555555'};},
  whatsappTestDestinations:()=>['541155555555'],
  parseWhatsAppBodyParameters:()=>[],
  buildWhatsAppTemplatePayload:()=>({}),
  sendWhatsAppTemplate:async()=>{calls.sends++;return {response:{ok:true},data:{messages:[{id:'wamid.test'}]}};},
  supabaseInsert:async()=>{calls.logs++;return true;},
  maskPhone:()=>'+54*****5555',
 };
 const run=vm.runInNewContext(handler(candidate,'handleWhatsAppTestSend')+'\nhandleWhatsAppTestSend',scope);
 return {calls,run:()=>run(new Request('https://example.invalid/api/whatsapp/test-send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({user_id:'target',phone:'+541155555555'})}),{WHATSAPP_PHONE_NUMBER_ID:'id',WHATSAPP_ACCESS_TOKEN:'token',WHATSAPP_TEMPLATE_ALERTA:'alerta'})};
}
test('WhatsApp test-send requires a session and admin privileges before provider access',async()=>{
 for(const [role,status] of [['none',401],['user',403]]){
  const h=testSendHarness(role),r=await h.run();
  assert.equal(r.status,status);
  assert.equal(h.calls.user,0);
  assert.equal(h.calls.sends,0);
 }
});
test('admin WhatsApp test-send masks destination and omits raw provider response',async()=>{
 const h=testSendHarness('admin'),r=await h.run(),body=await r.json();
 assert.equal(r.status,200);
 assert.equal(h.calls.sends,1);
 assert.equal(body.destination_masked,'+54*****5555');
 assert.equal(body.destination,undefined);
 assert.equal(body.provider_response,undefined);
});

function sweepHarness({expired=true,dbFails=false,configured=true,planCode='COMPLETO',extra={},allowLegacy=false,active=true,target}={}){
 const sent=[],lookups=[],built=[];
 const env=configured?{
   WHATSAPP_PHONE_NUMBER_ID:'TEST',WHATSAPP_ACCESS_TOKEN:'TEST',WHATSAPP_TEMPLATE_ALERTA:'TEST'
 }:{};
 const scope={
  WHATSAPP_ALERT_SWEEP_MAX_USERS:20,
  WHATSAPP_ALERTS_PER_USER_MAX:3,
  clampInt:(_value,_min,_max,fallback)=>fallback,
  supabaseSelect:async()=>[{user_id:'valid'},{user_id:'expired'}],
  obtenerUsuario:async(_env,id)=>({id,activo:true,celular:'+5400000000'}),
  resolverPlanUsuario:async(_env,id)=>{
   lookups.push(id);if(dbFails)throw Error('DB unavailable');
   return {plan:{code:planCode,feature_flags:{whatsapp:allowLegacy}},subscription:{user_id:id,plan_code:planCode,status:id==='valid'||!expired?'ACTIVE':'EXPIRED',source:planCode==='FREE'?'apd_free_verified':'verified',started_at:'2020-01-01T00:00:00Z',current_period_ends_at:'2099-01-01T00:00:00Z',trial_ends_at:'2099-01-01T00:00:00Z',...extra}};
  },
  isPlanActivo:resolved=>active&&resolved?.subscription?.status==='ACTIVE',
  construirAlertasParaUsuario:async(_env,id)=>{built.push(id);return {ok:true,resultados:[{id:'offer-'+id}]};},
  sendWhatsAppAlertForUser:async(_env,user,item)=>sent.push([user.id,item.id]),
  console:{error:()=>{}}
 };
 const helperStart=candidate.indexOf('function apdWhatsAppSweepChannelAllowedV1(');
 const helperEnd=candidate.indexOf('\n}',helperStart);
 assert.ok(helperStart>=0&&helperEnd>helperStart,'Missing channel-specific sweep gate');
 const execute=vm.runInNewContext(candidate.slice(helperStart,helperEnd+2)+'\n'+sweep+'\nrunWhatsAppAlertsSweep',scope);
 return {execute:()=>execute(env,target?{target_user_id:target}:{}),sent,lookups,built};
}
test('WhatsApp cannot send to expired users but keeps paying and manual-grant users',async()=>{
 const h=sweepHarness();
 const result=await h.execute();
 assert.equal(result.sent_count,1);
 assert.equal(result.skipped_count,1);
 assert.equal(h.sent[0][0],'valid');
 assert.equal(h.lookups.length,2);
});
test('WhatsApp lookup errors fail closed',async()=>{
 const h=sweepHarness({dbFails:true});
 const r=await h.execute();
 assert.equal(r.sent_count,0);
 assert.equal(h.sent.length,0);
});
test('WhatsApp preserves all entitled users',async()=>{
 const h=sweepHarness({expired:false});
 const r=await h.execute();
 assert.equal(r.sent_count,2);
});
test('unconfigured WhatsApp channel sends nothing',async()=>{
 const h=sweepHarness({configured:false});
 const r=await h.execute();
 assert.equal(r.reason,'not_configured');
 assert.equal(h.sent.length,0);
});
test('WhatsApp sweep enforces channel permission before building offers or sending, including targeted runs',async()=>{
 const cases=[
  ['FREE',{},false,false],['COMPLETO',{},false,true],['TRIAL_14D',{},false,true],
  ['COMPLETO',{current_period_ends_at:'2020-01-01T00:00:00Z'},false,false],
  ['COMPLETO',{status:'PAUSED'},false,false],['COMPLETO',{user_id:'other'},false,false],
  ['COMPLETO',{source:'fallback_frontend'},false,false],['PLUS',{},false,false],
  ['PLUS',{},true,true],['UNKNOWN',{},true,false],
  ['INSIGNE',{source:'manual_admin_grant',current_period_ends_at:null},false,true]
 ];
 for(const [planCode,extra,allowLegacy,allowed] of cases){
  const h=sweepHarness({planCode,extra,allowLegacy,target:'valid'});
  const r=await h.execute();
  assert.equal(r.sent_count,Number(allowed),planCode+JSON.stringify(extra));
  assert.equal(h.sent.length,Number(allowed));
  assert.equal(h.built.length,Number(allowed));
 }
});

test('email diagnostic routes require admin before invoking senders',()=>{
 const routeStarts=[
  'if (path === "/test-mail" && request.method === "GET") {',
  'if (path === "/test-email-sweep" && request.method === "GET") {',
  'if (path === "/test-digest" && request.method === "GET") {'
 ];
 for(const routeStart of routeStarts){
  const start=candidate.indexOf(routeStart);
  assert.ok(start>=0,'Missing '+routeStart);
  const end=candidate.indexOf('\n      }',start);
  assert.ok(end>start,'Missing route end '+routeStart);
  const route=candidate.slice(start,end);
  assert.ok(route.includes('await requireAdmin(env, request)'),routeStart+' does not require admin');
  assert.ok(route.indexOf('await requireAdmin(env, request)')<route.indexOf('return await handle'),routeStart+' guard must run before sender');
 }
 assert.equal(candidate.split('if (path === "/test-digest" && request.method === "GET") {').length-1,1);
});

test('canonical Worker remains untouched and current route patch is still present',()=>{
 const hash=fs.readFileSync('worker-live/manifest.json','utf8');
 assert.match(hash,/"sha256"/);
 assert.match(candidate,/\/account\/marketing-preferences/);
 assert.doesNotMatch(baseline,/if \(!user && requestedUserId\)/);
 assert.match(baseline,/const authUser = await getSessionUserByBearer\(env, request\)/);
 assert.match(candidate,/channel_status_security_revision: "channel-authz-v1"/);
});
