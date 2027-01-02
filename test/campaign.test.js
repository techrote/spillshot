import test from 'node:test';
import assert from 'node:assert/strict';
import {STAGES,stageFor,stageURL,nextStage,readProgress,recordResult,towerResult,RECORD_KEY,campaignSummary} from '../src/campaign.js';
import {createDestruction,applyImpact,stepDestruction,findDemonstration,structureMoving} from '../src/destruction.js';
const hit=(g,id)=>{const demo=findDemonstration(g,id);assert.ok(demo);applyImpact(g,demo.path.impact);for(let n=0;structureMoving(g)&&n<600;n++)stepDestruction(g,1/60);assert.equal(structureMoving(g),false);};
test('nine stages have independently reproducible authored factories and stable URLs',()=>{
 assert.deepEqual(STAGES.map(s=>s.id),['tower','salvage','sluice','twin-lock','drop-gantry','baffle-run','cascade-cradle','split-chute','double-dispatch']);
 assert.equal(stageFor(null).id,'salvage');
 assert.equal(stageURL('tower'),'?mode=tower');
 assert.equal(nextStage('tower').id,'salvage');
 assert.equal(nextStage('salvage').id,'sluice');
 assert.equal(nextStage('sluice').id,'twin-lock');
 assert.equal(nextStage('twin-lock').id,'drop-gantry');assert.equal(nextStage('drop-gantry').id,'baffle-run');assert.equal(nextStage('baffle-run').id,'cascade-cradle');assert.equal(nextStage('cascade-cradle').id,'split-chute');assert.equal(nextStage('split-chute').id,'double-dispatch');assert.equal(nextStage('double-dispatch'),null);
 const [tower,salvage,sluice]=STAGES.map(s=>s.create());
 assert.equal(tower.parts.get('front').hp,1);assert.equal(salvage.pods.length,2);assert.equal(sluice.pods.length,1);
});
test('Tower requires a genuinely low settled west span and intact east bay',()=>{
 const world=createDestruction();assert.equal(towerResult(world,0),null);
 hit(world,'west-joint');assert.equal(world.parts.get('roof-left').offset,0);assert.equal(towerResult(world,1),null);
 // Lowering the pier after a joint-only roof resting on it is not guaranteed by
 // the retained structural practice solver. A direct pier hit is the intended proof.
 const fresh=createDestruction();hit(fresh,'front');
 assert.deepEqual(towerResult(fresh,1),{kind:'success',shots:1,score:150});
 const brokenEast=createDestruction();hit(brokenEast,'east-joint');
 assert.deepEqual(towerResult(brokenEast,1),{kind:'failed',shots:1,score:0});
 assert.deepEqual(towerResult(createDestruction(),3),{kind:'failed',shots:3,score:0});
});
test('save only legitimate wins; best score stays and failed or malformed values cannot replace it',()=>{
 let saved;
 const storage={getItem:key=>{assert.equal(key,RECORD_KEY);return saved;},setItem:(key,v)=>{assert.equal(key,RECORD_KEY);saved=v;}};
 let r=readProgress(storage);assert.deepEqual(r,{});
 const good={kind:'success',shots:2,score:225},bad={kind:'failed',shots:3,score:100};
 r=recordResult(r,'salvage',good,storage);assert.deepEqual(readProgress(storage),r);
 assert.equal(recordResult(r,'salvage',bad,storage),r);
 assert.equal(recordResult(r,'salvage',{kind:'success',shots:3,score:200},storage),r);
 r=recordResult(r,'tower',{kind:'success',shots:1,score:150},storage);
 assert.deepEqual(readProgress(storage),r);
 assert.equal(recordResult(r,'sluice',{kind:'success',shots:-1,score:150},storage),r);
 saved='{"tower":{"shots":-1,"score":150},"extra":{"shots":1,"score":100}}';assert.deepEqual(readProgress(storage),{});
 saved='broken';assert.deepEqual(readProgress(storage),{});
 const blocked={getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}};
 assert.deepEqual(readProgress(blocked),{});assert.deepEqual(recordResult({},'sluice',{kind:'success',shots:1,score:150},blocked),{sluice:{shots:1,score:150}});
});

test('campaign finale counts actual local wins, not visiting the last yard',()=>{
 const partial={'split-chute':{score:200,shots:3}};
 assert.deepEqual(campaignSummary(partial),{cleared:1,total:9,score:200,shots:3,complete:false,firstUncleared:'tower'});
 const all=Object.fromEntries(STAGES.map(s=>[s.id,{score:100,shots:3}]));
 assert.deepEqual(campaignSummary(all),{cleared:9,total:9,score:900,shots:27,complete:true,firstUncleared:null});
});
