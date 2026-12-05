// Execute the actual composed module in memory with synthetic identities and no real network.
import assert from 'node:assert/strict';
export async function verifyLiveSecureChannelBoundary(candidate){
 const marker='export {apdSecureWorkerV1 as default};';
 assert.equal(candidate.split(marker).length,2,'Secure export missing');
 const user='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
 const chat='987654',secret='fixture-only-webhook-secret';
 const base='https://fixture.invalid',env={SUPABASE_URL:base,SUPABASE_SERVICE_ROLE_KEY:'fixture-key',TELEGRAM_WEBHOOK_SECRET:secret};
 let reads=0,blocked=0,linked=true,checks=0;
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async(input,init)=>{
  const req=new Request(input,init),url=new URL(req.url);
  if(url.origin!==base||req.method!=='GET'){blocked++;throw Error('Unexpected network or write');}
  reads++;
  const table=url.pathname.split('/').at(-1);
  let rows=[];
  if(table==='sessions'&&url.searchParams.get('token')==='eq.fixture-session')rows=[{token:'fixture-session',user_id:user,activo:true,expires_at:'2099-01-01T00:00:00Z'}];
  else if(table==='users'&&url.searchParams.get('id')==='eq.'+user)rows=[{id:user,activo:true}];
  else if(table==='apd_telegram_verified_links'&&linked&&(url.searchParams.get('user_id')==='eq.'+user||url.searchParams.get('chat_id')==='eq.'+chat))rows=[{user_id:user,chat_id:chat,verified_at:'2026-12-01T00:00:00Z'}];
  return new Response(JSON.stringify(rows),{headers:{'Content-Type':'application/json'}});
 };
 try{
  const {worker,link,lookup,save,legacy}=new Function('"use strict";\n'+candidate.replace(marker,'return {worker:apdSecureWorkerV1,link:getTelegramState,lookup:getTelegramUserIdByChat,save:saveTelegramState,legacy:buildTelegramBotLink};'))();
  const req=(path,method='GET',headers={},body)=>new Request('https://worker.fixture.invalid'+path,{method,headers,...(body?{body:JSON.stringify(body)}:{})});
  const run=(path,method,headers,body,override=env)=>worker.fetch(req(path,method,headers,body),override,{waitUntil(){throw Error('Unexpected background task');}});
  const status=async(expected,...args)=>{const r=await run(...args);assert.equal(r.status,expected);checks++;};
  await status(401,'/api/telegram/link','POST');
  await status(401,'/api/telegram/status');
  await status(401,'/api/whatsapp/status');
  await status(401,'/api/guardar-preferencias','POST',{'Content-Type':'application/json'},{user_id:user});
  const auth={Authorization:'Bearer fixture-session'};
  await status(403,'/api/telegram/status?user_id='+other,'GET',auth);
  await status(403,'/api/whatsapp/status?user_id='+other,'GET',auth);
  await status(403,'/api/telegram/link?user_id='+other,'POST',auth);
  const body={message:{chat:{id:+chat,type:'private'},from:{id:+chat,is_bot:false},text:'/start '+user}};
  await status(401,'/api/telegram/webhook','POST',{'X-Telegram-Bot-Api-Secret-Token':'incorrect'},body);
  await status(400,'/api/telegram/webhook','POST',{'X-Telegram-Bot-Api-Secret-Token':secret},body);
  await status(503,'/api/telegram/webhook','POST',{},body,{...env,TELEGRAM_WEBHOOK_SECRET:''});
  await status(503,'/api/whatsapp/webhook','POST',{}, {entry:[]});
  assert.equal((await link(env,user)).chat_id,chat);checks++;
  assert.equal(await lookup(env,chat),user);checks++;
  assert.equal(await link(env,other),null);checks++;
  await assert.rejects(()=>save(env,user,{connected:true,chat_id:'123456'}));checks++;
  assert.equal(legacy(env,user),'');checks++;
  linked=false;
  assert.equal(await lookup(env,chat),'');checks++;
  await assert.rejects(()=>save(env,user,{connected:true,chat_id:chat}));checks++;
  assert.equal(blocked,0);checks++;
  return {checks,reads,providerCalls:blocked};
 }finally{globalThis.fetch=originalFetch;}
}
