// Editable, data-only authored dry puzzle yards. These are toy game dimensions,
// not engineering models. Validation rejects malformed geometry before instantiation.
import {BOARD} from './shot.js';
import {createRecovery,POD_RADIUS} from './salvage.js';
import {applyImpact,partBox} from './destruction.js';
const vec=(x,y,z)=>({x,y,z});
const box=(id,label,material,hp,min,max)=>({id,label,material,hp,min:vec(...min),max:vec(...max)});
const cargo=(id,label,x,y,z,support)=>({id,label,x,y,z,support});
const twinDeck={x:0,halfWidth:2.5,hingeZ:3.8,height:1.55,length:3.35,maxAngle:Math.asin(1.47/3.35)};
export const DRY_YARDS=Object.freeze([
 {id:'twin-lock',name:'04 · Twin Lock',title:'THE TWIN LOCK',brief:'Both bronze locks must fracture to release a common deck. Recover both pods.',help:'The broad deck rests on two independent locks. One missing lock is not enough. Remove both to tilt it, or nudge cargo yourself.',
 trench:{x0:-3.1,x1:3.1,z0:-2,z1:1.05,floor:-.7},deck:twinDeck,
 hinge:box('twin-hinge','Deck hinge','steel',4,[-2.4,0,3.62],[2.4,1.46,3.98]),
 locks:['lock-west','lock-east'],
 solids:[box('lock-west','West lock','joint',1,[-2.38,0,.40],[-1.65,1.54,.71]),box('lock-east','East lock','joint',1,[1.65,0,.40],[2.38,1.54,.71]),
 box('west-station','West service stack','steel',4,[-5.2,0,1.5],[-3.75,2.2,3.25]),box('east-station','East service stack','steel',4,[3.75,0,1.5],[5.2,2.2,3.25])],
 cargo:[cargo('twin-amber','Amber',-1.1,1.55+POD_RADIUS,1.7,'deck'),cargo('twin-teal','Teal',1.1,1.55+POD_RADIUS,1.7,'deck')],
 hints:['lock-west','lock-east'],aimHints:{'lock-west':[-2.145,.71,.24,39],'lock-east':[1.885,.71,.26,60]}},
 {id:'drop-gantry',name:'05 · Drop Gantry',title:'THE DROP GANTRY',brief:'Drop two suspended cargo pods into the catch basin without pushing them off their ledges.',help:'The two orange ledges hold cargo above a recessed catch basin. Break a ledge and the pod falls by gravity. The permanent gantry pillars do not need to move.',
 trench:{x0:-3.45,x1:3.45,z0:-2.2,z1:.85,floor:-.8},deck:null,hinge:null,locks:[],
 solids:[box('gantry-west','West ledge','brittle',1,[-2.2,1.45,-.65],[-.75,1.72,.48]),
 box('gantry-east','East ledge','brittle',1,[.75,2.15,-1.45],[2.3,2.4,-.25]),
 box('gantry-frame-west','West gantry column','steel',4,[-3.5,0,-1.4],[-3.05,3.5,.4]),
 box('gantry-frame-east','East gantry column','steel',4,[3.05,0,-1.4],[3.5,3.5,.4]),
 box('gantry-crown','Gantry header','steel',4,[-3.5,3.4,-1.4],[3.5,3.65,.4])],
 cargo:[cargo('gantry-amber','Amber',-1.50,1.72+POD_RADIUS,-.10,'solid'),cargo('gantry-teal','Teal',1.52,2.4+POD_RADIUS,-.85,'solid')],
 hints:['gantry-west','gantry-east'],aimHints:{'gantry-west':[-1.475,.48,.56,15],'gantry-east':[1.525,-.25,.94,15]}},
 {id:'baffle-run',name:'06 · Baffle Run',title:'THE BAFFLE RUN',brief:'Crack the reinforced screen, then nudge the stranded pod into its basin.',help:'The screen takes two impacts; it does not support the cargo. Clear the low approach, then send the pod across the lip.',
 trench:{x0:-1.8,x1:1.8,z0:-2.7,z1:.9,floor:-.65},deck:null,hinge:null,locks:[],
 solids:[box('baffle-screen','Reinforced screen','infill',2,[-.92,0,2.05],[.92,2.2,2.42]),
 box('baffle-west','West guide','steel',4,[-2.2,0,-2.85],[-1.85,.85,2.45]),box('baffle-east','East guide','steel',4,[1.85,0,-2.85],[2.2,.85,2.45]),
 box('baffle-back','End stop','steel',4,[-2.2,0,-3.2],[2.2,1.15,-2.85])],
 cargo:[cargo('baffle-amber','Amber',0,POD_RADIUS,1.5,'ground')],
 hints:['baffle-screen','baffle-amber'],aimHints:{'baffle-screen':[0,2.42,.18,15],'baffle-amber':[0,1.72,.18,15]}},
 {id:'cascade-cradle',name:'07 · Cascade Cradle',title:'THE CASCADE CRADLE',brief:'Release suspended cargo through two levels of catch shelves and retrieve the second pod from the apron.',help:'The top orange shelf drops Amber onto a lower orange cradle, not straight to the basin. Break either shelf first; both must be gone for vertical recovery. Nudge Teal off the apron.',
 trench:{x0:-3.1,x1:3.1,z0:-2.4,z1:.90,floor:-.8},deck:null,hinge:null,locks:[],
 solids:[box('cradle-upper','Upper shelf','brittle',1,[-2.1,2.15,-1.5],[-.7,2.4,.20]),box('cradle-lower','Lower cradle','brittle',1,[-2.22,.68,-1.65],[-.58,.96,.45]),
 box('cradle-column','Tower post','steel',4,[-3.65,0,-1.8],[-3.25,3.4,.65]),box('cradle-header','Tower cross member','steel',4,[-3.65,3.4,-1.8],[-.58,3.65,.65]),box('cradle-east','Apron guard','steel',4,[3.3,0,-2.5],[3.62,1.0,2.3])],
 cargo:[cargo('cradle-amber','Amber',-1.4,2.4+POD_RADIUS,-.55,'solid'),cargo('cradle-teal','Teal',1.35,POD_RADIUS,1.53,'ground')],
 hints:['cradle-upper','cradle-lower','cradle-teal'],aimHints:{'cradle-upper':[-1.4,.2,.94,15],'cradle-lower':[-1.4,.45,.38,15],'cradle-teal':[1.35,1.75,.18,15]}},
 {id:'split-chute',name:'08 · Split Chute',title:'THE SPLIT CHUTE',brief:'Release the gravity chute and clear the reinforced stop to retrieve both pods.',help:'Breaking the bronze lock tilts the shared chute. Teal rolls freely, but the reinforced stop catches Amber. Open the stop with two impacts to finish the transfer.',
 trench:{x0:-3.1,x1:3.1,z0:-2.4,z1:.95,floor:-.8},deck:{x:0,halfWidth:2.5,hingeZ:3.8,height:1.55,length:3.35,maxAngle:Math.asin(1.47/3.35)},
 hinge:box('chute-hinge','Deck hinge','steel',4,[-2.4,0,3.62],[2.4,1.46,3.98]),
 locks:['chute-lock'],
 solids:[box('chute-lock','Chute lock','joint',1,[1.65,0,.40],[2.38,1.54,.71]),
 box('chute-stop','Reinforced stop','infill',2,[-2.12,0,.97],[-.7,1.85,1.30]),
 box('chute-left','Service post','steel',4,[-3.5,0,-1.3],[-3.18,2.7,2.3]),box('chute-right','Service post','steel',4,[3.18,0,-.3],[3.5,2.2,2.3])],
 cargo:[cargo('chute-amber','Amber',-1.4,1.55+POD_RADIUS,2.45,'deck'),cargo('chute-teal','Teal',1.4,1.55+POD_RADIUS,2.45,'deck')],
 hints:['chute-lock','chute-stop'],aimHints:{'chute-lock':[1.885,.71,.26,60],'chute-stop':[-1.41,1.3,.28,21]}},
 {id:'double-dispatch',name:'09 · Double Dispatch',title:'THE DOUBLE DISPATCH',brief:'Recover both pods along separate aprons. Keep all three guide rails intact for the optional clean dispatch.',help:'Amber and Teal each have a clear approach to the shared basin. Transfer either cargo first. No support release is necessary. For the optional clean dispatch, settle one pod per action and leave all guide rails undamaged.',
 trench:{x0:-3.15,x1:3.15,z0:-2.5,z1:.95,floor:-.7},deck:null,hinge:null,locks:[],
 solids:[box('dispatch-divider','Central guide','steel',4,[-.35,0,.98],[.35,.7,2.5]),
 box('dispatch-west','West guide','steel',4,[-3.45,0,-2.55],[-3.15,1.0,2.7]),
 box('dispatch-east','East guide','steel',4,[3.15,0,-2.55],[3.45,1.0,2.7])],
 cargo:[cargo('dispatch-amber','Amber',-1.3,POD_RADIUS,1.6,'ground'),cargo('dispatch-teal','Teal',1.3,POD_RADIUS,2.0,'ground')],
 hints:['dispatch-amber','dispatch-teal']}
]);
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const inBoard=(x,z)=>Math.abs(x)<=BOARD.width/2&&Math.abs(z)<=BOARD.depth/2;
const err=msg=>{throw new TypeError('Yard: '+msg)};
export function validateYard(d){
 if(!d||!/^[-a-z]+$/.test(d.id)||!Array.isArray(d.solids)||!Array.isArray(d.cargo)||!Array.isArray(d.locks)||!Array.isArray(d.hints)||!d.cargo.length||d.cargo.length>2)err('invalid identity or lists');
 const t=d.trench;
 if(!t||![t.x0,t.x1,t.z0,t.z1,t.floor].every(finite)||!inBoard(t.x0,t.z0)||!inBoard(t.x1,t.z1)||!(t.x1-t.x0>2*POD_RADIUS&&t.z1-t.z0>2*POD_RADIUS&&t.floor<0&&t.floor>=-1))err('invalid trench');
 const ids=new Set();
 for(const b of [...d.solids,...(d.hinge?[d.hinge]:[])]){
  if(!b.id||ids.has(b.id)||!b.min||!b.max||!['brittle','steel','joint','infill'].includes(b.material)||!Number.isInteger(b.hp)||b.hp<1||!['x','y','z'].every(k=>finite(b.min[k])&&finite(b.max[k])&&b.min[k]<b.max[k])||!inBoard(b.min.x,b.min.z)||!inBoard(b.max.x,b.max.z)||b.min.y<0)err('invalid solid');
  ids.add(b.id);
 }
 if(d.deck){
  const q=d.deck;
  if(!d.hinge||!d.locks.length||![q.x,q.halfWidth,q.hingeZ,q.height,q.length,q.maxAngle].every(finite)||q.halfWidth<POD_RADIUS||q.length<2*POD_RADIUS||q.height<POD_RADIUS||q.maxAngle<=0||q.maxAngle>=Math.PI/2||!inBoard(q.x-q.halfWidth,q.hingeZ-q.length)||!inBoard(q.x+q.halfWidth,q.hingeZ)||q.height-q.length*Math.sin(q.maxAngle)<0)err('invalid hinged deck');
 }else if(d.hinge||d.locks.length)err('locks without deck');
 if(new Set(d.locks).size!==d.locks.length||!d.locks.every(id=>d.solids.some(b=>b.id===id&&b.hp===1)))err('invalid lock reference');
 for(const p of d.cargo){
  if(!p.id||ids.has(p.id)||![p.x,p.y,p.z].every(finite)||!inBoard(p.x,p.z)||p.y<POD_RADIUS||!['deck','ground','solid'].includes(p.support))err('invalid cargo');
  if(p.support==='deck'&&(!d.deck||Math.abs(p.x-d.deck.x)>d.deck.halfWidth-POD_RADIUS||p.z<=d.deck.hingeZ-d.deck.length||p.z>=d.deck.hingeZ||Math.abs(p.y-POD_RADIUS-d.deck.height)>1e-6))err('unsupported deck cargo');
  if(p.support==='solid'&&!d.solids.some(b=>p.x-POD_RADIUS>=b.min.x&&p.x+POD_RADIUS<=b.max.x&&p.z-POD_RADIUS>=b.min.z&&p.z+POD_RADIUS<=b.max.z&&Math.abs(p.y-POD_RADIUS-b.max.y)<1e-6))err('unsupported shelf cargo');
  if(p.support==='ground'&&(Math.abs(p.y-POD_RADIUS)>1e-6||(p.x>=t.x0&&p.x<=t.x1&&p.z>=t.z0&&p.z<=t.z1)))err('invalid ground cargo');
  ids.add(p.id);
 }
 if(![2,3].includes(d.hints.length)||new Set(d.hints).size!==d.hints.length||!d.hints.every(id=>d.solids.some(b=>b.id===id)||d.cargo.some(p=>p.id===id)))err('invalid hints');
 if(d.aimHints&&(!Object.entries(d.aimHints).every(([id,a])=>d.hints.includes(id)&&Array.isArray(a)&&a.length===4&&a.every(finite)&&inBoard(a[0],a[1])&&a[2]>=.12&&a[2]<=1&&a[3]>=15&&a[3]<=75)))err('invalid aim hint');
 return d;
}
export function createAuthoredYard(definition){
 const d=validateYard(JSON.parse(JSON.stringify(definition))),g=createRecovery();
 g.world.parts.clear();
 // Each authored static solid is a real impact target. No unrelated practice obstacles.
 for(const b of d.solids)g.world.parts.set(b.id,{id:b.id,label:b.label,material:b.material,hp:b.hp,anchor:true,box:{min:b.min,max:b.max},broken:false,falling:false,settled:false,offset:0,vy:0,landed:false});
 g.pods=d.cargo.map(p=>({...p,vx:0,vy:0,vz:0,status:'available',dwell:0}));
 g.layout={deck:d.deck,hinge:d.hinge,trench:d.trench,nudgeScale:.35,aimHints:d.aimHints,
   solids:g=>[...g.world.parts.values()].filter(p=>!p.broken).map(p=>({...partBox(p),id:p.id,label:p.label,material:p.material})),
   impact(g,hit){
    if(!hit||!g.world.parts.has(hit.id))return null;
    const outcome=applyImpact(g.world,hit);
    // Removing the actual supporting shelf immediately invalidates contact.
    // No velocity injection; the next physics tick supplies gravity.
    if(outcome.kind==='fracture')for(const p of g.pods){
     if(p.support==='solid'&&p.status==='available'&&!g.layout.solids(g).some(b=>p.x>=b.min.x&&p.x<=b.max.x&&p.z>=b.min.z&&p.z<=b.max.z&&Math.abs(p.y-POD_RADIUS-b.max.y)<1e-6))p.support=null;
    }
    if(d.deck&&g.deck.latch&&d.locks.every(id=>g.world.parts.get(id).broken)){
     g.deck.latch=false;g.events.push({type:'latch-release',id:'dual-lock'});
    }
    return outcome;
   }};
 return g;
}
