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

 const captureDir=process.env.SPILLSHOT_CONDITION_CAPTURE_DIR;
 if(captureDir)await mkdir(captureDir,{recursive:true});
 const capture=async name=>{
  if(!captureDir)return;
  const png=(await call('Page.captureScreenshot',{format:'png'})).data;
  await writeFile(join(captureDir,name+'.png'),Buffer.from(png,'base64'));
 };
 const exerciseUI=async kind=>{
  const request=kind==='webgl2'?'&render=webgl':'';
  await call('Page.navigate',{url:url+'/?mode=baffle-run&sim=js'+request});
  await eventually(async()=>evaluate('document.readyState==="complete"&&document.querySelector("#yard")?.dataset.ready==="true"'),'yard ready');
  assert.equal(await evaluate('document.querySelector("#yard").dataset.renderer'),kind,'actual ordinary renderer');
  await evaluate('document.querySelector("#demo-direct").click()');
  await eventually(()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.fx).conditionMarks===5'),'real authored reinforced screen dent marks');
  // Wait for actual game state to settle before comparing independent visual toggles.
  await eventually(()=>evaluate('!document.querySelector("#demo-direct").disabled'),'ordinary UI ready again');
  const before=await evaluate('JSON.parse(document.querySelector("#yard").dataset.recovery)');
  await capture(kind+'-actual-dented');
  await evaluate('document.querySelector("#render-options").open=true;document.querySelector("#fx-condition").click()');
  await eventually(()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.fx).conditionMarks===0'),'real appearance control');
  assert.deepEqual(await evaluate('JSON.parse(document.querySelector("#yard").dataset.recovery)'),before);
  await capture(kind+'-actual-dented-off');
  await evaluate('document.querySelector("#fx-condition").click()');
  await eventually(()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.fx).conditionMarks===5'),'restore condition marks');
  assert.deepEqual(await evaluate('JSON.parse(document.querySelector("#yard").dataset.recovery)'),before);
  await evaluate('document.querySelector("#reset").click()');
  await eventually(()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.fx).conditionMarks===0'),'ordinary reset clears marks');
  await capture(kind+'-actual-reset');
  console.log('PASS '+kind+' ordinary 3D Baffle Run: marks 5→0→5→0, unchanged live recovery through toggle');
 };
 await exerciseUI('webgl2');
 const gpuAvailable=await evaluate('!!navigator.gpu&&(async()=>!!await navigator.gpu.requestAdapter())()');
 if(gpuAvailable)await exerciseUI('webgpu');
 else if(process.env.REQUIRE_WEBGPU==='1')throw Error('WebGPU required but unavailable');
 const sampleBackend=async kind=>{
  await evaluate(`(async()=>{
   const canvas=document.createElement('canvas');canvas.id='condition-fixture';canvas.width=canvas.height=256;
   canvas.style='position:fixed;left:0;top:0;width:256px;height:256px;aspect-ratio:auto;z-index:10000';document.body.append(canvas);window.scrollTo(0,0);
   const {createGpuYardRenderer}=await import('/src/webgpu-yard.js');
   const {createYardRenderer}=await import('/src/webgl-yard.js');
   const {createDestruction,getColliders,applyImpact,findDemonstration}=await import('/src/destruction.js');
   const {sceneSnapshot}=await import('/src/scene3d.js');
   const world=createDestruction(),shot=findDemonstration(world,'rear');
   applyImpact(world,shot.path.impact);applyImpact(world,shot.path.impact);
   const real=sceneSnapshot({world,colliders:getColliders(world)}).solids.find(b=>b.id==='rear');
   const renderer=${kind==='webgpu'?'await createGpuYardRenderer(canvas,navigator.gpu)':'createYardRenderer(canvas)'};
   if(!renderer)return false;
   window.conditionRenderer=renderer;
   const block={...real,min:{x:-.65,y:-.7,z:-.3},max:{x:.65,y:.7,z:-.1}};
   const occluder={id:'occlusion-test',min:{x:-.8,y:-.8,z:-.8},max:{x:.8,y:.8,z:-.6},material:'steel',color:'#b98152'};
   const matrix=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
   window.conditionRender=(mode,on)=>{
    const solids=[mode==='intact'?{...block,dents:0}:block];
    if(mode==='covered')solids.push(occluder);
    return renderer.draw({solids,lines:[]},{matrix},0,{outlines:false,optics:false,condition:on});
   };
   return true;
  })()`).then(v=>assert.ok(v,kind+' renderer available'));
  const sample=async(mode,on)=>{
   const fx=await evaluate('window.conditionRender('+JSON.stringify(mode)+','+on+')');await sleep(180);
   const png=(await call('Page.captureScreenshot',{format:'png',clip:{x:0,y:0,width:256,height:256,scale:1},captureBeyondViewport:false})).data;
   return {fx,png};
  };
  const difference=async(a,b)=>evaluate(`(async()=>{
   async function pixels(s){const im=await createImageBitmap(await(await fetch('data:image/png;base64,'+s)).blob());const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);return ctx.getImageData(0,0,256,256).data;}
   const [a,b]=await Promise.all([pixels(${JSON.stringify(a.png)}),pixels(${JSON.stringify(b.png)})]);let inside=0,outside=0;
   for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    const i=(x+y*256)*4;if(Math.max(...[0,1,2].map(j=>Math.abs(a[i+j]-b[i+j])))<=3)continue;
    if(x>=47&&x<=209&&y>=40&&y<=216)inside++;else outside++;
   }return {inside,outside};
  })()`);
  const off=await sample('damaged',false),on=await sample('damaged',true),changed=await difference(off,on);
  if(captureDir){await writeFile(join(captureDir,kind+'-controlled-off.png'),Buffer.from(off.png,'base64'));await writeFile(join(captureDir,kind+'-controlled-on.png'),Buffer.from(on.png,'base64'));}
  assert.equal(off.fx.conditionMarks,0);assert.equal(on.fx.conditionMarks,10);
  assert.ok(changed.inside>30,'real damage marks visible');assert.equal(changed.outside,0,'only damaged box pixels change');
  for(const mode of ['covered','intact']){
   const neg=await difference(await sample(mode,false),await sample(mode,true));
   assert.equal(neg.inside+neg.outside,0,mode+' is pixel-identical');
  }
  await evaluate('window.conditionRenderer.dispose?.();document.querySelector("#condition-fixture").remove()');
  console.log('PASS '+kind+' actual damage framebuffer '+JSON.stringify(changed)+'; intact and covered controls exact');
 };
 await sampleBackend('webgl2');
 if(gpuAvailable)await sampleBackend('webgpu');
 else if(process.env.REQUIRE_WEBGPU==='1')throw Error('WebGPU required but unavailable');
 assert.deepEqual(exceptions,[]);
}finally{
 ws?.close();browser?.kill();server?.kill();await sleep(500);await rm(root,{recursive:true,force:true});
}
