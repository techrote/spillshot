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
 const enter=async(url,lit=true)=>{
  await page.goto(origin+url);
  await page.waitForFunction(()=>document.querySelector('#yard')?.dataset.ready==='true');
  if(lit)await page.waitForFunction(()=>!!document.querySelector('#yard').dataset.fx);
 };
 const status=()=>page.evaluate(()=>{const c=document.querySelector('#yard');return {render:c.dataset.renderer,fx:c.dataset.fx?JSON.parse(c.dataset.fx):null,recovery:c.dataset.recovery,structure:c.dataset.structure,campaign:c.dataset.campaign,look:document.querySelector('#fx-look').value,shadow:document.querySelector('#fx-shadows').checked,prints:document.querySelector('#fx-materialPrints').checked,message:document.querySelector('#fx-storage-status').textContent};});
 await enter('/?render=webgl');
 const renderer=await page.evaluate(()=>{const c=document.createElement('canvas'),gl=c.getContext('webgl2'),ext=gl?.getExtension('WEBGL_debug_renderer_info');return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null;});
 assert.match(renderer,/swiftshader/i);
 let first=await status();
 assert.equal(first.fx.look,'workshop');assert.ok(first.fx.shadowPolygons>0&&first.fx.materialPrintFaces>0);
 await page.locator('#render-options summary').click();
 await page.locator('#fx-look').selectOption('foundry');
 await page.locator('#fx-shadows').uncheck();await page.locator('#fx-materialPrints').uncheck();
 await page.waitForFunction(()=>{const f=JSON.parse(document.querySelector('#yard').dataset.fx);return f.look==='foundry'&&f.shadowPolygons===0&&f.materialPrintFaces===0;});
 const edited=await status();assert.equal(edited.recovery,first.recovery);assert.equal(edited.structure,first.structure);assert.equal(edited.campaign,first.campaign);assert.match(edited.message,/saved/i);
 // Separate existing campaign record fixture, only in the isolated browser.
 await page.evaluate(()=>localStorage.setItem('spillshot-campaign-v1',JSON.stringify({tower:{shots:1,score:150}})));
 await enter('/?mode=twin-lock&render=webgl');
 const next=await status();assert.equal(next.look,'foundry');assert.equal(next.shadow,false);assert.equal(next.prints,false);assert.equal(next.fx.look,'foundry');assert.equal(next.fx.shadowPolygons,0);assert.equal(next.fx.materialPrintFaces,0);assert.match(next.message,/restored/i);
 await enter('/?render=canvas',false);
 assert.equal((await status()).render,'canvas2d');assert.ok(await page.locator('#render-options').isHidden());
 await enter('/?render=webgl');
 const restored=await status();assert.equal(restored.look,'foundry');assert.equal(restored.fx.shadowPolygons,0);assert.equal(restored.fx.materialPrintFaces,0);
 await page.locator('#render-options summary').click();await page.locator('#fx-reset').click();
 await page.waitForFunction(()=>{const f=JSON.parse(document.querySelector('#yard').dataset.fx);return f.look==='workshop'&&f.shadowPolygons>0&&f.materialPrintFaces>0;});
 const reset=await status();assert.equal(reset.recovery,restored.recovery);assert.equal(reset.structure,restored.structure);assert.equal(reset.campaign,restored.campaign);
 assert.deepEqual(JSON.parse(await page.evaluate(()=>localStorage.getItem('spillshot-campaign-v1'))),{tower:{shots:1,score:150}});
 await page.reload();await page.waitForFunction(()=>document.querySelector('#yard')?.dataset.ready==='true');
 assert.equal((await status()).look,'workshop');
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log(JSON.stringify({renderer,initial:{look:first.fx.look,shadow:first.fx.shadowPolygons,prints:first.fx.materialPrintFaces},edited:{look:edited.fx.look,shadow:edited.fx.shadowPolygons,prints:edited.fx.materialPrintFaces},next:{look:next.fx.look,shadow:next.fx.shadowPolygons,prints:next.fx.materialPrintFaces},reset:{look:reset.fx.look,shadow:reset.fx.shadowPolygons,prints:reset.fx.materialPrintFaces},recoveryAndCampaignUnchanged:true,errors,external}));
}finally{await browser?.close();server.kill();}
