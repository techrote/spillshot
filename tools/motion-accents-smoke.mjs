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
  await call('Page.navigate',{url:url+'/?mode=practice'+(kind==='webgl2'?'&render=webgl':'')});
  await eventually(()=>evaluate('document.readyState==="complete"&&document.querySelector("#yard")?.dataset.ready==="true"'),'practice ready');
  assert.equal(await evaluate('document.querySelector("#yard").dataset.renderer'),kind);
  await eventually(()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.fx).motionStreaks===0'),'stationary start');
  await evaluate('document.querySelector("#render-options").open=true;document.querySelector("#fx-motionAccents").click()');
  assert.equal(await evaluate('document.querySelector("#fx-motionAccents").checked'),false);
  await eventually(()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.fx).motionStreaks===0'),'disabled');
  await evaluate('document.querySelector("#fx-motionAccents").click()');
  // Sample every delivered update, not just a polling instant during a short fall.
  await evaluate(`(()=>{
   const yard=document.querySelector("#yard");
   window.motionPeak=0;
   new MutationObserver(()=>{const fx=JSON.parse(yard.dataset.fx||"{}");window.motionPeak=Math.max(window.motionPeak,fx.motionStreaks||0);}).observe(yard,{attributes:true,attributeFilter:["data-fx"]});
   document.querySelector("#demo-pier").click();
  })()`);
  const peak=await eventually(()=>evaluate('window.motionPeak>0?window.motionPeak:0'),'real front fracture yields accent');
  assert.ok(peak<=112);
  await eventually(()=>evaluate('document.querySelector("#structure-status").textContent.includes("LANDED")'),'actual west span landed');
  await eventually(()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.fx).motionStreaks===0'),'settled zero marks',30000);
  await evaluate('document.querySelector("#reset").click()');
  await eventually(()=>evaluate('document.querySelector("#structure-status").textContent.includes("SUPPORTED")&&JSON.parse(document.querySelector("#yard").dataset.fx).motionStreaks===0'),'reset returns stationary state');
  console.log('PASS '+kind+' ordinary practice: live real fracture, motion peak '+peak+', landed and reset with zero marks');
 };
 await exerciseUI('webgl2');
 const gpuAvailable=await evaluate('!!navigator.gpu&&(async()=>!!await navigator.gpu.requestAdapter())()');
 if(gpuAvailable)await exerciseUI('webgpu');
 else if(process.env.REQUIRE_WEBGPU==='1')throw Error('WebGPU required but unavailable');
 const sampleBackend=async kind=>{
  await evaluate(`(async()=>{
   const canvas=document.createElement('canvas');canvas.id='motion-fixture';canvas.width=canvas.height=256;
   canvas.style='position:fixed;left:0;top:0;width:256px;height:256px;aspect-ratio:auto;z-index:10000';document.body.append(canvas);window.scrollTo(0,0);
   const {createGpuYardRenderer}=await import('/src/webgpu-yard.js');
   const {createYardRenderer}=await import('/src/webgl-yard.js');
   const {createDestruction,getColliders,applyImpact,stepDestruction,findDemonstration}=await import('/src/destruction.js');
   const {sceneSnapshot}=await import('/src/scene3d.js');
   const world=createDestruction();applyImpact(world,findDemonstration(world,'front').path.impact);
   for(let i=0;i<4;i++)stepDestruction(world,.08);
   const real=sceneSnapshot({world,colliders:getColliders(world)}).solids.find(b=>b.id==='roof-left'&&b.motion?.kind==='fall');
   if(!real||real.motion.y>=-.55)throw Error('Actual falling part unavailable');
   const renderer=${kind==='webgpu'?'await createGpuYardRenderer(canvas,navigator.gpu)':'createYardRenderer(canvas)'};
   if(!renderer)return false;
   window.motionRenderer=renderer;
   // Preserve actual physics-derived velocity, relocate only the presentation
   // box to isolate visible lines in a small, deterministic orthographic fixture.
   const block={...real,min:{x:-.55,y:.08,z:-.2},max:{x:.55,y:.30,z:.2}};
   window.motionRender=(mode,on,reverse)=>{
    const matrix=new Float32Array([reverse?-1:1,0,0,0,0,1,0,0,0,0,reverse?-1:1,0,0,0,0,1]);
    const solids=[mode==='stationary'?{...block,motion:null}:block];
    if(mode==='covered')solids.push({id:'occluder',min:{x:-.85,y:0,z:reverse?.55:-.75},max:{x:.85,y:.85,z:reverse?.75:-.55},material:'steel',color:'#b98152'});
    return renderer.draw({solids,lines:[],effects:[]},{matrix},0,{outlines:false,optics:false,motionAccents:on});
   };
   return true;
  })()`).then(v=>assert.ok(v,kind+' renderer available'));
  const sample=async(mode,on,reverse)=>{
   const fx=await evaluate('window.motionRender('+JSON.stringify(mode)+','+on+','+reverse+')');await sleep(180);
   const png=(await call('Page.captureScreenshot',{format:'png',clip:{x:0,y:0,width:256,height:256,scale:1},captureBeyondViewport:false})).data;
   return {fx,png};
  };
  const difference=async(a,b)=>evaluate(`(async()=>{
   async function pixels(s){const im=await createImageBitmap(await(await fetch('data:image/png;base64,'+s)).blob());const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);return ctx.getImageData(0,0,256,256).data;}
   const [a,b]=await Promise.all([pixels(${JSON.stringify(a.png)}),pixels(${JSON.stringify(b.png)})]);let changed=0,outside=0;
   for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    const i=(x+y*256)*4;if(Math.max(...[0,1,2].map(j=>Math.abs(a[i+j]-b[i+j])))<=3)continue;
    changed++;if(y<35||y>92||x<65||x>191)outside++;
   }return {changed,outside};
  })()`);
  for(const reverse of [false,true]){
   const off=await sample('moving',false,reverse),on=await sample('moving',true,reverse),diff=await difference(off,on);
   assert.equal(off.fx.motionStreaks,0);assert.equal(on.fx.motionStreaks,2);
   assert.ok(diff.changed>8,'real falling-part accent visible');assert.equal(diff.outside,0,'only expected stroke region changes');
   for(const mode of ['covered','stationary']){
    const a=await sample(mode,false,reverse),b=await sample(mode,true,reverse);
    assert.equal(b.fx.motionStreaks,mode==='covered'?2:0);
    const neg=await difference(a,b);
    assert.equal(neg.changed,0,mode+' is pixel-identical');
   }
   console.log('PASS '+kind+' '+(reverse?'opposite':'front')+' actual moving-part framebuffer '+JSON.stringify(diff)+'; stationary and depth-occluded controls exact');
  }
  await evaluate('window.motionRenderer.dispose?.();document.querySelector("#motion-fixture").remove()');
 };
 await sampleBackend('webgl2');
 if(gpuAvailable)await sampleBackend('webgpu');
 else if(process.env.REQUIRE_WEBGPU==='1')throw Error('WebGPU required but unavailable');
 assert.deepEqual(exceptions,[]);
}finally{
 ws?.close();browser?.kill();server?.kill();await sleep(500);await rm(root,{recursive:true,force:true});
}
