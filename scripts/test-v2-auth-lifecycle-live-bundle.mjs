// Offline functional QA for the independently attested production bytes.
// No live DB, no real identities, no provider calls. Do not print response bodies.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {RELEASE} from './verify-active-worker-20261202.mjs';
import {buildAuthHardening} from './build-v2-auth-hardening-candidate.mjs';
const bytes=readFileSync(process.argv[2]||'tmp/auth-lifecycle/worker.mjs');
assert.ok(bytes.length===RELEASE.current.size && createHash('sha256').update(bytes).digest('hex')===RELEASE.current.sha,'Unexpected Worker fingerprint');
const env={SUPABASE_URL:'https://qa.invalid',SUPABASE_SERVICE_ROLE_KEY:'synthetic-only'};
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
const tables={users:[],sessions:[],user_subscriptions:[],user_preferences:[],subscription_plans:[],apd_commercial_release_control:[{singleton:true,enrollment_open:true}]};
const blocked=[];
globalThis.fetch=async(input,opts={})=>{
 const u=new URL(typeof input==='string'?input:input.url||input.href);
 if(u.origin!==env.SUPABASE_URL){blocked.push('external');return response({ok:false},403);}
 const method=opts.method||'GET',table=u.pathname.split('/').at(-1);
 if(!Object.hasOwn(tables,table)){blocked.push('unknown mock table:'+table);return response({error:'unsupported fixture table'},400);}
 const rows=tables[table], filters=[...u.searchParams].filter(([k])=>!['select','limit','order','offset','on_conflict'].includes(k));
 const matches=row=>filters.every(([k,v])=>{const [op,...rest]=v.split('.');const x=rest.join('.');return op==='eq'?String(row[k])===x:op==='ilike'?String(row[k]).toLowerCase()===x.toLowerCase():false;});
 if(method==='GET'){let result=rows.filter(matches);const select=u.searchParams.get('select');if(select&&select!=='*')result=result.map(row=>Object.fromEntries(select.split(',').filter(k=>Object.hasOwn(row,k)).map(k=>[k,row[k]])));return response(result.slice(0,Number(u.searchParams.get('limit')||1000)));}
 if(method==='POST'){const body=JSON.parse(opts.body);const added=(Array.isArray(body)?body:[body]).map(row=>({id:randomUUID(),...row}));rows.push(...added);return response(added,201);}
 if(method==='PATCH'){const patch=JSON.parse(opts.body);for(const row of rows.filter(matches))Object.assign(row,patch);return new Response(null,{status:204});}
 blocked.push('unsupported method');return response({error:'mock denied'},405);
};
const mode=process.env.APD_AUTH_QA_MODE||'baseline';
assert.ok(['baseline','candidate'].includes(mode));
const tested=mode==='candidate'?buildAuthHardening(bytes):bytes;
const {default:worker}=await import('data:text/javascript;base64,'+tested.toString('base64'));
console.log('APD_AUTH_QA_MODE '+mode+' SHA256 '+createHash('sha256').update(tested).digest('hex'));
const request=async(path,{method='GET',body,token}={})=>{
 const headers={'content-type':'application/json'};if(token)headers.authorization='Bearer '+token;
 const result=await worker.fetch(new Request('https://worker.invalid'+path,{method,headers,...(body?{body:JSON.stringify(body)}:{})}),env,{waitUntil(p){Promise.resolve(p).catch(()=>{});}});
 let data;try{data=await result.json();}catch{data={};}return {status:result.status,data};
};
const password='Synthetic QA passphrase 2026!';
const person={nombre:'QA',apellido:'Synthetic',email:'qa-a@example.invalid',password,celular:'000000'};
const second={...person,email:'qa-b@example.invalid'};
const status=(r,n,label)=>assert.ok(r.status===n,label+' returned HTTP '+r.status);
test('Worker functional authentication: synthetic database only',async t=>{
 let registered,session,other;
 const legacyId=randomUUID();
 const legacyEmail='legacy@example.invalid',legacyPassword='123456';
 tables.users.push({id:legacyId,nombre:'QA',apellido:'Legacy',email:legacyEmail,password_hash:createHash('sha256').update(legacyPassword).digest('hex'),activo:true});
 await t.test('missing required registration fields rejected',async()=>status(await request('/api/register',{method:'POST',body:{}}),400,'empty registration'));
 await t.test('valid registration stores a non-plaintext PBKDF2 hash',async()=>{
  registered=await request('/api/register',{method:'POST',body:person});
  assert.ok(registered.status>=200&&registered.status<300,'registration HTTP '+registered.status);
  const row=tables.users.find(x=>x.email===person.email);assert.ok(row,'no user stored in fixture');assert.ok(typeof row.password_hash==='string'&&row.password_hash.startsWith('pbkdf2_sha256$')&&row.password_hash!==password,'invalid password storage');
 });
 await t.test('registration response excludes password hash',()=>{assert.ok(registered,'registration missing');assert.ok(!JSON.stringify(registered.data).includes('password_hash'),'registration exposes password_hash field');});
 await t.test('duplicate registration rejected',async()=>status(await request('/api/register',{method:'POST',body:person}),409,'duplicate registration'));
 await t.test('password login issues a real distinct session in fixture',async()=>{
  const r=await request('/api/login',{method:'POST',body:{email:person.email,password}});
  status(r,200,'login');session=r.data.session_token;assert.ok(typeof session==='string'&&session.length>=32&&session!==r.data.token,'missing or invalid session');assert.ok(tables.sessions.some(x=>x.token===session),'session not persisted');assert.ok(!JSON.stringify(r.data).includes('password_hash'),'login exposes password hash');
 });
 await t.test('wrong password refused',async()=>status(await request('/api/login',{method:'POST',body:{email:person.email,password:'wrong-passphrase'}}),401,'wrong password'));
 await t.test('anonymous private profile rejected',async()=>status(await request('/api/account/profile'),401,'anonymous'));
 await t.test('authenticated profile returns owner only',async()=>{assert.ok(session,'fixture session missing');const r=await request('/api/account/profile',{token:session});status(r,200,'profile');assert.ok(r.data.user?.email===person.email,'wrong owner');assert.ok(!JSON.stringify(r.data).includes('password_hash'),'profile exposes hash');});
 await t.test('second synthetic account and session',async()=>{const r=await request('/api/register',{method:'POST',body:second});assert.ok(r.status>=200&&r.status<300,'second registration HTTP '+r.status);const l=await request('/api/login',{method:'POST',body:{email:second.email,password}});status(l,200,'second login');other=l.data.session_token;assert.ok(other&&other!==session,'distinct session missing');});
 await t.test('preferences cannot be read using another account ID',async()=>{assert.ok(session&&other,'fixture sessions missing');const a=tables.users.find(x=>x.email===person.email),b=tables.users.find(x=>x.email===second.email);tables.user_preferences.push({user_id:a.id,distrito_principal:'AVELLANEDA'},{user_id:b.id,distrito_principal:'QUILMES'});const r=await request('/api/account/preferences?user_id='+b.id,{token:session});status(r,200,'preferences');assert.ok(r.data.preferences?.user_id===a.id,'cross-account isolation failed');});
 await t.test('expired session rejected',async()=>{assert.ok(session,'fixture session missing');const row=tables.sessions.find(x=>x.token===session);assert.ok(row);row.expires_at='2000-01-01T00:00:00Z';status(await request('/api/account/profile',{token:session}),401,'expired session');});
 await t.test('six-character registration rejected by minimum policy',async()=>{const r=await request('/api/register',{method:'POST',body:{...person,email:'weak@example.invalid',password:'123456'}});assert.ok(r.status>=400&&r.status<500,'weak password accepted or unexpected server error HTTP '+r.status);});
 await t.test('legacy short password remains usable and is upgraded',async()=>{const l=await request('/api/login',{method:'POST',body:{email:legacyEmail,password:legacyPassword}});status(l,200,'legacy login');assert.ok(l.data.session_token,'legacy session missing');assert.ok(tables.users.find(x=>x.id===legacyId)?.password_hash?.startsWith('pbkdf2_sha256+JSON.stringify({syntheticUsers:tables.users.length,syntheticSessions:tables.sessions.length,blockedExternal:blocked.filter(x=>x==='external').length,unsupportedMockRoutes:blocked.filter(x=>x!=='external').length}));
});
),'legacy hash upgrade missing');});
 await t.test('new passwords above 128 characters refused',async()=>{const r=await request('/api/register',{method:'POST',body:{...person,email:'long@example.invalid',password:'x'.repeat(129)}});status(r,400,'oversized registration');assert.ok(!tables.users.some(x=>x.email==='long@example.invalid'),'oversized password persisted');});
 await t.test('short password change refused without mutation',async()=>{assert.ok(other,'session missing');const user=tables.users.find(x=>x.email===second.email),old=user.password_hash;const r=await request('/api/account/change-password',{method:'POST',token:other,body:{current_password:password,new_password:'123456'}});status(r,400,'weak password change');assert.ok(user.password_hash===old,'password changed unexpectedly');});
 await t.test('valid password change preserves authentication',async()=>{assert.ok(other,'session missing');const next='A different synthetic passphrase';const r=await request('/api/account/change-password',{method:'POST',token:other,body:{current_password:password,new_password:next}});status(r,200,'valid password change');const login=await request('/api/login',{method:'POST',body:{email:second.email,password:next}});status(login,200,'changed password login');assert.ok(login.data.session_token,'session missing');});
 console.log('APD_FIXTURE_SUMMARY '+JSON.stringify({syntheticUsers:tables.users.length,syntheticSessions:tables.sessions.length,blockedExternal:blocked.filter(x=>x==='external').length,unsupportedMockRoutes:blocked.filter(x=>x!=='external').length}));
});
