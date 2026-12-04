// Isolated frontend stage. Does not write or publish the actual web assets.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const blob=s=>createHash('sha1').update('blob '+Buffer.byteLength(s)+'\0').update(s).digest('hex');
export function stageAlertScheduleConsistency(source){
 assert.equal(blob(source),'fcba0f4146dfc0f622593e5e0c86151a3efdbc89','Unreviewed comparator asset');
 const before='import {checkScheduleOverlap,compareSelectedOfferSchedules}';
 const after='import {checkScheduleOverlap,compareSelectedOfferSchedules,schedulesEquivalent}';
 const old="checkScheduleOverlap(offer.dias_horarios||offer.horario,profile).status==='no-overlap'";
 const next="(!String(offer?.dias_horarios??'').trim()||!String(offer?.horario??'').trim()||schedulesEquivalent(offer.dias_horarios,offer.horario)===true) && checkScheduleOverlap(String(offer?.dias_horarios??'').trim()||offer?.horario,profile).status==='no-overlap'";
 assert.equal(source.split(before).length,2);assert.equal(source.split(old).length,2);
 const candidate=source.replace(before,after).replace(old,next);
 assert.equal(candidate.replace(after,before).replace(next,old),source);
 return {candidate,sha256:createHash('sha256').update(candidate).digest('hex'),approvedForDeploy:false};
}
