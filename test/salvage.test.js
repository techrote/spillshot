import test from 'node:test';
import assert from 'node:assert/strict';
import {aimAt,trace,GRAVITY} from '../src/shot.js';
import {createRecovery,findRecoveryShot,beginRecoveryShot,resolveRecoveryShot,stepRecovery,recoverySummary,canLaunch,recoveryColliders,DECK,TRENCH,POD_RADIUS,SHOT_LIMIT} from '../src/salvage.js';
const tick=1/120;
function settle(g){
 let n=0;
 while(!canLaunch(g)&&!g.result&&n++<2400)stepRecovery(g,tick);
 assert.ok(canLaunch(g)||g.result,'finite settle or result');
 return n;
}
function realShot(g,id){
 const sol=findRecoveryShot(g,id);assert.ok(sol,'reachable '+id);
 const predicted=trace(aimAt(sol.aim,sol.power,sol.loft).velocity,{obstacles:recoveryColliders(g),ground:false});
 assert.equal(predicted.impact.id,id);
 assert.ok(beginRecoveryShot(g));assert.equal(beginRecoveryShot(g),false,'no duplicate launch');
 assert.equal(g.inFlight,true);
 resolveRecoveryShot(g,predicted.impact,{...sol.velocity,y:sol.velocity.y-GRAVITY*predicted.flightTime});
 assert.equal(resolveRecoveryShot(g,predicted.impact,sol.velocity),null,'no duplicate impact');
 return predicted;
}
function miss(g){
 const v=aimAt({x:8,z:4},.18,15*Math.PI/180).velocity;
 const path=trace(v,{obstacles:recoveryColliders(g),ground:false});
 assert.ok(!path.impact||['ground','trench-floor'].includes(path.impact.id),'actual empty trajectory');
 assert.ok(beginRecoveryShot(g));resolveRecoveryShot(g,path.impact,v);stepRecovery(g,tick);
}

test('idle deck and two cargo bodies stay unchanged; no score or phantom shots',()=>{
 const g=createRecovery(),before=recoverySummary(g);
 for(let i=0;i<480;i++)stepRecovery(g,tick);
 assert.deepEqual(recoverySummary(g),before);
 assert.equal(canLaunch(g),true);
});
test('real direct impulse causes settled collection, not immediate score, and never counts twice',()=>{
 const g=createRecovery();
 realShot(g,'cargo-direct');
 assert.equal(g.pods[0].status,'available');
 assert.equal(canLaunch(g),false);
 let entered=false,steps=0;
 while(g.pods[0].status==='available'&&steps++<2400){
  stepRecovery(g,tick);
  if(g.pods[0].support==='trench'&&g.pods[0].dwell<.27){entered=true;assert.equal(recoverySummary(g).recovered,0);}
 }
 assert.ok(entered);assert.equal(g.pods[0].status,'recovered');
 assert.equal(g.pods[0].y,TRENCH.floor+POD_RADIUS);
 assert.equal(g.pods[0].vx,0);assert.equal(g.pods[0].vz,0);
 assert.equal(g.deck.angle,0);assert.equal(g.pods[1].status,'available');
 for(let i=0;i<480;i++)stepRecovery(g,tick);
 assert.equal(g.events.filter(e=>e.type==='recovered'&&e.id==='cargo-direct').length,1);
 assert.equal(g.shots,1);
});
test('real latch strike lowers hinged surface and rolls untouched cargo into trench',()=>{
 const g=createRecovery();realShot(g,'cargo-latch');
 assert.equal(g.deck.latch,false);assert.equal(g.deck.angle,0);
 assert.equal(recoverySummary(g).recovered,0);
 let sampledAngle=0,lastZ=g.pods[1].z;
 for(let i=0;i<200;i++){stepRecovery(g,tick);sampledAngle=Math.max(sampledAngle,g.deck.angle);}
 assert.ok(sampledAngle>0&&sampledAngle<=DECK.maxAngle);
 assert.ok(g.pods[1].z<lastZ);
 settle(g);
 assert.equal(g.pods[1].status,'recovered');assert.equal(g.pods[0].status,'available');
 assert.equal(g.events.filter(e=>e.type==='nudge').length,0,'cargo was not directly hit');
 assert.equal(g.deck.angle,DECK.maxAngle);
});
test('two physical solutions in sequence yield exact result and one saved shot, retry is a pristine state',()=>{
 const g=createRecovery(),fresh=recoverySummary(createRecovery());
 realShot(g,'cargo-direct');settle(g);
 realShot(g,'cargo-latch');settle(g);
 assert.deepEqual(g.result,{kind:'success',recovered:2,total:2,lost:0,shots:2,saved:1,score:225});
 assert.equal(beginRecoveryShot(g),false);
 const won=recoverySummary(g);for(let i=0;i<480;i++)stepRecovery(g,tick);
 assert.deepEqual(recoverySummary(g),won);assert.deepEqual(recoverySummary(createRecovery()),fresh);
});
test('three actual misses consume the whole budget and produce a stable failed result',()=>{
 const g=createRecovery();for(let i=0;i<SHOT_LIMIT;i++){miss(g);assert.equal(g.shots,i+1);}
 assert.deepEqual(g.result,{kind:'failed',recovered:0,total:2,lost:0,shots:3,saved:0,score:0});
 assert.equal(beginRecoveryShot(g),false);assert.equal(recoverySummary(createRecovery()).remaining,3);
});
test('miss then actual two-shot recovery pays no saved-shot bonus',()=>{
 const g=createRecovery();miss(g);
 realShot(g,'cargo-direct');settle(g);realShot(g,'cargo-latch');settle(g);
 assert.deepEqual(g.result,{kind:'success',recovered:2,total:2,lost:0,shots:3,saved:0,score:200});
});
test('cosmetic fragments do not block next shot',()=>{
 const g=createRecovery();g.world.debris.push({age:1,x:0,y:1,z:1,vx:1,vy:1,vz:1,size:.1});
 assert.equal(canLaunch(g),true);assert.ok(beginRecoveryShot(g));
});
test('below-grade trench is not a phantom flat ground collision',()=>{
 const g=createRecovery();
 let found=false;
 for(let n=36;n<=100;n+=2){
  const v=aimAt({x:0,z:-1},n/100,72*Math.PI/180).velocity;
  const p=trace(v,{obstacles:recoveryColliders(g),ground:false});
  if(p.impact?.id==='trench-floor'){assert.ok(p.impact.point.y<-.6);found=true;break;}
 }
 assert.ok(found,'real trajectory enters below-grade floor');
});
test('a real bad direct nudge off the deck loses the physical pod and ends the impossible contract',()=>{
 const g=createRecovery();realShot(g,'cargo-deck');settle(g);
 assert.equal(g.pods[1].status,'lost');
 assert.ok(g.pods[1].x<-7-POD_RADIUS);
 assert.deepEqual(g.result,{kind:'failed',recovered:0,total:2,lost:1,shots:1,saved:0,score:0});
 assert.equal(beginRecoveryShot(g),false);
 assert.equal(recoverySummary(createRecovery()).lost,0);
});
