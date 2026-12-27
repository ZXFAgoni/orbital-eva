import { spawn } from 'node:child_process';
import { mkdirSync,openSync,closeSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const projectRoot=resolve(fileURLToPath(new URL('../',import.meta.url)));
const port=Number(process.env.PORT||4173);
const url=`http://127.0.0.1:${port}/`;
const health=new URL('__orbital_eva__/health',url);
async function ready(){
  try{
    const response=await fetch(health,{signal:AbortSignal.timeout(800)});
    const data=await response.json();
    return data.app==='orbital-eva'&&resolve(data.root).toLowerCase()===projectRoot.toLowerCase();
  }catch{return false;}
}
try{
  if(!await ready()){
    mkdirSync(resolve(projectRoot,'tmp'),{recursive:true});
    const log=openSync(resolve(projectRoot,'tmp/server.log'),'a');
    const child=spawn(process.execPath,[resolve(projectRoot,'scripts/serve.mjs')],{
      cwd:projectRoot,detached:true,windowsHide:true,stdio:['ignore',log,log]
    });
    closeSync(log);child.unref();
    let spawnError;
    child.once('error',error=>spawnError=error);
    const deadline=Date.now()+10000;
    while(!await ready()){
      if(spawnError)throw spawnError;
      if(Date.now()>deadline)throw new Error(`本地服务未能启动，请查看 tmp/server.log；端口 ${port} 可能已被其他程序占用。`);
      await new Promise(resolve=>setTimeout(resolve,200));
    }
  }
  console.log(`Orbital EVA 已就绪：${url}`);
  if(!process.argv.includes('--no-open')){
    const browser=process.platform==='win32'
      ?spawn('cmd.exe',['/d','/c','start','',url],{windowsHide:true,stdio:'ignore'})
      :spawn(process.platform==='darwin'?'open':'xdg-open',[url],{stdio:'ignore'});
    browser.on('error',()=>console.log(`请在浏览器打开 ${url}`));
  }
}catch(error){console.error(error.message);process.exitCode=1;}
