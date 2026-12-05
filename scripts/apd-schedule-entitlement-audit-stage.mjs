import assert from 'node:assert/strict';
// Match only the reviewed legacy schedule handler; unknown deployed variants must stop.
export function apdScheduleAllowedAuditV1(resolved,id,active,now){
 const norm=v=>String(v??'').trim().toUpperCase();
 const sub=resolved?.subscription,code=norm(sub?.plan_code),plan=norm(resolved?.plan?.code);
 if(active!==true||!sub||!['ACTIVE','AUTHORIZED','APPROVED'].includes(norm(sub.status)))return false;
 if(['COMPLETO','TRIAL_14D'].includes(code)){
  if(sub.source==='manual_complete_indefinite'){
   const start=sub.started_at;
   return code==='COMPLETO'&&!!id&&sub.user_id===id&&plan===code&&norm(sub.status)==='ACTIVE'&&
    sub.current_period_ends_at===null&&sub.trial_ends_at===null&&sub.mercadopago_preapproval_id===null&&Number.isFinite(now)&&typeof start==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(start)&&Number.isFinite(Date.parse(start))&&Date.parse(start)<=now;
  }
  const end=code==='TRIAL_14D'?sub.trial_ends_at:sub.current_period_ends_at;
  const start=Date.parse(sub.started_at),expiry=Date.parse(end);
  return sub.user_id===id&&norm(sub.source)!==''&&norm(sub.source)!=='FALLBACK_FRONTEND'&&plan===code&&typeof sub.started_at==='string'&&typeof end==='string'&&Number.isFinite(now)&&Number.isFinite(start)&&Number.isFinite(expiry)&&start<=now&&now<expiry;
 }
 const legacy=['INSIGNE','INSIGNE_ANUAL','SIGNATURE','SIGNATURE_ANUAL'];
 return legacy.includes(code)&&(!plan||legacy.includes(plan))&&norm(sub.source)!=='FALLBACK_FRONTEND'&&(sub.user_id==null||sub.user_id===id);
}
export function stageScheduleEntitlementAudit(source){
 const markers=[...source.matchAll(/^async function handleAccountScheduleSecureV1\(request,\s*env\)\s*\{/gm)];
 assert.equal(markers.length,1,'Unknown schedule handler');
 const marker=markers[0][0];
 const route='if (path === API_URL_PREFIX3 + "/account/schedule") {';
 const old="return isPlanActivo(resolved)&&['INSIGNE','INSIGNE_ANUAL','SIGNATURE','SIGNATURE_ANUAL'].includes(String(resolved?.subscription?.plan_code||'').toUpperCase())&&['ACTIVE','AUTHORIZED','APPROVED'].includes(String(resolved?.subscription?.status||'').toUpperCase());";
 const replacement='return apdScheduleAllowedAuditV1(resolved,id,isPlanActivo(resolved),Date.now());';
 assert.ok(!source.includes('apdScheduleAllowedAuditV1'),'Already staged');
 assert.equal(source.split(marker).length,2,'Unknown schedule handler');
 assert.equal(source.split(route).length,2,'Unknown schedule route');
 const start=source.indexOf(marker),stop=source.indexOf('\n}',start);
 assert.ok(stop>start,'Unknown schedule boundary');
 const fn=source.slice(start,stop);
 // Match the precise commercial extension emitted by stageCommercialTools; no arbitrary broadening.
 const commercial=/return\s+\(isPlanActivo\(resolved\)\s*&&\s*\[\s*["']INSIGNE["']\s*,\s*["']INSIGNE_ANUAL["']\s*,\s*["']SIGNATURE["']\s*,\s*["']SIGNATURE_ANUAL["']\s*\]\.includes\(String\(resolved\?\.subscription\?\.plan_code\s*\|\|\s*["']["']\)\.toUpperCase\(\)\)\s*&&\s*\[\s*["']ACTIVE["']\s*,\s*["']AUTHORIZED["']\s*,\s*["']APPROVED["']\s*\]\.includes\(String\(resolved\?\.subscription\?\.status\s*\|\|\s*["']["']\)\.toUpperCase\(\)\)\s*\|\|\s*apdCommercialNewToolsV1\(resolved\)\);/g;
 const matches=[...fn.matchAll(commercial)];
 const reviewed=fn.includes(old)?old:(matches.length===1?matches[0][0]:null);
 assert.ok(reviewed&&source.split(reviewed).length===2,'Unknown schedule entitlement');
 const prefix=apdScheduleAllowedAuditV1.toString()+'\n';
 const legacyMessage='Disponible con Insigne activo',newMessage='Disponible con Completo o la prueba vigente de 14 días';
 const count=source.split(legacyMessage).length-1;
 assert.ok(count<=1,'Legacy schedule copy drift');
 const entitlement=source.replace(reviewed,replacement);
 const candidate=prefix+(count?entitlement.replace(legacyMessage,newMessage):entitlement);
 const reverse=candidate.slice(prefix.length).replace(replacement,reviewed);
 assert.equal(count?reverse.replace(newMessage,legacyMessage):reverse,source);
 return {candidate,unrelatedBytesPreserved:true,deployable:false};
}
