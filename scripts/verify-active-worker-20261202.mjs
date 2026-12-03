// AlertasAPD v2. Read-only attestation candidate, 2026-12-02.
// Run only in an authorized APD environment with existing Cloudflare read access.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
export const RELEASE = Object.freeze({
  worker: 'ancient-wildflower-cd37',
  current: Object.freeze({id:'8dd0369a-b6bc-4924-952c-d82ceeb05af1',sha:'a8591683e867542d504c2e91243b036b3b0c886f9bb361fc23c1dd79ebf22c85',size:904105}),
  previous: Object.freeze({id:'0c83862f-ceaa-4436-a710-4c22d0ca65b4',sha:'c291a47c6bc58ed6b9f0510d4b443ce8be2efb11280a045763c75a2a62b28113',size:902914}),
  bindingCount:29,
  crons:Object.freeze(['0 01 * * *','0 17 * * *','0 21 * * *','1-59/2 * * * *'])
});
const hash=b=>createHash('sha256').update(b).digest('hex');
export function activeVersion(data){
 const live=(data?.deployments?.[0]?.versions||[]).filter(v=>Number(v.percentage)>0);
 assert.ok(live.length===1 && Number(live[0].percentage)===100 && typeof live[0].version_id==='string','Expected one active 100% version');
 return live[0].version_id;
}
export function verifyVersion(data,pin,count){
 assert.ok(data?.id===pin.id,'Unexpected version');
 assert.ok(data.modules?.length===1 && typeof data.main_module==='string' && data.main_module===data.modules[0].name && /^[a-zA-Z0-9_.-]+\.js$/.test(data.main_module),'Unexpected module shape');
 const encoded=data.modules[0].content_base64;
 assert.ok(typeof encoded==='string' && encoded.length<5000000,'Missing or oversized bundle');
 const bytes=Buffer.from(encoded,'base64');
 assert.ok(bytes.length===pin.size && hash(bytes)===pin.sha,'Bundle fingerprint mismatch');
 assert.ok(Array.isArray(data.bindings) && data.bindings.length===count,'Binding count mismatch');
 assert.ok(data.bindings.every(b=>typeof b.name==='string'&&b.name&&typeof b.type==='string'&&b.type) && new Set(data.bindings.map(b=>b.name)).size===count,'Invalid bindings');
 return {version:pin.id,module:data.main_module,bytes:bytes.length,sha256:pin.sha,bindings:count};
}
export function verifyBindings(old,next){
 const map=new Map(next.bindings.map(b=>[b.name,b]));
 for(const b of old.bindings){
  const n=map.get(b.name);
  assert.ok(n && n.type===b.type,'Binding name/type mismatch');
  if(b.type==='kv_namespace')assert.ok(Boolean(b.namespace_id||b.id) && String(b.namespace_id||b.id)===String(n.namespace_id||n.id),'KV target mismatch');
  if(b.type==='plain_text')assert.ok(typeof b.text==='string'&& b.text===n.text,'Scalar binding mismatch');
 }
 assert.ok(typeof old.compatibility_date==='string' && old.compatibility_date===next.compatibility_date,'Compatibility date mismatch');
 assert.ok(JSON.stringify((old.compatibility_flags||[]).slice().sort())===JSON.stringify((next.compatibility_flags||[]).slice().sort()),'Compatibility flags mismatch');
}
export function verifyCrons(data,expected){
 const rows=Array.isArray(data)?data:data?.schedules||data?.crons;
 assert.ok(Array.isArray(rows),'Missing schedules');
 const actual=rows.map(x=>typeof x==='string'?x:x.cron).sort();
 const same=JSON.stringify(actual)===JSON.stringify([...expected].sort());
 if(!same){
  const valid=actual.length<=20&&actual.every(x=>typeof x==='string'&&x.length<=80&&/^[0-9* /,\-]+$/.test(x));
  if(valid)console.log('APD_CRON_DRIFT '+JSON.stringify({actual,expected:[...expected].sort()}));
  else console.log('APD_CRON_DRIFT unexpected schedule format (details suppressed)');
 }
 assert.ok(same,'Cron schedule mismatch');
 return actual.length;
}
export async function attest(read,{release=RELEASE}={}){
 const initial=activeVersion(await read('deployments'));
 assert.ok(initial===release.current.id,'Unapproved active version');
 const [old,next,schedules]=await Promise.all([read('version',release.previous.id),read('version',release.current.id),read('schedules')]);
 verifyVersion(old,release.previous,release.bindingCount);
 const result=verifyVersion(next,release.current,release.bindingCount);
 verifyBindings(old,next);
 const crons=verifyCrons(schedules,release.crons);
 assert.ok(activeVersion(await read('deployments'))===initial,'Concurrent deployment');
 return {...result,crons,traffic:100,scope:'read-only metadata and hash; no source export'};
}
async function main(){
 assert.ok(process.env.GITHUB_REPOSITORY==='apdocentepba-hub/apdocentepba-v2','Use authorized APD repository only');
 const token=process.env.CLOUDFLARE_API_TOKEN;
 const configured=String(process.env.CLOUDFLARE_ACCOUNT_ID||'').trim();
 assert.ok(token,'Cloudflare credential unavailable to this workflow');
 const get=async p=>{
  const r=await fetch('https://api.cloudflare.com/client/v4'+p,{method:'GET',headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(20000)});
  assert.ok(r.ok,'Cloudflare HTTP '+r.status);
  const j=await r.json();assert.ok(j.success===true,'Cloudflare request rejected');return j.result;
 };
 const accounts=await get('/accounts?per_page=50');
 assert.ok(Array.isArray(accounts),'Cloudflare account enumeration failed');
 const account=configured|| (accounts.length===1?String(accounts[0]?.id||''):'');
 assert.ok(/^[a-f0-9]{32}$/i.test(account)&&accounts.some(a=>a.id===account),'Cloudflare account not uniquely authorized');
 const root='/accounts/'+account+'/workers/';
 const read=(kind,id)=>{
  if(kind==='deployments')return get(root+'scripts/'+RELEASE.worker+'/deployments');
  if(kind==='schedules')return get(root+'scripts/'+RELEASE.worker+'/schedules');
  if(kind==='version' && [RELEASE.current.id,RELEASE.previous.id].includes(id))return get(root+'workers/'+RELEASE.worker+'/versions/'+id+'?include=modules');
  throw Error('Unknown read operation');
 };
 console.log(JSON.stringify(await attest(read)));
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) main().catch(e=>{console.error('APD attestation failed: '+e.message);process.exitCode=1;});
