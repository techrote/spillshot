export const BOARD = { width: 14, depth: 12 };
export const LAUNCHER = Object.freeze({x:0,y:1.05,z:7});
export const GRAVITY = 9.8;
export const SPEED_MIN = 5.5;
export const SPEED_MAX = 19;
export const STEP = 1/180;
export const MAX_TIME = 5;
export const TARGETS = Object.freeze([
  {id:'front',label:'Front pier',min:{x:-3.6,y:0,z:0.85},max:{x:-2.2,y:3.6,z:2.1}},
  {id:'rear',label:'Rear pier',min:{x:2,y:0,z:-2.9},max:{x:3.35,y:3.8,z:-1.55}}
]);
export const OBSTACLES = Object.freeze([
  ...TARGETS,
  {id:'front-wall',label:'Front screen',min:{x:-0.45,y:0,z:0.5},max:{x:1.8,y:2.65,z:0.86}},
  {id:'back-wall',label:'Back retaining wall',min:{x:-5.6,y:0,z:-4.9},max:{x:5.6,y:2.2,z:-4.55}},
  {id:'crate',label:'Service crate',min:{x:3.7,y:0,z:2.8},max:{x:4.7,y:1.25,z:3.8}},
  {id:'foreground-screen',label:'Foreground screen',min:{x:3.1,y:0,z:.3},max:{x:5.3,y:3.4,z:1.3}}
]);
export const CAMERA = Object.freeze({yaw:Math.PI/4, elevation:Math.PI/5, scale:36});
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const add=(a,b)=>({x:a.x+b.x,y:a.y+b.y,z:a.z+b.z});
export const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
export const mul=(v,s)=>({x:v.x*s,y:v.y*s,z:v.z*s});
export const lerp=(a,b,t)=>add(a,mul(sub(b,a),t));
export const length=v=>Math.hypot(v.x,v.y,v.z);
export const normalize=v=>mul(v,1/Math.max(length(v),1e-9));
export function cameraBasis(){
  const {yaw,elevation}=CAMERA;
  const right={x:Math.cos(yaw),y:0,z:-Math.sin(yaw)};
  const forward={x:-Math.sin(yaw)*Math.cos(elevation),y:-Math.sin(elevation),z:-Math.cos(yaw)*Math.cos(elevation)};
  const up={x:-Math.sin(yaw)*Math.sin(elevation),y:Math.cos(elevation),z:-Math.cos(yaw)*Math.sin(elevation)};
  return {right,up,forward};
}
export function project(p,center={x:0,y:1.1,z:0}){
  const {right,up,forward}=cameraBasis(),q=sub(p,center);
  return {x:(q.x*right.x+q.y*right.y+q.z*right.z)*CAMERA.scale,
    y:-(q.x*up.x+q.y*up.y+q.z*up.z)*CAMERA.scale,
    depth:q.x*forward.x+q.y*forward.y+q.z*forward.z};
}
export function groundFromScreen(x,y){
  const {right,up,forward}=cameraBasis();
  const center={x:0,y:1.1,z:0};
  const origin=add(center,add(mul(right,x/CAMERA.scale),mul(up,-y/CAMERA.scale)));
  const t=-origin.y/forward.y;
  return add(origin,mul(forward,t));
}
export function aimAt(target,power=0.55,loft=0.53){
  const flat={x:target.x-LAUNCHER.x,y:0,z:target.z-LAUNCHER.z};
  const distance=Math.hypot(flat.x,flat.z);
  const horiz=normalize(flat);
  const elevation=clamp(loft,.12,75*Math.PI/180);
  const velocity=mul({x:horiz.x*Math.cos(elevation),y:Math.sin(elevation),z:horiz.z*Math.cos(elevation)},SPEED_MIN+(SPEED_MAX-SPEED_MIN)*clamp(power,0,1));
  return {velocity,distance,target,power:clamp(power,0,1),loft:elevation};
}
export function positionAt(velocity,t){
  return {x:LAUNCHER.x+velocity.x*t,y:LAUNCHER.y+velocity.y*t-GRAVITY*t*t/2,z:LAUNCHER.z+velocity.z*t};
}
export function segmentBox(a,b,box){
  let lo=0,hi=1,face=null;
  for(const axis of ['x','y','z']){
    const d=b[axis]-a[axis],min=box.min[axis],max=box.max[axis];
    if(Math.abs(d)<1e-12){if(a[axis]<min||a[axis]>max)return null;continue;}
    const near=(min-a[axis])/d,far=(max-a[axis])/d;
    const entry=Math.min(near,far),exit=Math.max(near,far);
    if(entry>lo){lo=entry;face=axis;}
    hi=Math.min(hi,exit);
    if(lo>hi)return null;
  }
  return lo<=1&&hi>=0?{fraction:lo,point:lerp(a,b,lo),face}:null;
}
export function segmentImpact(a,b,obstacles=OBSTACLES,ground=true){
  let best=null;
  for(const obstacle of obstacles){
    const hit=segmentBox(a,b,obstacle);
    if(hit&&(!best||hit.fraction<best.fraction))best={...hit,id:obstacle.id,label:obstacle.label};
  }
  if(ground&&a.y>=0&&b.y<=0){
    const fraction=a.y/(a.y-b.y);
    if(!best||fraction<best.fraction)best={id:'ground',label:'Ground',fraction,point:lerp(a,b,fraction),face:'y'};
  }
  return best;
}
export function trace(velocity,{step=STEP,maxTime=MAX_TIME,obstacles=OBSTACLES,ground=true}={}){
  const points=[{...LAUNCHER,t:0}];
  for(let i=1;i<=Math.ceil(maxTime/step);i++){
    const t=Math.min(maxTime,i*step),prev=points[points.length-1],next=positionAt(velocity,t);
    const hit=segmentImpact(prev,next,obstacles,ground);
    if(hit){
      const time=prev.t+(t-prev.t)*hit.fraction;
      const point={...hit.point,t:time};
      points.push(point);
      return {points,impact:{...hit,point,time},flightTime:time};
    }
    points.push({...next,t});
  }
  return {points,impact:null,flightTime:maxTime};
}
export function sampleTrace(traceResult,time){
  const points=traceResult.points;
  if(time>=traceResult.flightTime)return points[points.length-1];
  for(let i=1;i<points.length;i++)if(points[i].t>=time){
    const a=points[i-1],b=points[i];
    return lerp(a,b,(time-a.t)/(b.t-a.t));
  }
  return points[points.length-1];
}
export function impactTarget(target,power,loft){
  return trace(aimAt(target,power,loft).velocity);
}
