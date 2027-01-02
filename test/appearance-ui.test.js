// Production game module/control wiring on a CPU DOM double. Not a browser,
// rendered frame or native backend receipt.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {APPEARANCE_KEY,APPEARANCE_DEFAULT,APPEARANCE_TOGGLES} from '../src/appearance.js';
class Element {
 constructor(id){this.id=id;this.dataset={};this.style={};this.listeners={};this.hidden=false;this.disabled=false;this.textContent='';this.value='32';}
 addEventListener(name,cb){(this.listeners[name]??=[]).push(cb);}
 dispatch(name,e={}){for(const cb of this.listeners[name]??[])cb(e);}
 getBoundingClientRect(){return{left:0,top:0,width:960,height:660};}
}
test('actual game UI initializes saved look, stores changes and restores defaults independently of yard and campaign',async()=>{
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 const nodes=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element(m[1])]));
 const canvas=nodes.get('yard');canvas.width=960;canvas.height=660;
 canvas.getContext=()=>new Proxy({measureText:t=>({width:t.length*8}),createLinearGradient:()=>({addColorStop(){}})},{get(t,k){return k in t?t[k]:()=>{};}});
 const campaignKey='spillshot-campaign-v1',initialCampaign=JSON.stringify({tower:{shots:1,score:150}});
 const values={...APPEARANCE_DEFAULT,look:'exhibit',shadows:false,materialPrints:false};
 const save=new Map([[APPEARANCE_KEY,JSON.stringify({version:1,values})],[campaignKey,initialCampaign]]);
 let blocked=false,frame,ms=0;const window=new Element('window');window.devicePixelRatio=1;
 window.localStorage={getItem:k=>save.get(k),setItem:(k,v)=>{if(blocked)throw Error('private storage');save.set(k,v);}};
 const perf=globalThis.performance;globalThis.performance={now:()=>ms};
 globalThis.location={search:'?render=canvas'};
 globalThis.document={querySelector:s=>nodes.get(s.slice(1)),querySelectorAll:()=>[]};globalThis.window=window;globalThis.requestAnimationFrame=cb=>{frame=cb;};
 try{
  await import('../src/game.js');
  const tick=()=>{ms+=1000/60;frame(ms);};tick();
  const unchanged=[canvas.dataset.recovery,canvas.dataset.structure,canvas.dataset.campaign];
  assert.equal(nodes.get('fx-look').value,'exhibit');
  assert.equal(nodes.get('fx-shadows').checked,false);assert.equal(nodes.get('fx-materialPrints').checked,false);
  assert.match(nodes.get('fx-storage-status').textContent,/restored/i);
  nodes.get('fx-look').dispatch('change',{target:{value:'foundry'}});
  nodes.get('fx-shadows').dispatch('change',{target:{checked:true}});
  assert.deepEqual(JSON.parse(save.get(APPEARANCE_KEY)).values,{...values,look:'foundry',shadows:true});
  nodes.get('fx-reset').dispatch('click');tick();
  assert.equal(nodes.get('fx-look').value,'workshop');
  assert.ok(APPEARANCE_TOGGLES.every(k=>nodes.get('fx-'+k).checked===true));
  assert.deepEqual(JSON.parse(save.get(APPEARANCE_KEY)).values,APPEARANCE_DEFAULT);
  assert.equal(save.get(campaignKey),initialCampaign);
  assert.deepEqual([canvas.dataset.recovery,canvas.dataset.structure,canvas.dataset.campaign],unchanged);
  blocked=true;nodes.get('fx-shadows').dispatch('change',{target:{checked:false}});
  assert.match(nodes.get('fx-storage-status').textContent,/this visit only/i);
  assert.equal(save.get(campaignKey),initialCampaign);
 }finally{globalThis.performance=perf;delete globalThis.location;delete globalThis.document;delete globalThis.window;delete globalThis.requestAnimationFrame;}
});
