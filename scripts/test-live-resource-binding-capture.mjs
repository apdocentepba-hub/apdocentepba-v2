import assert from 'node:assert/strict';
import fs from 'node:fs';

const workflow = fs.readFileSync(new URL('../.github/workflows/smoke-live-worker-contracts.yml', import.meta.url), 'utf8');

assert.match(
  workflow,
  /namespace_id/,
  'live capture must preserve the public KV namespace identifier needed for reproducible binding configuration'
);
assert.match(
  workflow,
  /EMAIL_SWEEP_STATE/,
  'live capture must explicitly validate the EMAIL_SWEEP_STATE KV binding'
);
assert.match(
  workflow,
  /kv_namespace/,
  'live capture must distinguish KV namespace bindings from scalar vars and secrets'
);
assert.doesNotMatch(
  workflow,
  /secret_text[^\n]*(text|value)|(?:text|value)[^\n]*secret_text/i,
  'capture must never serialize secret values'
);

// The current-production audit is deliberately read-only. This guards against
// turning a metadata refresh into a version upload or traffic-changing release.
const metadataAudit = fs.readFileSync(
  new URL('../.github/workflows/apd-live-worker-metadata-only-20261128.yml', import.meta.url),
  'utf8'
);
assert.match(metadataAudit, /pull_request:/, 'metadata audit must be PR-scoped');
assert.match(metadataAudit, /contents:\s*read/, 'metadata audit must have read-only repository permissions');
assert.match(metadataAudit, /method:\s*'GET'/, 'Cloudflare calls must be GET-only');
assert.doesNotMatch(metadataAudit, /method:\s*'POST'|wrangler\s+(?:deploy|versions\s+upload)|versions\/deployments/i,
  'metadata audit must not write versions or change traffic');
assert.match(metadataAudit, /cloudflare_writes:\s*0/, 'audit report must explicitly attest zero Cloudflare writes');
assert.match(metadataAudit, /secret_values_printed:\s*false/, 'audit report must not print secret values');

console.log('live resource binding capture contract: OK');
