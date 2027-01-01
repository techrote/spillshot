import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {mkdtemp,readFile,rm,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';

const chrome=process.env.CHROME_BIN||['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser'].find(existsSync);
assert.ok(chrome,'Chrome/Chromium is required for browser acceptance');
const root=await mkdtemp(join(tmpdir(),'spillshot-chrome-'));
let server,browser,ws,serial=0;
const pending=new Map(),exceptions=[],consoleErrors=[];
function launch(command,args){return spawn(command,args,{stdio:['ignore','pipe','pipe']});}
async function eventually(fn,label,timeout=20000){
 const start=Date.now();let lastError;
 while(Date.now()-start<timeout){
  try{const value=await fn();if(value)return value;}catch(e){lastError=e;}
  await sleep(85);
 }
 throw new Error('Timed out: '+label+(lastError?' ('+lastError.message+')':''));
}
function call(method,params={}){
 return new Promise((resolve,reject)=>{
  const id=++serial;
  pending.set(id,{resolve,reject});
  ws.send(JSON.stringify({id,method,params}));
  setTimeout(()=>{if(pending.has(id)){pending.delete(id);reject(new Error('CDP timeout: '+method));}},15000).unref();
 });
}
async function evaluate(expression){
 const message=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
 if(message.exceptionDetails)throw new Error('Page evaluation error: '+JSON.stringify(message.exceptionDetails));
 return message.result?.value;
}
function required(value,description){assert.ok(value,description);console.log('PASS '+description);}
try{
 server=launch(process.execPath,['tools/serve.mjs','0']);
 let serverText='';
 server.stdout.on('data',chunk=>{serverText+=String(chunk);});
 const url=await eventually(()=>serverText.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0],'test server ready');
 browser=launch(chrome,['--enable-unsafe-webgpu','--enable-features=Vulkan','--use-vulkan=swiftshader','--disable-vulkan-surface','--headless=new','--window-size=1280,900','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-first-run','--no-default-browser-check','--remote-allow-origins=*','--remote-debugging-port=0','--user-data-dir='+root,'about:blank']);
 const portFile=join(root,'DevToolsActivePort');
 const port=Number((await eventually(async()=>existsSync(portFile)?(await readFile(portFile,'utf8')).split('\n')[0]:null,'Chrome DevTools port')).trim());
 const pages=await eventually(async()=>{const r=await fetch('http://127.0.0.1:'+port+'/json/list');return r.ok?await r.json():null;},'page endpoint');
 const page=pages.find(x=>x.type==='page');
 required(page?.webSocketDebuggerUrl,'CDP page target available');
 ws=new WebSocket(page.webSocketDebuggerUrl);
 await once(ws,'open');
 ws.addEventListener('message',event=>{
  const message=JSON.parse(event.data);
  if(message.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(message.params.type))consoleErrors.push(message.params.args.map(a=>a.value??a.description).join(' '));
  if(message.method==='Runtime.exceptionThrown')exceptions.push(message.params.exceptionDetails.text);
  if(message.id&&pending.has(message.id)){
   const handler=pending.get(message.id);pending.delete(message.id);
   message.error?handler.reject(new Error(JSON.stringify(message.error))):handler.resolve(message.result||{});
  }
 });
 await call('Page.enable');
 await call('Runtime.enable');




 const exercise=async(id,buttons)=>{
  await call('Page.navigate',{url:url+'/?mode='+id+'&render=canvas'});
  await eventually(()=>evaluate('document.readyState==="complete"&&document.querySelector("#yard")?.dataset.ready==="true"&&document.querySelector("#yard").dataset.relay'),'relay ready');
  assert.equal(await evaluate('document.querySelector("#yard").dataset.renderer'),'canvas2d');
  const state=()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.relay)');
  const recovery=()=>evaluate('JSON.parse(document.querySelector("#yard").dataset.recovery)');
  const tap=button=>evaluate('document.querySelector('+JSON.stringify('#'+button)+').click()');
  const initial=await state();assert.equal(initial.completed,0);assert.equal(initial.state,'active');
  assert.equal(await evaluate('document.querySelector("#relay-panel").hidden'),false);
  for(let i=0;i<buttons.length;i++){
   await tap(buttons[i]);try{await eventually(async()=>{const r=await state();return r.completed===i+1||r.state==='missed'},id+' stage '+(i+1),75000);assert.equal((await state()).completed,i+1);}catch(e){console.log('FAIL DETAIL',JSON.stringify({relay:await state(),recovery:await recovery(),status:await evaluate('document.querySelector("#status").textContent')}));throw e;}
   assert.equal((await recovery()).shots,i+1);
   console.log(id,await evaluate('document.querySelector("#relay-status").textContent'));
  }
  const win=await recovery();assert.equal(win.result.score,200);assert.equal(win.result.kind,'success');
  assert.equal((await state()).state,'complete');assert.match(await evaluate('document.querySelector("#relay-status").textContent'),/complete/);
  await tap('reset');await eventually(async()=>{const r=await state();return r.completed===0&&r.state==='active'},'fresh relay');
  await tap('demo-latch');
  await eventually(async()=>{const r=await state();return r.state==='missed'},'out of sequence');
  assert.equal((await recovery()).result,null);
  assert.match(await evaluate('document.querySelector("#relay-status").textContent'),/Ordinary salvage still counts/);
 };
 await exercise('split-chute',['demo-direct','demo-latch','demo-latch']);
 await exercise('cascade-cradle',['demo-direct','demo-latch','demo-extra']);
 assert.equal(exceptions.length,0,exceptions.join('\\n'));
 console.log('PASS actual Canvas browser live sequence, reset, out-of-order, ordinary score; zero page exceptions');
} finally {
 ws?.close();browser?.kill();server?.kill();
}

