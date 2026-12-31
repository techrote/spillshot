import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {mkdtemp,readFile,rm,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';

const chrome=process.env.CHROME_BIN||['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser'].find(existsSync);
assert.ok(chrome,'Chrome/Chromium is required for browser acceptance');
const root=await mkdtemp(join(tmpdir(),'spillshot-chrome-'));
let server,browser,ws,serial=0;
const pending=new Map(),exceptions=[],consoleErrors=[];
function launch(command,args){return spawn(command,args,{stdio:['ignore','pipe','pipe']});}
async function eventually(fn,label,timeout=20000){
 const start=Date.now();let lastError;
 while(Date.now()-start<timeout){
  try{const value=await fn();if(value)return value;}catch(e){lastError=e;}
  await sleep(85);
 }
 throw new Error('Timed out: '+label+(lastError?' ('+lastError.message+')':''));
}
function call(method,params={}){
 return new Promise((resolve,reject)=>{
  const id=++serial;
  pending.set(id,{resolve,reject});
  ws.send(JSON.stringify({id,method,params}));
  setTimeout(()=>{if(pending.has(id)){pending.delete(id);reject(new Error('CDP timeout: '+method));}},15000).unref();
 });
}
async function evaluate(expression){
 const message=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
 if(message.exceptionDetails)throw new Error('Page evaluation error: '+JSON.stringify(message.exceptionDetails));
 return message.result?.value;
}
async function dispatch(type,x,y,button='none',buttons=0){
 return call('Input.dispatchMouseEvent',{type,x,y,button,buttons,clickCount:type==='mouseMoved'?0:1});
}
async function begin(x,y){
 await dispatch('mouseMoved',x,y);
 await dispatch('mousePressed',x,y,'left',1);
}
async function move(x,y){await dispatch('mouseMoved',x,y,'left',1);}
async function end(x,y){await dispatch('mouseReleased',x,y,'left',0);}
async function state(){return evaluate('({target:document.querySelector("#target").textContent,status:document.querySelector("#status").textContent})');}
function required(value,description){assert.ok(value,description);console.log('PASS '+description);}
try{
 server=launch(process.execPath,['tools/serve.mjs','0']);
 let serverText='';
 server.stdout.on('data',chunk=>{serverText+=String(chunk);});
 const url=await eventually(()=>serverText.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0],'test server ready');
 browser=launch(chrome,['--enable-unsafe-webgpu','--enable-features=Vulkan','--use-vulkan=swiftshader','--disable-vulkan-surface','--headless=new','--window-size=1280,900','--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-first-run','--no-default-browser-check','--remote-allow-origins=*','--remote-debugging-port=0','--user-data-dir='+root,'about:blank']);
 const portFile=join(root,'DevToolsActivePort');
 const port=Number((await eventually(async()=>existsSync(portFile)?(await readFile(portFile,'utf8')).split('\n')[0]:null,'Chrome DevTools port')).trim());
 const pages=await eventually(async()=>{const r=await fetch('http://127.0.0.1:'+port+'/json/list');return r.ok?await r.json():null;},'page endpoint');
 const page=pages.find(x=>x.type==='page');
 required(page?.webSocketDebuggerUrl,'CDP page target available');
 ws=new WebSocket(page.webSocketDebuggerUrl);
 await once(ws,'open');
 ws.addEventListener('message',event=>{
  const message=JSON.parse(event.data);
  if(message.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(message.params.type))consoleErrors.push(message.params.args.map(a=>a.value??a.description).join(' '));
  if(message.method==='Runtime.exceptionThrown')exceptions.push(message.params.exceptionDetails.text);
  if(message.id&&pending.has(message.id)){
   const handler=pending.get(message.id);pending.delete(message.id);
   message.error?handler.reject(new Error(JSON.stringify(message.error))):handler.resolve(message.result||{});
  }
 });
 await call('Page.enable');
 await call('Runtime.enable');


 const ready=async(mode)=>{
  await call('Page.navigate',{url:url+'/?mode=sluice&sim=js&render='+mode});
  await eventually(()=>evaluate('document.readyState==="complete"&&document.querySelector("#yard")?.dataset.ready==="true"'),'yard ready '+mode);
  await eventually(()=>evaluate('!!document.querySelector("#yard").dataset.fx'),'actual renderer draw');
  return evaluate('({kind:document.querySelector("#yard").dataset.renderer,fx:JSON.parse(document.querySelector("#yard").dataset.fx),state:JSON.parse(document.querySelector("#yard").dataset.recovery)})');
 };
 await mkdir('artifacts',{recursive:true});
 const capture=async(name)=>writeFile('artifacts/'+name+'.png',Buffer.from((await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
 const first=await ready('webgpu');
 console.log('actual backend',first.kind,'FX',JSON.stringify(first.fx));
 if(process.env.REQUIRE_WEBGPU==='1')assert.equal(first.kind,'webgpu');
 assert.ok(['webgpu','webgl2'].includes(first.kind));
 assert.equal(first.fx.look,'workshop');assert.ok(first.fx.litFaces>0&&first.fx.shadowPolygons>0&&first.fx.wetFaces>0);
 assert.equal(first.state.fluid.escaped,0);
 const look=async(name)=>{
   await evaluate(`(()=>{const e=document.querySelector("#fx-look");e.value=${JSON.stringify(name)};e.dispatchEvent(new Event("change"));})()`);
   await eventually(()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.fx).look==='+JSON.stringify(name)),'look switched '+name);
 };
 await evaluate('document.querySelector("#render-options").open=true;document.querySelector("#yard").scrollIntoView({block:"center"})');
 await capture('look-workshop-'+first.kind);
 for(const name of ['foundry','exhibit','classic']){
  await look(name);
  const now=await evaluate('({fx:JSON.parse(document.querySelector("#yard").dataset.fx),state:JSON.parse(document.querySelector("#yard").dataset.recovery)})');
  assert.deepEqual(now.state,first.state,'appearance switch cannot mutate sealed physics');
  assert.equal(now.fx.litFaces>0,name!=='classic');
  assert.equal(now.fx.shadowPolygons>0,name!=='classic');
  await capture('look-'+name+'-'+first.kind);
 }
 await look('foundry');
 await evaluate('document.querySelector("#fx-shadows").click()');
 await eventually(()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.fx).shadowPolygons===0'),'shadow toggle skips generated polys');
 assert.deepEqual(await evaluate('JSON.parse(document.querySelector("#yard").dataset.recovery)'),first.state);
 await capture('look-foundry-shadows-off-'+first.kind);
 await evaluate('document.querySelector("#fx-shadows").click();document.querySelector("#demo-latch").click()');
 await eventually(()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.recovery).result?.kind==="success"'),'actual wet gate recovery',18000);
 const won=await evaluate('JSON.parse(document.querySelector("#yard").dataset.recovery)');
 assert.equal(won.result.score,150);assert.equal(won.result.shots,1);assert.equal(won.fluid.contacts,0);
 await capture('look-foundry-recovered-'+first.kind);
 console.log('PASS actual app look controls, sealed state unchanged, actual gate recovery 150');
 const gl=await ready('webgl');assert.equal(gl.kind,'webgl2');assert.deepEqual(gl.state,first.state);
 assert.equal(gl.fx.look,'workshop');assert.equal(gl.fx.shadowPolygons,first.fx.shadowPolygons);
 // Actual framebuffer control: project a known real caster silhouette off
 // the caster and onto a receiving floor, with and without the effect.
 const pixelFixture=async(kind)=>{
  await evaluate(`(async()=>{
   document.querySelector('#look-fixture')?.remove();
   const canvas=document.createElement('canvas');canvas.id='look-fixture';canvas.width=canvas.height=256;
   canvas.style='position:fixed;left:0;top:0;width:256px;height:256px;aspect-ratio:auto;z-index:10000';document.body.append(canvas);window.scrollTo(0,0);
   const {createGpuYardRenderer}=await import('/src/webgpu-yard.js');const {createYardRenderer}=await import('/src/webgl-yard.js');
   window.lookFixture=${kind==='webgpu'?'await createGpuYardRenderer(canvas,navigator.gpu)':'createYardRenderer(canvas)'};
   if(!window.lookFixture)throw Error('renderer unavailable');
   const box=(x,y,z,X,Y,Z,material,color)=>({min:{x,y,z},max:{x:X,y:Y,z:Z},material,color});
   const floor=box(-.9,-.1,-.9,.9,0,.9,'floor','#91aca9');
   const caster=box(-.15,.05,-.1,.15,.7,.1,'steel','#e18b40');
   const matrix=new Float32Array([1,0,0,0,0,0,-.3,0,0,1,0,0,0,0,0,1]);
   window.lookDraw=(look,shadows)=>window.lookFixture.draw({solids:[floor,caster],lines:[]},{matrix},0,{look,shadows,optics:false,outlines:false});
   return true;
  })()`);
  const sample=async(look,shadows)=>{
   const fx=await evaluate('window.lookDraw('+JSON.stringify(look)+','+shadows+')');await sleep(180);
   const png=(await call('Page.captureScreenshot',{format:'png',clip:{x:0,y:0,width:256,height:256,scale:1},captureBeyondViewport:false})).data;
   const pixels=await evaluate(`(async()=>{const data=await(await fetch('data:image/png;base64,${png}')).blob();const im=await createImageBitmap(data);const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);return [[57,177],[198,70],[128,128]].map(([x,y])=>Array.from(ctx.getImageData(x,y,1,1).data).slice(0,3))})()`);
   return {fx,pixels};
  };
  const off=await sample('foundry',false),on=await sample('foundry',true),workshop=await sample('workshop',false);
  const delta=(a,b)=>Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
  assert.equal(off.fx.shadowPolygons,0);assert.equal(on.fx.shadowPolygons,1);
  assert.ok(on.pixels[0].reduce((a,b)=>a+b)<off.pixels[0].reduce((a,b)=>a+b)-30,'actual projected floor sample darkens');
  assert.ok(delta(off.pixels[1],on.pixels[1])<=2,'unrelated floor remains unchanged');
  assert.ok(delta(off.pixels[2],on.pixels[2])<=2,'actual caster retains its foreground color');
  assert.ok(delta(workshop.pixels[2],off.pixels[2])>15,'curated lighting changes rendered caster shading');
  console.log('PASS actual '+kind+' look/shadow framebuffer '+JSON.stringify({off:off.pixels,on:on.pixels,workshop:workshop.pixels}));
  await evaluate('window.lookFixture.dispose?.();document.querySelector("#look-fixture").remove()');
 };
 await pixelFixture('webgl2');if(first.kind==='webgpu')await pixelFixture('webgpu');
 assert.deepEqual(exceptions,[]);
}finally{
 ws?.close();browser?.kill();server?.kill();await sleep(500);await rm(root,{recursive:true,force:true});
}
