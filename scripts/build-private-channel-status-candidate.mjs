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
  '    throw new Error(\"La sesi\\xF3n no coincide con el user_id enviado\");',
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
  '  if (hinted && hinted !== userId) throw new Error(\"La sesi\\xF3n no coincide con el user_id enviado\");',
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
const whatsappSignatureHelper=[
  'async function readVerifiedWhatsAppWebhookBody(request, appSecret) {',
  '  if (!String(appSecret || \"\").trim()) return { ok: false, status: 503, reason: \"signature_not_configured\" };',
  '  const signature = String(request.headers.get(\"X-Hub-Signature-256\") || \"\").trim();',
  '  if (!/^sha256=[a-f0-9]{64}$/i.test(signature)) return { ok: false, status: 401, reason: \"invalid_signature\" };',
  '  try {',
  '    const raw = await request.arrayBuffer();',
  '    const key = await crypto.subtle.importKey(\"raw\", new TextEncoder().encode(appSecret), { name: \"HMAC\", hash: \"SHA-256\" }, false, [\"sign\"]);',
  '    const digest = new Uint8Array(await crypto.subtle.sign(\"HMAC\", key, raw));',
  '    const expected = Array.from(digest, x => x.toString(16).padStart(2, \"0\")).join(\"\");',
  '    const supplied = signature.slice(7).toLowerCase();',
  '    let mismatch = expected.length ^ supplied.length;',
  '    for (let i = 0; i < expected.length; i++) mismatch |= expected.charCodeAt(i) ^ (supplied.charCodeAt(i) || 0);',
  '    if (mismatch !== 0) return { ok: false, status: 401, reason: \"invalid_signature\" };',
  '    return { ok: true, body: JSON.parse(new TextDecoder().decode(raw)) };',
  '  } catch { return { ok: false, status: 400, reason: \"invalid_body\" }; }',
  '}'
].join('\n');
const webhookVerifyName='async function handleWhatsAppWebhookVerify(request, env) {';
const webhookVerifyStart=candidate.indexOf(webhookVerifyName),webhookVerifyEnd=candidate.indexOf('\n__name(handleWhatsAppWebhookVerify,',webhookVerifyStart);
assert.ok(webhookVerifyStart>=0&&webhookVerifyEnd>webhookVerifyStart,'Missing WhatsApp webhook verify handler');
let webhookVerifyFn=candidate.slice(webhookVerifyStart,webhookVerifyEnd);
webhookVerifyFn=webhookVerifyFn.replace('env.WHATSAPP_VERIFY_TOKEN || \"apdocente_token\"','env.WHATSAPP_VERIFY_TOKEN || \"\"');
webhookVerifyFn=webhookVerifyFn.replace('  console.log(\"WA VERIFY\", {\n    path: url.pathname,\n    mode,\n    token_received: token,\n    token_expected: expectedToken,\n    has_challenge: !!challenge\n  });\n','');
if(!webhookVerifyFn.includes('if (!expectedToken)'))webhookVerifyFn=webhookVerifyFn.replace('  if (mode === \"subscribe\" && token === expectedToken) {','  if (!expectedToken) return new Response(\"Webhook verification is not configured\", { status: 503 });\n  if (mode === \"subscribe\" && token === expectedToken) {');
candidate=candidate.slice(0,webhookVerifyStart)+webhookVerifyFn+candidate.slice(webhookVerifyEnd);
const webhookName='async function handleWhatsAppWebhook(request, env) {';
const webhookStart=candidate.indexOf(webhookName),webhookEnd=candidate.indexOf('\n__name(handleWhatsAppWebhook,',webhookStart);
assert.ok(webhookStart>=0&&webhookEnd>webhookStart,'Missing WhatsApp webhook handler');
let webhookFn=candidate.slice(webhookStart,webhookEnd);
if(!webhookFn.includes('readVerifiedWhatsAppWebhookBody(request, env.WHATSAPP_APP_SECRET)')){
  const parsedBody='    const body = await request.json().catch(() => ({}));';
  assert.equal(webhookFn.split(parsedBody).length,2,'WhatsApp webhook body parse anchor missing or duplicated');
  webhookFn=webhookFn.replace(parsedBody,'    const body = verified.body;');
  webhookFn=webhookFn.replace(webhookName,webhookName+'\n  const verified = await readVerifiedWhatsAppWebhookBody(request, env.WHATSAPP_APP_SECRET);\n  if (!verified.ok) return json2({ ok: false, reason: verified.reason }, verified.status);');
}
candidate=candidate.slice(0,webhookStart)+webhookFn+candidate.slice(webhookEnd);
if(!candidate.includes('async function readVerifiedWhatsAppWebhookBody(')){
  const verifyAnchor='async function handleWhatsAppWebhookVerify(request, env) {';
  candidate=candidate.replace(verifyAnchor,whatsappSignatureHelper+'\n'+verifyAnchor);
}
const testSendName='async function handleWhatsAppTestSend(request, env) {';
const testSendStart=candidate.indexOf(testSendName),testSendEnd=candidate.indexOf('\n__name(handleWhatsAppTestSend,',testSendStart);
assert.ok(testSendStart>=0&&testSendEnd>testSendStart,'Missing WhatsApp test-send handler');
const testSendFn=candidate.slice(testSendStart,testSendEnd);
const testSendGuard=[
  '  const authUser = await getSessionUserByBearer(env, request);',
  '  if (!authUser?.id) return json({ ok: false, message: "No autenticado" }, 401);',
  '  if (!authUser.es_admin) return json({ ok: false, message: "No autorizado" }, 403);'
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
safeTestSend=safeTestSend.replace('return json({ ok: false, message: providerMessage, provider_response: data }, 400);','return json({ ok: false, message: "No se pudo enviar la prueba de WhatsApp", provider_code: data?.error?.code || null }, 400);');
safeTestSend=safeTestSend.replace('    destination,\n    template_name: templateName,\n    provider_message_id: providerMessageId,\n    provider_response: data','    destination_masked: maskPhone(destination),\n    template_name: templateName,\n    provider_message_id: providerMessageId');
candidate=candidate.slice(0,safeTestSendStart)+safeTestSend+candidate.slice(safeTestSendEnd);
const emailTestRoutes=[
  ['/test-mail','return await handleTestMail(env);'],
  ['/test-email-sweep','return await handleTestEmailSweep(env);'],
  ['/test-digest','return await handleTestDigest(request, env);']
];
for(const [routePath,dispatch] of emailTestRoutes){
  const routeAnchor='if (path === '+JSON.stringify(routePath)+' && request.method === "GET") {';
  const start=candidate.indexOf(routeAnchor),end=candidate.indexOf('\n      }',start);
  assert.ok(start>=0&&end>start,'Missing email test route '+routePath);
  const route=candidate.slice(start,end);
  const guard='        const auth = await requireAdmin(env, request);\n        if (!auth.ok) return auth.response;\n';
  if(!route.includes('await requireAdmin(env, request)')){
    assert.ok(route.includes(dispatch),'Missing dispatch for '+routePath);
    candidate=candidate.slice(0,start)+route.replace(dispatch,guard+dispatch)+candidate.slice(end);
  }
}
const duplicateDigestSweep=[
  '      if (path === "/test-digest" && request.method === "GET") {',
  '        const r = await sendPendingEmailDigests(env);',
  '        return new Response(JSON.stringify(r, null, 2), {',
  '          status: 200,',
  '          headers: { "Content-Type": "application/json; charset=utf-8" }',
  '        });',
  '      }'
].join('\n');
if(candidate.includes(duplicateDigestSweep))candidate=candidate.replace(duplicateDigestSweep,'');
else if(candidate.split('if (path === "/test-digest" && request.method === "GET") {').length!==2)
  throw new Error('Unexpected duplicate test-digest route state');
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
