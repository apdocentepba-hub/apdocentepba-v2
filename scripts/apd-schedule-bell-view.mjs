// Standalone coordinator. Persistent delivery preference is distinct from local display filtering.
export function createScheduleBellView({host,client,isCurrent,canEnable,label='Avisos'}){
 let generation=0,busy=false,disposed=false;
 const current=g=>!disposed&&g===generation&&isCurrent();
 const render=(message='')=>{
  if(disposed||!isCurrent())return;
  const value=client.peek(),enabled=value?.enabled===true;
  const button=document.createElement('button');
  button.type='button';button.className='apd-schedule-switch';
  button.setAttribute('role','switch');button.setAttribute('aria-checked',String(enabled));
  button.textContent=enabled?'🔔 '+label+' · solo compatibles':'🔕 '+label+' · todas las ofertas';
  button.disabled=busy||!value||(!enabled&&!canEnable());
  const status=document.createElement('p');status.className='apd-comparator-hint';status.setAttribute('role','status');
  status.textContent=message||(!value?'Preferencia no confirmada.':enabled?'La preferencia se guarda en tu cuenta. Se excluyen horarios sin verificar.':!canEnable()?'Guardá tus horarios y verificá tu plan para activar los avisos.':'Activá el filtro para notificaciones automáticas.');
  const retry=document.createElement('button');retry.type='button';retry.textContent='Actualizar preferencia';retry.className='apd-schedule-edit';retry.disabled=busy;
  retry.addEventListener('click',()=>void reload());
  button.addEventListener('click',async()=>{
   if(button.disabled||busy||!isCurrent())return;
   const g=generation;busy=true;render('Guardando…');
   try{await client.persist(!enabled);if(current(g)){busy=false;render('Preferencia confirmada.');}}
   catch{if(current(g)){busy=false;render('No se confirmó el cambio. Actualizá la preferencia antes de reintentar.');}}
  });
  host.replaceChildren(button,status,retry);host.hidden=false;
 };
 async function reload(){
  if(busy||disposed||!isCurrent())return;
  const g=generation;busy=true;render('Consultando preferencia…');
  try{await client.reload();if(current(g)){busy=false;render();}}
  catch{if(current(g)){busy=false;render('No se pudo consultar la preferencia.');}}
 }
 return {reload,refresh(){if(!busy)render();},dispose(){generation++;disposed=true;host.hidden=true;host.replaceChildren();}};
}
