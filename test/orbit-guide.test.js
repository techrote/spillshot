import test from 'node:test';
import assert from 'node:assert/strict';
import {createCamera,cameraView,HOME} from '../src/camera3d.js';
import {orbitGuide} from '../src/orbit-guide.js';
const near=(a,b,e=.011)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
test('guide axes match the exact displayed orthographic projection',()=>{
 for(const theta of [0,.8,1.5,3.1,4.5])for(const phi of [.035,.7,Math.PI/2,2.5,Math.PI-.035]){
  const p={...HOME,theta,phi,pivot:{x:2,y:1,z:-3},radius:2};
  const view=cameraView(p,900,640),guide=orbitGuide(view);
  const center=view.project({x:0,y:0,z:0});
  for(const a of guide.axes){
   const pos={x:0,y:0,z:0};pos[a.id]=1;const q=view.project(pos);
   near(a.x,42+25*(q.x-center.x)/view.scale);
   near(a.y,38+25*(q.y-center.y)/view.scale);
   assert.equal(a.away,view.forward[a.id]>.05);
   assert.ok([a.x,a.y,a.lx,a.ly].every(Number.isFinite));
  }
  assert.equal(guide.mode,view.heading(1,1)?'ready':'unsafe');
 }
});
test('frozen aiming cue does not change projection or camera data',()=>{
 const cam=createCamera(),pose=cam.display,view=cameraView(pose,800,600);
 const normal=orbitGuide(view);cam.freeze();const locked=orbitGuide(view,cam.frozen);
 assert.equal(locked.mode,'locked');assert.deepEqual(locked.axes,normal.axes);
 cam.thaw();assert.deepEqual(cam.display,pose);assert.equal(orbitGuide(view,cam.frozen).mode,'ready');
});
test('projection stays independent of pan and zoom, and edge axis is hidden',()=>{
 const p={...HOME,theta:0,phi:.035},a=orbitGuide(cameraView(p,800,600));
 const b=orbitGuide(cameraView({...p,radius:3,pivot:{x:3,y:4,z:-2}},350,270));
 assert.deepEqual(a,b);assert.ok(a.axes.find(x=>x.id==='y').edge);
 assert.equal(a.elevation,88);
});

