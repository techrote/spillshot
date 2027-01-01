import test from 'node:test';
import assert from 'node:assert/strict';
import {buildImpactBursts} from '../src/impact-burst.js';
import {buildYardGeometry,STRIDE} from '../src/yard-geometry.js';
import {sceneSnapshot} from '../src/scene3d.js';
import {createDestruction,getColliders,applyImpact,stepDestruction,findDemonstration,summarize} from '../src/destruction.js';
const snap=world=>sceneSnapshot({world,colliders:getColliders(world)});
const mesh=effects=>buildYardGeometry({solids:[],lines:[],effects},{impacts:false,impactBursts:true});
test('real swept fracture and steel dent emit distinct comic marks without altering authoritative state',()=>{
 const fracture=createDestruction(),dent=createDestruction();
 assert.equal(applyImpact(fracture,findDemonstration(fracture,'front').path.impact).kind,'fracture');
 assert.equal(applyImpact(dent,findDemonstration(dent,'rear').path.impact).kind,'dent');
 for(const [world,kind,material,count] of [[fracture,'fracture','brittle',10],[dent,'dent','steel',5]]){
  const before=JSON.stringify({summary:summarize(world),debris:world.debris,effects:world.effects});
  const scene=snap(world);assert.equal(scene.effects[0].kind,kind);assert.equal(scene.effects[0].material,material);
  const off=buildYardGeometry(scene),on=buildYardGeometry(scene,{impactBursts:true});
  assert.equal(on.burstEvents,1);assert.equal(on.burstRays,count);assert.equal(off.burstRays,0);
  assert.equal(on.solids.length-off.solids.length,count*12*STRIDE);
  assert.deepEqual(on.solids.slice(0,off.solids.length),off.solids);
  for(const key of ['lines','liquid','aimOccluded'])assert.deepEqual(on[key],off[key]);
  assert.equal(JSON.stringify({summary:summarize(world),debris:world.debris,effects:world.effects}),before);
  const vertices=mesh(scene.effects).solids,colors=[vertices[3],vertices[4],vertices[5]];
  if(kind==='fracture')assert.ok(colors[0]>colors[2]);else assert.ok(colors[2]>colors[0]);
  for(let i=0;i<7;i++)stepDestruction(world,.08);
  assert.equal(buildYardGeometry(snap(world),{impactBursts:true}).burstRays,0);
 }
});
test('pure deterministic burst geometry, valid tetrahedra, strictly bounded age, cardinality, and unknown outcomes',()=>{
 const e={point:{x:0,y:1,z:0},age:.12,kind:'fracture',material:'brittle'};
 const a=buildImpactBursts([e]);assert.deepEqual(a,buildImpactBursts([e]));
 assert.ok(a.vertices.every(Number.isFinite));
 for(let i=0;i<a.vertices.length;i+=STRIDE){
  assert.ok(Math.hypot(a.vertices[i],a.vertices[i+1]-1,a.vertices[i+2])<.9);
  assert.equal(a.vertices[i+6],0);
 }
 // Four nondegenerate facets per ray; the mesh is not a screen-space billboard.
 const p=(i,k)=>a.vertices.slice((i*3+k)*STRIDE,(i*3+k)*STRIDE+3);
 for(let i=0;i<40;i++){
  const [v,w,z]=[p(i,0),p(i,1),p(i,2)];
  const u=w.map((x,k)=>x-v[k]),b=z.map((x,k)=>x-v[k]);
  assert.ok(Math.hypot(u[1]*b[2]-u[2]*b[1],u[2]*b[0]-u[0]*b[2],u[0]*b[1]-u[1]*b[0])>1e-5);
 }
 assert.equal(buildImpactBursts(Array(100).fill(e)).rays,80);
 for(const bad of [{...e,age:.46},{...e,age:-.01},{...e,age:NaN},{...e,kind:undefined},{...e,material:'water'},{...e,point:{x:NaN,y:0,z:0}},null]){
  assert.deepEqual(buildImpactBursts([bad]),{vertices:[],rays:0,events:0});
 }
 assert.equal(mesh([{...e,kind:'dent',age:.28,material:'steel'}]).burstRays,0);
 assert.equal(mesh([{...e,kind:'dent',age:.279,material:'steel'}]).burstRays,5);
});
