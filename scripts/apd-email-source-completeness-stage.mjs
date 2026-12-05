import assert from 'node:assert/strict';
// Candidate only: malformed or truncated ABC reads cannot authorize email delivery.
export function stageEmailSourceCompleteness(source){
 const original=source,edits=[];
 const change=(name,edit)=>{
  const a=source.indexOf('async function '+name+'('),z=source.indexOf('\n__name('+name+',',a);
  assert.ok(a>=0&&z>a&&source.split('async function '+name+'(').length===2,name);
  const old=source.slice(a,z),next=edit(old);
  assert.notEqual(old,next);source=source.slice(0,a)+next+source.slice(z);edits.push({old,next});
 };
 const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'Anchor drift '+a.slice(0,80));return s.replace(a,()=>b)};
 change('fetchPublishedOffersForEmailDistrict',s=>{
  let n=once(s,'    const docs = [];','    const docs = [];\n    let expectedTotal = null;\n    let complete = false;');
  n=once(n,'      const pageDocs = Array.isArray(data?.response?.docs) ? data.response.docs : [];','      const pageDocs = data?.response?.docs;\n      const numFound = data?.response?.numFound;\n      if (!Array.isArray(pageDocs) || !Number.isSafeInteger(numFound) || numFound < 0 || pageDocs.length > rowsPerPage || start > numFound || pageDocs.length !== Math.min(rowsPerPage,numFound-start)) throw Error("ABC email page incomplete");\n      if (expectedTotal !== null && numFound !== expectedTotal) throw Error("ABC email result count changed during pagination");\n      expectedTotal = numFound;');
  n=once(n,'      const numFound = Number(data?.response?.numFound ?? 0);\n      if (pageDocs.length < rowsPerPage || start + pageDocs.length >= numFound) break;','      if (start + pageDocs.length === numFound) { complete = true; break; }');
  return once(n,'    return docs;','    if (!complete) throw Error("ABC email pagination limit reached");\n    return docs;');
 });
 change('refreshEmailUserOfferStateFromAbc',s=>{
  let n=once(s,'  const allDocs = [];','  if (!Array.isArray(distritos) || !distritos.length) return {ok:true,skipped:true,reason:"email_no_verified_districts"};\n  const allDocs = [];');
  return once(n,'  return {\n    ok: true,\n    refreshed: true,','  if (syncResult?.ok !== true || syncResult.total_received !== resultados.length) throw Error("Email alert state synchronization unconfirmed");\n  return {\n    ok: true,\n    refreshed: true,');
 });
 change('runEmailAlertsSweep',s=>{
  const gate='    if (refreshResult?.ok !== true || refreshResult?.skipped === true) {';
  return once(s,gate,'    if (refreshResult?.ok !== true || refreshResult?.skipped === true || refreshResult?.refreshed !== true || refreshResult?.sync_result?.ok !== true || !Number.isSafeInteger(refreshResult?.matched) || refreshResult.matched < 0 || refreshResult.sync_result.total_received !== refreshResult.matched || !Number.isSafeInteger(refreshResult.sync_result.total_active) || refreshResult.sync_result.total_active < 0 || refreshResult.sync_result.total_active > refreshResult.matched || refreshResult.sync_result.total_active === 0) {');
 });
 let reverse=source;for(const e of edits.reverse())reverse=reverse.replace(e.next,()=>e.old);assert.equal(reverse,original);
 return {candidate:source,deployable:false,unrelatedBytesPreserved:true};
}
