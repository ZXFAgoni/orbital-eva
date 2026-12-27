/** Title entry and bottom control placement, with original gameplay handlers. */
export function createGameShell({state,onStart}){
  state.screen='intro';state.menuOpen=false;
  const title=document.querySelector('#title-screen'),start=document.querySelector('#start-game');
  start.onclick=onStart;
  const bottom=document.querySelector('.bottom-ui'),header=document.querySelector('.topbar');
  bottom.insertBefore(document.querySelector('#event-hud'),bottom.querySelector('footer'));
  bottom.insertBefore(document.querySelector('#director-dock'),bottom.querySelector('footer'));
  // Share measured rail height so narrow screens keep task cards above the controls.
  const layout=new ResizeObserver(()=>{
    document.documentElement.style.setProperty('--flight-ui-height',`${Math.ceil(bottom.getBoundingClientRect().height)}px`);
    document.documentElement.style.setProperty('--flight-header-height',`${Math.ceil(header.getBoundingClientRect().height)}px`);
  });layout.observe(bottom);layout.observe(header);
  function screen(mode){state.screen=mode;document.body.dataset.screen=mode;title.hidden=mode!=='title';if(mode==='title')start.focus({preventScroll:true});}
  screen('intro');return {screen};
}
