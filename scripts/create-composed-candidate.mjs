// Offline candidate composer. The source and each transformation are hash-pinned.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {composeCoreV2} from './apd-core-v2-composition.mjs';
import {stageCommercialAccess} from './apd-commercial-stage-access.mjs';
import {stageTrialHelpers} from './apd-commercial-stage-trial.mjs';
const base=readFileSync('worker-live/worker_hotfix.js','utf8');
let candidate=composeCoreV2(base).candidate;
candidate=stageCommercialAccess(candidate).candidate;
candidate=stageTrialHelpers(candidate).candidate;
const out='tmp/apd-core-runtime-candidate/worker_hotfix.mjs';
mkdirSync(dirname(out),{recursive:true});writeFileSync(out,candidate,'utf8');
console.log('commercial account candidate staged',candidate.length);
