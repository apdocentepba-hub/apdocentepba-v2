// Offline patch of independently verified current APD bundle. Never deploy from here.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {RELEASE} from './verify-active-worker-20261202.mjs';

export const PASSWORD_MIN=15;
export const PASSWORD_MAX=128;
function replaceExactlyOnce(source,old,next,label){
  assert.ok(source.split(old).length===2,'Unexpected source anchor: '+label);
  return source.replace(old,next);
}
function transformHandler(source,begin,end,transform){
  const i=source.indexOf(begin),j=source.indexOf(end,i+begin.length);
  assert.ok(i>=0&&j>i&&source.split(begin).length===2,'Unexpected handler boundary');
  return source.slice(0,i)+transform(source.slice(i,j))+source.slice(j);
}
export function buildAuthHardening(bytes){
  assert.ok(Buffer.isBuffer(bytes)&&bytes.length===RELEASE.current.size&&createHash('sha256').update(bytes).digest('hex')===RELEASE.current.sha,'Refuse unknown source');
  let result=bytes.toString('utf8');
  result=transformHandler(result,'async function handleRegister(body, env) {','__name(handleRegister,',s=>{
    s=replaceExactlyOnce(s,'if (!password || password.length < 6) {','if (!password || Array.from(password).length < 15 || Array.from(password).length > 128) {','register password bounds');
    s=replaceExactlyOnce(s,'al menos 6 caracteres','entre 15 y 128 caracteres','register password message');
    s=replaceExactlyOnce(s,'data: nuevoUsuario','data: { id: nuevoUsuario.id, nombre: nuevoUsuario.nombre || nombre, apellido: nuevoUsuario.apellido || apellido, email: nuevoUsuario.email || email, celular: nuevoUsuario.celular || celular, activo: nuevoUsuario.activo !== false }','registration public field allowlist');
    s=replaceExactlyOnce(s,'error: err?.message || "Error interno en registro"','error: "Error interno en registro"','registration error redaction');
    return s;
  });
  result=transformHandler(result,'async function handleAccountChangePasswordSecureV1(request, env) {','__name(handleAccountChangePasswordSecureV1,',s=>{
    s=replaceExactlyOnce(s,'if (newPassword.length < 6)','if (Array.from(newPassword).length < 15 || Array.from(newPassword).length > 128)','change password bounds');
    s=replaceExactlyOnce(s,'al menos 6 caracteres','entre 15 y 128 caracteres','change password message');
    return s;
  });
  // Do not change login, password verification, session creation, trial provisioning,
  // preferences, offers, or external services. Source stays inside the test runner.
  return Buffer.from(result,'utf8');
}
