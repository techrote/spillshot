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
const pending=new Map(),exceptions=[];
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
 browser=launch(chrome,['--headless=new','--window-size=1280,900','--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-first-run','--no-default-browser-check','--remote-allow-origins=*','--remote-debugging-port=0','--user-data-dir='+root,'about:blank']);
 const portFile=join(root,'DevToolsActivePort');
 const port=Number((await eventually(async()=>existsSync(portFile)?(await readFile(portFile,'utf8')).split('\n')[0]:null,'Chrome DevTools port')).trim());
 const pages=await eventually(async()=>{const r=await fetch('http://127.0.0.1:'+port+'/json/list');return r.ok?await r.json():null;},'page endpoint');
 const page=pages.find(x=>x.type==='page');
 required(page?.webSocketDebuggerUrl,'CDP page target available');
 ws=new WebSocket(page.webSocketDebuggerUrl);
 await once(ws,'open');
 ws.addEventListener('message',event=>{
  const message=JSON.parse(event.data);
  if(message.method==='Runtime.exceptionThrown')exceptions.push(message.params.exceptionDetails.text);
  if(message.id&&pending.has(message.id)){
   const handler=pending.get(message.id);pending.delete(message.id);
   message.error?handler.reject(new Error(JSON.stringify(message.error))):handler.resolve(message.result||{});
  }
 });
 await call('Page.enable');
 await call('Runtime.enable');
 await call('Page.navigate',{url:url+'/?mode=practice'});
 await eventually(async()=>evaluate('document.readyState==="complete"&&document.querySelector("#yard")?.dataset.ready==="true"'),'game initialized');
 await evaluate('document.querySelector("#yard").scrollIntoView({block:"center",behavior:"instant"})');
 await sleep(70);
 const getScene=async()=>evaluate(`(async()=>{
  const sh=await import('/src/shot.js'),c=document.querySelector('#yard'),rect=c.getBoundingClientRect();
  const projected=sh.project(sh.LAUNCHER,{x:0,y:1.1,z:0});
  const z=Math.min(c.width/(sh.BOARD.width*sh.CAMERA.scale*1.65),c.height/(sh.BOARD.depth*sh.CAMERA.scale*1.55));
  return {x:rect.left+(c.width/2+projected.x*z)*rect.width/c.width,y:rect.top+(c.height*.55+projected.y*z)*rect.height/c.height,
    right:rect.right,bottom:rect.bottom,width:rect.width,height:rect.height,pixelWidth:c.width,pixelHeight:c.height};
 })()`);
 let scene=await getScene();
 required(scene.x>0&&scene.y>0&&scene.x<scene.right&&scene.y<scene.bottom,'launcher visible within canvas');
 assert.equal(await evaluate(`document.elementFromPoint(${scene.x},${scene.y})?.id`),'yard','launcher is actually hit-testable in viewport');
 const candidate=async(id)=>{
  return evaluate(`(async()=>{
    const sh=await import('/src/shot.js'),c=document.querySelector('#yard'),rect=c.getBoundingClientRect();
    const z=Math.min(c.width/(sh.BOARD.width*sh.CAMERA.scale*1.65),c.height/(sh.BOARD.depth*sh.CAMERA.scale*1.55));
    const base=sh.groundFromScreen(0,0);
    const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
    const choices=[];
    for(let dy=-170;dy<=160;dy+=8)for(let dx=-225;dx<=160;dx+=8){
     const px=dx*c.width/rect.width,py=dy*c.height/rect.height,reach=Math.max(1,Math.hypot(px,py));
     const power=clamp(Math.hypot(dx,dy)/(rect.height*.37),.12,1);
     const next=sh.groundFromScreen(-px*2.2/z,-py*2.2/z);
     const vx=next.x-base.x,vz=next.z-base.z,dist=Math.hypot(vx,vz);
     if(dist<.1||Math.hypot(dx,dy)<8)continue;
     const d=clamp(reach/(sh.CAMERA.scale*z)*1.6,1,16);
     const aim={x:sh.LAUNCHER.x+vx/dist*d,z:sh.LAUNCHER.z+vz/dist*d};
     const result=sh.trace(sh.aimAt(aim,power,32*Math.PI/180).velocity);
     if(result.impact?.id===${JSON.stringify(id)})choices.push({dx,dy,power,aim,flightTime:result.flightTime});
    }
    choices.sort((a,b)=>Math.hypot(a.dx,a.dy)-Math.hypot(b.dx,b.dy));
    return choices[0]||null;
  })()`);
 };
 // Same normalized displacement at desktop and narrow mobile, with different DPR.
 const gesture=async()=>{
  const dx=-scene.height*.22,dy=scene.height*.16;
  await begin(scene.x,scene.y);await move(scene.x+dx,scene.y+dy);
  assert.match((await state()).status,/Release to fire/);
  const heading=await evaluate('JSON.parse(document.querySelector("#yard").dataset.heading)');
  await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await end(scene.x+dx,scene.y+dy);
  return heading;
 };
 const tapChecks=async()=>{
  await begin(scene.x,scene.y);await end(scene.x,scene.y);
  assert.doesNotMatch((await state()).status,/Shot launched|Impact:/);
  await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:scene.x,y:scene.y,id:1}]});
  await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.doesNotMatch((await state()).status,/Shot launched|Impact:/);
 };
 await tapChecks();
 const desktopHeading=await gesture();
 await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
 await sleep(200);
 await evaluate('document.querySelector("#yard").scrollIntoView({block:"center"})');
 await sleep(100);scene=await getScene();
 await tapChecks();
 const mobileHeading=await gesture();
 assert.ok(Math.hypot(desktopHeading[0]-mobileHeading[0],desktopHeading[1]-mobileHeading[1])<.015,'normalized gesture heading invariant');
 console.log('PASS desktop/mobile heading and mouse/touch tap rejection');
 await call('Emulation.clearDeviceMetricsOverride');await sleep(200);
 await evaluate('document.querySelector("#yard").scrollIntoView({block:"center"})');
 await sleep(100);scene=await getScene();
 for(const [id,label] of [['front','Front pier'],['rear','Rear pier']]){
  const p=await candidate(id);
  required(p,'computed reachable ballistic aim for '+label);
  await begin(scene.x,scene.y);
  await move(scene.x+p.dx,scene.y+p.dy);
  const preview=await state();
  assert.equal(preview.target,label,'preview first solid for '+label);
  assert.match(preview.status,/Release to fire/,'charged pointer drag for '+label);
  await end(scene.x+p.dx,scene.y+p.dy);
  assert.match((await state()).status,/Shot launched/,'released pointer fires '+label);
  await eventually(async()=>{const s=await state();return s.status.includes('Impact: '+label)?s:null},'live impact '+label,6500);
  console.log('PASS predictive/live '+label+' agreement');
  const screenshot=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await mkdir('artifacts',{recursive:true});
  await writeFile('artifacts/impact-'+id+'.png',Buffer.from(screenshot.data,'base64'));
  await evaluate('document.querySelector("#reset").click()');
 }
 // Esc cancels a charged drag. Mouse release following cancellation must not fire.
 await begin(scene.x,scene.y);
 await move(scene.x-45,scene.y+65);
 await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await end(scene.x-45,scene.y+65);
 let s=await state();
 required(!s.status.includes('Shot launched')&&!s.status.includes('In flight'),'Escape cancels without firing');
 // Pointer capture guarantees release outside the canvas still launches.
 await begin(scene.x,scene.y);
 await move(scene.x-60,scene.y+50);
 const outside={x:scene.right+25,y:scene.bottom+25};
 await move(outside.x,outside.y);
 await end(outside.x,outside.y);
 s=await state();
 required(s.status.includes('Shot launched')||s.status.includes('Impact:'),'release outside canvas resolves deterministically');
 await evaluate('document.querySelector("#reset").click()');
 // A real touch gesture must also launch and hit a deliberate pier.
 const touchAim=await candidate('front');
 required(touchAim,'touch ballistic aim for front pier');
 await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:scene.x,y:scene.y,id:1}]});
 await call('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:scene.x+touchAim.dx,y:scene.y+touchAim.dy,id:1}]});
 assert.match((await state()).status,/Release to fire/,'touch drag arms launcher');
 await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.match((await state()).status,/Shot launched/,'touch release launches shot');
 await eventually(async()=>{const s=await state();return s.status.includes('Impact: Front pier')?s:null},'touch pier impact',6500);
 console.log('PASS touch front pier impact');
 await evaluate('document.querySelector("#reset").click()');
 // Native touch event path must cancel without a phantom shot.
 await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:scene.x,y:scene.y,id:1}]});
 await call('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:scene.x-55,y:scene.y+70,id:1}]});
 await call('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
 s=await state();
 required(!s.status.includes('Shot launched')&&!s.status.includes('In flight'),'touch cancellation does not fire');
 // Orbit-specific acceptance: use actual renderer and actual input, not a simulated camera.
 required(await evaluate('["webgl2","webgpu"].includes(document.querySelector("#yard").dataset.renderer)'),'real 3D renderer selected');
 await evaluate('document.querySelector("#reset").click()');
 const original=await evaluate('JSON.parse(document.querySelector("#yard").dataset.camera)');
 await begin(scene.x+scene.width*.30,scene.y-scene.height*.25);
 await move(scene.x+scene.width*.30-110,scene.y-scene.height*.25+10);
 await end(scene.x+scene.width*.30-110,scene.y-scene.height*.25+10);
 await sleep(1300);
 const rotated=await evaluate('JSON.parse(document.querySelector("#yard").dataset.camera)');
 assert.ok(Math.abs(rotated.theta-original.theta)>.5,'background drag genuinely orbits');
 const rotatedAim=await evaluate(`(async()=>{
  const sh=await import('/src/shot.js'),cam=await import('/src/camera3d.js'),d=await import('/src/destruction.js');
  const c=document.querySelector('#yard'),r=c.getBoundingClientRect(),v=cam.cameraView(JSON.parse(c.dataset.camera),c.width,c.height),s=d.findDemonstration(d.createDestruction(),'rear');
  const a=v.project(sh.LAUNCHER),b=v.project({x:s.aim.x,y:sh.LAUNCHER.y,z:s.aim.z}),dx=(a.x-b.x)*r.width/c.width,dy=(a.y-b.y)*r.height/c.height,reach=s.power*r.height*.37,n=Math.hypot(dx,dy);
  return {x:r.left+a.x*r.width/c.width,y:r.top+a.y*r.height/c.height,dx:dx/n*reach,dy:dy/n*reach,loft:Math.round(s.loft*180/Math.PI)};
 })()`);
 await evaluate(`const l=document.querySelector('#loft');l.value=${rotatedAim.loft};l.dispatchEvent(new Event('input'))`);
 await begin(rotatedAim.x,rotatedAim.y);await move(rotatedAim.x+rotatedAim.dx,rotatedAim.y+rotatedAim.dy);
 assert.equal((await state()).target,'Rear pier','off-home drag preview first hit');
 await end(rotatedAim.x+rotatedAim.dx,rotatedAim.y+rotatedAim.dy);
 await eventually(async()=>{const s=await state();return s.status.includes('Impact: Rear pier')?s:null},'off-home real rear impact',7000);
 await writeFile('artifacts/orbit-rear.png',Buffer.from((await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
 await evaluate('document.querySelector("#reset").click();document.querySelector("#home-camera").click()');await sleep(1600);scene=await getScene();
 await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:scene.x,y:scene.y,id:1}]});
 await call('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:scene.x-45,y:scene.y+65,id:1}]});
 assert.match((await state()).status,/Release to fire/);
 await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:scene.x-45,y:scene.y+65,id:1},{x:scene.x+80,y:scene.y-40,id:2}]});
 await call('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:scene.x-70,y:scene.y+85,id:1},{x:scene.x+100,y:scene.y-70,id:2}]});
 await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.equal((await evaluate('JSON.parse(document.querySelector("#yard").dataset.structure)')).shots,0,'second finger cancels armed shot before pinch');
 await evaluate('document.querySelector("#home-camera").click()');await sleep(1600);scene=await getScene();
 console.log('PASS actual orbit rear first hit and zero-shot touch pinch cancellation');
 // Structural gameplay: the real projectile must punch one tile without disconnecting its bay.
 await evaluate('document.querySelector("#reset").click()');
 await evaluate('document.querySelector("#demo-panel").click()');
 assert.match((await state()).status,/Shot launched/,'infill demo launched via ballistics');
 await eventually(async()=>{const s=await state();return s.status.includes('Impact: Infill panel')?s:null},'infill live impact',7000);
 let structure=await evaluate('JSON.parse(document.querySelector("#yard").dataset.structure)');
 assert.equal(structure.parts['panel-1-1'].broken,true,'local panel tile fractured');
 assert.equal(structure.parts['roof-left'].falling,false,'panel hit keeps west span supported');
 assert.equal(structure.parts['roof-right'].falling,false,'panel hit keeps east span supported');
 const panelImage=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
 await writeFile('artifacts/impact-panel-hole.png',Buffer.from(panelImage.data,'base64'));
 console.log('PASS guided infill hole without structural collapse');
 // Destroy the single real west foundation. West span must fall and land; east remains rooted.
 await evaluate('document.querySelector("#reset").click()');
 await evaluate('document.querySelector("#demo-pier").click()');
 assert.match((await state()).status,/Shot launched/,'pier demo launched via ballistics');
 await eventually(async()=>{const s=await state();return s.status.includes('Impact: Front pier')?s:null},'weak pier impact',7000);
 structure=await evaluate('JSON.parse(document.querySelector("#yard").dataset.structure)');
 assert.equal(structure.parts.front.broken,true,'brittle pier fractured');
 assert.equal(structure.parts['roof-right'].falling,false,'neighbor standing');
 assert.equal(await evaluate('document.querySelector("#demo-panel").disabled'),true,'demo held while roof moves');
 await begin(scene.x,scene.y);await move(scene.x-45,scene.y+65);await end(scene.x-45,scene.y+65);
 assert.equal((await evaluate('JSON.parse(document.querySelector("#yard").dataset.structure)')).shots,1,'quick follow-up held');
 await eventually(async()=>{
  const s=await evaluate('JSON.parse(document.querySelector("#yard").dataset.structure)');
  return s.parts['roof-left'].settled&&s.debris>0?s:null;
 },'unsupported roof lands with debris',7000);
 await eventually(()=>evaluate('!document.querySelector("#demo-panel").disabled'),'firing unlocked after settling');
 const roofImage=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
 await writeFile('artifacts/impact-span-collapse.png',Buffer.from(roofImage.data,'base64'));
 await evaluate('document.querySelector("#demo-panel").click()');
 await eventually(async()=>{const s=await state();return s.status.includes('Impact: Infill panel')?s:null},'successful follow-up after settling',7000);
 await evaluate('document.querySelector("#reset").click()');
 structure=await evaluate('JSON.parse(document.querySelector("#yard").dataset.structure)');
 assert.equal(structure.parts.front.broken,false,'reset restores pier');
 assert.equal(structure.parts['roof-left'].settled,false,'reset restores roof');
 assert.equal(structure.debris,0,'reset clears debris');
 console.log('PASS real shot weak-pier fracture, support-driven collapse, settle and reset');
 // Joint-only break: the supporting pier survives, but its roof loses the only rooted connection.
 await evaluate('document.querySelector("#reset").click()');
 await evaluate('document.querySelector("#demo-joint").click()');
 assert.match((await state()).status,/Shot launched/,'joint demo launched via ballistics');
 await eventually(async()=>{const s=await evaluate('JSON.parse(document.querySelector("#yard").dataset.structure)');return s.shots===1&&s.parts['west-joint'].broken&&s.events.some(e=>e.type==='fracture'&&e.id==='west-joint')?s:null},'live joint fracture',7000);
 structure=await evaluate('JSON.parse(document.querySelector("#yard").dataset.structure)');
 assert.equal(structure.parts['west-joint'].broken,true,'breakable joint directly fractured');
 assert.equal(structure.parts.front.broken,false,'joint-only hit preserves the pier');
 assert.equal(structure.parts['roof-right'].falling,false,'east bay remains supported');
 await eventually(async()=>{
  const s=await evaluate('JSON.parse(document.querySelector("#yard").dataset.structure)');
  return s.parts['roof-left'].settled?s:null;
 },'west span falls after joint-only fracture',7000);
 structure=await evaluate('JSON.parse(document.querySelector("#yard").dataset.structure)');
 assert.equal(structure.parts['roof-left'].offset,0,'roof rests on intact pier without penetration');
 assert.ok(structure.events.some(e=>e.type==='land'&&e.id==='roof-left'),'roof landing recorded');
 assert.equal(structure.parts.front.broken,false);
 assert.equal(structure.parts['roof-right'].settled,false);
 assert.equal((await state()).target,'West joint','impact readout persists after settling');
 assert.match((await state()).status,/Impact: West joint.*Structure settled/);
 const jointImage=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
 await writeFile('artifacts/impact-joint-only-collapse.png',Buffer.from(jointImage.data,'base64'));
 console.log('PASS direct joint fracture releases west roof without destroying pier');
 // Issue #3: ordinary default game mode; genuine pointer nudge then shared guided latch.
 await call('Page.navigate',{url:url+'/'});
 await eventually(()=>evaluate('document.querySelector("#yard")?.dataset.ready==="true"&&!!document.querySelector("#yard").dataset.recovery'),'salvage ready');
 await evaluate('document.querySelector("#yard").scrollIntoView({block:"center"})');await sleep(90);scene=await getScene();
 const cargoState=()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.recovery)');
 const pristine=await cargoState();assert.equal(pristine.remaining,3);assert.equal(pristine.recovered,0);
 const direct=await evaluate(`(async()=>{const sh=await import('/src/shot.js'),sal=await import('/src/salvage.js'),c=document.querySelector('#yard'),r=c.getBoundingClientRect(),s=sal.findRecoveryShot(sal.createRecovery(),'cargo-direct'),v=sh.aimAt(s.aim,s.power,s.loft).velocity;
  const p=sh.project({x:v.x,y:0,z:v.z},{x:0,y:0,z:0}),n=Math.hypot(p.x,p.y),reach=s.power*r.height*.37;
  return {dx:-p.x/n*reach,dy:-p.y/n*reach,loft:Math.round(s.loft*180/Math.PI)};})()`);
 await evaluate(`const s=document.querySelector('#loft');s.value=${direct.loft};s.dispatchEvent(new Event('input'))`);
 await begin(scene.x,scene.y);await move(scene.x+direct.dx,scene.y+direct.dy);
 assert.equal((await state()).target,'Amber cargo','actual pointer preview sees cargo');
 await end(scene.x+direct.dx,scene.y+direct.dy);
 await eventually(async()=>{const g=await cargoState();return g.recovered===1&&!g.moving?g:null},'actual settled Amber cargo',12000);
 assert.equal((await cargoState()).shots,1);
 await evaluate('document.querySelector("#demo-latch").click()');
 await eventually(async()=>{const g=await cargoState();return g.result?.kind==='success'?g:null},'two-shot recovery success',12000);
 let salvage=await cargoState();
 assert.deepEqual(salvage.result,{kind:'success',recovered:2,total:2,lost:0,shots:2,saved:1,score:225});
 assert.match(await evaluate('document.querySelector("#result").textContent'),/225 points/);
 await writeFile('artifacts/salvage-success.png',Buffer.from((await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
 await evaluate('document.querySelector("#reset").click()');
 await eventually(async()=>{const g=await cargoState();return g.remaining===3&&g.recovered===0&&!g.result?g:null},'retry restores budget and result');
 assert.deepEqual(await cargoState(),pristine);
 console.log('PASS actual pointer recovery, gravity latch route, two-shot score and full retry');
 // Three ordinary aim gestures into empty right-of-board space; terminal failure, no score.
 for(let i=0;i<3;i++){
  await begin(scene.x,scene.y);await move(scene.x-50,scene.y-70);
  assert.match((await state()).status,/Release to fire/);
  await end(scene.x-50,scene.y-70);
  await eventually(async()=>{const g=await cargoState();return g.shots===i+1&&!g.inFlight&&!g.moving?g:null},'miss '+(i+1),12000);
 }
 // The last projectile may resolve after this frame's recovery step. Wait for
 // either terminal verdict, not merely an idle flight/movement snapshot.
 salvage=await eventually(async()=>{const g=await cargoState();return g.result?g:null},'terminal salvage verdict after third miss',5000);
 assert.equal(salvage.result.kind,'failed');assert.equal(salvage.result.score,0);assert.equal(salvage.remaining,0);
 assert.equal(salvage.shots,3);assert.equal(salvage.recovered,0);
 assert.match(await evaluate('document.querySelector("#result").textContent'),/Recovery failed.*0 points.*Retry/);
 assert.equal(await evaluate('!document.querySelector("#result").hidden&&!document.querySelector("#reset").hidden&&!document.querySelector("#reset").disabled'),true,'terminal failure and retry are visible');
 await writeFile('artifacts/salvage-failed.png',Buffer.from((await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
 await evaluate('document.querySelector("#reset").click()');
 await eventually(async()=>{const g=await cargoState();return g.remaining===3&&g.recovered===0&&!g.result?g:null},'failed retry');
 console.log('PASS exhausted miss budget, failed result and retry');
 // Issue #4: the ordinary wet yard launches real manual and guided ballistic shots.
 await call('Page.navigate',{url:url+'/?mode=sluice'});
 await eventually(()=>evaluate('document.querySelector("#yard")?.dataset.ready==="true"&&!!JSON.parse(document.querySelector("#yard").dataset.recovery).fluid'),'sluice ready');
 await evaluate('document.querySelector("#yard").scrollIntoView({block:"center"})');await sleep(90);scene=await getScene();
 const wetInitial=await cargoState();assert.equal(wetInitial.fluid.total,26775);assert.equal(wetInitial.fluid.escaped,0);
 assert.equal(wetInitial.fluid.contacts,2);assert.equal(wetInitial.fluid.gateCells,15);
 await writeFile('artifacts/sluice-sealed.png',Buffer.from((await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
 // Aim at the real cistern gate with an ordinary pointer drag; the first hit is the actual solid.
 const breach=await evaluate(`(async()=>{const sh=await import('/src/shot.js'),wet=await import('/src/sluice.js'),c=document.querySelector('#yard'),r=c.getBoundingClientRect(),s=wet.findSluiceShot(wet.createSluice(),'sluice-gate'),v=sh.aimAt(s.aim,s.power,s.loft).velocity;
  const p=sh.project({x:v.x,y:0,z:v.z},{x:0,y:0,z:0}),n=Math.hypot(p.x,p.y),reach=s.power*r.height*.37;
  return {dx:-p.x/n*reach,dy:-p.y/n*reach,loft:Math.round(s.loft*180/Math.PI)};})()`);
 await evaluate(`const s=document.querySelector('#loft');s.value=${breach.loft};s.dispatchEvent(new Event('input'))`);
 await begin(scene.x,scene.y);await move(scene.x+breach.dx,scene.y+breach.dy);
 assert.equal((await state()).target,'Brittle cistern gate');
 await end(scene.x+breach.dx,scene.y+breach.dy);
 await eventually(async()=>{const g=await cargoState();return g.fluid.open&&g.fluid.escaped>0?g:null},'real breach drains cistern',12000);
 await eventually(async()=>{const g=await cargoState();return g.result?.kind==='success'?g:null},'water-caused settled cargo',20000);
 const wetWin=await cargoState();assert.equal(wetWin.result.score,150);assert.equal(wetWin.fluid.total,26775);
 assert.equal(wetWin.fluid.contacts,0);assert.equal(wetWin.fluid.eroded,2);
 assert.deepEqual(wetWin.events.map(e=>e.type),['gate-breach','footing-release','recovered']);
 await writeFile('artifacts/sluice-water-success.png',Buffer.from((await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
 await evaluate('document.querySelector("#reset").click()');
 await eventually(async()=>{const g=await cargoState();return g.remaining===3&&!g.result?g:null},'wet retry');
 assert.deepEqual(await cargoState(),wetInitial);
 await evaluate('document.querySelector("#demo-direct").click()');
 await eventually(async()=>{const g=await cargoState();return g.result?.kind==='success'?g:null},'same yard dry alternative',12000);
 const dryWin=await cargoState();assert.equal(dryWin.result.score,150);assert.equal(dryWin.fluid.escaped,0);
 assert.equal(dryWin.fluid.contacts,2);assert.equal(dryWin.fluid.gateCells,15);
 // Watch the actual accessibility live-region DOM after the settled result.
 // No repeated text-node replacement or hidden-attribute writes at 60Hz.
 const stableMutations=await evaluate(`(async()=>{let changes=0;
  const observer=new MutationObserver(records=>{changes+=records.length;});
  for(const id of ['result','status'])observer.observe(document.getElementById(id),{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['hidden']});
  await new Promise(r=>setTimeout(r,600));observer.disconnect();return changes;})()`);
 assert.equal(stableMutations,0,'stable settled result does not rewrite ARIA live regions');
 assert.deepEqual(await cargoState(),dryWin);
 await writeFile('artifacts/sluice-direct-success.png',Buffer.from((await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
 console.log('PASS sluice ordinary pointer gate, actual water/footing chain, scored recovery, retry and dry direct alternative');
 // Campaign selection, scored one-shot structural stage and persistent local records.
 await evaluate('const p=document.querySelector("#level-picker");p.value="tower";p.dispatchEvent(new Event("change"));');
 await eventually(()=>evaluate('document.querySelector("#yard")?.dataset.ready==="true"&&JSON.parse(document.querySelector("#yard").dataset.campaign).active==="tower"'),'tower selected');
 await evaluate('document.querySelector("#demo-pier").click()');
 await eventually(()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.campaign).towerOutcome?.kind==="success"'),'tower settles',12000);
 const campaign=await evaluate('JSON.parse(document.querySelector("#yard").dataset.campaign)');
 assert.equal(campaign.records.tower.score,150);assert.equal(campaign.records.salvage.score,225);assert.equal(campaign.records.sluice.score,150);
 await evaluate('document.querySelector("#next-stage").click()');
 await eventually(()=>evaluate('document.querySelector("#yard")?.dataset.ready==="true"&&JSON.parse(document.querySelector("#yard").dataset.campaign).active==="salvage"'),'next yard selected');
 assert.equal(await evaluate('JSON.parse(document.querySelector("#yard").dataset.campaign).records.tower.score'),150);
 console.log('PASS campaign picker, structural result, next stage, persistent bests');
 // New data-authored yards: the first lock must NOT release the deck.
 await call('Page.navigate',{url:url+'/?mode=twin-lock'});
 await eventually(()=>evaluate('document.querySelector("#yard")?.dataset.ready==="true"&&JSON.parse(document.querySelector("#yard").dataset.campaign).active==="twin-lock"'),'Twin Lock ready');
 const twinStart=await cargoState();assert.equal(twinStart.pods.length,2);
 await evaluate('document.querySelector("#demo-direct").click()');
 await eventually(async()=>{const g=await cargoState();return g.shots===1&&!g.inFlight&&!g.moving?g:null},'first lock broken');
 let twin=await cargoState();assert.equal(twin.deck.latch,true);assert.equal(twin.deck.angle,0);assert.equal(twin.recovered,0);
 let twinStructure=await evaluate('JSON.parse(document.querySelector("#yard").dataset.structure)');
 assert.equal(twinStructure.parts['lock-west'].broken,true);assert.equal(twinStructure.parts['lock-east'].broken,false);
 await evaluate('document.querySelector("#demo-latch").click()');
 await eventually(async()=>{const g=await cargoState();return g.result?.kind==='success'?g:null},'dual-lock gravity recovery',15000);
 twin=await cargoState();assert.equal(twin.result.score,225);assert.equal(twin.events.some(e=>e.type==='nudge'),false);
 await writeFile('artifacts/twin-lock-success.png',Buffer.from((await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
 await evaluate('document.querySelector("#next-stage").click()');
 await eventually(()=>evaluate('document.querySelector("#yard")?.dataset.ready==="true"&&JSON.parse(document.querySelector("#yard").dataset.campaign).active==="drop-gantry"'),'Drop Gantry selected');
 const gantryStart=await cargoState();
 await writeFile('artifacts/drop-gantry-start.png',Buffer.from((await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
 await evaluate('document.querySelector("#demo-direct").click()');
 await eventually(async()=>{const g=await cargoState();return g.recovered===1&&!g.moving?g:null},'west shelf gravity recovery',12000);
 let gantry=await cargoState();assert.equal(gantry.pods[1].y,gantryStart.pods[1].y);
 await evaluate('document.querySelector("#demo-latch").click()');
 await eventually(async()=>{const g=await cargoState();return g.result?.kind==='success'?g:null},'east shelf gravity recovery',12000);
 gantry=await cargoState();assert.equal(gantry.result.score,225);assert.equal(gantry.events.some(e=>e.type==='nudge'),false);
 assert.equal(await evaluate('document.querySelector("#next-stage").hidden'),false);
 const expanded=await evaluate('JSON.parse(document.querySelector("#yard").dataset.campaign)');
 assert.equal(expanded.records['twin-lock'].score,225);assert.equal(expanded.records['drop-gantry'].score,225);
 await evaluate('document.querySelector("#reset").click()');
 await eventually(async()=>{const g=await cargoState();return g.remaining===3&&g.recovered===0&&!g.result?g:null},'Gantry retry');
 assert.deepEqual(await cargoState(),gantryStart);
 console.log('PASS paired lock fracture gate, actual independent gravity drops, next stage, retry and campaign records');
 await evaluate('document.querySelector("#level-picker").value="baffle-run";document.querySelector("#level-picker").dispatchEvent(new Event("change"))');
 await eventually(()=>evaluate('document.querySelector("#yard")?.dataset.ready==="true"&&JSON.parse(document.querySelector("#yard").dataset.campaign).active==="baffle-run"'),'Baffle Run ready');
 const baffleStart=await cargoState();
 assert.equal(await evaluate('document.querySelector("#demo-latch").textContent'),'Try: nudge Amber');
 await writeFile('artifacts/baffle-run-start.png',Buffer.from((await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
 for(let n=1;n<=2;n++){
  await evaluate('document.querySelector("#demo-direct").click()');
  await eventually(async()=>{const g=await cargoState();return g.shots===n&&!g.inFlight&&!g.moving?g:null},'screen impact '+n);
  const state=await evaluate('JSON.parse(document.querySelector("#yard").dataset.structure)');
  assert.equal(state.parts['baffle-screen'].hp,2-n);
  assert.equal(state.parts['baffle-screen'].broken,n===2);
  assert.deepEqual((await cargoState()).pods,baffleStart.pods);
 }
 await evaluate('document.querySelector("#demo-latch").click()');
 await eventually(async()=>{const g=await cargoState();return g.result?.kind==='success'?g:null},'ground cargo recovery',12000);
 const baffle=await cargoState();assert.equal(baffle.result.score,100);assert.equal(baffle.result.shots,3);
 assert.equal(baffle.events.filter(e=>e.type==='nudge').length,1);
 assert.equal(await evaluate('document.querySelector("#next-stage").hidden'),false);
 assert.equal(await evaluate('document.querySelector("#demo-extra").hidden'),true);
 assert.equal(await evaluate('JSON.parse(document.querySelector("#yard").dataset.campaign).records["baffle-run"].score'),100);
 await writeFile('artifacts/baffle-run-success.png',Buffer.from((await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
 await evaluate('document.querySelector("#reset").click()');
 await eventually(async()=>{const g=await cargoState();return g.remaining===3&&g.recovered===0&&!g.result?g:null},'Baffle Run retry');
 assert.deepEqual(await cargoState(),baffleStart);
 console.log('PASS reinforced screen dents/fracture, unchanged unsupported cargo, genuine third-shot horizontal transfer');

 await evaluate('document.querySelector("#level-picker").value="cascade-cradle";document.querySelector("#level-picker").dispatchEvent(new Event("change"))');
 await eventually(()=>evaluate('document.querySelector("#yard")?.dataset.ready==="true"&&JSON.parse(document.querySelector("#yard").dataset.campaign).active==="cascade-cradle"'),'Cascade Cradle ready');
 const cradleStart=await cargoState();assert.equal(await evaluate('document.querySelector("#demo-extra").hidden'),false);
 assert.equal(await evaluate('document.querySelector("#demo-extra").textContent'),'Try: nudge Teal');
 await writeFile('artifacts/cascade-cradle-start.png',Buffer.from((await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
 await evaluate('document.querySelector("#demo-direct").click()');
 await eventually(async()=>{const g=await cargoState();return g.shots===1&&!g.inFlight&&!g.moving?g:null},'upper shelf release and lower catch',12000);
 let cradle=await cargoState();assert.equal(cradle.recovered,0);assert.equal(cradle.pods[0].support,'solid');assert.ok(Math.abs(cradle.pods[0].y-1.18)<1e-7);assert.deepEqual(cradle.pods[1],cradleStart.pods[1]);
 assert.equal(await evaluate('document.querySelector("#demo-direct").disabled'),true);
 assert.equal(await evaluate('document.querySelector("#demo-latch").disabled'),false);
 await writeFile('artifacts/cascade-cradle-intermediate.png',Buffer.from((await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
 await evaluate('document.querySelector("#demo-latch").click()');
 await eventually(async()=>{const g=await cargoState();return g.shots===2&&g.recovered===1&&!g.moving?g:null},'lower cradle release',12000);
 cradle=await cargoState();assert.equal(cradle.pods[0].support,'trench');assert.deepEqual(cradle.pods[1],cradleStart.pods[1]);
 await evaluate('document.querySelector("#demo-extra").click()');
 await eventually(async()=>{const g=await cargoState();return g.result?.kind==='success'?g:null},'apron cargo recovered',12000);
 cradle=await cargoState();assert.equal(cradle.result.score,200);assert.equal(cradle.result.shots,3);
 assert.deepEqual(cradle.events.filter(e=>e.type==='nudge').map(e=>e.id),['cradle-teal']);
 assert.equal(await evaluate('document.querySelector("#next-stage").hidden'),false);
 assert.equal(await evaluate('JSON.parse(document.querySelector("#yard").dataset.campaign).records["cascade-cradle"].score'),200);
 await writeFile('artifacts/cascade-cradle-success.png',Buffer.from((await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
 await evaluate('document.querySelector("#reset").click()');
 await eventually(async()=>{const g=await cargoState();return g.remaining===3&&g.recovered===0&&!g.result?g:null},'Cascade Cradle retry');
 assert.deepEqual(await cargoState(),cradleStart);
 console.log('PASS real intermediate shelf catch, second drop, independent apron transfer, third hint, progression and reset');


 await evaluate('document.querySelector("#level-picker").value="split-chute";document.querySelector("#level-picker").dispatchEvent(new Event("change"))');
 await eventually(()=>evaluate('document.querySelector("#yard")?.dataset.ready==="true"&&JSON.parse(document.querySelector("#yard").dataset.campaign).active==="split-chute"'),'Split Chute ready');
 const chuteStart=await cargoState();
 await writeFile('artifacts/split-chute-start.png',Buffer.from((await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
 // Manual touch gesture, with no helper or findRecoveryShot call. At 60°
 // this visible lock is reached by pulling back-left, about 9.6% of the
 // board height. The authored lane and the actual first-solid label agree.
 await evaluate('document.querySelector("#yard").scrollIntoView({block:"center"})');
 scene=await getScene();
 await evaluate('const s=document.querySelector("#loft");s.value="60";s.dispatchEvent(new Event("input"))');
 const touchX=scene.x-scene.height*.09171,touchY=scene.y+scene.height*.02905;
 await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:scene.x,y:scene.y,id:8}]});
 await call('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:touchX,y:touchY,id:8}]});
 assert.equal((await state()).target,'Chute lock','manual terminal-yard touch preview');
 await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await eventually(async()=>{const g=await cargoState();return g.shots===1&&!g.moving&&!g.inFlight?g:null},'manual touch releases chute and catches Amber',12000);
 assert.equal(await evaluate('JSON.parse(document.querySelector("#yard").dataset.structure).parts["chute-lock"].broken'),true);
 let chute=await cargoState();assert.equal(chute.recovered,1);assert.equal(chute.pods[0].support,'deck');assert.ok(Math.abs(chute.pods[0].z-1.52)<1e-6);
 const caught=chute.pods[0];
 await writeFile('artifacts/split-chute-caught.png',Buffer.from((await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
 await evaluate('document.querySelector("#demo-latch").click()');
 await eventually(async()=>{const g=await cargoState();return g.shots===2&&!g.inFlight&&!g.moving?g:null},'stop dented',12000);
 chute=await cargoState();assert.deepEqual(chute.pods[0],caught);assert.equal(chute.recovered,1);
 await evaluate('document.querySelector("#demo-latch").click()');
 await eventually(async()=>{const g=await cargoState();return g.result?.kind==='success'?g:null},'stop broken; cargo settled',12000);
 chute=await cargoState();assert.equal(chute.result.score,200);assert.ok(!chute.events.some(e=>e.type==='nudge'));
 assert.match(await evaluate('document.querySelector("#campaign-summary").textContent'),/8\/9 yards/);
 assert.match(await evaluate('document.querySelector("#next-stage").textContent'),/Next: 09 · Double Dispatch/);
 await writeFile('artifacts/split-chute-finale.png',Buffer.from((await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
 await evaluate('document.querySelector("#reset").click()');
 await eventually(async()=>{const g=await cargoState();return g.remaining===3&&g.recovered===0&&!g.result?g:null},'Split Chute retry');
 assert.deepEqual(await cargoState(),chuteStart);
 assert.match(await evaluate('document.querySelector("#campaign-summary").textContent'),/8\/9 yards/);
 console.log('PASS gravity chute obstruction, dented stop, fracture/resumed motion, campaign continuation and retry');

 await evaluate('document.querySelector("#level-picker").value="double-dispatch";document.querySelector("#level-picker").dispatchEvent(new Event("change"))');
 await eventually(()=>evaluate('document.querySelector("#yard")?.dataset.ready==="true"&&JSON.parse(document.querySelector("#yard").dataset.campaign).active==="double-dispatch"'),'Double Dispatch ready');
 const dispatchStart=await cargoState();
 assert.equal(await evaluate('document.querySelector("#relay-progress").textContent'),'0 / 2 stages');
 await evaluate('document.querySelector("#demo-latch").click()');
 await eventually(async()=>{const g=await cargoState();return g.recovered===1&&!g.moving&&!g.inFlight?g:null},'first independent cargo settles',12000);
 assert.deepEqual((await cargoState()).pods[0],dispatchStart.pods[0]);
 assert.equal(await evaluate('document.querySelector("#relay-progress").textContent'),'1 / 2 stages');
 await evaluate('document.querySelector("#demo-direct").click()');
 await eventually(async()=>{const g=await cargoState();return g.result?.kind==='success'?g:null},'second independent cargo settles',12000);
 assert.equal((await cargoState()).result.score,225);
 assert.equal(await evaluate('document.querySelector("#relay-progress").textContent'),'2 / 2 stages');
 assert.match(await evaluate('document.querySelector("#structure-status").textContent'),/Guide rails: INTACT/);
 assert.match(await evaluate('document.querySelector("#campaign-summary").textContent'),/Campaign complete · 9\/9 yards/);
 assert.match(await evaluate('document.querySelector("#next-stage").textContent'),/Replay campaign/);
 await evaluate('document.querySelector("#reset").click()');
 await eventually(async()=>{const g=await cargoState();return g.remaining===3&&g.recovered===0&&!g.result?g:null},'Double Dispatch retry');
 assert.deepEqual(await cargoState(),dispatchStart);
 assert.equal(await evaluate('document.querySelector("#relay-progress").textContent'),'0 / 2 stages');
 console.log('PASS Double Dispatch clean recovery, ninth stage, campaign completion and retry');
 required(exceptions.length===0,'no uncaught browser exceptions: '+exceptions.join('; '));
 console.log('Browser acceptance passed (mouse and touch shots, touch cancel, both piers, release outside, reset).');
}finally{
 try{ws?.close();}catch{}
 for(const p of [browser,server]){try{p?.kill('SIGKILL');}catch{}}
 await rm(root,{recursive:true,force:true,maxRetries:4,retryDelay:200});
}
