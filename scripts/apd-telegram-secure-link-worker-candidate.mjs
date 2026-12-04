import {buildApdTelegramSecureLinkCandidate} from './build-apd-telegram-secure-link-candidate.mjs';

export const TELEGRAM_SECURE_LINK_WORKER_CANDIDATE_ONLY=true;

const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const digestPattern=/^[0-9a-f]{64}$/;
const chatPattern=/^[1-9][0-9]{0,15}$/;
const rpcAllowlist=new Set(['apd_telegram_issue_link','apd_telegram_consume_link']);

function parseBearer(request) {
  const value=String(request.headers.get('Authorization')||'');
  const match=/^Bearer ([^\s]+)$/.exec(value);
  return match?.[1]||'';
}

function supabaseRestUrl(env,path,query={}) {
  const base=String(env?.SUPABASE_URL||'').trim().replace(/\/+$/,'');
  if(!base||!/^https:\/\//i.test(base))throw new Error('backend_not_configured');
  const url=new URL(base+'/rest/v1/'+path);
  for(const [key,value] of Object.entries(query))url.searchParams.set(key,String(value));
  return url;
}

async function backendJson(fetchImpl,env,path,{method='GET',query={},body}={}) {
  const key=String(env?.SUPABASE_SERVICE_ROLE_KEY||'').trim();
  if(!key)throw new Error('backend_not_configured');
  const headers={
    apikey:key,
    Authorization:'Bearer '+key,
    Accept:'application/json'
  };
  const init={method,headers,redirect:'error'};
  if(typeof body!=='undefined') {
    headers['Content-Type']='application/json';
    init.body=JSON.stringify(body);
  }
  if(typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function') {
    init.signal=AbortSignal.timeout(10000);
  }
  const response=await fetchImpl(supabaseRestUrl(env,path,query),init);
  if(!response.ok)throw new Error('backend_request_failed');
  return await response.json();
}

async function authenticateActiveSession(request,env,fetchImpl) {
  const token=parseBearer(request);
  if(!token)return null;
  const sessions=await backendJson(fetchImpl,env,'sessions',{
    query:{
      token:'eq.'+token,
      activo:'eq.true',
      select:'token,user_id,expires_at,activo',
      limit:'1'
    }
  });
  const session=Array.isArray(sessions)?sessions[0]:null;
  if(!session||session.token!==token||session.activo!==true||!uuidPattern.test(String(session.user_id||'')))return null;
  const expiresAt=Date.parse(String(session.expires_at||''));
  if(!Number.isFinite(expiresAt)||expiresAt<=Date.now())return null;

  const users=await backendJson(fetchImpl,env,'users',{
    query:{id:'eq.'+session.user_id,select:'id,activo',limit:'1'}
  });
  const user=Array.isArray(users)?users[0]:null;
  if(!user||user.id!==session.user_id||user.activo!==true)return null;
  return {id:user.id,activo:true};
}

async function callAllowedTelegramRpc(fetchImpl,env,name,args) {
  if(!rpcAllowlist.has(name)||!args||typeof args!=='object'||Array.isArray(args)) {
    throw new Error('rpc_not_allowed');
  }
  const keys=Object.keys(args).sort();
  if(name==='apd_telegram_issue_link') {
    if(keys.join(',')!=='p_digest,p_user_id'||
       !uuidPattern.test(String(args.p_user_id||''))||
       !digestPattern.test(String(args.p_digest||'')))throw new Error('rpc_arguments_invalid');
  } else if(name==='apd_telegram_consume_link') {
    if(keys.join(',')!=='p_chat_id,p_digest'||
       !chatPattern.test(String(args.p_chat_id||''))||
       !digestPattern.test(String(args.p_digest||'')))throw new Error('rpc_arguments_invalid');
  }
  const result=await backendJson(fetchImpl,env,'rpc/'+name,{method:'POST',body:args});
  if(!result||typeof result!=='object'||typeof result.ok!=='boolean')throw new Error('rpc_response_invalid');
  return result;
}

function statusJson(status,error) {
  return new Response(JSON.stringify({ok:false,error}),{
    status,
    headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store'}
  });
}

function sameUserId(a,b) {
  return uuidPattern.test(String(a||''))&&uuidPattern.test(String(b||''))&&
    String(a).toLowerCase()===String(b).toLowerCase();
}

function makeTelegramStatusReader(baseFetch) {
  return async(request,env,ctx)=>{
    const headers=new Headers();
    const authorization=request.headers.get('Authorization');
    if(authorization)headers.set('Authorization',authorization);
    const statusRequest=new Request(new URL('/api/telegram/status',request.url),{method:'GET',headers});
    const response=await baseFetch(statusRequest,env,ctx);
    const body=await response.clone().json().catch(()=>null);
    return {status:response.status,body};
  };
}

/**
 * Separate candidate Worker wrapper. It authenticates public issuance with
 * active sessions, uses only the two Telegram RPCs, and delegates the trusted
 * UUID start to the candidate base Worker after atomic token consumption.
 */
export function createApdTelegramSecureLinkWorkerCandidate({
  baseWorker,
  fetchImpl=globalThis.fetch
}={}) {
  if(!baseWorker||typeof baseWorker.fetch!=='function'||
     baseWorker.privateChannelsHardened!==true||typeof fetchImpl!=='function') {
    throw new TypeError('Telegram candidate wrapper requires an explicitly injected hardened baseWorker and fetch');
  }

  const rawBaseFetch=baseWorker.fetch.bind(baseWorker);
  const baseFetch=async(request,env,ctx)=>{
    const url=new URL(request.url);
    if(url.pathname==='/api/telegram/status'&&request.method==='GET') {
      let user;
      try { user=await authenticateActiveSession(request,env,fetchImpl); }
      catch { return statusJson(503,'status_unavailable'); }
      if(!user)return statusJson(401,'unauthorized');
      const requestedUserId=url.searchParams.get('user_id');
      if(requestedUserId&&!sameUserId(requestedUserId,user.id))return statusJson(403,'forbidden');
      let response;
      try { response=await rawBaseFetch(request,env,ctx); }
      catch { return statusJson(503,'status_unavailable'); }
      const body=await response.clone().json().catch(()=>null);
      const responseUserId=body?.user_id||body?.state?.user_id;
      if(responseUserId&&!sameUserId(responseUserId,user.id))return statusJson(403,'forbidden');
      return response;
    }
    return await rawBaseFetch(request,env,ctx);
  };

  return buildApdTelegramSecureLinkCandidate({
    baseFetch,
    authenticate:(request,env)=>authenticateActiveSession(request,env,fetchImpl),
    rpc:(name,args,env)=>callAllowedTelegramRpc(fetchImpl,env,name,args),
    getTelegramStatus:(request,env,ctx)=>makeTelegramStatusReader(baseFetch)(request,env,ctx),
    botUsername:env=>env?.TELEGRAM_BOT_USERNAME,
    getWebhookSecret:env=>env?.TELEGRAM_WEBHOOK_SECRET
  });
}
