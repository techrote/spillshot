// Tests the actual game entry's accessibility live-region mutations through
// a CPU DOM double. This does not simulate a screen reader or real browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
class Element {
 constructor(id,tag){this.id=id;this.dataset={};this.style={};this.listeners={};this._hidden=/\shidden(?:\s|>)/.test(tag);this._text='';this.textWrites=[];this.hiddenWrites=[];this.disabled=false;this.value='32';}
 set textContent(v){this._text=String(v);this.textWrites.push(this._text);}
 get textContent(){return this._text;}
 set hidden(v){this._hidden=Boolean(v);this.hiddenWrites.push(this._hidden);}
 get hidden(){return this._hidden;}
 addEventListener(name,cb){(this.listeners[name]??=[]).push(cb);}
 dispatch(name,e={}){for(const cb of this.listeners[name]??[])cb(e);}
 getBoundingClientRect(){return{left:0,top:0,width:960,height:660};}
}
test('actual ordinary cargo recovery publishes a stable terminal status once, then cleanly resets',async()=>{
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 const nodes=new Map([...html.matchAll(/<[^<>]*\bid="([^"]+)"[^<>]*>/g)].map(m=>[m[1],new Element(m[1],m[0])]));
 const canvas=nodes.get('yard');canvas.width=960;canvas.height=660;
 canvas.getContext=()=>new Proxy({measureText:t=>({width:t.length*8}),createLinearGradient:()=>({addColorStop(){}})},{get(t,k){return k in t?t[k]:()=>{};}});
 let frame,ms=0;const win=new Element('window','');win.devicePixelRatio=1;
 win.localStorage={getItem:()=>null,setItem:()=>{}};
 const perf=globalThis.performance;globalThis.performance={now:()=>ms};
 globalThis.location={search:'?mode=sluice&render=canvas'};
 globalThis.document={querySelector:s=>nodes.get(s.slice(1)),querySelectorAll:()=>[]};globalThis.window=win;globalThis.requestAnimationFrame=cb=>{frame=cb;};
 try{
  await import('../src/game.js');
  const tick=()=>{ms+=1000/60;frame(ms);},state=()=>JSON.parse(canvas.dataset.recovery);
  const result=nodes.get('result'),status=nodes.get('status');
  tick();assert.equal(result.hidden,true);
  const pristine=state();
  nodes.get('demo-direct').dispatch('click');
  for(let n=0;!state().result&&n<1200;n++)tick();
  assert.equal(state().result?.kind,'success');
  const finished=canvas.dataset.recovery,score=state().result.score;
  assert.equal(score,150);assert.equal(result.hidden,false);
  assert.match(result.textContent,/Yard cleared!/);assert.match(status.textContent,/All cargo settled/);
  const recorded=[result.textWrites.length,result.hiddenWrites.length,status.textWrites.length];
  for(let n=0;n<120;n++)tick();
  assert.equal(canvas.dataset.recovery,finished);
  const extra=[result.textWrites.length-recorded[0],result.hiddenWrites.length-recorded[1],status.textWrites.length-recorded[2]];
  console.log(JSON.stringify({stableFrames:120,extraLiveRegionMutations:extra,score}));
  assert.deepEqual(extra,[0,0,0],'stable terminal frames must not rewrite live regions');
  nodes.get('reset').dispatch('click');tick();assert.deepEqual(state(),pristine);
  assert.equal(result.hidden,true);assert.equal(result.textContent,'');assert.match(status.textContent,/Ready/);
 }finally{globalThis.performance=perf;delete globalThis.location;delete globalThis.document;delete globalThis.window;delete globalThis.requestAnimationFrame;}
});
