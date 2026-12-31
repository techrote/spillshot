import {fluidShape,requireFluidState,PLANES} from './fluid-state.js';
import {newFluidGrid,step,ROCK,PACKED} from './sim.js';
const MASK=0xffffffn;
const jsBackend=Object.freeze({name:'JavaScript reference',step:(w,p=3)=>step(w,p)});
export async function openDenseWasm(bytes,dimensions,name){
 const shape=fluidShape(dimensions),module=await WebAssembly.compile(bytes);
 if(WebAssembly.Module.imports(module).length)throw Error('Expected freestanding dense module');
 const {exports:e}=await WebAssembly.instantiate(module);
 if(!(e.memory instanceof WebAssembly.Memory)||typeof e.blood_alloc!=='function'||typeof e.vox_step!=='function'||e.vox_abi?.()!==4)throw Error('Dense Wasm ABI 4 required');
 const {n,c}=shape,begin=e.blood_alloc(7*n+2*c,8)>>>0;
 if(!begin||begin%4||begin+7*n+2*c>e.memory.buffer.byteLength)throw Error('Dense allocation failed');
 const memory=e.memory.buffer;
 const layout={cells:[begin,n],seen:[begin+n,n],wet:[begin+5*n,n],water:[begin+6*n,n],awake:[begin+7*n,c],next:[begin+7*n+c,c]};
 const buffers=Object.fromEntries(Object.entries(layout).map(([key,[offset,count]])=>[key,new PLANES[key](memory,offset,count)]));
 return Object.freeze({name,step(w,passes=3){
  requireFluidState(w,shape);
  if(!Number.isInteger(passes)||passes<1||passes>4||!Number.isInteger(w.tick)||w.tick<0||w.tick>=0xffffffff)throw Error('Dense invalid tick or passes');
  for(const key of Object.keys(buffers))buffers[key].set(w[key]);
  const b=buffers,tick=w.tick+1;
  const m=e.vox_step(b.cells.byteOffset,n,b.water.byteOffset,n,b.seen.byteOffset,n,b.wet.byteOffset,n,b.awake.byteOffset,c,b.next.byteOffset,c,tick,w.seed,passes,...shape.dimensions,...shape.strides.slice(1));
  if(m===-1n||memory!==e.memory.buffer)throw Error('Dense step rejected or memory changed; state not committed');
  // No canonical state changes until native step succeeds. Runtime error can stop safely.
  for(const key of Object.keys(buffers))w[key].set(buffers[key]);
  const active=Number(m>>48n);if(active)[w.awake,w.next]=[w.next,w.awake];
  w.tick=tick;w.eroded+=Number((m>>24n)&MASK);
  return {tick,moved:Number(m&MASK),active,eroded:w.eroded};
 }});
}
export function qualificationGrid(dimensions){
 const shape=fluidShape(dimensions),w=newFluidGrid(dimensions,new Uint8Array(shape.n),new Uint8Array(shape.n),704);
 const [width,height,depth]=dimensions,idx=(x,y,z)=>x+y*width+z*width*height;
 for(let z=0;z<depth;z++)for(let x=0;x<width;x++)for(let y=0;y<3;y++)w.cells[idx(x,y,z)]=ROCK;
 for(let z=2;z<6;z++)for(let y=7;y<11;y++)for(let x=4;x<8;x++)w.water[idx(x,y,z)]=255;
 for(let y=3;y<8;y++)w.cells[idx(5,y,5)]=PACKED;
 // Packed must not initially overlap water.
 for(let y=3;y<8;y++)w.water[idx(5,y,5)]=0;
 return w;
}
export function qualifyDense(engine,dimensions){
 const a=qualificationGrid(dimensions),b=qualificationGrid(dimensions);
 for(let i=0;i<30;i++){
  const x=step(a,i%4+1),y=engine.step(b,i%4+1);
  if(Object.keys(x).some(k=>x[k]!==y[k]))throw Error('Dense startup counts differ at tick '+a.tick);
  for(const key of Object.keys(PLANES)){
   if(a[key].some((v,j)=>v!==b[key][j]))throw Error('Dense startup '+key+' differs at tick '+a.tick);
  }
 }
 return engine;
}
export async function chooseWetBackend(dimensions,{requested='auto',fetcher=globalThis.fetch}={}){
 if(requested==='js'||typeof fetcher!=='function')return jsBackend;
 const options=requested==='rust'?[['rust','Rust/Wasm']]:[['blood','Blood/Wasm'],['rust','Rust/Wasm']];
 for(const [kind,name] of options){
  try{
   const r=await fetcher(new URL('./wet-'+kind+'.wasm',import.meta.url));
   if(!r.ok)throw Error('Module unavailable');
   return qualifyDense(await openDenseWasm(await r.arrayBuffer(),dimensions,name),dimensions);
  }catch(error){console.info(name+' wet solver unavailable: '+error.message);}
 }
 return jsBackend;
}
export {jsBackend};
