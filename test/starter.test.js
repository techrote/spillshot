import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import test from 'node:test';

test('starter and small engine lab are served with shader/worker dependencies', {timeout:10000}, async t => {
  const script = fileURLToPath(new URL('../tools/serve.mjs', import.meta.url));
  const app = spawn(process.execPath,[script,'0'],{env:{...process.env,PORT:'0'}});
  t.after(() => app.kill());
  const [chunk] = await once(app.stdout,'data');
  const base = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  assert.ok(base,'server bound to an ephemeral port');
  const home = await fetch(base);
  assert.equal(home.status,200);
  assert.match(await home.text(),/engine-lab\.html\?map=classic&amp;sim=js/);
  const lab = await fetch(base+'/engine-lab.html?map=classic&sim=js');
  assert.equal(lab.status,200);
  assert.match(await lab.text(),/id="quarry"/);
  for (const name of ['app.js','game.js','sluice.js','sim.js','render.js','webgpu.js','worker.js','world-worker.js','vox-kernel.wasm']) {
    const resource = await fetch(base+'/src/'+name);
    assert.equal(resource.status,200,name);
    assert.match(resource.headers.get('content-type'),/javascript|wasm/);
    await resource.arrayBuffer();
  }
});
