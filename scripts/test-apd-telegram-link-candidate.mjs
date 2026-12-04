import test from 'node:test';
import assert from 'node:assert/strict';
import {issueTelegramLink,consumeTelegramLink} from './apd-telegram-link-candidate.mjs';
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
function fixture(){
 let user={id:A,activo:true},now=0;const challenges=new Map(),links=new Map(),calls=[];
 const rpc=async(name,p)=>{calls.push({name,p});if(name==='apd_telegram_issue_link'){challenges.set(p.p_user_id,{digest:p.p_digest,expires:now+300});return {ok:true};}const row=[...challenges].find(([,v])=>v.digest===p.p_digest&&v.expires>now);if(!row)return {ok:false};challenges.delete(row[0]);if([...links].some(([id,c])=>c===p.p_chat_id&&id!==row[0])||links.has(row[0])&&links.get(row[0])!==p.p_chat_id)return {ok:false};links.set(row[0],p.p_chat_id);return {ok:true,user_id:row[0]};};
 const issue=()=>issueTelegramLink({request:new Request('https://fixture.invalid',{method:'POST'}),authenticate:async()=>user,rpc,botUsername:'fixture_bot'});
 const consume=(token,{secret='fixture-secret',chat=100,from=chat,type='private'}={})=>consumeTelegramLink({request:new Request('https://fixture.invalid',{method:'POST',headers:{'X-Telegram-Bot-Api-Secret-Token':secret},body:JSON.stringify({message:{chat:{id:chat,type},from:{id:from,is_bot:false},text:'/start '+token}})}),configuredSecret:'fixture-secret',rpc});
 return {issue,consume,calls,links,setUser:x=>user=x,advance:()=>now+=301};
}
const token=x=>new URL(x.body.bot_link).searchParams.get('start');
test('authenticated issue produces opaque 43-character code; only hash stored',async()=>{const f=fixture(),r=await f.issue();assert.equal(r.status,200);const t=token(r);assert.match(t,/^[A-Za-z0-9_-]{43}$/);assert.equal(f.calls[0].p.p_user_id,A);assert.match(f.calls[0].p.p_digest,/^[0-9a-f]{64}$/);assert.ok(!JSON.stringify(f.calls).includes(t));assert.equal(r.headers['Cache-Control'],'private, no-store');});
test('unauthenticated or inactive issuance denied',async()=>{const f=fixture();f.setUser(null);assert.equal((await f.issue()).status,401);f.setUser({id:A,activo:false});assert.equal((await f.issue()).status,401);assert.equal(f.calls.length,0);});
test('valid code consumed once',async()=>{const f=fixture(),t=token(await f.issue());assert.equal((await f.consume(t)).status,200);assert.equal((await f.consume(t)).status,403);});
test('legacy UUID and forged code rejected',async()=>{const f=fixture();assert.equal((await f.consume(A)).status,400);assert.equal((await f.consume('A'.repeat(43))).status,403);});
test('webhook secret and private sender required',async()=>{const f=fixture(),t=token(await f.issue());assert.equal((await f.consume(t,{secret:'wrong'})).status,401);assert.equal((await f.consume(t,{type:'group'})).status,400);assert.equal((await f.consume(t,{from:200})).status,400);assert.equal(f.calls.length,1);});
test('expiry and rotation reject old codes',async()=>{const f=fixture(),a=token(await f.issue()),b=token(await f.issue());assert.notEqual(a,b);assert.equal((await f.consume(a)).status,403);f.advance();assert.equal((await f.consume(b)).status,403);});
test('no reassignment of an existing verified chat or account',async()=>{const f=fixture();assert.equal((await f.consume(token(await f.issue()))).status,200);assert.equal((await f.consume(token(await f.issue()),{chat:200})).status,403);f.setUser({id:B,activo:true});assert.equal((await f.consume(token(await f.issue()))).status,403);assert.equal(f.links.get(A),'100');assert.equal(f.links.has(B),false);});
