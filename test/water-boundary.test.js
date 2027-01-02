import test from 'node:test';
import assert from 'node:assert/strict';
import {createSluice,sluiceWaterVolume,sluiceSummary,SIZE,CELL} from '../src/sluice.js';
import {sceneSnapshot} from '../src/scene3d.js';
import {recoveryColliders} from '../src/salvage.js';
import {buildYardGeometry,STRIDE} from '../src/yard-geometry.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const [W,H,D]=SIZE,idx=(x,y,z)=>x+y*W+z*W*H;
function fixture(entries){
 const water=new Uint8Array(W*H*D);
 for(const [x,y,z,n] of entries)water[idx(x,y,z)]=n;
 return {fluid:{water}};
}
const shell=g=>sluiceWaterVolume(g).map(b=>({...b,material:'water',color:'#42a6af'}));
const byId=(cells,x,y,z)=>cells.find(b=>b.id==='water-'+idx(x,y,z));
const volume=cells=>cells.reduce((n,b)=>n+(b.max.x-b.min.x)*(b.max.y-b.min.y)*(b.max.z-b.min.z),0);
const faces=cells=>cells.reduce((n,b)=>n+b.boundaryFaces.length,0);
const geom=(cells,opts)=>buildYardGeometry({solids:cells,lines:[]},opts);
function areas(vertices){
 // Inspect the actual emitted triangle positions (not just face metadata).
 let result=0;
 for(let i=0;i<vertices.length;i+=3*STRIDE){
  const a=vertices.slice(i,i+3),b=vertices.slice(i+STRIDE,i+STRIDE+3),c=vertices.slice(i+STRIDE*2,i+STRIDE*2+3);
  const u=b.map((v,j)=>v-a[j]),v=c.map((v,j)=>v-a[j]);
  const area=Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])/2;
  assert.ok(area>1e-9,'no degenerate internal triangles');
  result+=area;
 }
 return result;
}
test('full adjacent voxels remove both shared faces; actual union surface and mass agree',()=>{
 const cells=shell(fixture([[20,3,16,255],[21,3,16,255]]));
 assert.equal(cells.length,2);assert.equal(faces(cells),10);near(volume(cells),2*CELL**3);
 assert.ok(!byId(cells,20,3,16).boundaryFaces.some(f=>f.face===3));
 assert.ok(!byId(cells,21,3,16).boundaryFaces.some(f=>f.face===5));
 const data=geom(cells);
 assert.equal(data.waterFaces,10);assert.equal(data.wetFaces,2);
 assert.equal(data.liquid.length,10*6*STRIDE);
 assert.ok(Math.abs(areas(data.liquid)-10*CELL**2)<1e-5);
 const opaque=geom(cells,{translucent:false});assert.deepEqual(opaque.solids,data.liquid);
 assert.equal(opaque.waterFaces,0);assert.equal(opaque.liquid.length,0);
});
test('different fractional neighbours emit only the taller exposed side strip',()=>{
 const cells=shell(fixture([[20,3,16,255],[21,3,16,127]]));
 const a=byId(cells,20,3,16),b=byId(cells,21,3,16);
 assert.equal(faces(cells),11);
 assert.ok(!b.boundaryFaces.some(f=>f.face===5));
 near(a.boundaryFaces.find(f=>f.face===3).minY,b.max.y);
 near(volume(cells),CELL**3*(1+127/255));
 const data=geom(cells);assert.equal(data.waterFaces,11);
 const actual=areas(data.liquid);
 // Two isolated boxes minus twice the shared submerged rectangle.
 assert.ok(Math.abs(actual-(6*CELL**2+2*CELL**2+4*CELL**2*127/255-2*CELL**2*127/255))<1e-5);
 const seamX=a.max.x,triangles=[];
 for(let i=0;i<data.liquid.length;i+=3*STRIDE){
  const tri=[0,1,2].map(j=>Array.from(data.liquid.slice(i+j*STRIDE,i+j*STRIDE+3)));
  if(tri.every(v=>Math.abs(v[0]-seamX)<1e-6))triangles.push(tri);
 }
 assert.equal(triangles.length,2);
 assert.ok(triangles.flat().every(v=>v[1]>=b.max.y-1e-6));
 assert.ok(triangles.flat().some(v=>Math.abs(v[1]-b.max.y)<1e-6));
});
test('vertical contact removes buried horizontal faces but real fractional gaps remain exposed',()=>{
 const touching=shell(fixture([[20,3,16,255],[20,4,16,90]]));
 assert.equal(faces(touching),10);
 assert.equal(geom(touching).wetFaces,1);
 assert.equal(byId(touching,20,3,16).boundaryFaces.some(f=>f.face===1),false);
 assert.equal(byId(touching,20,4,16).boundaryFaces.some(f=>f.face===0),false);
 const gap=shell(fixture([[20,3,16,120],[20,4,16,90]]));
 assert.equal(faces(gap),12);assert.equal(geom(gap).wetFaces,2);
 assert.equal(byId(gap,20,3,16).boundaryFaces.some(f=>f.face===1),true);
 assert.equal(byId(gap,20,4,16).boundaryFaces.some(f=>f.face===0),true);
 assert.ok(byId(gap,20,3,16).max.y<byId(gap,20,4,16).min.y);
 assert.equal(geom(shell(fixture([]))).liquid.length,0);
});
test('actual sealed cistern includes all 105 occupied voxels, exact boundary and unchanged physics',()=>{
 const g=createSluice(),before=sluiceSummary(g),water=g.fluid.water.slice();
 const scene=sceneSnapshot({world:g.world,recovery:g,sluice:true,colliders:recoveryColliders(g)});
 const cells=scene.solids.filter(b=>b.material==='water'),data=buildYardGeometry(scene);
 assert.equal(cells.length,105);assert.equal(faces(cells),142);assert.equal(data.waterFaces,142);
 assert.equal(data.wetFaces,21);near(volume(cells),before.fluid.total*CELL**3/255);
 const buried=byId(cells,21,5,17);assert.deepEqual(buried.boundaryFaces,[]);
 assert.equal(buildYardGeometry(scene,{optics:false}).wetFaces,0);
 assert.deepEqual(sluiceSummary(g),before);assert.deepEqual(g.fluid.water,water);
 assert.ok(cells.some(b=>b.min.y===0&&b.boundaryFaces.some(f=>f.face===0)));
});

test('depth metadata uses actual touching runs and preserves fractional air gaps',()=>{
 const cells=shell(fixture([[20,3,16,255],[20,4,16,127],[20,5,16,255],[21,4,16,127]]));
 const low=byId(cells,20,3,16),mid=byId(cells,20,4,16),upper=byId(cells,20,5,16),shallow=byId(cells,21,4,16);
 near(low.depthBottom,low.min.y);near(low.depthTop,mid.max.y);
 near(mid.depthBottom,low.depthBottom);near(mid.depthTop,low.depthTop);
 near(upper.depthBottom,upper.min.y);near(upper.depthTop,upper.max.y);
 assert.ok(upper.depthBottom>mid.depthTop);near(shallow.depthTop,mid.depthTop);
 near(shallow.depthBottom,shallow.min.y);
 const top=c=>geom([{...c,boundaryFaces:[{face:1}]}],{optics:false}).liquid.slice(3,6);
 const a=top(mid),b=top(shallow);
 assert.ok(a[0]<b[0]&&a[1]<b[1],'same-height thick column gets deeper teal');
 const flat=c=>geom([{...c,boundaryFaces:[{face:1}]}],{optics:false,depthTint:false}).liquid.slice(3,6);
 assert.deepEqual(flat(mid),flat(shallow),'single switch restores flat shading');
});
test('depth colour is vertex-continuous across touching side quads and remains presentation-only',()=>{
 const cells=shell(fixture([[20,3,16,255],[20,4,16,255],[20,5,16,127]]));
 const lo=byId(cells,20,3,16),hi=byId(cells,20,4,16);
 const colors=(c,y)=>{const v=geom([{...c,boundaryFaces:[{face:2,minY:c.min.y}]}]).liquid,out=[];
  for(let i=0;i<v.length;i+=STRIDE)if(Math.abs(v[i+1]-y)<1e-6)out.push(Array.from(v.slice(i+3,i+6)));
  return out;
 };
 const seam=lo.max.y;
 assert.ok(colors(lo,seam).length&&colors(hi,seam).length);
 for(const c of [...colors(lo,seam),...colors(hi,seam)])assert.deepEqual(c,colors(lo,seam)[0]);
 assert.ok(colors(lo,lo.min.y)[0][0]<colors(lo,seam)[0][0],'deeper side is darker');
 const g=createSluice(),before=sluiceSummary(g),water=g.fluid.water.slice();
 const scene=sceneSnapshot({world:g.world,recovery:g,sluice:true,colliders:recoveryColliders(g)});
 const colored=buildYardGeometry(scene),flat=buildYardGeometry(scene,{depthTint:false});
 const positions=a=>Array.from(a).filter((_,i)=>i%STRIDE<3);
 assert.equal(colored.depthTintFaces,142);assert.equal(flat.depthTintFaces,0);
 assert.deepEqual(positions(colored.liquid),positions(flat.liquid));
 assert.notDeepEqual(colored.liquid,flat.liquid);
 assert.deepEqual(colored.solids,flat.solids);assert.deepEqual(colored.lines,flat.lines);
 assert.equal(colored.wetFaces,flat.wetFaces);assert.equal(colored.waterFaces,flat.waterFaces);
 assert.deepEqual(sluiceSummary(g),before);assert.deepEqual(g.fluid.water,water);
});
test('empty and legacy water snapshots emit no fabricated depth cues',()=>{
 const b={material:'water',color:'#42a6af',min:{x:0,y:0,z:0},max:{x:1,y:1,z:1}};
 assert.equal(geom([b]).depthTintFaces,0);
 assert.equal(geom([{...b,depthBottom:0,depthTop:.5}]).depthTintFaces,0);
 assert.equal(geom([{...b,depthBottom:0,depthTop:NaN}]).depthTintFaces,0);
 assert.equal(geom([]).depthTintFaces,0);
});
