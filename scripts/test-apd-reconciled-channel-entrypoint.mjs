import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {composeReconciledV2} from './compose-reconciled-v2.mjs';
import {renderReconciledChannelEntrypoint,RECONCILED_CHANNEL_SOURCE_SHA256} from './apd-reconciled-channel-entrypoint.mjs';
import {buildApdTelegramSecureLinkCandidate} from './build-apd-telegram-secure-link-candidate.mjs';

test('exact historical base composes through verified Telegram authority and produces wrapper entrypoint',()=>{
 const report=composeReconciledV2(readFileSync('worker-live/worker_hotfix.js','utf8'));
 assert.equal(report.report.length,16);
 assert.deepEqual(report.report.slice(-3).map(x=>x.name),['email_source_completeness','email_fresh_identity','channel_catalog_cutover']);
 assert.match(report.candidate,/apdFreshEmailRowsV1\(storedAlertsRaw,refreshResult\?\.fresh_offer_ids\)/);
 assert.match(report.candidate,/ABC email pagination limit reached/);
 assert.equal(report.candidateSha256,RECONCILED_CHANNEL_SOURCE_SHA256);
 assert.equal(report.approvedForDeploy,false);
 assert.equal(report.requiresLegacyMigration,true);
 const entry=renderReconciledChannelEntrypoint(report.candidate);
 assert.match(entry,/fetch:adapter.fetch/);
 assert.match(entry,/scheduled:baseWorker.scheduled.bind/);
 assert.throws(()=>renderReconciledChannelEntrypoint(report.candidate+'\n'),/Unverified channel base/);
});
test('authenticated preference save removes Telegram UUID link, not WhatsApp link',async()=>{
 const userId='11111111-1111-4111-8111-111111111111';
 const adapter=buildApdTelegramSecureLinkCandidate({
  baseFetch:async()=>new Response(JSON.stringify({ok:true,telegram_status:{bot_link:'https://t.me/fixture_bot?start='+userId,connected:false},whatsapp_status:{bot_link:'https://wa.me/fixture'}}),{headers:{'Content-Type':'application/json'}}),
  authenticate:async()=>({id:userId,activo:true}),rpc:async()=>{throw Error('Unexpected RPC');},getTelegramStatus:async()=>({}),botUsername:'fixture_bot',getWebhookSecret:()=> 'fixture'
 });
 const result=await adapter.fetch(new Request('https://offline.invalid/api/guardar-preferencias',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({user_id:userId})}),{},{});
 const body=await result.json();
 assert.equal(result.status,200);assert.equal(body.telegram_status.bot_link,undefined);assert.equal(body.telegram_status.link_endpoint,'/api/telegram/link');assert.equal(body.whatsapp_status.bot_link,'https://wa.me/fixture');assert.equal(result.headers.get('Cache-Control'),'private, no-store');
});
