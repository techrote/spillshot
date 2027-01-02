import test from 'node:test';
import assert from 'node:assert/strict';
import {YARD_LOOKS,resolveLook,faceNormal,shadeFace,shadowPolygon} from '../src/yard-look.js';
import {buildYardGeometry,STRIDE} from '../src/yard-geometry.js';

const v=(x,y,z)=>({x,y,z});
const cube=(min,max,material='steel',color='#88adba')=>({min,max,material,color});
const corners=(min,max)=>[
 v(min.x,min.y,min.z),v(max.x,min.y,min.z),v(max.x,min.y,max.z),v(min.x,min.y,max.z),
 v(min.x,max.y,min.z),v(max.x,max.y,min.z),v(max.x,max.y,max.z),v(min.x,max.y,max.z)
];
const positions=data=>{
 const p=[];for(let i=0;i<data.length;i+=STRIDE)p.push(...data.slice(i,i+3));return p;
};

test('world-normal lighting distinguishes an actual tilted deck from a horizontal one',()=>{
 const flat=[v(0,1,0),v(0,1,1),v(1,1,1),v(1,1,0)];
 const tilted=[v(0,1,0),v(0,3,1),v(1,3,1),v(1,1,0)];
 assert.deepEqual(faceNormal(flat),[0,1,0]);
 const n=faceNormal(tilted);
 assert.ok(n[1]>0&&n[2]<-.8);
 assert.notDeepEqual(shadeFace([.5,.5,.5],n,YARD_LOOKS.workshop),shadeFace([.5,.5,.5],faceNormal(flat),YARD_LOOKS.workshop));
 assert.equal(resolveLook('invalid'),null);
 const b=cube(v(0,0,0),v(1,1,1));
 const scene={solids:[b],lines:[]};
 const w=buildYardGeometry(scene,{look:'workshop'}),f=buildYardGeometry(scene,{look:'foundry'}),e=buildYardGeometry(scene,{look:'exhibit'}),c=buildYardGeometry(scene);
 for(const data of [w,f,e]){
  assert.equal(data.litFaces,6);assert.equal(data.shadowPolygons,0);
  assert.deepEqual(positions(data.solids),positions(c.solids));
  assert.notDeepEqual(data.solids,c.solids);
 }
 assert.notDeepEqual(w.solids,f.solids);
 assert.notDeepEqual(f.solids,e.solids);
 assert.equal(c.litFaces,0);
 // Functional puzzle hues remain distinct even under the cyan exhibit.
 for(const color of [[.8,.4,.1],[.2,.7,.8]])for(const look of Object.values(YARD_LOOKS)){
  const lit=shadeFace(color,[0,1,0],look,true);
  const k=lit[0]/color[0];assert.ok(k>=.62&&k<=1.01);
  assert.ok(lit.every((c,i)=>Math.abs(c-color[i]*k)<1e-9));
 }
});
test('receiver clipping cannot paint trench gaps, water casters or high airborne objects',()=>{
 const floor=cube(v(-1,-.5,-1),v(1,0,1),'floor','#657c79');
 const shape=corners(v(.5,.1,-.5),v(1.5,1.2,.5));
 const poly=shadowPolygon(shape,floor,{light:[0,1,0]});
 assert.equal(poly.length,4);
 assert.ok(poly.every(p=>p.x>=.5-1e-6&&p.x<=1+1e-6&&p.z>=-.5-1e-6&&p.z<=.5+1e-6&&p.y===.006));
 assert.deepEqual(shadowPolygon(corners(v(0,3,0),v(1,4,1)),floor,YARD_LOOKS.workshop),[]);
 assert.deepEqual(shadowPolygon(corners(v(0,-1,0),v(1,-.1,1)),floor,YARD_LOOKS.workshop),[]);
 const gap=cube(v(2,-.5,-1),v(3,0,1),'floor','#657c79');
 assert.deepEqual(shadowPolygon(shape,gap,{light:[0,1,0]}),[]);
 const caster=cube(v(0,.1,0),v(.3,.7,.3));
 const scene={solids:[floor,caster],lines:[]};
 const off=buildYardGeometry(scene,{look:'workshop',shadows:false}),on=buildYardGeometry(scene,{look:'workshop',shadows:true});
 assert.equal(on.shadowPolygons,1);assert.equal(off.shadowPolygons,0);
 assert.deepEqual(on.solids.slice(0,off.solids.length),off.solids);
 assert.ok(on.solids.length>off.solids.length);
 const restart=JSON.stringify(scene);
 buildYardGeometry(scene,{look:'foundry',shadows:true});
 assert.equal(JSON.stringify(scene),restart);
 assert.equal(buildYardGeometry({solids:[floor,{...caster,material:'water'}],lines:[]},{look:'workshop',shadows:true}).shadowPolygons,0);
 assert.equal(buildYardGeometry(scene,{look:'classic',shadows:true}).shadowPolygons,0);
});
test('moving actual caster moves silhouette, with receiver-constrained stable world coordinates',()=>{
 const floor=cube(v(-4,-1,-4),v(4,0,4),'floor','#657c79');
 const b=cube(v(-1,0,-1),v(0,1,0));
 const moved=cube(v(1,0,-1),v(2,1,0));
 const s=buildYardGeometry({solids:[floor,b],lines:[]},{look:'foundry',shadows:true});
 const t=buildYardGeometry({solids:[floor,moved],lines:[]},{look:'foundry',shadows:true});
 assert.equal(s.shadowPolygons,1);assert.equal(t.shadowPolygons,1);
 const start=2*36*STRIDE;
 const old=positions(s.solids.slice(start)),recent=positions(t.solids.slice(start));
 assert.equal(old.length,recent.length);
 for(let i=0;i<old.length;i+=3){
  assert.ok(Math.abs(recent[i]-old[i]-2)<1e-5);
  assert.equal(recent[i+1],old[i+1]);
  assert.equal(recent[i+2],old[i+2]);
 }
});
