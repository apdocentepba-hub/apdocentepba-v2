import assert from 'node:assert/strict';
// Offline only. Bind stored rows to the exact identity set confirmed during this refresh.
export function freshEmailRows(rows,ids){
 if(!Array.isArray(rows)||!(ids instanceof Set)||!ids.size)return [];
 const seen=new Set();
 return rows.filter(row=>{
  const id=typeof row?.offer_id==='string'?row.offer_id.trim():'';
  if(!id||!ids.has(id)||seen.has(id))return false;
  seen.add(id);return true;
 });
}
export function stageEmailFreshIdentity(source){
 const original=source,edits=[];
 const change=(name,edit)=>{
  const a=source.indexOf('async function '+name+'('),z=source.indexOf('\n__name('+name+',',a);
  assert.ok(a>=0&&z>a&&source.split('async function '+name+'(').length===2,name);
  const old=source.slice(a,z),next=edit(old);assert.notEqual(old,next);
  source=source.slice(0,a)+next+source.slice(z);edits.push({old,next});
 };
 const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'Anchor drift '+a.slice(0,80));return s.replace(a,()=>b)};
 change('refreshEmailUserOfferStateFromAbc',s=>{
  assert.ok(s.includes('Email alert state synchronization unconfirmed'),'Completeness stage required');
  let n=once(s,'  const syncResult = await syncUserOfferState(env, userId, resultados);',
   '  const freshIds = new Set();\n  for (const item of resultados) {\n    const id = String(getOfferId(item) || "").trim();\n    if (!id) throw Error("Email refresh has unverified offer identity");\n    freshIds.add(id);\n  }\n  const syncResult = await syncUserOfferState(env, userId, resultados);');
  n=once(n,'  return {\n    ok: true,\n    refreshed: true,','  if (syncResult.total_active !== freshIds.size) throw Error("Email refresh identity count mismatch");\n  const confirmation = {\n    ok: true,\n    refreshed: true,');
  return once(n,'    sync_result: syncResult\n  };','    sync_result: syncResult\n  };\n  Object.defineProperty(confirmation,"fresh_offer_ids",{value:freshIds,enumerable:false});\n  return confirmation;');
 });
 change('runEmailAlertsSweep',s=>{
  assert.ok(s.includes('refreshResult?.refreshed !== true'),'Completeness gate required');
  const options=['    const storedAlerts = await loadStoredEmailAlerts(env, userId, 80);','    const storedAlerts = (await loadStoredEmailAlerts(env, userId, 80)).filter(item=>apdStoredAbcOfferOpenAuditV1(item));'];
  const present=options.filter(a=>s.split(a).length===2);assert.equal(present.length,1,'Stored read anchor drift');
  return once(s,present[0],present[0].replace('const storedAlerts = ','const storedAlertsRaw = ')+'\n    const storedAlerts = apdFreshEmailRowsV1(storedAlertsRaw,refreshResult?.fresh_offer_ids);');
 });
 const prefix=freshEmailRows.toString().replace(/^function freshEmailRows\(/,'function apdFreshEmailRowsV1(')+'\n';
 assert.ok(!original.includes('apdFreshEmailRowsV1'),'Already staged');
 let reverse=source;for(const e of edits.reverse())reverse=reverse.replace(e.next,()=>e.old);
 assert.equal(reverse,original,'Unrelated bytes changed');
 return {candidate:prefix+source,deployable:false,unrelatedBytesPreserved:true};
}
