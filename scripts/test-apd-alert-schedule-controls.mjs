import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {hasInsignePlannerAccess} from './apd-insigne-planner-entitlement.mjs';

const source=readFileSync(new URL('../apd_comparador_panel.mjs',import.meta.url),'utf8');
const start=source.indexOf('window.APD_renderAlertScheduleControls=');
const end=source.indexOf('\n};',start)+3;
assert.ok(start>=0&&end>start,'schedule control renderer must exist');
const renderer=source.slice(start,end);
const now=Date.now();
const started_at=new Date(now-60_000).toISOString();
const expires=new Date(now+86_400_000).toISOString();
const plan={ok:true,access_active:true,plan:{code:'COMPLETO'},subscription:{
 plan_code:'COMPLETO',status:'ACTIVE',source:'fixture',started_at,current_period_ends_at:expires
}};

class Element {
 constructor(tag='div',classes='',text=''){this.tagName=tag.toUpperCase();this.className=classes;this.textContent=text;this.children=[];this.attributes={};this.listeners={};this.hidden=false;this.disabled=false;this.classList={toggle:(name,on)=>{this[name]=on;}};}
 append(...items){for(const item of items)this.appendChild(item);}
 replaceChildren(...items){this.children=[];this.append(...items);}
 appendChild(item){this.children.push(item);item.parentElement=this;return item;}
 addEventListener(name,handler){this.listeners[name]=handler;}
 setAttribute(name,value){this.attributes[name]=String(value);}
 focus(){this.focused=true;}
 click(){this.listeners.click?.();}
 querySelector(selector){if(selector===' .apd-schedule-switch')selector='.apd-schedule-switch';for(const child of this.children){if(selector.startsWith('.')&&child.className.split(/\s+/).includes(selector.slice(1)))return child;const found=child.querySelector(selector);if(found)return found;}return null;}
}
function mount({profile,total=2,visible=2,active=false,authorized=true}){
 const host=new Element();
 const calls=[];
 const window={APD_setAlertScheduleFilter:value=>calls.push(value)};
 const document={getElementById:id=>id==='apd-alert-schedule-controls'?host:null,querySelector:()=>null};
 const node=(tag,classes,text)=>new Element(tag,classes,text);
 const button=(label,onClick,classes='btn')=>{const el=new Element('button',classes,label);el.addEventListener('click',onClick);return el;};
 const entitlement=authorized?hasInsignePlannerAccess:()=>false;
 const context=vm.createContext({window,document,scheduleControls:host,node,button,hasInsignePlannerAccess:entitlement,loadPrivatePlanner:()=>profile});
 new vm.Script(renderer).runInContext(context);
 window.APD_renderAlertScheduleControls({planInfo:plan,total,visible,active});
 return {host,calls,window};
}

test('authorized plan shows an accessible schedule switch and clicking toggles the alert filter',()=>{
 const h=mount({profile:{jobs:[{days:[1],start:'07:00',end:'12:00'}]},active:false});
 const toggle=h.host.querySelector('.apd-schedule-switch');
 assert.ok(toggle);
 assert.equal(h.host.hidden,false);
 assert.equal(toggle.attributes.role,'switch');
 assert.equal(toggle.attributes['aria-checked'],'false');
 assert.equal(toggle.disabled,false);
 toggle.click();
 assert.deepEqual(h.calls,[true]);
});

test('missing workload keeps the switch visible but disabled with an edit action',()=>{
 const h=mount({profile:{jobs:[]}});
 const toggle=h.host.querySelector('.apd-schedule-switch');
 assert.ok(toggle);
 assert.equal(toggle.disabled,true);
 assert.equal(toggle.attributes['aria-checked'],'false');
 assert.ok(h.host.querySelector('.apd-schedule-edit'));
});

test('unverified entitlement hides the schedule switch and fails closed',()=>{
 const h=mount({profile:{jobs:[{days:[1],start:'07:00',end:'12:00'}]},authorized:false});
 assert.equal(h.host.hidden,true);
 assert.equal(h.host.querySelector('.apd-schedule-switch'),null);
 assert.deepEqual(h.calls,[]);
});
