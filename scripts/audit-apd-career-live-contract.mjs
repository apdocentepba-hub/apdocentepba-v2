/** Read-only manifest gate for PR #363. No remote module persistence or deploy. */
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const token=String(process.env.CLOUDFLARE_API_TOKEN||'');
const configured=String(process.env.CLOUDFLARE_ACCOUNT_ID||'');
const manifest=JSON.parse(readFileSync('worker-live/manifest.json','utf8'));
if(!token)throw Error('APD_LIVE_AUDIT_BLOCKED: read-only Cloudflare credential unavailable');
if(manifest.worker_name!=='ancient-wildflower-cd37')throw Error('APD_LIVE_AUDIT_BLOCKED: unexpected Worker identity');
const get=async url=>{
 const response=await fetch('https://api.cloudflare.com/client/v4'+url,{
  method:'GET',headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(15000)
 });
 if(!response.ok)throw Error('APD_LIVE_AUDIT_BLOCKED: Cloudflare HTTP '+response.status);
 const body=await response.json();
 if(body?.success!==true)throw Error('APD_LIVE_AUDIT_BLOCKED: Cloudflare response rejected');
 return body.result;
};
const accounts=await get('/accounts?per_page=50');
if(!Array.isArray(accounts)||accounts.length===0)throw Error('APD_LIVE_AUDIT_BLOCKED: inaccessible account');
if(configured && !accounts.some(x=>x.id===configured))throw Error('APD_LIVE_AUDIT_BLOCKED: configured account not accessible');
if(!configured && accounts.length!==1)throw Error('APD_LIVE_AUDIT_BLOCKED: ambiguous account');
const account=configured||accounts[0].id;
const root='/accounts/'+encodeURIComponent(account)+'/workers/';
const worker=encodeURIComponent(manifest.worker_name);
const deployments=await get(root+'scripts/'+worker+'/deployments');
const active=(deployments?.deployments?.[0]?.versions||[]).filter(x=>Number(x.percentage)>0);
if(active.length!==1||Number(active[0].percentage)!==100||!active[0].version_id)
 throw Error('APD_LIVE_AUDIT_BLOCKED: active deployment not uniquely pinned at 100%');
const version=String(active[0].version_id);
const live=await get(root+'workers/'+worker+'/versions/'+encodeURIComponent(version)+'?include=modules');
if(!Array.isArray(live?.modules)||live.modules.length!==1||typeof live.modules[0]?.content_base64!=='string')
 throw Error('APD_LIVE_AUDIT_BLOCKED: unrecognized remote module');
const module=Buffer.from(live.modules[0].content_base64,'base64');
if(module.length<100000||module.length>3000000)throw Error('APD_LIVE_AUDIT_BLOCKED: unexpected source size');
const source=module.toString('utf8');
if(source.includes('\uFFFD')||/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(source))
 throw Error('APD_LIVE_AUDIT_BLOCKED: encoding or embedded secret risk');
const bindings=(live.bindings||[]).map(x=>String(x.name||'')+':'+String(x.type||''));
if(new Set(bindings).size!==bindings.length)throw Error('APD_LIVE_AUDIT_BLOCKED: duplicate bindings');
const previous=(manifest.bindings||[]).map(x=>x.name+':'+x.type);
const missing=previous.filter(x=>!bindings.includes(x));
if(missing.length)throw Error('APD_LIVE_AUDIT_BLOCKED: binding set drift');
const second=await get(root+'scripts/'+worker+'/deployments');
const now=(second?.deployments?.[0]?.versions||[]).filter(x=>Number(x.percentage)>0);
if(now.length!==1||Number(now[0].percentage)!==100||String(now[0].version_id)!==version)
 throw Error('APD_LIVE_AUDIT_BLOCKED: deployment changed during read');
const canonical=readFileSync('worker-live/'+manifest.main_module);
const digest=b=>createHash('sha256').update(b).digest('hex');
const anchor={
 session:source.includes('getSessionUserByBearer'),
 subscription:source.includes('resolverPlanUsuario'),
 accountPreferences:source.includes('handleAccountPreferencesSecureV1'),
 careerRoute:source.includes('/account/career'),
 diaryRoute:source.includes('/account/application-diary'),
 scheduled:source.includes('scheduled('),
};
if(!anchor.session||!anchor.subscription||!anchor.scheduled)
 throw Error('APD_LIVE_AUDIT_BLOCKED: required authorization or scheduler anchors unavailable');
// Deliberately ephemeral and disabled by default. Source never leaves this GitHub runner.
if(process.env.APD_CAREER_CAPTURE_LOCAL==='1'){
 if(anchor.careerRoute)throw Error('APD_LIVE_AUDIT_BLOCKED: career endpoint already exists');
 if(!anchor.diaryRoute)throw Error('APD_LIVE_AUDIT_BLOCKED: existing diary route not found');
 if(!anchor.accountPreferences)throw Error('APD_LIVE_AUDIT_BLOCKED: current route insertion anchor missing');
 mkdirSync('tmp/apd-career',{recursive:true});
 writeFileSync('tmp/apd-career/active-worker.mjs',module,{mode:0o600});
 console.log('APD_CAREER_EPHEMERAL_CAPTURE_READY only in runner tmp; no artifact upload');
}
console.log('APD_CAREER_READ_ONLY_LIVE_AUDIT '+JSON.stringify({
 trafficPercent:100,oneActiveVersion:true,
 bytes:module.length,sha256Prefix:digest(module).slice(0,12),
 canonicalMatches:digest(module)===digest(canonical),
 manifestVersionMatches:version===String(manifest.version_id),
 bindingCount:bindings.length,manifestBindingTypesPreserved:true,
 anchors:anchor,
 note:'GET only; no remote module persisted, no credentials or versions printed'
}));
