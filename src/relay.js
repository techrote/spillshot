import {recoveryMoving,POD_RADIUS} from './salvage.js';

// Optional toy-yard sequence challenges. Ordinary campaign results and physics
// remain authoritative; this observer cannot award points or change the yard.
const objectives={
 'split-chute':{title:'Catch & release',steps:['Open the lock; Teal settles and Amber stays caught','Dent the stop once; Amber stays caught','Break the stop; both pods settle untouched']},
 'cascade-cradle':{title:'Two-floor relay',steps:['Break the upper shelf; Amber lands on the cradle','Break the lower cradle; Amber settles in the basin','Nudge Teal into the basin to finish']},
 'double-dispatch':{title:'Clean dispatch',steps:['Settle either pod in the basin; all guide rails intact','Settle the remaining pod; all guide rails intact']}
};
const part=(g,id)=>g.world.parts.get(id);
const pod=(g,id)=>g.pods.find(p=>p.id===id);
const exact=(a,b)=>Math.abs(a-b)<1e-7;
const intact=(g,id,hp)=>!part(g,id)?.broken&&part(g,id)?.hp===hp;
const nudged=(g,id)=>g.events.some(e=>e.type==='nudge'&&(!id||e.id===id));
export function createRelay(id){
 const d=objectives[id];return d?{id,title:d.title,steps:[...d.steps],completed:0,checked:0,state:'active'}:null;
}
export function observeRelay(r,g){
 if(!r||r.state!=='active'||!g||g.inFlight||recoveryMoving(g)||g.shots<=r.checked)return r;
 const st=g.shots;
 // The last impact may momentarily be stationary before gravity's next tick.
 // A third shot is assessed only when the actual terminal verdict exists.
 if(st===3&&!g.result)return r;
 if(st!==r.checked+1||st>r.steps.length){r.state='missed';return r;}
 r.checked=st;
 let pass=false;
 if(r.id==='split-chute'){
  const a=pod(g,'chute-amber'),t=pod(g,'chute-teal');
  const caught=a?.status==='available'&&a.support==='deck'&&exact(a.z,part(g,'chute-stop').box.max.z+POD_RADIUS)&&a.vz===0&&
      !g.deck.latch&&exact(g.deck.angle,g.layout.deck.maxAngle)&&t?.status==='recovered';
  if(st===1)pass=caught&&part(g,'chute-lock').broken&&intact(g,'chute-stop',2)&&!nudged(g);
  if(st===2)pass=caught&&intact(g,'chute-stop',1)&&!nudged(g);
  if(st===3)pass=part(g,'chute-stop').broken&&!nudged(g)&&g.result?.kind==='success'&&a?.status==='recovered'&&t?.status==='recovered';
 }else if(r.id==='cascade-cradle'){
  const a=pod(g,'cradle-amber'),t=pod(g,'cradle-teal');
  const untouched=t?.status==='available'&&t.support==='ground'&&!nudged(g);
  if(st===1)pass=part(g,'cradle-upper').broken&&intact(g,'cradle-lower',1)&&untouched&&a?.status==='available'&&a.support==='solid'&&exact(a.y,part(g,'cradle-lower').box.max.y+POD_RADIUS);
  if(st===2)pass=part(g,'cradle-lower').broken&&untouched&&a?.status==='recovered';
  if(st===3)pass=g.result?.kind==='success'&&a?.status==='recovered'&&t?.status==='recovered'&&!nudged(g,'cradle-amber')&&nudged(g,'cradle-teal');
 }else if(r.id==='double-dispatch'){
  const recovered=g.pods.filter(p=>p.status==='recovered'&&p.support==='trench').length;
  const touches=g.events.filter(e=>e.type==='nudge').map(e=>e.id);
  const rails=['dispatch-divider','dispatch-west','dispatch-east'].every(id=>intact(g,id,4));
  pass=rails&&g.pods.every(p=>p.status!=='lost')&&recovered===st&&touches.length===st&&new Set(touches).size===st&&
    (st===1?!g.result:g.result?.kind==='success');
 }
 if(!pass){r.state='missed';return r;}
 r.completed=st;
 if(st===r.steps.length)r.state='complete';
 return r;
}
export function relayLabel(r){
 if(!r)return '';
 if(r.state==='complete')return 'Relay complete: all '+(r.steps.length===2?'two':'three')+' physical stages verified!';
 if(r.state==='missed')return 'Relay missed. Ordinary salvage still counts; Retry to try the sequence again.';
 return 'Step '+(r.completed+1)+'/'+r.steps.length+': '+r.steps[r.completed];
}

