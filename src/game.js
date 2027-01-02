import {BOARD,LAUNCHER,GRAVITY,CAMERA,project,groundFromScreen,aimAt,trace,sampleTrace} from './shot.js';
import {createDestruction,getColliders,STATIC_OBSTACLES,partBox,applyImpact,stepDestruction,summarize,findDemonstration,structureMoving} from './destruction.js';
import {recoveryColliders,beginRecoveryShot,resolveRecoveryShot,stepRecovery,recoverySummary,recoveryMoving,canLaunch,findRecoveryShot,podBox,deckPoint,DECK,HINGE,LATCH,TRENCH} from './salvage.js';
import {stepSluice,sluiceSummary,sluiceWater,findSluiceShot,SLUICE_DECK,SLUICE_TRENCH,SIZE} from './sluice.js';
import {chooseWetBackend,jsBackend} from './wet-backend.js';
import {STAGES,stageFor,stageURL,nextStage,readProgress,recordResult,towerResult,campaignSummary} from './campaign.js';
import {createCamera,cameraView,pickBox} from './camera3d.js';
import {updateOrbitGuide} from './orbit-guide.js';
import {cameraKey,CAMERA_KEY_HELP} from './camera-keys.js';
import {inspectionTargets,focusInspection,updateInspection} from './inspection.js';
import {createRelay,observeRelay,relayLabel} from './relay.js';
import {sceneSnapshot} from './scene3d.js';
import {createYardRenderer} from './webgl-yard.js';
import {createGpuYardRenderer} from './webgpu-yard.js';
import {APPEARANCE_DEFAULT,APPEARANCE_TOGGLES,readAppearance,writeAppearance} from './appearance.js';
const canvas=document.querySelector('#yard'),ctx=canvas.getContext('2d');
const $=s=>document.querySelector(s);
// Live regions represent semantic transitions, not render frames. Replacing
// the same text node every animation frame can cause repeated announcements.
function liveText(selector,value){
 const node=$(selector);if(node.textContent!==value)node.textContent=value;
}
function liveResult(selector,value=null){
 const node=$(selector),hidden=value===null;
 if(node.hidden!==hidden)node.hidden=hidden;
 liveText(selector,value??'');
}
const camera=createCamera(), touches=new Map();let orbit=null,pinch=null,renderer=null;
let glCanvas=null,initialized=false,solverStopped=false;
const requestedRender=new URLSearchParams(location.search).get('render');
let appearanceStorage;try{appearanceStorage=window.localStorage;}catch{}
const appearance=readAppearance(appearanceStorage),options=appearance.options;
function syncAppearance(){
 for(const key of APPEARANCE_TOGGLES)$('#fx-'+key).checked=options[key];
 $('#fx-look').value=options.look;
}
function persistAppearance(){
 const saved=writeAppearance(appearanceStorage,options);
 $('#fx-storage-status').textContent=saved?'Appearance saved on this browser.':'Appearance changed for this visit only.';
}
function freshRenderCanvas(){
 const c=document.createElement?.('canvas');if(c){c.className='yard-3d';c.setAttribute('aria-hidden','true');}return c;
}
function present(){
 if(renderer){
  canvas.before(glCanvas);canvas.classList.add('yard-overlay');
  $('.viewport-note').textContent=renderer.kind.toUpperCase()+' · 3D ORBIT · drag background • pointer zoom • Alt/middle drag pan • Shift/right drag lift';
  canvas.setAttribute('aria-label','Orbitable industrial diorama. Drag launcher to aim or background to orbit. Alt or middle drag pans; wheel zooms at pointer.');
 }else{
  if($('.viewport-note'))$('.viewport-note').textContent='CANVAS 2D · FIXED ORTHOGRAPHIC FALLBACK';
  canvas.setAttribute?.('aria-label','Fixed isometric industrial yard. Pull away from launcher to aim.');
 }
 canvas.dataset.renderer=renderer?.kind??'canvas2d';delete canvas.dataset.fx;
 $('#home-camera').disabled=!renderer||solverStopped;
 const guide=$('#orbit-guide');if(guide)guide.hidden=!renderer;
 const keyboardHelp=$('#camera-key-help');keyboardHelp.hidden=!renderer;keyboardHelp.textContent=renderer?CAMERA_KEY_HELP:'';
 if(renderer)canvas.setAttribute('aria-describedby','camera-key-help');
 else canvas.removeAttribute?.('aria-describedby');
 $('#inspection-panel').hidden=!renderer;
 $('#render-options').hidden=!renderer;
}
function tryGL(){
 glCanvas=freshRenderCanvas();if(!glCanvas)return;
 try{renderer=createYardRenderer(glCanvas);}catch(error){console.warn('WebGL2 startup failed:',error);}
 if(renderer){const owned=glCanvas;owned.addEventListener('webglcontextlost',e=>{e.preventDefault();if(glCanvas===owned)fallback(false);});}
}
function fallback(tryWebGL=true){
 const previous=renderer;renderer=null;previous?.dispose?.();glCanvas?.remove();canvas.classList.remove('yard-overlay');
 if(initialized)cancel(null);orbit=null;pinch=null;touches.clear();glCanvas=null;
 if(tryWebGL)tryGL();
 present();
}
if(requestedRender!=='canvas'&&document.createElement){
 if(requestedRender!=='webgl'&&typeof navigator!=='undefined'&&navigator.gpu){
  glCanvas=freshRenderCanvas();
  const owned=glCanvas;let creating=true,lostDuringCreate=false;
  try{renderer=await createGpuYardRenderer(owned,navigator.gpu,()=>{
   if(creating)lostDuringCreate=true;else if(glCanvas===owned)fallback(true);
  });}catch(error){console.warn('WebGPU startup failed:',error);}
  creating=false;if(lostDuringCreate){renderer?.dispose?.();renderer=null;}
 }
 if(!renderer)tryGL(); // Never reuse a canvas whose other context was already claimed.
}
present();
$('#home-camera').onclick=()=>{if(!solverStopped)camera.home();};
syncAppearance();
$('#fx-storage-status').textContent=appearance.restored?'Saved appearance restored.':'Appearance settings are independent of your yard.';
for(const key of APPEARANCE_TOGGLES)$('#fx-'+key).addEventListener('change',e=>{options[key]=e.target.checked;persistAppearance();});
$('#fx-look').addEventListener('change',e=>{options.look=e.target.value;persistAppearance();});
$('#fx-reset').addEventListener('click',()=>{Object.assign(options,APPEARANCE_DEFAULT);syncAppearance();persistAppearance();});
let pointer=null,power=.58,loft=32*Math.PI/180,preview=null,flight=null,impact=null,last=0,now=0;
const mode=new URLSearchParams(location.search).get('mode');
const tower=mode==='tower',practice=mode==='practice'||tower,sluice=mode==='sluice';
const activeStage=stageFor(mode),custom=activeStage.definition;
const wetBackend=sluice&&window.fetch?await chooseWetBackend(SIZE,{requested:new URLSearchParams(location.search).get('sim')??'auto'}):jsBackend;
canvas.dataset.solver=sluice?wetBackend.name:'not applicable';
const newRecovery=()=>practice?null:sluice?activeStage.create(wetBackend):activeStage.create();
let towerShots=0,towerOutcome=null;
let storage;try{storage=window.localStorage;}catch{}
let records=readProgress(storage);
const contractSummary=()=>sluice?sluiceSummary(recovery):recoverySummary(recovery);
let recovery=newRecovery(),world=recovery?.world??createDestruction(),relay=createRelay(activeStage.id);
const colliders=()=>recovery?recoveryColliders(recovery):getColliders(world);
const moving=()=>recovery?recoveryMoving(recovery):structureMoving(world);
const inspectionRows=(boxes=colliders())=>inspectionTargets({world,recovery,colliders:boxes,custom,practice,sluice});
function refreshInspection(boxes){
 if(!renderer)return;
 updateInspection($('#inspection-panel'),$('#inspection-select'),$('#inspection-focus'),$('#inspection-status'),inspectionRows(boxes),true);
 if(camera.frozen||solverStopped)$('#inspection-focus').disabled=true;
}
$('#inspection-select').addEventListener('change',()=>refreshInspection());
$('#inspection-focus').addEventListener('click',()=>{
 if(renderer&&!solverStopped)focusInspection(camera,inspectionRows(),$('#inspection-select').value);
});
const canFire=()=>!solverStopped&&!flight&&(!tower||(!towerOutcome&&towerShots<3))&&(recovery?canLaunch(recovery):!structureMoving(world));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const DRAG_THRESHOLD=8; // CSS pixels, independent of device pixel ratio.
const defaultTarget={x:-3,z:1.5};
let aim={...defaultTarget};
const center={x:0,y:1.1,z:0};
// Keep the board legible on phones and high-density displays while preserving one orthographic world projection.
function viewZoom(){return Math.min(canvas.width/(BOARD.width*CAMERA.scale*1.65),canvas.height/(BOARD.depth*CAMERA.scale*1.55));}
const view=()=>cameraView(camera.display,canvas.width,canvas.height);
function screen(p){if(renderer)return view().project(p);const q=project(p,center),z=viewZoom();return{x:canvas.width/2+q.x*z,y:canvas.height*.55+q.y*z,depth:q.depth};}
function unproject(x,y){const z=viewZoom();return groundFromScreen((x-canvas.width/2)/z,(y-canvas.height*.55)/z);}
function polygon(points,fill,stroke,width=1){
 ctx.beginPath();points.forEach((p,i)=>{const v=screen(p);i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y);});ctx.closePath();
 if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function cuboid(b,colors){
 const {min:a,max:z}=b;
 const q=(x,y,d)=>({x,y,z:d});
 const faces=[
 {v:[q(a.x,a.y,a.z),q(z.x,a.y,a.z),q(z.x,z.y,a.z),q(a.x,z.y,a.z)],color:colors[1]},
 {v:[q(z.x,a.y,a.z),q(z.x,a.y,z.z),q(z.x,z.y,z.z),q(z.x,z.y,a.z)],color:colors[2]},
 {v:[q(a.x,a.y,z.z),q(z.x,a.y,z.z),q(z.x,z.y,z.z),q(a.x,z.y,z.z)],color:colors[0]},
 {v:[q(a.x,z.y,a.z),q(z.x,z.y,a.z),q(z.x,z.y,z.z),q(a.x,z.y,z.z)],color:colors[3]}
 ];
 return faces.map(f=>({...f,depth:f.v.reduce((s,p)=>s+project(p,center).depth,0)/4}));
}
function line(points,color,width=1,dash=[]){
 ctx.beginPath();points.forEach((p,i)=>{const s=screen(p);i?ctx.lineTo(s.x,s.y):ctx.moveTo(s.x,s.y);});ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
}
function ring(p,r,color,width=2){const s=screen(p);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.ellipse(s.x,s.y,r,r*.48,0,0,Math.PI*2);ctx.stroke();}
function label(p,text,color='#d5e6e1'){
 const s=screen(p);ctx.font='bold 13px ui-monospace,monospace';ctx.textAlign='center';
 ctx.fillStyle='#111f25c9';const w=ctx.measureText(text).width;ctx.fillRect(s.x-w/2-7,s.y-20,w+14,19);ctx.fillStyle=color;ctx.fillText(text,s.x,s.y-6);
}
const colors={brittle:['#edab60','#955c36','#ae703d','#ffc67c'],
 steel:['#8cb3c0','#3c606b','#597e88','#b3d5de'],
 infill:['#d7bb82','#896b45','#bb985d','#f6dca9'],
 joint:['#f1d48f','#a57a32','#c29c52','#fff0b7'],
 static:['#697778','#3e535a','#52696c','#9eaa9f']};
const cargoColors={amber:['#d37c3f','#7d4621','#b2642c','#ffcf85'],teal:['#55b6ba','#266975','#388f96','#b9f5eb'],recovered:['#4f9f6c','#285b4b','#387253','#acdcae']};
const stationary=STATIC_OBSTACLES.flatMap(b=>cuboid(b,b.id==='front-wall'?['#6c8791','#435c65','#58737b','#92a7ac']:colors.static));
function decorate(){
 const w=BOARD.width/2,d=BOARD.depth/2;
 polygon([{x:-w,y:0,z:-d},{x:w,y:0,z:-d},{x:w,y:0,z:d},{x:-w,y:0,z:d}],'#304247','#80918b',2);
 for(let x=-6;x<=6;x+=2)line([{x,y:.015,z:-6},{x,y:.015,z:6}],'#506066',.8);
 for(let z=-6;z<=6;z+=2)line([{x:-7,y:.015,z},{x:7,y:.015,z}],'#506066',.8);
 polygon([{x:-5.7,y:.02,z:4.7},{x:5.6,y:.02,z:4.7},{x:5.6,y:.02,z:5.6},{x:-5.7,y:.02,z:5.6}],'#484b46');
 for(let x=-5;x<5;x+=1.6)line([{x,y:.025,z:4.7},{x:x+.7,y:.025,z:5.6}],'#9a7c4b',2);
 for(const b of (sluice?recovery.solids:custom?recovery.layout.solids(recovery):getColliders(world))){
  polygon([{x:b.min.x-.17,y:.018,z:b.min.z-.17},{x:b.max.x+.17,y:.018,z:b.min.z-.17},{x:b.max.x+.17,y:.018,z:b.max.z+.17},{x:b.min.x-.17,y:.018,z:b.max.z+.17}],'#14272c88');
 }
 const faces=sluice||custom?[]:[...stationary];
 if(recovery){
  const t=recovery.layout?.trench??TRENCH, y=t.floor,D=custom?recovery.layout.deck:sluice?SLUICE_DECK:DECK;
  const q=(x,y,z)=>({x,y,z});
  polygon([q(t.x0,0,t.z0),q(t.x1,0,t.z0),q(t.x1,0,t.z1),q(t.x0,0,t.z1)],'#101e23','#91c6c0',1.5);
  polygon([q(t.x0,y,t.z0),q(t.x1,y,t.z0),q(t.x1,y,t.z1),q(t.x0,y,t.z1)],'#24403e');
  polygon([q(t.x0,0,t.z0),q(t.x1,0,t.z0),q(t.x1,y,t.z0),q(t.x0,y,t.z0)],'#284e50');
  polygon([q(t.x0,0,t.z1),q(t.x1,0,t.z1),q(t.x1,y,t.z1),q(t.x0,y,t.z1)],'#172b2d');
  polygon([q(t.x0,0,t.z0),q(t.x0,0,t.z1),q(t.x0,y,t.z1),q(t.x0,y,t.z0)],'#355f61');
  polygon([q(t.x1,0,t.z0),q(t.x1,0,t.z1),q(t.x1,y,t.z1),q(t.x1,y,t.z0)],'#355f61');
  for(let x=t.x0+.25;x<t.x1-.35;x+=.72)line([q(x,.026,t.z1+.035),q(x+.28,.026,t.z1+.20)],'#c6ae60',2);
  if(D){
  const a=recovery.deck.angle, x0=D.x-D.halfWidth,x1=D.x+D.halfWidth;
  const top=[deckPoint(a,0,x0,D),deckPoint(a,0,x1,D),deckPoint(a,D.length,x1,D),deckPoint(a,D.length,x0,D)];
  const low=top.map(p=>({...p,y:p.y-.09}));
  const addFace=(v,color)=>faces.push({v,color,depth:v.reduce((sum,p)=>sum+project(p,center).depth,0)/v.length});
  addFace([top[0],top[3],low[3],low[0]],'#40666b');
  addFace([top[1],top[2],low[2],low[1]],'#567c81');
  addFace([top[2],top[3],low[3],low[2]],'#4c6a69');
  addFace(top,'#afcfcb');
  faces.push(...cuboid(recovery.layout?.hinge??HINGE,colors.static));
  }
  if(!sluice&&!custom&&recovery.deck.latch)faces.push(...cuboid(LATCH,colors.joint));
  if(sluice){
   const clay=['#bf8750','#78503d','#9a623e','#dcaa65'],grit=['#b39b66','#6a6744','#8b7952','#d7bc7b'];
   for(const b of recovery.solids)faces.push(...cuboid(b,b.id==='sluice-gate'?colors.joint:b.material==='clay'?clay:b.material==='grit'?grit:colors.static));
   for(const b of sluiceWater(recovery))faces.push(...cuboid(b,['#24788bb5','#22667d','#369ca3c4','#65d5d5e5']));
  }
  for(const pod of recovery.pods)if(pod.status!=='lost')faces.push(...cuboid(podBox(pod),pod.status==='recovered'?cargoColors.recovered:(pod===recovery.pods[0])?cargoColors.amber:cargoColors.teal));
 }

 for(const p of world.parts.values())if(!p.broken)faces.push(...cuboid(partBox(p),colors[p.material]));
 faces.sort((a,b)=>b.depth-a.depth);
 for(const face of faces)polygon(face.v,face.color,'#20363d',1);
 if(recovery){
  label({x:(recovery.layout?.trench.x0+recovery.layout?.trench.x1)/2||0,y:.15,z:-.75},'SALVAGE TRENCH','#b4e1ca');
  if(!sluice&&!custom&&recovery.deck.latch)label({x:DECK.x+.24,y:.48,z:.1},'LATCH','#f5d693');
  if(sluice){
   label({x:2.8,y:2.65,z:.5},'HEADWATER','#92ecf0');
   if(!recovery.open)label({x:1,y:2.3,z:1.1},'GATE','#ffdc92');
   if(recovery.deck.latch)label({x:-2.6,y:1.45,z:.45},'CLAY FOOT','#eab87a');
  }
  if(custom)for(const id of custom.hints){const p=world.parts.get(id);if(p&&!p.broken){const b=partBox(p);label({x:(b.min.x+b.max.x)/2,y:b.max.y+.24,z:b.max.z},p.label.toUpperCase(),'#ffdc92');}}
  for(const pod of recovery.pods){
   if(pod.status==='available')label({x:pod.x,y:pod.y+.46,z:pod.z},custom?pod.label.toUpperCase():sluice?'COPPER':pod.id==='cargo-direct'?'AMBER':'TEAL',pod===recovery.pods[0]?'#ffce90':'#a4eee5');
   else if(pod.status==='recovered'){
    // Above-lip locator for an actually settled pod hidden by tall nearby scenery.
    const locator={x:pod.x,y:.12,z:pod.z};
    ring(locator,9,'#a7f0b8',2);line([locator,{...locator,y:.72}],'#a7f0b8',1,[3,3]);
    label({...locator,y:.88},(custom?pod.label.toUpperCase():sluice?'COPPER':pod.id==='cargo-direct'?'AMBER':'TEAL')+' IN','#c5f8cb');
   }
 }

 }
 for(const id of (practice?['front','rear','steel']:[])){
  const p=world.parts.get(id);
  if(p.broken)continue;
  const b=partBox(p),c={x:(b.min.x+b.max.x)/2,y:b.max.y+.4,z:(b.min.z+b.max.z)/2};
  label(c,id==='front'?'A · BRITTLE PIER':id==='rear'?'B · REAR PIER':'STEEL FRAME',
    id==='front'?'#ffca88':'#a8e3e9');
 }
 const left=world.parts.get('roof-left');
 if(practice&&left&&!left.broken&&!left.settled)label({x:-3.55,y:left.box.max.y+left.offset+1.06,z:1.3},'WEST SPAN','#ffd394');
 for(const d of world.debris){
  const s=screen(d);ctx.globalAlpha=clamp(1-d.age/6,0,1);ctx.fillStyle=colors[d.material]?.[0]??'#b5aaaa';
  ctx.fillRect(s.x-3,s.y-3,Math.max(2,d.size*42*viewZoom()),Math.max(2,d.size*42*viewZoom()));ctx.globalAlpha=1;
 }
 for(const e of world.effects){
  const s=screen(e.point);ctx.strokeStyle='rgba(251,190,120,'+clamp(1-e.age/1.2,0,1)+')';
  ctx.beginPath();ctx.arc(s.x,s.y,5+e.age*15,0,Math.PI*2);ctx.stroke();
 }
}
function setupPreview(){
 const trajectory=aimAt(aim,power,loft);
 preview=trace(trajectory.velocity,{obstacles:colliders(),ground:practice});
 const v=trajectory.velocity, h=Math.hypot(v.x,v.z);
 canvas.dataset.heading=JSON.stringify([v.x/h,v.z/h]);
 $('#power').style.width=Math.round(power*100)+'%';
 $('#power-text').textContent=Math.round(power*100)+'% · pull-back charge';
 if(!flight&&!(recovery?.result)&&!towerOutcome){
   const hit=preview.impact;
   $('#target').textContent=hit?.label??'No impact';
   liveText('#status',pointer?.armed?'Release to fire · '+(hit?.id??'miss'):pointer?'Pull back to arm':'Pull back from the launcher, opposite the shot; release to fire.');
 }
}
function paint(){
 const rect=canvas.getBoundingClientRect(),ratio=Math.min(window.devicePixelRatio||1,2);
 const w=Math.max(1,Math.round(rect.width*ratio)),h=Math.max(1,Math.round(rect.height*ratio));
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 ctx.clearRect(0,0,w,h);
 if(renderer){
  if(glCanvas.width!==w||glCanvas.height!==h){glCanvas.width=w;glCanvas.height=h;}
  const scene=sceneSnapshot({world,recovery,sluice,custom,preview,flight,colliders:colliders()});
  try{canvas.dataset.fx=JSON.stringify(renderer.draw(scene,view(),now,options));}catch(error){console.warn('3D draw failed:',error);fallback(renderer.kind==='webgpu');return;}
  canvas.dataset.camera=JSON.stringify(camera.display);
  updateOrbitGuide($('#orbit-guide'),view(),camera.frozen);
  refreshInspection(scene.colliders);
  canvas.dataset.launcher=JSON.stringify(screen(LAUNCHER));
  canvas.dataset.shots=String(tower?towerShots:recovery?contractSummary().remaining:world.shots);
  label({x:0,y:1.85,z:7},'LAUNCHER','#ffcf89');
  const actual=scene.colliders;
  for(const id of practice?['front','rear','steel']:custom?custom.hints:sluice?['sluice-gate','sluice-cargo']:['cargo-direct','cargo-latch','cargo-deck']){
   const b=actual.find(b=>b.id===id);if(!b)continue;
   const p={x:(b.min.x+b.max.x)/2,y:b.max.y+.25,z:(b.min.z+b.max.z)/2},s=screen(p),hit=pickBox(view(),s.x,s.y,actual);
   // Labels are inspection aids only; hide when a different nearer solid occludes the anchor.
   if(!hit||hit.id===id||view().project(hit.point).depth>=s.depth-.15)label(p,b.label.toUpperCase(),'#ffdc92');
  }
  if(pointer){const s=screen(LAUNCHER);ctx.strokeStyle='#f3bd70';ctx.lineWidth=2;ctx.setLineDash([4,5]);ctx.beginPath();ctx.moveTo(s.x,s.y);ctx.lineTo(pointer.x,pointer.y);ctx.stroke();ctx.setLineDash([]);}
  return;
 }
 const gradient=ctx.createLinearGradient(0,0,0,h);gradient.addColorStop(0,'#1c3039');gradient.addColorStop(1,'#15232b');
 ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
 // Draw surface and solids once, using depth from the exact orthographic projection.
 decorate();
 const launcher=screen(LAUNCHER);ring({x:LAUNCHER.x,y:.05,z:LAUNCHER.z},15,'#f7bd66',3);
 polygon([{x:-.42,y:.2,z:6.65},{x:.42,y:.2,z:6.65},{x:.42,y:1.25,z:7.4},{x:-.42,y:1.25,z:7.4}],'#d18d49','#f8cb85',2);
 ctx.fillStyle='#f3c16e';ctx.beginPath();ctx.arc(launcher.x,launcher.y,8,0,Math.PI*2);ctx.fill();
 label({x:0,y:1.85,z:7},'LAUNCHER','#ffcf89');
 const shown=flight?.path??preview;
 if(shown){
  const short=shown.points.filter((p,i)=>i%8===0&&p.t<=Math.min(1.5,shown.flightTime));
  short.push(shown.points[Math.min(shown.points.length-1,Math.ceil(Math.min(1.5,shown.flightTime)/(1/180)))]);
  line(short,'#ffc981bb',2,[6,5]);
  const end=shown.impact?.point;
  if(end){
   const color=(world.parts.has(shown.impact.id)||(recovery?.pods.some(p=>p.id===shown.impact.id)||['cargo-latch','sluice-gate'].includes(shown.impact.id)))?'#95edb5':'#fb927e';
   ring({x:end.x,y:.045,z:end.z},12,color,2.5);
   const s=screen(end);ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath();ctx.arc(s.x,s.y,8,0,Math.PI*2);ctx.stroke();
   const ground=screen({x:end.x,y:0,z:end.z});
   line([end,{x:end.x,y:0,z:end.z}],color,1,[3,4]);
   ctx.fillStyle='#02070b66';ctx.beginPath();ctx.ellipse(ground.x,ground.y,9,4,0,0,Math.PI*2);ctx.fill();
  }
  if(flight){
   const point=sampleTrace(flight.path,flight.elapsed);
   const s=screen(point);
   ctx.fillStyle='#fff3cf';ctx.shadowColor='#ffc06f';ctx.shadowBlur=18;ctx.beginPath();ctx.arc(s.x,s.y,7,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
  }
 }
 if(impact){
   const s=screen(impact.point),alpha=clamp(1-(now-impact.at)/1.5,0,1);
   if(alpha>0){
    ctx.strokeStyle=world.parts.has(impact.id)?`rgba(155,255,191,${alpha})`:`rgba(255,168,114,${alpha})`;
    ctx.lineWidth=3;ctx.beginPath();ctx.arc(s.x,s.y,11+27*(1-alpha),0,Math.PI*2);ctx.stroke();
   }
 }
 if(pointer){
   const s=screen(LAUNCHER);ctx.strokeStyle='#f3bd70';ctx.lineWidth=2;ctx.setLineDash([4,5]);
   ctx.beginPath();ctx.moveTo(s.x,s.y);ctx.lineTo(pointer.x,pointer.y);ctx.stroke();ctx.setLineDash([]);
 }
}
function reset(){
 // Runtime failure is terminal for this state. Retry deliberately starts
 // a fresh document, which runs the ordinary backend qualification again.
 if(solverStopped){location.reload();return;}
 pointer=null;camera.thaw();orbit=null;pinch=null;touches.clear();flight=null;impact=null;towerShots=0;towerOutcome=null;recovery=newRecovery();world=recovery?.world??createDestruction();relay=createRelay(activeStage.id);aim={...defaultTarget};power=.58;loft=32*Math.PI/180;$('#loft').value='32';$('#loft-value').textContent='32°';setupPreview();updateRecoveryUI();campaignUI();
 canvas.dataset.structure=JSON.stringify(summarize(world));
 liveText('#status','Ready. Pull from the launcher, aim and release.');
}
function canvasPoint(x,y){
 const r=canvas.getBoundingClientRect();return {x:(x-r.left)*canvas.width/r.width,y:(y-r.top)*canvas.height/r.height};
}
function pinchMetrics(){
 if(touches.size<2)return null;
 const [a,b]=touches.values(),mid=canvasPoint((a.x+b.x)/2,(a.y+b.y)/2);
 return {...mid,distance:Math.hypot(a.x-b.x,a.y-b.y)};
}
function start(e){
 if(solverStopped)return;
 if(e.pointerType==='touch'){
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.setPointerCapture(e.pointerId);
  if(touches.size>1){cancel(null);orbit=null;pinch=pinchMetrics();e.preventDefault();return;}
 }
 if(pointer||orbit||pinch!==null)return;
 const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*(canvas.width/r.width),y=(e.clientY-r.top)*(canvas.height/r.height);
 const s=screen(LAUNCHER);
 const near=Math.hypot(x-s.x,y-s.y)<=Math.max(65,Math.min(canvas.width,canvas.height)*.14);
 if(renderer&&(!near||e.shiftKey||e.altKey||e.button===1||e.button===2)){
  orbit={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,pan:e.altKey||e.button===1,lift:e.shiftKey||e.button===2};canvas.setPointerCapture(e.pointerId);e.preventDefault();return;
 }
 if(e.button!==0&&e.pointerType==='mouse'||!near||!canFire())return;
 if(renderer&&!view().heading(1,1)){liveText('#status','Aim from above the board. Orbit to a higher view or reset camera.');return;}
 camera.freeze();
 pointer={id:e.pointerId,startX:e.clientX,startY:e.clientY,x,y,armed:false};
 setupPreview();
 canvas.setPointerCapture(e.pointerId);
 canvas.focus({preventScroll:true});e.preventDefault();
}
function drag(e){
 if(touches.has(e.pointerId)){
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});if(touches.size>1){
   const next=pinchMetrics();
   if(renderer&&pinch&&pinch.distance>0&&next.distance>0){
    // First follow the midpoint, then zoom around the moved anchor.
    camera.pan(next.x-pinch.x,next.y-pinch.y,canvas.width,canvas.height);
    camera.zoomAt(Math.log(pinch.distance/next.distance)/.0017,next.x,next.y,canvas.width,canvas.height);
   }
   pinch=next;e.preventDefault();return;
  }
 }
 if(orbit?.id===e.pointerId){const dx=e.clientX-orbit.x,dy=e.clientY-orbit.y;
  if(orbit.pan){const r=canvas.getBoundingClientRect();camera.pan(dx*canvas.width/r.width,dy*canvas.height/r.height,canvas.width,canvas.height);}
  else if(orbit.lift)camera.lift(dy);else camera.orbit(dx,dy);orbit.x=e.clientX;orbit.y=e.clientY;e.preventDefault();return;}
 if(!pointer||pointer.id!==e.pointerId)return;
 const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*(canvas.width/r.width),y=(e.clientY-r.top)*(canvas.height/r.height);
 pointer.x=x;pointer.y=y;
 const cssX=e.clientX-pointer.startX,cssY=e.clientY-pointer.startY;
 pointer.armed=Math.hypot(cssX,cssY)>=DRAG_THRESHOLD;
 if(!pointer.armed){setupPreview();e.preventDefault();return;}
 const dx=cssX*canvas.width/r.width,dy=cssY*canvas.height/r.height;
 power=clamp(Math.hypot(cssX,cssY)/(r.height*.37),.12,1);
 // Invert a screen displacement with a common scale, then use its unit heading.
 const origin=groundFromScreen(0,0),projection=groundFromScreen(-cssX,-cssY);
 const vx=projection.x-origin.x,vz=projection.z-origin.z,distance=Math.hypot(vx,vz);
 const heading=renderer?view().heading(dx,dy):{x:vx/distance,z:vz/distance};
 if(!heading){pointer.armed=false;return;}
 aim={x:LAUNCHER.x+heading.x,z:LAUNCHER.z+heading.z};
 setupPreview();e.preventDefault();
}
function cancel(e){
 if(pointer&&(e==null||e.pointerId===pointer.id)){pointer=null;camera.thaw();setupPreview();}
}
function release(e){
 if(touches.has(e.pointerId)){touches.delete(e.pointerId);if(pinch!==null){if(!touches.size)pinch=null;else if(touches.size>1)pinch=pinchMetrics();return;}}
 if(orbit?.id===e.pointerId){const o=orbit;orbit=null;if(Math.hypot(e.clientX-o.startX,e.clientY-o.startY)<5&&!o.lift&&!o.pan){const r=canvas.getBoundingClientRect(),hit=pickBox(view(),(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height,colliders());if(hit&&!['ground','trench-floor'].includes(hit.id))camera.focus({x:(hit.box.min.x+hit.box.max.x)/2,y:(hit.box.min.y+hit.box.max.y)/2,z:(hit.box.min.z+hit.box.max.z)/2});}return;}
 if(!pointer||e.pointerId!==pointer.id)return;
 drag(e);const armed=pointer.armed;pointer=null;camera.thaw();
 if(!armed){setupPreview();return;}
 launch();e.preventDefault();
}
function launch(){
 if(!canFire())return;
 if(recovery&&!beginRecoveryShot(recovery))return;
 if(tower)towerShots++;
 flight={path:preview,velocity:aimAt(aim,power,loft).velocity,elapsed:0,startedAt:performance.now()/1000};
 updateRecoveryUI();
 $('#target').textContent='In flight';
 liveText('#status','Shot launched; predicted first solid is '+(preview.impact?.label??'none'));
}
function demo(id){
 if(!canFire())return;
 const solution=sluice?findSluiceShot(recovery,id):recovery?findRecoveryShot(recovery,id):findDemonstration(world,id);
 if(!solution){liveText('#status','No clear trajectory to '+id+'; reset to retry.');return;}
 aim=solution.aim;power=solution.power;loft=solution.loft;
 $('#loft').value=String(Math.round(loft*180/Math.PI));
 $('#loft-value').textContent=$('#loft').value+'°';
 setupPreview();
 if(preview.impact?.id!==id)throw new Error('Demonstration and preview diverged');
 launch();
}
$('#demo-direct').addEventListener('click',()=>demo(custom?custom.hints[0]:sluice?'sluice-cargo':'cargo-direct'));
$('#demo-latch').addEventListener('click',()=>demo(custom?custom.hints[1]:sluice?'sluice-gate':'cargo-latch'));
$('#demo-extra').addEventListener('click',()=>{if(custom?.hints[2])demo(custom.hints[2]);});
for(const el of document.querySelectorAll('.practice-only'))el.hidden=!practice;
for(const el of document.querySelectorAll('.recovery-only'))el.hidden=practice;
if(sluice){
 document.title='Spillshot · Sluice yard';$('#mode-title').textContent='THE SLUICE YARD';$('#mode-trial').textContent='Spillshot / Campaign 03';
 $('#mode-intro').textContent='Open the cistern to wash away the clay footing, or nudge the cargo directly.';
 $('#demo-direct').textContent='Try: nudge Copper cargo';$('#demo-latch').textContent='Try: breach cistern';
 $('#fluid-panel').hidden=false;$('#salvage-help').hidden=true;$('#sluice-help').hidden=false;
}
if(custom){
 document.title='Spillshot · '+custom.name;$('#mode-title').textContent=custom.title;$('#mode-trial').textContent='Spillshot / Campaign '+custom.name.slice(0,2);
 $('#mode-intro').textContent=custom.brief;$('#salvage-help').textContent=custom.help+' Pull back from the launcher, opposite the shot. Three shots. Retry (R) restores every object.';
 for(const [i,id] of custom.hints.entries()){const part=world.parts.get(id),pod=recovery.pods.find(p=>p.id===id);const button=$(['#demo-direct','#demo-latch','#demo-extra'][i]);button.hidden=false;button.textContent=part?'Try: break '+part.label:'Try: nudge '+pod.label;}
}
if(practice){$('#mode-title').textContent='THE BREAKING YARD';$('#mode-trial').textContent='Spillshot / Trial 02';$('#mode-intro').textContent='Fracture brittle piers, punch holes in infill and watch unsupported spans fall.';}
// Unlike unlimited structural practice, Tower has a three-shot contract.
if(tower){
 $('#mode-intro').textContent=activeStage.brief;
 $('#mode-trial').textContent='Spillshot / Campaign 01';
 $('#tower-panel').hidden=false;
}
const picker=$('#level-picker');
picker.value=mode==='practice'?'practice':activeStage.id;
picker.addEventListener('change',()=>{location.href=picker.value==='practice'?'?mode=practice':stageURL(picker.value);});
function campaignUI(){
 if(tower&&!flight&&!towerOutcome)towerOutcome=towerResult(world,towerShots);
 const result=tower?towerOutcome:recovery?.result;
 if(tower){
  $('#tower-shots').textContent=(3-towerShots)+' / 3 shots left';
  liveResult('#tower-result',towerOutcome?(towerOutcome.kind==='success'?'West landed; east intact! ':'Contract failed. ')+towerOutcome.score+' points. Retry (R).':null);
  if(towerOutcome)liveText('#status',towerOutcome.kind==='success'?'West span settled at the lower yard. Choose the next yard or retry.':'Contract failed. Retry the yard.');
 }
 const previous=records;
 if(mode!=='practice')records=recordResult(records,activeStage.id,result,storage);
 const overview=campaignSummary(records);
 if(previous!==records||!$('#campaign-progress').textContent){
  $('#campaign-summary').textContent=(overview.complete?'Campaign complete · ':'')+overview.cleared+'/'+overview.total+' yards · '+overview.score+' best pts';
  $('#campaign-progress').textContent=STAGES.map(stage=>records[stage.id]?stage.name+': '+records[stage.id].score+' pts / '+records[stage.id].shots+' shot'+(records[stage.id].shots===1?'':'s'):stage.name+': not cleared').join(' | ');
 }
 const next=mode==='practice'?null:nextStage(activeStage.id);
 const finish=mode!=='practice'&&!next&&result?.kind==='success';
 $('#next-stage').hidden=!((next||finish)&&result?.kind==='success');
 if(next){$('#next-stage').href=stageURL(next.id);$('#next-stage').textContent='Next: '+next.name+' ↗';}
 else if(finish){const destination=overview.firstUncleared??STAGES[0].id;$('#next-stage').href=stageURL(destination);$('#next-stage').textContent=(overview.complete?'Replay campaign':'Continue: '+stageFor(destination).name)+' ↗';}
 canvas.dataset.campaign=JSON.stringify({active:mode==='practice'?'practice':activeStage.id,records,towerShots:tower?towerShots:undefined,towerOutcome:tower?towerOutcome:undefined});
}
$('#demo-pier').addEventListener('click',()=>demo('front'));
$('#demo-panel').addEventListener('click',()=>demo('panel-1-1'));
$('#demo-joint').addEventListener('click',()=>demo('west-joint'));
canvas.addEventListener('keydown',e=>{
 if(renderer&&!solverStopped&&!pointer&&!orbit&&pinch===null&&cameraKey(camera,e,canvas.width,canvas.height))e.preventDefault();
});
canvas.addEventListener('pointerdown',start);
canvas.addEventListener('pointermove',drag);
canvas.addEventListener('pointerup',release);
function abort(e){cancel(e);if(orbit?.id===e.pointerId)orbit=null;touches.delete(e.pointerId);if(!touches.size)pinch=null;else if(pinch!==null&&touches.size>1)pinch=pinchMetrics();}
canvas.addEventListener('pointercancel',abort);
canvas.addEventListener('lostpointercapture',abort);
canvas.addEventListener('contextmenu',e=>{if(renderer)e.preventDefault();});
canvas.addEventListener('wheel',e=>{if(renderer){
 const at=canvasPoint(e.clientX,e.clientY);
 const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.getBoundingClientRect().height:1);
 camera.zoomAt(delta,at.x,at.y,canvas.width,canvas.height);e.preventDefault();
}},{passive:false});
canvas.addEventListener('auxclick',e=>{if(renderer&&e.button===1)e.preventDefault();});
window.addEventListener('blur',()=>{cancel(null);orbit=null;pinch=null;touches.clear();});
window.addEventListener('keydown',e=>{if(e.key==='Escape'){cancel(null);return;}if(e.key.toLowerCase()==='r'){reset();}});
$('#reset').addEventListener('click',reset);
$('#restart-js').addEventListener('click',()=>{
 if(!solverStopped||wetBackend===jsBackend)return;
 const url=new URL(location.href);url.searchParams.set('sim','js');location.href=url.href;
});
$('#loft').addEventListener('input',e=>{if(solverStopped)return;loft=Number(e.target.value)*Math.PI/180;$('#loft-value').textContent=e.target.value+'°';if(!flight)setupPreview();});
function updateRecoveryUI(){
 if(!recovery)return;
 const s=contractSummary();
 $('#cargo-count').textContent=s.recovered+' / '+s.total+' recovered';
 $('#shot-count').textContent=s.remaining+(s.remaining===1?' shot left':' shots left');
 $('#cargo-state').textContent=s.pods.map(p=>p.label+': '+(p.status==='available'?(p.support?'not recovered':'moving'):p.status)).join(' · ');
 liveResult('#result',s.result?(s.result.kind==='success'?'Yard cleared!':'Recovery failed.')+' '+s.result.recovered+'/'+s.result.total+' recovered · '+s.result.score+' points'+(s.result.saved?' · '+s.result.saved+' shot saved':'')+(s.result.lost?' · '+s.result.lost+' lost':'')+'. Retry (R).':null);
 if(s.result)liveText('#status',s.result.kind==='success'?'All cargo settled in the trench.':'No complete recovery. Retry to start fresh.');
 for(const [i,id] of ['demo-direct','demo-latch','demo-extra'].entries()){
  const target=custom?.hints[i];
  $('#'+id).disabled=!canFire()||(custom?(target?world.parts.has(target)?world.parts.get(target).broken:s.pods.find(p=>p.id===target).status!=='available':true):i===2?true:id==='demo-direct'?s.pods[0].status!=='available':sluice?s.fluid.open:!s.deck.latch);
 }
 if(sluice){
  $('#fluid-status').textContent=wetBackend.name+' · '+(s.fluid.open?'Breached':'Sealed')+' · '+Math.round(s.fluid.total?s.fluid.escaped/s.fluid.total*100:0)+'% water outside cistern';
  $('#foot-status').textContent=s.fluid.contacts+' bonded footing contacts · '+s.fluid.eroded+' wetted clay · '+s.fluid.slumped+' shed grains';
 }
 $('#relay-panel').hidden=!relay;
 if(relay){
  observeRelay(relay,recovery);
  $('#relay-title').textContent=relay.title;
  const label=relayLabel(relay),status=$('#relay-status');
  if(status.textContent!==label)status.textContent=label;
  $('#relay-progress').textContent=relay.completed+' / '+relay.steps.length+' stages';
  $('#relay-panel').dataset.state=relay.state;
  canvas.dataset.relay=JSON.stringify(relay);
 }
 canvas.dataset.recovery=JSON.stringify(s);
}
function stopWetSolver(error){
 // Freeze the last displayed frame and its recovery receipt. Never silently
 // continue a failed native tick or reset an inert in-document simulation.
 solverStopped=true;pointer=null;orbit=null;pinch=null;touches.clear();camera.thaw();
 canvas.dataset.solver='Stopped · '+wetBackend.name;
 for(const id of ['demo-direct','demo-latch','demo-extra','demo-pier','demo-panel','demo-joint','loft','home-camera','inspection-focus'])$('#'+id).disabled=true;
 $('#restart-js').hidden=wetBackend===jsBackend;
 $('#reset').textContent='Restart yard (fresh session)';
 $('#fluid-status').textContent='Stopped · '+wetBackend.name;
 liveText('#status','Fluid solver stopped safely: '+error.message+' · Restart yard, or explicitly start a fresh JavaScript yard if offered.');
}
function frame(ms){
 if(solverStopped)return;
 const dt=Math.min(.05,Math.max(0,(ms-last)/1000));last=ms;now=ms/1000;camera.step(dt);
 const wasMoving=moving();
 if(sluice){try{stepSluice(recovery,dt);}catch(error){
  stopWetSolver(error);return;
 }}else if(recovery)stepRecovery(recovery,dt);else stepDestruction(world,dt);
 if(wasMoving&&!moving()){setupPreview();if(impact)$('#target').textContent=impact.label;liveText('#status',(impact?'Impact: '+impact.label+' · ':'')+'Structure settled. Ready for another shot.');}
 if(flight){
   flight.elapsed=Math.min(flight.path.flightTime,Math.max(0,now-flight.startedAt));
   if(flight.elapsed>=flight.path.flightTime){
     const hit=flight.path.impact;
     if(hit){
      const incoming={...flight.velocity,y:flight.velocity.y-GRAVITY*flight.path.flightTime};
      const outcome=recovery?resolveRecoveryShot(recovery,hit,incoming):applyImpact(world,hit);
      impact={...hit,at:now};$('#target').textContent=hit.label;
      const released=world.events.filter(e=>e.type==='release').map(e=>e.id);
      liveText('#status','Impact: '+hit.label+' · '+outcome.kind+
       (released.length?' · released '+released.join(', '):'')+'. Reset (R) or fire another shot.');
      preview=trace(aimAt(aim,power,loft).velocity,{obstacles:colliders(),ground:practice});
     }
     else{if(recovery)resolveRecoveryShot(recovery,null,flight.velocity);$('#target').textContent='Miss';liveText('#status','No impact.'+(recovery?' Use remaining shots.':' Reset to retry.'));}
     flight=null;
   }
 }
 const busy=moving();
 for(const id of ['demo-pier','demo-panel','demo-joint'])$( '#'+id).disabled=!canFire();
 if(busy&&!flight)liveText('#status','Impact: '+(impact?.label??'Structure')+' · '+(sluice?'Water, clay and cargo settling':recovery?'Cargo or deck settling':'Structure settling')+' — firing temporarily held.');
 const summary=summarize(world);
 if(custom?.id==='double-dispatch')$('#structure-status').textContent='Guide rails: '+(['dispatch-divider','dispatch-west','dispatch-east'].every(id=>world.parts.get(id)?.hp===4&&!world.parts.get(id)?.broken)?'INTACT':'DAMAGED')+' · Separate apron transfer';
 else if(custom)$('#structure-status').textContent=custom.hints.map(id=>{const p=world.parts.get(id);return p?p.label+': '+(p.broken?'FRACTURED':p.hp+' HP'):recovery.pods.find(p=>p.id===id).label+': '+recovery.pods.find(p=>p.id===id).status.toUpperCase();}).join(' · ')+(custom.deck?' · '+(recovery.deck.latch?'Deck supported':'Deck released'):custom.cargo.some(p=>p.support==='ground')?' · Ground transfer':' · Gravity drop');
 else if(sluice)$('#structure-status').textContent=recovery.deck.latch?'Deck supported by bonded clay':'Deck released · gravity hinge';
 else $('#structure-status').textContent='West span: '+(summary.parts['roof-left'].falling?'FALLING':summary.parts['roof-left'].settled?'LANDED':'SUPPORTED')+
  ' · East span: '+(summary.parts['roof-right'].falling?'FALLING':summary.parts['roof-right'].settled?'LANDED':'SUPPORTED')+
  ' · debris '+summary.debris;
 canvas.dataset.structure=JSON.stringify(summary);
 updateRecoveryUI();campaignUI();
 paint();canvas.dataset.ready='true';requestAnimationFrame(frame);
}
reset();initialized=true;requestAnimationFrame(frame);
