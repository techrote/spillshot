import test from 'node:test';
import assert from 'node:assert/strict';
import {stageFor} from '../src/campaign.js';
import {aimAt,trace,GRAVITY} from '../src/shot.js';
import {findRecoveryShot,recoveryColliders,beginRecoveryShot,resolveRecoveryShot,stepRecovery,recoveryMoving,recoverySummary} from '../src/salvage.js';
import {createRelay,observeRelay,relayLabel} from '../src/relay.js';

function fire(g,r,id){
 const seed=findRecoveryShot(g,id);assert.ok(seed,id);
 const v=aimAt(seed.aim,seed.power,seed.loft).velocity;
 const path=trace(v,{obstacles:recoveryColliders(g),ground:false});
 assert.equal(path.impact.id,id);assert.ok(beginRecoveryShot(g));
 const checked=r.checked;observeRelay(r,g);assert.equal(r.checked,checked);
 resolveRecoveryShot(g,path.impact,{...v,y:v.y-GRAVITY*path.flightTime}); observeRelay(r,g);
 let ticks=0;
 do {stepRecovery(g,1/120);observeRelay(r,g);ticks++;}while(recoveryMoving(g)&&ticks<2400);
 assert.ok(ticks<2400);const before=JSON.stringify(recoverySummary(g));observeRelay(r,g);
 assert.equal(JSON.stringify(recoverySummary(g)),before);
 return ticks;
}
for(const [id,order,reverse] of [
 ['split-chute',['chute-lock','chute-stop','chute-stop'],['chute-stop','chute-stop','chute-lock']],
 ['cascade-cradle',['cradle-upper','cradle-lower','cradle-teal'],['cradle-lower','cradle-upper','cradle-teal']]
]){
 test(id+' physical three-stage relay, reverse normal clear not awarded',()=>{
  const g=stageFor(id).create(),r=createRelay(id),initial=recoverySummary(g);
  for(let i=0;i<120;i++){stepRecovery(g,1/120);observeRelay(r,g);}
  assert.deepEqual(recoverySummary(g),initial);assert.equal(r.completed,0);
  const ticks=[];
  for(const [i,target] of order.entries()){
   ticks.push(fire(g,r,target));assert.equal(r.completed,i+1);assert.equal(r.state,i===2?'complete':'active');
  }
  assert.equal(g.result.kind,'success');assert.equal(g.result.score,200);assert.match(relayLabel(r),/complete/);
  console.log(id,'actual physical ticks:',ticks.join(','),'ordinary score',g.result.score);
  const alt=stageFor(id).create(),miss=createRelay(id);
  for(const target of reverse)fire(alt,miss,target);
  assert.deepEqual(alt.result,g.result);assert.equal(miss.completed,0);assert.equal(miss.state,'missed');
  assert.match(relayLabel(miss),/Ordinary salvage still counts/);assert.deepEqual(createRelay(id),{...r,completed:0,checked:0,state:'active'});
 });
}
test('ordinary stages have no optional relay; real missed shot cannot counterfeit progress',()=>{
 assert.equal(createRelay('salvage'),null);assert.equal(createRelay('tower'),null);
 const g=stageFor('split-chute').create(),r=createRelay('split-chute');
 assert.ok(beginRecoveryShot(g));resolveRecoveryShot(g,null,{x:0,y:0,z:0});stepRecovery(g,1/120);
 observeRelay(r,g);assert.equal(r.state,'missed');assert.equal(r.completed,0);
});


