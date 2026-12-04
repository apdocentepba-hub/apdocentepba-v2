import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {composeCoreV2} from './apd-core-v2-composition.mjs';
import {routeDispatchInventory} from './apd-worker-active-preflight.mjs';
const source=readFileSync(new URL('../worker-live/worker_hotfix.js',import.meta.url),'utf8');
test('V2 core uses exactly two previously tested stages, no career or schedule additions',()=>{
 const a=composeCoreV2(source),b=composeCoreV2(source);
 assert.equal(a.candidate,b.candidate);
 assert.equal(a.mode,'historical_snapshot');
 assert.deepEqual(a.report.map(x=>x.name),['session_admin','expiry_email_channels']);
 assert.equal(a.candidateSha256,'bb499ed7593c0d5450d06d65da043a624b0b11d79158ecd1a64566c9123ae106');
 assert.equal(a.report[0].outputSha256,a.report[1].inputSha256);
 assert.deepEqual([...routeDispatchInventory(a.candidate)],[...routeDispatchInventory(source)]);
 assert.equal(a.candidate.includes('function handleAccountCareerSecureV1('),source.includes('function handleAccountCareerSecureV1('));
 assert.equal(a.approvedForDeploy,false);
 assert.equal(a.writes,0);
 assert.equal(a.sourceExported,false);
});
test('reject unknown bytes and already staged candidate',()=>{
 assert.throws(()=>composeCoreV2(source+'\n'),/Unreviewed source fingerprint/);
 assert.throws(()=>composeCoreV2(composeCoreV2(source).candidate),/Unreviewed source fingerprint/);
});
