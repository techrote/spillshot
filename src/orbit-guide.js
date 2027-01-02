// Presentation-only instrument, derived from the same displayed camera basis.
const axes=['x','z','y'];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const round=v=>Math.round(v*100)/100;
export function orbitGuide(view,frozen=false){
 const elevation=Math.round(Math.asin(clamp(-view.forward.y,-1,1))*180/Math.PI);
 const ready=view.forward.y<-.12; // Exact cameraView.heading() admissibility.
 const mode=frozen?'locked':ready?'ready':'unsafe';
 const label=mode==='locked'?'AIM LOCKED':mode==='ready'?'AIM READY':'ORBIT UP';
 return {elevation,mode,label,axes:axes.map(id=>{
  const x=view.right[id],y=-view.up[id],length=Math.hypot(x,y);
  const edge=length<.2,dx=edge?0:x/length,dy=edge?0:y/length;
  return {id,x:round(42+25*x),y:round(38+25*y),lx:round(42+25*x+9*dx),ly:round(38+25*y+9*dy),away:view.forward[id]>.05,edge};
 })};
}
const cache=new WeakMap();
export function updateOrbitGuide(root,view,frozen=false){
 if(!root)return;
 const state=orbitGuide(view,frozen);
 const key=JSON.stringify(state);
 if(cache.get(root)===key)return;
 cache.set(root,key);root.dataset.mode=state.mode;
 root.querySelector('.orbit-elevation').textContent='ELEV '+state.elevation+'°';
 root.querySelector('.orbit-mode').textContent=state.label;
 root.setAttribute('aria-label','Camera orientation, elevation '+state.elevation+' degrees. '+(state.mode==='unsafe'?'Orbit above the board to aim.':state.mode==='locked'?'Aim view locked.':'Aim view ready.'));
 for(const a of state.axes){
  const g=root.querySelector('[data-axis="'+a.id+'"]');
  g.dataset.away=String(a.away);g.dataset.edge=String(a.edge);
  const line=g.querySelector('line'),dot=g.querySelector('circle'),text=g.querySelector('text');
  line.setAttribute('x2',a.x);line.setAttribute('y2',a.y);dot.setAttribute('cx',a.x);dot.setAttribute('cy',a.y);
  text.setAttribute('x',a.lx);text.setAttribute('y',a.ly);
 }
}
