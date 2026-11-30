import {createStressScene} from './games-test-scenes.mjs';
import { resolve } from 'node:path';
import {browser} from './games-browser-harness.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
const [root=resolve(import.meta.dirname,'..'),label='candidate',out=resolve(root,'reports/games-performance')]=process.argv.slice(2);await mkdir(out,{recursive:true});
const app=await browser(root,{remoteStyles:false});const results=[];
try {
 await app.send('Page.navigate',{url:app.url+'/__games_fixture.html'});
 await app.until(()=>document.readyState==='complete');
 for(const file of ['runner-engine.js','runner-maps.js','runner-characters.js','runner-renderer.js']) await app.send('Runtime.evaluate',{expression:await readFile(root+'/js/'+file,'utf8')});
 await app.run(async base=>{window.botsRenderer=await import(base+'/js/loot-bots-renderer.mjs');window.botsEngine=await import(base+'/js/loot-bots-engine.mjs');window.botsArena=await import(base+'/js/loot-bots-arena.mjs');},app.url);
 for(const config of [{id:'desktop',w:1120,h:680,dpr:1,cpu:1},{id:'mobile-4x',w:390,h:700,dpr:2,cpu:4}]) {
  await app.viewport(config.w,config.h);await app.send('Emulation.setCPUThrottlingRate',{rate:config.cpu});
  const maps=await app.run(()=>LootLinguaRunnerMaps.maps.map(x=>x.id));
  for(const scene of [...maps,'forest-tunnel','bots-crowded','bots-boss']){
   await app.run(createStressScene,scene,config);
   await app.run(async()=>{const b=bench;await new Promise(resolve=>{let i=0;function tick(now){if(b.previous&&i>=20)b.frames.push(now-b.previous);b.previous=now;if(b.scene.startsWith('bots'))b.state.time+=1/60;else{b.state.elapsed+=1000/60;b.state.distance+=.24;}const at=performance.now();b.renderer.draw(b.state);if(i>=20)b.costs.push(performance.now()-at);if(++i<140)requestAnimationFrame(tick);else resolve();}requestAnimationFrame(tick);});});
   const sample=await app.run(()=>{const b=bench;const q=(a,p)=>[...a].sort((a,b)=>a-b)[Math.floor((a.length-1)*p)];return {startup:b.startup,drawP50:q(b.costs,.5),drawP95:q(b.costs,.95),drawP99:q(b.costs,.99),frameP50:q(b.frames,.5),frameP95:q(b.frames,.95),frameP99:q(b.frames,.99),fps:1000/(b.frames.reduce((s,x)=>s+x,0)/b.frames.length),longFrames:b.frames.filter(x=>x>33.5).length,heap:performance.memory?.usedJSHeapSize,canvasPixels:b.canvas.width*b.canvas.height};});
   results.push({config:config.id,scene,...sample});
   if(config.id==='desktop'){await app.run(()=>{if(!bench.scene.startsWith('bots')){bench.state.distance=155;bench.renderer.draw(bench.state);}});await app.shot(out+'/'+label+'-'+scene+'.png');}
   await app.run(()=>{bench.renderer.destroy?.();window.bench=null;document.body.replaceChildren();});
   console.log(JSON.stringify(results.at(-1)));
  }
 }
 await writeFile(out+'/'+label+'.json',JSON.stringify({label,results,errors:app.errors,method:'Real Chrome RAF + Canvas2D; fixed scene density and DPR; 20 warm-up and 120 measured frames. CPU throttle is a simulation, not a physical phone.'},null,2));
}finally{app.close();}