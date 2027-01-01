// Scene records are presentation-only copies. Simulation/query remain authoritative.
import {BOARD,LAUNCHER, sampleTrace} from './shot.js';
import {partBox,STATIC_OBSTACLES} from './destruction.js';
import {podBox,deckPoint,DECK,TRENCH,HINGE,LATCH} from './salvage.js';
import {sluiceWaterVolume,SLUICE_DECK,SLUICE_TRENCH} from './sluice.js';
const palette={brittle:'#e5a561',steel:'#88adba',infill:'#cbbb90',joint:'#e4c77b',static:'#667e82',clay:'#b98152',grit:'#b3a175',amber:'#e18b40',teal:'#46bdc2',recovered:'#67b87d',water:'#42a6af',base:'#364d53',floor:'#657c79',trench:'#345558',launcher:'#f2b15c'};
const v=(x,y,z)=>({x,y,z});
const box=(x,y,z,X,Y,Z)=>({min:v(x,y,z),max:v(X,Y,Z)});
export function sceneSnapshot({world,recovery,sluice,custom,preview,flight,colliders}){
 const solids=[],lines=[];
 // A dent survives the impact pulse and belongs to a surviving real part,
 // not the debris or the projectile. The event history is authoritative.
 const dents=new Map();
 for(const e of world.events??[])if(e.type==='dent')dents.set(e.id,(dents.get(e.id)??0)+1);
 const push=(id,b,material,extra={})=>solids.push({id,min:{...b.min},max:{...b.max},material,color:palette[material]??palette.static,...extra});
 const w=BOARD.width/2,d=BOARD.depth/2,t=recovery?(recovery.layout?.trench??(sluice?SLUICE_TRENCH:TRENCH)):null;
 push('base',box(-w,-1.05,-d,w,-.85,d),'base');
 if(t){
  push('floor-west',box(-w,-.85,-d,t.x0,0,d),'floor');push('floor-east',box(t.x1,-.85,-d,w,0,d),'floor');
  push('floor-north',box(t.x0,-.85,-d,t.x1,0,t.z0),'floor');push('floor-south',box(t.x0,-.85,t.z1,t.x1,0,d),'floor');
  push('trench',box(t.x0,-.85,t.z0,t.x1,t.floor,t.z1),'trench');
 }else push('floor',box(-w,-.85,-d,w,0,d),'floor');
 const inside=(x,z)=>t&&x>t.x0&&x<t.x1&&z>t.z0&&z<t.z1;
 for(let x=-6;x<=6;x+=2)for(let z=-6;z<6;z+=.5)if(!inside(x,z+.25))lines.push({points:[v(x,.009,z),v(x,.009,z+.5)],color:'#344c51'});
 for(let z=-6;z<=6;z+=2)for(let x=-7;x<7;x+=.5)if(!inside(x+.25,z))lines.push({points:[v(x,.009,z),v(x+.5,.009,z)],color:'#344c51'});
 for(const b of colliders){
  if(['deck','cargo-ramp','ground','trench-floor'].includes(b.id)||recovery?.pods.some(p=>p.id===b.id))continue;
  const p=world.parts.get(b.id);
  push(b.id,b,p?.material??b.material??(b.id.includes('latch')||b.id.includes('gate')?'joint':'static'),{damage:p?.hp??null,dents:p&&!p.broken?(dents.get(p.id)??0):0,...(p?.falling&&!p.broken?{motion:{kind:'fall',y:p.vy}}:{})});
 }
 if(recovery){
  const D=custom?recovery.layout.deck:sluice?SLUICE_DECK:DECK;
  if(D){const a=recovery.deck.angle,x0=D.x-D.halfWidth,x1=D.x+D.halfWidth;
   const top=[deckPoint(a,0,x0,D),deckPoint(a,0,x1,D),deckPoint(a,D.length,x1,D),deckPoint(a,D.length,x0,D)];
   const bottom=top.map(p=>({...p,y:p.y-.09}));
   solids.push({id:'deck-visible',material:'steel',color:palette.steel,corners:[...bottom,...top]});
  }
  for(const p of recovery.pods)if(p.status!=='lost')push(p.id,podBox(p),p.status==='recovered'?'recovered':p===recovery.pods[0]?'amber':'teal',{cargoStatus:p.status});
  if(sluice)for(const b of sluiceWaterVolume(recovery))push(b.id,b,'water',{boundaryFaces:b.boundaryFaces,depthBottom:b.depthBottom,depthTop:b.depthTop});
 }
 for(const [i,b] of world.debris.entries())push('debris-'+i,box(b.x-b.size/2,b.y-b.size/2,b.z-b.size/2,b.x+b.size/2,b.y+b.size/2,b.z+b.size/2),b.material,{motion:{kind:'debris',x:b.vx,y:b.vy,z:b.vz,age:b.age}});
 push('launcher-plinth',box(-.58,-.35,6.35,.58,.15,7.65),'base');
 push('launcher',box(-.35,.15,6.77,.35,1.02,7.23),'launcher');
 const shown=flight?.path??preview;
 if(shown){
  const path=shown.points.filter((p,i)=>i%8===0&&p.t<=Math.min(1.5,shown.flightTime));
  path.push(shown.points[Math.min(shown.points.length-1,Math.ceil(Math.min(1.5,shown.flightTime)/(1/180)))]);
  lines.push({points:path,color:'#ffd28b',aimPreview:!flight});
  if(shown.impact){const p=shown.impact.point,r=.11;push('predicted-impact',box(p.x-r,p.y-r,p.z-r,p.x+r,p.y+r,p.z+r),'launcher');}
 }
 if(flight){const p=sampleTrace(flight.path,flight.elapsed),r=.12;push('projectile',box(p.x-r,p.y-r,p.z-r,p.x+r,p.y+r,p.z+r),'launcher');}
 return {version:1,solids,lines,effects:world.effects.map(e=>({point:{...e.point},age:e.age,material:e.material,kind:e.kind})),colliders:colliders.map(b=>({...b,min:{...b.min},max:{...b.max}}))};
}
