import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('./'+name,import.meta.url),'utf8').replace(/^import [^\n]+;\n/gm,'').replace(/^export /gm,'');
export function stageExactClockRoute(source){
 const route='    if (path === API_URL_PREFIX3 + "/account/schedule") {';
 const old='[API_URL_PREFIX3 + "/account/schedule",API_URL_PREFIX3 + "/account/schedule-bell"].includes(new URL(request.url).pathname)';
 assert.equal(source.split(route).length,2,'Schedule route drift');
 assert.equal(source.split(old).length,2,'Schedule CORS drift');
 assert.ok(!source.includes('function handleExactClockV1('),'Already staged');
 const handler=`
async function handleExactClockV1(request,env){
 const result=await exactClockRequest(request,{
  authenticate:req=>getSessionUserByBearer(env,req),
  entitled:async id=>{const resolved=await resolverPlanUsuario(env,id);return apdScheduleAllowedAuditV1(resolved,id,isPlanActivo(resolved),Date.now());},
  read:async id=>{
   const rows=await supabaseSelect(env,"user_module_schedule?user_id=eq."+encodeURIComponent(id)+"&select=modules,revision,clock_intervals,clock_revision&limit=2");
   if(!Array.isArray(rows)||rows.length>1)throw Error("Invalid schedule rows");return rows[0]||null;
  },
  compareAndSet:async(id,revision,clocks)=>{
   const base=new URL(env.SUPABASE_URL);
   if(base.protocol!=="https:"||base.username||base.password||base.search||base.hash||base.pathname!=="/")throw Error("Invalid database endpoint");
   const url=new URL("/rest/v1/user_module_schedule",base);
   url.searchParams.set("user_id","eq."+id);url.searchParams.set("revision","eq."+revision);
   url.searchParams.set("select","modules,revision,clock_intervals,clock_revision");
   const key=env.SUPABASE_SERVICE_ROLE_KEY;
   const res=await fetch(url,{method:"PATCH",redirect:"error",signal:AbortSignal.timeout(10000),headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({clock_intervals:clocks,clock_revision:revision+1,revision:revision+1,updated_at:new Date().toISOString()})});
   if(!res.ok)throw Error("Storage error");
   const rows=await res.json();if(!Array.isArray(rows)||rows.length>1)throw Error("Invalid write response");return rows[0]||null;
  }
 });
 return accountScheduleCors(request,json2(result.body,result.status));
}
`;
 const prefix=read('apd-exact-module-clocks.mjs')+'\n'+read('apd-exact-clock-request.mjs')+'\n'+handler+'\n';
 const added='    if (path === API_URL_PREFIX3 + "/account/schedule-clocks") {\n      return await handleExactClockV1(request, env);\n    }\n';
 const expanded=old.replace('"/account/schedule-bell"]','"/account/schedule-bell",API_URL_PREFIX3 + "/account/schedule-clocks"]');
 assert.notEqual(expanded,old);
 const candidate=prefix+source.replace(old,expanded).replace(route,added+route);
 assert.equal(candidate.slice(prefix.length).replace(expanded,old).replace(added,''),source);
 return {candidate,approvedForDeploy:false};
}
