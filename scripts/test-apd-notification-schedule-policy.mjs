import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateScheduleDelivery} from './apd-notification-schedule-policy.mjs';
const base={preferenceVerified:true,enabled:true,entitled:true,schedule:{revision:1,modules:['M1-1','T0-2']},offer:{dias_horarios:'Miércoles: 08:00 a 09:00'}};
const run=patch=>evaluateScheduleDelivery({...base,...patch});
test('existing preferences are unchanged only if explicitly verified disabled',()=>{
 assert.deepEqual(run({enabled:false,schedule:null,entitled:false}),{allow:true,reason:'filter_disabled'});
 for(const patch of [{preferenceVerified:false},{enabled:null},{enabled:undefined}])assert.equal(run(patch).allow,false);
});
test('no assumed clocks: both module types conservatively exclude occupied days',()=>{
 assert.equal(run({}).allow,true);
 for(const horario of ['Lunes: 07:20 a 08:20','Lunes: 18:00 a 19:00','Martes: 06:00 a 07:00','Miércoles: 08:00 a 09:00; Martes: 10:00 a 11:00'])assert.equal(run({offer:{horario}}).allow,false);
});
test('missing contradictory or partial offer schedules are excluded',()=>{
 for(const offer of [{},{horario:'Turno tarde'},{dias_horarios:'Miércoles: 08:00 a 09:00',horario:'Lunes: 08:00 a 09:00'},{dias_horarios:'Miércoles: 08:00 a 09:00',horario:'Turno mañana'},{horario:'Miércoles: 08:00 a 09:00; Jueves'}])assert.equal(run({offer}).allow,false);
 assert.equal(run({offer:{dias_horarios:'Miércoles: 08:00 a 09:00',horario:'Miércoles: 8 A 9.00'}}).allow,true);
});
test('invalid revision, missing workload, unknown ownership entitlement fail closed',()=>{
 for(const schedule of [null,{revision:0,modules:['M1-1']},{revision:1,modules:[]},{revision:1,modules:['T9-2']},{revision:1,modules:['M1-1','M1-1']}])assert.equal(run({schedule}).allow,false);
 assert.equal(run({entitled:false}).allow,false);
});
