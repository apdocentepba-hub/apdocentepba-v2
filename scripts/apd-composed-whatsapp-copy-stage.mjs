import assert from 'node:assert/strict';
// Only for the core-composed webhook, whose resolver already uses the verified shared policy.
export function stageComposedWhatsAppCopy(source){
 const a=source.indexOf("async function handleWhatsAppWebhook("),z=source.indexOf("\n__name(handleWhatsAppWebhook,",a);
 assert.ok(a>=0&&z>a);
 const old=source.slice(a,z),needle='"WhatsApp requiere acceso habilitado en tu plan.\\n\\nEn tu plan actual segu\\xEDs teniendo email y Telegram."';
 assert.equal(old.split(needle).length,2);
 const next=old.replace(needle,()=>JSON.stringify("WhatsApp está incluido en Completo y en la prueba vigente de 14 días. No pudimos confirmar el acceso de tu cuenta a este canal. Revisá tu plan en https://alertasapd.com.ar"));
 assert.equal(next.split("if (!entitlement?.allowed) {").length,2);
 const fixed=next.replace("if (!entitlement?.allowed) {","if (entitlement?.allowed !== true) {");
 const candidate=source.slice(0,a)+fixed+source.slice(z);
 assert.equal(candidate.replace(fixed,()=>old),source);
 return {candidate,deployable:false,unrelatedBytesPreserved:true};
}
