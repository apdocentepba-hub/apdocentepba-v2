import {validateModuleSchedule,validateScheduleRow} from './apd-account-schedule-core.mjs';
import {validateExactModuleClocks} from './apd-exact-module-clocks.mjs';
/** Explicit session-scoped bridge. No localStorage, no automatic uploads. */
export function createScheduleClient({getToken,fetcher,base,exactClocks=false}){
 let owner='',epoch=0,record=null,clockRecord=null,busy=false;
 function scope(){const next=String(getToken()||'');if(next!==owner){owner=next;epoch++;record=null;clockRecord=null;busy=false;}return owner;}
 async function request(method,body,clock=false){
  const token=scope(),generation=epoch;
  if(!token)throw Error('Ingresá a tu cuenta');
  const response=await fetcher(base+(clock?'/api/account/schedule-clocks':'/api/account/schedule'),{method,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  if(scope()!==token||epoch!==generation)throw Error('La sesión cambió');
  const result=await response.json();
  if(scope()!==token||epoch!==generation)throw Error('La sesión cambió');
  if(!response.ok||result.ok!==true){if(response.status===409){record=null;clockRecord=null;}throw Error(result.message||'No disponible');}
  if(clock){
   const modules=validateModuleSchedule(result.modules);
   if(!Number.isSafeInteger(result.revision)||result.revision<0||result.revision>2147483647||result.revision===0&&modules.length)throw Error('Revisión inválida');
   return {modules,revision:result.revision,clocks:validateExactModuleClocks(modules,result.clocks)};
  }
  const value=result.schedule;
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Respuesta de horarios inválida');
  if(value.revision===0){
   if(!Array.isArray(value.modules)||value.modules.length!==0)throw Error('Respuesta de horarios inválida');
   return {modules:[],revision:0};
  }
  return validateScheduleRow(value);
 }
 async function perform(fn){scope();if(busy)throw Error('Operación en curso');busy=true;const generation=epoch;try{return await fn();}finally{if(generation===epoch)busy=false;}}
 return Object.freeze({
  captureSession(){const token=scope(),generation=epoch;return ()=>!!token&&scope()===token&&epoch===generation;},
  peek(){scope();return record?{modules:[...record.modules],revision:record.revision}:null;},
  reload(){return perform(async()=>{record=null;clockRecord=null;record=await request('GET');return this.peek();});},
  exactClocks:exactClocks===true,
  peekClocks(){scope();return clockRecord?{modules:[...clockRecord.modules],revision:clockRecord.revision,clocks:clockRecord.clocks.map(c=>({...c}))}:null;},
  reloadClocks(){return perform(async()=>{
   if(exactClocks!==true)throw Error('Horarios exactos todavía no disponibles');
   clockRecord=null;
   const confirmed=await request('GET',undefined,true);
   if(!record||confirmed.revision!==record.revision||JSON.stringify(confirmed.modules)!==JSON.stringify(record.modules)){record=null;throw Error('La carga cambió. Recuperá primero los horarios de tu cuenta.');}
   clockRecord=confirmed;return this.peekClocks();
  });},
  persistClocks(clocks){return perform(async()=>{
   if(exactClocks!==true||!record||!clockRecord||clockRecord.revision!==record.revision)throw Error('Recuperá los horarios antes de guardar.');
   const expected=validateExactModuleClocks(record.modules,clocks),revision=record.revision,modules=record.modules;
   record=null;clockRecord=null;
   const saved=await request('PUT',{clocks:expected,revision},true);
   const matches=x=>x.revision===revision+1&&JSON.stringify(x.modules)===JSON.stringify(modules)&&JSON.stringify(x.clocks)===JSON.stringify(expected);
   if(!matches(saved))throw Error('Guardado no confirmado');
   const confirmed=await request('GET',undefined,true);
   if(!matches(confirmed))throw Error('La carga cambió después del guardado');
   record={modules:confirmed.modules,revision:confirmed.revision};clockRecord=confirmed;return this.peekClocks();
  });},
  persist(modules){return perform(async()=>{
   if(!record)throw Error('Cargá primero los horarios de tu cuenta');
   const expected=validateModuleSchedule(modules),revision=record.revision;
   // Invalidate cached revision before an ambiguous write.
   record=null;clockRecord=null;
   const saved=await request('PUT',{modules:expected,revision});
   if(saved.revision!==revision+1||JSON.stringify(saved.modules)!==JSON.stringify(expected))throw Error('Guardado no confirmado');
   const confirmed=await request('GET');
   if(confirmed.revision!==saved.revision||JSON.stringify(confirmed.modules)!==JSON.stringify(expected))throw Error('La cuenta cambió después del guardado');
   record=confirmed;return this.peek();
  });}
 });
}
