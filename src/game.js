import {BOARD,LAUNCHER,TARGETS,OBSTACLES,CAMERA,project,groundFromScreen,aimAt,trace,sampleTrace,lerp} from './shot.js';
import {createDestruction,getColliders,STATIC_OBSTACLES,partBox,applyImpact,stepDestruction,summarize,findDemonstration,structureMoving} from './destruction.js';
const canvas=document.querySelector('#yard'),ctx=canvas.getContext('2d');
const $=s=>document.querySelector(s);
let pointer=null,power=.58,loft=32*Math.PI/180,preview=null,flight=null,impact=null,last=0,now=0;
let world=createDestruction();
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const DRAG_THRESHOLD=8; // CSS pixels, independent of device pixel ratio.
const defaultTarget={x:-3,z:1.5};
let aim={...defaultTarget};
const center={x:0,y:1.1,z:0};
// Keep the board legible on phones and high-density displays while preserving one orthographic world projection.
function viewZoom(){return Math.min(canvas.width/(BOARD.width*CAMERA.scale*1.65),canvas.height/(BOARD.depth*CAMERA.scale*1.55));}
function screen(p){const q=project(p,center),z=viewZoom();return{x:canvas.width/2+q.x*z,y:canvas.height*.55+q.y*z,depth:q.depth};}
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
const stationary=STATIC_OBSTACLES.flatMap(b=>cuboid(b,b.id==='front-wall'?['#6c8791','#435c65','#58737b','#92a7ac']:colors.static));
function decorate(){
 const w=BOARD.width/2,d=BOARD.depth/2;
 polygon([{x:-w,y:0,z:-d},{x:w,y:0,z:-d},{x:w,y:0,z:d},{x:-w,y:0,z:d}],'#304247','#80918b',2);
 for(let x=-6;x<=6;x+=2)line([{x,y:.015,z:-6},{x,y:.015,z:6}],'#506066',.8);
 for(let z=-6;z<=6;z+=2)line([{x:-7,y:.015,z},{x:7,y:.015,z}],'#506066',.8);
 polygon([{x:-5.7,y:.02,z:4.7},{x:5.6,y:.02,z:4.7},{x:5.6,y:.02,z:5.6},{x:-5.7,y:.02,z:5.6}],'#484b46');
 for(let x=-5;x<5;x+=1.6)line([{x,y:.025,z:4.7},{x:x+.7,y:.025,z:5.6}],'#9a7c4b',2);
 for(const b of getColliders(world)){
  polygon([{x:b.min.x-.17,y:.018,z:b.min.z-.17},{x:b.max.x+.17,y:.018,z:b.min.z-.17},{x:b.max.x+.17,y:.018,z:b.max.z+.17},{x:b.min.x-.17,y:.018,z:b.max.z+.17}],'#14272c88');
 }
 const faces=[...stationary];
 for(const p of world.parts.values())if(!p.broken)faces.push(...cuboid(partBox(p),colors[p.material]));
 faces.sort((a,b)=>b.depth-a.depth);
 for(const face of faces)polygon(face.v,face.color,'#20363d',1);
 for(const id of ['front','rear','steel']){
  const p=world.parts.get(id);
  if(p.broken)continue;
  const b=partBox(p),c={x:(b.min.x+b.max.x)/2,y:b.max.y+.4,z:(b.min.z+b.max.z)/2};
  label(c,id==='front'?'A · BRITTLE PIER':id==='rear'?'B · REAR PIER':'STEEL FRAME',
    id==='front'?'#ffca88':'#a8e3e9');
 }
 const left=world.parts.get('roof-left');
 if(!left.broken&&!left.settled)label({x:-3.55,y:left.box.max.y+left.offset+1.06,z:1.3},'WEST SPAN','#ffd394');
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
 preview=trace(trajectory.velocity,{obstacles:getColliders(world)});
 const v=trajectory.velocity, h=Math.hypot(v.x,v.z);
 canvas.dataset.heading=JSON.stringify([v.x/h,v.z/h]);
 $('#power').style.width=Math.round(power*100)+'%';
 $('#power-text').textContent=Math.round(power*100)+'% · pull-back charge';
 if(!flight){
   const hit=preview.impact;
   $('#target').textContent=hit?.label??'No impact';
   $('#status').textContent=pointer?.armed?'Release to fire · '+(hit?.id??'miss'):pointer?'Pull back to arm':'Drag from the launcher to aim; release to fire.';
 }
}
function paint(){
 const rect=canvas.getBoundingClientRect(),ratio=Math.min(window.devicePixelRatio||1,2);
 const w=Math.max(1,Math.round(rect.width*ratio)),h=Math.max(1,Math.round(rect.height*ratio));
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 ctx.clearRect(0,0,w,h);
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
   const color=world.parts.has(shown.impact.id)?'#95edb5':'#fb927e';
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
 pointer=null;flight=null;impact=null;world=createDestruction();aim={...defaultTarget};power=.58;setupPreview();
 canvas.dataset.structure=JSON.stringify(summarize(world));
 $('#status').textContent='Ready. Pull from the launcher, aim and release.';
}
function start(e){
 if(e.button!==0&&e.pointerType==='mouse')return;
 if(flight||pointer||structureMoving(world))return;
 const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*(canvas.width/r.width),y=(e.clientY-r.top)*(canvas.height/r.height);
 const s=screen(LAUNCHER);
 if(Math.hypot(x-s.x,y-s.y)>Math.max(65,Math.min(canvas.width,canvas.height)*.14))return;
 pointer={id:e.pointerId,startX:e.clientX,startY:e.clientY,x,y,armed:false};
 setupPreview();
 canvas.setPointerCapture(e.pointerId);
 canvas.focus({preventScroll:true});e.preventDefault();
}
function drag(e){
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
 aim={x:LAUNCHER.x+vx/distance,z:LAUNCHER.z+vz/distance};
 setupPreview();e.preventDefault();
}
function cancel(e){
 if(pointer&&(e==null||e.pointerId===pointer.id)){pointer=null;setupPreview();}
}
function release(e){
 if(!pointer||e.pointerId!==pointer.id)return;
 drag(e);const armed=pointer.armed;pointer=null;
 if(!armed){setupPreview();return;}
 launch();e.preventDefault();
}
function launch(){
 if(flight||structureMoving(world))return;
 flight={path:preview,elapsed:0,startedAt:performance.now()/1000};
 $('#target').textContent='In flight';
 $('#status').textContent='Shot launched; predicted first solid is '+(preview.impact?.label??'none');
}
function demo(id){
 if(flight||structureMoving(world))return;
 const solution=findDemonstration(world,id);
 if(!solution){$('#status').textContent='No clear trajectory to '+id+'; reset to retry.';return;}
 aim=solution.aim;power=solution.power;loft=solution.loft;
 $('#loft').value=String(Math.round(loft*180/Math.PI));
 $('#loft-value').textContent=$('#loft').value+'°';
 setupPreview();
 if(preview.impact?.id!==id)throw new Error('Demonstration and preview diverged');
 launch();
}
$('#demo-pier').addEventListener('click',()=>demo('front'));
$('#demo-panel').addEventListener('click',()=>demo('panel-1-1'));
$('#demo-joint').addEventListener('click',()=>demo('west-joint'));
canvas.addEventListener('pointerdown',start);
canvas.addEventListener('pointermove',drag);
canvas.addEventListener('pointerup',release);
canvas.addEventListener('pointercancel',cancel);
canvas.addEventListener('lostpointercapture',cancel);
window.addEventListener('blur',()=>cancel(null));
window.addEventListener('keydown',e=>{if(e.key==='Escape'){cancel(null);return;}if(e.key.toLowerCase()==='r'){reset();}});
$('#reset').addEventListener('click',reset);
$('#loft').addEventListener('input',e=>{loft=Number(e.target.value)*Math.PI/180;$('#loft-value').textContent=e.target.value+'°';if(!flight)setupPreview();});
function frame(ms){
 const dt=Math.min(.05,Math.max(0,(ms-last)/1000));last=ms;now=ms/1000;
 const wasMoving=structureMoving(world);
 stepDestruction(world,dt);
 if(wasMoving&&!structureMoving(world)){setupPreview();if(impact)$('#target').textContent=impact.label;$('#status').textContent=(impact?'Impact: '+impact.label+' · ':'')+'Structure settled. Ready for another shot.';}
 if(flight){
   flight.elapsed=Math.min(flight.path.flightTime,Math.max(0,now-flight.startedAt));
   if(flight.elapsed>=flight.path.flightTime){
     const hit=flight.path.impact;
     if(hit){
      const outcome=applyImpact(world,hit);
      impact={...hit,at:now};$('#target').textContent=hit.label;
      const released=world.events.filter(e=>e.type==='release').map(e=>e.id);
      $('#status').textContent='Impact: '+hit.label+' · '+outcome.kind+
       (released.length?' · released '+released.join(', '):'')+'. Reset (R) or fire another shot.';
      preview=trace(aimAt(aim,power,loft).velocity,{obstacles:getColliders(world)});
     }
     else{$('#target').textContent='Miss';$('#status').textContent='No impact. Reset to retry.';}
     flight=null;
   }
 }
 const moving=structureMoving(world);
 for(const id of ['demo-pier','demo-panel','demo-joint'])$( '#'+id).disabled=!!flight||moving;
 if(moving&&!flight)$('#status').textContent='Impact: '+(impact?.label??'Structure')+' · Structure settling — firing temporarily held.';
 const summary=summarize(world);
 $('#structure-status').textContent='West span: '+(summary.parts['roof-left'].falling?'FALLING':summary.parts['roof-left'].settled?'LANDED':'SUPPORTED')+
  ' · East span: '+(summary.parts['roof-right'].falling?'FALLING':summary.parts['roof-right'].settled?'LANDED':'SUPPORTED')+
  ' · debris '+summary.debris;
 canvas.dataset.structure=JSON.stringify(summary);
 paint();canvas.dataset.ready='true';requestAnimationFrame(frame);
}
reset();requestAnimationFrame(frame);
