import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../worker-live/worker_hotfix.js',import.meta.url),'utf8');
function extractNamed(name){
  const re=new RegExp('^(?:async )?function '+name+'\\(','gm');
  const matches=[...source.matchAll(re)];
  assert.equal(matches.length,1,'expected a single candidate declaration for '+name);
  const start=matches[0].index,end=source.indexOf('\\n__name('+name+',',start);
  assert.ok(end>start,'missing candidate function boundary for '+name);
  return source.slice(start,end);
}
function extractGuard(name){
  const start=source.indexOf('function '+name+'(');
  const end=source.indexOf('\\n}',start);
  assert.ok(start>=0&&end>start,'missing candidate guard '+name);
  return source.slice(start,end+2);
}
const declarations=[
  extractGuard('apdAbcOfferDeadlineAuditV1'),
  extractGuard('apdStoredAbcOfferOpenAuditV1'),
  extractGuard('apdDigestReservationConfirmedAuditV1'),
  ...[
    'canonicalPlanCode','parseFechaFlexible','isPlanActivo','getPlanCodeValue','canShowPidForPlan',
    'runEmailAlertsSweep','buildEmailDigestDedupeKey','buildEmailAlertKey',
    'reserveEmailDigestDeliveryLog','finishEmailDigestDeliveryLog','extractBrevoMessageId',
    'isSupabaseDuplicateError','enviarMailBrevo','markEmailAlertsAsEmailed','clampInt'
  ].map(extractNamed)
].join('\\n');

const uid='11111111-1111-4111-8111-111111111111';
const now=Date.parse('2026-12-03T17:00:00Z');
const future='2035-01-01T00:00:00Z';
const expired='2020-01-01T00:00:00Z';

function fixture({planCode='COMPLETO',isExpired=false,planError=false,optOut=false}={}){
  let attempts=0,reserved=0,marked=0,finalized=0;
  const user={id:uid,nombre:'Fixture',email:'fixture@example.invalid',activo:true};
  const sub=planCode==='TRIAL_7D'
    ? {plan_code:planCode,status:'TRIALING',trial_ends_at:isExpired?expired:future}
    : {plan_code:planCode,status:'ACTIVE',current_period_ends_at:isExpired?expired:future};
  const resolved={plan:{code:planCode},subscription:sub};
  const row={id:1,offer_id:'fixture-offer',offer_payload:{estado:'PUBLICADA',cargo:'MAT',finoferta:future},last_seen_at:'2026-12-03T16:00:00Z'};
  const response=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
  const clock=now;
  const context=vm.createContext({
    Date:class extends Date{constructor(...args){super(...(args.length?args:[clock]));}static now(){return clock;}},
    Intl,URL,Response,console:{error(){},log(){},warn(){}},setTimeout,clearTimeout,
    __name:(x)=>x,__name2:(x)=>x,__name22:(x)=>x,__name222:(x)=>x,__name2222:(x)=>x,__name22222:(x)=>x,
    getChannelStateStore:()=>null,
    loadUsersMapByIds:async()=>new Map([[uid,user]]),
    supabaseSelect:async(_env,query)=>{
      if(query.startsWith('user_preferences?')) return optOut?[]:[{user_id:uid}];
      if(query.startsWith('user_offer_state?')) return [row];
      throw Error('Unexpected synthetic query');
    },
    resolverPlanUsuario:async()=>{if(planError)throw Error('synthetic plan lookup failure');return resolved;},
    refreshEmailUserOfferStateFromAbc:async()=>optOut
      ? {ok:true,skipped:true,reason:'email_preferences_disabled',total:0}
      : {ok:true,refreshed:true},
    normalizeOfferPayload:value=>value,
    applyPidVisibilityToAlerts:value=>value,
    enrichAlertsForRichChannels:async(_env,_user,items)=>items,
    buildDigestHtml:items=>JSON.stringify(items),
    getPlanCodeValue:value=>String(value?.plan?.code||value?.subscription?.plan_code||'').toUpperCase(),
    canShowPidForPlan:value=>String(value||'').toUpperCase()==='INSIGNE',
    buildEmailAlertKey:item=>String(item?.offer_id||item?.id||'fixture'),
    supabaseInsertReturning:async(_env,table,rowValue)=>{
      assert.equal(table,'notification_delivery_logs');reserved++;
      return [{id:1,...rowValue}];
    },
    supabasePatchById:async(_env,table)=>{
      if(table==='notification_delivery_logs') finalized++;
      else if(table==='user_offer_state') marked++;
      else throw Error('Unexpected synthetic patch');
    },
    supabaseInsert:async()=>{throw Error('Unreserved provider log is forbidden');},
    fetch:async(url,init)=>{
      assert.equal(String(url),'https://api.brevo.com/v3/smtp/email');
      assert.equal(init.method,'POST');attempts++;
      return response({messageId:'fixture-message'},201);
    }
  },{codeGeneration:{strings:false,wasm:false}});
  vm.runInContext(declarations,context,{timeout:3000});
  const env=Object.freeze({BREVO_API_KEY:'synthetic-only',BREVO_FROM_EMAIL:'sender@example.invalid'});
  return {
    run:()=>context.runEmailAlertsSweep(env,{source:'cron',slot_key:'2026-12-03_14',target_user_id:uid}),
    get attempts(){return attempts;},get reserved(){return reserved;},
    get marked(){return marked;},get finalized(){return finalized;}
  };
}

test('candidate email sweep uses the exact active-plan helper for FREE, COMPLETO and TRIAL_7D',async()=>{
  for(const planCode of ['FREE','COMPLETO','TRIAL_7D']){
    const f=fixture({planCode});
    const result=await f.run();
    assert.equal(result.sent_count,1,planCode);
    assert.equal(f.attempts,1,planCode);
    assert.equal(f.reserved,1,planCode);
  }
});

test('expired FREE, COMPLETO and TRIAL_7D plans fail closed before provider delivery',async()=>{
  for(const planCode of ['FREE','COMPLETO','TRIAL_7D']){
    const f=fixture({planCode,isExpired:true});
    const result=await f.run();
    assert.equal(result.sent_count,0,planCode);
    assert.equal(f.attempts,0,planCode);
    assert.equal(f.reserved,0,planCode);
  }
});

test('plan resolver errors fail closed before provider delivery',async()=>{
  const f=fixture({planError:true});
  const result=await f.run();
  assert.equal(result.sent_count,0);
  assert.equal(f.attempts,0);
  assert.equal(f.reserved,0);
});

test('targeted opt-out remains blocked even when cached offers exist',async()=>{
  const f=fixture({optOut:true});
  const result=await f.run();
  assert.equal(result.sent_count,0);
  assert.equal(f.attempts,0);
  assert.equal(f.reserved,0);
});
