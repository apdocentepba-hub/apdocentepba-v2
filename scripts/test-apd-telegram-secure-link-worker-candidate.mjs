import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createApdTelegramSecureLinkWorkerCandidate} from './apd-telegram-secure-link-worker-candidate.mjs';
import telegramWorker from '../worker_telegram_hotfix.js';

const USER='11111111-1111-4111-8111-111111111111';
const SESSION='fixture-session';
const SECRET='offline-fixture-secret';
const now=()=>new Date('2026-12-04T12:00:00.000Z');

function jsonResponse(value,status=200) {
  return new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
}

function workerFixture({session=true,expired=false,userActive=true,planAllowed=true,baseWorkerOverride=null}={}) {
  const serviceCalls=[];
  const rpcCalls=[];
  const baseCalls=[];
  const kv=new Map();
  let issuedDigest='';
  const fetchImpl=async(input,init={})=>{
    const url=new URL(String(input));
    serviceCalls.push({url:url.href,method:init.method||'GET',headers:new Headers(init.headers||{})});
    if(url.pathname.endsWith('/sessions')) {
      const token=url.searchParams.get('token');
      if(!session||token!=='eq.'+SESSION)return jsonResponse([]);
      return jsonResponse([{token:SESSION,user_id:USER,activo:true,expires_at:expired?'2000-01-01T00:00:00.000Z':'2099-01-01T00:00:00.000Z'}]);
    }
    if(url.pathname.endsWith('/users')) {
      return jsonResponse([{id:USER,activo:userActive}]);
    }
    if(url.pathname.endsWith('/rpc/apd_telegram_issue_link')) {
      const args=JSON.parse(init.body||'{}');
      rpcCalls.push({name:'apd_telegram_issue_link',args});
      issuedDigest=args.p_digest;
      return jsonResponse({ok:true});
    }
    if(url.pathname.endsWith('/rpc/apd_telegram_consume_link')) {
      const args=JSON.parse(init.body||'{}');
      rpcCalls.push({name:'apd_telegram_consume_link',args});
      return jsonResponse(args.p_digest===issuedDigest?{ok:true,user_id:USER}:{ok:false});
    }
    throw new Error('Unexpected offline service request '+url.pathname);
  };
  const fixtureBaseWorker={privateChannelsHardened:true,fetch:async(request,env)=>{
    const url=new URL(request.url);
    baseCalls.push({path:url.pathname,request:request.clone()});
    if(url.pathname==='/api/telegram/status')return jsonResponse({ok:true,allowed_by_plan:planAllowed,bot_link:'legacy'});
    if(url.pathname==='/api/telegram/webhook') {
      const update=await request.json();
      const match=/^\/start ([0-9a-f-]{36})$/i.exec(update?.message?.text||'');
      if(!match)return jsonResponse({ok:false},400);
      const state={user_id:match[1],connected:true,chat_id:String(update.message.chat.id)};
      await env.EMAIL_SWEEP_STATE.put('telegram:user:'+match[1].toUpperCase(),JSON.stringify(state));
      return jsonResponse({ok:true,connected:true,state});
    }
    return jsonResponse({ok:true});
  }};
  const baseWorker=baseWorkerOverride||fixtureBaseWorker;
  const candidate=createApdTelegramSecureLinkWorkerCandidate({baseWorker,fetchImpl});
  const env={
    SUPABASE_URL:'https://offline.supabase.invalid',
    SUPABASE_SERVICE_ROLE_KEY:'fixture-only',
    TELEGRAM_BOT_USERNAME:'fixture_bot',
    TELEGRAM_WEBHOOK_SECRET:SECRET,
    EMAIL_SWEEP_STATE:{
      get:async key=>kv.get(key)||null,
      put:async(key,value)=>kv.set(key,value)
    }
  };
  return {candidate,env,serviceCalls,rpcCalls,baseCalls,kv};
}

function issueRequest(token=SESSION) {
  return new Request('https://api.fixture.invalid/api/telegram/link',{
    method:'POST',headers:{Authorization:'Bearer '+token}
  });
}

function webhookRequest(text,secret=SECRET) {
  return new Request('https://api.fixture.invalid/api/telegram/webhook',{
    method:'POST',
    headers:{'X-Telegram-Bot-Api-Secret-Token':secret,'Content-Type':'application/json'},
    body:JSON.stringify({update_id:77,message:{
      chat:{id:777001,type:'private'},
      from:{id:777001,is_bot:false,username:'offline_fixture',first_name:'Fixture'},
      text
    }})
  });
}

test('worker candidate rejects absent, UUID-only, expired or inactive sessions before plan lookup/RPC',async()=>{
  for(const fixture of [
    workerFixture({session:false}),
    workerFixture({expired:true}),
    workerFixture({userActive:false})
  ]) {
    const response=await fixture.candidate.fetch(issueRequest(),fixture.env,{});
    assert.equal(response.status,401);
    assert.equal(fixture.baseCalls.length,0);
    assert.equal(fixture.rpcCalls.length,0);
  }
  const uuidBearer=workerFixture({session:false});
  const response=await uuidBearer.candidate.fetch(issueRequest(USER),uuidBearer.env,{});
  assert.equal(response.status,401);
  assert.equal(uuidBearer.rpcCalls.length,0);
});


test('worker candidate requires explicit injection of a private-channel hardened base',()=>{
  assert.throws(()=>createApdTelegramSecureLinkWorkerCandidate({fetchImpl:async()=>jsonResponse([])}),/hardened baseWorker/);
  assert.throws(()=>createApdTelegramSecureLinkWorkerCandidate({baseWorker:telegramWorker,fetchImpl:async()=>jsonResponse([])}),/hardened baseWorker/);
});

test('status rejects UUID-only bearer and cross-user query before delegating to base Worker',async()=>{
  const noSession=workerFixture({session:false});
  const uuidOnly=await noSession.candidate.fetch(new Request('https://api.fixture.invalid/api/telegram/status?user_id='+USER,{
    headers:{Authorization:'Bearer '+USER}
  }),noSession.env,{});
  assert.equal(uuidOnly.status,401);
  assert.equal(noSession.baseCalls.length,0);

  const crossUser=workerFixture();
  const cross=await crossUser.candidate.fetch(new Request('https://api.fixture.invalid/api/telegram/status?user_id=22222222-2222-4222-8222-222222222222',{
    headers:{Authorization:'Bearer '+SESSION}
  }),crossUser.env,{});
  assert.equal(cross.status,403);
  assert.equal(crossUser.baseCalls.length,0);
});

test('status authenticates active session and sanitizes the base response',async()=>{
  const f=workerFixture();
  const response=await f.candidate.fetch(new Request('https://api.fixture.invalid/api/telegram/status',{
    headers:{Authorization:'Bearer '+SESSION}
  }),f.env,{});
  assert.equal(response.status,200);
  const body=await response.json();
  assert.equal(body.bot_link,undefined);
  assert.equal(body.link_endpoint,'/api/telegram/link');
  assert.equal(f.baseCalls.filter(x=>x.path==='/api/telegram/status').length,1);
});

test('worker candidate requires allowed_by_plan from base Worker before issuing',async()=>{
  const f=workerFixture({planAllowed:false});
  const response=await f.candidate.fetch(issueRequest(),f.env,{});
  assert.equal(response.status,403);
  assert.equal(f.baseCalls.filter(x=>x.path==='/api/telegram/status').length,1);
  assert.equal(f.rpcCalls.length,0);
});

test('service-role access is confined to session/user reads and two allowlisted Telegram RPCs',async()=>{
  const f=workerFixture();
  const issued=await f.candidate.fetch(issueRequest(),f.env,{});
  assert.equal(issued.status,200);
  const token=new URL((await issued.json()).bot_link).searchParams.get('start');
  const consumed=await f.candidate.fetch(webhookRequest('/start '+token),f.env,{});
  assert.equal(consumed.status,200);
  assert.deepEqual(f.rpcCalls.map(x=>x.name),['apd_telegram_issue_link','apd_telegram_consume_link']);
  for(const call of f.serviceCalls) {
    assert.equal(call.headers.get('apikey'),'fixture-only');
    assert.equal(call.headers.get('authorization'),'Bearer fixture-only');
    assert.ok(call.url.startsWith('https://offline.supabase.invalid/'));
  }
});

test('valid secure token delegates internal UUID start and persists legacy KV state',async()=>{
  const f=workerFixture();
  const issued=await f.candidate.fetch(issueRequest(),f.env,{});
  assert.equal(issued.status,200);
  const token=new URL((await issued.json()).bot_link).searchParams.get('start');
  const response=await f.candidate.fetch(webhookRequest('/start '+token),f.env,{});
  assert.equal(response.status,200);
  const internal=f.baseCalls.find(x=>x.path==='/api/telegram/webhook');
  assert.ok(internal);
  const update=await internal.request.clone().json();
  assert.equal(update.message.text,'/start '+USER);
  const state=JSON.parse(await f.env.EMAIL_SWEEP_STATE.get('telegram:user:'+USER));
  assert.equal(state.connected,true);
  assert.equal(state.chat_id,'777001');
});

test('actual hash-pinned base Worker stores Telegram state without real network or database',async()=>{
  const kv=new Map();
  const serviceCalls=[];
  const rpcCalls=[];
  let issuedDigest='';
  const serviceFetch=async(input,init={})=>{
    const url=new URL(String(input));
    serviceCalls.push({url:url.href,method:init.method||'GET',headers:new Headers(init.headers||{})});
    if(url.pathname.endsWith('/sessions'))return jsonResponse([{token:SESSION,user_id:USER,activo:true,expires_at:'2099-01-01T00:00:00.000Z'}]);
    if(url.pathname.endsWith('/users'))return jsonResponse([{id:USER,nombre:'Fixture',apellido:'User',email:'fixture@example.invalid',activo:true,es_admin:false}]);
    if(url.pathname.endsWith('/rpc/apd_telegram_issue_link')) {
      const args=JSON.parse(init.body||'{}');rpcCalls.push('apd_telegram_issue_link');issuedDigest=args.p_digest;return jsonResponse({ok:true});
    }
    if(url.pathname.endsWith('/rpc/apd_telegram_consume_link')) {
      const args=JSON.parse(init.body||'{}');rpcCalls.push('apd_telegram_consume_link');return jsonResponse(args.p_digest===issuedDigest?{ok:true,user_id:USER}:{ok:false});
    }
    throw new Error('Unexpected secure service request '+url.pathname);
  };
  const originalFetch=globalThis.fetch;
  const networkAttempts=[];
  globalThis.fetch=async(input,init={})=>{
    const url=new URL(String(input));
    if(url.hostname!=='offline.supabase.invalid') {
      networkAttempts.push(url.hostname);
      throw new Error('network_disabled_in_offline_test');
    }
    const path=url.pathname;
    if(path.endsWith('/sessions'))return jsonResponse([{token:SESSION,user_id:USER,activo:true,expires_at:'2099-01-01T00:00:00.000Z'}]);
    if(path.endsWith('/users'))return jsonResponse([{id:USER,nombre:'Fixture',apellido:'User',email:'fixture@example.invalid',celular:'',activo:true,es_admin:false}]);
    if(path.endsWith('/user_subscriptions')||path.endsWith('/subscription_plans'))return jsonResponse([]);
    if(path.endsWith('/notification_delivery_logs'))return jsonResponse([]);
    return jsonResponse([]);
  };
  const candidate=createApdTelegramSecureLinkWorkerCandidate({baseWorker:{privateChannelsHardened:true,fetch:telegramWorker.fetch.bind(telegramWorker)},fetchImpl:serviceFetch});
  const env={
    SUPABASE_URL:'https://offline.supabase.invalid',
    SUPABASE_SERVICE_ROLE_KEY:'fixture-only',
    TELEGRAM_BOT_USERNAME:'fixture_bot',
    TELEGRAM_WEBHOOK_SECRET:SECRET,
    EMAIL_SWEEP_STATE:{get:async key=>kv.get(key)||null,put:async(key,value)=>kv.set(key,value)}
  };
  try {
    const issued=await candidate.fetch(issueRequest(),env,{});
    assert.equal(issued.status,200);
    const token=new URL((await issued.json()).bot_link).searchParams.get('start');
    const linked=await candidate.fetch(webhookRequest('/start '+token),env,{});
    assert.equal(linked.status,200);
    const state=JSON.parse(kv.get('telegram:user:'+USER));
    assert.equal(state.connected,true);
    assert.equal(state.chat_id,'777001');
    assert.equal(state.last_update_id,77);
    assert.deepEqual(rpcCalls,['apd_telegram_issue_link','apd_telegram_consume_link']);
    assert.equal(networkAttempts.length,0);
    assert.ok(serviceCalls.every(call=>call.url.startsWith('https://offline.supabase.invalid/')));
  } finally {
    globalThis.fetch=originalFetch;
  }
});


test('composes secure Telegram wrapper with the built private-channel Worker offline',async()=>{
  const build=spawnSync(process.execPath,['scripts/build-private-channel-status-candidate.mjs'],{encoding:'utf8'});
  assert.equal(build.status,0,build.stderr||build.stdout);
  const privateTests=spawnSync(process.execPath,['--test','scripts/test-private-channel-status-candidate.mjs'],{encoding:'utf8'});
  assert.equal(privateTests.status,0,privateTests.stderr||privateTests.stdout);
  const candidatePath=resolve('tmp/apd-private-channel-status-candidate/worker_hotfix.mjs');
  const built=await import(pathToFileURL(candidatePath).href+'?candidate='+Date.now());
  const baseWorker={...built.default,privateChannelsHardened:true};
  assert.equal(typeof baseWorker.fetch,'function');

  const originalFetch=globalThis.fetch;
  const fixtureFetch=async(input)=>{
    const url=new URL(String(input));
    assert.equal(url.origin,'https://offline.supabase.invalid','composed candidate attempted a non-Supabase network call');
    if(url.pathname.endsWith('/sessions'))return jsonResponse([{token:SESSION,user_id:USER,activo:true,expires_at:'2099-01-01T00:00:00.000Z'}]);
    if(url.pathname.endsWith('/users'))return jsonResponse([{id:USER,activo:true,es_admin:false}]);
    if(url.pathname.endsWith('/user_preferences'))return jsonResponse([]);
    if(url.pathname.endsWith('/subscription_plans')||url.pathname.endsWith('/user_subscriptions'))return jsonResponse([]);
    throw new Error('Unexpected composed candidate request '+url.pathname);
  };
  globalThis.fetch=fixtureFetch;
  try {
    const fixture=workerFixture({baseWorkerOverride:baseWorker});
    const status=await fixture.candidate.fetch(new Request('https://api.fixture.invalid/api/telegram/status?user_id='+USER,{headers:{Authorization:'Bearer '+SESSION}}),fixture.env,{});
    assert.equal(status.status,200);
    const statusBody=await status.json();
    assert.equal(statusBody.link_endpoint,'/api/telegram/link');
    assert.equal(statusBody.bot_link,undefined);

    const issued=await fixture.candidate.fetch(issueRequest(),fixture.env,{});
    assert.equal(issued.status,200);
    const issuedBody=await issued.json();
    const startToken=new URL(issuedBody.bot_link).searchParams.get('start');
    assert.match(startToken,/^[A-Za-z0-9_-]{43}$/);

    const webhook=await fixture.candidate.fetch(webhookRequest('/start '+startToken),fixture.env,{});
    assert.equal(webhook.status,200);
    const webhookBody=await webhook.json();
    assert.equal(webhookBody.ok,true);
    assert.equal(fixture.kv.has('telegram:user:'+USER.toUpperCase()),true);

    const legacy=await fixture.candidate.fetch(webhookRequest('/start '+USER),fixture.env,{});
    assert.equal(legacy.status,400);
    assert.equal(fixture.rpcCalls.length,2,'legacy UUID must be rejected before token consumption');
  } finally {
    globalThis.fetch=originalFetch;
  }
});

test('external legacy UUID start is never delegated to base Worker',async()=>{
  const f=workerFixture();
  const before=f.baseCalls.length;
  const response=await f.candidate.fetch(webhookRequest('/start '+USER),f.env,{});
  assert.equal(response.status,400);
  assert.equal(f.baseCalls.length,before);
  assert.equal(f.kv.size,0);
});
