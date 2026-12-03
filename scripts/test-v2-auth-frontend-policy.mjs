// Exercise actual browser form functions with synthetic DOM and fake HTTP.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const app=fs.readFileSync('app_v2.js','utf8'), profile=fs.readFileSync('account_profile_patch.js','utf8'),html=fs.readFileSync('index.html','utf8');
function extract(s,start,end){const i=s.indexOf(start),j=s.indexOf(end,i+start.length);assert.ok(i>=0&&j>i,'Form source anchors changed');return s.slice(i,j);}
const register=extract(app,'async function registrarDocente(e) {','async function loginPassword(e) {');
const change=extract(profile,'  async function changePassword(ev) {','\n  function marketingStatusText() {');
const sample='a'.repeat(15);
const cases=[['short','a'.repeat(14),false],['minimum',sample,true],['maximum','a'.repeat(128),true],['oversized','a'.repeat(129),false],['Unicode minimum','😀'.repeat(15),true],['Unicode short','😀'.repeat(14),false],['six characters','123456',false]];
const evt={preventDefault(){},submitter:{disabled:false}};
test('HTML cache revisions and new-password hint',()=>{assert.match(html,/reg-password" placeholder="Entre 15 y 128 caracteres"/);assert.match(html,/app_v2\.js\?v=20&rev=20261202-auth-policy/);assert.match(html,/account_profile_patch\.js\?v=20261202-auth-policy/);assert.match(profile,/La nueva debe tener entre 15 y 128 caracteres/);});
for(const [label,password,accepted] of cases){
 test('registration '+label,async()=>{let requests=0;const ctx=vm.createContext({val:id=>({'reg-nombre':'QA','reg-apellido':'Fixture','reg-email':'qa@example.invalid','reg-celular':'','reg-password':password}[id]||'').trim(),document:{getElementById:()=>({reset(){}})},showMsg(){},btnLoad(){},fetch:async(_url,opts)=>{requests++;assert.equal(JSON.parse(opts.body).password,password);return {text:async()=>JSON.stringify({ok:true})};},API_URL:'https://qa.invalid',setTimeout(){},console:{error(){}}});vm.runInContext(register,ctx);await ctx.registrarDocente(evt);assert.equal(requests,accepted?1:0);});
 test('password change '+label,async()=>{let requests=0;const ctx=vm.createContext({val:id=>id==='mi-password-actual'?'old123':password,setMessage(){},accountApi:async(_url,opts)=>{requests++;assert.equal(JSON.parse(opts.body).new_password,password);assert.equal(JSON.parse(opts.body).current_password,'old123');},state:{},renderAccountBox(){},console:{error(){}}});vm.runInContext(change,ctx);await ctx.changePassword(evt);assert.equal(requests,accepted?1:0);});
}
test('password confirmation mismatch blocks request',async()=>{let requests=0;const ctx=vm.createContext({val:id=>id==='mi-password-repetir'?'mismatch':sample,setMessage(){},accountApi:async()=>{requests++;},state:{},renderAccountBox(){},console:{error(){}}});vm.runInContext(change,ctx);await ctx.changePassword(evt);assert.equal(requests,0);});
