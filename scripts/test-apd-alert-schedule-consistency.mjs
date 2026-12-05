import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {stageAlertScheduleConsistency} from './apd-alert-schedule-consistency-stage.mjs';
import {checkScheduleOverlap,schedulesEquivalent} from './apd-mi-jornada-comparador.mjs';
import {hasInsignePlannerAccess} from './apd-insigne-planner-entitlement.mjs';
const candidate=readFileSync(new URL('../apd_comparador_panel.mjs',import.meta.url),'utf8');
const source=candidate.replace('import {checkScheduleOverlap,compareSelectedOfferSchedules,schedulesEquivalent}','import {checkScheduleOverlap,compareSelectedOfferSchedules}').replace("(!String(offer?.dias_horarios??'').trim()||!String(offer?.horario??'').trim()||schedulesEquivalent(offer.dias_horarios,offer.horario)===true) && checkScheduleOverlap(String(offer?.dias_horarios??'').trim()||offer?.horario,profile).status==='no-overlap'","checkScheduleOverlap(offer.dias_horarios||offer.horario,profile).status==='no-overlap'");
assert.equal(stageAlertScheduleConsistency(source).candidate,candidate,'Published candidate must reproduce exact fix');
const makeFilter=(text,profile)=>{
 const start=text.indexOf('window.APD_filterAlertsBySchedule='),end=text.indexOf('\n};',start)+3;
 assert.ok(start>=0&&end>start);
 const window={};vm.runInNewContext(text.slice(start,end),{window,hasInsignePlannerAccess,loadPrivatePlanner:()=>profile,checkScheduleOverlap,schedulesEquivalent});return window.APD_filterAlertsBySchedule;
};
const now=Date.now(),start=new Date(now-86400000).toISOString(),end=new Date(now+86400000).toISOString();
const plan=(code,extra={})=>({ok:true,access_active:true,plan:{code},subscription:{plan_code:code,status:'ACTIVE',source:'fixture',started_at:start,current_period_ends_at:end,trial_ends_at:end,...extra}});
const profile={jobs:[{school:'Escuela ficticia',days:[1],start:'07:20',end:'11:50'}],travelGapMinutes:30};
const offers=[{id:'good',dias_horarios:'Lunes: 13:00 a 14:00'},{id:'overlap',dias_horarios:'Lunes: 08:00 a 09:00'},{id:'tight',dias_horarios:'Lunes: 12:00 a 13:00'},{id:'unknown',dias_horarios:'Turno tarde'},{id:'conflict',dias_horarios:'Lunes: 13:00 a 14:00',horario:'Lunes: 08:00 a 09:00'},{id:'fallback',horario:'Martes: 08:00 a 09:00'},{id:'equivalent',dias_horarios:'Lunes: 13:00 a 14:00',horario:'Lunes: 13 A 14.00'},{id:'partial',dias_horarios:'Lunes: 13:00 a 14:00',horario:'Turno tarde'},{id:'blank',dias_horarios:'  ',horario:'Martes: 08:00 a 09:00'}];
test('historical contradictory schedule reproduced',()=>assert.ok(makeFilter(source,profile)(offers,plan('COMPLETO')).some(x=>x.id==='conflict')));
for(const code of ['COMPLETO','TRIAL_14D'])test(code+' keeps only consistently verified schedules',()=>assert.equal(makeFilter(candidate,profile)(offers,plan(code)).map(x=>x.id).join(','),'good,fallback,equivalent,blank'));
for(const [name,p] of [['free',plan('FREE')],['expired',plan('COMPLETO',{current_period_ends_at:start})],['pending',plan('COMPLETO',{status:'PENDING'})]])test(name+' cannot enable filter',()=>assert.equal(makeFilter(candidate,profile)(offers,p),null));
test('missing workload cannot enable filter',()=>assert.equal(makeFilter(candidate,{jobs:[]})(offers,plan('COMPLETO')),null));

test('module workload filters morning overlap and leaves afternoon occupancy unverified',()=>{
 const moduleProfile={jobs:[],moduleSchedule:['M1-1','T0-2'],travelGapMinutes:0};
 for(const code of ['COMPLETO','TRIAL_14D']){
  assert.equal(makeFilter(candidate,moduleProfile)(offers,plan(code)).map(x=>x.id).join(','),'good,tight,equivalent',code);
 }
});
