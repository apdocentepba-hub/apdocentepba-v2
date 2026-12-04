import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stageWhatsAppSweepEntitlement} from './apd-whatsapp-sweep-entitlement-stage.mjs';
import {stageWhatsAppInboundPolicy} from './apd-whatsapp-inbound-policy-stage.mjs';
function extract(src,name){
 const anchor='async function '+name+'(';
 const a=src.indexOf(anchor),z=src.indexOf('\n__name('+name+',',a);
 assert.ok(a>=0&&z>a);
 return src.slice(a,z);
}
async function exercise(src,code,extra={},active=true){
 const sent=[];let reads=0;
 const h=extract(src,'handleWhatsAppWebhook'),r=extract(src,'resolveWhatsAppEntitlement');
 const a=src.indexOf('function apdWhatsAppSweepChannelAllowedV1('),z=src.indexOf('\n}',a);
 const g=a<0?'':src.slice(a,z+2);
 const bindings={
  ...Object.fromEntries([...new Set(h.match(/\b__name2*\b/g)||[])].map(n=>[n,x=>x])),
  resolverPlanUsuario:async()=>{if(extra.fail)throw Error('fixture');return {plan:{code,feature_flags:{whatsapp:extra.legacy===true}},subscription:{user_id:'fixture',plan_code:code,status:'ACTIVE',source:code==='FREE'?'apd_free_verified':'verified',started_at:'2020-01-01T00:00:00Z',current_period_ends_at:'2099-01-01T00:00:00Z',trial_ends_at:'2099-01-01T00:00:00Z',...extra}};},
  isPlanActivo:()=>active,
  findUserByWhatsAppNumber:async()=>({id:'fixture',activo:true}),
  saveWhatsAppState:async()=>null,obtenerPreferenciasUsuario:async()=>({alertas_whatsapp:true}),
  trySendWhatsAppText:async(_env,_to,message,context)=>{sent.push({message,context});return {ok:true};},
  supabaseSelect:async()=>{reads++;return [];},
  applyPidVisibilityToAlerts:x=>x,
  json2:(body,status=200)=>({body,status}),console:{error(){}}
 };
 const fn=new Function(...Object.keys(bindings),g+'\n'+r+'\n'+h+'\nreturn handleWhatsAppWebhook;')(...Object.values(bindings));
 const response=await fn({json:async()=>({entry:[{changes:[{value:{messages:[{from:'fixture',text:{body:'Alertas'}}]}}]}]})},{WHATSAPP_PHONE_NUMBER_ID:'fixture',WHATSAPP_ACCESS_TOKEN:'fixture'});
 assert.equal(response.status,200);
 return {sent,reads};
}
const cases=[
 ['FREE',{},true,false],['COMPLETO',{},true,true],['TRIAL_14D',{},true,true],
 ['COMPLETO',{current_period_ends_at:'2020-01-01T00:00:00Z'},true,false],
 ['COMPLETO',{status:'PAUSED'},true,false],['COMPLETO',{user_id:'other'},true,false],
 ['COMPLETO',{fail:true},true,false],['COMPLETO',{},false,false],
 ['PLUS',{legacy:true},true,true],['PLUS',{},true,false]
];
async function verify(raw,candidate){
 const old=await exercise(raw,'COMPLETO');
 assert.equal(old.sent[0].message.includes('Insigne'),true);
 for(const [code,extra,active,allowed] of cases){
  const result=await exercise(candidate,code,extra,active);
  assert.equal(result.reads,Number(allowed));
  assert.equal(result.sent.some(x=>x.context==='plan_not_allowed'),!allowed);
  assert.equal(result.sent.some(x=>x.message.includes('plan Insigne')),false);
  assert.equal(result.sent.some(x=>x.context==='lookup_start'),allowed);
 }
 return cases.length;
}

test('manual Alertas command respects same verified entitlement as automatic sweep',async()=>{const raw=readFileSync(new URL('../worker-live/worker_hotfix.js',import.meta.url),'utf8');const candidate=stageWhatsAppInboundPolicy(stageWhatsAppSweepEntitlement(raw).candidate).candidate;assert.equal(await verify(raw,candidate),10);});
