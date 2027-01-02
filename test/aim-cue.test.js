import test from 'node:test';
import assert from 'node:assert/strict';
import {buildYardGeometry,STRIDE} from '../src/yard-geometry.js';
import {sceneSnapshot} from '../src/scene3d.js';
import {createDestruction,getColliders,findDemonstration} from '../src/destruction.js';

const point=(x,y=0,z=0)=>({x,y,z});
const line=points=>({points,color:'#ffd28b',aimPreview:true});
const geometry=points=>buildYardGeometry({solids:[],lines:[line(points)]});
function intervals(data){
 const result=[];
 for(let i=0;i<data.length;i+=STRIDE*2)result.push([data[i],data[i+STRIDE]]);
 return result;
}

test('a muted dashed cue is emitted only for the tagged actual preview',()=>{
 const world=createDestruction(),colliders=getColliders(world),shot=findDemonstration(world,'rear');
 assert.ok(shot?.path.impact);
 const before=JSON.stringify(shot.path);
 const scene=sceneSnapshot({world,preview:shot.path,colliders});
 const a=buildYardGeometry(scene),b=buildYardGeometry(scene,{aimCue:false});
 assert.ok(a.aimCueSegments>0);
 assert.equal(a.aimOccluded.length,a.aimCueSegments*STRIDE*2);
 assert.equal(b.aimCueSegments,0);
 assert.equal(b.aimOccluded.length,0);
 assert.deepEqual(a.solids,b.solids);
 assert.deepEqual(a.lines,b.lines);
 assert.deepEqual(a.liquid,b.liquid);
 assert.equal(JSON.stringify(shot.path),before);
 const inFlight=sceneSnapshot({world,preview:shot.path,flight:{path:shot.path,elapsed:.02},colliders});
 assert.equal(buildYardGeometry(inFlight).aimCueSegments,0,'no x-ray trail during actual flight');
 assert.equal(buildYardGeometry(sceneSnapshot({world,colliders})).aimCueSegments,0,'idle grid never receives cue');
});

test('world-space dash phase stays continuous at sampling joins and preserves the trace',()=>{
 const sparse=geometry([point(0),point(1)]);
 const dense=geometry([point(0),point(.08),point(.08),point(.11),point(.24),point(.51),point(.88),point(1)]);
 const ranges=intervals(sparse.aimOccluded),pieces=intervals(dense.aimOccluded);
 const contains=(arr,x)=>arr.some(([a,b])=>x>=a-1e-6&&x<=b+1e-6);
 for(let i=0;i<100;i++){
  const x=(i+.5)/100;
  assert.equal(contains(pieces,x),contains(ranges,x),'sampled coverage '+x);
 }
 for(const [a,b] of pieces)assert.ok(a>=0&&b<=1+1e-6&&b>a);
 assert.ok(!contains(ranges,.21));
 assert.ok(contains(ranges,.31));
 assert.ok(ranges.every(([a,b])=>b-a<=.160001));
 const ordinary=buildYardGeometry({solids:[],lines:[{points:[point(0),point(1)],color:'#ffd28b'}]});
 assert.equal(ordinary.aimCueSegments,0);
 assert.deepEqual(ordinary.lines,sparse.lines);
});
