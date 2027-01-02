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

 const exerciseUI=async(kind,mode,button,expected)=>{
  await call('Page.navigate',{url:url+'/?mode='+mode+(kind==='webgl2'?'&render=webgl':'')});
  await eventually(()=>evaluate('document.readyState==="complete"&&document.querySelector("#yard")?.dataset.ready==="true"'),'yard ready');
  assert.equal(await evaluate('document.querySelector("#yard").dataset.renderer'),kind);
  await eventually(()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.fx).burstRays===0'),'no impact at startup');
  await evaluate('document.querySelector("#render-options").open=true;document.querySelector("#fx-impactBursts").click()');
  assert.equal(await evaluate('document.querySelector("#fx-impactBursts").checked'),false);
  await evaluate('document.querySelector("#fx-impactBursts").click()');
  // Observe all rendered FX updates, including the brief actual impact.
  await evaluate(`(()=>{
   const yard=document.querySelector("#yard");window.burstPeak=0;
   new MutationObserver(()=>{const fx=JSON.parse(yard.dataset.fx||"{}");window.burstPeak=Math.max(window.burstPeak,fx.burstRays||0);}).observe(yard,{attributes:true,attributeFilter:["data-fx"]});
   document.querySelector(${JSON.stringify(button)}).click();
  })()`);
  assert.equal(await eventually(()=>evaluate('window.burstPeak||0'),'actual shot emits burst'),expected);
  await eventually(()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.fx).burstRays===0'),'burst expires');
  await evaluate('document.querySelector("#reset").click()');await eventually(()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.fx).burstRays===0'),'reset retires effect');
  console.log('PASS '+kind+' actual '+mode+' shot produces '+expected+' rays then expires/resets');
 };
 await exerciseUI('webgl2','practice','#demo-pier',10);
 await exerciseUI('webgl2','baffle-run','#demo-direct',5);
 const gpuAvailable=await evaluate('!!navigator.gpu&&(async()=>!!await navigator.gpu.requestAdapter())()');
 if(gpuAvailable){
  await exerciseUI('webgpu','practice','#demo-pier',10);
  await exerciseUI('webgpu','baffle-run','#demo-direct',5);
 }else if(process.env.REQUIRE_WEBGPU==='1')throw Error('WebGPU required but unavailable');
 const captureDir=process.env.SPILLSHOT_BURST_CAPTURE_DIR;
 if(captureDir)await mkdir(captureDir,{recursive:true});
 const sampleBackend=async kind=>{
  await evaluate(`(async()=>{
   const canvas=document.createElement('canvas');canvas.id='burst-fixture';canvas.width=canvas.height=256;
   canvas.style='position:fixed;left:0;top:0;width:256px;height:256px;aspect-ratio:auto;z-index:10000';document.body.append(canvas);window.scrollTo(0,0);
   const {createGpuYardRenderer}=await import('/src/webgpu-yard.js');
   const {createYardRenderer}=await import('/src/webgl-yard.js');
   const {createDestruction,getColliders,applyImpact,findDemonstration}=await import('/src/destruction.js');
   const {sceneSnapshot}=await import('/src/scene3d.js');
   const events={};
   for(const id of ['front','rear']){
    const world=createDestruction();applyImpact(world,findDemonstration(world,id).path.impact);
    const e=sceneSnapshot({world,colliders:getColliders(world)}).effects[0];
    // Only presentation coordinates/age are normalized for framebuffer
    // isolation. The material and kind still follow the genuine swept hit.
    events[id]={...e,point:{x:0,y:0,z:0},age:.08};
   }
   const renderer=${kind==='webgpu'?'await createGpuYardRenderer(canvas,navigator.gpu)':'createYardRenderer(canvas)'};
   if(!renderer)return false;
   window.burstRenderer=renderer;
   window.burstRender=(mode,on,reverse)=>{
    const matrix=new Float32Array([reverse?-1:1,0,0,0,0,1,0,0,0,0,reverse?-1:1,0,0,0,0,1]);
    const solids=[];
    if(mode==='covered')solids.push({id:'occluder',min:{x:-.9,y:-.9,z:reverse?.82:-.92},max:{x:.9,y:.9,z:reverse?.92:-.82},material:'steel',color:'#70583f'});
    const effect=mode==='dent'?events.rear:events.front;
    return renderer.draw({solids,lines:[],effects:[mode==='expired'?{...effect,age:1}:effect]},{matrix},0,{outlines:false,optics:false,impacts:false,impactBursts:on});
   };
   return true;
  })()`).then(v=>assert.ok(v,kind+' renderer available'));
  const sample=async(mode,on,reverse)=>{
   const fx=await evaluate('window.burstRender('+JSON.stringify(mode)+','+on+','+reverse+')');await sleep(180);
   const png=(await call('Page.captureScreenshot',{format:'png',clip:{x:0,y:0,width:256,height:256,scale:1},captureBeyondViewport:false})).data;
   if(captureDir&&on&&!reverse&&['fracture','dent'].includes(mode))await writeFile(join(captureDir,kind+'-'+mode+'.png'),Buffer.from(png,'base64'));
   return {fx,png};
  };
  const difference=async(a,b)=>evaluate(`(async()=>{
   async function pixels(s){const im=await createImageBitmap(await(await fetch('data:image/png;base64,'+s)).blob());const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);return ctx.getImageData(0,0,256,256).data;}
   const [a,b]=await Promise.all([pixels(${JSON.stringify(a.png)}),pixels(${JSON.stringify(b.png)})]);let changed=0,outside=0,warm=0,cool=0;
   for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    const i=(x+y*256)*4;if(Math.max(...[0,1,2].map(j=>Math.abs(a[i+j]-b[i+j])))<=3)continue;
    changed++;if(x<40||x>215||y<40||y>215)outside++;if(b[i]>b[i+2]+20)warm++;if(b[i+2]>b[i]+20)cool++;
   }return {changed,outside,warm,cool};
  })()`);
  for(const reverse of [false,true]){
   for(const mode of ['fracture','dent']){
    const off=await sample(mode,false,reverse),on=await sample(mode,true,reverse),diff=await difference(off,on);
    assert.equal(off.fx.burstRays,0);assert.equal(on.fx.burstRays,mode==='fracture'?10:5);
    assert.ok(diff.changed>30,'actual burst visible');assert.equal(diff.outside,0,'bounded impact graphics');
    assert.ok(mode==='fracture'?diff.warm>diff.changed*.7:diff.cool>diff.changed*.7,'event material conveys distinct colour');
    console.log('PASS '+kind+' '+(reverse?'opposite':'front')+' '+mode+' framebuffer '+JSON.stringify(diff));
   }
   for(const mode of ['covered','expired']){
    const a=await sample(mode,false,reverse),b=await sample(mode,true,reverse);
    assert.equal(b.fx.burstRays,mode==='covered'?10:0);assert.equal((await difference(a,b)).changed,0,mode+' exact');
   }
   console.log('PASS '+kind+' '+(reverse?'opposite':'front')+' expired and depth-covered controls exact');
  }
  await evaluate('window.burstRenderer.dispose?.();document.querySelector("#burst-fixture").remove()');
 };
 await sampleBackend('webgl2');
 if(gpuAvailable)await sampleBackend('webgpu');
 else if(process.env.REQUIRE_WEBGPU==='1')throw Error('WebGPU required but unavailable');
 assert.deepEqual(exceptions,[]);
 assert.deepEqual(consoleErrors.filter(e=>/error/i.test(e)&&!e.includes('404')),[]);
}finally{
 ws?.close();browser?.kill();server?.kill();await sleep(500);await rm(root,{recursive:true,force:true});
}
