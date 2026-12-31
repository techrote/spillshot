// Original shared mesh assembly for the WebGPU and WebGL2 tabletop renderers.
// All positions and effect witnesses come from the authoritative snapshot.
const faces=[[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]];
const shades=[.48,1,.72,.56,.83,.66];
const edgePairs=[[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
const rgb=(s,scale=1)=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255*scale);
const append=(arr,v,c,water=0)=>arr.push(v.x,v.y,v.z,...c,water);
export const STRIDE=7;
function corners(b){if(b.corners)return b.corners;const a=b.min,z=b.max;
 return [{x:a.x,y:a.y,z:a.z},{x:z.x,y:a.y,z:a.z},{x:z.x,y:a.y,z:z.z},{x:a.x,y:a.y,z:z.z},{x:a.x,y:z.y,z:a.z},{x:z.x,y:z.y,z:a.z},{x:z.x,y:z.y,z:z.z},{x:a.x,y:z.y,z:z.z}];
}
export function buildYardGeometry(scene,{optics=true,outlines=true,impacts=true,translucent=true}={}){
 const solids=[],liquid=[],lines=[];let wetFaces=0,pulses=0,waterFaces=0;
 for(const b of scene.solids){
  const v=corners(b),wet=b.material==='water';
  const dest=wet&&translucent?liquid:solids;
  faces.forEach((f,i)=>{
   const color=rgb(b.color,shades[i]);
   // Only the surface of a live fill cell can receive wave-band shading.
   const water=wet&&i===1&&optics?1:0;
   wetFaces+=water;
   if(wet&&translucent)waterFaces++;
   for(const index of [0,1,2,0,2,3])append(dest,v[f[index]],color,water);
  });
  // Top seams of adjacent liquid cells would form an artificial wire grid.
  if(outlines&&!wet)for(const [a,z] of edgePairs){const edge=rgb(b.color,.36);append(lines,v[a],edge);append(lines,v[z],edge);}
 }
 for(const l of scene.lines)for(let i=1;i<l.points.length;i++){append(lines,l.points[i-1],rgb(l.color));append(lines,l.points[i],rgb(l.color));}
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
 return {solids:new Float32Array(solids),liquid:new Float32Array(liquid),lines:new Float32Array(lines),wetFaces,pulses,waterFaces};
}
