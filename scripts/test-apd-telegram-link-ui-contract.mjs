import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const feature=fs.readFileSync(new URL('../telegram_feature_patch.js',import.meta.url),'utf8');
const refresh=fs.readFileSync(new URL('../telegram_live_refresh_patch.js',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const app=fs.readFileSync(new URL('../app_v2.js',import.meta.url),'utf8');

function api(){
  const window={};
  const document={readyState:'loading',addEventListener(){},getElementById(){return null},documentElement:{dataset:{}}};
  vm.runInNewContext(feature,{window,document,URL,setTimeout(){},console:{error(){}}});
  return window;
}

test('new endpoint renders a button and does not expose bot_link',()=>{
  const action=api().APD_telegramConnectionActionHtml;
  const result=action({link_endpoint:'/api/telegram/link',bot_username:'fixture_bot',bot_link:'https://evil.invalid'},'Conectar Telegram',false);
  assert.match(result,/^<button/);
  assert.doesNotMatch(result,/href=/);
  assert.equal(action({link_endpoint:'/api/telegram/link',bot_username:'',bot_link:'https://t.me/fixture_bot'},'Conectar Telegram',false),'');
});

test('temporary link must match HTTPS t.me, announced bot, one token and 300 second expiry',()=>{
  const validate=api().APD_validateTelegramLinkResponse;
  const token='A'.repeat(43);
  const good={ok:true,expires_in:300,bot_link:'https://t.me/fixture_bot?start='+token};
  assert.equal(validate(good,'fixture_bot'),good.bot_link);
  for(const bot_link of [
    'https://t.me.evil/fixture_bot?start='+token,
    'http://t.me/fixture_bot?start='+token,
    'https://t.me/other_bot?start='+token,
    good.bot_link+'&extra=1',
    'https://t.me/fixture_bot?start=legacy'
  ]) assert.throws(()=>validate({...good,bot_link},'fixture_bot'));
  assert.throws(()=>validate({...good,expires_in:301},'fixture_bot'));
});

test('legacy status without link_endpoint keeps existing bot_link behavior',()=>{
  const action=api().APD_telegramConnectionActionHtml;
  assert.match(action({bot_link:'https://t.me/fixture_bot?start=legacy'},'Conectar Telegram',false),/href="https:\/\/t\.me\/fixture_bot\?start=legacy"/);
});

test('refresh patch reuses the shared action renderer and fails closed without it',()=>{
  assert.match(refresh,/window\.APD_telegramConnectionActionHtml\(status, label, connected\)/);
  assert.match(refresh,/status\?\.link_endpoint === '\/api\/telegram\/link'/);
  assert.match(refresh,/telegramConnectionActionHtml\(status, 'Conectar Telegram', false\)/);
});

test('POST uses the authenticated helper and rejects cookies, redirects, or cache',()=>{
  assert.match(feature,/workerFetchJson\(TELEGRAM_LINK_ENDPOINT, \{ method: 'POST'/);
  assert.match(feature,/credentials: 'omit'/);
  assert.match(feature,/redirect: 'error'/);
  assert.match(feature,/cache: 'no-store'/);
  assert.match(app,/headers\["Authorization"\] = `Bearer \$\{token\}`/);
});

test('index loads both cache-busted Telegram patches',()=>{
  assert.match(html,/telegram_feature_patch\.js\?v=20261204-secure-link1/);
  assert.match(html,/telegram_live_refresh_patch\.js\?v=20261204-secure-link1/);
});
