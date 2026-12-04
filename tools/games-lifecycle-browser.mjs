// Local browser-only fixtures: no account APIs, Firebase or reward writes.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {browser} from './games-browser-harness.mjs';
const [root=resolve(import.meta.dirname,'..'),label='candidate',output=resolve(root,'reports/games-performance')]=process.argv.slice(2);
await mkdir(output,{recursive:true});
const app=await browser(root,{remoteStyles:false}),report={label,checks:[],samples:[]};
try {
 await app.send('Page.navigate',{url:app.url+'/__games_fixture.html'});await app.until(()=>document.readyState==='complete');
 await app.viewport(1366,768);
 for(const file of ['runner-engine.js','runner-maps.js','runner-characters.js','runner-renderer.js'])await app.send('Runtime.evaluate',{expression:await readFile(resolve(root,'js',file),'utf8')});
 await app.run(()=>new Promise((done,fail)=>{const s=document.createElement('script');s.src='/js/gate-runner.js';s.onload=done;s.onerror=fail;document.head.append(s)}));
 await app.run(async()=>{
   window.BR=await import('/js/loot-bots-renderer.mjs');window.BP=await import('/js/loot-bots-preview.mjs');window.BE=await import('/js/loot-bots-engine.mjs');window.BG=await import('/js/loot-bots-game.mjs');
   const style=document.createElement('link');style.rel='stylesheet';style.href='/loot-bots.css';document.head.append(style);
   window.fixtureWords=['journey','forest','harbor','bridge'].map((word,i)=>({word,meaning:'معنى '+i}));
   window.LootLinguaBots={progress:()=>({audio:{effects:{enabled:false},speech:{enabled:false}}}),newRunId:()=>crypto.randomUUID(),record:()=>({saved:true,records:[]})};
   window.auth={currentUser:{uid:'fixture'}};window.__lootlinguaAuthGeneration=1;
   window.frames=new Set();window.timers=new Set();window.nativeRAF=requestAnimationFrame;window.nativeCancel=cancelAnimationFrame;window.nativeTimer=setTimeout;window.nativeClear=clearTimeout;
   window.requestAnimationFrame=fn=>{const id=nativeRAF(t=>{frames.delete(id);fn(t)});frames.add(id);return id};
   window.cancelAnimationFrame=id=>{frames.delete(id);nativeCancel(id)};
   window.setTimeout=(fn,ms,...args)=>{const id=nativeTimer(()=>{timers.delete(id);fn(...args)},ms);timers.add(id);return id};
   window.clearTimeout=id=>{timers.delete(id);nativeClear(id)};
 });
 const listeners=async()=>{let result={};for(const name of ['window','document']){const o=await app.send('Runtime.evaluate',{expression:name,returnByValue:false});const r=await app.send('DOMDebugger.getEventListeners',{objectId:o.result.objectId});result[name]=r.listeners.length;await app.send('Runtime.releaseObject',{objectId:o.result.objectId});}return result;};
 const sample=async stage=>{await app.send('HeapProfiler.collectGarbage');const m=await app.send('Runtime.getHeapUsage');const s={stage,heap:m.usedSize,listeners:await listeners(),...await app.run(()=>({raf:frames.size,timers:timers.size,canvases:document.querySelectorAll('canvas').length}))};report.samples.push(s);return s;};
 const initial=await sample('initial');
 // Repeatedly remove the hosts, as quiz rendering does. Never retain removed canvases in the fixture.
 for(let i=0;i<30;i++){
   await app.run(()=>{const a=document.createElement('video'),b=document.createElement('canvas');a.src='/assets/runner/old-city.mp4';a.muted=true;a.loop=true;a.playsInline=true;for(const c of[a,b]){c.width=240;c.height=132;c.style.cssText='width:240px;height:132px;display:inline-block';document.body.append(c)};LootLinguaGateRunner.mountPreview(a);BP.mountPreview(b);});
   await delay(100);
   await app.run(()=>document.body.replaceChildren());await delay(25);
   if(i===9||i===29)await sample('previews-'+(i+1));
 }
 const afterPreviews=report.samples.at(-1);
 // Record the baseline leak too: strict release assertions apply to the new implementation.
 const revised=await app.run(()=>typeof BR.createRenderer(document.createElement('canvas')).destroy==='function');
 if(revised){assert.deepEqual(afterPreviews.listeners,initial.listeners);assert.equal(afterPreviews.timers,0);assert.equal(afterPreviews.raf,0);}
 report.checks.push({name:'30 preview mount/remove cycles',released:JSON.stringify(initial.listeners)===JSON.stringify(afterPreviews.listeners)});
 if(revised){
   // Freeze hidden/reduced-motion previews, then resume. Timer count catches hidden background work.
   await app.run(()=>{const a=document.createElement('video'),b=document.createElement('canvas');a.src='/assets/runner/old-city.mp4';a.muted=true;a.loop=true;a.playsInline=true;for(const c of[a,b]){c.width=240;c.height=132;c.style.cssText='width:240px;height:132px';document.body.append(c)};LootLinguaGateRunner.mountPreview(a);BP.mountPreview(b);});await delay(400);
   await app.run(()=>{window.__lootlinguaRunnerInputActive=true;window.dispatchEvent(new Event('lootlingua:runner-input-active'))});await delay(100);
   assert.equal(await app.run(()=>timers.size),0);
   await app.run(()=>{window.__lootlinguaRunnerInputActive=false;window.dispatchEvent(new Event('lootlingua:runner-input-inactive'))});await delay(150);
   assert.equal(await app.run(()=>timers.size),1);assert.equal(await app.run(()=>document.querySelector('video').paused),false);
   await app.run(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')));await delay(100);assert.equal(await app.run(()=>timers.size),0);
   await app.run(()=>window.dispatchEvent(new PageTransitionEvent('pageshow')));await delay(150);assert.equal(await app.run(()=>timers.size),1);assert.equal(await app.run(()=>document.querySelector('video').paused),false);
   await app.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await delay(200);assert.equal(await app.run(()=>timers.size),0);
   await app.send('Emulation.setEmulatedMedia',{features:[]});await app.run(()=>document.body.replaceChildren());await delay(150);
   report.checks.push({name:'preview game-active pause / resume / reduced motion',passed:true});
 }
 // Actual controller UI, using only local in-memory profile adapters.
 report.warmModalOpenMs=[];
 for(let i=0;i<20;i++){
   report.warmModalOpenMs.push(await app.run(()=>{const at=performance.now();BG.openBattle({words:fixtureWords,source:'local performance test',isCurrent:()=>true});return performance.now()-at}));
   await app.run(()=>document.querySelector('[data-play]').click());await delay(80);
   await app.run(()=>document.querySelector('[data-pause]').click());
   if(revised)assert.equal(await app.run(()=>frames.size),0);
   await app.run(()=>document.querySelector('[data-play]').click());await delay(50);
   await app.run(()=>document.querySelector('[data-close]').click());await delay(25);
   if(i===9||i===19)await sample('games-'+(i+1));
 }
 if(revised){assert.deepEqual(report.samples.at(-1).listeners,initial.listeners);assert.equal(report.samples.at(-1).raf,0);assert.equal(report.samples.at(-1).timers,0);}
 report.checks.push({name:'20 actual Loot Bots open/play/pause/resume/close cycles',passed:true});
 if(revised){
 await app.run(async()=>{
   document.body.innerHTML='<section data-landing-runner><video muted playsinline loop src="/assets/runner/old-city.mp4"></video><button data-runner-preview-pause>pause</button></section>';
   await import('/js/landing-runner-preview.js');
 });await app.until(()=>document.querySelector('[data-landing-runner] video').currentTime>0);
 assert.equal(await app.run(()=>timers.size),0);
 await app.run(()=>document.querySelector('[data-runner-preview-pause]').click());
 assert.ok(await app.run(()=>document.querySelector('[data-landing-runner] video').paused));
 await app.run(()=>document.querySelector('[data-runner-preview-pause]').click());
 await app.until(()=>!document.querySelector('[data-landing-runner] video').paused);
 await app.run(()=>document.body.replaceChildren());await delay(150);
 assert.deepEqual(await listeners(),initial.listeners);assert.equal(await app.run(()=>timers.size),0);
 report.checks.push({name:'landing preview pause / resume / removal frees timers and listeners',passed:true});
 // Exercise the actual controller/audio result flow with an in-memory audio
 // device and a terminal-state hook, without playing audio or awarding loot.
 await app.run(async()=>{
   window.audioCalls={notes:0,suspends:0,closed:0};window.previousAudio=window.AudioContext;
   const param=()=>({setValueAtTime(){},exponentialRampToValueAtTime(){},setTargetAtTime(){}});
   window.AudioContext=class{
     constructor(){this.state='running';this.currentTime=1;this.destination={}}
     createGain(){return{gain:param(),connect(){return this},disconnect(){}}}
     createOscillator(){return{frequency:param(),connect(n){return n},disconnect(){},start(){audioCalls.notes++},stop(at){if(at===undefined)queueMicrotask(()=>this.onended?.())}}}
     suspend(){this.state='suspended';audioCalls.suspends++;return Promise.resolve()}
     resume(){this.state='running';return Promise.resolve()}
     close(){this.state='closed';audioCalls.closed++;return Promise.resolve()}
   };
   window.LootLinguaBots.progress=()=>({audio:{effects:{enabled:true},speech:{enabled:false}}});
   window.finalCue=(await import('/js/loot-bots-arena.mjs?v=3')).CUES.victory;
   let source=await(await fetch('/js/loot-bots-game.mjs')).text();
   source=source.replace(/from '(\.\/[^']+)'/g,(_,relative)=>"from '"+new URL(relative,location.origin+'/js/')+"'");
   source=source.replace('const renderStart = performance.now();',"if(window.forceResult){battle.state.phase='over';battle.state.hp=0;battle.state.cues=window.finalCue} const renderStart = performance.now();");
   const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));const game=await import(url);URL.revokeObjectURL(url);
   game.openBattle({words:fixtureWords,source:'audio lifecycle fixture',isCurrent:()=>true});document.querySelector('[data-play]').click();
 });await delay(100);
 await app.run(()=>document.querySelector('[data-pause]').click());assert.equal(await app.run(()=>audioCalls.suspends),1);
 await app.run(()=>{audioCalls.notes=0;window.forceResult=true;document.querySelector('[data-play]').click()});
 await app.until(()=>document.querySelector('[data-pause]').hidden&&!document.querySelector('.lb-panel').hidden);
 assert.ok(await app.run(()=>audioCalls.notes>0),'the final combat cue plays before closing the result');
 assert.equal(await app.run(()=>audioCalls.suspends),1,'only the user pause suspends audio');
 await app.run(()=>{document.querySelector('[data-close]').click();window.AudioContext=window.previousAudio;window.forceResult=false});
 assert.equal(await app.run(()=>audioCalls.closed),1);
 assert.equal(await app.run(()=>frames.size),0);assert.deepEqual(await listeners(),initial.listeners);
 report.checks.push({name:'user pause suspends audio; terminal combat cue plays; close releases its context',passed:true});
 const geometry=await app.run(()=>{
   const c=document.createElement('canvas');c.style.cssText='width:1120px;height:680px';document.body.append(c);
   let invalid=0;const proto=CanvasRenderingContext2D.prototype,originals={};for(const method of['moveTo','lineTo','quadraticCurveTo','drawImage']){originals[method]=proto[method];proto[method]=function(...args){for(const x of args)if(typeof x==='number'&&!Number.isFinite(x))invalid++;return originals[method].apply(this,args)}}
   const r=LootLinguaRunnerRenderer.createRenderer(c,{width:1120,height:680}),s=LootLinguaRunnerEngine.createState([],{random:()=>.4});let count=0,maxBytes=0;
   try{for(let cycle=0;cycle<10;cycle++)for(const map of LootLinguaRunnerMaps.maps){s.mapId=map.id;for(const z of[35,0,-8,-14,-30,-65]){s.distance=cycle*37;s.elapsed+=16;s.mapTunnel={kind:'passage',mapId:map.id,z,length:92,destination:'classic'};s.entities=['train','wall','low','overhead','duckwall'].map((type,i)=>({id:i,kind:'obstacle',obstacleType:type,lane:i%3,z:z+i*5,length:20,active:true}));s.entities.push({id:9,kind:'coin',lane:0,z:z+12,height:1.49,active:true});const before=JSON.stringify(s);r.draw(s);if(JSON.stringify(s)!==before)throw Error('renderer mutated simulation');maxBytes=Math.max(maxBytes,r.diagnostics().bitmapBytes);count++;}}
   const large=()=>{r.resize(3840,2160);r.draw(s);return c.width*c.height};const largePixels=large();r.setQuality(.65);const lowPixels=c.width*c.height;r.destroy();r.destroy();return{frames:count,invalid,maxBytes,largePixels,lowPixels,released:r.diagnostics().bitmapBytes};}
   finally{for(const [method,original]of Object.entries(originals))proto[method]=original;c.remove()}
 });
 assert.equal(geometry.invalid,0);assert.ok(geometry.largePixels<1255000);assert.ok(geometry.lowPixels<geometry.largePixels);assert.ok(geometry.released<20);
 report.checks.push({name:'all 7 maps, 420 frames: clipping / tunnels / state immutability / 4K pixel limit / release',...geometry});
 const bots=await app.run(()=>{const c=document.createElement('canvas');c.style.cssText='width:640px;height:540px';document.body.append(c);const r=BR.createRenderer(c,undefined,true),s=BE.createBattle(BE.prepareDeck(fixtureWords),()=>.4).state;r.resize();let max=0;for(let i=0;i<2000;i++){s.time+=1/60;s.cover.forEach((o,j)=>{o.hitUntil=i%2?s.time+1:0;o.hp=(i+j)%4+1});s.enemies=Array.from({length:20},(_,j)=>({kind:['scout','striker','gunner','tank'][j%4],radius:16,x:70+j*22,y:140+j*8,angle:j,ready:0,hitUntil:i%2?s.time+1:0}));s.shots=Array.from({length:32},(_,j)=>({x:90+j*12,y:200+j*4,dx:1,dy:0,hostile:j%3===0}));r.draw(s);max=Math.max(max,r.diagnostics().cachedImages)}const full=r.diagnostics();r.setQuality(.65);r.draw(s);const low=r.diagnostics();r.destroy();r.destroy();c.remove();return{frames:2000,maxCachedImages:max,full,low,released:r.diagnostics()}});
 assert.ok(bots.maxCachedImages<=26);assert.ok(bots.full.cacheBuilds<30,'cover variants must be reused under repeated hits');assert.ok(bots.low.bitmapBytes<bots.full.bitmapBytes);assert.equal(bots.released.bitmapBytes,0);
 report.checks.push({name:'33 simulation seconds: 20 bots + 32 shots + varying cover hits, bounded cache',...bots});
 }
 report.errors=app.errors;assert.deepEqual(app.errors,[]);
 await writeFile(resolve(output,label+'-lifecycle.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{app.close()}
