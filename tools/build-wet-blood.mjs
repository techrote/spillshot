import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const cwd=fileURLToPath(new URL('../blood-wet/',import.meta.url));
const output=fileURLToPath(new URL('../src/wet-blood.wasm',import.meta.url));
const result=spawnSync(process.env.BLOOD||'blood',['build','vox.dense.root','--cdylib','--target','wasm32-unknown-unknown','-o',output],{cwd,stdio:'inherit'});
if(result.error)console.error(result.error.message);
process.exitCode=result.status??1;
