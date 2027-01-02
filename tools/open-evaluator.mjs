import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const args=process.argv.slice(2);
const noOpen=args.includes('--no-open');
const ports=args.filter(a=>a!=='--no-open');
const port=ports.length?Number(ports[0]):41877;
if(ports.length>1||!/^\d+$/.test(ports[0]??'41877')||!Number.isInteger(port)||port<0||port>65535){
 console.error('Usage: node tools/open-evaluator.mjs [port] [--no-open]');
 process.exit(2);
}
const server=spawn(process.execPath,[fileURLToPath(new URL('./serve.mjs',import.meta.url)),String(port)],{
 env:{...process.env,PORT:String(port)},stdio:['inherit','pipe','inherit']
});
let output='',ready=false;
server.stdout.on('data',chunk=>{
 process.stdout.write(chunk);
 if(ready)return;
 output+=chunk;
 const match=output.match(/^Spillshot: (http:\/\/127\.0\.0\.1:\d+)\r?$/m);
 if(!match)return;
 ready=true;
 const url=match[1];
 console.log('Evaluator ready. Keep this window open while playing. Ctrl+C stops it.');
 if(noOpen)return;
 const cmd=process.platform==='win32'?'cmd.exe':process.platform==='darwin'?'open':'xdg-open';
 const argv=process.platform==='win32'?['/d','/c','start','',url]:[url];
 const browser=spawn(cmd,argv,{stdio:'ignore'});
 browser.on('error',()=>console.error('Could not open browser automatically. Open '+url+' yourself.'));
 browser.on('exit',code=>{if(code!==0)console.error('Open '+url+' in your browser.');});
});
server.on('error',error=>{console.error(error.message);process.exitCode=1;});
server.on('exit',(code,signal)=>{
 if(!ready){
  console.error('This evaluator could not start. If the port is occupied, close the other server or choose another port. No existing build was opened.');
  process.exitCode=code||1;
 }else if(code)process.exitCode=code;
});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.kill());
