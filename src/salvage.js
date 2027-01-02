// Issue #3, an authored miniature recovery yard. Cargo is a gameplay body,
// separate from cosmetic fragments. A contained body must physically settle.
import {BOARD,GRAVITY,aimAt,trace} from './shot.js';
import {createDestruction,getColliders,applyImpact,stepDestruction,structureMoving} from './destruction.js';

export const SHOT_LIMIT=3;
export const POD_RADIUS=.22;
export const TRENCH=Object.freeze({x0:-6.45,x1:6.45,z0:-1.85,z1:.45,floor:-.62});
export const DECK=Object.freeze({x:-5.43,halfWidth:.68,hingeZ:3.25,height:1.55,length:3.12,maxAngle:Math.asin(1.47/3.12)});
export const HINGE=Object.freeze({id:'cargo-hinge',label:'Deck hinge',min:{x:DECK.x-.48,y:0,z:DECK.hingeZ-.18},max:{x:DECK.x+.48,y:DECK.height-.09,z:DECK.hingeZ+.18}});
export const LATCH=Object.freeze({id:'cargo-latch',label:'Deck latch',min:{x:-5.73,y:0,z:.04},max:{x:-5.13,y:DECK.height,z:.31}});
const SETTLE=.28;
const EPS=1e-7;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const pod=(id,label,x,y,z,support)=>({id,label,x,y,z,vx:0,vy:0,vz:0,support,status:'available',dwell:0});
export function createRecovery(){
 return {world:createDestruction(),deck:{angle:0,omega:0,latch:true},pods:[
  pod('cargo-direct','Amber cargo',2.05,POD_RADIUS,1.72,'ground'),
  pod('cargo-deck','Teal cargo',DECK.x,DECK.height+POD_RADIUS,1.65,'deck')
 ],shots:0,inFlight:false,result:null,events:[]};
}
const deckOf=g=>g.layout?g.layout.deck:DECK;
const hingeOf=g=>g.layout?g.layout.hinge:HINGE;
const trenchOf=g=>g.layout?.trench??TRENCH;
const solidsOf=g=>g.layout?.solids?.(g)??getColliders(g.world);
export function deckPoint(angle,s,x=DECK.x,deck=DECK){
 return {x,y:deck.height-s*Math.sin(angle),z:deck.hingeZ-s*Math.cos(angle)};
}
function deckSurface(angle,x,z,deck){
 if(Math.abs(x-deck.x)>deck.halfWidth)return null;
 const s=(deck.hingeZ-z)/Math.cos(angle);
 return s>=0&&s<=deck.length?deckPoint(angle,s,x,deck).y:null;
}
export function podBox(p){
 const r=POD_RADIUS;
 return {id:p.id,label:p.label,min:{x:p.x-r,y:p.y-r,z:p.z-r},max:{x:p.x+r,y:p.y+r,z:p.z+r}};
}
// Short contiguous deck collision strips follow the actual physical surface;
// no stationary target remains when the deck lowers.
export function recoveryColliders(g){
 const deck=deckOf(g),boxes=[...solidsOf(g),...(hingeOf(g)?[hingeOf(g)]:[])];
 // The floor is a genuine depression for both projectile and cargo. The surrounding
 // slabs leave the trench open rather than declaring a flat invisible floor.
 const slab=(x0,y0,z0,x1,y1,z1,id='ground')=>({id,label:id==='ground'?'Ground':'Trench floor',min:{x:x0,y:y0,z:z0},max:{x:x1,y:y1,z:z1}});
 const t=trenchOf(g),w=BOARD.width/2,d=BOARD.depth/2;
 boxes.push(slab(-w,-1,-d,t.x0,0,d),slab(t.x1,-1,-d,w,0,d),
   slab(t.x0,-1,-d,t.x1,0,t.z0),slab(t.x0,-1,t.z1,t.x1,0,d),
   slab(t.x0,-1,t.z0,t.x1,t.floor,t.z1,'trench-floor'));
 if(g.deck.latch&&!g.layout)boxes.push(LATCH);
 for(let i=0;deck&&i<12;i++){
  const a=deckPoint(g.deck.angle,deck.length*i/12,deck.x,deck),b=deckPoint(g.deck.angle,deck.length*(i+1)/12,deck.x,deck);
  boxes.push({id:'cargo-ramp',label:'Tilting deck',min:{x:deck.x-deck.halfWidth,y:Math.min(a.y,b.y)-.09,z:b.z},max:{x:deck.x+deck.halfWidth,y:Math.max(a.y,b.y),z:a.z}});
 }
 for(const p of g.pods)if(p.status==='available')boxes.push(podBox(p));
 return boxes;
}
const contained=(p,t)=>p.x-POD_RADIUS>=t.x0-EPS&&p.x+POD_RADIUS<=t.x1+EPS&&p.z-POD_RADIUS>=t.z0-EPS&&p.z+POD_RADIUS<=t.z1+EPS;
const overTrench=(p,t)=>p.x>=t.x0&&p.x<=t.x1&&p.z>=t.z0&&p.z<=t.z1;
function speed(p){return Math.hypot(p.vx,p.vy,p.vz);}
function cargoMoving(g){
 return g.pods.some(p=>p.status==='available'&&(!p.support||speed(p)>0||(contained(p,trenchOf(g))&&p.support==='trench'&&p.dwell<SETTLE)));
}
export const recoveryMoving=g=>Boolean(g.waterWork)||structureMoving(g.world)||(!g.deck.latch&&deckOf(g)&&g.deck.angle<deckOf(g).maxAngle-EPS)||cargoMoving(g);
export function canLaunch(g){return !g.result&&!g.inFlight&&g.shots<SHOT_LIMIT&&!recoveryMoving(g);}
export function beginRecoveryShot(g){
 if(!canLaunch(g))return false;
 g.shots++;g.inFlight=true;return true;
}
export function resolveRecoveryShot(g,hit,velocity){
 if(!g.inFlight)return null;
 g.inFlight=false;
 const p=g.pods.find(p=>p.id===hit?.id&&p.status==='available');
 if(p){
  // The incoming shot contributes a bounded fraction of its actual momentum;
  // where the pod eventually comes to rest is solely the subsequent simulation.
  const impulse=g.layout?.nudgeScale??.35;
  p.vx+=velocity.x*impulse;
  p.vz+=velocity.z*impulse;
  p.vy=Math.max(.22,Math.abs(velocity.y)*.065);
  p.support=null;p.dwell=0;
  g.events.push({type:'nudge',id:p.id});
  return {kind:'cargo nudged'};
 }
 const extra=g.layout?.impact?.(g,hit,velocity);if(extra)return extra;
 if(hit?.id==='cargo-latch'&&g.deck.latch&&!g.layout){
  g.deck.latch=false;
  g.events.push({type:'latch-release',id:'cargo-latch'});
  return {kind:'latch released'};
 }
 if(hit?.id==='cargo-ramp')return {kind:'deck contact'};
 if(hit)return applyImpact(g.world,hit);
 return {kind:'miss'};
}
function recoverResult(g){
 if(g.result||g.inFlight||recoveryMoving(g))return;
 const recovered=g.pods.filter(p=>p.status==='recovered').length,lost=g.pods.filter(p=>p.status==='lost').length;
 const won=recovered===g.pods.length;
 if(!won&&lost===0&&g.shots<SHOT_LIMIT)return;
 const saved=won?SHOT_LIMIT-g.shots:0;
 g.result={kind:won?'success':'failed',recovered,total:g.pods.length,lost,shots:g.shots,saved,score:recovered*100+saved*25};
}
function advancePod(g,p,h){
 if(p.status!=='available')return;
 const before={x:p.x,y:p.y,z:p.z},t=trenchOf(g),deck=deckOf(g);
 const rolling=p.support==='deck';
 if(rolling){
  // On a real inclined surface gravity supplies the tangent acceleration.
  p.vz-=GRAVITY*Math.sin(g.deck.angle)*Math.cos(g.deck.angle)*h;
  p.vx*=Math.exp(-.65*h);p.vz*=Math.exp(-.65*h);
 }else if(p.support){
  p.vx*=Math.exp(-1.65*h);p.vz*=Math.exp(-1.65*h);
 }else{
  p.vy-=GRAVITY*h;
 }
 p.x+=p.vx*h;p.z+=p.vz*h;p.y+=p.vy*h;
 if(Math.abs(p.x)>BOARD.width/2+POD_RADIUS||Math.abs(p.z)>BOARD.depth/2+POD_RADIUS){
  p.status='lost';p.support=null;g.events.push({type:'lost',id:p.id});return;
 }

 // Trench walls physically contain the below-grade cargo. Above the lip a
 // fast/lofted shot can still overfly the trench rather than grant recovery.
 if(overTrench(before,t)&&before.y-POD_RADIUS<-.04){
  const x=clamp(p.x,t.x0+POD_RADIUS,t.x1-POD_RADIUS);
  const z=clamp(p.z,t.z0+POD_RADIUS,t.z1-POD_RADIUS);
  if(x!==p.x){p.x=x;p.vx*=-.16;}
  if(z!==p.z){p.z=z;p.vz*=-.16;}
 }
 // Respond to surviving solid part faces, not to the cosmetic debris cloud.
 // The toy solver deliberately uses the cargo bounding cube and planar walls.
 for(const b of [...solidsOf(g),...(hingeOf(g)?[hingeOf(g)]:[])]){
  if(p.y+POD_RADIUS<=b.min.y||p.y-POD_RADIUS>=b.max.y)continue;
  const x0=b.min.x-POD_RADIUS,x1=b.max.x+POD_RADIUS,z0=b.min.z-POD_RADIUS,z1=b.max.z+POD_RADIUS;
  if(p.x<=x0||p.x>=x1||p.z<=z0||p.z>=z1)continue;
  if(before.x<=x0){p.x=x0;p.vx*=-.18;}
  else if(before.x>=x1){p.x=x1;p.vx*=-.18;}
  else if(before.z<=z0){p.z=z0;p.vz*=-.18;}
  else if(before.z>=z1){
   p.z=z1;
   // A pod pressed against a downstream stop on a fully lowered chute is
   // supported by that wall. Settle its negligible rebound; gravity resumes
   // on the next step after the stop is physically removed.
   p.vz=rolling&&deck&&g.deck.angle===deck.maxAngle&&Math.abs(p.vz)<.06?0:p.vz*-.18;
  }
 }

 const top=deck?deckSurface(g.deck.angle,p.x,p.z,deck):null;
 const ground=overTrench(p,t)?t.floor:0;
 let floor=ground,kind=overTrench(p,t)?'trench':'ground';
 if(top!==null&&top>=floor&&(rolling||before.y-POD_RADIUS>=top-EPS)){
  floor=top;kind='deck';
 }
 for(const b of [...solidsOf(g),...(hingeOf(g)?[hingeOf(g)]:[])]){
  if(p.x>=b.min.x&&p.x<=b.max.x&&p.z>=b.min.z&&p.z<=b.max.z&&b.max.y<=before.y-POD_RADIUS+EPS&&b.max.y>floor){
   floor=b.max.y;kind='solid';
  }
 }
 if((rolling&&kind==='deck')||p.y-POD_RADIUS<=floor+EPS){
  p.y=floor+POD_RADIUS;p.vy=0;p.support=kind;
 }else p.support=null;
 if(p.support&&Math.hypot(p.vx,p.vz)<.035&&(p.support!=='deck'||g.deck.angle===0)){p.vx=0;p.vz=0;}
 if(p.support==='trench'&&contained(p,t)&&speed(p)<=.12){
  p.dwell+=h;
  if(p.dwell+EPS>=SETTLE){
   p.status='recovered';p.vx=p.vy=p.vz=0;
   g.events.push({type:'recovered',id:p.id});
  }
 }else p.dwell=0;
}
export function stepRecovery(g,dt){
 let remaining=Math.min(Math.max(dt,0),.08);
 const deck=deckOf(g);
 stepDestruction(g.world,remaining);
 while(remaining>EPS){
  const h=Math.min(remaining,1/120);remaining-=h;
  if(deck&&!g.deck.latch&&g.deck.angle<deck.maxAngle){
   // Gravity-driven hinged plank, deliberately bounded by its physical stop.
   g.deck.omega+=1.5*GRAVITY/deck.length*Math.cos(g.deck.angle)*h;
   g.deck.angle=Math.min(deck.maxAngle,g.deck.angle+g.deck.omega*h);
   if(g.deck.angle===deck.maxAngle)g.deck.omega=0;
  }
  for(const p of g.pods)advancePod(g,p,h);
 }
 recoverResult(g);
}
export function recoverySummary(g){
 return {shots:g.shots,remaining:SHOT_LIMIT-g.shots,inFlight:g.inFlight,moving:recoveryMoving(g),
  deck:{...g.deck},pods:g.pods.map(p=>({...p})),
  recovered:g.pods.filter(p=>p.status==='recovered').length,lost:g.pods.filter(p=>p.status==='lost').length,
  total:g.pods.length,result:g.result?{...g.result}:null,events:g.events.map(e=>({...e}))};
}
export function findRecoveryShot(g,id){
 const p=g.pods.find(p=>p.id===id&&p.status==='available');
 const box=p?podBox(p):id==='cargo-latch'&&g.deck.latch&&!g.layout?LATCH:g.layout?.solids?.(g).find(b=>b.id===id);
 if(!box)return null;
 const x=(box.min.x+box.max.x)/2,z=(box.min.z+box.max.z)/2;
 const obstacles=recoveryColliders(g);
 // Authored optional seeds are hints only: every shot must still pass the exact
 // swept first-contact test. If the geometry changes, fall back to the search.
 const seed=g.layout?.aimHints?.[id];
 if(seed){const [x,z,power,degrees]=seed,aim={x,z},loft=degrees*Math.PI/180;
  const {velocity}=aimAt(aim,power,loft),path=trace(velocity,{obstacles,ground:false});
  if(path.impact?.id===id)return {aim,power,loft,velocity,path};}
 for(const zz of [box.max.z,z])for(const xx of [x,x-.13,x+.13]){
  for(let elevation=15;elevation<=66;elevation+=3)for(let n=18;n<=100;n+=2){
   const aim={x:xx,z:zz},power=n/100,loft=elevation*Math.PI/180;
   const {velocity}=aimAt(aim,power,loft),path=trace(velocity,{obstacles,ground:false});
   if(path.impact?.id===id)return {aim,power,loft,velocity,path};
  }
 }
 return null;
}
