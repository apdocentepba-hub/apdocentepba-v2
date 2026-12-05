import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {buildApdTelegramSecureLinkCandidate} from './build-apd-telegram-secure-link-candidate.mjs';
import telegramWorker from '../worker_telegram_hotfix.js';

const SOURCE_BLOB_PINS={
  'worker_telegram_hotfix.js':'b0e29b7116f96950356638a60b2b87366114b3e3',
  'worker_pid_lookup_hotfix.js':'f4387786068281986c146a2ee9df7f0a2d1b5276',
  'worker_plan_price_policy_hotfix.js':'559fc988a87d659d09ebc549a6e7744eb1fc6c3d',
  'worker_plan_catalog_hotfix.js':'26c7512dc1d8ab1f2b209a3838c2d400731e14aa',
  'worker_payment_notifications_hotfix.js':'cc4a66c4e99f67c0d1a8576688b6c64af947e7bc',
  'worker_subscription_reconciliation_hotfix.js':'a21770fc6125a1cb559683e020ee458b613ad141',
  'worker_recurring_plan_change_hotfix.js':'9129fcfb178e5995ea3bf0639e2f3704dd9bfa74',
  'worker_subscription_state_hotfix.js':'2addc1d81a9630621b45b9e8cc328e5ce0aa0edd',
  'worker_autorenew_optin_hotfix.js':'f4262e6a70368cca60f9e07783f331b7b3c1dfd2',
  'worker_subscription_hotfix.js':'95742d55675050e526f615894c634ca504ee0720',
  'worker_hotfix.js':'43722a7c470d0fd9bf5f20af762c45e1a22237bc',
  'profile_listados_api.js':'581b182033d12f730cc7809a798d0b15db24d7f0',
  'repositorio_api.js':'5461bb9380dab6a7c1bd047d96d9e6d824220508',
  'worker.js':'9eed9a96fca798f6652dc49114c32d63afb3318c'
};
function gitBlobSha1(buffer) {
  return createHash('sha1').update('blob '+buffer.length+'\0').update(buffer).digest('hex');
}


const USER='11111111-1111-4111-8111-111111111111';
const SECRET='offline-fixture-secret';

function fixture(baseFetchOverride) {
  let user={id:USER,activo:true};
  const challenges=new Map();
  const links=new Map();
  const calls=[];
  const rpc=async(name,args)=>{
    calls.push({name,args});
    if(name==='apd_telegram_issue_link'){
      challenges.set(args.p_user_id,{digest:args.p_digest,expires_at:Date.now()+300_000});
      return {ok:true};
    }
    const match=[...challenges].find(([,row])=>row.digest===args.p_digest&&row.expires_at>Date.now());
    if(!match)return {ok:false};
    challenges.delete(match[0]);
    if(links.has(match[0])&&links.get(match[0])!==args.p_chat_id)return {ok:false};
    if([...links].some(([id,chat])=>id!==match[0]&&chat===args.p_chat_id))return {ok:false};
    links.set(match[0],args.p_chat_id);
    return {ok:true,user_id:match[0]};
  };
  const baseCalls=[];
  const candidate=buildApdTelegramSecureLinkCandidate({
    baseFetch:baseFetchOverride||(async(request)=>{baseCalls.push(request.url);const path=new URL(request.url).pathname;if(path==='/api/telegram/status'||path==='/api/whatsapp/status')return new Response(JSON.stringify({ok:true,connected:false,allowed_by_plan:true}),{status:202,headers:{'Content-Type':'application/json'}});return new Response('delegated',{status:path==='/api/telegram/webhook'?200:202});}),
    authenticate:async(request)=>request.headers.get('Authorization')==='Bearer fixture-session'?user:null,
    rpc,
    getTelegramStatus:async()=>({status:200,body:{allowed_by_plan:true,user_id:USER}}),
    botUsername:'fixture_bot',
    getWebhookSecret:()=>SECRET
  });
  return {candidate,calls,baseCalls,links,setUser:value=>user=value};
}
async function postLink(candidate,authorization='Bearer fixture-session') {
  return candidate.fetch(new Request('https://api.fixture.invalid/api/telegram/link',{
    method:'POST',headers:{Authorization:authorization}
  }));
}
async function webhook(candidate,text,secret=SECRET) {
  return candidate.fetch(new Request('https://api.fixture.invalid/api/telegram/webhook',{
    method:'POST',headers:{'X-Telegram-Bot-Api-Secret-Token':secret,'Content-Type':'application/json'},
    body:JSON.stringify({message:{chat:{id:987654,type:'private'},from:{id:987654,is_bot:false},text}})
  }));
}

test('POST /api/telegram/link issues a one-use opaque token and stores only its digest',async()=>{
  const f=fixture();
  const response=await postLink(f.candidate);
  assert.equal(response.status,200);
  const body=await response.json();
  const token=new URL(body.bot_link).searchParams.get('start');
  assert.match(token,/^[A-Za-z0-9_-]{43}$/);
  assert.equal(body.expires_in,300);
  assert.match(f.calls[0].args.p_digest,/^[0-9a-f]{64}$/);
  assert.equal(JSON.stringify(f.calls).includes(token),false);
  assert.equal(response.headers.get('cache-control'),'private, no-store');
});

test('link issuance requires an authenticated active account and POST',async()=>{
  const f=fixture();
  assert.equal((await postLink(f.candidate,'')).status,401);
  const get=await f.candidate.fetch(new Request('https://api.fixture.invalid/api/telegram/link'));
  assert.equal(get.status,405);
  assert.equal(f.calls.length,0);
});

test('opaque start token is consumed by the candidate webhook exactly once',async()=>{
  const f=fixture();
  const response=await postLink(f.candidate);
  const token=new URL((await response.json()).bot_link).searchParams.get('start');
  assert.equal((await webhook(f.candidate,'/start '+token)).status,200);
  assert.equal(f.links.get(USER),'987654');
  assert.equal((await webhook(f.candidate,'/start '+token)).status,403);
});

test('legacy UUID /start is rejected and never delegated to legacy handler',async()=>{
  const f=fixture();
  const response=await webhook(f.candidate,'/start '+USER);
  assert.equal(response.status,400);
  assert.equal(f.calls.length,0);
  assert.equal(f.baseCalls.length,0);
});

test('valid-looking token with missing or wrong webhook secret is rejected',async()=>{
  const f=fixture();
  const issued=await postLink(f.candidate);
  const token=new URL((await issued.json()).bot_link).searchParams.get('start');
  assert.equal((await webhook(f.candidate,'/start '+token,'wrong-secret')).status,401);
  assert.equal(f.calls.length,1);
});

test('Telegram status requires an active authenticated account and rejects another user id',async()=>{
  const f=fixture();
  const anonymous=await f.candidate.fetch(new Request('https://api.fixture.invalid/api/telegram/status'));
  assert.equal(anonymous.status,401);
  assert.equal(f.baseCalls.length,0);

  const mismatch=await f.candidate.fetch(new Request('https://api.fixture.invalid/api/telegram/status?user_id=22222222-2222-4222-8222-222222222222',{
    headers:{Authorization:'Bearer fixture-session'}
  }));
  assert.equal(mismatch.status,403);
  assert.equal(f.baseCalls.length,0);

  f.setUser({id:USER,activo:false});
  const inactive=await f.candidate.fetch(new Request('https://api.fixture.invalid/api/telegram/status',{
    headers:{Authorization:'Bearer fixture-session'}
  }));
  assert.equal(inactive.status,401);
  assert.equal(f.baseCalls.length,0);
});

test('WhatsApp status also requires an active session and same-account identity',async()=>{
  const f=fixture();
  const anonymous=await f.candidate.fetch(new Request('https://api.fixture.invalid/api/whatsapp/status'));
  assert.equal(anonymous.status,401);
  assert.equal(f.baseCalls.length,0);
  const mismatch=await f.candidate.fetch(new Request('https://api.fixture.invalid/api/whatsapp/status?user_id=22222222-2222-4222-8222-222222222222',{headers:{Authorization:'Bearer fixture-session'}}));
  assert.equal(mismatch.status,403);
  assert.equal(f.baseCalls.length,0);
  const own=await f.candidate.fetch(new Request('https://api.fixture.invalid/api/whatsapp/status',{headers:{Authorization:'Bearer fixture-session'}}));
  assert.equal(own.status,202);
  assert.equal(f.baseCalls.length,1);
});

test('channel preferences require an active session and reject a client-supplied other user',async()=>{
  const f=fixture();
  const makeRequest=(headers,body)=>new Request('https://api.fixture.invalid/api/guardar-preferencias',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
  const anonymous=await f.candidate.fetch(makeRequest({}, {user_id:USER,preferencias:{alertas_telegram:true}}));
  assert.equal(anonymous.status,401);
  assert.equal(f.baseCalls.length,0);
  const mismatch=await f.candidate.fetch(makeRequest({Authorization:'Bearer fixture-session'}, {user_id:'22222222-2222-4222-8222-222222222222',preferencias:{alertas_telegram:true}}));
  assert.equal(mismatch.status,403);
  assert.equal(f.baseCalls.length,0);
  const own=await f.candidate.fetch(makeRequest({Authorization:'Bearer fixture-session'}, {user_id:USER,preferencias:{alertas_telegram:true}}));
  assert.equal(own.status,202);
  assert.equal(f.baseCalls.length,1);
});

test('WhatsApp webhook verification requires an explicitly configured token',async()=>{
  const f=fixture();
  const url='https://api.fixture.invalid/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=apdocente_token&hub.challenge=challenge';
  assert.equal((await f.candidate.fetch(new Request(url),{},{})).status,503);
  assert.equal(f.baseCalls.length,0);
  const valid=await f.candidate.fetch(new Request('https://api.fixture.invalid/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=fixture-verify&hub.challenge=challenge'),{WHATSAPP_VERIFY_TOKEN:'fixture-verify'},{});
  assert.equal(valid.status,200);
  assert.equal(await valid.text(),'challenge');
  assert.equal(f.baseCalls.length,0);
});

test('WhatsApp POST webhook verifies the Meta HMAC before delegation',async()=>{
  const f=fixture();
  const body=JSON.stringify({entry:[]}),secret='fixture-meta-secret';
  const key=await webcrypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const digest=new Uint8Array(await webcrypto.subtle.sign('HMAC',key,new TextEncoder().encode(body)));
  const signature='sha256='+Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('');
  const makeRequest=(sig)=>new Request('https://api.fixture.invalid/api/whatsapp/webhook',{method:'POST',headers:{'X-Hub-Signature-256':sig,'Content-Type':'application/json'},body});
  assert.equal((await f.candidate.fetch(makeRequest(signature),{},{})).status,503);
  assert.equal((await f.candidate.fetch(makeRequest('sha256='+'0'.repeat(64)),{WHATSAPP_APP_SECRET:secret},{})).status,401);
  assert.equal(f.baseCalls.length,0);
  const accepted=await f.candidate.fetch(makeRequest(signature),{WHATSAPP_APP_SECRET:secret},{});
  assert.equal(accepted.status,202);
  assert.equal(f.baseCalls.length,1);
});

test('authenticated Telegram status delegates and suppresses legacy UUID links',async()=>{
  const f=fixture(async()=>new Response(JSON.stringify({ok:true,bot_link:'https://t.me/fixture_bot?start='+USER}),{
    status:200,headers:{'Content-Type':'application/json'}
  }));
  const response=await f.candidate.fetch(new Request('https://api.fixture.invalid/api/telegram/status',{
    headers:{Authorization:'Bearer fixture-session'}
  }));
  assert.equal(response.status,200);
  assert.equal(f.baseCalls.length,0);
  const body=await response.json();
  assert.equal(body.bot_link,undefined);
  assert.equal(body.link_endpoint,'/api/telegram/link');
});

test('non-link routes keep delegating to the supplied base worker',async()=>{
  const f=fixture();
  const response=await f.candidate.fetch(new Request('https://api.fixture.invalid/api/telegram/status',{
    headers:{Authorization:'Bearer fixture-session'}
  }));
  assert.equal(response.status,202);
  assert.equal(f.baseCalls.length,1);
});

test('link endpoint preflight supports browser Authorization without delegating',async()=>{
  const f=fixture();
  const response=await f.candidate.fetch(new Request('https://api.fixture.invalid/api/telegram/link',{
    method:'OPTIONS',headers:{Origin:'https://alertasapd.example', 'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,content-type'}
  }));
  assert.equal(response.status,204);
  assert.equal(response.headers.get('access-control-allow-origin'),'*');
  assert.match(response.headers.get('access-control-allow-headers'),/authorization/i);
  assert.match(response.headers.get('access-control-allow-methods'),/POST/i);
  assert.equal(f.baseCalls.length,0);
});

test('imports the hash-pinned candidate/base Worker dependency closure',()=>{
  for(const [path,expected] of Object.entries(SOURCE_BLOB_PINS)){
    const source=readFileSync(fileURLToPath(new URL('../'+path,import.meta.url)));
    assert.equal(gitBlobSha1(source),expected,path+' changed from reviewed base');
  }
});

test('adapter intercepts secure Telegram routes around the real offline Worker and delegates a static base route',async()=>{
  const f=fixture((request,env,ctx)=>{
    f.baseCalls.push(request.url);
    return telegramWorker.fetch(request,env,ctx);
  });
  const originalFetch=globalThis.fetch;
  let unexpectedFetches=0;
  globalThis.fetch=async(input)=>{
    const url=new URL(String(input));
    if(url.hostname!=='offline.supabase.invalid'){
      unexpectedFetches++;
      throw new Error('network_disabled_in_offline_test');
    }
    return new Response('[]',{status:200,headers:{'Content-Type':'application/json'}});
  };
  const kv=new Map();
  const runtimeEnv={
    SUPABASE_URL:'https://offline.supabase.invalid',
    SUPABASE_SERVICE_ROLE_KEY:'fixture-only',
    TELEGRAM_WEBHOOK_SECRET:SECRET,
    EMAIL_SWEEP_STATE:{get:async key=>kv.get(key)||null,put:async(key,value)=>kv.set(key,value)}
  };
  try{
    const issued=await postLink(f.candidate);
    assert.equal(issued.status,200);
    const token=new URL((await issued.json()).bot_link).searchParams.get('start');
    assert.equal(f.baseCalls.length,0);
    const update={message:{chat:{id:987654,type:'private'},from:{id:987654,is_bot:false},text:'/start '+token}};
    const linked=await f.candidate.fetch(new Request('https://api.fixture.invalid/api/telegram/webhook',{
      method:'POST',headers:{'X-Telegram-Bot-Api-Secret-Token':SECRET,'Content-Type':'application/json'},body:JSON.stringify(update)
    }),runtimeEnv,{});
    assert.equal(linked.status,200);
    assert.equal(f.baseCalls.length,1);
    const state=JSON.parse(kv.get('telegram:user:'+USER));
    assert.equal(state.connected,true);
    assert.equal(state.chat_id,'987654');
    assert.equal((await webhook(f.candidate,'/start '+USER)).status,400);
    assert.equal(f.baseCalls.length,1);
    const delegated=await f.candidate.fetch(new Request('https://api.fixture.invalid/api/pid-listados'),{},undefined);
    assert.equal(delegated.status,200);
    const body=await delegated.json();
    assert.equal(body.ok,true);
    assert.ok(Array.isArray(body.listados));
    assert.equal(f.baseCalls.length,2);
    assert.equal(unexpectedFetches,0);
  } finally {
    globalThis.fetch=originalFetch;
  }
});

test('actual Worker status does not expose legacy UUID deep links',async()=>{
  const f=fixture((request,env,ctx)=>telegramWorker.fetch(request,env,ctx));
  const originalFetch=globalThis.fetch;
  const syntheticRequests=[];
  globalThis.fetch=async(input)=>{
    const url=new URL(String(input));
    syntheticRequests.push(url.href);
    let rows=[];
    if(url.pathname.endsWith('/sessions')) rows=[{
      token:'fixture-session',user_id:USER,expires_at:'2099-01-01T00:00:00.000Z',activo:true
    }];
    if(url.pathname.endsWith('/users')) rows=[{
      id:USER,nombre:'Fixture',apellido:'User',email:'fixture@example.invalid',activo:true,es_admin:false
    }];
    return new Response(JSON.stringify(rows),{status:200,headers:{'Content-Type':'application/json'}});
  };
  const env={
    SUPABASE_URL:'https://offline.supabase.invalid',
    SUPABASE_SERVICE_ROLE_KEY:'fixture-only',
    TELEGRAM_BOT_USERNAME:'fixture_bot'
  };
  try {
    const response=await f.candidate.fetch(new Request('https://api.fixture.invalid/api/telegram/status',{
      headers:{Authorization:'Bearer fixture-session'}
    }),env,{});
    assert.equal(response.status,200);
    const body=await response.json();
    assert.equal(body.connected,false);
    assert.equal(body.bot_link,undefined);
    assert.equal(body.link_endpoint,'/api/telegram/link');
    assert.ok(syntheticRequests.length>0);
    assert.ok(syntheticRequests.every(url=>url.startsWith('https://offline.supabase.invalid/')));
  } finally {
    globalThis.fetch=originalFetch;
  }
});


test('authenticated private status rejects invalid upstream content without exposing it',async()=>{
  const f=fixture(async()=>new Response('invalid fixture',{status:200,headers:{'Cache-Control':'public'}}));
  for(const channel of ['telegram','whatsapp']){
    const r=await f.candidate.fetch(new Request('https://api.fixture.invalid/api/'+channel+'/status',{headers:{Authorization:'Bearer fixture-session'}}));
    assert.equal(r.status,502);assert.equal(r.headers.get('Cache-Control'),'private, no-store');
    assert.deepEqual(await r.json(),{ok:false,error:'channel_status_unavailable'});
  }
});
