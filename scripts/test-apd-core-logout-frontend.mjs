import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {stageCoreLogoutFrontend} from './apd-core-logout-frontend-stage.mjs';
const input=readFileSync(new URL('../auth_session_patch.js',import.meta.url),'utf8'),index=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const candidate=stageCoreLogoutFrontend(input,index);
const token='fixture-only-session',id='11111111-1111-4111-8111-111111111111';
function harness(mode='ok'){
 const storage=new Map([['apd_token_v2',id],['apd_session_token_v1',token]]);
 const localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};
 const calls=[],messages=[],sections=[];let resolve,local=0,aborted=false;
 const window={obtenerToken:()=>localStorage.getItem('apd_token_v2'),borrarToken:()=>localStorage.removeItem('apd_token_v2'),logout(){local++;this.borrarToken();},mostrarSeccion:s=>sections.push(s),showMsg:(...x)=>messages.push(x)};
 const document={readyState:'complete',getElementById:()=>null,addEventListener(){}};
 const fetch=async(url,opts)=>{calls.push({url,opts});if(mode==='throw')throw Error('fixture network');if(mode==='pending')return new Promise(r=>{resolve=r;});if(mode==='timeout')return new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>{aborted=true;reject(Error('fixture timeout'));},{once:true}));return {ok:mode==='ok'||mode==='malformed',json:async()=>{if(mode==='malformed')throw Error('bad JSON');return {ok:mode==='ok'};}};};
 const context=vm.createContext({window,document,localStorage,fetch,AbortController,console,setTimeout:mode==='timeout'?(fn)=>setTimeout(fn,5):setTimeout,clearTimeout});
 new vm.Script(candidate.script).runInContext(context);
 return {window,storage,calls,messages,sections,get local(){return local},get aborted(){return aborted},finish:(ok)=>resolve({ok,json:async()=>({ok})})};
}
test('candidate only changes scoped wrapper and cache marker',()=>{assert.ok(candidate.html.includes('auth_session_patch.js?v=4'));assert.ok(!candidate.approvedForDeploy);assert.throws(()=>stageCoreLogoutFrontend(input+'\n',index));});
test('local state clears immediately; only previous bearer sent to revocation endpoint',async()=>{const h=harness('pending');const p=h.window.logout();assert.equal(h.storage.size,0);assert.equal(h.local,1);assert.equal(h.calls.length,1);const {url,opts}=h.calls[0];assert.equal(new URL(url).pathname,'/api/account/logout');assert.equal(opts.method,'POST');assert.equal(opts.headers.Authorization,'Bearer '+token);assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');assert.equal(opts.body,undefined);h.finish(true);assert.equal((await p).remote,true);assert.equal(h.messages.length,0);});
test('duplicate click never sends a second request; no token never sends request',async()=>{const h=harness('pending');const p=h.window.logout(),q=h.window.logout();assert.equal(h.calls.length,1);assert.equal((await q).remote,false);h.finish(true);assert.equal((await p).remote,true);});
for(const mode of ['throw','failure','malformed','timeout'])test('unconfirmed remote '+mode+' keeps browser logged out and shows warning',async()=>{const h=harness(mode);const r=await h.window.logout();assert.equal(h.storage.size,0);assert.equal(r.remote,false);assert.equal(h.messages.length,1);assert.ok(h.sections.includes('login'));if(mode==='timeout')assert.ok(h.aborted);});
test('old revocation failure cannot erase new login or navigate away',async()=>{const h=harness('pending'),p=h.window.logout();h.storage.set('apd_token_v2',id);h.storage.set('apd_session_token_v1','new-fixture-session');h.finish(false);assert.equal((await p).remote,false);assert.equal(h.storage.get('apd_session_token_v1'),'new-fixture-session');assert.equal(h.messages.length,0);assert.equal(h.sections.length,0);});
