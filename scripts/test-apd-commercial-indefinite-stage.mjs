import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stageCommercialIndefiniteAccess} from './apd-commercial-indefinite-stage.mjs';
function verifyIndefiniteGrant(policy,core,gate,stage){
 const gateStart=gate.indexOf('export function channelAllowedFromResolved('),gateEnd=gate.indexOf('\nexport function stageChannelEntitlementAudit(',gateStart);
 assert.ok(gateStart>=0&&gateEnd>gateStart);
 const named=gate.slice(gateStart,gateEnd).replace('export function channelAllowedFromResolved(','function apdChannelAllowedAuditV1(');
 const source=policy.replace(/^export /gm,'')+'\n'+core.replace(/^export /gm,'')+'\n'+named;
 const {candidate,gates,deployable,unrelatedBytesPreserved}=stage(source);
 assert.equal(gates,1);assert.equal(deployable,false);assert.equal(unrelatedBytesPreserved,true);
 const api=new Function(candidate+'\nreturn {APD_OFFER,resolveCommercialAccess,commercialAccessCore,checkoutDecision,apdChannelAllowedAuditV1};')();
 const now=Date.parse('2026-12-04T23:00:00Z');
 const grant={user_id:'fixture',plan_code:'COMPLETO',status:'ACTIVE',source:'manual_complete_indefinite',started_at:'2026-12-04T00:00:00Z',current_period_ends_at:null,trial_ends_at:null,mercadopago_preapproval_id:null};
 const legacy={...grant,plan_code:'INSIGNE',source:'manual_admin_grant'};
 const c=api.commercialAccessCore({resolveAccess:api.resolveCommercialAccess,offer:api.APD_OFFER,legacyChoose:rows=>rows[0]||null,legacyActive:r=>r?.subscription?.status==='ACTIVE',normalizePlan:p=>p,normalizeSub:s=>s,legacyFallback:code=>({code})});
 const catalog=['FREE','COMPLETO','TRIAL_14D'].map(code=>c.preset(code));
 const resolved=row=>({plan:{code:row.plan_code},subscription:row});
 const access=row=>api.resolveCommercialAccess({authenticated:true,historyVerified:true,subscription:row,now});
 const cases=[
  ['valid grant',grant,true],
  ['lowercase status', {...grant,status:'active'},true],
  ['ordinary paid null expiry',{...grant,source:'mercadopago_checkout'},false],
  ['wrong plan',{...grant,plan_code:'TRIAL_14D'},false],
  ['inactive',{...grant,status:'INACTIVE'},false],
  ['paused',{...grant,status:'PAUSED'},false],
  ['future',{...grant,started_at:'2027-01-01T00:00:00Z'},false],
  ['bad date',{...grant,started_at:'yesterday'},false],
  ['missing user',{...grant,user_id:null},false],
  ['payment reference',{...grant,mercadopago_preapproval_id:'fixture'},false],
  ['finite end with grant source',{...grant,current_period_ends_at:'2027-01-01T00:00:00Z'},false],
  ['trial end with grant source',{...grant,trial_ends_at:'2027-01-01T00:00:00Z'},false]
 ];
 for(const [label,row,want] of cases){
  assert.equal(access(row).complete,want,label);
  assert.equal(c.isActive(resolved(row),now),want,label);
  for(const channel of ['telegram','whatsapp'])assert.equal(api.apdChannelAllowedAuditV1(resolved(row),'fixture',channel,r=>c.isActive(r,now),now),want,label);
 }
 assert.equal(c.choose([legacy,grant],now),grant);
 assert.equal(c.resolve({catalog,rows:[legacy,grant],account:{id:'fixture',activo:true},now}).plan.code,'COMPLETO');
 assert.equal(c.completeAccess(resolved(grant),now),true);
 assert.equal(access(grant).price_ars,0);
 assert.equal(access(grant).expiresAt,null);
 assert.equal(api.checkoutDecision({authenticated:true,historyVerified:true,access:access(grant),target:'COMPLETO',price:2000}).allowed,false);
 assert.equal(api.apdChannelAllowedAuditV1(resolved(grant),'other','whatsapp',()=>true,now),false);
 assert.throws(()=>c.choose([grant,grant],now));
 assert.throws(()=>c.choose([grant,{...legacy,mercadopago_preapproval_id:'fixture'}],now));
 assert.throws(()=>c.resolve({catalog,rows:[{...grant,user_id:'other'}],account:{id:'fixture',activo:true},now}));
 const paid={...grant,source:'mercadopago_checkout',current_period_ends_at:'2027-01-01T00:00:00Z'};
 const trial={...grant,plan_code:'TRIAL_14D',source:'trial_complete_14d',trial_ends_at:'2026-12-18T00:00:00Z'};
 for(const row of [paid,trial]){assert.equal(access(row).complete,true);assert.equal(c.isActive(resolved(row),now),true);assert.equal(api.apdChannelAllowedAuditV1(resolved(row),'fixture','whatsapp',r=>c.isActive(r,now),now),true);}
 return {matrix:cases.length,additionalChecks:12};
}

test('indefinite Complete grants have verified no-payment access and preserve legacy contracts',()=>{const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');verifyIndefiniteGrant(read('./apd-commercial-policy.mjs'),read('./apd-commercial-access-core.mjs'),read('./apd-channel-entitlement-audit-stage.mjs'),stageCommercialIndefiniteAccess);});
