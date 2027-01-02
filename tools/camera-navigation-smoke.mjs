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


 const ready=async(render)=>{
  await call('Page.navigate',{url:url+'/?mode=practice&render='+render});
  await eventually(()=>evaluate('document.readyState==="complete"&&document.querySelector("#yard")?.dataset.ready==="true"'),'yard ready '+render);
  await evaluate('document.querySelector("#yard").scrollIntoView({block:"center"})');
  await sleep(250);
 };
 const viewState=()=>evaluate(`(async()=>{
  const m=await import('/src/camera3d.js'),s=await import('/src/shot.js'),c=document.querySelector('#yard'),r=c.getBoundingClientRect();
  const pose=JSON.parse(c.dataset.camera),v=m.cameraView(pose,c.width,c.height),p=v.project(s.LAUNCHER);
  return {pose,width:r.width,height:r.height,left:r.left,top:r.top,
    x:r.left+p.x*r.width/c.width,y:r.top+p.y*r.height/c.height,kind:c.dataset.renderer,
    structure:JSON.parse(c.dataset.structure)};
 })()`);
 const pointAt=async(x,y)=>evaluate('(async()=>{const m=await import("/src/camera3d.js"),c=document.querySelector("#yard"),r=c.getBoundingClientRect(),v=m.cameraView(JSON.parse(c.dataset.camera),c.width,c.height);const ray=v.ray(('+x+'-r.left)*c.width/r.width,('+y+'-r.top)*c.height/r.height);return {x:ray.origin.x+100*ray.direction.x,y:ray.origin.y+100*ray.direction.y,z:ray.origin.z+100*ray.direction.z};})()');
 const projectPoint=async(p)=>evaluate('(async()=>{const m=await import("/src/camera3d.js"),c=document.querySelector("#yard"),r=c.getBoundingClientRect(),v=m.cameraView(JSON.parse(c.dataset.camera),c.width,c.height),p=v.project('+JSON.stringify(p)+');return {x:r.left+p.x*r.width/c.width,y:r.top+p.y*r.height/c.height};})()');
 const close=(a,b,tol=2.5)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
 const mouse=(type,x,y,button,buttons,modifiers=0)=>call('Input.dispatchMouseEvent',{type,x,y,button,buttons,modifiers,clickCount:type==='mouseMoved'?0:1});
 await ready('webgl');
 let v=await viewState();
 assert.equal(v.kind,'webgl2','actual software 3D renderer');
 const before=v.structure;
 // Read-only inspection uses the current object and preserves camera angles,
 // radius and every gameplay field. Exercise it before ordinary navigation.
 const initialPose=v.pose;
 const rear=await evaluate(`(async()=>{const m=await import('/src/destruction.js'),b=m.getColliders(m.createDestruction()).find(b=>b.id==='rear');return Object.fromEntries(['x','y','z'].map(k=>[k,(b.min[k]+b.max[k])/2]));})()`);
 await evaluate('document.querySelector("#inspection-panel").open=true;const s=document.querySelector("#inspection-select");s.value="rear";s.dispatchEvent(new Event("change"));document.querySelector("#inspection-focus").click();');
 const located=await eventually(async()=>{const a=await viewState();return ['x','y','z'].every(k=>Math.abs(a.pose.pivot[k]-rear[k])<.005)?a:null},'Locate rear pier',6000);
 assert.deepEqual(located.structure,before);close(located.pose.theta,initialPose.theta,.005);close(located.pose.phi,initialPose.phi,.005);close(located.pose.radius,initialPose.radius,.005);
 await evaluate('document.querySelector("#home-camera").click()');
 v=await eventually(async()=>{const a=await viewState();return ['x','y','z'].every(k=>Math.abs(a.pose.pivot[k]-initialPose.pivot[k])<.005)?a:null},'Home after Locate',6000);
 console.log('PASS actual Locate target only changes camera pivot');
 // Canvas-focused ordinary keyboard navigation, no shot action or physics.
 await evaluate('document.querySelector("#yard").focus()');
 const startKeys=v.pose;
 const press=async(key,code,modifiers=0)=>{
  await call('Input.dispatchKeyEvent',{type:'keyDown',key,code,modifiers});
  await call('Input.dispatchKeyEvent',{type:'keyUp',key,code,modifiers});
 };
 await press('ArrowRight','ArrowRight');
 await press('ArrowUp','ArrowUp',8); // Shift+ArrowUp pans rather than orbits.
 await press('+','Equal',8);
 const keyboard=await eventually(async()=>{const a=await viewState();return Math.abs(a.pose.theta-startKeys.theta)>.10&&Math.abs(a.pose.pivot.y-startKeys.pivot.y)>.03&&a.pose.radius<startKeys.radius-.08?a:null},'keyboard orbit/pan/zoom',6000);
 close(keyboard.pose.phi,startKeys.phi,.005);
 assert.deepEqual(keyboard.structure,before);
 assert.equal(await evaluate('document.querySelector("#camera-key-help").hidden'),false);
 await press('Home','Home');
 v=await eventually(async()=>{const a=await viewState();return ['x','y','z'].every(k=>Math.abs(a.pose.pivot[k]-startKeys.pivot[k])<.005)&&Math.abs(a.pose.theta-startKeys.theta)<.005&&Math.abs(a.pose.radius-startKeys.radius)<.005?a:null},'keyboard Home',6000);
 assert.deepEqual(v.structure,before);
 console.log('PASS ordinary canvas-focused keyboard camera navigation leaves structure unchanged');
 const ax=v.left+v.width*.62,ay=v.top+v.height*.48,p=await pointAt(ax,ay);
 await call('Input.dispatchMouseEvent',{type:'mouseWheel',x:ax,y:ay,deltaX:0,deltaY:-210});
 await sleep(1400);
 const zoom=await viewState(),anchored=await projectPoint(p);
 assert.ok(zoom.pose.radius<v.pose.radius-.15,'real wheel zoom changed radius');
 close(anchored.x,ax);close(anchored.y,ay);
 console.log('PASS actual pointer zoom anchor '+JSON.stringify({at:[ax,ay],after:anchored,radius:zoom.pose.radius}));
 v=zoom;
 await mouse('mousePressed',v.x,v.y,'middle',4);
 await mouse('mouseMoved',v.x+42,v.y-24,'middle',4);
 await mouse('mouseReleased',v.x+42,v.y-24,'middle',0);
 await sleep(1400);
 let pan=await viewState();
 close(pan.x,v.x+42);close(pan.y,v.y-24);close(pan.pose.theta,v.pose.theta,.005);close(pan.pose.phi,v.pose.phi,.005);
 assert.deepEqual(pan.structure,before,'middle pan on launcher never fires or changes physics');
 v=pan;
 await mouse('mousePressed',v.x,v.y,'left',1,1);
 await mouse('mouseMoved',v.x-22,v.y+18,'left',1,1);
 await mouse('mouseReleased',v.x-22,v.y+18,'left',0,1);
 await sleep(1400);
 pan=await viewState();close(pan.x,v.x-22);close(pan.y,v.y+18);
 assert.deepEqual(pan.structure,before,'actual Alt drag on launcher does not arm a shot');
 console.log('PASS actual middle and Alt screen-plane pan at launcher');
 v=pan;await begin(v.x,v.y);await move(v.x-40,v.y+52);
 assert.match((await state()).status,/Release to fire/);
 await call('Input.dispatchMouseEvent',{type:'mouseWheel',x:v.x,y:v.y,deltaX:0,deltaY:-180});
 await sleep(400);const frozen=await viewState();
 close(frozen.pose.radius,v.pose.radius,.003);close(frozen.pose.pivot.x,v.pose.pivot.x,.003);close(frozen.pose.pivot.y,v.pose.pivot.y,.003);close(frozen.pose.pivot.z,v.pose.pivot.z,.003);
 await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await end(v.x-40,v.y+52);assert.deepEqual((await viewState()).structure,before);
 await evaluate('document.querySelector("#home-camera").click()');await sleep(1400);v=await viewState();
 await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:v.x,y:v.y,id:1}]});
 await call('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:v.x-40,y:v.y+45,id:1}]});
 assert.match((await state()).status,/Release to fire/);
 const one={x:v.x-40,y:v.y+45,id:1},two={x:v.x+70,y:v.y-35,id:2};
 await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[one,two]});
 const mx=(one.x+two.x)/2,my=(one.y+two.y)/2,touchAnchor=await pointAt(mx,my);
 await call('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:one.x+5,y:one.y+27,id:1},{x:two.x+45,y:two.y-3,id:2}]});
 await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await sleep(1400);
 const pinched=await viewState(),touchAfter=await projectPoint(touchAnchor);
 assert.ok(pinched.pose.radius<v.pose.radius-.1,'real pinch zoom');
 close(touchAfter.x,mx+25,4);close(touchAfter.y,my+12,4);
 assert.deepEqual(pinched.structure,before,'pinch cancels actual armed shot and translates midpoint');
 console.log('PASS actual moving pinch anchor and zero-shot cancellation '+JSON.stringify({center:[mx,my],after:touchAfter,radius:pinched.pose.radius}));
 const aim=await evaluate(`(async()=>{
  const sh=await import('/src/shot.js'),cam=await import('/src/camera3d.js'),d=await import('/src/destruction.js');
  const c=document.querySelector('#yard'),r=c.getBoundingClientRect(),v=cam.cameraView(JSON.parse(c.dataset.camera),c.width,c.height),s=d.findDemonstration(d.createDestruction(),'rear');
  const a=v.project(sh.LAUNCHER),b=v.project({x:s.aim.x,y:sh.LAUNCHER.y,z:s.aim.z}),dx=(a.x-b.x)*r.width/c.width,dy=(a.y-b.y)*r.height/c.height,reach=s.power*r.height*.37,n=Math.hypot(dx,dy);
  return {x:r.left+a.x*r.width/c.width,y:r.top+a.y*r.height/c.height,dx:dx/n*reach,dy:dy/n*reach,loft:Math.round(s.loft*180/Math.PI)};
 })()`);
 await evaluate('const l=document.querySelector("#loft");l.value='+aim.loft+';l.dispatchEvent(new Event("input"))');
 await begin(aim.x,aim.y);await move(aim.x+aim.dx,aim.y+aim.dy);
 assert.equal((await state()).target,'Rear pier','off-home panned/zoomed predicted first swept hit');
 await end(aim.x+aim.dx,aim.y+aim.dy);
 await eventually(async()=>{const s=await state();return s.status.includes('Impact: Rear pier')?s:null},'real rear impact',7000);
 assert.equal((await viewState()).structure.shots,1);
 console.log('PASS actual panned/zoomed ordinary pointer shot predicts and hits Rear pier');
 await evaluate('document.querySelector("#home-camera").click()');
 const home=await eventually(async()=>{const v=await viewState();return Math.abs(v.pose.radius-1)<.005&&Math.abs(v.pose.pivot.x)<.005&&Math.abs(v.pose.pivot.z)<.005?v:null;},'actual eased Home convergence',6000);
 close(home.pose.radius,1,.005);close(home.pose.pivot.x,0,.005);close(home.pose.pivot.z,0,.005);
 await ready('canvas');
 assert.equal(await evaluate('document.querySelector("#yard").dataset.renderer'),'canvas2d');
 assert.equal(await evaluate('document.querySelector("#home-camera").disabled'),true);
 assert.equal(await evaluate('document.querySelector("#inspection-panel").hidden'),true);
 assert.equal(await evaluate('document.querySelector("#camera-key-help").hidden'),true);
 assert.deepEqual(await evaluate('JSON.parse(document.querySelector("#yard").dataset.structure)'),before);
 assert.deepEqual(exceptions,[]);
 console.log('PASS Home, fixed Canvas fallback, zero page exceptions');
}finally{
 ws?.close();browser?.kill();server?.kill();await sleep(500);await rm(root,{recursive:true,force:true});
}
