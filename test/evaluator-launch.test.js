import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {once} from 'node:events';

const launch=(args)=>spawn(process.execPath,['tools/open-evaluator.mjs',...args],{stdio:['ignore','pipe','pipe']});
function capture(child){
 let stdout='',stderr='';
 child.stdout.on('data',chunk=>{stdout+=chunk;});
 child.stderr.on('data',chunk=>{stderr+=chunk;});
 return {get stdout(){return stdout;},get stderr(){return stderr;}};
}
test('local evaluator opens only its own listener and serves exact game, lab and kernel',async t=>{
 const child=launch(['0','--no-open']),log=capture(child);
 t.after(()=>child.kill());
 const url=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(new Error('Evaluator did not bind')),10000);
  child.stdout.on('data',()=>{
   const url=log.stdout.match(/Spillshot: (http:\/\/127\.0\.0\.1:\d+)/)?.[1];
   if(url){clearTimeout(timer);resolve(url);}
  });
  child.once('exit',()=>{clearTimeout(timer);reject(new Error(log.stderr));});
 });
 const root=await fetch(url);
 assert.equal(root.status,200);assert.match(await root.text(),/id="level-picker"/);
 assert.match(root.headers.get('cache-control'),/no-store/);
 const game=await fetch(url+'/src/game.js');
 assert.ok(game.ok);assert.match(await game.text(),/stageFor/);
 const lab=await fetch(url+'/engine-lab.html?map=classic&sim=js');
 assert.ok(lab.ok);assert.match(await lab.text(),/src\/app.js/);
 const wasm=await fetch(url+'/src/vox-kernel.wasm');
 assert.equal(wasm.headers.get('content-type'),'application/wasm');
 assert.deepEqual([...new Uint8Array(await wasm.arrayBuffer()).slice(0,4)],[0,97,115,109]);
});
test('occupied port fails closed without opening the unrelated service',async t=>{
 const occupied=createServer();
 occupied.listen(0,'127.0.0.1');
 await once(occupied,'listening');
 t.after(()=>occupied.close());
 const child=launch([String(occupied.address().port),'--no-open']),log=capture(child);
 const [code]=await once(child,'close');
 assert.notEqual(code,0);
 assert.doesNotMatch(log.stdout,/Evaluator ready/);
 assert.match(log.stderr,/No existing build was opened/);
});
