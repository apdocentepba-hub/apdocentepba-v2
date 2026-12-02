/** Advisory-only career substitution scenarios. No I/O, no automatic resignation.
 * Dates are civil Argentina dates; reported end is not a guaranteed tenure.
 * Legal basis: Ley 10579 arts 107-113, Decreto 2485/92 art 108 VII.
 */
const kinds=new Set(['titular','provisional','suplente','otro']);
function civil(s){
 if(typeof s!=='string'||!/^20\d{2}-\d{2}-\d{2}$/.test(s))throw Error('Fecha civil inválida');
 const n=Date.parse(s+'T00:00:00Z');
 if(!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==s)throw Error('Fecha civil inválida');
 return n;
}
const day=86400000;
const days=(a,b)=>Math.max(0,(b-a)/day);
function employment(p){
 if(!p||!kinds.has(p.status)||!['cargo','modulo','hora_catedra'].includes(p.kind)||!Number.isSafeInteger(p.quantity)||p.quantity<1||p.quantity>77||(p.kind==='cargo'&&p.quantity!==1))throw Error('Designación inválida');
 return {...p,end:p.reportedEnd==null?null:civil(p.reportedEnd)};
}
export function compareSubstitution({current,offer,asOf,horizon,overlap,conflictScope='unknown',administrativeReview='pending'}){
 const a=employment(current),b=employment(offer),start=civil(asOf),limit=civil(horizon);
 if(limit<=start)throw Error('Horizonte inválido');
 if(!['overlap','no-overlap','unverified','tight-transition'].includes(overlap))throw Error('Cruce inválido');
 if(!['whole-position','partial','multiple','unknown'].includes(conflictScope))throw Error('Alcance inválido');
 if(!['pending','verified','blocked'].includes(administrativeReview))throw Error('Revisión inválida');
 const base={automaticAction:false,probability:null,legalEligibility:'not-determined',currentStatus:a.status,offerStatus:b.status,
  scenarios:{currentReportedDays:a.end===null?null:days(start,Math.min(limit,a.end+day)),offerReportedDays:b.end===null?null:days(start,Math.min(limit,b.end+day)),continuityToHorizonDays:days(start,limit)},sameUnit:a.kind===b.kind,quantityDelta:a.kind===b.kind?b.quantity-a.quantity:null,
  warnings:['Las fechas informadas pueden cambiar; el horizonte no es fecha de cese.','No renunciar ni asumir cargos incompatibles sin confirmar designación, toma de posesión y procedimiento con SAD.']};
 if(a.end!==null&&a.end<start||b.end!==null&&b.end<start)return {...base,result:'expired-or-stale',reason:'Revisar vigencia de las designaciones'};
 if(overlap==='no-overlap')return {...base,result:'accumulation-review',reason:'Sin cruce declarado; revisar demás incompatibilidades'};
 if(overlap!=='overlap')return {...base,result:'insufficient-schedule',reason:'Horarios o traslado requieren verificación'};
 if(a.status==='titular')return {...base,result:'protect-tenure',reason:'No sugerir renuncia a titularidad automáticamente'};
 if(administrativeReview==='blocked')return {...base,result:'administratively-blocked',reason:'Cambio no viable según revisión informada'};
 if(a.status==='otro'||b.status==='otro'||conflictScope!=='whole-position')return {...base,result:'manual-review',reason:'Identificar todas las designaciones afectadas; no asumir renuncia parcial'};
 if(a.status==='suplente'&&b.status==='provisional'){
  const warnings=[...base.warnings,'Una renuncia puede afectar el orden del listado (art. 108 VII); confirmar aplicación y excepciones con SAD.','La provisionalidad no garantiza continuidad ni titularización.'];
  if(a.end===null)return {...base,warnings,result:'manual-review',reason:'Falta fecha informada de la suplencia'};
  if(a.kind!==b.kind||b.quantity<a.quantity)return {...base,warnings,result:'tradeoff-review',reason:'Mejor situación potencial, pero distinta unidad o menor carga'};
  return {...base,warnings,result:'potential-stability-upgrade',reason:'Evaluar reemplazo por vacante provisional, no como continuidad garantizada',administrativeReview};
 }
 return {...base,result:'tradeoff-review',reason:'Comparar continuidad, remuneración, traslado y consecuencias administrativas'};
}
