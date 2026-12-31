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
  await eventually(async()=>evaluate('document.readyState==="complete"&&document.querySelector("#yard")?.dataset.ready==="true"'),'yard ready '+mode);
  await evaluate('document.querySelector("#yard").scrollIntoView({block:"center",behavior:"instant"})');
  await sleep(400);
  return evaluate('({kind:document.querySelector("#yard").dataset.renderer,fx:JSON.parse(document.querySelector("#yard").dataset.fx??"{}"),state:JSON.parse(document.querySelector("#yard").dataset.recovery)})');
 };
 await mkdir('artifacts',{recursive:true});
 const capture=async(name)=>writeFile('artifacts/'+name+'.png',Buffer.from((await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
 const first=await ready('webgpu');
 console.log('WebGPU request selected',first.kind,'fx',JSON.stringify(first.fx),'navigator.gpu',await evaluate('!!navigator.gpu'));
 console.log('Observed browser warnings',JSON.stringify(consoleErrors));
 if(process.env.REQUIRE_WEBGPU==='1')assert.equal(first.kind,'webgpu','actual WebGPU must initialize');
 assert.ok(['webgpu','webgl2'].includes(first.kind));
 assert.ok(first.fx.wetFaces>0,'real filled surfaces receive glints');
 assert.equal(first.state.fluid.escaped,0);
 assert.ok(first.fx.waterFaces>0,'actual fill enters translucent pass');
 await capture('render-wet-'+first.kind);
 await evaluate('document.querySelector("#render-options").open=true;document.querySelector("#fx-optics").click()');
 await eventually(()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.fx).wetFaces===0'),'optics toggle zero marked water faces');
 const after=await evaluate('JSON.parse(document.querySelector("#yard").dataset.recovery)');
 assert.deepEqual(after,first.state,'appearance toggles never mutate sealed physics');
 await capture('render-wet-optics-off-'+first.kind);
 await evaluate('document.querySelector("#fx-translucent").click()');
 await eventually(()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.fx).waterFaces===0'),'opaque mode skips translucent pass');
 assert.deepEqual(await evaluate('JSON.parse(document.querySelector("#yard").dataset.recovery)'),first.state);
 await capture('render-wet-opaque-'+first.kind);
 await evaluate('document.querySelector("#fx-translucent").click();document.querySelector("#fx-optics").click();document.querySelector("#home-camera").click()');
 await evaluate('document.querySelector("#yard").scrollIntoView({block:"center"})');
 const a=await evaluate('(()=>{const c=document.querySelector("#yard"),r=c.getBoundingClientRect();return {theta:JSON.parse(c.dataset.camera).theta,x:r.left+r.width*.2,y:r.top+r.height*.2}})()');
 await begin(a.x,a.y);await move(a.x+100,a.y+12);await end(a.x+100,a.y+12);
 await eventually(()=>evaluate('Math.abs(JSON.parse(document.querySelector("#yard").dataset.camera).theta-'+a.theta+')>.35'),'real orbital gesture');
 await capture('render-wet-orbit-'+first.kind);
 await evaluate('document.querySelector("#demo-latch").click()');
 await eventually(()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.recovery).result?.kind==="success"'),'real gate-to-cargo recovery',18000);
 const won=await evaluate('JSON.parse(document.querySelector("#yard").dataset.recovery)');
 assert.equal(won.result.score,150);assert.equal(won.result.shots,1);assert.equal(won.fluid.contacts,0);
 await capture('render-wet-success-'+first.kind);
 const gl=await ready('webgl');assert.equal(gl.kind,'webgl2');assert.deepEqual(gl.state,first.state);assert.equal(gl.fx.wetFaces,first.fx.wetFaces);
 await capture('render-wet-webgl2');
 const canvas=await ready('canvas');assert.equal(canvas.kind,'canvas2d');assert.deepEqual(canvas.state,first.state);
 assert.equal(await evaluate('document.querySelector("#render-options").hidden'),true);
 // Force adapter refusal for the app's own startup path, never touch user browser settings.
 const refuse=await call('Page.addScriptToEvaluateOnNewDocument',{source:'Object.defineProperty(navigator,"gpu",{value:{requestAdapter:async()=>null}})'});
 const fallback=await ready('webgpu');assert.equal(fallback.kind,'webgl2');assert.deepEqual(fallback.state,first.state);
 await call('Page.removeScriptToEvaluateOnNewDocument',{identifier:refuse.identifier});
 if(first.kind==='webgpu'){
  // The device configures a real WebGPU context, then intentionally fails pipeline creation.
  const injected=await call('Page.addScriptToEvaluateOnNewDocument',{source:'window.__contextKinds=[];const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...args){window.__contextKinds.push({k,c:this});return original.call(this,k,...args)};GPUDevice.prototype.createRenderPipelineAsync=async()=>{throw Error("test pipeline refusal")}'});
  const recovered=await ready('webgpu');assert.equal(recovered.kind,'webgl2');
  assert.equal(await evaluate('(()=>{const a=window.__contextKinds.find(x=>x.k==="webgpu"),b=window.__contextKinds.find(x=>x.k==="webgl2");return !!a&&!!b&&a.c!==b.c})()'),true,'fresh canvas after actual WebGPU context claimed');
  await call('Page.removeScriptToEvaluateOnNewDocument',{identifier:injected.identifier});
  // Destroy only the actual app-owned device in an isolated browser profile.
  const loss=await call('Page.addScriptToEvaluateOnNewDocument',{source:'const device=GPUAdapter.prototype.requestDevice;GPUAdapter.prototype.requestDevice=async function(...a){const d=await device.apply(this,a);window.__yardTestDevice=d;return d;}'});
  const live=await ready('webgpu');assert.equal(live.kind,'webgpu');
  const launcher=await evaluate('(()=>{const c=document.querySelector("#yard"),r=c.getBoundingClientRect(),p=JSON.parse(c.dataset.launcher);return {x:r.left+p.x*r.width/c.width,y:r.top+p.y*r.height/c.height}})()');
  await begin(launcher.x,launcher.y);await move(launcher.x-35,launcher.y+40);
  assert.match((await state()).status,/Release to fire/);
  await evaluate('window.__yardTestDevice.destroy()');
  await eventually(()=>evaluate('document.querySelector("#yard").dataset.renderer==="webgl2"'),'real device loss chooses fresh WebGL2');
  await end(launcher.x-35,launcher.y+40);
  assert.deepEqual(await evaluate('JSON.parse(document.querySelector("#yard").dataset.recovery)'),first.state,'armed gesture canceled on device loss; physical state retained');
  await call('Page.removeScriptToEvaluateOnNewDocument',{identifier:loss.identifier});
  console.log('PASS actual WebGPU startup failure after context ownership and device-loss fallback without phantom shot');
 }
 await call('Page.navigate',{url:url+'/?mode=practice&render=webgl'});
 await eventually(()=>evaluate('document.querySelector("#yard")?.dataset.ready==="true"'),'dry practice ready');
 assert.equal(await evaluate('JSON.parse(document.querySelector("#yard").dataset.fx).wetFaces'),0,'dry yard has no wet glints');
 await evaluate('document.querySelector("#demo-pier").click()');
 await eventually(()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.fx).pulses>0'),'fracture generates actual visual pulse');
 await capture('render-dry-impact');
 await evaluate('document.querySelector("#render-options").open=true;document.querySelector("#fx-impacts").click()');
 await eventually(()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.fx).pulses===0'),'disable impact pulse');
 // A controlled actual framebuffer witness: the same orange solid in
 // front of water must remain untouched, while behind it takes one tint.
 // Duplicate coincident liquid geometry must not darken or reapply color.
 const pixelFixture=async(kind)=>{
  await evaluate(`(async()=>{
   const old=document.querySelector('#pixel-fixture');old?.remove();
   const canvas=document.createElement('canvas');canvas.id='pixel-fixture';canvas.width=canvas.height=256;
   canvas.style='position:fixed;left:0;top:0;width:256px;height:256px;aspect-ratio:auto;z-index:10000';
   document.body.append(canvas);window.scrollTo(0,0);
   const {createGpuYardRenderer}=await import('/src/webgpu-yard.js');
   const {createYardRenderer}=await import('/src/webgl-yard.js');
   window.pixelRenderer=${kind==='webgpu'?'await createGpuYardRenderer(canvas,navigator.gpu)':'createYardRenderer(canvas)'};
   if(!window.pixelRenderer)throw Error('fixture renderer unavailable');
   window.pixelRender=(mode)=>{
    const box=(x,X,z,Z,material,color)=>({min:{x,y:-.7,z},max:{x:X,y:.7,z:Z},material,color});
    const water=box(-.85,.85,-.25,.25,'water','#42a6af');
    const front=box(-.55,-.15,-.65,-.45,'steel','#f29a46');
    const behind=box(.15,.55,.40,.60,'steel','#f29a46');
    const solids=[front,behind];
    if(mode!=='dry')solids.push(water);
    if(mode==='duplicate')solids.push({...water});
    const matrix=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
    return window.pixelRenderer.draw({solids,lines:[]},{matrix},0,{optics:false,outlines:false,translucent:mode!=='opaque'});
   };
   return true;
  })()`);
  const sample=async(mode)=>{
   const fx=await evaluate('window.pixelRender('+JSON.stringify(mode)+')');await sleep(180);
   const png=(await call('Page.captureScreenshot',{format:'png',clip:{x:0,y:0,width:256,height:256,scale:1},captureBeyondViewport:false})).data;
   const pixels=await evaluate(`(async()=>{const data=await (await fetch('data:image/png;base64,${png}')).blob();const im=await createImageBitmap(data);const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);return [86,128,170].map(x=>Array.from(ctx.getImageData(x,112,1,1).data).slice(0,3))})()`);
   return {fx,pixels};
  };
  const plain=await sample('dry'),wet=await sample('wet'),opaque=await sample('opaque'),duplicate=await sample('duplicate');
  const delta=(a,b)=>Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
  assert.equal(wet.fx.waterFaces,6);assert.equal(plain.fx.waterFaces,0);assert.equal(opaque.fx.waterFaces,0);assert.equal(duplicate.fx.waterFaces,12);
  assert.ok(delta(plain.pixels[0],wet.pixels[0])<=2,'front solid stays untinted');
  assert.ok(delta(plain.pixels[2],wet.pixels[2])>20,'behind solid gets actual tint');
  assert.ok(delta(opaque.pixels[2],opaque.pixels[1])<=2,'opaque water hides behind solid completely');
  const expected=plain.pixels[2].map((v,i)=>Math.round(.45*v+.55*opaque.pixels[1][i]));
  assert.ok(delta(expected,wet.pixels[2])<=3,'behind solid receives single expected alpha blend');
  for(let i=0;i<3;i++)assert.ok(delta(wet.pixels[i],duplicate.pixels[i])<=2,'coincident water does not compound tint');
  await evaluate('window.pixelRenderer.dispose?.();document.querySelector("#pixel-fixture").remove()');
  console.log('PASS actual '+kind+' depth/stencil framebuffer: '+JSON.stringify({plain:plain.pixels,wet:wet.pixels,opaque:opaque.pixels,duplicate:duplicate.pixels}));
 };
 await pixelFixture('webgl2');
 if(first.kind==='webgpu')await pixelFixture('webgpu');
 assert.deepEqual(exceptions,[]);console.log('PASS wet glint visual controls, actual orbit and gate outcome on '+first.kind+', explicit GL and Canvas fallback, adapter refusal; zero uncaught exceptions');
}finally{
 ws?.close();browser?.kill();server?.kill();await sleep(500);await rm(root,{recursive:true,force:true});
}
