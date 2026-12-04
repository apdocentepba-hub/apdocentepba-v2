// Candidate-only stage, applied AFTER pinned core/commercial composition.
import assert from 'node:assert/strict';
export function stageCommercialIndefiniteAccess(source){
 const original=source, edits=[];
 const swap=(old,next)=>{assert.equal(source.split(old).length,2,'Indefinite policy anchor drift');source=source.replace(old,()=>next);edits.push({old,next});};
 assert.ok(!source.includes('apdIsIndefiniteCompleteV1'),'Already staged');
 // Standalone helper injected globally because the plan policy lives inside an IIFE.
 const helper=`function apdIsIndefiniteCompleteV1(s,now){
  const start=typeof s?.started_at==="string"&&/^\\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:\\d\\d(?:\\.\\d+)?(?:Z|[+-]\\d\\d:\\d\\d)$/.test(s.started_at)?Date.parse(s.started_at):NaN;
  return !!s?.user_id&&s.plan_code==="COMPLETO"&&String(s.status||"").trim().toUpperCase()==="ACTIVE"&&s.source==="manual_complete_indefinite"&&s.current_period_ends_at===null&&s.trial_ends_at===null&&s.mercadopago_preapproval_id===null&&Number.isFinite(now)&&Number.isFinite(start)&&start<=now;
 }
 `;
 swap(" if(code==='FREE')return free('free');"," if(code==='FREE')return free('free');\n if(apdIsIndefiniteCompleteV1(subscription,now))return {...complete('manual_indefinite',null),indefinite:true,price_ars:0};\n if(subscription.source==='manual_complete_indefinite')return unavailable('invalid_indefinite_grant');");
 swap('  const paid=[],trial=[],courtesy=[];','  const paid=[],trial=[],courtesy=[],indefinite=[];');
 swap('   if(result.complete){','   if(result.indefinite===true){indefinite.push(row);continue;}\n   if(result.complete){');
 swap('  if(courtesy.length>1)','  if(indefinite.length>1)throw Error("Duplicate indefinite grant");\n  if(indefinite.length===1){\n   if(rows.some(r=>r.mercadopago_preapproval_id&&!["CANCELLED","CANCELED","REJECTED","EXPIRED","INACTIVE"].includes(norm(r.status))))throw Error("Existing recurring contract requires review");\n   return indefinite[0];\n  }\n  if(courtesy.length>1)');
 swap("  if(intervalStart(sub,now)!=='started')return false;","  if(apdIsIndefiniteCompleteV1(sub,now))return true;\n  if(intervalStart(sub,now)!=='started')return false;");
 // Both generated gate names are supported; any present gate is patched independently.
 let gates=0;
 for(const name of ['apdChannelAllowedAuditV1','apdWhatsAppSweepChannelAllowedV1']){
  const anchor='function '+name+'(';
  if(!source.includes(anchor))continue;
  assert.equal(source.split(anchor).length,2);
  const a=source.indexOf(anchor),z=source.indexOf('\n}',a);
  assert.ok(z>a);
  const old=source.slice(a,z+2),needle=" if(code==='COMPLETO'||code==='TRIAL_14D'){";
  assert.equal(old.split(needle).length,2,'Channel gate drift');
  swap(old,old.replace(needle," if(apdIsIndefiniteCompleteV1(sub,now))return active(resolved)===true;\n"+needle));
  gates++;
 }
 assert.ok(gates>0,'No verified channel gate');
 let reverse=source;
 for(const e of [...edits].reverse())reverse=reverse.replace(e.next,()=>e.old);
 assert.equal(reverse,original,'Unrelated bytes changed');
 return {candidate:helper+'\n'+source,deployable:false,unrelatedBytesPreserved:true,gates};
}
