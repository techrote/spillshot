import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {openDenseWasm,qualifyDense,qualificationGrid,chooseWetBackend} from '../src/wet-backend.js';
import {step,cutBox,loosenPacked,newQuarry,breach,diversion} from '../src/sim.js';
import {createSluice,findSluiceShot,stepSluice,sluiceSummary} from '../src/sluice.js';
import {beginRecoveryShot,resolveRecoveryShot} from '../src/salvage.js';
const equal=(a,b,k)=>{for(const name of ['cells','water','seen','wet','awake','next'])assert.deepEqual(a[name],b[name],k+' '+name);};
// No arguments remains a strict two-backend gate. A single explicit backend
// enables qualification on a machine that has only one compiler; never treat
// an unavailable module as a pass.
const requested=process.argv.slice(2);
assert.ok(requested.length<=1 && requested.every(v=>v==='--blood'||v==='--rust'), 'Usage: node tools/compare-wet.mjs [--blood|--rust]');
const kinds=requested.length?[requested[0].slice(2)]:['blood','rust'];
for(const kind of kinds){
 const bytes=await readFile(new URL('../src/wet-'+kind+'.wasm',import.meta.url));
 for(const shape of [[32,16,32],[16,32,32],[192,112,192]]){
  const native=await openDenseWasm(bytes,shape,kind),a=qualificationGrid(shape),b=qualificationGrid(shape);
  const wrong=qualificationGrid([shape[1],shape[0],shape[2]]);
  assert.throws(()=>native.step(wrong),/ordered dimensions/);
  qualifyDense(native,shape);
  for(let i=0;i<72;i++){
   if(i===8)for(const s of [a,b])cutBox(s,[3,3,3,5,5,5]);
   if(i===15)for(const s of [a,b])loosenPacked(s,5,4,5);
   const expected=step(a);assert.deepEqual(native.step(b),expected);equal(a,b,kind+' '+shape+' tick '+i);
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
 assert.equal(g.result?.kind,'success');
 assert.equal(g.result.score,150);assert.equal(g.result.shots,1);
 // Exercise actual browser selection policy using the compiled bytes, including
 // an unavailable Blood module and identity-preserving JS fallback. No native
 // result is inferred merely from the requested mode's label.
 const fetched=[];
 const fetcher=async url=>{
  const file=url.pathname.split('/').at(-1);fetched.push(file);
  return {ok:file==='wet-'+kind+'.wasm',arrayBuffer:async()=>bytes};
 };
 const selected=await chooseWetBackend([32,16,32],{fetcher});
 assert.equal(selected.name,kind==='blood'?'Blood/Wasm':'Rust/Wasm');
 assert.deepEqual(fetched,kind==='blood'?['wet-blood.wasm']:['wet-blood.wasm','wet-rust.wasm']);
 const unavailable=await chooseWetBackend([32,16,32],{fetcher:async()=>({ok:false})});
 assert.equal(unavailable.name,'JavaScript reference');
 // Match the causal controls as well as the original positive drain witness.
 for(const control of ['sealed','empty','direct']){
  const a=createSluice(),b=createSluice(selected);
  const initial=sluiceSummary(a);
  if(control==='empty')for(const x of [a,b])x.fluid.water.fill(0);
  if(control!=='sealed')for(const x of [a,b]){
   const shot=findSluiceShot(x,control==='empty'?'sluice-gate':'sluice-cargo');
   assert.ok(shot);assert.ok(beginRecoveryShot(x));resolveRecoveryShot(x,shot.path.impact,shot.velocity);
  }
  for(let i=0;i<900;i++){
   stepSluice(a,1/60);stepSluice(b,1/60);
   assert.deepEqual(sluiceSummary(a),sluiceSummary(b),kind+' '+control+' tick '+i);
   if(i%30===0)equal(a.fluid,b.fluid,kind+' '+control+' '+i);
  }
  equal(a.fluid,b.fluid,kind+' '+control+' final');
  const final=sluiceSummary(b);
  if(control==='sealed')assert.deepEqual(final,initial);
  if(control==='empty'){assert.equal(final.fluid.eroded,0);assert.equal(final.fluid.contacts,2);assert.equal(final.result,null);}
  if(control==='direct'){assert.equal(final.fluid.gateCells,15);assert.equal(final.fluid.eroded,0);assert.equal(final.result.score,150);}
 }
 console.log('PASS '+kind+' ordered shape, Classic, real wet yard parity, sealed/empty/direct controls and runtime backend selection');
}
