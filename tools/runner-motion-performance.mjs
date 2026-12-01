// Same native browser, fixed scene density, DPR, frames and CPU for both revisions.
import {browser} from './games-browser-harness.mjs';
import {createStressScene} from './games-test-scenes.mjs';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..'),baseline=resolve(process.argv[2]||resolve(root,'../runner-development/baseline')),out=resolve(root,'reports/runner-motion');
await mkdir(out,{recursive:true});const app=await browser(root,{remoteStyles:false});const results=[];
try{
 await app.send('Page.navigate',{url:app.url+'/__games_fixture.html'});await app.until(()=>document.readyState==='complete');
 for(const version of ['before','after']){
  for(const f of ['runner-engine.js','runner-maps.js','runner-characters.js','runner-renderer.js'])await app.send('Runtime.evaluate',{expression:await readFile(resolve(version==='before'?baseline:root,'js',f),'utf8')});
  await app.run(v=>window[v]={E:LootLinguaRunnerEngine,R:LootLinguaRunnerRenderer,C:LootLinguaRunnerCharacters},version);
 }
 for(const config of [{id:'desktop',w:1120,h:680,dpr:1,cpu:1},{id:'mobile-4x',w:390,h:740,dpr:2,cpu:4}]){
  await app.viewport(config.w,config.h);await app.send('Emulation.setCPUThrottlingRate',{rate:config.cpu});
  const maps=await app.run(()=>LootLinguaRunnerMaps.maps.map(m=>m.id));
  for(const scene of [...maps,'forest-tunnel'])for(const version of ['before','after']){
   await app.run(v=>{LootLinguaRunnerEngine=window[v].E;LootLinguaRunnerRenderer=window[v].R;LootLinguaRunnerCharacters=window[v].C},version);
   await app.run(createStressScene,scene,config);
   await app.run(async version=>{const b=bench;if(version==='after')b.state.entities.push({id:77,kind:'chest',chestKind:'gold',lane:1,z:42,active:true});b.state._nextRowAt=b.state._nextGateAt=Infinity;b.state.entities.forEach(e=>e.fixtureZ=e.z);await new Promise(done=>{let i=0;function tick(now){if(i>=24&&b.previous)b.frames.push(now-b.previous);b.previous=now;b.state.entities.forEach(e=>e.z=e.fixtureZ);b.state.lane=Math.floor(i/55)%3;if(i%75===0)LootLinguaRunnerEngine.jump(b.state);if(i%75===18)LootLinguaRunnerEngine.slide(b.state);LootLinguaRunnerEngine.update(b.state,1000/60);const at=performance.now();b.renderer.draw(b.state);if(i>=24)b.costs.push(performance.now()-at);if(++i<204)requestAnimationFrame(tick);else done()}requestAnimationFrame(tick)});},version);
   const sample=await app.run(()=>{const b=bench,q=(a,p)=>[...a].sort((a,b)=>a-b)[Math.floor((a.length-1)*p)];return{drawP50:q(b.costs,.5),drawP95:q(b.costs,.95),drawP99:q(b.costs,.99),frameP95:q(b.frames,.95),fps:1000/(b.frames.reduce((a,b)=>a+b,0)/b.frames.length),longFrames:b.frames.filter(n=>n>33.5).length,heap:performance.memory?.usedJSHeapSize,diagnostics:b.renderer.diagnostics?.()}});
   results.push({config:config.id,scene,version,...sample});console.log(JSON.stringify(results.at(-1)));
   if(config.id==='desktop'&&['classic','forest','neon'].includes(scene))await app.shot(resolve(out,version+'-'+scene+'.png'));
   await app.run(()=>{bench.renderer.destroy();bench=null;document.body.replaceChildren()});
  }
 }
 await app.send('Emulation.setCPUThrottlingRate',{rate:1});
 const stability=await app.run(()=>{LootLinguaRunnerEngine=after.E;LootLinguaRunnerRenderer=after.R;LootLinguaRunnerCharacters=after.C;const c=document.createElement('canvas');document.body.replaceChildren(c);const r=after.R.createRenderer(c,{width:390,height:740}),s=after.E.createState([]);s._nextRowAt=s._nextGateAt=Infinity;let maxBytes=0,maxModels=0;for(let n=0;n<12000;n++){s.elapsed+=1000/60;s.distance+=.35;if(n%240===0)s.mapId=LootLinguaRunnerMaps.maps[Math.floor(n/240)%7].id;if(n%90===0)s.lane=(s.lane+1)%3;r.draw(s);if(n%240===0){const d=r.diagnostics();maxBytes=Math.max(maxBytes,d.bitmapBytes);maxModels=Math.max(maxModels,d.vehicleModels)}}const d=r.diagnostics();r.destroy();return{simulatedSeconds:200,mapSwitches:50,maxBytes,maxModels,destroyed:r.diagnostics().destroyed,modelsAfterDestroy:r.diagnostics().vehicleModels}});
 await writeFile(resolve(out,'performance.json'),JSON.stringify({method:'Native Chrome RAF, 24 warm-up + 180 measured frames, 38 entities + one new chest in candidate, fixed dimensions/DPR. 4x CPU throttle simulates a slower device; not a physical-phone measurement. Heap is a browser estimate, bitmapBytes is explicit renderer accounting.',results,stability,errors:app.errors},null,2));
}finally{app.close()}
