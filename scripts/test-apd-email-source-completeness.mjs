import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stageEmailSourceCompleteness} from './apd-email-source-completeness-stage.mjs';
// Reproduce scoped historical behavior with simulated I/O, never contact ABC.
export async function verifyEmailSourceCompleteness(raw,stage,assert){
 const anchor='    const storedAlerts = await loadStoredEmailAlerts(env, userId, 80);';
 assert.equal(raw.split(anchor).length,2);
 const guarded=raw.replace(anchor,'    if (refreshResult?.ok !== true || refreshResult?.skipped === true) { continue; }\n'+anchor);
 const cand=stage(guarded).candidate;
 new Function(cand.replace(/^export \{\s*worker_hotfix_default as default\s*\};/m,""));
 const extract=n=>{const a=cand.indexOf("async function "+n+"("),z=cand.indexOf("\n__name("+n+",",a);assert.ok(a>=0&&z>a);return cand.slice(a,z)};
 let calls=0,pages=[];
 const decoder=class{decode(x){return x}};
 const api=new Function("norm","ofertaVigente","fetch","TextDecoder",extract("fetchPublishedOffersForEmailDistrict")+"\nreturn fetchPublishedOffersForEmailDistrict;")(s=>String(s).toUpperCase(),o=>o.open===true,async()=>{const p=pages[calls++];if(!p)throw Error("unexpected request");return {ok:p.ok!==false,status:503,arrayBuffer:async()=>JSON.stringify(p.data),text:async()=>""}},decoder);
 const pg=(total,docs)=>({data:{response:{numFound:total,docs}}});const doc=i=>({id:i,descdistrito:"Fixture",open:true});const docs=n=>Array.from({length:n},(_,i)=>doc(i));
 const checks=[["valid empty",[pg(0,[])],0],["valid one",[pg(1,[doc(1)])],1],["valid two pages",[pg(151,docs(150)),pg(151,[doc(151)])],151],["missing docs",[{data:{response:{numFound:1}}}],null],["missing count",[{data:{response:{docs:[]}}}],null],["short page",[pg(2,[doc(1)])],null],["count drift",[pg(151,docs(150)),pg(152,docs(2))],null],["truncated at cap",Array.from({length:6},()=>pg(901,docs(150))),null],["provider failure",[{ok:false}],null],["invalid response",[{data:{}}],null]];
 for(const [label,ps,want] of checks){pages=ps;calls=0;let n=null;try{n=(await api("Fixture",{})).length}catch{}assert.equal(n,want,label);}
 const gate=extract("runEmailAlertsSweep").split("\n").find(x=>x.includes("refreshResult?.refreshed !== true"));assert.ok(gate&&gate.includes("{"));
 const check=new Function("refreshResult",gate.slice(0,gate.indexOf("{"))+"return false;\nreturn true;");
 const valid={ok:true,refreshed:true,matched:1,sync_result:{ok:true,total_received:1,total_active:1}};
 const cases=[[valid,true],[{...valid,ok:false},false],[{...valid,skipped:true},false],[{...valid,refreshed:false},false],[{...valid,sync_result:null},false],[{...valid,sync_result:{ok:true,total_received:2,total_active:1}},false],[{...valid,sync_result:{ok:true,total_received:1,total_active:0}},false],[{...valid,sync_result:{ok:true,total_received:1,total_active:2}},false]];
 for(const [v,want] of cases)assert.equal(check(v),want);
 return {districtChecks:checks.length,gateChecks:cases.length,syntax:"PASS"};
}

test('historical email source completeness',async()=>{const result=await verifyEmailSourceCompleteness(readFileSync(new URL('../worker-live/worker_hotfix.js',import.meta.url),'utf8'),stageEmailSourceCompleteness,assert);assert.equal(result.districtChecks,10);assert.equal(result.gateChecks,8);});
