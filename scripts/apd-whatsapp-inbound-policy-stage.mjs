// Offline candidate only: unify manual WhatsApp requests with the sweep plan gate.
import assert from 'node:assert/strict';
export function stageWhatsAppInboundPolicy(source){
 assert.equal(source.split('function apdWhatsAppSweepChannelAllowedV1(').length,2,'Shared gate must already be staged');
 const resolver='async function resolveWhatsAppEntitlement(env, userId) {';
 const webhook='async function handleWhatsAppWebhook(request, env) {';
 const replaceFunction=(src,anchor,name,patch)=>{
  assert.equal(src.split(anchor).length,2,'Ambiguous '+name);
  const a=src.indexOf(anchor),z=src.indexOf('\n__name('+name+',',a);
  assert.ok(z>a,'Missing boundary '+name);
  const old=src.slice(a,z),next=patch(old);
  assert.notEqual(old,next);
  return {candidate:src.slice(0,a)+next+src.slice(z),old,next};
 };
 const legacy='allowed: !!(flags?.whatsapp || planCode === "INSIGNE"),';
 const guard='allowed: apdWhatsAppSweepChannelAllowedV1(resolved, userId, "whatsapp", isPlanActivo),';
 const r=replaceFunction(source,resolver,'resolveWhatsAppEntitlement',old=>{
  assert.equal(old.split(legacy).length,2,'Resolver drift');
  return old.replace(legacy,guard);
 });
 const denial='"WhatsApp queda reservado para el plan Insigne.\\n\\nEn tu plan actual segu\\xEDs teniendo email y Telegram."';
 const message=JSON.stringify('WhatsApp está incluido en Completo y en la prueba vigente de 14 días. No pudimos confirmar el acceso de tu cuenta a este canal. Revisá tu plan en https://alertasapd.com.ar');
 const w=replaceFunction(r.candidate,webhook,'handleWhatsAppWebhook',old=>{
  assert.equal(old.split(denial).length,2,'Legacy denial drift');
  assert.equal(old.split('if (!entitlement?.allowed) {').length,2,'Authorization branch drift');
  return old.replace(denial,()=>message).replace('if (!entitlement?.allowed) {','if (entitlement?.allowed !== true) {');
 });
 assert.equal(w.candidate.replace(w.next,()=>w.old).replace(r.next,()=>r.old),source,'Unrelated code changed');
 return {candidate:w.candidate,deployable:false,unrelatedBytesPreserved:true};
}
