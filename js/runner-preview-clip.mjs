import {previewLifetime} from './game-graphics.mjs?v=games-life-2';

const mounted=new WeakMap();
export function mountRunnerClip(video,toggle){
  if(!video || mounted.has(video))return mounted.get(video);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let visible=false,paused=reduced.matches,playing=false,attempt=0;
  const lifetime=previewLifetime(video,refresh,()=>{stop();observer?.disconnect();mounted.delete(video);});
  function stop(){
    playing=false;attempt++;video.pause();
  }
  function syncToggle(){
    if(!toggle)return;
    toggle.textContent=paused?'تشغيل العرض':'إيقاف العرض';
    toggle.setAttribute('aria-pressed',String(paused));
  }
  function refresh(suspend=false){
    if(suspend || paused || !visible || document.hidden || window.__lootlinguaRunnerInputActive || !video.isConnected){
      if(playing)stop();
      return;
    }
    if(playing)return;
    playing=true;const token=++attempt;
    video.play().catch(()=>{if(attempt===token){playing=false;paused=true;syncToggle();}});
  }
  const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;refresh();
  }):null;
  mounted.set(video,lifetime);
  if(observer)observer.observe(video);else visible=true;
  if(toggle)lifetime.listen(toggle,'click',()=>{paused=!paused;syncToggle();refresh();});
  lifetime.listen(reduced,'change',()=>{paused=reduced.matches;syncToggle();refresh();});
  video.controls=false;syncToggle();refresh();
  return lifetime;
}
