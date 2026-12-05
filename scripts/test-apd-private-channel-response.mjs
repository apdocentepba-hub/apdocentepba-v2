import test from 'node:test';
import assert from 'node:assert/strict';
import {protectPrivateChannelResponse as protect} from './apd-private-channel-response.mjs';
const make=(body,status=200,headers={})=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json',...headers}});
test('Telegram status advertises secure endpoint even without legacy link',async()=>{
 const r=await protect(make({ok:true,connected:false,allowed_by_plan:true}),'telegram-status');
 assert.equal(r.status,200);assert.equal((await r.json()).link_endpoint,'/api/telegram/link');assert.equal(r.headers.get('Cache-Control'),'private, no-store');
});
test('Telegram removes old links in all supported containers and invalidates stale headers',async()=>{
 const body={ok:true,bot_link:'old',state:{bot_link:'old'},telegram:{bot_link:'old'},telegram_status:{bot_link:'old'},whatsapp_status:{bot_link:'keep'}};
 const r=await protect(make(body,200,{'Content-Length':'999','Content-Encoding':'gzip','ETag':'old','Expires':'old','Last-Modified':'old'}),'telegram-status');
 const v=await r.json();for(const x of [v,v.state,v.telegram,v.telegram_status]){assert.equal(x.bot_link,undefined);assert.equal(x.link_endpoint,'/api/telegram/link');}assert.equal(v.whatsapp_status.bot_link,'keep');
 for(const h of ['Content-Length','Content-Encoding','ETag','Expires','Last-Modified'])assert.equal(r.headers.has(h),false);
});
test('WhatsApp retains links but private response is not cached',async()=>{
 const v={ok:true,bot_link:'https://wa.me/fixture',connected:true};const r=await protect(make(v,200,{'Cache-Control':'public, max-age=600','Access-Control-Allow-Origin':'https://fixture.invalid'}),'whatsapp-status');
 assert.deepEqual(await r.json(),v);assert.equal(r.headers.get('Cache-Control'),'private, no-store');assert.equal(r.headers.get('Access-Control-Allow-Origin'),'https://fixture.invalid');
});
test('Malformed or misleading successful statuses fail closed',async()=>{
 for(const r of [new Response('invalid'),make([]),make({ok:false}),make({allowed_by_plan:true}),new Response(null,{status:204})]){
  const out=await protect(r,'telegram-status');assert.equal(out.status,502);assert.deepEqual(await out.json(),{ok:false,error:'channel_status_unavailable'});assert.equal(out.headers.get('Cache-Control'),'private, no-store');
 }
});
test('Authentication errors remain errors and carry CORS/no-store',async()=>{
 const r=await protect(make({ok:false,error:'unauthorized'},401),'telegram-status');assert.equal(r.status,401);assert.equal(r.headers.get('Access-Control-Allow-Origin'),'*');assert.equal(r.headers.get('Cache-Control'),'private, no-store');assert.equal((await r.json()).link_endpoint,undefined);
 const raw=await protect(new Response('upstream unavailable',{status:503}),'whatsapp-status');assert.equal(raw.status,503);assert.deepEqual(await raw.json(),{ok:false,error:'channel_status_unavailable'});
});
test('Preference reply sanitizes Telegram only and preserves unrelated fields',async()=>{
 const r=await protect(make({ok:true,telegram_status:{bot_link:'old'},whatsapp_status:{bot_link:'keep'},preferences:{x:1}}));const v=await r.json();assert.equal(v.telegram_status.bot_link,undefined);assert.equal(v.telegram_status.link_endpoint,'/api/telegram/link');assert.equal(v.whatsapp_status.bot_link,'keep');assert.deepEqual(v.preferences,{x:1});
});
test('Non-JSON webhook response retains semantics but is not cached',async()=>{
 const r=await protect(new Response('accepted',{status:202}));assert.equal(r.status,202);assert.equal(await r.text(),'accepted');assert.equal(r.headers.get('Cache-Control'),'private, no-store');
});
