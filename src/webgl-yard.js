// Real depth-tested 3D solids and arc, no feedback into physics.
import {buildYardGeometry,STRIDE} from './yard-geometry.js';
const vert=`#version 300 es
in vec3 position; in vec3 color; in float water; uniform mat4 camera; out vec3 rgb; out vec3 world; out float wet;
void main(){gl_Position=camera*vec4(position,1.);rgb=color;world=position;wet=water;}`;
const frag=`#version 300 es
precision mediump float; in vec3 rgb; in vec3 world; in float wet; uniform float clock; out vec4 outputColor;
void main(){
vec3 shade=rgb;
if(wet>.5){
 float a=sin(world.x*2.9+world.z*3.8+sin(world.z*2.1-clock*.8)+clock*2.0);
 float b=sin(world.x*4.3-world.z*2.6-clock*1.2);
 shade*=a>.55?1.18:a<-.45?.83:1.;
 if(a>.88&&b>.35)shade=mix(shade,vec3(.66,.97,.89),.62);
}
outputColor=vec4(shade,1.);}`;
export function createYardRenderer(canvas){
 const gl=canvas.getContext('webgl2',{antialias:true,alpha:false,preserveDrawingBuffer:false});
 if(!gl)return null;
 const shader=(kind,source)=>{const sh=gl.createShader(kind);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh;};
 const p=gl.createProgram();gl.attachShader(p,shader(gl.VERTEX_SHADER,vert));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,frag));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
 const buffer=gl.createBuffer(),vao=gl.createVertexArray(),matrix=gl.getUniformLocation(p,'camera'),clock=gl.getUniformLocation(p,'clock');
 gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 for(const [name,size,offset] of [['position',3,0],['color',3,12],['water',1,24]]){const i=gl.getAttribLocation(p,name);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,size,gl.FLOAT,false,STRIDE*4,offset);}
 function draw(scene,view,seconds=0, options={}){
  const data=buildYardGeometry(scene,options);
  gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(.075,.12,.15,1);gl.clearDepth(1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.useProgram(p);gl.uniformMatrix4fv(matrix,false,view.matrix);gl.uniform1f(clock,seconds);gl.bindVertexArray(vao);
  gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1);gl.bufferData(gl.ARRAY_BUFFER,data.solids,gl.DYNAMIC_DRAW);gl.drawArrays(gl.TRIANGLES,0,data.solids.length/STRIDE);gl.disable(gl.POLYGON_OFFSET_FILL);
  if(data.lines.length){gl.bufferData(gl.ARRAY_BUFFER,data.lines,gl.DYNAMIC_DRAW);gl.drawArrays(gl.LINES,0,data.lines.length/STRIDE);}
  return {wetFaces:data.wetFaces,pulses:data.pulses};
 }
 return {draw,gl,kind:'webgl2'};
}
