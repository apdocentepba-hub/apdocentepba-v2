// Candidate-only WhatsApp sweep gate. Caller must supply a verified source.
import assert from 'node:assert/strict';
import {channelAllowedFromResolved} from './apd-channel-entitlement-audit-stage.mjs';
export function stageWhatsAppSweepEntitlement(source){
 const anchor='async function runWhatsAppAlertsSweep(env, options = {}) {';
 assert.equal(source.split(anchor).length,2,'Unknown WhatsApp sweep');
 assert.ok(!source.includes('apdWhatsAppSweepChannelAllowedV1'),'Already staged');
 const start=source.indexOf(anchor),end=source.indexOf('\n__name(',start);
 assert.ok(end>start,'Missing sweep boundary');
 const old=source.slice(start,end);
 const phone=['      if (!String(user?.celular || "").trim()) {','        skippedCount++;','        continue;','      }'].join('\n');
 assert.equal(old.split(phone).length,2,'Phone guard drift');
 assert.ok(!old.includes('resolvedPlanForWhatsApp'),'Existing plan gate: reconcile explicitly');
 const guard=['      const resolvedPlanForWhatsApp = await resolverPlanUsuario(env, userId).catch(() => null);','      if (!apdWhatsAppSweepChannelAllowedV1(resolvedPlanForWhatsApp, userId, "whatsapp", isPlanActivo)) {','        skippedCount++;','        continue;','      }',''].join('\n');
 const next=old.replace(phone,guard+phone);
 const prefix=channelAllowedFromResolved.toString().replace('function channelAllowedFromResolved(','function apdWhatsAppSweepChannelAllowedV1(')+'\n';
 assert.ok(prefix.startsWith('function apdWhatsAppSweepChannelAllowedV1('),'Helper drift');
 const candidate=prefix+source.slice(0,start)+next+source.slice(end);
 assert.equal(candidate.slice(prefix.length).replace(next,()=>old),source,'Unrelated bytes changed');
 return {candidate,deployable:false,unrelatedBytesPreserved:true};
}
