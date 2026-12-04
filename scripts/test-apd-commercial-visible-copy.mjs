import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const safe = read('../safe_dashboard_ui_patch.js');
const schedule = read('../scripts/apd-mi-jornada-ui.mjs');
const telegram = read('../telegram_feature_patch.js');
const telegramRefresh = read('../telegram_live_refresh_patch.js');
const index = read('../index.html');
const home = read('../account_home_reference_patch.js');
const channels = read('../channel_summary_cleanup.js');
const app = read('../app_v2.js');

test('legacy plan labels are not presented as current commercial copy', () => {
  for (const source of [safe, schedule, telegram, telegramRefresh, home, channels]) {
    assert.doesNotMatch(source, /Incluido en Insigne|plan Insigne|cuenta es Insigne|guardadas.{0,20}Insigne|domicilio.{0,20}Insigne/i);
  }
  assert.match(telegram, /Completo.{0,4}acceso heredado/i);
  assert.match(telegramRefresh, /Completo.{0,4}acceso heredado/i);
  assert.doesNotMatch(app, /Próximamente WhatsApp|chusmeo/i);
  assert.doesNotMatch(home, /comparador Insigne/i);
  assert.doesNotMatch(channels, /Incluido en Insigne|if\s*\(pidHint\s*&&\s*!\/Insigne/i);
  assert.match(app, /Acceso heredado\. Los límites y canales habilitados/);
  assert.ok(app.includes('const channelCode = ["INSIGNE","INSIGNE_ANUAL","SIGNATURE","SIGNATURE_ANUAL"].includes(code) ? "COMPLETO" : code;'));
});

test('channel presentation does not grant access based on legacy plan text in the DOM', () => {
  assert.doesNotMatch(safe, /function isInsigneUser|fixInicioChannelCopy|rewriteSummaryLine/);
  assert.match(telegram, /allowed_by_plan/);
});

test('updated dashboard assets use fresh cache markers', () => {
  assert.match(index, /safe_dashboard_ui_patch\.js\?v=7/);
  assert.match(index, /telegram_feature_patch\.js\?v=20261204-secure-link2/);
  assert.match(index, /telegram_live_refresh_patch\.js\?v=20261204-secure-link2/);
  assert.match(index, /apd_comparador_panel\.mjs\?v=20261204-schedule-preferences/);
  assert.ok(index.includes('channel_summary_cleanup.js?v=20261204-commercialcopy2'));
  assert.ok(index.includes('account_home_reference_patch.js?v=20261204-copy1'));
});
