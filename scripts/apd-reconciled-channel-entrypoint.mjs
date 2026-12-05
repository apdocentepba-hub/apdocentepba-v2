// Offline candidate entrypoint renderer: refuses any source except the reviewed exact composition.
import {createHash} from 'node:crypto';
export const RECONCILED_CHANNEL_SOURCE_SHA256='dade0479ec98ae3c1430c51c8b7c2df2a82d0c4b140cb0708cf22097a1ac2911';
export function renderReconciledChannelEntrypoint(candidate){
 if(typeof candidate!=='string'||createHash('sha256').update(candidate).digest('hex')!==RECONCILED_CHANNEL_SOURCE_SHA256)throw Error('Unverified channel base');
 return [
  '// Candidate only; do not deploy.',
  'import baseWorker from "./worker_hotfix.mjs";',
  'import {createApdTelegramSecureLinkWorkerCandidate} from "../../scripts/apd-telegram-secure-link-worker-candidate.mjs";',
  'if(typeof baseWorker.fetch!=="function"||typeof baseWorker.scheduled!=="function")throw Error("Worker handlers unavailable");',
  'const adapter=createApdTelegramSecureLinkWorkerCandidate({baseWorker:{...baseWorker,privateChannelsHardened:true}});',
  'export default {...baseWorker,fetch:adapter.fetch,scheduled:baseWorker.scheduled.bind(baseWorker)};'
 ].join('\n')+'\n';
}
