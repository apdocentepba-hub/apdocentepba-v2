// Authorized zero-traffic upload only. No deployment API POST, no preview alias.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {RELEASE,activeVersion,verifyVersion,verifyBindings,verifyCrons} from './verify-active-worker-20261202.mjs';
import {buildAuthHardening} from './build-v2-auth-hardening-candidate.mjs';
const sha='6beef5dff9fbcda5769b2c533431d1780381b796492028540b396e36e04c231a';
const tag='apd-auth-6beef5dff9fb';
async function main(){
 assert.ok(process.env.GITHUB_REPOSITORY==='apdocentepba-hub/apdocentepba-v2'&&process.env.GITHUB_REF==='refs/heads/audit/v2-auth-lifecycle-20261202'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.APD_AUTH_STAGE_ONLY==='1','Unauthorized staging context');
 const token=process.env.CLOUDFLARE_API_TOKEN;assert.ok(token,'Missing credential');
 const get=async p=>{const r=await fetch('https://api.cloudflare.com/client/v4'+p,{method:'GET',headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(20000)});assert.ok(r.ok,'CF HTTP '+r.status);const j=await r.json();assert.ok(j.success===true,'CF rejected read');return j.result;};
 const accounts=await get('/accounts?per_page=50'),account=process.env.CLOUDFLARE_ACCOUNT_ID||(accounts.length===1?accounts[0].id:'');
 assert.ok(/^[a-f0-9]{32}$/i.test(account)&&accounts.some(a=>a.id===account),'Account selection failed');
 const root='/accounts/'+account+'/workers/',route=root+'scripts/'+RELEASE.worker+'/deployments',schedules=root+'scripts/'+RELEASE.worker+'/schedules',versions=root+'workers/'+RELEASE.worker+'/versions';
 const unchanged=async()=>{assert.equal(activeVersion(await get(route)),RELEASE.current.id,'Unexpected production traffic');verifyCrons(await get(schedules),RELEASE.crons);};
 const tagged=async()=>{const data=await get(versions+'?per_page=50'),list=Array.isArray(data)?data:data?.versions;assert.ok(Array.isArray(list),'Version inventory unavailable');const matches=list.filter(x=>x.annotations?.['workers/tag']===tag);assert.ok(matches.length<=1,'Ambiguous tag');return matches[0]?.id||null;};
 await unchanged();
 const old=await get(versions+'/'+RELEASE.current.id+'?include=modules');
 verifyVersion(old,RELEASE.current,RELEASE.bindingCount);
 const candidate=buildAuthHardening(Buffer.from(old.modules[0].content_base64,'base64'));
 assert.ok(candidate.length===904412&&createHash('sha256').update(candidate).digest('hex')===sha,'Candidate drift');
 let staged=await tagged(),uploaded=false;
 if(!staged){
  const config=fs.readFileSync('wrangler.toml','utf8');
  assert.ok(config.includes('PRODUCTION_SOURCE_GUARD_V1')&&config.split('main = "worker-live/worker_hotfix.js"').length===2,'Unknown config');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'apd-auth-stage-'));
  try{
   const cfg=path.join(dir,'wrangler.toml');
   fs.writeFileSync(path.join(dir,'worker-diary-candidate.js'),candidate,{mode:0o600,flag:'wx'});
   fs.writeFileSync(cfg,config.replace('main = "worker-live/worker_hotfix.js"','main = "worker-diary-candidate.js"'),{mode:0o600,flag:'wx'});
   await unchanged();
   const result=spawnSync('npx',['--no-install','wrangler','versions','upload','--config',cfg,'--keep-vars','--no-bundle','--strict','--tag',tag,'--message','APD auth hardening; zero production traffic'],{env:{...process.env,CLOUDFLARE_ACCOUNT_ID:account},stdio:['ignore','pipe','pipe'],timeout:180000,maxBuffer:8*1024*1024});
   await unchanged();
   staged=await tagged();
   if(result.status!==0&&!staged)throw Error('Upload failed; CLI output withheld to protect sensitive bindings');
   uploaded=true;
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
 }
 assert.ok(staged&&staged!==RELEASE.current.id,'Candidate not found');
 const next=await get(versions+'/'+encodeURIComponent(staged)+'?include=modules');
 const meta=verifyVersion(next,{id:staged,sha,size:904412},RELEASE.bindingCount);
 verifyBindings(old,next);
 await unchanged();
 console.log('APD_AUTH_ZERO_TRAFFIC_PASS '+JSON.stringify({version:staged,baseline:RELEASE.current.id,sha256:sha,bytes:meta.bytes,bindings:meta.bindings,crons:4,traffic:0,uploaded,approvedForPromotion:false}));
}
main().catch(e=>{console.error('APD staging blocked: '+e.message);process.exitCode=1;});
