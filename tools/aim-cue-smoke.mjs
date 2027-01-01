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

 await call('Page.navigate',{url:url+'/?mode=practice&render=webgl'});
 await eventually(async()=>evaluate('document.readyState==="complete"&&document.querySelector("#yard")?.dataset.ready==="true"'),'yard ready');
 const ui=async()=>evaluate(`(async()=>{
  const c=document.querySelector('#yard'),r=c.getBoundingClientRect(),p=JSON.parse(c.dataset.launcher);
  return {x:r.left+p.x*r.width/c.width,y:r.top+p.y*r.height/c.height,fx:JSON.parse(c.dataset.fx),shots:c.dataset.shots,structure:JSON.parse(c.dataset.structure)};
 })()`);
 await evaluate('document.querySelector("#yard").scrollIntoView({block:"center"})');
 await eventually(()=>evaluate('!!document.querySelector("#yard").dataset.launcher&&!!document.querySelector("#yard").dataset.structure'),'actual yard ready');
 const before=await ui();
 await begin(before.x,before.y);await move(before.x-40,before.y+52);
 await eventually(async()=>/Release to fire/.test((await state()).status),'actual pointer armed');
 const armed=await ui();assert.ok(armed.fx.aimCueSegments>0);
 await evaluate('document.querySelector("#fx-aimCue").click()');
 await eventually(async()=>(await ui()).fx.aimCueSegments===0,'actual option disables cue');
 assert.deepEqual((await ui()).structure,before.structure);
 await evaluate('document.querySelector("#fx-aimCue").click()');
 await eventually(async()=>(await ui()).fx.aimCueSegments>0,'actual option restores cue');
 await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await end(before.x-40,before.y+52);
 const after=await ui();assert.equal(after.shots,before.shots);assert.deepEqual(after.structure,before.structure);
 console.log('PASS actual armed preview toggle and Escape cancellation preserve structure/shot state');
 const sampleBackend=async kind=>{
  await evaluate(`(async()=>{
   const canvas=document.createElement('canvas');canvas.id='cue-fixture';canvas.width=canvas.height=256;
   canvas.style='position:fixed;left:0;top:0;width:256px;height:256px;aspect-ratio:auto;z-index:10000';document.body.append(canvas);window.scrollTo(0,0);
   const {createGpuYardRenderer}=await import('/src/webgpu-yard.js');
   const {createYardRenderer}=await import('/src/webgl-yard.js');
   const renderer=${kind==='webgpu'?'await createGpuYardRenderer(canvas,navigator.gpu)':'createYardRenderer(canvas)'};
   if(!renderer)return false;
   window.cueRenderer=renderer;
   const block={id:'real-test-occluder',min:{x:-.45,y:-.3,z:-.3},max:{x:.45,y:.3,z:-.1},material:'steel',color:'#88adba'};
   const matrix=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
   window.cueRender=(mode,on)=>{
    const z=mode==='front'?-.7:.4;
    const lines=[{points:[{x:-.85,y:.012,z},{x:.85,y:.012,z}],color:'#ffd28b',aimPreview:mode!=='ordinary'}];
    return renderer.draw({solids:mode==='empty'?[]:[block],lines},{matrix},0,{outlines:false,optics:false,aimCue:on});
   };
   return true;
  })()`).then(v=>assert.ok(v,kind+' renderer available'));
  const sample=async(mode,on)=>{
   const fx=await evaluate('window.cueRender('+JSON.stringify(mode)+','+on+')');await sleep(180);
   const png=(await call('Page.captureScreenshot',{format:'png',clip:{x:0,y:0,width:256,height:256,scale:1},captureBeyondViewport:false})).data;
   return {fx,png};
  };
  const difference=async(a,b)=>evaluate(`(async()=>{
   async function pixels(s){const im=await createImageBitmap(await(await fetch('data:image/png;base64,'+s)).blob());const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);return ctx.getImageData(0,0,256,256).data;}
   const [a,b]=await Promise.all([pixels(${JSON.stringify(a.png)}),pixels(${JSON.stringify(b.png)})]);let inside=0,outside=0,minX=256,maxX=0,minY=256,maxY=0;
   for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    const i=(x+y*256)*4;if(Math.max(...[0,1,2].map(j=>Math.abs(a[i+j]-b[i+j])))<=3)continue;
    if(x>=70&&x<=186&&y>=123&&y<=130)inside++;else outside++;
    minX=Math.min(x,minX);maxX=Math.max(x,maxX);minY=Math.min(y,minY);maxY=Math.max(y,maxY);
   }return {inside,outside,minX,maxX,minY,maxY};
  })()`);
  const off=await sample('behind',false),on=await sample('behind',true),changed=await difference(off,on);
  assert.equal(off.fx.aimCueSegments,0);assert.ok(on.fx.aimCueSegments>0);
  assert.ok(changed.inside>10,'actual occluded pixels change');assert.equal(changed.outside,0,'unoccluded path and scene stay unchanged');
  for(const mode of ['front','empty','ordinary']){
   const neg=await difference(await sample(mode,false),await sample(mode,true));
   assert.equal(neg.inside+neg.outside,0,mode+' is pixel-identical');
  }
  await evaluate('window.cueRenderer.dispose?.();document.querySelector("#cue-fixture").remove()');
  console.log('PASS '+kind+' occluded-only framebuffer '+JSON.stringify(changed)+'; open/front/ordinary controls exact');
 };
 await sampleBackend('webgl2');
 if(await evaluate('!!navigator.gpu&&(async()=>!!await navigator.gpu.requestAdapter())()'))await sampleBackend('webgpu');
 else if(process.env.REQUIRE_WEBGPU==='1')throw Error('WebGPU required but unavailable');
 assert.deepEqual(exceptions,[]);
}finally{
 ws?.close();browser?.kill();server?.kill();await sleep(500);await rm(root,{recursive:true,force:true});
}
