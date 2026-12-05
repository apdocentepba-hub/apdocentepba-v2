// Candidate only. SQL verified-link table is authoritative; KV is metadata only.
import assert from 'node:assert/strict';
export function stageTelegramVerifiedAuthority(source){
 const original=source,edits=[];
 assert.ok(!source.includes('apdVerifiedTelegramLinkV1'),'Already staged');
 const helper=`async function apdVerifiedTelegramLinkV1(env,field,value){
  if(field!=="user_id"&&field!=="chat_id")throw Error("Invalid Telegram lookup");
  const raw=String(value??"").trim();
  if(field==="user_id"?!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(raw):! / returnplaceholder /.test(raw))return null;
  const key=field==="user_id"?raw.toLowerCase():raw;
  const rows=await supabaseSelect(env,"apd_telegram_verified_links?"+field+"=eq."+encodeURIComponent(key)+"&select=user_id,chat_id,verified_at&limit=2");
  if(!Array.isArray(rows)||rows.length>1)throw Error("Unverified Telegram link");
  if(!rows.length)return null;
  const row=rows[0];
  if(!row||typeof row.user_id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(row.user_id)||typeof row.chat_id!=="string"||!/^[1-9][0-9]{0,15}$/.test(row.chat_id)||!Number.isFinite(Date.parse(row.verified_at))||(field==="user_id"?row.user_id.toLowerCase()!==key:row.chat_id!==key))throw Error("Unverified Telegram link");
  return {user_id:row.user_id.toLowerCase(),chat_id:row.chat_id,verified_at:row.verified_at};
 }
 `.replace('! / returnplaceholder /.test(raw)','!/^[1-9][0-9]{0,15}$/.test(raw)');
 const within=(name,change)=>{
  const start=source.indexOf("async function "+name+"("),end=source.indexOf("\n__name("+name+",",start);
  assert.ok(start>=0&&end>start&&source.split("async function "+name+"(").length===2,"Unknown function "+name);
  const old=source.slice(start,end),next=change(old);
  assert.notEqual(old,next);source=source.slice(0,start)+next+source.slice(end);edits.push({old,next});
 };
 const once=(s,a,b)=>{assert.equal(s.split(a).length,2,"Unexpected anchor");return s.replace(a,()=>b);};
 within('getTelegramState',old=>{
  assert.ok(old.includes('kv.get(telegramStateKey(userId))'));
  return `async function getTelegramState(env,userId){
   const link=await apdVerifiedTelegramLinkV1(env,"user_id",userId);
   if(!link)return null;
   const kv=getChannelStateStore(env);
   let metadata={};
   if(kv){try{const cached=JSON.parse(await kv.get(telegramStateKey(userId))||"null");if(cached?.user_id?.toLowerCase()===link.user_id&&cached?.chat_id===link.chat_id)metadata=cached;}catch{}}
   return {...metadata,user_id:link.user_id,chat_id:link.chat_id,connected:true,connected_at:link.verified_at};
  }`;
 });
 within('getTelegramUserIdByChat',old=>{
  assert.ok(old.includes('kv.get(telegramChatStateKey(chatId))'));
  return `async function getTelegramUserIdByChat(env,chatId){
   const link=await apdVerifiedTelegramLinkV1(env,"chat_id",chatId);
   return link?.user_id||"";
  }`;
 });
 within('saveTelegramState',old=>{
  assert.ok(old.includes('kv.put(telegramChatStateKey(next.chat_id), next.user_id)'));
  return `async function saveTelegramState(env,userId,patch){
   const current=await getTelegramState(env,userId);
   if(!current){
    if(patch?.connected===true||patch?.chat_id)throw Error("Telegram chat is not verified");
    return {user_id:String(userId||"").toLowerCase(),connected:false,chat_id:"",alerts_requested:patch?.alerts_requested===true,alerts_enabled:false};
   }
   if(patch?.chat_id&&String(patch.chat_id)!==current.chat_id)throw Error("Telegram chat mismatch");
   const next={...current,...patch,user_id:current.user_id,chat_id:current.chat_id,connected:true,connected_at:current.connected_at,updated_at:new Date().toISOString()};
   const kv=getChannelStateStore(env);
   if(kv)await kv.put(telegramStateKey(userId),JSON.stringify(next)).catch(()=>null);
   return next;
  }`;
 });
 within('handleTelegramWebhook',old=>{
  let next=once(old,'const chatType = String(message?.chat?.type || "private").trim();','const chatType = String(message?.chat?.type || "").trim();');
  next=once(next,'if (!chatId || chatType && chatType !== "private") {','if (!/^[1-9][0-9]{0,15}$/.test(chatId) || chatType !== "private" || message?.from?.is_bot !== false || String(message?.from?.id ?? "") !== chatId) {');
  next=once(next,'const entitlement2 = await resolveTelegramEntitlement(env, userId);','const verifiedOwner = await getTelegramUserIdByChat(env, chatId);\n    if (!verifiedOwner || verifiedOwner !== userId.toLowerCase()) return json2({ok:false,error:"telegram_link_not_verified"},403);\n    const entitlement2 = await resolveTelegramEntitlement(env, verifiedOwner);\n    if (entitlement2?.allowed !== true) return json2({ok:false,error:"telegram_not_allowed_by_plan"},403);');
  next=once(next,'if (!user?.id) {','if (!user?.id || String(user.id).toLowerCase() !== linkedUserId) {');
  next=once(next,'if (user.activo === false) {','if (user.activo !== true) {');
  next=once(next,'if (!entitlement?.allowed) {','if (entitlement?.allowed !== true) {');
  return next;
 });
 // The old bearer-secret helper allowed an unconfigured secret. Guard this exact owner too.
 const a=source.indexOf('function requireTelegramWebhookSecret('),z=source.indexOf('\n__name(requireTelegramWebhookSecret,',a);
 assert.ok(a>=0&&z>a);
 const old=source.slice(a,z),next=once(old,'if (!configured) return;','if (!configured) { const err = new Error("Telegram webhook not configured"); err.status = 503; throw err; }');
 source=source.slice(0,a)+next+source.slice(z);edits.push({old,next});
 let reversed=source;for(const e of [...edits].reverse())reversed=reversed.replace(e.next,()=>e.old);
 assert.equal(reversed,original,'Unrelated bytes changed');
 return {candidate:helper+'\n'+source,deployable:false,unrelatedBytesPreserved:true};
}
