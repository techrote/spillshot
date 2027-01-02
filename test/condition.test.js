import test from 'node:test';
import assert from 'node:assert/strict';
import {buildYardGeometry,STRIDE} from '../src/yard-geometry.js';
import {sceneSnapshot} from '../src/scene3d.js';
import {createDestruction,getColliders,applyImpact,stepDestruction,findDemonstration,summarize} from '../src/destruction.js';
import {createAuthoredYard,DRY_YARDS} from '../src/yard-data.js';
import {recoveryColliders} from '../src/salvage.js';

const snap=world=>sceneSnapshot({world,colliders:getColliders(world)});
const geom=(scene,condition=true)=>buildYardGeometry(scene,{condition,outlines:false,impacts:false});
const marks=scene=>{
 const off=geom(scene,false),on=geom(scene);
 assert.deepEqual(on.solids.slice(0,off.solids.length),off.solids);
 assert.deepEqual(on.liquid,off.liquid);assert.deepEqual(on.lines,off.lines);
 return on.solids.slice(off.solids.length);
};

test('actual steel dents persist after pulse, accumulate, and disappear on fracture/reset without modifying the world',()=>{
 const world=createDestruction(),pristine=snap(world),shot=findDemonstration(world,'rear');
 assert.equal(geom(pristine).conditionMarks,0);
 assert.ok(shot?.path.impact);
 for(let i=1;i<4;i++){
  const r=applyImpact(world,shot.path.impact);
  assert.equal(r.kind,'dent');assert.equal(r.remaining,4-i);
  const before=summarize(world);
  const scene=snap(world),part=scene.solids.find(b=>b.id==='rear');
  assert.equal(part.dents,i);
  assert.ok(scene.solids.every(b=>b.id==='rear'||!b.dents));
  const a=geom(scene),b=geom(scene,false);
  assert.equal(a.conditionMarks,i*5);assert.equal(b.conditionMarks,0);
  assert.equal(marks(scene).length,i*5*12*STRIDE);
  assert.deepEqual(summarize(world),before);
 }
 for(let i=0;i<20;i++)stepDestruction(world,.08);
 assert.equal(world.effects.length,0);
 assert.equal(geom(snap(world)).conditionMarks,15);
 assert.equal(applyImpact(world,shot.path.impact).kind,'fracture');
 assert.ok(!snap(world).solids.some(b=>b.id==='rear'));
 assert.equal(geom(snap(world)).conditionMarks,0);
 assert.deepEqual(geom(snap(createDestruction())).solids,geom(pristine).solids);
});
test('condition marks remain inset on the top and four actual box planes and translate with its pose',()=>{
 const b={min:{x:-1,y:1,z:2},max:{x:1,y:3,z:4},color:'#88adba',material:'steel',dents:2};
 const s={solids:[b],lines:[]};
 const a=marks(s);
 for(let i=0;i<a.length;i+=STRIDE){
  const [x,y,z]=a.slice(i,i+3);
  const on=[Math.abs(y-3.0015),Math.abs(x+1.0015),Math.abs(x-1.0015),Math.abs(z-1.9985),Math.abs(z-4.0015)].filter(v=>v<1e-5);
  assert.equal(on.length,1,'exactly one actual face');
  assert.ok(x>=-1.002&&x<=1.002&&y>=1&&y<=3.002&&z>=1.998&&z<=4.002);
 }
 const moved=marks({solids:[{...b,min:{...b.min,y:.25},max:{...b.max,y:2.25}}],lines:[]});
 assert.equal(moved.length,a.length);
 for(let i=0;i<a.length;i+=STRIDE){
  assert.ok(Math.abs(moved[i+1]-a[i+1]+.75)<1e-6);
  for(const j of [0,2,3,4,5,6])assert.equal(moved[i+j],a[i+j]);
 }
 assert.equal(geom({solids:[{...b,dents:10000}],lines:[]}).conditionMarks,20);
 for(const value of [-1,NaN,.5,Infinity,undefined])assert.equal(geom({solids:[{...b,dents:value}],lines:[]}).conditionMarks,0);
 assert.equal(geom({solids:[{...b,material:'water'}],lines:[]}).conditionMarks,0);
});
test('authored reinforced screen uses the same real dent semantics and can be visually toggled independently',()=>{
 const g=createAuthoredYard(DRY_YARDS.find(d=>d.id==='baffle-run'));
 const b=recoveryColliders(g).find(b=>b.id==='baffle-screen');
 const hit={id:b.id,point:{...b.max}};
 assert.equal(applyImpact(g.world,hit).kind,'dent');
 const scene=sceneSnapshot({world:g.world,recovery:g,custom:true,colliders:recoveryColliders(g)});
 assert.equal(scene.solids.find(b=>b.id===hit.id).dents,1);
 assert.equal(geom(scene).conditionMarks,5);
 const before=summarize(g.world);marks(scene);assert.deepEqual(summarize(g.world),before);
 assert.equal(applyImpact(g.world,hit).kind,'fracture');
 const done=sceneSnapshot({world:g.world,recovery:g,custom:true,colliders:recoveryColliders(g)});
 assert.equal(geom(done).conditionMarks,0);
});
