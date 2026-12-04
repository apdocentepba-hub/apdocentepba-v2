// Authenticated channel status hardening candidate. No direct production changes.
// Preserve live-worker canonical capture and refuse stale/corrupted baselines.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';

const source='worker-live/worker_hotfix.js';
const base=fs.readFileSync(source,'utf8');
const manifest=JSON.parse(fs.readFileSync('worker-live/manifest.json','utf8'));
const captured=manifest.modules.find(m=>m.name==='worker_hotfix.js')?.sha256;
assert.ok(captured,'Missing canonical module hash');
assert.equal(crypto.createHash('sha256').update(base).digest('hex'),captured,
  'Source does not match live deployment snapshot');

const startNames=[
  'async function handleTelegramStatus(request, env) {',
  'async function handleWhatsAppStatus(request, env) {'
];
const oldAuth=[
  '  const authUser = await getSessionUserByBearer(env, request);',
  '  const requestedUserId = String(url.searchParams.get("user_id") || "").trim();',
  '  let user = authUser;',
  '  if (!user && requestedUserId) user = await obtenerUsuario(env, requestedUserId);',
  '  if (!user?.id) {',
  '    return json2({ ok: false, error: "No autenticado" }, 401);',
  '  }',
  '  if (authUser?.id && requestedUserId && requestedUserId !== authUser.id && !authUser.es_admin) {',
  '    return json2({ ok: false, error: "No autorizado" }, 403);',
  '  }'
].join('\n');

const currentAuth=[
  '  const authUser = await getSessionUserByBearer(env, request);',
  '  const requestedUserId = String(url.searchParams.get("user_id") || "").trim();',
  '  // Private messaging status must never be authorized using a supplied user_id.',
  '  // The server-issued Bearer session is mandatory for every status read.',
  '  const user = authUser;',
  '  if (!user?.id) {',
  '    return json2({ ok: false, error: "No autenticado" }, 401);',
  '  }',
  '  if (authUser?.id && requestedUserId && requestedUserId !== authUser.id && !authUser.es_admin) {',
  '    return json2({ ok: false, error: "No autorizado" }, 403);',
  '  }'
].join('\n');
const newAuth=[
  '  const authUser = await getSessionUserByBearer(env, request);',
  '  // Never use a client-provided user_id as proof of authentication.',
  '  if (!authUser?.id) return json2({ ok: false, error: "No autenticado" }, 401);',
  '  const requestedUserId = String(url.searchParams.get("user_id") || "").trim();',
  '  if (requestedUserId && requestedUserId !== authUser.id && !authUser.es_admin)',
  '    return json2({ ok: false, error: "No autorizado" }, 403);',
  '  const user = requestedUserId && requestedUserId !== authUser.id',
  '    ? await obtenerUsuario(env, requestedUserId)',
  '    : authUser;',
  '  if (!user?.id) return json2({ ok: false, error: "Usuario no encontrado" }, 404);'
].join('\n');
let candidate=base;
for (const name of startNames) {
  const start=candidate.indexOf(name);
  assert.ok(start>=0,'Missing '+name);
  const end=candidate.indexOf('\n__name(',start);
  assert.ok(end>start,'Missing handler end '+name);
  const fn=candidate.slice(start,end);
  const legacyCount=fn.split(oldAuth).length-1;
  const currentCount=fn.split(currentAuth).length-1;
  const desiredCount=fn.split(newAuth).length-1;
  if(legacyCount===1&&currentCount===0&&desiredCount===0){
    candidate=candidate.slice(0,start)+fn.replace(oldAuth,newAuth)+candidate.slice(end);
  }else if(currentCount===1&&legacyCount===0&&desiredCount===0){
    candidate=candidate.slice(0,start)+fn.replace(currentAuth,newAuth)+candidate.slice(end);
  }else if(legacyCount===0&&currentCount===0&&desiredCount===1){
    // The intended authenticated admin/self-service policy is already present.
  }else{
    throw new Error('Unrecognized channel auth state: '+name);
  }
}
// Replace client-supplied identities in the adjacent profile/listado APIs with validated sessions.
const pdAuthName='function pdGetAuthedUserId(request, body = null, url = null) {';
const pdAuthStart=candidate.indexOf(pdAuthName),pdAuthEnd=candidate.indexOf('\n__name(pdGetAuthedUserId,',pdAuthStart);
assert.ok(pdAuthStart>=0&&pdAuthEnd>pdAuthStart,'Missing profile/listado identity helper');
const pdAuthFn=candidate.slice(pdAuthStart,pdAuthEnd);
const legacyPdAuth=[
  'function pdGetAuthedUserId(request, body = null, url = null) {',
  '  const bearer = pdGetBearerToken(request);',
  '  const hinted = String(body?.user_id || url?.searchParams?.get(\"user_id\") || \"\").trim();',
  '  if (bearer && hinted && bearer !== hinted) {',
  '    throw new Error(\"La sesi\\\\xF3n no coincide con el user_id enviado\");',
  '  }',
  '  return bearer || hinted;',
  '}'
].join('\n');
const securePdAuth=[
  'async function pdGetAuthedUserId(request, env, body = null, url = null) {',
  '  const authUser = await getSessionUserByBearer(env, request);',
  '  const userId = String(authUser?.id || \"\").trim();',
  '  if (!userId) return \"\";',
  '  const hinted = String(body?.user_id || url?.searchParams?.get(\"user_id\") || \"\").trim();',
  '  if (hinted && hinted !== userId) throw new Error(\"La sesi\\\\xF3n no coincide con el user_id enviado\");',
  '  return userId;',
  '}'
].join('\n');
if(pdAuthFn===legacyPdAuth){
  candidate=candidate.slice(0,pdAuthStart)+securePdAuth+candidate.slice(pdAuthEnd);
}else if(pdAuthFn!==securePdAuth){
  throw new Error('Unrecognized profile/listado identity helper');
}
const callsitePairs=[
  ['pdGetAuthedUserId(request, null, url)','await pdGetAuthedUserId(request, env, null, url)',3],
  ['pdGetAuthedUserId(request, body, null)','await pdGetAuthedUserId(request, env, body, null)',6]
];
for(const [oldCall,newCall,expected] of callsitePairs){
  const count=candidate.split(oldCall).length-1;
  if(count===expected)candidate=candidate.split(oldCall).join(newCall);
  else if(candidate.split(newCall).length-1!==expected)throw new Error('Unexpected identity callsite count');
}

const testSendName='async function handleWhatsAppTestSend(request, env) {';
const testSendStart=candidate.indexOf(testSendName),testSendEnd=candidate.indexOf('\n__name(handleWhatsAppTestSend,',testSendStart);
assert.ok(testSendStart>=0&&testSendEnd>testSendStart,'Missing WhatsApp test-send handler');
const testSendFn=candidate.slice(testSendStart,testSendEnd);
const testSendGuard=[
  '  const authUser = await getSessionUserByBearer(env, request);',
  '  if (!authUser?.id) return json({ ok: false, message: \"No autenticado\" }, 401);',
  '  if (!authUser.es_admin) return json({ ok: false, message: \"No autorizado\" }, 403);'
].join('\n');
if(testSendFn.includes(testSendGuard)){
  // Already restricted to authenticated administrators.
}else{
  const bodyAnchor='  const body = await request.json().catch(() => ({}));';
  assert.equal(testSendFn.split(bodyAnchor).length,2,'WhatsApp test-send auth anchor missing or duplicated');
  candidate=candidate.slice(0,testSendStart)+testSendFn.replace(bodyAnchor,testSendGuard+'\n'+bodyAnchor)+candidate.slice(testSendEnd);
}
const safeTestSendStart=candidate.indexOf(testSendName),safeTestSendEnd=candidate.indexOf('\n__name(handleWhatsAppTestSend,',safeTestSendStart);
let safeTestSend=candidate.slice(safeTestSendStart,safeTestSendEnd);
safeTestSend=safeTestSend.replace('return json({ ok: false, message: providerMessage, provider_response: data }, 400);','return json({ ok: false, message: \"No se pudo enviar la prueba de WhatsApp\", provider_code: data?.error?.code || null }, 400);');
safeTestSend=safeTestSend.replace('    destination,\n    template_name: templateName,\n    provider_message_id: providerMessageId,\n    provider_response: data','    destination_masked: maskPhone(destination),\\n    template_name: templateName,\\n    provider_message_id: providerMessageId');
candidate=candidate.slice(0,safeTestSendStart)+safeTestSend+candidate.slice(safeTestSendEnd);

const sweepName='async function runWhatsAppAlertsSweep(env, options = {}) {';
const start=candidate.indexOf(sweepName),end=candidate.indexOf('\n__name(',start);
assert.ok(start>=0&&end>start,'Missing WhatsApp sweep');
const original=[
  '      if (!String(user?.celular || "").trim()) {',
  '        skippedCount++;',
  '        continue;',
  '      }'
].join('\n');
const check=[
  '      // Check paid entitlement before creating or transmitting any alert.',
  '      // Fail closed when subscription lookup is unavailable.',
  '      const resolvedPlanForWhatsApp = await resolverPlanUsuario(env, userId).catch(() => null);',
  '      if (!resolvedPlanForWhatsApp || !isPlanActivo(resolvedPlanForWhatsApp)) {',
  '        skippedCount++;',
  '        continue;',
  '      }',
  original
].join('\n');
const fn=candidate.slice(start,end);
const entitlementGuard='const resolvedPlanForWhatsApp = await resolverPlanUsuario(env, userId).catch(() => null);';
if(fn.split(original).length===2){
  candidate=candidate.slice(0,start)+fn.replace(original,check)+candidate.slice(end);
}else if(fn.includes(entitlementGuard)&&fn.includes('!isPlanActivo(resolvedPlanForWhatsApp)')){
  // Fail-closed subscription lookup is already in this sweep.
}else{
  throw new Error('Missing or ambiguous WhatsApp entitlement guard');
}
// Publish an innocuous version marker so the release can reliably detect
// propagation of this exact code across Cloudflare edges before finalizing.
const publicVersionAnchor='        version: HOTFIX_VERSION,\n        worker_version: env.WORKER_URL || "ancient-wildflower-cd37"';
const versionStamp='        version: HOTFIX_VERSION,\n        channel_status_security_revision: "channel-authz-v1",\n        worker_version: env.WORKER_URL || "ancient-wildflower-cd37"';
if(candidate.split(publicVersionAnchor).length===2){
  candidate=candidate.replace(publicVersionAnchor,versionStamp);
}else if(candidate.split(versionStamp).length!==2){
  throw new Error('Public version marker anchor changed');
}
const output='tmp/apd-private-channel-status-candidate/worker_hotfix.mjs';
fs.mkdirSync(path.dirname(output),{recursive:true});
fs.writeFileSync(output,candidate);
console.log('Built isolated channel security candidate. No accounts, notifications, or production worker changed.');
