import test from 'node:test';
import assert from 'node:assert/strict';
import {stageChannelCatalogCutover} from './apd-channel-catalog-cutover-stage.mjs';
import {composeReconciledV2} from './compose-reconciled-v2.mjs';
import {readFileSync} from 'node:fs';

export function verifyCutover(candidate,assert){
 const now=Date.parse('2026-12-04T12:00:00Z'),uid='fixture-user';
 const get=name=>{const a=candidate.indexOf('function '+name+'('),z=candidate.indexOf('\n}',a);assert.ok(a>=0&&z>a);return candidate.slice(a,z+2)};
 const a=candidate.indexOf('function apdIsIndefiniteCompleteV1('),z=candidate.indexOf('\n }',a);
 assert.ok(a>=0&&z>a);
 const indefinite=candidate.slice(a,z+3);
 const active=()=>true;
 const base={user_id:uid,status:'ACTIVE',source:'fixture',started_at:'2026-12-01T00:00:00Z',trial_ends_at:'2026-12-18T00:00:00Z',current_period_ends_at:'2027-01-04T00:00:00Z',mercadopago_preapproval_id:null};
 const make=(code,patch={},planPatch={})=>({subscription:{...base,plan_code:code,...patch},plan:{code,feature_flags:{whatsapp:true},...planPatch}});
 const cases=[
 ['free',make('FREE',{source:'apd_free_verified'}),true,false],
 ['trial',make('TRIAL_14D'),true,true],
 ['paid',make('COMPLETO'),true,true],
 ['indefinite',make('COMPLETO',{source:'manual_complete_indefinite',trial_ends_at:null,current_period_ends_at:null}),true,true],
 ['expired trial',make('TRIAL_14D',{trial_ends_at:'2026-12-04T12:00:00Z'}),false,false],
 ['expired paid',make('COMPLETO',{current_period_ends_at:'2026-12-04T11:59:59Z'}),false,false],
 ['future trial',make('TRIAL_14D',{started_at:'2026-12-05T00:00:00Z'}),false,false],
 ['pending',make('COMPLETO',{status:'PENDING'}),false,false],
 ['foreign owner',make('COMPLETO',{user_id:'other'}),false,false],
 ['unverified',make('COMPLETO',{source:'fallback_frontend'}),false,false],
 ['legacy insigne',make('INSIGNE'),true,false],
 ['legacy flag',make('PREMIUM'),true,false],
 ['fake free',make('FREE'),false,false],
 ['plan mismatch',make('COMPLETO',{}, {code:'FREE'}),false,false],
 ['indefinite recurring',make('COMPLETO',{source:'manual_complete_indefinite',trial_ends_at:null,current_period_ends_at:null,mercadopago_preapproval_id:'fixture'}),false,false],
 ['missing',null,false,false]
 ];
 for(const name of ['apdChannelAllowedAuditV1','apdWhatsAppSweepChannelAllowedV1']){
  const gate=new Function(indefinite+'\n'+get(name)+'\nreturn '+name)();
  for(const [label,r,t,w] of cases){
   assert.equal(gate(r,uid,'telegram',active,now),t,name+': '+label+' telegram');
   assert.equal(gate(r,uid,'whatsapp',active,now),w,name+': '+label+' whatsapp');
  }
  assert.equal(gate(make('COMPLETO'),uid,'whatsapp',()=>false,now),false);
 }
 return cases.length*4+2;
}

test('two-plan policy from exact composed historical Worker',()=>{
 const result=composeReconciledV2(readFileSync('worker-live/worker_hotfix.js','utf8'));
 assert.equal(result.approvedForDeploy,false);assert.equal(result.requiresLegacyMigration,true);
 assert.equal(result.report.at(-1).name,'channel_catalog_cutover');
 assert.equal(verifyCutover(result.candidate,assert),66);
 assert.throws(()=>stageChannelCatalogCutover(result.candidate));
});
