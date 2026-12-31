// CPU-only DOM/Canvas contract, not an actual browser or visual qualification.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
class Element {
 constructor(id){this.id=id;this.dataset={};this.style={};this.listeners={};this.hidden=false;this.disabled=false;this.textContent='';this.value='32';}
 addEventListener(name,cb){(this.listeners[name]??=[]).push(cb);}
 dispatch(name,e={}){for(const cb of this.listeners[name]??[])cb(e);}
 getBoundingClientRect(){return{left:0,top:0,width:960,height:660};}
}
test('tower game UI launches a real pier shot, records best, offers next stage and keeps best on retry',async()=>{
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 const nodes=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element(m[1])]));
 const canvas=nodes.get('yard');canvas.width=960;canvas.height=660;
 canvas.getContext=()=>new Proxy({measureText:t=>({width:t.length*8}),createLinearGradient:()=>({addColorStop(){}})},{get(t,k){return k in t?t[k]:()=>{};}});
 let frame,ms=0,save={};const window=new Element('window');window.devicePixelRatio=1;
 window.localStorage={getItem:k=>save[k],setItem:(k,v)=>{save[k]=v;}};
 const perf=globalThis.performance;
 globalThis.performance={now:()=>ms};
 globalThis.location={search:'?mode=tower'};
 globalThis.document={querySelector:s=>nodes.get(s.slice(1)),querySelectorAll:()=>[]};
 globalThis.window=window;globalThis.requestAnimationFrame=cb=>{frame=cb;};
 try{
  await import('../src/game.js');
  const state=()=>JSON.parse(canvas.dataset.campaign);
  const tick=()=>{ms+=1000/60;frame(ms);};
  tick();assert.equal(state().active,'tower');assert.equal(nodes.get('tower-panel').hidden,false);
  assert.equal(nodes.get('next-stage').hidden,true);
  nodes.get('demo-pier').dispatch('click');
  let i=0;while(!state().towerOutcome&&i++<1500)tick();
  assert.deepEqual(state().towerOutcome,{kind:'success',shots:1,score:150});
  assert.deepEqual(state().records,{tower:{shots:1,score:150}});
  assert.equal(nodes.get('next-stage').href,'?mode=salvage');assert.equal(nodes.get('next-stage').hidden,false);
  assert.match(nodes.get('campaign-progress').textContent,/Breaking Yard: 150 pts/);
  nodes.get('reset').dispatch('click');assert.equal(state().towerOutcome,null);assert.equal(state().towerShots,0);
  assert.deepEqual(state().records,{tower:{shots:1,score:150}});assert.equal(nodes.get('next-stage').hidden,true);
  nodes.get('level-picker').value='sluice';nodes.get('level-picker').dispatch('change');assert.equal(location.href,'?mode=sluice');
 }finally{
  globalThis.performance=perf;delete globalThis.location;delete globalThis.document;delete globalThis.window;delete globalThis.requestAnimationFrame;
 }
});
