// Account-scoped persistent bell preference. No browser-supplied identity.
export function validateBellRow(row){
 if(row===null)return {enabled:false,revision:0};
 if(!row||typeof row!=='object'||typeof row.enabled!=='boolean'||!Number.isSafeInteger(row.revision)||row.revision<1||row.revision>2147483647)throw Error('Invalid stored bell preference');
 return {enabled:row.enabled,revision:row.revision};
}
export function validateBellWrite(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).sort().join(',')!=='enabled,revision'||typeof value.enabled!=='boolean'||!Number.isSafeInteger(value.revision)||value.revision<0||value.revision>=2147483647)throw Error('Invalid bell preference');
 return {enabled:value.enabled,revision:value.revision};
}
export async function scheduleBellRequest(request,deps){
 const reply=(status,body)=>({status,body});
 if(!['GET','PUT'].includes(request.method))return reply(405,{ok:false});
 try{
  const owner=await deps.authenticate(request);
  if(!owner?.id||typeof owner.id!=='string')return reply(401,{ok:false});
  if(request.method==='GET')return reply(200,{ok:true,bell:validateBellRow(await deps.read(owner.id))});
  if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))return reply(415,{ok:false});
  let next;
  try{const raw=await request.text();if(raw.length>256)return reply(413,{ok:false});next=validateBellWrite(JSON.parse(raw));}catch{return reply(400,{ok:false});}
  if(next.enabled&&!(await deps.canEnable(owner.id)))return reply(403,{ok:false,message:'Necesitás un plan habilitado y horarios guardados.'});
  const saved=await deps.compareAndSet(owner.id,next);
  if(saved===null)return reply(409,{ok:false,message:'La preferencia cambió en otro dispositivo.'});
  const confirmed=validateBellRow(saved);
  if(confirmed.revision!==next.revision+1||confirmed.enabled!==next.enabled)throw Error('Unconfirmed write');
  return reply(200,{ok:true,bell:confirmed});
 }catch{return reply(503,{ok:false,message:'No se pudo confirmar la preferencia.'});}
}
