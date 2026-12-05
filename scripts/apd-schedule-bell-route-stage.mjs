// Add an authenticated, CAS-protected bell route to a reviewed live candidate.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const core=readFileSync(new URL('./apd-schedule-bell-core.mjs',import.meta.url),'utf8').replace(/^export /gm,'');
export function stageScheduleBellRoute(source){
 const route='    if (path === API_URL_PREFIX3 + "/account/schedule") {';
 const options='if (request.method === "OPTIONS" && new URL(request.url).pathname === API_URL_PREFIX3 + "/account/schedule") return accountScheduleCors(request);';
 assert.equal(source.split(route).length,2,'Schedule route drift');
 assert.equal(source.split(options).length,2,'Schedule CORS drift');
 assert.ok(source.includes('function apdScheduleAllowedAuditV1(')&&source.includes('function validateScheduleRow('),'Schedule prerequisites absent');
 assert.ok(!source.includes('function scheduleBellRequest('),'Already staged');
 const handler=`
async function handleScheduleBellSecureV1(request,env){
 const channel=new URL(request.url).searchParams.get("channel");
 if(!["email","telegram","whatsapp"].includes(channel))return accountScheduleCors(request,json2({ok:false,message:"Canal inválido"},400));
 const result=await scheduleBellRequest(request,{
  authenticate:req=>getSessionUserByBearer(env,req),
  read:async id=>{
   const rows=await supabaseSelect(env,"user_schedule_alert_preferences?user_id=eq."+encodeURIComponent(id)+"&channel=eq."+channel+"&select=enabled,revision&limit=2");
   if(!Array.isArray(rows)||rows.length>1)throw Error("Invalid bell rows");
   return rows[0]||null;
  },
  canEnable:async id=>{
   const resolved=await resolverPlanUsuario(env,id);
   if(channel==="whatsapp"&&!["COMPLETO","TRIAL_14D"].includes(String(resolved?.subscription?.plan_code||"").toUpperCase()))return false;
   if(!apdScheduleAllowedAuditV1(resolved,id,isPlanActivo(resolved),Date.now()))return false;
   const rows=await supabaseSelect(env,"user_module_schedule?user_id=eq."+encodeURIComponent(id)+"&select=modules,revision&limit=2");
   if(!Array.isArray(rows)||rows.length!==1)return false;
   return validateScheduleRow(rows[0]).modules.length>0;
  },
  compareAndSet:async(id,next)=>{
   const base=new URL(env.SUPABASE_URL);
   if(base.protocol!=="https:"||base.username||base.password||base.search||base.hash||base.pathname!=="/")throw Error("Invalid database endpoint");
   const url=new URL("/rest/v1/user_schedule_alert_preferences",base);
   url.searchParams.set("select","enabled,revision");
   const insert=next.revision===0;
   if(!insert){url.searchParams.set("channel","eq."+channel);url.searchParams.set("user_id","eq."+id);url.searchParams.set("revision","eq."+next.revision);}
   const key=env.SUPABASE_SERVICE_ROLE_KEY;
   const res=await fetch(url,{method:insert?"POST":"PATCH",redirect:"error",signal:AbortSignal.timeout(10000),headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({enabled:next.enabled,revision:next.revision+1,updated_at:new Date().toISOString(),...(insert?{user_id:id,channel}:{})})});
   if(insert&&res.status===409)return null;
   if(!res.ok)throw Error("Storage error");
   const rows=await res.json();if(!Array.isArray(rows)||rows.length>1)throw Error("Invalid write response");
   return rows[0]||null;
  }
 });
 return accountScheduleCors(request,json2(result.body,result.status));
}
`;
 const added='    if (path === API_URL_PREFIX3 + "/account/schedule-bell") {\n      return await handleScheduleBellSecureV1(request, env);\n    }\n';
 const expanded=options.replace('new URL(request.url).pathname === API_URL_PREFIX3 + "/account/schedule"','[API_URL_PREFIX3 + "/account/schedule",API_URL_PREFIX3 + "/account/schedule-bell"].includes(new URL(request.url).pathname)');
 const prefix=core+'\n'+handler+'\n';
 const candidate=prefix+source.replace(options,expanded).replace(route,added+route);
 assert.equal(candidate.slice(prefix.length).replace(expanded,options).replace(added,''),source,'Unrelated code drift');
 return {candidate,approvedForDeploy:false};
}
