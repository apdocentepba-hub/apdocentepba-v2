// Compose reviewed adapters into a single Worker module without rebundling or exporting live source.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stageTelegramVerifiedAuthority} from './apd-telegram-verified-authority-stage.mjs';
const read=name=>readFileSync(new URL('./'+name,import.meta.url),'utf8').replace(/^import [^\n]+;\n/gm,'').replace(/^export /gm,'');
export function stageLiveSecureChannelLink(source){
 assert.ok(!source.includes('const apdSecureChannelAdapterV1='),'Already staged');
 const authority=stageTelegramVerifiedAuthority(source).candidate;
 const start=authority.indexOf('function buildTelegramBotLink('),end=authority.indexOf('\n__name(buildTelegramBotLink,',start);
 assert.ok(start>=0&&end>start&&authority.split('function buildTelegramBotLink(').length===2,'Legacy link builder drift');
 const old=authority.slice(start,end);
 const retired='function buildTelegramBotLink(env,userId){return "";}';
 const base=authority.slice(0,start)+retired+authority.slice(end);
 const link=read('apd-telegram-link-candidate.mjs'),response=read('apd-private-channel-response.mjs'),adapter=read('build-apd-telegram-secure-link-candidate.mjs'),worker=read('apd-telegram-secure-link-worker-candidate.mjs');
 const marker='export {\n  worker_hotfix_default as default\n};';
 assert.equal(base.split(marker).length,2,'Worker export drift');
 const addition=[
  'const apdSecureChannelAdapterV1=(()=>{',
  'const {issueTelegramLink,consumeTelegramLink}=(()=>{',link,'return {issueTelegramLink,consumeTelegramLink};})();',
  response,adapter,
  'return (()=>{',worker,
  'return createApdTelegramSecureLinkWorkerCandidate({baseWorker:{...worker_hotfix_default,privateChannelsHardened:true}});})();',
  '})();',
  'const apdSecureWorkerV1={...worker_hotfix_default,fetch:apdSecureChannelAdapterV1.fetch,scheduled:worker_hotfix_default.scheduled.bind(worker_hotfix_default)};'
 ].join('\n');
 const replacement=addition+'\nexport {apdSecureWorkerV1 as default};';
 const candidate=base.replace(marker,()=>replacement);
 assert.equal(candidate.replace(replacement,()=>marker).replace(retired,()=>old),authority,'Unrelated changes');
 return {candidate,approvedForDeploy:false,verifiedAuthority:true,legacyLinkRetired:true};
}
