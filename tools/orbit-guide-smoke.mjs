import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {mkdtemp,readFile} from 'node:fs/promises';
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
 browser=launch(chrome,['--enable-unsafe-webgpu','--enable-features=Vulkan','--use-vulkan=swiftshader','--disable-vulkan-surface','--headless=new','--window-size=1280,900','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+root,'about:blank']);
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
  await call('Page.navigate',{url:url+'/?mode=practice&render='+mode});
  await eventually(()=>evaluate('document.readyState==="complete"&&document.querySelector("#yard")?.dataset.ready==="true"'),'yard ready');
 };
 const sample=()=>evaluate(`(async()=>{
  const c=document.querySelector('#yard'),g=document.querySelector('#orbit-guide'),r=c.getBoundingClientRect();
  const pose=c.dataset.camera?JSON.parse(c.dataset.camera):null, m=await import('/src/camera3d.js'),sh=await import('/src/shot.js');
  let launcher=null;if(pose){const v=m.cameraView(pose,c.width,c.height),p=v.project(sh.LAUNCHER);launcher={x:r.left+p.x*r.width/c.width,y:r.top+p.y*r.height/c.height};}
  const gl=document.querySelector('.yard-3d')?.getContext('webgl2'),ext=gl?.getExtension('WEBGL_debug_renderer_info');
  return {kind:c.dataset.renderer,hidden:g.hidden,pose,mode:g.dataset.mode,elev:g.querySelector('.orbit-elevation').textContent,label:g.querySelector('.orbit-mode').textContent,
   info:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null,axes:[...g.querySelectorAll('[data-axis]')].map(a=>({id:a.dataset.axis,away:a.dataset.away,edge:a.dataset.edge,x:+a.querySelector('line').getAttribute('x2'),y:+a.querySelector('line').getAttribute('y2')})),
   rect:{left:r.left,top:r.top,width:r.width,height:r.height},launcher,shots:c.dataset.shots,structure:c.dataset.structure,pointer:getComputedStyle(g).pointerEvents};
 })()`);
 const verifyAxes=async()=>evaluate(`(async()=>{
  const c=document.querySelector('#yard'),g=document.querySelector('#orbit-guide'),v=(await import('/src/camera3d.js')).cameraView(JSON.parse(c.dataset.camera),c.width,c.height);
  return [...g.querySelectorAll('[data-axis]')].every(a=>{const id=a.dataset.axis,l=a.querySelector('line');return Math.abs(+l.getAttribute('x2')-(42+25*v.right[id]))<.02&&Math.abs(+l.getAttribute('y2')-(38-25*v.up[id]))<.02&&a.dataset.away===String(v.forward[id]>.05);});
 })()`);
 await ready('webgl');
 let home=await eventually(async()=>{const s=await sample();return s.pose&&s.mode==='ready'?s:null;},'software guide ready');
 required(home.kind==='webgl2'&&/swiftshader|software/i.test(home.info??''),'actual isolated software WebGL renderer');
 required(!home.hidden&&home.label==='AIM READY'&&home.elev==='ELEV 36°'&&home.pointer==='none'&&await verifyAxes(),'actual home guide matches displayed 3D axes, pass-through');
 const x=home.rect.left+35,y=home.rect.top+100;
 await begin(x,y);await move(x+120,y+100);await end(x+120,y+100);
 let low=await eventually(async()=>{const s=await sample();return s.mode==='unsafe'&&s.pose.phi>1.7?s:null;},'actual low orbit warning');
 await sleep(900);low=await sample();
 required(low.label==='ORBIT UP'&&low.mode==='unsafe'&&JSON.stringify(low.axes)!==JSON.stringify(home.axes)&&await verifyAxes(),'ordinary background orbit changes projected guide and prewarns incompatible aim');
 required(low.shots===home.shots&&low.structure===home.structure,'orbit instrument cannot alter shots or structure');
 await evaluate('document.querySelector("#home-camera").click()');
 let reset=await eventually(async()=>{const t=await sample();return t.pose&&Math.abs(t.pose.theta-home.pose.theta)<.004&&Math.abs(t.pose.phi-home.pose.phi)<.004&&t.mode==='ready'?t:null;},'actual home reset');
 required(reset.elev==='ELEV 36°'&&await verifyAxes(),'actual Home returns guide to world orientation');
 await begin(reset.launcher.x,reset.launcher.y);
 const held=await eventually(async()=>{const s=await sample();return s.mode==='locked'?s:null;},'actual pointer aim lock');
 required(held.label==='AIM LOCKED'&&held.shots===home.shots,'guide reads genuine frozen aim before release');
 await end(reset.launcher.x,reset.launcher.y);
 const free=await eventually(async()=>{const s=await sample();return s.mode==='ready'?s:null;},'no-drag pointer release');
 required(free.shots===home.shots&&free.structure===home.structure,'actual no-drag aim release returns guide without shot');
 await ready('canvas');
 const flat=await sample();
 required(flat.kind==='canvas2d'&&flat.hidden,'actual fixed Canvas fallback hides 3D-only guide');
 assert.deepEqual(exceptions,[]);console.log('PASS zero page exceptions');
}finally{
 ws?.close();browser?.kill();server?.kill();await sleep(500);
 console.log('Isolated disposable profile retained at '+root);
}
