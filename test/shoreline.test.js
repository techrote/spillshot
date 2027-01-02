import test from 'node:test';
import assert from 'node:assert/strict';
import {buildYardGeometry,STRIDE} from '../src/yard-geometry.js';
import {sceneSnapshot} from '../src/scene3d.js';
import {createSluice,sluiceWaterVolume,SIZE,findSluiceShot,stepSluice} from '../src/sluice.js';
import {recoveryColliders,beginRecoveryShot,resolveRecoveryShot} from '../src/salvage.js';
const [W,H]=SIZE,idx=(x,y,z)=>x+y*W+z*W*H;
const options={outlines:false,impacts:false,depthTint:false,optics:false};
const mesh=(solids,shoreline=true,extra={})=>buildYardGeometry({solids,lines:[]},{...options,shoreline,...extra});
function state(cells){
 const g=createSluice();g.fluid.water.fill(0);
 for(const [x,y,z,n] of cells)g.fluid.water[idx(x,y,z)]=n;
 return sluiceWaterVolume(g).map(b=>({...b,material:'water',color:'#42a6af'}));
}
function triangles(data){const out=[];for(let i=0;i<data.length;i+=STRIDE*3)out.push([0,1,2].map(k=>Array.from(data.slice(i+k*STRIDE,i+(k+1)*STRIDE))));return out;}
function area(t){const [a,b,c]=t,u=b.slice(0,3).map((v,i)=>v-a[i]),v=c.slice(0,3).map((v,i)=>v-a[i]);return Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])/2;}
function bright(v){return v[4]>.72;}
test('actual isolated full voxel: non-overlapping bright edge bands share exactly one top plane and area',()=>{
 const water=state([[16,3,16,255]]),flat=mesh(water,false),rim=mesh(water);
 assert.equal(flat.shorelineEdges,0);assert.equal(rim.shorelineEdges,4);
 assert.equal(rim.waterFaces,flat.waterFaces);assert.equal(rim.wetFaces,0);
 const a=triangles(flat.liquid),b=triangles(rim.liquid);
 assert.ok(Math.abs(a.reduce((s,t)=>s+area(t),0)-b.reduce((s,t)=>s+area(t),0))<1e-6);
 assert.ok(b.every(t=>area(t)>1e-8));
 const colored=b.filter(t=>t.every(bright));assert.ok(colored.length>0);
 for(const t of colored)for(const v of t)assert.ok(Math.abs(v[1]-water[0].max.y)<1e-7);
 assert.deepEqual(flat.solids,rim.solids);assert.deepEqual(flat.lines,rim.lines);
 assert.deepEqual(mesh(water,true,{translucent:false}).solids,rim.liquid);
});
test('equal-height joined voxels have no internal rim; lower adjacent fill and tiny step are distinguished',()=>{
 const plateau=state([[16,3,16,255],[17,3,16,255]]),equal=mesh(plateau);
 assert.equal(equal.shorelineEdges,6);
 // Interior points on common full-height join are neither side band.
 const seam=triangles(equal.liquid).filter(t=>t.every(v=>Math.abs(v[1]-.4)<1e-7&&v[2]>.061&&v[2]<.339)&&t.some(v=>Math.abs(v[0]-.4)<1e-7));
 assert.ok(seam.length>0);assert.ok(seam.every(t=>t.every(v=>!bright(v))));
 const uneven=state([[16,3,16,255],[17,3,16,128]]);
 assert.equal(mesh(uneven).shorelineEdges,7);
 const tiny=state([[16,3,16,255],[17,3,16,254]]);
 assert.equal(mesh(tiny).shorelineEdges,6);
 const legacy={min:{x:0,y:0,z:0},max:{x:.4,y:.4,z:.4},material:'water',color:'#42a6af'};
 assert.deepEqual(mesh([legacy]).liquid,mesh([legacy],false).liquid);
});
test('sealed real Sluice draws the perimeter only; depth and glints remain independent, state unmodified',()=>{
 const g=createSluice(),before=g.fluid.water.slice(),s=sceneSnapshot({world:g.world,recovery:g,sluice:true,colliders:recoveryColliders(g)});
 const enabled=buildYardGeometry(s,{shoreline:true}),off=buildYardGeometry(s,{shoreline:false});
 assert.equal(enabled.shorelineEdges,20);assert.equal(off.shorelineEdges,0);
 assert.equal(enabled.waterFaces,142);assert.equal(enabled.wetFaces,21);
 assert.equal(enabled.wetFaces,off.wetFaces);assert.equal(enabled.depthTintFaces,off.depthTintFaces);
 assert.deepEqual(enabled.solids,off.solids);assert.deepEqual(enabled.lines,off.lines);
 assert.equal(buildYardGeometry(s,{shoreline:true,optics:false}).shorelineEdges,20);
 assert.equal(buildYardGeometry(s,{shoreline:true,depthTint:false}).shorelineEdges,20);
 assert.deepEqual(g.fluid.water,before);
 assert.equal(buildYardGeometry({...s,solids:s.solids.filter(x=>x.material!=='water')},{shoreline:true}).shorelineEdges,0);
});

test('an actual gate strike changes the visible wet-edge count on the first fluid tick, without invented foam',()=>{
 const g=createSluice();
 const scene=()=>sceneSnapshot({world:g.world,recovery:g,sluice:true,colliders:recoveryColliders(g)});
 const initial=buildYardGeometry(scene(),{shoreline:true});
 assert.equal(initial.shorelineEdges,20);
 const shot=findSluiceShot(g,'sluice-gate');assert.equal(shot.path.impact.id,'sluice-gate');
 assert.ok(beginRecoveryShot(g));resolveRecoveryShot(g,shot.path.impact,shot.velocity);
 stepSluice(g,1/30);
 const before=g.fluid.water.slice(),s=scene(),on=buildYardGeometry(s,{shoreline:true}),off=buildYardGeometry(s,{shoreline:false});
 assert.equal(on.shorelineEdges,54);assert.equal(on.waterFaces,266);assert.equal(on.wetFaces,41);
 assert.equal(off.shorelineEdges,0);assert.equal(on.waterFaces,off.waterFaces);
 assert.deepEqual(on.solids,off.solids);assert.deepEqual(g.fluid.water,before);
});
