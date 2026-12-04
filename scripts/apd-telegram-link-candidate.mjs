// Backend-only isolated candidate. No direct network, no browser credentials.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
const chatPattern=/^[1-9][0-9]{0,15}$/;
const hex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
const digest=async(token,crypto)=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))));
export async function issueTelegramLink({request,authenticate,rpc,botUsername,crypto=globalThis.crypto}){
 try{
  if(request.method!=='POST')return {status:405};
  const user=await authenticate(request);
  if(!uuid.test(String(user?.id||''))||user.activo!==true)return {status:401};
  if(!/^[A-Za-z0-9_]{5,32}$/.test(botUsername||''))return {status:503};
  const token=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  if(!tokenPattern.test(token))return {status:503};
  const result=await rpc('apd_telegram_issue_link',{p_user_id:user.id,p_digest:await digest(token,crypto)});
  if(result?.ok!==true)return {status:503};
  return {status:200,body:{ok:true,bot_link:'https://t.me/'+botUsername+'?start='+token,expires_in:300},headers:{'Cache-Control':'private, no-store'}};
 }catch{return {status:503};}
}
export async function consumeTelegramLink({request,configuredSecret,rpc,crypto=globalThis.crypto}){
 try{
  if(request.method!=='POST')return {status:405};
  if(typeof configuredSecret!=='string'||!configuredSecret||request.headers.get('X-Telegram-Bot-Api-Secret-Token')!==configuredSecret)return {status:401};
  const update=await request.json();
  const msg=update?.message,chatId=String(msg?.chat?.id??''),from=String(msg?.from?.id??'');
  if(msg?.chat?.type!=='private'||msg?.from?.is_bot!==false||!chatPattern.test(chatId)||from!==chatId)return {status:400};
  const match=/^\/start ([A-Za-z0-9_-]{43})$/.exec(String(msg?.text||''));
  if(!match)return {status:400};
  const result=await rpc('apd_telegram_consume_link',{p_digest:await digest(match[1],crypto),p_chat_id:chatId});
  if(result?.ok!==true||!uuid.test(String(result.user_id||'')))return {status:403};
  return {status:200,body:{ok:true},verifiedUserId:result.user_id};
 }catch{return {status:503};}
}
