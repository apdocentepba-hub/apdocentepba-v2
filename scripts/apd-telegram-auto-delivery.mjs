// Pure, bounded automatic Telegram delivery. All I/O injected for testing.
// A reservation is never retried automatically after an ambiguous provider outcome.
export function telegramOfferIdentity(item,now){
 const raw=item?.raw;
 if(!raw||String(raw.estado??'').trim().toUpperCase()!=='PUBLICADA')return null;
 const id=String(raw.iddetalle??'').trim(),copy=String(item.iddetalle??'').trim();
 if(!/^[0-9]{1,24}$/.test(id)||copy!==id)return null;
 const value=raw.finoferta;
 if(typeof value!=='string'||!/^20\d\d-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(value))return null;
 const date=value.match(/^(20\d\d)-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::(\d\d)(?:\.\d{1,3})?)?(Z|[+-]\d\d:\d\d)$/);
 if(!date)return null;
 const [,year,month,day,hour,minute,second='0',zone]=date;
 const last=new Date(Date.UTC(+year,+month,0)).getUTCDate();
 if(+month<1||+month>12||+day<1||+day>last||+hour>23||+minute>59||+second>59||zone!=='Z'&&(+zone.slice(1,3)>23||+zone.slice(4)>59))return null;
 if(!Number.isFinite(now)||!Number.isFinite(Date.parse(value))||Date.parse(value)<=now)return null;
 // Reject conflicting or malformed dates. No timezone guessing.
 if(item.finoferta!==value)return null;
 return 'D_'+id;
}
export async function runTelegramAccountDelivery({userId,deps,now=()=>Date.now(),maxOffers=3}){
 const result={sent:0,skipped:0,uncertain:0};
 if(typeof userId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId))return result;
 if(!Number.isInteger(maxOffers)||maxOffers<1||maxOffers>5)throw Error('Invalid Telegram delivery limit');
 const authorized=async()=>{
  const access=await deps.access(userId);
  if(access?.userId!==userId||access.active!==true||access.requested!==true||access.allowed!==true||!['FREE','TRIAL_14D','COMPLETO'].includes(access.planCode)||typeof access.chatId!=='string'||!/^[1-9][0-9]{0,15}$/.test(access.chatId)||typeof access.linkVersion!=='string'||!Number.isFinite(Date.parse(access.linkVersion))||typeof access.preferenceVersion!=='string'||!Number.isFinite(Date.parse(access.preferenceVersion)))return null;
  return access;
 };
 const initial=await authorized();
 if(!initial)return result;
 const fresh=await deps.freshOffers(userId,initial);
 if(!Array.isArray(fresh))throw Error('Unconfirmed source');
 const unique=new Map();
 for(const offer of fresh){
  const key=telegramOfferIdentity(offer,now());
  if(key){if(unique.has(key))unique.set(key,null);else unique.set(key,offer);}
 }
 const checked=[...unique.entries()].filter(([,v])=>v!==null);
 const filtered=await deps.filter(userId,checked.map(([,v])=>v));
 if(!Array.isArray(filtered))throw Error('Unconfirmed schedule preference');
 // Do not let filtering introduce objects from outside the verified current batch.
 if(filtered.some(v=>!checked.some(([,item])=>item===v)))throw Error('Filter introduced unknown offer');
 let attempts=0;
 for(const item of filtered){
  if(attempts>=maxOffers)break;
  const key=telegramOfferIdentity(item,now());
  if(!key){result.skipped++;continue;}
  const access=await authorized();
  if(!access||access.chatId!==initial.chatId||access.linkVersion!==initial.linkVersion||access.planCode!==initial.planCode||access.preferenceVersion!==initial.preferenceVersion)break;
  const rechecked=await deps.filter(userId,[item]);
  if(!Array.isArray(rechecked)||rechecked.length!==1||rechecked[0]!==item){result.skipped++;continue;}
  const text=await deps.render(item,access);
  if(typeof text!=='string'||!text.trim()||text.length>3500){result.skipped++;continue;}
  if(telegramOfferIdentity(item,now())!==key){result.skipped++;continue;}
  if(await deps.reserve(userId,key)!==true){result.skipped++;continue;}
  attempts++;
  // A claimed offer is never automatically resent, even when status is unknown.
  try{
   const finalAccess=await authorized();
   if(!finalAccess||finalAccess.chatId!==access.chatId||finalAccess.linkVersion!==access.linkVersion||finalAccess.planCode!==access.planCode||finalAccess.preferenceVersion!==access.preferenceVersion||telegramOfferIdentity(item,now())!==key){await deps.finish(userId,key,'suppressed');continue;}
   const lastFilter=await deps.filter(userId,[item]);
   if(!Array.isArray(lastFilter)||lastFilter.length!==1||lastFilter[0]!==item){await deps.finish(userId,key,'suppressed');continue;}
   if(telegramOfferIdentity(item,now())!==key){await deps.finish(userId,key,'suppressed');continue;}
   const sent=await deps.send(finalAccess.chatId,text);
   if(sent?.ok!==true)throw Error('Unconfirmed provider result');
   await deps.finish(userId,key,'sent');result.sent++;
  }catch{
   result.uncertain++;
   try{await deps.finish(userId,key,'uncertain');}catch{}
  }
 }
 return result;
}
