// Original WebGPU raster backend sharing the authoritative mesh snapshot and
// camera. It is a mesh stage, not yet the promised voxel-volume optics pass.
import {buildYardGeometry,STRIDE} from './yard-geometry.js';
const source=`
struct Uniforms { camera:mat4x4<f32>, clock:f32, padding:vec3<f32>, };
@group(0) @binding(0) var<uniform> uniformData:Uniforms;
struct Out {
 @builtin(position) clip:vec4<f32>, @location(0) rgb:vec3<f32>,
 @location(1) world:vec3<f32>, @location(2) wet:f32,
};
@vertex fn vertex(@location(0) pos:vec3<f32>, @location(1) color:vec3<f32>, @location(2) wet:f32)->Out{
 var out:Out;
 let p=uniformData.camera*vec4<f32>(pos,1.0);
 // Shared camera uses GL's [-w,+w] depth; WebGPU expects [0,+w].
 out.clip=vec4<f32>(p.xy,(p.z+p.w)*0.5,p.w);
 out.rgb=color;out.world=pos;out.wet=wet;return out;
}
fn fragmentColor(in:Out)->vec3<f32>{
 var shade=in.rgb;
 if(in.wet>0.5){
 let t=uniformData.clock;
 let a=sin(in.world.x*2.9+in.world.z*3.8+sin(in.world.z*2.1-t*0.8)+t*2.0);
 let b=sin(in.world.x*4.3-in.world.z*2.6-t*1.2);
 shade*=select(select(1.0,0.83,a< -0.45),1.18,a>0.55);
 if(a>0.88&&b>0.35){shade=mix(shade,vec3<f32>(0.66,0.97,0.89),0.62);}
 }
 return shade;
}
@fragment fn fragment(in:Out)->@location(0) vec4<f32>{return vec4<f32>(fragmentColor(in),1.0);}
@fragment fn waterFragment(in:Out)->@location(0) vec4<f32>{
 // A nearest-shell translucent surface, not a raycast volume or true refraction.
 // This restrained tint keeps cargo, seams and submerged solids legible.
 let shade=fragmentColor(in);
 return vec4<f32>(shade,0.55);
}`;
export async function createGpuYardRenderer(canvas,gpu,onLost){
 const adapter=await gpu.requestAdapter();
 if(!adapter)return null;
 const device=await adapter.requestDevice();
 try{
  const context=canvas.getContext('webgpu');
  if(!context){device.destroy();return null;}
  const format=gpu.getPreferredCanvasFormat();
  context.configure({device,format,alphaMode:'opaque'});
  const shader=device.createShaderModule({code:source});
  const info=await shader.getCompilationInfo();
  const errors=info.messages.filter(m=>m.type==='error');
  if(errors.length)throw Error(errors.map(m=>m.message).join('; '));
  const uniform=device.createBuffer({size:96,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  const groupLayout=device.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,buffer:{type:'uniform'}}]});
  const layout=device.createPipelineLayout({bindGroupLayouts:[groupLayout]});
  const group=device.createBindGroup({layout:groupLayout,entries:[{binding:0,resource:{buffer:uniform}}]});
  const args=(topology,depthBias)=>({
   layout,vertex:{module:shader,entryPoint:'vertex',buffers:[{arrayStride:STRIDE*4,attributes:[
    {shaderLocation:0,offset:0,format:'float32x3'},{shaderLocation:1,offset:12,format:'float32x3'},{shaderLocation:2,offset:24,format:'float32'}
   ]}]},
   fragment:{module:shader,entryPoint:'fragment',targets:[{format}]},primitive:{topology},
   depthStencil:{format:'depth24plus-stencil8',depthWriteEnabled:true,depthCompare:'less-equal',depthBias}
  });
  const solidPipeline=await device.createRenderPipelineAsync(args('triangle-list',1));
  const linePipeline=await device.createRenderPipelineAsync(args('line-list',0));
  const occludedArgs=args('line-list',0);
  occludedArgs.depthStencil.depthCompare='greater';occludedArgs.depthStencil.depthWriteEnabled=false;
  const occludedPipeline=await device.createRenderPipelineAsync(occludedArgs);
  const prepass=args('triangle-list',0);
  prepass.fragment.targets[0].writeMask=0;
  prepass.depthStencil.depthCompare='less';
  prepass.depthStencil.stencilFront=prepass.depthStencil.stencilBack={compare:'always',passOp:'replace'};
  const waterDepth=await device.createRenderPipelineAsync(prepass);
  const blend=args('triangle-list',0);
  blend.fragment.entryPoint='waterFragment';
  blend.fragment.targets[0].blend={
   color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha',operation:'add'},
   alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha',operation:'add'}
  };
  blend.depthStencil.depthCompare='equal';blend.depthStencil.depthWriteEnabled=false;
  // Consume the one-bit liquid witness so exactly coincident nearest
  // triangles cannot apply the tint two or more times.
  blend.depthStencil.stencilFront=blend.depthStencil.stencilBack={compare:'equal',passOp:'zero'};
  const waterBlend=await device.createRenderPipelineAsync(blend);
  let depth=null,w=0,h=0,alive=true;
  const slots=Array.from({length:5},()=>({buffer:null,capacity:0}));
  function upload(data,i){
   if(!data.length)return null;
   const slot=slots[i];
   if(data.byteLength>slot.capacity){slot.buffer?.destroy();slot.capacity=2**Math.ceil(Math.log2(Math.max(256,data.byteLength)));slot.buffer=device.createBuffer({size:slot.capacity,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST});}
   device.queue.writeBuffer(slot.buffer,0,data);return slot.buffer;
  }
  device.lost.then(info=>{if(alive){alive=false;onLost?.(info.message);}});
  device.addEventListener('uncapturederror',e=>{if(alive){alive=false;onLost?.(e.error.message);device.destroy();}});
  return {kind:'webgpu',draw(scene,view,seconds=0,options={}){
   if(!alive)throw Error('WebGPU device unavailable');
   if(w!==canvas.width||h!==canvas.height){depth?.destroy();w=canvas.width;h=canvas.height;depth=device.createTexture({size:[w,h],format:'depth24plus-stencil8',usage:GPUTextureUsage.RENDER_ATTACHMENT});}
   const data=buildYardGeometry(scene,{...options,depthView:view}),u=new Float32Array(24);
   u.set(view.matrix);u[16]=seconds;device.queue.writeBuffer(uniform,0,u);
   const solids=upload(data.solids,0),lines=upload(data.lines,1),liquid=upload(data.liquid,2),aimOccluded=upload(data.aimOccluded,3),cargoOccluded=upload(data.cargoOccluded,4);
   const encoder=device.createCommandEncoder();
   const pass=encoder.beginRenderPass({colorAttachments:[{view:context.getCurrentTexture().createView(),clearValue:{r:data.background[0],g:data.background[1],b:data.background[2],a:1},loadOp:'clear',storeOp:'store'}],
    depthStencilAttachment:{view:depth.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store',stencilClearValue:0,stencilLoadOp:'clear',stencilStoreOp:'discard'}});
   pass.setBindGroup(0,group);
   if(solids){pass.setPipeline(solidPipeline);pass.setVertexBuffer(0,solids);pass.draw(data.solids.length/STRIDE);}
   // Only fragments occluded by opaque geometry get the muted dash. Normal
   // trace still depth-tests independently; the cue never writes depth.
   if(aimOccluded){pass.setPipeline(occludedPipeline);pass.setVertexBuffer(0,aimOccluded);pass.draw(data.aimOccluded.length/STRIDE);}
   if(cargoOccluded){pass.setPipeline(occludedPipeline);pass.setVertexBuffer(0,cargoOccluded);pass.draw(data.cargoOccluded.length/STRIDE);}
   if(lines){pass.setPipeline(linePipeline);pass.setVertexBuffer(0,lines);pass.draw(data.lines.length/STRIDE);}
   if(liquid){
    // Opaque depth (including lines) is already present. Only a visible
    // nearest liquid shell survives this prepass; no sorting or repeated
    // darkening through internal cell faces. Color blends exactly once.
    pass.setStencilReference(1);pass.setVertexBuffer(0,liquid);pass.setPipeline(waterDepth);pass.draw(data.liquid.length/STRIDE);
    pass.setPipeline(waterBlend);pass.draw(data.liquid.length/STRIDE);
   }
   pass.end();device.queue.submit([encoder.finish()]);return {cargoEchoCargo:data.cargoEchoCargo,cargoEchoSegments:data.cargoEchoSegments,depthWashFaces:data.depthWashFaces,materialPrintFaces:data.materialPrintFaces,materialPrintTriangles:data.materialPrintTriangles,materialPrintCounts:data.materialPrintCounts,burstRays:data.burstRays,burstEvents:data.burstEvents,motionStreaks:data.motionStreaks,aimCueSegments:data.aimCueSegments,conditionMarks:data.conditionMarks,shorelineEdges:data.shorelineEdges,cargoBadgeFaces:data.cargoBadgeFaces,wetFaces:data.wetFaces,pulses:data.pulses,waterFaces:data.waterFaces,litFaces:data.litFaces,shadowPolygons:data.shadowPolygons,depthTintFaces:data.depthTintFaces,look:data.look};
  },dispose(){alive=false;depth?.destroy();for(const s of slots)s.buffer?.destroy();uniform.destroy();context.unconfigure();device.destroy();}};
 }catch(error){device.destroy();throw error;}
}
