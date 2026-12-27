// A classic script can explain file:// restrictions before ES modules are requested.
(() => {
  const loading=document.getElementById('loading');
  const fatal=document.getElementById('fatal');
  const message=document.getElementById('fatal-message');
  function showError(text){
    loading.style.display='none';
    fatal.hidden=false;
    message.textContent=text;
  }
  if(location.protocol==='file:'){
    fatal.querySelector('h2').textContent='请通过本地服务打开';
    showError('请先双击项目文件夹中的「启动演示.cmd」，再打开 http://127.0.0.1:4173。浏览器的文件模式会阻止三维引擎模块和纹理加载。');
    const button=fatal.querySelector('button');
    button.textContent='打开本地演示';
    button.onclick=()=>location.href='http://127.0.0.1:4173/';
    return;
  }
  const timeout=setTimeout(()=>{
    if(!window.orbitalEVA?.snapshot().ready&&fatal.hidden){
      showError('初始化超过 45 秒。请确认浏览器已开启硬件加速，然后重新载入。若启动窗口报错，请重新运行「启动演示.cmd」。');
    }
  },45000);
  window.addEventListener('orbital-eva-ready',()=>clearTimeout(timeout),{once:true});
  import('./main.js').catch(error=>{
    clearTimeout(timeout);
    showError(`本地引擎模块加载失败：${error.message}。请重新运行「启动演示.cmd」，使用 http://127.0.0.1:4173 打开。`);
  });
})();
