import test from 'node:test';
import assert from 'node:assert/strict';
import {createDepthWash} from '../src/depth-wash.js';
import {resolveLook} from '../src/yard-look.js';
import {buildYardGeometry,STRIDE} from '../src/yard-geometry.js';
import {cameraView,HOME} from '../src/camera3d.js';
const look=resolveLook('workshop'),p=(x,y,z)=>({x,y,z}),color=[.8,.4,.15];
const view=(theta,radius=1,pivot=HOME.pivot)=>cameraView({...HOME,theta,phi:Math.PI/2,radius,pivot},256,256);
const a=view(0),b=view(Math.PI),front=p(0,1,4),rear=p(0,1,-4);
const box=(id,x,z,material='static',color='#bb8855')=>({id,material,color,min:p(x-.6,.4,z-.3),max:p(x+.6,1.6,z+.3)});
const scene={solids:[box('front',-2,4),box('rear',2,-4),box('cargo',0,-4,'amber','#e1a333'),box('wet',4,-4,'water','#42b7ce')],lines:[{color:'#ffbd51',points:[p(0,0,3),p(0,2,-3)],aimPreview:true}],effects:[]};
const make=(depthWash,depthView=a,look='workshop')=>buildYardGeometry(scene,{depthWash,depthView,look,optics:false,outlines:true,shadows:false});
const slice=(data,i)=>data.solids.slice(i*36*STRIDE,(i+1)*36*STRIDE);
const coords=d=>[...d].filter((_,i)=>i%STRIDE<3||i%STRIDE===6);
test('world anchored camera-relative wash: no near tint, reverses with yaw, stable pan/zoom',()=>{
 const tone=createDepthWash(a,look),opposite=createDepthWash(b,look);
 assert.equal(tone(front,color),color);assert.notDeepEqual(tone(rear,color),color);
 assert.equal(opposite(rear,color),color);assert.notDeepEqual(opposite(front,color),color);
 const shifted=createDepthWash(view(0,2,p(5,2,3)),look);assert.deepEqual(shifted(rear,color),tone(rear,color));
});
test('bounded smooth fade, stronger near floor, invalid and classic no effect',()=>{
 const tone=createDepthWash(a,look);
 assert.equal(tone(p(0,1,-.6),color),color);
 const low=tone(p(0,0,-400),color),high=tone(p(0,10,-400),color);
 assert.ok(Math.abs(low[0]-color[0])>Math.abs(high[0]-color[0]));
 assert.ok(low[0]>=color[0]*.56&&low.every(v=>v>=0&&v<=1));
 assert.equal(createDepthWash({forward:{x:0,y:0,z:0}},look),null);
 assert.equal(createDepthWash({forward:{x:NaN,y:0,z:1}},look),null);
 assert.equal(createDepthWash(a,resolveLook('classic')),null);
});
test('shared mesh changes only far ordinary colors; coordinates, wet, cargo and trajectory unchanged',()=>{
 const before=JSON.stringify(scene),off=make(false),on=make(true),reverse=make(true,b);
 assert.equal(off.depthWashFaces,0);assert.equal(on.depthWashFaces,6);assert.equal(reverse.depthWashFaces,6);
 assert.deepEqual(slice(off,0),slice(on,0));assert.notDeepEqual(slice(off,1),slice(on,1));assert.deepEqual(slice(off,2),slice(on,2));
 assert.notDeepEqual(slice(off,0),slice(reverse,0));assert.deepEqual(slice(off,1),slice(reverse,1));
 for(const k of ['solids','lines','liquid','aimOccluded'])assert.deepEqual(coords(on[k]),coords(off[k]));
 assert.deepEqual(on.liquid,off.liquid);assert.deepEqual(on.aimOccluded,off.aimOccluded);
 assert.deepEqual(on.background,off.background);assert.equal(JSON.stringify(scene),before);
 assert.deepEqual(make(true,a,'classic'),make(false,a,'classic'));
});

