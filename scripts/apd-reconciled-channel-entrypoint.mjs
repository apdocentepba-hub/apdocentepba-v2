// Offline candidate entrypoint renderer: refuses any source except the reviewed exact composition.
import {createHash} from 'node:crypto';
export const RECONCILED_CHANNEL_SOURCE_SHA256='ed5d9bdb272596067a67984f4bfe5f81ef2d1827caf29aedd28adc2a015ba4d2';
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
