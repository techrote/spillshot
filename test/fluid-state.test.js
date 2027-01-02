import test from 'node:test';
import assert from 'node:assert/strict';
import {fluidShape,requireFluidState} from '../src/fluid-state.js';
import {newFluidGrid} from '../src/sim.js';
const grid=d=>newFluidGrid(d,new Uint8Array(d.reduce((a,b)=>a*b)),new Uint8Array(d.reduce((a,b)=>a*b)));
test('ordered fluid dimensions and explicit strides reject equal-capacity permutations',()=>{
 const wet=fluidShape([32,16,32]),wrong=grid([16,32,32]);
 assert.deepEqual(wet.strides,[1,32,512]);assert.deepEqual(wet.chunkStrides,[1,2,2]);
 assert.equal(wrong.cells.length,wet.n);assert.equal(wrong.awake.length,wet.c);
 assert.throws(()=>requireFluidState(wrong,wet),/ordered dimensions/);
 const exact=grid([32,16,32]);assert.equal(requireFluidState(exact,wet),wet);
 assert.throws(()=>requireFluidState({...exact,strides:[1,16,512]},wet),/ordered strides/);
 assert.throws(()=>requireFluidState({...exact,seen:new Uint8Array(wet.n)},wet),/plane mismatch/);
});
import {readFile} from 'node:fs/promises';
import {openVoxelWasm} from '../src/blood-wasm.js';
import {chooseWetBackend,openDenseWasm,qualificationGrid,qualifyDense,jsBackend} from '../src/wet-backend.js';
test('ABI 3 artifact refuses equal-length transposed donor state and cannot impersonate ABI 4',async()=>{
 const bytes=await readFile(new URL('../src/vox-kernel.wasm',import.meta.url));
 const donor=await openVoxelWasm(bytes);
 assert.throws(()=>donor.bind(grid([112,192,192])),/ordered dimensions/);
 await assert.rejects(openDenseWasm(bytes,[32,16,32],'Blood/Wasm'),/ABI 4/);
});
test('missing or incompatible native wet modules select honest JS reference before any step',async()=>{
 const choices=[],bytes=await readFile(new URL('../src/vox-kernel.wasm',import.meta.url));
 const engine=await chooseWetBackend([32,16,32],{fetcher:async url=>{
  choices.push(url.pathname);return {ok:true,arrayBuffer:async()=>bytes};
 }});
 assert.equal(engine,jsBackend);assert.deepEqual(choices.map(p=>p.split('/').pop()),['wet-blood.wasm','wet-rust.wasm']);
 const explicit=await chooseWetBackend([32,16,32],{requested:'js',fetcher:async()=>assert.fail('explicit JS must not fetch')});
 assert.equal(explicit,jsBackend);assert.equal(qualifyDense(engine,[32,16,32]),engine);
 const bad={step(w,p){const r=jsBackend.step(w,p);w.water[0]=1;return r;}};
 assert.throws(()=>qualifyDense(bad,[32,16,32]),/water differs/);
});
