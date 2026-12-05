// Explicit account-declared clocks, bound to the module revision. No assumed school timetable.
export function validateExactModuleClocks(modules,clocks){
 if(!Array.isArray(modules)||modules.length>77||modules.some(id=>typeof id!=='string'||!/^(?:M[1-5]|T[0-5])-[1-7]$/.test(id))||new Set(modules).size!==modules.length)throw Error('Invalid modules');
 if(!Array.isArray(clocks)||clocks.length>modules.length)throw Error('Invalid clocks');
 const minute=value=>{if(typeof value!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))throw Error('Invalid clock');return +value.slice(0,2)*60+ +value.slice(3);};
 const seen=new Set();
 const result=clocks.map(row=>{
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).sort().join(',')!=='end,module,start'||!modules.includes(row.module)||seen.has(row.module)||minute(row.start)>=minute(row.end))throw Error('Invalid occupied interval');
  seen.add(row.module);return {module:row.module,start:row.start,end:row.end};
 });
 return result.sort((a,b)=>a.module.localeCompare(b.module));
}
export function confirmedExactModuleClocks(schedule){
 if(!schedule||!Number.isSafeInteger(schedule.revision)||schedule.revision<1||schedule.clock_revision!==schedule.revision)return [];
 return validateExactModuleClocks(schedule.modules,schedule.clock_intervals);
}
export function exactClockConflict(blocks,modules,clocks){
 const minute=t=>+t.slice(0,2)*60+ +t.slice(3);
 const map=new Map(clocks.map(c=>[c.module,c]));
 let uncertain=false;
 for(const block of blocks)for(const id of modules){
  if(!block.days.includes(Number(id[3])))continue;
  const clock=map.get(id);
  if(!clock){uncertain=true;continue;}
  if(Math.max(block.start,minute(clock.start))<Math.min(block.end,minute(clock.end)))return 'overlap';
 }
 return uncertain?'occupied_day_clock_unverified':'no_overlap';
}
