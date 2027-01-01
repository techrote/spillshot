// Original comic punctuation, not simulated debris, detached particles or force.
// A short-lived, bounded mesh is evaluated from each authoritative impact witness.
// No state, camera orientation, randomness or simulation kernel is involved.
const PALETTE=Object.freeze({
 brittle:[1,.73,.31],steel:[.65,.91,1],joint:[1,.87,.48],infill:[1,.85,.63],
 clay:[1,.64,.35],grit:[.95,.79,.49],static:[.78,.90,.91]
});
const TAU=Math.PI*2, GOLDEN=2.399963229728653;
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const n=Math.hypot(...a);return a.map(v=>v/n);};
const pos=(a,d,r,s,t)=>({
 x:a.x+d[0]*r+s[0]*t,y:a.y+d[1]*r+s[1]*t,z:a.z+d[2]*r+s[2]*t
});
const scaled=(c,s)=>c.map(v=>v*s);
export function buildImpactBursts(effects=[]){
 const vertices=[];let rays=0,events=0;
 // At most eight events and eighty tetrahedra. Legacy ring-only witnesses
 // carry no outcome and must not be promoted to a claimed fracture flash.
 for(const e of effects.slice(-8)){
  if(!e||!['dent','fracture'].includes(e.kind)||!Object.hasOwn(PALETTE,e.material)
   ||!e.point||!['x','y','z'].every(k=>Number.isFinite(e.point[k])))continue;
  const fracture=e.kind==='fracture',life=fracture?.46:.28;
  if(!Number.isFinite(e.age)||e.age<0||e.age>=life)continue;
  const phase=e.age/life,fade=(1-phase)**.72;
  const c=PALETTE[e.material],count=fracture?10:5;
  events++;
  // Fibonacci directions are isotropic in world space. Each mark is a tapered
  // solid tetrahedron, not a camera-facing sprite, so it has real depth.
  // Alternating lengths make a readable irregular cartoon star.
  for(let i=0;i<count;i++){
   const y=1-2*(i+.5)/count,r=Math.sqrt(1-y*y),a=(i*GOLDEN+.35)%TAU;
   const d=[Math.cos(a)*r,y,Math.sin(a)*r];
   const side=unit(cross(d,Math.abs(y)>.9?[1,0,0]:[0,1,0]));
   const depth=cross(d,side);
   const origin=.045+phase*(fracture?.40:.20);
   const length=(fracture?.30:.16)*(i%3===0?1.45:.82)*fade;
   const width=(fracture?.075:.044)*fade;
   const b=pos(e.point,d,origin,side,0);
   const v=[pos(e.point,d,origin+length,side,0),pos(b,d,0,side,width),
    pos(b,d,0,side,-width),pos(b,d,0,depth,width*.85)];
   // Two-tone faces retain the comic punctuation when seen from any orbit.
   const faces=[[0,1,3],[0,3,2],[0,2,1],[1,2,3]];
   for(let f=0;f<faces.length;f++){
    const color=scaled(c,(f===0?1:f===1?.83:.63)*(.58+.42*fade));
    for(const k of faces[f])vertices.push(v[k].x,v[k].y,v[k].z,...color,0);
   }
   rays++;
  }
 }
 return {vertices,rays,events};
}
