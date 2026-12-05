// Automatic delivery stage. No changes to manual bot queries, provider credentials or source validity checks.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('./'+name,import.meta.url),'utf8');
export function stageAutomaticScheduleDelivery(source){
 assert.ok(!source.includes('apdFilterAutomaticScheduleV1'),'Already staged');
 const parser=read('apd-mi-jornada-comparador.mjs');
 const a=parser.indexOf('const names='),b=parser.indexOf('export function formatWeeklySchedule(');
 const c=parser.indexOf('export function schedulesEquivalent('),d=parser.indexOf('export const MAX_WORK_BLOCKS=');
 assert.ok(a>=0&&b>a&&c>b&&d>c,'Parser layout drift');
 const schedule=read('apd-account-schedule-core.mjs');
 const e=schedule.indexOf('export function validateModuleSchedule('),f=schedule.indexOf('export function validateScheduleWrite(');
 assert.ok(e>=0&&f>e,'Schedule validator drift');
 const policy=read('apd-notification-schedule-policy.mjs');
 const p=policy.indexOf('export function evaluateScheduleDelivery(');
 assert.ok(p>=0,'Policy drift');
 const pure=[parser.slice(a,b),parser.slice(c,d),schedule.slice(e,f),read('apd-exact-module-clocks.mjs'),policy.slice(p)].join('\n').replace(/^export /gm,'');
 const helper='const apdFilterAutomaticScheduleV1=(()=>{\n'+pure+'\n'+
  'return async function(env,userId,items,channel){\n'+
  ' if(!userId||!Array.isArray(items))throw Error("Invalid delivery inputs");\n'+
  ' if(!["email","telegram","whatsapp","manual"].includes(channel))throw Error("Invalid delivery channel");\n'+
  ' const prefs=channel==="manual"?[{enabled:true,revision:1}]:await supabaseSelect(env,"user_schedule_alert_preferences?user_id=eq."+encodeURIComponent(userId)+"&channel=eq."+channel+"&select=enabled,revision&limit=2");\n'+
  ' if(!Array.isArray(prefs)||prefs.length>1)throw Error("Unverified bell preference");\n'+
  ' const pref=prefs[0];if(!pref)return items;\n'+
  ' if(typeof pref.enabled!=="boolean"||!Number.isSafeInteger(pref.revision)||pref.revision<1)throw Error("Unverified bell preference");\n'+
  ' if(!pref.enabled)return items;\n'+
  ' const resolved=await resolverPlanUsuario(env,userId);\n'+
  ' const entitled=apdScheduleAllowedAuditV1(resolved,userId,isPlanActivo(resolved),Date.now());\n'+
  ' const rows=await supabaseSelect(env,"user_module_schedule?user_id=eq."+encodeURIComponent(userId)+"&select=modules,revision,clock_intervals,clock_revision&limit=2");\n'+
  ' if(!Array.isArray(rows)||rows.length!==1)return [];\n'+
  ' return items.filter(item=>evaluateScheduleDelivery({preferenceVerified:true,enabled:true,schedule:rows[0],entitled,offer:item?.offer_payload||item}).allow);\n'+
  '};})();\n';
 const edits=[];
 const within=(name,old,next)=>{
  const matches=[...source.matchAll(new RegExp('^async function '+name+'\\(','gm'))];assert.equal(matches.length,1,'Function inventory '+name);
  const start=matches[0].index,end=source.indexOf('\n__name('+name+',',start);assert.ok(end>start,'Boundary '+name);
  const block=source.slice(start,end);assert.equal(block.split(old).length,2,'Anchor '+name);
  const patched=block.replace(old,()=>next);source=source.slice(0,start)+patched+source.slice(end);edits.push({name,block,patched});
 };
 const original=source;
 within('runEmailAlertsSweep','const storedAlerts = await loadStoredEmailAlerts(env, userId, 80);','const storedAlerts = await apdFilterAutomaticScheduleV1(env,userId,await loadStoredEmailAlerts(env, userId, 80),"email").catch(()=>[]);');
 within('sendPendingEmailDigests','const nuevas = rows.filter(','const scheduleRows=await apdFilterAutomaticScheduleV1(env,user.id,rows,"email").catch(()=>[]);\n    const nuevas = scheduleRows.filter(');
 within('runWhatsAppAlertsSweep','const alertsToSend = items.slice(0, WHATSAPP_ALERTS_PER_USER_MAX);','const scheduleItems=await apdFilterAutomaticScheduleV1(env,userId,items,"whatsapp").catch(()=>[]);\n      if(!scheduleItems.length){skippedCount++;continue;}\n      const alertsToSend = scheduleItems.slice(0, WHATSAPP_ALERTS_PER_USER_MAX);');
 within('sendInitialAlertsDigestIfNeeded','const MAX_VISIBLE = 5;','const scheduleItems=await apdFilterAutomaticScheduleV1(env,user.id,items,"email").catch(()=>[]);\n  if(!scheduleItems.length)return {ok:true,skipped:true,reason:"schedule_no_verified_alerts"};\n  const MAX_VISIBLE = 5;');
 // Keep counts, rendering and selection consistent, not just the displayed rows.
 const digestStart=source.indexOf('async function sendInitialAlertsDigestIfNeeded('),digestEnd=source.indexOf('\n__name(sendInitialAlertsDigestIfNeeded,',digestStart);
 const digest=source.slice(digestStart,digestEnd),pivot=digest.indexOf('const MAX_VISIBLE = 5;');
 assert.ok(pivot>0&&digest.slice(pivot).includes('enrichAlertsForRichChannels(env, user, items, MAX_VISIBLE)'),'Initial digest render drift');
 const updated=digest.slice(0,pivot)+digest.slice(pivot).replace(/\bitems\b/g,'scheduleItems');
 assert.notEqual(updated,digest);source=source.slice(0,digestStart)+updated+source.slice(digestEnd);edits.push({name:'initialDigestCounts',block:digest,patched:updated});
 within('runEmailAlertsQueueSweep','const allItems = Array.isArray(alertData?.resultados) ? alertData.resultados : [];','const allItems = await apdFilterAutomaticScheduleV1(env,userId,Array.isArray(alertData?.resultados) ? alertData.resultados : [],"email").catch(()=>[]);');
 let reversed=source;for(const entry of [...edits].reverse())reversed=reversed.replace(entry.patched,()=>entry.block);
 assert.equal(reversed,original,'Unrelated changes');
 return {candidate:helper+source,changed:[...new Set(edits.map(x=>x.name==='initialDigestCounts'?'sendInitialAlertsDigestIfNeeded':x.name))],approvedForDeploy:false};
}
