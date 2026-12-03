// Pure release controller, dependency-injected; no API calls or executable entrypoint.
import assert from 'node:assert/strict';
export async function releaseAuthCandidate({previous,candidate,readActive,preflight,smoke,activate,verifyRollback,authorized=false}){
 assert.ok(authorized===true,'Explicit release authorization required');
 assert.ok(typeof previous==='string'&&previous.length>0&&typeof candidate==='string'&&candidate.length>0&&previous!==candidate,'Invalid release identities');
 assert.equal(await readActive(),previous,'Unexpected baseline');
 await preflight({previous,candidate});
 await smoke(previous);
 assert.equal(await readActive(),previous,'Concurrent deployment before promotion');
 try {
   await activate(candidate);
   assert.equal(await readActive(),candidate,'Candidate activation not confirmed');
   await smoke(candidate);
   assert.equal(await readActive(),candidate,'Concurrent deployment after promotion');
   return {status:'promoted',active:candidate};
 } catch(error) {
   const current=await readActive();
   if(current===previous) throw error;
   if(current!==candidate) throw new Error('Unknown active version; automatic rollback refused',{cause:error});
   await verifyRollback(previous);
   assert.equal(await readActive(),candidate,'Concurrent deployment before rollback; refused');
   await activate(previous);
   assert.equal(await readActive(),previous,'Rollback not confirmed');
   await smoke(previous);
   assert.equal(await readActive(),previous,'Concurrent deployment after rollback');
   throw new Error('Candidate rejected; rollback confirmed',{cause:error});
 }
}
