// Keyboard navigation is local to the focused 3D canvas. It affects only
// the existing camera and never enters game input or the simulation.
export const CAMERA_KEY_HELP='Focus the board with Tab: arrows orbit; Shift+arrows pan; +/− zoom; Home resets the view.';
export function cameraKey(camera,event,width,height){
 if(camera.frozen||event.altKey||event.ctrlKey||event.metaKey||event.isComposing||
    !Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return false;
 const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
 const direction=Object.hasOwn(directions,event.key)?directions[event.key]:null;
 if(direction){
  const [x,y]=direction;
  if(event.shiftKey){
   const step=Math.min(width,height)*.055;
   camera.pan(x*step,y*step,width,height);
  }else camera.orbit(x*18,y*18);
  return true;
 }
 // Plus is commonly typed with Shift on a standard keyboard.
 if(event.key==='+'||event.key==='='){camera.zoom(-95);return true;}
 if(event.key==='-'||event.key==='−'){camera.zoom(95);return true;}
 if(event.key==='Home'&&!event.shiftKey){camera.home();return true;}
 return false;
}
