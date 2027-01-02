// Versioned local campaign records. Physics and level construction remain in their
// own authored modules; this registry is the only source of selectable stage IDs.
import {createDestruction,structureMoving} from './destruction.js';
import {createRecovery} from './salvage.js';
import {createSluice} from './sluice.js';
import {DRY_YARDS,createAuthoredYard} from './yard-data.js';

export const STAGES=Object.freeze([
 Object.freeze({id:'tower',name:'01 · Breaking Yard',title:'THE BREAKING YARD',brief:'Drop the west span to the lower yard; leave the east bay standing.',create:createDestruction}),
 Object.freeze({id:'salvage',name:'02 · Salvage Yard',title:'THE SALVAGE YARD',brief:'Recover both pods within three shots.',create:createRecovery}),
 Object.freeze({id:'sluice',name:'03 · Sluice Yard',title:'THE SLUICE YARD',brief:'Recover Copper via water and clay or a direct nudge.',create:createSluice}),
 ...DRY_YARDS.map(d=>Object.freeze({id:d.id,name:d.name,title:d.title,brief:d.brief,definition:d,create:()=>createAuthoredYard(d)}))
]);
export const stageFor=id=>STAGES.find(s=>s.id===id)??STAGES[1];
export const stageURL=id=>'?mode='+stageFor(id).id;
export const nextStage=id=>STAGES[STAGES.findIndex(s=>s.id===id)+1]??null;
export function campaignSummary(records){
 const cleared=STAGES.filter(s=>records[s.id]);
 return {cleared:cleared.length,total:STAGES.length,score:cleared.reduce((sum,s)=>sum+records[s.id].score,0),shots:cleared.reduce((sum,s)=>sum+records[s.id].shots,0),complete:cleared.length===STAGES.length,firstUncleared:STAGES.find(s=>!records[s.id])?.id??null};
}
export const RECORD_KEY='spillshot-campaign-v1';
export function readProgress(storage){
 try{
  const value=JSON.parse(storage?.getItem(RECORD_KEY)??'{}'), clean={};
  for(const s of STAGES){
   const raw=value?.[s.id];
   if(Number.isInteger(raw?.shots)&&raw.shots>=1&&raw.shots<=3&&Number.isInteger(raw?.score)&&raw.score>=0&&raw.score<=250)
    clean[s.id]={shots:raw.shots,score:raw.score};
  }
  return clean;
 }catch{return {};}
}
export function recordResult(records,id,result,storage){
 if(!STAGES.some(s=>s.id===id)||result?.kind!=='success'||!Number.isInteger(result.shots)||result.shots<1||result.shots>3||!Number.isInteger(result.score)||result.score<0||result.score>250)return records;
 const prev=records[id];
 if(prev&&(prev.score>result.score||(prev.score===result.score&&prev.shots<=result.shots)))return records;
 const updated={...records,[id]:{shots:result.shots,score:result.score}};
 try{storage?.setItem(RECORD_KEY,JSON.stringify(updated));}catch{/* private or full storage */}
 return updated;
}
export function towerResult(world,shots){
 if(structureMoving(world))return null;
 const west=world.parts.get('roof-left'),east=world.parts.get('roof-right');
 const eastIntact=!east.broken&&!east.settled&&!world.parts.get('east-joint').broken&&!world.parts.get('steel').broken;
 const success=!west.broken&&west.settled&&west.box.min.y+west.offset<=.21&&eastIntact;
 if(!success&&eastIntact&&shots<3)return null;
 return {kind:success?'success':'failed',shots,score:success?100+(3-shots)*25:0};
}
