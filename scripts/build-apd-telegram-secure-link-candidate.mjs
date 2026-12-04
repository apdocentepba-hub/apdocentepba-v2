import {issueTelegramLink,consumeTelegramLink} from './apd-telegram-link-candidate.mjs';

export const TELEGRAM_LINK_CANDIDATE_ONLY=true;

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
  if(!body||typeof body!=='object'||Array.isArray(body)||!Object.hasOwn(body,'bot_link'))return response;
  const safe={...body};
  delete safe.bot_link;
  safe.link_endpoint='/api/telegram/link';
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
 * The caller must supply an active-session authenticator and a service-role
 * RPC adapter. This factory does not contact external services by itself.
 */
export function buildApdTelegramSecureLinkCandidate({
  baseFetch,
  authenticate,
  rpc,
  botUsername,
  getWebhookSecret,
  crypto=globalThis.crypto
}) {
  if(typeof baseFetch!=='function'||typeof authenticate!=='function'||
     typeof rpc!=='function'||!botUsername||typeof getWebhookSecret!=='function') {
    throw new TypeError('Telegram candidate requires baseFetch, session auth, RPC, bot name and secret resolver');
  }

  return {
    fetch:async(request,env,ctx)=>{
      const url=new URL(request.url);
      if(url.pathname==='/api/telegram/status'&&request.method==='GET') {
        let authUser;
        try { authUser=await authenticate(request,env); }
        catch { return responseFor({status:503,body:{ok:false,error:'auth_unavailable'}}); }
        if(!authUser?.id||authUser.activo!==true)
          return responseFor({status:401,body:{ok:false,error:'unauthorized'}});
        const requestedUserId=String(url.searchParams.get('user_id')||'').trim();
        if(requestedUserId&&requestedUserId!==String(authUser.id)&&authUser.es_admin!==true)
          return responseFor({status:403,body:{ok:false,error:'forbidden'}});
        return await suppressLegacyTelegramLink(await baseFetch(request,env,ctx));
      }

      if(url.pathname==='/api/telegram/link') {
        if(request.method==='OPTIONS')return new Response(null,{status:204,headers:corsHeaders()});
        if(request.method!=='POST')return responseFor({status:405,body:{ok:false,error:'method_not_allowed'}});
        const result=await issueTelegramLink({
          request,
          authenticate:req=>authenticate(req,env),
          rpc:(name,args)=>rpc(name,args,env),
          botUsername:typeof botUsername==='function'?botUsername(env):botUsername,
          crypto
        });
        return responseFor(result);
      }

      if(url.pathname==='/api/telegram/webhook'&&request.method==='POST') {
        let update;
        try { update=await request.clone().json(); }
        catch { return await baseFetch(request,env,ctx); }

        const text=update?.message?.text;
        if(isStartCommand(text)) {
          const configuredSecret=getWebhookSecret(env);
          const result=await consumeTelegramLink({
            request,
            configuredSecret,
            rpc:(name,args)=>rpc(name,args,env),
            crypto
          });
          return responseFor(result);
        }
      }

      return await baseFetch(request,env,ctx);
    }
  };
}
