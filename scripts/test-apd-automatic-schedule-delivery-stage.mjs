import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stageAutomaticScheduleDelivery} from './apd-automatic-schedule-delivery-stage.mjs';
const source=readFileSync(new URL('../worker-live/worker_hotfix.js',import.meta.url),'utf8');
const stage=stageAutomaticScheduleDelivery(source);
const cutoff=stage.candidate.indexOf('};})();\n')+'};})();\n'.length;
assert.ok(cutoff>100);
const helper=stage.candidate.slice(0,cutoff);
const items=[{offer_payload:{horario:'Lunes: 08:00 a 09:00'}},{horario:'Miércoles: 08:00 a 09:00'},{horario:'Turno tarde'}];
const make=(prefs,rows,entitled=true)=>{const calls=[];const filter=new Function('supabaseSelect','resolverPlanUsuario','isPlanActivo','apdScheduleAllowedAuditV1',helper+'\nreturn apdFilterAutomaticScheduleV1;')(async(_env,q)=>{calls.push(q);return q.startsWith('user_schedule_alert_preferences?')?prefs:rows;},async()=>({}),()=>true,()=>entitled);return {calls,filter:()=>filter({},'account-fixture',items,'email')};};
test('generated worker helper preserves opt-out and absent preference',async()=>{
 for(const prefs of [[],[{enabled:false,revision:1}]]){
  const f=make(prefs,[]);assert.equal(await f.filter(),items);assert.equal(f.calls.length,1);
 }
});
test('generated worker helper excludes unknown and occupied schedules',async()=>{
 const f=make([{enabled:true,revision:1}],[{modules:['M1-1'],revision:1}]);
 assert.deepEqual(await f.filter(),[items[1]]);
 assert.ok(f.calls.every(q=>q.includes('user_id=eq.account-fixture')));
 assert.deepEqual(await make([{enabled:true,revision:1}],[],true).filter(),[]);
 assert.deepEqual(await make([{enabled:true,revision:1}],[{modules:['M1-1'],revision:1}],false).filter(),[]);
});
test('duplicate, invalid or unconfirmed preferences cannot release automatic delivery',async()=>{
 for(const prefs of [null,[{enabled:true,revision:0}],[{enabled:true,revision:1},{enabled:false,revision:2}],[{enabled:'true',revision:1}]])await assert.rejects(()=>make(prefs,[]).filter());
});
test('all reviewed delivery functions receive filtered rows, repeated stage rejected',()=>{
 assert.deepEqual(stage.changed,['runEmailAlertsSweep','sendPendingEmailDigests','runWhatsAppAlertsSweep','sendInitialAlertsDigestIfNeeded','runEmailAlertsQueueSweep']);
 assert.throws(()=>stageAutomaticScheduleDelivery(stage.candidate));
 assert.throws(()=>stageAutomaticScheduleDelivery(source.replace('const nuevas = rows.filter(','const nuevas = unrelated.filter(')));
});

test('channel selector is scoped to email, not all preferences',async()=>{const f=make([{enabled:true,revision:1}],[{modules:['M1-1'],revision:1}]);await f.filter();assert.ok(f.calls[0].includes('&channel=eq.email&'));});
