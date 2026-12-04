// Narrow registration response redaction on the exact reviewed core candidate.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifyTrialCandidateSyntax} from './apd-commercial-stage-trial.mjs';
import {routeDispatchInventory} from './apd-worker-active-preflight.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
const approved=new Set(['62023a8e2e655cff317d7b515ca2451fc04b53c24de50f42b2e29ba43ecefcfe','53207124e186821f42748701ab6fc6341d87a36c13ea5b1196ac5f9f5ebf7667','086fe9e51fe94c4105eec49b5ec0616aa98d252e7c36f7899c20110d5849bb2e']);
export function stageRegistrationResponse(source){
 const inputSha256=sha(source);
 assert.ok(approved.has(inputSha256),'Unknown input fingerprint');
 const anchor='async function handleRegister(body, env) {';
 assert.ok(source.split(anchor).length===2,'Unknown registration handler');
 const start=source.indexOf(anchor),end=source.indexOf('\n__name(handleRegister,',start);
 assert.ok(end>start,'Missing registration handler boundary');
 const old=source.slice(start,end);
 assert.ok(old.includes('password_hash: await accountHashPasswordV1(password)')&&old.includes('await ensureTrialIfNoSubscriptions('),'Registration contract drift');
 const raw='data: nuevoUsuario';
 const safe='data: { id: nuevoUsuario.id, nombre: nuevoUsuario.nombre || "", apellido: nuevoUsuario.apellido || "", email: nuevoUsuario.email || "", celular: nuevoUsuario.celular || "", activo: nuevoUsuario.activo === true }';
 assert.ok(old.split(raw).length===2,'Registration response anchor drift');
 const next=old.replace(raw,safe);
 const candidate=source.slice(0,start)+next+source.slice(end);
 assert.ok(candidate.replace(next,()=>old)===source,'Unrelated bytes changed');
 assert.ok(JSON.stringify([...routeDispatchInventory(candidate)])===JSON.stringify([...routeDispatchInventory(source)]),'Route inventory drift');
 verifyTrialCandidateSyntax(candidate);
 return {candidate,inputSha256,candidateSha256:sha(candidate),approvedForDeploy:false,sourceExported:false};
}
