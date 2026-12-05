import test from 'node:test';
import assert from 'node:assert/strict';
import {accountScheduleRequest,validateModuleSchedule,validateScheduleWrite} from './apd-account-schedule-core.mjs';
import {createScheduleClient} from './apd-account-schedule-client.mjs';
const req=(method,body,token='A')=>new Request('https://fixture.invalid',{method,headers:{Authorization:token,'Content-Type':'application/json'},...(body!==undefined?{body:JSON.stringify(body)}:{})});
function fixture(){
 const rows=new Map(),deps={
 authenticate:async r=>['A','B','C'].includes(r.headers.get('Authorization'))?{id:r.headers.get('Authorization')}:null,
 entitled:async id=>id!=='C',
 read:async id=>rows.get(id)||null,
 compareAndSet:async(id,p)=>{if((rows.get(id)?.revision||0)!==p.revision)return null;const v={modules:p.modules,revision:p.revision+1};rows.set(id,v);return v;}
 };return {rows,deps,call:(method,body,token)=>accountScheduleRequest(req(method,body,token),deps)};
}
test('strict module IDs, no duplicate or foreign identity',()=>{
 assert.deepEqual(validateModuleSchedule(['T0-2','M1-1']),['M1-1','T0-2']);
 for(const invalid of [['M0-1'],['T6-1'],['M1-8'],['M1-1','M1-1'],null,{}])assert.throws(()=>validateModuleSchedule(invalid));
 assert.throws(()=>validateScheduleWrite({modules:[],revision:0,user_id:'B'}));
});
test('anonymous denied, read empty distinguished, inactive plan cannot write',async()=>{
 const f=fixture();
 assert.equal((await f.call('GET',undefined,'bad')).status,401);
 assert.deepEqual((await f.call('GET')).body.schedule,{modules:[],revision:0});
 assert.equal((await f.call('PUT',{modules:['T0-2'],revision:0},'C')).status,403);
});
test('CAS prevents two devices overwriting and cross-account reads',async()=>{
 const f=fixture();
 const rs=await Promise.all([f.call('PUT',{modules:['M1-1'],revision:0}),f.call('PUT',{modules:['M2-1'],revision:0})]);
 assert.deepEqual(rs.map(x=>x.status).sort(),[200,409]);
 assert.equal((await f.call('GET',undefined,'B')).body.schedule.revision,0);
 assert.equal((await f.call('GET')).body.schedule.revision,1);
 assert.equal((await f.call('PUT',{modules:[],revision:1})).status,200);
 assert.deepEqual((await f.call('GET')).body.schedule,{modules:[],revision:2});
});
test('database outage fails closed',async()=>{
 const f=fixture();f.deps.read=async()=>{throw Error('db error');};
 assert.equal((await f.call('GET')).status,503);
});
test('client requires loaded revision and verifies write against subsequent GET',async()=>{
 const f=fixture();let token='A';
 const client=createScheduleClient({getToken:()=>token,base:'https://fixture.invalid',fetcher:async(url,init)=>{
  const result=await accountScheduleRequest(new Request(url,{...init,headers:{...init.headers,Authorization:token}}),f.deps);
  return new Response(JSON.stringify(result.body),{status:result.status});
 }});
 await assert.rejects(()=>client.persist(['M1-1']));
 await client.reload();
 assert.deepEqual(await client.persist(['T0-2']),{modules:['T0-2'],revision:1});
 token='B';assert.equal(client.peek(),null);assert.equal((await client.reload()).revision,0);
});
test('late response from old account cannot restore private cache',async()=>{
 let token='A',resolve;
 const client=createScheduleClient({getToken:()=>token,base:'https://fixture.invalid',fetcher:()=>new Promise(r=>resolve=r)});
 const old=client.reload();token='B';assert.equal(client.peek(),null);
 resolve(new Response(JSON.stringify({ok:true,schedule:{modules:['M1-1'],revision:1}})));
 await assert.rejects(()=>old);assert.equal(client.peek(),null);
});

test('malformed successful response must not become an empty account',async()=>{
 for(const schedule of [null,undefined,{},[],{revision:0,modules:['M1-1']},{revision:0}]){
  const client=createScheduleClient({getToken:()=> 'A',base:'https://fixture.invalid',fetcher:async()=>new Response(JSON.stringify({ok:true,schedule}))});
  await assert.rejects(()=>client.reload());assert.equal(client.peek(),null);
  await assert.rejects(()=>client.persist([]));
 }
});
test('conflict invalidates revision and requires a fresh read',async()=>{
 const f=fixture();const fetcher=async(url,init)=>{const result=await accountScheduleRequest(new Request(url,{...init,headers:{...init.headers,Authorization:'A'}}),f.deps);return new Response(JSON.stringify(result.body),{status:result.status});};
 const a=createScheduleClient({getToken:()=> 'A',base:'https://fixture.invalid',fetcher});
 const b=createScheduleClient({getToken:()=> 'A',base:'https://fixture.invalid',fetcher});
 await a.reload();await b.reload();await a.persist(['M1-1']);
 await assert.rejects(()=>b.persist(['T1-1']),/otro dispositivo/);
 assert.equal(b.peek(),null);await assert.rejects(()=>b.persist([]));
 assert.deepEqual(await b.reload(),{modules:['M1-1'],revision:1});
 assert.deepEqual(await b.persist(['T1-1']),{modules:['T1-1'],revision:2});
});
test('max revision remains readable and cannot wrap',async()=>{
 const f=fixture();f.rows.set('A',{modules:['M1-1'],revision:2147483647});
 assert.equal((await f.call('GET')).body.schedule.revision,2147483647);
 assert.equal((await f.call('PUT',{modules:[],revision:2147483647})).status,400);
});

test('form session guard is permanently revoked after observed account change',()=>{
 let token='A';const c=createScheduleClient({getToken:()=>token,base:'https://fixture.invalid',fetcher:async()=>{throw Error('No network');}});
 const guard=c.captureSession();assert.equal(guard(),true);
 token='B';assert.equal(guard(),false);
 token='A';assert.equal(guard(),false);
});

test('exact clock client keeps module revisions synchronized and clears stale clocks',async()=>{
 let token='A',row={modules:['M1-1'],revision:1,clock_revision:null,clock_intervals:[]};
 const fetcher=async(url,init)=>{
  const isClock=new URL(url).pathname.endsWith('/schedule-clocks'),body=init.body?JSON.parse(init.body):null;
  if(token!=='A')return new Response(JSON.stringify({ok:true,...(isClock?{modules:[],revision:0,clocks:[]}:{schedule:{modules:[],revision:0}})}));
  if(init.method==='PUT'){
   if(body.revision!==row.revision)return new Response(JSON.stringify({ok:false,message:'Conflicto'}),{status:409});
   row=isClock?{...row,clock_intervals:body.clocks,clock_revision:row.revision+1,revision:row.revision+1}:{...row,modules:body.modules,revision:row.revision+1};
  }
  return new Response(JSON.stringify({ok:true,...(isClock?{modules:row.modules,revision:row.revision,clocks:row.clock_revision===row.revision?row.clock_intervals:[]}:{schedule:{modules:row.modules,revision:row.revision}})}));
 };
 const c=createScheduleClient({getToken:()=>token,base:'https://fixture.invalid',fetcher,exactClocks:true});
 await c.reload();await c.reloadClocks();
 const clocks=[{module:'M1-1',start:'07:20',end:'08:20'}];
 assert.deepEqual(await c.persistClocks(clocks),{modules:['M1-1'],revision:2,clocks});
 assert.equal(c.peek().revision,2);
 await c.persist(['M1-1','T0-2']);assert.equal(c.peekClocks(),null);
 assert.deepEqual((await c.reloadClocks()).clocks,[]);
 token='B';assert.equal(c.peekClocks(),null);assert.equal(c.peek(),null);
});
