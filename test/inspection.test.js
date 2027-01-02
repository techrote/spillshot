import test from 'node:test';
import assert from 'node:assert/strict';
import {STAGES,stageFor} from '../src/campaign.js';
import {createCamera,cameraView} from '../src/camera3d.js';
import {inspectionTargets,focusInspection,updateInspection} from '../src/inspection.js';
import {getColliders} from '../src/destruction.js';
import {findRecoveryShot,recoveryColliders,beginRecoveryShot,resolveRecoveryShot,stepRecovery,recoveryMoving,recoverySummary} from '../src/salvage.js';
import {aimAt,trace,GRAVITY,LAUNCHER} from '../src/shot.js';

function rows(stage,g){
 const practice=stage.id==='tower';
 return inspectionTargets({world:practice?g:g.world,recovery:practice?null:g,
  colliders:practice?getColliders(g):recoveryColliders(g),custom:stage.definition,practice,sluice:stage.id==='sluice'});
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b);
function transfer(g,id){
 const s=findRecoveryShot(g,id);assert.ok(s);
 const v=aimAt(s.aim,s.power,s.loft).velocity,p=trace(v,{obstacles:recoveryColliders(g),ground:false});
 assert.equal(p.impact.id,id);assert.ok(beginRecoveryShot(g));
 resolveRecoveryShot(g,p.impact,{...v,y:v.y-GRAVITY*p.flightTime});
}
test('every authored yard has a unique current object catalog and launcher without altering gameplay',()=>{
 for(const stage of STAGES){
  const g=stage.create(),before=JSON.stringify(g),r=rows(stage,g);
  assert.deepEqual(r[0].point,LAUNCHER);
  assert.equal(new Set(r.map(x=>x.id)).size,r.length);
  assert.ok(r.length>=3);
  assert.ok(r.every(x=>x.label&&x.state));
  if(stage.definition)assert.ok(stage.definition.hints.every(id=>r.find(x=>x.id===id)?.point));
  assert.equal(JSON.stringify(g),before);
 }
});
test('real settled cargo stays inspectable at new native position, not old start or absent collision proxy',()=>{
 const stage=stageFor('double-dispatch'),g=stage.create(),id='dispatch-amber',original=rows(stage,g).find(x=>x.id===id);
 transfer(g,id);
 let ticks=0;while(recoveryMoving(g)&&ticks++<2400)stepRecovery(g,1/120);
 assert.ok(ticks<2400);assert.equal(g.pods[0].status,'recovered');
 assert.ok(!recoveryColliders(g).some(b=>b.id===id));
 const prior=JSON.stringify(recoverySummary(g)),r=rows(stage,g),moved=r.find(x=>x.id===id);
 assert.notDeepEqual(moved.point,original.point);assert.equal(moved.state,'Recovered');
 for(const k of ['x','y','z'])near(moved.point[k],g.pods[0][k]);
 const c=createCamera();c.orbit(190,65);c.zoom(-200);c.step(10);const pose=c.target;
 assert.equal(focusInspection(c,r,id),true);c.step(10);
 const p=cameraView(c.display,960,660).project(moved.point);
 near(p.x,480);near(p.y,363);near(c.target.theta,pose.theta);near(c.target.phi,pose.phi);near(c.target.radius,pose.radius);
 assert.equal(JSON.stringify(recoverySummary(g)),prior);
 assert.equal(focusInspection(c,r,'launcher'),true);
 assert.deepEqual(c.target.pivot,LAUNCHER);
});
test('damaged/missing targets retain stable identity and cannot redirect inspection; frozen aim is unchanged',()=>{
 const stage=stageFor('cascade-cradle'),g=stage.create(),r=rows(stage,g),id=stage.definition.hints[0];
 const part=g.world.parts.get(id);assert.ok(part);
 transfer(g,id);
 const after=rows(stage,g),removed=after.find(x=>x.id===id);
 assert.equal(part.broken,true);assert.deepEqual(after.map(x=>x.id),r.map(x=>x.id));assert.equal(removed.point,null);
 const c=createCamera(),before=c.target;
 assert.equal(focusInspection(c,after,id),false);assert.equal(focusInspection(c,after,'unknown'),false);assert.deepEqual(c.target,before);
 c.freeze();assert.equal(focusInspection(c,after,'launcher'),false);assert.deepEqual(c.target,before);
 // A lost pod has no displayed body even if an old coordinate still exists.
 g.pods[0].status='lost';assert.equal(rows(stage,g).find(x=>x.id===g.pods[0].id).point,null);
});
test('inspection controls retain selected ID when coordinates/status change; fixed Canvas hides the panel',()=>{
 const stage=stageFor('double-dispatch'),g=stage.create(),panel={},button={},status={};
 let replaces=0;
 const select={value:'dispatch-teal',dataset:{},ownerDocument:{createElement:()=>({})},replaceChildren(...children){this.children=children;replaces++;}};
 updateInspection(panel,select,button,status,rows(stage,g),true);
 assert.equal(panel.hidden,false);assert.equal(select.value,'dispatch-teal');assert.equal(button.disabled,false);assert.equal(replaces,1);
 transfer(g,'dispatch-teal');
 updateInspection(panel,select,button,status,rows(stage,g),true);
 assert.equal(status.textContent,'Moving');assert.equal(replaces,1);assert.equal(select.value,'dispatch-teal');
 g.pods[1].status='lost';updateInspection(panel,select,button,status,rows(stage,g),true);
 assert.equal(status.textContent,'Lost');assert.equal(button.disabled,true);assert.equal(replaces,1);
 updateInspection(panel,select,button,status,[],false);assert.equal(panel.hidden,true);
});
