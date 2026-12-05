// Candidate only. Telegram cron stays disabled until explicitly enabled after verified-link QA.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {effectiveCommercialPreferences} from './apd-commercial-effective-preferences.mjs';
const core=readFileSync(new URL('./apd-telegram-auto-delivery.mjs',import.meta.url),'utf8').replace(/^export /gm,'');
export function stageTelegramAutomaticDelivery(source){
 assert.ok(source.includes('const apdFilterAutomaticScheduleV1=')&&source.includes('function apdChannelAllowedAuditV1('),'Missing channel prerequisites');
 assert.ok(!source.includes('function apdTelegramAutoCronV1('),'Already staged');
 const marker='async scheduled(event, env, ctx) {';
 assert.equal(source.split(marker).length,2,'Scheduled handler drift');
 for(const name of ['obtenerUsuario','resolverPlanUsuario','supabaseSelect','construirAlertasParaUsuario','coincideOfertaConPreferenciasAPD','canonizarPreferenciasConCatalogo','applyPidVisibilityToAlerts','buildTelegramQueryDigest','sendTelegramText','getArgentinaDigestSlotInfo','getChannelStateStore']){
  assert.ok(new RegExp('(?:^|\\n)(?:async )?function '+name+'\\(').test(source),'Missing dependency '+name);
 }
 const code=String.raw`
async function apdTelegramAutoCronV1(event,env){
 if(env.APD_TELEGRAM_AUTO_ENABLED!=="true"||!env.TELEGRAM_BOT_TOKEN)return;
 const cron=String(event?.cron||"");
 if(!["0 01 * * *","0 17 * * *","0 21 * * *","1-59/2 * * * *"].includes(cron))return;
 const slot=getArgentinaDigestSlotInfo(event?.scheduledTime||Date.now());
 if(!slot.slot_hour||!/^\d{4}-\d\d-\d\d_(?:14|18|22)$/.test(slot.slot_key))return;
 const kv=getChannelStateStore(env);if(!kv)return;
 const cursorKey="telegram:auto:v1:"+slot.slot_key;
 const cursor=await kv.get(cursorKey);
 if(cursor==="finished")return;
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
 if(cursor&&!uuid.test(cursor))return;
 const rows=await supabaseSelect(env,"user_preferences?alertas_activas=is.true&alertas_telegram=is.true&select=user_id&order=user_id.asc&limit=2"+(cursor?"&user_id=gt."+encodeURIComponent(cursor):""));
 if(!Array.isArray(rows)||rows.length>2||rows.some(r=>!uuid.test(r?.user_id)))return;
 if(!rows.length){await kv.put(cursorKey,"finished",{expirationTtl:172800});return;}
 const base=new URL(env.SUPABASE_URL);
 if(base.protocol!=="https:"||base.username||base.password||base.search||base.hash||base.pathname!=="/")return;
 const key=env.SUPABASE_SERVICE_ROLE_KEY;
 if(typeof key!=="string"||!key.trim())return;
 async function reservation(userId,offerKey,finalStatus){
  const url=new URL("/rest/v1/apd_telegram_auto_delivery",base);
  url.searchParams.set("select","user_id,offer_key,status");
  const finish=finalStatus!==undefined;
  if(finish){url.searchParams.set("user_id","eq."+userId);url.searchParams.set("offer_key","eq."+offerKey);url.searchParams.set("status","eq.reserved");}
  else url.searchParams.set("on_conflict","user_id,offer_key");
  const response=await fetch(url,{method:finish?"PATCH":"POST",redirect:"error",signal:AbortSignal.timeout(10000),headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:finish?"return=representation":"resolution=ignore-duplicates,return=representation"},body:JSON.stringify(finish?{status:finalStatus,finished_at:new Date().toISOString()}:{user_id:userId,offer_key:offerKey})});
  if(!response.ok)throw Error("Telegram reservation failed");
  const data=await response.json();
  if(!Array.isArray(data)||data.length>1)throw Error("Telegram reservation unconfirmed");
  if(!data.length){if(finish)throw Error("Telegram reservation completion unconfirmed");return false;}
  if(data[0]?.user_id!==userId||data[0]?.offer_key!==offerKey||data[0]?.status!==(finish?finalStatus:"reserved"))throw Error("Telegram reservation mismatch");
  return true;
 }
 for(const {user_id:userId} of rows){
  try{
   await runTelegramAccountDelivery({userId,maxOffers:2,deps:{
    access:async id=>{
     const user=await obtenerUsuario(env,id);
     if(user?.id!==id||user.activo!==true)return null;
     const prefs=await supabaseSelect(env,"user_preferences?user_id=eq."+encodeURIComponent(id)+"&select=*&limit=2");
     if(!Array.isArray(prefs)||prefs.length!==1||prefs[0].user_id!==id||prefs[0].alertas_activas!==true||prefs[0].alertas_telegram!==true)return null;
     const resolved=await resolverPlanUsuario(env,id),allowed=apdChannelAllowedAuditV1(resolved,id,"telegram",isPlanActivo);
     if(allowed!==true)return null;
     const links=await supabaseSelect(env,"apd_telegram_verified_links?user_id=eq."+encodeURIComponent(id)+"&select=user_id,chat_id,verified_at&limit=2");
     if(!Array.isArray(links)||links.length!==1||links[0].user_id!==id)return null;
     return {userId:id,active:true,requested:true,allowed,planCode:resolved?.subscription?.plan_code,chatId:links[0].chat_id,linkVersion:links[0].verified_at,preferenceVersion:prefs[0].updated_at,effectivePrefs:apdTelegramEffectivePreferencesV1(prefs[0],resolved,true)};
    },
    freshOffers:async(id,access)=>{
     const data=await construirAlertasParaUsuario(env,id);
     if(data?.ok!==true||data?.user?.id!==id||!Array.isArray(data.resultados))throw Error("Telegram source unconfirmed");
     if(access.effectivePrefs?.alertas_activas!==true)return [];
     const catalog=await cargarCatalogos(env);
     const canonical=canonizarPreferenciasConCatalogo(access.effectivePrefs,catalog);
     return data.resultados.filter(item=>item?.raw&&coincideOfertaConPreferenciasAPD(item.raw,canonical)?.match===true);
    },
    filter:(id,items)=>apdFilterAutomaticScheduleV1(env,id,items,"telegram"),
    render:(item,access)=>buildTelegramQueryDigest(applyPidVisibilityToAlerts([item],access.planCode)),
    reserve:(id,offerKey)=>reservation(id,offerKey),
    finish:(id,offerKey,status)=>reservation(id,offerKey,status),
    send:(chatId,text)=>sendTelegramText(env,chatId,text)
   }});
  }catch{console.error("APD Telegram automatic account deferred");}
  await kv.put(cursorKey,userId,{expirationTtl:172800});
 }
 if(rows.length<2)await kv.put(cursorKey,"finished",{expirationTtl:172800});
}
`;
 const prefix=core+'\n'+effectiveCommercialPreferences.toString().replace('function effectiveCommercialPreferences(','function apdTelegramEffectivePreferencesV1(')+'\n'+code+'\n';
 const inserted='\n    if(env.APD_TELEGRAM_AUTO_ENABLED==="true")ctx.waitUntil(apdTelegramAutoCronV1(event,env).catch(()=>console.error("APD Telegram automatic batch deferred")));';
 const candidate=prefix+source.replace(marker,marker+inserted);
 assert.equal(candidate.slice(prefix.length).replace(marker+inserted,marker),source,'Unrelated changes');
 return {candidate,enabledByDefault:false,approvedForDeploy:false};
}
