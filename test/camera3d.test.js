import test from 'node:test';
import assert from 'node:assert/strict';
import {createCamera,cameraView,pickBox,HOME} from '../src/camera3d.js';
import {project,groundFromScreen,LAUNCHER,aimAt,trace} from '../src/shot.js';
import {getColliders,createDestruction,findDemonstration} from '../src/destruction.js';
import {sceneSnapshot} from '../src/scene3d.js';
const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);
test('home view matches original exact projection and pullback heading',()=>{
 const w=960,h=660,view=cameraView(HOME,w,h),p=project(LAUNCHER),scale=view.scale/36;
 near(view.project(LAUNCHER).x,w/2+p.x*scale);near(view.project(LAUNCHER).y,h*.55+p.y*scale);
 const old=groundFromScreen(-60,80),base=groundFromScreen(0,0),d=Math.hypot(old.x-base.x,old.z-base.z),n=view.heading(60,-80);
 near(n.x,(old.x-base.x)/d);near(n.z,(old.z-base.z)/d);
});
test('damped orbit is frame-rate independent, full azimuth, arm freezes displayed pose',()=>{
 const a=createCamera(),b=createCamera();for(const c of [a,b]){c.orbit(900,75);c.zoom(200);c.lift(30);}
 for(let i=0;i<30;i++)a.step(1/30);for(let i=0;i<120;i++)b.step(1/120);
 near(a.display.theta,b.display.theta);near(a.display.phi,b.display.phi);near(a.display.radius,b.display.radius);near(a.display.pivot.y,b.display.pivot.y);
 assert.ok(a.target.theta< -2*Math.PI);
 a.freeze();const p=a.display;a.orbit(30,60);a.zoom(-200);a.lift(60);a.focus({x:3,y:4,z:5});a.step(1);assert.deepEqual(a.display,p);
 a.thaw();a.orbit(0,500);a.step(5);assert.equal(cameraView(a.display,960,660).heading(20,30),null);
 a.home();a.step(5);assert.ok(cameraView(a.display,960,660).heading(20,30));
});
test('four quadrant inverse aim preserves real first swept rear hit and depth-based picking',()=>{
 const world=createDestruction(),colliders=getColliders(world),sol=findDemonstration(world,'rear'),velocity=aimAt(sol.aim,sol.power,sol.loft).velocity;
 assert.ok(sol);
 for(let i=0;i<4;i++){
  const view=cameraView({...HOME,theta:HOME.theta+i*Math.PI/2},960,660);
  const a=view.project(LAUNCHER),b=view.project({x:LAUNCHER.x+velocity.x,y:LAUNCHER.y,z:LAUNCHER.z+velocity.z}),n=view.heading(a.x-b.x,a.y-b.y);
  const result=trace(aimAt({x:LAUNCHER.x+n.x,z:LAUNCHER.z+n.z},sol.power,sol.loft).velocity,{obstacles:colliders});
  assert.equal(result.impact.id,'rear');
  const testBox={id:'test',min:{x:-1,y:0,z:-1},max:{x:1,y:2,z:1}},p=view.project({x:0,y:1,z:0});
  assert.equal(pickBox(view,p.x,p.y,[testBox]).id,'test');
 }
 const scene=sceneSnapshot({world,colliders});assert.equal(scene.version,1);
 assert.ok(scene.solids.find(b=>b.id==='rear'));scene.colliders[0].min.x=999;assert.notEqual(colliders[0].min.x,999);
});
