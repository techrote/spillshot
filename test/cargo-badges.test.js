import test from 'node:test';
import assert from 'node:assert/strict';
import {buildYardGeometry,STRIDE} from '../src/yard-geometry.js';
import {sceneSnapshot} from '../src/scene3d.js';
import {createRecovery,findRecoveryShot,beginRecoveryShot,resolveRecoveryShot,stepRecovery,recoverySummary,recoveryColliders} from '../src/salvage.js';
import {GRAVITY} from '../src/shot.js';
const snap=g=>sceneSnapshot({world:g.world,recovery:g,colliders:recoveryColliders(g)});
const geom=(scene,cargoBadges=true)=>buildYardGeometry(scene,{cargoBadges,outlines:false,impacts:false});
const marks=scene=>{
 const off=geom(scene,false),on=geom(scene);
 assert.deepEqual(on.solids.slice(0,off.solids.length),off.solids);
 assert.deepEqual(on.liquid,off.liquid);assert.deepEqual(on.lines,off.lines);
 return on.solids.slice(off.solids.length);
};
function launch(g,id){
 const sol=findRecoveryShot(g,id);
 assert.equal(sol.path.impact.id,id);assert.ok(beginRecoveryShot(g));
 resolveRecoveryShot(g,sol.path.impact,{...sol.velocity,y:sol.velocity.y-GRAVITY*sol.path.flightTime});
}
test('actual recovery changes diamond into settled tick only after recovery, preserves state and resets',()=>{
 const g=createRecovery(),initial=snap(g),pod=initial.solids.find(b=>b.id==='cargo-direct');
 assert.equal(pod.cargoStatus,'available');assert.equal(geom(initial).cargoBadgeFaces,10);
 assert.equal(marks({solids:[pod],lines:[]}).length,5*5*6*STRIDE);
 launch(g,'cargo-direct');
 assert.equal(snap(g).solids.find(b=>b.id===pod.id).cargoStatus,'available');
 for(let i=0;i<2400&&g.pods[0].status==='available';i++)stepRecovery(g,1/120);
 assert.equal(g.pods[0].status,'recovered');
 const scene=snap(g),done=scene.solids.find(b=>b.id===pod.id),before=recoverySummary(g);
 assert.equal(done.cargoStatus,'recovered');assert.equal(done.material,'recovered');
 assert.equal(marks({solids:[done],lines:[]}).length,5*3*6*STRIDE);
 assert.deepEqual(recoverySummary(g),before);assert.equal(geom(scene,false).cargoBadgeFaces,0);
 assert.deepEqual(geom(snap(createRecovery())).solids,geom(initial).solids);
});
test('actual lost cargo is absent and cannot display a recovery badge',()=>{
 const g=createRecovery();launch(g,'cargo-deck');
 for(let i=0;i<2400&&g.pods[1].status==='available';i++)stepRecovery(g,1/120);
 const lost=g.pods.find(p=>p.status==='lost');assert.ok(lost);
 const s=snap(g);assert.ok(!s.solids.some(b=>b.id===lost.id));
 assert.equal(geom(s).cargoBadgeFaces,5);
});
test('cargo glyph follows its five live faces, no unsupported material/state badges',()=>{
 const box={min:{x:1,y:2,z:3},max:{x:2,y:3,z:4},material:'amber',color:'#e18b40',cargoStatus:'available'};
 const s={solids:[box],lines:[]},a=marks(s);
 for(let i=0;i<a.length;i+=STRIDE){
  const [x,y,z]=a.slice(i,i+3);
  const plane=[y-3,1-x,x-2,3-z,z-4].filter(v=>Math.abs(v-.0015)<1e-5||Math.abs(v-.003)<1e-5);
  assert.equal(plane.length,1);
 }
 const b=marks({solids:[{...box,min:{x:3,y:2,z:3},max:{x:4,y:3,z:4}}],lines:[]});
 for(let i=0;i<a.length;i+=STRIDE){
  assert.ok(Math.abs(b[i]-a[i]-2)<1e-6);
  for(let j=1;j<STRIDE;j++)assert.equal(b[i+j],a[i+j]);
 }
 for(const candidate of [{...box,cargoStatus:'lost'},{...box,cargoStatus:undefined},{...box,material:'steel'},{...box,material:'water'},{...box,max:{...box.max,y:box.min.y}}]){
  assert.equal(geom({solids:[candidate],lines:[]}).cargoBadgeFaces,0);
 }
});
