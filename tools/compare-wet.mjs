import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {openDenseWasm,qualifyDense,qualificationGrid} from '../src/wet-backend.js';
import {step,cutBox,loosenPacked,newQuarry,breach,diversion} from '../src/sim.js';
import {createSluice,findSluiceShot,stepSluice,sluiceSummary} from '../src/sluice.js';
import {beginRecoveryShot,resolveRecoveryShot} from '../src/salvage.js';
const equal=(a,b,k)=>{for(const name of ['cells','water','seen','wet','awake','next'])assert.deepEqual(a[name],b[name],k+' '+name);};
for(const kind of ['blood','rust']){
 const bytes=await readFile(new URL('../src/wet-'+kind+'.wasm',import.meta.url));
 for(const shape of [[32,16,32],[16,32,32],[192,112,192]]){
  const native=await openDenseWasm(bytes,shape,kind),a=qualificationGrid(shape),b=qualificationGrid(shape);
  const wrong=qualificationGrid([shape[1],shape[0],shape[2]]);
  assert.throws(()=>native.step(wrong),/ordered dimensions/);
  qualifyDense(native,shape);
  for(let i=0;i<72;i++){
   if(i===8)for(const s of [a,b])cutBox(s,[3,3,3,5,5,5]);
   if(i===15)for(const s of [a,b])loosenPacked(s,5,4,5);
   assert.deepEqual(native.step(b),step(a));equal(a,b,kind+' '+shape+' tick '+i);
  }
 }
 const classic=await openDenseWasm(bytes,[192,112,192],kind),a=newQuarry(),b=newQuarry();
 for(let i=0;i<144;i++){
  if(i===0){breach(a);breach(b);}if(i===13){diversion(a);diversion(b);}
  assert.deepEqual(classic.step(b),step(a));if(i%24===0)equal(a,b,kind+' Classic '+i);
 }
 const wet=await openDenseWasm(bytes,[32,16,32],kind),g=createSluice(wet),ref=createSluice();
 for(const s of [g,ref]){
  const shot=findSluiceShot(s,'sluice-gate');assert.ok(beginRecoveryShot(s));resolveRecoveryShot(s,shot.path.impact,shot.velocity);
 }
 for(let i=0;i<900;i++){
  stepSluice(g,1/60);stepSluice(ref,1/60);
  assert.deepEqual(sluiceSummary(g),sluiceSummary(ref));
  if(i%30===0)equal(g.fluid,ref.fluid,kind+' wet yard '+i);
 }
 assert.equal(g.result?.kind,'success');console.log('PASS '+kind+' ordered shape, Classic, real wet yard parity');
}
