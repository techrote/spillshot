import test from 'node:test';
import assert from 'node:assert/strict';
import {createSluice,stepSluice,sluiceSummary,findSluiceShot,sluiceWater,SLUICE_TRENCH,SLUICE_DECK,SIZE} from '../src/sluice.js';
import {beginRecoveryShot,resolveRecoveryShot,canLaunch,recoveryColliders,POD_RADIUS} from '../src/salvage.js';
import {aimAt,trace,GRAVITY} from '../src/shot.js';
import {PACKED,SAND,AIR,newFluidGrid} from '../src/sim.js';
const MASS=26775,FOOT=8;
function play(g,id){
 const s=findSluiceShot(g,id);
 assert.ok(s,'real shot reaches '+id);
 const actual=trace(aimAt(s.aim,s.power,s.loft).velocity,{obstacles:recoveryColliders(g),ground:false});
 assert.equal(actual.impact.id,id);
 assert.ok(beginRecoveryShot(g));
 resolveRecoveryShot(g,actual.impact,{...s.velocity,y:s.velocity.y-GRAVITY*actual.flightTime});
 return actual;
}
const cellCount=(g,m)=>g.fluid.cells.reduce((n,c)=>n+(c===m),0);
function settle(g,dt=1/120){
 let i=0;while(!g.result&&!canLaunch(g)&&i++<Math.ceil(25/dt))stepSluice(g,dt);
 assert.ok(g.result||canLaunch(g),'physical yard reaches a terminal/launchable state');
 return i;
}
test('sealed native water is contained and exactly conserved, idle clay and cargo do not move',()=>{
 const g=createSluice(),initial=sluiceSummary(g),packed=g.fluid.cells.slice(),water=g.fluid.water.slice();
 assert.equal(initial.fluid.total,MASS);assert.equal(initial.fluid.escaped,0);assert.equal(initial.fluid.nearFoot,0);
 assert.equal(initial.fluid.contacts,2);assert.equal(initial.fluid.gateCells,15);assert.equal(cellCount(g,PACKED),FOOT);
 assert.ok(sluiceWater(g).length>0);
 for(let i=0;i<1200;i++)stepSluice(g,1/120);
 assert.deepEqual(sluiceSummary(g),initial);assert.deepEqual(g.fluid.cells,packed);assert.deepEqual(g.fluid.water,water);
});
test('real gate shot cuts only its 15 native cells; flow, wet erosion and bonded loss precede gravity recovery',()=>{
 const g=createSluice(),initialCells=g.fluid.cells.slice();
 play(g,'sluice-gate');
 let removed=0;for(let i=0;i<initialCells.length;i++)if(initialCells[i]!==g.fluid.cells[i]){
  assert.equal(g.fluid.cells[i],AIR);removed++;
 }
 assert.equal(removed,15);assert.equal(sluiceSummary(g).fluid.total,MASS);
 assert.equal(sluiceSummary(g).fluid.escaped,0);assert.equal(g.deck.angle,0);assert.equal(g.pods[0].status,'available');
 let escaped=false,wet=false,released=false;
 for(let i=0;i<2400&&!g.result;i++){
  stepSluice(g,1/120);const f=sluiceSummary(g).fluid;
  assert.equal(f.total,MASS);assert.equal(cellCount(g,PACKED)+cellCount(g,SAND),FOOT);
  if(f.escaped>0)escaped=true;if(f.nearFoot>48)wet=true;
  if(!g.deck.latch){assert.ok(escaped&&wet);assert.ok(f.eroded>0);assert.equal(f.contacts,0);released=true;}
  if(g.pods[0].status==='available')assert.equal(g.result,null);
 }
 const s=sluiceSummary(g);
 assert.ok(escaped&&wet&&released);assert.equal(s.fluid.eroded,2);assert.equal(s.fluid.slumped,6);
 assert.equal(s.fluid.gateCells,0);assert.ok(s.fluid.escaped>20000);
 assert.equal(s.deck.angle,SLUICE_DECK.maxAngle);
 assert.equal(s.pods[0].support,'trench');assert.equal(s.pods[0].y,SLUICE_TRENCH.floor+POD_RADIUS);
 assert.deepEqual(s.events.map(e=>e.type),['gate-breach','footing-release','recovered']);
 assert.deepEqual(s.result,{kind:'success',recovered:1,total:1,lost:0,shots:1,saved:2,score:150});
 const pristine=createSluice();assert.deepEqual(pristine.fluid.cells,initialCells);assert.equal(sluiceSummary(pristine).fluid.total,MASS);
 assert.equal(sluiceSummary(pristine).fluid.contacts,2);assert.equal(sluiceSummary(pristine).fluid.escaped,0);
});
test('matched empty-cistern negative: same real gate breach cannot erode support or move cargo',()=>{
 const g=createSluice();g.fluid.water.fill(0);
 const before={...g.pods[0]};play(g,'sluice-gate');
 for(let i=0;i<1200;i++)stepSluice(g,1/120);
 const s=sluiceSummary(g);assert.equal(s.fluid.gateCells,0);assert.equal(s.fluid.eroded,0);
 assert.equal(s.fluid.slumped,0);assert.equal(s.fluid.contacts,2);assert.ok(s.deck.latch);assert.deepEqual(s.pods[0],before);
 assert.equal(s.result,null);assert.ok(canLaunch(g));
});
test('actual direct nudge solves the same sealed yard; no gate movement or erosion',()=>{
 const g=createSluice();play(g,'sluice-cargo');settle(g);
 const s=sluiceSummary(g);assert.equal(s.result?.score,150);assert.equal(s.result?.kind,'success');
 assert.equal(s.fluid.escaped,0);assert.equal(s.fluid.total,MASS);assert.equal(s.fluid.eroded,0);
 assert.equal(s.fluid.contacts,2);assert.equal(s.fluid.gateCells,15);assert.equal(s.deck.angle,0);
 assert.deepEqual(s.events.map(e=>e.type),['nudge','recovered']);
});
test('ordinary 30/60 Hz frame stepping preserves both valid causal solutions',()=>{
 for(const dt of [1/30,1/60])for(const id of ['sluice-gate','sluice-cargo']){
  const g=createSluice();play(g,id);settle(g,dt);
  assert.equal(g.result?.kind,'success',id+' '+dt);
  assert.equal(g.result?.score,150);assert.equal(sluiceSummary(g).fluid.total,MASS);
 }
});
test('three empty trajectories fail the sluice contract and reset rebuilds all authored voxel planes',()=>{
 const g=createSluice(),pristine=createSluice();
 for(let i=0;i<3;i++){
  const v=aimAt({x:8,z:4},.18,15*Math.PI/180).velocity,shot=trace(v,{obstacles:recoveryColliders(g),ground:false});
  assert.ok(!shot.impact||shot.impact.id==='ground');
  assert.ok(beginRecoveryShot(g));resolveRecoveryShot(g,shot.impact,v);stepSluice(g,1/120);
 }
 assert.equal(g.result?.kind,'failed');assert.equal(g.result?.score,0);
 assert.equal(sluiceSummary(g).fluid.escaped,0);
 const reset=createSluice();assert.deepEqual(sluiceSummary(reset),sluiceSummary(pristine));
 assert.deepEqual(reset.fluid.cells,pristine.fluid.cells);assert.deepEqual(reset.fluid.water,pristine.fluid.water);
});
test('bounded donor grid uses exact-sized aligned planes, not the full quarry arrays',()=>{
 const g=createSluice();assert.deepEqual(g.fluid.dimensions,SIZE);assert.equal(g.fluid.cells.length,16384);
 assert.throws(()=>newFluidGrid([31,16,32],new Uint8Array(0),new Uint8Array(0)),/16-aligned/);
 assert.throws(()=>newFluidGrid([16,16,16],new Uint8Array(3),new Uint8Array(0)),/plane mismatch/);
});
