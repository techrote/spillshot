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

 await call('Page.navigate',{url:url+'/?mode=sluice&sim=js&render=webgl'});
 await eventually(async()=>evaluate('document.readyState==="complete"&&document.querySelector("#yard")?.dataset.ready==="true"'),'yard ready');
 const sealed=await eventually(async()=>evaluate(`(()=>{const y=document.querySelector('#yard'),fx=JSON.parse(y.dataset.fx??'{}');return fx.depthTintFaces===142?y.dataset.recovery:null})()`),'sealed 142 depth-coloured faces');
 await evaluate(`document.querySelector('#fx-depthTint').click()`);
 await eventually(async()=>evaluate(`JSON.parse(document.querySelector('#yard').dataset.fx).depthTintFaces===0`),'appearance option disabled');
 assert.equal(await evaluate(`document.querySelector('#yard').dataset.recovery`),sealed,'depth option cannot change sealed game state');
 await evaluate(`document.querySelector('#fx-depthTint').click()`);
 await eventually(async()=>evaluate(`JSON.parse(document.querySelector('#yard').dataset.fx).depthTintFaces===142`),'appearance option enabled');
 assert.equal(await evaluate(`document.querySelector('#yard').dataset.recovery`),sealed);
 console.log('PASS ordinary depth colour checkbox restores live sealed state');
 const sampleBackend=async kind=>{
  await evaluate(`(async()=>{
   const canvas=document.createElement('canvas');canvas.id='boundary-fixture';canvas.width=canvas.height=256;
   canvas.style='position:fixed;left:0;top:0;width:256px;height:256px;aspect-ratio:auto;z-index:10000';
   document.body.append(canvas);window.scrollTo(0,0);
   const {createGpuYardRenderer}=await import('/src/webgpu-yard.js');
   const {createYardRenderer}=await import('/src/webgl-yard.js');
   const {sluiceWater,sluiceWaterVolume,SIZE}=await import('/src/sluice.js');
   const [W,H,D]=SIZE,water=new Uint8Array(W*H*D);
   for(let y=3;y<6;y++)for(let x=15;x<17;x++)water[x+y*W+16*W*H]=255;
   const model={fluid:{water}},wet=b=>({...b,material:'water',color:'#42a6af'});
   const full=sluiceWaterVolume(model).map(wet),topOnly=sluiceWater(model).map(wet);
   const beam=(x,X,z,Z)=>({min:{x,y:0,z},max:{x:X,y:1.2,z:Z},material:'steel',color:'#f29a46'});
   const front=beam(-.35,-.05,-.3,-.1),behind=beam(.05,.35,.6,.8);
   const renderer=${kind==='webgpu'?'await createGpuYardRenderer(canvas,navigator.gpu)':'createYardRenderer(canvas)'};
   if(!renderer)return false;
   window.boundaryRenderer=renderer;
   window.boundaryRender=mode=>{
    const solids=[front,behind,...(mode==='dry'?[]:mode==='top-only'?topOnly:full)];
    const matrix=new Float32Array([1.5,0,0,0,0,1.2,0,0,0,0,1,0,0,-.72,0,1]);
    return renderer.draw({solids,lines:[]},{matrix},0,{optics:false,outlines:false,translucent:mode!=='opaque',depthTint:mode!=='full-flat'});
   };
   return true;
  })()`).then(v=>assert.ok(v,kind+' renderer available'));
  const sample=async mode=>{
   const fx=await evaluate('window.boundaryRender('+JSON.stringify(mode)+')');await sleep(180);
   const png=(await call('Page.captureScreenshot',{format:'png',clip:{x:0,y:0,width:256,height:256,scale:1},captureBeyondViewport:false})).data;
   const pixels=await evaluate(`(async()=>{const data=await (await fetch('data:image/png;base64,${png}')).blob();const im=await createImageBitmap(data);const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);return [[90,192],[166,192],[166,70]].map(([x,y])=>Array.from(ctx.getImageData(x,y,1,1).data).slice(0,3))})()`);
   return {fx,pixels};
  };
  const dry=await sample('dry'),top=await sample('top-only'),full=await sample('full'),flat=await sample('full-flat'),opaque=await sample('opaque');
  const delta=(a,b)=>Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
  // 2 x 3 x 1 connected real filled grid: 22 exterior quads.
  assert.equal(full.fx.waterFaces,22);assert.equal(top.fx.waterFaces,12);
  assert.equal(opaque.fx.waterFaces,0);
  assert.equal(full.fx.depthTintFaces,22);assert.equal(flat.fx.depthTintFaces,0);
  assert.ok(delta(full.pixels[0],flat.pixels[0])<=2,'foreground unaffected by depth cue');
  assert.ok(delta(full.pixels[1],flat.pixels[1])>8,'real deep side tint visibly changes behind-water colour');
  assert.ok(delta(dry.pixels[0],full.pixels[0])<=2,'foreground dry colour unchanged');
  assert.ok(delta(dry.pixels[1],top.pixels[1])<=2,'old top-only shell misses lower behind-water solid');
  assert.ok(delta(dry.pixels[1],full.pixels[1])>20,'filled boundary actually tints lower behind-water solid');
  assert.ok(delta(dry.pixels[2],full.pixels[2])>20,'upper behind-water solid tinted');
  const expected=dry.pixels[1].map((v,i)=>Math.round(.45*v+.55*opaque.pixels[1][i]));
  assert.ok(delta(expected,full.pixels[1])<=3,'lower solid receives one alpha blend');
  await evaluate('window.boundaryRenderer.dispose?.();document.querySelector("#boundary-fixture").remove()');
  console.log('PASS '+kind+' real filled union framebuffer '+JSON.stringify({dry:dry.pixels,topOnly:top.pixels,full:full.pixels,flat:flat.pixels,opaque:opaque.pixels,faces:full.fx.waterFaces}));
 };
 await sampleBackend('webgl2');
 if(await evaluate('!!navigator.gpu&&(async()=>!!await navigator.gpu.requestAdapter())()'))await sampleBackend('webgpu');
 else if(process.env.REQUIRE_WEBGPU==='1')throw Error('WebGPU required but unavailable');
 assert.deepEqual(exceptions,[]);
}finally{
 ws?.close();browser?.kill();server?.kill();await sleep(500);await rm(root,{recursive:true,force:true});
}
