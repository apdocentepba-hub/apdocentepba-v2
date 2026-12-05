// Urgent compatibility release: commercial channel access and signed WhatsApp only.
// No new schedule tables, no Telegram relinking, no auto-notification activation.
// Block Version URLs before dispatch, as they share production resources.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
export function stageWhatsAppCoreRelease(source){
 const marker='export {\n  worker_hotfix_default as default\n};';
 assert.equal(source.split(marker).length,2,'Worker export drift');
 assert.ok(source.includes('function apdChannelAllowedAuditV1('),'Missing commercial gates');
 assert.ok(!source.includes('WhatsApp queda reservado para el plan Insigne'),'Legacy WhatsApp message');
 const adapter=readFileSync(new URL('./build-apd-telegram-secure-link-candidate.mjs',import.meta.url),'utf8');
 const begin=adapter.indexOf('async function verifyWhatsAppSignature('),end=adapter.indexOf('\nconst suppressLegacyTelegramLink',begin);
 assert.ok(begin>=0&&end>begin,'Signature helper drift');
 const signature=adapter.slice(begin,end);
 const wrapper=`
const apdCoreReleaseWorkerV1=(()=>{
 __SIGNATURE__
 const base=worker_hotfix_default;
 const response=(status,error)=>new Response(JSON.stringify({ok:false,error}),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"private, no-store"}});
 const fetch=async(request,env,ctx)=>{
  const url=new URL(request.url);
  // Cloudflare Version URLs are prefix-worker.subdomain.workers.dev.
  // Do not expose production resources via a newly uploaded undeployed version.
  if(url.hostname.endsWith("-ancient-wildflower-cd37.apdocentepba.workers.dev"))return response(403,"version_url_disabled");
  if(url.pathname==="/api/whatsapp/webhook"){
   if(request.method==="GET"){
    const expected=String(env?.WHATSAPP_VERIFY_TOKEN||"").trim();
    if(!expected)return response(503,"verification_not_configured");
    if(url.searchParams.get("hub.mode")!=="subscribe"||url.searchParams.get("hub.verify_token")!==expected)return response(403,"forbidden");
    return new Response(url.searchParams.get("hub.challenge")||"",{headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store"}});
   }
   if(request.method==="POST"){
    const checked=await verifyWhatsAppSignature(request,env?.WHATSAPP_APP_SECRET,globalThis.crypto);
    if(!checked.ok)return response(checked.status,checked.reason);
   }
  }
  return base.fetch(request,env,ctx);
 };
 return {...base,fetch,scheduled:base.scheduled.bind(base)};
})();
export {apdCoreReleaseWorkerV1 as default};
`.replace('__SIGNATURE__',()=>signature);
 const candidate=source.replace(marker,()=>wrapper);
 assert.equal(candidate.replace(wrapper,()=>marker),source,'Unrelated changes');
 return {candidate,approvedForDeploy:false};
}
export async function verifyWhatsAppCoreRelease(candidate){
 const exportMarker='export {apdCoreReleaseWorkerV1 as default};';
 assert.equal(candidate.split(exportMarker).length,2);
 const worker=new Function(candidate.replace(exportMarker,'return apdCoreReleaseWorkerV1;'))();
 let checks=0,network=0;
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async()=>{network++;throw Error('Offline fixture network blocked');};
 try{
  const base='https://ancient-wildflower-cd37.apdocentepba.workers.dev';
  const preview='https://fixture-ancient-wildflower-cd37.apdocentepba.workers.dev';
  const env={WHATSAPP_VERIFY_TOKEN:'fixture-verify',WHATSAPP_APP_SECRET:'fixture-secret'};
  const status=async(expected,url,method='GET',headers={},body,config=env)=>{
   const r=await worker.fetch(new Request(url,{method,headers,...(body===undefined?{}:{body})}),config,{waitUntil(){throw Error('Unexpected background');}});
   assert.equal(r.status,expected);checks++;return r;
  };
  await status(403,preview+'/api/version');
  await status(403,preview+'/api/whatsapp/webhook','POST',{},'{}');
  await status(403,base+'/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=wrong');
  const accepted=await status(200,base+'/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=fixture-verify&hub.challenge=1234');
  assert.equal(await accepted.text(),'1234');checks++;
  await status(503,base+'/api/whatsapp/webhook','GET',{},undefined,{});
  await status(401,base+'/api/whatsapp/webhook','POST',{},'{}');
  await status(503,base+'/api/whatsapp/webhook','POST',{},'{}',{});
  await status(401,base+'/api/whatsapp/webhook','POST',{'X-Hub-Signature-256':'sha256='+'0'.repeat(64)},'{}');
  await status(200,base+'/api/version');
  assert.equal(network,0);checks++;
  return {checks,network};
 }finally{globalThis.fetch=originalFetch;}
}
