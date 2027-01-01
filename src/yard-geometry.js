// Original shared mesh assembly for the WebGPU and WebGL2 tabletop renderers.
// All positions and effect witnesses come from the authoritative snapshot.
import {buildCargoEchoes} from "./cargo-echo.js";
import {buildImpactBursts} from "./impact-burst.js";
import {buildMaterialPrints} from "./material-prints.js";
import {createDepthWash} from "./depth-wash.js";
import {resolveLook,faceNormal,shadeFace,shadowPolygon} from "./yard-look.js";
const faces=[[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]];
const shades=[.48,1,.72,.56,.83,.66];
const functional=new Set(['amber','teal','recovered','launcher','joint','brittle']);
const edgePairs=[[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
const rgb=(s,scale=1)=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255*scale);
const append=(arr,v,c,water=0)=>arr.push(v.x,v.y,v.z,...c,water);
export const STRIDE=7;
// Dashed world-space preview only; an independent depth-greater pass decides
// which fragments are actually occluded. Continuous phase across bends keeps
// dash density independent of simulation trace sampling or camera orientation.
function appendAimDashes(arr,points){
 const dash=.16,gap=.11,cycle=dash+gap,color=[.68,.45,.23];let distance=0,segments=0;
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],len=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
  if(!(len>1e-8&&Number.isFinite(len)))continue;
  const at=t=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
  let cursor=0;
  while(cursor<len-1e-8){
   const phase=(distance+cursor)%cycle,on=phase<dash,step=Math.min(len-cursor,(on?dash:cycle)-phase);
   if(step<=1e-8){cursor+=1e-8;continue;}
   if(on){append(arr,at(cursor/len),color);append(arr,at((cursor+step)/len),color);segments++;}
   cursor+=step;
  }
  distance+=len;
 }
 return segments;
}
function corners(b){if(b.corners)return b.corners;const a=b.min,z=b.max;
 return [{x:a.x,y:a.y,z:a.z},{x:z.x,y:a.y,z:a.z},{x:z.x,y:a.y,z:z.z},{x:a.x,y:a.y,z:z.z},{x:a.x,y:z.y,z:a.z},{x:z.x,y:z.y,z:a.z},{x:z.x,y:z.y,z:z.z},{x:a.x,y:z.y,z:z.z}];
}
// An artistic depth cue, not optical path length or physical attenuation.
// Thickness distinguishes a shallow sheet from a deep pool at its surface;
// below-surface distance makes the exposed sides coherent across voxel joins.
function depthColor(c,thickness,below){
 const strength=Math.min(.78,Math.max(0,thickness*.22+below*.38));
 const deep=[c[0]*.28,c[1]*.62,Math.min(1,c[2]*.96+.045)];
 return c.map((v,i)=>v+(deep[i]-v)*strength);
}
// A graphic water-edge rim, not extra water or a second translucent layer.
// Only a top surface with an actual exposed side and meaningful measured
// height step qualifies. Partition the existing top quad into non-overlapping
// rectangles, including corners exactly once. No grid on equal-height cells.
function appendWetRim(dest,b,color,water){
 if(!Array.isArray(b.boundaryFaces)||!b.min||!b.max)return 0;
 const {min:a,max:q}=b,w=q.x-a.x,d=q.z-a.z;
 if(![a.x,q.x,a.z,q.z,q.y,w,d].every(Number.isFinite)||w<=0||d<=0)return 0;
 const edge=new Set(b.boundaryFaces.filter(({face,minY})=>face>=2&&face<=5&&Number.isFinite(minY)&&minY>=a.y-1e-8&&q.y-minY>=.035).map(f=>f.face));
 if(!edge.size)return 0;
 const inset=Math.min(.062,w*.18,d*.18);
 const xs=[a.x,...(edge.has(5)?[a.x+inset]:[]),...(edge.has(3)?[q.x-inset]:[]),q.x];
 const zs=[a.z,...(edge.has(2)?[a.z+inset]:[]),...(edge.has(4)?[q.z-inset]:[]),q.z];
 const rim=color.map((c,i)=>c*.43+[.66,.93,.86][i]*.57);
 for(let x=0;x<xs.length-1;x++)for(let z=0;z<zs.length-1;z++){
  const isRim=(x===0&&edge.has(5))||(x===xs.length-2&&edge.has(3))||
   (z===0&&edge.has(2))||(z===zs.length-2&&edge.has(4));
  const pt=(x,z)=>({x,y:q.y,z});
  const v=[pt(xs[x],zs[z]),pt(xs[x],zs[z+1]),pt(xs[x+1],zs[z+1]),pt(xs[x+1],zs[z])];
  for(const i of [0,1,2,0,2,3])append(dest,v[i],isRim?rim:color,water);
 }
 return edge.size;
}
// Inlaid graphic condition marks: one dark slash with warm lip for each
// surviving dent, capped at four per face. The top and four sides follow
// the *current* box pose. No collision, fracture or impact point is inferred.
function conditionFace(arr,p,count){
 const [o,u,,v]=p,n=faceNormal(p);
 const du=[u.x-o.x,u.y-o.y,u.z-o.z],dv=[v.x-o.x,v.y-o.y,v.z-o.z];
 if(Math.hypot(...du)<.035||Math.hypot(...dv)<.035)return 0;
 const pt=(x,y)=>({x:o.x+du[0]*x+dv[0]*y+n[0]*.0015,y:o.y+du[1]*x+dv[1]*y+n[1]*.0015,z:o.z+du[2]*x+dv[2]*y+n[2]*.0015});
 const quad=(q,c)=>{for(const i of [0,1,2,0,2,3])append(arr,pt(...q[i]),c);};
 // A compact, stable cluster: adding a mark never relocates earlier ones.
 for(let k=0;k<count;k++){
  const x=.24+k*.15;
  quad([[x,.38],[x+.045,.38],[x+.13,.62],[x+.085,.62]],[.115,.13,.145]);
  quad([[x+.045,.38],[x+.062,.38],[x+.147,.62],[x+.13,.62]],[.86,.55,.28]);
 }
 return count;
}
// An inset cargo badge is attached to the actual current pod, rather than a
// screen HUD or prediction. Available cargo has a diamond; actual settled
// recovery has a high-contrast tick. All five exposed directions are legible
// even when rotating around the tabletop. Tiny/invalid boxes are ignored.
function cargoBadge(arr,p,status,side){
 const [o,u,,v]=p,n=faceNormal(p);
 const du=[u.x-o.x,u.y-o.y,u.z-o.z],dv=[v.x-o.x,v.y-o.y,v.z-o.z];
 if(Math.hypot(...du)<.035||Math.hypot(...dv)<.035)return false;
 const pt=(x,y,h)=>({x:o.x+du[0]*x+dv[0]*y+n[0]*h,y:o.y+du[1]*x+dv[1]*y+n[1]*h,z:o.z+du[2]*x+dv[2]*y+n[2]*h});
 const quad=(q,c,h)=>{for(const i of [0,1,2,0,2,3])append(arr,pt(...(side?[1-q[i][1],q[i][0]]:q[i]),h),c);};
 // Dark plate; positive local y is down on the side faces, up to camera
 // orientation on the top. The stroke silhouette never relies only on hue.
 quad([[.20,.20],[.80,.20],[.80,.80],[.20,.80]],[.075,.105,.12],.0015);
 const line=(a,b,c)=>{const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy),x=-dy/l*.045,y=dx/l*.045;
  quad([[a[0]+x,a[1]+y],[b[0]+x,b[1]+y],[b[0]-x,b[1]-y],[a[0]-x,a[1]-y]],c,.003);
 };
 const color=status==='recovered'?[.70,1,.73]:[1,.83,.48];
 const points=status==='recovered'?[[.30,.49],[.44,.64],[.70,.35]]:[[.5,.30],[.70,.50],[.50,.70],[.30,.50],[.50,.30]];
 for(let i=1;i<points.length;i++)line(points[i-1],points[i],color);
 return true;
}
// Read-only velocity ticks, not a recorded trajectory or predicted path.
function appendMotionAccents(arr,boxes){
 let loose=0,fall=0,segments=0;
 const axes=['x','y','z'],near=[1,.83,.54],far=[.43,.34,.24];
 const segment=(a,b)=>{append(arr,a,near);append(arr,b,far);segments++;};
 for(const b of boxes){
  const m=b.motion;
  if(!m||b.corners||!b.min||!b.max||b.material==='water'||b.cargoStatus)continue;
  if(!axes.every(k=>Number.isFinite(b.min[k])&&Number.isFinite(b.max[k])&&b.max[k]>b.min[k]))continue;
  if(m.kind==='fall'&&fall<24&&Number.isFinite(m.y)&&m.y<-.55){
   const length=Math.min(.65,-m.y*.10);
   for(const fraction of [.20,.80]){
    const a={x:b.min.x+(b.max.x-b.min.x)*fraction,y:b.max.y+.014,z:b.min.z+(b.max.z-b.min.z)*.5};
    segment(a,{...a,y:a.y+length});
   }
   fall++;
  }else if(m.kind==='debris'&&loose<64&&Number.isFinite(m.age)&&m.age>=0&&m.age<1.5&&axes.every(k=>Number.isFinite(m[k]))){
   const speed=Math.hypot(m.x,m.y,m.z);
   if(!Number.isFinite(speed)||speed<.55)continue;
   const unit=Object.fromEntries(axes.map(k=>[k,m[k]/speed]));
   const radius=Math.min(...axes.map(k=>Math.abs(unit[k])>1e-8?(b.max[k]-b.min[k])*.5/Math.abs(unit[k]):Infinity));
   const a=Object.fromEntries(axes.map(k=>[k,(b.min[k]+b.max[k])*.5-unit[k]*(radius+.014)]));
   if(a.y<.01)continue;
   const length=Math.min(.46,speed*.10,unit.y>0?(a.y-.01)/unit.y:Infinity);
   if(length<.025)continue;
   segment(a,Object.fromEntries(axes.map(k=>[k,a[k]-unit[k]*length])));
   loose++;
  }
 }
 return segments;
}
export function buildYardGeometry(scene,{optics=true,outlines=true,impacts=true,translucent=true,look="classic",shadows=false,depthTint=true,aimCue=true,condition=true,shoreline=false,cargoBadges=false,motionAccents=false,impactBursts=false,materialPrints=false,depthWash=false,cargoEcho=false,depthView=null}={}){
 const solids=[],liquid=[],lines=[],aimOccluded=[];let wetFaces=0,pulses=0,waterFaces=0,litFaces=0,shadowPolygons=0,depthTintFaces=0,aimCueSegments=0,conditionMarks=0,shorelineEdges=0,cargoBadgeFaces=0;
 const lighting=resolveLook(look),wash=depthWash?createDepthWash(depthView,lighting):null;
 let depthWashFaces=0;
 for(const b of scene.solids){
  const v=corners(b),wet=b.material==='water';
  const tone=wash&&!wet&&!functional.has(b.material)&&!b.cargoStatus&&b.id!=='predicted-impact'?wash:null;
  const dest=wet&&translucent?liquid:solids;
  // Ordinary solids and standalone legacy water boxes keep all six faces.
  // A live sluice voxel supplies only its true exposed boundary; the side
  // interval is clipped against its neighbour's fractional fill.
  const boundary=wet&&Array.isArray(b.boundaryFaces)?b.boundaryFaces:faces.map((_,face)=>({face}));
  for(const {face:i,minY} of boundary){
   const f=faces[i],points=f.map(j=>i>=2&&minY!==undefined?{...v[j],y:Math.max(v[j].y,minY)}:v[j]);
   const color=lighting?shadeFace(rgb(b.color),faceNormal(points),lighting,functional.has(b.material)):rgb(b.color,shades[i]);
   if(lighting)litFaces++;
   // Only the surface of a live fill cell can receive wave-band shading.
   const water=wet&&i===1&&optics?1:0;
   wetFaces+=water;
   if(wet&&translucent)waterFaces++;
   const tinted=wet&&depthTint&&b.min&&b.max&&Number.isFinite(b.depthBottom)&&Number.isFinite(b.depthTop)&&b.depthBottom<=b.min.y&&b.depthTop>=b.max.y&&b.depthTop>=b.depthBottom;
   if(tinted)depthTintFaces++;
   if(wet&&i===1&&shoreline){
    const surfaceColor=tinted?depthColor(color,b.depthTop-b.depthBottom,0):color;
    const count=appendWetRim(dest,b,surfaceColor,water);
    if(count){shorelineEdges+=count;continue;}
   }
   const colors=tone?points.map(p=>tone(p,color)):null;
   if(colors?.some(c=>c!==color))depthWashFaces++;
   for(const index of [0,1,2,0,2,3]){
    const p=points[index];
    const c=tinted?depthColor(color,b.depthTop-b.depthBottom,b.depthTop-p.y):colors?.[index]??color;
    append(dest,p,c,water);
   }
  }
  // Top seams of adjacent liquid cells would form an artificial wire grid.
  if(outlines&&!wet)for(const [a,z] of edgePairs){const edge=rgb(b.color,.36);append(lines,v[a],tone?tone(v[a],edge):edge);append(lines,v[z],tone?tone(v[z],edge):edge);}
 }
 // Render actual damage after the base surfaces. Surface-normal offset
 // keeps the marks on the box instead of an always-visible screen overlay.
 // Existing opaque depth still blocks any mark behind another solid.
 if(condition)for(const b of scene.solids){
  if(!Number.isSafeInteger(b.dents)||b.dents<=0||b.material==='water'||!b.min||!b.max||b.corners)continue;
  const v=corners(b),count=Math.min(4,b.dents);
  for(const face of faces.slice(1))conditionMarks+=conditionFace(solids,face.map(j=>v[j]),count);
 }
 if(cargoBadges)for(const b of scene.solids){
  if(!['available','recovered'].includes(b.cargoStatus)||!['amber','teal','recovered'].includes(b.material)||!b.min||!b.max||b.corners)continue;
  if(!['x','y','z'].every(k=>Number.isFinite(b.min[k])&&Number.isFinite(b.max[k])&&b.max[k]-b.min[k]>=.035))continue;
  const v=corners(b);
  for(let i=1;i<faces.length;i++)if(cargoBadge(solids,faces[i].map(j=>v[j]),b.cargoStatus,i!==1))cargoBadgeFaces++;
 }
 const prints=materialPrints?buildMaterialPrints(scene.solids,faces,corners):{vertices:[],markedFaces:0,triangles:0,counts:{steel:0,brittle:0,joint:0,infill:0}};
 for(const value of prints.vertices)solids.push(value);
 // Near-contact silhouettes are clipped to real solid receiver slabs.
 if(lighting&&shadows){
  const receivers=scene.solids.filter(b=>['floor','trench'].includes(b.material)&&b.min&&b.max);
  const casters=scene.solids.filter(b=>!['base','floor','trench','water'].includes(b.material)&&b.id!=='predicted-impact');
  for(const b of casters){
   const v=corners(b);
   for(const r of receivers){
    const poly=shadowPolygon(v,r,lighting);if(poly.length<3)continue;
    const top=shadeFace(rgb(r.color),[0,1,0],lighting);
    // Fixed opaque tint means overlapping silhouettes do not compound-darken.
    const color=top.map((c,i)=>c*(1-lighting.shadowStrength+lighting.shadow[i]*lighting.shadowStrength));
    for(let i=1;i+1<poly.length;i++)for(const v of [poly[0],poly[i],poly[i+1]])append(solids,v,wash?wash(v,color):color);
    shadowPolygons++;
   }
  }
 }
 for(const l of scene.lines){
  for(let i=1;i<l.points.length;i++){append(lines,l.points[i-1],rgb(l.color));append(lines,l.points[i],rgb(l.color));}
  if(aimCue&&l.aimPreview===true)aimCueSegments+=appendAimDashes(aimOccluded,l.points);
 }
 if(impacts)for(const {point,age} of (scene.effects??[]).slice(-12)){
  if(!(age>=0&&age<1.2))continue;
  const fade=1-age/1.2,r=.12+age*.68;
  // World-space accents are decorative, depth-tested, and tied only to a real event.
  const color=[fade*.97,fade*.62,fade*.25];pulses++;
  for(let axis=0;axis<2;axis++)for(let i=0;i<20;i++){
   const p=t=>({x:point.x+Math.cos(t)*r,y:point.y+(axis===0?Math.sin(t)*r:0),z:point.z+(axis===1?Math.sin(t)*r:0)});
   append(lines,p(i*Math.PI/10),color);append(lines,p((i+1)*Math.PI/10),color);
  }
 }
 const motionStreaks=motionAccents?appendMotionAccents(lines,scene.solids):0;
 const burst=impactBursts?buildImpactBursts(scene.effects):{vertices:[],rays:0,events:0};
 // Ordinary opaque depth and the later wet-shell pass occlude these marks.
 solids.push(...burst.vertices);
 const echo=cargoEcho?buildCargoEchoes(scene.solids,depthView):{vertices:[],cargo:0,segments:0};
 return {cargoEchoCargo:echo.cargo,cargoEchoSegments:echo.segments,cargoOccluded:new Float32Array(echo.vertices),depthWashFaces,materialPrintFaces:prints.markedFaces,materialPrintTriangles:prints.triangles,materialPrintCounts:prints.counts,burstRays:burst.rays,burstEvents:burst.events,motionStreaks,solids:new Float32Array(solids),liquid:new Float32Array(liquid),lines:new Float32Array(lines),aimOccluded:new Float32Array(aimOccluded),aimCueSegments,conditionMarks,shorelineEdges,cargoBadgeFaces,wetFaces,pulses,waterFaces,litFaces,shadowPolygons,depthTintFaces,look:lighting?look:"classic",background:lighting?.background??[.075,.12,.15]};
}
