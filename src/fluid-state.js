// Ordered canonical dense state. Shape is not interchangeable with capacity.
export const PLANES=Object.freeze({cells:Uint8Array,water:Uint8Array,seen:Uint32Array,wet:Uint8Array,awake:Uint8Array,next:Uint8Array});
export function fluidShape(dimensions){
 if(!Array.isArray(dimensions)||dimensions.length!==3||dimensions.some(n=>!Number.isSafeInteger(n)||n<16||n%16))throw Error('Fluid grid requires positive 16-aligned dimensions');
 const [w,h,d]=dimensions,n=w*h*d,plane=w*h,cx=w/16,cy=h/16,cz=d/16,c=cx*cy*cz;
 // 24-bit counters, signed offsets, 32-bit Wasm addresses. Capacity limit
 // matches the largest supported stock yard and bounds malformed allocation.
 if(n>192*112*192||!Number.isSafeInteger(n))throw Error('Fluid shape exceeds dense capacity');
 return Object.freeze({dimensions:Object.freeze([w,h,d]),strides:Object.freeze([1,w,plane]),chunks:Object.freeze([cx,cy,cz]),chunkStrides:Object.freeze([1,cx,cx*cy]),n,c});
}
export function requireFluidState(state,shape=fluidShape(state.dimensions)){
 const own=fluidShape(state.dimensions);
 if(!own.dimensions.every((v,i)=>v===shape.dimensions[i]))throw Error('Fluid ordered dimensions mismatch');
 if(!state.strides||!own.strides.every((v,i)=>v===state.strides[i]))throw Error('Fluid ordered strides mismatch');
 for(const [name,type] of Object.entries(PLANES)){
  const expected=name==='awake'||name==='next'?shape.c:shape.n;
  if(!(state[name] instanceof type)||state[name].length!==expected)throw Error('Fluid state plane mismatch: '+name);
 }
 return shape;
}
