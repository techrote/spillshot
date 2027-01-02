import test from 'node:test';
import assert from 'node:assert/strict';
import {buildYardGeometry,STRIDE} from '../src/yard-geometry.js';
import {MAX_PRINT_FACES} from '../src/material-prints.js';
import {sceneSnapshot} from '../src/scene3d.js';
import {createDestruction,getColliders,applyImpact,stepDestruction,findDemonstration,summarize} from '../src/destruction.js';
const snap=world=>sceneSnapshot({world,colliders:getColliders(world)});
const run=(solids,on=true)=>buildYardGeometry({solids,lines:[],effects:[]},{outlines:false,materialPrints:on,condition:false});
const box=(material,extra={})=>({id:material,damage:2,min:{x:0,y:0,z:0},max:{x:1,y:1,z:1},material,color:'#88adba',...extra});
test('all four real structural materials receive distinct bounded print geometry and removal follows real fracture',()=>{
 const world=createDestruction(),initial=snap(world);
 const off=buildYardGeometry(initial),on=buildYardGeometry(initial,{materialPrints:true});
 for(const k of ['steel','brittle','joint','infill'])assert.ok(on.materialPrintCounts[k]>0,k+' actual material witness');
 assert.equal(off.materialPrintFaces,0);
 for(const k of ['liquid','lines','aimOccluded'])assert.deepEqual(on[k],off[k]);
 assert.equal(on.solids.length-off.solids.length,on.materialPrintTriangles*3*STRIDE);
 const demo=findDemonstration(world,'front');assert.ok(demo);
 assert.equal(applyImpact(world,demo.path.impact).kind,'fracture');
 stepDestruction(world,.08);
 const before=JSON.stringify({summary:summarize(world),events:world.events,debris:world.debris});
 const after=snap(world),p=buildYardGeometry(after,{materialPrints:true});
 assert.ok(after.solids.some(x=>x.motion?.kind==='debris'&&x.material==='brittle'));
 assert.equal(p.materialPrintCounts.brittle,0);
 assert.ok(p.materialPrintCounts.steel>0,'surviving falling part still printed');
 assert.equal(JSON.stringify({summary:summarize(world),events:world.events,debris:world.debris}),before);
});
test('patterns follow actual world pose, remain surface-bounded and exclude unqualified material',()=>{
 const motifs=['steel','brittle','joint','infill'].map(material=>{
  const b=box(material),a=run([b],false),c=run([b]);
  assert.equal(c.materialPrintFaces,5);
  const vertices=c.solids.slice(a.solids.length);
  assert.equal(vertices.length,c.materialPrintTriangles*3*STRIDE);
  for(let i=0;i<vertices.length;i+=STRIDE){
   assert.ok([0,1,2].every(k=>vertices[i+k]>=-.0021&&vertices[i+k]<=1.0021));
   assert.ok([0,1,2].some(k=>Math.abs(vertices[i+k]+.002)<.0001||Math.abs(vertices[i+k]-1.002)<.0001));
  }
  return Array.from(vertices);
 });
 assert.equal(new Set(motifs.map(x=>JSON.stringify(x))).size,4);
 const b=box('steel'),a=run([b],false).solids.length;
 const orig=run([b]).solids.slice(a);
 const t=box('steel',{min:{x:3,y:4,z:5},max:{x:4,y:5,z:6}});
 const moved=run([t]).solids.slice(a);
 for(let i=0;i<orig.length;i+=STRIDE)for(let j=0;j<3;j++)assert.ok(Math.abs(moved[i+j]-orig[i+j]-[3,4,5][j])<.00001);
 const skipped=[box('water'),box('steel',{damage:null}),box('steel',{damage:0}),box('steel',{cargoStatus:'available'}),box('steel',{motion:{kind:'debris'}}),box('steel',{max:{x:.1,y:.1,z:.1}})];
 assert.equal(run(skipped).materialPrintFaces,0);
 assert.equal(run(Array(200).fill(b)).materialPrintFaces,MAX_PRINT_FACES);
 const deck={id:'deck-visible',material:'steel',color:'#88adba',corners:[{x:0,y:0,z:0},{x:1,y:0,z:0},{x:1,y:.4,z:1},{x:0,y:.4,z:1},{x:0,y:.09,z:0},{x:1,y:.09,z:0},{x:1,y:.49,z:1},{x:0,y:.49,z:1}]};
 assert.equal(run([deck]).materialPrintFaces,1,'actual thin tilted deck gets top print only');
});
