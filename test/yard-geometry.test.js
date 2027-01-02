import test from 'node:test';
import assert from 'node:assert/strict';
import {buildYardGeometry,STRIDE} from '../src/yard-geometry.js';
import {sceneSnapshot} from '../src/scene3d.js';
import {createDestruction,getColliders,applyImpact,stepDestruction,findDemonstration} from '../src/destruction.js';

test('shared geometry emits only real filled top faces, and toggles never move geometry',()=>{
 const cell={material:'water',min:{x:1,y:2,z:3},max:{x:2,y:2.25,z:4},color:'#42a6af'};
 const beam={...cell,material:'steel',color:'#88adba'};
 const scene={solids:[cell,beam],lines:[],effects:[]};
 const enabled=buildYardGeometry(scene,{translucent:false}),off=buildYardGeometry(scene,{optics:false,outlines:false,translucent:false});
 assert.equal(enabled.wetFaces,1);assert.equal(off.wetFaces,0);
 assert.equal(enabled.solids.length,2*36*STRIDE);
 assert.equal(off.solids.length,enabled.solids.length);
 let marked=0;
 for(let i=0;i<enabled.solids.length;i+=STRIDE){
  assert.deepEqual(enabled.solids.slice(i,i+6),off.solids.slice(i,i+6));
  if(enabled.solids[i+6]!==0){marked++;assert.equal(enabled.solids[i+1],2.25);}
  assert.equal(off.solids[i+6],0);
 }
 assert.equal(marked,6);
 assert.equal(enabled.lines.length,24*STRIDE); // no water-cell wire grid
 assert.equal(off.lines.length,0);
 assert.equal(buildYardGeometry({solids:[],lines:[]}).wetFaces,0);
});
test('bounded impact accents follow snapshot copy, not physics or expired events',()=>{
 const world=createDestruction(),colliders=getColliders(world);
 const base=sceneSnapshot({world,colliders});
 assert.equal(buildYardGeometry(base).pulses,0);
 world.effects.push({point:{x:2,y:1,z:3},age:.2,material:'brittle'});
 const actual=sceneSnapshot({world,colliders});
 assert.equal(buildYardGeometry(actual).pulses,1);
 assert.equal(buildYardGeometry(actual,{impacts:false}).pulses,0);
 actual.effects[0].point.x=100;
 assert.equal(world.effects[0].point.x,2);
 const aging={...actual,effects:[{point:{x:1,y:1,z:1},age:1.2}]};
 assert.equal(buildYardGeometry(aging).pulses,0);
 const many={...actual,effects:Array(200).fill({point:{x:1,y:1,z:1},age:.1})};
 assert.equal(buildYardGeometry(many).pulses,12);
});

test('real swept fracture emits the same bounded pulse without changing its support outcome',()=>{
 const world=createDestruction(),shot=findDemonstration(world,'front');
 const result=applyImpact(world,shot.path.impact);
 assert.equal(result.kind,'fracture');
 assert.equal(world.parts.get('front').broken,true);
 assert.equal(world.parts.get('roof-right').falling,false);
 assert.equal(world.parts.get('roof-left').falling,true);
 assert.equal(buildYardGeometry(sceneSnapshot({world,colliders:getColliders(world)})).pulses,1);
 for(let i=0;i<20;i++)stepDestruction(world,.08);
 assert.equal(buildYardGeometry(sceneSnapshot({world,colliders:getColliders(world)})).pulses,0);
});

test('translucent water is split exactly from the opaque stream; visual controls preserve positions',()=>{
 const b={min:{x:-1,y:0,z:0},max:{x:1,y:0.3,z:1},color:'#42a6af',material:'water'};
 const beam={min:{x:2,y:0,z:0},max:{x:3,y:1,z:1},color:'#88adba',material:'steel'};
 const scene={solids:[beam,b],lines:[]};
 const data=buildYardGeometry(scene);
 const opaque=buildYardGeometry(scene,{translucent:false});
 assert.equal(data.waterFaces,6);assert.equal(data.wetFaces,1);
 assert.equal(data.solids.length,36*STRIDE);assert.equal(data.liquid.length,36*STRIDE);
 assert.deepEqual(data.solids,opaque.solids.slice(0,36*STRIDE));
 assert.deepEqual(data.liquid,opaque.solids.slice(36*STRIDE));
 assert.equal(opaque.liquid.length,0);assert.equal(opaque.waterFaces,0);
 assert.equal(buildYardGeometry({solids:[beam],lines:[]}).liquid.length,0);
 const off=buildYardGeometry(scene,{optics:false});
 assert.equal(off.waterFaces,6);assert.equal(off.wetFaces,0);
 for(let i=0;i<data.liquid.length;i+=STRIDE)assert.deepEqual(data.liquid.slice(i,i+6),off.liquid.slice(i,i+6));
});
