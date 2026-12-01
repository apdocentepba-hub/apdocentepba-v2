/** PR #330 safe-port regression. Fixture-only: no network, DB, payments or production writes. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {careerAccountRequest,combineCareerWithSchedule} from './apd-career-account-core.mjs';
import {createCareerClient} from './apd-career-account-client.mjs';
import {readFileSync} from 'node:fs';

const profile={schema:1,seniorityYears:10,positions:[{
 id:'test1',schoolKey:'0005MS0004',school:'Escuela ficticia',
 role:'Matemática',level:'Secundaria',kind:'modulo',status:'titular',quantity:2,
 modules:['T1-1'],blocks:[{day:1,start:'14:00',end:'16:00'}]
}]};
const make=()=>{
 const rows=new Map();let allow=true;
 const deps={
  authenticate:async req=>req.headers.get('Authorization')==='Bearer A'?{id:'A'}:
    req.headers.get('Authorization')==='Bearer B'?{id:'B'}:null,
  entitled:async()=>allow,
  read:async id=>rows.get(id)||null,
  compareAndSet:async(id,v)=>{if((rows.get(id)?.revision||0)!==v.revision)return null;
    const saved={profile:v.profile,revision:v.revision+1};rows.set(id,saved);return saved;}
 };
 const call=(method,token,body)=>careerAccountRequest(new Request('https://fixture.invalid/api/account/career',{
  method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
  ...(body===undefined?{}:{body:JSON.stringify(body)})
 }),deps);
 return {call,rows,deps,setAllowed:v=>allow=v};
};

test('server contract: identity, isolation and CAS',async()=>{
 const f=make();
 assert.equal((await f.call('GET','invalid')).status,401);
 assert.equal((await f.call('PUT','A',{profile,revision:0})).status,200);
 assert.deepEqual((await f.call('GET','A')).body.career,{profile,revision:1});
 assert.deepEqual((await f.call('GET','B')).body.career,{profile:null,revision:0});
 assert.equal((await f.call('PUT','A',{profile,revision:0})).status,409);
 assert.equal((await f.call('PUT','A',{profile,revision:1,user_id:'B'})).status,400);
 assert.equal(f.rows.size,1);
});

test('expired or revoked access cannot mutate existing record',async()=>{
 const f=make();await f.call('PUT','A',{profile,revision:0});f.setAllowed(false);
 assert.equal((await f.call('GET','A')).status,200);
 assert.equal((await f.call('PUT','A',{profile,revision:1})).status,403);
 assert.equal(f.rows.get('A').revision,1);
});

test('old checked modules remain after career projection',()=>{
 const current=['M1-2','T1-1'];
 const outcome=combineCareerWithSchedule(profile,current);
 assert.deepEqual(outcome.modules,current);
 assert.deepEqual(outcome.unassignedModules,['M1-2']);
 assert.deepEqual(current,['M1-2','T1-1']);
});

test('client requires read-before-write and confirms GET PUT GET',async()=>{
 const f=make();const methods=[];
 const client=createCareerClient({base:'https://fixture.invalid/',getToken:()=>'A',fetcher:async(url,opts)=>{
   methods.push(opts.method);
   assert.equal(url,'https://fixture.invalid/api/account/career');
   assert.equal(opts.redirect,'error');
   const result=await careerAccountRequest(new Request(url,opts),f.deps);
   return new Response(JSON.stringify(result.body),{status:result.status});
 }});
 await assert.rejects(client.persist(profile),/Recuperá/);
 await client.reload();
 const saved=await client.persist(profile);
 assert.equal(saved.revision,1);
 assert.deepEqual(methods,['GET','PUT','GET']);
});

test('main commercial and diary release are preserved',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const policy=readFileSync(new URL('./apd-commercial-policy.mjs',import.meta.url),'utf8');
 const gate=readFileSync(new URL('./apd-insigne-planner-entitlement.mjs',import.meta.url),'utf8');
 assert.match(html,/accountDiaryReleaseEnabled=true/);
 assert.match(html,/20261126-commercial1/);
 assert.match(policy,/free:Object\.freeze\(\{code:'FREE'/);
 assert.match(policy,/complete:Object\.freeze\(\{code:'COMPLETO',price_ars:2000/);
 assert.match(gate,/\['COMPLETO','TRIAL_14D'\]/);
 assert.doesNotMatch(html,/accountCareerReleaseEnabled=true/);
});
