// Core V2 composition only. No network, no deploy, no source export.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {stageSessionAdminAudit} from './apd-session-admin-audit-stage.mjs';
import {stageChannelEntitlementAudit} from './apd-channel-entitlement-audit-stage.mjs';
import {routeDispatchInventory} from './apd-worker-active-preflight.mjs';
import {verifyTrialCandidateSyntax} from './apd-commercial-stage-trial.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
const approved=Object.freeze({
 '335a62e1ab6127cf50b38000845766c7d7d5e2c314e2e002e996e41ace146a9c':Object.freeze({
  mode:'historical_snapshot',session:'2d31e7fbab08950443b4919e12a8705610b64c4dfd2b83569fcaa29ab5a43f6f',core:'bb499ed7593c0d5450d06d65da043a624b0b11d79158ecd1a64566c9123ae106'}),
 'a8591683e867542d504c2e91243b036b3b0c886f9bb361fc23c1dd79ebf22c85':Object.freeze({
  mode:'previously_attested_active_bytes',session:'7cbdc0824d8d798a4890f7debefaf80162ac345f9e86ec16b6ee96338707ac17',core:'53207124e186821f42748701ab6fc6341d87a36c13ea5b1196ac5f9f5ebf7667'})
});
export function composeCoreV2(source){
 const sourceSha256=sha(source),pin=approved[sourceSha256];
 assert.ok(pin,'Unreviewed source fingerprint');
 let candidate=source;
 const report=[];
 for(const [name,stage,expected] of [
  ['session_admin',stageSessionAdminAudit,pin.session],
  ['expiry_email_channels',stageChannelEntitlementAudit,pin.core]
 ]){
  const inputSha256=sha(candidate),r=stage(candidate);
  assert.ok(r.unrelatedBytesPreserved===true&&r.deployable===false&&r.candidate!==candidate,'Stage contract');
  verifyTrialCandidateSyntax(r.candidate);
  const outputSha256=sha(r.candidate);
  assert.ok(outputSha256===expected,'Unreviewed output fingerprint');
  report.push({name,inputSha256,outputSha256});
  candidate=r.candidate;
 }
 const before=[...routeDispatchInventory(source)],after=[...routeDispatchInventory(candidate)];
 assert.ok(before.length>0,'Unrecognized route inventory');
 assert.ok(JSON.stringify(before)===JSON.stringify(after),'Dispatch inventory changed');
 return {candidate,sourceSha256,candidateSha256:sha(candidate),mode:pin.mode,report,recognizedRouteCount:before.length,approvedForDeploy:false,writes:0,sourceExported:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  if(process.argv.length!==3||process.argv[2]!=='--snapshot-only')throw Error('Offline snapshot only');
  const {candidate,...report}=composeCoreV2(readFileSync('worker-live/worker_hotfix.js','utf8'));
  if(report.mode!=='historical_snapshot')throw Error('Unexpected snapshot');
  console.log('APD_CORE_V2_COMPOSITION '+JSON.stringify(report));
 }catch{console.error('APD_CORE_V2_BLOCKED (sanitized)');process.exitCode=1;}
}
