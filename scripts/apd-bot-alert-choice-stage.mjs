import assert from 'node:assert/strict';
import {alertQueryChoice,ALERT_QUERY_MENU} from './apd-bot-alert-choice.mjs';
export function stageBotAlertChoice(source){
 assert.ok(source.includes('const apdFilterAutomaticScheduleV1='),'Schedule delivery prerequisite missing');
 assert.ok(!source.includes('function apdAlertQueryChoiceV1('),'Already staged');
 const original=source,edits=[];
 function within(name,changes){
  const matches=[...source.matchAll(new RegExp('^async function '+name+'\\(','gm'))];assert.equal(matches.length,1,'Function inventory '+name);
  const start=matches[0].index,end=source.indexOf('\n__name('+name+',',start);assert.ok(end>start,'Boundary '+name);
  const old=source.slice(start,end);let next=old;
  for(const [anchor,replacement] of changes){assert.equal(next.split(anchor).length,2,'Anchor '+name);next=next.replace(anchor,()=>replacement);}
  source=source.slice(0,start)+next+source.slice(end);edits.push({old,next});
 }
 const menu=JSON.stringify(ALERT_QUERY_MENU);
 within('handleTelegramWebhook',[
  ['if (command.kind === "alertas") {','const alertChoice=apdAlertQueryChoiceV1(message?.text || "");\n  if (alertChoice !== "other") {'],
  ['const limit = Number(TELEGRAM_QUERY_ALERTS_LIMIT || 50);','if(alertChoice==="menu"){await sendTelegramText(env,chatId,'+menu+');return json2({ok:true,delivered:true,mode:"alert_choice"});}\n    const limit = Number(TELEGRAM_QUERY_ALERTS_LIMIT || 50);'],
  ['const visibleBaseAlerts = alerts.slice(0, safeLimit);','if(alertChoice==="schedule"){try{alerts=await apdFilterAutomaticScheduleV1(env,user.id,alerts,"manual");}catch{await sendTelegramText(env,chatId,"No pude verificar tus horarios. Revisá Mi carga horaria en el panel.");return json2({ok:true,delivered:false,reason:"schedule_unverified"});}}\n    const visibleBaseAlerts = alerts.slice(0, safeLimit);']
 ]);
 within('handleWhatsAppWebhook',[
  ['if (!waIsAlertasCommand(inboundText)) {','const alertChoice=apdAlertQueryChoiceV1(inboundText);\n          if (alertChoice === "other") {'],
  ['const storedAlerts = await waLoadStoredAlerts(env, user.id, 50);','if(alertChoice==="menu"){await waSend(env,from,'+menu+',"alert_choice");delivered+=1;results.push({delivered:true,mode:"alert_choice"});continue;}\n          let storedAlerts = await waLoadStoredAlerts(env, user.id, 50);\n          if(alertChoice==="schedule"){try{storedAlerts=await apdFilterAutomaticScheduleV1(env,user.id,storedAlerts,"manual");}catch{await waSend(env,from,"No pude verificar tus horarios. Revisá Mi carga horaria en el panel.","schedule_unverified");continue;}}']
 ]);
 let reverse=source;for(const e of [...edits].reverse())reverse=reverse.replace(e.next,()=>e.old);
 assert.equal(reverse,original,'Unrelated changes');
 return {candidate:alertQueryChoice.toString().replace('function alertQueryChoice(','function apdAlertQueryChoiceV1(')+'\n'+source,approvedForDeploy:false};
}
