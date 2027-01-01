import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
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
function required(value,description){assert.ok(value,description);console.log('PASS '+description);}
try{
 server=launch(process.execPath,['tools/serve.mjs','0']);
 let serverText='';
 server.stdout.on('data',chunk=>{serverText+=String(chunk);});
 const url=await eventually(()=>serverText.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0],'test server ready');
 browser=launch(chrome,['--enable-unsafe-webgpu','--enable-features=Vulkan','--use-vulkan=swiftshader','--disable-vulkan-surface','--headless=new','--window-size=1280,900','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-first-run','--no-default-browser-check','--remote-allow-origins=*','--remote-debugging-port=0','--user-data-dir='+root,'about:blank']);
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

 const exerciseUI=async kind=>{
  const request=kind==='webgl2'?'&render=webgl':'';
  await call('Page.navigate',{url:url+'/?mode=sluice&sim=js'+request});
  await eventually(async()=>evaluate('document.readyState==="complete"&&document.querySelector("#yard")?.dataset.ready==="true"'),'yard ready');
  assert.equal(await evaluate('document.querySelector("#yard").dataset.renderer'),kind);
  const sealed=await eventually(()=>evaluate(`(()=>{const y=document.querySelector('#yard');return JSON.parse(y.dataset.fx??'{}').shorelineEdges===20?y.dataset.recovery:null})()`),'sealed 20 edge spans');
  await evaluate('document.querySelector("#render-options").open=true;document.querySelector("#fx-shoreline").click()');
  await eventually(()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.fx).shorelineEdges===0'),'disable rim');
  assert.equal(await evaluate('document.querySelector("#yard").dataset.recovery'),sealed);
  await evaluate('document.querySelector("#fx-shoreline").click()');
  await eventually(()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.fx).shorelineEdges===20'),'restore rim');
  assert.equal(await evaluate('document.querySelector("#yard").dataset.recovery'),sealed);
  console.log('PASS '+kind+' ordinary sealed Sluice wet edges 20→0→20; state unchanged');
 };
 await exerciseUI('webgl2');
 const gpuAvailable=await evaluate('!!navigator.gpu&&(async()=>!!await navigator.gpu.requestAdapter())()');
 if(gpuAvailable)await exerciseUI('webgpu');else if(process.env.REQUIRE_WEBGPU==='1')throw Error('WebGPU required but unavailable');
 const sampler=async kind=>{
  await evaluate(`(async()=>{
   const canvas=document.createElement('canvas');canvas.id='shoreline-fixture';canvas.width=canvas.height=256;
   canvas.style='position:fixed;left:0;top:0;width:256px;height:256px;aspect-ratio:auto;z-index:10000';document.body.append(canvas);window.scrollTo(0,0);
   const {createGpuYardRenderer}=await import('/src/webgpu-yard.js');
   const {createYardRenderer}=await import('/src/webgl-yard.js');
   const {sluiceWaterVolume,SIZE}=await import('/src/sluice.js');
   const [W,H,D]=SIZE,water=new Uint8Array(W*H*D);
   for(let x=15;x<17;x++)water[x+3*W+15*W*H]=255;
   const wet=sluiceWaterVolume({fluid:{water}}).map(b=>({...b,material:'water',color:'#42a6af'}));
   const blocker={min:{x:-.35,y:.5,z:-.4},max:{x:-.1,y:.65,z:-.3},material:'steel',color:'#e18b40'};
   const renderer=${kind==='webgpu'?'await createGpuYardRenderer(canvas,navigator.gpu)':'createYardRenderer(canvas)'};
   if(!renderer)return false;
   window.rimRenderer=renderer;
   const matrix=new Float32Array([1.8,0,0,0, 0,0,-1,0, 0,1.8,0,0, 0,0,0,1]);
   window.rimRender=(mode,on)=>renderer.draw({solids:mode==='dry'?[]:mode==='covered'?[...wet,blocker]:wet,lines:[]},{matrix},0,{outlines:false,optics:false,depthTint:false,translucent:mode!=='opaque',shoreline:on});
   return true;
  })()`).then(v=>assert.ok(v,kind+' actual renderer'));
  const sample=async(mode,on)=>{
   const fx=await evaluate('window.rimRender('+JSON.stringify(mode)+','+on+')');await sleep(180);
   const png=(await call('Page.captureScreenshot',{format:'png',clip:{x:0,y:0,width:256,height:256,scale:1},captureBeyondViewport:false})).data;
   const pixels=await evaluate(`(async()=>{const im=await createImageBitmap(await(await fetch('data:image/png;base64,${png}')).blob());const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);return [[215,175],[128,175],[82,175],[20,175],[80,215]].map(([x,y])=>Array.from(ctx.getImageData(x,y,1,1).data).slice(0,3))})()`);
   return {fx,pixels};
  };
  const delta=(a,b)=>Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
  const dry=await sample('dry',false),dryOn=await sample('dry',true),off=await sample('wet',false),on=await sample('wet',true),opaque=await sample('opaque',true),coveredOff=await sample('covered',false),coveredOn=await sample('covered',true);
  assert.deepEqual(dryOn.pixels,dry.pixels);assert.equal(dryOn.fx.shorelineEdges,0);
  assert.equal(off.fx.shorelineEdges,0);assert.equal(on.fx.shorelineEdges,6);
  assert.equal(on.fx.waterFaces,10);assert.equal(off.fx.waterFaces,on.fx.waterFaces);
  assert.ok(delta(on.pixels[0],off.pixels[0])>12,'actual exposed edge visible');
  for(const i of [1,2,3])assert.ok(delta(on.pixels[i],off.pixels[i])<=2,'equal-height join, interior, outside unchanged');
  assert.ok(delta(coveredOff.pixels[4],coveredOn.pixels[4])<=2,'opaque foreground unaffected by rim');
  assert.ok(delta(on.pixels[4],off.pixels[4])>12,'control rim behind foreground would be visible otherwise');
  const once=dry.pixels[0].map((v,i)=>Math.round(.45*v+.55*opaque.pixels[0][i]));
  assert.ok(delta(once,on.pixels[0])<=3,'one alpha blend across subdivided top');
  await evaluate('window.rimRenderer.dispose?.();document.querySelector("#shoreline-fixture").remove()');
  console.log('PASS '+kind+' actual top-edge framebuffer '+JSON.stringify({dry:dry.pixels,off:off.pixels,on:on.pixels,opaque:opaque.pixels,covered:coveredOn.pixels,edges:on.fx.shorelineEdges}));
 };
 await sampler('webgl2');if(gpuAvailable)await sampler('webgpu');
 assert.deepEqual(exceptions,[]);
}finally{
 ws?.close();browser?.kill();server?.kill();await sleep(500);await rm(root,{recursive:true,force:true});
}
