import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {attest,RELEASE} from './verify-active-worker-20261202.mjs';
const pin=(id,s)=>({id,sha:createHash('sha256').update(s).digest('hex'),size:Buffer.byteLength(s)});
const release={...RELEASE,current:pin('new','new source'),previous:pin('old','old source'),bindingCount:2,crons:['0 1 * * *']};
function fixture(){
 const bindings=[{name:'KV',type:'kv_namespace',namespace_id:'kv-1'},{name:'V',type:'plain_text',text:'fixture-private'}];
 const mk=(id,s)=>({id,main_module:'worker.js',modules:[{name:'worker.js',content_base64:Buffer.from(s).toString('base64')}],bindings:structuredClone(bindings),compatibility_date:'2026-01-01',compatibility_flags:[]});
 const data={old:mk('old','old source'),new:mk('new','new source'),crons:[{cron:'0 1 * * *'}],deploy:[{version_id:'new',percentage:100}],calls:0};
 const read=async(kind,id)=>{if(kind==='deployments'){data.calls++;return {deployments:[{versions:data.deploy}]}};if(kind==='schedules')return data.crons;return data[id]};
 return {data,read};
}
test('accept exact release, output metadata only',async()=>{const {read}=fixture();const r=await attest(read,{release});assert.equal(r.version,'new');assert.equal(r.crons,1);assert.ok(!JSON.stringify(r).includes('fixture-private'));});
for(const [name,modify] of [
 ['wrong active version',d=>d.deploy[0].version_id='unknown'],
 ['split traffic',d=>d.deploy.push({version_id:'other',percentage:1})],
 ['altered source',d=>d.new.modules[0].content_base64=Buffer.from('bad').toString('base64')],
 ['wrong module',d=>d.new.main_module='other.js'],
 ['missing binding',d=>d.new.bindings.pop()],
 ['changed KV',d=>d.new.bindings[0].namespace_id='kv-2'],
 ['changed scalar',d=>d.new.bindings[1].text='changed'],
 ['changed runtime',d=>d.new.compatibility_date='2026-02-01'],
 ['changed cron',d=>d.crons=[]]
])test('reject '+name,async()=>{const {read,data}=fixture();modify(data);await assert.rejects(attest(read,{release}));});
test('reject version drift during audit',async()=>{const {read}=fixture();let count=0;await assert.rejects(attest(async(k,id)=>{if(k==='deployments'&&++count===2)return {deployments:[{versions:[{version_id:'other',percentage:100}]}]};return read(k,id)},{release}));});
