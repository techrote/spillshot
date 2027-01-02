// Issue #2: authored, deterministic, load-bearing destruction. No global rigid-body solver.
import {OBSTACLES,GRAVITY,aimAt,trace} from './shot.js';

const box=(x0,y0,z0,x1,y1,z1)=>({min:{x:x0,y:y0,z:z0},max:{x:x1,y:y1,z:z1}});
const authored=[
 {id:'front',label:'Front pier',material:'brittle',hp:1,anchor:true,box:box(-3.6,0,.85,-2.2,3.6,2.1)},
 {id:'rear',label:'Rear pier',material:'steel',hp:4,anchor:true,box:box(2,0,-2.9,3.35,3.8,-1.55)},
 {id:'steel',label:'Steel support',material:'steel',hp:4,anchor:true,box:box(-1.67,0,.88,-.8,3.6,2.08)},
 {id:'west-joint',label:'West joint',material:'joint',hp:1,connections:['front'],box:box(-3.3,3.39,2.11,-2.55,3.59,2.275)},
 {id:'east-joint',label:'East joint',material:'joint',hp:1,connections:['steel'],box:box(-1.51,3.39,2.11,-.99,3.59,2.275)},
 {id:'roof-left',label:'West span',material:'steel',hp:5,connections:['west-joint'],box:box(-3.85,3.6,.7,-2.0,4.15,2.3),chunk:true},
 {id:'roof-right',label:'East span',material:'steel',hp:5,connections:['east-joint'],box:box(-1.85,3.6,.7,-.65,4.15,2.3),chunk:true}
];
for(let row=0;row<3;row++)for(let col=0;col<3;col++){
 const x=-1.65+col*.28,y=1.14+row*.49;
 authored.push({id:`panel-${row}-${col}`,label:'Infill panel',material:'infill',hp:1,
  connections:['steel'],box:box(x,y,2.105,x+.265,y+.46,2.18)});
}
export const DEFINITIONS=Object.freeze(authored.map(p=>Object.freeze({...p})));
export const STATIC_OBSTACLES=Object.freeze(OBSTACLES.filter(b=>!['front','rear'].includes(b.id)));
export function createDestruction(){
 return {parts:new Map(DEFINITIONS.map(p=>[p.id,{...p,hp:p.hp,broken:false,falling:false,settled:false,offset:0,vy:0,landed:false}])),
   debris:[],effects:[],events:[],shots:0};
}
export function partBox(p){
 return {min:{...p.box.min,y:p.box.min.y+p.offset},max:{...p.box.max,y:p.box.max.y+p.offset}};
}
export function getColliders(world){
 return [...STATIC_OBSTACLES,...[...world.parts.values()].filter(p=>!p.broken).map(p=>({...partBox(p),id:p.id,label:p.label}))];
}
// A part is supported if its intact connection component reaches a grounded anchor.
// Decorative parts can have support connections but never constitute foundations.
export function recomputeSupports(world){
 const rooted=new Set(),queue=[];
 for(const p of world.parts.values())if(p.anchor&&!p.broken){rooted.add(p.id);queue.push(p.id);}
 for(let i=0;i<queue.length;i++){
  const id=queue[i];
  for(const p of world.parts.values()){
   if(p.broken||p.falling||rooted.has(p.id))continue;
   const from=p.connections?.includes(id);
   const to=world.parts.get(id)?.connections?.includes(p.id);
   if(from||to){rooted.add(p.id);queue.push(p.id);}
  }
 }
 for(const p of world.parts.values()){
  if(p.broken||p.anchor||p.falling||p.settled||rooted.has(p.id))continue;
  p.falling=true;p.vy=0;
  world.events.push({type:'release',id:p.id});
 }
 return rooted;
}
function shed(world,p,count,impactPoint=null){
 const b=partBox(p),cx=(b.min.x+b.max.x)/2,cz=(b.min.z+b.max.z)/2;
 for(let i=0;i<count;i++){
  const phase=(i*2.3999632297)+p.id.length*.7;
  const radius=.08+(i%4)*.09;
  world.debris.push({x:impactPoint?.x??cx+Math.cos(phase)*radius,
   y:Math.max(.08,impactPoint?.y??(b.min.y+b.max.y)/2),
   z:impactPoint?.z??cz+Math.sin(phase)*radius,
   vx:Math.cos(phase)*(1.3+i%3*.35),vy:1.4+(i%5)*.48,
   vz:Math.sin(phase)*(1.3+i%3*.35),age:0,size:.07+(i%3)*.045,
   material:p.material});
 }
}
export function applyImpact(world,hit){
 world.shots++;
 const p=world.parts.get(hit?.id);
 if(!p||p.broken){world.events.push({type:'solid',id:hit?.id??'miss'});return {kind:'solid',hit:hit?.id??'miss'};}
 p.hp=Math.max(0,p.hp-1);
 const broken=p.hp===0;
 // Both real dents and fractures emit a presentation-only local witness.
 world.effects.push({point:{...hit.point},age:0,material:p.material,kind:broken?'fracture':'dent'});
 if(broken){
  p.broken=true;p.falling=false;
  shed(world,p,p.chunk?12:p.material==='infill'?5:11,hit.point);
  world.events.push({type:'fracture',id:p.id,material:p.material});
  recomputeSupports(world);
 }else{
  world.events.push({type:'dent',id:p.id,remaining:p.hp});
 }
 return {kind:broken?'fracture':'dent',hit:p.id,remaining:p.hp,released:world.events.filter(e=>e.type==='release').map(e=>e.id)};
}
export const structureMoving=world=>[...world.parts.values()].some(p=>p.falling&&!p.broken);
const overlapXZ=(a,b)=>a.min.x<b.max.x&&a.max.x>b.min.x&&a.min.z<b.max.z&&a.max.z>b.min.z;
export function stepDestruction(world,dt){
 // Clamp to stable increments even after background tab suspension.
 let remaining=Math.min(Math.max(dt,0),.08);
 while(remaining>0){
  const h=Math.min(remaining,1/120);remaining-=h;
  // Resolve lower pieces first, independently of authored Map insertion order.
  const moving=[...world.parts.values()].filter(p=>p.falling&&!p.broken).sort((a,b)=>partBox(a).min.y-partBox(b).min.y||a.id.localeCompare(b.id));
  for(const p of moving){
   p.vy-=GRAVITY*h;
   const old=partBox(p);
   let floor=0;
   for(const b of STATIC_OBSTACLES)if(overlapXZ(old,b)&&b.max.y<=old.min.y+1e-8)floor=Math.max(floor,b.max.y);
   for(const other of world.parts.values()){
    if(other===p||other.broken)continue;
    const b=partBox(other);
    if(overlapXZ(old,b)&&b.max.y<=old.min.y+1e-8)floor=Math.max(floor,b.max.y);
   }
   p.offset+=p.vy*h;
   if(p.box.min.y+p.offset<=floor){
    p.offset=floor-p.box.min.y;p.vy=0;
    // Contact with a moving lower piece is not a final landing.
    const movingSupport=moving.some(other=>other!==p&&other.falling&&!other.broken&&overlapXZ(old,partBox(other))&&Math.abs(partBox(other).max.y-floor)<1e-8);
    if(movingSupport)continue;
    p.falling=false;p.settled=true;
    if(!p.landed){p.landed=true;shed(world,p,p.chunk?13:3);world.events.push({type:'land',id:p.id});}
   }
  }
  for(const d of world.debris){
   d.age+=h;d.vy-=GRAVITY*h;d.x+=d.vx*h;d.y+=d.vy*h;d.z+=d.vz*h;
   if(d.y<d.size){d.y=d.size;d.vy=Math.abs(d.vy)>.3?-d.vy*.24:0;d.vx*=.85;d.vz*=.85;}
  }
  for(const e of world.effects)e.age+=h;
 }
 world.debris=world.debris.filter(d=>d.age<6);
 world.effects=world.effects.filter(e=>e.age<1.2);
}
export function summarize(world){
 return {shots:world.shots,debris:world.debris.length,
  parts:Object.fromEntries([...world.parts.values()].map(p=>[p.id,{material:p.material,hp:p.hp,broken:p.broken,
   falling:p.falling,settled:p.settled,offset:p.offset}])),
  events:world.events.map(e=>({...e}))};
}
// Search physically valid shots, rather than cheating the support graph for demonstrations.
export function findDemonstration(world,id){
 const p=world.parts.get(id);
 if(!p||p.broken)return null;
 const b=partBox(p),base={x:(b.min.x+b.max.x)/2,z:b.max.z};
 const obstacles=getColliders(world);
 for(const z of [base.z,(b.min.z+b.max.z)/2])for(const x of [base.x,base.x-.14,base.x+.14]){
  for(let elevation=18;elevation<=66;elevation+=3){
   for(let n=18;n<=100;n+=2){
    const power=n/100,loft=elevation*Math.PI/180,aim={x,z};
    const path=trace(aimAt(aim,power,loft).velocity,{obstacles});
    if(path.impact?.id===id)return {aim,power,loft,path};
   }
  }
 }
 return null;
}
