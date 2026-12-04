// Session revocation, on the exact verified redacted candidate. No deploy.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifyTrialCandidateSyntax} from './apd-commercial-stage-trial.mjs';
import {routeDispatchInventory} from './apd-worker-active-preflight.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
const approvedInputs=new Set(['a12287de481165601139a2a417249060a9dc1379a0b90c8b2e656182a0116273','9b2031d7af4d42adf6f32a503cc322ffe88dc48bda26b9fed97835feccff9629','e38fa8cac2141f385b89989aefdf31b1b2d6237c1b971937d17d665cda7da250']);
export function stageCoreLogout(source){
 const inputSha256=sha(source);
 assert.ok(approvedInputs.has(inputSha256),'Unknown redacted candidate');
 assert.ok(!source.includes('/account/logout'),'Logout route already present; inspect');
 const anchor='    if (path === `${API_URL_PREFIX3}/account/profile`) {';
 assert.ok(source.split(anchor).length===2,'Unknown route anchor');
 const route='    if (path === API_URL_PREFIX3 + "/account/logout") {\n      return await apdCoreLogoutV1(request, env);\n    }\n';
 const helper=`async function apdCoreLogoutV1(request,env){
  const reply=(data,status)=>{const r=json2(data,status);r.headers.set("Cache-Control","private, no-store");return r;};
  if(request.method!=="POST")return reply({ok:false,message:"Método no permitido"},405);
  const token=getBearerToken(request);
  if(!token)return reply({ok:false,message:"No autenticado"},401);
  try{
   const user=await getSessionUserByBearer(env,request);
   if(!user?.id)return reply({ok:false,message:"No autenticado"},401);
   const rows=await supabasePatch2(env,"sessions","token=eq."+encodeURIComponent(token)+"&user_id=eq."+encodeURIComponent(user.id)+"&activo=eq.true",{activo:false});
   if(!Array.isArray(rows)||rows.length!==1||rows[0].user_id!==user.id||rows[0].activo!==false)return reply({ok:false,message:"No se pudo confirmar el cierre de sesión"},503);
   return reply({ok:true},200);
  }catch{return reply({ok:false,message:"No se pudo confirmar el cierre de sesión"},503);}
 }\n`;
 const candidate=helper+source.replace(anchor,route+anchor);
 assert.ok(candidate.slice(helper.length).replace(route,'')===source,'Unrelated bytes changed');
 const a=routeDispatchInventory(source),b=routeDispatchInventory(candidate);
 assert.ok(JSON.stringify(b.get('/account/logout'))===JSON.stringify(['API_URL_PREFIX3:*:apdCoreLogoutV1']),'Logout dispatch missing');
 b.delete('/account/logout');
 assert.ok(JSON.stringify([...a])===JSON.stringify([...b]),'Other routes changed');
 verifyTrialCandidateSyntax(candidate);
 return {candidate,inputSha256,candidateSha256:sha(candidate),approvedForDeploy:false,sourceExported:false};
}
