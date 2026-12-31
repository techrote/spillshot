// Real depth-tested 3D solids and arc, no feedback into physics.
const vert=`#version 300 es
in vec3 position; in vec3 color; uniform mat4 camera; out vec3 rgb;
void main(){gl_Position=camera*vec4(position,1.);rgb=color;}`;
const frag=`#version 300 es
precision mediump float; in vec3 rgb; out vec4 outputColor;
void main(){outputColor=vec4(rgb,1.);}`;
const faces=[[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]];
const shades=[.5,1,.72,.56,.83,.66];
const rgb=(s,scale=1)=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255*scale);
function corners(b){if(b.corners)return b.corners;const a=b.min,z=b.max;
 return [{x:a.x,y:a.y,z:a.z},{x:z.x,y:a.y,z:a.z},{x:z.x,y:a.y,z:z.z},{x:a.x,y:a.y,z:z.z},{x:a.x,y:z.y,z:a.z},{x:z.x,y:z.y,z:a.z},{x:z.x,y:z.y,z:z.z},{x:a.x,y:z.y,z:z.z}];
}
export function createYardRenderer(canvas){
 const gl=canvas.getContext('webgl2',{antialias:true,alpha:false,preserveDrawingBuffer:false});
 if(!gl)return null;
 const shader=(kind,source)=>{const sh=gl.createShader(kind);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh;};
 const p=gl.createProgram();gl.attachShader(p,shader(gl.VERTEX_SHADER,vert));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,frag));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
 const buffer=gl.createBuffer(),vao=gl.createVertexArray(),matrix=gl.getUniformLocation(p,'camera');
 gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 for(const [name,offset] of [['position',0],['color',12]]){const i=gl.getAttribLocation(p,name);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,offset);}
 function draw(scene,view){
  const solids=[],lines=[],append=(arr,v,c)=>arr.push(v.x,v.y,v.z,...c);
  for(const b of scene.solids){
   const v=corners(b);
   faces.forEach((f,i)=>{const c=rgb(b.color,shades[i]);for(const index of [0,1,2,0,2,3])append(solids,v[f[index]],c);});
   // Subtle depth-tested structural seams; use polygon offset on filled triangles.
   const edge=rgb(b.color,.36);
   for(const [a,z] of [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]]){append(lines,v[a],edge);append(lines,v[z],edge);}
  }
  for(const l of scene.lines)for(let i=1;i<l.points.length;i++){append(lines,l.points[i-1],rgb(l.color));append(lines,l.points[i],rgb(l.color));}
  gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(.075,.12,.15,1);gl.clearDepth(1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.useProgram(p);gl.uniformMatrix4fv(matrix,false,view.matrix);gl.bindVertexArray(vao);
  gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(solids),gl.DYNAMIC_DRAW);gl.drawArrays(gl.TRIANGLES,0,solids.length/6);gl.disable(gl.POLYGON_OFFSET_FILL);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(lines),gl.DYNAMIC_DRAW);gl.drawArrays(gl.LINES,0,lines.length/6);
 }
 return {draw,gl};
}
