// Generate the reviewed logout frontend candidate in memory; never write release assets.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
const gitBlob=s=>createHash('sha1').update('blob '+Buffer.byteLength(s)+'\0').update(s).digest('hex');
export function stageCoreLogoutFrontend(source,index,app,mobileCss){
 assert.ok(gitBlob(source)==='96709cf45712fa5378e3040c3a490df74ccc9d74','Unreviewed auth asset');
 assert.ok(gitBlob(index)==='adc7b86bb9fd06f75a2befb5d75af64199a06393','Unreviewed index');
 assert.ok(gitBlob(app)==='2374f29f219b72367faf64ca14d9e64503595e06','Unreviewed app');
 assert.ok(gitBlob(mobileCss)==='0142dad11785cecf7a6a642d837e8eace0210539','Unreviewed mobile stylesheet');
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
 const replaceExact=(text,before,after,label)=>{
  assert.equal(text.split(before).length,2,label+' drift');
  return text.replace(before,after);
 };
 const script=source.replace(old,next);
 assert.ok(script.replace(next,old)===source,'Unexpected auth script modifications');
 new vm.Script(script);

 const appHelper=[
  'let apdAlertAnnounceTimer = null;',
  'function apdAnnounceAlerts(message) {',
  '  const live = document.getElementById("apd-alertas-live");',
  '  if (!live) return;',
  '  clearTimeout(apdAlertAnnounceTimer);',
  '  live.textContent = "";',
  '  apdAlertAnnounceTimer = setTimeout(() => {',
  '    live.textContent = String(message || "");',
  '  }, 60);',
  '}',
  ''
 ].join('\n');
 const renderMarker='function renderAlertaActual() {';
 let appCandidate=replaceExact(app,renderMarker,appHelper+renderMarker,'Alert renderer');
 const emptyOld=[
  '    box.innerHTML = \x60',
  '      <div class="empty-state">',
  '        <p>No hay alertas compatibles todavía.</p>'
 ].join('\n');
 const emptyNew=[
  '    box.innerHTML = \x60',
  '      <div class="empty-state" role="status">',
  '        <p>No hay alertas compatibles todavía.</p>'
 ].join('\n');
 appCandidate=replaceExact(appCandidate,emptyOld,emptyNew,'Empty state');
 const cardOld=[
  '  const a = items[alertasState.index];',
  '  const titulo = tituloAlerta(a);'
 ].join('\n');
 const cardNew=[
  '  const a = items[alertasState.index];',
  '  const titulo = tituloAlerta(a);',
  '  apdAnnounceAlerts("Oferta " + (alertasState.index + 1) + " de " + total + ": " + titulo);'
 ].join('\n');
 appCandidate=replaceExact(appCandidate,cardOld,cardNew,'Card announcement');
 new vm.Script(appCandidate);

 const liveRegion='<div id="apd-alertas-live" class="apd-sr-only" role="status" aria-live="polite" aria-atomic="true"></div>';
 let html=index;
 html=replaceExact(html,'auth_session_patch.js?v=3','auth_session_patch.js?v=4','Auth cache marker');
 html=replaceExact(html,'app_v2.js?v=20&rev=20261127-commercialqa','app_v2.js?v=20&rev=20261203-alertas-a11y','App cache marker');
 html=replaceExact(html,'mobile_optimizations.css?v=visual4','mobile_optimizations.css?v=visual5','Mobile CSS cache marker');
 html=replaceExact(html,'<div id="panel-alertas"><p class="ph">Cargando...</p></div>','<div id="panel-alertas"><p class="ph">Cargando...</p></div>'+liveRegion,'Alert live region');

 const mobileCandidate=mobileCss+'\n'+[
  '/* Isolated AlertasAPD accessibility/mobile candidate. */',
  '.apd-sr-only{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important;border:0!important}',
  '@media(max-width:768px){',
  '#panel-alertas .alerta-nav{width:44px;height:44px;min-width:44px;flex:0 0 44px}',
  '#panel-alertas .alerta-dot{width:44px;height:44px;min-width:44px;min-height:44px;padding:0;display:grid;place-items:center;border-radius:50%;background:transparent;box-shadow:none}',
  '#panel-alertas .alerta-dot::before{content:"";display:block;width:10px;height:10px;border-radius:50%;background:#56708f}',
  '#panel-alertas .alerta-dot.is-active::before{width:22px;border-radius:999px;background:linear-gradient(90deg,var(--azul),var(--azul-claro))}',
  '#panel-alertas .alerta-nav:focus-visible,#panel-alertas .alerta-dot:focus-visible{outline:3px solid #ffbf47;outline-offset:2px}',
  '#panel-alertas .alerta-dots{gap:2px}',
  '}'
 ].join('\n');
 const reverseHtml=html
  .replace(liveRegion,'')
  .replace('auth_session_patch.js?v=4','auth_session_patch.js?v=3')
  .replace('app_v2.js?v=20&rev=20261203-alertas-a11y','app_v2.js?v=20&rev=20261127-commercialqa')
  .replace('mobile_optimizations.css?v=visual5','mobile_optimizations.css?v=visual4');
 const reverseApp=appCandidate
  .replace(appHelper+renderMarker,renderMarker)
  .replace(emptyNew,emptyOld)
  .replace(cardNew,cardOld);
 assert.equal(reverseHtml,index,'Unexpected HTML modifications');
 assert.equal(reverseApp,app,'Unexpected app modifications');
 assert.ok(mobileCandidate.startsWith(mobileCss),'Mobile CSS must retain original bytes');
 return {
  script,app:appCandidate,html,mobileCss:mobileCandidate,
  scriptSha256:createHash('sha256').update(script).digest('hex'),
  appSha256:createHash('sha256').update(appCandidate).digest('hex'),
  htmlSha256:createHash('sha256').update(html).digest('hex'),
  mobileCssSha256:createHash('sha256').update(mobileCandidate).digest('hex'),
  approvedForDeploy:false
 };
}
