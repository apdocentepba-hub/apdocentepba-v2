import {issueTelegramLink,consumeTelegramLink} from './apd-telegram-link-candidate.mjs';

export const TELEGRAM_LINK_CANDIDATE_ONLY=true;
const secureUuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin':'*',
    'Access-Control-Allow-Methods':'POST, OPTIONS',
    'Access-Control-Allow-Headers':'Authorization, Content-Type, X-Telegram-Bot-Api-Secret-Token'
  };
}

function responseFor(result) {
  const headers={
    ...corsHeaders(),
    'Content-Type':'application/json; charset=utf-8',
    'Cache-Control':result?.headers?.['Cache-Control']||'no-store',
    ...result?.headers
  };
  return new Response(JSON.stringify(result?.body||{ok:false}),{status:result?.status||503,headers});
}

function isStartCommand(text) {
  return /^\/start/i.test(String(text||'').trim());
}

async function authenticateStatusRequest(request,env,url,authenticate,userHint=null) {
  let authUser;
  try { authUser=await authenticate(request,env); }
  catch { return {response:responseFor({status:503,body:{ok:false,error:'auth_unavailable'}})}; }
  if(!authUser?.id||authUser.activo!==true)
    return {response:responseFor({status:401,body:{ok:false,error:'unauthorized'}})};
  const requestedUserId=String((userHint??url.searchParams.get('user_id'))||'').trim();
  if(requestedUserId&&requestedUserId!==String(authUser.id)&&authUser.es_admin!==true)
    return {response:responseFor({status:403,body:{ok:false,error:'forbidden'}})};
  return {user:authUser};
}

async function verifyWhatsAppSignature(request,appSecret,crypto) {
  if(typeof appSecret!=='string'||!appSecret.trim())return {ok:false,status:503,reason:'signature_not_configured'};
  const signature=String(request.headers.get('X-Hub-Signature-256')||'').trim();
  if(!/^sha256=[a-f0-9]{64}$/i.test(signature))return {ok:false,status:401,reason:'invalid_signature'};
  try {
    const raw=await request.clone().arrayBuffer();
    const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(appSecret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
    const digest=new Uint8Array(await crypto.subtle.sign('HMAC',key,raw));
    const expected=Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('');
    const supplied=signature.slice(7).toLowerCase();
    let mismatch=expected.length^supplied.length;
    for(let i=0;i<expected.length;i++)mismatch|=expected.charCodeAt(i)^(supplied.charCodeAt(i)||0);
    if(mismatch!==0)return {ok:false,status:401,reason:'invalid_signature'};
    return {ok:true};
  } catch { return {ok:false,status:503,reason:'signature_verification_unavailable'}; }
}

async function suppressLegacyTelegramLink(response) {
  const body=await response.clone().json().catch(()=>null);
  if(!body||typeof body!=='object'||Array.isArray(body))return response;
  const safe={...body};
  let changed=false;
  if(Object.hasOwn(safe,'bot_link')) {
    delete safe.bot_link;
    safe.link_endpoint='/api/telegram/link';
    changed=true;
  }
  if(safe.state&&typeof safe.state==='object'&&Object.hasOwn(safe.state,'bot_link')) {
    safe.state={...safe.state};
    delete safe.state.bot_link;
    safe.state.link_endpoint='/api/telegram/link';
    changed=true;
  }
  if(safe.telegram&&typeof safe.telegram==='object'&&Object.hasOwn(safe.telegram,'bot_link')) {
    safe.telegram={...safe.telegram};delete safe.telegram.bot_link;safe.telegram.link_endpoint='/api/telegram/link';changed=true;
  }
  // Actual legacy save response is telegram_status, not telegram. Preserve WhatsApp links.
  if(safe.telegram_status&&typeof safe.telegram_status==='object'&&Object.hasOwn(safe.telegram_status,'bot_link')) {
    safe.telegram_status={...safe.telegram_status};delete safe.telegram_status.bot_link;safe.telegram_status.link_endpoint='/api/telegram/link';changed=true;
  }
  if(!changed)return response;
  const headers=new Headers(response.headers);
  headers.set('Cache-Control','private, no-store');
  return new Response(JSON.stringify(safe),{
    status:response.status,
    statusText:response.statusText,
    headers
  });
}

/**
 * Builds an isolated fetch adapter for a proposed Telegram integration.
 * The caller must supply an active-session authenticator, a plan-status reader,
 * and a service-role RPC adapter. This factory does not contact external services by itself.
 */
export function buildApdTelegramSecureLinkCandidate({
  baseFetch,
  authenticate,
  rpc,
  getTelegramStatus,
  botUsername,
  getWebhookSecret,
  crypto=globalThis.crypto
}) {
  if(typeof baseFetch!=='function'||typeof authenticate!=='function'||
     typeof rpc!=='function'||typeof getTelegramStatus!=='function'||
     !botUsername||typeof getWebhookSecret!=='function') {
    throw new TypeError('Telegram candidate requires baseFetch, session auth, plan status, RPC, bot name and secret resolver');
  }

  return {
    fetch:async(request,env,ctx)=>{
      const url=new URL(request.url);
      if((url.pathname==='/api/telegram/status'||url.pathname==='/api/whatsapp/status')&&request.method==='GET') {
        const auth=await authenticateStatusRequest(request,env,url,authenticate);
        if(auth.response)return auth.response;
        const baseResponse=await baseFetch(request,env,ctx);
        return url.pathname==='/api/telegram/status'?await suppressLegacyTelegramLink(baseResponse):baseResponse;
      }

      if(url.pathname==='/api/telegram/link') {
        if(request.method==='OPTIONS')return new Response(null,{status:204,headers:corsHeaders()});
        if(request.method!=='POST')return responseFor({status:405,body:{ok:false,error:'method_not_allowed'}});
        const auth=await authenticateStatusRequest(request,env,url,authenticate);
        if(auth.response)return auth.response;
        let status;
        try { status=await getTelegramStatus(request,env,ctx); }
        catch { return responseFor({status:503,body:{ok:false,error:'telegram_status_unavailable'}}); }
        if(status?.status!==200)
          return responseFor({status:503,body:{ok:false,error:'telegram_status_unavailable'}});
        if(status?.body?.allowed_by_plan!==true)
          return responseFor({status:403,body:{ok:false,error:'telegram_not_allowed_by_plan'}});
        try {
          const result=await issueTelegramLink({
            request,
            authenticate:async()=>auth.user,
            rpc:(name,args)=>{
              if(name==='apd_telegram_issue_link'&&args?.p_user_id!==auth.user.id)
                throw new Error('issue_owner_mismatch');
              return rpc(name,args,env);
            },
            botUsername:typeof botUsername==='function'?botUsername(env):botUsername,
            crypto
          });
          return responseFor(result);
        } catch {
          return responseFor({status:503,body:{ok:false,error:'telegram_link_unavailable'}});
        }
      }

      if(url.pathname==='/api/guardar-preferencias'&&request.method==='POST') {
        let payload;
        try { payload=await request.clone().json(); }
        catch { return responseFor({status:400,body:{ok:false,error:'invalid_body'}}); }
        const auth=await authenticateStatusRequest(request,env,url,authenticate,payload?.user_id);
        if(auth.response)return auth.response;
        return await suppressLegacyTelegramLink(await baseFetch(request,env,ctx));
      }

      if(url.pathname==='/api/telegram/webhook'&&request.method==='POST') {
        const configuredSecret=getWebhookSecret(env);
        if(typeof configuredSecret!=='string'||!configuredSecret.trim())return responseFor({status:503,body:{ok:false,error:'telegram_webhook_not_configured'}});
        if(request.headers.get('X-Telegram-Bot-Api-Secret-Token')!==configuredSecret)return responseFor({status:401,body:{ok:false,error:'unauthorized'}});
        let update;
        try { update=await request.clone().json(); }
        catch { return responseFor({status:400,body:{ok:false,error:'invalid_body'}}); }

        const msg=update?.message;
        const chatId=String(msg?.chat?.id??'');
        if(msg?.chat?.type!=='private'||msg?.from?.is_bot!==false||!/^[1-9][0-9]{0,15}$/.test(chatId)||String(msg?.from?.id??'')!==chatId)return responseFor({status:400,body:{ok:false,error:'invalid_chat'}});
        const text=msg?.text;
        if(isStartCommand(text)) {
          // All start-like text, including legacy parser variants, is handled here.
          let result;
          try {
            result=await consumeTelegramLink({
              request:request.clone(),
              configuredSecret,
              rpc:(name,args)=>rpc(name,args,env),
              crypto
            });
          } catch {
            return responseFor({status:503,body:{ok:false,error:'telegram_link_unavailable'}});
          }
          if(result.status!==200||!secureUuidPattern.test(String(result.verifiedUserId||'')))
            return responseFor(result);
          const internalUpdate={
            ...update,
            message:{...update.message,text:'/start '+result.verifiedUserId}
          };
          const internalHeaders=new Headers(request.headers);
          internalHeaders.delete('Content-Length');
          internalHeaders.delete('Content-Encoding');
          const internalRequest=new Request(request.url,{
            method:'POST',
            headers:internalHeaders,
            body:JSON.stringify(internalUpdate)
          });
          return await suppressLegacyTelegramLink(await baseFetch(internalRequest,env,ctx));
        }
      }

      if(url.pathname==='/api/whatsapp/webhook'&&request.method==='GET') {
        const expected=String(env?.WHATSAPP_VERIFY_TOKEN||'').trim();
        if(!expected)return responseFor({status:503,body:{ok:false,error:'verification_not_configured'}});
        if(url.searchParams.get('hub.mode')!=='subscribe'||url.searchParams.get('hub.verify_token')!==expected)
          return responseFor({status:403,body:{ok:false,error:'forbidden'}});
        return new Response(url.searchParams.get('hub.challenge')||'',{status:200,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
      }

      if(url.pathname==='/api/whatsapp/webhook'&&request.method==='POST') {
        const verified=await verifyWhatsAppSignature(request,env?.WHATSAPP_APP_SECRET,crypto);
        if(!verified.ok)return responseFor({status:verified.status,body:{ok:false,error:verified.reason}});
        return await baseFetch(request,env,ctx);
      }

      return await baseFetch(request,env,ctx);
    }
  };
}
