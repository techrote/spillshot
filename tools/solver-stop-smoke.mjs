import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
const {chromium}=createRequire(import.meta.url)(process.env.SPILLSHOT_PLAYWRIGHT||'playwright');
const server=spawn(process.execPath,['tools/serve.mjs','0'],{stdio:['ignore','pipe','inherit']});
let browser;
try{
 const [ready]=await once(server.stdout,'data'),origin=String(ready).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];assert.ok(origin);
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--disable-background-networking','--mute-audio','--disable-gpu']});
 const ctx=await browser.newContext({viewport:{width:1000,height:720},serviceWorkers:'block'}),page=await ctx.newPage(),errors=[],external=[];
 page.on('pageerror',e=>errors.push(e.message));
 // Test-only injected failure at the real adapter boundary; healthy steps
 // use the exact JS reference. This does not represent a compiled ABI4 backend.
 await ctx.route('**/*',r=>{
  const url=r.request().url();
  if(!url.startsWith(origin)){external.push(url);return r.abort();}
  if(new URL(url).pathname==='/src/wet-backend.js')return r.fulfill({contentType:'text/javascript',body:
   "import {step} from './sim.js'; export const jsBackend={name:'JavaScript reference',step}; export async function chooseWetBackend(d,{requested}){if(requested==='js')return jsBackend;return {name:'Injected runtime fault fixture',step(w,p){if(globalThis.__spillshotFixtureFail)throw Error('fixture step failure');return step(w,p);}};}"});
  return r.continue();
 });
 const url=origin+'/?mode=sluice&render=canvas&sim=auto';
 await page.goto(url);await page.waitForFunction(()=>document.querySelector('#yard').dataset.ready==='true');
 const yard=page.locator('#yard'),read=()=>yard.evaluate(e=>({solver:e.dataset.solver,recovery:e.dataset.recovery}));
 const initial=await read();assert.equal(initial.solver,'Injected runtime fault fixture');
 await page.locator('#demo-latch').click();
 assert.equal(JSON.parse((await read()).recovery).shots,1);
 await page.evaluate(()=>{globalThis.__spillshotFixtureFail=true;});
 await page.waitForFunction(()=>document.querySelector('#yard').dataset.solver.startsWith('Stopped'));
 const stopped=await read();
 assert.match(await page.locator('#status').textContent(),/fixture step failure/);
 if(process.argv.includes('--stock')){
  const disabled=await page.locator('#demo-latch').isDisabled();
  await page.locator('#reset').click();
  const after=await read();assert.equal(JSON.parse(after.recovery).shots,0);assert.equal(after.solver,stopped.solver);
  console.log(JSON.stringify({stock:true,disabled,before:JSON.parse(stopped.recovery).shots,after:JSON.parse(after.recovery).shots,status:await page.locator('#status').textContent()}));
 }else{
  assert.ok(await page.locator('#demo-direct').isDisabled());
  assert.ok(await page.locator('#demo-latch').isDisabled());
  assert.ok(await page.locator('#loft').isDisabled());
  assert.ok(await page.locator('#restart-js').isVisible());
  assert.match(await page.locator('#fluid-status').textContent(),/Stopped/);
  await page.evaluate(()=>document.querySelector('#demo-latch').dispatchEvent(new Event('click')));
  await page.keyboard.press('Escape');await page.waitForTimeout(150);
  assert.deepEqual(await read(),stopped);
  let nav=page.waitForEvent('framenavigated');
  await page.locator('#reset').click();await nav;
  await page.waitForFunction(()=>document.querySelector('#yard').dataset.ready==='true');
  const retry=await read();assert.equal(retry.solver,initial.solver);assert.equal(JSON.parse(retry.recovery).shots,0);
  assert.ok(await page.locator('#restart-js').isHidden());
  await page.evaluate(()=>{globalThis.__spillshotFixtureFail=true;});
  await page.waitForFunction(()=>document.querySelector('#yard').dataset.solver.startsWith('Stopped'));
  await page.locator('#restart-js').click();await page.waitForURL(u=>u.searchParams.get('sim')==='js');
  await page.waitForFunction(()=>document.querySelector('#yard').dataset.ready==='true');
  const reference=await read();assert.equal(reference.solver,'JavaScript reference');assert.equal(JSON.parse(reference.recovery).shots,0);
  assert.equal(new URL(page.url()).searchParams.get('render'),'canvas');
  await page.locator('#demo-direct').click();assert.equal(JSON.parse((await read()).recovery).shots,1);
  assert.ok(await page.locator('#restart-js').isHidden());
  console.log(JSON.stringify({stopped:stopped.solver,unchanged: true,retry:retry.solver,restartJS:reference.solver,freshShots:0,normalShotAfterRestart:1,errors,external}));
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
}finally{await browser?.close();server.kill();}
