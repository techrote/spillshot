// Original game-only screen-print patterns for the tabletop's actual materials.
// Draw directly on their current world-space face positions (ordinary depth).
// Never invent a structural part, collision surface, damage mark or physics event.
import {faceNormal} from './yard-look.js';
const MATERIALS=new Set(['steel','brittle','joint','infill']);
const dark=[.11,.17,.19],light=[.86,.90,.83],amber=[.98,.72,.34],rust=[.32,.19,.14];
export const MAX_PRINT_FACES=160;
function surfacePrint(out,p,material){
 const [o,u,,v]=p;
 const a=[u.x-o.x,u.y-o.y,u.z-o.z],b=[v.x-o.x,v.y-o.y,v.z-o.z];
 const w=Math.hypot(...a),h=Math.hypot(...b),n=faceNormal(p);
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<(material==='joint'?.13:.24)||h<(material==='joint'?.13:.24)||!n.every(Number.isFinite))return 0;
 const before=out.length;
 const pt=(x,y,c)=>out.push(o.x+a[0]*x+b[0]*y+n[0]*.002,o.y+a[1]*x+b[1]*y+n[1]*.002,o.z+a[2]*x+b[2]*y+n[2]*.002,...c,0);
 const poly=(points,c)=>{for(let i=1;i+1<points.length;i++)for(const j of [0,i,i+1])pt(...points[j],c);};
 const rect=(x,y,X,Y,c)=>poly([[x,y],[X,y],[X,Y],[x,Y]],c);
 // Keep the actual center of a part unobscured, including existing dent marks.
 const sx=Math.min(.052,.065/w),sy=Math.min(.052,.065/h);
 if(material==='steel'){
  for(const x of [.10,.90])for(const y of [.12,.88]){
   const outer=[[x-sx,y],[x,y-sy],[x+sx,y],[x,y+sy]];
   const inner=outer.map(([X,Y])=>[x+(X-x)*.42,y+(Y-y)*.42]);
   for(let i=0;i<4;i++)poly([outer[i],outer[(i+1)%4],inner[(i+1)%4],inner[i]],dark);
   poly(inner,light);
  }
 }else if(material==='brittle'){
  // Repeated chipping stencil, visibly different from acquired damage.
  for(const x of [.18,.38,.62,.82]){
   poly([[x-.055,.10],[x+.035,.10],[x-.015,.21]],rust);
   poly([[x-.015,.79],[x+.035,.90],[x-.055,.90]],rust);
  }
 }else if(material==='joint'){
  for(const x of [.10,.90]){
   rect(x-.04,.11,x-.008,.28,dark);rect(x+.008,.13,x+.04,.26,amber);
   rect(x-.04,.72,x-.008,.89,dark);rect(x+.008,.74,x+.04,.87,amber);
  }
 }else if(material==='infill'){
  // Staggered peripheral masonry strokes, no misleading cracks in the center.
  rect(.08,.10,.92,.125,rust);rect(.08,.875,.92,.90,rust);
  for(const x of [.23,.50,.77])rect(x,.125,x+.022,.21,rust);
  for(const x of [.36,.64])rect(x,.79,x+.022,.875,rust);
 }
 return (out.length-before)/21;
}
export function buildMaterialPrints(boxes,faces,corners){
 const vertices=[];let markedFaces=0,triangles=0;
 const counts={steel:0,brittle:0,joint:0,infill:0};
 for(const b of boxes){
  if(markedFaces>=MAX_PRINT_FACES)break;
  if(!MATERIALS.has(b.material)||b.cargoStatus||b.motion?.kind==='debris'||(!Number.isSafeInteger(b.damage)&&b.id!=='deck-visible')||b.damage<=0)continue;
  if(!b.corners&&(!b.min||!b.max||!['x','y','z'].every(k=>Number.isFinite(b.min[k])&&Number.isFinite(b.max[k])&&b.max[k]>b.min[k])))continue;
  const v=corners(b);if(!Array.isArray(v)||v.length!==8||!v.every(q=>q&&['x','y','z'].every(k=>Number.isFinite(q[k]))))continue;
  for(const face of faces.slice(1)){
   if(markedFaces>=MAX_PRINT_FACES)break;
   const count=surfacePrint(vertices,face.map(i=>v[i]),b.material);
   if(count){markedFaces++;triangles+=count;counts[b.material]++;}
  }
 }
 return {vertices,markedFaces,triangles,counts};
}
