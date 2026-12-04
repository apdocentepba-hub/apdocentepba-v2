import {issueTelegramLink,consumeTelegramLink} from './apd-telegram-link-candidate.mjs';

export const TELEGRAM_LINK_CANDIDATE_ONLY=true;
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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
  return /^\/start(?:@[A-Za-z0-9_]+)?(?:\s|$)/.test(String(text||'').trim());
}

async function suppressLegacyTelegramLink(response) {
  const body=await response.clone().json().catch(()=>null);
  if(!body||typeof body!=='object'||Array.isArray(body))return response;
  let changed=false;
  const safe={...body};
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
 * Builds an isolated fetch adapter. The application wrapper must provide
 * strict session auth, the entitlement status, and an allowlisted backend RPC.
 * A consumed opaque token is translated internally to the legacy UUID command
 * only for baseWorker so the existing KV state write continues to work.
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
    throw new TypeError('Telegram candidate requires base fetch, strict session auth, entitlement, RPC, bot name and secret resolver');
  }

  return {
    fetch:async(request,env,ctx)=>{
      const url=new URL(request.url);
      if(url.pathname==='/api/telegram/status'&&request.method==='GET') {
        try { return await suppressLegacyTelegramLink(await baseFetch(request,env,ctx)); }
        catch { return responseFor({status:503,body:{ok:false,error:'status_unavailable'}}); }
      }

      if(url.pathname==='/api/telegram/link') {
        if(request.method==='OPTIONS')return new Response(null,{status:204,headers:corsHeaders()});
        if(request.method!=='POST')return responseFor({status:405,body:{ok:false,error:'method_not_allowed'}});
        try {
          const user=await authenticate(request,env);
          if(!user||!uuidPattern.test(String(user.id||''))||user.activo!==true) {
            return responseFor({status:401,body:{ok:false,error:'unauthorized'}});
          }
          const status=await getTelegramStatus(request,env,ctx);
          if(status?.status!==200) {
            return responseFor({status:503,body:{ok:false,error:'telegram_status_unavailable'}});
          }
          if(status?.body?.allowed_by_plan!==true) {
            return responseFor({status:403,body:{ok:false,error:'telegram_not_allowed_by_plan'}});
          }
          const result=await issueTelegramLink({
            request,
            authenticate:async()=>user,
            rpc:(name,args)=>{
              if(name==='apd_telegram_issue_link'&&args?.p_user_id!==user.id)throw new Error('issue_owner_mismatch');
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

      if(url.pathname==='/api/telegram/webhook'&&request.method==='POST') {
        let update;
        try { update=await request.clone().json(); }
        catch { return await baseFetch(request,env,ctx); }

        const text=update?.message?.text;
        if(isStartCommand(text)) {
          try {
            const result=await consumeTelegramLink({
              request:request.clone(),
              configuredSecret:getWebhookSecret(env),
              rpc:(name,args)=>rpc(name,args,env),
              crypto
            });
            if(result.status!==200||!result.verifiedUserId)return responseFor(result);
            const internalUpdate={
              ...update,
              message:{...update.message,text:'/start '+result.verifiedUserId}
            };
            const internalRequest=new Request(request.url,{
              method:'POST',
              headers:request.headers,
              body:JSON.stringify(internalUpdate)
            });
            return await suppressLegacyTelegramLink(await baseFetch(internalRequest,env,ctx));
          } catch {
            return responseFor({status:503,body:{ok:false,error:'telegram_link_unavailable'}});
          }
        }
      }

      return await baseFetch(request,env,ctx);
    }
  };
}
