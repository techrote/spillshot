import test from 'node:test';
import assert from 'node:assert/strict';
import {stageFor} from '../src/campaign.js';
import {aimAt,trace,GRAVITY} from '../src/shot.js';
import {findRecoveryShot,recoveryColliders,beginRecoveryShot,resolveRecoveryShot,stepRecovery,recoveryMoving,recoverySummary,canLaunch,POD_RADIUS} from '../src/salvage.js';
import {createRelay,observeRelay,relayLabel} from '../src/relay.js';
const stage=stageFor('double-dispatch');
const rails=g=>['dispatch-divider','dispatch-west','dispatch-east'].map(id=>({...g.world.parts.get(id)}));
function settle(g,r){
 let ticks=0;do{stepRecovery(g,1/120);observeRelay(r,g);ticks++;}while(recoveryMoving(g)&&ticks<2400);
 assert.ok(ticks<2400);assert.ok(canLaunch(g)||g.result);
 const before=JSON.stringify(recoverySummary(g));observeRelay(r,g);assert.equal(JSON.stringify(recoverySummary(g)),before);
 return ticks;
}
function fire(g,r,id){
 const s=findRecoveryShot(g,id);assert.ok(s,id);const v=aimAt(s.aim,s.power,s.loft).velocity,path=trace(v,{obstacles:recoveryColliders(g),ground:false});
 assert.equal(path.impact.id,id);assert.ok(beginRecoveryShot(g));const checked=r.checked;
 observeRelay(r,g);assert.equal(r.checked,checked);
 resolveRecoveryShot(g,path.impact,{...v,y:v.y-GRAVITY*path.flightTime});
 if(g.pods.some(p=>p.id===id)){assert.equal(g.pods.find(p=>p.id===id).status,'available');assert.equal(canLaunch(g),false);}
 observeRelay(r,g);return settle(g,r);
}
for(const order of [['dispatch-amber','dispatch-teal'],['dispatch-teal','dispatch-amber']])test('Double Dispatch real independent transfers in order '+order.join(', '),()=>{
 const g=stage.create(),r=createRelay(stage.id),initial=recoverySummary(g),structure=rails(g);
 for(let n=0;n<120;n++){stepRecovery(g,1/120);observeRelay(r,g);}
 assert.deepEqual(recoverySummary(g),initial);assert.equal(r.completed,0);assert.match(relayLabel(r),/Step 1\/2/);
 const ticks=[fire(g,r,order[0])],first=g.pods.find(p=>p.id===order[0]),second=g.pods.find(p=>p.id===order[1]);
 assert.equal(first.status,'recovered');assert.equal(first.support,'trench');assert.equal(first.y,stage.definition.trench.floor+POD_RADIUS);
 assert.deepEqual(second,initial.pods.find(p=>p.id===order[1]));assert.equal(r.completed,1);assert.equal(r.state,'active');assert.match(relayLabel(r),/Step 2\/2/);
 ticks.push(fire(g,r,order[1]));assert.equal(r.completed,2);assert.equal(r.state,'complete');assert.match(relayLabel(r),/all two physical stages/);
 assert.deepEqual(g.result,{kind:'success',recovered:2,total:2,lost:0,shots:2,saved:1,score:225});assert.deepEqual(rails(g),structure);
 assert.deepEqual(g.events.filter(e=>e.type==='recovered').map(e=>e.id),order);assert.deepEqual(g.events.filter(e=>e.type==='nudge').map(e=>e.id),order);
 assert.ok(g.pods.every(p=>Math.abs(p.x)>1.5&&p.y===stage.definition.trench.floor+POD_RADIUS&&p.support==='trench'));
 assert.deepEqual(recoverySummary(stage.create()),initial);
 console.log(JSON.stringify({order,ticks,result:g.result,positions:g.pods.map(p=>[p.id,p.x,p.y,p.z]),relay:r.state}));
});
test('actual missed action or guide contact refuses optional clean dispatch but ordinary two-pod recovery still counts',()=>{
 for(const bad of ['miss','dispatch-divider']){
  const g=stage.create(),r=createRelay(stage.id);
  if(bad==='miss'){assert.ok(beginRecoveryShot(g));resolveRecoveryShot(g,null,{x:0,y:0,z:0});settle(g,r);}
  else{fire(g,r,bad);assert.ok(g.world.parts.get(bad).hp<4&&!g.world.parts.get(bad).broken);}
  assert.equal(r.state,'missed');assert.equal(r.completed,0);assert.match(relayLabel(r),/Ordinary salvage still counts/);
  assert.equal(g.pods.every(p=>p.status==='available'),true);
  fire(g,r,'dispatch-teal');fire(g,r,'dispatch-amber');
  assert.equal(g.result.kind,'success');assert.equal(g.result.score,200);assert.equal(g.result.shots,3);
  assert.equal(r.state,'missed');assert.equal(r.completed,0);
 }
});

test('shared 3D scene snapshot copies real guide rails and cargo status without altering the toy yard',async()=>{
 const {sceneSnapshot}=await import('../src/scene3d.js');
 const g=stage.create(),r=createRelay(stage.id),structure=rails(g);
 const snapshot=()=>sceneSnapshot({world:g.world,recovery:g,custom:stage.definition,sluice:false,colliders:recoveryColliders(g)});
 const before=recoverySummary(g),initial=snapshot();
 assert.deepEqual(recoverySummary(g),before);
 const guides=initial.solids.filter(x=>x.id.startsWith('dispatch-')&&!x.cargoStatus);
 assert.equal(guides.length,3);assert.ok(guides.every(x=>x.material==='steel'&&x.damage===4&&x.dents===0));
 const pods=initial.solids.filter(x=>x.cargoStatus);
 assert.deepEqual(pods.map(x=>[x.id,x.material,x.cargoStatus]),[['dispatch-amber','amber','available'],['dispatch-teal','teal','available']]);
 fire(g,r,'dispatch-amber');const moved=snapshot();
 assert.deepEqual(moved.solids.filter(x=>x.cargoStatus).map(x=>[x.id,x.material,x.cargoStatus]),[['dispatch-amber','recovered','recovered'],['dispatch-teal','teal','available']]);
 assert.deepEqual(moved.solids.find(x=>x.id==='dispatch-teal'),pods[1]);
 assert.deepEqual(rails(g),structure);
 assert.notEqual(moved.solids.find(x=>x.id==='dispatch-amber').min.y,pods[0].min.y);
});
