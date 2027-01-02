// An optional conservative silhouette for obscured available *game* cargo.
// The projected hull is put just in front of the cargo's nearest depth,
// so the crate itself cannot make its back edges appear through its front.
// Only the render backend's opaque depth-greater, non-writing pass decides
// visibility. It cannot expose cargo behind itself or alter world state.
const axes=['x','y','z'],dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const finite=v=>v&&axes.every(k=>Number.isFinite(v[k]));
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
function validView(v){
 if(!v||![v.right,v.up,v.forward].every(finite))return false;
 const b=[v.right,v.up,v.forward];
 return b.every((a,i)=>Math.abs(dot(a,a)-1)<1e-5&&b.every((c,j)=>i===j||Math.abs(dot(a,c))<1e-5));
}
function hull(points){
 const sorted=[...points].sort((a,b)=>a.x-b.x||a.y-b.y),unique=[];
 for(const p of sorted)if(!unique.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<1e-8))unique.push(p);
 const side=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
 const half=seq=>{const out=[];for(const p of seq){while(out.length>=2&&side(out.at(-2),out.at(-1),p)<=1e-9)out.pop();out.push(p);}return out;};
 if(unique.length<3)return [];
 return [...half(unique).slice(0,-1),...half([...unique].reverse()).slice(0,-1)];
}
export function buildCargoEchoes(solids,view){
 const vertices=[];let cargo=0,segments=0;
 if(!validView(view))return {vertices,cargo,segments};
 for(const b of solids){
  if(cargo>=24)break;
  if(b.cargoStatus!=='available'||!['amber','teal'].includes(b.material)||b.corners||!finite(b.min)||!finite(b.max)||!axes.every(k=>b.max[k]-b.min[k]>=.035&&b.max[k]-b.min[k]<=8))continue;
  const points=[];
  for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){
   const p={x,y,z};points.push({x:dot(p,view.right),y:dot(p,view.up),depth:dot(p,view.forward)});
  }
  if(!points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.depth)))continue;
  const border=hull(points);if(border.length<3)continue;
  const d=Math.min(...points.map(p=>p.depth))-.035;
  const lengths=border.map((p,i)=>Math.hypot(p.x-border[(i+1)%border.length].x,p.y-border[(i+1)%border.length].y));
  const length=lengths.reduce((a,b)=>a+b,0);if(!(length>0&&Number.isFinite(length)))continue;
  // At most ~56 full cycles per cargo; no view zoom-dependent churn.
  const cycle=Math.max(.21,length/56),dash=cycle*.61;
  const col=b.material==='amber'?[.86,.65,.39]:[.40,.80,.80];
  function emit(p){
   for(const k of axes)vertices.push(view.right[k]*p.x+view.up[k]*p.y+view.forward[k]*d);
   vertices.push(...col,0);
  }
  let offset=0;
  for(let i=0;i<border.length;i++){
   const a=border[i],b=border[(i+1)%border.length],len=lengths[i];if(len<=1e-8)continue;
   let t=0;
   while(t<len-1e-8){
    const phase=(offset+t)%cycle,on=phase<dash,step=Math.min(len-t,(on?dash:cycle)-phase);
    if(step<=1e-8){t+=1e-8;continue;}
    if(on){emit(mix(a,b,t/len));emit(mix(a,b,(t+step)/len));segments++;}
    t+=step;
   }
   offset+=len;
  }
  cargo++;
 }
 return {vertices,cargo,segments};
}
