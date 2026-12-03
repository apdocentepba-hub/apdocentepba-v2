// Dry-run staging receipt only. Never uploads, deploys, exposes a preview, or prints binding values.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {RELEASE,activeVersion,verifyVersion,verifyBindings,verifyCrons} from './verify-active-worker-20261202.mjs';
import {buildAuthHardening} from './build-v2-auth-hardening-candidate.mjs';
const expected='6beef5dff9fbcda5769b2c533431d1780381b796492028540b396e36e04c231a';
export async function prepareStagingReceipt(read){
 const before=activeVersion(await read('deployments'));
 assert.equal(before,RELEASE.current.id,'Unexpected production baseline');
 const [current,previous,crons]=await Promise.all([read('version',before),read('version',RELEASE.previous.id),read('schedules')]);
 const meta=verifyVersion(current,RELEASE.current,RELEASE.bindingCount);
 verifyVersion(previous,RELEASE.previous,RELEASE.bindingCount);
 verifyBindings(previous,current);
 verifyCrons(crons,RELEASE.crons);
 const candidate=buildAuthHardening(Buffer.from(current.modules[0].content_base64,'base64'));
 assert.ok(createHash('sha256').update(candidate).digest('hex')===expected,'Candidate fingerprint changed');
 assert.equal(activeVersion(await read('deployments')),before,'Concurrent production change');
 return {baseline:before,rollback:before,module:meta.module,candidateSha256:expected,candidateBytes:candidate.length,bindings:meta.bindings,crons:RELEASE.crons.length,traffic:100,uploaded:false,readyForPromotion:false,permanentBackupVerified:false};
}
