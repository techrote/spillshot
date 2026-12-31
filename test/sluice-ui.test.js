// CPU DOM/Canvas contract check (not a browser or visual qualification).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
class Element {
 constructor(id){this.id=id;this.dataset={};this.style={};this.listeners={};this.hidden=false;this.disabled=false;this.textContent='';this.value='32';}
 addEventListener(name,cb){(this.listeners[name]??=[]).push(cb);}
 dispatch(name,e={}){for(const cb of this.listeners[name]??[])cb(e);}
 getBoundingClientRect(){return{left:0,top:0,width:960,height:660};}
}
test('ordinary sluice entry initializes, fires actual hint shots, shows real results and resets',async()=>{
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 const nodes=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element(m[1])]));
 const canvas=nodes.get('yard');canvas.width=960;canvas.height=660;
 const ctx=new Proxy({measureText:t=>({width:t.length*8}),createLinearGradient:()=>({addColorStop(){}})},{get(t,k){return k in t?t[k]:()=>{};}});
 canvas.getContext=()=>ctx;
 const doc={querySelector:s=>nodes.get(s.slice(1)),querySelectorAll:s=>s==='.recovery-only'?[nodes.get('salvage-help')]:[]};
 let frame,ms=0;const window=new Element('window');window.devicePixelRatio=1;
 const perf=globalThis.performance;
 globalThis.performance={now:()=>ms};
 globalThis.location={search:'?mode=sluice'};globalThis.document=doc;globalThis.window=window;globalThis.requestAnimationFrame=cb=>{frame=cb;};
 try{
  await import('../src/game.js');
  const state=()=>JSON.parse(canvas.dataset.recovery);
  const tick=()=>{ms+=1000/60;frame(ms);};
  const until=fn=>{let i=0;while(!fn()&&i++<1500)tick();assert.ok(fn(),'UI reached state');};
  tick();const pristine=state();
  assert.equal(canvas.dataset.ready,'true');assert.equal(canvas.dataset.solver,'JavaScript reference');assert.match(nodes.get('fluid-status').textContent,/JavaScript reference/);assert.equal(pristine.fluid.escaped,0);
  assert.match(nodes.get('mode-title').textContent,/SLUICE/);assert.equal(nodes.get('fluid-panel').hidden,false);
  nodes.get('demo-latch').dispatch('click');assert.equal(state().shots,1);assert.equal(state().fluid.open,false);
  until(()=>state().result?.kind==='success');
  assert.equal(state().fluid.contacts,0);assert.match(nodes.get('result').textContent,/150 points/);
  assert.match(nodes.get('structure-status').textContent,/released/);assert.match(nodes.get('fluid-status').textContent,/Breached/);
  nodes.get('reset').dispatch('click');assert.deepEqual(state(),pristine);
  nodes.get('demo-direct').dispatch('click');until(()=>state().result?.kind==='success');
  assert.equal(state().fluid.escaped,0);assert.equal(state().fluid.contacts,2);
  assert.match(nodes.get('result').textContent,/150 points/);assert.match(nodes.get('structure-status').textContent,/supported/);
 }finally{
  globalThis.performance=perf;delete globalThis.location;delete globalThis.document;delete globalThis.window;delete globalThis.requestAnimationFrame;
 }
});
