import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const p=url=>fileURLToPath(new URL(url,import.meta.url));
const r=spawnSync(process.env.RUSTC||'rustc',['--edition=2021','--crate-type=cdylib','--target=wasm32-unknown-unknown','-O','-C','panic=abort','-C','strip=symbols',p('../rust/wet/lib.rs'),'-o',p('../src/wet-rust.wasm')],{stdio:'inherit'});
if(r.error)console.error(r.error.message);
process.exitCode=r.status??1;
