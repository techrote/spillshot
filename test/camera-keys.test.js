import test from 'node:test';
import assert from 'node:assert/strict';
import {cameraKey,CAMERA_KEY_HELP} from '../src/camera-keys.js';
import {createCamera,cameraView,HOME} from '../src/camera3d.js';
import {readFile} from 'node:fs/promises';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b);
const key=(k,extra={})=>({...extra,key:k});
test('keyboard-only camera orbit, pan, zoom and Home use existing projection with no game input',()=>{
 const c=createCamera(),width=960,height=660;
 assert.match(CAMERA_KEY_HELP,/Shift\+arrows pan/);
 const original=c.target;
 assert.ok(cameraKey(c,key('ArrowRight'),width,height));
 assert.ok(cameraKey(c,key('ArrowDown'),width,height));
 assert.notEqual(c.target.theta,original.theta);assert.notEqual(c.target.phi,original.phi);
 assert.deepEqual(c.target.pivot,original.pivot);
 c.step(12);
 const v=cameraView(c.display,width,height),point={x:2,y:1,z:3},before=v.project(point);
 assert.ok(cameraKey(c,key('ArrowLeft',{shiftKey:true}),width,height));
 assert.ok(cameraKey(c,key('ArrowUp',{shiftKey:true}),width,height));
 const after=cameraView(c.target,width,height).project(point);
 near(after.x,before.x-height*.055);near(after.y,before.y-height*.055);
 const angle=c.target.theta,tilt=c.target.phi;
 assert.ok(cameraKey(c,key('+',{shiftKey:true}),width,height));assert.ok(c.target.radius<1);
 assert.ok(cameraKey(c,key('-'),width,height));near(c.target.radius,1);
 near(c.target.theta,angle);near(c.target.phi,tilt);
 assert.ok(cameraKey(c,key('Home'),width,height));assert.deepEqual(c.target,HOME);
});
test('frozen camera, composition, browser modifiers, unknown and invalid dimensions never navigate',()=>{
 const c=createCamera(),base=c.target;
 for(const e of [key('ArrowRight',{ctrlKey:true}),key('ArrowRight',{altKey:true}),key('ArrowRight',{metaKey:true}),
  key('ArrowRight',{isComposing:true}),key('Home',{shiftKey:true}),key(' '),key('Tab'),key('r'),key('Escape'),key('toString')]){
  assert.equal(cameraKey(c,e,960,660),false);assert.deepEqual(c.target,base);
 }
 assert.equal(cameraKey(c,key('ArrowLeft'),0,660),false);
 assert.equal(cameraKey(c,key('+'),960,NaN),false);
 c.freeze();for(const k of ['ArrowRight','ArrowUp','+','-','Home']){
  assert.equal(cameraKey(c,key(k),960,660),false);assert.deepEqual(c.target,base);
 }
});
test('production game entry keeps keyboard on fixed Canvas fallback untouched',async()=>{
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 class Element{
  constructor(id,tag){this.id=id;this.dataset={};this.style={};this.listeners={};this.hidden=/\shidden(?:\s|>)/.test(tag);this.disabled=false;this.textContent='';this.value='32';}
  addEventListener(name,cb){(this.listeners[name]??=[]).push(cb);}
  dispatch(name,e={}){for(const cb of this.listeners[name]??[])cb(e);}
  getBoundingClientRect(){return{left:0,top:0,width:960,height:660};}
 }
 const nodes=new Map([...html.matchAll(/<[^<>]*\bid="([^"]+)"[^<>]*>/g)].map(m=>[m[1],new Element(m[1],m[0])]));
 const canvas=nodes.get('yard');canvas.width=960;canvas.height=660;
 canvas.getContext=()=>new Proxy({measureText:t=>({width:t.length*8}),createLinearGradient:()=>({addColorStop(){}})},{get(t,k){return k in t?t[k]:()=>{};}});
 let frame;const win=new Element('window','');win.devicePixelRatio=1;win.localStorage={getItem:()=>null,setItem:()=>{}};
 globalThis.location={search:'?mode=double-dispatch&render=canvas'};globalThis.document={querySelector:s=>nodes.get(s.slice(1)),querySelectorAll:()=>[]};
 globalThis.window=win;globalThis.requestAnimationFrame=cb=>{frame=cb;};
 try{
  await import('../src/game.js');frame(16);
  const before=canvas.dataset.recovery,structure=canvas.dataset.structure;
  assert.equal(canvas.dataset.renderer,'canvas2d');assert.equal(nodes.get('camera-key-help').hidden,true);
  let prevented=0;
  for(const k of ['ArrowRight','ArrowUp','+','-','Home'])canvas.dispatch('keydown',{key:k,preventDefault(){prevented++;}});
  frame(32);assert.equal(prevented,0);assert.equal(canvas.dataset.recovery,before);assert.equal(canvas.dataset.structure,structure);
 }finally{delete globalThis.location;delete globalThis.document;delete globalThis.window;delete globalThis.requestAnimationFrame;}
});
