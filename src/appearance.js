// Local presentation preferences only. Never persist a yard, simulation,
// solver selection, camera transform, score, or replay through this key.
export const APPEARANCE_KEY='spillshot.appearance.v1';
export const APPEARANCE_DEFAULT=Object.freeze({optics:true,outlines:true,impacts:true,translucent:true,depthTint:true,shoreline:true,aimCue:true,condition:true,cargoBadges:true,cargoEcho:true,motionAccents:true,impactBursts:true,materialPrints:true,depthWash:true,shadows:true,look:'workshop'});
export const APPEARANCE_TOGGLES=Object.freeze(Object.keys(APPEARANCE_DEFAULT).filter(key=>key!=='look'));
const LOOKS=['workshop','foundry','exhibit','classic'];
function normalize(values){
 const result={...APPEARANCE_DEFAULT};
 if(!values||typeof values!=='object'||Array.isArray(values))return result;
 for(const key of APPEARANCE_TOGGLES)if(Object.hasOwn(values,key)&&typeof values[key]==='boolean')result[key]=values[key];
 if(Object.hasOwn(values,'look')&&LOOKS.includes(values.look))result.look=values.look;
 return result;
}
export function readAppearance(storage){
 try{
  const raw=storage?.getItem(APPEARANCE_KEY);
  if(typeof raw==='string'&&raw.length<=4096){
   const record=JSON.parse(raw);
   if(record?.version===1&&record.values&&typeof record.values==='object'&&!Array.isArray(record.values))
    return {options:normalize(record.values),restored:true};
  }
 }catch{/* Offline/private storage may be unavailable. */}
 return {options:{...APPEARANCE_DEFAULT},restored:false};
}
export function writeAppearance(storage,values){
 try{
  if(!storage)return false;
  storage.setItem(APPEARANCE_KEY,JSON.stringify({version:1,values:normalize(values)}));
  return true;
 }catch{return false;}
}
