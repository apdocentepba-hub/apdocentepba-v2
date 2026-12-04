import test from 'node:test';
import assert from 'node:assert/strict';
import { buildApdTelegramSecureLinkCandidate } from './build-apd-telegram-secure-link-candidate.mjs';

const USER='11111111-1111-4111-8111-111111111111';
const SECRET='offline-fixture-secret';

function fixture() {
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
    baseFetch:async(request)=>{baseCalls.push(request.url);return new Response('delegated',{status:202});},
    authenticate:async(request)=>request.headers.get('Authorization')==='Bearer fixture-session'?user:null,
    rpc,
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

test('non-link routes keep delegating to the supplied base worker',async()=>{
  const f=fixture();
  const response=await f.candidate.fetch(new Request('https://api.fixture.invalid/api/telegram/status'));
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
