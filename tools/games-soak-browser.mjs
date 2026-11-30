import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {browser} from './games-browser-harness.mjs';
import {createStressScene} from './games-test-scenes.mjs';
const [root=resolve(import.meta.dirname,'..'),output=resolve(root,'reports/games-performance')]=process.argv.slice(2);
await mkdir(output,{recursive:true});const app=await browser(root,{remoteStyles:false}),report={method:'Two 60-second real RAF sessions at 390×700 DPR2 and CPU4x. Rendering stress fixtures at maximum existing entity limits. Simulation/regression tests are separate.',sessions:[]};
try {
 await app.send('Page.navigate',{url:app.url+'/__games_fixture.html'});await app.until(()=>document.readyState==='complete');await app.viewport(390,700,true);await app.send('Emulation.setCPUThrottlingRate',{rate:4});
 for(const file of ['runner-engine.js','runner-maps.js','runner-characters.js','runner-renderer.js'])await app.send('Runtime.evaluate',{expression:await readFile(resolve(root,'js',file),'utf8')});
 await app.run(async()=>{window.botsRenderer=await import('/js/loot-bots-renderer.mjs');window.botsEngine=await import('/js/loot-bots-engine.mjs');window.botsArena=await import('/js/loot-bots-arena.mjs');window.G=await import('/js/game-graphics.mjs')});
 for(const scene of['forest-tunnel','bots-boss']){
  await app.run(createStressScene,scene,{w:390,h:700,dpr:2});
  await app.run(()=>{bench.quality=G.createQualityGovernor(v=>bench.renderer.setQuality(v));bench.changes=[];bench.ended=false;bench.mapSwaps=0;bench.started=performance.now();const loop=now=>{const b=bench,elapsed=Math.max(0,now-b.started);if(b.previous)b.frames.push(now-b.previous);b.previous=now;if(b.scene.startsWith('bots')){b.state.time+=1/60;b.state.boss.attack.fireAt=b.state.time+1;b.state.enemies.forEach((x,i)=>{x.hitUntil=i%3===0?b.state.time+1:0});}else{b.state.distance+=.24;b.state.elapsed+=1000/60;const index=Math.floor(elapsed/8000)%7;b.state.mapId=LootLinguaRunnerMaps.maps[index].id;if(index!==b.lastMap){b.mapSwaps++;b.lastMap=index;}}b.quality.sample(now,b.lastCost||0);const t=performance.now();b.renderer.draw(b.state);const cost=performance.now()-t;b.lastCost=cost;b.costs.push(cost);const scale=b.quality.diagnostics().scale;if(scale!==b.lastQuality){b.changes.push({at:Math.max(0,elapsed),scale});b.lastQuality=scale}if(elapsed<60000)requestAnimationFrame(loop);else b.ended=true;};requestAnimationFrame(loop)});
  const heaps=[];for(let i=0;i<4;i++){await app.run(async index=>{const target=bench.started+Math.min(59000,5000+index*18000);await new Promise(done=>{const check=()=>performance.now()>=target?done():setTimeout(check,100);check()})},i);if(app.errors.length)throw Error(app.errors.join('\n'));await app.send('HeapProfiler.collectGarbage');heaps.push((await app.send('Runtime.getHeapUsage')).usedSize);}
  await app.until(()=>bench.ended);
  const result=await app.run(()=>{const b=bench,q=(a,p)=>[...a].sort((a,b)=>a-b)[Math.floor((a.length-1)*p)];return{scene:b.scene,frames:b.frames.length,fps:1000*b.frames.length/b.frames.reduce((x,y)=>x+y,0),frameP95:q(b.frames,.95),frameP99:q(b.frames,.99),drawP95:q(b.costs,.95),longFrames:b.frames.filter(x=>x>33.5).length,quality:b.changes,mapSwaps:b.mapSwaps,resources:b.renderer.diagnostics()}});
  result.heapAfterGC=heaps;report.sessions.push(result);assert.ok(heaps.at(-1)-heaps[1]<1500000,'no unbounded heap growth');
  await app.run(()=>{bench.quality.destroy();bench.renderer.destroy();bench=null;document.body.replaceChildren()});
 }
 report.errors=app.errors;assert.deepEqual(app.errors,[]);await writeFile(resolve(output,'soak.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}catch(error){report.failure=String(error.stack);report.errors=app.errors;await writeFile(resolve(output,'soak-failed.json'),JSON.stringify(report,null,2));throw error;}finally{app.close()}