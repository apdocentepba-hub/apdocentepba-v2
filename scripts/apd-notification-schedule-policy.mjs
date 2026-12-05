// Pure automatic delivery decision. Existing feed freshness, PID and plan gates remain mandatory.
import {parseOfferWeeklySegments,schedulesEquivalent} from './apd-mi-jornada-comparador.mjs';
import {validateModuleSchedule} from './apd-account-schedule-core.mjs';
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
 // Persistent workload currently stores module identifiers, not verified clock intervals.
 // No fabricated morning or afternoon boundaries in unattended notification delivery.
 const occupiedDays=new Set(modules.map(x=>Number(x[3])));
 if(blocks.some(b=>b.days.some(d=>occupiedDays.has(d))))return {allow:false,reason:'occupied_day_clock_unverified'};
 return {allow:true,reason:'no_declared_occupied_day'};
}
