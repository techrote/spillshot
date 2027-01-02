// Original illustrative aerial perspective. Not a fog volume or an optical simulation.
// Board-anchored view depth (not projected pixels), so zoom/pan cannot alter
// the wash. Ordinary surfaces, seams and projected contact shadows can share
// the exact same tone; water and functional accents retain their own palette.
export function createDepthWash(view,look){
 const f=view?.forward;
 if(!look||!f||![f.x,f.y,f.z].every(Number.isFinite))return null;
 const len=Math.hypot(f.x,f.y,f.z);
 if(!(len>.999&&len<1.001))return null;
 const air=look.background.map(c=>.39+c*.70);
 return (point,color)=>{
  const depth=(point.x*f.x+(point.y-1.1)*f.y+point.z*f.z)/len;
  if(!Number.isFinite(depth)||depth<=.6)return color;
  const t=Math.min(1,(depth-.6)/5.8),smooth=t*t*(3-2*t);
  const ground=Math.max(.65,Math.min(1,1-point.y*.065));
  const weight=.44*smooth*ground;
  return color.map((v,i)=>v+(air[i]-v)*weight);
 };
}
