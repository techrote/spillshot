// Trial 04: an independent, bounded toy sluice yard. The donor grid (the
// same conservative transport and PACKED-to-SAND law as the classic quarry)
// supplies the only mechanism that removes the deck's rigid footing.
import {AIR,ROCK,SAND,PACKED,BED,newFluidGrid,cutBox,loosenPacked,step as stepFluid} from './sim.js';
import {aimAt,trace} from './shot.js';
import {createRecovery,stepRecovery,recoverySummary,recoveryColliders,podBox,POD_RADIUS} from './salvage.js';

export const SIZE=Object.freeze([32,16,32]), CELL=.4;
const [W,H,D]=SIZE;
const idx=(x,y,z)=>x+y*W+z*W*H;
const X=x=>(x-16)*CELL,Y=y=>(y-3)*CELL,Z=z=>(z-16)*CELL;
export const SLUICE_DECK=Object.freeze({x:-1.8,halfWidth:.85,hingeZ:3.5,height:1.6,length:3.12,maxAngle:Math.asin(1.52/3.12)});
export const SLUICE_TRENCH=Object.freeze({x0:-4.8,x1:.4,z0:-2,z1:.4,floor:-.8});
const box=(id,label,x0,y0,z0,x1,y1,z1)=>({id,label,min:{x:X(x0),y:Y(y0),z:Z(z0)},max:{x:X(x1),y:Y(y1),z:Z(z1)}});
const hinge={id:'sluice-hinge',label:'Deck hinge',min:{x:-2.23,y:0,z:3.32},max:{x:-1.37,y:1.51,z:3.68}};
const FOOT=[9,3,16,10,7,18], GATE=[18,3,16,19,8,19];
const region=(range,fn)=>{const [x0,y0,z0,x1,y1,z1]=range;for(let z=z0;z<z1;z++)for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)fn(x,y,z,idx(x,y,z));};
const rocks=[
 [19,3,15,27,9,16], // north cistern wall
 [19,3,19,27,9,20], // south cistern wall
 [26,3,16,27,9,19], // end wall
 [18,3,15,19,9,16],[18,3,19,19,9,20], // gate jambs
 [13,3,15,18,5,16],[13,3,19,18,5,20] // channel edges
];
const reservoir=[19,3,16,26,8,19];
const gateBox=box('sluice-gate','Brittle cistern gate',...GATE);
const plinth=[9,1,16,10,3,17];
const solidBoxes=[box('sluice-plinth','Stone footing plinth',...plinth),...rocks.map((r,i)=>box('sluice-rock-'+i,'Stone channel wall',...r))];
function buildFluid(){
 const cells=new Uint8Array(W*H*D),water=new Uint8Array(cells.length);
 region([0,0,0,W,3,D],(x,y,z,i)=>{cells[i]=y===0?BED:ROCK});
 region([4,1,11,17,3,17],(x,y,z,i)=>{cells[i]=AIR});
 // Rebuild the plinth below the foot's lip: low rock, not another rigid strut.
 region(plinth,(x,y,z,i)=>{cells[i]=ROCK});
 for(const r of rocks)region(r,(x,y,z,i)=>{cells[i]=ROCK});
 region(GATE,(x,y,z,i)=>{cells[i]=ROCK});
 region(FOOT,(x,y,z,i)=>{cells[i]=PACKED});
 region(reservoir,(x,y,z,i)=>{water[i]=255;});
 return newFluidGrid([...SIZE],cells,water,704);
}
// A bonded footing is measured from its actual packed contact to its rock
// plinth, not a timer. Loose wet sand is no longer a rigid support.
function footContacts(g){
 let n=0;
 for(let x=FOOT[0];x<FOOT[3];x++)for(let z=FOOT[2];z<FOOT[5];z++){
  let bonded=true;
  for(let y=FOOT[1];y<FOOT[4];y++)if(g.fluid.cells[idx(x,y,z)]!==PACKED){bonded=false;break;}
  if(bonded)n++;
 }
 return n;
}
function packBoxes(g){
 // Greedy x-runs of the actual packed/sand grid above the floor, matching
 // the visible material. No phantom packed support after erosion.
 const b=[];
 for(let z=1;z<D-1;z++)for(let y=3;y<H-1;y++)for(let x=1;x<W-1;){
  const m=g.fluid.cells[idx(x,y,z)];
  if(m!==PACKED&&m!==SAND){x++;continue;}
  const x0=x;while(x<W-1&&g.fluid.cells[idx(x,y,z)]===m)x++;
  const q=box(m===PACKED?'clay':'grit',m===PACKED?'Packed clay footing':'Loose clay grains',x0,y,z,x,y+1,z+1);
  q.material=m===PACKED?'clay':'grit';b.push(q);
 }
 return b;
}
export function sluiceSolids(g){
 return [...solidBoxes,...(!g.open?[gateBox]:[]),...packBoxes(g)];
}
function impact(g,hit){
 if(hit?.id!=='sluice-gate'||g.open)return null;
 const removed=cutBox(g.fluid,GATE);
 if(!removed)return null;
 g.open=true;g.waterWork=true;g.solids=sluiceSolids(g);
 g.events.push({type:'gate-breach',id:'sluice-gate',cells:removed});
 return {kind:'cistern breached'};
}
export function createSluice(backend=null){
 const g=createRecovery();
 // Preserve the same cargo rules and hinge mechanics but replace the dry
 // yard's geometry, including its obstacles, with this independent layout.
 g.world.parts.clear();g.fluid=buildFluid();g.fluidBackend=backend;g.open=false;g.waterWork=false;g.slumped=0;g.fluidTime=0;g.lastFluid={active:g.fluid.awake.length,moved:0,eroded:0};
 g.pods=[{id:'sluice-cargo',label:'Copper cargo',x:SLUICE_DECK.x+.55,y:SLUICE_DECK.height+POD_RADIUS,z:1.65,
  vx:0,vy:0,vz:0,support:'deck',status:'available',dwell:0}];
 g.layout={deck:SLUICE_DECK,trench:SLUICE_TRENCH,hinge,solids:g=>g.solids,impact,nudgeScale:.23};
 g.solids=sluiceSolids(g);
 return g;
}
export function stepSluice(g,dt){
 g.fluidTime+=Math.min(.05,Math.max(0,dt));
 while(g.fluidTime+1e-9>=1/30){
  g.fluidTime-=1/30;
  g.lastFluid=g.fluidBackend?g.fluidBackend.step(g.fluid):stepFluid(g.fluid);
  // Packed in the donor is normally static even in mid-air. For this authored
  // footing only, a broken vertical bond sheds its now-unrooted packed cells
  // into the existing grain solver. Keep erosion and slumping separate.
  for(let x=FOOT[0];x<FOOT[3];x++)for(let z=FOOT[2];z<FOOT[5];z++){
   let rooted=true;
   for(let y=FOOT[1];y<FOOT[4];y++){
    if(g.fluid.cells[idx(x,y,z)]!==PACKED)rooted=false;
    if(!rooted&&loosenPacked(g.fluid,x,y,z))g.slumped++;
   }
  }
  if(g.lastFluid.moved||g.waterWork)g.solids=sluiceSolids(g);
  if(g.deck.latch&&footContacts(g)===0){
   g.deck.latch=false;
   g.events.push({type:'footing-release',id:'clay',eroded:g.fluid.eroded,tick:g.fluid.tick});
  }
  if(g.open&&g.waterWork&&!g.lastFluid.active)g.waterWork=false;
 }
 stepRecovery(g,dt);
}
function countGate(g){let n=0;region(GATE,(x,y,z,i)=>{if(g.fluid.cells[i]===ROCK)n++;});return n;}
export function sluiceSummary(g){
 let contained=0,total=0,nearFoot=0;
 for(let i=0;i<g.fluid.water.length;i++)total+=g.fluid.water[i];
 region(reservoir,(x,y,z,i)=>{contained+=g.fluid.water[i]});
 region([8,3,15,11,8,20],(x,y,z,i)=>{nearFoot+=g.fluid.water[i]});
 return {...recoverySummary(g),fluid:{open:g.open,contained,escaped:total-contained,total,nearFoot,
  contacts:footContacts(g),eroded:g.fluid.eroded,slumped:g.slumped,gateCells:countGate(g)}};
}
// Surface boxes are real liquid levels derived from fractional mass per voxel.
// Interior stacked water faces are not drawn.
export function sluiceWater(g){
 const b=[],f=g.fluid.water;
 for(let z=1;z<D-1;z++)for(let x=1;x<W-1;x++)for(let y=1;y<H-1;y++){
  const n=f[idx(x,y,z)];if(!n||f[idx(x,y+1,z)])continue;
  const q=box('water','Water',x,y,z,x+1,y+1,z+1);
  q.max.y=q.min.y+CELL*n/255;b.push(q);
 }
 return b;
}
// 3D-only filled-volume boundary: each live voxel retains its exact mass-derived
// vertical extent. Neighbouring cells at the same height share a filled interval,
// so only the exposed strip on a taller cell's side is emitted. A full cell
// meeting water above, or water meeting a full cell below, has no internal
// horizontal face. Fractional gaps and disjoint intervals remain visible.
export function sluiceWaterVolume(g){
 const water=g.fluid.water,out=[];
 const fill=(x,y,z)=>x>=0&&x<W&&y>=0&&y<H&&z>=0&&z<D?water[idx(x,y,z)]:0;
 const top=(y,n)=>n===255?Y(y+1):Y(y)+CELL*n/255;
 // Build contiguous vertical runs in one pass. A fractional top ends a
 // run: water suspended above the resulting air gap is a separate column.
 // These bounds are presentation metadata, never a simulation property.
 for(let z=0;z<D;z++)for(let x=0;x<W;x++)for(let base=0;base<H;){
  if(!fill(x,base,z)){base++;continue;}
  let surface=base;
  while(surface+1<H&&fill(x,surface,z)===255&&fill(x,surface+1,z))surface++;
  const depthBottom=Y(base),depthTop=top(surface,fill(x,surface,z));
  for(let y=base;y<=surface;y++){
   const n=fill(x,y,z);
   const q=box('water-'+idx(x,y,z),'Water',x,y,z,x+1,y+1,z+1);
   q.max.y=top(y,n);
   // Shared box-face index/winding from yard-geometry.js:
   // 0 bottom, 1 top, 2 north, 3 east, 4 south, 5 west.
   const boundaryFaces=[];
   if(fill(x,y-1,z)!==255)boundaryFaces.push({face:0,minY:q.min.y});
   if(n<255||!fill(x,y+1,z))boundaryFaces.push({face:1,minY:q.min.y});
   for(const [face,dx,dz] of [[2,0,-1],[3,1,0],[4,0,1],[5,-1,0]]){
    const neighbour=fill(x+dx,y,z+dz);
    if(neighbour<n)boundaryFaces.push({face,minY:top(y,neighbour)});
   }
   out.push({...q,boundaryFaces,depthBottom,depthTop});
  }
  base=surface+1;
 }
 return out;
}
export function findSluiceShot(g,id){
 const target=id==='sluice-cargo'&&g.pods[0].status==='available'?podBox(g.pods[0]):id==='sluice-gate'&&!g.open?gateBox:null;
 if(!target)return null;
 const x=(target.min.x+target.max.x)/2,z=(target.min.z+target.max.z)/2,obstacles=recoveryColliders(g);
 for(const zz of [target.max.z,z])for(const xx of [x,x+.08,x-.08]){
  for(let elevation=15;elevation<=72;elevation+=3)for(let n=18;n<=100;n+=2){
   const aim={x:xx,z:zz},power=n/100,loft=elevation*Math.PI/180;
   const {velocity}=aimAt(aim,power,loft),path=trace(velocity,{obstacles,ground:false});
   if(path.impact?.id===id)return {aim,power,loft,velocity,path};
  }
 }
 return null;
}
