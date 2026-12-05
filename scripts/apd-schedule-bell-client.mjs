import {validateBellRow,validateBellWrite} from './apd-schedule-bell-core.mjs';
export function createScheduleBellClient({getToken,fetcher,base,channel="email"}){
 if(!["email","telegram","whatsapp"].includes(channel))throw Error("Canal inválido");
 let owner='',epoch=0,record=null,busy=false;
 const scope=()=>{const token=String(getToken()||'');if(token!==owner){owner=token;epoch++;record=null;busy=false;}return token;};
 async function request(method,body){
  const token=scope(),generation=epoch;if(!token)throw Error('Ingresá a tu cuenta');
  const response=await fetcher(base+'/api/account/schedule-bell?channel='+channel,{method,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const data=await response.json();
  if(scope()!==token||epoch!==generation)throw Error('La sesión cambió');
  if(!response.ok||data?.ok!==true)throw Error(data?.message||'No disponible');
  if(data.bell?.revision===0&&data.bell.enabled===false)return {enabled:false,revision:0};
  if(!data.bell)throw Error('Respuesta inválida');return validateBellRow(data.bell);
 }
 async function perform(fn){scope();if(busy)throw Error('Operación en curso');busy=true;const gen=epoch;try{return await fn();}finally{if(gen===epoch)busy=false;}}
 const peek=()=>{scope();return record?{...record}:null;};
 return Object.freeze({peek,reload:()=>perform(async()=>{record=null;record=await request('GET');return peek();}),persist:enabled=>perform(async()=>{
  if(!record)throw Error('Cargá primero la preferencia');
  const next=validateBellWrite({enabled,revision:record.revision});record=null;
  const saved=await request('PUT',next);
  if(saved.revision!==next.revision+1||saved.enabled!==enabled)throw Error('Guardado no confirmado');
  const current=await request('GET');
  if(current.revision!==saved.revision||current.enabled!==enabled)throw Error('La preferencia cambió');
  record=current;return peek();
 })});
}
