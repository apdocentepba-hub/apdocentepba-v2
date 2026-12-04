// Generate a reviewed logout frontend candidate in memory; never write release assets.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
const gitBlob=s=>createHash('sha1').update('blob '+Buffer.byteLength(s)+'\0').update(s).digest('hex');
const baseline={source:'96709cf45712fa5378e3040c3a490df74ccc9d74',index:'adc7b86bb9fd06f75a2befb5d75af64199a06393'};
const integrated={source:'6152e6ef386a6dc75d6a0c2dfb77d1f38e6cef52',indexes:['0fa8ccd7ad349ec4c9cde1a733cdc874b6ab5946','7a59f80aa2f8ea6f125b7decab2e187f9780a2d5','004289f5285513a84dd4ba0319f756c5e557dc31','ee70760471d437d3224c7c6d2e7648316870e5d6','edfd6a424b8ebf04219bfbfa66831a71998e4bfd','a73b31f345ff0b20c2d7752046ade9cdfec6b030']};
export function stageCoreLogoutFrontend(source,index){
 const sourceBlob=gitBlob(source),indexBlob=gitBlob(index);
 if(sourceBlob===integrated.source&&integrated.indexes.includes(indexBlob)){
  for(const anchor of [
   'const logoutPending = new Map();',
   "const bearer = getAuthBearer();",
   "clearAuthSession();",
   "fetch(WORKER_URL + '/api/account/logout'",
   "credentials: 'omit'"
  ])assert.ok(source.includes(anchor),'Integrated logout behavior drift: '+anchor);
  assert.ok(index.includes('auth_session_patch.js?v=4'),'Integrated auth cache marker drift');
  new vm.Script(source);
  return {script:source,html:index,scriptSha256:createHash('sha256').update(source).digest('hex'),htmlSha256:createHash('sha256').update(index).digest('hex'),approvedForDeploy:false,mode:'already_hardened'};
 }
 assert.ok(sourceBlob===baseline.source&&indexBlob===baseline.index,'Unreviewed auth/index assets');
 const old=`  const originalLogout = window.logout;
  if (typeof originalLogout === 'function') {
    window.logout = function patchedLogout(...args) {
      clearAuthSession();
      return originalLogout.apply(this, args);
    };
  }`;
 const next=`  const originalLogout = window.logout;
  const logoutPending = new Map();
  if (typeof originalLogout === 'function') {
    window.logout = function patchedLogout(...args) {
      const bearer = getAuthBearer();
      clearAuthSession();
      originalLogout.apply(this, args);
      if (!bearer) return Promise.resolve({ local: true, remote: false, reason: 'no_session' });
      if (logoutPending.has(bearer)) return logoutPending.get(bearer);
      const revoke = (async () => {
        let confirmed = false;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        try {
          const res = await fetch(WORKER_URL + '/api/account/logout', {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + bearer },
            signal: controller.signal,
            cache: 'no-store',
            redirect: 'error',
            credentials: 'omit'
          });
          const data = await res.json().catch(() => null);
          confirmed = res.ok && data?.ok === true;
        } catch {
          // Never log bearer or response; local logout has already completed.
        } finally {
          clearTimeout(timeout);
          logoutPending.delete(bearer);
        }
        if (!confirmed && !getSessionToken() && !getUserToken()) {
          if (typeof window.mostrarSeccion === 'function') window.mostrarSeccion('login');
          if (typeof window.showMsg === 'function') {
            window.showMsg('login-msg', 'Cerraste la sesión en este navegador, pero no se pudo confirmar su revocación en el servidor.', 'info');
          }
        }
        return { local: true, remote: confirmed };
      })();
      logoutPending.set(bearer, revoke);
      return revoke;
    };
  }`;
 assert.ok(source.split(old).length===2,'Logout wrapper drift');
 const script=source.replace(old,next);
 assert.ok(script.replace(next,old)===source,'Unexpected script modifications');
 new vm.Script(script);
 assert.ok(index.split('auth_session_patch.js?v=3').length===2,'Cache marker drift');
 const html=index.replace('auth_session_patch.js?v=3','auth_session_patch.js?v=4');
 return {script,html,scriptSha256:createHash('sha256').update(script).digest('hex'),htmlSha256:createHash('sha256').update(html).digest('hex'),approvedForDeploy:false,mode:'staged'};
}
