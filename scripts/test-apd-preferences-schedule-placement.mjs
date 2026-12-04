import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source = readFileSync(new URL('../safe_dashboard_ui_patch.js', import.meta.url), 'utf8');
const helper = source.match(/  function mountSchedulePreferences\(\) \{[\s\S]*?\n  \}/);
assert.ok(helper, 'schedule placement helper must remain available');
assert.match(source, /function ensurePrefsCard\(\)[\s\S]*?mountSchedulePreferences\(\);/,
  'the preferences bootstrap must move the existing schedule host');

function node(name) {
  return {
    name,
    parentElement: null,
    children: [],
    get nextElementSibling() {
      if (!this.parentElement) return null;
      const i = this.parentElement.children.indexOf(this);
      return this.parentElement.children[i + 1] || null;
    }
  };
}
function parent(children = []) {
  const result = {
    children,
    insertBefore(item, before) {
      if (item.parentElement) {
        const previous = item.parentElement.children.indexOf(item);
        if (previous >= 0) item.parentElement.children.splice(previous, 1);
      }
      const index = this.children.indexOf(before);
      if (index < 0) throw new Error('reference node missing');
      this.children.splice(index, 0, item);
      item.parentElement = this;
      for (const child of this.children) child.parentElement = this;
    }
  };
  for (const child of children) child.parentElement = result;
  return result;
}
function harness() {
  const schedule = node('schedule');
  const accountCard = parent([schedule]);
  const form = node('form');
  const heading = node('heading');
  const editorCard = parent([heading, form]);
  const map = new Map([
    ['panel-preferencias-editor-card', editorCard],
    ['form-preferencias', form],
    ['apd-perfil-horarios', schedule]
  ]);
  const mount = new Function('byId', helper[0] + '; return mountSchedulePreferences;')(
    id => map.get(id) || null
  );
  return { mount, schedule, accountCard, editorCard, form };
}

test('moves the existing authenticated workload editor into Preferencias', () => {
  const h = harness();
  assert.equal(h.mount(), true);
  assert.equal(h.schedule.parentElement, h.editorCard);
  assert.equal(h.schedule.nextElementSibling, h.form);
  assert.equal(h.accountCard.children.length, 0);
});

test('repeated dashboard refresh keeps one schedule editor in the same position', () => {
  const h = harness();
  h.mount();
  assert.equal(h.mount(), true);
  assert.deepEqual(h.editorCard.children.map(x => x.name), ['heading', 'schedule', 'form']);
});

test('missing authenticated preference nodes fail closed without moving content', () => {
  const h = harness();
  const mount = new Function('byId', helper[0] + '; return mountSchedulePreferences;')(() => null);
  assert.equal(mount(), false);
  assert.equal(h.schedule.parentElement, h.accountCard);
});
