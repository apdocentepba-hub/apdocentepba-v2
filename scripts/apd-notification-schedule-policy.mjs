// Pure automatic delivery decision. Existing feed freshness, PID and plan gates remain mandatory.
import {parseOfferWeeklySegments,schedulesEquivalent} from './apd-mi-jornada-comparador.mjs';
import {validateModuleSchedule} from './apd-account-schedule-core.mjs';
import {confirmedExactModuleClocks,exactClockConflict} from './apd-exact-module-clocks.mjs';
export function evaluateScheduleDelivery({preferenceVerified,enabled,schedule,entitled,offer}){
 if(preferenceVerified!==true||typeof enabled!=='boolean')return {allow:false,reason:'preference_unverified'};
 if(!enabled)return {allow:true,reason:'filter_disabled'};
 if(entitled!==true)return {allow:false,reason:'filter_access_unverified'};
 let modules;
 try{if(!schedule||!Number.isSafeInteger(schedule.revision)||schedule.revision<1)throw Error('Missing schedule');modules=validateModuleSchedule(schedule.modules);}catch{return {allow:false,reason:'schedule_unverified'};}
 if(!modules.length)return {allow:false,reason:'schedule_empty'};
 const first=typeof offer?.dias_horarios==='string'?offer.dias_horarios.trim():'';
 const second=typeof offer?.horario==='string'?offer.horario.trim():'';
 if(first&&second&&schedulesEquivalent(first,second)!==true)return {allow:false,reason:'offer_schedule_conflict'};
 const blocks=parseOfferWeeklySegments(first||second);
 if(!blocks?.length)return {allow:false,reason:'offer_schedule_unverified'};
 let clocks;
 try{clocks=confirmedExactModuleClocks(schedule);}catch{return {allow:false,reason:'schedule_unverified'};}
 const status=exactClockConflict(blocks,modules,clocks);
 if(status!=='no_overlap')return {allow:false,reason:status};
 return {allow:true,reason:'no_overlap_declared'};
}
