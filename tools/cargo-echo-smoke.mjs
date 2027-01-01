import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
const {chromium}=createRequire(import.meta.url)(process.env.SPILLSHOT_PLAYWRIGHT||'playwright');
const server=spawn(process.execPath,['tools/serve.mjs','0'],{stdio:['ignore','pipe','inherit']});
let browser;
try{
 const [ready]=await once(server.stdout,'data'),origin=String(ready).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];assert.ok(origin);
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio','--disable-background-networking']});
 const ctx=await browser.newContext({viewport:{width:1000,height:720},serviceWorkers:'block'}),page=await ctx.newPage(),errors=[],external=[];
 page.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',r=>{if(!r.request().url().startsWith(origin)){external.push(r.request().url());return r.abort();}return r.continue();});
 await page.goto(origin+'/?render=webgl');await page.waitForFunction(()=>document.querySelector('#yard')?.dataset.ready==='true');
 const summary=await page.evaluate(async()=>{
  const {cameraView}=await import('/src/camera3d.js'),{createYardRenderer}=await import('/src/webgl-yard.js');
  const c=document.createElement('canvas');c.width=c.height=320;
  const r=createYardRenderer(c),gl=r.gl,ext=gl.getExtension('WEBGL_debug_renderer_info'),renderer=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null;
  const box=(id,material,color,min,max,extra={})=>({id,material,color,min,max,...extra});
  const v=(x,y,z)=>({x,y,z});
  const cargo=box('cargo','amber','#e18b40',v(-.5,.3,-1),v(.5,1.3,0),{cargoStatus:'available'});
  const whole=box('wall','static','#667e82',v(-1,0,1),v(1,2,1.5));
  const half=box('wall-half','static','#667e82',v(-1,0,1),v(0,2,1.5));
  const water={...whole,id:'water',material:'water',color:'#42a6af'};
  const view=theta=>cameraView({theta,phi:Math.PI/2,radius:.55,pivot:v(0,1,0)},320,320);
  const opts={look:'classic',outlines:false,impacts:false,aimCue:false,condition:false,cargoBadges:false,translucent:true};
  function draw(solids,theta,cargoEcho){
   const stats=r.draw({solids,lines:[],effects:[]},view(theta),0,{...opts,cargoEcho});
   const data=new Uint8Array(320*320*4);gl.readPixels(0,0,320,320,gl.RGBA,gl.UNSIGNED_BYTE,data);return {data,stats};
  }
  function diff(solids,theta){
   const a=draw(solids,theta,false),b=draw(solids,theta,true);
   let pixels=0,left=0,right=0;
   for(let i=0;i<a.data.length;i+=4)if(a.data[i]!==b.data[i]||a.data[i+1]!==b.data[i+1]||a.data[i+2]!==b.data[i+2]){
    pixels++;if((i/4)%320<160)left++;else right++;
   }
   return {pixels,left,right,off:a.stats.cargoEchoSegments,on:b.stats.cargoEchoSegments};
  }
  const result={renderer,visible:diff([cargo],0),opaque:diff([cargo,whole],0),partial:diff([cargo,half],0),reverse:diff([cargo,whole],Math.PI),water:diff([cargo,water],0),recovered:diff([{...cargo,cargoStatus:'recovered',material:'recovered'},whole],0)};
  const glError=gl.getError();gl.getExtension('WEBGL_lose_context')?.loseContext();
  return {...result,glError};
 });
 assert.match(summary.renderer,/swiftshader/i);assert.equal(summary.glError,0);
 for(const k of ['visible','reverse','water','recovered'])assert.equal(summary[k].pixels,0,k);
 assert.ok(summary.opaque.pixels>10&&summary.opaque.left>0&&summary.opaque.right>0);
 assert.ok(summary.partial.left>5&&summary.partial.right<=2,JSON.stringify(summary.partial));
 assert.equal(summary.opaque.off,0);assert.ok(summary.opaque.on>0);assert.equal(summary.recovered.on,0);
 const ui=()=>page.evaluate(()=>{const c=document.querySelector('#yard');return {fx:JSON.parse(c.dataset.fx),structure:c.dataset.structure,recovery:c.dataset.recovery,checked:document.querySelector('#fx-cargoEcho').checked};});
 const first=await ui();assert.ok(first.checked&&first.fx.cargoEchoCargo>=1&&first.fx.cargoEchoSegments>0);
 await page.locator('#render-options summary').click();await page.locator('#fx-cargoEcho').uncheck();
 await page.waitForFunction(()=>JSON.parse(document.querySelector('#yard').dataset.fx).cargoEchoSegments===0);
 const off=await ui();assert.equal(off.structure,first.structure);assert.equal(off.recovery,first.recovery);assert.equal(off.checked,false);
 await page.locator('#fx-cargoEcho').check();await page.waitForFunction(()=>JSON.parse(document.querySelector('#yard').dataset.fx).cargoEchoSegments>0);
 const restored=await ui();assert.equal(restored.structure,first.structure);assert.equal(restored.recovery,first.recovery);
 await page.goto(origin+'/?mode=practice&render=webgl');await page.waitForFunction(()=>document.querySelector('#yard')?.dataset.ready==='true');
 assert.equal((await ui()).fx.cargoEchoCargo,0);
 await page.goto(origin+'/?render=canvas');await page.waitForFunction(()=>document.querySelector('#yard')?.dataset.ready==='true');
 assert.ok(await page.locator('#render-options').isHidden());assert.equal(await page.locator('#yard').getAttribute('data-renderer'),'canvas2d');
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log(JSON.stringify({summary,ui:{cargo:first.fx.cargoEchoCargo,segments:first.fx.cargoEchoSegments,disabled:off.fx.cargoEchoSegments,restored:restored.fx.cargoEchoSegments,practice:0,fallback:'canvas2d',stateUnchanged:true},errors,external}));
}finally{await browser?.close();server.kill();}
