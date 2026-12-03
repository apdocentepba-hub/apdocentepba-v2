import test from 'node:test';
import assert from 'node:assert/strict';
import {releaseAuthCandidate} from './apd-auth-release-controller.mjs';
function fixture(){
 let active='old';const actions=[];
 const f={previous:'old',candidate:'new',authorized:true,readActive:async()=>active,preflight:async()=>{},smoke:async()=>{},verifyRollback:async()=>{},activate:async v=>{actions.push(v);active=v;}};
 return {f,actions,set:v=>active=v,get:()=>active};
}
test('requires explicit approval',async()=>{const h=fixture();h.f.authorized=false;await assert.rejects(releaseAuthCandidate(h.f),/authorization/);assert.deepEqual(h.actions,[]);});
test('rejects wrong baseline',async()=>{const h=fixture();h.set('third');await assert.rejects(releaseAuthCandidate(h.f),/baseline/);assert.deepEqual(h.actions,[]);});
test('preflight failure prevents promotion',async()=>{const h=fixture();h.f.preflight=async()=>{throw Error('backup unavailable');};await assert.rejects(releaseAuthCandidate(h.f),/backup unavailable/);assert.deepEqual(h.actions,[]);});
test('baseline smoke failure prevents promotion',async()=>{const h=fixture();h.f.smoke=async()=>{throw Error('baseline unavailable');};await assert.rejects(releaseAuthCandidate(h.f),/baseline unavailable/);assert.deepEqual(h.actions,[]);});
test('concurrent change during preflight prevents promotion',async()=>{const h=fixture();h.f.preflight=async()=>h.set('third');await assert.rejects(releaseAuthCandidate(h.f),/Concurrent/);assert.deepEqual(h.actions,[]);});
test('success keeps candidate active',async()=>{const h=fixture();assert.deepEqual(await releaseAuthCandidate(h.f),{status:'promoted',active:'new'});assert.deepEqual(h.actions,['new']);});
test('failed candidate smoke restores prior version',async()=>{const h=fixture();h.f.smoke=async v=>{if(v==='new')throw Error('HTTP failed');};await assert.rejects(releaseAuthCandidate(h.f),/rollback confirmed/);assert.deepEqual(h.actions,['new','old']);assert.equal(h.get(),'old');});
test('failed activation without state change does not roll back',async()=>{const h=fixture();h.f.activate=async v=>{h.actions.push(v);throw Error('provider refused');};await assert.rejects(releaseAuthCandidate(h.f),/provider refused/);assert.deepEqual(h.actions,['new']);assert.equal(h.get(),'old');});
test('ambiguous activation timeout with candidate active restores baseline',async()=>{const h=fixture();const activate=h.f.activate;h.f.activate=async v=>{await activate(v);if(v==='new')throw Error('timeout');};await assert.rejects(releaseAuthCandidate(h.f),/rollback confirmed/);assert.deepEqual(h.actions,['new','old']);});
test('concurrent unknown version never overwritten',async()=>{const h=fixture();h.f.smoke=async v=>{if(v==='new')h.set('third');};await assert.rejects(releaseAuthCandidate(h.f),/Unknown active version/);assert.deepEqual(h.actions,['new']);assert.equal(h.get(),'third');});
test('invalid rollback target blocks rollback',async()=>{const h=fixture();h.f.smoke=async v=>{if(v==='new')throw Error('bad candidate');};h.f.verifyRollback=async()=>{throw Error('rollback fingerprint mismatch');};await assert.rejects(releaseAuthCandidate(h.f),/fingerprint mismatch/);assert.deepEqual(h.actions,['new']);});
test('concurrent change during rollback verification blocks rollback',async()=>{const h=fixture();h.f.smoke=async v=>{if(v==='new')throw Error('bad candidate');};h.f.verifyRollback=async()=>h.set('third');await assert.rejects(releaseAuthCandidate(h.f),/Concurrent deployment before rollback/);assert.deepEqual(h.actions,['new']);});
test('rollback failure is not reported as success',async()=>{const h=fixture();const activate=h.f.activate;h.f.activate=async v=>{if(v==='old')throw Error('rollback failed');await activate(v);};h.f.smoke=async v=>{if(v==='new')throw Error('bad candidate');};await assert.rejects(releaseAuthCandidate(h.f),/rollback failed/);assert.equal(h.get(),'new');});
test('rollback smoke failure is not reported as confirmed',async()=>{const h=fixture();let n=0;h.f.smoke=async()=>{if(++n>1)throw Error('health failure');};await assert.rejects(releaseAuthCandidate(h.f),/health failure/);assert.equal(h.get(),'old');});
