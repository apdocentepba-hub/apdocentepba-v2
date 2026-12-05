// Historical snapshot reconciliation only. No network, cloud writes, or deployment.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {verifyTrialCandidateSyntax} from './apd-commercial-stage-trial.mjs';
import {routeDispatchInventory} from './apd-worker-active-preflight.mjs';
import {stageSessionAdminAudit} from './apd-session-admin-audit-stage.mjs';
import {stageChannelEntitlementAudit} from './apd-channel-entitlement-audit-stage.mjs';
import {stageCommercialAccess} from './apd-commercial-stage-access.mjs';
import {stageTrialHelpers} from './apd-commercial-stage-trial.mjs';
import {stageCommercialEffectivePreferences} from './apd-commercial-stage-preferences.mjs';
import {stageCommercialStoredAlerts} from './apd-commercial-stage-stored-alerts.mjs';
import {stageRegistrationResponse} from './apd-core-register-redaction.mjs';
import {stageCoreLogout} from './apd-core-logout-stage.mjs';
import {stageEmailRefreshGuard} from './apd-core-email-refresh-guard.mjs';
import {stageWhatsAppSweepEntitlement} from './apd-whatsapp-sweep-entitlement-stage.mjs';
import {stageComposedWhatsAppCopy} from './apd-composed-whatsapp-copy-stage.mjs';
import {stageCommercialIndefiniteAccess} from './apd-commercial-indefinite-stage.mjs';
import {stageTelegramVerifiedAuthority} from './apd-telegram-verified-authority-stage.mjs';
import {stageEmailSourceCompleteness} from './apd-email-source-completeness-stage.mjs';
import {stageEmailFreshIdentity} from './apd-email-fresh-identity-stage.mjs';
import {stageChannelCatalogCutover} from './apd-channel-catalog-cutover-stage.mjs';
import {renderReconciledChannelEntrypoint} from './apd-reconciled-channel-entrypoint.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
const snapshot='335a62e1ab6127cf50b38000845766c7d7d5e2c314e2e002e996e41ace146a9c';
const stages=[
 ['session',stageSessionAdminAudit,'2d31e7fbab08950443b4919e12a8705610b64c4dfd2b83569fcaa29ab5a43f6f'],
 ['core',stageChannelEntitlementAudit,'bb499ed7593c0d5450d06d65da043a624b0b11d79158ecd1a64566c9123ae106'],
 ['commercial',stageCommercialAccess,'3672d364d572b4827b64e723533058a5ace544741393f69da54f755c4a72829e'],
 ['trial',stageTrialHelpers,'61ebbb14ebe19c6cd96bb9eff0e8cf294d4f6b3d369bded0d0e8b119bda4a5a8'],
 ['effective_preferences',stageCommercialEffectivePreferences,'2ce9e5f368242f844ee9e4633412345062b23d28fd9eeb7c6969dda33e37c6b5'],
 ['stored_alerts',stageCommercialStoredAlerts,'62023a8e2e655cff317d7b515ca2451fc04b53c24de50f42b2e29ba43ecefcfe'],
 ['registration',stageRegistrationResponse,'a12287de481165601139a2a417249060a9dc1379a0b90c8b2e656182a0116273'],
 ['logout',stageCoreLogout,'2dad3ab2d9ddbc501b1f5a8d5ac6661cd2b64f6648ee190c6caae85e1b4a80ae'],
 ['email_refresh_guard',stageEmailRefreshGuard,'b0f5c554af3550c08adf4e0849424867dddf9db40604ec19525f6247e69f2158'],
 ['whatsapp_sweep',stageWhatsAppSweepEntitlement,'7fd7dcb611aa582ceb7e4a5098d44ed65a69ecfc53ceb5f242ce2d02feadc825'],
 ['whatsapp_inbound_copy',stageComposedWhatsAppCopy,'02dd281f8ea3d39293b532530896e3bbee092f74042a45ccc8460ccd0edcb65a'],
 ['indefinite',stageCommercialIndefiniteAccess,'bdb4e87e9ca96255ced1b7cef700f3aa447d7416fd6dada6f757d339d83579e9'],
 ['telegram_authority',stageTelegramVerifiedAuthority,'ed5d9bdb272596067a67984f4bfe5f81ef2d1827caf29aedd28adc2a015ba4d2'],
 ['email_source_completeness',stageEmailSourceCompleteness,'48c224ddf8c0069f39ed04ecc28087bb7688b674620ffb837703bc7114ba5149'],
 ['email_fresh_identity',stageEmailFreshIdentity,'dade0479ec98ae3c1430c51c8b7c2df2a82d0c4b140cb0708cf22097a1ac2911'],
 ['channel_catalog_cutover',stageChannelCatalogCutover,'caf681c13209ddf3079b0dc2626b95fa3e81dcbbb3906cbdba875632121025f3']
];
export function composeReconciledV2(source){
 assert.equal(sha(source),snapshot,'Only exact historical snapshot is approved');
 const before=routeDispatchInventory(source),report=[];
 let candidate=source;
 for(const [name,stage,expected] of stages){
  const inputSha256=sha(candidate),r=stage(candidate);
  assert.ok(typeof r.candidate==='string'&&r.candidate!==candidate,'Stage did not change source');
  verifyTrialCandidateSyntax(r.candidate);
  const outputSha256=sha(r.candidate);
  assert.equal(outputSha256,expected,'Unreviewed stage output: '+name);
  candidate=r.candidate;report.push({name,inputSha256,outputSha256});
 }
 const after=routeDispatchInventory(candidate);
 assert.equal(before.size,45);assert.equal(after.size,46);
 assert.deepEqual(after.get('/account/logout'),['API_URL_PREFIX3:*:apdCoreLogoutV1']);
 after.delete('/account/logout');assert.deepEqual([...after],[...before]);
 return {candidate,sourceSha256:snapshot,candidateSha256:sha(candidate),report,approvedForDeploy:false,requiresLegacyMigration:true,sourceMode:'historical_snapshot',productionWrites:0};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  assert.equal(process.argv[2],'--snapshot-only');
  const {candidate,...report}=composeReconciledV2(readFileSync('worker-live/worker_hotfix.js','utf8'));
  mkdirSync('tmp/apd-reconciled-v2',{recursive:true});
  writeFileSync('tmp/apd-reconciled-v2/worker_hotfix.mjs',candidate,{mode:0o600});
  const entrypoint=renderReconciledChannelEntrypoint(candidate);
  verifyTrialCandidateSyntax(entrypoint);
  writeFileSync('tmp/apd-reconciled-v2/channel-entrypoint.mjs',entrypoint,{mode:0o600});
  writeFileSync('tmp/apd-reconciled-v2/report.json',JSON.stringify({...report,entrypoint:'tmp/apd-reconciled-v2/channel-entrypoint.mjs',wrapperIncluded:true},null,2));
  console.log('APD_RECONCILED_V2 '+JSON.stringify(report));
 }catch(e){console.error('APD_RECONCILED_V2_BLOCKED (sanitized): '+String(e?.message||'error').slice(0,200));process.exitCode=1;}
}
