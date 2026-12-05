// Generate isolated Worker, verifying canonical production SHA-256.
// No deployment, Brevo call, email sending, Supabase changes or edits to worker-live.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const base=fs.readFileSync('worker-live/worker_hotfix.js','utf8');
const manifest=JSON.parse(fs.readFileSync('worker-live/manifest.json','utf8'));
const expected=manifest.modules?.find(m=>m.name==='worker_hotfix.js')?.sha256;
assert.ok(expected,'Missing captured worker SHA-256');
assert.equal(crypto.createHash('sha256').update(base).digest('hex'),expected,
  'Canonical Worker is not equal to captured production');
// Reconcile the known historical snapshot that already contains this endpoint.
// Never accept a partially applied or unknown snapshot as an existing candidate.
if (base.includes("async function handleMarketingPreferencesSecureV1(request, env) {")) {
  assert.equal(expected, '335a62e1ab6127cf50b38000845766c7d7d5e2c314e2e002e996e41ace146a9c', 'Existing endpoint on unreviewed snapshot');
  for (const anchor of [
  "async function handleMarketingPreferencesSecureV1(request, env) {",
  "return await handleMarketingPreferencesSecureV1(request, env);",
  "if (path === API_URL_PREFIX3 + \"/account/marketing-preferences\") {",
  "const where = \"user_marketing_preferences?user_id=eq.\" + encodeURIComponent(authUser.id)",
  "confirmation_email_sent: false"
]) {
    assert.equal(base.split(anchor).length, 2, 'Existing endpoint contract missing or ambiguous: ' + anchor);
  }
  const output = "tmp/apd-marketing-consent-candidate/worker_hotfix.mjs";
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, base, 'utf8');
  console.log('Created isolated candidate from reviewed existing endpoint; canonical bytes preserved.');
} else {
assert.ok(!base.includes('handleMarketingPreferencesSecureV1'),'Endpoint already in captured Worker');
const marker='__name(handleAccountPreferencesSecureV1, "handleAccountPreferencesSecureV1");';
const route='    if (path === API_URL_PREFIX3 + "/account/preferences") {\n      return await handleAccountPreferencesSecureV1(request, env);\n    }\n';
assert.equal(base.split(marker).length,2,'Handler insertion anchor missing/duplicated');
assert.equal(base.split(route).length,2,'Router insertion anchor missing/duplicated');
const handler="\nasync function handleMarketingPreferencesSecureV1(request, env) {\n  if (request.method !== \"GET\" && request.method !== \"POST\")\n    return json2({ ok: false, message: \"Método no permitido\" }, 405);\n  const authUser = await getSessionUserByBearer(env, request);\n  if (!authUser?.id) return json2({ ok: false, message: \"No autenticado\" }, 401);\n  const where = \"user_marketing_preferences?user_id=eq.\"+\n    encodeURIComponent(authUser.id)+\n    \"&select=user_id,status,source,provider_status,requested_at,confirmed_at,unsubscribed_at,consent_version&limit=1\";\n  let rows;\n  try {\n    rows = await supabaseSelect(env, where);\n    if (!Array.isArray(rows)) throw new Error(\"invalid_preferences_response\");\n  } catch (_) {\n    return json2({ ok: false, message: \"No se pudo verificar tu preferencia comercial\" }, 503);\n  }\n  const current=rows[0] || null;\n  if (request.method === \"GET\")\n    return json2({\n      ok: true,\n      marketing: {\n        status: current?.status || \"not_requested\",\n        provider_status: current?.provider_status || \"unknown\",\n        eligible_for_campaign: current?.status === \"subscribed\" &&\n          current?.provider_status === \"eligible\" && !!current?.confirmed_at,\n        confirmed_at: current?.confirmed_at || null\n      }\n    });\n  const contentType=String(request.headers.get(\"content-type\") || \"\");\n  if (!contentType.toLowerCase().startsWith(\"application/json\"))\n    return json2({ ok: false, message: \"Se requiere JSON\" }, 415);\n  const body=await request.json().catch(()=>null);\n  const action=body?.action;\n  if (action !== \"request_confirmation\" && action !== \"opt_out\")\n    return json2({ ok: false, message: \"Operación inválida\" }, 400);\n  const nowIso=new Date().toISOString();\n  const patch=action===\"opt_out\" ? {\n    user_id:authUser.id,\n    status:\"unsubscribed\",\n    source:\"account_unsubscribe\",\n    provider_status:\"blocked\",\n    requested_at: current?.requested_at || null,\n    confirmed_at:null,\n    unsubscribed_at:nowIso,\n    consent_version:null,\n    updated_at:nowIso\n  } : {\n    user_id:authUser.id,\n    status:\"pending_confirmation\",\n    source:\"account_request\",\n    provider_status:current?.provider_status===\"blocked\" ? \"blocked\" : \"unknown\",\n    requested_at:nowIso,\n    confirmed_at:null,\n    unsubscribed_at:current?.unsubscribed_at || null,\n    consent_version:null,\n    updated_at:nowIso\n  };\n  try {\n    const saved=await supabaseUpsertReturning(env,\n      \"user_marketing_preferences\",[patch],\"user_id\");\n    if (!Array.isArray(saved) || saved.length!==1 ||\n        String(saved[0]?.user_id)!==String(authUser.id))\n      throw new Error(\"invalid_database_write\");\n    return json2({\n      ok:true,\n      status:patch.status,\n      eligible_for_campaign:false,\n      message:action===\"opt_out\" ?\n        \"Dejaste de recibir comunicaciones promocionales de APDocente.\" :\n        \"Solicitud registrada. No se enviará publicidad sin confirmación independiente.\",\n      confirmation_email_sent:false\n    });\n  } catch (_) {\n    return json2({ok:false,message:\"No se pudo guardar tu preferencia comercial\"},503);\n  }\n}\n__name(handleMarketingPreferencesSecureV1,\"handleMarketingPreferencesSecureV1\");\n";
const inserted=base.replace(marker,marker+'\n'+handler)
  .replace(route,route+'    if (path === API_URL_PREFIX3 + "/account/marketing-preferences") {\n      return await handleMarketingPreferencesSecureV1(request, env);\n    }\n');
const output='tmp/apd-marketing-consent-candidate/worker_hotfix.mjs';
fs.mkdirSync(path.dirname(output),{recursive:true});
fs.writeFileSync(output,inserted,'utf8');
console.log('Generated isolated marketing Worker candidate; no production changes or sends.');

}
