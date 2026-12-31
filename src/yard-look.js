// Original illustration lighting shared by the raster backends. No physics or
// camera feedback: all shading is computed from actual live mesh geometry.
const normalize=v=>{
 const n=Math.hypot(...v);
 return n>1e-10?v.map(x=>x/n):[0,1,0];
};
const preset=(light,ambient,key,shadow,shadowStrength,background)=>Object.freeze({
 light:Object.freeze(normalize(light)),ambient:Object.freeze(ambient),key:Object.freeze(key),
 shadow:Object.freeze(shadow),shadowStrength,background:Object.freeze(background)
});
export const YARD_LOOKS=Object.freeze({
 workshop:preset([-0.8,1.7,1.1],[.52,.60,.66],[1.13,1.04,.92],[.38,.46,.50],.82,[.075,.12,.15]),
 foundry:preset([1.2,1.1,.75],[.35,.43,.55],[1.15,.94,.66],[.26,.29,.38],.92,[.09,.085,.11]),
 exhibit:preset([-.65,1.5,-.85],[.43,.57,.64],[.85,1.13,1.10],[.27,.45,.47],.82,[.045,.105,.125])
});
export function resolveLook(name){return Object.hasOwn(YARD_LOOKS,name)?YARD_LOOKS[name]:null;}
export function faceNormal(points){
 const [a,b,c]=points, u=[b.x-a.x,b.y-a.y,b.z-a.z],v=[c.x-a.x,c.y-a.y,c.z-a.z];
 return normalize([u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]);
}
export function shadeFace(color,normal,look,functional=false){
 // Three quantized directional bands with a restrained tinted fill.
 const d=normal.reduce((n,v,i)=>n+v*look.light[i],0);
 const band=d>.65?1:d>.12?.68:d>-.25?.29:0;
 // Semantic cargo/launcher/fracture colors stay readable under colored keys.
 // Direction still sets their contrast, but the original hue is retained.
 if(functional)return color.map(c=>c*(.62+.38*band));
 return color.map((c,i)=>Math.min(1,c*(look.ambient[i]+(look.key[i]-look.ambient[i])*band)));
}
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function hull(points){
 const p=points.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const half=arr=>{const h=[];for(const x of arr){while(h.length>1&&cross(h.at(-2),h.at(-1),x)<=1e-10)h.pop();h.push(x);}return h;};
 const lo=half(p),hi=half([...p].reverse());
 return [...lo.slice(0,-1),...hi.slice(0,-1)];
}
function clip(poly,axis,bound,sign){
 const inside=p=>sign*(p[axis]-bound)>=-1e-9,out=[];
 if(!poly.length)return out;
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],aa=inside(a),bb=inside(b);
  if(aa)out.push(a);
  if(aa!==bb){const t=(bound-a[axis])/(b[axis]-a[axis]);out.push(a.map((v,j)=>j===axis?bound:v+(b[j]-v)*t));}
 }
 return out;
}
// Intersect a directional caster silhouette with one actual receiving
// horizontal slab. No box-only shortcut for tilted deck geometry. Restrict
// the near-contact layer: this is not full dynamic shadow-map ray tracing.
export function shadowPolygon(corners,receiver,look){
 const y=receiver.max.y,minY=Math.min(...corners.map(v=>v.y)),maxY=Math.max(...corners.map(v=>v.y));
 if(maxY<=y+1e-5||minY<y-.015||minY-y>2.5)return [];
 const [lx,ly,lz]=look.light;
 if(ly<=.01)return [];
 let poly=hull(corners.map(p=>{
  const h=(p.y-y)/ly;return [p.x-lx*h,p.z-lz*h];
 }));
 for(const [axis,bound,sign] of [[0,receiver.min.x,1],[0,receiver.max.x,-1],[1,receiver.min.z,1],[1,receiver.max.z,-1]])
  poly=clip(poly,axis,bound,sign);
 if(poly.length<3)return [];
 return poly.map(p=>({x:p[0],y:y+.006,z:p[1]}));
}
