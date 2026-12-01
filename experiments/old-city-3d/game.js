import {createView,levels} from './scene.js';
import {action,fresh,step,STEP} from './course.js';

const $=id=>document.getElementById(id);
const game=$('game'),canvas=$('scene'),quality=$('quality'),panel=$('panel');
const coarse=matchMedia('(pointer:coarse)'), diagnostics=new URLSearchParams(location.search).has('stats');
let selected='stable';
try {
  const saved=localStorage.getItem('lootlinguaPerformanceMode');
  if(Object.hasOwn(levels,saved)) selected=saved;
  else if(saved==='on') selected='turbo';
  else if(saved==='off') selected='ultra';
  else if(!saved && ((navigator.deviceMemory||4)<=2 || (navigator.hardwareConcurrency||4)<=2))selected='turbo';
} catch {}
quality.value=selected;
let state=fresh(),mode='ready',view,frame=0,lastTime=0,accumulator=0,lastHud=-1;
let count=0,seconds=0,fps=0,gesture=null;
const hints={barrier:'اقفز فوق الحاجز أو انتقل إلى الحارة المفتوحة.',truck:'تجاوز الشاحنة من إحدى الحارات المجاورة.',cart:'غيّر الحارة لتتجاوز عربة السوق.',awning:'انزلق تحت الستار أو غيّر الحارة.'};
const supportsFull=!!(game.requestFullscreen && document.fullscreenEnabled);
$('full').hidden=!supportsFull;
function fullscreen(){
  if(!supportsFull)return;
  (document.fullscreenElement?document.exitFullscreen():game.requestFullscreen()).catch(()=>{
    $('notice').textContent='اللعبة تملأ مساحة المتصفح المتاحة.';
  });
}
$('full').onclick=fullscreen;
document.addEventListener('fullscreenchange',()=>{
  $('full').setAttribute('aria-label',document.fullscreenElement?'الخروج من ملء الشاشة':'ملء الشاشة');
  resize();
});
function statLine(){
  if($('stats').hidden || !view)return;
  const m=view.metrics();
  $('stats').textContent=Math.round(fps)+' FPS · '+m.calls+' draws · '+Math.round(m.triangles/1000)+'k tris';
}
function score(force=false){
  const d=Math.floor(state.distance);
  if(d!==lastHud||force){$('meters').textContent=d;lastHud=d;}
  if($('coins').textContent!==String(state.coins))$('coins').textContent=state.coins;
}
function resize(){if(view){view.resize();view.render(state,0,mode==='ready',true);statLine();}}
function show(next){
  mode=next;game.dataset.mode=next;gesture=null;
  const active=next==='play', initial=next==='ready';
  panel.hidden=active;$('score').hidden=initial;$('pause').hidden=!active;
  $('again').hidden=next!=='paused';$('quality-wrap').hidden=active;
  $('full').hidden=!supportsFull || (active && coarse.matches);
  if(active){canvas.focus({preventScroll:true});return;}
  if(next==='paused'||next==='over'){
    $('context').textContent='المدينة القديمة';
    $('title').textContent=next==='paused'?'استراحة قصيرة':'انتهت الجولة';
    $('detail').textContent=next==='paused'?'يمكنك تغيير الجودة ثم متابعة الجري.':Math.floor(state.distance)+' م · '+state.coins+' عملات. '+hints[state.hit];
    $('primary').firstChild.textContent=next==='paused'?'تابع الجري ':'العب مجددًا ';
    $('primary').focus({preventScroll:true});
  }
}
function loop(time){
  frame=0;if(mode!=='play')return;
  const realDt=lastTime?(time-lastTime)/1000:0;lastTime=time;
  // Discard background stalls, integrate ordinary slow frames with small collision steps.
  const dt=Math.min(.20,realDt);accumulator+=dt;
  while(accumulator>=STEP && !state.hit){step(state,STEP);accumulator-=STEP;}
  view.render(state,dt);score();
  if(realDt>0){view.budget(realDt);count++;seconds+=realDt;}
  if(seconds>=.55){fps=count/seconds;count=0;seconds=0;statLine();}
  if(state.hit){show('over');statLine();return;}
  frame=requestAnimationFrame(loop);
}
function start(reset){
  if(!view || mode==='play')return;
  if(reset){state=fresh();view.render(state,0,false,true);}
  // Mobile fullscreen is requested directly from the start gesture where supported.
  if(mode==='ready' && coarse.matches && supportsFull && !document.fullscreenElement)fullscreen();
  lastTime=0;accumulator=0;seconds=count=0;score(true);show('play');
  frame=requestAnimationFrame(loop);
}
function pause(){
  if(mode!=='play')return;
  cancelAnimationFrame(frame);frame=0;show('paused');
}
$('primary').onclick=()=>start(mode!=='paused');$('again').onclick=()=>start(true);
$('pause').onclick=pause;
quality.onchange=()=>{view?.setQuality(quality.value);resize();};
const bindings={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'jump',Space:'jump',KeyW:'jump',ArrowDown:'down',KeyS:'down'};
addEventListener('keydown',e=>{
  if(e.target===quality || e.ctrlKey || e.metaKey || e.altKey)return;
  if(e.code==='KeyI' && !e.repeat){$('stats').hidden=!$('stats').hidden;statLine();return;}
  if(e.code==='Escape'||e.code==='KeyP'){
    if(e.repeat)return;
    if(mode==='play')pause();else if(mode==='paused')start(false);return;
  }
  const movement=bindings[e.code];
  if(!movement || mode!=='play')return;
  e.preventDefault();if(!e.repeat)action(state,movement);
});
canvas.addEventListener('pointerdown',e=>{
  if(mode!=='play'||!e.isPrimary || e.button!==0)return;
  gesture={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);
});
function swipe(e){
  if(!gesture||e.pointerId!==gesture.id)return;
  const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
  const threshold=Math.max(13,Math.min(27,Math.min(canvas.clientWidth,canvas.clientHeight)*.044));
  if(Math.max(Math.abs(dx),Math.abs(dy))<threshold)return;
  gesture=null;action(state,Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy<0?'jump':'down');
}
canvas.addEventListener('pointermove',swipe);
canvas.addEventListener('pointerup',e=>{swipe(e);if(gesture?.id===e.pointerId)gesture=null;});
canvas.addEventListener('pointercancel',()=>{gesture=null;});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
addEventListener('blur',pause);addEventListener('pagehide',pause);
addEventListener('resize',resize);
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();pause();$('notice').textContent='توقّف عرض الرسومات مؤقتًا.';
});
canvas.addEventListener('webglcontextrestored',()=>requestAnimationFrame(resize));
try {
  view=createView(canvas,window.LootLinguaRunnerCharacters.get('explorer'),selected);
  show('ready');view.render(state,1/60,true,true);$('stats').hidden=!diagnostics;statLine();
  if(diagnostics){
    window.oldCityStats=()=>({...view.metrics(),fps,mode,meters:state.distance,x:state.x,lane:state.lane,y:state.y,
      roll:state.roll,coins:state.coins,hit:state.hit,next:state.rows.filter(r=>r.z>state.distance-2).sort((a,b)=>a.z-b.z).slice(0,2).map(r=>({at:r.z,open:r.coinLane}))});
  }
} catch(error){
  console.error(error);
  $('title').textContent='تعذّر عرض المدينة';
  $('detail').textContent='تحتاج هذه التجربة إلى WebGL. فعّل تسريع الرسومات في المتصفح ثم أعد المحاولة.';
  $('primary').firstChild.textContent='إعادة المحاولة ';$('primary').onclick=()=>location.reload();
  $('quality-wrap').hidden=true;document.querySelector('.hint').hidden=true;
}
