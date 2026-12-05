import {validateExactModuleClocks,confirmedExactModuleClocks} from './apd-exact-module-clocks.mjs';
export async function exactClockRequest(request,deps){
 const reply=(status,body)=>({status,body});
 if(!['GET','PUT'].includes(request.method))return reply(405,{ok:false});
 try{
  const owner=await deps.authenticate(request);
  if(!owner?.id)return reply(401,{ok:false});
  const row=await deps.read(owner.id);
  if(!row)return reply(request.method==='GET'?200:409,request.method==='GET'?{ok:true,modules:[],revision:0,clocks:[]}:{ok:false,message:'Guardá primero la carga horaria.'});
  if(!Number.isSafeInteger(row.revision)||row.revision<1||row.revision>2147483647)throw Error('Invalid revision');
  validateExactModuleClocks(row.modules,[]);
  if(request.method==='GET')return reply(200,{ok:true,modules:row.modules,revision:row.revision,clocks:confirmedExactModuleClocks(row)});
  if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))return reply(415,{ok:false});
  let next;
  try{
   const raw=await request.text();if(raw.length>8192)return reply(413,{ok:false});
   const parsed=JSON.parse(raw);
   if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)||Object.keys(parsed).sort().join(',')!=='clocks,revision'||!Number.isSafeInteger(parsed.revision)||parsed.revision<1||parsed.revision>=2147483647)throw Error('Invalid payload');
   if(parsed.revision!==row.revision)return reply(409,{ok:false,message:'La carga horaria cambió. Recuperala antes de guardar.'});
   next=validateExactModuleClocks(row.modules,parsed.clocks);
  }catch{return reply(400,{ok:false,message:'Revisá los horarios exactos.'});}
  if(next.length&&await deps.entitled(owner.id)!==true)return reply(403,{ok:false});
  const saved=await deps.compareAndSet(owner.id,row.revision,next);
  if(!saved)return reply(409,{ok:false,message:'La carga horaria cambió.'});
  if(saved.revision!==row.revision+1||saved.clock_revision!==saved.revision||JSON.stringify(saved.modules)!==JSON.stringify(row.modules)||JSON.stringify(confirmedExactModuleClocks(saved))!==JSON.stringify(next))throw Error('Unconfirmed write');
  return reply(200,{ok:true,modules:saved.modules,revision:saved.revision,clocks:next});
 }catch{return reply(503,{ok:false,message:'No se pudo confirmar la carga horaria.'});}
}
