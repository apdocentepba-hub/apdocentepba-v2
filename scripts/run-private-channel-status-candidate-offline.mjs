// Offline orchestration for the hash-pinned private channel candidate.
// This runner invokes only local Node scripts; it makes no network/service calls.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const builder = path.join(root, 'scripts/build-private-channel-status-candidate.mjs');
const unitTests = path.join(root, 'scripts/test-private-channel-status-candidate.mjs');
const sessionTests = path.join(root, 'scripts/test-private-channel-status-session-resolution.mjs');
const candidate = path.join(root, 'tmp/apd-private-channel-status-candidate/worker_hotfix.mjs');

for (const file of [builder, unitTests, sessionTests]) {
  assert.ok(fs.statSync(file).isFile(), 'Required offline candidate file is missing: ' + path.relative(root, file));
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /\\bfetch\\s*\\(/, 'Offline runner input must not call fetch(): ' + path.relative(root, file));
}

const childEnv = {};
for (const key of ['PATH', 'Path', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP']) {
  if (process.env[key]) childEnv[key] = process.env[key];
}

function runNode(args, label) {
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    env: childEnv,
    encoding: 'utf8',
    stdio: 'pipe'
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) throw result.error;
  assert.equal(result.status, 0, label + ' failed with exit code ' + result.status);
}

runNode([builder], 'Candidate build');
assert.ok(fs.statSync(candidate).isFile(), 'Candidate builder did not create its expected output');
runNode(['--check', candidate], 'Candidate syntax check');
runNode(['--test', unitTests, sessionTests], 'Offline candidate regression suite');
console.log('Offline candidate build, syntax check, and regression suite passed.');
