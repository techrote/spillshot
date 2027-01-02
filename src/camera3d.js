// Renderer-neutral orthographic orbit. Mímir camera behavior reference, original implementation.
import {BOARD,CAMERA,add,sub,mul,segmentBox} from './shot.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
export const HOME=Object.freeze({theta:CAMERA.yaw,phi:Math.PI/2-CAMERA.elevation,radius:1,pivot:Object.freeze({x:0,y:1.1,z:0})});
const copy=s=>({...s,pivot:{...s.pivot}});
const bounded=p=>({x:clamp(p.x,-BOARD.width,BOARD.width),y:clamp(p.y,-3,8),z:clamp(p.z,-BOARD.depth,BOARD.depth)});
const finite=(...v)=>v.every(Number.isFinite);
export function createCamera(){
 let target=copy(HOME),display=copy(HOME),frozen=false;
 return {
  get target(){return copy(target);},get display(){return copy(display);},get frozen(){return frozen;},
  orbit(dx,dy){if(!frozen){target.theta-=dx*.009;target.phi=clamp(target.phi+dy*.009,.035,Math.PI-.035);}},
  zoom(delta){if(!frozen&&finite(delta))target.radius=clamp(target.radius*Math.exp(delta*.0017),.38,3.5);},
  // Translate the orbit pivot in its screen plane, keeping arbitrary depths
  // aligned under orthographic projection. Never change yaw/tilt or gameplay.
  pan(dx,dy,width,height){
   if(frozen||!finite(dx,dy,width,height)||width<=0||height<=0)return;
   const v=cameraView(target,width,height);
   target.pivot=bounded(add(target.pivot,add(mul(v.right,-dx/v.scale),mul(v.up,dy/v.scale))));
  },
  zoomAt(delta,x,y,width,height){
   if(frozen||!finite(delta,x,y,width,height)||width<=0||height<=0)return;
   const old=target.radius,next=clamp(old*Math.exp(delta*.0017),.38,3.5);
   if(next===old)return;
   const v=cameraView(target,width,height),ratio=1-next/old;
   // Pivot-plane point under the anchor retains its screen position when
   // the camera orientation is unchanged. Both eased radius and pivot use
   // the same factor, so even the transition stays anchored.
   target.pivot=bounded(add(target.pivot,add(mul(v.right,(x-width/2)/v.scale*ratio),mul(v.up,(height*.55-y)/v.scale*ratio))));
   target.radius=next;
  },
  lift(dy){if(!frozen)target.pivot.y=clamp(target.pivot.y+dy*.025,-3,8);},
  focus(p){if(!frozen)target.pivot={...p};},
  home(){if(!frozen)target=copy(HOME);},
  freeze(){frozen=true;target=copy(display);},thaw(){frozen=false;},
  step(dt){if(frozen)return;const k=1-Math.exp(-Math.max(0,dt)*5);
   for(const key of ['theta','phi','radius'])display[key]+=(target[key]-display[key])*k;
   for(const key of ['x','y','z'])display.pivot[key]+=(target.pivot[key]-display.pivot[key])*k;
  }
 };
}
export function cameraView(s,width,height){
 const {theta,phi,radius,pivot}=s,sy=Math.sin(theta),cy=Math.cos(theta),sp=Math.sin(phi),cp=Math.cos(phi);
 const right={x:cy,y:0,z:-sy},up={x:-sy*cp,y:sp,z:-cy*cp},forward={x:-sy*sp,y:-cp,z:-cy*sp};
 const scale=Math.min(width/(BOARD.width*1.65),height/(BOARD.depth*1.55))/radius;
 const project=p=>{const q=sub(p,pivot);return {x:width/2+dot(q,right)*scale,y:height*.55-dot(q,up)*scale,depth:dot(q,forward)};};
 const ray=(x,y)=>{const origin=add(pivot,add(mul(right,(x-width/2)/scale),mul(up,(height*.55-y)/scale)));return {origin:add(origin,mul(forward,-100)),direction:forward};};
 const plane=(x,y,planeY=0)=>{if(forward.y>=-.12)return null;const r=ray(x,y),t=(planeY-r.origin.y)/forward.y;return t>=0?add(r.origin,mul(forward,t)):null;};
 const heading=(dx,dy)=>{if(forward.y>=-.12)return null;const a=plane(width/2,height*.55),b=plane(width/2-dx,height*.55-dy);const d=sub(b,a),n=Math.hypot(d.x,d.z);return n>1e-8?{x:d.x/n,z:d.z/n}:null;};
 // Clip z increases along camera forward (nearer geometry has smaller depth).
 const matrix=new Float32Array([right.x*scale*2/width,up.x*scale*2/height,forward.x/100,0,right.y*scale*2/width,up.y*scale*2/height,forward.y/100,0,right.z*scale*2/width,up.z*scale*2/height,forward.z/100,0,-dot(pivot,right)*scale*2/width,-dot(pivot,up)*scale*2/height-.1,-dot(pivot,forward)/100,1]);
 return {right,up,forward,scale,project,ray,plane,heading,matrix};
}
export function pickBox(view,x,y,boxes){
 const r=view.ray(x,y),end=add(r.origin,mul(r.direction,200));let nearest=null;
 for(const b of boxes){const hit=segmentBox(r.origin,end,b);if(hit&&(!nearest||hit.fraction<nearest.fraction))nearest={...hit,id:b.id,box:b};}
 return nearest;
}
