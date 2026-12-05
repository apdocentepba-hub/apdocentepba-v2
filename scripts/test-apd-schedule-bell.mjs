import test from 'node:test';
import assert from 'node:assert/strict';
import {scheduleBellRequest,validateBellWrite,validateBellRow} from './apd-schedule-bell-core.mjs';
import {createScheduleBellClient} from './apd-schedule-bell-client.mjs';
const req=(method,body,token='A')=>new Request('https://fixture.invalid/api/account/schedule-bell',{method,headers:{Authorization:token,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
function fixture(){
 const rows=new Map(),deps={authenticate:async r=>['A','B','C'].includes(r.headers.get('Authorization'))?{id:r.headers.get('Authorization')}:null,read:async id=>rows.get(id)||null,canEnable:async id=>id!=='C',compareAndSet:async(id,p)=>{if((rows.get(id)?.revision||0)!==p.revision)return null;const row={enabled:p.enabled,revision:p.revision+1};rows.set(id,row);return row;}};
 const call=(method,body,token)=>scheduleBellRequest(req(method,body,token),deps);
 const fetcher=async(url,init)=>{const result=await scheduleBellRequest(new Request(url,{...init,headers:{...init.headers,Authorization:init.headers.Authorization.slice(7)}}),deps);return new Response(JSON.stringify(result.body),{status:result.status});};
 return {rows,deps,call,fetcher};
}
test('defaults disabled, no anonymous access, no foreign identity',async()=>{
 const f=fixture();assert.deepEqual((await f.call('GET')).body.bell,{enabled:false,revision:0});
 assert.equal((await f.call('GET',undefined,'invalid')).status,401);
 assert.equal((await f.call('PUT',{enabled:true,revision:0,user_id:'B'})).status,400);
 assert.equal((await f.call('PUT',{enabled:true,revision:0},'C')).status,403);
 assert.equal((await f.call('PUT',{enabled:false,revision:0},'C')).status,200);
 assert.equal((await f.call('GET',undefined,'B')).body.bell.enabled,false);
});
test('compare and set conflicts, turning off remains possible',async()=>{
 const f=fixture();const p={enabled:true,revision:0};
 const results=await Promise.all([f.call('PUT',p),f.call('PUT',p)]);
 assert.deepEqual(results.map(x=>x.status).sort(),[200,409]);
 f.deps.canEnable=async()=>false;
 assert.equal((await f.call('PUT',{enabled:false,revision:1})).status,200);
 assert.equal((await f.call('PUT',{enabled:true,revision:2})).status,403);
});
test('strict invalid writes and database failures',async()=>{
 for(const bad of [{enabled:'true',revision:0},{enabled:true,revision:-1},{enabled:false,revision:2147483647},null,{},[]])assert.throws(()=>validateBellWrite(bad));
 assert.throws(()=>validateBellRow({enabled:true,revision:0}));
 const f=fixture();f.deps.read=async()=>{throw Error('offline');};assert.equal((await f.call('GET')).status,503);
 f.deps.compareAndSet=async()=>({enabled:false,revision:2});assert.equal((await f.call('PUT',{enabled:true,revision:0})).status,503);
});
test('client confirms writes and separates accounts',async()=>{
 const f=fixture();let token='A';const c=createScheduleBellClient({getToken:()=>token,base:'https://fixture.invalid',fetcher:f.fetcher});
 await assert.rejects(()=>c.persist(true));await c.reload();assert.deepEqual(await c.persist(true),{enabled:true,revision:1});
 token='B';assert.equal(c.peek(),null);assert.deepEqual(await c.reload(),{enabled:false,revision:0});
});
test('late account response cannot restore old preference',async()=>{
 let token='A',finish;const c=createScheduleBellClient({getToken:()=>token,base:'https://fixture.invalid',fetcher:()=>new Promise(r=>finish=r)});
 const p=c.reload();token='B';assert.equal(c.peek(),null);finish(new Response(JSON.stringify({ok:true,bell:{enabled:true,revision:1}})));
 await assert.rejects(()=>p);assert.equal(c.peek(),null);
});
test('malformed response or concurrent change invalidates local revision',async()=>{
 const f=fixture(),make=()=>createScheduleBellClient({getToken:()=> 'A',base:'https://fixture.invalid',fetcher:f.fetcher});
 const a=make(),b=make();await a.reload();await b.reload();await a.persist(true);await assert.rejects(()=>b.persist(false));assert.equal(b.peek(),null);
 const c=createScheduleBellClient({getToken:()=> 'A',base:'https://fixture.invalid',fetcher:async()=>new Response(JSON.stringify({ok:true,bell:{enabled:true,revision:0}}))});await assert.rejects(()=>c.reload());
});
