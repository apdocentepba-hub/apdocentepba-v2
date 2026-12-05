import test from 'node:test';
import assert from 'node:assert/strict';
import {createScheduleBellView} from './apd-schedule-bell-view.mjs';
const node=()=>({children:[],attributes:{},hidden:true,disabled:false,setAttribute(k,v){this.attributes[k]=v;},addEventListener(k,v){this[k]=v;},replaceChildren(...n){this.children=n;}});
test('bell displays only confirmed state, blocks duplicate writes and allows disable',async()=>{
 const old=globalThis.document;globalThis.document={createElement:node};
 try{
  let record=null,allowed=true,current=true,pending,writeCount=0;
  const host=node(),client={peek:()=>record,reload:async()=>record={enabled:false,revision:0},persist:enabled=>{writeCount++;return new Promise(resolve=>pending=()=>{record={enabled,revision:1};resolve(record);});}};
  const view=createScheduleBellView({host,client,isCurrent:()=>current,canEnable:()=>allowed});
  await view.reload();const first=host.children[0];assert.equal(first.attributes['aria-checked'],'false');
  const operation=first.click();assert.equal(host.children[0].disabled,true);await first.click();assert.equal(writeCount,1);pending();await operation;
  assert.equal(host.children[0].attributes['aria-checked'],'true');
  allowed=false;view.refresh();assert.equal(host.children[0].disabled,false);
  const disable=host.children[0].click();pending();await disable;assert.equal(host.children[0].disabled,true);
  view.dispose();assert.equal(host.hidden,true);assert.equal(host.children.length,0);
 }finally{globalThis.document=old;}
});
test('failed write is not presented as success; old session cannot repaint after dispose',async()=>{
 const old=globalThis.document;globalThis.document={createElement:node};
 try{
  const host=node();let record=null,current=true,finish;
  const client={peek:()=>record,reload:async()=>record={enabled:false,revision:0},persist:()=>{record=null;return Promise.reject(Error('ambiguous'));}};
  const view=createScheduleBellView({host,client,isCurrent:()=>current,canEnable:()=>true});
  await view.reload();await host.children[0].click();assert.equal(host.children[0].disabled,true);assert.match(host.children[1].textContent,/No se confirmó/);
  client.reload=()=>new Promise(r=>finish=r);const reload=view.reload();current=false;view.dispose();finish();await reload;assert.equal(host.children.length,0);
 }finally{globalThis.document=old;}
});
