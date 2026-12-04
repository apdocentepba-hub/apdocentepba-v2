import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync(new URL('../app_v2.js', import.meta.url), 'utf8');
const mobile = fs.readFileSync(new URL('../mobile_optimizations.css', import.meta.url), 'utf8');
const index = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('successful empty alert result is announced as a status', () => {
  assert.match(app, /<div class="empty-state" role="status">\s*<p>No hay alertas compatibles todavía\.<\/p>/);
});

test('empty result after schedule filtering remains an announced status', () => {
  assert.match(app, /Ninguna alerta tiene un horario verificable que encaje con tu jornada[\s\S]*?role="status"/);
});

test('alert query failure remains an alert, distinct from a successful empty result', () => {
  assert.match(app, /msg\.setAttribute\("role", "alert"\)/);
  assert.match(app, /No pudimos verificar tus alertas actuales/);
});

test('mobile alert navigation keeps 44px touch targets and visible keyboard focus', () => {
  assert.match(mobile, /\.alerta-nav\{width:44px;height:44px\}/);
  assert.match(mobile, /\.alerta-dot\{width:44px;height:44px/);
  assert.match(mobile, /\.alerta-nav:focus-visible,\.alerta-dot:focus-visible\{outline:3px/);
});

test('updated accessibility assets are cache-busted by the dashboard entry', () => {
  assert.ok(index.includes('mobile_optimizations.css?v=visual5'));
  assert.ok(index.includes('rev=20261204-plan-labels4'));
});
