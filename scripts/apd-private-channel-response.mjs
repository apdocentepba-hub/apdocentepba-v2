// Isolated response boundary. No network, provider or database operations.
export async function protectPrivateChannelResponse(response, mode='telegram-payload') {
  const headers=new Headers(response.headers);
  headers.set('Cache-Control','private, no-store');
  headers.delete('ETag');
  headers.delete('Last-Modified');
  headers.delete('Expires');
  const statusMode=mode==='telegram-status'||mode==='whatsapp-status';
  if(statusMode&&!headers.has('Access-Control-Allow-Origin'))headers.set('Access-Control-Allow-Origin','*');
  const body=await response.clone().json().catch(()=>null);
  const isObject=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  const json=(value,status=response.status,statusText=response.statusText)=>{
    headers.delete('Content-Length');
    headers.delete('Content-Encoding');
    headers.delete('Content-Range');
    headers.set('Content-Type','application/json; charset=utf-8');
    return new Response(JSON.stringify(value),{status,statusText,headers});
  };
  if(statusMode&&(!isObject(body)||(response.ok&&body.ok!==true))) {
    const status=response.status>=400&&response.status<=599?response.status:502;
    return json({ok:false,error:'channel_status_unavailable'},status,'');
  }
  if(!isObject(body)||mode==='whatsapp-status') {
    return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
  }
  const safe={...body};
  let changed=false;
  const clean=(value,announce=false)=>{
    if(!isObject(value)||(!announce&&!Object.hasOwn(value,'bot_link')))return value;
    const next={...value};delete next.bot_link;next.link_endpoint='/api/telegram/link';changed=true;return next;
  };
  const result=clean(safe,mode==='telegram-status'&&response.ok&&safe.ok===true);
  for(const field of ['state','telegram','telegram_status']) {
    if(isObject(result[field]))result[field]=clean(result[field]);
  }
  if(changed)return json(result);
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
