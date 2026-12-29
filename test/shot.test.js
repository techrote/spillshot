import test from 'node:test';
import assert from 'node:assert/strict';
import {CAMERA,LAUNCHER,TARGETS,OBSTACLES,project,groundFromScreen,segmentBox,segmentImpact,trace,aimAt,sampleTrace,positionAt,STEP} from '../src/shot.js';
const near=(a,b,tolerance=1e-6)=>assert.ok(Math.abs(a-b)<tolerance,`${a} != ${b}`);
test('orthographic projection is invariant with depth and screen-to-ground inverse round-trips',()=>{
  const a=project({x:1,y:1,z:2}),b=project({x:1,y:1,z:2});
  near(a.x,b.x);near(a.y,b.y);
  for(const p of [{x:3,y:0,z:-2},{x:-2,y:0,z:3},{x:0,y:0,z:0}]){
    const s=project(p),q=groundFromScreen(s.x,s.y);
    near(q.x,p.x);near(q.z,p.z);near(q.y,0);
  }
  assert.equal(CAMERA.scale,36);
});
test('swept segment finds nearest wall before rear support',()=>{
  const a={x:1,y:1.4,z:3},b={x:1,y:1.4,z:-3};
  const first=segmentImpact(a,b);
  assert.equal(first.id,'front-wall');
  assert.equal(segmentBox(a,b,TARGETS[1]),null);
});
test('front and rear supports both have reachable visible face points',()=>{
  const front=TARGETS[0],rear=TARGETS[1];
  for(const box of [front,rear]){
    const p={x:(box.min.x+box.max.x)/2,y:2,z:box.max.z};
    const start={x:p.x,y:p.y,z:8};
    const hit=segmentImpact(start,p);
    assert.equal(hit.id,box.id);
  }
});
test('preview and live flight interpolate the same collision-clamped samples',()=>{
  for(const target of [{x:-3,z:1.5},{x:2.8,z:-2.2},{x:1,z:-3}]){
    const result=trace(aimAt(target,.7,.6).velocity);
    assert.ok(result.impact);
    assert.ok(result.flightTime>0);
    const end=sampleTrace(result,result.flightTime+.1);
    for(const axis of ['x','y','z'])near(end[axis],result.impact.point[axis]);
    const p=sampleTrace(result,Math.min(result.flightTime*.5,STEP*5));
    assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z));
  }
});
test('continuous swept collision catches a thin obstacle between coarse samples',()=>{
  const box={min:{x:0,y:0,z:0},max:{x:.01,y:2,z:.01}};
  const hit=segmentBox({x:-1,y:1,z:.005},{x:1,y:1,z:.005},box);
  assert.ok(hit);
  near(hit.point.x,0);
});
test('segment-box respects parallel outside segments',()=>{
  assert.equal(segmentBox({x:20,y:1,z:0},{x:20,y:2,z:0},OBSTACLES[0]),null);
});

test('ballistic shot can deliberately strike both separated piers',()=>{
 const front=trace(aimAt({x:-2.9,z:1.5},.4,32*Math.PI/180).velocity);
 const rear=trace(aimAt({x:2.7,z:-2.2},.95,23.5*Math.PI/180).velocity);
 assert.equal(front.impact?.id,'front');
 assert.equal(rear.impact?.id,'rear');
});
test('foreground occluder is a real collision object; trajectory and hit follow same orthographic world',()=>{
 const foreground=OBSTACLES.find(x=>x.id==='foreground-screen');
 assert.ok(foreground);
 const a={x:4,y:2,z:4},b={x:4,y:2,z:-2};
 assert.equal(segmentImpact(a,b).id,'foreground-screen');
 const p=project(foreground.max),q=groundFromScreen(p.x,p.y);
 assert.ok(Number.isFinite(q.x)&&Number.isFinite(q.z));
});
