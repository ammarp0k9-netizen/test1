import {createView,levels} from './scene.js';
import {action,fresh,step,STEP} from './course.js';

import {createCoinAudio,createQuestionSpeech} from './runner-audio.js';
import {recoveryPreview} from './recovery-preview.js';
import {worlds,districtAt} from './worlds.js';
import {sandboxVault,TREASURE_TYPES} from './demo-vault.js';
const $=id=>document.getElementById(id);
const game=$('game'),canvas=$('scene'),quality=$('quality'),panel=$('panel');
const coarse=matchMedia('(pointer:coarse)'), diagnostics=new URLSearchParams(location.search).has('stats');
const audio=createCoinAudio(),speech=createQuestionSpeech();let hintsOn=true,lastHint=0;
let selected='stable';
try {
  const saved=localStorage.getItem('lootlinguaPerformanceMode');
  if(Object.hasOwn(levels,saved)) selected=saved;
  else if(saved==='on') selected='turbo';
  else if(saved==='off') selected='ultra';
  else if(!saved && ((navigator.deviceMemory||4)<=2 || (navigator.hardwareConcurrency||4)<=2))selected='turbo';
} catch {}
quality.value=selected;
let storage;try{storage=sessionStorage;}catch{}
const vault=sandboxVault(storage), params=new URLSearchParams(location.search);
let assist=true,runId='',lastQuestion=null,lastChoice=-1,noticeUntil=0,noticeText='',lastHearts=-1;
const catalog=window.LootLinguaRunnerMaps, mapSelect=$('map-select'), rotation=$('map-rotation');
const roster=window.LootLinguaRunnerCharacters,characterSelect=$('character-select');
for(const character of roster.list)characterSelect.add(new Option(character.name,character.id));
try{characterSelect.value=roster.get(localStorage.getItem('lootlingua:3d:character')||localStorage.getItem('lootlingua.runner.character.v1')).id;}catch{}
if(params.has('character'))characterSelect.value=roster.get(params.get('character')).id;
characterSelect.onchange=()=>{
  const character=roster.get(characterSelect.value);
  try{localStorage.setItem('lootlingua:3d:character',character.id);}catch{}
  view?.setCharacter(character);view?.render(state,0,true,true);
};
for(const map of catalog.maps)mapSelect.add(new Option(map.name,map.id));
try{
  const pref=JSON.parse(localStorage.getItem('lootlingua:3d:map')||localStorage.getItem('lootlingua.runner.map.v1')||'{}');
  mapSelect.value=catalog.get(pref.mapId).id;rotation.checked=pref.rotate===true;
}catch{}
if(Object.hasOwn(worlds,params.get('map')))mapSelect.value=params.get('map');
function readyMap(){
  const map=catalog.get(mapSelect.value);
  $('title').textContent=map.name;$('detail').textContent=map.description;
  $('context').textContent='Gate Runner';$('primary').firstChild.textContent='ابدأ الجري ';
}
function selectMap(){
  try{localStorage.setItem('lootlingua:3d:map',JSON.stringify({mapId:mapSelect.value,rotate:rotation.checked}));}catch{}
  state=beginRound();readyMap();view?.render(state,0,true,true);
}
mapSelect.onchange=rotation.onchange=selectMap;
function beginRound(){
  let seed=diagnostics&&params.has('seed')?Number(params.get('seed'))>>>0:null;
  const random=seed===null?Math.random:()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  runId=globalThis.crypto?.randomUUID?.()||'city-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  lastQuestion=null;lastChoice=-1;lastHearts=-1;lastHint=0;noticeUntil=0;noticeText='';
  const s=fresh({random,autoRecovery:assist,mapId:mapSelect.value,rotateMaps:rotation.checked});s.chestsEnabled=vault.available();return s;
}
function toast(text,ms=1700){noticeText=text;noticeUntil=state.elapsed+ms;}
function showVault(){
  const el=$('vault');el.replaceChildren();
  const chests=vault.list();el.append('خزنة تجريبية · '+chests.length+'/4');
  if(!chests.length)el.append(' · اجمع الصناديق النادرة أثناء الجري.');
  for(const c of chests){
    const b=document.createElement('button'), wait=c.readyAt-Date.now();
    b.textContent=TREASURE_TYPES[c.runnerKind||c.kind].label+' · '+(wait>0?Math.ceil(wait/60000)+' د':'فتح');
    b.disabled=wait>0;b.onclick=()=>{const r=vault.open(c.id);showVault();if(r.effects?.reward)el.append(' · '+r.effects.reward.coins+' عملة تجريبية');};
    el.append(b);
  }
}
function processEvents(){
  for(const e of state.events){
    if(e.type==='coin')audio.play('coin');if(e.type==='gate'&&e.correct)audio.play('gate');
    if(e.type==='gate-approach')speech.read(state.gate);
    if(e.type==='vehicle-warning')audio.horn(e.side,e.coach);
    if(e.type==='magnet')toast('المغناطيس يجذب العملات',1400);
    if(e.type==='gate')toast(e.correct?'إجابة صحيحة':'المعنى الصحيح · '+e.correctMeaning);
    if(e.type==='map-arrival')toast(catalog.get(state.mapId).name);
    if(e.type==='district' && noticeUntil<=state.elapsed)toast(worlds[e.mapId].district,1250);
    if(e.type==='chest'){
      const r=vault.collect(runId,e);state.chestsEnabled=vault.available();
      toast(r.reason?'تعذّر إيداع الصندوق التجريبي':vault.list().length===4?'جُمِع الصندوق · امتلأت الخزنة':'جُمِع صندوق '+TREASURE_TYPES[e.kind].label+' تجريبي');
    }
  }
}
let state=beginRound(),mode='ready',view,frame=0,lastTime=0,accumulator=0,lastHud=-1;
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
  const meter=$('magnet-meter'),left=Math.max(0,state.magnetUntil-state.elapsed);
  meter.hidden=mode!=='play'||left===0;
  if(!meter.hidden){
    $('magnet-time').style.strokeDashoffset=String(1-Math.min(1,left/6500));
    meter.classList.toggle('expiring',left<1450);
    const remaining=String(Math.ceil(left/1000));
    if(meter.getAttribute('aria-valuenow')!==remaining)meter.setAttribute('aria-valuenow',remaining);
  }
  if(hintsOn && mode==='play' && !state.gate && state.elapsed>lastHint+4100 && noticeUntil<=state.elapsed){
    const e=state.entities.find(e=>e.kind==='obstacle'&&e.lane===state.lane&&e.z>7&&e.z<13&&!e.resolved);
    if(e){const h=e.signature?worlds[e.signature].hint:e.obstacleType==='train'?({sand:'اصعد على منحدر الحمولة',deck:'اقفز إلى سطح المركبة',closed:'غيّر الحارة',bus:'اصعد إلى السقف من المنحدر',car:'اصعد من لوح المركبة'})[e.variant]:e.obstacleType==='low'?'اقفز فوق الحاجز':e.obstacleType==='wall'?'تجاوز العائق من الجانب':'تدحرج تحت العارضة';toast(h,680);lastHint=state.elapsed;}
  }
  if(lastHearts!==state.hearts){$('hearts').textContent='♥'.repeat(state.hearts)+'♡'.repeat(3-state.hearts);lastHearts=state.hearts;}
  const g=state.gate;
  $('question').hidden=mode!=='play'||!g?.announced||g.resolved;
  if(g&&!g.resolved){
    const labels=$('answers').children;
    if(lastQuestion!==g.id){$('word').textContent=g.word;g.options.forEach((word,i)=>labels[i].textContent=word);lastQuestion=g.id;lastChoice=-1;}
    if(lastChoice!==state.lane){for(let i=0;i<3;i++)labels[i].classList.toggle('chosen',i===state.lane);lastChoice=state.lane;}
  }
  $('feedback').hidden=mode!=='play'||noticeUntil<=state.elapsed;
  if(!$('feedback').hidden && $('feedback').textContent!==noticeText)$('feedback').textContent=noticeText;
  const d=Math.floor(state.distance);
  if(d!==lastHud||force){$('meters').textContent=d;lastHud=d;}
  if($('coins').textContent!==String(state.coins))$('coins').textContent=state.coins;
}
function resize(){if(view){view.resize();if(mode==='preview'){preview?.resize();return;}view.render(state,0,mode==='ready',true);statLine();}}
function show(next){
  mode=next;game.dataset.mode=next;gesture=null;
  const active=next==='play', initial=next==='ready';
  $('settings').hidden=active;
  $('options').hidden=next!=='paused'&&next!=='over';$('vault').hidden=true;
  if(!active){$('question').hidden=true;$('feedback').hidden=true;$('magnet-meter').hidden=true;}
  $('map-options').hidden=!initial;if(initial)readyMap();
  panel.hidden=active;$('score').hidden=initial;$('pause').hidden=!active;
  $('again').hidden=next!=='paused';$('quality-wrap').hidden=active;
  $('full').hidden=!supportsFull || (active && coarse.matches);
  if(active){canvas.focus({preventScroll:true});return;}
  if(next==='paused'||next==='over'){
    $('context').textContent=catalog.get(state.mapId).name;
    $('title').textContent=next==='paused'?'استراحة قصيرة':'انتهت الجولة';
    $('detail').textContent=next==='paused'?'يمكنك تغيير الجودة ثم متابعة الجري.':Math.floor(state.distance)+' م · '+state.coins+' عملات · إجابات صحيحة '+state.answers.filter(a=>a.correct).length+' / '+state.answers.length;
    $('primary').firstChild.textContent=next==='paused'?'تابع الجري ':'العب مجددًا ';
    $('primary').focus({preventScroll:true});
  }
}
function loop(time){
  frame=0;if(mode!=='play')return;
  const realDt=lastTime?(time-lastTime)/1000:0;lastTime=time;
  // Discard background stalls, integrate ordinary slow frames with small collision steps.
  const dt=Math.min(.20,realDt);accumulator+=dt;
  while(accumulator>=STEP && !state.hit){step(state,STEP);processEvents();accumulator-=STEP;}
  view.render(state,dt,false,false,Math.min(1,accumulator/STEP));score();
  if(realDt>0){view.budget(realDt);count++;seconds+=realDt;}
  if(seconds>=.55){fps=count/seconds;count=0;seconds=0;statLine();}
  if(state.hit){audio.pause();speech.cancel();show('over');statLine();return;}
  frame=requestAnimationFrame(loop);
}
function start(reset){
  if(!view || mode==='play')return;
  if(reset){state=beginRound();view.render(state,0,false,true);}
  // Mobile fullscreen is requested directly from the start gesture where supported.
  if(mode==='ready' && coarse.matches && supportsFull && !document.fullscreenElement)fullscreen();
  audio.unlock();lastTime=0;accumulator=0;seconds=count=0;score(true);show('play');
  frame=requestAnimationFrame(loop);
}
function pause(){
  if(mode!=='play')return;
  cancelAnimationFrame(frame);audio.pause();speech.cancel();frame=0;show('paused');
}
$('primary').onclick=()=>start(mode!=='paused');$('again').onclick=()=>start(true);
$('pause').onclick=pause;
let preview,returnMode='ready';
try{assist=(storage?.getItem('lootlingua:old-city-3d:assist')??localStorage.getItem('lootlingua.runner.recovery.v1'))!=='off';state.autoRecovery=assist;}catch{}
function syncHelp(){
  $('audio-on').checked=audio.enabled;$('speech-on').checked=speech.enabled;$('speech-on').disabled=!speech.supported;$('hints-on').checked=hintsOn;
  $('help-on').setAttribute('aria-pressed',String(assist));$('help-off').setAttribute('aria-pressed',String(!assist));
  $('help-description').textContent=assist?'تخسر قلبًا، ثم تختار المساعدة حركة تجاوز واحدة إن وُجدت. يعود التحكم إليك بعدها.':'تخسر قلبًا، ثم تمر الشخصية عبر العائق وهي تومض في حارتها. تختار أنت الحركة التالية.';
}
function openHelp(){
  if(mode==='play')pause();returnMode=mode;mode='preview';game.dataset.mode=mode;
  panel.hidden=true;$('score').hidden=true;$('question').hidden=true;$('feedback').hidden=true;
  $('preview-controls').hidden=false;$('settings').hidden=true;$('quality-wrap').hidden=true;
  preview ||= recoveryPreview(view,(title,description)=>{$('example-status').textContent=title+' · '+description;});
  syncHelp();preview.open(assist,state.mapId);$('example-close').focus({preventScroll:true});
}
function closeHelp(){
  preview?.close();$('preview-controls').hidden=true;show(returnMode);view.render(state,0,returnMode==='ready',true);score(true);
}
function setHelp(value){
  assist=value;state.autoRecovery=value;try{storage?.setItem('lootlingua:old-city-3d:assist',value?'on':'off');}catch{}
  syncHelp();preview.option(value);
}
try{hintsOn=(storage?.getItem('old-city-demo:hints')??localStorage.getItem('lootlingua.runner.hints.v1'))!=='off';}catch{}
$('audio-on').onchange=()=>{audio.toggle();syncHelp();};
$('speech-on').onchange=()=>{speech.toggle();syncHelp();};
$('hints-on').onchange=()=>{hintsOn=$('hints-on').checked;try{storage?.setItem('old-city-demo:hints',hintsOn?'on':'off');}catch{}};
$('settings').onclick=openHelp;$('preview-open').onclick=openHelp;
$('help-on').onclick=()=>setHelp(true);$('help-off').onclick=()=>setHelp(false);
$('example-next').onclick=()=>preview.next();$('example-close').onclick=closeHelp;
$('vault-toggle').onclick=()=>{const el=$('vault');el.hidden=!el.hidden;if(!el.hidden)showVault();};
$('exit').onclick=()=>{cancelAnimationFrame(frame);state=beginRound();show('ready');view.render(state,0,true,true);if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});};
quality.onchange=()=>{view?.setQuality(quality.value);resize();};
function playerInput(key){
  const accepted=action(state,key);
  if(accepted && (key==='left'||key==='right'))audio.movement(key==='left'?-1:1);
  if(accepted && (key==='jump'||key==='down'))audio.movement(0,key);
}
const bindings={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'jump',Space:'jump',KeyW:'jump',ArrowDown:'down',KeyS:'down'};
addEventListener('keydown',e=>{
  if(e.target===quality || e.ctrlKey || e.metaKey || e.altKey)return;
  if(mode==='preview'){if(e.code==='Escape')closeHelp();return;}
  if(e.code==='KeyI' && !e.repeat){$('stats').hidden=!$('stats').hidden;statLine();return;}
  if(e.code==='Escape'||e.code==='KeyP'){
    if(e.repeat)return;
    if(mode==='play')pause();else if(mode==='paused')start(false);return;
  }
  const movement=bindings[e.code];
  if(!movement || mode!=='play')return;
  e.preventDefault();if(!e.repeat)playerInput(movement);
});
canvas.addEventListener('pointerdown',e=>{
  if(mode!=='play'||!e.isPrimary || e.button!==0)return;
  gesture={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);
});
function swipe(e){
  if(!gesture||e.pointerId!==gesture.id)return;
  const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
  const threshold=Math.max(9,Math.min(19,Math.min(canvas.clientWidth,canvas.clientHeight)*.033));
  if(Math.max(Math.abs(dx),Math.abs(dy))<threshold)return;
  gesture=null;playerInput(Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy<0?'jump':'down');
}
canvas.addEventListener('pointermove',swipe);
canvas.addEventListener('pointerup',e=>{swipe(e);if(gesture?.id===e.pointerId)gesture=null;});
canvas.addEventListener('pointercancel',()=>{gesture=null;});
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(mode==='preview')closeHelp();pause();}});
addEventListener('blur',pause);addEventListener('pagehide',e=>{pause();if(!e.persisted){preview?.close();speech.cancel();audio.destroy();view?.dispose();}});
addEventListener('resize',resize);
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();pause();$('notice').textContent='توقّف عرض الرسومات مؤقتًا.';
});
canvas.addEventListener('webglcontextrestored',()=>requestAnimationFrame(resize));
try {
  view=createView(canvas,roster.get(characterSelect.value),selected);
  show('ready');view.render(state,1/60,true,true);$('stats').hidden=!diagnostics;statLine();
  if(diagnostics){
    window.oldCityStats=()=>({...view.metrics(),fps,mode,meters:state.distance,x:state.x,lane:state.lane-1,y:state.y,
      roll:state.roll,ground:state.ground,grounded:state.grounded,dizzy:state.elapsed<state.dizzyUntil,diving:state.diving,velocity:state.vy,turn:state.turn,
      surface:state.support?.variant||'stone',speed:state.speed,hearts:state.hearts,coins:state.coins,hit:state.hit,
      clock:state.elapsed,area:state.mapId,district:districtAt(state.distance,state.mapEntry),daylight:state.daylight,answers:state.answers.length,
      gate:state.gate?{at:state.gate.z,correct:state.gate.correctLane,locked:state.gate.entryLane!=null}:null,
      tunnel:(state.gate||state.mapTunnel)?.z??null,entities:state.entities.filter(e=>e.kind==='obstacle').map(e=>({z:e.z,lane:e.lane,kind:e.obstacleType,variant:e.variant,length:e.length,velocity:e.velocity||0,route:e.routeLane,gate:e.gateBarrier,row:e.row}))});
  }
} catch(error){
  console.error(error);
  $('title').textContent='تعذّر عرض المسار';
  $('detail').textContent='تحتاج هذه التجربة إلى WebGL. فعّل تسريع الرسومات في المتصفح ثم أعد المحاولة.';
  $('primary').firstChild.textContent='إعادة المحاولة ';$('primary').onclick=()=>location.reload();
  $('quality-wrap').hidden=true;document.querySelector('.hint').hidden=true;
}
