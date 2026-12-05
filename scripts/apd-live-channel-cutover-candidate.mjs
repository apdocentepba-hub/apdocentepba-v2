// Scoped rebase on the exact active bundle. Offline only; no provider writes.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {channelAllowedFromResolved} from './apd-channel-entitlement-audit-stage.mjs';
import {stageWhatsAppSweepEntitlement} from './apd-whatsapp-sweep-entitlement-stage.mjs';
import {stageCommercialIndefiniteAccess} from './apd-commercial-indefinite-stage.mjs';
import {stageChannelCatalogCutover} from './apd-channel-catalog-cutover-stage.mjs';
import {verifyTrialCandidateSyntax} from './apd-commercial-stage-trial.mjs';
import {commercialAccessCore as oldCore} from './apd-live-commercial-core-baseline.mjs';
import {commercialAccessCore as correctedCore} from './apd-commercial-access-core.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
export const LIVE_PIN='a8591683e867542d504c2e91243b036b3b0c886f9bb361fc23c1dd79ebf22c85';
export function prepareLiveChannelCandidate(source){
 assert.equal(hash(source),LIVE_PIN,'Live source changed');
 const original=source,edits=[];
 const within=(name,old,next)=>{
  const re=new RegExp('^async function '+name+'\\(','gm'),matches=[...source.matchAll(re)];
  assert.equal(matches.length,1,'Function inventory '+name);
  const a=matches[0].index,z=source.indexOf('\n__name('+name+',',a);
  assert.ok(z>a,'Function boundary '+name);
  const block=source.slice(a,z);
  assert.equal(block.split(old).length,2,'Anchor '+name);
  const fixed=block.replace(old,()=>next);
  source=source.slice(0,a)+fixed+source.slice(z);edits.push({block,fixed});
 };
 assert.ok(!source.includes('function apdChannelAllowedAuditV1('),'Unexpected existing gate');
 within('resolveTelegramEntitlement','allowed: true,','allowed: apdChannelAllowedAuditV1(resolved,userId,"telegram",isPlanActivo),');
 within('resolveWhatsAppEntitlement','allowed: !!(flags?.whatsapp || planCode === "INSIGNE"),','allowed: apdChannelAllowedAuditV1(resolved,userId,"whatsapp",isPlanActivo),');
 within('handleWhatsAppWebhook','"WhatsApp queda reservado para el plan Insigne.\\n\\nEn tu plan actual segu\\xEDs teniendo email y Telegram."',
 JSON.stringify('WhatsApp está incluido en Completo y en la prueba vigente de 14 días. No pudimos confirmar el acceso de tu cuenta a este canal. Revisá tu plan en https://alertasapd.com.ar'));
 let reverse=source;
 for(const e of [...edits].reverse())reverse=reverse.replace(e.fixed,()=>e.block);
 assert.equal(reverse,original,'Unrelated changes');
 source=channelAllowedFromResolved.toString().replace('function channelAllowedFromResolved(','function apdChannelAllowedAuditV1(')+'\n'+source;
 const legacyCore=oldCore.toString(),newCore=correctedCore.toString();
 assert.equal(source.split(legacyCore).length,2,'Live commercial core baseline mismatch');
 const corrected=source.replace(legacyCore,()=>newCore);
 assert.equal(corrected.replace(newCore,()=>legacyCore),source,'Commercial core replacement drift');
 const sweep=stageWhatsAppSweepEntitlement(corrected);
 const anchors=[
 ['free'," if(code==='FREE')return free('free');"],
 ['paid_trial_courtesy','  const paid=[],trial=[],courtesy=[];'],
 ['result_complete','   if(result.complete){'],
 ['courtesy_guard','  if(courtesy.length>1)'],
 ['interval_start',"  if(intervalStart(sub,now)!=='started')return false;"]
 ];
 console.log('APD_INDEFINITE_ANCHORS '+JSON.stringify(anchors.map(([name,needle])=>({name,count:sweep.candidate.split(needle).length-1}))));
 const indefinite=stageCommercialIndefiniteAccess(sweep.candidate);
 const strict=stageChannelCatalogCutover(indefinite.candidate);
 // Preserve every static route dispatch and require native parser success.
 const routes=s=>[...s.matchAll(/^\s*if \(path === [^\n]+/gm)].map(m=>m[0].trim());
 assert.deepEqual(routes(strict.candidate),routes(original),'Route dispatch drift');
 assert.deepEqual(routes(indefinite.candidate),routes(original),'Compatibility route dispatch drift');
 verifyTrialCandidateSyntax(indefinite.candidate);verifyTrialCandidateSyntax(strict.candidate);
 const compatibilityAssertions=verifyLiveChannelGates(indefinite.candidate,{strict:false});
 return {compatibilityCandidate:indefinite.candidate,strictCandidate:strict.candidate,report:{baseSha256:LIVE_PIN,compatibilitySha256:hash(indefinite.candidate),strictSha256:hash(strict.candidate),routeAnchors:routes(original).length,compatibilityAssertions,syntax:'PASS',requiresLegacyMigration:true,approvedForDeploy:false}};
}
export function verifyLiveChannelGates(candidate,{strict=true}={}){
 const now=Date.parse('2026-12-04T12:00:00Z'),id='fixture-user';
 const extract=(name,end)=>{const a=candidate.indexOf('function '+name+'('),z=candidate.indexOf(end,a);assert.ok(a>=0&&z>a);return candidate.slice(a,z+end.length);};
 const h=extract('apdIsIndefiniteCompleteV1','\n }');
 const start='2026-12-01T00:00:00Z',future='2027-01-01T00:00:00Z',past='2026-12-03T00:00:00Z';
 const make=(code,patch={})=>({plan:{code,feature_flags:{whatsapp:true}},subscription:{user_id:id,plan_code:code,status:'ACTIVE',source:'fixture',started_at:start,current_period_ends_at:future,trial_ends_at:future,mercadopago_preapproval_id:null,...patch}});
 const fixtures=[
 [make('FREE',{source:'apd_free_verified'}),true,false],
 [make('TRIAL_14D'),true,true],
 [make('COMPLETO'),true,true],
 [make('COMPLETO',{source:'manual_complete_indefinite',trial_ends_at:null,current_period_ends_at:null}),true,true],
 [make('TRIAL_14D',{trial_ends_at:past}),false,false],
 [make('COMPLETO',{status:'PENDING'}),false,false],
 [make('COMPLETO',{user_id:'other'}),false,false],
 [make('INSIGNE'),true,!strict],
 [make('PREMIUM'),true,!strict],
 [make('INSIGNE',{source:'manual_admin_grant',current_period_ends_at:null}),true,!strict],
 [make('TRIAL_14D',{trial_ends_at:new Date(now).toISOString()}),false,false],
 [make('COMPLETO',{current_period_ends_at:new Date(now).toISOString()}),false,false],
 [make('COMPLETO',{started_at:future}),false,false],
 [make('COMPLETO',{source:'manual_complete_indefinite',trial_ends_at:null,current_period_ends_at:null,mercadopago_preapproval_id:'contract-fixture'}),false,false],
 [make('FREE',{source:'fallback_frontend'}),false,false],
 [{...make('COMPLETO'),plan:{code:'FREE'}},false,false],
 [null,false,false]
 ];
 let checks=0;
 for(const n of ['apdChannelAllowedAuditV1','apdWhatsAppSweepChannelAllowedV1']){
  const fn=new Function(h+'\n'+extract(n,'\n}')+'\nreturn '+n)();
  for(const [r,t,w] of fixtures){assert.equal(fn(r,id,'telegram',()=>true,now),t);assert.equal(fn(r,id,'whatsapp',()=>true,now),w);checks+=2;}
  for(const channel of ['telegram','whatsapp']){
   assert.equal(fn(make('COMPLETO'),id,channel,()=>false,now),false);
   assert.equal(fn(make('COMPLETO'),'',channel,()=>true,now),false);
   checks+=2;
  }
 }
 return checks;
}
