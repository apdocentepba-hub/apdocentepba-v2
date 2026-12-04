// Scoped opt-out guard; only the verified active-derived candidate is accepted.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifyTrialCandidateSyntax} from './apd-commercial-stage-trial.mjs';
import {routeDispatchInventory} from './apd-worker-active-preflight.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
const pins=new Set(['5db129070e09ddddb3c19f61715a5a3d9985f65e7d01c0126534851ccf897f6a','2dad3ab2d9ddbc501b1f5a8d5ac6661cd2b64f6648ee190c6caae85e1b4a80ae']);
export function stageEmailRefreshGuard(source){
 const inputSha256=sha(source);assert.ok(pins.has(inputSha256),'Unreviewed candidate');
 const start=source.indexOf('async function runEmailAlertsSweep('),end=source.indexOf('\n__name(runEmailAlertsSweep,',start);
 assert.ok(start>=0&&end>start);
 const old=source.slice(start,end);
 const anchor='    const storedAlerts = (await loadStoredEmailAlerts(env, userId, 80)).filter(item=>apdStoredAbcOfferOpenAuditV1(item));';
 assert.ok(old.split(anchor).length===2,'Stored alerts anchor drift');
 assert.ok(old.includes('refreshResult = await refreshEmailUserOfferStateFromAbc('),'Refresh contract drift');
 const gate='    if (refreshResult?.ok !== true || refreshResult?.skipped === true) {\n      skippedAlerts += 1;\n      pushDebug({user_id:userId,stage:"abc_refresh",skipped:true,reason:"email_refresh_not_confirmed_or_disabled"});\n      continue;\n    }\n';
 const next=old.replace(anchor,gate+anchor),candidate=source.slice(0,start)+next+source.slice(end);
 assert.ok(candidate.replace(next,()=>old)===source,'Unrelated bytes changed');
 assert.ok(JSON.stringify([...routeDispatchInventory(candidate)])===JSON.stringify([...routeDispatchInventory(source)]),'Route inventory drift');
 verifyTrialCandidateSyntax(candidate);
 return {candidate,inputSha256,candidateSha256:sha(candidate),approvedForDeploy:false,sourceExported:false};
}
