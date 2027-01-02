import test from 'node:test';
import assert from 'node:assert/strict';
import {cameraView} from '../src/camera3d.js';
import {buildCargoEchoes} from '../src/cargo-echo.js';
import {buildYardGeometry,STRIDE} from '../src/yard-geometry.js';
const box={id:'pod',material:'amber',cargoStatus:'available',color:'#e18b40',min:{x:-.5,y:.3,z:-1},max:{x:.5,y:1.3,z:0}};
const dots=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const pts=b=>[b.min.x,b.max.x].flatMap(x=>[b.min.y,b.max.y].flatMap(y=>[b.min.z,b.max.z].map(z=>({x,y,z}))));
const view=(theta,phi)=>cameraView({theta,phi,radius:1,pivot:{x:0,y:1,z:0}},320,240);
test('cargo echo follows projected silhouette at conservative nearest depth across orbit',()=>{
 const before=JSON.stringify(box);
 for(const theta of [0,.35,Math.PI/2,Math.PI,Math.PI*1.5])for(const phi of [.035,.5,Math.PI/2,2.3,Math.PI-.035]){
  const v=view(theta,phi),r=buildCargoEchoes([box],v);assert.equal(r.cargo,1);assert.ok(r.segments>=4&&r.segments<70);assert.equal(r.vertices.length,r.segments*STRIDE*2);
  const corners=pts(box),nearest=Math.min(...corners.map(p=>dots(p,v.forward)));
  const projected=corners.map(p=>v.project(p));
  for(let i=0;i<r.vertices.length;i+=STRIDE){
   const p={x:r.vertices[i],y:r.vertices[i+1],z:r.vertices[i+2]},q=v.project(p);
   assert.ok(Math.abs(dots(p,v.forward)-nearest+.035)<1e-8);
   assert.ok(q.x>=Math.min(...projected.map(p=>p.x))-1e-7&&q.x<=Math.max(...projected.map(p=>p.x))+1e-7);
   assert.ok(q.y>=Math.min(...projected.map(p=>p.y))-1e-7&&q.y<=Math.max(...projected.map(p=>p.y))+1e-7);
  }
 }
 assert.equal(JSON.stringify(box),before);
});
test('echo is independently optional; no mutation of solids, liquid, aim, or normal lines',()=>{
 const scene={solids:[box,{...box,id:'recovered',material:'recovered',cargoStatus:'recovered'},{...box,id:'wall',material:'static',cargoStatus:undefined}],lines:[{color:'#ffd28b',aimPreview:true,points:[{x:0,y:0,z:0},{x:1,y:1,z:0}]}],effects:[]};
 const before=JSON.stringify(scene),depthView=view(.7,.8);
 const off=buildYardGeometry(scene,{depthView,cargoEcho:false}),on=buildYardGeometry(scene,{depthView,cargoEcho:true});
 assert.equal(off.cargoEchoSegments,0);assert.equal(off.cargoOccluded.length,0);
 assert.equal(on.cargoEchoCargo,1);assert.ok(on.cargoEchoSegments>0);
 for(const k of ['solids','liquid','lines','aimOccluded'])assert.deepEqual(on[k],off[k]);
 assert.equal(JSON.stringify(scene),before);
});
test('lost, malformed, recovered and non-cargo emit nothing; bounded available count',()=>{
 const v=view(0,Math.PI/2);
 const invalid=[{...box,cargoStatus:'lost'},{...box,cargoStatus:'recovered'},{...box,cargoStatus:undefined},{...box,min:{...box.min,x:NaN}},{...box,max:{...box.max,x:1000}},{...box,material:'static'}];
 assert.deepEqual(buildCargoEchoes(invalid,v),{vertices:[],cargo:0,segments:0});
 assert.deepEqual(buildCargoEchoes([box],null),{vertices:[],cargo:0,segments:0});
 assert.equal(buildCargoEchoes(Array(30).fill(box),v).cargo,24);
});
