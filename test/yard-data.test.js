import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DRY_YARDS,validateYard,createAuthoredYard} from '../src/yard-data.js';
import {STAGES} from '../src/campaign.js';
import {GRAVITY,aimAt,trace} from '../src/shot.js';
import {findRecoveryShot,beginRecoveryShot,resolveRecoveryShot,stepRecovery,recoverySummary,recoveryColliders,canLaunch,POD_RADIUS} from '../src/salvage.js';
const shot=(g,id)=>{
 const s=findRecoveryShot(g,id);assert.ok(s);
 const p=trace(aimAt(s.aim,s.power,s.loft).velocity,{obstacles:recoveryColliders(g),ground:false});
 assert.equal(p.impact.id,id);assert.ok(beginRecoveryShot(g));
 resolveRecoveryShot(g,p.impact,{...s.velocity,y:s.velocity.y-GRAVITY*p.flightTime});
 return p;
};
const settle=g=>{for(let n=0;n<2400&&!canLaunch(g)&&!g.result;n++)stepRecovery(g,1/120);assert.ok(canLaunch(g)||g.result);};
test('authored JSON and actual picker share stable ids; factories isolate source data',async()=>{
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 const picker=html.match(/<select id="level-picker">([\s\S]*?)<\/select>/)?.[1];
 assert.ok(picker,"actual campaign picker exists");
 assert.deepEqual([...picker.matchAll(/<option value="([^"]+)"/g)].map(m=>m[1]),[...STAGES.map(s=>s.id),'practice']);
 for(const d of DRY_YARDS){assert.equal(validateYard(d),d);const g=createAuthoredYard(d),h=createAuthoredYard(d);g.pods[0].x=99;assert.notEqual(h.pods[0].x,99);assert.notEqual(d.cargo[0].x,99);}
});
test('validation rejects bad bounds, geometry, duplicate ids, missing links and unsupported cargo',()=>{
 const bad=[d=>d.trench.floor=0,d=>d.solids[0].max.x=NaN,d=>d.solids[1].id=d.solids[0].id,d=>d.locks[0]='missing',d=>d.cargo[0].x=6,d=>d.hints[0]='unknown',d=>d.deck.maxAngle=1.5];
 for(const mutate of bad){const d=structuredClone(DRY_YARDS[0]);mutate(d);assert.throws(()=>validateYard(d),/Yard:/);}
 const g=structuredClone(DRY_YARDS[1]);g.cargo[0].y+=.1;assert.throws(()=>validateYard(g),/unsupported shelf cargo/);
});
test('Twin Lock remains unchanged after first actual fracture and then both pods roll by gravity',()=>{
 for(const order of [['lock-west','lock-east'],['lock-east','lock-west']]){
  const g=createAuthoredYard(DRY_YARDS[0]),initial=recoverySummary(g);
  for(let i=0;i<240;i++)stepRecovery(g,1/120);assert.deepEqual(recoverySummary(g),initial);
  shot(g,order[0]);settle(g);assert.equal(g.world.parts.get(order[0]).broken,true);assert.equal(g.world.parts.get(order[1]).broken,false);assert.equal(g.deck.latch,true);assert.equal(g.deck.angle,0);assert.equal(g.pods.every(p=>p.status==='available'),true);
  shot(g,order[1]);assert.equal(g.deck.latch,false);assert.equal(g.pods.every(p=>p.status==='available'),true);assert.ok(!canLaunch(g));settle(g);
  assert.equal(g.result.score,225);assert.equal(g.result.recovered,2);assert.equal(g.events.some(e=>e.type==='nudge'),false);assert.equal(g.deck.angle,DRY_YARDS[0].deck.maxAngle);
 }
});
test('Drop Gantry independent shelf destruction, intact distant cargo, actual depth and no nudges',()=>{
 const g=createAuthoredYard(DRY_YARDS[1]),initial=recoverySummary(g);
 for(let i=0;i<240;i++)stepRecovery(g,1/120);assert.deepEqual(recoverySummary(g),initial);
 const heights=g.pods.map(p=>p.y);
 shot(g,'gantry-west');assert.equal(g.pods[0].y,heights[0]);assert.equal(g.pods[0].status,'available');assert.equal(canLaunch(g),false);
 // The former support is invalidated by the actual fracture; gravity acts on the next step.
 for(let i=0;i<600&&!g.result&&g.pods[0].status!=='recovered';i++)stepRecovery(g,1/120);
 assert.equal(g.pods[0].y,DRY_YARDS[1].trench.floor+POD_RADIUS);assert.equal(g.pods[0].status,'recovered');
 assert.equal(g.pods[1].y,heights[1]);assert.equal(g.pods[1].status,'available');
 shot(g,'gantry-east');settle(g);assert.equal(g.result.score,225);assert.equal(g.events.some(e=>e.type==='nudge'),false);assert.ok(g.world.parts.get('gantry-crown').hp===4);
});
test('budget failures: three solid or empty shots never score phantom recovery',()=>{
 for(const d of DRY_YARDS){const g=createAuthoredYard(d);for(let i=0;i<3;i++){assert.ok(beginRecoveryShot(g));resolveRecoveryShot(g,null,{x:0,y:0,z:0});stepRecovery(g,1/120);}
 assert.equal(g.result.kind,'failed');assert.equal(g.result.score,0);assert.equal(g.pods.every(p=>p.status==='available'),true);}
});

test('Baffle Run needs two actual screen impacts before an ordinary ground-level cargo transfer',()=>{
 const d=DRY_YARDS[2],g=createAuthoredYard(d),initial=recoverySummary(g),target=d.aimHints['baffle-amber'];
 const trajectory=()=>trace(aimAt({x:target[0],z:target[1]},target[2],target[3]*Math.PI/180).velocity,{obstacles:recoveryColliders(g),ground:false});
 for(let i=0;i<240;i++)stepRecovery(g,1/120);assert.deepEqual(recoverySummary(g),initial);
 assert.equal(trajectory().impact.id,'baffle-screen');
 shot(g,'baffle-screen');settle(g);assert.equal(g.world.parts.get('baffle-screen').hp,1);assert.equal(trajectory().impact.id,'baffle-screen');assert.deepEqual(g.pods,initial.pods);
 shot(g,'baffle-screen');settle(g);assert.equal(g.world.parts.get('baffle-screen').broken,true);assert.equal(trajectory().impact.id,'baffle-amber');assert.deepEqual(g.pods,initial.pods);
 shot(g,'baffle-amber');settle(g);assert.equal(g.result.score,100);assert.equal(g.result.kind,'success');assert.equal(g.result.shots,3);assert.equal(g.pods[0].y,d.trench.floor+POD_RADIUS);
 assert.deepEqual(g.events.filter(e=>e.type==='nudge').map(e=>e.id),['baffle-amber']);
 assert.equal(g.world.parts.get('baffle-back').hp,4);
 const negative=createAuthoredYard(d);shot(negative,'baffle-screen');settle(negative);
 for(let i=0;i<2;i++){assert.ok(beginRecoveryShot(negative));resolveRecoveryShot(negative,null,{x:0,y:0,z:0});stepRecovery(negative,1/120);}
 assert.equal(negative.result.kind,'failed');assert.equal(negative.result.recovered,0);assert.equal(negative.world.parts.get('baffle-screen').hp,1);
});

test('Cascade Cradle physically catches the first drop, requires the second shelf to recover, then independent apron transfer',()=>{
 const d=DRY_YARDS[3],g=createAuthoredYard(d),initial=recoverySummary(g);
 for(let n=0;n<240;n++)stepRecovery(g,1/120);assert.deepEqual(recoverySummary(g),initial);
 shot(g,'cradle-upper');assert.equal(g.pods[0].support,null);assert.equal(g.pods[0].y,initial.pods[0].y);assert.equal(canLaunch(g),false);settle(g);
 assert.equal(g.world.parts.get('cradle-upper').broken,true);assert.equal(g.world.parts.get('cradle-lower').broken,false);
 assert.equal(g.pods[0].support,'solid');assert.equal(g.pods[0].y,.96+POD_RADIUS);assert.equal(g.pods[0].status,'available');assert.equal(g.pods[0].dwell,0);
 assert.deepEqual(g.pods[1],initial.pods[1]);
 // Intermediary contact is real, not a delayed scripted release.
 for(let n=0;n<240;n++)stepRecovery(g,1/120);
 assert.equal(g.pods[0].y,.96+POD_RADIUS);assert.equal(g.result,null);
 shot(g,'cradle-lower');settle(g);assert.equal(g.pods[0].status,'recovered');assert.equal(g.pods[0].y,d.trench.floor+POD_RADIUS);
 assert.deepEqual(g.pods[1],initial.pods[1]);shot(g,'cradle-teal');settle(g);
 assert.equal(g.result.kind,'success');assert.equal(g.result.score,200);assert.equal(g.result.shots,3);
 assert.deepEqual(g.events.filter(e=>e.type==='nudge').map(e=>e.id),['cradle-teal']);
 // Alternate order must keep the high pod supported until the top shelf is actually removed.
 const reverse=createAuthoredYard(d);shot(reverse,'cradle-lower');settle(reverse);
 assert.deepEqual(reverse.pods,initial.pods);shot(reverse,'cradle-upper');settle(reverse);assert.equal(reverse.pods[0].status,'recovered');
 shot(reverse,'cradle-teal');settle(reverse);assert.equal(reverse.result.score,200);
 const failed=createAuthoredYard(d);shot(failed,'cradle-upper');settle(failed);shot(failed,'cradle-teal');settle(failed);
 assert.ok(beginRecoveryShot(failed));resolveRecoveryShot(failed,null,{x:0,y:0,z:0});stepRecovery(failed,1/120);
 assert.equal(failed.result.kind,'failed');assert.equal(failed.result.recovered,1);assert.equal(failed.pods[0].support,'solid');assert.equal(failed.world.parts.get('cradle-lower').broken,false);
});

test('Split Chute stop catches rolling cargo, holds through one dent, then releases through physical fracture',()=>{
 const d=DRY_YARDS[4],g=createAuthoredYard(d),initial=recoverySummary(g);
 for(let n=0;n<240;n++)stepRecovery(g,1/120);assert.deepEqual(recoverySummary(g),initial);
 shot(g,'chute-lock');settle(g);
 assert.equal(g.pods[1].status,'recovered');assert.equal(g.pods[0].status,'available');
 assert.equal(g.pods[0].support,'deck');assert.ok(Math.abs(g.pods[0].z-1.52)<1e-8);
 assert.equal(g.pods[0].vz,0);assert.equal(g.deck.angle,d.deck.maxAngle);
 const trapped={...g.pods[0]};
 for(let n=0;n<240;n++)stepRecovery(g,1/120);assert.deepEqual(g.pods[0],trapped);
 shot(g,'chute-stop');settle(g);assert.equal(g.world.parts.get('chute-stop').hp,1);
 assert.deepEqual(g.pods[0],trapped);
 shot(g,'chute-stop');settle(g);assert.equal(g.result.kind,'success');assert.equal(g.result.score,200);assert.equal(g.events.some(e=>e.type==='nudge'),false);
 const reverse=createAuthoredYard(d);shot(reverse,'chute-stop');settle(reverse);shot(reverse,'chute-stop');settle(reverse);
 assert.deepEqual(reverse.pods,initial.pods);shot(reverse,'chute-lock');settle(reverse);assert.equal(reverse.result.score,200);
 const fail=createAuthoredYard(d);shot(fail,'chute-lock');settle(fail);shot(fail,'chute-stop');settle(fail);
 assert.ok(beginRecoveryShot(fail));resolveRecoveryShot(fail,null,{x:0,y:0,z:0});stepRecovery(fail,1/120);
 assert.equal(fail.result.kind,'failed');assert.equal(fail.result.recovered,1);assert.equal(fail.world.parts.get('chute-stop').hp,1);
});
