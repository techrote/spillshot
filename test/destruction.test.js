import test from 'node:test';
import assert from 'node:assert/strict';
import {segmentImpact,trace,aimAt} from '../src/shot.js';
import {createDestruction,getColliders,partBox,applyImpact,stepDestruction,recomputeSupports,summarize,findDemonstration,structureMoving} from '../src/destruction.js';
const hit=(id,point={x:0,y:2,z:1})=>({id,point});
test('authored grounded graph keeps independent roof spans and decorative panels supported',()=>{
 const w=createDestruction(),rooted=recomputeSupports(w);
 assert.ok(rooted.has('front')&&rooted.has('steel')&&rooted.has('roof-left')&&rooted.has('roof-right'));
 assert.ok(rooted.has('panel-1-1'));
 assert.equal(w.events.length,0);
});
test('first contact chooses decorative panel, then underlying steel after hole is punched',()=>{
 const w=createDestruction(),a={x:-1.25,y:1.87,z:3},b={x:-1.25,y:1.87,z:1.5};
 const first=segmentImpact(a,b,getColliders(w));
 assert.equal(first?.id,'panel-1-1');
 assert.equal(applyImpact(w,first).kind,'fracture');
 assert.ok(!getColliders(w).some(p=>p.id==='panel-1-1'));
 assert.equal(segmentImpact(a,b,getColliders(w))?.id,'steel');
 assert.equal(w.parts.get('steel').hp,4);
});
test('non-load-bearing panel fracture leaves both bays upright',()=>{
 const w=createDestruction();
 applyImpact(w,hit('panel-1-1'));
 assert.ok(w.parts.get('panel-1-1').broken);
 for(const id of ['front','steel','roof-left','roof-right']){
  assert.equal(w.parts.get(id).broken,false);
  assert.equal(w.parts.get(id).falling,false);
 }
 assert.equal(w.events.filter(e=>e.type==='release').length,0);
});
test('weak pier fractures locally and releases only its unsupported roof section',()=>{
 const w=createDestruction(),initial=getColliders(w).length;
 const result=applyImpact(w,hit('front',{x:-2.7,y:2.1,z:2.1}));
 assert.equal(result.kind,'fracture');
 assert.ok(result.released.includes('roof-left'));
 assert.ok(w.parts.get('front').broken);
 assert.ok(w.parts.get('roof-left').falling);
 assert.ok(!w.parts.get('roof-right').falling);
 assert.ok(!w.parts.get('rear').broken);
 assert.equal(getColliders(w).length,initial-1);
 let count=0;
 while(!w.parts.get('roof-left').settled&&count++<80)stepDestruction(w,.05);
 assert.ok(w.parts.get('roof-left').settled,'roof lands on surviving joint rubble');
 const joint=w.parts.get('west-joint');
 assert.ok(joint.settled);assert.ok(Math.abs(partBox(joint).min.y)<1e-8);
 assert.ok(Math.abs(partBox(w.parts.get('roof-left')).min.y-partBox(joint).max.y)<1e-8);
 assert.ok(Math.abs(partBox(joint).max.y-.2)<1e-8);
 assert.ok(w.debris.length>10,'landing sheds fragments');
 assert.ok(w.events.some(e=>e.type==='land'&&e.id==='roof-left'));
 assert.ok(!w.parts.get('roof-right').settled,'neighbor has not fallen');
});
test('individually breakable joint severs load path without destroying its supporting pier',()=>{
 const w=createDestruction();
 assert.equal(w.parts.get('west-joint').hp,1);
 assert.equal(w.parts.get('east-joint').hp,1);
 const impact=applyImpact(w,hit('west-joint',{x:-2.9,y:3.52,z:1.8}));
 assert.equal(impact.kind,'fracture');
 assert.ok(w.parts.get('west-joint').broken);
 assert.ok(!w.parts.get('front').broken,'pier survives a joint-only hit');
 assert.ok(w.parts.get('roof-left').falling,'west span loses its only anchored path');
 assert.ok(!w.parts.get('roof-right').falling,'east span remains supported');
 const other=createDestruction();
 applyImpact(other,hit('east-joint',{x:-1.25,y:3.55,z:1.8}));
 assert.ok(other.parts.get('roof-right').falling);
 assert.ok(!other.parts.get('steel').broken);
 assert.ok(!other.parts.get('roof-left').falling);
});
test('steel has substantial strength; loss of its last root releases only its connected bay',()=>{
 const w=createDestruction();
 for(let i=0;i<3;i++){
  const outcome=applyImpact(w,hit('steel'));
  assert.equal(outcome.kind,'dent');
  assert.equal(w.parts.get('roof-right').falling,false);
 }
 const last=applyImpact(w,hit('steel'));
 assert.equal(last.kind,'fracture');
 assert.ok(w.parts.get('roof-right').falling);
 assert.ok(w.parts.get('panel-0-0').falling);
 assert.ok(!w.parts.get('roof-left').falling);
 assert.ok(!w.parts.get('front').broken);
});
test('first swept solid changes as the scene is destructively edited',()=>{
 const w=createDestruction(),a={x:-2.9,y:2,z:3},b={x:-2.9,y:2,z:0};
 assert.equal(segmentImpact(a,b,getColliders(w))?.id,'front');
 applyImpact(w,hit('front',{x:-2.9,y:2,z:2.1}));
 assert.notEqual(segmentImpact(a,b,getColliders(w))?.id,'front');
 const frontShot=trace(aimAt({x:-2.9,z:1.5},.4,32*Math.PI/180).velocity,{obstacles:getColliders(createDestruction())});
 assert.equal(frontShot.impact?.id,'front');
});
test('new world reconstructs all authored pieces and debris without retaining damage',()=>{
 const w=createDestruction();
 applyImpact(w,hit('front'));stepDestruction(w,.05);
 const fresh=createDestruction(),s=summarize(fresh);
 assert.equal(s.shots,0);assert.equal(s.debris,0);
 for(const p of Object.values(s.parts)){assert.equal(p.broken,false);assert.equal(p.falling,false);assert.equal(p.offset,0);}
});
test('demo trajectories use the identical first swept collision as playable shots',()=>{
 const w=createDestruction();
 for(const id of ['front','panel-1-1','west-joint']){
  const solution=findDemonstration(w,id);
  assert.ok(solution,'No reachable guided trajectory for '+id);
  assert.equal(solution.path.impact?.id,id);
  const recheck=trace(aimAt(solution.aim,solution.power,solution.loft).velocity,{obstacles:getColliders(w)});
  assert.equal(recheck.impact?.id,id);
 }
});

test('joint-only roof never penetrates intact pier and settles on its top',()=>{
 const w=createDestruction();applyImpact(w,hit('west-joint'));
 const roof=w.parts.get('roof-left'),pier=w.parts.get('front');
 assert.ok(structureMoving(w));
 for(let i=0;i<240;i++){stepDestruction(w,1/120);assert.ok(partBox(roof).min.y>=partBox(pier).max.y-1e-8);}
 assert.ok(roof.settled);assert.equal(partBox(roof).min.y,partBox(pier).max.y);assert.ok(!structureMoving(w));
});

test('pier collapse has nonpenetrating order-independent roof and joint landing',()=>{
 const a=createDestruction(),b=createDestruction();b.parts=new Map([...b.parts].reverse());
 for(const w of [a,b])applyImpact(w,hit('front'));
 for(let i=0;i<240;i++)for(const w of [a,b]){
  stepDestruction(w,1/120);
  assert.ok(partBox(w.parts.get('roof-left')).min.y>=partBox(w.parts.get('west-joint')).max.y-1e-8);
 }
 for(const id of ['roof-left','west-joint']){
  assert.deepEqual(partBox(a.parts.get(id)),partBox(b.parts.get(id)));
  assert.ok(a.parts.get(id).settled&&b.parts.get(id).settled);
 }
});
