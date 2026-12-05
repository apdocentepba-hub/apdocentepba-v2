import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stageEmailSourceCompleteness} from './apd-email-source-completeness-stage.mjs';
import {stageEmailFreshIdentity,freshEmailRows} from './apd-email-fresh-identity-stage.mjs';

export async function verifyFreshEmailIdentity(raw,complete,stage,filter,assert){
 const anchor='    const storedAlerts = await loadStoredEmailAlerts(env, userId, 80);';
 assert.equal(raw.split(anchor).length,2);
 const guarded=raw.replace(anchor,'    if (refreshResult?.ok !== true || refreshResult?.skipped === true) { continue; }\n'+anchor);
 const completeCandidate=complete(guarded).candidate;
 const candidate=stage(completeCandidate).candidate;
 new Function(candidate.replace(/^export \{\s*worker_hotfix_default as default\s*\};/m,""));
 const rows=[{offer_id:"D_1"},{offer_id:"D_2"},{offer_id:"D_1"},{offer_id:"D_3"},{offer_id:""},{offer_id:12},null];
 const ids=new Set(["D_1","D_2"]);
 for(const [r,i,w] of [[rows,ids,2],[rows,new Set(["D_3"]),1],[rows,undefined,0],[rows,[],0],[rows,new Set(),0],[null,ids,0],[rows,new Set(["12"]),0]])assert.equal(filter(r,i).length,w);
 assert.throws(()=>stage(guarded));
 assert.throws(()=>stage(candidate));
 const start=candidate.indexOf("async function refreshEmailUserOfferStateFromAbc("),end=candidate.indexOf("\n__name(refreshEmailUserOfferStateFromAbc,",start);
 assert.ok(start>=0&&end>start);
 const fn=candidate.slice(start,end);
 const create=({docs=[{id:"D_1"},{id:"D_2"}],active=2,validIds=true,received=docs.length}={})=>{
  let writes=0;
  const deps={
   getUserPrefs:async()=>({alertas_activas:true,alertas_email:true}),
   cargarCatalogos:async()=>({}),canonizarPreferenciasConCatalogo:p=>p,distritosPrefsAPD:()=>["Fixture"],
   fetchPublishedOffersForEmailDistrict:async()=>docs,buildSourceOfferKeyFromOferta2:d=>d.id,buildSourceOfferKeyFromOferta:d=>d.id,
   obtenerUltimaPidGuardada:async()=>null,normalizePidRows:()=>[],buildDistrictIndex:()=>({}),
   coincideOfertaConPreferenciasAPD:()=>({match:true}),evaluatePidCompatibility:()=>({}),
   buildAlertItem:d=>({source_offer_key:d.id}),getOfferId:o=>validIds?o.source_offer_key:"",
   syncUserOfferState:async()=>{writes++;return {ok:true,total_received:received,total_active:active}}
  };
  const run=new Function(...Object.keys(deps),fn+"\nreturn refreshEmailUserOfferStateFromAbc;")(...Object.values(deps));
  return {run:()=>run({},"fixture",{}),writes:()=>writes};
 };
 let f=create(),result=await f.run();
 assert.equal(f.writes(),1);assert.equal(result.fresh_offer_ids.size,2);
 assert.equal(result.fresh_offer_ids.has("D_1"),true);
 assert.equal(result.fresh_offer_ids.has("D_3"),false);
 assert.equal(JSON.stringify(result).includes("fresh_offer_ids"),false);
 f=create({validIds:false});await assert.rejects(f.run(),/unverified offer identity/);assert.equal(f.writes(),0);
 f=create({active:1});await assert.rejects(f.run(),/identity count mismatch/);
 f=create({received:1});await assert.rejects(f.run(),/synchronization unconfirmed/);
 f=create({docs:[],active:0});result=await f.run();assert.equal(result.fresh_offer_ids.size,0);
 assert.ok(candidate.includes("apdFreshEmailRowsV1(storedAlertsRaw,refreshResult?.fresh_offer_ids)"));
 return {filterCases:7,stageRejections:2,refreshScenarios:5,syntax:"PASS"};
}

test('fresh offer identity proof on historical email candidate',async()=>{
 const result=await verifyFreshEmailIdentity(readFileSync(new URL('../worker-live/worker_hotfix.js',import.meta.url),'utf8'),stageEmailSourceCompleteness,stageEmailFreshIdentity,freshEmailRows,assert);
 assert.equal(result.filterCases,7);assert.equal(result.stageRejections,2);assert.equal(result.refreshScenarios,5);
});
