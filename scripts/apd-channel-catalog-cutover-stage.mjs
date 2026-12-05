import assert from 'node:assert/strict';
// Candidate only. Reconcile legacy subscriptions before production cutover.
export function stageChannelCatalogCutover(source){
 const original=source,edits=[];
 const swap=(old,next)=>{
  assert.equal(source.split(old).length,2,'Channel cutover anchor drift');
  source=source.replace(old,()=>next);edits.push({old,next});
 };
 assert.ok(!source.includes('apdChannelCatalogCutoverV1'),'Already staged');
 for(const name of ['apdChannelAllowedAuditV1','apdWhatsAppSweepChannelAllowedV1']){
  const a=source.indexOf('function '+name+'('),z=source.indexOf('\n}',a);
  assert.ok(a>=0&&z>a&&source.split('function '+name+'(').length===2,name);
  const old=source.slice(a,z+2);
  assert.ok(old.includes('apdIsIndefiniteCompleteV1(sub,now)'),'Apply indefinite policy first');
  const anchor=" if(code==='FREE')";
  assert.equal(old.split(anchor).length,2);
  const legacyReturn=" return channel==='telegram'||(plan.feature_flags?.whatsapp===true||code==='INSIGNE');";
  assert.equal(old.split(legacyReturn).length,2);
  const next=old.replace(anchor," if(channel==='whatsapp'&&!['TRIAL_14D','COMPLETO'].includes(code))return false;\n"+anchor)
   .replace(legacyReturn," return channel==='telegram';");
  swap(old,next);
 }
 for(const name of ['resolveTelegramEntitlement','resolveWhatsAppEntitlement']){
  const a=source.indexOf('async function '+name+'('),z=source.indexOf('\n__name('+name+',',a);
  assert.ok(a>=0&&z>a&&source.split('async function '+name+'(').length===2,name);
  const old=source.slice(a,z);
  assert.equal(old.split('"TRIAL_7D"').length,3);
  assert.ok(old.includes('apdChannelAllowedAuditV1('),'Verified entitlement required');
  swap(old,old.replaceAll('"TRIAL_7D"','"UNKNOWN"'));
 }
 const a=source.indexOf('async function handleTelegramWebhook('),z=source.indexOf('\n__name(handleTelegramWebhook,',a);
 assert.ok(a>=0&&z>a);
 const old=source.slice(a,z);
 const needle='"Tu plan todav\\xEDa no habilita Telegram.\\n\\n\\u{1F310} https://alertasapd.com.ar"';
 assert.equal(old.split(needle).length,2);
 swap(old,old.replace(needle,()=>JSON.stringify('Telegram está incluido en Gratis, Completo y la prueba vigente de 14 días. No pudimos verificar el acceso de tu cuenta. Revisá tu sesión y vinculación desde https://alertasapd.com.ar.')));
 const wa=source.slice(source.indexOf('async function handleWhatsAppWebhook('),source.indexOf('\n__name(handleWhatsAppWebhook,'));
 assert.ok(wa.includes('WhatsApp está incluido en Completo y en la prueba vigente de 14 días.'),'WhatsApp copy must already be reconciled');
 let reverse=source;
 for(const e of [...edits].reverse())reverse=reverse.replace(e.next,()=>e.old);
 assert.equal(reverse,original,'Unrelated bytes changed');
 return {candidate:'// apdChannelCatalogCutoverV1: two-plan channel policy; not deployable.\n'+source,deployable:false,requiresLegacyMigration:true,unrelatedBytesPreserved:true};
}
