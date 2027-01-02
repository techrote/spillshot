// Actual game entry and controls through a CPU DOM/Canvas double. Not browser or visual evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {STAGES,RECORD_KEY} from '../src/campaign.js';
class Element {
 constructor(id,tag){this.id=id;this.dataset={};this.style={};this.listeners={};this.hidden=/\shidden(?:\s|>)/.test(tag);this.disabled=false;this.textContent='';this.value='32';}
 addEventListener(name,cb){(this.listeners[name]??=[]).push(cb);}
 dispatch(name,e={}){for(const cb of this.listeners[name]??[])cb(e);}
 getBoundingClientRect(){return{left:0,top:0,width:960,height:660};}
}
test('ordinary Ninth Yard UI transfers both pods, completes clean dispatch and full campaign, retry restores stock',async()=>{
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 const nodes=new Map([...html.matchAll(/<[^<>]*\bid="([^"]+)"[^<>]*>/g)].map(m=>[m[1],new Element(m[1],m[0])]));
 const canvas=nodes.get('yard');canvas.width=960;canvas.height=660;
 canvas.getContext=()=>new Proxy({measureText:t=>({width:t.length*8}),createLinearGradient:()=>({addColorStop(){}})},{get(t,k){return k in t?t[k]:()=>{};}});
 const prior=Object.fromEntries(STAGES.slice(0,-1).map(s=>[s.id,{shots:2,score:100}]));
 const save=new Map([[RECORD_KEY,JSON.stringify(prior)]]);
 let frame,ms=0;const window=new Element('window','');window.devicePixelRatio=1;
 window.localStorage={getItem:k=>save.get(k),setItem:(k,v)=>save.set(k,v)};
 const perf=globalThis.performance;globalThis.performance={now:()=>ms};globalThis.location={search:'?mode=double-dispatch&render=canvas'};
 globalThis.document={querySelector:s=>nodes.get(s.slice(1)),querySelectorAll:()=>[]};globalThis.window=window;globalThis.requestAnimationFrame=cb=>{frame=cb;};
 try{
  await import('../src/game.js');
  const tick=()=>{ms+=1000/60;frame(ms);},state=()=>JSON.parse(canvas.dataset.recovery),relay=()=>JSON.parse(canvas.dataset.relay);
  const until=fn=>{for(let n=0;!fn()&&n<1200;n++)tick();assert.ok(fn());};
  tick();const pristine=state(),structure=canvas.dataset.structure;
  assert.equal(nodes.get('level-picker').value,'double-dispatch');assert.equal(nodes.get('mode-title').textContent,'THE DOUBLE DISPATCH');
  assert.equal(nodes.get('demo-direct').textContent,'Try: nudge Amber');assert.equal(nodes.get('demo-latch').textContent,'Try: nudge Teal');
  assert.equal(nodes.get('demo-extra').hidden,true);assert.equal(nodes.get('relay-progress').textContent,'0 / 2 stages');
  assert.match(nodes.get('campaign-summary').textContent,/8\/9 yards/);
  nodes.get('demo-latch').dispatch('click');until(()=>state().recovered===1&&relay().completed===1);
  assert.equal(state().pods[1].status,'recovered');assert.deepEqual(state().pods[0],pristine.pods[0]);
  assert.equal(nodes.get('demo-latch').disabled,true);assert.equal(nodes.get('relay-progress').textContent,'1 / 2 stages');
  nodes.get('demo-direct').dispatch('click');until(()=>state().result?.kind==='success');
  assert.equal(state().result.score,225);assert.equal(relay().state,'complete');assert.equal(nodes.get('relay-progress').textContent,'2 / 2 stages');
  assert.match(nodes.get('structure-status').textContent,/Guide rails: INTACT/);
  assert.match(nodes.get('campaign-summary').textContent,/Campaign complete · 9\/9 yards/);
  assert.match(nodes.get('next-stage').textContent,/Replay campaign/);assert.equal(nodes.get('next-stage').href,'?mode=tower');
  assert.deepEqual(JSON.parse(save.get(RECORD_KEY))['double-dispatch'],{shots:2,score:225});
  nodes.get('reset').dispatch('click');tick();assert.deepEqual(state(),pristine);assert.equal(canvas.dataset.structure,structure);
  assert.equal(relay().completed,0);assert.equal(nodes.get('relay-progress').textContent,'0 / 2 stages');
  assert.deepEqual(JSON.parse(save.get(RECORD_KEY))['double-dispatch'],{shots:2,score:225});
 }finally{globalThis.performance=perf;delete globalThis.location;delete globalThis.document;delete globalThis.window;delete globalThis.requestAnimationFrame;}
});
