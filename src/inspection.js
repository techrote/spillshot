// Presentation-only navigation. All coordinates come from current game state,
// never the original stage layout, and inspection never invokes an aim/shot.
import {LAUNCHER} from './shot.js';
import {podBox} from './salvage.js';

const center=b=>Object.fromEntries(['x','y','z'].map(k=>[k,(b.min[k]+b.max[k])/2]));
export function inspectionTargets({world,recovery,colliders,custom,practice,sluice}){
 const rows=[{id:'launcher',label:'Launcher',point:{...LAUNCHER},state:'Ready to inspect'}];
 const ids=practice?['front','rear','steel','roof-left','roof-right','west-joint','east-joint']:custom?custom.hints:sluice?['sluice-gate','sluice-cargo']:['cargo-direct','cargo-latch','cargo-deck'];
 // Keep removed/collected entries in their original positions: a disappearing
 // option must not silently redirect the user's inspection to another object.
 for(const id of new Set([...ids,...(recovery?.pods??[]).map(p=>p.id)])){
  const pod=recovery?.pods.find(p=>p.id===id),part=world.parts.get(id),box=colliders.find(b=>b.id===id);
  if(pod){
   rows.push({id,label:pod.label,point:pod.status==='lost'?null:center(podBox(pod)),state:pod.status==='recovered'?'Recovered':pod.status==='lost'?'Lost':pod.support?'Available':'Moving'});
  }else{
   rows.push({id,label:part?.label??box?.label??(id==='cargo-latch'?'Deck latch':id==='sluice-gate'?'Brittle cistern gate':id),
    point:box&&!part?.broken?center(box):null,state:box&&!part?.broken?(part?.hp!=null?part.hp+' HP':'Present'):'Removed'});
  }
 }
 return rows;
}
export function focusInspection(camera,rows,id){
 const row=rows.find(r=>r.id===id);
 if(camera.frozen||!row?.point||!Object.values(row.point).every(Number.isFinite))return false;
 camera.focus(row.point);
 return true;
}
// The same controls are valid in either 3D renderer. The Canvas fallback
// is fixed, so the entire panel is hidden rather than pretending to orbit.
export function updateInspection(panel,select,button,status,rows,enabled){
 panel.hidden=!enabled;
 if(!enabled)return;
 const key=JSON.stringify(rows.map(({id,label})=>[id,label]));
 if(select.dataset.catalog!==key){
  const chosen=select.value;
  select.replaceChildren(...rows.map(row=>{
   const option=select.ownerDocument.createElement('option');
   option.value=row.id;option.textContent=row.label;return option;
  }));
  select.value=rows.some(r=>r.id===chosen)?chosen:'launcher';
  select.dataset.catalog=key;
 }
 const row=rows.find(r=>r.id===select.value);
 button.disabled=!row?.point;
 const value=row?.state??'Unavailable';
 if(status.textContent!==value)status.textContent=value;
}
