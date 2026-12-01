// Real controllers, touch/keyboard input and the existing guest vault. No Firebase.
import assert from 'node:assert/strict';
import {browser} from './games-browser-harness.mjs';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
const root=resolve(import.meta.dirname,'..'),out=resolve(root,'reports/runner-motion');await mkdir(out,{recursive:true});
const vaultOnly=process.argv.includes('--vault-only');
const recordOnly=process.argv.includes('--record-only');
const app=await browser(root,{remoteStyles:false}),report=vaultOnly||recordOnly?JSON.parse(await readFile(resolve(out,'browser.json'),'utf8')):{checks:[],views:[],geometry:[]};
const key=async key=>{await app.send('Input.dispatchKeyEvent',{type:'keyDown',key,code:key});await app.send('Input.dispatchKeyEvent',{type:'keyUp',key,code:key})};
const swipe=async(dx,dy)=>{const p=await app.run(()=>{const r=document.querySelector('.llr-viewport').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height*.65}});await app.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x,y:p.y,id:0}]});await app.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:p.x+dx,y:p.y+dy,id:0}]});await app.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})};
async function start(w,h){await app.viewport(w,h,w<900);await app.run(()=>{window.liveState=null;LootLinguaGateRunner.launch({source:'dictionary',words:fixtureWords,isCurrent:()=>true})});await app.until(()=>!!document.querySelector('.llr-primary'));await app.run(()=>document.querySelector('.llr-primary').click());await app.until(()=>liveState?.running);await app.run(()=>{liveState._nextRowAt=liveState._nextGateAt=Infinity});}
async function leave(){await app.run(()=>document.querySelector('.llr-pause-button').click());await app.run(()=>document.querySelector('.llr-exit-button').click());await app.until(()=>!document.querySelector('.llr-game'));}
try{
 await app.send('Page.navigate',{url:app.url+'/__games_fixture.html'});await app.until(()=>document.readyState==='complete');
 await app.run(async()=>{
  const link=document.createElement('link');link.rel='stylesheet';link.href='/style.css';document.head.append(link);
  const style=document.createElement('style');style.textContent=':root{--card-bg:#101a2d;--text-white:#eff6ff;--text-gray:#a9bdd2;--border:#35465f;--star:#e9bf62;--accent:#60a5fa;--surface-bg:#172438}body{margin:0;font-family:Arial,sans-serif;color:var(--text-white)}.runner-overlay{position:fixed;inset:0;display:flex;align-items:center;justify-content:center}.treasure-vault{width:min(800px,95vw);margin:30px auto}';document.head.append(style);
  window.fixtureWords=[{word:'journey',meaning:'رحلة'},{word:'river',meaning:'نهر'},{word:'forest',meaning:'غابة'}];window.localProfile={userXP:0,streakFreezes:0};window.getLootlinguaProfilePayload=()=>localProfile;window.applyCanonicalLootlinguaProfile=p=>Object.assign(localProfile,p);window.getStreakFreezeCount=()=>localProfile.streakFreezes||0;window.todayStr=()=>new Date().toISOString().slice(0,10);window.markGuestDataDirty=()=>{};window.markGuestProfileDataDirty=()=>{};window.formatLootTime=ms=>Math.ceil(ms/60000)+' دقيقة';
  window.showToast=(text)=>window.lastToast=text;window.checkAndUpdateStreak=()=>{};
  document.body.insertAdjacentHTML('beforeend','<section id="treasureView" style="display:none"><div class="treasure-vault" id="treasureVault"><h2 id="treasureVaultHeading">الصناديق الإضافية</h2><span id="treasureVaultCapacity"></span><div id="treasureSlots" class="treasure-vault-grid"></div><div id="treasureVaultDeferred"></div></div></section>');
  const load=src=>new Promise((done,fail)=>{const s=document.createElement('script');s.src=src;s.onload=done;s.onerror=fail;document.head.append(s)});
  await load('/js/runner-engine.js');const E=LootLinguaRunnerEngine;window.LootLinguaRunnerEngine={...E,createState(...args){const s=E.createState(...args);if(!window.liveState)window.liveState=s;return s}};
  await load('/js/gate-runner.js');await import('/js/treasure-vault.js?v=runner-motion-1');
 });
 for(const[w,h]of(vaultOnly||recordOnly?[]:[[320,568],[390,844],[768,1024],[1366,768],[1920,1080],[844,390]])){
  await start(w,h);await delay(120);
  const view=await app.run(()=>{const g=document.querySelector('.llr-game').getBoundingClientRect(),v=document.querySelector('.llr-viewport').getBoundingClientRect();return{game:{x:g.x,y:g.y,width:g.width,height:g.height},canvas:{width:v.width,height:v.height},controls:document.querySelectorAll('.llr-control').length,headerButtons:document.querySelectorAll('.llr-header button').length,headerExit:!!document.querySelector('.llr-header .llr-exit-button')}});
  assert.equal(view.controls,0);assert.equal(view.headerButtons,2);assert.equal(view.headerExit,false);assert.ok(view.game.x>=-1&&view.game.y>=-1&&view.game.x+view.game.width<=w+1&&view.game.y+view.game.height<=h+1);
  if(w<=560)assert.ok(view.canvas.height>=h*.98);
  await key('ArrowRight');assert.equal(await app.run(()=>liveState.lane),2);await key('ArrowLeft');assert.equal(await app.run(()=>liveState.lane),1);
  await key('ArrowUp');await app.until(()=>LootLinguaRunnerEngine.getAction(liveState)==='jump');await key('ArrowDown');assert.equal(await app.run(()=>LootLinguaRunnerEngine.getAction(liveState)),'fall');await app.until(()=>LootLinguaRunnerEngine.getAction(liveState)==='slide');await key('ArrowUp');assert.equal(await app.run(()=>LootLinguaRunnerEngine.getAction(liveState)),'jump');
  await app.run(()=>document.querySelector('.llr-pause-button').click());const distance=await app.run(()=>liveState.distance);await delay(100);assert.equal(await app.run(()=>liveState.distance),distance);
  await app.shot(resolve(out,'pause-'+w+'.png'));
  await app.run(()=>[...document.querySelectorAll('.llr-screen button')].find(b=>b.textContent==='الإعدادات').click());await app.until(()=>!document.querySelector('.llr-settings').hidden);await app.run(()=>document.querySelector('.llr-settings > .llr-secondary').click());assert.equal(await app.run(()=>liveState.paused),true);
  await app.run(()=>document.querySelector('.llr-primary').click());await delay(280);
  await app.shot(resolve(out,'play-'+w+'.png'));report.views.push({w,h,...view});await leave();
 }
 report.checks.push('All six viewport sizes: no movement buttons, two compact header controls, full mobile scene, keyboard fast-fall, pause/settings/resume/exit.');
 // Check every map, character, quality level, tunnel and changing aspect ratio.
 const geometry=vaultOnly||recordOnly?null:await app.run(()=>{
  const c=document.createElement('canvas');document.body.append(c);let frames=0,minMargin=Infinity,maxRoll=0,maxCamera=0;
  for(const[w,h]of[[320,568],[390,844],[1366,768],[844,390]]){
   const r=LootLinguaRunnerRenderer.createRenderer(c,{width:w,height:h});
   for(const map of LootLinguaRunnerMaps.maps)for(const character of LootLinguaRunnerCharacters.list){const s=LootLinguaRunnerEngine.createState([]);s._nextRowAt=s._nextGateAt=Infinity;s.mapId=map.id;s.characterId=character.id;
    for(const q of [1,.92,.84]){r.setQuality(q);for(let i=0;i<42;i++){if(i===1)LootLinguaRunnerEngine.move(s,2);if(i===4)LootLinguaRunnerEngine.jump(s);if(i===12)LootLinguaRunnerEngine.slide(s);if(i===31)LootLinguaRunnerEngine.move(s,0);LootLinguaRunnerEngine.update(s,16.67);const before=JSON.stringify(s);r.draw(s);if(before!==JSON.stringify(s))throw Error('Renderer changed simulation');for(const lane of [0,1,2]){const foot=r.project(lane,0),p=r.project(lane,4);minMargin=Math.min(minMargin,foot.x,w-foot.x,p.x-p.laneWidth*.4,w-p.x-p.laneWidth*.4)}const d=r.diagnostics();maxRoll=Math.max(maxRoll,Math.abs(d.cameraRoll));maxCamera=Math.max(maxCamera,Math.abs(d.cameraLane));frames++;}}
   }r.destroy();
  }c.remove();return{frames,minMargin,maxRoll,maxCamera};
 });if(geometry){assert.ok(geometry.minMargin>0);assert.ok(geometry.maxRoll>0&&geometry.maxRoll<.02);assert.ok(geometry.maxCamera>.28&&geometry.maxCamera<=.351);report.geometry.push(geometry);}
 report.checks.push('Seven maps × seven characters × three quality levels: bounded camera, all lane centers and approaching obstacle widths visible, renderer never mutates physics.');
 // Genuine guest vault, the fourth slot fills during a run, then end-round award.
 if(!recordOnly){
 await app.run(()=>{localStorage.removeItem('lootlingua:guest-treasure:v1');localStorage.setItem('lootlingua:guest-treasure:v1',JSON.stringify({extraChests:[0,1,2].map(i=>({id:'old-'+i,kind:'training',slot:i,readyAt:Date.now()-1000,xp:7,freezes:0}))}));});
 await start(390,844);await app.run(()=>{liveState.distance=900;liveState.entities.push({id:999,kind:'chest',chestKind:'gold',z:.1,lane:liveState.lane,pickupIndex:0,active:true,resolved:false})});
 await app.until(()=>JSON.parse(localStorage.getItem('lootlingua:guest-treasure:v1')).extraChests.length===4);
 assert.equal(await app.run(()=>LootLinguaTreasure.runnerAvailability().full),true);assert.equal(await app.run(()=>localProfile.userXP),0);assert.equal(await app.run(()=>LootLinguaGateRunner.RunnerCoinWallet.balance()),0);
 const full=await app.run(()=>LootLinguaTreasure.training('runner','end-round-test',4));assert.ok(full.includes('جاهزة'));assert.equal(await app.run(()=>JSON.parse(localStorage.getItem('lootlingua:guest-treasure:v1')).extraChests.length),4);
 await leave();await app.run(()=>{document.getElementById('treasureView').style.display='block';LootLinguaTreasure.refresh()});await app.shot(resolve(out,'vault-full.png'));
 // A waiting new chest cannot open; an eligible one uses the existing reveal.
 await app.run(()=>{const v=JSON.parse(localStorage.getItem('lootlingua:guest-treasure:v1'));window.newChest=v.extraChests.find(c=>c.runnerKind==='gold');v.extraChests.forEach(c=>c.readyAt=Date.now()+600000);localStorage.setItem('lootlingua:guest-treasure:v1',JSON.stringify(v));LootLinguaTreasure.refresh();document.querySelector('[data-chest-id="'+newChest.id+'"]').click()});assert.equal(await app.run(()=>!!document.querySelector('.chest-reveal')),false);assert.ok(await app.run(()=>lastToast.includes('يفتح بعد')));
 assert.ok((await app.run(()=>LootLinguaTreasure.fullMessage())).includes('انتظر'));
 await app.run(async()=>{const v=JSON.parse(localStorage.getItem('lootlingua:guest-treasure:v1'));v.extraChests.find(c=>c.id===newChest.id).readyAt=Date.now()-1;localStorage.setItem('lootlingua:guest-treasure:v1',JSON.stringify(v));LootLinguaTreasure.refresh();const link=document.createElement('link');link.rel='stylesheet';link.href='/visual-finish.css';document.head.append(link);document.querySelector('[data-chest-id="'+newChest.id+'"]').click()});
 await app.run(()=>document.querySelector('.chest-reveal-open').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})));await app.until(()=>document.querySelector('.chest-reveal-card')?.classList.contains('is-revealed'));
 assert.ok(await app.run(()=>LootLinguaGateRunner.RunnerCoinWallet.balance()>=80));assert.ok(await app.run(()=>localProfile.userXP<=4));await app.shot(resolve(out,'vault-reward.png'));
 await app.run(()=>document.querySelector('.chest-reveal-close').click());
 report.checks.push('Fourth-slot pickup, no fifth/end-round award, ready/waiting full notices, real hold-to-open reveal, bounded coin/XP rewards.');
 }
 // Two short recordings of the actual Canvas, with native input driving motion.
 for(const[device,w,h]of(vaultOnly?[]:[['mobile',390,844],['desktop',1366,768]])){
  await app.run(()=>document.getElementById('treasureView').style.display='none');await start(w,h);await app.send('Emulation.setTouchEmulationEnabled',{enabled:device==='mobile',maxTouchPoints:1});
  await app.run(()=>{liveState.entities=[{id:41,active:true,kind:'obstacle',obstacleType:'train',lane:0,z:36,length:20},{id:42,active:true,kind:'chest',chestKind:'silver',lane:2,z:70,pickupIndex:1}];liveState._pool.length=0;window.motionChunks=[];window.motionRecorder=new MediaRecorder(document.querySelector('.llr-canvas').captureStream(30),{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:1500000});motionRecorder.ondataavailable=e=>{if(e.data.size)motionChunks.push(e.data)};motionRecorder.start();});
  const input=async(direction)=>device==='mobile'?swipe(...({right:[85,0],left:[-85,0],up:[0,-90],down:[0,90]}[direction])):key({right:'ArrowRight',left:'ArrowLeft',up:'ArrowUp',down:'ArrowDown'}[direction]);
  await input('right');await delay(700);await input('left');await delay(350);await input('up');await delay(130);await input('down');await delay(480);await input('up');await delay(800);await input('left');await delay(650);await input('right');await delay(400);await input('down');await delay(700);
  await app.run(()=>{liveState.mapId='forest';liveState.characterId='ranger';liveState.entities=[]});await input('right');await delay(450);await input('up');await delay(280);await input('down');await delay(650);await input('left');await delay(650);await input('left');await delay(350);await input('up');await delay(500);await input('down');await delay(800);
  const recording=await app.run(async()=>{await new Promise(done=>{motionRecorder.onstop=done;motionRecorder.stop()});const bytes=new Uint8Array(await new Blob(motionChunks,{type:'video/webm'}).arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));motionRecorder.stream.getTracks().forEach(t=>t.stop());return btoa(binary)});await writeFile(resolve(out,device+'-motion.webm'),Buffer.from(recording,'base64'));
  await app.shot(resolve(out,'play-'+w+'.png'));
  await app.send('Emulation.setTouchEmulationEnabled',{enabled:false});await leave();
 }
 await app.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});await start(390,844);
 await swipe(85,0);assert.equal(await app.run(()=>liveState.lane),2);await swipe(-85,0);assert.equal(await app.run(()=>liveState.lane),1);await swipe(0,-90);assert.equal(await app.run(()=>LootLinguaRunnerEngine.getAction(liveState)),'jump');await swipe(0,90);assert.equal(await app.run(()=>LootLinguaRunnerEngine.getAction(liveState)),'fall');
 await app.viewport(844,390,true);await app.until(()=>document.querySelector('.llr-game').clientWidth>=842);assert.equal(await app.run(()=>liveState.lane),1);await app.run(()=>document.querySelector('.llr-settings-button').click());await app.run(()=>document.querySelector('.llr-settings > .llr-secondary').click());await leave();assert.equal(await app.run(()=>document.fullscreenElement),null);await app.send('Emulation.setTouchEmulationEnabled',{enabled:false});
 report.checks.push('Native touch fast-fall, real full-screen/coarse-pointer layout, orientation change during movement and full-screen cleanup.');
 report.checks=[...new Set(report.checks)];report.errors=app.errors;assert.deepEqual(app.errors,[]);await writeFile(resolve(out,'browser.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}catch(error){await app.shot(resolve(out,'failure.png')).catch(()=>{});await writeFile(resolve(out,'failure.json'),JSON.stringify({error:String(error.stack),errors:app.errors},null,2));throw error}finally{app.close()}
