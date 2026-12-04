import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const worker=readFileSync(new URL('../worker-live/worker_hotfix.js',import.meta.url),'utf8');
const start=worker.indexOf('function getArgentinaDigestSlotInfo(');
const end=worker.indexOf('\n__name(getArgentinaDigestSlotInfo,',start);
assert.ok(start>=0&&end>start,'digest slot helper must exist in the reviewed Worker source');
const context=vm.createContext({Date,Intl});
vm.runInContext(worker.slice(start,end)+'\nglobalThis.getArgentinaDigestSlotInfo=getArgentinaDigestSlotInfo;',context,{timeout:1000});
const slotAt=utc=>context.getArgentinaDigestSlotInfo(utc);

test('daily digest hours map from UTC to Argentina local slots',()=>{
  for(const [utc,hour,key] of [
    ['2026-12-03T17:00:00Z',14,'2026-12-03_14'],
    ['2026-12-03T21:00:00Z',18,'2026-12-03_18'],
    ['2026-12-04T01:00:00Z',22,'2026-12-03_22']
  ]){
    const slot=slotAt(utc);
    assert.equal(slot.slot_hour,hour,utc);
    assert.equal(slot.slot_key,key,utc);
  }
});

test('UTC date rollover preserves the prior Argentina calendar date for the 22 ART slot',()=>{
  const slot=slotAt('2026-12-04T01:00:00Z');
  assert.equal(slot.slot_date,'2026-12-03');
  assert.equal(slot.slot_key,'2026-12-03_22');
});

test('continuation minutes stay within the slot hour; adjacent local hours are not slots',()=>{
  const lastMinute=slotAt('2026-12-03T17:59:59Z');
  assert.equal(lastMinute.slot_hour,14);
  assert.equal(lastMinute.slot_key,'2026-12-03_14');
  const nextHour=slotAt('2026-12-03T18:00:00Z');
  assert.equal(nextHour.slot_hour,null);
  assert.equal(nextHour.slot_key,'');
  const outside=slotAt('2026-12-04T02:00:00Z');
  assert.equal(outside.slot_hour,null);
  assert.equal(outside.slot_key,'');
});
