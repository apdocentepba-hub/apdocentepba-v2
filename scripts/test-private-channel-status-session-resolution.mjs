import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const candidate = fs.readFileSync(
  'tmp/apd-private-channel-status-candidate/worker_hotfix.mjs',
  'utf8'
);

function extractFunction(name) {
  const start = candidate.indexOf('async function ' + name + '(');
  const end = candidate.indexOf('\\n__name(' + name + ',', start);
  assert.ok(start >= 0 && end > start, 'Missing candidate function: ' + name);
  return candidate.slice(start, end);
}

const bearer = (() => {
  const start = candidate.indexOf('function getBearerToken(');
  const end = candidate.indexOf('\\n__name(getBearerToken,', start);
  assert.ok(start >= 0 && end > start, 'Missing candidate function: getBearerToken');
  return candidate.slice(start, end);
})();

const sessionResolver = extractFunction('getSessionUserByBearer');

function sessionHarness({ sessions = [], users = [] } = {}) {
  const queries = [];
  const scope = {
    supabaseSelect: async (_env, query) => {
      queries.push(query);
      if (query.startsWith('sessions?')) return sessions;
      if (query.startsWith('users?')) return users;
      throw new Error('Unexpected query in offline fixture');
    }
  };
  const resolve = vm.runInNewContext(
    bearer + '\\n' + sessionResolver + '\\ngetSessionUserByBearer',
    scope
  );
  return { resolve, queries };
}

function requestWithBearer(token) {
  return new Request('https://offline.invalid/api/whatsapp/test-send', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ user_id: 'fixture-target' })
  });
}

test('UUID bearer without an active session is rejected without user lookup', async () => {
  const h = sessionHarness();
  const user = await h.resolve({}, requestWithBearer('11111111-1111-4111-8111-111111111111'));
  assert.equal(user, null);
  assert.equal(h.queries.length, 1);
  assert.match(h.queries[0], /^sessions\\?/);
  assert.doesNotMatch(h.queries[0], /users\\?/);
});

test('expired session is rejected before user lookup', async () => {
  const h = sessionHarness({
    sessions: [{ token: 'expired-token', user_id: 'fixture-user', expires_at: '2000-01-01T00:00:00.000Z', activo: true }]
  });
  const user = await h.resolve({}, requestWithBearer('expired-token'));
  assert.equal(user, null);
  assert.equal(h.queries.length, 1);
});

test('session for an inactive user is rejected', async () => {
  const h = sessionHarness({
    sessions: [{ token: 'active-token', user_id: 'fixture-user', expires_at: '2999-01-01T00:00:00.000Z', activo: true }],
    users: [{ id: 'fixture-user', activo: false, es_admin: true }]
  });
  const user = await h.resolve({}, requestWithBearer('active-token'));
  assert.equal(user, null);
  assert.equal(h.queries.length, 2);
});

test('active session resolves only the associated active user', async () => {
  const expected = { id: 'fixture-user', activo: true, es_admin: true };
  const h = sessionHarness({
    sessions: [{ token: 'valid-token', user_id: expected.id, expires_at: '2999-01-01T00:00:00.000Z', activo: true }],
    users: [expected]
  });
  const user = await h.resolve({}, requestWithBearer('valid-token'));
  assert.deepEqual({ ...user }, expected);
  assert.match(h.queries[1], /id=eq\.fixture-user/);
});

test('test-send rejects a UUID bearer before reading the target or sending', async () => {
  const handler = extractFunction('handleWhatsAppTestSend');
  const calls = { users: 0, sends: 0, logs: 0 };
  const scope = {
    Request,
    Response,
    supabaseSelect: async (_env, query) => {
      if (query.startsWith('sessions?')) return [];
      throw new Error('No user/provider access expected for an invalid bearer');
    },
    obtenerUsuario: async () => { calls.users++; return { id: 'fixture-target' }; },
    json: (data, status = 200) => new Response(JSON.stringify(data), { status }),
    whatsappTestDestinations: () => ['541155555555'],
    parseWhatsAppBodyParameters: () => [],
    buildWhatsAppTemplatePayload: () => ({}),
    sendWhatsAppTemplate: async () => { calls.sends++; return { response: { ok: true }, data: {} }; },
    supabaseInsert: async () => { calls.logs++; return true; },
    maskPhone: () => '***555'
  };
  const run = vm.runInNewContext(
    bearer + '\\n' + sessionResolver + '\\n' + handler + '\\nhandleWhatsAppTestSend',
    scope
  );
  const response = await run(requestWithBearer('11111111-1111-4111-8111-111111111111'), {
    WHATSAPP_PHONE_NUMBER_ID: 'fixture',
    WHATSAPP_ACCESS_TOKEN: 'fixture',
    WHATSAPP_TEMPLATE_ALERTA: 'fixture'
  });
  assert.equal(response.status, 401);
  assert.deepEqual(calls, { users: 0, sends: 0, logs: 0 });
});
